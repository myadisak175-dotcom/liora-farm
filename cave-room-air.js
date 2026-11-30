// cave-room-air.js
// The air about her in the caves' kit rooms (cave-room.html): what of it is heard from where she stands. ambience.js
// plays the layers, as it does the village's; this file says how loud each is now, as ambience-places.js does up there.
//
//   const air = createCaveRoomAir({ context: () => sounds.context, volume, world, camera });      // world: cave-world.js'
//   every frame: air.update(dt, player.position);
//   air.changed(name)     a room's water was dug or filled by hand (cave-dig-brush.js' onChange): found again
//   air.volume = 0.8      air.stats (for a test, or the console: what each layer is asked for, and whether it plays)
//
// WHAT SHE ASKED (30 Nov 2026, of her own ElevenLabs takes: a step on stone, a cavern's air, torches): "ช่วยเลเยอร์เสียงให้
// เข้ากับบรรยากาศด้วยนะ บางจุดมีน้ำก็มีเสียงน้ำ บางจุดไม่มีก็ไม่ต้องใส่ ... ใกล้ไฟก็ให้ได้ยินไฟ". So, in layers:
//   cave       the cave's own air, all round, in every room: a low wind in great chambers. No water in it: the drops her
//              takes had were taken out of it (tools/make-cave-sounds.py), so a dry room is dry
//   cavewater  only near water: a soft rush and drops echoing, from the nearest water of the rooms that are up (the room's
//              own floor map says where water lies: a pool, a stream, water she dug herself), louder as she comes to it,
//              to her left or right as the camera sees it, duller from far off. Lava is not water: a room of lava has none
//   fall       a fall of water: the game's own waterfall (the village's falls' layer), a tall one heard further and
//              louder than a low one; a ring of small falls round a basin is no louder than one of them and a bit. Near
//              one the cave's air is less heard. A fall of lava: nothing
//   torch      only near a fire (a lamp that says "fire": a torch, a brazier, a candle): a big one heard further and
//              louder than a candle; many near her are one layer, from where the loudest of them are, no louder than
//              the nearest and a bit
// Her steps on a kit room's stone and its trodden ways are her take too (assets/audio/cave/step-N.mp3: the page gives
// them to step-sounds.js, own.stone and own.earth, fetched with ?v=MADE): a soft low step on packed dirt since she
// asked for a thud ("อยากได้เสียงเดินเบา ทุ้มต่ำ เหมือนเสียงตุบๆๆ") and chose a new take of it (tools/make-cave-sounds.py).
//
// A PLACE IS HEARD AS A PLACE, as in the village (ambience-places.js' own rule): from where it is at its loudest out to
// where it is gone, falling off as the square of the way there; how far she is from it counts height too (a brook at a
// gorge's foot is far from its bridge). Rock between her and it is not counted: a fire through a wall is heard as near
// as it is.
//
// Nothing here was heard as it was made: only measured. To tune by ear: the numbers below.

import { createAmbience } from './ambience.js';

export const MADE = 3;                 // raised whenever tools/make-cave-sounds.py makes her steps again (phones keep the old)

const CAVE = 0.4;                                                         // the cave's air, all round (the village's wind is 0.6; this air is low,
                                                                          // where her soft step on stone is: louder, it hid her steps)
const WATER = { near: 2, far: 22, loud: 0.8 };                           // from near (m: at its loudest) out to far (gone)
const FALL = { near: 3, far: [14, 45], loud: [0.25, 0.6], tall: 20 };    // a low fall .. a tall one (so many m and more): how far it is heard, how loud beside it
                                                                          // (the village's is [0.6, 1] out to [22, 55]: under a roof a fall is nearer, and softer here)
const TORCH = { near: 1.2, far: [7, 18], loud: [0.45, 1], big: 2 };      // a candle .. a brazier (a lamp's "fire": so much and more)
const MANY = 1.3;                                                         // many of a kind near her: no louder than the loudest of them times this
const DROWNED = 0.5;                                                      // how much of the cave's air a fall at its loudest takes away
const SIDE = 0.85, SIDE_FROM = 4;                                         // how far to one side a place can be heard; within so many m of it, less and less to a side
const EAR = 1.5;                                                          // m over her feet
const BLOCK = 4;                                                          // the floor map's columns a side that are one spot of water to the ear (1.6 m)
const NONE = -32768;                                                      // (the floor map's: no water here)

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = ([a, b], k) => a + (b - a) * k;
const along = (d, near, far) => clamp((d - near) / (far - near), 0, 1);

