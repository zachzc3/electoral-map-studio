(function(){
"use strict";

/* ============================== REAL DATA ============================== */
// name, abbr, ev, House seats (2020-census apportionment), real 2024 pres winner, real senate makeup [countD,countR,countI]
// Verified: sum(ev)=538, sum(house, excl. DC)=435, sum(senate seats)=100, ev===house+2 for every state but DC,
// and the split-adjusted presidential tally below reproduces the real 312-226 2024 result exactly.
const STATES = [
 ["Alabama","AL",9,7,"R",[0,2,0]],["Alaska","AK",3,1,"R",[0,2,0]],
 ["Arizona","AZ",11,9,"R",[2,0,0]],["Arkansas","AR",6,4,"R",[0,2,0]],
 ["California","CA",54,52,"D",[2,0,0]],["Colorado","CO",10,8,"D",[2,0,0]],
 ["Connecticut","CT",7,5,"D",[2,0,0]],["Delaware","DE",3,1,"D",[2,0,0]],
 ["Florida","FL",30,28,"R",[0,2,0]],["Georgia","GA",16,14,"R",[2,0,0]],
 ["Hawaii","HI",4,2,"D",[2,0,0]],["Idaho","ID",4,2,"R",[0,2,0]],
 ["Illinois","IL",19,17,"D",[2,0,0]],["Indiana","IN",11,9,"R",[0,2,0]],
 ["Iowa","IA",6,4,"R",[0,2,0]],["Kansas","KS",6,4,"R",[0,2,0]],
 ["Kentucky","KY",8,6,"R",[0,2,0]],["Louisiana","LA",8,6,"R",[0,2,0]],
 ["Maine","ME",4,2,"D",[0,1,1]],
 ["Maryland","MD",10,8,"D",[2,0,0]],["Massachusetts","MA",11,9,"D",[2,0,0]],
 ["Michigan","MI",15,13,"R",[2,0,0]],["Minnesota","MN",10,8,"D",[2,0,0]],
 ["Mississippi","MS",6,4,"R",[0,2,0]],["Missouri","MO",10,8,"R",[0,2,0]],
 ["Montana","MT",4,2,"R",[0,2,0]],
 ["Nebraska","NE",5,3,"R",[0,2,0]],
 ["Nevada","NV",6,4,"R",[2,0,0]],
 ["New Hampshire","NH",4,2,"D",[2,0,0]],["New Jersey","NJ",14,12,"D",[2,0,0]],
 ["New Mexico","NM",5,3,"D",[2,0,0]],["New York","NY",28,26,"D",[2,0,0]],
 ["North Carolina","NC",16,14,"R",[0,2,0]],["North Dakota","ND",3,1,"R",[0,2,0]],
 ["Ohio","OH",17,15,"R",[0,2,0]],["Oklahoma","OK",7,5,"R",[0,2,0]],
 ["Oregon","OR",8,6,"D",[2,0,0]],["Pennsylvania","PA",19,17,"R",[1,1,0]],
 ["Rhode Island","RI",4,2,"D",[2,0,0]],["South Carolina","SC",9,7,"R",[0,2,0]],
 ["South Dakota","SD",3,1,"R",[0,2,0]],["Tennessee","TN",11,9,"R",[0,2,0]],
 ["Texas","TX",40,38,"R",[0,2,0]],["Utah","UT",6,4,"R",[0,2,0]],
 ["Vermont","VT",3,1,"D",[1,0,1]],["Virginia","VA",13,11,"D",[2,0,0]],
 ["Washington","WA",12,10,"D",[2,0,0]],["West Virginia","WV",4,2,"R",[0,2,0]],
 ["Wisconsin","WI",10,8,"R",[1,1,0]],["Wyoming","WY",3,1,"R",[0,2,0]],
 ["District of Columbia","DC",3,0,"D",[0,0,0]]
];
// Certified 2024 presidential margins (D minus R percentage points of total vote),
// computed from certified 2024 state returns via zachzc3/politics/data/results.json.
const REAL_MARGINS_2024 = {
  AK:-13.14, AL:-30.47, AR:-30.64, AZ:-5.53, CA:20.13, CO:10.98, CT:14.50, DC:83.81,
  DE:14.70, FL:-13.10, GA:-2.19, HI:22.86, IA:-13.21, ID:-36.00, IL:10.90, IN:-18.96,
  KS:-16.12, KY:-30.53, LA:-22.01, MA:24.91, MD:28.54, ME:6.85, MI:-1.41, MN:4.24,
  MO:-18.41, MS:-22.89, MT:-19.93, NC:-3.21, ND:-36.45, NE:-20.46, NH:2.76, NJ:5.91,
  NM:6.00, NV:-3.10, NY:12.41, OH:-11.21, OK:-34.26, OR:14.31, PA:-1.71, RI:13.79,
  SC:-17.87, SD:-29.19, TN:-29.72, TX:-13.68, UT:-21.58, VA:5.77, VT:31.21, WA:18.22,
  WI:-0.86, WV:-41.86, WY:-45.41
};
function marginToStrength(absMargin){
  if(absMargin >= 15) return "safe";
  if(absMargin >= 5) return "likely";
  if(absMargin >= 1) return "lean";
  return "tilt";
}
function formatMargin2024(abbr){
  const m = REAL_MARGINS_2024[abbr];
  if(m == null) return null;
  const party = m >= 0 ? "D" : "R";
  return `${party} +${Math.abs(m).toFixed(1)}%`;
}

// Maine/Nebraska really do this: 2 at-large EV tied to the statewide winner, plus 1 EV per
// congressional district that can split off. This is also the seed data for "Reset to Real
// 2024 Result" — any OTHER state's district split is a user toggle, see districtStates below.
const DEFAULT_DISTRICTS = {
  ME: {atLargeEv:2, districts:[{id:"ME-1",ev:1,winner:"D"},{id:"ME-2",ev:1,winner:"R"}]},
  NE: {atLargeEv:2, districts:[{id:"NE-1",ev:1,winner:"R"},{id:"NE-2",ev:1,winner:"D"},{id:"NE-3",ev:1,winner:"R"}]}
};
// Which party holds a majority of each state's U.S. House delegation at the start of the
// 119th Congress (Jan 2025). "SPLIT" = evenly divided delegation, which casts no vote in a
// 12th Amendment contingent election. Verified: 30 R, 18 D, 2 split (CO 4-4, MN 4-4).
const SPLIT = "SPLIT";
const REAL_HOUSE = {
  AL:"R",AK:"R",AZ:"R",AR:"R",CA:"D",CO:SPLIT,CT:"D",DE:"D",FL:"R",GA:"R",HI:"D",ID:"R",
  IL:"D",IN:"R",IA:"R",KS:"R",KY:"R",LA:"R",ME:"D",MD:"D",MA:"D",MI:"R",MN:SPLIT,MS:"R",
  MO:"R",MT:"R",NE:"R",NV:"D",NH:"D",NJ:"D",NM:"D",NY:"D",NC:"R",ND:"R",OH:"R",OK:"R",
  OR:"D",PA:"R",RI:"D",SC:"R",SD:"R",TN:"R",TX:"R",UT:"R",VT:"D",VA:"D",WA:"D",WV:"R",
  WI:"R",WY:"R"
};
const MAP_VIEWBOX = "0 0 1020 593";
// Interior anchors follow the reference map in this SVG's coordinates.
// Small Northeast states keep their outside callouts.
const LABEL_POS = {
  AK:{x:122.9,y:490.0}, AL:{x:649.4,y:412.0}, AR:{x:542.4,y:372.8},
  AZ:{x:200.0,y:356.9}, CA:{x:71.7,y:287.0}, CO:{x:314.5,y:270.0},
  FL:{x:764.6,y:505}, GA:{x:724,y:422}, HI:{x:302,y:566},
  IA:{x:521.2,y:213.8}, ID:{x:191.5,y:151.3}, IL:{x:595.4,y:249.9},
  IN:{x:646.2,y:249.9}, KS:{x:442.7,y:292.3}, KY:{x:674.9,y:299.7},
  LA:{x:544.5,y:440.7}, ME:{x:889,y:93}, MI:{x:661.1,y:183.1},
  MN:{x:500.0,y:118.5}, MO:{x:542.4,y:295.5}, MS:{x:595.4,y:416.3},
  MT:{x:278.4,y:89.8}, NC:{x:777.7,y:330.4}, ND:{x:413.0,y:92.0},
  NE:{x:419.4,y:221.3}, NM:{x:298.6,y:369.6}, NV:{x:129.0,y:231.9},
  NY:{x:814.8,y:157.7}, OH:{x:701.4,y:237.2}, OK:{x:459.7,y:359.0},
  OR:{x:97.2,y:125.9}, PA:{x:779.8,y:209.6}, SC:{x:759.3,y:373.5},
  SD:{x:414.1,y:160.9}, TN:{x:648.4,y:343.1}, TX:{x:425.8,y:447.0},
  UT:{x:211.7,y:263.7}, VA:{x:783.0,y:285.9}, WA:{x:122.6,y:51.7},
  WI:{x:577.3,y:152.4}, WV:{x:737.4,y:271.1}, WY:{x:298.6,y:179.9},
};
// Hand-placed circles for Maine and Nebraska's districts. ME-1 sits just offshore because
// southern Maine is too narrow to hold it. A district on any other state has no curated spot,
// so it falls back to a small computed position offset from that state's own label.
const SPLIT_INSET = {
  "ME-1": {cx:907, cy:122, r:12},
  "ME-2": {cx:889, cy:58, r:12},
  "NE-1": {cx:447, cy:211, r:12},
  "NE-2": {cx:463, cy:239, r:12},
  "NE-3": {cx:382, cy:214, r:12},
};
const COAST_CALLOUTS = ["VT", "NH", "MA", "RI", "CT", "NJ", "DE", "MD", "DC"];
const COAST_CALLOUT_X = 925, COAST_CALLOUT_Y = 137, COAST_CALLOUT_STEP = 29;
function fallbackInsetPos(stateAbbr, districtIndex){
  const boxIndex = COAST_CALLOUTS.indexOf(stateAbbr);
  const base = LABEL_POS[stateAbbr] || (boxIndex >= 0 &&
    {x: COAST_CALLOUT_X + 40, y: COAST_CALLOUT_Y + boxIndex * COAST_CALLOUT_STEP});
  if(!base) return {cx:0,cy:0,r:10};
  const angle = districtIndex * 2.4; // spread multiple fallback insets apart visually
  const cx = base.x + 26 + Math.cos(angle)*16, cy = base.y - 20 + Math.sin(angle)*16;
  return {cx, cy, r:11};
}

/* ============================== STATE ============================== */
const DEFAULT_PARTIES = [
  {id:"D", name:"Democratic", abbr:"D", color:"#698DC5", nominee:"Kamala Harris", runningMate:"Tim Walz", homeState:"California", popularVotes:75017613},
  {id:"R", name:"Republican", abbr:"R", color:"#F07763", nominee:"Donald Trump", runningMate:"JD Vance", homeState:"Florida", popularVotes:77302580},
  {id:"I", name:"Independent", abbr:"I", color:"#8b7ab8", nominee:"", runningMate:"", homeState:"", popularVotes:null}
];
const DEFAULT_ELECTION_META = {
  title: "2024 United States presidential election",
  date: "November 5, 2024",
  turnoutPct: 64.3,
  otherVotes: 2918109, // everyone outside the box, so percentages are shares of all votes cast
  priorNominee: "Joe Biden",
  priorParty: "D"
};
const BLANK_YEAR = 2028; // the next election: today's electoral votes, nobody has won anything
const canLoad = year => year === 2024 || year === BLANK_YEAR || !!HISTORICAL_ELECTIONS[year];
const isModern = () => electionYear >= 2024; // today's states, parties, and Congress apply
let electionYear = 2024;
let parties = structuredClone(DEFAULT_PARTIES);
let electionMeta = { ...DEFAULT_ELECTION_META };
// ?view=wikipedia opens straight into the Wikipedia view
const startInWiki = new URLSearchParams(location.search).get("view") === "wikipedia";
let presidentView = startInWiki ? "wiki" : "map"; // "map" | "wiki" | "evedit" | "counties"
let congressView = startInWiki ? "wiki" : "seats"; // House and Senate tabs: "seats" | "wiki"
let countyState = "AZ";
let countyMode = "national";
let countyColors = "scenario";
let countyLayer = "counties"; // nationwide county view: "counties" | "states"
let countySelection = null;
let countyScenarios = {};
let brushStrength = "safe";
let brushMode = "cycle"; // "cycle" | "clear" | "details" | a party id (paint that party)
let assignments = {};    // abbr -> {party, strength}
let districtStates = {}; // abbr -> {atLargeEv, districts:[{id, ev, winner}]} — any state can opt in
let evOverrides = {};
let included = {};
let selectedState = null;
let candidateDetailsOpen = false;
let stateFilterQuery = "";
let showAllNotSafe = false;
let initialized = false;
let houseAssign = {};
let senateAssign = {};

const STRENGTHS = ["safe","likely","lean","tilt"];
const STRENGTH_LABEL = {safe:"Safe",likely:"Likely",lean:"Lean",tilt:"Tilt"};

function cloneDefaultDistricts(){
  return JSON.parse(JSON.stringify(DEFAULT_DISTRICTS));
}

function initDefaults(){
  electionYear = 2024;
  parties = structuredClone(DEFAULT_PARTIES);
  electionMeta = { ...DEFAULT_ELECTION_META };
  assignments = {};
  countyScenarios = {};
  evOverrides = {};
  included = {};
  houseAssign = {};
  senateAssign = {};
  STATES.forEach(s=>{
    const abbr=s[1], winner=s[4];
    const absM = Math.abs(REAL_MARGINS_2024[abbr] ?? 20);
    assignments[abbr] = {party:winner, strength:marginToStrength(absM)};
    included[abbr] = true;
    if(abbr!=="DC") houseAssign[abbr] = REAL_HOUSE[abbr] || winner;
  });
  districtStates = cloneDefaultDistricts();
  STATES.forEach(s=>{
    const abbr=s[1], makeup=s[5];
    const seats=[];
    for(let i=0;i<makeup[0];i++) seats.push("D");
    for(let i=0;i<makeup[1];i++) seats.push("R");
    for(let i=0;i<makeup[2];i++) seats.push("I");
    seats.forEach((p,i)=>{ senateAssign[abbr+"-"+i]=p; });
  });
}

// Maine and Nebraska's district systems started in 1972 and 1992, respectively.
function historicalDistricts(year, abbr, votes) {
  if (!((abbr === "ME" && year >= 1972) || (abbr === "NE" && year >= 1992))) return null;
  const statewide = votes[0][0];
  const districtCount = abbr === "ME" ? 2 : 3;
  const districts = Array.from({length: districtCount}, (_, i) => ({
    id: `${abbr}-${i+1}`, ev: 1, winner: statewide
  }));
  if (votes.length > 1) {
    const district = abbr === "ME" && [2016,2020].includes(year) ||
      abbr === "NE" && [2008,2020].includes(year);
    if (!district || votes.length !== 2 || votes[1][1] !== 1) return null;
    districts[1].winner = votes[1][0];
  }
  return {atLargeEv: 2, districts};
}

// Fills in running mates, home states, turnout, and so on for the years election_details.js covers.
function addElectionDetails(year) {
  const details = ELECTION_DETAILS[year];
  if (!details) return;
  for (const {party, nominee, runningMate, homeState, popularVotes, color} of details.c) {
    const same = parties.filter(x=>x.name === party);
    let p = same.length > 1 ? same.find(x=>surname(x.nominee) === surname(nominee)) : same[0];
    if (!p) parties.push(p = {id: `historical-${parties.length}`, name: party, color});
    Object.assign(p, {nominee, runningMate, homeState, popularVotes, abbr: surname(nominee).slice(0, 3).toUpperCase()});
  }
  Object.assign(electionMeta, {date: details.date, turnoutPct: details.turnout, otherVotes: details.other,
    priorNominee: details.prior[0], priorParty: parties.find(p=>p.name === details.prior[1])?.id, priorPartyName: details.prior[1]});
}

function loadElectionYear(year) {
  initDefaults();
  selectedState = null;
  brushMode = "cycle";
  if (year === 2024) return;
  electionYear = year;
  if (year === BLANK_YEAR) {
    parties.forEach(p=>Object.assign(p, {nominee:"", runningMate:"", homeState:"", popularVotes:null}));
    electionMeta = {title: `${year} United States presidential election`, date: "November 7, 2028", priorNominee: "Donald Trump", priorParty: "R"};
    assignments = {};
    Object.values(districtStates).forEach(split=>split.districts.forEach(d=>{ d.winner = null; }));
    return;
  }
  const [candidates, states] = HISTORICAL_ELECTIONS[year];
  parties = candidates.map(([nominee, name, color, popularVotes], i) => ({
    id: `historical-${i}`, name, color, nominee, runningMate: "", homeState: "", popularVotes: popularVotes ?? null,
    abbr: surname(nominee).slice(0, 3).toUpperCase()
  }));
  electionMeta = {title: `${year} United States presidential election`};
  addElectionDetails(year);
  assignments = {};
  districtStates = {};
  for (const [, abbr] of STATES) {
    const result = states[abbr];
    included[abbr] = Boolean(result);
    if (!result) continue;
    const [ev, results] = result;
    const votes = results.map(([i, count]) => [parties[i].id, count]);
    const [[winner, leadingVotes], ...otherVotes] = votes;
    assignments[abbr] = {party: winner, strength: "safe"};
    const districts = historicalDistricts(year, abbr, votes);
    if (districts) {
      districtStates[abbr] = districts;
    } else if (leadingVotes !== ev) {
      const unassigned = ev - votes.reduce((sum, [, count]) => sum + count, 0);
      const allocations = otherVotes.map(([party, count]) => ({
        id: `${abbr}: ${partyOf(party).nominee}`, ev: count, winner: party, allocation: true
      }));
      if (unassigned) allocations.push({id: `${abbr}: Not counted`, ev: unassigned, winner: null, allocation: true});
      districtStates[abbr] = {atLargeEv: leadingVotes, districts: allocations};
    }
  }
}

const STORE_KEY = "electoral_studio_v2";
function replaceZeroShareDistrictWinners(abbr,winner,zeroParties){
  for (const district of districtStates[abbr]?.districts || []) {
    if (zeroParties.includes(district.winner)) district.winner = winner ?? null;
  }
}
function snapshot(){ return {parties,assignments,districtStates,evOverrides,included,houseAssign,senateAssign,electionMeta,electionYear,countyScenarios,countyDistrictVoteVersion:1}; }
function serial(){ return JSON.stringify(snapshot()); }
// Applies a saved/shared/undone snapshot. Throws on data that isn't a usable map.
function applyData(d){
  if(!d || !Array.isArray(d.parties) || !d.parties.length || typeof d.assignments!=="object") throw new Error("bad map data");
  parties=d.parties; assignments=d.assignments||{};
  districtStates = d.districtStates || cloneDefaultDistricts();
  evOverrides=d.evOverrides||{}; included=d.included||{}; houseAssign=d.houseAssign||{}; senateAssign=d.senateAssign||{};
  // backward-compatible: older saves won't have these fields yet
  parties.forEach(p=>{
    if(p.nominee==null) p.nominee="";
    if(p.runningMate==null) p.runningMate="";
    if(p.homeState==null) p.homeState="";
    if(p.popularVotes===undefined) p.popularVotes=null;
    // shared links are other people's data: only let real colours and embedded images through
    if(!/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(p.color)) p.color="#8b7ab8";
    if(p.photo && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(p.photo)) delete p.photo;
  });
  countyScenarios = d.countyScenarios || {};
  if (!d.countyDistrictVoteVersion) {
    for (const abbr of Object.keys(districtStates)) {
      const scenario = countyScenarios[abbr] || countyScenarios.US;
      const zeroParties = parties.filter(p=>scenario?.shares?.[p.id] === 0).map(p=>p.id);
      const winner = assignments[abbr]?.party;
      if (!zeroParties.includes(winner)) replaceZeroShareDistrictWinners(abbr,winner,zeroParties);
    }
  }
  // Maps made in the Alternate American Elections copy of this tool kept the year in electionMeta
  const year = Number(d.electionYear ?? d.electionMeta?.year);
  electionYear = canLoad(year) ? year : 2024;
  electionMeta = Object.assign({}, electionYear === 2024 ? DEFAULT_ELECTION_META : {}, d.electionMeta||{});
  // maps saved before "other votes" existed: only assume the real 2024 figure if the rest is real too
  if(electionYear === 2024 && d.electionMeta?.otherVotes === undefined
    && !(parties.some(p=>p.popularVotes===77302580) && parties.some(p=>p.popularVotes===75017613))) electionMeta.otherVotes = null;
  if(brushMode!=="cycle" && brushMode!=="clear" && brushMode!=="details" && !partyOf(brushMode)) brushMode="cycle";
}
function loadSaved(){
  try{
    const raw = localStorage.getItem(STORE_KEY);
    if(!raw) return false;
    applyData(JSON.parse(raw));
    return true;
  }catch(e){ return false; }
}
function persist(s){ try{ localStorage.setItem(STORE_KEY, s||serial()); }catch(e){} }

/* ---------- undo / redo: every save() records a snapshot ---------- */
let undoStack = [], redoStack = [];
function save(){
  const s = serial();
  if(undoStack[undoStack.length-1]!==s){
    undoStack.push(s);
    if(undoStack.length>200) undoStack.shift();
    redoStack = [];
  }
  persist(s);
  updateHistoryButtons();
}
function undo(){
  if(undoStack.length<2) return;
  redoStack.push(undoStack.pop());
  const s = undoStack[undoStack.length-1];
  applyData(JSON.parse(s)); persist(s); renderAll(); updateHistoryButtons();
}
function redo(){
  if(!redoStack.length) return;
  const s = redoStack.pop(); undoStack.push(s);
  applyData(JSON.parse(s)); persist(s); renderAll(); updateHistoryButtons();
}
function updateHistoryButtons(){
  const u = document.getElementById("undoBtn"), r = document.getElementById("redoBtn");
  if(u) u.disabled = undoStack.length<2;
  if(r) r.disabled = !redoStack.length;
}

function evOf(abbr){
  const split = districtStates[abbr];
  if(split) return split.atLargeEv + split.districts.reduce((sum,d)=>sum+d.ev, 0);
  const s = STATES.find(x=>x[1]===abbr);
  const era = HISTORICAL_ELECTIONS[electionYear];
  return evOverrides[abbr] ?? (era ? era[1][abbr]?.[0] ?? 0 : s[2]);
}
function partyOf(id){ return parties.find(p=>p.id===id); }
// Cycles to the next party after curId in the current party list, wrapping around;
// with no current assignment, starts at the first party.
function nextPartyId(curId){
  if(!parties.length) return null;
  const idx = curId ? parties.findIndex(p=>p.id===curId) : -1;
  return parties[(idx+1) % parties.length].id;
}
function escapeAttr(s){ return String(s).replace(/"/g,"&quot;"); }
function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function el(tag, cls, text){ const e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
const narrow = ()=>window.matchMedia("(max-width:900px)").matches;

/* ============================== TOAST ============================== */
let toastTimer = null;
function toast(msg, action){
  const t = document.getElementById("toast"); if(!t) return;
  t.innerHTML = "";
  t.appendChild(el("span", null, msg));
  if(action){
    const b = el("button","toast-btn",action.label);
    b.addEventListener("click", ()=>{ action.fn(); t.classList.remove("show"); });
    t.appendChild(b);
  }
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>t.classList.remove("show"), action?7000:3500);
}

/* ============================== TABS & MOBILE DRAWER ============================== */
let activeTab = "president";
function setTab(tab){
  activeTab = tab;
  document.querySelectorAll("#tabs .tab-btn").forEach(x=>x.classList.toggle("active", x.dataset.tab===tab));
  renderAll();
}
document.getElementById("tabs").addEventListener("click", e=>{
  const b = e.target.closest(".tab-btn"); if(!b) return;
  if(b.classList.contains("is-disabled")){
    toast("House and Senate simulators are available in 2024 mode.", {
      label: "Switch to 2024",
      fn: ()=>{ loadElectionYear(2024); save(); setTab(b.dataset.tab); }
    });
    return;
  }
  setTab(b.dataset.tab);
});

function setDrawerOpen(open){
  const side = document.getElementById("sideLeft");
  const backdrop = document.getElementById("drawerBackdrop");
  const btn = document.getElementById("mobileMenuBtn");
  if(!side || !backdrop || !btn) return;
  side.classList.toggle("drawer-open", open);
  backdrop.hidden = !open;
  btn.setAttribute("aria-expanded", String(open));
}
document.getElementById("mobileMenuBtn")?.addEventListener("click", ()=>{
  const isOpen = document.getElementById("sideLeft").classList.contains("drawer-open");
  setDrawerOpen(!isOpen);
});
document.getElementById("drawerBackdrop")?.addEventListener("click", ()=>setDrawerOpen(false));
function appendDrawerHeader(wrap, title){
  const row = el("div","drawer-close-row");
  row.innerHTML = `<strong>${esc(title)}</strong><button type="button" class="close-x" aria-label="Close menu">&times;</button>`;
  row.querySelector("button").addEventListener("click", ()=>setDrawerOpen(false));
  wrap.appendChild(row);
}

/* ============================== PARTY MANAGER ============================== */
function renderPartyManager(){
  const el = document.createElement("div");
  el.className = "card";
  const limit = isModern() ? 6 : 12;
  el.innerHTML = `<h3>Parties (${parties.length}/${limit})</h3>`;
  parties.forEach(p=>{
    const row = document.createElement("div"); row.className="party-row";
    row.innerHTML = `
      <input type="color" class="swatch" value="${p.color}">
      <input type="text" class="pname" value="${escapeAttr(p.name)}" placeholder="Party name">
      <input type="text" class="abbr" value="${escapeAttr(p.abbr)}" maxlength="3">
      <button class="icon-btn" title="Remove">&times;</button>`;
    row.querySelector(".swatch").addEventListener("input", e=>{ p.color=e.target.value; save(); renderAll(); });
    row.querySelector(".pname").addEventListener("change", e=>{ p.name=e.target.value||"Party"; save(); renderAll(); });
    row.querySelector(".abbr").addEventListener("change", e=>{ p.abbr=(e.target.value||"?").toUpperCase().slice(0,3); save(); renderAll(); });
    row.querySelector(".icon-btn").addEventListener("click", ()=>{
      if(parties.length<=1) return;
      parties = parties.filter(x=>x.id!==p.id);
      save(); renderAll();
    });
    el.appendChild(row);
  });
  if(parties.length < limit){
    const add = document.createElement("button");
    add.className="add-party-btn"; add.textContent="+ Add party";
    add.addEventListener("click", ()=>{
      const n = parties.length+1;
      const palette = ["#3fb950","#e0a940","#3bc4b0","#c4713b","#b83bc4","#7a8bc4"];
      const id = "P"+Date.now();
      parties.push({id, name:"New Party "+n, abbr:"P"+n, color:palette[n%palette.length]});
      save(); renderAll();
    });
    el.appendChild(add);
  }
  return el;
}

/* ============================== SAVED MAPS ============================== */
const SCEN_KEY = "electoral_studio_scenarios";
function loadScenarios(){ try{ const v = JSON.parse(localStorage.getItem(SCEN_KEY)||"[]"); return Array.isArray(v)?v:[]; }catch(e){ return []; } }
function storeScenarios(list){ try{ localStorage.setItem(SCEN_KEY, JSON.stringify(list)); return true; }catch(e){ toast("Couldn't save: this browser's storage is full or blocked."); return false; } }

function renderScenarios(){
  const card = el("div","card");
  card.appendChild(el("h3",null,"Saved maps"));
  const form = el("form","scn-form");
  const inp = el("input","ev-input"); inp.id="scnName"; inp.placeholder="Name this map"; inp.maxLength=60; inp.autocomplete="off";
  const btn = el("button","scn-save","Save"); btn.type="submit";
  form.appendChild(inp); form.appendChild(btn);
  form.addEventListener("submit", e=>{
    e.preventDefault();
    const list = loadScenarios();
    const name = inp.value.trim() || `Map ${list.length+1}`;
    const existing = list.findIndex(x=>x.name===name);
    const entry = {name, savedAt:Date.now(), data:snapshot()};
    if(existing>=0) list[existing]=entry; else list.unshift(entry);
    if(storeScenarios(list)){ toast(existing>=0?`Updated "${name}"`:`Saved "${name}"`); renderAll(); }
  });
  card.appendChild(form);

  const list = loadScenarios();
  if(!list.length){
    card.appendChild(el("div","scn-empty","Save the current map (all three tabs) to come back to it later."));
    return card;
  }
  const ul = el("div","scn-list");
  list.forEach((sc,i)=>{
    const row = el("div","scn-row");
    const load = el("button","scn-load");
    load.innerHTML = `<span class="scn-name">${esc(sc.name)}</span><span class="scn-date">${new Date(sc.savedAt).toLocaleDateString(undefined,{month:"short",day:"numeric"})}</span>`;
    load.title = "Load this map (Undo brings yours back)";
    load.addEventListener("click", ()=>{
      try{ applyData(JSON.parse(JSON.stringify(sc.data))); }catch(e){ toast("That saved map couldn't be read."); return; }
      selectedState=null; save(); renderAll();
      toast(`Loaded "${sc.name}"`, {label:"Undo", fn:undo});
    });
    const del = el("button","icon-btn","×"); del.title="Delete"; del.setAttribute("aria-label","Delete "+sc.name);
    del.addEventListener("click", ()=>{
      const cur = loadScenarios(); const removed = cur.splice(i,1)[0];
      storeScenarios(cur); renderAll();
      toast(`Deleted "${removed.name}"`, {label:"Restore", fn:()=>{ const l=loadScenarios(); l.splice(i,0,removed); storeScenarios(l); renderAll(); }});
    });
    row.appendChild(load); row.appendChild(del);
    ul.appendChild(row);
  });
  card.appendChild(ul);
  return card;
}

/* ============================== SHARE LINK ============================== */
// The whole map goes in the URL hash (#m=...), deflated where the browser can, so the link
// works with no server: whoever opens it gets an exact copy, and their own map is one Undo away.
function b64url(bytes){ let s=""; bytes.forEach(b=>s+=String.fromCharCode(b)); return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); }
function unb64url(str){ const s=atob(str.replace(/-/g,"+").replace(/_/g,"/")); return Uint8Array.from(s, c=>c.charCodeAt(0)); }
async function encodeShare(){
  const d = snapshot();
  d.parties = d.parties.map(({photo, ...rest})=>rest); // photos would make the link enormous
  const raw = new TextEncoder().encode(JSON.stringify(d));
  if(window.CompressionStream){
    const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    return "z"+b64url(new Uint8Array(await new Response(stream).arrayBuffer()));
  }
  return "j"+b64url(raw);
}
async function decodeShare(code){
  let bytes = unb64url(code.slice(1));
  if(code[0]==="z"){
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}
async function shareLink(){
  let url;
  try{ url = location.href.split("#")[0] + "#m=" + await encodeShare(); }
  catch(e){ toast("Couldn't build a link in this browser."); return; }
  try{ await navigator.clipboard.writeText(url); toast(parties.some(p=>p.photo) ? "Link copied. Anyone who opens it sees this map, without your uploaded photos." : "Link copied. Anyone who opens it sees this exact map."); }
  catch(e){ showLinkBox(url); }
}
function showLinkBox(url){
  const t = document.getElementById("toast");
  t.innerHTML = "";
  t.appendChild(el("span",null,"Copy this link:"));
  const i = el("input","link-box"); i.value=url; i.readOnly=true;
  t.appendChild(i); t.classList.add("show"); i.focus(); i.select();
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>t.classList.remove("show"), 15000);
}
async function loadFromHash(){
  const m = location.hash.match(/^#m=([zj][A-Za-z0-9_-]+)$/);
  if(!m) return;
  try{
    const d = await decodeShare(m[1]);
    applyData(d); selectedState=null; save(); renderAll();
    toast("Loaded a shared map.", {label:"Undo", fn:undo});
  }catch(e){ toast("That share link is damaged or incomplete."); }
  history.replaceState(null, "", location.pathname + location.search);
}

/* ============================== IMAGE EXPORT ============================== */
function exportColors(){
  const cs = getComputedStyle(document.documentElement);
  const v = n => cs.getPropertyValue(n).trim();
  return mapStyle === "wiki" ? WIKI_COLORS : {empty:v("--map-empty"), ink:v("--ink"), muted:v("--muted-2"), bg:v("--bg"), sub:v("--muted")};
}
function saveBlob(blob, suffix){
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = (electionMeta.title||"electoral-map").replace(/[^a-z0-9]+/gi,"-").replace(/^-|-$/g,"").toLowerCase()+suffix+".png";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href), 4000);
}
// The election box as a PNG: a cleaned-up copy of the on-screen box, drawn through an SVG.
async function downloadBox(){
  try{
    const live = document.querySelector(".infobox");
    const W = 400, SCALE = 3;
    const box = live.cloneNode(true);
    box.style.cssText = `width:${W}px;max-width:none;margin:0`;
    if(activeTab==="president") box.querySelector(".infobox-map").replaceChildren(buildMapSvg(null, exportColors())); // colours baked in
    box.querySelectorAll("tr.cand-row").forEach(tr=>{ if([...tr.querySelectorAll("td")].every(td=>!td.textContent.trim())) tr.remove(); });
    box.querySelectorAll(".ed").forEach(e=>{ if(!e.textContent.trim()) e.textContent = e.closest("td.cand") ? "—" : ""; e.removeAttribute("contenteditable"); });
    await Promise.all([...box.querySelectorAll("img")].map(async i=>{
      if(i.src.startsWith("data:")) return;
      const blob = await (await fetch(i.src)).blob();
      i.src = await new Promise(res=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.readAsDataURL(blob); });
    }));
    const cs = getComputedStyle(live);
    const vars = ["--ink","--muted","--box","--box-line","--link","--map-empty"].map(n=>`${n}:${cs.getPropertyValue(n)}`).join(";");
    const css = [...document.styleSheets].flatMap(sh=>{ try{ return [...sh.cssRules]; }catch(e){ return []; } })
      .filter(r=>r.selectorText && r.selectorText.includes(".infobox")).map(r=>r.cssText).join("\n");
    const xml = new XMLSerializer().serializeToString(box);
    const inner = `<div xmlns="http://www.w3.org/1999/xhtml" style="${vars}"><style>*{box-sizing:border-box}${css.replace(/&/g,"&amp;").replace(/</g,"&lt;")}</style>${xml}</div>`;
    // measured in a shadow root, where only the exported styles apply, so the height matches the picture
    const holder = el("div"); holder.style.cssText = `all:initial;position:absolute;left:-9999px;top:0;width:${W}px`;
    holder.attachShadow({mode:"open"}).innerHTML = inner;
    document.body.appendChild(holder);
    const H = Math.ceil(holder.getBoundingClientRect().height);
    holder.remove();
    const svg = `<svg xmlns="${SVG_NS}" width="${W*SCALE}" height="${H*SCALE}" viewBox="0 0 ${W} ${H}"><foreignObject width="${W}" height="${H}">${inner}</foreignObject></svg>`;
    const img = new Image();
    await new Promise((res,rej)=>{ img.onload=res; img.onerror=rej; img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg); });
    const cv = document.createElement("canvas"); cv.width=W*SCALE; cv.height=H*SCALE;
    cv.getContext("2d").drawImage(img,0,0);
    cv.toBlob(b=>b ? saveBlob(b,"-box") : toast("Couldn't create the image."), "image/png");
  }catch(e){ toast("Couldn't create the image in this browser."); }
}
async function downloadPng(){
  try{
    const colors = exportColors();
    const svg = buildMapSvg(null, colors);
    const MW = 2040, MH = Math.round(MW*593/1020);
    svg.setAttribute("xmlns", SVG_NS); svg.setAttribute("width", MW); svg.setAttribute("height", MH);
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], {type:"image/svg+xml"}));
    const img = new Image();
    await new Promise((res,rej)=>{ img.onload=res; img.onerror=rej; img.src=url; });
    if(document.fonts && document.fonts.ready) await document.fonts.ready;

    const pad = 60, top = 250, W = MW+pad*2, H = top+MH+90;
    const cv = document.createElement("canvas"); cv.width=W; cv.height=H;
    const g = cv.getContext("2d");
    g.fillStyle = colors.bg; g.fillRect(0,0,W,H);
    g.fillStyle = colors.ink; g.font = '700 56px Fraunces, Georgia, serif'; g.textBaseline="top";
    g.fillText(electionMeta.title || "Electoral map", pad, 48);

    // tally bar
    const o = presidentOutcome();
    const shown = o.ranked.filter(p=>(o.totals[p.id]||0)>0);
    const barY = 140, barH = 64, barW = W-pad*2;
    g.fillStyle = colors.empty; g.fillRect(pad, barY, barW, barH);
    let x = pad;
    shown.forEach(p=>{
      const w = barW*(o.totals[p.id]/Math.max(1,o.grandTotal));
      g.fillStyle = p.color; g.fillRect(x, barY, w, barH);
      if(w>90){ g.fillStyle="#fff"; g.font='700 34px "IBM Plex Sans", Arial, sans-serif'; g.textBaseline="middle"; g.fillText(`${p.abbr} ${o.totals[p.id]}`, x+18, barY+barH/2); }
      x += w;
    });
    g.strokeStyle = colors.ink; g.lineWidth = 3; g.beginPath(); g.moveTo(pad+barW/2, barY-10); g.lineTo(pad+barW/2, barY+barH+10); g.stroke();
    g.fillStyle = colors.sub; g.font='500 28px "IBM Plex Sans", Arial, sans-serif'; g.textBaseline="top"; g.textAlign="right";
    const res = o.winner ? `${o.winner.nominee||o.winner.name} wins · ${o.need} to win` : (o.unassigned>0 ? `${o.unassigned} undecided · ${o.need} to win` : `No majority · ${o.need} to win`);
    g.fillText(res, W-pad, 52+10); g.textAlign="left";

    g.drawImage(img, pad, top, MW, MH);
    URL.revokeObjectURL(url);
    g.fillStyle = colors.sub; g.font='400 26px "IBM Plex Sans", Arial, sans-serif';
    g.fillText("Made with Electoral Map Studio · zachzc3.github.io/electoral-map-studio", pad, H-56);

    cv.toBlob(blob=>{
      if(!blob){ toast("Couldn't create the image."); return; }
      saveBlob(blob,"");
    }, "image/png");
  }catch(e){ toast("Couldn't create the image in this browser."); }
}

