// Land, air and naval warfare. Hourly: movement + battles. Daily: supply, reinforcement, air, navy, invasions.
let HEXDIVS = {};
let SUPF = {}; // per-country supply field, rebuilt daily, never saved

class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(v, p) { const a = this.a; a.push([p, v]); let i = a.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (a[j][0] <= a[i][0]) break; [a[i], a[j]] = [a[j], a[i]]; i = j; } }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m; } }
    return [top[1], top[0]];
  }
}
const KM = new Map();
function km(a, b) { const k = a * 4096 + b; let v = KM.get(k); if (v === undefined) { v = hexKm(a, b); KM.set(k, v); } return v; }

// ---------- divisions ----------
const divStats = d => tplStats(G.c[d.owner], d.tpl);
function createDivision(c, tpl, hex, str) {
  const id = 'd' + (G.nextId++);
  c.divCount = (c.divCount || 0) + 1;
  const t = tplById(c, tpl), s = tplStats(c, tpl);
  G.divs[id] = { id, owner: c.tag, tpl, name: `${c.divCount}. ${t ? t.n : 'Division'}`, hex, str: str == null ? 1 : str, org: s.org * 0.8, exp: 0, ent: 0, plan: 0, move: null, army: null, retreat: 0, sup: 1, inv: null };
  if (HEXDIVS[hex]) HEXDIVS[hex].push(G.divs[id]); else HEXDIVS[hex] = [G.divs[id]];
  return G.divs[id];
}
function removeDivision(id, lost) {
  const d = G.divs[id]; if (!d) return;
  const arr = HEXDIVS[d.hex]; if (arr) { const k = arr.indexOf(d); if (k >= 0) arr.splice(k, 1); }
  if (d.army && G.armies[d.army]) G.armies[d.army].divs = G.armies[d.army].divs.filter(x => x !== id);
  delete G.divs[id];
}
function destroyDivision(d, by) {
  const c = G.c[d.owner], s = divStats(d);
  c.stats.lostDivs++; c.stats.casualties += s.mp * d.str;
  if (by && G.c[by]) G.c[by].stats.killedDivs++;
  if (d.owner === G.player) log(`${d.name} has been destroyed.`, [d.owner], 'war');
  removeDivision(d.id);
}
function applyLoss(d, loss) {
  if (loss <= 0) return;
  d.str = Math.max(0, d.str - loss);
  G.c[d.owner].stats.casualties += divStats(d).mp * loss;
}
function buildHexDivs() {
  HEXDIVS = {};
  for (const id in G.divs) { const d = G.divs[id]; (HEXDIVS[d.hex] || (HEXDIVS[d.hex] = [])).push(d); }
}
function relocate(d, h) {
  const arr = HEXDIVS[d.hex]; if (arr) { const k = arr.indexOf(d); if (k >= 0) arr.splice(k, 1); }
  d.hex = h; (HEXDIVS[h] || (HEXDIVS[h] = [])).push(d);
}
const hostileIn = (tag, h) => (HEXDIVS[h] || []).some(o => isEnemy(tag, o.owner));
// Weather east of 18°E: Russian winter (Dec–Feb north of 48°) and the autumn/spring mud.
const COLD_ADAPTED = { SOV: 1, FIN: 1 };
function weather(h) {
  const H = M.hexes[h];
  if (!H.land || H.lat < 46 || H.lon < 18) return null;
  const d = dateOf(G.day), m = d.getUTCMonth(), day = d.getUTCDate();
  if ((m === 11 || m <= 1) && H.lat >= 48) return 'winter';
  if ((m === 9 && day >= 15) || m === 10 || (m === 2 && day >= 20) || m === 3) return 'mud';
  return null;
}
function nearEnemy(tag, h) { for (const n of M.hexes[h].ln) if (isEnemy(tag, G.ctl[n])) return true; return false; }

