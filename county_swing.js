const CountySwing = (() => {
  const SOURCE = "https://zachzc3.github.io/politics/data/";
  const WIDTH = 580, HEIGHT = 270;
  let resultsRequest, mapRequest;
  const maps = new Map();
  const loadJson = async file => {
    const response = await fetch(SOURCE + file);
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
    rows.reduce((total, row) => total + row.votes * share(row), 0) / rows.reduce((total, row) => total + row.votes, 0);

  function stateData(results, abbr) {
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
    const rows = Object.entries(results.counties)
      .filter(([id, row]) => id.slice(0, 2) === fips && row.D + row.R > 0)
      .map(([id, row]) => {
        const votes = row.D + row.R;
        const base = row.D / votes;
        const priorVotes = row.p ? row.p[0] + row.p[1] : 0;
        const pvi = priorVotes ? .75 * (base - national24) + .25 * (row.p[1] / priorVotes - national20) : null;
        return { id, name: row.n, votes, base, pvi };
      });
    return { fips, rows };
  }

  function swing(rows, target, method) {
    const weights = new Map(rows.map(row => [row.id,
      method === "pvi" && row.pvi !== null ? 1 / (1 + Math.abs(row.pvi) / .25) : 1]));
    const projected = (row, shift) => clamp(row.base + shift * weights.get(row.id));
    let low = -4, high = 4;
    for (let i = 0; i < 45; i++) {
      const mid = (low + high) / 2;
      if (weightedShare(rows, row => projected(row, mid)) < target) low = mid;
      else high = mid;
    }
    const shift = (low + high) / 2;
    return rows.map(row => ({ ...row, share: target === 0 || target === 1 ? target : projected(row, shift) }));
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
    const { states, parties, saved, onApply, onStateChange, esc } = options;
    let current = options.state;
    if (!parties.D || !parties.R) {
      container.textContent = "County scenarios require the 2024 Democratic and Republican parties.";
      return;
    }
    container.innerHTML = `
      <h3>County swing editor</h3>
      <p class="county-note">Set a statewide two-party vote share. County turnout stays at 2024 levels.</p>
      <div class="county-controls">
        <label>State <select data-field="state">${states.map(([name, abbr]) => `<option value="${abbr}"${abbr === current ? " selected" : ""}>${esc(name)}</option>`).join("")}</select></label>
        <label>Party <select data-field="party"><option value="D">${esc(parties.D.name)}</option><option value="R">${esc(parties.R.name)}</option></select></label>
        <label>Swing method <select data-field="method"><option value="uniform">Uniform</option><option value="pvi">PVI-weighted</option></select></label>
        <label>Target share (%) <input data-field="target" type="number" min="0" max="100" step=".01" inputmode="decimal"></label>
      </div>
      <label class="county-slider">Adjust vote share
        <input data-field="slider" type="range" min="0" max="100" step=".01">
        <span class="county-slider-scale" aria-hidden="true"><span>0%</span><span>50%</span><span>100%</span></span>
      </label>
      <div class="county-actions">
        <button type="button" class="scenario-btn" data-action="reset">Reset to 2024 share</button>
        <button type="button" class="scenario-btn" data-action="apply">Apply to presidential map</button>
      </div>
      <p class="county-status" aria-live="polite">Loading county results...</p>
      <div class="county-map"></div>
      <div class="county-legend" aria-label="County winning margin legend">
        ${[["D", parties.D], ["R", parties.R]].map(([id, side]) => `
          <div><strong>${esc(side.name)}</strong>
            ${[[.025,"Under 5 pp"],[.10,"5 to under 15 pp"],[.20,"15+ pp"]].map(([margin,label]) => `
              <span><i style="background:${esc(marginShade(side.color, margin))}"></i>${label}</span>`).join("")}
          </div>`).join("")}
        <span><i class="county-neutral"></i>Tied or no returns</span>
      </div>
      <div class="county-table"></div>
      <details><summary>How the swing works</summary>
        <p>Uniform applies the same percentage-point shift to every county, with shares bounded at 0% and 100%. The editor adjusts the shift until the vote-weighted result matches your target.</p>
        <p>PVI-weighted uses a county lean derived from the Democratic two-party share relative to the national share, weighted 75% for 2024 and 25% for 2020. Each county moves by the swing multiplied by <code>1 / (1 + |county lean| / 25 points)</code>. Counties with no comparable 2020 result get the full shift.</p>
        <p>Split electoral districts stay as edited when you apply a statewide result. Alaska uses state House districts and Connecticut uses planning regions.
        <a href="https://zachzc3.github.io/politics/">County returns and boundaries</a></p>
      </details>`;
    const field = key => container.querySelector(`[data-field="${key}"]`);
    const target = field("target"), slider = field("slider");
    const state = field("state"), party = field("party"), method = field("method");
    const status = container.querySelector(".county-status");
    const map = container.querySelector(".county-map");
    const table = container.querySelector(".county-table");
    const apply = container.querySelector('[data-action="apply"]');
    const reset = container.querySelector('[data-action="reset"]');
    party.value = options.party;
    let source, rows = [], baseline = 0, paths = [], loadId = 0, activeTarget = null;
    const asParty = share => party.value === "D" ? share : 1 - share;
    const show = () => {
      const value = target.valueAsNumber;
      if (!rows.length || !Number.isFinite(value) || value < 0 || value > 100) {
        apply.disabled = true;
        activeTarget = null;
        if (rows.length) status.textContent = "Enter a target share from 0 to 100.";
        return;
      }
      slider.value = value;
      slider.setAttribute("aria-valuetext", `${parties[party.value].name} ${percent(value / 100)}`);
      activeTarget = asParty(value / 100);
      const projected = swing(rows, activeTarget, method.value);
      const byId = new Map(projected.map(row => [row.id, row]));
      const isFlip = row => Math.sign(row.share - .5) !== Math.sign(row.base - .5);
      const flips = projected.filter(isFlip).length;
      apply.disabled = false;
      status.textContent = `2024 ${percent(asParty(baseline))} | Scenario ${percent(asParty(weightedShare(projected, row => row.share)))} | ${flips} areas change leader`;
      for (const countyPath of paths) {
        const row = byId.get(countyPath.dataset.county);
        const margin = row ? Math.abs(2 * row.share - 1) : 0;
        const winner = margin > 1e-10 ? parties[row.share > .5 ? "D" : "R"] : null;
        countyPath.setAttribute("fill", winner ? marginShade(winner.color, margin) : "var(--map-empty)");
        countyPath.firstElementChild.textContent = row
          ? `${row.name} | ${parties[party.value].name} ${percent(asParty(row.share))} | ${winner ? `${winner.name} +${(100 * margin).toFixed(2)} pp` : "Tied"}`
          : "No returns";
      }
      projected.sort((a, b) => Number(isFlip(b)) - Number(isFlip(a)) || b.votes - a.votes);
      table.innerHTML = `<table><thead><tr><th scope="col">County or district</th><th scope="col">2024</th><th scope="col">Scenario</th><th scope="col">Change</th><th scope="col">Lean</th></tr></thead><tbody>
        ${projected.map(row => `<tr${isFlip(row) ? ' class="county-flip"' : ""}><th scope="row">${esc(row.name)}</th><td>${percent(asParty(row.base))}</td>
        <td>${percent(asParty(row.share))}</td><td>${signed(asParty(row.share) - asParty(row.base))} pp</td>
        <td>${row.pvi === null ? "n/a" : `${row.pvi >= 0 ? "D" : "R"}+${(100 * Math.abs(row.pvi)).toFixed(1)}`}</td></tr>`).join("")}
        </tbody></table>`;
    };
    const setShare = share => { target.value = (100 * asParty(share)).toFixed(2); };
    const loadState = async () => {
      const id = ++loadId;
      rows = []; paths = [];
      target.disabled = slider.disabled = true;
      apply.disabled = true;
      reset.disabled = true;
      table.innerHTML = "";
      map.textContent = "";
      const region = stateData(source, current);
      rows = region.rows;
      if (!rows.length) { status.textContent = "No county-level results are available for this selection."; return; }
      baseline = weightedShare(rows, row => row.base);
      method.value = saved[current]?.method || "uniform";
      setShare(saved[current]?.target ?? baseline);
      target.disabled = slider.disabled = false;
      reset.disabled = false;
      show();
      try {
        const features = await mapPaths(region.fips);
        if (id !== loadId || !container.isConnected) return;
        map.innerHTML = `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="Projected county winners by margin">
          ${features.filter(feature => feature.d).map(feature => `<path data-county="${feature.id}" d="${feature.d}"><title></title></path>`).join("")}
        </svg>`;
        paths = Array.from(map.querySelectorAll("[data-county]"));
        show();
      } catch {
        if (id === loadId && container.isConnected) map.textContent = "Map boundaries could not load. County results are available below.";
      }
    };
    state.addEventListener("change", () => { current = state.value; onStateChange(current); loadState(); });
    party.addEventListener("change", () => {
      options.onPartyChange(party.value);
      setShare(activeTarget ?? baseline);
      show();
    });
    method.addEventListener("change", show);
    target.addEventListener("input", show);
    slider.addEventListener("input", () => {
      target.value = slider.value;
      show();
    });
    reset.addEventListener("click", () => { setShare(baseline); show(); });
    apply.addEventListener("click", () => {
      if (activeTarget !== null) onApply(current, activeTarget, method.value);
    });
    state.disabled = target.disabled = slider.disabled = apply.disabled = reset.disabled = true;
    if (!resultsRequest) resultsRequest = loadJson("results.json").catch(error => { resultsRequest = null; throw error; });
    resultsRequest.then(results => {
      if (!container.isConnected) return;
      source = results;
      state.disabled = false;
      loadState();
    }).catch(() => {
      status.textContent = "County results could not load. Reopen Counties to try again.";
    });
  }

  return { render, stateData, swing, weightedShare };
})();