export function createCaveRoomAir({ context, volume = 1, world, camera } = {}) {
  const air = createAmbience({ context, volume });
  const known = new WeakMap();            // a room that is up -> what is heard in it (found once; its water again when it is dug)
  let rx = 1, rz = 0;                     // the camera's right, on the ground
  const side = (dx, dz, d0, d) => d0 > 0.01 ? (dx * rx + dz * rz) / d0 * SIDE * clamp(d / SIDE_FROM, 0, 1) : 0;

  // where a room's water lies, for the ear: one spot for every BLOCK x BLOCK columns that have any (its middle, its
  // surface), and the box they lie in
  function waterOf(room) {
    const M = room.floorMap, W = M && M.water, spots = [];
    const box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    if (!W || room.layout.water === 'lava') return { spots: new Float32Array(0), box };
    const n = M.nx * M.nz, half = BLOCK * M.cell / 2;
    for (let l = 0; l < (M.layers || 1); l++) for (let i = 0; i < M.nx; i += BLOCK) for (let j = 0; j < M.nz; j += BLOCK) {
      let count = 0, sum = 0;
      for (let a = i; a < Math.min(M.nx, i + BLOCK); a++) for (let b = j; b < Math.min(M.nz, j + BLOCK); b++) {
        const w = W[l * n + a * M.nz + b];
        if (w !== NONE) { count++; sum += w; }
      }
      if (!count) continue;
      const x = M.x0 + i * M.cell + half, z = M.z0 + j * M.cell + half;
      spots.push(x, sum / count / 100, z);
      box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x); box.z0 = Math.min(box.z0, z); box.z1 = Math.max(box.z1, z);
    }
    return { spots: new Float32Array(spots), box, half };
  }
  function heardIn(room) {
    let K = known.get(room);
    if (!K) {
      const L = room.layout, wet = L.water !== 'lava';
      K = {
        water: null,
        falls: wet ? (L.falls || []).map((f) => ({ x: f.foot[0], z: f.foot[2], top: Math.max(f.lip[1], f.foot[1]), bottom: Math.min(f.lip[1], f.foot[1]), width: f.wide || 1 })) : [],
        fires: (L.lamps || []).filter((l) => l.fire).map((l) => ({ x: l.at[0], y: l.at[1], z: l.at[2], k: clamp(l.fire / TORCH.big, 0, 1) })),
      };
      known.set(room, K);
    }
    if (!K.water) K.water = waterOf(room);
    return K;
  }

  // many of a kind as one layer: each one's loudness squared is its weight; no louder than the loudest of them and a bit
  const many = { sum: 0, pan: 0, far: 0, top: 0 };
  const begin = () => { many.sum = 0; many.pan = 0; many.far = 0; many.top = 0; };
  const add = (loud, pan, t) => { const w = loud * loud; many.sum += w; many.pan += w * pan; many.far += w * t; if (loud > many.top) many.top = loud; };
  const put = (name) => {
    const loud = many.sum > 1e-8 ? Math.min(1, many.top * MANY, Math.sqrt(many.sum)) : 0;
    if (loud > 0) air.set(name, loud, { pan: many.pan / many.sum, far: many.far / many.sum }); else air.set(name, 0);
    return loud;
  };

  const told = { cave: 0, cavewater: 0, fall: 0, torch: 0, water: Infinity, fire: Infinity, rooms: 0 };
  return {
    get stats() { return { ...air.stats, told: { ...told } }; },
    get volume() { return air.volume; },
    set volume(v) { air.volume = v; },
    changed(name) { const R = world.rooms.get(name); const K = R && known.get(R.room); if (K) K.water = null; },

    update(dt, at) {
      const x = at.x, y = at.y + EAR, z = at.z;
      if (camera) { const e = camera.matrixWorld.elements, l = Math.hypot(e[0], e[2]); if (l > 1e-6) { rx = e[0] / l; rz = e[2] / l; } }
      const rooms = [];
      for (const R of world.rooms.values()) if (R.shown) rooms.push(heardIn(R.room));
      told.rooms = rooms.length;

      // ---- the falls (first: near one the cave's air is less heard)
      begin();
      for (const K of rooms) for (const f of K.falls) {
        const tall = clamp((f.top - f.bottom) / FALL.tall, 0, 1), far = mix(FALL.far, tall);
        const dx = f.x - x, dz = f.z - z, d0 = Math.hypot(dx, dz);
        if (d0 > far + f.width) continue;
        const d = Math.hypot(Math.max(0, d0 - f.width / 2), y > f.top ? y - f.top : y < f.bottom ? f.bottom - y : 0), t = along(d, FALL.near, far);
        if (t < 1) add(mix(FALL.loud, tall) * (1 - t) * (1 - t), side(dx, dz, d0, d), t);
      }
      const fall = told.fall = put('fall');

      // ---- the cave's air, all round
      air.set('cave', told.cave = CAVE * (1 - DROWNED * fall));

      // ---- water: the nearest of it
      let near = Infinity, wx = 0, wz = 0, w0 = 0;
      for (const K of rooms) {
        const S = K.water.spots, B = K.water.box, h = K.water.half;
        if (!S.length || x < B.x0 - WATER.far || x > B.x1 + WATER.far || z < B.z0 - WATER.far || z > B.z1 + WATER.far) continue;
        for (let i = 0; i < S.length; i += 3) {
          const dx = S[i] - x, dz = S[i + 2] - z;
          if (dx > WATER.far || dx < -WATER.far || dz > WATER.far || dz < -WATER.far) continue;
          const d0 = Math.hypot(dx, dz), d = Math.hypot(Math.max(0, d0 - h), y - S[i + 1]);
          if (d < near) { near = d; wx = dx; wz = dz; w0 = d0; }
        }
      }
      told.water = near;
      if (near < WATER.far) { const t = along(near, WATER.near, WATER.far); air.set('cavewater', told.cavewater = WATER.loud * (1 - t) * (1 - t), { pan: side(wx, wz, w0, near), far: t }); }
      else air.set('cavewater', told.cavewater = 0);

      // ---- the fires
      begin();
      told.fire = Infinity;
      for (const K of rooms) for (const f of K.fires) {
        const far = mix(TORCH.far, f.k), dx = f.x - x, dz = f.z - z;
        if (dx > far || dx < -far || dz > far || dz < -far) continue;
        const d0 = Math.hypot(dx, dz), d = Math.hypot(d0, f.y - y), t = along(d, TORCH.near, far);
        if (d < told.fire) told.fire = d;
        if (t < 1) add(mix(TORCH.loud, f.k) * (1 - t) * (1 - t), side(dx, dz, d0, d), t);
      }
      told.torch = put('torch');

      air.update(dt);
    },
  };
}
