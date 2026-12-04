// Static map: hex grid built from GEO + state seeds. Pointy-top hexes, odd rows shifted right.
const SQ3 = Math.sqrt(3);
const M = { hexes: [], W: 0, H: 0, seas: [], states: [], regions: [], byTag: {} };

function pip(x, y, pts) {
  let ins = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
// distance in degrees (lon scaled by cos lat) from point to polyline
function lineDist(lon, lat, pts) {
  const k = Math.cos(lat * Math.PI / 180);
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0] * k, ay = pts[i][1], bx = pts[i + 1][0] * k, by = pts[i + 1][1], px = lon * k, py = lat;
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L));
    best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy));
  }
  return best;
}
function degDist(lon1, lat1, lon2, lat2) {
  const k = Math.cos((lat1 + lat2) / 2 * Math.PI / 180);
  return Math.hypot((lon2 - lon1) * k, lat2 - lat1);
}
function segCross(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
}
function hexKm(a, b) {
  const A = M.hexes[a], B = M.hexes[b];
  return degDist(A.lon, A.lat, B.lon, B.lat) * 111;
}
function nearestHex(lon, lat, pred) {
  let best = -1, bd = 1e9;
  for (const h of M.hexes) {
    if (pred && !pred(h)) continue;
    const d = degDist(lon, lat, h.lon, h.lat);
    if (d < bd) { bd = d; best = h.i; }
  }
  return best;
}

function buildMap(stateDefs) {
  // constant-latitude rows sized so hexes are regular at 50°N (Mercator wasted hundreds of hexes on the Arctic)
  const g = GEO, DLAT = g.dlon * SQ3 / 2 * Math.cos(50 * Math.PI / 180);
  const W = g.cols, H = Math.ceil((g.latTop - g.latBottom) / DLAT) + 1;
  M.W = W; M.H = H;
  const H_ = M.hexes = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    H_.push({ i: H_.length, c, r, lon: g.lon0 + (c + (r & 1) * 0.5) * g.dlon, lat: g.latTop - r * DLAT,
      x: SQ3 * (c + 0.5 * (r & 1)), y: 1.5 * r, land: false, own0: null, lake: false, sea: -1,
      ter: 'plains', nb: [], lnk: [], ln: [], rv: [], st: -1, coast: false, air: -1, port: false });
  }
  const at = (c, r) => (c < 0 || r < 0 || c >= W || r >= H) ? -1 : r * W + c;
  for (const h of H_) {
    const { c, r } = h, odd = r & 1;
    const d = odd ? [[1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [1, 1]] : [[1, 0], [-1, 0], [-1, -1], [0, -1], [-1, 1], [0, 1]];
    for (const [dc, dr] of d) { const n = at(c + dc, r + dr); if (n >= 0) h.nb.push(n); }
  }
  // countries
  for (const h of H_) for (const [tag, pts] of g.polys) if (pip(h.lon, h.lat, pts)) { h.land = true; h.own0 = tag; break; }
  for (const pts of g.lakes) for (const h of H_) if (pip(h.lon, h.lat, pts)) { h.land = false; h.own0 = null; h.lake = true; }
  for (const [tag, lon, lat] of g.forceLand) { const h = H_[nearestHex(lon, lat)]; if (!h.land && !h.lake) { h.land = true; h.own0 = tag; } }
  // sea zones: multi-source BFS from named seeds
  const q = [];
  g.seas.forEach(([name, lon, lat], z) => {
    M.seas.push({ id: z, name, hexes: [], adj: new Set(), ports: [] });
    const s = nearestHex(lon, lat, h => !h.land && !h.lake);
    if (s >= 0 && H_[s].sea < 0 && degDist(lon, lat, H_[s].lon, H_[s].lat) < 2.5) { H_[s].sea = z; q.push(s); }
  });
  for (let k = 0; k < q.length; k++) for (const n of H_[q[k]].nb) {
    const N = H_[n];
    if (!N.land && !N.lake && N.sea < 0) { N.sea = H_[q[k]].sea; q.push(n); }
  }
  // inland gaps between outlines become land of the majority neighbour
  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    for (const h of H_) {
      if (h.land || h.lake || h.sea >= 0) continue;
      const cnt = {};
      for (const n of h.nb) if (H_[n].land) cnt[H_[n].own0] = (cnt[H_[n].own0] || 0) + 1;
      const best = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
      if (best) { h.land = true; h.own0 = best; changed = true; }
    }
    if (!changed) break;
  }
  for (const h of H_) if (!h.land && !h.lake && h.sea < 0) h.lake = true; // isolated water left over
  for (const [a1, b1, a2, b2] of g.straits) {
    const A = nearestHex(a1, b1, h => h.land), B = nearestHex(a2, b2, h => h.land);
    if (A >= 0 && B >= 0 && A !== B && !H_[A].nb.includes(B)) { H_[A].lnk.push(B); H_[B].lnk.push(A); }
  }
  for (const h of H_) {
    if (h.sea >= 0) M.seas[h.sea].hexes.push(h.i);
    if (!h.land) continue;
    h.ln = h.nb.filter(n => H_[n].land).concat(h.lnk);
    h.coast = h.nb.some(n => H_[n].sea >= 0);
  }
  for (const s of M.seas) for (const i of s.hexes) for (const n of H_[i].nb) { const z = H_[n].sea; if (z >= 0 && z !== s.id) s.adj.add(z); }
  for (const s of M.seas) s.adj = [...s.adj];
  assignTerrain();
  // river crossings (straits count as crossings too)
  for (const h of H_) {
    if (!h.land) continue;
    for (const n of h.ln) {
      if (n < h.i) continue;
      const N = H_[n], a = [h.lon, h.lat], b = [N.lon, N.lat];
      let cross = h.lnk.includes(n);
      for (const [, pts] of g.rivers) {
        if (cross) break;
        for (let k = 0; k < pts.length - 1 && !cross; k++) cross = segCross(a, b, pts[k], pts[k + 1]);
      }
      if (cross) { h.rv.push(n); N.rv.push(h.i); }
    }
  }
  buildStates(stateDefs);
  buildRegions();
}

