// HUD, government screens, inspector, dialogs. All markup is rebuilt from G; clicks go through data-a actions.
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const pct = v => Math.round(v * 100) + '%';
const fmtN = n => { n = Math.max(0, n); return n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(Math.round(n)); };
const P = () => G.c[G.player];
const cname = t => COUNTRIES[t] ? COUNTRIES[t].n : t;
const flagOf = (t, cls = 'sm') => `<span class="flag ${cls}" style="--c:${COUNTRIES[t].col};--i:${IDEOLOGIES[(G.c[t] || COUNTRIES[t]).ideo].col}"></span>`;
const bar = (v, cls = '') => `<div class="bar ${cls}"><i style="width:${clamp(v, 0, 1) * 100}%"></i></div>`;
const fuelMax = c => 5000 + (c.eco ? c.eco.mil : 0) * 300;
const UI = { panel: null, overlay: null, sel: [], hover: -1, selHex: -1, selState: -1, selBattle: null, diplo: null, buildType: 'civ', showAllStates: false, tplEdit: null, rsel: 0, tradeRes: null, invasionPick: false, drag: null, last: 0, tick: [], dirty: true };

const MOD_LABELS = {
  pp: ['Political power per day', 'flat'], stab: ['Stability', 'pct'], ws: ['War support', 'pct'], factory: ['Factory output', 'pct'], construction: ['Construction speed', 'pct'],
  milBuild: ['Military factory construction', 'pct'], research: ['Research speed', 'pct'], resources: ['Resource extraction', 'pct'], effCap: ['Production efficiency cap', 'pct'],
  effGrowth: ['Efficiency growth', 'pct'], mp: ['Recruitable population', 'pct'], org: ['Division organization', 'flat'], attack: ['Division attack', 'pct'], defense: ['Division defense', 'pct'],
  speed: ['Division speed', 'pct'], breakthrough: ['Breakthrough', 'pct'], entrench: ['Max entrenchment', 'flat'], supply: ['Supply consumption', 'pct', 1], airAtk: ['Fighter attack', 'pct'],
  cas: ['Close air support', 'pct'], navy: ['Naval strength', 'pct'], reinforce: ['Reinforcement rate', 'pct'], mobSA: ['Mobile soft attack', 'pct'], mobOrg: ['Mobile organization', 'flat'],
  artSA: ['Artillery soft attack', 'pct'], infOrg: ['Infantry organization', 'flat'], training: ['Training time', 'pct', 1], invasion: ['Invasion capacity (divisions)', 'flat'],
  invPen: ['Amphibious penalty reduction', 'pct'], airDef: ['Air defense', 'pct'], airBonus: ['Air support bonus', 'pct'], cg: ['Consumer goods', 'pct', 1], recovery: ['Organization recovery', 'pct'],
};
function modsText(m) {
  return Object.entries(m || {}).map(([k, v]) => {
    const L = MOD_LABELS[k] || [k, 'flat'];
    const val = L[1] === 'pct' ? `${v > 0 ? '+' : ''}${Math.round(v * 100)}%` : `${v > 0 ? '+' : ''}${+v.toFixed(2)}`;
    const good = L[2] ? v < 0 : v > 0;
    return `<span class="${good ? 'pos' : 'neg'}">${val}</span> ${L[0]}`;
  }).join(', ');
}
function effText(e) {
  const [k, a, b, d] = e;
  const s = (v, unit = '') => `${v > 0 ? '+' : ''}${v}${unit}`;
  switch (k) {
    case 'pp': return `${s(a)} political power`;
    case 'stab': return `${s(Math.round(a * 100), '%')} stability`;
    case 'ws': return `${s(Math.round(a * 100), '%')} war support`;
    case 'tension': return `+${a}% world tension`;
    case 'civ': return `+${a} civilian factor${a > 1 ? 'ies' : 'y'}`;
    case 'mil': return `+${a} military factor${a > 1 ? 'ies' : 'y'}`;
    case 'dock': return `+${a} naval dockyard${a > 1 ? 's' : ''}`;
    case 'refinery': return `+${a} synthetic refiner${a > 1 ? 'ies' : 'y'}`;
    case 'infra': return `+1 infrastructure in ${a} states`;
    case 'fort': return `Level ${b} fortifications in ${a === 'border' ? 'border states' : a.join(', ')}`;
    case 'rslot': return '+1 research slot';
    case 'rbonus': return `${Math.round(b * 100)}% research bonus: ${TECH_CATS[a]} (${d || 1} tech${(d || 1) > 1 ? 's' : ''})`;
    case 'idea': return `National spirit “${b}”: ${modsText(d)}${e[4] ? ` for ${e[4]} days` : ''}`;
    case 'rmidea': return `Removes a national spirit`;
    case 'ideaFor': return `${cname(a)} gets “${d}”: ${modsText(e[4])}${e[5] ? ` for ${e[5]} days` : ''}`;
    case 'tech': return `Grants ${TECHS[a].n}`;
    case 'eq': return `+${b} ${EQUIP[a].n}`;
    case 'mp': return `+${fmtN(a)} manpower`;
    case 'mpPct': return `+${(a * 100).toFixed(1)}% of population as manpower`;
    case 'offmap': return `Overseas industry: ${Object.entries(a).map(([x, v]) => `+${v} ${x === 'civ' ? 'civilian' : x === 'mil' ? 'military' : 'dockyards'}`).join(', ')}`;
    case 'law': return `Enacts ${(LAWS[a].find(l => l.id === b) || {}).n}`;
    case 'wargoal': return `War goal against ${cname(a)}`;
    case 'event': return `Sends a demand to ${cname(b)}`;
    case 'faction': return `Founds the ${a}`;
    case 'invite': return `Invites ${cname(a)} into the faction`;
    case 'join': return `Joins the faction led by ${cname(a)}`;
    case 'breaknap': return `Breaks the pact with ${cname(a)}`;
    case 'guarantee': return `Guarantees ${cname(a)}`;
    case 'remil': return 'Remilitarizes the demilitarized zone';
    case 'flag': return a === 'lendlease' ? 'Enables Lend-Lease shipments' : a === 'pact' ? 'Secret protocol signed' : '';
    case 'declare': return `Declares war on ${cname(a)}`;
    case 'nap': return 'Non-aggression pact';
    case 'claim': return `Claims ${b.join(', ')}`;
    case 'evacuate': return 'Moves factories out of threatened states';
    case 'lendlease': return 'Ships equipment to an ally';
    case 'annexedBy': return `Annexation by ${cname(a)}`;
    case 'cedeTo': return `Cedes ${b.join(', ')} to ${a === 'FROM' ? 'the demanding power' : cname(a)}`;
    case 'wargoalFor': return 'The demanding power gains a war goal';
    case 'declareFaction': return `War with ${cname(a)} and its allies`;
    default: return '';
  }
}

// ---------- tooltips ----------
let TIP = null;
function tipShow(html, x, y) {
  if (!TIP) { TIP = document.createElement('div'); TIP.className = 'tip'; document.body.appendChild(TIP); }
  TIP.innerHTML = html; TIP.hidden = false;
  const r = TIP.getBoundingClientRect();
  TIP.style.left = Math.min(window.innerWidth - r.width - 8, x + 14) + 'px';
  TIP.style.top = Math.min(window.innerHeight - r.height - 8, y + 14) + 'px';
}
function tipHide() { if (TIP) TIP.hidden = true; }
document.addEventListener('mouseover', e => { const t = e.target.closest('[data-tip]'); if (t) tipShow(t.dataset.tip, e.clientX, e.clientY); else tipHide(); });
document.addEventListener('mousemove', e => { if (TIP && !TIP.hidden && e.target.closest('[data-tip]')) tipShow(TIP.innerHTML, e.clientX, e.clientY); });

function toast(msg, cls) {
  const el = document.createElement('div'); el.className = 'toast ' + (cls || ''); el.innerHTML = msg;
  $('#toasts').appendChild(el); setTimeout(() => el.remove(), 5200);
  while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
}
function onLog(entry) {
  UI.tick.unshift(entry); UI.tick.length = Math.min(UI.tick.length, 6);
  if (/declares war|capitulated|annexed|lands troops/.test(entry.m)) toast(esc(entry.m), 'war');
  else if (entry.k === 'war' && entry.t.includes(G.player)) toast(esc(entry.m), 'war');
}
function onEvent() { G.paused = true; UI.dirty = true; }

// ---------- nav ----------
const ICONS = {
  politics: '<path d="M4 20h16M6 17V9m4 8V9m4 8V9m4 8V9M3 8l9-5 9 5z"/>',
  focus: '<rect x="9" y="3" width="6" height="4"/><rect x="3" y="15" width="6" height="4"/><rect x="15" y="15" width="6" height="4"/><path d="M12 7v4M6 15v-4h12v4"/>',
  research: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/><path d="M7 15h10"/>',
  diplomacy: '<path d="M3 12h5l3-3 4 4 3-3h3M8 12l3 3 2-2"/><circle cx="12" cy="12" r="9"/>',
  construction: '<path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6"/>',
  production: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  trade: '<path d="M12 3v18M5 7h14M5 7l-3 7h6zm14 0-3 7h6z"/>',
  recruit: '<path d="M4 13a8 8 0 0 1 16 0v2H4zM2 15h20M8 15v3m8-3v3"/>',
  armies: '<path d="M5 21V4m0 0h11l-2 4 2 4H5"/>',
  air: '<path d="M12 2v20M3 11l9-3 9 3M8 20l4-2 4 2"/>',
  navy: '<path d="M3 16h18l-3 4H6zM6 16V9h12v7M12 9V4m-3 2h6"/>',
  ledger: '<path d="M4 20V4m0 16h16M8 16v-5m4 5V8m4 8v-3"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
};
const NAV = [['politics', 'Politics', 'Q'], ['focus', 'Directives', 'W'], ['research', 'Research', 'E'], ['diplomacy', 'Diplomacy', 'R'], ['construction', 'Build', 'T'], ['production', 'Produce', 'Y'], ['trade', 'Trade', 'U'], ['recruit', 'Recruit', 'I'], ['armies', 'Armies', 'O'], ['air', 'Air', 'A'], ['navy', 'Navy', 'N'], ['ledger', 'Ledger', 'L'], ['menu', 'Menu', '']];
const OVERLAY_SCREENS = { focus: 1, research: 1 };
function renderNav() {
  const c = P();
  const alert = { focus: !c.focus && treeOf(c.tag).some(f => focusAvailable(c, f, false)), research: c.research.slice(0, c.rslots).some(r => !r) || c.research.length < c.rslots, construction: !c.queue.length && c.eco && c.eco.free > 0 };
  $('#nav').innerHTML = NAV.map(([k, n, key]) => `<button data-a="open" data-p="${k}" class="${(UI.panel === k || UI.overlay === k) ? 'on' : ''} ${alert[k] ? 'alert' : ''}" data-tip="${n}${key ? ` <span class='num'>(${key})</span>` : ''}"><svg viewBox="0 0 24 24">${ICONS[k]}</svg>${n}</button>`).join('');
}
function renderModes() {
  const modes = [['political', 'Political'], ['terrain', 'Terrain'], ['supply', 'Supply'], ['faction', 'Factions'], ['resources', 'Resources'], ['air', 'Air']];
  $('#modes').innerHTML = modes.map(([k, n], i) => `<button data-a="mode" data-m="${k}" class="${R.mode === k ? 'on' : ''}" data-tip="Map mode (F${i + 1})">${n}</button>`).join('');
}
function renderTop() {
  const c = P(), e = c.eco || { civ: 0, mil: 0, dock: 0, free: 0, cg: 0, tradeOut: 0 };
  const ppd = (2 + (c.mods.pp || 0)) * (0.75 + 0.5 * c.stab);
  const st = (label, val, extra, tip) => `<div class="stat" data-tip="${esc(tip || label)}"><small>${label}</small><span>${val} ${extra || ''}</span></div>`;
  const spd = [1, 2, 3, 4, 5].map(n => `<button data-a="speed" data-s="${n}" class="${G.speed >= n ? 'on' : ''}" aria-label="Speed ${n}">${n}</button>`).join('');
  $('#top').innerHTML = `<div class="nation">${flagOf(c.tag, '')}<b>${esc(cname(c.tag).toUpperCase())}</b></div>
    ${st('Political power', Math.floor(c.pp), `<span class="pos">+${ppd.toFixed(2)}</span>`, 'Spent on laws, advisors, decisions and diplomacy.')}
    ${st('Stability', pct(c.stab), '', 'Below 50% stability factory output and political power suffer.')}
    ${st('War support', pct(c.ws), '', 'Unlocks higher conscription and economy laws.')}
    ${st('Manpower', fmtN(mpFree(c)), '', `Available recruits. Recruitable total ${fmtN(c.mpTotal + c.mpBonus)}.`)}
    ${st('Factories', `${e.civ}/${e.mil}/${e.dock}`, '', `Civilian ${e.civ} (consumer goods ${e.cg}, trade ${e.tradeOut}, free ${e.free}) · Military ${e.mil} · Dockyards ${e.dock}`)}
    ${st('Fuel', pct(c.fuel / fuelMax(c)), '', `Fuel reserve ${Math.round(c.fuel)} / ${fuelMax(c)}. Motorized, armored and air units burn fuel. Empty tanks halve their speed and attack.`)}
    ${st('Convoys', Math.floor(c.stock.cnv), c.convNeed ? `<span class="${c.stock.cnv < c.convNeed ? 'neg' : 'pos'}">/${c.convNeed}</span>` : '', 'Convoys carry supply to divisions overseas.')}
    ${st('Tension', pct(G.tension), '', 'World tension. Democracies need high tension before they can justify wars or join factions.')}
    <div class="clock"><span class="date">${fmtDate(G.day, G.hour)}</span><div class="speed"><button class="pause ${G.paused ? 'paused' : ''}" data-a="pause" aria-label="Pause">${G.paused ? '▶' : '❚❚'}</button>${spd}</div></div>`;
}
function renderTicker() {
  const items = G.log.filter(l => l.t.includes(G.player) || l.k === 'world').slice(0, 4);
  $('#ticker').innerHTML = items.map(l => `<b>${esc(fmtDate(l.d))}</b> ${esc(l.m)}`).join(' &nbsp;·&nbsp; ');
}

