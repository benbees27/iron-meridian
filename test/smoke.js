// Headless run: every nation on AI, checks the sim stays consistent and prints how the war unfolds.
// usage: node test/smoke.js [year=1936] [days=2200] [player=SWI]
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..', 'js');
const ctx = { console, Math, Date, JSON, Map, Set, Float32Array, Float64Array, Uint8Array, localStorage: { getItem() { return null; }, setItem() {} } };
vm.createContext(ctx);
const files = ['geo.js', 'data.js', 'map.js', 'sim.js', 'military.js', 'ai.js', 'command.js'];
vm.runInContext(files.map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n;\n') + '\n;this.__ = { get G() { return G; }, M, buildMap, newGame, advanceHour, hitsOf, calcStats, STATE_DEFS, COUNTRIES, fmtDate, isAtWar, stCtl, exists, saveGame, loadGame, tplStats };', ctx);
const X = ctx.__;
const [year = 1936, days = 2200, player = 'SWI'] = process.argv.slice(2);

assert.strictEqual(X.hitsOf(10, 5), 0.5 + 2, 'hits formula');
assert.strictEqual(X.hitsOf(4, 10), 0.4 * 1 + 0, 'hits below defense');
let t0 = Date.now();
X.buildMap(X.STATE_DEFS);
console.log(`map: ${X.M.hexes.filter(h => h.land).length} land hexes, ${X.M.states.length}/${X.STATE_DEFS.length} states, ${X.M.regions.length} air regions, ${Date.now() - t0}ms`);
assert.strictEqual(X.M.states.length, X.STATE_DEFS.length, 'every state got a hex');
for (const t in X.COUNTRIES) if (!X.COUNTRIES[t].offmapOnly) assert(X.M.states.some(s => s.tag === t && (s.def[11] || '').includes('C')), 'capital for ' + t);

t0 = Date.now();
X.newGame(+year, player);
const G = () => X.G;
console.log(`new game ${year}: ${Object.keys(G().divs).length} divisions, ${Object.keys(G().wings).length} wings, ${Object.keys(G().fleets).length} fleets, ${Date.now() - t0}ms`);
const majors = ['GER', 'ITA', 'UK', 'FRA', 'SOV', 'USA', 'POL'];
function report() {
  const g = G(), out = [];
  for (const t of majors) {
    const c = g.c[t]; if (!c) continue;
    const divs = Object.values(g.divs).filter(d => d.owner === t).length;
    const states = g.st.filter((s, i) => X.stCtl(i) === t).length;
    out.push(`${t}${c.alive ? '' : '†'} d${divs} s${states} f${c.eco ? c.eco.civ + '/' + c.eco.mil : '?'} sur${Math.round((c.surrender || 0) * 100)}`);
  }
  const wars = Object.keys(g.wars).length;
  console.log(`${X.fmtDate(g.day).padEnd(12)} wars:${String(wars).padStart(3)} T:${Math.round(g.tension * 100)}% | ${out.join(' | ')}`);
}
let slow = 0;
t0 = Date.now();
for (let d = 0; d < +days; d++) {
  const s = Date.now();
  for (let h = 0; h < 24; h++) X.advanceHour();
  const ms = Date.now() - s; if (ms > slow) slow = ms;
  if (d % 90 === 0) report();
  // invariants
  if (d % 30 === 0) {
    for (const id in G().divs) { const dv = G().divs[id]; assert(dv.str >= 0 && dv.str <= 1.0001, 'str range ' + dv.str); assert(!isNaN(dv.org), 'org NaN'); assert(X.M.hexes[dv.hex], 'div hex'); }
    for (const t in G().c) { const c = G().c[t]; assert(!isNaN(c.pp) && !isNaN(c.fuel), 'NaN country ' + t); for (const e in c.stock) assert(!isNaN(c.stock[e]) && c.stock[e] >= -1e-6, `stock ${t}.${e}=${c.stock[e]}`); }
  }
}
report();
console.log(`${days} days in ${((Date.now() - t0) / 1000).toFixed(1)}s, slowest day ${slow}ms`);
console.log('--- world log ---');
console.log(G().log.filter(l => l.k === 'world' && /declares war|capitulated|annexed|founds|lands troops/.test(l.m)).slice(0, 60).reverse().map(l => X.fmtDate(l.d) + '  ' + l.m).join('\n'));
const json = JSON.stringify(G());
console.log(`save size ${(json.length / 1024).toFixed(0)} KB`);
