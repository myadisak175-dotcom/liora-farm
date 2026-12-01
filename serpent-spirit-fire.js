/* ==========================================================================
   serpent-spirit-fire.js  —  green spirit fire round the leaf serpent's body (1 Dec 2026; the user, with her picture of a
   dark dragon wreathed in green flames: "แนวๆ นี้อะ พอ ทำได้ไหม"; asked, she chose "ไฟวิญญาณเขียวรอบตัว" with the rest).
   One job: faint green flames rising off its body here and there.

     const fire = createSpiritFire({ form, fog })   form: the coil (form.face.surface: a point of its body this frame;
                                                    form.grownAt: how much of it is there); fog: the room's, as its leaves'
     fire.object        add it (meadow-serpent.js puts it in the swarm's object: shown, hidden and warmed with it)
     fire.update(dt)    every frame, after the swarm's

   WISPS of them at a time, each kindled somewhere along its body (on its back or its sides, never on its belly where it
   lies on the rock, nor where it is not yet there), burning a second or two: it grows up off the body, curling and
   licking, each of its points following the one before it a little late so it trails as the body moves; then it lifts
   off and goes out, and another is kindled elsewhere. An anime flame (FIRE_VS, FIRE_FS: a strip along its points turned
   to the camera, flat bands from its bright middle to its deep green edge, licking outward and breaking into tongues at
   its end; its eyes' fire is the same flame, serpent-face.js, hotter and more ragged: uRag), seen through: a ghost of a
   fire. None on its head. Brighter as it rears, roars and spreads its hood (form.glowK).
   ========================================================================== */
import * as THREE from 'three';

const NOISE = /* glsl */`
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * 0.6 + noise(p * 2.1 + 1.7) * 0.3 + noise(p * 4.3 + 3.1) * 0.1; }`;
const HAZE_V = /* glsl */`
uniform float uFogD;
varying float vHaze;`;
const HAZE_AT = 'vHaze = clamp(1.0 - exp(-length(mv.xyz) * uFogD), 0.0, 0.88);';      // (the room's fog: as its leaves')
// ---- a flame: a strip along its points, turned to face the camera (aFade: how much of it shows)
export const FIRE_VS = /* glsl */`
${HAZE_V}
uniform float uFront;                // (m it is drawn toward the camera: in front of the leaves it streams past)
attribute vec3 aDir;                 // the way along it there
attribute float aW;                  // its half width there (m)
attribute float aU;                  // along it 0 (its root) .. 1 (its end)
attribute float aSide;               // -1 / 1
attribute float aSeed;
attribute float aHot;
attribute float aFade;
varying vec2 vUv;
varying float vSeed;
varying float vHot;
varying float vFade;
void main() {
  vec3 toCam = normalize(cameraPosition - position);
  vec3 sv = cross(aDir, toCam);
  float l = length(sv);
  sv = l > 1e-3 ? sv / l : vec3(0.0, 1.0, 0.0);
  vec3 wp = position + sv * aSide * aW + toCam * uFront;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vUv = vec2(aU, aSide); vSeed = aSeed; vHot = aHot; vFade = aFade;
  ${HAZE_AT}
  gl_Position = projectionMatrix * mv;
}`;
export const FIRE_FS = /* glsl */`
uniform float uTime, uRag;         // (uRag: how ragged its edge is and how far it breaks into tongues; 1 its body's fire)
uniform vec3 uCore, uBright, uMid, uEdge, uGlow, uHaze;
varying vec2 vUv;
varying float vSeed;
varying float vHot;
varying float vFade;
varying float vHaze;
${NOISE}
void main() {
  float u = vUv.x, v = vUv.y;
  float n = fbm(vec2(u * 3.2 - uTime * 2.5 + vSeed, v * 1.1 + vSeed * 1.7));
  float m = fbm(vec2(u * 6.5 - uTime * 3.7 + vSeed * 2.3, v * 2.2 - vSeed));
  // its body: pinched at its root, full, narrowing to its end; its edge licking outward along it, breaking
  // into tongues toward its end
  float w = (0.5 + 0.5 * smoothstep(0.0, 0.16, u)) * (1.0 - u * 0.9);
  float edge = w - abs(v) + (n - 0.5) * (0.3 + 0.55 * u) * uRag;
  edge -= smoothstep(0.38, 1.0, u) * m * 0.62 * uRag;
  float aa = fwidth(edge) + 1e-4;
  float k = smoothstep(-aa, aa, edge);
  float b = edge / max(w, 0.08), ab = fwidth(b) + 1e-4;
  vec3 col = uEdge;
  col = mix(col, uMid, smoothstep(0.13 - ab, 0.13 + ab, b));
  col = mix(col, uBright, smoothstep(0.33 - ab, 0.33 + ab, b));
  col = mix(col, uCore, smoothstep(0.58 - ab, 0.58 + ab, b) * (1.0 - 0.65 * u));
  // a glow round it (added), brighter near its root
  float glow = exp(min(edge, 0.0) * 6.0) * (1.0 - k) * 0.4 * (1.0 - u) * vHot;
  col = mix(col, uHaze, vHaze * 0.35);
  gl_FragColor = vec4(col * k + uGlow * glow * (1.0 - vHaze * 0.6), k) * vFade;
}`;