// Optional per-party/global fields that only matter for the Wikipedia view —
// left blank they simply don't appear there, and the map/tallies work fine without them.
function renderCandidateDetails(){
  const card = document.createElement("details");
  card.className = "card candidate-details-card";
  card.id = "candidateDetailsCard";
  if(candidateDetailsOpen) card.open = true;
  card.addEventListener("toggle", ()=>{ candidateDetailsOpen = card.open; });

  const sum = document.createElement("summary");
  sum.innerHTML = `<span>Candidate Details <span class="summary-sub">(Wikipedia view)</span></span><span class="chevron" aria-hidden="true">▸</span>`;
  card.appendChild(sum);

  const body = document.createElement("div");
  body.className = "details-body";
  let fieldIdx = 0;

  const mkField = (labelText, value, onChange, type)=>{
    const wrap = document.createElement("div");
    const fid = `cd-field-${fieldIdx++}`;
    const lab = document.createElement("label");
    lab.className="field-label"; lab.style.margin="8px 0 4px"; lab.htmlFor=fid; lab.textContent=labelText;
    const inp = document.createElement("input");
    inp.id=fid; inp.className="ev-input"; inp.type=type||"text"; inp.value = value==null?"":value;
    inp.addEventListener("change", e=>{ onChange(type==="number" ? (e.target.value===""?null:+e.target.value) : e.target.value); save(); renderAll(); });
    wrap.appendChild(lab); wrap.appendChild(inp);
    body.appendChild(wrap);
  };

  mkField("Election title", electionMeta.title, v=>electionMeta.title=v);
  mkField("Date", electionMeta.date, v=>electionMeta.date=v);
  mkField("Turnout %", electionMeta.turnoutPct, v=>electionMeta.turnoutPct=v, "number");
  mkField("Turnout change (points)", electionMeta.turnoutChange, v=>electionMeta.turnoutChange=v, "number");
  mkField("Votes for other candidates", electionMeta.otherVotes, v=>electionMeta.otherVotes=v, "number");

  parties.forEach(p=>{
    const hd = document.createElement("div");
    hd.style.cssText = "margin-top:14px;font-weight:700;font-size:.85rem;display:flex;align-items:center;gap:6px";
    hd.innerHTML = `<span class="dot" style="background:${p.color}"></span>${esc(p.name)}`;
    body.appendChild(hd);
    mkField("Nominee", p.nominee, v=>p.nominee=v);
    mkField("Running mate", p.runningMate, v=>p.runningMate=v);
    mkField("Home state", p.homeState, v=>p.homeState=v);
    mkField("Popular votes", p.popularVotes, v=>p.popularVotes=v, "number");
    const photoRow = el("div");
    const upload = el("button","link-btn", p.photo ? "Change photo" : "Upload photo");
    upload.addEventListener("click", ()=>pickPhoto(p)); photoRow.appendChild(upload);
    if(p.photo){
      const remove = el("button","link-btn","Remove photo"); remove.style.marginLeft="14px";
      remove.addEventListener("click", ()=>{ delete p.photo; save(); renderAll(); }); photoRow.appendChild(remove);
    }
    body.appendChild(photoRow);
  });

  mkField("Prior winner's name", electionMeta.priorNominee, v=>electionMeta.priorNominee=v);
  const priorLabel = document.createElement("div"); priorLabel.className="field-label"; priorLabel.style.margin="8px 0 4px"; priorLabel.textContent="Prior winner's party";
  body.appendChild(priorLabel);
  const priorGrid = document.createElement("div"); priorGrid.className="assign-grid";
  parties.forEach(p=>{
    const b = document.createElement("button");
    const picked = electionMeta.priorParty===p.id;
    b.className="assign-btn"+(picked?" picked":"");
    if(picked) b.style.background=p.color;
    b.textContent = p.abbr;
    b.addEventListener("click", ()=>{ electionMeta.priorParty=p.id; save(); renderAll(); });
    priorGrid.appendChild(b);
  });
  body.appendChild(priorGrid);
  card.appendChild(body);
  return card;
}

