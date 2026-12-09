// town-wall-world.js
// The town wall's trial (town-wall.html): a stretch of the town's wall on the half-timbered town's west side, to play on.
// The user, 10 Dec 2026: "กำแพง อยาก ให้ ปีน ได้ กระโดด ลง จากกำแพงได้ ทีป้อม อาวุธอย่างปืน ใหญ่ เผื่อไว้เล่นเกมส์ ป้องกัน
// เมือง จาก มอน สแตมบีด ไว้ เดิน ชม บรรยากาศเมืองได้": a wall she climbs, walks along over the town and jumps down from,
// towers with cannons, a field before it for a stampede to come over one day. Tried first in plain blocks ("ชอบ"); then,
// in stone (town-wall-kit.js), as she chose: "กำแพงหินของจริง", the walk open all along ("เปิดโล่งตลอดแนว"), no stairs
// ("อา บรรได ออก ก็ ได้ นะ มัน ปีนได้แล้ว"), 25 m high ("อยาก ให้กำแพง สูง กว่านี้ สัก 25 เมตร"), cannons of iron on
// wooden carriages.
//
// ONE PLAN, two readings: what she plays on (a floor map, read by cave-level.js as a room of the caves' kit is: her run,
// climbing any face to its top, her jumps and falls, the gate's passage under the wall walk: two floors over one spot) and
// what is seen (the wall kit's stones, one draw a material). The town's houses (town-backdrop.js) stand on their own lots,
// solid to her (not to be climbed: this trial is the wall's).
//
//   const world = await createTownWallWorld({ town })      town: loadTownBackdrop(...) or null
//   world.level       for createPlayer (cave-level.js: heightAt, standAt, footing, ceilAt, cameraReach, places ...)
//   world.object      the wall, the cannons and the ground (add to the scene)
//   world.places      [{ name, x, z, heading, y }]: the first is where she starts
//   PLAN, groundAt(x, z): the sizes (m) and the land
//   addTownWall(kit)  the wall's stones, its towers and cannons into a wall kit (town-wall-kit.js): the castle's page
//                     (castle-world.js) shows the town wall far off with it
//
// THE PLAN (three.js metres: x east, z south, y up; the town's ground is y 0; assets/town's houses stand where they stand):
//   the wall along the town's west side, its walk 25 m up and 4 m wide, 5 m thick with its parapet; its base battered
//   1.6 m out over its lowest 6 m, a cordon where the batter ends; an open parapet 1 m thick on the field side: merlons
//   1.8 m over the walk, embrasures 1.0 m; nothing on the town side (she may hop off into the town).
//   The gate where the high street goes out: a round arch 6 m wide and 9 m high, the walk over it; a round tower either
//   side of it outside. A round tower at each end. Every tower 33 m, its top a platform for cannons inside a ring of
//   merlons, an embrasure facing the field; cannons on every tower and along the walk. No stairs: she climbs.
//   West of the wall the field falls away 3 m, open, for what may come over it.

import * as THREE from 'three';
import { createCaveLevel } from './cave-level.js';
import { createWallKit, towerRing } from './town-wall-kit.js';

export const PLAN = {
  cell: 0.4,                                                    // m between the floor map's columns
  sky: 300,                                                     // m: the open air's top
  map: { x0: -112, x1: 52, z0: -56, z1: 54 },
  field: { from: -58.2, to: -77.4, low: -3.0 },                 // the ground falls from the batter's foot to low at x = to
  wall: { outer: -56.6, inner: -51.6, z0: -40.8, z1: 38.8, walk: 25.0, parapet: 1.0, talus: 1.6, talusTop: 6.0 },
  merlon: { high: 1.8, low: 1.0, len: 1.6, gap: 0.8 },          // over the walk: a merlon, then an embrasure, along it
  gate: { z0: 6.2, z1: 12.2, spring: 6.0, mouth: 1.0 },         // a round arch 6 m wide springing at 6 m: 9 m at its crown; the batter cut back 1 m either side
  towers: [
    { name: 'north', x: -54.1, z: -40.8, r: 6.0, top: 33.0 },
    { name: 'south', x: -54.1, z: 38.8, r: 6.0, top: 33.0 },
    { name: 'gate-north', x: -60.6, z: -0.4, r: 4.6, top: 33.0 },
    { name: 'gate-south', x: -60.6, z: 18.8, r: 4.6, top: 33.0 },
  ],
  // the trodden ways (earth underfoot): the town's streets (assets/town/town_layout.json), the strip inside the wall, the
  // road out through the gate and over the field
  ways: [
    [-112, -51.6, 6.2, 12.2], [-51.6, 48, 7.0, 11.4], [-48, 48, -15.65, -10.65], [-48, -45.6, -15.65, 11.4], [45.6, 48, -15.65, 11.4],
    [-51.6, -48, -46, 46],
  ],
};
const P = PLAN, W = P.wall, M = P.merlon, G = P.gate;
const NONE = -32768;
const DEEP = -40;                                               // m: what is under everything