const rgb = h => new THREE.Vector3(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

// how many burn at once; points along one; how long one burns (s), how tall (m), how wide (half, m); how much of it shows;
// none on its head (one rising off it read as a horn), so far back from its snout (m); its bands (no white heart: a
// ghost of a fire)
export const SPIRIT_FIRE = { wisps: 30, K: 9, life: [1.3, 2.4], tall: [2.0, 3.6], wide: [0.34, 0.58], show: 0.62, behind: 7.5,
  bands: { core: '#9dffc6', bright: '#4cf097', mid: '#1fc46c', edge: '#0b7a40', glow: '#2dff8a' } };

// (its own dice: the same flames every time it wakes)
function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function createSpiritFire({ form, fog = null } = {}) {
  const F = form.face;
  if (!F || !F.surface) throw new Error('serpent-spirit-fire: its form has no body to burn on');
  const C = SPIRIT_FIRE, NW = C.wisps, K = C.K, rnd = dice(911);
  const haze = fog ? (fog.colour.isVector3 ? fog.colour.clone() : new THREE.Vector3(fog.colour[0], fog.colour[1], fog.colour[2])) : new THREE.Vector3(0.6, 0.7, 0.6);
  const NV = NW * K * 2, geo = new THREE.BufferGeometry();
  const dyn = (k) => { const a = new THREE.BufferAttribute(new Float32Array(NV * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const P = dyn(3), D = dyn(3), Wd = dyn(1), H = dyn(1), Fd = dyn(1);
  const U = new Float32Array(NV), Sd = new Float32Array(NV), Seed = new Float32Array(NV), idx = [];
  for (let r = 0; r < NW; r++) {
    for (let k = 0; k < K; k++) for (let s = 0; s < 2; s++) { const v = (r * K + k) * 2 + s; U[v] = k / (K - 1); Sd[v] = s ? 1 : -1; Seed[v] = r * 3.17 + 0.5; }
    for (let k = 0; k < K - 1; k++) { const a = (r * K + k) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  geo.setAttribute('position', P); geo.setAttribute('aDir', D); geo.setAttribute('aW', Wd); geo.setAttribute('aHot', H); geo.setAttribute('aFade', Fd);
  geo.setAttribute('aU', new THREE.BufferAttribute(U, 1)); geo.setAttribute('aSide', new THREE.BufferAttribute(Sd, 1)); geo.setAttribute('aSeed', new THREE.BufferAttribute(Seed, 1));
  geo.setIndex(idx);
  const uTime = { value: 0 };
  const B = C.bands;
  const uniforms = { uCore: { value: rgb(B.core) }, uBright: { value: rgb(B.bright) }, uMid: { value: rgb(B.mid) }, uEdge: { value: rgb(B.edge) },
    uGlow: { value: rgb(B.glow) }, uTime, uHaze: { value: haze }, uFogD: { value: fog ? fog.density : 0 }, uFront: { value: 0.25 }, uRag: { value: 1 } };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: FIRE_VS, fragmentShader: FIRE_FS, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  mesh.frustumCulled = false; mesh.renderOrder = 3;

  // each wisp: where it burns (s along it, a round it), how old, how long it lasts, how tall and wide; its points
  const W = Array.from({ length: NW }, () => ({ s: 0, a: 0, age: 0, life: 0, tall: 0, wide: 0, on: false, P: new Float64Array(K * 3), ready: false }));
  const kindle = (w, age = 0) => {
    w.s = mix(0.03, 1 - C.behind / form.length, rnd()); w.a = (rnd() * 2 - 1) * 0.62 * Math.PI;
    w.life = mix(C.life[0], C.life[1], rnd()); w.age = age * w.life; w.tall = mix(C.tall[0], C.tall[1], rnd()); w.wide = mix(C.wide[0], C.wide[1], rnd());
    w.on = form.grownAt(w.s) > 0.8; w.ready = false;
  };
  W.forEach((w) => kindle(w, rnd()));                                  // (already burning, each at its own age)
  const root = [0, 0, 0], nrm = [0, 0, 0], fr = { C: [0, 0, 0], T: [0, 0, 0], U: [0, 0, 0], B: [0, 0, 0] };
  let time = 0;
  const fire = {
    object: mesh,
    update(dt) {
      time += dt; uTime.value = time;
      const awake = form.grownAt(form.sA * 0.5) > 0.01 || F.shown > 0.01;
      mesh.visible = awake;
      if (!awake) { W.forEach((w) => { w.ready = false; }); return; }
      const glow = Math.min(1.6, form.glowK ?? 1);
      const A = P.array, Dd = D.array, Wa = Wd.array, Ha = H.array, Fa = Fd.array;
      W.forEach((w, r) => {
        w.age += dt;
        if (w.age >= w.life) kindle(w);
        if (!w.on && form.grownAt(w.s) > 0.8) w.on = true;
        const q = w.age / w.life, x = (1 - w.s) * form.length;
        // it grows up off the body, burns, lifts off and goes out
        const up = smooth(0, 0.22, q), out = 1 - smooth(0.62, 1, q), lift = 1.6 * smooth(0.55, 1, q);
        F.surface(x, w.a, 1.0, root, nrm);
        F.frame(x, fr);
        root[0] += nrm[0] * 0.15; root[1] += nrm[1] * 0.15 + lift; root[2] += nrm[2] * 0.15;
        const tall = w.tall * (0.35 + 0.65 * up) * (0.9 + 0.2 * glow), seg = tall / (K - 1);
        const Q = w.P, jump = w.ready && Math.hypot(root[0] - Q[0], root[1] - Q[1], root[2] - Q[2]) > 4;
        Q[0] = root[0]; Q[1] = root[1]; Q[2] = root[2];
        for (let k = 1; k < K; k++) {
          const u = k / (K - 1);
          // up off the body, curling round it as it rises (along it and across), licking
          const curl = Math.sin(time * 2.3 + r * 1.9 + u * 3.1) * 0.55 * u, lick = Math.sin(time * 4.1 + r * 2.7 + k * 0.8) * 0.18 * u;
          const d = norm3([nrm[0] * 0.55 + fr.T[0] * curl + fr.B[0] * lick, nrm[1] * 0.55 + 1 + 0.3 * u + fr.T[1] * curl + fr.B[1] * lick, nrm[2] * 0.55 + fr.T[2] * curl + fr.B[2] * lick]);
          const a = !w.ready || jump ? 1 : 1 - Math.exp(-dt * (30 - 22 * u));
          Q[k * 3] += (Q[(k - 1) * 3] + d[0] * seg - Q[k * 3]) * a; Q[k * 3 + 1] += (Q[(k - 1) * 3 + 1] + d[1] * seg - Q[k * 3 + 1]) * a; Q[k * 3 + 2] += (Q[(k - 1) * 3 + 2] + d[2] * seg - Q[k * 3 + 2]) * a;
        }
        w.ready = true;
        const fade = w.on ? C.show * up * out : 0, wide = w.wide * (0.5 + 0.5 * up) * (0.9 + 0.15 * glow);
        for (let k = 0; k < K; k++) {
          const a = Math.max(0, k - 1), b = Math.min(K - 1, k + 1);
          const tg = norm3([Q[b * 3] - Q[a * 3], Q[b * 3 + 1] - Q[a * 3 + 1], Q[b * 3 + 2] - Q[a * 3 + 2]]);
          for (let s = 0; s < 2; s++) {
            const v = (r * K + k) * 2 + s;
            A[v * 3] = Q[k * 3]; A[v * 3 + 1] = Q[k * 3 + 1]; A[v * 3 + 2] = Q[k * 3 + 2];
            Dd[v * 3] = tg[0]; Dd[v * 3 + 1] = tg[1]; Dd[v * 3 + 2] = tg[2];
            Wa[v] = fade > 0.005 ? wide * (1 - 0.3 * k / (K - 1)) : 0; Ha[v] = 0.7 * glow; Fa[v] = fade;
          }
        }
      });
      P.needsUpdate = D.needsUpdate = Wd.needsUpdate = H.needsUpdate = Fd.needsUpdate = true;
    },
  };
  return fire;
}
