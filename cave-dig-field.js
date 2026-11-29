/* ==========================================================================
   cave-dig-field.js  —  THE RULE for water dug and ground painted by hand into a room of the caves' kit: what a list of
   strokes makes of a room's floor map (since 30 Nov 2026). Pure (no three.js, no page): cave-dig.js digs a room with it, on her phone as
   she draws and on every phone as a room comes up; tools/check-cave-level.mjs runs it to check what a room's "dig" makes.
   What a stroke is and what each does: cave-dig.js' header.

     digField(base, ops [, field])   base: a room's floor map as baked ({ nx, nz, x0, z0, cell, layers, fl, water }: its
                                     Int16 arrays, cm); ops: the strokes in order -> the field (makeField): for every column
                                     touched (field.touched[0 .. field.count)), the floor it is on (span), its ground as
                                     baked and now (G0, G), a stone's top over it (S; NaN none), its water now (W; NaN none), its flow, sand, ...; field.stones,
                                     field.churns. A field handed in is used again (what it touched last time cleared first)
     digFloor(M, field [, put, base])   the field written into a floor map (cave-room.js' floorMap: what cave-level.js and
                                     cave-ground.js read): its floors (a stone's top where one lies), its water, what is
                                     underfoot, the paint of what lies there (every stroke's, in their order: field.paint).
                                     put(array, index, value): how each is written (cave-dig.js keeps what was there, to put
                                     it back); base: the room's paint and steps as baked (what 🧽 brings back). -> { wet,
                                     written: [column, ...] }
     sprouts(M, field, base, light, size)   grass where a growing ground was painted (or filled) over ground that grew
                                     none: its tufts ({ count, root, rnd, lie, light }: cave-grass.js' plant), scattered as
                                     the bake scatters the room's own (TUFTS a m2 where the paint lies whole, by each cell's
                                     place in the underground: every phone grows them where hers did), none in water, on a
                                     stone, on laid stone or on steep ground. light(column) -> [r, g, b]: the rock's baked
                                     light there (0..255); size: the room's grass' { thick, tall } (its json's grassSize)
     roomReader(M, layout)           a room read: floorNear, waterNear, inPart, pick, makeOp (cave-dig.js' header says each)
     DIG, DIG_KINDS, PAINT_WAY, okOp(op)   the rule's numbers, the strokes' kinds, what a painted way lays, a stroke's shape
                                     checked; wander(x, z), clumpAt(x, z): the underground's own noise a painted edge and a
                                     way's clumps follow
   ========================================================================== */
const NONE = -32768;

export const DIG = {
  // her brushes' sizes (m): a stream's and a pool's half width at the surface, a fill's, a stone's
  sizes: { stream: [0.7, 1.1, 1.7], pool: [1.5, 2.4, 3.6], fill: [0.9, 1.6, 2.6], stone: [0.35, 0.6, 0.95],
    way: [1.03, 1.62, 2.35], patch: [1.0, 1.6, 2.4] },            // (ground painted by hand: a way's r, so that it shows as wide as the world above's, 0.7 / 1.1 / 1.6 m either side (r (WAY - SEEN)); a patch's)
  WAY: 1.15, WAY_RAG: 0.5, PATCH_RAG: 0.4, PATCH_EDGE: 0.6,       // a painted way's and patch's edge (as the bake lays a hand-painted one: tools/make-cave-room.py lies_on)
  SEEN: 0.47,                                                     // how much of a kind's paint shows it half (cave-ground.js lays a kind in from 0.32 to 0.62 of it): where a stroke's edge is seen
  CLUMPS: 0.12,                                                   // a way: this share of it left in clumps to the grass that lay there (the bake's paving "clumps")
  GROW_FULL: 0.35, TUFTS: 40, TUFT_TILT: 0.78,                    // grass where a growing ground was painted: full from this much of it, tufts a m2 there, none steeper (the bake's)
  DROP: 0.22, FALL: 0.008,                       // a stream's water: under the ground it starts on; how much it falls a metre at least
  D0: 0.08, SLOPE: 0.5, DEEP: 1.6,               // the water's depth: at the shore, more a metre in, at most
  BANK: 0.55, OUT: 4.0,                          // its banks: up this much a metre out from r (from D0 under its level), how far out they are cut
  LEVEE: 1.0, LEVEE_UNDER: 1.2,                  // within this of the shore lower ground is raised to the bank, unless this far under the water
  RING: 2, BEACH: 1.0,                           // columns of its surface laid past the shore; m of sand up the shore
  POOL_RIM: 0.8, POOL_UNDER: 0.12,               // a pool's level: under the lowest ground this far round it
  FILL_RIM: 1.2, FILL_EDGE: 0.8,                 // a fill: the ground it is brought up to is read this far round it; its eased edge
  STOREY: 2.0,                                   // m: a column's floor this near a stroke's own is the one it digs
  WET_DARK: 0.3,                                 // (as the bake's)
  STONE: { wide: 1.15, high: 0.78, up: 0.3, lumpy: 0.2 },      // a stone's shape (of its size r): x, y, its middle over the ground (of its y)
  RAPID: 0.2, RAPID_FULL: 0.6,                   // m a stream's water falls within 2 m: a rapid; its churn at its widest from this drop
  MARGIN: 8.5,                                   // m round a stroke worked out again when it is laid (its banks, how deep the water is)
};
export const DIG_KINDS = ['stream', 'pool', 'fill', 'stone', 'paint'];
// what a paint stroke may lay ("on"): a kind of ground the room has (its floor map's kinds), or 'base': the room's own ground
// as baked, back. 'paving' is a way (a way's width and edge); the rest are patches
export const PAINT_WAY = 'paving';
const num = (v) => typeof v === 'number' && Number.isFinite(v);
export const okOp = (o) => !!o && typeof o === 'object' && DIG_KINDS.includes(o.k) && num(o.r) && o.r > 0 && o.r < 10 &&
  (o.k === 'stone' ? Array.isArray(o.at) && o.at.length === 3 && o.at.every(num)
    : Array.isArray(o.pts) && o.pts.length > 0 && o.pts.length < 4000 && o.pts.every((p) => Array.isArray(p) && p.length >= 3 && p.every(num)) && (o.k !== 'pool' || num(o.w)) &&
      (o.k !== 'paint' || (typeof o.on === 'string' && /^[a-z]+$/.test(o.on))));

