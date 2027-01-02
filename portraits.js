// Portraits for election boxes, used by the Wikipedia view.
// All from the Library of Congress: White House portraits, and prints and photographs that are out of
// copyright or that it lists as having no known restrictions. Anyone not here gets a gray silhouette.
const AAE_PORTRAITS = {
  trump:["donald trump","donald j trump"], harris:["kamala harris"], biden:["joe biden"], obama:["barack obama","barack h obama"],
  gwbush:["george w bush"], hclinton:["hillary clinton","hillary rodham clinton"], gore:["al gore","albert gore"],
  bclinton:["bill clinton"], dukakis:["michael dukakis","michael s dukakis"], reagan:["ronald reagan"], carter:["jimmy carter"],
  ford:["gerald ford","gerald r ford"], nixon:["richard nixon","richard m nixon"], mcgovern:["george mcgovern"],
  humphrey:["hubert humphrey","hubert h humphrey"], wallace:["george wallace","george c wallace","wallace"],
  johnson:["lyndon b johnson","lyndon johnson"], goldwater:["barry goldwater","barry m goldwater"],
  washington:["george washington"], jadams:["john adams"], jefferson:["thomas jefferson"],
  ccpinckney:["charles c pinckney"], madison:["james madison"], monroe:["james monroe"],
  dclinton:["de witt clinton","dewitt clinton"], rking:["rufus king"], jackson:["andrew jackson"],
  jqadams:["john quincy adams"], crawford:["william h crawford"], clay:["henry clay"],
  wirt:["william wirt"], vanburen:["martin van buren"], whharrison:["william h harrison","william henry harrison"],
  webster:["daniel webster"], mangum:["willie p mangum"], polk:["james k polk"],
  cass:["lewis cass"], taylor:["zachary taylor"], scott:["winfield scott"],
  pierce:["franklin pierce"], buchanan:["james buchanan"], fremont:["john c fremont"],
  fillmore:["millard fillmore"], lincoln:["abraham lincoln"], breckinridge:["john c breckinridge"],
  bell:["john bell"], douglas:["stephen a douglas"], mcclellan:["george b mcclellan"],
  grant:["ulysses s grant"], seymour:["horatio seymour"], greeley:["horace greeley"],
  hayes:["rutherford b hayes"], tilden:["samuel j tilden"], garfield:["james a garfield"],
  hancock:["winfield s hancock","winfield scott hancock"], blaine:["james g blaine"], cleveland:["grover cleveland"],
  bharrison:["benjamin harrison"], weaver:["james b weaver"], mckinley:["william mckinley"],
  bryan:["william j bryan","william jennings bryan"], troosevelt:["theodore roosevelt"], parker:["alton b parker"],
  taft:["william h taft","william howard taft"], wilson:["woodrow wilson"], hughes:["charles e hughes","charles evans hughes"],
  harding:["warren g harding"], cox:["james m cox"], davis:["john w davis"],
  lafollette:["robert m la follette"], coolidge:["calvin coolidge"], hoover:["herbert c hoover","herbert hoover"],
  smith:["alfred e smith","al smith"], fdr:["franklin d roosevelt", "franklin delano roosevelt"], willkie:["wendell l willkie","wendell willkie"],
  dewey:["thomas e dewey"], truman:["harry s truman", "harry truman"], eisenhower:["dwight d eisenhower"],
  stevenson:["adlai stevenson ii", "adlai stevenson"], kennedy:["john f kennedy"]
};
const AAE_SILHOUETTE = "data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 160"><rect width="120" height="160" fill="#eaecf0"/><circle cx="60" cy="62" r="27" fill="#a2a9b1"/><path d="M10 160c0-42 22-60 50-60s50 18 50 60z" fill="#a2a9b1"/></svg>');
function aaePortrait(name, base){
  const key = String(name||"").normalize("NFD").toLowerCase().replace(/[^a-z ]/g,"").replace(/\s+/g," ").trim();
  const id = Object.keys(AAE_PORTRAITS).find(k=>AAE_PORTRAITS[k].includes(key));
  return id ? base+id+".jpg" : AAE_SILHOUETTE;
}
