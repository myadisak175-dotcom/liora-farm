// town-alleys-world.js
// The hill quarter's trial (town-alleys.html): the half-timbered town stepping up a slope, to explore. The user, 10 Dec
// 2026, choosing the next set of pieces: "ซอกตรอกขั้นบันได" (retaining walls, stairs, arches over the alleys, houses
// stepping down the slope, many ways through), for her town: "ใหญ่มาก ซอก ตรอก เดิน สำรวจได้หลากหลาย".
//
// ONE PLAN, two readings, as the town wall's and the castle's: what she plays on (a floor map read by cave-level.js:
// her run, the steps, climbing any wall and roof to its top, jumps and falls, the alleys under the rooms that bridge
// them: several floors over one spot) and what is seen (the kits' stones, timber and tiles, one draw a material).
//
//   const world = await createAlleysWorld({ onStep })
//   world.level, world.object, world.places (the first is where she starts), world.floorMap
//   PLAN, groundAt(x, z): the sizes (m) and the land
//
// THE PLAN (three.js metres: x east, z south, y up): a slope facing south in five levels 6 m apart (y 0 at its foot,
// 24 at its top), each held by a retaining wall along x (PLAN.walls: the line between a level and the next up, north of
// it). On each level a row of houses 12 m deep, its fronts facing south onto the lane below it, its backs on the wall's
// line: the houses are built into the slope, their stone walls up to the lane behind, a back door onto it. A lane 6 m
// wide along each level. Ways up: the grand stair (6 m wide, x -3..3) through every row; alleys 3 m wide with steps in
// each row, some under a room bridging them; at the rows' ends, steps along the retaining wall's face. At the foot, a
// paved square with the well; round the quarter, the same levels carry on as terraced gardens.

import * as THREE from 'three';
import { createCaveLevel } from './cave-level.js';
import { createWallKit } from './town-wall-kit.js';
import { createCastleKit } from './castle-kit.js';
import { createAlleyKit } from './town-alleys-kit.js';

export const PLAN = {
  cell: 0.4, sky: 300,
  map: { x0: -64, x1: 64, z0: -58, z1: 62 },
  rise: 6,                                                      // m between two levels
  walls: [22, 4, -14, -32],                                     // z of each retaining wall: level i south of it, i + 1 north
  row: 12, lane: 6,                                             // m: a row of houses deep, a lane wide
  ends: [-48, 48],                                              // the rows' ends (x)
  grand: { x0: -3, w: 6 },                                      // the grand stair, through rows 0..3
  alleys: [                                                     // each row's alleys (3 m): their west side; bridge: a room over it
    [{ x: 17 }, { x: -27, bridge: true }],
    [{ x: -38 }, { x: 27, bridge: true }],
    [{ x: -16, bridge: true }, { x: 33 }],
    [{ x: 12 }, { x: -32, bridge: true }],
  ],
  wallStairs: ['east', 'west', 'east', 'west'],                 // along each wall at the rows' ends, from the level below
  top: { front: -38, back: -50 },                               // the top row, on level ground behind the top lane
  square: { z0: 40, z1: 60 },                                   // the paved square at the foot
  well: { x: 6, z: 50 },
  seed: 7,
};
const P = PLAN, NONE = -32768, DEEP = -40;
const levelAt = (z) => { for (let i = 0; i < P.walls.length; i++) if (z > P.walls[i]) return i * P.rise; return P.walls.length * P.rise; };
export function groundAt(x, z) { return levelAt(z); }

// a seeded run of numbers (the houses' sizes, colours, doors: the same quarter every time)
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const pick = (r, list) => list[Math.floor(r() * list.length) % list.length];

