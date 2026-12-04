/* ==========================================================================
   vfx-anime-waves.js — Modular 3D Sakuga / Anime Shockwave, Mach Tunnel,
   Muzzle Ring Stack, Ground Press & Hex Barrier Deflection VFX Kit

   One job: provide reusable, true-3D anime shockwave primitives and 5 curated
   sakuga wave presets (Frieren / Solo Leveling / ufotable style) in electric
   cyan, pure starlight white, iridescent magenta-violet, and deep royal
   sapphire contrast — designed to snap straight into future beams, ultimates,
   explosions, slams, and barrier clashes!

   Low-level reusable primitives:
     - ring(pos, dir, opts)         — sculpted 3D swept Mach bell / muzzle ring / jagged star ring
     - groundRing(pos, opts)        — terrain-conforming multi-ring shockwave on real slope heightAt(x, z)
     - ribbon(pos, dir, opts)       — 3D helical beam vortex / cel wind-shear arc / snapping electric whip
     - beam(origin, dir, opts)      — blazing pure-white core + cyan/violet chromatic plasma beam
     - dome(pos, dir, opts)         — 3D compression shock dome OR Frieren honeycomb hex deflection shield
     - flare(pos, opts)             — crisp anamorphic horizontal cross-flare burst
     - sparks(pos, dir, opts)       — velocity-stretched sakuga speed-streaks & diamond motes

   5 Curated High-Level Presets:
     1. muzzleStack(origin, target, opts)    — Frieren 3-layer stepped muzzle shockwave rings + beam + floor recoil
     2. machTunnel(origin, target, opts)     — Supersonic 6-ring chromatic Mach tunnel + swirling vortex ribbons
     3. animeBlast(pos, opts)                — Full 3D sakuga explosion waves + compression dome + radial wind petals
     4. groundPress(pos, opts)               — Solo Leveling terrain-hugging multi-ring ground press + tearing wind arcs
     5. impactDeflect(origin, target, opts)  — Beam striking a curved glowing hex deflection shield + shockwave halo

   Usage:
     import { createVfxAnimeWaves } from './vfx-anime-waves.js';

     const waves = createVfxAnimeWaves({
       heightAt: (x, z) => level.heightAt(x, z),
       fog: { colour: 0x09132c, density: 0.008 },
       onTrigger: (pos, dir, info) => airShear.cone(pos, ...),
       onImpact: (pos, info) => { groundFx.fissure(pos, ...); smokeAfter.riftVapor(pos, ...); },
       seed: 20261209,
     });
     scene.add(waves.object);
     waves.warm(renderer);
     waves.muzzleStack(casterPos, targetPos, { duration: 4.8 });
     waves.update(dt, camera);
   ========================================================================== */
import * as THREE from 'three';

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

// Default Pinterest Sakuga Palette: Electric Cyan + Starlight White + Magenta-Violet + Royal Sapphire
const DEFAULT_PALETTE = {
  core:    [1.48, 1.68, 1.98], // Crisp HDR starlight white core (blooms tightly without milky wash!)
  cyan:    [0.08, 0.66, 1.52], // Vivid saturated electric anime sky-cyan
  magenta: [1.02, 0.16, 1.56], // Rich iridescent violet-magenta chromatic edge
  deep:    [0.025, 0.10, 0.46], // Deep royal sapphire contrast backing
};

// ============================================================================
// 1. Procedural True-3D Geometries
// ============================================================================

/**
 * Sculpted 3D swept shockwave ring / Mach bell profile oriented along +Z.
 * UV.x = angle [0..1], UV.y = profile [0 = inner leading lip .. 1 = sweeping outer trailing edge].
 * Real 3D depth so it reads volumetrically from side, front, 3/4, and back angles!
 */
function buildWaveRingGeo(seg = 64, prof = 8) {
  // Profile control curve: [radiusMul, zOffset]
  const profile = [
    [0.72,  0.04], // 0: sharp inner bore
    [0.86,  0.14], // 1: leading nose lip
    [0.97,  0.12], // 2: bright shock crest
    [1.04,  0.02], // 3: mid shoulder
    [1.11, -0.14], // 4: flared skirt upper
    [1.19, -0.34], // 5: flared skirt mid
    [1.26, -0.58], // 6: sweeping tail
    [1.34, -0.84], // 7: trailing wisp edge
  ];
  const rows = profile.length;
  const cols = seg + 1;
  const pos = [];
  const uv = [];
  const idx = [];

  for (let r = 0; r < rows; r++) {
    const [rm, zo] = profile[r];
    const v = r / (rows - 1);
    for (let c = 0; c <= seg; c++) {
      const u = c / seg;
      const a = u * TAU;
      pos.push(Math.cos(a) * rm, Math.sin(a) * rm, zo);
      uv.push(u, v);
    }
  }
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < seg; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * Segmented 3D ribbon strip: position.x = s [0..1] along ribbon, position.y = side [-0.5..+0.5].
 * Vertex shader deforms into helical vortex ribbons, cel wind-shear slash arcs, or snapping electric whips!
 */
function buildRibbonGeo(segs = 32) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= segs; i++) {
    const s = i / segs;
    pos.push(s, -0.5, 0, s, 0.5, 0);
    uv.push(s, 0, s, 1);
    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * Open cylinder along +Z (z = 0..1, radius = 1) for blazing 3D anime energy beams.
 */
function buildBeamGeo(seg = 24, rings = 6) {
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  const cols = seg + 1;
  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    for (let c = 0; c <= seg; c++) {
      const u = c / seg;
      const a = u * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca, sa, v);
      nor.push(ca, sa, 0);
      uv.push(u, v);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let c = 0; c < seg; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * Curved spherical cap oriented toward +Z (pole at +Z = 1.0, rim flares back to ~72°).
 * Used for both compression shock domes (mode 0) and Frieren honeycomb hex shields (mode 1)!
 */
function buildDomeGeo(segU = 36, segV = 20) {
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  const maxTheta = Math.PI * 0.64;
  const cols = segU + 1;
  for (let j = 0; j <= segV; j++) {
    const v = j / segV;
    const th = v * maxTheta;
    const st = Math.sin(th), ct = Math.cos(th);
    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const ph = u * TAU;
      const x = st * Math.cos(ph);
      const y = st * Math.sin(ph);
      const z = ct;
      pos.push(x, y, z);
      nor.push(x, y, z);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const d = (j + 1) * cols + i;
      const e = d + 1;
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

// ============================================================================
// 2. GLSL Shaders — Crisp Sakuga Chromatic Anime Wave Aesthetic
// ============================================================================

const NOISE_GLSL = /* glsl */`
float h21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
    mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm3(vec2 p) {
  return n2(p) * 0.56 + n2(p * 2.13 + vec2(3.7, -2.1)) * 0.29 + n2(p * 4.35 - vec2(1.5, 4.2)) * 0.15;
}
`;

// ---- 2A. Sculpted 3D Shockwave Rings & Mach Bells (Backing + Additive Chromatic Pass)
const RING_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: radius (m)
attribute vec4 iAxis;  // xyz: unit forward axis, w: depthScale (m)
attribute vec4 iState; // x: alpha (0..1), y: ageU (0..1), z: spin (rad), w: mode (0 Mach bell, 1 muzzle ring, 2 cel star disc)
attribute vec4 iStyle; // x: chromaMix (0..1 magenta fringe), y: thickness (0.5..2), z: seed, w: intensity

varying vec2 vUv;
varying float vAlpha, vAge, vMode, vChroma, vSeed, vInt, vDist, vNdotV;

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iAxis.xyz);
  vec3 upRef = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upRef, fwd));
  vec3 up = cross(fwd, right);

  float cs = cos(iState.z), sn = sin(iState.z);
  vec2 rp = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs);
  float thick = iStyle.y;

  // Mode 1 (muzzle ring) is sharper/flatter; Mode 0 (Mach bell) sweeps deep backward; Mode 2 (star disc) flares wide
  float rScale = iPos.w;
  float zDepth = iAxis.w;
  vec2 xy = rp * mix(1.0, mix(0.92, 1.08, uv.y), clamp(thick - 0.6, 0.0, 1.0));
  if (iState.w > 1.5) {
    // Cel starburst radial spike modulation right in 3D vertices!
    float ang = uv.x * 6.2831853;
    float spikes = pow(abs(sin(ang * 7.0 + iStyle.z * 19.0)), 2.5) * 0.34
                 + pow(abs(sin(ang * 13.0 - iStyle.z * 9.0)), 3.0) * 0.20;
    xy *= 1.0 + spikes * smoothstep(0.15, 0.95, uv.y);
  }
  vec3 wp = iPos.xyz + right * (xy.x * rScale) + up * (xy.y * rScale) + fwd * (position.z * zDepth);

  // Approximate radial-forward normal for crisp view-angle sheen
  vec3 radialN = normalize(right * xy.x + up * xy.y + fwd * 0.35);
  vec3 V = normalize(cameraPosition - wp);
  vNdotV = abs(dot(radialN, V));

  vUv = uv;
  vAlpha = iState.x;
  vAge = iState.y;
  vMode = iState.w;
  vChroma = iStyle.x;
  vSeed = iStyle.z;
  vInt = iStyle.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const RING_FS = /* glsl */`
uniform vec3 uCore, uCyan, uMagenta, uDeep, uFog;
uniform float uT, uPass, uFogD;
varying vec2 vUv;
varying float vAlpha, vAge, vMode, vChroma, vSeed, vInt, vDist, vNdotV;
${NOISE_GLSL}

void main() {
  float ang = vUv.x * 6.2831853;
  float v = vUv.y; // 0 = inner lip, 0.18..0.32 = hot crest, 1 = trailing edge

  // Periodic angular coordinates so seam at u=0/1 is 100% invisible!
  vec2 circ = vec2(cos(ang), sin(ang));
  float streakA = fbm3(circ * 2.6 + vec2(vSeed * 11.3, v * 2.2 - vAge * 1.4));
  float streakB = fbm3(circ * 5.8 - vec2(vSeed * 7.1, v * 3.8 + uT * 0.8));
  float wisps = mix(streakA, streakB, 0.45);

  float leadBand, bodyBand, outerEdge, coreLine;
  if (vMode > 1.5) {
    // Mode 2: Jagged cel starburst impact ring
    float tooth = smoothstep(0.28 + vAge * 0.38, 0.72 + vAge * 0.16, wisps + (1.0 - v) * 0.45);
    leadBand = smoothstep(0.0, 0.16, v) * (1.0 - smoothstep(0.52, 0.96, v)) * tooth;
    coreLine = exp(-pow((v - 0.18) * 11.0, 2.0)) * (0.7 + 0.3 * tooth);
    bodyBand = leadBand;
    outerEdge = smoothstep(0.32, 0.85, v) * tooth;
  } else if (vMode > 0.5) {
    // Mode 1: Frieren Stepped Muzzle Shockwave Ring (crisp double concentric luminous ring!)
    float mainRing = exp(-pow((v - 0.26) * 7.2, 2.0));
    float innerRing = exp(-pow((v - 0.08) * 15.0, 2.0)) * 0.72;
    float outerHalo = exp(-pow((v - 0.54) * 5.0, 2.0)) * (0.42 + 0.58 * smoothstep(0.22 + vAge * 0.35, 0.72, wisps));
    float breakUp = smoothstep(vAge * 0.62, vAge * 0.62 + 0.26, wisps + (1.0 - v) * 0.35);
    coreLine = (exp(-pow((v - 0.25) * 16.0, 2.0)) + innerRing * 0.65) * breakUp;
    bodyBand = (mainRing + innerRing * 0.55 + outerHalo * 0.75) * breakUp;
    outerEdge = smoothstep(0.34, 0.78, v) * outerHalo * breakUp;
  } else {
    // Mode 0: Sculpted 3D Swept Mach Shockwave Bell-Cone (Pinterest wallpaper look!)
    float crest = exp(-pow((v - 0.20) * 8.5, 2.0));
    float skirtFade = smoothstep(0.04, 0.20, v) * (1.0 - smoothstep(0.45, 1.0, v));
    float wispMask = smoothstep(0.22 + vAge * 0.42 + v * 0.24, 0.70 + vAge * 0.18, wisps);
    float secondary = exp(-pow((v - 0.52) * 8.5, 2.0)) * (0.45 + 0.55 * wispMask);
    coreLine = crest * (0.78 + 0.22 * wispMask);
    bodyBand = clamp(crest * 1.15 + skirtFade * (0.42 + 0.78 * wispMask) + secondary * 0.65, 0.0, 1.4);
    outerEdge = clamp(smoothstep(0.30, 0.88, v) * (0.45 + 0.75 * wispMask) + secondary * 0.9, 0.0, 1.0);
  }

  // Slight angular energy shimmer so rings feel alive & anime-painted
  float angPulse = 0.82 + 0.18 * sin(ang * 4.0 + vSeed * 25.0 + uT * 5.0);

  if (uPass < 0.5) {
    // Pass A (NormalBlending): Deep sapphire contrast backing so white/cyan/magenta POP in daylight!
    float a = clamp(bodyBand * vAlpha * 0.44, 0.0, 0.58);
    if (a <= 0.008) discard;
    vec3 backCol = mix(uDeep, uMagenta * 0.28, outerEdge * vChroma * 0.55);
    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.72), 0.0, 0.85);
    gl_FragColor = vec4(mix(backCol, uFog, fg), a);
    return;
  }

  // Pass B (AdditiveBlending): Electric Cyan -> Iridescent Magenta-Violet Fringe -> Blazing White Core!
  float atten = exp(-vDist * uFogD * 0.34);
  float rimBoost = mix(1.22, 0.92, vNdotV); // Brighter on grazing 3D edges!
  vec3 col = mix(uCyan, uMagenta, clamp(outerEdge * (0.35 + 0.85 * vChroma), 0.0, 1.0));
  col = mix(col, uCore, clamp(coreLine * 1.15, 0.0, 1.0));

  float val = (bodyBand * 0.78 + coreLine * 0.92) * vAlpha * vInt * angPulse * rimBoost * atten;
  if (val <= 0.005) discard;
  gl_FragColor = vec4(min(col * val, vec3(1.95)), clamp(val, 0.0, 1.0));
}`;

