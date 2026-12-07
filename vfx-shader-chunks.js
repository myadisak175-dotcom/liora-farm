/* ==========================================================================
   vfx-shader-chunks.js  —  Shared GLSL Surface & Math Building Blocks for VFX
   (6 Dec 2026: shared shader chunks created alongside the unified magic circle
    `vfx-magic-circle.js` so every VFX module shares one consistent, mobile-GPU-
    safe vocabulary for noise, directional dissolve/erosion, soft depth/ground
    edges, Fresnel rims, premultiplied fog, and no-bloom-safe luminous output.)

   One job: export pure GLSL snippet strings and the shared premultiplied-alpha
   blend preset (`VFX_PREMUL_BLEND`). Zero WebGL state, zero allocations.

   Usage:
     import {
       VFX_NOISE_GLSL,
       VFX_DISSOLVE_GLSL,
       VFX_EDGE_GLSL,
       VFX_BASIS_GLSL,
       VFX_PREMUL_BLEND,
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
