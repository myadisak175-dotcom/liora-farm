/* ==========================================================================
   vfx-ground-fracture.js — Modular Terrain-Reading 3D Ground Fracture VFX Kit

   One job: read real terrain data from the game — heightAt(x, z), normalAt(x, z),
   surfaceColorAt(x, z), and the game's own cracked-earth kit (broken-earth.js:
   assets/ground/dry-paint.webp + assets/ground/dry-plates.json) — and construct
   true 3D terrain-conforming fracture meshes that hug slopes, hills, paths, and
   cave floors seamlessly without editing the base terrain mesh.

   Designed to pair cleanly with vfx-smoke-aftermath.js (modular smoke after-effects)
   or stand alone on any level/trial page:
     - Layer 1: Terrain-conforming fractured earth bed (NormalBlending scorch/cracks
                using real dry-paint.webp + local terrain colour + Additive HDR glow).
     - Layer 2: Terrain-conforming subdivided mitered fault fissures (every vertex
                across width and length sampled on heightAt + surface normal).
     - Layer 3: Real 3D heaved terrain plates cut along dry-plates.json cracks
                (heavy slams/craters only, per docs/world-rules.md; top faces sample
                heightAt & local surface colour, vertical fracture walls glow from
                the deep crack floor with selective HDR bloom).

   Usage:
     import { createVfxGroundFracture, GROUND_FRACTURE_PALETTES } from './vfx-ground-fracture.js';

     const groundFx = createVfxGroundFracture({
       heightAt: (x, z) => level.heightAt(x, z),
       surfaceColorAt: (x, z, out) => { out[0] = r; out[1] = g; out[2] = b; return true; },
       worldOffset: [0, 0],            // optional world XZ offset for dry-paint/plates
       fog: { colour: 0x161922, density: 0.008 },
       sunDir: new THREE.Vector3(0.45, 0.82, 0.36),
       seed: 20261206,
     });
     scene.add(groundFx.object);
     await groundFx.ready;             // resolves when dry-plates.json has loaded
     groundFx.warm(renderer);

     groundFx.fissure([x, y, z], { palette: 'ember', radius: 4.7, duration: 5.4 });
     groundFx.crater([x, y, z], { palette: 'ember', radius: 4.8, duration: 5.6 });
     groundFx.trench([x, y, z], { palette: 'ember', yaw: 0.42, length: 11.5, duration: 5.4 });
     groundFx.rift([x, y, z], { palette: 'aqua', radius: 5.2, duration: 5.6 });
     groundFx.impactToAftermath([x, y, z], { palette: 'ember', radius: 5.0, duration: 5.6 });

     // Every frame:
     groundFx.update(dt, camera);
     // Active impact zones for optional grass-parting shader integration:
     const zones = groundFx.getImpactZones(); // [{ x, y, z, radius, strength }]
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
// Element Palettes — Linear-space colours synced 1:1 with SMOKE_AFTERMATH_PALETTES
// Selective HDR bloom triggers at luminance > 1.02 (hot crack cores & deep seams)
// ============================================================================
export const GROUND_FRACTURE_PALETTES = {
  ember: {
    id: 'ember',
    label: '🔥 เพลิงถ่านไฟ',
    scorchBase: [0.055, 0.042, 0.036],
    sideCol:    [0.145, 0.118, 0.095],
    crackEdge:  [0.72, 0.14, 0.03],
    crackMid:   [1.22, 0.44, 0.07],
    crackCore:  [1.75, 1.18, 0.48],
    rimTint:    [0.92, 0.34, 0.08],
  },
  aqua: {
    id: 'aqua',
    label: '❄️ ไอเวทฟ้าวีวี่',
    scorchBase: [0.042, 0.068, 0.115],
    sideCol:    [0.120, 0.155, 0.215],
    crackEdge:  [0.08, 0.34, 0.85],
    crackMid:   [0.24, 0.82, 1.38],
    crackCore:  [1.12, 1.56, 1.92],
    rimTint:    [0.26, 0.68, 1.10],
  },
  emerald: {
    id: 'emerald',
    label: '🌿 เพลิงมรกตงู',
    scorchBase: [0.042, 0.075, 0.050],
    sideCol:    [0.115, 0.150, 0.112],
    crackEdge:  [0.08, 0.56, 0.18],
    crackMid:   [0.34, 1.18, 0.44],
    crackCore:  [1.18, 1.72, 0.92],
    rimTint:    [0.26, 0.88, 0.36],
  },
  ink: {
    id: 'ink',
    label: '🖤 หมึกอนิเมะ',
    scorchBase: [0.048, 0.050, 0.062],
    sideCol:    [0.140, 0.142, 0.158],
    crackEdge:  [0.44, 0.48, 0.56],
    crackMid:   [0.88, 0.92, 1.00],
    crackCore:  [1.38, 1.42, 1.52],
    rimTint:    [0.58, 0.62, 0.72],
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
// 1. Terrain-Conforming Fracture Bed Shader (reads real dry-paint.webp + surface)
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
uniform float uT, uGlowPass, uFogD;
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
    float alongMask = smoothstep(-hl - 0.65, -hl + 0.85, vLocal.y)
                    * (1.0 - smoothstep(alongProg - 0.55, alongProg + 0.85, vLocal.y));
    if (alongMask <= 0.004) discard;
    float widthMod = 0.74 + 0.34 * fbm3(vec2(vLocal.y * 0.42, seed));
    float across = abs(vLocal.x + warp.x * uRadius * 0.44) / max(0.22, uRadius * widthMod);
    distNorm = across / max(0.05, alongMask);
  } else {
    vec2 q = wp + warp * 0.46;
    float r = length(q);
    float ang = r > 1e-4 ? atan(q.y, q.x) : 0.0;
    float lobes = 0.74 + 0.17 * sin(ang * 5.0 + seed) + 0.12 * cos(ang * 8.0 - seed * 1.3);
    distNorm = r / max(0.26, lobes * max(0.08, uSpread));
  }

  if (distNorm >= 1.02) discard;
  float outerMask = 1.0 - smoothstep(0.38, 1.00, distNorm);
  float innerCore = 1.0 - smoothstep(0.0, 0.72, distNorm);

  // Sample the game's real painted dry-earth & crack network at true world XZ
  vec4 e = earthAt(vWorldXZ);
  float realCrack = e.a;
  float realGlow = crackGlowAt(vWorldXZ);
  float fDetail = fbm3(vWorldXZ * 0.92 + warp * 0.65);

  if (uGlowPass < 0.5) {
    // Ghibli 3-step sun lighting following the REAL terrain normal
    float ndl = dot(normalize(vN), normalize(uSun));
    float sunStep = ndl > 0.72 ? 1.08 : (ndl > 0.38 ? 0.96 : 0.78);

    // Blend real dry-paint earth with local terrain surface (meadow grass / dirt path / stone)
    vec3 baseEarth = mix(e.rgb, mix(vSurf.rgb * 0.72, e.rgb, 0.68), vSurf.a) * sunStep;
    float scorch = clamp((innerCore * 0.78 + (1.0 - fDetail) * 0.28) * uScorchAmt, 0.0, 0.90);
    vec3 col = mix(baseEarth, uScorchBase * (0.78 + 0.25 * sunStep), scorch);

    // Dark recessed crevices along real dry-paint.webp cracks
    float crackCut = smoothstep(0.18, 0.68, realCrack);
    col = mix(col, uScorchBase * 0.34, crackCut * 0.88);

    float edgeAlpha = outerMask * smoothstep(0.10, 0.72, fDetail * 0.55 + outerMask * 0.62 + realCrack * 0.55);
    float a = clamp((edgeAlpha * 0.82 + crackCut * outerMask * 0.38) * uFade, 0.0, 0.92);
    if (a <= 0.008) discard;
    float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
    gl_FragColor = vec4(mix(col, uFog, fogAmt), a);
    return;
  }

  // Selective HDR glow rising through the game's real crack network + smoldering hearth
  float flick = 0.88 + 0.12 * sin(uT * 8.5 + fDetail * 9.0 + seed);
  float seamHot = smoothstep(0.22, 0.78, realCrack) * (0.45 + 0.85 * innerCore);
  float haloHot = realGlow * (0.28 + 0.52 * innerCore) * outerMask;
  float coalBed = smoothstep(0.56, 0.90, fDetail) * innerCore * 0.36;
  float val = (seamHot * 1.15 + haloHot * 0.52 + coalBed) * outerMask * uHeat * flick * uFade;
  if (val <= 0.005) discard;

  float t = clamp(seamHot * 0.78 + haloHot * 0.35 + coalBed * 0.4, 0.05, 1.0);
  vec3 col = mix(uCrackEdge, uCrackMid, smoothstep(0.22, 0.64, t));
  col = mix(col, uCrackCore, smoothstep(0.68, 0.96, t) * clamp(uHeat, 0.0, 1.15));
  float atten = exp(-vDist * uFogD * 0.45);
  gl_FragColor = vec4(col * val * atten, clamp(val, 0.0, 1.0));
}`;

// ============================================================================
// 2. Terrain-Conforming Subdivided Mitered Fault Fissures (CPU sloped vertices)
// ============================================================================
const FAULT_VS = /* glsl */`
attribute vec3 aUvHeat; // x: side (-1..1), y: uMeters, z: baseHeat (0..1.2)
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
uniform float uT, uGlowPass, uFogD, uFade, uHeatMul, uSpreadDist;
uniform vec3 uFog, uScorchBase, uCrackEdge, uCrackMid, uCrackCore;
varying vec2 vFissUv;
varying float vHeat, vDist;

void main() {
  if (uFade <= 0.004 || vHeat <= 0.004) discard;
  float uM = vFissUv.y;
  float runMask = 1.0 - smoothstep(uSpreadDist - 0.55, uSpreadDist + 0.15, uM);
  if (runMask <= 0.004) discard;

  float heat = vHeat * uHeatMul * runMask;
  float jag = (noise2(vec2(uM * 3.2, 2.1)) - 0.5) * 0.22
            + (noise2(vec2(uM * 8.2, 6.7)) - 0.5) * 0.10;
  float d = abs(vFissUv.x + jag);
  if (d >= 1.0) discard;

  float edgeSafe = 1.0 - smoothstep(0.56, 0.95, abs(vFissUv.x));
  float grain = noise2(vec2(uM * 4.4, vFissUv.x * 5.0 + 1.3)) * 0.65
              + noise2(vec2(uM * 10.0, vFissUv.x * 10.5 - 2.4)) * 0.35;
  float tipFade = smoothstep(0.05, 0.34, heat);

  if (uGlowPass < 0.5) {
    float charMask = (1.0 - smoothstep(0.16, 0.68, d + (0.5 - grain) * 0.20)) * edgeSafe * tipFade * uFade;
    float cleftDark = (1.0 - smoothstep(0.0, 0.36, d)) * edgeSafe * tipFade * 0.72 * uFade;
    float a = clamp(charMask * 0.68 + cleftDark, 0.0, 0.92);
    if (a <= 0.006) discard;
    float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
    gl_FragColor = vec4(mix(uScorchBase * 0.48, uFog, fogAmt), a);
    return;
  }

  float pulse = 0.88 + 0.12 * sin(uM * 2.8 - uT * 7.5);
  float seamWidth = 0.28 * clamp(heat, 0.50, 1.18);
  float tipQuiet = mix(0.0, 0.05, smoothstep(0.20, 0.55, heat));
  float coreSeam = (1.0 - smoothstep(seamWidth * 0.26, seamWidth, d + (0.48 - grain) * tipQuiet)) * edgeSafe;
  float rimGlow = exp(-max(0.0, d - seamWidth * 0.35) * 5.4) * edgeSafe * 0.46 * (0.65 + 0.35 * grain);
  float val = (coreSeam * 1.30 + rimGlow) * clamp(heat, 0.0, 1.25) * tipFade * pulse * uFade;
  if (val <= 0.005) discard;

  float t = clamp(0.20 + (coreSeam * 0.72 + rimGlow * 0.24) * clamp(heat, 0.28, 1.08), 0.08, 1.0);
  vec3 col = mix(uCrackEdge, uCrackMid, smoothstep(0.22, 0.64, t));
  col = mix(col, uCrackCore, smoothstep(0.68, 0.96, t));
  float atten = exp(-vDist * uFogD * 0.45);
  gl_FragColor = vec4(col * val * atten, clamp(val, 0.0, 1.0));
}`;

