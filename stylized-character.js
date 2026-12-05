// stylized-character.js
// A playable anime character (skinned GLB) with a two-tone cel shader, plus clips built from baked keyframes.
//
//   const vivi = await loadCharacter(VIVI_GLB, CHARACTER_ANIM);  // base64 string or ArrayBuffer of a .glb (any VRoid model)
//   scene.add(vivi.object);            // feet at y = 0, facing +Z
//   vivi.play('walk');                 // 'idle' | 'walk' | 'run' | 'jump_start' | 'jump_air' | 'jump_land' (character-anim.js)
//   every frame: vivi.update(dt)
//   hair and cloth that swing: vivi.attachSprings(createSprings(vivi.model, springsData)) (character-springs.js);
//   then every frame, once she has been placed: vivi.updateSprings(dt); vivi.holdSprings(stiff, grav): held harder, pulled
//   less by their weight (in the air: magic-jump.js's held and upside)
//   vivi.setSize(k)                    // k times her modelled size: height and the clips' ground speeds go with it
//   vivi.tint.set(r, g, b, k)          // a colour washed over all of her, k 0..1 (0: none, as she starts): poisoned, she glows green
//   vivi.useLamp()                     // once, before the page makes its shaders: she can take one lamp's light (a spell's fire
//                                      // near her). The lamp is a define: on a page that never calls this she is as she was
//   vivi.lamp.at.set(x, y, z, reach)   // then: where the lamp is in the world, and how far its light reaches (m)
//   vivi.lamp.colour.set(r, g, b, k)   // its colour (as it shows on screen), how strong (0: none, as she starts; 1: a blast near her)
//
// In water (player.js tells her: vivi.water.level, vivi.water.wet): what is under the surface says how deep it is in the
// picture's alpha, for the water drawn over it (stylized-water.js), and what has been under stays darker until it dries.
//
// Materials come from the GLB: alphaMode (OPAQUE / MASK / BLEND), doubleSided and
// extras { color: [r,g,b,a], shade: [r,g,b], face: bool, queue } written by tools/prep-vroid.py (Vivi: its forerunner, prep_vivi.py).
// A face with expressions (tools/prep-vrm1.py --faces: a mesh "Face" with morph targets by name) moves with them:
//   ch.face  { names: [...], set(name, w) }   or null when the model has none (the playable characters have none)
// Phone-safe shader: no uniform arrays, no loops (three.js's own morph chunks, only where a mesh has morph targets).

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const SUN = new THREE.Vector3(-0.4, 0.9, 0.5).normalize();   // same sun as the trees and rocks

