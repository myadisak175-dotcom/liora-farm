// town-guild-world.js
// The guild's quarter (town-guild.html): the districts' own buildings round one square (the user, 10 Dec 2026:
// "อาคารประจำย่าน", the guild first, walked into: "เข้าได้"; then the inn, on the same square: "จัตุรัสเดียวกับกิลด์"). The
// adventurers' guild on the north side of a paved square of the half-timbered town, the inn on its east side (its
// carriage way through to its yard and stable behind), the town's houses round the rest, lanes either side of each.
//
// ONE PLAN, two readings, as the town wall's, the castle's and the hill quarter's: what she plays on (a floor map read
// by cave-level.js: her run, the step up into the guild, the hall, the stair to the gallery, climbing any wall and roof
// to its top, the belfry; several floors over one spot) and what is seen (the kits' stones, timber, slates and tiles,
// one draw a material; the hall's own materials lit by its lamps).
//
//   const world = await createGuildWorld({ onStep })
//   world.level, world.object, world.places (the first is where she starts), world.floorMap, world.tick(dt) (the
//   flames' sway and the hearths' flicker), world.guild, world.inn (what district-kit.js and district-inn.js said of
//   them, each in its own frame)
//   PLAN: the sizes (m)
//
// THE PLAN (three.js metres: x east, z south, y up; the square at y 0): the guild's front on z = -8, its middle on x 0,
// facing south (the afternoon sun from the south-west lights its front); the square x -24..24, z -8..30, paved; a row of
// houses along each of its sides (west and east facing in, south facing north with a street through its middle), a
// house either side of the guild on its line; lanes 4.6 m wide between the guild and them, going north. The inn's front
// on the east side's line (x 24) from z 19.6 north to z 1.6, lanes 1.6 m wide either side of it going east past its
// yard; its lot out to x 50 (the stable at its back, on the meadow).

import * as THREE from 'three';
import { createCaveLevel } from './cave-level.js';
import { createWallKit, LAMPS } from './town-wall-kit.js';
import { createCastleKit } from './castle-kit.js';
import { createAlleyKit } from './town-alleys-kit.js';
import { createDistrictKit, GUILD } from './district-kit.js';
import { createInnKit, INN } from './district-inn.js';
import { createSmithyKit, SMITHY } from './district-smithy.js';

export const PLAN = {
  cell: 0.4, sky: 300,
  map: { x0: -56, x1: 56, z0: -50, z1: 58 },
  guild: { z: -8 },                                             // its front's line; its middle on x 0
  inn: { x: 24, z: 19.6 }, lane: 1.6,                            // the inn's front's line, its south end; the lanes beside it
  smithy: { x: -24, z: 2.0 },                                    // the smithy's front's line on the west, its north end
  square: { x0: -24, x1: 24, z0: -8, z1: 30 },
  lanes: { w: [9.6, 14], z0: -32 },                             // either side of the guild: |x| 9.6..14, from the square north
  street: { x: 4, z1: 58 },                                      // through the south row: |x| < 4
  depth: 11,                                                    // a house's depth
  well: { x: -13, z: 15 },
  seed: 11,
};
const P = PLAN, NONE = -32768, DEEP = -40;

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const pick = (r, list) => list[Math.floor(r() * list.length) % list.length];
// the guild's own frame -> the world's (x, z): it faces south, so its x runs west
const toWorld = ([u, y, v]) => [GUILD.W / 2 - u, y, P.guild.z - v];
// the inn's: it faces west, its x runs north, its z east
const innToWorld = ([u, y, v]) => [P.inn.x + v, y, P.inn.z - u];
const innRect = ([u0, u1, v0, v1]) => [P.inn.x + v0, P.inn.x + v1, P.inn.z - u1, P.inn.z - u0];
// the smithy's: it faces east toward the square, its u runs south, its v west
const smithyToWorld = ([u, y, v]) => [P.smithy.x - v, y, P.smithy.z + u];
const smithyRect = ([u0, u1, v0, v1]) => [P.smithy.x - v1, P.smithy.x - v0, P.smithy.z + u0, P.smithy.z + u1];

