// AI for every non-player nation, plus the front-line logic shared with player armies.
const tagHash = t => [...t].reduce((a, ch) => a + ch.charCodeAt(0), 0);
const DOCTRINE = { GER: 'd_man1', SOV: 'd_mass1', ITA: 'd_mass1', UK: 'd_fire1', FRA: 'd_fire1', USA: 'd_fire1', FIN: 'd_mass1', POL: 'd_mass1' };
const AIRDOC = { GER: 'a_cas1', SOV: 'a_cas1', ITA: 'a_sup1' };

function aiDaily() {
  for (const t in G.c) {
    const c = G.c[t];
    if (!c.alive) continue;
    if (t === G.player) continue;
    const h = (G.day + tagHash(t)) % 7;
    if (!c.focus) aiFocus(c);
    if (c.research.some(r => !r) || c.research.length < c.rslots) aiResearch(c);
    if (h === 0) aiEconomy(c);
    if (h === 3) aiRecruit(c);
    if (h % 3 === 1) aiDiplomacy(c);
    if (h === 5 || (h === 2 && atWarAny(t))) { aiAir(c); aiNavy(c); }
    if (atWarAny(t) || c.ai.prepare || G.day % 7 === tagHash(t) % 7) aiMilitary(c);
    if (c.ai.reserve > 0 && COUNTRIES[t].offmapOnly) {
      const hex = offmapLanding(c);
      if (hex >= 0) { createDivision(c, c.ai.reserveTpl || c.templates[0].id, hex, 1); c.ai.reserve--; }
    }
    if (COUNTRIES[t].offmapOnly && atWarAny(t) && G.day % 3 === 0) {
      const tpl = aiTemplate(c, 'inf'); if (trainDivision(c, tpl)) {}
    }
  }
  runPlayerArmies();
}

function aiFocus(c) {
  const tree = treeOf(c.tag);
  const avail = tree.filter(f => focusAvailable(c, f, true));
  if (!avail.length) return;
  const scripted = avail.find(f => f.minDate);
  startFocus(c, (scripted || avail[0]).id);
}

function aiResearch(c) {
  while (c.research.length < c.rslots) c.research.push(null);
  const major = COUNTRIES[c.tag].major, y = curYear();
  const navalPower = ['UK', 'USA', 'ITA', 'FRA', 'GER', 'SOV'].includes(c.tag);
  const prio = { ind: 10, inf: 8, art: 7, land: 7, air: 6, arm: major ? 6 : 2, elec: 5, aird: 3, nav: navalPower ? 4 : 0.5 };
  for (let i = 0; i < c.rslots; i++) {
    if (c.research[i]) continue;
    let best = null, bs = -1e9;
    for (const id in TECHS) {
      if (!techAvailable(c, id)) continue;
      const t = TECHS[id];
      if (t.cat === 'land' && !t.req.length && id !== (DOCTRINE[c.tag] || 'd_fire1')) continue;
      if (t.cat === 'aird' && !t.req.length && id !== (AIRDOC[c.tag] || 'a_sup1')) continue;
      const ahead = t.year - y;
      let s = prio[t.cat] - Math.max(0, ahead) * 6 + Math.min(0, ahead) * -0.5 - t.cost / 100 + rnd(0, 1.5);
      if (c.rbonus.some(b => b.cat === t.cat)) s += 3;
      if (s > bs) { bs = s; best = id; }
    }
    if (best) startResearch(c, i, best); else break;
  }
}

