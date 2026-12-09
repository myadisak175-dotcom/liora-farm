// town-wall-world.js
// The town wall's trial (town-wall.html): a stretch of the town's wall in plain blocks, to play on before its stones are
// made. The user, 10 Dec 2026: "กำแพง อยาก ให้ ปีน ได้ กระโดด ลง จากกำแพงได้ ทีป้อม อาวุธอย่างปืน ใหญ่ เผื่อไว้เล่นเกมส์ ป้องกัน
// เมือง จาก มอน สแตมบีด ไว้ เดิน ชม บรรยากาศเมืองได้": a wall she climbs, walks along over the town and jumps down from, towers
// with cannons, a field before it for a stampede to come over one day. Its sizes are what this trial is for: tried with
// her before the wall kit's stones are made to them (docs/town-kit.md).
//
// ONE PLAN, two readings: what she plays on (a floor map, read by cave-level.js as a room of the caves' kit is: her run,
// climbing any face to its top, her jumps and falls, the gate's passage under the wall walk: two floors over one spot) and
// what is seen (blocks merged by material: one draw each). The town's houses (town-backdrop.js) stand on their own lots,
// solid to her (not to be climbed: this trial is the wall's).
//
//   const world = await createTownWallWorld({ town })      town: loadTownBackdrop(...) or null
//   world.level       for createPlayer (cave-level.js: heightAt, standAt, footing, ceilAt, cameraReach, places ...)
//   world.object      the blocks and the ground (add to the scene)
//   world.places      [{ name, x, z, heading, y }]: the first is where she starts
//   PLAN, groundAt(x, z): the sizes (m) and the land
//
// THE PLAN (three.js metres: x east, z south, y up; the town's ground is y 0; assets/town's houses stand where they stand):
//   the wall along the town's west side, 3.2 m thick, its walk 9 m up, 2.4 m wide, a parapet 0.8 m thick on its outer
//   side: merlons 1.8 m over the walk, embrasures 1.0 m, nothing on the town side (she may hop off into the town).
//   Two ways to walk it, to compare: north of the gate a roofed walk (a timber roof on posts, the parapet closed up to it,
//   2.6 m under it at its inner edge), south of it an open one.
//   The gate where the high street goes out: a round arch 4.4 m wide, 5.8 m high, the walk over it; a round tower either
//   side of it outside, 15 m. A round tower at each end, 15 m, its top a platform for cannons; two cannons on the open walk.
//   Stone stairs up from the town along the wall's inner face, one each side of the gate. West of the wall the field falls
//   away 3 m, open, for what may come over it.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCaveLevel } from './cave-level.js';

export const PLAN = {
  cell: 0.4,                                                    // m between the floor map's columns
  sky: 300,                                                     // m: the open air's top
  map: { x0: -112, x1: 52, z0: -52, z1: 50 },
  field: { from: -54.8, to: -74, low: -3.0 },                   // the ground falls from the wall's foot to low at x = to
  wall: { outer: -54.8, inner: -51.6, z0: -38.4, z1: 36.4, walk: 9.0, parapet: 0.8 },
  merlon: { high: 1.8, low: 1.0, len: 1.6, gap: 0.8 },          // over the walk: a merlon, then an embrasure, along it
  roofed: { z0: -34.0, z1: 4.4, clear: 2.6, fall: 0.6, thick: 0.35, posts: 3.2 },
  gate: { z0: 7.0, z1: 11.4, spring: 3.6 },                     // the high street's width; its arch springs at 3.6 m
  towers: [
    { name: 'north', x: -53.2, z: -38.4, r: 4.4, top: 15.0 },
    { name: 'south', x: -53.2, z: 36.4, r: 4.4, top: 15.0 },
    { name: 'gate-north', x: -57.4, z: 3.6, r: 3.4, top: 15.0 },
    { name: 'gate-south', x: -57.4, z: 14.8, r: 3.4, top: 15.0 },
  ],
  stairs: [                                                     // from z0 (its foot, on the ground) to z1 (at the walk, against an end tower:
    { x0: -51.6, x1: -50.0, z0: -17.4, z1: -35.4 },            // straight on at the top is the tower's face, not a 9 m drop)
    { x0: -51.6, x1: -50.0, z0: 15.4, z1: 33.4 },
  ],
  steps: 0.2,                                                   // m a step rises (0.4 m a tread: one column)
  cannons: [                                                    // where and which way (yaw: 0 is +z, -PI/2 is west)
    { x: -55.8, z: 36.4, y: 15.0, yaw: -Math.PI / 2 }, { x: -55.0, z: 38.9, y: 15.0, yaw: -Math.PI / 4 },
    { x: -55.8, z: -38.4, y: 15.0, yaw: -Math.PI / 2 }, { x: -55.0, z: -40.9, y: 15.0, yaw: -3 * Math.PI / 4 },
    { x: -59.0, z: 3.6, y: 15.0, yaw: -Math.PI / 2 }, { x: -59.0, z: 14.8, y: 15.0, yaw: -Math.PI / 2 },
    { x: -53.3, z: 21.2, y: 9.0, yaw: -Math.PI / 2 }, { x: -53.3, z: 28.4, y: 9.0, yaw: -Math.PI / 2 },
  ],
  // the trodden ways (earth underfoot): the town's streets (assets/town/town_layout.json), the strip inside the wall, the
  // road out through the gate and over the field
  ways: [
    [-112, 48, 7.0, 11.4], [-48, 48, -15.65, -10.65], [-48, -45.6, -15.65, 11.4], [45.6, 48, -15.65, 11.4], [-51.6, -48, -38, 36],
  ],
};
const P = PLAN, W = P.wall, M = P.merlon, R = P.roofed, G = P.gate;
const NONE = -32768;
const DEEP = -40;                                               // m: what is under everything

