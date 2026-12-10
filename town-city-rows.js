// town-city-rows.js
// A town's streets built up: houses wall to wall along both sides of every street and lane, alleys cut through the rows.
// The user, 10 Dec 2026, of the whole town on its land (town-city.html: a house on each of the plan's 103 lots, open
// ground between them): "Medieval town มันต้องแน่นไหม อันนี้ dead air เต็มไปหมดเลย", and of what she has in mind, with a
// picture of an old street (houses joined in one front, jetties, gables, a tower over the roofs at its bend): "มันติดกัน
// เป็นซอกตรอก ลัดไปนู้นนี่นั้นได้หมด", "ขอจุดนำสายตาเด่นๆด้วยนะคะ". So a street is laid as a town built it: its frontage
// filled from one crossing way to the next, each house against its neighbours (town-houses-kit.js: no two alike side by
// side), narrow ways through to the lanes behind.
//
//   const rows = createRowLayer({ recipe, place, ground, rng })   recipe: town-houses-kit.js's (a house chosen); place(spec,
//                     frame): the house built at its frame ({ x, y, z, yaw }: town-city-quarters.js's add), its return kept
//                     as spec.out
//   rows.way(pts, half)                 a street, lane or alley ([x, z] points; half its width): nothing is built on it
//   rows.keep(fn)                       fn(x, z) true where nothing may stand (a square, a building's lot, a wall's foot)
//   rows.level(lo, hi)                  the land's heights a house may stand on (a terrace: not its banks)
//   rows.within(fn)                     fn(x, z) true where the rows laid next may stand (a quarter's ground), till the next
//   rows.taken(x, z)                    whether a spot is taken (a way, a kept place, a house, off the level or the quarter)
//   rows.row(pts, { half, sides, depth, setback })   houses along a way's sides: sides [1] its right going along it, [-1]
//                     its left, [1, -1] both; depth [least, most] m; each front `setback` m from the way's edge (and a
//                     little more or less, house by house). A frontage is filled between whatever crosses it (a way, a
//                     kept place, houses already there): the houses' widths are made to fill it exactly
//   rows.specs                          every house laid: its recipe, { at, yaw, y, s0, s1, row } (row: its frontage)
//   rows.at(x, z)                       the house at a spot ({ v: m in from its front, n: the way in from its street }) or null
//   rows.gaps                           each gap of 1.2 to 4.2 m between two frontages of one side: { a, b (its two ends
//                     on the front line, [x, z]), w, n (into the block, [x, z]), o and yaw (a frame across it, as a
//                     house's: x 0..w along the front, z into the block) }: an alley's mouth, for a room bridging it
// Ways are laid before rows (a row sees every way already there); rows laid first have the ground first.

const dist2 = (x, z, ax, az, bx, bz) => { const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1, t = Math.min(1, Math.max(0, ((x - ax) * vx + (z - az) * vz) / l2)), dx = x - ax - vx * t, dz = z - az - vz * t; return dx * dx + dz * dz; };

// a line moved d m to its right (going along it; -d: its left), its corners mitred
export function offset(pts, d) {
  const n = pts.length, N = [];
  for (let i = 0; i + 1 < n; i++) { const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1], l = Math.hypot(dx, dz) || 1; N.push([-dz / l, dx / l]); }
  return pts.map((p, i) => {
    const a = N[Math.max(0, i - 1)], b = N[Math.min(N.length - 1, i)], mx = a[0] + b[0], mz = a[1] + b[1], l = Math.hypot(mx, mz) || 1, c = Math.max(0.5, (mx * b[0] + mz * b[1]) / l);
    return [p[0] + mx / l * d / c, p[1] + mz / l * d / c];
  });
}
// the part of a line between x a and x b (a line that runs east or west)
export function clipX(pts, a, b) {
  const out = [], inside = (p) => p[0] >= a && p[0] <= b;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[i + 1];
    if (inside(p)) out.push(p);
    if (q && inside(p) !== inside(q)) { const x = inside(p) ? (q[0] > b || p[0] > b ? b : a) : (p[0] > b || q[0] > b ? b : a), t = (x - p[0]) / (q[0] - p[0]); out.push([x, p[1] + (q[1] - p[1]) * t]); }
  }
  return out;
}

// a line's points thinned (those within tol m of the line through their neighbours left out)
export function thin(pts, tol = 0.8) {
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const go = (a, b) => {
    let far = -1, fd = tol * tol;
    for (let i = a + 1; i < b; i++) { const d = dist2(pts[i][0], pts[i][1], pts[a][0], pts[a][1], pts[b][0], pts[b][1]); if (d > fd) { fd = d; far = i; } }
    if (far >= 0) { keep[far] = 1; go(a, far); go(far, b); }
  };
  go(0, pts.length - 1);
  return pts.filter((_, i) => keep[i]);
}