function celMaterial(src, water, tint, lamp) {
  const ex = src.userData || {};
  const map = src.map || null;
  if (map) { map.colorSpace = THREE.NoColorSpace; map.needsUpdate = true; }   // raw sRGB, like the rest of the kit
  const c = ex.color || [1, 1, 1, 1], sh = ex.shade || [0.8, 0.75, 0.8];
  const mask = src.alphaTest > 0, blend = src.transparent && !mask;
  const hair = /HAIR/.test(src.name);
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uColor: { value: new THREE.Vector4(c[0], c[1], c[2], c[3] ?? 1) },
      uShade: { value: new THREE.Vector3(sh[0], sh[1], sh[2]) },
      uLight: { value: SUN },
      uFlat: { value: ex.face ? 0.82 : 0.0 },          // faces stay almost unshaded, like hand-drawn anime
      uCut: { value: mask ? src.alphaTest : (hair ? 0.5 : 0.0) },
      uWaterY: water.level, uWet: water.wet,
      uTint: tint,
      uLamp: lamp.at, uLampCol: lamp.colour,
      uSolid: { value: blend && !hair ? 0 : 1 },         // (a blended overlay keeps its own alpha)
    },
    vertexShader: /* glsl */`
      #include <common>
      #include <skinning_pars_vertex>
      #include <morphtarget_pars_vertex>
      varying vec2 vUv;
      varying vec3 vWN;
      varying float vWY;
      #ifdef USE_LAMP
        varying vec3 vWP;
      #endif
      void main() {
        vUv = uv;
        #include <beginnormal_vertex>
        #include <morphinstance_vertex>
        #include <morphnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        #include <skinning_vertex>
        #include <project_vertex>
        vWN = normalize(mat3(modelMatrix) * objectNormal);
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vWY = wp.y;
        #ifdef USE_LAMP
          vWP = wp.xyz;
        #endif
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap;
      uniform vec4 uColor;
      uniform vec3 uShade, uLight;
      uniform float uFlat, uCut, uWaterY, uSolid;
      uniform vec2 uWet;             // the height (in the world) she is wet up to, and how wet still (1 just out of the water .. 0 dry)
      uniform vec4 uTint;            // a colour washed over her, and how much (poisoned: green)
      varying vec2 vUv;
      varying vec3 vWN;
      varying float vWY;
      #ifdef USE_LAMP
        uniform vec4 uLamp;          // one lamp near her (a spell's fire): where it is in the world, how far its light reaches (m)
        uniform vec4 uLampCol;       // its colour, and how strong (0: none)
        varying vec3 vWP;
      #endif
      void main() {
        vec4 t = texture2D(uMap, vUv) * uColor;
        if (t.a < uCut) discard;
        vec3 n = normalize(vWN);
        if (!gl_FrontFacing) n = -n;
        float d = dot(n, uLight) * 0.5 + 0.5;
        float lit = max(smoothstep(0.43, 0.47, d), uFlat);                 // one crisp edge between light and shadow
        vec3 col = t.rgb * mix(uShade * vec3(0.9, 0.9, 0.98), vec3(1.03, 1.01, 0.97), lit);
        // wet: what has been under water is darker and a touch bluer until it dries; the line it reached is not ruler-straight
        float wet = uWet.y * (1.0 - smoothstep(-0.04, 0.03, vWY - uWet.x + 0.02 * sin(vUv.x * 55.0 + vUv.y * 31.0)));
        col *= mix(vec3(1.0), vec3(0.76, 0.81, 0.88), wet);
        // a colour washed over her: her light and shade kept, her own colours taken toward it
        col = mix(col, uTint.rgb * (0.35 + 1.15 * dot(col, vec3(0.3, 0.59, 0.11))), uTint.w);
        #ifdef USE_LAMP
          // a lamp's light, drawn as her own light is: what is turned to it is taken toward its colour up to one crisp edge
          // (a face: a soft one), and a band of it runs along her outline wherever the lamp is not right behind that
          // edge: with the fire before her and the camera behind, that band is all of it that shows. Taken toward the
          // lamp's colour, not added to hers (her pale clothes would only go white); and what is turned from the lamp
          // falls back a little, cooler, as it does beside a bright fire: that is what makes the lit edge read
          if (uLampCol.w > 0.001) {
            vec3 toL = uLamp.xyz - vWP;
            float r2 = dot(toL, toL);
            vec3 L = toL * inversesqrt(max(r2, 1e-4));
            float w = 1.0 - min(1.0, r2 / (uLamp.w * uLamp.w));
            float k = min(1.0, uLampCol.w * w * 1.4);
            float nl = dot(n, L);
            float side = mix(smoothstep(0.10, 0.18, nl), smoothstep(-0.25, 0.65, nl), uFlat);
            float edge = 1.0 - abs(dot(n, normalize(cameraPosition - vWP)));
            float rim = smoothstep(0.32, 0.44, edge) * smoothstep(-0.90, -0.35, nl);
            vec3 glow = uLampCol.rgb * (0.50 + 0.60 * dot(col, vec3(0.3, 0.59, 0.11))) + col * 0.12;
            col *= mix(vec3(1.0), vec3(0.78, 0.76, 0.82), k * (1.0 - smoothstep(-0.55, 0.10, nl)) * (1.0 - 0.5 * uFlat));
            col = mix(col, glow, max(side * 0.36, rim * 0.90) * k);
          }
        #endif
        // under the water: how far under (0 at the surface .. 0.5 a metre down) goes out as alpha. Nothing on screen reads it;
        // the water does, in the picture of what lies under it, and shows her through as much water as really covers her.
        float a = mix(t.a, vWY < uWaterY ? clamp(uWaterY - vWY, 0.0, 1.0) * 0.5 : 1.0, uSolid);
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), a);
      }`,
    side: src.side,
    transparent: blend && !hair,
    depthWrite: !(blend && !hair),
  });
  m.name = src.name;
  return m;
}

const b64ToBuffer = b64 => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };

// A clip's bone track holds one rotation per frame, or a single rotation for a bone that never moves in it.
// c.loop === false: a one-shot (a jump's take-off or landing) that plays once and holds its last pose.
// unit: what the hips path and the ground speeds are multiplied by. character-anim.js writes them in hips heights
// (anim.hipsUnit), so the same clips fit every model: unit = this model's own hips height.
function buildClips(anim, unit = 1) {
  const clips = {};
  for (const [name, c] of Object.entries(anim.clips)) {
    const times = new Float32Array(c.frames);
    for (let i = 0; i < c.frames; i++) times[i] = i / (c.frames - 1) * c.duration;
    const still = new Float32Array([0]);
    const tracks = Object.entries(c.tracks).map(([bone, v]) => new THREE.QuaternionKeyframeTrack(bone + '.quaternion', v.length === 4 ? still : times, new Float32Array(v)));
    tracks.push(new THREE.VectorKeyframeTrack(anim.hipsBone + '.position', times, new Float32Array(c.hips).map(v => v * unit)));
    clips[name] = new THREE.AnimationClip(name, c.duration, tracks);
    clips[name].userData = { speed: c.speed * unit, loop: c.loop !== false };
  }
  return clips;
}

