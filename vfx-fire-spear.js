/* ==========================================================================
   vfx-fire-spear.js  —  3D Painted Solar Spear-Throw & Solar Light Pillars
   (7 Dec 2026: Rebuilt 🔱 หอกไฟ on the gym's shared true-3D shape kits +
    shared GLSL shader chunks — zero flat 2D sticker cards, zero duplicate
    shape kits, zero messy charge sticks, zero heavy explosions:
       1) 🔱 หอกไฟ (Sculpted 3D Solar Valkyrie Halberd-Lance):
          - Held charge: ONE shared Studio Ghibli painted `'solar'` magic
            circle (`vfx-magic-circle.js`) beside Vivi's right shoulder +
            sculpted 3D dark-bronze/obsidian & molten-gold winged lance with
            a sleek, tapered 3D flame-wind veil (`vfx-shader-chunks.js`),
            pulsing a compact 3D solar shock-ring (`vfx-anime-waves.js`) at
            each charge tier (Lv.1–3).
          - Throw & Flight: launch circle burst-dissolves + 3D sculpted
            solar Mach collar + swirling 3D plasma-wind funnel + tapered 3D
            solar light-lance (`vfx-anime-waves.js`, `palette: 'solar'`) +
            silky Catmull-Rom fire ribbon (`vfx-ribbon-trail.js`).
          - Pierce: tapered 3D piercing solar light-lance slicing straight
            through the target + twin 3D curved Mach collars + 3D exit
            plasma-wind funnel + crisp golden glint & restrained light motes
            + clean painted ground seal (`vfx-magic-circle.js` `'minimal'`).
       2) ☀️ เสาแสง (Solar Light Pillars, swipe up Lv.0–3: 1 / 3 / 5 / 7):
          painted ground Solar Sigils -> monumental vertical Solar Light
          Pillars shooting straight skyward with rising halo rings & motes.)

   One job: render and simulate Fire's held-charge & swipe-up pair with 0 draws
   and 0 triangles when idle and 0 shader recompilations in play.
   ========================================================================== */
import * as THREE from 'three';
import {
  VFX_NOISE_GLSL,
  VFX_EDGE_GLSL,
  VFX_PREMUL_BLEND,
} from './vfx-shader-chunks.js';
import { createVfxMagicCircle } from './vfx-magic-circle.js';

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
    { length: 2.20, radius: 0.050, speed: 42, range: 18, hitRadius: 0.62, hitPower: 0.85, gateR: 0.54, beamR: 0.18, collarR: 1.06, heavy: false },
    { length: 2.50, radius: 0.056, speed: 46, range: 22, hitRadius: 0.76, hitPower: 1.10, gateR: 0.62, beamR: 0.22, collarR: 1.24, heavy: false },
    { length: 2.80, radius: 0.062, speed: 50, range: 26, hitRadius: 0.90, hitPower: 1.40, gateR: 0.70, beamR: 0.26, collarR: 1.44, heavy: true  },
    { length: 3.10, radius: 0.068, speed: 54, range: 30, hitRadius: 1.06, hitPower: 1.75, gateR: 0.78, beamR: 0.30, collarR: 1.62, heavy: true  },
  ],
  erupt: [
    { vents: 1, zoneR: 0.0, ventR: 0.56, height: 10.5, centerScale: 1.00, stagger: 0.000 },
    { vents: 3, zoneR: 2.8, ventR: 0.48, height: 11.5, centerScale: 1.15, stagger: 0.095 },
    { vents: 5, zoneR: 3.9, ventR: 0.45, height: 12.5, centerScale: 1.24, stagger: 0.075 },
    { vents: 7, zoneR: 5.0, ventR: 0.42, height: 13.8, centerScale: 1.35, stagger: 0.062 },
  ],
};

// Framed cleanly beside Vivi's right shoulder (never covers her body or face)
const CHARGE_TILT = 0.14;
const CHARGE_GRIP = 0.36;
const GATE_CFG = { ahead: 0.96, up: 1.48, right: 0.86 };
const MAX_PILLARS = 14;
const MAX_RINGS = 32;
const MAX_SPARKS = 100;
const PASS_PAST = 2.6;

const SOLAR_RAMP_GLSL = /* glsl */`
${VFX_NOISE_GLSL}
// Pure Solar Anime Ramp (rich SDR contrast without bloom + clean HDR lift with bloom)
vec3 fsSolarRamp(float t) {
  vec3 ink   = vec3(0.16, 0.026, 0.024);
  vec3 crim  = vec3(0.86, 0.15, 0.045);
  vec3 amber = vec3(1.22, 0.56, 0.10);
  vec3 gold  = vec3(1.48, 1.10, 0.46);
  vec3 core  = vec3(1.74, 1.62, 1.28);
  vec3 c = mix(ink, crim, smoothstep(0.04, 0.28, t));
  c = mix(c, amber, smoothstep(0.24, 0.56, t));
  c = mix(c, gold, smoothstep(0.52, 0.80, t));
  return mix(c, core, smoothstep(0.78, 0.98, t));
}
`;

// ============================================================================
// 2. Sculpted 3D Geometries
// ============================================================================

