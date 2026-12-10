// town-city-banks.js
// The banks between the town's levels made into stone walls. The user, 10 Dec 2026, of the long grass banks between the
// terraces, seen from the town wall: "สวยมาก ช่องว่างเหล่านี้จัดการยังไงดี"; of the ways offered she chose
// "กำแพงหินซ้อนชั้น": at each bank's foot a retaining wall of stone as high as the bank (town-alleys-kit.js's retaining,
// a parapet along its top), the bank behind it filled to the level above and paved, a walk along the wall's top with a
// view over the roofs below; tall houses stand against its face (laid by the rows, town-city-rows.js: their eaves up to
// the walk); flights of steps climb along its face, and one up each bank by the town wall. Where a bank runs is found
// from the land, x by x (its top: where the upper level ends; its foot: where the lower begins). Nothing of the land is
// changed: the fill is a height of its own (fillAt) and the town's ground is the higher of the two.
//
//   const banks = createBanks({ base })              base(x, z): the land's height
//   const b = banks.find({ runs: [[x0, x1, hold?] …], scan: [z0, z1], lower })   a bank, scanned along z from z0 (on
//                     the upper level) to z1 (past its foot; the lower level about `lower`), x by x over each run (a run:
//                     a stretch of it between stairways, ramps and the like; hold: where the bank widens toward a stairway
//                     the wall goes on along the line it had, the fill back to the upper level's edge). Returns { face:
//                     its runs' faces joined (a line going east, the lower side on its right), runs: [{ x0, x1, face,
//                     back, U, L }] }
//   banks.fillAt(x, z)  the fill's height there (-Infinity: none): from the wall's face back to where its walk ends
//   banks.build(kit, alleys, b, { stairs, strip, land })   its walls, the fill's paving and the flights along its face
//                     (stairs: [{ x (the flight's middle), dir: 1 rising east, -1 west }]). Returns { keeps: [fn(x, z)]
//                     (where no house may stand: each flight, its landing, the ground before it), courts: [[[x, z] …] …]
//                     (the ground before each flight, out toward the lane: to be paved) }. strip (town-city-ground.js, her
//                     "พื้นผืนเดียว", 10 Dec 2026): the fill paved as ONE strip along the whole run (boxes along each piece
//                     of the face parted into wedges wherever the face turned: 26 of them, some metres wide at the walk's far
//                     side), its pattern the world's; the courts not laid as boxes (the ground under them is painted). And
//                     since her "บางจุด ปิด ไม่ สนิท" (10 Dec 2026), a walk closed all round: the strip from just behind the
//                     wall's face (under its coping and parapet: no slit between them), a face of stone down from its far
//                     edge to below the land behind it (land(x, z): that land; where it lies lower, the walk stands on a
//                     low wall, nothing seen under its edge), its two end walls along the fill's own ends (x0, x1), as
//                     deep as the strip, capped with dressed stone as the wall's coping is (a flight can stand against one)
//   banks.flightAt({ x, top, base, rise, east })   a flight up a bank going north (by the town wall), not built yet: its
//                     top tread at z top, rising `rise` from `base`, a landing of stone beyond it; east: the x of a wall
//                     beside it (it is widened to stand against it). Returns its plan { x, top, base, rise, run, bottom, w,
//                     below(x, z) }: below, the height the land must stay under there for every tread to stand on it
//                     (Infinity where the flight asks nothing). Since her "บันได มันไม่พอดี" (10 Dec 2026: a flight laid on
//                     a bank steeper than itself, its upper treads sunk in the land, grass over them) the land is dug down
//                     under each flight (a hand's breadth under its treads and its landing, none at the foot, a little at
//                     the landing's far end), the land either side sloping back up to the bank as grass (her "ให้หญ้าขึ้น").
//                     (The landing: the land's pieces are two metres a side, and a slope dug to end in level ground sagged
//                     under the top tread's edge; it ends on the landing instead)
//   banks.flight(kit, alleys, plan)   builds it, both sides faced with stone. Returns { bottom (its foot's z), keep }
// A flight's step is the hill quarter's (STEP); a landing half way.

import { STEP } from './town-alleys-kit.js';

