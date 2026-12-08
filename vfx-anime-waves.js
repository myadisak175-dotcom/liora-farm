/* ==========================================================================
   vfx-anime-waves.js — Modular 3D Fluid-Painted Sakuga / Anime Shockwave,
   Charge Gate, Explosive Beam Ignition, Chromatic Mach Cloud-Ring Tunnel,
   Curved Misty Ground Wave & Air-Distortion Wake VFX Kit (?v=3)

   One job: render organic, sculpted 3D curved thick shockwaves with soft
   misty/smoke-like fading edges, Sedov-Taylor momentum deceleration, restrained
   bloom (never swallowing 3D wave shape or washing out the caster), and a
   built-in Half-Float Air-Distortion pass warping the background behind every
   passing wave front (Schlieren leading compression step + turbulent wake).

   Low-level reusable primitives (6 core 3D shapes + Master VFX Shader):
     - ring(pos, dir, opts)         — sculpted 3D curved misty Mach cloud-ring / AA gate disc / burst halo
     - curtain(pos, dir, opts)      — wide silky 3D volumetric plasma-wind flare funnel / sweeping fluid sheet
     - arc(pos, dir, opts)          — smooth organic multi-frequency sinuous electric plasma tendril
     - groundRing(pos, opts)        — sculpted 3D curved terrain-conforming misty ground wave crest + wake
     - beam(origin, dir, opts)      — sleek rounded-head crystalline plasma beam / double-tapered lance
     - dome(pos, dir, opts)         — sheer 3D air-compression dome OR Frieren honeycomb hex deflection shield
                                      OR (mode 2, with a palette) a bursting dome of liquid in hard cel bands
     - crescent(pos, dir, opts)     — sculpted 3D painted slash arc / crescent wave (Master VFX Shader)
     - slashStack(pos, dir, opts)   — multi-layer dark-backed tapering slash stack (Twist VFX style, 1 draw)
     - spiral(pos, dir, opts)       — sculpted 3D painted swirling vortex / helical drill spiral (Master VFX Shader)
     - flare(pos, opts)             — razor horizontal anamorphic lens flare burst
     - sparks(pos, dir, opts)       — drifting stardust glints & speed-streaks

   Air-Distortion Pass API:
     - waves.setDistortionSize(w, h, dpr)
     - waves.setDistortionEnabled(bool)
     - waves.renderDistortion(renderer, camera) -> boolean (0 draws when idle)
     - waves.distortTexture (RG = screen UV deflection, B = dispersion, A = caustic)

   Usage:
     import { createVfxAnimeWaves } from './vfx-anime-waves.js';
     const waves = createVfxAnimeWaves({ heightAt, fog, onTrigger, onImpact });
     scene.add(waves.object);
     waves.setDistortionSize(innerWidth, innerHeight, dpr);
     waves.warm(renderer);
     waves.groundPress(pos);
     waves.update(dt, camera);
     const hasDist = waves.renderDistortion(renderer, camera);
   ========================================================================== */