// ============================================================================
// 3. True 3D Terrain-Conforming Heaved Earth Plates (cut along dry-plates.json)
//    * Every top vertex sits on the real terrain heightAt(ex, ez)
//    * Heaves along real terrain normal & tilts outward away from impact center
//    * Top face blends real game terrain colour + dry-paint.webp + scorch
//    * Vertical fracture walls glow HDR up from the deep crack floor
// ============================================================================
const PLATE_VS = /* glsl */`
attribute vec4 aPivot;   // xyz: plate center on terrain, w: liftStartTime (sec)
attribute vec4 aAxis;    // xyz: tangent tilt axis (perpendicular to radial), w: tiltAngle (rad)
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
  // Snappy outBack spring heave on impact, smooth settle when sinking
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
${BROKEN_EARTH_GLSL}
uniform vec3 uSun, uFog, uSideCol, uScorchBase, uCrackEdge, uCrackMid, uCrackCore, uRimTint;
uniform float uFogD, uHeat, uScorch, uT;
varying vec3 vN, vW;
varying vec4 vMotion, vSurf;
varying vec2 vEarth;
varying float vDist, vHeave;

void main() {
  vec3 n = normalize(vN);
  float l = dot(n, normalize(uSun));
  vec3 col;

  if (vMotion.z > 0.5) {
    // Chiseled fracture side wall: dark subsoil lit by sun, glowing HDR molten/magic near bottom seam
    float wallShade = l > 0.30 ? 1.22 : (l > -0.10 ? 0.92 : 0.68);
    vec3 rockCol = uSideCol * wallShade;
    float seam = smoothstep(0.28, 0.96, vMotion.w) * uHeat * (0.45 + 0.55 * vHeave);
    float flick = 0.90 + 0.10 * sin(uT * 9.0 + vMotion.y * 23.0);
    vec3 glowCol = mix(uCrackEdge, uCrackMid, smoothstep(0.25, 0.68, seam));
    glowCol = mix(glowCol, uCrackCore * 1.15, smoothstep(0.68, 0.98, seam));
    col = mix(rockCol, glowCol * (0.95 + 0.45 * seam) * flick, clamp(seam * 1.05, 0.0, 1.0));
  } else {
    // Top face: true game terrain surface (grass/path/stone) preserved on outer slabs, scorched dry-earth near crater core
    vec3 dryCol = earthAt(vEarth).rgb;
    float dryBlend = clamp(0.14 + 0.42 * uScorch * (1.0 - vMotion.y * 0.45), 0.14, 0.52);
    vec3 topBase = mix(dryCol, mix(vSurf.rgb, dryCol, dryBlend), vSurf.a);
    // Ghibli 3-step painterly sun shading matching hill-village terrain lighting
    float tone = l > 0.72 ? 1.12 : (l > 0.36 ? 0.98 : 0.78);
    col = topBase * tone;
    // Scorched inner rim + warm crack bounce light on underside-tilted edges
    col = mix(col, uScorchBase * (0.85 + 0.25 * tone), clamp(uScorch * 0.42 * vHeave, 0.0, 0.50));
    float bounce = clamp((0.45 - l * 0.35) * uHeat * 0.22 * vHeave, 0.0, 0.26);
    col = mix(col, max(col, uRimTint * 0.85), bounce);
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
  seed = 20261206,
  lift = 0.036,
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

  // ---- Layer 1: Terrain-Conforming Fracture Bed (38 x 38 grid, rebuilt in-place on spawn)
  const BED_SEG = 38;
  const bedVertCount = (BED_SEG + 1) * (BED_SEG + 1);
  const bedPosArr = new Float32Array(bedVertCount * 3);
  const bedNorArr = new Float32Array(bedVertCount * 3);
  const bedLocArr = new Float32Array(bedVertCount * 2);
  const bedWxzArr = new Float32Array(bedVertCount * 2);
  const bedSrfArr = new Float32Array(bedVertCount * 4);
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
    uT, uFog, uFogD, uSun, uScorchBase, uCrackEdge, uCrackMid, uCrackCore,
    uRadius: { value: 4.5 },
    uHalfLen: { value: 0 },
    uSpread: { value: 0 },
    uFade: { value: 0 },
    uHeat: { value: 1 },
    uSeed: { value: 0.3 },
    uScorchAmt: { value: 0.82 },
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

  // ---- Layer 2: Terrain-Conforming Subdivided Mitered Fault Fissures
  const MAX_FAULT_VERTS = 4200;
  const MAX_FAULT_INDICES = 14000;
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
    uT, uFog, uFogD, uScorchBase, uCrackEdge, uCrackMid, uCrackCore,
    uFade: { value: 0 },
    uHeatMul: { value: 1 },
    uSpreadDist: { value: 0 },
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

  // ---- Layer 3: Real 3D Terrain-Conforming Heaved Earth Plates (dry-plates.json)
  const plateU = {
    ...earthUniforms(earthLand),
    uT, uSun, uFog, uFogD, uSideCol, uScorchBase, uCrackEdge, uCrackMid, uCrackCore, uRimTint,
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
  const plateMesh = new THREE.Mesh(new THREE.BufferGeometry(), plateMat);
  plateMesh.frustumCulled = false;
  plateMesh.renderOrder = 4;
  plateMesh.visible = false;
  object.add(plateMesh);

  // ---- Active Fracture State
  let active = null;
  let hasPlates = false;
  let plateCount = 0;
  let faultTriCount = 0;

  function extractOrigin(origin) {
    if (!origin) return [0, sampleHeight(0, 0), 0];
    if (Array.isArray(origin)) {
      return [origin[0], Number.isFinite(origin[1]) ? origin[1] : sampleHeight(origin[0], origin[2]), origin[2]];
    }
    const x = origin.x || 0;
    const z = origin.z || 0;
    return [x, Number.isFinite(origin.y) ? origin.y : sampleHeight(x, z), z];
  }

  function buildSlopedBed(ox, oz, { radius, halfLen = 0, yaw = 0 }) {
    const hw = radius * 1.24;
    const hl = (halfLen > 0.05 ? halfLen + radius * 0.65 : radius) * 1.24;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);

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

  function buildSlopedFaults(polylines) {
    let vCur = 0;
    let iCur = 0;
    const faultLift = lift + 0.014;
    let maxDist = 0.5;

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
            const dot = Math.max(0.50, ux * nxArr[i] + uz * nzArr[i]);
            const scale = Math.min(1.9, 1 / dot);
            mxArr[i] = ux * scale;
            mzArr[i] = uz * scale;
          }
        }
      }

      // Build dense 3-across ribbon (-1, 0, +1) subdivided every ~0.42 m so cracks conform tightly over hills
      let uCur = poly.uStart || 0;
      const rowStart = vCur;
      let rowsAdded = 0;

      for (let i = 0; i < n - 1; i++) {
        const p0 = pts[i], p1 = pts[i + 1];
        const segLen = lenArr[i];
        const subSteps = Math.max(1, Math.min(6, Math.ceil(segLen / 0.42)));
        const kStart = i === 0 ? 0 : 1;

        for (let k = kStart; k <= subSteps; k++) {
          if (vCur + 3 > MAX_FAULT_VERTS) break;
          const t = k / subSteps;
          const bx = mix(p0.x, p1.x, t);
          const bz = mix(p0.z, p1.z, t);
          const mx = mix(mxArr[i], mxArr[i + 1], t);
          const mz = mix(mzArr[i], mzArr[i + 1], t);
          const hw = mix(p0.w, p1.w, t) * 2.15;
          const uM = uCur + segLen * t;
          const s = mix(p0.s, p1.s, t);
          if (uM > maxDist) maxDist = uM;

          for (let col = 0; col < 3; col++) {
            const side = col - 1; // -1, 0, +1
            const wx = bx + mx * side * hw;
            const wz = bz + mz * side * hw;
            const wy = sampleHeight(wx, wz);
            getNormal(wx, wz, tmpN);
            const o3 = vCur * 3;
            fltPosArr[o3]     = wx + tmpN[0] * faultLift;
            fltPosArr[o3 + 1] = wy + tmpN[1] * faultLift;
            fltPosArr[o3 + 2] = wz + tmpN[2] * faultLift;
            fltUvHArr[o3]     = side;
            fltUvHArr[o3 + 1] = uM;
            fltUvHArr[o3 + 2] = s;
            vCur++;
          }
          rowsAdded++;
        }
        uCur += segLen;
      }

      for (let r = 0; r < rowsAdded - 1; r++) {
        if (iCur + 12 > MAX_FAULT_INDICES) break;
        const a0 = rowStart + r * 3;
        const b0 = a0 + 3;
        // Left strip (-1 to 0)
        fltIdxArr[iCur++] = a0;     fltIdxArr[iCur++] = a0 + 1; fltIdxArr[iCur++] = b0;
        fltIdxArr[iCur++] = a0 + 1; fltIdxArr[iCur++] = b0 + 1; fltIdxArr[iCur++] = b0;
        // Right strip (0 to +1)
        fltIdxArr[iCur++] = a0 + 1; fltIdxArr[iCur++] = a0 + 2; fltIdxArr[iCur++] = b0 + 1;
        fltIdxArr[iCur++] = a0 + 2; fltIdxArr[iCur++] = b0 + 2; fltIdxArr[iCur++] = b0 + 1;
      }
    }

    attrFltPos.needsUpdate = true;
    attrFltUvH.needsUpdate = true;
    attrFltIdx.needsUpdate = true;
    faultGeo.setDrawRange(0, iCur);
    faultGeo.computeBoundingSphere();
    faultTriCount = Math.floor(iCur / 3);
    return maxDist;
  }

  function buildSlopedPlates(ox, oz, { rInner, rOuter, scale = 1.0, maxHeave = 0.28, maxTilt = 0.34, depth = 0.42 }) {
    const rawCells = earthLand.platesAround(ox + wOffX, oz + wOffZ, rInner, rOuter);
    if (!rawCells.length) {
      hasPlates = false;
      plateCount = 0;
      plateMesh.visible = false;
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

    const gap = 0.036 * scale;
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

      // Pull vertices slightly toward center to create real 3D physical seam gap (wider near core, tight at outer edge)
      const localGap = gap * (0.45 + 0.75 * (1.0 - frac));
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
        pts.push({ vx, vy, vz, ex, ez, col: vCol, sw: vSw });
      }
      if (pts.length < 3) continue;

      // Tangent axis perpendicular to outward radial direction on the slope plane so plates tilt OUTWARD from crater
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
      // Smoothly taper heave, thickness, and tilt down to flush at the outer perimeter!
      const rimFall = Math.pow(1.0 - frac, 1.45);
      const thick = (0.012 + (0.068 + dice * 0.055) * rimFall) * scale;
      const heaveH = maxHeave * rimFall * (0.76 + 0.48 * rng());
      const tiltAng = maxTilt * Math.pow(1.0 - frac, 1.20) * (0.76 + 0.48 * rng());
      const when = 0.02 + frac * 0.14 + rng() * 0.05;
      const footDepth = (0.14 + depth * rimFall) * scale;
      // Confine molten/magic seam glow strictly to inner-facing & core seams — NEVER outer grass edge!
      const seamHeatMask = 1.0 - smooth(0.32, 0.78, frac);

      // Top face (terrain-conforming triangle fan!)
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

      // Chiseled fracture side walls extending down into the terrain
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
        // Faces looking INWARD toward crater center glow hot; outer-facing rim stays dark earthy rock
        const inward = clamp(0.45 - (nx * radX + nz * radZ) * 0.55, 0.15, 1.0);
        const wallGlow = seamHeatMask * inward;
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
    plateMesh.geometry.dispose();
    plateMesh.geometry = g;
    plateU.uUnderSink.value = 0.36 * scale;
    hasPlates = idx.length > 0;
    plateCount = built;
  }

  function makeRadialBranches(ox, oz, { branches = 6, radius = 4.6 }) {
    const polylines = [];
    const yawOff = rand(0, TAU);
    for (let b = 0; b < branches; b++) {
      const a0 = yawOff + (b / branches) * TAU + rand(-0.22, 0.22);
      const steps = 4 + Math.floor(rng() * 3);
      const len = radius * rand(0.64, 0.88);
      const pts = [];
      let cx = ox + Math.cos(a0) * 0.12;
      let cz = oz + Math.sin(a0) * 0.12;
      let curA = a0;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const w = Math.max(0.14, mix(0.25, 0.14, u) * (radius / 4.2));
        const s = i === steps ? 0.0 : (1.0 - Math.pow(u, 1.75)) * 1.15;
        pts.push({ x: cx, z: cz, w, s });
        curA += rand(-0.34, 0.34);
        const dl = (len / steps) * rand(0.84, 1.16);
        cx += Math.cos(curA) * dl;
        cz += Math.sin(curA) * dl;

        if (i === 2 && rng() < 0.72) {
          const subA = curA + (rng() < 0.5 ? 1 : -1) * rand(0.50, 0.88);
          const subPts = [{ x: cx, z: cz, w: Math.max(0.12, w * 0.78), s: s * 0.92 }];
          let sx = cx, sz = cz, sa = subA;
          for (let j = 1; j <= 3; j++) {
            const su = j / 3;
            sa += rand(-0.30, 0.30);
            sx += Math.cos(sa) * (len * 0.19);
            sz += Math.sin(sa) * (len * 0.19);
            subPts.push({
              x: sx, z: sz,
              w: Math.max(0.12, mix(w * 0.78, 0.12, su)),
              s: j === 3 ? 0.0 : s * (1.0 - su),
            });
          }
          polylines.push({ pts: subPts, uStart: u * len });
        }
      }
      polylines.push({ pts, uStart: 0 });
    }
    return polylines;
  }

  function startFracture(ox, oy, oz, {
    radius = 4.6,
    halfLen = 0,
    yaw = 0,
    duration = 5.4,
    spreadTime = 0.28,
    heat = 1.18,
    scorchAmt = 0.82,
    polylines = [],
    plates = null,
  }) {
    buildSlopedBed(ox, oz, { radius, halfLen, yaw });
    const maxDist = buildSlopedFaults(polylines);
    if (plates) buildSlopedPlates(ox, oz, plates);
    else {
      hasPlates = false;
      plateCount = 0;
      plateMesh.visible = false;
    }

    bedU.uRadius.value = radius;
    bedU.uHalfLen.value = halfLen;
    bedU.uSeed.value = rng();
    bedU.uScorchAmt.value = scorchAmt;

    active = {
      x: ox, y: oy, z: oz,
      radius: halfLen > 0.05 ? Math.max(radius, halfLen) : radius,
      life: duration,
      t: 0,
      spreadTime,
      heat,
      maxDist,
      scorchAmt,
    };
  }

  // --------------------------------------------------------------------------
  // 5 Modular Presets (matched 1:1 with vfx-smoke-aftermath.js!)
  // --------------------------------------------------------------------------

  /** 1) `fissure`: Branching terrain-hugging fault cracks + subtle rim fracture bed */
  function fissure(origin, opts = {}) {
    if (opts.palette) setPalette(opts.palette);
    const [ox, oy, oz] = extractOrigin(origin);
    const sc = opts.scale ?? 1.0;
    const radius = (opts.radius ?? 4.7) * sc;
    const polylines = makeRadialBranches(ox, oz, { branches: 6, radius });
    startFracture(ox, oy, oz, {
      radius: radius * 0.90,
      duration: opts.duration ?? 5.4,
      spreadTime: 0.26,
      heat: 1.18,
      scorchAmt: 0.78,
      polylines,
      plates: opts.heavePlates
        ? { rInner: radius * 0.22, rOuter: radius * 0.68, scale: sc, maxHeave: 0.14 * sc, maxTilt: 0.16, depth: 0.34 }
        : null,
    });
  }

  /** 2) `crater`: Heavy impact crater bed + real 3D heaved terrain slabs around rim */
  function crater(origin, opts = {}) {
    if (opts.palette) setPalette(opts.palette);
    const [ox, oy, oz] = extractOrigin(origin);
    const sc = opts.scale ?? 1.0;
    const radius = (opts.radius ?? 4.8) * sc;
    const polylines = makeRadialBranches(ox, oz, { branches: 7, radius: radius * 0.98 });
    startFracture(ox, oy, oz, {
      radius,
      duration: opts.duration ?? 5.6,
      spreadTime: 0.22,
      heat: 1.26,
      scorchAmt: 0.88,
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

  /** 3) `trench`: Directional cleave corridor hugging the slope + herringbone cracks (no rock burst) */
  function trench(origin, opts = {}) {
    if (opts.palette) setPalette(opts.palette);
    const [ox, oy, oz] = extractOrigin(origin);
    const sc = opts.scale ?? 1.0;
    const len = (opts.length ?? 11.5) * sc;
    const halfLen = len * 0.5;
    const yaw = opts.yaw ?? 0.42;
    const dirX = Math.sin(yaw), dirZ = Math.cos(yaw);
    const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);

    const polylines = [];
    const mainPts = [];
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const along = mix(-halfLen, halfLen, u);
      const zig = (i > 0 && i < steps ? (rng() - 0.5) * 0.60 : 0) * sc;
      const wx = ox + dirX * along + rightX * zig;
      const wz = oz + dirZ * along + rightZ * zig;
      const endFade = Math.sin(u * Math.PI);
      const w = Math.max(0.13 * sc, mix(0.24, 0.14, u * 0.4) * endFade * sc);
      const s = i === 0 || i === steps ? 0.0 : 1.15 * (0.25 + 0.75 * endFade);
      mainPts.push({ x: wx, z: wz, w, s });

      if (i > 1 && i < steps - 1 && i % 2 === 0) {
        for (const side of [-1, 1]) {
          if (rng() > 0.72) continue;
          const sLen = rand(1.2, 2.3) * sc;
          const sPts = [{ x: wx, z: wz, w: Math.max(0.12 * sc, 0.15 * sc), s: 0.95 }];
          let sx = wx, sz = wz;
          for (let j = 1; j <= 3; j++) {
            const su = j / 3;
            sx += (rightX * side * 0.82 + dirX * 0.56 + (rng() - 0.5) * 0.22) * (sLen / 3);
            sz += (rightZ * side * 0.82 + dirZ * 0.56 + (rng() - 0.5) * 0.22) * (sLen / 3);
            sPts.push({
              x: sx, z: sz,
              w: Math.max(0.12 * sc, mix(0.14, 0.12, su) * sc),
              s: j === 3 ? 0.0 : (1.0 - su) * 0.95,
            });
          }
          polylines.push({ pts: sPts, uStart: u * len });
        }
      }
    }
    polylines.push({ pts: mainPts, uStart: 0 });

    startFracture(ox, oy, oz, {
      radius: 1.85 * sc,
      halfLen,
      yaw,
      duration: opts.duration ?? 5.4,
      spreadTime: 0.30,
      heat: 1.18,
      scorchAmt: 0.80,
      polylines,
      plates: null, // slashes/cleaves stay sleek & grounded without throwing rock slabs
    });
  }

  /** 4) `rift`: Arcane/ice glowing terrain-hugging fissure web (no rock burst) */
  function rift(origin, opts = {}) {
    if (opts.palette) setPalette(opts.palette);
    const [ox, oy, oz] = extractOrigin(origin);
    const sc = opts.scale ?? 1.0;
    const radius = (opts.radius ?? 5.2) * sc;
    const polylines = makeRadialBranches(ox, oz, { branches: 5, radius: radius * 0.88 });
    startFracture(ox, oy, oz, {
      radius: radius * 0.92,
      duration: opts.duration ?? 5.6,
      spreadTime: 0.28,
      heat: 1.16,
      scorchAmt: 0.62,
      polylines,
      plates: null,
    });
  }

  /** 5) `impactToAftermath`: Heavy ultimate slam — radial burst + prominent 3D heaved terrain slabs */
  function impactToAftermath(origin, opts = {}) {
    if (opts.palette) setPalette(opts.palette);
    const [ox, oy, oz] = extractOrigin(origin);
    const sc = opts.scale ?? 1.0;
    const radius = (opts.radius ?? 5.1) * sc;
    const polylines = makeRadialBranches(ox, oz, { branches: 7, radius });
    startFracture(ox, oy, oz, {
      radius,
      duration: opts.duration ?? 5.6,
      spreadTime: 0.20,
      heat: 1.32,
      scorchAmt: 0.90,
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

  function clear() {
    active = null;
    hasPlates = false;
    plateCount = 0;
    faultTriCount = 0;
    bedDarkMesh.visible = false;
    bedGlowMesh.visible = false;
    faultDarkMesh.visible = false;
    faultGlowMesh.visible = false;
    plateMesh.visible = false;
    faultGeo.setDrawRange(0, 0);
  }

  function update(dt) {
    if (!dt || dt <= 0) return;
    uT.value += dt;
    if (!active) return;

    active.t += dt;
    if (active.t >= active.life) {
      clear();
      return;
    }

    const u = active.t / active.life;
    const spread = smooth(0, 1, clamp(active.t / active.spreadTime, 0, 1));
    const fade = smooth(0.0, 0.08, u) * (1.0 - smooth(0.68, 1.0, u));
    const heatCool = active.heat * (1.0 - smooth(0.28, 0.96, u) * 0.62);

    bedU.uSpread.value = spread;
    bedU.uFade.value = fade;
    bedU.uHeat.value = heatCool;
    const showBed = fade > 0.005;
    bedDarkMesh.visible = showBed;
    bedGlowMesh.visible = showBed;

    faultU.uFade.value = fade;
    faultU.uHeatMul.value = heatCool;
    faultU.uSpreadDist.value = mix(0.25, active.maxDist + 0.65, spread);
    const showFault = showBed && faultTriCount > 0;
    faultDarkMesh.visible = showFault;
    faultGlowMesh.visible = showFault;

    if (hasPlates) {
      const sink = smooth(0.74, 0.98, u);
      const wob = smooth(0.05, 0.16, u) * (1.0 - smooth(0.22, 0.58, u));
      plateU.uAge.value = active.t;
      plateU.uSink.value = sink;
      plateU.uWob.value = wob;
      plateU.uHeat.value = heatCool;
      plateU.uScorch.value = active.scorchAmt * (1.0 - sink * 0.5);
      plateMesh.visible = sink < 0.995;
    } else {
      plateMesh.visible = false;
    }
  }

  function getImpactZones() {
    if (!active) return [];
    const u = active.t / active.life;
    const strength = smooth(0.0, 0.10, u) * (1.0 - smooth(0.75, 1.0, u));
    if (strength <= 0.01) return [];
    return [{ x: active.x, y: active.y, z: active.z, radius: active.radius, strength }];
  }

  function warm(renderer) {
    const saved = [
      bedDarkMesh.visible, bedGlowMesh.visible,
      faultDarkMesh.visible, faultGlowMesh.visible,
      plateMesh.visible,
    ];
    bedDarkMesh.visible = true;
    bedGlowMesh.visible = true;
    faultDarkMesh.visible = true;
    faultGlowMesh.visible = true;
    // Build a tiny 1-tri placeholder for plate shader compile if plates aren't built yet
    const needDummyPlate = !plateMesh.geometry.attributes.aPivot;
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
      plateMesh.geometry.dispose();
      plateMesh.geometry = dg;
    }
    plateMesh.visible = true;
    const dummyCam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    renderer.compile(object, dummyCam);
    [
      bedDarkMesh.visible, bedGlowMesh.visible,
      faultDarkMesh.visible, faultGlowMesh.visible,
      plateMesh.visible,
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
    setPalette,
    setSunDir,
    setFog,
    setSurfaceSampler,
    getImpactZones,
    update,
    clear,
    warm,
    get stats() {
      return {
        active: !!active,
        plates: plateCount,
        faultTris: faultTriCount,
        palette: pal.id,
      };
    },
  };
}
