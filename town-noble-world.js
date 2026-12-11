// town-noble-world.js
// The Noble Quarter standalone trial world (town-noble.html): showcases district-noble.js front-and-center along a wide
// sunlit aristocratic avenue flanked by patrician town houses and paved side lanes, with the manor's rear fountain garden
// opening north onto green meadow. Uses wallReach camera collision so rooms inside thin manor walls never clip out.
//
//   const world = await createNobleWorld({ onStep });
//   returns { level, object, places, floorMap, kit, noble, lamps, tick, LAMPS };

import * as THREE from 'three';
import { createCaveLevel } from './cave-level.js';
import { createWallKit, LAMPS } from './town-wall-kit.js';
import { createCastleKit } from './castle-kit.js';
import { createHouseKit } from './town-houses-kit.js';
import { createDistrictKit } from './district-kit.js';
import { createNobleKit, NOBLE } from './district-noble.js';

export const PLAN = {
  cell: 0.4, sky: 300,
  map: { x0: -48, x1: 48, z0: -48, z1: 44 },
  manor: { z: -6 },
  lane: 3.4,
  avenue: { x0: -30, x1: 30, z0: -6, z1: 12 },
  street: { x: 3.5, z1: 44 },
  depth: 10.5,
  well: { x: -16.5, z: 3.5 },
  seed: 29,
};
const P = PLAN, NONE = -32768, DEEP = -40;

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const toWorld = ([u, y, v]) => [NOBLE.W / 2 - u, y, P.manor.z - v];
const nobleRect = ([u0, u1, v0, v1]) => [NOBLE.W / 2 - u1, NOBLE.W / 2 - u0, P.manor.z - v1, P.manor.z - v0];

// ---- neighbouring patrician town houses framing the avenue
function buildHouses(kit, housesKit) {
  const r = rng(P.seed);
  const row = (frame, len) => {
    let x = 0, prev = null;
    while (len - x > 0.1) {
      let L = 7.0 + Math.floor(r() * 4) * 1.0;
      if (len - x - L < 5.5) L = len - x;
      const first = x < 0.01, last = len - x - L < 0.01;
      const spec = housesKit.recipe(r, { L, D: P.depth, prev, ends: [first, last], tall: 9.2 });
      kit.at(frame, () => kit.at({ x }, () => housesKit.house(spec)));
      prev = spec;
      x += L;
    }
  };
  const A = P.avenue, hw = NOBLE.W / 2 + P.lane;
  row({ x: -hw, z: A.z0, yaw: Math.PI }, Math.abs(A.x0) - hw);
  row({ x: A.x1, z: A.z0, yaw: Math.PI }, A.x1 - hw);
  row({ x: A.x0, z: A.z0, yaw: -Math.PI / 2 }, A.z1 - A.z0);
  row({ x: A.x1, z: A.z1, yaw: Math.PI / 2 }, A.z1 - A.z0);
  row({ x: A.x0, z: A.z1, yaw: 0 }, -P.street.x - A.x0);
  row({ x: P.street.x, z: A.z1, yaw: 0 }, A.x1 - P.street.x);
}

// ---- floor map & step paint
const PAINT = { grass: [0, 0, 200, 0], earth: [220, 0, 0, 0], stone: [0, 0, 0, 150], roof: [0, 0, 0, 150], wood: [0, 0, 0, 150], paving: [0, 0, 0, 150] };
const pavedToo = [];
const paved = (x, z) => pavedToo.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1)
  || (x > P.avenue.x0 && x < P.avenue.x1 && z > P.avenue.z0 && z < P.avenue.z1)
  || (Math.abs(x) > NOBLE.W / 2 && Math.abs(x) < NOBLE.W / 2 + P.lane && z > P.manor.z - NOBLE.lot && z <= P.avenue.z0)
  || (Math.abs(x) < P.street.x && z >= P.avenue.z1 && z < P.street.z1);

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
    const x = x0 + i * c, z = z0 + j * c;
    out.length = 0;
    out.push([DEEP, 0, paved(x, z) ? 'paving' : 'grass']);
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

function wallReach(map, ox, oy, oz, dx, dy, dz, far) {
  const { nx, nz, x0, z0, cell, layers, fl, ce } = map, n = nx * nz;
  const air = (x, y, z) => {
    const i = Math.round((x - x0) / cell), j = Math.round((z - z0) / cell);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return true;
    const k = i * nz + j, yc = y * 100;
    for (let q = 0; q < layers; q++) { const f = fl[q * n + k]; if (f === NONE) break; if (yc >= f && yc <= ce[q * n + k]) return true; }
    return false;
  };
  if (!air(ox, oy, oz)) return far;
  for (let r = 0.2; r < far; r += 0.1) if (!air(ox + dx * r, oy + dy * r, oz + dz * r)) return Math.max(0, r - 0.35);
  return far;
}

