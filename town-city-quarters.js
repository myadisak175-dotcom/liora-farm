// town-city-quarters.js
// The town's houses near and far (town-city.html: her town built up, several hundred houses; a phone holds it). Every
// house is laid once, at load, LIGHT (town-houses-kit.js's light mode: the same house from the same recipe, its faces,
// timbers, windows and roof where they are, drawn flat; a seventh of the triangles): all of them in one mesh for the
// whole town (town-merged.js: one material, one draw). Near her the houses are built WHOLE, a cell of the town at a
// time, a house a frame (a few ms: walking never stops for it), and when a cell is whole its light houses are hidden
// (in the picture and in the sun's map); far again, its whole houses are let go (their memory freed) and the light ones
// shown. What she meets of every house is its solids, the same light or whole, laid at load (kit: its solids and
// colliders for her level).
//
//   const q = createQuarters({ box: [x0, x1, z0, z1], cell, near, far, budget })
//   q.recipe(rng, opts)            town-houses-kit.js's recipe
//   q.add(spec, frame)             a house ({ x, y, z, yaw }: its frame, as kit.at's); returns house()'s { eave, ridge, … }
//   q.finish()                     after the last add: the light mesh made
//   q.object                       the group: the light mesh, the whole cells
//   q.kit                          the light houses' kit: kit.solids, kit.colliders (what she meets)
//   q.update(eye, ms)              each frame (eye: { x, y, z }, the camera's or hers): cells within `near` m built whole
//                                  (ms a frame at most, at least a house), cells past `far` let go
//   q.settle(eye)                  every cell near the eye whole now (the first frame; pictures)
//   q.counts()                     { houses, cells, whole, building, light tris }
//   q.eachWhole(fn)                (town-roof-tiles.js, ROOF_TILES.on) each house standing whole, with its clay slopes as
//                                  the house kit gave them (it.slopes) and where its roof is (it.roof: [x, y, z, radius])

import { createWallKit } from './town-wall-kit.js';
import { createCastleKit } from './castle-kit.js';
import { createHouseKit, ROOF_TILES } from './town-houses-kit.js';
import * as THREE from 'three';
import { merger, farMesh, hideTexture, release, INDEX } from './town-merged.js';

// where a house's clay roof is: the middle of its slopes' corners, and how far from it the farthest is
function roofOf(slopes) {
  let x = 0, y = 0, z = 0, n = 0, r = 0;
  for (const s of slopes) for (const p of s.P) { x += p[0]; y += p[1]; z += p[2]; n++; }
  if (!n) return null;
  x /= n; y /= n; z /= n;
  for (const s of slopes) for (const p of s.P) r = Math.max(r, Math.hypot(p[0] - x, p[1] - y, p[2] - z));
  return [x, y, z, r];
}