/* ============================== TALLY ============================== */
function computeTally(mode){
  const totals = {}; parties.forEach(p=>totals[p.id]=0);
  let grandTotal = 0;
  if(mode==="president"){
    STATES.forEach(s=>{
      const abbr=s[1];
      if(!included[abbr]) return;
      const split = districtStates[abbr];
      const a = assignments[abbr];
      const ev = evOf(abbr);
      grandTotal += ev;
      if(a && totals[a.party]!=null) totals[a.party] += split ? split.atLargeEv : ev;
      if(split) split.districts.forEach(d=>{
        if(totals[d.winner]!=null) totals[d.winner] += d.ev;
      });
    });
  } else if(mode==="house"){
    STATES.forEach(s=>{
      const abbr=s[1];
      if(!included[abbr] || abbr==="DC") return;
      grandTotal++;
      const p = houseAssign[abbr];
      if(p && totals[p]!=null) totals[p]++;
    });
  } else if(mode==="senate"){
    Object.keys(senateAssign).forEach(k=>{
      const abbr = k.split("-")[0];
      if(!included[abbr]) return;
      grandTotal++;
      const p = senateAssign[k];
      if(p && totals[p]!=null) totals[p]++;
    });
  }
  return {totals, grandTotal};
}

function renderTallyBar(mode, extraRight){
  const {totals, grandTotal} = computeTally(mode);
  const wrap = document.createElement("div"); wrap.className="card scoreboard";
  const top = document.createElement("div"); top.className="scoreboard-top";
  const labelWrap = document.createElement("div"); labelWrap.className="tally-labels";
  const bar = document.createElement("div"); bar.className="tally-bar";
  parties.forEach(p=>{
    const v = totals[p.id]||0;
    if(v<=0) return;
    const lab = document.createElement("div");
    lab.innerHTML = `<b class="mono" style="color:${p.color}">${v}</b> <span style="color:var(--muted)">${esc(p.name)}</span>`;
    labelWrap.appendChild(lab);
    const seg = document.createElement("div");
    seg.className="tally-seg mono"; seg.style.background=p.color;
    seg.style.flexGrow = Math.max(v,0.0001);
    seg.textContent = v;
    bar.appendChild(seg);
  });
  top.appendChild(labelWrap);
  if(extraRight) top.appendChild(extraRight);
  wrap.appendChild(top);
  wrap.appendChild(bar);
  const majority = Math.floor(grandTotal/2)+1;
  return {wrap, majority, grandTotal};
}

/* ============================== PRESIDENT TAB (real SVG map) ============================== */
const SVG_NS = "http://www.w3.org/2000/svg";

function renderPresidentLeft(){
  const wrap = document.getElementById("sideLeft"); wrap.innerHTML="";
  appendDrawerHeader(wrap, "Map Setup");
  wrap.appendChild(renderScenarios());
  wrap.appendChild(renderPartyManager());
  wrap.appendChild(renderCandidateDetails());
  const reset = document.createElement("button");
  reset.className="reset-btn"; reset.textContent = electionYear === BLANK_YEAR ? `Clear the ${electionYear} map` : `Reset to Real ${electionYear} Result`;
  reset.addEventListener("click", ()=>{
    if(electionYear === 2024){
      STATES.forEach(([name, abbr, ev, seats, winner])=>{
        const absM = Math.abs(REAL_MARGINS_2024[abbr] ?? 20);
        assignments[abbr] = {party:winner, strength:marginToStrength(absM)};
      });
      districtStates = cloneDefaultDistricts();
    } else {
      loadElectionYear(electionYear);
    }
    save(); renderAll();
  });
  wrap.appendChild(reset);
}

function applyStateVisual(node, abbr){
  const inc = included[abbr] !== false;
  node.classList.toggle("excluded", !inc);
  node.classList.toggle("selected", selectedState===abbr);
  const a = assignments[abbr];
  if(inc && a){
    const p = partyOf(a.party);
    if(p){
      node.style.setProperty("--state-color", p.color);
      node.dataset.strength = a.strength || "safe";
      return;
    }
  }
  node.style.removeProperty("--state-color");
  delete node.dataset.strength;
}

// What the presidential map would hold if these county-scenario winners were applied.
function projectCountyWinners(winners){
  const simAssign = {};
  for(const k of Object.keys(assignments)) simAssign[k] = assignments[k];
  const simDistricts = {};
  for(const k of Object.keys(districtStates)){
    simDistricts[k] = {atLargeEv: districtStates[k].atLargeEv, districts: districtStates[k].districts.map(d=>({...d}))};
  }
  for(const [abbr, winner, zeroParties] of winners){
    if(!winner) delete simAssign[abbr];
    else simAssign[abbr] = {party:winner, strength:simAssign[abbr]?.strength || "safe"};
    if(simDistricts[abbr]){
      for(const d of simDistricts[abbr].districts){
        if(zeroParties.includes(d.winner)) d.winner = winner ?? null;
      }
    }
  }
  return {simAssign, simDistricts};
}

// The county scenario as a state map. Borrows the normal map builder by swapping in the projected
// winners while it runs. Without showDistricts, every state shows its full EV count and no circles.
function buildProjectedStateMap(winners, showDistricts){
  const {simAssign, simDistricts} = projectCountyWinners(winners);
  if(!showDistricts) for(const abbr of Object.keys(simDistricts)){
    simDistricts[abbr].districts.forEach(d=>{ d.winner = simAssign[abbr]?.party; d.allocation = false; });
  }
  const real = [assignments, districtStates];
  try{
    [assignments, districtStates] = [simAssign, simDistricts];
    return buildMapSvg(null, WIKI_COLORS);
  } finally { [assignments, districtStates] = real; }
}

function projectCountyOutcome(region, winners){
  const {simAssign, simDistricts} = projectCountyWinners(winners);
  if(region !== "US"){
    const entry = winners[0];
    if(!entry) return "";
    const [abbr, winner, , margin] = entry;
    const p = partyOf(winner);
    const st = STATES.find(x=>x[1]===abbr);
    const cur = assignments[abbr]?.party;
    const flipped = winner && cur && winner !== cur;
    if(!p) return `<span class="muted">Projected ${esc(st?.[0]||abbr)}: Tie</span>`;
    return `<span class="ev-pill"><span class="dot" style="background:${esc(p.color)}"></span>${flipped?"Flips to ":""}${esc(p.name)} (+${(margin*100).toFixed(1)} pp, ${evOf(abbr)} EV)</span>`;
  }
  const totals = {};
  parties.forEach(p=>totals[p.id]=0);
  STATES.forEach(s=>{
    const abbr = s[1];
    if(included[abbr]===false) return;
    const split = simDistricts[abbr];
    const a = simAssign[abbr];
    const ev = evOf(abbr);
    if(a && totals[a.party]!=null) totals[a.party] += split ? split.atLargeEv : ev;
    if(split) split.districts.forEach(d=>{ if(totals[d.winner]!=null) totals[d.winner] += d.ev; });
  });
  const ranked = parties.slice().filter(p=>(totals[p.id]||0)>0).sort((a,b)=>(totals[b.id]||0)-(totals[a.id]||0));
  if(!ranked.length) return "";
  return `<span class="muted" style="font-weight:600">Projected EVs:</span> ` + ranked.map(p=>
    `<span class="ev-pill"><span class="dot" style="background:${esc(p.color)}"></span><span class="mono" style="color:${esc(p.color)}">${totals[p.id]}</span> ${esc(p.abbr)}</span>`
  ).join("");
}

