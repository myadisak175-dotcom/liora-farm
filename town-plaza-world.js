// town-plaza-world.js
// The Grand Market Plaza & Bell Tower trial (town-plaza.html): Liora Metropolis's 92 x 64 m central square with a
// 60+ m 4-way open-arch Bell/Clocktower, Grand Tiered Fountain, Guild Hall arcade, market stalls, townhouses, and
// grand stairs up into the north hill terrace. Same ONE PLAN pattern as castle-world.js & town-alleys-world.js: one plan
// gives both her floor map (cave-level.js: multi-floor through Bell Tower arches, Belfry, Spire Walk, Guild arcade,
// stairs, and house roofs) and the merged masonry/timber/slate/gilt/cloth world.
//
//   const world = await createPlazaWorld({ onStep })
//   world.level, world.object, world.places, world.floorMap, world.update(dt)

import * as THREE from 'three';
import { createCaveLevel } from './cave-level.js';
import { createWallKit } from './town-wall-kit.js';
import { createCastleKit } from './castle-kit.js';
import { createAlleyKit } from './town-alleys-kit.js';
import { createPlazaKit } from './town-plaza-kit.js';

export const PLAN = {
  cell: 0.4,
  sky: 320,
  map: { x0: -64, x1: 64, z0: -56, z1: 52 },
  square: { x0: -46, x1: 46, z0: -32, z1: 32 },           // 92 x 64 m plaza (matching docs/metropolis-plan.md)
  southRoad: { x0: -10, x1: 10, z0: 32, z1: 52 },
  eastRoad: { x0: 46, x1: 64, z0: -5, z1: 5 },
  bellTower: { x: 0, z: -20, baseHalf: 8.9 },
  fountain: { x: 0, z: 6, rStep: 7.6 },
  guildHall: { x: -46, z0: -14, L: 28, D: 14, arcadeD: 3.6 },
  northWallZ: -32,
  northRise: 6,
  northStair: { x0: -3, x1: 3, z0: -32, z1: -44 },
  seed: 19,
};
const P = PLAN, NONE = -32768, DEEP = -40;

export function groundAt(x, z) {
  if (z <= P.northWallZ) {
    if (x >= P.northStair.x0 - 0.1 && x <= P.northStair.x1 + 0.1 && z > P.northStair.z1) return 0; // open stair cutout
    return P.northRise;
  }
  return 0;
}

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const pick = (r, list) => list[Math.floor(r() * list.length) % list.length];

