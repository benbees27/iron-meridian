// Canvas renderer: cached base layer (terrain/political/borders/rivers) + per-frame overlay (units, battles, orders).
const R = { cv: null, ctx: null, base: null, bctx: null, cam: { x: 0, y: 0, z: 1 }, px: 13, dirty: true, w: 0, h: 0, dpr: 1, mode: 'political', key: '' };
const TER_COL = { plains: '#b9b48c', forest: '#7f9468', hills: '#a89a78', mountain: '#8e8272', marsh: '#7f9584', desert: '#d6c49a', urban: '#a8a09a' };
const FACTION_COL = { Axis: '#5c5f66', Allies: '#3f6fb0', Comintern: '#a83a3a' };
const SEA = '#1b2a36', SEA_HI = '#22384a', LAKE = '#24415a';
function markMapDirty() { R.dirty = true; }

function rInit(canvas) {
  R.cv = canvas; R.ctx = canvas.getContext('2d');
  R.base = document.createElement('canvas'); R.bctx = R.base.getContext('2d');
  rResize();
}
function rResize() {
  const r = R.cv.getBoundingClientRect();
  R.dpr = Math.min(2, window.devicePixelRatio || 1);
  R.w = r.width; R.h = r.height;
  R.cv.width = R.base.width = Math.round(r.width * R.dpr);
  R.cv.height = R.base.height = Math.round(r.height * R.dpr);
  R.dirty = true;
}
const S = () => R.px * R.cam.z; // hex radius in css px
const toScreen = (x, y) => [(x - R.cam.x) * S() + R.w / 2, (y - R.cam.y) * S() + R.h / 2];
const toWorld = (sx, sy) => [(sx - R.w / 2) / S() + R.cam.x, (sy - R.h / 2) / S() + R.cam.y];
function lonlatWorld(lon, lat) {
  const DLAT = GEO.dlon * SQ3 / 2 * Math.cos(50 * Math.PI / 180);
  return [SQ3 * (lon - GEO.lon0) / GEO.dlon, 1.5 * (GEO.latTop - lat) / DLAT];
}
function hexAt(sx, sy) {
  const [wx, wy] = toWorld(sx, sy);
  const r0 = Math.round(wy / 1.5);
  let best = -1, bd = 1e9;
  for (let r = r0 - 1; r <= r0 + 1; r++) {
    if (r < 0 || r >= M.H) continue;
    const c0 = Math.round(wx / SQ3 - 0.5 * (r & 1));
    for (let c = c0 - 1; c <= c0 + 1; c++) {
      if (c < 0 || c >= M.W) continue;
      const h = M.hexes[r * M.W + c], d = (h.x - wx) ** 2 + (h.y - wy) ** 2;
      if (d < bd) { bd = d; best = h.i; }
    }
  }
  return bd < 1.2 ? best : -1;
}
function hexPath(ctx, x, y, s) {
  ctx.beginPath();
  for (let k = 0; k < 6; k++) { const a = Math.PI / 180 * (60 * k - 30); const px = x + s * Math.cos(a), py = y + s * Math.sin(a); k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
  ctx.closePath();
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = s => clamp(Math.round(((n >> s) & 255) * f), 0, 255);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
function mix(a, b, t) {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const ch = s => Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
const TER_SHADE = { plains: 1, forest: 0.9, hills: 0.93, mountain: 0.84, marsh: 0.92, desert: 1.05, urban: 0.97 };
const HATCH = {};
function hatch(col) {
  if (HATCH[col]) return HATCH[col];
  const c = document.createElement('canvas'); c.width = c.height = 8;
  const x = c.getContext('2d'); x.strokeStyle = col; x.lineWidth = 2.4;
  x.beginPath(); x.moveTo(-2, 10); x.lineTo(10, -2); x.moveTo(-2, 2); x.lineTo(2, -2); x.moveTo(6, 10); x.lineTo(10, 6); x.stroke();
  return (HATCH[col] = R.ctx.createPattern(c, 'repeat'));
}
function hexFill(h) {
  const ctl = G.ctl[h.i];
  switch (R.mode) {
    case 'terrain': return TER_COL[h.ter];
    case 'supply': {
      const f = SUPF[G.player]; if (!f || !isFriend(G.player, ctl)) return shade(COUNTRIES[ctl].col, 0.45);
      const v = f.cost[h.i] < 1e9 ? clamp(1.1 - f.cost[h.i] * 0.02, 0.25, 1) : 0;
      return v === 0 ? '#5a1f1f' : mix('#a33a2a', '#5f9a4a', (v - 0.25) / 0.75);
    }
    case 'faction': { const c = G.c[ctl]; return c && c.faction ? FACTION_COL[c.faction] || '#777' : '#b8ae94'; }
    case 'resources': {
      const r = parseResCached(M.states[h.st]); let t = 0; for (const k in r) t += r[k];
      return t ? mix('#5a5548', '#e0b543', Math.min(1, t / 30)) : '#5a5548';
    }
    case 'air': {
      const s = (G.airSup[h.air] || {})[G.player];
      return s == null ? shade(COUNTRIES[ctl].col, 0.5) : mix('#a33a2a', '#4f9ad8', s);
    }
    default: return shade(COUNTRIES[ctl].col, TER_SHADE[h.ter]);
  }
}

function drawBase() {
  const ctx = R.bctx, s = S();
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  ctx.fillStyle = SEA; ctx.fillRect(0, 0, R.w, R.h);
  const [x0, y0] = toWorld(-s * 2, -s * 2), [x1, y1] = toWorld(R.w + s * 2, R.h + s * 2);
  const vis = M.hexes.filter(h => h.x >= x0 && h.x <= x1 && h.y >= y0 && h.y <= y1);
  // sea texture
  for (const h of vis) {
    if (h.land) continue;
    const [x, y] = toScreen(h.x, h.y);
    hexPath(ctx, x, y, s * 1.02);
    ctx.fillStyle = h.lake ? LAKE : (h.cs ??= h.nb.some(n => M.hexes[n].land)) ? SEA_HI : SEA; ctx.fill();
  }
  for (const h of vis) {
    if (!h.land) continue;
    const [x, y] = toScreen(h.x, h.y);
    hexPath(ctx, x, y, s * 1.02);
    ctx.fillStyle = hexFill(h); ctx.fill();
    const owner = G.st[h.st].owner, ctl = G.ctl[h.i];
    if (R.mode === 'political' && owner !== ctl) { ctx.fillStyle = hatch(shade(COUNTRIES[owner].col, 0.95)); ctx.globalAlpha = 0.55; ctx.fill(); ctx.globalAlpha = 1; }
  }
  // terrain glyphs when zoomed in
  if (s > 11 && R.mode !== 'terrain') {
    ctx.lineWidth = 1;
    for (const h of vis) {
      if (!h.land) continue;
      const [x, y] = toScreen(h.x, h.y);
      ctx.strokeStyle = 'rgba(20,20,15,0.28)'; ctx.fillStyle = 'rgba(20,20,15,0.22)';
      if (h.ter === 'mountain') { ctx.beginPath(); ctx.moveTo(x - s * 0.4, y + s * 0.25); ctx.lineTo(x - s * 0.1, y - s * 0.3); ctx.lineTo(x + s * 0.15, y + s * 0.1); ctx.lineTo(x + s * 0.3, y - s * 0.1); ctx.lineTo(x + s * 0.5, y + s * 0.25); ctx.stroke(); }
      else if (h.ter === 'hills') { ctx.beginPath(); ctx.arc(x - s * 0.18, y + s * 0.18, s * 0.22, Math.PI, 0); ctx.arc(x + s * 0.22, y + s * 0.2, s * 0.18, Math.PI, 0); ctx.stroke(); }
      else if (h.ter === 'forest') { for (const [dx, dy] of [[-0.3, 0.1], [0, -0.15], [0.3, 0.12]]) { ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, s * 0.11, 0, 7); ctx.fill(); } }
      else if (h.ter === 'marsh') { ctx.beginPath(); for (const dy of [-0.15, 0.1]) { ctx.moveTo(x - s * 0.35, y + dy * s); ctx.lineTo(x + s * 0.35, y + dy * s); } ctx.stroke(); }
      else if (h.ter === 'desert') { for (const [dx, dy] of [[-0.25, -0.1], [0.2, 0.15], [0.05, -0.25], [-0.1, 0.25]]) ctx.fillRect(x + dx * s, y + dy * s, 1.2, 1.2); }
    }
  }
  // rivers
  ctx.strokeStyle = 'rgba(70,120,160,0.85)'; ctx.lineWidth = Math.max(1, s * 0.12); ctx.lineJoin = 'round';
  for (const [, pts] of GEO.rivers) {
    ctx.beginPath();
    pts.forEach(([lon, lat], k) => { const [wx, wy] = lonlatWorld(lon, lat), [x, y] = toScreen(wx, wy); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.stroke();
  }
  // borders
  const seg = (h, n) => {
    const A = M.hexes[h], B = M.hexes[n];
    const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy);
    const px = -dy / L * 0.5, py = dx / L * 0.5;
    return [toScreen(mx + px, my + py), toScreen(mx - px, my - py)];
  };
  const lines = { coast: [], state: [], nation: [], front: [] };
  for (const h of vis) {
    if (!h.land) continue;
    for (const n of h.nb) {
      const N = M.hexes[n];
      if (!N.land) { lines.coast.push(seg(h.i, n)); continue; }
      if (n < h.i) continue;
      const a = G.ctl[h.i], b = G.ctl[n];
      if (a !== b) lines[(isEnemy(a, b) && (isFriend(G.player, a) || isFriend(G.player, b))) ? 'front' : 'nation'].push(seg(h.i, n));
      else if (h.st !== N.st) lines.state.push(seg(h.i, n));
    }
  }
  const stroke = (arr, col, w, dash) => { ctx.beginPath(); for (const [[ax, ay], [bx, by]] of arr) { ctx.moveTo(ax, ay); ctx.lineTo(bx, by); } ctx.strokeStyle = col; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.stroke(); ctx.setLineDash([]); };
  if (s > 7) stroke(lines.state, 'rgba(25,25,20,0.25)', 0.8);
  stroke(lines.coast, 'rgba(10,18,24,0.9)', Math.max(1, s * 0.12));
  stroke(lines.nation, 'rgba(15,15,12,0.85)', Math.max(1.2, s * 0.16));
  stroke(lines.front, '#e2533f', Math.max(2, s * 0.24));
  // straits
  ctx.strokeStyle = 'rgba(230,220,200,0.6)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
  for (const h of vis) for (const n of h.lnk) if (n > h.i) { const [ax, ay] = toScreen(h.x, h.y), [bx, by] = toScreen(M.hexes[n].x, M.hexes[n].y); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); }
  ctx.setLineDash([]);
  // cities and labels
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const labels = [];
  for (let i = 0; i < M.states.length; i++) {
    const st = M.states[i], vp = st.def[10] || 0, h = M.hexes[st.seed];
    if (h.x < x0 || h.x > x1 || h.y < y0 || h.y > y1) continue;
    const isCap = (st.def[11] || '').includes('C') && G.st[i].owner === st.tag;
    if (vp < (s < 9 ? 20 : s < 14 ? 5 : 1)) continue;
    const [x, y] = toScreen(h.x, h.y);
    ctx.fillStyle = '#f1eadb'; ctx.strokeStyle = '#1b1b18'; ctx.lineWidth = 1.2;
    if (isCap) { star(ctx, x, y, Math.max(3, s * 0.32)); }
    else { const r = Math.max(1.8, s * (vp >= 15 ? 0.2 : 0.14)); ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.strokeRect(x - r, y - r, r * 2, r * 2); }
    if (s > 15 || (s > 10 && vp >= 10)) labels.push({ x, y: y + s * 0.62, n: st.name, vp: vp + (isCap ? 100 : 0) });
  }
  labels.sort((a, b) => b.vp - a.vp);
  const placed = [];
  for (const L of labels) {
    ctx.font = `${L.vp >= 20 ? 600 : 500} ${Math.round(clamp(s * 0.55, 9, 13))}px "IBM Plex Sans Condensed", sans-serif`;
    const w = ctx.measureText(L.n).width + 6, hgt = clamp(s * 0.55, 9, 13) + 2;
    const box = [L.x - w / 2, L.y - hgt / 2, L.x + w / 2, L.y + hgt / 2];
    if (placed.some(b => b[0] < box[2] && box[0] < b[2] && b[1] < box[3] && box[1] < b[3])) continue;
    placed.push(box);
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(15,15,12,0.75)'; ctx.strokeText(L.n, L.x, L.y);
    ctx.fillStyle = '#efe7d6'; ctx.fillText(L.n, L.x, L.y);
  }
  if (s < 12) drawCountryLabels(ctx, s);
}
function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; ctx.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a)); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
}
let LABELS = null, LABEL_KEY = '';
function drawCountryLabels(ctx, s) {
  const key = G.day + ':' + Object.keys(G.c).filter(t => G.c[t].alive).length;
  if (key !== LABEL_KEY || !LABELS) {
    LABEL_KEY = key; const acc = {};
    for (const h of M.hexes) { if (!h.land) continue; const t = G.st[h.st].owner; const a = acc[t] || (acc[t] = { x: 0, y: 0, n: 0 }); a.x += h.x; a.y += h.y; a.n++; }
    LABELS = Object.entries(acc).filter(([t, a]) => a.n >= 4).map(([t, a]) => ({ t, x: a.x / a.n, y: a.y / a.n, n: a.n }));
  }
  for (const L of LABELS) {
    const [x, y] = toScreen(L.x, L.y);
    const size = clamp(Math.sqrt(L.n) * s * 0.55, 9, 34);
    ctx.font = `600 ${Math.round(size)}px "Saira Stencil One", "IBM Plex Sans Condensed", sans-serif`;
    ctx.fillStyle = 'rgba(240,233,218,0.62)'; ctx.strokeStyle = 'rgba(10,10,8,0.35)'; ctx.lineWidth = 2;
    const txt = COUNTRIES[L.t].n.toUpperCase();
    ctx.strokeText(txt, x, y); ctx.fillText(txt, x, y);
  }
}