// ---- the underground's own wander, for a painted edge and a way's clumps: smooth value noise by the place in the world
// (the same on every phone, and across a mouth on both rooms), -1..1
const hash2 = (i, j, s) => { let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(s | 0, 2246822519)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const vnoise = (x, z, s) => {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const p = hash2(i, j, s), q = hash2(i + 1, j, s), r = hash2(i, j + 1, s), w = hash2(i + 1, j + 1, s);
  return (p + (q - p) * a) * (1 - b) + (r + (w - r) * a) * b;
};
export const wander = (x, z, s = 9, scale = 1.7) => { const f = 1 / scale; return (vnoise(x * f, z * f, s) * 0.67 + vnoise(x * f * 2.03 + 17.1, z * f * 2.03 - 9.3, s + 1) * 0.33) * 2 - 1; };
// a way's clumps: the highest CLUMPS of the underground's noise (its cut found once, from a fixed sample of it), each clump
// half a metre or so; 0..1
let clumpCut = null;
export const clumpAt = (x, z) => {
  if (clumpCut === null) { const s = []; for (let i = 0; i < 96; i++) for (let j = 0; j < 96; j++) s.push(wander(i * 0.37, j * 0.37, 23, 0.9)); s.sort((a, b) => a - b); clumpCut = s[Math.floor(s.length * (1 - DIG.CLUMPS))]; }
  return Math.min(1, Math.max(0, (wander(x, z, 23, 0.9) - clumpCut) / 0.04));
};

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const cm = (v) => Math.round(v * 100) / 100;

// ---- the distance from every cell of a grid to its nearest site (squared, in cells), and which site that is
// (Felzenszwalb and Huttenlocher's: exact, in two passes of one dimension)
const BIG = 1e12;
function dt1(f, n, d, arg, v, z) {
  let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; arg[q] = v[k];
  }
}
function edt(sites, w, h) {                    // sites: 1 = a site; cell (i, j) at i * h + j
  const m = Math.max(w, h), f = new Float64Array(m), d = new Float64Array(m), arg = new Int32Array(m), v = new Int32Array(m), z = new Float64Array(m + 1);
  const g = new Float64Array(w * h), ga = new Int32Array(w * h), d2 = new Float64Array(w * h), at = new Int32Array(w * h);
  for (let i = 0; i < w; i++) {
    for (let j = 0; j < h; j++) f[j] = sites[i * h + j] ? 0 : BIG;
    dt1(f, h, d, arg, v, z);
    for (let j = 0; j < h; j++) { g[i * h + j] = d[j]; ga[i * h + j] = arg[j]; }
  }
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) f[i] = g[i * h + j];
    dt1(f, w, d, arg, v, z);
    for (let i = 0; i < w; i++) { const p = arg[i]; d2[i * h + j] = d[i]; at[i * h + j] = d[i] < BIG / 2 ? p * h + ga[p * h + j] : -1; }
  }
  return { d2, at };
}

