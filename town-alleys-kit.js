// town-alleys-kit.js
// The hill quarter's pieces: the half-timbered town stepping up a slope (the user, 10 Dec 2026, choosing the next set
// of pieces: "ซอกตรอกขั้นบันได": retaining walls, stairs, arches over the alleys, houses stepping down the slope, many
// ways through; her town as she asked for it on 9 Dec: "ใหญ่มาก ซอก ตรอก เดิน สำรวจได้หลากหลาย"). Built as the town's
// houses are (docs/world-rules.md, *Houses and the town*: Central Europe about 1450–1700, a stone ground floor, timber
// frames above, the door on the street, windows over the openings below; calm, structural detail), on the town wall's
// kit (town-wall-kit.js: makers by material, frames, solids) and the castle's (castle-kit.js: faces with openings,
// timber storeys, gabled roofs). A house built into the slope has its front on the lane below and its back on the lane
// above: its stone walls (fire walls at its ends) run up to the upper lane, a door opens onto each lane.
//
//   const kit = createWallKit(), castle = createCastleKit(kit), alleys = createAlleyKit(kit, castle);
//   kit.at({ x, y, z, yaw }, () => alleys.house({ ... }))      each piece in its own frame:
//   alleys.house({ L, D, ground, back, storeys, pitch, gableFront, plaster, roof, shutters, door, backDoor, ends, chimney })
//                     a house x 0..L (along its lane), z 0..D (z 0 its front, facing -z), on y 0; ground: its stone
//                     storey's height in front; back: the ground's height behind it (the lane above: its back's stone
//                     up to there, a back door there; 0: a house on level ground); storeys: the timber storeys' heights;
//                     gableFront: its gable to the lane (ridge along z) or its eaves (ridge along x); ends: [x 0, x L]
//                     whether that end shows (an alley, a row's end) or stands against a neighbour
//   alleys.stairs({ run, rise, w, landing, left, right })      stone steps rising along +x over run to rise, z 0..w; a
//                     landing (m) half way; left / right (the z 0 / z w side): 'parapet' (open, a low wall on it),
//                     'side' (open, its face of stone) or null (against a wall)
//   alleys.retaining({ L, h, parapet })   a run's retaining wall (kit.run: z along it, its face at x 0 toward -x): its
//                     battered face from y 0 to h, a coping; parapet: a low wall on the ground above it
//   alleys.bridgeRoom({ w, d, y0, storeys, pitch, plaster, roof, spring })   a room over an alley: x 0..w between the
//                     houses either side, z 0..d (z 0 facing -z), its floor at y0 on a round arch springing at `spring`
//   STEP: a step's rise and going (m)
// Everything is what she meets too (kit.solid): she climbs any wall and roof, walks the steps.

import * as THREE from 'three';

export const STEP = { rise: 0.18, going: 0.34 };