// Keeps the address in step with the view, so a copied or shared link opens the same one.
function rememberView(){
  const wiki = (activeTab === "president" ? presidentView : congressView) === "wiki";
  history.replaceState(null, "", location.pathname + (wiki ? "?view=wikipedia" : "") + location.hash);
}
function renderPresidentCenter(){
  const c = document.getElementById("center"); c.innerHTML="";
  const yearControl = document.createElement("label");
  yearControl.className = "election-year";
  yearControl.innerHTML = `Year <select aria-label="Election year">${[BLANK_YEAR, 2024, ...Object.keys(HISTORICAL_ELECTIONS).map(Number).reverse()]
    .map(year=>`<option value="${year}"${year === electionYear ? " selected" : ""}>${year}${year === BLANK_YEAR ? " (blank)" : ""}</option>`).join("")}</select>`;
  yearControl.querySelector("select").addEventListener("change", e=>{
    loadElectionYear(Number(e.target.value));
    save(); renderAll();
    document.querySelector(".election-year select")?.focus();
  });
  c.appendChild(renderPresidentScoreboard(yearControl));
  if(electionYear===2024){
    const preview=document.createElement('details');
    preview.style.cssText='padding:10px;font-size:14px';
    preview.innerHTML=`<summary style="cursor:pointer">2024 uniform swing · preview only</summary>
    <p>Shift the Democratic margin in every state. Uses the original 2024 results, holding the five district votes fixed. Your edits stay intact.</p>
    <label>R +15 <input type="range" min="-15" max="15" step=".1" value="0" aria-label="Shift in Democratic margin"> D +15</label>
    <p role="status"></p>`;
    const slider=preview.querySelector('input');
    slider.oninput=()=>{
      let d=2, ties=0;
      const flips=[];
      for(const [,state,ev] of STATES){
        const m=REAL_MARGINS_2024[state],next=m+Number(slider.value);
        const votes=DEFAULT_DISTRICTS[state]?.atLargeEv??ev;
        if(next>0)d+=votes;else if(next===0)ties+=votes;
        if(m*next<0)flips.push(state);
      }
      preview.querySelector('p:last-child').textContent='D margin shift '+slider.value+' pts · D '+d+' / R '+(538-d-ties)+(ties?' / tied '+ties:'')+' · Flips: '+(flips.join(', ')||'none');
    };
    slider.oninput();c.appendChild(preview);
  }

  const toggle = document.createElement("div"); toggle.className="view-toggle";
  if(electionYear !== 2024 && presidentView === "counties") presidentView = "map";
  const views = [["map","Map"],["wiki","Wikipedia"],["evedit",'<span class="hide-xs">Adjust </span>EVs']];
  if(electionYear === 2024) views.push(["counties","Counties"]);
  views.forEach(([id,labelHtml])=>{
    const b = document.createElement("button");
    b.className="view-toggle-btn"+(presidentView===id?" active":"");
    b.innerHTML = labelHtml;
    b.addEventListener("click", ()=>{ presidentView=id; rememberView(); renderAll(); });
    toggle.appendChild(b);
  });
  c.appendChild(toggle);

  if(presidentView==="wiki"){ renderWikiView(c); return; }
  if(presidentView==="evedit"){ renderEvEditorView(c); return; }
  if(presidentView==="counties"){
    const panel = document.createElement("section");
    panel.className = "card county-editor";
    c.appendChild(panel);
    CountySwing.render(panel, {
      states: STATES.filter(([,abbr]) => included[abbr] !== false),
      year: electionYear,
      county: countySelection,
      mode: countyMode,
      colors: countyColors,
      onColorChange: colors=>{ countyColors = colors; },
      onModeChange: mode=>{
        countyMode = mode;
        if(mode === "state" && countyState){ selectedState = countyState; renderPresidentRight(); }
      },
      onCountyChange: id=>{ countySelection = id; },
      parties,
      state: included[countyState] === false ? STATES.find(([,abbr]) => included[abbr] !== false)?.[1] : countyState,
      saved: countyScenarios,
      onStateChange: abbr=>{
        countyState = abbr;
        selectedState = abbr;
        renderPresidentRight();
      },
      projectOutcome: projectCountyOutcome,
      layer: countyLayer,
      onLayerChange: layer=>{ countyLayer = layer; },
      buildStateMap: buildProjectedStateMap,
      esc,
      onApply: (region,scenario,winners)=>{
        countyScenarios[region] = scenario;
        for (const [abbr,winner,zeroParties,margin] of winners) {
          if(!winner) delete assignments[abbr];
          else assignments[abbr] = {
            party: winner,
            strength: margin != null ? marginToStrength(margin * 100) : (assignments[abbr]?.strength || "safe")
          };
          replaceZeroShareDistrictWinners(abbr,winner,zeroParties);
        }
        save();
        renderAll();
        const name = region === "US" ? "the nationwide map" : STATES.find(state=>state[1]===region)[0];
        toast(`Applied the county scenario to ${name}.`);
      }
    });
    return;
  }
  renderMapView(c);
}

/* ---------- results: winner / tie / contingent, and paths to a majority ---------- */
function presidentOutcome(){
  const {totals, grandTotal} = computeTally("president");
  const need = Math.floor(grandTotal/2)+1;
  const ranked = parties.slice().sort((a,b)=>(totals[b.id]||0)-(totals[a.id]||0));
  const assigned = parties.reduce((s,p)=>s+(totals[p.id]||0),0);
  const winner = ranked.find(p=>(totals[p.id]||0)>=need) || null;
  return {totals, grandTotal, need, ranked, assigned, unassigned: grandTotal-assigned, winner};
}

// Every separately-awarded unit a party currently holds: whole states, plus at-large and
// district votes for split states. Largest first.
function unitsWonBy(pid){
  const units = [];
  STATES.forEach(s=>{
    const abbr = s[1];
    if(included[abbr]===false) return;
    const a = assignments[abbr], split = districtStates[abbr];
    if(split){
      if(a && a.party===pid && split.atLargeEv>0) units.push({label:abbr, ev:split.atLargeEv});
      split.districts.forEach(d=>{ if(d.winner===pid && d.ev>0) units.push({label:d.id, ev:d.ev}); });
    } else if(a && a.party===pid){
      const ev = evOf(abbr); if(ev>0) units.push({label:abbr, ev});
    }
  });
  return units.sort((x,y)=>y.ev-x.ev);
}
// Fewest units to take from `from` so that `to` reaches `need` (largest-first is optimal for count).
function fewestToWin(to, from, totals, need){
  let have = totals[to]||0; const picks = [];
  for(const u of unitsWonBy(from)){ if(have>=need) break; picks.push(u); have+=u.ev; }
  return have>=need ? picks : null;
}
// Fewest units to take from `from` so that it falls below `need`.
function fewestToDeny(from, totals, need){
  let have = totals[from]||0; const picks = [];
  for(const u of unitsWonBy(from)){ if(have<need) break; picks.push(u); have-=u.ev; }
  return have<need ? picks : null;
}
const unitList = picks => picks.map(u=>`${u.label} (${u.ev})`).join(", ");

function renderPresidentScoreboard(yearControl){
  const {wrap: card, majority, grandTotal} = renderTallyBar("president", yearControl);
  const o = presidentOutcome();
  const meta = el("div","scoreboard-meta");
  const head = el("div","result-head");
  const cap = el("div","tally-caption", `${majority} to win of ${grandTotal} total`);
  const lines = [];
  const top = o.ranked[0], second = o.ranked[1];
  const t = p => o.totals[p.id]||0;

  if(o.winner){
    head.innerHTML = `<span class="dot big" style="background:${esc(o.winner.color)}"></span><b>${esc(o.winner.nominee||o.winner.name)} wins</b> <span class="mono">${t(o.winner)}–${second?t(second):0}</span>`;
    const rival = o.ranked.find(p=>p.id!==o.winner.id);
    if(rival){
      const flip = fewestToWin(rival.id, o.winner.id, o.totals, o.need);
      if(flip) lines.push(`<b>${esc(rival.name)}</b> wins by flipping ${flip.length} ${flip.length===1?"state":"states"}: ${esc(unitList(flip))}.`);
    }
    const deny = fewestToDeny(o.winner.id, o.totals, o.need);
    if(deny) lines.push(`Fewest flips to deny ${esc(o.winner.name)} a majority: ${esc(unitList(deny))} (sends it to the House).`);
  } else if(o.unassigned>0){
    head.innerHTML = `<b>Undecided</b> <span class="muted">${o.unassigned} electoral votes unassigned</span>`;
    o.ranked.filter(p=>t(p)>0 || p===top).slice(0,3).forEach(p=>{
      const more = o.need - t(p);
      lines.push(more<=o.unassigned
        ? `<span class="dot" style="background:${esc(p.color)}"></span>${esc(p.name)} needs <b>${more}</b> more of the ${o.unassigned} left.`
        : `<span class="dot" style="background:${esc(p.color)}"></span>${esc(p.name)} can't reach ${o.need} even with every unassigned vote.`);
    });
  } else {
    const tie = second && t(top)===t(second);
    head.innerHTML = tie
      ? `<b>${t(top)}–${t(second)} tie</b> <span class="muted">no majority</span>`
      : `<b>No majority</b> <span class="muted">${esc(top.name)} leads with ${t(top)} of ${o.need} needed</span>`;
    const elig = o.ranked.filter(p=>t(p)>0).slice(0,3);
    lines.push(`Goes to a contingent election: the House picks the President from ${esc(elig.map(p=>p.name).join(", "))}; the Senate picks the Vice President from the top two.`);
    meta.appendChild(head); meta.appendChild(cap); card.appendChild(meta);
    if(lines.length){ const ul=el("div","result-lines"); ul.innerHTML=lines.map(l=>`<div>${l}</div>`).join(""); card.appendChild(ul); }
    const go = el("button","link-btn","See the House vote →");
    go.addEventListener("click", ()=>setTab("house"));
    card.appendChild(go);
    return withCompetitive(card);
  }
  meta.appendChild(head); meta.appendChild(cap); card.appendChild(meta);
  if(lines.length){ const ul=el("div","result-lines"); ul.innerHTML=lines.map(l=>`<div>${l}</div>`).join(""); card.appendChild(ul); }
  return withCompetitive(card);
}
// Chips for battleground states (Tilt/Lean) with optional expand for Likely states.
function withCompetitive(card){
  const notSafe = STATES.filter(s=>{
    const a = assignments[s[1]];
    return included[s[1]]!==false && a && a.strength && a.strength!=="safe" && partyOf(a.party);
  }).sort((x,y)=>evOf(y[1])-evOf(x[1]));
  if(!notSafe.length) return card;

  const close = notSafe.filter(s=>assignments[s[1]].strength==="tilt" || assignments[s[1]].strength==="lean");
  const likely = notSafe.filter(s=>assignments[s[1]].strength==="likely");
  const shown = showAllNotSafe ? notSafe : (close.length ? close : likely.slice(0, 8));
  const hiddenCount = notSafe.length - shown.length;

  const row = el("div","comp-row");
  row.appendChild(el("span","comp-label", close.length && !showAllNotSafe ? "Battlegrounds:" : "Not safe:"));
  shown.forEach(s=>{
    const a = assignments[s[1]], p = partyOf(a.party);
    const chip = el("button","comp-chip");
    chip.innerHTML = `<span class="dot" style="background:${esc(p.color)}"></span>${s[1]} <span class="mono">${evOf(s[1])}</span> <span class="muted">${STRENGTH_LABEL[a.strength]} ${esc(p.abbr)}</span>`;
    chip.title = `${s[0]}: ${STRENGTH_LABEL[a.strength]} ${p.name}`;
    chip.addEventListener("click", ()=>openDetails(s[1]));
    row.appendChild(chip);
  });
  if(hiddenCount > 0 || (showAllNotSafe && close.length && likely.length)){
    const toggle = el("button","comp-chip");
    toggle.textContent = showAllNotSafe ? "Battlegrounds only" : `+${hiddenCount} Likely`;
    toggle.addEventListener("click", ()=>{ showAllNotSafe = !showAllNotSafe; renderPresidentCenter(); });
    row.appendChild(toggle);
  }
  card.appendChild(row);
  return card;
}

/* ---------- brush toolbar (works the same with mouse or touch) ---------- */
function renderToolbar(){
  const card = el("div","card toolbar");
  const tools = el("div","tool-row");
  const mk = (id, label, color, title)=>{
    const b = el("button","tool-btn"+(brushMode===id?" active":""), label);
    if(color){ b.style.setProperty("--pc", color); b.classList.add("party-tool"); }
    if(title) b.title = title;
    b.addEventListener("click", ()=>{ brushMode=id; renderPresidentCenter(); });
    tools.appendChild(b);
  };
  mk("cycle","Cycle",null,"Each tap moves a state to the next party (Shortcut: C)");
  parties.forEach((p, idx)=>mk(p.id, p.abbr, p.color, `Paint ${p.name}${idx < 6 ? ` (Shortcut: ${idx+1})` : ""}`));
  mk("clear","Clear",null,"Tap a state to make it unassigned (Shortcut: X)");
  mk("details","Details",null,"Tap a state to edit it (Shortcut: D)");

  tools.appendChild(el("span","tool-spacer"));
  const styleBtn = el("button","margin-preset-btn map-style-btn", mapStyle === "wiki" ? "Show margin shading" : "Hide margin shading");
  styleBtn.title = mapStyle === "wiki" ? "Shade states by Safe/Likely/Lean/Tilt and show the tier tools" : "One flat colour per winner, like Wikipedia's maps";
  styleBtn.addEventListener("click", ()=>{
    setMapStyle(mapStyle === "wiki" ? "tiers" : "wiki");
    document.querySelector(".map-style-btn")?.focus();
  });
  tools.appendChild(styleBtn);
  if(electionYear === 2024 && mapStyle === "tiers"){
    const anyNonSafe = STATES.some(([,abbr])=>included[abbr]!==false && assignments[abbr] && assignments[abbr].strength !== "safe");
    const preset = el("button","margin-preset-btn", anyNonSafe ? "Flat Safe colors" : "2024 margins");
    preset.title = anyNonSafe ? "Set all assigned states to flat Safe shading" : "Shade assigned states by real 2024 margin tiers (Safe/Likely/Lean/Tilt)";
    preset.addEventListener("click", ()=>{
      STATES.forEach(([,abbr])=>{
        if(!assignments[abbr]) return;
        assignments[abbr].strength = anyNonSafe ? "safe" : marginToStrength(Math.abs(REAL_MARGINS_2024[abbr] ?? 20));
      });
      save(); renderAll();
    });
    tools.appendChild(preset);
  }
  card.appendChild(tools);

  const srow = el("div","strength-row");
  STRENGTHS.forEach(st=>{
    const b = el("button","strength-btn"+(brushStrength===st?" active":""), STRENGTH_LABEL[st]);
    b.addEventListener("click", ()=>{ brushStrength=st; renderPresidentCenter(); });
    srow.appendChild(b);
  });
  if(mapStyle === "tiers") card.appendChild(srow);
  card.appendChild(el("div","tool-hint","Tap a state to apply. Shortcuts: C cycle, 1–3 parties, X clear, D details · right-click clears, double-click/long-press opens details."));
  return card;
}

function openDetails(abbr){
  selectedState = abbr;
  if(activeTab!=="president") setTab("president"); else renderAll();
  if(narrow()) document.getElementById("sideRight").scrollIntoView({behavior:"smooth", block:"start"});
}

/* ---------- the map ---------- */
function hexToRgb(h){
  h = String(h).replace("#","");
  if(h.length===3) h = h.split("").map(c=>c+c).join("");
  const n = parseInt(h,16); return [(n>>16)&255,(n>>8)&255,n&255];
}
// Same look as the on-screen CSS color-mix shading, baked into a flat RGB colour for coast callouts & PNG export.
const STRENGTH_MIX = {safe:1, likely:0.78, lean:0.58, tilt:0.40};
// "wiki" paints each winner one flat colour on white, like Wikipedia's electoral maps;
// "tiers" shades by Safe/Likely/Lean/Tilt. Display only: it never changes the map's data.
const MAP_STYLE_KEY = "electoral_studio_map_style";
let mapStyle = "wiki";
try{ if(localStorage.getItem(MAP_STYLE_KEY) === "tiers") mapStyle = "tiers"; }catch(e){}
const WIKI_COLORS = {flat:true, empty:"#b3b3b3", excluded:"#e6e6e6", ink:"#000000", muted:"#72777d", bg:"#ffffff", sub:"#54595d"};
function setMapStyle(style){
  mapStyle = style;
  try{ localStorage.setItem(MAP_STYLE_KEY, style); }catch(e){}
  renderPresidentCenter();
}
// The tier controls are hidden in the flat style, so painting there always means Safe.
function paintStrength(){ return mapStyle === "wiki" ? "safe" : brushStrength; }
function brightnessOf(hex){
  const [r,g,b] = hexToRgb(hex);
  return (r*299 + g*587 + b*114)/1000;
}
function flatInk(party){ return party && brightnessOf(party.color) < 100 ? "#ffffff" : WIKI_COLORS.ink; }
function isLightTheme(){ return document.documentElement.getAttribute("data-theme")==="light"; }
function shade(hex, strength){
  const w = STRENGTH_MIX[strength] ?? 1;
  const [r,g,bl] = hexToRgb(hex);
  const [fr,fg,fb] = isLightTheme() ? [255,255,255] : [22,28,38];
  const mix = (c, f) => Math.max(0, Math.min(255, Math.round(c * w + f * (1 - w))));
  return `rgb(${mix(r,fr)},${mix(g,fg)},${mix(bl,fb)})`;
}

/* ---------- hover tooltip (mouse/pen only; never required on touch) ---------- */
function hideMapTooltip(){
  const tip = document.getElementById("mapTooltip");
  if(tip) tip.hidden = true;
}
function positionMapTooltip(e){
  const tip = document.getElementById("mapTooltip");
  if(!tip || tip.hidden) return;
  const pad = 14;
  let x = e.clientX + pad, y = e.clientY + pad;
  const rect = tip.getBoundingClientRect();
  if(x + rect.width > window.innerWidth - 8) x = e.clientX - rect.width - pad;
  if(y + rect.height > window.innerHeight - 8) y = e.clientY - rect.height - pad;
  tip.style.left = Math.max(8, x) + "px";
  tip.style.top = Math.max(8, y) + "px";
}
function showStateTooltip(e, abbr){
  if(e.pointerType === "touch") return;
  const tip = document.getElementById("mapTooltip"); if(!tip) return;
  const st = STATES.find(x=>x[1]===abbr); if(!st) return;
  const inc = included[abbr] !== false;
  const a = assignments[abbr];
  const p = inc && a ? partyOf(a.party) : null;
  const marginText = electionYear === 2024 ? formatMargin2024(abbr) : null;
  const statusHtml = !inc
    ? "Excluded from election"
    : p
      ? `<span class="dot" style="background:${esc(p.color)};margin-right:0"></span>${STRENGTH_LABEL[a.strength||"safe"]} ${esc(p.name)}`
      : "Unassigned";
  tip.innerHTML = `<div class="tt-title"><span>${esc(st[0])}</span><span class="mono">${evOf(abbr)} EV</span></div>`
    + `<div class="tt-sub">${statusHtml}</div>`
    + (marginText ? `<div class="tt-sub">2024 actual: <b>${esc(marginText)}</b></div>` : "");
  tip.hidden = false;
  positionMapTooltip(e);
}
function showDistrictTooltip(e, stateAbbr, d){
  if(e.pointerType === "touch") return;
  const tip = document.getElementById("mapTooltip"); if(!tip) return;
  const p = partyOf(d.winner);
  tip.innerHTML = `<div class="tt-title"><span>${esc(d.id)}</span><span class="mono">${d.ev} EV</span></div>`
    + `<div class="tt-sub">${p ? `<span class="dot" style="background:${esc(p.color)};margin-right:0"></span>${esc(p.name)}` : "Unassigned"}</div>`;
  tip.hidden = false;
  positionMapTooltip(e);
}

