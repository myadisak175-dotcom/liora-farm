// town-river-kit.js
// The river's pieces: a stone bridge of many arches, a quay with its water stairs, timber piers, moored boats. The user,
// 10 Dec 2026, choosing the next set of pieces for her town: "สะพานหินกับท่าเรือ" (a stone bridge of several arches across
// the river, a stone quay, timber piers, boats moored, to fit the river of Gemini's metropolis: docs/metropolis-plan.md,
// its water at 0 m, its quay at +2.5 m, its bridge's crown at +7.8 m). Built as the town's wall and houses are
// (docs/world-rules.md, *Houses and the town*: Central Europe about 1450–1700, calm, structural detail, nothing a mason or
// a carpenter would not have made for a reason), on the town wall's kit (town-wall-kit.js: makers by material, frames,
// solids) and the castle's (castle-kit.js: poly, and its square tower for the bridge's gate). Stone the river wets is
// darker up to a hand over the water (wetStone).
//
//   const kit = createWallKit(), castle = createCastleKit(kit), river = createRiverKit(kit, castle);
//   river.bridge({ L, W, t, deck, spans, ring, fill, cut, capUp, capH, foot, wet, ph, from })
//                     in its own frame (kit.at): along local x from 0 to L, across z (its two faces at z = ±(W/2 + t)).
//                     deck(x): the deck's height there; spans: [{ a, b, spring }] the openings (x from a to b; its arch
//                     springs at `spring`, a segment of a circle up to its crown, ring + fill under the deck; a half
//                     circle at most, the piers carried up if it would be more). Between two spans a pier with a
//                     cutwater either side (cut: m it stands out), capped (capUp m over the higher springing, a slope of
//                     dressed stone capH high against the face); a parapet ph high either side (from: m before x 0 it
//                     begins: it meets a wall there), a string course under it, the deck paved. foot: where its faces go
//                     down to. Returns { B (half its whole width), arches }
//   river.quay({ line, top, foot, wet, coping, over, capH, rings, bollards })   a quay's face along line ([x, z], the
//                     water on its right going along it, as kit.run's outside): stone over the wet line, wetStone under
//                     it, a dressed coping flush with the top (over: m it stands out over the water), iron rings on the
//                     face every `rings` m, stone bollards behind the coping every `bollards` m (0: none). Its top is the
//                     land's (the world paves it); ends: whether each end of the line shows its coping's end (false: it
//                     stands against something). Returns { at(s) -> { x, z, n: [x, z] outward, d: [x, z] along }, inner (the
//                     coping's inner edge: where the paving begins), bollards ([x, z] each) }
//   river.waterStairs({ run, rise, w, landing, under, over })   in its frame: steps up along +x from a landing (landing
//                     m long, at y 0, `over` m over the water) to rise, z 0..w (z 0 against the quay's face, z w over the
//                     water: its side faced in stone); under: steps going on down from the landing into the water (m along -x)
//   river.pier({ L, w, top, bed, step })   a timber pier in its frame: from the quay's face (x 0) out along +x for L, z
//                     -w/2..w/2, its deck of boards at `top`, on piles (rows `step` m apart, down to bed(x)), two bollards
//                     of timber at its end
//   river.rope(A, B, sag)   a mooring line from A to B ([x, y, z]), hanging sag m at its middle
//   riverBoat(kit, { kind, L, B })   a boat in kit's frame (its own kit: the page rocks it on the water, a group of
//                     its own), bow along +x, the water's surface at y 0: 'rowboat' (thwarts) or 'barge' (a long rising bow,
//                     a hut of boards at the stern). Its solids are in that kit's frame. Returns { L, B, floor, rim }
// Everything is what she meets too (kit.solid: her floor map): she walks the bridge, the quay, the piers and the boats,
// climbs the bridge's faces and the quay's, swims under the arches and the piers (their piles are colliders).

import * as THREE from 'three';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// a quad of a maker with its own uvs, turned to face `toward`
function quadOf(mk, P, UV, toward) {
  const n = crs(sub(P[1], P[0]), sub(P[2], P[0]));
  const o = dot(n, toward) < 0 ? [0, 3, 2, 1] : [0, 1, 2, 3];
  mk.tri(P[o[0]], P[o[1]], P[o[2]], UV[o[0]], UV[o[1]], UV[o[2]]);
  mk.tri(P[o[0]], P[o[2]], P[o[3]], UV[o[0]], UV[o[2]], UV[o[3]]);
}
function triOf(mk, P, UV, toward) {
  const o = dot(crs(sub(P[1], P[0]), sub(P[2], P[0])), toward) < 0 ? [0, 2, 1] : [0, 1, 2];
  mk.tri(P[o[0]], P[o[1]], P[o[2]], UV[o[0]], UV[o[1]], UV[o[2]]);
}
// a face from y0 to y1 split at the wet line: the wet stone under it, the dry over it (fn(mk, ya, yb) draws one part)
function wetSplit(M, y0, y1, wet, fn) {
  if (y0 < wet) fn(M.wetStone, y0, Math.min(y1, wet));
  if (y1 > wet) fn(M.stone, Math.max(y0, wet), y1);
}

