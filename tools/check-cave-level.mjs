// tools/check-cave-level.mjs  —  cave-level.js checked without a browser:  node tools/check-cave-level.mjs
//
//   1. The three baked rooms (one floor under every spot) are read exactly as they were before a room could have several
//      floors: every answer of the level against the single-floor reading kept below (the level's own code until 28 Nov
//      2026), on a fine grid of spots, figure for figure.
//   2. Three made-up rooms with floors over one another, walked: a bridge over a hall, a stair winding down two turns over
//      itself, a tunnel under a floor (with a pit down into it, a dead end, a pool on each floor).
//   3. Her camera in all of them: never through a floor, a roof or a wall.
//   4. The kit's rooms (tools/make-cave-room.py): every place of a room stands on ground at its own height, every way of
//      stone in its description is walked from end to end with her feet on its line, her camera at every place's height;
//      every piece of its land and every waterway does what its kind promises (PIECES, below: a new kind gets its line
//      there), and so do its rails (a wall to her all along them) and an arcade, a statue, a moon maiden, a figure, a pinnacle and a round (STONES: a gate's bay is walked through, a bridge's
//      bays are open under it, a statue, a warrior, a maiden and a figure are walls to her, a round flight's treads are stood on), and she stands level at every mouth; its ground: every kind on its floors has a picture and a sound for
//      her steps, and every thing painted by hand lies on top where it was drawn (and sounds as its kind does); its
//      grass: every tuft stands on a floor, on ground that grows grass, out of the water and off laid stone, about as
//      thick as the tool means it to.
//   5. the kit's rooms joined at their open mouths (a mouth with "to": tools/make-cave-room.py; cave-world.js): the mouth
//      is the same in both rooms; their rock meets point for point on its plane, with the same light; both rooms' floor
//      maps say the same ground either side of it; and it can be walked through.
//   6. water dug by hand (🌊 ขุดน้ำ: cave-dig.js, its rule cave-dig-field.js): a room's "dig" is handed on by the bake as it
//      is in its description; dug in by the rule, it leaves every place on ground; and in every room of the kit, strokes of
//      each kind dug by each place: her level read again over the dug columns only (cave-level.js' dug, as the game does it
//      while she plays) answers as the level made anew from the dug map, spot for spot, her camera too.
//   7. the kit's rooms whole: their rock has no hole one sees the void through (where the bake cut it round what was laid
//      there, a round piece, until 1 Dec 2026 every fine piece too, what was laid covers the cut).
// Run it after changing cave-level.js, and after baking a room (one of the first three: its name is in ROOMS; a room of
// the kit: add its name to KIT).

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createCaveLevel } from '../cave-level.js';
import { digField, digFloor, roomReader, okOp, sprouts, clumpAt } from '../cave-dig-field.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOMS = ['fang-hall', 'cave-hall', 'boss-hall'];
const NONE = -32768;
let failed = 0;
const check = (what, ok, more = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${more ? '  ' + more : ''}`); };

// ---------------------------------------------------------------- 1. the baked rooms, against the single-floor reading
function loadRoom(name) {
  const L = JSON.parse(readFileSync(join(ROOT, 'assets/caves', name + '.json'), 'utf8'));
  const buf = readFileSync(join(ROOT, 'assets/caves', name + '.bin'));
  const bin = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), F = L.bin.floor, n = F.nx * F.nz * (F.layers || 1);
  const floorMap = { nx: F.nx, nz: F.nz, x0: F.x0, z0: F.z0, cell: F.cell, layers: F.layers,
    fl: new Int16Array(bin, F.floor, n), ce: new Int16Array(bin, F.ceil, n), paint: new Uint8Array(bin, F.paint, n * 4),
    kinds: F.kinds || [], ...(F.paint2 !== undefined ? { paint2: new Uint8Array(bin, F.paint2, n * 4) } : {}),
    ...(F.step !== undefined ? { step: new Uint8Array(bin, F.step, n), steps: F.steps } : {}),
    ...(F.water !== undefined ? { water: new Int16Array(bin, F.water, n) } : {}) };
  const G = L.bin.grass, grass = G ? { tufts: G.tufts, root: new Float32Array(bin, G.root, G.tufts * 3) } : null;
  const Me = L.bin.mesh, mesh = Me && Me.pos !== undefined && Me.light !== undefined ? { n: Me.vertices, pos: new Float32Array(bin, Me.pos, Me.vertices * 3), light: new Uint8Array(bin, Me.light, Me.vertices * 4), info: new Uint8Array(bin, Me.info, Me.vertices * 4) } : null;
  return { floorMap, layout: L, colliders: [], trunks: [], crowns: [], grass, mesh };
}
// the level as it read a room with one floor under every spot (cave-level.js until 28 Nov 2026, its own lines)
function singleFloor(hall) {
  const M = hall.floorMap, L = hall.layout, { nx, nz, x0, z0, cell } = M, n = nx * nz;
  const ROCK = 60, ROOM = 2.0, CLIFF = 0.9, E = 0.35, SWIM = 1.05, HEAD = 0.3;
  const fl = new Float32Array(n), ce = new Float32Array(n), ok = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const f = M.fl[i], c = M.ce[i];
    fl[i] = f === NONE ? NaN : f / 100; ce[i] = c === NONE ? NaN : c / 100;
    ok[i] = f !== NONE && ce[i] - fl[i] >= ROOM && M.paint[i * 4 + 3] < 200 ? 1 : 0;
  }
  const near = new Uint8Array(n);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    if (ok[i * nz + j]) continue;
    for (let a = Math.max(0, i - 2); a <= Math.min(nx - 1, i + 2); a++) for (let b = Math.max(0, j - 2); b <= Math.min(nz - 1, j + 2); b++) near[a * nz + b] = 1;
  }
  const pool = L.pool, poolR = pool.r + 2.0;
  const blend = (A, x, z, none) => {
    const fx = (x - x0) / cell, fz = (z - z0) / cell, i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) return none;
    const u = fx - i, v = fz - j, k = i * nz + j, a = A[k], b = A[k + nz], c = A[k + 1], d = A[k + nz + 1];
    let s = 0, w = 0, q;
    if (a === a) { q = (1 - u) * (1 - v); s += a * q; w += q; }
    if (b === b) { q = u * (1 - v); s += b * q; w += q; }
    if (c === c) { q = (1 - u) * v; s += c * q; w += q; }
    if (d === d) { q = u * v; s += d * q; w += q; }
    return w > 1e-6 ? s / w : none;
  };
  const floorOnly = (x, z, none) => blend(fl, x, z, none);
  const heightAt = (x, z) => {
    const fx = (x - x0) / cell, fz = (z - z0) / cell, i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) return ROCK;
    const u = fx - i, v = fz - j, k = i * nz + j, a = fl[k], b = fl[k + nz], c = fl[k + 1], d = fl[k + nz + 1];
    const A = a === a ? a : ROCK, B = b === b ? b : ROCK, C = c === c ? c : ROCK, D = d === d ? d : ROCK;
    return (A * (1 - u) + B * u) * (1 - v) + (C * (1 - u) + D * u) * v;
  };
  const standAt = (x, z) => floorOnly(x, z, ROCK);
  const slope = (x, z) => {
    const h = standAt(x, z);
    return Math.hypot((floorOnly(x + E, z, h) - floorOnly(x - E, z, h)) / (2 * E), (floorOnly(x, z + E, h) - floorOnly(x, z - E, h)) / (2 * E));
  };
  const waterDepthAt = (x, z) => {
    const dx = x - pool.c[0], dz = z - pool.c[1];
    if (dx * dx + dz * dz > poolR * poolR) return 0;
    return Math.max(0, pool.level - floorOnly(x, z, pool.level));
  };
  const footing = (x, z) => {
    const fx = (x - x0) / cell, fz = (z - z0) / cell, i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) return 'out';
    const k = i * nz + j;
    if (!ok[k] || !ok[k + nz] || !ok[k + 1] || !ok[k + nz + 1]) return 'wall';
    if (waterDepthAt(x, z) >= SWIM) return 'water';
    if (slope(x, z) < CLIFF) return 'ground';
    return near[k] || near[k + nz] || near[k + 1] || near[k + nz + 1] ? 'wall' : 'cliff';
  };
  const roofAt = (x, z) => blend(ce, x, z, Infinity);
  const ceilAt = (x, z) => Math.min(roofAt(x, z), roofAt(x + HEAD, z), roofAt(x - HEAD, z), roofAt(x, z + HEAD), roofAt(x, z - HEAD));
  const surfaceAt = (x, z) => {
    const i = Math.round((x - x0) / cell), j = Math.round((z - z0) / cell);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return 'stone';
    const k = (i * nz + j) * 4, p = M.paint;
    return p[k + 3] >= 128 ? 'stone' : p[k + 1] > 128 ? 'sand' : p[k] > 128 ? 'earth' : 'grass';
  };
  return { heightAt, standAt, footing, waterDepthAt, ceilAt, surfaceAt, slope };
}
const same = (a, b) => a === b || (a !== a && b !== b);
for (const name of ROOMS) {
  const hall = loadRoom(name), was = singleFloor(hall), now = createCaveLevel(hall), M = hall.floorMap;
  const t0 = performance.now();
  let spots = 0, off = 0, first = '', ground = 0;
  const step = M.cell * 0.37;
  for (let x = M.x0 - 1; x < M.x0 + M.nx * M.cell + 1; x += step) for (let z = M.z0 - 1; z < M.z0 + M.nz * M.cell + 1; z += step) {
    spots++;
    for (const y of [undefined, -5, 3, 40]) {                        // (a room with one floor answers the same at any height)
      const f = now.footing(x, z, y);
      const bad = !same(now.standAt(x, z, y), was.standAt(x, z)) ? 'standAt' : f !== was.footing(x, z) ? 'footing'
        : !same(now.waterDepthAt(x, z, y), was.waterDepthAt(x, z)) ? 'waterDepthAt' : !same(now.ceilAt(x, z, y), was.ceilAt(x, z)) ? 'ceilAt'
        : now.surfaceAt(x, z, y) !== was.surfaceAt(x, z) ? 'surfaceAt' : !same(now.heightAt(x, z), was.heightAt(x, z)) ? 'heightAt'
        : !same(now.slope(x, z, y), was.slope(x, z)) ? 'slope' : '';
      if (bad) { off++; if (!first) first = `${bad} at ${x.toFixed(2)}, ${z.toFixed(2)} (y ${y})`; }
      if (y === undefined && f === 'ground') ground++;
    }
  }
  check(`${name}: read as before`, off === 0, `${spots} spots x 4 heights, ${ground} on walkable ground, ${Math.round(performance.now() - t0)} ms${first ? '; first: ' + first : ''}`);
  // a step she may not take, put right the same way
  let moved = 0, diff = 0;
  for (let q = 0; q < 4000; q++) {
    const x = M.x0 + ((q * 7919) % 1000) / 1000 * M.nx * M.cell, z = M.z0 + ((q * 104729) % 1000) / 1000 * M.nz * M.cell;
    if (was.footing(x, z) !== 'ground') continue;
    for (let a = 0; a < 8; a++) {
      const p = { x: x + Math.sin(a * Math.PI / 4) * 0.5, y: 0, z: z + Math.cos(a * Math.PI / 4) * 0.5 }, from = { x, y: now.standAt(x, z), z };
      now.confine(p, from);
      moved++;
      if (was.footing(p.x, p.z) !== 'ground') diff++;
    }
  }
  check(`${name}: confine leaves her on ground`, diff === 0, `${moved} steps`);
  cameraCheck(name, hall, now);
}

// ---------------------------------------------------------------- 3. her camera: wherever it may go there is air
// from every walkable spot (2 m apart), over her shoulders, 32 ways: every point of the line out to where it may reach
// has the room's air at its height within 1.3 m (thin rock is no wall to it, by design: a fang, a column; but it is never
// deep in the rock, under a floor or over a roof, nor through a floor into the storey over or under)
function cameraCheck(name, hall, level, heights = [undefined]) {
  const M = hall.floorMap, K = M.layers || 1, n = M.nx * M.nz, R = Math.ceil(1.3 / M.cell);
  const airIn = (i, j, y) => {
    if (i < 0 || j < 0 || i >= M.nx || j >= M.nz) return false;
    for (let s = 0; s < K; s++) { const q = s * n + i * M.nz + j, f = M.fl[q]; if (f === NONE) break; if (y >= f / 100 + 0.05 && y <= M.ce[q] / 100 - 0.05) return true; }
    return false;
  };
  const inAir = (x, y, z) => {
    const i = Math.round((x - M.x0) / M.cell), j = Math.round((z - M.z0) / M.cell);
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) if (a * a + b * b <= R * R && airIn(i + a, j + b, y)) return true;
    return false;
  };
  const dirs = [];
  for (let a = 0; a < 8; a++) for (const p of [-0.2, 0.17, 0.6, 1.05]) dirs.push([Math.sin(a * Math.PI / 4) * Math.cos(p), Math.sin(p), Math.cos(a * Math.PI / 4) * Math.cos(p)]);
  const t0 = performance.now();
  let rays = 0, inRock = 0, short = 0, clear = 0, worst = '';
  for (const y0 of heights) for (let x = M.x0 + 1; x < M.x0 + M.nx * M.cell - 1; x += 2) for (let z = M.z0 + 1; z < M.z0 + M.nz * M.cell - 1; z += 2) {
    if (level.footing(x, z, y0) !== 'ground') continue;
    const y = level.standAt(x, z, y0) + 1.75 * 0.82 + 0.25;
    for (const [dx, dy, dz] of dirs) {
      const r = level.cameraReach(x, y, z, dx, dy, dz, 4.3);
      rays++;
      if (r >= 4.3) clear++;
      if (r < 0.19) short++;
      for (let t = 0.3; t <= r; t += 0.1) {                             // (all the way out: never through a floor to the storey over or under)
        if (inAir(x + dx * t, y + dy * t, z + dz * t)) continue;
        inRock++; if (!worst) worst = `from ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)} toward ${dx.toFixed(2)}, ${dy.toFixed(2)}, ${dz.toFixed(2)}: ${r.toFixed(2)} m, in rock at ${t.toFixed(1)} m`;
        break;
      }
    }
  }
  check(`${name}: her camera stays in the room's air`, inRock === 0 && rays > 0, `${rays} lines, ${clear} to the full 4.3 m, ${short} with no room at all, ${Math.round(performance.now() - t0)} ms${worst ? '; first in rock: ' + worst : ''}`);
}

