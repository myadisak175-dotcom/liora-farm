/* ==========================================================================
   cave-mist.js  —  the mist a high fall throws up in a room of the caves' kit (the first piece of the kit's air)

     const mist = createCaveMist({ falls, fog, light, tint, thick })
       falls    the room's json "falls": [{ lip: [x, y, z], foot: [x, y, z], wide }] (tools/make-cave-room.py)
       fog      the room's far colour (a THREE.Vector3): the mist goes toward it, so it sits in the room's own air
       light    how bright the room's air is (the bake's "ambient", three numbers): a dark cave's mist is dim
       tint     what rises from that water, if it is not white spray (its kind's "mist": cave-water.js WATERS; lava: a
                thin warm smoke): its own colour, not the room's light. thick: how thick (0.5 left out, the spray's)
     mist is null when no fall of the room is high enough (TALL)
     room.group.add(mist.object);  every frame: mist.update(dt)

   One job: where water falls TALL metres or more, a soft white cloud at its foot: a few puffs that rise from where the
   water lands, drift out, grow and fade (the user's reference for a great green hall, 29 Nov 2026: a fall into mist).
   A low fall has none (the test room's, 4.5 m, is as it was). Each puff is one square turned to the eye, soft to its
   edge; a dozen a fall, so little is drawn over itself. Its light is its own (noCave).
   ========================================================================== */
import * as THREE from 'three';

const TALL = 8;                    // m: a fall this high or higher throws up mist
const PUFFS = 12;                  // puffs a fall

const VS = /* glsl */`
attribute vec4 iFoot;      // where the water lands; w: how far out the puffs begin (m)
attribute vec4 iSeed;      // each puff's own dice (0..1)
uniform float uTime;
varying vec2 vUv;
varying float vFade;
void main() {
  float life = 6.0 + 4.0 * iSeed.x;
  float age = fract(uTime / life + iSeed.y);
  float an = iSeed.z * 6.2832 + age * 0.6;
  float out_ = iFoot.w * (0.25 + 0.9 * iSeed.w) * (0.6 + 1.3 * age);
  vec3 at = iFoot.xyz + vec3(cos(an) * out_, 0.3 + age * (2.2 + 3.4 * iSeed.x), sin(an) * out_);
  float size = iFoot.w * (1.3 + 2.6 * age) * (0.8 + 0.5 * iSeed.w);
  vFade = smoothstep(0.0, 0.18, age) * (1.0 - smoothstep(0.45, 1.0, age));
  vUv = position.xy * 2.0;
  vec4 mv = viewMatrix * modelMatrix * vec4(at, 1.0);
  mv.xy += position.xy * size;
  gl_Position = projectionMatrix * mv;
}`;
const FS = /* glsl */`
uniform vec3 uCol;
uniform float uThick;
varying vec2 vUv;
varying float vFade;
void main() {
  float r = length(vUv);
  float a = (1.0 - smoothstep(0.15, 1.0, r)) * vFade * uThick;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uCol * a, a);       // (colour already times alpha: laid over what is behind it)
}`;

export function createCaveMist({ falls = [], fog = null, light = [0.1, 0.12, 0.15], tint = null, thick = 0.5 } = {}) {
  const tall = falls.filter((f) => f.lip[1] - f.foot[1] >= TALL);
  if (!tall.length) return null;
  const n = tall.length * PUFFS, foot = new Float32Array(n * 4), seed = new Float32Array(n * 4);
  let s = 1234567;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  tall.forEach((f, i) => {
    for (let k = 0; k < PUFFS; k++) {
      const q = (i * PUFFS + k) * 4;
      foot.set([f.foot[0], f.foot[1], f.foot[2], Math.max(1.2, f.wide * 0.9)], q);
      seed.set([rnd(), rnd(), rnd(), rnd()], q);
    }
  });
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.setAttribute('iFoot', new THREE.InstancedBufferAttribute(foot, 4));
  g.setAttribute('iSeed', new THREE.InstancedBufferAttribute(seed, 4));
  g.instanceCount = n;
  // as bright as the room's air lets it be, a step toward the room's far colour
  const bright = Math.min(1, 0.35 + 1.6 * (light[0] + light[1] + light[2]) / 3);
  const own = tint ? new THREE.Color(tint) : null;
  const col = own ? new THREE.Vector3(own.r, own.g, own.b) : new THREE.Vector3(1, 1, 1).multiplyScalar(bright);
  if (fog) col.lerp(fog, 0.25);
  const uniforms = { uTime: { value: 0 }, uCol: { value: col }, uThick: { value: thick } };
  const material = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS, uniforms, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  material.userData.noCave = true;
  const object = new THREE.Mesh(g, material);
  object.name = 'cave-mist'; object.frustumCulled = false; object.renderOrder = 7;
  return {
    object, uniforms, stats: { falls: tall.length, puffs: n },
    update(dt) { uniforms.uTime.value += dt; },
    dispose() { g.dispose(); material.dispose(); },
  };
}
