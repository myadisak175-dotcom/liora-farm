// town-city-world.js
// The whole town on one land (town-city.html). The user, 10 Dec 2026, asked whether the trials' houses should change to
// the new ones: "รวมงานที่ทำเข้าด้วยกันก่อนค่ะ จะได้เห็นภาพรวม" (first bring the work together, to see the whole). Every set
// of the town made so far, each tried on a page of its own, stands here at its place on the metropolis land
// (docs/metropolis-plan.md; metropolis-world.js: its heightmap, its river, its plan of walls, gates, lots and districts):
// the stone wall, its towers and gates along the plan's lines (town-wall-kit.js); the new houses on the plan's lots
// (town-houses-kit.js); the plaza, its bell tower and fountain (town-plaza-kit.js); the guild and the inn (district-kit.js,
// district-inn.js); the cathedral (town-cathedral-kit.js); the arcane spire and its academy (town-arcane-kit.js); the stone bridge and the harbour (town-river-kit.js); the castle on
// its crag and a bridge up to it (castle-kit.js). Where no real set exists yet (the library, the arena, the villas …)
// the metropolis's own blocks stay, so what is left to make is seen too. What each set needed to fit, what did not (the
// hill quarter), and how to add the next: docs/town-kit.md, *The whole town on the metropolis land*.
// Since her word the same day ("Medieval town มันต้องแน่นไหม อันนี้ dead air เต็มไปหมดเลย", "มันติดกัน เป็นซอกตรอก ลัดไป
// นู้นนี่นั้นได้หมด", "ขอจุดนำสายตาเด่นๆ"): the lower town, from the west gate to the plaza, is built up (CITY.lower,
// buildLowerTown; town-city-rows.js): rows wall to wall along its roads and lanes, alleys across them, rooms over
// alleys' mouths, a well's square, stone steps up the bank. The rest of the town is a house a lot until it is built up too.
//
//   const world = await createCityWorld({ onStep })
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
import { createHouseKit } from './town-houses-kit.js';
import { createPlazaKit } from './town-plaza-kit.js';
import { buildPlaza, buildAnimatedDecor as plazaDecor } from './town-plaza-world.js';
import { createArcaneKit } from './town-arcane-kit.js';
import { buildAnimatedDecor as arcaneDecor } from './town-arcane-world.js';
import { createCathedralKit } from './town-cathedral-kit.js';
import { buildAnimatedDecor as cathedralDecor } from './town-cathedral-world.js';
import { createDistrictKit, GUILD } from './district-kit.js';
import { createInnKit, INN } from './district-inn.js';
import { createRiverKit, riverBoat } from './town-river-kit.js';
import { createCityLevel } from './town-city-level.js';
import { createRowLayer, thin } from './town-city-rows.js';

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
  // THE LOWER TOWN, BUILT UP (her word: a medieval town is dense, its houses joined, alleys cutting through everywhere):
  // from the west gate to the plaza and down to the south wall. Its streets: the plan's roads; lanes of its own between
  // them (S1, S2 south of the west road, N1 along the bank's foot), each with rows on both sides, back to back with the
  // next street's; alleys across them all every thirty metres or so; the plaza's three sides built up. Depths are set so
  // the rows of two streets meet back to back. A small square with a well where S1 meets an alley; rooms bridging some of
  // the alleys' mouths on the west road; stone steps on the two stairways up the bank (the hill quarter's kit).
  lower: {
    box: [-200, 62, 88, 190], level: [6.3, 7.75], wall: 8,
    roads: [['west_royal_road', [8.4, 9.6], [8.4, 8.9]], ['harbour_ramp', [7.6, 9], [7.6, 9]], ['south_bridge_city', [7.6, 9], [7.6, 9]]],      // [id, depth on its right, on its left]
    lanes: [
      { name: 'S1', pts: [[-196, 153.2], [-150, 154], [-104, 153.2], [-52, 153.8]], half: 1.7, depth: [[7.8, 8.6], [8.4, 9.4]] },
      { name: 'S2', pts: [[-190, 175.4], [-124, 175.8], [-58, 175.2], [58, 175.6]], half: 1.7, depth: [[7.4, 8.0], [7.8, 8.6]] },
      { name: 'N1', pts: [[-196, 96.4], [-140, 96.2], [-84, 96.6], [-52, 96.2]], half: 1.5, depth: [[7.4, 8.2], null] },
    ],
    edges: [[[-47.3, 160.5], [-47.3, 95.5]], [[47.3, 95.5], [47.3, 160.5]], [[46.5, 161], [-46.5, 161]]],      // the plaza's west, east and south sides: houses on the left going along each
    alleys: [[[-181, 97], [-181, 176]], [[-152, 97], [-152, 176]], [[-127.5, 131], [-127.5, 176]], [[-112, 96], [-112, 176]], [[-80, 97], [-80, 176]]],
    well: { x: -127.5, z: 153.6, r: 6.2 },
    steps: ['market_north_steps', 'west_alley_steps'],
    bridges: 5,
  },
  castleBridge: { from: [0, -132], to: [-8, -181], W: 8, t: 0.5, spans: [[14.5, 27.5], [30.9, 43.9]] },      // from the road's end on the citadel to before the castle's gate (8 m west of the road's line: between its two towers)
};
const frameOf = (f) => { const c = Math.cos(f.yaw || 0), s = Math.sin(f.yaw || 0); return ([u, y, v]) => [f.x + u * c + v * s, (f.y || 0) + y, f.z - u * s + v * c]; };

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// ---- the wall along a line of the plan: towers at its corners, level runs between them stepping with the land
function buildCircuit({ verts, spec, gates, ground, newSet, name, per, cannonsOn = () => false }) {
  const M = CITY.merlon, T = spec.thick, o = -T / 2, inn = T / 2, cannons = [];
  // the land under a stretch of the wall's bed (its lowest, and its height along the middle)
  const bed = (ax, az, ux, uz, a, b) => {
    let lo = Infinity, mid = 0, n = 0;
    for (let s = a; s <= b + 1e-6; s += Math.max(0.5, (b - a) / 12)) {
      for (const d of [-T / 2 - spec.talus, 0, T / 2]) { const g = ground(ax + ux * s + uz * d, az + uz * s - ux * d); if (g < lo) lo = g; if (d === 0) { mid += g; n++; } }
    }
    return { lo, mid: mid / n };
  };
  let set = null;
  const tops = [], kitOf = [];                                   // each corner's wall heads (the runs meeting it); each run's set
  for (let i = 0; i + 1 < verts.length; i++) {
    if (i % per === 0) set = newSet(`${name}-${i / per | 0}`);
    kitOf[i] = set;
    const kit = set.kit, [ax, az] = verts[i], [bx, bz] = verts[i + 1];
    const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
    const s0 = spec.tower.r - 1.2, s1 = len - spec.tower.r + 1.2;
    const mine = gates.map((g) => ({ g, d: (g.x - ax) * ux + (g.z - az) * uz, off: Math.abs((g.x - ax) * uz - (g.z - az) * ux) })).filter((q) => q.d > 8 && q.d < len - 8 && q.off < 6);
    // level runs: pieces of about 12 m, each at its own height over the land, joined where they differ by less than a step
    const k = Math.max(1, Math.round((s1 - s0) / 12)), runs = [];
    for (let j = 0; j < k; j++) {
      const a = s0 + (s1 - s0) * j / k, b = s0 + (s1 - s0) * (j + 1) / k, B = bed(ax, az, ux, uz, a, b);
      const gate = mine.find((q) => q.d > a - 6 && q.d < b + 6) || null;
      const top = gate ? gate.g.baseY + spec.walk : Math.round((B.mid + spec.walk) * 10) / 10, last = runs[runs.length - 1];
      if (last && (Math.abs(last.top - top) < spec.step || (gate && last.gate === gate) )) { last.b = b; last.lo = Math.min(last.lo, B.lo); last.top = last.gate ? last.top : gate ? top : Math.max(last.top, top); last.gate = last.gate || gate; }
      else runs.push({ a, b, lo: B.lo, top, gate });
    }
    runs.forEach((r, j) => {
      const fy = (r.gate ? Math.min(r.lo, r.gate.g.baseY) : r.lo) - 0.05, L = r.b - r.a;
      const gate = r.gate ? { z0: r.gate.d - r.a - r.gate.g.width / 2, z1: r.gate.d - r.a + r.gate.g.width / 2, spring: r.gate.g.baseY - fy + r.gate.g.height - r.gate.g.width / 2, mouth: 1 } : null;
      kit.run([ax + ux * r.a, az + uz * r.a], [ax + ux * r.b, az + uz * r.b], fy, () => {
        kit.wall({ outer: o, inner: inn, z0: 0, z1: L, walk: r.top - fy, talus: spec.talus, talusTop: spec.talusTop, parapet: spec.parapet, merlon: M, gate });
        // where the next run's head is lower (or the one before): this one's end, closed
        const prev = runs[j - 1], next = runs[j + 1];
        if (prev && prev.top < r.top - 0.05) kit.M.stone.box(o, inn, prev.top - fy - 0.4, r.top - fy - 0.1, 0, 0.02, 'z');
        if (next && next.top < r.top - 0.05) kit.M.stone.box(o, inn, next.top - fy - 0.4, r.top - fy - 0.1, L - 0.02, L, 'Z');
        if (cannonsOn(i)) for (let z = 7; z < L - 5; z += 16) { const c = { x: o + spec.parapet + 1.0, y: r.top - fy, z, yaw: -Math.PI / 2 }; kit.cannon(c); cannons.push([ax + ux * (r.a + z), r.top, az + uz * (r.a + z)]); }
      });
      // a gate's two towers, out from the wall either side of it
      if (r.gate && spec === CITY.outer) {
        const G = CITY.gateTower, g = r.gate.g;
        for (const sd of [-1, 1]) {
          const s = r.gate.d + sd * G.side, x = ax + ux * s - uz * G.out, z = az + uz * s + ux * G.out;      // (the outside: on the right going along the line)
          tower(kit, x, z, G.r, g.baseY, g.baseY + spec.tower.top, r.top, spec, Math.atan2(ux, -uz));
        }
      }
    });
    (tops[i] = tops[i] || []).push(runs[0].top); (tops[i + 1] = tops[i + 1] || []).push(runs[runs.length - 1].top);
  }
  // the towers at its corners: each over the higher of the wall heads that meet it, its foot on the land's lowest round it
  function tower(kit, x, z, r, base, top, walk, sp, facing = 0) {
    let lo = Infinity;
    const rr = r + sp.talus * 1.5;
    for (let q = 0; q < 24; q++) { const a = q / 24 * Math.PI * 2; lo = Math.min(lo, ground(x + Math.cos(a) * rr, z + Math.sin(a) * rr)); }
    const R = towerRing(r, M);
    kit.at({ x, y: base, z }, () => kit.tower({ x: 0, z: 0, r, top: top - base, foot: Math.min(0, lo - base) - 0.1, talus: sp.talus, talusTop: sp.talusTop, walk: walk - base, parapet: sp.parapet, merlon: M, phase: facing - R.m - (R.a - R.m) / 2 }));
  }
  verts.forEach(([x, z], i) => {
    const ts = kitOf[Math.min(i, verts.length - 2)];                // (in the kit of the run that leaves it)
    const walk = Math.max(...tops[i]), base = ground(x, z), top = Math.max(base + spec.tower.top, walk + spec.tower.top - spec.walk);
    // the way out of the town at this corner: the right of the line through it
    const a = verts[Math.max(i - 1, 0)], b = verts[Math.min(i + 1, verts.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
    tower(ts.kit, x, z, spec.tower.r, base, top, walk, spec, Math.atan2(nz, nx));
    if (cannonsOn(i) || cannonsOn(i - 1)) { ts.kit.cannon({ x: x + nx * 3.4, y: top, z: z + nz * 3.4, yaw: Math.atan2(nx, nz) }); cannons.push([x + nx * 3.4, top, z + nz * 3.4]); }
  });
  return cannons;
}

// ---- the plan's lots, each a house of the house system (its front to the nearest road; no two neighbours alike)
function buildHouses({ plan, ground, newSet, skip = () => false }) {
  const r = rng(CITY.seed), specs = [], byZone = new Map();
  const roads = plan.roads.flatMap((q) => q.pts);
  // (a kit a part of the town, not a zone: a kit is a mesh a material, and the houses use some twenty-five)
  const PART = { guild_quarter: 'lower', market_rim: 'lower', artisan_ward: 'lower', terraced_alleys_low: 'terraces', terraced_alleys_high: 'terraces', noble_quarter: 'citadel', cathedral_close: 'citadel' };
  for (const b of plan.houseBlocks) { const k = PART[b.zone] || 'outside'; if (!byZone.has(k)) byZone.set(k, []); byZone.get(k).push(b); }
  const inLot = (b, x, z, m) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - b.x, dz = z - b.z, u = dx * c - dz * s, v = dx * s + dz * c; return Math.abs(u) < b.w / 2 + m && Math.abs(v) < b.l / 2 + m; };
  for (const [zone, lots] of byZone) {
    const set = newSet(`houses-${zone}`);
    if (!set.houses) { set.castle = createCastleKit(set.kit); set.houses = createHouseKit(set.kit, set.castle); }
    let prev = null;
    for (const b of lots) {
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
      const spec = set.houses.recipe(r, { L, D, detached: true, prev, ends: [true, true] });
      // an outside stair or a lean-to only where no other lot is beside that end
      const clear = (k) => { const sd = k === 0 ? -1 : 1, px = b.x + fx[0] * sd * (L / 2 + 2.4), pz = b.z + fx[1] * sd * (L / 2 + 2.4); return !plan.houseBlocks.some((q) => q !== b && inLot(q, px, pz, 1.2)); };
      if (spec.stairAt >= 0 && !clear(spec.stairAt)) spec.stairAt = -1;
      if (spec.leanAt >= 0 && !clear(spec.leanAt)) spec.leanAt = -1;
      // on the land: the highest of its ground along its front (its door's sill on the street)
      let y = -Infinity;
      for (let q = 0; q <= 4; q++) y = Math.max(y, ground(ox + fx[0] * L * q / 4 + n[0] * 0.6, oz + fx[1] * L * q / 4 + n[1] * 0.6));
      set.kit.at({ x: ox, y: y + 0.02, z: oz, yaw }, () => { spec.out = set.houses.house(spec); });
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
function buildCastleSet({ ground, newSet, frame }) {
  const set = newSet('castle'), kit = set.kit, castle = createCastleKit(kit);
  kit.at(frame, () => { set.built = buildCastle(kit, castle); });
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

// ---- the lower town built up (CITY.lower; town-city-rows.js): rows along its roads, lanes and the plaza's sides, the
// lanes and alleys paved, the well's square, rooms over alleys' mouths, stone steps up the bank
function buildLowerTown({ plan, ground, newSet, keeps }) {
  const Lw = CITY.lower, set = newSet('lower-town'), kit = set.kit, castle = createCastleKit(kit), houses = createHouseKit(kit, castle), alleys = createAlleyKit(kit, castle);
  const r = rng(CITY.seed + 7), rows = createRowLayer({ kit, houses, ground, rng: r });
  const road = (id) => plan.roads.find((q) => q.id === id);
  rows.level(Lw.level[0], Lw.level[1]);
  rows.keep((x, z) => x < Lw.box[0] || x > Lw.box[1] || z < Lw.box[2] || z > Lw.box[3]);
  for (const f of keeps) rows.keep(f);
  rows.keep((x, z) => (x - Lw.well.x) * (x - Lw.well.x) + (z - Lw.well.z) * (z - Lw.well.z) < Lw.well.r * Lw.well.r);
  // every way first: the plan's roads, the lanes, the alleys
  for (const q of plan.roads) rows.way(thin(q.pts.map((p) => [p[0], p[1]])), q.half + 0.15);
  for (const l of Lw.lanes) rows.way(l.pts, l.half);
  for (const a of Lw.alleys) rows.way(a, 1.2);
  // then the rows: the plaza's sides, the west road, the other roads, the lanes
  for (const e of Lw.edges) rows.row(e, { half: 0, sides: [-1], depth: [9, 10.6], setback: 0.6 });
  for (const [id, dr, dl] of Lw.roads) { const q = road(id), pts = thin(q.pts.map((p) => [p[0], p[1]])); rows.row(pts, { half: q.half, sides: [1], depth: dr }); rows.row(pts, { half: q.half, sides: [-1], depth: dl }); }
  for (const l of Lw.lanes) { if (l.depth[0]) rows.row(l.pts, { half: l.half, sides: [1], depth: l.depth[0] }); if (l.depth[1]) rows.row(l.pts, { half: l.half, sides: [-1], depth: l.depth[1] }); }
  // the lanes and alleys paved (each stretch at the land's height under it), the square round the well
  const pave = (pts, half) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len / 8));
      for (let k = 0; k < n; k++) {
        const a = [ax + (bx - ax) * k / n, az + (bz - az) * k / n], b = [ax + (bx - ax) * (k + 1) / n, az + (bz - az) * (k + 1) / n];
        let y = -Infinity; for (let q = 0; q <= 4; q++) y = Math.max(y, ground(a[0] + (b[0] - a[0]) * q / 4, a[1] + (b[1] - a[1]) * q / 4));
        if (y < Lw.level[0] || y > Lw.level[1]) continue;
        kit.run(a, b, y, (L) => kit.M.paving.box(-half, half, -0.3, 0.035 + 0.004 * ((i + k) % 3), -0.02, L + 0.02, 'Y'));
      }
    }
  };
  for (const l of Lw.lanes) pave(l.pts, l.half + 0.8);          // (out to the houses' fronts: their setback is paved too)
  for (const a of Lw.alleys) pave(a, 1.2 + 0.35);
  { const W = Lw.well, y = ground(W.x, W.z); kit.M.paving.box(W.x - W.r, W.x + W.r, y - 0.3, y + 0.05, W.z - W.r, W.z + W.r, 'Y'); kit.at({ x: W.x + 2.2, y: y + 0.05, z: W.z - 1.2 }, () => castle.well()); }
  // rooms bridging alleys' mouths (the widest streets' first): a round arch over the alley, a storey on it
  const PL = ['plasterWhite', 'plaster', 'plasterOchre'], RF = ['tileBrown', 'tileOchre', 'slate'];
  rows.gaps.filter((g) => g.w > 2.0 && g.w < 3.3).slice(0, Lw.bridges).forEach((g, i) => {
    const y = ground(g.o[0], g.o[1]) + 0.02, y0 = 3.5;
    kit.at({ x: g.o[0], y, z: g.o[1], yaw: g.yaw }, () => kit.at({ z: 0.6 }, () => alleys.bridgeRoom({ w: g.w, d: 5.4, y0, storeys: [2.7], pitch: 52, plaster: PL[i % PL.length], roof: RF[i % RF.length], spring: y0 - 0.4 - g.w / 2 })));
  });
  // stone steps on the stairways up the bank, a face of stone on each side
  for (const id of Lw.steps) {
    const q = road(id), a = q.pts[0], b = q.pts[q.pts.length - 1], run = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / run, uz = (b[1] - a[1]) / run, w = q.half * 2;
    // (the flight's frame: its x up along the way, its z across it from one edge)
    const yaw = Math.atan2(-uz, ux);
    kit.at({ x: a[0] - Math.sin(yaw) * w / 2, y: a[2] + 0.1, z: a[1] - Math.cos(yaw) * w / 2, yaw }, () => alleys.stairs({ run, rise: b[2] - a[2], w, landing: 0, left: 'side', right: 'side' }));
  }
  set.rows = rows;
  return set;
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

export async function createCityWorld({ onStep = async () => {} } = {}) {
  const metro = await createMetropolisWorld({ onStep });
  const plan = metro.plan, metroH = metro.level.heightAt;
  // the land: the metropolis's, and the castle's own where that stands higher (its frame: the trial's x to the north)
  const CF = { x: CITY.castle.x, y: CITY.castle.top - CASTLE.ward, z: CITY.castle.z, yaw: Math.PI / 2 }, ownCastle = castleLand(), CO = CASTLE.outer, sk = CITY.castle.skirt + 9;
  const castleBox = [CF.x + CO.z0 - sk, CF.x + CO.z1 + sk, CF.z - CO.x1 - sk, CF.z - CITY.castle.fore + sk];
  const castleH = (x, z) => ownCastle(-(z - CF.z), x - CF.x) + CF.y;
  const ground = (x, z) => { const g = metroH(x, z); return x > castleBox[0] && x < castleBox[1] && z > castleBox[2] && z < castleBox[3] ? Math.max(g, castleH(x, z)) : g; };
  const metroColliders = metro.level.colliders.slice();           // (the massing's: taken before its blocks are switched off its own level)
  metro.setBlocks(false);
  metro.massingGroup.visible = true;

  // ---- the sets, each in a kit of its own
  const sets = [];
  const newSet = (name) => { const s = { name, kit: createWallKit(), object: null }; sets.push(s); return s; };
  // where a set stands (the metropolis's massing is cut away there): discs [x, z, r] and bands [ax, az, bx, bz, half]
  const discs = [], bands = [];

  await onStep('กำแพงเมือง หอคอย ประตู');
  const gatesOf = (w) => plan.gates.filter((g) => g.wall === w);
  const west = (i) => i >= 3 && i <= 6;                           // the stampede field's side: cannons along it
  const cannons = buildCircuit({ verts: plan.walls.outer, spec: CITY.outer, gates: gatesOf('outer'), ground, newSet, name: 'wall', per: 6, cannonsOn: west });
  buildCircuit({ verts: plan.walls.inner, spec: CITY.inner, gates: gatesOf('inner'), ground, newSet, name: 'citadel', per: 6 });
  for (const w of [plan.walls.outer, plan.walls.inner]) for (let i = 0; i + 1 < w.length; i++) bands.push([w[i][0], w[i][1], w[i + 1][0], w[i + 1][1], 11]);
  for (const g of plan.gates) discs.push([g.x, g.z, 22]);

  await onStep('ปราสาทบนผาหิน');
  const [castle, castleBridge] = buildCastleSet({ ground, newSet, frame: CF });
  castle.extra = [castlePatch(castleH, metroH, castleBox)];
  discs.push([0, -232, 80]);
  bands.push([0, CITY.castleBridge.from[1] + 4, 0, CITY.castleBridge.to[1] - 14, 10]);
  await onStep('จัตุรัสกลาง หอระฆัง');
  const plaza = buildPlazaSet({ ground, newSet });
  discs.push([CITY.plaza.x, CITY.plaza.z - 20, 15], [CITY.plaza.x, CITY.plaza.z + 6, 11]);
  await onStep('กิลด์นักผจญภัย');
  const guild = buildGuildSet({ ground, newSet });
  const inn = buildInnSet({ ground, newSet });
  discs.push([-106, 108, 24]);
  await onStep('หอคอยเวทและสถาบัน');
  const arcane = buildArcaneSet({ ground, newSet });
  discs.push([CITY.arcane.x, CITY.arcane.z, 36]);
  await onStep('มหาวิหาร');
  const cathedral = buildCathedralSet({ ground, newSet });
  discs.push([CITY.cathedral.x, CITY.cathedral.z + 5, 46]);
  await onStep('สะพานหิน ท่าเรือ');
  const [bridge, harbour] = buildRiverSet({ ground, newSet });
  bands.push([CITY.bridge.x, CITY.bridge.z0 - 6, CITY.bridge.x, CITY.bridge.z1 + 4, 9], [CITY.harbour.x0 - 4, CITY.harbour.face - 6, CITY.harbour.x1 + 4, CITY.harbour.face - 6, 12], [CITY.harbour.x0 - 4, CITY.harbour.face + 10, CITY.harbour.x1 + 4, CITY.harbour.face + 10, 12]);

  await onStep('ย่านล่าง: บ้านติดกันเป็นแถว ซอกตรอก');
  const LB = CITY.lower.box, inBox = (x, z, x0, x1, z0, z1) => x > x0 && x < x1 && z > z0 && z < z1;
  const wallNear = (x, z) => { const w = plan.walls.outer; for (let i = 0; i + 1 < w.length; i++) { const vx = w[i + 1][0] - w[i][0], vz = w[i + 1][1] - w[i][1], t = Math.min(1, Math.max(0, ((x - w[i][0]) * vx + (z - w[i][1]) * vz) / (vx * vx + vz * vz))), dx = x - w[i][0] - vx * t, dz = z - w[i][1] - vz * t; if (dx * dx + dz * dz < CITY.lower.wall * CITY.lower.wall) return true; } return false; };
  const lowerTown = buildLowerTown({ plan, ground, newSet, keeps: [
    (x, z) => inBox(x, z, CITY.plaza.x - 46.6, CITY.plaza.x + 46.6, CITY.plaza.z - 32.6, CITY.plaza.z + 32.6),                     // the plaza
    (x, z) => inBox(x, z, CITY.guild.x - GUILD.W / 2 - 1.6, CITY.guild.x + GUILD.W / 2 + 1.6, CITY.guild.front - GUILD.D - 1.5, CITY.guild.front + 2),      // the guild
    (x, z) => inBox(x, z, CITY.inn.x - INN.W / 2 - 1.6, CITY.inn.x + INN.W / 2 + 1.6, CITY.inn.front - INN.lot - 1.5, CITY.inn.front + 2),              // the inn and its yard
    wallNear,
    (x, z) => plan.gates.some((g) => (x - g.x) * (x - g.x) + (z - g.z) * (z - g.z) < 15 * 15),
  ] });
  await onStep('บ้านทุกล็อตของผัง');
  // (a lot a set stands on is left out; so are the lower town's own: its rows stand there)
  const taken = (b) => inBox(b.x, b.z, LB[0], LB[1], LB[2], LB[3]) || (Math.abs(b.x - CITY.guild.x) < GUILD.W / 2 + 5 && b.z > CITY.guild.front - GUILD.D - 5 && b.z < CITY.guild.front + 4);
  const houses = buildHouses({ plan, ground, newSet, skip: taken });
  for (const b of plan.houseBlocks) discs.push([b.x, b.z, Math.hypot(b.w, b.l) / 2 + 1.2]);

  // ---- the massing left: what no set stands on
  await onStep('ผังอาคารที่ยังไม่มีชุดจริง');
  const gone = (x, z) => {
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

  // ---- the sun's shadows on the land: the metropolis's land is drawn by a shader of its own that takes none, so each of
  // its near pieces is drawn once more as the shadows alone
  const shade = new THREE.ShadowMaterial({ color: 0x1b2836, opacity: 0.4, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const shadows = new THREE.Group();
  shadows.name = 'land-shadows';
  const P = plan.land.play;
  for (const m of metro.terrainGroup.children) {
    if (!m.isMesh) continue;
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
  for (const q of places) { const h = lowerTown.rows.at(q.x, q.z); if (h) { q.x -= h.n[0] * (h.v + 3.2); q.z -= h.n[1] * (h.v + 3.2); q.y = ground(q.x, q.z); } }
  // and into the sets themselves
  {
    const yawTo = (dx, dz) => Math.atan2(dx, dz);
    const add = (key, label, [x, y, z], heading) => places.push({ name: label, label, key, x, z, heading, yaw: heading, y });
    const pf = frameOf(plaza.frame), gf = guild.toWorld, af = frameOf(arcane.frame), cf = frameOf(CF), CB = CITY.castleBridge, H = CITY.harbour;
    add('set_bell', '🔔 ระเบียงหอระฆัง (+39 ม.)', pf([-0.6, plaza.meta.galleryY + 0.03, -20]), yawTo(0, 1));
    add('set_guild', '🍺 ในกิลด์ หน้าเคาน์เตอร์', gf(guild.guild.spots.counter), yawTo(0, -1));
    add('set_inn', '🍻 ในโรงเตี๊ยม หน้าบาร์', inn.toWorld(inn.inn.spots.bar), yawTo(0, -1));
    add('set_spire_in', '🔮 ในหอคอยเวท', af([0, 0.05, 6.5]), yawTo(-1, 0));
    add('set_cathedral', '⛪ ในมหาวิหาร', frameOf(cathedral.frame)([0, 0.2, 9]), yawTo(0, -1));
    add('set_spire_top', '✨ ยอดหอคอยเวท (+45 ม.)', af([0, arcane.meta.crownY, -1.6]), yawTo(1, 0));
    add('set_castle_bridge', '🌉 สะพานขึ้นปราสาท', [CB.from[0], ground(CB.from[0], CB.from[1] + 6), CB.from[1] + 6], yawTo(CB.to[0] - CB.from[0], CB.to[1] - CB.from[1]));
    add('set_castle_inner', '🏰 ลานปราสาทชั้นใน', cf([166, CASTLE.inner, -6]), yawTo(0, -1));
    add('set_pier', '⚓ ปลายท่าเรือไม้', [H.piers[1], H.top, H.face + 12.5], yawTo(0, 1));
    add('set_wall_gate', '🚪 หน้าประตูเมืองตะวันตก (นอกเมือง)', [-236, ground(-236, 122), 122], yawTo(1, 0));
  }
  const level = createCityLevel({
    ground, kindAt: (x, z) => { const k = metro.level.surfaceAt(x, z); return kindOf[k] || k; }, waterLevel: plan.waterLevel || 0,
    solids, colliders, play: P, spawn: { x: places[0].x, z: places[0].z, yaw: places[0].heading, y: places[0].y }, places, farDrop: 60,
  });
  level.map = metro.level.map;
  let blocks = true;
  const allColliders = colliders;

  await onStep('หิน ไม้ หลังคา');
  const object = new THREE.Group();
  object.name = 'city';
  object.add(metro.object, shadows);
  // (what is flat on a wall or the ground, thin, or inside throws no shadow worth its draw: each mesh not drawn into the
  // sun's map is a draw less a frame)
  const FLAT = /^(paving|inPaving|doorWood|iron|glass|stained|water|shutter\w+|hall\w+|parchment|leather|glow|flame|roundels|steel|pavingDark|fountainWater|clockDial|gold|crystalShell|organBrass|carpetRed|roseGlass)$/;
  for (const s of sets) {
    s.object = s.kit.object(); s.object.name = s.name; object.add(s.object);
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

  return {
    metro, plan, level, object, places, sets, houses, cannons, plaza, guild, inn, arcane, cathedral, lowerTown, bridge, harbour, castle, castleBridge, ground,
    districtAt: metro.districtAt,
    setBlocks(on) { blocks = !!on; metro.massingGroup.visible = blocks; },
    get blocksVisible() { return blocks; },
    update(dt, at, eye = at) {
      time += dt;
      metro.update(dt);
      for (const s of sets) if (s.update) s.update(dt);
      if (eye) light(eye);
      if (at) level.focus(at.x, at.z);
    },
    counts() { let tris = 0, meshes = 0; object.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { meshes++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } }); return { tris, meshes, sets: sets.length, solids: solids.length, colliders: allColliders.length }; },
  };
}
