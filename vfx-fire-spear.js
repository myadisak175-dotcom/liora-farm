/* ==========================================================================
   vfx-fire-spear.js  —  Solar Fire Lance & Volcanic Eruption Kit (vfx-gym.html)
   (6 Dec 2026: "ส่วน ถ้า ชาจค้างไว้ กับ ชาร์จปัดขึ้น ก็มา ออกแบบ ใหม่")

   One job: render and simulate Fire's held-charge & swipe-up pair on the AAA
   Unreal x Houdini 6-Technique Standard (docs/world-rules.md), with 0 draws
   and 0 triangles when idle and 0 shader recompilations in play:
     1) 🔱 Solar Fire Lance (`lance` + `aimLance` + `releaseLance`, Lv.0–3):
        - Held charge over 1.25 s (`CHARGE_GROWS = [0.30, 0.75, 1.25]`), left-stick
          aiming, 3-layer counter-rotating fwidth-AA Solar Rune Gate (with dark
          soot contrast halo for bright & dark stages), sculpted fluted plasma-magma
          spearhead + double-helix flame mantle with feathered ends (never cut off),
          piercing straight-line flight trailing dual Catmull-Rom `fire` + `fireSmoke`
          ribbons (`vfx-ribbon-trail.js`), and tier-scaled impact (`onLanceImpact`).
     2) 🌋 Volcanic Eruption (`eruptFromHeld` / `erupt`, Lv.0–3: 1 / 3 / 5 / 7 vents):
        - Swipe up >= 48 px while charging hurls the solar force into molten magma
          cracks beneath the target (`0.24 s` telegraph synchronized with `SKY_THROW`),
          erupting staggered 3D volcanic flame-geyser columns, 3D-simulated Pyro
          smoke plumes (`vfx-pyro3d-flipbook.js` + DepthFade), and ballistic lava
          globules (`onEruptBegin`, `onEruptVent`), oriented cleanly to terrain slope.

   Public API:
     const fireSpear = createVfxFireSpear({
       heightAt, getDummies, fog, sunDir, ribbons,
       onCast, onChargeStep, onFly, onLanceImpact, onEruptBegin, onEruptVent,
     });
     vfxRoot.add(fireSpear.object);
     await fireSpear.ready;
     fireSpear.warm(renderer);
     fireSpear.lance(opts);
     fireSpear.aimLance(yaw, target);
     fireSpear.releaseLance(opts);
     fireSpear.eruptFromHeld(opts);
     fireSpear.erupt(opts);
     fireSpear.dropLance();
     fireSpear.update(dt, camera);
     fireSpear.setFog({ colour, density });
     fireSpear.setDepth(tex, near, far, w, h);
     fireSpear.clear();
     fireSpear.isActive();
   ========================================================================== */
import * as THREE from 'three';
import { loadPyro3d, PYRO3D_GLSL } from './vfx-pyro3d-flipbook.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const arrOf = (v) => [v.x, v.y, v.z];

export const FIRE_SPEAR_TIERS = {
  chargeGrows: [0.30, 0.75, 1.25],
  lance: [
    { length: 2.3, radius: 0.068, speed: 34, range: 18, hitRadius: 0.58, hitPower: 0.75, gateR: 0.68, ribbonW: 0.18, heavy: false },
    { length: 2.8, radius: 0.086, speed: 38, range: 22, hitRadius: 0.72, hitPower: 1.00, gateR: 0.92, ribbonW: 0.24, heavy: false },
    { length: 3.3, radius: 0.105, speed: 42, range: 26, hitRadius: 0.88, hitPower: 1.30, gateR: 1.18, ribbonW: 0.30, heavy: true  },
    { length: 3.9, radius: 0.128, speed: 48, range: 30, hitRadius: 1.05, hitPower: 1.65, gateR: 1.48, ribbonW: 0.38, heavy: true  },
  ],
  erupt: [
    { vents: 1, zoneR: 0.0, ventR: 0.95, height: 3.8, centerScale: 1.00, stagger: 0.000 },
    { vents: 3, zoneR: 2.5, ventR: 1.00, height: 4.5, centerScale: 1.08, stagger: 0.110 },
    { vents: 5, zoneR: 3.6, ventR: 1.08, height: 5.3, centerScale: 1.18, stagger: 0.090 },
    { vents: 7, zoneR: 4.8, ventR: 1.16, height: 6.2, centerScale: 1.32, stagger: 0.075 },
  ],
};

const CHARGE_TILT = 0.68;
const CHARGE_GRIP = 0.44;
const GATE_CFG = { hand: [0.68, 1.47, -0.05], ahead: 0.48 };
const MAX_VENTS = 7;
const MAX_PYRO = 36;
const MAX_DROPS = 64;
const PASS_PAST = 3.2;

const NOISE_GLSL = /* glsl */`
float fsh21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}
float fsn2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(fsh21(i), fsh21(i + vec2(1.0, 0.0)), f.x),
    mix(fsh21(i + vec2(0.0, 1.0)), fsh21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fsFbm(vec2 p) {
  return fsn2(p) * 0.56 + fsn2(p * 2.09 + vec2(3.7, -2.1)) * 0.29 + fsn2(p * 4.23 - vec2(1.9, 4.3)) * 0.15;
}
vec3 fsFireRamp(float t) {
  vec3 soot   = vec3(0.06, 0.03, 0.035);
  vec3 red    = vec3(0.76, 0.13, 0.025);
  vec3 orange = vec3(1.14, 0.48, 0.06);
  vec3 gold   = vec3(1.38, 0.98, 0.38);
  vec3 core   = vec3(1.56, 1.40, 1.04);
  vec3 c = mix(soot, red, smoothstep(0.04, 0.28, t));
  c = mix(c, orange, smoothstep(0.24, 0.56, t));
  c = mix(c, gold, smoothstep(0.52, 0.80, t));
  return mix(c, core, smoothstep(0.78, 0.98, t));
}
`;

// ============================================================================
// Procedural Geometries
// ============================================================================

