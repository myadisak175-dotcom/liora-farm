// castle-world.js
// The castle's trial (castle.html): a great castle on a rock east of the half-timbered town, to explore. The user, 10 Dec
// 2026: "ปราสาท ขอ แบบ ยิ่งใหญ่ เลย นะ โซนปราสาท ก็ สำรวจได้ มี โบสถ์ มี อะไรก็ว่าไป", the plan she was sent: a rock 30 m
// high east of the town, a road up it in three legs from the end of the high street, its faces all to be climbed; the
// castle's outer walls with round towers under pointed roofs, its gate facing the town, the towers on the town's side
// for cannons; a great church, its spire the tallest of the castle, to walk into, its windows of stained glass; the inner
// ward on a higher rock up a ramp to its own gate, the palace (a stone base, timber-framed storeys) and the keep, 40 m,
// turrets at its corners, the whole town seen from its top; barracks and stables, a well.
//
// ONE PLAN, two readings, as the town wall's (town-wall-world.js): what she plays on (a floor map, read by cave-level.js:
// her run, climbing any face to its top, her jumps and falls, under the church's roof and through the gates: several
// floors over one spot) and what is seen (the wall kit's and the castle kit's stones, one draw a material). Every piece
// of the kits says where it is solid (kit.solid); the land is a function of its own (groundAt), the same for both.
// The land here is a stand-in: Gemini is making the world's heightmaps (the user, 10 Dec 2026: "ตอนนี้ Gemini กำลัง ทำ
// hightmap อยู่นะ"); the castle stands on its rock's two levels (PLAN.ward, PLAN.inner) and can be set on whatever land
// gives it those.
//
//   const world = await createCastleWorld({ town })      town: loadTownBackdrop(...) or null
//   world.level       for createPlayer (cave-level.js)
//   world.object      the castle, the hill and the land, the town wall far off (add to the scene; the town apart)
//   world.places      [{ name, x, z, heading, y }]: the first is where she starts
//   PLAN, groundAt(x, z): the sizes (m) and the land
//
// THE PLAN (three.js metres: x east, z south, y up; the town's ground is y 0 and its houses stand where they stand, its
// high street along z 9.2 out to x 48):
//   the rock: its top (the outer ward) at 30, the inner ward's rock on it at 38. Its west face toward the town in three
//   shelves, a road on each (7 m wide, a parapet on its open side): north along the foot from the high street's end, back
//   south half way up, north again under the walls to the gate's terrace; its other faces sheer.
//   The outer walls (walk 14 m over the ward, 4 m thick, merlons on the outside) round x 96..204, z -52..52 (their outer
//   faces); on the west the gate (6 m, its arch 8 m high) between two towers, and five towers for cannons; round towers
//   under cones of slate on the other three sides.
//   The church in the ward's north-west, its axis east and west: its tower 11 m square, 34 m to the walk round its spire,
//   the spire 32 m more (96 m over the town: the castle's tallest); a nave of five bays, an apse.
//   The inner ward x 152..192, z -30..30 on its rock: its walls (walk 12 m), its gate tower on the west at the top of a
//   ramp up from the ward's south side; the palace along its south side (a stone base 10 m, two storeys of timber framing,
//   turrets at its outer corners, its face down to the outer ward); the keep, 16 m square and 40 m high, a turret at each
//   corner of its top.
//   Barracks and stables along the south wall, the well in the middle of the ward.

import * as THREE from 'three';
import { createCaveLevel } from './cave-level.js';
import { createWallKit, towerRing } from './town-wall-kit.js';
import { createCastleKit } from './castle-kit.js';
import { addTownWall, groundAt as townGroundAt } from './town-wall-world.js';

