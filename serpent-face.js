/* ==========================================================================
   serpent-face.js  —  the leaf serpent's face: what is drawn over its leaves (1 Dec 2026; the user, of its head seen
   from the hill, its mouth circled and fire drawn out of its eyes: "ปรับ design หน้าตา กับ ปาก ของงู ดีไหม ปาก มัน กลมอะ
   แล้ว ก็ ตา อยาก ทำ เป็น แบบ เปลวไฟ อนิมะอะ"; asked, she chose a wide mouth with fangs, and the fire gold, orange and red).
   Its head, its brows and its lips are its leaves' (leaf-swarm-coil.js, its form.face says where they are this frame).
   One job: its eyes of fire, the glowing inside of its mouth, its fangs.

     const face = createSerpentFace({ form, fog, sun })   form: the coil (form.face); fog: { colour, density } (the room's,
                                                         as the leaves'); sun (Vector3): the way the room's light comes from
     face.object        add it (meadow-serpent.js puts it in the swarm's object: shown, hidden and warmed with it)
     face.update(dt)    every frame, after the swarm's

   ITS EYES: each a glaring almond of white-mint fire with a snake's slit in it, its lid low and flat, slanted along the
   way its fire streams (from in front an angry V). Out of its outer corner its fire streams back, out and up (two
   tongues to an eye): anime flames, flat bands from white-mint down its middle through bright green and green to deep
   green at its edge, licking outward, breaking into tongues at its end. Each point of a tongue follows the one before it
   a little late, so it trails when the head turns; it flares as it rears and roars, and when its hood spreads.
   ITS MOUTH: its roof and its floor, moving with its jaws, glowing green through its lips when shut; open, deep green at
   its lips, green, white-mint down its throat (her picture: a dark dragon's mouth glowing green).
   ITS FANGS: a great pair hanging from the front of its upper jaw over its lower lip, a pair from its lower jaw, a row
   of small ones along each; bone white, lit by the room's light and, at their roots, by the glow in its mouth.
   (It was gold, orange and red, 1 Dec 2026, until she sent her pictures of dark dragons glowing green the same evening.)
   FIRE_VS and FIRE_FS are the game's anime flame for this serpent: serpent-spirit-fire.js draws its spirit fire with them.
   ========================================================================== */
import * as THREE from 'three';