// Builds the map SVG. With handlers, it's the live interactive map; with exportColors it's
// a self-contained picture (all colours and fonts inline) for the PNG download.
// The state label and its visible district circles should add up to the full EV count.
function districtInsets(abbr){
  const stateWinner = assignments[abbr]?.party;
  return (districtStates[abbr]?.districts || []).filter(d=>!d.allocation && d.winner !== stateWinner);
}
function mapLabelVotes(abbr){
  return evOf(abbr) - districtInsets(abbr).reduce((sum,d)=>sum+d.ev,0);
}
function buildCoastCallout(abbr, index, handlers, exportColors, view){
  const name = STATES.find(state=>state[1]===abbr)[0];
  const voteCount = view ? view.label(abbr) : mapLabelVotes(abbr);
  const assignment = assignments[abbr];
  const party = view ? view.party(abbr) : partyOf(assignment?.party);
  const flat = exportColors ? exportColors.flat : mapStyle === "wiki";
  const fill = view ? view.fill(abbr) : party ? shade(party.color, flat ? "safe" : assignment.strength) : exportColors?.empty || "var(--map-empty)";
  const rgb = party && !view ? fill.match(/\d+/g).map(Number) : null;
  const brightness = rgb && (rgb[0]*299 + rgb[1]*587 + rgb[2]*114)/1000;
  const ink = flat ? flatInk(party) : rgb ? (brightness >= 160 ? "#151922" : "#fff") : exportColors?.ink || "var(--ink)";
  const group = document.createElementNS(SVG_NS,"g");
  group.setAttribute("transform",`translate(${COAST_CALLOUT_X} ${COAST_CALLOUT_Y + index * COAST_CALLOUT_STEP})`);
  group.setAttribute("data-coast-state",abbr);
  const title = document.createElementNS(SVG_NS,"title");
  title.textContent = view ? name : `${name}: ${voteCount} electoral votes`;
  group.appendChild(title);
  const rect = document.createElementNS(SVG_NS,"rect");
  rect.setAttribute("width","67");
  rect.setAttribute("height","24");
  rect.setAttribute("rx","2");
  rect.setAttribute("fill",fill);
  group.appendChild(rect);
  for(const [value, x, align] of [[abbr,8,"start"],[voteCount,59,"end"]]){
    const label = document.createElementNS(SVG_NS,"text");
    label.setAttribute("x",x);
    label.setAttribute("y","12");
    label.setAttribute("fill",ink);
    label.setAttribute("font-family","Helvetica Neue, Arial, sans-serif");
    label.setAttribute("font-size","17");
    label.setAttribute("font-weight","700");
    label.setAttribute("text-anchor",align);
    label.setAttribute("dominant-baseline","central");
    label.setAttribute("pointer-events","none");
    label.textContent = value;
    group.appendChild(label);
  }
  if(handlers){
    group.setAttribute("role","button");
    group.setAttribute("tabindex","0");
    group.setAttribute("aria-label",title.textContent);
    group.style.cursor = "pointer";
    handlers(group,abbr);
    group.addEventListener("keydown", e=>{
      if(e.key === "Enter" || e.key === " "){
        e.preventDefault();
        group.dispatchEvent(new MouseEvent("click"));
        document.querySelector(`[data-coast-state="${abbr}"]`)?.focus();
      }
    });
  }
  return group;
}

// `view` recolours and relabels the states for something other than electoral votes (the House and Senate boxes):
// {label(abbr), fill(abbr), party(abbr) for the label's ink, defs: svg nodes the fills refer to}. Needs exportColors.
function buildMapSvg(handlers, exportColors, view){
  const X = exportColors;
  const flat = X ? X.flat : mapStyle === "wiki";
  const svg = document.createElementNS(SVG_NS,"svg");
  svg.setAttribute("viewBox",MAP_VIEWBOX);
  svg.setAttribute("class", X ? "usmap-static" : "usmap" + (flat ? " flat" : ""));
  if(view) svg.append(...view.defs);
  const labelAttrs = (t, size)=>{
    if(!X) return;
    t.setAttribute("fill",X.ink); t.setAttribute("font-family","Helvetica Neue, Arial, sans-serif");
    t.setAttribute("font-weight","700"); t.setAttribute("font-size",size);
    t.setAttribute("dominant-baseline","central");
  };

  STATES.forEach(s=>{
    const abbr = s[1];
    const d = STATE_PATHS[abbr];
    if(!d) return;
    const path = document.createElementNS(SVG_NS,"path");
    path.setAttribute("d", d);
    path.dataset.state = abbr;
    if(X){
      const a = assignments[abbr], p = included[abbr]!==false && a && partyOf(a.party);
      if(included[abbr]===false && flat){ path.setAttribute("fill",X.excluded); path.setAttribute("stroke","#ffffff"); }
      else if(included[abbr]===false){ path.setAttribute("fill","none"); path.setAttribute("stroke",X.muted); path.setAttribute("stroke-dasharray","3 2"); }
      else { path.setAttribute("fill", view ? view.fill(abbr) : p ? shade(p.color, flat ? "safe" : a.strength) : X.empty); path.setAttribute("stroke","#0d1117"); }
      path.setAttribute("stroke-width","1");
    } else {
      const title = document.createElementNS(SVG_NS,"title");
      title.textContent = `${s[0]} — ${evOf(abbr)} EV`;
      path.appendChild(title);
      applyStateVisual(path, abbr);
      if(handlers) handlers(path, abbr);
    }
    svg.appendChild(path);
  });
  // Draw the selected state last so its neighbours don't cover half of the outline.
  const selectedPath = svg.querySelector("path.selected");
  if(selectedPath) svg.appendChild(selectedPath);

  // Each interior label stacks the state abbreviation above its electoral votes.
  const labelLayer = document.createElementNS(SVG_NS,"g");
  labelLayer.setAttribute("class","map-labels");
  STATES.forEach(s=>{
    const abbr = s[1];
    const pos = LABEL_POS[abbr];
    if(!pos || included[abbr]===false || !(view || evOf(abbr))) return;
    const labels = [
      { value: abbr, y: pos.y - 11, size: 13, className: "state-abbr" },
      { value: view ? view.label(abbr) : mapLabelVotes(abbr), y: pos.y + 7, size: 24, className: "state-votes" },
    ];
    for(const label of labels){
      const text = document.createElementNS(SVG_NS,"text");
      text.setAttribute("x",pos.x);
      text.setAttribute("y",label.y);
      text.setAttribute("class",`ev-label ${label.className}`);
      text.dataset.labelState = abbr;
      labelAttrs(text,label.size);
      if(X) text.setAttribute("text-anchor","middle");
      if(flat && abbr !== "HI") text.style.fill = flatInk(view ? view.party(abbr) : partyOf(assignments[abbr]?.party)); // Hawaii's label sits in the ocean
      text.textContent = label.value;
      labelLayer.appendChild(text);
    }
  });

  // Congressional-district insets — drawn for ANY district (on ANY state with districts turned
  // on) whose winner actually differs from its state's own at-large winner, same rule a real
  // results map uses: no need to call out a district that already matches the color it sits on.
  // Maine and Nebraska use hand-placed spots; anything else falls back to a small computed
  // position near that state's label, since no curated spot exists for it.
  Object.keys(districtStates).forEach(stateAbbr=>{
    if(view || included[stateAbbr]===false) return;
    let fallbackI = 0;
    districtInsets(stateAbbr).forEach(d=>{
      const inset = SPLIT_INSET[d.id] || fallbackInsetPos(stateAbbr, fallbackI++);

      const circle = document.createElementNS(SVG_NS,"circle");
      circle.setAttribute("cx",inset.cx); circle.setAttribute("cy",inset.cy); circle.setAttribute("r",inset.r);
      circle.setAttribute("class","district-inset");
      const p = partyOf(d.winner);
      if(X){ circle.setAttribute("fill", p ? p.color : X.empty); circle.setAttribute("stroke","#0d1117"); }
      else {
        if(p) circle.style.fill = p.color;
        const dTitle = document.createElementNS(SVG_NS,"title");
        dTitle.textContent = `${d.id} — ${d.ev} EV (congressional district)`;
        circle.appendChild(dTitle);
        if(handlers) wireDistrict(circle, stateAbbr, d);
      }
      svg.appendChild(circle);
      const dLabel = document.createElementNS(SVG_NS,"text");
      dLabel.setAttribute("x",inset.cx); dLabel.setAttribute("y",inset.cy);
      dLabel.setAttribute("class","ev-label district-inset-label");
      labelAttrs(dLabel, 18);
      if(flat) dLabel.style.fill = flatInk(p);
      if(X) dLabel.setAttribute("text-anchor","middle");
      dLabel.textContent = d.ev;
      labelLayer.appendChild(dLabel);
    });
  });

  svg.appendChild(labelLayer);
  COAST_CALLOUTS.forEach((abbr,index)=>{
    if(included[abbr]!==false && (view || evOf(abbr))) svg.appendChild(buildCoastCallout(abbr,index,handlers,X,view));
  });
  return svg;
}

// One district (inset circle or chip) responds to the current tool just like a state does.
function applyToolToDistrict(stateAbbr, d){
  const stateWinner = assignments[stateAbbr] && assignments[stateAbbr].party;
  if(brushMode==="details"){ openDetails(stateAbbr); return; }
  if(brushMode==="clear") d.winner = stateWinner || parties[0].id;
  else if(brushMode==="cycle") d.winner = nextPartyId(d.winner);
  else d.winner = brushMode;
  save(); renderAll();
}
function wireDistrict(node, stateAbbr, d){
  node.addEventListener("pointerenter", e=>showDistrictTooltip(e, stateAbbr, d));
  node.addEventListener("pointermove", positionMapTooltip);
  node.addEventListener("pointerleave", hideMapTooltip);
  node.addEventListener("click", ()=>{ hideMapTooltip(); applyToolToDistrict(stateAbbr, d); });
  node.addEventListener("contextmenu", e=>{
    e.preventDefault();
    if(lastPointerType==="touch") return;
    hideMapTooltip();
    d.winner=(assignments[stateAbbr]&&assignments[stateAbbr].party)||parties[0].id; save(); renderAll();
  });
}

// Touch: long-press opens details (the phone stand-in for double-click); a long-press also
// fires contextmenu on Android, which must not clear the state.
let lastPointerType = "mouse", lpTimer = null, lpStart = null, suppressClickUntil = 0;
let lastClick = null; // {abbr, before, t} — lets a double-click undo the two clicks that made it

function wireStateHandlers(node, abbr){
  node.addEventListener("pointerenter", e=>showStateTooltip(e, abbr));
  node.addEventListener("pointermove", positionMapTooltip);
  node.addEventListener("pointerleave", hideMapTooltip);
  node.addEventListener("pointerdown", e=>{
    lastPointerType = e.pointerType;
    hideMapTooltip();
    clearTimeout(lpTimer);
    if(e.pointerType!=="touch") return;
    lpStart = {x:e.clientX, y:e.clientY};
    lpTimer = setTimeout(()=>{
      suppressClickUntil = Date.now()+800;
      if(navigator.vibrate) try{ navigator.vibrate(15); }catch(_){}
      openDetails(abbr);
    }, 550);
  });
  node.addEventListener("pointermove", e=>{
    if(lpStart && Math.hypot(e.clientX-lpStart.x, e.clientY-lpStart.y)>10){ clearTimeout(lpTimer); lpStart=null; }
  });
  ["pointerup","pointercancel","pointerleave"].forEach(ev=>node.addEventListener(ev, ()=>{ clearTimeout(lpTimer); lpStart=null; }));

  node.addEventListener("click", ()=>{
    if(Date.now()<suppressClickUntil) return;
    if(included[abbr]===false){ if(brushMode==="details") openDetails(abbr); return; }
    if(brushMode==="details"){ openDetails(abbr); return; }
    const cur = assignments[abbr];
    const now = Date.now();
    if(lastClick && lastClick.abbr===abbr && now-lastClick.t<450) lastClick.t = now;
    else lastClick = {abbr, before: cur ? Object.assign({},cur) : null, t:now};
    if(brushMode==="clear") delete assignments[abbr];
    else if(brushMode==="cycle") assignments[abbr] = {party:nextPartyId(cur && cur.party), strength:paintStrength()};
    else assignments[abbr] = {party:brushMode, strength:paintStrength()};
    save(); renderAll();
  });
  node.addEventListener("contextmenu", e=>{
    e.preventDefault();
    if(lastPointerType==="touch" || included[abbr]===false) return;
    delete assignments[abbr];
    save(); renderAll();
  });
  node.addEventListener("dblclick", ()=>{
    if(brushMode==="details") return;
    // put back whatever the two clicks of this double-click changed
    if(lastClick && lastClick.abbr===abbr && Date.now()-lastClick.t<800){
      if(lastClick.before) assignments[abbr] = lastClick.before; else delete assignments[abbr];
      lastClick = null; save();
    }
    openDetails(abbr);
  });
}

// Worded like the caption under a Wikipedia results map.
function buildMapCaption(){
  const {totals} = computeTally("president");
  const shown = parties.filter(p=>(totals[p.id]||0)>0).sort((a,b)=>totals[b.id]-totals[a.id]);
  const caption = el("div","map-caption");
  const denotes = shown.map(p=>`<span class="swatch" style="background:${esc(p.color)}"></span> denotes ${statesCarried(p.id).count ? "states" : "electoral votes"} won by ${esc(p.nominee ? [p.nominee,p.runningMate].filter(Boolean).join("/") : p.name)}`);
  caption.innerHTML = `Presidential election results map. ${denotes.length ? denotes.join(", ") + ". " : ""}Numbers indicate electoral votes.`;
  return caption;
}

function renderSplitChips(){
  // Split-vote controls — full editable chip list for every district on every state that
  // currently has districts turned on; only the ones that diverge also get a map inset above.
  const splitRow = document.createElement("div"); splitRow.className="split-votes";
  Object.entries(districtStates).forEach(([stateAbbr, sd])=>{
    if(included[stateAbbr]===false) return;
    sd.districts.forEach(d=>{
      const p = partyOf(d.winner);
      const chip = document.createElement("button");
      chip.className="split-chip";
      chip.style.background = p ? p.color : "var(--map-empty)";
      chip.title = `${d.id} (${d.ev} EV)`;
      chip.innerHTML = `${esc(d.id)} <span class="n">${d.ev} EV</span>`;
      wireDistrict(chip, stateAbbr, d);
      splitRow.appendChild(chip);
    });
  });
  return splitRow;
}
function renderCoastPills(){
  // Mobile-friendly tappable pills for small East Coast states (shown on <=640px via CSS).
  const coastRow = document.createElement("div"); coastRow.className="coast-pills";
  COAST_CALLOUTS.forEach(abbr=>{
    if(included[abbr]===false || !evOf(abbr)) return;
    const a = assignments[abbr];
    const p = a && partyOf(a.party);
    const fill = p ? shade(p.color, mapStyle === "wiki" ? "safe" : a.strength) : "var(--map-empty)";
    const rgb = p ? fill.match(/\d+/g).map(Number) : null;
    const brightness = rgb && (rgb[0]*299 + rgb[1]*587 + rgb[2]*114)/1000;
    const ink = rgb ? (brightness >= 160 ? "#151922" : "#fff") : "var(--ink)";
    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = "coast-pill";
    pill.style.background = fill;
    pill.style.color = ink;
    pill.innerHTML = `${abbr} <span class="n">${mapLabelVotes(abbr)}</span>`;
    wireStateHandlers(pill, abbr);
    coastRow.appendChild(pill);
  });
  return coastRow;
}

function renderMapView(c){
  c.appendChild(renderToolbar());
  const wrap = document.createElement("div"); wrap.className="mapwrap" + (mapStyle === "wiki" ? " flat" : "");
  wrap.appendChild(buildMapSvg(wireStateHandlers));
  if(mapStyle === "wiki") wrap.appendChild(buildMapCaption());
  c.appendChild(wrap);

  c.append(renderSplitChips(), renderCoastPills());

  const dbl = document.createElement("div");
  dbl.style.cssText="text-align:center;color:var(--muted-2);font-size:.78rem;margin-top:10px";
  if(electionYear === 2024){
    dbl.textContent = "When districts split, the state number excludes votes shown in circles. Use Details to edit votes or participation.";
  } else {
    dbl.innerHTML = `Uses modern state outlines. States without recorded votes are shown as outlines. Split and uncounted votes are editable in the chips above. <a href="https://www.archives.gov/electoral-college/${electionYear}" target="_blank" rel="noopener">National Archives results</a>.`;
  }
  c.appendChild(dbl);
}