// ---- 2B. Terrain-Conforming 3D Ground Shockwave Sheet (Solo Leveling Press / Beam Floor Recoil!)
const GROUND_WAVE_VS = /* glsl */`
varying vec2 vLocal;
varying float vDist;
void main() {
  vLocal = uv * 2.0 - 1.0; // -1 .. +1 normalized disc
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const GROUND_WAVE_FS = /* glsl */`
uniform vec3 uCore, uCyan, uMagenta, uDeep;
uniform float uT, uAge, uAlpha, uMode, uChroma, uSeed, uFogD;
varying vec2 vLocal;
varying float vDist;
${NOISE_GLSL}

void main() {
  float r = length(vLocal);
  if (r >= 1.0 || uAlpha <= 0.004) discard;
  float ang = atan(vLocal.y, vLocal.x);
  vec2 circ = vec2(cos(ang), sin(ang));

  float wisp = fbm3(circ * 3.8 + vec2(r * 5.2 - uAge * 4.5, uSeed * 17.0));
  float fineSpokes = fbm3(circ * 14.0 + vec2(r * 2.5 - uAge * 6.0, uSeed * 9.0));
  float atten = exp(-vDist * uFogD * 0.36);

  float energy = 0.0;
  float core = 0.0;
  float magMix = 0.0;

  if (uMode < 0.5) {
    // Mode 0: Frieren Beam-Firing Floor Recoil Glow + Fast Concentric Shock Ring!
    float front = mix(0.14, 0.94, pow(uAge, 0.62));
    float rMain = exp(-pow((r - front) * 16.0, 2.0));
    float rTrail = exp(-pow((r - front * 0.72) * 14.0, 2.0)) * 0.50;
    float centerPool = exp(-r * r * 11.0) * (1.0 - uAge * 0.65) * 0.65;
    float spokes = smoothstep(0.45, 0.88, fineSpokes) * smoothstep(0.08, 0.25, r) * (1.0 - smoothstep(front, front + 0.14, r)) * 0.38;
    energy = (rMain * 1.25 + rTrail + centerPool + spokes) * (0.75 + 0.25 * wisp);
    core = rMain * 1.05 + centerPool * 0.45;
    magMix = smoothstep(front - 0.18, front + 0.08, r) * 0.78;
  } else if (uMode < 1.5) {
    // Mode 1: Solo Leveling Multi-Ring Ground Press (3 crisp stepped concentric rings + radial cel brush strokes!)
    float f1 = mix(0.10, 0.94, pow(clamp(uAge * 1.18, 0.0, 1.0), 0.58));
    float f2 = mix(0.06, 0.78, pow(clamp((uAge - 0.07) * 1.25, 0.0, 1.0), 0.62));
    float f3 = mix(0.04, 0.56, pow(clamp((uAge - 0.14) * 1.32, 0.0, 1.0), 0.66));
    float ring1 = exp(-pow((r - f1) * 20.0, 2.0)) * (0.72 + 0.50 * wisp);
    float ring2 = exp(-pow((r - f2) * 22.0, 2.0)) * 0.88;
    float ring3 = exp(-pow((r - f3) * 24.0, 2.0)) * 0.74;
    // Crisp radial cel brush spokes tearing outward between inner & outer rings
    float spokes = pow(smoothstep(0.46, 0.90, fineSpokes), 1.6) * smoothstep(0.12, 0.24, r) * (1.0 - smoothstep(f1 - 0.04, f1 + 0.06, r)) * 0.64;
    // Subtle crisp inner arcane core ring (keeps Vivi 100% readable!)
    float innerCore = exp(-r * r * 22.0) * (1.0 - uAge * 0.55) * 0.68;
    // Subtle rune-like segmented tick band on ring2
    float ticks = smoothstep(0.45, 0.75, sin(ang * 24.0 + uT * 2.5)) * exp(-pow((r - f2 * 0.88) * 30.0, 2.0)) * 0.52;
    energy = ring1 * 1.30 + ring2 * 1.00 + ring3 * 0.78 + spokes + innerCore + ticks;
    core = ring1 * 0.90 + ring2 * 0.72 + innerCore * 0.80;
    magMix = clamp(smoothstep(f2, f1 + 0.05, r) * 0.88 + spokes * 0.45, 0.0, 1.0);
  } else {
    // Mode 2: Sakuga Ground Blast Shockwave (blazing double shock front + jagged radial cel teeth!)
    float f1 = mix(0.12, 0.96, pow(uAge, 0.52));
    float jag = (wisp - 0.5) * 0.12;
    float front = exp(-pow((r - (f1 + jag)) * 16.0, 2.0));
    float echo = exp(-pow((r - f1 * 0.64) * 18.0, 2.0)) * 0.72;
    float flash = exp(-r * r * 12.0) * (1.0 - smoothstep(0.0, 0.40, uAge)) * 0.95;
    float rays = smoothstep(0.48, 0.92, fineSpokes) * (1.0 - smoothstep(f1, f1 + 0.1, r)) * 0.58;
    energy = front * 1.35 + echo + flash + rays;
    core = front * 1.05 + flash * 0.95;
    magMix = clamp(smoothstep(f1 * 0.55, f1 + 0.06, r) * 0.92, 0.0, 1.0);
  }

  float edgeFade = 1.0 - smoothstep(0.84, 1.0, r);
  float val = energy * edgeFade * uAlpha * atten;
  if (val <= 0.005) discard;

  vec3 col = mix(uCyan, uMagenta, magMix * uChroma);
  col = mix(col, uCore, clamp(core * 0.88, 0.0, 1.0));
  gl_FragColor = vec4(min(col * val, vec3(1.85)), clamp(val, 0.0, 1.0));
}`;

// ---- 2C. 3D Swirling Vortex Ribbons, Cel Wind-Shear Slash Arcs & Snapping Electric Whip Arcs
const RIBBON_VS = /* glsl */`
attribute vec4 iPos;   // xyz: origin world pos, w: length (m)
attribute vec4 iAxis;  // xyz: unit forward axis, w: radius (m)
attribute vec4 iState; // x: alpha (0..1), y: ageU (0..1), z: phase (rad), w: mode (0 helix vortex, 1 cel wind arc, 2 electric whip)
attribute vec4 iStyle; // x: width (m), y: turns/bend, z: seed, w: chromaMix

uniform float uT;
varying vec2 vUv;
varying float vAlpha, vAge, vMode, vSeed, vChroma, vDist;

float rh(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.02) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iAxis.xyz);
  vec3 upRef = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upRef, fwd));
  vec3 up = cross(fwd, right);

  float s = position.x;    // 0 .. 1 along ribbon
  float side = position.y; // -0.5 .. +0.5
  float len = iPos.w;
  float rad = iAxis.w;
  float phase = iState.z;
  float mode = iState.w;
  float bend = iStyle.y;
  float seed = iStyle.z;

  vec3 center, tangent;
  float halfW = iStyle.x * sin(clamp(s, 0.0, 1.0) * 3.14159265);

  if (mode < 0.5) {
    // Mode 0: 3D Helical Beam-Corridor Vortex Ribbon spiraling smoothly around the beam!
    float ang = phase + s * bend * 6.2831853 - uT * 6.5;
    float rHere = rad * mix(0.42, 1.28, pow(s, 0.72));
    float rNext = rad * mix(0.42, 1.28, pow(min(1.0, s + 0.03), 0.72));
    float angN = phase + min(1.0, s + 0.03) * bend * 6.2831853 - uT * 6.5;
    center = iPos.xyz + fwd * (s * len) + (right * cos(ang) + up * sin(ang)) * rHere;
    vec3 nextP = iPos.xyz + fwd * (min(1.0, s + 0.03) * len) + (right * cos(angN) + up * sin(angN)) * rNext;
    tangent = normalize(nextP - center + vec3(1e-4));
  } else if (mode < 1.5) {
    // Mode 1: Sweeping Cel Wind-Shear Slash Arc curving outward & upward (Solo Leveling style!)
    float a0 = phase;
    float sweep = bend * s;
    float rHere = rad + s * len * 0.72;
    float lift = pow(s, 1.35) * len * 0.85;
    vec3 radialDir = right * cos(a0 + sweep) + up * sin(a0 + sweep);
    vec3 radialNext = right * cos(a0 + bend * min(1.0, s + 0.03)) + up * sin(a0 + bend * min(1.0, s + 0.03));
    center = iPos.xyz + radialDir * rHere + fwd * lift;
    vec3 nextP = iPos.xyz + radialNext * (rad + min(1.0, s + 0.03) * len * 0.72) + fwd * (pow(min(1.0, s + 0.03), 1.35) * len * 0.85);
    tangent = normalize(nextP - center + vec3(1e-4));
    // Taper aggressively at tip like a hand-drawn sakuga brush stroke!
    halfW = iStyle.x * smoothstep(0.0, 0.16, s) * pow(max(0.0, 1.0 - s), 0.78);
  } else {
    // Mode 2: Snapping 24fps Sakuga Electric Whip Arc!
    float snapT = floor(uT * 24.0);
    float segK = floor(s * 10.0);
    float jx = (rh(segK * 13.7 + seed * 91.0 + snapT * 7.3) - 0.5) * 2.0;
    float jy = (rh(segK * 29.3 + seed * 47.0 + snapT * 11.1) - 0.5) * 2.0;
    float env = sin(s * 3.14159265);
    float arcAng = phase + s * bend;
    vec3 baseDir = right * cos(arcAng) + up * sin(arcAng);
    center = iPos.xyz + fwd * (s * len) + baseDir * (rad * (0.4 + 0.85 * s))
           + (right * jx + up * jy) * (rad * 0.42 * env);
    tangent = normalize(fwd * len + baseDir * rad + vec3(1e-4));
    halfW = iStyle.x * (0.35 + 0.65 * env);
  }

  vec3 toCam = normalize(cameraPosition - center);
  vec3 binorm = cross(toCam, tangent);
  float bl = length(binorm);
  binorm = bl > 1e-4 ? binorm / bl : right;

  vec3 wp = center + binorm * (side * 2.0 * halfW);
  vUv = vec2(s, side * 2.0); // x: 0..1 along, y: -1..+1 across
  vAlpha = iState.x;
  vAge = iState.y;
  vMode = mode;
  vSeed = seed;
  vChroma = iStyle.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const RIBBON_FS = /* glsl */`
uniform vec3 uCore, uCyan, uMagenta;
uniform float uT, uFogD;
varying vec2 vUv;
varying float vAlpha, vAge, vMode, vSeed, vChroma, vDist;
${NOISE_GLSL}

void main() {
  float s = vUv.x;
  float across = abs(vUv.y);
  float atten = exp(-vDist * uFogD * 0.35);

  // Flowing sakuga brush erosion along the ribbon
  float n = fbm3(vec2(s * 6.5 - uT * 5.0 + vSeed * 19.0, vUv.y * 2.0 + vSeed * 7.0));
  float headTail = smoothstep(0.0, 0.12, s) * (1.0 - smoothstep(0.76, 1.0, s));
  float dissolve = smoothstep(vAge * 0.58, vAge * 0.58 + 0.28, n + (1.0 - across) * 0.48);

  float core = exp(-across * across * (vMode > 1.5 ? 16.0 : 10.5));
  float body = pow(max(0.0, 1.0 - across), vMode > 1.5 ? 1.8 : 1.45) * dissolve;
  float val = (body * 0.85 + core * 1.20) * headTail * vAlpha * atten;
  if (val <= 0.006) discard;

  // Iridescent cyan-to-magenta gradient along width & length + white-hot core!
  float magT = clamp(across * 0.95 + sin(s * 6.283 + vSeed * 12.0) * 0.25, 0.0, 1.0) * vChroma;
  vec3 col = mix(uCyan, uMagenta, magT);
  col = mix(col, uCore, clamp(core * 1.15, 0.0, 1.0));
  gl_FragColor = vec4(min(col * val, vec3(1.90)), clamp(val, 0.0, 1.0));
}`;