// ---- WHAT THE STROKES MAKE OF THE ROOM: its floor map as baked (base: nx, nz, x0, z0, cell, layers, fl, water: the
// floor map's own, in cm) and the strokes in order -> the field: for each column touched (touched[0..count)), the floor it
// is on (span), its ground as baked and now (G0, G), its water now (W; NaN none), ... (pure: the checker runs it too)
export function makeField(n) {
  const f32 = () => new Float32Array(n);
  return {
    n, count: 0, touched: new Int32Array(1024), span: new Int8Array(n).fill(-1),
    G0: f32(), G: f32(), S: f32(), baseW: f32(), lev: f32(), W: f32(), fx: f32(), fz: f32(), sand: f32(), filled: f32(), wetW: f32(), e: f32(),
    wet: new Uint8Array(n), stone: new Uint8Array(n), moss: new Uint8Array(n), stones: [], churns: [],
    paint: new Map(),           // column -> what the strokes laid on its floor, in the order they were made: [on, amount, clump]
  };
}
export function digField(base, ops, F = null) {
  const { nx, nz, x0, z0, cell } = base, n = nx * nz, K = base.layers || 1, fl = base.fl, wa = base.water;
  if (!F) F = makeField(n);
  for (let t = 0; t < F.count; t++) {          // (the last field's columns made as none were)
    const k = F.touched[t];
    F.span[k] = -1; F.wet[k] = 0; F.stone[k] = 0; F.moss[k] = 0; F.sand[k] = 0; F.filled[k] = 0; F.fx[k] = 0; F.fz[k] = 0; F.e[k] = 0;
  }
  F.count = 0; F.stones = []; F.churns = []; F.paint.clear();
  const lay = (k, on, a, clump = 0) => { if (!(a > 0.004)) return; let l = F.paint.get(k); if (!l) F.paint.set(k, (l = [])); l.push([on, Math.min(1, a), clump]); };
  const nearest = (k, y) => {                  // the floor of column k nearest height y (within STOREY): its span, or -1
    let best = DIG.STOREY, at = -1;
    for (let s = 0; s < K; s++) { const f = fl[s * n + k]; if (f === NONE) break; const d = Math.abs(f / 100 - y); if (d < best) { best = d; at = s; } }
    return at;
  };
  const touch = (k, y) => {                    // column k, on its floor nearest y: true if it is this stroke's to work on
    if (F.span[k] >= 0) return Math.abs(F.G0[k] - y) <= DIG.STOREY;
    const s = nearest(k, y);
    if (s < 0) return false;
    const q = s * n + k, g = fl[q] / 100, w = wa && wa[q] !== NONE ? wa[q] / 100 : NaN;
    F.span[k] = s; F.G0[k] = g; F.G[k] = g; F.S[k] = NaN; F.baseW[k] = w; F.wet[k] = w > g + 0.02 ? 1 : 0;
    F.lev[k] = NaN; F.W[k] = NaN; F.wetW[k] = NaN;
    if (F.count === F.touched.length) { const t2 = new Int32Array(F.count * 2); t2.set(F.touched); F.touched = t2; }
    F.touched[F.count++] = k;
    return true;
  };
  // a window of columns round a stroke, and how near each is to its line (its segment, and how far along it)
  const windowOf = (pts, reach) => {
    let ax = Infinity, bx = -Infinity, az = Infinity, bz = -Infinity;
    for (const p of pts) { ax = Math.min(ax, p[0]); bx = Math.max(bx, p[0]); az = Math.min(az, p[2]); bz = Math.max(bz, p[2]); }
    const i0 = Math.max(0, Math.floor((ax - reach - x0) / cell)), i1 = Math.min(nx - 1, Math.ceil((bx + reach - x0) / cell));
    const j0 = Math.max(0, Math.floor((az - reach - z0) / cell)), j1 = Math.min(nz - 1, Math.ceil((bz + reach - z0) / cell));
    return { i0, j0, w: Math.max(0, i1 - i0 + 1), h: Math.max(0, j1 - j0 + 1), reach };
  };
  const nearLine = (pts, win) => {
    const { i0, j0, w, h, reach } = win, m = w * h;
    const dist = new Float32Array(m).fill(1e9), seg = new Int32Array(m).fill(-1), par = new Float32Array(m);
    const segs = Math.max(1, pts.length - 1);
    for (let a = 0; a < segs; a++) {
      const A = pts[a], B = pts[Math.min(a + 1, pts.length - 1)];
      const ax = A[0], az = A[2], dx = B[0] - ax, dz = B[2] - az, L2 = dx * dx + dz * dz;
      const ia = Math.max(i0, Math.floor((Math.min(ax, B[0]) - reach - x0) / cell)), ib = Math.min(i0 + w - 1, Math.ceil((Math.max(ax, B[0]) + reach - x0) / cell));
      const ja = Math.max(j0, Math.floor((Math.min(az, B[2]) - reach - z0) / cell)), jb = Math.min(j0 + h - 1, Math.ceil((Math.max(az, B[2]) + reach - z0) / cell));
      for (let i = ia; i <= ib; i++) for (let j = ja; j <= jb; j++) {
        const px = x0 + i * cell, pz = z0 + j * cell;
        const t = L2 > 1e-9 ? Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / L2)) : 0;
        const ex = ax + dx * t - px, ez = az + dz * t - pz, dd = Math.sqrt(ex * ex + ez * ez), c = (i - i0) * h + (j - j0);
        if (dd < dist[c]) { dist[c] = dd; seg[c] = a; par[c] = t; }
      }
    }
    return { dist, seg, par };
  };
  const along = (pts, L, c, e) => {           // a stroke's number e at the point of its line nearest cell c
    const a = L.seg[c], b = Math.min(a + 1, pts.length - 1), t = L.par[c];
    return pts[a][e] + (pts[b][e] - pts[a][e]) * t;
  };
  // the columns of a window (by cell): their column, -1 where it is none of this stroke's
  const columnsOf = (pts, win, L) => {
    const { i0, j0, w, h, reach } = win, ks = new Int32Array(w * h).fill(-1);
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
      const c = i * h + j;
      if (L.dist[c] > reach) continue;
      const k = (i0 + i) * nz + (j0 + j);
      if (touch(k, along(pts, L, c, 1))) ks[c] = k;
    }
    return ks;
  };

  const water = (op) => {
    const pts = op.pts, r = op.r, pool = op.k === 'pool';
    const win = windowOf(pts, r + DIG.OUT + 0.5);
    if (!win.w || !win.h) return;
    const L = nearLine(pts, win), ks = columnsOf(pts, win, L), m = win.w * win.h;
    const levelAt = (c) => (pool ? op.w : along(pts, L, c, 3));
    // what it covers (within r of its line): its water, at its level, running along it; its bed, deeper further in from its
    // shore (by the line itself: a shore that follows the stroke, not the columns). Where water already stands higher (the
    // room's own, an earlier stroke's) it stays as it is: a stroke never lowers water; there they meet as a fall
    for (let c = 0; c < m; c++) {
      const k = ks[c], d = L.dist[c];
      if (k < 0 || d > r) continue;
      const lv = levelAt(c), had = F.wet[k] === 2 ? F.lev[k] : F.wet[k] === 1 ? F.baseW[k] : NaN;
      if (had > lv + 0.02) continue;
      F.wet[k] = 2; F.filled[k] = 0; F.lev[k] = lv; F.fx[k] = 0; F.fz[k] = 0;
      if (!pool) {
        const a = L.seg[c], b = Math.min(a + 1, pts.length - 1), dx = pts[b][0] - pts[a][0], dz = pts[b][2] - pts[a][2], run = Math.hypot(dx, dz);
        if (run > 1e-6) { const speed = 0.45 + 6.0 * Math.max(0, (pts[a][3] - pts[b][3]) / run); F.fx[k] = dx / run * speed; F.fz[k] = dz / run * speed; }
      }
      const e = r - d, bed = lv - Math.min(DIG.DEEP, DIG.D0 + DIG.SLOPE * e);
      F.e[k] = e;
      if (bed < F.G[k]) F.G[k] = bed;
      F.sand[k] = 1; F.wetW[k] = lv; lay(k, 'sand', 1);
    }
    // its banks (the dry ground out to OUT m past r): from D0 under its level at r, up BANK a metre further out (its shore
    // line, where the water is gone, a few centimetres past r); higher ground cut down to that, lower ground within LEVEE
    // raised to it (a bank holds the water; not where it is more than LEVEE_UNDER under the water: an edge)
    for (let c = 0; c < m; c++) {
      const k = ks[c], o = L.dist[c] - r;
      if (k < 0 || F.wet[k] !== 0 || o <= 0 || o > DIG.OUT) continue;
      const lv = levelAt(c), bank = lv - DIG.D0 + DIG.BANK * o;
      if (o <= DIG.LEVEE && F.G[k] < bank && F.G[k] > lv - DIG.LEVEE_UNDER) F.G[k] = bank;
      else if (F.G[k] > bank) F.G[k] = bank;
      if (o <= 2.5) F.wetW[k] = F.wetW[k] === F.wetW[k] ? Math.max(F.wetW[k], lv) : lv;
      if (o < DIG.BEACH) { F.sand[k] = Math.max(F.sand[k], 1 - o / DIG.BEACH); lay(k, 'sand', 1 - o / DIG.BEACH); }
    }
  };

  const fill = (op) => {
    const pts = op.pts, r = op.r, edge = Math.min(DIG.FILL_EDGE, r * 0.6);
    const win = windowOf(pts, r + 0.5);
    if (!win.w || !win.h) return;
    const L = nearLine(pts, win), m = win.w * win.h;
    for (let c = 0; c < m; c++) {
      if (L.dist[c] > r) continue;
      const k = (win.i0 + ((c / win.h) | 0)) * nz + (win.j0 + (c % win.h));
      if (!touch(k, along(pts, L, c, 1))) continue;
      const kk = sm(r, r - edge, L.dist[c]), f = along(pts, L, c, 3);
      if (f > F.G[k]) F.G[k] += (f - F.G[k]) * kk;
      if (kk > 0.5) { F.wet[k] = 0; F.lev[k] = NaN; F.fx[k] = 0; F.fz[k] = 0; F.e[k] = 0; F.wetW[k] = NaN; }
      F.sand[k] *= 1 - kk; F.filled[k] = Math.max(F.filled[k], kk); lay(k, 'grow', kk);
    }
  };

  // ground painted by hand: a way (its width and edge as the bake lays a hand-painted way's, clumps of the grass that lay
  // there left in it) or a patch of a kind, or the room's own ground back ('base')
  const paint = (op) => {
    const pts = op.pts, r = op.r, way = op.on === PAINT_WAY;
    const win = windowOf(pts, r + 1.0);
    if (!win.w || !win.h) return;
    const L = nearLine(pts, win), m = win.w * win.h;
    for (let c = 0; c < m; c++) {
      const d = L.dist[c];
      if (d > r + 1.0) continue;
      const i = win.i0 + ((c / win.h) | 0), j = win.j0 + (c % win.h), k = i * nz + j, x = x0 + i * cell, z = z0 + j * cell;
      const rag = wander(x, z);
      const a = way ? (DIG.WAY - (d + rag * DIG.WAY_RAG) / r) : (0.5 + ((r - d) + rag * DIG.PATCH_RAG) / DIG.PATCH_EDGE);
      if (!(a > 0.004) || !touch(k, along(pts, L, c, 1))) continue;
      lay(k, op.on, Math.min(1, a), way ? clumpAt(x, z) : 0);
    }
  };

  // a stone: seated on the ground as every other stroke left it (and on a stone laid before it there); its top is kept
  // apart from the ground (S): the rock stays where the ground is, the stone is drawn of its own (cave-dig.js)
  const topAt = (k) => (F.S[k] === F.S[k] ? Math.max(F.G[k], F.S[k]) : F.G[k]);
  const stone = (op) => {
    const [x, y, z] = op.at, r = op.r, rx = r * DIG.STONE.wide, ry = r * DIG.STONE.high, rz = r, a = op.turn || 0;
    const ic = Math.round((x - x0) / cell), jc = Math.round((z - z0) / cell), kc = ic * nz + jc;
    if (ic < 0 || jc < 0 || ic >= nx || jc >= nz || !touch(kc, y)) return;
    const yc = topAt(kc) + ry * DIG.STONE.up, ca = Math.cos(a), sa = Math.sin(a), R = Math.ceil(Math.max(rx, rz) / cell) + 1;
    for (let i = ic - R; i <= ic + R; i++) for (let j = jc - R; j <= jc + R; j++) {
      if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
      const dx = x0 + i * cell - x, dz = z0 + j * cell - z, u = dx * ca + dz * sa, v = -dx * sa + dz * ca;
      const q2 = (u / rx) * (u / rx) + (v / rz) * (v / rz);
      if (q2 >= 1) continue;
      const k = i * nz + j;
      if (!touch(k, y)) continue;
      const top = yc + ry * Math.sqrt(1 - q2);
      if (top > topAt(k)) { F.S[k] = top; F.stone[k] = 1; F.sand[k] = 0; }
    }
    F.stones.push({ x, y: yc, z, rx, ry, rz, a, seed: op.seed || 1 });
  };

  for (const op of ops) {                     // the ground's strokes in order; then the stones, each on the ground they left
    if (!okOp(op)) continue;
    if (op.k === 'stream' || op.k === 'pool') water(op);
    else if (op.k === 'fill') fill(op);
    else if (op.k === 'paint') paint(op);
  }
  for (const op of ops) if (okOp(op) && op.k === 'stone') stone(op);

  // its water now: the strokes', the room's own where none took it away; and its surface laid RING columns past its shore
  let ia = nx, ib = -1, ja = nz, jb = -1;
  for (let t = 0; t < F.count; t++) {
    const k = F.touched[t];
    F.W[k] = F.wet[k] === 2 ? F.lev[k] : F.wet[k] === 1 ? F.baseW[k] : NaN;
    if (F.wet[k] === 2) { const i = (k / nz) | 0, j = k % nz; ia = Math.min(ia, i); ib = Math.max(ib, i); ja = Math.min(ja, j); jb = Math.max(jb, j); }
  }
  if (ib >= 0) {
    const R = DIG.RING + 1, i0 = Math.max(0, ia - R), j0 = Math.max(0, ja - R), w = Math.min(nx - 1, ib + R) - i0 + 1, h = Math.min(nz - 1, jb + R) - j0 + 1;
    const sites = new Uint8Array(w * h);
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { const k = (i0 + i) * nz + j0 + j; sites[i * h + j] = F.span[k] >= 0 && F.wet[k] === 2 ? 1 : 0; }
    const E = edt(sites, w, h);
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
      const c = i * h + j, k = (i0 + i) * nz + j0 + j;
      if (F.span[k] < 0 || F.wet[k] || E.at[c] < 0 || E.d2[c] > DIG.RING * DIG.RING + 0.01) continue;
      const kn = (i0 + ((E.at[c] / h) | 0)) * nz + j0 + (E.at[c] % h);
      F.W[k] = F.lev[kn]; F.fx[k] = F.fx[kn]; F.fz[k] = F.fz[kn];
    }
  }
  for (let t = 0; t < F.count; t++) {
    const k = F.touched[t];
    if (F.stone[k] && !(F.S[k] < F.W[k] + 0.05)) { F.moss[k] = 1; lay(k, 'moss', 1); }      // (a stone's top out of the water: moss)
  }
  // a rapid: where a stream's water falls RAPID within 2 m, the churn at its foot
  for (const op of ops) {
    if (!okOp(op) || op.k !== 'stream') continue;
    const P = op.pts;
    let s0 = 0, i = 0;
    const run = [0];
    for (let q = 1; q < P.length; q++) run.push(run[q - 1] + Math.hypot(P[q][0] - P[q - 1][0], P[q][2] - P[q - 1][2]));
    while (i < P.length) {
      let j = i + 1;
      while (j < P.length && run[j] - run[i] <= 2.0 && P[i][3] - P[j][3] < DIG.RAPID) j++;
      if (j < P.length && P[i][3] - P[j][3] >= DIG.RAPID && run[j] - run[i] <= 2.0) {
        let f = j;
        while (f + 1 < P.length && P[f][3] - P[f + 1][3] > 0.05 && run[f + 1] - run[j] < 2.0) f++;      // (on to where it runs level again)
        F.churns.push([P[f][0], P[f][3], P[f][2], (0.35 + 0.5 * op.r) * Math.min(1, Math.max(0.35, (P[i][3] - P[f][3]) / DIG.RAPID_FULL))]);      // (smaller for a smaller drop)
        i = f + 1; s0 = run[f];
      } else i++;
    }
    void s0;
  }
  return F;
}


