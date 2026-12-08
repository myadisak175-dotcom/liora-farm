/* ==========================================================================
   vfx-stylized-explosion.js  —  Reusable Multi-Element Stylized Explosion VFX
   (Inspired by Twist VFX's Stylized Explosion VFX, built in Liora Farm's
    Unreal volume & motion × Anime painted texture standard.)

   One job: render pooled, instanced, 6-element stylized anime explosions
   (0 idle draws; 6 active instanced draw calls up to MAX_BURSTS = 4):
     1) Dark Base Smoke + Soft Realistic Volumetric Smoke Accent (renderOrder 10)
     2) High-Contrast Core Fireball + 3D VelocityParallel Fire Streaks +
        Outward Radial Vertical Streak Plumes (renderOrder 12)
     3) 3D Curved Wind Gusts & Outer Smoke-Wind Arcs (renderOrder 13)
     4) Translucent 3D Shockwave Bubble with Iridescent Fresnel Rim (renderOrder 14)
     5) "1-2" Impact Flash (Solid + Shrinking Star) + Overarching Glow +
        Subtle Wide Rainbow Flare (renderOrder 15)
     6) 3-Tier Embers & Flickering Non-Circular Debris Specs (renderOrder 16)

   Mobile GPU safe:
     - All 6 palettes encoded as GLSL constants (zero vec3 uniform arrays).
     - Strict ascending smoothstep(lo, hi, x) with lo < hi, clamped pow() bases.
     - Unwarped radial quad safety masks prevent any border clipping at DPR 2.

   Public API:
     const exp = createVfxStylizedExplosion({ heightAt, fog, seed });
     scene.add(exp.object);
     exp.burst([x, y, z], { element: 'solar', scale: 1.0 });
     exp.update(dt, camera);
     exp.setFog({ colour, density });
     exp.clear();
     exp.isActive();
     exp.warm(renderer, targetScene, targetCam);
   ========================================================================== */
import * as THREE from 'three';
import {
  VFX_NOISE_GLSL,
  VFX_DISSOLVE_GLSL,
  VFX_EDGE_GLSL,
  VFX_BASIS_GLSL,
  VFX_PREMUL_BLEND,
} from './vfx-shader-chunks.js';

export const STYLIZED_EXPLOSION_ELEMENTS = Object.freeze([
  'solar', 'frost', 'water', 'lightning', 'arcane', 'wind',
]);

const PAL_ID = Object.freeze({
  solar: 0,
  frost: 1,
  water: 2,
  lightning: 3,
  arcane: 4,
  wind: 5,
});

const MAX_BURSTS = 4;
const SMOKE_PER_BURST = 24; // 14 dark base puffs + 10 soft realistic smoke billows
const FIRE_PER_BURST = 36;  // 12 core fireball + 16 3D VelocityParallel streaks + 8 radial plumes
const WIND_PER_BURST = 9;   // 7 small 3D wind arcs + 2 outer smoke-wind arcs
const FLASH_PER_BURST = 4;  // 1 solid core flash + 1 shrinking star + 1 soft glow + 1 rainbow flare
const SPARK_PER_BURST = 54; // 16 fast radial + 20 rising off-center embers + 18 flickering diamond specs

const MAX_SMOKE = MAX_BURSTS * SMOKE_PER_BURST;
const MAX_FIRE = MAX_BURSTS * FIRE_PER_BURST;
const MAX_WIND = MAX_BURSTS * WIND_PER_BURST;
const MAX_FLASH = MAX_BURSTS * FLASH_PER_BURST;
const MAX_SPARK = MAX_BURSTS * SPARK_PER_BURST;

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);
const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(t, 0, 1)));

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toVec3(p, fb = [0, 0, 0]) {
  if (!p) return [...fb];
  if (Array.isArray(p)) return [p[0] || 0, p[1] || 0, p[2] || 0];
  if (typeof p.x === 'number') return [p.x, p.y, p.z];
  return [...fb];
}

function randSphereDir(rng) {
  const u = rng() * 2 - 1;
  const a = rng() * TAU;
  const r = Math.sqrt(Math.max(0, 1 - u * u));
  return [r * Math.cos(a), u, r * Math.sin(a)];
}

// Shared GLSL 6-element constant palette table (zero uniform arrays for mobile safety)
const EXP_PAL_GLSL = /* glsl */`
void expPalette(
  float id,
  out vec3 cCore,
  out vec3 cPri,
  out vec3 cSec,
  out vec3 cDeep,
  out vec3 cSmoke,
  out vec3 cRim
) {
  if (id < 0.5) {
    // 0: solar (fire reference)
    cCore  = vec3(1.58, 1.40, 1.02);
    cPri   = vec3(1.38, 0.56, 0.09);
    cSec   = vec3(1.06, 0.16, 0.05);
    cDeep  = vec3(0.22, 0.035, 0.025);
    cSmoke = vec3(0.105, 0.088, 0.085);
    cRim   = vec3(1.05, 0.42, 0.18);
  } else if (id < 1.5) {
    // 1: frost
    cCore  = vec3(1.40, 1.50, 1.62);
    cPri   = vec3(0.24, 0.84, 1.38);
    cSec   = vec3(0.20, 0.36, 1.18);
    cDeep  = vec3(0.045, 0.10, 0.28);
    cSmoke = vec3(0.070, 0.120, 0.220);
    cRim   = vec3(0.55, 0.92, 1.25);
  } else if (id < 2.5) {
    // 2: water (Luminous Ocean-Periwinkle Fluid & Hydro-Mist matching f000.png)
    cCore  = vec3(1.24, 1.32, 1.50);
    cPri   = vec3(0.24, 0.58, 1.06);
    cSec   = vec3(0.068, 0.34, 0.64);
    cDeep  = vec3(0.024, 0.115, 0.30);
    cSmoke = vec3(0.70, 0.86, 1.00);
    cRim   = vec3(0.60, 0.56, 1.26);
  } else if (id < 3.5) {
    // 3: lightning
    cCore  = vec3(1.48, 1.54, 1.68);
    cPri   = vec3(0.42, 0.82, 1.50);
    cSec   = vec3(0.22, 0.40, 1.32);
    cDeep  = vec3(0.06, 0.08, 0.24);
    cSmoke = vec3(0.058, 0.068, 0.125);
    cRim   = vec3(0.68, 0.88, 1.32);
  } else if (id < 4.5) {
    // 4: arcane
    cCore  = vec3(1.48, 1.32, 1.62);
    cPri   = vec3(0.84, 0.32, 1.42);
    cSec   = vec3(1.08, 0.18, 0.78);
    cDeep  = vec3(0.16, 0.03, 0.26);
    cSmoke = vec3(0.082, 0.038, 0.132);
    cRim   = vec3(1.05, 0.50, 1.28);
  } else {
    // 5: wind
    cCore  = vec3(1.36, 1.52, 1.38);
    cPri   = vec3(0.18, 0.96, 0.68);
    cSec   = vec3(0.08, 0.56, 0.48);
    cDeep  = vec3(0.025, 0.17, 0.16);
    cSmoke = vec3(0.085, 0.145, 0.135);
    cRim   = vec3(0.44, 1.05, 0.78);
  }
}
`;

// ============================================================================
// 1. Dark Base Smoke + Soft Realistic Volumetric Smoke Accent (renderOrder 10)
//    (or Airy Ocean-Periwinkle Hydro-Mist & Fine Spray Clouds for element=='water')
// ============================================================================
const SMOKE_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: size
attribute vec4 iState; // x: ageU (0..1), y: kind (0=dark stylized/spray, 1=soft realistic/veil), z: palId, w: rot
attribute vec4 iMeta;  // x: seed, y: alphaScale, z: heatInit, w: groundY

varying vec2 vUv;
varying float vAge, vKind, vPal, vSeed, vAlpha, vHeat, vDist, vRot, vWorldY, vGroundY;

