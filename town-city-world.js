// town-city-world.js
// The whole town on one land (town-city.html). The user, 10 Dec 2026, asked whether the trials' houses should change to
// the new ones: "รวมงานที่ทำเข้าด้วยกันก่อนค่ะ จะได้เห็นภาพรวม" (first bring the work together, to see the whole). Every set
// of the town made so far, each tried on a page of its own, stands here at its place on the metropolis land
// (docs/metropolis-plan.md; metropolis-world.js: its heightmap, its river, its plan of walls, gates, lots and districts):
// the stone wall, its towers and gates along the plan's lines (town-wall-kit.js); the new houses on the plan's lots
// (town-houses-kit.js); the plaza, its bell tower and fountain (town-plaza-kit.js); the guild, the inn, and the smithy
// (district-kit.js, district-inn.js, district-smithy.js); the cathedral (town-cathedral-kit.js); the arcane spire and its academy (town-arcane-kit.js); the stone bridge and the harbour (town-river-kit.js); the castle on
// its crag and a bridge up to it (castle-kit.js). Where no real set exists yet (the library, the arena, the villas …)
// the metropolis's own blocks stay, so what is left to make is seen too. What each set needed to fit, what did not (the
// hill quarter), and how to add the next: docs/town-kit.md, *The whole town on the metropolis land*.
// Since her word the same day ("Medieval town มันต้องแน่นไหม อันนี้ dead air เต็มไปหมดเลย", "มันติดกัน เป็นซอกตรอก ลัดไป
// นู้นนี่นั้นได้หมด", "ขอจุดนำสายตาเด่นๆ"), and of the lower town built so ("ใช่ๆๆ ชอบแบบแน่น แบบนี้"): the whole town
// inside the walls is built up, quarter by quarter (CITY.quarters, buildQuarters; town-city-rows.js): rows wall to wall
// along its roads and lanes, alleys across them, rooms over alleys' mouths, wells' squares, stone steps up the banks.
// Its several hundred houses stand whole near her and light far off (town-city-quarters.js), and every set is drawn by
// the town's one material (town-merged.js): a set a draw or two. Since her "กำแพงหินซ้อนชั้น" and "ซอยเลียบกำแพง มีบ้าน":
// the banks between the levels are stone walls, filled and paved behind, tall houses against them (CITY.banks,
// town-city-banks.js); a lane along the inside of the west wall. Her "พื้นผืนเดียว" (the page's own since her pick of its
// edge, the kerb): the ground as one surface, what is paved painted on the land itself, the banks' walks one strip each
// (town-city-ground.js). Since her "ต้น เหตุ คือพื้น ใช่ไหม" and "ปั้นพื้นใหม่จากผัง": the land of the terraces and their
// banks is the town's plan's (metropolis.json `town`, tools/town_ground.py), every bank's wall on its line.
//
//   const world = await createCityWorld({ onStep, ground })   ground: null (as before) or { edge: 'grass' | 'kerb' | 'earth' }
//   world.level (town-city-level.js: the land and every set's solids, baked in tiles round her), world.object,
//   world.places (the plan's, and ten in the sets), world.update(dt, at, eye) (at: where she is, null in the sky view;
//   eye: where the lamps inside are chosen from), world.districtAt(x, z), world.setBlocks(on) / world.blocksVisible (the
//   blocks left of the metropolis's massing), world.sets (each set: { name, kit, object, … }), world.counts()
//
// HOW A SET STANDS HERE. Each set is built into a kit of its own (createWallKit: one mesh a material, so a set out of
// view is not drawn, and the sun's shadows draw only the sets near her) inside a frame at its place (kit.at). The land is
// the metropolis's and is not changed: a set brings what stands on it, and where it needs land of its own (the castle,
// bigger than its crag) a height of its own, the town's ground the higher of the two. The metropolis's massing is cut
// away where a set stands (its triangles within the set's ground left out); nothing of metropolis-world.js is changed.

import * as THREE from 'three';
import { createMetropolisWorld } from './metropolis-world.js';
import { createWallKit, towerRing, LAMPS } from './town-wall-kit.js';
import { createCastleKit } from './castle-kit.js';
import { PLAN as CASTLE, buildCastle } from './castle-world.js';
import { createAlleyKit } from './town-alleys-kit.js';
import { createPlazaKit } from './town-plaza-kit.js';
import { buildPlaza, buildAnimatedDecor as plazaDecor } from './town-plaza-world.js';
import { createArcaneKit } from './town-arcane-kit.js';
import { buildAnimatedDecor as arcaneDecor } from './town-arcane-world.js';
import { createCathedralKit } from './town-cathedral-kit.js';
import { buildAnimatedDecor as cathedralDecor } from './town-cathedral-world.js';
import { createDistrictKit, GUILD } from './district-kit.js';
import { createInnKit, INN } from './district-inn.js';
import { createSmithyKit, SMITHY } from './district-smithy.js';
import { createRiverKit, riverBoat } from './town-river-kit.js';
import { createCityLevel } from './town-city-level.js';
import { createRowLayer, thin, offset, clipX } from './town-city-rows.js';
import { createQuarters } from './town-city-quarters.js';
import { createBanks } from './town-city-banks.js';
import { mergeKit, PAVE } from './town-merged.js';
import { createTownGround } from './town-city-ground.js';

// the sets whose plain stone is the town's walls' own (`wallStone`, town-merged.js kit.drawAs): the wall and the
// citadel's, their towers and gates, the castle, the bridges, the harbour's quays, the banks' walls. The painted rubble
// of the houses' stone storeys (town-textures.js) is not on them: the walls' stone is a part of its own, to come
const WALL_SETS = /^(wall|citadel|castle|bridge|harbour|banks)(-|$)/;