export function groundAt(x, z) {
  const F = P.field;
  if (x >= F.from) return 0;
  const t = Math.min(1, (F.from - x) / (F.from - F.to));
  return F.low * t * t * (3 - 2 * t);
}
const onWay = (x, z) => P.ways.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1);

// ---- the plan's solids at a spot: [bottom, top, what its top is ('grass' | 'earth' | 'stone' | 'house')]
const inWall = (x, z) => x > W.outer && x < W.inner && z > W.z0 && z < W.z1;
const inParapet = (x) => x < W.outer + W.parapet;
const roofedAt = (z) => z > R.z0 && z < R.z1;
const inGate = (z) => z > G.z0 && z < G.z1;
const archTop = (z) => { const r = (G.z1 - G.z0) / 2, c = (G.z0 + G.z1) / 2, d = z - c; return G.spring + Math.sqrt(Math.max(0, r * r - d * d)); };
const merlonAt = (s) => ((s % (M.len + M.gap)) + (M.len + M.gap)) % (M.len + M.gap) < M.len;      // s: metres along
// round a tower: a whole number of merlons and embrasures (the nearest to their lengths on the wall), from angle 0 (+x)
const ringOf = (t) => { const k = Math.round(2 * Math.PI * t.r / (M.len + M.gap)); return { k, a: 2 * Math.PI / k, m: (2 * Math.PI / k) * M.len / (M.len + M.gap) }; };
const merlonRound = (t, angle) => { const { a, m } = ringOf(t), u = ((angle % a) + a) % a; return u < m; };
const roofUnder = (x) => W.walk + R.clear + R.fall * (W.inner - x) / (W.inner - W.outer - W.parapet);
function solidsAt(x, z, houses) {
  const g = groundAt(x, z), out = [[DEEP, g, onWay(x, z) ? 'earth' : 'grass']];
  if (inWall(x, z)) {
    const roofed = roofedAt(z);
    let top = W.walk;
    if (inParapet(x)) top = roofed ? roofUnder(W.outer + W.parapet) + R.thick : W.walk + (merlonAt(z - W.z0) ? M.high : M.low);
    if (inGate(z)) out.push([archTop(z), top, 'stone']);                     // over the passage: the arch, the walk, the parapet
    else out.push([DEEP, top, 'stone']);
    if (roofed && !inParapet(x)) { const u = roofUnder(x); out.push([u, u + R.thick, 'stone']); }
  }
  for (const t of P.towers) {
    const dx = x - t.x, dz = z - t.z, d2 = dx * dx + dz * dz;
    if (d2 >= t.r * t.r) continue;
    let top = t.top;
    if (d2 > (t.r - W.parapet) * (t.r - W.parapet)) top += merlonRound(t, Math.atan2(dz, dx) + 2 * Math.PI) ? M.high : M.low;
    out.push([DEEP, top, 'stone']);
  }
  for (const s of P.stairs) {
    if (!(x > s.x0 && x < s.x1 && z > Math.min(s.z0, s.z1) && z < Math.max(s.z0, s.z1))) continue;
    const n = Math.round(W.walk / P.steps), u = Math.abs(z - s.z0) / Math.abs(s.z1 - s.z0);
    out.push([DEEP, Math.min(n, Math.floor(u * n) + 1) * P.steps, 'stone']);
  }
  for (const h of houses) {
    if (h.rects.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1)) out.push([DEEP, h.ridge, 'house']);
  }
  return out;
}
const PAINT = { grass: [0, 0, 200, 0], earth: [220, 0, 0, 0], stone: [0, 0, 0, 150], house: [0, 0, 0, 255] };

