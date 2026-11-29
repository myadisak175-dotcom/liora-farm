/* ==========================================================================
   cave-dig.js  —  water DUG and ground PAINTED BY HAND into a room of the caves' kit, there at once (since 30 Nov 2026)

     const dig = createCaveDig(room)          a room of the kit (cave-room.js), as built
     dig.set(ops)                             these strokes dug into it (all of them, from the room as baked: set([]) is the
                                              room as baked again). Then the page makes its level again (cave-world.js:
                                              world.relevel(name)): she walks, wades and swims in it at once
     dig.makeOp(kind, size, points, y, was, on)   a stroke as she drew it (points [[x, z], ...] where her finger or her feet
                                              went; y: the floor's height at the first; on: what a 'paint' stroke lays) made a
                                              stroke to keep: its water's levels worked out on the room as it is now (was: the
                                              room as it was before a stroke still being drawn; null: nothing of it in the room)
     dig.pick(origin, direction)              where a line of sight first meets a floor of the room ({ x, y, z } or null)
     dig.floorNear(x, z, y), waterNear(...)   the room's floor (its water) at a spot, on the floor nearest that height (NaN: none)
     dig.inPart(x, z)                         whether a spot is the room's own to dig (not at an open mouth: the room beyond
                                              knows the 2 m past it as it was baked)
     dig.paintMap(g, at, ppm)                 what is dug, painted on the room's map (game-map.js' overlay)
     dig.ops, dig.stats, dig.dispose()
     keptDig(name) / keepDig(name, ops)       the strokes kept in this phone, a room's (localStorage)

   The user, of the tool that drew a room's water on its map and sent it to be baked: "เครื่องมือใช้งานยากอะ ทำให้มันคล้ายๆ
   เครื่องมือเหมือนโลกข้างบนได้ไหม เห็นผลตอนนั้นเลย เล่นไปด้วยแก้ไปด้วยพร้อมๆ กัน" (like the world above's 🖌 ทาทาง:
   path-brush.js). Asked, she chose four brushes and "ใส่มาเลยตามเห็นสมควร", and that what everyone gets is EXACTLY what
   she sees while digging. So this file is the one rule for both: her phone digs her strokes with it as she draws them,
   and a room's description keeps the strokes she sends ("dig": tools/make-cave-room.py hands them on in the room's json
   as they are), which every phone digs with it as the room comes up. Nothing is dug twice: a stroke kept in her phone
   whose id the room's json has is the room's now (cave-room.html leaves it out). The same day, of the world above's
   🖌 ทาทาง again: "ต่อไปก็เครื่องมือสำหรับทาทางค่ะ แนวๆ โลกข้างบน" (every brush offered, "ตามเห็นสมควร", grass growing for
   real where she paints it): a stroke may paint the ground too, kept and sent in the same list, by the same rule.

   A STROKE (what is kept and sent; numbers to the centimetre):
     { id, k: 'stream', r, pts: [[x, y, z, w], ...] }   water that runs the way it was drawn: r its half width at the
                                                         surface, at each point y the floor there as it was drawn on, w its
                                                         water's level (worked out when it was drawn: below)
     { id, k: 'pool',   r, pts: [[x, y, z], ...], w }    water standing level, any shape: the ground along the stroke, r out
     { id, k: 'fill',   r, pts: [[x, y, z, f], ...] }    ground brought back (and any water there taken away): f the height
                                                         it is filled to there
     { id, k: 'stone',  r, at: [x, y, z], turn, seed }   a stone, in water or on its bank
     { id, k: 'paint',  on, r, pts: [[x, y, z], ...] }   ground painted along it: on 'paving' a way (r: as the world above's
                                                         ways' half widths), 'grow' the room's growing ground (its lawn, its
                                                         turf), or another of its kinds by name ('moss', 'sand', 'earth'): a
                                                         patch r out; 'base' the room's own ground as baked, back
   Its water's levels, when it is drawn (makeOp), on the room as it is then: a stream starts at the water it starts in, or
   DROP under the ground; at every point it is no higher than the point before less FALL a metre (it runs the way it was
   drawn, never uphill: where the ground rises it is dug deeper) and no higher than the water it comes into or DROP under
   the ground there. A pool stands at the water it touches (the lowest), or POOL_UNDER under the lowest ground on its rim.
   A fill brings the ground up to the ground round it (the middle of the dry floors within FILL_RIM of each point).

   WHAT A STROKE DOES (digField: the room's floor map as baked, and the strokes in order):
     each stroke works on the floor nearest its own height at each column (floors over one another: the nearest within
     STOREY m; a column one stroke dug on one floor is not dug on another)
     water        the ground under it (within r of its line) lowered to its level less its depth: D0 at r, SLOPE more a
                  metre further in from there, at most DEEP (she swims from 1.05 m): a shore that follows her stroke, not the
                  columns. Where water already stands higher (the room's own, a stroke's before it) it is left as it is: a
                  stroke never lowers water, it meets it as a fall. Its banks, out to OUT m past r: up BANK a metre out from
                  D0 under its level at r (its shore line a few centimetres past r), higher ground cut down to that, and
                  within LEVEE m lower ground raised to it (a bank holds it; not where it is more than LEVEE_UNDER under it:
                  an edge). Sand on its bed and BEACH m up its shore; the rock by it wet and darker (WET_DARK, as the bake
                  darkens a worn water's: tools/make-cave-room.py)
     fill         the ground up to its height (never down), its last FILL_EDGE m easing into the ground round it; the water
                  there gone (the room's own too); the ground there the room's growing kind (its lawn)
     stone        a stone, most of it out of the ground (up), its top moss where it is out of the water; she climbs on it
     paint        what lies on the floor along it, laid over what is there (the strokes' paint in the order they were made,
                  over the room's own as baked): a way's middle wholly the room's paving, its edge ragged as the bake lays a
                  hand-painted way (WAY, WAY_RAG: the underground's own wander), clumps of the grass that grew there left in
                  it (CLUMPS); a patch whole to r, eased out over PATCH_EDGE; 'base' eases the paint back to the room's own.
                  What is underfoot follows (the topmost kind lying there, as the bake says it; on laid stone as baked).
                  Nothing of the floor's height or water changes: her level is not read again for it
   Then its water as the room's own is drawn (cave-water.js' look, the room's kind, the same materials): its surface over
   every column it covers and RING columns past its shore (under the bank: the ground hides it, the shore is where they
   meet), its flow along a stream (faster where it falls: white water), foam at the foot of a rapid (RAPID m down within
   2 m). The room's own water where a stroke lies is drawn by the stroke's; under a fill it is gone.
   WHAT CHANGES IN THE ROOM: its rock's floor (the mesh's points lowered or raised where its floor is: their light darker
   where wet), its floor map (floors, water, what is underfoot, the ground's paint), the ground's pictures of its floors
   (cave-ground.js: the paint over each floor and its height), its water, the grass and flowers (moved with the ground;
   gone under water, in a stone, where the ground that grows them was painted over (the flowers), cave-grass.js,
   cave-flowers.js follow(); grass grown where the ground that grows it was laid by hand, filled or painted, over ground
   that grew none: as the bake scatters a room's own, as thick and as tall, cave-dig-field.js sprouts, cave-grass.js
   plant()). Every stroke is undone by set() with it left out: the room keeps what it was baked with, and every change is
   laid over it again from that.
   Not done here: flowers on ground painted (only the bake strews them); a stroke through an open mouth (the room beyond is
   its own); water falling over an edge.
   ========================================================================== */