export function createRiverKit(kit, castle) {
  const M = kit.M, { solid, collider } = kit, SD = kit.SOLID_DEEP, DEEP = kit.DEEP;
  const { poly } = castle;
  const quad = (name, P, UV, toward) => quadOf(M[name], P, UV, toward);

  const river = {
    // ---- the bridge: piers and arches, its faces, the deck between its parapets
    bridge({ L, W = 7.2, t = 0.45, deck, spans, ring = 0.7, fill = 0.55, cut = 2.1, capUp = 1.4, capH = 1.1, foot = -9, wet = 0.3, ph = 1.05, from = 0 }) {
      const B = W / 2 + t, cap = 0.12;
      const arches = spans.map(({ a, b, spring }) => {
        const c = (a + b) / 2, h = (b - a) / 2, yc = deck(c) - ring - fill;
        let sp = spring, r = yc - sp;
        if (r > h) { r = h; sp = yc - h; }                                     // (no more than a half circle: the piers go up to where it springs)
        const R = (h * h + r * r) / (2 * r), y0 = yc - R, t0 = Math.asin(Math.max(-1, Math.min(1, (sp - y0) / R)));
        return { a, b, c, h, sp, R, y0, t0, yc };
      });
      const under = (s, x) => s.y0 + Math.sqrt(Math.max(0, s.R * s.R - (x - s.c) * (x - s.c)));
      const spanAt = (x) => arches.find((s) => x > s.a && x < s.b) || null;
      const piers = [];
      for (let i = 0; i + 1 < arches.length; i++) {
        const x0 = arches[i].b, x1 = arches[i + 1].a, m = (x0 + x1) / 2;
        piers.push({ x0, x1, m, half: (x1 - x0) / 2, capY: Math.max(arches[i].sp, arches[i + 1].sp) + capUp });
      }
      const xs = [];                                                           // the deck's profile, sampled
      for (let x = -from; x < L - 1e-6; x += 1) xs.push(x);
      xs.push(L);

      // its two faces: the spandrels and the piers over the wet line, the parapet's outer face, in one outline each
      const outline = [[-from, wet]];
      for (const s of arches) {
        outline.push([s.a, wet], [s.a, s.sp]);
        for (let i = 1; i < 16; i++) { const th = Math.PI - s.t0 - (Math.PI - 2 * s.t0) * i / 16; outline.push([s.c + s.R * Math.cos(th), s.y0 + s.R * Math.sin(th)]); }
        outline.push([s.b, s.sp], [s.b, wet]);
      }
      outline.push([L, wet]);
      for (let i = xs.length - 1; i >= 0; i--) outline.push([xs[i], deck(xs[i]) + ph - cap]);
      const faceG = new THREE.ShapeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y))));
      M.stone.take(faceG.clone(), new THREE.Matrix4().makeTranslation(0, 0, B));
      M.stone.take(faceG.clone(), new THREE.Matrix4().makeTranslation(0, 0, -B), true);
      // ... under the wet line: the piers and the abutments (between the openings), wet
      const solidX = [[-from, arches[0].a], ...piers.map((p) => [p.x0, p.x1]), [arches[arches.length - 1].b, L]];
      for (const [x0, x1] of solidX) {
        M.wetStone.rect([x0, foot, B], [1, 0, 0], [0, 1, 0], x1 - x0, wet - foot, x0, foot);
        M.wetStone.rect([x1, foot, -B], [-1, 0, 0], [0, 1, 0], x1 - x0, wet - foot, -x1, foot);
      }
      // the piers' sides under the arches, and the vaults
      for (const s of arches) {
        wetSplit(M, foot, s.sp, wet, (mk, y0, y1) => {
          mk.rect([s.a, y0, B], [0, 0, -1], [0, 1, 0], 2 * B, y1 - y0, -B, y0);         // (facing +x, into the opening)
          mk.rect([s.b, y0, -B], [0, 0, 1], [0, 1, 0], 2 * B, y1 - y0, -B, y0);         // (facing -x)
        });
        for (let i = 0; i < 16; i++) {
          const ta = Math.PI - s.t0 - (Math.PI - 2 * s.t0) * i / 16, tb = Math.PI - s.t0 - (Math.PI - 2 * s.t0) * (i + 1) / 16;
          const xa = s.c + s.R * Math.cos(ta), ya = s.y0 + s.R * Math.sin(ta), xb = s.c + s.R * Math.cos(tb), yb = s.y0 + s.R * Math.sin(tb);
          const la = s.R * (Math.PI - s.t0 - ta), lb = s.R * (Math.PI - s.t0 - tb);      // (uv: metres round the vault, across it)
          quad('stone', [[xa, ya, -B], [xb, yb, -B], [xb, yb, B], [xa, ya, B]], [[-B, la], [-B, lb], [B, lb], [B, la]], [s.c - (xa + xb) / 2, s.y0 - (ya + yb) / 2, 0]);
        }
        // its ring of voussoirs on each face, standing out 6 cm
        const sh = new THREE.Shape();
        sh.absarc(s.c, s.y0, s.R + ring, s.t0, Math.PI - s.t0, false);
        sh.lineTo(s.c + s.R * Math.cos(Math.PI - s.t0), s.y0 + s.R * Math.sin(Math.PI - s.t0));
        sh.absarc(s.c, s.y0, s.R, Math.PI - s.t0, s.t0, true);
        const rg = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false, curveSegments: 20 });
        M.dressing.take(rg.clone().translate(0, 0, B));
        M.dressing.take(rg.clone().translate(-s.c, 0, B).rotateY(Math.PI).translate(s.c, 0, 0));      // (turned about its middle: the same ring on the other face)
      }
      // the cutwaters: a point of stone up- and downstream of each pier, up to a cap sloping back against the face
      for (const p of piers) for (const sd of [-1, 1]) {
        const P1 = [p.x0, sd * B], P2 = [p.x1, sd * B], N = [p.m, sd * (B + cut)];
        for (const [A, C] of [[P1, N], [N, P2]]) {
          const l = Math.hypot(C[0] - A[0], C[1] - A[1]), mid = [(A[0] + C[0]) / 2, (A[1] + C[1]) / 2];
          const out = [mid[0] - p.m, 0, mid[1] - sd * B];                       // (away from the pier's middle)
          const s0 = A === P1 ? 0 : Math.hypot(N[0] - P1[0], N[1] - P1[1]);
          wetSplit(M, foot, p.capY, wet, (mk, y0, y1) => quadOf(mk, [[A[0], y0, A[1]], [C[0], y0, C[1]], [C[0], y1, C[1]], [A[0], y1, A[1]]], [[s0, y0], [s0 + l, y0], [s0 + l, y1], [s0, y1]], out));
        }
        const apex = [p.m, p.capY + capH, sd * B];
        poly('dressing', [[P1[0], p.capY, P1[1]], [N[0], p.capY, N[1]], apex], [-(p.m - p.x0) * 0.3, 1, sd]);
        poly('dressing', [[N[0], p.capY, N[1]], [P2[0], p.capY, P2[1]], apex], [(p.x1 - p.m) * 0.3, 1, sd]);
      }
      // along the deck: the paving, the parapets' inner faces, their copings, the string course on each face
      for (let i = 0; i + 1 < xs.length; i++) {
        const x0 = xs[i], x1 = xs[i + 1], d0 = deck(x0), d1 = deck(x1), up = [-(d1 - d0), x1 - x0, 0];
        quad('paving', [[x0, d0, -W / 2], [x1, d1, -W / 2], [x1, d1, W / 2], [x0, d0, W / 2]], [[x0, -W / 2], [x1, -W / 2], [x1, W / 2], [x0, W / 2]], up);
        for (const sd of [-1, 1]) {
          const zi = sd * W / 2, zo = sd * B;
          quad('stone', [[x0, d0, zi], [x1, d1, zi], [x1, d1 + ph - cap, zi], [x0, d0 + ph - cap, zi]], [[x0, d0], [x1, d1], [x1, d1 + ph - cap], [x0, d0 + ph - cap]], [0, 0, -sd]);
          // the coping: over the parapet, 5 cm out either side
          const a = sd * (W / 2 - 0.05), b = sd * (B + 0.05), y0 = d0 + ph, y1 = d1 + ph;
          quad('dressing', [[x0, y0, a], [x1, y1, a], [x1, y1, b], [x0, y0, b]], [[x0, a], [x1, a], [x1, b], [x0, b]], up);
          for (const [z, n] of [[a, -sd], [b, sd]]) quad('dressing', [[x0, y0 - cap, z], [x1, y1 - cap, z], [x1, y1, z], [x0, y0, z]], [[x0, y0 - cap], [x1, y1 - cap], [x1, y1], [x0, y0]], [0, 0, n]);
          for (const [za, zb] of [[a, zi], [zo, b]]) quad('dressing', [[x0, y0 - cap, za], [x1, y1 - cap, za], [x1, y1 - cap, zb], [x0, y0 - cap, zb]], [[x0, za], [x1, za], [x1, zb], [x0, zb]], [0, -1, 0]);
          // the string course: a band of dressed stone 8 cm out, under the parapet
          if (x1 > 0) {
            const zs = sd * (B + 0.08), ya0 = d0 - 0.32, ya1 = d1 - 0.32, yb0 = d0 - 0.1, yb1 = d1 - 0.1;
            quad('dressing', [[x0, ya0, zs], [x1, ya1, zs], [x1, yb1, zs], [x0, yb0, zs]], [[x0, ya0], [x1, ya1], [x1, yb1], [x0, yb0]], [0, 0, sd]);
            quad('dressing', [[x0, yb0, zo], [x1, yb1, zo], [x1, yb1, zs], [x0, yb0, zs]], [[x0, zo], [x1, zo], [x1, zs], [x0, zs]], up);
            quad('dressing', [[x0, ya0, zo], [x1, ya1, zo], [x1, ya1, zs], [x0, ya0, zs]], [[x0, zo], [x1, zo], [x1, zs], [x0, zs]], [0, -1, 0]);
          }
        }
      }
      // the parapets' ends, and the string course's
      for (const [x, n] of [[-from, -1], [L, 1]]) for (const sd of [-1, 1]) {
        const d = deck(x), zi = sd * W / 2, zo = sd * B;
        quad('stone', [[x, d, zi], [x, d, zo], [x, d + ph - cap, zo], [x, d + ph - cap, zi]], [[zi, d], [zo, d], [zo, d + ph - cap], [zi, d + ph - cap]], [n, 0, 0]);
        const a = sd * (W / 2 - 0.05), b = sd * (B + 0.05);
        quad('dressing', [[x, d + ph - cap, a], [x, d + ph - cap, b], [x, d + ph, b], [x, d + ph, a]], [[a, d], [b, d], [b, d + cap], [a, d + cap]], [n, 0, 0]);
      }
      for (const sd of [-1, 1]) {                                              // (where the course ends at the bridge's south end)
        const d = deck(L), zs = sd * (B + 0.08), zo = sd * B;
        quad('dressing', [[L, d - 0.32, zo], [L, d - 0.32, zs], [L, d - 0.1, zs], [L, d - 0.1, zo]], [[zo, 0], [zs, 0], [zs, 0.22], [zo, 0.22]], [1, 0, 0]);
      }

      // where she meets it: the deck and the parapets (the arches under them: under an arch the water, a span of its own);
      // the cutwaters up to their caps
      solid(-from, L, -B - cut - 0.05, B + cut + 0.05, (u, v, o) => {
        if (u < -from) return;
        const av = Math.abs(v), d = deck(u);
        if (av <= B) {
          const top = av > W / 2 ? d + ph : d, kind = av > W / 2 ? 'stone' : 'paving', s = spanAt(u);
          o.push([s ? under(s, u) : SD, top, kind]);
          return;
        }
        for (const p of piers) {
          if (u < p.x0 || u > p.x1) continue;
          const w = av - B, k = 1 - Math.abs(u - p.m) / p.half - w / cut;
          if (k > 0) o.push([SD, p.capY + capH * k, 'stone']);
        }
      });
      return { B, arches, piers, under, spanAt };
    },

    // ---- a quay's face along a line, its coping flush with the top, rings and bollards
    quay({ line, top = 2.5, foot = -9, wet = 0.3, coping = 0.5, over = 0.08, capH = 0.3, rings = 9, bollards = 15, ends = [true, true] }) {
      const segs = [];
      let s = 0;
      for (let i = 0; i + 1 < line.length; i++) {
        const A = line[i], C = line[i + 1], l = Math.hypot(C[0] - A[0], C[1] - A[1]), d = [(C[0] - A[0]) / l, (C[1] - A[1]) / l];
        segs.push({ A, C, l, s0: s, d, n: [-d[1], d[0]] });                     // (n: outward, toward the water)
        s += l;
      }
      const total = s;
      // the line moved out (or in, -) by m: each corner mitred
      const offset = (m) => line.map((P, i) => {
        const a = segs[Math.max(0, i - 1)], b = segs[Math.min(segs.length - 1, i)];
        let nx = a.n[0] + b.n[0], nz = a.n[1] + b.n[1];
        const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
        const k = m / Math.max(0.5, nx * b.n[0] + nz * b.n[1]);
        return [P[0] + nx * k, P[1] + nz * k];
      });
      const outer = offset(over), inner = offset(-coping), sAt = (i) => (i < segs.length ? segs[i].s0 : total);
      for (let i = 0; i < segs.length; i++) {
        const g = segs[i], toward = [g.n[0], 0, g.n[1]], sa = sAt(i), sb = sAt(i + 1);
        // the face, from its foot to the coping's underside
        wetSplit(M, foot, top - capH, wet, (mk, y0, y1) => quadOf(mk, [[g.A[0], y0, g.A[1]], [g.C[0], y0, g.C[1]], [g.C[0], y1, g.C[1]], [g.A[0], y1, g.A[1]]], [[sa, y0], [sb, y0], [sb, y1], [sa, y1]], toward));
        // the coping: its top (flush with the quay), its front, its underside over the water
        const o0 = outer[i], o1 = outer[i + 1], i0 = inner[i], i1 = inner[i + 1];
        quad('dressing', [[o0[0], top, o0[1]], [o1[0], top, o1[1]], [i1[0], top, i1[1]], [i0[0], top, i0[1]]], [[sa, over], [sb, over], [sb, -coping], [sa, -coping]], [0, 1, 0]);
        quad('dressing', [[o0[0], top - capH, o0[1]], [o1[0], top - capH, o1[1]], [o1[0], top, o1[1]], [o0[0], top, o0[1]]], [[sa, top - capH], [sb, top - capH], [sb, top], [sa, top]], toward);
        quad('dressing', [[g.A[0], top - capH, g.A[1]], [g.C[0], top - capH, g.C[1]], [o1[0], top - capH, o1[1]], [o0[0], top - capH, o0[1]]], [[sa, 0], [sb, 0], [sb, over], [sa, over]], [0, -1, 0]);
      }
      // the coping's ends
      for (const [i, sd, e] of [[0, -1, 0], [line.length - 1, 1, 1]]) {
        if (!ends[e]) continue;                                                // (an end against something: the bridge's face)
        const g = segs[Math.min(i, segs.length - 1)], o = outer[i], n = inner[i];
        quad('dressing', [[o[0], top - capH, o[1]], [n[0], top - capH, n[1]], [n[0], top, n[1]], [o[0], top, o[1]]], [[0, 0], [coping + over, 0], [coping + over, capH], [0, capH]], [sd * g.d[0], 0, sd * g.d[1]]);
      }
      const at = (q) => {
        const g = segs.find((e) => q <= e.s0 + e.l) || segs[segs.length - 1], f = Math.min(1, Math.max(0, (q - g.s0) / g.l));
        return { x: g.A[0] + (g.C[0] - g.A[0]) * f, z: g.A[1] + (g.C[1] - g.A[1]) * f, n: g.n, d: g.d };
      };
      // iron rings on the face under the coping, each on its staple
      if (rings > 0) for (let q = rings / 2; q < total; q += rings) {
        const p = at(q), yaw = Math.atan2(p.n[0], p.n[1]), y = top - capH - 0.28;
        const tor = new THREE.TorusGeometry(0.11, 0.019, 6, 18).rotateY(yaw).translate(p.x + p.n[0] * 0.04, y, p.z + p.n[1] * 0.04);
        M.iron.take(tor);
        M.iron.take(new THREE.BoxGeometry(0.07, 0.07, 0.06).rotateY(yaw).translate(p.x + p.n[0] * 0.03, y + 0.11, p.z + p.n[1] * 0.03));
      }
      // stone bollards behind the coping
      const posts = [];
      if (bollards > 0) for (let q = bollards / 2; q < total; q += bollards) {
        const p = at(q), x = p.x - p.n[0] * (coping + 0.45), z = p.z - p.n[1] * (coping + 0.45);
        posts.push([x, z]);
        M.dressing.take(new THREE.CylinderGeometry(0.21, 0.25, 0.62, 14).translate(x, top + 0.31, z));
        M.dressing.take(new THREE.CylinderGeometry(0.27, 0.22, 0.12, 14).translate(x, top + 0.68, z));
        M.dressing.take(new THREE.SphereGeometry(0.27, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1).translate(x, top + 0.74, z));
        collider(x, z, 0.3, top - 0.5, top + 0.86);
      }
      return { at, total, outer, inner, bollards: posts };
    },

    // ---- stone steps down the quay's face into the water, standing out from it
    waterStairs({ run, rise, w = 1.8, landing = 2.0, under = 1.6, over = 0.35 }) {
      const n = Math.max(1, Math.round(rise / 0.18)), r = rise / n, go = run / n, wet = 0.3 - over;      // (its frame stands at the landing, `over` m over the water)
      const treads = [];                                                       // [x0, x1, y]
      for (let i = Math.ceil(under / go); i >= 1; i--) treads.push([-i * go, -(i - 1) * go, -i * r]);
      treads.push([0, landing, 0]);
      for (let i = 1; i <= n; i++) treads.push([landing + (i - 1) * go, landing + i * go, i === n ? rise - 0.01 : i * r]);
      let prev = null;
      for (const [x0, x1, y] of treads) {
        const below = y < wet;
        quad(below ? 'wetStone' : 'dressing', [[x0, y, 0], [x1, y, 0], [x1, y, w], [x0, y, w]], [[x0, 0], [x1, 0], [x1, w], [x0, w]], [0, 1, 0]);
        // its riser (facing down the flight) and its open side over the water
        const yr = prev === null ? DEEP : prev;
        if (y > yr) wetSplit(M, yr, y, wet, (mk, y0, y1) => quadOf(mk, [[x0, y0, 0], [x0, y0, w], [x0, y1, w], [x0, y1, 0]], [[0, y0], [w, y0], [w, y1], [0, y1]], [-1, 0, 0]));
        else if (y < yr) wetSplit(M, y, yr, wet, (mk, y0, y1) => quadOf(mk, [[x0, y0, 0], [x0, y0, w], [x0, y1, w], [x0, y1, 0]], [[0, y0], [w, y0], [w, y1], [0, y1]], [1, 0, 0]));
        wetSplit(M, DEEP, y, wet, (mk, y0, y1) => quadOf(mk, [[x0, y0, w], [x1, y0, w], [x1, y1, w], [x0, y1, w]], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], [0, 0, 1]));
        prev = y;
      }
      // a dressed edge along the open side, stepping with the flight and 5 cm out: so it reads as steps from the water
      const edge = treads.filter(([, , y]) => y >= wet);
      edge.forEach(([xa, xb, ya], i) => {
        const y0 = ya - 0.24, prevY = i > 0 ? edge[i - 1][2] : -Infinity;
        quadOf(M.dressing, [[xa, y0, w + 0.05], [xb, y0, w + 0.05], [xb, ya, w + 0.05], [xa, ya, w + 0.05]], [[xa, y0], [xb, y0], [xb, ya], [xa, ya]], [0, 0, 1]);
        quadOf(M.dressing, [[xa, ya, w], [xb, ya, w], [xb, ya, w + 0.05], [xa, ya, w + 0.05]], [[xa, 0], [xb, 0], [xb, 0.05], [xa, 0.05]], [0, 1, 0]);
        quadOf(M.dressing, [[xa, y0, w], [xb, y0, w], [xb, y0, w + 0.05], [xa, y0, w + 0.05]], [[xa, 0], [xb, 0], [xb, 0.05], [xa, 0.05]], [0, -1, 0]);
        const lo = prevY > y0 ? prevY : y0;                                    // (its end facing down the flight, where it steps up)
        quadOf(M.dressing, [[xa, lo, w], [xa, lo, w + 0.05], [xa, ya, w + 0.05], [xa, ya, w]], [[0, lo], [0.05, lo], [0.05, ya], [0, ya]], [-1, 0, 0]);
        if (i === edge.length - 1) quadOf(M.dressing, [[xb, y0, w], [xb, y0, w + 0.05], [xb, ya, w + 0.05], [xb, ya, w]], [[0, y0], [0.05, y0], [0.05, ya], [0, ya]], [1, 0, 0]);
      });
      const end = landing + run, first = treads[0][0];
      wetSplit(M, DEEP, rise - 0.01, wet, (mk, y0, y1) => quadOf(mk, [[end, y0, 0], [end, y0, w], [end, y1, w], [end, y1, 0]], [[0, y0], [w, y0], [w, y1], [0, y1]], [1, 0, 0]));
      solid(first, end, 0, w, (u, v, o) => {
        for (const [x0, x1, y] of treads) if (u >= x0 && u <= x1) { o.push([SD, y, 'stone']); return; }
      });
      return { end, first };
    },

    // ---- a timber pier on piles, its deck of boards
    pier({ L, w = 3.2, top = 2.5, bed = () => -3, step = 2.6 }) {
      const th = 0.07, jd = 0.22, cd = 0.24, x0 = 0.14;                        // the boards (clear of the quay's coping), the joists, the caps on the piles
      const yj = top - th, yc = yj - jd, yp = yc - cd;
      quad('planks', [[x0, top, -w / 2], [L, top, -w / 2], [L, top, w / 2], [x0, top, w / 2]], [[-w / 2, x0], [-w / 2, L], [w / 2, L], [w / 2, x0]], [0, 1, 0]);
      for (const sd of [-1, 1]) quad('planks', [[x0, yj, sd * w / 2], [L, yj, sd * w / 2], [L, top, sd * w / 2], [x0, top, sd * w / 2]], [[x0, yj], [L, yj], [L, top], [x0, top]], [0, 0, sd]);
      quad('planks', [[L, yj, -w / 2], [L, yj, w / 2], [L, top, w / 2], [L, top, -w / 2]], [[-w / 2, yj], [w / 2, yj], [w / 2, top], [-w / 2, top]], [1, 0, 0]);
      quad('planks', [[x0, yj, -w / 2], [L, yj, -w / 2], [L, yj, w / 2], [x0, yj, w / 2]], [[-w / 2, x0], [-w / 2, L], [w / 2, L], [w / 2, x0]], [0, -1, 0]);
      for (const z of [-w / 2 + 0.3, 0, w / 2 - 0.3]) M.timber.box(x0, L - 0.05, yc, yj, z - 0.08, z + 0.08, 'xXyzZ');
      const rows = Math.max(1, Math.round((L - 1.4) / step)), xr = (i) => 1.1 + (L - 1.4) * i / rows;
      for (let i = 0; i <= rows; i++) {
        const x = xr(i);
        M.timber.box(x - 0.13, x + 0.13, yp, yc, -w / 2 - 0.12, w / 2 + 0.12, 'xXyzZ');
        for (const z of [-w / 2 + 0.2, w / 2 - 0.2]) {
          const b = bed(x) - 1.2;
          M.timber.take(new THREE.CylinderGeometry(0.15, 0.16, yp - b, 9, 1, true).translate(x, (yp + b) / 2, z));
          collider(x, z, 0.2, -12, yp);
        }
      }
      // two bollards of timber at its end
      for (const z of [-w / 2 + 0.28, w / 2 - 0.28]) {
        M.timber.take(new THREE.CylinderGeometry(0.13, 0.14, 0.62, 10).translate(L - 0.32, top + 0.31, z));
        M.timber.take(new THREE.CylinderGeometry(0.1, 0.13, 0.08, 10).translate(L - 0.32, top + 0.66, z));
        collider(L - 0.32, z, 0.2, top - 0.3, top + 0.72);
      }
      solid(-0.3, L, -w / 2, w / 2, (u, v, o) => o.push([yp, top, 'wood']));      // (from 30 cm into the quay: no gap underfoot at its root)
      return { ends: [[L - 0.32, top + 0.5, -w / 2 + 0.28], [L - 0.32, top + 0.5, w / 2 - 0.28]], rows: rows + 1 };
    },

    // ---- a mooring line, hanging between two points
    rope(A, C, sag = 0.3, r = 0.022) {
      const k = 6, P = [];
      for (let i = 0; i <= k; i++) {
        const f = i / k;
        P.push(new THREE.Vector3(A[0] + (C[0] - A[0]) * f, A[1] + (C[1] - A[1]) * f - sag * 4 * f * (1 - f), A[2] + (C[2] - A[2]) * f));
      }
      M.rope.take(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 12, r, 5, false));
    },
  };
  return river;
}