void main() {
  if (iPos.w <= 0.005 || iState.x >= 0.999) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vUv = uv;
  vAge = clamp(iState.x, 0.0, 1.0);
  vKind = iState.y;
  vPal = iState.z;
  vRot = iState.w;
  vSeed = iMeta.x;
  vAlpha = iMeta.y;
  vHeat = iMeta.z;
  vGroundY = iMeta.w;

  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float cs = cos(vRot), sn = sin(vRot);
  vec3 ax = camR * cs + camU * sn;
  vec3 ay = -camR * sn + camU * cs;

  vec3 wp = iPos.xyz + (ax * position.x + ay * position.y) * iPos.w;
  vWorldY = wp.y;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SMOKE_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uT;
varying vec2 vUv;
varying float vAge, vKind, vPal, vSeed, vAlpha, vHeat, vDist, vRot, vWorldY, vGroundY;

${EXP_PAL_GLSL}
${VFX_NOISE_GLSL}
${VFX_DISSOLVE_GLSL}
${VFX_EDGE_GLSL}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float edgeSafety = 1.0 - smoothstep(0.68, 0.95, r);
  if (edgeSafety <= 0.004) discard;

  vec3 cCore, cPri, cSec, cDeep, cSmoke, cRim;
  expPalette(vPal, cCore, cPri, cSec, cDeep, cSmoke, cRim);

  if (vPal >= 1.5 && vPal < 2.5) {
    // Water-Spray Mode: Clean Airy Sunlit Azure-Periwinkle Hydro-Mist (ZERO murky grey fog or charcoal)
    float gf = vfxGroundFeather(vWorldY, vGroundY, 0.28);
    float mistSafety = edgeSafety * gf;
    if (mistSafety <= 0.004) discard;

    vec2 sp = p * 1.48 + vec2(vSeed * 19.3, vSeed * 11.7);
    vec2 flow = vec2(0.0, -vAge * 0.48);
    vec2 warp = vec2(vfxFbm3(sp + flow) - 0.5, vfxFbm3(sp * 1.15 - flow + vec2(4.2, 1.9)) - 0.5);
    float n1 = vfxFbm3(sp * 1.80 + warp * 1.45);
    float n2 = vfxFbm3(sp * 3.40 - warp * 1.20 + vec2(7.1, 3.3));
    float vor = vfxVoronoi(sp * 1.75 + warp * 1.20);

    float fadeIn = smoothstep(0.0, 0.06, vAge);
    float holeCut = smoothstep(0.14 + vAge * 0.34, 0.32 + vAge * 0.34, vor * 0.70 + n2 * 0.30);
    vec3 col;
    float alpha;

    if (vKind < 0.5) {
      // Kind 0: Inner Bright Foaming Hydro-Mist Spray
      float spray = clamp(1.0 - r * 1.04 + (n1 - 0.44) * 0.58 + (vor - 0.45) * 0.22, 0.0, 1.0);
      float mask = smoothstep(0.16, 0.54, spray) * mistSafety;
      float dissolve = smoothstep(0.14, 0.84, vAge);
      float erode = vfxDirErode(mask, spray, clamp(n1 * 0.55 + (1.0 - vor) * 0.45, 0.0, 1.0), dissolve, 0.24, 0.54);
      alpha = clamp(mask * erode * holeCut * fadeIn * (1.0 - smoothstep(0.46, 0.96, vAge)) * vAlpha * 0.34, 0.0, 0.34);
      if (alpha <= 0.005) discard;

      float topShade = clamp(p.y * 0.36 + 0.56 + (n1 - n2) * 0.46, 0.0, 1.0);
      vec3 mistUnder = mix(vec3(0.42, 0.76, 1.18), cRim * 0.92, 0.44);
      vec3 mistCrest = vec3(1.16, 1.24, 1.40);
      col = mix(mistUnder, cSmoke * 1.08, smoothstep(0.16, 0.52, topShade));
      col = mix(col, mistCrest, smoothstep(0.48, 0.86, topShade));
      col += cCore * smoothstep(0.66, 0.94, n2) * (1.0 - smoothstep(0.42, 0.92, vAge)) * 0.18;
      float innerGlow = (1.0 - smoothstep(0.04, 0.38, vAge)) * vHeat * smoothstep(0.75, 0.10, r) * (0.35 + 0.65 * n1);
      col = mix(col, mix(mix(cPri, cRim, 0.45), cCore, 0.48), clamp(innerGlow * 0.55, 0.0, 0.62));
    } else {
      // Kind 1: Light Airy Waterfall Spray Veil
      float veil = clamp(1.0 - r * 1.08 + (n1 * 0.60 + n2 * 0.40 - 0.48) * 0.62, 0.0, 1.0);
      float softMask = smoothstep(0.10, 0.66, veil) * mistSafety;
      float dissolve = smoothstep(0.14, 0.84, vAge);
      float erode = vfxDirErode(softMask, veil, n1 * 0.64 + n2 * 0.36, dissolve, 0.18, 0.28);
      alpha = clamp(softMask * erode * holeCut * fadeIn * (1.0 - smoothstep(0.42, 0.94, vAge)) * vAlpha * 0.24, 0.0, 0.24);
      if (alpha <= 0.005) discard;

      float lightDir = clamp(p.y * 0.42 + p.x * 0.16 + 0.58 + (n1 - 0.5) * 0.42, 0.0, 1.0);
      col = mix(vec3(0.48, 0.78, 1.18), vec3(1.16, 1.24, 1.40), smoothstep(0.18, 0.82, lightDir));
      float rimGlow = (1.0 - smoothstep(0.04, 0.36, vAge)) * vHeat * smoothstep(0.84, 0.18, r) * 0.38;
      col = mix(col, cRim, clamp(rimGlow, 0.0, 0.42));
    }

    vec3 preCol = min(col * alpha, vec3(1.20));
    preCol = vfxFogPremul(preCol, alpha, uFog, uFogD, vDist);
    gl_FragColor = vec4(preCol, alpha);
    return;
  }

  vec2 sp = p * 1.42 + vec2(vSeed * 19.3, vSeed * 11.7);
  vec2 flow = vec2(0.0, -vAge * 0.55);
  vec2 warp = vec2(vfxFbm3(sp + flow) - 0.5, vfxFbm3(sp * 1.15 - flow + vec2(4.2, 1.9)) - 0.5);
  float n1 = vfxFbm3(sp * 1.35 + warp * 1.55);
  float n2 = vfxFbm3(sp * 2.55 - warp * 1.10 + vec2(7.1, 3.3));
  float vor = vfxVoronoi(sp * 1.45 + warp * 1.15);

  float fadeIn = smoothstep(0.0, 0.08, vAge);
  float dissolve = smoothstep(0.32, 0.98, vAge);

  vec3 col;
  float alpha;

  if (vKind < 0.5) {
    // Kind 0: Dark stylized anime billowing smoke underneath
    float billow = clamp(1.0 - r * 0.96 + (n1 - 0.45) * 0.52, 0.0, 1.0);
    float mask = smoothstep(0.08, 0.48, billow) * edgeSafety;
    float erode = vfxDirErode(mask, billow, clamp(n1 * 0.55 + (1.0 - vor) * 0.45, 0.0, 1.0), dissolve, 0.28, 0.66);
    alpha = mask * erode * fadeIn * vAlpha * (1.0 - smoothstep(0.76, 1.0, vAge));
    if (alpha <= 0.006) discard;

    // Top-lit billow shading + warm internal underbelly glow cooling into dark charcoal
    float topShade = clamp(p.y * 0.36 + 0.52 + (n1 - n2) * 0.48, 0.0, 1.0);
    float celBand = mix(smoothstep(0.26, 0.54, topShade), smoothstep(0.56, 0.86, topShade), 0.45);
    vec3 litSmoke = cSmoke * 1.75 + vec3(0.04, 0.04, 0.045);
    col = mix(cSmoke * 0.72, litSmoke, celBand);

    // Internal blast heat illuminating smoke from inside early in life
    float innerGlow = (1.0 - smoothstep(0.05, 0.45, vAge)) * vHeat * smoothstep(0.72, 0.10, r) * (0.35 + 0.65 * n1);
    col = mix(col, mix(cSec, cPri, 0.42), clamp(innerGlow * 0.65, 0.0, 0.75));
  } else {
    // Kind 1: Soft 2-stage domain-warped realistic volumetric cloud-smoke accent
    float cloud = clamp(1.0 - r * 1.02 + (n1 * 0.62 + n2 * 0.38 - 0.48) * 0.62, 0.0, 1.0);
    float softMask = smoothstep(0.04, 0.68, cloud) * edgeSafety;
    float erode = vfxDirErode(softMask, cloud, n1 * 0.65 + n2 * 0.35, dissolve, 0.18, 0.26);
    alpha = softMask * erode * fadeIn * vAlpha * 0.82 * (1.0 - smoothstep(0.72, 1.0, vAge));
    if (alpha <= 0.006) discard;

    float lightDir = clamp(p.y * 0.42 + p.x * 0.18 + 0.52 + (n1 - 0.5) * 0.45, 0.0, 1.0);
    vec3 shadowCol = mix(cSmoke * 0.85, cDeep * 0.85, 0.25);
    vec3 midCol = cSmoke * 1.95 + vec3(0.06, 0.06, 0.065);
    col = mix(shadowCol, midCol, smoothstep(0.18, 0.82, lightDir));

    float rimHeat = (1.0 - smoothstep(0.04, 0.42, vAge)) * vHeat * smoothstep(0.85, 0.18, r) * 0.55;
    col = mix(col, cSec, clamp(rimHeat, 0.0, 0.60));
  }

  vec3 preCol = col * alpha;
  preCol = vfxFogPremul(preCol, alpha, uFog, uFogD, vDist);
  gl_FragColor = vec4(preCol, alpha);
}`;

// ============================================================================
// 2. High-Contrast Core Fireball + 3D VelocityParallel Fire Streaks +
//    Outward Radial Vertical Streak Plumes (renderOrder 12)
// ============================================================================
const FIRE_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: size
attribute vec4 iVel;   // xyz: velocity / radial dir, w: rot (for kind 0)
attribute vec4 iState; // x: ageU (0..1), y: kind (0=core fireball, 1=VelocityParallel streak, 2=radial plume), z: palId, w: stretch
attribute vec4 iMeta;  // x: seed, y: alphaScale, z: glowGain, w: unused

varying vec2 vUv;
varying float vAge, vKind, vPal, vSeed, vAlpha, vGlow, vDist, vScreenLen, vWorldY, vGroundY;

void main() {
  if (iPos.w <= 0.005 || iState.x >= 0.999) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vUv = uv;
  vAge = clamp(iState.x, 0.0, 1.0);
  vKind = iState.y;
  vPal = iState.z;
  vSeed = iMeta.x;
  vAlpha = iMeta.y;
  vGlow = iMeta.z;
  vGroundY = iMeta.w;

  vec3 wp = iPos.xyz;
  float sz = iPos.w;
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 camTo = cameraPosition - wp;
  float camLen = length(camTo);
  vec3 camF = camLen > 1e-4 ? (camTo / camLen) : vec3(0.0, 0.0, 1.0);

  vec3 ax = camR;
  vec3 ay = camU;
  float sx = sz;
  float sy = sz;
  vScreenLen = 1.0;

  if (vKind < 0.5) {
    // Kind 0: Core Fireball (FacingCamera with organic rotation)
    float cs = cos(iVel.w), sn = sin(iVel.w);
    ax = camR * cs + camU * sn;
    ay = -camR * sn + camU * cs;
  } else {
    // Kind 1 (VelocityParallel 3D streaks) & Kind 2 (radial plumes):
    // Project 3D velocity onto screen plane cleanly (zero-safe when pointing straight at cam)
    vec3 dir = iVel.xyz;
    float dl = length(dir);
    vec3 dN = dl > 1e-4 ? (dir / dl) : vec3(0.0, 1.0, 0.0);
    vec3 proj = dN - camF * dot(dN, camF);
    float pl = length(proj);
    if (pl > 0.06) {
      ay = proj / pl;
      ax = normalize(cross(ay, camF));
      float foreshorten = clamp(pl, 0.25, 1.0);
      float st = max(1.0, iState.w);
      sx = sz * (vKind > 1.5 ? 0.86 : 0.84);
      sy = sz * mix(1.0, st, foreshorten);
      vScreenLen = foreshorten;
    } else {
      float cs = cos(iVel.w), sn = sin(iVel.w);
      ax = camR * cs + camU * sn;
      ay = -camR * sn + camU * cs;
      vScreenLen = 0.25;
    }
  }

  vec3 corner = wp + ax * (position.x * sx) + ay * (position.y * sy);
  vWorldY = corner.y;
  vec4 mv = viewMatrix * vec4(corner, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const FIRE_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uT;
varying vec2 vUv;
varying float vAge, vKind, vPal, vSeed, vAlpha, vGlow, vDist, vScreenLen, vWorldY, vGroundY;

${EXP_PAL_GLSL}
${VFX_NOISE_GLSL}
${VFX_DISSOLVE_GLSL}
${VFX_EDGE_GLSL}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float gf = vfxGroundFeather(vWorldY, vGroundY, 0.24);
  float edgeSafety = (1.0 - smoothstep(0.68, 0.95, r)) * gf;
  if (edgeSafety <= 0.004) discard;

  vec3 cCore, cPri, cSec, cDeep, cSmoke, cRim;
  expPalette(vPal, cCore, cPri, cSec, cDeep, cSmoke, cRim);

  float fadeIn = smoothstep(0.0, 0.06, vAge);

  if (vKind < 0.5) {
    // Kind 0: High-Contrast Anime Core Fireball (turbulent billows, dark troughs next to blazing ridges)
    float ang = (abs(p.x) + abs(p.y)) > 1e-4 ? atan(p.y, p.x) : 0.0;
    vec2 radUv = vec2(ang * 1.91 + vSeed * 13.7, r * 2.1 - vAge * 1.95 + vSeed * 7.3);
    vec2 cartUv = p * 2.25 + vec2(vSeed * 17.1, vSeed * 9.7 - vAge * 1.45);

    vec2 warp = vec2(vfxFbm3(cartUv) - 0.5, vfxFbm3(radUv + vec2(3.1, 5.7)) - 0.5);
    float flameA = vfxFbm3(cartUv * 1.35 + warp * 1.95);
    float flameB = vfxFbm3(radUv * 1.45 - warp * 1.30);
    float cell = vfxVoronoi(cartUv * 1.55 + warp * 1.40);

    // Organic lobed outer flame boundary (never circular or flat on bottom!)
    float lobes = 0.55 + 0.45 * (flameA * 0.62 + flameB * 0.38);
    float shape = clamp((1.0 - r * 0.98) + (lobes - 0.48) * 0.58, 0.0, 1.0);
    float mask = smoothstep(0.10, 0.44, shape) * edgeSafety;

    // Directional erosion: breaks outward edges into burning anime tongues
    float dissolve = smoothstep(0.24, 0.98, vAge);
    float nErode = clamp(flameA * 0.45 + (1.0 - cell) * 0.55, 0.0, 1.0);
    float eroded = vfxDirErode(mask, shape, nErode, dissolve, 0.46, 0.78);
    float seam = vfxDirErodeSeam(mask, shape, nErode, dissolve, 0.46, 0.78);

    if (vPal >= 1.5 && vPal < 2.5) {
      // Water Kind 0: Translucent Ocean-Periwinkle Fluid Splash Burst Core (zero dark ink)
      float holeThr = 0.18 + smoothstep(0.25, 0.92, vAge) * 0.34;
      float holeCut = smoothstep(holeThr, holeThr + 0.14, cell);
      float a = clamp(mask * eroded * holeCut * fadeIn * vAlpha, 0.0, 0.92);
      if (a <= 0.008) discard;

      float ridge = clamp(flameA * 0.50 + (1.0 - cell) * 0.36 + (1.0 - r) * 0.40 - vAge * 0.22, 0.0, 1.0);
      vec3 col = mix(cDeep * 1.15, mix(cSec, cPri, smoothstep(0.24, 0.62, ridge)), smoothstep(0.14, 0.44, ridge));
      float sheenRim = clamp(max((1.0 - smoothstep(0.32, 0.68, mask)) * 0.55, seam * 0.65), 0.0, 0.72);
      col = mix(col, cRim, sheenRim);
      float foamZone = clamp(max(smoothstep(0.66, 0.90, ridge + (1.0 - vAge) * 0.12), seam * 0.78), 0.0, 1.0);
      col = mix(col, cCore * (0.96 + 0.18 * vGlow), foamZone);
      float wetSpec = pow(max(1e-4, clamp(flameB * 0.72 + (1.0 - r) * 0.34, 0.0, 1.0)), 5.0);
      col += cCore * 0.40 * wetSpec;

      vec3 preCol = min(col * a, vec3(1.50));
      preCol = vfxFogPremul(preCol, a, uFog, uFogD, vDist);
      gl_FragColor = vec4(preCol, a);
      return;
    }

    float a = clamp(mask * eroded * fadeIn * vAlpha, 0.0, 0.96);
    if (a <= 0.008) discard;

    // Strong internal anime flame contrast: dark smoky troughs (cDeep) -> crimson (cSec) -> orange (cPri) -> thin gold-white (cCore)
    float ridge = clamp(flameA * 0.52 + (1.0 - cell) * 0.34 + (1.0 - r) * 0.46 - vAge * 0.28, 0.0, 1.0);
    // Crease carving: dark troughs right between bright flame tongues!
    float darkPocket = 1.0 - smoothstep(0.18, 0.52, ridge);
    vec3 fireCol = mix(cDeep, cSec, smoothstep(0.20, 0.48, ridge));
    fireCol = mix(fireCol, cPri, smoothstep(0.46, 0.74, ridge));
    // Keep thin HDR white-gold core ONLY on hottest early ridges + gentle cooling erosion seam
    float coolSeam = seam * (1.0 - smoothstep(0.45, 0.92, vAge)) * 0.26;
    float hotPeak = smoothstep(0.76, 0.95, ridge + (1.0 - vAge) * 0.16 + coolSeam) * (1.0 - smoothstep(0.62, 0.96, vAge) * 0.55);
    fireCol = mix(fireCol, cCore * (0.98 + 0.28 * vGlow), hotPeak);
    fireCol = mix(fireCol, cDeep * 0.75, darkPocket * 0.58);

    vec3 preCol = min(fireCol * a, vec3(1.66));
    preCol = vfxFogPremul(preCol, a, uFog, uFogD, vDist);
    gl_FragColor = vec4(preCol, a);
    return;
  }

  if (vKind < 1.5) {
    // Kind 1: Organic FBM+Voronoi-torn anime burst flame shreds (ragged notched flanks, charred rim creases)
    float along = vUv.y; // 0 = trailing root, 1 = frayed leading flame
    vec2 stUv = vec2(p.x * 2.1 + vSeed * 11.3, along * 3.1 - vAge * 3.4 + vSeed * 5.9);
    vec2 warp = vec2(vfxFbm3(stUv) - 0.5, vfxFbm3(stUv * 1.28 + vec2(3.9, 6.1)) - 0.5);
    float n = vfxFbm3(stUv * 1.35 + warp * 1.45);
    float cell = vfxVoronoi(stUv * 1.55 + warp * 1.15);

    // Irregular curved organic width envelope (rounded/frayed leading tongue, ragged notches on flanks)
    float archW = sin(pow(max(1e-4, clamp(along, 0.0, 1.0)), 0.82) * 3.14159265);
    float flankW = mix(0.18, 0.76, archW) * (0.68 + 0.56 * n);
    float dx = abs(p.x + warp.x * 0.22) / max(0.08, flankW);

    float dissolve = smoothstep(0.16, 0.94, vAge);
    float nErode = clamp(n * 0.52 + (1.0 - cell) * 0.48, 0.0, 1.0);

    if (vPal >= 1.5 && vPal < 2.5) {
      // Water Kind 1: 3D VelocityParallel Translucent Fluid Water-Jet Shreds (zero dark ink)
      float jetShape = (1.0 - smoothstep(0.18, 0.84, dx + (1.0 - n) * 0.28))
                     * smoothstep(0.04, 0.22, along + warp.y * 0.12)
                     * (1.0 - smoothstep(0.72, 0.98, along - (n - 0.5) * 0.14))
                     * edgeSafety;
      float holeT = 0.16 + vAge * 0.28;
      float holeCut = smoothstep(holeT, holeT + 0.15, cell);
      float erodeJ = vfxDirErode(jetShape, along, nErode, dissolve, 0.50, 0.76);
      float seamJ = vfxDirErodeSeam(jetShape, along, nErode, dissolve, 0.50, 0.76);
      float a = clamp(jetShape * erodeJ * holeCut * fadeIn * vAlpha, 0.0, 0.92);
      if (a <= 0.008) discard;

      float ridge = clamp((1.0 - dx * 0.78) * 0.56 + n * 0.28 + (1.0 - cell) * 0.20 + along * 0.24 - vAge * 0.20, 0.0, 1.0);
      vec3 col = mix(cSec, cPri, smoothstep(0.20, 0.62, ridge));
      float rimSheen = clamp(max(smoothstep(0.32, 0.76, dx) * 0.48, seamJ * 0.55), 0.0, 0.68);
      col = mix(col, cRim, rimSheen);
      float foamSpine = smoothstep(0.58, 0.88, ridge + seamJ * 0.35);
      col = mix(col, cCore * (0.98 + 0.20 * vGlow), foamSpine);

      vec3 preCol = min(col * a, vec3(1.50));
      preCol = vfxFogPremul(preCol, a, uFog, uFogD, vDist);
      gl_FragColor = vec4(preCol, a);
      return;
    }

    float tongueShape = (1.0 - smoothstep(0.24, 0.96, dx + (1.0 - n) * 0.34))
                      * smoothstep(0.06, 0.28, along + warp.y * 0.14)
                      * (1.0 - smoothstep(0.70, 0.96, along - (n - 0.5) * 0.16))
                      * edgeSafety;
    float erode = vfxDirErode(tongueShape, along, nErode, dissolve, 0.52, 0.80);
    float seam = vfxDirErodeSeam(tongueShape, along, nErode, dissolve, 0.52, 0.80);
    float a = clamp(tongueShape * erode * fadeIn * vAlpha, 0.0, 0.94);
    if (a <= 0.008) discard;

    // Charred cDeep rim creases right next to blazing cSec -> cPri -> cCore flame tongues
    float heat = clamp((1.0 - dx * 0.72) * 0.58 + n * 0.28 + (1.0 - cell) * 0.22 + seam * 0.32 - vAge * 0.24, 0.0, 1.0);
    float rimCrease = 1.0 - smoothstep(0.16, 0.46, heat);
    vec3 col = mix(cDeep, cSec, smoothstep(0.16, 0.44, heat));
    col = mix(col, cPri, smoothstep(0.42, 0.72, heat));
    col = mix(col, cCore * (0.98 + 0.28 * vGlow), smoothstep(0.75, 0.94, heat) * (1.0 - smoothstep(0.58, 0.95, vAge) * 0.5));
    col = mix(col, cDeep * 0.78, rimCrease * 0.55);

    vec3 preCol = min(col * a, vec3(1.66));
    preCol = vfxFogPremul(preCol, a, uFog, uFogD, vDist);
    gl_FragColor = vec4(preCol, a);
    return;
  }

  // Kind 2: Outward Radial Vertical Streak Plumes (sleek tapered flame/smoke wisps or hydro-spray plumes)
  float along = vUv.y;
  float taper = sin(clamp(along, 0.0, 1.0) * 3.14159265);
  float halfW = mix(0.08, 0.44, taper * taper);
  float dx = abs(p.x) / max(0.06, halfW);
  vec2 plUv = vec2(p.x * 2.2 + vSeed * 8.3, along * 3.1 - vAge * 2.8 + vSeed * 14.1);
  float n = vfxFbm3(plUv);
  float n2 = vfxFbm3(plUv * 2.1 + vec2(3.7, -1.5));

  float plumeSafety = (1.0 - smoothstep(0.60, 0.90, r)) * gf;
  float plumeMask = (1.0 - smoothstep(0.24, 0.88, dx + (n - 0.5) * 0.38))
                  * smoothstep(0.08, 0.28, along)
                  * (1.0 - smoothstep(0.72, 0.96, along))
                  * plumeSafety;
  float dissolve = smoothstep(0.18, 0.94, vAge);
  float erode = vfxDirErode(plumeMask, along, n * 0.65 + n2 * 0.35, dissolve, 0.52, 0.68);
  if (vPal >= 1.5 && vPal < 2.5) {
    // Water Kind 2: Airy Outward Radial Ocean-Periwinkle Hydro-Spray Mist Plumes
    float aW = clamp(plumeMask * erode * fadeIn * vAlpha * 0.54, 0.0, 0.56);
    if (aW <= 0.006) discard;
    float sprayTone = clamp((1.0 - dx * 0.70) * 0.56 + n * 0.36 - vAge * 0.28, 0.0, 1.0);
    vec3 colW = mix(cSmoke * 0.92, mix(cPri, cRim, smoothstep(0.28, 0.64, sprayTone) * 0.42), smoothstep(0.20, 0.60, sprayTone));
    colW = mix(colW, cCore, smoothstep(0.56, 0.90, sprayTone));
    vec3 preW = min(colW * aW, vec3(1.38));
    preW = vfxFogPremul(preW, aW, uFog, uFogD, vDist);
    gl_FragColor = vec4(preW, aW);
    return;
  }
  float a = clamp(plumeMask * erode * fadeIn * vAlpha * 0.58, 0.0, 0.68);
  if (a <= 0.006) discard;

  float heat = clamp((1.0 - dx * 0.72) * 0.58 + n * 0.32 - vAge * 0.42, 0.0, 1.0);
  vec3 col = mix(cSmoke * 1.45, cSec, smoothstep(0.22, 0.56, heat));
  col = mix(col, cPri, smoothstep(0.56, 0.86, heat));
  col = mix(col, cCore, smoothstep(0.84, 0.98, heat) * 0.48);

  vec3 preCol = min(col * a, vec3(1.45));
  preCol = vfxFogPremul(preCol, a, uFog, uFogD, vDist);
  gl_FragColor = vec4(preCol, a);
}`;