// ---- the quarter: every piece of it into the kits
function buildQuarter(kit, castle, alleys) {
  const r = rng(P.seed), Y = (i) => i * P.rise;
  const PLASTERS = ['plaster', 'plaster', 'plasterButter', 'plasterPeach', 'plasterMint', 'plaster'];
  const ROOFS = ['tileRed', 'tileRed', 'tileOrange', 'tileOchre', 'tileBrown', 'slate'];
  const SHUTTERS = [null, 'shutterRed', 'shutterBlue', 'shutterGreen', 'shutterYellow', null];
  const placed = { houses: [], stairs: [], bridges: [] };
  // a row's houses between its gaps: frontages of 6.5..9.5 m to fill each stretch
  const row = (i, zFront, depth, back, gaps) => {
    const cuts = [[P.ends[0], P.ends[0]], ...gaps.slice().sort((a, b) => a[0] - b[0]), [P.ends[1], P.ends[1]]];
    for (let g = 0; g + 1 < cuts.length; g++) {
      const a = cuts[g][1], b = cuts[g + 1][0];
      let x = b;                                                         // (from the stretch's east end westward)
      while (x - a > 0.1) {
        let L = pick(r, [6.5, 7.5, 8.5, 9.5]);
        if (x - a - L < 5.5) L = x - a;                                  // (the last takes what is left)
        const gableFront = r() < 0.4, plaster = pick(r, PLASTERS), roof = pick(r, ROOFS), shutters = pick(r, SHUTTERS);
        const door = 1.4 + r() * (L - 2.8), backDoor = back > 0 ? 1.2 + r() * (L - 2.4) : null, chimney = r() < 0.5 ? 1.5 + r() * (L - 3) : null;
        const ends = [Math.abs(x - b) < 0.01, Math.abs(x - L - a) < 0.01];   // (local x 0 is its east end: the stretch's own ends show)
        kit.at({ x, y: Y(i), z: zFront, yaw: Math.PI }, () => {
          alleys.house({ L, D: depth, ground: 3.2, back, storeys: [2.8, 2.8], pitch: gableFront ? 55 : 50, gableFront, plaster, roof, shutters, door, backDoor, ends,
            chimney: chimney === null ? null : gableFront ? Math.min(depth - 2, Math.max(2, depth * 0.6)) : chimney });
        });
        placed.houses.push({ x0: x - L, x1: x, z0: zFront - depth, z1: zFront, y: Y(i), gableFront, L, D: depth });
        x -= L;
      }
    }
  };
  // rows 0..3: built into the slope, each with the grand stair and its alleys through it
  for (let i = 0; i < 4; i++) {
    const zw = P.walls[i], zf = zw + P.row;
    const gaps = [[P.grand.x0, P.grand.x0 + P.grand.w], ...P.alleys[i].map((a) => [a.x, a.x + 3])];
    row(i, zf, P.row, P.rise, gaps);
    // the grand stair and the alleys' steps: from the lane below up to the lane above, a landing half way
    for (const [x0, w] of [[P.grand.x0, P.grand.w], ...P.alleys[i].map((a) => [a.x, 3])]) {
      kit.at({ x: x0, y: Y(i), z: zf, yaw: Math.PI / 2 }, () => alleys.stairs({ run: P.row, rise: P.rise, w, landing: 2 }));
      placed.stairs.push({ x0, x1: x0 + w, z0: zw, z1: zf, y: Y(i) });
    }
    // the rooms over the bridged alleys: over their foot, level with the houses' top storey
    for (const a of P.alleys[i]) if (a.bridge) {
      kit.at({ x: a.x + 3, y: Y(i), z: zf, yaw: Math.PI }, () => alleys.bridgeRoom({ w: 3, d: 2.6, y0: 6.0, storeys: [2.8], plaster: pick(r, PLASTERS), roof: pick(r, ROOFS), spring: 3.9 }));
      placed.bridges.push({ x: a.x, z: zf, y: Y(i) });
    }
    // the steps along the wall at the row's end, from the yard up to the lane above
    const east = P.wallStairs[i] === 'east';
    if (east) kit.at({ x: P.ends[1] + 2, y: Y(i), z: zw }, () => alleys.stairs({ run: 12, rise: P.rise, w: 2.6, landing: 0, right: 'parapet' }));
    else kit.at({ x: P.ends[0] - 2, y: Y(i), z: zw + 2.6, yaw: Math.PI }, () => alleys.stairs({ run: 12, rise: P.rise, w: 2.6, landing: 0, left: 'parapet' }));
  }
  // the top row, on level ground behind the top lane
  row(4, P.top.front, P.top.front - P.top.back, 0, []);
  // the retaining walls: their faces all along (behind the houses they stand in the houses' backs: unseen); a parapet on
  // them in the yards at the rows' ends, where the lane above has open air before it, but not over the steps along it
  for (let i = 0; i < 4; i++) {
    const zw = P.walls[i], east = P.wallStairs[i] === 'east', X0 = P.map.x0 - 6, X1 = P.map.x1 + 6;
    const lo = east ? P.ends[0] - 0.1 : P.ends[0] - 14.6, hi = east ? P.ends[1] + 14.6 : P.ends[1] + 0.1;      // (no parapet between: houses, steps; 10 cm short of a house's corner)
    for (const [a, b, parapet] of [[X0, lo, true], [lo, hi, false], [hi, X1, true]]) {
      if (b > a) kit.run([a, zw], [b, zw], Y(i), (L) => alleys.retaining({ L, h: P.rise, parapet }));
    }
  }
  // the square at the foot: paved, the well in it
  const S = P.square;
  kit.M.paving.box(P.ends[0] - 4, P.ends[1] + 4, -0.2, 0.03, S.z0, S.z1, 'Y');
  kit.at({ x: P.well.x, y: 0.03, z: P.well.z }, () => castle.well());
  return placed;
}