const W = 2.4, LANDING = 2.0, TOP = 2.4, COURT = 4.0, PAR = 0.45;
// the land dug under a flight: how far under its treads, how wide flat either side of it, the grass's slope back up
const DIG = { under: 0.3, ease: 1.5, side: 0.9, slope: 0.8, end: 0.12, past: 0.5 };
// a walk's strip: from this far behind the wall's face (its coping reaches 0.35 m back, its parapet 0.5 m)
const FRONT = 0.1;

// along a line of [x, z] points going east: its z at x
function zAt(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 0; i + 1 < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1]; if (x <= bx) return az + (bz - az) * (x - ax) / Math.max(1e-6, bx - ax); }
  return pts[pts.length - 1][1];
}
const thin = (pts, tol) => {
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const go = (a, b) => {
    let far = -1, fd = tol;
    for (let i = a + 1; i < b; i++) { const d = Math.abs(pts[i][1] - (pts[a][1] + (pts[b][1] - pts[a][1]) * (pts[i][0] - pts[a][0]) / (pts[b][0] - pts[a][0]))); if (d > fd) { fd = d; far = i; } }
    if (far >= 0) { keep[far] = 1; go(a, far); go(far, b); }
  };
  if (pts.length > 2) go(0, pts.length - 1);
  return pts.filter((_, i) => keep[i]);
};
const median = (a) => { const s = a.slice().sort((p, q) => p - q); return s[s.length >> 1]; };
const flightRun = (rise) => { const n = Math.max(1, Math.round(rise / 2 / STEP.rise)); return { n, run: 2 * n * STEP.going + LANDING }; };
// where a run's walk ends behind the wall: the fill's back (a walk's width from the face, if that lies further)
const backAt = (r, x) => Math.min(zAt(r.face, x) - 5.2, zAt(r.back, x));