// (exported since town-city-world.js, 10 Dec 2026: the square on the metropolis land. There the land's own roads and lots
// frame it: `flanks` false leaves out the west hall and the shop rows, `roads` false the two avenues' paving, `north`
// false the retaining wall, its stair and the terrace's row. All true, as here: the trial, stone for stone)
export function buildPlaza(kit, castle, alleys, plaza, { north = true, flanks = true, roads = true } = {}) {
  const r = rng(P.seed);
  const PLASTERS = ['plaster', 'plaster', 'plasterButter', 'plasterPeach', 'plasterMint'];
  const ROOFS = ['tileRed', 'tileOrange', 'tileOchre', 'tileBrown', 'slate'];
  const SHUTTERS = [null, 'shutterRed', 'shutterBlue', 'shutterGreen', 'shutterYellow', null];
  const CLOTHS = ['clothRed', 'clothBlue', 'clothGreen'];

  // 1. Inlaid Plaza & Avenue Paving (exact cutouts for Bell Tower inPaving floor & North Stairs so 0 coplanar)
  const bt = P.bellTower;
  const xCuts = [-46, -38, -28, -18, -10, -8.9, -3, 3, 8.9, 10, 18, 28, 38, 46];
  const zCuts = [-32, -28.9, -24, -18, -11.1, -8, 0, 6, 14, 22, 32];
  plaza.paving({
    ...P.square, y: 0.03, xCuts, zCuts,
    isDark: (cx, cz, i, j) => (Math.abs(cx) < 10 && Math.abs(cx) > 3) || (Math.abs(cz - 6) > 14 && Math.abs(cx) > 10 && (i + j) % 2 === 0) || Math.abs(cz - (-2)) < 2.5,
    skip: (cx, cz) => Math.abs(cx - bt.x) < bt.baseHalf - 0.01 && Math.abs(cz - bt.z) < bt.baseHalf - 0.01,
  });
  if (roads) plaza.paving({
    ...P.southRoad, y: 0.03, xCuts: [-10, -4, 4, 10], zCuts: [32, 38, 44, 52],
    isDark: (cx) => Math.abs(cx) > 4,
  });
  if (roads) plaza.paving({
    ...P.eastRoad, y: 0.03, xCuts: [46, 54, 64], zCuts: [-5, -2.5, 2.5, 5],
    isDark: (cx, cz) => Math.abs(cz) > 2.5,
  });
  // Upper North Terrace Promenade paving along the retaining wall crest (behind y=+6 wall top)
  if (north) plaza.paving({
    x0: -48, x1: -3.2, z0: -36.5, z1: -32, y: P.northRise + 0.03,
    xCuts: [-48, -32, -18, -3.2], zCuts: [-36.5, -32], isDark: (cx, cz, i) => i % 2 === 0,
  });
  if (north) plaza.paving({
    x0: 3.2, x1: 48, z0: -36.5, z1: -32, y: P.northRise + 0.03,
    xCuts: [3.2, 18, 32, 48], zCuts: [-36.5, -32], isDark: (cx, cz, i) => i % 2 === 1,
  });

  // 2. Monumental 4-Arch Bell / Clocktower at (0, -20)
  let towerMeta;
  kit.at({ x: bt.x, y: 0, z: bt.z }, () => { towerMeta = plaza.bellTower(); });

  // 3. Grand Tiered Fountain at (0, +6)
  kit.at({ x: P.fountain.x, y: 0, z: P.fountain.z }, () => plaza.fountain());

  // 4. Grand Guild Hall along West Flank (x = -46, arcade opening East into square)
  if (flanks) kit.at({ x: P.guildHall.x, y: 0, z: P.guildHall.z0, yaw: -Math.PI / 2 }, () => plaza.guildHall({ L: P.guildHall.L, D: P.guildHall.D }));

  // 5. Flanking Merchant ShopHouses (around West, East, and South sides with 1.0 m medieval eaves-drip lanes)
  const buildRow = (x0, y, z0, yaw, totalL, backInto) => {
    const gap = 1.0;
    let off = 0;
    while (off < totalL - 0.1) {
      let L = pick(r, [7.5, 8.5, 9.2]);
      if (totalL - off - (L + gap) < 6.5) L = totalL - off;
      const dx = Math.cos(yaw) * off, dz = -Math.sin(yaw) * off;
      const gableFront = r() < 0.65;
      kit.at({ x: x0 + dx, y, z: z0 + dz, yaw }, () => {
        if (backInto > 0) {
          alleys.house({
            L, D: 11.5, ground: 3.2, back: 0, storeys: [2.8, 2.8], pitch: gableFront ? 55 : 50,
            gableFront, plaster: pick(r, PLASTERS), roof: pick(r, ROOFS), shutters: pick(r, SHUTTERS),
            door: 1.8, ends: [true, true], chimney: r() < 0.5 ? L * 0.6 : null,
          });
        } else {
          plaza.shopHouse({
            L, D: 11.5, ground: 3.5, storeys: [3.0, 2.8], pitch: 54, gableFront,
            plaster: pick(r, PLASTERS), roof: pick(r, ROOFS), shutters: pick(r, SHUTTERS),
            door: 1.6, ends: [true, true], chimney: r() < 0.5 ? L * 0.6 : null, awning: r() < 0.7,
          });
        }
      });
      off += L + gap;
    }
  };
  if (flanks) {
    // West north/south flanking wings
    buildRow(-46, 0, -31.5, -Math.PI / 2, 15.0, 0);
    buildRow(-46, 0, 16.5, -Math.PI / 2, 14.3, 0);
    // East north/south wings leaving x=+46, z=-5..+5 East Market Avenue open
    buildRow(46, 0, -5, Math.PI / 2, 26.5, 0);
    buildRow(46, 0, 30.8, Math.PI / 2, 25.8, 0);
    // South wings framing South Royal Avenue (x: -10..+10)
    buildRow(-44.8, 0, 32, 0, 34.8, 0);
    buildRow(10, 0, 32, 0, 34.8, 0);
  }

  // 6. North Hill-Quarter Retaining Wall (z = -32, +6m), Centered Grand Stairs & North Terrace Row
  if (north) {
    for (const [a, b] of [[-64, -3.1], [3.1, 64]]) {
      kit.run([a, P.northWallZ], [b, P.northWallZ], 0, (L) => alleys.retaining({ L, h: P.northRise, parapet: true }));
    }
    kit.at({ x: P.northStair.x0, y: 0, z: P.northStair.z0, yaw: Math.PI / 2 }, () => {
      alleys.stairs({ run: 12, rise: P.northRise, w: P.northStair.x1 - P.northStair.x0, landing: 2, left: 'side', right: 'side' });
    });
    // North Terrace Row (at y = +6 m along zFront = -36.5 m, left & right of stairs cutout)
    buildRow(-6, P.northRise, -36.5, Math.PI, 40, 1);
    buildRow(46, P.northRise, -36.5, Math.PI, 40, 1);
  }

  // 7. 8 Tidy Market Stalls (2 orderly market clusters flanking fountain & tower views)
  for (let i = 0; i < 4; i++) {
    const col = Math.floor(i / 2), row = i % 2;
    const xE = 18.5 + col * 8.5, zE = 4 + row * 9.0;
    kit.at({ x: xE, y: 0.03, z: zE, yaw: Math.PI / 2 }, () => plaza.marketStall({ cloth: CLOTHS[i % CLOTHS.length], goods: i }));
    const xW = -21.5 - col * 8.5, zW = 4 + row * 9.0;
    kit.at({ x: xW, y: 0.03, z: zW, yaw: -Math.PI / 2 }, () => plaza.marketStall({ cloth: CLOTHS[(i + 1) % CLOTHS.length], goods: i + 1 }));
  }

  // 8. Stone Benches, Street Lamps & Heraldic Banners
  for (const [bx, bz, yaw] of [
    [-10.2, 3.0, Math.PI / 2], [-10.2, 9.0, Math.PI / 2],
    [10.2, 3.0, -Math.PI / 2], [10.2, 9.0, -Math.PI / 2],
    [-3.5, 16.2, 0], [3.5, 16.2, 0],
    [-3.5, -4.2, Math.PI], [3.5, -4.2, Math.PI],
  ]) kit.at({ x: bx, y: 0.03, z: bz, yaw }, () => plaza.stoneBench());

  for (const [lx, lz] of [
    [-11.5, -4.5], [11.5, -4.5], [-11.5, 16.5], [11.5, 16.5],
    [-11.0, 29.0], [11.0, 29.0], [-41.0, -14.5], [-41.0, 14.5],
    [40.0, -6.5], [40.0, 6.5], [-12.0, -30.0], [12.0, -30.0],
  ]) kit.at({ x: lx, y: 0.03, z: lz }, () => plaza.streetLamp());

  for (const [fx, fz, yaw, cloth] of [
    [-10.6, 22.0, -Math.PI / 2, 'clothBlue'], [10.6, 22.0, Math.PI / 2, 'clothBlue'],
    [-10.6, 31.0, -Math.PI / 2, 'clothRed'], [10.6, 31.0, Math.PI / 2, 'clothRed'],
    [-38.5, -6.5, 0, 'clothBlue'], [-38.5, 6.5, Math.PI, 'clothBlue'],
  ]) kit.at({ x: fx, y: 0.03, z: fz, yaw }, () => plaza.bannerPost({ cloth }));

  return towerMeta;
}