// ---------- economy ----------
function bestTank(c) { return c.techs.ht1 && COUNTRIES[c.tag].major && c.tag !== 'ITA' ? (c.techs.mt1 ? 'mt' : 'ht') : c.techs.mt1 ? 'mt' : c.techs.lt1 ? 'lt' : null; }
function desiredMix(c) {
  const major = COUNTRIES[c.tag].major, w = {};
  w.inf = 0.34; w.art = c.techs.art1 ? 0.15 : 0; w.sup = c.techs.sup1 ? 0.05 : 0;
  w.at = c.techs.at1 ? 0.04 : 0; w.trk = c.techs.mot1 && major ? 0.06 : 0;
  const tk = bestTank(c); if (tk && major) w[tk] = 0.12;
  w.ftr = 0.14; if (c.techs.cas1) w.cas = 0.05; if (c.techs.tac1) w.tac = major ? 0.04 : 0;
  // steer by stockpile: plenty of rifles -> fewer rifle factories; shortages at the front -> more
  const s = c.stock, need = G && G.divs ? reinforceNeed(c) : {};
  for (const e in need) if (w[e] && s[e] < need[e]) w[e] *= 1.6;
  if (s.inf > 30000) w.inf *= 0.4; else if (s.inf > 12000) w.inf *= 0.7; else if (s.inf < 2000) w.inf *= 1.4;
  if (s.art > 1500) w.art *= 0.5;
  if (s.ftr > 600) w.ftr *= 0.5;
  return w;
}
function setLines(c, mix, pool, dock, initial) {
  const tot = Object.values(mix).reduce((a, b) => a + b, 0) || 1;
  const want = {};
  let left = pool;
  for (const e in mix) { want[e] = Math.floor(pool * mix[e] / tot); left -= want[e]; }
  for (const e of Object.keys(mix).sort((a, b) => mix[b] - mix[a])) { if (left <= 0) break; if (mix[e] > 0) { want[e]++; left--; } }
  // retool obsolete tank lines
  const tk = bestTank(c);
  for (const l of c.lines) if (!EQUIP[l.eq].dock === !dock && ['lt', 'mt', 'ht'].includes(l.eq) && tk && l.eq !== tk && !want[l.eq]) { l.eq = tk; l.eff *= 0.6; }
  for (const e in want) {
    let n = want[e];
    const lines = c.lines.filter(l => l.eq === e);
    for (const l of lines) { l.f = Math.min(15, n); n -= l.f; }
    while (n > 0) { const f = Math.min(15, n); c.lines.push({ id: G.nextId++, eq: e, f, eff: initial ? 0.5 : 0.1, prog: 0 }); n -= f; }
  }
  for (const l of c.lines) if (!EQUIP[l.eq].dock === !dock && !(l.eq in want)) l.f = 0;
  c.lines = c.lines.filter(l => l.f > 0 || l.eff > 0.3);
}
function defaultLines(c) { aiProduction(c, true); }
function aiProduction(c, initial) {
  const e = c.eco || computeEco(c);
  setLines(c, desiredMix(c), e.mil, false, initial);
  if (e.dock > 0) {
    const major = COUNTRIES[c.tag].major;
    const mix = { cnv: 0.3, ss: c.techs.ss1 ? 0.3 : 0, dd: 0.3 };
    if (c.techs.cl1) mix.cl = 0.15;
    if (major && e.dock >= 10 && c.techs.bb1) mix.bb = 0.2;
    setLines(c, mix, e.dock, true, initial);
  }
}
function aiEconomy(c, initial) {
  computeEco(c);
  aiProduction(c, initial);
  if (initial) return;
  const war = atWarAny(c.tag), y = curYear(), major = COUNTRIES[c.tag].major;
  // construction
  if (c.queue.length < 3 && !COUNTRIES[c.tag].offmapOnly) {
    let type = (!war && y < (major ? 1938.6 : 1939.2)) ? 'civ' : 'mil';
    if (c.techs.synth && c.eco.avail.oil < c.eco.need.oil + 4 && Math.random() < 0.3) type = 'ref';
    if (Math.random() < 0.12 && c.eco.dock < 30 && (major || c.eco.dock > 0)) type = 'dock';
    const threat = !war && G.tension > 0.3 && !major && neighbours(c.tag).some(t => COUNTRIES[t].major && G.c[t].ideo !== c.ideo);
    const border = threat ? borderStates(c).filter(i => G.st[i].fort < 3 && canBuild(c, 'fort', i)) : [];
    if (border.length && Math.random() < 0.5) queueBuild(c, 'fort', pick(border));
    else {
      let cand = ownStates(c).filter(i => canBuild(c, type, i));
      if (!cand.length && type !== 'civ') cand = ownStates(c).filter(i => canBuild(c, type = 'civ', i));
      if (cand.length) { cand.sort((a, b) => G.st[b].infra - G.st[a].infra + rnd(-1.5, 1.5)); queueBuild(c, type, cand[0]); }
      else { const inf = ownStates(c).filter(i => G.st[i].infra < 4 && canBuild(c, 'infra', i)); if (inf.length) queueBuild(c, 'infra', pick(inf)); }
    }
  }
  // trade: buy deficits, drop surplus deals
  const e = c.eco;
  for (const r of RES) {
    const deficit = e.need[r] - e.avail[r];
    if (deficit > 0.5) {
      let left = Math.ceil(deficit);
      for (const o of marketOffers(r, c.tag)) {
        if (left <= 0 || e.tradeOut + Math.ceil(left / 8) > e.civ * 0.4) break;
        const amt = Math.min(left, o.left);
        if (addDeal(c.tag, o.seller, r, amt)) { left -= amt; e.tradeOut += Math.ceil(amt / 8); }
      }
    } else if (deficit < -10) {
      const d = G.deals.find(x => x.buyer === c.tag && x.res === r);
      if (d) G.deals.splice(G.deals.indexOf(d), 1);
    }
  }
  // laws
  const econ = LAWS.economy, cur = econ.findIndex(l => l.id === c.laws.economy);
  const wantEcon = war ? (major && c.ws > 0.6 ? 4 : 3) : G.tension > 0.5 ? 2 : G.tension > 0.25 ? 1 : 0;
  if (cur < wantEcon && c.pp >= 150 && lawAllowed(c, 'economy', econ[cur + 1])) { c.laws.economy = econ[cur + 1].id; c.pp -= 150; }
  const cons = LAWS.conscription, cc = cons.findIndex(l => l.id === c.laws.conscription);
  const s = tplStats(c, c.templates[0].id);
  if (mpFree(c) < s.mp * (war ? 8 : 3) && cc < cons.length - 1 && c.pp >= 150 && lawAllowed(c, 'conscription', cons[cc + 1]) && (war || G.tension > 0.35)) { c.laws.conscription = cons[cc + 1].id; c.pp -= 150; computeManpower(c); }
  // advisors
  if (c.pp >= 160) {
    const order = war ? ['army', 'industry', 'theorist', 'political'] : ['industry', 'political', 'theorist', 'army'];
    for (const slot of order) if (!c.advisors[slot]) {
      const choice = { industry: war ? 'armaments' : 'builder', political: 'organizer', theorist: 'scientist', army: COUNTRIES[c.tag].aggr < 1.6 ? 'offensive' : 'defensive' }[slot];
      c.advisors[slot] = choice; c.pp -= 150; break;
    }
  }
  // decisions
  if (war) {
    if (c.ws < 0.4) takeDecision(c, 'propaganda');
    if (mpFree(c) < s.mp * 4) takeDecision(c, 'reserves');
    if (c.tag === 'SOV' && isAtWar('SOV', 'GER') && G.st[stateByName('Kiev')] && stCtl(stateByName('Kiev')) !== 'SOV') takeDecision(c, 'evacuate');
  } else if (c.stab < 0.4) takeDecision(c, 'stability');
  if (c.flags.lendlease) takeDecision(c, 'lendlease');
}
function decisionAllowed(c, D) {
  if (c.decCd[D.id] || c.pp < D.pp) return false;
  if (D.war && !atWarAny(c.tag)) return false;
  if (D.only && D.only !== c.tag) return false;
  if (D.flag && !c.flags[D.flag]) return false;
  return true;
}
function takeDecision(c, id) {
  const D = DECISIONS.find(x => x.id === id);
  if (!D || !decisionAllowed(c, D)) return false;
  c.pp -= D.pp; c.decCd[id] = G.day + D.cd;
  applyEffects(c, D.eff);
  return true;
}
function neighbours(tag) {
  const out = new Set();
  for (let i = 0; i < G.st.length; i++) if (G.st[i].owner === tag) for (const j of M.states[i].adj) if (G.st[j].owner !== tag) out.add(G.st[j].owner);
  return [...out].filter(exists);
}

