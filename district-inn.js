// district-inn.js
// The inn of the guild's quarter, the second of the districts' own buildings (the user, 10 Dec 2026: of the inn, the
// smithy and a noble's house she chose "โรงเตี๊ยม" next, on the same square as the guild, "จัตุรัสเดียวกับกิลด์", walked
// into as the guild is). Built as the town's houses are (docs/world-rules.md, *Houses and the town*: Central Europe about
// 1450-1700, a stone ground floor, timber frames above, every detail one a mason or a carpenter made for a reason; calm,
// no frills), on the town wall's kit (town-wall-kit.js), the castle's (castle-kit.js) and the guild's pieces
// (district-kit.js: storeys, jetties, lanterns, flames, barrels).
//
// THE INN after the coaching inns of the time: a Gasthof on the market, its long front to the square, a carriage way
// through its ground floor into a yard behind; the stable and the guests' rooms round the yard, the rooms reached by an
// open timber gallery (the old inns of Regensburg and Nuremberg's courtyards, the galleried inns of England). Outside: a
// stone ground floor 4 m high (the taproom's door and its cross windows, the carriage way's round arch with guard stones
// at its feet, quoins, a plinth), two storeys of timber jettied over the square (shutters), a wall dormer over the door
// rising through the eaves to its own gable, a tiled roof of 55 degrees, the hearth's chimney; its sign a gilded tankard
// hung from an iron bracket; lanterns by the door, benches. Inside, the taproom: floorboards, a ceiling of joists on a
// great beam and two oak posts, panelling, the hearth with a cauldron on its crane, the bar with its casks on a cradle
// behind it (their taps), shelves of tankards, round tables and stools, lanterns hung from the beam. Behind it, the
// yard (paved): the guests' wing along its south side (the kitchen below, the rooms above along the gallery; one room
// open: a bed, a chest, a candle), the stair up to the gallery, the stable across the back (a tack room, three stalls
// with mangers and hay racks, the hayloft over them behind a wall dormer with its hoist), the yard wall, a trough with
// its pump, a cart.
//
//   const kit = createWallKit(), castle = createCastleKit(kit), district = createDistrictKit(kit, castle);
//   const inns = createInnKit(kit, castle, district);
//   kit.at({ x, y, z, yaw }, () => inn = inns.inn({ plaster, roof, shutters, stableRoof, seed }))
//   inn: its own frame: x 0..W along its front (W 18), z 0..INN.lot into its lot (26), its front at z 0 facing -z, on
//     y 0 (the square). Returns { W, lot, floor, ridge, lamps: [[x, y, z, strength]], spots: { name: [x, y, z] },
//     paved: [[x0, x1, z0, z1]] (its carriage way and its yard, for the world's footsteps) } in that frame
//   dormerRoof({ L, D, e, pitch, over, gable, ends, endKind, roofMat, cheek, dormers }): castle.gableRoof's roof with
//     wall dormers in its front slope (its frame and its sizes as gableRoof's; each dormer { x0, x1, h, pitch, over,
//     front }: its face on the wall's line rising h over the eaves, its own gable to the front, its roof running back
//     into the slope in two valleys; the slope, its eaves and soffit cut where it stands)
// Everything is what she meets too (kit.solid, kit.collider): in at the door to the bar and the hearth, through the
// carriage way into the yard, up the stair onto the gallery and into the open room, into the stalls; the walls and the
// roofs climbed to their tops.

import * as THREE from 'three';

const TAN = (deg) => Math.tan(deg * Math.PI / 180);
const V2 = ([a, b]) => new THREE.Vector2(a, b);
const ROT_OUT = new THREE.Matrix4().makeRotationY(-Math.PI / 2);   // a shape's (z, y) onto a face at x = 0, facing -x
const rng = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

// the inn's sizes (its own frame, m)
export const INN = {
  W: 18, D: 11, t: 0.6,                        // the front range: along the square, its depth; its stone walls
  ground: 4.0, storeys: [2.8, 2.6],            // the stone storey (the floor over it at 4 m); the timber storeys
  jetty: 0.4, pitch: 55,                       // the timber storeys out over the stone one, on the front (one jetty:
                                               // two stacked make a face she cannot climb); the roof
  floor: 0.18,                                 // the taproom's floor (a step up from the square)
  hall: 13.2,                                  // the taproom: x t..13.2 (its wall to the carriage way 13.2..13.6)
  door: { x: 6.6, w: 1.7, spring: 2.1 },       // the taproom's door to the square (two leaves)
  back: { x: 5.1, w: 1.2, spring: 1.9 },       // ... and to the yard (under the gallery, clear of the wing's wall)
  way: { x0: 13.6, x1: 17.4, w: 3.2, spring: 2.0 },        // the carriage way through; its arches
  dormer: { x0: 3.9, x1: 9.3, h: 2.6, pitch: 55 },          // the wall dormer over the door
  lot: 26,
  wing: { x1: 4.4, gallery: 5.8, e: 6.6, pitch: 40, rooms: [11, 14, 20], doors: [12.3, 15.3], windows: [13.35, 16.6, 19.35] },   // (the second room the open one)
  stair: { x0: 5.8, x1: 12.2, z0: 11, z1: 12.4, n: 22 },   // up to the gallery along the front range's back
  stable: { x0: 6, x1: 18, z0: 20, z1: 26, e: 4.4, loft: 2.9, pitch: 50, stalls: [10.5, 13.5, 16.5] },
  yardWall: 17.6,
};

