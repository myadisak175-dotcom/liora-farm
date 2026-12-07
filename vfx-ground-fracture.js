/* ==========================================================================
   vfx-ground-fracture.js — Modular Terrain-Reading 3D Ground Fracture &
   Real-Crack Flame Curtain VFX Kit

   One job: read REAL terrain height, surface normals, surface colour, and the
   game's own cracked-earth polygon graph (broken-earth.js:
   assets/ground/dry-paint.webp + assets/ground/dry-plates.json) and drive EVERY
   ground-fracture layer from the EXACT SAME real crack-seam geometry:
     - Layer 1: Terrain-conforming subtle scorch & real dry-paint micro-crack bed.
     - Layer 2: Razor-fine terrain-hugging real crack seams extracted directly from
                shared boundaries of dry-plates.json polygons (never oversized
                synthetic stripes cutting across intact plates!).
     - Layer 3: True 3D UE5 Fissure-Flame Curtains (Planckian Blackbody + spirit
                palette tint, dark pyro-soot backing + HDR additive fire tongues)
                welded millimeter-for-millimeter at v = 0 into the EXACT SAME real
                crack-seam polylines!
     - Layer 4: Real 3D heaved terrain plates cut along dry-plates.json cracks
                (heavy slams/craters only, per docs/world-rules.md; top faces sample
                heightAt & local surface colour; vertical walls glow ONLY along
                active glowing crack seams).
     - Data Bridge: getCrackSeams() hands the exact active 3D real crack segments
                to vfx-smoke-aftermath.js so smoke billows, creeping mist, and
                embers rise straight out of the real cracks too!

   Usage:
     import { createVfxGroundFracture, GROUND_FRACTURE_PALETTES } from './vfx-ground-fracture.js';

     const groundFx = createVfxGroundFracture({
       heightAt: (x, z) => level.heightAt(x, z),
       surfaceColorAt: (x, z, out) => { out[0] = r; out[1] = g; out[2] = b; return true; },
       worldOffset: [0, 0],
       fog: { colour: 0x161922, density: 0.008 },
       sunDir: new THREE.Vector3(0.45, 0.82, 0.36),
       flamesVisible: true,
       seed: 20261206,
       lamp: { at, colour },   // optional: a spell's lamp over the ground (a fire's light), two Vector4 the caller keeps:
                               // where it is (world) and how far it reaches (m); its colour as it shows on screen and
                               // how strong (0: none). The heaved plates take its light (vfx-gym.html: the stage's own lamp)
     });
     scene.add(groundFx.object);
     await groundFx.ready;
     groundFx.warm(renderer);

     groundFx.crater([x, y, z], { palette: 'ember', radius: 4.8, duration: 5.6 });
     const seams = groundFx.getCrackSeams(); // pass to smokeAfter.*(..., { seams })
     groundFx.update(dt, camera);
   ========================================================================== */
import * as THREE from 'three';
import { brokenEarth, earthUniforms, BROKEN_EARTH_GLSL } from './broken-earth.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// Physically-Based Planckian Blackbody Radiator 1D LUT (600 K -> 4,850 K)
// Shared across instances — matches our UE5 VFX standard (vfx-aftermath.js)
// ============================================================================
let sharedBlackbodyTex = null;
function getBlackbodyTexture() {
  if (sharedBlackbodyTex) return sharedBlackbodyTex;
  const width = 256;
  const data = new Uint8Array(width * 4);

  function planck(wNm, T) {
    const w = wNm * 1e-9;
    const c1 = 3.741771e-16;
    const c2 = 1.438777e-2;
    const ex = Math.min(700, c2 / (w * T));
    return c1 / (Math.pow(w, 5) * (Math.exp(ex) - 1.0));
  }

  for (let i = 0; i < width; i++) {
    const tNorm = i / (width - 1);
    const T = 600 + Math.pow(tNorm, 1.40) * 4250;
    let X = 0, Y = 0, Z = 0;
    for (let w = 380; w <= 780; w += 10) {
      const M = planck(w, T);
      const xBar = 1.056 * Math.exp(-0.5 * Math.pow((w - 599.8) / (w < 599.8 ? 37.9 : 31.0), 2))
                 + 0.362 * Math.exp(-0.5 * Math.pow((w - 442.0) / (w < 442.0 ? 16.0 : 26.7), 2))
                 - 0.065 * Math.exp(-0.5 * Math.pow((w - 501.1) / (w < 501.1 ? 20.4 : 26.2), 2));
      const yBar = 0.821 * Math.exp(-0.5 * Math.pow((w - 568.8) / (w < 568.8 ? 46.9 : 40.5), 2))
                 + 0.286 * Math.exp(-0.5 * Math.pow((w - 530.9) / (w < 530.9 ? 16.3 : 31.1), 2));
      const zBar = 1.217 * Math.exp(-0.5 * Math.pow((w - 437.0) / (w < 437.0 ? 11.8 : 36.0), 2))
                 + 0.681 * Math.exp(-0.5 * Math.pow((w - 459.0) / (w < 459.0 ? 26.0 : 13.8), 2));
      X += M * xBar; Y += M * yBar; Z += M * zBar;
    }
    let r =  3.2406 * X - 1.5372 * Y - 0.4986 * Z;
    let g = -0.9689 * X + 1.8758 * Y + 0.0415 * Z;
    let b =  0.0557 * X - 0.2040 * Y + 1.0570 * Z;
    const maxC = Math.max(r, g, b, 1e-9);
    const gain = Math.pow(tNorm, 0.52);
    r = clamp((r / maxC) * gain, 0, 1);
    g = clamp((g / maxC) * gain, 0, 1);
    b = clamp((b / maxC) * gain, 0, 1);

    const idx = i * 4;
    data[idx]     = Math.round(Math.pow(r, 0.88) * 255);
    data[idx + 1] = Math.round(Math.pow(g, 0.92) * 255);
    data[idx + 2] = Math.round(Math.pow(b, 0.96) * 255);
    data[idx + 3] = 255;
  }

  const tex = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  sharedBlackbodyTex = tex;
  return tex;
}

// ============================================================================
// Element Palettes — Linear-space colours synced 1:1 with SMOKE_AFTERMATH_PALETTES
// Selective HDR bloom triggers at luminance > 1.02 (hot crack seams & flame cores)
// ============================================================================
export const GROUND_FRACTURE_PALETTES = {
  ember: {
    id: 'ember',
    label: '🔥 เพลิงถ่านไฟ',
    scorchBase: [0.050, 0.038, 0.032],
    sideCol:    [0.145, 0.118, 0.095],
    crackEdge:  [0.78, 0.16, 0.03],
    crackMid:   [1.26, 0.46, 0.07],
    crackCore:  [1.82, 1.24, 0.52],
    rimTint:    [0.94, 0.34, 0.08],
    flameTint:  0.14, // mostly pure Planckian blackbody fire!
    iceMode:    0.0,
  },
  aqua: {
    id: 'aqua',
    label: '❄️ น้ำแข็งและไอเย็น',
    scorchBase: [0.045, 0.185, 0.420],
    sideCol:    [0.068, 0.305, 0.660],
    crackEdge:  [0.08, 0.44, 0.96],
    crackMid:   [0.32, 0.88, 1.38],
    crackCore:  [1.22, 1.66, 2.02],
    rimTint:    [0.42, 0.86, 1.24],
    flameTint:  0.96,
    iceMode:    1.0, // Frozen glacial ice-coated plates + zero-flame freezing cold vapor!
  },
  emerald: {
    id: 'emerald',
    label: '🌿 เพลิงมรกตงู',
    scorchBase: [0.038, 0.070, 0.046],
    sideCol:    [0.115, 0.150, 0.112],
    crackEdge:  [0.08, 0.58, 0.18],
    crackMid:   [0.34, 1.20, 0.44],
    crackCore:  [1.20, 1.76, 0.94],
    rimTint:    [0.26, 0.88, 0.36],
    flameTint:  0.92, // Serpent jade-emerald flame
    iceMode:    0.0,
  },
  ink: {
    id: 'ink',
    label: '🖤 หมึกอนิเมะ',
    scorchBase: [0.044, 0.046, 0.058],
    sideCol:    [0.140, 0.142, 0.158],
    crackEdge:  [0.44, 0.48, 0.56],
    crackMid:   [0.88, 0.92, 1.00],
    crackCore:  [1.38, 1.42, 1.52],
    rimTint:    [0.58, 0.62, 0.72],
    flameTint:  0.96, // Monochrome sakuga spirit flame
    iceMode:    0.0,
  },
};

const NOISE_GLSL = /* glsl */`
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm3(vec2 p) {
  return noise2(p) * 0.56 + noise2(p * 2.13 + 3.7) * 0.29 + noise2(p * 4.41 - 1.9) * 0.15;
}`;

// ============================================================================
// 1. Terrain-Conforming Subtle Fracture Bed Shader (reads real dry-paint.webp)
//    Focused tightly on real dry-paint.webp hairline cracks & char — NEVER a
//    broad glowing smudge that competes with the razor-sharp real seam network.
// ============================================================================
const BED_VS = /* glsl */`
attribute vec2 aLocal;    // local XZ in fracture frame (metres)
attribute vec2 aWorldXZ;  // true world XZ for dry-paint.webp lookup
attribute vec4 aSurf;     // rgb: sampled local terrain colour, a: mix weight (0..1)
varying vec2 vLocal, vWorldXZ;
varying vec3 vN, vW;
varying vec4 vSurf;
varying float vDist;

void main() {
  vLocal = aLocal;
  vWorldXZ = aWorldXZ;
  vSurf = aSurf;
  vN = normalize(normal);
  vW = position;
  vec4 mv = viewMatrix * vec4(position, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const BED_FS = /* glsl */`
${NOISE_GLSL}
${BROKEN_EARTH_GLSL}
uniform float uT, uGlowPass, uFogD, uIceMode;
uniform float uRadius, uHalfLen, uSpread, uFade, uHeat, uSeed, uScorchAmt;
uniform vec3 uFog, uSun, uScorchBase, uCrackEdge, uCrackMid, uCrackCore;
varying vec2 vLocal, vWorldXZ;
varying vec3 vN, vW;
varying vec4 vSurf;
varying float vDist;

void main() {
  if (uFade <= 0.004 || uSpread <= 0.004) discard;
  float seed = uSeed * 19.3;
  vec2 wp = vLocal / max(0.35, uRadius);
  vec2 warp = vec2(
    fbm3(wp * 1.55 + vec2(seed, 1.3)) - 0.5,
    fbm3(wp * 1.55 + vec2(-seed * 0.7, -2.1)) - 0.5
  );

  float distNorm;
  if (uHalfLen > 0.05) {
    float hl = uHalfLen;
    float alongProg = mix(-hl, hl, uSpread);
    float alongMask = smoothstep(-hl - 0.55, -hl + 0.75, vLocal.y)
                    * (1.0 - smoothstep(alongProg - 0.45, alongProg + 0.75, vLocal.y));
    if (alongMask <= 0.004) discard;
    float widthMod = 0.70 + 0.34 * fbm3(vec2(vLocal.y * 0.42, seed));
    float across = abs(vLocal.x + warp.x * uRadius * 0.38) / max(0.22, uRadius * widthMod);
    distNorm = across / max(0.05, alongMask);
  } else {
    vec2 q = wp + warp * 0.44;
    float r = length(q);
    float ang = r > 1e-4 ? atan(q.y, q.x) : 0.0;
    float lobes = 0.74 + 0.16 * sin(ang * 5.0 + seed) + 0.11 * cos(ang * 8.0 - seed * 1.3);
    distNorm = r / max(0.26, lobes * max(0.08, uSpread));
  }

  if (distNorm >= 1.02) discard;
  float outerMask = 1.0 - smoothstep(0.35, 1.00, distNorm);
  float innerCore = 1.0 - smoothstep(0.0, 0.64, distNorm);

  // Sample the game's real painted dry-earth & hairline crack network at true world XZ
  vec4 e = earthAt(vWorldXZ);
  float realCrack = e.a;
  float realGlow = crackGlowAt(vWorldXZ);
  float fDetail = fbm3(vWorldXZ * 0.95 + warp * 0.60);

  if (uGlowPass < 0.5) {
    float ndl = dot(normalize(vN), normalize(uSun));
    float sunStep = ndl > 0.72 ? 1.08 : (ndl > 0.38 ? 0.96 : 0.78);
    vec3 col;
    float crackCut = smoothstep(0.28, 0.76, realCrack);

    if (uIceMode > 0.5) {
      // Frozen glacial ice crust & rime frost bed (no charred dirt!)
      float frostTex = fbm3(vWorldXZ * 2.4 + vec2(3.1, -1.7));
      float microCrystal = noise2(vWorldXZ * 7.8);
      vec3 deepGlacier = vec3(0.055, 0.255, 0.580);
      vec3 frostWhite  = vec3(0.620, 0.895, 1.120);
      vec3 iceBed = mix(deepGlacier, frostWhite, clamp(frostTex * 0.72 + (1.0 - innerCore) * 0.32 + microCrystal * 0.16, 0.0, 1.0));
      col = iceBed * (0.82 + 0.28 * sunStep);
      // Recessed deep sapphire glacier clefts along real crack lines
      col = mix(col, vec3(0.018, 0.115, 0.320), crackCut * 0.86);
    } else {
      vec3 baseEarth = mix(e.rgb, mix(vSurf.rgb * 0.76, e.rgb, 0.58), vSurf.a) * sunStep;
      float scorch = clamp((innerCore * 0.74 + (1.0 - fDetail) * 0.22) * uScorchAmt, 0.0, 0.86);
      col = mix(baseEarth, uScorchBase * (0.76 + 0.24 * sunStep), scorch);
      col = mix(col, uScorchBase * 0.26, crackCut * 0.92);
    }

    float edgeAlpha = outerMask * smoothstep(0.14, 0.76, fDetail * 0.50 + outerMask * 0.58 + realCrack * 0.65);
    float a = clamp((edgeAlpha * (uIceMode > 0.5 ? 0.82 : 0.72) + crackCut * outerMask * 0.44) * uFade, 0.0, 0.90);
    if (a <= 0.008) discard;
    float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
    gl_FragColor = vec4(mix(col, uFog, fogAmt), a);
    return;
  }

  // Subtle hairline glow strictly through real dry-paint.webp micro-cracks (never a broad wash!)
  float flick = 0.88 + 0.12 * sin(uT * (uIceMode > 0.5 ? 3.2 : 8.5) + fDetail * 9.0 + seed);
  float hairline = smoothstep(0.36, 0.86, realCrack) * (0.38 + 0.72 * innerCore);
  float tightHalo = realGlow * innerCore * 0.24;
  float val = (hairline * 0.82 + tightHalo) * outerMask * uHeat * flick * uFade;
  if (val <= 0.006) discard;

  float t = clamp(hairline * 0.76 + tightHalo * 0.35, 0.08, 1.0);
  vec3 col = mix(uCrackEdge, uCrackMid, smoothstep(0.24, 0.66, t));
  col = mix(col, uCrackCore, smoothstep(0.72, 0.97, t) * clamp(uHeat, 0.0, 1.08));
  float atten = exp(-vDist * uFogD * 0.45);
  gl_FragColor = vec4(col * val * atten, clamp(val, 0.0, 1.0));
}`;

// ============================================================================
// 2. Razor-Fine Real Crack Seams (extracted directly from dry-plates.json edges)
//    * Every vertex lies on a true inter-plate boundary sampled on heightAt(x, z)
//    * Razor-narrow (~5..11 cm half-width, ~2..4 cm bright molten/glacial core!)
// ============================================================================
const FAULT_VS = /* glsl */`
attribute vec3 aUvHeat; // x: side (-1..1), y: uMeters, z: baseHeat (0..1.25)
varying vec2 vFissUv;
varying float vHeat, vDist;