import * as THREE from 'three';
import {
  VFX_NOISE_GLSL,
  VFX_DISSOLVE_GLSL,
  VFX_EDGE_GLSL,
  VFX_MASTER_SURFACE_GLSL,
  VFX_WATER_SURFACE_GLSL,
  VFX_PREMUL_BLEND,
} from './vfx-shader-chunks.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
const WAVE_PAL_ID = {
  solar: 1,
  frost: 2,
  water: 3,
  arcane: 4,
  wind: 5,
  parry: 6,
};
function packChroma(chroma, palette) {
  const ch = clamp(chroma ?? 0.85, 0, 1);
  if (typeof palette === 'number' && palette >= 1 && palette <= 6) return ch + palette * 2.0;
  const pid = typeof palette === 'string' ? (WAVE_PAL_ID[palette] || 0) : 0;
  return ch + pid * 2.0;
}
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(x, 0, 1)));
const easeOutQuart = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 4);
const easeOutBack = (x) => {
  const t = clamp(x, 0, 1) - 1;
  return 1 + 2.1 * t * t * t + 1.1 * t * t;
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

// Pinterest Reference Sakuga Palette: Electric Cyan + Starlight White + Vibrant Magenta-Pink + Deep Royal Sapphire
// Restrained HDR intensities so selective bloom kisses only razor highlights without blowing out 3D wave curvature!
const DEFAULT_PALETTE = {
  core:    [1.18, 1.32, 1.52], // Crisp starlight white highlight (below heavy bloom blowout)
  cyan:    [0.10, 0.64, 1.32], // Vivid electric anime sky-cyan
  magenta: [0.98, 0.22, 1.24], // Iridescent magenta-pink / violet fluid mist
  deep:    [0.04, 0.14, 0.44], // Deep royal sapphire curved shadow/mist body
};

// ============================================================================
// 1. Procedural Smooth True-3D Geometries
// ============================================================================

/**
 * Sculpted 3D curved wave-crest & misty ring-cloud geometry oriented along +Z.
 * UV.x = angle [0..1], UV.y = profile [0 = curved inner compression nose .. 1 = soft trailing mist skirt].
 * True rounded 3D curled lip cross-section with smooth analytic normals so shaders render real curved thickness!
 */
function buildFluidRingGeo(seg = 72) {
  // [radialMul, zOffset]: curved leading nose (r 0.56->0.96, curling forward z +0.02->+0.32->+0.24)
  // then sweeping back into a thick curved mist tail (r 1.08->1.56, z +0.08->-0.78)
  const profile = [
    [0.54,  0.02],
    [0.64,  0.18],
    [0.76,  0.29],
    [0.88,  0.31],
    [1.00,  0.24],
    [1.12,  0.09],
    [1.24, -0.13],
    [1.36, -0.37],
    [1.46, -0.58],
    [1.56, -0.78],
  ];
  const rows = profile.length;
  const cols = seg + 1;
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];

  // Compute smooth 2D outward curve normals along the cross-section profile
  const profN = [];
  for (let r = 0; r < rows; r++) {
    const pPrev = profile[Math.max(0, r - 1)];
    const pNext = profile[Math.min(rows - 1, r + 1)];
    const dr = pNext[0] - pPrev[0];
    const dz = pNext[1] - pPrev[1];
    // Outward normal in (r, z) plane: (-dz, dr) points forward (+z) and outward (+r) across the curved crest!
    const nr = -dz;
    const nz = dr;
    const nl = Math.hypot(nr, nz) || 1;
    profN.push([nr / nl, nz / nl]);
  }

  for (let r = 0; r < rows; r++) {
    const [rm, zo] = profile[r];
    const [nr, nz] = profN[r];
    const v = r / (rows - 1);
    for (let c = 0; c <= seg; c++) {
      const u = c / seg;
      const a = u * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca * rm, sa * rm, zo);
      nor.push(ca * nr, sa * nr, nz);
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
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * Wide 3D flared plasma-wind funnel / volumetric fluid curtain along +Z (z = 0..1).
 * Replaces stiff spaghetti wires with sweeping, soft-feathered anime energy curtains!
 */
function buildCurtainGeo(segU = 48, segV = 14) {
  const pos = [];
  const uv = [];
  const idx = [];
  const cols = segU + 1;
  for (let r = 0; r <= segV; r++) {
    const v = r / segV; // 0 = muzzle/base, 1 = wide flared fluid tail
    const rad = 0.28 + Math.pow(v, 0.78) * 1.15;
    for (let c = 0; c <= segU; c++) {
      const u = c / segU;
      const a = u * TAU;
      pos.push(Math.cos(a) * rad, Math.sin(a) * rad, v);
      uv.push(u, v);
    }
  }
  for (let r = 0; r < segV; r++) {
    for (let c = 0; c < segU; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * Smooth 40-segment organic sinuous plasma arc strip (for delicate branching cyan lightning in Panel 1 & 2!).
 */
function buildArcGeo(segs = 40) {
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
 * Sleek rounded-capsule 3D plasma beam geometry along +Z (rounded hemispherical nose at z=0, smooth shaft to z=1).
 * Matches Panel 2's blazing rounded plasma head AND Panel 3's sleek liquid-light lance!
 */
function buildBeamGeo(seg = 28, rings = 12) {
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  const cols = seg + 1;
  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    // Smooth rounded hemispherical muzzle bulb over first 14% of length!
    let rad = 1.0;
    let z = v;
    let nz = 0.0;
    if (v < 0.14) {
      const t = v / 0.14; // 0 = pole, 1 = shoulder
      const ang = t * Math.PI * 0.5;
      rad = Math.sin(ang);
      z = (1.0 - Math.cos(ang)) * 0.08;
      nz = -Math.cos(ang);
    } else {
      const t = (v - 0.14) / 0.86;
      z = 0.08 + t * 0.92;
      rad = 1.0 + Math.sin(t * Math.PI) * 0.08;
      nz = 0.0;
    }
    for (let c = 0; c <= seg; c++) {
      const u = c / seg;
      const a = u * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      const nx = ca * (1.0 - Math.abs(nz) * 0.5);
      const ny = sa * (1.0 - Math.abs(nz) * 0.5);
      const nl = Math.hypot(nx, ny, nz) || 1;
      pos.push(ca * rad, sa * rad, z);
      nor.push(nx / nl, ny / nl, nz / nl);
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
 * Curved spherical cap oriented toward +Z for compression shock domes & Frieren honeycomb hex shields.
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

/**
 * Sculpted 3D swept crescent slash-arc mesh (local space: u = 0..1 along arc,
 * v = 0..1 from inner trailing wake to razor outer cutting lip, with subtle
 * 3D camber so slashes read richly from every camera angle!).
 */
function buildCrescentGeo(segArc = 40, segChord = 10) {
  const pos = [];
  const uv = [];
  const idx = [];
  const cols = segArc + 1;
  for (let r = 0; r <= segChord; r++) {
    const v = r / segChord; // 0 = inner trailing edge, 1 = razor leading cutting edge
    for (let c = 0; c <= segArc; c++) {
      const u = c / segArc; // 0..1 swept along slash arc (-0.5..+0.5 in VS)
      const tipTaper = Math.pow(Math.max(0, Math.sin(u * Math.PI)), 0.58);
      // Local x = normalized arc position (-0.5..+0.5), y = chord radial offset (0..1), z = 3D blade camber
      const camber = Math.sin(v * Math.PI) * tipTaper * 0.16;
      pos.push(u - 0.5, (v - 1.0) * tipTaper, camber);
      uv.push(u, v);
    }
  }
  for (let r = 0; r < segChord; r++) {
    for (let c = 0; c < segArc; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * Sculpted 3D multi-ribbon helical vortex / spiral mesh along +Z (z = 0..1).
 * 3 staggered curved bands taper smoothly to 0 at both root and crown so nothing
 * ever looks cut off flat! Encodes ribbon phase in position.x and width offset in position.y.
 */
function buildSpiralGeo(ribbons = 3, segV = 44, segU = 6) {
  const pos = [];
  const uv = [];
  const idx = [];
  const cols = segU + 1;
  for (let b = 0; b < ribbons; b++) {
    const base = pos.length / 3;
    const phase = (b / ribbons) * TAU;
    for (let r = 0; r <= segV; r++) {
      const v = r / segV; // 0 = root, 1 = crown
      const endTaper = Math.pow(Math.max(0, Math.sin(v * Math.PI)), 0.62);
      for (let c = 0; c <= segU; c++) {
        const u = c / segU; // 0..1 across ribbon width
        const across = (u - 0.5) * 2.0; // -1..+1
        // Store (phase, across * endTaper, v) — vertex shader computes true 3D helical coordinates & normals!
        pos.push(phase, across * endTaper, v);
        uv.push(u, v);
      }
    }
    for (let r = 0; r < segV; r++) {
      for (let c = 0; c < segU; c++) {
        const a = base + r * cols + c;
        const b1 = a + 1;
        const d = base + (r + 1) * cols + c;
        const e = d + 1;
        idx.push(a, b1, d, b1, e, d);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// ============================================================================
// 2. GLSL Shaders — Organic Fluid-Painted Sakuga Anime Waves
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
float fbm4(vec2 p) {
  return n2(p) * 0.50 + n2(p * 2.07 + vec2(3.7, -2.1)) * 0.26 + n2(p * 4.21 - vec2(1.5, 4.2)) * 0.15 + n2(p * 8.43 + vec2(6.1, 1.3)) * 0.09;
}
`;

// Per-instance palette unpacker: 0=default, 1='solar', 2='frost', 3='water', 4='arcane', 5='wind', 6='parry'
const WAVES_PAL_GLSL = /* glsl */`
float unpackWavePal(float rawCh, vec3 defCore, vec3 defPri, vec3 defSec, vec3 defDeep,
                    out vec3 pCore, out vec3 pPri, out vec3 pSec, out vec3 pDeep, out float ch) {
  float pid = floor((rawCh + 0.001) * 0.5);
  ch = clamp(rawCh - pid * 2.0, 0.0, 1.0);
  if (pid > 5.5) {
    pCore = vec3(1.30, 1.38, 1.46); pPri = vec3(0.34, 0.86, 1.18); pSec = vec3(0.68, 0.48, 1.22); pDeep = vec3(0.06, 0.16, 0.34);
  } else if (pid > 4.5) {
    pCore = vec3(1.24, 1.42, 1.30); pPri = vec3(0.22, 0.92, 0.66); pSec = vec3(0.10, 0.60, 0.52); pDeep = vec3(0.03, 0.20, 0.18);
  } else if (pid > 3.5) {
    pCore = vec3(1.32, 1.22, 1.44); pPri = vec3(0.76, 0.34, 1.30); pSec = vec3(0.98, 0.24, 0.78); pDeep = vec3(0.16, 0.04, 0.28);
  } else if (pid > 2.5) {
    pCore = vec3(1.22, 1.30, 1.50); pPri = vec3(0.24, 0.58, 1.06); pSec = vec3(0.068, 0.34, 0.64); pDeep = vec3(0.024, 0.115, 0.30);
  } else if (pid > 1.5) {
    pCore = vec3(1.26, 1.38, 1.48); pPri = vec3(0.26, 0.80, 1.30); pSec = vec3(0.38, 0.48, 1.22); pDeep = vec3(0.05, 0.12, 0.34);
  } else if (pid > 0.5) {
    pCore = vec3(1.24, 1.16, 0.94); pPri = vec3(1.16, 0.58, 0.14); pSec = vec3(1.04, 0.22, 0.11); pDeep = vec3(0.26, 0.045, 0.035);
  } else {
    pCore = defCore; pPri = defPri; pSec = defSec; pDeep = defDeep;
  }
  return pid;
}
`;

// ---- 2A. Sculpted 3D Curved Misty Mach Cloud-Rings & Anti-Aliased Holographic Gate Discs
const RING_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: radius (m)
attribute vec4 iAxis;  // xyz: unit forward axis, w: depthScale (m)
attribute vec4 iState; // x: alpha (0..1), y: ageU (0..1), z: spin (rad), w: mode (0 Fluid Mach Cloud-Ring, 1 Razor Gate Disc, 2 Feathered Plasma Burst)
attribute vec4 iStyle; // x: chromaMix (0..1), y: swirlSpeed, z: seed, w: intensity

uniform float uT;
varying vec2 vUv;
varying float vAlpha, vAge, vMode, vChroma, vSeed, vInt, vDist, vNdotV, vTopLight, vSwirl;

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
  vec2 rn = vec2(normal.x * cs - normal.y * sn, normal.x * sn + normal.y * cs);
  float ang = uv.x * 6.2831853;

  // Mode 0 (Fluid Mach Cloud-Ring): organic curved billowing sway + thick rounded wave lip
  float wobble = 1.0;
  float zOff = position.z * iAxis.w;
  if (iState.w < 0.5) {
    wobble = 1.0 + 0.065 * sin(ang * 3.0 + iStyle.z * 19.0 + uT * 2.4) * uv.y
                 + 0.040 * cos(ang * 5.0 - iStyle.z * 11.0 - uT * 3.1) * uv.y;
    zOff += sin(ang * 2.0 + iStyle.z * 13.0 + uT * 1.8) * 0.14 * iAxis.w * uv.y;
  } else if (iState.w > 0.5 && iState.w < 1.5) {
    // Mode 1 (Panel 1 Holographic Gate Disc): crisp flat concentric disc plane
    zOff *= 0.06;
  } else {
    // Mode 2 (Panel 2 Feathered Plasma Burst Halo): gentle billowing organic curved wave
    wobble = 1.0 + 0.12 * sin(ang * 5.0 + iStyle.z * 17.0) * smoothstep(0.2, 1.0, uv.y);
  }

  vec3 wp = iPos.xyz + (right * rp.x + up * rp.y) * (iPos.w * wobble) + fwd * zOff;
  // True 3D curved wave normal rotated into world space!
  vec3 wn = normalize(right * rn.x + up * rn.y + fwd * (normal.z * max(0.35, iPos.w / max(0.25, iAxis.w))));
  vec3 V = normalize(cameraPosition - wp);
  vNdotV = abs(dot(wn, V));
  // Soft top-front key light across the curved wave lip so volume & thickness read clearly!
  vec3 keyDir = normalize(vec3(0.28, 0.82, 0.48));
  vTopLight = dot(wn, keyDir) * 0.5 + 0.5;

  vUv = uv;
  vAlpha = iState.x;
  vAge = iState.y;
  vMode = iState.w;
  vChroma = iStyle.x;
  vSwirl = iStyle.y;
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
varying float vAlpha, vAge, vMode, vChroma, vSeed, vInt, vDist, vNdotV, vTopLight, vSwirl;
${NOISE_GLSL}
${WAVES_PAL_GLSL}
${VFX_NOISE_GLSL}
${VFX_DISSOLVE_GLSL}

void main() {
  float ang = vUv.x * 6.2831853;
  float v = vUv.y; // 0 = curved inner compression lip, 1 = soft misty trailing edge

  vec3 pCore, pPri, pSec, pDeep;
  float ch;
  float pid = unpackWavePal(vChroma, uCore, uCyan, uMagenta, uDeep, pCore, pPri, pSec, pDeep, ch);
  vec3 litBase = pid > 1.5 ? vec3(0.55, 0.82, 0.98) : (pid > 0.5 ? vec3(0.96, 0.68, 0.36) : vec3(0.45, 0.74, 0.96));
  vec3 crestBase = pid > 0.5 && pid < 1.5 ? vec3(1.0, 0.88, 0.66) : vec3(0.72, 0.86, 0.98);

  // Seamless periodic circular coordinates + smooth swirling fluid rotation!
  float rotA = ang + uT * vSwirl;
  vec2 circ = vec2(cos(rotA), sin(rotA));
  vec2 circSlow = vec2(cos(ang + uT * vSwirl * 0.45), sin(ang + uT * vSwirl * 0.45));

  // 2-Stage Domain-Warped Curl-Fluid Swirl (wispy condensation smoke & watercolor mist!)
  vec2 fCoord = circ * 2.2 + vec2(v * 2.1 - vAge * 0.9, vSeed * 13.7);
  vec2 warp = vec2(fbm3(fCoord) - 0.5, fbm3(fCoord + vec2(4.3, -2.7)) - 0.5);
  float fluidA = fbm4(fCoord * 1.35 + warp * 1.85);
  float fluidB = fbm3(circSlow * 4.4 + warp * 1.4 + vec2(v * 3.2 - uT * 0.6, vSeed * 7.1));

  // ---- MODE 1: Panel 1 Crisp Anti-Aliased Concentric Holographic Gate / Charge Disc!
  if (vMode > 0.5 && vMode < 1.5) {
    if (uPass < 0.5) {
      float r1 = exp(-pow((v - 0.44) * 14.0, 2.0));
      float r2 = exp(-pow((v - 0.58) * 16.0, 2.0)) * 0.65;
      float a = clamp((r1 + r2) * vAlpha * 0.30, 0.0, 0.40);
      if (a <= 0.008) discard;
      gl_FragColor = vec4(pDeep, a);
      return;
    }
    float atten = exp(-vDist * uFogD * 0.30);
    float fw = max(0.024, fwidth(v) * 1.45);
    float lineMain  = exp(-pow((v - 0.44) / max(0.048, fw * 1.15), 2.0));
    float lineOuter = exp(-pow((v - 0.58) / max(0.042, fw * 1.05), 2.0)) * 0.80;
    float lineInner = exp(-pow((v - 0.28) / max(0.052, fw * 1.20), 2.0)) * 0.52;
    float haloSoft  = exp(-pow((v - 0.46) * 5.8, 2.0)) * (0.28 + 0.26 * fluidA);
    float arcVar = 0.80 + 0.20 * sin(ang * 2.0 + vSeed * 21.0 + uT * 4.0) + 0.14 * (fluidB - 0.5);
    float fadeBreak = smoothstep(vAge * 0.72, vAge * 0.72 + 0.24, fluidA + 0.42);

    float core = (lineMain * 1.05 + lineOuter * 0.72 + lineInner * 0.45) * arcVar * fadeBreak;
    float body = (haloSoft + lineMain * 0.58 + lineOuter * 0.46) * arcVar * fadeBreak;
    float val = (body * 0.62 + core * 0.74) * vAlpha * vInt * atten;
    if (val <= 0.005) discard;
    vec3 col = mix(pPri, pSec, clamp((v - 0.40) * 2.1 * ch, 0.0, 1.0));
    col = mix(col, pCore, clamp(core * 0.88, 0.0, 1.0));
    gl_FragColor = vec4(min(col * val, vec3(1.26)), clamp(val, 0.0, 1.0));
    return;
  }

  // Dual-Layer UV Scrolling + Directional Anime Erosion:
  // Layer 1 (fluidA/B) swirls rapidly with vSwirl; Layer 2 (cellular pockets) counter-rotates slowly & drifts outward!
  float dirErode = 1.0;
  float dirSeam = 0.0;
  if (pid > 0.5) {
    float rotCounter = ang - uT * (abs(vSwirl) * 0.55 + 0.45);
    vec2 circ2 = vec2(cos(rotCounter), sin(rotCounter));
    vec2 l2Uv = circ2 * 2.9 + vec2(v * 3.8 + uT * 0.72, vSeed * 11.3);
    float layer2Fbm = vfxFbm3(l2Uv * 1.15 - warp * 0.85);
    float cellHole = 1.0 - smoothstep(0.16, 0.72, vfxVoronoi(l2Uv + warp * 1.10));
    float eNoise = clamp(fluidA * 0.34 + layer2Fbm * 0.30 + (1.0 - cellHole) * 0.40, 0.0, 1.0);
    float dProg = smoothstep(0.12, 0.96, vAge);
    float rMask = clamp(smoothstep(0.0, 0.22, v) * (1.0 - smoothstep(0.55, 1.0, v)) * 0.82 + 0.18, 0.0, 1.0);
    dirErode = vfxDirErode(rMask, 1.0 - v, eNoise, dProg, 0.52, 0.78);
    if (dirErode <= 0.008) discard;
    dirSeam = vfxDirErodeSeam(rMask, 1.0 - v, eNoise, dProg, 0.52, 0.78);
  }

  // ---- MODE 2: Panel 2 Sculpted Curved Misty Recoil Burst Halo!
  if (vMode > 1.5) {
    float env = smoothstep(0.0, 0.26, v) * (1.0 - smoothstep(0.38, 1.0, v));
    float tendrils = pid > 0.5
      ? smoothstep(0.14, 0.74, fluidA * 0.72 + fluidB * 0.34 + (1.0 - v) * 0.22) * dirErode
      : smoothstep(0.18 + vAge * 0.38, 0.78 + vAge * 0.16, fluidA * 0.72 + fluidB * 0.34 + (1.0 - v) * 0.22);
    float crestCurve = exp(-pow((v - 0.24) * 5.5, 2.0)) * (0.55 + 0.45 * vTopLight) * dirErode;
    if (uPass < 0.5) {
      float a = clamp((env * tendrils * 0.56 + dirSeam * env * 0.52) * vAlpha, 0.0, 0.78);
      if (a <= 0.008) discard;
      vec3 shadowC = mix(pDeep * 0.85, pPri * 0.58, vTopLight * 0.65);
      vec3 mistC = mix(shadowC, pSec * 0.65, smoothstep(0.32, 0.82, v) * ch * 0.75);
      mistC = mix(mistC, crestBase, crestCurve * 0.45);
      mistC = mix(mistC, pCore * 1.05, clamp(dirSeam * 0.92, 0.0, 1.0));
      float fg = clamp(1.0 - exp(-vDist * uFogD * 0.70), 0.0, 0.85);
      gl_FragColor = vec4(mix(mistC, uFog, fg), a);
      return;
    }
    float atten = exp(-vDist * uFogD * 0.32);
    float fres = pow(max(1e-4, 1.0 - vNdotV), 1.6);
    float val = (env * tendrils * (0.42 + 0.36 * fres) + crestCurve * 0.58 + dirSeam * env * 0.78) * vAlpha * vInt * atten;
    if (val <= 0.005) discard;
    vec3 col = mix(pPri, pSec, clamp(smoothstep(0.25, 0.82, v) * ch + (fluidB - 0.4) * 0.45, 0.0, 1.0));
    col = mix(col, pCore, clamp(crestCurve * 0.75 + dirSeam * 1.05, 0.0, 1.0));
    gl_FragColor = vec4(min(col * val, vec3(1.28)), clamp(val, 0.0, 1.0));
    return;
  }

  // ---- MODE 0: Curved 3D Thick Misty Chromatic Mach Cloud-Ring (soft smoke fade, zero bloom blowout!)
  float bandEnv = smoothstep(0.0, 0.26, v) * (1.0 - smoothstep(0.42, 1.0, v));
  float mistMass = pid > 0.5
    ? smoothstep(0.10, 0.72, fluidA * 0.74 + fluidB * 0.26 + bandEnv * 0.34) * dirErode
    : smoothstep(0.10 + vAge * 0.36, 0.74 + vAge * 0.16, fluidA * 0.74 + fluidB * 0.26 + bandEnv * 0.34);

  // Curved 3D lip normal lighting + grazing rim thickness so curvature reads like soft volumetric smoke!
  float crestShade = 0.35 + 0.65 * vTopLight;
  float fres = pow(max(1e-4, 1.0 - vNdotV), 1.7);

  // Silky curved brush-stroke vapor filaments swirling around the 3D lip
  float vWarped1 = v + (fluidA - 0.5) * 0.18;
  float vWarped2 = v + (fluidB - 0.5) * 0.22;
  float continuousRim = exp(-pow((vWarped1 - 0.24) * 11.5, 2.0)) * (0.48 + 0.52 * smoothstep(0.18, 0.74, fluidA)) * dirErode;
  float fil2 = exp(-pow((vWarped2 - 0.46) * 9.5, 2.0)) * smoothstep(0.24, 0.76, fluidB) * 0.72 * dirErode;
  float fil3 = exp(-pow((vWarped1 - 0.68) * 8.0, 2.0)) * smoothstep(0.32, 0.80, fluidA) * 0.48 * dirErode;

  // Secondary watercolor mist patches
  float magPatch = smoothstep(0.34, 0.74, fbm3(circSlow * 2.4 + vec2(v * 1.8, vSeed * 19.3) + warp * 1.2));
  float magRibbon = (fil2 * 0.85 + fil3 * 0.75 + mistMass * smoothstep(0.28, 0.82, v) * 0.52) * magPatch * ch;

  // Smooth circular pinpoint stardust sparkles woven inside the swirling mist
  vec2 spGrid = vec2(vUv.x * 78.0, v * 20.0);
  vec2 spCell = floor(spGrid);
  vec2 spLocal = fract(spGrid) - 0.5;
  float spRnd = h21(spCell + floor(vSeed * 100.0));
  vec2 spOff = vec2(h21(spCell + 13.1) - 0.5, h21(spCell + 29.7) - 0.5) * 0.42;
  float spDot = smoothstep(0.18, 0.0, length(spLocal - spOff)) * step(0.94, spRnd);
  float sparkles = spDot * bandEnv * mistMass * (0.65 + 0.35 * sin(uT * 9.0 + spRnd * 90.0));

  if (uPass < 0.5) {
    // Translucent curved volumetric smoke-mist body (carries 3D curvature & soft fading edges!)
    float a = clamp((bandEnv * mistMass * (0.56 + 0.24 * fres) + dirSeam * bandEnv * 0.58) * vAlpha, 0.0, 0.82);
    if (a <= 0.008) discard;
    vec3 mistDark = mix(pDeep * 0.78, pSec * 0.48, magPatch * ch * 0.75);
    vec3 mistLit  = mix(litBase, mix(pPri * 0.84, pSec * 0.74, magPatch * ch), 0.58);
    vec3 mistCol  = mix(mistDark, mistLit, clamp(crestShade * (0.45 + 0.55 * fluidA) + continuousRim * 0.35, 0.0, 1.0));
    mistCol = mix(mistCol, pCore * 1.08, clamp(dirSeam * 0.92, 0.0, 1.0));
    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.72), 0.0, 0.85);
    gl_FragColor = vec4(mix(mistCol, uFog, fg), a);
    return;
  }

  // Restrained luminous mist-filament glaze (NEVER blows out into blinding white bloom!)
  float atten = exp(-vDist * uFogD * 0.32);
  float bodyGlow = bandEnv * mistMass * (0.24 + 0.18 * fres) * crestShade;
  float hotFil = (continuousRim * 0.68 + fil2 * 0.46 + sparkles * 0.95) * (1.0 - smoothstep(0.66, 1.0, vAge) * 0.5);
  float val = (bodyGlow + hotFil + magRibbon * 0.42 + dirSeam * bandEnv * 0.82) * vAlpha * vInt * atten;
  if (val <= 0.005) discard;

  vec3 col = mix(pPri, pSec, clamp(magRibbon * 1.15 + magPatch * smoothstep(0.28, 0.76, v) * ch * 0.72, 0.0, 1.0));
  col = mix(col, pCore, clamp(continuousRim * 0.78 + sparkles * 1.15 + fil2 * 0.32 * (1.0 - magPatch * 0.5) + dirSeam * 1.05, 0.0, 1.0));
  gl_FragColor = vec4(min(col * val, vec3(1.30)), clamp(val, 0.0, 1.0));
}`;

// ---- 2B. Wide Silky 3D Volumetric Fluid Plasma-Wind Curtains (Panel 2 Ignition & Swirling Energy Sheets!)
const CURTAIN_VS = /* glsl */`
attribute vec4 iPos;   // xyz: origin world pos, w: length (m)
attribute vec4 iAxis;  // xyz: unit axis, w: radius (m)
attribute vec4 iState; // x: alpha (0..1), y: ageU (0..1), z: spin (rad), w: mode (0 Ignition Flare Funnel, 1 Rising Fluid Wind Skirt)
attribute vec4 iStyle; // x: chromaMix, y: twist, z: seed, w: flowSpeed

uniform float uT;
varying vec2 vUv;
varying vec3 vWorldN, vViewDir;
varying float vAlpha, vAge, vMode, vChroma, vSeed, vFlow, vDist, vNdotV;

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.05 || iAxis.w <= 0.02) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iAxis.xyz);
  vec3 upRef = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upRef, fwd));
  vec3 up = cross(fwd, right);

  float v = uv.y; // 0 = origin, 1 = wide flared fluid tip
  float ang = uv.x * 6.2831853 + iState.z + v * iStyle.y;
  float rBase = length(position.xy);
  float rNow, zNow;
  if (iState.w > 1.5) {
    // Mode 2: Explosive 360° glossy liquid splash-fin burst (snaps outward & curves under momentum)
    float arch = pow(clamp(v, 0.0, 1.0), 0.70);
    float finLobe = 1.0
      + 0.34 * sin(ang * 5.0 + iStyle.z * 19.3) * v
      + 0.24 * cos(ang * 9.0 - iStyle.z * 13.7 + v * 1.6) * v;
    float burstFlare = mix(0.42, 1.65, arch) * finLobe;
    rNow = max(0.08, rBase) * iAxis.w * burstFlare;
    zNow = position.z * iPos.w * (1.0 - 0.16 * v * v + 0.12 * sin(ang * 7.0 + iStyle.z * 11.1) * v);
  } else {
    // Smooth organic undulating plasma curtain radius!
    float wave = 1.0 + 0.14 * sin(ang * 3.0 - uT * 4.5 + iStyle.z * 17.0) * v
                     + 0.08 * cos(ang * 5.0 + v * 6.0 - uT * 6.0) * v;
    rNow = rBase * iAxis.w * wave;
    zNow = position.z * iPos.w;
  }

  vec3 radial = right * cos(ang) + up * sin(ang);
  vec3 wp = iPos.xyz + radial * rNow + fwd * zNow;
  vec3 V = normalize(cameraPosition - wp);
  // Tilted 3D splash sheet normal (faces outward and slightly skyward so sunlight catches wet liquid sheen!)
  vec3 wn = normalize(radial + fwd * (iState.w > 1.5 ? mix(0.28, 0.62, v) : 0.18));
  vWorldN = wn;
  vViewDir = V;
  vNdotV = abs(dot(wn, V));

  vUv = uv;
  vAlpha = iState.x;
  vAge = iState.y;
  vMode = iState.w;
  vChroma = iStyle.x;
  vSeed = iStyle.z;
  vFlow = iStyle.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const CURTAIN_FS = /* glsl */`
uniform vec3 uCore, uCyan, uMagenta, uDeep;
uniform float uT, uFogD;
varying vec2 vUv;
varying vec3 vWorldN, vViewDir;
varying float vAlpha, vAge, vMode, vChroma, vSeed, vFlow, vDist, vNdotV;
${NOISE_GLSL}
${WAVES_PAL_GLSL}
${VFX_NOISE_GLSL}
${VFX_DISSOLVE_GLSL}

void main() {
  float ang = vUv.x * 6.2831853;
  float v = vUv.y;
  float atten = exp(-vDist * uFogD * 0.34);

  vec3 pCore, pPri, pSec, pDeep;
  float ch;
  float pid = unpackWavePal(vChroma, uCore, uCyan, uMagenta, uDeep, pCore, pPri, pSec, pDeep, ch);

  if (pid > 0.5 && vMode > 1.5) {
    // Mode 2: Unreal Translucent Liquid Splash Fins + Organic Anime Foam Lace (matches Fire & Ice UE5 volume + anime texture!)
    vec2 circ = vec2(cos(ang), sin(ang));
    vec2 fUv = circ * 2.6 + vec2(v * 3.8 - vAge * 4.8, vSeed * 13.7);
    vec2 q1 = vec2(vfxFbm3(fUv) - 0.5, vfxFbm3(fUv + vec2(3.7, -2.3)) - 0.5);
    vec2 q2 = vec2(vfxFbm3(fUv * 1.65 + q1 * 1.45) - 0.5, vfxFbm3(fUv * 1.65 + q1 * 1.45 + vec2(-2.9, 4.1)) - 0.5);
    float fluid = vfxFbm3(fUv * 1.35 + q2 * 1.55);
    float vor = vfxVoronoi(fUv * 1.55 + q1 * 1.25);

    // Organic jagged liquid splash tongues tearing cleanly outward into pointed flying droplets (never clipped at v=1!)
    float finA = pow(0.5 + 0.5 * sin(ang * 7.0 + vSeed * 23.1 + q1.x * 1.85), 1.95);
    float finB = pow(0.5 + 0.5 * cos(ang * 13.0 - vSeed * 17.3 + q1.y * 1.55), 2.35);
    float finPeak = clamp(0.28 + 0.38 * finA + 0.24 * finB + (fluid - 0.48) * 0.22, 0.16, 0.94);

    float tipDist = finPeak - v;
    if (tipDist < 0.0) discard;

    // Violent base-to-tip liquid breakup via Voronoi droplets & curled liquid tears
    float baseProg = smoothstep(0.18, 0.94, vAge);
    float baseCut = v - baseProg * 1.06 + (fluid - 0.44) * 0.36 + (vor - 0.42) * 0.16;
    if (baseCut < 0.0) discard;

    // Natural liquid-sheet perforations (Voronoi air holes tearing through stretched water film as it flies out)
    float filmHole = (1.0 - vor) * 0.58 + fluid * 0.42 + (1.0 - v) * 0.24 - smoothstep(0.26, 0.95, vAge) * 0.84;
    if (filmHole < 0.10 && tipDist > 0.06) discard;

    // 3D Perturbed Wet Liquid Normal + Sunlight Specular + Translucent Subsurface Aqua Scattering!
    vec3 N = normalize(vWorldN);
    vec3 V = normalize(vViewDir);
    if (dot(N, V) < 0.0) N = -N;
    vec3 upRef = abs(N.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 T = normalize(cross(upRef, N));
    vec3 B = cross(N, T);
    vec3 Nf = normalize(N + (T * q2.x + B * q2.y) * 0.58);

    vec3 L = normalize(vec3(0.42, 0.84, 0.36));
    vec3 H = normalize(L + V);
    float ndv = clamp(dot(Nf, V), 0.0, 1.0);
    float ndl = dot(Nf, L) * 0.5 + 0.5;
    float fres = pow(1.0 - ndv, 2.25);
    float specBroad = pow(max(0.0, dot(Nf, H)), 14.0);
    float specSharp = pow(max(0.0, dot(Nf, H)), 58.0);
    float sss = pow(clamp(dot(V, -L) * 0.5 + 0.5, 0.0, 1.0), 2.0) * (0.35 + 0.65 * v);

    // Translucent marine-ocean to luminous azure + iridescent periwinkle liquid curtain
    float isWater = (pid > 2.5 && pid < 3.5) ? 1.0 : 0.0;
    vec3 periwinkle = vec3(0.58, 0.54, 1.24);
    vec3 deepWater = pDeep * 1.15;
    vec3 midWater  = mix(pSec, pPri, 0.48);
    vec3 sssAqua   = mix(mix(pPri, pCore, 0.34) * 1.12, periwinkle, 0.40 * isWater);
    vec3 col = mix(deepWater, midWater, clamp(0.28 + ndl * 0.58 + fluid * 0.28, 0.0, 1.0));
    col = mix(col, sssAqua, clamp(sss * 0.62 + fres * 0.58, 0.0, 1.0));

    // Shimmering Voronoi liquid caustic filaments dancing inside the flying water sheet
    float caustic = pow(clamp(vor, 0.0, 1.0), 2.6) * smoothstep(0.22, 0.72, fluid);
    col += mix(pPri, mix(pCore, periwinkle, 0.44 * isWater), 0.65) * caustic * 0.64;

    // Crisp organic anime foam-lace along breaking fin tips, perforated tear rims & turbulent crests
    float tipFoam = (1.0 - smoothstep(0.010, 0.090, tipDist)) * smoothstep(0.24, 0.62, fluid + (1.0 - vor) * 0.38);
    float tearFoam = (1.0 - smoothstep(0.008, 0.055, baseCut)) * smoothstep(0.32, 0.68, fluid + 0.22);
    float holeFoam = (1.0 - smoothstep(0.10, 0.18, filmHole)) * smoothstep(0.24, 0.45, vAge) * 0.85;
    float laceWeb = smoothstep(0.56, 0.78, vor * 0.58 + fluid * 0.56) * smoothstep(0.18, 0.65, v) * 0.62;
    float foamMask = clamp(max(max(tipFoam, tearFoam * 0.82), max(holeFoam, laceWeb)), 0.0, 1.0);
    float foamCel = smoothstep(0.32, mix(0.54, 0.48, isWater), foamMask);
    vec3 foamCol = mix(mix(pCore * 0.94, periwinkle * 0.94, 0.25 * isWater), vec3(1.12, 1.18, 1.30), 0.65);
    col = mix(col, foamCol, foamCel * mix(0.92, 0.94, isWater));

    // Glossy wet sunlight specular glints + cool lavender-white reflection on curved liquid ridges
    col += mix(pCore, vec3(1.24, 1.34, 1.52), 0.65) * (specBroad * 0.32 + specSharp * 1.25 + fres * 0.30);

    // True translucent liquid alpha: clear middle, luminous Fresnel rim & pearlescent foam
    float bodyAl = mix(mix(0.34, 0.44, isWater), mix(0.74, 0.86, isWater), clamp(fres * 0.72 + (1.0 - v) * 0.28 + fluid * 0.22, 0.0, 1.0));
    float al = clamp(max(bodyAl, foamCel * 0.94 + specSharp * 0.55) * vAlpha * atten, 0.0, 0.96);
    if (al <= 0.008) discard;
    gl_FragColor = vec4(min(col * al, vec3(1.42)), al);
    return;
  }

  // Seamless 2-stage domain-warped flowing plasma silk!
  vec2 circ = vec2(cos(ang), sin(ang));
  vec2 uv1 = circ * 2.4 + vec2(v * 3.2 - uT * vFlow, vSeed * 15.3);
  vec2 warp = vec2(fbm3(uv1) - 0.5, fbm3(uv1 + vec2(3.8, -2.4)) - 0.5);
  float silk = fbm4(uv1 * 1.45 + warp * 1.75);
  float fine = fbm3(circ * 5.5 + vec2(v * 5.2 - uT * vFlow * 1.35, vSeed * 9.1) + warp * 1.1);

  float lenEnv = smoothstep(0.0, 0.14, v) * (1.0 - smoothstep(0.46, 1.0, v));
  float foldBoost = mix(1.38, 0.65, pow(max(vNdotV, 1e-4), 0.8));

  if (pid > 0.5) {
    // Dual-Layer UV Scrolling + Directional Anime Erosion:
    // Layer 1 (silk/fine) surges fast along the cone; Layer 2 counter-twists slowly for cellular tears!
    float ang2 = ang - uT * 1.35;
    vec2 circ2 = vec2(cos(ang2), sin(ang2));
    vec2 l2Uv = circ2 * 2.7 + vec2(v * 4.1 - uT * vFlow * 0.28, vSeed * 11.7);
    float layer2Fbm = vfxFbm3(l2Uv * 1.2 - warp * 0.85);
    float cellHole = 1.0 - smoothstep(0.16, 0.72, vfxVoronoi(l2Uv + warp * 1.05));
    float eNoise = clamp(silk * 0.34 + layer2Fbm * 0.30 + (1.0 - cellHole) * 0.40, 0.0, 1.0);
    float dProg = smoothstep(0.12, 0.96, vAge);
    float cMask = clamp(lenEnv * 0.84 + 0.16, 0.0, 1.0);
    float dirErode = vfxDirErode(cMask, 1.0 - v, eNoise, dProg, 0.52, 0.80);
    if (dirErode <= 0.008) discard;
    float dirSeam = vfxDirErodeSeam(cMask, 1.0 - v, eNoise, dProg, 0.52, 0.80);

    float freshBody = smoothstep(0.14 + v * 0.10, 0.74, silk * 0.68 + fine * 0.38) * dirErode;
    float coreStreaks = smoothstep(0.50, 0.84, fine) * smoothstep(0.04, 0.48, 1.0 - v) * freshBody;
    float val = (freshBody * 0.62 + coreStreaks * 0.72 + dirSeam * 0.86) * lenEnv * foldBoost * vAlpha * atten;
    if (val <= 0.005) discard;

    float magT = clamp(smoothstep(0.18, 0.82, v) * 0.88 + (silk - 0.42) * 0.75, 0.0, 1.0) * ch;
    vec3 col = mix(pPri, pSec, magT);
    // Painted SDR rim ink contrast behind the outer edge (reads clearly with Bloom OFF!)
    col = mix(pDeep * 0.88, col, smoothstep(0.06, 0.46, val));
    col = mix(col, pCore * 1.12, clamp(coreStreaks * 0.90 + (1.0 - v) * 0.32 * freshBody + dirSeam * 1.12, 0.0, 1.0));
    float a = clamp(mix(val * 0.80, max(val * 0.80, 0.88), dirSeam * 0.75) * dirErode, 0.0, 0.92);
    gl_FragColor = vec4(min(col * a + pCore * (coreStreaks * 0.32 + dirSeam * 0.44) * lenEnv * vAlpha, vec3(1.42)), a);
    return;
  }

  float dissolve = smoothstep(0.20 + vAge * 0.42 + v * 0.16, 0.76 + vAge * 0.14, silk * 0.68 + fine * 0.38);
  float coreStreaks = smoothstep(0.52, 0.86, fine) * smoothstep(0.04, 0.42, 1.0 - v) * dissolve;
  float val = (dissolve * 0.56 + coreStreaks * 0.72) * lenEnv * foldBoost * vAlpha * atten;
  if (val <= 0.005) discard;

  float magT = clamp(smoothstep(0.20, 0.82, v) * 0.88 + (silk - 0.42) * 0.75, 0.0, 1.0) * ch;
  vec3 col = mix(pPri, pSec, magT);
  col = mix(col, pCore, clamp(coreStreaks * 0.92 + (1.0 - v) * 0.36 * dissolve, 0.0, 1.0));
  gl_FragColor = vec4(min(col * val, vec3(1.16)), 0.0);
}`;

// ---- 2C. Organic Multi-Frequency Sinuous Electric Plasma Tendrils (Panel 1 & 2!)
const ARC_VS = /* glsl */`
attribute vec4 iPos;   // xyz: origin, w: length (m)
attribute vec4 iAxis;  // xyz: unit main dir, w: spread radius (m)
attribute vec4 iState; // x: alpha (0..1), y: ageU (0..1), z: phase (rad), w: arcType
attribute vec4 iStyle; // x: width (m), y: curlAmt, z: seed, w: chromaMix

uniform float uT;
varying vec2 vUv;
varying float vAlpha, vAge, vChroma, vSeed, vDist;

vec2 smoothNoise2(float s, float seed, float t) {
  float a1 = s * 7.5 + seed * 31.0 - t * 3.8;
  float a2 = s * 17.0 - seed * 19.0 + t * 6.2;
  float a3 = s * 33.0 + seed * 47.0 - t * 9.5;
  float x = sin(a1) * 0.56 + sin(a2) * 0.28 + sin(a3) * 0.16;
  float y = cos(a1 * 1.13 + 1.4) * 0.56 + cos(a2 * 0.92 - 0.8) * 0.28 + cos(a3 * 1.07) * 0.16;
  return vec2(x, y);
}

vec3 evalArc(float s, vec3 org, vec3 fwd, vec3 right, vec3 up, float len, float rad, float phase, float curl, float seed, float t) {
  float env = sin(clamp(s, 0.0, 1.0) * 3.14159265);
  float ang = phase + s * curl;
  vec3 dirR = right * cos(ang) + up * sin(ang);
  vec2 n = smoothNoise2(s, seed, t);
  return org + fwd * (s * len) + dirR * (rad * pow(s, 0.78)) + (right * n.x + up * n.y) * (rad * 0.42 * env);
}

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.02) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iAxis.xyz);
  vec3 upRef = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upRef, fwd));
  vec3 up = cross(fwd, right);

  float s = position.x;
  float side = position.y;
  vec3 p0 = evalArc(s, iPos.xyz, fwd, right, up, iPos.w, iAxis.w, iState.z, iStyle.y, iStyle.z, uT);
  vec3 p1 = evalArc(min(1.0, s + 0.025), iPos.xyz, fwd, right, up, iPos.w, iAxis.w, iState.z, iStyle.y, iStyle.z, uT);
  vec3 tangent = normalize(p1 - p0 + vec3(1e-4));

  vec3 toCam = normalize(cameraPosition - p0);
  vec3 binorm = cross(toCam, tangent);
  float bl = length(binorm);
  binorm = bl > 1e-4 ? binorm / bl : right;

  float taper = smoothstep(0.0, 0.14, s) * pow(max(0.0, 1.0 - s), 0.65);
  vec3 wp = p0 + binorm * (side * 2.0 * max(0.095, iStyle.x * 1.65) * taper);

  vUv = vec2(s, side * 2.0);
  vAlpha = iState.x;
  vAge = iState.y;
  vChroma = iStyle.w;
  vSeed = iStyle.z;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const ARC_FS = /* glsl */`
uniform vec3 uCore, uCyan, uMagenta;
uniform float uT, uFogD;
varying vec2 vUv;
varying float vAlpha, vAge, vChroma, vSeed, vDist;

void main() {
  float across = abs(vUv.y);
  float atten = exp(-vDist * uFogD * 0.32);
  // Anti-aliased silky glow core + soft aura (restrained HDR so arcs stay crisp without bloom blowout!)
  float core = exp(-across * across * 6.5);
  float glow = pow(max(0.0, 1.0 - across), 1.65) * 0.62;
  float pulse = 0.82 + 0.18 * sin(uT * 18.0 + vUv.x * 12.0 + vSeed * 41.0);
  float val = (core * 0.96 + glow) * pulse * vAlpha * atten;
  if (val <= 0.006) discard;
  vec3 col = mix(uCyan, uMagenta, clamp(across * 0.85 * vChroma, 0.0, 1.0));
  col = mix(col, uCore, clamp(core * 0.96, 0.0, 1.0));
  gl_FragColor = vec4(min(col * val, vec3(1.24)), clamp(val, 0.0, 1.0));
}`;

// ---- 2D. Sculpted 3D Curved Thick Ground Shockwaves (Sedov-Taylor Momentum + Translucent Misty/Smoke Shading!)
const GROUND_WAVE_VS = /* glsl */`
uniform float uAge, uMode, uCrestH, uRadius;
varying vec2 vLocal;
varying vec3 vNormal, vViewDir;
varying float vCrest, vDist, vFront1, vFront2, vMom;

void main() {
  vLocal = uv * 2.0 - 1.0;
  float r = length(vLocal);
  vec2 radDir = r > 1e-4 ? (vLocal / r) : vec2(1.0, 0.0);

  // Sedov-Taylor decelerating shock front: explosive initial momentum -> air drag slowdown!
  float f1 = mix(0.14, 0.90, pow(clamp(uAge, 0.0, 1.0), 0.44));
  float f2 = mix(0.06, 0.64, pow(clamp((uAge - 0.14) / 0.86, 0.0, 1.0), 0.50));
  float mom = clamp(pow(max(0.04, 1.0 - uAge), 0.65), 0.12, 1.0);

  float h = 0.0;
  float dhdr = 0.0;
  float cNorm = 0.0;

  if (uMode > 3.5) {
    // Mode 4: Anime Brushstroke Cel-Carved Ground Wind Gust under feet
    float fW = mix(0.12, 0.92, pow(clamp(uAge, 0.0, 1.0), 0.36));
    float fW2 = mix(0.06, 0.60, pow(clamp((uAge - 0.10) / 0.90, 0.0, 1.0), 0.42));
    float ang = atan(vLocal.y, vLocal.x);
    float lobe = 1.0 + 0.22 * sin(ang * 6.0 + uRadius * 2.1) + 0.14 * cos(ang * 11.0 - uAge * 7.0);
    float dW = r - fW;
    float sW = dW >= 0.0 ? dW / (0.042 + 0.022 * uAge) : dW / (0.16 + 0.07 * uAge);
    float crestW = exp(-sW * sW);
    float outerDamp = 1.0 - smoothstep(0.84, 1.0, r);
    h = crestW * uCrestH * (0.65 + 0.35 * mom) * lobe * outerDamp;
    dhdr = crestW * (-2.0 * sW / max(0.03, dW >= 0.0 ? 0.045 : 0.16)) * (uCrestH / max(1.0, uRadius));
    cNorm = crestW;
    f1 = fW;
    f2 = fW2;
  } else if (uMode > 2.5) {
    // Mode 3: Hard-Cel Anime Liquid Ground Surge Wave (fast crashing foam lip + jagged 3D water crest!)
    float ang = atan(vLocal.y, vLocal.x);
    float fL = mix(0.16, 0.94, pow(clamp(uAge, 0.0, 1.0), 0.38));
    float jag = 1.0 + 0.24 * sin(ang * 8.0 + uRadius * 1.7) + 0.14 * cos(ang * 13.0 - uAge * 9.0);
    float dL = r - fL;
    float sL = dL >= 0.0 ? dL / (0.045 + 0.025 * uAge) : dL / (0.18 + 0.08 * uAge);
    float crestL = exp(-sL * sL);
    float outerDamp = 1.0 - smoothstep(0.86, 1.0, r);
    h = crestL * uCrestH * (0.68 + 0.32 * mom) * jag * outerDamp;
    dhdr = crestL * (-2.0 * sL / max(0.03, dL >= 0.0 ? 0.05 : 0.18)) * (uCrestH / max(1.0, uRadius));
    cNorm = crestL;
    f1 = fL;
  } else if (uMode >= 0.5) {
    // Asymmetric 3D curved wave crest: steep compressed leading lip + thick rounded peak + soft sloping mist tail!
    float d1 = r - f1;
    float wLead1 = 0.055 + 0.048 * uAge;
    float wTail1 = 0.21 + 0.11 * uAge;
    float s1 = d1 >= 0.0 ? d1 / wLead1 : d1 / wTail1;
    float crest1 = exp(-s1 * s1);
    float dc1 = crest1 * (-2.0 * s1 / (d1 >= 0.0 ? wLead1 : wTail1));

    float d2 = r - f2;
    float wLead2 = 0.055 + 0.042 * uAge;
    float wTail2 = 0.16 + 0.08 * uAge;
    float s2 = d2 >= 0.0 ? d2 / wLead2 : d2 / wTail2;
    float crest2 = exp(-s2 * s2) * smoothstep(0.10, 0.28, uAge) * (uMode < 1.5 ? 0.52 : 0.34);
    float dc2 = crest2 * (-2.0 * s2 / (d2 >= 0.0 ? wLead2 : wTail2));

    float outerDamp = 1.0 - smoothstep(0.84, 1.0, r);
    float peakH = uCrestH * (0.62 + 0.38 * mom) * outerDamp;
    h = (crest1 + crest2) * peakH;
    // Scale derivative by world radius so 3D normal curvature matches world meters!
    dhdr = (dc1 + dc2) * (peakH / max(1.0, uRadius));
    cNorm = clamp(crest1 + crest2 * 0.72, 0.0, 1.0);
  }

  vec3 wp = position + vec3(0.0, h, 0.0);
  // Analytic 3D surface normal of the curved shockwave lip!
  vec3 wn = normalize(vec3(-radDir.x * dhdr * 2.2, 1.0, -radDir.y * dhdr * 2.2));

  vNormal = wn;
  vViewDir = normalize(cameraPosition - wp);
  vCrest = cNorm;
  vFront1 = f1;
  vFront2 = f2;
  vMom = mom;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const GROUND_WAVE_FS = /* glsl */`
uniform vec3 uCore, uCyan, uMagenta, uDeep, uFog;
uniform float uT, uAge, uAlpha, uMode, uChroma, uSeed, uFogD;
varying vec2 vLocal;
varying vec3 vNormal, vViewDir;
varying float vCrest, vDist, vFront1, vFront2, vMom;
${NOISE_GLSL}
${WAVES_PAL_GLSL}

void main() {
  float r = length(vLocal);
  if (r >= 0.99 || uAlpha <= 0.004) discard;
  float ang = atan(vLocal.y, vLocal.x);
  vec2 circ = vec2(cos(ang + uT * 0.42), sin(ang + uT * 0.42));
  vec2 circSlow = vec2(cos(ang - uT * 0.25), sin(ang - uT * 0.25));

  // 2-Stage Domain-Warped Curl-Mist Texture (soft wispy vapor/smoke rolling along the curved crest!)
  vec2 fUv = circ * 2.6 + vec2(r * 4.4 - uAge * 3.4, uSeed * 17.0);
  vec2 warp = vec2(fbm3(fUv) - 0.5, fbm3(fUv + vec2(3.5, -2.1)) - 0.5);
  float mistA = fbm4(fUv * 1.45 + warp * 1.75);
  float mistB = fbm3(circSlow * 4.8 + warp * 1.3 + vec2(r * 5.2 - uAge * 4.2, uSeed * 9.3));
  float edgeFade = 1.0 - smoothstep(0.82, 0.99, r);
  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.72), 0.0, 0.85);

  if (uMode > 3.5) {
    // Mode 4: Anime Brushstroke Cel-Carved Ground Wind Gust ("คลื่นลมกระแทกพื้นขอบพู่กันกัดแหว่ง")
    vec3 pCore, pPri, pSec, pDeep;
    float ch;
    float pid = unpackWavePal(uChroma, uCore, uCyan, uMagenta, uDeep, pCore, pPri, pSec, pDeep, ch);
    float isSolar = (pid > 0.5 && pid < 1.5) ? 1.0 : 0.0;

    float centerClear = smoothstep(0.08, 0.22, r);
    vec2 cAng = vec2(cos(ang), sin(ang));
    vec2 radUv = cAng * 4.2 + vec2(r * 5.6 - uAge * 7.8, uSeed * 19.3);
    vec2 sw = vec2(fbm3(radUv * 0.72) - 0.5, fbm3(radUv * 0.72 + vec2(3.7, -2.3)) - 0.5);
    float brush = fbm4(radUv * 1.15 + sw * 1.45);
    float streak = fbm3(cAng * 9.5 + vec2(r * 3.8 - uAge * 9.2, uSeed * 11.7) + sw * 1.2);

    float gustJag = 0.048 * sin(ang * 6.0 + uSeed * 17.0 + sw.x * 2.4)
      + 0.032 * cos(ang * 11.0 - uSeed * 9.0 + sw.y * 2.1)
      + (brush - 0.5) * 0.14;
    float d1 = (r + gustJag) - vFront1;
    float lead1 = 1.0 - smoothstep(-0.005, 0.028 + 0.020 * uAge, d1);
    float wakeW = mix(0.24, 0.14, smoothstep(0.20, 0.95, uAge));
    float tail1 = smoothstep(-wakeW, -0.015, d1 + (streak - 0.48) * 0.14);

    // Break closed ring into 4-6 dynamic brushstroke arcs + cel-carved negative-space bite holes ("กัดแหว่ง")
    float arcBreak = smoothstep(0.28 + uAge * 0.24, 0.40 + uAge * 0.24, brush * 0.58 + streak * 0.42);
    float holeCell = abs(fbm3(radUv * 1.9 + sw * 1.5) - fbm3(radUv * 1.9 - sw * 1.2 + vec2(4.1, -2.6))) * 2.2 + brush * 0.44;
    float biteCut = smoothstep(0.32 + uAge * 0.36, 0.40 + uAge * 0.36, holeCell);
    float cutEdge = smoothstep(0.28 + uAge * 0.36, 0.38 + uAge * 0.36, holeCell)
      * (1.0 - smoothstep(0.38 + uAge * 0.36, 0.50 + uAge * 0.36, holeCell));

    float d2 = (r + gustJag * 0.7) - vFront2;
    float echo = (1.0 - smoothstep(-0.004, 0.024, d2))
      * smoothstep(-0.14, -0.01, d2)
      * smoothstep(0.10, 0.26, uAge)
      * smoothstep(0.38 + uAge * 0.24, 0.52 + uAge * 0.24, streak)
      * 0.52;

    float windRaw = clamp(lead1 * tail1 * arcBreak * biteCut + echo, 0.0, 1.0);
    float celPaint = smoothstep(0.22, 0.36, windRaw);
    float lifeFade = 1.0 - smoothstep(0.68, 1.0, uAge);
    float al = clamp(celPaint * centerClear * edgeFade * lifeFade * uAlpha * 0.76, 0.0, 0.78);
    if (al <= 0.008) discard;

    vec3 windInk  = mix(mix(pDeep, vec3(0.18, 0.38, 0.68), 0.54), mix(pDeep, vec3(0.46, 0.06, 0.02), 0.62), isSolar);
    vec3 windTint = mix(mix(vec3(0.76, 0.90, 0.98), mix(pPri, vec3(0.92, 0.97, 1.00), 0.74), 0.55), mix(vec3(1.02, 0.34, 0.04), mix(pPri, vec3(1.16, 0.54, 0.08), 0.55), 0.55), isSolar);
    vec3 windLip  = mix(vec3(0.98, 1.02, 1.06), vec3(1.28, 0.90, 0.26), isSolar);
    float lipHot  = (1.0 - smoothstep(0.00, 0.065, abs(d1))) * lead1 * (0.65 + 0.35 * streak);
    vec3 col = mix(windTint, windLip, clamp(lipHot * 0.82 + vCrest * 0.35, 0.0, 1.0));
    float edgeStroke = clamp(cutEdge * 0.48 + (1.0 - smoothstep(0.24, 0.50, windRaw)) * 0.35, 0.0, 0.52);
    col = mix(col, windInk, edgeStroke * mix(0.45, 0.58, isSolar));
    gl_FragColor = vec4(mix(min(col, mix(vec3(1.08), vec3(1.30, 1.05, 0.62), isSolar)), uFog, fg * 0.42), al);
    return;
  }

  if (uMode > 2.5) {
    // Mode 3: Unreal Translucent Liquid Ground Surge + Organic Anime Foam Lip (matches Fire & Ice UE5 volume + anime texture!)
    vec3 pCore, pPri, pSec, pDeep;
    float ch;
    float pid = unpackWavePal(uChroma, uCore, uCyan, uMagenta, uDeep, pCore, pPri, pSec, pDeep, ch);
    vec2 cAng = vec2(cos(ang), sin(ang));
    vec2 gUv = cAng * 2.8 + vec2(r * 4.4 - uAge * 4.6, uSeed * 13.7);
    vec2 q1 = vec2(fbm3(gUv) - 0.5, fbm3(gUv + vec2(3.5, -2.1)) - 0.5);
    vec2 q2 = vec2(fbm3(gUv * 1.7 + q1 * 1.4) - 0.5, fbm3(gUv * 1.7 + q1 * 1.4 + vec2(-2.7, 3.9)) - 0.5);
    float fluid = fbm4(gUv * 1.35 + q2 * 1.5);
    // Cheap crisp cellular caustic/foam web (no extra include needed in GROUND_WAVE_FS)
    float vorFoam = smoothstep(0.32, 0.76, abs(fbm3(gUv * 2.2 + q1 * 1.6) - fbm3(gUv * 2.2 - q2 * 1.3 + vec2(4.2, -1.7))) * 2.4 + fluid * 0.48);

    float rayJag = 0.036 * sin(ang * 7.0 + uSeed * 21.0 + q1.x * 1.8) + 0.022 * cos(ang * 13.0 - uSeed * 11.0 + q1.y * 1.5);
    float rJ = r + rayJag + (fluid - 0.5) * 0.075;

    // Surging outer liquid lip + organically eroding liquid trailing wake
    float d = rJ - vFront1;
    float outerCut = 0.026 - d;
    if (outerCut < 0.0) discard;
    float wakeSpan = mix(0.28, 0.16, smoothstep(0.25, 0.95, uAge));
    float wakeCut = (d + wakeSpan) + (fluid - 0.44) * 0.22 - smoothstep(0.42, 0.98, uAge) * 0.26;
    if (wakeCut < 0.0) discard;
    if (r < 0.12) discard;

    // 3D Perturbed Wet Normal + Sunlight Specular + Translucent Subsurface Crest Glow!
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewDir);
    vec3 Nf = normalize(N + vec3(q2.x * 0.44, 0.0, q2.y * 0.44));
    vec3 L = normalize(vec3(0.42, 0.84, 0.36));
    vec3 H = normalize(L + V);
    float ndv = clamp(abs(dot(Nf, V)), 0.0, 1.0);
    float ndl = dot(Nf, L) * 0.5 + 0.5;
    float fres = pow(1.0 - ndv, 2.2);
    float specBroad = pow(max(0.0, dot(Nf, H)), 14.0);
    float specSharp = pow(max(0.0, dot(Nf, H)), 54.0);

    float isWater = (pid > 2.5 && pid < 3.5) ? 1.0 : 0.0;
    vec3 periwinkle = vec3(0.58, 0.54, 1.24);
    vec3 deepWater = pDeep * 1.15;
    vec3 midWater  = mix(pSec, pPri, 0.52);
    vec3 sssAqua   = mix(mix(pPri, pCore, 0.36) * 1.10, periwinkle, 0.40 * isWater);
    vec3 col = mix(deepWater, midWater, clamp(0.25 + ndl * 0.55 + fluid * 0.32, 0.0, 1.0));
    col = mix(col, sssAqua, clamp(vCrest * 0.52 + fres * 0.52, 0.0, 1.0));
    // Shimmering caustic light web across the wet water body
    col += mix(pPri, mix(pCore, periwinkle, 0.44 * isWater), 0.60) * pow(vorFoam, 2.2) * 0.54;

    // Organic translucent anime white-periwinkle foam crest (NO heavy dark border!)
    float foamLip = (1.0 - smoothstep(0.010, mix(0.068, 0.056, isWater), outerCut)) * smoothstep(0.20, 0.58, fluid + 0.34);
    float wakeEdge = (1.0 - smoothstep(0.008, 0.048, wakeCut)) * smoothstep(0.32, 0.66, fluid + 0.16);
    float frothLace = smoothstep(mix(0.54, 0.58, isWater), mix(0.78, 0.82, isWater), vorFoam * 0.62 + fluid * 0.52) * smoothstep(0.02, 0.16, wakeCut) * mix(0.68, 0.42, isWater);
    float foamMask = clamp(max(foamLip, max(wakeEdge * 0.70, frothLace)), 0.0, 1.0);
    float foamCel = smoothstep(mix(0.30, 0.36, isWater), mix(0.54, 0.64, isWater), foamMask);
    vec3 foamCol = mix(mix(pCore * 0.94, periwinkle * 0.94, 0.25 * isWater), vec3(1.12, 1.18, 1.30), 0.65);
    col = mix(col, foamCol, foamCel * mix(0.92, 0.90, isWater));
    // Crisp sunlight wet specular sparkles
    col += mix(pCore, vec3(1.24, 1.34, 1.52), 0.65) * (specBroad * 0.34 + specSharp * 1.25 + fres * 0.26);

    float bodyAl = mix(mix(0.38, 0.46, isWater), mix(0.78, 0.86, isWater), clamp(vCrest * 0.55 + fres * 0.52 + fluid * 0.22, 0.0, 1.0));
    float al = clamp(max(bodyAl, foamCel * mix(0.94, 0.92, isWater) + specSharp * 0.50) * (1.0 - smoothstep(0.88, 0.99, r)) * (1.0 - smoothstep(0.82, 1.0, uAge)), 0.0, 0.96);
    if (al <= 0.008) discard;
    gl_FragColor = vec4(mix(min(col, vec3(1.40)), uFog, fg * 0.45), al);
    return;
  }

  if (uMode < 0.5) {
    // Mode 0: Panel 1 Sleek Glowing Arcane Floor Circle under Caster (clean & restrained, zero white blowout!)
    float front = mix(0.24, 0.90, pow(uAge, 0.42));
    float crispRing = exp(-pow((r - front) * 24.0, 2.0));
    float softAura  = exp(-pow((r - front * 0.94) * 7.2, 2.0)) * (0.36 + 0.52 * mistA);
    float innerRing = exp(-pow((r - front * 0.68) * 22.0, 2.0)) * 0.42;
    float footSpot  = exp(-r * r * 14.0) * (1.0 - uAge * 0.45) * 0.36;
    float alpha = clamp((crispRing * 0.86 + softAura * 0.46 + innerRing * 0.48 + footSpot * 0.42) * edgeFade * uAlpha, 0.0, 0.90);
    if (alpha <= 0.008) discard;
    float magMix = smoothstep(front - 0.14, front + 0.08, r) * 0.72 * uChroma;
    vec3 col = mix(uCyan * 0.88, uMagenta * 0.88, magMix);
    col = mix(col, uCore * 0.96, clamp(crispRing * 0.78 + footSpot * 0.42, 0.0, 1.0));
    gl_FragColor = vec4(mix(min(col, vec3(1.18)), uFog, fg * 0.5), alpha);
    return;
  }

  // ---- Mode 1 (Ground Press) & Mode 2 (Anime Blast):
  //      TRUE 3D CURVED THICK MISTY WAVE FRONT WITH SOFT SMOKY FADING EDGES (Zero Neon Pancake Rings!)
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewDir);
  float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = pow(1.0 - ndotv, 1.9);
  vec3 keyDir = normalize(vec3(0.32, 0.84, 0.42));
  float ndotl = dot(N, keyDir) * 0.5 + 0.5;

  // Asymmetric curved front mask + soft smoky trailing wake (fades completely smoothly into air!)
  float d1 = r - vFront1 + (mistA - 0.5) * (0.045 + 0.045 * uAge);
  float leadSoft = 1.0 - smoothstep(0.015, 0.075 + 0.055 * uAge, d1);
  float tailSoft = smoothstep(-0.32 - 0.12 * uAge, -0.02, d1);
  float frontBand = leadSoft * tailSoft;

  // Secondary softer curved mist echo following behind the primary wave
  float d2 = r - vFront2 + (mistB - 0.5) * 0.05;
  float echoBand = (1.0 - smoothstep(0.015, 0.07 + 0.04 * uAge, d2))
                 * smoothstep(-0.22 - 0.08 * uAge, -0.01, d2)
                 * smoothstep(0.10, 0.28, uAge)
                 * (uMode < 1.5 ? 0.58 : 0.36);

  // Smoky billow modulation so edges feather like soft wispy condensation smoke (NOT crisp geometric rings!)
  float smokeDensity = smoothstep(0.16 + uAge * 0.30, 0.78 + uAge * 0.14, mistA * 0.66 + mistB * 0.34 + vCrest * 0.30);
  float totalMask = clamp(frontBand + echoBand, 0.0, 1.0) * smokeDensity;

  // Keep inner center around Vivi crystal clear so her silhouette is NEVER washed out!
  float centerClear = smoothstep(0.06, 0.24, r);
  // Subtle grazing condensation lip right along the curved top ridge (restrained, NO bloom blowout!)
  float crestRidge = exp(-pow(d1 / (0.038 + 0.028 * uAge), 2.0)) * (0.45 + 0.55 * mistB) * vMom;

  float alpha = clamp((totalMask * (0.50 + 0.24 * vCrest + 0.18 * fres) + crestRidge * 0.28) * centerClear * edgeFade * uAlpha, 0.0, 0.78);
  if (alpha <= 0.008) discard;

  // 3D Curved Volume Shading: cool silver-cyan lit upper crest -> soft sapphire/slate mist underside -> subtle violet outer rim
  vec3 mistShadow = mix(uDeep * 0.92, vec3(0.14, 0.22, 0.42), 0.45);
  vec3 mistBody   = mix(vec3(0.46, 0.72, 0.92), uCyan * 0.72, 0.42);
  vec3 mistRim    = mix(mistBody, uMagenta * 0.72, clamp(smoothstep(-0.08, 0.05, d1) * 0.72 + (mistB - 0.35) * 0.45, 0.0, 1.0) * uChroma);

  vec3 col = mix(mistShadow, mistRim, clamp(0.28 + 0.68 * ndotl + 0.22 * vCrest, 0.0, 1.0));
  // Soft cool-white condensation highlight ONLY along the curved grazing lip (never blinding!)
  col = mix(col, vec3(0.92, 0.98, 1.06), clamp(crestRidge * 0.62 + fres * vCrest * 0.38, 0.0, 0.78));
  gl_FragColor = vec4(mix(min(col, vec3(1.12)), uFog, fg * 0.65), alpha);
}`;

// ---- 2D-DISTORT. Physics-Driven Air-Density Distortion Pass (Schlieren Leading Step + Turbulent Trailing Wake!)
const GROUND_DISTORT_VS = /* glsl */`
uniform float uAge, uMode, uCrestH, uRadius;
varying vec2 vLocal, vScreenRad, vScreenTan;
varying float vFront1, vFront2, vMom, vCrest, vDist;

void main() {
  vLocal = uv * 2.0 - 1.0;
  float r = length(vLocal);
  vec2 radDir = r > 1e-4 ? (vLocal / r) : vec2(1.0, 0.0);

  float f1 = mix(0.14, 0.90, pow(clamp(uAge, 0.0, 1.0), 0.44));
  float f2 = mix(0.06, 0.64, pow(clamp((uAge - 0.14) / 0.86, 0.0, 1.0), 0.50));
  float mom = clamp(pow(max(0.04, 1.0 - uAge), 0.65), 0.14, 1.0);

  float h = 0.0;
  float cNorm = 0.0;
  if (uMode >= 0.5) {
    float d1 = r - f1;
    float s1 = d1 >= 0.0 ? d1 / (0.075 + 0.055 * uAge) : d1 / (0.34 + 0.16 * uAge);
    float crest1 = exp(-s1 * s1);
    float d2 = r - f2;
    float s2 = d2 >= 0.0 ? d2 / (0.065 + 0.048 * uAge) : d2 / (0.24 + 0.10 * uAge);
    float crest2 = exp(-s2 * s2) * smoothstep(0.10, 0.28, uAge) * 0.60;
    // Transparent air-density compression wave hugs & rises smoothly above the 3D curved mist crest
    // so cliffs, grass & background behind the passing front bend cleanly without masking Vivi at center!
    h = (crest1 + crest2) * (uCrestH * 1.45) * (0.72 + 0.28 * mom) * (1.0 - smoothstep(0.86, 1.0, r));
    cNorm = clamp(crest1 + crest2 * 0.72, 0.0, 1.0);
  }

  vec3 wp = position + vec3(0.0, h, 0.0);
  vec3 worldRad = vec3(radDir.x, 0.24, radDir.y);
  vec3 worldTan = vec3(-radDir.y, 0.0, radDir.x);

  // Project outward shock propagation direction into screen UV space!
  vec4 c0 = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  vec4 cR = projectionMatrix * viewMatrix * vec4(wp + worldRad * 0.6, 1.0);
  vec4 cT = projectionMatrix * viewMatrix * vec4(wp + worldTan * 0.6, 1.0);
  vec2 ndc0 = c0.xy / max(0.001, abs(c0.w));
  vec2 sR = (cR.xy / max(0.001, abs(cR.w))) - ndc0;
  vec2 sT = (cT.xy / max(0.001, abs(cT.w))) - ndc0;
  vScreenRad = length(sR) > 1e-4 ? normalize(sR) : vec2(0.0, 1.0);
  vScreenTan = length(sT) > 1e-4 ? normalize(sT) : vec2(1.0, 0.0);

  vFront1 = f1;
  vFront2 = f2;
  vMom = mom;
  vCrest = cNorm;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = c0;
}`;

const GROUND_DISTORT_FS = /* glsl */`
uniform float uT, uAge, uAlpha, uMode, uSeed, uDistortGain;
varying vec2 vLocal, vScreenRad, vScreenTan;
varying float vFront1, vFront2, vMom, vCrest, vDist;
${NOISE_GLSL}

void main() {
  float r = length(vLocal);
  if (r >= 0.99 || uAlpha <= 0.004 || uDistortGain <= 0.001) discard;
  float ang = atan(vLocal.y, vLocal.x);
  vec2 circ = vec2(cos(ang + uT * 0.26), sin(ang + uT * 0.26));

  // Calm eye around caster at epicenter so Vivi stays crisp while wave front & trailing wake bend the background!
  float centerCalm = smoothstep(0.28, 0.50, r);

  float d1 = r - vFront1;
  float wStep = 0.095 + 0.048 * uAge;
  // 1) Broad smooth Schlieren S-wave density-compression lens across the leading curved front!
  float sWave = sin(clamp(d1 / wStep, -1.0, 1.0) * 3.14159265) * exp(-pow(d1 / (wStep * 1.35), 2.0));

  // 2) Smooth broad rolling rarefaction & momentum wake BEHIND the passing shockwave (r < vFront1)!
  float behindFront = (1.0 - smoothstep(-0.02, 0.05, d1)) * centerCalm;
  float wakeEnv = behindFront * smoothstep(max(0.22, vFront1 - 0.52), vFront1 - 0.05, r);
  vec2 wUv = circ * 1.55 + vec2(r * 3.2 - uAge * 4.2 - uT * 1.1, uSeed * 17.0);
  float nx = n2(wUv) * 0.72 + n2(wUv * 2.05 + vec2(3.1, -1.7)) * 0.28 - 0.5;
  float ny = n2(wUv + vec2(4.7, -3.3)) * 0.72 + n2(wUv * 2.05 + vec2(-2.4, 5.1)) * 0.28 - 0.5;
  // Secondary echo pressure ripple behind the primary front!
  float d2 = r - vFront2;
  float echoWave = sin(clamp(d2 / 0.080, -1.0, 1.0) * 3.14159265) * exp(-pow(d2 / 0.095, 2.0)) * smoothstep(0.10, 0.28, uAge) * 0.52;

  float edgeFade = 1.0 - smoothstep(0.84, 0.99, r);
  float modeScale = uMode < 0.5 ? 0.45 : 1.0;
  float amp = uDistortGain * modeScale * vMom * edgeFade * centerCalm * clamp(uAlpha, 0.0, 1.10);

  vec2 radialDeflect = vScreenRad * ((sWave * 0.024 + echoWave * 0.014) * amp);
  vec2 wakeDeflect   = (vScreenRad * (nx * 0.022) + vScreenTan * (ny * 0.017)) * (wakeEnv * amp);
  vec2 totalOff = radialDeflect + wakeDeflect;

  // Split-sign RGBA8 encoding (MAX_DEFLECT = 0.085): 100% compatible with EVERY mobile GPU!
  vec2 enc = clamp(totalOff / 0.085, -1.0, 1.0);
  gl_FragColor = vec4(max(0.0, enc.x), max(0.0, -enc.x), max(0.0, enc.y), max(0.0, -enc.y));
}`;

const RING_DISTORT_VS = /* glsl */`
attribute vec4 iPos;
attribute vec4 iAxis;
attribute vec4 iState;
attribute vec4 iStyle;

uniform float uT;
varying vec2 vUv, vScreenRad, vScreenFwd;
varying float vAlpha, vAge, vMode, vSeed, vSwirl;

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.01 || (iState.w > 0.5 && iState.w < 1.5)) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iAxis.xyz);
  vec3 upRef = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upRef, fwd));
  vec3 up = cross(fwd, right);

  float cs = cos(iState.z), sn = sin(iState.z);
  vec2 rp = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs);
  float ang = uv.x * 6.2831853;
  float wobble = 1.0 + 0.065 * sin(ang * 3.0 + iStyle.z * 19.0 + uT * 2.4) * uv.y;
  float zOff = position.z * iAxis.w;
  vec3 wp = iPos.xyz + (right * rp.x + up * rp.y) * (iPos.w * wobble) + fwd * zOff;

  vec3 worldRad = normalize(right * rp.x + up * rp.y + vec3(1e-4));
  vec4 c0 = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  vec4 cR = projectionMatrix * viewMatrix * vec4(wp + worldRad * 0.55, 1.0);
  vec4 cF = projectionMatrix * viewMatrix * vec4(wp + fwd * 0.55, 1.0);
  vec2 ndc0 = c0.xy / max(0.001, abs(c0.w));
  vec2 sR = (cR.xy / max(0.001, abs(cR.w))) - ndc0;
  vec2 sF = (cF.xy / max(0.001, abs(cF.w))) - ndc0;
  vScreenRad = length(sR) > 1e-4 ? normalize(sR) : vec2(1.0, 0.0);
  vScreenFwd = length(sF) > 1e-4 ? normalize(sF) : vec2(0.0, 1.0);

  vUv = uv;
  vAlpha = iState.x;
  vAge = iState.y;
  vMode = iState.w;
  vSeed = iStyle.z;
  vSwirl = iStyle.y;
  gl_Position = c0;
}`;

const RING_DISTORT_FS = /* glsl */`
uniform float uT, uDistortGain;
varying vec2 vUv, vScreenRad, vScreenFwd;
varying float vAlpha, vAge, vMode, vSeed, vSwirl;
${NOISE_GLSL}

void main() {
  if (uDistortGain <= 0.001 || vAlpha <= 0.004) discard;
  float ang = vUv.x * 6.2831853;
  float v = vUv.y; // 0 = leading curved lip, 1 = trailing wake behind the shock ring!
  float rotA = ang + uT * vSwirl * 0.65;
  vec2 circ = vec2(cos(rotA), sin(rotA));

  // Smooth leading compression S-wave lens across the curved lip (outer half so inner beam stays razor-clean!)
  float dLip = v - 0.34;
  float lipWave = sin(clamp(dLip / 0.18, -1.0, 1.0) * 3.14159265) * exp(-pow(dLip / 0.22, 2.0));

  // Smooth trailing turbulent air-density wake behind the ring (v ~ 0.26..0.96)
  float wakeZone = smoothstep(0.22, 0.42, v) * (1.0 - smoothstep(0.72, 1.0, v));
  vec2 wUv = circ * 2.6 + vec2(v * 4.6 - uT * 1.5, vSeed * 19.0);
  float nx = fbm3(wUv) - 0.5;
  float ny = fbm3(wUv + vec2(4.1, -2.9)) - 0.5;

  float mom = pow(max(0.06, 1.0 - vAge), 0.58);
  float amp = uDistortGain * vAlpha * mom;
  vec2 off = vScreenRad * (lipWave * 0.015 * amp)
           + (vScreenRad * (nx * 0.019) + vScreenFwd * (ny * 0.017)) * (wakeZone * amp);
  vec2 enc = clamp(off / 0.085, -1.0, 1.0);
  gl_FragColor = vec4(max(0.0, enc.x), max(0.0, -enc.x), max(0.0, enc.y), max(0.0, -enc.y));
}`;

const DOME_DISTORT_VS = /* glsl */`
attribute vec4 iPos;
attribute vec4 iAxis;
attribute vec4 iState;
varying vec2 vUv, vScreenN;
varying float vNdotV, vAlpha, vAge, vMode;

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

  vec4 c0 = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  vec4 cN = projectionMatrix * viewMatrix * vec4(wp + wn * 0.6, 1.0);
  vec2 ndc0 = c0.xy / max(0.001, abs(c0.w));
  vec2 sN = (cN.xy / max(0.001, abs(cN.w))) - ndc0;
  vScreenN = length(sN) > 1e-4 ? normalize(sN) : vec2(0.0, 1.0);

  vUv = uv;
  vNdotV = abs(dot(wn, V));
  vAlpha = iState.x;
  vAge = iState.y;
  vMode = iState.z;
  gl_Position = c0;
}`;

const DOME_DISTORT_FS = /* glsl */`
uniform float uT, uDistortGain;
varying vec2 vUv, vScreenN;
varying float vNdotV, vAlpha, vAge, vMode;
${NOISE_GLSL}

void main() {
  if (uDistortGain <= 0.001 || vAlpha <= 0.004) discard;
  float fres = pow(max(0.0, 1.0 - vNdotV), 1.8);
  float rimFade = 1.0 - smoothstep(0.76, 1.0, vUv.y);
  // Smooth physical spherical compression shell at grazing rim + silky rarefied air ripple behind it!
  vec2 nUv = vUv * vec2(3.6, 2.8) - vec2(uT * 0.55, uT * 0.95);
  float turb = n2(nUv) * 0.72 + n2(nUv * 2.0 + vec2(2.3, -1.9)) * 0.28 - 0.5;
  float turb2 = n2(nUv + vec2(3.7, -2.4)) * 0.72 + n2(nUv * 2.0 + vec2(-1.7, 4.1)) * 0.28 - 0.5;
  float mom = pow(max(0.06, 1.0 - vAge), 0.55);
  float amp = uDistortGain * vAlpha * rimFade * mom;
  vec2 off = vScreenN * ((fres * 0.024 + turb * 0.011) * amp)
           + vec2(-vScreenN.y, vScreenN.x) * (turb2 * 0.009 * amp);
  vec2 enc = clamp(off / 0.085, -1.0, 1.0);
  gl_FragColor = vec4(max(0.0, enc.x), max(0.0, -enc.x), max(0.0, enc.y), max(0.0, -enc.y));
}`;

// ---- 2E. Sleek Rounded-Head Crystalline Plasma Beam (Panel 2 Blazing Head + Panel 3 Chromatic Light-Lance!)
const BEAM_VS = /* glsl */`
attribute vec4 iPos;   // xyz: origin, w: length (m)
attribute vec4 iAxis;  // xyz: unit forward dir, w: radius (m)
attribute vec4 iState; // x: alpha (0..1), y: ageU (0..1), z: chromaMix, w: styleMode (0 blazing ignition beam, 1 sleek chromatic lance)

varying vec2 vUv;
varying float vNdotV, vAlpha, vAge, vChroma, vStyleMode, vDist;

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.05 || iAxis.w <= 0.005) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iAxis.xyz);
  vec3 upRef = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upRef, fwd));
  vec3 up = cross(fwd, right);

  // Rounded hemispherical nose for default/Mode 0 beams; razor double-tapered 3D lance spindle for Mode 1 palette lances!
  bool isLance = (iState.w > 0.5 && iState.z >= 1.9);
  float zPos;
  vec3 wp;
  vec3 wn;
  if (isLance) {
    float ang = uv.x * 6.2831853;
    float taper = pow(max(0.0, sin(clamp(uv.y, 0.0, 1.0) * 3.14159265)), 0.72);
    zPos = uv.y * iPos.w;
    vec3 radDir = right * cos(ang) + up * sin(ang);
    wp = iPos.xyz + fwd * zPos + radDir * (iAxis.w * taper);
    wn = normalize(radDir);
  } else {
    zPos = position.z < 0.08
      ? (position.z / 0.08) * min(iAxis.w * 1.45, iPos.w * 0.25)
      : mix(min(iAxis.w * 1.45, iPos.w * 0.25), iPos.w, (position.z - 0.08) / 0.92);
    wp = iPos.xyz + fwd * zPos + (right * position.x + up * position.y) * iAxis.w;
    wn = normalize(right * normal.x + up * normal.y + fwd * normal.z);
  }
  vec3 V = normalize(cameraPosition - wp);

  vUv = uv;
  vNdotV = abs(dot(wn, V));
  vAlpha = iState.x;
  vAge = iState.y;
  vChroma = iState.z;
  vStyleMode = iState.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const BEAM_FS = /* glsl */`
uniform vec3 uCore, uCyan, uMagenta, uDeep;
uniform float uT, uFogD;
varying vec2 vUv;
varying float vNdotV, vAlpha, vAge, vChroma, vStyleMode, vDist;
${NOISE_GLSL}
${WAVES_PAL_GLSL}
${VFX_NOISE_GLSL}
${VFX_DISSOLVE_GLSL}

void main() {
  float atten = exp(-vDist * uFogD * 0.28);
  float ang = vUv.x * 6.2831853;
  vec2 circ = vec2(cos(ang), sin(ang));
  float flow = fbm3(circ * 2.5 + vec2(vUv.y * 7.0 - uT * 20.0, vStyleMode * 7.0));
  float endCap = 1.0 - smoothstep(0.96, 1.0, vUv.y);
  float flicker = 0.93 + 0.07 * sin(uT * 28.0 + vUv.y * 12.0);

  vec3 pCore, pPri, pSec, pDeep;
  float ch;
  float pid = unpackWavePal(vChroma, uCore, uCyan, uMagenta, uDeep, pCore, pPri, pSec, pDeep, ch);

  if (vStyleMode > 0.5) {
    // Mode 1: Sleek 3D Light-Lance!
    if (pid > 0.5) {
      // Painterly 3D lance + Dual-Layer UV Scrolling (fast axial rush vs slower helical counter-twisting erosion!)
      float lenFade = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.76, 1.0, vUv.y));
      float nd = clamp(vNdotV, 0.0, 1.0);
      float ang2 = ang + uT * 2.6;
      vec2 circ2 = vec2(cos(ang2), sin(ang2));
      vec2 l2Uv = circ2 * 2.4 + vec2(vUv.y * 5.6 - uT * 4.2, 3.7);
      float flow2 = vfxFbm3(l2Uv * 1.15);
      float cellHole = 1.0 - smoothstep(0.16, 0.72, vfxVoronoi(l2Uv));
      float eNoise = clamp(flow * 0.34 + flow2 * 0.28 + (1.0 - cellHole) * 0.42, 0.0, 1.0);
      float dProg = smoothstep(0.14, 0.96, vAge);
      float dirCoord = clamp(vUv.y * 0.56 + nd * 0.44, 0.0, 1.0);
      float bMask = clamp(lenFade * 0.72 + nd * 0.28, 0.0, 1.0);
      float dirErode = vfxDirErode(bMask, dirCoord, eNoise, dProg, 0.48, 0.80);
      if (dirErode <= 0.008) discard;
      float dirSeam = vfxDirErodeSeam(bMask, dirCoord, eNoise, dProg, 0.48, 0.80);

      float core = pow(max(nd, 1e-4), 2.2);
      float body = pow(max(nd, 1e-4), 0.78) * (0.72 + 0.24 * flow + 0.16 * flow2);
      float edgeSoft = smoothstep(0.04, 0.28, nd);
      float baseA = (body * 0.84 + core * 1.02) * edgeSoft * lenFade * vAlpha * atten;
      float a = clamp(mix(baseA, max(baseA, 0.90), dirSeam * 0.75) * dirErode, 0.0, 0.96);
      if (a <= 0.008) discard;
      vec3 col = mix(pSec, pPri, smoothstep(0.16, 0.58, nd));
      col = mix(pDeep * 0.85, col, smoothstep(0.08, 0.36, nd + dirSeam * 0.45));
      col = mix(col, pCore * 1.15, clamp(core * 1.20 + dirSeam * 1.12, 0.0, 1.0));
      gl_FragColor = vec4(min(col * a * flicker, vec3(1.56)), a);
      return;
    }
    float core = pow(clamp(vNdotV, 0.0, 1.0), 3.4);
    float cyanBand = exp(-pow((vNdotV - 0.45) * 4.5, 2.0)) * (0.75 + 0.45 * flow);
    float magBand  = exp(-pow((vNdotV - 0.22) * 5.2, 2.0)) * ch * (0.7 + 0.5 * flow);
    float val = (core * 1.55 + cyanBand * 0.95 + magBand * 0.85) * endCap * vAlpha * flicker * atten;
    if (val <= 0.005) discard;
    vec3 col = mix(pSec, pPri, smoothstep(0.18, 0.55, vNdotV));
    col = mix(col, pCore, clamp(core * 1.25, 0.0, 1.0));
    gl_FragColor = vec4(min(col * val, vec3(1.56)), 0.0);
    return;
  }

  // Mode 0: Blazing Rounded-Head Plasma Beam!
  float nd = clamp(vNdotV, 0.0, 1.0);
  float headBoost = exp(-vUv.y * 9.0) * 0.48;
  float core = pow(max(nd, 1e-4), 1.9);
  float sheath = pow(max(nd, 1e-4), 0.78) * (0.72 + 0.36 * flow);
  if (pid > 0.5) {
    // Palette beam + Dual-Layer UV Scrolling (fast plasma rush vs slower counter-twisting erosion!)
    float ang2 = ang - uT * 2.4;
    vec2 circ2 = vec2(cos(ang2), sin(ang2));
    vec2 l2Uv = circ2 * 2.3 + vec2(vUv.y * 5.4 - uT * 4.5, 1.9);
    float flow2 = vfxFbm3(l2Uv * 1.15);
    float cellHole = 1.0 - smoothstep(0.16, 0.72, vfxVoronoi(l2Uv));
    float eNoise = clamp(flow * 0.34 + flow2 * 0.28 + (1.0 - cellHole) * 0.42, 0.0, 1.0);
    float dProg = smoothstep(0.14, 0.96, vAge);
    float dirCoord = clamp((1.0 - vUv.y) * 0.54 + nd * 0.46, 0.0, 1.0);
    float bMask = clamp(endCap * 0.70 + nd * 0.30, 0.0, 1.0);
    float dirErode = vfxDirErode(bMask, dirCoord, eNoise, dProg, 0.48, 0.80);
    if (dirErode <= 0.008) discard;
    float dirSeam = vfxDirErodeSeam(bMask, dirCoord, eNoise, dProg, 0.48, 0.80);

    float val = (sheath * 0.74 + core * 1.18 + headBoost * 0.55 + dirSeam * 0.72) * endCap * vAlpha * flicker * atten * dirErode;
    if (val <= 0.005) discard;
    vec3 col = mix(pSec, pPri, smoothstep(0.08, 0.55, nd));
    col = mix(pDeep * 0.85, col, smoothstep(0.06, 0.32, nd + dirSeam * 0.4));
    col = mix(col, pCore * 1.14, clamp((core + headBoost) * 1.18 + dirSeam * 1.10, 0.0, 1.0));
    float aOut = clamp(mix(val * 0.82, max(val * 0.82, 0.90), dirSeam * 0.72), 0.0, 0.95);
    gl_FragColor = vec4(min(col * val, vec3(1.58)), aOut);
    return;
  }
  vec3 col = mix(pSec, pPri, smoothstep(0.08, 0.55, nd));
  col = mix(col, pCore, clamp((core + headBoost) * 1.18, 0.0, 1.0));
  float val = (sheath * 0.74 + core * 1.18 + headBoost * 0.55) * endCap * vAlpha * flicker * atten;
  if (val <= 0.005) discard;
  gl_FragColor = vec4(min(col * val, vec3(1.58)), 0.0);
}`;