// ---- Dynamic Animated Decor (Giant Golden Bell swaying in Belfry + Fountain Water Jets)
export function buildAnimatedDecor(towerMeta) {
  const decor = new THREE.Group();
  decor.name = 'plaza-animated-decor';
  const goldMat = new THREE.MeshLambertMaterial({ color: 0xdfb143 });
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x5c4028 });
  const waterJetMat = new THREE.MeshLambertMaterial({ color: 0x62d9eb, transparent: true, opacity: 0.78 });

  // Giant Golden Bell inside Open Belfry at (0, bellY, -20)
  const bellPivot = new THREE.Group();
  bellPivot.position.set(P.bellTower.x, towerMeta.bellY, P.bellTower.z);
  const yoke = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.44, 0.44), woodMat);
  const bellCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 0.65, 14), goldMat);
  bellCrown.position.y = -0.52;
  const bellWaist = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 1.15, 14), goldMat);
  bellWaist.position.y = -1.42;
  const bellLip = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.32, 0.55, 14), goldMat);
  bellLip.position.y = -2.27;
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), woodMat);
  clapper.position.y = -2.62;
  for (const m of [yoke, bellCrown, bellWaist, bellLip]) { m.castShadow = true; }
  bellPivot.add(yoke, bellCrown, bellWaist, bellLip, clapper);
  decor.add(bellPivot);

  // 4 Fountain Water Jet Tubes from top gilt spouts into lower basin
  const jets = [];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, pts = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10, r = 1.48 + t * 2.75, y = 4.90 - t * t * 3.74 + Math.sin(t * Math.PI) * 0.35;
      pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const jet = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.085, 6, false), waterJetMat);
    jet.position.set(P.fountain.x, 0, P.fountain.z);
    decor.add(jet);
    jets.push(jet);
  }

  // Crown vertical fountain plume
  const plume = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.45, 8), waterJetMat);
  plume.position.set(P.fountain.x, 6.95, P.fountain.z);
  decor.add(plume);

  let elapsed = 0;
  function update(dt) {
    elapsed += dt;
    bellPivot.rotation.x = Math.sin(elapsed * 1.4) * 0.22;
    bellPivot.rotation.z = Math.cos(elapsed * 0.7) * 0.04;
    const pulse = 0.94 + 0.08 * Math.sin(elapsed * 5.2);
    plume.scale.set(1, pulse, 1);
    for (let i = 0; i < jets.length; i++) jets[i].scale.y = 0.98 + 0.03 * Math.sin(elapsed * 6.0 + i * 1.5);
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
    const inPav = (x >= P.square.x0 && x <= P.square.x1 && z >= P.square.z0 && z <= P.square.z1)
      || (x >= P.southRoad.x0 && x <= P.southRoad.x1 && z >= P.southRoad.z0 && z <= P.southRoad.z1)
      || (x >= P.eastRoad.x0 && x <= P.eastRoad.x1 && z >= P.eastRoad.z0 && z <= P.eastRoad.z1);
    out.length = 0;
    out.push([DEEP, inPav ? 0.03 : g, inPav ? 'paving' : 'grass']);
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

// ---- Surrounding Land Mesh (sunk below plaza & stair well so zero coplanar grass)
function landMesh(X0, X1, Z0, Z1, s, sink) {
  const g = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, Math.round((X1 - X0) / s), Math.round((Z1 - Z0) / s));
  g.rotateX(-Math.PI / 2); g.translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), cc = new THREE.Color();
  const grass = new THREE.Color(0x8db568), hash = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const inPlaza = (x >= -64 && x <= 64 && z >= P.northWallZ - 0.1 && z <= P.square.z1 + 1)
      || (Math.abs(x) <= P.southRoad.x1 + 1 && z >= P.southRoad.z0)
      || (x >= P.eastRoad.x0 - 0.5 && Math.abs(z) <= P.eastRoad.z1 + 1);
    const inStairWell = Math.abs(x) <= 3.1 && z <= P.northWallZ + 0.5 && z >= P.northStair.z1 - 0.2;
    let y = (z <= P.northWallZ - 0.1 && !inStairWell) ? P.northRise : 0;
    if (z < -60) y += Math.min(28, (-60 - z) * 0.25);
    if (inPlaza || inStairWell) y = -0.35;
    if (sink && Math.abs(x) < 79 && z > -69 && z < 69) y -= 1.8;
    p.setY(i, y - 0.04);
    cc.copy(grass).multiplyScalar(0.93 + 0.12 * hash(Math.floor(x / 3), Math.floor(z / 3)));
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