// ---- the square's houses: rows of the town's half-timbered houses on level ground
function buildHouses(kit, alleys) {
  const r = rng(P.seed);
  const PLASTERS = ['plaster', 'plasterButter', 'plasterPeach', 'plasterMint', 'plaster', 'plasterPeach'];
  const ROOFS = ['tileRed', 'tileRed', 'tileOrange', 'tileOchre', 'tileBrown', 'tileRed'];
  const SHUTTERS = [null, 'shutterRed', 'shutterBlue', 'shutterGreen', 'shutterYellow', null];
  const houses = [];
  // a row of houses along its frame's x from 0 to len (the frame: where its front's line begins, turned so the house's
  // own -z, its front, faces the square: yaw -PI/2 east, PI/2 west, 0 north, PI south); the row's two ends show
  const row = (frame, len) => {
    let x = 0;
    while (len - x > 0.1) {
      let L = pick(r, [6.5, 7.5, 8.5, 9.5]);
      if (len - x - L < 5.5) L = len - x;
      const gableFront = r() < 0.4, chimney = r() < 0.5 ? 1.5 + r() * (L - 3) : null;
      const first = x < 0.01, last = len - x - L < 0.01;
      const roof = pick(r, ROOFS);                                        // (neighbours' roofs meet on the party line: town-alleys-kit.js)
      kit.at(frame, () => kit.at({ x }, () => alleys.house({
        L, D: P.depth, ground: 3.2, back: 0, storeys: [2.8, 2.8], pitch: gableFront ? 55 : 50, gableFront,
        plaster: pick(r, PLASTERS), roof, shutters: pick(r, SHUTTERS), door: 1.4 + r() * (L - 2.8), backDoor: null,
        ends: [first, last], chimney: chimney === null ? null : gableFront ? Math.min(P.depth - 2, P.depth * 0.6) : chimney,
      })));
      houses.push({ frame, x0: x, x1: x + L });
      x += L;
    }
  };
  const S = P.square, lane = P.lanes.w[1];
  const smN = P.smithy.z - P.lane, smS = P.smithy.z + SMITHY.W + P.lane;
  row({ x: S.x0, z: S.z0, yaw: -Math.PI / 2 }, smN - S.z0);                  // the west row, north of the smithy
  row({ x: S.x0, z: smS, yaw: -Math.PI / 2 }, S.z1 - smS);                    // ... and south of it to the square's foot
  const innS = P.inn.z + P.lane, innN = P.inn.z - INN.W - P.lane;
  row({ x: S.x1, z: S.z1, yaw: Math.PI / 2 }, S.z1 - innS);                   // the east row, north from the square's foot to the inn's lane, facing west
  row({ x: S.x1, z: innN, yaw: Math.PI / 2 }, innN - S.z0);                   // ... and north of the inn to the square's head
  row({ x: S.x0, z: S.z1, yaw: 0 }, -P.street.x - S.x0);                      // the south row west of the street, facing north
  row({ x: P.street.x, z: S.z1, yaw: 0 }, S.x1 - P.street.x);                 // ... and east of it
  row({ x: -lane, z: S.z0, yaw: Math.PI }, lane + S.x0 < 0 ? -S.x0 - lane : 0); // the house west of the guild, facing south
  row({ x: S.x1, z: S.z0, yaw: Math.PI }, S.x1 - lane);                        // the house east of it
  return houses;
}

// ---- the floor map (cave-level.js, THE FLOOR MAP), as the hill quarter's
const PAINT = { grass: [0, 0, 200, 0], earth: [220, 0, 0, 0], stone: [0, 0, 0, 150], roof: [0, 0, 0, 150], wood: [0, 0, 0, 150], paving: [0, 0, 0, 150] };
const pavedToo = [];                                            // (the inn's carriage way, its yard, the lanes beside it: world rects)
const paved = (x, z) => pavedToo.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1)
  || (x > P.square.x0 && x < P.square.x1 && z > P.square.z0 && z < P.square.z1)
  || (Math.abs(x) > P.lanes.w[0] && Math.abs(x) < P.lanes.w[1] && z > P.lanes.z0 && z <= P.square.z0)
  || (Math.abs(x) < P.street.x && z >= P.square.z1 && z < P.street.z1);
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
    out.push([DEEP, 0, paved(x, z) ? 'paving' : Math.abs(x) < 36 && z > -36 && z < 44 ? 'earth' : 'grass']);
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

// ---- how far from (ox, oy, oz) along (dx, dy, dz) the camera may go before a solid of the floor map (a wall, a roof, a
// floor), less 0.35 m; far if none (or if it starts in one)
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