// ---- 2F. 3D Compression Shock Dome & Frieren Honeycomb Hex Deflection Barrier
const DOME_VS = /* glsl */`
attribute vec4 iPos;
attribute vec4 iAxis;
attribute vec4 iState;
varying vec3 vLocalN, vWorldN, vViewDir;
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
  if (iState.z > 1.5) {
    // Mode 2 Liquid Burst Dome: helical swirling pressure ridges + outward rupture flare
    float ang = atan(position.y, position.x);
    float z0 = max(0.0, position.z);
    float sw1 = sin(ang * 3.0 - iState.y * 17.0 - z0 * 5.2);
    float sw2 = cos(ang * 6.0 + iState.y * 13.0 - z0 * 3.6);
    float flank = smoothstep(0.06, 0.48, 1.0 - z0 * 0.68);
    float bulge = 1.0 + (0.095 * sw1 + 0.048 * sw2) * flank;
    float rupFlare = smoothstep(0.24, 0.78, iState.y) * (0.12 + 0.13 * max(0.0, sin(ang * 7.0 + z0 * 2.4)));
    lp.xy *= (bulge + rupFlare);
    lp.z *= (1.0 + 0.08 * sw1 * (1.0 - z0 * 0.3) + smoothstep(0.0, 0.26, iState.y) * 0.08);
  }
  vec3 wp = iPos.xyz + (right * lp.x + up * lp.y + fwd * lp.z) * iPos.w;
  vec3 wn = normalize(right * normal.x + up * normal.y + fwd * (normal.z / max(0.35, iAxis.w)));
  vec3 V = normalize(cameraPosition - wp);

  vLocalN = normalize(position);
  vWorldN = wn;
  vViewDir = V;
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
uniform vec3 uCore, uCyan, uMagenta, uDeep, uFog;
uniform float uT, uFogD;
varying vec3 vLocalN, vWorldN, vViewDir;
varying vec2 vUv;
varying float vNdotV, vAlpha, vAge, vMode, vChroma, vDist;
${WAVES_PAL_GLSL}
${VFX_NOISE_GLSL}
${VFX_DISSOLVE_GLSL}
${VFX_EDGE_GLSL}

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
  float fres = pow(max(0.0, 1.0 - vNdotV), 2.1);
  float rimFade = 1.0 - smoothstep(0.76, 1.0, vUv.y);

  vec3 pCore, pPri, pSec, pDeep;
  float ch;
  float pid = unpackWavePal(vChroma, uCore, uCyan, uMagenta, uDeep, pCore, pPri, pSec, pDeep, ch);

  if (pid > 0.5 && vMode > 1.5) {
    // Mode 2: Unreal Translucent Swirling Liquid Dome + Organic Anime Foam Web (matches Fire & Ice UE5 volume + anime texture!)
    vec2 sp = vLocalN.xy / max(0.2, 1.0 + vLocalN.z);
    float rr = length(sp);
    if (rr > 1.0) discard;
    float ang = atan(sp.y, sp.x);

    // Swirling liquid flow coordinates wrapped helically round the dome (zero pole seam!)
    float swAng = -vAge * 4.2 - rr * 2.1;
    float csS = cos(swAng), snS = sin(swAng);
    vec2 swSp = vec2(sp.x * csS - sp.y * snS, sp.x * snS + sp.y * csS);
    vec2 fUv = swSp * 2.8 + vec2(vAge * 1.4, -vAge * 1.9);
    vec2 q1 = vec2(vfxFbm3(fUv) - 0.5, vfxFbm3(fUv + vec2(3.7, -2.3)) - 0.5);
    vec2 q2 = vec2(vfxFbm3(fUv * 1.7 + q1 * 1.5) - 0.5, vfxFbm3(fUv * 1.7 + q1 * 1.5 + vec2(-2.8, 4.1)) - 0.5);
    float fluid = vfxFbm3(fUv * 1.35 + q2 * 1.6);
    float vor = vfxVoronoi(swSp * 3.8 + q1 * 1.35 - vec2(0.0, vAge * 2.2));

    // Violent organic crown blowout + 7 swirling radial liquid tear channels (zero square scraps!)
    float prog = smoothstep(0.24, 0.94, vAge);
    float radFangs = 0.24 * sin(ang * 7.0 + rr * 3.2 - vAge * 4.5 + q1.x * 1.8)
                   + 0.12 * cos(ang * 11.0 - rr * 2.1 + q1.y * 1.4);
    float keep = rr * 0.88 + radFangs * 0.40 + (fluid - 0.40) * 0.54 + (1.0 - vor) * 0.14 - prog * 1.40;
    if (keep < 0.0) discard;

    // 3D Perturbed Wet Liquid Normal + Sunlight Specular + Translucent Subsurface Scattering!
    vec3 N = normalize(vWorldN);
    vec3 V = normalize(vViewDir);
    if (dot(N, V) < 0.0) N = -N;
    vec3 upRef = abs(N.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 T = normalize(cross(upRef, N));
    vec3 B = cross(N, T);
    vec3 Nf = normalize(N + (T * q2.x + B * q2.y) * 0.62);

    vec3 L = normalize(vec3(0.42, 0.84, 0.36));
    vec3 H = normalize(L + V);
    float ndv = clamp(dot(Nf, V), 0.0, 1.0);
    float ndl = dot(Nf, L) * 0.5 + 0.5;
    float fresW = pow(1.0 - ndv, 2.35);
    float specBroad = pow(max(0.0, dot(Nf, H)), 14.0);
    float specSharp = pow(max(0.0, dot(Nf, H)), 64.0);
    float sss = pow(clamp(dot(V, -L) * 0.5 + 0.5, 0.0, 1.0), 2.0) * (0.40 + 0.60 * fresW);

    // Rich translucent marine-ocean Fresnel shell + luminous azure/periwinkle sheen (matches f000.png!)
    vec3 periwinkle = vec3(0.58, 0.54, 1.24);
    vec3 deepWater = pDeep * 1.15;
    vec3 midWater  = mix(pSec, pPri, 0.48);
    vec3 sssAqua   = mix(mix(pPri, pCore, 0.34) * 1.12, periwinkle, 0.40 * (pid > 2.5 && pid < 3.5 ? 1.0 : 0.0));
    vec3 col = mix(deepWater, midWater, clamp(0.24 + ndl * 0.54 + fluid * 0.32, 0.0, 1.0));
    col = mix(col, deepWater * 0.85, smoothstep(0.45, 0.82, fresW) * 0.38);
    col = mix(col, sssAqua, clamp(sss * 0.62 + fresW * 0.58, 0.0, 1.0));

    // Shimmering Voronoi underwater caustics + swirling pressurized current ridges
    float isWater = (pid > 2.5 && pid < 3.5) ? 1.0 : 0.0;
    float caustic = pow(clamp(vor, 0.0, 1.0), 2.5) * smoothstep(0.22, 0.74, fluid);
    float swirlCrest = smoothstep(0.56, 0.80, sin(ang * 3.0 - rr * 7.5 - vAge * 14.0 + fluid * 4.2) * 0.5 + 0.5)
                     * smoothstep(0.14, 0.42, rr);
    col += mix(pPri, mix(pCore, periwinkle, 0.44 * isWater), 0.65) * (caustic * 0.68 + swirlCrest * 0.36);

    // Organic cel-trimmed anime white foam-lace on swirling wave crests, exploding tear edges & splashing foot collar
    float swirlFoam = swirlCrest * smoothstep(0.44, 0.76, fluid + vor * 0.42) * 0.92;
    float tearFoam  = (1.0 - smoothstep(0.010, 0.082, keep)) * smoothstep(0.20, 0.36, vAge) * smoothstep(0.24, 0.64, fluid + 0.30);
    float footFoam  = smoothstep(0.885, 0.925, rr + 0.065 * (fluid - 0.38) + 0.024 * sin(ang * 10.0 + q1.x * 2.0));
    float laceWeb   = smoothstep(0.62, 0.84, vor * 0.62 + fluid * 0.50) * smoothstep(0.22, 0.78, rr) * 0.55;
    float coreFlash = (1.0 - smoothstep(0.02, 0.18, vAge)) * (1.0 - smoothstep(0.18, 0.76, rr)) * 0.85;
    float foamMask  = clamp(max(max(swirlFoam, tearFoam), max(footFoam, laceWeb)), 0.0, 1.0);
    float foamCel   = smoothstep(0.32, mix(0.56, 0.49, isWater), foamMask);
    vec3 foamCol = mix(mix(pCore * 0.94, periwinkle * 0.94, 0.25 * isWater), vec3(1.12, 1.18, 1.30), 0.65);
    col = mix(col, foamCol, foamCel * mix(0.92, 0.94, isWater));

    // Pressurized inner core flash + glossy wet sunlight specular highlights (HDR glints catch selective Bloom at night!)
    col += mix(pCore, vec3(1.24, 1.34, 1.52), 0.65) * (specBroad * 0.36 + specSharp * 1.42 + coreFlash * 0.92 + fresW * 0.28);

    // True translucent liquid water alpha: clear center showing inner depth, rich curved Fresnel rim & pearlescent foam
    float bodyAl = mix(mix(0.28, 0.42, isWater), mix(0.78, 0.86, isWater), clamp(fresW * 0.78 + fluid * 0.22 + swirlCrest * 0.18, 0.0, 1.0));
    float al = clamp(max(bodyAl, max(foamCel * mix(0.94, 0.95, isWater), coreFlash * 0.82) + specSharp * 0.55), 0.0, 0.96);
    float a = clamp(al * vAlpha * atten, 0.0, 1.0);
    if (a <= 0.008) discard;
    gl_FragColor = vec4(vfxFogPremul(min(col * a, vec3(1.50)), a, uFog, uFogD, vDist), a);
    return;
  }

  if (pid > 0.5) {
    // Painted Elemental 3D Dome + Dual-Layer UV Scrolling & Directional Anime Erosion (base rim -> apex!)
    // Layer 1: fast sweeping shell streaks; Layer 2: slower counter-rotating cellular erosion pockets!
    vec2 dUv1 = vec2(vUv.x * 6.0, vUv.y * 4.2) + vec2(uT * 1.55, -uT * 2.25);
    vec2 dUv2 = vec2(vUv.x * 5.0, vUv.y * 3.8) + vec2(-uT * 0.62, -uT * 0.52);
    vec2 warp1 = vec2(vfxFbm3(dUv1) - 0.5, vfxFbm3(dUv1 + vec2(3.7, -2.3)) - 0.5);
    vec2 warp2 = vec2(vfxFbm3(dUv2 + vec2(2.1, 4.3)) - 0.5, vfxFbm3(dUv2 + vec2(-3.1, 1.4)) - 0.5);
    float paint1 = vfxFbm3(dUv1 * 1.25 + (warp1 * 0.72 + warp2 * 0.28) * 1.55);
    float paint2 = vfxFbm3(dUv2 * 1.35 + (warp2 * 0.65 - warp1 * 0.35) * 1.25);
    float paint = clamp(paint1 * 0.62 + paint2 * 0.38, 0.0, 1.0);
    float cellHole = 1.0 - smoothstep(0.16, 0.72, vfxVoronoi(dUv2 * 1.05 + (warp2 * 0.65 + warp1 * 0.35) * 1.10));
    float eNoise = clamp(paint1 * 0.30 + paint2 * 0.32 + (1.0 - cellHole) * 0.44, 0.0, 1.0);
    float dProg = smoothstep(0.12, 0.96, vAge);
    float dMask = clamp(rimFade * 0.86 + 0.14, 0.0, 1.0);
    float dirErode = vfxDirErode(dMask, 1.0 - vUv.y, eNoise, dProg, 0.52, 0.82);
    if (dirErode <= 0.008) discard;
    float dirSeam = vfxDirErodeSeam(dMask, 1.0 - vUv.y, eNoise, dProg, 0.52, 0.82);

    if (vMode > 0.5) {
      vec2 hexUv = vLocalN.xy * 7.2;
      vec4 hx = hexGrid(hexUv);
      float edgeLine = 1.0 - smoothstep(0.020, 0.075, hx.z);
      float cellGlow = smoothstep(0.08, 0.35, hx.z) * (0.28 + 0.72 * hx.w);
      float polarR = vUv.y;
      float impactHot = exp(-polarR * polarR * 12.0);
      float pulseFront = fract(uT * 1.45 - polarR * 1.35);
      float ripple = exp(-pow((pulseFront - 0.5) * 7.5, 2.0)) * 0.62;
      float outerRim = smoothstep(0.65, 0.90, polarR) * rimFade;
      float baseVal = (edgeLine * (0.86 + impactHot * 0.95 + ripple * 0.50 + outerRim * 0.58)
        + cellGlow * (impactHot * 0.62 + ripple * 0.30 + fres * 0.38) + fres * 0.36 + dirSeam * 1.10) * rimFade * vAlpha * atten * dirErode;
      if (baseVal <= 0.008) discard;
      float a = clamp(mix(baseVal * 0.78, max(baseVal * 0.78, 0.92), dirSeam * 0.78), 0.0, 0.94);
      vec3 col = mix(pPri, pSec, clamp(outerRim * 0.85 + ripple * 0.42, 0.0, 1.0) * ch);
      col = mix(pDeep * 0.90, col, smoothstep(0.06, 0.44, baseVal));
      col = mix(col, pCore * 1.15, clamp(impactHot * 0.92 + edgeLine * 0.48 + dirSeam * 1.15, 0.0, 1.0));
      vec3 preCol = vfxFogPremul(min(col * a * 1.12, vec3(1.52)), a, uFog, uFogD, vDist);
      gl_FragColor = vec4(preCol, a);
      return;
    }

    // Mode 0 Palette Energy Dome: painterly Fresnel shell + swirling streaks + crisp cel-cut erosion holes!
    float shellBody = (fres * 0.88 + 0.24 * paint + exp(-pow((vUv.y - 0.70) * 8.5, 2.0)) * 0.34);
    float baseA = shellBody * rimFade * vAlpha * atten;
    float a = clamp(mix(baseA * 0.82, max(baseA * 0.82, 0.92), dirSeam * 0.78) * dirErode, 0.0, 0.92);
    if (a <= 0.008) discard;
    vec3 col = mix(pSec, pPri, clamp(paint * 0.75 + fres * 0.45, 0.0, 1.0));
    col = mix(pDeep * 0.86, col, smoothstep(0.08, 0.52, shellBody + dirSeam * 0.5));
    col = mix(col, pCore * 1.15, clamp(pow(fres, 2.0) * 0.88 + dirSeam * 1.18, 0.0, 1.0));
    vec3 preCol = vfxFogPremul(min(col * a * 1.10, vec3(1.48)), a, uFog, uFogD, vDist);
    gl_FragColor = vec4(preCol, a);
    return;
  }

  // Default pid == 0 (pure AdditiveBlending via alpha = 0.0 in VFX_PREMUL_BLEND!)
  float fresAdd = pow(max(0.0, 1.0 - vNdotV), 2.4);
  if (vMode > 0.5) {
    vec2 hexUv = vLocalN.xy * 7.2;
    vec4 hx = hexGrid(hexUv);
    float edgeLine = 1.0 - smoothstep(0.020, 0.075, hx.z);
    float cellGlow = smoothstep(0.08, 0.35, hx.z) * (0.28 + 0.72 * hx.w);

    float polarR = vUv.y;
    float impactHot = exp(-polarR * polarR * 12.0);
    float pulseFront = fract(uT * 1.45 - polarR * 1.35);
    float ripple = exp(-pow((pulseFront - 0.5) * 7.5, 2.0)) * 0.62;
    float outerRim = smoothstep(0.65, 0.90, polarR) * rimFade;

    float cellFill = cellGlow * (impactHot * 0.68 + ripple * 0.28 + fresAdd * 0.30);
    float val = (edgeLine * (0.82 + impactHot * 1.02 + ripple * 0.52 + outerRim * 0.62) + cellFill + impactHot * 0.48) * rimFade * vAlpha * atten;
    if (val <= 0.006) discard;

    vec3 col = mix(uCyan, uMagenta, clamp(outerRim * 0.88 + ripple * 0.45, 0.0, 1.0) * ch);
    col = mix(col, uCore, clamp(impactHot * 0.95 + edgeLine * (0.40 + 0.50 * impactHot), 0.0, 1.0));
    gl_FragColor = vec4(min(col * val, vec3(1.32)), 0.0);
    return;
  }

  // Sheer air-compression shell (whisper-thin grazing rim — lets Air Distortion carry the shock punch!)
  float band = fresAdd * 0.68 + exp(-pow((vUv.y - 0.74) * 9.0, 2.0)) * 0.24;
  float val = band * rimFade * vAlpha * atten;
  if (val <= 0.005) discard;
  vec3 col = mix(uCyan, uMagenta, clamp(fresAdd * 0.78, 0.0, 1.0) * ch);
  col = mix(col, uCore, clamp(pow(fresAdd, 2.2) * 0.85, 0.0, 1.0));
  gl_FragColor = vec4(min(col * val, vec3(1.08)), 0.0);
}`;

