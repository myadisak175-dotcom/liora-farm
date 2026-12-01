/* ==========================================================================
   serpent-mane.js  —  the leaf serpent's whiskers and mane (1 Dec 2026; the user, with her pictures of dark sea dragons,
   streamers off their heads and down their necks: "แนวๆ นี้อะ พอ ทำได้ไหม"; asked, she chose "หนวดกับแผงคอพลิ้ว" with the
   rest). One job: strands hanging off its head and neck, flowing after it.

     const mane = createSerpentMane({ form, fog })   form: the coil (form.face.surface: where a strand's root is on its
                                                     body this frame; form.grownAt: how much of it is there); fog: the
                                                     room's { colour, density }, as its leaves'
     mane.object        add it (meadow-serpent.js puts it in the swarm's object: shown, hidden and warmed with it)
     mane.update(dt)    every frame, after the swarm's

   ITS STRANDS (STRANDS): a long whisker from each side of its snout, back and out along its head; two frills behind
   each eye; and its mane, two rows down each side of its crest from behind its head along its neck, longest behind its
   head. Each is a line of points from its root: each point follows the one before it a little late, the tip latest, so
   the strand trails as the head turns and swings; it streams the way it lies (back along the body and out from it, a
   little up or level: hanging down they read as legs), its tip sagging a little, a wave running out along it. Drawn as one ribbon each, turned to the camera, tapering to a
   point: dark as its scales, its last third glowing green (the glow of its belly and its spikes' tips). It grows out as
   the body under it is made (its neck pouring down, its head made at its end) and is gone while it sleeps.
   ========================================================================== */
import * as THREE from 'three';
import { SWARM_SCALES } from './leaf-swarm.js';