export function createAlleyKit(kit, castle) {
  const M = kit.M, { solid } = kit, SD = kit.SOLID_DEEP, DEEP = kit.DEEP;
  const { face, surround, beam, timberStorey, gableRoof, poly, side } = castle;
  const TAN = (deg) => Math.tan(deg * Math.PI / 180);

  const alleys = {
    // ---- a house built into the slope, or on level ground
    house({ L, D, ground = 3.2, back = 0, storeys = [2.8, 2.8], pitch = 52, gableFront = false, plaster = 'plaster', roof = 'tileRed',
      shutters = null, door = null, backDoor = null, ends = [true, true], chimney = null, window = true }) {
      const e = ground + storeys.reduce((a, b) => a + b, 0), fire = Math.max(ground, back);
      const levels = [];                                                       // (each timber storey: its foot and height)
      { let y = ground; for (const h of storeys) { levels.push([y, h]); y += h; } }
      // the front: a stone storey (its door, a window beside it), timber storeys over it
      side([0, 0], [L, 0], [0, -1], (len, zOf) => {
        const dz = door === null ? null : zOf([door, 0]), holes = [];
        if (dz !== null) holes.push({ z: dz, w: 1.15, y0: 0, spring: 1.75, kind: 'round', glass: false, depth: 0.32, sill: false, door: true });
        if (window && len >= 5.5) {
          const wz = dz === null ? len / 2 : dz < len / 2 ? Math.min(len - 1.6, dz + 2.4) : Math.max(1.6, dz - 2.4);
          holes.push({ z: wz, w: 1.0, y0: 0.95, spring: 2.25, kind: 'flat', depth: 0.3 });
        }
        face({ L: len, y0: DEEP, y1: ground, out: 'stone', holes });
        for (const h of holes) {
          surround(h, h.door ? 0.34 : 0.17, h.door ? 0.09 : 0.06);
          if (h.door) poly('wood', [[0.3, 0, h.z - h.w / 2], [0.3, 0, h.z + h.w / 2], [0.3, h.spring + h.w / 2, h.z + h.w / 2], [0.3, h.spring + h.w / 2, h.z - h.w / 2]], [-1, 0, 0]);
        }
        M.dressing.box(-0.1, 0, ground - 0.25, ground, 0, len, 'xyY');        // the sill course where the timber begins
        for (const [y0, h] of levels) timberStorey({ L: len, y0, h, plaster, shutters });
      });
      // the back: on the lane above, the storeys from there up (a door onto it); on level ground, as the front
      side([0, D], [L, D], [0, 1], (len, zOf) => {
        if (back <= 0) {
          face({ L: len, y0: DEEP, y1: ground, out: 'stone', holes: len >= 5.5 && window ? [{ z: len / 2, w: 0.9, y0: 1.0, spring: 2.2, kind: 'flat', depth: 0.3 }] : [] });
          M.dressing.box(-0.1, 0, ground - 0.25, ground, 0, len, 'xyY');
        }
        for (const [y0, h] of levels) {
          if (y0 + h <= back + 0.01) continue;                                 // (under the lane behind it: in the ground)
          const at = Math.max(y0, back), dz = backDoor !== null && Math.abs(at - back) < 0.01 ? zOf([backDoor, D]) : null;
          timberStorey({ L: len, y0: at, h: y0 + h - at, plaster, shutters, door: dz });
        }
      });
      // its ends: fire walls of stone up to the higher of its stone storey and the lane behind; timber over them where
      // an end shows (an alley, a row's end); against a neighbour, nothing (the gable over the eaves still shows: the roof)
      [[[0, 0], [0, D], [-1, 0], ends[0]], [[L, 0], [L, D], [1, 0], ends[1]]].forEach(([A, B, n, shows]) => {
        if (!shows) return;
        side(A, B, n, (len) => {
          face({ L: len, y0: DEEP, y1: fire, out: 'stone' });
          M.dressing.box(-0.1, 0, fire - 0.25, fire, 0, len, 'xyYzZ');
          for (const [y0, h] of levels) if (y0 + h > fire + 0.01) timberStorey({ L: len, y0: Math.max(y0, fire), h: y0 + h - Math.max(y0, fire), plaster, shutters, windows: len > 7 });
        });
      });
      // the roof: its ridge along the lane, or its gable to the lane
      const t = TAN(pitch);
      let ridge;
      if (gableFront) kit.at({ x: L, yaw: -Math.PI / 2 }, () => { ridge = gableRoof({ L: D, D: L, e, pitch, over: 0.35, gable: 0.32, ends: [true, true], endKind: plaster, roofMat: roof }).ridge; });
      else ridge = gableRoof({ L, D, e, pitch, over: 0.45, gable: [ends[0] ? 0.3 : 0, ends[1] ? 0.3 : 0], ends: [true, true], endKind: plaster, roofMat: roof }).ridge;      // (no overhang over a neighbour: two such roofs would lie in one plane there and flicker)
      if (chimney !== null) {
        const [cx, cz] = gableFront ? [L / 2 + 0.9, chimney] : [chimney, D / 2 + 0.9], top = ridge + 1.2;
        M.stone.box(cx - 0.45, cx + 0.45, e, top, cz - 0.35, cz + 0.35, 'xXzZ');
        M.dressing.box(cx - 0.56, cx + 0.56, top, top + 0.18, cz - 0.46, cz + 0.46);
      }
      solid(0, L, 0, D, (u, v, o) => {
        let top = gableFront ? e + (L / 2 - Math.abs(u - L / 2)) * t : e + (D / 2 - Math.abs(v - D / 2)) * t;
        if (chimney !== null) { const [cx, cz] = gableFront ? [L / 2 + 0.9, chimney] : [chimney, D / 2 + 0.9]; if (Math.abs(u - cx) < 0.45 && Math.abs(v - cz) < 0.35) top = ridge + 1.38; }
        o.push([SD, top, 'roof']);
      });
      return { eave: e, ridge };
    },

    // ---- a flight of stone steps (a landing half way), its open sides walled or faced
    stairs({ run, rise, w, landing = 0, left = null, right = null }) {
      const flights = landing > 0 ? 2 : 1, fr = rise / flights, n = Math.max(1, Math.round(fr / STEP.rise)), r = fr / n;
      const go = (run - landing) / flights / n;
      const steps = [];                                                         // [u0, u1, y]: each tread
      let u = 0, y = 0;
      for (let f = 0; f < flights; f++) {
        for (let i = 0; i < n; i++) { y += r; steps.push([u, u + go, y]); u += go; }
        if (f < flights - 1) { steps[steps.length - 1][1] += landing; u += landing; }
      }
      steps[steps.length - 1][1] = Math.max(steps[steps.length - 1][1], run);
      let prev = 0;
      for (const [u0, u1, yy] of steps) {
        poly('dressing', [[u0, yy, 0], [u1, yy, 0], [u1, yy, w], [u0, yy, w]], [0, 1, 0]);                     // the tread
        poly('stone', [[u0, prev, 0], [u0, prev, w], [u0, yy, w], [u0, yy, 0]], [-1, 0, 0]);                  // the riser
        for (const [zz, sd, kind] of [[0, -1, left], [w, 1, right]]) {                                        // an open side
          if (!kind) continue;
          poly('stone', [[u0, DEEP, zz], [u1, DEEP, zz], [u1, yy, zz], [u0, yy, zz]], [0, 0, sd]);
        }
        prev = yy;
      }
      // a parapet on an open side: a low wall riding the flight, its coping
      const ph = 1.0, pw = 0.45;
      for (const [z0, z1, sd, kind] of [[-pw, 0, -1, left], [w, w + pw, 1, right]]) {
        if (kind !== 'parapet') continue;
        let py = 0;
        for (const [u0, u1, yy] of steps) {
          M.stone.box(u0, u1, py === 0 ? DEEP : py, yy + ph, z0, z1, sd < 0 ? 'zZ' : 'zZ');
          M.dressing.box(u0, u1 + 0.001, yy + ph, yy + ph + 0.12, z0 - 0.04, z1 + 0.04, 'xyYzZ');
          M.stone.box(u0 - 0.001, u0, Math.min(py, yy) + ph, yy + ph, z0, z1, 'x');
          py = yy;
        }
        M.stone.box(-0.01, 0, DEEP, ph, z0, z1, 'x');
      }
      const yAt = (q) => { if (q < 0) return 0; for (const [, u1, yy] of steps) if (q < u1) return yy; return rise; };
      solid(-0.05, run, -pw - 0.05, w + pw + 0.05, (q, v, o) => {
        if (q < 0) return;
        if (v < 0) { if (left === 'parapet') o.push([SD, yAt(q) + ph + 0.12, 'stone']); return; }
        if (v > w) { if (right === 'parapet') o.push([SD, yAt(q) + ph + 0.12, 'stone']); return; }
        o.push([SD, yAt(q), 'stone']);
      });
      return { steps: steps.length };
    },

    // ---- a retaining wall's face (in a run's frame), battered a little, a coping along its top; a parapet on it
    retaining({ L, h, parapet = false, batter = 0.25 }) {
      const sl = Math.hypot(batter, h);
      M.stone.rect([-batter, 0, 0], [0, 0, 1], [batter / sl, h / sl, 0], L, sl, 0, 0);
      M.stone.box(-batter, 0, DEEP, 0, 0, L, 'x');
      if (parapet) {
        const ph = 1.0, pw = 0.5;
        M.stone.box(-0.02, pw, h, h + ph, 0, L, 'xXzZ');
        M.dressing.box(-0.07, pw + 0.05, h + ph, h + ph + 0.12, -0.02, L + 0.02);
        solid(-0.1, pw + 0.1, 0, L, (u, v, o) => { if (u > 0 && u < pw) o.push([SD, h + ph + 0.12, 'stone']); });
      } else M.dressing.box(-0.12, 0.35, h - 0.04, h + 0.1, 0, L, 'xYzZ');
    },

    // ---- a room over an alley, on a round arch between the houses either side
    bridgeRoom({ w, d, y0, storeys = [2.8], pitch = 52, plaster = 'plaster', roof = 'tileRed', spring = 0, shutters = null }) {
      const e = y0 + storeys.reduce((a, b) => a + b, 0), sp = spring || y0 - w / 2 - 0.8;
      // its two faces: stone from the arch up to the room's floor (the spandrels), voussoirs round the arch, timber over
      const R0 = w / 2, spandrel = new THREE.Shape([[0, sp], [0, y0], [w, y0], [w, sp]].map(([a, b]) => new THREE.Vector2(a, b)));
      for (let i = 1; i < 16; i++) { const t = Math.PI * i / 16; spandrel.lineTo(R0 + Math.cos(t) * R0, sp + Math.sin(t) * R0); }
      const ring = new THREE.Shape();
      ring.absarc(R0, sp, R0 + 0.42, 0, Math.PI, false); ring.lineTo(0, sp); ring.absarc(R0, sp, R0, Math.PI, 0, true); ring.lineTo(w + 0.42, sp);
      const spanG = new THREE.ShapeGeometry(spandrel), ringG = new THREE.ExtrudeGeometry(ring, { depth: 0.1, bevelEnabled: false, curveSegments: 16 });
      for (const [zz, n] of [[0.06, -1], [d - 0.06, 1]]) {                      // (6 cm back from the houses' fronts: not in one plane with their corner posts)
        side([0, zz], [w, zz], [0, n], (len) => {
          const m = new THREE.Matrix4().makeRotationY(-Math.PI / 2);          // (the shapes are the same from either end)
          M.stone.take(spanG.clone(), m);                                     // (copies: the maker moves what it is handed)
          M.dressing.take(ringG.clone(), m);
          M.dressing.box(-0.1, 0, y0 - 0.25, y0, 0, len, 'xyY');
          let y = y0;
          for (const hh of storeys) { timberStorey({ L: len, y0: y, h: hh, plaster, shutters }); y += hh; }
        });
      }
      // the vault under it
      for (let i = 0; i < 12; i++) {
        const ta = Math.PI * i / 12, tb = Math.PI * (i + 1) / 12;
        const xa = w / 2 + Math.cos(ta) * w / 2, ya = sp + Math.sin(ta) * w / 2, xb = w / 2 + Math.cos(tb) * w / 2, yb = sp + Math.sin(tb) * w / 2;
        poly('stone', [[xa, ya, 0], [xb, yb, 0], [xb, yb, d], [xa, ya, d]], [w / 2 - (xa + xb) / 2, sp - (ya + yb) / 2, 0]);
      }
      const { ridge } = gableRoof({ L: w, D: d, e, pitch, over: 0.4, gable: 0, ends: [false, false], endKind: plaster, roofMat: roof });
      const t = TAN(pitch);
      solid(0, w, 0, d, (u, v, o) => {
        const a = Math.abs(u - w / 2), under = a < w / 2 ? sp + Math.sqrt(w * w / 4 - a * a) : sp;
        o.push([under, e + (d / 2 - Math.abs(v - d / 2)) * t, 'roof']);
      });
      return { ridge };
    },
  };
  return alleys;
}