export const CITY = {
  seed: 31,
  // the outer wall as the wall's trial has it (town-wall.html): 25 m to its walk, towers 33 m; the citadel's 14 m and 20 m
  outer: { thick: 5, walk: 25, tower: { r: 6, top: 33 }, talus: 1.6, talusTop: 6, parapet: 1.0, step: 2.4 },
  inner: { thick: 4, walk: 14, tower: { r: 4.8, top: 20 }, talus: 1.2, talusTop: 4, parapet: 0.9, step: 2.4 },
  merlon: { high: 1.8, low: 1.0, len: 1.6, gap: 0.8 },
  gateTower: { r: 4.6, out: 6.5, side: 9.6 },                   // a tower either side of an outer gate: its middle out from the wall's, along it from the gate's
  // where each set stands (the metropolis's metres). The plaza: its own middle on the plan's (the bell tower 20 m north
  // of it, the fountain 6 m south, as the plan has them)
  plaza: { x: 0, z: 128 },
  // the guild: north of the west road, its front to it, east of the alley's steps up to the terrace
  guild: { x: -96, front: 113 },
  // the inn (district-inn.js) on the same road, west of those steps: its front to the road, its yard behind
  inn: { x: -126, front: 116.5 },
  // the smithy (district-smithy.js): north of east_valley_road in the artisan ward, its open forge porch at Alley 124
  smithy: { x: 114.2, front: 125.6 },
  // the arcane spire on its spur, its portal to the east (the road comes from there); the academy's wings along the
  // spur's north and west edges (the trial's stood east and west of a court entered over a bridge from the south: this
  // spur is entered from the east, drops away south and has the citadel's cliff to its north)
  arcane: { x: -146, z: -18 },
  // the cathedral on the citadel's east pad, its twin spires' front to the south (as the plan's block); its forecourt
  // paved to the pad's edge (the trial's ran 26 m further and had a terrace's parapets round it: this pad is level land)
  cathedral: { x: 106, z: -101 },
  // the stone bridge from the south gate over the river (the plan's line); the harbour's quay and its piers
  bridge: { x: 21, z0: 196, z1: 280, W: 9, t: 0.5, spans: [12.2, 12.6, 12.6, 12.2], pier: 3.4, spring: 1.0, crown: 7.8 },
  harbour: { x0: -121, x1: -27, face: 226.7, top: 2.5, piers: [-108, -84, -60, -38], stairs: -72 },
  // the castle on the crag: its gate (the trial's west side) to the south, where the plan's bridge comes up from the
  // citadel; its outer ward on the crag's top. The castle is 108 x 104 m, the crag's top 115 x 82: its north end stands
  // past the crag, on rock of its own (castleLand); so does its inner ward, 8 m over the outer one
  castle: { x: 8, z: -94, top: 54, skirt: 15, fore: 86 },
  // THE TOWN BUILT UP (her word: a medieval town is dense, its houses joined, alleys cutting through everywhere), quarter
  // by quarter, each on its own level of the land: its streets the plan's roads and lanes of its own between them, each
  // with rows on both sides, back to back with the next street's (depths are set so they meet); alleys across them all
  // every twenty or thirty metres; a square or two with a well; rooms bridging alleys' mouths; stone steps up the banks.
  // A lane is a line of its own (pts) or a main street's line moved to its side (line, off: m to its right going east,
  // x: from, to); depth [its right's, its left's] ([least, most] m; null: no houses that side). Roads: [the plan's id,
  // depth on its right, on its left] (going the way its points go).
  quarters: [
    // the lower town west of the plaza (the first built, 10 Dec 2026): the west road, the harbour ramp, the south road;
    // lanes S1, S2 south of the west road, N1 along the bank's foot; the plaza's three sides
    { name: 'lower-west', box: [-200, 60, 80, 192], level: [6.3, 7.75],
      roads: [['west_royal_road', [8.4, 9.6], [8.4, 8.9]], ['harbour_ramp', [7.6, 9], [7.6, 9]], ['south_bridge_city', [7.6, 9], [7.6, 9]]],
      lanes: [
        { name: 'WL0', pts: [[-192.5, 182], [-192.5, 94]], half: 1.5, depth: [[4.5, 9, { fit: true }], [4.5, 7.5, { fit: true }]] },      // (along the town wall: its west side against it)
        { name: 'S1', pts: [[-182, 153.3], [-150, 154], [-104, 153.2], [-52, 153.8]], half: 1.7, depth: [[7.8, 8.6], [8.4, 9.4]] },
        { name: 'S2', pts: [[-182, 175.4], [-124, 175.8], [-58, 175.2], [58, 175.6]], half: 1.7, depth: [[7.4, 8.0], [7.8, 8.6]] },
        { name: 'S2w', pts: [[-182, 175.4], [-124, 175.8], [-58, 175.2], [58, 175.6]], half: 1.7, depth: [[5.4, 6.2], null], again: true },      // (what is left against the wall: shallower)
        { name: 'N1', pts: [[-182, 96.3], [-140, 96.2], [-138.4, 96.2]], half: 1.5, depth: [[7.4, 8.2], [5, 16, { fit: true, tall: 'lower' }]] },      // (its north side against the lower bank's wall; the inn's yard and the guild between its two parts)
        { name: 'N1e', pts: [[-86, 96.6], [-52, 96.2]], half: 1.5, depth: [[7.4, 8.2], [5, 16, { fit: true, tall: 'lower' }]] },
      ],
      edges: [[[-47.3, 160.5], [-47.3, 95.5]], [[47.3, 95.5], [47.3, 160.5]], [[46.5, 161], [-46.5, 161]]],      // the plaza's west, east and south sides: houses on the left going along each
      edgesFit: [[[-46.4, 95.3], [-3.7, 95.3]]],      // its north side: houses against the lower bank's wall, their fronts to the square
      alleys: [[[-181, 98], [-181, 176]], [[-152, 98], [-152, 176]], [[-127.5, 131], [-127.5, 176]], [[-112, 96], [-112, 176]], [[-80, 98], [-80, 176]]],
      squares: [{ x: -127.5, z: 153.6, r: 6.2, well: true }],
      steps: ['market_north_steps', 'west_alley_steps'],
      bridges: 5 },
    // the artisans' ward east of the plaza: the east road; NE1 north of it (into the plaza by its north-east corner, the
    // bell tower at its end), SE1 south of it (into the plaza too), SE2 along the town wall; the forge square
    { name: 'lower-east', box: [44, 210, 76, 192], level: [6.0, 7.9],
      roads: [['east_valley_road', [8.6, 9.6], [8.6, 9.6]]],
      lanes: [
        { name: 'NE0', line: 'lower', off: 10.5, x: [86, 178], half: 1.6, depth: [[4.5, 8, { fit: true }], [5, 14, { fit: true, tall: 'lower' }]] },
        { name: 'NE1w', line: 'east', off: -25.5, x: [44, 98], half: 1.7, depth: [[7.8, 8.4], [4.5, 14, { fit: true, tall: 'lower' }]] },
        { name: 'NE1e', line: 'east', off: -25.5, x: [124, 200], half: 1.7, depth: [[7.8, 8.4], [4.5, 14, { fit: true, tall: 'lower' }]] },
        { name: 'SE1', line: 'east', off: 25.5, x: [44, 196], half: 1.7, depth: [[7.8, 8.4], [7.8, 8.4]] },
        { name: 'SE2', line: 'east', off: 47, x: [52, 190], half: 1.7, depth: [[7.4, 8.0], [7.6, 8.2]] },
        { name: 'SE2w', line: 'east', off: 47, x: [52, 190], half: 1.7, depth: [[5.4, 6.2], null], again: true },
      ],
      alleys: [...[72, 98, 124, 150, 176].map((x) => [[x, 93], [x, 190]]), [[111.7, 92], [111.7, 102]]],      // (from the lane at the bank's foot, plus smithy rear-gate alley)
      squares: [{ x: 124, z: 155.7, r: 7, well: true }],
      bridges: 5 },
    // the lower terrace (+16): its street the switchback's level leg and on west of it (TW0); TL1 along the foot of the
    // bank above, TL2 along its edge (its houses' backs to the lower town; the market steps come up into it, and the west
    // alley's); TL3 from the switchback's bend to the east steps; the viewpoint's square
    { name: 'terrace-low', box: [-200, 212, 14, 86], level: [15.0, 18.4],
      roads: [['switchback_leg_a', [7.2, 8.0], [9.6, 11]], ['arena_branch', [7.6, 8.4], [7.6, 8.4]]],
      lanes: [
        { name: 'WL1', pts: [[-192.5, 72], [-192.5, 40.5]], half: 1.5, depth: [[4.5, 9, { fit: true }], [4.5, 9, { fit: true }]], any: true },
        { name: 'TW0', pts: [[-63, 46.1], [-90, 45.5], [-130, 44.8], [-182, 44.2]], half: 2.6, depth: [[7.2, 8.0], [9.6, 11]] },
        { name: 'TL2e', line: 'lower', off: -2.5, x: [-190.2, -6], half: 2.0, depth: [null, [4.5, 9, { fit: true }]], paved: false },      // (the walk on the lower bank's wall: houses facing it)
        { name: 'TL2e2', line: 'lower', off: -2.5, x: [5, 59.5], half: 2.0, depth: [null, [4.5, 9, { fit: true }]], paved: false },
        { name: 'TL1w', line: 'upper', off: 10.5, x: [-182, -124], half: 1.5, depth: [[4.5, 9, { fit: true }], [5, 14, { fit: true, tall: 'upper' }]] },
        { name: 'TL1m', line: 'upper', off: 10.5, x: [-86, 3], half: 1.5, depth: [[4.5, 9, { fit: true }], [5, 14, { fit: true, tall: 'upper' }]] },
        { name: 'TL1e', line: 'upper', off: 10.5, x: [27, 62], tail: [[71, 33]], half: 1.5, depth: [[4.5, 9, { fit: true }], [5, 14, { fit: true, tall: 'upper' }]] },
        { name: 'TL2', line: 'terraceLow', off: 18.5, x: [-182, 58], half: 1.5, depth: [[4.5, 9, { fit: true }], null] },
        { name: 'TL3', pts: [[62, 49], [68, 40], [72.5, 34]], half: 1.6, depth: [[6.2, 7.0], [6.2, 7.0]] },
        { name: 'TL1x', line: 'upper', off: 10.5, x: [178, 196], half: 1.5, depth: [null, [5, 14, { fit: true, tall: 'upper' }]] },
        { name: 'TE', pts: [[186, 36], [187, 70]], half: 1.5, depth: [[6.4, 7.2], [6.4, 7.2]] },
      ],
      alleys: [...[-172, -152, -132, -86, -40, -18, 34, 50].map((x) => [[x, 36.5], [x, 86]]), [[-112, 36.5], [-112, 64]], [[0, 50], [0, 74]], [[14, 34], [14, 50]]],
      squares: [{ x: -40, z: 81.5, r: 5.5, well: true }],      // (on the walk over the lower town: a view)
      steps: ['mid_central_steps', 'east_alley_steps'],
      bridges: 6 },
    // the upper terrace (+26): its street the switchbacks' level legs (the spire at its west end); TH1 along the citadel
    // cliff's foot; east of the climbing road TH3 (the east steps come up into it) and TH4 under the cliff; the square
    // where the middle steps come up
    { name: 'terrace-high', box: [-200, 212, -48, 26], level: [24.8, 28.4],
      roads: [['switchback_leg_b', [8.0, 9.0], [8.4, 9.4]], ['switchback_leg_c', [8.0, 9.0], [8.4, 9.4]], ['arcane_branch', [7.6, 8.4], [7.6, 8.4]]],
      lanes: [
        { name: 'WL2', pts: [[-192.5, 17], [-192.5, -28]], half: 1.5, depth: [[4.5, 9, { fit: true }], [4.5, 9, { fit: true }]], any: true },
        { name: 'TH2e', line: 'upper', off: -2.5, x: [-190.2, 70], half: 2.0, depth: [null, [4.5, 9, { fit: true }]], paved: false },      // (the walk on the upper bank's wall: houses facing it)
        { name: 'TH2x', line: 'upper', off: -2.5, x: [178, 196], half: 2.0, depth: [null, [4.5, 12, { fit: true }]], paved: false },
        { name: 'TH1', line: 'terraceHigh', off: -23.6, x: [-100, 8], half: 1.5, depth: [[6.6, 7.2], [5.8, 6.4]] },
        { name: 'TH3', pts: [[18, -2.5], [40, -2.5], [56, -4], [72, -8], [100, -18], [135, -25], [190, -25]], half: 1.8, depth: [[7.6, 8.4], [7.6, 8.4]] },
        { name: 'TH4', pts: [[58, -33], [80, -35.5], [100, -37.5], [120, -39], [140, -40.5], [160, -42.5], [190, -44]], half: 1.6, depth: [[6.2, 6.8], null] },
      ],
      alleys: [...[-84, -64, -44, -24, -4].map((x) => [[x, -40], [x, 18]]), [[14, -8], [14, 9]], [[34, -8], [34, 18]], [[74, -40], [74, 3]], ...[92, 112, 132, 152, 172].map((x) => [[x, -46], [x, -12]])],
      squares: [{ x: 14, z: 3, r: 5.5, well: false }],
      bridges: 6 },
  ],
  // what the quarters leave free: the arena's ring (the metropolis's block until it is made), the academy on its spur
  free: { arena: [135, 30, 38.5], academy: [-170, -110, -52, 12] },
  // THE BANKS AS STONE WALLS (her choice, "กำแพงหินซ้อนชั้น"; town-city-banks.js): the bank between the two terraces
  // (upper) and the one between the lower terrace and the lower town (lower), each a retaining wall at its foot, a walk
  // along its top. Where each stands (its line, its runs between the stairways, ramps and the arena) and the flight up
  // each bank by the town wall are the town's plan (metropolis.json `town`, tools/town_ground.py: the land made to
  // them); here the flights along each wall's face (x: the flight's middle, dir: 1 rising east) and how tall the houses
  // against it are; wallLane: the flights by the town wall's x (the plan's, for the town's map: make-town-city-map.mjs)
  banks: {
    upper: { tall: 8.4, stairs: [{ x: -150, dir: 1 }, { x: -60, dir: 1 }, { x: 44, dir: 1 }] },
    lower: { tall: 7.4, stairs: [{ x: -160, dir: 1 }, { x: -70, dir: -1 }, { x: 140, dir: 1 }] },
    arena_edge: { stairs: [] },
    wallLane: { x: -192.5 },
  },
  castleBridge: { from: [0, -132], to: [-8, -181], W: 8, t: 0.5, spans: [[14.5, 27.5], [30.9, 43.9]] },      // from the road's end on the citadel to before the castle's gate (8 m west of the road's line: between its two towers)
};
const frameOf = (f) => { const c = Math.cos(f.yaw || 0), s = Math.sin(f.yaw || 0); return ([u, y, v]) => [f.x + u * c + v * s, (f.y || 0) + y, f.z - u * s + v * c]; };

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// ---- mid-run stone stairs along a wall walk (from y0 at z0 up/down to y1 at z1 inside [x0, x1])
function wallStairs(kit, { x0, x1, z0, z1, y0, y1 }) {
  const dz = z1 - z0, run = Math.abs(dz), rise = y1 - y0;
  if (run < 0.2 || Math.abs(rise) < 0.05) return;
  const n = Math.max(2, Math.round(Math.abs(rise) / 0.21)), dir = Math.sign(dz), stepZ = run / n, stepY = rise / n;
  const zMin = Math.min(z0, z1), zMax = Math.max(z0, z1), baseY = Math.min(y0, y1) - 0.15;
  for (let i = 0; i < n; i++) {
    const za = z0 + dir * i * stepZ, zb = z0 + dir * (i + 1) * stepZ;
    const zaClip = Math.min(za, zb) - (i === n - 1 && dir < 0 ? 0.02 : 0);
    const zbClip = Math.max(za, zb) + (i === n - 1 && dir > 0 ? 0.02 : 0);
    const yt = y0 + (i + 1) * stepY - 0.003;
    kit.M.stone.box(x0, x1, baseY, yt - 0.06, zaClip, zbClip, 'xXzZ');
    kit.M.dressing.box(x0, x1, yt - 0.06, yt, zaClip, zbClip, 'xXYzZ');
  }
  kit.solid(x0, x1, zMin - 0.02, zMax + 0.02, (u, v, out) => {
    const t = Math.min(1, Math.max(0, (v - z0) / dz)), k = Math.min(n - 1, Math.max(0, Math.floor(t * n)));
    out.push([kit.SOLID_DEEP, y0 + (k + 1) * stepY, 'stone']);
  });
}