export async function loadCharacter(source, anim) {
  const gltf = await new GLTFLoader().parseAsync(typeof source === 'string' ? b64ToBuffer(source) : source, './');
  const model = gltf.scene;
  const made = new Map();
  const water = { level: { value: -1e5 }, wet: { value: new THREE.Vector2(-1e5, 0) } };      // shared by all her materials; on land: no water, dry
  const tint = { value: new THREE.Vector4(0, 0, 0, 0) };                                       // shared too: no colour washed over her
  const lamp = { at: { value: new THREE.Vector4(0, 0, 0, 1) }, colour: { value: new THREE.Vector4(1, 1, 1, 0) } };   // and no lamp lit
  model.traverse(o => {
    if (!o.isMesh) return;
    if (!made.has(o.material)) made.set(o.material, celMaterial(o.material, water, tint, lamp));
    const queue = (o.material.userData && o.material.userData.queue) || 2000;
    o.material = made.get(o.material);
    o.renderOrder = queue > 2500 ? 10 + (queue - 2500) / 1000 : 0;      // face overlays (brows, lashes, highlights) after the skin
    o.frustumCulled = false;
  });
  model.rotation.y = -anim.forwardYaw;         // face +Z
  const object = new THREE.Group();
  object.name = 'character';
  object.add(model);
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object, true);
  const mixer = new THREE.AnimationMixer(model);
  const hipsBone = model.getObjectByName(anim.hipsBone);
  const hipsHeight = hipsBone ? hipsBone.getWorldPosition(new THREE.Vector3()).y : 1;      // as modelled, standing in T-pose
  const clips = buildClips(anim, anim.hipsUnit === 'hipsHeight' ? hipsHeight : 1), actions = {};
  for (const [k, c] of Object.entries(clips)) {
    actions[k] = mixer.clipAction(c);
    if (!c.userData.loop) { actions[k].setLoop(THREE.LoopOnce, 1); actions[k].clampWhenFinished = true; }
  }
  let current = null;
  const baseHeight = box.max.y - box.min.y;
  const baseSpeeds = Object.fromEntries(Object.entries(clips).map(([k, c]) => [k, c.userData.speed]));
  let springs = null;
  const faceMeshes = [];                       // (the face is a piece per material, each with the same targets)
  model.traverse(o => { if (o.isMesh && o.morphTargetDictionary) faceMeshes.push(o); });
  const face = faceMeshes.length ? {
    names: Object.keys(faceMeshes[0].morphTargetDictionary),
    set(name, w) { for (const m of faceMeshes) { const i = m.morphTargetDictionary[name]; if (i !== undefined) m.morphTargetInfluences[i] = w; } },
  } : null;
  const ch = {
    face,
    object, model, mixer, actions, height: baseHeight, water, tint: tint.value, baseHeight, hipsHeight, size: 1,
    lamp: { at: lamp.at.value, colour: lamp.colour.value },
    // she can take one lamp's light from now on (her shaders are made again with it: call before the page warms them)
    useLamp() { made.forEach(m => { m.defines.USE_LAMP = ''; m.needsUpdate = true; }); },
    speeds: { ...baseSpeeds },
    // k times her modelled size (1 = as the GLB is, ~1.41 m). A bigger step covers more ground: the clips' speeds grow with her
    setSize(k) {
      ch.size = k;
      object.scale.setScalar(k);
      ch.height = baseHeight * k;
      for (const name in baseSpeeds) ch.speeds[name] = baseSpeeds[name] * k;
      if (springs) springs.setScale(k);
    },
    // hair and cloth that swing (character-springs.js), made by the page that has the spring data: attach once
    attachSprings(s) { springs = s; s.setScale(ch.size); },
    // after her pose and her place in the world are set for this frame (player.js)
    updateSprings(dt) { if (springs) springs.update(dt); },
    resetSprings() { if (springs) springs.reset(); },
    holdSprings(stiff, grav) { if (springs && springs.hold) springs.hold(stiff, grav); },
    // warp: blend the two clips' paces during the fade (walk <-> run); a one-shot keeps its own timing (warp = false)
    play(name, fade = 0.22, warp = true) {
      const next = actions[name];
      if (!next || next === current) return;
      next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      if (current && fade > 0) current.crossFadeTo(next, fade, warp); else if (current) current.stop();
      current = next;
      ch.state = name;
    },
    setRate(r) { if (current) current.timeScale = r; },
    update(dt) { mixer.update(Math.min(dt, 0.05)); },
    dispose() {
      mixer.stopAllAction();
      made.forEach(m => { if (m.uniforms.uMap.value) m.uniforms.uMap.value.dispose(); m.dispose(); });
      model.traverse(o => { if (o.isMesh) o.geometry.dispose(); if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose(); });
    },
  };
  ch.play('idle', 0);
  object.userData = { kind: 'character', dispose: () => ch.dispose() };
  return ch;
}