export function createRowLayer({ recipe, place, ground, rng }) {
  const ways = [], kept = [], specs = [], gaps = [], bins = new Map(), B = 16;      // (the houses laid, in squares of 16 m: a town of hundreds)
  let lo = -Infinity, hi = Infinity, inside = () => true;
  const key = (i, j) => i * 4096 + j;
  const addRect = (q) => {
    const xs = [q.x, q.x + q.ux * q.L, q.x + q.nx * q.D, q.x + q.ux * q.L + q.nx * q.D], zs = [q.z, q.z + q.uz * q.L, q.z + q.nz * q.D, q.z + q.uz * q.L + q.nz * q.D];
    for (let i = Math.floor((Math.min(...xs) - 1) / B); i <= Math.floor((Math.max(...xs) + 1) / B); i++)
      for (let j = Math.floor((Math.min(...zs) - 1) / B); j <= Math.floor((Math.max(...zs) + 1) / B); j++) { const k = key(i, j); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(q); }
  };
  const near = (x, z) => bins.get(key(Math.floor(x / B), Math.floor(z / B))) || [];
  const onWay = (x, z) => { for (const w of ways) { const h2 = (w.half + 0.12) * (w.half + 0.12); if (x < w.box[0] || x > w.box[1] || z < w.box[2] || z > w.box[3]) continue; for (let i = 0; i + 1 < w.pts.length; i++) if (dist2(x, z, w.pts[i][0], w.pts[i][1], w.pts[i + 1][0], w.pts[i + 1][1]) < h2) return true; } return false; };
  const inRect = (x, z) => { for (const q of near(x, z)) { const dx = x - q.x, dz = z - q.z, u = dx * q.ux + dz * q.uz, v = dx * q.nx + dz * q.nz; if (u > -0.04 && u < q.L + 0.04 && v > -0.04 && v < q.D + 0.04) return true; } return false; };
  const taken = (x, z) => { if (!inside(x, z)) return true; const g = ground(x, z); return g < lo || g > hi || onWay(x, z) || kept.some((f) => f(x, z)) || inRect(x, z); };

  return {
    specs, gaps,
    // the house standing at a spot: { v (m in from its front), n (the way in from its street, [x, z]) }; null: none
    at(x, z) { for (const q of near(x, z)) { const dx = x - q.x, dz = z - q.z, u = dx * q.ux + dz * q.uz, v = dx * q.nx + dz * q.nz; if (u > -1 && u < q.L + 1 && v > -1 && v < q.D + 1) return { v, n: [q.nx, q.nz] }; } return null; },
    taken,
    // (why a spot is taken: 'quarter', 'level', 'way', 'kept N', 'house'; null: free)
    why(x, z) { if (!inside(x, z)) return 'quarter'; const g = ground(x, z); if (g < lo || g > hi) return 'level ' + g.toFixed(1); if (onWay(x, z)) return 'way'; const k = kept.findIndex((f) => f(x, z)); if (k >= 0) return 'kept ' + k; return inRect(x, z) ? 'house' : null; },
    way(pts, half) { const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]); ways.push({ pts, half, box: [Math.min(...xs) - half - 1, Math.max(...xs) + half + 1, Math.min(...zs) - half - 1, Math.max(...zs) + half + 1] }); },
    keep(fn) { kept.push(fn); },
    level(a, b) { lo = a; hi = b; },
    within(fn) { inside = fn || (() => true); },
    row(pts, { half = 2, sides = [1, -1], depth = [8.6, 11], setback = 0.45 } = {}) {
      for (let i = 0; i + 1 < pts.length; i++) for (const side of sides) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az);
        if (len < 6) continue;
        const ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz * side, nz = ux * side, off = half + setback;
        const P = (s, d) => [ax + ux * s + nx * (off + d), az + uz * s + nz * (off + d)];
        // the frontage free along it: every 0.25 m, free across the deepest lot a house may take
        const step = 0.25, n = Math.floor(len / step) + 1, free = new Uint8Array(n);
        for (let k = 0; k < n; k++) { let ok = 1; for (let d = -0.15; d <= depth[1] + 0.3; d += 1.4) { const p = P(k * step, d); if (taken(p[0], p[1])) { ok = 0; break; } } free[k] = ok; }
        const runs = [];
        for (let k = 0; k < n;) { if (!free[k]) { k++; continue; } let e = k; while (e + 1 < n && free[e + 1]) e++; if ((e - k) * step >= 5.6) runs.push([k * step, e * step]); k = e + 1; }
        // each free stretch filled exactly: so many houses, their widths by lot (5.6 to 10 m)
        let prev = null, before = null;
        for (const [s0, s1] of runs) {
          if (before !== null && s0 - before < 4.2 && s0 - before > 1.2) {       // an alley's mouth between two frontages
            const a = P(before, 0), b = P(s0, 0);
            gaps.push({ a, b, o: side > 0 ? a : b, w: s0 - before, n: [nx, nz], yaw: Math.atan2(nx, nz) });
          }
          before = s1;
          const L = s1 - s0, k = Math.max(1, Math.round(L / (6.3 + rng() * 2.2))), w = Array.from({ length: k }, () => 0.7 + rng() * 0.6), sum = w.reduce((p, q) => p + q, 0);
          let s = s0;
          const lot = [];
          for (let j = 0; j < k; j++) { const l = j === k - 1 ? s1 - s : L * w[j] / sum; lot.push([s, s + l]); s += l; }
          lot.forEach(([a, b], j) => {
            const D = depth[0] + rng() * (depth[1] - depth[0]), back = setback * (rng() - 0.5) * 0.8, o = side > 0 ? P(a, back) : P(b, back), yaw = Math.atan2(nx, nz);
            // (its own frame: x along its front, the house's left hand first; on the left of the way that is its far end)
            const ends = side > 0 ? [j === 0, j === k - 1] : [j === k - 1, j === 0];
            const spec = recipe(rng, { L: b - a, D, detached: false, prev, ends });
            let y = -Infinity;
            for (let q = 0; q <= 4; q++) { const p = P(a + (b - a) * q / 4, back - 0.5); y = Math.max(y, ground(p[0], p[1])); }
            spec.out = place(spec, { x: o[0], y: y + 0.02, z: o[1], yaw });
            const f = P(a, back);
            addRect({ x: f[0], z: f[1], ux, uz, nx, nz, L: b - a, D });
            specs.push({ ...spec, at: o, yaw, y, row: specs.length - j });
            prev = spec;
          });
        }
      }
    },
  };
}