// ---- the wall along a line of the plan: towers at its corners (with walk-through arched doors), level runs between them
// stepping with the land (with stone stairs between differing run heights)
function buildCircuit({ verts, spec, gates, ground, newSet, name, per, cannonsOn = () => false, extraDoors = null }) {
  const M = CITY.merlon, T = spec.thick, o = -T / 2, inn = T / 2, walkOff = (o + spec.parapet + inn) / 2, cannons = [];
  const sCut = Math.sqrt(Math.max(1, spec.tower.r * spec.tower.r - (T / 2) * (T / 2))) - 0.25;
  const bed = (ax, az, ux, uz, a, b) => {
    let lo = Infinity, mid = 0, n = 0;
    for (let s = a; s <= b + 1e-6; s += Math.max(0.5, (b - a) / 12)) {
      for (const d of [-T / 2 - spec.talus, 0, T / 2]) { const g = ground(ax + ux * s + uz * d, az + uz * s - ux * d); if (g < lo) lo = g; if (d === 0) { mid += g; n++; } }
    }
    return { lo, mid: mid / n };
  };
  let set = null;
  const tops = [], doorsAt = Array.from({ length: verts.length }, () => []), kitOf = [], segs = [];
  for (let i = 0; i + 1 < verts.length; i++) {
    if (i % per === 0) set = newSet(`${name}-${i / per | 0}`);
    kitOf[i] = set;
    const kit = set.kit, [ax, az] = verts[i], [bx, bz] = verts[i + 1];
    const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
    const inX = uz, inZ = -ux;                                    // inward toward walk (right of segment)
    const s0 = sCut, s1 = len - sCut;
    const mine = gates.map((g) => ({ g, d: (g.x - ax) * ux + (g.z - az) * uz, off: Math.abs((g.x - ax) * uz - (g.z - az) * ux) })).filter((q) => q.d > 8 && q.d < len - 8 && q.off < 6);
    const k = Math.max(1, Math.round((s1 - s0) / 12)), runs = [];
    for (let j = 0; j < k; j++) {
      const a = s0 + (s1 - s0) * j / k, b = s0 + (s1 - s0) * (j + 1) / k, B = bed(ax, az, ux, uz, a, b);
      const gate = mine.find((q) => q.d > a - 6 && q.d < b + 6) || null;
      const top = gate ? gate.g.baseY + spec.walk : Math.round((B.mid + spec.walk) * 10) / 10, last = runs[runs.length - 1];
      const spanOk = last && Math.max(last.hi, top) - Math.min(last.loTop, top) < spec.step;
      if (last && (spanOk || (gate && last.gate === gate))) {
        last.b = b; last.lo = Math.min(last.lo, B.lo);
        last.hi = Math.max(last.hi, top); last.loTop = Math.min(last.loTop, top);
        last.top = last.gate ? last.top : gate ? top : last.hi;
        last.gate = last.gate || gate;
      } else runs.push({ a, b, lo: B.lo, top, hi: top, loTop: top, gate });
    }
    const stairZones = [];
    runs.forEach((r, j) => {
      const fy = (r.gate ? Math.min(r.lo, r.gate.g.baseY) : r.lo) - 0.05, L = r.b - r.a;
      const gate = r.gate ? { z0: r.gate.d - r.a - r.gate.g.width / 2, z1: r.gate.d - r.a + r.gate.g.width / 2, spring: r.gate.g.baseY - fy + r.gate.g.height - r.gate.g.width / 2, mouth: 1 } : null;
      const prev = runs[j - 1], next = runs[j + 1];
      const sc = [];
      if (prev && prev.top > r.top + 0.25) {
        const sr = Math.min(L * 0.42, Math.max(2.6, (prev.top - r.top) / 0.55));
        sc.push({ z0: sr, z1: 0, y0: r.top - fy, y1: prev.top - fy });
        stairZones.push([r.a, r.a + sr + 1.5]);
      }
      if (next && next.top > r.top + 0.25) {
        const sr = Math.min(L * 0.42, Math.max(2.6, (next.top - r.top) / 0.55));
        sc.push({ z0: L - sr, z1: L, y0: r.top - fy, y1: next.top - fy });
        stairZones.push([r.b - sr - 1.5, r.b]);
      }
      kit.run([ax + ux * r.a, az + uz * r.a], [ax + ux * r.b, az + uz * r.b], fy, () => {
        kit.wall({ outer: o, inner: inn, z0: 0, z1: L, walk: r.top - fy, talus: spec.talus, talusTop: spec.talusTop, parapet: spec.parapet, merlon: M, gate });
        for (const s of sc) wallStairs(kit, { x0: o + spec.parapet + 0.04, x1: inn - 0.06, ...s });
        if (prev && prev.top < r.top - 0.05) kit.M.stone.box(o, inn, prev.top - fy - 0.4, r.top - fy - 0.1, 0, 0.02, 'z');
        if (next && next.top < r.top - 0.05) kit.M.stone.box(o, inn, next.top - fy - 0.4, r.top - fy - 0.1, L - 0.02, L, 'Z');
        if (cannonsOn(i)) for (let z = 7; z < L - 5; z += 16) {
          const ws = r.a + z;
          if (stairZones.some(([za, zb]) => ws >= za && ws <= zb)) continue;
          const c = { x: o + spec.parapet + 1.0, y: r.top - fy, z, yaw: -Math.PI / 2 };
          kit.cannon(c);
          cannons.push([ax + ux * ws + inX * (o + spec.parapet + 1.0), r.top, az + uz * ws + inZ * (o + spec.parapet + 1.0)]);
        }
      });
      if (r.gate && spec === CITY.outer) {
        const G = CITY.gateTower, g = r.gate.g;
        for (const sd of [-1, 1]) {
          const s = r.gate.d + sd * G.side, x = ax + ux * s - uz * G.out, z = az + uz * s + ux * G.out;
          tower(kit, x, z, G.r, g.baseY, g.baseY + spec.tower.top, r.top, spec, Math.atan2(ux, -uz));
        }
      }
    });
    const r0 = runs[0], rN = runs[runs.length - 1];
    (tops[i] = tops[i] || []).push(r0.top); (tops[i + 1] = tops[i + 1] || []).push(rN.top);
    const doorPtA = [ux * spec.tower.r + inX * walkOff, uz * spec.tower.r + inZ * walkOff];
    const doorPtB = [-ux * spec.tower.r + inX * walkOff, -uz * spec.tower.r + inZ * walkOff];
    doorsAt[i].push({ angle: Math.atan2(doorPtA[1], doorPtA[0]), absY: r0.top });
    doorsAt[i + 1].push({ angle: Math.atan2(doorPtB[1], doorPtB[0]), absY: rN.top });
    segs.push({ i, ax, az, bx, bz, ux, uz, inX, inZ, walkOff, len, runs, stairZones, atS: (s) => [ax + ux * s + inX * walkOff, az + uz * s + inZ * walkOff] });
  }
  function tower(kit, x, z, r, base, top, walk, sp, facing = 0, doors = null) {
    let lo = Infinity;
    const rr = r + sp.talus * 1.5;
    for (let q = 0; q < 24; q++) { const a = q / 24 * Math.PI * 2; lo = Math.min(lo, ground(x + Math.cos(a) * rr, z + Math.sin(a) * rr)); }
    const R = towerRing(r, M);
    kit.at({ x, y: base, z }, () => kit.tower({ x: 0, z: 0, r, top: top - base, foot: Math.min(0, lo - base) - 0.1, talus: sp.talus, talusTop: sp.talusTop, walk: walk - base, parapet: sp.parapet, merlon: M, phase: facing - R.m - (R.a - R.m) / 2, doors }));
  }
  verts.forEach(([x, z], i) => {
    const ts = kitOf[Math.min(i, verts.length - 2)];
    const walk = Math.max(...tops[i]), base = ground(x, z), top = Math.max(base + spec.tower.top, walk + spec.tower.top - spec.walk);
    const a = verts[Math.max(i - 1, 0)], b = verts[Math.min(i + 1, verts.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
    const rawDoors = doorsAt[i].slice();
    if (extraDoors) rawDoors.push(...extraDoors(i, x, z, base, walk, tops[i]));
    const dw = spec === CITY.outer ? 2.8 : 2.5;
    const doors = rawDoors.map((d) => ({ angle: d.angle, y: d.absY - base, w: d.w ?? dw, spring: d.spring ?? 2.4 }));
    tower(ts.kit, x, z, spec.tower.r, base, top, walk, spec, Math.atan2(nz, nx), doors.length ? doors : null);
    if (cannonsOn(i) || cannonsOn(i - 1)) { ts.kit.cannon({ x: x + nx * 3.4, y: top, z: z + nz * 3.4, yaw: Math.atan2(nx, nz) }); cannons.push([x + nx * 3.4, top, z + nz * 3.4]); }
  });
  return { cannons, segs, tops };
}

// ---- a walkable stone viaduct/stairway bridge connecting two walls or towers
function connectWallBridge(kit, { from, to, y0, y1, w = 3.2, landClear = 2.1, parStart = 0, endStop = 0.55, startCut = -0.35, deckBias = -0.004, ground }) {
  const dx = to[0] - from[0], dz = to[1] - from[1], L = Math.hypot(dx, dz);
  if (L < 0.5) return;
  const hw = w / 2, par = 0.45, ph = 1.0, landA = Math.max(startCut + 0.5, 0.9), landB = Math.max(1.2, landClear + 0.35), deep = -3.0;
  let footY = Infinity;
  for (let i = 0; i <= 12; i++) {
    const s = L * i / 12, ux = dx / L, uz = dz / L;
    for (const d of [-hw - par, 0, hw + par]) footY = Math.min(footY, ground(from[0] + ux * s - uz * d, from[1] + uz * s + ux * d));
  }
  const fy = footY + deep, sA = Math.min(landA, L * 0.25), sB = Math.max(sA + 0.5, L - landB), stairLen = sB - sA;
  const nSteps = Math.abs(y1 - y0) > 0.25 ? Math.max(2, Math.round(Math.abs(y1 - y0) / 0.21)) : 0;
  const stepZ = nSteps ? stairLen / nSteps : stairLen, stepY = nSteps ? (y1 - y0) / nSteps : 0;
  const parStop = Math.max(parStart, L - landClear), deckEnd = L + endStop;
  const yAt = (z) => {
    if (z <= sA) return y0;
    if (z >= sB || !nSteps) return y1;
    const k = Math.min(nSteps - 1, Math.max(0, Math.floor((z - sA) / stepZ)));
    return y0 + (k + 1) * stepY;
  };
  kit.run(from, to, 0, () => {
    // bridge body + treads under landing A, steps, landing B
    if (!nSteps) {
      kit.M.stone.box(-hw, hw, fy, y0 - 0.12, startCut, deckEnd, 'xXyzZ');
      kit.M.paving.box(-hw, hw, y0 - 0.12, y0 + deckBias, startCut, deckEnd, 'xXYzZ');
    } else {
      kit.M.stone.box(-hw, hw, fy, y0 - 0.12, startCut, sA, 'xXyzZ');
      kit.M.paving.box(-hw, hw, y0 - 0.12, y0 + deckBias, startCut, sA, 'xXYzZ');
      for (let i = 0; i < nSteps; i++) {
        const za = sA + i * stepZ, zb = sA + (i + 1) * stepZ, yt = y0 + (i + 1) * stepY;
        kit.M.stone.box(-hw, hw, fy, yt - 0.1, za, zb, 'xXyzZ');
        kit.M.dressing.box(-hw, hw, yt - 0.1, yt + deckBias, za, zb, 'xXYzZ');
      }
      kit.M.stone.box(-hw, hw, fy, y1 - 0.12, sB, deckEnd, 'xXyzZ');
      kit.M.paving.box(-hw, hw, y1 - 0.12, y1 + deckBias, sB, deckEnd, 'xXYzZ');
    }
    // side parapets + copings along both flanks (clipped clear of start/end landings)
    const slices = !nSteps ? [[parStart, parStop, y0]] : [
      [parStart, sA, y0],
      ...Array.from({ length: nSteps }, (_, i) => [sA + i * stepZ, sA + (i + 1) * stepZ, y0 + (i + 1) * stepY]),
      [sB, parStop, y1],
    ];
    for (const [za, zb, yy] of slices) {
      const a = Math.max(za, parStart), b = Math.min(zb, parStop);
      if (b - a < 0.05) continue;
      for (const [px0, px1] of [[-hw - par, -hw], [hw, hw + par]]) {
        kit.M.stone.box(px0, px1, fy, yy + ph, a, b, 'xXyzZ');
        kit.M.dressing.box(px0 - 0.04, px1 + 0.04, yy + ph, yy + ph + 0.12, a, b);
      }
    }
    kit.solid(-hw - par - 0.05, hw + par + 0.05, Math.min(startCut, 0), deckEnd, (x, z, out) => {
      if (x >= -hw && x <= hw) { out.push([kit.SOLID_DEEP, yAt(z), 'paving']); return; }
      if (z >= parStart && z <= parStop) out.push([kit.SOLID_DEEP, yAt(z) + ph + 0.12, 'stone']);
    });
  });
}

// ---- an open circular dressed-stone bastion corner landing turning an angled bridge 90 deg onto a host wall
function connectWallBastion(kit, { at, y, r = 2.35, openAngles, w = 3.2, ground }) {
  const [x, z] = at, ph = 1.0, rw = r + 0.45, da = Math.asin(Math.min(0.95, (w * 0.55) / r));
  let lo = ground(x, z);
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; lo = Math.min(lo, ground(x + Math.cos(a) * rw, z + Math.sin(a) * rw)); }
  const fy = lo - 3.0;
  kit.M.stone.round(x, z, r, r, fy, y - 0.01);
  kit.M.paving.ring(x, z, 0, r, y - 0.005, true);
  // solid arcs of the parapet ring leaving clean entry mouths for each connecting viaduct leg
  const cuts = [];
  for (const ang of openAngles) {
    const u = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const a = u - da, b = u + da;
    if (a < 0) { cuts.push([0, b]); cuts.push([a + Math.PI * 2, Math.PI * 2]); }
    else if (b > Math.PI * 2) { cuts.push([a, Math.PI * 2]); cuts.push([0, b - Math.PI * 2]); }
    else cuts.push([a, b]);
  }
  cuts.sort((p, q) => p[0] - q[0]);
  const merged = [];
  for (const c of cuts) { const q = merged[merged.length - 1]; if (q && c[0] <= q[1] + 1e-4) q[1] = Math.max(q[1], c[1]); else merged.push(c.slice()); }
  const arcs = [];
  let cur = 0;
  for (const [ca, cb] of merged) { if (ca > cur + 1e-4) arcs.push([cur, ca]); cur = Math.max(cur, cb); }
  if (cur < Math.PI * 2 - 1e-4) arcs.push([cur, Math.PI * 2]);
  for (const [sa, sb] of arcs) {
    kit.M.stone.round(x, z, rw, rw, fy, y + ph, sa, sb, true);
    kit.M.stone.round(x, z, r, r, y - 0.01, y + ph, sa, sb, false);
    kit.M.dressing.round(x, z, rw + 0.04, rw + 0.04, y + ph, y + ph + 0.12, sa, sb, true);
    kit.M.dressing.round(x, z, r - 0.04, r - 0.04, y + ph, y + ph + 0.12, sa, sb, false);
    kit.M.dressing.ring(x, z, r - 0.04, rw + 0.04, y + ph + 0.12, true, sa, sb);
    for (const [ang, flip] of [[sa, false], [sb, true]]) {
      const p0 = [x + Math.cos(ang) * r, fy, z + Math.sin(ang) * r], p1 = [x + Math.cos(ang) * rw, fy, z + Math.sin(ang) * rw];
      const p2 = [p1[0], y + ph + 0.12, p1[2]], p3 = [p0[0], y + ph + 0.12, p0[2]];
      if (flip) { kit.M.stone.tri(p0, p1, p2, [0, 0], [0.45, 0], [0.45, 1]); kit.M.stone.tri(p0, p2, p3, [0, 0], [0.45, 1], [0, 1]); }
      else { kit.M.stone.tri(p0, p2, p1, [0, 0], [0.45, 1], [0.45, 0]); kit.M.stone.tri(p0, p3, p2, [0, 0], [0, 1], [0.45, 1]); }
    }
  }
  kit.solid(x - rw - 0.05, x + rw + 0.05, z - rw - 0.05, z + rw + 0.05, (px, pz, out) => {
    const d = Math.hypot(px - x, pz - z);
    if (d <= r) { out.push([kit.SOLID_DEEP, y, 'paving']); return; }
    if (d <= rw + 0.02) {
      const a = ((Math.atan2(pz - z, px - x) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      if (arcs.some(([sa, sb]) => a >= sa && a <= sb)) out.push([kit.SOLID_DEEP, y + ph + 0.12, 'stone']);
    }
  });
}

// ---- the plan's lots left (the citadel's, outside the walls), each a house of the house system, detached (its front to
// the nearest road; no two neighbours alike), laid by the quarters as the rows' are
function buildHouses({ plan, ground, quarters, skip = () => false }) {
  const r = rng(CITY.seed), specs = [];
  const roads = plan.roads.flatMap((q) => q.pts);
  const inLot = (b, x, z, m) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - b.x, dz = z - b.z, u = dx * c - dz * s, v = dx * s + dz * c; return Math.abs(u) < b.w / 2 + m && Math.abs(v) < b.l / 2 + m; };
  {
    let prev = null;
    for (const b of plan.houseBlocks) {
      if (skip(b)) continue;
      // which of its four sides faces the nearest road
      let near = null, nd = Infinity;
      for (const p of roads) { const d = (p[0] - b.x) * (p[0] - b.x) + (p[1] - b.z) * (p[1] - b.z); if (d < nd) { nd = d; near = p; } }
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), ex = [c, -s], ez = [s, c], to = [near[0] - b.x, near[1] - b.z];
      let best = null;
      for (const [n, L, D] of [[ez, b.w, b.l], [[-ez[0], -ez[1]], b.w, b.l], [ex, b.l, b.w], [[-ex[0], -ex[1]], b.l, b.w]]) {
        const d = (n[0] * to[0] + n[1] * to[1]) - (D > L ? 0 : 0.01);
        if (!best || d > best.d) best = { d, n, L, D };
      }
      const { n, L, D } = best, yaw = Math.atan2(-n[0], -n[1]), fx = [Math.cos(yaw), -Math.sin(yaw)];
      const ox = b.x + n[0] * D / 2 - fx[0] * L / 2, oz = b.z + n[1] * D / 2 - fx[1] * L / 2;
      const spec = quarters.recipe(r, { L, D, detached: true, prev, ends: [true, true] });
      // an outside stair or a lean-to only where no other lot is beside that end
      const clear = (k) => { const sd = k === 0 ? -1 : 1, px = b.x + fx[0] * sd * (L / 2 + 2.4), pz = b.z + fx[1] * sd * (L / 2 + 2.4); return !plan.houseBlocks.some((q) => q !== b && inLot(q, px, pz, 1.2)); };
      if (spec.stairAt >= 0 && !clear(spec.stairAt)) spec.stairAt = -1;
      if (spec.leanAt >= 0 && !clear(spec.leanAt)) spec.leanAt = -1;
      // on the land: the highest of its ground along its front (its door's sill on the street)
      let y = -Infinity;
      for (let q = 0; q <= 4; q++) y = Math.max(y, ground(ox + fx[0] * L * q / 4 + n[0] * 0.6, oz + fx[1] * L * q / 4 + n[1] * 0.6));
      spec.out = quarters.add(spec, { x: ox, y: y + 0.02, z: oz, yaw });
      specs.push({ ...spec, zone: b.zone, at: [ox, oz], y, yaw, lot: b });
      prev = spec;
    }
  }
  return specs;
}

// ---- the castle's own land (its frame: castle-world.js's plan, the outer ward at its `ward`): the outer ward's top
// under its walls' feet and towers and a forecourt before the gate, the inner ward's platform; outside them rock falling
// steeply, for where the castle stands past the crag. -Infinity: no land of its own there
function castleLand() {
  const P = CASTLE, O = P.outer, I = P.innerWard, R = P.ramp, T = P.road.terrace, C = CITY.castle, BERM = 1.6;
  const sdBox = (x, z, x0, x1, z0, z1) => { const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1); return dx > 0 || dz > 0 ? Math.hypot(dx, dz) : -Math.min(x - x0, x1 - x, z - z0, z1 - z); };
  const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
  return (x, z) => {
    let d = sdBox(x, z, O.x0 - O.talus - BERM, O.x1 + O.talus + BERM, O.z0 - O.talus - BERM, O.z1 + O.talus + BERM);
    for (const t of [...P.cannonTowers, ...P.coneTowers]) d = Math.min(d, Math.hypot(x - t.x, z - t.z) - (t.r + O.talus + BERM));
    d = Math.min(d, sdBox(x, z, C.fore, T.x1, T.z0, T.z1));
    if (d > C.skirt) return -Infinity;
    // (rock in beds: steeper faces and narrow ledges, its edge not a line)
    const e = d > 0.4 ? d + Math.min(1, (d - 0.4) / 2) * (noise(x * 0.2, z * 0.2) - 0.5) * 2.2 : d, fall = Math.max(0, e) * 3.6;
    const plat = P.ward - (fall > 0 ? fall - 0.5 * Math.sin(2 * Math.PI * (fall / 3.1 + noise(x * 0.05, z * 0.05))) : 0);
    let si = sdBox(x, z, I.x0 - 0.4, I.x1 + 0.4, I.z0 - 0.4, I.z1 - 1.8);
    for (const t of P.innerTowers) si = Math.min(si, Math.hypot(x - t.x, z - t.z) - (t.r + 0.4));
    si = Math.min(si, sdBox(x, z, R.x, I.x0, R.z - R.len - R.landing, R.z - R.len));
    return Math.max(plat, P.inner - Math.max(0, si) * 10);
  };
}
// the castle's land where it stands over the metropolis's: drawn as rock and grass (the trial's colours), a grid of 1 m
function castlePatch(own, metroH, box) {
  const [x0, x1, z0, z1] = box, s = 1, nx = Math.round((x1 - x0) / s), nz = Math.round((z1 - z0) / s);
  const H = new Float32Array((nx + 1) * (nz + 1)), up = new Uint8Array((nx + 1) * (nz + 1));
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const x = x0 + i * s, z = z0 + j * s, a = own(x, z), b = metroH(x, z); H[i * (nz + 1) + j] = Math.max(a, b); up[i * (nz + 1) + j] = a > b + 0.03 ? 1 : 0; }
  const pos = [], col = [], rock = new THREE.Color(0x8f8a7e), grass = new THREE.Color(0x8db568), moss = new THREE.Color(0x78905a), c = new THREE.Color();
  const hash = (x, z) => { const q = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return q - Math.floor(q); };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const k = i * (nz + 1) + j, ks = [k, k + nz + 1, k + nz + 2, k + 1];
    if (!(up[ks[0]] || up[ks[1]] || up[ks[2]] || up[ks[3]])) continue;
    const P = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b], q) => [x0 + a * s, H[ks[q]], z0 + b * s]);
    const hs = P.map((p) => p[1]), steep = (Math.max(...hs) - Math.min(...hs)) / s;
    c.copy(steep > 0.8 ? rock : grass);
    if (steep > 0.8) { c.multiplyScalar(0.84 + 0.26 * hash(Math.floor(P[0][1] * 0.6), Math.floor((P[0][0] + P[0][2]) * 0.05))); if (steep < 1.9) c.lerp(moss, 0.35); }
    else c.multiplyScalar(0.93 + 0.12 * hash(Math.floor(P[0][0] / 6), Math.floor(P[0][2] / 6)));
    for (const q of [0, 3, 2, 0, 2, 1]) { pos.push(...P[q]); col.push(c.r, c.g, c.b); }      // (wound to face up: x east, z south)
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  m.name = 'castle-rock'; m.receiveShadow = true; m.castShadow = true;
  return m;
}

