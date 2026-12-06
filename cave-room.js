/* ==========================================================================
   cave-room.js  —  ANY room of the caves' kit, built from what tools/make-cave-room.py baked (since 28 Nov 2026)

     const room = await createCaveRoom({ name: 'test' })        // assets/caves/test.bin + .json
     scene.add(room.group); ...; room.light.apply(scene)        // the cave's light on her and on plants (cave-light.js)
     const level = createCaveLevel(room)                        // her level in it (cave-level.js): floors over one another too
     every frame: room.update(dt, camera, walker)               // walker: her position (the grass at her feet parts)
     room.floorMap, room.layout (spawn, places, lamps, mouths, falls), room.colliders, room.crowns, room.trunks, room.look
     room.water (null in a dry room), room.ripple (the level hands her steps in the water to it)
     room.grass (null where none grows), room.flowers (null where the bake scattered none), room.mist (null where no fall is high),
     room.haze (null where the room has no mist in its clefts), room.fire (null where no lamp is a fire),
     room.shafts (null where the room has no shafts of light), room.sky (null where no shaft is open to the sky),
     room.embers (null where its water throws up none: lava's do), room.glyphs (null where no magic circle glows on its floors),
     room.runes (null where no band of runes glows up its stone), room.atoms (null where no orb of power hangs in its air)

   As the hill village is laid out by one file from one description, so is every room of the caves from here on (the
   user: "ตอนนี้ต้องวางระบบไว้ก่อน เหมือนที่เราวางระบบ heightmap hill village"): a room is its description
   (tools/cave-rooms/NAME.json), baked by the one tool, and built here by the kit's parts, each with one job:
     cave-ground.js   its rock, its laid stone, what lies on its floors: whatever kinds of ground the bake lists
                      (floors over one another too)
     cave-water.js    its water: pools, streams, falls
     cave-grass.js    its grass: the tufts the bake scattered, reading the ground they stand on (as the meadow's does)
     cave-flowers.js  its flowers: drifts of them over the growing ground (a room with "flowers")
     cave-mist.js     the mist a high fall throws up (or the smoke: its water's kind says)
     cave-embers.js   embers rising off its water, if its kind throws them up (lava)
     cave-haze.js     the mist in the rock's clefts (a room with "haze"): the rock drawn seen through it
     cave-fire.js     the fires that burn in it (a lamp that says "fire"): flames, their halos, sparks
     cave-shafts.js   the shafts of light in its air (a room with "shafts"): its sky's light seen slanting down
     cave-sky.js      the sky seen up a shaft that is open to it (a room with "openings": a hall's roof with a hole in it)
     cave-glyph.js    magic circles glowing on its floors and the beams that feed them (a room with "glyphs")
     cave-runes.js    bands of runes glowing up its faces of stone (a room with "runes")
     cave-atom.js     orbs of magic power hanging in its air, their circles turning round them crossed (a room with "atoms")
     cave-light.js    its light on her and on plants (a picture of the air)
     cave-level.js    where she may stand, climb, wade, swim; her camera
     (to come, the kit's next pieces: its air and things — mist by storey, lamps that wake, ferns, crystals,
     mushrooms, fangs, ruins' pieces; its map with a picture a storey)
   This file itself: reads the bake, makes the rock's mesh, and shows where each lamp hangs (a soft light in the air,
   1.5 m across or as big as the lamp's "orb" says: a moon held up in a crescent; the lamps' light on the rock is baked). The three rooms made before the kit (fang-hall.js, cave-hall.js, boss-hall.js)
   are as they were, each with its own code: to be made anew on the kit.
   ========================================================================== */
import * as THREE from 'three';
import { createCaveLight } from './cave-light.js';
import { createCaveGround, GROUND_LOOK } from './cave-ground.js';
import { createCaveWater } from './cave-water.js';
import { createCaveGrass } from './cave-grass.js';
import { createCaveFlowers } from './cave-flowers.js';
import { createCaveMist } from './cave-mist.js';
import { createCaveEmbers } from './cave-embers.js';
import { createCaveHaze } from './cave-haze.js';
import { createCaveFire } from './cave-fire.js';
import { createCaveShafts } from './cave-shafts.js';
import { createCaveSky } from './cave-sky.js';
import { createCaveGlyphs } from './cave-glyph.js';
import { createCaveRunes } from './cave-runes.js';
import { createCaveAtoms } from './cave-atom.js';