// ---- the floor map (cave-level.js, THE FLOOR MAP)
const PAINT = { grass: [0, 0, 200, 0], earth: [220, 0, 0, 0], stone: [0, 0, 0, 150], roof: [0, 0, 0, 150], wood: [0, 0, 0, 150], paving: [0, 0, 0, 150] };
function bakeFloorMap(kit) {
  const c = P.cell, x0 = P.map.x0 + c / 2, z0 = P.map.z0 + c / 2;
  const nx = Math.floor((P.map.x1 - P.map.x0) / c), nz = Math.floor((P.map.z1 - P.map.z0) / c), n = nx * nz;
  const B = 8, bx = Math.ceil((P.map.x1 - P.map.x0) / B), bz = Math.ceil((P.map.z1 - P.map.z0) / B), bins = Array.from({ length: bx * bz }, () => []);
  for (const q of kit.solids) {
    const i0 = Math.max(0, Math.floor((q.box[0] - P.map.x0) / B)), i1 = Math.min(bx - 1, Math.floor((q.box[1] - P.map.x0) / B));
    const j0 = Math.max(0, Math.floor((q.box[2] - P.map.z0) / B)), j1 = Math.min(bz - 1, Math.floor((q.box[3] - P.map.z0) / B));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) bins[i * bz + j].push(q);
  }
  const cols = new Array(n), out = [];
  let K = 1;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = x0 + i * c, z = z0 + j * c, g = groundAt(x, z);
    out.length = 0;
    out.push([DEEP, g, z > P.square.z0 && z < P.square.z1 ? 'paving' : Math.abs(x) > P.ends[1] + 0.5 ? 'grass' : 'earth']);
    for (const q of bins[Math.floor((x - P.map.x0) / B) * bz + Math.floor((z - P.map.z0) / B)]) {
      if (x >= q.box[0] && x <= q.box[1] && z >= q.box[2] && z <= q.box[3]) q.at(x, z, out);
    }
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