// ---- the castle (castle-world.js, buildCastle: its walls and towers, the keep, the palace, the church, the barracks and
// stables, the ramp, the well) and the bridge up to it from the citadel over the saddle (town-river-kit.js's bridge)
function buildCastleSet({ ground, newSet, frame, castleOpts = {} }) {
  const set = newSet('castle'), kit = set.kit, castle = createCastleKit(kit);
  kit.at(frame, () => { set.built = buildCastle(kit, castle, castleOpts); });
  set.frame = frame;
  const bs = newSet('castle-bridge'), bk = bs.kit, river = createRiverKit(bk, createCastleKit(bk)), B = CITY.castleBridge;
  const [ax, az] = B.from, [bx, bz] = B.to, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
  const y0 = ground(ax - ux, az - uz), y1 = CITY.castle.top;
  const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  const deck = (x) => y0 + (y1 - y0) * (0.25 * ease((x - 1) / (L - 2)) + 0.75 * Math.min(1, Math.max(0, (x - 1) / (L - 2))));
  const spans = B.spans.map(([a, b]) => ({ a, b, spring: deck((a + b) / 2) - 1.25 - (b - a) / 2 }));
  let foot = Infinity;
  for (let x = 0; x <= L; x += 1) foot = Math.min(foot, ground(ax + ux * x, az + uz * x));
  bk.at({ x: ax, y: 0, z: az, yaw: Math.atan2(-uz, ux) }, () => { bs.bridge = river.bridge({ L, W: B.W, t: B.t, deck, spans, foot: foot - 3, wet: -60, from: 0.4 }); });      // (its x along the line)
  bs.deck = deck;
  return [set, bs];
}

// ---- the plaza: its paving, the bell tower, the fountain, the stalls, benches, lamps and banners (town-plaza-world.js,
// buildPlaza); the land's own roads and lots frame it, so the trial's rows, its west hall and its north terrace are left out
function buildPlazaSet({ ground, newSet }) {
  const set = newSet('plaza'), kit = set.kit, castle = createCastleKit(kit), alleys = createAlleyKit(kit, castle), plaza = createPlazaKit(kit, castle, alleys);
  const f = { x: CITY.plaza.x, y: ground(CITY.plaza.x, CITY.plaza.z), z: CITY.plaza.z, yaw: 0 };
  let meta;
  kit.at(f, () => { meta = buildPlaza(kit, castle, alleys, plaza, { north: false, flanks: false, roads: false }); });
  const d = plazaDecor(meta), moving = new THREE.Group();
  moving.position.set(f.x, f.y, f.z); moving.add(d.decor);
  set.extra = [plaza.object(), moving]; set.update = d.update;
  set.frame = f; set.meta = meta;
  return set;
}

// ---- the adventurers' guild (district-kit.js), walked into; its lamps
function buildGuildSet({ ground, newSet }) {
  const set = newSet('guild'), kit = set.kit, castle = createCastleKit(kit), district = createDistrictKit(kit, castle);
  const G = CITY.guild, f = { x: G.x + GUILD.W / 2, y: ground(G.x, G.front - 6) + 0.02, z: G.front, yaw: Math.PI };
  let guild;
  kit.at(f, () => { guild = district.guildHall({ plaster: 'plaster', seed: 5 }); });
  const W = frameOf(f);
  set.frame = f; set.guild = guild; set.toWorld = W;
  set.lamps = { at: [G.x, G.front - GUILD.D / 2], reach: 7.0, indoor: 0.25, list: guild.lamps.map((l) => [...W(l), l[3]]) };
  return set;
}

// ---- the inn (district-inn.js), walked into: its taproom, its carriage way, the yard and stable behind; its lamps
function buildInnSet({ ground, newSet }) {
  const set = newSet('inn'), kit = set.kit, castle = createCastleKit(kit), district = createDistrictKit(kit, castle), inns = createInnKit(kit, castle, district);
  const I = CITY.inn, f = { x: I.x + INN.W / 2, y: ground(I.x, I.front - 8) + 0.02, z: I.front, yaw: Math.PI };
  let inn;
  kit.at(f, () => { inn = inns.inn({ seed: 7 }); });
  const W = frameOf(f);
  set.frame = f; set.inn = inn; set.toWorld = W;
  set.lamps = { at: [I.x, I.front - 6], reach: 7.0, indoor: 0.25, list: inn.lamps.map((l) => [...W(l), l[3]]) };
  return set;
}

// ---- the smithy (district-smithy.js), walked into: open forge porch, weapon shop, upper loft, rear coal yard; its lamps
function buildSmithySet({ ground, newSet }) {
  const set = newSet('smithy'), kit = set.kit, castle = createCastleKit(kit), district = createDistrictKit(kit, castle), smithies = createSmithyKit(kit, castle, district);
  const S = CITY.smithy;
  const y = Math.max(ground(S.x, S.front - 8), ground(S.x, S.front - SMITHY.lot)) + 0.03;
  const f = { x: S.x + SMITHY.W / 2, y, z: S.front, yaw: Math.PI };
  let smithy;
  kit.at(f, () => {
    smithy = smithies.smithy({ seed: 9 });
    kit.M.paving.box(-0.6, SMITHY.W + 0.6, -0.35, 0.02, -1.8, -0.02, 'xXzZY');
  });
  const W = frameOf(f);
  set.frame = f; set.smithy = smithy; set.toWorld = W;
  set.lamps = { at: [S.x, S.front - SMITHY.D / 2], reach: 7.0, indoor: 0.25, list: smithy.lamps.map((l) => [...W(l), l[3]]) };
  return set;
}