export const PLAN = {
  cell: 0.4,                                                    // m between the floor map's columns
  sky: 300,
  map: { x0: 16, x1: 226, z0: -72, z1: 72 },                    // her part of the world: the town's east end to the rock's far side
  ward: 30, inner: 38,                                          // the outer ward's ground, the inner ward's (m over the town's)
  road: {
    legs: [                                                     // each shelf x0..x1, rising from (za, ya) to (zb, yb)
      { x0: 56, x1: 63, za: 9.2, ya: 0.25, zb: -50, yb: 10 },
      { x0: 68, x1: 75, za: -50, ya: 10, zb: 50, yb: 20 },
      { x0: 79, x1: 86, za: 50, ya: 20, zb: -2, yb: 30 },
    ],
    bends: [{ x0: 56, x1: 75, z0: -58, z1: -50, y: 10 }, { x0: 68, x1: 86, z0: 50, z1: 58, y: 20 }],
    terrace: { x0: 78, x1: 96, z0: -32, z1: -2 },               // before the gate, at the ward's height
    approach: { x0: 44, x1: 58, z0: 7.0, z1: 11.4 },            // from the high street's end to the road's foot
  },
  outer: { x0: 96, x1: 204, z0: -52, z1: 52, thick: 4, walk: 14, parapet: 1.0, talus: 1.2, talusTop: 4 },
  gate: { z: -16, w: 6, spring: 5, mouth: 1 },
  merlon: { high: 1.8, low: 1.0, len: 1.6, gap: 0.8 },
  cannonTowers: [                                               // on the town's side: platforms for cannons
    { x: 98, z: -50, r: 6.5 }, { x: 98, z: 50, r: 6.5 }, { x: 92, z: -25.6, r: 4.6 }, { x: 92, z: -6.4, r: 4.6 }, { x: 93, z: 22, r: 5 },
  ],
  coneTowers: [                                                 // on the other sides: roofs of slate
    { x: 128, z: -52, r: 5 }, { x: 166, z: -52, r: 5 }, { x: 128, z: 52, r: 5 }, { x: 166, z: 52, r: 5 },
    { x: 202, z: -50, r: 6.5 }, { x: 202, z: 50, r: 6.5 }, { x: 204, z: 0, r: 5.5 },
  ],
  towerTop: 20,                                                 // m over the ward: the outer towers' platforms and wall heads
  innerWard: { x0: 152, x1: 192, z0: -30, z1: 30, thick: 3, walk: 12, parapet: 0.8 },
  innerTowers: [{ x: 153.5, z: -28.5, r: 4.2 }, { x: 190.5, z: -28.5, r: 4.2 }],
  gateTower: { x: 157, z: -3, s: 5, top: 15 },
  ramp: { x: 146, z: 44, len: 42, w: 5.6, landing: 10 },        // from the ward's south side north up to the inner gate, along its wall
  church: { x: 108, z: -35 },
  keep: { x: 178, z: -16, s: 8, top: 40 },
  palace: { x: 152, z: 17, L: 40, D: 13 },
  barracks: { x: 104, z: 36, L: 24, D: 10 },
  stables: { x: 128.1, z: 37, L: 14, D: 9 },
  well: { x: 124, z: 6 },
  // the trodden ways in the outer ward: [x0, z0, x1, z1, half-width]
  ways: [[100, -16, 124, -16, 1.8], [106, -16, 106, -35, 1.5], [124, -16, 124, 6, 1.8], [124, 6, 147, 47, 1.8], [124, 6, 112, 33, 1.5], [124, 6, 150, -10, 1.5]],
};
const P = PLAN, NONE = -32768, DEEP = -40;

