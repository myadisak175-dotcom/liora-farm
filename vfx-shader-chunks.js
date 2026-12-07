/* ==========================================================================
   vfx-shader-chunks.js  —  Shared GLSL Surface Chunks & Master VFX Shader
   (6–7 Dec 2026: shared GLSL building blocks + Master VFX Material factory so
    every VFX module & shape uses one consistent, mobile-GPU-safe vocabulary
    for palettes, UV distortion, directional dissolve, soft depth/ground edges,
    Fresnel rims, painted SDR ink contrast, premultiplied fog, and no-bloom-
    safe luminous output.)

   One job: export pure GLSL snippet strings, canonical palettes (`VFX_PALETTES`),
   the premultiplied blend preset (`VFX_PREMUL_BLEND`), and the 1-call Master
   VFX Material factory (`createVfxMasterMaterial`).

   Usage:
     import {
       VFX_NOISE_GLSL,
       VFX_DISSOLVE_GLSL,
       VFX_EDGE_GLSL,
       VFX_BASIS_GLSL,
       VFX_MASTER_SURFACE_GLSL,
       VFX_PREMUL_BLEND,
       VFX_PALETTES,
       createVfxMasterMaterial,
     } from './vfx-shader-chunks.js';

   Every GLSL helper is mobile-safe (iPhone Safari + Android WebGL2):
     - Trigonometric-free Dave Hoskins hash (`vfxHash21`) — zero banding on 16-bit
       mediump/highp mobile GPUs.
     - Clamped positive bases in every `pow()`, non-zero denominators, and floored
       `fwidth()` in `vfxLineAA()` so no black hairlines or NaN pixels occur.
   ========================================================================== */
import * as THREE from 'three';

/** Shared premultiplied-alpha Three.js ShaderMaterial blend preset.
 *  Lets one draw call mix SDR contrast backing (high alpha cover) with additive-
 *  like optical glow (low alpha cover) cleanly on Dark, Light, and Grass stages,
 *  both with and without UnrealBloomPass. */
export const VFX_PREMUL_BLEND = Object.freeze({
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendEquation: THREE.AddEquation,
});

/** Canonical element palettes tuned to the game's painted colours (crisp with
 *  Bloom OFF in SDR, clean selective HDR peak when Bloom is ON). */
export const VFX_PALETTES = Object.freeze({
  solar: Object.freeze({
    core: [1.34, 1.24, 0.98],
    primary: [1.22, 0.58, 0.14],
    secondary: [1.04, 0.20, 0.10],
    deep: [0.24, 0.042, 0.032],
  }),
  frost: Object.freeze({
    core: [1.26, 1.38, 1.48],
    primary: [0.26, 0.80, 1.30],
    secondary: [0.38, 0.48, 1.22],
    deep: [0.05, 0.12, 0.34],
  }),
  water: Object.freeze({
    core: [1.24, 1.40, 1.42],
    primary: [0.08, 0.78, 0.88],
    secondary: [0.04, 0.44, 0.68],
    deep: [0.015, 0.16, 0.30],
  }),
  arcane: Object.freeze({
    core: [1.32, 1.22, 1.44],
    primary: [0.76, 0.34, 1.30],
    secondary: [0.98, 0.24, 0.78],
    deep: [0.16, 0.04, 0.28],
  }),
  wind: Object.freeze({
    core: [1.24, 1.42, 1.30],
    primary: [0.22, 0.92, 0.66],
    secondary: [0.10, 0.60, 0.52],
    deep: [0.03, 0.20, 0.18],
  }),
  parry: Object.freeze({
    core: [1.30, 1.38, 1.46],
    primary: [0.34, 0.86, 1.18],
    secondary: [0.68, 0.48, 1.22],
    deep: [0.06, 0.16, 0.34],
  }),
});

/** Shared 2D rotation and orthonormal basis from direction (vertex + fragment safe). */
export const VFX_BASIS_GLSL = /* glsl */`
vec2 vfxRot2(vec2 p, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}
void vfxBasisFromDir(vec3 dir, out vec3 right, out vec3 up) {
  vec3 fwd = normalize(dir + vec3(0.0, 0.0, 1e-5));
  vec3 ref = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  right = normalize(cross(ref, fwd));
  up = cross(fwd, right);
}
`;