// Mirrors how Wikipedia's own election infoboxes phrase "states carried": states won outright,
// plus DC and any congressional district picked up separately from that state's at-large winner
// (e.g. Trump: "31 + ME-02", Harris: "19 + DC + NE-02" in the real 2024 box).
function statesCarried(partyId){
  let count = 0; const extras = [];
  STATES.forEach(s=>{
    const abbr = s[1];
    if(included[abbr]===false) return;
    const a = assignments[abbr];
    const won = a && a.party===partyId;
    if(abbr==="DC"){ if(won) extras.push("DC"); return; }
    if(won) count++;
  });
  Object.entries(districtStates).forEach(([abbr, sd])=>{
    if(included[abbr]===false) return;
    const stateWinner = assignments[abbr] && assignments[abbr].party;
    sd.districts.forEach(d=>{
      if(d.winner===partyId && d.winner!==stateWinner) extras.push(d.allocation ? `${abbr} (${d.ev} EV)` : d.id.replace("-","-0"));
    });
  });
  return {count, extras};
}

/* ============================== ELECTION BOX (Wikipedia-style) ============================== */
const photoOf = (p, name) => p.photo && name===p.nominee ? p.photo : aaePortrait(name, "portraits/");

// Uploads are shrunk to portrait size so they fit in this browser's storage.
function pickPhoto(p){
  const inp = document.createElement("input"); inp.type="file"; inp.accept="image/*";
  inp.addEventListener("change", async ()=>{
    const f = inp.files[0]; if(!f) return;
    const url = URL.createObjectURL(f);
    try{
      const img = new Image();
      await new Promise((res,rej)=>{ img.onload=res; img.onerror=rej; img.src=url; });
      const W=330, H=440, k=Math.max(W/img.width, H/img.height);
      const cv = document.createElement("canvas"); cv.width=W; cv.height=H;
      const g = cv.getContext("2d"); g.fillStyle="#fff"; g.fillRect(0,0,W,H);
      g.drawImage(img, (W-img.width*k)/2, 0, img.width*k, img.height*k); // crop from the bottom, keep the face
      const cur = partyOf(p.id); if(!cur) return;
      cur.photo = cv.toDataURL("image/jpeg",0.85);
      save(); renderAll();
    }catch(e){ toast("That file couldn't be read as an image."); }
    finally{ URL.revokeObjectURL(url); }
  });
  inp.click();
}

// A piece of box text you can click and retype. `who` is a party id, or "" for the election itself.
function editable(who, field, value, hint){
  const text = value==null ? "" : typeof value==="number" ? value.toLocaleString("en-US") : value;
  return `<span class="ed" contenteditable="plaintext-only" role="textbox" spellcheck="false" aria-label="${esc(hint)}" data-who="${esc(who)}" data-field="${field}" data-fk="b-${esc(who)}-${field}" data-hint="${esc(hint)}">${esc(text)}</span>`;
}
const NUMERIC = ["popularVotes","turnoutPct"];
function wireEditable(node){
  const before = node.textContent;
  node.addEventListener("keydown", e=>{
    if(e.key==="Enter"){ e.preventDefault(); node.blur(); }
    else if(e.key==="Escape"){ node.textContent = before; node.blur(); }
  });
  node.addEventListener("blur", ()=>{
    const text = node.textContent.trim();
    if(!node.isConnected || text===before.trim()) return;
    const {who, field} = node.dataset;
    const target = who ? partyOf(who) : electionMeta;
    if(!target) return;
    let v = text;
    if(NUMERIC.includes(field)){
      v = text==="" ? null : Number(text.replace(/[,%\s]/g,""));
      if(v!==null && !(v>=0 && isFinite(v))){ node.textContent = before; toast("That needs to be a number."); return; }
    }
    if(field==="name" && !v) v = "Party";
    target[field] = v;
    save(); renderSoon();
  });
}

function surname(name){
  const w = String(name||"").trim().split(/\s+/).filter(x=>!/^(jr|sr|i|ii|iii|iv)\.?$/i.test(x));
  return w[w.length-1] || "";
}
function ticketOf(p){ return [surname(p.nominee), surname(p.runningMate)].filter(Boolean).join("/") || "the "+p.name+" ticket"; }
function colorName(hex){
  const [r,g,b] = hexToRgb(hex).map(c=>c/255);
  const mx=Math.max(r,g,b), mn=Math.min(r,g,b), d=mx-mn;
  if(d<0.09) return mx>0.8 ? "white" : mx<0.2 ? "black" : "gray";
  let h = mx===r ? ((g-b)/d+6)%6 : mx===g ? (b-r)/d+2 : (r-g)/d+4; h*=60;
  return h<18||h>=340 ? "red" : h<42 ? "orange" : h<68 ? "yellow" : h<165 ? "green" : h<195 ? "teal" : h<250 ? "blue" : h<295 ? "purple" : "pink";
}
const capital = t => t.charAt(0).toUpperCase()+t.slice(1);
const listOf = a => a.length<2 ? a.join("") : a.slice(0,-1).join(", ")+(a.length>2?",":"")+" and "+a[a.length-1];

const navYear = (y, text) => !y ? "" : canLoad(y) ? `<button type="button" data-year="${y}" title="Load the ${y} election">${text}</button>` : text;

// Lays out one box. rows = [label, party => html, plain?]; foot = up to two [heading, name html, party html].
function buildBox({title, date, prev, next, meta, cands, rows, nameOf, svg, caption, foot}){
  const box = el("div","infobox");
  // like Wikipedia: up to three candidates side by side, then a second block underneath
  const per = cands.length===4 ? 2 : 3;
  const blocks = [];
  for(let i=0;i<cands.length;i+=per) blocks.push(cands.slice(i,i+per));
  const blockHtml = blocks.map(b=>`<table class="infobox-cands">
    <tr><td class="lab"></td>${b.map(p=>`<td class="pic"><button type="button" class="photo" data-photo="${esc(p.id)}" title="Upload a photo" aria-label="Upload a photo for ${esc(p.name)}"><img src="${esc(photoOf(p,nameOf(p)))}" alt="${esc(nameOf(p)||p.name)}"></button><div class="band" style="background:${esc(p.color)}"></div></td>`).join("")}</tr>
    ${rows.map(([label,fn])=>`<tr class="cand-row"><th scope="row">${label}</th>${b.map(p=>`<td class="cand">${fn(p)??""}</td>`).join("")}</tr>`).join("")}
  </table>`).join("");
  box.innerHTML = `<div class="infobox-title">${title}</div>
    <div class="infobox-nav"><span>${navYear(prev,"← "+prev)}</span><b>${date}</b><span>${navYear(next,next+" →")}</span></div>
    <div class="infobox-meta">${meta.join("<br>")}</div>
    ${blockHtml}
    <div class="infobox-map"></div>
    <div class="infobox-caption">${caption}</div>
    <table class="infobox-foot"><tr>${foot.map(f=>`<td><b>${f[0]}</b><br><br>${f[1]}<br>${f[2]}</td>`).join("")}</tr></table>`;
  const mapCell = box.querySelector(".infobox-map");
  mapCell.appendChild(svg);
  if(mapStyle === "wiki" || !svg.classList.contains("usmap")) mapCell.classList.add("flat");
  box.querySelectorAll(".ed").forEach(wireEditable);
  box.querySelectorAll("[data-year]").forEach(b=>b.addEventListener("click", ()=>openYear(+b.dataset.year)));
  box.querySelectorAll("[data-photo]").forEach(b=>b.addEventListener("click", ()=>pickPhoto(partyOf(b.dataset.photo))));
  return box;
}
const partyLink = p => `<span class="lk">${esc(p.name)}</span>`;

function presidentBox(){
  const o = presidentOutcome();
  const ev = p => o.totals[p.id]||0;
  const allVotes = parties.reduce((n,p)=>n+(p.popularVotes||0),0) + (+electionMeta.otherVotes||0);
  // With a contender's votes missing and no figure for everyone else, a share of the rest would be wrong
  const othersKnown = electionMeta.otherVotes!=null && electionMeta.otherVotes!=="";
  const votesMissing = !othersKnown && parties.some(p=>ev(p)>0 && !p.popularVotes);
  const pct = p => p.popularVotes && allVotes && !votesMissing ? p.popularVotes/allVotes*100 : 0;
  // Wikipedia lists whoever won electoral votes or at least 5% of the popular vote, but leaves stray
  // electors (fewer than 1% of the votes, and no state or district carried) to a note
  const carried = {}; parties.forEach(p=>{ carried[p.id] = statesCarried(p.id); });
  const stray = p => ev(p)>0 && ev(p)<o.grandTotal*.01 && pct(p)<5 && !carried[p.id].count && !carried[p.id].extras.some(x=>!x.includes("EV"));
  let cands = o.ranked.filter(p=>(ev(p)>0 || pct(p)>=5) && !stray(p));
  const strays = o.ranked.filter(stray);
  if(!cands.length) cands = parties.slice(0,2);

  const year = +((electionMeta.title||"").match(/\b(1[7-9]|2\d)\d\d\b/)||[])[0] || electionYear;
  const change = electionMeta.turnoutChange;
  const meta = [
    `${o.grandTotal} members of the <span class="lk">Electoral College</span>`,
    `${o.need} electoral votes needed to win`,
    `<b>Turnout</b> ${editable("","turnoutPct",electionMeta.turnoutPct,"Add turnout ")}%${change ? ` <span class="${change>0?"up":"down"}">${change>0?"▲":"▼"}</span> ${Math.abs(change)} pp` : ""}`
  ];
  const bold = (p,t) => o.winner && o.winner.id===p.id ? `<b>${t}</b>` : t;
  const rows = [
    ["Nominee", p=>`<b class="lk">${editable(p.id,"nominee",p.nominee,"Add name")}</b>`],
    ["Party", p=>`<span class="lk">${editable(p.id,"name",p.name,"Party")}</span>`],
    ["Home state", p=>`<span class="lk">${editable(p.id,"homeState",p.homeState,"Add state")}</span>`],
    ["Running mate", p=>`<b class="lk">${editable(p.id,"runningMate",p.runningMate,"Add name")}</b>`],
    ["Electoral vote", p=>bold(p, ev(p))],
    ["States carried", p=>{ const {count,extras}=carried[p.id]; return bold(p, [count].concat(extras.map(x=>esc(x.replace("-","\u2011")))).join(" + ")); }],
    ["Popular vote", p=>{ const top = Math.max(...cands.map(q=>q.popularVotes||0)); const t=editable(p.id,"popularVotes",p.popularVotes,"Add votes"); return p.popularVotes && p.popularVotes===top ? `<b>${t}</b>` : t; }],
    ["Percentage", p=>pct(p) ? (pct(p)===Math.max(...cands.map(pct)) ? `<b>${pct(p).toFixed(1)}%</b>` : pct(p).toFixed(1)+"%") : "—"],
  ];

  const holders = cands.filter(p=>ev(p)>0);
  const weak = mapStyle === "tiers" && STATES.some(s=>{ const a=assignments[s[1]]; return included[s[1]]!==false && a && a.strength && a.strength!=="safe"; });
  const caption = "Presidential election results map. " +
    (holders.length ? capital(listOf(holders.map(p=>`${colorName(p.color)} denotes ${carried[p.id].count ? "states" : "electoral votes"} won by ${esc(ticketOf(p))}`)))+". " : "") +
    (weak ? "Lighter shades mark closer states. " : "") +
    `Numbers indicate electoral votes cast by each state${included.DC!==false && evOf("DC") ? " and the District of Columbia" : ""}.` +
    (strays.length ? ` Electoral votes also went to ${listOf(strays.map(p=>`${esc(p.nominee||p.name)} (${ev(p)})`))}.` : "") +
    (!othersKnown && cands.some(pct) ? " Percentages count only the candidates listed." : "");

  // Nobody is elected without a majority: say what happens instead of naming the leader
  let elected;
  if(o.winner) elected = ["Elected President", `<span class="lk">${esc(o.winner.nominee||o.winner.name)}</span>`, partyLink(o.winner)];
  else if(o.unassigned>0) elected = ["Elected President", "To be determined", o.unassigned===o.grandTotal ? "" : `${o.unassigned} electoral votes unassigned`];
  else {
    const c = contingent("house"), h = c.winner;
    if(c.noVote===c.grandTotal) elected = ["Elected President", "Decided by the House", ""]; else
    elected = ["Elected President", h ? `<span class="lk">${esc(h.p.nominee||h.p.name)}</span>` : "None (House deadlocked)", h ? partyLink(h.p)+"<br><small>by contingent election</small>" : ""];
  }
  const prior = partyOf(electionMeta.priorParty);
  return buildBox({
    title: editable("","title",electionMeta.title,"Election title"), date: editable("","date",electionMeta.date,"Date"),
    prev: year && year-4, next: year && year+4, meta, cands, rows, nameOf:p=>p.nominee,
    svg: buildMapSvg(wireStateHandlers), caption,
    foot: [["President before election", `<span class="lk">${editable("","priorNominee",electionMeta.priorNominee,"Add name")}</span>`, prior ? partyLink(prior) : electionMeta.priorPartyName ? `<span class="lk">${esc(electionMeta.priorPartyName)}</span>` : ""], elected]
  });
}

// The House and Senate tabs get their own box for the 12th Amendment vote they simulate.
function contingentBox(mode){
  const r = contingent(mode), house = mode==="house";
  const field = house ? "nominee" : "runningMate";
  const votes = {}; r.votes.forEach(v=>votes[v.p.id]=v.n);
  const cands = r.votes.length ? r.votes.map(v=>v.p) : parties.slice(0,2);
  const isWin = p => r.winner && r.winner.p.id===p.id;
  const n = p => votes[p.id]||0;
  const bold = (p,t)=> isWin(p) ? `<b>${t}</b>` : t;
  const seats = abbr => [0,1].map(i=>partyOf(senateAssign[abbr+"-"+i]));
  const defs = [];
  if(!house) STATES.forEach(([,abbr])=>{ // one senator each: stripes
    const [a,b] = seats(abbr);
    if((a && a.id) === (b && b.id)) return;
    const g = document.createElementNS(SVG_NS,"pattern");
    Object.entries({id:"sp-"+abbr, width:12, height:12, patternUnits:"userSpaceOnUse", patternTransform:"rotate(45)"}).forEach(([k,v])=>g.setAttribute(k,v));
    [a,b].forEach((p,i)=>{
      const r = document.createElementNS(SVG_NS,"rect");
      Object.entries({x:i*6, width:6, height:12, fill:p ? p.color : WIKI_COLORS.empty}).forEach(([k,v])=>r.setAttribute(k,v));
      g.appendChild(r);
    });
    defs.push(g);
  });
  const striped = new Set(defs.map(g=>g.id.slice(3)));
  const view = {
    defs,
    label: abbr => abbr==="DC" || (house && !partyOf(houseAssign[abbr])) ? "–" : house ? 1 : 2,
    party: abbr => abbr==="DC" || striped.has(abbr) ? null : house ? partyOf(houseAssign[abbr]) : seats(abbr)[0],
    fill: abbr => striped.has(abbr) ? `url(#sp-${abbr})` : view.party(abbr)?.color || WIKI_COLORS.empty
  };
  const map = buildMapSvg(null, WIKI_COLORS, view);
  map.classList.add("clickable");
  map.addEventListener("click", e=>{
    const abbr = e.target.dataset.state || e.target.closest("[data-coast-state]")?.dataset.coastState;
    if(!abbr || abbr==="DC" || included[abbr]===false) return;
    if(house) houseAssign[abbr] = nextHouse(houseAssign[abbr]);
    else { // a split state goes to its first senator's party, then both seats cycle together
      const [a,b] = [senateAssign[abbr+"-0"], senateAssign[abbr+"-1"]];
      senateAssign[abbr+"-0"] = senateAssign[abbr+"-1"] = a && a!==b ? a : nextPartyId(a);
    }
    save(); renderAll();
  });
  const holders = parties.filter(p=>computeTally(mode).totals[p.id]>0);
  const office = house ? "President" : "Vice President";
  const caption = (house ? "Vote by state delegation. " : "Senators by state. ") +
    (holders.length ? capital(listOf(holders.map(p=>`${colorName(p.color)} denotes ${esc(p.name)} ${house?"delegations":"senators"}`)))+". " : "") +
    (house ? "Evenly split delegations cast no vote." : "Stripes mark states with one senator from each of two parties.");
  return buildBox({
    title: `Contingent election for ${office}`, date: house ? "House of Representatives" : "United States Senate",
    meta: [house ? `${r.grandTotal} state delegations` : `${r.grandTotal} members of the Senate`, `${r.need} votes needed to win`],
    cands, nameOf:p=>p[field],
    rows: [
      ["Candidate", p=>`<b class="lk">${editable(p.id,field,p[field],"Add name")}</b>`],
      ["Party", partyLink],
      ["Electoral vote", p=>r.o.totals[p.id]||0],
      [house?"States carried":"Senate vote", p=>bold(p,n(p))],
      ["Percentage", p=>bold(p, r.grandTotal ? (n(p)/r.grandTotal*100).toFixed(1)+"%" : "—")],
    ],
    svg: map, caption,
    foot: [[`Elected ${office}`, r.winner ? `<span class="lk">${esc(r.winner.p[field]||r.winner.p.name)}</span>` : "None (deadlocked)", r.winner ? partyLink(r.winner.p) : ""]]
  });
}

