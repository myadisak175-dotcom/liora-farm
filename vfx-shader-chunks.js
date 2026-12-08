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
       VFX_WATER_SURFACE_GLSL,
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
    core: [1.20, 1.38, 1.36],      // Crisp seafoam whitewater & wet specular peak
    primary: [0.04, 0.78, 0.76],   // Vibrant luminous emerald-turquoise body
    secondary: [0.018, 0.42, 0.50],// Deep jade-teal underwater current
    deep: [0.008, 0.14, 0.20],     // Dark emerald-abyss contour for bright floor & hill grass contrast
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

/** Shared masked & directional anime erosion + sizzling hot dissolve seam. */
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
// Directional Anime Erosion field: dirCoord (0 = erodes FIRST, 1 = erodes LAST),
// dirWeight (0 = pure noise/mask, 0.55 = strong directional sweep from tail -> head).
float vfxDirField(float mask, float dirCoord, float noiseVal, float dirWeight) {
  float spatial = mix(mask, clamp(dirCoord, 0.0, 1.0), clamp(dirWeight, 0.0, 0.85));
  return clamp(spatial * 0.56 + noiseVal * 0.58 * (0.35 + 0.65 * mask), 0.0, 1.0);
}
// Crisp cel-cut directional erosion: hardness (0 = soft wispy mist, 0.85 = sharp anime flame/water cutout holes!).
float vfxDirErode(float mask, float dirCoord, float noiseVal, float progress, float dirWeight, float hardness) {
  float p = clamp(progress, 0.0, 1.0);
  if (p <= 0.002) return 1.0;
  float field = vfxDirField(mask, dirCoord, noiseVal, dirWeight);
  float soft = mix(0.22, 0.026, clamp(hardness, 0.0, 1.0));
  float cut = p * (1.0 + soft * 1.4);
  return smoothstep(cut - soft, cut + soft * 0.25, field);
}
// Razor luminous burning seam right along the active directional erosion bite!
float vfxDirErodeSeam(float mask, float dirCoord, float noiseVal, float progress, float dirWeight, float hardness) {
  float p = clamp(progress, 0.0, 1.0);
  if (p <= 0.01 || p >= 0.995) return 0.0;
  float field = vfxDirField(mask, dirCoord, noiseVal, dirWeight);
  float soft = mix(0.22, 0.026, clamp(hardness, 0.0, 1.0));
  float cut = p * (1.0 + soft * 1.4);
  float band = mix(0.14, 0.062, clamp(hardness, 0.0, 1.0));
  float d = field - cut;
  // Bright edge sits strictly on the surviving side (d >= -soft*0.4) so cutouts stay razor-clean!
  float rim = smoothstep(-soft * 0.45, soft * 0.2, d) * (1.0 - smoothstep(0.0, band, max(0.0, d)));
  return rim * smoothstep(0.02, 0.12, p) * (1.0 - smoothstep(0.90, 1.0, p));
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
 * Computes Dual-Layer UV Scrolling (Layer 1 fast painted energy flow + Layer 2
 * slower counter/oblique cellular erosion & turbulence parallax), crisp directional
 * cel-cut anime erosion + glowing burning frontier seam, painted SDR rim ink contrast,
 * Fresnel highlight, and selective HDR glow in ONE premultiplied RGBA output.
 */
export const VFX_MASTER_SURFACE_GLSL = /* glsl */`
vec4 vfxMasterSurfaceDual(
  vec2 uv,
  float shapeMask,
  float coreHeat,
  float dirCoord,
  float dirWeight,
  float hardness,
  float time,
  vec2 flowSpeed1,
  vec2 noiseScale1,
  vec2 flowSpeed2,
  vec2 noiseScale2,
  float distortAmt,
  float dissolveU,
  float opacity,
  float glowGain,
  float rimInkAmt,
  float fresnelAmt,
  vec3 cCore,
  vec3 cPri,
  vec3 cSec,
  vec3 cDeep
) {
  // Layer 1: Fast primary painterly flow rushing along the shape
  vec2 fUv1 = uv * noiseScale1 + flowSpeed1 * time;
  // Layer 2: Independent slower/oblique counter-scrolling erosion & turbulence layer
  vec2 fUv2 = uv * noiseScale2 + flowSpeed2 * time;

  vec2 warp1 = vec2(
    vfxFbm3(fUv1) - 0.5,
    vfxFbm3(fUv1 + vec2(3.7, -2.3)) - 0.5
  );
  vec2 warp2 = vec2(
    vfxFbm3(fUv2 + vec2(1.9, 4.1)) - 0.5,
    vfxFbm3(fUv2 + vec2(-2.8, 1.3)) - 0.5
  );
  // Cross-coupled parallax: fast stream shears across slower counter-drifting pockets!
  float paintA = vfxFbm3(fUv1 * 1.22 + (warp1 * 0.72 + warp2 * 0.28) * (distortAmt * 3.9));
  float paintB = vfxFbm3(fUv2 * 1.38 - (warp1 * 0.35 - warp2 * 0.65) * (distortAmt * 2.8) + vec2(5.1, 1.7));
  // Cellular erosion pockets ride Layer 2 so fast energy visibly streams THROUGH tearing holes!
  float cellHole = 1.0 - smoothstep(0.16, 0.72, vfxVoronoi(fUv2 * 0.92 + (warp2 * 0.65 + warp1 * 0.35) * (distortAmt * 2.4)));
  float noiseVal = clamp(paintA * 0.34 + paintB * 0.34 + (1.0 - cellHole) * 0.38, 0.0, 1.0);

  float eroded = vfxDirErode(shapeMask, dirCoord, noiseVal, dissolveU, dirWeight, hardness);
  if (eroded <= 0.006) return vec4(0.0);
  float seam = vfxDirErodeSeam(shapeMask, dirCoord, noiseVal, dissolveU, dirWeight, hardness);

  // Dual-layer painterly brushwork density (fast streak + slower cross-body), sharpening cleanly on the active bite!
  float brushMix = paintA * 0.66 + paintB * 0.34;
  float brushAlpha = smoothstep(0.06, 0.72, shapeMask * (0.48 + 0.74 * brushMix) + coreHeat * shapeMask * 0.42);
  float a = clamp(mix(brushAlpha, max(brushAlpha, 0.88), seam * 0.75) * eroded * opacity, 0.0, 0.96);
  if (a <= 0.006) return vec4(0.0);

  // Painterly colour ramp: deep ink rim -> secondary -> primary -> hot core + sizzling erosion seam!
  float heat = clamp(coreHeat * 0.64 + paintA * 0.24 + paintB * 0.08 + fresnelAmt * 0.26 + seam * 0.85, 0.0, 1.0);
  vec3 col = mix(cSec, cPri, smoothstep(0.16, 0.64, heat));
  float outerInk = (1.0 - smoothstep(0.16, 0.64, heat)) * smoothstep(0.08, 0.44, a) * rimInkAmt * 0.56;
  col = mix(col, cDeep, clamp(outerInk, 0.0, 0.60));
  float hotMask = clamp(smoothstep(0.60, 0.95, coreHeat * 0.90 + seam * 1.15 + fresnelAmt * 0.28), 0.0, 1.0);
  col = mix(col, cCore * (0.98 + 0.34 * glowGain), hotMask);

  vec3 preCol = min(col * a * (0.96 + 0.24 * glowGain), vec3(1.66));
  return vec4(preCol, a);
}

vec4 vfxMasterSurfaceErode(
  vec2 uv,
  float shapeMask,
  float coreHeat,
  float dirCoord,
  float dirWeight,
  float hardness,
  float time,
  vec2 flowSpeed,
  vec2 noiseScale,
  float distortAmt,
  float dissolveU,
  float opacity,
  float glowGain,
  float rimInkAmt,
  float fresnelAmt,
  vec3 cCore,
  vec3 cPri,
  vec3 cSec,
  vec3 cDeep
) {
  vec2 flowSpeed2 = vec2(
    flowSpeed.x * 0.32 + flowSpeed.y * 0.24,
    flowSpeed.y * 0.36 - flowSpeed.x * 0.22
  );
  return vfxMasterSurfaceDual(
    uv, shapeMask, coreHeat, dirCoord, dirWeight, hardness, time,
    flowSpeed, noiseScale, flowSpeed2, noiseScale * 1.42,
    distortAmt, dissolveU, opacity, glowGain, rimInkAmt, fresnelAmt,
    cCore, cPri, cSec, cDeep
  );
}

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
  float hard = clamp(1.0 - dissolveEdge * 3.0, 0.25, 0.85);
  return vfxMasterSurfaceErode(
    uv, shapeMask, coreHeat, shapeMask, 0.0, hard, time,
    flowSpeed, noiseScale, distortAmt, dissolveU, opacity, glowGain,
    rimInkAmt, fresnelAmt, cCore, cPri, cSec, cDeep
  );
}
`;

/**
 * Shared Unreal × Houdini Stylized Water Surface Evaluator (requires VFX_NOISE_GLSL + VFX_DISSOLVE_GLSL).
 * Combines 3D perturbed wet liquid normals, deep-ocean Fresnel depth, backlit azure SSS,
 * Voronoi underwater caustics, and glossy sunlight specular with crisp cel-trimmed Masked
 * whitewater foam lace & droplet perforations (Demon Slayer Water Breathing look).
 */
export const VFX_WATER_SURFACE_GLSL = /* glsl */`
vec4 vfxUnrealWaterSurface(
  vec2 flowUv,
  vec2 foamUv,
  vec3 worldN,
  vec3 viewDir,
  float shapeMask,
  float dirCoord,
  float dissolveU,
  float foamBias,
  float opacity,
  float glowGain,
  vec3 cCore,
  vec3 cPri,
  vec3 cSec,
  vec3 cDeep
) {
  // 2-stage curl-warped fluid ripples + Voronoi cellular foam/perforation lace
  vec2 q1 = vec2(vfxFbm3(flowUv) - 0.5, vfxFbm3(flowUv + vec2(3.7, -2.3)) - 0.5);
  vec2 q2 = vec2(vfxFbm3(flowUv * 1.65 + q1 * 1.50) - 0.5, vfxFbm3(flowUv * 1.65 + q1 * 1.50 + vec2(-2.9, 4.1)) - 0.5);
  float fluid = vfxFbm3(flowUv * 1.35 + q2 * 1.55);
  float vor = vfxVoronoi(foamUv + q1 * 1.30);

  // Hard Masked directional liquid breakup + smooth Voronoi liquid air-hole perforations
  float eNoise = clamp(fluid * 0.48 + (1.0 - vor) * 0.52, 0.0, 1.0);
  float eroded = vfxDirErode(shapeMask, dirCoord, eNoise, dissolveU, 0.54, 0.88);
  if (eroded <= 0.006) return vec4(0.0);
  float tearRim = vfxDirErodeSeam(shapeMask, dirCoord, eNoise, dissolveU, 0.54, 0.88);
  float perf = (1.0 - vor) * 0.56 + fluid * 0.44 - dissolveU * 0.70 + smoothstep(0.52, 0.92, shapeMask) * 0.52;
  if (perf < 0.08) return vec4(0.0);

  // 3D Perturbed Wet Liquid Normal + Physical Water Specular & Subsurface Scattering
  vec3 N = normalize(worldN + vec3(0.0, 1e-4, 0.0));
  vec3 V = normalize(viewDir + vec3(0.0, 0.0, 1e-4));
  if (dot(N, V) < 0.0) N = -N;
  vec3 upRef = abs(N.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 T = normalize(cross(upRef, N));
  vec3 B = cross(N, T);
  vec3 Nf = normalize(N + (T * q2.x + B * q2.y) * 0.58);

  vec3 L = normalize(vec3(0.42, 0.84, 0.36));
  vec3 H = normalize(L + V);
  float ndv = clamp(dot(Nf, V), 0.0, 1.0);
  float ndl = dot(Nf, L) * 0.5 + 0.5;
  float fresW = pow(max(1e-4, 1.0 - ndv), 2.35);
  float specBroad = pow(max(1e-4, dot(Nf, H)), 16.0);
  float specSharp = pow(max(1e-4, dot(Nf, H)), 64.0);
  float sss = pow(clamp(dot(V, -L) * 0.5 + 0.5, 1e-4, 1.0), 2.0) * (0.35 + 0.65 * fresW);

  // Deep-ocean Demon Slayer color ramp + Voronoi underwater caustics + backlit azure SSS
  vec3 deepWater = cDeep * 1.15;
  vec3 midWater  = mix(cSec, cPri, 0.46);
  vec3 sssAzure  = mix(cPri, cCore, 0.28) * 1.12;
  vec3 col = mix(deepWater, midWater, clamp(0.24 + ndl * 0.54 + fluid * 0.32, 0.0, 1.0));
  col = mix(col, deepWater * 0.86, smoothstep(0.42, 0.82, fresW) * 0.42);
  col = mix(col, sssAzure, clamp(sss * 0.56 + fresW * 0.48, 0.0, 1.0));
  float caustic = pow(clamp(vor, 1e-4, 1.0), 2.5) * smoothstep(0.22, 0.74, fluid);
  col += mix(cPri, cCore, 0.55) * caustic * 0.64;

  // Razor cel-trimmed Masked seafoam lace + crisp dark sea-jade ink outlines ("กัดขอบ") on outer silhouettes & Voronoi cutouts
  vec3 inkCol = cDeep * 0.56;
  float edgeBand = shapeMask * eroded;
  float silEdge = (1.0 - smoothstep(0.06, 0.30, edgeBand)) * smoothstep(0.01, 0.09, edgeBand);
  float perfEdge = (1.0 - smoothstep(0.08, 0.19, perf)) * smoothstep(0.075, 0.10, perf);
  float biteRim = clamp(max(silEdge * 0.92, perfEdge * 0.90), 0.0, 0.95);
  float innerGlowRim = smoothstep(0.16, 0.25, perf) * (1.0 - smoothstep(0.25, 0.38, perf)) * 0.42;
  col += mix(cPri, cCore, 0.35) * innerGlowRim;

  float holeRim = (1.0 - smoothstep(0.08, 0.16, perf)) * (1.0 - smoothstep(0.68, 0.95, shapeMask)) * 0.86;
  float laceWeb = smoothstep(0.62, 0.86, vor * 0.62 + fluid * 0.50) * smoothstep(0.18, 0.78, shapeMask) * 0.38;
  float foamMask = clamp(max(max(foamBias, max(tearRim, holeRim)), laceWeb), 0.0, 1.0);
  float foamHalo = smoothstep(0.24, 0.42, foamMask);
  float foamCel  = smoothstep(0.42, 0.64, foamMask);
  col = mix(col, inkCol, clamp(max(biteRim * 0.88, foamHalo * (1.0 - foamCel) * 0.82), 0.0, 0.92));
  vec3 foamCol = mix(cCore * 0.96, vec3(1.12, 1.20, 1.18), 0.65);
  col = mix(col, foamCol, foamCel * 0.94);

  // Glossy wet sunlight specular highlights (HDR peaks catch selective Bloom cleanly; keep ink contour crisp)
  col += mix(cCore, vec3(1.22, 1.42, 1.40), 0.62) * (specBroad * 0.34 + specSharp * (1.35 * glowGain) + fresW * 0.24) * (1.0 - biteRim * 0.70);

  float bodyAl = mix(0.46, 0.88, clamp(fresW * 0.68 + fluid * 0.26 + shapeMask * 0.20, 0.0, 1.0));
  float interiorAl = max(bodyAl, max(foamCel * 0.96, tearRim * 0.88)) * shapeMask * eroded;
  float al = clamp(max(interiorAl, biteRim * 0.86) * opacity + specSharp * 0.42 * shapeMask * (1.0 - biteRim * 0.70), 0.0, 0.97);
  if (al <= 0.008) return vec4(0.0);
  vec3 preCol = min(col * al, vec3(1.52));
  return vec4(preCol, al);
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

function defaultFlow2(flow) {
  const fx = flow[0] ?? 0;
  const fy = flow[1] ?? -2.4;
  return [fx * 0.32 + fy * 0.24, fy * 0.36 - fx * 0.22];
}

const EROSION_MODE_ID = { edge: 0, tail: 1, head: 2, radial: 3 };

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
uniform vec2 uFlowSpeed, uNoiseScale, uFlowSpeed2, uNoiseScale2, uRes;
uniform vec3 uSoftEdge;   // x: u-edge feather, y: v-head feather, z: v-tail feather
uniform float uTime, uDistort, uDissolve, uErosionHardness, uDirWeight, uErosionMode;
uniform float uOpacity, uGlow, uFresnelPow, uFresnelGain, uRimInk, uFogD;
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

  float dirCoord = mask;
  if (uErosionMode > 2.5) dirCoord = 1.0 - clamp(length(vUv * 2.0 - 1.0), 0.0, 1.0);
  else if (uErosionMode > 1.5) dirCoord = 1.0 - vUv.y;
  else if (uErosionMode > 0.5) dirCoord = vUv.y;

  float fres = vfxFresnel(vNorm, vView, uFresnelPow) * uFresnelGain;
  float coreHeat = clamp(mask * 0.72 + (1.0 - abs(vUv.x * 2.0 - 1.0)) * 0.28, 0.0, 1.0);
  vec4 surf = vfxMasterSurfaceDual(
    vUv, mask, coreHeat, dirCoord, uDirWeight, uErosionHardness, uTime,
    uFlowSpeed, uNoiseScale, uFlowSpeed2, uNoiseScale2,
    uDistort, uDissolve, uOpacity, uGlow, uRimInk, fres,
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
 * palette (or custom colours), flowSpeed / noiseScale (Layer 1 fast brushwork),
 * flowSpeed2 / noiseScale2 (Layer 2 slower oblique/counter-scrolling erosion layer),
 * distortStrength, dissolve, erosionMode ('edge' | 'tail' | 'head' | 'radial'),
 * erosionHardness (0..1), dirWeight (0..0.85), opacity, glow, fresnelPower,
 * fresnelGain, rimInk, softEdge, fog.
 */
export function createVfxMasterMaterial({
  palette = 'solar',
  flowSpeed = [0.0, -2.4],
  noiseScale = [3.5, 4.5],
  flowSpeed2 = null,
  noiseScale2 = null,
  distortStrength = 0.28,
  dissolve = 0.0,
  erosionMode = 'tail',
  erosionHardness = 0.76,
  dirWeight = 0.48,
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
  const f2 = flowSpeed2 || defaultFlow2(flowSpeed);
  const ns1 = [noiseScale[0] ?? 3.5, noiseScale[1] ?? 4.5];
  const ns2 = noiseScale2 || [ns1[0] * 1.42, ns1[1] * 1.42];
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
    uNoiseScale: { value: new THREE.Vector2(ns1[0], ns1[1]) },
    uFlowSpeed2: { value: new THREE.Vector2(f2[0] ?? -0.55, f2[1] ?? -0.85) },
    uNoiseScale2: { value: new THREE.Vector2(ns2[0], ns2[1]) },
    uSoftEdge: { value: new THREE.Vector3(softEdge[0] ?? 0.14, softEdge[1] ?? 0.16, softEdge[2] ?? 0.20) },
    uTime: { value: 0 },
    uDistort: { value: distortStrength },
    uDissolve: { value: dissolve },
    uErosionHardness: { value: erosionHardness },
    uDirWeight: { value: dirWeight },
    uErosionMode: { value: EROSION_MODE_ID[erosionMode] ?? 1 },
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
    if (p.flowSpeed2) uniforms.uFlowSpeed2.value.set(p.flowSpeed2[0], p.flowSpeed2[1]);
    if (p.noiseScale2) uniforms.uNoiseScale2.value.set(p.noiseScale2[0], p.noiseScale2[1]);
    if (p.softEdge) uniforms.uSoftEdge.value.set(p.softEdge[0], p.softEdge[1], p.softEdge[2]);
    if (p.distortStrength !== undefined) uniforms.uDistort.value = p.distortStrength;
    if (p.dissolve !== undefined) uniforms.uDissolve.value = p.dissolve;
    if (p.erosionHardness !== undefined) uniforms.uErosionHardness.value = p.erosionHardness;
    if (p.dirWeight !== undefined) uniforms.uDirWeight.value = p.dirWeight;
    if (p.erosionMode !== undefined) uniforms.uErosionMode.value = EROSION_MODE_ID[p.erosionMode] ?? 1;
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