/** Shared trigonometric-free hash, smooth value noise, 3-octave FBM, and Voronoi. */
export const VFX_NOISE_GLSL = /* glsl */`
float vfxHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
vec2 vfxHash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float vfxNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(vfxHash21(i), vfxHash21(i + vec2(1.0, 0.0)), u.x),
    mix(vfxHash21(i + vec2(0.0, 1.0)), vfxHash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float vfxFbm3(vec2 p) {
  float v = 0.56 * vfxNoise2(p);
  v += 0.29 * vfxNoise2(p * 2.07 + vec2(3.7, -2.1));
  v += 0.15 * vfxNoise2(p * 4.19 - vec2(1.9, 4.3));
  return v;
}
float vfxVoronoi(vec2 p) {
  vec2 n = floor(p), f = fract(p);
  float md = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = vfxHash22(n + g);
      vec2 r = g + o - f;
      md = min(md, dot(r, r));
    }
  }
  return sqrt(md);
}
`;

/** Shared masked directional erosion + sizzling hot dissolve seam. */
export const VFX_DISSOLVE_GLSL = /* glsl */`
// Crisp noise-driven erosion: mask in [0..1], noiseVal in [0..1], progress in [0..1].
float vfxErode(float mask, float noiseVal, float progress, float edgeSoft) {
  float field = mask * (0.52 + 0.48 * noiseVal);
  float cut = progress * (1.0 + edgeSoft);
  return smoothstep(cut - edgeSoft, cut + edgeSoft * 0.35, field);
}
// Bright rim seam right along the active erosion frontier (returns 0..1).
float vfxErodeEdge(float mask, float noiseVal, float progress, float bandWidth) {
  float field = mask * (0.52 + 0.48 * noiseVal);
  float cut = progress * (1.0 + bandWidth);
  float d = abs(field - cut);
  return (1.0 - smoothstep(0.0, max(0.01, bandWidth), d))
       * smoothstep(0.02, 0.14, progress)
       * (1.0 - smoothstep(0.88, 1.0, progress));
}
`;

/** Shared fragment-stage soft edges: phone-safe AA line, Fresnel, 0.5x Soft Particles
 *  DepthFade, ground feather, premul fog, and no-bloom-safe premultiplied combiner. */
export const VFX_EDGE_GLSL = /* glsl */`
// Phone-GPU-safe antialiased SDF line (fragment only; call outside divergent branches!).
float vfxLineAA(float d, float width) {
  float fw = max(fwidth(d) * 1.25, 0.0025);
  return 1.0 - smoothstep(width * 0.5, width * 0.5 + fw, abs(d));
}
float vfxFresnel(vec3 n, vec3 v, float power) {
  float ndv = clamp(abs(dot(normalize(n), normalize(v))), 0.0, 1.0);
  return pow(max(1e-4, 1.0 - ndv), max(0.01, power));
}
float vfxLinearDepth(float rawDepth, float nearP, float farP) {
  float z = rawDepth * 2.0 - 1.0;
  return (2.0 * nearP * farP) / max(1e-4, farP + nearP - z * (farP - nearP));
}
float vfxSoftDepth(sampler2D depthTex, vec2 fragCoord, vec2 res, float viewZ, float nearP, float farP, float fadeScale) {
  float rawD = texture2D(depthTex, fragCoord / max(res, vec2(1.0))).r;
  if (rawD >= 0.9999) return 1.0;
  float sd = vfxLinearDepth(rawD, nearP, farP);
  return clamp((sd - viewZ) * fadeScale, 0.0, 1.0);
}
float vfxGroundFeather(float worldY, float floorY, float height) {
  return smoothstep(floorY - 0.02, floorY + max(0.04, height), worldY);
}
vec3 vfxFogPremul(vec3 preCol, float alpha, vec3 fogCol, float fogDensity, float dist) {
  float fd = fogDensity * dist;
  float fogF = clamp(1.0 - exp(-(fd * fd)), 0.0, 1.0);
  return mix(preCol, fogCol * alpha, fogF);
}
// Premultiplied combiner that reads vividly BOTH with Bloom OFF (real game) and Bloom ON:
//   - backCol * backA: subtle SDR contrast under bright floors / daytime grass
//   - lineCol * lineA: crisp high-cover core lines (never washes out without bloom)
//   - glowCol * glow:  optical outer halo with gentle cover (luminous even with bloom off)
vec4 vfxPremulLuminous(vec3 backCol, float backA, vec3 coreCol, vec3 mainCol, float line, vec3 deepCol, float glow, float dayCover) {
  float lineA = clamp(line, 0.0, 1.0);
  vec3 lineCol = mix(mainCol, coreCol, smoothstep(0.32, 0.86, lineA));
  vec3 col = backCol * backA + lineCol * lineA + deepCol * glow;
  float a = clamp(backA + lineA * 0.94 + clamp(glow, 0.0, 1.0) * (0.16 + 0.16 * dayCover), 0.0, 0.98);
  return vec4(col, a);
}
`;

