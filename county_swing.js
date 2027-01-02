const CountySwing = (() => {
  const SOURCE = "https://zachzc3.github.io/politics/data/";
  const WIDTH = 580, HEIGHT = 270;
  let resultsRequest, mapRequest, turnoutRequest;
  let clearSelection = () => {}; // set by render() for the panel now on screen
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
  const REAL_COLORS = [
    {name:"Democratic", color:"#2876bd"},
    {name:"Republican", color:"#c3343a"},
    {name:"Other", color:"#7653a8"},
  ];
  const MARGIN_BANDS = [[.025,"Under 5 pp"], [.10,"5 to under 15 pp"], [.20,"15+ pp"]];
  const TURNOUT_BANDS = [
    [.50,"#f5deb1","Under 50%"], [.60,"#e5b866","50 to under 60%"],
    [.70,"#b8792d","60 to under 70%"], [Infinity,"#74501d","70% or higher"],
  ];
  const EMPTY_FILL = "var(--map-empty)";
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

  // Returns a function giving a county's or state's lean against the nation: 75% 2024, 25% 2020.
  function leanAgainstNation(results) {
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
    return row => {
      const priorVotes = row.p ? row.p[0] + row.p[1] : 0;
      return priorVotes ? .75 * (row.D / (row.D + row.R) - national24) + .25 * (row.p[1] / priorVotes - national20) : null;
    };
  }

  function stateData(results, abbr, partyIds, includedStates) {
    const fips = abbr === "US" ? "US" : Object.keys(results.states).find(id => results.states[id].po === abbr);
    const lean = leanAgainstNation(results);
    const dem = partyIds.indexOf("D"), rep = partyIds.indexOf("R");
    const independent = partyIds.indexOf("I");
    const other = independent >= 0 ? independent : partyIds.findIndex(id => id !== "D" && id !== "R");
    const rows = Object.entries(results.counties)
      .filter(([id, row]) => {
        const prefix = id.slice(0, 2);
        return row.D + row.R > 0 && (fips === "US"
          ? !includedStates || includedStates.has(results.states[prefix]?.po)
          : prefix === fips);
      })
      .map(([id, row]) => {
        const twoParty = row.D + row.R;
        const votes = Math.max(twoParty, row.T);
        const demShare = row.D / twoParty;
        const pvi = lean(row);
        const counts = partyIds.map(() => 0);
        if (dem >= 0) counts[dem] = row.D;
        if (rep >= 0) counts[rep] = row.R;
        const unassigned = votes - sum(counts);
        if (other >= 0) counts[other] += unassigned;
        else if (dem >= 0 && rep >= 0) {
          counts[dem] += unassigned * demShare;
          counts[rep] += unassigned * (1 - demShare);
        } else counts[0] += unassigned;
        const actual = [row.D / votes, row.R / votes, (votes - twoParty) / votes];
        return { id, name: row.n, state: results.states[id.slice(0, 2)].po, votes, actual, base: counts.map(value => value / votes), pvi };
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

  // Black or white lettering for a fill made by marginShade (a hex colour, or one mixed with another).
  function inkOn(fill) {
    const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const mixed = fill.match(/(#[0-9a-f]{6}) (\d+)%, (white|#[0-9a-f]{6})/i);
    let color = /^#[0-9a-f]{6}$/i.test(fill) ? channels(fill) : null;
    if (mixed) {
      const from = channels(mixed[1]), to = channels(mixed[3] === "white" ? "#ffffff" : mixed[3]), share = mixed[2] / 100;
      color = from.map((value, i) => value * share + to[i] * (1 - share));
    }
    return color && (color[0] * 299 + color[1] * 587 + color[2] * 114) / 1000 < 110 ? "#fff" : "#000";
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
    const national = fips === "US";
    const height = national ? 360 : HEIGHT;
    const extent = [[10, 10], [WIDTH - 10, height - 10]];
    let projection;
    if (national) {
      const states = topo.feature(topology, topology.objects.states);
      states.features.forEach(rewind);
      projection = geo.geoAlbersUsa().fitExtent(extent, states);
    } else {
      const state = topology.objects.states.geometries.find(g => g.properties.i === fips);
      if (!state) return {features: [], height};
      const stateFeature = rewind(topo.feature(topology, state));
      const [lon, lat] = geo.geoCentroid(stateFeature);
      projection = geo.geoConicConformal().parallels([lat - 2, lat + 2]).rotate([-lon, 0]).center([0, lat])
        .fitExtent(extent, stateFeature);
    }
    const path = geo.geoPath(projection);
    const features = topology.objects.counties.geometries
      .filter(g => national || g.properties.i.slice(0, 2) === fips)
      .map(g => ({ id: g.properties.i, d: path(rewind(topo.feature(topology, g))) }));
    const result = {features, height};
    maps.set(fips, result);
    return result;
  }

  function render(container, options) {
    const { states, parties, saved, onApply, onStateChange, onCountyChange, onModeChange, onColorChange, onLayerChange, buildStateMap, projectOutcome, year, esc } = options;
    const includedStates = new Set(states.map(([,abbr])=>abbr));
    let national = options.mode !== "state";
    let layer = options.layer;
    const showingStates = () => national && layer === "states";
    let selectedCounty = options.county; // a county id, or a state abbreviation on the states layer
    let projectedById = new Map(), votingAge = {};
    const integer = new Intl.NumberFormat("en-US");
    let current = options.state || states[0]?.[1];
    const regionKey = () => national ? "US" : current;
    const scopeName = () => national ? "nationwide" : "statewide";
    const countyName = row => row.isState ? row.name : national ? `${row.name}, ${row.state}` : row.name;
    let orderedRows = [], tableLimit = 75;
    const drafts = new Map();
    const partyIds = parties.map(party => party.id);
    let source, rows = [], baseline = [], targets = [], locks = [], paths = [], mapId = 0;

    container.innerHTML = `
      <h3>County swing editor</h3>
      <p class="county-note">Adjust party shares across the selected area. The other unlocked parties split the change equally, and total votes stay at their ${year} levels.</p>
      <div class="view-toggle county-mode" role="group" aria-label="County map view">
        <button type="button" class="view-toggle-btn" data-mode="national">Nationwide</button>
        <button type="button" class="view-toggle-btn" data-mode="state">State</button>
      </div>
      <div class="county-controls">
        <label data-state-control>State <select data-field="state">${states.map(([name, abbr]) => `<option value="${abbr}"${abbr === current ? " selected" : ""}>${esc(name)}</option>`).join("")}</select></label>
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
        <button type="button" class="btn-primary" data-action="apply">Apply to presidential map</button>
        <button type="button" class="btn-secondary" data-action="reset">Reset to ${year} shares</button>
      </div>
      <div class="county-status-row">
        <p class="county-status" aria-live="polite">Loading county results...</p>
        <div class="county-ev-preview" data-ev-preview aria-live="polite"></div>
      </div>
      <div class="county-controls county-color-controls">
        <div class="view-toggle" role="group" aria-label="Map detail" data-layer-control>
          <button type="button" class="view-toggle-btn" data-layer="counties">Counties</button>
          <button type="button" class="view-toggle-btn" data-layer="states">States</button>
        </div>
        <label>Map colors <select data-field="colors">
          <option value="scenario">Scenario margin</option>
          <option value="actual">Actual ${year} margin</option>
          <option value="shift">Margin shift from ${year}</option>
          <option value="turnout">Actual ${year} turnout</option>
        </select></label>
        <p class="county-note" data-color-explanation></p>
      </div>
      <div class="county-visual">
        <div class="county-map"></div>
        <section class="county-details" aria-label="Selected county results"></section>
      </div>
      <div class="county-legend" aria-label="County map color legend"></div>
      <label class="county-search"><span data-search-label>Find a county</span> <input type="search" data-field="search" placeholder="County name or state abbreviation"></label>
      <div class="county-table"></div>
      <button type="button" class="scenario-btn county-more" hidden>Show more counties</button>
      <details><summary>How the swing works</summary>
        <p>Uniform shifts each losing party by the same number of percentage points across counties until its statewide target is met, bounded by how much it can lose in each county. Parties gaining support divide that shift according to their statewide gains.</p>
        <p>PVI-weighted scales that shift by <code>1 / (1 + |county lean| / 25 points)</code>. The county lean is based on the Democratic two-party share relative to the national two-party share, weighted 75% for 2024 and 25% for 2020. Areas with no comparable 2020 result get the full shift.</p>
        <p>Other 2024 votes start under Independent when that party is present. If a district’s picked party has zero modeled votes statewide, its electoral vote goes to the modeled statewide winner. Alaska uses state House districts and Connecticut uses planning regions.
        <a href="https://zachzc3.github.io/politics/">County returns and boundaries</a></p>
      </details>`;
    const field = key => container.querySelector(`[data-field="${key}"]`);
    const state = field("state"), method = field("method"), search = field("search");
    const colors = field("colors");
    colors.value = options.colors;
    const legend = container.querySelector(".county-legend");
    const colorExplanation = container.querySelector("[data-color-explanation]");
    const more = container.querySelector(".county-more");
    const visual = container.querySelector(".county-visual");
    const stateControl = container.querySelector("[data-state-control]");
    const modeButtons = Array.from(container.querySelectorAll("[data-mode]"));
    const layerControl = container.querySelector("[data-layer-control]");
    const layerButtons = Array.from(container.querySelectorAll("[data-layer]"));
    const searchLabel = container.querySelector("[data-search-label]");
    const renderMode = () => {
      stateControl.hidden = national;
      layerControl.hidden = !national;
      for (const button of layerButtons) {
        const active = button.dataset.layer === layer;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", active);
      }
      map.classList.toggle("county-states", showingStates());
      searchLabel.textContent = showingStates() ? "Find a state" : "Find a county";
      search.placeholder = showingStates() ? "State name" : "County name or state abbreviation";
      visual.classList.toggle("county-national", national);
      for (const button of modeButtons) {
        const active = button.dataset.mode === (national ? "national" : "state");
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", active);
      }
    };
    const status = container.querySelector(".county-status");
    const evPreview = container.querySelector("[data-ev-preview]");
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
    const populationOf = row => row.isState ? row.population : votingAge[row.id];
    const turnoutOf = row => (row.isState ? row.turnoutVotes : row.votes) / populationOf(row);
    const swatch = (color,label) => `<span><i style="background:${esc(color)}"></i>${label}</span>`;
    const renderLegend = () => {
      const scheme = colors.value;
      const modeText = {
        scenario: "Projected winner and margin using your sliders.",
        actual: `Recorded ${year} winners and margins.`,
        shift: `Change in the Democratic minus Republican margin since ${year}. Blue is a shift toward Democrats. Red is a shift toward Republicans.`,
        turnout: `Estimated ${year} turnout, using votes divided by voting-age citizens.`,
      };
      colorExplanation.textContent = modeText[scheme];
      if (scheme === "turnout") {
        legend.innerHTML = TURNOUT_BANDS.map(([,color,label])=>swatch(color,label)).join("") + swatch(EMPTY_FILL,"No turnout data");
        return;
      }
      const sides = scheme === "actual" ? REAL_COLORS : scheme === "shift"
        ? [{...REAL_COLORS[0],name:"Shift toward Democrats"},{...REAL_COLORS[1],name:"Shift toward Republicans"}]
        : parties;
      legend.innerHTML = sides.map(side=>`<div><strong>${esc(side.name)}</strong>
        ${MARGIN_BANDS.map(([margin,label])=>swatch(marginShade(side.color,margin),label)).join("")}</div>`).join("") +
        swatch(EMPTY_FILL,scheme === "shift" ? "No change or no returns" : "Tied or no returns");
    };
    const dem = partyIds.indexOf("D"), rep = partyIds.indexOf("R");
    // District circles only make sense beside projected winners, so the other colour modes drop them.
    const drawStateMap = () => {
      const svg = buildStateMap(computeStateWinners(), colors.value === "scenario");
      svg.setAttribute("role","group");
      paths = [];
      for (const shape of svg.querySelectorAll("path[data-state], [data-coast-state]")) {
        const abbr = shape.dataset.state || shape.dataset.coastState;
        const row = projectedById.get(abbr);
        if (!row) continue;
        if (shape.dataset.state) shape.prepend(document.createElementNS(svg.namespaceURI,"title"));
        shape.dataset.county = abbr;
        shape.setAttribute("role","button");
        shape.setAttribute("tabindex","0");
        shape.setAttribute("aria-pressed","false");
        shape.setAttribute("aria-label",row.name);
        paths.push(shape);
      }
      map.replaceChildren(svg);
    };
    const paintMap = () => {
      const scheme = colors.value;
      if (showingStates()) drawStateMap();
      map.querySelector("svg")?.setAttribute("aria-label", `${showingStates() ? "State" : "County"} map: ${colors.selectedOptions[0]?.textContent}`);
      for (const path of paths) {
        const row = projectedById.get(path.dataset.county);
        let fill = EMPTY_FILL, description = "No returns";
        if (row && scheme === "turnout") {
          const population = populationOf(row);
          if (population) {
            const turnout = turnoutOf(row);
            fill = TURNOUT_BANDS.find(([upper])=>turnout < upper)[1];
            description = `Estimated turnout ${percent(turnout)} | ${integer.format(row.votes)} votes`;
          } else description = "No turnout data";
        } else if (row && scheme === "shift") {
          const change = (row.shares[dem] || 0) - (row.shares[rep] || 0) - (row.actual[0] - row.actual[1]);
          if (Math.abs(change) > 1e-10) fill = marginShade(REAL_COLORS[change > 0 ? 0 : 1].color, Math.abs(change));
          description = `Democratic minus Republican margin: ${signed(change)} pp from ${year}`;
        } else if (row) {
          const actual = scheme === "actual";
          const result = actual ? row.actualLeader : row.leader;
          const sides = actual ? REAL_COLORS : parties;
          const winner = sides[result.i];
          if (winner) fill = marginShade(winner.color,result.margin);
          description = winner ? `${winner.name} +${(100 * result.margin).toFixed(2)} pp` : "Tied";
          if (!actual) description += ` | ${parties.map((party,i)=>`${party.abbr} ${percent(row.shares[i])}`).join(" / ")}`;
        }
        const shape = path.querySelector("rect") || path;
        if (shape.getAttribute("fill") !== fill) shape.setAttribute("fill",fill);
        if (row?.isState) {
          const labels = path.dataset.state
            ? row.id === "HI" ? [] : map.querySelectorAll(`[data-label-state="${row.id}"]`) // Hawaii's label is in the ocean
            : path.querySelectorAll("text");
          for (const label of labels) label.style.fill = inkOn(fill);
        }
        path.firstElementChild.textContent = row ? `${countyName(row)} | ${description}` : description;
      }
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
        const unit = showingStates() ? "state" : "county";
        details.innerHTML = `<h4>${unit === "state" ? "State" : "County"} results</h4><p class="county-note">Select a ${unit} on the map or in the table to see its ${year} vote breakdown.</p>`;
        return;
      }
      const population = populationOf(row);
      const actualVotes = roundShares(row.base, row.votes);
      const projectedVotes = roundShares(row.shares, row.votes);
      details.innerHTML = `<p class="county-detail-year">${year} presidential election</p>
        <h4>${esc(countyName(row))}</h4>
        <dl class="county-detail-facts">
          <div><dt>Total votes</dt><dd>${integer.format(row.votes)}</dd></div>
          <div><dt>Estimated turnout</dt><dd>${population ? percent(turnoutOf(row)) : "Unavailable"}</dd></div>
        </dl>
        ${population ? `<p class="county-note">Votes divided by ${integer.format(population)} voting-age citizens. <a href="https://www.census.gov/programs-surveys/decennial-census/about/voting-rights/cvap/2020-2024-CVAP.html">Census ACS estimate</a></p>` : ""}
        <div class="county-breakdown"><table><thead><tr><th scope="col">Party</th><th scope="col">Actual</th><th scope="col">Scenario</th></tr></thead><tbody>
          ${parties.map((party,i)=>`<tr><th scope="row"><span class="county-party-color" style="background:${esc(party.color)}"></span>${esc(party.name)}</th>
            <td><strong>${percent(row.base[i])}</strong><small>${integer.format(actualVotes[i])} votes</small></td>
            <td><strong>${percent(row.shares[i])}</strong><small>${integer.format(projectedVotes[i])} votes</small></td></tr>`).join("")}
        </tbody></table></div>`;
    };
    const highlightCounty = () => {
      // A small Northeast state has two shapes: its outline and its box beside the map.
      const setSelected = (selector, on) => map.querySelectorAll(selector).forEach(shape => {
        shape.classList.toggle("county-selected",on);
        shape.setAttribute("aria-pressed",on);
      });
      setSelected(".county-selected",false);
      if (selectedCounty) setSelected(`[data-county="${selectedCounty}"]`,true);
      const outline = showingStates() && map.querySelector("path.county-selected");
      if (outline) { // raise it so its neighbours don't cover half of the outline
        const focused = document.activeElement === outline;
        outline.parentNode.insertBefore(outline, outline.parentNode.querySelector(".map-labels, circle"));
        if (focused) outline.focus();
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
    clearSelection = () => {
      if (!selectedCounty) return;
      selectedCounty = null;
      onCountyChange(null);
      showDetails();
      highlightCounty();
    };
    const renderTable = () => {
      const query = search.value.trim().toLowerCase();
      const matching = query ? orderedRows.filter(row=>countyName(row).toLowerCase().includes(query) ||
        states.find(([,abbr])=>abbr===row.state)?.[0].toLowerCase().includes(query)) : orderedRows;
      const shown = matching.slice(0,tableLimit);
      table.innerHTML = shown.length ? `<table><thead><tr><th scope="col">${showingStates() ? "State" : "County or district"}</th>${parties.map(p=>`<th scope="col">${esc(p.abbr)}</th>`).join("")}<th scope="col">Lean</th></tr></thead><tbody>
        ${shown.map(row=>`<tr data-county-select="${row.id}"${row.flipped ? ' class="county-flip"' : ""}><th scope="row"><button type="button" class="county-row-button">${esc(countyName(row))}</button></th>
        ${row.shares.map((share,i)=>`<td title="${year}: ${percent(row.base[i])}">${percent(share)} <small>${signed(share-row.base[i])} pp</small></td>`).join("")}
        <td>${row.pvi === null ? "n/a" : `${row.pvi >= 0 ? "D" : "R"}+${(100 * Math.abs(row.pvi)).toFixed(1)}`}</td></tr>`).join("")}
        </tbody></table>` : '<p class="county-note">Nothing matches your search.</p>';
      more.hidden = shown.length >= matching.length;
      more.textContent = `Show more counties (${shown.length.toLocaleString()} of ${matching.length.toLocaleString()})`;
      highlightCounty();
    };

    let projectedCounties = [];
    const countiesByState = () => {
      const byState = new Map();
      for (const row of projectedCounties) {
        const stateRows = byState.get(row.state) || [];
        stateRows.push(row);
        byState.set(row.state, stateRows);
      }
      return byState;
    };
    // Adds each state's counties into one row of the same shape, so the map, table and details
    // treat a state just like a county.
    const stateRowsFrom = () => {
      const lean = leanAgainstNation(source);
      const recorded = new Map(Object.values(source.states).map(row => [row.po, row]));
      return Array.from(countiesByState(), ([abbr, counties]) => {
        const average = key => counties[0][key].map((_, i) => weightedShare(counties, row => row[key][i]));
        const counted = counties.filter(row => votingAge[row.id]);
        return {
          id: abbr, state: abbr, isState: true,
          name: states.find(entry => entry[1] === abbr)?.[0] || abbr,
          votes: sum(counties.map(row => row.votes)),
          actual: average("actual"), base: average("base"), shares: average("shares"),
          pvi: lean(recorded.get(abbr)),
          population: sum(counted.map(row => votingAge[row.id])),
          turnoutVotes: sum(counted.map(row => row.votes)),
        };
      });
    };
    const computeStateWinners = () => {
      return Array.from(countiesByState(), ([abbr, stateRows]) => {
        const shares = partyIds.map((_, i) => weightedShare(stateRows, row => row.shares[i]));
        const zeroParties = partyIds.filter((_, i) => shares[i] <= 1e-10);
        const res = rank(shares);
        return [abbr, partyIds[res.i], zeroParties, res.margin];
      });
    };

    const show = skipNumber => {
      sync(skipNumber);
      if (!rows.length) return;
      projectedCounties = swing(rows, targets, method.value);
      const projected = showingStates() ? stateRowsFrom() : projectedCounties.slice();
      projectedById = new Map(projected.map(row => [row.id, row]));
      for (const row of projected) {
        row.leader = rank(row.shares);
        row.actualLeader = rank(row.actual);
        row.flipped = row.leader.i !== rank(row.base).i;
      }
      const flips = projected.filter(row=>row.flipped).length;
      const leader = rank(targets.map(value => value / SHARE_UNITS));
      status.textContent = `Total ${unitsPct(sum(targets))} | ${leader.i < 0 ? `Tie ${scopeName()}` : `${parties[leader.i].name} +${(100 * leader.margin).toFixed(2)} pp ${scopeName()}`} | ${flips} ${showingStates() ? (flips === 1 ? "state changes" : "states change") : "areas change"} leader`;
      if (projectOutcome && evPreview) {
        const winners = computeStateWinners();
        evPreview.innerHTML = projectOutcome(regionKey(), winners) || "";
      }
      paintMap();
      orderedRows = projected.sort((a,b)=>Number(b.flipped)-Number(a.flipped) || b.votes-a.votes);
      renderTable();
      showDetails();
    };
    const scenarioSnapshot = () => ({
      shares: Object.fromEntries(partyIds.map((id,i)=>[id,targets[i]])),
      method: method.value,
      locks: partyIds.filter((_,i)=>locks[i]),
    });
    const rememberDraft = () => { if (rows.length) drafts.set(regionKey(),scenarioSnapshot()); };
    // The states layer is drawn by paintMap() instead, from outlines already on the page.
    const drawCountyMap = async fips => {
      const id = ++mapId;
      if (showingStates()) return;
      try {
        const {features, height} = await mapPaths(fips);
        if (id !== mapId || !container.isConnected) return;
        map.innerHTML = `<svg viewBox="0 0 ${WIDTH} ${height}" role="group" aria-label="Projected county winners by margin">
          ${features.filter(feature=>feature.d).map(feature=>`<path data-county="${feature.id}" d="${feature.d}"><title></title></path>`).join("")}</svg>`;
        paths = Array.from(map.querySelectorAll("[data-county]"));
        for (const path of paths) {
          const row = projectedById.get(path.dataset.county);
          if (!row) continue;
          path.setAttribute("role","button");
          path.setAttribute("tabindex",national ? "-1" : "0");
          path.setAttribute("aria-pressed","false");
          path.setAttribute("aria-label",countyName(row));
        }
        show();
      } catch {
        if (id === mapId && container.isConnected) map.textContent = "Map boundaries could not load. County results are available below.";
      }
    };
    const loadState = () => {
      rows = []; paths = []; projectedCounties = []; projectedById = new Map(); orderedRows = [];
      tableLimit = 75;
      search.value = "";
      search.disabled = true;
      more.hidden = true;
      apply.disabled = reset.disabled = true;
      table.innerHTML = "";
      map.textContent = "";
      showDetails();
      const region = stateData(source, regionKey(), partyIds, includedStates);
      rows = region.rows;
      if (!rows.length) { status.textContent = "No county-level results are available for this selection."; sync(); return; }
      baseline = roundShares(partyIds.map((_,i)=>weightedShare(rows, row=>row.base[i])));
      const scenario = drafts.get(regionKey()) || saved[regionKey()];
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
      apply.disabled = reset.disabled = search.disabled = false;
      show();
      drawCountyMap(region.fips);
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
    search.addEventListener("input",()=>{ tableLimit = 75; renderTable(); });
    more.addEventListener("click",()=>{ tableLimit += 75; renderTable(); });
    for (const button of modeButtons) button.addEventListener("click", ()=>{
      const nextNational = button.dataset.mode === "national";
      if (national === nextNational) return;
      rememberDraft();
      if (layer === "states") clearSelection(); // the two modes would read the selection differently
      national = nextNational;
      onModeChange(national ? "national" : "state");
      renderMode();
      apply.textContent = national ? "Apply nationwide scenario" : "Apply state to presidential map";
      if (source) loadState();
    });
    for (const button of layerButtons) button.addEventListener("click", ()=>{
      if (layer === button.dataset.layer) return;
      layer = button.dataset.layer;
      onLayerChange(layer);
      clearSelection();
      tableLimit = 75;
      search.value = "";
      paths = [];
      map.textContent = "";
      renderMode();
      show();
      if (rows.length) drawCountyMap("US");
    });
    state.addEventListener("change", ()=>{
      rememberDraft();
      current = state.value;
      selectedCounty = null;
      onCountyChange(null);
      onStateChange(current);
      loadState();
    });
    method.addEventListener("change", show);
    colors.addEventListener("change", ()=>{
      onColorChange(colors.value);
      renderLegend();
      paintMap();
      highlightCounty();
    });
    reset.addEventListener("click", ()=>{ targets = baseline.slice(); locks = partyIds.map(()=>false); show(); });
    apply.addEventListener("click", ()=>{
      onApply(regionKey(), scenarioSnapshot(), computeStateWinners());
    });

    state.disabled = apply.disabled = reset.disabled = search.disabled = true;
    renderMode();
    renderLegend();
    apply.textContent = national ? "Apply nationwide scenario" : "Apply state to presidential map";
    sync();
    if (!resultsRequest) resultsRequest = loadJson("results.json").catch(error=>{ resultsRequest = null; throw error; });
    if (!turnoutRequest) turnoutRequest = loadJson("county_cvap_2024.json?v=1", "").catch(()=>{
      turnoutRequest = null;
      return {};
    });
    turnoutRequest.then(data=>{
      if (!container.isConnected) return;
      votingAge = data;
      if (showingStates()) { show(); return; } // state rows carry their own turnout totals
      showDetails();
      if (colors.value === "turnout") paintMap();
    });
    resultsRequest.then(results=>{
      if (!container.isConnected) return;
      source = results;
      state.disabled = false;
      loadState();
    }).catch(()=>{ status.textContent = "County results could not load. Reopen Counties to try again."; });
  }
  return { render, stateData, swing, weightedShare, roundShares, redistribute, clearSelection: () => clearSelection() };
})();
