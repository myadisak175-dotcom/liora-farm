// town-city-level.js
// A whole town as a level for the game's player (player-moves.js) and her camera: open land (a height at every spot: the
// metropolis's heightmap) with the town kits' pieces standing on it (their solids: town-wall-kit.js, kit.solid). The
// user, 10 Dec 2026: "รวมงานที่ทำเข้าด้วยกันก่อนค่ะ จะได้เห็นภาพรวม" (every set of the town on one land, town-city.html).
//
// A trial's page bakes one floor map for all of it (cave-level.js, THE FLOOR MAP: columns 0.4 m apart, spans of air), a
// hundred metres or two across. The town is 760 m square: baked whole, as fine, it is five million spans and more than a
// phone has room for. So it is baked A TILE AT A TIME, where she is: each tile a floor map of its own (its square and a
// margin round it, so nothing read near its edge is missing), read by cave-level.js as any room is; what is asked of the
// level is asked of the tile it falls in. Tiles are made the first time something is asked in them (a few thousandths of
// a second) and the least lately used are let go.
//
//   const level = createCityLevel({ ground, kindAt, waterLevel, solids, colliders, play, spawn, places, farDrop })
//     ground(x, z)        the land's height (m); kindAt(x, z, y): what is underfoot on it ('stone' | 'earth' | 'grass' | 'sand')
//     waterLevel          the river's surface (land under it is under water: she wades and swims); null: none
//     solids              the kits' (kit.solids of each: { box: [x0, x1, z0, z1], at(x, z, out) } pushing [bottom, top, kind])
//     colliders           posts and cannons ([x, z, r, low, high]); only those near her are handed to the player
//     play                [x0, x1, z0, z1]: where she may be
//   level.focus(x, z)     once a frame, where she is: the colliders round her; the tiles round her made ahead, one a call
//   level.tiles()         how many tiles are held (a test's)
// Everything else as cave-level.js says (heightAt, standAt, footing, waterDepthAt, ceilAt, surfaceAt, slope, confine,
// cameraReach, colliders, spawn, places, radius, farDrop).

import { createCaveLevel } from './cave-level.js';

const NONE = -32768, DEEP = -40;
const STEPS = ['stone', 'earth', 'grass', 'sand', 'wood'];
const KINDS = { stone: 0, paving: 0, roof: 0, house: 0, earth: 1, grass: 2, sand: 3, wood: 4 };