// ---------- pathfinding ----------
// troopships only sail where the enemy doesn't rule the waves
const seaSafe = (tag, z) => !atWarAny(tag) || navSupOf(tag, z) >= 0.4;
function canEnter(tag, h) { const ctl = G.ctl[h]; return ctl === tag || isFriend(tag, ctl) || isEnemy(tag, ctl); }
function findPath(tag, from, to, opts = {}) {
  if (from === to) return [];
  const H_ = M.hexes, T = H_[to];
  if (T.land && !canEnter(tag, to)) return null;
  if (!T.land && T.sea < 0) return null;
  const allowSea = opts.sea !== false;
  const g = new Map([[from, 0]]), prev = new Map(), heap = new Heap();
  const hk = h => degDist(H_[h].lon, H_[h].lat, T.lon, T.lat) * 111 * 0.55;
  heap.push(from, hk(from));
  let it = 0;
  while (heap.size && it++ < 5000) {
    const [h] = heap.pop();
    if (h === to) break;
    const H = H_[h], gh = g.get(h);
    const relax = (n, c) => { const ng = gh + c; if (ng < (g.has(n) ? g.get(n) : 1e12)) { g.set(n, ng); prev.set(n, h); heap.push(n, ng + hk(n)); } };
    if (H.land) {
      for (const n of H.ln) {
        if (!canEnter(tag, n)) continue;
        if (n !== to && opts.avoidEnemy && isEnemy(tag, G.ctl[n])) continue;
        const N = H_[n], mv = TERRAIN[N.ter].mv * (1 + 0.05 * G.st[N.st].infra);
        relax(n, km(h, n) / mv * (H.rv.includes(n) ? 1.4 : 1) + (isEnemy(tag, G.ctl[n]) ? 40 : 0));
      }
      if (allowSea && H.port && isFriend(tag, G.ctl[h])) for (const n of H.nb) if (H_[n].sea >= 0 && seaSafe(tag, H_[n].sea)) relax(n, 600);
    } else {
      for (const n of H.nb) {
        const N = H_[n];
        if (N.sea >= 0) { if (seaSafe(tag, N.sea)) relax(n, km(h, n) * 0.6); }
        else if (N.land && ((N.port && isFriend(tag, G.ctl[n])) || (n === to && opts.landing))) relax(n, 150);
      }
    }
  }
  if (!prev.has(to)) return null;
  const path = [];
  for (let h = to; h !== from; h = prev.get(h)) path.push(h);
  return path.reverse();
}
function orderMove(d, to, opts) {
  if (d.hex === to) { d.move = null; return true; }
  const path = findPath(d.owner, d.hex, to, opts);
  if (!path || !path.length) return false;
  const keep = d.move && d.move.path[0] === path[0] ? d.move.prog : 0;
  d.move = { path, prog: keep, att: false };
  return true;
}

