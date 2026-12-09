// town-river-world.js
// The river's trial (town-river.html): a river bending past the town, its stone bridge, its quay, its timber piers and
// boats, to explore and swim in. The user, 10 Dec 2026, choosing the next set of pieces: "สะพานหินกับท่าเรือ" (a stone
// bridge of several arches, a stone quay, timber piers, boats moored, to fit the river of Gemini's metropolis).
//
// ONE PLAN, two readings, as the castle's and the hill quarter's: what she plays on (a floor map read by cave-level.js,
// with the river's water in it: she wades, swims, climbs out up the quay's face, swims under the arches and the piers)
// and what is seen (the kits' stones, timber and boats; the land; the game's own water over it: stylized-water.js, as
// the game's maps lay it: its colours by depth, its waves, the wave simulation round her, the picture through it and
// the mirror on it, the drops of a splash).
//
//   const world = await createRiverWorld({ onStep, sun })      sun: the light's direction ([x, y, z]), for the water
//   world.level, world.object, world.places (the first is where she starts), world.floorMap, world.water (the surface)
//   every frame: world.update(dt, at)      at: where she is (a Vector3): the clock, the boats on the swell, the waves round her
//   and before drawing it: world.draw(renderer, scene, camera, dt)      the waves a step on, the water's pictures
//   world.underwater(obj)      what is to be seen through the water too (her, her shadow)
//   PLAN, groundAt(x, z): the sizes (m) and the land (the water's surface at y 0)
//
// THE PLAN (three.js metres: x east, z south, y up; the water at 0 as in Gemini's metropolis). The river runs from the
// west to the east, 54 m wide, and bends north past the quay (PLAN.river: its middle at z - swing * e^-((x - apex) /
// reach)^2): there, on the outside of the bend, the water is deep right up to the quay's face; across it, on the inside,
// the river has left a long bar of sand, a beach going up to grass and the meadow at +4 m. Shaped as water shapes it
// (docs/world-rules.md, *Water*): the bed deepest against the outer bank, shelving up the bar; on the straight reach at
// the bridge, deepest in its middle; it comes from out of sight and goes out of sight. The quay (+2.5 m) along the
// north bank from its wing wall in the west to the bridge, the wall of the town's terrace behind it (+6.5 m), a ramp
// and a flight of steps up it; on the terrace a lane and a row of the hill quarter's houses facing the river. The
// bridge (x 30) from the terrace south over the river in four arches, its gate tower on the abutment over the quay, its
// deck rising to +7.8 m and coming down to a causeway onto the meadow. Four timber piers and two flights of water
// stairs off the quay; two barges and rowboats moored, one rowboat drawn up on the beach.

import * as THREE from 'three';
import * as N from './stylized-nature.js';
import * as W from './stylized-water.js';
import { createHeightField } from './stylized-grassfield.js';
import { createAnimeCells } from './anime-cells.js';
import { createWaterDroplets } from './water-droplets.js';
import { createCaveLevel } from './cave-level.js';
import { createWallKit } from './town-wall-kit.js';
import { createCastleKit } from './castle-kit.js';
import { createAlleyKit } from './town-alleys-kit.js';
import { createRiverKit, riverBoat } from './town-river-kit.js';