export function createInnKit(kit, castle, district) {
  const M = kit.M, { solid, collider } = kit, SD = kit.SOLID_DEEP, DEEP = kit.DEEP;
  const { face, surround, beam, gableRoof, poly, side, archOutline, archTop, timberStorey } = castle;
  const { stick, put, at, shapeFace, storey, jetty, lantern, flame, barrel } = district;

  // ---- the inside of a run's wall from z0 to z1 (its face at x = t, facing +x), with those of its openings wholly in it
  function innerFace({ z0, z1, y0, y1, t, mk, holes = [] }) {
    const shape = new THREE.Shape([[z0, y0], [z1, y0], [z1, y1], [z0, y1]].map(V2));
    for (const h of holes) {
      if (h.z - h.w / 2 < z0 + 0.01 || h.z + h.w / 2 > z1 - 0.01) continue;
      shape.holes.push(new THREE.Path(archOutline(h.w, h.y0, h.spring, h.kind || 'flat').map(([a, b]) => V2([a + h.z, b]))));
    }
    M[mk].take(new THREE.ShapeGeometry(shape), ROT_OUT.clone().setPosition(t, 0, 0), true);
  }
  // ---- an opening's sides from d0 to d1 into its wall (a run's frame), facing into it
  function reveal(h, d0, d1, mk) {
    const o = archOutline(h.w, h.y0, h.spring, h.kind || 'flat').map(([a, b]) => [a + h.z, b]);
    for (let k = 0; k < o.length; k++) {
      const [za, ya] = o[k], [zb, yb] = o[(k + 1) % o.length];
      const A0 = [d0, ya, za], B0 = [d0, yb, zb], A1 = [d1, ya, za], B1 = [d1, yb, zb];
      const uv = Math.abs(yb - ya) > Math.abs(zb - za) ? (p) => [p[0], p[1]] : (p) => [p[0], p[2]];
      M[mk].tri(A0, B0, A1, uv(A0), uv(B0), uv(A1)); M[mk].tri(B0, B1, A1, uv(B0), uv(B1), uv(A1));
    }
  }
  const pane = (h) => new THREE.ShapeGeometry(new THREE.Shape(archOutline(h.w, h.y0, h.spring, h.kind || 'flat').map(([a, b]) => V2([a + h.z, b]))));
  // ---- a door shut in its opening (a run's frame): boards d into the wall, two iron straps, a ring
  function shutDoor(h, d = 0.12, mk = 'wood') {
    M[mk].take(pane(h), ROT_OUT.clone().setPosition(d, 0, 0));
    for (const y of [h.y0 + 0.4, h.spring - 0.35]) M.iron.box(d - 0.03, d, y, y + 0.06, h.z - h.w / 2 + 0.04, h.z + h.w / 2 - 0.2, 'xyY');
    put('iron', new THREE.TorusGeometry(0.06, 0.012, 5, 12).rotateY(Math.PI / 2), at(d - 0.02, h.y0 + 1.05, h.z + h.w / 2 - 0.18));
  }
  // ---- a door's leaf standing open: w wide from its hinge (hx, hz) along `into` ([x, z]), 8 cm thick toward the right
  // of `into` seen from above (-iz, ix); its head flat at `flat` or under a round arch springing at `spring`
  // (arch: the radius of the arch over it, from its hinge: a leaf of a pair reaches the crown at its free edge)
  function openLeaf({ hinge: [hx, hz], into: [ix, iz], w, y0, spring = 0, arch = w / 2, flat = null, mk = 'hallWood' }) {
    const R = arch, top = (s) => (flat !== null ? flat : spring + Math.sqrt(Math.max(0, R * R - (R - s) * (R - s))));
    const sh = new THREE.Shape([V2([0, y0 + 0.01]), V2([w - 0.02, y0 + 0.01])]);
    for (let i = 12; i >= 0; i--) { const s = (w - 0.02) * i / 12; sh.lineTo(s, top(s) - 0.03); }
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(ix, 0, iz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-iz, 0, ix)).setPosition(hx, 0, hz);
    put(mk, new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false, curveSegments: 1 }), m);
    const P = (s, y, d) => [hx + ix * s - iz * d, y, hz + iz * s + ix * d];
    for (const y of [y0 + 0.45, y0 + 1.55]) for (const d of [-0.008, 0.088]) stick('iron', P(0.05, y, d), P(w * 0.78, y, d), 0.014, 0.07);
  }

  // ---- a gabled roof with wall dormers in its front slope (the header)
  function dormerRoof({ L, D, e, pitch, over = 0.45, gable = 0.3, ends = [true, true], endKind = 'plaster', roofMat = 'tileRed', cheek = 'plaster', dormers = [], backCut = null }) {
    const [g0, g1] = Array.isArray(gable) ? gable : [gable, gable];
    const t = TAN(pitch), H = (D / 2) * t, ridge = e + H, x0 = -g0, x1 = L + g1, ye = e - over * t, th = 0.18;
    const nrm = (sd) => { const a = D / 2 + over, b = H + over * t, l = Math.hypot(a, b); return [0, a / l, sd * b / l]; };
    const eaves = (a, b, sd) => {                                              // the slope's board along its eaves, its soffit back to the wall
      const zE = sd < 0 ? -over : D + over, zW = sd < 0 ? 0 : D;
      poly('wood', [[a, ye - th, zE], [b, ye - th, zE], [b, ye, zE], [a, ye, zE]], [0, 0, sd]);
      poly('wood', [[a, ye - th, zE], [b, ye - th, zE], [b, e - th, zW], [a, e - th, zW]], [0, -1, 0]);
    };
    // the back slope: whole, or (backCut [c0, c1]) with no eaves out over a lower roof that runs in under its wall line
    const [c0, c1] = backCut ? [Math.max(x0, backCut[0]), Math.min(x1, backCut[1])] : [x1, x1];
    for (const [a, b, cut] of [[x0, c0, false], [c0, c1, true], [c1, x1, false]]) {
      if (b - a < 1e-4) continue;
      const zE = cut ? D : D + over, yE = cut ? e : ye;
      poly(roofMat, [[a, yE, zE], [b, yE, zE], [b, ridge, D / 2], [a, ridge, D / 2]], nrm(1));
      if (!cut) eaves(a, b, 1);
    }
    if (c1 - c0 > 1e-4) for (const [c, sx] of [[c0, -1], [c1, 1]]) if (c > x0 + 1e-4 && c < x1 - 1e-4) poly('wood', [[c, ye - th, D + over], [c, e - th, D], [c, e, D], [c, ye, D + over]], [sx, 0, 0]);
    const ds = dormers.map((d) => {
      const w = d.x1 - d.x0, td = TAN(d.pitch), ed = e + d.h, rd = ed + w / 2 * td;
      return { ...d, w, xc: (d.x0 + d.x1) / 2, td, ed, rd, zA: d.h / t, zC: (rd - e) / t, over: d.over ?? 0.3, front: d.front ?? 0.35 };
    }).sort((a, b) => a.x0 - b.x0);
    let xa = x0;
    const n = nrm(-1);
    for (const d of ds) {
      if (d.x0 > xa) { poly(roofMat, [[xa, ye, -over], [d.x0, ye, -over], [d.x0, ridge, D / 2], [xa, ridge, D / 2]], n); eaves(xa, d.x0, -1); }
      // the slope over the dormer, from its two valleys up to the ridge
      const yA = e + d.zA * t, yC = e + d.zC * t;
      poly(roofMat, [[d.x0, yA, d.zA], [d.xc, yC, d.zC], [d.xc, ridge, D / 2], [d.x0, ridge, D / 2]], n);
      poly(roofMat, [[d.xc, yC, d.zC], [d.x1, yA, d.zA], [d.x1, ridge, D / 2], [d.xc, ridge, D / 2]], n);
      // the eaves' ends either side of it
      poly('wood', [[d.x0, ye - th, -over], [d.x0, e - th, 0], [d.x0, e, 0], [d.x0, ye, -over]], [1, 0, 0]);
      poly('wood', [[d.x1, ye - th, -over], [d.x1, e - th, 0], [d.x1, e, 0], [d.x1, ye, -over]], [-1, 0, 0]);
      // its cheeks (from the slope up to its eaves), its two slopes (from its front back into the valleys), the boards
      // along their eaves and under them, its front verges and the boards under them, its ridge's cap
      const yE = d.ed - d.over * d.td, zF = -d.front;
      for (const [xw, xo, s] of [[d.x0, d.x0 - d.over, -1], [d.x1, d.x1 + d.over, 1]]) {
        poly(cheek, [[xw, e, 0], [xw, d.ed, 0], [xw, d.ed, d.zA]], [s, 0, 0]);
        M.timber.box(Math.min(xw, xw + s * 0.05), Math.max(xw, xw + s * 0.05), d.ed - 0.22, d.ed - 0.02, 0, Math.max(0.05, d.zA - 0.18), s < 0 ? 'xyzZ' : 'XyzZ');
        const zEb = (yE - e) / t;
        poly(roofMat, [[xo, yE, zF], [d.xc, d.rd, zF], [d.xc, d.rd, d.zC], [xo, yE, zEb]], [s * d.td, 1, 0]);
        poly('wood', [[xo, yE - th, zF], [xo, yE - th, zEb - th / t], [xo, yE, zEb], [xo, yE, zF]], [s, 0, 0]);
        poly('wood', [[xo, yE - th, zF], [xw, d.ed - th, zF], [xw, d.ed - th, (d.h - th) / t], [xo, yE - th, zEb - th / t]], [0, -1, 0]);
        poly('wood', [[xo, yE - th, zF], [d.xc, d.rd - th, zF], [d.xc, d.rd, zF], [xo, yE, zF]], [0, 0, -1]);
        poly('wood', [[xo, yE - th, zF], [d.xc, d.rd - th, zF], [d.xc, d.rd - th, 0], [xo, yE - th, 0]], [0, -1, 0]);
      }
      M.dressing.box(d.xc - 0.15, d.xc + 0.15, d.rd - 0.06, d.rd + 0.15, zF - 0.03, d.zC);
      xa = d.x1;
    }
    if (x1 > xa) { poly(roofMat, [[xa, ye, -over], [x1, ye, -over], [x1, ridge, D / 2], [xa, ridge, D / 2]], n); eaves(xa, x1, -1); }
    M.dressing.box(x0 - 0.03, x1 + 0.03, ridge - 0.06, ridge + 0.16, D / 2 - 0.16, D / 2 + 0.16);   // the ridge's cap
    for (const [x, sx, g] of [[x0, -1, g0], [x1, 1, g1]]) if (g > 0) for (const sd of [-1, 1]) {
      const cut = sd > 0 && x >= c0 - 1e-4 && x <= c1 + 1e-4, zE = sd < 0 ? -over : cut ? D : D + over, yE = cut ? e : ye;
      poly('wood', [[x, yE - th, zE], [x, ridge - th, D / 2], [x, ridge, D / 2], [x, yE, zE]], [sx, 0, 0]);
    }
    for (const [x, sx, on] of [[0, -1, ends[0]], [L, 1, ends[1]]]) {           // the gables
      if (!on) continue;
      poly(endKind, [[x, e, 0], [x, e, D], [x, ridge, D / 2]], [sx, 0, 0]);
      if (endKind.startsWith('plaster')) side([x, 0], [x, D], [sx, 0], (Lr) => {
        const yc = e + H * 0.5;
        beam(0.15, e + 0.12, Lr - 0.15, e + 0.12, 0.24);
        beam(Lr / 4, yc, Lr * 3 / 4, yc, 0.2);
        beam(Lr / 2, e + 0.24, Lr / 2, ridge - 0.4, 0.2);
        beam(0.25, e + 0.25, Lr / 2 - 0.15, ridge - 0.35, 0.2); beam(Lr - 0.25, e + 0.25, Lr / 2 + 0.15, ridge - 0.35, 0.2);
      });
    }
    // where the roof is, over (u, v) of its frame: the slopes, a dormer's roof where it stands higher
    const top = (u, v) => {
      let y = e + (D / 2 - Math.abs(v - D / 2)) * t;
      for (const d of ds) if (u > d.x0 - d.over && u < d.x1 + d.over && v < d.zC) y = Math.max(y, d.ed + (d.w / 2 - Math.abs(u - d.xc)) * d.td);
      return y;
    };
    return { ridge, ye, top, dormers: ds };
  }

  // ---- a cask lying along z (its taps toward -z), its middle at (x, y, z): staves bulging, three hoops, its heads
  const CASK = (() => {
    const pts = [];
    for (let i = 0; i <= 8; i++) { const s = i / 8; pts.push(new THREE.Vector2(0.34 + 0.07 * Math.sin(Math.PI * s), (s - 0.5) * 0.96)); }
    return new THREE.LatheGeometry(pts, 16).rotateX(Math.PI / 2);
  })();
  function cask(x, y, z) {
    put('hallWood', CASK.clone(), at(x, y, z));
    for (const dz of [-0.48, 0.48]) put('hallTimber', new THREE.CircleGeometry(0.335, 16).rotateY(dz < 0 ? Math.PI : 0), at(x, y, z + dz));
    for (const [dz, r] of [[-0.36, 0.385], [0, 0.415], [0.36, 0.385]]) put('iron', new THREE.CylinderGeometry(r, r, 0.045, 16, 1, true).rotateX(Math.PI / 2), at(x, y, z + dz));
    M.steel.box(x - 0.025, x + 0.025, y - 0.2, y - 0.15, z - 0.6, z - 0.48);                        // the tap
    M.steel.box(x - 0.02, x + 0.02, y - 0.24, y - 0.14, z - 0.62, z - 0.58);
    M.steel.box(x - 0.012, x + 0.012, y - 0.15, y - 0.04, z - 0.57, z - 0.55);                     // its key
  }
  // ---- a round table (its foot on y) and its stools about it; a few tankards on it, a candle on some
  function roundTable(x, z, y, r, n = 3, candle = false) {
    put('hallWood', new THREE.CylinderGeometry(0.6, 0.6, 0.06, 20), at(x, y + 0.75, z));
    put('hallTimber', new THREE.CylinderGeometry(0.07, 0.09, 0.66, 8), at(x, y + 0.39, z));
    for (const a of [0, Math.PI / 2]) put('hallTimber', new THREE.BoxGeometry(0.9, 0.07, 0.1).rotateY(a), at(x, y + 0.035, z));
    solid(x - 0.6, x + 0.6, z - 0.6, z + 0.6, (u, v, o) => { if (Math.hypot(u - x, v - z) < 0.6) o.push([SD, y + 0.78, 'wood']); });
    const a0 = r() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = a0 + i * Math.PI * 2 / n + (r() - 0.5) * 0.4, sx = x + Math.cos(a) * 0.86, sz = z + Math.sin(a) * 0.86;
      put('hallWood', new THREE.CylinderGeometry(0.17, 0.17, 0.05, 12), at(sx, y + 0.45, sz));
      for (let k = 0; k < 3; k++) {
        const b = a + k * Math.PI * 2 / 3;
        stick('hallTimber', [sx + Math.cos(b) * 0.1, y + 0.43, sz + Math.sin(b) * 0.1], [sx + Math.cos(b) * 0.17, y, sz + Math.sin(b) * 0.17], 0.035);
      }
      collider(sx, sz, 0.2, y, y + 0.48);
    }
    for (let i = 0; i < 2 + Math.floor(r() * 2); i++) {
      const a = r() * Math.PI * 2, d = 0.15 + r() * 0.3;
      tankard(x + Math.cos(a) * d, y + 0.78, z + Math.sin(a) * d, r() * Math.PI * 2);
    }
    if (candle) { put('parchment', new THREE.CylinderGeometry(0.03, 0.032, 0.16, 8), at(x, y + 0.875, z)); put('iron', new THREE.CylinderGeometry(0.07, 0.07, 0.02, 10), at(x, y + 0.79, z)); flame(x, y + 0.94, z, 0.07); }
  }
  // ---- a tankard of pewter standing on y, its handle toward angle a
  function tankard(x, y, z, a = 0) {
    put('steel', new THREE.CylinderGeometry(0.05, 0.056, 0.15, 10), at(x, y + 0.075, z));
    put('steel', new THREE.TorusGeometry(0.04, 0.011, 4, 8, Math.PI).rotateZ(-Math.PI / 2).rotateY(-a), at(x + Math.cos(a) * 0.055, y + 0.08, z + Math.sin(a) * 0.055));
  }
  // ---- a cart's wheel in the plane x = x (its axle along x): a rim, a hub, eight spokes
  function wheel(x, y, z, R) {
    put('wood', new THREE.TorusGeometry(R - 0.04, 0.045, 6, 28).rotateY(Math.PI / 2), at(x, y, z));
    put('iron', new THREE.TorusGeometry(R - 0.005, 0.018, 4, 28).rotateY(Math.PI / 2), at(x, y, z));
    put('wood', new THREE.CylinderGeometry(0.1, 0.1, 0.2, 10).rotateZ(Math.PI / 2), at(x, y, z));
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; stick('wood', [x, y + Math.sin(a) * 0.1, z + Math.cos(a) * 0.1], [x, y + Math.sin(a) * (R - 0.07), z + Math.cos(a) * (R - 0.07)], 0.045, 0.035); }
  }

  // ======== THE INN (its own frame: see the header)
  function inn({ plaster = 'plasterButter', roof = 'tileRed', shutters = 'shutterGreen', stableRoof = 'tileBrown', seed = 7 } = {}) {
    const I = INN, { W, D, t } = I, G = I.ground, F0 = I.floor, j = I.jetty;
    const s2 = G + I.storeys[0], e = s2 + I.storeys[1], tP = TAN(I.pitch);
    const Dr = D + j;                                                            // the roof over z -j..D
    const r = rng(seed), lamps = [], spots = {};
    const way = I.way, wc = (way.x0 + way.x1) / 2;

    // ======== the stone storey: its faces outside (coursed stone); inside, the taproom's whitewashed, the carriage way's stone
    const cross = (z, w, y0, y1) => ({ z, w, y0, spring: y1, kind: 'flat', mullion: true, transom: true, inner: 'roundels', depth: t, reveal: 'dressing' });
    const doorH = (z, d) => ({ z, w: d.w, y0: 0, spring: d.spring, kind: 'round', glass: false, sill: false, depth: t, reveal: 'dressing', door: true });
    const archH = (z) => ({ z, w: way.w, y0: 0, spring: way.spring, kind: 'round', glass: false, sill: false, depth: t, reveal: 'dressing', arch: true });
    const hearthZ = [3.9, 7.1], barX = [7.1, 12.7];
    const faces = [
      { A: [0, 0], B: [W, 0], n: [0, -1], holes: (zOf) => [cross(zOf([2.6, 0]), 1.6, 1.45, 3.25), doorH(zOf([I.door.x, 0]), I.door), cross(zOf([10.6, 0]), 1.6, 1.45, 3.25), archH(zOf([wc, 0]))],
        inner: [[[t, 0], [I.hall, 0], 'hallPlaster'], [[way.x0, 0], [way.x1, 0], 'stone']] },
      { A: [0, D], B: [W, D], n: [0, 1], holes: (zOf) => [{ ...doorH(zOf([I.back.x, D]), I.back), narrow: true }, archH(zOf([wc, D]))],
        inner: [[[t, D], [I.hall, D], 'hallPlaster', barX], [[way.x0, D], [way.x1, D], 'stone']] },
      { A: [0, 0], B: [0, D], n: [-1, 0], holes: (zOf) => [cross(zOf([0, 2.3]), 1.2, 1.45, 3.25), cross(zOf([0, 8.7]), 1.2, 1.45, 3.25)],
        inner: [[[0, t], [0, D - t], 'hallPlaster', hearthZ]] },
      { A: [W, 0], B: [W, D], n: [1, 0], holes: () => [], inner: [[[W, t], [W, D - t], 'stone']] },
    ];
    const front = [];                                                            // (the front's openings, for the jetty's brackets)
    faces.forEach((f, fi) => side(f.A, f.B, f.n, (L, zOf) => {
      const holes = f.holes(zOf);
      if (fi === 0) front.push(...holes);
      face({ L, y0: DEEP, y1: G, out: 'stone', holes, reveal: 'dressing' });
      for (const [P0, P1, mk, skipAt] of f.inner) {
        const z0 = Math.min(zOf(P0), zOf(P1)), z1 = Math.max(zOf(P0), zOf(P1));
        innerFace({ z0, z1, y0: mk === 'stone' ? -0.2 : F0 - 0.3, y1: G, t, mk, holes });
        if (mk !== 'hallPlaster') continue;
        // oak panelling to the height of a chair-back (board and batten, a rail, a skirting): not across a door, nor behind
        // the hearth or the bar's casks
        const skip = holes.filter((h) => h.y0 < F0 + 1.25 && h.z > z0 && h.z < z1).map((h) => [h.z - h.w / 2 - 0.35, h.z + h.w / 2 + 0.35]);
        if (skipAt) skip.push(skipAt.slice());                                  // (in the run's own metres: these runs go with x and z)
        skip.sort((a, b) => a[0] - b[0]);
        let z = z0;
        for (const [a, b] of [...skip, [z1, z1]]) {
          const zz = Math.min(a, z1);
          if (zz - z > 0.3) {
            M.hallWood.box(t, t + 0.03, F0, F0 + 1.15, z, zz, 'X');
            M.hallTimber.box(t, t + 0.065, F0 + 1.12, F0 + 1.21, z, zz, 'XyY');
            M.hallTimber.box(t, t + 0.05, F0, F0 + 0.11, z, zz, 'XY');
            for (let q = z + 0.3; q < zz - 0.15; q += 0.55) M.hallTimber.box(t, t + 0.045, F0 + 0.11, F0 + 1.12, q - 0.03, q + 0.03, 'XzZ');
          }
          z = Math.max(z, b);
        }
      }
      for (const h of holes) {
        if (h.arch) {
          surround(h, 0.3, 0.1);
          M.dressing.box(-0.15, 0, h.spring + h.w / 2 - 0.02, G - 0.04, h.z - 0.2, h.z + 0.2, 'xyzZ');    // the keystone
        } else if (h.door) surround(h, h.narrow ? 0.1 : 0.3, 0.08);
        else surround(h, 0.2, 0.06);
        if (h.transom) M.dressing.box(0.1, 0.41, h.y0 + (h.spring - h.y0) * 0.62 - 0.07, h.y0 + (h.spring - h.y0) * 0.62 + 0.07, h.z - h.w / 2, h.z + h.w / 2, 'xXyY');
      }
      // the plinth: a course of dressed stone along the foot, not across a door or the carriage way
      const gaps = holes.filter((h) => h.y0 === 0).map((h) => [h.z - h.w / 2 - 0.32, h.z + h.w / 2 + 0.32]).sort((a, b) => a[0] - b[0]);
      let z = 0;
      for (const [a, b] of [...gaps, [L, L]]) { if (a > z + 0.05) M.dressing.box(-0.07, 0, -0.1, 0.5, z, a, 'xY'); z = Math.max(z, b); }
    }));
    // the wall between the taproom and the carriage way: whitewashed one side, stone the other
    M.hallPlaster.box(I.hall, way.x0, F0 - 0.3, G, t, D - t, 'x');
    M.stone.box(I.hall, way.x0, -0.2, G, t, D - t, 'X');
    // quoins at the two front corners: long and short stones by turns, proud of both faces
    for (const [cx, cz, sx, sz] of [[0, 0, 1, 1], [W, 0, -1, 1]]) {
      for (let i = 0, y = 0.5; y + 0.46 < G - 0.04; i++, y += 0.5) {
        const la = i % 2 ? 0.45 : 0.85, lb = i % 2 ? 0.85 : 0.45;
        const x0 = Math.min(cx - sx * 0.03, cx + sx * la), x1 = Math.max(cx - sx * 0.03, cx + sx * la);
        const z0 = Math.min(cz - sz * 0.03, cz + sz * lb), z1 = Math.max(cz - sz * 0.03, cz + sz * lb);
        M.dressing.box(x0, x1, y, y + 0.46, z0, z1, (sx > 0 ? 'x' : 'X') + (sz > 0 ? 'z' : 'Z') + 'yY' + (sx > 0 ? 'X' : 'x') + (sz > 0 ? 'Z' : 'z'));
      }
    }
    // the thresholds, the step before the door; benches along the front either side of it; the guard stones at the feet
    // of the carriage way's arches (the wheels' hubs kept off the jambs)
    M.dressing.box(I.door.x - 1.0, I.door.x + 1.0, -0.2, F0, 0, t, 'Y');
    M.dressing.box(I.door.x - 1.25, I.door.x + 1.25, -0.2, F0, -0.9, 0, 'YzxX');
    solid(I.door.x - 1.25, I.door.x + 1.25, -0.9, 0, (u, v, o) => o.push([SD, F0, 'stone']));
    spots.door = [I.door.x, 0, -3.4];
    M.dressing.box(I.back.x - 0.7, I.back.x + 0.7, -0.2, F0, D - t, D, 'Y');
    for (const [u0, u1] of [[3.7, 5.2], [8.0, 9.5]]) {
      M.wood.box(u0, u1, 0.42, 0.48, -0.52, -0.06);
      for (const u of [u0 + 0.15, u1 - 0.15]) M.wood.box(u - 0.04, u + 0.04, 0, 0.42, -0.46, -0.12, 'xXzZ');
      solid(u0, u1, -0.52, -0.06, (u, v, o) => o.push([SD, 0.48, 'wood']));
    }
    const GUARD = new THREE.LatheGeometry([[0.22, 0], [0.21, 0.28], [0.15, 0.5], [0.06, 0.6], [0.0001, 0.62]].map(V2), 10);
    for (const z of [-0.2, D + 0.2]) for (const x of [way.x0 + 0.45, way.x1 - 0.45]) { put('dressing', GUARD.clone(), at(x, 0, z)); collider(x, z, 0.24, 0, 0.62); }
    // lanterns either side of the door
    for (const x of [I.door.x - 1.5, I.door.x + 1.5]) {
      stick('iron', [x, 2.95, 0], [x, 2.95, -0.38], 0.035);
      stick('iron', [x, 2.97, -0.38], [x, 2.78, -0.38], 0.02);
      lantern(x, 2.37, -0.38);
    }

    // ======== the timber storeys: the front jettied over the square, the ends and the back straight
    const postsOf = (L) => { const n = Math.max(2, Math.round(L / 1.35)), st = L / n; return Array.from({ length: n + 1 }, (_, i) => i * st); };
    side([0, -j], [W, -j], [0, -1], (L) => timberStorey({ L, y0: G, h: I.storeys[0], plaster, shutters }));
    side([0, -j], [W, -j], [0, -1], (L) => timberStorey({ L, y0: s2, h: I.storeys[1], plaster, shutters }));
    for (const [x, n] of [[0, [-1, 0]], [W, [1, 0]]]) {
      side([x, -j], [x, D], n, (L) => { timberStorey({ L, y0: G, h: I.storeys[0], plaster, shutters }); timberStorey({ L, y0: s2, h: I.storeys[1], plaster, shutters }); });
    }
    side([0, D], [W, D], [0, 1], (L) => { timberStorey({ L, y0: G, h: I.storeys[0], plaster, shutters }); timberStorey({ L, y0: s2, h: I.storeys[1], plaster, shutters }); });
    // the jetty: brackets under the posts that stand clear of the openings below
    side([0, 0], [W, 0], [0, -1], (L) => jetty({ z0: 0, z1: L, y: G, out: j,
      posts: postsOf(L).filter((z) => !front.some((h) => !h.door && Math.abs(z - h.z) < h.w / 2 + 0.45)) }));

    // ======== the wall dormer over the door: its storey on the front's line, rising through the eaves; its gable
    const dm = I.dormer, ed = e + dm.h;
    side([dm.x0, -j], [dm.x1, -j], [0, -1], (L) => {
      storey({ L, y0: e, h: dm.h, plaster, windows: 'ribbon' });
      const zc = L / 2, rd = ed + L / 2 * TAN(dm.pitch), hole = { z: zc, w: 0.72, y0: ed + 0.5, spring: ed + 1.45, kind: 'flat', depth: 0.14 };
      shapeFace({ outline: [[0, ed], [L, ed], [zc, rd]], holes: [hole], out: plaster });
      beam(0.2, ed + 0.12, L - 0.2, ed + 0.12, 0.24);
      beam(0.3, ed + 0.24, zc - 0.14, rd - 0.36, 0.2); beam(L - 0.3, ed + 0.24, zc + 0.14, rd - 0.36, 0.2);
      beam(zc, hole.spring + 0.16, zc, rd - 0.5, 0.18);
      for (const sd of [-1, 1]) beam(zc + sd * (hole.w / 2 + 0.08), hole.y0 - 0.1, zc + sd * (hole.w / 2 + 0.08), hole.spring + 0.1, 0.14);
      beam(zc - hole.w / 2 - 0.16, hole.y0 - 0.08, zc + hole.w / 2 + 0.16, hole.y0 - 0.08, 0.14);
      beam(zc - hole.w / 2 - 0.16, hole.spring + 0.08, zc + hole.w / 2 + 0.16, hole.spring + 0.08, 0.14);
    });
    // ======== the roof: tiles at 55 degrees, the dormer's roof running back into it; the hearth's chimney by the ridge
    let mainRoof;
    kit.at({ z: -j }, () => {
      mainRoof = dormerRoof({ L: W, D: Dr, e, pitch: I.pitch, over: 0.45, gable: 0.35, ends: [true, true], endKind: plaster, roofMat: roof,
        cheek: plaster, dormers: [{ x0: dm.x0, x1: dm.x1, h: dm.h, pitch: dm.pitch, over: 0.3, front: 0.35 }], backCut: [-1, I.wing.gallery + 0.5] });
    });
    const ridge = mainRoof.ridge, roofTop = (u, v) => mainRoof.top(u, v + j);
    {
      const x0 = 0.7, x1 = 1.7, z0 = 5.0, z1 = 5.8, top = ridge + 1.0;
      M.stone.box(x0, x1, ridge - 2.2, top, z0, z1, 'xXzZ');
      M.dressing.box(x0 - 0.12, x1 + 0.12, top, top + 0.2, z0 - 0.12, z1 + 0.12);
      solid(x0, x1, z0, z1, (u, v, o) => o.push([ridge - 2.2, top + 0.2, 'stone']));
    }

    // ======== the sign: a gilded tankard hung from an iron bracket out over the square (seen walking along it)
    {
      const x = 9.2, y = 4.95, zw = -j, ze = -2.3, zc = -1.62, yb = y - 1.42;
      M.iron.box(x - 0.05, x + 0.05, y - 0.55, y + 0.1, zw - 0.02, zw, 'zxXyY');
      stick('iron', [x, y, zw], [x, y, ze], 0.05, 0.06);
      stick('iron', [x, y - 0.5, zw], [x, y - 0.03, zw - 1.25], 0.04);
      put('iron', new THREE.SphereGeometry(0.06, 8, 6), at(x, y, ze));
      put('shutterYellow', new THREE.CylinderGeometry(0.27, 0.31, 0.62, 18), at(x, yb + 0.31, zc));
      put('shutterYellow', new THREE.CircleGeometry(0.31, 18).rotateX(Math.PI / 2), at(x, yb, zc));
      for (const [hy, hr] of [[0.1, 0.305], [0.5, 0.28]]) put('iron', new THREE.CylinderGeometry(hr + 0.012, hr + 0.012, 0.045, 18, 1, true), at(x, yb + hy, zc));
      put('plaster', new THREE.SphereGeometry(0.29, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1), at(x, yb + 0.6, zc));
      put('shutterYellow', new THREE.TorusGeometry(0.17, 0.04, 6, 12, Math.PI).rotateZ(-Math.PI / 2).rotateY(Math.PI / 2), at(x, yb + 0.31, zc - 0.27));
      for (const dz of [-0.24, 0.24]) stick('iron', [x, y - 0.03, zc + dz], [x, yb + 0.63, zc + dz * 0.75], 0.016);
      spots.sign = [x, yb, zc];
    }

    // ======== the taproom: floorboards, a ceiling of joists on the great beam and two oak posts
    M.hallBoards.box(t, I.hall, F0 - 0.05, F0, t, D - t, 'Y');
    M.hallWood.box(t, I.hall, G, G + 0.02, t, D - t, 'y');
    const beamZ = 5.5;
    for (let x = t + 0.45; x < I.hall - 0.2; x += 0.8) M.hallTimber.box(x - 0.09, x + 0.09, G - 0.22, G, t, D - t, 'xXy');
    M.hallTimber.box(t, I.hall, G - 0.66, G - 0.22, beamZ - 0.19, beamZ + 0.19, 'yzZ');
    for (const x of [4.4, 8.8]) {
      M.hallTimber.box(x - 0.17, x + 0.17, F0 + 0.28, G - 0.66, beamZ - 0.17, beamZ + 0.17, 'xXzZ');
      M.hallStone.box(x - 0.25, x + 0.25, F0, F0 + 0.28, beamZ - 0.25, beamZ + 0.25, 'xXzZY');
      for (const sd of [-1, 1]) stick('hallTimber', [x + sd * 0.12, G - 1.55, beamZ], [x + sd * 1.0, G - 0.64, beamZ], 0.14, 0.16);
      collider(x, beamZ, 0.28, F0, G);
    }
    // the carriage way's ceiling: joists and boards
    M.wood.box(way.x0, way.x1, G, G + 0.02, t, D - t, 'y');
    for (let x = way.x0 + 0.4; x < way.x1 - 0.2; x += 0.75) M.timber.box(x - 0.09, x + 0.09, G - 0.22, G, t, D - t, 'xXy');
    stick('iron', [way.x0, 2.85, D / 2], [way.x0 + 0.36, 2.85, D / 2], 0.035);
    lantern(way.x0 + 0.36, 2.27, D / 2);

    // ---- the hearth on the end wall: its jambs and mantel beam, a hood up to the ceiling, the fire, the cauldron on its crane
    {
      const u0 = t, uf = 1.55, zc = beamZ;
      for (const [a, b] of [[zc - 1.4, zc - 0.9], [zc + 0.9, zc + 1.4]]) M.hallStone.box(u0, uf, F0, F0 + 1.45, a, b, 'XYzZ');
      M.hallTimber.box(u0, uf + 0.08, F0 + 1.43, F0 + 1.72, zc - 1.5, zc + 1.5, 'XyYzZ');
      const y0 = F0 + 1.72, b0 = [uf, zc - 1.4, zc + 1.4], b1 = [1.15, zc - 0.95, zc + 0.95];
      poly('hallPlaster', [[b0[0], y0, b0[1]], [b0[0], y0, b0[2]], [b1[0], G, b1[2]], [b1[0], G, b1[1]]], [1, 0.2, 0]);
      poly('hallPlaster', [[u0, y0, b0[1]], [b0[0], y0, b0[1]], [b1[0], G, b1[1]], [u0, G, b1[1]]], [0, 0.1, -1]);
      poly('hallPlaster', [[b0[0], y0, b0[2]], [u0, y0, b0[2]], [u0, G, b1[2]], [b1[0], G, b1[2]]], [0, 0.1, 1]);
      M.iron.box(u0, 0.88, F0, F0 + 1.43, zc - 0.9, zc + 0.9, 'X');
      M.iron.box(0.88, uf, F0 + 1.41, F0 + 1.43, zc - 0.9, zc + 0.9, 'y');
      M.hallStone.box(0.88, 2.15, F0, F0 + 0.04, zc - 1.2, zc + 1.2, 'YXzZ');
      M.glow.box(0.98, 1.42, F0 + 0.04, F0 + 0.1, zc - 0.5, zc + 0.5, 'Y');
      for (const [a, b] of [[[1.0, F0 + 0.13, zc - 0.45], [1.38, F0 + 0.13, zc + 0.4]], [[1.38, F0 + 0.14, zc - 0.4], [1.02, F0 + 0.17, zc + 0.45]], [[0.98, F0 + 0.24, zc - 0.28], [1.3, F0 + 0.28, zc + 0.3]]]) stick('timber', a, b, 0.13, 0.13);
      for (const [dz, h] of [[-0.28, 0.36], [0.04, 0.5], [0.3, 0.34], [-0.1, 0.27], [0.18, 0.3]]) flame(1.2 + (dz > 0 ? -0.05 : 0.04), F0 + 0.12, zc + dz, h);
      // the crane: an iron post by the jamb, its arm swung over the fire, the cauldron on its hook
      const cz = zc - 0.78, cx = 1.18;
      stick('iron', [0.95, F0 + 0.05, cz], [0.95, F0 + 1.35, cz], 0.05);
      stick('iron', [0.95, F0 + 1.28, cz], [cx, F0 + 1.28, zc], 0.04);
      stick('iron', [0.95, F0 + 0.75, cz], [cx - 0.08, F0 + 1.26, zc - 0.1], 0.03);
      stick('iron', [cx, F0 + 1.28, zc], [cx, F0 + 0.98, zc], 0.015);
      const bowl = [];
      for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI * 0.55; bowl.push(new THREE.Vector2(Math.max(0.0001, Math.sin(a) * 0.27), -Math.cos(a) * 0.27)); }
      bowl.push(new THREE.Vector2(0.255, 0.05), new THREE.Vector2(0.27, 0.06));
      put('iron', new THREE.LatheGeometry(bowl, 14), at(cx, F0 + 0.66, zc));
      put('iron', new THREE.TorusGeometry(0.27, 0.012, 4, 14, Math.PI).rotateY(Math.PI / 2), at(cx, F0 + 0.72, zc));
      solid(u0, uf + 0.1, zc - 1.5, zc + 1.5, (u, v, o) => o.push([SD, G, 'stone']));
      lamps.push([1.45, F0 + 0.55, zc, 2.0]);
      spots.hearth = [3.35, F0, 5.65];
    }

    // ---- the bar: its counter, panelled, a darker top; the casks on their cradle behind it against the back wall, their
    // taps toward the counter; shelves of tankards and jugs over them; lanterns at its ends
    {
      const x0 = 7.2, x1 = 12.6, z0 = 7.0, z1 = 7.8, y = F0 + 1.05;
      M.hallWood.box(x0, x1, F0, y, z0, z1, 'xXzZ');
      M.hallTimber.box(x0 - 0.05, x1 + 0.05, y, y + 0.06, z0 - 0.06, z1 + 0.06);
      M.hallTimber.box(x0, x1, F0, F0 + 0.1, z0 - 0.04, z0, 'zY');
      for (let x = x0 + 0.05; x < x1; x += 0.6) M.hallTimber.box(x - 0.04, x + 0.04, F0 + 0.1, y - 0.03, z0 - 0.04, z0, 'zxX');
      M.hallTimber.box(x0 + 0.02, x1 - 0.02, y - 0.13, y - 0.07, z0 - 0.04, z0, 'zyY');
      solid(x0 - 0.05, x1 + 0.05, z0 - 0.06, z1 + 0.06, (u, v, o) => o.push([SD, y + 0.06, 'wood']));
      for (const [x, z] of [[8.3, 7.3], [8.6, 7.45], [10.9, 7.35], [11.7, 7.5]]) tankard(x, y + 0.06, z, r() * 6.28);
      for (const x of [7.6, 12.2]) { lantern(x, y + 0.06, 7.5, 0.95); lamps.push([x, y + 0.31, 7.5, 0.8]); }
      // the cradle and the casks
      const zc = 9.82, cy = F0 + 0.78;
      for (const z of [zc - 0.36, zc + 0.36]) M.hallTimber.box(x0, x1, F0, F0 + 0.36, z - 0.07, z + 0.07, 'xXzZY');
      for (const x of [7.95, 9.45, 10.95, 12.0]) cask(x, cy, zc);
      solid(x0, x1, 9.15, D - t, (u, v, o) => o.push([SD, cy + 0.42, 'wood']));
      // the shelves over them on the back wall, tankards and jugs on them
      for (const sy of [F0 + 1.85, F0 + 2.45]) {
        M.hallWood.box(x0, x1, sy - 0.04, sy, D - t - 0.32, D - t, 'yYzxX');
        for (let x = x0 + 0.6; x < x1 - 0.3; x += 1.35) stick('hallTimber', [x, sy - 0.04, D - t - 0.02], [x, sy - 0.36, D - t - 0.02], 0.05, 0.22);
        for (let x = x0 + 0.2; x < x1 - 0.15; x += 0.24 + r() * 0.16) {
          if (r() < 0.55) tankard(x, sy, D - t - 0.16, Math.PI / 2);
          else put('hallStone', new THREE.CylinderGeometry(0.045, 0.075, 0.22, 10), at(x, sy + 0.11, D - t - 0.16));
        }
      }
      barrel(12.95, F0, 8.25);
      spots.bar = [9.9, F0, 5.4];
    }

    // ---- the round tables, their stools, the lanterns hung from the great beam over them
    for (const [x, z, n, c] of [[3.0, 2.5, 3, true], [3.2, 8.6, 4, false], [9.6, 2.8, 3, false], [11.6, 4.9, 3, true]]) roundTable(x, z, F0, r, n, c);
    for (const x of [2.6, 10.8]) {
      stick('iron', [x, G - 0.66, beamZ], [x, 3.0, beamZ], 0.02);
      lantern(x, 2.6, beamZ, 1.1);
      lamps.push([x, 2.78, beamZ, 1.2]);
    }

    // ---- the doors: the front's standing open against the wall inside, the back's too
    for (const sd of [-1, 1]) {
      const jamb = I.door.x + sd * I.door.w / 2, R = I.door.w / 2;
      openLeaf({ hinge: [sd < 0 ? jamb : jamb + 0.08, t + 0.02], into: [0, 1], w: R - 0.01, y0: F0, spring: I.door.spring, arch: R });
      solid(Math.min(jamb, jamb + sd * 0.3), Math.max(jamb, jamb + sd * 0.3), t, t + R, (u, v, o) => o.push([SD, F0 + 2.9, 'wood']));
    }
    openLeaf({ hinge: [I.back.x + I.back.w / 2, D - t - 0.02], into: [0, -1], w: I.back.w, y0: F0, spring: I.back.spring });
    solid(I.back.x + I.back.w / 2, I.back.x + I.back.w / 2 + 0.3, D - t - I.back.w, D - t, (u, v, o) => o.push([SD, F0 + 2.5, 'wood']));

    // ======== the guests' wing along the yard's south side: the kitchen and a store below (stone), the rooms above
    // (timber) along the gallery; its roof over the gallery too
    const Wg = I.wing, gx = Wg.x1, gE = Wg.e, tW = TAN(Wg.pitch), z0w = Wg.rooms[0], z1w = Wg.rooms[Wg.rooms.length - 1];
    const wingTop = (u) => gE + (Wg.gallery / 2 - Math.abs(u - Wg.gallery / 2)) * tW;
    // its stone storey: the back on the lane, its end, its side under the gallery (the kitchen's door, a window, the store's)
    side([0, z0w], [0, z1w], [-1, 0], (L, zOf) => {
      const holes = [13.0, 17.6].map((v) => ({ z: zOf([0, v]), w: 0.85, y0: 1.5, spring: 2.6, kind: 'flat', depth: 0.3 }));
      face({ L, y0: DEEP, y1: G, out: 'stone', holes });
      for (const h of holes) surround(h, 0.17, 0.05);
      M.dressing.box(-0.07, 0, -0.1, 0.5, 0, L, 'xY');
    });
    side([0, z1w], [gx, z1w], [0, 1], (L) => {
      const h = { z: L / 2, w: 0.8, y0: 1.5, spring: 2.5, kind: 'flat', depth: 0.3 };
      face({ L, y0: DEEP, y1: G, out: 'stone', holes: [h] }); surround(h, 0.17, 0.05);
      M.dressing.box(-0.07, 0, -0.1, 0.5, 0, L, 'xYzZ');
    });
    side([gx, z0w], [gx, z1w], [1, 0], (L, zOf) => {
      const doors = [12.6, 18.4].map((v) => ({ z: zOf([gx, v]), w: 1.0, y0: 0, spring: 1.9, kind: 'round', glass: false, depth: 0.3, sill: false }));
      const win = { z: zOf([gx, 15.2]), w: 0.9, y0: 1.2, spring: 2.3, kind: 'flat', depth: 0.3 };
      face({ L, y0: DEEP, y1: G, out: 'stone', holes: [...doors, win] });
      for (const h of doors) { surround(h, 0.22, 0.06); shutDoor(h, 0.22); }
      surround(win, 0.17, 0.05);
      const gaps = doors.map((h) => [h.z - h.w / 2 - 0.25, h.z + h.w / 2 + 0.25]).sort((a, b) => a[0] - b[0]);
      let z = 0;
      for (const [a, b] of [...gaps, [L, L]]) { if (a > z + 0.05) M.dressing.box(-0.07, 0, -0.1, 0.5, z, a, 'xY'); z = Math.max(z, b); }
    });
    for (const [cx, cz, sx, sz] of [[0, z1w, 1, -1], [gx, z1w, -1, -1]]) {
      for (let i = 0, y = 0.5; y + 0.46 < G - 0.04; i++, y += 0.5) {
        const la = i % 2 ? 0.4 : 0.75, lb = i % 2 ? 0.75 : 0.4;
        const x0 = Math.min(cx - sx * 0.03, cx + sx * la), x1 = Math.max(cx - sx * 0.03, cx + sx * la);
        const zq0 = Math.min(cz - sz * 0.03, cz + sz * lb), zq1 = Math.max(cz - sz * 0.03, cz + sz * lb);
        M.dressing.box(x0, x1, y, y + 0.46, zq0, zq1, (sx > 0 ? 'x' : 'X') + (sz > 0 ? 'z' : 'Z') + 'yY' + (sx > 0 ? 'X' : 'x') + (sz > 0 ? 'Z' : 'z'));
      }
    }
    // its timber storey: the back and the end as the town's; the gallery's side (the rooms' doors and windows) its own
    // (the town's storey: its windows in every other panel; those of the open room seen from inside too)
    const storeyWins = (L) => { const n = Math.max(2, Math.round(L / 1.35)), st = L / n, out = []; for (let i = 1; i < n - 1; i += 2) out.push({ z: (i + 0.5) * st, w: Math.min(0.95, st - 0.36), y0: G + 0.95, spring: gE - 0.42, kind: 'flat' }); return out; };
    const fromInside = (holes) => { for (const h of holes) { reveal(h, 0.14, 0.18, 'hallTimber'); M.roundels.take(pane(h), ROT_OUT.clone().setPosition(0.165, 0, 0), true); } };
    side([0, z0w + 0.05], [0, z1w], [-1, 0], (L, zOf) => {                   // (5 cm clear of the front range's corner post)
      timberStorey({ L, y0: G, h: gE - G, plaster, shutters });
      const z0 = zOf([0, 14.08]), z1 = zOf([0, z1w - 0.18]), holes = storeyWins(L).filter((h) => h.z > z0 && h.z < z1);
      innerFace({ z0, z1, y0: G - 0.05, y1: 6.42, t: 0.18, mk: 'hallPlaster', holes });
      fromInside(holes);
    });
    side([0, z1w], [gx, z1w], [0, 1], (L) => {
      timberStorey({ L, y0: G, h: gE - G, plaster, shutters });
      const holes = storeyWins(L);
      innerFace({ z0: 0.18, z1: L - 0.18, y0: G - 0.05, y1: 6.42, t: 0.18, mk: 'hallPlaster', holes });
      fromInside(holes);
    });
    const gTop = wingTop(gx) - 0.2;                                              // (where the gallery's ceiling meets the wall)
    side([gx, z0w], [gx, z1w], [1, 0], (L, zOf) => {
      const doors = Wg.doors.map((v, k) => ({ z: zOf([gx, v]), w: k === 1 ? 1.1 : 0.95, y0: G + 0.03, spring: G + 2.15, kind: 'flat', glass: false, depth: 0.14, k }));
      const wins = Wg.windows.map((v) => ({ z: zOf([gx, v]), w: 0.62, y0: G + 0.95, spring: G + 1.9, kind: 'flat', depth: 0.14 }));
      face({ L, y0: G, y1: gTop, out: plaster, holes: [...doors, ...wins], reveal: 'timber' });
      // its frame: the head of the rooms, a plate under the gallery's ceiling, posts at the ends, at the rooms' walls and
      // beside each opening, a sill between the doors; rails under and over the windows; the doors' heads
      beam(0.05, gE - 0.13, L - 0.05, gE - 0.13, 0.24); beam(0.05, gTop - 0.1, L - 0.05, gTop - 0.1, 0.18);      // (their ends clear of the gable over them)
      const pz = [0.15, L - 0.15, zOf([gx, 14])];
      for (const z of pz) beam(z, G + 0.05, z, gTop - 0.2, 0.26);
      for (const h of doors) {
        for (const sd of [-1, 1]) beam(h.z + sd * (h.w / 2 + 0.08), G + 0.05, h.z + sd * (h.w / 2 + 0.08), gE - 0.25, 0.16);
        beam(h.z - h.w / 2 - 0.15, h.spring + 0.1, h.z + h.w / 2 + 0.15, h.spring + 0.1, 0.2);
      }
      for (const h of wins) {
        for (const sd of [-1, 1]) beam(h.z + sd * (h.w / 2 + 0.07), G + 0.3, h.z + sd * (h.w / 2 + 0.07), gE - 0.25, 0.14);
        beam(h.z - h.w / 2 - 0.12, h.y0 - 0.08, h.z + h.w / 2 + 0.12, h.y0 - 0.08, 0.14);
        beam(h.z - h.w / 2 - 0.12, h.spring + 0.08, h.z + h.w / 2 + 0.12, h.spring + 0.08, 0.14);
      }
      const gaps = doors.map((h) => [h.z - h.w / 2 - 0.2, h.z + h.w / 2 + 0.2]).sort((a, b) => a[0] - b[0]);
      let z = 0;
      for (const [a, b] of [...gaps, [L, L]]) { if (a > z + 0.05) beam(z, G + 0.13, a, G + 0.13, 0.22); z = Math.max(z, b); }
      // the rooms' doors: two shut, the middle one open (the room behind it: below)
      for (const h of doors) if (h.k !== 1) shutDoor(h, 0.12);
      // the open room's inside of this wall, its door's and window's reveals in from the frame, the window's roundels
      const z0 = zOf([gx, z1w - 0.18]), z1 = zOf([gx, 14.08]), dh = doors[1];
      innerFace({ z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0: G - 0.05, y1: 6.42, t: 0.18, mk: 'hallPlaster', holes: [dh, wins[1], wins[2]] });
      reveal(dh, 0.14, 0.18, 'hallTimber');
      fromInside([wins[1], wins[2]]);
    });
    // its roof: tiles at 40 degrees over the wing and the gallery, its gable to the end; the kitchen's chimney
    kit.at({ x: Wg.gallery, z: z0w, yaw: -Math.PI / 2 }, () => gableRoof({ L: z1w - z0w, D: Wg.gallery, e: gE, pitch: Wg.pitch, over: 0.45, gable: [0, 0.35], ends: [false, true], endKind: plaster, roofMat: roof }));
    const wRidge = wingTop(Wg.gallery / 2);
    M.stone.box(2.5, 3.3, wRidge - 1.4, wRidge + 1.1, 12.2, 13.0, 'xXzZ');
    M.dressing.box(2.38, 3.42, wRidge + 1.1, wRidge + 1.28, 12.08, 13.12);
    solid(2.5, 3.3, 12.2, 13.0, (u, v, o) => o.push([wRidge - 1.4, wRidge + 1.28, 'stone']));
    // the gallery's ceiling: boards under the roof from the wall out to the eaves' plate
    poly('wood', [[gx, gTop, z0w], [Wg.gallery, gE - 0.18, z0w], [Wg.gallery, gE - 0.18, z1w], [gx, gTop, z1w]], [0, -1, 0]);

    // ---- the open room: floorboards, a ceiling of boards on joists, its walls whitewashed, framed; a bed, a chest, a
    // little table under the window with its candle, a stool; its door standing open against the wall
    {
      const xa = 0.18, xb = gx - 0.18, za = 14.08, zb = z1w - 0.18, top = 6.42;
      M.hallBoards.box(xa, xb, G - 0.04, G, za, zb, 'Y');
      M.hallWood.box(xa, xb, top - 0.02, top, za, zb, 'y');
      for (let z = za + 0.6; z < zb - 0.3; z += 0.95) M.hallTimber.box(xa, xb, top - 0.2, top - 0.02, z - 0.07, z + 0.07, 'yzZ');
      M.hallPlaster.box(xa, xb, G - 0.05, top, za - 0.1, za, 'Z');
      for (const [x0, x1, z0, z1, f] of [[xa, xa + 0.14, za, za + 0.14, 'XZ'], [xb - 0.14, xb, za, za + 0.14, 'xZ'], [xa, xa + 0.14, zb - 0.14, zb, 'Xz'], [xb - 0.14, xb, zb - 0.14, zb, 'xz']]) M.hallTimber.box(x0, x1, G, top - 0.02, z0, z1, f);
      // two beds along the back wall between its windows: a frame, headboard, footboard, the mattress, a blanket, a pillow
      for (const [z0, z1] of [[16.0, 17.2], [18.55, 19.75]]) {
        M.hallWood.box(0.2, 2.3, G, G + 0.4, z0, z1, 'XzZY');
        M.hallWood.box(0.2, 0.3, G, G + 1.05, z0, z1, 'XYzZ');
        M.hallWood.box(2.22, 2.3, G + 0.4, G + 0.66, z0, z1, 'xXYzZ');
        M.parchment.box(0.32, 2.2, G + 0.4, G + 0.55, z0 + 0.06, z1 - 0.06, 'XzZY');
        M.leather.box(1.05, 2.18, G + 0.47, G + 0.59, z0 + 0.02, z1 - 0.02, 'xXzZY');
        M.parchment.box(0.36, 0.86, G + 0.55, G + 0.67, z0 + 0.2, z1 - 0.2, 'xXzZY');
        solid(0.2, 2.3, z0, z1, (u, v, o) => o.push([G, G + 0.6, 'wood']));
      }
      // a chest at the first one's foot
      M.hallWood.box(2.45, 3.15, G, G + 0.48, 16.15, 16.65, 'xXzZ');
      M.hallTimber.box(2.43, 3.17, G + 0.48, G + 0.54, 16.13, 16.67);
      for (const x of [2.6, 3.0]) M.iron.box(x - 0.025, x + 0.025, G, G + 0.55, 16.12, 16.68, 'xXzZY');
      solid(2.45, 3.15, 16.15, 16.65, (u, v, o) => o.push([G, G + 0.54, 'wood']));
      // a wardrobe by the door
      M.hallWood.box(0.2, 0.82, G, G + 1.95, za + 0.04, 14.98, 'XzZ');
      M.hallTimber.box(0.2, 0.86, G + 1.95, G + 2.03, za + 0.02, 15.02, 'XyYzZ');
      M.hallTimber.box(0.82, 0.84, G + 0.08, G + 1.88, 14.52, 14.56, 'X');
      solid(0.2, 0.86, za, 15.02, (u, v, o) => o.push([G, G + 2.03, 'wood']));
      // the little table between the beds under the window, its candle (the room's light), the stool
      const tz = 17.88;
      M.hallWood.box(0.24, 0.86, G + 0.68, G + 0.73, tz - 0.4, tz + 0.4);
      for (const [x, z] of [[0.3, tz - 0.34], [0.8, tz - 0.34], [0.3, tz + 0.34], [0.8, tz + 0.34]]) M.hallWood.box(x - 0.025, x + 0.025, G, G + 0.68, z - 0.025, z + 0.025, 'xXzZ');
      solid(0.24, 0.86, tz - 0.4, tz + 0.4, (u, v, o) => o.push([G, G + 0.73, 'wood']));
      put('iron', new THREE.CylinderGeometry(0.06, 0.06, 0.02, 10), at(0.55, G + 0.74, tz));
      put('parchment', new THREE.CylinderGeometry(0.028, 0.03, 0.15, 8), at(0.55, G + 0.825, tz));
      flame(0.55, G + 0.9, tz, 0.065);
      put('hallWood', new THREE.CylinderGeometry(0.18, 0.18, 0.05, 12), at(1.25, G + 0.45, tz));
      for (let k = 0; k < 3; k++) { const b = k * Math.PI * 2 / 3; stick('hallTimber', [1.25 + Math.cos(b) * 0.1, G + 0.43, tz + Math.sin(b) * 0.1], [1.25 + Math.cos(b) * 0.17, G, tz + Math.sin(b) * 0.17], 0.035); }
      collider(1.25, tz, 0.2, G, G + 0.48);
      lamps.push([0.6, G + 1.0, tz, 0.7]);
      openLeaf({ hinge: [xb, Wg.doors[1] - 0.55], into: [-1, 0], w: 1.1, y0: G, flat: G + 2.15 });
      spots.room = [3.3, G, 16.9];
    }

    // ---- the gallery: its floor of boards on joists and an edge beam, the posts up to the eaves' plate (knee braces),
    // its balustrade of flat balusters; open where the stair arrives
    {
      const xo = Wg.gallery, ze = z1w, stairEnd = I.stair.z1;
      M.wood.box(gx, xo, G - 0.04, G, z0w, ze, 'YyXZ');
      M.timber.box(xo - 0.2, xo + 0.02, G - 0.34, G - 0.04, z0w, ze, 'xXyZ');
      for (let z = z0w + 0.45; z < ze - 0.2; z += 0.9) M.timber.box(gx, xo - 0.2, G - 0.22, G - 0.04, z - 0.07, z + 0.07, 'yzZ');
      const posts = [14.0, 17.0, ze - 0.15];                                      // (at the front range's wall its beams rest on the wall)
      for (const z of posts) {
        M.timber.box(xo - 0.19, xo - 0.01, 0.25, gE - 0.38, z - 0.1, z + 0.1, 'xXzZ');
        M.dressing.box(xo - 0.24, xo + 0.06, 0, 0.25, z - 0.16, z + 0.16, 'xXzZY');
        collider(xo - 0.09, z, 0.16, 0, gE);
        for (const sd of [-1, 1]) {
          if ((sd < 0 && z < z0w + 0.5) || (sd > 0 && z > ze - 0.5)) continue;
          stick('timber', [xo - 0.09, gE - 1.15, z + sd * 0.1], [xo - 0.09, gE - 0.4, z + sd * 0.8], 0.12, 0.14);
        }
      }
      M.timber.box(xo - 0.2, xo + 0.02, gE - 0.4, gE - 0.18, z0w, ze, 'xXyZ');            // the eaves' plate
      // the balustrade: along the edge from the stair's head to the end, and across the end
      const rail = (a, b) => { stick('wood', a, b, 0.1, 0.08); };
      const xb = xo - 0.09, yb = G;
      rail([xb, yb + 1.0, stairEnd + 0.05], [xb, yb + 1.0, ze - 0.1]); rail([xb, yb + 0.1, stairEnd + 0.05], [xb, yb + 0.1, ze - 0.1]);      // (their ends inside the posts)
      rail([gx, yb + 1.0, ze - 0.12], [xb, yb + 1.0, ze - 0.12]); rail([gx, yb + 0.1, ze - 0.12], [xb, yb + 0.1, ze - 0.12]);
      for (let z = stairEnd + 0.25; z < ze - 0.2; z += 0.24) {
        if (posts.some((p) => Math.abs(p - z) < 0.18)) continue;
        M.wood.box(xb - 0.02, xb + 0.02, yb + 0.14, yb + 0.96, z - 0.05, z + 0.05, 'xXzZ');
      }
      for (let x = gx + 0.2; x < xb - 0.15; x += 0.24) M.wood.box(x - 0.05, x + 0.05, yb + 0.14, yb + 0.96, ze - 0.14, ze - 0.1, 'xXzZ');
      M.timber.box(xb - 0.07, xb + 0.07, yb, yb + 1.16, stairEnd - 0.02, stairEnd + 0.12);
      solid(xo - 0.25, xo + 0.02, stairEnd, ze, (u, v, o) => o.push([G - 0.34, G + 1.08, 'wood']));
      solid(gx, xo, ze - 0.3, ze, (u, v, o) => o.push([G - 0.34, G + 1.08, 'wood']));
      // a lantern on the wall by the open room's door
      stick('iron', [gx, G + 2.35, 14.45], [gx + 0.32, G + 2.35, 14.45], 0.03);
      lantern(gx + 0.32, G + 2.0, 14.45, 0.9);
      spots.gallery = [5.1, G, 19.0];
    }

    // ---- the stair up to the gallery along the front range's back: open treads on two strings, a rail on its open side
    {
      const S = I.stair, rise = G / S.n, going = (S.x1 - S.x0) / S.n;
      const treadAt = (u) => Math.min(S.n, Math.max(0, Math.floor((S.x1 - u) / going) + 1)) * rise;
      for (let i = 0; i < S.n; i++) {
        const y = (i + 1) * rise, xa = S.x1 - (i + 1) * going;
        M.wood.box(xa - 0.03, xa + going, y - 0.05, y, S.z0 + 0.05, S.z1 - 0.05, 'YyX');
        M.wood.box(xa + going * 0.5 - 0.025, xa + going * 0.5 + 0.025, y + 0.02, y + 0.96, S.z1 - 0.085, S.z1 - 0.035, 'xXzZ');      // (inside the string's faces)
      }
      for (const z of [S.z0 + 0.06, S.z1 - 0.06]) stick('timber', [S.x1 + 0.12, 0.02, z], [S.x0 + 0.02, G - 0.18, z], 0.08, 0.3);
      M.timber.box(S.x1 - 0.06, S.x1 + 0.1, 0, 1.15, S.z1 - 0.15, S.z1);
      stick('timber', [S.x1 + 0.02, 1.02, S.z1 - 0.06], [S.x0 + 0.1, G + 1.0, S.z1 - 0.06], 0.09, 0.08);      // (over the string: the balusters inside both)
      solid(S.x0, S.x1, S.z0, S.z1, (u, v, o) => o.push([SD, treadAt(u), 'wood']));
      solid(S.x0 + 0.2, S.x1, S.z1, S.z1 + 0.4, (u, v, o) => o.push([SD, treadAt(u) + 1.0, 'wood']));
      barrel(9.3, 0.03, 11.62, 'wood'); barrel(10.0, 0.03, 11.58, 'wood');
    }

    // ======== the yard: paved; the carriage way's floor; the yard wall on the north with its coping; a lantern by the
    // arch; the trough and its pump; the cart; barrels by the stable
    M.paving.box(way.x0, way.x1, -0.2, 0.03, 0, D, 'Y');
    M.paving.box(gx, I.yardWall, -0.2, 0.03, D, I.stable.z0, 'Y');
    const ywEnd = I.stable.z0 - 0.06;                                            // (short of the stable's front and its posts)
    M.stone.box(I.yardWall, W, DEEP, 2.6, D, ywEnd, 'xXZ');
    M.dressing.box(I.yardWall - 0.08, W + 0.08, 2.6, 2.75, D, ywEnd, 'xXyYZ');
    solid(I.yardWall, W, D, I.stable.z0, (u, v, o) => o.push([SD, 2.75, 'stone']));
    stick('iron', [way.x0 - 0.35, 2.55, D], [way.x0 - 0.35, 2.55, D + 0.36], 0.035);
    lantern(way.x0 - 0.35, 1.97, D + 0.36);
    {
      const x0 = 16.65, x1 = 17.55, z0 = 14.4, z1 = 16.6, h = 0.78;
      M.dressing.box(x0, x1, -0.1, h - 0.14, z0, z1, 'xzZ');
      for (const [a, b, c, dd] of [[x0, x0 + 0.1, z0, z1], [x1 - 0.1, x1, z0, z1], [x0, x1, z0, z0 + 0.1], [x0, x1, z1 - 0.1, z1]]) M.dressing.box(a, b, h - 0.14, h, c, dd, 'xXzZY');
      M.water.box(x0 + 0.1, x1 - 0.1, h - 0.16, h - 0.12, z0 + 0.1, z1 - 0.1, 'Y');
      solid(x0, x1, z0, z1, (u, v, o) => o.push([SD, h, 'stone']));
      const px = 17.3, pz = z1 + 0.2;
      M.timber.box(px - 0.11, px + 0.11, 0, 1.85, pz - 0.11, pz + 0.11, 'xXzZY');
      stick('iron', [px, 1.12, pz - 0.11], [px, 1.08, pz - 0.42], 0.06);
      stick('iron', [px, 1.08, pz - 0.42], [px, 0.97, pz - 0.46], 0.05);
      stick('iron', [px, 1.78, pz], [px - 0.62, 2.02, pz], 0.04);
      collider(px, pz, 0.16, 0, 1.9);
    }
    {
      const x0 = 7.4, x1 = 8.8, z0 = 16.4, z1 = 18.8, yb = 0.85, wz = 17.7, R = 0.62;
      M.wood.box(x0, x1, yb, yb + 0.08, z0, z1);
      for (const [a, b] of [[x0, x0 + 0.07], [x1 - 0.07, x1]]) M.wood.box(a, b, yb + 0.08, yb + 0.45, z0, z1, 'xXzZY');
      M.wood.box(x0 + 0.07, x1 - 0.07, yb + 0.08, yb + 0.38, z1 - 0.07, z1, 'zZY');
      M.wood.box(x0 + 0.07, x1 - 0.07, yb + 0.08, yb + 0.5, z0, z0 + 0.07, 'zZY');
      stick('iron', [x0 - 0.36, R, wz], [x1 + 0.36, R, wz], 0.07, 0.07);
      for (const x of [x0 - 0.24, x1 + 0.24]) { wheel(x, R, wz, R); collider(x, wz, 0.3, 0, 2 * R); }
      for (const x of [x0 + 0.2, x1 - 0.2]) stick('wood', [x, yb + 0.02, z0 + 0.3], [x, 0.09, z0 - 2.0], 0.08, 0.1);
      solid(x0, x1, z0, z1, (u, v, o) => o.push([SD, yb + 0.08, 'wood']));
    }
    barrel(6.55, 0.03, 19.32, 'wood'); barrel(7.22, 0.03, 19.45, 'wood');
    spots.yard = [12.1, 0.03, 15.4];

    // ======== the stable across the back: a stone plinth, a timber frame boarded; the tack room (its door shut), three
    // stalls open to the yard; the hayloft over them behind a wall dormer, its door, the hoist
    const S = I.stable, tS = TAN(S.pitch), sm = { x0: 10.6, x1: 13.4, h: 1.8 };
    const stallHole = (zOf, x) => ({ z: zOf([x, S.z0]), w: 2.0, y0: 0, spring: 2.6, kind: 'flat', glass: false, depth: 0.12, reveal: 'timber', stall: true });
    side([S.x0, S.z0], [S.x1, S.z0], [0, -1], (L, zOf) => {
      const tack = { z: zOf([7.4, S.z0]), w: 1.1, y0: 0, spring: 2.2, kind: 'flat', glass: false, depth: 0.12 };
      const win = { z: zOf([8.45, S.z0]), w: 0.55, y0: 1.25, spring: 1.95, kind: 'flat', depth: 0.1 };
      const stalls = S.stalls.map((x) => stallHole(zOf, x));
      face({ L, y0: DEEP, y1: S.e, out: 'boards', holes: [...stalls, tack, win], reveal: 'timber' });
      shutDoor(tack, 0.1);
      // the inside of this wall, seen from the stalls
      innerFace({ z0: zOf([S.x1 - 0.12, 0]), z1: zOf([9.0, 0]), y0: -0.1, y1: S.loft, t: 0.12, mk: 'boards', holes: stalls });
      // its frame: the sill on the plinth, posts at the bays (and beside the openings), the lintels, the loft's beam,
      // the plate; a brace in each bay over the openings
      const bays = [6, 9, 12, 15, 18].map((x) => zOf([x, 0]));
      for (const z of bays) beam(Math.min(L - 0.13, Math.max(0.13, z)), 0.55, Math.min(L - 0.13, Math.max(0.13, z)), S.e - 0.1, 0.26);
      for (const h of [...stalls, tack]) {
        for (const sd of [-1, 1]) beam(h.z + sd * (h.w / 2 + 0.08), 0.02, h.z + sd * (h.w / 2 + 0.08), h.spring + 0.05, 0.16);
        beam(h.z - h.w / 2 - 0.2, h.spring + 0.1, h.z + h.w / 2 + 0.2, h.spring + 0.1, 0.2);
      }
      const gaps = [...stalls, tack].map((h) => [h.z - h.w / 2 - 0.16, h.z + h.w / 2 + 0.16]).sort((a, b) => a[0] - b[0]);
      let z = 0;
      for (const [a, b] of [...gaps, [L, L]]) { if (a > z + 0.05) { beam(z, 0.65, a, 0.65, 0.2); M.stone.box(-0.06, 0, -0.1, 0.55, z, a, 'xY'); } z = Math.max(z, b); }
      beam(0, S.loft + 0.1, L, S.loft + 0.1, 0.18); beam(0, S.e - 0.1, L, S.e - 0.1, 0.2);
      for (let k = 0; k < 4; k++) {
        const za = Math.min(bays[k], bays[k + 1]), zb = Math.max(bays[k], bays[k + 1]), mid = (za + zb) / 2;
        beam(za + 0.2, S.loft + 0.25, mid - 0.2, S.e - 0.25, 0.16); beam(zb - 0.2, S.loft + 0.25, mid + 0.2, S.e - 0.25, 0.16);
      }
      // the lantern by the tack room's door
      const lz = zOf([8.2, 0]);
      stick('iron', [0, 2.55, lz], [-0.36, 2.55, lz], 0.035); stick('iron', [-0.36, 2.57, lz], [-0.36, 2.4, lz], 0.02);
      lantern(-0.36, 1.98, lz);
    });
    // the hayloft's wall dormer: its face (the loft's door, hay behind it), its frame, the hoist over the door
    side([sm.x0, S.z0], [sm.x1, S.z0], [0, -1], (L) => {
      const sed = S.e + sm.h, srd = sed + L / 2 * tS, zc = L / 2;
      const door = { z: zc, w: 1.3, y0: S.e + 0.18, spring: sed - 0.22, kind: 'flat', glass: false, depth: 0.14 };
      shapeFace({ outline: [[0, S.e], [L, S.e], [L, sed], [zc, srd], [0, sed]], holes: [door], out: 'boards' });
      beam(0.12, S.e + 0.05, 0.12, sed - 0.05, 0.2); beam(L - 0.12, S.e + 0.05, L - 0.12, sed - 0.05, 0.2);
      beam(0.1, sed - 0.08, L - 0.1, sed - 0.08, 0.16);
      beam(0.25, sed + 0.06, zc - 0.12, srd - 0.3, 0.16); beam(L - 0.25, sed + 0.06, zc + 0.12, srd - 0.3, 0.16);
      for (const sd of [-1, 1]) beam(zc + sd * (door.w / 2 + 0.08), door.y0 - 0.05, zc + sd * (door.w / 2 + 0.08), door.spring + 0.1, 0.14);
      M.hay.box(0.14, 0.5, door.y0, door.spring, zc - door.w / 2, zc + door.w / 2, 'x');
      poly('hay', [[0.0, door.y0 + 0.01, zc - 0.45], [0.14, door.y0 + 0.01, zc - 0.55], [0.14, door.y0 + 0.24, zc - 0.1], [0.0, door.y0 + 0.08, zc + 0.05]], [-0.3, 1, 0]);
      const yh = srd - 0.78;
      stick('timber', [0.35, yh, zc], [-1.25, yh, zc], 0.2, 0.24);
      put('iron', new THREE.CylinderGeometry(0.13, 0.13, 0.06, 14).rotateX(Math.PI / 2), at(-1.05, yh - 0.3, zc));
      M.iron.box(-1.12, -0.98, yh - 0.25, yh - 0.12, zc - 0.04, zc + 0.04);
      stick('rope', [-1.18, yh - 0.3, zc], [-1.18, door.y0 + 0.35, zc], 0.025);
      M.iron.box(-1.21, -1.15, door.y0 + 0.08, door.y0 + 0.35, zc - 0.03, zc + 0.03);
    });
    // its ends and its back: boarded over the plinth, framed, a hatch at the back of each stall
    for (const [A, B, n, hatch] of [[[S.x0, S.z0], [S.x0, S.z1], [-1, 0], false], [[S.x1, S.z0], [S.x1, S.z1], [1, 0], false], [[S.x0, S.z1], [S.x1, S.z1], [0, 1], true]]) {
      side(A, B, n, (L, zOf) => {
        const holes = hatch ? S.stalls.map((x) => ({ z: zOf([x, S.z1]), w: 0.6, y0: 1.7, spring: 2.25, kind: 'flat', depth: 0.1 })) : [];
        face({ L, y0: DEEP, y1: S.e, out: 'boards', holes, reveal: 'timber' });
        M.stone.box(-0.06, 0, -0.1, 0.55, 0, L, 'xYzZ');
        beam(0, 0.65, L, 0.65, 0.2); beam(0, S.e - 0.1, L, S.e - 0.1, 0.2); beam(0, S.loft + 0.1, L, S.loft + 0.1, 0.18);
        for (const z of [0.13, L - 0.13, ...(hatch ? [3, 6, 9].map((x) => zOf([S.x0 + x, 0])) : [L / 2])]) beam(z, 0.55, z, S.e - 0.1, 0.24);
        for (const h of holes) { beam(h.z - h.w / 2 - 0.12, h.y0 - 0.08, h.z + h.w / 2 + 0.12, h.y0 - 0.08, 0.14); beam(h.z - h.w / 2 - 0.12, h.spring + 0.08, h.z + h.w / 2 + 0.12, h.spring + 0.08, 0.14); }
      });
    }
    let stableRoofInfo;
    kit.at({ x: S.x0, z: S.z0 }, () => {
      stableRoofInfo = dormerRoof({ L: S.x1 - S.x0, D: S.z1 - S.z0, e: S.e, pitch: S.pitch, over: 0.45, gable: [0.15, 0.35], ends: [true, true],
        endKind: 'boards', roofMat: stableRoof, cheek: 'boards', dormers: [{ x0: sm.x0 - S.x0, x1: sm.x1 - S.x0, h: sm.h, pitch: S.pitch, over: 0.25, front: 0.3 }] });
    });
    // the stalls inside: straw on the floor, the loft's boards on joists over them, partitions of boards between them,
    // the back and the ends boarded inside, a manger along the back with hay in it, a rack of hay over it
    {
      const xa = 9.0, xb = S.x1 - 0.12, za = S.z0 + 0.12, zb = S.z1 - 0.12, L = S.loft;
      M.hay.box(xa, xb, -0.05, 0.05, za, zb, 'Y');
      M.wood.box(xa, xb, L, L + 0.04, za, zb, 'y');
      for (let x = xa + 0.4; x < xb - 0.2; x += 0.75) M.timber.box(x - 0.08, x + 0.08, L - 0.2, L, za, zb, 'xXy');
      M.boards.box(xa, xb, -0.1, L, zb, zb + 0.02, 'z');
      M.boards.box(xb, xb + 0.02, -0.1, L, za, zb, 'x');
      M.boards.box(xa - 0.02, xa, -0.1, L, za, zb, 'X');
      for (const x of [12, 15]) {
        M.boards.box(x - 0.04, x + 0.04, 0.05, 1.8, za, zb, 'xX');
        M.timber.box(x - 0.08, x + 0.08, 0.05, L, za, za + 0.16, 'xXZ');
        M.timber.box(x - 0.07, x + 0.07, 1.8, 1.9, za + 0.16, zb, 'xXyY');
        solid(x - 0.2, x + 0.2, za, zb, (u, v, o) => o.push([SD, 1.9, 'wood']));
      }
      for (const c of S.stalls) {
        M.wood.box(c - 1.2, c + 1.2, 0.05, 1.0, zb - 0.6, zb, 'zxXY');
        M.hay.box(c - 1.15, c + 1.15, 0.96, 1.03, zb - 0.55, zb - 0.03, 'Y');
        solid(c - 1.2, c + 1.2, zb - 0.6, zb, (u, v, o) => o.push([SD, 1.03, 'wood']));
        M.wood.box(c - 1.1, c + 1.1, 2.48, 2.56, zb - 0.06, zb, 'zyY');
        M.wood.box(c - 1.1, c + 1.1, 1.38, 1.44, zb - 0.56, zb - 0.5, 'zZyY');
        for (let x = c - 1.02; x <= c + 1.02; x += 0.17) stick('wood', [x, 1.44, zb - 0.53], [x, 2.48, zb - 0.03], 0.03, 0.03);
        poly('hay', [[c - 1.05, 1.46, zb - 0.45], [c + 1.05, 1.46, zb - 0.45], [c + 1.05, 2.45, zb - 0.02], [c - 1.05, 2.45, zb - 0.02]], [0, 0.4, -1]);
      }
      spots.stable = [13.5, 0.03, 17.4];
    }

    // ======== where she meets the inn: the front range (its walls, the doors, the carriage way, the taproom's floor and
    // ceiling, the jetties, the roof), the wing (the open room; the gallery over the walk; the roof), the stable
    solid(0, W, -j, D, (u, v, o) => {
      const top = roofTop(u, v);
      if (v < 0) { o.push([G - 0.02, top, 'roof']); return; }
      const wall = u < t || u > W - t || v < t || v > D - t || (u > I.hall && u < way.x0);
      if (wall) {
        const fr = v < t, bk = v > D - t;
        if (fr && Math.abs(u - I.door.x) < I.door.w / 2) { o.push([SD, F0, 'wood']); o.push([archTop(I.door.w, I.door.spring, 'round', u - I.door.x), top, 'stone']); return; }
        if (bk && Math.abs(u - I.back.x) < I.back.w / 2 + 0.02) { o.push([SD, F0, 'wood']); o.push([archTop(I.back.w, I.back.spring, 'round', Math.min(I.back.w / 2, Math.abs(u - I.back.x))), top, 'stone']); return; }
        if ((fr || bk) && Math.abs(u - wc) < way.w / 2) { o.push([archTop(way.w, way.spring, 'round', u - wc), top, 'stone']); return; }
        o.push([SD, top, 'stone']); return;
      }
      if (u < I.hall) o.push([SD, F0, 'wood']);
      o.push([G, top, 'roof']);
    });
    solid(-0.45, Wg.gallery + 0.45, z0w, z1w + 0.35, (u, v, o) => {
      const top = wingTop(u);
      if (v > z1w || u < 0 || u > Wg.gallery) { o.push([top - 0.35, top, 'roof']); return; }
      if (u <= gx) {
        // (the room's air a cell's width inside its walls of timber, so the floor map has them wherever its columns fall)
        if (u > 0.4 && u < gx - 0.4 && v > 14.25 && v < z1w - 0.4) { o.push([SD, G, 'wood']); o.push([6.42, top, 'roof']); return; }
        if (u >= gx - 0.4 && Math.abs(v - Wg.doors[1]) < 0.62) { o.push([SD, G, 'wood']); o.push([G + 2.15, top, 'roof']); return; }
        o.push([SD, top, 'stone']); return;
      }
      o.push([G - 0.34, G, 'wood']); o.push([gTop + (u - gx) / (Wg.gallery - gx) * (gE - 0.4 - gTop), top, 'roof']);
    });
    solid(S.x0, S.x1, S.z0, S.z1, (u, v, o) => {
      const top = stableRoofInfo.top(u - S.x0, v - S.z0);
      const wall = u < S.x0 + 0.25 || u > S.x1 - 0.25 || v < S.z0 + 0.25 || v > S.z1 - 0.25;
      if (wall) {
        if (v < S.z0 + 0.25 && S.stalls.some((c) => Math.abs(u - c) < 0.95)) { o.push([2.6, top, 'wood']); return; }
        o.push([SD, top, 'wood']); return;
      }
      if (u < 9.0) { o.push([SD, top, 'wood']); return; }
      o.push([S.loft, top, 'wood']);
    });

    return { W, lot: I.lot, floor: F0, ridge, eave: e, lamps, spots, paved: [[way.x0, way.x1, 0, D], [gx, I.yardWall, D, S.z0]] };
  }

  return { inn, dormerRoof };
}