// ---- the land: a stand-in rock (see the header)
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, z) => {
  const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
};
const rough = (x, z) => noise(x * 0.21, z * 0.21) * 0.6 + noise(x * 0.53 + 7, z * 0.53 - 3) * 0.3 + noise(x * 1.3, z * 1.3) * 0.1 - 0.5;
// a drop of rock d m down from an edge, in beds: steeper faces and narrow ledges every 3 m or so, as rock is laid
const bedded = (d, x, z) => d - 0.46 * Math.sin(2 * Math.PI * (d / 3.1 + noise(x * 0.05, z * 0.05)));
const sdBox = (x, z, x0, x1, z0, z1) => {
  const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1);
  return dx > 0 || dz > 0 ? Math.hypot(dx, dz) : -Math.min(x - x0, x1 - x, z - z0, z1 - z);
};
const O = P.outer, BERM = 1.6;
const outerTowers = () => [...P.cannonTowers, ...P.coneTowers];
// the top of the rock: inside the walls' feet and a berm round them, a bulge round each tower, the gate's terrace
function sdPlateau(x, z) {
  let d = sdBox(x, z, O.x0 - O.talus - BERM, O.x1 + O.talus + BERM, O.z0 - O.talus - BERM, O.z1 + O.talus + BERM);
  for (const t of outerTowers()) d = Math.min(d, Math.hypot(x - t.x, z - t.z) - (t.r + O.talus + BERM));
  const T = P.road.terrace;
  return Math.min(d, sdBox(x, z, T.x0, T.x1, T.z0, T.z1));
}
const I = P.innerWard;
const REV = { berm: 0.4, batter: 1.0 };                         // the inner ward's platform: faced with a battered wall of stone
function sdInner(x, z) {
  let d = sdBox(x, z, I.x0 - REV.berm, I.x1 + REV.berm, I.z0 - REV.berm, I.z1 - 1.8);     // (its south edge inside the palace's foot)
  for (const t of P.innerTowers) d = Math.min(d, Math.hypot(x - t.x, z - t.z) - (t.r + 0.4));
  const R = P.ramp;                                                        // (the ramp's landing, level with the gate)
  return Math.min(d, sdBox(x, z, R.x, I.x0, R.z - R.len - R.landing, R.z - R.len));
}
// the plateau's west edge along z: where its slope up from the shelves ends
function plateauWest(z) {
  let lo = 60, hi = 120;
  for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (sdPlateau(m, z) <= 0) hi = m; else lo = m; }
  return hi;
}
const westCache = new Map();
const westAt = (z) => { const k = Math.round(z * 4); let v = westCache.get(k); if (v === undefined) westCache.set(k, (v = plateauWest(k / 4))); return v; };
const legY = (L, z) => L.ya + (L.yb - L.ya) * (z - L.za) / (L.zb - L.za);
const inZ = (L, z) => z >= Math.min(L.za, L.zb) && z <= Math.max(L.za, L.zb);
// the west face along x at one z: the meadow, the shelves (flat across), steep rock between them, up to the rock's top
// edge (past it, the rock's top: the plateau's own). Its points depend on z alone: kept for each z asked
const profiles = new Map();
function profilePoints(z, withFirst) {
  const key = Math.round(z * 100) * 2 + (withFirst ? 1 : 0);
  let pts = profiles.get(key);
  if (pts) return pts;
  const R = P.road, shelves = [];
  for (const [i, L] of R.legs.entries()) if ((i > 0 || withFirst) && inZ(L, z)) shelves.push([L.x0, L.x1, legY(L, z)]);
  for (const b of R.bends) if (z >= b.z0 && z <= b.z1) shelves.push([b.x0, b.x1, b.y]);
  shelves.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const q of shelves) { const l = merged[merged.length - 1]; if (l && q[0] <= l[1]) l[1] = Math.max(l[1], q[1]); else merged.push(q.slice()); }
  pts = [];
  const first = merged[0];
  pts.push([first ? first[0] - Math.max(1.5, first[2] / 2.2) : 52, 0, false]);
  for (const [a, b, y] of merged) pts.push([a, y, false], [b, y, true]);
  const T = R.terrace, xp = z >= T.z0 && z <= T.z1 ? T.x0 : westAt(z);
  pts.push([Math.max(xp, pts[pts.length - 1][0] + 2), P.ward, false]);
  profiles.set(key, pts);
  return pts;
}
function profile(x, z, withFirst = true) {
  const pts = profilePoints(z, withFirst);
  if (x <= pts[0][0]) return { h: 0, shelf: false };
  for (let i = 1; i < pts.length; i++) {
    const [xa, ya] = pts[i - 1], [xb, yb, flat] = pts[i];
    if (x <= xb) {
      const t = (x - xa) / Math.max(1e-6, xb - xa), h = ya + (yb - ya) * t;
      if (flat) return { h, shelf: true };
      const steep = Math.abs(yb - ya) / Math.max(1e-6, xb - xa), lo = Math.min(ya, yb), hi = Math.max(ya, yb), edge = Math.min(t, 1 - t) * (xb - xa);
      const hb = steep > 0.7 ? lo + Math.max(0, Math.min(hi - lo, bedded(h - lo, x, z))) : h;
      return { h: hb + rough(x, z) * Math.min(1.8, steep * 0.6) * Math.min(1, edge / 1.5), shelf: false };
    }
  }
  return { h: -Infinity, shelf: false };
}
function westFace(x, z) {
  if (x < 44 || x > 120) return { h: -Infinity, shelf: false };
  const zc = Math.max(-58, Math.min(58, z)), past = Math.abs(z - zc);
  let r = profile(x, zc);
  const L1 = P.road.legs[0];                                               // (the first shelf fades out south of its foot)
  if (zc > L1.za && zc < L1.za + 6 && x >= L1.x0 - 4 && x <= L1.x1 + 2) {
    const w = 1 - (zc - L1.za) / 6, ws = w * w * (3 - 2 * w), a = profile(x, L1.za), b = profile(x, zc, false);
    if (b.h > a.h) r = { h: b.h + (a.h - b.h) * ws, shelf: false };
  }
  return past > 0 ? { h: r.h - past * 3.2 + rough(x, z) * 1.2, shelf: false } : r;
}
// the land's height and what is on it ('grass', 'earth', 'rock', 'cobble')
export function groundAt(x, z) {
  if (x < 40) return townGroundAt(x, z);
  const w = westFace(x, z);
  const sp0 = sdPlateau(x, z), sp = sp0 > 0.4 ? sp0 + Math.min(1, (sp0 - 0.4) / 2) * rough(x * 0.45, z * 0.45) * 3 : sp0;      // (the rock's edge not a line)
  const plat = sp > 0 ? P.ward - Math.max(0, bedded(sp * 2.4, x, z)) + rough(x * 1.3, z * 1.3) * Math.min(1.8, sp * 0.4) : P.ward;
  const si = sdInner(x, z), inner = P.inner - Math.max(0, si) * 10;       // (its face: the revetment's masonry, buildCastle)
  return Math.max(0, w.h, plat, inner);
}
// what is on the land at (x, z), its height h there and its slope (from the next spots' heights)
function groundKind(x, z, h, slope) {
  if (slope > 0.9) return 'rock';
  if (Math.abs(h - P.inner) < 0.05 && sdInner(x, z) < 0) return 'cobble';
  const R = P.road;
  if (x >= 40 && x <= 58 && z > R.approach.z0 && z < R.approach.z1 && h < 1) return 'earth';
  for (const L of R.legs) if (x > L.x0 - 0.2 && x < L.x1 + 0.2 && inZ(L, z)) return 'earth';
  for (const b of R.bends) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return 'earth';
  const T = R.terrace;
  if (x > T.x0 && x < O.x0 && z > T.z0 && z < T.z1) return 'earth';
  if (Math.abs(h - P.ward) < 0.05) for (const [x0, z0, x1, z1, hw] of P.ways) {
    const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / l2));
    if (Math.hypot(x - x0 - dx * t, z - z0 - dz * t) < hw) return 'earth';
  }
  return 'grass';
}

// the land's heights over a grid (x0 + i s, z0 + j s), and what is on it (its slope from the grid's own neighbours)
function landGrid(x0, z0, nx, nz, s) {
  const h = new Float32Array(nx * nz), kind = new Array(nx * nz);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) h[i * nz + j] = groundAt(x0 + i * s, z0 + j * s);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const k = i * nz + j, a = h[Math.max(0, i - 1) * nz + j], b = h[Math.min(nx - 1, i + 1) * nz + j], c = h[i * nz + Math.max(0, j - 1)], d = h[i * nz + Math.min(nz - 1, j + 1)];
    kind[k] = groundKind(x0 + i * s, z0 + j * s, h[k], Math.hypot(b - a, d - c) / (2 * s));
  }
  return { h, kind };
}