const rgb = h => new THREE.Vector3(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// a strand: x m back from its snout, round from its top (rad; as its leaves'), its length (m), its half width at its root
// (m), how it hangs [back along it, out from it, down], how much it waves, its own dice
// (they stream back along it, as a sea dragon's do in her pictures, never hanging down: hung, they read as legs)
const STRANDS = [];
for (const side of [1, -1]) {
  STRANDS.push({ x: 0.9, a: side * 1.55, len: 7.0, w: 0.15, hang: [1.0, 0.5, -0.12], wave: 0.55, seed: side * 1.3 });        // whisker
  STRANDS.push({ x: 4.5, a: side * 1.35, len: 4.6, w: 0.24, hang: [1.0, 0.8, 0.0], wave: 0.6, seed: side * 4.1 });           // frills
  STRANDS.push({ x: 5.2, a: side * 1.05, len: 4.2, w: 0.22, hang: [1.0, 0.7, -0.05], wave: 0.6, seed: side * 5.3 });
  for (let i = 0; i < 18; i++) {                                                                                         // mane
    const q = i / 17;
    STRANDS.push({ x: mix(5.8, 17.2, q) + (i & 1) * 0.2, a: side * (i & 1 ? 0.62 : 0.4), len: mix(4.4, 2.6, q) * (i & 1 ? 0.8 : 1), w: mix(0.2, 0.13, q), hang: [1.0, 0.6, -0.05], wave: 0.7, seed: side * 7 + i * 1.7 });
  }
}
const K = 12;                                         // points along a strand

const HAZE_V = /* glsl */`
uniform float uFogD;
varying float vHaze;`;
const MANE_VS = /* glsl */`
${HAZE_V}
attribute vec3 aDir;                 // the way along it there
attribute float aW;                  // its half width there (m)
attribute float aU;                  // along it 0 (its root) .. 1 (its tip)
attribute float aSide;               // -1 / 1
varying vec2 vUv;
void main() {
  vec3 toCam = normalize(cameraPosition - position);
  vec3 sv = cross(aDir, toCam);
  float l = length(sv);
  sv = l > 1e-3 ? sv / l : vec3(0.0, 1.0, 0.0);
  vec4 mv = viewMatrix * vec4(position + sv * aSide * aW + toCam * 0.03, 1.0);
  vUv = vec2(aU, aSide);
  vHaze = clamp(1.0 - exp(-length(mv.xyz) * uFogD), 0.0, 0.88);
  gl_Position = projectionMatrix * mv;
}`;
const MANE_FS = /* glsl */`
uniform vec3 uDark, uLight, uG0, uG1, uHaze;
uniform float uGlow;
varying vec2 vUv;
varying float vHaze;
float band(float e, float v) { float a = fwidth(v) + 1e-4; return smoothstep(e - a, e + a, v); }
void main() {
  float u = vUv.x, v = vUv.y;
  // dark at its root, a tone lighter along it (so it reads against its dark body), its last third glowing green
  vec3 col = mix(uDark, uLight, band(0.3, u));
  float g = band(0.64, u) * min(uGlow, 1.3);
  col = mix(col, mix(uG0, uG1, band(0.86, u)), g);
  gl_FragColor = vec4(mix(col, uHaze, vHaze * (1.0 - 0.55 * g)), 1.0);
}`;

const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function createSerpentMane({ form, fog = null } = {}) {
  const F = form.face;
  if (!F || !F.surface) throw new Error('serpent-mane: its form has no body to hang strands from');
  const haze = fog ? (fog.colour.isVector3 ? fog.colour.clone() : new THREE.Vector3(fog.colour[0], fog.colour[1], fog.colour[2])) : new THREE.Vector3(0.6, 0.7, 0.6);
  const SC = SWARM_SCALES.spirit;
  const NS = STRANDS.length, NV = NS * K * 2;
  const geo = new THREE.BufferGeometry();
  const dyn = (k) => { const a = new THREE.BufferAttribute(new Float32Array(NV * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const P = dyn(3), D = dyn(3), Wd = dyn(1);
  const U = new Float32Array(NV), Sd = new Float32Array(NV), idx = [];
  for (let r = 0; r < NS; r++) {
    for (let k = 0; k < K; k++) for (let s = 0; s < 2; s++) { const v = (r * K + k) * 2 + s; U[v] = k / (K - 1); Sd[v] = s ? 1 : -1; }
    for (let k = 0; k < K - 1; k++) { const a = (r * K + k) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  geo.setAttribute('position', P); geo.setAttribute('aDir', D); geo.setAttribute('aW', Wd);
  geo.setAttribute('aU', new THREE.BufferAttribute(U, 1)); geo.setAttribute('aSide', new THREE.BufferAttribute(Sd, 1));
  geo.setIndex(idx);
  const uniforms = { uDark: { value: rgb(SC.scale[1]) }, uLight: { value: rgb(SC.scale[3]) }, uG0: { value: rgb(SC.glow[0]) }, uG1: { value: rgb(SC.glow[1]) },
    uGlow: { value: 1 }, uHaze: { value: haze }, uFogD: { value: fog ? fog.density : 0 } };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: MANE_VS, fragmentShader: MANE_FS, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;

  const chains = STRANDS.map(() => ({ P: new Float64Array(K * 3), ready: false, last: [0, 0, 0] }));
  const root = [0, 0, 0], nrm = [0, 0, 0], fr = { C: [0, 0, 0], T: [0, 0, 0], U: [0, 0, 0], B: [0, 0, 0] };
  let time = 0;
  const mane = {
    object: mesh,
    update(dt) {
      time += dt;
      const shown = F.shown;
      mesh.visible = shown > 0.01 || form.grownAt(1 - 6 / form.length) > 0.01;
      if (!mesh.visible) { chains.forEach((c) => { c.ready = false; }); return; }
      uniforms.uGlow.value = form.glowK ?? 1;
      const A = P.array, Dd = D.array, Wa = Wd.array;
      STRANDS.forEach((st, r) => {
        const ch = chains[r], Q = ch.P;
        // how much of it there is: grown out as the body under it is made
        const grow = st.x < 6 ? shown : form.grownAt(1 - st.x / form.length);
        F.surface(st.x, st.a, 0.98, root, nrm);
        F.frame(st.x, fr);
        const T = fr.T, h = st.hang;
        const rest = norm3([-T[0] * h[0] + nrm[0] * h[1], -T[1] * h[0] + nrm[1] * h[1] - h[2], -T[2] * h[0] + nrm[2] * h[1]]);
        const side = norm3(cross3(rest, nrm));
        const len = st.len * Math.max(0.02, grow), seg = len / (K - 1);
        const jump = Math.hypot(root[0] - ch.last[0], root[1] - ch.last[1], root[2] - ch.last[2]) > 5;
        ch.last = root.slice();
        Q[0] = root[0]; Q[1] = root[1]; Q[2] = root[2];
        for (let k = 1; k < K; k++) {
          const u = k / (K - 1);
          // its way there: as it streams, a wave running out along it from its root (side to side, and up and down at
          // its own pace), its tip sagging a little
          const wv = st.wave * u * Math.sin(time * 2.1 - k * 0.85 + st.seed), wu = 0.55 * st.wave * u * Math.sin(time * 1.6 - k * 0.7 + st.seed * 1.7);
          const d = norm3([rest[0] + side[0] * wv + nrm[0] * wu, rest[1] - 0.15 * u + side[1] * wv + nrm[1] * wu, rest[2] + side[2] * wv + nrm[2] * wu]);
          const px = Q[(k - 1) * 3], py = Q[(k - 1) * 3 + 1], pz = Q[(k - 1) * 3 + 2];
          const a = !ch.ready || jump ? 1 : 1 - Math.exp(-dt * (26 - 18 * u));
          let x = Q[k * 3] + (px + d[0] * seg - Q[k * 3]) * a, y = Q[k * 3 + 1] + (py + d[1] * seg - Q[k * 3 + 1]) * a, z = Q[k * 3 + 2] + (pz + d[2] * seg - Q[k * 3 + 2]) * a;
          // (as long as it is: each point its own length on from the last)
          const l = Math.hypot(x - px, y - py, z - pz) || 1;
          Q[k * 3] = px + (x - px) / l * seg; Q[k * 3 + 1] = py + (y - py) / l * seg; Q[k * 3 + 2] = pz + (z - pz) / l * seg;
        }
        ch.ready = true;
        for (let k = 0; k < K; k++) {
          const a = Math.max(0, k - 1), b = Math.min(K - 1, k + 1);
          const tg = norm3([Q[b * 3] - Q[a * 3], Q[b * 3 + 1] - Q[a * 3 + 1], Q[b * 3 + 2] - Q[a * 3 + 2]]);
          const w = st.w * Math.max(0.02, grow) * Math.pow(1 - k / (K - 1), 0.7) * smooth(-0.4, 0.3, k / (K - 1));
          for (let s = 0; s < 2; s++) {
            const v = (r * K + k) * 2 + s;
            A[v * 3] = Q[k * 3]; A[v * 3 + 1] = Q[k * 3 + 1]; A[v * 3 + 2] = Q[k * 3 + 2];
            Dd[v * 3] = tg[0]; Dd[v * 3 + 1] = tg[1]; Dd[v * 3 + 2] = tg[2];
            Wa[v] = grow > 0.01 ? w : 0;
          }
        }
      });
      P.needsUpdate = D.needsUpdate = Wd.needsUpdate = true;
    },
  };
  return mane;
}