// ---------------------------------------------------------------- 2. made-up rooms with floors over one another
// a room from a function: spans(x, z) -> [[floor, roof], ...] from the lowest up (metres), on a 0.4 m grid 32 m square
function madeUp(spans, layout = {}) {
  const nx = 80, nz = 80, cell = 0.4, n = nx * nz, K = 2;
  const fl = new Int16Array(K * n).fill(NONE), ce = new Int16Array(K * n).fill(NONE), paint = new Uint8Array(K * n * 4);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const edge = i < 5 || j < 5 || i >= nx - 5 || j >= nz - 5;
    (edge ? [] : spans(i * cell, j * cell, i, j)).forEach(([f, c], s) => { fl[s * n + i * nz + j] = Math.round(f * 100); ce[s * n + i * nz + j] = Math.round(c * 100); });
  }
  const hall = { floorMap: { nx, nz, x0: 0, z0: 0, cell, layers: K, fl, ce, paint }, layout: { spawn: { x: 16, z: 16, yaw: 0, y: 0 }, pool: { c: [999, 999], r: 0, level: -99 }, ...layout }, colliders: [], trunks: [], crowns: [] };
  return { hall, level: createCaveLevel(hall) };
}
const about = (a, b, e = 0.02) => Math.abs(a - b) <= e;

{ // ---- a bridge 4 m wide over a hall: banks 5 m up at either end, the hall's floor at 0 between them
  const { hall, level: B } = madeUp((x, z, i, j) => (i < 15 || i > 65 ? [[5, 20]] : j >= 35 && j <= 44 ? [[0, 4.2], [5, 20]] : [[0, 20]]));
  const mid = [16, 16];
  check('bridge: under it she stands on the hall floor, the bridge her roof', about(B.standAt(...mid, 0), 0) && about(B.ceilAt(...mid, 0), 4.2) && B.footing(...mid, 0) === 'ground');
  check('bridge: on it she stands on the deck, the hall\'s roof over her', about(B.standAt(...mid, 5), 5) && about(B.ceilAt(...mid, 5), 20) && B.footing(...mid, 5) === 'ground');
  check('bridge: jumping under it (feet 2.4 m up) she is still under it', about(B.standAt(...mid, 2.4), 0) && about(B.ceilAt(...mid, 2.4), 4.2));
  let y = 5, smooth = true, grounded = true;
  for (let x = 3; x <= 29; x += 0.1) { const h = B.standAt(x, 16, y); if (Math.abs(h - y) > 0.05) smooth = false; if (B.footing(x, 16, y) !== 'ground') grounded = false; y = h; }
  check('bridge: walked across from bank to bank, level all the way', smooth && grounded && about(y, 5));
  y = 0; smooth = true; grounded = true;
  for (let z = 6; z <= 26; z += 0.1) { const h = B.standAt(16, z, y); if (Math.abs(h - y) > 0.05) smooth = false; if (B.footing(16, z, y) !== 'ground') grounded = false; y = h; }
  check('bridge: walked under it across the hall, level all the way', smooth && grounded && about(y, 0));
  check('bridge: its side is an edge to step off (a face), not a wall', B.footing(16, 17.75, 5) === 'cliff' && B.standAt(16, 18.4, 5) < 0.05);
  check('bridge: off its side she falls to the hall floor', about(B.standAt(16, 19, 4.9), 0) && about(B.standAt(16, 19, 1), 0));
  check('bridge: a bank\'s face from the hall is a face to climb', B.footing(5.85, 10, 0) === 'cliff' && about(B.standAt(5.2, 10, 3), 5));
  check('bridge: asked without a height, the floor she was last on', (B.standAt(...mid, 5), about(B.standAt(...mid), 5)) && (B.standAt(...mid, 0), about(B.standAt(...mid), 0)));
  const up = B.cameraReach(16, 1.7, 16, 0, 1, 0, 6), upOnDeck = B.cameraReach(16, 6.7, 16, 0, 1, 0, 6), across = B.cameraReach(16, 1.7, 16, 0, 0.1, 0.995, 4.3);
  check('bridge: her camera under it stops under the deck; on it and out from under it, free', up > 1.6 && up < 2.4 && upOnDeck === 6 && across === 4.3, `up ${up.toFixed(2)} m of 2.5`);
  cameraCheck('bridge', hall, B, [0, 5]);
}

{ // ---- a stair winding down two turns over itself round a well: 5 m a turn, 4 m wide, 0.8 m of rock under each flight
  const C = 16, turn = (x, z) => { const a = Math.atan2(z - C, x - C); return (a < 0 ? a + 2 * Math.PI : a) / (2 * Math.PI); };
  const { hall, level: S } = madeUp((x, z) => {
    const r = Math.hypot(x - C, z - C);
    if (r < 6) return [[0, 30]];                                       // the well
    if (r > 10) return [];
    const h1 = 10 - 5 * turn(x, z);                                    // the upper flight there; the lower one 5 m under it
    return [[h1 - 5, h1 - 0.8], [h1, 30]];
  });
  let y = S.standAt(C + Math.cos(0.15) * 8, C + Math.sin(0.15) * 8, 10), worst = 0, grounded = 0, steps = 0, roofLow = true;
  for (let a = 0.15; a < 4 * Math.PI - 0.15; a += 0.01) {              // down both turns along the middle of the way (from a step in from its head: behind her there the way drops onto the turn below)
    const x = C + Math.cos(a) * 8, z = C + Math.sin(a) * 8, h = S.standAt(x, z, y);
    worst = Math.max(worst, Math.abs(h - y)); steps++;
    if (S.footing(x, z, y) === 'ground') grounded++;
    if (a > 2 * Math.PI + 0.2 && !(S.ceilAt(x, z, y) - h > 3.9 && S.ceilAt(x, z, y) - h < 4.5)) roofLow = false;
    y = h;
  }
  check('winding stair: walked down both turns without a jolt, to the bottom', worst < 0.06 && about(y, 0, 0.15) && grounded === steps, `${steps} steps, the biggest ${worst.toFixed(3)} m, ends at ${y.toFixed(2)} m`);
  check('winding stair: on the lower turn the upper flight is her roof (4.2 m)', roofLow);
  y = 0.05; worst = 0;
  for (let a = 4 * Math.PI - 0.05; a > 0.05; a -= 0.01) { const h = S.standAt(C + Math.cos(a) * 8, C + Math.sin(a) * 8, y); worst = Math.max(worst, Math.abs(h - y)); y = h; }
  check('winding stair: and back up both turns', worst < 0.06 && about(y, 10, 0.15), `ends at ${y.toFixed(2)} m`);
  check('winding stair: its foot runs into the rock under its own first flight: a wall', S.footing(C + 8, C - 0.1, 0.02) === 'wall' && S.footing(C + 8, C - 0.35, 0.02) === 'wall');
  { const p = { x: C + 8, y: 0.03, z: C + 0.3 }, from = { x: C + 8, y: 0.03, z: C - 0.6 }; S.confine(p, from);
    check('winding stair: a step into that rock is stopped (she is not put on the floor 5 m over her)', p.z < C - 0.05 && about(S.standAt(p.x, p.z, 0.03), 0.03, 0.1)); }
  check('winding stair: the way\'s inner edge is a drop into the well', S.footing(C + 6.0, C + 0.6, S.standAt(C + 6.8, C + 0.6, 10)) === 'cliff' && about(S.standAt(C + 4, C, 3), 0));
  cameraCheck('winding stair', hall, S, [0.3, 2.5, 5.2, 7.5, 9.8]);
}