// ---- 2G. Anamorphic Lens Flares, Speed-Streaks & Stardust Glints
const STREAK_VS = /* glsl */`
attribute vec4 iPos;
attribute vec4 iVel;
attribute vec4 iState;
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
    float cs = cos(iState.y), sn = sin(iState.y);
    right = camRight * cs + camUp * sn;
    up    = -camRight * sn + camUp * cs;
    sc = vec2(iPos.w * iVel.w, iPos.w);
  } else if (iState.z < 1.5) {
    vec3 v = iVel.xyz;
    float spd = length(v);
    vec3 dir = spd > 0.05 ? v / spd : camUp;
    vec3 toCam = normalize(cameraPosition - iPos.xyz);
    right = cross(toCam, dir);
    float rl = length(right);
    right = rl > 1e-4 ? right / rl : camRight;
    up = dir;
    sc = vec2(iPos.w, iPos.w * clamp(2.4 + spd * 0.30 * iVel.w, 2.2, 11.0));
  } else {
    float cs = cos(iState.y), sn = sin(iState.y);
    right = camRight * cs + camUp * sn;
    up    = -camRight * sn + camUp * cs;
    sc = vec2(iPos.w * 1.1, iPos.w * 1.1);
  }

  vec3 wp = iPos.xyz + right * (position.x * sc.x * 2.0) + up * (position.y * sc.y * 2.0);
  vUv = position.xy * 2.0;
  vAlpha = iState.x;
  vMode = iState.z;
  vChroma = iState.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const STREAK_FS = /* glsl */`
uniform vec3 uCore, uCyan, uMagenta, uDeep;
uniform float uT, uFogD;
varying vec2 vUv;
varying float vAlpha, vMode, vChroma, vDist;
${WAVES_PAL_GLSL}