export async function createPlazaWorld({ onStep = async () => {} } = {}) {
  await onStep('หอระฆังและจัตุรัส');
  const kit = createWallKit(), castle = createCastleKit(kit), alleys = createAlleyKit(kit, castle), plaza = createPlazaKit(kit, castle, alleys);
  const towerMeta = buildPlaza(kit, castle, alleys, plaza);
  await onStep('ทางเดินของ Vivi');
  const floorMap = bakeFloorMap(kit);
  const yaw = (dx, dz) => Math.atan2(dx, dz);

  const places = [
    { name: '🏛 ลานจัตุรัส มองหอระฆัง', x: 0, z: 44, heading: yaw(0, -1), y: 0.03, pitch: -0.26 },
    { name: '⛲ น้ำพุกลางจัตุรัส', x: 9.5, z: 13, heading: yaw(-9.5, -7), y: 0.03 },
    { name: '⛩ ใต้ซุ้มประตูหอระฆัง', x: 0, z: -9.0, heading: yaw(0, -1), y: 0.03, pitch: -0.25 },
    { name: '🔔 ระเบียงหอระฆัง (+39 ม.)', x: -0.6, z: -20.0, heading: yaw(1, 0), y: towerMeta.galleryY + 0.03, pitch: -0.05 },
    { name: '🕰 ยอดหอคอย (+46.5 ม.)', x: -2.2, z: -17.8, heading: yaw(0, 1), y: towerMeta.spireWalkY + 0.03, pitch: 0.28 },
    { name: '🏛 ซุ้มอาร์เคดหอกิลด์', x: -48.2, z: 10.5, heading: yaw(0, -1), y: 0.04 },
    { name: '🏪 แผงตลาดฝั่งตะวันออก', x: 16.5, z: 12.5, heading: yaw(1, -0.35), y: 0.03 },
    { name: '🪜 ลานเนินทิศเหนือ (+6 ม.)', x: -16.0, z: -33.2, heading: yaw(1, 0.25), y: P.northRise + 0.03, pitch: 0.16 },
  ];

  const level = createCaveLevel({
    floorMap, colliders: kit.colliders.slice(), trunks: [], crowns: [],
    layout: { spawn: { x: places[0].x, z: places[0].z, yaw: places[0].heading, y: places[0].y }, places },
  });
  level.farDrop = 52;

  await onStep('ตกแต่งน้ำพุและระฆังทอง');
  const { decor, update } = buildAnimatedDecor(towerMeta);
  const object = new THREE.Group();
  object.add(buildLand(), kit.object(), plaza.object(), decor);

  return { level, object, places, floorMap, kit, plaza, towerMeta, update };
}