{ // ---- a tunnel under a floor: the floor 6 m up, a pit down through it, the tunnel from the pit to a dead end; a pool on each
  const pools = [{ c: [14, 16], r: 2, level: 0.5 }, { c: [24, 24], r: 2, level: 6.4 }];
  const { hall, level: T } = madeUp((x, z, i, j) => (j >= 36 && j <= 44 && i >= 10 && i <= 50 ? (i < 16 ? [[0, 20]] : [[0, 3.5], [6, 20]]) : [[6, 20]]), { pools, pool: undefined });
  check('tunnel: over it she walks the upper floor', about(T.standAt(14, 16, 6), 6) && T.footing(14, 16, 6) === 'ground' && about(T.ceilAt(14, 16, 6), 20));
  check('tunnel: in it she walks under that floor, its rock her roof', about(T.standAt(14, 16, 0), 0) && T.footing(14, 16, 0) === 'ground' && about(T.ceilAt(14, 16, 0), 3.5));
  check('tunnel: its sides and its dead end are walls, not faces to climb', T.footing(14, 14.25, 0) === 'wall' && T.footing(14, 17.75, 0) === 'wall' && T.footing(20.2, 16, 0) === 'wall');
  check('tunnel: the pit\'s side is a face (down from the floor, up from the bottom)', T.footing(5.0, 13.9, 6) === 'cliff' && T.footing(5.0, 14.3, 0) === 'cliff' && about(T.standAt(5, 16, 5.9), 0));
  check('tunnel: the pool in it wets her there, not on the floor above', about(T.waterDepthAt(14, 16, 0), 0.5) && T.waterDepthAt(14, 16, 6) === 0);
  check('tunnel: the pool on the upper floor wets her there, not under it', about(T.waterDepthAt(24, 24, 6), 0.4) && T.waterDepthAt(14, 16, 0) === 0.5 && T.waterDepthAt(24, 24, 0) === 0.4 === false);
  const up = T.cameraReach(14, 1.7, 16, 0, 1, 0, 6), along = T.cameraReach(14, 1.7, 16, -1, 0, 0, 4.3);
  check('tunnel: her camera in it keeps under its roof, and runs free along it', up > 0.9 && up < 1.5 && along === 4.3, `up ${up.toFixed(2)} m of 1.8`);
  cameraCheck('tunnel', hall, T, [0, 6]);
}