void main() {
  float atten = exp(-vDist * uFogD * 0.30);
  vec2 p = vUv;
  vec3 pCore, pPri, pSec, pDeep;
  float ch;
  float pid = unpackWavePal(vChroma, uCore, uCyan, uMagenta, uDeep, pCore, pPri, pSec, pDeep, ch);

  if (vMode < 0.5) {
    float horizBar = exp(-abs(p.y) * 34.0) * (1.0 - smoothstep(0.05, 1.0, abs(p.x)));
    float vertRay  = exp(-abs(p.x) * 26.0) * (1.0 - smoothstep(0.04, 0.85, abs(p.y))) * 0.45;
    float core = exp(-dot(vec2(p.x * 3.2, p.y * 1.8), vec2(p.x * 3.2, p.y * 1.8)) * 16.0);
    float val = (core * 1.25 + horizBar * 1.05 + vertRay) * vAlpha * atten;
    if (val <= 0.005) discard;
    vec3 col = mix(pPri, pSec, clamp(abs(p.x) * 0.82 * ch, 0.0, 1.0));
    col = mix(col, pCore, clamp(core * 1.15 + horizBar * 0.78, 0.0, 1.0));
    float aOut = pid > 0.5 ? clamp(val * 0.72, 0.0, 0.90) : 0.0;
    gl_FragColor = vec4(min(col * val, vec3(1.52)), aOut);
    return;
  }

  if (vMode < 1.5) {
    float xW = abs(p.x) / max(0.15, 1.0 - max(0.0, -p.y) * 0.78);
    if (xW >= 1.0 || abs(p.y) >= 1.0) discard;
    float head = exp(-((p.y - 0.35) * (p.y - 0.35) * 4.5 + xW * xW * 9.0));
    float body = (1.0 - smoothstep(0.10, 1.0, xW)) * smoothstep(-1.0, 0.42, p.y);
    float val = (head * 1.28 + body * 0.72) * vAlpha * atten;
    if (val <= 0.005) discard;
    vec3 col = mix(pPri, pSec, clamp((0.45 - p.y * 0.5) * ch, 0.0, 1.0));
    col = mix(col, pCore, clamp(head * 1.12, 0.0, 1.0));
    float aOut = pid > 0.5 ? clamp(val * 0.78, 0.0, 0.92) : 0.0;
    gl_FragColor = vec4(min(col * val, vec3(1.42)), aOut);
    return;
  }

  float d = abs(p.x) + abs(p.y);
  float crossG = exp(-abs(p.x) * 10.0 - abs(p.y) * 2.0) + exp(-abs(p.y) * 10.0 - abs(p.x) * 2.0);
  float shape = clamp((1.0 - smoothstep(0.20, 0.78, d)) + crossG * 0.55, 0.0, 1.0);
  float val = shape * vAlpha * atten;
  if (val <= 0.006) discard;
  vec3 col = mix(pPri, pSec, 0.48 * ch);
  col = mix(col, pCore, clamp(shape, 0.0, 1.0));
  float aOut = pid > 0.5 ? clamp(val * 0.82, 0.0, 0.92) : 0.0;
  gl_FragColor = vec4(min(col * val, vec3(1.38)), aOut);
}`;

// ---- 2H. Sculpted 3D Painted Crescent Slash-Arc (Master VFX Shader)
const CRESCENT_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world center, w: outer radius (m)
attribute vec4 iAxis;  // xyz: slash forward aim dir, w: roll angle (rad: 0=horizontal, PI/2=vertical)
attribute vec4 iGeom;  // x: chord width (m), y: arc sweep (rad), z: distortAmt, w: glowGain
attribute vec4 iState; // x: alpha, y: ageU (0..1), z: spinOffset (rad), w: packed chroma/palette

varying vec2 vUv;
varying vec3 vNorm, vView;
varying float vAlpha, vAge, vChroma, vDistort, vGlow, vDist;

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.02 || iGeom.x <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iAxis.xyz);
  vec3 upRef = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 r0 = normalize(cross(upRef, fwd));
  vec3 u0 = cross(fwd, r0);
  float cr = cos(iAxis.w), sr = sin(iAxis.w);
  // Slash plane spanned by (fwd, slashRight); slashUp is normal to the crescent plane
  vec3 slashRight = r0 * cr + u0 * sr;
  vec3 slashUp    = -r0 * sr + u0 * cr;

  float ang = position.x * iGeom.y + iState.z;
  float ca = cos(ang), sa = sin(ang);
  float rad = max(0.05, iPos.w + position.y * iGeom.x);
  vec3 radDir = fwd * ca + slashRight * sa;
  float tipArc = sin(clamp(uv.x, 0.0, 1.0) * 3.14159265);
  float wallLift = iGeom.w <= -1.5
    ? (position.z * iGeom.x * 2.35 + (uv.y - 0.32) * iGeom.x * 0.36 * tipArc)
    : (position.z * iGeom.x * 1.45);
  vec3 wp = iPos.xyz + radDir * rad + slashUp * wallLift;
  // Curved 3D blade normal tilts outward near the cutting edge so Fresnel catches every viewing angle
  vec3 wn = normalize(slashUp * 0.72 + radDir * (0.28 + 0.45 * uv.y));
  vec3 V = normalize(cameraPosition - wp);

  vUv = uv;
  vNorm = wn;
  vView = V;
  vAlpha = iState.x;
  vAge = iState.y;
  vChroma = iState.w;
  vDistort = iGeom.z;
  vGlow = iGeom.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const CRESCENT_FS = /* glsl */`
uniform vec3 uCore, uCyan, uMagenta, uDeep, uFog;
uniform float uT, uFogD;
varying vec2 vUv;
varying vec3 vNorm, vView;
varying float vAlpha, vAge, vChroma, vDistort, vGlow, vDist;
${WAVES_PAL_GLSL}
${VFX_NOISE_GLSL}
${VFX_DISSOLVE_GLSL}
${VFX_EDGE_GLSL}
${VFX_MASTER_SURFACE_GLSL}
${VFX_WATER_SURFACE_GLSL}

void main() {
  vec3 pCore, pPri, pSec, pDeep;
  float ch;
  float pid = unpackWavePal(vChroma, uCore, uCyan, uMagenta, uDeep, pCore, pPri, pSec, pDeep, ch);

  float u = vUv.x; // 0..1 along arc
  float v = vUv.y; // 0 = inner trailing wake, 1 = razor cutting lip
  if (vGlow <= -5.5) {
    float tipEnv = smoothstep(0.0, 0.16, u) * (1.0 - smoothstep(0.80, 1.0, u));
    float drawIn = smoothstep(0.0, 0.14, vAge);
    float sweepReveal = 1.0 - smoothstep(drawIn * 1.18 - 0.18, drawIn * 1.18 + 0.04, u);
    float dissolveU = smoothstep(0.16, 0.96, vAge);
    float quadSafe = smoothstep(0.02, 0.10, v) * (1.0 - smoothstep(0.92, 0.99, v))
      * smoothstep(0.015, 0.09, u) * (1.0 - smoothstep(0.91, 0.99, u));

    vec2 swUv = vec2(u * 2.8 - uT * 5.2, v * 3.2);
    vec2 swWarp = vec2(vfxFbm3(swUv) - 0.5, vfxFbm3(swUv + vec2(3.9, -2.5)) - 0.5);
    float brushFlow = vfxFbm3(vec2(u * 3.6 - uT * 6.2, v * 5.8 + u * 1.6) + swWarp * 0.95);
    float fineCombs = vfxFbm3(vec2(u * 6.4 - uT * 9.0, v * 12.0 + swWarp.y * 1.1));
    float vorCut    = vfxVoronoi(vec2(u * 5.2 - uT * 4.2, v * 4.4) + swWarp * 0.85);
    float vorStrand = vfxVoronoi(vec2(u * 4.4 - uT * 5.8, v * 7.2 + swWarp.y * 1.35));
    float vorFine   = vfxVoronoi(vec2(u * 8.2 - uT * 8.4, v * 10.8 - swWarp.x * 1.0));
    float braidSlash = 0.5 + 0.5 * sin((v * 2.8 + swWarp.y * 0.85 + u * 2.2) * 6.2831853);
    vec3 periwinkle = vec3(0.58, 0.54, 1.24);
    float dirCoord  = clamp(u * 0.60 + v * 0.40, 0.0, 1.0);
    float cNoise    = clamp(brushFlow * 0.42 + vorStrand * 0.38 + vorFine * 0.20, 0.0, 1.0);

    if (vGlow > -6.5) {
      // 'waterMist' (-6): carved billowing translucent ocean-periwinkle fluid water strands
      float dMist = abs(v - 0.48) * 2.0 + (brushFlow - 0.5) * 0.92 + (fineCombs - 0.5) * 0.36 + (braidSlash - 0.5) * 0.28;
      float mistProfile = (1.0 - smoothstep(0.18, 0.88, dMist)) * tipEnv * sweepReveal;
      float tear = vorStrand * 0.46 + vorFine * 0.24 + (fineCombs * 0.62 + braidSlash * 0.38) * 0.30;
      float holeThr = 0.29 + dissolveU * 0.32;
      float holeCut = smoothstep(holeThr, holeThr + 0.055, tear);
      float holeRim = smoothstep(holeThr - 0.015, holeThr + 0.032, tear)
                    * (1.0 - smoothstep(holeThr + 0.032, holeThr + 0.11, tear));
      float erode = vfxDirErode(mistProfile, dirCoord, cNoise, dissolveU, 0.48, 0.88);
      float body = smoothstep(0.14, 0.44, mistProfile * (0.58 + 0.58 * brushFlow + 0.18 * braidSlash)) * holeCut * erode * quadSafe;
      if (max(body, holeRim * erode * mistProfile * quadSafe) <= 0.006) discard;
      float wHeat = clamp(v * 0.48 + brushFlow * 0.32 + fineCombs * 0.24, 0.0, 1.0);
      vec3 col = mix(pSec * 1.08, pPri * 1.12, smoothstep(0.22, 0.60, wHeat));
      col = mix(col, mix(periwinkle, pCore, 0.52), clamp(smoothstep(0.54, 0.86, wHeat) * 0.68 + holeRim * 0.65, 0.0, 0.90));
      float al = clamp((body * 0.72 + holeRim * erode * mistProfile * quadSafe * 0.28) * vAlpha, 0.0, 0.82);
      gl_FragColor = vec4(vfxFogPremul(min(col, vec3(1.42)) * al, al, uFog, uFogD, vDist), al);
      return;
    }

    if (vGlow > -7.5) {
      // 'waterBody' (-7): curved 3D translucent marine-ocean liquid core blade w/ wake-side strand slots
      float wakeFade = smoothstep(0.08 + (1.0 - brushFlow) * 0.44, 0.86, v);
      float razorEdge = exp(-pow(max(1e-4, abs(v - 0.84) * 11.5), 2.0)) * (0.82 + 0.18 * fineCombs);
      float wakeSlot = smoothstep(0.28 + dissolveU * 0.24, 0.34 + dissolveU * 0.24,
        vorStrand * 0.54 + fineCombs * 0.46 + smoothstep(0.68, 0.90, v) * 0.38);
      float bodyMask = clamp((wakeFade * (0.50 + 0.50 * fineCombs) * wakeSlot + razorEdge * 0.96) * tipEnv * sweepReveal * quadSafe, 0.0, 1.0);
      if (bodyMask <= 0.008) discard;
      vec2 flowUv = vec2(u * 4.4 - uT * 5.2, v * 5.6 + u * 1.4);
      vec2 foamUv = vec2(u * 5.8 - uT * 3.1, v * 7.2 - uT * 0.9);
      float waveCurl = smoothstep(0.66, 0.92, v) * (0.60 + 0.40 * fineCombs);
      float foamBias = clamp(razorEdge * 1.06 + waveCurl * 0.38 + (1.0 - smoothstep(0.14, 0.40, v)) * 0.16, 0.0, 0.92);
      vec4 surf = vfxUnrealWaterSurface(
        flowUv, foamUv, vNorm, vView,
        bodyMask, dirCoord, dissolveU, foamBias,
        clamp(vAlpha * 1.12, 0.0, 1.0), 0.98, pCore, pPri, pSec, pDeep
      );
      if (surf.a <= 0.006) discard;
      surf.rgb = vfxFogPremul(surf.rgb, surf.a, uFog, uFogD, vDist);
      gl_FragColor = surf;
      return;
    }

    if (vGlow > -8.5) {
      // 'waterSheen' (-8): carved braided multi-strand Ocean-Periwinkle liquid ribbons w/ glowing meniscus
      float waveUndul = 0.06 * sin(u * 9.0 - uT * 6.5 + swWarp.x * 2.5);
      float dBand = abs(v - 0.62 + waveUndul) * 2.25 + (brushFlow - 0.5) * 0.85 + (braidSlash - 0.5) * 0.30;
      float sheenProf = (1.0 - smoothstep(0.16, 0.86, dBand)) * tipEnv * sweepReveal;
      float tear = vorStrand * 0.48 + vorFine * 0.22 + (fineCombs * 0.58 + braidSlash * 0.42) * 0.30;
      float holeThr = 0.31 + dissolveU * 0.32;
      float holeCut = smoothstep(holeThr, holeThr + 0.052, tear);
      float holeRim = smoothstep(holeThr - 0.015, holeThr + 0.032, tear)
                    * (1.0 - smoothstep(holeThr + 0.032, holeThr + 0.105, tear));
      float erode = vfxDirErode(sheenProf, dirCoord, cNoise, dissolveU, 0.50, 0.90);
      float seam = vfxDirErodeSeam(sheenProf, dirCoord, cNoise, dissolveU, 0.50, 0.90);
      float body = smoothstep(0.16, 0.46, sheenProf * (0.56 + 0.56 * fineCombs + 0.20 * braidSlash)) * holeCut * erode * quadSafe;
      if (max(body, holeRim * erode * sheenProf * quadSafe) <= 0.006) discard;
      float glowMix = clamp(fineCombs * 0.52 + brushFlow * 0.32 + braidSlash * 0.16 + v * 0.20, 0.0, 1.0);
      vec3 col = mix(pPri * 1.12, periwinkle, smoothstep(0.24, 0.66, glowMix));
      col = mix(col, pCore, clamp(max(max(seam * 0.72, holeRim * 0.78), smoothstep(0.72, 0.94, glowMix) * 0.68), 0.0, 0.92));
      float al = clamp((body + holeRim * erode * sheenProf * quadSafe * 0.34) * vAlpha * 0.88, 0.0, 0.90);
      gl_FragColor = vec4(vfxFogPremul(min(col, vec3(1.46)) * al, al, uFog, uFogD, vDist), al);
      return;
    }

    // 'waterRing' (-9): razor-thin smooth pearlescent white-blue luminous crest arc + smooth elongated oval glints (ref f000.png)
    float crestPos = 0.76 + 0.025 * sin(u * 8.0 - uT * 7.5 + brushFlow * 1.8) + (swWarp.y * 0.04);
    float dLine = abs(v - crestPos);
    float ringGlow = (1.0 - smoothstep(0.024, 0.072, dLine)) * tipEnv * sweepReveal * quadSafe;
    float ringCore = (1.0 - smoothstep(0.008, 0.030, dLine)) * tipEnv * sweepReveal * quadSafe;
    float ovalGlint = exp(-pow(max(1e-4, abs(fract(u * 4.2 - uT * 1.6) - 0.5) * 3.8), 2.0))
      * exp(-pow(max(1e-4, dLine * 22.0), 2.0)) * tipEnv * sweepReveal * quadSafe;
    float erode = vfxDirErode(ringGlow, dirCoord, cNoise, dissolveU, 0.50, 0.90);
    float al = clamp(max(ringGlow * 0.86, ovalGlint * 0.96) * erode * vAlpha, 0.0, 0.96);
    if (al <= 0.006) discard;
    vec3 col = mix(periwinkle, pCore * 1.06, clamp(ringCore * 0.92 + ovalGlint * 0.95, 0.0, 1.0));
    gl_FragColor = vec4(vfxFogPremul(min(col, vec3(1.50)) * al, al, uFog, uFogD, vDist), al);
    return;
  }
  if (vGlow <= -1.5) {
    float tipEnv = smoothstep(0.0, 0.14, u) * (1.0 - smoothstep(0.82, 1.0, u));
    float drawIn = smoothstep(0.0, 0.15, vAge);
    float sweepReveal = 1.0 - smoothstep(drawIn * 1.18 - 0.18, drawIn * 1.18 + 0.04, u);
    float dissolveU = smoothstep(0.16, 0.96, vAge);
    float quadSafe = smoothstep(0.02, 0.10, v) * (1.0 - smoothstep(0.90, 0.98, v));

    vec2 swUv = vec2(u * 3.0 - uT * 5.6, v * 3.4);
    vec2 swWarp = vec2(vfxFbm3(swUv) - 0.5, vfxFbm3(swUv + vec2(4.1, -2.7)) - 0.5);
    float brushFlow  = vfxFbm3(vec2(u * 4.2 - uT * 7.2, v * 5.6) + swWarp * 0.88);
    float fineStreak = vfxFbm3(vec2(u * 7.4 - uT * 10.4, v * 10.8 + swWarp.y * 1.35));
    float vor        = vfxVoronoi(vec2(u * 5.0 - uT * 3.4, v * 3.8) + swWarp * 0.72);
    float vorArc     = vfxVoronoi(vec2(u * 6.8 - uT * 5.4, v * 3.2) + swWarp * 1.05);
    float vorFine    = vfxVoronoi(vec2(u * 12.5 - uT * 8.6, v * 5.0) - swWarp * 0.85);
    float jag        = sin(u * 19.0 - uT * 9.0 + brushFlow * 5.0) * 0.14;

    if (vGlow > -2.5) {
      // 'mist': outer pale icy-smoke veil + crisp frame-1 cutouts + thin dark-navy ink whip accent
      float vDistSmoke = abs(v - 0.50) * 2.0 + (brushFlow - 0.5) * 1.15 + (fineStreak - 0.5) * 0.45 + jag;
      float smokeBody = (1.0 - smoothstep(0.24, 0.88, vDistSmoke)) * tipEnv * sweepReveal;
      float holeCut = smoothstep(0.42 + dissolveU * 0.28, 0.49 + dissolveU * 0.28, vorArc * 0.60 + brushFlow * 0.40);
      float smokeNoise = clamp(brushFlow * 0.44 + smoothstep(0.14, 0.68, vor) * 0.56, 0.0, 1.0);
      float erode = vfxDirErode(smokeBody, clamp(u * 0.54 + (1.0 - v) * 0.46, 0.0, 1.0), smokeNoise, dissolveU, 0.48, 0.80);
      float celMask = smoothstep(0.28, 0.38, smokeBody * (0.64 + 0.58 * brushFlow)) * holeCut * erode * quadSafe;
      float inkWhip = exp(-pow((v - 0.80 + (brushFlow - 0.5) * 0.12) * 15.0, 2.0)) * smoothstep(0.32, 0.64, fineStreak) * tipEnv * sweepReveal * erode * quadSafe;
      vec3 col = mix(vec3(0.56, 0.70, 0.86), vec3(0.88, 0.94, 1.00), smoothstep(0.28, 0.66, brushFlow * 0.6 + (1.0 - v) * 0.45));
      col = mix(col, vec3(0.03, 0.08, 0.24), clamp(inkWhip * 0.96, 0.0, 0.94));
      float al = clamp(max(celMask * 0.68, inkWhip * 0.86) * vAlpha, 0.0, 0.86);
      if (al <= 0.006) discard;
      gl_FragColor = vec4(vfxFogPremul(col * al, al, uFog, uFogD, vDist), al);
      return;
    }

    if (vGlow > -3.5) {
      // 'glow': broad electric-cyan & blazing ice-white cel-carved core swirl w/ frame-1 cutouts
      float edgeJitter = (brushFlow - 0.5) * 1.20 + (fineStreak - 0.5) * 0.52 + jag;
      float bandProfile = (1.0 - smoothstep(0.24, 0.88, abs(v - 0.50) * 2.0 + edgeJitter)) * tipEnv * sweepReveal;
      float holeCut = smoothstep(0.36 + dissolveU * 0.32, 0.43 + dissolveU * 0.32, vorArc * 0.62 + brushFlow * 0.38);
      float erode = vfxDirErode(bandProfile, clamp(u * 0.56 + (1.0 - v) * 0.44, 0.0, 1.0), clamp(brushFlow * 0.45 + vor * 0.55, 0.0, 1.0), dissolveU, 0.52, 0.88);
      float body = smoothstep(0.26, 0.36, bandProfile * (0.68 + 0.58 * brushFlow)) * holeCut * erode * quadSafe;
      if (body <= 0.006) discard;
      float heat = clamp((1.0 - v) * 0.68 + brushFlow * 0.34 + fineStreak * 0.20, 0.0, 1.0);
      vec3 col = mix(vec3(0.04, 0.32, 1.02), vec3(0.06, 0.88, 1.36), smoothstep(0.24, 0.42, heat));
      col = mix(col, vec3(1.18, 1.40, 1.48), smoothstep(0.56, 0.74, heat));
      col = mix(col, vec3(0.03, 0.22, 0.82), smoothstep(0.76, 0.92, v) * 0.75);
      float al = clamp(body * vAlpha * 0.94, 0.0, 0.96);
      gl_FragColor = vec4(vfxFogPremul(min(col, vec3(1.48)) * al, al, uFog, uFogD, vDist), al);
      return;
    }

    if (vGlow > -4.5) {
      // 'cobalt': bold foreground deep royal-cobalt brushstroke ribbon with crisp negative-space cel cutouts
      float edgeJitter = (brushFlow - 0.5) * 1.38 + (fineStreak - 0.5) * 0.65 + jag * 1.15;
      float cobaltProfile = (1.0 - smoothstep(0.18, 0.86, abs(v - 0.54) * 2.1 + edgeJitter)) * tipEnv * sweepReveal;
      float bite = vorArc * 0.66 + brushFlow * 0.34;
      float holeCut = smoothstep(0.46 + dissolveU * 0.30, 0.52 + dissolveU * 0.30, bite);
      float cutRim = smoothstep(0.44 + dissolveU * 0.30, 0.52 + dissolveU * 0.30, bite) * (1.0 - smoothstep(0.52 + dissolveU * 0.30, 0.62 + dissolveU * 0.30, bite));
      float dCoord = clamp(u * 0.56 + (1.0 - v) * 0.44, 0.0, 1.0);
      float cNoise = clamp(brushFlow * 0.44 + vor * 0.56, 0.0, 1.0);
      float erode = vfxDirErode(cobaltProfile, dCoord, cNoise, dissolveU, 0.52, 0.90);
      float seam = vfxDirErodeSeam(cobaltProfile, dCoord, cNoise, dissolveU, 0.52, 0.90);
      float body = smoothstep(0.26, 0.35, cobaltProfile * (0.64 + 0.64 * brushFlow)) * holeCut * erode * quadSafe;
      if (body <= 0.006) discard;
      vec3 col = mix(vec3(0.015, 0.055, 0.34), vec3(0.045, 0.22, 0.78), smoothstep(0.40, 0.68, fineStreak * 0.52 + brushFlow * 0.48 + vorFine * 0.16));
      col = mix(col, vec3(0.10, 0.62, 1.24), clamp(max(cutRim * 0.75, seam * 0.65), 0.0, 0.80));
      float al = clamp(body * vAlpha * 0.96, 0.0, 0.96);
      gl_FragColor = vec4(vfxFogPremul(col * al, al, uFog, uFogD, vDist), al);
      return;
    }

    // 'whip': crisp inner ice-white & electric-cyan accent tongues
    float whipBand = (1.0 - smoothstep(0.18, 0.78, abs(v - 0.34) * 2.6 + (brushFlow - 0.5) * 0.95 + jag * 0.8)) * tipEnv * sweepReveal;
    float erode = vfxDirErode(whipBand, clamp(u * 0.58 + v * 0.42, 0.0, 1.0), clamp(fineStreak * 0.5 + vorFine * 0.5, 0.0, 1.0), dissolveU, 0.52, 0.90);
    float body = smoothstep(0.28, 0.38, whipBand * (0.68 + 0.58 * fineStreak)) * erode * quadSafe;
    if (body <= 0.006) discard;
    vec3 col = mix(vec3(0.10, 0.88, 1.36), vec3(1.18, 1.42, 1.50), smoothstep(0.32, 0.64, whipBand));
    float al = clamp(body * vAlpha * 0.94, 0.0, 0.94);
    gl_FragColor = vec4(vfxFogPremul(min(col, vec3(1.48)) * al, al, uFog, uFogD, vDist), al);
    return;
  }

  float tipMask = smoothstep(0.0, 0.22, u) * (1.0 - smoothstep(0.76, 1.0, u));
  // Rapid slash draw-in sweep over first 14% of life so the crescent cuts cleanly across the air
  float drawIn = smoothstep(0.0, 0.14, vAge);
  float sweepReveal = 1.0 - smoothstep(drawIn * 1.18 - 0.18, drawIn * 1.18 + 0.04, u);

  // Sweeping anisotropic anime brush-stroke wisps tearing off the inner trailing wake!
  float trailStreaks = vfxFbm3(vec2(u * 2.6 - uT * 5.2, v * 9.5 + u * 2.2));
  float fineCombs    = vfxFbm3(vec2(u * 5.4 - uT * 8.0, v * 16.0));
  // Outer razor cutting lip stays continuous & sharp; inner 75% breaks into feathered curved brush tails!
  float wakeFade = smoothstep(0.04 + (1.0 - trailStreaks) * 0.56, 0.88, v);
  float razorEdge = exp(-pow((v - 0.88) * 12.5, 2.0)) * (0.82 + 0.18 * fineCombs);
  float outerClip = 1.0 - smoothstep(0.92, 1.0, v);
  float shapeMask = clamp((wakeFade * (0.42 + 0.58 * fineCombs) * outerClip + razorEdge * 0.92) * tipMask * sweepReveal, 0.0, 1.0);
  if (shapeMask <= 0.008) discard;

  float dissolveU = smoothstep(0.14, 0.96, vAge);
  float dirCoord = clamp(u * 0.62 + v * 0.38, 0.0, 1.0);
  if (vGlow < 0.0) {
    float backNoise = clamp(trailStreaks * 0.65 + fineCombs * 0.35, 0.0, 1.0);
    float backErode = vfxDirErode(shapeMask, dirCoord, backNoise, dissolveU, 0.56, 0.84);
    float darkA = clamp(shapeMask * backErode * vAlpha * 0.86, 0.0, 0.90);
    if (darkA <= 0.006) discard;
    vec3 darkCol = pDeep * (0.28 + 0.38 * trailStreaks);
    darkCol = vfxFogPremul(darkCol * darkA, darkA, uFog, uFogD, vDist);
    gl_FragColor = vec4(darkCol, darkA);
    return;
  }
  if (pid > 2.5 && pid < 3.5) {
    // Demon Slayer × Houdini 3D Water Slash: deep cobalt-indigo ocean body + backlit azure + Masked whitewater foam lip!
    vec2 flowUv = vec2(u * 4.4 - uT * 5.2, v * 5.6 + u * 1.4);
    vec2 foamUv = vec2(u * 5.8 - uT * 3.1, v * 7.2 - uT * 0.9);
    float bodyMask = clamp(max(shapeMask, pow(max(1e-4, shapeMask), 0.56) * (0.72 + 0.28 * v)), 0.0, 1.0);
    float waveCurl = smoothstep(0.68, 0.94, v) * (0.60 + 0.40 * fineCombs);
    float foamBias = clamp(razorEdge * 1.08 + waveCurl * 0.36 + (1.0 - smoothstep(0.14, 0.40, v)) * 0.16, 0.0, 0.92);
    vec4 surf = vfxUnrealWaterSurface(
      flowUv, foamUv, vNorm, vView,
      bodyMask, dirCoord, dissolveU, foamBias,
      clamp(vAlpha * 1.18, 0.0, 1.0), vGlow * 0.92, pCore, pPri, pSec, pDeep
    );
    if (surf.a <= 0.006) discard;
    surf.rgb = vfxFogPremul(surf.rgb, surf.a, uFog, uFogD, vDist);
    gl_FragColor = surf;
    return;
  }
  float coreHeat = clamp(razorEdge * 1.05 + smoothstep(0.58, 0.90, v) * trailStreaks * 0.45, 0.0, 1.0);
  float fres = vfxFresnel(vNorm, vView, 2.0) * 0.30;

  vec4 surf = vfxMasterSurfaceDual(
    vec2(u, v), shapeMask, coreHeat, dirCoord, 0.54, 0.82, uT,
    vec2(-6.4, -0.9), vec2(2.8, 7.2),
    vec2(-1.7, 1.35), vec2(3.6, 5.4),
    vDistort, dissolveU, vAlpha, vGlow, 0.50, fres,
    pCore, pPri, pSec, pDeep
  );
  if (surf.a <= 0.006) discard;
  surf.rgb = vfxFogPremul(surf.rgb, surf.a, uFog, uFogD, vDist);
  gl_FragColor = surf;
}`;

// ---- 2I. Sculpted 3D Painted Helical Vortex / Spiral (Master VFX Shader)
const SPIRAL_VS = /* glsl */`
attribute vec4 iPos;   // xyz: root world pos, w: height/length (m)
attribute vec4 iAxis;  // xyz: unit axis dir, w: band half-width (m)
attribute vec4 iGeom;  // x: base radius (m), y: crown radius (m), z: helical turns, w: distortAmt
attribute vec4 iState; // x: alpha, y: ageU (0..1), z: spin (rad), w: packed chroma/palette

