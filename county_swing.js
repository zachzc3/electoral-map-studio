const CountySwing = (() => {
  const SOURCE = "https://zachzc3.github.io/politics/data/";
  const WIDTH = 580, HEIGHT = 270;
  let resultsRequest, mapRequest, turnoutRequest;
  const maps = new Map();
  const loadJson = async (file, base = SOURCE) => {
    const response = await fetch(base + file);
    if (!response.ok) throw new Error(`Could not load ${file}`);
    return response.json();
  };
  const clamp = value => Math.max(0, Math.min(1, value));
  const percent = value => `${(100 * value).toFixed(2)}%`;
  const marginShade = (color, margin) => {
    if (margin < .05) return `color-mix(in srgb, ${color} 48%, white)`;
    if (margin < .15) return color;
    return `color-mix(in srgb, ${color} 72%, #101828)`;
  };
  const signed = value => `${value >= 0 ? "+" : ""}${(100 * value).toFixed(2)}`;
  const weightedShare = (rows, share) =>
    rows.reduce((total, row, i) => total + row.votes * share(row, i), 0) / rows.reduce((total, row) => total + row.votes, 0);

  const SHARE_UNITS = 10000;
  const sum = values => values.reduce((total, value) => total + value, 0);
  const unitsPct = units => percent(units / SHARE_UNITS);

  function roundShares(values, unitsTotal = SHARE_UNITS) {
    const total = sum(values);
    if (!total) return values.map((_, i) => i === 0 ? unitsTotal : 0);
    const exact = values.map(value => value * unitsTotal / total);
    const units = exact.map(Math.floor);
    const remainderOrder = exact.map((value, i) => [i, value - units[i]]).sort((a,b)=>b[1]-a[1]);
    for (const [i] of remainderOrder.slice(0, unitsTotal - sum(units))) units[i]++;
    return units;
  }

  function redistribute(values, changed, request, locks) {
    const peers = values.map((_, i) => i).filter(i => i !== changed && !locks[i]);
    if (locks[changed] || !peers.length) return values;
    const shares = values.slice();
    const available = shares[changed] + sum(peers.map(i => shares[i]));
    shares[changed] = Math.min(available, Math.max(0, Math.round(request)));
    const delta = shares[changed] - values[changed];
    let remaining = Math.abs(delta);
    let eligible = peers;
    while (remaining > 0) {
      const portion = Math.floor(remaining / eligible.length);
      const extras = remaining % eligible.length;
      eligible.forEach((i, rank) => {
        const amount = portion + (rank < extras ? 1 : 0);
        const moved = delta > 0 ? Math.min(shares[i], amount) : amount;
        shares[i] += delta > 0 ? -moved : moved;
        remaining -= moved;
      });
      if (delta > 0) eligible = eligible.filter(i => shares[i] > 0);
    }
    return shares;
  }

  function stateData(results, abbr, partyIds) {
    const fips = Object.keys(results.states).find(id => results.states[id].po === abbr);
    const national = [0, 0, 0, 0];
    for (const state of Object.values(results.states)) {
      national[0] += state.D;
      national[1] += state.R;
      if (state.p) {
        national[2] += state.p[1];
        national[3] += state.p[0];
      }
    }
    const national24 = national[0] / (national[0] + national[1]);
    const national20 = national[2] / (national[2] + national[3]);
    const dem = partyIds.indexOf("D"), rep = partyIds.indexOf("R");
    const independent = partyIds.indexOf("I");
    const other = independent >= 0 ? independent : partyIds.findIndex(id => id !== "D" && id !== "R");
    const rows = Object.entries(results.counties)
      .filter(([id, row]) => id.slice(0, 2) === fips && row.D + row.R > 0)
      .map(([id, row]) => {
        const twoParty = row.D + row.R;
        const votes = Math.max(twoParty, row.T);
        const demShare = row.D / twoParty;
        const priorVotes = row.p ? row.p[0] + row.p[1] : 0;
        const pvi = priorVotes ? .75 * (demShare - national24) + .25 * (row.p[1] / priorVotes - national20) : null;
        const counts = partyIds.map(() => 0);
        if (dem >= 0) counts[dem] = row.D;
        if (rep >= 0) counts[rep] = row.R;
        const unassigned = votes - sum(counts);
        if (other >= 0) counts[other] += unassigned;
        else if (dem >= 0 && rep >= 0) {
          counts[dem] += unassigned * demShare;
          counts[rep] += unassigned * (1 - demShare);
        } else counts[0] += unassigned;
        return { id, name: row.n, votes, base: counts.map(value => value / votes), pvi };
      });
    return { fips, rows };
  }

  // Each party that loses share supplies the parties that gain. Redistribute its loss across
  // counties with a common shift, or scale that shift by county lean in PVI mode.
  function swing(rows, targets, method) {
    const shifts = targets.map((target, i) => target / SHARE_UNITS - weightedShare(rows, row => row.base[i]));
    const gains = shifts.map(shift => Math.max(0, shift));
    const totalGains = sum(gains);
    const projected = rows.map(row => ({ ...row, shares: row.base.slice() }));
    if (totalGains < 1e-12) return projected;
    const weights = rows.map(row => method === "pvi" && row.pvi !== null ? 1 / (1 + Math.abs(row.pvi) / .25) : 1);
    shifts.forEach((shift, party) => {
      if (shift >= -1e-12) return;
      let low = 0, high = 4;
      const take = (row, rate, i) => Math.min(row.base[party], rate * weights[i]);
      for (let i = 0; i < 45; i++) {
        const mid = (low + high) / 2;
        if (weightedShare(rows, (row, j) => take(row, mid, j)) < -shift) low = mid;
        else high = mid;
      }
      rows.forEach((row, i) => {
        const loss = take(row, (low + high) / 2, i);
        projected[i].shares[party] -= loss;
        gains.forEach((gain, recipient) => { projected[i].shares[recipient] += loss * gain / totalGains; });
      });
    });
    return projected;
  }

  function rewind(feature) {
    const orient = rings => rings.forEach((ring, i) => {
      let area = 0;
      for (let j = 0; j < ring.length - 1; j++) {
        area += ring[j][0] * ring[j + 1][1] - ring[j + 1][0] * ring[j][1];
      }
      if ((i === 0 && area > 0) || (i > 0 && area < 0)) ring.reverse();
    });
    const { type, coordinates } = feature.geometry;
    if (type === "Polygon") orient(coordinates);
    if (type === "MultiPolygon") coordinates.forEach(orient);
    return feature;
  }

  async function mapPaths(fips) {
    if (!mapRequest) mapRequest = Promise.all([
      loadJson("geo.json"),
      import("https://cdn.jsdelivr.net/npm/d3-geo@3/+esm"),
      import("https://cdn.jsdelivr.net/npm/topojson-client@3/+esm")
    ]).catch(error => { mapRequest = null; throw error; });
    const [topology, geo, topo] = await mapRequest;
    if (maps.has(fips)) return maps.get(fips);
    const state = topology.objects.states.geometries.find(g => g.properties.i === fips);
    if (!state) return [];
    const stateFeature = rewind(topo.feature(topology, state));
    const [lon, lat] = geo.geoCentroid(stateFeature);
    const projection = geo.geoConicConformal().parallels([lat - 2, lat + 2]).rotate([-lon, 0]).center([0, lat])
      .fitExtent([[10, 10], [WIDTH - 10, HEIGHT - 10]], stateFeature);
    const path = geo.geoPath(projection);
    const features = topology.objects.counties.geometries
      .filter(g => g.properties.i.slice(0, 2) === fips)
      .map(g => ({ id: g.properties.i, d: path(rewind(topo.feature(topology, g))) }));
    maps.set(fips, features);
    return features;
  }

  function render(container, options) {
    const { states, parties, saved, onApply, onStateChange, onCountyChange, year, esc } = options;
    let selectedCounty = options.county;
    let projectedById = new Map(), votingAge = {};
    const integer = new Intl.NumberFormat("en-US");
    let current = options.state;
    const partyIds = parties.map(party => party.id);
    let source, rows = [], baseline = [], targets = [], locks = [], paths = [], loadId = 0;

    container.innerHTML = `
      <h3>County swing editor</h3>
      <p class="county-note">Adjust statewide party shares. The other unlocked parties split the change equally, and total votes stay at their ${year} levels.</p>
      <div class="county-controls">
        <label>State <select data-field="state">${states.map(([name, abbr]) => `<option value="${abbr}"${abbr === current ? " selected" : ""}>${esc(name)}</option>`).join("")}</select></label>
        <label>Swing method <select data-field="method"><option value="uniform">Uniform</option><option value="pvi">PVI-weighted</option></select></label>
      </div>
      <div class="county-party-sliders">${parties.map((party, i) => `
        <div class="county-party-row">
          <label for="county-slider-${i}"><span class="county-party-color" style="background:${esc(party.color)}"></span>${esc(party.name)}</label>
          <input id="county-slider-${i}" type="range" min="0" max="100" step=".01">
          <input type="number" min="0" max="100" step=".01" inputmode="decimal" aria-label="${esc(party.name)} target share (%)">
          <label class="county-lock"><input type="checkbox" aria-label="Lock ${esc(party.name)} share"> Lock</label>
        </div>`).join("")}
      </div>
      <div class="county-actions">
        <button type="button" class="scenario-btn" data-action="reset">Reset to ${year} shares</button>
        <button type="button" class="scenario-btn" data-action="apply">Apply to presidential map</button>
      </div>
      <p class="county-status" aria-live="polite">Loading county results...</p>
      <div class="county-visual">
        <div class="county-map"></div>
        <section class="county-details" aria-label="Selected county results"></section>
      </div>
      <div class="county-legend" aria-label="County winning margin legend">
        ${parties.map(party => `<div><strong>${esc(party.name)}</strong>
          ${[[.025,"Under 5 pp"],[.10,"5 to under 15 pp"],[.20,"15+ pp"]].map(([margin,label]) => `
            <span><i style="background:${esc(marginShade(party.color, margin))}"></i>${label}</span>`).join("")}
        </div>`).join("")}
        <span><i class="county-neutral"></i>Tied or no returns</span>
      </div>
      <div class="county-table"></div>
      <details><summary>How the swing works</summary>
        <p>Uniform shifts each losing party by the same number of percentage points across counties until its statewide target is met, bounded by how much it can lose in each county. Parties gaining support divide that shift according to their statewide gains.</p>
        <p>PVI-weighted scales that shift by <code>1 / (1 + |county lean| / 25 points)</code>. The county lean is based on the Democratic two-party share relative to the national two-party share, weighted 75% for 2024 and 25% for 2020. Areas with no comparable 2020 result get the full shift.</p>
        <p>Other 2024 votes start under Independent when that party is present. Split electoral districts keep their existing picks when you apply a statewide result. Alaska uses state House districts and Connecticut uses planning regions.
        <a href="https://zachzc3.github.io/politics/">County returns and boundaries</a></p>
      </details>`;
    const field = key => container.querySelector(`[data-field="${key}"]`);
    const state = field("state"), method = field("method");
    const status = container.querySelector(".county-status");
    const map = container.querySelector(".county-map");
    const details = container.querySelector(".county-details");
    const table = container.querySelector(".county-table");
    const apply = container.querySelector('[data-action="apply"]');
    const reset = container.querySelector('[data-action="reset"]');
    const controls = Array.from(container.querySelectorAll(".county-party-row"), group => ({
      slider: group.querySelector('input[type="range"]'),
      number: group.querySelector('input[type="number"]'),
      lock: group.querySelector('input[type="checkbox"]'),
    }));

    const rank = shares => {
      const ranked = shares.map((share, i) => ({ share, i })).sort((a,b)=>b.share-a.share);
      const margin = ranked[0].share - (ranked[1]?.share || 0);
      return { i: margin > 1e-10 ? ranked[0].i : -1, margin };
    };
    const sync = skipNumber => {
      const available = sum(targets.filter((_,i)=>!locks[i]));
      const unlocked = locks.filter(lock=>!lock).length;
      controls.forEach(({slider,number,lock}, i) => {
        const disabled = !rows.length || locks[i] || unlocked < 2;
        slider.disabled = number.disabled = disabled;
        lock.disabled = !rows.length;
        lock.checked = Boolean(locks[i]);
        slider.max = number.max = (disabled ? targets[i] ?? 10000 : available) / 100;
        slider.value = ((targets[i] ?? 0) / 100).toFixed(2);
        if (number !== skipNumber) number.value = slider.value;
        slider.setAttribute("aria-valuetext", unitsPct(targets[i] ?? 0));
      });
    };
    const showDetails = () => {
      const row = projectedById.get(selectedCounty);
      if (!row) {
        details.innerHTML = `<h4>County results</h4><p class="county-note">Select a county on the map or in the table to see its ${year} vote breakdown.</p>`;
        return;
      }
      const population = votingAge[row.id];
      const actualVotes = roundShares(row.base, row.votes);
      const projectedVotes = roundShares(row.shares, row.votes);
      details.innerHTML = `<p class="county-detail-year">${year} presidential election</p>
        <h4>${esc(row.name)}</h4>
        <dl class="county-detail-facts">
          <div><dt>Total votes</dt><dd>${integer.format(row.votes)}</dd></div>
          <div><dt>Estimated turnout</dt><dd>${population ? percent(row.votes / population) : "Unavailable"}</dd></div>
        </dl>
        ${population ? `<p class="county-note">Votes divided by ${integer.format(population)} voting-age citizens. <a href="https://www.census.gov/programs-surveys/decennial-census/about/voting-rights/cvap/2020-2024-CVAP.html">Census ACS estimate</a></p>` : ""}
        <div class="county-breakdown"><table><thead><tr><th scope="col">Party</th><th scope="col">Actual</th><th scope="col">Scenario</th></tr></thead><tbody>
          ${parties.map((party,i)=>`<tr><th scope="row"><span class="county-party-color" style="background:${esc(party.color)}"></span>${esc(party.name)}</th>
            <td><strong>${percent(row.base[i])}</strong><small>${integer.format(actualVotes[i])} votes</small></td>
            <td><strong>${percent(row.shares[i])}</strong><small>${integer.format(projectedVotes[i])} votes</small></td></tr>`).join("")}
        </tbody></table></div>`;
    };
    const highlightCounty = () => {
      for (const path of paths) {
        const selected = path.dataset.county === selectedCounty;
        path.classList.toggle("county-selected",selected);
        if (path.hasAttribute("role")) path.setAttribute("aria-pressed",selected);
      }
      for (const row of table.querySelectorAll("[data-county-select]")) {
        const selected = row.dataset.countySelect === selectedCounty;
        row.classList.toggle("county-selected",selected);
        row.querySelector("button").setAttribute("aria-pressed",selected);
      }
    };
    const selectCounty = id => {
      if (!projectedById.has(id)) return;
      selectedCounty = id;
      onCountyChange(id);
      showDetails();
      highlightCounty();
    };
    const show = skipNumber => {
      sync(skipNumber);
      if (!rows.length) return;
      const projected = swing(rows, targets, method.value);
      projectedById = new Map(projected.map(row => [row.id, row]));
      const isFlip = row => rank(row.shares).i !== rank(row.base).i;
      const flips = projected.filter(isFlip).length;
      const leader = rank(targets.map(value => value / SHARE_UNITS));
      status.textContent = `Total ${unitsPct(sum(targets))} | ${leader.i < 0 ? "Statewide tie" : `${parties[leader.i].name} +${(100 * leader.margin).toFixed(2)} pp statewide`} | ${flips} areas change leader`;
      for (const countyPath of paths) {
        const row = projectedById.get(countyPath.dataset.county);
        const result = row && rank(row.shares);
        const winner = result && parties[result.i];
        countyPath.setAttribute("fill", winner ? marginShade(winner.color,result.margin) : "var(--map-empty)");
        countyPath.firstElementChild.textContent = row
          ? `${row.name} | ${winner ? `${winner.name} +${(100 * result.margin).toFixed(2)} pp` : "Tied"} | ${parties.map((p,i)=>`${p.abbr} ${percent(row.shares[i])}`).join(" / ")}`
          : "No returns";
      }
      projected.sort((a,b)=>Number(isFlip(b))-Number(isFlip(a)) || b.votes-a.votes);
      table.innerHTML = `<table><thead><tr><th scope="col">County or district</th>${parties.map(p=>`<th scope="col">${esc(p.abbr)}</th>`).join("")}<th scope="col">Lean</th></tr></thead><tbody>
        ${projected.map(row=>`<tr data-county-select="${row.id}"${isFlip(row) ? ' class="county-flip"' : ""}><th scope="row"><button type="button" class="county-row-button">${esc(row.name)}</button></th>
        ${row.shares.map((share,i)=>`<td title="${year}: ${percent(row.base[i])}">${percent(share)} <small>${signed(share-row.base[i])} pp</small></td>`).join("")}
        <td>${row.pvi === null ? "n/a" : `${row.pvi >= 0 ? "D" : "R"}+${(100 * Math.abs(row.pvi)).toFixed(1)}`}</td></tr>`).join("")}
        </tbody></table>`;
      showDetails();
      highlightCounty();
    };
    const loadState = async () => {
      const id = ++loadId;
      rows = []; paths = []; projectedById = new Map();
      apply.disabled = reset.disabled = true;
      table.innerHTML = "";
      map.textContent = "";
      showDetails();
      const region = stateData(source, current, partyIds);
      rows = region.rows;
      if (!rows.length) { status.textContent = "No county-level results are available for this selection."; sync(); return; }
      baseline = roundShares(partyIds.map((_,i)=>weightedShare(rows, row=>row.base[i])));
      const scenario = saved[current];
      targets = baseline.slice();
      locks = partyIds.map(id=>Boolean(scenario?.locks?.includes(id)));
      if (scenario?.shares) {
        const values = partyIds.map(id=>Math.max(0, Number(scenario.shares[id]) || 0));
        if (sum(values)) targets = roundShares(values);
      } else if (Number.isFinite(scenario?.target) && partyIds.includes("D") && partyIds.includes("R")) {
        const dem = partyIds.indexOf("D"), rep = partyIds.indexOf("R");
        const majorPartyShare = baseline[dem] + baseline[rep];
        targets[dem] = Math.round(majorPartyShare * scenario.target);
        targets[rep] = majorPartyShare - targets[dem];
      }
      method.value = scenario?.method || "uniform";
      apply.disabled = reset.disabled = false;
      show();
      try {
        const features = await mapPaths(region.fips);
        if (id !== loadId || !container.isConnected) return;
        map.innerHTML = `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="Projected county winners by margin">
          ${features.filter(feature=>feature.d).map(feature=>`<path data-county="${feature.id}" d="${feature.d}"><title></title></path>`).join("")}</svg>`;
        paths = Array.from(map.querySelectorAll("[data-county]"));
        for (const path of paths) {
          const row = projectedById.get(path.dataset.county);
          if (!row) continue;
          path.setAttribute("role","button");
          path.setAttribute("tabindex","0");
          path.setAttribute("aria-label",row.name);
        }
        show();
      } catch {
        if (id === loadId && container.isConnected) map.textContent = "Map boundaries could not load. County results are available below.";
      }
    };
    controls.forEach(({slider,number,lock}, i) => {
      let dragStart, numberStart;
      slider.addEventListener("pointerdown", ()=>{ dragStart = targets.slice(); });
      slider.addEventListener("pointerup", ()=>{ dragStart = null; });
      slider.addEventListener("pointercancel", ()=>{ dragStart = null; });
      slider.addEventListener("input", ()=>{
        targets = redistribute(dragStart || targets,i,slider.valueAsNumber * 100,locks);
        show();
      });
      number.addEventListener("focus", ()=>{ numberStart = targets.slice(); });
      number.addEventListener("input", ()=>{
        if (!Number.isFinite(number.valueAsNumber)) return;
        targets = redistribute(numberStart || targets,i,number.valueAsNumber * 100,locks);
        show(number);
      });
      number.addEventListener("blur", ()=>{
        numberStart = null;
        sync();
      });
      lock.addEventListener("change", ()=>{ locks[i] = lock.checked; sync(); });
    });
    map.addEventListener("click", e=>selectCounty(e.target.closest("[data-county]")?.dataset.county));
    map.addEventListener("keydown", e=>{
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      selectCounty(e.target.closest("[data-county]")?.dataset.county);
    });
    table.addEventListener("click",e=>selectCounty(e.target.closest("[data-county-select]")?.dataset.countySelect));
    state.addEventListener("change", ()=>{
      current = state.value;
      selectedCounty = null;
      onCountyChange(null);
      onStateChange(current);
      loadState();
    });
    method.addEventListener("change", show);
    reset.addEventListener("click", ()=>{ targets = baseline.slice(); locks = partyIds.map(()=>false); show(); });
    apply.addEventListener("click", ()=>{
      const leader = rank(targets.map(value=>value / SHARE_UNITS));
      onApply(current,{
        shares: Object.fromEntries(partyIds.map((id,i)=>[id,targets[i]])),
        method: method.value,
        locks: partyIds.filter((_,i)=>locks[i]),
      },partyIds[leader.i]);
    });

    state.disabled = apply.disabled = reset.disabled = true;
    sync();
    if (!resultsRequest) resultsRequest = loadJson("results.json").catch(error=>{ resultsRequest = null; throw error; });
    if (!turnoutRequest) turnoutRequest = loadJson("county_cvap_2024.json?v=1", "").catch(()=>{
      turnoutRequest = null;
      return {};
    });
    turnoutRequest.then(data=>{
      if (!container.isConnected) return;
      votingAge = data;
      showDetails();
    });
    resultsRequest.then(results=>{
      if (!container.isConnected) return;
      source = results;
      state.disabled = false;
      loadState();
    }).catch(()=>{ status.textContent = "County results could not load. Reopen Counties to try again."; });
  }
  return { render, stateData, swing, weightedShare, roundShares, redistribute };
})();
