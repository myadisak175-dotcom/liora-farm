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
//                     its middle), top(x, z) (the walk's: the terrace's plane), foot(x) (the land before the wall) }],
//                     joins: [x …] (where one of its runs meets another bank's run going on: no end wall there) }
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
      const b = { name, line, face: line, runs, above: B.above, below: B.below, joins: B.joins || [] };
      all.push(b);
      return b;
    },
    fillAt(x, z) {
      for (const b of all) for (const r of b.runs) {
        if (x < r.x0 - 0.05 || x > r.x1 + 0.05) continue;
        const f = zAt(r.face, x);
        if (z <= f && z >= f - P.walk - 0.01) return r.top(x, z) + 0.020;
      }
      return -Infinity;
    },
    build(kit, alleys, b, { stairs = [], land: ground = land } = {}) {
      const keeps = [], courts = [];
      const quad = (mk, A, B, C, D, uA, uB, uC, uD, out) => {
        const n = [(B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])];
        if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0) { mk.tri(A, B, C, uA, uB, uC); mk.tri(A, C, D, uA, uC, uD); }
        else { mk.tri(A, C, B, uA, uC, uB); mk.tri(A, D, C, uA, uD, uC); }
      };
      for (const r of b.runs) {
        const F = (x) => [x, zAt(r.face, x)], U = (x) => r.top(x, zAt(r.face, x));
        // the flights along its face: each from its foot to a landing at the top, the parapet open behind the landing
        const opens = [];
        for (const s of stairs) {
          const east = s.dir > 0;
          const lg = flightRun(U(s.x) - r.foot(s.x)).run + TOP;
          const L0 = r.foot(east ? s.x - lg / 2 : s.x + lg / 2);
          const h = U(east ? s.x + lg / 2 - TOP / 2 : s.x - lg / 2 + TOP / 2) - L0;
          const { run } = flightRun(h), len = run + TOP;
          if (s.x - len / 2 < r.x0 + 1 || s.x + len / 2 > r.x1 - 1) continue;
          const xa = s.x - len / 2, xb = s.x + len / 2, A = F(xa), B = F(xb), l = Math.hypot(B[0] - A[0], B[1] - A[1]);
          const ux = (B[0] - A[0]) / l, uz = (B[1] - A[1]) / l, sx = -uz, sz = ux;          // (along it going east; s: toward the lower side)
          const off = 0.02;                                                                  // (against the face: its lowest treads run into the wall's batter)
          let sag = 0;
          for (let k = 1; k < 16; k++) {
            const p = F(xa + (xb - xa) * k / 16), across = (p[0] - A[0]) * sx + (p[1] - A[1]) * sz;
            if (-across > sag) sag = -across;
          }
          const backPad = Math.max(0.6, sag + 0.35);
          // (the flight's frame: x up along it, z across from its wall side (east: z toward the lower side) or its open side)
          const o = east ? [A[0] + sx * off, A[1] + sz * off] : [B[0] + sx * (off + W), B[1] + sz * (off + W)];
          const yaw = east ? Math.atan2(-uz, ux) : Math.atan2(uz, -ux);
          kit.at({ x: o[0], y: L0, z: o[1], yaw }, () => {
            alleys.stairs({ run, rise: h, w: W, landing: LANDING, left: east ? null : 'parapet', right: east ? 'parapet' : null });
            // the landing at the top: a block of stone against the wall, a parapet on its open side (solid down to DEEP)
            const zp = east ? [W, W + PAR] : [-PAR, 0];
            const ws = east ? [-backPad, 0.01] : [W - 0.01, W + backPad];
            kit.M.stone.box(run, run + TOP, kit.DEEP, h - 0.12, Math.min(0, ws[0]), Math.max(W, ws[1]), 'xXzZ');
            kit.M.dressing.box(run, run + TOP, h - 0.12, h, Math.min(0, ws[0]), Math.max(W, ws[1]), 'xXYzZ');
            kit.M.stone.box(run, run + TOP + PAR, kit.DEEP, h + 1.0, zp[0], zp[1], 'xXzZ');
            kit.M.dressing.box(run - 0.02, run + TOP + PAR + 0.02, h + 1.0, h + 1.12, zp[0] - 0.04, zp[1] + 0.04);
            kit.M.stone.box(run + TOP, run + TOP + PAR, kit.DEEP, h + 1.0, Math.min(0, zp[0]), Math.max(W, zp[1]), 'xXzZ');      // (its far end walled)
            // solid backing behind the stair's wall side so concave bends of the retaining wall never open beside the treads
            const half = (run - LANDING) / 2, nSteps = Math.max(2, Math.ceil(run / 1.5));
            for (let k = 0; k < nSteps; k++) {
              const u0 = run * k / nSteps, u1 = run * (k + 1) / nSteps, um = (u0 + u1) / 2;
              const ym = um < half ? h / 2 * um / half : um < half + LANDING ? h / 2 : h / 2 + h / 2 * (um - half - LANDING) / half;
              kit.M.stone.box(u0, u1, kit.DEEP, ym, ws[0], ws[1], 'xXYzZ');
            }
            // (what she meets: the landing out to the wall's face and a little over it, so nothing lies between it and the
            // walk; under the flight, along the wall, its slope, so no slot lies between the treads and the wall)
            kit.solid(run, run + TOP + PAR, Math.min(ws[0], zp[0]) - 0.02, Math.max(ws[1], zp[1]) + 0.02, (u, v, out) => {
              const wall = u > run + TOP || (v >= zp[0] && v <= zp[1]);
              out.push([kit.SOLID_DEEP, wall ? h + 1.12 : h, 'stone']);
            });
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

        // ---- the wall along its face: one continuous welded mitered ribbon (zero vertical slits at bends or ends),
        // from well below the foot up to the terrace plane at every vertex; parapet & coping continuous per span
        const cuts = new Set([r.x0, r.x1]);
        for (const p of r.face) if (p[0] > r.x0 + 0.05 && p[0] < r.x1 - 0.05) cuts.add(p[0]);
        for (const [o0, o1] of opens) for (const c of [o0, o1]) if (c > r.x0 + 0.05 && c < r.x1 - 0.05) cuts.add(c);
        const keyXs = [...cuts].sort((p, q) => p - q);
        const xs = [];
        for (let i = 0; i + 1 < keyXs.length; i++) {
          const n = Math.max(1, Math.ceil((keyXs[i + 1] - keyXs[i]) / PIECE));
          for (let k = 0; k < n; k++) xs.push(keyXs[i] + (keyXs[i + 1] - keyXs[i]) * k / n);
        }
        xs.push(keyXs[keyXs.length - 1]);

        const N = xs.length, pts = xs.map((x) => F(x)), yT = pts.map((p) => r.top(p[0], p[1]));
        let yBase = Infinity;
        for (const x of xs) yBase = Math.min(yBase, r.foot(x));
        yBase -= 1.5;
        const yDeep = yBase + kit.DEEP, BAT = 0.25;

        const segU = [], segN = [], arc = [0];
        for (let i = 0; i + 1 < N; i++) {
          const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1], l = Math.hypot(dx, dz) || 1;
          segU.push([dx / l, dz / l]);
          segN.push([-dz / l, dx / l]);
          arc.push(arc[i] + l);
        }
        const mit = [];
        for (let i = 0; i < N; i++) {
          if (i === 0) mit.push(segN[0]);
          else if (i === N - 1) mit.push(segN[N - 2]);
          else {
            const na = segN[i - 1], nb = segN[i], sx = na[0] + nb[0], sz = na[1] + nb[1], sl = Math.hypot(sx, sz) || 1;
            const ux = sx / sl, uz = sz / sl, k = 1 / Math.max(0.7, na[0] * ux + na[1] * uz);
            mit.push([ux * k, uz * k]);
          }
        }
        const offAt = (i, d) => [pts[i][0] + mit[i][0] * d, pts[i][1] + mit[i][1] * d];

        // continuous battered wall face & below-ground skirt (zero gaps anywhere along the face)
        for (let i = 0; i + 1 < N; i++) {
          const [bax, baz] = offAt(i, BAT), [bbx, bbz] = offAt(i + 1, BAT);
          const A = [bax, yBase, baz], B = [bbx, yBase, bbz], C = [pts[i + 1][0], yT[i + 1], pts[i + 1][1]], D = [pts[i][0], yT[i], pts[i][1]];
          const Da = [bax, yDeep, baz], Db = [bbx, yDeep, bbz];
          const out = [segN[i][0], 0.05, segN[i][1]];
          quad(kit.M.stone, A, B, C, D, [arc[i], yBase], [arc[i + 1], yBase], [arc[i + 1], yT[i + 1]], [arc[i], yT[i]], out);
          quad(kit.M.stone, Da, Db, B, A, [arc[i], yDeep], [arc[i + 1], yDeep], [arc[i + 1], yBase], [arc[i], yBase], [segN[i][0], 0, segN[i][1]]);
        }

        // parapet & coping along spans split cleanly at open stair mouths (all sides + bottom + end caps closed)
        const emitStrip = (mk, i0, i1, dOut, dIn, yLoAt, yHiAt) => {
          for (let i = i0; i < i1; i++) {
            const [oax, oaz] = offAt(i, dOut), [obx, obz] = offAt(i + 1, dOut);
            const [iax, iaz] = offAt(i, dIn), [ibx, ibz] = offAt(i + 1, dIn);
            const ya0 = yLoAt(i), yb0 = yLoAt(i + 1), ya1 = yHiAt(i), yb1 = yHiAt(i + 1);
            const OB0 = [oax, ya0, oaz], OB1 = [obx, yb0, obz], OT1 = [obx, yb1, obz], OT0 = [oax, ya1, oaz];
            const IB0 = [iax, ya0, iaz], IB1 = [ibx, yb0, ibz], IT1 = [ibx, yb1, ibz], IT0 = [iax, ya1, iaz];
            const out = [segN[i][0], 0, segN[i][1]], inn = [-segN[i][0], 0, -segN[i][1]];
            quad(mk, OB0, OB1, OT1, OT0, [arc[i], ya0], [arc[i + 1], yb0], [arc[i + 1], yb1], [arc[i], ya1], out);
            quad(mk, IB0, IB1, IT1, IT0, [arc[i], ya0], [arc[i + 1], yb0], [arc[i + 1], yb1], [arc[i], ya1], inn);
            quad(mk, OT0, OT1, IT1, IT0, [oax, -oaz], [obx, -obz], [ibx, -ibz], [iax, -iaz], [0, 1, 0]);
            quad(mk, OB0, OB1, IB1, IB0, [oax, -oaz], [obx, -obz], [ibx, -ibz], [iax, -iaz], [0, -1, 0]);
          }
          for (const [idx, sDir] of [[i0, -1], [i1, 1]]) {
            const sIdx = Math.min(N - 2, idx === i1 ? i1 - 1 : i0);
            const [ox, oz] = offAt(idx, dOut), [ix, iz] = offAt(idx, dIn), y0 = yLoAt(idx), y1 = yHiAt(idx);
            const out = [sDir * segU[sIdx][0], 0, sDir * segU[sIdx][1]];
            quad(mk, [ox, y0, oz], [ix, y0, iz], [ix, y1, iz], [ox, y1, oz], [0, y0], [dOut - dIn, y0], [dOut - dIn, y1], [0, y1], out);
          }
        };

        const pw = 0.5, ph = 1.0, ov = 0.0, ch = 0.12, cov = 0.05;
        let spanStart = 0;
        const isOpenSeg = (i) => { const xm = (xs[i] + xs[i + 1]) / 2; return opens.some(([o0, o1]) => xm > o0 && xm < o1); };
        while (spanStart < N - 1) {
          const open = isOpenSeg(spanStart);
          let spanEnd = spanStart + 1;
          while (spanEnd < N - 1 && isOpenSeg(spanEnd) === open) spanEnd++;
          if (!open) {
            emitStrip(kit.M.stone, spanStart, spanEnd, ov, -pw, (i) => yT[i] - 0.03, (i) => yT[i] + ph);
            emitStrip(kit.M.dressing, spanStart, spanEnd, ov + cov, -pw - cov, (i) => yT[i] + ph, (i) => yT[i] + ph + ch);
            for (let i = spanStart; i < spanEnd; i++) {
              const ya = yT[i], yb = yT[i + 1];
              kit.run(pts[i], pts[i + 1], 0, (len) => {
                kit.solid(-0.08, pw + 0.08, 0, len, (u, v, out) => {
                  if (u >= -ov && u <= pw) out.push([kit.SOLID_DEEP, ya + (yb - ya) * (v / len) + ph + ch, 'stone']);
                });
              });
            }
          } else {
            emitStrip(kit.M.dressing, spanStart, spanEnd, 0.10, -0.35, (i) => yT[i] - 0.04, (i) => yT[i] + 0.04);
          }
          spanStart = spanEnd;
        }

        // the run's exposed ends: a watertight wall closing the walk's side from z0 = f - P.walk to the battered front,
        // flush inside the run with a full return parapet and dressed coping matching the front wall (skipped where buried in the East Town Wall)
        const ends = [[r.x0, -1, 0]];
        if (r.x1 < 200) ends.push([r.x1, 1, N - 1]);
        for (const [xe, sDir, endIdx] of ends) {
          if (b.joins.some((xj) => Math.abs(xj - xe) < 0.05)) continue;            // (another run goes on from here: no end)
          const ew = pw;
          const xOut = xe, xIn = xe - sDir * ew;
          const f = zAt(r.face, xe), z0 = f - P.walk, z1 = f;
          const [fxIn, fzIn] = offAt(endIdx, -pw);
          const [, fbz] = offAt(endIdx, BAT);
          const zfBot = Math.max(f + BAT, fbz);
          const yb = r.top(xOut, z0), yf = r.top(xOut, z1), yfIn = r.top(xOut, fzIn);
          const outX = [sDir, 0, 0], inX = [-sDir, 0, 0];
          const xa = Math.min(xOut, xIn), xb = Math.max(xOut, xIn);
          // single seamless outer face from yBase to top of parapet on [z0, fzIn], plus front triangle/quad on [fzIn, f]
          quad(kit.M.stone, [xOut, yDeep, z0], [xOut, yDeep, zfBot], [xOut, yBase, zfBot], [xOut, yBase, z0], [z0, yDeep], [zfBot, yDeep], [zfBot, yBase], [z0, yBase], outX);
          quad(kit.M.stone, [xOut, yBase, z0], [xOut, yBase, fzIn], [xOut, yfIn + ph, fzIn], [xOut, yb + ph, z0], [z0, yBase], [fzIn, yBase], [fzIn, yfIn + ph], [z0, yb + ph], outX);
          quad(kit.M.stone, [xOut, yBase, fzIn], [xOut, yBase, zfBot], [xOut, yf, z1], [xOut, yfIn, fzIn], [fzIn, yBase], [zfBot, yBase], [z1, yf], [fzIn, yfIn], outX);
          // inner side facing the walk (single seamless face yBase .. y+ph on [z0, fzIn], plus front [fzIn, f] below yT)
          quad(kit.M.stone, [xIn, yDeep, z0], [xIn, yDeep, zfBot], [xIn, yBase, zfBot], [xIn, yBase, z0], [z0, yDeep], [zfBot, yDeep], [zfBot, yBase], [z0, yBase], inX);
          quad(kit.M.stone, [xIn, yBase, z0], [xIn, yBase, fzIn], [xIn, yfIn + ph, fzIn], [xIn, yb + ph, z0], [z0, yBase], [fzIn, yBase], [fzIn, yfIn + ph], [z0, yb + ph], inX);
          quad(kit.M.stone, [xIn, yBase, fzIn], [xIn, yBase, zfBot], [xIn, r.top(xIn, z1), z1], [xIn, r.top(xIn, fzIn), fzIn], [fzIn, yBase], [zfBot, yBase], [z1, yf], [fzIn, yfIn], inX);
          // back wall cap at z0, front foot skirt + batter below front wall
          quad(kit.M.stone, [xa, yDeep, z0], [xb, yDeep, z0], [xb, yb + ph, z0], [xa, yb + ph, z0], [xa, yDeep], [xb, yDeep], [xb, yb + ph], [xa, yb + ph], [0, 0, -1]);
          quad(kit.M.stone, [xa + 0.002, yDeep, zfBot], [xb - 0.002, yDeep, zfBot], [xb - 0.002, yBase, zfBot], [xa + 0.002, yBase, zfBot], [xa, yDeep], [xb, yDeep], [xb, yBase], [xa, yBase], [0, 0, 1]);
          quad(kit.M.stone, [xa + 0.002, yBase, zfBot], [xb - 0.002, yBase, zfBot], [xb - 0.002, yf, z1], [xa + 0.002, yf, z1], [xa, yBase], [xb, yBase], [xb, yf], [xa, yf], [0, BAT, 1]);
          // parapet top & junction cap at fzIn (closing any slight diagonal offset between xOut and fxIn)
          quad(kit.M.stone, [xOut, yb + ph, z0], [xIn, yb + ph, z0], [xIn, yfIn + ph, fzIn], [xOut, yfIn + ph, fzIn], [xOut, -z0], [xIn, -z0], [xIn, -fzIn], [xOut, -fzIn], [0, 1, 0]);
          const jOut = sDir < 0 ? Math.min(xOut, fxIn) : Math.max(xOut, fxIn);
          quad(kit.M.stone, [jOut, yfIn, fzIn], [xIn, yfIn, fzIn], [xIn, yfIn + ph, fzIn], [jOut, yfIn + ph, fzIn], [jOut, yfIn], [xIn, yfIn], [xIn, yfIn + ph], [jOut, yfIn + ph], [0, 0, 1]);
          if (Math.abs(fxIn - xOut) > 0.003 && (fxIn - xOut) * sDir < 0) {
            quad(kit.M.stone, [xOut, yfIn, fzIn], [xOut, yf, z1], [xOut, yf + ph, z1], [xOut, yfIn + ph, fzIn], [fzIn, yfIn], [z1, yf], [z1, yf + ph], [fzIn, yfIn + ph], outX);
          }
          // sloped dressed coping on top of the return parapet + flush corner cap extending front coping to co0
          const [fcxOut, fczOut] = offAt(endIdx, cov), [fcxIn, fczIn] = offAt(endIdx, -pw - cov);
          const co0 = xOut + sDir * cov, ci0 = xIn - sDir * cov;
          const cz0 = z0 - cov, cz1 = fczIn;
          const ybC = r.top(co0, cz0), yfC = r.top(co0, cz1);
          const cy0 = ybC + ph, cy1 = cy0 + ch, fy0 = yfC + ph, fy1 = fy0 + ch;
          const cxa = Math.min(co0, ci0), cxb = Math.max(co0, ci0);
          quad(kit.M.dressing, [co0, cy1, cz0], [ci0, cy1, cz0], [ci0, fy1, cz1], [co0, fy1, cz1], [co0, -cz0], [ci0, -cz0], [ci0, -cz1], [co0, -cz1], [0, 1, 0]);
          quad(kit.M.dressing, [co0, cy0, cz0], [ci0, cy0, cz0], [ci0, fy0, cz1], [co0, fy0, cz1], [co0, -cz0], [ci0, -cz0], [ci0, -cz1], [co0, -cz1], [0, -1, 0]);
          quad(kit.M.dressing, [co0, cy0, cz0], [co0, fy0, cz1], [co0, fy1, cz1], [co0, cy1, cz0], [cz0, cy0], [cz1, fy0], [cz1, fy1], [cz0, cy1], outX);
          quad(kit.M.dressing, [ci0, cy0, cz0], [ci0, fy0, cz1], [ci0, fy1, cz1], [ci0, cy1, cz0], [cz0, cy0], [cz1, fy0], [cz1, fy1], [cz0, cy1], inX);
          quad(kit.M.dressing, [cxa, cy0, cz0], [cxb, cy0, cz0], [cxb, cy1, cz0], [cxa, cy1, cz0], [cxa, cy0], [cxb, cy0], [cxb, cy1], [cxa, cy1], [0, 0, -1]);
          quad(kit.M.dressing, [cxa, fy0, cz1], [cxb, fy0, cz1], [cxb, fy1, cz1], [cxa, fy1, cz1], [cxa, fy0], [cxb, fy0], [cxb, fy1], [cxa, fy1], [0, 0, 1]);
          if ((co0 - fcxOut) * sDir > 0.005 && (co0 - fcxIn) * sDir > 0.005) {
            const fo0 = r.top(fcxOut, fczOut) + ph, fi0 = r.top(fcxIn, fczIn) + ph;
            const co0f0 = r.top(co0, fczOut) + ph;
            quad(kit.M.dressing, [fcxOut, fo0 + ch, fczOut], [co0, co0f0 + ch, fczOut], [co0, fy1, fczIn], [fcxIn, fi0 + ch, fczIn], [fcxOut, -fczOut], [co0, -fczOut], [co0, -fczIn], [fcxIn, -fczIn], [0, 1, 0]);
            quad(kit.M.dressing, [fcxOut, fo0, fczOut], [co0, co0f0, fczOut], [co0, fy0, fczIn], [fcxIn, fi0, fczIn], [fcxOut, -fczOut], [co0, -fczOut], [co0, -fczIn], [fcxIn, -fczIn], [0, -1, 0]);
            quad(kit.M.dressing, [co0, fy0, fczIn], [co0, co0f0, fczOut], [co0, co0f0 + ch, fczOut], [co0, fy1, fczIn], [fczIn, fy0], [fczOut, co0f0], [fczOut, co0f0 + ch], [fczIn, fy1], outX);
            quad(kit.M.dressing, [fcxOut, fo0, fczOut], [co0, co0f0, fczOut], [co0, co0f0 + ch, fczOut], [fcxOut, fo0 + ch, fczOut], [fcxOut, fo0], [co0, co0f0], [co0, co0f0 + ch], [fcxOut, fo0 + ch], [0, 0, 1]);
          }
          kit.solid(cxa, cxb, cz0, f, (u, v, out) => out.push([kit.SOLID_DEEP, r.top(xe, v) + ph + ch, 'stone']));
        }
        // the walk: one strip along the run, x by x as fillAt reads it (from just behind the face, under the coping, to a
        // sunlit dressed-stone border + 8 cm bevel sinking beneath the terrace plane at zb = f - P.walk so there is never
        // a black vertical drop or seam), plus a stone safety skirt beneath zb
        const xw = new Set(r.face.map((p) => p[0]));
        for (let x = r.x0 + 0.5; x < r.x1 - 0.25; x += 0.5) xw.add(x);
        const line = [...xw].filter((x) => x >= r.x0 && x <= r.x1).sort((p, q) => p - q).map((x) => {
          const f = zAt(r.face, x), zf = f - FRONT, zt = f - P.walk + 0.30, zv = f - P.walk + 0.08, zb = f - P.walk;
          return [
            [x, r.top(x, zf) + 0.020, zf],
            [x, r.top(x, zt) + 0.020, zt],
            [x, r.top(x, zv) + 0.020, zv],
            [x, r.top(x, zb) - 0.015, zb],
          ];
        });
        const uv = (p) => [p[0], -p[2]];
        for (let i = 0; i + 1 < line.length; i++) {
          const [fa, ta, va, ba] = line[i], [fb, tb, vb, bb] = line[i + 1];
          quad(kit.M.paving, fa, fb, tb, ta, uv(fa), uv(fb), uv(tb), uv(ta), [0, 1, 0]);
          quad(kit.M.dressing, ta, tb, vb, va, uv(ta), uv(tb), uv(vb), uv(va), [0, 1, 0]);
          quad(kit.M.dressing, va, vb, bb, ba, uv(va), uv(vb), uv(bb), uv(ba), [0, 1, 0]);
        }
        const low = (p) => Math.min(p[1] - 0.3, ground(p[0], p[2]), ground(p[0], p[2] - 1), ground(p[0] - 1, p[2]), ground(p[0] + 1, p[2])) - 0.5;
        for (let i = 0; i + 1 < line.length; i++) {
          const p = line[i][3], q = line[i + 1][3], pl = low(p), ql = low(q);
          quad(kit.M.stone, [p[0], pl, p[2]], p, q, [q[0], ql, q[2]], [-p[0], pl], [-p[0], p[1]], [-q[0], q[1]], [-q[0], ql], [0, 0, -1]);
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