// ---- 2D. Blazing 3D Anime Energy Beam (Core + Chromatic Plasma Sheath!)
const BEAM_VS = /* glsl */`
attribute vec4 iPos;   // xyz: origin, w: length (m)
attribute vec4 iAxis;  // xyz: unit forward dir, w: radius (m)
attribute vec4 iState; // x: alpha (0..1), y: ageU (0..1), z: chromaMix, w: pulseSeed

varying vec2 vUv;
varying float vNdotV, vAlpha, vAge, vChroma, vSeed, vDist;

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.05 || iAxis.w <= 0.005) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iAxis.xyz);
  vec3 upRef = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upRef, fwd));
  vec3 up = cross(fwd, right);

  // Subtle muzzle taper & high-energy swell along the beam length
  float zFrac = position.z; // 0..1
  float swell = mix(0.68, 1.0, smoothstep(0.0, 0.07, zFrac)) * mix(1.0, 1.18, smoothstep(0.75, 1.0, zFrac));
  vec3 wp = iPos.xyz + fwd * (zFrac * iPos.w) + (right * position.x + up * position.y) * (iAxis.w * swell);
  vec3 wn = normalize(right * normal.x + up * normal.y);
  vec3 V = normalize(cameraPosition - wp);

  vUv = uv;
  vNdotV = abs(dot(wn, V));
  vAlpha = iState.x;
  vAge = iState.y;
  vChroma = iState.z;
  vSeed = iState.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const BEAM_FS = /* glsl */`
uniform vec3 uCore, uCyan, uMagenta;
uniform float uT, uFogD;
varying vec2 vUv;
varying float vNdotV, vAlpha, vAge, vChroma, vSeed, vDist;
${NOISE_GLSL}

void main() {
  float atten = exp(-vDist * uFogD * 0.28);
  // Axial rushing plasma streaks at supersonic speed!
  float ang = vUv.x * 6.2831853;
  vec2 circ = vec2(cos(ang), sin(ang));
  float flow = fbm3(circ * 2.2 + vec2(vUv.y * 8.0 - uT * 18.0, vSeed * 15.0));

  // Viewing straight through center (vNdotV near 1) = blinding pure-white core!
  // Grazing sheath edges (vNdotV near 0) = vivid electric cyan -> violet-magenta plasma fringe!
  float core = pow(clamp(vNdotV, 0.0, 1.0), 2.35);
  float sheath = pow(clamp(vNdotV, 0.0, 1.0), 0.85) * (0.72 + 0.38 * flow);
  float endCap = smoothstep(0.0, 0.03, vUv.y) * (1.0 - smoothstep(0.96, 1.0, vUv.y));
  float flicker = 0.92 + 0.08 * sin(uT * 32.0 + vUv.y * 14.0);

  vec3 col = mix(uMagenta, uCyan, smoothstep(0.08, 0.52, vNdotV) * (1.0 - 0.35 * vChroma) + 0.35 * (1.0 - vChroma));
  col = mix(col, uCore, clamp(core * 1.4, 0.0, 1.0));

  float val = (sheath * 0.85 + core * 1.35) * endCap * vAlpha * flicker * atten;
  if (val <= 0.005) discard;
  gl_FragColor = vec4(min(col * val, vec3(2.05)), clamp(val, 0.0, 1.0));
}`;

// ---- 2E. 3D Compression Shock Dome & Frieren Ep.24 Honeycomb Hex Deflection Barrier
const DOME_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world center, w: radius (m)
attribute vec4 iAxis;  // xyz: unit pole axis (faces incoming beam or +Y), w: zSquash (0.4..1.0)
attribute vec4 iState; // x: alpha (0..1), y: ageU (0..1), z: mode (0 compression dome, 1 hex shield), w: chromaMix

varying vec3 vLocalN;
varying vec2 vUv;
varying float vNdotV, vAlpha, vAge, vMode, vChroma, vDist;

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.02) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iAxis.xyz);
  vec3 upRef = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upRef, fwd));
  vec3 up = cross(fwd, right);

  vec3 lp = vec3(position.x, position.y, position.z * iAxis.w);
  vec3 wp = iPos.xyz + (right * lp.x + up * lp.y + fwd * lp.z) * iPos.w;
  vec3 wn = normalize(right * normal.x + up * normal.y + fwd * (normal.z / max(0.35, iAxis.w)));
  vec3 V = normalize(cameraPosition - wp);

  vLocalN = normalize(position);
  vUv = uv;
  vNdotV = abs(dot(wn, V));
  vAlpha = iState.x;
  vAge = iState.y;
  vMode = iState.z;
  vChroma = iState.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const DOME_FS = /* glsl */`
uniform vec3 uCore, uCyan, uMagenta;
uniform float uT, uFogD;
varying vec3 vLocalN;
varying vec2 vUv;
varying float vNdotV, vAlpha, vAge, vMode, vChroma, vDist;

// Exact 2D hexagonal tiling distance (0 at cell border, 0.5 at cell center) + cell ID
vec4 hexGrid(vec2 p) {
  const vec2 s = vec2(1.0, 1.7320508);
  vec4 hC = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
  vec4 h = vec4(p - hC.xy * s, p - (hC.zw + 0.5) * s);
  vec2 local = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? h.xy : h.zw;
  vec2 id = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? hC.xy : hC.zw + 0.5;
  vec2 a = abs(local);
  float edge = 0.5 - max(dot(a, s * 0.5), a.x);
  return vec4(local, edge, fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453));
}

void main() {
  float atten = exp(-vDist * uFogD * 0.34);
  float fres = pow(max(0.0, 1.0 - vNdotV), 2.35);
  float rimFade = 1.0 - smoothstep(0.76, 1.0, vUv.y);

  if (vMode > 0.5) {
    // Mode 1: Frieren Ep.24 Honeycomb Hex Deflection Barrier!
    vec2 hexUv = vLocalN.xy * 7.2;
    vec4 hx = hexGrid(hexUv);
    float edgeLine = 1.0 - smoothstep(0.020, 0.075, hx.z);
    float cellGlow = smoothstep(0.08, 0.35, hx.z) * (0.28 + 0.72 * hx.w);

    float polarR = vUv.y;
    float impactHot = exp(-polarR * polarR * 12.0);
    float pulseFront = fract(uT * 1.45 - polarR * 1.35);
    float ripple = exp(-pow((pulseFront - 0.5) * 7.5, 2.0)) * 0.68;
    float outerRim = smoothstep(0.65, 0.90, polarR) * rimFade;

    float cellFill = cellGlow * (impactHot * 0.85 + ripple * 0.34 + fres * 0.36);
    float val = (edgeLine * (0.95 + impactHot * 1.25 + ripple * 0.62 + outerRim * 0.75) + cellFill + impactHot * 0.62) * rimFade * vAlpha * atten;
    if (val <= 0.006) discard;

    vec3 col = mix(uCyan, uMagenta, clamp(outerRim * 0.88 + ripple * 0.45, 0.0, 1.0) * vChroma);
    col = mix(col, uCore, clamp(impactHot * 1.1 + edgeLine * (0.45 + 0.55 * impactHot), 0.0, 1.0));
    gl_FragColor = vec4(min(col * val, vec3(1.95)), clamp(val, 0.0, 1.0));
    return;
  }

  // Mode 0: Crisp 3D Sakuga Compression Shock Dome!
  float band = fres * 1.15 + exp(-pow((vUv.y - 0.74) * 8.5, 2.0)) * 0.45;
  float val = band * rimFade * vAlpha * atten;
  if (val <= 0.005) discard;
  vec3 col = mix(uCyan, uMagenta, clamp(fres * 0.78, 0.0, 1.0) * vChroma);
  col = mix(col, uCore, clamp(pow(fres, 2.2) * 1.1, 0.0, 1.0));
  gl_FragColor = vec4(min(col * val, vec3(1.75)), clamp(val, 0.0, 1.0));
}`;

// ---- 2F. Anamorphic Muzzle Cross-Flares, Sakuga Speed-Streaks & Diamond Motes
const STREAK_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: size (m)
attribute vec4 iVel;   // xyz: velocity (for streak dir), w: stretch
attribute vec4 iState; // x: alpha (0..1), y: spin/rot, z: mode (0 anamorphic flare, 1 speed streak, 2 diamond mote), w: chromaMix

varying vec2 vUv;
varying float vAlpha, vMode, vChroma, vDist;

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.004) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 right, up;
  vec2 sc;

  if (iState.z < 0.5) {
    // Mode 0: Crisp Horizontal Anamorphic Cross-Flare (wide screen-aligned X!)
    float cs = cos(iState.y), sn = sin(iState.y);
    right = camRight * cs + camUp * sn;
    up    = -camRight * sn + camUp * cs;
    sc = vec2(iPos.w * iVel.w, iPos.w);
  } else if (iState.z < 1.5) {
    // Mode 1: Velocity-stretched sakuga speed-streak needle!
    vec3 v = iVel.xyz;
    float spd = length(v);
    vec3 dir = spd > 0.05 ? v / spd : camUp;
    vec3 toCam = normalize(cameraPosition - iPos.xyz);
    right = cross(toCam, dir);
    float rl = length(right);
    right = rl > 1e-4 ? right / rl : camRight;
    up = dir;
    sc = vec2(iPos.w, iPos.w * clamp(2.4 + spd * 0.32 * iVel.w, 2.2, 12.0));
  } else {
    // Mode 2: Diamond energy mote
    float cs = cos(iState.y), sn = sin(iState.y);
    right = camRight * cs + camUp * sn;
    up    = -camRight * sn + camUp * cs;
    sc = vec2(iPos.w * 1.1, iPos.w * 1.1);
  }

  vec3 wp = iPos.xyz + right * (position.x * sc.x * 2.0) + up * (position.y * sc.y * 2.0);
  vUv = position.xy * 2.0; // -1 .. +1
  vAlpha = iState.x;
  vMode = iState.z;
  vChroma = iState.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const STREAK_FS = /* glsl */`
uniform vec3 uCore, uCyan, uMagenta;
uniform float uT, uFogD;
varying vec2 vUv;
varying float vAlpha, vMode, vChroma, vDist;

