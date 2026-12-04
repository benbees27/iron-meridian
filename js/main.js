// Boot, real-time loop and map input.
const HOURS_PER_SEC = [0, 6, 16, 40, 100, 260];
let LAST = 0, ACC = 0;

function centerOn(h) { const H = M.hexes[h]; if (!H) return; R.cam.x = H.x; R.cam.y = H.y; R.dirty = true; }
function capitalHex(tag) { const c = G.c[tag]; if (c && M.states[c.capital]) return M.states[c.capital].seed; return M.states[stateByName('London')].seed; }
function primeDerived() { buildHexDivs(); computeNaval(); airDaily(); computeSupply(); }

function startGame(year, tag) {
  newGame(year, tag);
  primeDerived();
  G.paused = true; G.speed = 2;
  Object.assign(UI, { sel: [], selHex: -1, selState: -1, selBattle: null, overShown: false, panel: null, overlay: null, tick: [], tplEdit: null, invasionPick: false, diplo: null });
  $('#modal').hidden = true; $('#panel').hidden = true; $('#overlay').hidden = true;
  R.cam.z = 2.2; centerOn(capitalHex(tag)); markMapDirty();
  renderModes(); uiRefresh(true);
  toast(`You lead ${esc(cname(tag))}. The clock is stopped: press Space or ▶ to begin.`);
}
function onNewDay() {
  if (dateOf(G.day).getUTCDate() === 1) saveGame('auto');
  if (R.mode === 'supply' || R.mode === 'air') markMapDirty();
  if (G.pending.length) G.paused = true;
  if (UI.invasionPick && !UI.sel.length) UI.invasionPick = false;
}
function frame(t) {
  const dt = Math.min(0.25, (t - LAST) / 1000); LAST = t;
  if (G && !G.paused && !G.pending.length && !G.over && $('#modal').hidden) {
    ACC = Math.min(48, ACC + dt * HOURS_PER_SEC[G.speed]);
    const t0 = performance.now();
    let day = false;
    while (ACC >= 1 && performance.now() - t0 < 24) { const d = G.day; advanceHour(); ACC -= 1; if (G.day !== d) { day = true; onNewDay(); } }
    if (day) uiRefresh();
  }
  if (G) drawFrame();
  requestAnimationFrame(frame);
}

// ---------- map input ----------
const cv = document.getElementById('map');
const pointers = new Map();
let pinch = null;
function localXY(e) { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  const [x, y] = localXY(e);
  pointers.set(e.pointerId, [x, y]);
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: R.cam.z }; UI.drag = null; return; }
  if (e.button !== 0) return;
  UI.drag = { x0: x, y0: y, x1: x, y1: y, cx: R.cam.x, cy: R.cam.y, box: e.shiftKey, moved: false };
});
cv.addEventListener('pointermove', e => {
  const [x, y] = localXY(e);
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [x, y]);
  if (pinch && pointers.size === 2) { const [a, b] = [...pointers.values()]; R.cam.z = clamp(pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d, 0.5, 6); return; }
  const d = UI.drag;
  if (d) {
    d.x1 = x; d.y1 = y;
    if (Math.abs(x - d.x0) + Math.abs(y - d.y0) > 5) d.moved = true;
    if (d.moved && !d.box) { R.cam.x = d.cx - (x - d.x0) / S(); R.cam.y = d.cy - (y - d.y0) / S(); cv.classList.add('dragging'); }
    return;
  }
  UI.hover = G ? hexAt(x, y) : -1;
  hoverCard(UI.hover, e.clientX, e.clientY);
});
cv.addEventListener('pointerleave', () => { UI.hover = -1; hoverCard(-1); });
cv.addEventListener('pointerup', e => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  const d = UI.drag; UI.drag = null; cv.classList.remove('dragging');
  if (!d || !G || e.button !== 0) return;
  if (d.box && d.moved) { boxSelect(d, e.shiftKey); return; }
  if (!d.moved) mapClick(localXY(e), e.shiftKey);
});
cv.addEventListener('pointercancel', e => { pointers.delete(e.pointerId); pinch = null; UI.drag = null; });
cv.addEventListener('contextmenu', e => { e.preventDefault(); if (G) mapOrder(localXY(e)); });
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const [x, y] = localXY(e), [wx, wy] = toWorld(x, y);
  R.cam.z = clamp(R.cam.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15), 0.5, 6);
  const [nx, ny] = toWorld(x, y); R.cam.x += wx - nx; R.cam.y += wy - ny;
}, { passive: false });