const rgb = h => new THREE.Vector3(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

// its fire: green (her choice, with her pictures of dark dragons glowing green: "เปลวไฟเขียว"; it was gold, orange and red):
// white-mint down its middle, bright green, green, deep green at its edge; the glow round it; an eye's slit
export const FACE_FIRE = { core: '#effff5', bright: '#a4ffc8', mid: '#3fe08a', edge: '#0e9a52', glow: '#2dff8a', slit: '#032a16' };
// the inside of its mouth, coolest to hottest
const EMBERS = ['#04170e', '#0a3a22', '#12753f', '#2ccf70', '#a0ffc4', '#effff5'];
const DEEP = ['#14281d', '#0c1a13'];                 // (the shade among its scales, its floor's and its roof's: their outsides, seen through its leaves)
const IVORY = ['#f2f0e4', '#a5a998'];                 // its fangs: lit, in shade
// its eyes' fire: two tongues to an eye; len, half width (m), how much more it rises, its own dice
const TONGUES = [{ len: 4.4, w: 0.8, up: -0.02, seed: 0.0 }, { len: 2.8, w: 0.52, up: 0.22, seed: 3.7 }];
const K = 12;                                         // points along a tongue
// its fangs (each on both sides): m back from its snout, how far out (of its mouth's half width), its jaw (+1 top, -1
// bottom), length, thickness (m), how far its tip leans back (rad), how far out. The great pair at the corners of its
// upper lip, hanging outside its lower jaw (seen shut too); the rest inside its lips
const FANGS = [
  [0.7, 1.0, 1, 1.35, 0.27, 0.24, 0.2], [1.2, 0.72, -1, 0.8, 0.22, 0.3, 0.1],
  [1.35, 0.9, 1, 0.5, 0.16, 0.22, 0.06], [2.0, 0.92, 1, 0.44, 0.15, 0.22, 0.05], [2.65, 0.93, 1, 0.38, 0.14, 0.22, 0.04], [3.3, 0.93, 1, 0.32, 0.13, 0.22, 0.03],
  [1.85, 0.9, -1, 0.38, 0.14, 0.25, 0.05], [2.55, 0.92, -1, 0.34, 0.13, 0.25, 0.04], [3.25, 0.92, -1, 0.3, 0.12, 0.25, 0.03],
];
const NJ = 16, NI = 12;                               // its mouth's roof and floor: along it, across it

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

// ---- its eyes: a quad each, laid along the way its fire streams as seen from here
const EYE_VS = /* glsl */`
${HAZE_V}
attribute vec3 aCenter;              // its middle
attribute vec3 aDir;                 // the way its fire streams (its outer corner)
attribute float aOpen;
varying vec2 vQ;
varying float vOpen;
void main() {
  vec4 mv = viewMatrix * vec4(aCenter, 1.0);
  vec2 e = (viewMatrix * vec4(aDir, 0.0)).xy;
  float le = length(e);
  e = le > 0.12 ? e / le : vec2(1.0, 0.0);
  vec2 f = vec2(-e.y, e.x);
  if (f.y < 0.0) f = -f;                                             // (its lid up)
  mv.xyz += normalize(-mv.xyz) * 0.6;                                // (in front of the leaves round it)
  vQ = position.xy * vec2(1.25, 0.8);                                // (metres: along it, across)
  mv.xy += e * vQ.x + f * vQ.y;
  vOpen = aOpen;
  ${HAZE_AT}
  gl_Position = projectionMatrix * mv;
}`;
const EYE_FS = /* glsl */`
uniform vec3 uCore, uBright, uMid, uEdge, uSlit, uGlow, uHaze;
varying vec2 vQ;
varying float vOpen;
varying float vHaze;
void main() {
  float open = clamp(vOpen, 0.0, 1.5), o = min(open, 1.15);
  // a glaring almond: its lid low and flat, its lower edge round, its outer corner drawn out to a point
  float L = 0.78, x = vQ.x / L, s = max(0.0, 1.0 - x * x);
  float top = 0.16 * pow(s, 0.45) * o, bot = -0.27 * pow(s, 0.85) * o;
  float y = vQ.y + 0.06 * x;
  float inside = min(top - y, y - bot);                              // (m inside its edge)
  float aa = fwidth(inside) + 1e-4;
  float k = smoothstep(-aa, aa, inside) * step(0.02, open);
  vec3 col = mix(uEdge, uMid, smoothstep(0.012 - aa, 0.012 + aa, inside));
  col = mix(col, uBright, smoothstep(0.04 - aa, 0.04 + aa, inside));
  col = mix(col, uCore, smoothstep(0.08 - aa, 0.08 + aa, inside) * (1.0 - 0.5 * abs(x)));
  // a snake's slit, upright in it
  float sl = abs(vQ.x + 0.05) - 0.045 * smoothstep(0.0, 0.22, inside + 0.05);
  col = mix(col, uSlit, (1.0 - smoothstep(-0.006, 0.006, sl)) * smoothstep(0.03, 0.07, inside));
  // its glow round it (added)
  float d = length(vQ * vec2(0.75, 1.45));
  vec3 glow = uGlow * exp(-d * 3.0) * 0.5 * o;
  col = mix(col, uHaze, vHaze * 0.35);
  gl_FragColor = vec4(col * k + glow * (1.0 - k) * (1.0 - vHaze * 0.6), k);
}`;

// ---- its eyes' fire: a strip along each tongue's points, turned to face the camera (aFade: how much of it shows, 1)
export const FIRE_VS = /* glsl */`
${HAZE_V}
uniform float uFront;                // (m it is drawn toward the camera: in front of the leaves it streams past)
attribute vec3 aDir;                 // the way along it there
attribute float aW;                  // its half width there (m)
attribute float aU;                  // along it 0 (its eye) .. 1 (its end)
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
uniform float uTime;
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
  // its body: pinched where it leaves the eye, full, narrowing to its end; its edge licking outward along it, breaking
  // into tongues toward its end
  float w = (0.5 + 0.5 * smoothstep(0.0, 0.16, u)) * (1.0 - u * 0.9);
  float edge = w - abs(v) + (n - 0.5) * (0.3 + 0.55 * u);
  edge -= smoothstep(0.38, 1.0, u) * m * 0.62;
  float aa = fwidth(edge) + 1e-4;
  float k = smoothstep(-aa, aa, edge);
  float b = edge / max(w, 0.08), ab = fwidth(b) + 1e-4;
  vec3 col = uEdge;
  col = mix(col, uMid, smoothstep(0.13 - ab, 0.13 + ab, b));
  col = mix(col, uBright, smoothstep(0.33 - ab, 0.33 + ab, b));
  col = mix(col, uCore, smoothstep(0.58 - ab, 0.58 + ab, b) * (1.0 - 0.65 * u));
  // a glow round it (added), brighter near its eye
  float glow = exp(min(edge, 0.0) * 6.0) * (1.0 - k) * 0.4 * (1.0 - u) * vHot;
  col = mix(col, uHaze, vHaze * 0.35);
  gl_FragColor = vec4(col * k + uGlow * glow * (1.0 - vHaze * 0.6), k) * vFade;
}`;

// ---- the inside of its mouth: embers
const MOUTH_VS = /* glsl */`
${HAZE_V}
attribute vec2 aQ;                   // along it 0 (its lips' front) .. 1 (its throat); across -1..1
attribute float aJaw;                // 1 its roof, -1 its floor
varying vec2 vQ;
varying float vJaw;
void main() {
  vec4 mv = viewMatrix * vec4(position, 1.0);
  vQ = aQ; vJaw = aJaw;
  ${HAZE_AT}
  gl_Position = projectionMatrix * mv;
}`;
const MOUTH_FS = /* glsl */`
uniform float uOpen, uTime, uShow;
uniform vec3 uM0, uM1, uM2, uM3, uM4, uM5, uDeep, uDeep2, uHaze;
varying vec2 vQ;
varying float vJaw;
varying float vHaze;
${NOISE}
void main() {
  // (its roof's inside is its back face, its floor's its front: the other side is what shows through its leaves)
  bool inside = vJaw < 0.0 ? gl_FrontFacing : !gl_FrontFacing;
  if (!inside) {
    float dap = noise(vec2(vQ.x * 14.0, vQ.y * 5.0 + vJaw * 7.0));
    gl_FragColor = vec4(mix((vJaw < 0.0 ? uDeep : uDeep2) * (0.82 + 0.3 * dap), uHaze, vHaze), 1.0);
    return;
  }
  float q = vQ.x, t = vQ.y, at = abs(t), open = smoothstep(0.08, 0.6, uOpen);
  float n = noise(vec2(q * 6.0 - uTime * 1.8, t * 2.5 + vJaw * 4.0));
  // shut: embers all along (what shows through its lips); open: a deep red mouth, its fire deep down its throat
  float heat = mix(0.6 + 0.22 * q, 0.2 + 0.95 * pow(q, 2.0) * (1.0 - 0.45 * at), open);
  if (vJaw < 0.0) {
    // its tongue down the middle of its floor, a groove along it, a gutter either side
    heat += open * (0.08 * (1.0 - smoothstep(0.34, 0.48, at)) - 0.12 * (1.0 - smoothstep(0.0, 0.05, at)) - 0.1 * smoothstep(0.44, 0.54, at) * (1.0 - smoothstep(0.6, 0.74, at)));
  } else {
    heat -= open * 0.13 * step(0.55, fract(q * 7.0)) * (1.0 - q) + 0.04;      // (ridges across its roof)
  }
  heat -= open * 0.12 * smoothstep(0.82, 0.95, at);                             // (its gums darker)
  heat += (n - 0.5) * 0.14;
  heat *= uShow;
  vec3 col = heat < 0.2 ? uM0 : heat < 0.38 ? uM1 : heat < 0.56 ? uM2 : heat < 0.74 ? uM3 : heat < 0.9 ? uM4 : uM5;
  gl_FragColor = vec4(mix(col, uHaze, vHaze * 0.6), 1.0);
}`;

// ---- its fangs
const FANG_VS = /* glsl */`
${HAZE_V}
attribute vec3 aNormal;
attribute float aTip;                // 0 at its root .. 1 at its tip
varying vec3 vN;
varying float vTip;
void main() {
  vec4 mv = viewMatrix * vec4(position, 1.0);
  vN = aNormal; vTip = aTip;
  ${HAZE_AT}
  gl_Position = projectionMatrix * mv;
}`;
const FANG_FS = /* glsl */`
uniform vec3 uSun, uLit, uShade, uWarm, uHaze;
uniform float uOpen;
varying vec3 vN;
varying float vTip;
varying float vHaze;
void main() {
  float l = dot(normalize(vN), uSun);
  vec3 col = l > 0.0 ? uLit : uShade;
  col = mix(col, uLit * 1.04, smoothstep(0.8, 0.97, vTip) * 0.6);          // (its tip catching the light)
  col = mix(col, uWarm, (0.12 + 0.4 * uOpen) * pow(1.0 - vTip, 1.5) * 0.75); // (the fire in its mouth on its root)
  gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
}`;

// one fang, its root at 0 and its tip at 1 along y, a metre thick at its root, curving back (+z) toward its tip
function fangUnit() {
  const RINGS = [0, 0.22, 0.44, 0.64, 0.8, 0.92], M = 7, pos = [], nor = [], tip = [];
  for (const y of RINGS) {
    const r = Math.pow(1 - y, 0.75) * 0.5;
    for (let j = 0; j < M; j++) {
      const a = j / M * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
      pos.push(cx * r, y, cz * r + 0.25 * y * y);
      const n = [cx, 0.35, cz], l = Math.hypot(...n);
      nor.push(n[0] / l, n[1] / l, n[2] / l); tip.push(y);
    }
  }
  pos.push(0, 1, 0.25); nor.push(0, 1, 0); tip.push(1);
  const idx = [], R = RINGS.length, T = R * M;
  for (let r = 0; r < R - 1; r++) for (let j = 0; j < M; j++) {
    const a = r * M + j, b = r * M + (j + 1) % M, c = a + M, d = b + M;
    idx.push(a, c, b, b, c, d);
  }
  for (let j = 0; j < M; j++) idx.push((R - 1) * M + j, T, (R - 1) * M + (j + 1) % M);
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), tip: new Float32Array(tip), idx, n: T + 1 };
}