varying vec2 vUv;
varying vec3 vNorm, vView;
varying float vAlpha, vAge, vChroma, vDistort, vDist;

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.04) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iAxis.xyz);
  vec3 upRef = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upRef, fwd));
  vec3 up = cross(fwd, right);

  float phase = position.x;
  float across = position.y; // -1..+1 pre-tapered to 0 at both ends
  float v = position.z;      // 0..1 along vortex height

  float rad = mix(iGeom.x, iGeom.y, pow(clamp(v, 0.0, 1.0), 0.85));
  float ang = phase + v * iGeom.z * 6.2831853 + iState.z;
  float ca = cos(ang), sa = sin(ang);
  vec3 radDir = right * ca + up * sa;
  vec3 tanDir = -right * sa + up * ca;
  // Ribbon lies smoothly tangent to the flared vortex cone with gentle axial pitch
  vec3 spanDir = normalize(fwd * 0.78 + radDir * 0.42 + tanDir * 0.22);
  vec3 wp = iPos.xyz + fwd * (v * iPos.w) + radDir * rad + spanDir * (across * iAxis.w);
  vec3 wn = normalize(radDir * 0.86 - fwd * 0.34);
  vec3 V = normalize(cameraPosition - wp);

  vUv = uv;
  vNorm = wn;
  vView = V;
  vAlpha = iState.x;
  vAge = iState.y;
  vChroma = iState.w;
  vDistort = iGeom.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SPIRAL_FS = /* glsl */`
uniform vec3 uCore, uCyan, uMagenta, uDeep, uFog;
uniform float uT, uFogD;
varying vec2 vUv;
varying vec3 vNorm, vView;
varying float vAlpha, vAge, vChroma, vDistort, vDist;
${WAVES_PAL_GLSL}
${VFX_NOISE_GLSL}
${VFX_DISSOLVE_GLSL}
${VFX_EDGE_GLSL}
${VFX_MASTER_SURFACE_GLSL}
${VFX_WATER_SURFACE_GLSL}

void main() {
  vec3 pCore, pPri, pSec, pDeep;
  float ch;
  float pid = unpackWavePal(vChroma, uCore, uCyan, uMagenta, uDeep, pCore, pPri, pSec, pDeep, ch);

  float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
  float ends = smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y));
  // Silky anisotropic wind/energy wisps streaking smoothly along the helical ribbon (ZERO solid plastic tape!)
  float flowStreak = vfxFbm3(vec2(vUv.x * 5.5, vUv.y * 2.6 - uT * 4.4));
  float fineSilk   = vfxFbm3(vec2(vUv.x * 9.0 + 2.3, vUv.y * 4.2 - uT * 6.8));
  float softBand = pow(max(1e-4, across), 1.45) * smoothstep(0.16, 0.78, across * 0.78 + flowStreak * 0.56);
  float filament = exp(-pow((vUv.x - 0.5 + (flowStreak - 0.5) * 0.22) * 7.2, 2.0)) * (0.45 + 0.55 * fineSilk);
  float shapeMask = clamp((softBand * 0.62 + filament * 0.55) * ends, 0.0, 1.0);
  if (shapeMask <= 0.008) discard;

  float dissolveU = smoothstep(0.14, 0.96, vAge);
  float dirCoord = clamp(vUv.y * 0.68 + across * 0.32, 0.0, 1.0);
  if (pid > 2.5 && pid < 3.5) {
    // 3D Helical Luminous Ocean-Periwinkle Water Vortex: carved multi-strand fluid wisps (ZERO comic dark borders!)
    float vorS1 = vfxVoronoi(vec2(vUv.x * 6.2 + uT * 1.2, vUv.y * 5.2 - uT * 5.4));
    float vorS2 = vfxVoronoi(vec2(vUv.x * 10.4 - uT * 0.9, vUv.y * 8.6 - uT * 7.8));
    float holeField = vorS1 * 0.50 + vorS2 * 0.22 + (fineSilk * 0.62 + flowStreak * 0.38) * 0.28;
    float holeCut = smoothstep(0.30 + dissolveU * 0.30, 0.355 + dissolveU * 0.30, holeField);
    float spirMask = clamp(shapeMask * holeCut, 0.0, 1.0);
    if (spirMask <= 0.008) discard;
    vec2 flowUv = vec2(vUv.x * 4.2 + uT * 0.8, vUv.y * 5.2 - uT * 5.6);
    vec2 foamUv = vec2(vUv.x * 6.0 - uT * 1.2, vUv.y * 6.8 - uT * 3.4);
    float foamBias = clamp(filament * 1.05 + smoothstep(0.68, 0.94, across) * 0.45 + (1.0 - smoothstep(0.05, 0.30, vUv.y)) * 0.35, 0.0, 1.0);
    vec4 surf = vfxUnrealWaterSurface(
      flowUv, foamUv, vNorm, vView,
      spirMask, dirCoord, dissolveU, foamBias,
      vAlpha * 0.95, 1.04, pCore, pPri, pSec, pDeep
    );
    if (surf.a <= 0.006) discard;
    surf.rgb = vfxFogPremul(surf.rgb, surf.a, uFog, uFogD, vDist);
    gl_FragColor = surf;
    return;
  }

  float coreHeat = clamp(filament * 0.88 + softBand * 0.28 + (1.0 - vUv.y) * 0.16, 0.0, 1.0);
  float fres = vfxFresnel(vNorm, vView, 1.8) * 0.36;

  vec4 surf = vfxMasterSurfaceDual(
    vUv, shapeMask, coreHeat, dirCoord, 0.52, 0.78, uT,
    vec2(0.45, -6.6), vec2(5.2, 2.8),
    vec2(-1.35, -2.1), vec2(6.4, 3.8),
    vDistort, dissolveU, vAlpha * 0.78, 1.0, 0.44, fres,
    pCore, pPri, pSec, pDeep
  );
  if (surf.a <= 0.006) discard;
  surf.rgb = vfxFogPremul(surf.rgb, surf.a, uFog, uFogD, vDist);
  gl_FragColor = surf;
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
  maxCurtains = 24,
  maxArcs = 36,
  maxGroundWaves = 6,
  maxBeams = 8,
  maxDomes = 10,
  maxStreaks = 240,
  maxCrescents = 44,
  maxSpirals = 12,
} = {}) {
  const rng = mulberry32(seed);
  const rand = (a, b) => a + (b - a) * rng();

  const object = new THREE.Group();
  object.name = 'vfx-anime-waves';

  // Offscreen RGBA8 split-sign Air-Density Distortion target (universal on 100% of mobile GPUs, 0 draws idle!)
  const distortScene = new THREE.Scene();
  distortScene.name = 'vfx-anime-waves-distort';
  const distortRT = new THREE.WebGLRenderTarget(512, 512, {
    type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  });
  // Pure One+One additive accumulation across all 4 channels (never multiplies RGB by alpha!)
  const DISTORT_BLEND = {
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
  };
  let distortionEnabled = true;

  let sampleHeight = heightAt;
  const fogCol = new THREE.Color(fog?.colour ?? 0x09132c);

  const uT = { value: 0 };
  const uFogD = { value: fog?.density ?? 0.008 };
  const uFog = { value: new THREE.Vector3(fogCol.r, fogCol.g, fogCol.b) };
  const uCore = { value: new THREE.Vector3(...(palette.core || DEFAULT_PALETTE.core)) };
  const uCyan = { value: new THREE.Vector3(...(palette.cyan || DEFAULT_PALETTE.cyan)) };
  const uMagenta = { value: new THREE.Vector3(...(palette.magenta || DEFAULT_PALETTE.magenta)) };
  const uDeep = { value: new THREE.Vector3(...(palette.deep || DEFAULT_PALETTE.deep)) };
  const uDistortGain = { value: 1.0 };

  // ---- Layer 1: Sculpted 3D Curved Misty Mach Cloud-Rings & Razor Gate Discs
  const ringBase = buildFluidRingGeo(72);
  const rGeo = new THREE.InstancedBufferGeometry();
  rGeo.index = ringBase.index;
  rGeo.setAttribute('position', ringBase.attributes.position);
  rGeo.setAttribute('normal', ringBase.attributes.normal);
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

  const ringDistortMesh = new THREE.Mesh(
    rGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT, uDistortGain },
      vertexShader: RING_DISTORT_VS,
      fragmentShader: RING_DISTORT_FS,
      ...DISTORT_BLEND,
    }),
  );
  ringDistortMesh.frustumCulled = false;
  ringDistortMesh.visible = false;
  distortScene.add(ringDistortMesh);

  // ---- Layer 2: Wide Silky Volumetric Fluid Plasma-Wind Curtains (NO SPAGHETTI!)
  const curBase = buildCurtainGeo(48, 14);
  const cGeo = new THREE.InstancedBufferGeometry();
  cGeo.index = curBase.index;
  cGeo.setAttribute('position', curBase.attributes.position);
  cGeo.setAttribute('uv', curBase.attributes.uv);
  const cPosArr = new Float32Array(maxCurtains * 4);
  const cAxisArr = new Float32Array(maxCurtains * 4);
  const cStArr = new Float32Array(maxCurtains * 4);
  const cStyArr = new Float32Array(maxCurtains * 4);
  const attrCPos = new THREE.InstancedBufferAttribute(cPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrCAxis = new THREE.InstancedBufferAttribute(cAxisArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrCSt = new THREE.InstancedBufferAttribute(cStArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrCSty = new THREE.InstancedBufferAttribute(cStyArr, 4).setUsage(THREE.DynamicDrawUsage);
  cGeo.setAttribute('iPos', attrCPos);
  cGeo.setAttribute('iAxis', attrCAxis);
  cGeo.setAttribute('iState', attrCSt);
  cGeo.setAttribute('iStyle', attrCSty);
  cGeo.instanceCount = 0;

  const curtainMesh = new THREE.Mesh(
    cGeo,
    new THREE.ShaderMaterial({
      uniforms: { uCore, uCyan, uMagenta, uDeep, uFogD, uT },
      vertexShader: CURTAIN_VS,
      fragmentShader: CURTAIN_FS,
      side: THREE.DoubleSide,
      ...VFX_PREMUL_BLEND,
    }),
  );
  curtainMesh.frustumCulled = false;
  curtainMesh.renderOrder = 5;
  curtainMesh.visible = false;

  // ---- Layer 3: Organic Multi-Frequency Sinuous Electric Plasma Tendrils
  const arcBase = buildArcGeo(40);
  const aGeo = new THREE.InstancedBufferGeometry();
  aGeo.index = arcBase.index;
  aGeo.setAttribute('position', arcBase.attributes.position);
  aGeo.setAttribute('uv', arcBase.attributes.uv);
  const aPosArr = new Float32Array(maxArcs * 4);
  const aAxisArr = new Float32Array(maxArcs * 4);
  const aStArr = new Float32Array(maxArcs * 4);
  const aStyArr = new Float32Array(maxArcs * 4);
  const attrAPos = new THREE.InstancedBufferAttribute(aPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrAAxis = new THREE.InstancedBufferAttribute(aAxisArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrASt = new THREE.InstancedBufferAttribute(aStArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrASty = new THREE.InstancedBufferAttribute(aStyArr, 4).setUsage(THREE.DynamicDrawUsage);
  aGeo.setAttribute('iPos', attrAPos);
  aGeo.setAttribute('iAxis', attrAAxis);
  aGeo.setAttribute('iState', attrASt);
  aGeo.setAttribute('iStyle', attrASty);
  aGeo.instanceCount = 0;

  const arcMesh = new THREE.Mesh(
    aGeo,
    new THREE.ShaderMaterial({
      uniforms: { uCore, uCyan, uMagenta, uFogD, uT },
      vertexShader: ARC_VS,
      fragmentShader: ARC_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  arcMesh.frustumCulled = false;
  arcMesh.renderOrder = 7;
  arcMesh.visible = false;

  // ---- Layer 4: Sculpted 3D Curved Terrain-Conforming Ground Shockwave Pool + Air Distortion Wake!
  const GW_SEG = 48;
  const groundSlots = [];
  for (let s = 0; s < maxGroundWaves; s++) {
    const geo = new THREE.PlaneGeometry(2, 2, GW_SEG, GW_SEG);
    geo.rotateX(-Math.PI * 0.5);
    const uAge = { value: 0 };
    const uAlpha = { value: 0 };
    const uMode = { value: 0 };
    const uChroma = { value: 0.7 };
    const uSeed = { value: 0 };
    const uCrestH = { value: 0.85 };
    const uRadius = { value: 5.5 };
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uCore, uCyan, uMagenta, uDeep, uFog, uFogD, uT,
        uAge, uAlpha, uMode, uChroma, uSeed, uCrestH, uRadius,
      },
      vertexShader: GROUND_WAVE_VS,
      fragmentShader: GROUND_WAVE_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    mesh.visible = false;
    object.add(mesh);

    const distortMat = new THREE.ShaderMaterial({
      uniforms: { uT, uAge, uAlpha, uMode, uSeed, uCrestH, uRadius, uDistortGain },
      vertexShader: GROUND_DISTORT_VS,
      fragmentShader: GROUND_DISTORT_FS,
      ...DISTORT_BLEND,
    });
    const distortMesh = new THREE.Mesh(geo, distortMat);
    distortMesh.frustumCulled = false;
    distortMesh.visible = false;
    distortScene.add(distortMesh);

    groundSlots.push({ mesh, distortMesh, geo, mat, distortMat, active: null });
  }

  // ---- Layer 5: Sleek Rounded-Head Crystalline Plasma Beam
  const beamBase = buildBeamGeo(28, 12);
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
      uniforms: { uCore, uCyan, uMagenta, uDeep, uFogD, uT },
      vertexShader: BEAM_VS,
      fragmentShader: BEAM_FS,
      side: THREE.DoubleSide,
      ...VFX_PREMUL_BLEND,
    }),
  );
  beamMesh.frustumCulled = false;
  beamMesh.renderOrder = 6;
  beamMesh.visible = false;

  // ---- Layer 6: 3D Compression Shock Dome & Honeycomb Hex Deflection Barrier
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
      uniforms: { uCore, uCyan, uMagenta, uDeep, uFog, uFogD, uT },
      vertexShader: DOME_VS,
      fragmentShader: DOME_FS,
      side: THREE.DoubleSide,
      ...VFX_PREMUL_BLEND,
    }),
  );
  domeMesh.frustumCulled = false;
  domeMesh.renderOrder = 5;
  domeMesh.visible = false;

  const domeDistortMesh = new THREE.Mesh(
    dmGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT, uDistortGain },
      vertexShader: DOME_DISTORT_VS,
      fragmentShader: DOME_DISTORT_FS,
      ...DISTORT_BLEND,
    }),
  );
  domeDistortMesh.frustumCulled = false;
  domeDistortMesh.visible = false;
  distortScene.add(domeDistortMesh);

  // ---- Layer 7: Anamorphic Lens Flares, Speed-Streaks & Stardust Glints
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
      uniforms: { uCore, uCyan, uMagenta, uDeep, uFogD, uT },
      vertexShader: STREAK_VS,
      fragmentShader: STREAK_FS,
      side: THREE.DoubleSide,
      ...VFX_PREMUL_BLEND,
    }),
  );
  streakMesh.frustumCulled = false;
  streakMesh.renderOrder = 8;
  streakMesh.visible = false;

  // ---- Layer 8: Sculpted 3D Painted Crescent Slash-Arcs (Master VFX Shader)
  const cresBase = buildCrescentGeo(40, 10);
  const crGeo = new THREE.InstancedBufferGeometry();
  crGeo.index = cresBase.index;
  crGeo.setAttribute('position', cresBase.attributes.position);
  crGeo.setAttribute('uv', cresBase.attributes.uv);
  const crPosArr = new Float32Array(maxCrescents * 4);
  const crAxisArr = new Float32Array(maxCrescents * 4);
  const crGeomArr = new Float32Array(maxCrescents * 4);
  const crStArr = new Float32Array(maxCrescents * 4);
  const attrCrPos = new THREE.InstancedBufferAttribute(crPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrCrAxis = new THREE.InstancedBufferAttribute(crAxisArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrCrGeom = new THREE.InstancedBufferAttribute(crGeomArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrCrSt = new THREE.InstancedBufferAttribute(crStArr, 4).setUsage(THREE.DynamicDrawUsage);
  crGeo.setAttribute('iPos', attrCrPos);
  crGeo.setAttribute('iAxis', attrCrAxis);
  crGeo.setAttribute('iGeom', attrCrGeom);
  crGeo.setAttribute('iState', attrCrSt);
  crGeo.instanceCount = 0;

  const crescentMesh = new THREE.Mesh(
    crGeo,
    new THREE.ShaderMaterial({
      uniforms: { uCore, uCyan, uMagenta, uDeep, uFog, uFogD, uT },
      vertexShader: CRESCENT_VS,
      fragmentShader: CRESCENT_FS,
      side: THREE.DoubleSide,
      ...VFX_PREMUL_BLEND,
    }),
  );
  crescentMesh.frustumCulled = false;
  crescentMesh.renderOrder = 6;
  crescentMesh.visible = false;

  // ---- Layer 9: Sculpted 3D Painted Helical Vortex / Spirals (Master VFX Shader)
  const spirBase = buildSpiralGeo(3, 44, 6);
  const spGeo = new THREE.InstancedBufferGeometry();
  spGeo.index = spirBase.index;
  spGeo.setAttribute('position', spirBase.attributes.position);
  spGeo.setAttribute('uv', spirBase.attributes.uv);
  const spPosArr = new Float32Array(maxSpirals * 4);
  const spAxisArr = new Float32Array(maxSpirals * 4);
  const spGeomArr = new Float32Array(maxSpirals * 4);
  const spStArr = new Float32Array(maxSpirals * 4);
  const attrSpPos = new THREE.InstancedBufferAttribute(spPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrSpAxis = new THREE.InstancedBufferAttribute(spAxisArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrSpGeom = new THREE.InstancedBufferAttribute(spGeomArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrSpSt = new THREE.InstancedBufferAttribute(spStArr, 4).setUsage(THREE.DynamicDrawUsage);
  spGeo.setAttribute('iPos', attrSpPos);
  spGeo.setAttribute('iAxis', attrSpAxis);
  spGeo.setAttribute('iGeom', attrSpGeom);
  spGeo.setAttribute('iState', attrSpSt);
  spGeo.instanceCount = 0;

  const spiralMesh = new THREE.Mesh(
    spGeo,
    new THREE.ShaderMaterial({
      uniforms: { uCore, uCyan, uMagenta, uDeep, uFog, uFogD, uT },
      vertexShader: SPIRAL_VS,
      fragmentShader: SPIRAL_FS,
      side: THREE.DoubleSide,
      ...VFX_PREMUL_BLEND,
    }),
  );
  spiralMesh.frustumCulled = false;
  spiralMesh.renderOrder = 6;
  spiralMesh.visible = false;

  object.add(ringBackMesh, domeMesh, curtainMesh, beamMesh, crescentMesh, spiralMesh, ringGlowMesh, arcMesh, streakMesh);

  // ---- Simulation Pools
  const rings = [];
  const curtains = [];
  const arcs = [];
  const beams = [];
  const domes = [];
  const streaks = [];
  const crescents = [];
  const spirals = [];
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

  /** Fluid-swirling Mach cloud-ring (mode 0), razor holographic gate disc (mode 1), or feathered plasma burst (mode 2). */
  function ring(pos, dir = [0, 0, 1], opts = {}) {
    if (rings.length >= maxRings) rings.shift();
    const [x, y, z] = toVec3(pos);
    const [ax, ay, az] = normVec3(dir);
    rings.push({
      x, y, z, ax, ay, az,
      r0: opts.r0 ?? 0.35,
      r1: opts.r1 ?? 2.8,
      depth0: opts.depth0 ?? 0.35,
      depth1: opts.depth1 ?? 1.15,
      slide: opts.slide ?? 0.0,
      mode: opts.mode ?? 0,
      chroma: packChroma(opts.chroma ?? 0.88, opts.palette),
      swirlSpeed: opts.swirlSpeed ?? (rng() < 0.5 ? 1 : -1) * rand(0.9, 1.8),
      intensity: opts.intensity ?? 1.15,
      spin: opts.spin ?? rand(0, TAU),
      spinRate: opts.spinRate ?? rand(-0.65, 0.65),
      easeKind: opts.easeKind ?? 'expo', // 'expo' | 'back' | 'quart'
      delay: opts.delay ?? 0,
      life: opts.life ?? 1.35,
      t: 0,
      seed: rng(),
    });
  }

  /** Wide silky 3D volumetric plasma-wind flare funnel / fluid wave curtain. */
  function curtain(pos, dir = [0, 0, 1], opts = {}) {
    if (curtains.length >= maxCurtains) curtains.shift();
    const [x, y, z] = toVec3(pos);
    const [ax, ay, az] = normVec3(dir);
    curtains.push({
      x, y, z, ax, ay, az,
      len0: opts.len0 ?? 1.5,
      len1: opts.len1 ?? 7.5,
      rad0: opts.rad0 ?? 0.45,
      rad1: opts.rad1 ?? 2.6,
      twist: opts.twist ?? rand(-1.6, 1.6),
      flowSpeed: opts.flowSpeed ?? rand(5.5, 9.5),
      chroma: packChroma(opts.chroma ?? 0.88, opts.palette),
      alpha: opts.alpha ?? 1.0,
      spin: rand(0, TAU),
      spinRate: rand(-1.2, 1.2),
      mode: opts.mode ?? 0,
      delay: opts.delay ?? 0,
      life: opts.life ?? 1.25,
      t: 0,
      seed: rng(),
    });
  }

  /** Smooth organic multi-frequency sinuous electric plasma tendril (Panel 1 & 2!). */
  function arc(pos, dir = [0, 1, 0], opts = {}) {
    if (arcs.length >= maxArcs) arcs.shift();
    const [x, y, z] = toVec3(pos);
    const [ax, ay, az] = normVec3(dir);
    arcs.push({
      x, y, z, ax, ay, az,
      len0: opts.len0 ?? 0.6,
      len1: opts.len1 ?? 3.6,
      rad0: opts.rad0 ?? 0.35,
      rad1: opts.rad1 ?? 1.85,
      width: opts.width ?? 0.055,
      curl: opts.curl ?? rand(-1.4, 1.4),
      phase: opts.phase ?? rand(0, TAU),
      chroma: opts.chroma ?? 0.78,
      alpha: opts.alpha ?? 1.05,
      delay: opts.delay ?? 0,
      life: opts.life ?? 0.95,
      t: 0,
      seed: rng(),
    });
  }

  /** Sculpted 3D curved terrain-conforming ground shockwave crest + trailing air-distortion wake. */
  function groundRing(pos, opts = {}) {
    const [cx, , cz] = toVec3(pos);
    const radius = opts.radius ?? 5.5;
    const mode = opts.mode ?? 1;
    let slot = groundSlots.find((s) => !s.active);
    if (!slot) {
      slot = groundSlots.reduce((best, cur) => ((cur.active.t / cur.active.life) > (best.active.t / best.active.life) ? cur : best), groundSlots[0]);
    }
    const posAttr = slot.geo.attributes.position;
    const uvAttr = slot.geo.attributes.uv;
    for (let i = 0; i < posAttr.count; i++) {
      const lx = (uvAttr.getX(i) * 2 - 1) * radius;
      const lz = (uvAttr.getY(i) * 2 - 1) * radius;
      const wx = cx + lx;
      const wz = cz + lz;
      posAttr.setXYZ(i, wx, sampleHeight(wx, wz) + 0.065, wz);
    }
    posAttr.needsUpdate = true;
    slot.mat.uniforms.uMode.value = mode;
    slot.mat.uniforms.uChroma.value = mode > 2.5 ? packChroma(opts.chroma ?? 0.85, opts.palette || 'water') : (opts.chroma ?? 0.85);
    slot.mat.uniforms.uSeed.value = rng();
    slot.mat.uniforms.uCrestH.value = opts.crestH ?? (mode >= 0.5 ? 0.92 : 0.0);
    slot.mat.uniforms.uRadius.value = radius;
    slot.active = {
      delay: opts.delay ?? 0,
      life: opts.life ?? 1.45,
      alpha: opts.alpha ?? 1.10,
      t: 0,
    };
  }

  /** Sleek rounded-head crystalline plasma beam (styleMode 0 = blazing rounded head, 1 = sleek chromatic light-lance). */
  function beam(origin, dir = [0, 0, 1], opts = {}) {
    if (beams.length >= maxBeams) beams.shift();
    const [x, y, z] = toVec3(origin);
    const [ax, ay, az] = normVec3(dir);
    beams.push({
      x, y, z, ax, ay, az,
      len: opts.len ?? 14.0,
      rPeak: opts.radius ?? 0.45,
      chroma: packChroma(opts.chroma ?? 0.82, opts.palette),
      styleMode: opts.styleMode ?? 0,
      alpha: opts.alpha ?? 1.25,
      delay: opts.delay ?? 0,
      life: opts.life ?? 1.55,
      t: 0,
    });
  }

  /** 3D compression shock dome (mode 0) OR Frieren honeycomb hex deflection shield (mode 1) OR, with a palette, a
   *  bursting dome of liquid in hard cel bands, torn open from its top down (mode 2: DOME_FS says how it is drawn). */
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
      chroma: packChroma(opts.chroma ?? 0.82, opts.palette),
      alpha: opts.alpha ?? 1.1,
      delay: opts.delay ?? 0,
      life: opts.life ?? 1.2,
      t: 0,
    });
  }

  /** Razor horizontal anamorphic lens flare burst. */
  function flare(pos, opts = {}) {
    if (streaks.length >= maxStreaks) streaks.shift();
    const [x, y, z] = toVec3(pos);
    streaks.push({
      x, y, z, vx: 0, vy: 0, vz: 0, drag: 0,
      size0: opts.size0 ?? 0.5, size1: opts.size1 ?? 1.9, stretch: opts.stretch ?? 4.6,
      spin: opts.spin ?? 0, spinRate: 0, mode: 0,
      chroma: packChroma(opts.chroma ?? 0.72, opts.palette), alpha: opts.alpha ?? 1.32,
      delay: opts.delay ?? 0, life: opts.life ?? 0.65, t: 0,
    });
  }

  /** Burst of crisp speed-streaks & floating stardust glints. */
  function sparks(pos, dir = [0, 1, 0], opts = {}) {
    const [ox, oy, oz] = toVec3(pos);
    const [ax, ay, az] = normVec3(dir);
    const { right, up } = basisFromAxis([ax, ay, az]);
    const count = opts.count ?? 32;
    const spread = opts.spread ?? 0.9;
    const spdMin = opts.spdMin ?? 4.0;
    const spdMax = opts.spdMax ?? 14.0;
    const chroma = opts.chroma ?? 0.85;
    const pal = opts.palette;
    const delay = opts.delay ?? 0;

    for (let i = 0; i < count; i++) {
      if (streaks.length >= maxStreaks) streaks.shift();
      const isMote = opts.motes !== false && i % 2 === 0;
      const a = rand(0, TAU);
      const ca = Math.cos(a), sa = Math.sin(a);
      const radial = rand(0.25, 1.0) * spread;
      const fwdMix = opts.radialOnly ? rand(-0.22, 0.35) : rand(0.2, 1.0);
      let vx = ax * fwdMix + (right[0] * ca + up[0] * sa) * radial;
      let vy = ay * fwdMix + (right[1] * ca + up[1] * sa) * radial;
      let vz = az * fwdMix + (right[2] * ca + up[2] * sa) * radial;
      const vl = Math.hypot(vx, vy, vz) || 1;
      const spd = rand(spdMin, spdMax) * (isMote ? 0.30 : 1.0);
      vx = (vx / vl) * spd; vy = (vy / vl) * spd; vz = (vz / vl) * spd;

      streaks.push({
        x: ox + (right[0] * ca + up[0] * sa) * rand(0.05, opts.spawnRad ?? 0.55),
        y: oy + (right[1] * ca + up[1] * sa) * rand(0.05, opts.spawnRad ?? 0.55),
        z: oz + (right[2] * ca + up[2] * sa) * rand(0.05, opts.spawnRad ?? 0.55),
        vx, vy, vz,
        drag: isMote ? 1.5 : 2.6,
        size0: isMote ? rand(0.045, 0.11) : rand(0.028, 0.064),
        size1: isMote ? rand(0.02, 0.05) : rand(0.014, 0.032),
        stretch: isMote ? 1.0 : rand(1.1, 2.0),
        spin: rand(0, TAU), spinRate: rand(-2.5, 2.5),
        mode: isMote ? 2 : 1,
        chroma: packChroma(rng() < 0.55 ? chroma : chroma * 0.25, pal),
        alpha: rand(0.75, 1.08),
        delay: delay + rand(0.0, opts.stagger ?? 0.12),
        life: rand(0.55, 1.35) * (isMote ? 1.55 : 1.0),
        t: 0,
      });
    }
  }

  /**
   * Sculpted 3D Painted Crescent Slash-Arc (Master VFX Shader — crisp with Bloom OFF & ON).
   * `dir` is the forward slash aim vector; `roll` tilts the slash plane (0 = horizontal, PI/2 = vertical).
   */
  function crescent(pos, dir = [0, 0, 1], opts = {}) {
    if (crescents.length >= maxCrescents) crescents.shift();
    const [x, y, z] = toVec3(pos);
    const [ax, ay, az] = normVec3(dir);
    const layerGlow = opts.layer === 'mist' ? -2.0
      : opts.layer === 'glow' ? -3.0
        : opts.layer === 'cobalt' ? -4.0
          : opts.layer === 'whip' ? -5.0
          : (opts.layer === 'waterMist' || opts.layer === 'waterSpikes') ? -6.0
            : opts.layer === 'waterBody' ? -7.0
              : (opts.layer === 'waterSheen' || opts.layer === 'waterInkCut') ? -8.0
                : (opts.layer === 'waterRing' || opts.layer === 'waterCrackWhip') ? -9.0
                  : null;
    crescents.push({
      x, y, z, ax, ay, az,
      r0: opts.r0 ?? opts.radius ?? 1.65,
      r1: opts.r1 ?? (opts.radius ? opts.radius * 1.18 : 2.15),
      width: opts.width ?? 0.88,
      widthEnd: opts.widthEnd ?? null,
      arc: opts.arc ?? 2.25,
      roll: opts.roll ?? 0.0,
      spin0: opts.spin ?? -0.35,
      spinRate: opts.spinRate ?? 1.85,
      travel: opts.travel ?? 0.0,
      distort: opts.distort ?? 0.28,
      glow: layerGlow !== null ? layerGlow : (opts.backing ? -1.0 : (opts.glow ?? 1.0)),
      chroma: packChroma(opts.chroma ?? 0.88, opts.palette ?? 'solar'),
      alpha: opts.alpha ?? 0.96,
      delay: opts.delay ?? 0,
      life: opts.life ?? 0.56,
      t: 0,
    });
  }

  /**
   * Multi-layer dark-backed tapering slash stack (classic Twist-VFX OR painted ref style:
   * 'mist' -> 'glow' -> foreground 'cobalt' -> inner 'whip', rendered back-to-front in 1 draw).
   */
  function slashStack(pos, dir = [0, 0, 1], opts = {}) {
    const palette = opts.palette ?? 'frost';
    const style = opts.style ?? 'classic';
    const chroma = opts.chroma ?? 0.88;
    const r0 = opts.r0 ?? 1.05;
    const r1 = opts.r1 ?? 1.85;
    const width = opts.width ?? 0.68;
    const wEnd = opts.widthEnd ?? (width * 0.22);
    const arc = opts.arc ?? 2.95;
    const roll = opts.roll ?? 0.38;
    const spin = opts.spin ?? -1.35;
    const sweep = opts.sweep ?? 2.95;
    const life = opts.life ?? 0.26;
    const spinRate = opts.spinRate ?? (sweep / Math.max(0.08, life));
    const travel = opts.travel ?? 0;
    const layers = opts.layers ?? 4;
    const alpha = opts.alpha ?? 0.96;
    const delay = opts.delay ?? 0;
    const distort = opts.distort ?? 0.28;
    const sgn = Math.sign(sweep || 1);

    if (style === 'painted') {
      // 1. Outer pale icy-smoke veil + thin dark ink whip accent
      crescent(pos, dir, {
        palette, chroma, layer: 'mist',
        r0: r0 * 1.08, r1: r1 * 1.18, width: width * 1.38, widthEnd: Math.max(0.24, wEnd * 1.45),
        arc: arc * 1.08, roll, spin, spinRate: spinRate * 0.94, travel,
        life: life * 1.12, alpha: alpha * 0.92, delay, distort,
      });
      // 2. Broad blazing ice-white -> electric-cyan cel-carved swirl body
      crescent(pos, dir, {
        palette, chroma, layer: 'glow',
        r0, r1, width: width * 1.05, widthEnd: wEnd,
        arc, roll, spin, spinRate, travel,
        life, alpha, delay, distort,
      });
      // 3. Foreground deep royal-cobalt jagged brushstroke ribbon (drawn IN FRONT OF glow)
      crescent(pos, dir, {
        palette, chroma, layer: 'cobalt',
        r0: r0 * 0.97, r1: r1 * 1.05, width: width * 0.92, widthEnd: Math.max(0.18, wEnd * 0.85),
        arc: arc * 0.98, roll: roll + sgn * 0.08, spin: spin + sgn * 0.12, spinRate: spinRate * 1.03, travel,
        life: life * 0.98, alpha, delay: delay + 0.01, distort,
      });
      // 4. Inner ice-white & electric-cyan accent tongues
      if (layers >= 4) {
        crescent(pos, dir, {
          palette, chroma, layer: 'whip',
          r0: r0 * 0.80, r1: r1 * 0.88, width: width * 0.50, widthEnd: Math.max(0.10, wEnd * 0.50),
          arc: arc * 0.92, roll: roll - sgn * 0.06, spin: spin - sgn * 0.08, spinRate: spinRate * 0.97, travel: travel * 0.94,
          life: life * 0.86, alpha: alpha * 0.94, delay: delay + 0.012, distort,
        });
      }
      return;
    }

    if (style === 'luminousWater' || style === 'etchedWater') {
      // 1. Wide silky translucent ocean-azure -> periwinkle fluid mist wisps (outer f000.png tendrils)
      crescent(pos, dir, {
        palette, chroma, layer: 'waterMist',
        r0: r0 * 1.04, r1: r1 * 1.18, width: width * 1.42, widthEnd: Math.max(0.22, wEnd * 1.38),
        arc: arc * 1.08, roll, spin, spinRate: spinRate * 0.94, travel,
        life: life * 1.08, alpha: alpha * 0.90, delay, distort,
      });
      // 2. Curved 3D translucent marine-ocean liquid core blade + Voronoi caustics + glossy wet specular
      crescent(pos, dir, {
        palette, chroma, layer: 'waterBody',
        r0, r1, width: width * 1.06, widthEnd: wEnd,
        arc, roll, spin, spinRate, travel,
        life, alpha, delay, distort,
      });
      // 3. Luminous iridescent periwinkle-violet & azure fluid plasma swirl stream along the blade
      crescent(pos, dir, {
        palette, chroma, layer: 'waterSheen',
        r0: r0 * 0.96, r1: r1 * 1.06, width: width * 0.92, widthEnd: Math.max(0.16, wEnd * 0.88),
        arc: arc * 1.00, roll: roll + sgn * 0.06, spin: spin + sgn * 0.09, spinRate: spinRate * 1.02, travel,
        life: life * 0.98, alpha: alpha * 0.96, delay: delay + 0.008, distort,
      });
      // 4. Razor-thin pearlescent white-blue luminous crest arc + sleek oval specular light glints
      if (layers >= 4) {
        crescent(pos, dir, {
          palette, chroma, layer: 'waterRing',
          r0: r0 * 1.02, r1: r1 * 1.12, width: width * 0.42, widthEnd: Math.max(0.10, wEnd * 0.46),
          arc: arc * 1.02, roll: roll - sgn * 0.04, spin: spin - sgn * 0.05, spinRate: spinRate * 1.01, travel: travel * 0.98,
          life: life * 0.92, alpha: alpha * 0.96, delay: delay + 0.006, distort,
        });
      }
      return;
    }

    // 1. Dark Backing Arc (drawn first -> crisp contrast against bright sky/grass)
    crescent(pos, dir, {
      palette, chroma, backing: true,
      r0: r0 * 0.96, r1: r1 * 1.02, width: width * 1.18, widthEnd: wEnd * 1.1,
      arc: arc * 1.04, roll, spin, spinRate, travel,
      life: life * 1.04, alpha: alpha * 0.92, delay, distort: distort * 0.7,
    });
    // 2. Main Painted Element Arc
    crescent(pos, dir, {
      palette, chroma, glow: 1.05,
      r0, r1, width, widthEnd: wEnd,
      arc, roll, spin, spinRate, travel,
      life, alpha, delay, distort,
    });
    // 3. Razor Bright Leading-Edge Core
    crescent(pos, dir, {
      palette, chroma, glow: 1.42,
      r0: r0 * 1.03, r1: r1 * 1.04, width: width * 0.42, widthEnd: Math.max(0.015, wEnd * 0.45),
      arc: arc * 0.96, roll, spin: spin + sgn * 0.05, spinRate: spinRate * 1.04, travel,
      life: life * 0.84, alpha, delay, distort: distort * 0.5,
    });
    // 4. Trailing Inner Jagged Wake Arc
    if (layers >= 4) {
      crescent(pos, dir, {
        palette, chroma, glow: 0.90,
        r0: r0 * 0.82, r1: r1 * 0.88, width: width * 0.50, widthEnd: Math.max(0.015, wEnd * 0.6),
        arc: arc * 0.92, roll: roll + (sweep >= 0 ? -0.14 : 0.14),
        spin: spin - sgn * 0.18, spinRate: spinRate * 0.94, travel: travel * 0.92,
        life: life * 1.14, alpha: alpha * 0.84, delay: delay + 0.018, distort: distort * 0.6,
      });
    }
  }

  /**
   * Sculpted 3D Painted Helical Vortex / Spiral (Master VFX Shader — crisp with Bloom OFF & ON).
   * `dir` is the vortex axis (`[0, 1, 0]` for tornado/charge vortex around caster, or `aimDir` for drill spiral).
   */
  function spiral(pos, dir = [0, 1, 0], opts = {}) {
    if (spirals.length >= maxSpirals) spirals.shift();
    const [x, y, z] = toVec3(pos);
    const [ax, ay, az] = normVec3(dir, [0, 1, 0]);
    spirals.push({
      x, y, z, ax, ay, az,
      r0: opts.r0 ?? 0.55,
      r1: opts.r1 ?? 1.75,
      h0: opts.h0 ?? 0.45,
      h1: opts.h1 ?? 3.60,
      width: opts.width ?? 0.34,
      turns: opts.turns ?? 1.65,
      spin: opts.spin ?? rand(0, TAU),
      spinRate: opts.spinRate ?? 6.2,
      distort: opts.distort ?? 0.30,
      chroma: packChroma(opts.chroma ?? 0.88, opts.palette ?? 'wind'),
      alpha: opts.alpha ?? 0.92,
      delay: opts.delay ?? 0,
      life: opts.life ?? 1.25,
      t: 0,
    });
  }

  // ==========================================================================
  // 5. Five Curated 3-Beat Sakuga / Fluid Anime Wave Presets
  // ==========================================================================

  /**
   * 1) `muzzleStack`: Exact Panel 1 -> Panel 2 Choreography from her Reference!
   *    - Beat 1 (0.00-0.62s, Panel 1): 5 razor-thin concentric holographic charge gate discs
   *      snap & stack cleanly in front of Vivi's outstretched hands + silky arcane ground ring
   *      + organic sinuous cyan plasma arcs curling off the floor & gate!
   *    - Beat 2 (0.62-2.20s, Panel 2): EXPLOSIVE BEAM IGNITION! Blazing rounded-head plasma
   *      beam roars through the gate, unleashing wide silky fluid cyan-violet plasma curtains
   *      sweeping violently outward & backward, fluid-swirling Mach shock rings, and arcing
   *      bolts grounding into the earth!
   */
  function muzzleStack(origin, target, opts = {}) {
    const sc = opts.scale ?? 1.0;
    const [ox, oy, oz] = toVec3(origin);
    const [tx, ty, tz] = toVec3(target);
    const dx = tx - ox, dy = ty - oy, dz = tz - oz;
    const len = Math.max(9.0, Math.hypot(dx, dy, dz));
    const dir = [dx / len, dy / len, dz / len];
    const backDir = [-dir[0], -dir[1], -dir[2]];

    // ---- BEAT 1 (0.00 - 0.62s): Panel 1 Razor-Thin Stacked Holographic Charge Gate!
    const gate = [
      { dist: 0.45, r0: 0.15, r1: 1.05, delay: 0.00 },
      { dist: 0.68, r0: 0.20, r1: 1.65, delay: 0.06 },
      { dist: 0.92, r0: 0.25, r1: 2.35, delay: 0.12 },
      { dist: 1.18, r0: 0.30, r1: 3.15, delay: 0.18 },
      { dist: 1.48, r0: 0.22, r1: 1.85, delay: 0.24 },
    ];
    for (const g of gate) {
      ring(
        [ox + dir[0] * g.dist * sc, oy + dir[1] * g.dist * sc, oz + dir[2] * g.dist * sc],
        dir,
        {
          r0: g.r0 * sc, r1: g.r1 * sc, depth0: 0.05, depth1: 0.08,
          mode: 1, chroma: 0.62, intensity: 1.25, easeKind: 'back',
          delay: g.delay, life: 1.45,
        },
      );
    }
    // Panel 1 silky glowing arcane ground ring unfurling flat & wide under Vivi's feet!
    groundRing([ox, 0, oz], { mode: 0, radius: 4.6 * sc, chroma: 0.68, alpha: 1.24, delay: 0.02, life: 2.25 });

    // Panel 1 delicate sinuous cyan electric tendrils rising gracefully off the floor & gate!
    for (let i = 0; i < 6; i++) {
      arc([ox + dir[0] * 0.7 * sc, oy - 0.8 * sc, oz + dir[2] * 0.7 * sc], [0, 1, 0], {
        len0: 0.5 * sc, len1: rand(2.4, 4.4) * sc,
        rad0: 0.4 * sc, rad1: rand(1.4, 2.5) * sc,
        width: rand(0.055, 0.085) * sc,
        curl: rand(-1.8, 1.8), phase: (i / 6) * TAU,
        chroma: 0.65, delay: 0.08 + i * 0.07, life: 0.95,
      });
    }

    // ---- BEAT 2 (0.62s): Panel 2 MASSIVE EXPLOSIVE BEAM IGNITION!
    const ign = 0.62;
    const mx = ox + dir[0] * 0.85 * sc;
    const my = oy + dir[1] * 0.85 * sc;
    const mz = oz + dir[2] * 0.85 * sc;

    // Blazing rounded-head plasma beam roaring forward!
    beam([mx, my, mz], dir, {
      len: len * 1.12, radius: 0.72 * sc, chroma: 0.88, styleMode: 0, alpha: 1.35, delay: ign, life: 1.75,
    });
    // Razor horizontal anamorphic lens flare right on the blazing beam head!
    flare([mx + dir[0] * 0.35 * sc, my + dir[1] * 0.35 * sc, mz + dir[2] * 0.35 * sc], {
      size0: 0.95 * sc, size1: 2.85 * sc, stretch: 4.8, chroma: 0.85, alpha: 1.45, delay: ign, life: 1.15,
    });

    // Wide silky volumetric fluid cyan-violet plasma curtains billowing forward AND backward off the muzzle!
    curtain([mx, my, mz], dir, {
      len0: 1.6 * sc, len1: 10.5 * sc, rad0: 0.70 * sc, rad1: 2.85 * sc,
      twist: 1.35, flowSpeed: 10.5, chroma: 0.96, alpha: 1.12, delay: ign, life: 1.55,
    });
    curtain([mx + dir[0] * 0.6 * sc, my + dir[1] * 0.6 * sc, mz + dir[2] * 0.6 * sc], dir, {
      len0: 1.2 * sc, len1: 8.2 * sc, rad0: 0.58 * sc, rad1: 2.15 * sc,
      twist: -1.65, flowSpeed: 12.5, chroma: 0.72, alpha: 0.96, delay: ign + 0.06, life: 1.35,
    });
    // Feathered recoil blast halo + 2 fluid-swirling chromatic Mach shock rings!
    ring([mx, my, mz], backDir, {
      r0: 0.5 * sc, r1: 3.6 * sc, depth0: 0.3 * sc, depth1: 1.2 * sc, slide: 0.6 * sc,
      mode: 2, chroma: 0.94, intensity: 1.25, delay: ign, life: 1.25,
    });
    ring([mx + dir[0] * 2.2 * sc, my + dir[1] * 2.2 * sc, mz + dir[2] * 2.2 * sc], dir, {
      r0: 0.55 * sc, r1: 3.3 * sc, depth0: 0.45 * sc, depth1: 1.45 * sc, slide: 1.4 * sc,
      mode: 0, chroma: 0.95, intensity: 1.22, delay: ign + 0.06, life: 1.65,
    });
    ring([mx + dir[0] * 5.2 * sc, my + dir[1] * 5.2 * sc, mz + dir[2] * 5.2 * sc], dir, {
      r0: 0.65 * sc, r1: 4.1 * sc, depth0: 0.55 * sc, depth1: 1.65 * sc, slide: 1.6 * sc,
      mode: 0, chroma: 1.0, intensity: 1.18, delay: ign + 0.14, life: 1.72,
    });

    // Panel 2 strong sinuous plasma bolts arcing outward & grounding into the earth!
    for (let i = 0; i < 5; i++) {
      arc([mx + dir[0] * 1.4 * sc, my + dir[1] * 1.4 * sc, mz + dir[2] * 1.4 * sc], dir, {
        len0: 1.0 * sc, len1: rand(4.5, 7.2) * sc,
        rad0: 0.75 * sc, rad1: rand(2.2, 3.6) * sc,
        width: rand(0.065, 0.105) * sc,
        curl: rand(-1.2, 1.2), phase: (i / 5) * TAU + 0.3,
        chroma: 0.92, delay: ign + 0.03 + i * 0.05, life: 1.15,
      });
    }
    groundRing([ox, 0, oz], { mode: 0, radius: 5.8 * sc, chroma: 0.92, alpha: 1.12, delay: ign, life: 1.55 });
    sparks([mx, my, mz], dir, {
      count: 42, spread: 0.78, spdMin: 7.0, spdMax: 18.0, spawnRad: 0.65 * sc, chroma: 0.88, delay: ign, stagger: 0.25,
    });

    if (onTrigger) {
      scheduleEvent(ign, () => onTrigger([mx, my, mz], dir, { kind: 'muzzleStack', scale: sc }));
    }
  }

  /**
   * 2) `machTunnel`: Exact Panel 3 Masterpiece from her Reference!
   *    Sleek crystalline light-lance beam piercing 5 giant organic fluid-swirling
   *    cyan/royal-blue/vibrant-magenta-pink Mach cloud-rings with delicate white
   *    brush-painted highlight filaments, soft feathered mist edges, and wide silky
   *    flowing energy vapor curtains (ZERO spaghetti wires!).
   */
  function machTunnel(origin, target, opts = {}) {
    const sc = opts.scale ?? 1.0;
    const [ox, oy, oz] = toVec3(origin);
    const [tx, ty, tz] = toVec3(target);
    const dx = tx - ox, dy = ty - oy, dz = tz - oz;
    const len = Math.max(11.5, Math.hypot(dx, dy, dz));
    const dir = [dx / len, dy / len, dz / len];

    // Sleek Panel 3 liquid-chrome / chromatic light-lance beam!
    beam([ox, oy, oz], dir, {
      len: len * 1.10, radius: 0.34 * sc, chroma: 0.96, styleMode: 1, alpha: 1.38, delay: 0.02, life: 2.35,
    });
    flare([ox + dir[0] * 0.45 * sc, oy + dir[1] * 0.45 * sc, oz + dir[2] * 0.45 * sc], {
      size0: 0.65 * sc, size1: 2.1 * sc, stretch: 4.4, chroma: 0.92, alpha: 1.35, delay: 0.02, life: 1.15,
    });

    // 5 giant organic fluid-swirling chromatic Mach cloud-rings (varied dramatic sizes just like Panel 3!)
    const nodes = [
      { u: 0.06, rad: 1.65, dep: 0.85, chroma: 0.82, delay: 0.04, sw: 1.3 },
      { u: 0.24, rad: 3.15, dep: 1.55, chroma: 1.00, delay: 0.12, sw: -1.1 },
      { u: 0.48, rad: 4.05, dep: 1.95, chroma: 1.00, delay: 0.22, sw: 1.0 },
      { u: 0.72, rad: 3.45, dep: 1.65, chroma: 0.96, delay: 0.32, sw: -1.2 },
      { u: 0.90, rad: 2.35, dep: 1.20, chroma: 0.88, delay: 0.42, sw: 1.4 },
    ];
    for (const n of nodes) {
      const dist = len * n.u;
      const px = ox + dir[0] * dist;
      const py = oy + dir[1] * dist;
      const pz = oz + dir[2] * dist;
      // Primary wide fluid-swirling cloud ring
      ring([px, py, pz], dir, {
        r0: n.rad * 0.26 * sc, r1: n.rad * sc,
        depth0: n.dep * 0.35 * sc, depth1: n.dep * sc,
        slide: 0.95 * sc, mode: 0, chroma: n.chroma, swirlSpeed: n.sw,
        intensity: 1.24, easeKind: 'expo', delay: n.delay, life: 2.15,
      });
      // Paired slightly offset whisper-echo fluid ring for rich multi-layered watercolor depth!
      ring([px - dir[0] * 0.42 * sc, py - dir[1] * 0.42 * sc, pz - dir[2] * 0.42 * sc], dir, {
        r0: n.rad * 0.22 * sc, r1: n.rad * 0.82 * sc,
        depth0: n.dep * 0.25 * sc, depth1: n.dep * 0.80 * sc,
        slide: 0.65 * sc, mode: 0, chroma: 0.92, swirlSpeed: -n.sw * 0.8,
        intensity: 0.88, easeKind: 'quart', delay: n.delay + 0.06, life: 1.95,
      });
    }

    // Soft silky volumetric vapor-plasma sheath streaming smoothly around the beam (ZERO spaghetti!)
    curtain([ox + dir[0] * 0.4 * sc, oy + dir[1] * 0.4 * sc, oz + dir[2] * 0.4 * sc], dir, {
      len0: 2.5 * sc, len1: len * 1.05, rad0: 0.38 * sc, rad1: 1.45 * sc,
      twist: 1.2, flowSpeed: 9.0, chroma: 0.92, alpha: 0.68, delay: 0.06, life: 2.05,
    });

    // Subtle floating stardust glints & wind streaks drifting through the swirling mist!
    sparks([ox + dir[0] * 2.2 * sc, oy + dir[1] * 2.2 * sc, oz + dir[2] * 2.2 * sc], dir, {
      count: 44, spread: 0.55, spdMin: 8.0, spdMax: 18.0, spawnRad: 1.35 * sc, chroma: 0.96, delay: 0.08, stagger: 0.45,
    });

    groundRing([ox, 0, oz], { mode: 0, radius: 4.0 * sc, chroma: 0.88, alpha: 0.96, delay: 0.02, life: 1.85 });

    if (onTrigger) {
      scheduleEvent(0.08, () => onTrigger([ox + dir[0] * 1.8 * sc, oy + dir[1] * 1.8 * sc, oz + dir[2] * 1.8 * sc], dir, { kind: 'machTunnel', scale: sc, len }));
    }
  }

  /**
   * 3) `animeBlast`: Smooth Fluid Sakuga 3D Explosion!
   *    Anticipation core flash -> fluid-swirling chromatic 3D shockwave rings + silky
   *    billowing volumetric plasma wind curtains + compression shell + organic plasma arcs!
   */
  function animeBlast(pos, opts = {}) {
    const sc = opts.scale ?? 1.0;
    const [bx, , bz] = toVec3(pos);
    const by = sampleHeight(bx, bz) + 0.15;

    // 1) Crisp anamorphic flash + sheer air-compression dome
    flare([bx, by + 1.1 * sc, bz], {
      size0: 0.75 * sc, size1: 2.6 * sc, stretch: 4.5, chroma: 0.86, alpha: 1.08, delay: 0.0, life: 0.65,
    });
    dome([bx, by + 0.05, bz], [0, 1, 0], {
      r0: 0.55 * sc, r1: 5.2 * sc, squash: 0.82, mode: 0, chroma: 0.88, alpha: 0.88, delay: 0.04, life: 1.35,
    });

    // 2) Sculpted 3D curved misty chromatic shockwave rings (tilted 3D planes + ascending sky ring!)
    ring([bx, by + 0.70 * sc, bz], [0, 1, 0], {
      r0: 0.45 * sc, r1: 5.4 * sc, depth0: 0.35 * sc, depth1: 1.55 * sc,
      mode: 0, chroma: 0.96, swirlSpeed: 1.2, intensity: 1.05, delay: 0.02, life: 1.75,
    });
    ring([bx, by + 1.25 * sc, bz], [0.28, 0.90, -0.32], {
      r0: 0.42 * sc, r1: 4.7 * sc, depth0: 0.32 * sc, depth1: 1.35 * sc,
      mode: 0, chroma: 1.0, swirlSpeed: -1.35, intensity: 0.98, delay: 0.09, life: 1.80,
    });
    ring([bx, by + 1.45 * sc, bz], [0, 1, 0], {
      r0: 0.55 * sc, r1: 3.5 * sc, depth0: 0.40 * sc, depth1: 1.50 * sc, slide: 2.5 * sc,
      mode: 0, chroma: 0.88, swirlSpeed: 1.5, intensity: 0.96, delay: 0.14, life: 1.75,
    });
    // Feathered curved misty burst halo at ground level
    ring([bx, by + 0.45 * sc, bz], [0, 1, 0], {
      r0: 0.40 * sc, r1: 5.6 * sc, depth0: 0.25 * sc, depth1: 0.95 * sc,
      mode: 2, chroma: 0.92, intensity: 0.96, delay: 0.0, life: 1.25,
    });

    // 3) Wide silky rising volumetric plasma-wind curtains (replaces spaghetti!)
    curtain([bx, by + 0.05, bz], [0, 1, 0], {
      len0: 0.8 * sc, len1: 4.8 * sc, rad0: 0.65 * sc, rad1: 3.2 * sc,
      twist: 1.6, flowSpeed: 7.5, chroma: 0.95, alpha: 0.78, delay: 0.04, life: 1.55,
    });
    curtain([bx, by + 0.12, bz], [0, 1, 0], {
      len0: 0.6 * sc, len1: 3.8 * sc, rad0: 0.85 * sc, rad1: 4.0 * sc,
      twist: -1.4, flowSpeed: 8.5, chroma: 0.72, alpha: 0.66, delay: 0.12, life: 1.45,
    });

    // 4) Organic sinuous electric plasma tendrils + sculpted 3D curved blast ground waves + air distortion wake
    for (let i = 0; i < 6; i++) {
      arc([bx, by + 0.35 * sc, bz], [0, 1, 0], {
        len0: 0.7 * sc, len1: rand(3.0, 4.8) * sc,
        rad0: 0.65 * sc, rad1: rand(2.2, 3.6) * sc,
        width: rand(0.045, 0.080) * sc, curl: rand(-1.6, 1.6), phase: (i / 6) * TAU,
        chroma: 0.94, delay: 0.04 + i * 0.04, life: 1.15,
      });
    }
    groundRing([bx, 0, bz], { mode: 2, radius: 6.8 * sc, crestH: 1.05 * sc, chroma: 0.92, alpha: 1.05, delay: 0.0, life: 1.85 });
    groundRing([bx, 0, bz], { mode: 2, radius: 7.8 * sc, crestH: 0.80 * sc, chroma: 0.98, alpha: 0.82, delay: 0.28, life: 1.75 });
    sparks([bx, by + 0.85 * sc, bz], [0, 1, 0], {
      count: 42, spread: 1.0, spdMin: 5.5, spdMax: 16.0, spawnRad: 0.65 * sc, chroma: 0.92, delay: 0.02, stagger: 0.12,
    });

    if (onImpact) {
      scheduleEvent(0.03, () => onImpact([bx, by, bz], { kind: 'animeBlast', radius: 5.4 * sc, scale: sc }));
    }
  }

  /**
   * 4) `groundPress`: Sculpted 3D Curved Thick Misty Ground Shockwaves + Trailing Air Distortion Wake!
   *    Zero blinding flat neon rings — curved volumetric mist wave crests decelerating with momentum
   *    over real Hill Village slopes, warping the grass & cliff behind the wave front, with Vivi crisp in center!
   */
  function groundPress(pos, opts = {}) {
    const sc = opts.scale ?? 1.0;
    const [gx, , gz] = toVec3(pos);
    const gy = sampleHeight(gx, gz) + 0.08;

    // 2 staggered sculpted 3D curved thick misty ground shockwaves (Sedov-Taylor momentum + trailing air distortion!)
    groundRing([gx, 0, gz], { mode: 1, radius: 6.4 * sc, crestH: 1.05 * sc, chroma: 0.72, alpha: 1.08, delay: 0.00, life: 2.05 });
    groundRing([gx, 0, gz], { mode: 1, radius: 7.8 * sc, crestH: 0.85 * sc, chroma: 0.88, alpha: 0.88, delay: 0.34, life: 2.05 });

    // Subtle quick initial impact flash (brief so it NEVER washes out Vivi!)
    flare([gx, gy + 0.22 * sc, gz], {
      size0: 0.45 * sc, size1: 1.85 * sc, stretch: 4.4, chroma: 0.68, alpha: 0.92, delay: 0.0, life: 0.42,
    });

    // Sculpted 3D curved misty aerial condensation ring lifting gracefully off the pressure front!
    ring([gx, gy + 0.48 * sc, gz], [0, 1, 0], {
      r0: 0.65 * sc, r1: 4.6 * sc, depth0: 0.42 * sc, depth1: 1.45 * sc, slide: 1.85 * sc,
      mode: 0, chroma: 0.88, swirlSpeed: 1.15, intensity: 0.95, delay: 0.14, life: 1.85,
    });

    // Soft translucent rising wind-mist curtains swirling gracefully off the shock crest
    curtain([gx, gy + 0.06, gz], [0, 1, 0], {
      len0: 0.65 * sc, len1: 3.6 * sc, rad0: 1.15 * sc, rad1: 3.6 * sc,
      twist: 1.75, flowSpeed: 6.5, chroma: 0.76, alpha: 0.64, delay: 0.06, life: 1.65,
    });

    // Delicate sinuous electric plasma tendrils curling softly off the ground press
    for (let i = 0; i < 5; i++) {
      arc([gx, gy + 0.12, gz], [0, 1, 0], {
        len0: 0.6 * sc, len1: rand(2.4, 3.8) * sc,
        rad0: 1.15 * sc, rad1: rand(2.6, 4.0) * sc,
        width: rand(0.036, 0.058) * sc, curl: (i % 2 === 0 ? 1 : -1) * rand(1.1, 1.8),
        phase: (i / 5) * TAU, chroma: 0.78, alpha: 0.78, delay: 0.06 + i * 0.05, life: 1.25,
      });
    }

    sparks([gx, gy + 0.25 * sc, gz], [0, 1, 0], {
      count: 34, spread: 0.95, spdMin: 4.5, spdMax: 12.5, spawnRad: 1.05 * sc, chroma: 0.76, delay: 0.04, stagger: 0.18,
    });

    if (onImpact) {
      scheduleEvent(0.04, () => onImpact([gx, gy, gz], { kind: 'groundPress', radius: 5.0 * sc, scale: sc }));
    }
  }

  /**
   * 5) `impactDeflect`: Smooth Beam-vs-Frieren Honeycomb Hex Barrier Deflection!
   *    Charge ring -> blazing beam slamming into curved glowing honeycomb hex shield
   *    -> fluid-swirling chromatic contact ring + silky sideways deflection plasma curtains
   *    + organic crackling arcs + radial deflection sparks!
   */
  function impactDeflect(origin, target, opts = {}) {
    const sc = opts.scale ?? 1.0;
    const [ox, oy, oz] = toVec3(origin);
    const [tx, ty, tz] = toVec3(target);
    const dx = tx - ox, dy = ty - oy, dz = tz - oz;
    const len = Math.max(4.5, Math.hypot(dx, dy, dz));
    const dir = [dx / len, dy / len, dz / len];
    const backDir = [-dir[0], -dir[1], -dir[2]];

    // 1) Razor caster muzzle ring + blazing rounded-head beam!
    ring([ox + dir[0] * 0.55 * sc, oy + dir[1] * 0.55 * sc, oz + dir[2] * 0.55 * sc], dir, {
      r0: 0.22 * sc, r1: 1.45 * sc, depth0: 0.05, depth1: 0.08,
      mode: 1, chroma: 0.65, intensity: 1.22, easeKind: 'back', delay: 0.0, life: 1.55,
    });
    beam([ox + dir[0] * 0.25 * sc, oy + dir[1] * 0.25 * sc, oz + dir[2] * 0.25 * sc], dir, {
      len: len - 0.15 * sc, radius: 0.42 * sc, chroma: 0.86, styleMode: 0, alpha: 1.32, delay: 0.06, life: 1.85,
    });

    // 2) Curved 3D Frieren Honeycomb Hex Deflection Shield!
    const shieldRad = 2.75 * sc;
    const shieldSquash = 0.62;
    const scx = tx + dir[0] * (shieldRad * shieldSquash);
    const scy = ty + dir[1] * (shieldRad * shieldSquash);
    const scz = tz + dir[2] * (shieldRad * shieldSquash);
    dome([scx, scy, scz], backDir, {
      r0: shieldRad * 0.85, r1: shieldRad * 1.06, squash: shieldSquash,
      mode: 1, chroma: 0.90, alpha: 1.35, delay: 0.10, life: 2.05,
    });

    // 3) Fluid-swirling chromatic contact rings + feathered plasma deflection halo!
    const hit = 0.12;
    ring([tx, ty, tz], backDir, {
      r0: 0.40 * sc, r1: 4.5 * sc, depth0: 0.32 * sc, depth1: 1.25 * sc, slide: 0.40 * sc,
      mode: 0, chroma: 0.96, swirlSpeed: 1.4, intensity: 1.22, delay: hit, life: 1.65,
    });
    ring([tx, ty, tz], backDir, {
      r0: 0.35 * sc, r1: 5.2 * sc, depth0: 0.22 * sc, depth1: 0.85 * sc,
      mode: 2, chroma: 0.98, intensity: 1.15, delay: hit + 0.04, life: 1.35,
    });
    ring([tx, ty, tz], backDir, {
      r0: 0.38 * sc, r1: 4.8 * sc, depth0: 0.30 * sc, depth1: 1.15 * sc, slide: 0.35 * sc,
      mode: 0, chroma: 0.90, swirlSpeed: -1.3, intensity: 1.08, delay: hit + 0.45, life: 1.45,
    });

    // 4) Razor anamorphic contact flash + wide silky sideways deflection plasma curtain!
    flare([tx, ty, tz], {
      size0: 0.75 * sc, size1: 2.7 * sc, stretch: 4.5, chroma: 0.92, alpha: 1.35, delay: hit, life: 1.30,
    });
    curtain([tx + backDir[0] * 0.15 * sc, ty + backDir[1] * 0.15 * sc, tz + backDir[2] * 0.15 * sc], backDir, {
      len0: 0.55 * sc, len1: 2.6 * sc, rad0: 0.65 * sc, rad1: 3.4 * sc,
      twist: 1.5, flowSpeed: 9.5, chroma: 0.96, alpha: 0.88, delay: hit + 0.02, life: 1.55,
    });

    // 5) Organic crackling tendrils dancing along the shield rim + deflection sparks!
    for (let i = 0; i < 5; i++) {
      arc([tx, ty, tz], backDir, {
        len0: 0.4 * sc, len1: rand(1.6, 2.8) * sc,
        rad0: 0.55 * sc, rad1: rand(2.2, 3.3) * sc,
        width: rand(0.04, 0.07) * sc, curl: rand(-1.4, 1.4), phase: (i / 5) * TAU,
        chroma: 0.96, delay: hit + 0.04 + i * 0.06, life: 1.20,
      });
    }
    sparks([tx, ty, tz], backDir, {
      count: 46, spread: 1.45, radialOnly: true, spdMin: 6.5, spdMax: 17.0, spawnRad: 0.35 * sc, chroma: 0.92, delay: hit + 0.02, stagger: 0.35,
    });
    groundRing([tx, 0, tz], { mode: 1, radius: 5.0 * sc, crestH: 0.78 * sc, chroma: 0.88, alpha: 0.92, delay: hit, life: 1.65 });

    if (onTrigger) {
      scheduleEvent(hit, () => onTrigger([tx, ty, tz], backDir, { kind: 'impactDeflect', scale: sc }));
    }
  }

  // ==========================================================================
  // 6. Runtime Controls, Smooth Update Loop, Air-Distortion Pass & Warm-up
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

  function setDistortionEnabled(on) {
    distortionEnabled = !!on;
    uDistortGain.value = distortionEnabled ? 1.0 : 0.0;
  }

  function setDistortionSize(width, height, dpr = 1) {
    const w = Math.max(2, Math.floor(width * dpr * 0.75));
    const h = Math.max(2, Math.floor(height * dpr * 0.75));
    if (distortRT.width !== w || distortRT.height !== h) {
      distortRT.setSize(w, h);
    }
  }

  function clear() {
    rings.length = 0;
    curtains.length = 0;
    arcs.length = 0;
    beams.length = 0;
    domes.length = 0;
    streaks.length = 0;
    crescents.length = 0;
    spirals.length = 0;
    sched.length = 0;
    rGeo.instanceCount = 0;
    cGeo.instanceCount = 0;
    aGeo.instanceCount = 0;
    bmGeo.instanceCount = 0;
    dmGeo.instanceCount = 0;
    stGeo.instanceCount = 0;
    crGeo.instanceCount = 0;
    spGeo.instanceCount = 0;
    ringBackMesh.visible = false;
    ringGlowMesh.visible = false;
    ringDistortMesh.visible = false;
    curtainMesh.visible = false;
    arcMesh.visible = false;
    beamMesh.visible = false;
    domeMesh.visible = false;
    domeDistortMesh.visible = false;
    streakMesh.visible = false;
    crescentMesh.visible = false;
    spiralMesh.visible = false;
    for (const s of groundSlots) {
      s.active = null;
      s.mesh.visible = false;
      s.distortMesh.visible = false;
    }
  }

  let lastGroundCount = 0;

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

    // 1) Sculpted 3D Curved Misty Mach Cloud-Rings & Razor Gate Discs
    let rCount = 0;
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.t += dt;
      const age = r.t - r.delay;
      if (age < 0) continue;
      if (age >= r.life) { rings.splice(i, 1); continue; }
      const u = age / r.life;
      const ease = r.easeKind === 'back'
        ? easeOutBack(clamp(u * 2.6, 0, 1))
        : (r.easeKind === 'quart' ? easeOutQuart(u) : easeOutExpo(u));
      const rad = mix(r.r0, r.r1, ease);
      const dep = mix(r.depth0, r.depth1, easeOutQuart(u));
      const slide = r.slide * easeOutQuart(u);
      const alpha = smooth(0.0, 0.07, u) * (1.0 - smooth(r.chroma >= 1.9 ? 0.78 : 0.55, 1.0, u));
      r.spin += r.spinRate * dt;

      const j = rCount * 4;
      rPosArr[j] = r.x + r.ax * slide;
      rPosArr[j + 1] = r.y + r.ay * slide;
      rPosArr[j + 2] = r.z + r.az * slide;
      rPosArr[j + 3] = rad;
      rAxisArr[j] = r.ax; rAxisArr[j + 1] = r.ay; rAxisArr[j + 2] = r.az; rAxisArr[j + 3] = dep;
      rStArr[j] = alpha; rStArr[j + 1] = u; rStArr[j + 2] = r.spin; rStArr[j + 3] = r.mode;
      rStyArr[j] = r.chroma; rStyArr[j + 1] = r.swirlSpeed; rStyArr[j + 2] = r.seed; rStyArr[j + 3] = r.intensity;
      rCount++;
    }
    rGeo.instanceCount = rCount;
    ringBackMesh.visible = rCount > 0;
    ringGlowMesh.visible = rCount > 0;
    ringDistortMesh.visible = rCount > 0 && distortionEnabled;
    if (rCount > 0) {
      attrRPos.needsUpdate = true; attrRAxis.needsUpdate = true;
      attrRSt.needsUpdate = true; attrRSty.needsUpdate = true;
    }

    // 2) Wide Silky Volumetric Fluid Plasma-Wind Curtains
    let cCount = 0;
    for (let i = curtains.length - 1; i >= 0; i--) {
      const c = curtains[i];
      c.t += dt;
      const age = c.t - c.delay;
      if (age < 0) continue;
      if (age >= c.life) { curtains.splice(i, 1); continue; }
      const u = age / c.life;
      const ease = easeOutExpo(u);
      const isFin = c.mode > 1.5;
      const len = mix(c.len0, c.len1, ease);
      const rad = mix(c.rad0, c.rad1, isFin ? ease : easeOutQuart(u));
      const a = isFin
        ? Math.min(1, c.alpha) * smooth(0.0, 0.04, u)
        : c.alpha * smooth(0.0, 0.08, u) * (1.0 - smooth(c.chroma >= 1.9 ? 0.78 : 0.50, 1.0, u));
      c.spin += c.spinRate * dt;

      const j = cCount * 4;
      cPosArr[j] = c.x; cPosArr[j + 1] = c.y; cPosArr[j + 2] = c.z; cPosArr[j + 3] = len;
      cAxisArr[j] = c.ax; cAxisArr[j + 1] = c.ay; cAxisArr[j + 2] = c.az; cAxisArr[j + 3] = rad;
      cStArr[j] = a; cStArr[j + 1] = u; cStArr[j + 2] = c.spin; cStArr[j + 3] = c.mode;
      cStyArr[j] = c.chroma; cStyArr[j + 1] = c.twist; cStyArr[j + 2] = c.seed; cStyArr[j + 3] = c.flowSpeed;
      cCount++;
    }
    cGeo.instanceCount = cCount;
    curtainMesh.visible = cCount > 0;
    if (cCount > 0) {
      attrCPos.needsUpdate = true; attrCAxis.needsUpdate = true;
      attrCSt.needsUpdate = true; attrCSty.needsUpdate = true;
    }

    // 3) Organic Sinuous Electric Plasma Tendrils
    let aCount = 0;
    for (let i = arcs.length - 1; i >= 0; i--) {
      const ar = arcs[i];
      ar.t += dt;
      const age = ar.t - ar.delay;
      if (age < 0) continue;
      if (age >= ar.life) { arcs.splice(i, 1); continue; }
      const u = age / ar.life;
      const ease = easeOutQuart(u);
      const len = mix(ar.len0, ar.len1, ease);
      const rad = mix(ar.rad0, ar.rad1, ease);
      const a = ar.alpha * smooth(0.0, 0.12, u) * (1.0 - smooth(0.52, 1.0, u));

      const j = aCount * 4;
      aPosArr[j] = ar.x; aPosArr[j + 1] = ar.y; aPosArr[j + 2] = ar.z; aPosArr[j + 3] = len;
      aAxisArr[j] = ar.ax; aAxisArr[j + 1] = ar.ay; aAxisArr[j + 2] = ar.az; aAxisArr[j + 3] = rad;
      aStArr[j] = a; aStArr[j + 1] = u; aStArr[j + 2] = ar.phase; aStArr[j + 3] = 0;
      aStyArr[j] = ar.width * (1.0 - u * 0.35); aStyArr[j + 1] = ar.curl; aStyArr[j + 2] = ar.seed; aStyArr[j + 3] = ar.chroma;
      aCount++;
    }
    aGeo.instanceCount = aCount;
    arcMesh.visible = aCount > 0;
    if (aCount > 0) {
      attrAPos.needsUpdate = true; attrAAxis.needsUpdate = true;
      attrASt.needsUpdate = true; attrASty.needsUpdate = true;
    }

    // 4) Sculpted 3D Curved Ground Shockwaves + Air-Distortion Wake
    let gwCount = 0;
    for (const s of groundSlots) {
      if (!s.active) { s.mesh.visible = false; s.distortMesh.visible = false; continue; }
      s.active.t += dt;
      const age = s.active.t - s.active.delay;
      if (age < 0) { s.mesh.visible = false; s.distortMesh.visible = false; continue; }
      if (age >= s.active.life) { s.active = null; s.mesh.visible = false; s.distortMesh.visible = false; continue; }
      const u = age / s.active.life;
      const a = s.active.alpha * smooth(0.0, 0.08, u) * (1.0 - smooth(0.62, 1.0, u));
      s.mat.uniforms.uAge.value = u;
      s.mat.uniforms.uAlpha.value = a;
      const vis = a > 0.005;
      s.mesh.visible = vis;
      s.distortMesh.visible = vis && distortionEnabled;
      if (vis) gwCount++;
    }
    lastGroundCount = gwCount;

    // 5) Sleek Rounded-Head Crystalline Plasma Beams
    let bmCount = 0;
    for (let i = beams.length - 1; i >= 0; i--) {
      const b = beams[i];
      b.t += dt;
      const age = b.t - b.delay;
      if (age < 0) continue;
      if (age >= b.life) { beams.splice(i, 1); continue; }
      const u = age / b.life;
      const open = easeOutExpo(clamp(u * 10.0, 0, 1));
      const pinch = 1.0 - smooth(0.66, 1.0, u);
      const rad = b.rPeak * open * (0.14 + 0.86 * pinch);
      const lenNow = b.len * easeOutExpo(clamp(u * 8.0, 0, 1));
      const a = b.alpha * open * (1.0 - smooth(0.76, 1.0, u));

      const j = bmCount * 4;
      bmPosArr[j] = b.x; bmPosArr[j + 1] = b.y; bmPosArr[j + 2] = b.z; bmPosArr[j + 3] = lenNow;
      bmAxisArr[j] = b.ax; bmAxisArr[j + 1] = b.ay; bmAxisArr[j + 2] = b.az; bmAxisArr[j + 3] = rad;
      bmStArr[j] = a; bmStArr[j + 1] = u; bmStArr[j + 2] = b.chroma; bmStArr[j + 3] = b.styleMode;
      bmCount++;
    }
    bmGeo.instanceCount = bmCount;
    beamMesh.visible = bmCount > 0;
    if (bmCount > 0) {
      attrBmPos.needsUpdate = true; attrBmAxis.needsUpdate = true; attrBmSt.needsUpdate = true;
    }

    // 6) 3D Compression Shock Domes & Honeycomb Hex Shields
    let dmCount = 0;
    for (let i = domes.length - 1; i >= 0; i--) {
      const d = domes[i];
      d.t += dt;
      const age = d.t - d.delay;
      if (age < 0) continue;
      if (age >= d.life) { domes.splice(i, 1); continue; }
      const u = age / d.life;
      // (a liquid burst swells fast and slows, and is gone by being torn open, not by fading)
      const burst = d.mode > 1.5;
      const ease = burst ? easeOutExpo(u) : (d.mode > 0.5 ? easeOutBack(clamp(u * 4.0, 0, 1)) : easeOutExpo(u));
      const rad = mix(d.r0, d.r1, clamp(ease, 0, 1.08));
      const a = burst ? Math.min(1, d.alpha) * smooth(0.0, 0.04, u)
        : d.alpha * smooth(0.0, 0.08, u) * (1.0 - smooth(d.chroma >= 1.9 ? 0.78 : (d.mode > 0.5 ? 0.72 : 0.48), 1.0, u));

      const j = dmCount * 4;
      dmPosArr[j] = d.x; dmPosArr[j + 1] = d.y; dmPosArr[j + 2] = d.z; dmPosArr[j + 3] = rad;
      dmAxisArr[j] = d.ax; dmAxisArr[j + 1] = d.ay; dmAxisArr[j + 2] = d.az; dmAxisArr[j + 3] = d.squash;
      dmStArr[j] = a; dmStArr[j + 1] = u; dmStArr[j + 2] = d.mode; dmStArr[j + 3] = d.chroma;
      dmCount++;
    }
    dmGeo.instanceCount = dmCount;
    domeMesh.visible = dmCount > 0;
    domeDistortMesh.visible = dmCount > 0 && distortionEnabled;
    if (dmCount > 0) {
      attrDmPos.needsUpdate = true; attrDmAxis.needsUpdate = true; attrDmSt.needsUpdate = true;
    }

    // 7) Anamorphic Lens Flares, Speed-Streaks & Stardust Glints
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
        ? mix(st.size0, st.size1, easeOutExpo(clamp(u * 2.2, 0, 1))) * (1.0 - smooth(0.62, 1.0, u) * 0.55)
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

    // 8) Sculpted 3D Painted Crescent Slash-Arcs (two-pass so earlier dark-backing layers draw behind bright layers)
    for (let i = crescents.length - 1; i >= 0; i--) {
      const cr = crescents[i];
      cr.t += dt;
      if (cr.t - cr.delay >= cr.life) crescents.splice(i, 1);
    }
    let crCount = 0;
    for (let i = 0; i < crescents.length; i++) {
      const cr = crescents[i];
      const age = cr.t - cr.delay;
      if (age < 0) continue;
      const u = age / cr.life;
      const ease = easeOutQuart(u);
      const rad = mix(cr.r0, cr.r1, ease);
      const widthNow = cr.widthEnd !== null ? mix(cr.width, cr.widthEnd, u) : cr.width;
      const slide = cr.travel * ease;
      const spin = cr.spin0 + cr.spinRate * age;
      const a = cr.alpha * smooth(0.0, 0.06, u) * (1.0 - smooth(0.80, 1.0, u));

      const j = crCount * 4;
      crPosArr[j] = cr.x + cr.ax * slide;
      crPosArr[j + 1] = cr.y + cr.ay * slide;
      crPosArr[j + 2] = cr.z + cr.az * slide;
      crPosArr[j + 3] = rad;
      crAxisArr[j] = cr.ax; crAxisArr[j + 1] = cr.ay; crAxisArr[j + 2] = cr.az; crAxisArr[j + 3] = cr.roll;
      crGeomArr[j] = widthNow; crGeomArr[j + 1] = cr.arc; crGeomArr[j + 2] = cr.distort; crGeomArr[j + 3] = cr.glow;
      crStArr[j] = a; crStArr[j + 1] = u; crStArr[j + 2] = spin; crStArr[j + 3] = cr.chroma;
      crCount++;
    }
    crGeo.instanceCount = crCount;
    crescentMesh.visible = crCount > 0;
    if (crCount > 0) {
      attrCrPos.needsUpdate = true; attrCrAxis.needsUpdate = true;
      attrCrGeom.needsUpdate = true; attrCrSt.needsUpdate = true;
    }

    // 9) Sculpted 3D Painted Helical Vortex / Spirals
    let spCount = 0;
    for (let i = spirals.length - 1; i >= 0; i--) {
      const sp = spirals[i];
      sp.t += dt;
      const age = sp.t - sp.delay;
      if (age < 0) continue;
      if (age >= sp.life) { spirals.splice(i, 1); continue; }
      const u = age / sp.life;
      const ease = easeOutExpo(u);
      const h = mix(sp.h0, sp.h1, ease);
      const a = sp.alpha * smooth(0.0, 0.10, u) * (1.0 - smooth(0.80, 1.0, u));
      sp.spin += sp.spinRate * dt;

      const j = spCount * 4;
      spPosArr[j] = sp.x; spPosArr[j + 1] = sp.y; spPosArr[j + 2] = sp.z; spPosArr[j + 3] = h;
      spAxisArr[j] = sp.ax; spAxisArr[j + 1] = sp.ay; spAxisArr[j + 2] = sp.az; spAxisArr[j + 3] = sp.width;
      spGeomArr[j] = sp.r0; spGeomArr[j + 1] = sp.r1; spGeomArr[j + 2] = sp.turns; spGeomArr[j + 3] = sp.distort;
      spStArr[j] = a; spStArr[j + 1] = u; spStArr[j + 2] = sp.spin; spStArr[j + 3] = sp.chroma;
      spCount++;
    }
    spGeo.instanceCount = spCount;
    spiralMesh.visible = spCount > 0;
    if (spCount > 0) {
      attrSpPos.needsUpdate = true; attrSpAxis.needsUpdate = true;
      attrSpGeom.needsUpdate = true; attrSpSt.needsUpdate = true;
    }
  }

  const savedClearCol = new THREE.Color();
  function hasDistortion() {
    if (!distortionEnabled || !object.visible) return false;
    return rGeo.instanceCount > 0 || lastGroundCount > 0 || dmGeo.instanceCount > 0;
  }

  function renderDistortion(renderer, camera) {
    if (!hasDistortion()) return false;
    const prevTarget = renderer.getRenderTarget();
    const prevAuto = renderer.autoClear;
    const prevAlpha = renderer.getClearAlpha();
    renderer.getClearColor(savedClearCol);

    renderer.setRenderTarget(distortRT);
    renderer.autoClear = false;
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    renderer.render(distortScene, camera);

    renderer.setClearColor(savedClearCol, prevAlpha);
    renderer.autoClear = prevAuto;
    renderer.setRenderTarget(prevTarget);
    return true;
  }

  function warm(renderer) {
    const saved = [
      ringBackMesh.visible, ringGlowMesh.visible, ringDistortMesh.visible,
      curtainMesh.visible, arcMesh.visible, beamMesh.visible,
      domeMesh.visible, domeDistortMesh.visible, streakMesh.visible,
      crescentMesh.visible, spiralMesh.visible,
      ...groundSlots.map((s) => s.mesh.visible),
      ...groundSlots.map((s) => s.distortMesh.visible),
    ];
    ringBackMesh.visible = true; ringGlowMesh.visible = true; ringDistortMesh.visible = true;
    curtainMesh.visible = true; arcMesh.visible = true; beamMesh.visible = true;
    domeMesh.visible = true; domeDistortMesh.visible = true; streakMesh.visible = true;
    crescentMesh.visible = true; spiralMesh.visible = true;
    for (const s of groundSlots) { s.mesh.visible = true; s.distortMesh.visible = true; }
    rGeo.instanceCount = 1; cGeo.instanceCount = 1; aGeo.instanceCount = 1;
    bmGeo.instanceCount = 1; dmGeo.instanceCount = 1; stGeo.instanceCount = 1;
    crGeo.instanceCount = 1; spGeo.instanceCount = 1;
    rStArr[0] = 0; cStArr[0] = 0; aStArr[0] = 0; bmStArr[0] = 0; dmStArr[0] = 0; stStArr[0] = 0;
    crStArr[0] = 0; spStArr[0] = 0;
    const dummyCam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    renderer.compile(object, dummyCam);
    renderer.compile(distortScene, dummyCam);
    rGeo.instanceCount = 0; cGeo.instanceCount = 0; aGeo.instanceCount = 0;
    bmGeo.instanceCount = 0; dmGeo.instanceCount = 0; stGeo.instanceCount = 0;
    crGeo.instanceCount = 0; spGeo.instanceCount = 0;
    [ringBackMesh.visible, ringGlowMesh.visible, ringDistortMesh.visible,
      curtainMesh.visible, arcMesh.visible, beamMesh.visible,
      domeMesh.visible, domeDistortMesh.visible, streakMesh.visible,
      crescentMesh.visible, spiralMesh.visible] = saved;
    const nG = groundSlots.length;
    groundSlots.forEach((s, idx) => {
      s.mesh.visible = saved[11 + idx];
      s.distortMesh.visible = saved[11 + nG + idx];
    });
  }

  return {
    object,
    distortTexture: distortRT.texture,
    // Low-level reusable primitives
    ring,
    curtain,
    arc,
    groundRing,
    beam,
    dome,
    crescent,
    slashStack,
    spiral,
    flare,
    sparks,
    // 5 curated high-level presets
    muzzleStack,
    machTunnel,
    animeBlast,
    groundPress,
    impactDeflect,
    // Runtime utilities & Air-Distortion pass
    setHeightAt,
    setFog,
    setPalette,
    setDistortionEnabled,
    setDistortionSize,
    hasDistortion,
    renderDistortion,
    update,
    clear,
    warm,
    get stats() {
      return {
        rings: rGeo.instanceCount,
        curtains: cGeo.instanceCount,
        arcs: aGeo.instanceCount,
        groundWaves: lastGroundCount,
        beams: bmGeo.instanceCount,
        domes: dmGeo.instanceCount,
        crescents: crGeo.instanceCount,
        spirals: spGeo.instanceCount,
        streaks: stGeo.instanceCount,
      };
    },
  };
}
