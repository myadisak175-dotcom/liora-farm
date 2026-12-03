/* ==========================================================================
   serpent-grand-fx.js  —  four grand emerald-and-gold anime VFX for the leaf serpent / leaf giant, tried first on
   serpent-vfx.html (3 Dec 2026; the user: "ช่วยดู VFX ที่มี ทั้งหมด แล้วนำมาสร้าง เป็น VFX ใหม่ ได้ไหม หรือ ไม่ เทอ ก็
   สร้างเพิ่ม ขึ้นมา เอง เลย ขอ สวยๆๆ อลังการ สุดๆ", choosing all four concepts in the emerald + glowing gold palette and
   "ทำ ให้มันดู สวยๆ แบบ enreal engine เลย").
   One job: draw these four grand effects, combining the project's shared kits (rune-circle.js, broken-earth.js,
   thicket-fx.js's canonical thorned vines, serpent-spirit-fire.js's anime flames, rebirth-fx.js's lit mist & glints)
   with HDR-ready emerald-gold shaders. Nothing of the game is changed until she asks to wire one in.

     const grand = createSerpentGrandFx({ heightAt, fog, sun, seed })
     scene.add(grand.object)
     grand.play('judgment' | 'tempest' | 'cataclysm' | 'impact')
     grand.update(dt, camera)      -> Thai beat description for the trial bar
     grand.setFog({ colour, density })
     grand.clear()
     grand.warm(renderer)
     grand.light                   { at: Vector3, col: Vector3, power, radius } for dynamic floor / room bounce light
     grand.shake                   0..1 impact micro-shake for the camera
     grand.flash                   0..1 brief impact screen flash

   WORLD RULES HONOURED (docs/world-rules.md):
     - Thorns: thicket-fx.js's makeVines + vineBuilder only ("หนามควรใช้ design เดียวไปเลย").
     - Broken ground & heaved slabs: broken-earth.js only ("ใช้ texture ดินแตกของเราดีกว่า"; no hex plates).
     - No flat glowing shockwave rings ("ไม่ชอบวงแสงแบบนี้เลย"): impacts use crisp radial anime light spikes, ground-hugging
       forked lightning, ragged star fissures, wind-shear blades and billowing dust.
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32, _internal as natureInternal } from './stylized-nature.js';
import { brokenEarth, earthUniforms, BROKEN_EARTH_GLSL } from './broken-earth.js';
import { runeCirclePicture, createRuneCircle, RUNE_SPLITS } from './rune-circle.js';
import { _fx as thicketKit } from './thicket-fx.js';
import { FIRE_VS, FIRE_FS } from './serpent-spirit-fire.js';
import { createRebirthFx } from './rebirth-fx.js';
import { createVfxWaves } from './vfx-waves.js';
import { createVfxAftermath } from './vfx-aftermath.js';

const { NOISE } = natureInternal;
const { ROCK_VS, ROCK_FS, makeVines, vineBuilder, col } = thicketKit;

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const outBack = (x) => { const t = clamp(x, 0, 1) - 1; return 1 + 2.5 * t * t * t + 1.5 * t * t; };
const rgb = (h) => new THREE.Vector3(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

export const GRAND_LOOK = {
  whiteHot: '#fffef2',
  goldHot: '#fff3b8',
  gold: '#ffd24a',
  amber: '#e8961e',
  mintHot: '#d8ffec',
  mint: '#67f7ae',
  emerald: '#1dd67a',
  jade: '#0b7d46',
  deepJade: '#063d24',
  seamDark: '#23281f',
  scorch: '#2c3629',
  plateSide: '#3a382f',
  // canonical thicket vines brought into the leaf serpent's mossy forest-bark & gold-thorn palette
  vine: {
    wood: ['#16241b', '#263f30', '#3f694e', '#8ce6a8'],
    thorn: ['#263322', '#5c7838', '#ffd866'],
    line: '#08110c',
  },
  rock: ['#444b42', '#565e53', '#687163', '#353b34'],
  dust: [0.46, 0.54, 0.44],
  mist: [0.72, 0.94, 0.84],
};

export const GRAND_MOVES = {
  judgment:  { loopLen: 5.8 },
  tempest:   { loopLen: 6.0 },
  cataclysm: { loopLen: 5.4 },
  impact:    { loopLen: 3.4 },
};

const additive = (extra = {}) => ({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...extra,
});
const premulOver = (extra = {}) => ({
  transparent: true, depthWrite: false, premultipliedAlpha: true,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...extra,
});

// ---- 1. Ground cracked-earth & molten gold-emerald fissure shader (mode 0: organic disc; mode 1: ringless star fracture)
const EARTH_DISC_VS = /* glsl */`
varying vec2 vL, vW;
void main() {
  vL = position.xz;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const EARTH_DISC_FS = /* glsl */`