// ---- the arcane spire and its academy (town-arcane-kit.js), laid out for this spur
function buildArcaneSet({ ground, newSet }) {
  const set = newSet('arcane'), kit = set.kit, castle = createCastleKit(kit), alleys = createAlleyKit(kit, castle), arcane = createArcaneKit(kit, castle, alleys);
  const A = CITY.arcane, y = ground(A.x, A.z), f = { x: A.x, y, z: A.z, yaw: Math.PI / 2 };      // (its portal, local +z, to the east)
  let meta;
  kit.at(f, () => { meta = arcane.spire(); });
  kit.at({ x: A.x, y, z: A.z }, () => {
    // the court, paved round the spire's square from the wings to the spur's east and south edges
    arcane.paving({ x0: -17, x1: 30, z0: -16.5, z1: 27, y: 0.03, xCuts: [-17, -11.4, -5, 0, 5, 11.4, 18, 24, 30], zCuts: [-16.5, -11.4, -5, 0, 5, 11.4, 17, 22, 27],
      isDark: (cx, cz, i, j) => (cx > 11.4 && Math.abs(cz) < 5) || ((i + j) % 2 === 0 && cz > 11.4), skip: (cx, cz) => Math.abs(cx) < 11.39 && Math.abs(cz) < 11.39 });
    // the wings: one along the north edge, its cloister to the court (south); one along the west edge, its cloister east
    kit.at({ x: 15, z: -16.5, yaw: Math.PI }, () => arcane.academyWing({ L: 30, D: 12, turretEnd: 'south' }));
    kit.at({ x: -17, z: -14, yaw: -Math.PI / 2 }, () => arcane.academyWing({ L: 30, D: 12, turretEnd: 'north' }));
    for (const [lx, lz] of [[16, -5.5], [16, 5.5], [26, -5.5], [26, 5.5], [-8, 16], [8, 16]]) kit.at({ x: lx, y: 0.03, z: lz }, () => arcane.arcaneLamp());
    for (const [bx, bz, yaw] of [[4, 20, 0], [-6, 20, 0]]) kit.at({ x: bx, y: 0.03, z: bz, yaw }, () => arcane.stoneBench());
    for (const [fx, fz, yaw] of [[28.5, -6.6, 0], [28.5, 6.6, Math.PI]]) kit.at({ x: fx, y: 0.03, z: fz, yaw }, () => arcane.academyBanner());
  });
  // its moving parts (the gold rings, the crystal, the orrery in the rotunda): made at the trial's place (0, -6), moved here
  const d = arcaneDecor(meta), moving = new THREE.Group();
  moving.position.set(A.x, y, A.z + 6); moving.add(d.decor);
  const W = frameOf(f);
  set.extra = [arcane.object(), moving]; set.update = d.update;
  set.frame = f; set.meta = meta;
  set.lamps = { at: [A.x, A.z], reach: 11.5, indoor: 0.34, list: meta.lamps.map((l) => [...W(l), l[3]]) };
  return set;
}

// ---- the cathedral (town-cathedral-kit.js), walked into; its bells, its lamps
function buildCathedralSet({ ground, newSet }) {
  const set = newSet('cathedral'), kit = set.kit, castle = createCastleKit(kit), cath = createCathedralKit(kit, castle);
  const C = CITY.cathedral, f = { x: C.x, y: ground(C.x, C.z), z: C.z, yaw: 0 };
  let meta;
  kit.at(f, () => {
    cath.paving({ x0: -37, x1: 37, z0: -33, z1: 38, y: 0.03, xCuts: [-37, -21.5, -16.5, -6.5, 6.5, 16.5, 21.5, 37], zCuts: [-33, -25, -15, 5, 14, 17.8, 28, 38],
      isDark: (cx, cz, i, j) => (Math.abs(cx) < 6.5 && cz > 17.8) || ((i + j) % 2 === 0 && Math.abs(cx) > 21.5),
      skip: (cx, cz) => (cz >= -25 && cz <= 17.8 && Math.abs(cx) < 16.45) || (cz >= -25 && cz <= -15 && Math.abs(cx) < 21.45) || (cz < -25 && Math.abs(cx) < 7.65) });
    meta = cath.cathedral();
    for (const [lx, lz] of [[-8.5, 24], [8.5, 24], [-25, 22], [25, 22]]) kit.at({ x: lx, y: 0.03, z: lz }, () => cath.cathedralLamp());
    for (const [bx, bz, yaw] of [[-20.5, 26, Math.PI / 2], [20.5, 26, -Math.PI / 2], [-20.5, 34, Math.PI / 2], [20.5, 34, -Math.PI / 2]]) kit.at({ x: bx, y: 0.03, z: bz, yaw }, () => cath.stoneBench());
    for (const [fx, fz, yaw] of [[-16.8, 19.8, 0], [16.8, 19.8, Math.PI], [-16.8, 33, 0], [16.8, 33, Math.PI]]) kit.at({ x: fx, y: 0.03, z: fz, yaw }, () => cath.cathedralBanner());
  });
  const d = cathedralDecor(meta), moving = new THREE.Group(), W = frameOf(f);
  moving.position.set(f.x, f.y, f.z); moving.add(d.decor);
  set.extra = [cath.object(), moving]; set.update = d.update;
  set.frame = f; set.meta = meta;
  set.lamps = { at: [C.x, C.z - 4], reach: 14.0, indoor: 0.36, list: meta.lamps.map((l) => [...W(l), l[3]]) };
  return set;
}

// ---- the stone bridge over the river from the south gate, and the harbour: the quay's face, water stairs, timber piers,
// boats moored (town-river-kit.js); the river is the metropolis's own
function buildRiverSet({ ground, newSet }) {
  const set = newSet('bridge'), kit = set.kit, castle = createCastleKit(kit), river = createRiverKit(kit, castle);
  const B = CITY.bridge, L = B.z1 - B.z0;
  // the water's edges along its line: its first arch springs at the north one
  let za = B.z0, zb = B.z1;
  for (let z = B.z0; z < B.z1; z += 0.2) if (ground(B.x, z) < 0) { za = z; break; }
  for (let z = B.z1; z > B.z0; z -= 0.2) if (ground(B.x, z) < 0) { zb = z; break; }
  const spans = [], total = B.spans.reduce((a, b) => a + b, 0) + B.pier * (B.spans.length - 1);
  { let a = (za + zb) / 2 - B.z0 - total / 2; for (const w of B.spans) { spans.push({ a, b: a + w, spring: B.spring }); a += w + B.pier; } }
  const y0 = ground(B.x, B.z0 - 1), y1 = ground(B.x, B.z1 + 1), xc = (za + zb) / 2 - B.z0;
  const ease = (t) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, t)))) / 2;
  const deck = (x) => (x <= xc ? y0 + (B.crown - y0) * ease((x - 4) / (xc - 4)) : B.crown - (B.crown - y1) * ease((x - xc) / (L - 3 - xc)));
  kit.at({ x: B.x, y: 0, z: B.z0, yaw: -Math.PI / 2 }, () => { set.bridge = river.bridge({ L, W: B.W, t: B.t, deck, spans, from: 0.4 }); });      // (its x south)
  set.deck = deck;

  const hs = newSet('harbour'), hk = hs.kit, hc = createCastleKit(hk), hr = createRiverKit(hk, hc), H = CITY.harbour;
  hs.quay = hr.quay({ line: [[H.x0, H.face], [H.x1, H.face]], top: H.top, foot: -6, rings: 9, bollards: 14, ends: [true, true] });
  // the quay's top from the land's edge out to its coping (the land falls away under it before the face)
  let zl = H.face - 8;
  for (let z = H.face; z > H.face - 10; z -= 0.2) { let ok = true; for (let x = H.x0; x <= H.x1; x += 4) if (ground(x, z) < H.top - 0.06) { ok = false; break; } if (ok) { zl = z; break; } }
  hk.M.paving.box(H.x0, H.x1, H.top - 0.3, H.top + 0.02, zl - 0.6, H.face - 0.5, 'Y');
  hk.solid(H.x0, H.x1, zl - 0.6, H.face, (u, v, o) => o.push([-40, H.top + 0.02, 'paving']));
  hk.at({ x: H.stairs, y: 0.35, z: H.face, yaw: 0 }, () => hr.waterStairs({ run: 6.4, rise: H.top - 0.35, w: 1.8, landing: 2.2, under: 1.6 }));
  hs.piers = H.piers.map((x) => { let p; hk.at({ x, y: 0, z: H.face, yaw: -Math.PI / 2 }, () => { p = hr.pier({ L: 15, w: 3.2, top: H.top, bed: (u) => ground(x, H.face + u) }); }); return { x, z: H.face, L: 15, ...p }; });
  // boats moored, in the harbour's own kit (still: the metropolis's river is drawn flat): two barges, three rowboats
  const boat = (kind, x, z, yaw, opt = {}) => hk.at({ x, y: 0, z, yaw }, () => riverBoat(hk, { kind, ...opt }));
  boat('barge', (H.piers[1] + H.piers[2]) / 2, H.face + 1.35 + 0.14, 0);                                 // alongside the quay, against its fenders
  boat('barge', H.piers[0] + 1.6 + 1.35 + 0.14, H.face + 8, -Math.PI / 2, { L: 11.5 });                    // along the first pier
  boat('rowboat', H.piers[2] + 1.6 + 0.68 + 0.14, H.face + 11.5, -Math.PI / 2 + 0.05);
  boat('rowboat', H.piers[3] - 1.6 - 0.68 - 0.14, H.face + 10, -Math.PI / 2 - 0.04);
  boat('rowboat', H.stairs + 1.2, H.face + 1.8 + 2.35, Math.PI / 2 + 0.06);
  return [set, hs];
}

// ---- the town built up (CITY.quarters; town-city-rows.js): every quarter's ways first (so the rows of one see the
// lanes of the next), then its rows: the plaza's sides, its roads, its lanes; each house laid by the quarters (whole
// near her, light far off). What stands still in a quarter (its lanes and alleys paved, its squares and wells, rooms
// over alleys' mouths, stone steps) in a set of its own
function buildQuarters({ plan, ground, newSet, keeps, rows, quarters, banks, bankOf, land, paint = false, courts = [] }) {
  const road = (id) => plan.roads.find((q) => q.id === id), flat = (q) => thin(q.pts.map((p) => [p[0], p[1]]));
  // the main streets' lines (going east), for lanes laid beside them
  const LINES = {
    east: flat(road('east_valley_road')).filter((p) => p[0] < 212),
    terraceLow: [[-185, 44.2], [-130, 44.8], [-90, 45.5], [-63, 46.1], ...flat(road('switchback_leg_a')).filter((p) => p[1] < 56 && p[0] < 64).reverse()],
    terraceHigh: flat(road('switchback_leg_b')).filter((p) => p[1] < 8),
  };
  LINES.terraceHigh.push(...flat(road('switchback_leg_c')).filter((p) => p[0] < 18 && p[1] > -13));
  LINES.upper = bankOf.upper.face; LINES.lower = bankOf.lower.face;
  // the banks' walls first (their flights are places no house may stand), and a flight up each bank by the town wall
  {
    const set = newSet('banks'), kit = set.kit, alleys = createAlleyKit(kit, createCastleKit(kit));
    for (const [k, b] of Object.entries(bankOf)) {
      const built = banks.build(kit, alleys, b, { stairs: CITY.banks[k].stairs, land });
      keeps.push(...built.keeps); courts.push(...built.courts);
    }
    for (const f of banks.flights()) keeps.push(banks.flight(kit, alleys, f).keep);
  }
  const TALL = { upper: CITY.banks.upper.tall, lower: CITY.banks.lower.tall };
  // a side of a lane: [least, most] or [least, most, { fit, tall }]
  const sideOf = (d, any) => { const o = d[2] || {}; return { depth: [d[0], d[1]], fit: !!o.fit, tall: TALL[o.tall] || o.tall || 0, level: any ? [-20, 80] : null }; };
  const lineOf = (l) => (l.pts ? l.pts : [...(l.head || []), ...clipX(offset(LINES[l.line], l.off), l.x[0], l.x[1]), ...(l.tail || [])]);
  for (const Q of CITY.quarters) for (const l of Q.lanes) l.line && (l.pts = lineOf(l), l.line = null);
  // every way first: the plan's roads, every quarter's lanes and alleys; the squares kept
  for (const q of plan.roads) rows.way(thin(q.pts.map((p) => [p[0], p[1]])), q.half + 0.15);
  for (const Q of CITY.quarters) {
    for (const l of Q.lanes) if (!l.again) rows.way(l.pts, l.half);
    for (const a of Q.alleys) rows.way(a, 1.2);
    for (const S of Q.squares || []) rows.keep((x, z) => (x - S.x) * (x - S.x) + (z - S.z) * (z - S.z) < S.r * S.r);
  }
  for (const f of keeps) rows.keep(f);
  const out = [];
  for (const Q of CITY.quarters) {
    const set = newSet(Q.name), kit = set.kit, castle = createCastleKit(kit), alleys = createAlleyKit(kit, castle);
    const [x0, x1, z0, z1] = Q.box;
    rows.level(Q.level[0], Q.level[1]);
    rows.within((x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
    const g0 = rows.gaps.length, h0 = rows.specs.length;
    // the rows: the plaza's sides, the roads, the lanes
    for (const e of Q.edges || []) rows.row(e, { half: 0, sides: [-1], depth: [9, 10.6], setback: 0.6 });
    for (const e of Q.edgesFit || []) rows.row(e, { half: 0, sides: [-1], depth: [5, 14], setback: 0.3, fit: true, tall: TALL.lower });
    for (const [id, dr, dl] of Q.roads) { const q = road(id), pts = flat(q); if (dr) rows.row(pts, { half: q.half, sides: [1], depth: dr }); if (dl) rows.row(pts, { half: q.half, sides: [-1], depth: dl }); }
    for (const l of Q.lanes) { if (l.depth[0]) rows.row(l.pts, { half: l.half, sides: [1], ...sideOf(l.depth[0], l.any) }); if (l.depth[1]) rows.row(l.pts, { half: l.half, sides: [-1], ...sideOf(l.depth[1], l.any) }); }
    // the lanes and alleys paved (each stretch at the land's height under it, on this quarter's level), the squares
    // (paint: none of these boxes; the ground under them is painted, town-city-ground.js)
    const pave = paint ? () => {} : (pts, half) => {
      for (let i = 0; i + 1 < pts.length; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len / 8));
        for (let k = 0; k < n; k++) {
          const a = [ax + (bx - ax) * k / n, az + (bz - az) * k / n], b = [ax + (bx - ax) * (k + 1) / n, az + (bz - az) * (k + 1) / n];
          let y = -Infinity, lo = Infinity;
          for (let q = 0; q <= 4; q++) { const g = ground(a[0] + (b[0] - a[0]) * q / 4, a[1] + (b[1] - a[1]) * q / 4); y = Math.max(y, g); lo = Math.min(lo, g); }
          const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
          if (lo < Q.level[0] - 0.3 || y > Q.level[1] || mx < x0 || mx > x1 || mz < z0 || mz > z1 || banks.fillAt(mx, mz) > -Infinity) continue;      // (a bank's walk is paved with it)
          kit.run(a, b, y, (L) => kit.M.paving.box(-half, half, -0.3, 0.035 + 0.004 * ((i + k) % 3), -0.02, L + 0.02, 'xXYzZ'));      // (its edges and ends faced: where the next stretch lies lower, no ground shows between)
        }
      }
    };
    for (const l of Q.lanes) if (!l.again && l.paved !== false) pave(l.pts, l.half + 0.8);          // (out to the houses' fronts: their setback is paved too)
    for (const a of Q.alleys) pave(a, 1.2 + 0.35);
    for (const S of Q.squares || []) {
      const y = ground(S.x, S.z);
      if (!paint) kit.M.paving.box(S.x - S.r, S.x + S.r, y - 0.3, y + 0.05, S.z - S.r, S.z + S.r, 'Y');
      if (S.well) kit.at({ x: S.x + 2.2, y: y + 0.05, z: S.z - 1.2 }, () => castle.well());
    }
    // rooms bridging alleys' mouths (the widest streets' first): a round arch over the alley, a storey on it
    const PL = ['plasterWhite', 'plaster', 'plasterOchre'], RF = ['tileBrown', 'tileOchre', 'slate'];
    rows.gaps.slice(g0).filter((g) => g.w > 2.0 && g.w < 3.3).slice(0, Q.bridges || 0).forEach((g, i) => {
      const y = ground(g.o[0], g.o[1]) + 0.02, y0 = 3.5;
      kit.at({ x: g.o[0], y, z: g.o[1], yaw: g.yaw }, () => kit.at({ z: 0.6 }, () => alleys.bridgeRoom({ w: g.w, d: 5.4, y0, storeys: [2.7], pitch: 52, plaster: PL[i % PL.length], roof: RF[i % RF.length], spring: y0 - 0.4 - g.w / 2 })));
    });
    // stone steps on the stairways up the banks, a face of stone on each side
    for (const id of Q.steps || []) {
      const q = road(id), a = q.pts[0], b = q.pts[q.pts.length - 1], run = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / run, uz = (b[1] - a[1]) / run, w = q.half * 2;
      // (the flight's frame: its x up along the way, its z across it from one edge)
      const yaw = Math.atan2(-uz, ux);
      kit.at({ x: a[0] - Math.sin(yaw) * w / 2, y: a[2] + 0.1, z: a[1] - Math.cos(yaw) * w / 2, yaw }, () => alleys.stairs({ run, rise: b[2] - a[2], w, landing: 0, left: 'side', right: 'side' }));
    }
    set.houses = rows.specs.length - h0;
    out.push(set);
  }
  rows.within(null);
  return out;
}