// ---- the field written into a floor map: floors (a stone's top: she stands on it), water (the strokes', and their surface
// past the shore; none where the ground was brought back), and what lies on the floor: every stroke's paint laid in the
// order the strokes were made, over the room's own as baked (a water's sand on its bed and up its shore; the room's growing
// ground where it was filled; moss on a stone's top out of the water; a kind painted by hand; 'base': the room's own back),
// and what is underfoot then (the topmost kind with more than half of it lying there, as the bake says it; on laid stone
// as baked). A room with none of the kinds a stroke lays: the nearest it has ('grow': its growing ground; 'sand': its sand,
// earth or paving); a kind it has not at all is not laid. `base`: the room's own paint and steps as baked (for 'base')
export function digFloor(M, F, put = (a, i, v) => { a[i] = v; }, base = null) {
  const n = M.nx * M.nz, kinds = M.kinds || [], named = (name) => kinds.find((k) => k.name === name) || null;
  const SAND = named('sand') || named('earth') || named('paving'), GROW = kinds.find((k) => k.grows) || named('moss'), MOSS = named('moss') || GROW;
  const growing = kinds.filter((k) => k.grows);
  const kindOf = (on) => (on === 'sand' ? SAND : on === 'grow' ? GROW : on === 'moss' ? MOSS : named(on));
  const steps = M.steps || [], stepOf = (kind) => (kind ? Math.max(0, steps.indexOf(kind.step)) : 0);
  const byte = (q, k2) => { const a = k2.at, arr = a <= 2 ? M.paint : M.paint2; return arr ? arr[a <= 2 ? q * 4 + a : q * 4 + a - 3] : 0; };
  const setByte = (q, k2, v) => { const a = k2.at, arr = a <= 2 ? M.paint : M.paint2; if (!arr) return; const i = a <= 2 ? q * 4 + a : q * 4 + a - 3; v = Math.max(0, Math.min(255, Math.round(v))); if (arr[i] !== v) put(arr, i, v); };
  const grownAt = (q) => { let s = 0; for (const k2 of growing) s += byte(q, k2); return Math.min(1, s / 255 / 0.5); };
  let wet = 0;
  const written = [];
  for (let t = 0; t < F.count; t++) {
    const k = F.touched[t], q = F.span[k] * n + k, laid = F.paint.get(k);
    const changed = Math.abs(F.G[k] - F.G0[k]) > 0.004 || F.wet[k] === 2 || F.filled[k] > 0 || F.stone[k] || (F.W[k] === F.W[k] && F.wet[k] !== 1) || !!laid;
    if (!changed) continue;
    written.push(k);
    put(M.fl, q, Math.max(-32767, Math.min(32767, Math.round(topOf(F, k) * 100))));
    if (M.water) {
      if (F.W[k] === F.W[k] && F.wet[k] !== 1) put(M.water, q, Math.round(F.W[k] * 100));
      else if (F.wet[k] === 0 && F.filled[k] > 0.5 && M.water[q] !== NONE) put(M.water, q, NONE);
    }
    if (F.wet[k] === 2) wet++;
    if (laid) for (const [on, amount, clump] of laid) {
      if (on === 'base') {                       // (the room's own ground as baked, back by this much)
        if (!base) continue;
        for (const k2 of kinds) { const a = k2.at, arr = a <= 2 ? base.paint : base.paint2; if (arr) setByte(q, k2, byte(q, k2) + ((arr[a <= 2 ? q * 4 + a : q * 4 + a - 3]) - byte(q, k2)) * amount); }
        continue;
      }
      const kind = kindOf(on);
      if (!kind) continue;
      const a = clump > 0 ? amount * (1 - clump * grownAt(q)) : amount;          // (a way's clumps: the grass that lay there before, left)
      for (const k2 of kinds) setByte(q, k2, k2 === kind ? Math.max(byte(q, k2), a * 255) : byte(q, k2) * (1 - a));
    }
    if (M.step && !(M.paint[q * 4 + 3] >= 128)) {          // (what is underfoot: the topmost kind lying there, as the bake says it)
      let want = laid || F.filled[k] > 0 ? 0 : M.step[q];
      if (laid || F.filled[k] > 0) for (const k2 of kinds) if (byte(q, k2) >= 128) want = stepOf(k2);
      if (base && base.step && laid && laid.some(([on]) => on === 'base') && !kinds.some((k2) => byte(q, k2) >= 128)) want = base.step[q];
      if (want !== M.step[q]) put(M.step, q, want);
    }
  }
  return { wet, written };
}
// the floor of a column the field touched: a stone's top where one lies, else the ground
export const topOf = (F, k) => (F.stone[k] ? Math.max(F.G[k], F.S[k]) : F.G[k]);