// ---------------------------------------------------------------- 4. the kit's rooms (tools/make-cave-room.py): what their descriptions promise
// every place stands on ground at its own height; every way of stone in the description can be walked from end to end
// (a bridge, a stair winding over itself), her feet on its line; her camera at every place's height
const KIT = ['test', 'test2', 'meadow', 'gate', 'court', 'fountain', 'throne', 'walk', 'crypt', 'spire', 'inverted', 'inverted-sky'];
// what each kind of piece of the land promises (tools/make-cave-room.py, TERRAIN): (its description, the level) -> [kept, in words]
const walked = (L, path, ends = 0.6) => {
  const runs = [0]; for (let i = 1; i < path.length; i++) runs.push(runs[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][2] - path[i - 1][2]));
  let n = 0, off = 0, worst = 0;
  for (let u = ends, i = 1; u <= runs[runs.length - 1] - ends; u += 0.2) {
    while (runs[i] < u) i++;
    const t = (u - runs[i - 1]) / Math.max(runs[i] - runs[i - 1], 1e-6), x = path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t, y = path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t, z = path[i - 1][2] + (path[i][2] - path[i - 1][2]) * t;
    const h = L.standAt(x, z, y); n++; worst = Math.max(worst, Math.abs(h - y));
    if (L.footing(x, z, y) !== 'ground' || Math.abs(h - y) > 0.4) off++;
  }
  return [n > 0 && off === 0, `${n} spots along it, her feet within ${worst.toFixed(2)} m of its line`];
};
// what an arcade and a statue promise (tools/make-cave-room.py, "stone"): (its description, the level) -> [kept, in words]
const STONES = {
  // a wall with arched openings: a bay that goes through the wall and has a sill is a gate, walked through its middle
  // under its arch; a bay with no sill (a bridge's) is open under the wall: no rock of the wall in it at its spring's
  // height; a niche ("deep": only part of the way through) is not walked: its back is the wall
  arcade: (s, L) => {
    const [x0, y0, z0, x1, y1, z1] = s.box, alongX = (s.along || 'x') === 'x';
    const bays = [...(s.bays || [])];
    if (s.every) for (let k = 0; k < s.every.count; k++) bays.push({ ...s.every, at: s.every.from + s.every.step * k });
    const t0 = alongX ? z0 : x0, t1 = alongX ? z1 : x1;
    let gates = 0, open = 0, shut = 0, niches = 0, first = '';
    for (const b of bays) {
      const d0 = b.deep ? Math.max(b.deep[0], t0) : t0, d1 = b.deep ? Math.min(b.deep[1], t1) : t1;
      if (b.deep && (b.deep[0] > t0 + 0.05 || b.deep[1] < t1 - 0.05) && !(b.sill !== undefined && d1 - d0 > 6)) { niches++; continue; }      // (a niche)
      const spot = (t) => (alongX ? [b.at, t] : [t, b.at]);
      if (b.sill !== undefined) {                                       // a gate: on ground at its sill all the way through, room to stand
        let ok = true;
        for (let t = d0 + 0.6; t <= Math.min(d1 - 0.6, d0 + 6) /* (as far as 6 m in: a door may stand further on) */; t += 0.4) { const [x, z] = spot(t); if (L.footing(x, z, b.sill) !== 'ground' || Math.abs(L.standAt(x, z, b.sill) - b.sill) > 0.3 || L.ceilAt(x, z, b.sill) - b.sill < 2) { ok = false; first = first || `the gate at ${b.at}: ${L.footing(x, z, b.sill)} at ${x.toFixed(1)}, ${z.toFixed(1)}`; break; } }
        if (ok) gates++; else shut++;
      } else {                                                          // a bridge's bay: air under the wall, at its spring's height, in its middle
        const [x, z] = spot((t0 + t1) / 2), floor = L.standAt(x, z, b.spring - 1);
        if (floor < b.spring - 1.5 && L.ceilAt(x, z, floor) > b.spring) open++; else { shut++; first = first || `the bay at ${b.at}: floor ${floor.toFixed(1)}, roof ${L.ceilAt(x, z, floor).toFixed(1)}`; }
      }
    }
    // (a wall of niches only, a blind arcade or a great front whose door is shut: nothing of it is walked)
    if (!gates && !open && !shut && niches) return [true, `${niches} niche${niches === 1 ? '' : 's'}, none walked: a blind wall`];
    return [shut === 0 && gates + open > 0, `${gates} gate${gates === 1 ? '' : 's'} walked into, ${open} bay${open === 1 ? '' : 's'} open under it${first ? '; not: ' + first : ''}`];
  },
  // a round flight, a kerb, a basin (its faces laid crisp): she stands on every tread of it at its own height, round it
  // (a round under a metre across is a stand for a candle: not walked). What of a tread other stone covers is not walked
  // (since 30 Nov 2026, the moon cathedral: a pier's foot half in its wall, a capital in the rib over it, a drum's floor
  // under the drum stacked on it): a spot with no air over the tread, in the floor map's spans (M)
  round: (s, L, M) => {
    const rings = s.rings.map((q) => [q[0], q[1], q[2] || 0]);
    if (Math.max(...rings.map((q) => q[0])) < 1) return [true, 'a stand, not walked'];
    if (s.wall) {                                                         // (a wall to her, as any piece that says so: a pier's shaft and its foot)
      const R = Math.max(...rings.map((q) => q[0])), top = Math.max(...rings.map((q) => q[1]));
      let walls = 0, n = 0, covered = 0;
      for (let k = 0; k < 8; k++) {
        const a = (k + 0.5) * Math.PI / 4, x = s.at[0] + 0.6 * R * Math.cos(a), z = s.at[1] + 0.6 * R * Math.sin(a), y = Math.min(top, s.from + 1.2) - 0.1;
        if (M && !airAt(M, x, z, y + 0.4) && L.footing(x, z, y) !== 'wall') { covered++; continue; }
        n++; if (L.footing(x, z, y) === 'wall') walls++;
      }
      return [walls === n, `a wall to her at ${walls} of ${n} spots in it${covered ? `; ${covered} covered by other stone` : ''}`];
    }
    const top = (r) => Math.max(s.from, ...rings.filter((q) => q[2] <= r && r <= q[0]).map((q) => q[1]));
    const brk = [...new Set([0, ...rings.map((q) => q[0]), ...rings.map((q) => q[2])])].sort((a, b) => a - b);
    let n = 0, off = 0, worst = 0, treads = 0, covered = 0;
    for (let i = 0; i + 1 < brk.length; i++) {
      const r = (brk[i] + brk[i + 1]) / 2, t = top(r);
      if (t <= s.from + 1e-6 || brk[i + 1] - brk[i] < 0.3) continue;
      if (brk[i + 1] - brk[i] < 0.8 && (brk[i] === 0 || top(brk[i] - 1e-4) < t) && top(brk[i + 1] + 1e-4) < t) continue;      // (a kerb's or a rim's top, falling away both sides: stepped over, not walked)
      treads++;
      for (let k = 0; k < 8; k++) {
        const a = (k + 0.5) * Math.PI / 4, x = s.at[0] + r * Math.cos(a), z = s.at[1] + r * Math.sin(a);
        if (M && !airAt(M, x, z, t + 0.3)) { covered++; continue; }
        const h = L.standAt(x, z, t + 0.3);
        n++; worst = Math.max(worst, Math.abs(h - t));
        if (L.footing(x, z, t + 0.3) === 'wall' || Math.abs(h - t) > 0.15) off++;
      }
    }
    return [(n > 0 || covered > 0) && off === 0, `${treads} tread${treads === 1 ? '' : 's'}, ${n} spots round them, her feet within ${worst.toFixed(2)} m of their tops${covered ? `; ${covered} spots covered by other stone, not walked` : ''}`];
  },
  // a giant statue: a wall to her (nowhere on it to stand, no face of it to climb)
  statue: (s, L) => {
    const k = (s.high || 19) / 19, y = s.floor + 0.2;
    let walls = 0, n = 0;
    for (let a = 0; a < 12; a++) for (const r of [0.5, 1.5, 2.2]) { n++; const f = L.footing(s.at[0] + r * k * Math.cos(a * Math.PI / 6), s.at[1] + r * k * Math.sin(a * Math.PI / 6), y); if (f === 'wall') walls++; }
    return [walls === n, `a wall to her at ${walls} of ${n} spots in its robe`];
  },
  // a giant moon maiden (drawn 26 m high): a wall to her, as a statue is
  maiden: (s, L) => {
    const k = (s.high || 26) / 26, y = s.floor + 0.2;
    let walls = 0, n = 0;
    for (let a = 0; a < 12; a++) for (const r of [0.5, 1.5, 2.2]) { n++; const f = L.footing(s.at[0] + r * k * Math.cos(a * Math.PI / 6), s.at[1] + r * k * Math.sin(a * Math.PI / 6), y); if (f === 'wall') walls++; }
    return [walls === n, `a wall to her at ${walls} of ${n} spots in her gown`];
  },
  // a pinnacle: a wall to her (nowhere on it to stand, no face of it to climb), round its shaft just over its foot
  spire: (s, L) => {
    const r = (s.r || 0.9) * 0.6, y = s.from + 0.6;
    let walls = 0, n = 0;
    for (let a = 0; a < 8; a++) { n++; if (L.footing(s.at[0] + r * Math.cos(a * Math.PI / 4), s.at[1] + r * Math.sin(a * Math.PI / 4), y) === 'wall') walls++; }
    return [walls === n, `a wall to her at ${walls} of ${n} spots round its shaft`];
  },
  // a statue modelled elsewhere (the moon goddess): a wall to her at its own foot, all round, out to most of its foot
  // ("foot" in its json, tools/cave-rooms/figures/NAME.json: how far its foot reaches from its middle, 1 high)
  figure: (s, L) => {
    const J = JSON.parse(readFileSync(join(ROOT, 'tools/cave-rooms/figures', s.name + '.json'), 'utf8')), r0 = J.foot * (s.high || 24), y = s.floor + 0.2;
    let walls = 0, n = 0;
    for (let a = 0; a < 12; a++) for (const r of [0.1, 0.4, 0.7]) { n++; const f = L.footing(s.at[0] + r * r0 * Math.cos(a * Math.PI / 6), s.at[1] + r * r0 * Math.sin(a * Math.PI / 6), y); if (f === 'wall') walls++; }
    return [walls === n, `a wall to her at ${walls} of ${n} spots on its foot`];
  },
  // a giant warrior: a wall to her too (its foot, its legs, its axe's head before it: nowhere on it to stand)
  warrior: (s, L) => {
    const k = (s.high || 19) / 19, y = s.floor + 0.2;
    let walls = 0, n = 0;
    for (let a = 0; a < 12; a++) for (const r of [0.5, 1.5, 2.5]) { n++; const f = L.footing(s.at[0] + r * k * Math.cos(a * Math.PI / 6), s.at[1] + r * k * Math.sin(a * Math.PI / 6), y); if (f === 'wall') walls++; }
    return [walls === n, `a wall to her at ${walls} of ${n} spots on its foot`];
  },
};
const inOutline = (o, x, z) => { let c = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) if ((o[i][1] > z) !== (o[j][1] > z) && x < (o[j][0] - o[i][0]) * (z - o[i][1]) / (o[j][1] - o[i][1]) + o[i][0]) c = !c; return c; };
const PIECES = {
  mound: (s, L) => { const y = s.floor + s.high, h = L.standAt(s.at[0], s.at[1], y); return [L.footing(s.at[0], s.at[1], y) === 'ground' && Math.abs(h - y) < 0.35, `its top at ${h.toFixed(2)} (drawn ${y.toFixed(2)}), walked over`]; },
  hollow: (s, L) => { const y = s.floor - s.deep, h = L.standAt(s.at[0], s.at[1], y), f = L.footing(s.at[0], s.at[1], y); return [(f === 'ground' || f === 'water') && Math.abs(h - y) < 0.35, `its bed at ${h.toFixed(2)} (drawn ${y.toFixed(2)}), ${f === 'water' ? 'under water too deep to wade' : 'walked into'}`]; },
  slope: (s, L) => walked(L, s.path),
  ledge: (s, L) => {
    if (!s.outline) return [true, 'drawn as a picture: not walked here'];
    const xs = s.outline.map((p) => p[0]), zs = s.outline.map((p) => p[1]);
    let top = 0, face = 0;
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.4) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.4) {
      if (inOutline(s.outline, x, z) && L.footing(x, z, s.top) === 'ground' && Math.abs(L.standAt(x, z, s.top) - s.top) < 0.35) top++;
    }
    for (let i = 0; i < s.outline.length; i++) {
      const a = s.outline[i], b = s.outline[(i + 1) % s.outline.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let u = 0; u < len; u += 0.3) if (L.footing(a[0] + (b[0] - a[0]) * u / len, a[1] + (b[1] - a[1]) * u / len, s.floor + 0.1) === 'cliff') face++;
    }
    // (a terrace: kept exactly as drawn, "wander": 0, its edge inside a retaining wall of laid stone: no face of its own is promised)
    if (s.wander === 0) return [top >= 6, `${(top * 0.16).toFixed(0)} m2 of top to stand on at ${s.top}; a terrace as drawn, its edge behind laid stone`];
    return [top >= 6 && face >= 3, `${(top * 0.16).toFixed(0)} m2 of top to stand on at ${s.top}, a face she may climb along ${(face * 0.3).toFixed(0)} m of its edge`];
  },
  boulder: (s, L) => {
    const [rx, ry, rz] = Array.isArray(s.r) ? s.r : [s.r, s.r, s.r], h = L.standAt(s.at[0], s.at[1], s.floor + 2 * ry + 1);
    let stops = 0;                                                       // (round its flank, at the floor's height: a face or a wall, not ground)
    for (let k = 0; k < 12; k++) if (L.footing(s.at[0] + 0.85 * rx * Math.cos(k * Math.PI / 6), s.at[1] + 0.85 * rz * Math.sin(k * Math.PI / 6), s.floor) !== 'ground') stops++;
    return [h > s.floor + 0.6 * ry && stops >= 8, `it stands ${(Math.min(h, s.floor + 2 * ry) - s.floor).toFixed(1)} m over the floor, its flank stops her on ${stops} sides of 12`];
  },
  standing: (s, L) => {
    const r = Array.isArray(s.r) ? Math.max(...s.r) : (s.r ?? 0.45) * 1.3, high = s.high ?? 2.2, lean = s.lean || [0, 0];
    let g = Infinity;                                                    // (the ground beside it: the lowest found two metres off, on four sides)
    for (let k = 0; k < 4; k++) g = Math.min(g, L.standAt(s.at[0] + (r + 2) * Math.cos(k * Math.PI / 2), s.at[1] + (r + 2) * Math.sin(k * Math.PI / 2), s.floor + 12));
    const top = L.standAt(s.at[0] + lean[0] * high * 0.5, s.at[1] + lean[1] * high * 0.5, s.floor + 12);
    return [Number.isFinite(g) && top - g > 0.4 * high, `it stands ${(top - g).toFixed(1)} m over the ground beside it (drawn ${high})`];
  },
  rib: (s, L) => {
    if (s.shape === 'ledge') {                                           // (a ledge of layered rock: flat on top at its line's height, either side of the bed a stream may cut along its line)
      const i = Math.floor(0.6 * (s.path.length - 1)), p = s.path[i], q = s.path[Math.min(i + 1, s.path.length - 1)], o = s.path[Math.max(i - 1, 0)];
      const r = Array.isArray(s.r) ? s.r[i] : s.r, dx = q[0] - o[0], dz = q[2] - o[2], n = Math.hypot(dx, dz) || 1, side = 0.5 * r;
      const tops = [-1, 1].map((k) => L.standAt(p[0] - k * side * dz / n, p[2] + k * side * dx / n, p[1] + 3));
      return [tops.every((h) => Math.abs(h - p[1]) < 0.35), `its top at ${tops.map((h) => h.toFixed(2)).join(' and ')} either side of its line (drawn ${p[1]}), flat`];
    }
    const i = Math.floor(0.6 * (s.path.length - 1)), p = s.path[i], r = Array.isArray(s.r) ? s.r[i] : s.r;      // (a point of its line: rock under it, to about its top; a stream may have cut its bed there)
    const top = L.standAt(p[0], p[2], p[1] + r + 3);
    return [Math.abs(top - (p[1] + r)) < 2.6, `its back at ${top.toFixed(1)} over a point of its line (drawn ${(p[1] + r).toFixed(1)})`];
  },
  pool: (s, L) => {
    const d = L.waterDepthAt(s.at[0], s.at[1], s.level), top = L.standAt(s.at[0], s.at[1], s.level) + d;
    let deepest = 0, area = 0;                                           // (round its spot: how deep it gets, how much of it there is)
    for (let x = s.at[0] - 8; x <= s.at[0] + 8; x += 0.4) for (let z = s.at[1] - 8; z <= s.at[1] + 8; z += 0.4) {
      const e = L.waterDepthAt(x, z, s.level); if (e > 0.02 && Math.abs(L.standAt(x, z, s.level) + e - s.level) < 0.06) { area += 0.16; deepest = Math.max(deepest, e); }
    }
    return [d > 0.1 && Math.abs(top - s.level) < 0.06, `${area.toFixed(0)} m2 of water at ${top.toFixed(2)} (drawn ${s.level}), up to ${deepest.toFixed(2)} m deep: she ${deepest >= 1.05 ? 'swims in its middle' : 'wades it'}`];
  },
  stream: (s, L, D, made) => {
    const falls = (a, b) => a[1] - b[1] > Math.max(0.5, Math.hypot(b[0] - a[0], b[2] - a[2]));
    // WORN BY ITS WATER (tools/make-cave-room.py's header): its line is the one the bake made of the drawn one (the room's
    // json keeps it: "worn"); water all along THAT, counted wet where it runs round a stone standing in it; and what "worn"
    // is for: it is no ruled canal (its water at its widest half as wide again as at its narrowest, or more; its line longer
    // than the straight way between its ends)
    const worn = !!s.worn;
    if (worn && !made) return [false, 'worn, but the room\'s json keeps no line for it: bake the room again'];
    const path = worn ? made.line : s.path, widths = [];
    let n = 0, dry = 0, off = 0, most = 0, fell = 0, missed = 0, long = 0;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], run = Math.hypot(b[0] - a[0], b[2] - a[2]);
      long += run;
      if (!worn && falls(a, b)) { fell++; if (!(L.waterDepthAt(b[0], b[2], b[1]) > 0.05)) missed++; continue; }
      for (let u = 0.4; u <= run - 0.4; u += 0.3) {
        const t = u / run, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
        let d = L.waterDepthAt(x, z, y), sx = x, sz = z;
        if (worn) {
          const ax = -(b[2] - a[2]) / run, az = (b[0] - a[0]) / run;                 // (across its line)
          if (!(d > 0.03)) for (const o of [0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) { const e = L.waterDepthAt(x + ax * o, z + az * o, y); if (e > 0.03) { d = e; sx = x + ax * o; sz = z + az * o; break; } }
          let w = 0; for (const sg of [1, -1]) for (let o = sg > 0 ? 0 : 0.2; o <= 9; o += 0.2) { if (L.waterDepthAt(x + ax * o * sg, z + az * o * sg, y) > 0.02) w += 0.2; else break; }
          if (w > 0.6) widths.push(w);
        }
        n++; most = Math.max(most, d); if (!(d > 0.03)) dry++; else if (Math.abs(L.standAt(sx, sz, y) + d - y) > 0.1) off++;
      }
    }
    // ended in a pool at the pool's own level: one water with it, no sill of ground between them (from its end to the pool's
    // spot the water nowhere under 0.1 m deep; a sill only a few cm under the water is drawn as two shores, two waters)
    let joined = 0, sills = 0, least = 9;
    const p0 = s.path, nP = p0.length;
    // (an end that is a fall's, its lip pouring over a rim or its foot landing in a pool, is not a stream ended in a pool: a
    // fall's foot is held to its water above, as `missed`)
    for (const end of [p0[0], p0[nP - 1]].filter((e, k) => worn || !(k === 0 ? falls(p0[0], p0[1]) : falls(p0[nP - 2], p0[nP - 1])))) {
      for (const p of ((D && D.waterways) || []).map((w) => w.pool).filter(Boolean)) {
        const run = Math.hypot(p.at[0] - end[0], p.at[1] - end[2]);
        if (Math.abs(end[1] - p.level) > 0.15 || run > 16 || !(L.waterDepthAt(end[0], end[2], p.level) > 0)) continue;
        joined++; let shallow = 9;
        for (let u = 0; u <= run; u += 0.2) { const t = run ? u / run : 0; shallow = Math.min(shallow, L.waterDepthAt(end[0] + (p.at[0] - end[0]) * t, end[2] + (p.at[1] - end[2]) * t, p.level)); }   /* (run 0: a fall landing on the pool's very spot) */
        least = Math.min(least, shallow); if (!(shallow > 0.1)) sills++;
      }
    }
    const straight = Math.hypot(path[path.length - 1][0] - path[0][0], path[path.length - 1][2] - path[0][2]);
    const narrow = widths.length ? Math.min(...widths) : 0, broad = widths.length ? Math.max(...widths) : 0;
    const shaped = !worn || (broad >= 1.5 * narrow && narrow > 0 && long >= 1.03 * straight);
    const wornWords = worn ? `; worn: its water ${narrow.toFixed(1)} to ${broad.toFixed(1)} m wide, its line ${(long / Math.max(straight, 1e-6)).toFixed(2)} times the straight way, ${made.rapids.length} rapid${made.rapids.length === 1 ? '' : 's'}${shaped ? '' : ' (a ruled canal still: NOT as worn water lies)'}` : '';
    return [(n > 0 || fell > 0) && dry === 0 && off === 0 && missed === 0 && sills === 0 && shaped, `water all along its line (${n} spots, up to ${most.toFixed(2)} m deep, its surface on the line)${wornWords}${fell ? `, ${fell} fall${fell > 1 ? 's' : ''} landing on water` : ''}${joined && !sills ? `, one water with ${joined === 1 ? 'the pool it ends in' : `the ${joined} pools it ends in`} (${least.toFixed(2)} m deep at the shallowest between)` : ''}${dry ? `; ${dry} spots dry` : ''}${off ? `; ${off} off its line` : ''}${missed ? `; ${missed} falls landing on no water` : ''}${sills ? `; a sill of ground between it and ${sills === 1 ? 'a pool' : `${sills} pools`} it ends in (${least.toFixed(2)} m under the water at the shallowest: two shores drawn, two waters)` : ''}`];
  },
  heights: (s, L) => {
    const lo = s.low || 0, hi = s.high === undefined ? 1 : s.high; let most = -9, least = 9;
    for (let x = s.at[0]; x <= s.at[0] + s.size[0]; x += 0.4) for (let z = s.at[1]; z <= s.at[1] + s.size[1]; z += 0.4) {
      const h = L.standAt(x, z, s.floor + Math.max(hi, 0) + 0.3) - s.floor; if (h < 30) { most = Math.max(most, h); least = Math.min(least, h); }
    }
    return [(hi <= 0 || most > 0.6 * hi) && (lo >= 0 || least < 0.6 * lo), `the ground under its picture from ${least.toFixed(2)} to ${most.toFixed(2)} m over the floor (drawn ${lo} to ${hi})`];
  },
};
// whether a spot is in the air of a kit room's floor map (inside one of its column's spans, the nearest column)
const airAt = (M, x, z, y) => {
  const i = Math.round((x - M.x0) / M.cell), j = Math.round((z - M.z0) / M.cell), n = M.nx * M.nz;
  if (i < 0 || j < 0 || i >= M.nx || j >= M.nz) return false;
  for (let q = i * M.nz + j; q < n * (M.layers || 1) && M.fl[q] !== NONE; q += n) if (M.fl[q] / 100 <= y && y <= M.ce[q] / 100) return true;
  return false;
};
// what lies on top at a spot of a kit room's floor (tools/make-cave-room.py, GROUNDS): the last of the room's kinds with
// more than half there; 'stone': none (the bare floor, or laid stone)
const groundAt = (M, x, z, y) => {
  const i = Math.round((x - M.x0) / M.cell), j = Math.round((z - M.z0) / M.cell), n = M.nx * M.nz;
  if (i < 0 || j < 0 || i >= M.nx || j >= M.nz) return 'stone';
  let q = i * M.nz + j;
  if (M.fl[q] === NONE) return 'stone';
  for (let r = q + n; r < n * (M.layers || 1) && M.fl[r] !== NONE && M.fl[r] / 100 <= y + 0.6; r += n) q = r;
  if (M.paint[q * 4 + 3] > 100) return 'stone';                           // (laid stone: whatever the paint's bytes say under it, none of it is drawn there)
  let top = 'stone';
  for (const k of M.kinds) if ((k.at < 3 ? M.paint[q * 4 + k.at] : M.paint2[q * 4 + k.at - 3]) > 128) top = k.name;
  return top;
};
// the spots a thing painted by hand should lie on (tools/make-cave-room.py, "paint"): [x, y, z], well inside its edge
const paintedSpots = (s) => {
  const out = [];
  if (s.path) {
    for (let i = 1; i < s.path.length; i++) {
      const a = s.path[i - 1], b = s.path[i], run = Math.hypot(b[0] - a[0], b[2] - a[2]);
      for (let u = 0.3; u <= run - 0.3; u += 0.3) { const t = u / run; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
    }
  } else if (s.outline) {
    const o = s.outline, xs = o.map((p) => p[0]), zs = o.map((p) => p[1]);
    const toEdge = (x, z) => o.reduce((m, a, i) => {                      // (how far from the outline's nearest side)
      const b = o[(i + 1) % o.length], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
      return Math.min(m, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz));
    }, 1e9);
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.4) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.4) {
      if (inOutline(o, x, z) && toEdge(x, z) >= 0.45) out.push([x, s.floor, z]);
    }
  } else if (s.picture) {
    for (let x = s.at[0]; x <= s.at[0] + s.size[0]; x += 0.4) for (let z = s.at[1]; z <= s.at[1] + s.size[1]; z += 0.4) out.push([x, s.floor, z]);
  } else if (s.at) {
    const [rx, rz] = Array.isArray(s.r) ? s.r : [s.r, s.r];
    for (let x = s.at[0] - rx; x <= s.at[0] + rx; x += 0.4) for (let z = s.at[1] - rz; z <= s.at[1] + rz; z += 0.4) if (Math.hypot((x - s.at[0]) / rx, (z - s.at[1]) / rz) < 0.7) out.push([x, s.floor, z]);
  }
  return out;
};
const SOUNDS = ['stone', 'earth', 'grass', 'sand', 'wood', 'water'];       // (step-sounds.js' grounds)
for (const name of KIT) {
  const hall = loadRoom(name), level = createCaveLevel(hall), L = hall.layout;
  const D = JSON.parse(readFileSync(join(ROOT, 'tools/cave-rooms', name + '.json'), 'utf8'));
  const lost = L.places.filter((p) => level.footing(p.x, p.z, p.y) !== 'ground' || Math.abs(level.standAt(p.x, p.z, p.y) - p.y) > 0.3).map((p) => p.name);
  check(`${name}: every place stands on ground at its height`, lost.length === 0, `${L.places.length} places, up to ${hall.floorMap.layers} floors over one spot${lost.length ? '; not: ' + lost.join(', ') : ''}`);
  (D.stone || []).forEach((piece, n) => {
    const w = piece.way; if (!w) return;
    let path = w.path;
    if (w.helix) { const h = w.helix, [a0, ya] = h.from, [a1, yb] = h.to, m = Math.max(2, Math.floor(Math.abs(a1 - a0) / 2) + 1); path = [];
      for (let i = 0; i < m; i++) { const a = (a0 + (a1 - a0) * i / (m - 1)) * Math.PI / 180; path.push([h.at[0] + h.r * Math.cos(a), ya + (yb - ya) * i / (m - 1), h.at[1] + h.r * Math.sin(a)]); } }
    const runs = [0]; for (let i = 1; i < path.length; i++) runs.push(runs[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][2] - path[i - 1][2]));
    const len = runs[runs.length - 1];
    let steps = 0, off = 0, worst = 0, first = '';
    for (let u = 1.5, i = 1; u <= len - 1.5; u += 0.2) {                // (its ends run into the rock or the floor they meet)
      while (runs[i] < u) i++;
      const t = (u - runs[i - 1]) / Math.max(runs[i] - runs[i - 1], 1e-6);
      const x = path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t, y = path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t, z = path[i - 1][2] + (path[i][2] - path[i - 1][2]) * t;
      steps++;
      const f = level.footing(x, z, y), h = level.standAt(x, z, y);
      worst = Math.max(worst, Math.abs(h - y));
      if (f !== 'ground' || Math.abs(h - y) > 0.3) { off++; if (!first) first = `${f} at ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)} (floor ${h.toFixed(2)})`; }
    }
    check(`${name}: way ${n + 1} (${w.helix ? 'winding' : 'straight'}, ${len.toFixed(0)} m) is walked end to end`, off === 0 && steps > 0, `${steps} spots, her feet within ${worst.toFixed(2)} m of its line${first ? '; first off: ' + first : ''}`);
    // its rails (since 30 Nov 2026, the stair of the moon): a wall to her all along them, on the side they are on, over its
    // line; where they have a gap she walks off it that way (another way leaves it there)
    if (w.rails) {
      const R = w.rails, th = R.thick || 0.8, sides = R.side === 'both' ? [-1, 1] : [R.side === 'right' ? 1 : -1], gaps = R.gaps || [];
      let walls = 0, n2 = 0, open = 0, held = 0, firstR = '';
      for (let u = 1.0, i = 1; u <= len - 1.0; u += 0.8) {
        while (runs[i] < u) i++;
        const t = (u - runs[i - 1]) / Math.max(runs[i] - runs[i - 1], 1e-6), a = path[i - 1], b = path[i];
        const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
        const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, rx = -dz / l, rz = dx / l;      // (her right)
        const inGap = gaps.some(([g0, g1]) => u > g0 + 0.6 && u < g1 - 0.6), nearGap = gaps.some(([g0, g1]) => u > g0 - 1.2 && u < g1 + 1.2);
        for (const sg of sides) {
          const off = w.wide / 2 - th / 2, px = x + sg * rx * off, pz = z + sg * rz * off, f = level.footing(px, pz, y + 0.3);
          if (inGap) { open++; if (f !== 'wall') held++; continue; }
          if (nearGap) continue;
          n2++; if (f === 'wall') walls++; else if (!firstR) firstR = `${f} at ${px.toFixed(1)}, ${y.toFixed(1)}, ${pz.toFixed(1)}`;
        }
      }
      check(`${name}: way ${n + 1}'s rails (${R.side || 'both'})`, walls === n2 && n2 > 0 && held === open,
        `a wall to her at ${walls} of ${n2} spots along them${gaps.length ? `; their gaps open at ${held} of ${open} spots` : ''}${firstR ? '; not: ' + firstR : ''}`);
    }
  });
  (D.stone || []).forEach((piece, n) => {
    const [kind, d] = Object.entries(piece)[0];
    if (!STONES[kind]) return;
    const [kept, words] = STONES[kind](d, level, hall.floorMap);
    check(`${name}: stone ${n + 1}, ${kind === 'arcade' ? 'an arcade' : 'a ' + kind}`, kept, words);
  });
  (D.terrain || []).forEach((piece, n) => {
    const [kind, d] = Object.entries(piece)[0];
    if (!PIECES[kind]) { check(`${name}: land ${n + 1} (${kind})`, false, 'no line for this kind in PIECES'); return; }
    const [kept, words] = PIECES[kind](d, level);
    check(`${name}: land ${n + 1}, a ${kind}`, kept, words);
  });
  (D.waterways || []).forEach((piece, n) => {
    const [kind, d] = Object.entries(piece)[0];
    if (!PIECES[kind]) { check(`${name}: water ${n + 1} (${kind})`, false, 'no line for this kind in PIECES'); return; }
    const [kept, words] = PIECES[kind](d, level, D, (JSON.parse(readFileSync(join(ROOT, 'assets/caves', name + '.json'), 'utf8')).worn || {})[n]);
    check(`${name}: water ${n + 1}, a ${kind}`, kept, words);
  });
  // the ground: the room's kinds each have a picture and a sound; every thing painted by hand lies where it was drawn
  {
    const M = hall.floorMap, noPic = M.kinds.filter((k) => !existsSync(join(ROOT, 'assets/ground', k.picture))).map((k) => k.name);
    const noStep = M.kinds.filter((k) => !SOUNDS.includes(k.step) || !(M.steps || []).includes(k.step)).map((k) => k.name);
    check(`${name}: ground "${L.ground}", ${M.kinds.length} kinds on its floors`, M.kinds.length <= 7 && noPic.length === 0 && noStep.length === 0 && !!M.step,
      M.kinds.map((k) => `${k.name} (${k.step})`).join(', ') + (noPic.length ? '; no picture: ' + noPic.join(', ') : '') + (noStep.length ? '; no sound: ' + noStep.join(', ') : ''));
    // its laid stone's set of blocks (tools/make-cave-blocks.py): the set there, its picture and its map (cave-ground.js)
    if (L.blocks) {
      const sets = JSON.parse(readFileSync(join(ROOT, 'assets/ground/cave-blocks.json'), 'utf8')), set = sets[L.blocks];
      const files = set ? [set.picture, set.map].filter((f) => !existsSync(join(ROOT, 'assets/ground', f))) : [];
      check(`${name}: blocks "${L.blocks}"`, !!set && files.length === 0 && set.size > 0 && set.norm > 0,
        set ? `${set.size} m a repeat, its picture and its map there${files.length ? '; missing: ' + files.join(', ') : ''}` : 'no such set in cave-blocks.json');
    }
    (D.paint || []).forEach((piece, n) => {
      const [kind, d] = Object.entries(piece)[0], step = kind === 'stone' ? 'stone' : (M.kinds.find((k) => k.name === kind) || {}).step;
      // (looked for on dry natural ground it reaches: a water's bed and shore are the water's own, laid stone is stone)
      let on = 0, sound = 0, natural = 0;
      for (const [x, y, z] of paintedSpots(d)) {
        if (level.footing(x, z, y) !== 'ground' || level.waterDepthAt(x, z, y) > 0) continue;
        const h = level.standAt(x, z, y);
        if (Math.abs(h - y) >= (d.reach || 1.5)) continue;
        const top = groundAt(M, x, z, h);
        if (top === 'sand' && kind !== 'sand') continue;                 // (a shore)
        natural++;
        if (top === kind) { on++; if (level.surfaceAt(x, z, h) === step) sound++; }
      }
      const where = d.path ? 'along a line' : d.outline ? 'in an outline' : d.picture ? 'from a picture' : 'a patch';
      const kept = sound === on && (d.picture ? on >= 6 : natural >= 3 && on >= 0.6 * natural);      // (a picture: wherever it is white; 6 spots: a square metre)
      check(`${name}: paint ${n + 1}, ${kind} ${where}`, kept, `${kind} on top at ${on} of ${natural} spots ${d.picture ? 'under its picture' : 'inside it'}, her steps there: ${step || '?'}`);
    });
  }
  // the grass: every tuft on a floor, on ground that grows it, dry, not on laid stone; about as thick as it is meant to be
  {
    const M = hall.floorMap, n2 = M.nx * M.nz, grows = M.kinds.filter((k) => k.grows), want = (D.grass && D.grass.kind) || D.grass || 'green';
    const amount = (k, q) => (k.at < 3 ? M.paint[q * 4 + k.at] : M.paint2[q * 4 + k.at - 3]);
    const spanAt = (x, z, y) => {                                         // the span of the nearest column whose floor is at that height
      const i = Math.round((x - M.x0) / M.cell), j = Math.round((z - M.z0) / M.cell);
      if (i < 0 || j < 0 || i >= M.nx || j >= M.nz) return -1;
      for (let q = i * M.nz + j; q < n2 * (M.layers || 1) && M.fl[q] !== NONE; q += n2) if (Math.abs(M.fl[q] / 100 - y) < 0.35) return q;
      return -1;
    };
    // how much of the growing kinds is SEEN on a span, as the bake reckons it (tools/make-cave-room.py, lying(): each kind
    // over the ones before it by its own paint; in a seam, where all fade at once, the stone's share goes to the kinds
    // there by their paint, so what grows from one grows on into the seam). A tuft in a seam of turf and moss stands on
    // little of turf's own paint and is still on ground that grows it: the paint's byte alone would call it bare
    const seenGrowing = (q) => {
      const ease = (v) => { const u = Math.min(1, Math.max(0, (v - 0.32) / 0.3)); return u * u * (3 - 2 * u); };
      let left = 1, total = 0, own = 0, paint = 0;
      for (let i = M.kinds.length - 1; i >= 0; i--) {
        const k = M.kinds[i], a = amount(k, q) / 255, u = ease(a);
        if (k.grows) { own += u * left; paint += a; }
        left *= 1 - u; total += a;
      }
      return own + paint * left * ease(total) / Math.max(total, 1e-3);
    };
    if (want === 'none') check(`${name}: grass: none asked, none baked`, !hall.grass);
    else if (!grows.length) check(`${name}: grass: no ground here grows it, none baked`, !hall.grass);
    else {
      const R = hall.grass ? hall.grass.root : [], T = hall.grass ? hall.grass.tufts : 0;
      let off = 0, bare = 0, wet = 0, laid = 0;
      for (let t = 0; t < T; t++) {
        const x = R[t * 3], y = R[t * 3 + 1], z = R[t * 3 + 2], q = spanAt(x, z, y);
        if (q < 0) { off++; continue; }
        if (M.paint[q * 4 + 3] > 100) laid++;
        if (M.water && M.water[q] !== NONE && M.water[q] / 100 > y + 0.03) wet++;
        if (!grows.some((k) => amount(k, q) > 60) && seenGrowing(q) < 0.12) bare++;
      }
      let area = 0;                                                       // (the floor where a growing kind lies thick)
      for (let q = 0; q < n2 * (M.layers || 1); q++) if (M.fl[q] !== NONE && M.paint[q * 4 + 3] < 100 && grows.some((k) => amount(k, q) > 160)) area += M.cell * M.cell;
      const per = area ? T / area : 0, asked = (D.grass && D.grass.thick) || 1;      // (a room may ask for it thinner or thicker: "thick")
      check(`${name}: grass "${want}", ${T} tufts`, T > 0 && off === 0 && laid === 0 && wet === 0 && bare <= 0.03 * T && per > 12 * asked && per < 70 * asked,
        `every one on a floor${off ? ' (NOT ' + off + ')' : ''}, ${T - bare} on ground that grows it (${grows.map((k) => k.name).join(', ')}), ${wet} in water, ${laid} on laid stone; about ${per.toFixed(0)} a m2 of the ${area.toFixed(0)} m2 where it lies thick`);
    }
  }
  (D.mouths || []).forEach((m) => {
    const a = (m.toward || 0) * Math.PI / 180, x = m.at[0] - 1.2 * Math.cos(a), z = m.at[2] - 1.2 * Math.sin(a), h = level.standAt(x, z, m.at[1]);
    check(`${name}: mouth "${m.name}"`, level.footing(x, z, m.at[1]) === 'ground' && Math.abs(h - m.at[1]) < 0.1, `she stands level in it, at ${h.toFixed(2)} (drawn ${m.at[1]})`);
  });
  cameraCheck(name, hall, level, [...new Set(L.places.map((p) => p.y))]);
}

