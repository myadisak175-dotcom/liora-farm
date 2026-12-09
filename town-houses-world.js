// town-houses-world.js
// The house system's lineup (town-houses.html): what town-houses-kit.js makes, to look at and walk among before it builds
// the town's streets. The user, 10 Dec 2026: the houses so far all one box ("ปัญหาเรื่องแพทเทิร์นสิ่งปลูกสร้างทำไงดี");
// she chose "ระบบประกอบบ้านไม่ซ้ำ", and to see a row of the new houses first, as in her second picture (a kit's houses
// stood side by side).
//
//   const world = await createHousesWorld({ onStep })
//   world.level, world.object, world.places (the first is where she starts), world.floorMap, world.specs
//   PLAN: the sizes (m)
//
// THE PLAN (three.js metres: x east, z south, y up; the ground level at 0): a paved street along x. On its north side the
// lineup: ten houses standing free, gaps between them, each a different recipe of the kit (an outside stair, a lean-to,
// half-hips where it chose them), small yards before them. On its south side a row: houses side by side along the street
// as a town builds them, each chosen to differ from its neighbour (its height or its roof, its framing, its plaster, its
// roof's stuff), the row's two ends shown.

import * as THREE from 'three';
import { createCaveLevel } from './cave-level.js';
import { createWallKit } from './town-wall-kit.js';
import { createCastleKit } from './castle-kit.js';
import { createHouseKit } from './town-houses-kit.js';

export const PLAN = {
  cell: 0.4, sky: 300,
  map: { x0: -26, x1: 156, z0: -34, z1: 34 },
  street: { z0: -4.5, z1: 4.5 },
  show: { front: -6.8, gap: 4.6, sizes: [[8.5, 10.5], [6.6, 9.5], [10.2, 12], [7.4, 10], [9.4, 11.5], [6.2, 9], [8.8, 11], [7.0, 9.5], [10.6, 12], [7.8, 10.5]] },
  row: { front: 4.5, x0: 0, x1: 128, D: [9, 12.5] },
  seed: 23,
};
const P = PLAN, NONE = -32768, DEEP = -40;

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

function buildHouses(kit, houses) {
  const r = rng(P.seed), specs = { show: [], row: [] };
  // the lineup: free-standing, its fronts facing the street (south): each house's frame turned half round
  let x = 0, prev = null;
  for (const [L, D] of P.show.sizes) {
    const s = houses.recipe(r, { L, D, detached: true, prev, ends: [true, true] });
    kit.at({ x: x + L, y: 0, z: P.show.front, yaw: Math.PI }, () => { s.out = houses.house(s); });
    specs.show.push({ ...s, at: [x, P.show.front] });
    prev = s; x += L + P.show.gap;
  }
  // the row across the street: side by side, facing north onto it
  prev = null; x = P.row.x0;
  while (P.row.x1 - x > 0.1) {
    let L = 5.6 + r() * 4.2;
    if (P.row.x1 - x - L < 5.6) L = P.row.x1 - x;
    const D = P.row.D[0] + r() * (P.row.D[1] - P.row.D[0]);
    const ends = [Math.abs(x - P.row.x0) < 0.01, Math.abs(x + L - P.row.x1) < 0.01];
    const s = houses.recipe(r, { L, D, detached: false, prev, ends });
    kit.at({ x, y: 0, z: P.row.front, yaw: 0 }, () => { s.out = houses.house(s); });
    specs.row.push({ ...s, at: [x, P.row.front] });
    prev = s; x += L;
  }
  return specs;
}