// ---- A ROOM READ (its floor map M as it is now, and its layout L: bounds, open mouths): its floor and water at a spot (on
// the floor nearest a height), where a line of sight first meets a floor, what is the room's own to dig, and a stroke made
// as she drew it (makeOp: cave-dig.js' header)
export function roomReader(M, L) {
  const { nx, nz, x0, z0, cell } = M, n = nx * nz, K = M.layers || 1;
  const colAt = (x, z) => {
    const i = Math.round((x - x0) / cell), j = Math.round((z - z0) / cell);
    return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : i * nz + j;
  };
  const spanNear = (k, y, tol, fl = M.fl) => {
    let best = tol, at = -1;
    for (let s = 0; s < K; s++) { const f = fl[s * n + k]; if (f === NONE) break; const d = Math.abs(f / 100 - y); if (d < best) { best = d; at = s; } }
    return at;
  };
  const floorNear = (x, z, y, tol = DIG.STOREY, fl = M.fl) => {
    const k = colAt(x, z); if (k < 0) return NaN;
    const s = spanNear(k, y, tol, fl); return s < 0 ? NaN : fl[s * n + k] / 100;
  };
  const waterNear = (x, z, y, tol = DIG.STOREY, fl = M.fl, wa = M.water) => {
    const k = colAt(x, z); if (k < 0) return NaN;
    const s = spanNear(k, y, tol, fl); if (s < 0) return NaN;
    const q = s * n + k, w = !wa || wa[q] === NONE ? NaN : wa[q] / 100;
    return w > fl[q] / 100 + 0.02 ? w : NaN;
  };
  const airSpan = (k, y) => {
    for (let s = 0; s < K; s++) { const f = M.fl[s * n + k]; if (f === NONE) break; if (y >= f / 100 - 0.02 && y <= M.ce[s * n + k] / 100) return s; }
    return -1;
  };
  const pick = (o, d) => {
    let was = -1, a = 0;
    for (let t = 0.2; t < 400; t += 0.25) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, k = colAt(x, z);
      if (k < 0) { if (was >= 0) return null; continue; }
      if (airSpan(k, y) >= 0) { was = k; a = t; continue; }
      if (was < 0) continue;                    // (not yet in the room's air)
      let lo = a, hi = t;
      for (let q = 0; q < 10; q++) { const m = (lo + hi) / 2, mx = o.x + d.x * m, my = o.y + d.y * m, mz = o.z + d.z * m, mk = colAt(mx, mz); if (mk >= 0 && airSpan(mk, my) >= 0) lo = m; else hi = m; }
      const hx = o.x + d.x * hi, hy = o.y + d.y * hi, hz = o.z + d.z * hi, g = floorNear(hx, hz, hy, 0.7);
      return g === g ? { x: hx, y: g, z: hz } : null;
    }
    return null;
  };
  // the room's own part of the underground, less a metre and more at each open mouth (the room beyond knows it as baked)
  const b = L.bounds, open = (L.mouths || []).filter((m) => m.open);
  const inPart = (x, z) => {
    if (x < b[0] + 1 || x > b[3] - 1 || z < b[2] + 1 || z > b[5] - 1) return false;
    for (const m of open) { const v = m.axis === 0 ? x : z, at = m.at[m.axis]; if (m.sign > 0 ? v > at - 1.5 : v < at + 1.5) return false; }
    return true;
  };

  // ---- a stroke as she drew it, made a stroke to keep (on the room as it is now; `was`: the room's floors and water as
  // they were before a stroke still being drawn, so it is worked out on the room without itself)
  function makeOp(kind, size, points, y, was = null, on = null) {
    if (!DIG_KINDS.includes(kind) || (kind === 'paint' && !on)) return null;
    const sz = Math.max(0, Math.min(2, size | 0)), r = kind === 'paint' ? DIG.sizes[on === PAINT_WAY ? 'way' : 'patch'][sz] : DIG.sizes[kind][sz];
    const fl = was ? was.fl : M.fl, wa = was ? was.water : M.water;
    const P = [];
    let yPrev = y;
    for (const [x, z] of points) {
      if (!inPart(x, z)) continue;
      const g = floorNear(x, z, yPrev, 1.6, fl);
      if (!(g === g)) continue;
      yPrev = g; P.push([x, g, z]);
    }
    if (!P.length) return null;
    const id = 'd' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    if (kind === 'stone') return { id, k: 'stone', r, at: P[0].map(cm), turn: cm(Math.random() * Math.PI), seed: 1 + Math.floor(Math.random() * 97) };
    if (P.length === 1) P.push([P[0][0] + 0.3, P[0][1], P[0][2] + 0.1]);          // (a touch: a dab)
    if (kind === 'paint') return { id, k: 'paint', on, r, pts: P.map((p) => p.map(cm)) };
    if (kind === 'stream') {
      let lv = NaN;
      for (let i = 0; i < P.length; i++) {
        const w = waterNear(P[i][0], P[i][2], P[i][1], 0.9, fl, wa), want = w === w ? w : P[i][1] - DIG.DROP;
        lv = i === 0 ? want : Math.min(lv - DIG.FALL * Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]), want);
        P[i].push(lv);
      }
      return { id, k: 'stream', r, pts: P.map((p) => p.map(cm)) };
    }
    // the columns round its line: within r (and their water), and on its rim
    const near = (reach) => {
      const out = [];
      let ia = Infinity, ib = -Infinity, ja = Infinity, jb = -Infinity;
      for (const p of P) { ia = Math.min(ia, p[0]); ib = Math.max(ib, p[0]); ja = Math.min(ja, p[2]); jb = Math.max(jb, p[2]); }
      for (let i = Math.max(0, Math.floor((ia - reach - x0) / cell)); i <= Math.min(nx - 1, Math.ceil((ib + reach - x0) / cell)); i++)
        for (let j = Math.max(0, Math.floor((ja - reach - z0) / cell)); j <= Math.min(nz - 1, Math.ceil((jb + reach - z0) / cell)); j++) {
          const px = x0 + i * cell, pz = z0 + j * cell;
          let best = Infinity, yb = P[0][1];
          for (let a = 0; a < P.length; a++) {
            const A = P[a], B = P[Math.min(a + 1, P.length - 1)], dx = B[0] - A[0], dz = B[2] - A[2], L2 = dx * dx + dz * dz;
            const t = L2 > 1e-9 ? Math.min(1, Math.max(0, ((px - A[0]) * dx + (pz - A[2]) * dz) / L2)) : 0;
            const d = Math.hypot(A[0] + dx * t - px, A[2] + dz * t - pz);
            if (d < best) { best = d; yb = A[1] + (B[1] - A[1]) * t; }
          }
          if (best <= reach) out.push({ k: i * nz + j, d: best, y: yb, x: px, z: pz });
        }
      return out;
    };
    if (kind === 'pool') {
      let w = Infinity, rim = Infinity, sum = 0, c = 0;
      for (const p of near(r + DIG.POOL_RIM)) {
        const s = spanNear(p.k, p.y, 1.6, fl); if (s < 0) continue;
        const q = s * n + p.k, g = fl[q] / 100, ww = !wa || wa[q] === NONE ? NaN : wa[q] / 100;
        if (p.d <= r) { if (ww > g + 0.02) w = Math.min(w, ww); sum += g; c++; }
        else if (!(ww > g + 0.02)) rim = Math.min(rim, g);
      }
      const lv = w < Infinity ? w : rim < Infinity ? rim - DIG.POOL_UNDER : (c ? sum / c : P[0][1]) - 0.4;
      return { id, k: 'pool', r, pts: P.map((p) => p.map(cm)), w: cm(lv) };
    }
    // a fill: up to the dry ground round each of its points
    const round = near(r + DIG.FILL_RIM);
    for (const p of P) {
      const hs = [];
      let top = p[1];
      for (const c of round) {
        const d = Math.hypot(c.x - p[0], c.z - p[2]);
        if (d > r + DIG.FILL_RIM) continue;
        const s = spanNear(c.k, p[1], 1.6, fl); if (s < 0) continue;
        const q = s * n + c.k, g = fl[q] / 100, ww = !wa || wa[q] === NONE ? NaN : wa[q] / 100;
        if (d <= r) top = Math.max(top, ww > g + 0.02 ? ww + 0.12 : g);
        else if (!(ww > g + 0.02)) hs.push(g);
      }
      hs.sort((u, v) => u - v);
      p.push(Math.max(p[1], hs.length ? hs[hs.length >> 1] : top));
    }
    return { id, k: 'fill', r, pts: P.map((p) => p.map(cm)) };
  }

  return { floorNear, waterNear, inPart, pick, makeOp };
}