export function createCityLevel({ ground, kindAt = () => 'grass', waterLevel = null, solids = [], colliders = [], play, spawn, places = [],
  tile = 32, margin = 10, cell = 0.4, sky = 320, keep = 20, farDrop = 30 }) {
  const X0 = play[0], Z0 = play[2];
  // ---- the solids and the colliders by squares of B m, so a column asks only those over it
  const B = 16, bz = Math.ceil((play[3] - Z0) / B) + 2, bins = new Map(), cbins = new Map();
  const key = (x, z) => (Math.floor((x - X0) / B) + 1) * bz + Math.floor((z - Z0) / B) + 1;
  for (const q of solids) {
    for (let x = Math.floor((q.box[0] - X0) / B); x <= Math.floor((q.box[1] - X0) / B); x++) for (let z = Math.floor((q.box[2] - Z0) / B); z <= Math.floor((q.box[3] - Z0) / B); z++) {
      const k = (x + 1) * bz + z + 1; let l = bins.get(k); if (!l) bins.set(k, l = []); l.push(q);
    }
  }
  for (const c of colliders) { const k = key(c[0], c[1]); let l = cbins.get(k); if (!l) cbins.set(k, l = []); l.push(c); }

  // ---- a tile's floor map: the land, the solids over it, the air between them as spans (as the trials' pages bake theirs)
  const span = tile + 2 * margin, nx = Math.round(span / cell), nz = nx, n = nx * nz;
  const out = [];
  function bake(ti, tj) {
    const xa = X0 + ti * tile - margin, za = Z0 + tj * tile - margin, x0 = xa + cell / 2, z0 = za + cell / 2;
    const cols = new Array(n);
    let K = 1, wet = false;
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * cell;
      for (let j = 0; j < nz; j++) {
        const z = z0 + j * cell, g = ground(x, z);
        const list = bins.get(key(x, z));
        if (!list) { cols[i * nz + j] = g; if (waterLevel !== null && g < waterLevel - 0.02) wet = true; continue; }      // (open land: its height alone)
        out.length = 0;
        out.push([DEEP, g, null]);
        for (const q of list) if (x >= q.box[0] && x <= q.box[1] && z >= q.box[2] && z <= q.box[3]) q.at(x, z, out);
        if (out.length === 1) { cols[i * nz + j] = g; if (waterLevel !== null && g < waterLevel - 0.02) wet = true; continue; }
        out.sort((a, b) => a[0] - b[0]);
        const merged = [];
        for (const q of out) {
          const last = merged[merged.length - 1];
          if (last && q[0] <= last[1] + 1.0) { if (q[1] > last[1]) { last[1] = q[1]; last[2] = q[2]; } }
          else merged.push(q.slice());
        }
        const spans = merged.map((m, a) => [m[1], a + 1 < merged.length ? merged[a + 1][0] : sky, m[2]]);
        cols[i * nz + j] = spans;
        if (spans.length > K) K = spans.length;
        if (waterLevel !== null && spans[0][0] < waterLevel - 0.02) wet = true;
      }
    }
    const fl = new Int16Array(K * n).fill(NONE), ce = new Int16Array(K * n).fill(NONE), paint = new Uint8Array(K * n * 4), step = new Uint8Array(K * n);
    const water = wet ? new Int16Array(K * n).fill(NONE) : null, wl = wet ? Math.round(waterLevel * 100) : 0, top = Math.round(Math.min(sky, 320) * 100);
    for (let k = 0; k < n; k++) {
      const c = cols[k];
      if (typeof c === 'number') {
        fl[k] = Math.round(c * 100); ce[k] = top;
        const i = (k / nz) | 0, j = k - i * nz;
        step[k] = KINDS[kindAt(x0 + i * cell, z0 + j * cell, c)] || 0;
        if (wet && c < waterLevel - 0.02) water[k] = wl;
        continue;
      }
      for (let s = 0; s < c.length; s++) {
        const [f, t, what] = c[s], q = s * n + k;
        fl[q] = Math.round(f * 100); ce[q] = Math.round(Math.min(t, 320) * 100);
        if (what === null) { const i = (k / nz) | 0, j = k - i * nz; step[q] = KINDS[kindAt(x0 + i * cell, z0 + j * cell, f)] || 0; }
        else step[q] = KINDS[what] === undefined ? 0 : KINDS[what];
        if (wet && s === 0 && f < waterLevel - 0.02 && t > waterLevel + 0.1 && what !== 'wood') water[q] = wl;
      }
    }
    const map = { nx, nz, x0, z0, cell, layers: K, fl, ce, paint, step, steps: STEPS };
    if (water) map.water = water;
    return map;
  }

  // ---- the tiles held
  const held = new Map();
  let clock = 0, here = typeof spawn.y === 'number' ? spawn.y : ground(spawn.x, spawn.z);
  const make = (ti, tj) => {
    const lv = createCaveLevel({ floorMap: bake(ti, tj), colliders: [], trunks: [], crowns: [], layout: { spawn: { x: 0, z: 0, yaw: 0, y: here } } });
    const t = { lv, here: NaN, used: ++clock, ti, tj };
    held.set(ti * 4096 + tj, t);
    if (held.size > keep) { let old = null; for (const q of held.values()) if (!old || q.used < old.used) old = q; held.delete(old.ti * 4096 + old.tj); }
    return t;
  };
  let last = null;
  const T = (x, z) => {
    const ti = Math.floor((x - X0) / tile), tj = Math.floor((z - Z0) / tile);
    if (last && last.ti === ti && last.tj === tj) return last;
    const t = held.get(ti * 4096 + tj) || make(ti, tj);
    t.used = ++clock;
    return (last = t);
  };
  // (a tile answers at the height last asked of it: each is told hers before it is asked without one)
  const at = (y) => (y === undefined || y !== y ? here : (here = y));
  const told = (t, x, z, y) => { if (t.here !== y) { t.lv.surfaceAt(x, z, y); t.here = y; } return t.lv; };
  const inPlay = (x, z) => x > play[0] + 1 && x < play[1] - 1 && z > play[2] + 1 && z < play[3] - 1;

  const near = [];                                             // the colliders round her (the same array always: the player holds it)
  let fi = NaN, fj = NaN;
  const level = {
    heightAt: (x, z) => told(T(x, z), x, z, here).heightAt(x, z),
    standAt: (x, z, y) => { y = at(y); return told(T(x, z), x, z, y).standAt(x, z, y); },
    footing: (x, z, y) => { y = at(y); return inPlay(x, z) ? told(T(x, z), x, z, y).footing(x, z, y) : 'out'; },
    waterDepthAt: (x, z, y) => { y = at(y); return told(T(x, z), x, z, y).waterDepthAt(x, z, y); },
    ceilAt: (x, z, y) => { y = at(y); return told(T(x, z), x, z, y).ceilAt(x, z, y); },
    surfaceAt: (x, z, y) => { y = at(y); const t = T(x, z); t.here = y; return t.lv.surfaceAt(x, z, y); },
    slope: (x, z, y) => { y = at(y); return told(T(x, z), x, z, y).slope(x, z, y); },
    confine(p, from = null) {
      const y = at(from && typeof from.y === 'number' ? from.y : typeof p.y === 'number' ? p.y : undefined), q = from || p, t = T(q.x, q.z);
      t.here = y;
      t.lv.confine(p, from);
      if (!inPlay(p.x, p.z)) { p.x = Math.min(play[1] - 1.2, Math.max(play[0] + 1.2, p.x)); p.z = Math.min(play[3] - 1.2, Math.max(play[2] + 1.2, p.z)); }
    },
    cameraReach: (ox, oy, oz, dx, dy, dz, far) => {
      let reach = T(ox, oz).lv.cameraReach(ox, oy, oz, dx, dy, dz, far);
      const c0 = T(ox, oz).lv.ceilAt(ox, oz, oy);
      if (c0 < 200) {
        for (let t = 0.45; t < reach; t += 0.2) {
          const px = ox + dx * t, py = oy + dy * t, pz = oz + dz * t;
          const lv = T(px, pz).lv;
          if (py <= lv.standAt(px, pz, oy) + 0.12 || py >= lv.ceilAt(px, pz, oy) - 0.18) {
            reach = Math.max(0.6, t - 0.45);
            break;
          }
        }
      }
      return reach;
    },
    focus(x, z) {
      const ci = Math.floor((x - X0) / B), cj = Math.floor((z - Z0) / B);
      if (ci !== fi || cj !== fj) {                              // the colliders of the squares round her
        fi = ci; fj = cj; near.length = 0;
        for (let a = ci - 2; a <= ci + 2; a++) for (let b = cj - 2; b <= cj + 2; b++) { const l = cbins.get((a + 1) * bz + b + 1); if (l) for (const c of l) near.push(c); }
      }
      // the tile ahead of her, if she is within 8 m of its edge and it is not made yet: one a call
      const ti = Math.floor((x - X0) / tile), tj = Math.floor((z - Z0) / tile), u = x - X0 - ti * tile, v = z - Z0 - tj * tile;
      const di = u < 8 ? -1 : u > tile - 8 ? 1 : 0, dj = v < 8 ? -1 : v > tile - 8 ? 1 : 0;
      for (const [a, b] of [[di, 0], [0, dj], [di, dj]]) if ((a || b) && !held.has((ti + a) * 4096 + tj + b)) { const keepLast = last; make(ti + a, tj + b); last = keepLast; return; }
    },
    tiles: () => held.size,
    colliders: near, cameraTrunks: [], trunks: [], crowns: [],
    spawn: { ...spawn }, places, radius: 1e4, farDrop, layers: 4,
  };
  return level;
}
