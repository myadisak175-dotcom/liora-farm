/* ==========================================================================
   boss-core.js  —  the heart of the leaf boss: a crystal of light (2 Dec 2026, the leaf serpent's second form,
   serpent-rebirth.js; the user: "จะมีแกนกลาง อาจะเป็นหินเวท หรือ อะไร ก็ แล้วแต่เรา เอา มา ใส่ทีหลังได้"). A STAND-IN, until her
   own design comes: it is all in this one file, so the real one goes in here and nothing else changes. One job: how the
   core looks (the crystal, its glow, its light streaming out between the leaves round it).

     const core = createBossCore()
     core.object             add it to the scene
     core.at                 Vector3: where it is (set it every frame)
     core.show               0..1: how much of it is there (it grows out of a point, and goes back into one)
     core.glow               how bright (1 its own; more as it flares)
     core.shafts             0..1: its light streaming out (beams, drawn behind whatever stands in their way: so between
                             the leaves round it they show only through the gaps)
     core.halo               0..1: a faint light of it seen through whatever stands before it (its light through the
                             leaves round it, as through a lantern's paper)
     core.update(dt)         every frame
     core.warm()             every piece shown once (its shaders made before the page's warm-up)

   THE STAND-IN: a long crystal of six sides, amber and gold, white-hot inside, turning slowly and bobbing, three small
   shards going round it; a soft glow round it; up to 18 beams of its light out of it, turning slowly, flickering.
   ========================================================================== */
import * as THREE from 'three';
import { uniforms as natureUniforms } from './stylized-nature.js';

