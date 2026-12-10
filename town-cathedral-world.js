// town-cathedral-world.js
// The Grand Twin-Spire Cathedral trial (town-cathedral.html): sunlit citadel plateau anchored by a 61.8 m
// Gothic Twin-Spire Cathedral (walk-in Grand Nave w/ radial Rose Window, High Altar, pews, warm LAMPS chandeliers &
// candelabra, interior 28-step staircase to the +6.20 m Golden Pipe Organ Loft, flush-climbable Twin Bell Towers up
// to the +34.0 m Open Belfries w/ swaying Golden Bells connected by an Elevated Stone Skybridge).
//
// Same ONE PLAN pattern as town-arcane-world.js and town-guild-world.js.

import * as THREE from 'three';
import { createCaveLevel } from './cave-level.js';
import { createWallKit, LAMPS } from './town-wall-kit.js';
import { createCastleKit } from './castle-kit.js';
import { createCathedralKit } from './town-cathedral-kit.js';

export const PLAN = {
  cell: 0.4,
  sky: 320,
  map: { x0: -48, x1: 48, z0: -48, z1: 70 },
  plaza: { x0: -37, x1: 37, z0: -38, z1: 64 },
};
const P = PLAN, NONE = -32768, DEEP = -40;

// Elevated citadel plateau dropping gently outside the sunlit plaza edge (0 coplanar under paved plaza & cathedral)
export function groundAt(x, z) {
  const dx = Math.max(0, Math.abs(x) - 40);
  const dzNorth = Math.max(0, P.plaza.z0 - z);
  const dzSouth = Math.max(0, z - P.plaza.z1);
  const dropN = dzNorth > 0 ? -Math.min(18, dzNorth * 1.1) : 0;
  const dropE = dx > 0 ? -Math.min(18, dx * 0.95) : 0;
  const dropS = dzSouth > 0 ? -Math.min(18, dzSouth * 0.95) : 0;
  return Math.min(dropN, dropE, dropS);
}

function buildCathedral(kit, cath) {
  // 1. Stately Sunlit Forecourt Plaza Paving (skips Cathedral footprint so 0 coplanar faces!)
  const xCuts = [-37, -21.5, -16.5, -6.5, 6.5, 16.5, 21.5, 37];
  const zCuts = [-38, -25, -15, 5, 14, 17.8, 28, 40, 64];
  cath.paving({
    ...P.plaza, y: 0.03, xCuts, zCuts,
    isDark: (cx, cz, i, j) => (Math.abs(cx) < 6.5 && cz > 17.8) || ((i + j) % 2 === 0 && Math.abs(cx) > 21.5),
    skip: (cx, cz) => {
      if (cz >= -25 && cz <= 17.8 && Math.abs(cx) < 16.45) return true;
      if (cz >= -25 && cz <= -15 && Math.abs(cx) < 21.45) return true;
      if (cz >= -32.7 && cz < -25 && Math.abs(cx) < 7.65) return true;
      return false;
    },
  });

  // 2. Monumental 61.8 m Twin-Spire Cathedral centered at (0, 0)
  const meta = cath.cathedral();

  // 3. Citadel Terrace Retaining Parapets along East, North, and West perimeter (South open forecourt)
  kit.run([P.plaza.x1, P.plaza.z0], [P.plaza.x0, P.plaza.z0], 0, (L) => cath.terraceParapet({ L, h: 12.0 }));
  kit.run([P.plaza.x0, P.plaza.z0], [P.plaza.x0, P.plaza.z1], 0, (L) => cath.terraceParapet({ L, h: 10.0 }));
  kit.run([P.plaza.x1, P.plaza.z1], [P.plaza.x1, P.plaza.z0], 0, (L) => cath.terraceParapet({ L, h: 10.0 }));

  // 4. Stately Forecourt Lamps, Stone Benches & Processional Gold Banners
  for (const [lx, lz] of [
    [-8.5, 24.0], [8.5, 24.0], [-8.5, 42.0], [8.5, 42.0],
    [-25.0, 22.0], [25.0, 22.0],
  ]) kit.at({ x: lx, y: 0.03, z: lz }, () => cath.cathedralLamp());

  for (const [bx, bz, yaw] of [
    [-20.5, 26.0, Math.PI / 2], [20.5, 26.0, -Math.PI / 2],
    [-20.5, 36.0, Math.PI / 2], [20.5, 36.0, -Math.PI / 2],
  ]) kit.at({ x: bx, y: 0.03, z: bz, yaw }, () => cath.stoneBench());

  for (const [fx, fz, yaw] of [
    [-16.8, 19.8, 0], [16.8, 19.8, Math.PI],
    [-16.8, 33.0, 0], [16.8, 33.0, Math.PI],
  ]) kit.at({ x: fx, y: 0.03, z: fz, yaw }, () => cath.cathedralBanner());

  return meta;
}