// ---------- recruitment ----------
function aiTemplate(c, kind) {
  let key = kind === 'arm' ? (c.techs.mt1 ? 'arm' : 'ptz') : kind === 'mot' ? 'mot' : (c.techs.sup1 && (COUNTRIES[c.tag].major || c.eco && c.eco.mil > 8) ? 'inf2' : 'inf');
  const P = TEMPLATE_PRESETS[key];
  if (!P.bats.every(b => batAllowed(c, b))) { key = 'inf'; }
  const Q = TEMPLATE_PRESETS[key];
  const have = c.templates.find(t => t.n === Q.n);
  if (have) return have.id;
  return addTemplate(c, Q.n, Q.bats, Q.sup.filter(s => supAllowed(c, s)));
}
// equipment the existing army needs to get back to full strength
function reinforceNeed(c) {
  const need = {};
  for (const id in G.divs) { const d = G.divs[id]; if (d.owner !== c.tag || d.str > 0.98) continue; const s = divStats(d); for (const e in s.eq) need[e] = (need[e] || 0) + s.eq[e] * (1 - d.str); }
  return need;
}
function aiRecruit(c) {
  if (!c.templates.length) return;
  const major = COUNTRIES[c.tag].major;
  // refill the army before raising new divisions
  const need = reinforceNeed(c);
  if (c.stock.inf < (need.inf || 0) || c.stock.art < (need.art || 0) * 0.5) return;
  const maxQ = Math.max(2, Math.round((c.eco ? c.eco.mil : 4) / 4));
  for (let k = 0; k < 4 && c.training.length < maxQ; k++) {
    let kind = 'inf';
    const r = Math.random();
    if (major && bestTank(c) && c.techs.mot1 && r < 0.14) kind = 'arm';
    else if (major && c.techs.mot1 && r < 0.22) kind = 'mot';
    const tpl = aiTemplate(c, kind), s = tplStats(c, tpl);
    // only queue what the stockpile can mostly equip (counting divisions already training)
    let ok = true;
    const queued = c.training.length + 1;
    for (const e in s.eq) if (c.stock[e] < s.eq[e] * 0.6 * queued) { ok = false; break; }
    if (!ok && kind !== 'inf') continue;
    if (!ok) break;
    if (!trainDivision(c, tpl)) break;
  }
}