// ============================================================================
// 3. 3D Curved Wind Gusts & Outer Smoke-Wind Arcs (renderOrder 13)
// ============================================================================
function buildWindArcGeo() {
  const segU = 14, segV = 2;
  const arcSpan = 2.02; // ~115 deg swept curved arc
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const h = (v - 0.5) * 0.24;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const a = (u - 0.5) * arcSpan;
      // Taper width to crisp points at both ends
      const taper = Math.sin(u * Math.PI);
      const y = h * (0.08 + 0.92 * Math.pow(Math.max(1e-4, taper), 0.78));
      pos.push(Math.cos(a), y, Math.sin(a));
      uvs.push(u, v);
    }
  }
  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  base.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  base.setIndex(idx);
  return base;
}

const WIND_VS = /* glsl */`
attribute vec4 iPos;   // xyz: center pos, w: radius
attribute vec4 iQuat;  // orientation quaternion
attribute vec4 iState; // x: ageU (0..1), y: kind (0=bright wind, 1=smoke wind), z: palId, w: roll
attribute vec4 iMeta;  // x: seed, y: alphaScale, z: widthScale, w: groundY

varying vec2 vUv;
varying float vAge, vKind, vPal, vSeed, vAlpha, vDist, vWorldY, vGroundY;

vec3 turnQ(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}

void main() {
  if (iPos.w <= 0.005 || iState.x >= 0.999) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vUv = uv;
  vAge = clamp(iState.x, 0.0, 1.0);
  vKind = iState.y;
  vPal = iState.z;
  vSeed = iMeta.x;
  vAlpha = iMeta.y;
  vGroundY = iMeta.w;

  float r = iPos.w;
  float wScale = max(0.3, iMeta.z);
  vec3 lp = vec3(position.x * r, position.y * r * wScale, position.z * r);

  float cs = cos(iState.w), sn = sin(iState.w);
  vec3 spun = vec3(lp.x * cs - lp.z * sn, lp.y, lp.x * sn + lp.z * cs);
  vec3 wp = iPos.xyz + turnQ(iQuat, spun);
  vWorldY = wp.y;

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const WIND_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD;
varying vec2 vUv;
varying float vAge, vKind, vPal, vSeed, vAlpha, vDist, vWorldY, vGroundY;

${EXP_PAL_GLSL}
${VFX_NOISE_GLSL}
${VFX_DISSOLVE_GLSL}
${VFX_EDGE_GLSL}

void main() {
  float gf = vfxGroundFeather(vWorldY, vGroundY, 0.42);
  if (gf <= 0.005) discard;
  float eu = smoothstep(0.0, 0.22, vUv.x) * (1.0 - smoothstep(0.78, 1.0, vUv.x));
  float ev = smoothstep(0.0, 0.30, vUv.y) * (1.0 - smoothstep(0.70, 1.0, vUv.y));
  float mask = eu * ev * gf;
  if (mask <= 0.005) discard;

  vec3 cCore, cPri, cSec, cDeep, cSmoke, cRim;
  expPalette(vPal, cCore, cPri, cSec, cDeep, cSmoke, cRim);

  vec2 nUv = vec2(vUv.x * 3.6 - vAge * 2.8 + vSeed * 11.1, vUv.y * 2.4 + vSeed * 5.3);
  float n = vfxFbm3(nUv);
  float streak = smoothstep(0.26, 0.80, n + (1.0 - abs(vUv.y * 2.0 - 1.0)) * 0.42);

  float fadeIn = smoothstep(0.0, 0.08, vAge);
  float dissolve = smoothstep(0.22, 0.98, vAge);
  float erode = vfxDirErode(mask, 1.0 - vUv.x, n, dissolve, 0.55, 0.68);

  if (vPal >= 1.5 && vPal < 2.5) {
    // Water Spray-Wind Arcs: carved multi-strand Ocean-Periwinkle water ribbons (BOTH vKind==0 and vKind==1!)
    vec2 wFlow = vec2(vUv.x * 3.8 - vAge * 3.8 + vSeed * 11.1, vUv.y * 2.6 + vSeed * 5.3);
    vec2 qW = vec2(vfxFbm3(wFlow) - 0.5, vfxFbm3(wFlow + vec2(3.7, -2.1)) - 0.5);
    float sA = vfxFbm3(vec2(vUv.x * 4.8 - vAge * 4.6, vUv.y * 6.8 + qW.y * 1.35 + vSeed * 3.1));
    float sB = vfxFbm3(vec2(vUv.x * 8.2 - vAge * 6.4, vUv.y * 11.4 - qW.x * 1.10 + vSeed * 7.3));
    float braidW = 0.5 + 0.5 * sin((vUv.y * 2.5 + qW.y * 0.85 + vUv.x * 1.8) * 6.2831853);
    float strandW = clamp(sA * 0.52 + sB * 0.28 + braidW * 0.26, 0.0, 1.0);

    float acrossW = abs(vUv.y * 2.0 - 1.0) + (sA - 0.5) * 0.52 + (braidW - 0.5) * 0.26;
    float evW = smoothstep(0.0, 0.22, 1.0 - acrossW) * (1.0 - smoothstep(0.84, 0.96, abs(vUv.y * 2.0 - 1.0)));
    float maskW = clamp(eu * evW * gf, 0.0, 1.0);
    if (maskW <= 0.005) discard;

    float vorW1 = vfxVoronoi(vec2(vUv.x * 4.4 - vAge * 3.6, vUv.y * 6.4 + qW.y * 1.15 + vSeed * 9.0));
    float vorW2 = vfxVoronoi(vec2(vUv.x * 7.8 - vAge * 5.2, vUv.y * 9.8 - qW.x * 0.95 + vSeed * 4.0));
    float tearW = vorW1 * 0.46 + vorW2 * 0.24 + strandW * 0.30;
    float holeThr = (vKind < 0.5 ? 0.30 : 0.33) + vAge * 0.34;
    float wCut = smoothstep(holeThr, holeThr + 0.055, tearW);
    float wRim = smoothstep(holeThr - 0.015, holeThr + 0.035, tearW)
               * (1.0 - smoothstep(holeThr + 0.035, holeThr + 0.11, tearW));
    float erodeW = vfxDirErode(maskW, 1.0 - vUv.x, clamp(strandW * 0.5 + vorW1 * 0.5, 0.0, 1.0), dissolve, 0.55, 0.86);

    float lead = smoothstep(0.42, 0.90, vUv.x) * (1.0 - smoothstep(0.18, 0.78, acrossW));
    float bodyMul = vKind < 0.5 ? 0.80 : 0.62;
    float aW = clamp((maskW * (0.48 + 0.52 * strandW) * wCut + wRim * 0.34) * erodeW * fadeIn * vAlpha * bodyMul, 0.0, 0.86);
    if (aW <= 0.006) discard;

    vec3 colW = mix(cSec, cPri, smoothstep(0.22, 0.68, strandW));
    colW = mix(colW, cRim, clamp(strandW * 0.42 + wRim * 0.58, 0.0, 0.82));
    colW = mix(colW, cCore, clamp(max(lead * 0.78 * strandW, wRim * 0.72), 0.0, 0.94));
    vec3 preW = min(colW * aW, vec3(1.42));
    preW = vfxFogPremul(preW, aW, uFog, uFogD, vDist);
    gl_FragColor = vec4(preW, aW);
    return;
  }

  float a = mask * streak * erode * fadeIn * vAlpha;
  if (a <= 0.006) discard;

  vec3 col;
  if (vKind < 0.5) {
    // Kind 0: 3D wind gusts (wispy pale/element rim with crisp leading highlight)
    float lead = smoothstep(0.55, 0.94, vUv.x) * (1.0 - abs(vUv.y * 2.0 - 1.0));
    col = mix(cRim * 0.85, mix(vec3(1.05, 1.04, 1.02), cCore, 0.55), clamp(lead * 0.75 + streak * 0.25, 0.0, 1.0));
    a *= 0.58;
  } else {
    // Kind 1: Sleeker outer wind-smoke arc
    col = mix(cSmoke * 1.45, cRim * 0.92, smoothstep(0.32, 0.84, streak));
    a *= 0.34;
  }

  vec3 preCol = min(col * a, vec3(1.40));
  preCol = vfxFogPremul(preCol, a, uFog, uFogD, vDist);
  gl_FragColor = vec4(preCol, a);
}`;