${NOISE}
${BROKEN_EARTH_GLSL}
uniform float uR, uCrack, uBroken, uHeat, uFade, uPulse, uTime, uMode;
uniform vec3 uSeam, uScorch, uGoldHot, uGold, uEmerald;
varying vec2 vL, vW;
void main() {
  vec2 q = vL / max(uR, 0.01);
  float r = length(q), ang = atan(q.y, q.x);
  vec4 e = earthAt(vW);
  float n1 = noise2(vW * 0.85), n2 = noise2(vW * 2.4 + 5.0);
  float ragged = n1 * 0.6 + n2 * 0.4;

  // mode 1 (ringless impact): jagged 7-pointed star lobes so it NEVER reads as a round ring
  float starLobe = uMode > 0.5
    ? (0.62 + 0.28 * sin(ang * 7.0 + n1 * 2.6) + 0.16 * cos(ang * 11.0 - n2 * 3.0))
    : (0.94 + (ragged - 0.5) * 0.22);

  float rr = r / max(starLobe, 0.2);
  float run = 1.0 - smoothstep(uCrack - 0.12, uCrack + 0.02, rr + (ragged - 0.5) * 0.18);
  float brokenMask = uBroken * (1.0 - smoothstep(0.86, 0.98, rr + (ragged - 0.5) * 0.14));

  float seam = smoothstep(0.18, 0.56, e.a);
  float crackVis = seam * run;
  float alpha = max(crackVis * 0.92, brokenMask * 0.9) * uFade;

  // dark scorched earth + dark cooled seams
  vec3 base = mix(e.rgb * 0.72, uScorch, 0.55);
  base = mix(base, uSeam, seam);

  // molten emerald halo + golden-white fissure heart (HDR > 1.0 for optical bloom)
  float flicker = 0.86 + 0.14 * sin(uTime * 20.0 + n1 * 11.0);
  float glowMask = crackGlowAt(vW) * run * uHeat * flicker;
  vec3 emissive = uEmerald * glowMask * 1.15
    + mix(uGold, uGoldHot * 1.55, seam) * crackVis * uHeat * flicker * 1.35;

  // soft center energy wash during anticipation (not a sharp ring)
  float centerGlow = uPulse * exp(-r * r * 3.6) * (0.6 + 0.4 * n2);
  emissive += mix(uEmerald, uGold, 0.55) * centerGlow * 0.85;

  if (alpha < 0.003 && max(emissive.r, max(emissive.g, emissive.b)) < 0.004) discard;
  gl_FragColor = vec4(base * alpha + emissive * uFade, alpha);
}`;

// ---- 2. Heaved broken-earth slabs (tilted up with outBack overshoot, molten gold-emerald side seams)
const PLATE_VS = /* glsl */`
attribute vec4 aPlate;       // xy: slab center (local x, z), z: delay (s), w: tilt dice
attribute vec4 aKind;        // x: lift dice, y: 1 if side wall, z: ground y, w: down along side 0..1
attribute vec2 aEarth;       // world xz for earthAt
uniform float uT, uSettle, uSink;
varying vec3 vN;
varying vec4 vKind;
varying vec2 vEarth;
vec3 turnAxis(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }
void main() {
  float x = clamp((uT - aPlate.z) / 0.2, 0.0, 1.0) - 1.0;
  float e = (1.0 + 2.5 * x * x * x + 1.5 * x * x) * (1.0 - uSink) * step(0.0, uT - aPlate.z);
  vec3 c = vec3(aPlate.x, aKind.z, aPlate.y);
  vec3 k = normalize(vec3(aPlate.y, 0.0, -aPlate.x) + vec3(1e-4, 0.0, 0.0));
  float tip = (0.18 + 0.44 * aPlate.w) * e * (1.0 - 0.25 * uSettle);
  vec3 p = turnAxis(position - c, k, tip) + c;
  p.y += e * (0.12 + 0.48 * aKind.x) * (1.0 - 0.3 * uSettle) - (1.0 - e) * 0.55;
  vN = normalize(mat3(modelMatrix) * turnAxis(normal, k, tip));
  vKind = aKind; vEarth = aEarth;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const PLATE_FS = /* glsl */`
${BROKEN_EARTH_GLSL}
uniform vec3 uSun, uSide, uSeamHot, uTint;
uniform float uGlow, uHeat;
varying vec3 vN;
varying vec4 vKind;
varying vec2 vEarth;
void main() {
  vec3 n = normalize(vN);
  float l = dot(n, uSun);
  vec3 c;
  if (vKind.y > 0.5) {
    c = mix(l > 0.25 ? uSide * 1.25 : uSide * 0.85, uSeamHot * 1.4, smoothstep(0.35, 0.92, vKind.w) * uHeat);
  } else {
    vec3 e = earthAt(vEarth).rgb;
    c = e * (l > 0.78 ? 1.1 : (l > 0.45 ? 0.95 : 0.74));
  }
  gl_FragColor = vec4(mix(c, uTint, uGlow * 0.24), 1.0);
}`;

// ---- 3. Dual-core volumetric judgment pillar & atmospheric god-ray cone
const PILLAR_VS = /* glsl */`
uniform vec3 uBase;
uniform float uH, uW0, uW1;
varying vec2 vB;
void main() {
  float y = position.y;
  vB = vec2(position.x * 2.0, y);
  vec3 up = vec3(0.0, 1.0, 0.0), view = normalize(cameraPosition - (uBase + vec3(0.0, uH * 0.4, 0.0)));
  vec3 right = normalize(cross(up, view) + vec3(1e-4, 0.0, 0.0));
  float w = mix(uW0, uW1, y);
  gl_Position = projectionMatrix * viewMatrix * vec4(uBase + right * position.x * w + up * y * uH, 1.0);
}`;
const PILLAR_FS = /* glsl */`
${NOISE}
uniform vec3 uHeart, uGold, uEmerald, uJade;
uniform float uA, uT, uDrop, uThin;
varying vec2 vB;
void main() {
  float y = vB.y;
  float wav = (noise2(vec2(y * 8.0 + uT * 6.5, 1.3)) - 0.5) * 0.22 + (noise2(vec2(y * 26.0 + uT * 14.0, 4.7)) - 0.5) * 0.08;
  float x = vB.x + wav * (1.0 - exp(-abs(vB.x) * 3.5));
  float x2 = x * x;
  float stream = noise2(vec2(vB.x * 5.5, y * 20.0 + uT * 18.0)) * 0.6 + noise2(vec2(vB.x * 13.0 + 2.0, y * 48.0 + uT * 32.0)) * 0.4;
  float th2 = max(uThin * uThin, 0.008);
  float heart = exp(-x2 * 110.0 / th2);
  float goldBody = exp(-x2 * 14.0 / th2) * (0.65 + 0.35 * stream);
  float emCorona = exp(-x2 * 3.2 / th2) * (0.45 + 0.55 * stream);
  float inside = pow(max(0.0, 1.0 - vB.x * vB.x), 2.0);
  float come = smoothstep(1.0 - uDrop - 0.04, 1.0 - uDrop + 0.01, y);
  // brighter flare near ground contact
  float footBoost = 1.0 + 0.45 * exp(-y * 9.0) * step(0.95, uDrop);
  float s = clamp(heart * 1.3 + goldBody * 0.95 + emCorona * 0.55 * inside, 0.0, 1.6) * come * inside * uA * footBoost;
  if (s < 0.004) discard;
  vec3 c = mix(uJade, uEmerald, clamp(emCorona * 1.4, 0.0, 1.0));
  c = mix(c, uGold, clamp(goldBody * 1.25, 0.0, 1.0));
  c = mix(c, uHeart * 1.55, clamp(heart * 1.15, 0.0, 1.0));
  gl_FragColor = vec4(c * s, 1.0);
}`;

// ---- 4. Crisp stepped anime light spikes / needles (radial crown on impacts, zero rings)
const ANIME_SPIKE_VS = /* glsl */`
attribute vec4 aDirLen;      // xyz: unit direction, w: length (m)
attribute vec4 aTiming;      // x: delay (s), y: half-width (m), z: travel (m), w: tone (0 gold, 1 emerald)
uniform float uT;
uniform vec3 uOrigin;
varying vec2 vSp;
varying float vShow, vTone;
void main() {
  float dt = uT - aTiming.x;
  float shoot = clamp(dt / 0.075, 0.0, 1.0);
  float tail = clamp((dt - 0.13) / 0.28, 0.0, 1.0);
  vShow = step(0.0, dt) * (1.0 - smoothstep(0.88, 1.0, tail));
  float easeOut = 1.0 - (1.0 - shoot) * (1.0 - shoot);
  vec3 dir = normalize(aDirLen.xyz);
  float tipDist = (0.45 + aDirLen.w) * easeOut + aTiming.z * tail;
  float footDist = 0.3 * easeOut + (aDirLen.w + aTiming.z * 0.92) * tail * tail;
  float u = position.y;
  // diamond/spear profile: widest at u = 0.22, razor point at u = 1.0 and tapered at foot
  float profile = smoothstep(0.0, 0.22, u) * (1.0 - u);
  vec3 p = uOrigin + dir * mix(footDist, tipDist, u);
  vec3 side = normalize(cross(dir, cameraPosition - p) + vec3(1e-5, 0.0, 0.0));
  p += side * position.x * aTiming.y * profile * 2.4 * (1.0 - 0.7 * tail) * vShow;
  vSp = vec2(position.x, u);
  vTone = aTiming.w;
  gl_Position = vShow > 0.001 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(0.0, 0.0, -2.0, 1.0);
}`;
const ANIME_SPIKE_FS = /* glsl */`
uniform vec3 uHeart, uGold, uEmerald;
uniform float uGain;
varying vec2 vSp;
varying float vShow, vTone;
void main() {
  float ax = abs(vSp.x);
  // razor-crisp stepped anime blade inside a tight optical glow (sharp shapes that glow, never a wash)
  float core = 1.0 - smoothstep(0.13, 0.21, ax);
  float body = 1.0 - smoothstep(0.44, 0.56, ax);
  float glow = exp(-ax * 5.4) * 0.28;
  vec3 outer = mix(uGold, uEmerald, vTone);
  vec3 col = outer * glow + outer * body * 0.92 + uHeart * core * 1.45;
  float tipFade = 1.0 - smoothstep(0.90, 1.0, vSp.y) * 0.4;
  gl_FragColor = vec4(col * vShow * tipFade * uGain, 1.0);
}`;

// ---- 5. Sweeping 3D anime wind & energy ribbons (helical tornado / pillar threads / ground wind-shear arcs)
const RIBBON_VS = /* glsl */`
attribute vec4 aRib;         // x: u along 0..1, y: v across -1..1, z: phase, w: alpha * tone (sign: >0 emerald, <0 gold)
varying vec4 vRib;
void main() {
  vRib = aRib;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;
const RIBBON_FS = /* glsl */`
${NOISE}
uniform vec3 uHeart, uGold, uEmerald, uJade;
uniform float uT;
varying vec4 vRib;
void main() {
  float u = vRib.x, v = vRib.y, ph = vRib.z;
  float goldMix = vRib.w < 0.0 ? 1.0 : 0.0;
  float a = abs(vRib.w);
  if (a < 0.003) discard;
  float f = fract(u * 2.2 - uT * 2.4 + ph);
  float streak = smoothstep(0.06, 0.88, f) * (1.0 - smoothstep(0.88, 1.0, f));
  float across = 1.0 - abs(v);
  float body = across * across;
  float rimLine = exp(-pow((v - 0.45) / 0.16, 2.0));
  float ends = smoothstep(0.0, 0.14, u) * (1.0 - smoothstep(0.84, 1.0, u));
  float n = 0.75 + 0.25 * noise2(vec2(u * 10.0 - uT * 6.0, ph * 7.0));
  float s = (body * (0.28 + 0.72 * streak) + rimLine * (0.35 + 0.65 * streak)) * ends * n * a;
  if (s < 0.004) discard;
  vec3 mid = mix(uEmerald, uGold, goldMix);
  vec3 deep = mix(uJade, uGold * 0.55, goldMix);
  vec3 c = mix(mix(deep, mid, across), uHeart * 1.4, clamp(rimLine * streak * 0.9, 0.0, 1.0));
  gl_FragColor = vec4(c * s, 1.0);
}`;

// ---- 6. Instanced anime leaves & celestial glowing petals (1 draw call for 1,200 instances)
const LEAF_PETAL_VS = /* glsl */`
attribute vec4 iPos;         // xyz, w: size (m)
attribute vec4 iDir;         // xyz: unit forward/velocity, w: spin angle (rad)
attribute vec4 iLook;        // x: tone 0..1, y: glow 0 (lit leaf) .. 1 (celestial petal), z: alpha, w: -
varying vec2 vUv;
varying vec3 vN;
varying vec4 vLook;
void main() {
  vec3 d = normalize(iDir.xyz + vec3(1e-5, 0.0, 0.0));
  vec3 upRef = abs(d.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 s0 = normalize(cross(d, upRef));
  vec3 u0 = cross(s0, d);
  float ca = cos(iDir.w), sa = sin(iDir.w);
  vec3 s = s0 * ca + u0 * sa;
  vec3 nrm = -s0 * sa + u0 * ca;
  vec3 wp = iPos.xyz + (d * position.y + s * position.x * 0.54) * iPos.w;
  vUv = position.xy;
  vN = nrm;
  vLook = iLook;
  gl_Position = iLook.z > 0.002 ? projectionMatrix * viewMatrix * vec4(wp, 1.0) : vec4(0.0, 0.0, -2.0, 1.0);
}`;
const LEAF_PETAL_FS = /* glsl */`
uniform vec3 uSun, uLeaf0, uLeaf1, uLeaf2, uGold, uMint, uHeart;
varying vec2 vUv;
varying vec3 vN;
varying vec4 vLook;
void main() {
  float y = vUv.y * 0.5 + 0.5;
  float w = pow(max(sin(3.14159 * y), 0.0), 0.76) * 0.96;
  if (abs(vUv.x) > w) discard;
  float glow = vLook.y, tone = vLook.x, alpha = vLook.z;
  // two-tone flat anime leaf vs luminous HDR gold-mint petal
  float lit = abs(dot(normalize(vN), uSun));
  vec3 leafCol = tone < 0.38 ? uLeaf0 : (tone < 0.78 ? uLeaf1 : uLeaf2);
  leafCol *= (lit > 0.48 ? 1.15 : 0.82) * (0.78 + 0.3 * y);
  vec3 petalBase = mix(uMint, uGold, step(0.45, tone));
  vec3 petalCol = mix(petalBase, uHeart, smoothstep(0.35, 0.95, y) * 0.7) * 1.45;
  vec3 col = mix(leafCol, petalCol, glow);
  gl_FragColor = vec4(col * alpha, alpha * (1.0 - 0.65 * glow));
}`;

// ---- 7. Sharp kinked dual-colour lightning (sky strikes + ground-skimming radial bolts)
const DUAL_BOLT_VS = /* glsl */`
attribute vec4 iA;           // start xyz, w: half-width (m)
attribute vec4 iB;           // end xyz, w: brightness (sign: >0 gold, <0 emerald)
varying vec2 vQ;
varying float vK, vEm;
void main() {
  vec4 a = viewMatrix * vec4(iA.xyz, 1.0), b = viewMatrix * vec4(iB.xyz, 1.0);
  vec4 p = mix(a, b, position.y);
  vec2 d = b.xy - a.xy; float l = length(d);
  vec2 n = l > 1e-5 ? vec2(-d.y, d.x) / l : vec2(1.0, 0.0);
  p.xy += n * position.x * iA.w;
  vQ = position.xy;
  vEm = iB.w < 0.0 ? 1.0 : 0.0;
  vK = abs(iB.w);
  gl_Position = projectionMatrix * p;
}`;
const DUAL_BOLT_FS = /* glsl */`
uniform vec3 uHeart, uGold, uEmerald;
varying vec2 vQ;
varying float vK, vEm;
void main() {
  float x = abs(vQ.x);
  float core = 1.0 - smoothstep(0.08, 0.22, x);
  float glow = exp(-x * 3.4) * 0.85;
  vec3 outer = mix(uGold, uEmerald, vEm);
  vec3 col = (uHeart * core * 1.75 + outer * glow * 1.2) * vK;
  gl_FragColor = vec4(col, 1.0);
}`;

export function createSerpentGrandFx({
  heightAt = () => 0,
  fog = { colour: [0.075, 0.125, 0.118], density: 0.0075 },
  sun = new THREE.Vector3(0.38, 0.82, 0.42).normalize(),
  seed = 19,
} = {}) {
  const rng = mulberry32(seed * 977 + 13);
  const object = new THREE.Group();
  object.name = 'serpentGrandFx';

  const fogVec = fog.colour.isVector3 ? fog.colour.clone() : new THREE.Vector3(...fog.colour);
  const fogD = { value: fog.density ?? 0.0075 };

  // shared lit-mist, sparks, anime star-glint + 3D blast-wave & ground aftermath kits
  const subFx = createRebirthFx({ fog: { colour: fogVec, density: fogD.value } });
  const waves = createVfxWaves({ heightAt, fog: { colour: fogVec, density: fogD.value }, seed: seed * 23 + 5 });
  const aftermath = createVfxAftermath({ heightAt, fog: { colour: fogVec, density: fogD.value }, seed: seed * 41 + 11 });
  object.add(subFx.object, waves.object, aftermath.object);

  // ---- 1. Earth crack disc
  const earth = brokenEarth();
  const earthU = {
    ...earthUniforms(earth),
    uR: { value: 7.5 }, uCrack: { value: 0 }, uBroken: { value: 0 }, uHeat: { value: 0 },
    uFade: { value: 0 }, uPulse: { value: 0 }, uTime: { value: 0 }, uMode: { value: 0 },
    uSeam: { value: col(GRAND_LOOK.seamDark) }, uScorch: { value: col(GRAND_LOOK.scorch) },
    uGoldHot: { value: col(GRAND_LOOK.whiteHot) }, uGold: { value: col(GRAND_LOOK.gold) },
    uEmerald: { value: col(GRAND_LOOK.emerald) },
  };
  const earthDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 26, 1, 1).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: earthU, vertexShader: EARTH_DISC_VS, fragmentShader: EARTH_DISC_FS,
      ...premulOver({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    }),
  );
  earthDisc.position.y = 0.03;
  earthDisc.renderOrder = 1;
  earthDisc.frustumCulled = false;
  earthDisc.visible = false;
  object.add(earthDisc);

  // ---- 2. Heaved broken-earth slabs
  const plateU = {
    ...earthUniforms(earth),
    uT: { value: -1 }, uSettle: { value: 0 }, uSink: { value: 0 },
    uSun: { value: sun.clone() }, uSide: { value: col(GRAND_LOOK.plateSide) },
    uSeamHot: { value: col(GRAND_LOOK.gold) }, uTint: { value: col(GRAND_LOOK.mintHot) },
    uGlow: { value: 0 }, uHeat: { value: 0 },
  };
  const platesMesh = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.ShaderMaterial({ uniforms: plateU, vertexShader: PLATE_VS, fragmentShader: PLATE_FS }),
  );
  platesMesh.frustumCulled = false;
  platesMesh.visible = false;
  object.add(platesMesh);

  let currentPlateSpec = null;
  function buildPlates(rMin, rMax) {
    currentPlateSpec = [rMin, rMax];
    const cells = earth.platesAround(0, 0, rMin, rMax);
    if (!cells.length) { platesMesh.userData.ready = false; return; }
    const rPlate = mulberry32(Math.round(rMin * 100 + rMax * 37) + 5);
    const pos = [], nor = [], pl = [], kind = [], ea = [], idx = [];
    const addV = (x, y, z, nx, ny, nz, cx, cz, when, d1, d2, side, gy, down, ex, ez) => {
      pos.push(x, y, z); nor.push(nx, ny, nz); pl.push(cx, cz, when, d1); kind.push(d2, side, gy, down); ea.push(ex, ez);
      return pos.length / 3 - 1;
    };
    for (const cell of cells) {
      const cx = cell.cx, cz = cell.cz;
      const rc = clamp((Math.hypot(cx, cz) - rMin) / Math.max(0.5, rMax - rMin), 0, 1);
      const gap = 0.035;
      const pts = cell.pts.map(([x, z]) => {
        const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz) || 1, k = Math.max(0, d - gap) / d;
        return [cx + dx * k, cz + dz * k, x, z];
      });
      const gy = heightAt(cx, cz) + 0.02;
      const th = 0.11 + rPlate() * 0.15, top = gy + th, foot = gy - 0.52;
      const when = 0.015 + rc * 0.15 + rPlate() * 0.04, d1 = rPlate(), d2 = rPlate();
      const t0 = pos.length / 3;
      addV(cx, top, cz, 0, 1, 0, cx, cz, when, d1, d2, 0, gy, 0, cx, cz);
      pts.forEach(([x, z, ex, ez]) => addV(x, top, z, 0, 1, 0, cx, cz, when, d1, d2, 0, gy, 0, ex, ez));
      for (let k = 0; k < pts.length; k++) idx.push(t0, t0 + 1 + (k + 1) % pts.length, t0 + 1 + k);
      for (let k = 0; k < pts.length; k++) {
        const [ax, az] = pts[k], [bx, bz] = pts[(k + 1) % pts.length];
        let nx = bz - az, nz = -(bx - ax);
        const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
        if (nx * (ax - cx) + nz * (az - cz) < 0) { nx = -nx; nz = -nz; }
        const a = addV(ax, top, az, nx, 0, nz, cx, cz, when, d1, d2, 1, gy, 0, 0, 0);
        const b = addV(bx, top, bz, nx, 0, nz, cx, cz, when, d1, d2, 1, gy, 0, 0, 0);
        const c = addV(ax, foot, az, nx, 0, nz, cx, cz, when, d1, d2, 1, gy, 1, 0, 0);
        const d = addV(bx, foot, bz, nx, 0, nz, cx, cz, when, d1, d2, 1, gy, 1, 0, 0);
        idx.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aPlate', new THREE.Float32BufferAttribute(pl, 4));
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 4));
    g.setAttribute('aEarth', new THREE.Float32BufferAttribute(ea, 2));
    g.setIndex(idx);
    platesMesh.geometry.dispose();
    platesMesh.geometry = g;
    platesMesh.userData.ready = idx.length > 0;
  }
  earth.ready.then(() => { if (currentPlateSpec) buildPlates(currentPlateSpec[0], currentPlateSpec[1]); });

  // ---- 3. 3D chiselled rock chunks (instanced, with real bounce)
  const MAX_ROCKS = 72;
  const rockGeo = new THREE.IcosahedronGeometry(0.5, 0);
  {
    const rp = rockGeo.attributes.position, rv = new THREE.Vector3(), rrk = mulberry32(71);
    for (let i = 0; i < rp.count; i++) {
      rv.fromBufferAttribute(rp, i);
      rv.multiplyScalar(0.82 + 0.34 * ((Math.sin(rv.x * 13 + rv.y * 7 + rv.z * 19) * 0.5 + 0.5) * 0.7 + rrk() * 0.3));
      rp.setXYZ(i, rv.x, rv.y, rv.z);
    }
    rockGeo.computeVertexNormals();
  }
  const rockMat = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: sun.clone() } },
    vertexShader: ROCK_VS, fragmentShader: ROCK_FS,
  });
  const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, MAX_ROCKS);
  rockMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rockMesh.frustumCulled = false;
  rockMesh.count = 0;
  {
    const rCols = GRAND_LOOK.rock.map(col);
    for (let i = 0; i < MAX_ROCKS; i++) rockMesh.setColorAt(i, rCols[i % rCols.length]);
    rockMesh.instanceColor.needsUpdate = true;
  }
  object.add(rockMesh);
  const rocks = [];
  function spawnRocks(count, rMin, rMax, upMin, upMax, outSpd, stay = false) {
    for (let i = 0; i < count; i++) {
      if (rocks.length >= MAX_ROCKS) rocks.shift();
      const a = rng() * TAU, r = mix(rMin, rMax, Math.sqrt(rng()));
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const sp = outSpd * (0.45 + 0.75 * rng());
      rocks.push({
        p: new THREE.Vector3(x, heightAt(x, z) + (stay ? 0.04 : 0.16), z),
        v: stay
          ? new THREE.Vector3((rng() - 0.5) * 0.8, 2.2 + rng() * 2.8, (rng() - 0.5) * 0.8)
          : new THREE.Vector3(Math.cos(a) * sp, mix(upMin, upMax, rng()), Math.sin(a) * sp),
        rot: new THREE.Vector3(rng() * 6, rng() * 6, rng() * 6),
        spin: new THREE.Vector3((rng() - 0.5) * 10, (rng() - 0.5) * 10, (rng() - 0.5) * 10),
        squash: new THREE.Vector3(0.8 + rng() * 0.5, 0.55 + rng() * 0.45, 0.8 + rng() * 0.5),
        size: stay ? (0.14 + rng() * 0.16) : (0.22 + rng() * 0.34),
        age: 0, life: stay ? (0.9 + rng() * 0.4) : (1.5 + rng() * 0.9),
        bounced: false,
      });
    }
  }

  // ---- 4. Canonical thicket-fx.js thorned vines (20 vines, one mesh + outline)
  const VINE_COUNT = 20;
  const vines = makeVines(VINE_COUNT, mulberry32(seed * 31 + 9), GRAND_LOOK.vine);
  vines.material.uniforms.uBurn.value = col(GRAND_LOOK.gold);
  vines.material.uniforms.uSun.value.copy(sun);
  vines.mesh.visible = vines.outline.visible = false;
  object.add(vines.mesh, vines.outline);
  const buildVine = vineBuilder(vines);
  const vineSpecs = [];
  function layoutVines(radius = 6.2) {
    vineSpecs.length = 0;
    const rv = mulberry32(seed * 53 + 7);
    for (let i = 0; i < VINE_COUNT; i++) {
      const spear = i >= VINE_COUNT - 4;
      const a = (i / VINE_COUNT) * TAU + (rv() - 0.5) * 0.26;
      const rr = spear ? radius * (0.55 + 0.25 * rv()) : radius * (0.18 + 0.72 * Math.sqrt(rv()));
      const fx = Math.cos(a) * rr, fz = Math.sin(a) * rr;
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const side = new THREE.Vector3(-out.z, 0, out.x);
      // lean outward first, then hook menacingly inward over the arena (spears stab low & outward)
      vineSpecs.push({
        foot: new THREE.Vector3(fx, heightAt(fx, fz) - 0.15, fz),
        plane: out,
        side,
        len: spear ? (4.6 + rv() * 1.8) : (5.4 + rv() * 4.0),
        thick: spear ? (0.24 + rv() * 0.08) : (0.28 + rv() * 0.14),
        lean: spear ? (0.85 + rv() * 0.25) : (0.22 + rv() * 0.34),
        curl: spear ? (-0.28 - rv() * 0.2) : (-1.15 - rv() * 0.75),
        wig: 0.35 + rv() * 0.45,
        sway: 0.16 + rv() * 0.14,
        swayW: 2.8 + rv() * 1.6,
        ph: rv() * TAU,
        spear,
        delay: (rr / radius) * 0.16 + rv() * 0.07,
      });
    }
  }
  layoutVines();

  // ---- 5. Celestial Rune Circles (ground, sky main, sky halo) + Volumetric God-Ray Cone
  const runeLookGround = { core: GRAND_LOOK.whiteHot, main: GRAND_LOOK.gold, deep: GRAND_LOOK.emerald };
  const runeLookSky    = { core: GRAND_LOOK.whiteHot, main: GRAND_LOOK.mint, deep: GRAND_LOOK.gold };
  const runeLookHalo   = { core: GRAND_LOOK.goldHot,  main: GRAND_LOOK.gold, deep: GRAND_LOOK.emerald };

  const picGround = runeCirclePicture('ground', { size: 1024, seed: 11 });
  const picSky    = runeCirclePicture('sky',    { size: 1024, seed: 23 });
  const picHalo   = runeCirclePicture('halo',   { size: 1024, seed: 37 });

  const cGround = createRuneCircle({ picture: picGround, look: runeLookGround, radius: 7.4, split: RUNE_SPLITS.ground });
  const cSky    = createRuneCircle({ picture: picSky,    look: runeLookSky,    radius: 6.8, split: RUNE_SPLITS.sky });
  const cHalo   = createRuneCircle({ picture: picHalo,   look: runeLookHalo,   radius: 10.2, split: RUNE_SPLITS.halo });
  cGround.position.y = 0.08; cSky.position.y = 16.5; cHalo.position.y = 19.6;
  cGround.renderOrder = 3; cSky.renderOrder = 4; cHalo.renderOrder = 4;
  cGround.visible = cSky.visible = cHalo.visible = false;
  object.add(cGround, cSky, cHalo);

  // Volumetric atmospheric god-ray cone beneath the sky rune seal
  const coneU = { uCol: { value: rgb(GRAND_LOOK.emerald) }, uGold: { value: rgb(GRAND_LOOK.gold) }, uA: { value: 0 }, uT: { value: 0 } };
  const coneGeo = new THREE.CylinderGeometry(6.4, 9.8, 19.5, 32, 1, true);
  coneGeo.translate(0, 9.75, 0);
  const coneMesh = new THREE.Mesh(
    coneGeo,
    new THREE.ShaderMaterial({
      uniforms: coneU,
      vertexShader: /* glsl */`
        varying vec2 vUv; varying vec3 vN, vV;
        void main() {
          vUv = uv;
          vec4 w = modelMatrix * vec4(position, 1.0);
          vN = normalize(mat3(modelMatrix) * normal);
          vV = normalize(cameraPosition - w.xyz);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */`
        ${NOISE}
        uniform vec3 uCol, uGold; uniform float uA, uT;
        varying vec2 vUv; varying vec3 vN, vV;
        void main() {
          float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.4);
          float shafts = 0.55 + 0.45 * sin(vUv.x * 62.8318 + uT * 0.9) * noise2(vec2(vUv.x * 12.0, vUv.y * 3.0 + uT * 0.7));
          float vFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          float s = edge * shafts * vFade * uA * 0.26;
          if (s < 0.002) discard;
          gl_FragColor = vec4(mix(uCol, uGold, vUv.y * 0.65) * s, 1.0);
        }`,
      side: THREE.DoubleSide,
      ...additive(),
    }),
  );
  coneMesh.frustumCulled = false;
  coneMesh.renderOrder = 3;
  coneMesh.visible = false;
  object.add(coneMesh);

  // ---- 6. Dual-Core Judgment Pillar
  const pillarU = {
    uBase: { value: new THREE.Vector3(0, 0, 0) },
    uH: { value: 20.0 }, uW0: { value: 9.6 }, uW1: { value: 7.4 },
    uHeart: { value: rgb(GRAND_LOOK.whiteHot) }, uGold: { value: rgb(GRAND_LOOK.gold) },
    uEmerald: { value: rgb(GRAND_LOOK.mint) }, uJade: { value: rgb(GRAND_LOOK.emerald) },
    uA: { value: 0 }, uT: { value: 0 }, uDrop: { value: 0 }, uThin: { value: 1 },
  };
  const pPlane = new THREE.PlaneGeometry(1, 1, 1, 24);
  pPlane.translate(0, 0.5, 0);
  const pillarMesh = new THREE.Mesh(
    pPlane,
    new THREE.ShaderMaterial({
      uniforms: pillarU, vertexShader: PILLAR_VS, fragmentShader: PILLAR_FS,
      side: THREE.DoubleSide, ...additive(),
    }),
  );
  pillarMesh.frustumCulled = false;
  pillarMesh.renderOrder = 7;
  pillarMesh.visible = false;
  object.add(pillarMesh);

  // ---- 7. Crisp Stepped Anime Spikes (up to 36 blades in 1 draw)
  const MAX_SPIKES = 36;
  const spkGeo = new THREE.InstancedBufferGeometry();
  const spkQuad = new THREE.PlaneGeometry(2, 1, 1, 6);
  spkQuad.translate(0, 0.5, 0);
  spkGeo.index = spkQuad.index;
  spkGeo.setAttribute('position', spkQuad.attributes.position);
  const spkDirLen = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPIKES * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const spkTiming = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPIKES * 4), 4).setUsage(THREE.DynamicDrawUsage);
  spkGeo.setAttribute('aDirLen', spkDirLen);
  spkGeo.setAttribute('aTiming', spkTiming);
  spkGeo.instanceCount = 0;
  const spkU = {
    uT: { value: 0 }, uOrigin: { value: new THREE.Vector3() }, uGain: { value: 1 },
    uHeart: { value: rgb(GRAND_LOOK.whiteHot) }, uGold: { value: rgb(GRAND_LOOK.gold) }, uEmerald: { value: rgb(GRAND_LOOK.mint) },
  };
  const spikeMesh = new THREE.Mesh(
    spkGeo,
    new THREE.ShaderMaterial({
      uniforms: spkU, vertexShader: ANIME_SPIKE_VS, fragmentShader: ANIME_SPIKE_FS,
      side: THREE.DoubleSide, ...additive(),
    }),
  );
  spikeMesh.frustumCulled = false;
  spikeMesh.renderOrder = 8;
  spikeMesh.visible = false;
  object.add(spikeMesh);

  function triggerSpikes(origin, count, opts = {}) {
    const n = Math.min(MAX_SPIKES, count);
    const rs = mulberry32((opts.seed ?? 17) * 131 + 3);
    for (let i = 0; i < n; i++) {
      const lowRing = i < Math.floor(n * 0.62);
      const a = (i / (lowRing ? Math.floor(n * 0.62) : Math.ceil(n * 0.38))) * TAU + (rs() - 0.5) * 0.24;
      const elev = lowRing ? (0.06 + rs() * 0.26) : (0.42 + rs() * 0.68);
      const ce = Math.cos(elev), se = Math.sin(elev);
      const len = (opts.len ?? 5.5) * (lowRing ? (0.85 + 0.5 * rs()) : (0.65 + 0.55 * rs()));
      const halfW = (opts.width ?? 0.55) * (0.7 + 0.6 * rs());
      const travel = (opts.travel ?? 4.5) * (0.7 + 0.6 * rs());
      const delay = rs() * (opts.stagger ?? 0.055);
      const tone = i % 3 === 0 ? 0.0 : (i % 3 === 1 ? 0.85 : 0.45);
      spkDirLen.array.set([Math.cos(a) * ce, se, Math.sin(a) * ce, len], i * 4);
      spkTiming.array.set([delay, halfW, travel, tone], i * 4);
    }
    spkDirLen.needsUpdate = spkTiming.needsUpdate = true;
    spkGeo.instanceCount = n;
    spkU.uOrigin.value.copy(origin);
    spkU.uT.value = 0;
    spkU.uGain.value = opts.gain ?? 1.0;
    spikeMesh.visible = true;
  }

  // ---- 8. Dynamic 3D Anime Ribbons (10 ribbons x 28 stations = 560 verts, 1 draw)
  const NRIB = 10, RSEG = 28, RVERTS = NRIB * RSEG * 2;
  const ribGeo = new THREE.BufferGeometry();
  const ribPos = new THREE.BufferAttribute(new Float32Array(RVERTS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const ribAttr = new THREE.BufferAttribute(new Float32Array(RVERTS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  {
    const idx = [];
    for (let r = 0; r < NRIB; r++) {
      for (let k = 0; k < RSEG - 1; k++) {
        const a = (r * RSEG + k) * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    ribGeo.setAttribute('position', ribPos);
    ribGeo.setAttribute('aRib', ribAttr);
    ribGeo.setIndex(idx);
  }
  const ribU = {
    uT: { value: 0 },
    uHeart: { value: rgb(GRAND_LOOK.whiteHot) }, uGold: { value: rgb(GRAND_LOOK.gold) },
    uEmerald: { value: rgb(GRAND_LOOK.mint) }, uJade: { value: rgb(GRAND_LOOK.emerald) },
  };
  const ribbonMesh = new THREE.Mesh(
    ribGeo,
    new THREE.ShaderMaterial({
      uniforms: ribU, vertexShader: RIBBON_VS, fragmentShader: RIBBON_FS,
      side: THREE.DoubleSide, ...additive(),
    }),
  );
  ribbonMesh.frustumCulled = false;
  ribbonMesh.renderOrder = 6;
  ribbonMesh.visible = false;
  object.add(ribbonMesh);

  const rPts = Array.from({ length: RSEG }, () => new THREE.Vector3());
  const vTmp = new THREE.Vector3(), vSide = new THREE.Vector3();
  function writeRibbon(rIdx, ptsFn, halfW, phase, signedAlpha, camera) {
    for (let k = 0; k < RSEG; k++) ptsFn(k / (RSEG - 1), rPts[k]);
    for (let k = 0; k < RSEG; k++) {
      const prev = rPts[Math.max(0, k - 1)], next = rPts[Math.min(RSEG - 1, k + 1)];
      vTmp.subVectors(next, prev);
      if (vTmp.lengthSq() < 1e-8) vTmp.set(0, 1, 0); else vTmp.normalize();
      if (camera) {
        vSide.subVectors(camera.position, rPts[k]).cross(vTmp);
        if (vSide.lengthSq() < 1e-6) vSide.set(1, 0, 0); else vSide.normalize();
      } else {
        vSide.set(-vTmp.z, 0.35, vTmp.x).normalize();
      }
      const u = k / (RSEG - 1);
      const w = halfW * Math.sin(Math.PI * u);
      for (let s = 0; s < 2; s++) {
        const vi = (rIdx * RSEG + k) * 2 + s;
        const sg = s ? 1 : -1;
        ribPos.array[vi * 3]     = rPts[k].x + vSide.x * sg * w;
        ribPos.array[vi * 3 + 1] = rPts[k].y + vSide.y * sg * w;
        ribPos.array[vi * 3 + 2] = rPts[k].z + vSide.z * sg * w;
        ribAttr.array[vi * 4]     = u;
        ribAttr.array[vi * 4 + 1] = sg;
        ribAttr.array[vi * 4 + 2] = phase;
        ribAttr.array[vi * 4 + 3] = signedAlpha;
      }
    }
  }
  function clearRibbonsFrom(startIdx) {
    for (let r = startIdx; r < NRIB; r++) {
      for (let k = 0; k < RSEG * 2; k++) {
        const vi = r * RSEG * 2 + k;
        ribPos.array[vi * 3 + 1] = -100;
        ribAttr.array[vi * 4 + 3] = 0;
      }
    }
  }

  // ---- 9. Instanced Anime Leaves & Celestial Petals (1,200 instances, 1 draw)
  const MAX_LEAVES = 1200;
  const lfGeo = new THREE.InstancedBufferGeometry();
  lfGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  lfGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const lfPos  = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LEAVES * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const lfDir  = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LEAVES * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const lfLook = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LEAVES * 4), 4).setUsage(THREE.DynamicDrawUsage);
  lfGeo.setAttribute('iPos', lfPos);
  lfGeo.setAttribute('iDir', lfDir);
  lfGeo.setAttribute('iLook', lfLook);
  lfGeo.instanceCount = 0;
  const lfU = {
    uSun: { value: sun.clone() },
    uLeaf0: { value: col('#1d6b41') }, uLeaf1: { value: col('#38a85c') }, uLeaf2: { value: col('#7ed968') },
    uGold: { value: rgb(GRAND_LOOK.gold) }, uMint: { value: rgb(GRAND_LOOK.mint) }, uHeart: { value: rgb(GRAND_LOOK.whiteHot) },
  };
  const leafMesh = new THREE.Mesh(
    lfGeo,
    new THREE.ShaderMaterial({
      uniforms: lfU, vertexShader: LEAF_PETAL_VS, fragmentShader: LEAF_PETAL_FS,
      side: THREE.DoubleSide, ...premulOver(),
    }),
  );
  leafMesh.frustumCulled = false;
  leafMesh.renderOrder = 5;
  leafMesh.visible = false;
  object.add(leafMesh);

  // pre-seeded particle state for tempest vortex & judgment petal shower
  const leafSeeds = Array.from({ length: MAX_LEAVES }, (_, i) => {
    const rl = mulberry32(i * 73 + 19);
    return {
      a0: rl() * TAU,
      h0: rl(),
      rJitter: 0.72 + 0.56 * rl(),
      spd: 0.82 + 0.42 * rl(),
      size: 0.16 + 0.20 * rl(),
      tone: rl(),
      glow: rl() < 0.24 ? 1 : 0,
      spin0: rl() * TAU,
      spinW: (rl() - 0.5) * 9,
      // burst state
      px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0,
    };
  });

  // ---- 10. Sovereign Spirit-Fire Tongues (serpent-spirit-fire.js shaders, 16 tongues x 10 pts)
  const NFIRES = 16, FK = 10, NFV = NFIRES * FK * 2;
  const fireGeo = new THREE.BufferGeometry();
  const fPos  = new THREE.BufferAttribute(new Float32Array(NFV * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const fDir  = new THREE.BufferAttribute(new Float32Array(NFV * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const fWide = new THREE.BufferAttribute(new Float32Array(NFV), 1).setUsage(THREE.DynamicDrawUsage);
  const fHot  = new THREE.BufferAttribute(new Float32Array(NFV), 1).setUsage(THREE.DynamicDrawUsage);
  const fFade = new THREE.BufferAttribute(new Float32Array(NFV), 1).setUsage(THREE.DynamicDrawUsage);
  {
    const aU = new Float32Array(NFV), aSd = new Float32Array(NFV), aSeed = new Float32Array(NFV), idx = [];
    for (let r = 0; r < NFIRES; r++) {
      for (let k = 0; k < FK; k++) for (let s = 0; s < 2; s++) {
        const v = (r * FK + k) * 2 + s;
        aU[v] = k / (FK - 1); aSd[v] = s ? 1 : -1; aSeed[v] = r * 2.71 + 0.9;
      }
      for (let k = 0; k < FK - 1; k++) { const a = (r * FK + k) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    fireGeo.setAttribute('position', fPos); fireGeo.setAttribute('aDir', fDir);
    fireGeo.setAttribute('aW', fWide); fireGeo.setAttribute('aHot', fHot); fireGeo.setAttribute('aFade', fFade);
    fireGeo.setAttribute('aU', new THREE.BufferAttribute(aU, 1));
    fireGeo.setAttribute('aSide', new THREE.BufferAttribute(aSd, 1));
    fireGeo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));
    fireGeo.setIndex(idx);
  }
  const fireU = {
    uCore: { value: rgb(GRAND_LOOK.goldHot) }, uBright: { value: rgb(GRAND_LOOK.gold) },
    uMid: { value: rgb(GRAND_LOOK.mint) }, uEdge: { value: rgb(GRAND_LOOK.jade) },
    uGlow: { value: rgb(GRAND_LOOK.emerald) }, uHaze: { value: fogVec }, uFogD: fogD,
    uTime: { value: 0 }, uFront: { value: 0.2 }, uRag: { value: 1.35 },
  };
  const fireMesh = new THREE.Mesh(
    fireGeo,
    new THREE.ShaderMaterial({
      uniforms: fireU, vertexShader: FIRE_VS, fragmentShader: FIRE_FS,
      side: THREE.DoubleSide, ...premulOver(),
    }),
  );
  fireMesh.frustumCulled = false;
  fireMesh.renderOrder = 5;
  fireMesh.visible = false;
  object.add(fireMesh);

  const fPts = Array.from({ length: FK }, () => new THREE.Vector3());
  function writeFlame(rIdx, pathFn, baseWidth, hot, fade) {
    for (let k = 0; k < FK; k++) pathFn(k / (FK - 1), fPts[k]);
    for (let k = 0; k < FK; k++) {
      const a = fPts[Math.max(0, k - 1)], b = fPts[Math.min(FK - 1, k + 1)];
      vTmp.subVectors(b, a);
      if (vTmp.lengthSq() < 1e-8) vTmp.set(0, 1, 0); else vTmp.normalize();
      const u = k / (FK - 1);
      const w = fade > 0.004 ? baseWidth * (1 - 0.35 * u) : 0;
      for (let s = 0; s < 2; s++) {
        const vi = (rIdx * FK + k) * 2 + s;
        fPos.array[vi * 3]     = fPts[k].x;
        fPos.array[vi * 3 + 1] = fPts[k].y;
        fPos.array[vi * 3 + 2] = fPts[k].z;
        fDir.array[vi * 3]     = vTmp.x;
        fDir.array[vi * 3 + 1] = vTmp.y;
        fDir.array[vi * 3 + 2] = vTmp.z;
        fWide.array[vi] = w;
        fHot.array[vi]  = hot;
        fFade.array[vi] = fade;
      }
    }
  }

  // ---- 11. Sharp Kinked Dual-Tone Lightning Pool (gold + emerald bolts, sky & ground-crawling)
  const MAX_SEGS = 420;
  const boltGeo = new THREE.InstancedBufferGeometry();
  boltGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  boltGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const bA = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SEGS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const bB = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SEGS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  boltGeo.setAttribute('iA', bA);
  boltGeo.setAttribute('iB', bB);
  boltGeo.instanceCount = 0;
  const boltU = {
    uHeart: { value: rgb(GRAND_LOOK.whiteHot) },
    uGold: { value: rgb(GRAND_LOOK.gold) },
    uEmerald: { value: rgb(GRAND_LOOK.mint) },
  };
  const boltMesh = new THREE.Mesh(
    boltGeo,
    new THREE.ShaderMaterial({
      uniforms: boltU, vertexShader: DUAL_BOLT_VS, fragmentShader: DUAL_BOLT_FS,
      side: THREE.DoubleSide, ...additive(),
    }),
  );
  boltMesh.frustumCulled = false;
  boltMesh.renderOrder = 9;
  boltMesh.visible = false;
  object.add(boltMesh);

  const activeBolts = [];
  function buildKinkedBolt(from, to, opts = {}) {
    const rb = mulberry32((opts.seed ?? Math.floor(rng() * 1e6)) + 1);
    const groundCrawl = !!opts.ground;
    const steps = opts.steps ?? (groundCrawl ? 11 : 14);
    const kink = opts.kink ?? (groundCrawl ? 0.85 : 0.65);
    const width = opts.width ?? 0.55;
    const emerald = !!opts.emerald;
    const main = [from.clone()];
    const dir = new THREE.Vector3().subVectors(to, from);
    const totalLen = dir.length() || 1;
    dir.divideScalar(totalLen);
    const perp1 = new THREE.Vector3(-dir.z, 0, dir.x);
    if (perp1.lengthSq() < 1e-4) perp1.set(1, 0, 0); else perp1.normalize();
    const perp2 = new THREE.Vector3().crossVectors(dir, perp1).normalize();

    for (let i = 1; i < steps; i++) {
      const u = i / steps;
      const env = Math.sin(Math.PI * u);
      const off1 = (rb() - 0.5) * 2 * kink * env * (totalLen * 0.12);
      const off2 = groundCrawl ? (rb() * 0.45) : ((rb() - 0.5) * 2 * kink * env * (totalLen * 0.1));
      const p = from.clone().lerp(to, u).addScaledVector(perp1, off1);
      if (groundCrawl) p.y = heightAt(p.x, p.z) + 0.14 + off2;
      else p.addScaledVector(perp2, off2);
      main.push(p);
    }
    main.push(to.clone());

    const segs = [];
    for (let i = 1; i < main.length; i++) {
      const u = i / main.length;
      segs.push([main[i - 1], main[i], width * (1 - 0.45 * u), 1.0, (i - 1) / main.length]);
    }
    const branches = opts.branches ?? 3;
    for (let k = 0; k < branches; k++) {
      const idx0 = 2 + Math.floor(rb() * Math.max(1, main.length - 5));
      const p0 = main[idx0];
      const brLen = totalLen * (0.22 + 0.22 * rb());
      const sideSign = (k % 2 ? 1 : -1) * (0.55 + 0.5 * rb());
      const pEnd = p0.clone().addScaledVector(dir, brLen * 0.75).addScaledVector(perp1, brLen * sideSign);
      if (groundCrawl) pEnd.y = heightAt(pEnd.x, pEnd.z) + 0.1;
      else pEnd.y -= brLen * 0.25 * rb();
      const bSteps = 5;
      let prev = p0;
      for (let j = 1; j <= bSteps; j++) {
        const bu = j / bSteps;
        const bp = p0.clone().lerp(pEnd, bu).addScaledVector(perp1, (rb() - 0.5) * brLen * 0.22 * Math.sin(Math.PI * bu));
        if (groundCrawl) bp.y = heightAt(bp.x, bp.z) + 0.1 + 0.18 * rb();
        segs.push([prev, bp, width * 0.52 * (1 - 0.65 * bu), 0.72, idx0 / main.length + bu * 0.25]);
        prev = bp;
      }
    }
    return { segs, emerald };
  }

  function addBolt(from, to, opts = {}) {
    if (activeBolts.length >= 28) activeBolts.shift();
    const seed0 = opts.seed ?? Math.floor(rng() * 1e6);
    const b = {
      from: from.clone(), to: to.clone(), opts: { ...opts, seed: seed0 },
      t: 0, life: opts.life ?? 0.5, speed: opts.crawlSpeed ?? 0,
      built: null, flickStep: 0,
    };
    b.built = buildKinkedBolt(b.from, b.to, b.opts);
    activeBolts.push(b);
  }

  // ---- state & dynamic light readout
  const light = { at: new THREE.Vector3(0, 3, 0), col: rgb(GRAND_LOOK.gold), power: 0, radius: 18 };
  let active = null, time = 0, shake = 0, flash = 0;
  let evDone = {};
  const mtx = new THREE.Matrix4(), qt = new THREE.Quaternion(), eul = new THREE.Euler(), sc = new THREE.Vector3();
  const P1 = new THREE.Vector3(), P2 = new THREE.Vector3();

  function hideAll() {
    subFx.clear();
    waves.clear();
    aftermath.clear();
    rocks.length = 0; rockMesh.count = 0; rockMesh.instanceMatrix.needsUpdate = true;
    activeBolts.length = 0; boltGeo.instanceCount = 0; boltMesh.visible = false;
    earthDisc.visible = false;
    platesMesh.visible = false;
    vines.mesh.visible = vines.outline.visible = false;
    cGround.visible = cSky.visible = cHalo.visible = false;
    coneMesh.visible = false;
    pillarMesh.visible = false;
    spikeMesh.visible = false; spkGeo.instanceCount = 0;
    ribbonMesh.visible = false;
    leafMesh.visible = false; lfGeo.instanceCount = 0;
    fireMesh.visible = false;
    light.power = 0; shake = 0; flash = 0;
  }

  function play(name) {
    if (!GRAND_MOVES[name]) return false;
    hideAll();
    active = name;
    time = 0;
    evDone = { auxT: 0, boltT: 0, puffT: 0 };

    if (name === 'judgment') {
      earthDisc.visible = true;
      earthU.uMode.value = 0; earthU.uR.value = 7.6;
      cGround.visible = cSky.visible = cHalo.visible = true;
      coneMesh.visible = true;
      ribbonMesh.visible = true;
    } else if (name === 'tempest') {
      ribbonMesh.visible = true;
      leafMesh.visible = true;
      fireMesh.visible = true;
      subFx.glow(P1.set(0, 4.2, 0), { size: 10, life: 0.9, colour: [0.45, 1.0, 0.72], power: 1.1 });
      // Swirling 3D curl-noise emerald-gold fluid streams spiraling around the tornado's foot!
      aftermath.fluid([0, 0.12, 0], {
        radius: 6.6, duration: 4.55, count: 150, speed: 2.4, swirl: 3.4, rate: 58,
        core: GRAND_LOOK.deepJade, mid: GRAND_LOOK.emerald, spray: GRAND_LOOK.mintHot,
        glowCol: GRAND_LOOK.gold, base: '#071510', glow: 0.78,
      });
    } else if (name === 'cataclysm') {
      // Heavy earth-slam move: keeps broken rock slabs + canonical thicket vines!
      buildPlates(0.7, 6.4);
      layoutVines(6.2);
      earthDisc.visible = true;
      earthU.uMode.value = 0; earthU.uR.value = 7.0;
      spawnRocks(22, 0.5, 5.8, 1.5, 3.2, 1.0, true);
    } else if (name === 'impact') {
      earthDisc.visible = true;
      earthU.uMode.value = 1; earthU.uR.value = 9.2;
      triggerImmediatImpact();
    }
    return true;
  }

  function triggerImmediatImpact() {
    const O = P1.set(0, 0.65, 0);
    subFx.glow(O, { size: 10.5, life: 0.55, grow: 0.35, colour: [1.0, 0.84, 0.36], power: 1.05 });
    subFx.glint(P2.set(0, 1.15, 0), { size: 5.8, life: 0.5, stretch: 11, colour: [1.0, 0.92, 0.58], power: 1.35 });
    subFx.glint(P2.set(0, 1.15, 0), { size: 3.4, life: 0.42, stretch: 4.5, colour: [0.45, 1.0, 0.75], power: 1.15 });
    triggerSpikes(P2.set(0, 0.55, 0), 24, { len: 6.8, width: 0.44, travel: 5.6, stagger: 0.035, gain: 1.15, seed: Math.floor(rng() * 999) });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + (rng() - 0.5) * 0.25;
      const reach = 8.2 + rng() * 3.8;
      addBolt(
        P1.set(Math.cos(a) * 0.6, 0.25, Math.sin(a) * 0.6),
        P2.set(Math.cos(a) * reach, 0.12, Math.sin(a) * reach),
        { ground: true, life: 0.62 + rng() * 0.28, width: 0.48, branches: 3, crawlSpeed: 34, emerald: i % 2 === 1 },
      );
    }
    subFx.sparks(P1.set(0, 0.4, 0), { count: 85, speed: 22, up: 0.65, life: 1.45, size: 0.19, gravity: 8.5, colour: [1.0, 0.84, 0.38], power: 1.3 });
    subFx.sparks(P1.set(0, 0.6, 0), { count: 45, speed: 17, up: 0.85, life: 1.55, size: 0.17, gravity: 5.5, colour: [0.42, 1.0, 0.72], power: 1.25 });

    // Dynamic 3D Unreal Blast Waves (Glassy Air Dome + Eroded Energy Crown + Rolling Smoke Wave, zero flat rings & zero rock chunks!)
    waves.air([0, 0.35, 0], {
      radius: 13.8, height: 7.4, life: 0.74,
      core: GRAND_LOOK.whiteHot, edge: GRAND_LOOK.mint, refract: 0.028,
    });
    waves.energy([0, 0.22, 0], {
      radius: 11.6, height: 2.45, life: 0.78, layers: 2, splash: 75,
      core: GRAND_LOOK.whiteHot, mid: GRAND_LOOK.gold, edge: GRAND_LOOK.emerald, spray: GRAND_LOOK.goldHot,
    });
    waves.smoke([0, 0.28, 0], {
      radius: 10.8, count: 14, life: 2.15, heat: 1.05,
      core: GRAND_LOOK.gold, edge: GRAND_LOOK.emerald, smoke: GRAND_LOOK.dust,
    });

    // Lingering 3D Curl-Noise Fluid Splash + Simmering Plasma Pockets!
    aftermath.fluid([0, 0.08, 0], {
      radius: 6.8, duration: 2.75, count: 155, speed: 9.0, swirl: 2.4, spawnInner: true,
      core: GRAND_LOOK.deepJade, mid: GRAND_LOOK.emerald, spray: GRAND_LOOK.goldHot,
      glowCol: GRAND_LOOK.gold, base: '#081510', glow: 0.82,
    });
    aftermath.plasma([0, 0.04, 0], {
      radius: 6.6, duration: 2.75, bed: false, arcRate: 16, vapRate: 10,
      core: GRAND_LOOK.whiteHot, mid: GRAND_LOOK.gold, edge: GRAND_LOOK.mint,
    });

    ribbonMesh.visible = true;
    shake = 1.0; flash = 0.38;
  }

  // ---- per-effect simulation
  function tickJudgment(dt, t, camera) {
    const T_HIT = 1.25, T_END_BEAM = 3.35;
    earthU.uTime.value = t;
    coneU.uT.value = t;
    pillarU.uT.value = t;
    ribU.uT.value = t;

    const open = smooth(0.0, 0.95, t);
    const broken = smooth(T_END_BEAM, T_END_BEAM + 1.35, t);
    const pulse = smooth(0.95, T_HIT, t) * (1 - smooth(T_HIT, T_HIT + 0.35, t)) * 1.4;
    const cAlpha = smooth(0.0, 0.2, t) * (1 - smooth(4.5, 5.5, t));
    cGround.userData.set({
      open, spin: [t * 0.42, -t * 0.68, t * 0.95],
      alpha: cAlpha * (1 - 0.45 * smooth(T_HIT, T_HIT + 0.3, t)),
      pulse, broken: smooth(T_END_BEAM + 0.3, T_END_BEAM + 1.7, t),
      fill: 0.25 * smooth(0.5, T_HIT, t) * (1 - smooth(T_HIT + 0.2, T_HIT + 0.8, t)),
    });
    cSky.userData.set({
      open: smooth(0.08, 1.0, t), spin: [-t * 0.55, t * 0.85, -t * 1.15],
      alpha: cAlpha, pulse: pulse * 1.2, broken, fill: 0.35 * smooth(0.8, T_HIT, t) * (1 - broken),
    });
    cHalo.userData.set({
      open: smooth(0.18, 1.1, t), spin: [t * 0.3, -t * 0.48, t * 0.65],
      alpha: cAlpha * 0.9, pulse, broken: smooth(T_END_BEAM - 0.1, T_END_BEAM + 1.2, t), fill: 0,
    });

    coneU.uA.value = smooth(0.25, 1.1, t) * (1 - smooth(T_END_BEAM + 0.2, T_END_BEAM + 1.4, t)) * (t >= T_HIT && t < T_END_BEAM ? 1.35 : 0.85);

    if (!evDone.preGlint && t >= 1.05) {
      evDone.preGlint = true;
      subFx.glint(P1.set(0, 16.5, 0), { size: 7.5, life: 0.45, stretch: 11, colour: [1.0, 0.92, 0.55], power: 1.4 });
      subFx.sparks(P1.set(0, 0.4, 0), { count: 35, speed: 5, up: 2.2, spread: 5.5, life: 1.1, size: 0.16, gravity: -3.5, colour: [0.5, 1.0, 0.78] });
    }

    // Main pillar strike! (Celestial Glassy Halo Dome + Eroded Golden Crown + Sanctified Ground Flames, zero rock chunks!)
    if (!evDone.hit && t >= T_HIT) {
      evDone.hit = true;
      pillarMesh.visible = true;
      triggerSpikes(P1.set(0, 0.45, 0), 22, { len: 6.4, width: 0.44, travel: 4.8, stagger: 0.05, gain: 1.12, seed: 41 });
      subFx.glow(P1.set(0, 1.4, 0), { size: 14, life: 1.0, grow: 0.35, colour: [1.0, 0.86, 0.42], power: 1.1 });
      subFx.glint(P1.set(0, 1.2, 0), { size: 6.8, life: 0.6, stretch: 12, colour: [1.0, 0.95, 0.68], power: 1.35 });
      subFx.sparks(P1.set(0, 0.8, 0), { count: 95, speed: 22, up: 0.8, life: 1.6, size: 0.2, gravity: 7.5, colour: [1.0, 0.84, 0.38], power: 1.35 });

      waves.air([0, 0.35, 0], {
        radius: 14.2, height: 8.2, life: 0.78,
        core: GRAND_LOOK.whiteHot, edge: GRAND_LOOK.gold, refract: 0.026,
      });
      waves.energy([0, 0.22, 0], {
        radius: 11.8, height: 2.6, life: 0.85, layers: 2, splash: 70,
        core: GRAND_LOOK.whiteHot, mid: GRAND_LOOK.gold, edge: GRAND_LOOK.mint, spray: GRAND_LOOK.goldHot,
      });
      waves.smoke([0, 0.3, 0], {
        radius: 11.0, count: 14, life: 2.35, heat: 1.1,
        core: GRAND_LOOK.gold, edge: GRAND_LOOK.emerald, smoke: GRAND_LOOK.mist,
      });
      aftermath.flames([0, 0.06, 0], {
        radius: 6.2, duration: 4.1, tintMix: 0.48, bed: false, spots: 12, rate: 52, burst: 36,
        core: GRAND_LOOK.whiteHot, mid: GRAND_LOOK.gold, edge: GRAND_LOOK.mint,
      });

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + rng() * 0.3;
        addBolt(P1.set(0, 1.2, 0), P2.set(Math.cos(a) * 7.8, 0.15, Math.sin(a) * 7.8), { ground: true, life: 0.65, width: 0.45, branches: 2, crawlSpeed: 28, emerald: i % 2 === 0 });
      }
      shake = 1.0; flash = 0.42;
    }

    if (t >= T_HIT) {
      const since = t - T_HIT;
      pillarU.uDrop.value = clamp(since / 0.075, 0, 1);
      const ending = smooth(T_END_BEAM - 0.35, T_END_BEAM + 0.2, t);
      pillarU.uThin.value = mix(1.0 + 0.14 * Math.sin(since * 22), 0.06, ending);
      pillarU.uA.value = (1 - smooth(T_END_BEAM, T_END_BEAM + 0.25, t)) * 1.15;
      pillarMesh.visible = pillarU.uA.value > 0.005;
      spkU.uT.value = since;

      if (t < T_END_BEAM - 0.2) {
        evDone.boltT -= dt;
        if (evDone.boltT <= 0) {
          evDone.boltT = 0.34;
          const a = rng() * TAU;
          addBolt(P1.set(Math.cos(a) * 4.2, 16.5, Math.sin(a) * 4.2), P2.set(Math.cos(a + 0.8) * 3.2, 0.3, Math.sin(a + 0.8) * 3.2),
            { life: 0.36, width: 0.55, branches: 3, emerald: rng() < 0.5 });
        }
      }
    }

    const ribA = smooth(0.15, 0.7, t) * (1 - smooth(T_END_BEAM - 0.1, T_END_BEAM + 0.5, t));
    ribbonMesh.visible = ribA > 0.005;
    if (ribbonMesh.visible) {
      const growH = t < T_HIT ? mix(1.5, 16.5, smooth(0.1, T_HIT, t)) : 19.2;
      const baseR = t < T_HIT ? mix(6.2, 2.2, smooth(0.2, T_HIT, t)) : (2.7 + 0.35 * Math.sin(t * 7));
      for (let r = 0; r < 5; r++) {
        const a0 = (r / 5) * TAU + t * (t < T_HIT ? 2.4 : -4.2);
        const isGold = r % 2 === 0;
        writeRibbon(r, (u, out) => {
          const rad = baseR * (1 + 0.35 * Math.sin(u * Math.PI)) * (t < T_HIT ? (1 - 0.45 * u) : 1);
          const ang = a0 + u * 5.2;
          out.set(Math.cos(ang) * rad, 0.2 + u * growH, Math.sin(ang) * rad);
        }, t < T_HIT ? 0.36 : 0.52, r * 0.23, (isGold ? -1 : 1) * ribA * 0.95, camera);
      }
      clearRibbonsFrom(5);
      ribPos.needsUpdate = ribAttr.needsUpdate = true;
    }

    const NPETAL = 560;
    if (t >= T_END_BEAM - 0.05) {
      if (!evDone.petalsInit) {
        evDone.petalsInit = true;
        for (let i = 0; i < NPETAL; i++) {
          const s = leafSeeds[i];
          const inSky = i < 240;
          const rr = inSky ? (1.0 + Math.sqrt(s.h0) * 9.8) : (0.6 + Math.pow(s.rJitter - 0.4, 1.2) * 5.6);
          s.px = Math.cos(s.a0) * rr;
          s.pz = Math.sin(s.a0) * rr;
          s.py = inSky ? (15.8 + (i % 7) * 0.65) : (1.2 + s.h0 * 17.5);
          const outSpd = inSky ? (0.8 + s.spd * 2.0) : (1.6 + s.spd * 2.8);
          s.vx = Math.cos(s.a0) * outSpd - Math.sin(s.a0) * 1.4;
          s.vz = Math.sin(s.a0) * outSpd + Math.cos(s.a0) * 1.4;
          s.vy = -(1.4 + s.spd * 3.6);
        }
      }
      leafMesh.visible = true;
      const pFade = smooth(T_END_BEAM - 0.05, T_END_BEAM + 0.35, t) * (1 - smooth(4.9, 5.75, t));
      for (let i = 0; i < NPETAL; i++) {
        const s = leafSeeds[i];
        s.vx += Math.sin(t * 1.7 + s.a0) * 1.8 * dt;
        s.vz += Math.cos(t * 1.5 + s.spin0) * 1.8 * dt;
        s.vy = mix(s.vy, -(1.6 + s.spd * 1.8), Math.min(1, dt * 1.8));
        s.px += s.vx * dt; s.py = Math.max(0.08, s.py + s.vy * dt); s.pz += s.vz * dt;
        lfPos.array.set([s.px, s.py, s.pz, s.size * 0.9], i * 4);
        lfDir.array.set([s.vx * 0.35 + 0.2, 0.85, s.vz * 0.35, s.spin0 + t * s.spinW * 0.45], i * 4);
        lfLook.array.set([s.tone, 1.0, pFade * (0.65 + 0.35 * Math.sin(t * 5 + s.a0)), 0], i * 4);
      }
      lfGeo.instanceCount = NPETAL;
      lfPos.needsUpdate = lfDir.needsUpdate = lfLook.needsUpdate = true;
    }

    earthU.uPulse.value = smooth(0.1, 1.0, t) * (1 - smooth(T_HIT, T_HIT + 0.3, t));
    earthU.uCrack.value = t < T_HIT ? 0.55 * smooth(0.25, T_HIT, t) : 1.0;
    earthU.uBroken.value = smooth(T_HIT, T_HIT + 0.14, t) * 0.55;
    earthU.uHeat.value = t < T_HIT ? 0.55 * smooth(0.3, T_HIT, t) : (1.25 * (1 - smooth(T_HIT + 0.6, 4.6, t)));
    earthU.uFade.value = smooth(0.1, 0.35, t) * (1 - smooth(4.6, 5.7, t));

    light.at.set(0, 2.5, 0);
    if (t < T_HIT) {
      light.col.set(0.35, 0.95, 0.68);
      light.power = 0.75 * smooth(0.1, T_HIT, t);
      light.radius = 16;
    } else if (t < T_END_BEAM + 0.2) {
      light.col.set(0.95, 0.88, 0.48);
      light.power = 2.2 * (1 - smooth(T_END_BEAM - 0.2, T_END_BEAM + 0.25, t));
      light.radius = 26;
    } else {
      light.col.set(0.45, 0.95, 0.68);
      light.power = 0.75 * (1 - smooth(4.4, 5.7, t));
      light.radius = 18;
    }

    return t < T_HIT
      ? 'เปิดวงเวทรูน 3 ชั้น + รวบรวมเกลียวแสงมรกต-ทอง…'
      : t < T_END_BEAM
        ? 'เสาแสงพิพากษาถล่ม! คลื่นใสศักดิ์สิทธิ์ + เปลวไฟทอง-มรกตลุกบนพื้น'
        : 'เปลวไฟศักดิ์สิทธิ์ลุกค้างท่ามกลางกลีบแสงโปรยปราย';
  }

  function tickTempest(dt, t, camera) {
    const T_BURST = 4.45;
    ribU.uT.value = t;
    fireU.uTime.value = t;

    const buildK = smooth(0.0, 0.85, t);
    const inBurst = t >= T_BURST;
    const burstFade = 1 - smooth(T_BURST + 0.55, 5.95, t);

    // Final outward detonation at T_BURST: Glassy Wind Dome + Rolling Mist Vortex + Splash Fluid!
    if (!evDone.burst && inBurst) {
      evDone.burst = true;
      const C = P1.set(0, 5.8, 0);
      subFx.glow(C, { size: 13, life: 0.85, grow: 0.4, colour: [0.45, 1.0, 0.72], power: 1.05 });
      subFx.glint(C, { size: 7.2, life: 0.6, stretch: 11, colour: [1.0, 0.92, 0.55], power: 1.35 });
      triggerSpikes(C, 22, { len: 7.2, width: 0.42, travel: 6.5, stagger: 0.03, gain: 1.08, seed: 88 });
      subFx.sparks(C, { count: 95, speed: 24, up: 0.2, life: 1.4, size: 0.18, gravity: 4.5, colour: [1.0, 0.86, 0.42], power: 1.3 });

      waves.air([0, 1.5, 0], {
        radius: 14.5, height: 8.5, life: 0.78,
        core: GRAND_LOOK.mintHot, edge: GRAND_LOOK.emerald, refract: 0.026,
      });
      waves.energy([0, 0.45, 0], {
        radius: 12.4, height: 2.8, life: 0.82, layers: 2, splash: 75,
        core: GRAND_LOOK.whiteHot, mid: GRAND_LOOK.mint, edge: GRAND_LOOK.gold, spray: GRAND_LOOK.mintHot,
      });
      waves.smoke([0, 0.4, 0], {
        radius: 11.8, count: 16, life: 2.1, heat: 1.0,
        core: GRAND_LOOK.mint, edge: GRAND_LOOK.emerald, smoke: GRAND_LOOK.mist,
      });
      aftermath.impulse([0, 2.2, 0], { strength: 16.5, up: 3.6 });
      aftermath.fluid([0, 0.10, 0], {
        radius: 7.4, duration: 1.5, count: 140, speed: 8.5, swirl: 3.0, spawnInner: true,
        core: GRAND_LOOK.deepJade, mid: GRAND_LOOK.emerald, spray: GRAND_LOOK.mintHot,
        glowCol: GRAND_LOOK.gold, base: '#071510', glow: 0.82,
      });

      for (let i = 0; i < MAX_LEAVES; i++) {
        const s = leafSeeds[i];
        const outR = Math.hypot(s.px, s.pz) || 1;
        const sp = 14 + s.spd * 12;
        s.vx = (s.px / outR) * sp + (rng() - 0.5) * 4;
        s.vz = (s.pz / outR) * sp + (rng() - 0.5) * 4;
        s.vy = 2.5 + (s.h0 - 0.35) * 9;
      }
      shake = 0.85; flash = 0.32;
    }
    if (inBurst) spkU.uT.value = t - T_BURST;

    const H_MAX = 15.5;
    const leafAlpha = smooth(0.0, 0.35, t) * burstFade;
    for (let i = 0; i < MAX_LEAVES; i++) {
      const s = leafSeeds[i];
      if (!inBurst) {
        const hNorm = (s.h0 + t * 0.38 * s.spd) % 1;
        const y = 0.25 + hNorm * H_MAX * (0.35 + 0.65 * buildK);
        const funnelR = (1.35 + 6.4 * Math.pow(hNorm, 1.25)) * s.rJitter * (0.35 + 0.65 * buildK);
        const omega = (8.8 - 4.4 * hNorm) * s.spd;
        const ang = s.a0 + t * omega - hNorm * 3.8;
        const px = Math.cos(ang) * funnelR, pz = Math.sin(ang) * funnelR;
        s.px = px; s.py = y; s.pz = pz;
        const tx = -Math.sin(ang) * funnelR * omega, tz = Math.cos(ang) * funnelR * omega, ty = 4.2;
        lfPos.array.set([px, y, pz, s.size * (0.85 + 0.35 * hNorm)], i * 4);
        lfDir.array.set([tx, ty, tz, s.spin0 + t * s.spinW], i * 4);
        lfLook.array.set([s.tone, s.glow, leafAlpha, 0], i * 4);
      } else {
        s.vx *= Math.exp(-1.6 * dt); s.vz *= Math.exp(-1.6 * dt);
        s.vy = mix(s.vy, -2.6, Math.min(1, dt * 2.2));
        s.px += s.vx * dt; s.py = Math.max(0.08, s.py + s.vy * dt); s.pz += s.vz * dt;
        lfPos.array.set([s.px, s.py, s.pz, s.size], i * 4);
        lfDir.array.set([s.vx, s.vy + 1.5, s.vz, s.spin0 + t * s.spinW * 0.6], i * 4);
        lfLook.array.set([s.tone, Math.max(s.glow, 0.55), leafAlpha, 0], i * 4);
      }
    }
    lfGeo.instanceCount = MAX_LEAVES;
    lfPos.needsUpdate = lfDir.needsUpdate = lfLook.needsUpdate = true;

    const ribA = smooth(0.1, 0.65, t) * (1 - smooth(T_BURST, T_BURST + 0.45, t));
    ribbonMesh.visible = ribA > 0.005;
    if (ribbonMesh.visible) {
      const expand = inBurst ? 1 + (t - T_BURST) * 2.8 : 1;
      for (let r = 0; r < 8; r++) {
        const a0 = (r / 8) * TAU + t * 5.2;
        const hLo = (r % 4) * 0.8, hSpan = 11.5 + (r % 3) * 1.8;
        const isGold = r % 3 === 0;
        writeRibbon(r, (u, out) => {
          const y = (hLo + u * hSpan) * (0.4 + 0.6 * buildK);
          const hn = clamp(y / H_MAX, 0, 1);
          const rad = (1.5 + 6.6 * Math.pow(hn, 1.2)) * expand;
          const ang = a0 + u * 4.6;
          out.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
        }, 0.58, r * 0.19, (isGold ? -1 : 1) * ribA * 0.92, camera);
      }
      clearRibbonsFrom(8);
      ribPos.needsUpdate = ribAttr.needsUpdate = true;
    }

    const fireShow = smooth(0.25, 0.9, t) * (1 - smooth(T_BURST - 0.05, T_BURST + 0.35, t));
    fireMesh.visible = fireShow > 0.005;
    if (fireMesh.visible) {
      for (let r = 0; r < NFIRES; r++) {
        if (r >= 10) { writeFlame(r, (_u, out) => out.set(0, -50, 0), 0, 0, 0); continue; }
        const baseAng = (r / 10) * TAU + t * 3.8;
        const y0 = 0.3 + (r % 5) * 2.1;
        const tall = 4.2 + (r % 3) * 1.1;
        writeFlame(r, (u, out) => {
          const y = y0 + u * tall;
          const hn = clamp(y / H_MAX, 0, 1);
          const rad = 1.15 + 3.8 * Math.pow(hn, 1.15) + 0.25 * Math.sin(t * 6 + r + u * 4);
          const ang = baseAng + u * 1.9;
          out.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
        }, 0.68, 1.15, fireShow * 0.85);
      }
      fPos.needsUpdate = fDir.needsUpdate = fWide.needsUpdate = fHot.needsUpdate = fFade.needsUpdate = true;
    }

    if (!inBurst && t > 0.55) {
      evDone.boltT -= dt;
      if (evDone.boltT <= 0) {
        evDone.boltT = 0.42;
        const a = rng() * TAU;
        addBolt(
          P1.set(Math.cos(a) * 3.8, 15.8, Math.sin(a) * 3.8),
          P2.set(Math.cos(a + 1.4) * 1.6, 0.25, Math.sin(a + 1.4) * 1.6),
          { life: 0.38, width: 0.65, branches: 4, emerald: rng() < 0.45 },
        );
        subFx.glint(P1.set(0, 4.5 + rng() * 5, 0), { size: 3.4, life: 0.4, stretch: 8, colour: [1.0, 0.9, 0.5], power: 1.1 });
        shake = Math.max(shake, 0.26);
      }
    }

    light.at.set(0, 4.5, 0);
    light.col.set(0.45, 0.98, 0.66);
    light.power = (inBurst ? 2.1 * burstFade : 1.35 * buildK) * (0.9 + 0.1 * Math.sin(t * 14));
    light.radius = 22;

    return t < 0.85
      ? 'กระแสลมมรกต + สายฟลูอิดหมุนรวบใบไม้ขึ้นจากพื้น…'
      : !inBurst
        ? 'มหาพายุใบไม้ 1,200 ใบ + บ่อฟลูอิดมรกตไหลวนรอบฐานพายุ!'
        : 'พายุระเบิดคลื่นใส + สะบัดหยดฟลูอิดและใบไม้เรืองแสง!';
  }

  function tickCataclysm(dt, t) {
    const T_ERUPT = 1.12, T_SINK = 3.55;
    earthU.uTime.value = t;
    fireU.uTime.value = t;

    if (t < T_ERUPT) {
      evDone.puffT -= dt;
      if (evDone.puffT <= 0) {
        evDone.puffT = 0.12;
        const a = rng() * TAU, r = rng() * 5.5 * smooth(0.1, T_ERUPT, t);
        subFx.sparks(P1.set(Math.cos(a) * r, 0.15, Math.sin(a) * r), { count: 4, speed: 3.5, up: 1.8, life: 0.75, size: 0.15, gravity: 2.0, colour: [1.0, 0.85, 0.38] });
      }
      shake = Math.max(shake, 0.16 * smooth(0.3, T_ERUPT, t));
    }

    // Main Cataclysm Eruption: Heavy Earth Slam keeps broken rock slabs + 20 canonical vines + Rolling Dust Wave + Cursed Fluid!
    if (!evDone.erupt && t >= T_ERUPT) {
      evDone.erupt = true;
      vines.mesh.visible = vines.outline.visible = true;
      if (platesMesh.userData.ready) platesMesh.visible = true;
      spawnRocks(34, 0.6, 6.0, 7.5, 16.0, 7.5, false);
      triggerSpikes(P1.set(0, 0.5, 0), 22, { len: 5.6, width: 0.5, travel: 3.8, stagger: 0.05, gain: 1.1, seed: 63 });
      subFx.glow(P1.set(0, 1.6, 0), { size: 20, life: 0.9, grow: 0.4, colour: [0.55, 1.0, 0.68], power: 1.4 });
      subFx.glint(P1.set(0, 1.5, 0), { size: 6.0, life: 0.55, stretch: 10, colour: [1.0, 0.9, 0.52], power: 1.35 });
      subFx.sparks(P1.set(0, 0.5, 0), { count: 80, speed: 19, up: 1.1, spread: 4.5, life: 1.6, size: 0.2, gravity: 7.5, colour: [0.55, 1.0, 0.68], power: 1.3 });

      waves.smoke([0, 0.35, 0], {
        radius: 12.2, count: 18, life: 2.5, heat: 1.25,
        core: GRAND_LOOK.gold, edge: GRAND_LOOK.emerald, smoke: GRAND_LOOK.dust,
      });
      waves.energy([0, 0.25, 0], {
        radius: 11.2, height: 2.5, life: 0.84, layers: 2, splash: 68,
        core: GRAND_LOOK.whiteHot, mid: GRAND_LOOK.gold, edge: GRAND_LOOK.emerald, spray: GRAND_LOOK.mintHot,
      });
      aftermath.fluid([0, 0.12, 0], {
        radius: 6.8, duration: 3.9, count: 145, speed: 6.5, swirl: 2.2, bed: false,
        core: GRAND_LOOK.deepJade, mid: GRAND_LOOK.emerald, spray: GRAND_LOOK.goldHot, glow: 0.85,
      });
      aftermath.flames([0, 0.12, 0], {
        radius: 6.2, duration: 3.8, tintMix: 0.65, bed: false, spots: 10, rate: 44, burst: 30,
        core: GRAND_LOOK.whiteHot, mid: GRAND_LOOK.gold, edge: GRAND_LOOK.emerald,
      });

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + rng() * 0.4;
        addBolt(P1.set(Math.cos(a) * 1.2, 0.2, Math.sin(a) * 1.2), P2.set(Math.cos(a + 0.3) * 5.2, 6.2 + rng() * 2.5, Math.sin(a + 0.3) * 5.2),
          { life: 0.5, width: 0.46, branches: 3, emerald: i % 2 === 0 });
      }
      shake = 0.95; flash = 0.72;
    }

    if (!evDone.sinkBurst && t >= T_SINK + 0.25) {
      evDone.sinkBurst = true;
      subFx.glow(P1.set(0, 1.2, 0), { size: 16, life: 0.8, colour: [0.38, 1.0, 0.68], power: 1.2 });
      subFx.sparks(P1.set(0, 0.4, 0), { count: 55, speed: 14, up: 1.3, spread: 5.0, life: 1.3, size: 0.18, gravity: 4.5, colour: [1.0, 0.86, 0.42], power: 1.2 });
      waves.air([0, 0.3, 0], {
        radius: 10.5, height: 5.8, life: 0.65, echo: false,
        core: GRAND_LOOK.mintHot, edge: GRAND_LOOK.emerald, refract: 0.020,
      });
      shake = Math.max(shake, 0.45);
    }

    if (vines.mesh.visible) {
      const since = t - T_ERUPT;
      spkU.uT.value = since;
      const sinkK = smooth(T_SINK, T_SINK + 0.55, t);
      const writhe = smooth(0.1, 0.45, since) * (1 - sinkK);
      vines.material.uniforms.uHeat.value = (1 - smooth(0.0, 1.2, since)) * 1.15 + 0.5 * smooth(T_SINK - 0.1, T_SINK + 0.2, t) * (1 - sinkK);
      let anyUp = false;
      for (let i = 0; i < VINE_COUNT; i++) {
        const s = vineSpecs[i];
        const grow = outBack((since - s.delay) / 0.34) * (1 - sinkK);
        if (grow > 0.003) anyUp = true;
        buildVine(i, s, Math.max(0, grow), writhe, t, 1.05);
      }
      vines.geometry.attributes.position.needsUpdate = true;
      vines.geometry.attributes.normal.needsUpdate = true;
      vines.geometry.attributes.aRad.needsUpdate = true;
      if (!anyUp && t > T_SINK + 0.6) vines.mesh.visible = vines.outline.visible = false;
    }

    const fireShow = smooth(T_ERUPT - 0.05, T_ERUPT + 0.25, t) * (1 - smooth(T_SINK + 0.4, T_SINK + 1.1, t));
    fireMesh.visible = fireShow > 0.005;
    if (fireMesh.visible) {
      for (let r = 0; r < NFIRES; r++) {
        const a = (r / NFIRES) * TAU + 0.35;
        const rad = 1.1 + ((r * 0.618) % 1) * 4.6;
        const fx = Math.cos(a) * rad, fz = Math.sin(a) * rad;
        const tall = (2.8 + (r % 4) * 0.85) * (0.4 + 0.6 * fireShow);
        writeFlame(r, (u, out) => {
          const swayX = Math.sin(t * 4.2 + r * 1.7 + u * 3.2) * 0.36 * u;
          const swayZ = Math.cos(t * 3.6 + r * 2.3 + u * 2.8) * 0.36 * u;
          out.set(fx + swayX, 0.1 + u * tall, fz + swayZ);
        }, 0.56, 1.15, fireShow * 0.82);
      }
      fPos.needsUpdate = fDir.needsUpdate = fWide.needsUpdate = fHot.needsUpdate = fFade.needsUpdate = true;
    }

    earthU.uPulse.value = smooth(0.05, T_ERUPT, t) * (1 - smooth(T_ERUPT, T_ERUPT + 0.25, t));
    earthU.uCrack.value = smooth(0.05, T_ERUPT - 0.1, t);
    earthU.uBroken.value = smooth(T_ERUPT, T_ERUPT + 0.12, t);
    earthU.uHeat.value = t < T_ERUPT ? smooth(0.1, T_ERUPT, t) * 1.15 : (1.35 * (1 - smooth(T_ERUPT + 0.8, 4.5, t)));
    earthU.uFade.value = smooth(0.04, 0.22, t) * (1 - smooth(4.4, 5.3, t));

    if (platesMesh.visible) {
      plateU.uT.value = Math.max(0, t - T_ERUPT);
      plateU.uSettle.value = smooth(T_ERUPT + 0.4, T_ERUPT + 1.2, t);
      plateU.uSink.value = smooth(T_SINK + 0.1, T_SINK + 0.9, t);
      plateU.uHeat.value = 1 - smooth(T_ERUPT + 0.6, 3.8, t);
      plateU.uGlow.value = fireShow;
    }

    light.at.set(0, 2.2, 0);
    light.col.set(0.48, 0.96, 0.58);
    light.power = t < T_ERUPT ? 0.9 * smooth(0.1, T_ERUPT, t) : 1.85 * (1 - smooth(T_SINK + 0.2, 5.1, t));
    light.radius = 22;

    return t < T_ERUPT
      ? 'รอยร้าวทอง-มรกตวิ่งแผ่ + พื้นสั่นสะเทือน…'
      : t < T_SINK
        ? 'แผ่นดินยกตัวระเบิด! คลื่นฝุ่นม้วนตัว + เถาหนามคำสาป 20 เส้น + ฟลูอิดคำสาป!'
        : 'เถาหนามจมกลับ ทิ้งเปลวไฟวิญญาณและฟลูอิดมรกตไหลซึมบนพื้น';
  }

  function tickImpact(dt, t, camera) {
    earthU.uTime.value = t;
    ribU.uT.value = t;
    spkU.uT.value = t;

    if (t < 0.95) {
      evDone.boltT -= dt;
      if (evDone.boltT <= 0) {
        evDone.boltT = 0.14;
        const a = rng() * TAU, r0 = 1.5 + rng() * 4.5, r1 = r0 + 2.2 + rng() * 3.0;
        addBolt(
          P1.set(Math.cos(a) * r0, 0.16, Math.sin(a) * r0),
          P2.set(Math.cos(a + (rng() - 0.5) * 0.5) * r1, 0.12, Math.sin(a + (rng() - 0.5) * 0.5) * r1),
          { ground: true, life: 0.28, width: 0.3, branches: 2, emerald: rng() < 0.55 },
        );
      }
    }

    const shearLife = 1 - smooth(0.18, 0.62, t);
    ribbonMesh.visible = shearLife > 0.005;
    if (ribbonMesh.visible) {
      const outR = 1.4 + 13.5 * (1 - Math.pow(1 - clamp(t / 0.62, 0, 1), 2.4));
      for (let r = 0; r < 7; r++) {
        const centerAng = (r / 7) * TAU + 0.25 + (r % 2 ? 0.14 : -0.1);
        const span = 0.52;
        const yBase = 0.35 + (r % 3) * 0.65 + t * 1.4;
        const isGold = r % 2 === 0;
        writeRibbon(r, (u, out) => {
          const ang = centerAng + (u - 0.5) * span;
          const rr = outR + Math.sin(u * Math.PI) * 0.6;
          out.set(Math.cos(ang) * rr, yBase + Math.sin(u * Math.PI) * 0.35, Math.sin(ang) * rr);
        }, 0.48 * shearLife, r * 0.31, (isGold ? -1 : 1) * shearLife * 1.1, camera);
      }
      clearRibbonsFrom(7);
      ribPos.needsUpdate = ribAttr.needsUpdate = true;
    }

    earthU.uPulse.value = (1 - smooth(0.0, 0.45, t)) * 0.9;
    earthU.uCrack.value = smooth(0.0, 0.16, t);
    earthU.uBroken.value = smooth(0.0, 0.08, t) * 0.55;
    earthU.uHeat.value = 1.45 * (1 - smooth(0.25, 2.1, t));
    earthU.uFade.value = 1 - smooth(2.2, 3.3, t);

    light.at.set(0, 1.8, 0);
    light.col.set(0.92, 0.88, 0.46);
    light.power = 2.3 * (1 - smooth(0.05, 0.95, t)) + 0.55 * (1 - smooth(0.95, 2.8, t));
    light.radius = 24;

    return t < 0.65
      ? 'กระแทกเต็มแรง! คลื่นใส 3 มิติ + คลื่นพลังงานสะบัดหยด Fluid!'
      : t < 2.2
        ? 'ของเหลวฟลูอิดและไอประจุพลาสมาไหลวนเรืองแสงบนพื้น'
        : 'ฟลูอิดและไอประจุค่อยๆ ระเหยจางลง';
  }

  function stepCommon(dt, camera) {
    // 3D rocks physics + bounce (active only for cataclysm!)
    let ri = 0;
    for (let i = rocks.length - 1; i >= 0; i--) {
      const s = rocks[i];
      s.age += dt;
      if (s.age >= s.life) { rocks.splice(i, 1); continue; }
      const gy = heightAt(s.p.x, s.p.z);
      s.v.y -= 24 * dt;
      s.p.addScaledVector(s.v, dt);
      s.rot.addScaledVector(s.spin, dt);
      if (s.p.y < gy + s.size * 0.35 && s.v.y < 0) {
        s.p.y = gy + s.size * 0.35;
        if (!s.bounced && s.v.y < -2.2) {
          s.bounced = true;
          s.v.y *= -0.34; s.v.x *= 0.52; s.v.z *= 0.52; s.spin.multiplyScalar(0.5);
        } else {
          s.v.set(0, 0, 0); s.spin.set(0, 0, 0);
        }
      }
      const k = s.size * Math.min(1, s.age * 14) * (1 - smooth(s.life - 0.35, s.life, s.age));
      qt.setFromEuler(eul.set(s.rot.x, s.rot.y, s.rot.z));
      sc.copy(s.squash).multiplyScalar(Math.max(1e-4, k));
      mtx.compose(s.p, qt, sc);
      rockMesh.setMatrixAt(ri++, mtx);
    }
    rockMesh.count = ri;
    if (ri > 0 || rockMesh.visible) rockMesh.instanceMatrix.needsUpdate = true;
    rockMesh.visible = ri > 0;

    let si = 0;
    for (let i = activeBolts.length - 1; i >= 0; i--) {
      const b = activeBolts[i];
      b.t += dt;
      if (b.t >= b.life) { activeBolts.splice(i, 1); continue; }
      const u = b.t / b.life;
      const flick = u < 0.1 ? 1 : u < 0.18 ? 0.28 : u < 0.36 ? 1 : u < 0.45 ? 0.35 : (1 - smooth(0.45, 1.0, u));
      const step = u < 0.18 ? 0 : u < 0.45 ? 1 : 2;
      if (step !== b.flickStep) {
        b.flickStep = step;
        b.opts.seed += 29;
        b.built = buildKinkedBolt(b.from, b.to, b.opts);
      }
      const reachFrac = b.speed > 0 ? clamp((b.t * b.speed) / Math.max(1, b.from.distanceTo(b.to)), 0, 1) : 1;
      const sign = b.built.emerald ? -1 : 1;
      for (const [p0, p1, w, k, along] of b.built.segs) {
        if (si >= MAX_SEGS || along > reachFrac) continue;
        bA.array.set([p0.x, p0.y, p0.z, w * (0.7 + 0.3 * flick)], si * 4);
        bB.array.set([p1.x, p1.y, p1.z, sign * k * flick], si * 4);
        si++;
      }
    }
    boltGeo.instanceCount = si;
    boltMesh.visible = si > 0;
    if (si > 0) bA.needsUpdate = bB.needsUpdate = true;

    subFx.update(dt, camera);
    waves.update(dt, camera);
    aftermath.update(dt, camera);
    shake = Math.max(0, shake - dt * 2.4);
    flash = Math.max(0, flash - dt * 3.2);
  }

  return {
    object,
    light,
    screen: waves.screen,
    get shake() { return shake; },
    get flash() { return flash; },
    get active() { return active; },
    play,
    clear: () => { active = null; hideAll(); },
    setFog({ colour, density }) {
      const c = colour.isVector3 ? colour : new THREE.Vector3(...colour);
      fogVec.copy(c);
      fogD.value = density;
      waves.setFog({ colour: fogVec, density: fogD.value });
      aftermath.setFog({ colour: fogVec, density: fogD.value });
    },
    update(dt, camera) {
      if (!active) return '';
      time += dt;
      let label = '';
      if (active === 'judgment') label = tickJudgment(dt, time, camera);
      else if (active === 'tempest') label = tickTempest(dt, time, camera);
      else if (active === 'cataclysm') label = tickCataclysm(dt, time);
      else if (active === 'impact') label = tickImpact(dt, time, camera);
      stepCommon(dt, camera);
      return label;
    },
    warm(renderer) {
      if (renderer && renderer.initTexture) {
        for (const t of [picGround, picSky, picHalo, earth.texture]) renderer.initTexture(t);
      }
      subFx.warm();
      waves.warm(renderer);
      aftermath.warm(renderer);
    },
  };
}