// ---- a boat, in its own kit (the page rocks it on the water): its hull of planks, tarred outside, bare inside
export function riverBoat(kit, { kind = 'rowboat', L = kind === 'barge' ? 12.5 : 4.4, B = kind === 'barge' ? 2.7 : 1.36 } = {}) {
  const M = kit.M, SD = kit.SOLID_DEEP;
  const barge = kind === 'barge';
  const draft = barge ? 0.24 : 0.15, sheer = barge ? 0.62 : 0.4, bow = barge ? 1.0 : 0.6, transom = barge ? 0.78 : 0.6, flare = barge ? 0.82 : 0.7;
  const n = barge ? 22 : 16, T = 0.045;                                      // stations; the planks' thickness
  const sec = [];
  for (let i = 0; i <= n; i++) {
    const t = -1 + 2 * i / n, x = t * L / 2;
    const fb = t > 0 ? 1 - Math.pow(t, barge ? 2.6 : 2.0) : 1 - (1 - transom) * t * t;
    const gb = Math.max(0.03, B / 2 * fb), bb = Math.max(0.02, gb * flare * (t > 0 ? 1 - 0.55 * t * t : 1));
    const yb = -draft + bow * Math.pow(Math.max(0, t), barge ? 3.0 : 2.2) + (t < 0 ? 0.07 * t * t : 0);
    const yg = sheer + (barge ? 0.35 : 0.22) * Math.pow(Math.max(0, t), 2) + 0.05 * t * t;
    sec.push({ x, gb, bb, yb, yg });
  }
  const side = (s, sd) => ({ lo: [s.x, s.yb, sd * s.bb], hi: [s.x, s.yg, sd * s.gb], len: Math.hypot(s.gb - s.bb, s.yg - s.yb) });
  for (let i = 0; i < n; i++) {
    const a = sec[i], b = sec[i + 1];
    for (const sd of [-1, 1]) {
      const A = side(a, sd), C = side(b, sd);
      quadOf(M.hull, [A.lo, C.lo, C.hi, A.hi], [[a.x, 0], [b.x, 0], [b.x, C.len], [a.x, A.len]], [0, 0.2, sd]);
      // inside: the same planks 4.5 cm in, from the floor up to the rail
      const ia = [a.x, a.yb + 0.07, sd * Math.max(0.01, a.bb - T)], ib = [b.x, b.yb + 0.07, sd * Math.max(0.01, b.bb - T)];
      const ja = [a.x, a.yg, sd * Math.max(0.01, a.gb - T)], jb = [b.x, b.yg, sd * Math.max(0.01, b.gb - T)];
      quadOf(M.boatWood, [ia, ib, jb, ja], [[a.x, 0], [b.x, 0], [b.x, A.len], [a.x, A.len]], [0, 0.1, -sd]);
      // the rail along the top
      quadOf(M.timber, [A.hi, C.hi, jb, ja], [[a.x, 0], [b.x, 0], [b.x, T], [a.x, T]], [0, 1, 0]);
    }
    quadOf(M.hull, [[a.x, a.yb, -a.bb], [b.x, b.yb, -b.bb], [b.x, b.yb, b.bb], [a.x, a.yb, a.bb]], [[a.x, -a.bb], [b.x, -b.bb], [b.x, b.bb], [a.x, a.bb]], [0, -1, 0]);
    const fa = Math.max(0.01, a.bb - T), fbb = Math.max(0.01, b.bb - T);
    quadOf(M.boatWood, [[a.x, a.yb + 0.07, -fa], [b.x, b.yb + 0.07, -fbb], [b.x, b.yb + 0.07, fbb], [a.x, a.yb + 0.07, fa]], [[-fa, a.x], [-fbb, b.x], [fbb, b.x], [fa, a.x]], [0, 1, 0]);
  }
  // the transom at the stern, outside and in
  const s0 = sec[0];
  quadOf(M.hull, [[s0.x, s0.yb, -s0.bb], [s0.x, s0.yb, s0.bb], [s0.x, s0.yg, s0.gb], [s0.x, s0.yg, -s0.gb]], [[-s0.bb, s0.yb], [s0.bb, s0.yb], [s0.gb, s0.yg], [-s0.gb, s0.yg]], [-1, 0, 0]);
  const xi = s0.x + T;
  quadOf(M.boatWood, [[xi, s0.yb + 0.07, -(s0.bb - T)], [xi, s0.yb + 0.07, s0.bb - T], [xi, s0.yg, s0.gb - T], [xi, s0.yg, -(s0.gb - T)]], [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 0, 0]);
  quadOf(M.timber, [[s0.x, s0.yg, -s0.gb], [s0.x, s0.yg, s0.gb], [xi, s0.yg, s0.gb - T], [xi, s0.yg, -(s0.gb - T)]], [[0, 0], [1, 0], [1, T], [0, T]], [0, 1, 0]);
  // the stem at the bow: a post of timber up the point
  const sn = sec[n];
  M.timber.box(sn.x - 0.07, sn.x + 0.05, sn.yb - 0.02, sn.yg + 0.06, -0.06, 0.06);
  const at = (u) => {                                                         // the hull's section at x = u (between stations)
    const f = Math.min(n - 1e-6, Math.max(0, (u + L / 2) / L * n)), i = Math.floor(f), k = f - i, a = sec[i], b = sec[i + 1];
    const m = (p) => a[p] + (b[p] - a[p]) * k;
    return { gb: m('gb'), bb: m('bb'), yb: m('yb'), yg: m('yg') };
  };
  const seats = [];
  if (!barge) for (const f of [-0.42, 0.12]) {                                // the thwarts
    const x = f * L / 2 + (f < 0 ? 0 : 0.2), s = at(x), y = s.yg - 0.17, hw = s.gb - T - 0.01;
    M.boatWood.box(x - 0.13, x + 0.13, y - 0.04, y, -hw, hw, 'xXyYzZ');
    seats.push([x - 0.13, x + 0.13, y]);
  }
  let hut = null;
  if (barge) {                                                                // the hut at the stern: walls of upright boards, a roof of planks
    const x0 = -L / 2 + 0.55, x1 = x0 + 3.3, s = at((x0 + x1) / 2), hw = Math.min(at(x0).gb, at(x1).gb) - T - 0.04;
    const f = s.yb + 0.07, e = f + 1.75, ridge = e + hw * Math.tan(28 * Math.PI / 180);
    const wall = (P, toward) => quadOf(M.boatWood, P, P.map((p) => [p[1], Math.abs(toward[0]) > 0.5 ? p[2] : p[0]]), toward);      // (the boards upright: their rows along the wall)
    wall([[x0, f, -hw], [x1, f, -hw], [x1, e, -hw], [x0, e, -hw]], [0, 0, -1]);
    wall([[x0, f, hw], [x1, f, hw], [x1, e, hw], [x0, e, hw]], [0, 0, 1]);
    for (const [x, sd] of [[x0, -1], [x1, 1]]) {
      wall([[x, f, -hw], [x, f, hw], [x, e, hw], [x, e, -hw]], [sd, 0, 0]);
      triOf(M.boatWood, [[x, e, -hw], [x, e, hw], [x, ridge, 0]], [[e, -hw], [e, hw], [ridge, 0]], [sd, 0, 0]);
    }
    M.timber.box(x1 - 0.004, x1 + 0.02, f, f + 1.55, -0.42, 0.42, 'X');          // its door, on the end toward the bow
    for (const sd of [-1, 1]) {
      const zo = sd * (hw + 0.22), yo = e - 0.22 * Math.tan(28 * Math.PI / 180);
      quadOf(M.planks, [[x0 - 0.25, yo, zo], [x1 + 0.25, yo, zo], [x1 + 0.25, ridge + 0.04, 0], [x0 - 0.25, ridge + 0.04, 0]], [[zo, x0], [zo, x1], [0, x1], [0, x0]], [0, 1, sd * 0.6]);
      quadOf(M.planks, [[x0 - 0.25, yo - 0.05, zo], [x1 + 0.25, yo - 0.05, zo], [x1 + 0.25, ridge - 0.01, 0], [x0 - 0.25, ridge - 0.01, 0]], [[zo, x0], [zo, x1], [0, x1], [0, x0]], [0, -1, -sd * 0.6]);
      quadOf(M.planks, [[x0 - 0.25, yo - 0.05, zo], [x1 + 0.25, yo - 0.05, zo], [x1 + 0.25, yo, zo], [x0 - 0.25, yo, zo]], [[x0, 0], [x1, 0], [x1, 0.05], [x0, 0.05]], [0, 0, sd]);
      for (const [x, e2] of [[x0 - 0.25, -1], [x1 + 0.25, 1]]) quadOf(M.planks, [[x, yo - 0.05, zo], [x, yo, zo], [x, ridge + 0.04, 0], [x, ridge - 0.01, 0]], [[zo, 0], [zo, 0.05], [0, 0.05], [0, 0]], [e2, 0, 0]);      // (its edge at each end)
    }
    hut = { x0, x1, hw, e, ridge, f };
  }
  // where she meets it: the floor inside, the rail round it, the seats; the hut and its roof
  kit.solid(-L / 2, L / 2, -B / 2 - 0.05, B / 2 + 0.05, (u, v, o) => {
    const s = at(u), av = Math.abs(v);
    if (av > s.gb) return;
    if (hut && u > hut.x0 - 0.25 && u < hut.x1 + 0.25 && av < hut.hw + 0.22) { o.push([SD, hut.ridge - (hut.ridge - hut.e) * av / (hut.hw + 0.22), 'wood']); return; }
    if (av > s.gb - 0.11) { o.push([SD, s.yg, 'wood']); return; }
    for (const [a, b, y] of seats) if (u > a && u < b) { o.push([SD, y, 'wood']); return; }
    o.push([SD, s.yb + 0.07, 'wood']);
  });
  return { L, B, floor: at(0).yb + 0.07, rim: at(0).yg, at, hut };
}
