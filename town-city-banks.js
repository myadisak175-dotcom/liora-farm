// town-city-banks.js
// The banks between the town's levels made into stone walls. The user, 10 Dec 2026, of the long grass banks between the
// terraces, seen from the town wall: "สวยมาก ช่องว่างเหล่านี้จัดการยังไงดี"; of the ways offered she chose
// "กำแพงหินซ้อนชั้น": at each bank's foot a retaining wall of stone as high as the bank (town-alleys-kit.js's retaining,
// a parapet along its top), a walk along the wall's top with a view over the roofs below; tall houses stand against its
// face (laid by the rows, town-city-rows.js: their eaves up to the walk); flights of steps climb along its face, and one
// up each bank by the town wall.
// Since her "ต้น เหตุ คือพื้น ใช่ไหม" and "ปั้นพื้นใหม่จากผัง" (10 Dec 2026, after a day of fitting walls, flights and walks
// to the land a spot at a time) nothing here is found from the land: the town's plan (metropolis.json `town`, made by
// tools/town_ground.py, which made the land to it) says where each bank's wall stands (its line, its runs), the terraces
// (gently sloping planes: her "ลาดเอียงนิดๆ") and the flights by the town wall; the land in front of a wall is the level
// below, behind it the terrace (its step under the walk), the land under every flight's treads already down.
//
//   const banks = createBanks({ town, land })   town: the plan's `town`; land(x, z): the land's height
//   const b = banks.bank('upper' | 'lower')     { name, line (its line going east, the lower side on its right), face (the
//                     same), runs: [{ x0, x1, face, back (where its walk ends), U, L (the walk's and the foot's height at
//                     its middle), top(x, z) (the walk's: the terrace's plane), foot(x) (the land before the wall) }] }
//   banks.fillAt(x, z)  the walk's height there (-Infinity: none): from the wall's face back WALK m (her feet on it)
//   banks.build(kit, alleys, b, { stairs, land })   its walls (each a piece of PIECE m at most: its foot and top follow
//                     the land), its walks (one strip a run, from just behind the face: under its coping and parapet; a
//                     face of stone from its far edge down below the land), the end walls (along x0 and x1, as deep as a
//                     gap's slope beside them: the terrace held at the wall's end; capped with dressed stone as the wall's
//                     coping) and the flights along its face (stairs: [{ x (the flight's middle), dir: 1 rising east, -1
//                     west }]). Returns { keeps: [fn(x, z)] (where no house may stand: each flight, its landing, the ground
//                     before it), courts: [[[x, z] …] …] (the ground before each flight: to be paved) }
//   banks.flights()  the plan's flights by the town wall: [{ bank, x, w, top, bottom, base, rise, run, … }]
//   banks.flight(kit, alleys, f)   builds one (both sides faced with stone, a landing of stone at its top). Returns
//                     { bottom (its foot's z), keep }
// A flight's step is the hill quarter's (STEP); a landing half way.

import { STEP } from './town-alleys-kit.js';

const W = 2.4, LANDING = 2.0, TOP = 2.4, COURT = 4.0, PAR = 0.45;
// a walk's strip: from this far behind the wall's face (its coping reaches 0.35 m back, its parapet 0.5 m)
const FRONT = 0.1;
// a wall's pieces along its face, at most (its foot and its top follow the land and the terrace piece by piece)
const PIECE = 4.0;

// along a line of [x, z] points going east: its z at x
function zAt(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 0; i + 1 < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1]; if (x <= bx) return az + (bz - az) * (x - ax) / Math.max(1e-6, bx - ax); }
  return pts[pts.length - 1][1];
}
const flightRun = (rise) => { const n = Math.max(1, Math.round(rise / 2 / STEP.rise)); return { n, run: 2 * n * STEP.going + LANDING }; };
const planeAt = (p, x, z) => p.y0 + p.gx * x + p.gz * z;