// ---- the land seen: level, the town's trodden earth round the square, meadow beyond, out to the haze
function buildLand() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), group = new THREE.Group();
  const grass = new THREE.Color(0x8db568), earth = new THREE.Color(0xb59b74), cc = new THREE.Color();
  const hash = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
  for (const [X, Z, s, name] of [[[-64, 64], [-60, 66], 1, 'land'], [[-260, 260], [-240, 260], 4, 'land-far']]) {
    const g = new THREE.PlaneGeometry(X[1] - X[0], Z[1] - Z[0], Math.round((X[1] - X[0]) / s), Math.round((Z[1] - Z[0]) / s));
    g.rotateX(-Math.PI / 2); g.translate((X[0] + X[1]) / 2, 0, (Z[0] + Z[1]) / 2);
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), far = name === 'land-far';
      let y = -0.01;
      if (far && Math.abs(x) < 63 && z > -59 && z < 65) y -= 1.5;           // (under the near land: out of sight)
      if (far) y += Math.max(0, Math.hypot(x, z * 0.8) - 140) * 0.12;          // (the land rising gently far off)
      p.setY(i, y);
      const town = Math.abs(x) < 36 && z > -36 && z < 44;
      cc.copy(town ? earth : grass).multiplyScalar(0.93 + 0.12 * hash(Math.floor(x / 3), Math.floor(z / 3)));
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