// ---- the castle: every piece of it, into the kits (what is seen and what she meets)
export function buildCastle(kit, castle, { towerDoors = false, sideOpenings = null } = {}) {      // (exported since town-city-world.js, 10 Dec 2026: the castle on the metropolis's crag)
  const M = P.merlon, W = O.walk, Y = P.ward;
  // the outer walls: each side a run from corner to corner (its outside on the right), the gate in the west.
  // When towerDoors is set (town-city.html's walkable wall loop), split runs cleanly around outer towers and leave parapet openings where city walls join.
  const runs = [[[O.x0, O.z0], [O.x0, O.z1]], [[O.x0, O.z1], [O.x1, O.z1]], [[O.x1, O.z1], [O.x1, O.z0]], [[O.x1, O.z0], [O.x0, O.z0]]];
  const outerDoorsOf = new Map();
  if (!towerDoors) {
    runs.forEach(([A, B], i) => kit.run(A, B, Y, () => {
      const L = Math.hypot(B[0] - A[0], B[1] - A[1]), g = P.gate;
      const gate = i === 0 ? { z0: g.z - A[1] - g.w / 2, z1: g.z - A[1] + g.w / 2, spring: g.spring, mouth: g.mouth } : null;
      kit.wall({ outer: 0, inner: O.thick, z0: 0, z1: L, walk: W, talus: O.talus, talusTop: O.talusTop, parapet: O.parapet, merlon: M, gate });
    }));
  } else {
    const allOuter = [...P.cannonTowers, ...P.coneTowers];
    const openBySide = [sideOpenings && sideOpenings.south, sideOpenings && sideOpenings.east, sideOpenings && sideOpenings.north, sideOpenings && sideOpenings.west];
    const walkOff = (O.parapet + O.thick) / 2;
    runs.forEach(([A, B], i) => {
      const dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
      const nx = uz, nz = -ux;                                   // inward toward walk (right of run direction)
      const onRun = [];
      for (const t of allOuter) {
        const s = (t.x - A[0]) * ux + (t.z - A[1]) * uz;
        const off = (t.x - A[0]) * nx + (t.z - A[1]) * nz;
        if (s > -3 && s < L + 3 && off >= -0.5 && off < O.thick + 0.5) onRun.push({ t, s, off });
      }
      onRun.sort((p, q) => p.s - q.s);
      const segments = [], towerOpenings = openBySide[i] ? openBySide[i].slice() : [];
      for (let k = 0; k + 1 < onRun.length; k++) {
        const p = onRun[k], q = onRun[k + 1];
        const cut = (item) => (item.off < 1 ? Math.max(2.6, item.t.r - 1.55) : Math.sqrt(Math.max(1, item.t.r * item.t.r - 4)) - 0.55);
        const za = p.s + cut(p), zb = q.s - cut(q);
        if (zb > za + 1) segments.push([za, zb]);
        if (p.off < 1) towerOpenings.push([za - 0.05, p.s + p.t.r + 0.15]);
        if (q.off < 1) towerOpenings.push([q.s - q.t.r - 0.15, zb + 0.05]);
        const listA = outerDoorsOf.get(p.t) || [], listB = outerDoorsOf.get(q.t) || [];
        const targetOutX = p.s + Math.max(p.t.r, cut(p) + 0.6), targetInX = q.s - Math.max(q.t.r, cut(q) + 0.6);
        const wmxA = A[0] + ux * targetOutX + nx * walkOff, wmzA = A[1] + uz * targetOutX + nz * walkOff;
        const wmxB = A[0] + ux * targetInX + nx * walkOff, wmzB = A[1] + uz * targetInX + nz * walkOff;
        listA.push({ angle: Math.atan2(wmzA - p.t.z, wmxA - p.t.x), y: W, w: 2.5, spring: 2.4 });
        listB.push({ angle: Math.atan2(wmzB - q.t.z, wmxB - q.t.x), y: W, w: 2.5, spring: 2.4 });
        outerDoorsOf.set(p.t, listA); outerDoorsOf.set(q.t, listB);
      }
      const openings = towerOpenings.length ? towerOpenings : null;
      kit.run(A, B, Y, () => {
        const g = P.gate;
        for (const [za, zb] of segments) {
          const gateGz = g.z - A[1];
          const gate = i === 0 && gateGz > za + 3 && gateGz < zb - 3 ? { z0: gateGz - g.w / 2, z1: gateGz + g.w / 2, spring: g.spring, mouth: g.mouth } : null;
          kit.wall({ outer: 0, inner: O.thick, z0: za, z1: zb, walk: W, talus: O.talus, talusTop: O.talusTop, parapet: O.parapet, merlon: M, gate, openings, caps: true });
        }
      });
    });
  }
  // the towers: for cannons on the town's side, roofed on the others
  const cannons = [];
  kit.at({ y: Y }, () => {
    for (const t of P.cannonTowers) {
      const R = towerRing(t.r, M), phase = Math.PI - R.m - (R.a - R.m) / 2;          // (an embrasure facing the town, west)
      kit.tower({ x: t.x, z: t.z, r: t.r, top: P.towerTop, foot: 0, talus: O.talus, talusTop: O.talusTop, walk: W, parapet: O.parapet, merlon: M, phase, doors: outerDoorsOf.get(t) || null });
      const big = t.r > 5.5, at = t.r - 3.0;
      for (const phi of big ? [Math.PI - 2 * R.a, Math.PI, Math.PI + 2 * R.a] : [Math.PI]) {
        const c = { x: t.x + Math.cos(phi) * at, y: P.towerTop, z: t.z + Math.sin(phi) * at, yaw: Math.atan2(Math.cos(phi), Math.sin(phi)) };
        kit.cannon(c); cannons.push(c);
      }
    }
    for (const t of P.coneTowers) {
      const drum = t.r - 2.0, R = towerRing(t.r, M);
      kit.tower({ x: t.x, z: t.z, r: t.r, top: P.towerTop, foot: 0, talus: O.talus, talusTop: O.talusTop, walk: W, parapet: O.parapet, merlon: M,
        phase: R.a * 0.25, roof: { h: (drum + 0.4) * 2.4, over: 0.4, drum, lift: 2.6 }, doors: outerDoorsOf.get(t) || null });
    }
  });
  // the inner ward: its walls on their rock (no batter), its towers, its gate tower at the ramp's top
  const IY = P.inner, IW = { walk: I.walk, talus: 0, talusTop: 0, parapet: I.parapet, merlon: M };
  const G = P.gateTower;
  const iruns = [
    [[I.x0, I.z0], [I.x0, G.z - G.s]], [[I.x0, G.z + G.s], [I.x0, P.palace.z - 0.06]],      // (just short of the palace's front: its beams stand 5 cm proud)
    [[I.x1, P.palace.z - 0.06], [I.x1, I.z0]], [[I.x1, I.z0], [I.x0, I.z0]],
  ];
  for (const [A, B] of iruns) kit.run(A, B, IY, () => {
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    kit.wall({ outer: 0, inner: I.thick, z0: 0, z1: L, ...IW });
  });
  kit.at({ y: IY }, () => {
    for (const t of P.innerTowers) {
      const drum = t.r - 1.9;
      kit.tower({ x: t.x, z: t.z, r: t.r, top: 19, foot: Y - IY, talus: 0, talusTop: 0, walk: I.walk, parapet: 1.0, merlon: M, roof: { h: (drum + 0.35) * 2.4, over: 0.35, drum, lift: 2.4 } });
    }
  });
  // the platform's revetment: a battered face of stone from the outer ward up to the inner ward, a coping along its top
  const xw = I.x0 - REV.berm, xe = I.x1 + REV.berm, zn = I.z0 - REV.berm, zs = P.palace.z + P.palace.D;
  for (const [A, B] of [[[xw, zn], [xw, zs]], [[xe, zn], [xw, zn]], [[xe, zs], [xe, zn]]]) kit.run(A, B, Y, (L) => {
    const h = IY - Y, b = REV.batter, sl = Math.hypot(b, h);
    kit.M.stone.rect([-b, 0, 0], [0, 0, 1], [b / sl, h / sl, 0], L, sl, 0, 0);
    kit.M.stone.box(-b, 0, kit.DEEP, 0, 0, L, 'x');
    kit.M.dressing.box(-0.12, REV.berm, h - 0.04, h + 0.12, 0, L, 'xXyYzZ');
  });
  kit.at({ x: G.x, y: IY, z: G.z }, () => castle.squareTower({ s: G.s, top: G.top, strings: [I.walk - 0.6], passage: { w: 4, spring: 4.2 }, parapet: 1.0, merlon: M,
    windows: [{ face: 0, z: 5, w: 0.9, y0: 8.4, spring: 9.6 }, { face: 2, z: 5, w: 0.9, y0: 8.4, spring: 9.6 }] }));
  // the ramp up to it
  const R = P.ramp;
  kit.at({ x: R.x, y: Y, z: R.z, yaw: Math.PI / 2 }, () => castle.ramp({ len: R.len, rise: IY - Y, w: R.w, landing: R.landing }));
  // the keep
  const K = P.keep;
  kit.at({ x: K.x, y: IY, z: K.z }, () => castle.squareTower({
    s: K.s, top: K.top, talus: 1.4, talusTop: 6, strings: [16, 28], parapet: 0.9, merlon: M,
    bartizan: { r: 2.2, low: 3.2, up: 2.6, h: 6.5 },
    windows: [
      ...[0, 1, 2, 3].flatMap((f) => [{ face: f, z: K.s, w: 1.0, y0: 10, spring: 11.6 }, { face: f, z: K.s - 3.4, w: 0.9, y0: 20, spring: 21.4 }, { face: f, z: K.s + 3.4, w: 0.9, y0: 20, spring: 21.4 }, { face: f, z: K.s, w: 1.2, y0: 31, spring: 32.8 }]),
    ],
    door: { face: 1, w: 2.2, spring: 2.8 },
  }));
  // the palace: its front on the inner ward, its back on the rock's edge, down to the outer ward
  const Pa = P.palace;
  kit.at({ x: Pa.x, y: IY, z: Pa.z }, () => castle.building({
    L: Pa.L, D: Pa.D, base: 10, floors: [3.3, 3.3], pitch: 55, over: 0.5, foot: -(IY - Y),
    windows: [
      ...[5, 11, 17, 23, 29, 35].flatMap((x) => [{ face: 0, x, w: 1.3, y0: 2.6, spring: 4.8 }, { face: 0, x, w: 1.3, y0: 6.4, spring: 8.6 }, { face: 1, x, w: 1.3, y0: 6.4, spring: 8.6 }]),
      ...[5, 11, 17, 23, 29, 35].map((x) => ({ face: 1, x, w: 1.1, y0: -3.2, spring: -1.4 })),
    ],
    doors: [{ face: 0, x: 20, w: 2.4, spring: 2.6 }],
    turrets: [{ x: 0, z: Pa.D, r: 2.4, low: 7.2, top: 18.8, h: 7.2 }, { x: Pa.L, z: Pa.D, r: 2.4, low: 7.2, top: 18.8, h: 7.2 }],
    chimneys: [{ x: 9, z: Pa.D / 2 + 2.2 }, { x: 31, z: Pa.D / 2 + 2.2 }],
  }));
  // the church
  const C = P.church;
  let church = null;
  kit.at({ x: C.x, y: Y, z: C.z }, () => { church = castle.church({}); });
  // the barracks and the stables along the south wall, the well
  const B = P.barracks, S = P.stables;
  kit.at({ x: B.x, y: Y, z: B.z }, () => castle.building({
    L: B.L, D: B.D, base: 4.2, floors: [3.0], pitch: 52, gable: 0.3,
    windows: [4, 9, 14, 19].map((x) => ({ face: 0, x, w: 1.1, y0: 1.4, spring: 3.0 })),
    doors: [{ face: 0, x: 11.5, w: 1.8, spring: 2.2 }, { face: 2, x: 5, w: 1.6, spring: 2.1 }],
    chimneys: [{ x: 6, z: B.D / 2 + 1.5 }],
  }));
  kit.at({ x: S.x, y: Y, z: S.z }, () => castle.building({
    L: S.L, D: S.D, base: 4.6, floors: [], pitch: 45, gable: 0.3, ends: [false, true], endKind: 'stone',
    doors: [2.4, 7, 11.6].map((x) => ({ face: 0, x, w: 2.6, spring: 2.4 })),
  }));
  kit.at({ x: P.well.x, y: Y, z: P.well.z }, () => castle.well());
  return { cannons, church };
}