/** Sculpted Solar Fire Lance (aligned along +Z: tail = -0.68 .. tip = +0.42, razor crystal profile). */
function buildSolarLanceGeo(radSeg = 24) {
  // [z, radius] profile along axis (+Z is point tip)
  const prof = [
    [-0.68, 0.00],
    [-0.58, 0.14],
    [-0.36, 0.21],
    [-0.10, 0.25],
    [-0.02, 0.36],
    [ 0.02, 0.56], // swept solar cross-guard fin
    [ 0.08, 0.38],
    [ 0.20, 0.22],
    [ 0.33, 0.09],
    [ 0.42, 0.00], // elongated razor spearhead tip
  ];
  const rows = prof.length, cols = radSeg + 1;
  const pos = [], nor = [], uv = [], idx = [];
  for (let r = 0; r < rows; r++) {
    const [z, rad] = prof[r];
    const p0 = prof[Math.max(0, r - 1)], p1 = prof[Math.min(rows - 1, r + 1)];
    const dz = p1[0] - p0[0], dr = p1[1] - p0[1];
    const nr = dz, nz = -dr, nl = Math.hypot(nr, nz) || 1;
    const v = r / (rows - 1);
    for (let c = 0; c <= radSeg; c++) {
      const u = c / radSeg, a = u * TAU;
      // 4-fluted diamond crystal blade facets near spearhead & guard
      const flute = 1.0 + 0.30 * Math.cos(a * 4.0) * smoothstep(0.42, 0.84, v);
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca * rad * flute, sa * rad * flute, z);
      nor.push((ca * nr) / nl, (sa * nr) / nl, nz / nl);
      uv.push(u, v);
    }
  }
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < radSeg; c++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Slender open helical flame sleeve around the spear shaft (v = 0 tail .. v = 1 tip). */
function buildMantleSleeveGeo(radSeg = 24, lenSeg = 20) {
  const pos = [], nor = [], uv = [], idx = [];
  const cols = radSeg + 1;
  for (let r = 0; r <= lenSeg; r++) {
    const v = r / lenSeg;
    const z = lerp(-0.84, 0.40, v);
    const rad = Math.sin(v * Math.PI) * (0.44 + 0.36 * smoothstep(0.2, 0.8, v)) + 0.05 * (1 - v);
    for (let c = 0; c <= radSeg; c++) {
      const u = c / radSeg, a = u * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca * rad, sa * rad, z);
      nor.push(ca, sa, -0.22);
      uv.push(u, v);
    }
  }
  for (let r = 0; r < lenSeg; r++) {
    for (let c = 0; c < radSeg; c++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Single-draw 3-layer Solar Rune Gate quad stack (`aLayer = 0, 1, 2` along local Z). */
function buildSolarGateGeo() {
  const pos = [], uv = [], layer = [], idx = [];
  const offsets = [-0.09, 0.0, 0.09];
  const scales = [1.0, 0.86, 0.70];
  for (let l = 0; l < 3; l++) {
    const base = l * 4;
    const z = offsets[l], s = scales[l];
    pos.push(-s, -s, z, s, -s, z, s, s, z, -s, s, z);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    layer.push(l, l, l, l);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aLayer', new THREE.Float32BufferAttribute(layer, 1));
  g.setIndex(idx);
  return g;
}

/** Grounded quad in XZ plane (`y = 0`, size 2x2) for terrain-aligned volcanic crack decals. */
function buildGroundQuadGeo() {
  const pos = new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]);
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  return g;
}

/** High-resolution tapered volcanic flame-geyser spire (`y = 0` root to `y = 1` sharp flame tip). */
function buildEruptColumnGeo(radSeg = 28, hSeg = 28) {
  const pos = [], nor = [], uv = [], idx = [];
  const cols = radSeg + 1;
  for (let r = 0; r <= hSeg; r++) {
    const v = r / hSeg;
    // Flared base -> pinched high-velocity jet waist -> razor spire tip (zero balloon/step banding)
    const waist = lerp(0.92, 0.46, smoothstep(0.06, 0.45, v));
    const tipTaper = Math.pow(Math.max(0, 1.0 - v), 0.88);
    const rootEase = v < 0.04 ? smoothstep(0.0, 0.04, v) : 1.0;
    const rad = waist * tipTaper * rootEase * 0.95;
    const drdv = -0.45;
    for (let c = 0; c <= radSeg; c++) {
      const u = c / radSeg, a = u * TAU;
      const flute = 1.0 + 0.16 * Math.sin(a * 6.0 + v * 4.2) * smoothstep(0.05, 0.25, v) * (1.0 - smoothstep(0.65, 1.0, v));
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca * rad * flute, v, sa * rad * flute);
      const nl = Math.hypot(ca, drdv, sa) || 1;
      nor.push(ca / nl, drdv / nl, sa / nl);
      uv.push(u, v);
    }
  }
  for (let r = 0; r < hSeg; r++) {
    for (let c = 0; c < radSeg; c++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Unit billboard quad (`-0.5..+0.5`) for instanced 3D Pyro smoke plumes. */
function buildBillboardGeo() {
  const pos = new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]);
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

// ============================================================================
// Shaders (Zero-Cut-Off + HDR Selective Bloom + Uniform-Gated DepthFade)
// ============================================================================

const LANCE_CORE_VS = /* glsl */`
uniform float uTime, uCharge, uLevel;
varying vec3 vNorm, vView;
varying vec2 vUv;
varying float vDist;
${NOISE_GLSL}
void main() {
  vUv = uv;
  float tipWeight = smoothstep(0.35, 0.92, uv.y);
  float wave = fsFbm(vec2(uv.x * 6.0 - uTime * 3.8, uv.y * 4.5 - uTime * 5.4)) - 0.5;
  vec3 lp = position;
  lp.xy *= 1.0 + wave * 0.14 * (0.4 + 0.6 * uCharge) * (1.0 - tipWeight * 0.65);
  vec4 wp = modelMatrix * vec4(lp, 1.0);
  vNorm = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - wp.xyz);
  vec4 mv = viewMatrix * wp;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const LANCE_CORE_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uTime, uCharge, uLevel, uAlpha;
varying vec3 vNorm, vView;
varying vec2 vUv;
varying float vDist;
${NOISE_GLSL}
void main() {
  float ndv = clamp(abs(dot(normalize(vNorm), normalize(vView))), 0.0, 1.0);
  float ridge = pow(max(1e-4, abs(cos(vUv.x * 12.56637))), 2.2);
  float flow = fsFbm(vec2(vUv.x * 4.0 + vUv.y * 1.6 - uTime * 2.4, vUv.y * 5.2 - uTime * 4.6));
  // Rich obsidian-scarlet flute channels with incandescent magma along 4 crystal ridges and blazing razor tip
  float heat = clamp(0.16 + 0.36 * smoothstep(0.32, 0.92, vUv.y) + flow * 0.28 + ridge * 0.24 + 0.08 * (uLevel / 3.0), 0.05, 1.0);
  vec3 col = fsFireRamp(heat);
  col += vec3(0.42, 0.24, 0.06) * smoothstep(0.76, 0.98, vUv.y) * (0.45 + 0.55 * uCharge);
  float endFade = smoothstep(0.0, 0.10, vUv.y) * (1.0 - smoothstep(0.92, 1.0, vUv.y));
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  col = mix(col, uFog, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(col, uAlpha * (0.88 + 0.12 * endFade));
}`;

const MANTLE_VS = /* glsl */`
uniform float uTime;
varying vec3 vNorm, vView;
varying vec2 vUv;
varying float vDist, vViewZ;
void main() {
  vUv = uv;
  vec3 lp = position;
  float twist = uv.y * 9.0 - uTime * 8.5;
  float wobble = sin(uv.x * 12.566 + twist) * 0.08 * sin(uv.y * 3.14159);
  lp.xy *= 1.0 + wobble;
  vec4 wp = modelMatrix * vec4(lp, 1.0);
  vNorm = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - wp.xyz);
  vec4 mv = viewMatrix * wp;
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const MANTLE_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uTime, uLevel, uAlpha;
uniform sampler2D uDepthTex;
uniform float uHasDepth, uNear, uFar;
uniform vec2 uRes;
varying vec3 vNorm, vView;
varying vec2 vUv;
varying float vDist, vViewZ;
${NOISE_GLSL}
float linDepthM(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(1e-4, uFar + uNear - z * (uFar - uNear));
}
void main() {
  // Double-helix flame streaks swirling forward toward the spearhead tip
  float helix = sin((vUv.x * 2.0 + vUv.y * 2.8) * 6.283185 - uTime * 11.0);
  float turb = fsFbm(vec2(vUv.x * 5.0 - uTime * 2.5, vUv.y * 5.5 - uTime * 6.8));
  float band = smoothstep(-0.08, 0.72, helix * 0.55 + turb * 0.65);
  // Zero cut-off ends: fade cleanly at both vUv.y -> 0 and vUv.y -> 1 + silhouette Fresnel
  float ends = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y));
  float ndv = abs(dot(normalize(vNorm), normalize(vView)));
  float edge = pow(clamp(ndv, 1e-4, 1.0), 0.85);
  float df = 1.0;
  if (uHasDepth > 0.5) {
    float rawD = texture2D(uDepthTex, gl_FragCoord.xy / max(uRes, vec2(1.0))).r;
    if (rawD < 0.9999) {
      float sd = linDepthM(rawD);
      df = clamp((sd - vViewZ) * 1.4, 0.0, 1.0);
    }
  }
  float a = band * ends * edge * df * uAlpha * (0.40 + 0.08 * uLevel);
  if (a <= 0.004) discard;
  vec3 col = fsFireRamp(0.20 + 0.52 * band * ends) * a;
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  col = mix(col, uFog * a, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(col, a);
}`;

const GATE_VS = /* glsl */`
attribute float aLayer;
uniform float uTime, uClose;
varying vec2 vUv;
varying float vLayer, vDist;
void main() {
  vUv = uv;
  vLayer = aLayer;
  float rot = (aLayer < 0.5 ? 1.0 : (aLayer < 1.5 ? -1.35 : 1.9)) * (uTime * 1.55 + uClose * 2.6);
  float cs = cos(rot), sn = sin(rot);
  float pinch = mix(1.0, 0.84 - aLayer * 0.05, uClose);
  vec2 p = position.xy * pinch;
  vec3 lp = vec3(p.x * cs - p.y * sn, p.x * sn + p.y * cs, position.z);
  vec4 wp = modelMatrix * vec4(lp, 1.0);
  vec4 mv = viewMatrix * wp;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const GATE_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uTime, uLevel, uAlpha;
varying vec2 vUv;
varying float vLayer, vDist;
float ringAA(float r, float r0, float w) {
  float d = abs(r - r0) - w;
  float aa = max(fwidth(r), 0.004);
  return 1.0 - smoothstep(-aa, aa, d);
}
void main() {
  vec2 p = vUv - 0.5;
  float r = length(p) * 2.0; // 0..1 at inscribed circle
  float outerClip = 1.0 - smoothstep(0.86, 0.99, r);
  if (outerClip <= 0.003) discard;
  float ang = r > 1e-4 ? atan(p.y, p.x) : 0.0;

  float rA = ringAA(r, 0.86, 0.022);
  float rB = ringAA(r, 0.72, 0.015);
  float rC = ringAA(r, 0.42, 0.016);
  // 8-point solar polygon / compass star inscribed between rC and rB
  float n = vLayer < 0.5 ? 8.0 : (vLayer < 1.5 ? 6.0 : 4.0);
  float stepA = 6.283185 / n;
  float aMod = mod(ang + 3.14159265, stepA) - stepA * 0.5;
  float polyD = cos(aMod) * r;
  float star = ringAA(polyD, 0.56, 0.015) * step(r, 0.84);
  // Solar rune ticks along outer collar
  float ticks = smoothstep(0.68, 0.88, cos(ang * (12.0 + vLayer * 4.0))) * (1.0 - smoothstep(0.01, 0.05, abs(r - 0.79)));

  float brightMask = clamp(rA + rB * 0.8 + rC * 0.85 + star + ticks * 0.9, 0.0, 1.0) * outerClip;
  // Subtle dark volcanic-soot backing ring so bright amber runes read clearly on bright floors & daytime sky
  float dh = (r - 0.80) * 5.2;
  float darkHalo = exp(-(dh * dh)) * 0.42 * outerClip;
  float a = clamp((darkHalo + brightMask * 0.96) * uAlpha * (0.72 + 0.10 * uLevel), 0.0, 1.0);
  if (a <= 0.004) discard;

  vec3 darkCol = vec3(0.04, 0.018, 0.015) * darkHalo;
  vec3 goldCol = mix(vec3(1.18, 0.44, 0.06), vec3(1.52, 1.24, 0.62), clamp(rA * 0.45 + star * 0.55 + (uLevel / 3.0) * 0.35, 0.0, 1.0));
  vec3 col = (darkCol + goldCol * brightMask) * uAlpha * (0.85 + 0.14 * uLevel);
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  col = mix(col, uFog * a, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(col, a);
}`;

// ---- Eruption 1: Terrain-hugging jagged volcanic crack discs (Instanced)
const CRACK_VS = /* glsl */`
attribute vec4 iPos;   // xyz: ground pos, w: radius
attribute vec4 iRot;   // xyzw: quaternion aligning +Y to ground normal
attribute vec4 iState; // x: ageU, y: seed, z: magmaHeat (0..1), w: alpha
varying vec2 vUv;
varying float vAge, vSeed, vHeat, vAlpha, vDist;
vec3 qrot(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
void main() {
  vUv = uv;
  vAge = iState.x;
  vSeed = iState.y;
  vHeat = iState.z;
  vAlpha = iState.w;
  if (vAlpha <= 0.003 || iPos.w <= 0.005) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 lp = position * iPos.w;
  vec3 wp = iPos.xyz + qrot(iRot, lp);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const CRACK_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uTime;
varying vec2 vUv;
varying float vAge, vSeed, vHeat, vAlpha, vDist;
${NOISE_GLSL}
void main() {
  vec2 p = vUv - 0.5;
  float r = length(p) * 2.0; // 0 center .. 1 quad circle edge
  float radialFade = 1.0 - smoothstep(0.42, 0.92, r);
  if (radialFade <= 0.003 || vAlpha <= 0.003) discard;

  float ang = (r > 1e-4 ? atan(p.y, p.x) : 0.0) + vSeed * 6.2831;
  // Jagged branching fissure rays + secondary web cracks
  float nAng = fsFbm(vec2(r * 4.5 + vSeed * 7.0, sin(ang) * 2.2 + cos(ang) * 2.2));
  float sector = abs(sin((ang + (nAng - 0.5) * 0.95) * 3.5));
  float primaryCrack = (1.0 - smoothstep(0.02, 0.18 + r * 0.14, sector)) * (1.0 - smoothstep(0.12, 0.90, r));
  float ringWeb = fsFbm(p * 11.5 + vec2(vSeed * 19.0, -vSeed * 11.0));
  float microCrack = (1.0 - smoothstep(0.008, 0.065, abs(ringWeb - 0.5))) * (1.0 - smoothstep(0.25, 0.86, r));
  float moltenPool = 1.0 - smoothstep(0.05, 0.32, r + (nAng - 0.5) * 0.14);
  float lavaMask = clamp(max(primaryCrack, moltenPool) + microCrack * 0.72, 0.0, 1.0);

  // Dark basalt scorch bed so fissures read dramatically even on bright floors
  float scorch = (1.0 - smoothstep(0.24, 0.90, r + (nAng - 0.5) * 0.20)) * 0.78;
  float a = clamp((scorch * 0.72 + lavaMask * 0.95) * radialFade * vAlpha, 0.0, 1.0);
  if (a <= 0.004) discard;

  float pulse = 0.88 + 0.12 * sin(uTime * 14.0 + vSeed * 20.0);
  float tHot = clamp(lavaMask * vHeat * pulse, 0.0, 1.0);
  vec3 col = mix(vec3(0.055, 0.040, 0.038), fsFireRamp(0.28 + 0.72 * tHot), lavaMask * clamp(vHeat * 1.15, 0.12, 1.0));
  vec3 preCol = col * a;
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  preCol = mix(preCol, uFog * a, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(preCol, a);
}`;

// ---- Eruption 2: 3D Volumetric Flame-Magma Eruption Columns (Instanced)
const COL_VS = /* glsl */`
attribute vec4 iPos;   // xyz: ground pos, w: radius
attribute vec4 iState; // x: ageU, y: height, z: seed, w: alpha
uniform float uTime;
varying vec3 vNorm, vView;
varying vec2 vUv;
varying float vAge, vSeed, vAlpha, vDist, vViewZ;
${NOISE_GLSL}
void main() {
  vUv = uv;
  vAge = iState.x;
  vSeed = iState.z;
  vAlpha = iState.w;
  if (vAlpha <= 0.003 || iPos.w <= 0.005 || iState.y <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  float n = fsFbm(vec2(uv.x * 4.0 + uTime * 1.4 + vSeed * 9.0, uv.y * 3.2 - uTime * 4.2));
  vec3 lp = position;
  float swell = 1.0 + (n - 0.5) * 0.34 * sin(uv.y * 3.14159);
  lp.x *= iPos.w * swell;
  lp.z *= iPos.w * swell;
  lp.y *= iState.y;
  vec3 wp = iPos.xyz + lp;
  vNorm = normalize(normal);
  vView = normalize(cameraPosition - wp);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const COL_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uTime;
uniform sampler2D uDepthTex;
uniform float uHasDepth, uNear, uFar;
uniform vec2 uRes;
varying vec3 vNorm, vView;
varying vec2 vUv;
varying float vAge, vSeed, vAlpha, vDist, vViewZ;
${NOISE_GLSL}
float linDepthC(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(1e-4, uFar + uNear - z * (uFar - uNear));
}
void main() {
  // Fast upward roiling magma tongues & fine turbulent curls
  float swirl = fsFbm(vec2(vUv.x * 5.2 - vUv.y * 2.2 - uTime * 1.9 + vSeed * 5.0, vUv.y * 4.8 - uTime * 6.8));
  float fine  = fsFbm(vec2(vUv.x * 10.0 + uTime * 2.4, vUv.y * 9.0 - uTime * 10.5 + vSeed * 13.0));
  float tongues = sin(vUv.x * 18.84955 + (swirl - 0.5) * 3.8 - uTime * 3.2) * 0.5 + 0.5;
  float val = swirl * 0.52 + fine * 0.24 + tongues * 0.32;
  // Directional erosion carving individual upward flame spires (zero egg/balloon silhouette!)
  float topFeather = 1.0 - smoothstep(0.48, 1.0, vUv.y);
  float botFeather = smoothstep(0.0, 0.06, vUv.y);
  float edgeRise = vAge * 1.15 + vUv.y * 0.34;
  float burnCut = smoothstep(edgeRise * 0.72 + 0.14, edgeRise * 0.72 + 0.44, val);
  float ndv = abs(dot(normalize(vNorm), normalize(vView)));
  float fres = smoothstep(0.06, 0.42, ndv);

  float df = 1.0;
  if (uHasDepth > 0.5) {
    float rawD = texture2D(uDepthTex, gl_FragCoord.xy / max(uRes, vec2(1.0))).r;
    if (rawD < 0.9999) {
      float sd = linDepthC(rawD);
      df = clamp((sd - vViewZ) * 0.95, 0.0, 1.0);
    }
  }

  float a = clamp(burnCut * topFeather * botFeather * fres * df * vAlpha * 1.15, 0.0, 1.0);
  if (a <= 0.005) discard;

  float heat = clamp((0.32 + 0.58 * val + 0.28 * (1.0 - vUv.y)) * (1.0 - vAge * 0.45), 0.05, 1.0);
  vec3 col = fsFireRamp(heat);
  // Dark outer soot rim along grazing silhouette and tongue tips so fire reads boldly on light studio floors
  float rimDark = (1.0 - smoothstep(0.18, 0.56, ndv)) * 0.65 + smoothstep(0.45, 0.90, vUv.y) * 0.55;
  col = mix(col, vec3(0.045, 0.028, 0.032), clamp(rimDark * (1.0 - burnCut * 0.35), 0.0, 0.74));
  vec3 preCol = col * a;
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  preCol = mix(preCol, uFog * a, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(preCol, a);
}`;

// ---- Eruption 3: Instanced 3D-Simulated Pyro Smoke Plumes (loadPyro3d)
const PYRO3D_BILLOW_VS = /* glsl */`
uniform vec3 uSunDir;
attribute vec4 iPos;   // xyz: world center, w: radius
attribute vec4 iMeta;  // x: ageU, y: clip (0..2), z: spin, w: heatBoost
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vSunLocal, vBounceLocal;
varying float vDist, vViewZ;
void main() {
  vUv = uv;
  vMeta = iMeta;
  if (iPos.w <= 0.005 || iMeta.x >= 0.995) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  float spin = iMeta.z * 0.45;
  float cs = cos(spin), sn = sin(spin);
  vec2 lp = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs) * iPos.w;
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = iPos.xyz + camR * lp.x + camU * lp.y;

  // World-space billboard basis so 6-way sun & molten crater under-bounce stay 3D-anchored
  vec3 bR = camR * cs + camU * sn;
  vec3 bU = -camR * sn + camU * cs;
  vec3 bF = normalize(cameraPosition - iPos.xyz);
  vec3 Lsun = normalize(uSunDir);
  vec3 Lbot = normalize(vec3(0.0, -1.0, 0.28));
  vSunLocal = vec3(dot(Lsun, bR), dot(Lsun, bU), dot(Lsun, bF));
  vBounceLocal = vec3(dot(Lbot, bR), dot(Lbot, bU), dot(Lbot, bF));

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const PYRO3D_BILLOW_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uHasDepth, uNear, uFar;
uniform vec2 uRes;
uniform sampler2D uDepthTex;
${PYRO3D_GLSL}
${NOISE_GLSL}
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vSunLocal, vBounceLocal;
varying float vDist, vViewZ;
float linDepthP(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(1e-4, uFar + uNear - z * (uFar - uNear));
}
void main() {
  float age = clamp(vMeta.x, 0.0, 0.998);
  // Radial edge feather inside quad so no puff ever clips on square boundaries
  float radFeather = 1.0 - smoothstep(0.34, 0.50, length(vUv - 0.5));
  if (radFeather <= 0.003 || uHasPyro3 < 0.5) discard;

  Pyro3d s = samplePyro3d(vUv, age, vMeta.y);
  float lifeEnv = smoothstep(0.0, 0.09, age) * (1.0 - smoothstep(0.72, 1.0, age));
  float df = 1.0;
  if (uHasDepth > 0.5) {
    float rawD = texture2D(uDepthTex, gl_FragCoord.xy / max(uRes, vec2(1.0))).r;
    if (rawD < 0.9999) {
      float sd = linDepthP(rawD);
      df = clamp((sd - vViewZ) * 0.90, 0.0, 1.0);
    }
  }
  float a = clamp(s.alpha * radFeather * lifeEnv * df * 0.94, 0.0, 0.96);
  if (a <= 0.004) discard;

  // World-space 6-way sun, sky rim & molten crater under-bounce on real 3D fluid normals
  float sunLit = pyro3dLit(s, normalize(vSunLocal));
  float underLit = pyro3dLit(s, normalize(vBounceLocal));
  float skyLit = s.pos.r * 0.6 + (s.pos.g + s.pos.b) * 0.2;
  vec3 smokeCol = mix(vec3(0.030, 0.028, 0.034), vec3(0.105, 0.098, 0.100), smoothstep(0.06, 0.45, sunLit));
  smokeCol = mix(smokeCol, vec3(0.330, 0.305, 0.285), smoothstep(0.40, 0.95, sunLit));
  smokeCol += vec3(0.030, 0.036, 0.046) * skyLit;
  // Fiery molten illumination from inside & magma vents below
  float fireGlow = clamp(s.fireLit * 0.85 + underLit * 0.55, 0.0, 1.0) * vMeta.w * (1.0 - smoothstep(0.25, 0.88, age));
  smokeCol += vec3(1.05, 0.30, 0.05) * (fireGlow * 0.68);
  float emberHeart = clamp(s.heat * vMeta.w * (1.0 - age * 0.72), 0.0, 1.0);
  vec3 col = mix(smokeCol, fsFireRamp(clamp(emberHeart * 1.08, 0.0, 1.0)), smoothstep(0.08, 0.50, emberHeart));

  vec3 preCol = col * a;
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  preCol = mix(preCol, uFog * a, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(preCol, a);
}`;

// ---- Eruption 4: Ballistic Molten Lava Globules (Instanced)
const DROP_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: scale
attribute vec4 iVel;   // xyz: velocity, w: alpha
varying float vAlpha, vDist;
void main() {
  vAlpha = iVel.w;
  if (vAlpha <= 0.003 || iPos.w <= 0.002) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 vDir = normalize(iVel.xyz + vec3(0.0, 0.01, 0.0));
  vec3 side = normalize(cross(abs(vDir.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), vDir));
  vec3 bin = cross(vDir, side);
  float spd = clamp(length(iVel.xyz) * 0.14, 1.0, 2.8);
  vec3 lp = (side * position.x + bin * position.z + vDir * (position.y * spd)) * iPos.w;
  vec4 mv = viewMatrix * vec4(iPos.xyz + lp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const DROP_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD;
varying float vAlpha, vDist;
void main() {
  vec3 col = vec3(1.48, 0.78, 0.20) * vAlpha;
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  col = mix(col, uFog * vAlpha, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(col, vAlpha);
}`;

// ============================================================================
// Factory
// ============================================================================

export function createVfxFireSpear({
  heightAt = () => 0,
  getDummies = () => [],
  fog = { colour: new THREE.Color(0xc7d2de), density: 0.0045 },
  sunDir = new THREE.Vector3(0.45, 0.85, 0.35).normalize(),
  ribbons = null,
  onCast = null,
  onChargeStep = null,
  onFly = null,
  onLanceImpact = null,
  onEruptBegin = null,
  onEruptVent = null,
  seed = 20261207,
} = {}) {
  let rngState = (seed >>> 0) || 1;
  const rand = () => {
    rngState = (rngState + 0x6D2B79F5) | 0;
    let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const object = new THREE.Group();
  object.name = 'vfx-fire-spear';

  const pyro3d = loadPyro3d();
  const fogCol = fog && fog.colour ? (fog.colour.isColor ? fog.colour.clone() : new THREE.Color(fog.colour)) : new THREE.Color(0xc7d2de);
  const uFog = { value: fogCol };
  const uFogD = { value: fog && fog.density !== undefined ? fog.density : 0.0045 };
  const uSun = { value: sunDir.clone().normalize() };
  const uDepth = { value: null };
  const uHasDepth = { value: 0.0 };
  const uNear = { value: 0.15 };
  const uFar = { value: 260.0 };
  const uRes = { value: new THREE.Vector2(800, 600) };

  const PREMUL = {
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquation: THREE.AddEquation,
  };

  // ---- 1. Solar Lance Core + Mantle + 3-Layer Gate (1 draw each, hidden when idle)
  const uTime = { value: 0 };
  const uCharge = { value: 0 };
  const uLevel = { value: 0 };
  const uCoreAlpha = { value: 0 };
  const uClose = { value: 0 };
  const uGateAlpha = { value: 0 };

  const lanceGroup = new THREE.Group();
  lanceGroup.visible = false;

  const coreMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD, uTime, uCharge, uLevel, uAlpha: uCoreAlpha },
    vertexShader: LANCE_CORE_VS,
    fragmentShader: LANCE_CORE_FS,
    transparent: true,
  });
  const coreMesh = new THREE.Mesh(buildSolarLanceGeo(), coreMat);
  coreMesh.frustumCulled = false;

  const mantleMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD, uTime, uLevel, uAlpha: uCoreAlpha, uDepthTex: uDepth, uHasDepth, uNear, uFar, uRes },
    vertexShader: MANTLE_VS,
    fragmentShader: MANTLE_FS,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mantleMesh = new THREE.Mesh(buildMantleSleeveGeo(), mantleMat);
  mantleMesh.frustumCulled = false;

  lanceGroup.add(coreMesh, mantleMesh);
  object.add(lanceGroup);

  const gateMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD, uTime, uLevel, uClose, uAlpha: uGateAlpha },
    vertexShader: GATE_VS,
    fragmentShader: GATE_FS,
    side: THREE.DoubleSide,
    ...PREMUL,
  });
  const gateMesh = new THREE.Mesh(buildSolarGateGeo(), gateMat);
  gateMesh.visible = false;
  gateMesh.frustumCulled = false;
  object.add(gateMesh);

  // ---- 2. Volcanic Eruption Instanced Layers (1 draw each active, 0 idle)
  const crackGeo = new THREE.InstancedBufferGeometry().copy(buildGroundQuadGeo());
  const crPos = new Float32Array(MAX_VENTS * 4);
  const crRot = new Float32Array(MAX_VENTS * 4);
  const crState = new Float32Array(MAX_VENTS * 4);
  const crPosAttr = new THREE.InstancedBufferAttribute(crPos, 4);
  const crRotAttr = new THREE.InstancedBufferAttribute(crRot, 4);
  const crStateAttr = new THREE.InstancedBufferAttribute(crState, 4);
  crackGeo.setAttribute('iPos', crPosAttr);
  crackGeo.setAttribute('iRot', crRotAttr);
  crackGeo.setAttribute('iState', crStateAttr);
  crackGeo.instanceCount = 0;

  const crackMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD, uTime },
    vertexShader: CRACK_VS,
    fragmentShader: CRACK_FS,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    ...PREMUL,
  });
  const crackMesh = new THREE.Mesh(crackGeo, crackMat);
  crackMesh.visible = false;
  crackMesh.frustumCulled = false;
  object.add(crackMesh);

  const colGeo = new THREE.InstancedBufferGeometry().copy(buildEruptColumnGeo());
  const colPos = new Float32Array(MAX_VENTS * 4);
  const colState = new Float32Array(MAX_VENTS * 4);
  const colPosAttr = new THREE.InstancedBufferAttribute(colPos, 4);
  const colStateAttr = new THREE.InstancedBufferAttribute(colState, 4);
  colGeo.setAttribute('iPos', colPosAttr);
  colGeo.setAttribute('iState', colStateAttr);
  colGeo.instanceCount = 0;

  const colMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD, uTime, uDepthTex: uDepth, uHasDepth, uNear, uFar, uRes },
    vertexShader: COL_VS,
    fragmentShader: COL_FS,
    side: THREE.DoubleSide,
    ...PREMUL,
  });
  const colMesh = new THREE.Mesh(colGeo, colMat);
  colMesh.visible = false;
  colMesh.frustumCulled = false;
  object.add(colMesh);

  const pyroGeo = new THREE.InstancedBufferGeometry().copy(buildBillboardGeo());
  const pyPos = new Float32Array(MAX_PYRO * 4);
  const pyMeta = new Float32Array(MAX_PYRO * 4);
  const pyPosAttr = new THREE.InstancedBufferAttribute(pyPos, 4);
  const pyMetaAttr = new THREE.InstancedBufferAttribute(pyMeta, 4);
  pyroGeo.setAttribute('iPos', pyPosAttr);
  pyroGeo.setAttribute('iMeta', pyMetaAttr);
  pyroGeo.instanceCount = 0;

  const pyroUniforms = { uFog, uFogD, uSunDir: uSun, uHasDepth, uNear, uFar, uRes, uDepthTex: uDepth };
  pyro3d.bind(pyroUniforms);
  const pyroMat = new THREE.ShaderMaterial({
    uniforms: pyroUniforms,
    vertexShader: PYRO3D_BILLOW_VS,
    fragmentShader: PYRO3D_BILLOW_FS,
    ...PREMUL,
  });
  const pyroMesh = new THREE.Mesh(pyroGeo, pyroMat);
  pyroMesh.visible = false;
  pyroMesh.frustumCulled = false;
  object.add(pyroMesh);

  const dropGeo = new THREE.InstancedBufferGeometry().copy(new THREE.SphereGeometry(0.11, 8, 6));
  const drPos = new Float32Array(MAX_DROPS * 4);
  const drVel = new Float32Array(MAX_DROPS * 4);
  const drPosAttr = new THREE.InstancedBufferAttribute(drPos, 4);
  const drVelAttr = new THREE.InstancedBufferAttribute(drVel, 4);
  dropGeo.setAttribute('iPos', drPosAttr);
  dropGeo.setAttribute('iVel', drVelAttr);
  dropGeo.instanceCount = 0;

  const dropMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD },
    vertexShader: DROP_VS,
    fragmentShader: DROP_FS,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dropMesh = new THREE.Mesh(dropGeo, dropMat);
  dropMesh.visible = false;
  dropMesh.frustumCulled = false;
  object.add(dropMesh);

  // ---- Active Simulation State ----
  let heldLance = null;
  let flyingLance = null;
  let gateFade = null; // { pos, dir, level, close, t, dur }
  const vents = [];    // active volcanic eruption vents
  const pyros = [];    // active 3D-simulated pyro smoke plumes
  const drops = [];    // active lava drops

  // Reusable temporaries
  const vHand = new THREE.Vector3();
  const vFeet = new THREE.Vector3();
  const vGate = new THREE.Vector3();
  const vGateDir = new THREE.Vector3();
  const vAim = new THREE.Vector3();
  const vTip = new THREE.Vector3();
  const vTmp = new THREE.Vector3();
  const vNorm = new THREE.Vector3();
  const vUp = new THREE.Vector3(0, 1, 0);
  const qTmp = new THREE.Quaternion();
  const warmCam = new THREE.PerspectiveCamera(48, 1, 0.15, 200);
  warmCam.updateMatrixWorld();

  function resolveVec(src, out) {
    if (Array.isArray(src)) return out.set(src[0], src[1], src[2]);
    return out.copy(src);
  }

  function resolveHand(getHand, which, posArr, out) {
    if (typeof getHand === 'function') {
      const h = getHand(which, out);
      if (h) {
        if (Array.isArray(h)) out.set(h[0], h[1], h[2]);
        else out.copy(h);
        return out;
      }
    }
    return out.set(posArr[0], posArr[1], posArr[2]);
  }

  function aimVector(from, targetVec, yaw, out) {
    if (targetVec) {
      out.subVectors(targetVec, from);
      if (out.lengthSq() > 1e-6) return out.normalize();
    }
    return out.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
  }

  function surfaceQuat(x, z, yaw, out) {
    const e = 0.35;
    const hx = heightAt(x + e, z) - heightAt(x - e, z);
    const hz = heightAt(x, z + e) - heightAt(x, z - e);
    vNorm.set(-hx, 2 * e, -hz).normalize();
    out.setFromUnitVectors(vUp, vNorm);
    qTmp.setFromAxisAngle(vUp, yaw);
    return out.multiply(qTmp);
  }

  function orientLance(posVec, dirVec, level, size, chargeU, alpha) {
    const tier = FIRE_SPEAR_TIERS.lance[level] || FIRE_SPEAR_TIERS.lance[3];
    const L = tier.length * size;
    const R = tier.radius * size;
    lanceGroup.visible = true;
    lanceGroup.position.copy(posVec);
    qTmp.setFromUnitVectors(vTmp.set(0, 0, 1), dirVec);
    lanceGroup.quaternion.copy(qTmp);
    // Mesh local Z spans [-0.68..+0.42] (1.1 m), cross-section radius ~0.22 m at shaft
    lanceGroup.scale.set(R / 0.22, R / 0.22, L);
    uCharge.value = chargeU;
    uLevel.value = level;
    uCoreAlpha.value = alpha;
  }

  function spawnGate(posVec, dirVec, radius, closeU, level, alpha) {
    gateMesh.visible = true;
    gateMesh.position.copy(posVec);
    qTmp.setFromUnitVectors(vTmp.set(0, 0, 1), dirVec);
    gateMesh.quaternion.copy(qTmp);
    gateMesh.scale.setScalar(radius);
    uClose.value = closeU;
    uLevel.value = level;
    uGateAlpha.value = alpha;
  }

  function endFlyRibbons() {
    if (!ribbons || !flyingLance) return;
    if (flyingLance.rFire) { ribbons.end(flyingLance.rFire); flyingLance.rFire = 0; }
    if (flyingLance.rSmoke) { ribbons.end(flyingLance.rSmoke); flyingLance.rSmoke = 0; }
  }

  function dropLance() {
    if (!heldLance) return;
    heldLance = null;
    if (!flyingLance) lanceGroup.visible = false;
    if (!gateFade) gateMesh.visible = false;
  }

  // ---- 1. Held Solar Fire Lance (`lance`, `aimLance`, `releaseLance`) ----
  function lance({
    pos = [0, 1.32, 0],
    target = null,
    yaw = 0,
    getHand = null,
    feet = null,
    size = 1,
    hold = true,
    fullCharge = 1.25,
    throwHit = 0.11,
  } = {}) {
    dropLance();
    if (flyingLance) { endFlyRibbons(); flyingLance = null; }
    gateFade = null;

    const fPos = feet ? resolveVec(feet, new THREE.Vector3()) : new THREE.Vector3(pos[0], heightAt(pos[0], pos[2]), pos[2]);
    const tVec = target ? new THREE.Vector3(target[0], target[1], target[2]) : null;
    const handPos = resolveHand(getHand, 'R', pos, new THREE.Vector3());
    const dir0 = aimVector(handPos, tVec, yaw, new THREE.Vector3());

    heldLance = {
      t: 0,
      holding: !!hold,
      releasing: false,
      throwT: 0,
      fullCharge,
      throwHit,
      level: 0,
      yaw,
      size,
      feet,
      feetFallback: fPos,
      posFallback: pos,
      getHand,
      hasTarget: !!tVec,
      targetVec: tVec ? tVec.clone() : new THREE.Vector3(),
      gatePos: new THREE.Vector3(),
      gateDir: dir0.clone(),
    };
    stepHeldLance(0);
    onCast?.(arrOf(handPos), arrOf(dir0), { kind: 'charge', level: 0, fullCharge });
  }

  function aimLance(yaw, target = null) {
    if (!heldLance || !heldLance.holding) return;
    heldLance.yaw = yaw;
    if (target) {
      if (Array.isArray(target)) heldLance.targetVec.set(target[0], target[1], target[2]);
      else heldLance.targetVec.copy(target);
      heldLance.hasTarget = true;
    } else {
      heldLance.hasTarget = false;
    }
  }

  function releaseLance({ throwHit = 0.11, yaw, target } = {}) {
    if (!heldLance) return -1;
    const h = heldLance;
    if (yaw !== undefined) h.yaw = yaw;
    if (target !== undefined) aimLance(h.yaw, target);
    if (h.releasing) return h.level;
    h.holding = false;
    h.releasing = true;
    h.throwT = 0;
    h.throwHit = throwHit;
    const handPos = resolveHand(h.getHand, 'R', h.posFallback, vHand);
    onCast?.(arrOf(handPos), arrOf(h.gateDir), { kind: 'lanceThrow', level: h.level, leaves: throwHit });
    return h.level;
  }

  function stepHeldLance(dt) {
    if (!heldLance) return;
    const h = heldLance;
    const k = h.size;
    h.t += dt;
    if (h.releasing) h.throwT += dt;

    const feetVec = h.feet ? resolveVec(h.feet, vFeet) : vFeet.copy(h.feetFallback);
    const handPos = resolveHand(h.getHand, 'R', h.posFallback, vHand);

    if (!h.releasing) {
      let lv = 0;
      for (const g of FIRE_SPEAR_TIERS.chargeGrows) if (h.t >= g) lv++;
      if (lv > h.level) {
        h.level = lv;
        onChargeStep?.(arrOf(handPos), lv);
      }
    }

    const sn = Math.sin(h.yaw), cs = Math.cos(h.yaw);
    const [ahead, up, left] = GATE_CFG.hand;
    vGate.set(
      feetVec.x + (sn * ahead + cs * left) * k,
      feetVec.y + up * k,
      feetVec.z + (cs * ahead - sn * left) * k,
    );
    const aimTarget = h.hasTarget ? h.targetVec : null;
    aimVector(vGate, aimTarget, h.yaw, vGateDir);
    vGate.addScaledVector(vGateDir, GATE_CFG.ahead * k);
    h.gatePos.copy(vGate);
    h.gateDir.copy(vGateDir);

    const tier = FIRE_SPEAR_TIERS.lance[h.level] || FIRE_SPEAR_TIERS.lance[3];
    const closeU = h.releasing ? 1.0 : clamp(h.t / Math.max(0.05, h.fullCharge), 0, 1);
    const gateIn = smoothstep(0.0, 0.14, h.t);
    spawnGate(vGate, vGateDir, tier.gateR * k, closeU, h.level, gateIn);

    aimVector(handPos, aimTarget, h.yaw, vAim);
    const throwU = h.releasing ? clamp(h.throwT / Math.max(0.02, h.throwHit), 0, 1) : 0;
    vAim.y += CHARGE_TILT * (1 - throwU);
    vAim.normalize();
    vTip.copy(handPos).addScaledVector(vAim, tier.length * CHARGE_GRIP * k);
    orientLance(vTip, vAim, h.level, k, closeU, smoothstep(0.0, 0.08, h.t));

    if (h.releasing && h.throwT >= h.throwHit) {
      const from = h.gatePos.clone().addScaledVector(h.gateDir, Math.min(0, vTmp.copy(handPos).sub(h.gatePos).dot(h.gateDir)));
      const dir = h.gateDir.clone().normalize();
      const launchTarget = h.hasTarget ? h.targetVec.clone() : null;
      const targetDist = launchTarget ? from.distanceTo(launchTarget) : 11.5 * k;
      const lvl = h.level;
      const maxRange = Math.max(tier.range * k, targetDist + PASS_PAST * k);
      const stopAt = Math.min(tier.range * k, targetDist + PASS_PAST * k);

      gateFade = { pos: h.gatePos.clone(), dir: dir.clone(), radius: tier.gateR * k, level: lvl, t: 0, dur: 0.44 };
      heldLance = null;

      let rFire = 0, rSmoke = 0;
      if (ribbons) {
        rSmoke = ribbons.begin({ palette: 'fireSmoke', width: tier.ribbonW * 1.85 * k, life: 0.42, expand: 2.1, minStep: 0.16 });
        rFire  = ribbons.begin({ palette: 'fire', width: tier.ribbonW * k, life: 0.24, minStep: 0.14 });
        const fArr = arrOf(from);
        ribbons.push(rSmoke, fArr);
        ribbons.push(rFire, fArr);
      }

      const estLeft = (stopAt - 0.01) / (tier.speed * k);
      onFly?.(arrOf(from), arrOf(dir), { kind: 'lance', level: lvl, heavy: tier.heavy, launching: true, left: estLeft });

      flyingLance = {
        level: lvl,
        tier,
        pos: from,
        dir,
        target: launchTarget,
        targetDist,
        far: 0.01,
        stopAt,
        size: k,
        rFire,
        rSmoke,
        flyTimer: 0,
        done: new Set(),
        impactDone: false,
      };
      orientLance(flyingLance.pos, flyingLance.dir, lvl, k, 1.0, 1.0);
    }
  }

  function stepFlyingLance(dt) {
    if (!flyingLance) return;
    const s = flyingLance;
    const k = s.size;
    const stepLen = s.tier.speed * k * dt;
    let left = stepLen;
    let over = false;
    const dummies = getDummies() || [];

    while (left > 1e-4) {
      const ds = Math.min(left, 0.35 * k);
      left -= ds;
      s.pos.addScaledVector(s.dir, ds);
      s.far += ds;

      for (const d of dummies) {
        if (!d || !d.pos || s.done.has(d)) continue;
        const dist = Math.hypot(d.pos.x - s.pos.x, d.pos.z - s.pos.z);
        const r = (d.radius || 0.45) + s.tier.hitRadius * k;
        if (dist <= r && s.pos.y >= d.pos.y - 0.35 * k && s.pos.y <= d.pos.y + (d.height || 1.85) + 0.65 * k) {
          s.done.add(d);
          if (typeof d.hit === 'function') d.hit(arrOf(s.pos), s.tier.hitPower);
          if (!s.impactDone) {
            s.impactDone = true;
            onLanceImpact?.([d.pos.x, Math.min(s.pos.y, d.pos.y + (d.height || 1.85) * 0.72), d.pos.z], {
              level: s.level, heavy: s.tier.heavy, scale: 0.72 + 0.14 * s.level, pierceHit: true,
            });
          } else {
            onLanceImpact?.(arrOf(s.pos), {
              level: s.level, heavy: false, scale: 0.52 + 0.08 * s.level, pierceHit: true,
            });
          }
        }
      }

      if (!s.impactDone && s.target && s.far >= s.targetDist - 0.35 * k) {
        s.impactDone = true;
        onLanceImpact?.(arrOf(s.pos), {
          level: s.level, heavy: s.tier.heavy, scale: 0.78 + 0.14 * s.level, pierceHit: false,
        });
      }

      const gy = heightAt(s.pos.x, s.pos.z);
      if (s.pos.y <= gy + 0.12 * k) {
        s.pos.y = gy + 0.12 * k;
        if (!s.impactDone) {
          s.impactDone = true;
          onLanceImpact?.(arrOf(s.pos), {
            level: s.level, heavy: s.tier.heavy, scale: 0.78 + 0.14 * s.level, pierceHit: false,
          });
        }
        over = true;
        break;
      }

      if (s.far >= s.stopAt) {
        if (!s.impactDone) {
          s.impactDone = true;
          onLanceImpact?.(arrOf(s.pos), {
            level: s.level, heavy: s.tier.heavy, scale: 0.78 + 0.14 * s.level, pierceHit: false,
          });
        }
        over = true;
        break;
      }
    }

    if (ribbons) {
      const pArr = arrOf(s.pos);
      if (s.rSmoke) ribbons.push(s.rSmoke, pArr);
      if (s.rFire) ribbons.push(s.rFire, pArr);
    }

    s.flyTimer += dt;
    if (!over && s.flyTimer >= 0.09) {
      s.flyTimer = 0;
      const remTime = Math.max(0, (s.stopAt - s.far) / Math.max(1, s.tier.speed * k));
      onFly?.(arrOf(s.pos), arrOf(s.dir), { kind: 'lance', level: s.level, heavy: s.tier.heavy, launching: false, left: remTime });
    }

    if (over) {
      endFlyRibbons();
      flyingLance = null;
      if (!heldLance) lanceGroup.visible = false;
    } else {
      orientLance(s.pos, s.dir, s.level, k, 1.0, 1.0);
    }
  }

  // ---- 2. Volcanic Eruption from Swipe-Up (`eruptFromHeld`, `erupt`) ----
  function spawnPyroPuff(pos, vel, r0, r1, life, heatBoost = 1.0) {
    if (pyros.length >= MAX_PYRO) pyros.shift();
    pyros.push({
      x: pos[0], y: pos[1], z: pos[2],
      vx: vel[0], vy: vel[1], vz: vel[2],
      r0, r1, age: 0, life,
      clip: Math.floor(rand() * 3),
      spin: (rand() - 0.5) * TAU,
      spinRate: (rand() - 0.5) * 0.9,
      heatBoost,
    });
  }

  function spawnLavaDrop(x, y, z, vx, vy, vz, scale, life) {
    if (drops.length >= MAX_DROPS) drops.shift();
    drops.push({ x, y, z, vx, vy, vz, scale, age: 0, life });
  }

  function erupt({
    centre = [0, 0, -4.5],
    yaw = 0,
    level = 3,
    size = 1,
    telegraph = 0.24,
  } = {}) {
    const lv = clamp(level | 0, 0, 3);
    const cfg = FIRE_SPEAR_TIERS.erupt[lv];
    const cx = centre[0], cz = centre[2];
    const k = size;
    const count = cfg.vents;

    const specs = [{ x: cx, z: cz, delay: 0, isCenter: true, scale: cfg.centerScale * k }];
    const outerN = count - 1;
    const baseAng = yaw + 0.35;
    for (let i = 0; i < outerN; i++) {
      const a = baseAng + (i / outerN) * TAU + (rand() - 0.5) * 0.28;
      const dist = cfg.zoneR * (0.76 + rand() * 0.28) * k;
      specs.push({
        x: cx + Math.sin(a) * dist,
        z: cz + Math.cos(a) * dist,
        delay: (i + 1) * cfg.stagger,
        isCenter: false,
        scale: (0.76 + rand() * 0.20) * k,
      });
    }

    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      if (vents.length >= MAX_VENTS) vents.shift();
      const gy = heightAt(sp.x, sp.z);
      vents.push({
        x: sp.x,
        y: gy,
        z: sp.z,
        t: -sp.delay,
        telegraph,
        eruptDur: sp.isCenter ? 1.55 : 1.25,
        coolDur: sp.isCenter ? 1.85 : 1.45,
        radius: cfg.ventR * sp.scale,
        height: cfg.height * sp.scale,
        level: lv,
        isCenter: sp.isCenter,
        index: i,
        count,
        seed: rand(),
        quat: surfaceQuat(sp.x, sp.z, rand() * TAU, new THREE.Quaternion()),
        erupted: false,
        smokeSpawned: 0,
      });
    }

    onEruptBegin?.([cx, heightAt(cx, cz), cz], lv);
    return lv;
  }

  function eruptFromHeld({ centre, yaw } = {}) {
    const h = heldLance;
    const lv = h ? h.level : 3;
    const useYaw = yaw !== undefined ? yaw : (h ? h.yaw : 0);
    const size = h ? h.size : 1;
    dropLance();
    if (h) {
      gateFade = { pos: h.gatePos.clone(), dir: h.gateDir.clone(), radius: (FIRE_SPEAR_TIERS.lance[lv]?.gateR || 1.1) * size, level: lv, t: 0, dur: 0.34 };
    }
    return erupt({ centre, yaw: useYaw, level: lv, size, telegraph: 0.24 });
  }

  function triggerVentBurst(v) {
    const dummies = getDummies() || [];
    for (const d of dummies) {
      if (!d || !d.pos || typeof d.hit !== 'function') continue;
      const dist = Math.hypot(d.pos.x - v.x, d.pos.z - v.z);
      if (dist <= v.radius * 1.35 + (d.radius || 0.45)) {
        d.hit([v.x, v.y, v.z], v.isCenter ? 1.55 : 0.85);
      }
    }

    // Spawn surging 3D-simulated pyro smoke clouds directly out of the erupting vent
    const puffN = v.isCenter ? (3 + v.level) : 2;
    for (let i = 0; i < puffN; i++) {
      const a = rand() * TAU;
      const rOff = v.radius * (0.15 + 0.45 * rand());
      const vy = (2.8 + rand() * 3.4) * (v.isCenter ? 1.15 : 0.9);
      const r0 = v.radius * (0.95 + 0.35 * rand());
      spawnPyroPuff(
        [v.x + Math.cos(a) * rOff, v.y + 0.55 + rand() * v.height * 0.28, v.z + Math.sin(a) * rOff],
        [Math.cos(a) * (1.2 + rand() * 1.4), vy, Math.sin(a) * (1.2 + rand() * 1.4)],
        r0,
        r0 * (2.0 + rand() * 0.7),
        1.45 + rand() * 0.75,
        v.isCenter ? 1.08 : 0.88,
      );
    }

    // Ballistic molten lava droplets launched upward
    const dropN = v.isCenter ? (8 + v.level * 4) : 4;
    for (let i = 0; i < dropN; i++) {
      const a = rand() * TAU;
      const hSp = 1.6 + rand() * 4.4;
      const vSp = 6.5 + rand() * (v.isCenter ? 7.5 : 5.0);
      spawnLavaDrop(
        v.x + Math.cos(a) * 0.25,
        v.y + 0.25,
        v.z + Math.sin(a) * 0.25,
        Math.cos(a) * hSp,
        vSp,
        Math.sin(a) * hSp,
        0.55 + rand() * 0.75,
        0.75 + rand() * 0.65,
      );
    }

    onEruptVent?.([v.x, v.y, v.z], {
      level: v.level,
      isCenter: v.isCenter,
      index: v.index,
      count: v.count,
      radius: v.radius,
      height: v.height,
    });
  }

  function stepEruption(dt) {
    // 1) Vents (crack discs + flame columns)
    let crCount = 0;
    let colCount = 0;
    for (let i = vents.length - 1; i >= 0; i--) {
      const v = vents[i];
      v.t += dt;
      if (v.t < 0) continue;

      const totalDur = v.telegraph + v.eruptDur + v.coolDur;
      if (v.t >= totalDur) {
        vents.splice(i, 1);
        continue;
      }

      if (!v.erupted && v.t >= v.telegraph) {
        v.erupted = true;
        triggerVentBurst(v);
      }

      // Secondary trailing pyro puff mid-eruption
      if (v.erupted && v.smokeSpawned < 2 && v.t >= v.telegraph + (v.smokeSpawned + 1) * 0.28) {
        v.smokeSpawned++;
        const a = rand() * TAU;
        spawnPyroPuff(
          [v.x + Math.cos(a) * 0.35, v.y + v.height * 0.24, v.z + Math.sin(a) * 0.35],
          [Math.cos(a) * 1.1, 2.4 + rand() * 1.8, Math.sin(a) * 1.1],
          v.radius * 1.05,
          v.radius * 2.55,
          1.5 + rand() * 0.55,
          0.72,
        );
      }

      // Ground magma crack instance
      const ci = crCount++;
      const c4 = ci * 4;
      const crackIn = smoothstep(0.0, 0.14, v.t);
      const crackOut = smoothstep(totalDur, totalDur - 0.85, v.t);
      const radMult = v.t < v.telegraph ? lerp(0.55, 1.0, v.t / v.telegraph) : 1.08;
      const heat = v.t < v.telegraph
        ? lerp(0.45, 1.0, v.t / v.telegraph)
        : 1.0 - smoothstep(v.telegraph + v.eruptDur * 0.4, totalDur - 0.2, v.t) * 0.86;
      crPos[c4] = v.x; crPos[c4 + 1] = v.y + 0.05; crPos[c4 + 2] = v.z; crPos[c4 + 3] = v.radius * 1.55 * radMult;
      crRot[c4] = v.quat.x; crRot[c4 + 1] = v.quat.y; crRot[c4 + 2] = v.quat.z; crRot[c4 + 3] = v.quat.w;
      crState[c4] = v.t / totalDur; crState[c4 + 1] = v.seed; crState[c4 + 2] = heat; crState[c4 + 3] = crackIn * crackOut;

      // Volcanic flame-geyser column instance
      if (v.erupted && v.t < v.telegraph + v.eruptDur * 0.82) {
        const erAge = (v.t - v.telegraph) / (v.eruptDur * 0.82);
        const ki = colCount++;
        const k4 = ki * 4;
        const hRise = smoothstep(0.0, 0.14, erAge);
        const rShrink = 1.0 - smoothstep(0.45, 1.0, erAge) * 0.42;
        const colAlpha = smoothstep(0.0, 0.08, erAge) * smoothstep(1.0, 0.56, erAge);
        colPos[k4] = v.x; colPos[k4 + 1] = v.y - 0.10; colPos[k4 + 2] = v.z; colPos[k4 + 3] = v.radius * 0.80 * rShrink;
        colState[k4] = erAge; colState[k4 + 1] = v.height * hRise; colState[k4 + 2] = v.seed; colState[k4 + 3] = colAlpha;
      }
    }

    crackGeo.instanceCount = crCount;
    crackMesh.visible = crCount > 0;
    if (crCount > 0) crPosAttr.needsUpdate = crRotAttr.needsUpdate = crStateAttr.needsUpdate = true;

    colGeo.instanceCount = colCount;
    colMesh.visible = colCount > 0;
    if (colCount > 0) colPosAttr.needsUpdate = colStateAttr.needsUpdate = true;

    // 2) Step 3D-Simulated Pyro Smoke Plumes (back-to-front sorted)
    for (let i = pyros.length - 1; i >= 0; i--) {
      const p = pyros[i];
      p.age += dt;
      if (p.age >= p.life) { pyros.splice(i, 1); continue; }
      const drag = Math.exp(-1.55 * dt);
      p.vx *= drag; p.vz *= drag;
      p.vy = p.vy * Math.exp(-0.95 * dt) + 0.65 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.spin += p.spinRate * dt;
    }
    const pCount = pyros.length;
    pyroGeo.instanceCount = pCount;
    pyroMesh.visible = pCount > 0;
    if (pCount > 0) {
      const cx = warmCam.position.x, cy = warmCam.position.y, cz = warmCam.position.z;
      for (let i = 0; i < pCount; i++) {
        const p = pyros[i];
        p._d2 = (p.x - cx) ** 2 + (p.y - cy) ** 2 + (p.z - cz) ** 2;
      }
      pyros.sort((a, b) => b._d2 - a._d2);
      for (let i = 0; i < pCount; i++) {
        const p = pyros[i], j = i * 4;
        const u = clamp(p.age / p.life, 0, 1);
        pyPos[j] = p.x; pyPos[j + 1] = p.y; pyPos[j + 2] = p.z; pyPos[j + 3] = lerp(p.r0, p.r1, Math.pow(u, 0.56));
        pyMeta[j] = u; pyMeta[j + 1] = p.clip; pyMeta[j + 2] = p.spin; pyMeta[j + 3] = p.heatBoost;
      }
      pyPosAttr.needsUpdate = pyMetaAttr.needsUpdate = true;
    }

    // 3) Step Ballistic Magma Drops
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.age += dt;
      if (d.age >= d.life) { drops.splice(i, 1); continue; }
      d.vy -= 17.5 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      const gy = heightAt(d.x, d.z);
      if (d.y <= gy + 0.04) drops.splice(i, 1);
    }
    const dCount = drops.length;
    dropGeo.instanceCount = dCount;
    dropMesh.visible = dCount > 0;
    if (dCount > 0) {
      for (let i = 0; i < dCount; i++) {
        const d = drops[i], j = i * 4;
        const u = clamp(d.age / d.life, 0, 1);
        drPos[j] = d.x; drPos[j + 1] = d.y; drPos[j + 2] = d.z; drPos[j + 3] = d.scale * (1.0 - u * 0.45);
        drVel[j] = d.vx; drVel[j + 1] = d.vy; drVel[j + 2] = d.vz; drVel[j + 3] = smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.65, u);
      }
      drPosAttr.needsUpdate = drVelAttr.needsUpdate = true;
    }
  }

  function update(dt, camera) {
    if (camera) warmCam.position.copy(camera.position);
    uTime.value += dt;

    stepHeldLance(dt);
    stepFlyingLance(dt);
    stepEruption(dt);

    if (gateFade) {
      gateFade.t += dt;
      const u = gateFade.t / gateFade.dur;
      if (u >= 1.0) {
        gateFade = null;
        if (!heldLance) gateMesh.visible = false;
      } else {
        const flareR = gateFade.radius * (1.0 + 0.42 * Math.sin(u * Math.PI * 0.7));
        spawnGate(gateFade.pos, gateFade.dir, flareR, 1.0, gateFade.level, 1.0 - u * u);
      }
    }

    const active = isActive();
    object.visible = active;
  }

  function isActive() {
    return !!(
      heldLance ||
      flyingLance ||
      gateFade ||
      vents.length ||
      pyros.length ||
      drops.length
    );
  }

  function clear() {
    endFlyRibbons();
    heldLance = null;
    flyingLance = null;
    gateFade = null;
    vents.length = 0;
    pyros.length = 0;
    drops.length = 0;
    lanceGroup.visible = false;
    gateMesh.visible = false;
    crackMesh.visible = false;
    colMesh.visible = false;
    pyroMesh.visible = false;
    dropMesh.visible = false;
    crackGeo.instanceCount = 0;
    colGeo.instanceCount = 0;
    pyroGeo.instanceCount = 0;
    dropGeo.instanceCount = 0;
    object.visible = false;
  }

  function warm(renderer) {
    if (!renderer) return;
    const saved = [];
    const prep = (m, attrPos = null, attrB = null) => {
      saved.push({ m, visible: m.visible, ic: m.geometry?.instanceCount });
      m.visible = true;
      if (m.geometry && m.geometry.isInstancedBufferGeometry) {
        if (attrPos) { attrPos[0] = 0; attrPos[1] = -20; attrPos[2] = 0; attrPos[3] = 0.01; }
        if (attrB) { attrB[0] = 0; attrB[1] = 0.01; attrB[2] = 0; attrB[3] = 0.01; }
        m.geometry.instanceCount = 1;
      }
    };
    const wasVis = object.visible;
    const lgVis = lanceGroup.visible;
    object.visible = true;
    lanceGroup.visible = true;
    prep(coreMesh);
    prep(mantleMesh);
    prep(gateMesh);
    prep(crackMesh, crPos, crState);
    prep(colMesh, colPos, colState);
    prep(pyroMesh, pyPos, pyMeta);
    prep(dropMesh, drPos, drVel);
    crRot[3] = 1;
    crPosAttr.needsUpdate = crRotAttr.needsUpdate = crStateAttr.needsUpdate = true;
    colPosAttr.needsUpdate = colStateAttr.needsUpdate = true;
    pyPosAttr.needsUpdate = pyMetaAttr.needsUpdate = true;
    drPosAttr.needsUpdate = drVelAttr.needsUpdate = true;

    renderer.compile(object, warmCam);
    pyro3d.warm(renderer);

    for (const entry of saved) {
      entry.m.visible = entry.visible;
      if (entry.ic !== undefined && entry.m.geometry) entry.m.geometry.instanceCount = entry.ic;
    }
    lanceGroup.visible = lgVis;
    object.visible = wasVis;
  }

  function setFog({ colour, density } = {}) {
    if (colour !== undefined) {
      if (colour.isColor) uFog.value.copy(colour);
      else uFog.value.set(colour);
    }
    if (density !== undefined) uFogD.value = density;
  }

  function setDepth(tex, near = 0.15, far = 260, w = 800, h = 600) {
    uDepth.value = tex || null;
    uHasDepth.value = tex ? 1.0 : 0.0;
    uNear.value = near;
    uFar.value = far;
    uRes.value.set(Math.max(1, w), Math.max(1, h));
  }

  function dispose() {
    clear();
    for (const m of [coreMesh, mantleMesh, gateMesh, crackMesh, colMesh, pyroMesh, dropMesh]) {
      m.geometry?.dispose();
      m.material?.dispose();
    }
  }

  return {
    object,
    ready: pyro3d.ready,
    isReady: () => pyro3d.isReady(),
    lance,
    aimLance,
    releaseLance,
    eruptFromHeld,
    erupt,
    dropLance,
    update,
    setFog,
    setDepth,
    warm,
    clear,
    isActive,
    dispose,
    get lanceLevel() { return heldLance ? heldLance.level : -1; },
    get lanceHolding() { return !!(heldLance && heldLance.holding); },
    get eruptBusy() { return vents.length > 0; },
  };
}