// Loads a year from the arrows in the box. One Undo brings the old map back.
function openYear(year){
  loadElectionYear(year);
  save(); renderAll();
  toast(year === BLANK_YEAR ? `Started a blank ${year} election. Fill in the names and paint the map.` : `Loaded the real ${year} result.`, {label:"Undo", fn:undo});
}

function renderWikiActions(editDetails){
  const row = el("div","wiki-actions");
  if(editDetails){
    row.appendChild(el("span","tool-hint","Click any name, number, or photo in the box to change it."));
    const edit = el("button","act-btn","All details");
    edit.addEventListener("click", ()=>{
      candidateDetailsOpen = true;
      renderPresidentLeft();
      if(narrow()) setDrawerOpen(true);
      const card = document.getElementById("candidateDetailsCard");
      if(card){ card.open = true; card.scrollIntoView({behavior:"smooth", block:"nearest"}); card.querySelector("input")?.focus(); }
    });
    row.appendChild(edit);
  }
  const saveBox = el("button","act-btn","Save box"); saveBox.title = "Download the election box as a PNG image";
  saveBox.addEventListener("click", downloadBox);
  row.appendChild(saveBox);
  return row;
}
function renderWikiView(c){
  c.appendChild(renderToolbar());
  const view = el("div","wiki-view");
  view.append(renderWikiActions(true), presidentBox(), renderSplitChips(), renderCoastPills(), renderResultsTable());
  c.appendChild(view);
}
// The House and Senate tabs: individual seats, or the same vote as a Wikipedia box.
function renderCongressViews(c, mode){
  const toggle = el("div","view-toggle");
  [["seats", mode==="house" ? "Delegations" : "Seats"],["wiki","Wikipedia"]].forEach(([id,label])=>{
    const b = el("button","view-toggle-btn"+(congressView===id?" active":""), label);
    b.addEventListener("click", ()=>{ congressView = id; rememberView(); renderAll(); });
    toggle.appendChild(b);
  });
  c.appendChild(toggle);
  if(congressView !== "wiki") return false;
  const view = el("div","wiki-view");
  view.append(renderWikiActions(false), contingentBox(mode));
  c.appendChild(view);
  return true;
}

// "Results by state", laid out like the table in a Wikipedia election article. Rows open the state editor.
function renderResultsTable(){
  const o = presidentOutcome();
  const cols = o.ranked.filter(p=>(o.totals[p.id]||0)>0);
  const wrap = el("section","by-state");
  wrap.appendChild(el("h2",null,"Results by state"));
  wrap.appendChild(el("div","tool-hint","Click a state to change its electoral votes, split it by district, or leave it out."));
  const states = STATES.filter(s=>included[s[1]]===false ? isModern() : evOf(s[1])).sort((a,b)=>a[0].localeCompare(b[0]));
  const head = `<tr><th>State</th><th>EV</th>${cols.map(p=>`<th style="background:${esc(p.color)};color:${flatInk(p)}" title="${esc(p.name)}">${esc(surname(p.nominee)||p.abbr)}</th>`).join("")}</tr>`;
  const cellStrength = (a,p) => mapStyle === "tiers" && a && a.party===p.id ? a.strength : "safe";
  const row = s=>{
    const abbr = s[1], a = assignments[abbr], split = districtStates[abbr], inc = included[abbr]!==false;
    const got = {};
    if(inc){
      if(a) got[a.party] = split ? split.atLargeEv : evOf(abbr);
      if(split) split.districts.forEach(d=>{ if(d.winner) got[d.winner]=(got[d.winner]||0)+d.ev; });
    }
    const cells = cols.map(p=>got[p.id] ? `<td style="background:${shade(p.color, cellStrength(a,p))};color:${cellStrength(a,p)==="safe" ? flatInk(p) : "inherit"}">${got[p.id]}</td>` : `<td class="none">–</td>`).join("");
    return `<tr class="${inc?"":"excluded"}${selectedState===abbr?" sel":""}"><th scope="row"><button type="button" class="lk" data-state="${abbr}">${esc(s[0])}</button></th><td>${evOf(abbr)}</td>${cells}</tr>`;
  };
  const total = `<tr class="total"><th>Total</th><th>${o.grandTotal}</th>${cols.map(p=>`<th>${o.totals[p.id]}</th>`).join("")}</tr><tr class="total"><th>To win</th><th colspan="${cols.length+1}">${o.need}</th></tr>`;
  const grid = el("div","by-state-grid");
  grid.innerHTML = `<table class="wikitable">${head}${states.map(row).join("")}${total}</table>`;
  grid.addEventListener("click", e=>{ const b=e.target.closest("[data-state]"); if(b) openDetails(b.dataset.state); });
  wrap.appendChild(grid);
  return wrap;
}

function renderEvEditorView(c){
  const wrap = document.createElement("div"); wrap.className="card ev-editor";

  const hd = document.createElement("div"); hd.className="ev-editor-hd";
  const totalEv = STATES.reduce((sum,s)=>sum+evOf(s[1]),0);
  hd.innerHTML = `<h3 style="margin:0">Adjust Electoral Votes</h3><span class="mono">Total: ${totalEv}</span>`;
  wrap.appendChild(hd);

  const resetBtn = document.createElement("button");
  resetBtn.className="scenario-btn"; resetBtn.textContent="Reset all to real apportionment";
  resetBtn.addEventListener("click", ()=>{ evOverrides={}; save(); renderAll(); });
  wrap.appendChild(resetBtn);

  const list = document.createElement("div"); list.className="ev-edit-list";
  STATES.slice().sort((a,b)=>a[0].localeCompare(b[0])).forEach(s=>{
    const abbr = s[1];
    const split = districtStates[abbr];
    const row = document.createElement("div"); row.className="ev-edit-row";
    const name = document.createElement("span"); name.className="ev-edit-name";
    name.textContent = s[0] + (split ? " (districts)" : "");
    const slider = document.createElement("input");
    slider.type="range"; slider.min="0"; slider.max="60"; slider.value=evOf(abbr);
    slider.className="ev-slider";
    if(split){ slider.disabled = true; slider.title="Total is derived from its district split — edit that state's districts in the map's State Detail panel instead."; }
    const val = document.createElement("span"); val.className="ev-edit-val mono"; val.textContent = evOf(abbr);
    slider.addEventListener("input", e=>{ val.textContent = e.target.value; });
    slider.addEventListener("change", e=>{ evOverrides[abbr] = +e.target.value; save(); renderAll(); });
    row.appendChild(name); row.appendChild(slider); row.appendChild(val);
    list.appendChild(row);
  });
  wrap.appendChild(list);
  c.appendChild(wrap);
}

function renderPresidentRight(){
  const wrap = document.getElementById("sideRight"); wrap.innerHTML="";
  if(selectedState){
    const s = STATES.find(x=>x[1]===selectedState);
    const card = document.createElement("div"); card.className="card";
    const hd = document.createElement("div"); hd.className="detail-hd";
    hd.innerHTML = `<h3>${s[0]}</h3><button class="close-x">&times;</button>`;
    hd.querySelector(".close-x").setAttribute("aria-label","Close");
    hd.querySelector(".close-x").addEventListener("click", ()=>{
      selectedState=null; renderAll();
      if(narrow()) document.getElementById("center").scrollIntoView({behavior:"smooth", block:"start"});
    });
    card.appendChild(hd);

    const abbr = s[1];
    const split = districtStates[abbr];

    if(!split){
      const evLabel = document.createElement("label"); evLabel.className="field-label"; evLabel.htmlFor="sd-ev"; evLabel.textContent="Electoral Votes";
      card.appendChild(evLabel);
      const evInput = document.createElement("input");
      evInput.id="sd-ev"; evInput.className="ev-input"; evInput.type="number"; evInput.min="0"; evInput.value=evOf(abbr);
      evInput.addEventListener("change", e=>{
        const v = Math.max(0, parseInt(e.target.value)||0);
        evOverrides[abbr] = v; save(); renderAll();
      });
      card.appendChild(evInput);
    }

    const distLabel = document.createElement("div"); distLabel.className="field-label"; distLabel.textContent="Congressional Districts";
    card.appendChild(distLabel);
    const distRow = document.createElement("div"); distRow.className="toggle-row";
    distRow.innerHTML = `<label class="toggle-text" for="sd-split">Split EVs by district (like Maine/Nebraska)</label>
      <label class="switch"><input id="sd-split" type="checkbox" ${split?"checked":""}><span class="slider"></span></label>`;
    distRow.querySelector("input").addEventListener("change", e=>{
      if(e.target.checked){
        const totalEv = evOf(abbr);
        const winner = (assignments[abbr]&&assignments[abbr].party) || parties[0].id;
        districtStates[abbr] = {atLargeEv: Math.max(0,totalEv-1), districts:[{id:`${abbr}-1`, ev:1, winner}]};
      } else {
        evOverrides[abbr] = evOf(abbr); // preserve the total instead of silently reverting to the real default
        delete districtStates[abbr];
      }
      save(); renderAll();
    });
    card.appendChild(distRow);

    if(split){
      const atLargeLabel = document.createElement("label"); atLargeLabel.className="field-label"; atLargeLabel.htmlFor="sd-atlarge"; atLargeLabel.textContent="At-Large EV (goes to the winner below)";
      card.appendChild(atLargeLabel);
      const atLargeInput = document.createElement("input");
      atLargeInput.id="sd-atlarge"; atLargeInput.className="ev-input"; atLargeInput.type="number"; atLargeInput.min="0"; atLargeInput.value=split.atLargeEv;
      atLargeInput.addEventListener("change", e=>{ split.atLargeEv = Math.max(0, parseInt(e.target.value)||0); save(); renderAll(); });
      card.appendChild(atLargeInput);

      split.districts.forEach((d,i)=>{
        const dCard = document.createElement("div");
        dCard.style.cssText = "margin-top:10px; padding:8px; border:1px solid var(--line); border-radius:8px";
        const dHd = document.createElement("div");
        dHd.style.cssText = "display:flex; justify-content:space-between; align-items:center; margin-bottom:6px";
        dHd.innerHTML = `<span style="font-weight:700; font-size:.82rem">${escapeAttr(d.id)}</span>`;
        const rm = document.createElement("button"); rm.className="icon-btn"; rm.textContent="×"; rm.title="Remove district";
        rm.addEventListener("click", ()=>{
          split.districts.splice(i,1);
          if(split.districts.length===0){
            evOverrides[abbr] = split.atLargeEv;
            delete districtStates[abbr];
          }
          save(); renderAll();
        });
        dHd.appendChild(rm);
        dCard.appendChild(dHd);

        const idInput = document.createElement("input");
        idInput.className="ev-input"; idInput.type="text"; idInput.value=d.id; idInput.style.marginBottom="6px";
        idInput.addEventListener("change", e=>{ d.id = e.target.value || d.id; save(); renderAll(); });
        dCard.appendChild(idInput);

        const evInput = document.createElement("input");
        evInput.className="ev-input"; evInput.type="number"; evInput.min="0"; evInput.value=d.ev; evInput.style.marginBottom="6px";
        evInput.addEventListener("change", e=>{ d.ev = Math.max(0, parseInt(e.target.value)||0); save(); renderAll(); });
        dCard.appendChild(evInput);

        const dGrid = document.createElement("div"); dGrid.className="assign-grid";
        parties.forEach(p=>{
          const b = document.createElement("button");
          const picked = d.winner===p.id;
          b.className="assign-btn"+(picked?" picked":"");
          if(picked) b.style.background=p.color;
          b.textContent = p.abbr;
          b.addEventListener("click", ()=>{ d.winner=p.id; save(); renderAll(); });
          dGrid.appendChild(b);
        });
        dCard.appendChild(dGrid);
        card.appendChild(dCard);
      });

      const addBtn = document.createElement("button");
      addBtn.className="add-party-btn"; addBtn.style.marginTop="8px"; addBtn.textContent="+ Add district";
      addBtn.addEventListener("click", ()=>{
        const n = split.districts.length+1;
        const winner = (assignments[abbr]&&assignments[abbr].party) || parties[0].id;
        split.districts.push({id:`${abbr}-${n}`, ev:1, winner});
        save(); renderAll();
      });
      card.appendChild(addBtn);
    }

    const incLabel = document.createElement("div"); incLabel.className="field-label"; incLabel.textContent="Participation";
    card.appendChild(incLabel);
    const trow = document.createElement("div"); trow.className="toggle-row";
    trow.innerHTML = `<label class="toggle-text" for="sd-include">Include in election</label>
      <label class="switch"><input id="sd-include" type="checkbox" ${included[s[1]]!==false?"checked":""}><span class="slider"></span></label>`;
    trow.querySelector("input").addEventListener("change", e=>{
      included[s[1]] = e.target.checked; save(); renderAll();
    });
    card.appendChild(trow);
    const note = document.createElement("div");
    note.style.cssText="font-size:.76rem;color:var(--muted);margin-top:8px";
    note.textContent = "Excluding a state removes its EVs, House delegation, and Senate seats from every tab's totals.";
    card.appendChild(note);

    const assignLabel = document.createElement("div"); assignLabel.className="field-label"; assignLabel.textContent=split?"At-large winner":"Assign winner";
    card.appendChild(assignLabel);
    const grid = document.createElement("div"); grid.className="assign-grid";
    parties.forEach(p=>{
      const b = document.createElement("button");
      const cur = assignments[s[1]];
      const picked = cur && cur.party===p.id;
      b.className="assign-btn"+(picked?" picked":"");
      if(picked) b.style.background=p.color;
      b.textContent = p.abbr;
      b.addEventListener("click", ()=>{ assignments[s[1]] = {party:p.id, strength:(cur&&cur.strength)||"safe"}; save(); renderAll(); });
      grid.appendChild(b);
    });
    card.appendChild(grid);
    wrap.appendChild(card);
  } else {
    const card = document.createElement("div"); card.className="card";
    card.innerHTML = `<h3>State Detail</h3><div style="color:var(--muted);font-size:.85rem">Pick the Details tool and tap a state (or double-click / long-press it, or choose it in the list below) to edit its electoral votes, include or exclude it, or set its winner.</div>`;
    wrap.appendChild(card);
  }

  const listCard = document.createElement("div"); listCard.className="card";
  listCard.innerHTML = `<h3>All States</h3>`;
  const searchInp = document.createElement("input");
  searchInp.type = "search";
  searchInp.className = "state-search";
  searchInp.placeholder = "Filter states...";
  searchInp.setAttribute("aria-label", "Filter states");
  searchInp.value = stateFilterQuery;
  listCard.appendChild(searchInp);

  const list = document.createElement("div"); list.className="states-list";
  const rowItems = [];
  STATES.slice().sort((a,b)=>a[0].localeCompare(b[0])).forEach(s=>{
    const abbr=s[1]; const inc = included[abbr]!==false;
    const a = assignments[abbr]; const p = a && partyOf(a.party);
    const row = document.createElement("div");
    row.className="row"+(inc?"":" excluded")+(selectedState===abbr?" active-row":"");
    row.innerHTML = `<span><span class="dot" style="background:${p?p.color:'var(--map-empty)'}"></span>${s[0]}</span><span class="mono">${evOf(abbr)}</span>`;
    row.addEventListener("click", ()=>{ selectedState=abbr; renderAll(); });
    list.appendChild(row);
    rowItems.push({row, text:`${s[0]} ${abbr}`.toLowerCase()});
  });
  const applyStateFilter = ()=>{
    const q = stateFilterQuery.trim().toLowerCase();
    for(const item of rowItems) item.row.style.display = (!q || item.text.includes(q)) ? "" : "none";
  };
  applyStateFilter();
  searchInp.addEventListener("input", ()=>{ stateFilterQuery = searchInp.value; applyStateFilter(); });
  listCard.appendChild(list);
  wrap.appendChild(listCard);
}

