/* ==========================================================================
   serpent-face.js  —  the leaf serpent's face: its eyes, the glowing inside of its mouth, its fangs, on its sculpted
   head (serpent-head.js: its shape, headLip and HEAD_EYE; leaf-swarm-coil.js's form.face: where its head is this frame,
   its jaws turned). One job: those three.
   (1 Dec 2026, three times over. First on a head of leaves: the user, its mouth circled and fire drawn out of its eyes,
   "ปรับ design หน้าตา กับ ปาก ของงู ดีไหม ปาก มัน กลมอะ แล้ว ก็ ตา อยาก ทำ เป็น แบบ เปลวไฟ อนิมะอะ": a wide mouth with fangs, eyes
   of streaming fire, gold, orange and red. Then green, with her pictures of dark dragons glowing green. Then, of that:
   "สวยละ แต่หน้าตานี่ ไม่ไหว ทำ ให้คล้ายๆ ref ได้ไหม"; asked, she chose her first picture's head, sculpted, and its eyes
   as that picture's: small, sharp and glowing, no great flames. The flames are gone from here; the green stays.)

     const face = createSerpentFace({ form, fog, sun })   form: the coil (form.face); fog: { colour, density } (the room's,
                                                         as the leaves'); sun (Vector3): the way the room's light comes from
     face.object        add it (meadow-serpent.js puts it in the swarm's object: shown, hidden and warmed with it)
     face.update(dt)    every frame, after the swarm's

   ITS EYES: each a glaring almond of light lying on the floor of its socket under its brow (HEAD_EYE), its lid low and
   flat, its inner corner low (from in front an angry V), white-mint at its middle through bright green to deep green at
   its edge, a snake's slit in it; a soft glow round it, and a faint vapour of light rising off it (brighter as it
   rears, roars and spreads its hood). Hidden behind its head from the other side, as an eye is.
   ITS MOUTH: its roof and its floor from lip to lip (they close its head's shell), moving with its jaws: a line of
   green light between its lips when shut; open, deep green at its lips, green, white-mint down its throat; a tongue
   down its floor, ridges across its roof.
   ITS FANGS: a great pair hanging from the corners of its upper lip outside its lower jaw, a pair from its lower jaw,
   needles of uneven length along each (few and long, as her picture's; even ones read as a crocodile's); bone, greened
   by the glow in its mouth, more at their roots.
   ========================================================================== */
import * as THREE from 'three';
import { HEAD, headLip, headRig, headPoint, headX, HEAD_EYE } from './serpent-head.js';