// ---------- diplomacy ----------
function aiDiplomacy(c) {
  const t = c.tag;
  // scripted wars: declare on all war-goal targets once the army had time to deploy
  const p = c.ai.prepare;
  if (p) {
    if (!exists(p.target) || isAtWar(t, p.target)) c.ai.prepare = null;
    else if (G.day >= p.day) {
      const targets = Object.keys(c.wargoals).filter(x => c.wargoals[x] && exists(x) && !isAtWar(t, x) && !isFriend(t, x));
      for (const x of targets) { declareWar(t, x); c.wargoals[x] = 0; }
      c.ai.prepare = null;
    }
  } else {
    const next = Object.keys(c.wargoals).find(x => c.wargoals[x] && exists(x) && !isAtWar(t, x) && !isFriend(t, x));
    if (next) c.ai.prepare = { target: next, day: G.day + 14 };
  }
  // cautious faction members join once the enemy is reeling or the war turns east
  const f = factionOf(t);
  if (f && f.leader !== t && COUNTRIES[t].cautious) {
    const lead = enemiesOf(f.leader).filter(e => !isEnemy(t, e));
    const trigger = lead.some(e => (G.c[e].surrender > 0.2 && neighbours(t).includes(e)) || (e === 'SOV' && G.day > G.wars[warKey(f.leader, 'SOV')].start + 3));
    if (trigger) for (const e of lead) if (!isFriend(t, e)) declareWar(t, e, true);
  }
  // attacked nations without a faction seek one
  if (!c.faction && atWarAny(t)) {
    for (const name in G.factions) {
      const F = G.factions[name];
      if (enemiesOf(t).some(e => isAtWar(F.leader, e))) { joinFaction(t, name); break; }
    }
  }
}