// ---------- refresh ----------
function uiRefresh(force) {
  const now = performance.now();
  if (!force && now - UI.last < 250) return;
  UI.last = now;
  renderTop(); renderNav(); renderTicker(); renderAlerts();
  const ae = document.activeElement;
  const typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'SELECT') && (ae.closest('#panel') || ae.closest('#overlay'));
  if (UI.panel && !typing) { const el = $('#panel'), y = el.scrollTop; el.innerHTML = `<button class="x" data-a="close" aria-label="Close">✕</button>` + PANELS[UI.panel](); el.scrollTop = y; }
  if (UI.overlay && !typing) { const b = $('#overlay .ov-body'), y = b ? b.scrollTop : 0, x = b ? b.scrollLeft : 0; $('#overlay').innerHTML = OVERLAYS[UI.overlay](); const nb = $('#overlay .ov-body'); if (nb) { nb.scrollTop = y; nb.scrollLeft = x; } }
  renderInfo();
  if (G.pending.length && $('#modal').hidden) showEvent();
  if (G.over && $('#modal').hidden && !UI.overShown) showGameOver();
}
function openPanel(p) {
  if (OVERLAY_SCREENS[p]) { UI.overlay = UI.overlay === p ? null : p; $('#overlay').hidden = !UI.overlay; UI.panel = null; $('#panel').hidden = true; }
  else { UI.panel = UI.panel === p ? null : p; $('#panel').hidden = !UI.panel; UI.overlay = null; $('#overlay').hidden = true; }
  tipHide(); uiRefresh(true);
}