// ---- the road's parapets: low walls along each shelf's open side
function buildParapets(kit) {
  const M = kit.M, SD = kit.SOLID_DEEP;
  const wallAlong = (x, za, ya, zb, yb) => {                 // a parapet at x (its outer face at x - 0.5), z from za to zb
    const h = 0.95, t = 0.5, n = Math.max(1, Math.ceil(Math.abs(zb - za) / 4));
    for (let i = 0; i < n; i++) {
      const z0 = za + (zb - za) * i / n, z1 = za + (zb - za) * (i + 1) / n, y0 = ya + (yb - ya) * i / n, y1 = ya + (yb - ya) * (i + 1) / n;
      const lo = Math.min(z0, z1), hi = Math.max(z0, z1), yl = z0 < z1 ? y0 : y1, yh = z0 < z1 ? y1 : y0;
      const q = (xx, yA, yB, face) => {                       // a face along z at xx, its top from yA (at lo) to yB (at hi)
        const pts = [[xx, Math.min(yA, yB) - 4, lo], [xx, Math.min(yA, yB) - 4, hi], [xx, yB, hi], [xx, yA, lo]];
        const s = face > 0 ? pts : [pts[1], pts[0], pts[3], pts[2]];
        M.stone.tri(s[0], s[1], s[2], [s[0][2], s[0][1]], [s[1][2], s[1][1]], [s[2][2], s[2][1]]);
        M.stone.tri(s[0], s[2], s[3], [s[0][2], s[0][1]], [s[2][2], s[2][1]], [s[3][2], s[3][1]]);
      };
      q(x - t, yl + h, yh + h, 1); q(x, yl + h, yh + h, -1);
      const top = [[x - t - 0.04, yl + h + 0.1, lo], [x + 0.04, yl + h + 0.1, lo], [x + 0.04, yh + h + 0.1, hi], [x - t - 0.04, yh + h + 0.1, hi]];
      M.dressing.tri(top[0], top[2], top[1], [top[0][0], top[0][2]], [top[2][0], top[2][2]], [top[1][0], top[1][2]]);
      M.dressing.tri(top[0], top[3], top[2], [top[0][0], top[0][2]], [top[3][0], top[3][2]], [top[2][0], top[2][2]]);
      for (const [xx, s] of [[x - t - 0.04, 1], [x + 0.04, -1]]) {
        const a = [xx, yl + h, lo], b = [xx, yh + h, hi], c = [xx, yh + h + 0.1, hi], d = [xx, yl + h + 0.1, lo];
        if (s > 0) { M.dressing.tri(a, c, b, [lo, 0], [hi, 1], [hi, 0]); M.dressing.tri(a, d, c, [lo, 0], [lo, 1], [hi, 1]); }
        else { M.dressing.tri(a, b, c, [lo, 0], [hi, 0], [hi, 1]); M.dressing.tri(a, c, d, [lo, 0], [hi, 1], [lo, 1]); }
      }
    }
    const lo = Math.min(za, zb), hi = Math.max(za, zb), yAt = (z) => ya + (yb - ya) * (z - za) / (zb - za);
    kit.solid(x - t - 0.1, x + 0.1, lo, hi, (u, v, o) => { if (u > x - t && u < x) o.push([SD, yAt(v) + h + 0.1, 'stone']); });
  };
  const [L1, L2, L3] = P.road.legs;
  wallAlong(L1.x0 + 0.5, -10, legY(L1, -10), L1.zb, L1.yb);
  wallAlong(L2.x0 + 0.5, L2.za + 2, legY(L2, L2.za + 2), L2.zb - 2, legY(L2, L2.zb - 2));
  wallAlong(L3.x0 + 0.5, L3.za - 2, legY(L3, L3.za - 2), L3.zb + 4, legY(L3, L3.zb + 4));
}