import * as THREE from 'three';

import { DIG, okOp, makeField, digField, digFloor, topOf, roomReader, sprouts } from './cave-dig-field.js';
export { DIG, DIG_KINDS, PAINT_WAY, okOp, digField, digFloor } from './cave-dig-field.js';

const NONE = -32768;
// ---- kept in this phone, a room's
export const digKey = (name) => 'liora.cavedig.v1.' + name;
export function keptDig(name) {
  try { const v = JSON.parse(localStorage.getItem(digKey(name)) || 'null'); return v && Array.isArray(v.ops) ? v.ops.filter(okOp) : []; } catch { return []; }
}
export function keepDig(name, ops) {          // (throws where the browser keeps nothing)
  if (ops.length) localStorage.setItem(digKey(name), JSON.stringify({ v: 1, room: name, ops }));
  else localStorage.removeItem(digKey(name));
}

// ---- a room's strokes: the ones its bake carries (everyone's: the room's "dig") and hers kept in this phone, and the room
// dug by both (one record a room, made the first time it is asked for)
const DUG = new WeakMap();
export function caveDigOf(room) {
  let R = DUG.get(room);
  if (R) return R;
  const name = room.name, baked = (room.layout.dig || []).filter(okOp), ids = new Set(baked.map((o) => o.id));
  let dig = null;
  R = {
    name, baked, mine: keptDig(name).filter((o) => !ids.has(o.id)),
    get dig() { return dig || (dig = createCaveDig(room)); },
    get any() { return R.baked.length + R.mine.length > 0; },
    all() { return [...R.baked, ...R.mine]; },
    apply(extra = null) { return R.dig.set(extra ? [...R.all(), ...extra] : R.all()); },
    keep() { keepDig(name, R.mine); },
    drop() { if (dig) dig.drop(); },
  };
  DUG.set(room, R);
  return R;
}

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const cm = (v) => Math.round(v * 100) / 100;