// ---------- hourly ----------
function hourlyTick() {
  const atk = {};
  for (const id in G.divs) {
    const d = G.divs[id];
    if (d.retreat > 0) d.retreat--;
    if (d.move) stepMove(d, atk);
  }
  G.battles = {};
  for (const h in atk) resolveBattle(+h, atk[h].filter(d => G.divs[d.id]));
  for (const id in G.divs) {
    const d = G.divs[id];
    if (d.inBattle) { d.inBattle = false; d.active = true; continue; }
    const s = divStats(d), c = G.c[d.owner];
    d.org = Math.min(s.org, d.org + 0.35 * (0.3 + 0.7 * d.sup) * (d.move ? 0.5 : 1) * (1 + (c.mods.recovery || 0)));
    if (!d.move) { d.ent = Math.min(s.ent + genMod(d, 'entrench'), d.ent + 0.04); d.plan = Math.min(0.3, d.plan + 0.006); } else d.active = true;
  }
}
function stepMove(d, atk) {
  const m = d.move;
  if (!m.path.length) { d.move = null; return; }
  const next = m.path[0], N = M.hexes[next], cur = M.hexes[d.hex];
  const s = divStats(d), c = G.c[d.owner];
  m.att = false;
  if (N.land) {
    if (!canEnter(d.owner, next)) { d.move = null; return; }
    if (hostileIn(d.owner, next)) {
      if (d.retreat || d.org < s.org * 0.1 || (!cur.land && !d.inv)) { d.move = null; return; }
      m.att = true; (atk[next] || (atk[next] = [])).push(d);
    }
  } else if (N.sea < 0) { d.move = null; return; }
  let spd;
  if (!N.land || !cur.land) spd = 12;
  else {
    spd = s.spd * TERRAIN[N.ter].mv * (1 + 0.04 * G.st[N.st].infra) * (0.5 + 0.5 * d.sup);
    if (cur.rv.includes(next)) spd /= 1 + 0.5 * s.riv;
    if (s.fuel && c.fuel <= 0) spd *= 0.5;
    const w = weather(next);
    if (w === 'mud') spd *= s.mobile ? 0.45 : 0.6; else if (w === 'winter') spd *= COLD_ADAPTED[d.owner] ? 0.85 : 1 - 0.35 * genMod(d, 'winter');
    spd *= 1 + genMod(d, 'speed');
    const as = (G.airSup[N.air] || {})[d.owner];
    if (as != null && as < 0.3) spd *= 0.8;
    if (!m.att && isFriend(d.owner, G.ctl[next]) && isFriend(d.owner, G.ctl[d.hex]) && G.st[N.st].infra >= 3 && !nearEnemy(d.owner, next) && !nearEnemy(d.owner, d.hex)) spd *= 2.5;
  }
  if (d.retreat) spd *= 1.2;
  m.prog += spd / km(d.hex, next);
  if (m.att) m.prog = Math.min(m.prog, 0.9);
  if (m.prog >= 1) arrive(d, next);
}
function arrive(d, h) {
  relocate(d, h);
  d.move.path.shift(); d.move.prog = 0; d.ent = 0;
  const H = M.hexes[h];
  if (H.land) {
    d.inv = null;
    const ctl = G.ctl[h];
    if (ctl !== d.owner && isEnemy(d.owner, ctl)) captureHex(h, d.owner);
    for (const o of (HEXDIVS[h] || []).slice()) if (isEnemy(d.owner, o.owner)) destroyDivision(o, d.owner);
  }
  if (!d.move.path.length) d.move = null;
}
function captureHex(h, by) {
  const owner = G.st[M.hexes[h].st].owner;
  G.ctl[h] = owner !== by && isFriend(by, owner) ? owner : by;
  if (typeof markMapDirty === 'function') markMapDirty();
}
const hitsOf = (a, d) => Math.min(a, d) * 0.1 + Math.max(0, a - d) * 0.4;
function airBonus(tag, region) {
  const s = (G.airSup[region] || {})[tag];
  return s == null ? 0 : (s - 0.5) * 0.3 * (1 + (G.c[tag].mods.airBonus || 0));
}
function frontline(units, width) {
  const sorted = units.slice().sort((a, b) => b.org * b.str - a.org * a.str);
  const out = []; let w = 0;
  for (const u of sorted) { const uw = divStats(u).w; if (out.length && w + uw > width * 1.2) continue; out.push(u); w += uw; }
  return out;
}
function resolveBattle(h, attackers) {
  if (!attackers.length) return;
  const H = M.hexes[h];
  const defs = (HEXDIVS[h] || []).filter(o => attackers.some(a => isEnemy(a.owner, o.owner)) && !o.retreat);
  const retreating = (HEXDIVS[h] || []).filter(o => o.retreat && attackers.some(a => isEnemy(a.owner, o.owner)));
  if (!defs.length) { for (const r of retreating) retreatDivision(r, attackers); return; }
  const T = TERRAIN[H.ter], fort = G.st[H.st].fort, region = H.air, wx = weather(h);
  const stackPen = 1 - Math.min(0.4, 0.04 * Math.max(0, defs.length - 10)); // overstacked provinces defend badly
  const dirs = new Set(attackers.map(a => a.hex)).size;
  const width = T.w + T.wx * (dirs - 1);
  const aF = frontline(attackers, width), dF = frontline(defs, width);
  const dmg = new Map();
  const hit = (u, hits, armored) => {
    let x = dmg.get(u); if (!x) dmg.set(u, x = { org: 0, hp: 0 });
    const k = armored ? 0.5 : 1;
    x.org += hits * 0.06 * k * rnd(0.8, 1.2); x.hp += hits * 0.03 * k * rnd(0.8, 1.2);
  };
  for (const a of aF) {
    const sa = divStats(a), ca = G.c[a.owner], d = pick(dF), sd = divStats(d), cd = G.c[d.owner];
    const from = M.hexes[a.hex];
    let mult = T.atk * (sa.hard > 0.5 ? T.arm : 1) * (1 + (sa.terr[H.ter] || 0));
    if (from.rv.includes(h)) mult *= 1 - 0.35 * sa.riv * genMod(a, 'river');
    if (!from.land) mult *= 0.35 + (ca.mods.invPen || 0);
    mult *= (1 - 0.06 * fort) * (0.6 + 0.4 * a.sup) * (1 + airBonus(a.owner, region)) * (1 + a.plan) * (1 + 0.2 * a.exp) * (1 + (ca.mods.attack || 0));
    if (sa.fuel && ca.fuel <= 0) mult *= 0.5;
    if (wx === 'winter') mult *= COLD_ADAPTED[a.owner] ? 0.95 : 1 - 0.25 * genMod(a, 'winter');
    else if (wx === 'mud') mult *= sa.mobile ? 0.7 : 0.85;
    mult *= 1 + genMod(a, 'attack');
    const atk = (sa.sa * (1 - sd.hard) + sa.ha * sd.hard) * a.str * mult;
    const def = sd.def * d.str * (1 + 0.04 * d.ent) * (1 + 0.1 * fort) * (1 + (cd.mods.defense || 0) + genMod(d, 'defense')) * (0.7 + 0.3 * d.sup) * stackPen;
    hit(d, hitsOf(atk, def), sd.arm > sa.ap);
    a.plan = Math.max(0, a.plan - 0.01);
  }
  for (const d of dF) {
    const sd = divStats(d), cd = G.c[d.owner], a = pick(aF), sa = divStats(a), ca = G.c[a.owner];
    const atk = (sd.sa * (1 - sa.hard) + sd.ha * sa.hard) * d.str * (0.4 + 0.6 * d.sup) * (1 + airBonus(d.owner, region)) * (1 + 0.2 * d.exp) * (1 + (cd.mods.attack || 0) * 0.5 + genMod(d, 'attack') * 0.5);
    const bt = sa.bt * a.str * (1 + (ca.mods.breakthrough || 0) + genMod(a, 'breakthrough')) * (0.4 + 0.6 * a.sup) * (1 + a.plan);
    hit(a, hitsOf(atk, bt), sa.arm > sd.ap);
  }
  const cas = G.airCas[region] || {};
  for (const t in cas) {
    const targets = attackers.some(a => isFriend(t, a.owner)) ? dF : defs.some(d => isFriend(t, d.owner)) ? aF : null;
    if (!targets) continue;
    const hits = cas[t] / 24 * 0.1;
    for (const u of targets) hit(u, hits / targets.length, false);
  }
  for (const [u, x] of dmg) {
    u.org = Math.max(0, u.org - x.org);
    applyLoss(u, Math.min(u.str, x.hp / divStats(u).hp));
  }
  for (const u of attackers) { u.inBattle = true; u.exp = Math.min(1, u.exp + 0.0008); genXP(u, 0.05); }
  for (const u of defs) { u.inBattle = true; u.exp = Math.min(1, u.exp + 0.0008); genXP(u, 0.04); }
  const sum = (arr, f) => arr.reduce((s, u) => s + f(u), 0);
  G.battles[h] = { h, att: attackers.map(a => a.id), def: defs.map(d => d.id), attTag: attackers[0].owner, defTag: defs[0].owner, width,
    aOrg: sum(aF, u => u.org) / Math.max(1, sum(aF, u => divStats(u).org)), dOrg: sum(dF, u => u.org) / Math.max(1, sum(dF, u => divStats(u).org)) };
  for (const d of defs) { if (!G.divs[d.id]) continue; if (d.str < 0.08) destroyDivision(d, attackers[0].owner); else if (d.org < 0.5) retreatDivision(d, attackers); }
  for (const a of attackers) { if (!G.divs[a.id]) continue; const s = divStats(a); if (a.str < 0.06) destroyDivision(a, defs[0].owner); else if (a.org < Math.max(1, s.org * 0.05) && a.move) a.move = null; }
}
function retreatDivision(d, attackers) {
  const src = new Set(attackers.map(a => a.hex));
  const opts = M.hexes[d.hex].ln.filter(n => isFriend(d.owner, G.ctl[n]) && !hostileIn(d.owner, n) && !src.has(n));
  if (!opts.length) { if (d.owner === G.player) log(`${d.name} was encircled and destroyed.`, [d.owner], 'war'); destroyDivision(d, attackers[0].owner); return; }
  const cx = attackers.reduce((s, a) => s + M.hexes[a.hex].x, 0) / attackers.length, cy = attackers.reduce((s, a) => s + M.hexes[a.hex].y, 0) / attackers.length;
  opts.sort((a, b) => ((M.hexes[b].x - cx) ** 2 + (M.hexes[b].y - cy) ** 2) - ((M.hexes[a].x - cx) ** 2 + (M.hexes[a].y - cy) ** 2));
  relocate(d, opts[0]);
  d.move = null; d.ent = 0; d.retreat = 24; d.org = Math.max(d.org, 0.5);
}