// ---------- overlay ----------
function drawFrame() {
  const key = `${R.cam.x.toFixed(3)},${R.cam.y.toFixed(3)},${R.cam.z.toFixed(3)},${R.mode},${R.w},${R.h}`;
  if (R.dirty || key !== R.key) { drawBase(); R.dirty = false; R.key = key; }
  const ctx = R.ctx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(R.base, 0, 0);
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  const s = S();
  if (UI.hover >= 0 && M.hexes[UI.hover]) { const h = M.hexes[UI.hover], [x, y] = toScreen(h.x, h.y); hexPath(ctx, x, y, s); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.5; ctx.stroke(); }
  if (UI.selHex >= 0 && M.hexes[UI.selHex]) { const h = M.hexes[UI.selHex], [x, y] = toScreen(h.x, h.y); hexPath(ctx, x, y, s); ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 2; ctx.stroke(); }
  if (UI.selState >= 0) {
    ctx.strokeStyle = 'rgba(255,210,122,0.55)'; ctx.lineWidth = 1.2;
    for (const i of M.states[UI.selState].hexes) { const h = M.hexes[i], [x, y] = toScreen(h.x, h.y); hexPath(ctx, x, y, s * 0.92); ctx.stroke(); }
  }
  drawOrders(ctx, s);
  drawPlans(ctx, s);
  if (UI.sel.length && UI.hover >= 0 && !UI.drag && !UI.invasionPick && UI.objectivePick == null) drawPreview(ctx, s);
  drawFleets(ctx, s);
  drawUnits(ctx, s);
  drawBattles(ctx, s);
  if (UI.drag && UI.drag.box) {
    const b = UI.drag; ctx.strokeStyle = '#ffd27a'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1;
    ctx.strokeRect(Math.min(b.x0, b.x1), Math.min(b.y0, b.y1), Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0)); ctx.setLineDash([]);
  }
  if (UI.invasionPick) { ctx.fillStyle = 'rgba(224,123,57,0.12)'; ctx.fillRect(0, 0, R.w, R.h); }
}
const SYM = {
  inf: (ctx, x, y, w, h) => { ctx.moveTo(x, y); ctx.lineTo(x + w, y + h); ctx.moveTo(x + w, y); ctx.lineTo(x, y + h); },
  cav: (ctx, x, y, w, h) => { ctx.moveTo(x, y + h); ctx.lineTo(x + w, y); },
  mtn: (ctx, x, y, w, h) => { ctx.moveTo(x, y); ctx.lineTo(x + w, y + h); ctx.moveTo(x + w, y); ctx.lineTo(x, y + h); ctx.moveTo(x + w * 0.3, y + h); ctx.lineTo(x + w / 2, y + h * 0.6); ctx.lineTo(x + w * 0.7, y + h); },
  art: (ctx, x, y, w, h) => { ctx.moveTo(x + w / 2 + 2, y + h / 2); ctx.arc(x + w / 2, y + h / 2, 2, 0, 7); },
  mot: (ctx, x, y, w, h) => { SYM.inf(ctx, x, y, w, h); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); },
  arm: (ctx, x, y, w, h) => { ctx.moveTo(x + w * 0.25, y + h * 0.25); ctx.lineTo(x + w * 0.75, y + h * 0.25); ctx.arc(x + w * 0.75, y + h / 2, h * 0.25, -Math.PI / 2, Math.PI / 2); ctx.lineTo(x + w * 0.25, y + h * 0.75); ctx.arc(x + w * 0.25, y + h / 2, h * 0.25, Math.PI / 2, Math.PI * 1.5); },
};
function drawUnits(ctx, s) {
  const sel = new Set(UI.sel);
  const cw = clamp(s * 1.9, 20, 40), ch = cw * 0.62;
  for (const k in HEXDIVS) {
    const list = HEXDIVS[k]; if (!list || !list.length) continue;
    const h = M.hexes[k]; const [x, y] = toScreen(h.x, h.y);
    if (x < -50 || y < -50 || x > R.w + 50 || y > R.h + 50) continue;
    // group by owner in this hex
    const by = {};
    for (const d of list) (by[d.owner] || (by[d.owner] = [])).push(d);
    const owners = Object.keys(by);
    owners.forEach((o, oi) => {
      const ds = by[o];
      if (s < 7 && o !== G.player && !isEnemy(G.player, o)) return;
      const ox = x - cw / 2 + oi * (cw * 0.35), oy = y - ch / 2 - oi * (ch * 0.35);
      const any = ds.some(d => sel.has(d.id));
      const col = COUNTRIES[o].col;
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(ox + 2, oy + 2, cw, ch);
      ctx.fillStyle = shade(col, 0.85); ctx.fillRect(ox, oy, cw, ch);
      ctx.strokeStyle = any ? '#ffd27a' : o === G.player ? '#f2ecdf' : isEnemy(G.player, o) ? '#e2533f' : '#222'; ctx.lineWidth = any ? 2.2 : 1.2;
      ctx.strokeRect(ox, oy, cw, ch);
      // symbol box
      const bw = cw * 0.46, bh = ch * 0.56, bx = ox + 3, by2 = oy + 3;
      ctx.fillStyle = 'rgba(240,235,222,0.9)'; ctx.fillRect(bx, by2, bw, bh);
      ctx.strokeStyle = '#1d1d1a'; ctx.lineWidth = 1; ctx.strokeRect(bx, by2, bw, bh);
      const sym = divStats(ds[0]).sym; ctx.beginPath(); (SYM[sym] || SYM.inf)(ctx, bx, by2, bw, bh); ctx.stroke();
      ctx.fillStyle = '#f6f1e5'; ctx.font = `600 ${Math.round(ch * 0.5)}px "IBM Plex Mono", monospace`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(String(ds.length), ox + cw - 3, oy + bh / 2 + 3);
      // strength + org bars
      const str = ds.reduce((a, d) => a + d.str, 0) / ds.length, org = ds.reduce((a, d) => a + d.org / Math.max(1, divStats(d).org), 0) / ds.length;
      const bw2 = cw - 6;
      ctx.fillStyle = '#1a1a17'; ctx.fillRect(ox + 3, oy + ch - 7, bw2, 2.5); ctx.fillRect(ox + 3, oy + ch - 3.8, bw2, 2.5);
      ctx.fillStyle = '#7fc26b'; ctx.fillRect(ox + 3, oy + ch - 7, bw2 * str, 2.5);
      ctx.fillStyle = '#e0b84c'; ctx.fillRect(ox + 3, oy + ch - 3.8, bw2 * org, 2.5);
      const sup = ds.reduce((a, d) => a + d.sup, 0) / ds.length;
      if (sup < 0.35) { ctx.fillStyle = sup < 0.1 ? '#e2533f' : '#e0b84c'; ctx.beginPath(); ctx.moveTo(ox + cw - 1, oy - 7); ctx.lineTo(ox + cw + 6, oy + 5); ctx.lineTo(ox + cw - 8, oy + 5); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#111'; ctx.font = '700 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', ox + cw - 1, oy + 1); ctx.textAlign = 'right'; }
      if (ds.some(d => d.ent >= 3) && !ds.some(d => d.move)) { ctx.strokeStyle = 'rgba(30,25,15,0.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ox - 2, oy + ch + 3); ctx.lineTo(ox + cw + 2, oy + ch + 3); ctx.stroke(); }
    });
  }
  ctx.textAlign = 'center';
}
function drawOrders(ctx, s) {
  const sel = new Set(UI.sel);
  for (const id in G.divs) {
    const d = G.divs[id];
    if (!d.move || d.owner !== G.player) continue;
    const isSel = sel.has(id);
    if (!isSel && s < 9) continue;
    ctx.strokeStyle = d.move.att ? '#e2533f' : isSel ? '#ffd27a' : 'rgba(255,230,170,0.45)';
    ctx.lineWidth = isSel ? 2.2 : 1.2;
    ctx.beginPath();
    let [px, py] = toScreen(M.hexes[d.hex].x, M.hexes[d.hex].y); ctx.moveTo(px, py);
    for (const h of d.move.path) { const [x, y] = toScreen(M.hexes[h].x, M.hexes[h].y); ctx.lineTo(x, y); px = x; py = y; }
    ctx.stroke();
    const last = d.move.path[d.move.path.length - 1], prev = d.move.path.length > 1 ? d.move.path[d.move.path.length - 2] : d.hex;
    arrowHead(ctx, toScreen(M.hexes[prev].x, M.hexes[prev].y), toScreen(M.hexes[last].x, M.hexes[last].y), isSel ? 8 : 5);
  }
  for (const id in G.invasions) {
    const v = G.invasions[id]; if (v.owner !== G.player && !isEnemy(G.player, v.owner)) continue;
    const d0 = G.divs[v.divs[0]]; if (!d0) continue;
    const a = toScreen(M.hexes[d0.hex].x, M.hexes[d0.hex].y), b = toScreen(M.hexes[v.target].x, M.hexes[v.target].y);
    ctx.strokeStyle = v.owner === G.player ? '#e07b39' : '#e2533f'; ctx.lineWidth = 3; ctx.setLineDash([8, 5]);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo((a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 40, b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
    arrowHead(ctx, [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 20], b, 10);
  }
}
function arrowHead(ctx, [ax, ay], [bx, by], n) {
  const a = Math.atan2(by - ay, bx - ax);
  ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - n * Math.cos(a - 0.45), by - n * Math.sin(a - 0.45)); ctx.lineTo(bx - n * Math.cos(a + 0.45), by - n * Math.sin(a + 0.45)); ctx.closePath();
  ctx.fillStyle = ctx.strokeStyle; ctx.fill();
}
function drawBattles(ctx, s) {
  for (const k in G.battles) {
    const b = G.battles[k], h = M.hexes[k];
    const [x, y] = toScreen(h.x, h.y);
    const r = clamp(s * 0.7, 9, 16), bx = x + s * 0.55, by = y - s * 0.75;
    const mine = isFriend(G.player, b.attTag) || isFriend(G.player, b.defTag);
    if (mine) { ctx.strokeStyle = 'rgba(255,210,122,' + (0.35 + 0.35 * Math.sin(performance.now() / 250)) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(bx, by, r + 3, 0, 7); ctx.stroke(); }
    ctx.fillStyle = 'rgba(20,18,15,0.9)'; ctx.beginPath(); ctx.arc(bx, by, r, 0, 7); ctx.fill();
    ctx.strokeStyle = mine ? '#ffd27a' : '#c9c2b2'; ctx.lineWidth = 1.6; ctx.beginPath();
    ctx.moveTo(bx - r * 0.55, by - r * 0.55); ctx.lineTo(bx + r * 0.55, by + r * 0.55); ctx.moveTo(bx + r * 0.55, by - r * 0.55); ctx.lineTo(bx - r * 0.55, by + r * 0.55); ctx.stroke();
    // who is winning: attacker org share
    const share = b.aOrg / Math.max(0.01, b.aOrg + b.dOrg);
    ctx.fillStyle = '#1a1a17'; ctx.fillRect(bx - r, by + r + 2, r * 2, 3);
    ctx.fillStyle = COUNTRIES[b.attTag].col; ctx.fillRect(bx - r, by + r + 2, r * 2 * share, 3);
  }
}
function zoneCentroid(z) {
  const s = M.seas[z]; if (s.cx == null) { s.cx = s.hexes.reduce((a, i) => a + M.hexes[i].x, 0) / s.hexes.length; s.cy = s.hexes.reduce((a, i) => a + M.hexes[i].y, 0) / s.hexes.length; }
  return [s.cx, s.cy];
}
function drawFleets(ctx, s) {
  const by = {};
  for (const id in G.fleets) { const f = G.fleets[id]; if (f.owner !== G.player && !isEnemy(G.player, f.owner) && R.mode !== 'faction') continue; (by[f.zone] || (by[f.zone] = [])).push(f); }
  for (const z in by) {
    const [wx, wy] = zoneCentroid(+z); const [x, y] = toScreen(wx, wy);
    by[z].forEach((f, i) => {
      const yy = y + i * 14, n = f.ships.dd + f.ships.cl + f.ships.bb + f.ships.ss;
      if (!n) return;
      ctx.fillStyle = f.owner === G.player ? '#d9e4ec' : isEnemy(G.player, f.owner) ? '#e2533f' : '#aaa';
      ctx.beginPath(); ctx.moveTo(x - 12, yy); ctx.lineTo(x + 12, yy); ctx.lineTo(x + 8, yy + 5); ctx.lineTo(x - 9, yy + 5); ctx.closePath(); ctx.fill();
      ctx.fillRect(x - 3, yy - 4, 5, 4);
      ctx.font = '600 10px "IBM Plex Mono", monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#f2ecdf';
      ctx.fillText(`${n}${f.mission === 'raid' ? ' ⟂' : ''}`, x + 15, yy + 3);
    });
  }
  ctx.textAlign = 'center';
}

// ---------- movement preview and battle plans ----------
const PREV = { key: '', path: null, eta: 0 };
function etaHours(d, path) {
  const s = divStats(d); let h = 0, cur = d.hex;
  for (const n of path) {
    const N = M.hexes[n], Cc = M.hexes[cur];
    let spd = (!N.land || !Cc.land) ? 12 : s.spd * TERRAIN[N.ter].mv * (1 + 0.04 * G.st[N.st].infra);
    if (Cc.land && N.land && Cc.rv.includes(n)) spd /= 1 + 0.5 * s.riv;
    h += km(cur, n) / Math.max(0.5, spd); cur = n;
  }
  return h;
}
function previewFor(target) {
  const d = G.divs[UI.sel.find(id => G.divs[id] && G.divs[id].owner === G.player)];
  if (!d || target === d.hex) return null;
  const key = d.id + ':' + d.hex + ':' + target;
  if (PREV.key !== key) { PREV.key = key; PREV.path = findPath(d.owner, d.hex, target); PREV.eta = PREV.path ? etaHours(d, PREV.path) : 0; }
  return PREV.path && PREV.path.length ? PREV : null;
}
function drawPreview(ctx, s) {
  const p = previewFor(UI.hover); if (!p) return;
  const d = G.divs[UI.sel.find(id => G.divs[id] && G.divs[id].owner === G.player)];
  const attack = hostileIn(G.player, UI.hover);
  ctx.strokeStyle = attack ? 'rgba(226,83,63,0.9)' : 'rgba(255,210,122,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
  ctx.beginPath(); let [x, y] = toScreen(M.hexes[d.hex].x, M.hexes[d.hex].y); ctx.moveTo(x, y);
  for (const h of p.path) { [x, y] = toScreen(M.hexes[h].x, M.hexes[h].y); ctx.lineTo(x, y); }
  ctx.stroke(); ctx.setLineDash([]);
  const days = p.eta / 24, txt = (attack ? 'Attack · ' : '') + (days < 1 ? Math.max(1, Math.round(p.eta)) + ' h' : days.toFixed(1) + ' days');
  ctx.font = '600 11px "IBM Plex Mono", monospace'; ctx.textAlign = 'left';
  const w = ctx.measureText(txt).width + 10;
  ctx.fillStyle = 'rgba(12,16,19,0.9)'; ctx.fillRect(x + 10, y - 22, w, 17);
  ctx.fillStyle = attack ? '#f4a395' : '#ffd27a'; ctx.fillText(txt, x + 15, y - 13);
  ctx.textAlign = 'center';
}
function drawPlans(ctx, s) {
  for (const a of Object.values(G.armies)) {
    if (a.owner !== G.player || a.objective == null || !M.hexes[a.objective]) continue;
    const ds = a.divs.map(id => G.divs[id]).filter(Boolean); if (!ds.length) continue;
    const cx = ds.reduce((t, d) => t + M.hexes[d.hex].x, 0) / ds.length, cy = ds.reduce((t, d) => t + M.hexes[d.hex].y, 0) / ds.length;
    const A = toScreen(cx, cy), B = toScreen(M.hexes[a.objective].x, M.hexes[a.objective].y);
    const mx = (A[0] + B[0]) / 2 - (B[1] - A[1]) * 0.15, my = (A[1] + B[1]) / 2 + (B[0] - A[0]) * 0.15;
    ctx.strokeStyle = 'rgba(224,123,57,0.55)'; ctx.lineWidth = Math.max(5, s * 0.5); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.quadraticCurveTo(mx, my, B[0], B[1]); ctx.stroke(); ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgba(224,123,57,0.85)'; arrowHead(ctx, [mx, my], B, Math.max(14, s * 1.1));
    ctx.font = '600 12px "IBM Plex Sans Condensed", sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(12,16,19,0.8)';
    ctx.strokeText(a.n, mx, my); ctx.fillStyle = '#f2a36b'; ctx.fillText(a.n, mx, my);
  }
}