// ---- the floor map: each column's spans of air, from the lowest up (cave-level.js, THE FLOOR MAP)
const PAINT = { grass: [0, 0, 200, 0], earth: [220, 0, 0, 0], stone: [0, 0, 0, 150], roof: [0, 0, 0, 150], wood: [0, 0, 0, 150], paving: [0, 0, 0, 150], rock: [0, 0, 0, 150], cobble: [0, 0, 0, 150], house: [0, 0, 0, 255] };
function bakeFloorMap(kit, houses) {
  const c = P.cell, x0 = P.map.x0 + c / 2, z0 = P.map.z0 + c / 2;
  const nx = Math.floor((P.map.x1 - P.map.x0) / c), nz = Math.floor((P.map.z1 - P.map.z0) / c), n = nx * nz;
  // (the pieces' solids sorted into 8 m cells, each column asking only its own cell's)
  const B = 8, bx = Math.ceil((P.map.x1 - P.map.x0) / B), bz = Math.ceil((P.map.z1 - P.map.z0) / B), bins = Array.from({ length: bx * bz }, () => []);
  for (const q of kit.solids) {
    const i0 = Math.max(0, Math.floor((q.box[0] - P.map.x0) / B)), i1 = Math.min(bx - 1, Math.floor((q.box[1] - P.map.x0) / B));
    const j0 = Math.max(0, Math.floor((q.box[2] - P.map.z0) / B)), j1 = Math.min(bz - 1, Math.floor((q.box[3] - P.map.z0) / B));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) bins[i * bz + j].push(q);
  }
  const cols = new Array(n), land = landGrid(x0, z0, nx, nz, c);
  let K = 1;
  const out = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = x0 + i * c, z = z0 + j * c, g = land.h[i * nz + j], kind = land.kind[i * nz + j];
    out.length = 0;
    out.push([DEEP, g, kind === 'rock' || kind === 'cobble' ? 'stone' : kind]);
    for (const q of bins[Math.floor((x - P.map.x0) / B) * bz + Math.floor((z - P.map.z0) / B)]) {
      if (x >= q.box[0] && x <= q.box[1] && z >= q.box[2] && z <= q.box[3]) q.at(x, z, out);
    }
    for (const h of houses) if (h.rects.some(([a, b, d, e]) => x > a && x < b && z > d && z < e)) out.push([DEEP, h.ridge, 'house']);
    out.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const q of out) {
      const last = merged[merged.length - 1];
      if (last && q[0] <= last[1] + 1.0) { if (q[1] > last[1]) { last[1] = q[1]; last[2] = q[2]; } }
      else merged.push(q.slice());
    }
    const spans = merged.map((m, a) => [m[1], a + 1 < merged.length ? merged[a + 1][0] : P.sky, m[2]]);
    cols[i * nz + j] = spans;
    if (spans.length > K) K = spans.length;
  }
  const fl = new Int16Array(K * n).fill(NONE), ce = new Int16Array(K * n).fill(NONE), paint = new Uint8Array(K * n * 4);
  for (let k = 0; k < n; k++) cols[k].forEach(([f, top, what], s) => {
    const q = s * n + k;
    fl[q] = Math.round(f * 100); ce[q] = Math.round(Math.min(top, 320) * 100);
    paint.set(PAINT[what] || PAINT.stone, q * 4);
  });
  return { nx, nz, x0, z0, cell: c, layers: K, fl, ce, paint };
}