void main() {
  float atten = exp(-vDist * uFogD * 0.30);
  vec2 p = vUv;

  if (vMode < 0.5) {
    // Mode 0: Razor-Sharp Anamorphic Horizontal Lens-Flare + Star Cross!
    float horizBar = exp(-abs(p.y) * 28.0) * (1.0 - smoothstep(0.05, 1.0, abs(p.x)));
    float vertRay  = exp(-abs(p.x) * 22.0) * (1.0 - smoothstep(0.04, 0.85, abs(p.y))) * 0.55;
    float diag1 = exp(-abs(p.x * 3.0 + p.y) * 16.0) * (1.0 - smoothstep(0.0, 0.65, length(vec2(p.x * 1.8, p.y)))) * 0.38;
    float diag2 = exp(-abs(p.x * 3.0 - p.y) * 16.0) * (1.0 - smoothstep(0.0, 0.65, length(vec2(p.x * 1.8, p.y)))) * 0.38;
    float core = exp(-dot(vec2(p.x * 3.2, p.y * 1.6), vec2(p.x * 3.2, p.y * 1.6)) * 14.0);
    float val = (core * 1.45 + horizBar * 1.25 + vertRay + diag1 + diag2) * vAlpha * atten;
    if (val <= 0.005) discard;
    vec3 col = mix(uCyan, uMagenta, clamp(abs(p.x) * 0.85 * vChroma, 0.0, 1.0));
    col = mix(col, uCore, clamp(core * 1.25 + horizBar * 0.82, 0.0, 1.0));
    gl_FragColor = vec4(min(col * val, vec3(2.05)), clamp(val, 0.0, 1.0));
    return;
  }

  if (vMode < 1.5) {
    // Mode 1: Razor Sakuga Speed-Streak Needle
    float xW = abs(p.x) / max(0.15, 1.0 - max(0.0, -p.y) * 0.78);
    if (xW >= 1.0 || abs(p.y) >= 1.0) discard;
    float head = exp(-((p.y - 0.35) * (p.y - 0.35) * 4.5 + xW * xW * 9.0));
    float body = (1.0 - smoothstep(0.10, 1.0, xW)) * smoothstep(-1.0, 0.42, p.y);
    float val = (head * 1.55 + body * 0.88) * vAlpha * atten;
    if (val <= 0.005) discard;
    vec3 col = mix(uCyan, uMagenta, clamp((0.45 - p.y * 0.5) * vChroma, 0.0, 1.0));
    col = mix(col, uCore, clamp(head * 1.25, 0.0, 1.0));
    gl_FragColor = vec4(min(col * val, vec3(1.95)), clamp(val, 0.0, 1.0));
    return;
  }

  // Mode 2: Diamond Cross-Glint Mote
  float d = abs(p.x) + abs(p.y);
  float crossG = exp(-abs(p.x) * 9.5 - abs(p.y) * 1.8) + exp(-abs(p.y) * 9.5 - abs(p.x) * 1.8);
  float shape = clamp((1.0 - smoothstep(0.22, 0.82, d)) + crossG * 0.52, 0.0, 1.0);
  float val = shape * vAlpha * atten;
  if (val <= 0.006) discard;
  vec3 col = mix(uCyan, uMagenta, 0.45 * vChroma);
  col = mix(col, uCore, clamp(shape, 0.0, 1.0));
  gl_FragColor = vec4(min(col * val, vec3(1.85)), clamp(val, 0.0, 1.0));
}`;

// ============================================================================
// 3. Main Factory: createVfxAnimeWaves
// ============================================================================
export function createVfxAnimeWaves({
  heightAt = () => 0,
  fog = { colour: 0x09132c, density: 0.008 },
  palette = DEFAULT_PALETTE,
  onTrigger = null,
  onImpact = null,
  seed = 20261209,
  maxRings = 48,
  maxGroundWaves = 4,
  maxRibbons = 56,
  maxBeams = 8,
  maxDomes = 10,
  maxStreaks = 240,
} = {}) {
  const rng = mulberry32(seed);
  const rand = (a, b) => a + (b - a) * rng();

  const object = new THREE.Group();
  object.name = 'vfx-anime-waves';

  let sampleHeight = heightAt;
  const fogCol = new THREE.Color(fog?.colour ?? 0x09132c);

  const uT = { value: 0 };
  const uFogD = { value: fog?.density ?? 0.008 };
  const uFog = { value: new THREE.Vector3(fogCol.r, fogCol.g, fogCol.b) };
  const uCore = { value: new THREE.Vector3(...(palette.core || DEFAULT_PALETTE.core)) };
  const uCyan = { value: new THREE.Vector3(...(palette.cyan || DEFAULT_PALETTE.cyan)) };
  const uMagenta = { value: new THREE.Vector3(...(palette.magenta || DEFAULT_PALETTE.magenta)) };
  const uDeep = { value: new THREE.Vector3(...(palette.deep || DEFAULT_PALETTE.deep)) };

  // ---- Layer 1: Sculpted 3D Shockwave Rings & Mach Bells (Backing + Additive Chromatic)
  const ringBase = buildWaveRingGeo(64, 8);
  const rGeo = new THREE.InstancedBufferGeometry();
  rGeo.index = ringBase.index;
  rGeo.setAttribute('position', ringBase.attributes.position);
  rGeo.setAttribute('uv', ringBase.attributes.uv);
  const rPosArr = new Float32Array(maxRings * 4);
  const rAxisArr = new Float32Array(maxRings * 4);
  const rStArr = new Float32Array(maxRings * 4);
  const rStyArr = new Float32Array(maxRings * 4);
  const attrRPos = new THREE.InstancedBufferAttribute(rPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrRAxis = new THREE.InstancedBufferAttribute(rAxisArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrRSt = new THREE.InstancedBufferAttribute(rStArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrRSty = new THREE.InstancedBufferAttribute(rStyArr, 4).setUsage(THREE.DynamicDrawUsage);
  rGeo.setAttribute('iPos', attrRPos);
  rGeo.setAttribute('iAxis', attrRAxis);
  rGeo.setAttribute('iState', attrRSt);
  rGeo.setAttribute('iStyle', attrRSty);
  rGeo.instanceCount = 0;

  const ringBackMesh = new THREE.Mesh(
    rGeo,
    new THREE.ShaderMaterial({
      uniforms: { uCore, uCyan, uMagenta, uDeep, uFog, uFogD, uT, uPass: { value: 0 } },
      vertexShader: RING_VS,
      fragmentShader: RING_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    }),
  );
  ringBackMesh.frustumCulled = false;
  ringBackMesh.renderOrder = 3;
  ringBackMesh.visible = false;

  const ringGlowMesh = new THREE.Mesh(
    rGeo,
    new THREE.ShaderMaterial({
      uniforms: { uCore, uCyan, uMagenta, uDeep, uFog, uFogD, uT, uPass: { value: 1 } },
      vertexShader: RING_VS,
      fragmentShader: RING_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  ringGlowMesh.frustumCulled = false;
  ringGlowMesh.renderOrder = 6;
  ringGlowMesh.visible = false;

  // ---- Layer 2: Terrain-Conforming 3D Ground Shockwave Pool (up to maxGroundWaves slots)
  const GW_SEG = 36;
  const groundSlots = [];
  for (let s = 0; s < maxGroundWaves; s++) {
    const geo = new THREE.PlaneGeometry(2, 2, GW_SEG, GW_SEG);
    geo.rotateX(-Math.PI * 0.5);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uCore, uCyan, uMagenta, uDeep, uFogD, uT,
        uAge: { value: 0 },
        uAlpha: { value: 0 },
        uMode: { value: 0 },
        uChroma: { value: 0.7 },
        uSeed: { value: 0 },
      },
      vertexShader: GROUND_WAVE_VS,
      fragmentShader: GROUND_WAVE_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    mesh.visible = false;
    object.add(mesh);
    groundSlots.push({ mesh, geo, mat, active: null });
  }

  // ---- Layer 3: 3D Helical Vortex Ribbons, Cel Wind-Shear Slash Arcs & Electric Whip Arcs
  const ribBase = buildRibbonGeo(32);
  const rbGeo = new THREE.InstancedBufferGeometry();
  rbGeo.index = ribBase.index;
  rbGeo.setAttribute('position', ribBase.attributes.position);
  rbGeo.setAttribute('uv', ribBase.attributes.uv);
  const rbPosArr = new Float32Array(maxRibbons * 4);
  const rbAxisArr = new Float32Array(maxRibbons * 4);
  const rbStArr = new Float32Array(maxRibbons * 4);
  const rbStyArr = new Float32Array(maxRibbons * 4);
  const attrRbPos = new THREE.InstancedBufferAttribute(rbPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrRbAxis = new THREE.InstancedBufferAttribute(rbAxisArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrRbSt = new THREE.InstancedBufferAttribute(rbStArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrRbSty = new THREE.InstancedBufferAttribute(rbStyArr, 4).setUsage(THREE.DynamicDrawUsage);
  rbGeo.setAttribute('iPos', attrRbPos);
  rbGeo.setAttribute('iAxis', attrRbAxis);
  rbGeo.setAttribute('iState', attrRbSt);
  rbGeo.setAttribute('iStyle', attrRbSty);
  rbGeo.instanceCount = 0;

  const ribbonMesh = new THREE.Mesh(
    rbGeo,
    new THREE.ShaderMaterial({
      uniforms: { uCore, uCyan, uMagenta, uFogD, uT },
      vertexShader: RIBBON_VS,
      fragmentShader: RIBBON_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  ribbonMesh.frustumCulled = false;
  ribbonMesh.renderOrder = 7;
  ribbonMesh.visible = false;

  // ---- Layer 4: Blazing 3D Anime Energy Beam
  const beamBase = buildBeamGeo(24, 6);
  const bmGeo = new THREE.InstancedBufferGeometry();
  bmGeo.index = beamBase.index;
  bmGeo.setAttribute('position', beamBase.attributes.position);
  bmGeo.setAttribute('normal', beamBase.attributes.normal);
  bmGeo.setAttribute('uv', beamBase.attributes.uv);
  const bmPosArr = new Float32Array(maxBeams * 4);
  const bmAxisArr = new Float32Array(maxBeams * 4);
  const bmStArr = new Float32Array(maxBeams * 4);
  const attrBmPos = new THREE.InstancedBufferAttribute(bmPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrBmAxis = new THREE.InstancedBufferAttribute(bmAxisArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrBmSt = new THREE.InstancedBufferAttribute(bmStArr, 4).setUsage(THREE.DynamicDrawUsage);
  bmGeo.setAttribute('iPos', attrBmPos);
  bmGeo.setAttribute('iAxis', attrBmAxis);
  bmGeo.setAttribute('iState', attrBmSt);
  bmGeo.instanceCount = 0;

  const beamMesh = new THREE.Mesh(
    bmGeo,
    new THREE.ShaderMaterial({
      uniforms: { uCore, uCyan, uMagenta, uFogD, uT },
      vertexShader: BEAM_VS,
      fragmentShader: BEAM_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  beamMesh.frustumCulled = false;
  beamMesh.renderOrder = 6;
  beamMesh.visible = false;

  // ---- Layer 5: 3D Compression Shock Dome & Honeycomb Hex Deflection Barrier
  const domeBase = buildDomeGeo(36, 20);
  const dmGeo = new THREE.InstancedBufferGeometry();
  dmGeo.index = domeBase.index;
  dmGeo.setAttribute('position', domeBase.attributes.position);
  dmGeo.setAttribute('normal', domeBase.attributes.normal);
  dmGeo.setAttribute('uv', domeBase.attributes.uv);
  const dmPosArr = new Float32Array(maxDomes * 4);
  const dmAxisArr = new Float32Array(maxDomes * 4);
  const dmStArr = new Float32Array(maxDomes * 4);
  const attrDmPos = new THREE.InstancedBufferAttribute(dmPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrDmAxis = new THREE.InstancedBufferAttribute(dmAxisArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrDmSt = new THREE.InstancedBufferAttribute(dmStArr, 4).setUsage(THREE.DynamicDrawUsage);
  dmGeo.setAttribute('iPos', attrDmPos);
  dmGeo.setAttribute('iAxis', attrDmAxis);
  dmGeo.setAttribute('iState', attrDmSt);
  dmGeo.instanceCount = 0;

  const domeMesh = new THREE.Mesh(
    dmGeo,
    new THREE.ShaderMaterial({
      uniforms: { uCore, uCyan, uMagenta, uFogD, uT },
      vertexShader: DOME_VS,
      fragmentShader: DOME_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  domeMesh.frustumCulled = false;
  domeMesh.renderOrder = 5;
  domeMesh.visible = false;

  // ---- Layer 6: Anamorphic Muzzle Cross-Flares, Sakuga Speed-Streaks & Diamond Motes
  const stQuad = new THREE.PlaneGeometry(1, 1);
  const stGeo = new THREE.InstancedBufferGeometry();
  stGeo.index = stQuad.index;
  stGeo.setAttribute('position', stQuad.attributes.position);
  const stPosArr = new Float32Array(maxStreaks * 4);
  const stVelArr = new Float32Array(maxStreaks * 4);
  const stStArr = new Float32Array(maxStreaks * 4);
  const attrStPos = new THREE.InstancedBufferAttribute(stPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrStVel = new THREE.InstancedBufferAttribute(stVelArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrStSt = new THREE.InstancedBufferAttribute(stStArr, 4).setUsage(THREE.DynamicDrawUsage);
  stGeo.setAttribute('iPos', attrStPos);
  stGeo.setAttribute('iVel', attrStVel);
  stGeo.setAttribute('iState', attrStSt);
  stGeo.instanceCount = 0;

  const streakMesh = new THREE.Mesh(
    stGeo,
    new THREE.ShaderMaterial({
      uniforms: { uCore, uCyan, uMagenta, uFogD, uT },
      vertexShader: STREAK_VS,
      fragmentShader: STREAK_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  streakMesh.frustumCulled = false;
  streakMesh.renderOrder = 8;
  streakMesh.visible = false;

  object.add(ringBackMesh, domeMesh, beamMesh, ringGlowMesh, ribbonMesh, streakMesh);

  // ---- Active Simulation Pools
  const rings = [];
  const ribbons = [];
  const beams = [];
  const domes = [];
  const streaks = [];
  const sched = [];

  function toVec3(v, fallback = [0, 0, 0]) {
    if (!v) return [...fallback];
    if (Array.isArray(v)) return [v[0], v[1], v[2]];
    return [v.x || 0, v.y || 0, v.z || 0];
  }

  function normVec3(v, fallback = [0, 0, 1]) {
    const [x, y, z] = toVec3(v, fallback);
    const l = Math.hypot(x, y, z);
    return l > 1e-5 ? [x / l, y / l, z / l] : [...fallback];
  }

  function basisFromAxis(ax) {
    const [fx, fy, fz] = ax;
    const upRef = Math.abs(fy) < 0.94 ? [0, 1, 0] : [1, 0, 0];
    let rx = upRef[1] * fz - upRef[2] * fy;
    let ry = upRef[2] * fx - upRef[0] * fz;
    let rz = upRef[0] * fy - upRef[1] * fx;
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;
    const ux = fy * rz - fz * ry;
    const uy = fz * rx - fx * rz;
    const uz = fx * ry - fy * rx;
    return { right: [rx, ry, rz], up: [ux, uy, uz] };
  }

  function scheduleEvent(delay, fn) {
    sched.push({ t: 0, delay, fn });
  }

  // ==========================================================================
  // 4. Reusable Low-Level Primitives
  // ==========================================================================

  /** Spawn a sculpted 3D swept shockwave ring / Mach bell / jagged cel starburst ring. */
  function ring(pos, dir = [0, 0, 1], opts = {}) {
    if (rings.length >= maxRings) rings.shift();
    const [x, y, z] = toVec3(pos);
    const [ax, ay, az] = normVec3(dir);
    rings.push({
      x, y, z, ax, ay, az,
      r0: opts.r0 ?? 0.35,
      r1: opts.r1 ?? 2.8,
      depth0: opts.depth0 ?? 0.35,
      depth1: opts.depth1 ?? 1.25,
      slide: opts.slide ?? 0.0, // forward drift distance along axis
      mode: opts.mode ?? 0,     // 0 Mach bell, 1 muzzle ring, 2 cel star disc
      chroma: opts.chroma ?? 0.85,
      thickness: opts.thickness ?? 1.0,
      intensity: opts.intensity ?? 1.15,
      spin: opts.spin ?? rand(0, TAU),
      spinRate: opts.spinRate ?? rand(-1.8, 1.8),
      delay: opts.delay ?? 0,
      life: opts.life ?? 0.95,
      holdPow: opts.holdPow ?? 0.48,
      t: 0,
      seed: rng(),
    });
  }

  /** Stamp a terrain-conforming 3D ground shockwave sheet directly onto real terrain heightAt(x, z). */
  function groundRing(pos, opts = {}) {
    const [cx, , cz] = toVec3(pos);
    const radius = opts.radius ?? 5.5;
    // Find free or oldest ground slot
    let slot = groundSlots.find((s) => !s.active);
    if (!slot) {
      slot = groundSlots.reduce((best, cur) => ((cur.active.t / cur.active.life) > (best.active.t / best.active.life) ? cur : best), groundSlots[0]);
    }
    // Conform all 37×37 vertices smoothly to real terrain heightAt(x, z) + 0.06m!
    const posAttr = slot.geo.attributes.position;
    const uvAttr = slot.geo.attributes.uv;
    for (let i = 0; i < posAttr.count; i++) {
      const lx = (uvAttr.getX(i) * 2 - 1) * radius;
      const lz = (uvAttr.getY(i) * 2 - 1) * radius;
      const wx = cx + lx;
      const wz = cz + lz;
      const wy = sampleHeight(wx, wz) + 0.065;
      posAttr.setXYZ(i, wx, wy, wz);
    }
    posAttr.needsUpdate = true;

    slot.mat.uniforms.uMode.value = opts.mode ?? 1;
    slot.mat.uniforms.uChroma.value = opts.chroma ?? 0.85;
    slot.mat.uniforms.uSeed.value = rng();
    slot.active = {
      delay: opts.delay ?? 0,
      life: opts.life ?? 1.25,
      alpha: opts.alpha ?? 1.15,
      t: 0,
    };
  }

  /** Spawn a 3D helical vortex ribbon (mode 0), cel wind-shear arc (mode 1), or snapping electric whip (mode 2). */
  function ribbon(pos, dir = [0, 0, 1], opts = {}) {
    if (ribbons.length >= maxRibbons) ribbons.shift();
    const [x, y, z] = toVec3(pos);
    const [ax, ay, az] = normVec3(dir);
    ribbons.push({
      x, y, z, ax, ay, az,
      len0: opts.len0 ?? 1.5,
      len1: opts.len1 ?? 9.5,
      rad0: opts.rad0 ?? 0.55,
      rad1: opts.rad1 ?? 1.65,
      width: opts.width ?? 0.24,
      bend: opts.bend ?? 1.6,
      phase: opts.phase ?? rand(0, TAU),
      mode: opts.mode ?? 0,
      chroma: opts.chroma ?? 0.88,
      alpha: opts.alpha ?? 1.0,
      delay: opts.delay ?? 0,
      life: opts.life ?? 1.05,
      t: 0,
      seed: rng(),
    });
  }

  /** Spawn a blazing 3D anime energy beam from origin along dir. */
  function beam(origin, dir = [0, 0, 1], opts = {}) {
    if (beams.length >= maxBeams) beams.shift();
    const [x, y, z] = toVec3(origin);
    const [ax, ay, az] = normVec3(dir);
    beams.push({
      x, y, z, ax, ay, az,
      len: opts.len ?? 14.0,
      rPeak: opts.radius ?? 0.42,
      chroma: opts.chroma ?? 0.78,
      alpha: opts.alpha ?? 1.25,
      delay: opts.delay ?? 0,
      life: opts.life ?? 1.45,
      t: 0,
      seed: rng(),
    });
  }

  /** Spawn a 3D compression shock dome (mode 0) OR Frieren Ep.24 honeycomb hex deflection shield (mode 1). */
  function dome(pos, dir = [0, 1, 0], opts = {}) {
    if (domes.length >= maxDomes) domes.shift();
    const [x, y, z] = toVec3(pos);
    const [ax, ay, az] = normVec3(dir);
    domes.push({
      x, y, z, ax, ay, az,
      r0: opts.r0 ?? 0.5,
      r1: opts.r1 ?? 4.2,
      squash: opts.squash ?? 0.72,
      mode: opts.mode ?? 0,
      chroma: opts.chroma ?? 0.82,
      alpha: opts.alpha ?? 1.1,
      delay: opts.delay ?? 0,
      life: opts.life ?? 1.1,
      t: 0,
    });
  }

  /** Spawn a razor horizontal anamorphic anime lens flare burst. */
  function flare(pos, opts = {}) {
    if (streaks.length >= maxStreaks) streaks.shift();
    const [x, y, z] = toVec3(pos);
    streaks.push({
      x, y, z,
      vx: 0, vy: 0, vz: 0,
      drag: 0,
      size0: opts.size0 ?? 0.55,
      size1: opts.size1 ?? 1.95,
      stretch: opts.stretch ?? 3.6,
      spin: opts.spin ?? 0,
      spinRate: 0,
      mode: 0,
      chroma: opts.chroma ?? 0.72,
      alpha: opts.alpha ?? 1.35,
      delay: opts.delay ?? 0,
      life: opts.life ?? 0.55,
      t: 0,
    });
  }

  /** Spawn a burst of velocity-stretched sakuga speed-streaks & diamond energy motes. */
  function sparks(pos, dir = [0, 1, 0], opts = {}) {
    const [ox, oy, oz] = toVec3(pos);
    const [ax, ay, az] = normVec3(dir);
    const { right, up } = basisFromAxis([ax, ay, az]);
    const count = opts.count ?? 28;
    const spread = opts.spread ?? 0.9;
    const spdMin = opts.spdMin ?? 5.0;
    const spdMax = opts.spdMax ?? 16.0;
    const lifeMin = opts.lifeMin ?? 0.35;
    const lifeMax = opts.lifeMax ?? 0.95;
    const chroma = opts.chroma ?? 0.85;
    const delay = opts.delay ?? 0;

    for (let i = 0; i < count; i++) {
      if (streaks.length >= maxStreaks) streaks.shift();
      const isMote = opts.motes !== false && i % 4 === 0;
      const a = rand(0, TAU);
      const ca = Math.cos(a), sa = Math.sin(a);
      const radial = rand(0.25, 1.0) * spread;
      const fwdMix = opts.radialOnly ? rand(-0.22, 0.35) : rand(0.2, 1.0);
      let vx = ax * fwdMix + (right[0] * ca + up[0] * sa) * radial;
      let vy = ay * fwdMix + (right[1] * ca + up[1] * sa) * radial;
      let vz = az * fwdMix + (right[2] * ca + up[2] * sa) * radial;
      const vl = Math.hypot(vx, vy, vz) || 1;
      const spd = rand(spdMin, spdMax) * (isMote ? 0.38 : 1.0);
      vx = (vx / vl) * spd;
      vy = (vy / vl) * spd;
      vz = (vz / vl) * spd;

      streaks.push({
        x: ox + (right[0] * ca + up[0] * sa) * rand(0.05, opts.spawnRad ?? 0.45),
        y: oy + (right[1] * ca + up[1] * sa) * rand(0.05, opts.spawnRad ?? 0.45),
        z: oz + (right[2] * ca + up[2] * sa) * rand(0.05, opts.spawnRad ?? 0.45),
        vx, vy, vz,
        drag: isMote ? 1.6 : 2.8,
        size0: isMote ? rand(0.06, 0.13) : rand(0.035, 0.082),
        size1: isMote ? rand(0.03, 0.07) : rand(0.018, 0.042),
        stretch: isMote ? 1.0 : rand(1.1, 2.2),
        spin: rand(0, TAU),
        spinRate: rand(-3.0, 3.0),
        mode: isMote ? 2 : 1,
        chroma: rng() < 0.55 ? chroma : chroma * 0.3,
        alpha: rand(0.82, 1.15),
        delay: delay + rand(0.0, opts.stagger ?? 0.08),
        life: rand(lifeMin, lifeMax) * (isMote ? 1.65 : 1.0),
        t: 0,
      });
    }
  }

  // ==========================================================================
  // 5. Five Curated High-Level Sakuga Anime Wave Presets
  // ==========================================================================

  /**
   * 1) `muzzleStack`: Frieren / Zoltraak 3-Layer Stepped Muzzle Shockwave Rings!
   *    3 stepped luminous 3D rings (small -> medium -> huge) aligned perpendicular
   *    to the firing beam + blazing white-cyan laser + horizontal anamorphic flare
   *    + snapping electric whip arcs + ground recoil ring under the caster's feet!
   */
  function muzzleStack(origin, target, opts = {}) {
    const sc = opts.scale ?? 1.0;
    const [ox, oy, oz] = toVec3(origin);
    const [tx, ty, tz] = toVec3(target);
    const dx = tx - ox, dy = ty - oy, dz = tz - oz;
    const len = Math.max(8.0, Math.hypot(dx, dy, dz));
    const dir = [dx / len, dy / len, dz / len];

    // Stepped 3-ring Frieren muzzle stack + 2 pulse follow-up shock rings!
    const stack = [
      { dist: 0.72, r0: 0.28, r1: 1.35, d0: 0.16, d1: 0.42, delay: 0.00, life: 1.45, mode: 1, chroma: 0.52, inten: 1.25 },
      { dist: 1.85, r0: 0.45, r1: 2.35, d0: 0.24, d1: 0.65, delay: 0.05, life: 1.55, mode: 1, chroma: 0.75, inten: 1.22 },
      { dist: 3.10, r0: 0.62, r1: 3.35, d0: 0.34, d1: 0.92, delay: 0.10, life: 1.65, mode: 0, chroma: 0.90, inten: 1.18 },
      // Secondary recoil shock pulse midway through the beam!
      { dist: 1.25, r0: 0.35, r1: 2.05, d0: 0.22, d1: 0.68, delay: 0.42, life: 1.15, mode: 1, chroma: 0.82, inten: 1.08 },
      { dist: 2.55, r0: 0.55, r1: 3.65, d0: 0.34, d1: 1.08, delay: 0.48, life: 1.25, mode: 0, chroma: 0.95, inten: 1.06 },
    ];
    for (const s of stack) {
      ring(
        [ox + dir[0] * s.dist * sc, oy + dir[1] * s.dist * sc, oz + dir[2] * s.dist * sc],
        dir,
        {
          r0: s.r0 * sc, r1: s.r1 * sc,
          depth0: s.d0 * sc, depth1: s.d1 * sc,
          slide: 0.55 * sc,
          mode: s.mode, chroma: s.chroma, intensity: s.inten,
          delay: s.delay, life: s.life, holdPow: 0.34,
        },
      );
    }

    // Blazing pure-white core + electric cyan beam piercing straight through all 3 rings!
    beam([ox + dir[0] * 0.32 * sc, oy + dir[1] * 0.32 * sc, oz + dir[2] * 0.32 * sc], dir, {
      len: len * 1.12, radius: 0.34 * sc, chroma: 0.68, alpha: 1.25, delay: 0.04, life: 1.55,
    });

    // Razor horizontal anamorphic muzzle flash (top-left Pinterest signature!)
    flare([ox + dir[0] * 0.68 * sc, oy + dir[1] * 0.68 * sc, oz + dir[2] * 0.68 * sc], {
      size0: 0.55 * sc, size1: 1.85 * sc, stretch: 4.8, chroma: 0.68, alpha: 1.32, delay: 0.02, life: 1.10,
    });

    // Ground recoil shockwave ring glowing under caster's feet on real terrain!
    groundRing([ox, 0, oz], { mode: 0, radius: 4.8 * sc, chroma: 0.72, alpha: 1.25, delay: 0.02, life: 1.55 });
    groundRing([ox, 0, oz], { mode: 0, radius: 6.2 * sc, chroma: 0.85, alpha: 0.95, delay: 0.38, life: 1.35 });

    // Snapping cyan-violet electric whip arcs crackling off the muzzle stack!
    for (let i = 0; i < 6; i++) {
      ribbon([ox + dir[0] * 0.6 * sc, oy + dir[1] * 0.6 * sc, oz + dir[2] * 0.6 * sc], dir, {
        mode: 2,
        len0: 0.8 * sc, len1: rand(2.8, 5.2) * sc,
        rad0: 0.45 * sc, rad1: rand(1.4, 2.5) * sc,
        width: rand(0.06, 0.11) * sc,
        bend: rand(-1.2, 1.2),
        phase: (i / 6) * TAU + rand(-0.2, 0.2),
        chroma: 0.92,
        delay: 0.04 + i * 0.06,
        life: rand(0.65, 1.15),
      });
    }

    // Forward recoil speed-streaks & diamond sparks
    sparks([ox + dir[0] * 0.7 * sc, oy + dir[1] * 0.7 * sc, oz + dir[2] * 0.7 * sc], dir, {
      count: 34, spread: 0.75, spdMin: 7.0, spdMax: 18.0, spawnRad: 0.55 * sc, chroma: 0.78, delay: 0.04, stagger: 0.22,
    });

    if (onTrigger) {
      scheduleEvent(0.04, () => onTrigger([ox + dir[0] * 1.1 * sc, oy + dir[1] * 1.1 * sc, oz + dir[2] * 1.1 * sc], dir, { kind: 'muzzleStack', scale: sc }));
    }
  }

  /**
   * 2) `machTunnel`: Pinterest Wallpaper Supersonic Chromatic Mach Shockwave Tunnel!
   *    6 giant sculpted 3D swept cyan-white-magenta Mach bell-cones spaced along a
   *    high-speed beam corridor + swirling helical chromatic vortex ribbons +
   *    blazing plasma beam + piercing speed-streaks!
   */
  function machTunnel(origin, target, opts = {}) {
    const sc = opts.scale ?? 1.0;
    const [ox, oy, oz] = toVec3(origin);
    const [tx, ty, tz] = toVec3(target);
    const dx = tx - ox, dy = ty - oy, dz = tz - oz;
    const len = Math.max(11.0, Math.hypot(dx, dy, dz));
    const dir = [dx / len, dy / len, dz / len];

    // 7 staggered sculpted 3D Mach shockwave bells marching down the beam corridor!
    const count = 7;
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const dist = mix(0.65, len * 0.92, u);
      const bellRad = mix(1.45, 3.85, Math.sin(u * Math.PI * 0.78 + 0.18)) * sc;
      ring(
        [ox + dir[0] * dist, oy + dir[1] * dist, oz + dir[2] * dist],
        dir,
        {
          r0: bellRad * 0.24,
          r1: bellRad,
          depth0: 0.45 * sc,
          depth1: mix(1.2, 2.4, u) * sc,
          slide: 1.35 * sc,
          mode: i === 0 ? 1 : 0,
          chroma: mix(0.75, 1.0, u), // Strong iridescent magenta-violet chromatic fringe!
          thickness: 1.15,
          intensity: 1.24,
          delay: u * 0.30,
          life: 1.65,
          holdPow: 0.36,
        },
      );
      // Paired razor inner echo ring on alternating Mach nodes
      if (i % 2 === 1) {
        ring(
          [ox + dir[0] * (dist - 0.35 * sc), oy + dir[1] * (dist - 0.35 * sc), oz + dir[2] * (dist - 0.35 * sc)],
          dir,
          {
            r0: bellRad * 0.18, r1: bellRad * 0.68,
            depth0: 0.25 * sc, depth1: 0.85 * sc,
            slide: 0.9 * sc, mode: 1, chroma: 0.95, intensity: 1.15,
            delay: u * 0.30 + 0.05, life: 1.45, holdPow: 0.38,
          },
        );
      }
    }

    // Blazing core beam + wider outer chromatic pulse beam!
    beam([ox, oy, oz], dir, { len: len * 1.10, radius: 0.56 * sc, chroma: 0.92, alpha: 1.38, delay: 0.02, life: 1.75 });
    flare([ox + dir[0] * 0.5 * sc, oy + dir[1] * 0.5 * sc, oz + dir[2] * 0.5 * sc], {
      size0: 0.85 * sc, size1: 2.6 * sc, stretch: 4.0, chroma: 0.90, alpha: 1.45, delay: 0.02, life: 1.1,
    });

    // 6 swirling 3D helical chromatic vortex ribbons twisting down the entire corridor!
    for (let i = 0; i < 6; i++) {
      ribbon([ox + dir[0] * 0.35, oy + dir[1] * 0.35, oz + dir[2] * 0.35], dir, {
        mode: 0,
        len0: 2.2 * sc,
        len1: len * 1.06,
        rad0: rand(0.45, 0.85) * sc,
        rad1: rand(1.45, 2.55) * sc,
        width: rand(0.20, 0.36) * sc,
        bend: (i % 2 === 0 ? 1 : -1) * rand(1.6, 2.4),
        phase: (i / 6) * TAU,
        chroma: i % 2 === 0 ? 1.0 : 0.68,
        alpha: 1.08,
        delay: 0.03 + i * 0.035,
        life: 1.75,
      });
    }

    // Supersonic wind-shear speed needles streaking along the tunnel!
    sparks([ox + dir[0] * 1.0, oy + dir[1] * 1.0, oz + dir[2] * 1.0], dir, {
      count: 46, spread: 0.45, spdMin: 12.0, spdMax: 24.0, spawnRad: 1.15 * sc, chroma: 0.96, delay: 0.04, stagger: 0.35,
    });

    groundRing([ox, 0, oz], { mode: 0, radius: 5.0 * sc, chroma: 0.92, alpha: 1.05, delay: 0.02, life: 1.45 });

    if (onTrigger) {
      scheduleEvent(0.05, () => onTrigger([ox + dir[0] * 1.8 * sc, oy + dir[1] * 1.8 * sc, oz + dir[2] * 1.8 * sc], dir, { kind: 'machTunnel', scale: sc, len }));
    }
  }

  /**
   * 3) `animeBlast`: Full 3D Sakuga Explosion Shockwaves!
   *    Multi-angle tilted 3D shockwave rings + jagged starburst ring + translucent
   *    3D compression shock dome + sweeping upward cel wind-shear petals +
   *    terrain-conforming ground blast ripple + snapping arcs & speed-streaks!
   */
  function animeBlast(pos, opts = {}) {
    const sc = opts.scale ?? 1.0;
    const [bx, , bz] = toVec3(pos);
    const by = sampleHeight(bx, bz) + 0.15;

    // 1) Blazing anamorphic core flash + 3D compression shock dome!
    flare([bx, by + 1.05 * sc, bz], {
      size0: 1.0 * sc, size1: 3.6 * sc, stretch: 4.5, chroma: 0.85, alpha: 1.55, delay: 0.0, life: 0.85,
    });
    dome([bx, by + 0.05, bz], [0, 1, 0], {
      r0: 0.55 * sc, r1: 5.4 * sc, squash: 0.82, mode: 0, chroma: 0.88, alpha: 1.15, delay: 0.02, life: 1.15,
    });

    // 2) Multi-layer 3D tilted equatorial & starburst anime shockwave rings!
    ring([bx, by + 0.65 * sc, bz], [0, 1, 0], {
      r0: 0.45 * sc, r1: 5.8 * sc, depth0: 0.35 * sc, depth1: 1.65 * sc,
      mode: 2, chroma: 0.92, intensity: 1.35, delay: 0.0, life: 1.25, holdPow: 0.42,
    });
    ring([bx, by + 1.15 * sc, bz], [0.24, 0.92, -0.30], {
      r0: 0.40 * sc, r1: 5.1 * sc, depth0: 0.35 * sc, depth1: 1.45 * sc,
      mode: 0, chroma: 0.98, intensity: 1.25, delay: 0.06, life: 1.35, holdPow: 0.44,
    });
    ring([bx, by + 1.35 * sc, bz], [-0.32, 0.88, 0.35], {
      r0: 0.38 * sc, r1: 4.6 * sc, depth0: 0.30 * sc, depth1: 1.20 * sc,
      mode: 1, chroma: 0.78, intensity: 1.18, delay: 0.12, life: 1.38, holdPow: 0.46,
    });
    // Vertical ascending pressure ring bursting skyward!
    ring([bx, by + 1.6 * sc, bz], [0, 1, 0], {
      r0: 0.60 * sc, r1: 3.4 * sc, depth0: 0.45 * sc, depth1: 1.65 * sc, slide: 2.6 * sc,
      mode: 0, chroma: 0.85, intensity: 1.12, delay: 0.10, life: 1.30, holdPow: 0.42,
    });

    // 3) Terrain-conforming ground blast shockwave ripples!
    groundRing([bx, 0, bz], { mode: 2, radius: 6.4 * sc, chroma: 0.90, alpha: 1.35, delay: 0.0, life: 1.45 });
    groundRing([bx, 0, bz], { mode: 2, radius: 7.4 * sc, chroma: 0.96, alpha: 0.95, delay: 0.22, life: 1.35 });

    // 4) 8 sweeping 3D cel wind-shear brush arcs curving upward & outward + 5 snapping electric whips!
    for (let i = 0; i < 8; i++) {
      ribbon([bx, by + 0.15, bz], [0, 1, 0], {
        mode: 1,
        len0: 0.9 * sc, len1: rand(3.6, 5.4) * sc,
        rad0: 0.35 * sc, rad1: rand(1.1, 1.8) * sc,
        width: rand(0.28, 0.48) * sc,
        bend: (i % 2 === 0 ? 1 : -1) * rand(0.85, 1.35),
        phase: (i / 8) * TAU + rand(-0.15, 0.15),
        chroma: i % 2 === 0 ? 0.95 : 0.58,
        alpha: 1.12,
        delay: 0.02 + i * 0.025,
        life: rand(0.95, 1.45),
      });
    }
    for (let i = 0; i < 5; i++) {
      ribbon([bx, by + 0.45 * sc, bz], [0, 1, 0], {
        mode: 2,
        len0: 0.6 * sc, len1: rand(2.6, 4.2) * sc,
        rad0: 0.6 * sc, rad1: rand(2.2, 3.6) * sc,
        width: rand(0.07, 0.12) * sc,
        bend: rand(-1.4, 1.4),
        phase: (i / 5) * TAU,
        chroma: 0.98,
        delay: 0.04 + i * 0.04,
        life: rand(0.6, 1.05),
      });
    }

    // 5) Radial burst of razor sakuga speed-streaks & glints!
    sparks([bx, by + 0.8 * sc, bz], [0, 1, 0], {
      count: 54, spread: 1.0, spdMin: 6.5, spdMax: 18.0, spawnRad: 0.6 * sc, chroma: 0.92, delay: 0.01, stagger: 0.08,
    });

    if (onImpact) {
      scheduleEvent(0.02, () => onImpact([bx, by, bz], { kind: 'animeBlast', radius: 5.4 * sc, scale: sc }));
    }
  }

  /**
   * 4) `groundPress`: Solo Leveling Hand-Press Multi-Ring Ground Shockwave!
   *    Crisp layered concentric anime shockwave rings & radial brush spokes conforming
   *    directly to the real hill slope (`heightAt`) + sweeping upward cel cyan-blue
   *    wind-shear blades + rising pressure ring + crackling floor arcs!
   */
  function groundPress(pos, opts = {}) {
    const sc = opts.scale ?? 1.0;
    const [gx, , gz] = toVec3(pos);
    const gy = sampleHeight(gx, gz) + 0.08;

    // 3 staggered terrain-conforming multi-ring shockwave waves!
    groundRing([gx, 0, gz], { mode: 1, radius: 5.8 * sc, chroma: 0.68, alpha: 1.38, delay: 0.00, life: 1.65 });
    groundRing([gx, 0, gz], { mode: 1, radius: 7.4 * sc, chroma: 0.85, alpha: 1.15, delay: 0.18, life: 1.75 });
    groundRing([gx, 0, gz], { mode: 0, radius: 4.2 * sc, chroma: 0.55, alpha: 1.10, delay: 0.36, life: 1.45 });

    // Contact flash right where the energy touches the terrain!
    flare([gx, gy + 0.25 * sc, gz], {
      size0: 0.65 * sc, size1: 2.8 * sc, stretch: 4.8, chroma: 0.65, alpha: 1.42, delay: 0.0, life: 0.78,
    });

    // Crisp 3D horizontal shockwave ring skimming above the press + ascending vortex ring!
    ring([gx, gy + 0.32 * sc, gz], [0, 1, 0], {
      r0: 0.35 * sc, r1: 5.2 * sc, depth0: 0.18 * sc, depth1: 0.75 * sc,
      mode: 1, chroma: 0.72, intensity: 1.30, delay: 0.02, life: 1.35, holdPow: 0.42,
    });
    ring([gx, gy + 0.45 * sc, gz], [0, 1, 0], {
      r0: 0.50 * sc, r1: 4.2 * sc, depth0: 0.35 * sc, depth1: 1.35 * sc, slide: 1.85 * sc,
      mode: 0, chroma: 0.88, intensity: 1.18, delay: 0.14, life: 1.45, holdPow: 0.44,
    });

    // 10 sweeping upward Solo-Leveling cel brush-stroke wind arcs curving fiercely around the press!
    for (let i = 0; i < 10; i++) {
      ribbon([gx, gy + 0.05, gz], [0, 1, 0], {
        mode: 1,
        len0: 0.75 * sc, len1: rand(3.4, 5.6) * sc,
        rad0: rand(0.55, 1.05) * sc, rad1: rand(1.45, 2.45) * sc,
        width: rand(0.24, 0.46) * sc,
        bend: (i % 2 === 0 ? 1 : -1) * rand(0.95, 1.55),
        phase: (i / 10) * TAU + rand(-0.12, 0.12),
        chroma: i % 3 === 0 ? 0.88 : 0.45,
        alpha: 1.18,
        delay: 0.02 + i * 0.03,
        life: rand(1.05, 1.65),
      });
    }

    // Crisp radial upward energy sparks & speed needles
    sparks([gx, gy + 0.25 * sc, gz], [0, 1, 0], {
      count: 42, spread: 0.95, spdMin: 5.5, spdMax: 15.0, spawnRad: 0.85 * sc, chroma: 0.72, delay: 0.02, stagger: 0.16,
    });

    if (onImpact) {
      scheduleEvent(0.03, () => onImpact([gx, gy, gz], { kind: 'groundPress', radius: 5.0 * sc, scale: sc }));
    }
  }

  /**
   * 5) `impactDeflect`: Frieren Ep.24 Beam-vs-Honeycomb Hex Barrier Deflection!
   *    Blazing anime laser beam slamming into a curved 3D glowing hexagonal shield,
   *    triggering massive expanding contact shockwave halos, tangential deflection
   *    cel wind-streaks, snapping lightning arcs, and chromatic sparks spraying sideways!
   */
  function impactDeflect(origin, target, opts = {}) {
    const sc = opts.scale ?? 1.0;
    const [ox, oy, oz] = toVec3(origin);
    const [tx, ty, tz] = toVec3(target);
    const dx = tx - ox, dy = ty - oy, dz = tz - oz;
    const len = Math.max(4.5, Math.hypot(dx, dy, dz));
    const dir = [dx / len, dy / len, dz / len];
    const backDir = [-dir[0], -dir[1], -dir[2]];

    // 1) Incoming blazing beam + subtle caster muzzle ring!
    beam([ox, oy, oz], dir, { len, radius: 0.34 * sc, chroma: 0.82, alpha: 1.32, delay: 0.0, life: 1.65 });
    ring([ox + dir[0] * 0.55 * sc, oy + dir[1] * 0.55 * sc, oz + dir[2] * 0.55 * sc], dir, {
      r0: 0.25 * sc, r1: 1.55 * sc, depth0: 0.18 * sc, depth1: 0.45 * sc,
      mode: 1, chroma: 0.65, intensity: 1.20, delay: 0.0, life: 1.25, holdPow: 0.36,
    });

    // 2) Curved 3D Honeycomb Hex Deflection Shield (pole faces incoming beam!)
    // Center sits slightly behind impact point so shield surface meets the beam tip cleanly!
    const shieldRad = 2.65 * sc;
    const shieldSquash = 0.62;
    const scx = tx + dir[0] * (shieldRad * shieldSquash);
    const scy = ty + dir[1] * (shieldRad * shieldSquash);
    const scz = tz + dir[2] * (shieldRad * shieldSquash);
    dome([scx, scy, scz], backDir, {
      r0: shieldRad * 0.88, r1: shieldRad * 1.05, squash: shieldSquash,
      mode: 1, chroma: 0.88, alpha: 1.35, delay: 0.04, life: 1.85,
    });

    // 3) Massive expanding Impact Shockwave Halos flaring off the hex contact point!
    const contactRings = [
      { r0: 0.35, r1: 4.4, d0: 0.22, d1: 0.72, mode: 1, chroma: 0.78, delay: 0.05, life: 1.35 },
      { r0: 0.45, r1: 5.6, d0: 0.30, d1: 1.15, mode: 2, chroma: 0.96, delay: 0.08, life: 1.25 },
      { r0: 0.35, r1: 4.9, d0: 0.24, d1: 0.85, mode: 0, chroma: 0.90, delay: 0.42, life: 1.25 },
    ];
    for (const cr of contactRings) {
      ring([tx, ty, tz], backDir, {
        r0: cr.r0 * sc, r1: cr.r1 * sc, depth0: cr.d0 * sc, depth1: cr.d1 * sc,
        slide: 0.35 * sc, mode: cr.mode, chroma: cr.chroma, intensity: 1.32,
        delay: cr.delay, life: cr.life, holdPow: 0.38,
      });
    }

    // 4) Blazing Anamorphic Contact Flare right on the shield surface!
    flare([tx, ty, tz], {
      size0: 0.85 * sc, size1: 3.1 * sc, stretch: 4.2, chroma: 0.90, alpha: 1.50, delay: 0.05, life: 1.25,
    });

    // 5) Tangential deflection cel wind arcs & electric whips spraying sideways off the curved barrier!
    for (let i = 0; i < 6; i++) {
      ribbon([tx, ty, tz], backDir, {
        mode: 1,
        len0: 0.55 * sc, len1: rand(2.2, 3.6) * sc,
        rad0: 0.45 * sc, rad1: rand(2.1, 3.2) * sc,
        width: rand(0.16, 0.30) * sc,
        bend: (i % 2 === 0 ? 1 : -1) * rand(0.6, 1.1),
        phase: (i / 6) * TAU,
        chroma: 0.92,
        alpha: 1.15,
        delay: 0.06 + i * 0.05,
        life: rand(0.85, 1.35),
      });
    }
    for (let i = 0; i < 4; i++) {
      ribbon([tx, ty, tz], backDir, {
        mode: 2,
        len0: 0.5 * sc, len1: rand(1.8, 3.2) * sc,
        rad0: 0.55 * sc, rad1: rand(2.4, 3.4) * sc,
        width: rand(0.06, 0.10) * sc,
        bend: rand(-1.0, 1.0),
        phase: (i / 4) * TAU + 0.4,
        chroma: 0.98,
        delay: 0.08 + i * 0.08,
        life: rand(0.65, 1.15),
      });
    }

    // Tangential speed-streaks spraying perpendicular to the shield normal!
    sparks([tx, ty, tz], backDir, {
      count: 48, spread: 1.45, radialOnly: true, spdMin: 7.0, spdMax: 18.0, spawnRad: 0.35 * sc, chroma: 0.92, delay: 0.06, stagger: 0.35,
    });

    // Ground glow beneath the deflected clash
    groundRing([tx, 0, tz], { mode: 0, radius: 4.5 * sc, chroma: 0.88, alpha: 1.0, delay: 0.06, life: 1.5 });

    if (onTrigger) {
      scheduleEvent(0.06, () => onTrigger([tx, ty, tz], backDir, { kind: 'impactDeflect', scale: sc }));
    }
  }

  // ==========================================================================
  // 6. Runtime Controls, Update Loop & Warm-up
  // ==========================================================================

  function setHeightAt(fn) {
    if (typeof fn === 'function') sampleHeight = fn;
  }

  function setFog({ colour, density } = {}) {
    if (colour != null) {
      fogCol.set(colour);
      uFog.value.set(fogCol.r, fogCol.g, fogCol.b);
    }
    if (density != null) uFogD.value = density;
  }

  function setPalette(p = {}) {
    if (p.core) uCore.value.set(...p.core);
    if (p.cyan) uCyan.value.set(...p.cyan);
    if (p.magenta) uMagenta.value.set(...p.magenta);
    if (p.deep) uDeep.value.set(...p.deep);
  }

  function clear() {
    rings.length = 0;
    ribbons.length = 0;
    beams.length = 0;
    domes.length = 0;
    streaks.length = 0;
    sched.length = 0;
    rGeo.instanceCount = 0;
    rbGeo.instanceCount = 0;
    bmGeo.instanceCount = 0;
    dmGeo.instanceCount = 0;
    stGeo.instanceCount = 0;
    ringBackMesh.visible = false;
    ringGlowMesh.visible = false;
    ribbonMesh.visible = false;
    beamMesh.visible = false;
    domeMesh.visible = false;
    streakMesh.visible = false;
    for (const s of groundSlots) {
      s.active = null;
      s.mesh.visible = false;
    }
  }

  function update(dt) {
    if (!dt || dt <= 0) return;
    uT.value += dt;

    // 0) Scheduled callbacks
    for (let i = sched.length - 1; i >= 0; i--) {
      const ev = sched[i];
      ev.t += dt;
      if (ev.t >= ev.delay) {
        sched.splice(i, 1);
        ev.fn();
      }
    }

    // 1) Sculpted 3D Shockwave Rings & Mach Bells
    let rCount = 0;
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.t += dt;
      const age = r.t - r.delay;
      if (age < 0) continue;
      if (age >= r.life) { rings.splice(i, 1); continue; }
      const u = age / r.life;
      const ease = Math.pow(u, r.holdPow);
      const rad = mix(r.r0, r.r1, ease);
      const dep = mix(r.depth0, r.depth1, ease);
      const slide = r.slide * ease;
      const alpha = smooth(0.0, 0.08, u) * (1.0 - smooth(0.56, 1.0, u));
      r.spin += r.spinRate * dt;

      const j = rCount * 4;
      rPosArr[j] = r.x + r.ax * slide;
      rPosArr[j + 1] = r.y + r.ay * slide;
      rPosArr[j + 2] = r.z + r.az * slide;
      rPosArr[j + 3] = rad;
      rAxisArr[j] = r.ax; rAxisArr[j + 1] = r.ay; rAxisArr[j + 2] = r.az; rAxisArr[j + 3] = dep;
      rStArr[j] = alpha; rStArr[j + 1] = u; rStArr[j + 2] = r.spin; rStArr[j + 3] = r.mode;
      rStyArr[j] = r.chroma; rStyArr[j + 1] = r.thickness; rStyArr[j + 2] = r.seed; rStyArr[j + 3] = r.intensity;
      rCount++;
    }
    rGeo.instanceCount = rCount;
    ringBackMesh.visible = rCount > 0;
    ringGlowMesh.visible = rCount > 0;
    if (rCount > 0) {
      attrRPos.needsUpdate = true; attrRAxis.needsUpdate = true;
      attrRSt.needsUpdate = true; attrRSty.needsUpdate = true;
    }

    // 2) Terrain-Conforming 3D Ground Shockwaves
    let gwCount = 0;
    for (const s of groundSlots) {
      if (!s.active) { s.mesh.visible = false; continue; }
      s.active.t += dt;
      const age = s.active.t - s.active.delay;
      if (age < 0) { s.mesh.visible = false; continue; }
      if (age >= s.active.life) { s.active = null; s.mesh.visible = false; continue; }
      const u = age / s.active.life;
      const a = s.active.alpha * smooth(0.0, 0.08, u) * (1.0 - smooth(0.62, 1.0, u));
      s.mat.uniforms.uAge.value = u;
      s.mat.uniforms.uAlpha.value = a;
      s.mesh.visible = a > 0.005;
      if (s.mesh.visible) gwCount++;
    }

    // 3) 3D Helical Vortex Ribbons, Cel Wind-Shear Slash Arcs & Electric Whip Arcs
    let rbCount = 0;
    for (let i = ribbons.length - 1; i >= 0; i--) {
      const rb = ribbons[i];
      rb.t += dt;
      const age = rb.t - rb.delay;
      if (age < 0) continue;
      if (age >= rb.life) { ribbons.splice(i, 1); continue; }
      const u = age / rb.life;
      const ease = Math.pow(u, 0.52);
      const len = mix(rb.len0, rb.len1, ease);
      const rad = mix(rb.rad0, rb.rad1, ease);
      const a = rb.alpha * smooth(0.0, 0.10, u) * (1.0 - smooth(0.55, 1.0, u));

      const j = rbCount * 4;
      rbPosArr[j] = rb.x; rbPosArr[j + 1] = rb.y; rbPosArr[j + 2] = rb.z; rbPosArr[j + 3] = len;
      rbAxisArr[j] = rb.ax; rbAxisArr[j + 1] = rb.ay; rbAxisArr[j + 2] = rb.az; rbAxisArr[j + 3] = rad;
      rbStArr[j] = a; rbStArr[j + 1] = u; rbStArr[j + 2] = rb.phase; rbStArr[j + 3] = rb.mode;
      rbStyArr[j] = rb.width * (1.0 - u * 0.35); rbStyArr[j + 1] = rb.bend; rbStyArr[j + 2] = rb.seed; rbStyArr[j + 3] = rb.chroma;
      rbCount++;
    }
    rbGeo.instanceCount = rbCount;
    ribbonMesh.visible = rbCount > 0;
    if (rbCount > 0) {
      attrRbPos.needsUpdate = true; attrRbAxis.needsUpdate = true;
      attrRbSt.needsUpdate = true; attrRbSty.needsUpdate = true;
    }

    // 4) Blazing 3D Anime Energy Beams
    let bmCount = 0;
    for (let i = beams.length - 1; i >= 0; i--) {
      const b = beams[i];
      b.t += dt;
      const age = b.t - b.delay;
      if (age < 0) continue;
      if (age >= b.life) { beams.splice(i, 1); continue; }
      const u = age / b.life;
      // Explosive snap-open -> steady roaring beam -> razor thin pinch-off collapse!
      const open = smooth(0.0, 0.06, u);
      const pinch = 1.0 - smooth(0.68, 1.0, u);
      const rad = b.rPeak * open * (0.20 + 0.80 * pinch);
      const lenNow = b.len * smooth(0.0, 0.10, u);
      const a = b.alpha * open * (1.0 - smooth(0.74, 1.0, u));

      const j = bmCount * 4;
      bmPosArr[j] = b.x; bmPosArr[j + 1] = b.y; bmPosArr[j + 2] = b.z; bmPosArr[j + 3] = lenNow;
      bmAxisArr[j] = b.ax; bmAxisArr[j + 1] = b.ay; bmAxisArr[j + 2] = b.az; bmAxisArr[j + 3] = rad;
      bmStArr[j] = a; bmStArr[j + 1] = u; bmStArr[j + 2] = b.chroma; bmStArr[j + 3] = b.seed;
      bmCount++;
    }
    bmGeo.instanceCount = bmCount;
    beamMesh.visible = bmCount > 0;
    if (bmCount > 0) {
      attrBmPos.needsUpdate = true; attrBmAxis.needsUpdate = true; attrBmSt.needsUpdate = true;
    }

    // 5) 3D Compression Shock Domes & Honeycomb Hex Deflection Barriers
    let dmCount = 0;
    for (let i = domes.length - 1; i >= 0; i--) {
      const d = domes[i];
      d.t += dt;
      const age = d.t - d.delay;
      if (age < 0) continue;
      if (age >= d.life) { domes.splice(i, 1); continue; }
      const u = age / d.life;
      const ease = d.mode > 0.5 ? smooth(0.0, 0.16, u) : Math.pow(u, 0.45);
      const rad = mix(d.r0, d.r1, ease);
      const a = d.alpha * smooth(0.0, 0.08, u) * (1.0 - smooth(d.mode > 0.5 ? 0.72 : 0.48, 1.0, u));

      const j = dmCount * 4;
      dmPosArr[j] = d.x; dmPosArr[j + 1] = d.y; dmPosArr[j + 2] = d.z; dmPosArr[j + 3] = rad;
      dmAxisArr[j] = d.ax; dmAxisArr[j + 1] = d.ay; dmAxisArr[j + 2] = d.az; dmAxisArr[j + 3] = d.squash;
      dmStArr[j] = a; dmStArr[j + 1] = u; dmStArr[j + 2] = d.mode; dmStArr[j + 3] = d.chroma;
      dmCount++;
    }
    dmGeo.instanceCount = dmCount;
    domeMesh.visible = dmCount > 0;
    if (dmCount > 0) {
      attrDmPos.needsUpdate = true; attrDmAxis.needsUpdate = true; attrDmSt.needsUpdate = true;
    }

    // 6) Anamorphic Cross-Flares, Sakuga Speed-Streaks & Diamond Motes
    let stCount = 0;
    for (let i = streaks.length - 1; i >= 0; i--) {
      const st = streaks[i];
      st.t += dt;
      const age = st.t - st.delay;
      if (age < 0) continue;
      if (age >= st.life) { streaks.splice(i, 1); continue; }
      const u = age / st.life;
      if (st.mode > 0.5) {
        const damp = Math.exp(-st.drag * dt);
        st.vx *= damp; st.vy *= damp; st.vz *= damp;
        st.x += st.vx * dt; st.y += st.vy * dt; st.z += st.vz * dt;
        st.spin += st.spinRate * dt;
      }
      const sz = st.mode < 0.5
        ? mix(st.size0, st.size1, Math.sin(clamp(u * 1.4, 0, 1) * Math.PI * 0.5)) * (1.0 - smooth(0.65, 1.0, u) * 0.55)
        : mix(st.size0, st.size1, u);
      const a = st.alpha * smooth(0.0, 0.08, u) * (1.0 - smooth(st.mode < 0.5 ? 0.52 : 0.45, 1.0, u));

      const j = stCount * 4;
      stPosArr[j] = st.x; stPosArr[j + 1] = st.y; stPosArr[j + 2] = st.z; stPosArr[j + 3] = sz;
      stVelArr[j] = st.vx; stVelArr[j + 1] = st.vy; stVelArr[j + 2] = st.vz; stVelArr[j + 3] = st.stretch;
      stStArr[j] = a; stStArr[j + 1] = st.spin; stStArr[j + 2] = st.mode; stStArr[j + 3] = st.chroma;
      stCount++;
    }
    stGeo.instanceCount = stCount;
    streakMesh.visible = stCount > 0;
    if (stCount > 0) {
      attrStPos.needsUpdate = true; attrStVel.needsUpdate = true; attrStSt.needsUpdate = true;
    }

    lastGroundCount = gwCount;
  }

  let lastGroundCount = 0;

  function warm(renderer) {
    const saved = [
      ringBackMesh.visible, ringGlowMesh.visible, ribbonMesh.visible,
      beamMesh.visible, domeMesh.visible, streakMesh.visible,
      ...groundSlots.map((s) => s.mesh.visible),
    ];
    ringBackMesh.visible = true; ringGlowMesh.visible = true; ribbonMesh.visible = true;
    beamMesh.visible = true; domeMesh.visible = true; streakMesh.visible = true;
    for (const s of groundSlots) s.mesh.visible = true;
    rGeo.instanceCount = 1; rbGeo.instanceCount = 1; bmGeo.instanceCount = 1;
    dmGeo.instanceCount = 1; stGeo.instanceCount = 1;
    rStArr[0] = 0; rbStArr[0] = 0; bmStArr[0] = 0; dmStArr[0] = 0; stStArr[0] = 0;
    const dummyCam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    renderer.compile(object, dummyCam);
    rGeo.instanceCount = 0; rbGeo.instanceCount = 0; bmGeo.instanceCount = 0;
    dmGeo.instanceCount = 0; stGeo.instanceCount = 0;
    [ringBackMesh.visible, ringGlowMesh.visible, ribbonMesh.visible,
      beamMesh.visible, domeMesh.visible, streakMesh.visible] = saved;
    groundSlots.forEach((s, idx) => { s.mesh.visible = saved[6 + idx]; });
  }

  return {
    object,
    // Low-level reusable primitives
    ring,
    groundRing,
    ribbon,
    beam,
    dome,
    flare,
    sparks,
    // 5 curated high-level presets
    muzzleStack,
    machTunnel,
    animeBlast,
    groundPress,
    impactDeflect,
    // Runtime utilities
    setHeightAt,
    setFog,
    setPalette,
    update,
    clear,
    warm,
    get stats() {
      return {
        rings: rGeo.instanceCount,
        groundWaves: lastGroundCount,
        ribbons: rbGeo.instanceCount,
        beams: bmGeo.instanceCount,
        domes: dmGeo.instanceCount,
        streaks: stGeo.instanceCount,
      };
    },
  };
}