// ---------------------------------------------------------------- 5. the kit's rooms joined at their open mouths (cave-world.js puts them together)
// two rooms baked apart meet with nothing to mend: the mouth is the same in both descriptions; each room's rock ends on
// the mouth's plane, on the very same points as the other's, with the same light and the same marks on them; in the throat,
// 0.8 m either side of the plane, both rooms' floor maps say the same ground; and walked through, each step answered by the
// room on whose side of the plane it is, she is on ground at the mouth's height all the way
const joined = new Set();
for (const name of KIT) {
  const A = loadRoom(name);
  for (const m of (A.layout.mouths || []).filter((o) => o.open)) {
    const pair = [name, m.to].sort().join(' + ');
    if (joined.has(pair)) continue;
    joined.add(pair);
    if (!existsSync(join(ROOT, 'assets/caves', m.to + '.json'))) { check(`${pair}: the room beyond "${m.name}" is baked`, false, `no assets/caves/${m.to}.json`); continue; }
    const B = loadRoom(m.to), back = (B.layout.mouths || []).find((o) => o.open && o.to === name && Math.hypot(o.at[0] - m.at[0], o.at[1] - m.at[1], o.at[2] - m.at[2]) < 1e-4);
    check(`${pair}: the mouth is the same in both`, !!back && back.axis === m.axis && back.sign === -m.sign && (back.wide || 3.2) === (m.wide || 3.2) && (back.high || 3.2) === (m.high || 3.2) && A.layout.cell === B.layout.cell,
      back ? `at ${m.at.join(', ')}, ${m.wide || 3.2} m wide, ${m.high || 3.2} m high; cells of ${A.layout.cell} m` : `${m.to} has no open mouth back to ${name} at ${m.at.join(', ')}`);
    if (!back || !A.mesh || !B.mesh) continue;
    const c = m.at[m.axis], onPlane = (R) => { const out = []; for (let i = 0; i < R.mesh.n; i++) if (Math.abs(R.mesh.pos[i * 3 + m.axis] - c) < 1e-3) out.push(i); return out; };
    const pastIt = (R, sign) => { let n = 0; for (let i = 0; i < R.mesh.n; i++) if (sign * (R.mesh.pos[i * 3 + m.axis] - c) > 1e-3) n++; return n; };
    const a = onPlane(A), b = onPlane(B);
    let apart = 0, lit = 0, marks = 0, lone = 0;
    for (const i of a) {
      let best = Infinity, bj = -1;
      for (const j of b) { const d = Math.hypot(A.mesh.pos[i * 3] - B.mesh.pos[j * 3], A.mesh.pos[i * 3 + 1] - B.mesh.pos[j * 3 + 1], A.mesh.pos[i * 3 + 2] - B.mesh.pos[j * 3 + 2]); if (d < best) { best = d; bj = j; } }
      if (best > 1e-3) { lone++; continue; }
      apart = Math.max(apart, best);
      for (let q = 0; q < 4; q++) { lit = Math.max(lit, Math.abs(A.mesh.light[i * 4 + q] - B.mesh.light[bj * 4 + q])); marks = Math.max(marks, Math.abs(A.mesh.info[i * 4 + q] - B.mesh.info[bj * 4 + q])); }
    }
    check(`${pair}: the rock meets point for point on the plane`, a.length > 8 && a.length === b.length && lone === 0 && pastIt(A, m.sign) === 0 && pastIt(B, back.sign) === 0,
      `${a.length} points of ${name}, ${b.length} of ${m.to}, each on one of the other's (within ${apart.toExponential(1)} m); none of either past the plane`);
    check(`${pair}: the same light and marks on those points`, lone === 0 && lit === 0 && marks === 0, `light at most ${lit} apart (of 255), marks ${marks}`);
    // the floors, either side of the plane
    const LA = createCaveLevel(A), LB = createCaveLevel(B), y = m.at[1], w = (m.wide || 3.2) / 2 - 0.5;
    const spot = (s, l) => (m.axis === 0 ? [c + m.sign * s, m.at[2] + l] : [m.at[0] + l, c + m.sign * s]);
    // (the throat: 0.8 m either side of the plane the rock is the mouth's own in both bakes; further in, each room's is its own)
    let n = 0, differ = 0, worst = 0, first = '';
    for (let sd = -0.8; sd <= 0.8 + 1e-6; sd += 0.2) for (let l = -w; l <= w + 1e-6; l += 0.3) {
      const [x, z] = spot(sd, l), ha = LA.standAt(x, z, y), hb = LB.standAt(x, z, y), ca = LA.ceilAt(x, z, y), cb = LB.ceilAt(x, z, y);
      n++; worst = Math.max(worst, Math.abs(ha - hb));
      if (LA.footing(x, z, y) !== LB.footing(x, z, y) || Math.abs(ha - hb) > 0.02 || Math.abs(ca - cb) > 0.02) { differ++; first = first || ` (first at ${sd.toFixed(1)} past, ${l.toFixed(1)} across: ${LA.footing(x, z, y)} / ${LB.footing(x, z, y)}, roofs ${ca.toFixed(2)} / ${cb.toFixed(2)})`; }
    }
    check(`${pair}: both rooms say the same ground in the throat, 0.8 m either side of the plane`, differ === 0, `${n} spots, floors within ${worst.toFixed(3)} m, the same footing and roof${first}`);
    let steps = 0, off = 0;
    for (let sd = -4; sd <= 4 + 1e-6; sd += 0.2) { const [x, z] = spot(sd, 0), L = sd <= 0 ? LA : LB; steps++; if (L.footing(x, z, y) !== 'ground' || Math.abs(L.standAt(x, z, y) - y) > 0.15) off++; }
    check(`${pair}: walked through, 4 m to 4 m`, off === 0, `${steps} steps, each answered by the room on whose side it is: on ground at ${y} all the way`);
  }
}