// ---- what is seen of the land: the hill (fine), and the land round it out to the haze (coarse, with the town's
// streets and the field before the town wall)
const COLORS = { grass: 0x8db568, earth: 0xb59b74, rock: 0x8c8981, cobble: 0xa9a294 };
function buildHill() {
  const x0 = 44, x1 = 232, z0 = -78, z1 = 78, s = 0.8, nx = Math.round((x1 - x0) / s), nz = Math.round((z1 - z0) / s);
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz);
  g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), tint = new THREE.Color();
  const base = Object.fromEntries(Object.entries(COLORS).map(([k, v]) => [k, new THREE.Color(v)]));
  const land = landGrid(x0, z0, nx + 1, nz + 1, s);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), edge = x <= x0 + 1e-3 || x >= x1 - 1e-3 || z <= z0 + 1e-3 || z >= z1 - 1e-3;
    const q = Math.round((x - x0) / s) * (nz + 1) + Math.round((z - z0) / s), h = land.h[q], k = land.kind[q];
    p.setY(i, edge ? Math.min(h, 0) - 0.02 : h);
    c.copy(base[k]);
    if (k === 'rock') {                                        // the rock in its beds, broad patches over them, moss where a ledge holds it
      const band = noise(h * 0.62, x * 0.03 + z * 0.03);
      c.multiplyScalar(0.8 + 0.3 * band + 0.14 * noise(x * 0.13, z * 0.13));
      const a = land.h[Math.max(0, q - (nz + 1))], b = land.h[Math.min(land.h.length - 1, q + (nz + 1))], d0 = land.h[Math.max(0, q - 1)], d1 = land.h[Math.min(land.h.length - 1, q + 1)];
      const sl = Math.hypot(b - a, d1 - d0) / (2 * s);
      tint.setRGB(0.47, 0.56, 0.32);
      c.lerp(tint, Math.max(0, Math.min(0.55, (1.9 - sl) * 0.5)) * (0.6 + 0.4 * noise(x * 0.4, z * 0.4)));
    } else if (k === 'grass') c.multiplyScalar(0.92 + 0.14 * noise(x * 0.08, z * 0.08));
    else c.multiplyScalar(0.95 + 0.08 * noise(x * 0.3, z * 0.3));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.name = 'hill'; mesh.receiveShadow = true; mesh.castShadow = true;
  return mesh;
}
const TOWN_WAYS = [
  [-112, -51.6, 6.2, 12.2], [-51.6, 48, 7.0, 11.4], [-48, 48, -15.65, -10.65], [-48, -45.6, -15.65, 11.4], [45.6, 48, -15.65, 11.4], [-51.6, -48, -46, 46],
];
function buildLand() {
  const g = new THREE.PlaneGeometry(520, 480, 208, 192);
  g.rotateX(-Math.PI / 2); g.translate(40, 0, 0);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  const grass = new THREE.Color(COLORS.grass), earth = new THREE.Color(COLORS.earth);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), under = x > 48 && x < 228 && z > -74 && z < 74;
    p.setY(i, under ? -0.6 : (x < 40 ? townGroundAt(x, z) : 0) - 0.02);
    const way = TOWN_WAYS.some(([a, b, d, e]) => x > a && x < b && z > d && z < e) || (x > 40 && x < 48 && z > 7 && z < 11.4);
    c.copy(way ? earth : grass).multiplyScalar(way ? 1 : 0.92 + 0.14 * noise(x * 0.08, z * 0.08));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'land'; mesh.receiveShadow = true;
  return mesh;
}