export const PLAN = {
  cell: 0.4, sky: 300,
  map: { x0: -150, x1: 120, z0: -62, z1: 84 },
  river: { z: 14, swing: 12, apex: -40, reach: 55, half: 26, bend: 1.2, deep: [3.3, 4.5], flow: 0.55 },
  quay: { top: 2.5, x0: -96, back: -35, wing: 6.5 },
  terrace: { y: 6.5, lane: 6, row: 12 },
  street: { x0: 24, x1: 36 },
  bridge: { x: 30, W: 7.2, t: 0.45, spans: [12, 12.5, 12.5, 11.2], pier: 3.4, south: 7, crown: [50, 7.8], end: 5.0, spring: 1.0 },
  south: { y: 4.0 },
  piers: [-84, -56, -28, 2],                                    // x where each timber pier leaves the quay
  stairs: [-74, -20],                                           // x where each flight of water stairs begins (it rises eastward)
  seed: 11,
};
const P = PLAN, R = P.river, Q = P.quay, T = P.terrace, BR = P.bridge, NONE = -32768, DEEP = -40;
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ---- the river: its middle, its banks, its bed
const bendAt = (x) => Math.exp(-(((x - R.apex) / R.reach) ** 2));            // 1 at the bend, 0 on the straight reaches
// (beyond the town the river swings away south either way, round the meadow's rise, out of sight)
const zc = (x) => R.z - R.swing * bendAt(x) + 34 * smooth((x - 110) / 220) + 30 * smooth((-170 - x) / 220);
const wander = (x) => 0.9 * Math.sin(x * 0.071 + 1.3) + 0.6 * Math.sin(x * 0.163 + 4.1);      // (no two stretches of bank alike)
export const northEdge = (x) => zc(x) - R.half - R.bend * bendAt(x);
export const southEdge = (x) => zc(x) + R.half + R.bend * bendAt(x) + wander(x);
const B = BR.W / 2 + BR.t;                                                   // the bridge's half width, its faces
Q.x1 = BR.x - B;                                                              // the quay runs up to the bridge's west face
const quayness = (x) => (x < Q.x0 ? smooth(1 - (Q.x0 - x) / 8) : x > Q.x1 ? smooth(1 - (x - Q.x1) / 8) : 1);
function bedAt(x, s) {                                                        // s: 0 at the north edge .. 1 at the south
  const a = bendAt(x), q = quayness(x), D = lerp(R.deep[0], R.deep[1], a);
  const g0 = Math.pow(Math.max(0, Math.sin(Math.PI * s)), 0.7);              // a straight reach: deepest in its middle
  const g1 = s < 0.22 ? Math.pow(s / 0.22, 0.6) : Math.pow(Math.max(0, 1 - s) / 0.78, 1.5);      // a bend: deep at the outer bank, a long bar up to the inner
  let g = lerp(g0, g1, a);
  g = lerp(g, s < 0.22 ? 0.82 + 0.18 * s / 0.22 : g1, q);                    // along the quay: deep right up to its face
  return -D * g;
}
// ---- the bridge: its frame runs south from the terrace's edge (local x = z + 35), its spans, its deck
const BZ0 = Q.back, A0 = northEdge(BR.x) - BZ0;                               // (the first arch springs at the water's north edge)
const SPANS = [];
{ let a = A0; for (const w of BR.spans) { SPANS.push({ a, b: a + w, spring: BR.spring }); a += w + BR.pier; } }
const BL = SPANS[SPANS.length - 1].b + BR.south;                              // its length
export function deckAt(x) {                                                   // (bridge's own x) its deck's height
  const a = A0 - 0.6, [xc, yc] = BR.crown;
  if (x <= a) return T.y;
  if (x <= xc) return T.y + (yc - T.y) * (1 - Math.cos(Math.PI * (x - a) / (xc - a))) / 2;
  return yc - (yc - BR.end) * (1 - Math.cos(Math.PI * Math.min(1, (x - xc) / (BL - xc)))) / 2;
}
const BZ1 = BZ0 + BL;                                                          // z of its south end
function causeway(x, z) {
  if (z < BZ1 - 5 || z > BZ1 + 16) return -Infinity;
  const top = z <= BZ1 ? BR.end : BR.end - (BR.end - P.south.y) * smooth((z - BZ1) / 11);
  return top - Math.max(0, Math.abs(x - BR.x) - (B + 0.8)) / 1.5;
}
// ---- the land she stands on (the kits' pieces stand on it: their solids are hers too)
function southLand(x, z, zs) {
  const a = bendAt(x), bw = 5 + 11 * a, gw = 11 + 4 * (1 - a), d = z - zs;
  let y;
  if (d < bw) y = 0.75 * Math.pow(d / bw, 1.2);                               // the beach: the bar of sand the river left
  else y = 0.75 + (P.south.y - 0.75) * smooth((d - bw) / gw) + 0.25 * Math.sin(x * 0.05 + 1) * Math.sin(z * 0.07) * smooth((d - bw - gw) / 10);
  y = Math.max(y, causeway(x, z));
  if (z > 120) y += Math.min(28, (z - 120) * 0.22);                          // (far off: hills)
  return y;
}
const TOWN = [-150, 135];                                                    // the town's ends along the river: its wall's, its houses'
export function groundAt(x, z) {
  const hills = z < -90 ? Math.min(30, (-90 - z) * 0.25) : 0;               // (far off: the hills behind the town)
  if (z <= Q.back) return T.y + hills;                                        // the town's terrace
  if ((x < TOWN[0] || x > TOWN[1]) && z < Q.back + 10) {                      // past the town's ends: its edge a bank of grass, no wall
    const k = smooth((z - Q.back) / 10), out = Math.min(1, Math.max(TOWN[0] - x, x - TOWN[1]) / 2);
    const bank = T.y + (Q.top - T.y) * k;
    const low = groundAt2(x, z);
    return Math.max(low, low + (bank - low) * out);
  }
  return groundAt2(x, z);
}
function groundAt2(x, z) {
  const zn = northEdge(x), zs = southEdge(x);
  if (z < zn) {
    if (x >= Q.x0 && x <= Q.x1) return Q.top;                                 // the quay
    return Q.top * smooth((zn - z) / (6.5 + 1.2 * wander(x * 1.7)));          // a bank of grass down to the water
  }
  if (z <= zs) return bedAt(x, (z - zn) / (zs - zn));
  return southLand(x, z, zs);
}
const inQuay = (x, z, m = 0) => x >= Q.x0 + m && x <= Q.x1 && z <= northEdge(x) - m && z > Q.back;
const paved = (x, z) => inQuay(x, z) || (z <= Q.back && z >= Q.back - T.lane && x >= TOWN[0] && x <= TOWN[1]) || (z <= Q.back && x >= P.street.x0 && x <= P.street.x1);
function kindAt(x, z, y) {
  if (paved(x, z)) return 'stone';
  if (z <= Q.back) return 'grass';
  const zn = northEdge(x), zs = southEdge(x);
  if (z >= zn && z <= zs) return 'sand';
  if (z > zs) {
    if (causeway(x, z) >= y - 0.01 && Math.abs(x - BR.x) < B + 0.8) return 'earth';
    return z - zs < 5 + 11 * bendAt(x) ? 'sand' : 'grass';
  }
  return 'grass';
}