// ---------- military ----------
function frontHexes(tag, targets) {
  const tset = new Set(targets), out = [];
  for (const h of M.hexes) {
    if (!h.land) continue;
    const ctl = G.ctl[h.i];
    if (!isFriend(tag, ctl)) continue;
    let foe = false;
    for (const n of h.ln) { const o = G.ctl[n]; if (tset.has(o) || (tset.has('*') && isEnemy(tag, o))) { foe = true; break; } }
    if (foe) out.push(h.i);
  }
  return out;
}
function enemyStrength(tag, h) {
  let s = 0;
  for (const d of HEXDIVS[h] || []) if (isEnemy(tag, d.owner) || (!isFriend(tag, d.owner))) { const st = divStats(d); s += st.def * d.str / 150 + st.sa * d.str / 120; }
  return s;
}
// Expected outcome: hours until the attackers are spent ÷ hours until the defenders break (>1 favours the attack)
function battleOdds(tag, atk, E) {
  const H = M.hexes[E], T = TERRAIN[H.ter], fort = G.st[H.st].fort;
  const defs = (HEXDIVS[E] || []).filter(o => isEnemy(tag, o.owner) && !o.retreat);
  if (!defs.length) return Infinity;
  let dDef = 0, dSA = 0, dHA = 0, dOrg = 0, dArm = 0, dAP = 0, dHard = 0;
  const stackPen = 1 - Math.min(0.4, 0.04 * Math.max(0, defs.length - 10));
  for (const d of defs) { const s = divStats(d), k = d.str; dDef += s.def * k * (1 + 0.04 * d.ent) * (1 + 0.1 * fort) * (0.7 + 0.3 * d.sup) * stackPen; dSA += s.sa * k; dHA += s.ha * k; dOrg += d.org; dHard += s.hard; dAP = Math.max(dAP, s.ap); dArm = Math.max(dArm, s.arm); }
  dHard /= defs.length;
  let aAtk = 0, aBT = 0, aOrg = 0, aHard = 0, aArm = 0, aAP = 0;
  for (const a of atk) {
    const s = divStats(a);
    const m = T.atk * (s.hard > 0.5 ? T.arm : 1) * (1 + (s.terr[H.ter] || 0)) * (1 - 0.06 * fort) * (1 + a.plan) * (M.hexes[a.hex].rv.includes(E) ? 1 - 0.35 * s.riv : 1) * (0.6 + 0.4 * a.sup) * (1 + airBonus(tag, H.air));
    aAtk += (s.sa * (1 - dHard) + s.ha * dHard) * a.str * m; aBT += s.bt * a.str * (1 + a.plan); aOrg += a.org; aHard += s.hard; aArm = Math.max(aArm, s.arm); aAP = Math.max(aAP, s.ap);
  }
  aHard /= atk.length;
  const onD = hitsOf(aAtk, dDef) * (dArm > aAP ? 0.5 : 1), onA = hitsOf(dSA * (1 - aHard) + dHA * aHard, aBT) * (aArm > dAP ? 0.5 : 1);
  return (aOrg * 0.95 / Math.max(0.1, onA)) / (dOrg / Math.max(0.1, onD));
}
function attackPower(d, E) {
  const s = divStats(d), H = M.hexes[E];
  let m = TERRAIN[H.ter].atk * (s.hard > 0.5 ? TERRAIN[H.ter].arm : 1) * (1 - 0.06 * G.st[H.st].fort) * (1 + d.plan) * (0.4 + 0.6 * d.sup);
  if (M.hexes[d.hex].rv.includes(E)) m *= 1 - 0.35 * s.riv;
  return (s.sa + s.ha * 0.4 + s.bt * 0.6) * d.str * m * (0.3 + 0.7 * d.org / Math.max(1, s.org));
}
function defensePower(tag, E) {
  let p = 0;
  const H = M.hexes[E], fort = G.st[H.st].fort;
  for (const o of HEXDIVS[E] || []) {
    if (!isEnemy(tag, o.owner) || o.retreat) continue;
    const s = divStats(o);
    p += (s.def + s.sa * 0.5) * o.str * (1 + 0.04 * o.ent) * (1 + 0.1 * fort) * (0.25 + 0.75 * o.org / Math.max(1, s.org));
  }
  return p;
}
// Distributes `divs` over front hexes facing `targets`, then launches attacks where the odds beat `thresh`.
function runFront(tag, divs, targets, thresh, opts = {}) {
  let fronts = opts.fronts || frontHexes(tag, targets);
  // allies' fronts only if we reach them overland; our own overseas fronts are fine
  const F = SUPF[tag];
  if (F) fronts = fronts.filter(f => G.ctl[f] === tag || (F.cost[f] < 1e9 && !F.sea[f]));
  // a power on the defensive holds its own soil instead of marching into its allies'
  if (opts.defensive) fronts = fronts.filter(f => G.ctl[f] === tag);
  if (!fronts.length || !divs.length) return 0;
  const H_ = M.hexes;
  const weight = {}, wsum = { v: 0 };
  for (const f of fronts) {
    let th = 0;
    for (const n of H_[f].ln) if (isEnemy(tag, G.ctl[n]) || targets.includes(G.ctl[n])) th += enemyStrength(tag, n);
    const own = G.ctl[f] === tag ? 1 : 0.35;
    const sup = SUPF[tag] ? clamp(1.1 - SUPF[tag].cost[f] * 0.02, 0.3, 1) : 1;
    // the main enemy's front gets the army; quiet fortified fronts need fewer men
    const main = opts.focus && H_[f].ln.some(n => G.ctl[n] === opts.focus) ? 2.5 : 1;
    weight[f] = own * (0.6 + th) * sup * main / (1 + 0.3 * G.st[H_[f].st].fort);
    wsum.v += weight[f];
  }
  // Schwerpunkt: mass on the softest sectors when attacking
  const spear = new Set(opts.spear || []);
  for (const f of spear) if (weight[f] != null) { wsum.v += weight[f] * 1.5; weight[f] *= 2.5; }
  const want = {}, perState = {};
  for (const f of fronts) perState[H_[f].st] = (perState[H_[f].st] || 0) + 1;
  for (const f of fronts) {
    // never stack more than the state's supply can carry
    const capDivs = Math.max(1, Math.ceil(stateSupplyCap(H_[f].st) / 0.8 / perState[H_[f].st]));
    const widthCap = Math.ceil(TERRAIN[H_[f].ter].w * 1.5 / 18);
    const allies = (HEXDIVS[f] || []).filter(d => d.owner !== tag && isFriend(tag, d.owner)).length;
    want[f] = clamp(Math.round(divs.length * weight[f] / wsum.v), G.ctl[f] === tag ? 1 : 0, Math.max(0, Math.min(capDivs + 1, widthCap) - allies));
  }
  const have = {}, free = [];
  const fset = new Set(fronts);
  for (const d of divs) {
    const dest = d.move ? d.move.path[d.move.path.length - 1] : d.hex;
    if (fset.has(dest) && (have[dest] || 0) < want[dest]) have[dest] = (have[dest] || 0) + 1;
    else if (d.move && d.move.att) continue;
    else free.push(d);
  }
  const deficit = fronts.filter(f => (have[f] || 0) < want[f]).sort((a, b) => (want[b] - (have[b] || 0)) - (want[a] - (have[a] || 0)));
  let moves = 0;
  for (const f of deficit) {
    while ((have[f] || 0) < want[f] && free.length) {
      let bi = -1, bd = 1e12;
      for (let i = 0; i < free.length; i++) {
        const d = free[i];
        let dd = (H_[d.hex].x - H_[f].x) ** 2 + (H_[d.hex].y - H_[f].y) ** 2;
        if (spear.has(f) && divStats(d).mobile) dd *= 0.3;
        if (dd < bd) { bd = dd; bi = i; }
      }
      const d = free.splice(bi, 1)[0];
      if (d.hex === f || orderMove(d, f, { avoidEnemy: true })) { have[f] = (have[f] || 0) + 1; moves++; }
      if (moves > 60) break;
    }
  }
  // leftovers form a second line one hex behind the front, or fall back to states that can feed them
  const second = new Set();
  for (const f of fronts) for (const n of H_[f].ln) if (!fset.has(n) && isFriend(tag, G.ctl[n]) && G.ctl[n] === tag) second.add(n);
  const rest = [];
  for (const d of free) {
    if (d.move) continue;
    if (!fset.has(d.hex)) { rest.push(d); continue; }
    const back = H_[d.hex].ln.find(n => second.has(n));
    if (back == null || !orderMove(d, back)) rest.push(d);
  }
  if (rest.length) aiPeaceSpread(G.c[tag], rest);
  if (thresh == null) return moves;
  // attacks
  const byHex = {};
  for (const d of divs) if (!d.move && !d.retreat) (byHex[d.hex] || (byHex[d.hex] = [])).push(d);
  const tried = new Set();
  let attacks = 0;
  const obj = opts.objective;
  const order = obj != null ? fronts.slice().sort((a, b) => distTo(a, obj) - distTo(b, obj)) : fronts;
  for (const f of order) {
    for (const E of H_[f].ln) {
      if (tried.has(E) || !(isEnemy(tag, G.ctl[E]))) continue;
      // defensive posture: only take back our own or allied land
      if (opts.defensive && !isFriend(tag, G.st[H_[E].st].owner)) continue;
      if (!targets.includes('*') && !targets.includes(G.ctl[E]) && !isEnemy(tag, G.ctl[E])) continue;
      tried.add(E);
      const atk = [];
      for (const n of H_[E].ln) for (const d of byHex[n] || []) { const s = divStats(d); if (d.org > s.org * 0.6 && d.str > 0.5 && !d.move) atk.push(d); }
      if (!atk.length) continue;
      const defP = defensePower(tag, E);
      if (defP <= 0) {
        // cautious commanders don't push into salients
        if (thresh >= 1.6 && H_[E].ln.filter(n => isFriend(tag, G.ctl[n])).length < 2) continue;
        // and nobody marches into provinces they cannot supply
        if (F && clamp(1.1 - F.cost[f] * 0.02, 0, 1) < 0.45) continue;
        if (G.st[H_[E].st].infra < 1 && M.states[H_[E].st].seed !== E) continue;
        // walk into an empty province with the most mobile unit, keeping one behind on threatened hexes
        const d = atk.sort((a, b) => divStats(b).spd - divStats(a).spd).find(x => (byHex[x.hex] || []).length > 1 || !H_[x.hex].ln.some(n => enemyStrength(tag, n) > 0 && n !== E));
        if (d && orderMove(d, E)) { attacks++; byHex[d.hex] = byHex[d.hex].filter(x => x !== d); }
        continue;
      }
      // battle plans accept slightly worse odds for ground gained toward the objective
      const th = obj != null && distTo(E, obj) < distTo(f, obj) ? thresh * 0.85 : thresh;
      if (battleOdds(tag, atk, E) < th) continue;
      for (const d of atk) {
        const left = (byHex[d.hex] || []).filter(x => x !== d && !x.move);
        if (!left.length && H_[d.hex].ln.some(n => n !== E && enemyStrength(tag, n) > 0.5)) continue;
        if (orderMove(d, E)) { attacks++; byHex[d.hex] = left; }
      }
    }
  }
  return moves + attacks;
}
function aiMilitary(c) {
  const t = c.tag;
  let divs = Object.values(G.divs).filter(d => d.owner === t && !(d.inv && G.invasions[d.inv]) && M.hexes[d.hex].land);
  if (!divs.length) return;
  const enemies = enemiesOf(t);
  let targets = enemies, thresh = COUNTRIES[t].aggr || 1.5;
  if (!enemies.length) {
    const threat = Object.keys(G.c).find(x => exists(x) && (G.c[x].wargoals[t] || G.c[x].justify[t]) && neighbours(t).includes(x));
    const prep = c.ai.prepare && exists(c.ai.prepare.target) ? [c.ai.prepare.target, ...Object.keys(c.wargoals).filter(x => c.wargoals[x] && exists(x))] : null;
    if (prep) {
      // whoever will come to the target's aid gets a front too
      const all = new Set(prep);
      for (const x of prep) for (const o in G.c) if (exists(o) && o !== t && (G.c[o].guarantees.includes(x) || (G.c[x].faction && G.c[o].faction === G.c[x].faction))) all.add(o);
      targets = [...all];
    } else if (threat) targets = [threat]; else { aiPeaceSpread(c, divs); return; }
    thresh = null;
  }
  // keep a home guard on islands and in the capital
  {
    const cap = M.states[c.capital];
    if (cap && stCtl(c.capital) === t) {
      const guardN = t === 'UK' ? Math.ceil(divs.length * 0.2) : Math.max(1, Math.min(3, Math.floor(divs.length * 0.05)));
      const guards = divs.filter(d => M.hexes[d.hex].st === c.capital || (d.move && M.hexes[d.move.path[d.move.path.length - 1]].st === c.capital)).slice(0, guardN);
      while (guards.length < guardN) { const d = divs.find(x => !guards.includes(x) && !x.move); if (!d) break; orderMove(d, cap.seed); guards.push(d); }
      divs = divs.filter(d => !guards.includes(d));
    }
  }
  // coastal garrisons in major ports when at war with a navy
  if (enemies.some(e => Object.values(G.fleets).some(f => f.owner === e && f.ships.dd + f.ships.cl + f.ships.bb > 0))) {
    const ports = ownStates(c).filter(i => M.states[i].port >= 0 && (M.states[i].def[10] || 0) >= 5 && G.st[i].cores.includes(t)).map(i => M.states[i].port);
    const max = Math.floor(divs.length * 0.12);
    const guards = [];
    for (const p of ports.slice(0, max)) {
      let g = divs.find(d => !guards.includes(d) && (d.hex === p || (d.move && d.move.path[d.move.path.length - 1] === p)));
      if (!g) {
        const cand = divs.filter(d => !guards.includes(d) && !d.move && !nearEnemy(t, d.hex)).sort((a, b) => hexKm(a.hex, p) - hexKm(b.hex, p));
        g = cand[0]; if (g) orderMove(g, p);
      }
      if (g) guards.push(g);
    }
    divs = divs.filter(d => !guards.includes(d));
  }
  const defensive = !!(COUNTRIES[t].defensive && G.day < dayOf(COUNTRIES[t].defensive));
  if (defensive && thresh) thresh *= 1.2;
  const tg = targets.length ? targets : ['*'];
  // strategic focus: the war we started, else the weakest enemy we border
  let focus = c.ai.lastWar && isEnemy(t, c.ai.lastWar) && exists(c.ai.lastWar) ? c.ai.lastWar : null;
  if (focus && !frontHexes(t, [focus]).length) focus = null;
  if (!focus && enemies.length) {
    const adj = enemies.filter(e => frontHexes(t, [e]).length);
    const size = e => Object.values(G.divs).filter(d => d.owner === e).length;
    focus = adj.sort((a, b) => size(a) - size(b))[0] || null;
  }
  if (thresh && (!c.ai.spear || G.day >= c.ai.spearDay || c.ai.spearFocus !== focus)) { c.ai.spear = pickSpearheads(t, focus ? [focus] : tg); c.ai.spearDay = G.day + 12; c.ai.spearFocus = focus; }
  runFront(t, divs, tg, thresh, { spear: thresh && !defensive ? c.ai.spear : null, focus: defensive ? null : focus, defensive });
  if (enemies.length && (G.day + tagHash(t)) % 20 === 0) aiInvasion(c, divs);
}
function stateSupplyCap(si) { const st = G.st[si]; return 4 + st.infra * 3 + ((M.states[si].def[10] || 0) >= 10 ? 3 : 0); }
// In peacetime, move divisions out of states whose supply they overload
function aiPeaceSpread(c, divs) {
  const load = {};
  for (const d of divs) { const s = M.hexes[d.hex].st; load[s] = (load[s] || 0) + divStats(d).sup; }
  const spare = ownStates(c).filter(i => (load[i] || 0) < stateSupplyCap(i) * 0.7);
  if (!spare.length) return;
  for (const d of divs) {
    const s = M.hexes[d.hex].st;
    if (d.move || (load[s] || 0) <= stateSupplyCap(s)) continue;
    const to = spare.sort((a, b) => hexKm(M.states[a].seed, d.hex) - hexKm(M.states[b].seed, d.hex))[0];
    if (orderMove(d, M.states[to].seed)) { const u = divStats(d).sup; load[s] -= u; load[to] = (load[to] || 0) + u; }
  }
}
// Front hexes facing weak, open, unfortified enemy provinces
function pickSpearheads(tag, targets) {
  const fronts = frontHexes(tag, targets).filter(f => G.ctl[f] === tag);
  if (fronts.length < 3) return fronts;
  const score = f => {
    let best = 0;
    for (const E of M.hexes[f].ln) {
      if (!isEnemy(tag, G.ctl[E])) continue;
      const H = M.hexes[E], open = TERRAIN[H.ter].atk * (1 - 0.08 * G.st[H.st].fort) * (M.hexes[f].rv.includes(E) ? 0.7 : 1);
      const ec = G.c[G.st[H.st].owner], capHex = ec && M.states[ec.capital] ? M.states[ec.capital].seed : E;
      const drive = 1 + 1.5 / (1 + hexKm(E, capHex) / 400); // spearheads aim at the enemy capital
      best = Math.max(best, open * drive * (1 + (M.states[H.st].def[10] || 0) / 30) / (1 + defensePower(tag, E) / 150));
    }
    return best;
  };
  return fronts.map(f => [f, score(f)]).sort((a, b) => b[1] - a[1]).slice(0, Math.max(1, Math.round(fronts.length / 6))).map(x => x[0]);
}
function aiInvasion(c, divs) {
  if (c.ai.invasionCd > G.day) return;
  const idle = divs.filter(d => !d.move && M.hexes[d.hex].coast && isFriend(c.tag, G.ctl[d.hex]) && !nearEnemy(c.tag, d.hex) && d.str > 0.8);
  if (idle.length < 6) return;
  const lateWar = G.day >= dayOf('1942-06-01');
  let best = null, bs = -1e9;
  for (const h of M.hexes) {
    if (!h.land || !h.coast || !isEnemy(c.tag, G.ctl[h.i])) continue;
    const owner = G.ctl[h.i];
    if (!lateWar && COUNTRIES[owner].major) continue;
    const z = M.hexes[seaNeighbour(h.i)].sea;
    if (navSupOf(c.tag, z) < 0.55) continue;
    // the enemy must not be able to pile in from next door
    let near = defensePower(c.tag, h.i);
    for (const n of h.ln) near += defensePower(c.tag, n) * 0.6;
    if (near > 150 * idle.length * 0.5) continue;
    const s = -near * 2 + (M.states[h.st].def[10] || 0) - hexKm(h.i, idle[0].hex) / 200 + (h.port ? 5 : 0);
    if (s > bs) { bs = s; best = h.i; }
  }
  if (best == null) return;
  const group = idle.sort((a, b) => hexKm(a.hex, best) - hexKm(b.hex, best)).slice(0, invasionLimit(c));
  if (!planInvasion(c, group.map(d => d.id), best)) c.ai.invasionCd = G.day + 90;
}
function aiAir(c) {
  const wings = Object.values(G.wings).filter(w => w.owner === c.tag);
  if (!wings.length) return;
  const enemies = enemiesOf(c.tag);
  if (!enemies.length) { const home = M.states[c.capital] ? M.states[c.capital].region : wings[0].region; for (const w of wings) { w.region = home; w.mission = w.type === 'ftr' ? 'sup' : 'cas'; } return; }
  // rank regions by combat on our side of the front
  const score = {};
  for (const h in G.battles) { const b = G.battles[h]; if (isFriend(c.tag, b.attTag) || isFriend(c.tag, b.defTag)) { const r = M.hexes[h].air; score[r] = (score[r] || 0) + 3; } }
  for (const f of frontHexes(c.tag, ['*'])) if (G.ctl[f] === c.tag) { const r = M.hexes[f].air; score[r] = (score[r] || 0) + 1; }
  const regions = Object.keys(score).sort((a, b) => score[b] - score[a]).slice(0, 4).map(Number);
  if (!regions.length) return;
  wings.forEach((w, i) => { w.region = regions[i % regions.length]; w.mission = w.type === 'ftr' ? 'sup' : (w.type === 'tac' && i % 3 === 2 ? 'bomb' : 'cas'); });
}
function aiNavy(c) {
  const fleets = Object.values(G.fleets).filter(f => f.owner === c.tag);
  if (!fleets.length || !atWarAny(c.tag)) return;
  // split submarines into raiding groups
  for (const f of fleets) if (f.ships.ss > 0 && f.ships.dd + f.ships.cl + f.ships.bb > 0) { const n = f.ships.ss; f.ships.ss = 0; const r = createFleet(c, { ss: n }, f.zone, 'Raider Group'); r.mission = 'raid'; }
  const contested = M.seas.filter(z => z.ports.some(p => G.ctl[p] === c.tag) && z.ports.some(p => isEnemy(c.tag, G.ctl[p])));
  if (!contested.length) return;
  for (const f of Object.values(G.fleets).filter(x => x.owner === c.tag)) {
    if (f.mission === 'raid') { f.zone = pick(contested).id; continue; }
    if (!contested.some(z => z.id === f.zone)) f.zone = contested.sort((a, b) => b.ports.length - a.ports.length)[0].id;
  }
}