// ---- the metropolis's massing, cut away where a set stands: a mesh's triangles whose middles fall in `gone` left out
function carve(mesh, gone) {
  const g = mesh.geometry, p = g.attributes.position.array, nrm = g.attributes.normal ? g.attributes.normal.array : null;
  const keepP = [], keepN = [];
  for (let i = 0; i < p.length; i += 9) {
    const x = (p[i] + p[i + 3] + p[i + 6]) / 3, z = (p[i + 2] + p[i + 5] + p[i + 8]) / 3;
    if (gone(x, z)) continue;
    for (let q = 0; q < 9; q++) { keepP.push(p[i + q]); if (nrm) keepN.push(nrm[i + q]); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(keepP, 3));
  if (nrm) out.setAttribute('normal', new THREE.Float32BufferAttribute(keepN, 3));
  g.dispose();
  mesh.geometry = out;
  mesh.visible = keepP.length > 0;
}

export async function createCityWorld({ onStep = async () => {}, ground: groundLook = null } = {}) {
  // groundLook (town-city.html: her kerb, or &edge=…; ?ground=0: none): the ground as one surface (town-city-ground.js);
  // groundLook.tone: her picture's tone may be laid on it (town-tone.js)
  PAVE.world.value = groundLook ? 1 : 0;
  const metro = await createMetropolisWorld({ onStep });
  const plan = metro.plan, metroH = metro.level.heightAt;
  // the land: the metropolis's, and the castle's own where that stands higher (its frame: the trial's x to the north)
  const CF = { x: CITY.castle.x, y: CITY.castle.top - CASTLE.ward, z: CITY.castle.z, yaw: Math.PI / 2 }, ownCastle = castleLand(), CO = CASTLE.outer, sk = CITY.castle.skirt + 9;
  const castleBox = [CF.x + CO.z0 - sk, CF.x + CO.z1 + sk, CF.z - CO.x1 - sk, CF.z - CITY.castle.fore + sk];
  const castleH = (x, z) => ownCastle(-(z - CF.z), x - CF.x) + CF.y;
  const ground0 = (x, z) => { const g = metroH(x, z); return x > castleBox[0] && x < castleBox[1] && z > castleBox[2] && z < castleBox[3] ? Math.max(g, castleH(x, z)) : g; };
  // the banks between the levels, where the town's plan has them (the land made to it: tools/town_ground.py); their walks
  // are the town's ground too
  const banks = createBanks({ town: plan.town, land: ground0 });
  const bankOf = { upper: banks.bank('upper'), lower: banks.bank('lower'), arena_edge: banks.bank('arena_edge') };
  const ground = (x, z) => Math.max(ground0(x, z), banks.fillAt(x, z));
  const metroColliders = metro.level.colliders.slice();           // (the massing's: taken before its blocks are switched off its own level)
  metro.setBlocks(false);
  metro.massingGroup.visible = true;

  // ---- the sets, each in a kit of its own (sealed right after building so raw JS vertex arrays don't pile up on iOS)
  const sets = [];
  const newSet = (name) => {
    const s = { name, kit: createWallKit(), object: null };
    if (WALL_SETS.test(name)) s.kit.drawAs = { stone: 'wallStone' };          // (the same look, a material of its own: town-textures.js)
    sets.push(s); return s;
  };
  const seal = () => {
    for (const s of sets) if (!s.object) {
      s.object = mergeKit(s.kit, { name: s.name, free: true });
      for (const mk of Object.values(s.kit.M)) { mk.p = []; mk.n = []; mk.u = []; }
    }
  };
  // where a set stands (the metropolis's massing is cut away there): discs [x, z, r] and bands [ax, az, bx, bz, half]
  const discs = [], bands = [];

  await onStep('กำแพงเมือง หอคอย ประตู');
  const outerVerts = plan.walls.outer.map((p) => p.slice());
  outerVerts[outerVerts.length - 1] = [72, -206, 50];           // clear Castle East Wall (x = 60) cleanly before NE bridge
  const innerVerts = plan.walls.inner.map((p) => p.slice());
  innerVerts[innerVerts.length - 1] = [154, -126, 37];           // clear Outer Seg 15 and Cathedral pad before IE bridge
  const gatesOf = (w) => plan.gates.filter((g) => g.wall === w);
  const west = (i) => i >= 3 && i <= 6;                           // the stampede field's side: cannons along it
  let nwDoorY = 73.0, neDoorY = 71.2;
  const outerCircuit = buildCircuit({
    verts: outerVerts, spec: CITY.outer, gates: gatesOf('outer'), ground, newSet, name: 'wall', per: 6, cannonsOn: west,
    extraDoors: (i, x, z, base, walk, walks) => {
      if (i === 0) {
        nwDoorY = Math.min(walks[0], Math.max(69.5, (walks[0] + 68.0) / 2));
        return [{ angle: 0, absY: nwDoorY, w: 2.8, spring: 2.4 }];
      }
      if (i === outerVerts.length - 1) {
        neDoorY = Math.min(walks[0], Math.max(69.5, (walks[0] + 68.0) / 2));
        return [{ angle: Math.PI, absY: neDoorY, w: 2.8, spring: 2.4 }];
      }
      return [];
    },
  });
  const cannons = outerCircuit.cannons;
  const pickAnchor = (seg, preferLast) => {
    const r = preferLast ? seg.runs[seg.runs.length - 1] : seg.runs[0];
    let lo = Math.max(r.a + 1.5, 8.5), hi = Math.min(r.b - 1.5, seg.len - 8.5);
    for (const [za, zb] of seg.stairZones) {
      if (zb <= lo || za >= hi) continue;
      if (za - 1.5 - lo >= hi - (zb + 1.5)) hi = Math.min(hi, za - 1.5);
      else lo = Math.max(lo, zb + 1.5);
    }
    const s = hi > lo ? (lo + hi) * 0.5 : (r.a + r.b) * 0.5;
    const [x, z] = seg.atS(s);
    return { s, x, z, y: r.top };
  };
  const iwSeg = outerCircuit.segs[1], iwA = pickAnchor(iwSeg, true);
  const iwElbow = [iwA.x + iwSeg.inX * 6.5, iwA.z + iwSeg.inZ * 6.5];
  const ieSeg = outerCircuit.segs[15], ieA = pickAnchor(ieSeg, false);
  const ieElbow = [ieA.x + ieSeg.inX * 6.5, ieA.z + ieSeg.inZ * 6.5];
  const innerCircuit = buildCircuit({
    verts: innerVerts, spec: CITY.inner, gates: gatesOf('inner'), ground, newSet, name: 'citadel', per: 6,
    extraDoors: (i, x, z, base, walk, walks) => {
      if (i === 0) return [{ angle: Math.atan2(iwElbow[1] - z, iwElbow[0] - x), absY: walks[0], w: 2.6, spring: 2.4 }];
      if (i === innerVerts.length - 1) return [{ angle: Math.atan2(ieElbow[1] - z, ieElbow[0] - x), absY: walks[0], w: 2.6, spring: 2.4 }];
      return [];
    },
  });
  // 4 connector routes (Castle NW, Castle NE, InnerW L-viaduct, InnerE L-viaduct) closing the full 360° walkable wall loop + inner citadel links
  const iwAng = Math.atan2(iwElbow[1] - innerVerts[0][1], iwElbow[0] - innerVerts[0][0]);
  const ieAng = Math.atan2(ieElbow[1] - innerVerts[5][1], ieElbow[0] - innerVerts[5][0]);
  const iwFrom = [innerVerts[0][0] + Math.cos(iwAng) * 3.7, innerVerts[0][1] + Math.sin(iwAng) * 3.7];
  const ieFrom = [innerVerts[5][0] + Math.cos(ieAng) * 3.7, innerVerts[5][1] + Math.sin(ieAng) * 3.7];
  const wallElbows = [
    { at: iwElbow, y: iwA.y, from: iwFrom, to: [iwA.x, iwA.z] },
    { at: ieElbow, y: ieA.y, from: ieFrom, to: [ieA.x, ieA.z] },
  ];
  const wallLinks = [
    { from: [outerVerts[0][0] + 4.8, outerVerts[0][1]], to: [-41.5, -206], y0: nwDoorY, y1: 68.0, w: 3.0, landClear: 1.6 },
    { from: [outerVerts[outerVerts.length - 1][0] - 4.8, outerVerts[outerVerts.length - 1][1]], to: [57.5, -206], y0: neDoorY, y1: 68.0, w: 3.0, landClear: 1.6 },
    { from: iwFrom, to: iwElbow, y0: innerCircuit.tops[0][0], y1: iwA.y, w: 3.2, landClear: 2.30, endStop: -1.4 },
    { from: iwElbow, to: [iwA.x, iwA.z], y0: iwA.y, y1: iwA.y, w: 3.2, parStart: 2.30, startCut: 1.4, landClear: 1.5, endStop: -0.35, deckBias: -0.008 },
    { from: ieFrom, to: ieElbow, y0: innerCircuit.tops[5][0], y1: ieA.y, w: 3.2, landClear: 2.30, endStop: -1.4 },
    { from: ieElbow, to: [ieA.x, ieA.z], y0: ieA.y, y1: ieA.y, w: 3.2, parStart: 2.30, startCut: 1.4, landClear: 1.5, endStop: -0.35, deckBias: -0.008 },
  ];
  {
    const linksSet = newSet('wall-links');
    for (const b of wallLinks) connectWallBridge(linksSet.kit, { ...b, ground });
    for (const e of wallElbows) connectWallBastion(linksSet.kit, {
      at: e.at, y: e.y, r: 2.35, w: 3.2, ground,
      openAngles: [Math.atan2(e.from[1] - e.at[1], e.from[0] - e.at[0]), Math.atan2(e.to[1] - e.at[1], e.to[0] - e.at[0])],
    });
  }
  seal();
  for (const w of [outerVerts, innerVerts]) for (let i = 0; i + 1 < w.length; i++) bands.push([w[i][0], w[i][1], w[i + 1][0], w[i + 1][1], 11]);
  for (const b of wallLinks) bands.push([b.from[0], b.from[1], b.to[0], b.to[1], 6]);
  for (const g of plan.gates) discs.push([g.x, g.z, 22]);

  await onStep('ปราสาทบนผาหิน');
  const castleOpts = { towerDoors: true, sideOpenings: { east: [[14.0, 18.0]], west: [[90.0, 94.0]] } };
  const [castle, castleBridge] = buildCastleSet({ ground, newSet, frame: CF, castleOpts });
  castle.extra = [castlePatch(castleH, metroH, castleBox)];
  seal();
  discs.push([0, -232, 80]);
  bands.push([0, CITY.castleBridge.from[1] + 4, 0, CITY.castleBridge.to[1] - 14, 10]);
  await onStep('จัตุรัสกลาง หอระฆัง');
  const plaza = buildPlazaSet({ ground, newSet });
  seal();
  discs.push([CITY.plaza.x, CITY.plaza.z - 20, 15], [CITY.plaza.x, CITY.plaza.z + 6, 11]);
  await onStep('กิลด์นักผจญภัย');
  const guild = buildGuildSet({ ground, newSet });
  const inn = buildInnSet({ ground, newSet });
  await onStep('โรงตีเหล็ก');
  const smithy = buildSmithySet({ ground, newSet });
  seal();
  discs.push([-106, 108, 24], [CITY.smithy.x, CITY.smithy.front - SMITHY.lot / 2, 16]);
  await onStep('หอคอยเวทและสถาบัน');
  const arcane = buildArcaneSet({ ground, newSet });
  seal();
  discs.push([CITY.arcane.x, CITY.arcane.z, 36]);
  await onStep('มหาวิหาร');
  const cathedral = buildCathedralSet({ ground, newSet });
  seal();
  discs.push([CITY.cathedral.x, CITY.cathedral.z + 5, 46]);
  await onStep('สะพานหิน ท่าเรือ');
  const [bridge, harbour] = buildRiverSet({ ground, newSet });
  seal();
  bands.push([CITY.bridge.x, CITY.bridge.z0 - 6, CITY.bridge.x, CITY.bridge.z1 + 4, 9], [CITY.harbour.x0 - 4, CITY.harbour.face - 6, CITY.harbour.x1 + 4, CITY.harbour.face - 6, 12], [CITY.harbour.x0 - 4, CITY.harbour.face + 10, CITY.harbour.x1 + 4, CITY.harbour.face + 10, 12]);

  await onStep('ย่านต่างๆ: บ้านติดกันเป็นแถว ซอกตรอก');
  // (houses stand against the town wall's inner face, as a town's did; its corner towers a little further off)
  const inBox = (x, z, x0, x1, z0, z1) => x > x0 && x < x1 && z > z0 && z < z1, WALL = CITY.outer.thick / 2 + 1.0, TOWER = CITY.outer.tower.r + 2.2;
  const wallNear = (x, z) => {
    const w = outerVerts;
    for (let i = 0; i + 1 < w.length; i++) { const vx = w[i + 1][0] - w[i][0], vz = w[i + 1][1] - w[i][1], t = Math.min(1, Math.max(0, ((x - w[i][0]) * vx + (z - w[i][1]) * vz) / (vx * vx + vz * vz))), dx = x - w[i][0] - vx * t, dz = z - w[i][1] - vz * t; if (dx * dx + dz * dz < WALL * WALL) return true; }
    return w.some(([tx, tz]) => (x - tx) * (x - tx) + (z - tz) * (z - tz) < TOWER * TOWER);
  };
  // every house of the town: laid light now, whole near her (town-city-quarters.js); the rows of every quarter on one layer
  const quarters = createQuarters({ box: [-300, 300, -300, 360], cell: 40 });
  const rows = createRowLayer({ recipe: quarters.recipe, place: quarters.add, ground, rng: rng(CITY.seed + 7) });
  const F = CITY.free, courts = [];
  const quarterSets = buildQuarters({ plan, ground, newSet, rows, quarters, banks, bankOf, land: ground0, paint: !!groundLook, courts, keeps: [
    (x, z) => inBox(x, z, CITY.plaza.x - 46.6, CITY.plaza.x + 46.6, CITY.plaza.z - 32.6, CITY.plaza.z + 32.6),                     // the plaza
    (x, z) => inBox(x, z, CITY.guild.x - GUILD.W / 2 - 1.6, CITY.guild.x + GUILD.W / 2 + 1.6, CITY.guild.front - GUILD.D - 1.5, CITY.guild.front + 2),      // the guild
    (x, z) => inBox(x, z, CITY.inn.x - INN.W / 2 - 1.6, CITY.inn.x + INN.W / 2 + 1.6, CITY.inn.front - INN.lot - 1.5, CITY.inn.front + 2),              // the inn and its yard
    (x, z) => inBox(x, z, CITY.smithy.x - SMITHY.W / 2 - 1.2, CITY.smithy.x + SMITHY.W / 2 + 1.2, CITY.smithy.front - SMITHY.lot - 0.8, CITY.smithy.front + 2),      // the smithy and its coal yard
    wallNear,
    (x, z) => plan.gates.some((g) => (x - g.x) * (x - g.x) + (z - g.z) * (z - g.z) < 15 * 15),
    (x, z) => (x - F.arena[0]) * (x - F.arena[0]) + (z - F.arena[1]) * (z - F.arena[1]) < F.arena[2] * F.arena[2],
    (x, z) => inBox(x, z, ...F.academy),
  ] });
  seal();
  await onStep('บ้านทุกล็อตของผัง');
  // (a lot inside the walls below the citadel is left out: the quarters' rows stand there; so is one a set stands on)
  const DENSE = new Set(['guild_quarter', 'market_rim', 'artisan_ward', 'terraced_alleys_low', 'terraced_alleys_high']);
  const taken = (b) => DENSE.has(b.zone) || (Math.abs(b.x - CITY.guild.x) < GUILD.W / 2 + 5 && b.z > CITY.guild.front - GUILD.D - 5 && b.z < CITY.guild.front + 4);
  const houses = buildHouses({ plan, ground, quarters, skip: taken });
  quarters.finish();
  for (const b of plan.houseBlocks) discs.push([b.x, b.z, Math.hypot(b.w, b.l) / 2 + 1.2]);

  // ---- the massing left: what no set stands on
  await onStep('ผังอาคารที่ยังไม่มีชุดจริง');
  const gone = (x, z) => {
    if (rows.at(x, z)) return true;
    for (const [cx, cz, r] of discs) if ((x - cx) * (x - cx) + (z - cz) * (z - cz) < r * r) return true;
    for (const [ax, az, bx, bz, h] of bands) {
      const vx = bx - ax, vz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))), dx = x - ax - vx * t, dz = z - az - vz * t;
      if (dx * dx + dz * dz < h * h) return true;
    }
    return false;
  };
  const box = new THREE.Box3(), mid = new THREE.Vector3();
  for (const m of metro.massingGroup.children) {
    if (m.name.startsWith('mass_')) carve(m, gone);
    else { box.setFromObject(m); box.getCenter(mid); if (gone(mid.x, mid.z)) m.visible = false; }      // (its moving parts: the bell, the rings …)
  }
  const blockColliders = metroColliders.filter((c) => !gone(c[0], c[1]));

  // ---- the ground as one surface (her "พื้นผืนเดียว"; town-city-ground.js): what is paved painted on the land
  // itself (the plan's roads out to the houses' fronts, every lane, alley and square, the flights' courts, the plaza, the
  // quay's pad, and each built-up quarter throughout on its own level), the houses' feet and the walls' as what the
  // paving meets and where grime gathers; the land's every piece
  // drawn by its material (lit as the kit's stone, the sun's shadows on it: no second drawing of it for its shadows)
  let townGround = null;
  if (groundLook) {
    await onStep('พื้นเมืองผืนเดียว');
    const paved = [], walls = [], cut = 5;
    const stairs = new Set(CITY.quarters.flatMap((Q) => Q.steps || []));      // (the stairways up the banks are stone steps: nothing painted round them)
    for (const q of plan.roads) if (q.paved && !stairs.has(q.id)) paved.push({ line: thin(q.pts.map((p) => [p[0], p[1]]), 0.25), r: q.half + 0.8 });
    for (const Q of CITY.quarters) {
      for (const l of Q.lanes) if (!l.again && l.paved !== false) paved.push({ line: l.pts, r: l.half + 0.8 });
      for (const a of Q.alleys) paved.push({ line: a, r: 1.55 });
      for (const S of Q.squares || []) paved.push({ disc: [S.x, S.z], r: S.r });
    }
    for (const c of courts) paved.push({ poly: c });
    const PX = CITY.plaza, H = CITY.harbour;
    paved.push({ poly: [[PX.x - 46.6, PX.z - 32.6], [PX.x + 46.6, PX.z - 32.6], [PX.x + 46.6, PX.z + 32.6], [PX.x - 46.6, PX.z + 32.6]] });
    paved.push({ poly: [[H.x0, 211], [H.x1, 211], [H.x1, H.face], [H.x0, H.face]] });
    // (a house's feet: from its frame's corner, L along its front (the frame's x), D in (its z))
    for (const s of [...rows.specs, ...houses]) if (s.L && s.D) walls.push({ box: [s.at[0], s.at[1], Math.cos(s.yaw), -Math.sin(s.yaw), s.L, s.D] });
    // (the town's walls to the foot of their batter, open where a gate is; the banks' walls along their faces)
    for (const [w, S] of [[outerVerts, CITY.outer], [innerVerts, CITY.inner]]) for (let i = 0; i + 1 < w.length; i++) {
      const [ax, az] = w[i], [bx, bz] = w[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, gaps = [];
      for (const g of plan.gates) { const t = (g.x - ax) * ux + (g.z - az) * uz; if (t > -cut && t < L + cut && Math.abs((g.x - ax) * uz - (g.z - az) * ux) < 2) gaps.push([t - g.width / 2 - 1, t + g.width / 2 + 1]); }
      let s = 0;
      for (const [g0, g1] of gaps.sort((p, q) => p[0] - q[0])) { if (g0 > s) walls.push({ line: [[ax + ux * s, az + uz * s], [ax + ux * g0, az + uz * g0]], r: S.thick / 2 + S.talus }); s = Math.max(s, g1); }
      if (s < L) walls.push({ line: [[ax + ux * s, az + uz * s], [bx, bz]], r: S.thick / 2 + S.talus });
    }
    for (const b of Object.values(bankOf)) for (const r of b.runs) walls.push({ line: r.face, r: 0.05 });
    const Pwalk = plan.town.profile.walk;
    const swRoads = plan.roads.filter((q) => /^switchback_leg_[abc]$/.test(q.id));
    for (const b of Object.values(bankOf)) for (const r of b.runs) {
      const ends = [[r.x0, r.face[0][1], -1]];
      if (r.x1 < 200) ends.push([r.x1, r.face[r.face.length - 1][1], 1]);
      for (const [xe, fz, sDir] of ends) if (!b.joins.some((xj) => Math.abs(xj - xe) < 0.05)) walls.push({ line: [[xe - sDir * 0.25, fz - Pwalk], [xe - sDir * 0.25, fz]], r: 0.25 });      // (none where another run goes on: the walk is one)
    }
    // (the stairways: not their way's own paving, which followed the land's ragged slope beside them, but a border either
    // side paved however the land slopes, flaring out round their top and foot into the ways they meet: her "บางจุด ปิด
    // ไม่ สนิท", a stairway's head with grass right up to it)
    const sloped = [];
    for (const id of stairs) {
      const q = plan.roads.find((r) => r.id === id), a = q.pts[0], b = q.pts[q.pts.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
      const at = (o, u, v) => [o[0] + ux * u - uz * v, o[1] + uz * u + ux * v], w0 = q.half + 1.5, w1 = q.half + 4.5;
      sloped.push({ line: [[a[0], a[1]], [b[0], b[1]]], r: w0 });
      for (const [o, s] of [[b, 1], [a, -1]]) sloped.push({ poly: [at(o, -s * 7, -w0), at(o, 0, -w1), at(o, s * 2, -w1), at(o, s * 2, w1), at(o, 0, w1), at(o, -s * 7, w0)] });
    }
    for (const q of swRoads) sloped.push({ line: thin(q.pts.map((p) => [p[0], p[1]]), 0.25), r: q.half + 0.35 });
    for (const b of Object.values(bankOf)) for (const r of b.runs) {
      const ends = [[r.x0, r.face[0][1], -1]];
      if (r.x1 < 200) ends.push([r.x1, r.face[r.face.length - 1][1], 1]);
      for (const [xe, fz, sDir] of ends) for (const q of swRoads) {
        const reach = q.half + 3.2;
        const hits = q.pts.filter(([rx, rz]) => rz >= fz - Pwalk - 1.5 && rz <= fz + 0.8 && (rx - xe) * sDir > 0 && (rx - xe) * sDir < reach).map(([rx, rz]) => [rx, Math.min(rz, fz - 0.15)]).sort((a, c) => a[1] - c[1]);
        if (hits.length >= 2) {
          const zStart = Math.max(fz - Pwalk - 0.8, hits[0][1] - 0.8), zEnd = hits[hits.length - 1][1];
          sloped.push({ poly: [[xe, zStart], ...hits, [xe, zEnd]] });
        }
      }
      if (b === bankOf.lower) {
        const faceZ = (x) => {
          const pts = r.face;
          if (x <= pts[0][0]) return pts[0][1];
          for (let i = 0; i + 1 < pts.length; i++) if (x <= pts[i + 1][0]) return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * (x - pts[i][0]) / Math.max(1e-6, pts[i + 1][0] - pts[i][0]);
          return pts[pts.length - 1][1];
        };
        const swA = swRoads.find((q) => q.id === 'switchback_leg_a');
        if (swA) {
          const hits = swA.pts.filter(([rx, rz]) => rx >= r.x0 && rx <= r.x1 + 7.2 && rz >= faceZ(r.x1) && rz > faceZ(Math.min(rx, r.x1)) && rz - faceZ(Math.min(rx, r.x1)) < swA.half + 9.0).sort((a, c) => a[0] - c[0]);
          if (hits.length >= 2) {
            const wxList = [...new Set(hits.map(([rx]) => Math.min(rx, r.x1)))].sort((a, c) => c - a);
            const wallPts = wxList.map((wx) => [wx, faceZ(wx) - 0.2]);
            sloped.push({ poly: [...hits.map(([rx, rz]) => [rx, rz]), ...wallPts] });
          }
        }
      }
    }
    townGround = createTownGround({ rect: [-236, 244, -300, 240], paved, sloped, walls, areas: CITY.quarters.map((Q) => ({ box: Q.box, level: Q.level })), edge: groundLook.edge, land: metro.terrainGroup.children.find((m) => m.isMesh).material, heightAt: ground0,
      // (her picture's tone, town-city.html?tone=: the ways may be sand, the squares, the plaza and the courts flagged throughout)
      tone: !!groundLook.tone, open: groundLook.tone ? paved.filter((q) => !q.line) : null });
    for (const m of metro.terrainGroup.children) if (m.isMesh) m.material = townGround.material;
  }

  // ---- the sun's shadows on the land: the metropolis's land is drawn by a shader of its own that takes none, so each of
  // its near pieces is drawn once more as the shadows alone (not with the ground as one surface: its material takes them)
  const shade = new THREE.ShadowMaterial({ color: 0x1b2836, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const shadows = new THREE.Group();
  shadows.name = 'land-shadows';
  const P = plan.land.play;
  for (const m of metro.terrainGroup.children) {
    if (!m.isMesh || townGround) continue;
    box.setFromObject(m);
    if (box.max.x < -250 || box.min.x > 250 || box.max.z < -320 || box.min.z > 300) continue;      // (the town and its banks)
    const s = new THREE.Mesh(m.geometry, shade);
    s.position.copy(m.position); s.rotation.copy(m.rotation); s.scale.copy(m.scale);
    s.receiveShadow = true; s.renderOrder = 1;
    shadows.add(s);
  }

  // ---- her level: the land, every set's solids, the colliders
  await onStep('ทางเดินของ Vivi ทั้งเมือง');
  const kindOf = { water: 'sand' };
  const solids = [], colliders = blockColliders.slice();
  for (const s of sets) { solids.push(...s.kit.solids); colliders.push(...s.kit.colliders); if (s.moreSolids) solids.push(...s.moreSolids); }
  solids.push(...quarters.kit.solids); colliders.push(...quarters.kit.colliders);
  const places = plan.places.map((p) => ({ name: p.label, label: p.label, key: p.id, x: p.x, z: p.z, heading: p.yaw, yaw: p.yaw, y: p.y }));      // (as the metropolis's page has them: its map reads label and key)
  // (the plan's first place stands where the plaza's banner posts now are: a few steps back down the south road, the
  // tower before her)
  places[0].x = 9.2; places[0].z = 166; places[0].y = ground(9.2, 166); places[0].heading = places[0].yaw = Math.atan2(-9.2, -58);
  // (a place of the plan's that falls on one of its own lots: moved out before the house's front)
  for (const q of places) for (const h of houses) {
    const b = h.lot, c = Math.cos(b.yaw), sn = Math.sin(b.yaw), dx = q.x - b.x, dz = q.z - b.z, u = dx * c - dz * sn, v = dx * sn + dz * c;
    if (Math.abs(u) < b.w / 2 + 1.5 && Math.abs(v) < b.l / 2 + 1.5) {
      const n = [-Math.sin(h.yaw), -Math.cos(h.yaw)], d = Math.max(b.w, b.l) / 2 + 3.5;          // (the way its front faces)
      q.x = b.x + n[0] * d; q.z = b.z + n[1] * d; q.y = ground(q.x, q.z);
    }
  }
  // (and one that falls on a house of the lower town's rows: out before its front, onto its street)
  for (const q of places) { const h = rows.at(q.x, q.z); if (h) { q.x -= h.n[0] * (h.v + 3.2); q.z -= h.n[1] * (h.v + 3.2); q.y = ground(q.x, q.z); } }
  // and into the sets themselves + each walkable wall station along the 360° circuit
  {
    const yawTo = (dx, dz) => Math.atan2(dx, dz);
    const add = (key, label, [x, y, z], heading) => places.push({ name: label, label, key, x, z, heading, yaw: heading, y });
    const art = places.find((p) => p.key === 'artisan_ward');
    if (art) { art.x = 113.0; art.z = 132.4; art.y = ground(113.0, 132.4); art.heading = art.yaw = yawTo(1.4, -7.2); }
    const westW = places.find((p) => p.key === 'west_wall');
    if (westW) { westW.x = -204.5; westW.y = 31.5; }
    const pf = frameOf(plaza.frame), gf = guild.toWorld, af = frameOf(arcane.frame), cf = frameOf(CF), CB = CITY.castleBridge, H = CITY.harbour;
    add('set_bell', '🔔 ระเบียงหอระฆัง (+39 ม.)', pf([-0.6, plaza.meta.galleryY + 0.03, -20]), yawTo(0, 1));
    add('set_guild', '🍺 ในกิลด์ หน้าเคาน์เตอร์', gf(guild.guild.spots.counter), yawTo(0, -1));
    add('set_inn', '🍻 ในโรงเตี๊ยม หน้าบาร์', inn.toWorld(inn.inn.spots.bar), yawTo(0, -1));
    add('set_smithy', '🔥 ในโรงตีเหล็ก หน้าเตาหลอม', smithy.toWorld(smithy.smithy.spots.forge), yawTo(3.5, -3.0));
    add('set_smithy_shop', '⚔️ ในร้านอาวุธโรงตีเหล็ก', smithy.toWorld(smithy.smithy.spots.shop), yawTo(-2.2, -3.6));
    add('set_spire_in', '🔮 ในหอคอยเวท', af([0, 0.05, 6.5]), yawTo(-1, 0));
    add('set_cathedral', '⛪ ในมหาวิหาร', frameOf(cathedral.frame)([0, 0.2, 9]), yawTo(0, -1));
    add('set_spire_top', '✨ ยอดหอคอยเวท (+45 ม.)', af([0, arcane.meta.crownY, -1.6]), yawTo(1, 0));
    add('set_castle_bridge', '🌉 สะพานขึ้นปราสาท', [CB.from[0], ground(CB.from[0], CB.from[1] + 6), CB.from[1] + 6], yawTo(CB.to[0] - CB.from[0], CB.to[1] - CB.from[1]));
    add('set_castle_inner', '🏰 ลานปราสาทชั้นใน', cf([166, CASTLE.inner, -6]), yawTo(0, -1));
    add('set_pier', '⚓ ปลายท่าเรือไม้', [H.piers[1], H.top, H.face + 12.5], yawTo(0, 1));
    add('set_wall_gate', '🚪 หน้าประตูเมืองตะวันตก (นอกเมือง)', [-236, ground(-236, 122), 122], yawTo(1, 0));
    const wallAt = (seg, s, dir = 1) => {
      const [wx, wz] = seg.atS(s);
      const r = seg.runs.find((q) => s >= q.a && s <= q.b) || seg.runs[0];
      return { pos: [wx, r.top, wz], yaw: yawTo(seg.ux * dir, seg.uz * dir) };
    };
    const wNW = wallAt(outerCircuit.segs[1], 54, 1);
    add('wall_nw', '⛰️ กำแพงพายัพ (วิวหอคอยเวท)', wNW.pos, wNW.yaw);
    const wHb = wallAt(outerCircuit.segs[8], 68, 1);
    add('wall_harbour', '⚓ กำแพงเหนือท่าเรือ (+31.5 ม.)', wHb.pos, wHb.yaw);
    const wS = wallAt(outerCircuit.segs[9], 28, 1);
    add('wall_south', '🌉 กำแพงประตูสะพานใต้ (+31.5 ม.)', wS.pos, wS.yaw);
    const wE = wallAt(outerCircuit.segs[12], 40, 1);
    add('wall_east', '🌄 กำแพงตะวันออก (+31.5 ม.)', wE.pos, wE.yaw);
    const wNE = wallAt(outerCircuit.segs[15], 15, 1);
    add('wall_ne', '🛡️ กำแพงอีสาน & ลานประลอง', wNE.pos, wNE.yaw);
    const wIn = wallAt(innerCircuit.segs[2], 50, 1);
    add('wall_inner', '🏛️ กำแพงปราการชั้นใน (+51 ม.)', wIn.pos, wIn.yaw);
    add('wall_north_castle', '👑 กำแพงหลวงปราสาท (+68 ม.)', [57.5, 68.0, -242], yawTo(0, 1));
  }
  const level = createCityLevel({
    ground, kindAt: (x, z) => { const k = metro.level.surfaceAt(x, z); return townGround && k === 'grass' && townGround.pavedAt(x, z) < 0 ? (townGround.sandAt(x, z) ? 'earth' : 'stone') : kindOf[k] || k; },      // (her steps on the painted paving sound of stone; with her picture's tone, of earth on the ways' sand)
    waterLevel: plan.waterLevel || 0,
    solids, colliders, play: P, spawn: { x: places[0].x, z: places[0].z, yaw: places[0].heading, y: places[0].y }, places, farDrop: 60,
  });
  level.map = new URL('./assets/maps/town-city-map.json', import.meta.url).href;
  let blocks = true;
  const allColliders = colliders;

  await onStep('หิน ไม้ หลังคา');
  const object = new THREE.Group();
  object.name = 'city';
  object.add(metro.object, shadows);
  // (what is flat on a wall or the ground, thin, or inside throws no shadow worth its draw: each mesh not drawn into the
  // sun's map is a draw less a frame)
  const FLAT = /^(paving|inPaving|doorWood|iron|glass|stained|water|shutter\w+|hall\w+|parchment|leather|glow|flame|roundels|steel|pavingDark|fountainWater|clockDial|gold|crystalShell|organBrass|carpetRed|roseGlass)$/;
  seal();
  for (const s of sets) {
    object.add(s.object);
    for (const e of s.extra || []) object.add(e);
    for (const o of [s.object, ...(s.extra || [])]) o.traverse((m) => { if (m.isMesh && FLAT.test(m.name)) m.castShadow = false; });
  }
  // the lamps inside (town-wall-kit.js, LAMPS: one set a page): those of the inside she is nearest
  const insides = sets.filter((s) => s.lamps).map((s) => s.lamps);
  let lit = null, time = 0;
  const light = (at) => {
    let best = insides[0];
    for (const q of insides) if (Math.hypot(q.at[0] - at.x, q.at[1] - at.z) < Math.hypot(best.at[0] - at.x, best.at[1] - at.z)) best = q;
    if (best !== lit) { lit = best; LAMPS.uLampReach.value = best.reach; LAMPS.uIndoor.value = best.indoor; }
    LAMPS.uTime.value = time;
    LAMPS.uLamps.value.forEach((v, i) => { const l = lit.list[i]; if (l) v.set(l[0], l[1], l[2], l[3] * (0.92 + 0.05 * Math.sin(time * 9.1 + i * 1.7) + 0.03 * Math.sin(time * 21.3 + i))); else v.set(0, -999, 0, 0); });
  };
  light({ x: plan.spawn.x, z: plan.spawn.z });
  level.lookFrom = (cam) => { if (cam) light(cam.position); };
  // the houses: whole round where she starts, before the first frame (and the shaders' warm-up)
  object.add(quarters.object);
  quarters.settle({ x: places[0].x, y: places[0].y + 1.6, z: places[0].z });

  return {
    metro, plan, config: CITY, level, object, places, sets, houses, rows, quarters, quarterSets, banks, bankOf, cannons, plaza, guild, inn, smithy, arcane, cathedral, bridge, harbour, castle, castleBridge, ground, townGround,
    walls: { outer: outerVerts, inner: innerVerts, bridges: wallLinks, elbows: wallElbows },
    districtAt: metro.districtAt,
    setBlocks(on) { blocks = !!on; metro.massingGroup.visible = blocks; },
    get blocksVisible() { return blocks; },
    update(dt, at, eye = at) {
      time += dt;
      metro.update(dt);
      for (const s of sets) if (s.update) s.update(dt);
      if (eye) { light(eye); quarters.update(eye); }
      if (at) level.focus(at.x, at.z);
    },
    counts() { let tris = 0, meshes = 0; object.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { meshes++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } }); return { tris, meshes, sets: sets.length, solids: solids.length, colliders: allColliders.length }; },
  };
}