export async function createGuildWorld({ onStep = async () => {} } = {}) {
  await onStep('กิลด์นักผจญภัย');
  const kit = createWallKit(), castle = createCastleKit(kit), alleys = createAlleyKit(kit, castle), district = createDistrictKit(kit, castle);
  let guild, inn, smithy;
  kit.at({ x: GUILD.W / 2, y: 0, z: P.guild.z, yaw: Math.PI }, () => { guild = district.guildHall({ plaster: 'plaster', seed: 5 }); });
  await onStep('โรงเตี๊ยม');
  const inns = createInnKit(kit, castle, district);
  kit.at({ x: P.inn.x, y: 0, z: P.inn.z, yaw: Math.PI / 2 }, () => { inn = inns.inn({ seed: 7 }); });
  await onStep('โรงตีเหล็ก');
  const smithies = createSmithyKit(kit, castle, district);
  kit.at({ x: P.smithy.x, y: 0, z: P.smithy.z, yaw: -Math.PI / 2 }, () => { smithy = smithies.smithy({ seed: 9 }); });
  pavedToo.length = 0;
  for (const q of inn.paved) pavedToo.push(innRect(q));
  for (const u of [-P.lane / 2, INN.W + P.lane / 2]) pavedToo.push(innRect([u - P.lane / 2, u + P.lane / 2, 0, INN.lot]));
  for (const q of smithy.paved) pavedToo.push(smithyRect(q));
  for (const u of [-P.lane / 2, SMITHY.W + P.lane / 2]) pavedToo.push(smithyRect([u - P.lane / 2, u + P.lane / 2, 0, SMITHY.lot]));
  await onStep('บ้านรอบจัตุรัส');
  buildHouses(kit, alleys);
  // the square, the lanes and the street, paved; the well
  const S = P.square;
  kit.M.paving.box(S.x0, S.x1, -0.2, 0.03, S.z0, S.z1, 'Y');
  for (const sx of [-1, 1]) kit.M.paving.box(Math.min(sx * P.lanes.w[0], sx * P.lanes.w[1]), Math.max(sx * P.lanes.w[0], sx * P.lanes.w[1]), -0.2, 0.03, P.lanes.z0, S.z0, 'Y');
  kit.M.paving.box(-P.street.x, P.street.x, -0.2, 0.03, S.z1, P.street.z1, 'Y');
  for (const u of [-P.lane / 2, INN.W + P.lane / 2]) { const [x0, x1, z0, z1] = innRect([u - P.lane / 2, u + P.lane / 2, 0, INN.lot]); kit.M.paving.box(x0, x1, -0.2, 0.03, z0, z1, 'Y'); }
  for (const u of [-P.lane / 2, SMITHY.W + P.lane / 2]) { const [x0, x1, z0, z1] = smithyRect([u - P.lane / 2, u + P.lane / 2, 0, SMITHY.lot]); kit.M.paving.box(x0, x1, -0.2, 0.03, z0, z1, 'Y'); }
  kit.at({ x: P.well.x, y: 0.03, z: P.well.z }, () => castle.well());
  await onStep('ทางเดินของ Vivi');
  const floorMap = bakeFloorMap(kit);
  // the lamps of the guild's hall, the inn, and the smithy (total 16); the hearths' the ones that flicker
  const lamps = [...guild.lamps.map((l) => { const [x, y, z] = toWorld(l); return [x, y, z, l[3]]; }),
    ...inn.lamps.map((l) => { const [x, y, z] = innToWorld(l); return [x, y, z, l[3]]; }),
    ...smithy.lamps.map((l) => { const [x, y, z] = smithyToWorld(l); return [x, y, z, l[3]]; })];
  lamps.forEach(([x, y, z, w], i) => LAMPS.uLamps.value[i].set(x, y, z, w));
  for (let i = lamps.length; i < LAMPS.uLamps.value.length; i++) LAMPS.uLamps.value[i].set(0, -999, 0, 0);
  const hearths = lamps.map((l, i) => (l[3] >= 2 ? i : -1)).filter((i) => i >= 0);
  // where the page's 📍 puts her
  const yaw = (dx, dz) => Math.atan2(dx, dz);
  const sp = (name) => toWorld(guild.spots[name]);
  const ip = (name) => innToWorld(inn.spots[name]);
  const spS = (name) => smithyToWorld(smithy.spots[name]);
  const place = (name, p, heading, pitch) => ({ name, x: p[0], z: p[2], y: p[1], heading, pitch });
  const places = [
    place('🏛 จัตุรัส มองกิลด์', [-2.6, 0.03, 19], yaw(0.1, -1), -0.22),
    place('🚪 หน้าประตูกิลด์', [0, 0.03, P.guild.z + 3.2], yaw(0, -1), -0.08),
    place('📜 บอร์ดเควส', sp('board'), yaw(-1, 0), 0.02),
    place('🍺 หน้าเคาน์เตอร์', sp('counter'), yaw(0, -1), 0.0),
    place('🔥 ข้างเตาผิง', sp('hearth'), yaw(1, 0), 0.1),                      // (facing it from the hall, past the table: the fire beside her)
    place('🪜 ระเบียงชั้นลอย', toWorld([GUILD.W / 2 - 2.2, GUILD.gallery.top, GUILD.gallery.v0 + 1.6]), yaw(0, 1), 0.38),
    place('🔔 หอระฆังบนหลังคา', toWorld([GUILD.W / 2, guild.belfry.floor, 5.2]), yaw(0, 1), 0.3),
    place('🏘 มุมจัตุรัส', [-19, 0.03, 26], yaw(0.45, -0.9), -0.16),
    place('🍺 จัตุรัส มองโรงเตี๊ยม', [-9, 0.03, 9.5], yaw(1, 0.02), -0.1),
    place('🚪 หน้าโรงเตี๊ยม', ip('door'), yaw(1, 0), -0.04),
    place('🍻 บาร์ในโรงเตี๊ยม', ip('bar'), yaw(1, 0), 0.02),
    place('🔥 เตาผิงโรงเตี๊ยม', ip('hearth'), yaw(0.52, 0.85), 0.06),               // (the fire beside her; the camera clear of the tables and the doors)
    place('🐴 ลานใน คอกม้า ระเบียง', ip('yard'), yaw(0.51, 0.86), 0.12),          // (the gallery and the stable both)
    place('🛏 ห้องพักชั้นบน', ip('room'), yaw(1, 0), 0.1),
    place('🔨 จัตุรัส มองโรงตีเหล็ก', [-10.5, 0.03, 10.0], yaw(-1, 0), -0.14),
    place('🔥 หน้าเตาหลอม & ทั่งตีเหล็ก', spS('forge'), yaw(-0.88, -0.48), 0.02),
    place('⚔️ ร้านขายอาวุธและเกราะ', spS('shop'), yaw(-0.94, 0.34), 0.04),
    place('🛏 ห้องช่างตีเหล็กชั้นบน', spS('loft'), yaw(0.84, 0.54), 0.08),
    place('🪵 ลานถ่านหิน & รถเข็นด้านหลัง', spS('yard'), yaw(-0.35, -0.94), 0.10),
  ];
  const level = createCaveLevel({
    floorMap, colliders: kit.colliders.slice(), trunks: [], crowns: [],
    layout: { spawn: { x: places[0].x, z: places[0].z, yaw: places[0].heading, y: places[0].y }, places },
  });
  level.farDrop = 26;                                                     // (off the ridge and the belfry, to the square)
  // her camera keeps her side of a house's wall: the level's own takes rock thinner than 2.4 m out of its way (a cave's
  // fangs and columns), and a house's walls are thinner than that, its rooms smaller; so the floor map is read along the
  // camera's line too, and the first solid thing it meets stops it short (0.35 m), as a cave's wall does
  const caveReach = level.cameraReach;
  level.cameraReach = (ox, oy, oz, dx, dy, dz, far) => Math.min(caveReach(ox, oy, oz, dx, dy, dz, far), wallReach(floorMap, ox, oy, oz, dx, dy, dz, far));
  await onStep('หลังคาและผนัง');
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
  return { level, object, places, floorMap, kit, guild, inn, smithy, lamps, tick, LAMPS };
}