// ---- the floor map (cave-level.js, THE FLOOR MAP): flat ground, the street paved, the houses' solids on it
const STEPS = ['stone', 'earth', 'grass', 'sand', 'wood'];
function bakeFloorMap(solids) {
  const c = P.cell, x0 = P.map.x0 + c / 2, z0 = P.map.z0 + c / 2;
  const nx = Math.floor((P.map.x1 - P.map.x0) / c), nz = Math.floor((P.map.z1 - P.map.z0) / c), n = nx * nz;
  const Bn = 8, bx = Math.ceil((P.map.x1 - P.map.x0) / Bn), bz = Math.ceil((P.map.z1 - P.map.z0) / Bn), bins = Array.from({ length: bx * bz }, () => []);
  for (const q of solids) {
    const i0 = Math.max(0, Math.floor((q.box[0] - P.map.x0) / Bn)), i1 = Math.min(bx - 1, Math.floor((q.box[1] - P.map.x0) / Bn));
    const j0 = Math.max(0, Math.floor((q.box[2] - P.map.z0) / Bn)), j1 = Math.min(bz - 1, Math.floor((q.box[3] - P.map.z0) / Bn));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) bins[i * bz + j].push(q);
  }
  const cols = new Array(n), out = [];
  let K = 1;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = x0 + i * c, z = z0 + j * c;
    out.length = 0;
    out.push([DEEP, 0, z > P.street.z0 && z < P.street.z1 ? 'stone' : 'grass']);
    for (const q of bins[Math.floor((x - P.map.x0) / Bn) * bz + Math.floor((z - P.map.z0) / Bn)]) {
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
  const fl = new Int16Array(K * n).fill(NONE), ce = new Int16Array(K * n).fill(NONE), paint = new Uint8Array(K * n * 4), step = new Uint8Array(K * n);
  const kinds = { stone: 0, paving: 0, roof: 0, earth: 1, grass: 2, sand: 3, wood: 4 };
  for (let k = 0; k < n; k++) cols[k].forEach(([f, top, what], s) => {
    const q = s * n + k;
    fl[q] = Math.round(f * 100); ce[q] = Math.round(Math.min(top, 320) * 100);
    step[q] = kinds[what] === undefined ? 0 : kinds[what];
  });
  return { nx, nz, x0, z0, cell: c, layers: K, fl, ce, paint, step, steps: STEPS };
}

// ---- the ground seen: grass, the street's paving, out to the haze
function buildGround(kit) {
  kit.M.paving.box(P.map.x0 - 20, P.map.x1 + 20, -0.2, 0, P.street.z0, P.street.z1, 'Y');
  const g = new THREE.PlaneGeometry(900, 700, 90, 70);
  g.rotateX(-Math.PI / 2); g.translate(65, 0, 0);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), cc = new THREE.Color(), grass = new THREE.Color(0x8db568);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), far = Math.max(0, Math.abs(z) - 60);
    p.setY(i, -0.012 - (Math.abs(z) < 8 ? 0.08 : 0) + Math.min(24, far * far * 0.0009));
    const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
    cc.copy(grass).multiplyScalar(0.94 + 0.1 * (h - Math.floor(h)));
    col.set([cc.r, cc.g, cc.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.name = 'ground'; m.receiveShadow = true;
  return m;
}

export async function createHousesWorld({ onStep = async () => {} } = {}) {
  await onStep('ประกอบบ้าน');
  const kit = createWallKit(), castle = createCastleKit(kit), houses = createHouseKit(kit, castle);
  const specs = buildHouses(kit, houses);
  const ground = buildGround(kit);
  await onStep('ทางเดินของ Vivi');
  const floorMap = bakeFloorMap(kit.solids);
  const yaw = (dx, dz) => Math.atan2(dx, dz);
  const s4 = specs.show[4], r6 = specs.row[Math.min(6, specs.row.length - 1)];
  const stairHouse = specs.show.find((s) => s.stairAt >= 0);
  const places = [
    { name: '🏘 ต้นถนน มองไปตามแถวบ้าน', x: -14, z: 0.4, heading: yaw(1, -0.06), y: 0, pitch: -0.12 },
    { name: '🏠 แถวบ้าน 10 หลัง', x: s4.at[0] + s4.L / 2, z: 3.6, heading: yaw(0, -1), y: 0, pitch: -0.2 },
    { name: '🧱 ใต้ชั้นยื่น', x: r6.at[0] + r6.L / 2, z: P.row.front - 0.3, heading: yaw(1, 0), y: 0, pitch: -0.05 },
    { name: '⛰ ปลายถนน มองย้อนกลับ', x: P.row.x1 + 12, z: -0.4, heading: yaw(-1, 0.05), y: 0, pitch: -0.1 },
  ];
  if (stairHouse) {
    const sx = stairHouse.stairAt === 0 ? stairHouse.at[0] + stairHouse.L + 0.6 : stairHouse.at[0] - 0.6;      // (its frame turned: its x 0 at the lineup's east; the stair 1 m wide, 10 cm off the wall)
    places.push({ name: '🪜 บันไดนอกบ้าน', x: sx, z: P.show.front - 0.2, heading: yaw(0, -1), y: 0, pitch: -0.05 });
  }
  const level = createCaveLevel({ floorMap, colliders: kit.colliders.slice(), trunks: [], crowns: [], layout: { spawn: { x: places[0].x, z: places[0].z, yaw: places[0].heading, y: 0 }, places } });
  level.farDrop = 30;
  await onStep('หลังคาและโครงไม้');
  const object = new THREE.Group();
  object.add(ground, kit.object());
  return { level, object, places, floorMap, kit, specs };
}