export async function createCastleWorld({ town = null, onStep = async () => {} } = {}) {
  await onStep('ปราสาท');
  const kit = createWallKit(), castle = createCastleKit(kit);
  const { cannons } = buildCastle(kit, castle);
  buildParapets(kit);
  await onStep('ทางเดินของ Vivi');
  const houses = town ? town.footprints.filter((h) => h.rects.some(([, b]) => b > P.map.x0)) : [];
  const floorMap = bakeFloorMap(kit, houses);
  const yaw = (dx, dz) => Math.atan2(dx, dz);
  const K = P.keep, C = P.church, R = P.ramp;
  const places = [
    { name: '🌾 ทุ่งหญ้าข้างเมือง มองปราสาท', x: 28, z: -62, heading: yaw(120, 52), y: 0, pitch: -0.2 },
    { name: '🏘 ปลายถนนใหญ่ในเมือง', x: 30, z: 9.2, heading: yaw(1, -0.08), y: 0 },
    { name: '🛤 ตีนเขา ทางขึ้นปราสาท', x: 59.5, z: 6, heading: yaw(0, -1), y: groundAt(59.5, 6) },
    { name: '🚪 หน้าประตูปราสาท', x: 84, z: P.gate.z, heading: yaw(1, 0), y: P.ward },
    { name: '🏰 ลานปราสาท', x: 112, z: -8, heading: yaw(1, 0.2), y: P.ward },
    { name: '⛪ ในโบสถ์', x: C.x + 13, z: C.z, heading: yaw(1, 0), y: P.ward + 0.04 },
    { name: '🔔 ยอดหอระฆังโบสถ์', x: C.x + 1.1, z: C.z + 4.4, heading: yaw(-1, 0.65), y: P.ward + 34, pitch: 0.42 },
    { name: '🧱 บนกำแพงปราสาท', x: O.x0 + 2.6, z: 12, heading: yaw(0, -1), y: P.ward + O.walk },
    { name: '💣 ป้อมปืนใหญ่ หันหาเมือง', x: P.cannonTowers[1].x + 0.8, z: P.cannonTowers[1].z, heading: yaw(-1, 0), y: P.ward + P.towerTop, pitch: 0.3 },
    { name: '🛡 ทางลาดขึ้นประตูชั้นใน', x: R.x + R.w / 2, z: R.z + 2.5, heading: yaw(0, -1), y: P.ward },
    { name: '👑 ลานชั้นใน หน้าตึกวัง', x: 170, z: 4, heading: yaw(0.3, 1), y: P.inner },
    { name: '🗼 ยอดหอคอยใหญ่', x: K.x - K.s + 2.2, z: K.z + 1.5, heading: yaw(-1, 0.1), y: P.inner + K.top, pitch: 0.38 },
  ];
  const colliders = kit.colliders.slice();
  const level = createCaveLevel({
    floorMap, colliders, trunks: [], crowns: [],
    layout: { spawn: { x: places[0].x, z: places[0].z, yaw: places[0].heading, y: places[0].y }, places },
  });
  // the keep is 40 m over the inner ward: she may jump off it to the ward (player-moves.js: 34 m at the player's own
  // height, 42 m at Vivi's), and down off the walls into the ward or onto the road's shelves
  level.farDrop = 34;
  await onStep('หินและหลังคา');
  const far = createWallKit();                                 // the town wall, far off on the town's other side
  addTownWall(far);
  const object = new THREE.Group();
  object.add(buildLand(), buildHill(), kit.object(), far.object());
  return { level, object, places, floorMap, cannons, kit };
}
