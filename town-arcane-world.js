// town-arcane-world.js
// The Arcane Spire & Academy trial (town-arcane.html): a high mountain spur academy courtyard anchored by a 65+ m
// octagonal Arcane Spire (walk-in Grand Rotunda Hall w/ curved Library Mezzanine & staircase, 3 climbable exterior
// tiers to the +45 m Celestial Sanctum under two rotating golden armillary rings and a floating mana crystal),
// flanked by twin Cloister Academy Wings and entered across a Ceremonial Crystal-Pylon Bridge.
//
// Same ONE PLAN pattern as town-plaza-world.js and town-guild-world.js: one plan gives both Vivi's multi-floor level
// (cave-level.js + warm LAMPS interior lighting from town-wall-kit.js?v=5) and the merged masonry/slate/gold world.
//
//   const world = await createArcaneWorld({ onStep })
//   world.level, world.object, world.places, world.floorMap, world.update(dt)

import * as THREE from 'three';
import { createCaveLevel } from './cave-level.js';
import { createWallKit, LAMPS } from './town-wall-kit.js';
import { createCastleKit } from './castle-kit.js';
import { createAlleyKit } from './town-alleys-kit.js';
import { createArcaneKit } from './town-arcane-kit.js';

export const PLAN = {
  cell: 0.4,
  sky: 320,
  map: { x0: -52, x1: 52, z0: -48, z1: 56 },
  courtyard: { x0: -26, x1: 26, z0: -28.9, z1: 26 },
  spire: { x: 0, z: -6, R0: 11.4 },
  westWing: { x: -26, z: -18, L: 30, D: 12 },
  eastWing: { x: 26, z: 12, L: 30, D: 12 },
  bridge: { x0: -6, x1: 6, z0: 26, len: 24, w: 12 },
  northCliffZ: -30,
};
const P = PLAN, NONE = -32768, DEEP = -40;

// Spur terrain drops gently away outside the plateau and cliff edge (0 coplanar under paved plaza & bridge)
export function groundAt(x, z) {
  const dx = Math.max(0, Math.abs(x) - 38);
  const dzNorth = Math.max(0, P.northCliffZ - z);
  const dzSouth = Math.max(0, z - P.bridge.z0);
  if (z >= P.bridge.z0 && Math.abs(x) <= 7.0) {
    // Under bridge south of plateau falls away into deep ravine around abutments
    const bridgeOut = Math.max(0, Math.abs(x) - 6.0);
    return bridgeOut > 0 ? -8 : -2;
  }
  const dropN = dzNorth > 0 ? -Math.min(20, dzNorth * 1.15) : 0;
  const dropE = dx > 0 ? -Math.min(18, dx * 0.95) : 0;
  const dropS = dzSouth > 0 ? -Math.min(18, dzSouth * 0.95) : 0;
  return Math.min(dropN, dropE, dropS);
}

function buildArcane(kit, arcane) {
  const sp = P.spire;

  // 1. Inlaid Courtyard Cobblestone Paving (cuts cleanly around Spire box [-11.4, +11.4]^2 -> 0 coplanar)
  const xCuts = [-26, -18, -11.4, -6, 6, 11.4, 18, 26];
  const zCuts = [-28.9, -22, -17.4, -10, -2, 5.4, 12, 19, 26];
  arcane.paving({
    ...P.courtyard, y: 0.03, xCuts, zCuts,
    isDark: (cx, cz, i, j) => (Math.abs(cx) < 6 && cz > 5.4) || (Math.abs(cx) > 18 && cz > -22 && cz < 19) || ((i + j) % 2 === 0 && Math.abs(cx) > 11.4 && cz < -17.4),
    skip: (cx, cz) => Math.abs(cx - sp.x) < sp.R0 - 0.01 && Math.abs(cz - sp.z) < sp.R0 - 0.01,
  });

  // 2. Monumental 65+ m Octagonal Arcane Spire & Walk-In Rotunda Hall at (0, -6)
  let spireMeta;
  kit.at({ x: sp.x, y: 0, z: sp.z }, () => { spireMeta = arcane.spire(); });

  // 3. Flanking Twin Cloistered Gothic Academy Wings (West & East fronting Courtyard)
  kit.at({ x: P.westWing.x, y: 0, z: P.westWing.z, yaw: -Math.PI / 2 }, () => {
    arcane.academyWing({ L: P.westWing.L, D: P.westWing.D, turretEnd: 'south' });
  });
  kit.at({ x: P.eastWing.x, y: 0, z: P.eastWing.z, yaw: Math.PI / 2 }, () => {
    arcane.academyWing({ L: P.eastWing.L, D: P.eastWing.D, turretEnd: 'north' });
  });

  // 4. South Ceremonial Entrance Bridge with Twin Crystal Gate Pylons (z = 26..44)
  kit.at({ x: 0, y: 0, z: P.bridge.z0 }, () => {
    arcane.ceremonialBridge({ len: P.bridge.len, w: P.bridge.w });
  });

  // 5. North Cliff Overlook Retaining Parapet along z = -30 (runs East -> West so -x cliff faces North!)
  kit.run([26, P.northCliffZ], [-26, P.northCliffZ], 0, (L) => arcane.overlookWall({ L, h: 14.0 }));

  // 6. Courtyard Arcane Crystal Lamps, Carved Benches & Heraldic Academy Banners
  for (const [lx, lz] of [
    [-7.5, 22.0], [7.5, 22.0], [-7.5, 11.0], [7.5, 11.0],
    [-19.5, -14.0], [19.5, -14.0], [-19.5, 10.0], [19.5, 10.0],
  ]) kit.at({ x: lx, y: 0.03, z: lz }, () => arcane.arcaneLamp());

  for (const [bx, bz, yaw] of [
    [-15.5, 4.0, Math.PI / 2], [15.5, 4.0, -Math.PI / 2],
    [-14.0, -23.0, 0], [14.0, -23.0, 0],
  ]) kit.at({ x: bx, y: 0.03, z: bz, yaw }, () => arcane.stoneBench());

  for (const [fx, fz, yaw] of [
    [-6.6, 25.0, -Math.PI / 2], [6.6, 25.0, Math.PI / 2],
    [-19.8, -2.0, 0], [19.8, -2.0, Math.PI],
  ]) kit.at({ x: fx, y: 0.03, z: fz, yaw }, () => arcane.academyBanner());

  return spireMeta;
}