function assignTerrain() {
  const g = GEO;
  for (const h of M.hexes) {
    if (!h.land) continue;
    const { lon, lat } = h;
    let t = 'plains';
    if (lat < 33.6 && lon > -2 && lon < 34.5 && !(lon > 29.6 && lon < 32.6 && lat > 29.8)) t = 'desert';
    if (lon <= -2 && lat < 31.2) t = 'desert';
    if (lon >= 34.5 && lat < 35.2 && ['IRQ', 'SAU', 'UK', 'FRA'].includes(h.own0) && lon > 35.6 && !(lon > 43 && lon < 47.5 && lat > 30.5 && lat < 34.2)) t = 'desert';
    if (lat > 60 && lon > 12) t = 'forest';
    if (h.own0 === 'FIN' || (h.own0 === 'SOV' && lat > 56.5)) t = 'forest';
    for (const [x, y, r] of g.forests) if (degDist(lon, lat, x, y) < r) t = 'forest';
    for (const [x, y, rx, ry] of g.marshes) if (((lon - x) / rx) ** 2 + ((lat - y) / ry) ** 2 < 1) t = 'marsh';
    for (const [x, y, r] of g.hillBlobs) if (degDist(lon, lat, x, y) < r && t !== 'marsh') t = 'hills';
    for (const [pts, w] of g.hills) if (lineDist(lon, lat, pts) < w) t = 'hills';
    for (const [pts, w] of g.mountains) {
      const d = lineDist(lon, lat, pts);
      if (d < w) t = 'mountain'; else if (d < w + 0.6 && t !== 'mountain') t = 'hills';
    }
    h.ter = t;
  }
}

// States: one seed (the city) per definition; land of the same owner is split by multi-source BFS.
function buildStates(defs) {
  const H_ = M.hexes, seeds = new Set();
  M.states = [];
  for (const d of defs) {
    const [tag, name, lon, lat] = d;
    let s = nearestHex(lon, lat, h => h.land && h.own0 === tag && !seeds.has(h.i));
    if (s < 0) { console.warn('no hex for state', name); continue; }
    seeds.add(s);
    const st = { id: M.states.length, def: d, tag, name, seed: s, hexes: [], adj: [], coastal: false, port: -1, region: -1 };
    M.states.push(st);
    H_[s].st = st.id;
  }
  const q = [...seeds];
  for (let k = 0; k < q.length; k++) {
    const h = H_[q[k]];
    for (const n of h.ln) { const N = H_[n]; if (N.st < 0 && N.own0 === h.own0) { N.st = h.st; q.push(n); } }
  }
  for (const h of H_) {
    if (!h.land || h.st >= 0) continue;
    let best = -1, bd = 1e9;
    for (const st of M.states) if (st.tag === h.own0) { const d = (H_[st.seed].x - h.x) ** 2 + (H_[st.seed].y - h.y) ** 2; if (d < bd) { bd = d; best = st.id; } }
    if (best < 0) for (const st of M.states) { const d = (H_[st.seed].x - h.x) ** 2 + (H_[st.seed].y - h.y) ** 2; if (d < bd) { bd = d; best = st.id; } }
    h.st = best;
  }
  for (const h of H_) if (h.land) M.states[h.st].hexes.push(h.i);
  for (const st of M.states) {
    const adj = new Set();
    for (const i of st.hexes) for (const n of H_[i].ln) if (H_[n].st !== st.id) adj.add(H_[n].st);
    st.adj = [...adj];
    st.coastal = st.hexes.some(i => H_[i].coast);
    if (st.coastal) {
      st.port = H_[st.seed].coast ? st.seed : st.hexes.filter(i => H_[i].coast).sort((a, b) => hexKm(a, st.seed) - hexKm(b, st.seed))[0];
      H_[st.port].port = true;
      for (const n of H_[st.port].nb) if (H_[n].sea >= 0 && !M.seas[H_[n].sea].ports.includes(st.port)) M.seas[H_[n].sea].ports.push(st.port);
    }
    if ((st.def[10] || 0) >= 15 && H_[st.seed].ter !== 'mountain') H_[st.seed].ter = 'urban';
  }
}

// Air regions: group states into ~5x5-hex buckets around their biggest city.
function buildRegions() {
  const H_ = M.hexes, buckets = {};
  for (const st of M.states) {
    const h = H_[st.seed], key = Math.floor(h.c / 6) + ',' + Math.floor(h.r / 6);
    const b = buckets[key] || (buckets[key] = []);
    b.push(st);
  }
  M.regions = [];
  for (const key in buckets) {
    const sts = buckets[key].sort((a, b) => (b.def[10] || 0) - (a.def[10] || 0) || b.def[4] - a.def[4]);
    const reg = { id: M.regions.length, name: sts[0].name, states: sts.map(s => s.id), hexes: [], cx: 0, cy: 0 };
    M.regions.push(reg);
    for (const st of sts) { st.region = reg.id; for (const i of st.hexes) { H_[i].air = reg.id; reg.hexes.push(i); } }
    reg.cx = reg.hexes.reduce((a, i) => a + H_[i].x, 0) / reg.hexes.length;
    reg.cy = reg.hexes.reduce((a, i) => a + H_[i].y, 0) / reg.hexes.length;
  }
}