// ---------- daily ----------
function dailyMilitary() {
  buildHexDivs();
  computeNaval();
  airDaily();
  computeSupply();
  for (const t in G.c) G.c[t].fuelUse = 0;
  for (const id in G.divs) {
    const d = G.divs[id], c = G.c[d.owner], s = divStats(d);
    if (s.fuel) c.fuelUse += s.fuel * (d.active ? 1 : 0.1);
    d.active = false;
    if (d.sup < 0.25 && M.hexes[d.hex].land) applyLoss(d, 0.01 * (0.25 - d.sup) / 0.25);
    if (!COLD_ADAPTED[d.owner] && weather(d.hex) === 'winter') applyLoss(d, d.sup < 0.6 ? 0.004 : 0.0015);
    if (!M.hexes[d.hex].land) {
      const z = M.hexes[d.hex].sea;
      if (navSupOf(d.owner, z) < 0.3) applyLoss(d, 0.04);
      if (!d.move && !(d.inv && G.invasions[d.inv])) { d.inv = null; returnToPort(d); }
    }
    if (d.str < 0.02) { destroyDivision(d, null); continue; }
    reinforce(d, c, s);
  }
  for (const st of G.st) if (st.dmg > 0) st.dmg = Math.max(0, st.dmg - 0.01);
  invasionsDaily();
}
function reinforce(d, c, s) {
  if (d.str >= 0.999 || !M.hexes[d.hex].land) return;
  const need = Math.min(1 - d.str, 0.05 * (1 + (c.mods.reinforce || 0)) * (0.2 + 0.8 * d.sup));
  // each equipment type refills on its own; strength rises by the value-weighted share delivered
  let got = 0, tot = 0;
  const fm = Math.min(1, mpFree(c) / Math.max(1, s.mp * need));
  for (const e in s.eq) {
    const req = s.eq[e] * need, fe = Math.min(1, c.stock[e] / req, fm), w = s.eq[e] * EQUIP[e].cost;
    c.stock[e] = Math.max(0, c.stock[e] - req * fe);
    got += w * fe; tot += w;
  }
  const f = tot ? got / tot : 0;
  if (f <= 0) return;
  c.mpUsed += s.mp * need * f;
  d.str = Math.min(1, d.str + need * f);
}
function returnToPort(d) {
  const c = G.c[d.owner];
  let best = -1, bd = 1e9;
  for (const s of M.states) if (s.port >= 0 && isFriend(d.owner, G.ctl[s.port])) { const k = km(d.hex, s.port); if (k < bd) { bd = k; best = s.port; } }
  if (best < 0 || !orderMove(d, best)) destroyDivision(d, null);
}

