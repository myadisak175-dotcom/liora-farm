/* ==========================================================================
   cave-embers.js  —  embers rising off a room's molten rock (since 30 Nov 2026, the throne hall of fire)

     const embers = createCaveEmbers({ bin, mesh, count, colour })
       bin, mesh   the room's baked file and where its water lies in it (bin.water of the room's json): the embers rise
                   off the surface of that water, where it is deep enough to be open (not at its very edge)
       count       how many at once (its kind's "embers": cave-water.js WATERS; lava: 320). 0 or left out: none (null)
       colour      their hot colour (its kind's "foam": the lava's molten yellow); they cool to a deep red as they rise
     embers is null when the water has none
     room.group.add(embers.object);  every frame: embers.update(dt)

   One job: small sparks that come up off the lava, rise a few metres to a dozen, drifting and turning as they go, and
   wink out (the user, of the room: "ขอแบบจัดหนักจัดเต็มอลัง เล่นใหญ่เห็นแล้วต้องร้อง wow"). Each a soft dot turned to
   the eye, its size in the world, flickering; the whole of a room's embers one draw, worked out in the shader from the
   clock (nothing moves on the CPU). Their light is their own (noCave), added over what is behind them.
   ========================================================================== */
import * as THREE from 'three';

const VS = /* glsl */`
attribute vec4 iBase;      // where it comes up off the lava (x, y, z); w: how high it goes (m)
attribute vec4 iSeed;      // its own dice (0..1)
uniform float uTime;
varying vec2 vUv;
varying float vFade, vHeat;
void main() {
  float life = 3.5 + 4.5 * iSeed.x;
  float age = fract(uTime / life + iSeed.y);
  float rise = iBase.w * (age + 0.35 * age * age);                  // (quick off the surface, slowing, then carried on up)
  float swirl = iSeed.z * 6.2832 + uTime * (0.6 + 0.8 * iSeed.w);
  float drift = (0.35 + 1.1 * iSeed.w) * sqrt(age);
  vec3 at = iBase.xyz + vec3(cos(swirl) * drift + sin(uTime * 0.37 + iSeed.x * 9.0) * 0.6 * age, 0.15 + rise, sin(swirl) * drift);
  float size = (0.1 + 0.13 * iSeed.z) * (1.0 - 0.5 * age);
  vFade = smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.55, 1.0, age)) * (0.55 + 0.45 * sin(uTime * (9.0 + 7.0 * iSeed.w) + iSeed.y * 40.0));
  vHeat = 1.0 - age;
  vUv = position.xy * 2.0;
  vec4 mv = viewMatrix * vec4(at, 1.0);
  mv.xy += position.xy * size * 2.0;
  gl_Position = projectionMatrix * mv;
}`;
const FS = /* glsl */`
uniform vec3 uHot, uCool;
varying vec2 vUv;
varying float vFade, vHeat;
void main() {
  float r = length(vUv);
  float a = (1.0 - smoothstep(0.0, 1.0, r)) * vFade;
  if (a < 0.01) discard;
  vec3 col = mix(uCool, uHot, vHeat) * (0.6 + 0.8 * (1.0 - smoothstep(0.0, 0.45, r)));
  gl_FragColor = vec4(col * a, 0.0);       // (added over what is behind: light, not a thing)
}`;

export function createCaveEmbers({ bin, mesh, count = 0, colour = '#ffc23a' } = {}) {
  if (!count || !mesh || !mesh.parts || !mesh.parts.surface) return null;
  const pos = new Float32Array(bin, mesh.pos, mesh.vertices * 3), info = new Float32Array(bin, mesh.info, mesh.vertices * 4);
  const idx = new Uint32Array(bin, mesh.idx, mesh.indices), [start, n] = mesh.parts.surface;
  const open = [];                                           // (the surface's points far enough in from its edge)
  const seen = new Uint8Array(mesh.vertices);
  for (let k = start; k < start + n; k++) { const v = idx[k]; if (!seen[v]) { seen[v] = 1; if (info[v * 4] > 0.5) open.push(v); } }
  if (!open.length) return null;
  let s = 7654321;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const base = new Float32Array(count * 4), seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const v = open[Math.floor(rnd() * open.length)];
    base.set([pos[v * 3] + (rnd() - 0.5) * 0.4, pos[v * 3 + 1], pos[v * 3 + 2] + (rnd() - 0.5) * 0.4, 3 + 11 * rnd() * rnd()], i * 4);
    seed.set([rnd(), rnd(), rnd(), rnd()], i * 4);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.setAttribute('iBase', new THREE.InstancedBufferAttribute(base, 4));
  g.setAttribute('iSeed', new THREE.InstancedBufferAttribute(seed, 4));
  g.instanceCount = count;
  const hot = new THREE.Color(colour);
  const uniforms = { uTime: { value: 0 }, uHot: { value: new THREE.Vector3(hot.r * 1.2, hot.g * 1.1, hot.b) }, uCool: { value: new THREE.Vector3(0.75, 0.12, 0.02) } };
  const material = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS, uniforms, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  });
  material.userData.noCave = true;
  const object = new THREE.Mesh(g, material);
  object.name = 'cave-embers'; object.frustumCulled = false; object.renderOrder = 8;
  return {
    object, uniforms, stats: { embers: count, from: open.length },
    update(dt) { uniforms.uTime.value += dt; },
    dispose() { g.dispose(); material.dispose(); },
  };
}