// ============================================================================
// 4. Translucent 3D Shockwave Bubble Sphere (renderOrder 14)
// ============================================================================
const SHELL_VS = /* glsl */`
attribute vec4 iState; // x: ageU (0..1), y: alpha, z: palId, w: seed

varying vec3 vNorm, vView, vLocal;
varying float vAge, vAlpha, vPal, vSeed, vDist;

void main() {
  if (iState.y <= 0.004 || iState.x >= 0.999) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vAge = clamp(iState.x, 0.0, 1.0);
  vAlpha = iState.y;
  vPal = iState.z;
  vSeed = iState.w;
  vLocal = normalize(position);

  vec4 wp = instanceMatrix * vec4(position, 1.0);
  vec3 wn = mat3(instanceMatrix) * normal;
  float wnl = length(wn);
  vNorm = wnl > 1e-4 ? (wn / wnl) : vec3(0.0, 1.0, 0.0);
  vec3 vv = cameraPosition - wp.xyz;
  float vvl = length(vv);
  vView = vvl > 1e-4 ? (vv / vvl) : vec3(0.0, 0.0, 1.0);
  vec4 mv = viewMatrix * wp;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SHELL_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD;
varying vec3 vNorm, vView, vLocal;
varying float vAge, vAlpha, vPal, vSeed, vDist;

${EXP_PAL_GLSL}
${VFX_NOISE_GLSL}
${VFX_EDGE_GLSL}

void main() {
  vec3 cCore, cPri, cSec, cDeep, cSmoke, cRim;
  expPalette(vPal, cCore, cPri, cSec, cDeep, cSmoke, cRim);

  // Whisper-thin razor Fresnel rim so interior stays crystal clear and grass never greys out
  float fres = vfxFresnel(vNorm, vView, 3.6);
  float rimSharp = smoothstep(0.22, 0.96, fres);

  vec2 sp = vLocal.xz * 2.6 + vec2(vLocal.y * 2.2 - vAge * 2.4, vSeed * 7.1);
  float ripple = vfxFbm3(sp);
  float ringRipple = 0.55 + 0.45 * sin(vLocal.y * 16.0 - vAge * 12.0 + ripple * 4.5);

  float lifeFade = smoothstep(0.0, 0.05, vAge) * (1.0 - smoothstep(0.38, 1.0, vAge));
  float groundFeather = smoothstep(-0.62, -0.08, vLocal.y);
  bool isWater = vPal >= 1.5 && vPal < 2.5;
  float aMax = isWater ? 0.34 : 0.36;
  float a = clamp((rimSharp * (isWater ? 0.32 : 0.34) + fres * ringRipple * (isWater ? 0.08 : 0.09)) * lifeFade * groundFeather * vAlpha, 0.0, aMax);
  if (a <= 0.005) discard;

  // Subtle iridescent rainbow diffraction shimmer along grazing shockwave rim
  float phase = fres * 5.8 + ripple * 2.8 - vAge * 3.4;
  vec3 irid = 0.5 + 0.5 * cos(phase + vec3(0.0, 2.094, 4.188));
  vec3 baseRim = mix(cRim * 0.78, cPri * 0.72, 0.32);
  vec3 col = mix(baseRim, irid * 0.88, (isWater ? 0.42 : 0.52) * smoothstep(0.24, 0.88, fres));
  col = min(col, vec3(0.88));

  vec3 preCol = col * a;
  preCol = vfxFogPremul(preCol, a, uFog, uFogD, vDist);
  gl_FragColor = vec4(preCol, a);
}`;

// ============================================================================
// 5. "1-2" Impact Flash + Overarching Glow + Wide Rainbow Flare (renderOrder 15)
// ============================================================================
const FLASH_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: size
attribute vec4 iState; // x: ageU (0..1), y: kind (0=solid flash, 1=star flash, 2=soft glow, 3=rainbow flare), z: palId, w: rot
attribute vec4 iMeta;  // x: seed, y: alphaScale, z: glowGain, w: unused

varying vec2 vUv;
varying float vAge, vKind, vPal, vSeed, vAlpha, vGlow, vDist;

