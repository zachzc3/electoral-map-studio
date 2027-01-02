# Electoral Map Studio

A fully customizable electoral map builder. Opens loaded with the real, certified 2024
presidential result and current Senate composition — paint over it to build any scenario:
a fictional future election, an alternate-history "what if," or just a personal prediction.

**[Live demo](https://zachzc3.github.io/electoral-map-studio/)**

## Features

- **Election year** loads a historical presidential baseline from 1804 through 2024.
  Vote allocations, candidates, split results, and votes that were not counted can all
  be edited. Modern state outlines are used as a reference. The congressional simulators
  are available for 2024 and 2028. Save a named scenario before switching years to revisit it later.

- **President tab** — real US state shapes (not a cartogram) seeded with certified 2024
  margin tiers (Safe / Likely / Lean / Tilt) and a one-click toggle to flat Safe colors.
  A tool bar above the map picks what a tap does: cycle parties, paint one party, clear, or
  open the detail panel (edit electoral votes, include/exclude a state entirely, or set its
  winner directly). Desktop shortcuts: `C` cycle, `1`–`6` party paint, `X` clear, `D` details,
  right-click clears, double-click opens details; hover tooltips show state margins; on phones,
  long-press opens details and small East Coast states get tappable pills below the map
- **Wikipedia view** — the current map as a Wikipedia-style election box with portraits, tickets,
  popular vote, and a results-by-state table. Click any name, number, or photo in the box to change
  it, paint the map inside it, or save the box as a PNG. The House and Senate tabs have one too.
  `?view=wikipedia` links straight to it
- **Flat map colors** — the default look: one color per winner on white, black labels, and a caption.
  "Show margin shading" switches to the tier colors. Used by the map, the Wikipedia view, and saved images
- **Blank 2028 map** — today's electoral votes with nobody ahead
- **Counties view** — 2024 nationwide and per-state county swing simulator (Uniform and
  PVI-weighted swings, actual/shift/turnout palettes, Census CVAP turnout estimates, live
  projected electoral vote readout, and one-click apply to the presidential map)
  - Nationwide scenarios can be viewed by county or added up by state, with projected electoral votes
- **Live result** — declares the winner, a 269-269 tie, or a contingent election; shows the
  fewest states the runner-up needs to flip, the fewest flips that deny the leader a majority,
  and battleground chips (expandable to all non-Safe states)
- **Fully custom parties** — up to 6 in 2024 and 2028 and 12 in historical mode, each with its own name, abbreviation, and color
- **Safe / Likely / Lean / Tilt** confidence grading per state, like a real forecast map
- **Maine & Nebraska congressional-district splits** modeled as their own 1-EV chips,
  alongside each state's 2 at-large votes
- **House tab** — 12th Amendment contingent-election simulator (1 vote per state delegation,
  real 2020-census apportionment, top-3 electoral-vote finishers eligible). Seeded with each
  state's real delegation majority at the start of the 119th Congress (30 R, 18 D, CO and MN
  split); split delegations cast no vote. It names the winner or a deadlock
- **Senate tab** — 100-seat grid seeded from real current party control, VP contingent-election
  rules (top-2 eligible, majority of the whole Senate), quick scenario presets
- Toggling a state out of the election dynamically recomputes electoral votes, House seats,
  and Senate seats everywhere else in the tool
- **Undo / redo** (Ctrl+Z, Ctrl+Y) for every change
- **Saved maps** — name and keep as many scenarios as you like (all three tabs)
- **Share link** — the whole map is packed into the link itself, so it works with no server
- **Save image** — downloads the map, tally and result as a PNG
- State persists in your browser's `localStorage` — no backend, no account. Nothing leaves
  your device unless you share a link

## Data sources

- 1804 through 2020 presidential votes: [National Archives results](https://www.archives.gov/electoral-college/results)
  via the [DataHub state-by-candidate transcription](https://datahub.io/core/us-presidential-elections).
  This range begins with the first election under the 12th Amendment's separate presidential ballot.
- Historical candidate party labels and colors are adapted from [the Politics project's election data](https://github.com/zachzc3/politics/tree/main/data/studio)
  (CC BY-SA 4.0). Map labels follow the reference positions, with outside callouts for small Northeast states.
  A state label excludes electoral votes already shown in that state's district circles.

- 2024 presidential result, 2020-census electoral vote / House apportionment, and current
  Senate party control: verified against public certified results.
- House delegation majorities: party control of each delegation as seated in January 2025
  (119th Congress).
- 1964 to 2020 tickets, home states, turnout, and national popular votes in the Wikipedia view: published
  national figures, originally compiled for Alternate American Elections.
- 1804 to 1960 tickets, home states, dates, turnout, and national popular votes: Wikipedia's article on each
  election (January 2027), checked against its results tables and this site's electoral votes.
- Portraits: Library of Congress, out of copyright or with no known restrictions.
- State shapes: [Blank US Map (states only)](https://commons.wikimedia.org/wiki/File:Blank_US_Map_(states_only).svg),
  public domain, via Wikimedia Commons.

## Running locally

No build step. Just open `index.html` in a browser, or serve the folder with any static
file server (e.g. `python -m http.server`).

## Files

| File | Purpose |
|---|---|
| `index.html` | Page shell |
| `style.css` | All styling |
| `state_paths.js` | Real US state boundary SVG path data |
| `app.js` | All interactive logic — data, rendering, event handling |
| `county_swing.js` | 2024 county-level swing simulator |
| `county_cvap_2024.json` | 2020–2024 Census ACS county citizen voting-age population estimates |
| `historical_elections.js` | Historical presidential election baselines |
| `election_details.js` | Tickets, turnout, and popular votes for the Wikipedia view, 1804–2020 |
| `portraits.js`, `portraits/` | Candidate portraits for the Wikipedia view |