// a seeded run of numbers (the houses, the same every time)
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const pick = (r, list) => list[Math.floor(r() * list.length) % list.length];
// the north bank at x: where it is, along it (downstream), out of it (over the water)
function edgeAt(x) {
  const z = northEdge(x), dz = (northEdge(x + 0.5) - northEdge(x - 0.5)), l = Math.hypot(1, dz);
  return { x, z, d: [1 / l, dz / l], n: [-dz / l, 1 / l] };
}

// ---- the riverside: every piece into the kits
function buildRiverside(kit, castle, alleys, river) {
  const r = rng(P.seed), placed = { boats: [] };
  // the bridge, from the terrace's edge south; its gate tower on the abutment over the quay
  const bridgeYaw = -Math.PI / 2;                                             // (its x south, its z west)
  kit.at({ x: BR.x, y: 0, z: BZ0, yaw: bridgeYaw }, () => {
    placed.bridge = river.bridge({ L: BL, W: BR.W, t: BR.t, deck: deckAt, spans: SPANS, from: 0.6 });
    kit.at({ x: 7.5, y: T.y + 0.03 }, () => castle.squareTower({ s: B + 0.3, top: 15.5, strings: [7.5], passage: { w: 4.2, spring: 3.9 }, roof: { h: 8.5, over: 0.35 },
      windows: [0, 1, 2, 3].map((f) => ({ face: f, z: B + 0.3, w: 0.9, y0: 9.4, spring: 10.8 })) }));
  });
  // the quay: its wing wall in the west, then its face along the bank to the bridge
  const line = [[Q.x0, northEdge(Q.x0) - Q.wing], [Q.x0, northEdge(Q.x0)]];
  for (let x = Q.x0 + 4; x < Q.x1 - 1; x += 4) line.push([x, northEdge(x)]);
  line.push([Q.x1, northEdge(Q.x1)]);
  placed.quay = river.quay({ line, top: Q.top, rings: 9, bollards: 14, ends: [true, false] });
  placed.quayLine = line;
  {                                                                           // its paving, from the coping back to the terrace's wall
    const pts = placed.quay.inner.concat([[Q.x1, Q.back - 0.25], [placed.quay.inner[0][0], Q.back - 0.25]]);
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))));
    g.rotateX(-Math.PI / 2); g.translate(0, Q.top, 0);
    kit.M.paving.take(g);
  }
  // the town's terrace: its wall over the quay (a parapet on it, open where the ramp comes up and where the bridge
  // leaves), the ramp, a flight of steps; the lane and the street paved; a row of houses facing the river
  const ramp = { x: -6, len: 24, w: 3.2, landing: 3.2 }, steps = { x: -88, run: 7.2, w: 2.6 };
  const rampTop = ramp.x - ramp.len - ramp.landing;
  // (west to east: a parapet; none over the steps; a parapet; none where the ramp's landing comes up; a parapet to the
  // bridge's face, 5 cm into it; past the bridge, a parapet again)
  for (const [a, b, parapet] of [[TOWN[0], steps.x, true], [steps.x, steps.x + steps.run, false], [steps.x + steps.run, rampTop, true],
    [rampTop, ramp.x - ramp.len, false], [ramp.x - ramp.len, BR.x - B + 0.05, true], [BR.x + B - 0.05, TOWN[1], true]]) {
    kit.run([a, Q.back], [b, Q.back], Q.top, (L) => alleys.retaining({ L, h: T.y - Q.top, parapet }));
  }
  kit.at({ x: ramp.x, y: Q.top, z: Q.back + 0.02 + ramp.w, yaw: Math.PI }, () => castle.ramp({ len: ramp.len, rise: T.y - Q.top, w: ramp.w, landing: ramp.landing }));
  kit.at({ x: steps.x, y: Q.top, z: Q.back + 0.02, yaw: 0 }, () => alleys.stairs({ run: steps.run, rise: T.y - Q.top, w: steps.w, landing: 0, right: 'parapet' }));
  placed.ramp = ramp; placed.steps = steps;
  // the water stairs off the quay's face, and the timber piers
  for (const x of P.stairs) {
    const e = edgeAt(x);
    kit.at({ x: e.x, y: 0.35, z: e.z, yaw: Math.atan2(-e.d[1], e.d[0]) }, () => river.waterStairs({ run: 6.4, rise: Q.top - 0.35, w: 1.8, landing: 2.2, under: 1.6 }));
  }
  placed.stairs = P.stairs.map(edgeAt);
  placed.piers = P.piers.map((x) => {
    const e = edgeAt(x), yaw = Math.atan2(-e.n[1], e.n[0]), L = 15;
    let p;
    kit.at({ x: e.x, y: 0, z: e.z, yaw }, () => { p = river.pier({ L, w: 3.2, top: Q.top, bed: (u) => groundAt(e.x + e.n[0] * u, e.z + e.n[1] * u) }); });
    return { ...e, L, yaw, ...p };
  });
  // the town above: the lane, the street to the bridge, a row of houses
  const zf = Q.back - T.lane;
  for (const [x0, x1, z1] of [[TOWN[0], BR.x - B, Q.back - 0.25], [BR.x - B, BR.x + B, Q.back - 0.65], [BR.x + B, TOWN[1], Q.back - 0.25]]) kit.M.paving.box(x0, x1, T.y - 0.2, T.y, zf, z1, 'Y');
  kit.M.paving.box(P.street.x0, P.street.x1, T.y - 0.2, T.y, P.map.z0 - 10, zf, 'Y');
  const PLASTERS = ['plaster', 'plaster', 'plasterButter', 'plasterPeach', 'plasterMint', 'plaster'];
  const ROOFS = ['tileRed', 'tileRed', 'tileOrange', 'tileOchre', 'tileBrown', 'slate'];
  const SHUTTERS = [null, 'shutterRed', 'shutterBlue', 'shutterGreen', 'shutterYellow', null];
  for (const [a, b] of [[TOWN[0] + 1, P.street.x0], [P.street.x1, TOWN[1] - 1]]) {
    let x = b;
    while (x - a > 0.1) {
      let L = pick(r, [6.5, 7.5, 8.5, 9.5]);
      if (x - a - L < 5.5) L = x - a;
      const gableFront = r() < 0.4, ends = [Math.abs(x - b) < 0.01, Math.abs(x - L - a) < 0.01];
      const plaster = pick(r, PLASTERS), roof = pick(r, ROOFS), shutters = pick(r, SHUTTERS), door = 1.4 + r() * (L - 2.8), chimney = r() < 0.5 ? 1.5 + r() * (L - 3) : null;
      // (2 cm up: its doors' sills not in the lane's plane)
      kit.at({ x, y: T.y + 0.02, z: zf, yaw: Math.PI }, () => alleys.house({ L, D: T.row, ground: 3.2, back: 0, storeys: [2.8, 2.8], pitch: gableFront ? 55 : 50, gableFront, plaster, roof, shutters, door, ends,
        chimney: chimney === null ? null : gableFront ? T.row * 0.6 : chimney }));
      x -= L;
    }
  }
  return placed;
}