export function groundAt(x, z) {
  const F = P.field;
  if (x >= F.from) return 0;
  const t = Math.min(1, (F.from - x) / (F.from - F.to));
  return F.low * t * t * (3 - 2 * t);
}
const onWay = (x, z) => P.ways.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1);
// each tower's ring of merlons turned so that an embrasure faces the field (west: angle PI, from +x toward +z)
const ringOf = (t) => { const R = towerRing(t.r, M); return { ...R, phase: Math.PI - R.m - (R.a - R.m) / 2 }; };
// each tower's batter goes down to the lowest ground round its foot
const footOf = (t) => {
  let low = 0;
  const rr = t.r + W.talus * 1.5;
  for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; low = Math.min(low, groundAt(t.x + Math.cos(a) * rr, t.z + Math.sin(a) * rr)); }
  return low - 0.1;
};

// ---- the plan's solids at a spot: [bottom, top, what its top is ('grass' | 'earth' | 'stone' | 'house')]
const inGate = (z) => z > G.z0 && z < G.z1;
const archTop = (z) => { const r = (G.z1 - G.z0) / 2, c = (G.z0 + G.z1) / 2, d = z - c; return G.spring + Math.sqrt(Math.max(0, r * r - d * d)); };
const merlonAt = (s) => ((s % (M.len + M.gap)) + (M.len + M.gap)) % (M.len + M.gap) < M.len;      // s: metres along
function solidsAt(x, z, houses) {
  const g = groundAt(x, z), out = [[DEEP, g, onWay(x, z) ? 'earth' : 'grass']];
  if (z > W.z0 && z < W.z1) {
    if (x > W.outer - W.talus && x <= W.outer && !(z > G.z0 - G.mouth && z < G.z1 + G.mouth)) out.push([DEEP, W.talusTop * (x - (W.outer - W.talus)) / W.talus, 'stone']);     // the batter
    if (x > W.outer && x < W.inner) {
      const top = x < W.outer + W.parapet ? W.walk + (merlonAt(z - W.z0) ? M.high : M.low) : W.walk;
      out.push(inGate(z) ? [archTop(z), top, 'stone'] : [DEEP, top, 'stone']);       // (over the gate's passage: from its arch)
    }
  }
  for (const t of P.towers) {
    const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz);
    if (d >= t.r + W.talus * 3) continue;
    if (d > t.r) { out.push([DEEP, W.talusTop * (1 - (d - t.r) / W.talus), 'stone']); continue; }        // its batter
    let top = t.top;
    if (d > t.r - W.parapet) {
      const R = t.ring, u = (((Math.atan2(dz, dx) - R.phase) % R.a) + R.a) % R.a;
      top += u < R.m ? M.high : M.low;
    }
    out.push([DEEP, top, 'stone']);
  }
  for (const h of houses) {
    if (h.rects.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1)) out.push([DEEP, h.ridge, 'house']);
  }
  return out;
}
const PAINT = { grass: [0, 0, 200, 0], earth: [220, 0, 0, 0], stone: [0, 0, 0, 150], house: [0, 0, 0, 255] };

// ---- the floor map: each column's spans of air, from the lowest up (cave-level.js, THE FLOOR MAP)
function bakeFloorMap(houses) {
  const c = P.cell, x0 = P.map.x0 + c / 2, z0 = P.map.z0 + c / 2;       // (columns at the cells' middles: a 0.4 m plan's faces fall between two)
  const nx = Math.floor((P.map.x1 - P.map.x0) / c), nz = Math.floor((P.map.z1 - P.map.z0) / c), n = nx * nz;
  const cols = new Array(n);
  let K = 1;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const s = solidsAt(x0 + i * c, z0 + j * c, houses).sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const q of s) {
      const last = merged[merged.length - 1];
      if (last && q[0] <= last[1] + 1.0) {                                  // (touching, or less than a metre of air between: one)
        if (q[1] > last[1]) { last[1] = q[1]; last[2] = q[2]; }
      } else merged.push(q.slice());
    }
    const spans = merged.map((m, a) => [m[1], a + 1 < merged.length ? merged[a + 1][0] : P.sky, m[2]]);
    cols[i * nz + j] = spans;
    if (spans.length > K) K = spans.length;
  }
  const fl = new Int16Array(K * n).fill(NONE), ce = new Int16Array(K * n).fill(NONE), paint = new Uint8Array(K * n * 4);
  for (let k = 0; k < n; k++) cols[k].forEach(([f, top, what], s) => {
    const q = s * n + k;
    fl[q] = Math.round(f * 100); ce[q] = Math.round(top * 100);
    paint.set(PAINT[what], q * 4);
  });
  return { nx, nz, x0, z0, cell: c, layers: K, fl, ce, paint };
}