// ---- meadow + clean garden lawn parterres inside the manor estate
function buildLand() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), group = new THREE.Group();
  const grass = new THREE.Color(0x8db568), earth = new THREE.Color(0xb59b74), cc = new THREE.Color();
  const hash = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
  for (const [X, Z, s, name] of [[[-54, 54], [-54, 52], 1, 'land'], [[-260, 260], [-240, 260], 4, 'land-far']]) {
    const g = new THREE.PlaneGeometry(X[1] - X[0], Z[1] - Z[0], Math.round((X[1] - X[0]) / s), Math.round((Z[1] - Z[0]) / s));
    g.rotateX(-Math.PI / 2); g.translate((X[0] + X[1]) / 2, 0, (Z[0] + Z[1]) / 2);
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), far = name === 'land-far';
      let y = -0.01;
      if (far && Math.abs(x) < 53 && z > -53 && z < 51) y -= 1.5;
      if (far) y += Math.max(0, Math.hypot(x, z * 0.8) - 140) * 0.12;
      p.setY(i, y);
      const inGarden = Math.abs(x) < 9.0 && z < P.manor.z - NOBLE.D + 0.5 && z > P.manor.z - NOBLE.lot - 0.5;
      const inQuarter = !inGarden && Math.abs(x) < 42 && z > -18 && z < 26;
      cc.copy(inQuarter ? earth : grass).multiplyScalar(0.93 + 0.12 * hash(Math.floor(x / 3), Math.floor(z / 3)));
      col.set([cc.r, cc.g, cc.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = name; mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

export async function createNobleWorld({ onStep = async () => {} } = {}) {
  await onStep('คฤหาสน์ขุนนาง');
  const kit = createWallKit(), castle = createCastleKit(kit), housesKit = createHouseKit(kit, castle), district = createDistrictKit(kit, castle);
  const nobles = createNobleKit(kit, castle, district);
  let noble;
  kit.at({ x: NOBLE.W / 2, y: 0, z: P.manor.z, yaw: Math.PI }, () => { noble = nobles.noble({ seed: 13 }); });

  pavedToo.length = 0;
  for (const q of noble.paved) pavedToo.push(nobleRect(q));

  await onStep('บ้านขุนนางข้างเคียง');
  buildHouses(kit, housesKit);

  // Avenue, lanes & approach street paving + well
  const A = P.avenue, hw = NOBLE.W / 2;
  kit.M.paving.box(A.x0, A.x1, -0.2, 0.03, A.z0, A.z1, 'Y');
  for (const sx of [-1, 1]) {
    const ax0 = Math.min(sx * hw, sx * (hw + P.lane)), ax1 = Math.max(sx * hw, sx * (hw + P.lane));
    kit.M.paving.box(ax0, ax1, -0.2, 0.03, P.manor.z - NOBLE.lot, A.z0, 'Y');
  }
  kit.M.paving.box(-P.street.x, P.street.x, -0.2, 0.03, A.z1, P.street.z1, 'Y');
  kit.at({ x: P.well.x, y: 0.03, z: P.well.z }, () => castle.well());

  await onStep('ทางเดินในคฤหาสน์');
  const floorMap = bakeFloorMap(kit);

  const lamps = noble.lamps.map((l) => { const [x, y, z] = toWorld(l); return [x, y, z, l[3]]; });
  lamps.forEach(([x, y, z, w], i) => LAMPS.uLamps.value[i].set(x, y, z, w));
  for (let i = lamps.length; i < LAMPS.uLamps.value.length; i++) LAMPS.uLamps.value[i].set(0, -999, 0, 0);
  const hearths = lamps.map((l, i) => (l[3] >= 2 ? i : -1)).filter((i) => i >= 0);

  const yaw = (dx, dz) => Math.atan2(dx, dz);
  const sp = (name) => toWorld(noble.spots[name]);
  const place = (name, p, heading, pitch) => ({ name, x: p[0], z: p[2], y: p[1], heading, pitch });
  const places = [
    place('🏛 ถนนหน้าคฤหาสน์ขุนนาง', [3.2, 0.03, 10.5], yaw(-0.22, -1), -0.22),
    place('🚪 ซุ้มประตูหน้าคฤหาสน์', sp('door'), yaw(0, -1), -0.06),
    place('🥂 โถงใหญ่ & โต๊ะเลี้ยงรับรอง', sp('hall'), yaw(0.55, -0.84), 0.04),
    place('🔥 หน้าเตาผิงใหญ่โถงชั้นล่าง', sp('hearth'), yaw(0.86, 0.50), 0.06),
    place('🪜 โถงบันไดชั้น 2', sp('landing'), yaw(0.65, 0.76), 0.08),
    place('📚 ห้องสมุดส่วนตัวชั้น 2', sp('library'), yaw(0.28, 0.96), 0.08),
    place('🛏 ห้องนอนใหญ่ชั้น 2', sp('bedroom'), yaw(0.85, 0.52), 0.08),
    place('🌿 ระเบียงชมสวนชั้น 2', sp('balcony'), yaw(0, -1), 0.14),
    place('⛲ สวนน้ำพุ & ศาลาด้านหลัง', sp('garden'), yaw(0.32, -0.95), 0.08),
  ];

  const level = createCaveLevel({
    floorMap, colliders: kit.colliders.slice(), trunks: [], crowns: [],
    layout: { spawn: { x: places[0].x, z: places[0].z, yaw: places[0].heading, y: places[0].y }, places },
  });
  level.farDrop = 26;
  const caveReach = level.cameraReach;
  level.cameraReach = (ox, oy, oz, dx, dy, dz, far) => Math.min(caveReach(ox, oy, oz, dx, dy, dz, far), wallReach(floorMap, ox, oy, oz, dx, dy, dz, far));

  await onStep('จัดเตรียมฉาก');
  const object = new THREE.Group();
  object.add(buildLand(), kit.object());
  let time = 0;
  const tick = (dt) => {
    time += dt;
    LAMPS.uTime.value = time;
    hearths.forEach((i, k) => {
      const w = lamps[i][3], t = time + k * 3.7;
      LAMPS.uLamps.value[i].w = w * (0.88 + 0.07 * Math.sin(t * 11.3) + 0.05 * Math.sin(t * 23.7 + 1.3) + 0.03 * Math.sin(t * 41.1));
    });
  };
  return { level, object, places, floorMap, kit, noble, lamps, tick, LAMPS };
}