/** Sculpted Anime-UE5 Forged Obsidian-Gold Winged Valkyrie Halberd-Lance (+Z tip = +0.58, tail = -0.66). */
function buildSolarLanceGeo(radSeg = 24) {
  const pos = [], nor = [], uv = [], part = [], idx = [];
  const pushVert = (x, y, z, nx, ny, nz, u, v, p) => {
    pos.push(x, y, z);
    const nl = Math.hypot(nx, ny, nz) || 1;
    nor.push(nx / nl, ny / nl, nz / nl);
    uv.push(u, v);
    part.push(p);
  };

  const prof = [
    [-0.66, 0.000, 0.00],
    [-0.56, 0.072, 0.05],
    [-0.44, 0.112, 0.08],
    [-0.36, 0.078, 0.04],
    [-0.10, 0.088, 0.05],
    [ 0.01, 0.138, 0.18],
    [ 0.06, 0.215, 0.34],
    [ 0.15, 0.182, 0.42],
    [ 0.28, 0.124, 0.44],
    [ 0.42, 0.058, 0.42],
    [ 0.52, 0.020, 0.36],
    [ 0.58, 0.000, 0.00],
  ];
  const rows = prof.length;
  const cols = radSeg + 1;
  for (let r = 0; r < rows; r++) {
    const [z, rad, fluteAmt] = prof[r];
    const p0 = prof[Math.max(0, r - 1)], p1 = prof[Math.min(rows - 1, r + 1)];
    const dz = p1[0] - p0[0], dr = p1[1] - p0[1];
    const v = r / (rows - 1);
    for (let c = 0; c <= radSeg; c++) {
      const u = c / radSeg;
      const a = u * TAU;
      const c4 = Math.cos(a * 4.0);
      const flute = 1.0 + fluteAmt * (c4 * 0.72 + Math.pow(Math.max(0, c4), 3.0) * 0.38);
      const rx = rad * flute * (1.0 + 0.28 * smoothstep(0.45, 0.85, v));
      const ry = rad * flute * (1.0 - 0.18 * smoothstep(0.45, 0.85, v));
      const ca = Math.cos(a), sa = Math.sin(a);
      pushVert(ca * rx, sa * ry, z, ca * dz, sa * dz, -dr, u, v, 0.0);
    }
  }
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < radSeg; c++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }

  const wSeg = 14;
  for (const side of [-1, 1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= wSeg; i++) {
      const t = i / wSeg;
      const span = lerp(0.10, 0.46, Math.pow(t, 0.82)) * side;
      const zMid = lerp(0.08, -0.20, Math.pow(t, 1.15)) + Math.sin(t * Math.PI) * 0.07;
      const chord = Math.sin(Math.pow(t, 0.65) * Math.PI) * 0.120 + (1 - t) * 0.025;
      const thick = Math.sin(t * Math.PI) * 0.030 + 0.005;
      pushVert(span, 0.0,    zMid + chord * 0.55, side * 0.25, 0.0,  0.95, 0.0, t, 1.0);
      pushVert(span, thick,  zMid,                side * 0.15, 0.96, 0.15, 0.25, t, 1.0);
      pushVert(span, 0.0,    zMid - chord * 0.65, side * 0.25, 0.0, -0.95, 0.5, t, 1.0);
      pushVert(span, -thick, zMid,                side * 0.15, -0.96, 0.15, 0.75, t, 1.0);
      pushVert(span, 0.0,    zMid + chord * 0.55, side * 0.25, 0.0,  0.95, 1.0, t, 1.0);
    }
    for (let i = 0; i < wSeg; i++) {
      for (let k = 0; k < 4; k++) {
        const a = base + i * 5 + k, b = a + 1, d = a + 5, e = d + 1;
        if (side > 0) idx.push(a, d, b, b, d, e);
        else idx.push(a, b, d, b, e, d);
      }
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(idx);
  return g;
}

/** Sleek, restrained twin flame-wind silk veils hugging the held & flying lance. */
function buildFlameHelixRibbonsGeo(lenSeg = 28) {
  const pos = [], nor = [], uv = [], idx = [];
  for (let h = 0; h < 2; h++) {
    const base = pos.length / 3;
    const phase = h * Math.PI;
    for (let i = 0; i <= lenSeg; i++) {
      const v = i / lenSeg;
      const z = lerp(-0.74, 0.50, v);
      const turns = lerp(-1.10, 0.72, v) * TAU + phase;
      const env = Math.sin(v * Math.PI);
      const rOrbit = (0.125 + 0.065 * Math.sin(v * Math.PI * 0.9)) * (0.58 + 0.42 * (1 - v * 0.45));
      const width = env * (0.048 + 0.022 * (1 - v));
      const cx = Math.cos(turns) * rOrbit;
      const cy = Math.sin(turns) * rOrbit;
      const tx = -Math.sin(turns), ty = Math.cos(turns);
      const ox = Math.cos(turns), oy = Math.sin(turns);
      const sx = ox * 0.68 + tx * 0.38;
      const sy = oy * 0.68 + ty * 0.38;
      pos.push(cx - sx * width, cy - sy * width, z);
      nor.push(-sy, sx, 0.18);
      uv.push(0.0, v);
      pos.push(cx + sx * width, cy + sy * width, z);
      nor.push(-sy, sx, 0.18);
      uv.push(1.0, v);
    }
    for (let i = 0; i < lenSeg; i++) {
      const a = base + i * 2, b = a + 1, d = a + 2, e = d + 1;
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

/** Unit quad (-0.5..+0.5) for instanced Solar Pillar halo rings. */
function buildUnitQuadGeo() {
  const pos = new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]);
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

/** Pure Open Vertical Solar Light Pillar Cylinder (`y = 0..1`, dual concentric shells). */
function buildSolarPillarGeo(radSeg = 28, hSeg = 24) {
  const pos = [], nor = [], uv = [], layer = [], idx = [];
  const cols = radSeg + 1;
  const shells = [
    { id: 0.0, rad: 1.00 },
    { id: 1.0, rad: 0.28 },
  ];
  for (const sh of shells) {
    const base = pos.length / 3;
    for (let r = 0; r <= hSeg; r++) {
      const v = r / hSeg;
      const rootFlare = 1.0 + (1.0 - smoothstep(0.0, 0.14, v)) * (sh.id < 0.5 ? 0.34 : 0.18);
      const topSwell = 1.0 + smoothstep(0.65, 1.0, v) * (sh.id < 0.5 ? 0.14 : 0.0);
      const rad = sh.rad * rootFlare * topSwell;
      for (let c = 0; c <= radSeg; c++) {
        const u = c / radSeg;
        const a = u * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        pos.push(ca * rad, v, sa * rad);
        nor.push(ca, 0.0, sa);
        uv.push(u, v);
        layer.push(sh.id);
      }
    }
    for (let r = 0; r < hSeg; r++) {
      for (let c = 0; c < radSeg; c++) {
        const a = base + r * cols + c, b = a + 1, d = a + cols, e = d + 1;
        idx.push(a, d, b, b, d, e);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aLayer', new THREE.Float32BufferAttribute(layer, 1));
  g.setIndex(idx);
  return g;
}

/** Diamond light-mote octahedron for Solar Light Pillars (`☀️ เสาแสง`). */
function buildLightSparkGeo() {
  const g = new THREE.OctahedronGeometry(0.048, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setXYZ(i, p.getX(i) * 0.42, p.getY(i) * 2.6, p.getZ(i) * 0.42);
  }
  g.computeVertexNormals();
  return g;
}

// ============================================================================
// 3. Shaders (Shared `vfx-shader-chunks.js` — Crisp BOTH Bloom OFF & ON)
// ============================================================================

const LANCE_CORE_VS = /* glsl */`
attribute float aPart;
uniform float uTime, uCharge, uLevel;
varying vec3 vNorm, vView;
varying vec2 vUv;
varying float vPart, vDist;
${VFX_NOISE_GLSL}
void main() {
  vUv = uv;
  vPart = aPart;
  vec3 lp = position;
  float shimmer = (vfxFbm3(vec2(uv.x * 4.5 - uTime * 2.6, uv.y * 5.5 - uTime * 4.6)) - 0.5);
  lp.xy *= 1.0 + shimmer * 0.036 * (1.0 - aPart) * (0.35 + 0.65 * uCharge) * sin(uv.y * 3.14159);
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
varying float vPart, vDist;
${SOLAR_RAMP_GLSL}
${VFX_EDGE_GLSL}
void main() {
  float fres = vfxFresnel(vNorm, vView, 2.0);
  vec3 keyDir = normalize(vec3(0.32, 0.84, 0.44));
  float key = dot(normalize(vNorm), keyDir) * 0.5 + 0.5;
  float flow = vfxFbm3(vec2(vUv.x * 4.2 + vUv.y * 1.4 - uTime * 2.0, vUv.y * 6.0 - uTime * 4.8));
  float veins = smoothstep(0.56, 0.86, vfxFbm3(vec2(vUv.x * 7.5 + uTime * 0.8, vUv.y * 8.5 - uTime * 4.4)));

  vec3 col;
  if (vPart > 0.5) {
    // Sculpted bronze-obsidian wing blades with fiery gold-crimson forged edges (crisp with Bloom OFF!)
    float edgeMask = pow(max(1e-4, 1.0 - abs(vUv.x - 0.5) * 2.0), 1.8);
    float bladeRim = clamp(fres * 0.88 + smoothstep(0.42, 0.98, vUv.y) * 0.72 + (1.0 - edgeMask) * 0.58, 0.0, 1.0);
    vec3 forgedWing = mix(vec3(0.11, 0.024, 0.022), vec3(0.36, 0.075, 0.038), key * 0.72 + flow * 0.28);
    vec3 wingFire = fsSolarRamp(clamp(0.34 + 0.58 * bladeRim + 0.14 * uCharge, 0.0, 1.0));
    col = mix(forgedWing, wingFire, smoothstep(0.18, 0.74, bladeRim));
  } else {
    float ridge = pow(max(1e-4, abs(cos(vUv.x * 12.56637))), 3.2);
    float bladeZone = smoothstep(0.42, 0.62, vUv.y);
    float tipHot = smoothstep(0.66, 0.97, vUv.y);
    float spine = clamp(ridge * (0.48 + 0.52 * bladeZone) + veins * 0.36 * (0.35 + 0.65 * uCharge) + tipHot * 0.84 + fres * 0.52, 0.0, 1.0);
    vec3 forged = mix(vec3(0.14, 0.030, 0.024), vec3(0.54, 0.12, 0.048), key * 0.55 + flow * 0.25 + bladeZone * 0.25);
    vec3 magma = fsSolarRamp(clamp(0.36 + 0.58 * spine + 0.10 * (uLevel / 3.0), 0.0, 1.0));
    col = mix(forged, magma, smoothstep(0.16, 0.66, spine));
    col += vec3(0.56, 0.42, 0.22) * tipHot * (0.50 + 0.45 * uCharge);
  }

  float endFade = smoothstep(0.0, 0.06, vUv.y) * (1.0 - smoothstep(0.95, 1.0, vUv.y));
  float a = uAlpha * (0.94 + 0.06 * endFade);
  float fd = uFogD * vDist;
  float fogF = clamp(1.0 - exp(-(fd * fd)), 0.0, 1.0);
  col = mix(col, uFog, fogF);
  gl_FragColor = vec4(col, a);
}`;

const MANTLE_VS = /* glsl */`
uniform float uTime, uCharge;
varying vec2 vUv;
varying float vDist, vViewZ;
void main() {
  vUv = uv;
  float spin = uTime * (5.2 + 2.8 * uCharge) - uv.y * 1.8;
  float cs = cos(spin), sn = sin(spin);
  vec3 lp = position;
  float swell = 1.0 + 0.10 * sin(uv.y * 10.0 - uTime * 9.0) * sin(uv.y * 3.14159);
  lp.xy = vec2(lp.x * cs - lp.y * sn, lp.x * sn + lp.y * cs) * swell;
  vec4 wp = modelMatrix * vec4(lp, 1.0);
  vec4 mv = viewMatrix * wp;
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const MANTLE_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uTime, uLevel, uCharge, uAlpha;
uniform sampler2D uDepthTex;
uniform float uHasDepth, uNear, uFar;
uniform vec2 uRes;
varying vec2 vUv;
varying float vDist, vViewZ;
${SOLAR_RAMP_GLSL}
${VFX_EDGE_GLSL}
void main() {
  float chargeVis = smoothstep(0.10, 0.42, uCharge);
  if (chargeVis <= 0.005) discard;
  float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
  float ends = smoothstep(0.0, 0.24, vUv.y) * (1.0 - smoothstep(0.74, 1.0, vUv.y));
  float streak = vfxFbm3(vec2(vUv.x * 2.8 + uTime * 1.4, vUv.y * 6.0 - uTime * 8.6));
  float erode = smoothstep(0.22, 0.72, across * 0.85 + streak * 0.50);
  float df = uHasDepth > 0.5 ? vfxSoftDepth(uDepthTex, gl_FragCoord.xy, uRes, vViewZ, uNear, uFar, 1.4) : 1.0;

  float a = clamp(erode * ends * df * chargeVis * uAlpha * (0.48 + 0.08 * uLevel), 0.0, 0.82);
  if (a <= 0.006) discard;
  float heat = clamp(across * 0.65 + streak * 0.25 + vUv.y * 0.24, 0.0, 1.0);
  vec3 col = fsSolarRamp(heat);
  // Subtle painted ember rim for clean readability with Bloom OFF
  col = mix(vec3(0.46, 0.075, 0.032), col, smoothstep(0.08, 0.45, across));
  vec3 preCol = vfxFogPremul(col * a, a, uFog, uFogD, vDist);
  gl_FragColor = vec4(preCol, a);
}`;

// ---- Pure Monumental Vertical Solar Light Pillars (Instanced, kept pristine!)
const PILLAR_VS = /* glsl */`
attribute float aLayer;
attribute vec4 iPos;
attribute vec4 iState;
uniform float uTime;
varying vec3 vNorm, vView;
varying vec2 vUv;
varying float vLayer, vAge, vSeed, vAlpha, vDist, vViewZ;
void main() {
  vUv = uv;
  vLayer = aLayer;
  vAge = iState.x;
  vSeed = iState.z;
  vAlpha = iState.w;
  if (vAlpha <= 0.003 || iPos.w <= 0.004 || iState.y <= 0.02) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 lp = position;
  float pulse = 1.0 + (1.0 - aLayer) * 0.045 * sin(uv.y * 10.0 - uTime * 14.0 + vSeed * 12.0);
  lp.x *= iPos.w * pulse;
  lp.z *= iPos.w * pulse;
  lp.y *= iState.y;
  vec3 wp = iPos.xyz + lp;
  vNorm = normalize(normal);
  vView = normalize(cameraPosition - wp);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const PILLAR_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uTime;
uniform sampler2D uDepthTex;
uniform float uHasDepth, uNear, uFar;
uniform vec2 uRes;
varying vec3 vNorm, vView;
varying vec2 vUv;
varying float vLayer, vAge, vSeed, vAlpha, vDist, vViewZ;
${SOLAR_RAMP_GLSL}
${VFX_EDGE_GLSL}
void main() {
  float ndv = clamp(abs(dot(normalize(vNorm), normalize(vView))), 0.0, 1.0);
  float footSoft = smoothstep(0.0, 0.035, vUv.y);
  float skySoft  = 1.0 - smoothstep(0.62, 1.0, vUv.y);

  float flutes = 0.5 + 0.5 * sin(vUv.x * 18.84955 + vUv.y * 2.5 - uTime * 3.6 + vSeed * 9.0);
  float silk = vfxFbm3(vec2(vUv.x * 4.0 + vSeed * 5.0, vUv.y * 4.5 - uTime * 7.8));
  float df = uHasDepth > 0.5 ? vfxSoftDepth(uDepthTex, gl_FragCoord.xy, uRes, vViewZ, uNear, uFar, 1.2) : 1.0;

  vec3 col;
  float a;
  if (vLayer > 0.5) {
    float coreProfile = pow(max(1e-4, ndv), 1.55);
    a = clamp(coreProfile * footSoft * skySoft * df * vAlpha * 0.94, 0.0, 0.96);
    if (a <= 0.005) discard;
    col = mix(vec3(1.36, 0.78, 0.18), vec3(1.62, 1.46, 1.02), ndv);
  } else {
    float sheath = pow(max(1e-4, ndv), 0.68) * (0.50 + 0.26 * flutes + 0.26 * silk);
    float edgeFade = smoothstep(0.05, 0.36, ndv);
    a = clamp(sheath * edgeFade * footSoft * skySoft * df * vAlpha * 0.84, 0.0, 0.90);
    if (a <= 0.005) discard;
    float heat = clamp(pow(max(1e-4, ndv), 1.1) * 0.66 + silk * 0.24 + (1.0 - vUv.y) * 0.18, 0.0, 0.90);
    col = fsSolarRamp(heat);
    float rimInk = (1.0 - smoothstep(0.16, 0.56, ndv)) * 0.64;
    col = mix(col, vec3(0.42, 0.055, 0.020), rimInk);
  }

  vec3 preCol = vfxFogPremul(col * a, a, uFog, uFogD, vDist);
  gl_FragColor = vec4(preCol, a);
}`;

// ---- Crisp Concentric Solar Halo Rings (for Solar Light Pillars)
const RING_VS = /* glsl */`
attribute vec4 iCenter;
attribute vec4 iNormal;
attribute vec4 iState;
varying vec2 vUv;
varying float vAge, vThick, vKind, vAlpha, vDist;
void main() {
  vUv = uv;
  vAge = iState.x;
  vThick = iState.y;
  vKind = iNormal.w;
  vAlpha = iState.w;
  if (vAlpha <= 0.003 || iCenter.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iNormal.xyz);
  vec3 upRef = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upRef, fwd));
  vec3 up = cross(fwd, right);

  float cs = cos(iState.z), sn = sin(iState.z);
  vec2 q = position.xy;
  vec2 rq = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs) * (iCenter.w * 2.0);
  vec3 wp = iCenter.xyz + right * rq.x + up * rq.y;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const RING_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD;
varying vec2 vUv;
varying float vAge, vThick, vKind, vAlpha, vDist;
${VFX_EDGE_GLSL}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r >= 0.99) discard;
  float edgeClip = 1.0 - smoothstep(0.88, 0.99, r);

  vec3 col;
  float a;
  if (vKind > 1.5) {
    float glow = exp(-r * r * 5.2) * edgeClip;
    float innerRing = exp(-pow((r - 0.52) * 14.0, 2.0)) * 0.52;
    a = clamp((glow * 0.58 + innerRing * 0.48) * vAlpha, 0.0, 0.85);
    if (a <= 0.005) discard;
    col = mix(vec3(0.86, 0.14, 0.12), vec3(1.52, 1.08, 0.52), clamp(glow * 1.1 + innerRing, 0.0, 1.0));
  } else if (vKind > 0.5) {
    float ang = r > 1e-4 ? atan(p.y, p.x) : 0.0;
    float cross4 = pow(max(1e-4, abs(cos(ang * 2.0))), 26.0) * (1.0 - smoothstep(0.0, 0.96, r));
    float diag4  = pow(max(1e-4, abs(cos(ang * 2.0 + 0.7854))), 30.0) * (1.0 - smoothstep(0.0, 0.62, r)) * 0.55;
    float core   = exp(-r * r * 28.0);
    float val = clamp((core * 1.0 + cross4 * 0.95 + diag4) * edgeClip * vAlpha, 0.0, 1.0);
    if (val <= 0.006) discard;
    col = mix(vec3(1.28, 0.28, 0.16), vec3(1.92, 1.82, 1.56), clamp(core + cross4 * 0.75, 0.0, 1.0));
    a = val;
  } else {
    float w = max(0.018, vThick);
    float d = abs(r - 0.82);
    float coreLine = exp(-pow(d / (w * 0.45), 2.0));
    float rimGlow  = exp(-pow(d / (w * 1.35), 2.0));
    float innerFade = exp(-pow(max(0.0, 0.82 - r) / (w * 2.6), 2.0)) * 0.26 * step(r, 0.82);
    float val = clamp((coreLine * 0.95 + rimGlow * 0.52 + innerFade) * edgeClip * vAlpha, 0.0, 0.96);
    if (val <= 0.006) discard;
    col = mix(vec3(0.92, 0.16, 0.10), vec3(1.78, 1.56, 1.16), clamp(coreLine * 0.92 + rimGlow * 0.25, 0.0, 1.0));
    a = val;
  }

  vec3 preCol = vfxFogPremul(col * a, a, uFog, uFogD, vDist);
  gl_FragColor = vec4(preCol, a);
}`;

// ---- Gentle Rising Golden Solar Motes (for ☀️ เสาแสง only)
const SPARK_VS = /* glsl */`
attribute vec4 iPos; // xyz: world pos, w: scale
attribute vec4 iVel; // xyz: velocity, w: alpha
attribute vec4 iCol; // rgb: tint, w: stretchBoost
varying vec3 vTint;
varying float vAlpha, vDist;
void main() {
  vAlpha = iVel.w;
  vTint = iCol.rgb;
  if (vAlpha <= 0.003 || iPos.w <= 0.002) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 vDir = normalize(iVel.xyz + vec3(0.0, 0.02, 0.0));
  vec3 side = normalize(cross(abs(vDir.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), vDir));
  vec3 bin = cross(vDir, side);
  float stretch = clamp(length(iVel.xyz) * 0.24 * iCol.w, 0.9, 14.0);
  vec3 lp = (side * position.x + bin * position.z + vDir * (position.y * stretch)) * iPos.w;
  vec4 mv = viewMatrix * vec4(iPos.xyz + lp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SPARK_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD;
varying vec3 vTint;
varying float vAlpha, vDist;
${VFX_EDGE_GLSL}
void main() {
  vec3 col = vfxFogPremul(vTint * vAlpha, vAlpha, uFog, uFogD, vDist);
  gl_FragColor = vec4(col, vAlpha);
}`;

// ============================================================================
// 4. Factory
// ============================================================================

export function createVfxFireSpear({
  heightAt = () => 0,
  getDummies = () => [],
  fog = { colour: new THREE.Color(0xc7d2de), density: 0.0045 },
  sunDir = new THREE.Vector3(0.45, 0.85, 0.35).normalize(),
  ribbons = null,
  circles = null,
  waves = null,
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

  const ownCircles = !circles;
  const circleKit = circles || createVfxMagicCircle({ fog, seed: seed + 11 });
  if (ownCircles) object.add(circleKit.object);

  const ready = Promise.resolve(true);

  const fogCol = fog && fog.colour ? (fog.colour.isColor ? fog.colour.clone() : new THREE.Color(fog.colour)) : new THREE.Color(0xc7d2de);
  const uFog = { value: fogCol };
  const uFogD = { value: fog && fog.density !== undefined ? fog.density : 0.0045 };
  const uDepth = { value: null };
  const uHasDepth = { value: 0.0 };
  const uNear = { value: 0.15 };
  const uFar = { value: 260.0 };
  const uRes = { value: new THREE.Vector2(800, 600) };

  const PREMUL = VFX_PREMUL_BLEND;

  const uTime = { value: 0 };
  const uCharge = { value: 0 };
  const uLevel = { value: 0 };
  const uCoreAlpha = { value: 0 };

  // ---- 1. Sculpted 3D Winged Halberd-Lance + Sleek Flame-Wind Veil (0 draws idle)
  const lanceGroup = new THREE.Group();
  lanceGroup.visible = false;

  const coreMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD, uTime, uCharge, uLevel, uAlpha: uCoreAlpha },
    vertexShader: LANCE_CORE_VS,
    fragmentShader: LANCE_CORE_FS,
    transparent: true,
    side: THREE.DoubleSide,
  });
  const coreMesh = new THREE.Mesh(buildSolarLanceGeo(), coreMat);
  coreMesh.frustumCulled = false;

  const mantleMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD, uTime, uLevel, uCharge, uAlpha: uCoreAlpha, uDepthTex: uDepth, uHasDepth, uNear, uFar, uRes },
    vertexShader: MANTLE_VS,
    fragmentShader: MANTLE_FS,
    side: THREE.DoubleSide,
    ...PREMUL,
  });
  const mantleMesh = new THREE.Mesh(buildFlameHelixRibbonsGeo(), mantleMat);
  mantleMesh.frustumCulled = false;
  mantleMesh.renderOrder = 5;

  lanceGroup.add(coreMesh, mantleMesh);
  object.add(lanceGroup);

  // ---- 2. Pure Monumental Vertical Solar Light Pillars (1 instanced draw active, 0 idle)
  const pillarGeo = new THREE.InstancedBufferGeometry().copy(buildSolarPillarGeo());
  const pilPos = new Float32Array(MAX_PILLARS * 4);
  const pilState = new Float32Array(MAX_PILLARS * 4);
  const pilPosAttr = new THREE.InstancedBufferAttribute(pilPos, 4);
  const pilStateAttr = new THREE.InstancedBufferAttribute(pilState, 4);
  pillarGeo.setAttribute('iPos', pilPosAttr);
  pillarGeo.setAttribute('iState', pilStateAttr);
  pillarGeo.instanceCount = 0;

  const pillarMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD, uTime, uDepthTex: uDepth, uHasDepth, uNear, uFar, uRes },
    vertexShader: PILLAR_VS,
    fragmentShader: PILLAR_FS,
    side: THREE.DoubleSide,
    ...PREMUL,
  });
  const pillarMesh = new THREE.Mesh(pillarGeo, pillarMat);
  pillarMesh.visible = false;
  pillarMesh.frustumCulled = false;
  pillarMesh.renderOrder = 5;
  object.add(pillarMesh);

  // ---- 3. Crisp Concentric Solar Halo Rings (for Solar Light Pillars)
  const ringGeo = new THREE.InstancedBufferGeometry().copy(buildUnitQuadGeo());
  const rgCenter = new Float32Array(MAX_RINGS * 4);
  const rgNormal = new Float32Array(MAX_RINGS * 4);
  const rgState = new Float32Array(MAX_RINGS * 4);
  const rgCenterAttr = new THREE.InstancedBufferAttribute(rgCenter, 4);
  const rgNormalAttr = new THREE.InstancedBufferAttribute(rgNormal, 4);
  const rgStateAttr = new THREE.InstancedBufferAttribute(rgState, 4);
  ringGeo.setAttribute('iCenter', rgCenterAttr);
  ringGeo.setAttribute('iNormal', rgNormalAttr);
  ringGeo.setAttribute('iState', rgStateAttr);
  ringGeo.instanceCount = 0;

  const ringMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD },
    vertexShader: RING_VS,
    fragmentShader: RING_FS,
    side: THREE.DoubleSide,
    ...PREMUL,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.visible = false;
  ringMesh.frustumCulled = false;
  ringMesh.renderOrder = 6;
  object.add(ringMesh);

  // ---- 4. Gentle Rising Golden Solar Motes (for ☀️ เสาแสง only)
  const sparkGeo = new THREE.InstancedBufferGeometry().copy(buildLightSparkGeo());
  const spPos = new Float32Array(MAX_SPARKS * 4);
  const spVel = new Float32Array(MAX_SPARKS * 4);
  const spCol = new Float32Array(MAX_SPARKS * 4);
  const spPosAttr = new THREE.InstancedBufferAttribute(spPos, 4);
  const spVelAttr = new THREE.InstancedBufferAttribute(spVel, 4);
  const spColAttr = new THREE.InstancedBufferAttribute(spCol, 4);
  sparkGeo.setAttribute('iPos', spPosAttr);
  sparkGeo.setAttribute('iVel', spVelAttr);
  sparkGeo.setAttribute('iCol', spColAttr);
  sparkGeo.instanceCount = 0;

  const sparkMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD },
    vertexShader: SPARK_VS,
    fragmentShader: SPARK_FS,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sparkMesh = new THREE.Mesh(sparkGeo, sparkMat);
  sparkMesh.visible = false;
  sparkMesh.frustumCulled = false;
  sparkMesh.renderOrder = 7;
  object.add(sparkMesh);

  // ---- Active Simulation State ----
  let heldLance = null;
  let flyingLance = null;
  const pillars = [];
  const rings = [];
  const sparks = [];

  // Reusable temporaries
  const vHand = new THREE.Vector3();
  const vFeet = new THREE.Vector3();
  const vGate = new THREE.Vector3();
  const vGateDir = new THREE.Vector3();
  const vAim = new THREE.Vector3();
  const vTip = new THREE.Vector3();
  const vTmp = new THREE.Vector3();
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
    return out.set(Math.sin(yaw), -0.045, Math.cos(yaw)).normalize();
  }

  function orientLance(posVec, dirVec, level, size, chargeU, alpha) {
    const tier = FIRE_SPEAR_TIERS.lance[level] || FIRE_SPEAR_TIERS.lance[3];
    const L = tier.length * size;
    const R = tier.radius * size;
    lanceGroup.visible = true;
    lanceGroup.position.copy(posVec);
    qTmp.setFromUnitVectors(vTmp.set(0, 0, 1), dirVec);
    lanceGroup.quaternion.copy(qTmp);
    lanceGroup.scale.set(R / 0.095, R / 0.095, L / 1.24);
    mantleMesh.visible = chargeU > 0.10;
    uCharge.value = chargeU;
    uLevel.value = level;
    uCoreAlpha.value = alpha;
  }

  function endFlyRibbons() {
    if (!ribbons || !flyingLance) return;
    if (flyingLance.rFire) { ribbons.end(flyingLance.rFire); flyingLance.rFire = 0; }
  }

  function dropLance() {
    if (!heldLance) return;
    heldLance = null;
    if (!flyingLance) lanceGroup.visible = false;
  }

  function pushRing({ pos, normal, r0, r1, thick = 0.06, kind = 0, dur = 0.42, riseY = 0, spin = 0 }) {
    if (rings.length >= MAX_RINGS) rings.shift();
    rings.push({
      x: pos[0], y: pos[1], z: pos[2],
      nx: normal[0], ny: normal[1], nz: normal[2],
      r0, r1, thick, kind, t: 0, dur, riseY, spin,
    });
  }

  function pushSpark(x, y, z, vx, vy, vz, scale, life, { floatUp = false, stretch = 1.0, rgb = [1.72, 1.32, 0.72] } = {}) {
    if (sparks.length >= MAX_SPARKS) sparks.shift();
    sparks.push({ x, y, z, vx, vy, vz, scale, age: 0, life, floatUp, stretch, r: rgb[0], g: rgb[1], b: rgb[2] });
  }

  // ---- 1. Held 3D Solar Piercing Lance (`lance`, `aimLance`, `releaseLance`) ----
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
      gateR: FIRE_SPEAR_TIERS.lance[0].gateR * size,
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

    const sn = Math.sin(h.yaw), cs = Math.cos(h.yaw);
    const rx = -cs, rz = sn;
    vGate.set(
      feetVec.x + (sn * GATE_CFG.ahead + rx * GATE_CFG.right) * k,
      feetVec.y + GATE_CFG.up * k,
      feetVec.z + (cs * GATE_CFG.ahead + rz * GATE_CFG.right) * k,
    );
    const aimTarget = h.hasTarget ? h.targetVec : null;
    aimVector(vGate, aimTarget, h.yaw, vGateDir);
    h.gatePos.copy(vGate);
    h.gateDir.copy(vGateDir);

    if (!h.releasing) {
      let lv = 0;
      for (const g of FIRE_SPEAR_TIERS.chargeGrows) if (h.t >= g) lv++;
      if (lv > h.level) {
        h.level = lv;
        const lvTier = FIRE_SPEAR_TIERS.lance[lv] || FIRE_SPEAR_TIERS.lance[3];
        // Compact 3D solar tier-up pulse ring around the held magic circle
        waves?.ring(arrOf(vGate), arrOf(vGateDir), {
          r0: 0.22 * k,
          r1: lvTier.gateR * 1.28 * k,
          depth0: 0.06 * k,
          depth1: 0.22 * k,
          slide: 0.16 * k,
          mode: 0,
          palette: 'solar',
          chroma: 0.85,
          swirlSpeed: 1.5,
          intensity: 0.84 + 0.06 * lv,
          life: 0.32,
        });
        onChargeStep?.(arrOf(handPos), lv);
      }
    }

    const tier = FIRE_SPEAR_TIERS.lance[h.level] || FIRE_SPEAR_TIERS.lance[3];
    const closeU = h.releasing ? 1.0 : clamp(h.t / Math.max(0.05, h.fullCharge), 0, 1);
    h.gateR = tier.gateR * k;

    const throwU = h.releasing ? clamp(h.throwT / Math.max(0.02, h.throwHit), 0, 1) : 0;
    vAim.copy(vGateDir);
    vAim.y += CHARGE_TILT * (1 - throwU);
    vAim.normalize();
    vTip.copy(vGate).addScaledVector(vAim, lerp(-0.14, 0.42, throwU) * tier.length * CHARGE_GRIP * k);
    orientLance(vTip, vAim, h.level, k, closeU, smoothstep(0.0, 0.08, h.t));

    // ONE shared Studio Ghibli painted Solar Magic Circle beside Vivi's right shoulder
    if (!h.releasing || h.throwT < h.throwHit) {
      const tIn = smoothstep(0.0, 0.16, h.t);
      const pop = lerp(0.72, 1.0, tIn) * (1.0 + 0.025 * Math.sin(uTime.value * 7.2));
      const flare = 0.22 + 0.32 * (h.level / 3.0) + (h.releasing ? 0.72 : 0.0);
      circleKit.draw({
        pos: arrOf(h.gatePos),
        normal: arrOf(h.gateDir),
        radius: h.gateR,
        style: 'solar',
        spin: uTime.value * 0.52,
        alpha: tIn,
        open: smoothstep(0.0, 0.20, h.t),
        pop,
        flare,
      });
    }

    if (h.releasing && h.throwT >= h.throwHit) {
      const from = h.gatePos.clone();
      const dir = h.gateDir.clone().normalize();
      const launchTarget = h.hasTarget ? h.targetVec.clone() : null;
      const targetDist = launchTarget ? from.distanceTo(launchTarget) : 8.5 * k;
      const lvl = h.level;
      const stopAt = Math.min(tier.range * k, targetDist + PASS_PAST * k);

      // === TRUE 3D LAUNCH SNAP (Shared Magic Circle + 3D Mach Ring + 3D Wind Funnel + 3D Light-Lance + Ribbon) ===
      const fArr = arrOf(from);
      const dArr = arrOf(dir);
      const launchGy = heightAt(from.x + dir.x * 0.85 * k, from.z + dir.z * 0.85 * k);
      const launchPos = [
        from.x + dir.x * 0.85 * k,
        Math.max(from.y + dir.y * 0.85 * k, launchGy + 1.38 * k),
        from.z + dir.z * 0.85 * k,
      ];
      // 1. Charge magic circle blossoms outward briskly so it clears before the dummy pierce blooms
      circleKit.spawn({
        pos: fArr,
        normal: dArr,
        r0: h.gateR,
        r1: h.gateR * 1.22,
        style: 'solar',
        duration: 0.20,
        openDur: 0.01,
        closeDur: 0.16,
        flare: 0.95,
        spin: uTime.value * 0.52,
      });
      // 2. Compact sculpted 3D launch Mach collar (clear of the floor, lush from behind Vivi!)
      waves?.ring(launchPos, dArr, {
        r0: 0.26 * k,
        r1: tier.collarR * 0.58 * k,
        depth0: 0.12 * k,
        depth1: 0.38 * k,
        slide: 0.45 * k,
        mode: 0,
        palette: 'solar',
        chroma: 0.88,
        swirlSpeed: 1.5,
        intensity: 1.02,
        life: 0.34,
      });
      // 3. Forward swirling 3D solar plasma-wind funnel off the launch muzzle
      waves?.curtain(launchPos, dArr, {
        len0: 0.70 * k,
        len1: (3.2 + lvl * 0.50) * k,
        rad0: 0.20 * k,
        rad1: (0.64 + lvl * 0.09) * k,
        twist: 1.55,
        flowSpeed: 11.0,
        palette: 'solar',
        chroma: 0.86,
        alpha: 0.74,
        life: 0.34,
      });
      // 4. Sleek tapered 3D solar light-lance wake shooting cleanly downrange
      const launchLen = Math.min(stopAt + 1.4 * k, (6.8 + lvl * 1.25) * k);
      waves?.beam(launchPos, dArr, {
        len: launchLen,
        radius: tier.beamR * 0.96 * k,
        palette: 'solar',
        chroma: 0.88,
        styleMode: 1,
        alpha: 1.12,
        life: 0.40,
      });

      // 5. Silky Catmull-Rom fire ribbon trailing the flying 3D halberd-lance
      const rFire = ribbons
        ? ribbons.begin({ palette: 'fire', width: (0.28 + lvl * 0.045) * k, life: 0.38, minStep: 0.14 })
        : 0;
      if (rFire) ribbons.push(rFire, fArr);

      heldLance = null;

      const estLeft = (stopAt - 0.01) / (tier.speed * k);
      onFly?.(fArr, dArr, { kind: 'lance', level: lvl, heavy: tier.heavy, launching: true, left: estLeft });

      flyingLance = {
        level: lvl,
        tier,
        startPos: from.clone(),
        pos: from,
        dir,
        target: launchTarget,
        targetDist,
        far: 0.01,
        stopAt,
        size: k,
        rFire,
        flyTimer: 0,
        done: new Set(),
        piercedPrimary: false,
      };
      orientLance(flyingLance.pos, flyingLance.dir, lvl, k, 1.0, 1.0);
    }
  }

  function triggerSakugaPierce(s, posArr, isPrimary) {
    const [ix, iy, iz] = posArr;
    const gy = heightAt(ix, iz);
    const sc = (0.86 + 0.14 * s.level) * s.size;
    const dirArr = arrOf(s.dir);
    const pierceY = Math.max(iy, gy + 1.24);
    const pPos = [ix, pierceY, iz];
    // Start piercing light-lance ahead of the impact plane so its glowing shaft visibly enters & exits the Mach collar!
    const pBack = [
      pPos[0] - s.dir.x * 2.15 * s.size,
      pPos[1] - s.dir.y * 2.15 * s.size,
      pPos[2] - s.dir.z * 2.15 * s.size,
    ];
    const pAhead = [
      pPos[0] + s.dir.x * 0.70 * s.size,
      pPos[1] + s.dir.y * 0.70 * s.size,
      pPos[2] + s.dir.z * 0.70 * s.size,
    ];

    // === TRUE 3D SOLAR PIERCE-THROUGH (Zero Explosions, Zero Dark Smoke, Zero Rubble!) ===
    // 1. Sleek tapered 3D piercing solar light-lance slicing straight through the target
    const beamLen = (isPrimary ? (8.6 + s.level * 1.35) : 5.2) * s.size;
    waves?.beam(pBack, dirArr, {
      len: beamLen,
      radius: s.tier.beamR * (isPrimary ? 1.30 : 0.88) * s.size,
      palette: 'solar',
      chroma: 0.92,
      styleMode: 1,
      alpha: isPrimary ? 1.22 : 0.92,
      life: isPrimary ? (0.56 + 0.05 * s.level) : 0.36,
    });

    // 2. Twin sculpted 3D curved solar Mach collars around the pierce axis (clean & floor-clear!)
    waves?.ring(pPos, dirArr, {
      r0: 0.44 * sc,
      r1: s.tier.collarR * (isPrimary ? 1.06 : 0.76) * s.size,
      depth0: 0.20 * sc,
      depth1: 0.66 * sc,
      slide: 0.56 * sc,
      mode: 0,
      palette: 'solar',
      chroma: 0.92,
      swirlSpeed: 1.35,
      intensity: isPrimary ? 1.08 : 0.84,
      life: isPrimary ? 0.54 : 0.38,
    });
    if (isPrimary) {
      waves?.ring(pAhead, dirArr, {
        r0: 0.36 * sc,
        r1: s.tier.collarR * 1.18 * s.size,
        depth0: 0.14 * sc,
        depth1: 0.46 * sc,
        slide: 0.34 * sc,
        mode: 2,
        palette: 'solar',
        chroma: 0.96,
        swirlSpeed: -1.15,
        intensity: 0.92,
        delay: 0.03,
        life: 0.44,
      });
    }

    // 3. 3D swirling solar exit plasma-wind funnel
    waves?.curtain(pPos, dirArr, {
      len0: 0.80 * sc,
      len1: (isPrimary ? 4.4 : 2.4) * sc,
      rad0: 0.22 * sc,
      rad1: (isPrimary ? 0.96 : 0.66) * sc,
      twist: -1.45,
      flowSpeed: 12.0,
      palette: 'solar',
      chroma: 0.90,
      alpha: isPrimary ? 0.78 : 0.54,
      life: isPrimary ? 0.46 : 0.34,
    });

    // 4. Compact golden diamond impact glint + restrained forward light motes (NO full-screen horizontal bar!)
    waves?.flare(pPos, {
      size0: 0.22 * sc,
      size1: (isPrimary ? 0.72 : 0.48) * sc,
      stretch: 1.85,
      palette: 'solar',
      chroma: 0.84,
      alpha: isPrimary ? 0.92 : 0.70,
      life: 0.22,
    });
    waves?.sparks(pPos, dirArr, {
      count: isPrimary ? (12 + s.level * 2) : 6,
      spread: 0.58,
      spdMin: 5.5,
      spdMax: 12.0,
      spawnRad: 0.28 * sc,
      palette: 'solar',
      chroma: 0.86,
      stagger: 0.05,
    });

    // 5. Clean painted ground seal directly beneath the pierce point (ZERO rubble / ZERO smoke!)
    if (isPrimary) {
      circleKit.spawn({
        pos: [ix, gy + 0.06, iz],
        normal: [0, 1, 0],
        r0: 0.62 * sc,
        r1: 1.46 * sc,
        style: 'minimal',
        duration: 0.72,
        openDur: 0.08,
        closeDur: 0.36,
        flare: 0.82,
        spin: rand() * TAU,
      });
    }

    onLanceImpact?.(pPos, {
      level: s.level,
      heavy: isPrimary && s.tier.heavy,
      scale: sc,
      pierceHit: !isPrimary,
    });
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
      const ds = Math.min(left, 0.32 * k);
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
          const hitPos = [d.pos.x, Math.min(s.pos.y, d.pos.y + (d.height || 1.85) * 0.72), d.pos.z];
          const first = !s.piercedPrimary;
          s.piercedPrimary = true;
          triggerSakugaPierce(s, hitPos, first);
          if (first) s.stopAt = Math.min(s.stopAt, s.far + 1.95 * k);
        }
      }

      if (!s.piercedPrimary && s.target && s.far >= s.targetDist - 0.30 * k) {
        s.piercedPrimary = true;
        triggerSakugaPierce(s, arrOf(s.pos), true);
      }

      const gy = heightAt(s.pos.x, s.pos.z);
      if (s.pos.y <= gy + 0.14 * k) {
        s.pos.y = gy + 0.14 * k;
        if (!s.piercedPrimary) {
          s.piercedPrimary = true;
          triggerSakugaPierce(s, arrOf(s.pos), true);
        }
        over = true;
        break;
      }

      if (s.far >= s.stopAt) {
        if (!s.piercedPrimary) {
          s.piercedPrimary = true;
          triggerSakugaPierce(s, arrOf(s.pos), true);
        }
        over = true;
        break;
      }
    }

    if (ribbons && s.rFire) ribbons.push(s.rFire, arrOf(s.pos));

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

  // ---- 2. ☀️ Solar Light Pillars from Swipe-Up (`eruptFromHeld`, `erupt`) ----
  function erupt({
    centre = [0, 0, -4.5],
    yaw = 0,
    level = 3,
    size = 1,
    telegraph = 0.22,
  } = {}) {
    const lv = clamp(level | 0, 0, 3);
    const cfg = FIRE_SPEAR_TIERS.erupt[lv];
    const cx = centre[0], cz = centre[2];
    const k = size;
    const count = cfg.vents;

    const specs = [{ x: cx, z: cz, delay: 0, isCenter: true, scale: cfg.centerScale * k }];
    const outerN = count - 1;
    const baseAng = yaw + 0.42;
    for (let i = 0; i < outerN; i++) {
      const a = baseAng + (i / outerN) * TAU;
      const dist = cfg.zoneR * k;
      specs.push({
        x: cx + Math.sin(a) * dist,
        z: cz + Math.cos(a) * dist,
        delay: (i + 1) * cfg.stagger,
        isCenter: false,
        scale: (0.76 + 0.06 * (i % 2)) * k,
      });
    }

    const cgy = heightAt(cx, cz);

    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      if (pillars.length >= MAX_PILLARS) pillars.shift();
      const gy = heightAt(sp.x, sp.z);
      const r = cfg.ventR * sp.scale;
      pillars.push({
        x: sp.x, y: gy, z: sp.z,
        t: -sp.delay,
        telegraph,
        beamDur: sp.isCenter ? 1.15 : 0.92,
        radius: r,
        height: cfg.height * sp.scale,
        level: lv,
        isCenter: sp.isCenter,
        index: i,
        count,
        seed: rand(),
        ignited: false,
        sigilStamped: false,
      });
    }

    onEruptBegin?.([cx, cgy, cz], lv);
    return lv;
  }

  function eruptFromHeld({ centre, yaw } = {}) {
    const h = heldLance;
    const lv = h ? h.level : 3;
    const useYaw = yaw !== undefined ? yaw : (h ? h.yaw : 0);
    const size = h ? h.size : 1;
    dropLance();
    return erupt({ centre, yaw: useYaw, level: lv, size, telegraph: 0.22 });
  }

  function triggerPillarIgnition(p) {
    const dummies = getDummies() || [];
    for (const d of dummies) {
      if (!d || !d.pos || typeof d.hit !== 'function') continue;
      const dist = Math.hypot(d.pos.x - p.x, d.pos.z - p.z);
      if (dist <= p.radius * 1.65 + (d.radius || 0.45)) {
        d.hit([p.x, p.y, p.z], p.isCenter ? 1.65 : 0.95);
      }
    }

    pushRing({ pos: [p.x, p.y + 0.08, p.z], normal: [0, 1, 0], r0: p.radius * 0.65, r1: p.radius * (p.isCenter ? 3.2 : 2.3), thick: 0.052, kind: 0, dur: 0.48 });
    pushRing({ pos: [p.x, p.y + 0.35, p.z], normal: [0, 1, 0], r0: p.radius * 1.12, r1: p.radius * 1.48, thick: 0.048, kind: 0, dur: 0.62, riseY: p.height * 0.42 });
    pushRing({ pos: [p.x, p.y + 0.05, p.z], normal: [0, 1, 0], r0: p.radius * 1.05, r1: p.radius * 1.85, thick: 0.06, kind: 2, dur: 1.05 });

    const sparkN = p.isCenter ? (14 + p.level * 4) : 6;
    for (let i = 0; i < sparkN; i++) {
      const a = rand() * TAU;
      const rr = p.radius * (0.25 + 0.85 * rand());
      pushSpark(
        p.x + Math.cos(a) * rr,
        p.y + 0.15 + rand() * 1.6,
        p.z + Math.sin(a) * rr,
        Math.cos(a) * (0.35 + rand() * 0.85),
        2.8 + rand() * 5.2,
        Math.sin(a) * (0.35 + rand() * 0.85),
        0.55 + rand() * 0.68,
        0.75 + rand() * 0.68,
        { floatUp: true, stretch: 1.0, rgb: [1.68, 1.26, 0.56] },
      );
    }

    onEruptVent?.([p.x, p.y, p.z], {
      level: p.level,
      isCenter: p.isCenter,
      index: p.index,
      count: p.count,
      radius: p.radius,
      height: p.height,
    });
  }

  function stepPillars(dt) {
    let pCount = 0;
    for (let i = pillars.length - 1; i >= 0; i--) {
      const p = pillars[i];
      p.t += dt;
      if (p.t < 0) continue;

      if (!p.sigilStamped) {
        p.sigilStamped = true;
        circleKit.spawn({
          pos: [p.x, p.y + 0.06, p.z],
          normal: [0, 1, 0],
          r0: p.radius * (p.isCenter ? 1.85 : 1.38),
          r1: p.radius * (p.isCenter ? 2.25 : 1.68),
          style: 'solar',
          duration: p.telegraph + p.beamDur * 0.72,
          openDur: 0.14,
          closeDur: 0.34,
          flare: p.isCenter ? 1.25 : 0.85,
          spin: p.seed * TAU,
        });
      }

      const totalDur = p.telegraph + p.beamDur;
      if (p.t >= totalDur) { pillars.splice(i, 1); continue; }

      if (!p.ignited && p.t >= p.telegraph) {
        p.ignited = true;
        triggerPillarIgnition(p);
      }

      const idx = pCount++;
      const j = idx * 4;
      if (!p.ignited) {
        const tu = clamp(p.t / Math.max(0.02, p.telegraph), 0, 1);
        const lockR = p.radius * lerp(0.18, 0.06, tu);
        pilPos[j] = p.x; pilPos[j + 1] = p.y - 0.05; pilPos[j + 2] = p.z; pilPos[j + 3] = lockR;
        pilState[j] = 0.0; pilState[j + 1] = p.height * lerp(0.55, 0.92, tu); pilState[j + 2] = p.seed; pilState[j + 3] = 0.55 * smoothstep(0.0, 0.25, tu);
      } else {
        const bu = clamp((p.t - p.telegraph) / p.beamDur, 0, 1);
        const snapIn = smoothstep(0.0, 0.07, bu);
        const pinchOut = 1.0 - smoothstep(0.42, 1.0, bu);
        const liveR = p.radius * snapIn * (0.04 + 0.96 * Math.pow(pinchOut, 0.85));
        const liveH = p.height * smoothstep(0.0, 0.09, bu);
        const liveA = snapIn * (1.0 - smoothstep(0.68, 1.0, bu));
        pilPos[j] = p.x; pilPos[j + 1] = p.y - 0.08; pilPos[j + 2] = p.z; pilPos[j + 3] = liveR;
        pilState[j] = bu; pilState[j + 1] = liveH; pilState[j + 2] = p.seed; pilState[j + 3] = liveA;
      }
    }

    pillarGeo.instanceCount = pCount;
    pillarMesh.visible = pCount > 0;
    if (pCount > 0) pilPosAttr.needsUpdate = pilStateAttr.needsUpdate = true;
  }

  function stepPillarFX(dt) {
    // 1. Crisp Solar Halo Rings (for Solar Light Pillars)
    let rCount = 0;
    for (let i = rings.length - 1; i >= 0; i--) {
      const rg = rings[i];
      rg.t += dt;
      if (rg.t >= rg.dur) { rings.splice(i, 1); continue; }
      const u = rg.t / rg.dur;
      const ease = 1.0 - Math.pow(1.0 - u, 2.6);
      const rad = lerp(rg.r0, rg.r1, ease);
      const alpha = smoothstep(0.0, 0.10, u) * (1.0 - smoothstep(0.32, 1.0, u));
      const j = (rCount++) * 4;
      rgCenter[j] = rg.x; rgCenter[j + 1] = rg.y + rg.riseY * ease; rgCenter[j + 2] = rg.z; rgCenter[j + 3] = rad;
      rgNormal[j] = rg.nx; rgNormal[j + 1] = rg.ny; rgNormal[j + 2] = rg.nz; rgNormal[j + 3] = rg.kind;
      rgState[j] = u; rgState[j + 1] = rg.thick * (1.0 - u * 0.45); rgState[j + 2] = rg.spin; rgState[j + 3] = alpha;
    }
    ringGeo.instanceCount = rCount;
    ringMesh.visible = rCount > 0;
    if (rCount > 0) rgCenterAttr.needsUpdate = rgNormalAttr.needsUpdate = rgStateAttr.needsUpdate = true;

    // 2. Gentle Rising Golden Solar Motes (for ☀️ เสาแสง only)
    let sCount = 0;
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.age += dt;
      if (sp.age >= sp.life) { sparks.splice(i, 1); continue; }
      const drag = Math.exp(-2.6 * dt);
      sp.vx *= drag; sp.vz *= drag;
      sp.vy = sp.vy * Math.exp(-1.8 * dt) + (sp.floatUp ? 1.15 * dt : 0.0);
      sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.z += sp.vz * dt;
      const u = sp.age / sp.life;
      const j = (sCount++) * 4;
      spPos[j] = sp.x; spPos[j + 1] = sp.y; spPos[j + 2] = sp.z; spPos[j + 3] = sp.scale * (1.0 - u * 0.50);
      spVel[j] = sp.vx; spVel[j + 1] = sp.vy; spVel[j + 2] = sp.vz; spVel[j + 3] = smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.42, 1.0, u));
      spCol[j] = sp.r; spCol[j + 1] = sp.g; spCol[j + 2] = sp.b; spCol[j + 3] = sp.stretch;
    }
    sparkGeo.instanceCount = sCount;
    sparkMesh.visible = sCount > 0;
    if (sCount > 0) spPosAttr.needsUpdate = spVelAttr.needsUpdate = spColAttr.needsUpdate = true;
  }

  function update(dt, camera) {
    if (camera) warmCam.position.copy(camera.position);
    uTime.value += dt;

    stepHeldLance(dt);
    stepFlyingLance(dt);
    stepPillars(dt);
    stepPillarFX(dt);
    if (ownCircles) circleKit.update(dt, camera);

    object.visible = isActive();
  }

  function isActive() {
    return !!(
      heldLance ||
      flyingLance ||
      pillars.length ||
      rings.length ||
      sparks.length ||
      (ownCircles && circleKit.isActive())
    );
  }

  function clear() {
    endFlyRibbons();
    heldLance = null;
    flyingLance = null;
    pillars.length = 0;
    rings.length = 0;
    sparks.length = 0;
    lanceGroup.visible = false;
    mantleMesh.visible = false;
    pillarMesh.visible = false;
    ringMesh.visible = false;
    sparkMesh.visible = false;
    pillarGeo.instanceCount = 0;
    ringGeo.instanceCount = 0;
    sparkGeo.instanceCount = 0;
    if (ownCircles) circleKit.clear();
    object.visible = false;
  }

  function warm(renderer) {
    if (!renderer) return;
    const saved = [];
    const prep = (m, attrA = null, attrB = null) => {
      saved.push({ m, visible: m.visible, ic: m.geometry?.instanceCount });
      m.visible = true;
      if (m.geometry && m.geometry.isInstancedBufferGeometry) {
        if (attrA) { attrA[0] = 0; attrA[1] = -20; attrA[2] = 0; attrA[3] = 0.01; }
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
    prep(pillarMesh, pilPos, pilState);
    prep(ringMesh, rgCenter, rgState);
    prep(sparkMesh, spPos, spVel);
    rgNormal[1] = 1;
    spCol[0] = 1; spCol[1] = 1; spCol[2] = 1; spCol[3] = 1;
    pilPosAttr.needsUpdate = pilStateAttr.needsUpdate = true;
    rgCenterAttr.needsUpdate = rgNormalAttr.needsUpdate = rgStateAttr.needsUpdate = true;
    spPosAttr.needsUpdate = spVelAttr.needsUpdate = spColAttr.needsUpdate = true;

    renderer.compile(object, warmCam);
    if (ownCircles) circleKit.warm(renderer);

    for (const entry of saved) {
      entry.m.visible = entry.visible;
      if (entry.m.geometry && entry.m.geometry.isInstancedBufferGeometry) {
        entry.m.geometry.instanceCount = entry.ic || 0;
      }
    }
    lanceGroup.visible = lgVis;
    object.visible = wasVis;
  }

  return {
    object,
    ready,
    isReady: () => true,
    isActive,
    get holdingLance() { return !!(heldLance && heldLance.holding); },
    get lanceLevel() { return heldLance ? heldLance.level : -1; },
    get eruptBusy() { return false; },
    lance,
    aimLance,
    releaseLance,
    dropLance,
    erupt,
    eruptFromHeld,
    update,
    setFog({ colour, density } = {}) {
      if (colour !== undefined) uFog.value.copy(colour.isColor ? colour : new THREE.Color(colour));
      if (density !== undefined) uFogD.value = density;
      if (ownCircles) circleKit.setFog({ colour, density });
    },
    setDepth(tex, near = 0.15, far = 260, w = 800, h = 600) {
      uDepth.value = tex || null;
      uHasDepth.value = tex ? 1.0 : 0.0;
      uNear.value = near;
      uFar.value = far;
      uRes.value.set(w, h);
    },
    clear,
    warm,
  };
}