/* ============================== CONTINGENT ELECTION ============================== */
// 12th Amendment: with no electoral-vote majority, the House picks the President from the top
// 3 electoral-vote finishers (one vote per state delegation, majority of all states needed) and
// the Senate picks the VP from the top 2 (majority of the whole Senate). Running mates are
// assumed to finish exactly as their tickets did.
function contingent(mode){
  const o = presidentOutcome();
  const finishers = o.ranked.filter(p=>(o.totals[p.id]||0)>0);
  const eligible = finishers.slice(0, mode==="house"?3:2);
  const {totals, grandTotal} = computeTally(mode);
  const need = Math.floor(grandTotal/2)+1;
  const votes = eligible.map(p=>({p, n:totals[p.id]||0})).sort((a,b)=>b.n-a.n);
  const cast = votes.reduce((s,v)=>s+v.n,0);
  const winner = votes.find(v=>v.n>=need) || null;
  return {o, eligible, votes, need, grandTotal, noVote:grandTotal-cast, winner};
}
function renderContingentScoreboard(mode){
  const {wrap: card, majority, grandTotal} = renderTallyBar(mode);
  const r = contingent(mode);
  const meta = el("div","scoreboard-meta");
  const head = el("div","result-head");
  const cap = el("div","tally-caption", `${majority} to win of ${grandTotal} total`);
  const body = el("div","result-lines");
  const unit = mode==="house" ? "delegations" : "senators";
  const office = mode==="house" ? "President" : "Vice President";
  if(!r.eligible.length){
    head.innerHTML = `<b>No candidates yet</b>`;
    body.innerHTML = `<div>Assign states on the President tab first: only candidates who won electoral votes can be chosen here.</div>`;
    meta.appendChild(head); meta.appendChild(cap); card.appendChild(meta); card.appendChild(body); return card;
  }
  if(r.winner){
    head.innerHTML = `<span class="dot big" style="background:${esc(r.winner.p.color)}"></span><b>${esc(r.winner.p.name)} ticket elected ${office}</b> <span class="mono">${r.winner.n} of ${r.grandTotal}</span>`;
  } else {
    head.innerHTML = `<b>Deadlock</b> <span class="muted">no one has ${r.need} ${unit}</span>`;
  }
  const lines = [];
  lines.push(r.o.winner
    ? `${esc(r.o.winner.name)} already has an electoral-vote majority, so this vote wouldn't happen. Showing it as a what-if.`
    : `No electoral-vote majority, so this vote decides the ${office}.`);
  lines.push(`Eligible: ${r.votes.map(v=>`<span class="dot" style="background:${esc(v.p.color)}"></span>${esc(v.p.name)} <b class="mono">${v.n}</b>`).join(" &nbsp; ")} &nbsp;·&nbsp; ${r.need} needed.`);
  if(r.noVote>0) lines.push(`${r.noVote} ${unit} cast no vote for an eligible candidate${mode==="house"?" (evenly split, unassigned, or held by a party not in the top three)":" (unassigned, or held by a party not in the top two)"}.`);
  if(!r.winner) lines.push(mode==="house"
    ? "Under the 20th Amendment, if the House hasn't chosen by Inauguration Day, the Vice President-elect acts as President until it does."
    : "If the Senate also can't choose, the Presidential Succession Act puts the Speaker of the House next in line to act as President.");
  body.innerHTML = lines.map(l=>`<div>${l}</div>`).join("");
  meta.appendChild(head); meta.appendChild(cap); card.appendChild(meta); card.appendChild(body);
  return card;
}

/* ============================== HOUSE TAB ============================== */
const nextHouse = cur => {
  const order = parties.map(p=>p.id).concat(SPLIT);
  const i = order.indexOf(cur);
  return order[(i+1) % order.length];
};
function renderHouseLeft(){
  const wrap = document.getElementById("sideLeft"); wrap.innerHTML="";
  appendDrawerHeader(wrap, "House Setup");
  const brush = el("div","card");
  brush.innerHTML = `<h3>Assign Delegation</h3>`;
  brush.appendChild(el("div","tool-hint","Tap a state to cycle its delegation's one vote through your parties, then Split (an evenly divided delegation casts no vote)."));
  wrap.appendChild(brush);

  const scen = el("div","card"); scen.innerHTML = `<h3>Delegations</h3>`;
  const mk = (label, fn) => { const b=el("button","scenario-btn",label); b.addEventListener("click", ()=>{ fn(); save(); renderAll(); }); return b; };
  scen.appendChild(mk("Real delegations (119th Congress, 2025)", ()=>{ Object.keys(REAL_HOUSE).forEach(a=>houseAssign[a]=REAL_HOUSE[a]); }));
  scen.appendChild(mk("Match the presidential map", ()=>{ STATES.forEach(s=>{ if(s[1]!=="DC"){ const a=assignments[s[1]]; houseAssign[s[1]] = a ? a.party : undefined; } }); }));
  scen.appendChild(mk("Clear all", ()=>{ Object.keys(houseAssign).forEach(k=>delete houseAssign[k]); }));
  wrap.appendChild(scen);

  wrap.appendChild(renderPartyManager());
  const note = el("div","card amend-note");
  note.innerHTML = `<h3>12th Amendment — House</h3>
    Triggered if no candidate gets an electoral-vote majority.<br><br>
    &bull; Each state delegation gets <b>1 vote</b><br>
    &bull; Only the <b>top 3</b> electoral-vote finishers are eligible<br>
    &bull; A majority of all states is needed to win<br>
    &bull; A split delegation casts no vote<br>
    &bull; DC does not vote (not a state)`;
  wrap.appendChild(note);
}
function renderHouseCenter(){
  const c = document.getElementById("center"); c.innerHTML="";
  c.appendChild(renderContingentScoreboard("house"));
  if(renderCongressViews(c, "house")) return;
  const eligibleIds = contingent("house").eligible.map(p=>p.id);
  const grid = el("div","house-grid");
  STATES.filter(s=>s[1]!=="DC").sort((a,b)=>a[0].localeCompare(b[0])).forEach(s=>{
    const abbr=s[1]; const inc = included[abbr]!==false;
    const cell = el("button","house-cell"+(inc?"":" excluded"));
    const val = houseAssign[abbr];
    const p = inc ? partyOf(val) : null;
    if(p){ cell.style.background=p.color; cell.style.color="#fff"; if(eligibleIds.length && !eligibleIds.includes(p.id)) cell.classList.add("ineligible"); }
    else if(inc && val===SPLIT) cell.classList.add("split");
    const seatLabel = s[3] === 1 ? "1 seat" : `${s[3]} seats`;
    cell.title = `${s[0]} (${seatLabel}): ${p ? p.name : val===SPLIT ? "split delegation (no vote)" : "unassigned"}`;
    cell.innerHTML = `<span class="abbr">${abbr}</span><span class="n">${val===SPLIT && inc ? "Split" : seatLabel}</span>`;
    cell.addEventListener("click", ()=>{ if(inc){ houseAssign[abbr]=nextHouse(val); save(); renderAll(); } });
    grid.appendChild(cell);
  });
  c.appendChild(grid);
}
function renderHouseRight(){
  const wrap = document.getElementById("sideRight"); wrap.innerHTML="";
  const card = el("div","card");
  card.innerHTML = `<h3>Delegation Breakdown</h3>`;
  const list = el("div","states-list");
  const {totals} = computeTally("house");
  let split = 0, none = 0;
  STATES.forEach(s=>{ const a=s[1]; if(a==="DC"||included[a]===false) return; const v=houseAssign[a]; if(v===SPLIT) split++; else if(!partyOf(v)) none++; });
  const rows = parties.map(p=>[p.color, p.name, totals[p.id]||0]);
  if(split) rows.push(["repeating-linear-gradient(45deg,var(--muted-2) 0 2px,transparent 2px 4px)","Split (no vote)",split]);
  if(none) rows.push(["var(--map-empty)","Unassigned",none]);
  list.innerHTML = rows.map(([c,n,v])=>`<div class="row"><span><span class="dot" style="background:${esc(c)}"></span>${esc(n)}</span><span class="mono">${v}</span></div>`).join("");
  card.appendChild(list);
  wrap.appendChild(card);
}

/* ============================== SENATE TAB ============================== */
function renderSenateLeft(){
  const wrap = document.getElementById("sideLeft"); wrap.innerHTML="";
  appendDrawerHeader(wrap, "Senate Setup");
  const brush = document.createElement("div"); brush.className="card";
  brush.innerHTML = `<h3>Assign Seat</h3>`;
  const hint = document.createElement("div");
  hint.style.cssText="font-size:.78rem;color:var(--muted)";
  hint.textContent = "Click a seat to cycle it through your parties, right-click to clear it.";
  brush.appendChild(hint);
  wrap.appendChild(brush);
  wrap.appendChild(renderPartyManager());

  const scen = document.createElement("div"); scen.className="card";
  scen.innerHTML = `<h3>Scenarios</h3>`;
  const seatKeys = Object.keys(senateAssign).filter(k=>included[k.split("-")[0]]!==false);
  const mk = (label, fn) => { const b=document.createElement("button"); b.className="scenario-btn"; b.textContent=label; b.addEventListener("click", ()=>{ fn(); save(); renderAll(); }); return b; };
  scen.appendChild(mk("Real current Senate", ()=>{
    STATES.forEach(s=>{
      const abbr=s[1], makeup=s[5]; const seats=[];
      for(let i=0;i<makeup[0];i++) seats.push("D");
      for(let i=0;i<makeup[1];i++) seats.push("R");
      for(let i=0;i<makeup[2];i++) seats.push("I");
      seats.forEach((p,i)=>{ senateAssign[abbr+"-"+i]=p; });
    });
  }));
  scen.appendChild(mk("50 / 50 split", ()=>{
    const two = parties.slice(0,2);
    seatKeys.forEach((k,i)=>{ senateAssign[k]= i%2===0?two[0].id:two[1].id; });
  }));
  scen.appendChild(mk("Clear all", ()=>{ seatKeys.forEach(k=>delete senateAssign[k]); }));
  wrap.appendChild(scen);

  const note = document.createElement("div"); note.className="card amend-note";
  note.innerHTML = `<h3>12th Amendment — Senate</h3>
    Elects the VP if no candidate gets an electoral-vote majority.<br><br>
    &bull; Each senator gets <b>1 vote</b><br>
    &bull; Only the <b>top 2</b> VP finishers are eligible<br>
    &bull; A majority of the <b>whole Senate</b> is needed to win`;
  wrap.appendChild(note);
}
function renderSenateCenter(){
  const c = document.getElementById("center"); c.innerHTML="";
  c.appendChild(renderContingentScoreboard("senate"));
  if(renderCongressViews(c, "senate")) return;
  const grid = el("div","senate-grid");
  STATES.forEach(s=>{
    const abbr=s[1]; if(included[abbr]===false) return;
    const makeup=s[5]; const n = makeup[0]+makeup[1]+makeup[2];
    for(let i=0;i<n;i++){
      const key = abbr+"-"+i;
      const seat = el("button","seat", abbr);
      const p = partyOf(senateAssign[key]);
      if(p){ seat.style.background=p.color; seat.style.color="#fff"; }
      seat.title = s[0]+" seat "+(i+1)+(p?": "+p.name:"");
      seat.addEventListener("pointerdown", e=>{ lastPointerType=e.pointerType; });
      seat.addEventListener("click", ()=>{ senateAssign[key]=nextPartyId(senateAssign[key]); save(); renderAll(); });
      seat.addEventListener("contextmenu", e=>{ e.preventDefault(); if(lastPointerType==="touch") return; delete senateAssign[key]; save(); renderAll(); });
      grid.appendChild(seat);
    }
  });
  c.appendChild(grid);
}
function renderSenateRight(){
  const wrap = document.getElementById("sideRight"); wrap.innerHTML="";
  const card = el("div","card");
  card.innerHTML = `<h3>Seat Breakdown</h3>`;
  const list = el("div","states-list");
  const {totals, grandTotal} = computeTally("senate");
  const rows = parties.map(p=>[p.color, p.name, totals[p.id]||0]);
  const assigned = rows.reduce((s,r)=>s+r[2],0);
  if(grandTotal-assigned>0) rows.push(["var(--map-empty)","Unassigned",grandTotal-assigned]);
  list.innerHTML = rows.map(([c,n,v])=>`<div class="row"><span><span class="dot" style="background:${esc(c)}"></span>${esc(n)}</span><span class="mono">${v}</span></div>`).join("");
  card.appendChild(list);
  wrap.appendChild(card);
}

/* ============================== MAIN RENDER ============================== */
function renderAll(){
  hideMapTooltip();
  // Everything is rebuilt, so put the cursor (and anything half-typed) in the box back where it was.
  const act = document.activeElement, fk = act?.dataset?.fk, typed = fk && act.textContent;
  document.getElementById("electionTag").textContent = electionYear === BLANK_YEAR ? `Blank ${electionYear} map · fully editable` : `Real ${electionYear} presidential baseline · fully editable`;
  if(!isModern()) activeTab = "president";
  document.querySelectorAll("#tabs .tab-btn").forEach(button=>{
    const isDis = !isModern() && button.dataset.tab !== "president";
    button.classList.toggle("active", button.dataset.tab===activeTab);
    button.classList.toggle("is-disabled", isDis);
    button.setAttribute("aria-disabled", String(isDis));
    button.title = isDis ? "Switch Election year to 2024 to use the House & Senate simulators" : "";
  });
  if(activeTab==="president"){ renderPresidentLeft(); renderPresidentCenter(); renderPresidentRight(); }
  else if(activeTab==="house"){ renderHouseLeft(); renderHouseCenter(); renderHouseRight(); }
  else { renderSenateLeft(); renderSenateCenter(); renderSenateRight(); }
  const again = fk && [...document.querySelectorAll("[data-fk]")].find(e=>e.dataset.fk===fk);
  if(again){ again.focus({preventScroll:true}); if(again.textContent!==typed) again.textContent = typed; }
}
// After box text is committed: wait for focus (and any click in progress) to land first,
// so Tab moves to the next field and a click on a button isn't swallowed by the rebuild.
let soonTimer = null;
function renderSoon(){ clearTimeout(soonTimer); soonTimer = setTimeout(renderAll, 200); }

/* ============================== THEME ============================== */
function applyTheme(theme){
  document.documentElement.setAttribute("data-theme", theme);
  const btn = document.getElementById("themeToggle");
  if(btn){
    btn.textContent = theme === "dark" ? "☀ Light" : "☾ Dark";
    btn.title = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
    btn.setAttribute("aria-label", btn.title);
  }
  try{ localStorage.setItem("electoral_studio_theme", theme); }catch(e){}
  if(initialized) renderAll();
}
function initTheme(){
  let theme;
  try{ theme = localStorage.getItem("electoral_studio_theme"); }catch(e){}
  if(!theme) theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  applyTheme(theme);
  document.getElementById("themeToggle")?.addEventListener("click", ()=>{
    const cur = document.documentElement.getAttribute("data-theme") || "dark";
    applyTheme(cur === "dark" ? "light" : "dark");
  });
}

/* ============================== TOOLBAR & SHORTCUTS ============================== */
document.getElementById("undoBtn").addEventListener("click", undo);
document.getElementById("redoBtn").addEventListener("click", redo);
document.getElementById("shareBtn").addEventListener("click", shareLink);
document.getElementById("pngBtn").addEventListener("click", downloadPng);
document.addEventListener("keydown", e=>{
  const t = e.target;
  if(t && (t.tagName==="INPUT" || t.tagName==="TEXTAREA" || t.tagName==="SELECT" || t.isContentEditable)) return;
  if(e.key === "Escape"){
    setDrawerOpen(false);
    hideMapTooltip();
    return;
  }
  if(e.ctrlKey || e.metaKey){
    const k = e.key.toLowerCase();
    if(k==="z" && !e.shiftKey){ e.preventDefault(); undo(); }
    else if(k==="y" || (k==="z" && e.shiftKey)){ e.preventDefault(); redo(); }
    return;
  }
  if(e.altKey || activeTab!=="president" || !["map","wiki"].includes(presidentView)) return;
  const k = e.key.toLowerCase();
  if(k==="c" || k==="0"){ brushMode="cycle"; renderPresidentCenter(); }
  else if(k==="x"){ brushMode="clear"; renderPresidentCenter(); }
  else if(k==="d"){ brushMode="details"; renderPresidentCenter(); }
  else if(/^[1-9]$/.test(k)){
    const p = parties[Number(k)-1];
    if(p){ brushMode=p.id; renderPresidentCenter(); }
  }
});
// Clicking empty space (the ocean or the page around the map) deselects the state or county. Presses on
// a state, a county, a control or the detail panel don't count, nor does a drag that started on one.
const KEEPS_SELECTION = "#sideRight, .infobox, .wikitable, .usmap path, .usmap circle, [data-coast-state], .county-map path, .county-details, .county-table, button, a, input, select, textarea, label, summary, [role=button]";
const keepsSelection = e => e.composedPath().some(n=>n instanceof Element && n.matches(KEEPS_SELECTION));
let pressedEmptySpace = false;
document.addEventListener("pointerdown", e=>{ pressedEmptySpace = !keepsSelection(e); }, true);
document.addEventListener("click", e=>{
  if(!pressedEmptySpace || activeTab!=="president" || keepsSelection(e)) return;
  if(presidentView === "counties"){
    CountySwing.clearSelection();
    // Leave the county panel in place: rebuilding it would drop slider changes not yet applied.
    if(selectedState){ selectedState = null; renderPresidentRight(); }
  } else if(selectedState){ selectedState = null; renderAll(); }
});
window.addEventListener("hashchange", loadFromHash);
window.addEventListener("scroll", hideMapTooltip, true);

initTheme();
if(!loadSaved()) initDefaults();
undoStack = [serial()];
updateHistoryButtons();
initialized = true;
renderAll();
loadFromHash();
})();
document.querySelector('#simplify').onclick=function(){
 const active=document.body.classList.toggle('simple');
 this.textContent=active?'Advanced view':'Simple view';
 this.setAttribute('aria-pressed',String(active));
 window.dispatchEvent(new Event('resize'));
};