// ---- a room, dug by hand
export function createCaveDig(room) {
  const M = room.floorMap, { nx, nz, x0, z0, cell } = M, n = nx * nz, K = M.layers || 1, N = K * n;
  if (!M.water) M.water = new Int16Array(N).fill(NONE);
  const base = { nx, nz, x0, z0, cell, layers: K, fl: M.fl.slice(), water: M.water.slice(),      // (the room as baked: what every set() digs into, and what 🧽 brings back)
    paint: M.paint.slice(), paint2: M.paint2 ? M.paint2.slice() : null, step: M.step ? M.step.slice() : null };
  const growing = (M.kinds || []).filter((k) => k.grows);
  const grownAt = (q) => { let s = 0; for (const k2 of growing) { const a = k2.at, arr = a <= 2 ? M.paint : M.paint2; if (arr) s += arr[a <= 2 ? q * 4 + a : q * 4 + a - 3]; } return s / 255; };
  const L = room.layout, field = makeField(n);
  // the ground's pictures of its floors (cave-ground.js: each floor a sheet, side by side)
  const U = room.rock.material.uniforms, texH = U.uFloorH.value, texP = U.uFloorP.value, texP2 = U.uFloorP2 ? U.uFloorP2.value : null;
  const Wt = K * nz, H0 = texH.image.data.slice();
  const sheetOf = (k, g) => {
    const i = (k / nz) | 0, j = k % nz;
    let best = 1e9, at = 0;
    for (let s = 0; s < K; s++) { const d = Math.abs(H0[i * Wt + s * nz + j] - g); if (d < best) { best = d; at = s; } }
    return i * Wt + at * nz + j;
  };

  // ---- every change kept with what was there, to be put back (set() lays every stroke again from the room as baked)
  const mem = new Map();
  const put = (arr, i, v) => { let m = mem.get(arr); if (!m) mem.set(arr, (m = new Map())); if (!m.has(i)) m.set(i, arr[i]); arr[i] = v; };
  const putBack = () => { for (const [arr, m] of mem) for (const [i, v] of m) arr[i] = v; mem.clear(); };

  // ---- the rock's points on its floors, by column (made the first time something is dug)
  let rockIx = null;
  const rockIndex = () => {
    if (rockIx) return rockIx;
    const g = room.rock.geometry, pos = g.attributes.position.array, nrm = g.attributes.normal.array, lit = g.attributes.aLight.array, V = g.attributes.position.count;
    const colOfV = new Int32Array(V).fill(-1);
    const count = new Int32Array(n + 1);
    for (let v = 0; v < V; v++) {
      if (nrm[v * 4 + 1] / 127 <= 0.2) continue;
      const i = Math.round((pos[v * 3] - x0) / cell), j = Math.round((pos[v * 3 + 2] - z0) / cell);
      if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
      const k = i * nz + j, y = pos[v * 3 + 1];
      let near = false;
      for (let s = 0; s < K; s++) { const f = base.fl[s * n + k]; if (f === NONE) break; if (Math.abs(f / 100 - y) < 0.9) { near = true; break; } }
      if (!near) continue;
      colOfV[v] = k; count[k + 1]++;
    }
    for (let k = 0; k < n; k++) count[k + 1] += count[k];
    const list = new Int32Array(count[n]), fillAt = count.slice(0, n);
    for (let v = 0; v < V; v++) if (colOfV[v] >= 0) list[fillAt[colOfV[v]]++] = v;
    const m = list.length, y0 = new Float32Array(m), n0 = new Int8Array(m * 4), l0 = new Uint8Array(m * 4);
    const colLight = new Float32Array(n * 3), colN = new Uint16Array(n);
    for (let a = 0; a < m; a++) {
      const v = list[a];
      y0[a] = pos[v * 3 + 1];
      for (let e = 0; e < 4; e++) { n0[a * 4 + e] = nrm[v * 4 + e]; l0[a * 4 + e] = lit[v * 4 + e]; }
    }
    for (let k = 0; k < n; k++) for (let a = count[k]; a < count[k + 1]; a++) { for (let e = 0; e < 3; e++) colLight[k * 3 + e] += l0[a * 4 + e]; colN[k]++; }
    return (rockIx = { start: count, list, y0, n0, l0, colLight, colN });
  };
  let moved = [], movedSpan = [Infinity, -1];  // (the points of the rock moved last time, and their range: put back first)

  // ---- the room's own water: its surface's triangles, to leave out where a stroke lies (or the ground was brought back)
  let own = null;
  const ownWater = () => {
    if (own || !room.water) return own;
    const g = room.water.object.geometry, idx = g.index.array, pos = g.attributes.position.array, V = g.attributes.position.count;
    const vk = new Int32Array(V);
    for (let v = 0; v < V; v++) {
      const i = Math.round((pos[v * 3] - x0) / cell), j = Math.round((pos[v * 3 + 2] - z0) / cell);
      vk[v] = i < 0 || j < 0 || i >= nx || j >= nz ? -1 : i * nz + j;
    }
    // (and its surface's own point at each column: where a stroke's water meets the room's, the stroke's surface takes the
    // room's own figures there, so the two meet with no seam)
    const colV = new Int32Array(n).fill(-1), sur = g.groups.find((gr) => gr.materialIndex === 0);
    if (sur) for (let q = sur.start; q < sur.start + sur.count; q++) { const v = idx[q], k = vk[v]; if (k >= 0 && colV[k] < 0) colV[k] = v; }
    own = { idx: idx.slice(), groups: g.groups.map((gr) => ({ ...gr })), vk, pos, colV, info: g.attributes.aInfo.array, light: g.attributes.aLight.array, attr: new THREE.BufferAttribute(new Uint32Array(idx.length), 1) };
    own.attr.setUsage(THREE.DynamicDrawUsage);
    g.setIndex(own.attr);
    return own;
  };

  // ---- what she sees of it: its water, its stones (one draw each)
  let liveWater = null, liveStones = null;
  const dropMesh = (m) => { if (!m) return null; if (m.parent) m.parent.remove(m); m.geometry.dispose(); return null; };

  let ops = [];
  const stats = { ops: 0, columns: 0, water: 0, stones: 0, ms: 0, changed: null };

  function set(list = []) {
    const t0 = performance.now();
    const was = new Map();                     // (the spans dug last time, as they are: to find what this time changes)
    for (const arr of [M.fl, M.water]) { const m = mem.get(arr); if (m) for (const q of m.keys()) if (!was.has(q)) was.set(q, [M.fl[q], M.water[q]]); }
    putBack();
    const ix = moved.length ? rockIndex() : null;
    if (ix) {                                  // (the rock's points moved last time, back where the bake put them)
      const g = room.rock.geometry, pos = g.attributes.position.array, nrm = g.attributes.normal.array, lit = g.attributes.aLight.array;
      for (const a of moved) { const v = ix.list[a]; pos[v * 3 + 1] = ix.y0[a]; for (let e = 0; e < 4; e++) { nrm[v * 4 + e] = ix.n0[a * 4 + e]; lit[v * 4 + e] = ix.l0[a * 4 + e]; } }
    }
    ops = list.filter(okOp);
    const F = digField(base, ops, field);

    // ---- its floor map: floors, water, what is underfoot, the ground's paint (the rule's own: digFloor); and the ground's
    // pictures of them
    const { wet, written } = digFloor(M, F, put, base);
    let ia = nx, ib = -1, ja = nz, jb = -1;
    for (const k of written) {
      const i = (k / nz) | 0, j = k % nz, q = F.span[k] * n + k, tx = sheetOf(k, F.G0[k]);
      ia = Math.min(ia, i); ib = Math.max(ib, i); ja = Math.min(ja, j); jb = Math.max(jb, j);
      put(texH.image.data, tx, topOf(F, k));
      for (let e = 0; e < 4; e++) put(texP.image.data, tx * 4 + e, M.paint[q * 4 + e]);
      if (texP2 && M.paint2) for (let e = 0; e < 4; e++) put(texP2.image.data, tx * 4 + e, M.paint2[q * 4 + e]);
    }
    texH.needsUpdate = true; texP.needsUpdate = true; if (texP2) texP2.needsUpdate = true;
    // the columns whose floor or water is not as it was before (her level reads them again: cave-level.js' dug)
    const box = [nx, -1, nz, -1];
    const mark = (q) => { const k = q % n, i = (k / nz) | 0, j = k % nz; if (i < box[0]) box[0] = i; if (i > box[1]) box[1] = i; if (j < box[2]) box[2] = j; if (j > box[3]) box[3] = j; };
    for (const [q, [f, w]] of was) if (M.fl[q] !== f || M.water[q] !== w) mark(q);
    for (const arr of [M.fl, M.water]) { const m = mem.get(arr); if (m) for (const [q, v0] of m) if (!was.has(q) && arr[q] !== v0) mark(q); }
    stats.changed = box[1] >= 0 ? box : null;

    // ---- its rock: the points on its floors where the ground moved, moved with it (their light darker where wet)
    const back = movedSpan;
    moved = []; movedSpan = [Infinity, -1];
    const dAt = (i, j, y) => {
      if (i < 0 || j < 0 || i >= nx || j >= nz) return 0;
      const k = i * nz + j;
      return F.span[k] < 0 || Math.abs(F.G0[k] - y) > 0.9 ? 0 : F.G[k] - F.G0[k];
    };
    if (F.count) {
      const R = rockIndex(), g = room.rock.geometry, pos = g.attributes.position.array, nrm = g.attributes.normal.array, lit = g.attributes.aLight.array;
      const cols = new Uint8Array(n);
      for (let t = 0; t < F.count; t++) {
        const k = F.touched[t];
        if (Math.abs(F.G[k] - F.G0[k]) <= 0.002 && !(F.wetW[k] === F.wetW[k])) continue;
        const i = (k / nz) | 0, j = k % nz;
        for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) for (let b = Math.max(0, j - 1); b <= Math.min(nz - 1, j + 1); b++) cols[a * nz + b] = 1;
      }
      let lo = Infinity, hi = -1;
      for (let k = 0; k < n; k++) {
        if (!cols[k]) continue;
        for (let a = R.start[k]; a < R.start[k + 1]; a++) {
          const v = R.list[a], x = pos[v * 3], z = pos[v * 3 + 2], y0 = R.y0[a];
          const fx = (x - x0) / cell, fz = (z - z0) / cell, i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
          const d00 = dAt(i, j, y0), d10 = dAt(i + 1, j, y0), d01 = dAt(i, j + 1, y0), d11 = dAt(i + 1, j + 1, y0);
          const dl = d00 * (1 - tx) * (1 - tz) + d10 * tx * (1 - tz) + d01 * (1 - tx) * tz + d11 * tx * tz;
          const gx = ((d10 - d00) * (1 - tz) + (d11 - d01) * tz) / cell, gz = ((d01 - d00) * (1 - tx) + (d11 - d10) * tx) / cell;
          const kn = Math.round(fx) * nz + Math.round(fz), wl = F.span[kn] >= 0 && Math.abs(F.G0[kn] - y0) < 2.5 ? F.wetW[kn] : NaN;
          if (Math.abs(dl) < 1e-4 && Math.abs(gx) < 1e-4 && Math.abs(gz) < 1e-4 && !(wl === wl)) continue;
          const y = y0 + dl;
          pos[v * 3 + 1] = y;
          const ox = R.n0[a * 4] / 127, oy = R.n0[a * 4 + 1] / 127, oz = R.n0[a * 4 + 2] / 127;
          const sx = ox / Math.max(oy, 0.2) - gx, sz = oz / Math.max(oy, 0.2) - gz, len = Math.hypot(sx, 1, sz);      // (its slope and the ground's change of slope)
          nrm[v * 4] = Math.round(sx / len * 127); nrm[v * 4 + 1] = Math.round(1 / len * 127); nrm[v * 4 + 2] = Math.round(sz / len * 127);
          if (wl === wl) {
            const ov = y - wl, k = ov < -3 ? 1 : 1 - DIG.WET_DARK * Math.min(1, Math.max(0, 1 - (ov - 0.03) / 0.17));
            for (let e = 0; e < 3; e++) lit[v * 4 + e] = Math.round(R.l0[a * 4 + e] * k);
          }
          moved.push(a); lo = Math.min(lo, v); hi = Math.max(hi, v);
        }
      }
      movedSpan = [lo, hi];
    }
    const lo = Math.min(back[0], movedSpan[0]), hi = Math.max(back[1], movedSpan[1]);
    if (hi >= 0) for (const [name, size] of [['position', 3], ['normal', 4], ['aLight', 4]]) {      // (what was put back and what moved: one range)
      const at = room.rock.geometry.attributes[name];
      at.clearUpdateRanges(); at.addUpdateRange(lo * size, (hi - lo + 1) * size); at.needsUpdate = true;
    }

    // ---- the room's own water: its surface left out where a stroke's lies or the ground was brought back
    const O = ownWater();
    if (O) {
      // (where ground was brought back over it, it stays: the ground stands over it there, and hides it as the ground does)
      const hide = (v) => { const k = O.vk[v]; return k >= 0 && F.span[k] >= 0 && Math.abs(O.pos[v * 3 + 1] - F.G0[k]) < 2.5 && F.wet[k] === 2; };
      const g = room.water.object.geometry, out = O.attr.array;
      let m = 0;
      g.clearGroups();
      for (const gr of O.groups) {
        const start = m;
        for (let t = gr.start; t < gr.start + gr.count; t += 3) {
          const a = O.idx[t], b = O.idx[t + 1], c = O.idx[t + 2];
          if (gr.materialIndex === 0 && F.count && (hide(a) || hide(b) || hide(c))) continue;
          out[m++] = a; out[m++] = b; out[m++] = c;
        }
        if (m > start) g.addGroup(start, m - start, gr.materialIndex);
      }
      O.attr.clearUpdateRanges(); O.attr.addUpdateRange(0, Math.max(1, m)); O.attr.needsUpdate = true;
    }

    // ---- the strokes' water: its surface (as the bake lays a water's: a point a column, the triangles between), foam at its rapids
    liveWater = dropMesh(liveWater);
    if (wet && room.water) liveWater = waterMesh(F);
    // ---- its stones
    liveStones = dropMesh(liveStones);
    if (F.stones.length) liveStones = stoneMesh(F);
    // ---- the grass and the flowers: moved with the ground; none under water, on sand (the flowers), in a stone
    const follow = (flowers) => (x, y0, z) => {
      const i = Math.round((x - x0) / cell), j = Math.round((z - z0) / cell);
      if (i < 0 || j < 0 || i >= nx || j >= nz) return y0;
      const k = i * nz + j;
      if (F.span[k] < 0 || Math.abs(F.G0[k] - y0) > 0.9) return y0;
      if (F.stone[k]) return NaN;
      const y = y0 + (F.G[k] - F.G0[k]);
      if (F.W[k] === F.W[k] && F.W[k] - y > 0.03) return NaN;
      if (grownAt(F.span[k] * n + k) < (flowers ? 0.4 : 0.1)) return NaN;          // (a way or sand painted over the grass: the grass reads that itself; the flowers go)
      return y;
    };
    const area = ib >= 0 ? [x0 + ia * cell - cell, x0 + ib * cell + cell, z0 + ja * cell - cell, z0 + jb * cell + cell] : null;
    if (room.grass && room.grass.follow) room.grass.follow(area ? follow(false) : null, area);
    if (room.grass && room.grass.plant) {                    // (grass where a growing ground was laid by hand over ground that grew none)
      const S = F.count ? sprouts(M, F, base, (k) => lightAt(k).map((v) => Math.max(0, Math.min(255, Math.round(v)))), L.grassSize) : null;
      room.grass.plant(S && S.count ? S : null); stats.sprouts = S ? S.count : 0;
    }
    if (room.flowers && room.flowers.follow) room.flowers.follow(area ? follow(true) : null, area);

    Object.assign(stats, { ops: ops.length, columns: F.count, water: wet, stones: F.stones.length, ms: Math.round(performance.now() - t0) });
    return F;
  }

  // ---- the light baked on the floor of a column (what the water over it is lit by: as the bake lights a water's, near enough)
  const lightAt = (k) => {
    const R = rockIndex();
    if (R.colN[k]) return [R.colLight[k * 3] / R.colN[k], R.colLight[k * 3 + 1] / R.colN[k], R.colLight[k * 3 + 2] / R.colN[k]];
    const i = (k / nz) | 0, j = k % nz;
    let s0 = 0, s1 = 0, s2 = 0, c = 0;
    for (let a = Math.max(0, i - 2); a <= Math.min(nx - 1, i + 2); a++) for (let b = Math.max(0, j - 2); b <= Math.min(nz - 1, j + 2); b++) {
      const kk = a * nz + b;
      if (R.colN[kk]) { s0 += R.colLight[kk * 3] / R.colN[kk]; s1 += R.colLight[kk * 3 + 1] / R.colN[kk]; s2 += R.colLight[kk * 3 + 2] / R.colN[kk]; c++; }
    }
    return c ? [s0 / c, s1 / c, s2 / c] : [40, 46, 52];
  };

  function waterMesh(F) {
    const O = ownWater();
    // the columns its surface is laid over: the strokes' water and RING past its shore, and the room's own water beside it
    const at = new Map(), cols = [];
    const add = (k) => { if (!at.has(k)) { at.set(k, cols.length); cols.push(k); } };
    for (let t = 0; t < F.count; t++) {
      const k = F.touched[t];
      if (!(F.W[k] === F.W[k])) continue;
      if (F.wet[k] !== 1) { add(k); continue; }
      const i = (k / nz) | 0, j = k % nz;          // (the room's own: only where it meets a stroke's)
      let by = false;
      for (let a = i - 1; a <= i + 1 && !by; a++) for (let b = j - 1; b <= j + 1; b++) { const kk = a * nz + b; if (a >= 0 && b >= 0 && a < nx && b < nz && F.span[kk] >= 0 && F.wet[kk] === 2) { by = true; break; } }
      if (by) add(k);
    }
    const V = cols.length, pos = new Float32Array(V * 3), info = new Float32Array(V * 4), uv = new Float32Array(V * 2), lit = new Uint8Array(V * 4);
    const depth = (k) => F.W[k] - topOf(F, k);      // (round a stone's top: a shore)
    for (let a = 0; a < V; a++) {
      const k = cols[a], i = (k / nz) | 0, j = k % nz;
      pos[a * 3] = x0 + i * cell; pos[a * 3 + 1] = F.W[k]; pos[a * 3 + 2] = z0 + j * cell;
      // the bed's slope (for the shore's foam), eased to a beach's where the water is narrow (as the bake's)
      let sx = 0, sz = 0;
      const d = (kk) => (at.has(kk) ? depth(kk) : depth(k));
      if (i > 0 && i < nx - 1) sx = (d(k + nz) - d(k - nz)) / (2 * cell);
      if (j > 0 && j < nz - 1) sz = (d(k + 1) - d(k - 1)) / (2 * cell);
      const wide = sm(0.5, 1.6, F.wet[k] === 2 ? F.e[k] + cell : 0);
      const steep = 0.12 + (Math.min(4, Math.hypot(sx, sz)) - 0.12) * wide;
      info[a * 4] = Math.max(-0.6, Math.min(4, depth(k))); info[a * 4 + 1] = F.fx[k]; info[a * 4 + 2] = F.fz[k]; info[a * 4 + 3] = Math.max(0, steep);
      uv[a * 2] = i * cell; uv[a * 2 + 1] = j * cell;
      const L = lightAt(k);
      for (let e = 0; e < 3; e++) lit[a * 4 + e] = Math.max(0, Math.min(255, Math.round(L[e]))); lit[a * 4 + 3] = 255;
      const v = O && F.wet[k] === 1 ? O.colV[k] : -1;             // (the room's own water: its own figures, as its own surface has them)
      if (v >= 0 && Math.abs(O.pos[v * 3 + 1] - F.W[k]) < 0.05) for (let e = 0; e < 4; e++) { info[a * 4 + e] = O.info[v * 4 + e]; lit[a * 4 + e] = O.light[v * 4 + e]; }
    }
    const tri = [];
    for (let a = 0; a < V; a++) {
      const k = cols[a], i = (k / nz) | 0, j = k % nz;
      if (i >= nx - 1 || j >= nz - 1) continue;
      const b = at.get(k + nz), c = at.get(k + 1), d = at.get(k + nz + 1);
      if (b === undefined || c === undefined || d === undefined) continue;
      const ks = [k, k + nz, k + 1, k + nz + 1];
      if (!ks.some((kk) => F.wet[kk] === 2) || !ks.some((kk) => depth(kk) > 0)) continue;
      tri.push(a, c, b, b, c, d);                // (wound to face up)
    }
    const surface = tri.length;
    // foam at the foot of each rapid (as the bake's churn at a fall's foot)
    const P = Array.from(pos), I = Array.from(info), UV = Array.from(uv), Li = Array.from(lit);
    for (const [x, y, z, R] of F.churns) {
      const b0 = P.length / 3, m = 14, kk = Math.round((x - x0) / cell) * nz + Math.round((z - z0) / cell), Lc = lightAt(Math.max(0, Math.min(n - 1, kk)));
      const vtx = (px, pz, u, v) => { P.push(px, y + 0.025, pz); I.push(1.0, x, z, R); UV.push(u, v); Li.push(...Lc.map((c) => Math.max(0, Math.min(255, Math.round(c)))), 255); };
      vtx(x, z, 0, 0);
      for (let q = 0; q <= m; q++) { const an = 2 * Math.PI * q / m; vtx(x + R * Math.cos(an), z + R * Math.sin(an), q / m, 1); if (q) tri.push(b0, b0 + q + 1, b0 + q); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
    g.setAttribute('aInfo', new THREE.BufferAttribute(new Float32Array(I), 4));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(UV), 2));
    g.setAttribute('aLight', new THREE.BufferAttribute(new Uint8Array(Li), 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(tri), 1));
    if (surface) g.addGroup(0, surface, 0);
    if (tri.length > surface) g.addGroup(surface, tri.length - surface, 2);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, room.water.object.material);
    mesh.name = 'cave-dug-water'; mesh.renderOrder = room.water.object.renderOrder;
    room.water.object.add(mesh);                 // (with the room's own: shown and hidden with it)
    return mesh;
  }

  function stoneMesh(F) {
    // each a lumpy round stone (its own dice), drawn with the rock's own material: its sides the rock's, its top the floor's paint
    const P = [], N = [], Li = [], In = [], T = [];
    const SEG = 14, RINGS = 9;
    for (const st of F.stones) {
      const b0 = P.length / 3, ca = Math.cos(st.a), sa = Math.sin(st.a), s1 = st.seed * 1.37, s2 = st.seed * 2.71, s3 = st.seed * 0.53;
      const kk = Math.round((st.x - x0) / cell) * nz + Math.round((st.z - z0) / cell), Lc = lightAt(Math.max(0, Math.min(n - 1, kk)));
      for (let r = 0; r <= RINGS; r++) {
        const v = r / RINGS, th = v * Math.PI;
        for (let q = 0; q <= SEG; q++) {
          const u = q / SEG, ph = u * 2 * Math.PI;
          const dx = Math.sin(th) * Math.cos(ph), dy = Math.cos(th), dz = Math.sin(th) * Math.sin(ph);
          const lump = 1 + DIG.STONE.lumpy * (0.55 * Math.sin(3 * ph + s1) * Math.sin(2 * th + s2) + 0.3 * Math.sin(5 * ph + s3 + 2 * th) + 0.15 * Math.cos(7 * ph + s2)) * Math.sin(th);
          const top = dy > 0 ? 1 - 0.18 * dy * dy : 1;                // (flatter on top, as a stone a stream has worn)
          const lx = dx * st.rx * lump, ly = dy * st.ry * lump * top, lz = dz * st.rz * lump;
          P.push(st.x + lx * ca - lz * sa, st.y + ly, st.z + lx * sa + lz * ca);
          N.push(0, 0, 0);
          const shade = 0.55 + 0.45 * Math.max(0, dy * 0.8 + 0.2);
          Li.push(...Lc.map((c) => Math.max(0, Math.min(255, Math.round(c * shade)))), 128);
          In.push(0, 255, 0, 0);
          if (r && q) { const a = b0 + r * (SEG + 1) + q, b = a - 1, c = a - (SEG + 1), d = c - 1; T.push(d, c, b, c, a, b); }      // (wound to face out)
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3));
    g.setAttribute('aLight', new THREE.BufferAttribute(new Uint8Array(Li), 4, true));
    g.setAttribute('aInfo', new THREE.BufferAttribute(new Uint8Array(In), 4, true));
    g.setIndex(T);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, room.rock.material);
    mesh.name = 'cave-dug-stones';
    room.group.add(mesh);
    return mesh;
  }

  // ---- the room as it is now (cave-dig-field.js' reader of it: its floors and water, where a line of sight meets a floor,
  // what is the room's own, a stroke made as she drew it)
  const { floorNear, waterNear, inPart, pick, makeOp } = roomReader(M, L);

  // ---- what is dug, on the room's map (its colours: tools/make-cave-room-map.py)
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const MAPCOL = { lawn: '#93cf55', turf: '#86c450', moss: '#5f9b4b', earth: '#b88d58', sand: '#e4d29a', paving: '#d2c6a8' };
  const SHALLOW = hex('#8fdaf2'), DEEPC = hex('#3b98cf'), STONEC = '#9aa39b';
  function paintMap(g, at, ppm) {
    const F = field, s = cell * ppm + 0.6, kinds = M.kinds || [];
    const top = (q) => { let best = null; for (const k2 of kinds) { const a = k2.at, arr = a <= 2 ? M.paint : M.paint2; if (arr && arr[a <= 2 ? q * 4 + a : q * 4 + a - 3] >= 128) best = k2; } return best; };
    for (let t = 0; t < F.count; t++) {
      const k = F.touched[t], i = (k / nz) | 0, j = k % nz, [px, py] = at(x0 + i * cell, z0 + j * cell), laid = F.paint.get(k);
      let col = null;
      if (F.stone[k]) col = STONEC;
      else if (F.wet[k] === 2 && F.W[k] > F.G[k]) { const q = sm(0.05, 1.1, F.W[k] - F.G[k]); col = `rgb(${SHALLOW.map((c, e) => Math.round(c + (DEEPC[e] - c) * q)).join(',')})`; }
      else if (laid || F.filled[k] > 0.5) { const kk = top(F.span[k] * n + k); col = kk ? MAPCOL[kk.name] || null : '#8d9590'; }      // (what lies there now; none: the bare rock)
      if (!col) continue;
      g.fillStyle = col; g.fillRect(px - s / 2, py - s / 2, s, s);
    }
  }

  return {
    room, get ops() { return ops.slice(); }, get field() { return field; }, stats,
    set, makeOp, pick, floorNear, waterNear, inPart, paintMap,
    // the room's floors and water as they are, kept (a stroke being drawn as she walks is worked out on the room without it)
    snapshot() { return { fl: M.fl.slice(), water: M.water.slice() }; },
    dispose() { set([]); liveWater = dropMesh(liveWater); liveStones = dropMesh(liveStones); },
    drop() { liveWater = dropMesh(liveWater); liveStones = dropMesh(liveStones); },      // (the room let go: nothing put back)
    get canWater() { return !!room.water; },
  };
}
