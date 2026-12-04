// Core simulation: state, economy, politics, diplomacy. G is the whole serialisable game.
let G = null;
const START_MS = Date.UTC(1936, 0, 1);
const BUILD = { civ: { n: 'Civilian Factory', cost: 10800 }, mil: { n: 'Military Factory', cost: 7200 }, dock: { n: 'Naval Dockyard', cost: 6400 }, infra: { n: 'Infrastructure', cost: 3000 }, fort: { n: 'Fortifications', cost: 2500 }, ref: { n: 'Synthetic Refinery', cost: 6000 } };
const LOG_MAX = 200;
let REL = null; // cached relations, rebuilt when wars/factions change

const dayOf = s => Math.round((Date.parse(s + 'T00:00:00Z') - START_MS) / 864e5);
const dateOf = d => new Date(START_MS + d * 864e5);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtDate(day, hour) { const d = dateOf(day); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` + (hour == null ? '' : ` ${String(hour).padStart(2, '0')}:00`); }
const curYear = () => 1936 + G.day / 365.25;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const C = tag => G.c[tag];
const exists = tag => !!(G.c[tag] && G.c[tag].alive);
const hasFlag = (tag, f) => !!(G.c[tag] && G.c[tag].flags[f]);
const stOwner = i => G.st[i].owner;
const stCtl = i => G.ctl[M.states[i].seed];
const owns = (tag, name) => M.states.some((s, i) => s.name === name && G.st[i].owner === tag);
function stateByName(name) { return M.states.findIndex(s => s.name === name); }
function log(msg, tags, kind) {
  G.log.unshift({ d: G.day, m: msg, t: tags || [], k: kind || 'info' });
  if (G.log.length > LOG_MAX) G.log.length = LOG_MAX;
  if (typeof onLog === 'function' && (!tags || !tags.length || tags.includes(G.player) || kind === 'world')) onLog(G.log[0]);
}

// ---------- relations ----------
const warKey = (a, b) => a < b ? a + '|' + b : b + '|' + a;
function isAtWar(a, b) { return !!(a && b && a !== b && G.wars[warKey(a, b)]); }
function atWarAny(tag) { return !!(REL && REL.enemies[tag] && REL.enemies[tag].size); }
function rebuildRel() {
  REL = { enemies: {}, friends: {} };
  for (const t in G.c) { REL.enemies[t] = new Set(); REL.friends[t] = new Set([t]); }
  for (const k in G.wars) { const [a, b] = k.split('|'); REL.enemies[a].add(b); REL.enemies[b].add(a); }
  for (const t in G.c) {
    const c = G.c[t];
    if (c.faction && G.factions[c.faction]) for (const m of G.factions[c.faction].members) REL.friends[t].add(m);
    // co-belligerents: share an enemy and are not enemies themselves
    for (const e of REL.enemies[t]) for (const o of REL.enemies[e]) if (o !== t && !REL.enemies[t].has(o)) REL.friends[t].add(o);
  }
}
const isEnemy = (a, b) => a !== b && REL.enemies[a] && REL.enemies[a].has(b);
const isFriend = (a, b) => a === b || (REL.friends[a] && REL.friends[a].has(b));
const enemiesOf = t => [...(REL.enemies[t] || [])].filter(exists);
function factionOf(tag) { const f = G.c[tag].faction; return f ? G.factions[f] : null; }

// ---------- new game ----------
function makeCountry(tag) {
  const d = COUNTRIES[tag];
  const c = {
    tag, alive: true, ideo: d.ideo, pp: 50, stabBase: d.stab, wsBase: d.ws, stab: d.stab, ws: d.ws,
    laws: { conscription: d.laws[0], economy: d.laws[1], trade: d.laws[2] }, faction: null,
    techs: {}, eqlv: {}, techVer: 0, rslots: d.rs, research: [], rbonus: [], focus: null, done: {}, ideas: [], advisors: {}, decCd: {}, flags: {},
    stock: {}, lines: [], queue: [], mpUsed: 0, mpBonus: 0, mpTotal: 0, fuel: 3000, templates: [], training: [],
    wargoals: {}, justify: {}, guarantees: [], naps: [], offmap: { civ: 0, mil: 0, dock: 0, pop: 0, res: {} }, capitulated: false, surrender: 0,
    stats: { lostDivs: 0, killedDivs: 0, casualties: 0, built: 0 }, mods: {}, eco: null, ai: { lastMil: 0, prepare: null, invasionCd: 0 }, trade: [],
  };
  for (const e in EQUIP) c.stock[e] = 0;
  if (d.offmap) Object.assign(c.offmap, { civ: d.offmap.civ || 0, mil: d.offmap.mil || 0, dock: d.offmap.dock || 0, pop: d.offmap.pop || 0, res: parseRes(d.offmap.res) });
  return c;
}

function newGame(year, player) {
  STATS_CACHE.clear(); KM.clear();
  G = { v: 1, year, day: dayOf(year === 1939 ? '1939-08-14' : '1936-01-01'), hour: 0, player, nextId: 1, c: {}, st: [], ctl: [], divs: {}, armies: {},
    wings: {}, fleets: {}, invasions: {}, wars: {}, factions: {}, tension: year === 1939 ? 0.55 : 0.02, log: [], pending: [], fired: {}, deals: [],
    battles: {}, airSup: {}, airCas: {}, navSup: {}, over: null, speed: 1, paused: true };
  for (const s of M.states) {
    const d = s.def, f = d[11] || '';
    const fort = (f.match(/F(\d)/) || [0, 0])[1] | 0;
    const claims = [...f.matchAll(/c:(\w+)/g)].map(m => m[1]);
    G.st.push({ owner: s.tag, cores: f.includes('N') ? [] : [s.tag], claims, civ: d[5], mil: d[6], dock: d[7], infra: d[8], fort, ref: 0, dmg: 0, demil: f.includes('D') });
  }
  G.ctl = M.hexes.map(h => h.land ? M.states[h.st].tag : null);
  for (const t in COUNTRIES) G.c[t] = makeCountry(t);
  for (const t in G.c) {
    const c = G.c[t], d = COUNTRIES[t];
    const set = [...(d.major ? TECH_SETS.major : TECH_SETS.base), ...(TECH_SETS[d.techs] || [])];
    if (year === 1939) set.push(...TECH_SETS.y1939, ...(d.major ? TECH_SETS.y1939major : []), ...(TECH_SETS.y1939doct[t] || []));
    for (const id of set) grantTech(c, id, true);
    c.capital = M.states.findIndex((s, i) => s.tag === t && (s.def[11] || '').includes('C'));
    for (const [id, n, mods, until] of START_IDEAS[t] || []) if (!until || G.day < dayOf(until)) c.ideas.push({ id, n, mods, until: until ? dayOf(until) : 0 });
  }
  for (const t in G.c) makeGenerals(G.c[t]);
  rebuildRel();
  if (year === 1939) setup1939();
  for (const t in G.c) { computeMods(G.c[t]); computeEco(G.c[t]); }
  setupForces(year);
  for (const t in G.c) { const c = G.c[t]; computeManpower(c); if (t !== G.player) aiEconomy(c, true); else defaultLines(c); }
  rebuildRel();
  log(`${fmtDate(G.day)} — you lead ${COUNTRIES[player].n}.`, [player], 'world');
}

function setup1939() {
  const tr = (names, to) => names.forEach(n => { const i = stateByName(n); if (i >= 0) transferState(i, to, true); });
  annexCountry('AUS', 'GER', true);
  tr(['Prague', 'Sudetenland (West)', 'Sudetenland (North)', 'Pilsen', 'Budweis', 'Brno', 'Ostrava', 'Bratislava', 'Banská Bystrica'], 'GER');
  tr(['Košice', 'Ruthenia'], 'HUN');
  G.c.CZE.alive = false;
  tr(['Memel'], 'GER');
  annexCountry('ALB', 'ITA', true);
  for (const i in G.st) if (G.st[i].owner === 'GER') G.st[i].demil = false;
  const g = G.c.GER, s = G.c.SOV;
  createFaction('Axis', 'GER'); joinFaction('ITA', 'Axis');
  createFaction('Allies', 'UK'); joinFaction('FRA', 'Allies');
  g.wargoals.POL = 1; g.naps.push('SOV'); s.naps.push('GER'); s.flags.pact = 1;
  for (const n of ['Wilno', 'Nowogródek', 'Polesie', 'Volhynia', 'Tarnopol', 'Lwów', 'Białystok']) G.st[stateByName(n)].claims.push('SOV');
  for (const t of ['UK', 'FRA']) G.c[t].guarantees.push('POL', 'ROM', 'GRE');
  const done = { GER: ['ger_rhine', 'ger_anschluss', 'ger_sudeten', 'ger_bohemia', 'ger_memel', 'ger_danzig', 'ger_axis', 'ger_pact', 'ger_4yp', 'ger_synth', 'ger_rearm', 'ger_heavy', 'ger_panzer', 'ger_blitz', 'ger_air', 'ger_dive', 'ger_wall'],
    SOV: ['sov_5y2', 'sov_5y3', 'sov_purge', 'sov_deep', 'sov_acad'], UK: ['uk_rearm', 'uk_radar', 'uk_navy', 'uk_entente', 'uk_guar', 'uk_shadow'], FRA: ['fra_maginot', 'fra_rearm', 'fra_popfront'], ITA: ['ita_autarky', 'ita_albania', 'ita_steel', 'ita_north', 'ita_mare'], USA: ['usa_newdeal', 'usa_rearm'] };
  for (const t in done) for (const id of done[t]) { G.c[t].done[id] = G.day; const f = focusById(t, id); if (f) for (const e of f.eff) if (['civ', 'mil', 'dock', 'rslot', 'idea', 'offmap', 'refinery', 'fort', 'infra'].includes(e[0])) applyEffect(G.c[t], e, null, true); }
  G.c.SOV.ideas = G.c.SOV.ideas.filter(i => i.id !== 'purge'); G.c.SOV.ideas.push({ id: 'purge', n: 'Purged Officer Corps', mods: { attack: -0.15, defense: -0.1, org: -8 }, until: dayOf('1942-03-01') });
  Object.assign(G.c.GER.laws, { conscription: 'extensive', economy: 'war' }); G.c.GER.wsBase = 0.45;
  Object.assign(G.c.FRA.laws, { economy: 'partial' }); Object.assign(G.c.UK.laws, { economy: 'partial', conscription: 'limited' });
  Object.assign(G.c.POL.laws, { conscription: 'extensive', economy: 'partial' }); G.c.POL.wsBase = 0.6;
  Object.assign(G.c.SOV.laws, { conscription: 'extensive', economy: 'partial' });
  for (const [t, civ, mil] of [['GER', 10, 20], ['SOV', 6, 8], ['UK', 3, 6], ['FRA', 2, 5], ['ITA', 2, 3], ['POL', 1, 2]]) { applyEffect(G.c[t], ['civ', civ], null, true); applyEffect(G.c[t], ['mil', mil], null, true); }
  G.c.GER.ai.prepare = { target: 'POL', day: dayOf('1939-09-01') };
}

// Divisions, air wings, fleets and stock at the start
function setupForces(year) {
  for (const t in G.c) {
    const c = G.c[t], d = COUNTRIES[t];
    if (!c.alive) continue;
    const army = (START_ARMY[year] || {})[t] || [['inf', 6]];
    const presetIds = {};
    const ensure = key => presetIds[key] || (presetIds[key] = addTemplate(c, TEMPLATE_PRESETS[key].n, TEMPLATE_PRESETS[key].bats, TEMPLATE_PRESETS[key].sup.filter(s => supAllowed(c, s))));
    ensure('inf');
    const homeStates = M.states.map((s, i) => i).filter(i => G.st[i].owner === t && G.st[i].cores.includes(t)).sort((a, b) => (M.states[b].def[10] || 0) - (M.states[a].def[10] || 0));
    const deploy = Object.assign({}, d.deploy || {});
    let k = 0;
    for (const [key, n] of army) {
      const tpl = ensure(key);
      for (let j = 0; j < n; j++) {
        let si = -1;
        for (const name in deploy) if (deploy[name] > 0) { si = stateByName(name); deploy[name]--; break; }
        if (si < 0 && homeStates.length) si = homeStates[k++ % homeStates.length];
        const hex = si >= 0 ? pick(M.states[si].hexes) : -1;
        if (d.offmapOnly) { c.ai.reserve = (c.ai.reserve || 0) + 1; c.ai.reserveTpl = tpl; continue; }
        if (hex >= 0) { createDivision(c, tpl, hex, 1); c.mpUsed += tplStats(c, tpl).mp; }
      }
    }
    // surplus stock ~ one month of losses
    const tpl = c.templates[0], ts = tplStats(c, tpl.id);
    const depth = (d.major ? 4 : 1.5) * (year === 1939 ? 3 : 1);
    for (const e in ts.eq) c.stock[e] += Math.round(ts.eq[e] * depth);
    c.stock.inf += (d.major ? 3000 : 600) * (year === 1939 ? 3 : 1);
    const air = START_AIR[t] || {};
    const capReg = M.states[c.capital] ? M.states[c.capital].region : 0;
    for (const ty in air) {
      for (let n = air[ty]; n > 0; n -= 100) if (!d.offmapOnly) createWing(c, ty, Math.min(100, n), capReg); else c.stock[ty] += Math.min(100, n);
    }
    const nav = START_NAVY[t];
    if (nav) {
      c.stock.cnv = nav.cnv || 0;
      const bases = NAVY_BASES[t] || [[nearestZone(c), 1]];
      for (const [zname, share] of bases) {
        const z = typeof zname === 'number' ? zname : M.seas.findIndex(s => s.name === zname);
        if (z < 0) continue;
        const ships = {};
        for (const s of ['dd', 'cl', 'bb', 'ss']) ships[s] = Math.round((nav[s] || 0) * share);
        createFleet(c, ships, z);
      }
    }
  }
}
function nearestZone(c) {
  const st = M.states[c.capital]; if (!st) return 0;
  let best = 0, bd = 1e9;
  for (const s of M.seas) for (const p of s.ports) { const d = hexKm(p, st.seed); if (d < bd) { bd = d; best = s.id; } }
  return best;
}

// ---------- templates ----------
function supAllowed(c, s) { return !!c.techs[SUPPORT[s].tech]; }
function batAllowed(c, b) { return !!c.techs[BATS[b].tech]; }
function addTemplate(c, n, bats, sup) {
  const id = 't' + (G.nextId++);
  c.templates.push({ id, n, bats: bats.slice(), sup: sup.slice() });
  return id;
}
function tplById(c, id) { return c.templates.find(t => t.id === id); }
const STATS_CACHE = new Map();
function tplStats(c, tplId) {
  const key = c.tag + ':' + tplId + ':' + c.techVer + ':' + c.modVer;
  let s = STATS_CACHE.get(key);
  if (s) return s;
  const t = tplById(c, tplId) || c.templates[0];
  s = calcStats(c, t.bats, t.sup);
  STATS_CACHE.set(key, s);
  return s;
}
function calcStats(c, bats, sups) {
  const m = c.mods || {};
  const s = { w: 0, org: 0, hp: 0, sa: 0, ha: 0, def: 0, bt: 0, ap: 0, arm: 0, hard: 0, spd: 99, sup: 0, fuel: 0, eq: {}, mp: 0, aa: 0, ent: 5 + (m.entrench || 0), riv: 1, init: 0, terr: {}, mobile: false, armor: false, sym: 'inf', cost: 0 };
  const all = [];
  const lv = k => Math.max(1, c.eqlv[k] || 1);
  let armMax = 0, armSum = 0, apMax = 0, apSum = 0, n = 0, orgSum = 0, mobileCnt = 0, armorCnt = 0, symCount = {};
  for (const b of bats) {
    const B = BATS[b]; if (!B) continue;
    const L = lv(B.eqk), f = 1 + 0.2 * (L - 1), fa = 1 + 0.4 * (L - 1);
    const mob = B.fuel ? 1 + (m.mobSA || 0) : 1;
    const artm = b === 'art' ? 1 + (m.artSA || 0) : 1;
    s.w += B.w; s.hp += B.hp; s.sa += B.sa * f * mob * artm; s.ha += B.ha * f; s.def += B.def * f; s.bt += B.bt * f * (B.fuel ? 1 + (m.mobSA || 0) / 2 : 1);
    const arm = B.arm * fa, ap = B.ap * fa;
    armMax = Math.max(armMax, arm); armSum += arm; apMax = Math.max(apMax, ap); apSum += ap;
    let org = B.org;
    if (B.org > 0) org += (m.org || 0) + (B.fuel ? (m.mobOrg || 0) : 0) + (b === 'inf' || b === 'cav' || b === 'mtn' ? (m.infOrg || 0) : 0);
    orgSum += org; n++;
    s.hard += B.hard; s.spd = Math.min(s.spd, B.spd); s.sup += B.sup; s.fuel += B.fuel || 0; s.aa += B.aa || 0;
    for (const e in B.eq) s.eq[e] = (s.eq[e] || 0) + B.eq[e];
    s.mp += B.mp;
    if (B.terr) for (const t in B.terr) s.terr[t] = (s.terr[t] || 0) + B.terr[t] / bats.length;
    if (B.fuel) mobileCnt++;
    if (B.arm) armorCnt++;
    symCount[B.sym] = (symCount[B.sym] || 0) + B.w;
  }
  for (const k of sups) {
    const S = SUPPORT[k]; if (!S) continue;
    const L = S.eqk ? lv(S.eqk) : 1, f = 1 + 0.2 * (L - 1);
    s.hp += S.hp; s.sa += (S.sa || 0) * f; s.ha += (S.ha || 0) * f; s.def += (S.def || 0) * f; s.bt += (S.bt || 0) * f; s.aa += S.aa || 0;
    if (S.ap) { apMax = Math.max(apMax, S.ap); }
    orgSum += S.org + (S.org ? (m.org || 0) : 0); n++;
    for (const e in S.eq) s.eq[e] = (s.eq[e] || 0) + S.eq[e];
    s.mp += S.mp;
    const fx = S.fx || {};
    if (fx.entrench) s.ent += fx.entrench;
    if (fx.river) s.riv = fx.river;
    if (fx.def) s.def *= 1 + fx.def;
    if (fx.init) s.init += fx.init;
    if (fx.speed) s.spd *= 1 + fx.speed;
    if (fx.supply) s.sup *= 1 + fx.supply;
  }
  if (!n) n = 1;
  s.org = orgSum / n;
  s.hard = s.hard / Math.max(1, bats.length);
  s.arm = armMax * 0.3 + (armSum / Math.max(1, bats.length)) * 0.7;
  s.ap = apMax * 0.4 + (apSum / Math.max(1, bats.length)) * 0.6;
  if (s.spd === 99) s.spd = 4;
  s.spd *= 1 + (m.speed || 0);
  s.sup *= 1 + (m.supply || 0);
  s.mobile = mobileCnt >= bats.length / 2;
  s.armor = armorCnt >= 2;
  s.sym = Object.keys(symCount).sort((a, b) => symCount[b] - symCount[a])[0] || 'inf';
  if (s.armor) s.sym = 'arm'; else if (s.mobile) s.sym = 'mot';
  for (const e in s.eq) s.cost += s.eq[e] * EQUIP[e].cost;
  return s;
}

// ---------- techs & mods ----------
function grantTech(c, id, silent) {
  const t = TECHS[id]; if (!t || c.techs[id]) return;
  c.techs[id] = (G ? G.day : 0) + 1; // +1: day 0 must stay truthy
  if (t.eff.eq) for (const k in t.eff.eq) c.eqlv[k] = Math.max(c.eqlv[k] || 0, t.eff.eq[k]);
  c.techVer = (c.techVer || 0) + 1;
  if (!silent && G && c.tag === G.player) log(`Research complete: ${t.n}.`, [c.tag], 'tech');
}
function techAvailable(c, id) {
  const t = TECHS[id];
  if (c.techs[id]) return false;
  if (!t.req.every(r => c.techs[r])) return false;
  if (t.eff.ex && t.eff.ex.some(x => c.techs[x])) return false;
  if (c.research.some(r => r && r.id === id)) return false;
  return true;
}
function computeMods(c) {
  const m = {};
  const add = o => { for (const k in o) m[k] = (m[k] || 0) + o[k]; };
  for (const id in c.techs) if (TECHS[id].eff.mods) add(TECHS[id].eff.mods);
  for (const type in c.laws) { const L = LAWS[type].find(l => l.id === c.laws[type]); if (L && L.mods) add(L.mods); }
  for (const slot in c.advisors) { const a = ADVISORS[slot].find(x => x.id === c.advisors[slot]); if (a) add(a.mods); }
  c.ideas = c.ideas.filter(i => !i.until || i.until > G.day);
  for (const i of c.ideas) add(i.mods);
  const sig = JSON.stringify(m);
  if (sig !== c.modSig) { c.modSig = sig; c.modVer = (c.modVer || 0) + 1; }
  c.mods = m;
  const atWar = atWarAny(c.tag);
  const defensive = atWar && Object.keys(G.wars).some(k => G.wars[k].def === c.tag || (G.wars[k].b === c.tag && G.wars[k].att !== c.tag));
  c.stab = clamp(c.stabBase + (m.stab || 0) - (atWar ? 0.05 : 0) - Math.min(0.15, c.stats.casualties / 4e6), 0, 1);
  const fear = c.ideo === 'democratic' ? G.tension * 0.25 : G.tension * 0.1;
  c.ws = clamp(c.wsBase + (m.ws || 0) + fear + (defensive ? 0.2 : atWar ? 0.08 : 0), 0, 1);
}
function lawOf(c, type) { return LAWS[type].find(l => l.id === c.laws[type]); }
function lawAllowed(c, type, L) {
  if (L.ws && c.ws < L.ws && !(L.warOr && atWarAny(c.tag))) return false;
  if (L.war && !atWarAny(c.tag)) return false;
  return true;
}

// ---------- economy ----------
function slotsOf(i) { const s = M.states[i], st = G.st[i]; const n = Math.min(12, 1 + Math.floor(s.def[4] * 1.3) + Math.floor(s.hexes.length / 4)); return st.cores.includes(st.owner) ? n : Math.ceil(n / 2); }
function usedSlots(i) { const st = G.st[i]; return st.civ + st.mil + st.dock + st.ref; }
function computeEco(c) {
  const e = { civ: 0, mil: 0, dock: 0, prod: {}, exp: {}, imp: {}, sold: {}, avail: {}, need: {}, ratio: {}, cg: 0, free: 0, tradeIn: 0, tradeOut: 0, states: 0, vp: 0 };
  for (const r of RES) { e.prod[r] = 0; e.imp[r] = 0; e.sold[r] = 0; e.need[r] = 0; }
  const m = c.mods, resMul = 1 + (m.resources || 0);
  for (let i = 0; i < G.st.length; i++) {
    if (stCtl(i) !== c.tag) continue;
    const st = G.st[i], own = st.owner === c.tag, core = st.cores.includes(c.tag);
    const f = (own ? (core ? 1 : 0.6) : 0.3) * (1 - st.dmg);
    e.civ += st.civ * f; e.mil += st.mil * f; e.dock += st.dock * f; e.states++;
    const rf = own ? (core ? 1 : 0.8) : 0.5;
    const r = parseResCached(M.states[i]);
    for (const k in r) e.prod[k] += r[k] * rf * resMul;
    if (st.ref && c.techs.synth) { e.prod.oil += st.ref * 3; e.prod.rubber += st.ref * 2; }
  }
  if (!c.capitulated) {
    e.civ += c.offmap.civ; e.mil += c.offmap.mil; e.dock += c.offmap.dock;
    for (const k in c.offmap.res) e.prod[k] += c.offmap.res[k] * resMul;
  }
  e.civ = Math.floor(e.civ + 0.01); e.mil = Math.floor(e.mil + 0.01); e.dock = Math.floor(e.dock + 0.01);
  const exp = lawOf(c, 'trade').exp;
  for (const r of RES) { e.prod[r] = Math.round(e.prod[r] * 10) / 10; e.exp[r] = Math.floor(e.prod[r] * exp); }
  for (const d of G.deals) {
    if (d.buyer === c.tag) { e.imp[d.res] += d.amt; e.tradeOut += d.civs; }
    if (d.seller === c.tag) { e.sold[d.res] += d.amt; e.tradeIn += d.civs; }
  }
  for (const r of RES) e.avail[r] = Math.max(0, e.prod[r] - e.sold[r] + e.imp[r]);
  for (const l of c.lines) { const R = EQUIP[l.eq].res; for (const r in R) e.need[r] += R[r] * l.f; }
  for (const r of RES) e.ratio[r] = e.need[r] > 0 ? Math.min(1, e.avail[r] / e.need[r]) : 1;
  e.cg = Math.round(e.civ * Math.max(0.05, lawOf(c, 'economy').cg + (m.cg || 0)));
  e.free = Math.max(0, e.civ - e.cg - e.tradeOut + e.tradeIn);
  c.eco = e;
  return e;
}
const RES_CACHE = new Map();
function parseResCached(s) { let r = RES_CACHE.get(s.id); if (!r) { r = parseRes(s.def[9]); RES_CACHE.set(s.id, r); } return r; }
function computeManpower(c) {
  const law = lawOf(c, 'conscription').mp * (1 + (c.mods.mp || 0));
  let pop = 0;
  for (let i = 0; i < G.st.length; i++) {
    const st = G.st[i];
    if (st.owner !== c.tag || stCtl(i) !== c.tag) continue;
    pop += M.states[i].def[4] * (st.cores.includes(c.tag) ? 1 : 0.1);
  }
  if (!c.capitulated) pop += c.offmap.pop;
  c.mpTotal = Math.round(pop * 1e6 * law);
}
const mpFree = c => Math.max(0, c.mpTotal + c.mpBonus - c.mpUsed);
const effCap = c => 0.5 + (c.mods.effCap || 0);
function stabMult(c) { return c.stab < 0.5 ? 1 - (0.5 - c.stab) * 0.6 : 1 + (c.stab - 0.5) * 0.1; }

function dailyProduction(c) {
  const e = c.eco, m = c.mods;
  // construction
  let pool = e.free;
  for (const q of c.queue.slice()) {
    if (pool <= 0) break;
    if (stCtl(q.st) !== c.tag || (q.type !== 'infra' && q.type !== 'fort' && G.st[q.st].owner !== c.tag)) { c.queue.splice(c.queue.indexOf(q), 1); continue; }
    const f = Math.min(15, pool); pool -= f; q.f = f;
    q.prog += f * 5 * (1 + (m.construction || 0) + (q.type === 'mil' ? (m.milBuild || 0) : 0));
    if (q.prog >= BUILD[q.type].cost) { finishBuilding(c, q); c.queue.splice(c.queue.indexOf(q), 1); }
  }
  for (const q of c.queue) if (pool <= 0) q.f = 0;
  // production lines
  let milPool = e.mil, dockPool = e.dock;
  const mult = (1 + (m.factory || 0)) * stabMult(c), cap = effCap(c);
  for (const l of c.lines) {
    const dock = EQUIP[l.eq].dock;
    const f = Math.min(l.f, dock ? dockPool : milPool);
    if (dock) dockPool -= f; else milPool -= f;
    l.active = f;
    if (f <= 0) continue;
    let rm = 1;
    for (const r in EQUIP[l.eq].res) rm = Math.min(rm, 0.25 + 0.75 * e.ratio[r]);
    l.rm = rm;
    l.out = f * 4.5 * l.eff * mult * rm;
    l.prog += l.out;
    const cost = EQUIP[l.eq].cost;
    if (l.prog >= cost) {
      const n = Math.floor(l.prog / cost); l.prog -= n * cost;
      if (EQUIP[l.eq].ship) addShips(c, l.eq, n); else c.stock[l.eq] += n;
      c.stats.built += n;
    }
    if (l.eff < cap) l.eff = Math.min(cap, l.eff + (Math.max(0.002, (cap - l.eff) * 0.012)) * (1 + (m.effGrowth || 0)));
  }
}
function finishBuilding(c, q) {
  const st = G.st[q.st];
  if (q.type === 'infra') st.infra = Math.min(5, st.infra + 1);
  else if (q.type === 'fort') st.fort = Math.min(5, st.fort + 1);
  else if (usedSlots(q.st) < slotsOf(q.st)) st[q.type] += 1;
  if (c.tag === G.player) log(`${BUILD[q.type].n} completed in ${M.states[q.st].name}.`, [c.tag], 'build');
}
function canBuild(c, type, i) {
  const st = G.st[i];
  if (stCtl(i) !== c.tag) return false;
  if (type === 'infra') return st.infra + c.queue.filter(q => q.st === i && q.type === 'infra').length < 5;
  if (type === 'fort') return !st.demil && st.fort + c.queue.filter(q => q.st === i && q.type === 'fort').length < 5;
  if (st.owner !== c.tag) return false;
  if (type === 'ref' && !c.techs.synth) return false;
  if (type === 'dock' && !M.states[i].coastal) return false;
  if (type === 'mil' && st.demil) return false;
  return usedSlots(i) + c.queue.filter(q => q.st === i && !['infra', 'fort'].includes(q.type)).length < slotsOf(i);
}
function queueBuild(c, type, i) {
  if (!canBuild(c, type, i)) return false;
  c.queue.push({ id: G.nextId++, type, st: i, prog: 0, f: 0 });
  return true;
}

function dailyResearch(c) {
  while (c.research.length < c.rslots) c.research.push(null);
  const y = curYear();
  for (let i = 0; i < c.rslots; i++) {
    const r = c.research[i]; if (!r) continue;
    const t = TECHS[r.id], ahead = t.year - y;
    const tm = ahead > 0 ? 1 / (1 + ahead) : Math.min(2, 1 - ahead * 0.15);
    r.prog += (1 + (c.mods.research || 0)) * (1 + (r.bonus || 0)) * tm;
    if (r.prog >= t.cost) { grantTech(c, r.id); c.research[i] = null; }
  }
}
function startResearch(c, slot, id) {
  if (!techAvailable(c, id)) return false;
  const old = c.research[slot];
  if (old && old.bonus) c.rbonus.push({ cat: TECHS[old.id].cat, pct: old.bonus, uses: 1 });
  const b = c.rbonus.findIndex(x => x.cat === TECHS[id].cat);
  let bonus = 0;
  if (b >= 0) { bonus = c.rbonus[b].pct; if (--c.rbonus[b].uses <= 0) c.rbonus.splice(b, 1); }
  c.research[slot] = { id, prog: old && old.id === id ? old.prog : 0, bonus };
  return true;
}

// ---------- directives ----------
function treeOf(tag) { return FOCUS_TREES[COUNTRIES[tag].tree] || FOCUS_TREES.GENERIC; }
function focusById(tag, id) { return treeOf(tag).find(f => f.id === id); }
function focusAvailable(c, f, forAI) {
  if (c.done[f.id] != null || (c.focus && c.focus.id === f.id)) return false;
  if (f.req && !f.req.every(r => c.done[r] != null)) return false;
  if (f.ex && f.ex.some(x => c.done[x] != null)) return false;
  if (f.cond && !f.cond(c)) return false;
  if (forAI && f.minDate && G.day < dayOf(f.minDate)) return false;
  return true;
}
function startFocus(c, id) {
  const f = focusById(c.tag, id);
  if (!f || c.focus || !focusAvailable(c, f, c.tag !== G.player)) return false;
  c.focus = { id, prog: 0, days: f.d || 70 };
  return true;
}
function dailyFocus(c) {
  if (!c.focus) return;
  if (++c.focus.prog >= c.focus.days) {
    const f = focusById(c.tag, c.focus.id);
    c.done[f.id] = G.day; c.focus = null;
    if (!f.cond || f.cond(c)) for (const e of f.eff) applyEffect(c, e);
    log(`${COUNTRIES[c.tag].n} completes “${f.n}”.`, [c.tag], c.tag === G.player ? 'focus' : COUNTRIES[c.tag].major ? 'world' : 'minor');
  }
}

// ---------- effects ----------
function applyEffects(c, effs, from) { for (const e of effs) applyEffect(c, e, from); }
function applyEffect(c, e, from, silent) {
  const sub = v => v === 'FROM' ? from : v;
  const [k, a, b, d] = e;
  switch (k) {
    case 'pp': c.pp = clamp(c.pp + a, 0, 999); break;
    case 'stab': c.stabBase = clamp(c.stabBase + a, 0, 1); break;
    case 'ws': c.wsBase = clamp(c.wsBase + a, 0, 1); break;
    case 'tension': G.tension = clamp(G.tension + a / 100, 0, 1); break;
    case 'civ': case 'mil': case 'dock': case 'refinery': addBuildings(c, k === 'refinery' ? 'ref' : k, a); break;
    case 'infra': for (let n = 0; n < a; n++) { const s = pick(ownStates(c).filter(i => G.st[i].infra < 5)); if (s != null) G.st[s].infra++; } break;
    case 'fort': {
      const list = a === 'border' ? borderStates(c) : a.map(stateByName).filter(i => i >= 0 && G.st[i].owner === c.tag);
      for (const i of list) G.st[i].fort = Math.max(G.st[i].fort, b);
      break;
    }
    case 'rslot': c.rslots += a; break;
    case 'rbonus': c.rbonus.push({ cat: a, pct: b, uses: d || 1 }); break;
    case 'idea': c.ideas = c.ideas.filter(i => i.id !== a); c.ideas.push({ id: a, n: b, mods: d, until: e[4] ? G.day + e[4] : 0 }); break;
    case 'rmidea': c.ideas = c.ideas.filter(i => i.id !== a); break;
    case 'ideaFor': if (exists(a)) { const o = G.c[a]; o.ideas = o.ideas.filter(i => i.id !== b); o.ideas.push({ id: b, n: d, mods: e[4], until: e[5] ? G.day + e[5] : 0 }); } break;
    case 'tech': grantTech(c, a); break;
    case 'eq': c.stock[a] = (c.stock[a] || 0) + b; break;
    case 'mp': c.mpBonus += a; break;
    case 'mpPct': c.mpBonus += Math.round(c.mpTotal / lawOf(c, 'conscription').mp * a); break;
    case 'offmap': for (const x in a) c.offmap[x] = (c.offmap[x] || 0) + a[x]; break;
    case 'law': c.laws[a] = b; break;
    case 'flag': c.flags[a] = 1; break;
    case 'remil': for (const st of G.st) if (st.owner === c.tag) st.demil = false; break;
    case 'wargoal': if (exists(a)) { c.wargoals[a] = 1; if (c.tag !== G.player && !c.ai.prepare) c.ai.prepare = { target: a, day: G.day + 21 }; } break;
    case 'wargoalFor': { const att = G.c[sub(a)]; att.wargoals[c.tag] = 1; if (att.tag !== G.player) att.ai.prepare = { target: c.tag, day: G.day + 10 }; break; }
    case 'event': if (exists(b)) sendEvent(a, b, c.tag); break;
    case 'faction': createFaction(a, c.tag); break;
    case 'invite': if (exists(a) && !G.c[a].faction) joinFaction(a, c.faction); break;
    case 'join': { const L = G.c[sub(a)]; if (L && L.faction) joinFaction(c.tag, L.faction, true); break; }
    case 'nap': { const o = sub(a); if (!c.naps.includes(o)) c.naps.push(o); if (!G.c[o].naps.includes(c.tag)) G.c[o].naps.push(c.tag); break; }
    case 'breaknap': c.naps = c.naps.filter(x => x !== a); if (G.c[a]) G.c[a].naps = G.c[a].naps.filter(x => x !== c.tag); break;
    case 'claim': for (const n of b) { const i = stateByName(n); if (i >= 0 && !G.st[i].claims.includes(c.tag)) G.st[i].claims.push(c.tag); } break;
    case 'annexedBy': annexCountry(c.tag, sub(a)); break;
    case 'cedeTo': { const to = sub(a); for (const n of b) { const i = M.states.findIndex((s, j) => s.name === n && G.st[j].owner === c.tag); if (i >= 0 && exists(to)) transferState(i, to); } break; }
    case 'guarantee': if (!c.guarantees.includes(a)) c.guarantees.push(a); if (!silent) log(`${COUNTRIES[c.tag].n} guarantees the independence of ${COUNTRIES[a].n}.`, [c.tag, a], 'world'); break;
    case 'declare': if (exists(a)) declareWar(c.tag, a); break;
    case 'declareFaction': { const L = G.c[a]; if (!L) break; const f = factionOf(a); for (const t of (f ? f.members : [a])) if (exists(t) && !isFriend(c.tag, t)) declareWar(c.tag, t, true); break; }
    case 'evacuate': evacuate(c); break;
    case 'lendlease': lendLease(c); break;
  }
}
function ownStates(c) { const r = []; for (let i = 0; i < G.st.length; i++) if (G.st[i].owner === c.tag && stCtl(i) === c.tag) r.push(i); return r; }
function borderStates(c) { return ownStates(c).filter(i => M.states[i].adj.some(j => G.st[j].owner !== c.tag)); }
function addBuildings(c, type, n) {
  for (let k = 0; k < n; k++) {
    const cand = ownStates(c).filter(i => usedSlots(i) < slotsOf(i) && G.st[i].cores.includes(c.tag) && !(type === 'dock' && !M.states[i].coastal) && !(type === 'mil' && G.st[i].demil));
    if (!cand.length) { if (type !== 'ref') c.offmap[type] = (c.offmap[type] || 0) + 1; continue; }
    cand.sort((a, b) => (M.states[b].def[4] - M.states[a].def[4]) + rnd(-1, 1));
    G.st[cand[0]][type]++;
  }
}
function evacuate(c) {
  const threat = new Set();
  for (const h of M.hexes) if (h.land && G.ctl[h.i] && isEnemy(c.tag, G.ctl[h.i])) threat.add(h.i);
  let moved = 0;
  for (const i of ownStates(c)) {
    const s = M.states[i];
    const near = [...threat].some(t => (M.hexes[t].x - M.hexes[s.seed].x) ** 2 + (M.hexes[t].y - M.hexes[s.seed].y) ** 2 < 16 * 16 * 3);
    if (!near) continue;
    for (const t of ['civ', 'mil']) { const n = Math.floor(G.st[i][t] / 2); G.st[i][t] -= n; c.offmap[t] += n; moved += n; }
  }
  log(`${COUNTRIES[c.tag].n} evacuates ${moved} factories beyond the Urals.`, [c.tag], 'world');
}
function lendLease(c) {
  const targets = Object.keys(G.c).filter(t => t !== c.tag && exists(t) && isFriend(c.tag, t) && atWarAny(t) && COUNTRIES[t].major && !COUNTRIES[t].offmapOnly);
  if (!targets.length) return false;
  const t = targets.sort((a, b) => G.c[a].stock.inf - G.c[b].stock.inf)[0], T = G.c[t];
  for (const e of ['inf', 'sup', 'art', 'at', 'trk', 'ftr', 'mt', 'lt']) { const n = Math.floor(c.stock[e] * 0.1); c.stock[e] -= n; T.stock[e] += n; }
  log(`${COUNTRIES[c.tag].n} ships Lend-Lease supplies to ${COUNTRIES[t].n}.`, [c.tag, t], 'world');
  return true;
}

// ---------- territory ----------
function transferState(i, to, silent) {
  const from = G.st[i].owner, s = M.states[i];
  G.st[i].owner = to;
  if (G.st[i].claims.includes(to) && !G.st[i].cores.includes(to)) G.st[i].cores.push(to);
  for (const h of s.hexes) if (!G.ctl[h] || G.ctl[h] === from || !isEnemy(to, G.ctl[h])) G.ctl[h] = to;
  // divisions of the old owner standing there go home
  for (const id in G.divs) { const d = G.divs[id]; if (d.owner === from && s.hexes.includes(d.hex) && !isFriend(to, from)) sendHome(d); }
  if (from && G.c[from] && !G.st.some(st => st.owner === from)) killCountry(from);
  if (typeof markMapDirty === 'function') markMapDirty();
}
function sendHome(d) {
  const c = G.c[d.owner], cap = M.states[c.capital];
  if (!cap || stCtl(c.capital) !== d.owner) { removeDivision(d.id, false); return; }
  d.hex = cap.seed; d.move = null; d.ent = 0;
}
function annexCountry(tag, by, silent) {
  const c = G.c[tag], b = G.c[by];
  if (!c || !b) return;
  for (const id in G.divs) { const d = G.divs[id]; if (d.owner === tag) { const s = tplStats(c, d.tpl); for (const e in s.eq) b.stock[e] += Math.floor(s.eq[e] * d.str); removeDivision(id, false); } }
  for (const e in c.stock) b.stock[e] += c.stock[e];
  for (let i = 0; i < G.st.length; i++) if (G.st[i].owner === tag) { G.st[i].owner = by; if (!G.st[i].cores.includes(by) && G.st[i].claims.includes(by)) G.st[i].cores.push(by); for (const h of M.states[i].hexes) G.ctl[h] = by; }
  killCountry(tag);
  if (!silent) log(`${COUNTRIES[tag].n} is annexed by ${COUNTRIES[by].n}.`, [tag, by], 'world');
  if (typeof markMapDirty === 'function') markMapDirty();
}
function killCountry(tag) {
  const c = G.c[tag]; if (!c || !c.alive) return;
  c.alive = false;
  for (const id in G.divs) if (G.divs[id].owner === tag) removeDivision(id, false);
  for (const id in G.wings) if (G.wings[id].owner === tag) delete G.wings[id];
  for (const id in G.fleets) if (G.fleets[id].owner === tag) delete G.fleets[id];
  for (const k of Object.keys(G.wars)) if (k.split('|').includes(tag)) delete G.wars[k];
  G.deals = G.deals.filter(d => d.buyer !== tag && d.seller !== tag);
  leaveFaction(tag);
  rebuildRel();
  if (tag === G.player && !G.over) G.over = { type: 'defeat', day: G.day };
}

// ---------- factions & war ----------
function createFaction(name, leader) {
  if (G.factions[name]) { joinFaction(leader, name); return; }
  leaveFaction(leader);
  G.factions[name] = { name, leader, members: [leader] };
  G.c[leader].faction = name;
  log(`${COUNTRIES[leader].n} founds the ${name}.`, [leader], 'world');
  rebuildRel();
}
function joinFaction(tag, name, joinWars) {
  const f = G.factions[name]; if (!f || !exists(tag) || f.members.includes(tag)) return;
  leaveFaction(tag);
  f.members.push(tag); G.c[tag].faction = name;
  log(`${COUNTRIES[tag].n} joins the ${name}.`, [tag], 'world');
  rebuildRel();
  if (joinWars && !COUNTRIES[tag].cautious) for (const e of enemiesOf(f.leader)) if (!isEnemy(tag, e) && !isFriend(tag, e)) declareWar(tag, e, true);
}
function leaveFaction(tag) {
  const c = G.c[tag]; if (!c || !c.faction) return;
  const f = G.factions[c.faction];
  c.faction = null;
  if (!f) return;
  f.members = f.members.filter(m => m !== tag);
  if (!f.members.length) delete G.factions[f.name];
  else if (f.leader === tag) f.leader = f.members.sort((a, b) => (G.c[b].eco ? G.c[b].eco.mil : 0) - (G.c[a].eco ? G.c[a].eco.mil : 0))[0];
}
function canDeclare(att, def) {
  const a = G.c[att];
  if (!exists(def) || att === def || isAtWar(att, def) || isFriend(att, def)) return false;
  if (a.naps.includes(def)) return false;
  return !!a.wargoals[def];
}
function addWar(a, b, att) {
  const k = warKey(a, b);
  if (G.wars[k] || a === b) return false;
  G.wars[k] = { a, b, att: att || a, def: att === a ? b : a, start: G.day };
  G.c[a].naps = G.c[a].naps.filter(x => x !== b); G.c[b].naps = G.c[b].naps.filter(x => x !== a);
  G.deals = G.deals.filter(d => !((d.buyer === a && d.seller === b) || (d.buyer === b && d.seller === a)));
  return true;
}
function declareWar(att, def, force) {
  if (!force && !canDeclare(att, def)) return false;
  if (!addWar(att, def, att)) return false;
  G.c[att].ai.lastWar = def;
  G.tension = clamp(G.tension + (COUNTRIES[def].major ? 0.1 : 0.05), 0, 1);
  rebuildRel();
  log(`${COUNTRIES[att].n} declares war on ${COUNTRIES[def].n}!`, [att, def], 'world');
  if (att === 'GER' && def === 'SOV' && exists('FIN') && hasFlag('FIN', 'winterwar') && !isAtWar('FIN', 'SOV')) sendEvent('ev_continuation', 'FIN', 'GER');
  if (att === 'SOV' && def === 'FIN') G.c.FIN.flags.winterwar = 1;
  // defender's side: faction and guarantors join
  const defF = factionOf(def);
  const joiners = new Set(defF ? defF.members : []);
  for (const t in G.c) if (exists(t) && G.c[t].guarantees.includes(def) && !G.c[t].naps.includes(att)) joiners.add(t);
  for (const t of joiners) if (t !== def && t !== att && exists(t) && !isFriend(t, att) && addWar(att, t, att)) log(`${COUNTRIES[t].n} joins the war against ${COUNTRIES[att].n}.`, [t, att], 'world');
  // attacker's faction: called to arms
  const attF = factionOf(att);
  if (attF) for (const m of attF.members) if (m !== att && exists(m) && !isEnemy(m, def) && !isFriend(m, def)) {
    if (m === G.player) { log(`${COUNTRIES[att].n} calls us to arms against ${COUNTRIES[def].n}. Declare war from the Diplomacy screen if you wish.`, [m], 'war'); G.c[m].wargoals[def] = 1; continue; }
    if (!COUNTRIES[m].cautious) { addWar(m, def, m); log(`${COUNTRIES[m].n} answers the call to arms.`, [m], 'world'); }
  }
  rebuildRel();
  for (const t of [att, def]) delete G.c[t].justify[t === att ? def : att];
  return true;
}
function justifyCost(c, t) { return COUNTRIES[t].major ? 75 : 40; }
function canJustify(c, t) {
  if (!exists(t) || t === c.tag || c.wargoals[t] || c.justify[t] || isAtWar(c.tag, t) || isFriend(c.tag, t) || c.naps.includes(t)) return false;
  const need = { fascist: 0, communist: 0.2, neutral: 0.4, democratic: 0.75 }[c.ideo];
  return G.tension >= need && c.pp >= justifyCost(c, t);
}
function startJustify(c, t) {
  if (!canJustify(c, t)) return false;
  c.pp -= justifyCost(c, t);
  c.justify[t] = COUNTRIES[t].major ? 60 : 40;
  return true;
}

// ---------- events ----------
function sendEvent(id, to, from) {
  if (!exists(to)) return;
  const ev = EVENTS[id];
  if (to === G.player) { G.pending.push({ id, from }); if (typeof onEvent === 'function') onEvent(); return; }
  // AI: weighted pick
  const opts = ev.o, tot = opts.reduce((a, o) => a + (o.ai || 1), 0);
  let r = Math.random() * tot, choice = opts[0];
  for (const o of opts) { r -= (o.ai || 1); if (r <= 0) { choice = o; break; } }
  if (from && !exists(from)) return;
  applyEffects(G.c[to], choice.eff, from);
  if (!ev.rand) log(`${COUNTRIES[to].n}: “${ev.t}” — ${choice.n}.`, [to, from], 'world');
}
function resolvePlayerEvent(idx, optIdx) {
  const p = G.pending[idx]; if (!p) return;
  G.pending.splice(idx, 1);
  const ev = EVENTS[p.id], o = ev.o[optIdx];
  applyEffects(G.c[G.player], o.eff, p.from);
  log(`${ev.t}: ${o.n}.`, [G.player], 'event');
  rebuildRel();
}
function dateEvents() {
  if (!G.fired.infamy && G.day >= dayOf('1941-12-07') && exists('USA') && !atWarAny('USA') && (isAtWar('GER', 'UK') || isAtWar('ITA', 'UK'))) {
    G.fired.infamy = 1; sendEvent('ev_infamy', 'USA', null);
  }
  if (Math.random() < 1 / 300 && G.c[G.player] && G.c[G.player].alive) sendEvent(pick(['ev_strike', 'ev_parade', 'ev_eureka', 'ev_harvest']), G.player, null);
}

// ---------- trade ----------
function sellerRefuses(seller, buyer) {
  if (isEnemy(seller, buyer)) return true;
  const S = G.c[seller];
  // democracies embargo anyone at war with a democracy once tension is high
  if (S.ideo === 'democratic' && G.tension > 0.6 && enemiesOf(buyer).some(e => G.c[e].ideo === 'democratic')) return true;
  return false;
}
function marketOffers(res, buyer) {
  const out = [];
  for (const t in G.c) {
    if (t === buyer || !exists(t)) continue;
    const e = G.c[t].eco; if (!e) continue;
    const left = e.exp[res] - e.sold[res];
    if (left >= 1 && !sellerRefuses(t, buyer)) out.push({ seller: t, left });
  }
  return out.sort((a, b) => b.left - a.left);
}
function addDeal(buyer, seller, res, amt) {
  const e = G.c[seller].eco, left = e.exp[res] - e.sold[res];
  amt = Math.min(amt, left);
  if (amt < 1) return false;
  const civs = Math.ceil(amt / 8);
  G.deals.push({ id: G.nextId++, buyer, seller, res, amt, civs });
  e.sold[res] += amt;
  return true;
}
function validateDeals() {
  G.deals = G.deals.filter(d => exists(d.buyer) && exists(d.seller) && !sellerRefuses(d.seller, d.buyer));
}

// ---------- capitulation ----------
function checkSurrender(c) {
  if (!atWarAny(c.tag) || COUNTRIES[c.tag].offmapOnly) { c.surrender = 0; return; }
  let tot = 0, lost = 0;
  for (let i = 0; i < G.st.length; i++) {
    const st = G.st[i]; if (st.owner !== c.tag) continue;
    const vp = (M.states[i].def[10] || 0) * (st.cores.includes(c.tag) ? 1 : 0.3) + 0.5;
    tot += vp;
    const ctl = stCtl(i);
    if (ctl !== c.tag && isEnemy(c.tag, ctl)) lost += vp;
  }
  if (stCtl(c.capital) !== c.tag && isEnemy(c.tag, stCtl(c.capital))) lost += tot * 0.15;
  c.surrender = tot ? lost / tot : 1;
  const base = c.tag === 'SOV' ? 0.9 : c.tag === 'UK' ? 0.85 : COUNTRIES[c.tag].major ? 0.75 : 0.55;
  const limit = clamp(base + (c.ws - 0.4) * 0.15, 0.4, 0.95);
  c.surrenderLimit = limit;
  if (c.surrender >= limit) capitulate(c);
}
function capitulate(c) {
  const enemies = enemiesOf(c.tag);
  if (!enemies.length) return;
  const held = {};
  for (let i = 0; i < G.st.length; i++) if (G.st[i].owner === c.tag) { const k = stCtl(i); if (isEnemy(c.tag, k)) held[k] = (held[k] || 0) + (M.states[i].def[10] || 0) + 1; }
  const main = Object.keys(held).sort((a, b) => held[b] - held[a])[0] || enemies[0];
  log(`${COUNTRIES[c.tag].n} has capitulated!`, [c.tag, main], 'world');
  c.capitulated = true;
  for (let i = 0; i < G.st.length; i++) {
    if (G.st[i].owner !== c.tag) continue;
    const k = stCtl(i);
    let to = isEnemy(c.tag, k) && exists(k) ? k : main;
    const claimer = G.st[i].claims.find(t => exists(t) && isEnemy(c.tag, t));
    if (claimer && (k === claimer || !isEnemy(c.tag, k))) to = claimer;
    transferState(i, to, true);
  }
  for (const t of enemies) G.c[t].stats.killedDivs += 0;
  killCountry(c.tag);
}

// ---------- daily loop ----------
function advanceHour() {
  hourlyTick();
  if (++G.hour >= 24) { G.hour = 0; G.day++; dailyTick(); }
}
function dailyTick() {
  rebuildRel();
  for (const t in G.c) {
    const c = G.c[t]; if (!c.alive) continue;
    computeMods(c);
    computeEco(c);
    if (G.day % 7 === 0) computeManpower(c);
    dailyProduction(c);
    dailyResearch(c);
    c.pp = clamp(c.pp + (2 + (c.mods.pp || 0)) * (0.75 + 0.5 * c.stab), 0, 999);
    dailyFocus(c);
    dailyTraining(c);
    for (const tg in c.justify) {
      if (!exists(tg)) { delete c.justify[tg]; continue; }
      if (--c.justify[tg] <= 0) { delete c.justify[tg]; c.wargoals[tg] = 1; G.tension = clamp(G.tension + (COUNTRIES[tg].major ? 0.06 : 0.03), 0, 1); log(`${COUNTRIES[t].n} has justified a war goal against ${COUNTRIES[tg].n}.`, [t, tg], 'world'); }
    }
    for (const k in c.decCd) if (c.decCd[k] <= G.day) delete c.decCd[k];
    const fuelGain = Math.max(0, c.eco.avail.oil - c.eco.need.oil) * 12 + 60;
    c.fuel = Math.min(5000 + c.eco.mil * 300, c.fuel + fuelGain - (c.fuelUse || 0));
    if (c.fuel < 0) c.fuel = 0;
  }
  validateDeals();
  dailyMilitary();
  for (const t in G.c) if (G.c[t].alive) checkSurrender(G.c[t]);
  dateEvents();
  if (!G.over && !G.endShown && G.day >= dayOf('1946-01-01')) G.over = { type: 'end', day: G.day };
  G.tension = clamp(G.tension - 0.0002, 0, 1);
  aiDaily();
}
function dailyTraining(c) {
  for (const q of c.training.slice()) {
    q.days--;
    if (q.days > 0) continue;
    c.training.splice(c.training.indexOf(q), 1);
    deployDivision(c, q.tpl);
  }
}
function trainDivision(c, tplId) {
  const s = tplStats(c, tplId);
  if (mpFree(c) < s.mp) return false;
  c.mpUsed += s.mp;
  const days = Math.round(60 * (1 + (c.mods.training || 0)));
  c.training.push({ id: G.nextId++, tpl: tplId, days, total: days });
  return true;
}
function deployDivision(c, tplId) {
  const s = tplStats(c, tplId);
  let got = 0, tot = 0;
  for (const e in s.eq) { const fe = Math.min(1, c.stock[e] / s.eq[e]), w = s.eq[e] * EQUIP[e].cost; c.stock[e] = Math.max(0, c.stock[e] - s.eq[e] * fe); got += w * fe; tot += w; }
  const f = clamp(tot ? got / tot : 0, 0.1, 1);
  let hex = -1;
  if (COUNTRIES[c.tag].offmapOnly) hex = offmapLanding(c);
  else {
    const cap = c.capital;
    if (cap >= 0 && stCtl(cap) === c.tag) hex = M.states[cap].seed;
    else { const own = ownStates(c); if (own.length) hex = M.states[own[0]].seed; }
  }
  if (hex < 0) { c.ai.reserve = (c.ai.reserve || 0) + 1; c.ai.reserveTpl = tplId; return null; }
  return createDivision(c, tplId, hex, f);
}
// off-map powers land in a friendly port of a faction ally
function offmapLanding(c) {
  if (!atWarAny(c.tag)) return -1;
  const prefs = ['UK', 'FRA', 'SOV'].filter(t => exists(t) && isFriend(c.tag, t));
  for (const t of prefs) { const cap = G.c[t].capital; if (cap >= 0 && stCtl(cap) === t) return M.states[cap].seed; }
  return -1;
}

// ---------- save / load ----------
function saveGame(slot) {
  const data = JSON.stringify(G);
  try { localStorage.setItem('ironmeridian.save.' + slot, data); localStorage.setItem('ironmeridian.meta.' + slot, JSON.stringify({ day: G.day, player: G.player })); return true; } catch (e) { return false; }
}
function loadGame(slot) {
  let raw = null;
  try { raw = localStorage.getItem('ironmeridian.save.' + slot); } catch (e) { return false; }
  if (!raw) return false;
  G = JSON.parse(raw);
  STATS_CACHE.clear();
  for (const t in G.c) if (!G.c[t].gens) makeGenerals(G.c[t]); // saves from before commanders existed
  rebuildRel();
  if (typeof markMapDirty === 'function') markMapDirty();
  return true;
}
function saveMeta(slot) { try { return JSON.parse(localStorage.getItem('ironmeridian.meta.' + slot)); } catch (e) { return null; } }