const rgb = h => new THREE.Vector3(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

// its glow, green (her choice with her pictures; it was gold, orange and red the first evening): white-mint at its
// middle, bright green, green, deep green at its edge; the glow round it; an eye's slit
export const FACE_GLOW = { core: '#effff5', bright: '#a4ffc8', mid: '#3fe08a', edge: '#0e9a52', glow: '#2dff8a', slit: '#032a16' };
// the inside of its mouth, darkest to brightest
const INSIDE = ['#04170e', '#0a3a22', '#12753f', '#2ccf70', '#a0ffc4', '#effff5'];
const DEEP = ['#14281d', '#0c1a13'];                 // (its floor's and its roof's other sides: inside its head's shell)
const IVORY = ['#e9f2dc', '#93aa94'];                 // its fangs: lit, in shade (bone, in its mouth's green light)
// its fangs (each on both sides): m back from its snout, how far out (of half its mouth's width there), its jaw (+1 top,
// -1 bottom), length, thickness (m), how far its tip leans back (rad), how far out
const FANGS = [
  [0.5, 1.0, 1, 1.3, 0.22, 0.2, 0.12], [0.14, 0.5, 1, 0.3, 0.12, 0.1, 0.0],
  [1.3, 0.97, 1, 0.62, 0.14, 0.22, 0.05], [2.0, 0.97, 1, 0.42, 0.12, 0.2, 0.04], [2.6, 0.97, 1, 0.66, 0.14, 0.24, 0.04], [3.3, 0.97, 1, 0.36, 0.1, 0.2, 0.03],
  [3.85, 0.97, 1, 0.48, 0.12, 0.2, 0.02],
  [0.95, 0.9, -1, 1.0, 0.18, 0.26, 0.08], [0.3, 0.7, -1, 0.36, 0.12, 0.2, 0.05],
  [1.7, 0.93, -1, 0.5, 0.13, 0.24, 0.04], [2.4, 0.93, -1, 0.64, 0.13, 0.26, 0.04], [3.1, 0.93, -1, 0.36, 0.1, 0.24, 0.03], [3.7, 0.93, -1, 0.46, 0.12, 0.24, 0.02],
];
const FANG_DEEP = 1.6, FANG_CURVE = 0.25;            // a fang: so many times as deep along its head as thick across; how far its tip curves back (of its length)
const NJ = 16, NI = 12;                               // its mouth's roof and floor: along it, across it
const ROOF = 0.5, FLOOR = 0.4;                        // m: how far its roof arches up into its head, its floor down into its jaw

const NOISE = /* glsl */`
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;
const HAZE_V = /* glsl */`
uniform float uFogD;
varying float vHaze;`;
const HAZE_AT = 'vHaze = clamp(1.0 - exp(-length(mv.xyz) * uFogD), 0.0, 0.88);';      // (the room's fog: as its leaves')

// ---- its eyes: the eye itself, lying on its head; and its glow, turned to the camera
const EYE_VS = /* glsl */`
${HAZE_V}
attribute vec2 aQ;                   // the eye: -1..1 along it and up it; its glow: m from its middle
attribute float aGlow;               // 0 the eye, 1 its glow
attribute float aSeed;
varying vec2 vQ;
varying float vGlow;
varying float vSeed;
void main() {
  vec4 mv = viewMatrix * vec4(position, 1.0);
  if (aGlow > 0.5) {
    mv.xyz += normalize(-mv.xyz) * 0.8;                              // (out of its socket, before the brow over it)
    mv.xy += aQ;
  }
  vQ = aQ; vGlow = aGlow; vSeed = aSeed;
  ${HAZE_AT}
  gl_Position = projectionMatrix * mv;
}`;
const EYE_FS = /* glsl */`
uniform vec3 uCore, uBright, uMid, uEdge, uSlit, uGlow, uHaze;
uniform float uOpen, uFlare, uTime;
varying vec2 vQ;
varying float vGlow;
varying float vSeed;
varying float vHaze;
${NOISE}
void main() {
  float open = clamp(uOpen, 0.0, 1.5), o = min(open, 1.15);
  if (vGlow < 0.5) {
    // a glaring almond: its lid low and flat, its lower edge round, pointed at both corners
    float x = vQ.x, s = max(0.0, 1.0 - x * x);
    float top = 0.6 * pow(s, 0.5) * o, bot = -0.95 * pow(s, 0.85) * o;
    float inside = min(top - vQ.y, vQ.y - bot);
    float aa = fwidth(inside) + 1e-4;
    float k = smoothstep(-aa, aa, inside) * step(0.02, open);
    vec3 col = mix(uEdge, uMid, smoothstep(0.07 - aa, 0.07 + aa, inside));
    col = mix(col, uBright, smoothstep(0.2 - aa, 0.2 + aa, inside));
    col = mix(col, uCore, smoothstep(0.36 - aa, 0.36 + aa, inside) * (1.0 - 0.45 * abs(x)));
    // a snake's slit, upright in it
    float sl = abs(x + 0.06) - 0.085 * smoothstep(0.0, 0.6, inside + 0.2);
    col = mix(col, uSlit, (1.0 - smoothstep(-0.02, 0.02, sl)) * smoothstep(0.1, 0.24, inside));
    col = mix(col, uHaze, vHaze * 0.3);
    gl_FragColor = vec4(col * k, k);
    return;
  }
  // its glow round it, and a faint vapour of light rising off it (added)
  float d = length(vQ * vec2(0.9, 1.25));
  float glow = exp(-d * 2.7) * 0.45 * o * (1.0 + 0.6 * uFlare);      // (soft: the dark of its socket shows round its eye)
  float y = vQ.y, sway = 0.22 * sin(y * 2.3 + uTime * 1.4 + vSeed);
  float n = noise(vec2(vQ.x * 2.2 + vSeed, y * 1.5 - uTime * 1.1));
  float wisp = exp(-abs(vQ.x - sway * smoothstep(0.0, 1.5, y)) * 3.4) * smoothstep(0.05, 0.5, y) * (1.0 - smoothstep(0.8, 2.3, y)) * (0.35 + 0.65 * n) * 0.34 * o * (1.0 + uFlare);
  gl_FragColor = vec4(uGlow * (glow + wisp) * (1.0 - vHaze * 0.6), 0.0);
}`;

// ---- the inside of its mouth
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
  // (its roof's inside is its back face, its floor's its front: the other side is inside its head's shell)
  bool inside = vJaw < 0.0 ? gl_FrontFacing : !gl_FrontFacing;
  if (!inside) {
    gl_FragColor = vec4(mix(vJaw < 0.0 ? uDeep : uDeep2, uHaze, vHaze), 1.0);
    return;
  }
  float q = vQ.x, t = vQ.y, at = abs(t), open = smoothstep(0.02, 0.3, uOpen);
  float n = noise(vec2(q * 6.0 - uTime * 1.8, t * 2.5 + vJaw * 4.0));
  // shut: a glow all along (what shows between its lips); open: a deep mouth, its light deep down its throat
  float heat = mix(0.6 + 0.22 * q, 0.18 + 0.8 * pow(q, 2.2) * (1.0 - 0.5 * at), open);
  if (vJaw < 0.0) {
    // its tongue down the middle of its floor, a groove along it, a gutter either side
    heat += open * (0.08 * (1.0 - smoothstep(0.34, 0.48, at)) - 0.12 * (1.0 - smoothstep(0.0, 0.05, at)) - 0.1 * smoothstep(0.44, 0.54, at) * (1.0 - smoothstep(0.6, 0.74, at)));
  } else {
    heat -= open * 0.16 * step(0.55, fract(q * 7.0)) * (1.0 - 0.6 * q) + 0.04;      // (ridges across its roof)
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
  col = mix(col, uWarm, (0.12 + 0.4 * uOpen) * pow(1.0 - vTip, 1.5) * 0.75); // (the glow in its mouth on its root)
  gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
}`;

// one fang, its root at 0 and its tip at 1 along y, a metre thick at its root (laid FANG_DEEP times as deep along its head as
// it is thick across it, curving back toward its tip: layFangs)
function fangUnit() {
  const RINGS = [0, 0.22, 0.44, 0.64, 0.8, 0.92], M = 7, pos = [], nor = [], tip = [];
  for (const y of RINGS) {
    const r = Math.pow(1 - y, 0.75) * 0.5;
    for (let j = 0; j < M; j++) {
      const a = j / M * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
      pos.push(cx * r, y, cz * r);
      const n = [cx, 0.35, cz], l = Math.hypot(...n);
      nor.push(n[0] / l, n[1] / l, n[2] / l); tip.push(y);
    }
  }
  pos.push(0, 1, 0); nor.push(0, 1, 0); tip.push(1);
  const idx = [], R = RINGS.length, T = R * M;
  for (let r = 0; r < R - 1; r++) for (let j = 0; j < M; j++) {
    const a = r * M + j, b = r * M + (j + 1) % M, c = a + M, d = b + M;
    idx.push(a, c, b, b, c, d);
  }
  for (let j = 0; j < M; j++) idx.push((R - 1) * M + j, T, (R - 1) * M + (j + 1) % M);
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), tip: new Float32Array(tip), idx, n: T + 1 };
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createSerpentFace({ form, fog = null, sun = new THREE.Vector3(0.3, 0.88, -0.37) } = {}) {
  const F = form.face;
  if (!F || !F.rig) throw new Error('serpent-face: its form has no head');
  const haze = fog ? (fog.colour.isVector3 ? fog.colour.clone() : new THREE.Vector3(fog.colour[0], fog.colour[1], fog.colour[2])) : new THREE.Vector3(0.6, 0.7, 0.6);
  const fogD = { value: fog ? fog.density : 0 }, uHaze = { value: haze }, uTime = { value: 0 };
  const dyn = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };

  // ---- its eyes: for each, the eye on its head (four points laid every frame) and its glow (four at its middle)
  const E = HEAD_EYE, GW = 1.5, GLO = -1.0, GHI = 2.4;                    // (its glow's picture: m either side, below, above)
  const eyeGeo = new THREE.BufferGeometry(), eP = dyn(16, 3);
  const eQ = new Float32Array(16 * 2), eG = new Float32Array(16), eS = new Float32Array(16), eIdx = [];
  const QUAD = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let e = 0; e < 2; e++) {
    for (let v = 0; v < 4; v++) {
      const i = e * 8 + v, j = i + 4;
      eQ[i * 2] = QUAD[v][0]; eQ[i * 2 + 1] = QUAD[v][1]; eG[i] = 0; eS[i] = e * 3.1;
      eQ[j * 2] = QUAD[v][0] * GW; eQ[j * 2 + 1] = QUAD[v][1] > 0 ? GHI : GLO; eG[j] = 1; eS[j] = e * 3.1;
    }
    for (const o of [e * 8, e * 8 + 4]) eIdx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  eyeGeo.setAttribute('position', eP); eyeGeo.setAttribute('aQ', new THREE.BufferAttribute(eQ, 2));
  eyeGeo.setAttribute('aGlow', new THREE.BufferAttribute(eG, 1)); eyeGeo.setAttribute('aSeed', new THREE.BufferAttribute(eS, 1));
  eyeGeo.setIndex(eIdx);
  const eyeU = { uCore: { value: rgb(FACE_GLOW.core) }, uBright: { value: rgb(FACE_GLOW.bright) }, uMid: { value: rgb(FACE_GLOW.mid) }, uEdge: { value: rgb(FACE_GLOW.edge) },
    uGlow: { value: rgb(FACE_GLOW.glow) }, uSlit: { value: rgb(FACE_GLOW.slit) }, uOpen: { value: 0 }, uFlare: { value: 0 }, uTime, uHaze, uFogD: fogD };
  const eyes = new THREE.Mesh(eyeGeo, new THREE.ShaderMaterial({ uniforms: eyeU, vertexShader: EYE_VS, fragmentShader: EYE_FS, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  eyes.frustumCulled = false; eyes.renderOrder = 4;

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
  INSIDE.forEach((c, i) => { mouthU['uM' + i] = { value: rgb(c) }; });
  mouthU.uDeep = { value: rgb(DEEP[0]) }; mouthU.uDeep2 = { value: rgb(DEEP[1]) };
  const mouth = new THREE.Mesh(mouthGeo, new THREE.ShaderMaterial({ uniforms: mouthU, vertexShader: MOUTH_VS, fragmentShader: MOUTH_FS, side: THREE.DoubleSide }));
  mouth.frustumCulled = false;

  // ---- its fangs: one mesh, each fang laid where it is this frame
  const unit = fangUnit(), NF = FANGS.length * 2, fangGeo = new THREE.BufferGeometry();
  const gP = dyn(NF * unit.n, 3), gN = dyn(NF * unit.n, 3), gT = new Float32Array(NF * unit.n), gIdx = [];
  for (let f = 0; f < NF; f++) { gT.set(unit.tip, f * unit.n); for (const i of unit.idx) gIdx.push(f * unit.n + i); }
  fangGeo.setAttribute('position', gP); fangGeo.setAttribute('aNormal', gN); fangGeo.setAttribute('aTip', new THREE.BufferAttribute(gT, 1));
  fangGeo.setIndex(gIdx);
  const fangU = { uSun: { value: sun.clone().normalize() }, uLit: { value: rgb(IVORY[0]) }, uShade: { value: rgb(IVORY[1]) }, uWarm: { value: rgb(FACE_GLOW.mid) }, uOpen: { value: 0 }, uHaze, uFogD: fogD };
  const fangs = new THREE.Mesh(fangGeo, new THREE.ShaderMaterial({ uniforms: fangU, vertexShader: FANG_VS, fragmentShader: FANG_FS }));
  fangs.frustumCulled = false;

  const object = new THREE.Group();
  object.add(mouth, fangs, eyes);

  // ---- this frame
  const p = [0, 0, 0], O = [0, 0, 0], M = new Float64Array(9), Y = [0, 0, 0], Z = [0, 0, 0], X = [0, 0, 0];
  const sMouth = 1 - (headX(HEAD.corner) + 0.6) / form.length;
  let time = 0;
  function layMouth() {
    const end = HEAD.corner + 0.4, A = mP.array;
    for (let sf = 0; sf < 2; sf++) {
      const jw = sf ? -1 : 1;
      for (let j = 0; j <= NJ; j++) {
        // from lip to lip (it closes its head's shell), arched into its head; flat at its lips' front, closing at the hinge
        const x = end * j / NJ, lip = headLip(x), taper = 1 - 0.85 * smooth(HEAD.corner - 1.6, end, x), rise = smooth(0, 0.8, x) * taper;
        const half = lip[0] * (sf ? 0.97 : 1), u0 = lip[1] - (sf ? 0.03 : 0), arch = (sf ? -FLOOR : ROOF) * rise;
        for (let i = 0; i <= NI; i++) {
          const tt = -1 + 2 * i / NI;
          headPoint(F, x, u0 + arch * (1 - tt * tt), tt * half, jw, p);
          A.set(p, (sf * NV + j * (NI + 1) + i) * 3);
        }
      }
    }
    mP.needsUpdate = true;
  }
  function layFangs() {
    const A = gP.array, N = gN.array;
    let f = 0;
    for (const [x, out, jw, len, th, lean, splay] of FANGS) {
      const lip = headLip(x), cl = Math.cos(lean), sl = Math.sin(lean), ss = Math.sin(splay);
      for (const side of [1, -1]) {
        // its root just inside its lip; its way down (its top jaw's) or up, leaning back and out; turned with its jaw
        const k = headRig(F, x, jw, O, M), u = lip[1] + (jw > 0 ? 0.05 : -0.08), b = side * out * lip[0] * (jw > 0 ? 1 : 0.97);
        let yl = 0, zl = 0, zy = 0;
        for (let c = 0; c < 3; c++) {
          p[c] = O[c] + (M[3 + c] * u + M[6 + c] * b) * k;
          Y[c] = -jw * M[3 + c] * cl - M[c] * sl + side * M[6 + c] * ss;
          yl += Y[c] * Y[c];
        }
        yl = Math.sqrt(yl) || 1;
        for (let c = 0; c < 3; c++) { Y[c] /= yl; zy += -M[c] * Y[c]; }
        for (let c = 0; c < 3; c++) { Z[c] = -M[c] - Y[c] * zy; zl += Z[c] * Z[c]; }
        zl = Math.sqrt(zl) || 1;
        for (let c = 0; c < 3; c++) Z[c] /= zl;
        X[0] = Y[1] * Z[2] - Y[2] * Z[1]; X[1] = Y[2] * Z[0] - Y[0] * Z[2]; X[2] = Y[0] * Z[1] - Y[1] * Z[0];
        const L = len * k, T = th * k, o = f * unit.n;
        for (let v = 0; v < unit.n; v++) {
          const lx = unit.pos[v * 3], ly = unit.pos[v * 3 + 1], lz = unit.pos[v * 3 + 2];
          const nx = unit.nor[v * 3], ny = unit.nor[v * 3 + 1], nz = unit.nor[v * 3 + 2];
          for (let c = 0; c < 3; c++) {
            A[(o + v) * 3 + c] = p[c] + X[c] * lx * T + Y[c] * ly * L + Z[c] * (lz * T * FANG_DEEP + FANG_CURVE * ly * ly * L);
            N[(o + v) * 3 + c] = X[c] * nx + Y[c] * ny + Z[c] * nz;
          }
        }
        f++;
      }
    }
    gP.needsUpdate = gN.needsUpdate = true;
  }
  // (a point of an eye: so far along it and up it, a little out of its head; [back, up, out] -> x, u, b)
  const eyeAt = (sd, a, w, out) => headPoint(F, E.x + E.along[0] * a + E.up[0] * w + E.out[0] * 0.05, E.u + E.along[1] * a + E.up[1] * w + E.out[1] * 0.05,
    sd * (E.b + E.along[2] * a + E.up[2] * w + E.out[2] * 0.05), 1, out);
  function layEyes() {
    const A = eP.array;
    for (let e = 0; e < 2; e++) {
      const sd = e ? -1 : 1;
      for (let v = 0; v < 4; v++) { eyeAt(sd, QUAD[v][0] * E.half, QUAD[v][1] * E.tall, p); A.set(p, (e * 8 + v) * 3); }
      eyeAt(sd, 0, 0, p);
      for (let v = 4; v < 8; v++) A.set(p, (e * 8 + v) * 3);
    }
    eP.needsUpdate = true;
  }

  const face = {
    object,
    update(dt) {
      time += dt; uTime.value = time;
      const shown = F.shown, open = F.eyeOpen;
      mouth.visible = fangs.visible = form.grownAt(sMouth) > 0.001;
      eyes.visible = shown > 0.01 && open > 0.02;
      if (!mouth.visible) return;
      layMouth();
      mouthU.uOpen.value = F.open; mouthU.uShow.value = shown;
      layFangs();
      fangU.uOpen.value = F.open;
      if (eyes.visible) { layEyes(); eyeU.uOpen.value = open * shown; eyeU.uFlare.value = F.flare; }
    },
    setSun(v) { fangU.uSun.value.copy(v).normalize(); },
  };
  return face;
}