/**
 * Shared Master VFX Surface Evaluator (requires VFX_NOISE_GLSL + VFX_DISSOLVE_GLSL).
 * Computes domain-warped painted flow, directional noise dissolve + glowing seam,
 * painted SDR rim ink contrast, Fresnel highlight, and selective HDR glow in ONE
 * premultiplied RGBA output (looks crisp both with Bloom OFF and Bloom ON).
 */
export const VFX_MASTER_SURFACE_GLSL = /* glsl */`
vec4 vfxMasterSurface(
  vec2 uv,
  float shapeMask,
  float coreHeat,
  float time,
  vec2 flowSpeed,
  vec2 noiseScale,
  float distortAmt,
  float dissolveU,
  float dissolveEdge,
  float opacity,
  float glowGain,
  float rimInkAmt,
  float fresnelAmt,
  vec3 cCore,
  vec3 cPri,
  vec3 cSec,
  vec3 cDeep
) {
  vec2 fUv = uv * noiseScale + flowSpeed * time;
  vec2 warp = vec2(
    vfxFbm3(fUv) - 0.5,
    vfxFbm3(fUv + vec2(3.7, -2.3)) - 0.5
  );
  float paintA = vfxFbm3(fUv * 1.25 + warp * (distortAmt * 3.8));
  float paintB = vfxFbm3(fUv * 2.15 - warp * (distortAmt * 2.4) + vec2(5.1, 1.7));
  float noiseVal = paintA * 0.65 + paintB * 0.35;

  float eroded = vfxErode(shapeMask, noiseVal, clamp(dissolveU, 0.0, 1.0), max(0.04, dissolveEdge));
  float seam = vfxErodeEdge(shapeMask, noiseVal, clamp(dissolveU, 0.0, 1.0), max(0.05, dissolveEdge * 1.15));
  // Soft painterly brush density: lets outer & trailing areas feather into wispy strokes even when dissolve == 0!
  float brushAlpha = smoothstep(0.06, 0.74, shapeMask * (0.46 + 0.76 * noiseVal) + coreHeat * shapeMask * 0.42);
  float a = clamp(brushAlpha * eroded * opacity, 0.0, 0.94);
  if (a <= 0.006) return vec4(0.0);

  // Painterly colour ramp: deep ink rim -> secondary brush body -> primary -> hot core
  float heat = clamp(coreHeat * 0.68 + paintA * 0.28 + fresnelAmt * 0.28 + seam * 0.52, 0.0, 1.0);
  vec3 col = mix(cSec, cPri, smoothstep(0.16, 0.64, heat));
  // Gentle painted SDR contrast near mid-outer brush strokes so bright daylight scenes stay crisp with Bloom OFF
  float outerInk = (1.0 - smoothstep(0.16, 0.64, heat)) * smoothstep(0.08, 0.42, a) * rimInkAmt * 0.55;
  col = mix(col, cDeep, clamp(outerInk, 0.0, 0.58));
  // Luminous inner highlight & dissolve frontier seam
  float hotMask = clamp(smoothstep(0.62, 0.96, coreHeat * 0.92 + seam * 0.65 + fresnelAmt * 0.30), 0.0, 1.0);
  col = mix(col, cCore * (0.94 + 0.30 * glowGain), hotMask);

  vec3 preCol = min(col * a * (0.96 + 0.22 * glowGain), vec3(1.60));
  return vec4(preCol, a);
}
`;