export const ROOM_LOOK = { ...GROUND_LOOK };

// a room's two files, fetched (ahead, if the page likes: hand them back as `files`)
export function fetchCaveRoom({ name, base = './assets/caves/' }) {
  return [fetch(base + name + '.json').then((r) => r.json()), fetch(base + name + '.bin').then((r) => r.arrayBuffer())];
}

export async function createCaveRoom({ name = 'test', base = './assets/caves/', ground = './assets/ground/', files = null, look = null, onStep = async () => {} } = {}) {
  await onStep('โหลดห้อง');
  const [L, bin] = await Promise.all(files || fetchCaveRoom({ name, base }));
  look = { ...ROOM_LOOK, ...(L.look || {}), ...(look || {}) };
  const B = L.bin, M = B.mesh, F = B.floor, V = B.volume, spans = (F.layers || 1) * F.nx * F.nz;
  const group = new THREE.Group();
  group.name = 'cave-room-' + L.name;

  // ---- what cave-level.js and cave-ground.js read: the floor map (spans; what lies on them; what is underfoot; the
  // water over them), and the light in the air
  const floorMap = {
    nx: F.nx, nz: F.nz, x0: F.x0, z0: F.z0, cell: F.cell, layers: F.layers || 1, bare: 'stone',     // (her steps where no paint lies)
    fl: new Int16Array(bin, F.floor, spans), ce: new Int16Array(bin, F.ceil, spans), paint: new Uint8Array(bin, F.paint, spans * 4),
    kinds: F.kinds || [], ...(F.paint2 !== undefined ? { paint2: new Uint8Array(bin, F.paint2, spans * 4) } : {}),
    ...(F.step !== undefined ? { step: new Uint8Array(bin, F.step, spans), steps: F.steps } : {}),
    ...(F.water !== undefined ? { water: new Int16Array(bin, F.water, spans) } : {}),
  };
  const light = createCaveLight({ volume: { data: new Uint8Array(bin, V.data, V.nx * V.ny * V.nz * 4), nx: V.nx, ny: V.ny, nz: V.nz, x0: V.x0, y0: V.y0, z0: V.z0, cell: V.cell }, scale: B.lightScale });

  // ---- the rock: one mesh, the kit's ground on it
  await onStep('ปูพื้นและหิน');
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, M.pos, M.vertices * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, M.nrm, M.vertices * 4), 4, true));
  g.setAttribute('aLight', new THREE.BufferAttribute(new Uint8Array(bin, M.light, M.vertices * 4), 4, true));
  g.setAttribute('aInfo', new THREE.BufferAttribute(new Uint8Array(bin, M.info, M.vertices * 4), 4, true));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, M.idx, M.indices), 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  const haze = createCaveHaze({ haze: L.haze });          // (the mist in its clefts: the rock is drawn seen through it)
  const floorPaint = await createCaveGround({ ground, floor: floorMap, scale: B.lightScale, sprite: light.uniforms, look, haze, overgrown: L.overgrown || null, mouths: L.mouths || null, blocks: L.blocks || null });
  const rockPieces = [];
  let rock;
  {
    const pos = g.attributes.position.array, idx = g.index.array, CELL = 28;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let k = 0; k < pos.length; k += 3) {
      const x = pos[k], z = pos[k + 2];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const nxP = Math.max(1, Math.ceil((maxX - minX) / CELL));
    const nzP = Math.max(1, Math.ceil((maxZ - minZ) / CELL));
    if (nxP * nzP > 1) {
      rock = new THREE.Group();
      rock.name = 'cave-rock';
      rock.geometry = g;
      rock.material = floorPaint.material;
      rock.matrixAutoUpdate = false;
      const nBuckets = nxP * nzP;
      const buckets = Array.from({ length: nBuckets }, () => []);
      const boxes = Array.from({ length: nBuckets }, () => new THREE.Box3());
      const v3 = new THREE.Vector3();
      for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t], b = idx[t + 1], c = idx[t + 2];
        const a3 = a * 3, b3 = b * 3, c3 = c * 3;
        const cx = (pos[a3] + pos[b3] + pos[c3]) / 3;
        const cz = (pos[a3 + 2] + pos[b3 + 2] + pos[c3 + 2]) / 3;
        const pi = Math.max(0, Math.min(nxP - 1, Math.floor((cx - minX) / CELL)));
        const pj = Math.max(0, Math.min(nzP - 1, Math.floor((cz - minZ) / CELL)));
        const bi = pj * nxP + pi;
        buckets[bi].push(a, b, c);
        const bx = boxes[bi];
        bx.expandByPoint(v3.set(pos[a3], pos[a3 + 1], pos[a3 + 2]));
        bx.expandByPoint(v3.set(pos[b3], pos[b3 + 1], pos[b3 + 2]));
        bx.expandByPoint(v3.set(pos[c3], pos[c3 + 1], pos[c3 + 2]));
      }
      for (let bi = 0; bi < nBuckets; bi++) {
        const list = buckets[bi];
        if (!list.length) continue;
        const pg = new THREE.BufferGeometry();
        for (const k of ['position', 'normal', 'aLight', 'aInfo']) pg.setAttribute(k, g.attributes[k]);
        pg.setIndex(new THREE.BufferAttribute(Uint32Array.from(list), 1));
        const bx = boxes[bi];
        bx.min.y -= 0.6;
        bx.max.y += 0.6;
        pg.boundingBox = bx;
        pg.boundingSphere = bx.getBoundingSphere(new THREE.Sphere());
        const pm = new THREE.Mesh(pg, floorPaint.material);
        pm.name = 'cave-rock-' + bi;
        pm.matrixAutoUpdate = false;
        rock.add(pm);
        rockPieces.push(pg);
      }
    } else {
      rock = new THREE.Mesh(g, floorPaint.material);
      rock.name = 'cave-rock';
      rock.matrixAutoUpdate = false;
    }
  }
  group.add(rock);

  // ---- the water: whatever the bake laid
  let water = null;
  if (B.water) {
    await onStep('เติมน้ำ');
    water = await createCaveWater({ bin, mesh: B.water, scale: B.lightScale, sprite: light.uniforms, kind: L.water || 'clear', fog: floorPaint.fogColor, fogDensity: look.fogDensity, haze });
    group.add(water.object);
  }

  // ---- the grass: the tufts the bake scattered; it reads the ground itself for its colour and its patches' edges
  let grass = null;
  if (B.grass && B.grass.tufts) {
    await onStep('ปลูกหญ้า');
    grass = createCaveGrass({ bin, grass: B.grass, ground: floorPaint, scale: B.lightScale, sprite: light.uniforms, kind: L.grass || 'green', fog: floorPaint.fogColor, fogDensity: look.fogDensity, haze });
    group.add(grass.object);
  }

  // ---- the flowers: the drifts of them the bake scattered over the growing ground
  let flowers = null;
  if (B.flowers && B.flowers.count) {
    await onStep('โปรยดอกไม้');
    flowers = createCaveFlowers({ bin, flowers: B.flowers, scale: B.lightScale, sprite: light.uniforms, kind: L.flowers || 'white', fog: floorPaint.fogColor, fogDensity: look.fogDensity, haze });
    group.add(flowers.object);
  }

  // ---- the mist a high fall throws up
  const mist = createCaveMist({ falls: L.falls || [], fog: floorPaint.fogColor, light: L.ambient, tint: water ? water.look.mist : null, thick: water && water.look.mistThick !== undefined ? water.look.mistThick : 0.5 });
  if (mist) group.add(mist.object);
  const embers = water ? createCaveEmbers({ bin, mesh: B.water, count: water.look.embers || 0, colour: water.look.foam }) : null;      // (lava's)
  if (embers) group.add(embers.object);

  // ---- the lamps: a soft light in the air where each hangs (what they throw on the rock is baked); a lamp that is a
  // fire has its flame instead (cave-fire.js)
  await onStep('จุดโคม');
  const fire = createCaveFire({ lamps: L.lamps || [] });
  if (fire) group.add(fire.object);
  const shafts = createCaveShafts({ shafts: L.shafts || null, fogDensity: look.fogDensity });      // (its sky's light, seen in the air)
  if (shafts) group.add(shafts.object);
  const sky = createCaveSky({ openings: L.openings || null, fog: floorPaint.fogColor });      // (the sky up a shaft open to it)
  if (sky) group.add(sky.object);
  const glyphs = createCaveGlyphs({ glyphs: L.glyphs || null, fogDensity: look.fogDensity });      // (its magic circles)
  if (glyphs) group.add(glyphs.object);
  const runes = createCaveRunes({ runes: L.runes || null, fogDensity: look.fogDensity });      // (its bands of runes)
  if (runes) group.add(runes.object);
  const atoms = createCaveAtoms({ atoms: L.atoms || null, fogDensity: look.fogDensity });      // (its orbs of power)
  if (atoms) group.add(atoms.object);
  const lamps = (L.lamps || []).filter((l) => !l.fire && l.orb !== false);      // (a lamp that says "orb": false: only its light, baked)
  // (a lamp's "orb" may be its size, m: a moon held up in a crescent, a seal's light. Each size its own points, one draw;
  // a room whose lamps say none draws one, as before)
  const ORB = 1.5, sizes = [...new Set(lamps.map((l) => (typeof l.orb === 'number' ? l.orb : ORB)))];
  const glows = [];
  if (lamps.length) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const cx = c.getContext('2d'), gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.NoColorSpace;
    for (const size of sizes) {
      const these = lamps.filter((l) => (typeof l.orb === 'number' ? l.orb : ORB) === size);
      const pos = new Float32Array(these.length * 3), col = new Float32Array(these.length * 3);
      these.forEach((l, i) => { pos.set(l.at, i * 3); col.set(l.colour.map((v) => v * 0.9 + 0.1), i * 3); });
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      lg.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const pts = new THREE.Points(lg, new THREE.PointsMaterial({ map: tex, size, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      pts.name = 'cave-lamps'; pts.frustumCulled = false; pts.renderOrder = 5; pts.userData.size = size;
      group.add(pts); glows.push(pts);
    }
  }
  const glow = glows[0] || null;

  let clock = 0;
  return {
    group, light, layout: L, rock, glow, water, grass, flowers, mist, embers, haze, fire, shafts, sky, glyphs, runes, atoms, floorMap, colliders: (L.colliders || []).map((c) => c.slice()), crowns: [], trunks: [],
    look, fogColor: floorPaint.fogColor, name: L.name,
    stats: { vertices: M.vertices, triangles: M.indices / 3, layers: floorMap.layers, lamps: lamps.length, fires: fire ? fire.stats.fires : 0, water: B.water ? B.water.indices / 3 : 0, ground: floorPaint.kinds, grass: grass ? grass.stats.tufts : 0, flowers: flowers ? flowers.stats.flowers : 0, haze: haze ? haze.stats.patches : 0, shafts: shafts ? shafts.stats.beams : 0, sky: sky ? sky.stats.openings : 0, glyphs: glyphs ? glyphs.stats.circles : 0, runes: runes ? runes.stats.bands : 0, atoms: atoms ? atoms.stats.orbs : 0 },
    ...(water ? { ripple: (x, y, z, strength, radius, mode) => water.ripple(x, y, z, strength, radius, mode) } : {}),
    update(dt, camera, walker) {
      clock += dt;
      for (const pts of glows) pts.material.size = pts.userData.size * (1 + 0.053 * Math.sin(clock * 1.7));      // (1.5 + 0.08 sin: as it was)
      if (water) water.update(dt);
      if (grass) { grass.update(dt, camera); if (walker) grass.setWalker(walker); }
      if (flowers) flowers.update(dt, camera);
      if (mist) mist.update(dt);
      if (embers) embers.update(dt);
      if (haze) haze.update(dt, camera);
      if (fire) fire.update(dt, camera);
      if (shafts) shafts.update(dt);
      if (sky) sky.update(dt);
      if (glyphs) glyphs.update(dt);
      if (runes) runes.update(dt);
      if (atoms) atoms.update(dt);
    },
    dispose() { g.dispose(); for (const pg of rockPieces) pg.dispose(); floorPaint.dispose(); light.dispose(); if (water) water.dispose(); if (grass) grass.dispose(); if (flowers) flowers.dispose(); if (mist) mist.dispose(); if (embers) embers.dispose(); if (haze) haze.dispose(); if (fire) fire.dispose(); if (shafts) shafts.dispose(); if (sky) sky.dispose(); if (glyphs) glyphs.dispose(); if (runes) runes.dispose(); if (atoms) atoms.dispose(); for (const pts of glows) { pts.geometry.dispose(); pts.material.dispose(); } if (glow) glow.material.map.dispose(); },
  };
}