// ---- the land seen: the levels, out to the haze as terraced gardens (each step a steep bank of grass where no wall
// faces it; inside the quarter the walls' faces stand in front of it: the bank lies behind each wall's line)
function landMesh(X0, X1, Z0, Z1, s, sink) {
  const g = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, Math.round((X1 - X0) / s), Math.round((Z1 - Z0) / s));
  g.rotateX(-Math.PI / 2); g.translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), cc = new THREE.Color();
  const grass = new THREE.Color(0x8db568), earth = new THREE.Color(0xb59b74), hash = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let y = levelAt(z + 0.001);                                          // (on a wall's line: the level below it)
    if (z < -60) y += Math.min(30, (-60 - z) * 0.35);                    // (the hill going on up behind)
    if (z > P.square.z0 && z < P.square.z1 && Math.abs(x) < P.ends[1] + 4) y -= 0.05;
    if (sink && Math.abs(x) < 79 && z > -69 && z < 69) y -= 1.5;          // (under the fine land: out of sight)
    p.setY(i, y - 0.01);
    const inQuarter = Math.abs(x) < P.ends[1] + 0.5 && z > -50 && z < P.square.z0;
    cc.copy(inQuarter ? earth : grass).multiplyScalar(0.93 + 0.12 * hash(Math.floor(x / 3), Math.floor(z / 3)));
    col.set([cc.r, cc.g, cc.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
function buildLand() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), group = new THREE.Group();
  for (const [g, name] of [[landMesh(-80, 80, -70, 70, 1, false), 'land'], [landMesh(-220, 220, -180, 180, 4, true), 'land-far']]) {
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = name; mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

export async function createAlleysWorld({ onStep = async () => {} } = {}) {
  await onStep('บ้านบนเนิน');
  const kit = createWallKit(), castle = createCastleKit(kit), alleys = createAlleyKit(kit, castle);
  const placed = buildQuarter(kit, castle, alleys);
  await onStep('ทางเดินของ Vivi');
  const floorMap = bakeFloorMap(kit);
  const yaw = (dx, dz) => Math.atan2(dx, dz);
  const b0 = P.alleys[0].find((a) => a.bridge), roofHouse = placed.houses.find((h) => h.y === 2 * P.rise && !h.gableFront && h.x0 > 0) || placed.houses[0];
  const roofTop = roofHouse.y + 8.8 + (roofHouse.D / 2) * Math.tan(50 * Math.PI / 180);
  const places = [
    { name: '🏘 ลานล่าง มองขึ้นเนิน', x: 0, z: 55, heading: yaw(0, -1), y: 0.03, pitch: -0.18 },
    { name: '🪜 ตีนบันไดใหญ่', x: 0, z: 37.5, heading: yaw(0, -1), y: 0 },
    { name: '⛩ ใต้ห้องคร่อมตรอก', x: b0.x + 1.5, z: P.walls[0] + P.row + 3.5, heading: yaw(0, -1), y: 0 },
    { name: '🧱 บันไดเลียบกำแพง', x: P.ends[1] + 6, z: P.walls[0] + 1.3, heading: yaw(1, 0), y: 1.8, pitch: 0.3 },
    { name: '🛤 ตรอกชั้นกลาง', x: -22, z: P.walls[1] - 3, heading: yaw(1, 0), y: 2 * P.rise },
    { name: '🌄 บนสุด มองลงบันไดใหญ่', x: 0, z: P.walls[3] - 1.2, heading: yaw(0, 1), y: 4 * P.rise, pitch: 0.32 },
    { name: '🏠 บนหลังคา', x: (roofHouse.x0 + roofHouse.x1) / 2, z: (roofHouse.z0 + roofHouse.z1) / 2, heading: yaw(-1, 0), y: roofTop, pitch: 0.3 },
  ];
  const level = createCaveLevel({
    floorMap, colliders: kit.colliders.slice(), trunks: [], crowns: [],
    layout: { spawn: { x: places[0].x, z: places[0].z, yaw: places[0].heading, y: places[0].y }, places },
  });
  level.farDrop = 30;                                                     // (off the top row's roofs to the lane below them)
  await onStep('หลังคาและกำแพง');
  const object = new THREE.Group();
  object.add(buildLand(), kit.object());
  return { level, object, places, floorMap, kit, placed };
}