void main() {
  if (iPos.w <= 0.005 || iState.x >= 0.999) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vUv = uv;
  vAge = clamp(iState.x, 0.0, 1.0);
  vKind = iState.y;
  vPal = iState.z;
  vSeed = iMeta.x;
  vAlpha = iMeta.y;
  vGlow = iMeta.z;

  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float cs = cos(iState.w), sn = sin(iState.w);
  vec3 ax = camR * cs + camU * sn;
  vec3 ay = -camR * sn + camU * cs;

  vec3 wp = iPos.xyz + (ax * position.x + ay * position.y) * iPos.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const FLASH_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD;
varying vec2 vUv;
varying float vAge, vKind, vPal, vSeed, vAlpha, vGlow, vDist;

${EXP_PAL_GLSL}
${VFX_BASIS_GLSL}
${VFX_NOISE_GLSL}
${VFX_EDGE_GLSL}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float edgeSafety = 1.0 - smoothstep(0.74, 0.97, r);
  if (edgeSafety <= 0.004) discard;

  vec3 cCore, cPri, cSec, cDeep, cSmoke, cRim;
  expPalette(vPal, cCore, cPri, cSec, cDeep, cSmoke, cRim);

  float ang = (abs(p.x) + abs(p.y)) > 1e-4 ? atan(p.y, p.x) : 0.0;
  vec3 col = vec3(0.0);
  float a = 0.0;

  if (vPal >= 1.5 && vPal < 2.5) {
    // Water-Spray Flash Layer: luminous ocean-periwinkle flash, star, glow & mist prism (zero dark ink)
    if (vKind < 0.5) {
      float spike = 0.72 + 0.16 * cos(ang * 9.0 + vSeed * 9.0) + 0.08 * sin(ang * 15.0 - vSeed * 5.0);
      float shape = 1.0 - smoothstep(spike * 0.72, spike * 0.96, r);
      float core = exp(-r * r * 5.5);
      a = clamp(shape * edgeSafety * vAlpha * (1.0 - smoothstep(0.45, 1.0, vAge)), 0.0, 0.94);
      if (a <= 0.006) discard;
      col = mix(mix(cRim, cPri, 0.55), cCore * (1.04 + 0.18 * vGlow), smoothstep(0.0, 0.55, core + (1.0 - r)));
    } else if (vKind < 1.5) {
      vec2 ap = abs(p);
      vec2 rp = abs(vfxRot2(p, 0.785398));
      float rH = exp(-ap.y * 12.0) * (1.0 - smoothstep(0.10, 0.88, ap.x));
      float rV = exp(-ap.x * 12.0) * (1.0 - smoothstep(0.10, 0.88, ap.y));
      float rD1 = exp(-rp.y * 15.0) * (1.0 - smoothstep(0.08, 0.66, rp.x));
      float rD2 = exp(-rp.x * 15.0) * (1.0 - smoothstep(0.08, 0.66, rp.y));
      float star = max(max(rH, rV), max(rD1, rD2) * 0.78);
      float center = exp(-r * r * 14.0);
      float shape = max(star, center);
      a = clamp(shape * edgeSafety * vAlpha * (1.0 - smoothstep(0.50, 1.0, vAge)), 0.0, 0.94);
      if (a <= 0.006) discard;
      col = mix(cPri, cCore * 1.12, smoothstep(0.18, 0.82, shape));
    } else if (vKind < 2.5) {
      float env = smoothstep(0.0, 0.08, vAge) * (1.0 - smoothstep(0.12, 1.0, vAge));
      float glow = exp(-r * r * 4.2) * (1.0 - smoothstep(0.50, 0.94, r));
      a = clamp(glow * env * vAlpha * 0.20, 0.0, 0.20);
      if (a <= 0.004) discard;
      col = min(mix(cSec, cPri, 0.68) * 0.74, vec3(0.76));
    } else {
      float env = smoothstep(0.0, 0.12, vAge) * (1.0 - smoothstep(0.32, 1.0, vAge));
      float ring = exp(-pow(max(1e-4, abs(r - 0.56)) * 5.8, 2.0));
      float soft = exp(-r * r * 3.2) * 0.35;
      float mask = (ring + soft) * edgeSafety;
      a = clamp(mask * env * vAlpha * 0.16, 0.0, 0.16);
      if (a <= 0.004) discard;
      vec3 rainbow = 0.5 + 0.5 * cos(r * 7.5 + ang * 0.5 - vAge * 2.5 + vec3(0.0, 2.094, 4.188));
      col = min(mix(cRim * 0.65, rainbow * 0.85, 0.65), vec3(0.84));
    }
    vec3 preW = min(col * a, vec3(1.56));
    preW = vfxFogPremul(preW, a, uFog, uFogD, vDist);
    gl_FragColor = vec4(preW, a);
    return;
  }

  if (vKind < 0.5) {
    // Kind 0: Solid Impact Flash (0.00-0.055s, solid filled center, jagged burst perimeter)
    float spike = 0.64 + 0.24 * cos(ang * 7.0 + vSeed * 9.0) + 0.14 * sin(ang * 13.0 - vSeed * 5.0);
    float shape = 1.0 - smoothstep(spike * 0.72, spike * 0.96, r);
    float core = exp(-r * r * 5.5);
    a = clamp(shape * edgeSafety * vAlpha * (1.0 - smoothstep(0.45, 1.0, vAge)), 0.0, 0.96);
    if (a <= 0.006) discard;
    col = mix(cPri, cCore * (1.05 + 0.22 * vGlow), smoothstep(0.0, 0.55, core + (1.0 - r)));
  } else if (vKind < 1.5) {
    // Kind 1: Secondary Shrinking 8-Point Anime Star Flash ("1-2" punch)
    vec2 ap = abs(p);
    vec2 rp = abs(vfxRot2(p, 0.785398));
    float rH = exp(-ap.y * 12.0) * (1.0 - smoothstep(0.10, 0.88, ap.x));
    float rV = exp(-ap.x * 12.0) * (1.0 - smoothstep(0.10, 0.88, ap.y));
    float rD1 = exp(-rp.y * 15.0) * (1.0 - smoothstep(0.08, 0.66, rp.x));
    float rD2 = exp(-rp.x * 15.0) * (1.0 - smoothstep(0.08, 0.66, rp.y));
    float star = max(max(rH, rV), max(rD1, rD2) * 0.78);
    float center = exp(-r * r * 14.0);
    float shape = max(star, center);
    a = clamp(shape * edgeSafety * vAlpha * (1.0 - smoothstep(0.50, 1.0, vAge)), 0.0, 0.94);
    if (a <= 0.006) discard;
    col = mix(cPri, cCore * 1.12, smoothstep(0.18, 0.82, shape));
  } else if (vKind < 2.5) {
    // Kind 2: Overarching Soft Glow (V-shaped fade in/out, kept subtle < 0.78 luminance & alpha <= 0.28)
    float env = smoothstep(0.0, 0.08, vAge) * (1.0 - smoothstep(0.12, 1.0, vAge));
    float glow = exp(-r * r * 4.2) * (1.0 - smoothstep(0.50, 0.94, r));
    a = clamp(glow * env * vAlpha * 0.28, 0.0, 0.28);
    if (a <= 0.004) discard;
    col = min(mix(cSec, cPri, 0.62) * 0.76, vec3(0.78));
  } else {
    // Kind 3: Subtle Wide Iridescent Rainbow Flare
    float env = smoothstep(0.0, 0.12, vAge) * (1.0 - smoothstep(0.32, 1.0, vAge));
    float ring = exp(-pow(max(1e-4, abs(r - 0.56)) * 5.8, 2.0));
    float soft = exp(-r * r * 3.2) * 0.35;
    float mask = (ring + soft) * edgeSafety;
    a = clamp(mask * env * vAlpha * 0.20, 0.0, 0.20);
    if (a <= 0.004) discard;
    vec3 rainbow = 0.5 + 0.5 * cos(r * 7.5 + ang * 0.5 - vAge * 2.5 + vec3(0.0, 2.094, 4.188));
    col = min(mix(cRim * 0.65, rainbow * 0.85, 0.65), vec3(0.84));
  }

  vec3 preCol = min(col * a, vec3(1.66));
  preCol = vfxFogPremul(preCol, a, uFog, uFogD, vDist);
  gl_FragColor = vec4(preCol, a);
}`;

// ============================================================================
// 6. 3-Tier Stylized Embers & Flickering Non-Circular Debris Specs (renderOrder 16)
// ============================================================================
const SPARK_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: size
attribute vec4 iVel;   // xyz: velocity, w: rot
attribute vec4 iState; // x: ageU (0..1), y: kind (0=fast radial, 1=rising off-center ember, 2=flicker diamond), z: palId, w: stretchGain
attribute vec4 iMeta;  // x: seed, y: alphaScale, z: glowGain, w: unused

varying vec2 vUv;
varying float vAge, vKind, vPal, vSeed, vAlpha, vGlow, vDist;

void main() {
  if (iPos.w <= 0.002 || iState.x >= 0.999) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vUv = uv;
  vAge = clamp(iState.x, 0.0, 1.0);
  vKind = iState.y;
  vPal = iState.z;
  vSeed = iMeta.x;
  vAlpha = iMeta.y;
  vGlow = iMeta.z;

  vec3 wp = iPos.xyz;
  float sz = iPos.w;
  vec3 vel = iVel.xyz;
  float spd = length(vel);

  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 camTo = cameraPosition - wp;
  float camLen = length(camTo);
  vec3 camF = camLen > 1e-4 ? (camTo / camLen) : vec3(0.0, 0.0, 1.0);

  vec3 ax = camR;
  vec3 ay = camU;
  float sx = sz;
  float sy = sz;

  if (iState.w > 0.02 && spd > 0.25) {
    vec3 proj = vel - camF * dot(vel, camF);
    float pl = length(proj);
    if (pl > 0.06) {
      ay = proj / pl;
      ax = normalize(cross(ay, camF));
      sx = sz * 0.68;
      sy = sz * clamp(1.0 + spd * 0.14, 1.0, 2.2);
    }
  } else {
    float cs = cos(iVel.w), sn = sin(iVel.w);
    ax = camR * cs + camU * sn;
    ay = -camR * sn + camU * cs;
  }

  vec3 corner = wp + ax * (position.x * sx) + ay * (position.y * sy);
  vec4 mv = viewMatrix * vec4(corner, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SPARK_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uT;
varying vec2 vUv;
varying float vAge, vKind, vPal, vSeed, vAlpha, vGlow, vDist;

${EXP_PAL_GLSL}
${VFX_EDGE_GLSL}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float edgeSafety = 1.0 - smoothstep(0.72, 0.97, r);
  if (edgeSafety <= 0.004) discard;

  vec3 cCore, cPri, cSec, cDeep, cSmoke, cRim;
  expPalette(vPal, cCore, cPri, cSec, cDeep, cSmoke, cRim);

  vec3 col;
  float a;

  if (vPal >= 1.5 && vPal < 2.5) {
    // Water-Spray Mode: Kind 0 = Glossy 3D Ballistic Droplets, Kind 1 = Glossy 3D Translucent Droplets, Kind 2 = Mist Glints
    if (vKind < 0.5) {
      float body = 1.0 - smoothstep(0.46, 0.80, r);
      float fade = smoothstep(0.0, 0.05, vAge) * (1.0 - smoothstep(0.55, 1.0, vAge));
      a = clamp(body * edgeSafety * fade * vAlpha, 0.0, 0.92);
      if (a <= 0.008) discard;
      float rimFres = smoothstep(0.32, 0.72, r);
      float glint = exp(-length(p - vec2(-0.16, 0.20)) * 5.2);
      col = mix(cSec, cPri, smoothstep(0.12, 0.64, 1.0 - r * 0.7));
      col = mix(col, cRim, rimFres * 0.58);
      col = mix(col, cCore * (1.0 + 0.18 * vGlow), clamp(glint + exp(-r * r * 5.0) * 0.36, 0.0, 1.0));
    } else if (vKind < 1.5) {
      float sd = length(p - vec2(-0.20, 0.22)) * 5.6;
      float rTeardrop = length(vec2(p.x * (1.0 + 0.42 * (1.0 - p.y)), p.y));
      float body = 1.0 - smoothstep(0.42, 0.72, rTeardrop);
      float fade = smoothstep(0.0, 0.08, vAge) * (1.0 - smoothstep(0.54, 1.0, vAge));
      float glintDot = exp(-sd * sd) * body;
      a = clamp((body * 0.70 + glintDot * 0.35) * edgeSafety * fade * vAlpha, 0.0, 0.90);
      if (a <= 0.008) discard;
      col = mix(cPri, cRim, smoothstep(0.28, 0.76, rTeardrop) * 0.65);
      col = mix(col, cCore * 1.14, clamp(glintDot * 0.92, 0.0, 1.0));
    } else {
      vec2 ap = abs(p);
      float star4 = max(
        exp(-ap.y * 10.0) * (1.0 - smoothstep(0.12, 0.84, ap.x)),
        exp(-ap.x * 10.0) * (1.0 - smoothstep(0.12, 0.84, ap.y))
      );
      float diamond = 1.0 - smoothstep(0.28, 0.68, ap.x * 1.15 + ap.y * 0.82);
      float chip = max(star4 * 0.86, diamond);
      if (chip <= 0.01) discard;
      float phase = uT * (14.0 + vSeed * 18.0) + vSeed * 57.0 + vAge * 12.0;
      float flicker = 0.28 + 0.72 * pow(max(1e-4, 0.5 + 0.5 * sin(phase) * cos(phase * 0.63 + 1.1)), 1.6);
      float fade = smoothstep(0.0, 0.08, vAge) * (1.0 - smoothstep(0.58, 1.0, vAge));
      a = clamp(chip * flicker * edgeSafety * fade * vAlpha, 0.0, 0.92);
      if (a <= 0.008) discard;
      col = mix(mix(cPri, cRim, 0.45), cCore * 1.14, smoothstep(0.32, 0.82, chip * flicker));
    }

    vec3 preW = min(col * a, vec3(1.50));
    preW = vfxFogPremul(preW, a, uFog, uFogD, vDist);
    gl_FragColor = vec4(preW, a);
    return;
  }

  if (vKind < 0.5) {
    // Kind 0: Fast radial blast sparks (velocity-stretched bead)
    float core = exp(-r * r * 6.5);
    float body = 1.0 - smoothstep(0.28, 0.88, r);
    float fade = smoothstep(0.0, 0.06, vAge) * (1.0 - smoothstep(0.55, 1.0, vAge));
    a = clamp(body * edgeSafety * fade * vAlpha, 0.0, 0.96);
    if (a <= 0.008) discard;
    col = mix(cPri, cCore * (1.0 + 0.25 * vGlow), smoothstep(0.18, 0.72, core));
  } else if (vKind < 1.5) {
    // Kind 1: Orbiting / rising off-center embers (soft fade-in, shrink with age)
    vec2 off = vec2(0.16 * cos(vSeed * 31.0), 0.14 * sin(vSeed * 43.0));
    float rr = length(p - off);
    float dotMask = 1.0 - smoothstep(0.18, 0.62, rr);
    float core = exp(-rr * rr * 11.0);
    float fadeIn = smoothstep(0.0, 0.16, vAge);
    float fadeOut = 1.0 - smoothstep(0.64, 1.0, vAge);
    a = clamp(dotMask * edgeSafety * fadeIn * fadeOut * vAlpha, 0.0, 0.95);
    if (a <= 0.008) discard;
    float cool = clamp(1.0 - vAge * 0.72, 0.1, 1.0);
    col = mix(cSec, mix(cPri, cCore, core), cool);
  } else {
    // Kind 2: Non-circular flickering/flashing diamond/faceted debris specs
    vec2 ap = abs(p);
    float diamond = ap.x * 1.15 + ap.y * 0.82;
    float chip = 1.0 - smoothstep(0.32, 0.74, diamond);
    if (chip <= 0.01) discard;
    float phase = uT * (14.0 + vSeed * 18.0) + vSeed * 57.0 + vAge * 12.0;
    float flicker = 0.28 + 0.72 * pow(max(1e-4, 0.5 + 0.5 * sin(phase) * cos(phase * 0.63 + 1.1)), 1.6);
    float fade = smoothstep(0.0, 0.10, vAge) * (1.0 - smoothstep(0.65, 1.0, vAge));
    a = clamp(chip * flicker * edgeSafety * fade * vAlpha, 0.0, 0.94);
    if (a <= 0.008) discard;
    col = mix(cSec, cPri, smoothstep(0.25, 0.75, flicker)) * (0.92 + 0.25 * flicker);
  }

  vec3 preCol = min(col * a, vec3(1.66));
  preCol = vfxFogPremul(preCol, a, uFog, uFogD, vDist);
  gl_FragColor = vec4(preCol, a);
}`;