const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createSerpentFace({ form, fog = null, sun = new THREE.Vector3(0.3, 0.88, -0.37) } = {}) {
  const F = form.face;
  if (!F) throw new Error('serpent-face: its form has no face');
  const haze = fog ? (fog.colour.isVector3 ? fog.colour.clone() : new THREE.Vector3(fog.colour[0], fog.colour[1], fog.colour[2])) : new THREE.Vector3(0.6, 0.7, 0.6);
  const fogD = { value: fog ? fog.density : 0 }, uHaze = { value: haze }, uTime = { value: 0 };
  const fire = { uCore: { value: rgb(FACE_FIRE.core) }, uBright: { value: rgb(FACE_FIRE.bright) }, uMid: { value: rgb(FACE_FIRE.mid) }, uEdge: { value: rgb(FACE_FIRE.edge) }, uGlow: { value: rgb(FACE_FIRE.glow) } };
  const glowing = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const dyn = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };

  // ---- its eyes
  const eyeGeo = new THREE.BufferGeometry();
  eyeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  const eC = dyn(8, 3), eD = dyn(8, 3), eO = dyn(8, 1);
  eyeGeo.setAttribute('aCenter', eC); eyeGeo.setAttribute('aDir', eD); eyeGeo.setAttribute('aOpen', eO);
  eyeGeo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const eyes = new THREE.Mesh(eyeGeo, new THREE.ShaderMaterial({ uniforms: { ...fire, uSlit: { value: rgb(FACE_FIRE.slit) }, uHaze, uFogD: fogD }, vertexShader: EYE_VS, fragmentShader: EYE_FS, ...glowing }));
  eyes.frustumCulled = false; eyes.renderOrder = 4;

  // ---- its eyes' fire: two tongues to an eye
  const NT = 2 * TONGUES.length, fireGeo = new THREE.BufferGeometry();
  const fP = dyn(NT * K * 2, 3), fD = dyn(NT * K * 2, 3), fW = dyn(NT * K * 2, 1), fH = dyn(NT * K * 2, 1);
  const fU = new Float32Array(NT * K * 2), fS = new Float32Array(NT * K * 2), fSeed = new Float32Array(NT * K * 2), fIdx = [], fF = new Float32Array(NT * K * 2).fill(1);
  for (let r = 0; r < NT; r++) {
    for (let k = 0; k < K; k++) for (let s = 0; s < 2; s++) { const v = (r * K + k) * 2 + s; fU[v] = k / (K - 1); fS[v] = s ? 1 : -1; fSeed[v] = TONGUES[r % TONGUES.length].seed + (r >= TONGUES.length ? 11.3 : 0); }
    for (let k = 0; k < K - 1; k++) { const a = (r * K + k) * 2; fIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  fireGeo.setAttribute('position', fP); fireGeo.setAttribute('aDir', fD); fireGeo.setAttribute('aW', fW); fireGeo.setAttribute('aHot', fH);
  fireGeo.setAttribute('aU', new THREE.BufferAttribute(fU, 1)); fireGeo.setAttribute('aSide', new THREE.BufferAttribute(fS, 1)); fireGeo.setAttribute('aSeed', new THREE.BufferAttribute(fSeed, 1));
  fireGeo.setAttribute('aFade', new THREE.BufferAttribute(fF, 1));
  fireGeo.setIndex(fIdx);
  const fireMesh = new THREE.Mesh(fireGeo, new THREE.ShaderMaterial({ uniforms: { ...fire, uTime, uHaze, uFogD: fogD, uFront: { value: 0.45 } }, vertexShader: FIRE_VS, fragmentShader: FIRE_FS, side: THREE.DoubleSide, ...glowing }));
  fireMesh.frustumCulled = false; fireMesh.renderOrder = 3;
  const chains = Array.from({ length: NT }, () => ({ P: new Float64Array(K * 3), ready: false, last: [0, 0, 0] }));

  // ---- the inside of its mouth: its roof and its floor
  const NV = (NJ + 1) * (NI + 1), mouthGeo = new THREE.BufferGeometry(), mP = dyn(2 * NV, 3);
  const mQ = new Float32Array(2 * NV * 2), mJ = new Float32Array(2 * NV), mIdx = [];
  for (let sf = 0; sf < 2; sf++) {
    for (let j = 0; j <= NJ; j++) for (let i = 0; i <= NI; i++) { const v = sf * NV + j * (NI + 1) + i; mQ[v * 2] = j / NJ; mQ[v * 2 + 1] = -1 + 2 * i / NI; mJ[v] = sf ? -1 : 1; }
    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) { const a = sf * NV + j * (NI + 1) + i, b = a + 1, c = a + NI + 1, d = c + 1; mIdx.push(a, c, b, b, c, d); }
  }
  mouthGeo.setAttribute('position', mP); mouthGeo.setAttribute('aQ', new THREE.BufferAttribute(mQ, 2)); mouthGeo.setAttribute('aJaw', new THREE.BufferAttribute(mJ, 1));
  mouthGeo.setIndex(mIdx);
  const mouthU = { uOpen: { value: 0 }, uTime, uShow: { value: 0 }, uHaze, uFogD: fogD };
  EMBERS.forEach((c, i) => { mouthU['uM' + i] = { value: rgb(c) }; });
  mouthU.uDeep = { value: rgb(DEEP[0]) }; mouthU.uDeep2 = { value: rgb(DEEP[1]) };
  const mouth = new THREE.Mesh(mouthGeo, new THREE.ShaderMaterial({ uniforms: mouthU, vertexShader: MOUTH_VS, fragmentShader: MOUTH_FS, side: THREE.DoubleSide }));
  mouth.frustumCulled = false;

  // ---- its fangs: one mesh, each fang laid where it is this frame
  const unit = fangUnit(), NF = FANGS.length * 2, fangGeo = new THREE.BufferGeometry();
  const gP = dyn(NF * unit.n, 3), gN = dyn(NF * unit.n, 3), gT = new Float32Array(NF * unit.n), gIdx = [];
  for (let f = 0; f < NF; f++) { gT.set(unit.tip, f * unit.n); for (const i of unit.idx) gIdx.push(f * unit.n + i); }
  fangGeo.setAttribute('position', gP); fangGeo.setAttribute('aNormal', gN); fangGeo.setAttribute('aTip', new THREE.BufferAttribute(gT, 1));
  fangGeo.setIndex(gIdx);
  const fangU = { uSun: { value: sun.clone().normalize() }, uLit: { value: rgb(IVORY[0]) }, uShade: { value: rgb(IVORY[1]) }, uWarm: { value: rgb(FACE_FIRE.mid) }, uOpen: { value: 0 }, uHaze, uFogD: fogD };
  const fangs = new THREE.Mesh(fangGeo, new THREE.ShaderMaterial({ uniforms: fangU, vertexShader: FANG_VS, fragmentShader: FANG_FS }));
  fangs.frustumCulled = false;

  const object = new THREE.Group();
  object.add(mouth, fangs, fireMesh, eyes);

  // ---- this frame
  const p = [0, 0, 0], q = [0, 0, 0], w3 = [0, 0, 0], fr = { C: [0, 0, 0], T: [0, 0, 0], U: [0, 0, 0], B: [0, 0, 0] };
  let time = 0;
  function layMouth() {
    const end = F.hinge + 0.45, ca = F.lip.ca, sa = F.lip.sa, A = mP.array;
    for (let sf = 0; sf < 2; sf++) {
      const jw = sf ? -1 : 1, h = sf ? -0.26 : 0.34;                        // (its roof arched up into its head, its floor down)
      for (let j = 0; j <= NJ; j++) {
        const x = 0.06 + (end - 0.06) * j / NJ, [ru, rb] = F.radii(x), taper = 1 - 0.82 * smooth(F.hinge - 1.6, end, x);
        const lipU = ca * ru * 0.9, half = sa * rb * (sf ? 0.72 : 0.78) * taper;
        for (let i = 0; i <= NI; i++) {
          const tt = -1 + 2 * i / NI;
          F.point(x, lipU + h * ru * (1 - tt * tt) * taper, tt * half, jw, p);
          A.set(p, (sf * NV + j * (NI + 1) + i) * 3);
        }
      }
    }
    mP.needsUpdate = true;
  }
  function layFangs(grow) {
    const A = gP.array, N = gN.array, ca = F.lip.ca, sa = F.lip.sa;
    let f = 0;
    for (const [x, out, jw, len, th, lean, splay] of FANGS) {
      const [ru, rb] = F.radii(x);
      F.frame(x, fr);
      for (const side of [1, -1]) {
        // its root just inside its lip, its way down (its top jaw's) or up, leaning back and out; turned with its jaw
        F.point(x, ca * ru * 0.9 + jw * 0.14, side * out * sa * rb * 0.9, jw, p);
        let Y = [0, 1, 2].map(c => -jw * fr.U[c] * Math.cos(lean) - fr.T[c] * Math.sin(lean) + side * fr.B[c] * Math.sin(splay));
        F.turn(norm3(Y), x, jw, w3); Y = w3.slice();
        F.turn([-fr.T[0], -fr.T[1], -fr.T[2]], x, jw, q);
        let Z = [q[0] - Y[0] * dot3(q, Y), q[1] - Y[1] * dot3(q, Y), q[2] - Y[2] * dot3(q, Y)];
        Z = norm3(Z);
        const X = cross3(Y, Z), L = len * grow, T = th * grow, o = f * unit.n;
        for (let v = 0; v < unit.n; v++) {
          const lx = unit.pos[v * 3], ly = unit.pos[v * 3 + 1], lz = unit.pos[v * 3 + 2];
          const nx = unit.nor[v * 3], ny = unit.nor[v * 3 + 1], nz = unit.nor[v * 3 + 2];
          for (let c = 0; c < 3; c++) {
            A[(o + v) * 3 + c] = p[c] + X[c] * lx * T + Y[c] * ly * L + Z[c] * lz * L;
            N[(o + v) * 3 + c] = X[c] * nx + Y[c] * ny + Z[c] * nz;
          }
        }
        f++;
      }
    }
    gP.needsUpdate = gN.needsUpdate = true;
  }
  function layEyes(dt) {
    const open = F.eyeOpen, flare = F.flare;
    F.eyes.forEach((e, i) => {
      for (let v = 0; v < 4; v++) { eC.array.set([e.at.x, e.at.y, e.at.z], (i * 4 + v) * 3); eD.array.set([e.dir.x, e.dir.y, e.dir.z], (i * 4 + v) * 3); eO.array[i * 4 + v] = open; }
    });
    eC.needsUpdate = eD.needsUpdate = eO.needsUpdate = true;
    // its fire: each tongue's points follow the one before them a little late (the tongue trails), bending up toward its end
    const grow = 0.3 + 0.7 * Math.min(1, open), hot = Math.min(1.3, open) * (0.8 + 0.45 * flare);
    let r = 0;
    for (const e of F.eyes) {
      const dir = [e.dir.x, e.dir.y, e.dir.z], A = [e.at.x + dir[0] * 0.6, e.at.y + dir[1] * 0.6, e.at.z + dir[2] * 0.6];
      for (const T of TONGUES) {
        const ch = chains[r], P = ch.P, len = T.len * grow * (1 + 0.4 * flare), seg = len / (K - 1);
        const jump = Math.hypot(A[0] - ch.last[0], A[1] - ch.last[1], A[2] - ch.last[2]) > 5;
        ch.last = A.slice();
        P[0] = A[0]; P[1] = A[1]; P[2] = A[2];
        for (let k = 1; k < K; k++) {
          const u = k / (K - 1), rise = T.up + 0.32 * Math.pow(u, 1.5);
          const d = norm3([dir[0], dir[1] + rise, dir[2]]);
          const sw = norm3(cross3(d, [0, 1, 0])), wob = 0.22 * u * Math.sin(time * 5.3 + k * 0.7 + T.seed + r), bob = 0.12 * u * Math.sin(time * 3.7 + k * 0.9 + T.seed * 1.3 + r);
          const tx = P[(k - 1) * 3] + d[0] * seg + sw[0] * wob, ty = P[(k - 1) * 3 + 1] + d[1] * seg + bob, tz = P[(k - 1) * 3 + 2] + d[2] * seg + sw[2] * wob;
          const a = !ch.ready || jump ? 1 : 1 - Math.exp(-dt * (40 - 30 * u));
          P[k * 3] += (tx - P[k * 3]) * a; P[k * 3 + 1] += (ty - P[k * 3 + 1]) * a; P[k * 3 + 2] += (tz - P[k * 3 + 2]) * a;
        }
        ch.ready = true;
        const wid = T.w * (0.5 + 0.5 * Math.min(1, open)) * (1 + 0.25 * flare);
        for (let k = 0; k < K; k++) {
          const a = Math.max(0, k - 1), b = Math.min(K - 1, k + 1);
          const tg = norm3([P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]]);
          for (let s = 0; s < 2; s++) {
            const v = (r * K + k) * 2 + s;
            fP.array.set([P[k * 3], P[k * 3 + 1], P[k * 3 + 2]], v * 3); fD.array.set(tg, v * 3);
            fW.array[v] = wid * (1 - 0.35 * k / (K - 1)); fH.array[v] = hot;
          }
        }
        r++;
      }
    }
    fP.needsUpdate = fD.needsUpdate = fW.needsUpdate = fH.needsUpdate = true;
  }

  const face = {
    object,
    update(dt) {
      time += dt; uTime.value = time;
      const shown = F.shown, open = F.eyeOpen;
      mouth.visible = fangs.visible = shown > 0.01;
      eyes.visible = fireMesh.visible = shown > 0.01 && open > 0.02;
      if (!mouth.visible) { chains.forEach((c) => { c.ready = false; }); return; }
      layMouth();
      mouthU.uOpen.value = F.open; mouthU.uShow.value = shown;
      layFangs(shown);
      fangU.uOpen.value = F.open;
      if (eyes.visible) layEyes(dt); else chains.forEach((c) => { c.ready = false; });
    },
    setSun(v) { fangU.uSun.value.copy(v).normalize(); },
  };
  return face;
}