export function createBanks({ base }) {
  const all = [];
  const banks = {
    find({ runs, scan: [z0, z1], lower, step = 1.5 }) {
      const out = [];
      for (const [xa, xb, hold] of runs) {
        let S = [];
        for (let x = xa; x <= xb + 1e-6; x += step) {
          const ref = base(x, z0);
          let top = null, foot = null;
          for (let z = z0; z < z1; z += 0.2) {
            const g = base(x, z);
            if (top === null) { if (g < ref - 0.45) top = z - 0.2; }
            else if (g <= lower + 0.4) { foot = z; break; }
          }
          const good = top !== null && foot !== null && foot - top <= 14;
          if (good || (hold && top !== null)) S.push({ x, top, foot: good ? foot : null, good });
        }
        if (hold) {                                                             // (the wall's line held where the bank widens)
          const ok = S.filter((q) => q.good);
          if (!ok.length) continue;
          for (const q of S) if (!q.good) { const n = ok.reduce((p, r) => (Math.abs(r.x - q.x) < Math.abs(p.x - q.x) ? r : p)); q.foot = n.foot; q.top = Math.min(q.top, n.top); }
        } else S = S.filter((q) => q.good);
        for (const q of S) { q.U = base(q.x, q.top - 1.2); q.L = base(q.x, q.foot + 1.0); }
        if (S.length < 3) continue;
        // (each a little smoothed: the land's edge is not a line)
        const sm = (k, i) => median(S.slice(Math.max(0, i - 2), i + 3).map((s) => s[k]));
        const face = thin(S.map((s, i) => [s.x, sm('foot', i) - 0.25]), 0.3);
        const back = S.map((s, i) => [s.x, sm('top', i) - 0.6]);
        out.push({ x0: S[0].x, x1: S[S.length - 1].x, face, back, U: median(S.map((s) => s.U)), L: Math.min(...S.map((s) => s.L)) });
      }
      const b = { runs: out, face: out.flatMap((r) => r.face) };
      all.push(b);
      return b;
    },
    fillAt(x, z) {
      for (const b of all) for (const r of b.runs) {
        if (x < r.x0 - 0.05 || x > r.x1 + 0.05) continue;
        if (z <= zAt(r.face, x) && z >= backAt(r, x) - 0.01) return r.U;      // (out to the walk's far edge: she walks where it is drawn)
      }
      return -Infinity;
    },
    build(kit, alleys, b, { stairs = [], strip = false, land = base } = {}) {
      const keeps = [], courts = [];
      for (const r of b.runs) {
        const h = r.U - r.L, F = (x) => [x, zAt(r.face, x)];
        // the flights along its face: each from its foot to a landing at the top, the parapet open behind the landing
        const opens = [];
        for (const s of stairs) {
          const { run } = flightRun(h), len = run + TOP;
          if (s.x - len / 2 < r.x0 + 1 || s.x + len / 2 > r.x1 - 1) continue;
          const xa = s.x - len / 2, xb = s.x + len / 2, A = F(xa), B = F(xb), l = Math.hypot(B[0] - A[0], B[1] - A[1]);
          const ux = (B[0] - A[0]) / l, uz = (B[1] - A[1]) / l, sx = -uz, sz = ux;          // (along it going east; s: toward the lower side)
          const east = s.dir > 0, off = 0.02;                                              // (against the face: its lowest treads run into the wall's batter)
          // (the flight's frame: x up along it, z across from its wall side (east: z toward the lower side) or its open side)
          const o = east ? [A[0] + sx * off, A[1] + sz * off] : [B[0] + sx * (off + W), B[1] + sz * (off + W)];
          const yaw = east ? Math.atan2(-uz, ux) : Math.atan2(uz, -ux);
          kit.at({ x: o[0], y: r.L, z: o[1], yaw }, () => {
            alleys.stairs({ run, rise: h, w: W, landing: LANDING, left: east ? null : 'parapet', right: east ? 'parapet' : null });
            // the landing at the top: a block of stone against the wall, a parapet on its open side
            const zo = east ? W : 0, zp = east ? [W, W + PAR] : [-PAR, 0];
            kit.M.stone.box(run, run + TOP, kit.DEEP, h - 0.12, 0, W, 'xXzZ');
            kit.M.dressing.box(run, run + TOP, h - 0.12, h, 0, W, 'xXYzZ');
            kit.M.stone.box(run, run + TOP + PAR, h, h + 1.0, zp[0], zp[1], 'xXzZ');
            kit.M.dressing.box(run - 0.02, run + TOP + PAR + 0.02, h + 1.0, h + 1.12, zp[0] - 0.04, zp[1] + 0.04);
            kit.M.stone.box(run + TOP, run + TOP + PAR, kit.DEEP, h + 1.0, Math.min(0, zp[0]), Math.max(W, zp[1]), 'xXzZ');      // (its far end walled)
            // (what she meets: the landing out to the wall's face and a little over it, so nothing lies between it and the
            // walk; under the flight, along the wall, its slope, so no slot lies between the treads and the wall)
            const ws = east ? [-0.6, 0] : [W, W + 0.6];
            kit.solid(run, run + TOP + PAR, Math.min(ws[0], zp[0]) - 0.02, Math.max(ws[1], zp[1]) + 0.02, (u, v, out) => {
              const wall = u > run + TOP || (v >= zp[0] && v <= zp[1]);
              out.push([kit.SOLID_DEEP, wall ? h + 1.12 : h, 'stone']);
            });
            const half = (run - LANDING) / 2;
            kit.solid(0, run, ws[0], ws[1], (u, v, out) => out.push([kit.SOLID_DEEP, u < half ? h / 2 * u / half : u < half + LANDING ? h / 2 : h / 2 + h / 2 * (u - half - LANDING) / half, 'stone']));
            // the ground before it paved, out to the lane (strip: painted on the land instead, as `courts`)
            const c0 = east ? W + PAR : -PAR - COURT, c1 = east ? W + PAR + COURT : -PAR;
            if (!strip) {
              kit.M.paving.box(-2.0, run + TOP + PAR + 0.6, -0.3, 0.035, c0, c1, 'Y');
              kit.M.paving.box(-2.0, -0.01, -0.3, 0.035, Math.min(0, c0), Math.max(W, c1), 'Y');      // (and before its foot)
            }
            void zo;
          });
          opens.push(east ? [xb - TOP, xb] : [xa, xa + TOP]);
          // where no house may stand: the flight, its landing, the ground before it
          const reach = off + W + PAR + COURT;
          keeps.push((x, z) => { const dx = x - A[0], dz = z - A[1], along = dx * ux + dz * uz, across = dx * sx + dz * sz; return along > -2.2 && along < l + 2.2 && across > -0.5 && across < reach; });      // (and room to come to its foot)
          // (that ground, a little further out: it meets the lane's paving 10.5 m from the face)
          const P = (along, across) => [A[0] + ux * along + sx * across, A[1] + uz * along + sz * across];
          courts.push([P(-2.2, -0.5), P(l + 2.2, -0.5), P(l + 2.2, reach + 1.8), P(-2.2, reach + 1.8)]);
        }
        // the wall along its face, its parapet open where a flight lands
        for (let i = 0; i + 1 < r.face.length; i++) {
          const a = r.face[i][0], bx = r.face[i + 1][0], cuts = [a, bx];
          for (const [o0, o1] of opens) for (const c of [o0, o1]) if (c > a && c < bx) cuts.push(c);
          cuts.sort((p, q) => p - q);
          for (let k = 0; k + 1 < cuts.length; k++) {
            const c0 = cuts[k], c1 = cuts[k + 1];
            if (c1 - c0 < 0.05) continue;
            const open = opens.some(([o0, o1]) => (c0 + c1) / 2 > o0 && (c0 + c1) / 2 < o1);
            kit.run(F(c0), F(c1), r.L, (len) => alleys.retaining({ L: len, h, parapet: !open }));
          }
        }
        // the fill's two ends closed with stone, down from the walk to below the land (strip: along x0 and x1 as fillAt
        // ends the fill, from before the wall's foot back to where the walk ends, a dressed coping on top as the wall's:
        // nothing open along the walk's end; a flight beside it can stand against it)
        const D0 = zAt(r.face, r.x0) - zAt(r.back, r.x0) + 0.4, D1 = zAt(r.face, r.x1) - zAt(r.back, r.x1) + 0.4, n = r.face.length;
        if (strip) {
          for (const [xa, xb, fc] of [[r.x0 - 0.3, r.x0, 'xzZ'], [r.x1, r.x1 + 0.3, 'XzZ']]) {
            const xe = xa < r.x0 ? r.x0 : r.x1, z0 = backAt(r, xe), z1 = zAt(r.face, xe) + 0.25;
            kit.M.stone.box(xa, xb, r.L + kit.DEEP, r.U, z0, z1, fc);
            kit.M.dressing.box(xa - (xa < r.x0 ? 0.04 : 0), xb + (xa < r.x0 ? 0 : 0.04), r.U - 0.04, r.U + 0.1, z0 - 0.04, z1 + 0.04, 'xXYzZ');
          }
        } else {
          kit.run(r.face[0], r.face[1], r.L, () => kit.M.stone.box(-0.25, Math.max(0.6, D0), kit.DEEP, h, -0.3, 0, 'xz'));
          kit.run(r.face[n - 2], r.face[n - 1], r.L, (len) => kit.M.stone.box(-0.25, Math.max(0.6, D1), kit.DEEP, h, len, len + 0.3, 'xZ'));
        }
        // the fill paved: from behind the parapet back to the upper level (at least a walk's width). strip: one strip
        // along the run, x by x as fillAt reads the fill (its front just behind the face, under the coping; its back where
        // the walk ends: backAt), every half metre and at each of the face's corners, from end wall to end wall; from its
        // far edge a face of stone down to below the land behind it
        if (strip) {
          const F = r.face, y = r.U + 0.035, line = [];
          const xs = new Set(F.map((p) => p[0]));
          for (let x = r.x0 + 0.5; x < r.x1 - 0.25; x += 0.5) xs.add(x);
          for (const x of [...xs].filter((x) => x >= r.x0 && x <= r.x1).sort((p, q) => p - q)) line.push([[x, y, zAt(r.face, x) - FRONT], [x, y, backAt(r, x)]]);
          const uv = (p) => [p[0], -p[2]];
          for (let i = 0; i + 1 < line.length; i++) {
            const [fa, ba] = line[i], [fb, bb] = line[i + 1];
            kit.M.paving.tri(fa, fb, bb, uv(fa), uv(fb), uv(bb));      // (wound to face up: x east, z south)
            kit.M.paving.tri(fa, bb, ba, uv(fa), uv(bb), uv(ba));
          }
          // (its far edge: down to half a metre under the lowest of the land a metre round each point, 0.8 m at least)
          const low = (p) => Math.min(y - 0.3, land(p[0], p[2]), land(p[0], p[2] - 1), land(p[0] - 1, p[2]), land(p[0] + 1, p[2])) - 0.5;
          const bk = line.map(([, q]) => [q[0], q[2], low(q)]);
          for (let i = 0; i + 1 < bk.length; i++) {
            const [px, pz, pl] = bk[i], [qx, qz, ql] = bk[i + 1];
            kit.M.stone.tri([px, pl, pz], [px, y, pz], [qx, y, qz], [-px, pl], [-px, y], [-qx, y]);      // (facing away from the walk: north)
            kit.M.stone.tri([px, pl, pz], [qx, y, qz], [qx, ql, qz], [-px, pl], [-qx, y], [-qx, ql]);
          }
          continue;
        }
        for (let i = 0; i + 1 < r.face.length; i++) {
          const A = r.face[i], B = r.face[i + 1], n = Math.max(1, Math.ceil((B[0] - A[0]) / 6));
          for (let k = 0; k < n; k++) {
            const xa = A[0] + (B[0] - A[0]) * k / n, xb = A[0] + (B[0] - A[0]) * (k + 1) / n;
            let d = 5.2;
            for (const x of [xa, (xa + xb) / 2, xb]) d = Math.max(d, zAt(r.face, x) - zAt(r.back, x) + 0.4);
            kit.run(F(xa), F(xb), r.L, (len) => kit.M.paving.box(0.5, d, h - 0.3, h + 0.035, -0.01, len + 0.01, 'Y'));
          }
        }
      }
      return { keeps, courts };
    },
    // a flight up a bank going north (by the town wall), not built yet: its size, and the land it needs dug away
    flightAt({ x, top, base: y0, rise, east = null }) {
      const { n, run } = flightRun(rise), bottom = top + run, fr = rise / 2, rs = fr / n, go = (run - LANDING) / 2 / n, end = run + TOP;
      // (the line under every tread's front edge: each tread stands on or above it; the landings level)
      const under = (u) => (u < n * go ? rs * u / go : u < n * go + LANDING ? fr : u < run ? fr + rs * (u - n * go - LANDING) / go : rise);
      // (east: where the wall beside it stands; the flight widened to it, nothing between them)
      const w = east === null ? W : Math.max(W, east - (x - W / 2)), mid = x - W / 2 + w / 2, inner = w / 2 + DIG.side;
      return {
        x, top, base: y0, rise, run, bottom, w,
        below(px, pz) {
          const u = bottom - pz, a = Math.abs(px - mid) - inner;
          if (u < 0 || u > end + 8 || a > 10) return Infinity;
          // (a hand's breadth under the treads and the landing, none at the foot (nothing shows under the first tread), a
          // little at the landing's far end, the land rising from it: no grass over its edge)
          const e = u <= end ? under(u) - Math.min(DIG.under * Math.min(1, u / DIG.ease), DIG.end + (DIG.under - DIG.end) * (end - u) / DIG.ease) : rise - DIG.end + DIG.past * (u - end);
          return y0 + e + DIG.slope * Math.max(0, a);
        },
      };
    },
    // a flight up a bank going north (by the town wall), both sides faced with stone, a landing of stone at its top
    flight(kit, alleys, { x, top, base: y0, rise, run, bottom, w = W }) {
      kit.at({ x: x - W / 2, y: y0, z: bottom, yaw: Math.PI / 2 }, () => {
        alleys.stairs({ run, rise, w, landing: LANDING, left: 'side', right: 'side' });
        kit.M.stone.box(run, run + TOP, kit.DEEP, rise - 0.12, 0, w, 'XzZ');
        kit.M.dressing.box(run, run + TOP, rise - 0.12, rise, 0, w, 'XYzZ');
        kit.solid(run - 0.05, run + TOP, 0, w, (u, v, out) => out.push([kit.SOLID_DEEP, rise, 'stone']));
      });
      // (where no house may stand: as it was before the flight was widened and given its landing, so the rows round it
      // are laid as they were; the lane before it keeps them off the landing)
      return { bottom, keep: (px, pz) => px > x - W / 2 - 0.6 && px < x + W / 2 + 0.6 && pz > top - 0.6 && pz < bottom + 1.2 };
    },
  };
  return banks;
}