// ============================================================================
// Factory: createVfxStylizedExplosion
// ============================================================================
export function createVfxStylizedExplosion({
  heightAt = () => 0,
  fog = { colour: [0.66, 0.84, 0.95], density: 0.008 },
  seed = 20261208,
} = {}) {
  const rng = makeRng(seed);
  const rand = (a, b) => a + (b - a) * rng();

  const object = new THREE.Group();
  object.name = 'vfx-stylized-explosion';

  const fogColor = new THREE.Color(0.66, 0.84, 0.95);
  if (fog?.colour !== undefined) {
    if (fog.colour.isColor) fogColor.copy(fog.colour);
    else if (Array.isArray(fog.colour)) fogColor.setRGB(fog.colour[0], fog.colour[1], fog.colour[2]);
    else if (fog.colour.isVector3) fogColor.setRGB(fog.colour.x, fog.colour.y, fog.colour.z);
    else fogColor.set(fog.colour);
  }

  const uFog = { value: new THREE.Vector3(fogColor.r, fogColor.g, fogColor.b) };
  const uFogD = { value: fog?.density ?? 0.008 };
  const uT = { value: 0 };

  const baseQuad = new THREE.PlaneGeometry(1, 1);
  const baseWindArc = buildWindArcGeo();
  const baseSphere = new THREE.SphereGeometry(1, 32, 20);

  function makeInstancedQuadLayer(name, maxCount, renderOrder, vs, fs, withVel = false) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = baseQuad.index;
    geo.setAttribute('position', baseQuad.attributes.position);
    geo.setAttribute('uv', baseQuad.attributes.uv);

    const posBuf = new Float32Array(maxCount * 4);
    const stBuf = new Float32Array(maxCount * 4);
    const metaBuf = new Float32Array(maxCount * 4);
    const velBuf = withVel ? new Float32Array(maxCount * 4) : null;

    const posAttr = new THREE.InstancedBufferAttribute(posBuf, 4).setUsage(THREE.DynamicDrawUsage);
    const stAttr = new THREE.InstancedBufferAttribute(stBuf, 4).setUsage(THREE.DynamicDrawUsage);
    const metaAttr = new THREE.InstancedBufferAttribute(metaBuf, 4).setUsage(THREE.DynamicDrawUsage);
    const velAttr = withVel ? new THREE.InstancedBufferAttribute(velBuf, 4).setUsage(THREE.DynamicDrawUsage) : null;

    geo.setAttribute('iPos', posAttr);
    geo.setAttribute('iState', stAttr);
    geo.setAttribute('iMeta', metaAttr);
    if (velAttr) geo.setAttribute('iVel', velAttr);
    geo.instanceCount = 0;

    const mat = new THREE.ShaderMaterial({
      uniforms: { uFog, uFogD, uT },
      vertexShader: vs,
      fragmentShader: fs,
      side: THREE.DoubleSide,
      ...VFX_PREMUL_BLEND,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.renderOrder = renderOrder;
    mesh.frustumCulled = false;
    mesh.visible = false;
    object.add(mesh);

    return { geo, mat, mesh, posBuf, stBuf, metaBuf, velBuf, posAttr, stAttr, metaAttr, velAttr, list: [] };
  }

  const smokeLayer = makeInstancedQuadLayer('vfx-exp-smoke', MAX_SMOKE, 10, SMOKE_VS, SMOKE_FS, false);
  const fireLayer = makeInstancedQuadLayer('vfx-exp-fire', MAX_FIRE, 12, FIRE_VS, FIRE_FS, true);
  const flashLayer = makeInstancedQuadLayer('vfx-exp-flash', MAX_FLASH, 15, FLASH_VS, FLASH_FS, false);
  const sparkLayer = makeInstancedQuadLayer('vfx-exp-spark', MAX_SPARK, 16, SPARK_VS, SPARK_FS, true);

  // Wind arcs layer (custom curved 3D ribbon arc geometry)
  const windGeo = new THREE.InstancedBufferGeometry();
  windGeo.index = baseWindArc.index;
  windGeo.setAttribute('position', baseWindArc.attributes.position);
  windGeo.setAttribute('uv', baseWindArc.attributes.uv);
  const windPosBuf = new Float32Array(MAX_WIND * 4);
  const windQuatBuf = new Float32Array(MAX_WIND * 4);
  const windStBuf = new Float32Array(MAX_WIND * 4);
  const windMetaBuf = new Float32Array(MAX_WIND * 4);
  const windPosAttr = new THREE.InstancedBufferAttribute(windPosBuf, 4).setUsage(THREE.DynamicDrawUsage);
  const windQuatAttr = new THREE.InstancedBufferAttribute(windQuatBuf, 4).setUsage(THREE.DynamicDrawUsage);
  const windStAttr = new THREE.InstancedBufferAttribute(windStBuf, 4).setUsage(THREE.DynamicDrawUsage);
  const windMetaAttr = new THREE.InstancedBufferAttribute(windMetaBuf, 4).setUsage(THREE.DynamicDrawUsage);
  windGeo.setAttribute('iPos', windPosAttr);
  windGeo.setAttribute('iQuat', windQuatAttr);
  windGeo.setAttribute('iState', windStAttr);
  windGeo.setAttribute('iMeta', windMetaAttr);
  windGeo.instanceCount = 0;
  const windMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD },
    vertexShader: WIND_VS,
    fragmentShader: WIND_FS,
    side: THREE.DoubleSide,
    ...VFX_PREMUL_BLEND,
  });
  const windMesh = new THREE.Mesh(windGeo, windMat);
  windMesh.name = 'vfx-exp-wind';
  windMesh.renderOrder = 13;
  windMesh.frustumCulled = false;
  windMesh.visible = false;
  object.add(windMesh);
  const windList = [];

  // Shockwave Bubble Shell layer (InstancedMesh over SphereGeometry(1, 32, 20))
  const shellGeo = baseSphere.clone();
  const shellStBuf = new Float32Array(MAX_BURSTS * 4);
  const shellStAttr = new THREE.InstancedBufferAttribute(shellStBuf, 4).setUsage(THREE.DynamicDrawUsage);
  shellGeo.setAttribute('iState', shellStAttr);
  const shellMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD },
    vertexShader: SHELL_VS,
    fragmentShader: SHELL_FS,
    side: THREE.FrontSide,
    ...VFX_PREMUL_BLEND,
  });
  const shellMesh = new THREE.InstancedMesh(shellGeo, shellMat, MAX_BURSTS);
  shellMesh.name = 'vfx-exp-shell';
  shellMesh.renderOrder = 14;
  shellMesh.frustumCulled = false;
  shellMesh.visible = false;
  shellMesh.count = 0;
  const tmpMat4 = new THREE.Matrix4();
  const tmpQuat = new THREE.Quaternion();
  const tmpUp = new THREE.Vector3(0, 1, 0);
  const tmpAxis = new THREE.Vector3();
  for (let i = 0; i < MAX_BURSTS; i++) {
    tmpMat4.makeScale(0.01, 0.01, 0.01);
    shellMesh.setMatrixAt(i, tmpMat4);
  }
  shellMesh.instanceMatrix.needsUpdate = true;
  object.add(shellMesh);
  const shellList = [];

  // ---- Burst Spawner ----
  function burst(pos, {
    element = 'solar',
    scale = 1.0,
    glow = 1.0,
    alpha = 1.0,
  } = {}) {
    const [cx, cy, cz] = toVec3(pos, [0, 1.0, 0]);
    const palId = PAL_ID[element] ?? PAL_ID.solar;
    const isWater = palId === PAL_ID.water;
    const sc = Math.max(0.25, scale);

    // 1. Dark Base Smoke + Soft Realistic Volumetric Smoke Accent (or Airy Hydro-Mist Spray for water)
    for (let i = 0; i < SMOKE_PER_BURST; i++) {
      if (smokeLayer.list.length >= MAX_SMOKE) smokeLayer.list.shift();
      const isSoft = i >= 14 ? 1 : 0;
      const d = randSphereDir(rng);
      if (isWater) {
        const rad = (isSoft ? rand(0.36, 1.05) : rand(0.28, 0.90)) * sc;
        const spd = (isSoft ? rand(3.4, 6.8) : rand(2.6, 5.6)) * 1.25 * sc;
        smokeLayer.list.push({
          x: cx + d[0] * rad,
          y: cy + (Math.abs(d[1]) * 0.65 + 0.12) * rad,
          z: cz + d[2] * rad,
          vx: d[0] * spd,
          vy: (Math.abs(d[1]) * 0.65 + 0.15) * spd,
          vz: d[2] * spd,
          drag: isSoft ? rand(4.6, 6.0) : rand(5.0, 6.4),
          buoy: rand(-0.45, 0.15),
          size0: rand(0.34, 0.56) * sc,
          size1: (isSoft ? rand(1.25, 1.85) : rand(1.15, 1.70)) * sc,
          rot: rand(0, TAU),
          rotV: rand(-0.6, 0.6),
          age: -rand(0.0, 0.02),
          life: isSoft ? rand(0.42, 0.58) : rand(0.38, 0.54),
          kind: isSoft,
          palId,
          seed: rng(),
          alpha: alpha * (isSoft ? rand(0.26, 0.40) : rand(0.34, 0.48)),
          heat: isSoft ? rand(0.45, 0.75) : rand(0.70, 1.0),
        });
      } else {
        const rad = (isSoft ? rand(0.45, 1.35) : rand(0.35, 1.15)) * sc;
        const spd = (isSoft ? rand(3.2, 6.4) : rand(2.2, 5.2)) * sc;
        smokeLayer.list.push({
          x: cx + d[0] * rad,
          y: cy + (d[1] * 0.65 + 0.15) * rad,
          z: cz + d[2] * rad,
          vx: d[0] * spd,
          vy: (d[1] * 0.72 + 0.32) * spd,
          vz: d[2] * spd,
          drag: isSoft ? rand(3.2, 4.5) : rand(3.5, 4.8),
          buoy: isSoft ? rand(0.95, 1.65) : rand(0.65, 1.25),
          size0: rand(0.42, 0.68) * sc,
          size1: (isSoft ? rand(1.95, 2.85) : rand(1.85, 2.70)) * sc,
          rot: rand(0, TAU),
          rotV: rand(-0.6, 0.6),
          age: -rand(0.0, 0.04),
          life: isSoft ? rand(1.18, 1.42) : rand(1.12, 1.38),
          kind: isSoft,
          palId,
          seed: rng(),
          alpha: alpha * (isSoft ? rand(0.46, 0.64) : rand(0.58, 0.74)),
          heat: isSoft ? rand(0.4, 0.75) : rand(0.75, 1.0),
        });
      }
    }

    // 2. Fire Layers (or Water Splash Core + 3D Spiky Water Jets + Hydro-Spray Plumes for water)
    for (let i = 0; i < 12; i++) {
      if (fireLayer.list.length >= MAX_FIRE) fireLayer.list.shift();
      const d = randSphereDir(rng);
      const offset = rand(0.12, 0.68) * sc;
      const spd = rand(1.2, 3.0) * sc;
      fireLayer.list.push({
        x: cx + d[0] * offset,
        y: cy + (isWater ? Math.abs(d[1]) : d[1]) * 0.65 * offset,
        z: cz + d[2] * offset,
        vx: d[0] * spd,
        vy: isWater ? (Math.abs(d[1]) * 0.72 + 0.18) * spd : (d[1] * 0.75 + 0.25) * spd,
        vz: d[2] * spd,
        drag: isWater ? rand(3.8, 5.4) : rand(3.6, 5.2),
        buoy: isWater ? rand(-2.8, -1.4) : rand(0.45, 0.95),
        size0: rand(0.35, 0.60) * sc,
        size1: rand(1.35, 2.25) * sc,
        rot: rand(0, TAU),
        rotV: rand(-1.2, 1.2),
        stretch: 1.0,
        age: -rand(0.0, 0.03),
        life: isWater ? rand(0.42, 0.64) : rand(0.56, 0.84),
        kind: 0,
        palId,
        seed: rng(),
        alpha: alpha * rand(0.86, 0.98),
        glow,
      });
    }
    for (let i = 0; i < 16; i++) {
      if (fireLayer.list.length >= MAX_FIRE) fireLayer.list.shift();
      const d = randSphereDir(rng);
      const spd = rand(6.5, 14.5) * sc;
      fireLayer.list.push({
        x: cx + d[0] * 0.22 * sc,
        y: cy + (isWater ? Math.abs(d[1]) : d[1]) * 0.22 * sc,
        z: cz + d[2] * 0.22 * sc,
        vx: d[0] * spd,
        vy: isWater ? (Math.abs(d[1]) * 0.85 + 0.18) * spd : (d[1] * 0.85 + 0.18) * spd,
        vz: d[2] * spd,
        drag: isWater ? rand(4.6, 6.8) : rand(5.2, 7.6),
        buoy: isWater ? -7.5 : 0.25,
        size0: rand(0.42, 0.72) * sc,
        size1: rand(0.76, 1.28) * sc,
        rot: rand(0, TAU),
        rotV: 0,
        stretch: isWater ? rand(1.45, 2.25) : rand(1.15, 1.78),
        age: -rand(0.0, 0.025),
        life: isWater ? rand(0.36, 0.58) : rand(0.40, 0.68),
        kind: 1,
        palId,
        seed: rng(),
        alpha: alpha * rand(0.84, 0.98),
        glow,
      });
    }
    for (let i = 0; i < 8; i++) {
      if (fireLayer.list.length >= MAX_FIRE) fireLayer.list.shift();
      const d = randSphereDir(rng);
      const spd = rand(5.5, 11.5) * sc;
      fireLayer.list.push({
        x: cx + d[0] * 0.28 * sc,
        y: cy + (isWater ? Math.abs(d[1]) : d[1]) * 0.28 * sc,
        z: cz + d[2] * 0.28 * sc,
        vx: d[0] * spd,
        vy: isWater ? (Math.abs(d[1]) * 0.78 + 0.16) * spd : (d[1] * 0.82 + 0.16) * spd,
        vz: d[2] * spd,
        drag: isWater ? rand(4.2, 5.8) : rand(4.5, 6.4),
        buoy: isWater ? -4.2 : 0.55,
        size0: rand(0.45, 0.72) * sc,
        size1: rand(1.15, 1.65) * sc,
        rot: rand(0, TAU),
        rotV: 0,
        stretch: rand(1.35, 1.95),
        age: -rand(0.01, 0.04),
        life: isWater ? rand(0.44, 0.68) : rand(0.48, 0.74),
        kind: 2,
        palId,
        seed: rng(),
        alpha: alpha * (isWater ? rand(0.54, 0.76) : rand(0.65, 0.85)),
        glow,
      });
    }

    // 3. 3D Curved Wind Gusts (7 small perpendicular 360° + 2 outer smoke-wind arcs)
    for (let i = 0; i < WIND_PER_BURST; i++) {
      if (windList.length >= MAX_WIND) windList.shift();
      const isOuter = i >= 7 ? 1 : 0;
      const axDir = randSphereDir(rng);
      tmpAxis.set(axDir[0], axDir[1], axDir[2]).normalize();
      tmpQuat.setFromUnitVectors(tmpUp, tmpAxis);
      // Random twist around the arc's own axis
      const twist = new THREE.Quaternion().setFromAxisAngle(tmpUp, rand(0, TAU));
      tmpQuat.multiply(twist);

      windList.push({
        x: cx,
        y: cy + (isOuter ? -0.15 : rand(-0.22, 0.28)) * sc,
        z: cz,
        qx: tmpQuat.x, qy: tmpQuat.y, qz: tmpQuat.z, qw: tmpQuat.w,
        r0: (isOuter ? rand(1.35, 1.65) : rand(0.55, 0.95)) * sc,
        r1: (isOuter ? rand(2.95, 3.55) : rand(1.45, 2.75) * rand(0.55, 1.30)) * sc,
        roll: rand(0, TAU),
        rollV: (rng() < 0.5 ? 1 : -1) * rand(1.2, 2.8),
        wScale: isOuter ? rand(0.60, 0.92) : rand(0.65, 1.15),
        age: isOuter ? -0.04 : -rand(0.01, 0.06),
        life: isOuter ? rand(0.58, 0.72) : rand(0.40, 0.62),
        kind: isOuter,
        palId,
        seed: rng(),
        alpha: alpha * (isOuter ? 0.82 : rand(0.78, 0.95)),
      });
    }

    // 4. Translucent 3D Shockwave Bubble Sphere
    if (shellList.length >= MAX_BURSTS) shellList.shift();
    shellList.push({
      x: cx, y: cy, z: cz,
      r0: 0.35 * sc,
      r1: 3.35 * sc,
      age: 0,
      life: 0.56,
      palId,
      seed: rng(),
      alpha,
    });

    // 5. "1-2" Impact Flash + Overarching Glow + Wide Rainbow Flare
    // 0: Primary Solid Core Flash
    if (flashLayer.list.length >= MAX_FLASH) flashLayer.list.shift();
    flashLayer.list.push({
      x: cx, y: cy, z: cz,
      size0: 2.15 * sc,
      size1: 2.55 * sc,
      rot: rand(0, TAU),
      rotV: 0.4,
      age: 0,
      life: 0.055,
      kind: 0,
      palId,
      seed: rng(),
      alpha,
      glow,
    });
    // 1: Secondary Shrinking 8-Point Star Flash
    if (flashLayer.list.length >= MAX_FLASH) flashLayer.list.shift();
    flashLayer.list.push({
      x: cx, y: cy, z: cz,
      size0: 2.85 * sc,
      size1: 0.42 * sc,
      rot: rand(-0.25, 0.25),
      rotV: 1.8,
      age: -0.015,
      life: 0.125,
      kind: 1,
      palId,
      seed: rng(),
      alpha,
      glow,
    });
    // 2: Overarching Soft Glow
    if (flashLayer.list.length >= MAX_FLASH) flashLayer.list.shift();
    flashLayer.list.push({
      x: cx, y: cy, z: cz,
      size0: 3.35 * sc,
      size1: 3.55 * sc,
      rot: 0,
      rotV: 0,
      age: 0,
      life: 1.05,
      kind: 2,
      palId,
      seed: rng(),
      alpha,
      glow,
    });
    // 3: Subtle Wide Iridescent Rainbow Flare
    if (flashLayer.list.length >= MAX_FLASH) flashLayer.list.shift();
    flashLayer.list.push({
      x: cx, y: cy, z: cz,
      size0: 2.2 * sc,
      size1: 3.95 * sc,
      rot: rand(0, TAU),
      rotV: 0.35,
      age: -0.02,
      life: 0.54,
      kind: 3,
      palId,
      seed: rng(),
      alpha,
      glow,
    });

    // 6. 3-Tier Embers & Flickering Non-Circular Debris Specs (or Glossy 3D Water Droplets & Mist Glints)
    // Tier A: 16 Fast Radial Blast Sparks / Glossy Ballistic Water Droplets
    for (let i = 0; i < 16; i++) {
      if (sparkLayer.list.length >= MAX_SPARK) sparkLayer.list.shift();
      const d = randSphereDir(rng);
      const spd = rand(11.0, 24.0) * sc;
      sparkLayer.list.push({
        x: cx + d[0] * 0.25 * sc,
        y: cy + (isWater ? Math.abs(d[1]) : d[1]) * 0.25 * sc,
        z: cz + d[2] * 0.25 * sc,
        vx: d[0] * spd,
        vy: isWater ? (Math.abs(d[1]) * 0.78 + 0.22) * spd : (d[1] * 0.85 + 0.15) * spd,
        vz: d[2] * spd,
        drag: isWater ? rand(3.2, 5.2) : rand(6.0, 9.0),
        buoy: isWater ? -11.5 : 0.4,
        curl: isWater ? 0.3 : 1.2,
        cx, cz,
        size0: rand(0.11, 0.19) * sc,
        size1: isWater ? rand(0.06, 0.11) * sc : rand(0.03, 0.06) * sc,
        rot: rand(0, TAU),
        rotV: 0,
        stretch: isWater ? 0.28 : 0.22,
        age: 0,
        life: isWater ? rand(0.34, 0.54) : rand(0.28, 0.44),
        kind: 0,
        palId,
        seed: rng(),
        alpha,
        glow,
      });
    }
    // Tier B: 20 Orbiting / Rising Off-Center Embers (or Falling Ballistic Droplets + 4-Pt Diamond Glints for water — NEVER floating blue dots!)
    for (let i = 0; i < 20; i++) {
      if (sparkLayer.list.length >= MAX_SPARK) sparkLayer.list.shift();
      const d = randSphereDir(rng);
      if (isWater) {
        const fastDrop = i < 10;
        const spd = (fastDrop ? rand(5.2, 9.6) : rand(3.0, 6.2)) * sc;
        sparkLayer.list.push({
          x: cx + d[0] * 0.40 * sc,
          y: cy + Math.abs(d[1]) * 0.36 * sc,
          z: cz + d[2] * 0.40 * sc,
          vx: d[0] * spd,
          vy: (Math.abs(d[1]) * 0.72 + (fastDrop ? 0.28 : 0.18)) * spd,
          vz: d[2] * spd,
          drag: fastDrop ? 0.45 : rand(1.8, 2.8),
          buoy: fastDrop ? -13.5 : rand(-1.6, -0.5),
          curl: fastDrop ? 0.25 : rand(0.6, 1.4),
          cx, cz,
          size0: (fastDrop ? rand(0.065, 0.105) : rand(0.09, 0.15)) * sc,
          size1: (fastDrop ? rand(0.03, 0.055) : rand(0.05, 0.10)) * sc,
          rot: rand(0, TAU),
          rotV: fastDrop ? 0 : rand(-2.6, 2.6),
          stretch: fastDrop ? 0.30 : 0.0,
          age: fastDrop ? -rand(0.01, 0.05) : -rand(0.02, 0.10),
          life: fastDrop ? rand(0.36, 0.62) : rand(0.55, 0.88),
          kind: fastDrop ? 0 : 2,
          palId,
          seed: rng(),
          alpha,
          glow,
        });
      } else {
        const spd = rand(2.4, 5.8) * sc;
        sparkLayer.list.push({
          x: cx + d[0] * 0.45 * sc,
          y: cy + d[1] * 0.40 * sc,
          z: cz + d[2] * 0.45 * sc,
          vx: d[0] * spd,
          vy: (d[1] * 0.55 + 0.45) * spd,
          vz: d[2] * spd,
          drag: rand(1.4, 2.4),
          buoy: rand(1.6, 2.8),
          curl: rand(1.8, 2.8),
          cx, cz,
          size0: rand(0.18, 0.29) * sc,
          size1: rand(0.05, 0.11) * sc,
          rot: rand(0, TAU),
          rotV: rand(-2.2, 2.2),
          stretch: 0.0,
          age: -rand(0.04, 0.14),
          life: rand(0.95, 1.32),
          kind: 1,
          palId,
          seed: rng(),
          alpha,
          glow,
        });
      }
    }
    // Tier C: 18 Non-Circular Flickering Specs (or Sunlit Hydro-Mist Glints for water)
    for (let i = 0; i < 18; i++) {
      if (sparkLayer.list.length >= MAX_SPARK) sparkLayer.list.shift();
      const d = randSphereDir(rng);
      const spd = rand(4.5, 9.5) * sc;
      sparkLayer.list.push({
        x: cx + d[0] * 0.35 * sc,
        y: cy + (isWater ? Math.abs(d[1]) : d[1]) * 0.35 * sc,
        z: cz + d[2] * 0.35 * sc,
        vx: d[0] * spd,
        vy: isWater ? (Math.abs(d[1]) * 0.68 + 0.20) * spd : (d[1] * 0.70 + 0.28) * spd,
        vz: d[2] * spd,
        drag: isWater ? rand(2.6, 4.0) : rand(2.2, 3.6),
        buoy: isWater ? rand(-5.0, -2.5) : rand(0.6, 1.4),
        curl: isWater ? rand(0.5, 1.1) : rand(0.9, 1.7),
        cx, cz,
        size0: rand(0.12, 0.24) * sc,
        size1: rand(0.05, 0.13) * sc,
        rot: rand(0, TAU),
        rotV: rand(-3.5, 3.5),
        stretch: 0.0,
        age: -rand(0.02, 0.10),
        life: isWater ? rand(0.42, 0.72) : rand(0.55, 0.98),
        kind: 2,
        palId,
        seed: rng(),
        alpha,
        glow,
      });
    }
  }

  // ---- Per-Frame Update ----
  function update(dt) {
    const stepDt = Math.min(Math.max(dt || 0, 0), 0.1);
    uT.value += stepDt;

    // 1. Smoke layer
    {
      const list = smokeLayer.list;
      let n = 0;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.age += stepDt;
        if (p.age < 0) continue;
        if (p.age >= p.life) { list.splice(i, 1); continue; }

        const damp = Math.exp(-p.drag * stepDt);
        p.vx *= damp;
        p.vy = p.vy * damp + p.buoy * stepDt;
        p.vz *= damp;
        p.x += p.vx * stepDt;
        p.y += p.vy * stepDt;
        p.z += p.vz * stepDt;
        p.rot += p.rotV * stepDt;

        const u = clamp(p.age / p.life, 0, 1);
        const grow = 1 - Math.pow(1 - u, 3.4);
        const sz = mix(p.size0, p.size1, grow);
        const groundY = heightAt(p.x, p.z);
        const minY = groundY + sz * 0.24;
        if (p.y < minY) p.y = minY;

        const o = n * 4;
        smokeLayer.posBuf[o] = p.x;
        smokeLayer.posBuf[o + 1] = p.y;
        smokeLayer.posBuf[o + 2] = p.z;
        smokeLayer.posBuf[o + 3] = sz;
        smokeLayer.stBuf[o] = u;
        smokeLayer.stBuf[o + 1] = p.kind;
        smokeLayer.stBuf[o + 2] = p.palId;
        smokeLayer.stBuf[o + 3] = p.rot;
        smokeLayer.metaBuf[o] = p.seed;
        smokeLayer.metaBuf[o + 1] = p.alpha;
        smokeLayer.metaBuf[o + 2] = p.heat;
        smokeLayer.metaBuf[o + 3] = groundY;
        n++;
      }
      smokeLayer.geo.instanceCount = n;
      smokeLayer.mesh.visible = n > 0;
      if (n > 0) {
        smokeLayer.posAttr.needsUpdate = true;
        smokeLayer.stAttr.needsUpdate = true;
        smokeLayer.metaAttr.needsUpdate = true;
      }
    }

    // 2. Fire layer
    {
      const list = fireLayer.list;
      let n = 0;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.age += stepDt;
        if (p.age < 0) continue;
        if (p.age >= p.life) { list.splice(i, 1); continue; }

        const damp = Math.exp(-p.drag * stepDt);
        p.vx *= damp;
        p.vy = p.vy * damp + p.buoy * stepDt;
        p.vz *= damp;
        p.x += p.vx * stepDt;
        p.y += p.vy * stepDt;
        p.z += p.vz * stepDt;
        p.rot += p.rotV * stepDt;

        const u = clamp(p.age / p.life, 0, 1);
        const grow = 1 - Math.pow(1 - u, 3.2);
        const sz = mix(p.size0, p.size1, grow);
        const groundY = heightAt(p.x, p.z);
        const minY = groundY + sz * 0.16;
        if (p.y < minY) p.y = minY;

        const o = n * 4;
        fireLayer.posBuf[o] = p.x;
        fireLayer.posBuf[o + 1] = p.y;
        fireLayer.posBuf[o + 2] = p.z;
        fireLayer.posBuf[o + 3] = sz;
        fireLayer.velBuf[o] = p.vx;
        fireLayer.velBuf[o + 1] = p.vy;
        fireLayer.velBuf[o + 2] = p.vz;
        fireLayer.velBuf[o + 3] = p.rot;
        fireLayer.stBuf[o] = u;
        fireLayer.stBuf[o + 1] = p.kind;
        fireLayer.stBuf[o + 2] = p.palId;
        fireLayer.stBuf[o + 3] = p.stretch;
        fireLayer.metaBuf[o] = p.seed;
        fireLayer.metaBuf[o + 1] = p.alpha;
        fireLayer.metaBuf[o + 2] = p.glow;
        fireLayer.metaBuf[o + 3] = groundY;
        n++;
      }
      fireLayer.geo.instanceCount = n;
      fireLayer.mesh.visible = n > 0;
      if (n > 0) {
        fireLayer.posAttr.needsUpdate = true;
        fireLayer.velAttr.needsUpdate = true;
        fireLayer.stAttr.needsUpdate = true;
        fireLayer.metaAttr.needsUpdate = true;
      }
    }

    // 3. Wind arcs layer
    {
      let n = 0;
      for (let i = windList.length - 1; i >= 0; i--) {
        const w = windList[i];
        w.age += stepDt;
        if (w.age < 0) continue;
        if (w.age >= w.life) { windList.splice(i, 1); continue; }

        w.roll += w.rollV * stepDt;
        const u = clamp(w.age / w.life, 0, 1);
        const r = mix(w.r0, w.r1, easeOutQuad(u));

        const o = n * 4;
        windPosBuf[o] = w.x;
        windPosBuf[o + 1] = w.y;
        windPosBuf[o + 2] = w.z;
        windPosBuf[o + 3] = r;
        windQuatBuf[o] = w.qx;
        windQuatBuf[o + 1] = w.qy;
        windQuatBuf[o + 2] = w.qz;
        windQuatBuf[o + 3] = w.qw;
        windStBuf[o] = u;
        windStBuf[o + 1] = w.kind;
        windStBuf[o + 2] = w.palId;
        windStBuf[o + 3] = w.roll;
        windMetaBuf[o] = w.seed;
        windMetaBuf[o + 1] = w.alpha;
        windMetaBuf[o + 2] = w.wScale;
        windMetaBuf[o + 3] = heightAt(w.x, w.z);
        n++;
      }
      windGeo.instanceCount = n;
      windMesh.visible = n > 0;
      if (n > 0) {
        windPosAttr.needsUpdate = true;
        windQuatAttr.needsUpdate = true;
        windStAttr.needsUpdate = true;
        windMetaAttr.needsUpdate = true;
      }
    }

    // 4. Translucent Shockwave Bubble Shell
    {
      let n = 0;
      for (let i = shellList.length - 1; i >= 0; i--) {
        const s = shellList[i];
        s.age += stepDt;
        if (s.age >= s.life) { shellList.splice(i, 1); continue; }

        const u = clamp(s.age / s.life, 0, 1);
        const rad = mix(s.r0, s.r1, easeOutExpo(u));
        tmpMat4.makeScale(rad, rad * 0.94, rad);
        tmpMat4.setPosition(s.x, Math.max(heightAt(s.x, s.z) + rad * 0.18, s.y), s.z);
        shellMesh.setMatrixAt(n, tmpMat4);

        const o = n * 4;
        shellStBuf[o] = u;
        shellStBuf[o + 1] = s.alpha;
        shellStBuf[o + 2] = s.palId;
        shellStBuf[o + 3] = s.seed;
        n++;
      }
      shellMesh.count = n;
      shellMesh.visible = n > 0;
      if (n > 0) {
        shellMesh.instanceMatrix.needsUpdate = true;
        shellStAttr.needsUpdate = true;
      }
    }

    // 5. Flash / Glow / Flare layer
    {
      const list = flashLayer.list;
      let n = 0;
      for (let i = list.length - 1; i >= 0; i--) {
        const f = list[i];
        f.age += stepDt;
        if (f.age < 0) continue;
        if (f.age >= f.life) { list.splice(i, 1); continue; }

        f.rot += f.rotV * stepDt;
        const u = clamp(f.age / f.life, 0, 1);
        const sz = mix(f.size0, f.size1, easeOutQuad(u));

        const o = n * 4;
        flashLayer.posBuf[o] = f.x;
        flashLayer.posBuf[o + 1] = f.y;
        flashLayer.posBuf[o + 2] = f.z;
        flashLayer.posBuf[o + 3] = sz;
        flashLayer.stBuf[o] = u;
        flashLayer.stBuf[o + 1] = f.kind;
        flashLayer.stBuf[o + 2] = f.palId;
        flashLayer.stBuf[o + 3] = f.rot;
        flashLayer.metaBuf[o] = f.seed;
        flashLayer.metaBuf[o + 1] = f.alpha;
        flashLayer.metaBuf[o + 2] = f.glow;
        flashLayer.metaBuf[o + 3] = 0;
        n++;
      }
      flashLayer.geo.instanceCount = n;
      flashLayer.mesh.visible = n > 0;
      if (n > 0) {
        flashLayer.posAttr.needsUpdate = true;
        flashLayer.stAttr.needsUpdate = true;
        flashLayer.metaAttr.needsUpdate = true;
      }
    }

    // 6. Spark / Ember layer
    {
      const list = sparkLayer.list;
      let n = 0;
      for (let i = list.length - 1; i >= 0; i--) {
        const s = list[i];
        s.age += stepDt;
        if (s.age < 0) continue;
        if (s.age >= s.life) { list.splice(i, 1); continue; }

        // Helical curl for orbiting/rising embers
        const dx = s.x - s.cx, dz = s.z - s.cz;
        const d = Math.hypot(dx, dz) + 0.35;
        const sx = (-dz / d) * s.curl;
        const szCurl = (dx / d) * s.curl;

        const damp = Math.exp(-s.drag * stepDt);
        s.vx = s.vx * damp + sx * stepDt;
        s.vy = s.vy * damp + s.buoy * stepDt;
        s.vz = s.vz * damp + szCurl * stepDt;

        s.x += s.vx * stepDt;
        s.y += s.vy * stepDt;
        s.z += s.vz * stepDt;
        s.rot += s.rotV * stepDt;

        const minY = heightAt(s.x, s.z) + 0.04;
        if (s.y < minY) {
          s.y = minY;
          s.vy = s.palId === PAL_ID.water ? Math.abs(s.vy) * 0.12 : Math.abs(s.vy) * 0.3 + 0.2;
        }

        const u = clamp(s.age / s.life, 0, 1);
        const sz = mix(s.size0, s.size1, u);

        const o = n * 4;
        sparkLayer.posBuf[o] = s.x;
        sparkLayer.posBuf[o + 1] = s.y;
        sparkLayer.posBuf[o + 2] = s.z;
        sparkLayer.posBuf[o + 3] = sz;
        sparkLayer.velBuf[o] = s.vx;
        sparkLayer.velBuf[o + 1] = s.vy;
        sparkLayer.velBuf[o + 2] = s.vz;
        sparkLayer.velBuf[o + 3] = s.rot;
        sparkLayer.stBuf[o] = u;
        sparkLayer.stBuf[o + 1] = s.kind;
        sparkLayer.stBuf[o + 2] = s.palId;
        sparkLayer.stBuf[o + 3] = s.stretch;
        sparkLayer.metaBuf[o] = s.seed;
        sparkLayer.metaBuf[o + 1] = s.alpha;
        sparkLayer.metaBuf[o + 2] = s.glow;
        sparkLayer.metaBuf[o + 3] = 0;
        n++;
      }
      sparkLayer.geo.instanceCount = n;
      sparkLayer.mesh.visible = n > 0;
      if (n > 0) {
        sparkLayer.posAttr.needsUpdate = true;
        sparkLayer.velAttr.needsUpdate = true;
        sparkLayer.stAttr.needsUpdate = true;
        sparkLayer.metaAttr.needsUpdate = true;
      }
    }
  }

  function setFog({ colour, density } = {}) {
    if (colour !== undefined) {
      if (colour.isColor) fogColor.copy(colour);
      else if (Array.isArray(colour)) fogColor.setRGB(colour[0], colour[1], colour[2]);
      else if (colour.isVector3) fogColor.setRGB(colour.x, colour.y, colour.z);
      else fogColor.set(colour);
      uFog.value.set(fogColor.r, fogColor.g, fogColor.b);
    }
    if (density !== undefined) uFogD.value = density;
  }

  function clear() {
    smokeLayer.list.length = 0; smokeLayer.geo.instanceCount = 0; smokeLayer.mesh.visible = false;
    fireLayer.list.length = 0;  fireLayer.geo.instanceCount = 0;  fireLayer.mesh.visible = false;
    windList.length = 0;        windGeo.instanceCount = 0;        windMesh.visible = false;
    shellList.length = 0;       shellMesh.count = 0;              shellMesh.visible = false;
    flashLayer.list.length = 0; flashLayer.geo.instanceCount = 0; flashLayer.mesh.visible = false;
    sparkLayer.list.length = 0; sparkLayer.geo.instanceCount = 0; sparkLayer.mesh.visible = false;
  }

  function isActive() {
    return (
      smokeLayer.list.length > 0
      || fireLayer.list.length > 0
      || windList.length > 0
      || shellList.length > 0
      || flashLayer.list.length > 0
      || sparkLayer.list.length > 0
    );
  }

  function warm(renderer, targetScene = null, targetCam = null) {
    if (!renderer) return;
    const cam = targetCam || new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    if (!targetCam) { cam.position.set(0, 1, 5); cam.lookAt(0, 0, 0); }

    const prev = [
      [smokeLayer.mesh, smokeLayer.mesh.visible, smokeLayer.geo.instanceCount],
      [fireLayer.mesh, fireLayer.mesh.visible, fireLayer.geo.instanceCount],
      [windMesh, windMesh.visible, windGeo.instanceCount],
      [shellMesh, shellMesh.visible, shellMesh.count],
      [flashLayer.mesh, flashLayer.mesh.visible, flashLayer.geo.instanceCount],
      [sparkLayer.mesh, sparkLayer.mesh.visible, sparkLayer.geo.instanceCount],
    ];

    smokeLayer.geo.instanceCount = 1; smokeLayer.mesh.visible = true;
    fireLayer.geo.instanceCount = 1;  fireLayer.mesh.visible = true;
    windGeo.instanceCount = 1;        windMesh.visible = true;
    shellMesh.count = 1;              shellMesh.visible = true;
    flashLayer.geo.instanceCount = 1; flashLayer.mesh.visible = true;
    sparkLayer.geo.instanceCount = 1; sparkLayer.mesh.visible = true;

    renderer.compile(targetScene || object, cam);

    smokeLayer.geo.instanceCount = prev[0][2]; smokeLayer.mesh.visible = prev[0][1];
    fireLayer.geo.instanceCount = prev[1][2];  fireLayer.mesh.visible = prev[1][1];
    windGeo.instanceCount = prev[2][2];        windMesh.visible = prev[2][1];
    shellMesh.count = prev[3][2];              shellMesh.visible = prev[3][1];
    flashLayer.geo.instanceCount = prev[4][2]; flashLayer.mesh.visible = prev[4][1];
    sparkLayer.geo.instanceCount = prev[5][2]; sparkLayer.mesh.visible = prev[5][1];
  }

  return {
    object,
    burst,
    update,
    setFog,
    clear,
    isActive,
    warm,
  };
}
