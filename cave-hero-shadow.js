/* ==========================================================================
   cave-hero-shadow.js  —  her shadow in a room of the caves' kit (since 29 Nov 2026)

     const shadow = createCaveHeroShadow({ hero, level })   hero: her character ({ object, height }); level: her level
                                                            (cave-world.js's world.level)
     scene.add(shadow.object)
     shadow.room(room)                  the room she is in (cave-world.js's world.room); again whenever she walks into another.
                                        Call it before the page's shaders are made: the grass and flowers are taught hers
     every frame:  shadow.update(dt, feet)          in the page's step (feet: player.position)
                   shadow.draw(renderer, feet)      just before the scene is drawn
     shadow.warm(renderer, feet)        once while loading, before the page's shaders are made (theirs are made with them)

   The user, in the green hall: "ขอ เงาตัวละคร ค่ะ"; asked, she chose her own outline thrown along the light, as in the hill
   village. The drawing is the game's own, as it is (character-shadow.js: her outline seen from the light each frame, a
   patch of ground under it, the grass and the flowers taking it across their tops). This file says, in a room of the kit:
     where the light comes from   a room lit by a sky (its json's "skies"): the strongest of them, so hers lies the way the
                                  room's own shadows lie (the stones', the arches'). A room lit by lamps only has no sun to
                                  throw one: none there
     how much of it reaches her   the sky's way walked from her feet as the bake walks it for the floor (tools/make-cave-
                                  room.py, lamp_light: from 0.3 m up, toward the sky, `reach` metres; rock met further off
                                  than 0.6 of that, fainter), through the room's floor map (air: between a span's floor
                                  and its roof). In an arch's shade there is no light left for her to block: hers fades
                                  out there (as in the village inside a tree's shadow), eased as she walks in and out
     how deep, what colour        the room's own shade: its floor's light in full shadow over its light in the open (the
                                  json's skies, the strongest one's "shade", its ambient), so hers is as deep and as cool
                                  as the arches' and the stones'
     where its patch lies         on her own floor (level.standAt at her feet's height); where that is rock (a stone, a
                                  wall), at her feet's height, hidden in the rock: her shadow stops at its foot
   ========================================================================== */
import * as THREE from 'three';
import { createCharacterShadow } from './character-shadow.js';

const NONE = -32768;      // (the floor map's: no span here)
const EASE = 6;           // 1/s: how quickly hers follows the light at her feet
const UP = 0.3;           // m over her feet the walk toward the sky begins (the bake's: 0.3 m off the floor)
const STEP = 0.45;        // m: the walk's steps (the bake's)
const STRENGTH = 0.85;    // character-shadow.js's own (its k times 0.85): the tint is set so that at full hers is the room's shade
const RISE = 2.5;         // m: a floor this far over her feet is rock to the patch (a stone, a ledge): laid at her feet's height

export function createCaveHeroShadow({ hero, level }) {
  let fy = 0;                                               // her feet's height while the patch is laid
  const heightAt = (x, z) => {
    const h = level.standAt(x, z, fy);
    return h === h && h < fy + RISE ? h : fy;
  };
  const shadow = createCharacterShadow({ character: hero, heightAt, lift: 0.05 });
  shadow.object.name = 'caveHeroShadow';
  const U = shadow.object.material.uniforms;                // (shared with every material that takes it)
  let sky = null, map = null, k = 0;
  const dir = new THREE.Vector3();

  // a point in the room's air? (a column's spans go from the lowest up: under a floor, or between a roof and the next
  // floor, is rock; past the floor map, rock)
  function air(x, y, z) {
    const i = Math.round((x - map.x0) / map.cell), j = Math.round((z - map.z0) / map.cell);
    if (i < 0 || j < 0 || i >= map.nx || j >= map.nz) return false;
    const n = map.nx * map.nz, N = n * (map.layers || 1), c = y * 100;
    for (let q = i * map.nz + j; q < N; q += n) {
      const f = map.fl[q];
      if (f === NONE || c < f) return false;
      const r = map.ce[q];
      if (r === NONE || c <= r) return true;
    }
    return false;
  }
  // how much of the sky reaches her feet: 1 in the open; 0 where rock stands in its way near her (fainter far off)
  function reach(feet) {
    const sx = sky.from[0], sy = sky.from[1], sz = sky.from[2], R = sky.reach || 16, n = Math.ceil(R / STEP);
    const x = feet.x, y = feet.y + UP, z = feet.z;
    for (let i = 1; i <= n; i++) {
      const t = R * i / n;
      if (!air(x + sx * t, y + sy * t, z + sz * t)) return Math.min(1, Math.max(0, (t / R - 0.6) / 0.4));
    }
    return 1;
  }

  return {
    object: shadow.object,
    room(room) {
      const L = room.layout, skies = L.skies || [];
      map = room.floorMap;
      sky = skies.length ? skies.reduce((a, b) => (b.power > a.power ? b : a)) : null;
      if (!sky) return;
      // the room's shade, as the bake lights an up-facing floor in the open (its face toward each sky) and in the
      // strongest sky's full shadow (what its "shade" leaves of it)
      const face = (s) => Math.min(1, Math.max(0, s.from[1] * 0.75 + 0.25));
      const A = L.ambient || [0, 0, 0], tint = [];
      for (let c = 0; c < 3; c++) {
        let open = A[c];
        for (const s of skies) open += s.power * s.colour[c] * face(s);
        const lost = (sky.shade !== undefined ? sky.shade : 1) * sky.power * sky.colour[c] * face(sky);
        const r = open > 1e-4 ? (open - lost) / open : 1;
        tint.push(Math.min(1, Math.max(0, 1 - (1 - r) / STRENGTH)));
      }
      U.uChTint.value.set(tint[0], tint[1], tint[2]);
      // the grass and the flowers take hers across their tops (once each: character-shadow.js keeps count)
      for (const part of [room.grass, room.flowers]) if (part) part.object.traverse((o) => { if (o.isMesh) shadow.receive(o.material); });
    },
    update(dt, feet) {
      const want = sky && map ? reach(feet) : 0;
      k += (want - k) * Math.min(1, dt * EASE);
    },
    draw(renderer, feet) {
      if (!sky || !(k > 0.02)) { shadow.update(renderer, feet, dir.set(0, 1, 0), 0); return; }
      fy = feet.y;
      shadow.update(renderer, feet, dir.set(sky.from[0], sky.from[1], sky.from[2]), k);
    },
    // once while loading (before the page's shaders are made): her picture drawn and the patch laid, so their shaders
    // are made then too, not as she first walks into the light
    warm(renderer, feet) {
      if (!sky) return;
      fy = feet.y;
      shadow.update(renderer, feet, dir.set(sky.from[0], sky.from[1], sky.from[2]), 1);
    },
    get strength() { return k; },
    get tint() { return U.uChTint.value.toArray(); },
    dispose() { shadow.dispose(); },
  };
}