// ---------- supply ----------
function navSupOf(tag, z) {
  const P = (G.navP || {})[z]; if (!P) return 0.5;
  let mine = 0, foe = 0;
  for (const t in P) { if (isFriend(tag, t)) mine += P[t]; else if (isEnemy(tag, t)) foe += P[t]; }
  if (!foe) return mine ? 1 : 0.5;
  return mine / (mine + foe);
}
const seaBlocked = (tag, z) => navSupOf(tag, z) < 0.25;
function supplyField(tag) {
  const H_ = M.hexes, N = H_.length, cost = new Float64Array(N).fill(1e9), sea = new Uint8Array(N), heap = new Heap();
  for (const t of REL.friends[tag]) {
    const fc = G.c[t]; if (!fc || !fc.alive || fc.capital < 0 || !M.states[fc.capital]) continue;
    const s = M.states[fc.capital].seed;
    if (isFriend(tag, G.ctl[s])) { cost[s] = 0; heap.push(s, 0); }
  }
  const blocked = {};
  while (heap.size) {
    const [h, cst] = heap.pop(); if (cst > cost[h]) continue;
    const H = H_[h];
    const relax = (n, c, s) => { const tc = cst + c; if (tc < cost[n]) { cost[n] = tc; sea[n] = s; heap.push(n, tc); } };
    if (H.land) {
      for (const n of H.ln) {
        if (!isFriend(tag, G.ctl[n])) continue;
        const Nn = H_[n], inf = G.st[Nn.st].infra;
        relax(n, (inf >= 3 ? 1 : inf === 2 ? 1.4 : 2) + (Nn.ter === 'desert' ? 0.8 : Nn.ter === 'mountain' ? 0.6 : 0), sea[h]);
      }
      if (H.port && isFriend(tag, G.ctl[h])) for (const n of H.nb) { const z = H_[n].sea; if (z >= 0 && !(blocked[z] ??= seaBlocked(tag, z))) relax(n, 2, 1); }
    } else {
      for (const n of H.nb) {
        const Nn = H_[n];
        if (Nn.sea >= 0) { if (!(blocked[Nn.sea] ??= seaBlocked(tag, Nn.sea))) relax(n, 0.15, 1); }
        else if (Nn.land && Nn.port && isFriend(tag, G.ctl[n])) relax(n, 2, 1);
      }
    }
  }
  return { cost, sea };
}
function computeSupply() {
  const by = {};
  for (const id in G.divs) { const d = G.divs[id]; (by[d.owner] || (by[d.owner] = [])).push(d); }
  for (const tag in by) {
    const f = supplyField(tag), demand = {}, c = G.c[tag];
    for (const d of by[tag]) { const H = M.hexes[d.hex]; if (H.land) demand[H.st] = (demand[H.st] || 0) + divStats(d).sup * (1 + genMod(d, 'supply')); }
    let over = 0;
    for (const d of by[tag]) {
      const H = M.hexes[d.hex];
      if (!H.land) { d.sup = Math.max(0.3, d.sup - 0.02); continue; }
      const cst = f.cost[d.hex], v = cst < 1e9 ? clamp(1.1 - cst * 0.02, 0.25, 1) : 0.08;
      const st = G.st[H.st], cap = 4 + st.infra * 3 + ((M.states[H.st].def[10] || 0) >= 10 ? 3 : 0);
      d.sup = clamp(v * Math.min(1, cap / Math.max(0.01, demand[H.st])), 0, 1);
      if (f.sea[d.hex]) over += divStats(d).sup;
    }
    const need = over * 10, conv = c.stock.cnv || 0;
    if (need > conv) { const r = conv / need; for (const d of by[tag]) if (f.sea[d.hex]) d.sup *= 0.4 + 0.6 * r; }
    c.convNeed = Math.round(need);
    SUPF[tag] = f; // used by the supply map mode
  }
}