// ---- Animated Skyline Crown (Gold Armillary Rings + Levitating Crystal) & Interior Orrery
export function buildAnimatedDecor(spireMeta) {      // (exported since town-city-world.js, 10 Dec 2026: the spire on the metropolis land)
  const decor = new THREE.Group();
  decor.name = 'arcane-animated-decor';
  const goldMat = new THREE.MeshLambertMaterial({ color: 0xe8bc4e });
  const crystalMat = new THREE.MeshBasicMaterial({ color: 0x6cecff });
  const glowMat = new THREE.MeshLambertMaterial({ color: 0x3bc2dd, emissive: 0x165e78 });

  // 1. Skyline Crown over the Open Celestial Sanctum at (0, 59.5, -6) -> apex ~66 m
  const crownGroup = new THREE.Group();
  crownGroup.position.set(P.spire.x, spireMeta.crystalY, P.spire.z);

  const outerRing = new THREE.Group();
  outerRing.rotation.set(0.36, 0.12, 0.18);
  outerRing.add(new THREE.Mesh(new THREE.TorusGeometry(9.0, 0.46, 10, 32), goldMat));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), goldMat);
    node.position.set(Math.cos(a) * 9.0, Math.sin(a) * 9.0, 0);
    outerRing.add(node);
  }
  outerRing.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  crownGroup.add(outerRing);

  const innerRing = new THREE.Group();
  innerRing.rotation.set(-0.50, 0.28, -0.24);
  innerRing.add(new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.34, 10, 28), goldMat));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), glowMat);
    gem.position.set(Math.cos(a) * 6.2, Math.sin(a) * 6.2, 0);
    innerRing.add(gem);
  }
  innerRing.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  crownGroup.add(innerRing);

  const cryGeo = new THREE.OctahedronGeometry(2.65, 0);
  cryGeo.scale(0.85, 2.35, 0.85);
  const skyCrystal = new THREE.Mesh(cryGeo, crystalMat);
  crownGroup.add(skyCrystal);
  decor.add(crownGroup);

  // 2. Interior Rotunda Orrery above central stepped dais at (0, 2.55, -6)
  const orrery = new THREE.Group();
  orrery.position.set(P.spire.x, 2.55, P.spire.z);
  const oRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.045, 8, 22), goldMat);
  oRing1.rotation.set(0.45, 0.2, 0);
  const oRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.035, 8, 18), goldMat);
  oRing2.rotation.set(-0.6, 0.4, 0.25);
  const oGeo = new THREE.OctahedronGeometry(0.28, 0);
  oGeo.scale(0.85, 1.45, 0.85);
  const oCore = new THREE.Mesh(oGeo, crystalMat);
  orrery.add(oRing1, oRing2, oCore);
  decor.add(orrery);

  // Store raw [wx, wy, wz, w] of Rotunda interior lamps (first item = central chandelier, last = upper braziers)
  const lamps = spireMeta.lamps.map(([lx, ly, lz, w]) => [lx + P.spire.x, ly, lz + P.spire.z, w]);
  lamps.forEach(([x, y, z, w], i) => {
    if (i < LAMPS.uLamps.value.length) LAMPS.uLamps.value[i].set(x, y, z, w);
  });
  for (let i = lamps.length; i < LAMPS.uLamps.value.length; i++) LAMPS.uLamps.value[i].set(0, -999, 0, 0);
  LAMPS.uLampReach.value = 11.5;
  LAMPS.uIndoor.value = 0.34;

  let elapsed = 0;
  function update(dt) {
    elapsed += dt;
    LAMPS.uTime.value = elapsed;
    for (let i = 0; i < lamps.length && i < LAMPS.uLamps.value.length; i++) {
      const w = lamps[i][3];
      LAMPS.uLamps.value[i].w = w * (0.91 + 0.06 * Math.sin(elapsed * 8.4 + i * 1.7) + 0.03 * Math.cos(elapsed * 19.3 + i));
    }
    outerRing.rotation.z = elapsed * 0.42;
    innerRing.rotation.y = -elapsed * 0.65;
    skyCrystal.rotation.y = elapsed * 0.78;
    skyCrystal.position.y = Math.sin(elapsed * 2.0) * 0.55;
    oRing1.rotation.z = elapsed * 0.85;
    oRing2.rotation.y = -elapsed * 1.15;
    oCore.rotation.y = elapsed * 1.3;
    oCore.position.y = Math.sin(elapsed * 2.6) * 0.08;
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
    const inCourtyard = x >= P.courtyard.x0 && x <= P.courtyard.x1 && z >= P.northCliffZ && z <= P.courtyard.z1;
    out.length = 0;
    out.push([DEEP, inCourtyard ? 0.03 : g, inCourtyard ? 'paving' : 'grass']);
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

// ---- Surrounding Mountain Spur Valley Land Mesh (sunk below courtyard, bridge & buildings so 0 coplanar)
function landMesh(X0, X1, Z0, Z1, s, sink) {
  const g = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, Math.round((X1 - X0) / s), Math.round((Z1 - Z0) / s));
  g.rotateX(-Math.PI / 2); g.translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), cc = new THREE.Color();
  const grass = new THREE.Color(0x88b164), cliff = new THREE.Color(0x7c7b74);
  const hash = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const inAcademy = (Math.abs(x) <= 39.0 && z >= P.northCliffZ - 0.1 && z <= 27.0)
      || (Math.abs(x) <= 6.5 && z >= 25.0 && z <= 50.5);
    let y = groundAt(x, z);
    if (inAcademy) y = -0.6;
    if (sink && Math.abs(x) < 58 && z > -48 && z < 58) y -= 2.2;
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
  for (const [g, name] of [[landMesh(-76, 76, -68, 70, 1, false), 'land'], [landMesh(-210, 210, -180, 180, 4, true), 'land-far']]) {
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = name; mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

export async function createArcaneWorld({ onStep = async () => {} } = {}) {
  await onStep('หอคอยเวทและลานสถาบัน');
  const kit = createWallKit(), castle = createCastleKit(kit), alleys = createAlleyKit(kit, castle), arcane = createArcaneKit(kit, castle, alleys);
  const spireMeta = buildArcane(kit, arcane);
  await onStep('ทางเดินและโถงชั้นลอย');
  const floorMap = bakeFloorMap(kit);
  const yaw = (dx, dz) => Math.atan2(dx, dz);

  const places = [
    { name: '🔮 ลานสถาบัน มองหอคอยเวท', x: 0, z: 43.0, heading: yaw(0, -1), y: 0.03, pitch: -0.36 },
    { name: '🏛 โถงเวทมนตร์ (เดินเข้าข้างใน)', x: 0, z: -1.4, heading: yaw(0, -1), y: 0.04, pitch: -0.06 },
    { name: '📚 ระเบียงหอสมุดชั้นลอย (+5.2 ม.)', x: 2.6, z: -13.4, heading: yaw(-0.92, -0.38), y: spireMeta.mezzanineY + 0.03, pitch: 0.05 },
    { name: '🔭 หอดูดาวชั้นกลาง (+31 ม.)', x: 4.5, z: -1.5, heading: yaw(0.36, -0.93), y: spireMeta.obsY + 0.03, pitch: 0.25 },
    { name: '✨ ยอดหอคอย & วงแหวนทอง (+45 ม.)', x: 0, z: -7.6, heading: yaw(0, -1), y: spireMeta.crownY, pitch: -0.35 },
    { name: '🏛 ซุ้มทางเดินปีกหอสมุดตะวันตก', x: -27.7, z: 7.0, heading: yaw(0, -1), y: 0.04 },
    { name: '⚗️ ปีกเรือนปรุงยาฝั่งตะวันออก', x: 16.5, z: 6.0, heading: yaw(1, -0.3), y: 0.03, pitch: -0.14 },
    { name: '🌄 ระเบียงชมวิวเหนือผา', x: -15.5, z: -26.5, heading: yaw(1, 0.3), y: 0.03, pitch: -0.05 },
  ];

  const level = createCaveLevel({
    floorMap, colliders: kit.colliders.slice(), trunks: [], crowns: [],
    layout: { spawn: { x: places[0].x, z: places[0].z, yaw: places[0].heading, y: places[0].y }, places },
  });
  level.farDrop = 58;

  await onStep('วงแหวนทองและคริสตัลเวท');
  const { decor, update } = buildAnimatedDecor(spireMeta);
  const object = new THREE.Group();
  object.add(buildLand(), kit.object(), arcane.object(), decor);

  return { level, object, places, floorMap, kit, arcane, spireMeta, update };
}