// ---- the boats: each in a kit of its own (rocked on the water), its place, its lines to the quay
function buildBoats(river, placed) {
  const boats = [];
  const add = (kind, x, z, yaw, { y = 0, bob = true, L, B: beam } = {}) => {
    const k = createWallKit(), b = riverBoat(k, { kind, ...(L ? { L } : {}), ...(beam ? { B: beam } : {}) });
    const group = k.object();
    group.position.set(x, y, z); group.rotation.order = 'YXZ'; group.rotation.y = yaw;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const world = (u, h, v) => [x + u * c + v * s, y + h, z - u * s + v * c];
    const boat = { kind, x, z, y, yaw, bob, group, kit: k, hull: b, world, phase: boats.length * 1.7, solids: [] };
    for (const q of k.solids) {                                               // (its solids, where it lies)
      const xs = [], zs = [];
      for (const [u, v] of [[q.box[0], q.box[2]], [q.box[1], q.box[2]], [q.box[1], q.box[3]], [q.box[0], q.box[3]]]) { const w = world(u, 0, v); xs.push(w[0]); zs.push(w[2]); }
      boat.solids.push({ box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)],
        at(wx, wz, out) { const dx = wx - x, dz = wz - z, n0 = out.length; q.at(dx * c - dz * s, dx * s + dz * c, out); for (let i = n0; i < out.length; i++) { out[i][0] += y; out[i][1] += y; } } });
    }
    boats.push(boat);
    return boat;
  };
  const along = (e, s, off) => [e.x + e.d[0] * s + e.n[0] * off, e.z + e.d[1] * s + e.n[1] * off];
  const yawAlong = (e) => Math.atan2(-e.d[1], e.d[0]), yawOut = (e) => Math.atan2(-e.n[1], e.n[0]);
  const posts = placed.quay.bollards, near = (x, z) => posts.reduce((m, p) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(m[0] - x, m[1] - z) ? p : m), posts[0]);
  const toPost = (b, u, h) => { const w = b.world(u, h, 0), p = near(w[0], w[2]); river.rope(w, [p[0], Q.top + 0.56, p[1]], 0.5); };
  // a barge alongside the quay between the second and third piers, its lines to the bollards nearest its bow and stern
  {
    const e = edgeAt(-43), [x, z] = along(e, 0, 1.35 + 0.12), b = add('barge', x, z, yawAlong(e));      // (against its fenders: no slot of water to fall into)
    toPost(b, 5.6, 0.7); toPost(b, -5.7, 0.66);
  }
  // a smaller one along the first pier's east side, its line to the pier's end
  {
    const p = placed.piers[0], e = { x: p.x, z: p.z, d: p.n, n: [-p.n[1], p.n[0]] };
    const [x, z] = along(e, 8, -(1.6 + 1.35 + 0.12)), b = add('barge', x, z, Math.atan2(-p.n[1], p.n[0]), { L: 11.5 });
    river.rope(b.world(5.2, 0.7, 0), along3(e, p.L - 0.32, -1.32, Q.top + 0.5), 0.45);
  }
  // two rowboats at the first water stairs' landing, their bows to it; one alongside the third pier, one the fourth
  {
    const e = edgeAt(P.stairs[0]), out = yawOut(e);
    for (const [s, k] of [[-0.4, 0], [1.25, 1]]) {
      const [x, z] = along(e, s + 0.6, 1.8 + 2.35), b = add('rowboat', x, z, out + Math.PI + (k ? 0.07 : -0.05));
      const q = along(e, s + 0.6, 1.55);
      river.rope(b.world(2.15, 0.5, 0), [q[0], 0.4, q[1]], 0.22);
    }
    const p3 = placed.piers[2], e3 = { x: p3.x, z: p3.z, d: p3.n, n: [-p3.n[1], p3.n[0]] };
    const [x3, z3] = along(e3, p3.L - 2.4, 1.6 + 0.68 + 0.12), b3 = add('rowboat', x3, z3, Math.atan2(-p3.n[1], p3.n[0]) + 0.05);
    river.rope(b3.world(-2.1, 0.45, 0), along3(e3, p3.L - 0.32, 1.32, Q.top + 0.5), 0.6);
    const p4 = placed.piers[3], e4 = { x: p4.x, z: p4.z, d: p4.n, n: [-p4.n[1], p4.n[0]] };
    const [x4, z4] = along(e4, p4.L - 4, -(1.6 + 0.68 + 0.12)), b4 = add('rowboat', x4, z4, Math.atan2(-p4.n[1], p4.n[0]) - 0.04);
    river.rope(b4.world(2.15, 0.5, 0), along3(e4, p4.L - 0.32, -1.32, Q.top + 0.5), 0.5);
  }
  // one drawn up on the beach across the river, its bow up the sand
  {
    const x = -52, z = southEdge(x) + 4.6, yaw = -Math.PI / 2 + 0.35, c = Math.cos(yaw), s = Math.sin(yaw);
    const hb = groundAt(x + 2.2 * c, z - 2.2 * s), hs = groundAt(x - 2.2 * c, z + 2.2 * s);
    const b = add('rowboat', x, z, yaw, { y: (hb + hs) / 2 + 0.17, bob: false });
    b.group.rotation.z = Math.atan2(hb - hs, 4.4);
  }
  return boats;
  function along3(e, s, off, y) { const q = along(e, s, off); return [q[0], y, q[1]]; }
}