// ---------- air ----------
const AIR_BASE = { ftr: 20, cas: 12, tac: 10 };
function createWing(c, type, n, region) {
  const id = 'w' + (G.nextId++);
  G.wings[id] = { id, owner: c.tag, type, n, max: 100, region, mission: type === 'ftr' ? 'sup' : type === 'cas' ? 'cas' : 'cas' };
  return G.wings[id];
}
function wingPow(w) { const c = G.c[w.owner], lv = Math.max(1, c.eqlv[w.type] || 1); return AIR_BASE[w.type] * (1 + 0.3 * (lv - 1)) * (1 + (w.type === 'ftr' ? (c.mods.airAtk || 0) : (c.mods.cas || 0))); }
function airDaily() {
  G.airSup = {}; G.airCas = {};
  const by = {};
  for (const id in G.wings) {
    const w = G.wings[id], c = G.c[w.owner];
    const add = Math.min(c.stock[w.type] || 0, w.max - w.n, 15);
    if (add > 0) { w.n += add; c.stock[w.type] -= add; }
    if (w.mission === 'idle' || w.n < 1) continue;
    (by[w.region] || (by[w.region] = [])).push(w);
    c.fuelUse = (c.fuelUse || 0) + w.n * 0.03;
  }
  for (const r in by) {
    const wings = by[r], F = {};
    for (const w of wings) if (w.type === 'ftr' && w.mission === 'sup') F[w.owner] = (F[w.owner] || 0) + w.n * wingPow(w);
    const sup = {}, cas = {};
    const foeOf = t => { let s = 0; for (const o in F) if (isEnemy(t, o)) s += F[o]; return s; };
    const mineOf = t => { let s = 0; for (const o in F) if (isFriend(t, o)) s += F[o]; return s; };
    for (const w of wings) {
      if (sup[w.owner] != null) continue;
      const mine = mineOf(w.owner), foe = foeOf(w.owner);
      sup[w.owner] = foe ? mine / (mine + foe) : mine ? 1 : 0.5;
    }
    for (const w of wings) {
      const c = G.c[w.owner], foe = foeOf(w.owner), def = 1 + (c.mods.airDef || 0);
      if (foe > 0) {
        let lost;
        if (w.type === 'ftr' && w.mission === 'sup') lost = foe * 0.0015 * (w.n * wingPow(w) / Math.max(1, mineOf(w.owner))) / def;
        else lost = foe * 0.002 * (1 - sup[w.owner]) * w.n / 100 / def;
        lost = Math.min(w.n, Math.round(lost * rnd(0.6, 1.4)));
        w.n -= lost;
      }
      if (w.mission === 'cas' && w.type !== 'ftr') cas[w.owner] = (cas[w.owner] || 0) + w.n * wingPow(w) * (0.3 + 0.7 * sup[w.owner]);
      if (w.mission === 'bomb' && w.type === 'tac') {
        for (const si of M.regions[r].states) if (isEnemy(w.owner, stCtl(si))) G.st[si].dmg = Math.min(0.5, G.st[si].dmg + w.n * 0.00006 * (0.3 + 0.7 * sup[w.owner]));
      }
    }
    G.airSup[r] = sup; G.airCas[r] = cas;
  }
}