function resolvePalette(palette) {
  if (typeof palette === 'string' && VFX_PALETTES[palette]) return VFX_PALETTES[palette];
  if (palette && palette.core && palette.primary) {
    return {
      core: palette.core,
      primary: palette.primary,
      secondary: palette.secondary || palette.primary,
      deep: palette.deep || [0.12, 0.05, 0.08],
    };
  }
  return VFX_PALETTES.solar;
}

const MASTER_VS = /* glsl */`
varying vec2 vUv;
varying vec3 vNorm, vView;
varying float vDist, vViewZ;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNorm = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - wp.xyz);
  vec4 mv = viewMatrix * wp;
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const MASTER_FS = /* glsl */`
uniform vec3 uCore, uPri, uSec, uDeep, uFog;
uniform vec2 uFlowSpeed, uNoiseScale, uRes;
uniform vec3 uSoftEdge;   // x: u-edge feather, y: v-head feather, z: v-tail feather
uniform float uTime, uDistort, uDissolve, uDissolveEdge, uOpacity, uGlow;
uniform float uFresnelPow, uFresnelGain, uRimInk, uFogD;
uniform sampler2D uDepthTex;
uniform float uHasDepth, uNear, uFar;
varying vec2 vUv;
varying vec3 vNorm, vView;
varying float vDist, vViewZ;
${VFX_NOISE_GLSL}
${VFX_DISSOLVE_GLSL}
${VFX_EDGE_GLSL}
${VFX_MASTER_SURFACE_GLSL}
void main() {
  float eu = uSoftEdge.x > 0.001
    ? smoothstep(0.0, uSoftEdge.x, vUv.x) * (1.0 - smoothstep(1.0 - uSoftEdge.x, 1.0, vUv.x))
    : 1.0;
  float evHead = uSoftEdge.y > 0.001 ? smoothstep(0.0, uSoftEdge.y, vUv.y) : 1.0;
  float evTail = uSoftEdge.z > 0.001 ? (1.0 - smoothstep(1.0 - uSoftEdge.z, 1.0, vUv.y)) : 1.0;
  float mask = eu * evHead * evTail;
  if (mask <= 0.004) discard;

  float fres = vfxFresnel(vNorm, vView, uFresnelPow) * uFresnelGain;
  float coreHeat = clamp(mask * 0.72 + (1.0 - abs(vUv.x * 2.0 - 1.0)) * 0.28, 0.0, 1.0);
  vec4 surf = vfxMasterSurface(
    vUv, mask, coreHeat, uTime, uFlowSpeed, uNoiseScale,
    uDistort, uDissolve, uDissolveEdge, uOpacity, uGlow, uRimInk, fres,
    uCore, uPri, uSec, uDeep
  );
  if (surf.a <= 0.006) discard;
  if (uHasDepth > 0.5) {
    float df = vfxSoftDepth(uDepthTex, gl_FragCoord.xy, uRes, vViewZ, uNear, uFar, 1.35);
    surf *= df;
    if (surf.a <= 0.006) discard;
  }
  surf.rgb = vfxFogPremul(surf.rgb, surf.a, uFog, uFogD, vDist);
  gl_FragColor = surf;
}`;

/**
 * Create a unified Master VFX ShaderMaterial driven by one parameter object:
 * palette (or custom colours), flowSpeed, noiseScale, distortStrength, dissolve,
 * dissolveEdge, opacity, glow, fresnelPower, fresnelGain, rimInk, softEdge, fog.
 */
export function createVfxMasterMaterial({
  palette = 'solar',
  flowSpeed = [0.0, -2.4],
  noiseScale = [3.5, 4.5],
  distortStrength = 0.28,
  dissolve = 0.0,
  dissolveEdge = 0.14,
  opacity = 0.90,
  glow = 1.0,
  fresnelPower = 1.9,
  fresnelGain = 0.42,
  rimInk = 0.52,
  softEdge = [0.14, 0.16, 0.20],
  fog = { colour: [0.80, 0.86, 0.92], density: 0.0045 },
  side = THREE.DoubleSide,
} = {}) {
  const pal = resolvePalette(palette);
  const fc = fog && fog.colour !== undefined
    ? (fog.colour.isColor ? fog.colour.clone() : (Array.isArray(fog.colour) ? new THREE.Color(...fog.colour) : new THREE.Color(fog.colour)))
    : new THREE.Color(0.80, 0.86, 0.92);

  const uniforms = {
    uCore: { value: new THREE.Vector3(...pal.core) },
    uPri: { value: new THREE.Vector3(...pal.primary) },
    uSec: { value: new THREE.Vector3(...pal.secondary) },
    uDeep: { value: new THREE.Vector3(...pal.deep) },
    uFog: { value: fc },
    uFogD: { value: fog?.density ?? 0.0045 },
    uFlowSpeed: { value: new THREE.Vector2(flowSpeed[0] ?? 0, flowSpeed[1] ?? -2.4) },
    uNoiseScale: { value: new THREE.Vector2(noiseScale[0] ?? 3.5, noiseScale[1] ?? 4.5) },
    uSoftEdge: { value: new THREE.Vector3(softEdge[0] ?? 0.14, softEdge[1] ?? 0.16, softEdge[2] ?? 0.20) },
    uTime: { value: 0 },
    uDistort: { value: distortStrength },
    uDissolve: { value: dissolve },
    uDissolveEdge: { value: dissolveEdge },
    uOpacity: { value: opacity },
    uGlow: { value: glow },
    uFresnelPow: { value: fresnelPower },
    uFresnelGain: { value: fresnelGain },
    uRimInk: { value: rimInk },
    uDepthTex: { value: null },
    uHasDepth: { value: 0.0 },
    uNear: { value: 0.15 },
    uFar: { value: 260.0 },
    uRes: { value: new THREE.Vector2(800, 600) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: MASTER_VS,
    fragmentShader: MASTER_FS,
    side,
    ...VFX_PREMUL_BLEND,
  });

  mat.setParams = (p = {}) => {
    if (p.palette !== undefined) {
      const next = resolvePalette(p.palette);
      uniforms.uCore.value.set(...next.core);
      uniforms.uPri.value.set(...next.primary);
      uniforms.uSec.value.set(...next.secondary);
      uniforms.uDeep.value.set(...next.deep);
    }
    if (p.flowSpeed) uniforms.uFlowSpeed.value.set(p.flowSpeed[0], p.flowSpeed[1]);
    if (p.noiseScale) uniforms.uNoiseScale.value.set(p.noiseScale[0], p.noiseScale[1]);
    if (p.softEdge) uniforms.uSoftEdge.value.set(p.softEdge[0], p.softEdge[1], p.softEdge[2]);
    if (p.distortStrength !== undefined) uniforms.uDistort.value = p.distortStrength;
    if (p.dissolve !== undefined) uniforms.uDissolve.value = p.dissolve;
    if (p.dissolveEdge !== undefined) uniforms.uDissolveEdge.value = p.dissolveEdge;
    if (p.opacity !== undefined) uniforms.uOpacity.value = p.opacity;
    if (p.glow !== undefined) uniforms.uGlow.value = p.glow;
    if (p.fresnelPower !== undefined) uniforms.uFresnelPow.value = p.fresnelPower;
    if (p.fresnelGain !== undefined) uniforms.uFresnelGain.value = p.fresnelGain;
    if (p.rimInk !== undefined) uniforms.uRimInk.value = p.rimInk;
    return mat;
  };
  mat.setTime = (t) => { uniforms.uTime.value = t; return mat; };
  mat.setFog = ({ colour, density } = {}) => {
    if (colour !== undefined) {
      if (colour.isColor) uniforms.uFog.value.copy(colour);
      else if (Array.isArray(colour)) uniforms.uFog.value.setRGB(colour[0], colour[1], colour[2]);
      else uniforms.uFog.value.set(colour);
    }
    if (density !== undefined) uniforms.uFogD.value = density;
    return mat;
  };
  mat.setDepth = (tex, near = 0.15, far = 260, w = 800, h = 600) => {
    uniforms.uDepthTex.value = tex || null;
    uniforms.uHasDepth.value = tex ? 1.0 : 0.0;
    uniforms.uNear.value = near;
    uniforms.uFar.value = far;
    uniforms.uRes.value.set(w, h);
    return mat;
  };
  return mat;
}