function mapClick([x, y], shift) {
  // battle markers sit up-right of the province
  for (const k in G.battles) {
    const h = M.hexes[k], [sx, sy] = toScreen(h.x, h.y);
    if (Math.hypot(x - (sx + S() * 0.55), y - (sy - S() * 0.75)) < Math.max(9, S() * 0.6)) { UI.selBattle = +k; UI.sel = []; UI.selHex = -1; uiRefresh(true); return; }
  }
  const h = hexAt(x, y);
  if (h < 0) return;
  if (UI.objectivePick != null) {
    const a = G.armies[UI.objectivePick];
    if (a && M.hexes[h].land) { a.objective = h; if (a.mode === 'manual' || a.mode === 'hold') a.mode = 'attack'; toast(`${esc(a.n)} will drive on ${esc(M.states[M.hexes[h].st].name)}.`); }
    UI.objectivePick = null; cv.classList.remove('target'); uiRefresh(true); return;
  }
  if (UI.invasionPick) {
    const err = planInvasion(P(), UI.sel.filter(id => G.divs[id] && G.divs[id].owner === G.player), h);
    UI.invasionPick = false; cv.classList.remove('target');
    if (err) toast(esc(err), 'war'); else { toast('Invasion planned. Troops embark in 10 days if the fleet holds the sea.'); UI.sel = []; }
    uiRefresh(true); return;
  }
  const mine = (HEXDIVS[h] || []).filter(d => d.owner === G.player).map(d => d.id);
  UI.selBattle = null;
  if (mine.length) {
    UI.sel = shift ? [...new Set(UI.sel.concat(mine))] : mine;
    UI.selHex = -1;
  } else {
    if (!shift) UI.sel = [];
    UI.selHex = h; UI.selState = M.hexes[h].land ? M.hexes[h].st : -1;
  }
  uiRefresh(true);
}
function boxSelect(d, add) {
  const x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), y1 = Math.max(d.y0, d.y1);
  const got = [];
  for (const id in G.divs) { const v = G.divs[id]; if (v.owner !== G.player) continue; const h = M.hexes[v.hex], [sx, sy] = toScreen(h.x, h.y); if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) got.push(id); }
  UI.sel = add ? [...new Set(UI.sel.concat(got))] : got;
  UI.selHex = -1; UI.selBattle = null;
  uiRefresh(true);
}
function mapOrder([x, y]) {
  const h = hexAt(x, y);
  if (h < 0 || !UI.sel.length) return;
  let ok = 0, fail = 0;
  for (const id of UI.sel) {
    const d = G.divs[id]; if (!d || d.owner !== G.player || d.retreat) continue;
    if (orderMove(d, h)) ok++; else fail++;
  }
  if (!ok && fail) {
    const ctl = G.ctl[h];
    toast(M.hexes[h].land && ctl && !canEnter(G.player, h) ? `No military access through ${esc(cname(ctl))}. Declare war or ally first.` : 'No route there.', 'war');
  }
  uiRefresh(true);
}

// ---------- keyboard ----------
const KEYS = { q: 'politics', w: 'focus', e: 'research', r: 'diplomacy', t: 'construction', y: 'production', u: 'trade', i: 'recruit', o: 'armies', a: 'air', n: 'navy', l: 'ledger' };
const MODE_KEYS = ['political', 'terrain', 'supply', 'faction', 'resources', 'air'];
document.addEventListener('keydown', e => {
  if (!G || !$('#modal').hidden) return;
  if (e.target.closest('input, select, textarea')) return;
  const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); G.paused = !G.paused; uiRefresh(true); }
  else if (/^[1-5]$/.test(k)) { G.speed = +k; G.paused = false; uiRefresh(true); }
  else if (k === '+' || k === '=') { G.speed = Math.min(5, G.speed + 1); uiRefresh(true); }
  else if (k === '-') { G.speed = Math.max(1, G.speed - 1); uiRefresh(true); }
  else if (k === 'escape') { if (UI.objectivePick != null) { UI.objectivePick = null; cv.classList.remove('target'); uiRefresh(true); } else if (UI.invasionPick) { UI.invasionPick = false; cv.classList.remove('target'); } else if (UI.panel || UI.overlay) ACT.close(); else ACT.closeinfo(); }
  else if (/^f[1-6]$/.test(k)) { e.preventDefault(); R.mode = MODE_KEYS[+k.slice(1) - 1]; markMapDirty(); renderModes(); }
  else if (KEYS[k] && !e.ctrlKey && !e.metaKey) openPanel(KEYS[k]);
});
window.addEventListener('resize', () => { rResize(); });

// ---------- boot ----------
buildMap(STATE_DEFS);
rInit(cv);
newGame(1936, 'GER');           // a live map behind the start screen
primeDerived();
R.cam.z = 1.25; centerOn(M.states[stateByName('Prague')].seed);
renderModes();
showStart();
requestAnimationFrame(frame);