// ---------- player armies ----------
function runPlayerArmies() {
  const p = G.player;
  if (!G.c[p] || !G.c[p].alive) return;
  const armies = Object.values(G.armies).filter(a => a.owner === p && a.mode !== 'manual');
  if (!armies.length) return;
  const byTarget = {};
  for (const a of armies) { a.divs = a.divs.filter(id => G.divs[id]); (byTarget[a.target || '*'] || (byTarget[a.target || '*'] = [])).push(a); }
  for (const tgt in byTarget) {
    const group = byTarget[tgt];
    const fronts = frontHexes(p, [tgt]);
    if (!fronts.length) continue;
    // split the front between armies by proximity to each army's centre
    const centres = group.map(a => { const ds = a.divs.map(id => G.divs[id]); const n = ds.length || 1; return { a, x: ds.reduce((s, d) => s + M.hexes[d.hex].x, 0) / n, y: ds.reduce((s, d) => s + M.hexes[d.hex].y, 0) / n }; });
    const share = new Map(group.map(a => [a, []]));
    for (const f of fronts) { let best = centres[0], bd = 1e12; for (const c of centres) { const d = (M.hexes[f].x - c.x) ** 2 + (M.hexes[f].y - c.y) ** 2; if (d < bd) { bd = d; best = c; } } share.get(best.a).push(f); }
    for (const a of group) {
      const divs = a.divs.map(id => G.divs[id]).filter(d => !(d.inv && G.invasions[d.inv]) && M.hexes[d.hex].land);
      const fr = share.get(a).length ? share.get(a) : fronts;
      const ob = a.objective != null && M.hexes[a.objective] ? a.objective : null;
      runFront(p, divs, [tgt], a.mode === 'attack' ? 1.1 : a.mode === 'aggressive' ? 0.85 : null, { fronts: fr, objective: ob, spear: ob != null ? objectiveSpear(fr, ob, 2) : null });
    }
  }
}