// ---- the cannons: along the walk in embrasures, and on every tower's platform facing the field
function cannonsOf() {
  const out = [], step = M.len + M.gap;
  for (const k of [5, 10, 15, 25, 28]) out.push({ x: W.outer + W.parapet + 1.0, y: W.walk, z: W.z0 + M.len + M.gap / 2 + k * step, yaw: -Math.PI / 2 });
  for (const t of P.towers) {
    const big = t.r > 5, at = big ? 3.4 : 2.0, a = t.ring.a;
    for (const phi of big ? [Math.PI, Math.PI - 2 * a, Math.PI + 2 * a] : [Math.PI]) {
      out.push({ x: t.x + Math.cos(phi) * at, y: t.top, z: t.z + Math.sin(phi) * at, yaw: Math.atan2(Math.cos(phi), Math.sin(phi)) });
    }
  }
  return out;
}

// the land: the town's flat ground and the field falling away, grass and the trodden ways, out to the haze
function buildGround() {
  const g = new THREE.PlaneGeometry(460, 420, 184, 168);
  g.rotateX(-Math.PI / 2); g.translate(-70, 0, 0);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  const grass = new THREE.Color(0x8db568), earth = new THREE.Color(0xb59b74);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, groundAt(x, z) - 0.02);
    c.copy(onWay(x, z) ? earth : grass);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'ground'; mesh.receiveShadow = true;
  return mesh;
}

// the wall's stones, its towers, its cannons, into a kit
export function addTownWall(kit) {
  for (const t of P.towers) { t.ring = ringOf(t); t.foot = footOf(t); }
  kit.wall({ ...W, merlon: M, gate: G });
  for (const t of P.towers) kit.tower({ x: t.x, z: t.z, r: t.r, top: t.top, foot: t.foot, talus: W.talus, talusTop: W.talusTop, walk: W.walk, parapet: W.parapet, merlon: M, phase: t.ring.phase });
  const cannons = cannonsOf();
  for (const c of cannons) kit.cannon(c);
  return cannons;
}

export async function createTownWallWorld({ town = null } = {}) {
  for (const t of P.towers) { t.ring = ringOf(t); t.foot = footOf(t); }
  const houses = town ? town.footprints : [];
  const floorMap = bakeFloorMap(houses);
  const yaw = (dx, dz) => Math.atan2(dx, dz);
  const [N, S, , GS] = P.towers;
  const places = [
    { name: '🏘 ในเมือง ถนนใหญ่', x: -38, z: 9.2, heading: yaw(-1, 0), y: 0 },
    { name: '🚪 หน้าประตูเมือง (นอกเมือง)', x: -96, z: 9.2, heading: yaw(1, 0), y: groundAt(-96, 9.2) },
    { name: '🧗 ตีนกำแพง ลองปีน', x: -59.4, z: 26.4, heading: yaw(1, 0), y: groundAt(-59.4, 26.4) },
    { name: '🧱 บนกำแพง', x: -53.2, z: 26.0, heading: yaw(0, -1), y: W.walk },
    { name: '💣 ป้อมปืนใหญ่ หอคอยใต้', x: S.x - 1.4, z: S.z, heading: yaw(-1, 0), y: S.top },
    { name: '💣 ป้อมปืนใหญ่ หอคอยเหนือ', x: N.x - 1.4, z: N.z, heading: yaw(-1, 0), y: N.top },
    { name: '🏰 บนหอประตูเมือง', x: GS.x - 0.4, z: GS.z, heading: yaw(-1, 0), y: GS.top },
  ];
  const cannons = cannonsOf();
  const colliders = cannons.map((c) => [c.x, c.z, 0.8, c.y - 0.1, c.y + 1.4]);
  const level = createCaveLevel({
    floorMap, colliders, trunks: [], crowns: [],
    layout: { spawn: { x: places[0].x, z: places[0].z, yaw: places[0].heading, y: places[0].y }, places },
  });
  // the wall is 25 m high and the field below it falls 3 m: she may jump down off it ("กระโดด ลง จากกำแพงได้"), a drop the
  // game itself never has (player-moves.js stops her at the brink of anything over 20 m, and fetches her back from a fall
  // of 27): 28 m at the player's own height, 35 m at Vivi's
  level.farDrop = 28;
  // what is seen: the wall kit's stones, to the same plan
  const kit = createWallKit();
  addTownWall(kit);
  const object = new THREE.Group();
  object.add(buildGround(), kit.object());
  if (town) object.add(town.object);
  return { level, object, places, floorMap, cannons };
}