// ---------- navy ----------
function createFleet(c, ships, zone, name) {
  const id = 'f' + (G.nextId++);
  c.fleetCount = (c.fleetCount || 0) + 1;
  G.fleets[id] = { id, owner: c.tag, n: name || `${['Home', 'Second', 'Third', 'Fourth', 'Fifth'][c.fleetCount - 1] || c.fleetCount + 'th'} Fleet`, ships: Object.assign({ dd: 0, cl: 0, bb: 0, ss: 0 }, ships), zone, mission: 'patrol' };
  return G.fleets[id];
}
function addShips(c, type, n) {
  let f = Object.values(G.fleets).find(x => x.owner === c.tag);
  if (!f) f = createFleet(c, {}, nearestZone(c));
  f.ships[type] += n;
}
function fleetPow(f) { const c = G.c[f.owner]; let p = 0; for (const s in SHIP_POW) p += f.ships[s] * SHIP_POW[s] * (1 + 0.25 * ((c.eqlv[s] || 1) - 1)); return p * (1 + (c.mods.navy || 0)); }
function computeNaval() {
  G.navP = {};
  const byZone = {};
  for (const id in G.fleets) {
    const f = G.fleets[id];
    if (!exists(f.owner)) { delete G.fleets[id]; continue; }
    (byZone[f.zone] || (byZone[f.zone] = [])).push(f);
    if (f.mission === 'patrol') { const P = G.navP[f.zone] || (G.navP[f.zone] = {}); P[f.owner] = (P[f.owner] || 0) + fleetPow(f); }
  }
  for (const z in byZone) {
    const fleets = byZone[z];
    for (const f of fleets) {
      if (f.mission === 'patrol') {
        let foe = 0, mine = 0;
        for (const o of fleets) if (o.mission === 'patrol') { if (isEnemy(f.owner, o.owner)) foe += fleetPow(o); else if (isFriend(f.owner, o.owner)) mine += fleetPow(o); }
        if (foe > 0) sinkShips(f, foe * 0.015 * rnd(0.5, 1.5) * fleetPow(f) / Math.max(1, mine));
      }
      if (f.mission === 'raid' && f.ships.ss > 0) {
        for (const p of M.seas[z].ports) {
          const E = G.ctl[p]; if (!E || !isEnemy(f.owner, E)) continue;
          const esc = fleets.filter(o => o.owner === E && o.mission === 'patrol').reduce((s, o) => s + o.ships.dd, 0);
          const ec = G.c[E];
          const sunk = Math.min(ec.stock.cnv, Math.round(f.ships.ss * 0.05 * (1 - esc / (esc + f.ships.ss)) * rnd(0.5, 1.5)));
          ec.stock.cnv -= sunk;
          f.ships.ss = Math.max(0, f.ships.ss - Math.round(esc * 0.003 * rnd(0, 2)));
          break;
        }
      }
    }
  }
}
function sinkShips(f, power) {
  for (const s of ['dd', 'cl', 'bb']) {
    while (power >= SHIP_POW[s] * 0.6 && f.ships[s] > 0) { if (Math.random() < 0.8) { f.ships[s]--; } power -= SHIP_POW[s]; }
  }
}