// ---- GRASS WHERE A GROWING GROUND WAS LAID BY HAND (the user, of painting grass in the caves: "งอกจริงตามที่ทา"): on every
// column whose growing ground the strokes brought up past what the bake laid, tufts for the part of it that is new, as the
// bake scatters a room's own (tools/make-cave-room.py scatter: TUFTS a m2 at its thickest, each cell's number and each
// tuft's spot and dice by the cell's place in the underground)
const rnd3 = (a, b, c, s) => { let h = (Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ Math.imul(c | 0, 83492791) ^ Math.imul(s | 0, 2654435761)) | 0; h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
export function sprouts(M, F, base, light, size = null) {
  const thick = size && num(size.thick) ? size.thick : 1, tallBy = size && num(size.tall) ? size.tall : 1;
  const { nx, nz, x0, z0, cell } = M, n = nx * nz, kinds = M.kinds || [], growing = kinds.filter((k) => k.grows);
  const grown = (P1, P2, q) => { let s = 0; for (const k2 of growing) { const a = k2.at, arr = a <= 2 ? P1 : P2; if (arr) s += (k2.grows || 1) * arr[a <= 2 ? q * 4 + a : q * 4 + a - 3]; } return Math.min(1, s / 255 / DIG.GROW_FULL); };
  const out = { root: [], rnd: [], lie: [], light: [] };
  if (!growing.length || !base) return { count: 0, root: new Float32Array(0), rnd: new Uint8Array(0), lie: new Uint8Array(0), light: new Uint8Array(0) };
  const topAt = (k, y) => (F.span[k] >= 0 && Math.abs(F.G0[k] - y) < 1.0 ? topOf(F, k) : NaN);
  for (let t = 0; t < F.count; t++) {
    const k = F.touched[t], q = F.span[k] * n + k;
    if (!F.paint.has(k) && !(F.filled[k] > 0)) continue;
    if (F.stone[k] || M.paint[q * 4 + 3] >= 128) continue;
    const extra = grown(M.paint, M.paint2, q) - grown(base.paint, base.paint2, q);
    if (!(extra > 0.05)) continue;
    const i = (k / nz) | 0, j = k % nz, y = topOf(F, k);
    if (F.W[k] === F.W[k] && F.W[k] > y - 0.03) continue;
    const xs = (a, b) => (a === a && b === b ? (a - b) : NaN);
    let hx = i > 0 && i < nx - 1 ? xs(topAt(k + nz, F.G0[k]), topAt(k - nz, F.G0[k])) / (2 * cell) : 0;
    let hz = j > 0 && j < nz - 1 ? xs(topAt(k + 1, F.G0[k]), topAt(k - 1, F.G0[k])) / (2 * cell) : 0;
    if (hx !== hx) hx = 0; if (hz !== hz) hz = 0;
    if (Math.hypot(hx, hz) > DIG.TUFT_TILT) continue;
    const x = x0 + i * cell, z = z0 + j * cell, gi = Math.round(x / (cell / 2)), gj = Math.round(z / (cell / 2)), gy = Math.round(y / 1.4);
    const count = Math.floor(extra * thick * DIG.TUFTS * cell * cell + rnd3(gi, gj, gy, 31));
    const L = light(k);
    for (let c = 0; c < count; c++) {
      const d = [0, 1, 2, 3, 4, 5].map((e) => rnd3(gi, gj, gy * 64 + c, 32 + e));
      const dx = (d[0] - 0.5) * cell, dz = (d[1] - 0.5) * cell, px = x + dx, pz = z + dz;
      const clump = wander(px, pz, 13, 1.6) * 0.5, tall = Math.min(2, Math.max(0.2, (0.66 + 0.9 * clump) * (0.8 + 0.4 * d[2]) * tallBy));
      out.root.push(px, y + hx * dx + hz * dz, pz);
      out.rnd.push(Math.round(d[3] * 255), Math.round(tall / 2 * 255), Math.round(d[4] * 255), Math.round(d[5] * 255));
      out.lie.push(Math.round((Math.max(-1, Math.min(1, hx)) * 0.5 + 0.5) * 255), Math.round((Math.max(-1, Math.min(1, hz)) * 0.5 + 0.5) * 255), 0, 0);
      out.light.push(L[0], L[1], L[2], 255);
    }
  }
  return { count: out.root.length / 3, root: new Float32Array(out.root), rnd: new Uint8Array(out.rnd), lie: new Uint8Array(out.lie), light: new Uint8Array(out.light) };
}