// ---- Swaying Golden Belfry Bells & Interior Warm LAMPS Lighting
export function buildAnimatedDecor(meta) {      // (exported since town-city-world.js, 10 Dec 2026: the cathedral on the metropolis land)
  const decor = new THREE.Group();
  decor.name = 'cathedral-animated-decor';
  const brassMat = new THREE.MeshLambertMaterial({ color: 0xdcb458 });

  const makeBell = () => {
    const g = new THREE.Group();
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 1.35, 12), brassMat);
    crown.position.y = -0.68;
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.96, 0.55, 12), brassMat);
    lip.position.y = -1.62;
    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), brassMat);
    clapper.position.y = -1.85;
    g.add(crown, lip, clapper);
    return g;
  };
  const bellW = makeBell(), bellE = makeBell();
  bellW.position.set(meta.bellCenters[0][0], meta.bellCenters[0][1] + 1.3, meta.bellCenters[0][2]);
  bellE.position.set(meta.bellCenters[1][0], meta.bellCenters[1][1] + 1.3, meta.bellCenters[1][2]);
  decor.add(bellW, bellE);

  const lamps = meta.lamps;
  for (let i = 0; i < lamps.length && i < LAMPS.uLamps.value.length; i++) {
    const [lx, ly, lz, lw] = lamps[i];
    LAMPS.uLamps.value[i].set(lx, ly, lz, lw);
  }
  for (let i = lamps.length; i < LAMPS.uLamps.value.length; i++) LAMPS.uLamps.value[i].set(0, -999, 0, 0);
  LAMPS.uLampReach.value = 14.0;
  LAMPS.uIndoor.value = 0.36;

  let elapsed = 0;
  function update(dt) {
    elapsed += dt;
    LAMPS.uTime.value = elapsed;
    for (let i = 0; i < lamps.length && i < LAMPS.uLamps.value.length; i++) {
      const w = lamps[i][3];
      LAMPS.uLamps.value[i].w = w * (0.91 + 0.06 * Math.sin(elapsed * 8.1 + i * 1.9) + 0.03 * Math.cos(elapsed * 18.7 + i));
    }
    bellW.rotation.z = Math.sin(elapsed * 1.7) * 0.22;
    bellE.rotation.z = -Math.sin(elapsed * 1.7 + 0.35) * 0.22;
  }

  return { decor, update };
}

// ---- Floor Map (cave-level.js)
const PAINT = { grass: [0, 0, 200, 0], earth: [220, 0, 0, 0], stone: [0, 0, 0, 150], roof: [0, 0, 0, 150], wood: [0, 0, 0, 150], paving: [0, 0, 0, 150] };
function bakeFloorMap(kit) {
  const c = P.cell, x0 = P.map.x0 + c / 2, z0 = P.map.z0 + c / 2;
  const nx = Math.floor((P.map.x1 - P.map.x0) / c), nz = Math.floor((P.map.z1 - P.map.z0) / c), n = nx * nz;
  const B = 8, bx = Math.ceil((P.map.x1 - P.map.x0) / B), bz = Math.ceil((P.map.z1 - P.map.z0) / B);
  const bins = Array.from({ length: bx * bz }, () => []);
  for (const q of kit.solids) {
    const i0 = Math.max(0, Math.floor((q.box[0] - P.map.x0) / B)), i1 = Math.min(bx - 1, Math.floor((q.box[1] - P.map.x0) / B));
    const j0 = Math.max(0, Math.floor((q.box[2] - P.map.z0) / B)), j1 = Math.min(bz - 1, Math.floor((q.box[3] - P.map.z0) / B));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) bins[i * bz + j].push(q);
  }
  const cols = new Array(n), out = [];
  let K = 1;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = x0 + i * c, z = z0 + j * c, g = groundAt(x, z);
    const inPlaza = x >= P.plaza.x0 && x <= P.plaza.x1 && z >= P.plaza.z0 && z <= P.plaza.z1;
    out.length = 0;
    out.push([DEEP, inPlaza ? 0.03 : g, inPlaza ? 'paving' : 'grass']);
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