// ---- the floor map: each column's spans of air, from the lowest up (cave-level.js, THE FLOOR MAP)
function bakeFloorMap(houses) {
  const c = P.cell, x0 = P.map.x0 + c / 2, z0 = P.map.z0 + c / 2;       // (columns at the cells' middles: a 0.4 m plan's faces fall between two)
  const nx = Math.floor((P.map.x1 - P.map.x0) / c), nz = Math.floor((P.map.z1 - P.map.z0) / c), n = nx * nz;
  const cols = new Array(n);
  let K = 1;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const s = solidsAt(x0 + i * c, z0 + j * c, houses).sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const q of s) {
      const last = merged[merged.length - 1];
      if (last && q[0] <= last[1] + 1.0) {                                  // (touching, or less than a metre of air between: one)
        if (q[1] > last[1]) { last[1] = q[1]; last[2] = q[2]; }
      } else merged.push(q.slice());
    }
    const spans = merged.map((m, a) => [m[1], a + 1 < merged.length ? merged[a + 1][0] : P.sky, m[2]]);
    cols[i * nz + j] = spans;
    if (spans.length > K) K = spans.length;
  }
  const fl = new Int16Array(K * n).fill(NONE), ce = new Int16Array(K * n).fill(NONE), paint = new Uint8Array(K * n * 4);
  for (let k = 0; k < n; k++) cols[k].forEach(([f, top, what], s) => {
    const q = s * n + k;
    fl[q] = Math.round(f * 100); ce[q] = Math.round(top * 100);
    paint.set(PAINT[what], q * 4);
  });
  return { nx, nz, x0, z0, cell: c, layers: K, fl, ce, paint };
}