// ---------- invasions ----------
function invasionLimit(c) { return 4 + (c.mods.invasion || 0); }
function seaNeighbour(h) { return M.hexes[h].nb.find(n => M.hexes[n].sea >= 0); }
function zonesConnected(a, b) {
  const seen = new Set([a]), q = [a];
  for (let i = 0; i < q.length; i++) { if (q[i] === b) return true; for (const n of M.seas[q[i]].adj) if (!seen.has(n)) { seen.add(n); q.push(n); } }
  return false;
}
function invasionCheck(c, divIds, target) {
  const T = M.hexes[target];
  if (!T || !T.land || !T.coast) return 'Pick a coastal province as the landing site.';
  if (!isEnemy(c.tag, G.ctl[target])) return 'The landing site must belong to an enemy.';
  if (!divIds.length) return 'Select divisions standing in a coastal province first.';
  if (divIds.length > invasionLimit(c)) return `Landing craft can carry at most ${invasionLimit(c)} divisions.`;
  const tz = M.hexes[seaNeighbour(target)].sea;
  for (const id of divIds) {
    const d = G.divs[id], H = M.hexes[d.hex];
    if (!H.land || !H.coast || !isFriend(c.tag, G.ctl[d.hex])) return `${d.name} must stand in a friendly coastal province.`;
    if (!zonesConnected(M.hexes[seaNeighbour(d.hex)].sea, tz)) return 'No sea route from the embarkation point to the landing site.';
  }
  return null;
}
function planInvasion(c, divIds, target) {
  const err = invasionCheck(c, divIds, target);
  if (err) return err;
  const id = 'i' + (G.nextId++);
  G.invasions[id] = { id, owner: c.tag, divs: divIds.slice(), target, prep: 10, eta: 0, phase: 'prep', zone: M.hexes[seaNeighbour(target)].sea };
  for (const d of divIds) { G.divs[d].inv = id; G.divs[d].move = null; }
  if (c.tag === G.player) log(`Naval invasion of ${M.states[M.hexes[target].st].name} is being prepared (10 days).`, [c.tag], 'war');
  return null;
}
function invasionsDaily() {
  for (const id in G.invasions) {
    const v = G.invasions[id];
    v.divs = v.divs.filter(d => G.divs[d]);
    if (!v.divs.length || !exists(v.owner)) { delete G.invasions[id]; continue; }
    if (v.phase === 'prep') {
      if (--v.prep > 0) continue;
      const sup = navSupOf(v.owner, v.zone);
      if (sup < 0.45) {
        v.wait = (v.wait || 0) + 1; v.prep = 1;
        if (v.wait === 1 && v.owner === G.player) log(`Invasion waiting: naval superiority in ${M.seas[v.zone].name} is only ${Math.round(sup * 100)}% (need 45%).`, [v.owner], 'war');
        if (v.wait > 60) cancelInvasion(id);
        continue;
      }
      v.phase = 'sail'; v.eta = 2;
      continue;
    }
    if (--v.eta > 0) continue;
    const seaHex = seaNeighbour(v.target);
    for (const did of v.divs) { const d = G.divs[did]; relocate(d, seaHex); d.move = { path: [v.target], prog: 0.5, att: false }; }
    log(`${COUNTRIES[v.owner].n} lands troops at ${M.states[M.hexes[v.target].st].name}!`, [v.owner, G.ctl[v.target]], 'world');
    delete G.invasions[id];
  }
}
function cancelInvasion(id) { const v = G.invasions[id]; if (!v) return; for (const d of v.divs) if (G.divs[d]) G.divs[d].inv = null; delete G.invasions[id]; }