export function createBanks({ town, land }) {
  const P = town.profile, all = [];
  const level = (name, x, z) => (town.planes[name] ? planeAt(town.planes[name], x, z) : land(x, z));
  const banks = {
    profile: P,
    bank(name) {
      const B = town.banks[name], line = B.line;
      const runs = B.runs.map(([x0, x1]) => {
        const face = [[x0, zAt(line, x0)], ...line.filter((p) => p[0] > x0 + 0.05 && p[0] < x1 - 0.05), [x1, zAt(line, x1)]];
        const back = face.map(([x, z]) => [x, z - P.walk]);
        const top = (x, z) => level(B.above, x, z);                       // (the walk: the terrace's own plane)
        const foot = (x) => land(x, zAt(face, x) + 1.2);                   // (the level below, just before the wall)
        const xm = (x0 + x1) / 2;
        return { x0, x1, face, back, top, foot, U: top(xm, zAt(face, xm)), L: foot(xm) };
      });
      const b = { name, line, face: line, runs, above: B.above, below: B.below };
      all.push(b);
      return b;
    },
    fillAt(x, z) {
      for (const b of all) for (const r of b.runs) {
        if (x < r.x0 - 0.05 || x > r.x1 + 0.05) continue;
        const f = zAt(r.face, x);
        if (z <= f && z >= f - P.walk - 0.01) return r.top(x, z) + 0.035;
      }
      return -Infinity;
    },
    build(kit, alleys, b, { stairs = [], land: ground = land } = {}) {
      const keeps = [], courts = [];
      for (const r of b.runs) {
        const F = (x) => [x, zAt(r.face, x)], U = (x) => r.top(x, zAt(r.face, x));
        // the flights along its face: each from its foot to a landing at the top, the parapet open behind the landing
        const opens = [];
        for (const s of stairs) {
          const L0 = r.foot(s.x), h = U(s.x) - L0, { run } = flightRun(h), len = run + TOP;
          if (s.x - len / 2 < r.x0 + 1 || s.x + len / 2 > r.x1 - 1) continue;
          const xa = s.x - len / 2, xb = s.x + len / 2, A = F(xa), B = F(xb), l = Math.hypot(B[0] - A[0], B[1] - A[1]);
          const ux = (B[0] - A[0]) / l, uz = (B[1] - A[1]) / l, sx = -uz, sz = ux;          // (along it going east; s: toward the lower side)
          const east = s.dir > 0, off = 0.02;                                              // (against the face: its lowest treads run into the wall's batter)
          // (the flight's frame: x up along it, z across from its wall side (east: z toward the lower side) or its open side)
          const o = east ? [A[0] + sx * off, A[1] + sz * off] : [B[0] + sx * (off + W), B[1] + sz * (off + W)];
          const yaw = east ? Math.atan2(-uz, ux) : Math.atan2(uz, -ux);
          kit.at({ x: o[0], y: L0, z: o[1], yaw }, () => {
            alleys.stairs({ run, rise: h, w: W, landing: LANDING, left: east ? null : 'parapet', right: east ? 'parapet' : null });
            // the landing at the top: a block of stone against the wall, a parapet on its open side
            const zp = east ? [W, W + PAR] : [-PAR, 0];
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
          });
          opens.push(east ? [xb - TOP, xb] : [xa, xa + TOP]);
          // where no house may stand: the flight, its landing, the ground before it
          const reach = off + W + PAR + COURT;
          keeps.push((x, z) => { const dx = x - A[0], dz = z - A[1], along = dx * ux + dz * uz, across = dx * sx + dz * sz; return along > -2.2 && along < l + 2.2 && across > -0.5 && across < reach; });      // (and room to come to its foot)
          // (that ground, a little further out: it meets the lane's paving 10.5 m from the face)
          const Pt = (along, across) => [A[0] + ux * along + sx * across, A[1] + uz * along + sz * across];
          courts.push([Pt(-2.2, -0.5), Pt(l + 2.2, -0.5), Pt(l + 2.2, reach + 1.8), Pt(-2.2, reach + 1.8)]);
        }
        // the wall along its face, its parapet open where a flight lands: piece by piece, each from the land before it
        // up to the walk (as both slope gently along it)
        const cuts = new Set([r.x0, r.x1, ...r.face.map((p) => p[0])]);
        for (const [o0, o1] of opens) for (const c of [o0, o1]) if (c > r.x0 && c < r.x1) cuts.add(c);
        const xs = [...cuts].sort((p, q) => p - q);
        for (let i = 0; i + 1 < xs.length; i++) {
          const n = Math.max(1, Math.ceil((xs[i + 1] - xs[i]) / PIECE));
          for (let k = 0; k < n; k++) {
            const c0 = xs[i] + (xs[i + 1] - xs[i]) * k / n, c1 = xs[i] + (xs[i + 1] - xs[i]) * (k + 1) / n;
            if (c1 - c0 < 0.05) continue;
            const open = opens.some(([o0, o1]) => (c0 + c1) / 2 > o0 && (c0 + c1) / 2 < o1);
            const L0 = Math.min(r.foot(c0), r.foot(c1)), h = (U(c0) + U(c1)) / 2 - L0;
            kit.run(F(c0), F(c1), L0, (len) => alleys.retaining({ L: len, h, parapet: !open }));
          }
        }
        // the run's two ends: a wall from before the wall's foot back as far as a gap's slope beside it rises (the terrace
        // held at the wall's end), its top the walk's (its highest), a dressed coping on it as the wall's
        for (const [xa, xb, fc, xe] of [[r.x0 - 0.3, r.x0, 'xzZ', r.x0], [r.x1, r.x1 + 0.3, 'XzZ', r.x1]]) {
          const f = zAt(r.face, xe), z0 = f - P.gap, z1 = f + 0.25, y0 = r.foot(xe), y1 = Math.max(r.top(xe, f), r.top(xe, z0));
          kit.M.stone.box(xa, xb, y0 + kit.DEEP, y1, z0, z1, fc);
          kit.M.dressing.box(xa - (xe === r.x0 ? 0.04 : 0), xb + (xe === r.x0 ? 0 : 0.04), y1 - 0.04, y1 + 0.1, z0 - 0.04, z1 + 0.04, 'xXYzZ');
        }
        // the walk: one strip along the run, x by x as fillAt reads it (from just behind the face, under the coping, back
        // WALK m), every half metre and at each of the face's corners, on the terrace's plane; from its far edge a face of
        // stone down to half a metre under the lowest of the land a metre round (0.8 m at least)
        const xw = new Set(r.face.map((p) => p[0]));
        for (let x = r.x0 + 0.5; x < r.x1 - 0.25; x += 0.5) xw.add(x);
        const line = [...xw].filter((x) => x >= r.x0 && x <= r.x1).sort((p, q) => p - q).map((x) => {
          const f = zAt(r.face, x), zf = f - FRONT, zb = f - P.walk;
          return [[x, r.top(x, zf) + 0.035, zf], [x, r.top(x, zb) + 0.035, zb]];
        });
        const uv = (p) => [p[0], -p[2]];
        for (let i = 0; i + 1 < line.length; i++) {
          const [fa, ba] = line[i], [fb, bb] = line[i + 1];
          kit.M.paving.tri(fa, fb, bb, uv(fa), uv(fb), uv(bb));      // (wound to face up: x east, z south)
          kit.M.paving.tri(fa, bb, ba, uv(fa), uv(bb), uv(ba));
        }
        const low = (p) => Math.min(p[1] - 0.3, ground(p[0], p[2]), ground(p[0], p[2] - 1), ground(p[0] - 1, p[2]), ground(p[0] + 1, p[2])) - 0.5;
        for (let i = 0; i + 1 < line.length; i++) {
          const p = line[i][1], q = line[i + 1][1], pl = low(p), ql = low(q);
          kit.M.stone.tri([p[0], pl, p[2]], p, q, [-p[0], pl], [-p[0], p[1]], [-q[0], q[1]]);      // (facing away from the walk: north)
          kit.M.stone.tri([p[0], pl, p[2]], q, [q[0], ql, q[2]], [-p[0], pl], [-q[0], q[1]], [-q[0], ql]);
        }
      }
      return { keeps, courts };
    },
    flights: () => town.flights,
    // a flight up a bank going north (by the town wall), both sides faced with stone, a landing of stone at its top
    flight(kit, alleys, { x, w = W, top, bottom, base: y0, rise, run }) {
      kit.at({ x: x - W / 2, y: y0, z: bottom, yaw: Math.PI / 2 }, () => {
        alleys.stairs({ run, rise, w, landing: LANDING, left: 'side', right: 'side' });
        kit.M.stone.box(run, run + TOP, kit.DEEP, rise - 0.12, 0, w, 'XzZ');
        kit.M.dressing.box(run, run + TOP, rise - 0.12, rise, 0, w, 'XYzZ');
        kit.solid(run - 0.05, run + TOP, 0, w, (u, v, out) => out.push([kit.SOLID_DEEP, rise, 'stone']));
      });
      return { bottom, keep: (px, pz) => px > x - W / 2 - 0.6 && px < x + W / 2 + 0.6 && pz > top - 0.6 && pz < bottom + 1.2 };
    },
  };
  return banks;
}