// ---- the floor map (cave-level.js, THE FLOOR MAP), the river's water in it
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
    const x = x0 + i * c, z = z0 + j * c, g = groundAt(x, z);
    out.length = 0;
    out.push([DEEP, g, kindAt(x, z, g)]);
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
  const fl = new Int16Array(K * n).fill(NONE), ce = new Int16Array(K * n).fill(NONE), paint = new Uint8Array(K * n * 4);
  const water = new Int16Array(K * n).fill(NONE), step = new Uint8Array(K * n);
  const kinds = { stone: 0, paving: 0, roof: 0, earth: 1, grass: 2, sand: 3, wood: 4 };
  for (let k = 0; k < n; k++) cols[k].forEach(([f, top, what], s) => {
    const q = s * n + k;
    fl[q] = Math.round(f * 100); ce[q] = Math.round(Math.min(top, 320) * 100);
    step[q] = kinds[what] === undefined ? 0 : kinds[what];
    if (f < -0.02 && top > 0.1 && what !== 'wood') water[q] = 0;              // (the river over it; not in a boat)
  });
  return { nx, nz, x0, z0, cell: c, layers: K, fl, ce, paint, water, step, steps: STEPS };
}

// ---- the land seen: the town's terrace, the quay under its paving, the bed under the water, the beach and the meadow;
// out to the haze as fields and low hills. Its steps tucked behind the walls that face them (not out in front of them)
const COL = { grass: new THREE.Color(0x8db568), sand: new THREE.Color(0xdcc89a), wet: new THREE.Color(0xb9a374), bed: new THREE.Color(0xa08f69), deep: new THREE.Color(0x6f6a55), earth: new THREE.Color(0xb59b74) };
function landY(x, z) {
  if (x >= Q.x0 - 0.01 && x <= Q.x1 + 0.01 && z > Q.back && z < northEdge(x) && !inQuay(x, z, 1.0)) {      // (the quay's edge: the bed's, or the bank's, behind its walls)
    if (x < Q.x0 + 1.0 && z < northEdge(x) - 1.0) return Q.top * smooth((northEdge(x) - z) / 6.5) - 0.02;
    return bedAt(x, 0);
  }
  if (z <= Q.back && z > Q.back - 1.0 && x >= TOWN[0] && x <= TOWN[1]) return groundAt(x, Q.back + 0.01) - 0.02;      // (the terrace's edge: the step behind its wall)
  const g = groundAt(x, z);
  return g - (paved(x, z) ? 0.08 : 0.012);
}
function landMesh(X0, X1, Z0, Z1, s, sink) {
  const g = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, Math.round((X1 - X0) / s), Math.round((Z1 - Z0) / s));
  g.rotateX(-Math.PI / 2); g.translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), cc = new THREE.Color();
  const hash = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let y = landY(x, z);
    if (sink && x > -162 && x < 132 && z > -72 && z < 94) y -= 1.5;         // (under the fine land: out of sight)
    p.setY(i, y);
    const k = kindAt(x, z, y);
    if (y < -0.15) cc.copy(COL.bed).lerp(COL.deep, smooth(-y / 4));
    else if (y < 0.3 && k !== 'stone') cc.copy(COL.wet);
    else cc.copy(k === 'sand' ? COL.sand : k === 'earth' ? COL.earth : k === 'stone' ? COL.earth : COL.grass);
    cc.multiplyScalar(0.93 + 0.12 * hash(Math.floor(x / 3), Math.floor(z / 3)));
    col.set([cc.r, cc.g, cc.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// ---- the water: a ribbon down the river carrying the flow (stylized-water.js, FLOW), over a picture of the bed
function waterRibbon() {
  const rows = [];
  for (let x = -720; x <= 640; x += Math.abs(x + 20) < 190 ? 1 : 4) rows.push(x);
  const ACROSS = 36, pos = [], flow = [], dir = [], idx = [];
  let F = 0;
  const speed = lerp(W.FLOW.pond, W.FLOW.stream, R.flow);
  for (let k = 0; k < rows.length; k++) {
    const x = rows[k], zn = northEdge(x), zs = southEdge(x), mid = (zn + zs) / 2, half = (zs - zn) / 2 + 7;
    const dz = (zc(x + 1) - zc(x - 1)) / 2, tl = Math.hypot(1, dz), tx = 1 / tl, tz = dz / tl;
    if (k > 0) F += Math.hypot(x - rows[k - 1], mid - (northEdge(rows[k - 1]) + southEdge(rows[k - 1])) / 2) * W.FLOW.pond / speed;
    for (let i = 0; i <= ACROSS; i++) {
      const u = -1 + 2 * i / ACROSS;
      pos.push(x, 0, mid + u * half); flow.push(F, u * half, R.flow); dir.push(tx, tz);
    }
  }
  const row = ACROSS + 1;
  for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < ACROSS; i++) {
    const a = k * row + i, b = a + row;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3));
  g.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}