// ---------------------------------------------------------------- 6. water dug and ground painted by hand (cave-dig.js; its rule: cave-dig-field.js)
const copyMap = (M) => ({ ...M, fl: M.fl.slice(), water: M.water ? M.water.slice() : new Int16Array(M.fl.length).fill(NONE), paint: M.paint.slice(), ...(M.paint2 ? { paint2: M.paint2.slice() } : {}), ...(M.step ? { step: M.step.slice() } : {}) });
for (const name of KIT) {
  const room = loadRoom(name), L = room.layout, D = JSON.parse(readFileSync(join(ROOT, 'tools/cave-rooms', name + '.json'), 'utf8'));
  const M = copyMap(room.floorMap), base = copyMap(M), n = M.nx * M.nz;
  if (D.dig || L.dig) {
    check(`${name}: its "dig" handed on as it is`, JSON.stringify(D.dig || []) === JSON.stringify(L.dig || []), `${(D.dig || []).length} strokes in its description, ${(L.dig || []).length} in the bake`);
    const bad = (L.dig || []).filter((o) => !okOp(o)).length, Fd = digField(base, L.dig || []), Md = copyMap(M);
    digFloor(Md, Fd, undefined, base);
    const lv = createCaveLevel({ ...room, floorMap: Md }), lost = L.places.filter((p) => lv.footing(p.x, p.z, p.y) !== 'ground' || Math.abs(lv.standAt(p.x, p.z, p.y) - p.y) > 0.3).map((p) => p.name);
    check(`${name}: dug in, every place still on ground`, !bad && lost.length === 0, `${Fd.count} columns dug, ${Fd.stones.length} stones${bad ? `; ${bad} strokes the game would not dig` : ''}${lost.length ? '; not: ' + lost.join(', ') : ''}`);
  }
  // what painting does where it is whole: underfoot the kind painted (a way: the room's paving's), and 🧽 over it the room's
  // own back, paint and all; grass grown where the growing ground was painted over ground that grew none (as thick as the
  // room's own: its json's grassSize)
  {
    const Rp = roomReader(M, L), kinds = M.kinds || [], growing = kinds.filter((k) => k.grows);
    const paving = kinds.find((k) => k.name === 'paving'), grew = (q) => growing.reduce((s, k2) => s + (k2.at <= 2 ? base.paint[q * 4 + k2.at] : base.paint2 ? base.paint2[q * 4 + k2.at - 3] : 0), 0) / 255;
    let way = 0, wayOk = 0, back = 0, backOk = 0, grown = 0, firstBad = '';
    for (const p of L.places) {
      const line = [[p.x - 1.5, p.z + 0.3], [p.x, p.z], [p.x + 1.5, p.z - 0.3]];
      const w = Rp.makeOp('paint', 2, line, p.y, null, 'paving'), e = Rp.makeOp('paint', 2, line, p.y, null, 'base');
      if (!w || !e || !paving) continue;
      const i = Math.round((p.x - M.x0) / M.cell), j = Math.round((p.z - M.z0) / M.cell), k = i * M.nz + j;
      const Mw = copyMap(base), Fw = digField(base, [w]);
      digFloor(Mw, Fw, undefined, base);
      const q = Fw.span[k] * n + k;
      if (Fw.span[k] < 0 || base.paint[q * 4 + 3] >= 128) continue;          // (laid stone, or not this place's floor: as baked)
      way++;
      const pv = paving.at <= 2 ? Mw.paint[q * 4 + paving.at] : Mw.paint2[q * 4 + paving.at - 3], under = (Mw.steps || [])[Mw.step[q]];
      const clump = clumpAt(M.x0 + i * M.cell, M.z0 + j * M.cell) > 0.02 && grew(q) > 0.05;      // (a clump of the grass that grew there: left)
      if ((pv >= 200 || clump) && (pv < 128 || under === paving.step)) wayOk++; else firstBad = firstBad || ` (a way at ${p.name}: paving ${pv}, underfoot ${under})`;
      const Me = copyMap(base), Fe = digField(base, [w, e]);
      digFloor(Me, Fe, undefined, base);
      back++;
      let same = Me.step[q] === base.step[q];
      for (let b = 0; b < 4; b++) same = same && Math.abs(Me.paint[q * 4 + b] - base.paint[q * 4 + b]) <= 1;
      if (base.paint2) for (let b = 0; b < 4; b++) same = same && Math.abs(Me.paint2[q * 4 + b] - base.paint2[q * 4 + b]) <= 1;
      if (same) backOk++; else firstBad = firstBad || ` (🧽 at ${p.name}: not as baked)`;
      if (growing.length && room.grass) {
        const gOp = Rp.makeOp('paint', 2, line, p.y, null, 'grow'), Mg = copyMap(base), Fg = digField(base, [w, gOp]);
        digFloor(Mg, Fg, undefined, base);
        grown += sprouts(Mg, Fg, base, () => [100, 100, 100], L.grassSize).count;
      }
    }
    // (a room with no kind of ground at all, its floors bare rock and laid stone: the throne hall of fire, its walks all laid
    // stone over a lake of lava: there is nothing to paint in it, and the brush offers it only 🧽)
    const bare = !kinds.length;
    check(`${name}: a way painted lies in its middle (but its clumps of grass), underfoot its own; 🧽 over it brings the room's own back`, bare || (way > 0 && wayOk === way && backOk === back),
      bare ? 'no kind of ground in the room (bare rock and laid stone): nothing to paint' :
      `${way} places' ways: ${wayOk} the room's paving to the middle; ${backOk} of ${back} as baked again under 🧽${growing.length && room.grass ? `; grass painted over them grew ${grown} tufts` : ''}${firstBad}`);
  }
  // strokes of each kind by each place (as she would draw them), dug and painted; her level read again over what changed,
  // against made anew
  const R = roomReader(M, L), ops = [], ON = ['paving', 'grow', 'moss', 'sand', 'base'];
  L.places.forEach((p, i) => {
    const a = (i * 2.4) % (2 * Math.PI), dx = Math.cos(a), dz = Math.sin(a), line = [];
    for (let s = -5; s <= 5.01; s += 0.5) line.push([p.x + 2 * dz + dx * s, p.z - 2 * dx + dz * s + Math.sin(s * 0.6)]);
    const k = ['stream', 'pool', 'fill', 'stone'][i % 4], op = R.makeOp(k, i % 3, k === 'stone' ? [line[10]] : k === 'pool' ? line.slice(6, 14) : line, p.y);
    if (op) ops.push(op);
    if (k === 'fill') { const st = R.makeOp('stream', 1, line, p.y); if (st) ops.splice(ops.length - 1, 0, st); }      // (a stream, then filled)
    const across = line.map(([x, z], e) => [x - 1.5 * dz + 0.0 * e, z + 1.5 * dx]);                                   // (painted beside and over it)
    const pt = R.makeOp('paint', (i + 1) % 3, across, p.y, null, ON[i % ON.length]);
    if (pt) ops.push(pt);
  });
  const level = createCaveLevel({ ...room, floorMap: M });
  for (const p of L.places) for (let a = 0; a < 8; a++) level.cameraReach(p.x, p.y + 1.6, p.z, Math.cos(a * Math.PI / 4) * 0.8, 0.45, Math.sin(a * Math.PI / 4) * 0.8, 9);      // (its camera's slices made, before)
  const F = digField(base, ops), { written } = digFloor(M, F, undefined, base);
  let i0 = M.nx, i1 = -1, j0 = M.nz, j1 = -1;
  for (const k of written) { const i = (k / M.nz) | 0, j = k % M.nz; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
  const readAgain = i1 >= 0 && level.dug(i0, i1, j0, j1), anew = createCaveLevel({ ...room, floorMap: M });
  let spots = 0, differ = 0, first = '';
  const ys = [...new Set(L.places.map((p) => p.y))];
  for (let i = Math.max(1, i0 - 8); i <= Math.min(M.nx - 2, i1 + 8); i += 1) for (let j = Math.max(1, j0 - 8); j <= Math.min(M.nz - 2, j1 + 8); j += 1) {
    const x = M.x0 + (i + 0.37) * M.cell, z = M.z0 + (j + 0.61) * M.cell;
    for (const y0 of ys) for (const dy of [0, 1.2]) {
      const y = y0 + dy, a = [level.standAt(x, z, y), level.footing(x, z, y), level.waterDepthAt(x, z, y), level.ceilAt(x, z, y), level.surfaceAt(x, z, y)];
      const b = [anew.standAt(x, z, y), anew.footing(x, z, y), anew.waterDepthAt(x, z, y), anew.ceilAt(x, z, y), anew.surfaceAt(x, z, y)];
      spots++;
      if (!a.every((v, e) => same(v, b[e]))) { differ++; first = first || ` (first at ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}: ${a.join(' ')} / ${b.join(' ')})`; }
    }
  }
  let rays = 0, apart = 0;
  for (const p of L.places) for (let a = 0; a < 8; a++) {
    const dx = Math.cos(a * Math.PI / 4) * 0.8, dz = Math.sin(a * Math.PI / 4) * 0.8, dy = 0.45, l = Math.hypot(dx, dy, dz);
    rays++; apart = Math.max(apart, Math.abs(level.cameraReach(p.x, p.y + 1.6, p.z, dx / l, dy / l, dz / l, 9) - anew.cameraReach(p.x, p.y + 1.6, p.z, dx / l, dy / l, dz / l, 9)));
  }
  check(`${name}: dug by hand, her level read again over the dug columns only answers as made anew`, readAgain && differ === 0 && apart < 1e-9,
    `${ops.length} strokes (${[...new Set(ops.map((o) => o.k))].join(', ')}), ${written.length} columns written, ${F.count} touched; ${spots} spots each asked five things${differ ? `, ${differ} differ${first}` : ', all the same'}; her camera along ${rays} lines, at most ${apart.toExponential(1)} m apart`);
}

// ---------------------------------------------------------------- 7. the kit's rooms whole: no hole one sees the void through
// The room's own rock (its mesh's faces with info a = 0: not a step, not carved) is one closed skin between the cave's air
// (the side its faces face) and the rock. Where the bake cut it (round a round piece; until 1 Dec 2026 round every fine
// piece too) it has edges with a face on one side only. Just past such an edge, a finger off the missing face's air
// side: if that is in the cave's air, what was laid there does not cover the cut, and through it one sees into the rock's
// inside, black (the user, of the floor at her warrior kings' feet: "เห็นเป็นหลายจุดมากพื้นมันทะลุ"). Whether a spot is
// in the air: rays from it in 14 ways, the first face each meets seen from its front (in the air) or from its back
// (inside something). An open mouth's plane is open: the next room's rock begins there.
function meshOf(name) {
  const L = JSON.parse(readFileSync(join(ROOT, 'assets/caves', name + '.json'), 'utf8'));
  const buf = readFileSync(join(ROOT, 'assets/caves', name + '.bin'));
  const bin = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), M = L.bin.mesh;
  return { L, pos: new Float32Array(bin, M.pos, M.vertices * 3), idx: new Uint32Array(bin, M.idx, M.indices), info: new Uint8Array(bin, M.info, M.vertices * 4) };
}
function faceGrid(pos, idx, cs = 1.0) {
  // the faces in cells of cs m, for rays
  const m = idx.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let v = 0; v < pos.length / 3; v++) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], pos[v * 3 + a] - 0.01); hi[a] = Math.max(hi[a], pos[v * 3 + a] + 0.01); }
  const n = [0, 1, 2].map((a) => Math.max(1, Math.ceil((hi[a] - lo[a]) / cs))), at = (a, x) => Math.min(n[a] - 1, Math.max(0, Math.floor((x - lo[a]) / cs)));
  const box = new Int32Array(m * 6), start = new Int32Array(n[0] * n[1] * n[2] + 1);
  const each = (t, f) => { for (let i = box[t * 6]; i <= box[t * 6 + 3]; i++) for (let j = box[t * 6 + 1]; j <= box[t * 6 + 4]; j++) for (let k = box[t * 6 + 2]; k <= box[t * 6 + 5]; k++) f((i * n[1] + j) * n[2] + k); };
  for (let t = 0; t < m; t++) {
    for (let a = 0; a < 3; a++) {
      const p0 = pos[idx[t * 3] * 3 + a], p1 = pos[idx[t * 3 + 1] * 3 + a], p2 = pos[idx[t * 3 + 2] * 3 + a];
      box[t * 6 + a] = at(a, Math.min(p0, p1, p2)); box[t * 6 + 3 + a] = at(a, Math.max(p0, p1, p2));
    }
    each(t, (c) => start[c + 1]++);
  }
  for (let c = 1; c < start.length; c++) start[c] += start[c - 1];
  const list = new Int32Array(start[start.length - 1]), fill = start.slice(0, -1);
  for (let t = 0; t < m; t++) each(t, (c) => { list[fill[c]++] = t; });
  const nrm = new Float32Array(m * 3);
  for (let t = 0; t < m; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    nrm[t * 3] = uy * vz - uz * vy; nrm[t * 3 + 1] = uz * vx - ux * vz; nrm[t * 3 + 2] = ux * vy - uy * vx;
  }
  return { pos, idx, lo, n, cs, start, list, nrm, mark: new Int32Array(m).fill(-1), ray: 0 };
}
function firstFace(G, o, d, tmax) {
  // the first face a ray from o along d meets within tmax: seen from its front (true), its back (false), none (null)
  const { pos, idx, lo, n, cs, start, list, nrm, mark } = G, id = ++G.ray, p = [0, 1, 2].map((a) => (o[a] - lo[a]) / cs);
  if (p.some((x, a) => x < 0 || x >= n[a])) return null;
  const ijk = p.map(Math.floor), tD = d.map((x) => (Math.abs(x) < 1e-12 ? 1e30 : cs / Math.abs(x)));
  const tM = p.map((x, a) => (Math.abs(d[a]) < 1e-12 ? 1e30 : ((d[a] > 0 ? ijk[a] + 1 - x : x - ijk[a]) * cs) / Math.abs(d[a])));
  let best = tmax, bt = -1;
  for (;;) {
    const c = (ijk[0] * n[1] + ijk[1]) * n[2] + ijk[2];
    for (let q = start[c]; q < start[c + 1]; q++) {
      const t = list[q]; if (mark[t] === id) continue; mark[t] = id;
      const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, cc = idx[t * 3 + 2] * 3;
      const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2], e2x = pos[cc] - pos[a], e2y = pos[cc + 1] - pos[a + 1], e2z = pos[cc + 2] - pos[a + 2];
      const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-12) continue;
      const sx = o[0] - pos[a], sy = o[1] - pos[a + 1], sz = o[2] - pos[a + 2], u = (sx * px + sy * py + sz * pz) / det;
      if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
      if (v < 0 || u + v > 1) continue;
      const tt = (e2x * qx + e2y * qy + e2z * qz) / det;
      if (tt > 1e-4 && tt < best) { best = tt; bt = t; }
    }
    const a = tM[0] < tM[1] ? (tM[0] < tM[2] ? 0 : 2) : (tM[1] < tM[2] ? 1 : 2);
    if ((bt >= 0 && best <= tM[a]) || tM[a] > tmax) break;
    ijk[a] += d[a] > 0 ? 1 : -1;
    if (ijk[a] < 0 || ijk[a] >= n[a]) break;
    tM[a] += tD[a];
  }
  return bt < 0 ? null : d[0] * nrm[bt * 3] + d[1] * nrm[bt * 3 + 1] + d[2] * nrm[bt * 3 + 2] < 0;
}
const WAYS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) WAYS.push([a, b, c].map((x) => x / Math.sqrt(3)));
const inTheAir = (G, q) => { let air = 0, inside = 0; for (const d of WAYS) { const f = firstFace(G, q, d, 60); if (f === true) air++; else if (f === false) inside++; } return air > inside; };
for (const name of KIT) {
  const { L, pos, idx, info } = meshOf(name), m = idx.length / 3;
  const rock = (t) => info[idx[t * 3] * 4 + 3] === 0 && info[idx[t * 3 + 1] * 4 + 3] === 0 && info[idx[t * 3 + 2] * 4 + 3] === 0;
  // its rock's edges with a face on one side only (its points one by place: a figure's own normals split its points)
  const byPlace = new Map(), weld = new Int32Array(pos.length / 3);
  for (let v = 0; v < weld.length; v++) {
    const k = `${Math.round(pos[v * 3] * 2000)},${Math.round(pos[v * 3 + 1] * 2000)},${Math.round(pos[v * 3 + 2] * 2000)}`;
    let w = byPlace.get(k); if (w === undefined) { w = byPlace.size; byPlace.set(k, w); } weld[v] = w;
  }
  const N = byPlace.size, keys = [];
  for (let t = 0; t < m; t++) if (rock(t)) for (let e = 0; e < 3; e++) { const a = weld[idx[t * 3 + e]], b = weld[idx[t * 3 + (e + 1) % 3]]; keys.push(Math.min(a, b) * N + Math.max(a, b)); }
  const sorted = Float64Array.from(keys).sort(), once = new Set();
  for (let i = 0; i < sorted.length;) { let j = i; while (j < sorted.length && sorted[j] === sorted[i]) j++; if (j - i === 1) once.add(sorted[i]); i = j; }
  const G = faceGrid(pos, idx), mouths = (L.mouths || []).filter((o) => o.open);
  let open = 0, onMouth = 0, holes = 0, metres = 0, first = '';
  for (let t = 0; t < m; t++) {
    if (!rock(t)) continue;
    for (let e = 0; e < 3; e++) {
      const va = idx[t * 3 + e], vb = idx[t * 3 + (e + 1) % 3], a = weld[va], b = weld[vb];
      if (!once.has(Math.min(a, b) * N + Math.max(a, b))) continue;
      open++;
      const A = [0, 1, 2].map((k) => pos[va * 3 + k]), B = [0, 1, 2].map((k) => pos[vb * 3 + k]), mid = A.map((x, k) => (x + B[k]) / 2);
      if (mouths.some((o) => Math.abs(mid[o.axis] - o.at[o.axis]) < 2e-3)) { onMouth++; continue; }
      const c = [0, 1, 2].map((k) => (pos[idx[t * 3] * 3 + k] + pos[idx[t * 3 + 1] * 3 + k] + pos[idx[t * 3 + 2] * 3 + k]) / 3);
      const nl = Math.hypot(G.nrm[t * 3], G.nrm[t * 3 + 1], G.nrm[t * 3 + 2]) || 1, nn = [0, 1, 2].map((k) => G.nrm[t * 3 + k] / nl);
      const ed = B.map((x, k) => x - A[k]);
      let d = [nn[1] * ed[2] - nn[2] * ed[1], nn[2] * ed[0] - nn[0] * ed[2], nn[0] * ed[1] - nn[1] * ed[0]];
      const dl = Math.hypot(...d) || 1; d = d.map((x) => x / dl);
      if (d.reduce((s, x, k) => s + x * (c[k] - mid[k]), 0) > 0) d = d.map((x) => -x);           // (away from its one face)
      const q = mid.map((x, k) => x + 0.02 * d[k] + 0.02 * nn[k]);
      if (inTheAir(G, q)) { holes++; metres += Math.hypot(...ed); first = first || ` (the first by ${mid.map((x) => x.toFixed(1)).join(', ')})`; }
    }
  }
  check(`${name}: its rock whole, no hole one sees the void through`, holes === 0,
    `${open} edges of its rock with a face on one side, ${onMouth} on its open mouths${holes ? `, ${holes} open to the air: ${metres.toFixed(1)} m of edge${first}` : ', none open to the air'}`);
}

console.log(failed ? `\n${failed} FAILED` : '\nall as it should be');
process.exit(failed ? 1 : 0);