// ---------- panels ----------
const PANELS = {
  politics() {
    const c = P();
    const laws = Object.keys(LAWS).map(type => `<h3>${type === 'conscription' ? 'Conscription law' : type === 'economy' ? 'Economy law' : 'Trade law'}</h3>` + LAWS[type].map(L => {
      const cur = c.laws[type] === L.id, ok = lawAllowed(c, type, L), cost = type === 'trade' ? 100 : 150;
      const detail = [L.mp ? `${(L.mp * 100).toFixed(1)}% recruitable` : '', L.cg != null ? `${Math.round(L.cg * 100)}% consumer goods` : '', L.exp != null ? `${Math.round(L.exp * 100)}% resources exported` : '', L.mods ? modsText(L.mods) : ''].filter(Boolean).join(' · ');
      const req = [L.ws ? `War support ${Math.round(L.ws * 100)}%${L.warOr ? ' or at war' : ''}` : '', L.war ? 'Must be at war' : ''].filter(Boolean).join(', ');
      return `<div class="row ${cur ? 'sel' : ''}"><div class="grow"><div>${L.n}</div><div class="sub">${detail}${req ? ` · <span class="${ok ? '' : 'neg'}">Requires ${req}</span>` : ''}</div></div>${cur ? '<span class="chip good">In force</span>' : `<button class="btn sm" data-a="law" data-t="${type}" data-id="${L.id}" ${ok && c.pp >= cost ? '' : 'disabled'}>Enact ${cost}</button>`}</div>`;
    }).join('')).join('');
    const adv = Object.keys(ADVISORS).map(slot => {
      const cur = c.advisors[slot];
      return `<div class="row"><div class="grow"><div style="text-transform:capitalize">${slot}</div><div class="sub">${cur ? `${ADVISORS[slot].find(a => a.id === cur).n}: ${modsText(ADVISORS[slot].find(a => a.id === cur).mods)}` : 'Vacant'}</div></div>
        <select id="adv-${slot}" aria-label="${slot} advisor">${ADVISORS[slot].map(a => `<option value="${a.id}" ${a.id === cur ? 'selected' : ''}>${a.n}</option>`).join('')}</select>
        <button class="btn sm" data-a="advisor" data-slot="${slot}" ${c.pp >= 150 ? '' : 'disabled'}>Hire 150</button></div>`;
    }).join('');
    const decs = DECISIONS.filter(D => !D.only || D.only === c.tag).map(D => {
      const ok = decisionAllowed(c, D), cd = c.decCd[D.id];
      return `<div class="row"><div class="grow"><div>${D.n}</div><div class="sub">${D.desc}${cd ? ` · ready ${fmtDate(cd)}` : ''}${D.war ? ' · wartime only' : ''}${D.flag ? ' · needs Lend-Lease' : ''}</div></div><button class="btn sm" data-a="decision" data-id="${D.id}" ${ok ? '' : 'disabled'}>${D.pp} PP</button></div>`;
    }).join('');
    const ideas = c.ideas.map(i => `<div class="row"><div class="grow"><div>${esc(i.n)}</div><div class="sub">${modsText(i.mods)}${i.until ? ` · until ${fmtDate(i.until)}` : ''}</div></div></div>`).join('') || '<p class="note">None.</p>';
    return `<h2>Politics</h2>
      <div class="grid2">
        <div class="kv"><span>Government</span><span>${IDEOLOGIES[c.ideo].n}</span></div>
        <div class="kv"><span>Faction</span><span>${c.faction || 'None'}</span></div>
        <div class="kv"><span>Political power</span><span class="num">${Math.floor(c.pp)}</span></div>
        <div class="kv"><span>Research slots</span><span class="num">${c.rslots}</span></div>
      </div>
      <h3>Stability and war support</h3>
      <div class="kv"><span>Stability ${pct(c.stab)}</span><span class="sub">base ${pct(c.stabBase)}</span></div>${bar(c.stab)}
      <div class="kv" style="margin-top:6px"><span>War support ${pct(c.ws)}</span><span class="sub">base ${pct(c.wsBase)}, world tension adds fear</span></div>${bar(c.ws, 'acc')}
      <h3>National spirits</h3>${ideas}${laws}<h3>Advisors</h3>${adv}<h3>Decisions</h3>${decs}`;
  },

  diplomacy() {
    const c = P();
    const list = Object.keys(G.c).filter(t => exists(t) && t !== c.tag).sort((a, b) => (COUNTRIES[b].major || 0) - (COUNTRIES[a].major || 0) || cname(a).localeCompare(cname(b)));
    const chips = t => [isAtWar(c.tag, t) ? '<span class="chip war">At war</span>' : '', isFriend(c.tag, t) && !isAtWar(c.tag, t) ? '<span class="chip ally">Ally</span>' : '',
      c.guarantees.includes(t) ? '<span class="chip good">Guaranteed</span>' : '', c.naps.includes(t) ? '<span class="chip">Pact</span>' : '', c.wargoals[t] ? '<span class="chip warn">War goal</span>' : '',
      c.justify[t] ? `<span class="chip warn">Justifying ${c.justify[t]}d</span>` : '', G.c[t].faction ? `<span class="chip">${G.c[t].faction}</span>` : ''].join(' ');
    let detail = '';
    const t = UI.diplo && exists(UI.diplo) ? UI.diplo : null;
    if (t) {
      const o = G.c[t], e = o.eco || {};
      const divs = Object.values(G.divs).filter(d => d.owner === t).length;
      const myF = factionOf(c.tag), theirF = factionOf(t);
      const btn = (a, label, ok, why) => `<button class="btn" data-a="${a}" data-t="${t}" ${ok ? '' : 'disabled'} ${why && !ok ? `data-tip="${esc(why)}"` : ''}>${label}</button>`;
      const jNeed = { fascist: 0, communist: 0.2, neutral: 0.4, democratic: 0.75 }[c.ideo];
      detail = `<h3>${flagOf(t)} ${cname(t)}</h3>
        <div class="grid2">
          <div class="kv"><span>Government</span><span>${IDEOLOGIES[o.ideo].n}</span></div><div class="kv"><span>Faction</span><span>${o.faction || 'None'}</span></div>
          <div class="kv"><span>Factories</span><span class="num">${e.civ || 0}/${e.mil || 0}/${e.dock || 0}</span></div><div class="kv"><span>Divisions</span><span class="num">${divs}</span></div>
          <div class="kv"><span>Stability</span><span class="num">${pct(o.stab)}</span></div><div class="kv"><span>War support</span><span class="num">${pct(o.ws)}</span></div>
          ${atWarAny(t) ? `<div class="kv"><span>Surrender</span><span class="num">${pct(o.surrender || 0)} / ${pct(o.surrenderLimit || 0.6)}</span></div>` : ''}
        </div>
        <div class="split" style="margin-top:10px">
          ${btn('justify', `Justify war goal (${justifyCost(c, t)} PP, ${COUNTRIES[t].major ? 60 : 40} days)`, canJustify(c, t), G.tension < jNeed ? `A ${IDEOLOGIES[c.ideo].n.toLowerCase()} government needs ${Math.round(jNeed * 100)}% world tension.` : 'Needs political power, no pact, not allied and not already at war.')}
          ${btn('declare', 'Declare war', canDeclare(c.tag, t), c.naps.includes(t) ? 'You have a non-aggression pact.' : 'You need a war goal first.')}
          ${btn('guarantee', 'Guarantee (25 PP)', !c.guarantees.includes(t) && !isEnemy(c.tag, t) && c.pp >= 25 && !COUNTRIES[t].major, 'Only minor nations at peace with you.')}
          ${btn('nap', 'Offer non-aggression pact (50 PP)', !c.naps.includes(t) && !isAtWar(c.tag, t) && c.pp >= 50 && !isFriend(c.tag, t))}
          ${myF ? btn('invite', `Invite to the ${myF.name} (25 PP)`, myF.leader === c.tag && !o.faction && !isEnemy(c.tag, t) && c.pp >= 25, 'You must lead your faction and they must be outside any faction.') : btn('found', 'Found a faction', !c.faction && c.pp >= 25)}
          ${theirF && !myF ? btn('joinf', `Ask to join the ${theirF.name} (25 PP)`, theirF.leader === t && c.pp >= 25 && !enemiesOf(c.tag).some(x => theirF.members.includes(x)), 'They must lead the faction.') : ''}
          ${btn('lend', 'Send Lend-Lease', isFriend(c.tag, t) && atWarAny(t), 'Only to friends at war.')}
        </div>`;
    }
    const factions = Object.values(G.factions).map(f => `<div class="row"><div class="grow"><b>${f.name}</b> <span class="sub">led by ${cname(f.leader)}</span><div class="sub">${f.members.map(m => cname(m)).join(', ')}</div></div></div>`).join('') || '<p class="note">No factions yet.</p>';
    return `<h2>Diplomacy</h2>
      <div class="kv"><span>World tension</span><span class="num">${pct(G.tension)}</span></div>${bar(G.tension, 'bad')}
      ${detail}
      <h3>Factions</h3>${factions}
      <h3>Nations</h3>${list.map(o => `<div class="row click ${UI.diplo === o ? 'sel' : ''}" data-a="diplo" data-t="${o}">${flagOf(o)}<div class="grow">${cname(o)} <span class="sub">${IDEOLOGIES[G.c[o].ideo].n}</span></div>${chips(o)}</div>`).join('')}`;
  },

  construction() {
    const c = P(), e = c.eco;
    const types = ['civ', 'mil', 'dock', 'infra', 'fort'].concat(c.techs.synth ? ['ref'] : []);
    const tabs = types.map(t => `<button class="${UI.buildType === t ? 'on' : ''}" data-a="btype" data-t="${t}">${BUILD[t].n}</button>`).join('');
    let states = ownStates(c);
    const bt = UI.buildType;
    if (bt === 'fort') states = states.concat(ownStates(c).length ? [] : []);
    states = states.map(i => ({ i, free: slotsOf(i) - usedSlots(i), ok: canBuild(c, bt, i) }));
    states.sort((a, b) => (b.ok - a.ok) || (bt === 'infra' ? G.st[a.i].infra - G.st[b.i].infra : b.free - a.free) || M.states[a.i].name.localeCompare(M.states[b.i].name));
    const shown = UI.showAllStates ? states : states.slice(0, 25);
    const rows = shown.map(({ i, free, ok }) => {
      const st = G.st[i];
      return `<div class="row ${UI.selState === i ? 'sel' : ''}"><div class="grow click" data-a="selstate" data-s="${i}"><div>${esc(M.states[i].name)}</div><div class="sub">slots ${usedSlots(i)}/${slotsOf(i)} · infra ${st.infra} · forts ${st.fort} · ${st.civ}C ${st.mil}M ${st.dock}D${st.ref ? ` ${st.ref}R` : ''}</div></div><button class="btn sm" data-a="build" data-s="${i}" ${ok ? '' : 'disabled'}>Build</button></div>`;
    }).join('');
    const q = c.queue.map((x, k) => `<div class="row"><div class="grow"><div>${BUILD[x.type].n} <span class="sub">${esc(M.states[x.st].name)}</span></div>${bar(x.prog / BUILD[x.type].cost, 'acc')}<div class="sub">${x.f || 0} factories · ${Math.round(x.prog / BUILD[x.type].cost * 100)}%</div></div>
      <button class="btn sm" data-a="qmove" data-k="${k}" data-d="-1" aria-label="Move up">↑</button><button class="btn sm" data-a="qmove" data-k="${k}" data-d="1" aria-label="Move down">↓</button><button class="btn sm danger" data-a="qdel" data-k="${k}" aria-label="Cancel">✕</button></div>`).join('') || '<p class="note">Nothing under construction. Idle civilian factories are wasted.</p>';
    return `<h2>Construction</h2>
      <p class="note">${e.civ} civilian factories: ${e.cg} make consumer goods, ${e.tradeOut} pay for imports, <b>${e.free}</b> build. Each project takes at most 15.</p>
      <div class="tabs">${tabs}</div>
      <p class="note">${BUILD[bt].n}: ${BUILD[bt].cost} construction points. ${bt === 'fort' ? 'Forts slow attackers and strengthen defenders.' : bt === 'infra' ? 'Infrastructure speeds movement and raises supply capacity.' : bt === 'ref' ? 'Each refinery yields 3 oil and 2 rubber.' : bt === 'dock' ? 'Coastal states only.' : 'Uses a building slot.'}</p>
      <h3>Queue</h3>${q}
      <h3>States</h3>${rows}${states.length > 25 ? `<button class="btn sm" data-a="allstates" style="margin-top:8px">${UI.showAllStates ? 'Show fewer' : `Show all ${states.length}`}</button>` : ''}`;
  },

  production() {
    const c = P(), e = c.eco;
    const used = c.lines.filter(l => !EQUIP[l.eq].dock).reduce((a, l) => a + l.f, 0), usedD = c.lines.filter(l => EQUIP[l.eq].dock).reduce((a, l) => a + l.f, 0);
    const need = reinforceNeed(c);
    const lines = c.lines.map((l, k) => {
      const E = EQUIP[l.eq], short = Object.keys(E.res).filter(r => e.ratio[r] < 0.999);
      const perDay = (l.out || 0) / E.cost;
      return `<div class="row"><div class="grow"><div>${E.n} <span class="sub">${c.eqlv[l.eq] ? 'Mk ' + c.eqlv[l.eq] : ''}</span> ${short.length ? `<span class="chip warn" data-tip="Short of ${short.join(', ')}: output reduced">${short.join(', ')}</span>` : ''}</div>
        <div class="sub">efficiency ${pct(l.eff)} of ${pct(effCap(c))} · ${perDay >= 1 ? perDay.toFixed(1) : perDay.toFixed(2)} per day${l.active < l.f ? ` · <span class="neg">${l.f - l.active} idle</span>` : ''}</div>${bar(l.eff / effCap(c), 'org')}</div>
        <button class="btn sm" data-a="lf" data-k="${k}" data-d="-1" aria-label="Fewer factories">−</button><span class="num" style="min-width:22px;text-align:center">${l.f}</span><button class="btn sm" data-a="lf" data-k="${k}" data-d="1" aria-label="More factories">+</button><button class="btn sm danger" data-a="ldel" data-k="${k}" aria-label="Remove line">✕</button></div>`;
    }).join('') || '<p class="note">No production lines.</p>';
    const avail = Object.keys(EQUIP).filter(k => c.eqlv[k] > 0 || (k === 'sup' && c.techs.sup1) || (k === 'cnv' && c.techs.dd1));
    const stock = Object.keys(EQUIP).filter(k => c.stock[k] > 0.5 || need[k]).map(k => `<tr><td>${EQUIP[k].n}</td><td class="n">${fmtN(c.stock[k])}</td><td class="n ${need[k] > c.stock[k] ? 'neg' : ''}">${need[k] ? fmtN(need[k]) : '—'}</td></tr>`).join('');
    return `<h2>Production</h2>
      <div class="grid2"><div class="kv"><span>Military factories</span><span class="num">${used}/${e.mil}</span></div><div class="kv"><span>Dockyards</span><span class="num">${usedD}/${e.dock}</span></div></div>
      <p class="note">Each factory yields up to 4.5 production per day at full efficiency; efficiency climbs while a line keeps making the same thing. Missing resources cut output.</p>
      <h3>Lines</h3>${lines}
      <div class="split" style="margin-top:8px"><select id="newline" aria-label="Equipment for new line">${avail.map(k => `<option value="${k}">${EQUIP[k].n}${EQUIP[k].dock ? ' (dockyard)' : ''}</option>`).join('')}</select><button class="btn primary" data-a="addline">Add line</button></div>
      <h3>Stockpile</h3><div class="tablewrap"><table class="t"><tr><th>Equipment</th><th class="n">Stock</th><th class="n">Front needs</th></tr>${stock}</table></div>`;
  },

  trade() {
    const c = P(), e = c.eco;
    const rows = RES.map(r => {
      const bal = e.avail[r] - e.need[r];
      return `<tr><td style="text-transform:capitalize">${r}</td><td class="n">${e.prod[r]}</td><td class="n">${e.sold[r] || 0}</td><td class="n">${e.imp[r] || 0}</td><td class="n">${e.need[r]}</td><td class="n ${bal < 0 ? 'neg' : 'pos'}">${bal > 0 ? '+' : ''}${+bal.toFixed(1)}</td><td><button class="btn sm" data-a="tres" data-r="${r}">Buy</button></td></tr>`;
    }).join('');
    let offers = '';
    if (UI.tradeRes) {
      const r = UI.tradeRes, o = marketOffers(r, c.tag);
      offers = `<h3>Sellers of ${r}</h3>` + (o.map(x => `<div class="row">${flagOf(x.seller)}<div class="grow">${cname(x.seller)} <span class="sub">${x.left} available</span></div><button class="btn sm" data-a="buy" data-s="${x.seller}" data-r="${r}" data-n="8">Buy 8 (1 factory)</button><button class="btn sm" data-a="buy" data-s="${x.seller}" data-r="${r}" data-n="${Math.min(x.left, Math.max(8, Math.ceil(e.need[r] - e.avail[r])))}">Buy ${Math.min(x.left, Math.max(8, Math.ceil(e.need[r] - e.avail[r])))}</button></div>`).join('') || '<p class="note">Nobody is selling. Wars and embargoes close markets.</p>');
    }
    const deals = G.deals.filter(d => d.buyer === c.tag || d.seller === c.tag).map(d => `<div class="row">${flagOf(d.buyer === c.tag ? d.seller : d.buyer)}<div class="grow">${d.buyer === c.tag ? 'Buying' : 'Selling'} ${d.amt} ${d.res} ${d.buyer === c.tag ? 'from' : 'to'} ${cname(d.buyer === c.tag ? d.seller : d.buyer)} <span class="sub">${d.civs} factories</span></div>${d.buyer === c.tag ? `<button class="btn sm danger" data-a="cancelDeal" data-id="${d.id}">Cancel</button>` : ''}</div>`).join('') || '<p class="note">No deals.</p>';
    return `<h2>Trade</h2>
      <p class="note">Trade law <b>${lawOf(c, 'trade').n}</b>: ${Math.round(lawOf(c, 'trade').exp * 100)}% of your resources are offered abroad. Each civilian factory buys 8 units.</p>
      <div class="tablewrap"><table class="t"><tr><th>Resource</th><th class="n">Made</th><th class="n">Sold</th><th class="n">Bought</th><th class="n">Used</th><th class="n">Balance</th><th></th></tr>${rows}</table></div>
      ${offers}<h3>Deals</h3>${deals}`;
  },

  recruit() {
    const c = P();
    const mp = mpFree(c);
    const train = c.training.map(q => { const t = tplById(c, q.tpl); return `<div class="row"><div class="grow"><div>${esc(t ? t.n : 'Division')}</div>${bar(1 - q.days / q.total, 'acc')}<div class="sub">${q.days} days left</div></div><button class="btn sm danger" data-a="untrain" data-id="${q.id}">Cancel</button></div>`; }).join('') || '<p class="note">No divisions in training.</p>';
    const tpls = c.templates.map(t => {
      const s = tplStats(c, t.id), used = Object.values(G.divs).filter(d => d.owner === c.tag && d.tpl === t.id).length;
      let ready = 1; for (const k in s.eq) ready = Math.min(ready, c.stock[k] / s.eq[k]);
      return `<div class="row"><div class="grow"><div>${esc(t.n)} <span class="sub">width ${s.w} · ${used} fielded</span></div><div class="sub">attack ${Math.round(s.sa)}/${Math.round(s.ha)} · defense ${Math.round(s.def)} · breakthrough ${Math.round(s.bt)} · org ${Math.round(s.org)} · ${s.spd.toFixed(0)} km/h · ${fmtN(s.mp)} men</div>
        <div class="sub">equipment on hand for ${ready >= 1 ? Math.floor(ready) + ' divisions' : pct(ready) + ' of one'}</div></div>
        <div class="stack"><button class="btn sm primary" data-a="train" data-id="${t.id}" data-n="1" ${mp >= s.mp ? '' : 'disabled'}>Train</button><button class="btn sm" data-a="train" data-id="${t.id}" data-n="5" ${mp >= s.mp * 5 ? '' : 'disabled'}>×5</button></div>
        <div class="stack"><button class="btn sm" data-a="tedit" data-id="${t.id}">Edit</button><button class="btn sm" data-a="tcopy" data-id="${t.id}">Copy</button></div></div>`;
    }).join('');
    let des = '';
    if (UI.tplEdit) {
      const T = UI.tplEdit, s = calcStats(c, T.bats, T.sup);
      const counts = {}; for (const b of T.bats) counts[b] = (counts[b] || 0) + 1;
      des = `<h3>Division designer</h3><div class="designer">
        <input type="text" id="tplname" value="${esc(T.n)}" aria-label="Template name" style="width:100%;margin-bottom:8px">
        <div class="bats">${Object.keys(BATS).filter(b => batAllowed(c, b)).map(b => `<span>${BATS[b].n} <span class="sub">w${BATS[b].w}</span></span><button class="btn sm" data-a="tbat" data-b="${b}" data-d="-1" aria-label="Remove ${BATS[b].n}">−</button><span class="num">${counts[b] || 0}</span><button class="btn sm" data-a="tbat" data-b="${b}" data-d="1" aria-label="Add ${BATS[b].n}">+</button>`).join('')}</div>
        <h3>Support companies (max 5)</h3><div class="split">${Object.keys(SUPPORT).filter(k => supAllowed(c, k)).map(k => `<button class="btn sm ${T.sup.includes(k) ? 'primary' : ''}" data-a="tsup" data-k="${k}">${SUPPORT[k].n}</button>`).join('')}</div>
        <h3>Statistics</h3><div class="grid2">
          ${[['Combat width', s.w], ['Organization', s.org.toFixed(1)], ['HP', s.hp.toFixed(0)], ['Soft attack', s.sa.toFixed(1)], ['Hard attack', s.ha.toFixed(1)], ['Defense', s.def.toFixed(1)], ['Breakthrough', s.bt.toFixed(1)], ['Armor', s.arm.toFixed(1)], ['Piercing', s.ap.toFixed(1)], ['Hardness', pct(s.hard)], ['Speed', s.spd.toFixed(1) + ' km/h'], ['Supply use', s.sup.toFixed(2)], ['Manpower', fmtN(s.mp)], ['Production cost', s.cost.toFixed(0)]].map(([k, v]) => `<div class="kv"><span>${k}</span><span class="num">${v}</span></div>`).join('')}
        </div><p class="note">${s.w > 40 ? '<span class="neg">Wider than 40: hard to fit into combat width.</span> ' : ''}Equipment: ${Object.entries(s.eq).map(([k, v]) => `${v} ${EQUIP[k].s}`).join(', ')}</p>
        <div class="split"><button class="btn primary" data-a="tsave" ${T.bats.length ? '' : 'disabled'}>Save template</button><button class="btn" data-a="tcancel">Cancel</button></div></div>`;
    }
    return `<h2>Recruit and Deploy</h2>
      <div class="grid2"><div class="kv"><span>Manpower available</span><span class="num">${fmtN(mp)}</span></div><div class="kv"><span>Divisions fielded</span><span class="num">${Object.values(G.divs).filter(d => d.owner === c.tag).length}</span></div></div>
      <p class="note">Training takes ${Math.round(60 * (1 + (c.mods.training || 0)))} days. Divisions deploy at the capital with whatever equipment is in the stockpile, then refill over time.</p>
      <h3>Training</h3>${train}<h3>Templates</h3>${tpls}<button class="btn" data-a="tnew" style="margin-top:8px">New template</button>${des}`;
  },

  armies() {
    const c = P();
    const mine = Object.values(G.divs).filter(d => d.owner === c.tag);
    const unassigned = mine.filter(d => !d.army || !G.armies[d.army]).length;
    const targets = [['*', 'All enemies']].concat(enemiesOf(c.tag).map(t => [t, cname(t)])).concat(Object.keys(c.wargoals).filter(t => c.wargoals[t] && exists(t) && !isAtWar(c.tag, t)).map(t => [t, cname(t) + ' (war goal)']));
    const free = freeGenerals(c);
    const genTxt = g => g ? `${esc(g.n)} <span class="chip">skill ${g.skill}</span> ${g.traits.map(t => `<span class="chip good" data-tip="${esc(TRAITS[t].d)}">${TRAITS[t].n}</span>`).join(' ')}` : '<span class="sub">No commander</span>';
    const armies = Object.values(G.armies).filter(a => a.owner === c.tag).map(a => {
      const ds = a.divs.map(id => G.divs[id]).filter(Boolean);
      const str = ds.length ? ds.reduce((s, d) => s + d.str, 0) / ds.length : 0, org = ds.length ? ds.reduce((s, d) => s + d.org / Math.max(1, divStats(d).org), 0) / ds.length : 0;
      const g = (c.gens || []).find(x => x.id === a.gen);
      const obj = a.objective != null && M.hexes[a.objective] ? M.states[M.hexes[a.objective].st].name : null;
      return `<div class="army">
        <div class="split" style="justify-content:space-between"><b>${esc(a.n)}</b><span class="sub">${ds.length} divisions</span></div>
        <div class="split" style="margin:4px 0"><span class="sub">strength</span>${bar(str)}<span class="sub">organization</span>${bar(org, 'org')}</div>
        <div class="row" style="border:0"><div class="grow">${genTxt(g)}${g ? `<div class="sub">${g.xp.toFixed(0)}/${120 * g.skill} experience</div>` : ''}</div>
          <select data-a="agen" data-id="${a.id}" aria-label="Commander"><option value="">${g ? 'Replace…' : 'Assign…'}</option>${free.map(x => `<option value="${x.id}">${esc(x.n)} (skill ${x.skill}, ${TRAITS[x.traits[0]].n})</option>`).join('')}</select></div>
        <div class="split"><select data-a="atarget" data-id="${a.id}" aria-label="Front">${targets.map(([v, n]) => `<option value="${v}" ${a.target === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
          <div class="tabs" style="margin:0">${[['manual', 'Manual'], ['hold', 'Hold'], ['attack', 'Attack'], ['aggressive', 'All-out']].map(([m, n]) => `<button class="${a.mode === m ? 'on' : ''}" data-a="amode" data-id="${a.id}" data-m="${m}">${n}</button>`).join('')}</div></div>
        <div class="split" style="margin-top:6px"><span class="sub">Objective: <b>${obj ? esc(obj) : 'none'}</b></span><button class="btn sm ${UI.objectivePick === a.id ? 'primary' : ''}" data-a="aobj" data-id="${a.id}">${UI.objectivePick === a.id ? 'Click the map…' : 'Set objective'}</button>${obj ? `<button class="btn sm" data-a="aobjclear" data-id="${a.id}">Clear</button>` : ''}</div>
        <div class="split" style="margin-top:6px"><button class="btn sm" data-a="asel" data-id="${a.id}">Select</button><button class="btn sm" data-a="aadd" data-id="${a.id}" ${UI.sel.length ? '' : 'disabled'}>Add selected</button><button class="btn sm danger" data-a="adel" data-id="${a.id}">Disband</button></div>
      </div>`;
    }).join('') || '<p class="note">No armies. Select divisions on the map (click a stack, or shift-drag a box) and group them.</p>';
    const pool = (c.gens || []).map(g => `<div class="row"><div class="grow">${genTxt(g)}</div><span class="sub">${free.includes(g) ? 'available' : 'in command'}</span></div>`).join('');
    return `<h2>Armies</h2>
      <p class="note"><b>Hold</b> spreads the army along the front against the chosen enemy. <b>Attack</b> also strikes wherever the odds favour you; <b>All-out</b> attacks at even odds. Give an army an <b>objective</b> to draw a battle plan: it concentrates its spearheads toward that province and accepts worse odds to advance on it. <b>Manual</b> leaves orders to you (right-click to move or attack).</p>
      <div class="split"><button class="btn primary" data-a="anew" ${UI.sel.length ? '' : 'disabled'}>New army from ${UI.sel.length} selected</button><button class="btn" data-a="selfree" ${unassigned ? '' : 'disabled'}>Select ${unassigned} unassigned</button><button class="btn" data-a="selall">Select all ${mine.length}</button></div>
      <h3>Armies</h3><div class="stack">${armies}</div>
      <h3>Commanders</h3><p class="note">Commanders give their army bonuses from skill and traits, and gain experience in battle.</p>${pool}`;
  },

  air() {
    const c = P();
    const regs = M.regions.filter(r => r.hexes.some(h => isFriend(c.tag, G.ctl[h]))).sort((a, b) => a.name.localeCompare(b.name));
    const opts = sel => regs.map(r => `<option value="${r.id}" ${r.id === sel ? 'selected' : ''}>${esc(r.name)}</option>`).join('');
    const wings = Object.values(G.wings).filter(w => w.owner === c.tag).map(w => `<div class="row"><div class="grow"><div>${EQUIP[w.type].n} <span class="sub">Mk ${c.eqlv[w.type] || 1} · ${w.n}/${w.max} planes</span></div>
        <div class="split" style="margin-top:4px"><select data-a="wreg" data-id="${w.id}" aria-label="Region">${opts(w.region)}</select><select data-a="wmis" data-id="${w.id}" aria-label="Mission">${[['sup', 'Air superiority', 'ftr'], ['cas', 'Close air support', 'cas tac'], ['bomb', 'Bomb industry', 'tac'], ['idle', 'Stand down', 'ftr cas tac']].filter(m => m[2].includes(w.type)).map(([m, n]) => `<option value="${m}" ${w.mission === m ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <span class="sub">${G.airSup[w.region] && G.airSup[w.region][c.tag] != null ? 'superiority ' + pct(G.airSup[w.region][c.tag]) : ''}</span></div></div><button class="btn sm danger" data-a="wdel" data-id="${w.id}">Disband</button></div>`).join('') || '<p class="note">No air wings.</p>';
    const capReg = M.states[c.capital] ? M.states[c.capital].region : (regs[0] || {}).id;
    return `<h2>Air Force</h2>
      <p class="note">Fighters fight for air superiority over a region; whoever holds it gets a ground-combat bonus and slows enemy movement. Close support adds damage to battles in the region. Bombers wreck enemy factories. Switch to the Air map mode to see superiority.</p>
      <div class="grid2">${['ftr', 'cas', 'tac'].map(k => `<div class="kv"><span>${EQUIP[k].n} in stock</span><span class="num">${Math.floor(c.stock[k])}</span></div>`).join('')}</div>
      <h3>New wing</h3><div class="split"><select id="wtype" aria-label="Plane type">${['ftr', 'cas', 'tac'].filter(k => c.eqlv[k]).map(k => `<option value="${k}">${EQUIP[k].n}</option>`).join('')}</select><select id="wreg" aria-label="Region">${opts(capReg)}</select><button class="btn primary" data-a="wnew">Form wing</button></div>
      <h3>Wings</h3>${wings}`;
  },

  navy() {
    const c = P();
    const zones = M.seas.map(s => s);
    const fleets = Object.values(G.fleets).filter(f => f.owner === c.tag).map(f => `<div class="row"><div class="grow"><div><b>${esc(f.n)}</b> <span class="sub">${f.ships.bb} BB · ${f.ships.cl} CL · ${f.ships.dd} DD · ${f.ships.ss} SS · power ${Math.round(fleetPow(f))}</span></div>
        <div class="split" style="margin-top:4px"><select data-a="fzone" data-id="${f.id}" aria-label="Sea zone">${zones.map(z => `<option value="${z.id}" ${z.id === f.zone ? 'selected' : ''}>${z.name}</option>`).join('')}</select><select data-a="fmis" data-id="${f.id}" aria-label="Mission">${[['patrol', 'Patrol and fight'], ['raid', 'Raid convoys'], ['idle', 'Stay in port']].map(([m, n]) => `<option value="${m}" ${f.mission === m ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <span class="sub">control ${pct(navSupOf(c.tag, f.zone))}</span></div></div>${f.ships.ss && f.ships.dd + f.ships.cl + f.ships.bb ? `<button class="btn sm" data-a="fsplit" data-id="${f.id}">Split subs</button>` : ''}</div>`).join('') || '<p class="note">No fleets.</p>';
    const inv = Object.values(G.invasions).filter(v => v.owner === c.tag).map(v => `<div class="row"><div class="grow">${v.divs.length} divisions → ${esc(M.states[M.hexes[v.target].st].name)} <span class="sub">${v.phase === 'prep' ? `preparing, ${v.prep} days${v.wait ? ' (waiting for naval control)' : ''}` : 'at sea'}</span></div><button class="btn sm danger" data-a="invcancel" data-id="${v.id}">Cancel</button></div>`).join('');
    return `<h2>Navy</h2>
      <div class="grid2"><div class="kv"><span>Convoys</span><span class="num">${Math.floor(c.stock.cnv)}</span></div><div class="kv"><span>Needed overseas</span><span class="num">${c.convNeed || 0}</span></div></div>
      <p class="note">Patrolling fleets fight enemy fleets in the same zone and give naval control. Troopships and supply only cross zones where the enemy holds less than 60% control. Submarines on raids sink enemy convoys.</p>
      <h3>Fleets</h3>${fleets}
      <h3>Naval invasion</h3><p class="note">Select up to ${invasionLimit(c)} divisions standing in a friendly coastal province, then pick an enemy coastal province. Landings take 10 days to prepare, need 45% naval control and suffer a heavy penalty against defenders.</p>
      <button class="btn primary" data-a="invpick" ${UI.sel.length ? '' : 'disabled'}>${UI.invasionPick ? 'Click a landing site…' : `Plan invasion with ${UI.sel.length} selected`}</button>${inv}`;
  },

  ledger() {
    const c = P();
    const wars = enemiesOf(c.tag).map(t => `<div class="row">${flagOf(t)}<div class="grow">${cname(t)}<div class="split"><span class="sub">surrender</span>${bar((G.c[t].surrender || 0) / (G.c[t].surrenderLimit || 0.7), 'bad')}<span class="num sub">${pct(G.c[t].surrender || 0)}</span></div></div></div>`).join('') || '<p class="note">At peace.</p>';
    const tags = Object.keys(G.c).filter(exists).sort((a, b) => ((G.c[b].eco || {}).mil || 0) - ((G.c[a].eco || {}).mil || 0)).slice(0, 16);
    const divCount = {}, planes = {}, ships = {};
    for (const id in G.divs) divCount[G.divs[id].owner] = (divCount[G.divs[id].owner] || 0) + 1;
    for (const id in G.wings) planes[G.wings[id].owner] = (planes[G.wings[id].owner] || 0) + G.wings[id].n;
    for (const id in G.fleets) { const f = G.fleets[id]; ships[f.owner] = (ships[f.owner] || 0) + f.ships.dd + f.ships.cl + f.ships.bb + f.ships.ss; }
    const rows = tags.map(t => { const o = G.c[t], e = o.eco || {}; return `<tr><td>${flagOf(t)} ${cname(t)}</td><td class="n">${e.civ || 0}</td><td class="n">${e.mil || 0}</td><td class="n">${divCount[t] || 0}</td><td class="n">${planes[t] || 0}</td><td class="n">${ships[t] || 0}</td><td class="n">${fmtN(o.stats.casualties)}</td></tr>`; }).join('');
    const fallen = Object.keys(G.c).filter(t => !G.c[t].alive).map(cname).join(', ') || 'None';
    return `<h2>Ledger</h2>
      <div class="grid2"><div class="kv"><span>Our casualties</span><span class="num">${fmtN(c.stats.casualties)}</span></div><div class="kv"><span>Divisions lost</span><span class="num">${c.stats.lostDivs}</span></div><div class="kv"><span>Enemy divisions destroyed</span><span class="num">${c.stats.killedDivs}</span></div><div class="kv"><span>Equipment produced</span><span class="num">${fmtN(c.stats.built)}</span></div></div>
      <h3>Our wars</h3>${wars}
      <h3>Great powers</h3><div class="tablewrap"><table class="t"><tr><th>Nation</th><th class="n">Civ</th><th class="n">Mil</th><th class="n">Div</th><th class="n">Air</th><th class="n">Ships</th><th class="n">Losses</th></tr>${rows}</table></div>
      <h3>Fallen nations</h3><p class="note">${fallen}</p>
      <h3>Dispatches</h3>${G.log.slice(0, 40).map(l => `<div class="row"><span class="num sub" style="min-width:86px">${fmtDate(l.d)}</span><div class="grow">${esc(l.m)}</div></div>`).join('')}`;
  },

  menu() {
    const slots = [1, 2, 3].map(s => { const m = saveMeta(s); return `<div class="row"><div class="grow">Slot ${s} <span class="sub">${m ? `${cname(m.player)}, ${fmtDate(m.day)}` : 'empty'}</span></div><button class="btn sm" data-a="save" data-s="${s}">Save</button><button class="btn sm" data-a="load" data-s="${s}" ${m ? '' : 'disabled'}>Load</button></div>`; }).join('');
    const auto = saveMeta('auto');
    return `<h2>Menu</h2>
      <h3>Saved games</h3>${slots}<div class="row"><div class="grow">Autosave <span class="sub">${auto ? `${cname(auto.player)}, ${fmtDate(auto.day)}` : 'none yet'} · first of each month</span></div><button class="btn sm" data-a="load" data-s="auto" ${auto ? '' : 'disabled'}>Load</button></div>
      <p class="note">Saves live in this browser only.</p>
      <h3>Game</h3><div class="split"><button class="btn" data-a="newgame">New game</button></div>
      <h3>Controls</h3>
      <div class="note">Drag to pan, wheel or pinch to zoom. Click a stack to select it, shift-click to add, shift-drag to box-select. Right-click a province to move or attack. Space pauses, 1–5 set speed, Q–O open the screens, F1–F6 switch map modes, Esc closes.</div>
      <h3>About</h3><p class="note">An original grand-strategy game on a hex map of Europe, 1936–1945: directives, research, laws, construction, production lines with efficiency, resources and trade, division design, supply, combat width, organization and entrenchment, fronts, air superiority, navies and amphibious invasions. Everything here, from names to numbers, is this game's own.</p>`;
  },
};

// ---------- overlays ----------
const OVERLAYS = {
  focus() {
    const c = P(), tree = treeOf(c.tag), W = 176, H = 100;
    const cls = f => c.done[f.id] != null ? 'done' : (c.focus && c.focus.id === f.id) ? 'active' : focusAvailable(c, f, false) ? 'avail' : (f.req && !f.req.every(r => c.done[r] != null)) ? 'locked' : 'blocked';
    const maxX = Math.max(...tree.map(f => f.x)) + 1, maxY = Math.max(...tree.map(f => f.y)) + 1;
    const lines = tree.flatMap(f => (f.req || []).map(r => { const p = tree.find(x => x.id === r); if (!p) return ''; const x1 = p.x * W + 78, y1 = p.y * H + 62, x2 = f.x * W + 78, y2 = f.y * H; return `<path d="M${x1} ${y1} V${(y1 + y2) / 2} H${x2} V${y2}" stroke="${c.done[r] != null ? '#5d8a52' : '#3b4c58'}" stroke-width="2" fill="none"/>`; })).join('');
    const nodes = tree.map(f => {
      const k = cls(f), days = f.d || 70;
      const tip = `<b>${esc(f.n)}</b> · ${days} days<ul>${f.eff.map(e => `<li>${effText(e)}</li>`).join('')}</ul>${f.cond && !f.cond(c) ? '<div class="neg">Conditions not met right now.</div>' : ''}${f.minDate ? `<div class="sub">History: ${fmtDate(dayOf(f.minDate))}</div>` : ''}`;
      const prog = c.focus && c.focus.id === f.id ? bar(c.focus.prog / c.focus.days, 'acc') : '';
      return `<button class="fnode ${k}" style="left:${f.x * W}px;top:${f.y * H}px" data-a="focus" data-id="${f.id}" data-tip="${esc(tip)}"><b>${esc(f.n)}</b><small>${k === 'done' ? 'Completed' : k === 'active' ? `${c.focus.days - c.focus.prog} days left` : days + ' days'}</small>${prog}</button>`;
    }).join('');
    const cur = c.focus ? focusById(c.tag, c.focus.id) : null;
    return `<div class="ov-head"><h2>National Directives</h2><span class="sub">${cur ? `Pursuing <b>${esc(cur.n)}</b>: ${c.focus.days - c.focus.prog} days left` : '<span class="neg">No directive selected</span>'}</span>${cur ? '<button class="btn sm danger" data-a="unfocus">Abandon</button>' : ''}<button class="x" data-a="close" aria-label="Close">✕</button></div>
      <div class="ov-body"><div class="tree" style="width:${maxX * W}px;height:${maxY * H}px"><svg width="${maxX * W}" height="${maxY * H}">${lines}</svg>${nodes}</div></div>`;
  },
  research() {
    const c = P(), y = curYear();
    while (c.research.length < c.rslots) c.research.push(null);
    const rate = (t, bonus) => { const ahead = t.year - y; const tm = ahead > 0 ? 1 / (1 + ahead) : Math.min(2, 1 - ahead * 0.15); return (1 + (c.mods.research || 0)) * (1 + (bonus || 0)) * tm; };
    const slots = c.research.slice(0, c.rslots).map((r, i) => {
      if (!r) return `<button class="rslot ${UI.rsel === i ? 'sel' : ''}" data-a="rslot" data-i="${i}"><b>Slot ${i + 1}</b><div class="neg">Idle — pick a technology</div></button>`;
      const t = TECHS[r.id], days = Math.ceil((t.cost - r.prog) / rate(t, r.bonus));
      return `<button class="rslot ${UI.rsel === i ? 'sel' : ''}" data-a="rslot" data-i="${i}"><b>${esc(t.n)}</b>${bar(r.prog / t.cost, 'acc')}<div class="sub">${days} days${r.bonus ? ` · +${Math.round(r.bonus * 100)}% bonus` : ''}</div></button>`;
    }).join('');
    const bon = c.rbonus.map(b => `<span class="chip good">${Math.round(b.pct * 100)}% ${TECH_CATS[b.cat]} ×${b.uses}</span>`).join(' ');
    const cols = Object.keys(TECH_CATS).map(cat => {
      const ts = Object.values(TECHS).filter(t => t.cat === cat).sort((a, b) => a.year - b.year || a.cost - b.cost);
      return `<div class="rcol"><h5>${TECH_CATS[cat]}</h5>${ts.map(t => {
        const done = c.techs[t.id] != null, resn = c.research.some(r => r && r.id === t.id), ex = t.eff.ex && t.eff.ex.some(x => c.techs[x]), av = techAvailable(c, t.id);
        const k = done ? 'done' : resn ? 'res' : ex ? 'ex' : av ? (t.year > y + 0.5 ? 'ahead' : '') : 'lock';
        const fx = [t.eff.eq ? `Equipment: ${Object.entries(t.eff.eq).map(([e, l]) => `${EQUIP[e].n} Mk ${l}`).join(', ')}` : '', t.eff.mods ? modsText(t.eff.mods) : '', Object.values(BATS).filter(b => b.tech === t.id).map(b => `Unlocks ${b.n}`).join(', '), Object.values(SUPPORT).filter(b => b.tech === t.id).map(b => `Unlocks ${b.n}`).join(', '), t.eff.ex ? `Excludes ${t.eff.ex.map(x => TECHS[x].n).join(', ')}` : ''].filter(Boolean).join('<br>');
        const tip = `<b>${esc(t.n)}</b> (${t.year})<br>${fx || 'Prerequisite for later technology.'}${!done && av ? `<br><span class="sub">About ${Math.ceil(t.cost / rate(t, 0))} days${t.year > y ? ' — ahead of time penalty' : ''}</span>` : ''}${t.req.length ? `<br><span class="sub">Requires ${t.req.map(x => TECHS[x].n).join(', ')}</span>` : ''}`;
        return `<button class="tech ${k}" data-a="tech" data-id="${t.id}" data-tip="${esc(tip)}">${esc(t.n)}<small>${t.year}</small></button>`;
      }).join('')}</div>`;
    }).join('');
    return `<div class="ov-head"><h2>Research</h2><span class="sub">${Math.round((c.mods.research || 0) * 100)}% research speed bonus</span> ${bon}<button class="x" data-a="close" aria-label="Close">✕</button></div>
      <div class="ov-body"><div class="rslots">${slots}</div><p class="note">Choose a slot, then a technology. Researching ahead of its year costs extra time; catching up on old techs is faster.</p><div class="rcols">${cols}</div></div>`;
  },
};

// ---------- inspector ----------
function renderInfo() {
  const el = $('#info');
  let html = '';
  const c = P();
  UI.sel = UI.sel.filter(id => G.divs[id]);
  if (UI.sel.length) {
    const ds = UI.sel.map(id => G.divs[id]);
    const status = d => d.retreat ? '<span class="neg">retreating</span>' : !M.hexes[d.hex].land ? 'at sea' : d.inv && G.invasions[d.inv] ? 'invasion' : d.move ? (d.move.att ? '<span class="neg">attacking</span>' : 'moving') : `dug in ${d.ent.toFixed(1)}`;
    const avg = f => ds.reduce((t, d) => t + f(d), 0) / ds.length;
    const groups = {}; for (const d of ds) { const t = tplById(G.c[d.owner], d.tpl); const k = t ? t.n : 'Division'; groups[k] = (groups[k] || 0) + 1; }
    const counts = { attacking: 0, moving: 0, retreating: 0, 'at sea': 0, holding: 0 };
    for (const d of ds) counts[d.retreat ? 'retreating' : !M.hexes[d.hex].land ? 'at sea' : d.move ? (d.move.att ? 'attacking' : 'moving') : 'holding']++;
    const armies = [...new Set(ds.map(d => d.army).filter(a => a && G.armies[a]))].map(a => G.armies[a].n);
    const tot = k => Math.round(ds.reduce((t, d) => t + divStats(d)[k] * d.str, 0));
    const lowSup = ds.filter(d => d.sup < 0.35).length;
    html = `<h4>${ds.length} division${ds.length > 1 ? 's' : ''}</h4>
      <div class="sub">${Object.entries(groups).map(([n, k]) => `${k}× ${esc(n)}`).join(' · ')}${armies.length ? ` · ${armies.map(esc).join(', ')}` : ''}</div>
      <div class="grid2" style="margin:8px 0">
        <div><div class="kv"><span>Strength</span><span class="num">${pct(avg(d => d.str))}</span></div>${bar(avg(d => d.str))}</div>
        <div><div class="kv"><span>Organization</span><span class="num">${pct(avg(d => d.org / Math.max(1, divStats(d).org)))}</span></div>${bar(avg(d => d.org / Math.max(1, divStats(d).org)), 'org')}</div>
        <div class="kv"><span>Soft attack</span><span class="num">${tot('sa')}</span></div><div class="kv"><span>Defense</span><span class="num">${tot('def')}</span></div>
        <div class="kv"><span>Supply</span><span class="num ${lowSup ? 'neg' : ''}">${pct(avg(d => d.sup))}</span></div><div class="kv"><span>Experience</span><span class="num">${pct(avg(d => d.exp))}</span></div>
      </div>
      <div class="split">${Object.entries(counts).filter(([, n]) => n).map(([k, n]) => `<span class="chip ${k === 'attacking' || k === 'retreating' ? 'war' : ''}">${n} ${k}</span>`).join('')}${lowSup ? `<span class="chip warn">${lowSup} low supply</span>` : ''}</div>
      <details style="margin-top:6px"><summary class="sub" style="cursor:pointer">Divisions</summary>${ds.slice(0, 40).map(d => `<div class="row click" data-a="seldiv" data-id="${d.id}"><div class="grow"><div>${esc(d.name)}</div><div class="sub">${esc(M.states[M.hexes[d.hex].st] ? M.states[M.hexes[d.hex].st].name : M.seas[M.hexes[d.hex].sea].name)} · ${status(d)}</div></div>${bar(d.str)}</div>`).join('')}</details>
      <p class="note">Right-click a province to move or attack. A dashed line previews the route and arrival time.</p>
      <div class="split"><button class="btn sm" data-a="halt">Halt</button><button class="btn sm" data-a="open" data-p="armies">Armies…</button><button class="btn sm" data-a="invpick">Naval invasion</button><button class="btn sm" data-a="desel">Deselect</button></div>`;
  } else if (UI.selBattle != null && G.battles[UI.selBattle]) {
    const b = G.battles[UI.selBattle], H = M.hexes[b.h];
    const side = (ids, cls) => ids.map(id => G.divs[id]).filter(Boolean).map(d => `<div class="row">${flagOf(d.owner)}<div class="grow"><div class="sub">${esc(d.name)}</div><div class="split">${bar(d.str)}${bar(d.org / Math.max(1, divStats(d).org), 'org')}</div></div></div>`).join('');
    html = `<h4>Battle of ${esc(M.states[H.st].name)}</h4><div class="sub">${TERRAIN[H.ter].n} · width ${b.width} · fort ${G.st[H.st].fort}${weather(b.h) ? ' · ' + weather(b.h) : ''}</div>
      <div class="split" style="margin:6px 0"><span class="sub">attacker</span>${bar(b.aOrg)}<span class="sub">defender</span>${bar(b.dOrg, 'org')}</div>
      <h3 style="font-size:11px;color:var(--muted)">Attacking — ${cname(b.attTag)}</h3>${side(b.att)}<h3 style="font-size:11px;color:var(--muted)">Defending — ${cname(b.defTag)}</h3>${side(b.def)}`;
  } else if (UI.selHex >= 0) {
    const H = M.hexes[UI.selHex];
    if (H.land) {
      const st = G.st[H.st], S = M.states[H.st], owner = st.owner, ctl = G.ctl[H.i];
      const res = parseResCached(S), resTxt = Object.entries(res).map(([k, v]) => `${v} ${k}`).join(', ') || 'none';
      const f = SUPF[G.player], sv = f && isFriend(G.player, ctl) ? (f.cost[H.i] < 1e9 ? clamp(1.1 - f.cost[H.i] * 0.02, 0.25, 1) : 0) : null;
      const here = (HEXDIVS[H.i] || []);
      const own = owner === G.player && ctl === G.player;
      html = `<h4>${flagOf(owner)} ${esc(S.name)}</h4>
        <div class="sub">${cname(owner)}${ctl !== owner ? ` · occupied by ${cname(ctl)}` : ''}${st.cores.includes(owner) ? '' : ' · not a core state'}</div>
        <div class="grid2" style="margin-top:8px">
          <div class="kv"><span>Terrain</span><span>${TERRAIN[H.ter].n}</span></div><div class="kv"><span>Victory points</span><span class="num">${S.seed === H.i ? (S.def[10] || 0) : '—'}</span></div>
          <div class="kv"><span>Infrastructure</span><span class="num">${st.infra}</span></div><div class="kv"><span>Fortifications</span><span class="num">${st.fort}</span></div>
          <div class="kv"><span>Factories</span><span class="num">${st.civ}C ${st.mil}M ${st.dock}D</span></div><div class="kv"><span>Slots</span><span class="num">${usedSlots(H.st)}/${slotsOf(H.st)}</span></div>
          <div class="kv"><span>Population</span><span class="num">${S.def[4]}M</span></div><div class="kv"><span>Supply</span><span class="num">${sv == null ? '—' : pct(sv)}</span></div>
        </div>
        <div class="kv" style="margin-top:4px"><span>Resources</span><span>${resTxt}</span></div>
        <div class="kv"><span>Air region</span><span>${esc(M.regions[H.air].name)}${G.airSup[H.air] && G.airSup[H.air][G.player] != null ? ' · ' + pct(G.airSup[H.air][G.player]) : ''}</span></div>
        ${H.rv.length ? '<div class="sub">River line: attacks across it are penalized.</div>' : ''}
        ${here.length ? `<h3 style="font-size:11px;color:var(--muted)">Divisions here</h3>${here.map(d => `<div class="row click" data-a="seldiv" data-id="${d.id}">${flagOf(d.owner)}<div class="grow sub">${esc(d.name)}</div>${bar(d.str)}</div>`).join('')}` : ''}
        ${own ? `<div class="split" style="margin-top:8px">${['civ', 'mil', 'dock', 'infra', 'fort'].map(t => `<button class="btn sm" data-a="buildhere" data-t="${t}" ${canBuild(c, t, H.st) ? '' : 'disabled'}>+ ${BUILD[t].n}</button>`).join('')}</div>` : ''}`;
    } else if (H.sea >= 0) {
      const z = M.seas[H.sea], P2 = (G.navP || {})[z.id] || {};
      html = `<h4>${esc(z.name)}</h4><div class="sub">Naval control for you: ${pct(navSupOf(G.player, z.id))}</div>${Object.entries(P2).map(([t, p]) => `<div class="row">${flagOf(t)}<div class="grow">${cname(t)}</div><span class="num">${Math.round(p)}</span></div>`).join('') || '<p class="note">No fleets patrolling.</p>'}`;
    }
  }
  el.hidden = !html;
  if (html) el.innerHTML = `<button class="x" data-a="closeinfo" aria-label="Close">✕</button>` + html;
}

// ---------- dialogs ----------
function showEvent() {
  const p = G.pending[0]; if (!p) return;
  const ev = EVENTS[p.id];
  G.paused = true;
  $('#modal').hidden = false;
  $('#modal').innerHTML = `<div class="dialog" role="dialog" aria-modal="true"><div class="eyebrow">${fmtDate(G.day)}${p.from ? ' · from ' + cname(p.from) : ''}</div><h2>${esc(ev.t)}</h2><p>${esc(ev.d)}</p><div class="opts">${ev.o.map((o, i) => `<button class="btn" data-a="evopt" data-i="${i}" data-tip="${esc(o.eff.map(effText).filter(Boolean).join('<br>') || 'No effect')}">${esc(o.n)}</button>`).join('')}</div></div>`;
}
function showGameOver() {
  UI.overShown = true; G.paused = true;
  if (G.over.type === 'end') {
    const tags = Object.keys(G.c).filter(t => exists(t)).sort((a, b) => scoreOf(b) - scoreOf(a)).slice(0, 10);
    const rank = tags.indexOf(G.player) + 1;
    $('#modal').hidden = false;
    $('#modal').innerHTML = `<div class="dialog"><div class="eyebrow">1 January 1946</div><h2>The war is over</h2><p>${exists(G.player) ? `${cname(G.player)} ends the decade ${rank ? `ranked ${rank} of the surviving powers` : 'among the survivors'}, with a score of ${scoreOf(G.player)}.` : 'Your nation did not survive the decade.'} Score counts victory points held, industry, and enemy divisions destroyed.</p>
      <div class="tablewrap"><table class="t"><tr><th>Nation</th><th class="n">Score</th><th class="n">Divisions destroyed</th><th class="n">Losses</th></tr>${tags.map(t => `<tr${t === G.player ? ' style="color:var(--accent-2)"' : ''}><td>${flagOf(t)} ${cname(t)}</td><td class="n">${scoreOf(t)}</td><td class="n">${G.c[t].stats.killedDivs}</td><td class="n">${fmtN(G.c[t].stats.casualties)}</td></tr>`).join('')}</table></div>
      <div class="split" style="margin-top:14px"><button class="btn primary" data-a="keepplaying">Keep playing</button><button class="btn" data-a="newgame">New game</button></div></div>`;
    return;
  }
  const alive = Object.keys(G.c).filter(t => exists(t) && !COUNTRIES[t].offmapOnly);
  $('#modal').hidden = false;
  $('#modal').innerHTML = `<div class="dialog"><div class="eyebrow">${fmtDate(G.day)}</div><h2>${cname(G.player)} has fallen</h2><p>Our government has capitulated. You can watch the war continue as another nation or start again.</p>
    <div class="split"><select id="observe" aria-label="Continue as">${alive.map(t => `<option value="${t}">${cname(t)}</option>`).join('')}</select><button class="btn primary" data-a="observe">Continue as this nation</button><button class="btn" data-a="newgame">New game</button></div></div>`;
}
const PITCH = {
  GER: 'Rebuild the army, tear up the old treaties and gamble on a lightning war before the coalition against you can form.',
  UK: 'An island empire with the world’s largest navy. Hold the seas, keep the Empire’s factories feeding the war, and find allies.',
  FRA: 'Behind the strongest fortifications in Europe sits a divided government. Rearm in time, or repeat history.',
  ITA: 'Ambitions in the Mediterranean, an army unready for a long war, and the question of which side to join.',
  SOV: 'Vast reserves and growing industry, crippled by the purges. Industrialize, then survive the storm from the west.',
  USA: 'The arsenal of democracy sits across the ocean. Arm the Allies, then land an army in Europe.',
  POL: 'Between two great powers that both want your land. Fortify, find allies, and hold.',
};
function showStart() {
  UI.start = UI.start || { year: 1936, tag: 'GER' };
  const S = UI.start;
  const majors = ['GER', 'UK', 'FRA', 'ITA', 'SOV', 'USA'], minors = Object.keys(COUNTRIES).filter(t => !majors.includes(t) && !(S.year === 1939 && ['AUS', 'CZE', 'ALB'].includes(t))).sort((a, b) => cname(a).localeCompare(cname(b)));
  const nb = t => `<button class="nbtn ${majors.includes(t) ? 'major' : ''} ${S.tag === t ? 'on' : ''}" data-a="spick" data-t="${t}">${flagOf(t)}${cname(t)}</button>`;
  const anySave = [1, 2, 3, 'auto'].some(s => saveMeta(s));
  $('#modal').hidden = false;
  $('#modal').innerHTML = `<div class="dialog start"><h1 class="brand">IRON MERIDIAN</h1><p class="tag">Grand strategy in Europe, 1936–1945. Choose a moment and a nation.</p>
    <div class="marks"><button class="mark ${S.year === 1936 ? 'on' : ''}" data-a="syear" data-y="1936"><b>1 January 1936</b><span>Rearmament. Three years to prepare, every crisis still ahead.</span></button>
    <button class="mark ${S.year === 1939 ? 'on' : ''}" data-a="syear" data-y="1939"><b>14 August 1939</b><span>The storm breaks. Austria and Czechoslovakia are gone, Poland is next.</span></button></div>
    <h3 style="font:600 11px var(--f-ui);letter-spacing:.12em;text-transform:uppercase;color:var(--muted)">Great powers</h3><div class="nations">${majors.map(nb).join('')}</div>
    <h3 style="font:600 11px var(--f-ui);letter-spacing:.12em;text-transform:uppercase;color:var(--muted);margin-top:12px">Other nations</h3><div class="nations">${minors.map(nb).join('')}</div>
    <div class="pitch">${flagOf(S.tag)} <b>${cname(S.tag)}</b> — ${PITCH[S.tag] || 'A smaller power in a dangerous decade. Stay out of the way of the giants, or pick the winning side.'}</div>
    <div class="split"><button class="btn primary" data-a="sgo" style="padding:8px 18px;font-size:15px">Start as ${cname(S.tag)}</button>${anySave ? '<button class="btn" data-a="open" data-p="menu" data-start="1">Load a saved game</button>' : ''}</div></div>`;
}

// ---------- actions ----------
const ACT = {
  open: el => { if (el.dataset.start) { $('#modal').hidden = true; if (!G) return; } openPanel(el.dataset.p); },
  close: () => { UI.panel = null; UI.overlay = null; $('#panel').hidden = true; $('#overlay').hidden = true; tipHide(); uiRefresh(true); },
  closeinfo: () => { UI.sel = []; UI.selHex = -1; UI.selState = -1; UI.selBattle = null; uiRefresh(true); },
  mode: el => { R.mode = el.dataset.m; markMapDirty(); renderModes(); },
  pause: () => { G.paused = !G.paused; uiRefresh(true); },
  speed: el => { G.speed = +el.dataset.s; G.paused = false; uiRefresh(true); },
  law: el => { const c = P(), cost = el.dataset.t === 'trade' ? 100 : 150; if (c.pp < cost) return; c.laws[el.dataset.t] = el.dataset.id; c.pp -= cost; computeMods(c); computeManpower(c); computeEco(c); uiRefresh(true); },
  advisor: el => { const c = P(), slot = el.dataset.slot, id = $('#adv-' + slot).value; if (c.pp < 150) return; c.advisors[slot] = id; c.pp -= 150; computeMods(c); uiRefresh(true); },
  decision: el => { if (!takeDecision(P(), el.dataset.id)) toast('That decision is not available.'); uiRefresh(true); },
  focus: el => { const c = P(), id = el.dataset.id; if (c.done[id] != null) return; if (c.focus) { toast('Finish or abandon the current directive first.'); return; } if (!startFocus(c, id)) toast('That directive is not available yet.'); uiRefresh(true); },
  unfocus: () => { P().focus = null; uiRefresh(true); },
  rslot: el => { UI.rsel = +el.dataset.i; uiRefresh(true); },
  tech: el => {
    const c = P(), id = el.dataset.id;
    if (!techAvailable(c, id)) return;
    let slot = c.research[UI.rsel] ? c.research.findIndex((r, i) => !r && i < c.rslots) : UI.rsel;
    if (slot < 0) slot = UI.rsel;
    startResearch(c, slot, id);
    const nxt = c.research.findIndex((r, i) => !r && i < c.rslots); if (nxt >= 0) UI.rsel = nxt;
    uiRefresh(true);
  },
  diplo: el => { UI.diplo = el.dataset.t; uiRefresh(true); },
  justify: el => { if (!startJustify(P(), el.dataset.t)) toast('Cannot justify a war goal right now.'); uiRefresh(true); },
  declare: el => { if (declareWar(G.player, el.dataset.t)) markMapDirty(); uiRefresh(true); },
  guarantee: el => { const c = P(); c.pp -= 25; applyEffect(c, ['guarantee', el.dataset.t]); uiRefresh(true); },
  nap: el => {
    const c = P(), t = el.dataset.t, o = G.c[t];
    c.pp -= 50;
    const accept = !o.wargoals[c.tag] && !c.wargoals[t] && !enemiesOf(t).some(e => isFriend(c.tag, e)) && Math.random() < 0.75;
    if (accept) { applyEffect(c, ['nap', t]); toast(`${cname(t)} signs a non-aggression pact.`); } else toast(`${cname(t)} rejects the pact.`);
    uiRefresh(true);
  },
  invite: el => {
    const c = P(), t = el.dataset.t, o = G.c[t];
    c.pp -= 25;
    const threatened = Object.keys(G.c).some(x => exists(x) && G.c[x].wargoals[t] && !isFriend(c.tag, x));
    if ((o.ideo === c.ideo || threatened || G.tension > 0.6) && !enemiesOf(t).some(e => isFriend(c.tag, e))) { joinFaction(t, c.faction); toast(`${cname(t)} joins the ${c.faction}.`); } else toast(`${cname(t)} declines the invitation.`);
    uiRefresh(true);
  },
  found: () => { const c = P(); c.pp -= 25; createFaction(`${cname(c.tag)} Alliance`, c.tag); uiRefresh(true); },
  joinf: el => {
    const c = P(), t = el.dataset.t, f = factionOf(t);
    c.pp -= 25;
    if (f && (G.c[t].ideo === c.ideo || enemiesOf(c.tag).some(e => isEnemy(t, e)) || G.tension > 0.7)) { joinFaction(c.tag, f.name, false); toast(`You join the ${f.name}.`); } else toast(`${cname(t)} turns down your request.`);
    uiRefresh(true);
  },
  lend: el => {
    const c = P(), T = G.c[el.dataset.t];
    for (const e of ['inf', 'sup', 'art', 'at', 'trk', 'ftr', 'lt', 'mt']) { const n = Math.floor(c.stock[e] * 0.1); c.stock[e] -= n; T.stock[e] += n; }
    toast(`Shipped 10% of our stockpiles to ${cname(T.tag)}.`); uiRefresh(true);
  },
  btype: el => { UI.buildType = el.dataset.t; uiRefresh(true); },
  allstates: () => { UI.showAllStates = !UI.showAllStates; uiRefresh(true); },
  selstate: el => { const i = +el.dataset.s; UI.selState = i; UI.selHex = M.states[i].seed; centerOn(M.states[i].seed); uiRefresh(true); },
  build: el => { if (!queueBuild(P(), UI.buildType, +el.dataset.s)) toast('No free slot there.'); uiRefresh(true); },
  buildhere: el => { if (!queueBuild(P(), el.dataset.t, M.hexes[UI.selHex].st)) toast('Cannot build that here.'); else toast(`${BUILD[el.dataset.t].n} queued.`); uiRefresh(true); },
  qmove: el => { const q = P().queue, k = +el.dataset.k, j = k + +el.dataset.d; if (j < 0 || j >= q.length) return; [q[k], q[j]] = [q[j], q[k]]; uiRefresh(true); },
  qdel: el => { P().queue.splice(+el.dataset.k, 1); uiRefresh(true); },
  lf: (el, ev) => { const c = P(), l = c.lines[+el.dataset.k], step = ev.shiftKey ? 5 : 1; l.f = clamp(l.f + step * +el.dataset.d, 0, 15); uiRefresh(true); },
  ldel: el => { P().lines.splice(+el.dataset.k, 1); uiRefresh(true); },
  addline: () => { const c = P(), eq = $('#newline').value; c.lines.push({ id: G.nextId++, eq, f: 1, eff: 0.1, prog: 0 }); uiRefresh(true); },
  tres: el => { UI.tradeRes = UI.tradeRes === el.dataset.r ? null : el.dataset.r; uiRefresh(true); },
  buy: el => { if (!addDeal(G.player, el.dataset.s, el.dataset.r, +el.dataset.n)) toast('That seller has nothing left.'); computeEco(P()); uiRefresh(true); },
  cancelDeal: el => { G.deals = G.deals.filter(d => d.id !== +el.dataset.id); computeEco(P()); uiRefresh(true); },
  train: el => { const c = P(); let n = 0; for (let k = 0; k < +el.dataset.n; k++) if (trainDivision(c, el.dataset.id)) n++; if (!n) toast('Not enough manpower.'); uiRefresh(true); },
  untrain: el => { const c = P(), q = c.training.find(x => x.id === +el.dataset.id); if (q) { c.mpUsed -= tplStats(c, q.tpl).mp; c.training.splice(c.training.indexOf(q), 1); } uiRefresh(true); },
  tnew: () => { UI.tplEdit = { id: null, n: 'New Division', bats: ['inf', 'inf', 'inf', 'inf'], sup: [] }; uiRefresh(true); },
  tedit: el => { const t = tplById(P(), el.dataset.id); UI.tplEdit = { id: t.id, n: t.n, bats: t.bats.slice(), sup: t.sup.slice() }; uiRefresh(true); },
  tcopy: el => { const t = tplById(P(), el.dataset.id); UI.tplEdit = { id: null, n: t.n + ' (copy)', bats: t.bats.slice(), sup: t.sup.slice() }; uiRefresh(true); },
  tbat: el => { const T = UI.tplEdit, b = el.dataset.b; keepName(); if (+el.dataset.d > 0) { if (T.bats.length < 25) T.bats.push(b); } else { const k = T.bats.lastIndexOf(b); if (k >= 0) T.bats.splice(k, 1); } uiRefresh(true); },
  tsup: el => { const T = UI.tplEdit, k = el.dataset.k; keepName(); if (T.sup.includes(k)) T.sup = T.sup.filter(x => x !== k); else if (T.sup.length < 5) T.sup.push(k); uiRefresh(true); },
  tsave: () => {
    const c = P(), T = UI.tplEdit; keepName();
    if (T.id) { const t = tplById(c, T.id); Object.assign(t, { n: T.n, bats: T.bats.slice(), sup: T.sup.slice() }); c.techVer++; }
    else addTemplate(c, T.n, T.bats, T.sup);
    UI.tplEdit = null; uiRefresh(true);
  },
  tcancel: () => { UI.tplEdit = null; uiRefresh(true); },
  anew: () => {
    const c = P(), id = 'a' + (G.nextId++), n = Object.values(G.armies).filter(a => a.owner === c.tag).length + 1;
    G.armies[id] = { id, owner: c.tag, n: `Army Group ${n}`, divs: [], target: enemiesOf(c.tag)[0] || Object.keys(c.wargoals).find(t => c.wargoals[t]) || '*', mode: 'hold', gen: (freeGenerals(c)[0] || {}).id || null, objective: null };
    assignToArmy(id, UI.sel); uiRefresh(true);
  },
  aadd: el => { assignToArmy(el.dataset.id, UI.sel); uiRefresh(true); },
  asel: el => { UI.sel = G.armies[el.dataset.id].divs.filter(id => G.divs[id]); uiRefresh(true); },
  adel: el => { const a = G.armies[el.dataset.id]; for (const id of a.divs) if (G.divs[id]) G.divs[id].army = null; delete G.armies[a.id]; uiRefresh(true); },
  amode: el => { G.armies[el.dataset.id].mode = el.dataset.m; uiRefresh(true); },
  agen: el => { if (el.value) G.armies[el.dataset.id].gen = el.value; uiRefresh(true); },
  aobj: el => { UI.objectivePick = UI.objectivePick === el.dataset.id ? null : el.dataset.id; $('#map').classList.toggle('target', UI.objectivePick != null); if (UI.objectivePick) toast('Click the province this army should drive toward.'); uiRefresh(true); },
  aobjclear: el => { G.armies[el.dataset.id].objective = null; uiRefresh(true); },
  atarget: el => { G.armies[el.dataset.id].target = el.value; },
  selfree: () => { UI.sel = Object.values(G.divs).filter(d => d.owner === G.player && (!d.army || !G.armies[d.army])).map(d => d.id); uiRefresh(true); },
  selall: () => { UI.sel = Object.values(G.divs).filter(d => d.owner === G.player).map(d => d.id); uiRefresh(true); },
  seldiv: el => { UI.sel = [el.dataset.id]; uiRefresh(true); },
  halt: () => { for (const id of UI.sel) { const d = G.divs[id]; if (d && M.hexes[d.hex].land) d.move = null; } uiRefresh(true); },
  desel: () => { UI.sel = []; uiRefresh(true); },
  wnew: () => {
    const c = P(), type = $('#wtype').value, reg = +$('#wreg').value, n = Math.min(100, Math.floor(c.stock[type]));
    if (n < 10) { toast(`Need at least 10 ${EQUIP[type].n.toLowerCase()} in stock.`); return; }
    c.stock[type] -= n; createWing(c, type, n, reg); uiRefresh(true);
  },
  wreg: el => { G.wings[el.dataset.id].region = +el.value; },
  wmis: el => { G.wings[el.dataset.id].mission = el.value; },
  wdel: el => { const w = G.wings[el.dataset.id]; P().stock[w.type] += w.n; delete G.wings[w.id]; uiRefresh(true); },
  fzone: el => { G.fleets[el.dataset.id].zone = +el.value; },
  fmis: el => { G.fleets[el.dataset.id].mission = el.value; },
  fsplit: el => { const f = G.fleets[el.dataset.id], n = f.ships.ss; f.ships.ss = 0; const r = createFleet(P(), { ss: n }, f.zone, 'Raider Group'); r.mission = 'raid'; uiRefresh(true); },
  invpick: () => { if (!UI.sel.length) { toast('Select divisions in a coastal province first.'); return; } UI.invasionPick = true; $('#map').classList.add('target'); toast('Click an enemy coastal province to land.'); uiRefresh(true); },
  invcancel: el => { cancelInvasion(el.dataset.id); uiRefresh(true); },
  save: el => { toast(saveGame(el.dataset.s) ? 'Game saved.' : 'Could not save: browser storage is unavailable.'); uiRefresh(true); },
  load: el => { if (loadGame(el.dataset.s)) { $('#modal').hidden = true; UI.sel = []; UI.overShown = false; G.paused = true; buildHexDivs(); centerOn(M.states[P().capital] ? M.states[P().capital].seed : 0); renderModes(); toast('Game loaded.'); uiRefresh(true); } else toast('Could not load that save.'); },
  newgame: () => { G && (G.paused = true); showStart(); },
  evopt: el => { resolvePlayerEvent(0, +el.dataset.i); $('#modal').hidden = true; markMapDirty(); if (G.pending.length) showEvent(); uiRefresh(true); },
  keepplaying: () => { G.endShown = true; G.over = null; UI.overShown = false; $('#modal').hidden = true; uiRefresh(true); },
  observe: () => { const t = $('#observe').value; G.player = t; G.over = null; UI.overShown = false; $('#modal').hidden = true; UI.sel = []; centerOn(M.states[G.c[t].capital] ? M.states[G.c[t].capital].seed : 0); uiRefresh(true); },
  syear: el => { UI.start.year = +el.dataset.y; if (UI.start.year === 1939 && ['AUS', 'CZE', 'ALB'].includes(UI.start.tag)) UI.start.tag = 'GER'; showStart(); },
  spick: el => { UI.start.tag = el.dataset.t; showStart(); },
  sgo: () => startGame(UI.start.year, UI.start.tag),
};
function keepName() { const i = $('#tplname'); if (i && UI.tplEdit) UI.tplEdit.n = i.value.slice(0, 40) || 'Division'; }
function assignToArmy(id, divIds) {
  const a = G.armies[id];
  for (const did of divIds) {
    const d = G.divs[did]; if (!d || d.owner !== G.player) continue;
    if (d.army && G.armies[d.army]) G.armies[d.army].divs = G.armies[d.army].divs.filter(x => x !== did);
    d.army = id; if (!a.divs.includes(did)) a.divs.push(did);
  }
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el || el.tagName === 'SELECT') return;
  const f = ACT[el.dataset.a]; if (f) { e.preventDefault(); f(el, e); }
});
document.addEventListener('change', e => {
  const el = e.target.closest('select[data-a]');
  if (el && ACT[el.dataset.a]) ACT[el.dataset.a](el, e);
});

// ---------- alerts ----------
function alertList() {
  const c = P(), e = c.eco || {}, out = [];
  const mine = Object.values(G.divs).filter(d => d.owner === c.tag);
  if (c.research.length < c.rslots || c.research.slice(0, c.rslots).some(r => !r)) out.push(['research', 'Research slot idle', 'open', 'research']);
  if (!c.focus && treeOf(c.tag).some(f => focusAvailable(c, f, false))) out.push(['focus', 'No national directive chosen', 'open', 'focus']);
  const building = c.queue.length * 15;
  if (e.free > building) out.push(['construction', `${e.free - building} civilian factories idle`, 'open', 'construction']);
  const usedMil = c.lines.filter(l => !EQUIP[l.eq].dock).reduce((t, l) => t + l.f, 0);
  if (e.mil > usedMil) out.push(['production', `${e.mil - usedMil} military factories unassigned`, 'open', 'production']);
  const short = RES.filter(r => e.ratio && e.ratio[r] < 0.95);
  if (short.length) out.push(['trade', `Short of ${short.join(', ')}`, 'open', 'trade']);
  const enc = mine.filter(d => d.sup < 0.1 && M.hexes[d.hex].land), low = mine.filter(d => d.sup >= 0.1 && d.sup < 0.35 && M.hexes[d.hex].land);
  if (enc.length) out.push(['encircled', `${enc.length} divisions cut off from supply`, 'selids', enc.map(d => d.id).join(',')]);
  if (low.length) out.push(['supply', `${low.length} divisions low on supply`, 'selids', low.map(d => d.id).join(',')]);
  const tpl = c.templates[0]; if (tpl && mpFree(c) < tplStats(c, tpl.id).mp) out.push(['manpower', 'Out of manpower: raise conscription', 'open', 'politics']);
  const planes = ['ftr', 'cas', 'tac'].reduce((t, k) => t + Math.floor(c.stock[k] || 0), 0);
  if (planes >= 50) out.push(['air', `${planes} aircraft waiting in reserve`, 'open', 'air']);
  const ready = Object.keys(c.wargoals).filter(t => c.wargoals[t] && exists(t) && !isAtWar(c.tag, t));
  if (ready.length) out.push(['diplomacy', `War goal ready against ${ready.map(cname).join(', ')}`, 'open', 'diplomacy']);
  if (c.pp >= 400) out.push(['politics', `${Math.floor(c.pp)} political power to spend`, 'open', 'politics']);
  return out;
}
const ALERT_ICON = { encircled: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3v.5"/>', supply: '<path d="M12 4 2 20h20zM12 10v4m0 3v.5"/>', manpower: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>' };
function renderAlerts() {
  const el = $('#alerts'); if (!el) return;
  el.innerHTML = alertList().map(([k, tip, act, arg]) => `<button class="al ${k === 'encircled' ? 'bad' : k === 'supply' || k === 'manpower' ? 'warn' : ''}" data-a="${act === 'open' ? 'open' : 'selids'}" ${act === 'open' ? `data-p="${arg}"` : `data-ids="${arg}"`} data-tip="${esc(tip)}" aria-label="${esc(tip)}"><svg viewBox="0 0 24 24">${ALERT_ICON[k] || ICONS[k] || ICONS.menu}</svg></button>`).join('');
}
ACT.selids = el => { UI.sel = el.dataset.ids.split(',').filter(id => G.divs[id]); const d = G.divs[UI.sel[0]]; if (d) centerOn(d.hex); uiRefresh(true); };

// ---------- hover card ----------
let HOVER_EL = null, HOVER_HEX = -2;
function hoverCard(h, cx, cy) {
  if (!HOVER_EL) { HOVER_EL = document.createElement('div'); HOVER_EL.className = 'tip hovercard'; document.body.appendChild(HOVER_EL); }
  if (h < 0 || !G || UI.drag || !$('#modal').hidden) { HOVER_EL.hidden = true; HOVER_HEX = -2; return; }
  if (h !== HOVER_HEX || UI.sel.length) {
    HOVER_HEX = h;
    const H = M.hexes[h];
    let html = '';
    if (H.land) {
      const st = G.st[H.st], S2 = M.states[H.st], owner = st.owner, ctl = G.ctl[h];
      const here = HEXDIVS[h] || [], by = {};
      for (const d of here) by[d.owner] = (by[d.owner] || 0) + 1;
      html = `<b>${esc(S2.name)}</b> ${flagOf(owner)} <span class="sub">${cname(owner)}${ctl !== owner ? `, held by ${cname(ctl)}` : ''}</span>
        <div class="sub">${TERRAIN[H.ter].n}${S2.seed === h && S2.def[10] ? ` · ${S2.def[10]} VP` : ''} · infra ${st.infra}${st.fort ? ` · forts ${st.fort}` : ''}${H.rv.length ? ' · river' : ''}${weather(h) ? ' · ' + weather(h) : ''}</div>`;
      if (Object.keys(by).length) html += `<div>${Object.entries(by).map(([t, n]) => `${flagOf(t)} ${n} division${n > 1 ? 's' : ''}`).join(' &nbsp; ')}</div>`;
      if (G.battles[h]) { const b = G.battles[h]; html += `<div class="neg">Battle: ${cname(b.attTag)} attacking ${cname(b.defTag)}</div>`; }
    } else if (H.sea >= 0) html = `<b>${esc(M.seas[H.sea].name)}</b><div class="sub">Your naval control ${pct(navSupOf(G.player, H.sea))}</div>`;
    else html = '<b>Lake</b>';
    if (UI.sel.length && typeof previewFor === 'function') { const p = previewFor(h); if (p) html += `<div class="sub" style="color:var(--accent-2)">Right-click to ${hostileIn(G.player, h) ? 'attack' : 'move'}: about ${p.eta < 24 ? Math.max(1, Math.round(p.eta)) + ' hours' : (p.eta / 24).toFixed(1) + ' days'}</div>`; }
    HOVER_EL.innerHTML = html;
  }
  HOVER_EL.hidden = false;
  const r = HOVER_EL.getBoundingClientRect();
  HOVER_EL.style.left = Math.min(window.innerWidth - r.width - 8, cx + 16) + 'px';
  HOVER_EL.style.top = Math.min(window.innerHeight - r.height - 8, cy + 16) + 'px';
}

// ---------- end of the war ----------
function scoreOf(t) {
  let vp = 0; for (let i = 0; i < G.st.length; i++) if (stCtl(i) === t) vp += M.states[i].def[10] || 0;
  const e = G.c[t].eco || {};
  return Math.round(vp * 10 + ((e.civ || 0) + (e.mil || 0)) * 5 + G.c[t].stats.killedDivs * 3);
}