void main() {
  vFissUv = aUvHeat.xy;
  vHeat = aUvHeat.z;
  vec4 mv = viewMatrix * vec4(position, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const FAULT_FS = /* glsl */`
${NOISE_GLSL}
uniform float uT, uGlowPass, uFogD, uFade, uHeatMul, uSpreadDist, uIceMode, uPulseDist, uPulseAmt;
uniform vec3 uFog, uScorchBase, uCrackEdge, uCrackMid, uCrackCore;
varying vec2 vFissUv;
varying float vHeat, vDist;

void main() {
  if (uFade <= 0.004 || vHeat <= 0.004) discard;
  float uM = vFissUv.y;
  float runMask = 1.0 - smoothstep(uSpreadDist - 0.45, uSpreadDist + 0.12, uM);
  if (runMask <= 0.004) discard;

  float heat = vHeat * uHeatMul * runMask;
  float pulseWave = uPulseAmt * exp(-pow((uM - uPulseDist) / 0.58, 2.0)) * runMask;
  float jag = (noise2(vec2(uM * 5.2, 2.1)) - 0.5) * 0.14
            + (noise2(vec2(uM * 12.4, 6.7)) - 0.5) * 0.07;
  float d = abs(vFissUv.x + jag);
  if (d >= 1.0) discard;

  float edgeSafe = 1.0 - smoothstep(0.62, 0.98, abs(vFissUv.x));
  float grain = noise2(vec2(uM * 5.4, vFissUv.x * 6.0 + 1.3)) * 0.65
              + noise2(vec2(uM * 12.0, vFissUv.x * 12.5 - 2.4)) * 0.35;
  float tipFade = smoothstep(0.06, 0.36, max(heat, vHeat * runMask * 0.55));

  if (uGlowPass < 0.5) {
    float lipMask = (1.0 - smoothstep(0.22, 0.88, d + (0.5 - grain) * 0.18)) * edgeSafe * tipFade * uFade;
    float cleft   = (1.0 - smoothstep(0.0, 0.36, d)) * edgeSafe * tipFade * 0.90 * uFade;
    float a = clamp(lipMask * 0.72 + cleft, 0.0, 0.96);
    if (a <= 0.006) discard;
    vec3 lipCol = uIceMode > 0.5
      ? mix(vec3(0.42, 0.78, 1.05), vec3(0.02, 0.12, 0.34), clamp(cleft / max(a, 1e-3), 0.0, 1.0))
      : uScorchBase * 0.28;
    float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
    gl_FragColor = vec4(mix(lipCol, uFog, fogAmt), a);
    return;
  }

  float liveHeat = heat + pulseWave * 1.18;
  float glowTip = smoothstep(0.08, 0.40, liveHeat);
  float pulse = 0.90 + 0.10 * sin(uM * 3.4 - uT * (uIceMode > 0.5 ? 2.8 : 8.2));
  float seamWidth = 0.24 * clamp(liveHeat, 0.36, 1.18);
  float coreSeam = (1.0 - smoothstep(seamWidth * 0.20, seamWidth, d + (0.48 - grain) * 0.04)) * edgeSafe;
  float tightRim = exp(-max(0.0, d - seamWidth * 0.25) * 7.8) * edgeSafe * 0.42 * (0.68 + 0.32 * grain);
  float val = (coreSeam * 1.42 + tightRim) * clamp(liveHeat, 0.0, 1.48) * glowTip * pulse * uFade;
  if (val <= 0.005) discard;

  float t = clamp(0.18 + (coreSeam * 0.76 + tightRim * 0.22) * clamp(liveHeat, 0.22, 1.18), 0.06, 1.0);
  vec3 col = mix(uCrackEdge, uCrackMid, smoothstep(0.22, 0.62, t));
  col = mix(col, uCrackCore, smoothstep(0.68, 0.96, t));
  float atten = exp(-vDist * uFogD * 0.45);
  gl_FragColor = vec4(col * val * atten, clamp(val, 0.0, 1.0));
}`;

// ============================================================================
// 3. Real-Crack 3D Curtain Shader:
//    * Fire/Spirit palettes (`uIceMode < 0.5`): UE5 Fissure-Flame Curtains!
//    * Ice palette (`uIceMode > 0.5`): ZERO FLAMES -> Silky Cryogenic Freezing
//      Cold Vapor Veils & Frost-Sublimation Shimmer rising from the real cracks!
// ============================================================================
const CURTAIN_VS = /* glsl */`
attribute vec3 aCurtMeta; // x: uMeters, y: vHeight (0..1), z: baseHeat (0..1.25)
attribute vec3 aCurtDir;  // x: miterX,  y: flameHeight (m), z: miterZ
uniform float uT, uFade, uHeatMul, uSpreadDist, uFlameScale, uIceMode, uPulseDist, uPulseAmt;
varying vec2 vCurtUv;
varying float vHeat, vFade, vDist, vPulse;

void main() {
  float uM = aCurtMeta.x;
  float v  = aCurtMeta.y;
  float runMask = 1.0 - smoothstep(uSpreadDist - 0.55, uSpreadDist + 0.05, uM);
  float pulseWave = uPulseAmt * exp(-pow((uM - uPulseDist) / 0.68, 2.0)) * runMask;
  float heat = (aCurtMeta.z * uHeatMul + pulseWave * 0.65) * runMask;
  float hMul = uIceMode > 0.5 ? 0.72 : 1.0;
  float h = aCurtDir.y * uFlameScale * hMul * clamp(heat * 0.96 + pulseWave * 0.35, 0.0, 1.38);

  if (uFade <= 0.004 || heat <= 0.05 || h <= 0.025) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }

  float vBend = pow(max(1e-4, v), 1.25);
  float spd = uIceMode > 0.5 ? 1.35 : 6.0;
  float whip = sin(uM * 1.55 - uT * spd + v * 2.2) * 0.62
             + cos(uM * 2.85 - uT * (spd * 1.45) - v * 1.6 + 1.1) * 0.38;
  float latAmp = uIceMode > 0.5 ? (0.14 + 0.24 * h) : (0.08 + 0.14 * h);
  float latOff = whip * latAmp * vBend;

  vec3 camRight = vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]);
  float crLen = length(camRight);
  camRight = crLen > 1e-3 ? camRight / crLen : vec3(1.0, 0.0, 0.0);
  float edgeBillow = sin(uM * 3.2 - uT * (uIceMode > 0.5 ? 1.8 : 7.6) + v * 2.1) * (uIceMode > 0.5 ? 0.14 : 0.075) * sin(v * 3.14159265);

  vec3 wp = vec3(
    position.x + aCurtDir.x * latOff + camRight.x * edgeBillow,
    position.y + h * v,
    position.z + aCurtDir.z * latOff + camRight.z * edgeBillow
  );

  vCurtUv = vec2(uM, v);
  vHeat = heat;
  vFade = uFade;
  vPulse = pulseWave;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const CURTAIN_FS = /* glsl */`
${NOISE_GLSL}
uniform sampler2D uBlackbody;
uniform float uT, uDarkPass, uFogD, uTint, uIceMode;
uniform vec3 uFog, uCrackEdge, uCrackMid, uCrackCore;
varying vec2 vCurtUv;
varying float vHeat, vFade, vDist, vPulse;

void main() {
  float uM = vCurtUv.x;
  float v  = vCurtUv.y;
  if (vFade <= 0.004 || vHeat <= 0.05) discard;

  // ---- ICE MODE: Silky Cryogenic Freezing Vapor & Frost-Sublimation Veils (ZERO FLAMES!)
  if (uIceMode > 0.5) {
    float drift = sin(uM * 1.10 - uT * 0.95 + v * 2.1) * 0.42 * v;
    float uAdv = uM + drift;
    float w1 = fbm3(vec2(uAdv * 0.72, v * 0.95 - uT * 0.65));
    float w2 = fbm3(vec2(uAdv * 1.48 + w1 * 0.85, v * 1.55 - uT * 1.05));
    float vaporCloud = w1 * 0.58 + w2 * 0.42;
    float vEnv = smoothstep(0.0, 0.12, v) * pow(max(0.0, 1.0 - v), 1.15);
    float tipFade = smoothstep(0.08, 0.36, vHeat);

    if (uDarkPass > 0.5) {
      // Pass A (NormalBlending): Soft translucent chilly white-cyan cryogenic mist rising out of cracks
      float mistMask = smoothstep(0.28, 0.72, vaporCloud) * vEnv * tipFade * vFade * 0.44;
      if (mistMask <= 0.005) discard;
      vec3 mistCol = mix(vec3(0.46, 0.78, 1.02), vec3(0.84, 0.95, 1.04), smoothstep(0.35, 0.82, vaporCloud));
      float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
      gl_FragColor = vec4(mix(mistCol, uFog, fogAmt), clamp(mistMask, 0.0, 0.46));
      return;
    }

    // Pass B (AdditiveBlending): Ethereal frost-aura shimmer & diamond cold-sublimation glints (NO fire!)
    float mouthChill = (1.0 - smoothstep(0.0, 0.24, v)) * (0.45 + 0.55 * w2);
    float veil = smoothstep(0.38, 0.82, vaporCloud) * vEnv * 0.52;
    float glint = pow(max(0.0, noise2(vec2(uAdv * 9.5, v * 10.5 - uT * 1.6))), 12.0) * vEnv * 1.35;
    float val = (mouthChill * 0.42 + veil + glint) * tipFade * vFade * clamp(vHeat * 0.75, 0.0, 0.95);
    if (val <= 0.005) discard;
    vec3 chillCol = mix(vec3(0.22, 0.74, 1.28), vec3(1.18, 1.54, 1.88), clamp(mouthChill * 0.5 + glint * 1.4, 0.0, 1.0));
    float atten = exp(-vDist * uFogD * 0.45);
    gl_FragColor = vec4(chillCol * val * atten, clamp(val, 0.0, 1.0));
    return;
  }

  // ---- FIRE / SPIRIT MODE: Original UE5 Planckian Blackbody / Spirit-Fire Curtains
  float sway = sin(uM * 1.65 - uT * 5.0 + v * 2.65) * 0.28 * v
             + cos(uM * 3.10 - uT * 7.8 - v * 1.75) * 0.14 * v * v;
  float uAdv = uM + sway;

  float wx = fbm3(vec2(uAdv * 0.92, v * 1.25 - uT * 4.0)) - 0.5;
  float wy = fbm3(vec2(uAdv * 0.92 + 4.9, v * 1.25 - uT * 4.6)) - 0.5;

  float peakMod    = 0.5 + 0.5 * sin(uAdv * 2.45 + wx * 3.6 - uT * 2.2);
  float bigTongues = fbm3(vec2(uAdv * 1.15 + wx * 0.92, v * 1.10 - uT * 5.1 + wy * 0.72));
  float midLicks   = fbm3(vec2(uAdv * 2.35 - wx * 1.05, v * 1.95 - uT * 8.0 + wy * 0.58));
  float fineCurl   = noise2(vec2(uAdv * 4.20 + wy * 1.20, v * 3.15 - uT * 11.2));

  float rootSeam = (1.0 - smoothstep(0.0, 0.065, v)) * 0.34;
  float tongueArch = pow(max(1e-4, bigTongues), 1.28) * 0.62 + midLicks * 0.38;
  float valleyBreak = mix(0.68, 1.18, smoothstep(0.18, 0.88, peakMod));
  float flameField = tongueArch * valleyBreak * 0.84 + fineCurl * 0.16 + rootSeam + (1.0 - v) * 0.11;
  float thresh = mix(0.36, 0.88, pow(max(1e-4, v), 0.82));
  float topGuard = 1.0 - smoothstep(0.86, 1.0, v);
  float tipFade = smoothstep(0.08, 0.36, vHeat);

  if (uDarkPass > 0.5) {
    float sootBand = smoothstep(thresh - 0.14, thresh + 0.03, flameField)
                   * (1.0 - smoothstep(thresh + 0.07, thresh + 0.24, flameField));
    float sootAlpha = sootBand * smoothstep(0.16, 0.52, v) * topGuard * vFade * tipFade * 0.38;
    if (sootAlpha <= 0.005) discard;
    float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
    vec3 sootCol = mix(vec3(0.032, 0.026, 0.032) + uCrackEdge * 0.06, uFog, fogAmt);
    gl_FragColor = vec4(sootCol, clamp(sootAlpha, 0.0, 0.40));
    return;
  }

  float mask = smoothstep(thresh - 0.06, thresh + 0.09, flameField) * topGuard * tipFade;
  if (mask <= 0.005) discard;

  float excess = clamp((flameField - thresh) * 2.85, 0.0, 1.0);
  float mouthHot = 1.0 - smoothstep(0.0, 0.10, v);
  float spineHot = pow(max(1e-4, excess), 1.55) * (1.0 - smoothstep(0.06, 0.62, v));
  float heatScale = clamp(0.68 + 0.36 * vHeat + vPulse * 0.28, 0.44, 1.15);
  float temp = clamp(
    (0.18 + 0.48 * pow(max(1e-4, excess), 0.78) * (1.0 - 0.32 * v) + 0.38 * mouthHot + 0.28 * spineHot) * heatScale,
    0.14, 0.99
  );

  float coreBoost = 0.86 + 0.56 * max(mouthHot, spineHot * 0.82) + vPulse * 0.20;
  vec3 bbCol = texture2D(uBlackbody, vec2(temp, 0.5)).rgb * coreBoost;

  vec3 deepOuter = uCrackEdge * uCrackEdge * 0.62 + uCrackEdge * 0.30;
  vec3 palCol = mix(deepOuter, uCrackEdge * 1.10, smoothstep(0.14, 0.44, temp));
  palCol = mix(palCol, uCrackMid * 1.22, smoothstep(0.42, 0.72, temp));
  palCol = mix(palCol, uCrackCore * 1.38, smoothstep(0.74, 0.96, temp));
  vec3 col = min(mix(bbCol, palCol, uTint), vec3(1.42));

  float atten = exp(-vDist * uFogD * 0.45);
  float val = mask * vFade * clamp(vHeat * 0.76, 0.0, 0.92);
  gl_FragColor = vec4(col * val * atten, clamp(val, 0.0, 0.96));
}`;

// ============================================================================
// 4. True 3D Terrain-Conforming Heaved Plates (cut along dry-plates.json)
//    * Fire/Spirit modes: real earth & grass surface + molten glowing side walls
//    * Ice mode (`uIceMode > 0.5`): FROZEN GLACIAL ICE-TEXTURED PLATES — glossy
//      translucent sapphire-cyan cut-ice side walls + frosted crystalline snow/ice
//      tops with internal Voronoi fracture patterns & crisp specular sheen!
// ============================================================================
const PLATE_VS = /* glsl */`
attribute vec4 aPivot;   // xyz: plate center on terrain, w: liftStartTime (sec)
attribute vec4 aAxis;    // xyz: tangent tilt axis, w: tiltAngle (rad)
attribute vec4 aMotion;  // x: heaveHeight (m), y: dice (0..1), z: isSide (0 top, 1 side), w: sideDown (0 top .. 1 foot)
attribute vec4 aSurf;    // rgb: local terrain colour, a: surfWeight (0..1)
attribute vec2 aEarth;   // true world XZ where this vertex lay (for dry-paint.webp)
attribute vec3 aSlopeN;  // local terrain normal at plate center
uniform float uAge, uSink, uWob, uUnderSink;
varying vec3 vN, vW;
varying vec4 vMotion, vSurf;
varying vec2 vEarth;
varying float vDist, vHeave;

vec3 rotAxis(vec3 v, vec3 k, float a) {
  float c = cos(a), s = sin(a);
  return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
}

void main() {
  float x = clamp((uAge - aPivot.w) / 0.22, 0.0, 1.0);
  float xm = x - 1.0;
  float pop = (1.0 + 2.2 * xm * xm * xm + 1.2 * xm * xm);
  float heave = clamp(pop, 0.0, 1.22) * (1.0 - uSink);

  float tilt = aAxis.w * heave + sin(uAge * 14.0 + aMotion.y * 41.0) * 0.025 * uWob;
  vec3 k = length(aAxis.xyz) > 1e-4 ? normalize(aAxis.xyz) : vec3(1.0, 0.0, 0.0);
  vec3 sn = length(aSlopeN) > 1e-4 ? normalize(aSlopeN) : vec3(0.0, 1.0, 0.0);

  vec3 p = rotAxis(position - aPivot.xyz, k, tilt) + aPivot.xyz;
  p += sn * (aMotion.x * heave - uUnderSink * (1.0 - clamp(heave, 0.0, 1.0)));

  vN = normalize(rotAxis(normal, k, tilt));
  vW = p;
  vMotion = aMotion;
  vSurf = aSurf;
  vEarth = aEarth;
  vHeave = clamp(heave, 0.0, 1.0);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const PLATE_FS = /* glsl */`
${NOISE_GLSL}
${BROKEN_EARTH_GLSL}
uniform vec3 uSun, uFog, uSideCol, uScorchBase, uCrackEdge, uCrackMid, uCrackCore, uRimTint;
uniform float uFogD, uHeat, uScorch, uT, uIceMode;
uniform vec4 uLamp, uLampCol;      // a spell's lamp (the lamp option): where and how far it reaches; its colour and how strong
varying vec3 vN, vW;
varying vec4 vMotion, vSurf;
varying vec2 vEarth;
varying float vDist, vHeave;

// Crisp 2D cellular fracture distance for glossy frozen-ice plate texture
float iceCell(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = vec2(hash21(i + g), hash21(i + g + vec2(17.3, 31.1)));
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; }
      else if (d < d2) { d2 = d; }
    }
  }
  return sqrt(d2) - sqrt(d1);
}

void main() {
  vec3 n = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = normalize(uSun);
  vec3 H = normalize(L + V);
  float l = dot(n, L);
  vec3 col;

  if (uIceMode > 0.5) {
    // ---- FROZEN GLACIAL ICE-TEXTURED PLATES (matching our crystal spikes!)
    float fres = pow(1.0 - clamp(abs(dot(n, V)), 0.0, 1.0), 2.1);
    float spec = pow(max(0.0, dot(n, H)), 30.0);
    float cellD = iceCell(vEarth * 2.6 + vec2(vMotion.y * 5.0));
    float iceVein = 1.0 - smoothstep(0.02, 0.11, cellD);
    float frostPatch = fbm3(vEarth * 2.2 + vec2(2.7, -4.1));
    float fineFrost  = noise2(vEarth * 9.0);

    if (vMotion.z > 0.5) {
      // Fractured cut-ice side walls: deep glacial sapphire -> luminous cyan -> frosty white lip!
      float wallShade = l > 0.25 ? 1.18 : (l > -0.15 ? 0.92 : 0.72);
      vec3 deepCut = vec3(0.032, 0.190, 0.520) * wallShade;
      vec3 cyanCut = vec3(0.180, 0.680, 1.120);
      vec3 iceWall = mix(deepCut, cyanCut, clamp(0.35 + (1.0 - vMotion.w) * 0.45 + fres * 0.45, 0.0, 1.0));
      iceWall += vec3(0.55, 0.96, 1.35) * iceVein * 0.45;
      float seam = smoothstep(0.24, 0.96, vMotion.w) * uHeat * (0.45 + 0.55 * vHeave);
      vec3 glowCol = mix(uCrackEdge, uCrackMid, smoothstep(0.24, 0.66, seam));
      glowCol = mix(glowCol, uCrackCore * 1.12, smoothstep(0.66, 0.98, seam));
      col = mix(iceWall, glowCol, clamp(seam * 0.85, 0.0, 0.85));
      col += vec3(0.95, 1.25, 1.50) * spec * 0.65;
    } else {
      // Frosted glacial ice crust covering the heaved plate top (translucent blue-white ice + snow rime!)
      vec3 deepGlacier = vec3(0.065, 0.300, 0.680);
      vec3 midIce      = vec3(0.240, 0.660, 1.020);
      vec3 frostCrust  = vec3(0.760, 0.950, 1.120);
      float tone = l > 0.70 ? 1.14 : (l > 0.32 ? 0.98 : 0.80);
      vec3 iceTop = mix(deepGlacier, midIce, smoothstep(0.18, 0.65, frostPatch));
      iceTop = mix(iceTop, frostCrust, smoothstep(0.50, 0.86, frostPatch * 0.78 + fineFrost * 0.28 + vHeave * 0.18));
      iceTop *= tone;
      // Internal bright fracture spiderwebs + glossy specular & Fresnel rim!
      iceTop += vec3(0.45, 0.92, 1.32) * iceVein * (0.45 + 0.35 * vHeave);
      iceTop = mix(iceTop, vec3(1.18, 1.52, 1.85), clamp(fres * 0.58 + spec * 0.85, 0.0, 0.82));
      col = iceTop;
    }
  } else if (vMotion.z > 0.5) {
    float wallShade = l > 0.30 ? 1.22 : (l > -0.10 ? 0.92 : 0.68);
    vec3 rockCol = uSideCol * wallShade;
    float seam = smoothstep(0.24, 0.96, vMotion.w) * uHeat * (0.45 + 0.55 * vHeave);
    float flick = 0.90 + 0.10 * sin(uT * 9.0 + vMotion.y * 23.0);
    vec3 glowCol = mix(uCrackEdge, uCrackMid, smoothstep(0.24, 0.66, seam));
    glowCol = mix(glowCol, uCrackCore * 1.15, smoothstep(0.66, 0.98, seam));
    col = mix(rockCol, glowCol * (0.95 + 0.48 * seam) * flick, clamp(seam * 1.05, 0.0, 1.0));
  } else {
    vec3 dryCol = earthAt(vEarth).rgb;
    float dryBlend = clamp(0.14 + 0.42 * uScorch * (1.0 - vMotion.y * 0.45), 0.14, 0.52);
    vec3 topBase = mix(dryCol, mix(vSurf.rgb, dryCol, dryBlend), vSurf.a);
    float tone = l > 0.72 ? 1.12 : (l > 0.36 ? 0.98 : 0.78);
    col = topBase * tone;
    col = mix(col, uScorchBase * (0.85 + 0.25 * tone), clamp(uScorch * 0.40 * vHeave, 0.0, 0.48));
    float bounce = clamp((0.45 - l * 0.35) * uHeat * 0.20 * vHeave, 0.0, 0.24);
    col = mix(col, max(col, uRimTint * 0.85), bounce);
  }

  // a spell's lamp on the plates, as on the ground they were cut from (vfx-gym-stage.js: lampLit): brighter by it, and
  // taken toward its colour
  if (uLampCol.w > 0.001) {
    vec3 toL = uLamp.xyz - vW;
    float r2 = dot(toL, toL);
    float w = 1.0 - min(1.0, r2 / (uLamp.w * uLamp.w));
    float facing = 0.55 + 0.45 * max(0.0, dot(n, toL * inversesqrt(max(r2, 1e-4))));
    float k = uLampCol.w * facing * w * w * (0.85 / (1.0 + r2 * 0.05) + 0.15 / (1.0 + r2 * 0.006));
    vec3 lit = col + (col * 0.90 + 0.16) * uLampCol.rgb * k;
    col = mix(lit, uLampCol.rgb * (0.25 + dot(lit, vec3(0.3, 0.59, 0.11))), min(0.6, k * 0.9));
  }

  float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
  col = mix(col, uFog, fogAmt * (vMotion.z > 0.5 ? (1.0 - clamp(vMotion.w * uHeat * 0.55, 0.0, 0.55)) : 1.0));
  gl_FragColor = vec4(col, 1.0);
}`;

// ============================================================================
// Main Factory
// ============================================================================
export function createVfxGroundFracture({
  heightAt = () => 0,
  normalAt = null,
  surfaceColorAt = null,
  worldOffset = [0, 0],
  fog = { colour: 0x161922, density: 0.008 },
  sunDir = new THREE.Vector3(0.48, 0.80, 0.36),
  flamesVisible = true,
  seed = 20261206,
  lift = 0.030,
  lamp = null,
} = {}) {
  const rng = mulberry32(seed);
  const rand = (a, b) => a + (b - a) * rng();

  const object = new THREE.Group();
  object.name = 'vfx-ground-fracture';

  let sampleHeight = heightAt;
  let sampleNormal = normalAt;
  let sampleSurfCol = surfaceColorAt;
  let wOffX = worldOffset[0] || 0;
  let wOffZ = worldOffset[1] || 0;
  let showFlamesUser = !!flamesVisible;

  const tmpN = [0, 1, 0];
  const tmpC = [0.5, 0.5, 0.5];

  function getNormal(x, z, out = tmpN) {
    if (sampleNormal) {
      sampleNormal(x, z, out);
      return out;
    }
    const eps = 0.35;
    const hx0 = sampleHeight(x - eps, z);
    const hx1 = sampleHeight(x + eps, z);
    const hz0 = sampleHeight(x, z - eps);
    const hz1 = sampleHeight(x, z + eps);
    const nx = -(hx1 - hx0) / (2 * eps);
    const nz = -(hz1 - hz0) / (2 * eps);
    const ny = 1.0;
    const inv = 1 / Math.hypot(nx, ny, nz);
    out[0] = nx * inv;
    out[1] = ny * inv;
    out[2] = nz * inv;
    return out;
  }

  function getSurface(x, z, out = tmpC) {
    if (!sampleSurfCol) return 0;
    const ok = sampleSurfCol(x, z, out);
    return ok ? 1 : 0;
  }

  let pal = GROUND_FRACTURE_PALETTES.ember;
  const earthLand = brokenEarth();
  const blackbodyTex = getBlackbodyTexture();
  const sun = sunDir.clone().normalize();
  const fogCol = new THREE.Color(fog?.colour ?? 0x161922);

  const uT = { value: 0 };
  const uFogD = { value: fog?.density ?? 0.008 };
  const uFog = { value: new THREE.Vector3(fogCol.r, fogCol.g, fogCol.b) };
  const uSun = { value: sun.clone() };
  const uScorchBase = { value: new THREE.Vector3(...pal.scorchBase) };
  const uSideCol = { value: new THREE.Vector3(...pal.sideCol) };
  const uCrackEdge = { value: new THREE.Vector3(...pal.crackEdge) };
  const uCrackMid = { value: new THREE.Vector3(...pal.crackMid) };
  const uCrackCore = { value: new THREE.Vector3(...pal.crackCore) };
  const uRimTint = { value: new THREE.Vector3(...pal.rimTint) };
  const uTint = { value: pal.flameTint };
  const uIceMode = { value: pal.iceMode ?? 0 };

  const BED_SEG = 38;
  const bedVertCount = (BED_SEG + 1) * (BED_SEG + 1);
  const bedIdx = [];
  const bedStride = BED_SEG + 1;
  for (let j = 0; j < BED_SEG; j++) {
    for (let i = 0; i < BED_SEG; i++) {
      const a = j * bedStride + i;
      const b = a + 1;
      const c = a + bedStride;
      const d = c + 1;
      bedIdx.push(a, c, b, b, c, d);
    }
  }
  const MAX_FAULT_VERTS = 7200;
  const MAX_FAULT_INDICES = 24000;
  const CURT_V_STEPS = 5;
  const MAX_CURT_VERTS = 11000;
  const MAX_CURT_INDICES = 48000;

  // Each slot holds an independent terrain-conforming fracture + real-crack seams + 3D flame curtains
  // (Slot 0 = primary impacts & craters; Slot 1 = secondary simultaneous fissure, e.g. held charge cracks cooling at feet!)
  function createSlot(withPlates) {
    // ---- Layer 1: Terrain-Conforming Subtle Fracture Bed (38 x 38 grid)
    const bedPosArr = new Float32Array(bedVertCount * 3);
    const bedNorArr = new Float32Array(bedVertCount * 3);
    const bedLocArr = new Float32Array(bedVertCount * 2);
    const bedWxzArr = new Float32Array(bedVertCount * 2);
    const bedSrfArr = new Float32Array(bedVertCount * 4);
    const bedGeo = new THREE.BufferGeometry();
    const attrBedPos = new THREE.BufferAttribute(bedPosArr, 3).setUsage(THREE.DynamicDrawUsage);
    const attrBedNor = new THREE.BufferAttribute(bedNorArr, 3).setUsage(THREE.DynamicDrawUsage);
    const attrBedLoc = new THREE.BufferAttribute(bedLocArr, 2).setUsage(THREE.DynamicDrawUsage);
    const attrBedWxz = new THREE.BufferAttribute(bedWxzArr, 2).setUsage(THREE.DynamicDrawUsage);
    const attrBedSrf = new THREE.BufferAttribute(bedSrfArr, 4).setUsage(THREE.DynamicDrawUsage);
    bedGeo.setAttribute('position', attrBedPos);
    bedGeo.setAttribute('normal', attrBedNor);
    bedGeo.setAttribute('aLocal', attrBedLoc);
    bedGeo.setAttribute('aWorldXZ', attrBedWxz);
    bedGeo.setAttribute('aSurf', attrBedSrf);
    bedGeo.setIndex(bedIdx);

    const bedU = {
      ...earthUniforms(earthLand),
      uT, uFog, uFogD, uSun, uScorchBase, uCrackEdge, uCrackMid, uCrackCore, uIceMode,
      uRadius: { value: 4.5 },
      uHalfLen: { value: 0 },
      uSpread: { value: 0 },
      uFade: { value: 0 },
      uHeat: { value: 1 },
      uSeed: { value: 0.3 },
      uScorchAmt: { value: 0.80 },
    };
    const bedDarkMesh = new THREE.Mesh(
      bedGeo,
      new THREE.ShaderMaterial({
        uniforms: { ...bedU, uGlowPass: { value: 0 } },
        vertexShader: BED_VS,
        fragmentShader: BED_FS,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      }),
    );
    bedDarkMesh.frustumCulled = false;
    bedDarkMesh.renderOrder = 0;
    bedDarkMesh.visible = false;

    const bedGlowMesh = new THREE.Mesh(
      bedGeo,
      new THREE.ShaderMaterial({
        uniforms: { ...bedU, uGlowPass: { value: 1 } },
        vertexShader: BED_VS,
        fragmentShader: BED_FS,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      }),
    );
    bedGlowMesh.frustumCulled = false;
    bedGlowMesh.renderOrder = 1;
    bedGlowMesh.visible = false;
    object.add(bedDarkMesh, bedGlowMesh);

    // ---- Layer 2: Razor-Fine Real Crack Seams (extracted from dry-plates.json)
    const fltPosArr = new Float32Array(MAX_FAULT_VERTS * 3);
    const fltUvHArr = new Float32Array(MAX_FAULT_VERTS * 3);
    const fltIdxArr = new Uint16Array(MAX_FAULT_INDICES);
    const faultGeo = new THREE.BufferGeometry();
    const attrFltPos = new THREE.BufferAttribute(fltPosArr, 3).setUsage(THREE.DynamicDrawUsage);
    const attrFltUvH = new THREE.BufferAttribute(fltUvHArr, 3).setUsage(THREE.DynamicDrawUsage);
    const attrFltIdx = new THREE.BufferAttribute(fltIdxArr, 1).setUsage(THREE.DynamicDrawUsage);
    faultGeo.setAttribute('position', attrFltPos);
    faultGeo.setAttribute('aUvHeat', attrFltUvH);
    faultGeo.setIndex(attrFltIdx);
    faultGeo.setDrawRange(0, 0);

    const faultU = {
      uT, uFog, uFogD, uScorchBase, uCrackEdge, uCrackMid, uCrackCore, uIceMode,
      uFade: { value: 0 },
      uHeatMul: { value: 1 },
      uSpreadDist: { value: 0 },
      uPulseDist: { value: -10.0 },
      uPulseAmt: { value: 0.0 },
    };
    const faultDarkMesh = new THREE.Mesh(
      faultGeo,
      new THREE.ShaderMaterial({
        uniforms: { ...faultU, uGlowPass: { value: 0 } },
        vertexShader: FAULT_VS,
        fragmentShader: FAULT_FS,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      }),
    );
    faultDarkMesh.frustumCulled = false;
    faultDarkMesh.renderOrder = 2;
    faultDarkMesh.visible = false;

    const faultGlowMesh = new THREE.Mesh(
      faultGeo,
      new THREE.ShaderMaterial({
        uniforms: { ...faultU, uGlowPass: { value: 1 } },
        vertexShader: FAULT_VS,
        fragmentShader: FAULT_FS,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
      }),
    );
    faultGlowMesh.frustumCulled = false;
    faultGlowMesh.renderOrder = 3;
    faultGlowMesh.visible = false;
    object.add(faultDarkMesh, faultGlowMesh);

    // ---- Layer 3: Real-Crack 3D UE5 Fissure-Flame / Freezing Cold-Vapor Curtains
    const crtPosArr  = new Float32Array(MAX_CURT_VERTS * 3);
    const crtMetaArr = new Float32Array(MAX_CURT_VERTS * 3);
    const crtDirArr  = new Float32Array(MAX_CURT_VERTS * 3);
    const crtIdxArr  = new Uint16Array(MAX_CURT_INDICES);
    const curtGeo = new THREE.BufferGeometry();
    const attrCrtPos  = new THREE.BufferAttribute(crtPosArr, 3).setUsage(THREE.DynamicDrawUsage);
    const attrCrtMeta = new THREE.BufferAttribute(crtMetaArr, 3).setUsage(THREE.DynamicDrawUsage);
    const attrCrtDir  = new THREE.BufferAttribute(crtDirArr, 3).setUsage(THREE.DynamicDrawUsage);
    const attrCrtIdx  = new THREE.BufferAttribute(crtIdxArr, 1).setUsage(THREE.DynamicDrawUsage);
    curtGeo.setAttribute('position', attrCrtPos);
    curtGeo.setAttribute('aCurtMeta', attrCrtMeta);
    curtGeo.setAttribute('aCurtDir', attrCrtDir);
    curtGeo.setIndex(attrCrtIdx);
    curtGeo.setDrawRange(0, 0);

    const curtU = {
      uBlackbody: { value: blackbodyTex },
      uT, uFog, uFogD, uCrackEdge, uCrackMid, uCrackCore, uTint, uIceMode,
      uFade: { value: 0 },
      uHeatMul: { value: 1 },
      uSpreadDist: { value: 0 },
      uFlameScale: { value: 1 },
      uPulseDist: { value: -10.0 },
      uPulseAmt: { value: 0.0 },
    };
    const curtainDarkMesh = new THREE.Mesh(
      curtGeo,
      new THREE.ShaderMaterial({
        uniforms: { ...curtU, uDarkPass: { value: 1 } },
        vertexShader: CURTAIN_VS,
        fragmentShader: CURTAIN_FS,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
      }),
    );
    curtainDarkMesh.frustumCulled = false;
    curtainDarkMesh.renderOrder = 6;
    curtainDarkMesh.visible = false;

    const curtainGlowMesh = new THREE.Mesh(
      curtGeo,
      new THREE.ShaderMaterial({
        uniforms: { ...curtU, uDarkPass: { value: 0 } },
        vertexShader: CURTAIN_VS,
        fragmentShader: CURTAIN_FS,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    curtainGlowMesh.frustumCulled = false;
    curtainGlowMesh.renderOrder = 7;
    curtainGlowMesh.visible = false;
    object.add(curtainDarkMesh, curtainGlowMesh);

    // ---- Layer 4: Real 3D Terrain-Conforming Heaved Earth / Frozen Ice Plates (slot 0 only)
    let plateU = null;
    let plateMesh = null;
    if (withPlates) {
      plateU = {
        ...earthUniforms(earthLand),
        uT, uSun, uFog, uFogD, uSideCol, uScorchBase, uCrackEdge, uCrackMid, uCrackCore, uRimTint, uIceMode,
        uLamp: { value: lamp ? lamp.at : new THREE.Vector4(0, -100, 0, 1) },
        uLampCol: { value: lamp ? lamp.colour : new THREE.Vector4(1, 1, 1, 0) },
        uAge: { value: 0 },
        uSink: { value: 0 },
        uWob: { value: 0 },
        uUnderSink: { value: 0.34 },
        uHeat: { value: 1.0 },
        uScorch: { value: 0.7 },
      };
      const plateMat = new THREE.ShaderMaterial({
        uniforms: plateU,
        vertexShader: PLATE_VS,
        fragmentShader: PLATE_FS,
        side: THREE.FrontSide,
      });
      plateMesh = new THREE.Mesh(new THREE.BufferGeometry(), plateMat);
      plateMesh.frustumCulled = false;
      plateMesh.renderOrder = 4;
      plateMesh.visible = false;
      object.add(plateMesh);
    }

    return {
      bedPosArr, bedNorArr, bedLocArr, bedWxzArr, bedSrfArr, bedGeo,
      attrBedPos, attrBedNor, attrBedLoc, attrBedWxz, attrBedSrf,
      bedU, bedDarkMesh, bedGlowMesh,
      fltPosArr, fltUvHArr, fltIdxArr, faultGeo, attrFltPos, attrFltUvH, attrFltIdx,
      faultU, faultDarkMesh, faultGlowMesh,
      crtPosArr, crtMetaArr, crtDirArr, crtIdxArr, curtGeo, attrCrtPos, attrCrtMeta, attrCrtDir, attrCrtIdx,
      curtU, curtainDarkMesh, curtainGlowMesh,
      plateU, plateMesh,
      active: null,
      hasPlates: false,
      plateCount: 0,
      faultTriCount: 0,
      flameTriCount: 0,
      activeSeams: [],
    };
  }

  const slots = [createSlot(true), createSlot(false)];
  const getSlot = (i) => slots[i === 1 ? 1 : 0];

  function extractOrigin(origin) {
    if (!origin) return [0, sampleHeight(0, 0), 0];
    if (Array.isArray(origin)) {
      return [origin[0], Number.isFinite(origin[1]) ? origin[1] : sampleHeight(origin[0], origin[2]), origin[2]];
    }
    const x = origin.x || 0;
    const z = origin.z || 0;
    return [x, Number.isFinite(origin.y) ? origin.y : sampleHeight(x, z), z];
  }

  // ==========================================================================
  // Real Crack Graph Extractor — reads dry-plates.json polygons directly!
  // Welds shared plate boundary vertices into a topological crack graph where
  // every edge lies dead-center inside the real ground cracks.
  // ==========================================================================
  function buildRealCrackGraph(ox, oz, searchRadius) {
    const cells = earthLand.platesAround(ox + wOffX, oz + wOffZ, 0, searchRadius);
    if (!cells.length) return null;

    const nodes = [];
    const cellSize = 0.16;
    const grid = new Map();

    function getNode(x, z) {
      const gx = Math.floor(x / cellSize);
      const gz = Math.floor(z / cellSize);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const arr = grid.get(`${gx + dx},${gz + dz}`);
          if (!arr) continue;
          for (const id of arr) {
            const nd = nodes[id];
            if (Math.hypot(nd.x - x, nd.z - z) < 0.13) {
              nd.sx += x; nd.sz += z; nd.c++;
              nd.x = nd.sx / nd.c;
              nd.z = nd.sz / nd.c;
              return id;
            }
          }
        }
      }
      const id = nodes.length;
      nodes.push({ id, x, z, sx: x, sz: z, c: 1, adj: [] });
      const key = `${gx},${gz}`;
      let bucket = grid.get(key);
      if (!bucket) { bucket = []; grid.set(key, bucket); }
      bucket.push(id);
      return id;
    }

    const edgeSet = new Set();
    for (const cell of cells) {
      const ids = cell.pts.map(([ex, ez]) => getNode(ex - wOffX, ez - wOffZ));
      for (let i = 0; i < ids.length; i++) {
        const a = ids[i];
        const b = ids[(i + 1) % ids.length];
        if (a === b) continue;
        const key = a < b ? `${a}_${b}` : `${b}_${a}`;
        if (!edgeSet.has(key)) {
          edgeSet.add(key);
          nodes[a].adj.push(b);
          nodes[b].adj.push(a);
        }
      }
    }

    function nearestNode(tx, tz) {
      let bestId = -1;
      let bestD = Infinity;
      for (let i = 0; i < nodes.length; i++) {
        const d = Math.hypot(nodes[i].x - tx, nodes[i].z - tz);
        if (d < bestD) { bestD = d; bestId = i; }
      }
      return bestId;
    }

    return { nodes, edgeSet, nearestNode };
  }

  function edgeKey(a, b) {
    return a < b ? `${a}_${b}` : `${b}_${a}`;
  }

  function makeSeamPointHash(polylines) {
    // Spatial hash of active real crack midpoints so 3D plates glow ONLY on edges on active cracks!
    const cellSz = 0.30;
    const map = new Map();
    for (const poly of polylines) {
      const pts = poly.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const mx = (a.x + b.x) * 0.5;
        const mz = (a.z + b.z) * 0.5;
        const h = (a.s + b.s) * 0.5;
        if (h <= 0.08) continue;
        const key = `${Math.floor(mx / cellSz)},${Math.floor(mz / cellSz)}`;
        let arr = map.get(key);
        if (!arr) { arr = []; map.set(key, arr); }
        arr.push(mx, mz, h);
      }
    }
    return {
      heatNear(x, z) {
        const gx = Math.floor(x / cellSz);
        const gz = Math.floor(z / cellSz);
        let best = 0;
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const arr = map.get(`${gx + dx},${gz + dz}`);
            if (!arr) continue;
            for (let k = 0; k < arr.length; k += 3) {
              const d = Math.hypot(arr[k] - x, arr[k + 1] - z);
              if (d < 0.28) {
                const w = (1 - d / 0.28) * arr[k + 2];
                if (w > best) best = w;
              }
            }
          }
        }
        return clamp(best, 0, 1.2);
      },
    };
  }

  // Fallback slim radial cracks only if dry-plates.json has not finished loading yet
  function makeFallbackRadial(ox, oz, { branches = 6, radius = 4.6, flameH = 1.0, staggerBranches = false, tallCenter = false, scale = 1.0 }) {
    const polylines = [];
    const yawOff = rand(0, TAU);
    const half = Math.max(1, Math.floor(branches / 2));
    for (let b = 0; b < branches; b++) {
      const a0 = yawOff + (b / branches) * TAU + rand(-0.22, 0.22);
      const steps = 6;
      const len = radius * rand(0.68, 0.92);
      const pts = [];
      let cx = ox, cz = oz, curA = a0;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const w = mix(0.085, 0.025, u);
        const s = i === steps ? 0.0 : (1.0 - Math.pow(u, 1.6)) * 1.18;
        const fh = i === steps ? 0.0 : flameH * (tallCenter ? Math.pow(1.0 - u, 1.85) : (1.0 - Math.pow(u, 1.35)));
        pts.push({ x: cx, z: cz, w, s, fh });
        curA += rand(-0.34, 0.34);
        const dl = (len / steps) * rand(0.84, 1.16);
        cx += Math.cos(curA) * dl;
        cz += Math.sin(curA) * dl;
      }
      let uStart = 0;
      if (staggerBranches) {
        if (b === 0 || b === half) uStart = 0;
        else if (b === 1 || b === 1 + half) uStart = 0.55 * scale;
        else uStart = 1.05 * scale;
      }
      polylines.push({ pts, uStart });
    }
    return polylines;
  }

  // Extract genuine branching radial crack paths directly along dry-plates.json boundaries!
  function extractRadialRealCracks(ox, oz, {
    branches = 6,
    radius = 4.7,
    scale = 1.0,
    flameH = 1.05,
    coreWeb = false,
    staggerBranches = false,
    tallCenter = false,
  }) {
    const graph = buildRealCrackGraph(ox, oz, radius + 1.4);
    if (!graph) return makeFallbackRadial(ox, oz, { branches, radius, flameH, staggerBranches, tallCenter, scale });

    const { nodes, nearestNode } = graph;
    const startId = nearestNode(ox, oz);
    if (startId < 0) return makeFallbackRadial(ox, oz, { branches, radius, flameH, staggerBranches, tallCenter, scale });

    const usedGlobal = new Set();
    const polylines = [];
    const yawOff = rand(0, TAU);

    function walkBranch(fromId, dirAngle, targetLen, uStart, width0, heat0, fh0, allowForks) {
      const targetDx = Math.cos(dirAngle);
      const targetDz = Math.sin(dirAngle);
      const ids = [fromId];
      const visitedLocal = new Set([fromId]);
      let cur = fromId;
      let prev = -1;
      let walked = 0;

      for (let step = 0; step < 34; step++) {
        const nd = nodes[cur];
        let bestNb = -1;
        let bestScore = -1e9;

        for (const nb of nd.adj) {
          if (nb === prev || visitedLocal.has(nb)) continue;
          const nbd = nodes[nb];
          const dx = nbd.x - nd.x;
          const dz = nbd.z - nd.z;
          const segL = Math.hypot(dx, dz);
          if (segL < 1e-3) continue;
          const ux = dx / segL;
          const uz = dz / segL;

          const align = ux * targetDx + uz * targetDz;
          // Outward progress relative to origin so radial cracks never curl back onto center
          const distCur = Math.hypot(nd.x - ox, nd.z - oz);
          const distNb = Math.hypot(nbd.x - ox, nbd.z - oz);
          const outDelta = (distNb - distCur) / segL;
          if (step > 1 && outDelta < -0.25 && align < 0.25) continue;

          const used = usedGlobal.has(edgeKey(cur, nb));
          const usedPen = used ? (step < 2 ? 0.55 : 1.85) : 0;
          const jitter = (rng() - 0.5) * 0.24;
          const score = align * 1.35 + outDelta * 0.55 - usedPen + jitter;
          if (score > bestScore) {
            bestScore = score;
            bestNb = nb;
          }
        }
        if (bestNb < 0 || bestScore < -0.55) break;

        const nbd = nodes[bestNb];
        const segL = Math.hypot(nbd.x - nd.x, nbd.z - nd.z);
        usedGlobal.add(edgeKey(cur, bestNb));
        visitedLocal.add(bestNb);
        ids.push(bestNb);
        walked += segL;
        prev = cur;
        cur = bestNb;

        if (walked >= targetLen || Math.hypot(nbd.x - ox, nbd.z - oz) >= radius * 1.02) break;
      }

      if (ids.length < 2) return;

      // Convert graph vertex IDs into razor-fine crack polyline with tapered width, heat & flame height
      const pts = [];
      let accum = 0;
      const totalL = Math.max(0.25, walked);
      const forkCandidates = [];
      for (let i = 0; i < ids.length; i++) {
        const nd = nodes[ids[i]];
        if (i > 0) {
          const pnd = nodes[ids[i - 1]];
          accum += Math.hypot(nd.x - pnd.x, nd.z - pnd.z);
        }
        const u = clamp(accum / totalL, 0, 1);
        const w = mix(width0, 0.022 * scale, Math.pow(u, 0.85));
        const s = i === ids.length - 1 ? 0.0 : heat0 * (1.0 - Math.pow(u, 1.55));
        const fh = i === ids.length - 1 ? 0.0 : fh0 * (tallCenter ? Math.pow(1.0 - u, 1.85) : (1.0 - Math.pow(u, 1.28)));
        pts.push({ x: nd.x, z: nd.z, w, s, fh });

        if (allowForks && i >= 2 && i < ids.length - 2 && u > 0.26 && u < 0.72 && nd.adj.length >= 3) {
          forkCandidates.push({ id: ids[i], u, uHere: uStart + accum, wHere: w, sHere: s, fhHere: fh });
        }
      }
      polylines.push({ pts, uStart });

      // Spawn 1-2 secondary forks right off real triple-junction corners!
      if (allowForks && forkCandidates.length > 0) {
        const pick = forkCandidates[Math.floor(rng() * forkCandidates.length)];
        const side = rng() < 0.5 ? 1 : -1;
        const forkAngle = dirAngle + side * rand(0.58, 1.08);
        walkBranch(
          pick.id,
          forkAngle,
          targetLen * rand(0.32, 0.54),
          pick.uHere,
          Math.max(0.045 * scale, pick.wHere * 0.78),
          pick.sHere * 0.90,
          pick.fhHere * 0.76,
          false,
        );
      }
    }

    const half = Math.max(1, Math.floor(branches / 2));
    for (let b = 0; b < branches; b++) {
      const a0 = yawOff + (b / branches) * TAU + rand(-0.22, 0.22);
      const targetLen = radius * rand(0.72, 0.96);
      let uStart = 0;
      if (staggerBranches) {
        if (b === 0 || b === half) uStart = 0;
        else if (b === 1 || b === 1 + half) uStart = 0.55 * scale;
        else uStart = 1.05 * scale;
      }
      walkBranch(startId, a0, targetLen, uStart, 0.092 * scale, 1.20, flameH * rand(0.86, 1.14), true);
    }

    // For heavy craters/slams & high-tier webs, also ignite inner inter-plate seams immediately ringing the heart!
    if (coreWeb) {
      const coreR = radius * 0.44;
      const coreEdges = [];
      for (const nd of nodes) {
        const d0 = Math.hypot(nd.x - ox, nd.z - oz);
        if (d0 > coreR) continue;
        for (const nb of nd.adj) {
          if (nb <= nd.id) continue;
          const k = edgeKey(nd.id, nb);
          if (usedGlobal.has(k)) continue;
          const nbd = nodes[nb];
          const d1 = Math.hypot(nbd.x - ox, nbd.z - oz);
          if (d1 > coreR * 1.08) continue;
          coreEdges.push([nd.id, nb, (d0 + d1) * 0.5]);
        }
      }
      // Chain adjacent core edges into smooth continuous micro-seams (fewer discontinuities, smoother flames!)
      const coreAdj = new Map();
      for (const [a, b] of coreEdges) {
        if (!coreAdj.has(a)) coreAdj.set(a, []);
        if (!coreAdj.has(b)) coreAdj.set(b, []);
        coreAdj.get(a).push(b);
        coreAdj.get(b).push(a);
      }
      const coreUsed = new Set();
      for (const [a, b] of coreEdges) {
        const k0 = edgeKey(a, b);
        if (coreUsed.has(k0)) continue;
        coreUsed.add(k0);
        const chain = [a, b];
        let tail = b;
        for (let step = 0; step < 5; step++) {
          const nbs = coreAdj.get(tail) || [];
          let next = -1;
          for (const cand of nbs) {
            if (!coreUsed.has(edgeKey(tail, cand)) && !chain.includes(cand)) {
              next = cand;
              break;
            }
          }
          if (next < 0) break;
          coreUsed.add(edgeKey(tail, next));
          chain.push(next);
          tail = next;
        }
        const pts = [];
        for (let i = 0; i < chain.length; i++) {
          const nd = nodes[chain[i]];
          const d = Math.hypot(nd.x - ox, nd.z - oz);
          const f = 1.0 - smooth(coreR * 0.35, coreR * 1.08, d);
          const endTaper = chain.length > 2 ? Math.sin(((i + 0.35) / (chain.length - 0.3)) * Math.PI) : 0.85;
          const s = clamp(0.88 * f * (0.45 + 0.55 * endTaper), 0.08, 1.02);
          pts.push({
            x: nd.x, z: nd.z,
            w: (0.044 + 0.024 * f) * scale,
            s,
            fh: flameH * 0.34 * f * endTaper,
          });
        }
        const dStart = Math.hypot(nodes[chain[0]].x - ox, nodes[chain[0]].z - oz);
        polylines.push({ pts, uStart: staggerBranches ? Math.max(dStart, 1.38 * scale) : dStart });
      }
    }

    return polylines;
  }

  // Extract genuine directional cleave trench following REAL dry-plates.json crack boundaries!
  function extractTrenchRealCracks(ox, oz, { length = 11.5, yaw = 0.42, scale = 1.0, flameH = 0.96 }) {
    const halfLen = length * 0.5;
    const dirX = Math.sin(yaw), dirZ = Math.cos(yaw);
    const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);

    const graph = buildRealCrackGraph(ox, oz, halfLen + 2.4);
    if (!graph) {
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const u = i / 10;
        const along = mix(-halfLen, halfLen, u);
        const endFade = Math.sin(u * Math.PI);
        pts.push({
          x: ox + dirX * along, z: oz + dirZ * along,
          w: mix(0.085, 0.032, Math.abs(u - 0.5) * 2) * scale,
          s: i === 0 || i === 10 ? 0 : 1.18 * (0.25 + 0.75 * endFade),
          fh: i === 0 || i === 10 ? 0 : flameH * endFade,
        });
      }
      return [{ pts, uStart: 0 }];
    }

    const { nodes, nearestNode } = graph;
    const startX = ox - dirX * halfLen;
    const startZ = oz - dirZ * halfLen;
    let cur = nearestNode(startX, startZ);
    const usedGlobal = new Set();
    const visited = new Set([cur]);
    const mainIds = [cur];

    for (let step = 0; step < 90; step++) {
      const nd = nodes[cur];
      const alongCur = (nd.x - ox) * dirX + (nd.z - oz) * dirZ;
      if (alongCur >= halfLen - 0.15) break;

      let bestNb = -1;
      let bestScore = -1e9;
      for (const nb of nd.adj) {
        if (visited.has(nb)) continue;
        const nbd = nodes[nb];
        const dx = nbd.x - nd.x;
        const dz = nbd.z - nd.z;
        const segL = Math.hypot(dx, dz);
        if (segL < 1e-3) continue;
        const fwd = (dx * dirX + dz * dirZ) / segL;
        if (fwd < -0.15) continue;
        const latNext = Math.abs((nbd.x - ox) * rightX + (nbd.z - oz) * rightZ);
        const score = fwd * 1.65 - latNext * 0.52 + (rng() - 0.5) * 0.14;
        if (score > bestScore) {
          bestScore = score;
          bestNb = nb;
        }
      }
      if (bestNb < 0) break;
      usedGlobal.add(edgeKey(cur, bestNb));
      visited.add(bestNb);
      mainIds.push(bestNb);
      cur = bestNb;
    }

    const polylines = [];
    const mainPts = [];
    let accum = 0;
    let totalL = 0;
    for (let i = 1; i < mainIds.length; i++) {
      totalL += Math.hypot(nodes[mainIds[i]].x - nodes[mainIds[i - 1]].x, nodes[mainIds[i]].z - nodes[mainIds[i - 1]].z);
    }
    totalL = Math.max(0.5, totalL);

    const spurNodes = [];
    let nextSpurAt = 1.6 * scale;
    for (let i = 0; i < mainIds.length; i++) {
      const nd = nodes[mainIds[i]];
      if (i > 0) accum += Math.hypot(nd.x - nodes[mainIds[i - 1]].x, nd.z - nodes[mainIds[i - 1]].z);
      const u = clamp(accum / totalL, 0, 1);
      const endFade = Math.sin(u * Math.PI);
      const w = Math.max(0.030 * scale, (0.042 + 0.056 * endFade) * scale);
      const s = i === 0 || i === mainIds.length - 1 ? 0.0 : 1.20 * (0.28 + 0.72 * endFade);
      const fh = i === 0 || i === mainIds.length - 1 ? 0.0 : flameH * (0.24 + 0.76 * endFade);
      mainPts.push({ x: nd.x, z: nd.z, w, s, fh });

      if (accum >= nextSpurAt && u > 0.12 && u < 0.88 && nd.adj.length >= 3) {
        spurNodes.push({ id: mainIds[i], uStart: accum, side: spurNodes.length % 2 === 0 ? 1 : -1, s, fh });
        nextSpurAt = accum + rand(1.45, 2.25) * scale;
      }
    }
    polylines.push({ pts: mainPts, uStart: 0 });

    // Herringbone side cracks branching off REAL plate corners along the cleave!
    for (const sp of spurNodes) {
      const targetDx = rightX * sp.side * 0.80 + dirX * 0.60;
      const targetDz = rightZ * sp.side * 0.80 + dirZ * 0.60;
      const targetLen = rand(1.1, 2.1) * scale;
      const ids = [sp.id];
      const visLocal = new Set([sp.id]);
      let sc = sp.id, walked = 0;
      for (let step = 0; step < 12; step++) {
        const nd = nodes[sc];
        let bestNb = -1, bestScore = -1e9;
        for (const nb of nd.adj) {
          if (visLocal.has(nb) || usedGlobal.has(edgeKey(sc, nb))) continue;
          const nbd = nodes[nb];
          const dx = nbd.x - nd.x, dz = nbd.z - nd.z;
          const segL = Math.hypot(dx, dz);
          if (segL < 1e-3) continue;
          const align = (dx * targetDx + dz * targetDz) / segL;
          if (align < 0.10) continue;
          const score = align + (rng() - 0.5) * 0.20;
          if (score > bestScore) { bestScore = score; bestNb = nb; }
        }
        if (bestNb < 0) break;
        usedGlobal.add(edgeKey(sc, bestNb));
        visLocal.add(bestNb);
        walked += Math.hypot(nodes[bestNb].x - nd.x, nodes[bestNb].z - nd.z);
        ids.push(bestNb);
        sc = bestNb;
        if (walked >= targetLen) break;
      }
      if (ids.length < 2) continue;
      const sPts = [];
      let sAcc = 0;
      const sTot = Math.max(0.2, walked);
      for (let j = 0; j < ids.length; j++) {
        const nd = nodes[ids[j]];
        if (j > 0) sAcc += Math.hypot(nd.x - nodes[ids[j - 1]].x, nd.z - nodes[ids[j - 1]].z);
        const su = clamp(sAcc / sTot, 0, 1);
        sPts.push({
          x: nd.x, z: nd.z,
          w: mix(0.056 * scale, 0.022 * scale, su),
          s: j === ids.length - 1 ? 0.0 : sp.s * 0.88 * (1.0 - su),
          fh: j === ids.length - 1 ? 0.0 : sp.fh * 0.70 * (1.0 - Math.pow(su, 1.2)),
        });
      }
      polylines.push({ pts: sPts, uStart: sp.uStart });
    }

    return polylines;
  }

  function buildSlopedBed(slot, ox, oz, { radius, halfLen = 0, yaw = 0 }) {
    const hw = radius * 1.22;
    const hl = (halfLen > 0.05 ? halfLen + radius * 0.60 : radius) * 1.22;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const { bedPosArr, bedNorArr, bedLocArr, bedWxzArr, bedSrfArr, bedGeo,
      attrBedPos, attrBedNor, attrBedLoc, attrBedWxz, attrBedSrf } = slot;

    let k = 0;
    for (let j = 0; j <= BED_SEG; j++) {
      const fv = (j / BED_SEG) * 2 - 1;
      const lz = fv * hl;
      for (let i = 0; i <= BED_SEG; i++) {
        const fu = (i / BED_SEG) * 2 - 1;
        const lx = fu * hw;
        const rx = lx * cy + lz * sy;
        const rz = -lx * sy + lz * cy;
        const wx = ox + rx;
        const wz = oz + rz;
        const wy = sampleHeight(wx, wz);
        getNormal(wx, wz, tmpN);
        const surfW = getSurface(wx, wz, tmpC);

        const p3 = k * 3;
        bedPosArr[p3]     = wx + tmpN[0] * lift;
        bedPosArr[p3 + 1] = wy + tmpN[1] * lift;
        bedPosArr[p3 + 2] = wz + tmpN[2] * lift;
        bedNorArr[p3]     = tmpN[0];
        bedNorArr[p3 + 1] = tmpN[1];
        bedNorArr[p3 + 2] = tmpN[2];

        const p2 = k * 2;
        bedLocArr[p2]     = lx;
        bedLocArr[p2 + 1] = lz;
        bedWxzArr[p2]     = wx + wOffX;
        bedWxzArr[p2 + 1] = wz + wOffZ;

        const p4 = k * 4;
        bedSrfArr[p4]     = tmpC[0];
        bedSrfArr[p4 + 1] = tmpC[1];
        bedSrfArr[p4 + 2] = tmpC[2];
        bedSrfArr[p4 + 3] = surfW;
        k++;
      }
    }
    attrBedPos.needsUpdate = true;
    attrBedNor.needsUpdate = true;
    attrBedLoc.needsUpdate = true;
    attrBedWxz.needsUpdate = true;
    attrBedSrf.needsUpdate = true;
    bedGeo.computeBoundingSphere();
  }

  // Build BOTH:
  //   (1) Razor-fine sloped crack ribbons (`faultGeo`)
  //   (2) Continuous 3D UE5 Fissure-Flame Curtains (`curtGeo`) welded 1:1 into every crack
  //   (3) Exportable `activeSeams` array so `vfx-smoke-aftermath.js` reads the exact same cracks!
  function buildRealSeamsAndFlames(slot, polylines) {
    const { fltPosArr, fltUvHArr, fltIdxArr, faultGeo, attrFltPos, attrFltUvH, attrFltIdx,
      crtPosArr, crtMetaArr, crtDirArr, crtIdxArr, curtGeo, attrCrtPos, attrCrtMeta, attrCrtDir, attrCrtIdx } = slot;
    let fVert = 0, fIdx = 0;
    let cVert = 0, cIdx = 0;
    const faultLift = lift + 0.012;
    const flameLift = lift + 0.008;
    let maxDist = 0.5;
    slot.activeSeams = [];

    for (const poly of polylines) {
      const pts = poly.pts;
      const n = pts.length;
      if (n < 2) continue;

      const nxArr = new Float32Array(n - 1);
      const nzArr = new Float32Array(n - 1);
      const lenArr = new Float32Array(n - 1);
      for (let i = 0; i < n - 1; i++) {
        const dx = pts[i + 1].x - pts[i].x;
        const dz = pts[i + 1].z - pts[i].z;
        const l = Math.hypot(dx, dz) || 1e-4;
        lenArr[i] = l;
        nxArr[i] = -dz / l;
        nzArr[i] = dx / l;
      }
      const mxArr = new Float32Array(n);
      const mzArr = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        if (i === 0) {
          mxArr[i] = nxArr[0]; mzArr[i] = nzArr[0];
        } else if (i === n - 1) {
          mxArr[i] = nxArr[n - 2]; mzArr[i] = nzArr[n - 2];
        } else {
          const sx = nxArr[i - 1] + nxArr[i];
          const sz = nzArr[i - 1] + nzArr[i];
          const sl = Math.hypot(sx, sz);
          if (sl < 1e-3) {
            mxArr[i] = nxArr[i]; mzArr[i] = nzArr[i];
          } else {
            const ux = sx / sl;
            const uz = sz / sl;
            const dot = Math.max(0.55, ux * nxArr[i] + uz * nzArr[i]);
            const sc = Math.min(1.65, 1 / dot);
            mxArr[i] = ux * sc;
            mzArr[i] = uz * sc;
          }
        }
      }

      let uCur = poly.uStart || 0;
      const fRowStart = fVert;
      let fRows = 0;
      const cColStart = cVert;
      let cCols = 0;

      for (let i = 0; i < n - 1; i++) {
        const p0 = pts[i], p1 = pts[i + 1];
        const segLen = lenArr[i];
        const ay = sampleHeight(p0.x, p0.z);
        const by = sampleHeight(p1.x, p1.z);
        const segHeat = (p0.s + p1.s) * 0.5;
        if (segHeat > 0.08 && segLen > 0.04) {
          slot.activeSeams.push({
            ax: p0.x, ay, az: p0.z,
            bx: p1.x, by, bz: p1.z,
            mx: (p0.x + p1.x) * 0.5,
            my: (ay + by) * 0.5,
            mz: (p0.z + p1.z) * 0.5,
            nx: nxArr[i], nz: nzArr[i],
            len: segLen,
            heat: segHeat,
            u0: uCur,
            u1: uCur + segLen,
          });
        }

        const subSteps = Math.max(1, Math.min(4, Math.ceil(segLen / 0.34)));
        const kStart = i === 0 ? 0 : 1;

        for (let k = kStart; k <= subSteps; k++) {
          const t = k / subSteps;
          const bx = mix(p0.x, p1.x, t);
          const bz = mix(p0.z, p1.z, t);
          const mx = mix(mxArr[i], mxArr[i + 1], t);
          const mz = mix(mzArr[i], mzArr[i + 1], t);
          // Razor-fine half-width directly from real crack data (approx 0.04..0.11 m!)
          const hw = mix(p0.w, p1.w, t) * 1.38;
          const uM = uCur + segLen * t;
          const s = mix(p0.s, p1.s, t);
          const fh = mix(p0.fh || 0, p1.fh || 0, t);
          if (uM > maxDist) maxDist = uM;

          // 1) Crack seam 3-vertex cross section (-1, 0, +1) draped on real terrain heightAt
          if (fVert + 3 <= MAX_FAULT_VERTS) {
            for (let col = 0; col < 3; col++) {
              const side = col - 1;
              const wx = bx + mx * side * hw;
              const wz = bz + mz * side * hw;
              const wy = sampleHeight(wx, wz);
              getNormal(wx, wz, tmpN);
              const o3 = fVert * 3;
              fltPosArr[o3]     = wx + tmpN[0] * faultLift;
              fltPosArr[o3 + 1] = wy + tmpN[1] * faultLift;
              fltPosArr[o3 + 2] = wz + tmpN[2] * faultLift;
              fltUvHArr[o3]     = side;
              fltUvHArr[o3 + 1] = uM;
              fltUvHArr[o3 + 2] = s;
              fVert++;
            }
            fRows++;
          }

          // 2) Welded 3D Fissure-Flame Curtain column (v = 0 .. 1 anchored strictly on real crack!)
          const vertsPerCol = CURT_V_STEPS + 1;
          if (cVert + vertsPerCol <= MAX_CURT_VERTS) {
            const byCenter = sampleHeight(bx, bz) + flameLift;
            const mLen = Math.hypot(mx, mz) || 1;
            const unx = mx / mLen;
            const unz = mz / mLen;
            for (let iv = 0; iv <= CURT_V_STEPS; iv++) {
              const v = iv / CURT_V_STEPS;
              const o3 = cVert * 3;
              crtPosArr[o3]      = bx;
              crtPosArr[o3 + 1]  = byCenter;
              crtPosArr[o3 + 2]  = bz;
              crtMetaArr[o3]     = uM;
              crtMetaArr[o3 + 1] = v;
              crtMetaArr[o3 + 2] = s;
              crtDirArr[o3]      = unx;
              crtDirArr[o3 + 1]  = fh;
              crtDirArr[o3 + 2]  = unz;
              cVert++;
            }
            cCols++;
          }
        }
        uCur += segLen;
      }

      for (let r = 0; r < fRows - 1; r++) {
        if (fIdx + 12 > MAX_FAULT_INDICES) break;
        const a0 = fRowStart + r * 3;
        const b0 = a0 + 3;
        fltIdxArr[fIdx++] = a0;     fltIdxArr[fIdx++] = a0 + 1; fltIdxArr[fIdx++] = b0;
        fltIdxArr[fIdx++] = a0 + 1; fltIdxArr[fIdx++] = b0 + 1; fltIdxArr[fIdx++] = b0;
        fltIdxArr[fIdx++] = a0 + 1; fltIdxArr[fIdx++] = a0 + 2; fltIdxArr[fIdx++] = b0 + 1;
        fltIdxArr[fIdx++] = a0 + 2; fltIdxArr[fIdx++] = b0 + 2; fltIdxArr[fIdx++] = b0 + 1;
      }

      const vStride = CURT_V_STEPS + 1;
      for (let c = 0; c < cCols - 1; c++) {
        if (cIdx + CURT_V_STEPS * 6 > MAX_CURT_INDICES) break;
        const colA = cColStart + c * vStride;
        const colB = colA + vStride;
        for (let iv = 0; iv < CURT_V_STEPS; iv++) {
          const a = colA + iv;
          const b = colB + iv;
          const d = colA + iv + 1;
          const e = colB + iv + 1;
          crtIdxArr[cIdx++] = a; crtIdxArr[cIdx++] = d; crtIdxArr[cIdx++] = b;
          crtIdxArr[cIdx++] = b; crtIdxArr[cIdx++] = d; crtIdxArr[cIdx++] = e;
        }
      }
    }

    attrFltPos.needsUpdate = true;
    attrFltUvH.needsUpdate = true;
    attrFltIdx.needsUpdate = true;
    faultGeo.setDrawRange(0, fIdx);
    faultGeo.computeBoundingSphere();
    slot.faultTriCount = Math.floor(fIdx / 3);

    attrCrtPos.needsUpdate = true;
    attrCrtMeta.needsUpdate = true;
    attrCrtDir.needsUpdate = true;
    attrCrtIdx.needsUpdate = true;
    curtGeo.setDrawRange(0, cIdx);
    curtGeo.computeBoundingSphere();
    slot.flameTriCount = Math.floor(cIdx / 3);

    return maxDist;
  }

  function buildSlopedPlates(slot, ox, oz, { rInner, rOuter, scale = 1.0, maxHeave = 0.28, maxTilt = 0.34, depth = 0.42 }, seamHash) {
    if (!slot.plateMesh) {
      slot.hasPlates = false;
      slot.plateCount = 0;
      return;
    }
    const rawCells = earthLand.platesAround(ox + wOffX, oz + wOffZ, rInner, rOuter);
    if (!rawCells.length) {
      slot.hasPlates = false;
      slot.plateCount = 0;
      slot.plateMesh.visible = false;
      return;
    }

    const pos = [], nor = [], piv = [], ax = [], mot = [], srf = [], ea = [], slp = [], idx = [];
    const pushVert = (x, y, z, nx, ny, nz, px, py, pz, when, tx, ty, tz, tilt, heave, dice, isSide, down, cr, cg, cb, sw, ex, ez, snx, sny, snz) => {
      pos.push(x, y, z);
      nor.push(nx, ny, nz);
      piv.push(px, py, pz, when);
      ax.push(tx, ty, tz, tilt);
      mot.push(heave, dice, isSide, down);
      srf.push(cr, cg, cb, sw);
      ea.push(ex, ez);
      slp.push(snx, sny, snz);
      return pos.length / 3 - 1;
    };

    const gap = 0.030 * scale;
    let built = 0;
    for (const cell of rawCells) {
      const cx = cell.cx - wOffX;
      const cz = cell.cz - wOffZ;
      const dxC = cx - ox;
      const dzC = cz - oz;
      const dist = Math.hypot(dxC, dzC);
      const frac = clamp((dist - rInner) / Math.max(0.25, rOuter - rInner), 0, 1);

      const cy = sampleHeight(cx, cz);
      const cNorm = getNormal(cx, cz, [0, 1, 0]);
      const cCol = [0.5, 0.5, 0.5];
      const cSw = getSurface(cx, cz, cCol);

      const localGap = gap * (0.40 + 0.80 * (1.0 - frac));
      const pts = [];
      for (const [ex, ez] of cell.pts) {
        const lx = ex - wOffX;
        const lz = ez - wOffZ;
        const dx = lx - cx;
        const dz = lz - cz;
        const d = Math.hypot(dx, dz) || 1;
        const pull = Math.max(0, d - localGap) / d;
        const vx = cx + dx * pull;
        const vz = cz + dz * pull;
        const vy = sampleHeight(vx, vz);
        const vCol = [0.5, 0.5, 0.5];
        const vSw = getSurface(vx, vz, vCol);
        pts.push({ vx, vy, vz, lx, lz, ex, ez, col: vCol, sw: vSw });
      }
      if (pts.length < 3) continue;

      const rLen = dist > 1e-3 ? dist : 1;
      const radX = dxC / rLen;
      const radZ = dzC / rLen;
      let tx = -radZ;
      let tz = radX;
      const dotSN = tx * cNorm[0] + tz * cNorm[2];
      let ty = -dotSN * cNorm[1];
      const tLen = Math.hypot(tx, ty, tz) || 1;
      tx /= tLen; ty /= tLen; tz /= tLen;

      const dice = rng();
      const rimFall = Math.pow(1.0 - frac, 1.45);
      const thick = (0.012 + (0.068 + dice * 0.052) * rimFall) * scale;
      const heaveH = maxHeave * rimFall * (0.76 + 0.48 * rng());
      const tiltAng = maxTilt * Math.pow(1.0 - frac, 1.20) * (0.76 + 0.48 * rng());
      const when = 0.02 + frac * 0.14 + rng() * 0.05;
      const footDepth = (0.14 + depth * rimFall) * scale;
      const seamHeatMask = 1.0 - smooth(0.34, 0.80, frac);

      const topCenter = pushVert(
        cx + cNorm[0] * thick, cy + cNorm[1] * thick, cz + cNorm[2] * thick,
        cNorm[0], cNorm[1], cNorm[2],
        cx, cy, cz, when, tx, ty, tz, tiltAng, heaveH, frac, 0, 0,
        cCol[0], cCol[1], cCol[2], cSw, cell.cx, cell.cz,
        cNorm[0], cNorm[1], cNorm[2],
      );
      const topRing = [];
      for (const pt of pts) {
        const pN = getNormal(pt.vx, pt.vz, [0, 1, 0]);
        topRing.push(pushVert(
          pt.vx + pN[0] * thick, pt.vy + pN[1] * thick, pt.vz + pN[2] * thick,
          pN[0], pN[1], pN[2],
          cx, cy, cz, when, tx, ty, tz, tiltAng, heaveH, frac, 0, 0,
          pt.col[0], pt.col[1], pt.col[2], pt.sw, pt.ex, pt.ez,
          cNorm[0], cNorm[1], cNorm[2],
        ));
      }
      const pA = pts[0], pB = pts[1];
      const crossY = (pA.vx - cx) * (pB.vz - cz) - (pA.vz - cz) * (pB.vx - cx);
      const flipTop = crossY > 0;
      for (let i = 0; i < pts.length; i++) {
        const iNext = (i + 1) % pts.length;
        if (flipTop) idx.push(topCenter, topRing[iNext], topRing[i]);
        else idx.push(topCenter, topRing[i], topRing[iNext]);
      }

      // Vertical fracture walls: glow brightest on edges actually touching active real crack seams!
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        let nx = b.vz - a.vz;
        let nz = -(b.vx - a.vx);
        const nl = Math.hypot(nx, nz) || 1;
        nx /= nl; nz /= nl;
        if (nx * ((a.vx + b.vx) * 0.5 - cx) + nz * ((a.vz + b.vz) * 0.5 - cz) < 0) {
          nx = -nx; nz = -nz;
        }
        const edgeMidX = (a.lx + b.lx) * 0.5;
        const edgeMidZ = (a.lz + b.lz) * 0.5;
        const seamNear = seamHash ? seamHash.heatNear(edgeMidX, edgeMidZ) : 0.4;
        const inward = clamp(0.35 - (nx * radX + nz * radZ) * 0.55, 0.08, 0.95);
        const wallGlow = clamp(seamHeatMask * Math.max(inward * 0.45, seamNear * 1.05), 0.0, 1.0);
        const nA = getNormal(a.vx, a.vz, [0, 1, 0]);
        const nB = getNormal(b.vx, b.vz, [0, 1, 0]);
        const vA = pushVert(
          a.vx + nA[0] * thick, a.vy + nA[1] * thick, a.vz + nA[2] * thick,
          nx, 0.12, nz,
          cx, cy, cz, when, tx, ty, tz, tiltAng, heaveH, dice, 1, 0,
          0, 0, 0, 0, a.ex, a.ez, cNorm[0], cNorm[1], cNorm[2],
        );
        const vB = pushVert(
          b.vx + nB[0] * thick, b.vy + nB[1] * thick, b.vz + nB[2] * thick,
          nx, 0.12, nz,
          cx, cy, cz, when, tx, ty, tz, tiltAng, heaveH, dice, 1, 0,
          0, 0, 0, 0, b.ex, b.ez, cNorm[0], cNorm[1], cNorm[2],
        );
        const vC = pushVert(
          a.vx - nA[0] * footDepth, a.vy - nA[1] * footDepth, a.vz - nA[2] * footDepth,
          nx, 0.0, nz,
          cx, cy, cz, when, tx, ty, tz, tiltAng, heaveH, dice, 1, wallGlow,
          0, 0, 0, 0, a.ex, a.ez, cNorm[0], cNorm[1], cNorm[2],
        );
        const vD = pushVert(
          b.vx - nB[0] * footDepth, b.vy - nB[1] * footDepth, b.vz - nB[2] * footDepth,
          nx, 0.0, nz,
          cx, cy, cz, when, tx, ty, tz, tiltAng, heaveH, dice, 1, wallGlow,
          0, 0, 0, 0, b.ex, b.ez, cNorm[0], cNorm[1], cNorm[2],
        );
        const ex1 = b.vx - a.vx, ez1 = b.vz - a.vz;
        const sideCross = ex1 * nz - ez1 * nx;
        if (sideCross >= 0) idx.push(vA, vC, vB, vB, vC, vD);
        else idx.push(vA, vB, vC, vB, vD, vC);
      }
      built++;
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aPivot', new THREE.Float32BufferAttribute(piv, 4));
    g.setAttribute('aAxis', new THREE.Float32BufferAttribute(ax, 4));
    g.setAttribute('aMotion', new THREE.Float32BufferAttribute(mot, 4));
    g.setAttribute('aSurf', new THREE.Float32BufferAttribute(srf, 4));
    g.setAttribute('aEarth', new THREE.Float32BufferAttribute(ea, 2));
    g.setAttribute('aSlopeN', new THREE.Float32BufferAttribute(slp, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    slot.plateMesh.geometry.dispose();
    slot.plateMesh.geometry = g;
    slot.plateU.uUnderSink.value = 0.36 * scale;
    slot.hasPlates = idx.length > 0;
    slot.plateCount = built;
  }

  function startFracture(slotIdx, ox, oy, oz, {
    radius = 4.6,
    halfLen = 0,
    yaw = 0,
    duration = 5.4,
    spreadTime = 0.28,
    heat = 1.18,
    scorchAmt = 0.80,
    flameScale = 1.0,
    polylines = [],
    plates = null,
    held = false,
    spread = 0.18,
  }) {
    const slot = getSlot(slotIdx);
    buildSlopedBed(slot, ox, oz, { radius, halfLen, yaw });
    const maxDist = buildRealSeamsAndFlames(slot, polylines);
    if (plates && slot.plateMesh) {
      const seamHash = makeSeamPointHash(polylines);
      buildSlopedPlates(slot, ox, oz, plates, seamHash);
    } else {
      slot.hasPlates = false;
      slot.plateCount = 0;
      if (slot.plateMesh) slot.plateMesh.visible = false;
    }

    slot.bedU.uRadius.value = radius;
    slot.bedU.uHalfLen.value = halfLen;
    slot.bedU.uSeed.value = rng();
    slot.bedU.uScorchAmt.value = scorchAmt;
    slot.faultU.uPulseAmt.value = 0.0;
    slot.faultU.uPulseDist.value = -10.0;
    slot.curtU.uPulseAmt.value = 0.0;
    slot.curtU.uPulseDist.value = -10.0;

    slot.active = {
      x: ox, y: oy, z: oz,
      radius: halfLen > 0.05 ? Math.max(radius, halfLen) : radius,
      life: duration,
      t: 0,
      spreadTime,
      heat,
      maxDist,
      scorchAmt,
      flameScale,
      mode: held ? 'held' : 'timed',
      // Held-charge smoothed targets & inward heat pulse state
      curSpread: held ? spread : 0,
      tgtSpread: held ? spread : 1,
      curHeat: heat,
      tgtHeat: heat,
      curFlame: flameScale,
      tgtFlame: flameScale,
      curFade: 0,
      curSpreadDist: held ? mix(0.25, maxDist + 0.55, spread) : 0.25,
      pulse: null,
      coolT: 0,
      coolDur: 0.42,
      coolStartHeat: heat,
      coolStartFlame: flameScale,
      coolStartFade: 1,
    };
  }

  // --------------------------------------------------------------------------
  // 5 Modular Presets (all driven by real dry-plates.json crack boundaries!)
  // --------------------------------------------------------------------------

  /** 1) `fissure`: Razor-thin real plate-boundary cracks + leaping real-crack flames */
  function fissure(origin, opts = {}) {
    if (opts.palette) setPalette(opts.palette);
    const [ox, oy, oz] = extractOrigin(origin);
    const sc = opts.scale ?? 1.0;
    const radius = (opts.radius ?? 4.7) * sc;
    const branches = opts.branches ?? 6;
    const coreWeb = opts.coreWeb ?? true;
    const flameH = (opts.flameH ?? 1.28) * sc;
    const polylines = extractRadialRealCracks(ox, oz, {
      branches,
      radius,
      scale: sc,
      flameH,
      coreWeb,
      staggerBranches: !!opts.staggerBranches,
      tallCenter: !!opts.tallCenter,
    });
    startFracture(opts.slot ?? 0, ox, oy, oz, {
      radius: radius * 0.90,
      duration: opts.duration ?? 5.4,
      spreadTime: opts.spreadTime ?? 0.26,
      heat: opts.heat ?? 1.20,
      scorchAmt: opts.scorchAmt ?? 0.76,
      flameScale: opts.flames === false ? 0 : (opts.flameScale ?? 1.08),
      polylines,
      held: !!opts.held,
      spread: opts.spread ?? 0.18,
      plates: opts.heavePlates
        ? { rInner: radius * 0.22, rOuter: radius * 0.68, scale: sc, maxHeave: 0.14 * sc, maxTilt: 0.16, depth: 0.34 }
        : null,
    });
  }

  /** 2) `crater`: Heavy slam — 3D heaved terrain slabs + real inter-plate seam cracks & flames */
  function crater(origin, opts = {}) {
    if (opts.palette) setPalette(opts.palette);
    const [ox, oy, oz] = extractOrigin(origin);
    const sc = opts.scale ?? 1.0;
    const radius = (opts.radius ?? 4.8) * sc;
    const polylines = extractRadialRealCracks(ox, oz, {
      branches: opts.branches ?? 7, radius: radius * 0.98, scale: sc, flameH: 1.38 * sc, coreWeb: true,
    });
    startFracture(opts.slot ?? 0, ox, oy, oz, {
      radius,
      duration: opts.duration ?? 5.6,
      spreadTime: opts.spreadTime ?? 0.22,
      heat: 1.26,
      scorchAmt: 0.84,
      flameScale: opts.flames === false ? 0 : 1.12,
      polylines,
      plates: {
        rInner: radius * 0.16,
        rOuter: radius * 0.68,
        scale: sc,
        maxHeave: 0.28 * sc,
        maxTilt: 0.34,
        depth: 0.42,
      },
    });
  }

  /** 3) `trench`: Directional cleave following REAL plate boundaries + real-crack fire wall */
  function trench(origin, opts = {}) {
    if (opts.palette) setPalette(opts.palette);
    const [ox, oy, oz] = extractOrigin(origin);
    const sc = opts.scale ?? 1.0;
    const len = (opts.length ?? 11.5) * sc;
    const halfLen = len * 0.5;
    const yaw = opts.yaw ?? 0.42;
    const polylines = extractTrenchRealCracks(ox, oz, {
      length: len, yaw, scale: sc, flameH: 1.32 * sc,
    });
    startFracture(opts.slot ?? 0, ox, oy, oz, {
      radius: 1.75 * sc,
      halfLen,
      yaw,
      duration: opts.duration ?? 5.4,
      spreadTime: opts.spreadTime ?? 0.30,
      heat: 1.20,
      scorchAmt: 0.78,
      flameScale: opts.flames === false ? 0 : 1.08,
      polylines,
      plates: null, // slashes/cleaves never burst into rock slabs
    });
  }

  /** 4) `rift`: Arcane/ice glowing real-crack web + gentle ethereal flame wisps */
  function rift(origin, opts = {}) {
    if (opts.palette) setPalette(opts.palette);
    const [ox, oy, oz] = extractOrigin(origin);
    const sc = opts.scale ?? 1.0;
    const radius = (opts.radius ?? 5.2) * sc;
    const polylines = extractRadialRealCracks(ox, oz, {
      branches: opts.branches ?? 6, radius: radius * 0.90, scale: sc, flameH: 0.88 * sc, coreWeb: false,
    });
    startFracture(opts.slot ?? 0, ox, oy, oz, {
      radius: radius * 0.92,
      duration: opts.duration ?? 5.6,
      spreadTime: opts.spreadTime ?? 0.28,
      heat: 1.18,
      scorchAmt: 0.60,
      flameScale: opts.flames === false ? 0 : 0.85,
      polylines,
      plates: null,
    });
  }

  /** 5) `impactToAftermath`: Heavy ultimate slam — 3D slabs + real inter-plate cracks & blazing curtains */
  function impactToAftermath(origin, opts = {}) {
    if (opts.palette) setPalette(opts.palette);
    const [ox, oy, oz] = extractOrigin(origin);
    const sc = opts.scale ?? 1.0;
    const radius = (opts.radius ?? 5.1) * sc;
    const polylines = extractRadialRealCracks(ox, oz, {
      branches: opts.branches ?? 7, radius, scale: sc, flameH: 1.48 * sc, coreWeb: true,
    });
    startFracture(opts.slot ?? 0, ox, oy, oz, {
      radius,
      duration: opts.duration ?? 5.6,
      spreadTime: opts.spreadTime ?? 0.20,
      heat: 1.30,
      scorchAmt: 0.88,
      flameScale: opts.flames === false ? 0 : 1.18,
      polylines,
      plates: {
        rInner: radius * 0.16,
        rOuter: radius * 0.72,
        scale: sc,
        maxHeave: 0.34 * sc,
        maxTilt: 0.38,
        depth: 0.46,
      },
    });
  }

  // ---- Held-charge controls (spread held to charge, inward heat pulse, smooth cooling on release) ----
  function setCharge(slotIdx = 0, { spread, heat, flameScale, scorchAmt } = {}) {
    const slot = getSlot(slotIdx);
    const a = slot.active;
    if (!a || a.mode !== 'held') return;
    if (spread !== undefined) a.tgtSpread = clamp(spread, 0.04, 1.0);
    if (heat !== undefined) a.tgtHeat = Math.max(0, heat);
    if (flameScale !== undefined) a.tgtFlame = Math.max(0, flameScale);
    if (scorchAmt !== undefined) {
      a.scorchAmt = scorchAmt;
      slot.bedU.uScorchAmt.value = scorchAmt;
    }
  }

  function pulseInward(slotIdx = 0, { duration = 0.28, strength = 1.20 } = {}) {
    const slot = getSlot(slotIdx);
    const a = slot.active;
    if (!a) return;
    a.pulse = {
      t: 0,
      dur: Math.max(0.08, duration),
      strength,
      fromDist: Math.max(1.15, a.curSpreadDist),
    };
  }

  function cool(slotIdx = 0, { duration = 0.42, dimHalf = 0 } = {}) {
    const slot = getSlot(slotIdx);
    const a = slot.active;
    if (!a || a.mode === 'cooling') return;
    a.mode = 'cooling';
    a.coolT = 0;
    a.coolDur = Math.max(0.15, duration);
    a.coolDimHalf = Math.max(0, dimHalf);
    a.coolStartHeat = a.curHeat;
    a.coolStartFlame = a.curFlame;
    a.coolStartFade = Math.max(0.15, a.curFade);
    a.pulse = null;
  }

  function setPalette(idOrObj) {
    const next = typeof idOrObj === 'string' ? GROUND_FRACTURE_PALETTES[idOrObj] : idOrObj;
    if (!next) return pal;
    pal = next;
    uScorchBase.value.set(...pal.scorchBase);
    uSideCol.value.set(...pal.sideCol);
    uCrackEdge.value.set(...pal.crackEdge);
    uCrackMid.value.set(...pal.crackMid);
    uCrackCore.value.set(...pal.crackCore);
    uRimTint.value.set(...pal.rimTint);
    uTint.value = pal.flameTint ?? 0.5;
    uIceMode.value = pal.iceMode ?? 0;
    return pal;
  }

  function setSunDir(v3) {
    if (!v3) return;
    sun.copy(v3).normalize();
    uSun.value.copy(sun);
  }

  function setFog({ colour, density } = {}) {
    if (colour != null) {
      fogCol.set(colour);
      uFog.value.set(fogCol.r, fogCol.g, fogCol.b);
    }
    if (density != null) uFogD.value = density;
  }

  function setSurfaceSampler({ heightAt: h, normalAt: n = null, surfaceColorAt: s = null, worldOffset: wo = null } = {}) {
    if (h) sampleHeight = h;
    sampleNormal = n;
    sampleSurfCol = s;
    if (wo) {
      wOffX = wo[0] || 0;
      wOffZ = wo[1] || 0;
    }
  }

  function setFlamesVisible(v) {
    showFlamesUser = !!v;
    if (!showFlamesUser) {
      for (const s of slots) {
        s.curtainDarkMesh.visible = false;
        s.curtainGlowMesh.visible = false;
      }
    }
  }

  function clearSlot(slotIdx = 0) {
    const s = getSlot(slotIdx);
    s.active = null;
    s.hasPlates = false;
    s.plateCount = 0;
    s.faultTriCount = 0;
    s.flameTriCount = 0;
    s.activeSeams = [];
    s.bedDarkMesh.visible = false;
    s.bedGlowMesh.visible = false;
    s.faultDarkMesh.visible = false;
    s.faultGlowMesh.visible = false;
    s.curtainDarkMesh.visible = false;
    s.curtainGlowMesh.visible = false;
    if (s.plateMesh) s.plateMesh.visible = false;
    s.faultGeo.setDrawRange(0, 0);
    s.curtGeo.setDrawRange(0, 0);
    s.faultU.uPulseAmt.value = 0.0;
    s.curtU.uPulseAmt.value = 0.0;
  }

  function clear() {
    for (let i = 0; i < slots.length; i++) clearSlot(i);
  }

  function updateSlot(slotIdx, dt) {
    const s = slots[slotIdx];
    const a = s.active;
    if (!a) return;

    a.t += dt;

    let spread = 1;
    let fade = 1;
    let heatCool = a.heat;
    let flameFade = 1;
    let flameScale = a.flameScale;
    let spreadDist = a.maxDist + 0.65;

    if (a.mode === 'held') {
      const kRate = Math.min(1, dt * 6.5);
      a.curSpread += (a.tgtSpread - a.curSpread) * kRate;
      a.curHeat += (a.tgtHeat - a.curHeat) * Math.min(1, dt * 7.5);
      a.curFlame += (a.tgtFlame - a.curFlame) * Math.min(1, dt * 6.0);
      spread = a.curSpread;
      fade = smooth(0.0, 0.14, a.t);
      a.curFade = fade;
      heatCool = a.curHeat;
      spreadDist = mix(0.28, a.maxDist + 0.55, spread);
      a.curSpreadDist = spreadDist;
      flameFade = fade * smooth(0.01, 0.12, a.curFlame);
      flameScale = a.curFlame;
    } else if (a.mode === 'cooling') {
      a.coolT += dt;
      const cu = clamp(a.coolT / a.coolDur, 0, 1);
      if (cu >= 1) {
        clearSlot(slotIdx);
        return;
      }
      spread = a.curSpread;
      spreadDist = a.curSpreadDist;
      if (a.coolDimHalf > 0) {
        // Dim by half in dimHalf (~0.10 s) and clear cleanly to zero before a.coolDur (~0.56 s)
        const fast = Math.pow(0.5, a.coolT / a.coolDimHalf);
        const tailCut = 1.0 - smooth(0.52, 1.0, cu);
        heatCool = a.coolStartHeat * fast * (1.0 - smooth(0.32, 0.72, cu));
        flameScale = a.coolStartFlame * fast * (1.0 - smooth(0.28, 0.65, cu));
        flameFade = a.coolStartFade * fast * (1.0 - smooth(0.28, 0.68, cu));
        fade = a.coolStartFade * Math.pow(0.5, a.coolT / (a.coolDimHalf * 1.45)) * tailCut;
      } else {
        heatCool = a.coolStartHeat * (1.0 - smooth(0.0, 0.78, cu));
        flameScale = a.coolStartFlame * (1.0 - smooth(0.0, 0.72, cu));
        flameFade = a.coolStartFade * (1.0 - smooth(0.0, 0.74, cu));
        fade = a.coolStartFade * (1.0 - smooth(0.45, 1.0, cu));
      }
    } else {
      if (a.t >= a.life) {
        clearSlot(slotIdx);
        return;
      }
      const u = a.t / a.life;
      spread = smooth(0, 1, clamp(a.t / a.spreadTime, 0, 1));
      fade = smooth(0.0, 0.08, u) * (1.0 - smooth(0.68, 1.0, u));
      heatCool = a.heat * (1.0 - smooth(0.28, 0.96, u) * 0.58);
      spreadDist = mix(0.25, a.maxDist + 0.65, spread);
      a.curSpread = spread;
      a.curSpreadDist = spreadDist;
      a.curHeat = heatCool;
      a.curFade = fade;
      flameFade = smooth(0.02, 0.14, u) * (1.0 - smooth(0.62, 0.96, u));
      flameScale = a.flameScale * (1.0 - smooth(0.45, 0.98, u) * 0.35);
      a.curFlame = flameScale;
    }

    // Optional inward heat-pulse wave travelling along cracks toward origin (uM = fromDist -> 0)
    let pulseAmt = 0.0;
    let pulseDist = -10.0;
    if (a.pulse) {
      a.pulse.t += dt;
      const pu = a.pulse.t / a.pulse.dur;
      if (pu >= 1.0) {
        a.pulse = null;
      } else {
        pulseDist = mix(a.pulse.fromDist, 0.0, pu * pu * (3 - 2 * pu));
        pulseAmt = Math.sin(pu * Math.PI) * a.pulse.strength;
      }
    }

    s.bedU.uSpread.value = spread;
    s.bedU.uFade.value = fade;
    s.bedU.uHeat.value = heatCool;
    const showBed = fade > 0.005;
    s.bedDarkMesh.visible = showBed;
    s.bedGlowMesh.visible = showBed && heatCool > 0.015;

    s.faultU.uFade.value = fade;
    s.faultU.uHeatMul.value = heatCool;
    s.faultU.uSpreadDist.value = spreadDist;
    s.faultU.uPulseDist.value = pulseDist;
    s.faultU.uPulseAmt.value = pulseAmt;
    const showFault = showBed && s.faultTriCount > 0;
    s.faultDarkMesh.visible = showFault;
    s.faultGlowMesh.visible = showFault && (heatCool > 0.015 || pulseAmt > 0.01);

    // 3D Fissure-Flame Curtains ignite smoothly right along the racing real cracks!
    s.curtU.uFade.value = flameFade;
    s.curtU.uHeatMul.value = heatCool;
    s.curtU.uSpreadDist.value = spreadDist;
    s.curtU.uFlameScale.value = flameScale;
    s.curtU.uPulseDist.value = pulseDist;
    s.curtU.uPulseAmt.value = pulseAmt;
    const showFlames = showFlamesUser && flameFade > 0.005 && flameScale > 0.01 && s.flameTriCount > 0;
    s.curtainDarkMesh.visible = showFlames;
    s.curtainGlowMesh.visible = showFlames;

    if (s.plateMesh) {
      if (s.hasPlates && a.mode === 'timed') {
        const u = a.t / a.life;
        const sink = smooth(0.74, 0.98, u);
        const wob = smooth(0.05, 0.16, u) * (1.0 - smooth(0.22, 0.58, u));
        s.plateU.uAge.value = a.t;
        s.plateU.uSink.value = sink;
        s.plateU.uWob.value = wob;
        s.plateU.uHeat.value = heatCool;
        s.plateU.uScorch.value = a.scorchAmt * (1.0 - sink * 0.5);
        s.plateMesh.visible = sink < 0.995;
      } else {
        s.plateMesh.visible = false;
      }
    }
  }

  function update(dt) {
    if (!dt || dt <= 0) return;
    uT.value += dt;
    for (let i = 0; i < slots.length; i++) updateSlot(i, dt);
  }

  function getImpactZones() {
    const out = [];
    for (const s of slots) {
      const a = s.active;
      if (!a) continue;
      let strength = 0;
      if (a.mode === 'held') strength = a.curFade * clamp(a.curHeat, 0, 1);
      else if (a.mode === 'cooling') strength = a.curFade * (1.0 - smooth(0.3, 1.0, a.coolT / a.coolDur));
      else {
        const u = a.t / a.life;
        strength = smooth(0.0, 0.10, u) * (1.0 - smooth(0.75, 1.0, u));
      }
      if (strength > 0.01) out.push({ x: a.x, y: a.y, z: a.z, radius: a.radius, strength });
    }
    return out;
  }

  function getCrackSeams(slotIdx = 0) {
    const s = getSlot(slotIdx);
    if (!s.active) return s.activeSeams;
    if (s.active.mode === 'held' || s.active.mode === 'cooling') {
      const lim = s.active.curSpreadDist + 0.15;
      return s.activeSeams.filter((seg) => seg.u0 <= lim);
    }
    return s.activeSeams;
  }

  /** Return outer currently-visible crack ends (up to 6 distinct radial sectors) for rising flame streams. */
  function getCrackTips(slotIdx = 0) {
    const s = getSlot(slotIdx);
    const a = s.active;
    if (!a || !s.activeSeams.length) return [];
    const seams = getCrackSeams(slotIdx);
    const sectors = new Array(6).fill(null);
    for (const seg of seams) {
      const dx = seg.bx - a.x;
      const dz = seg.bz - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.35) continue;
      let ang = Math.atan2(dz, dx);
      if (ang < 0) ang += TAU;
      const sec = Math.min(5, Math.floor((ang / TAU) * 6));
      if (!sectors[sec] || dist > sectors[sec].dist) {
        sectors[sec] = { x: seg.bx, y: seg.by, z: seg.bz, dist, angle: ang };
      }
    }
    return sectors.filter(Boolean).sort((p, q) => q.dist - p.dist);
  }

  function warm(renderer) {
    renderer.initTexture(blackbodyTex);
    const s0 = slots[0];
    const saved = [
      s0.bedDarkMesh.visible, s0.bedGlowMesh.visible,
      s0.faultDarkMesh.visible, s0.faultGlowMesh.visible,
      s0.curtainDarkMesh.visible, s0.curtainGlowMesh.visible,
      s0.plateMesh.visible,
    ];
    s0.bedDarkMesh.visible = true;
    s0.bedGlowMesh.visible = true;
    s0.faultDarkMesh.visible = true;
    s0.faultGlowMesh.visible = true;
    s0.curtainDarkMesh.visible = true;
    s0.curtainGlowMesh.visible = true;
    const needDummyPlate = !s0.plateMesh.geometry.attributes.aPivot;
    if (needDummyPlate) {
      const dg = new THREE.BufferGeometry();
      dg.setAttribute('position', new THREE.Float32BufferAttribute([0, -10, 0, 0, -10, 0, 0, -10, 0], 3));
      dg.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
      dg.setAttribute('aPivot', new THREE.Float32BufferAttribute([0, -10, 0, 0, 0, -10, 0, 0, 0, -10, 0, 0], 4));
      dg.setAttribute('aAxis', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
      dg.setAttribute('aMotion', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 4));
      dg.setAttribute('aSurf', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 4));
      dg.setAttribute('aEarth', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2));
      dg.setAttribute('aSlopeN', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
      s0.plateMesh.geometry.dispose();
      s0.plateMesh.geometry = dg;
    }
    s0.plateMesh.visible = true;
    const dummyCam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    renderer.compile(object, dummyCam);
    [
      s0.bedDarkMesh.visible, s0.bedGlowMesh.visible,
      s0.faultDarkMesh.visible, s0.faultGlowMesh.visible,
      s0.curtainDarkMesh.visible, s0.curtainGlowMesh.visible,
      s0.plateMesh.visible,
    ] = saved;
  }

  return {
    object,
    ready: earthLand.ready,
    fissure,
    crater,
    trench,
    rift,
    impactToAftermath,
    setCharge,
    pulseInward,
    cool,
    clearSlot,
    isActive: (slotIdx) => (slotIdx === undefined ? slots.some((s) => !!s.active) : !!getSlot(slotIdx).active),
    setPalette,
    setSunDir,
    setFog,
    setSurfaceSampler,
    setFlamesVisible,
    getImpactZones,
    getCrackSeams,
    getCrackTips,
    update,
    clear,
    warm,
    get stats() {
      const s0 = slots[0], s1 = slots[1];
      return {
        active: !!(s0.active || s1.active),
        plates: s0.plateCount,
        faultTris: s0.faultTriCount + s1.faultTriCount,
        flameTris: s0.flameTriCount + s1.flameTriCount,
        seamSegs: s0.activeSeams.length + s1.activeSeams.length,
        flamesVisible: showFlamesUser,
        palette: pal.id,
      };
    },
  };
}