// ---- what is seen: blocks, merged by material
const box = (x0, x1, y0, y1, z0, z1) => {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
};
// a prism: a flat outline in x, z (counter-clockwise seen from above) stood from y0 to y1
function prism(points, y0, y1) {
  const pos = [], tri = THREE.ShapeUtils.triangulateShape(points.map(([x, z]) => new THREE.Vector2(x, -z)), []);
  for (const [a, b, c] of tri) {                                             // top and bottom
    pos.push(points[a][0], y1, points[a][1], points[b][0], y1, points[b][1], points[c][0], y1, points[c][1]);
    pos.push(points[a][0], y0, points[a][1], points[c][0], y0, points[c][1], points[b][0], y0, points[b][1]);
  }
  for (let i = 0; i < points.length; i++) {                                 // the sides
    const [ax, az] = points[i], [bx, bz] = points[(i + 1) % points.length];
    pos.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
const sector = (cx, cz, r0, r1, a0, a1, y0, y1) => {                        // a piece of a ring, from angle a0 to a1
  const pts = [], k = Math.max(2, Math.ceil((a1 - a0) / 0.12));
  for (let i = 0; i <= k; i++) { const a = a0 + (a1 - a0) * i / k; pts.push([cx + Math.cos(a) * r1, cz + Math.sin(a) * r1]); }
  for (let i = k; i >= 0; i--) { const a = a0 + (a1 - a0) * i / k; pts.push([cx + Math.cos(a) * r0, cz + Math.sin(a) * r0]); }
  const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  return prism(area > 0 ? pts.reverse() : pts, y0, y1);
};
const flat = (g) => { const h = g.index ? g.toNonIndexed() : g; h.deleteAttribute('uv'); return h; };

function buildBlocks() {
  const stone = [], timber = [], roof = [], iron = [], wood = [];
  // the wall's body, but at the gate
  const gw = 1.2;                                                            // m of wall either side of the arch, in its slab
  stone.push(box(W.outer, W.inner, DEEP / 8, W.walk, W.z0, G.z0 - gw), box(W.outer, W.inner, DEEP / 8, W.walk, G.z1 + gw, W.z1));
  {                                                                          // the gate's slab, the arch through it
    const s = new THREE.Shape();
    s.moveTo(G.z0 - gw, DEEP / 8); s.lineTo(G.z1 + gw, DEEP / 8); s.lineTo(G.z1 + gw, W.walk); s.lineTo(G.z0 - gw, W.walk); s.lineTo(G.z0 - gw, DEEP / 8);
    const hole = new THREE.Path(), r = (G.z1 - G.z0) / 2, c = (G.z0 + G.z1) / 2;
    hole.moveTo(G.z0, 0); hole.lineTo(G.z0, G.spring); hole.absarc(c, G.spring, r, Math.PI, 0, true); hole.lineTo(G.z1, 0); hole.lineTo(G.z0, 0);
    s.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(s, { depth: W.inner - W.outer, bevelEnabled: false, curveSegments: 24 });
    g.rotateY(-Math.PI / 2); g.translate(W.inner, 0, 0);                    // (shape: z along, y up; pushed through the wall westward)
    stone.push(g);
  }
  // the parapet: open (merlons and embrasures) or closed up to the roof
  const P0 = W.outer, P1 = W.outer + W.parapet, step = M.len + M.gap;
  for (let s = 0; s < W.z1 - W.z0; s += step) {
    const z = W.z0 + s;
    for (const [a, b, high] of [[z, z + M.len, M.high], [z + M.len, z + step, M.low]]) {
      const lo = Math.max(a, R.z1), hi = Math.min(b, W.z1);                // (the open stretch: south of the roofed one)
      if (hi > lo) stone.push(box(P0, P1, W.walk - 0.01, W.walk + high, lo, hi));
      const lo2 = Math.max(a, W.z0), hi2 = Math.min(b, R.z0);              // (north of it, to the tower)
      if (hi2 > lo2) stone.push(box(P0, P1, W.walk - 0.01, W.walk + high, lo2, hi2));
    }
  }
  const top = roofUnder(P1) + R.thick;
  stone.push(box(P0, P1, W.walk - 0.01, top, R.z0, R.z1));                // (the roofed stretch: closed up to the roof)
  {                                                                          // the roof over the walk, on posts at its inner edge
    const s = new THREE.Shape();
    s.moveTo(P1, roofUnder(P1)); s.lineTo(W.inner + 0.3, roofUnder(W.inner + 0.3)); s.lineTo(W.inner + 0.3, roofUnder(W.inner + 0.3) + R.thick); s.lineTo(P1, top); s.lineTo(P1, roofUnder(P1));
    const g = new THREE.ExtrudeGeometry(s, { depth: R.z1 - R.z0, bevelEnabled: false });
    g.translate(0, 0, R.z0);
    roof.push(g);
    for (let z = R.z0 + R.posts / 2; z < R.z1; z += R.posts) timber.push(box(W.inner - 0.24, W.inner - 0.02, W.walk, roofUnder(W.inner - 0.13), z - 0.11, z + 0.11));
    timber.push(box(W.inner - 0.26, W.inner, roofUnder(W.inner - 0.13) - 0.26, roofUnder(W.inner - 0.13), R.z0, R.z1));     // (the plate along the posts' heads)
  }
  // the towers and their parapets
  for (const t of P.towers) {
    const g = new THREE.CylinderGeometry(t.r, t.r, t.top - DEEP / 8, 40, 1);
    g.translate(t.x, (t.top + DEEP / 8) / 2, t.z);
    stone.push(g);
    const { k, a, m } = ringOf(t);
    for (let i = 0; i < k; i++) {
      const a0 = i * a;
      stone.push(sector(t.x, t.z, t.r - W.parapet, t.r, a0, a0 + m, t.top - 0.01, t.top + M.high));
      stone.push(sector(t.x, t.z, t.r - W.parapet, t.r, a0 + m, a0 + a, t.top - 0.01, t.top + M.low));
    }
  }
  // the stairs up from the town
  for (const s of P.stairs) {
    const n = Math.round(W.walk / P.steps), dir = Math.sign(s.z1 - s.z0), run = Math.abs(s.z1 - s.z0) / n;
    for (let i = 0; i < n; i++) {
      const za = s.z0 + dir * i * run, zb = za + dir * run;
      stone.push(box(s.x0, s.x1, -0.5, (i + 1) * P.steps, Math.min(za, zb), Math.max(za, zb)));
    }
  }
  // the cannons: an iron barrel on a wooden carriage, its two wheels
  for (const c of P.cannons) {
    const m = new THREE.Matrix4().makeRotationY(c.yaw).setPosition(c.x, c.y, c.z);
    const barrel = new THREE.CylinderGeometry(0.17, 0.25, 2.3, 16); barrel.rotateX(Math.PI / 2); barrel.translate(0, 0.78, 0.35);
    const muzzle = new THREE.CylinderGeometry(0.22, 0.22, 0.14, 16); muzzle.rotateX(Math.PI / 2); muzzle.translate(0, 0.78, 1.47);
    const breech = new THREE.SphereGeometry(0.26, 14, 10); breech.translate(0, 0.78, -0.8);
    for (const g of [barrel, muzzle, breech]) { g.applyMatrix4(m); iron.push(g); }
    const cart = box(-0.34, 0.34, 0.25, 0.62, -0.9, 0.7); cart.applyMatrix4(m); wood.push(cart);
    for (const sx of [-0.46, 0.46]) {
      const w = new THREE.CylinderGeometry(0.4, 0.4, 0.12, 18); w.rotateZ(Math.PI / 2); w.translate(sx, 0.4, 0.2); w.applyMatrix4(m); wood.push(w);
    }
  }
  const group = new THREE.Group();
  group.name = 'wall';
  const mats = {
    stone: new THREE.MeshLambertMaterial({ color: 0xbcb4a8 }), timber: new THREE.MeshLambertMaterial({ color: 0x7a5638 }),
    roof: new THREE.MeshLambertMaterial({ color: 0xb35c3e }), iron: new THREE.MeshLambertMaterial({ color: 0x3a3c41 }),
    wood: new THREE.MeshLambertMaterial({ color: 0x8b6845 }),
  };
  for (const [name, list] of Object.entries({ stone, timber, roof, iron, wood })) {
    const mesh = new THREE.Mesh(mergeGeometries(list.map(flat)), mats[name]);
    mesh.name = name; mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

// the land: the town's flat ground and the field falling away, grass and the trodden ways, out to the haze
function buildGround() {
  const g = new THREE.PlaneGeometry(460, 420, 184, 168);
  g.rotateX(-Math.PI / 2); g.translate(-70, 0, 0);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  const grass = new THREE.Color(0x8db568), earth = new THREE.Color(0xb59b74);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, groundAt(x, z) - 0.02);
    c.copy(onWay(x, z) ? earth : grass);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'ground'; mesh.receiveShadow = true;
  return mesh;
}

export async function createTownWallWorld({ town = null } = {}) {
  const houses = town ? town.footprints : [];
  const floorMap = bakeFloorMap(houses);
  const yaw = (dx, dz) => Math.atan2(dx, dz);
  const places = [
    { name: '🏘 ในเมือง ถนนใหญ่', x: -40, z: 9.2, heading: yaw(-1, 0), y: 0 },
    { name: '🚪 หน้าประตูเมือง (นอกเมือง)', x: -72, z: 9.2, heading: yaw(1, 0), y: groundAt(-72, 9.2) },
    { name: '🧗 ตีนกำแพง ลองปีน', x: -56.4, z: 25.0, heading: yaw(1, 0), y: groundAt(-56.4, 25) },
    { name: '🧱 บนกำแพง ทางเดินเปิดโล่ง', x: -52.2, z: 24.0, heading: yaw(0, -1), y: W.walk },
    { name: '🏠 บนกำแพง ทางเดินมีหลังคา', x: -52.6, z: -10.0, heading: yaw(0, -1), y: W.walk },
    { name: '💣 ป้อมปืนใหญ่ หอคอยใต้', x: -52.6, z: 36.4, heading: yaw(-1, 0), y: 15.0 },
    { name: '💣 ป้อมปืนใหญ่ หอคอยเหนือ', x: -52.6, z: -38.4, heading: yaw(-1, 0), y: 15.0 },
    { name: '🏰 บนหอประตูเมือง', x: -57.0, z: 14.8, heading: yaw(-1, 0), y: 15.0 },
  ];
  const colliders = [];
  for (const c of P.cannons) colliders.push([c.x, c.z, c.y > 10 ? 0.75 : 0.6, c.y - 0.1, c.y + 1.4]);
  for (let z = R.z0 + R.posts / 2; z < R.z1; z += R.posts) colliders.push([W.inner - 0.13, z, 0.13, W.walk - 0.1, W.walk + R.clear]);
  const level = createCaveLevel({
    floorMap, colliders, trunks: [], crowns: [],
    layout: { spawn: { x: places[0].x, z: places[0].z, yaw: places[0].heading, y: places[0].y }, places },
  });
  const object = new THREE.Group();
  object.add(buildGround(), buildBlocks());
  if (town) object.add(town.object);
  return { level, object, places, floorMap };
}