export const CORE = {
  height: 1.9, radius: 0.5,                 // m: the crystal
  colours: { deep: '#b4520f', gold: '#ffc23d', hot: '#fff6d8', glow: '#ffcf62' },
  glow: 5.2,                                 // m across: its glow
  beams: 18, reach: [7, 15], width: 0.55,    // its beams: how many, how far (m), how wide at their far end
};
const rgb = (h) => new THREE.Vector3(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

// a crystal of `sides` faces round, pointed at both ends (its top point longer), flat faces
function crystalGeometry(h, r, sides = 6, top = 0.62) {
  const pos = [], hk = [];
  const ring = [], yT = h * top, yB = -h * (1 - top), yR = 0;
  for (let i = 0; i < sides; i++) { const a = (i / sides) * Math.PI * 2; ring.push([Math.cos(a) * r, yR, Math.sin(a) * r]); }
  const tri = (a, b, c) => { pos.push(...a, ...b, ...c); hk.push(a[1] / h, b[1] / h, c[1] / h); };
  for (let i = 0; i < sides; i++) {
    const a = ring[i], b = ring[(i + 1) % sides];
    tri([0, yT, 0], b, a);
    tri([0, yB, 0], a, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aH', new THREE.Float32BufferAttribute(hk, 1));
  g.computeVertexNormals();                                          // (not indexed: each face its own normal, flat)
  return g;
}

const CRYSTAL_VS = /* glsl */`
attribute float aH;
varying vec3 vN, vW; varying float vH;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vH = aH;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const CRYSTAL_FS = /* glsl */`
uniform vec3 uDeep, uGold, uHot;
uniform float uGlow, uTime;
varying vec3 vN, vW; varying float vH;
void main() {
  vec3 V = normalize(cameraPosition - vW), n = normalize(vN);
  float face = abs(dot(n, V));
  // looked into: white-hot from its heart, through gold, to amber at its edges and its points
  float into = smoothstep(0.15, 0.95, face) * (1.0 - smoothstep(0.25, 0.62, abs(vH)));
  vec3 col = mix(uDeep, uGold, smoothstep(0.0, 0.55, face));
  col = mix(col, uHot, into * 0.85);
  // a sheen running up its faces, and each face a little lighter or darker than the next
  float sheen = pow(max(0.0, sin(vH * 9.0 - uTime * 2.6 + dot(n, vec3(2.0, 0.0, 3.0)))), 10.0);
  col += uHot * sheen * 0.45;
  col *= 0.82 + 0.18 * dot(n, normalize(vec3(0.3, 0.9, 0.2)));
  // its edges catch the light
  col = mix(col, uHot, pow(1.0 - face, 3.0) * 0.55);
  gl_FragColor = vec4(col * (0.75 + 0.45 * uGlow), 1.0);
}`;
// its glow: a soft light round it, drawn behind what stands before it
const GLOW_VS = /* glsl */`
uniform vec4 uAt;                    // where; w: how big (m)
varying vec2 vQ;
void main() {
  vec4 c = viewMatrix * vec4(uAt.xyz, 1.0);
  c.xy += position.xy * uAt.w;
  vQ = position.xy * 2.0;
  gl_Position = projectionMatrix * c;
}`;
const GLOW_FS = /* glsl */`
uniform vec3 uC, uHot;
uniform float uK;
varying vec2 vQ;
void main() {
  float d = length(vQ);
  float g = exp(-d * 3.2) * 0.9 + exp(-d * 9.0) * 0.8;
  vec3 col = uC * g + uHot * exp(-d * 16.0) * 0.6;
  gl_FragColor = vec4(col * uK * (1.0 - smoothstep(0.75, 1.0, d)), 1.0);
}`;
// its beams: each a long thin quad out of it along its way, facing the camera across it, fading out along it
const BEAM_VS = /* glsl */`
attribute vec4 iWay;                 // its way out (turned with the rest each frame); w: its own dice
attribute float iLen;                // how far (of reach)
uniform vec3 uAt;
uniform float uReach, uWidth, uK, uTime;
varying vec2 vQ; varying float vK;
void main() {
  vec3 d = normalize(iWay.xyz);
  float flick = 0.65 + 0.35 * sin(uTime * (2.0 + iWay.w * 3.0) + iWay.w * 40.0);
  float L = uReach * iLen * (0.85 + 0.15 * flick);
  float y = position.y;                                              // 0 at it .. 1 at its far end
  vec3 p = uAt + d * (L * y);
  vec3 toEye = normalize(cameraPosition - p);
  vec3 side = normalize(cross(d, toEye) + vec3(1e-5, 0.0, 0.0));
  p += side * position.x * uWidth * (0.15 + 0.85 * y);
  vQ = vec2(position.x, y); vK = uK * flick;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const BEAM_FS = /* glsl */`
uniform vec3 uC, uHot;
varying vec2 vQ; varying float vK;
void main() {
  float across = 1.0 - vQ.x * vQ.x;
  float along = pow(1.0 - vQ.y, 1.6) * smoothstep(0.0, 0.08, vQ.y);
  vec3 col = mix(uC, uHot, across * (1.0 - vQ.y) * 0.6);
  gl_FragColor = vec4(col * across * along * vK * 0.55, 1.0);
}`;

export function createBossCore() {
  const C = CORE.colours;
  const object = new THREE.Group();
  const time = natureUniforms.uTime;
  // the crystal, and three small shards going round it
  const crystalMat = new THREE.ShaderMaterial({ uniforms: { uDeep: { value: rgb(C.deep) }, uGold: { value: rgb(C.gold) }, uHot: { value: rgb(C.hot) }, uGlow: { value: 1 }, uTime: time },
    vertexShader: CRYSTAL_VS, fragmentShader: CRYSTAL_FS });
  const crystal = new THREE.Mesh(crystalGeometry(CORE.height, CORE.radius), crystalMat);
  const shardGeo = crystalGeometry(CORE.height * 0.32, CORE.radius * 0.32, 5, 0.6);
  const shards = [0, 1, 2].map(() => new THREE.Mesh(shardGeo, crystalMat));
  // its glow
  const quad = new THREE.PlaneGeometry(1, 1);
  const glowU = { uAt: { value: new THREE.Vector4(0, 0, 0, CORE.glow) }, uC: { value: rgb(C.glow) }, uHot: { value: rgb(C.hot) }, uK: { value: 0 } };
  const glow = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: glowU, vertexShader: GLOW_VS, fragmentShader: GLOW_FS,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.frustumCulled = false; glow.renderOrder = 6;
  // its light through what stands before it: the same glow, bigger and fainter, drawn over everything
  const haloU = { uAt: { value: new THREE.Vector4(0, 0, 0, CORE.glow * 1.8) }, uC: glowU.uC, uHot: glowU.uHot, uK: { value: 0 } };
  const halo = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: haloU, vertexShader: GLOW_VS, fragmentShader: GLOW_FS,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
  halo.frustumCulled = false; halo.renderOrder = 7;
  // its beams
  const N = CORE.beams, bg = new THREE.InstancedBufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  bg.setIndex([0, 1, 2, 0, 2, 3]);
  const way = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), len = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  way.setUsage(THREE.DynamicDrawUsage);
  const rest = [];
  for (let i = 0; i < N; i++) {
    // spread round it (a golden spiral), most of them more across than up or down
    const y = (1 - 2 * (i + 0.5) / N) * 0.8, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    rest.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    way.array[i * 4 + 3] = ((i * 0.6180339) % 1);
    len.array[i] = 0.55 + 0.45 * (((i * 0.7548776) % 1));
  }
  bg.setAttribute('iWay', way); bg.setAttribute('iLen', len); bg.instanceCount = N;
  const beamU = { uAt: { value: new THREE.Vector3() }, uReach: { value: CORE.reach[1] }, uWidth: { value: CORE.width }, uK: { value: 0 }, uTime: time, uC: { value: rgb(C.glow) }, uHot: { value: rgb(C.hot) } };
  const beams = new THREE.Mesh(bg, new THREE.ShaderMaterial({ uniforms: beamU, vertexShader: BEAM_VS, fragmentShader: BEAM_FS,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beams.frustumCulled = false; beams.renderOrder = 6;
  object.add(crystal, ...shards, glow, halo, beams);
  object.traverse((o) => { for (const m of [].concat(o.material || [])) { m.userData = m.userData || {}; m.userData.noCave = true; } });

  const core = { object, at: new THREE.Vector3(), show: 0, glow: 1, shafts: 0, halo: 0 };
  let clock = 0, turn = 0;
  const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3();
  core.update = (dt) => {
    clock += dt;
    const s = core.show;
    object.visible = s > 0.002;
    if (!object.visible) return;
    // the crystal: grown out of a point (a little past its size as it comes, settling), turning, bobbing
    const k = s < 1 ? s * (1 + 0.25 * Math.sin(Math.PI * s)) : 1;
    turn += dt * (0.7 + 0.5 * Math.min(2, core.glow));
    crystal.position.copy(core.at); crystal.position.y += 0.12 * Math.sin(clock * 1.7);
    crystal.rotation.set(0.18 * Math.sin(clock * 0.9), turn, 0.14 * Math.sin(clock * 1.3 + 1));
    crystal.scale.setScalar(Math.max(1e-3, k));
    crystalMat.uniforms.uGlow.value = core.glow;
    shards.forEach((sh, i) => {
      const a = clock * (1.1 + 0.25 * i) + i * 2.094, rr = (1.25 + 0.2 * i) * k;
      sh.position.set(core.at.x + Math.cos(a) * rr, core.at.y + 0.35 * Math.sin(clock * 1.4 + i * 2) + (i - 1) * 0.3, core.at.z + Math.sin(a) * rr);
      sh.rotation.set(clock * 1.3 + i, clock * 0.9 + i * 2, 0.3);
      sh.scale.setScalar(Math.max(1e-3, k));
    });
    // its glow and its beams
    glowU.uAt.value.set(core.at.x, core.at.y, core.at.z, CORE.glow * (0.4 + 0.6 * k) * (0.8 + 0.2 * Math.min(3, core.glow)));
    glowU.uK.value = Math.min(1, s * 1.5) * Math.min(2.2, core.glow) * (0.9 + 0.1 * Math.sin(clock * 5.3));
    haloU.uAt.value.set(core.at.x, core.at.y, core.at.z, CORE.glow * 1.8 * (0.5 + 0.5 * k));
    haloU.uK.value = core.halo * Math.min(1, s * 1.5) * Math.min(2, core.glow) * 0.32;
    halo.visible = core.halo > 0.01;
    beamU.uAt.value.copy(core.at);
    beamU.uK.value = core.shafts * Math.min(2, core.glow);
    beamU.uReach.value = CORE.reach[0] + (CORE.reach[1] - CORE.reach[0]) * core.shafts;
    e.set(0.25 * Math.sin(clock * 0.31), clock * 0.42, 0.2 * Math.sin(clock * 0.23 + 1)); q.setFromEuler(e);
    for (let i = 0; i < N; i++) { v.copy(rest[i]).applyQuaternion(q); way.array[i * 4] = v.x; way.array[i * 4 + 1] = v.y; way.array[i * 4 + 2] = v.z; }
    way.needsUpdate = true;
    beams.visible = core.shafts > 0.01;
  };
  core.warm = () => { object.visible = true; beams.visible = true; halo.visible = true; };
  return core;
}