export function createQuarters({ box = [-300, 300, -300, 360], cell = 40, near = 62, far = 92, budget = 4 } = {}) {
  const [x0, x1, z0, z1] = box, NX = Math.ceil((x1 - x0) / cell), NZ = Math.ceil((z1 - z0) / cell);
  const kit = createWallKit(), light = createHouseKit(kit, createCastleKit(kit), { mode: 'light' });
  const cells = [], ranges = new Map(), hide = hideTexture(NX * NZ, NX);
  const object = new THREE.Group();
  object.name = 'town-houses';
  let farObj = null, current = null, houses = 0, took = 6;          // (took: ms a whole house has taken lately)
  // the light houses' vertices, packed as they are laid (a phone's memory: a plain list holds a number in 8 bytes):
  // per material, chunks of { P, N, U, C } and how many vertices so far
  const packed = new Map(), FLUSH = 1.2e6;
  const flush = () => {
    for (const [n, mk] of Object.entries(kit.M)) {
      const k = mk.p.length / 3;
      if (!k || !(n in INDEX)) { mk.p = []; mk.n = []; mk.u = []; continue; }
      const C = new Uint16Array(k), P = new Float32Array(mk.p), U = new Float32Array(mk.u), N = new Int8Array(k * 3);
      for (let i = 0; i < k * 3; i++) N[i] = Math.round(mk.n[i] * 127);
      const pk = packed.get(n) || { chunks: [], count: 0 };
      for (const [a, b, c] of ranges.get(n) || []) C.fill(c, a - pk.count, b - pk.count);
      pk.chunks.push({ P, N, U, C }); pk.count += k; packed.set(n, pk);
      ranges.delete(n);
      mk.p = []; mk.n = []; mk.u = [];
    }
  };
  let numbers = 0;
  const PIECE = 12000;                                                // (vertices merged a step: a few ms)

  const cellAt = (x, z) => {
    const i = Math.min(NX - 1, Math.max(0, Math.floor((x - x0) / cell))), j = Math.min(NZ - 1, Math.max(0, Math.floor((z - z0) / cell))), id = i + j * NX;
    if (!cells[id]) cells[id] = { id, i, j, items: [], y: 0, state: 'light', d: Infinity, group: null };
    return cells[id];
  };
  // how far a cell is from the eye: to its square on the ground, and up to its houses
  const distance = (c, e) => {
    const cx = x0 + c.i * cell, cz = z0 + c.j * cell, dx = Math.max(cx - e.x, 0, e.x - cx - cell), dz = Math.max(cz - e.z, 0, e.z - cz - cell);
    return Math.hypot(dx, dz, Math.max(0, e.y - c.y - 12));
  };
  const letGo = (c) => {
    if (c.group) { object.remove(c.group); c.group.traverse((m) => { if (m.isMesh) m.geometry.dispose(); }); c.group = null; }
    if (current && current.c === c) current = null;
    hide.set(c.id, false);
    c.state = 'light';
  };
  // a step of building: a house; the cell's merging, a piece; its last (its mesh shown, its light houses hidden)
  const step = () => {
    if (!current) {
      let best = null;
      for (const c of cells) if (c && c.state === 'queued' && (!best || c.d < best.d)) best = c;
      if (!best) return false;
      const k = createWallKit();
      current = { c: best, kit: k, houses: createHouseKit(k, createCastleKit(k)), n: 0 };
      best.state = 'building';
    }
    const { c } = current;
    if (current.n < c.items.length) {
      const it = c.items[current.n++], t0 = performance.now();
      const cap = ROOF_TILES.on ? (ROOF_TILES.capture = []) : null;          // (the kit's tiles: its clay slopes kept)
      try { current.kit.at(it.frame, () => current.houses.house(it.spec)); } finally { ROOF_TILES.capture = null; }
      if (cap) { it.slopes = cap; it.roof = roofOf(cap); }
      took = took * 0.8 + (performance.now() - t0) * 0.2;
      return true;
    }
    if (!current.merge) current.merge = merger(current.kit, { name: `houses-${c.id}`, free: true });
    if (!current.merge.step(PIECE)) return true;
    c.group = current.merge.group;
    object.add(c.group);
    hide.set(c.id, true);
    c.state = 'whole';
    current = null;
    return true;
  };

  const q = {
    kit, object, recipe: light.recipe,
    add(spec, frame) {
      const cs = Math.cos(frame.yaw || 0), sn = Math.sin(frame.yaw || 0), u = spec.L / 2, v = spec.D / 2;
      const c = cellAt(frame.x + u * cs + v * sn, frame.z - u * sn + v * cs);
      const before = {};
      for (const [n, mk] of Object.entries(kit.M)) before[n] = mk.p.length / 3;
      let out;
      kit.at(frame, () => { out = light.house(spec); });
      for (const [n, mk] of Object.entries(kit.M)) {
        const a = before[n], b = mk.p.length / 3, o = (packed.get(n) || { count: 0 }).count;      // (ranges: counted from the material's first vertex)
        if (b > a) { if (!ranges.has(n)) ranges.set(n, []); ranges.get(n).push([o + a, o + b, c.id]); numbers += (b - a) * 8; }
      }
      if (numbers > FLUSH) { flush(); numbers = 0; }
      c.y = (c.y * c.items.length + (frame.y || 0)) / (c.items.length + 1);
      c.items.push({ spec, frame, cell: c });
      houses++;
      return out;
    },
    finish() {
      flush();
      let total = 0;
      for (const pk of packed.values()) total += pk.count;
      const P = new Float32Array(total * 3), N = new Int8Array(total * 3), U = new Float32Array(total * 2), A = new Uint8Array(total), C = new Uint16Array(total);
      let o = 0;
      for (const [n, pk] of packed) for (const ch of pk.chunks) {
        const k = ch.C.length;
        P.set(ch.P, o * 3); N.set(ch.N, o * 3); U.set(ch.U, o * 2); C.set(ch.C, o); A.fill(INDEX[n], o, o + k);
        o += k;
      }
      packed.clear();                                                     // (drawn now; its solids stay)
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true));
      g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      g.setAttribute('aMat', new THREE.BufferAttribute(A, 1));
      g.setAttribute('aCell', new THREE.BufferAttribute(C, 1));
      g.computeBoundingSphere();
      release(g);
      farObj = farMesh(g, hide);
      object.add(farObj);
      q.lightTris = total / 3;
    },
    update(eye, ms = budget) {
      if (!eye) return;
      for (const c of cells) {
        if (!c) continue;
        c.d = distance(c, eye);
        if (c.d < near && c.state === 'light') c.state = 'queued';
        else if (c.d > far && c.state !== 'light') letGo(c);
      }
      // (a step at least; another only if a house's time is still left in the frame's)
      const t0 = performance.now();
      do { if (!step()) break; } while (performance.now() - t0 + (current && current.n < current.c.items.length ? took : 2) < ms);
    },
    settle(eye) { q.update(eye, 0); while (step()); },
    eachWhole(fn) { for (const c of cells) if (c && c.state === 'whole') for (const it of c.items) if (it.slopes && it.slopes.length) fn(it); },
    get took() { return took; },
    counts() {
      let whole = 0, building = 0, n = 0;
      for (const c of cells) if (c) { n++; if (c.state === 'whole') whole++; if (c.state === 'building' || c.state === 'queued') building++; }
      return { houses, cells: n, whole, building, lightTris: q.lightTris || 0 };
    },
  };
  return q;
}