// ---- Surrounding Plateau Land Mesh (sunk below paved plaza & cathedral so 0 coplanar)
function landMesh(X0, X1, Z0, Z1, s, sink) {
  const g = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, Math.round((X1 - X0) / s), Math.round((Z1 - Z0) / s));
  g.rotateX(-Math.PI / 2); g.translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), cc = new THREE.Color();
  const grass = new THREE.Color(0x88b164), cliff = new THREE.Color(0x7c7b74);
  const hash = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const inPlaza = Math.abs(x) <= 38.0 && z >= P.plaza.z0 - 0.1 && z <= P.plaza.z1 + 0.1;
    let y = groundAt(x, z);
    if (inPlaza) y = -0.6;
    if (sink && Math.abs(x) < 52 && z > -50 && z < 72) y -= 2.2;
    p.setY(i, y - 0.04);
    cc.copy(y < -4 ? cliff.clone().lerp(grass, 0.55) : grass).multiplyScalar(0.92 + 0.14 * hash(Math.floor(x / 3), Math.floor(z / 3)));
    col.set([cc.r, cc.g, cc.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function buildLand() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), group = new THREE.Group();
  for (const [g, name] of [[landMesh(-74, 74, -68, 86, 1, false), 'land'], [landMesh(-210, 210, -180, 190, 4, true), 'land-far']]) {
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = name; mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

export async function createCathedralWorld({ onStep = async () => {} } = {}) {
  await onStep('มหาวิหารหลวงและหอระฆังคู่');
  const kit = createWallKit(), castle = createCastleKit(kit), cath = createCathedralKit(kit, castle);
  const meta = buildCathedral(kit, cath);
  await onStep('โถงกลาง ระเบียงออร์แกน และสะพานลอย');
  const floorMap = bakeFloorMap(kit);
  const yaw = (dx, dz) => Math.atan2(dx, dz);

  const places = [
    { name: '⛪ จัตุรัสแสงตะวัน มองมหาวิหารคู่', x: 0, z: 58.0, heading: yaw(0, -1), y: 0.03, pitch: -0.36 },
    { name: '🌈 โถงกลางมหาวิหาร & แท่นบูชา', x: 0, z: 2.0, heading: yaw(0, -1), y: 0.56, pitch: -0.08 },
    { name: '🎹 ระเบียงออร์แกนท่อทอง & กระจกกุหลาบ', x: 0, z: 6.0, heading: yaw(0, 1), y: meta.loftY + 0.02, pitch: -0.40 },
    { name: '👀 ชมโถงมหาวิหารจากชั้นลอย (+6.2 ม.)', x: -2.0, z: 6.2, heading: yaw(0, -1), y: meta.loftY + 0.02, pitch: 0.18 },
    { name: '🕯 แท่นบูชาเอก & หน้าต่างกระจกสี', x: 0, z: -20.5, heading: yaw(0, -1), y: 0.56, pitch: -0.10 },
    { name: '🔔 หอระฆังตะวันตก & สะพานลอย (+34 ม.)', x: -11.8, z: 9.5, heading: yaw(1, 0), y: meta.belfryY + 0.02, pitch: 0.08 },
    { name: '🌉 สะพานลอยเชื่อมหอคอยคู่ (+34 ม.)', x: -3.2, z: 9.5, heading: yaw(1, 0), y: meta.belfryY + 0.02, pitch: 0.08 },
    { name: '🏛 มุมข้างมหาวิหาร & ซุ้มค้ำยันบิน', x: 26.5, z: 12.0, heading: yaw(-0.85, -0.52), y: 0.03, pitch: -0.22 },
  ];

  const level = createCaveLevel({
    floorMap, colliders: kit.colliders.slice(), trunks: [], crowns: [],
    layout: { spawn: { x: places[0].x, z: places[0].z, yaw: places[0].heading, y: places[0].y }, places },
  });
  level.farDrop = 62;

  await onStep('ระฆังทองและแสงโคมไฟ');
  const { decor, update } = buildAnimatedDecor(meta);
  const object = new THREE.Group();
  object.add(buildLand(), kit.object(), cath.object(), decor);

  return { level, object, places, floorMap, kit, cath, meta, update };
}