// a boat's lid: where its inside is, drawn into the depth alone just before the water, so the river is not seen in it
function boatLid(b) {
  const h = b.hull, L = h.L, y = Math.min(0.2, h.rim - 0.12), pts = [];
  for (let i = 0; i <= 24; i++) {
    const u = -L / 2 + 0.05 + (L - 0.1) * i / 24, s = h.at(u);
    if (s.yb + 0.07 > y) continue;
    const half = Math.max(0, s.bb + (s.gb - s.bb) * (y - s.yb) / Math.max(0.01, s.yg - s.yb) - 0.05);
    pts.push([u, half]);
  }
  const g = new THREE.BufferGeometry(), pos = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ua, ha] = pts[i], [ub, hb] = pts[i + 1];
    pos.push(ua, y, -ha, ua, y, ha, ub, y, hb, ua, y, -ha, ub, y, hb, ub, y, -hb);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = 0.5; m.name = 'boat-lid';
  return m;
}

export async function createRiverWorld({ onStep = async () => {}, sun = [-0.52, 0.74, 0.5] } = {}) {
  await onStep('สะพานและท่าเรือ');
  const kit = createWallKit(), castle = createCastleKit(kit), alleys = createAlleyKit(kit, castle), river = createRiverKit(kit, castle);
  const placed = buildRiverside(kit, castle, alleys, river);
  const boats = buildBoats(river, placed);
  await onStep('ทางเดินของ Vivi');
  const floorMap = bakeFloorMap([...kit.solids, ...boats.flatMap((b) => b.solids)]);

  // ---- the water, as the game lays it
  await onStep('น้ำในแม่น้ำ');
  const field = createHeightField({ radius: 340, center: [-20, 20], cells: 800, heightFn: (x, z) => (inQuay(x, z) ? bedAt(x, 0) : groundAt(x, z)) });
  const foamTexture = await W.loadFoamTexture(), animeCells = createAnimeCells();
  const sim = W.createWaterSim({ rect: [-24, -24, 48], size: 512, field, foamTexture, level: 0, follow: true });
  const optics = W.createWaterOptics({ level: 0 });
  const droplets = createWaterDroplets({ time: N._internal.shared.uTime, sun });
  const far = '#d6e6ee';
  const water = new THREE.Mesh(waterRibbon(), W.waterMaterial({ field, animeCells, sim, optics, foamTexture, far, fadeA: 140, fadeB: 470, sun }));
  water.name = 'river-water'; water.renderOrder = 1; water.frustumCulled = false;
  const ripple = (x, y, z, strength = 1, radius = 0.26, mode = null) => {       // something touches the water (as on the game's maps)
    const kk = W.WATER_TUNE.ripple.value, foam = W.WATER_TUNE.splashFoam.value, drop = W.WATER_TUNE.drops.value;
    if (mode === 'plain') sim.impulse(x, z, radius, -0.03 * strength * kk);
    else if (mode === 'splash' || (mode === null && strength >= 1.5)) {
      if (sim.inside(x, z)) W.WATER_RINGS.add(x, z, Math.min(2, 0.7 * strength));
      sim.impulse(x, z, radius, 0.012 * strength * kk * W.WATER_TUNE.splashBump.value, Math.min(1, 0.4 * strength) * foam);
      if (drop > 0 && sim.inside(x, z)) droplets.emit(x, y, z, Math.min(0.4, strength / 2.4 * drop), Math.round(14 * Math.min(1.5, drop)));      // (drops and a ring: no crown, docs/world-rules.md)
    } else {
      const st = mode === 'step';
      if (st) W.WATER_WAKE.add(x, z, Math.min(1.3, 0.9 * strength));
      sim.impulse(x, z, radius, (st ? -0.042 : -0.03) * strength * kk, -Math.min(st ? 0.15 : 0.55, (st ? 0.18 : 0.75) * strength) * foam);
      if (st && drop > 0 && sim.inside(x, z)) droplets.emit(x, y, z, 0.16 * drop * strength, strength > 1.2 ? 3 : 2);
    }
  };

  // ---- her level: the places the page's buttons put her
  const yaw = (dx, dz) => Math.atan2(dx, dz);
  const st0 = placed.stairs[0], p3 = placed.piers[2], crownX = BR.crown[0];
  const places = [
    { name: '🏖 หาดทราย มองสะพาน', x: -14, z: southEdge(-14) + 3.2, heading: yaw(0.75, -0.66), pitch: -0.12 },
    { name: '⚓ ท่าเรือหิน', x: -46, z: northEdge(-46) - 3.5, heading: yaw(0.9, 0.42), pitch: -0.08 },
    { name: '🪵 ปลายท่าไม้', x: p3.x + p3.n[0] * (p3.L - 1.2), z: p3.z + p3.n[1] * (p3.L - 1.2), heading: yaw(p3.n[0], p3.n[1]), y: Q.top, pitch: -0.15 },
    { name: '🛶 บันไดลงน้ำ', x: st0.x + st0.d[0] * 1.1 + st0.n[0] * 0.9, z: st0.z + st0.d[1] * 1.1 + st0.n[1] * 0.9, heading: yaw(st0.n[0], st0.n[1]), y: 0.35, pitch: 0.32 },
    { name: '🏰 หน้าหอประตูสะพาน', x: BR.x, z: BZ0 - 9, heading: yaw(0, 1), y: T.y, pitch: 0.05 },
    { name: '🌉 กลางสะพาน', x: BR.x + 1.2, z: BZ0 + crownX, heading: yaw(0, -1), y: deckAt(crownX), pitch: 0.06 },
    { name: '🏊 ในแม่น้ำ ใต้ซุ้มสะพาน', x: BR.x - 14, z: BZ0 + SPANS[1].a + 6, heading: yaw(1, 0), y: 0 },
  ];
  for (const p of places) if (p.y === undefined) p.y = groundAt(p.x, p.z);
  const heardRiver = [];
  for (let x = -720; x <= 640; x += 10) heardRiver.push([x, zc(x), 0, southEdge(x) - northEdge(x)]);
  const level = createCaveLevel({
    floorMap, colliders: kit.colliders.slice(), trunks: [], crowns: [],
    layout: { spawn: { x: places[0].x, z: places[0].z, yaw: places[0].heading, y: places[0].y }, places },
    ripple,
  });
  level.farDrop = 30;                                                       // (off the bridge, the tower, the roofs)
  level.heard = { ways: [heardRiver], rivers: [true] };                     // (ambience-places.js: the river's sound along it)

  await onStep('หลังคา หิน และเรือ');
  const object = new THREE.Group();
  const landMat = new THREE.MeshLambertMaterial({ vertexColors: true }), land = new THREE.Mesh(landMesh(-160, 130, -72, 94, 1, false), landMat);
  const landFar = new THREE.Mesh(landMesh(-720, 640, -440, 540, 8, true), landMat);
  land.name = 'land'; landFar.name = 'land-far';
  land.receiveShadow = landFar.receiveShadow = true;
  land.layers.enable(W.UNDERWATER); landFar.layers.enable(W.UNDERWATER);    // (seen through the water: the bed)
  const pieces = kit.object();
  for (const m of pieces.children) if (m.name === 'wetStone' || m.name === 'timber' || m.name === 'rope') m.layers.enable(W.UNDERWATER);
  object.add(land, landFar, pieces, water, droplets.points);
  const lids = [];
  for (const b of boats) {
    b.group.traverse((o) => o.layers.enable(W.UNDERWATER));
    if (b.bob) { const lid = boatLid(b); b.group.add(lid); lids.push(lid); }
    object.add(b.group);
  }

  const hide = [water, droplets.points, ...lids];
  let frame = 0;
  return {
    level, object, places, floorMap, kit, placed, boats, water, sim, optics, groundAt,
    underwater(obj) { obj.traverse((o) => o.layers.enable(W.UNDERWATER)); },
    update(dt, at) {
      N.update(dt);
      const t = N._internal.shared.uTime.value;
      for (const b of boats) if (b.bob) {                                     // (each boat rides the swell a little, in its own time)
        b.group.position.y = b.y + 0.028 * Math.sin(t * 1.1 + b.phase) + 0.012 * Math.sin(t * 1.9 + b.phase * 2.3);
        b.group.rotation.x = 0.012 * Math.sin(t * 0.9 + b.phase * 1.3);
        b.group.rotation.z = 0.007 * Math.sin(t * 0.7 + b.phase * 0.7);
      }
      if (at) {
        sim.focus(at.x, at.z);
        W.WATER_WAKE.track(at.x, at.z, level.waterDepthAt(at.x, at.z, at.y));
      }
    },
    // before the frame is drawn: the waves round her a step on, the drops, the water's two pictures (what is seen through
    // it, every frame; what is mirrored on it, every other frame)
    draw(renderer, scene, camera, dt) {
      sim.step(renderer, dt);
      droplets.update(renderer);
      camera.updateMatrixWorld();
      frame++;
      optics.render(renderer, scene, camera, hide, true, frame % 2 === 1);
    },
  };
}
