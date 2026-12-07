/* ==========================================================================
   vfx-fire-spear.js  —  "The Earth Forges the Lance" (🔥 หอกไฟ) & ☀️ เสาแสง
   (7 Dec 2026: Rebuilt Fire's charged lance & release per docs/vfx-style.md:
      1) 🔱 หอกไฟ (The Earth Forges the Lance):
         - Held charge (Lv0 0s / Lv1 0.30s / Lv2 0.75s / Lv3 1.25s):
           No floating shoulder circle, no tier rings, no streams up her body.
           Cracks open at her feet via shared `vfx-ground-fracture.js` (slot 1)
           while the lance forms in her hand on `VFX_PALETTES.solar` +
           `VFX_DISSOLVE_GLSL`:
             Lv0: molten liquid fire, soft, not yet formed
             Lv1: liquid fire draws cleanly into the lance's shape
             Lv2: inward crack pulse arrives -> hardens to dark obsidian with
                  glowing gold seams + burst of forging sparks
             Lv3: second inward pulse -> razor blade edge burns white-hot
         - Release & Flight:
           Feet cracks cool to dark (~0.4 s); sleek forged lance flies with
           a short anime solar ribbon (`vfx-ribbon-trail.js`, style 'anime')
           and clear `airShear.cone` (no beam, no collars, no funnels).
         - Impact (target -> ground at its feet, or aim-to-ground <= 12 m):
           Drives into the earth; cracks race out (~0.25 s), flame curtains
           rise along them, staggered Ghibli smoke drifts out of the cracks;
           lance flares along its gold seams then erodes down into the earth.
      2) ☀️ เสาแสง (Solar Light Pillars, swipe up Lv.0–3: 1 / 3 / 5 / 7):
         Unchanged pillars; only its charge uses the new earth-forge charge
         and cools the feet cracks smoothly as it is cast.)

   One job: simulate & render Fire's charged forge-lance and Solar Pillars
   with 0 draws / 0 tris when idle and 0 shader compilations in play.
   ========================================================================== */
import * as THREE from 'three';
import {
  VFX_PALETTES,
  VFX_NOISE_GLSL,
  VFX_DISSOLVE_GLSL,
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
    { length: 2.58, radius: 0.064, speed: 38, range: 12.0, hitRadius: 0.68, hitPower: 0.85, crackR: 2.0, branches: 3, coreWeb: false, flameH: 0.52, flameScale: 0.76, heavy: false },
    { length: 2.88, radius: 0.070, speed: 42, range: 12.0, hitRadius: 0.80, hitPower: 1.10, crackR: 2.3, branches: 3, coreWeb: false, flameH: 0.68, flameScale: 0.84, heavy: false },
    { length: 3.22, radius: 0.076, speed: 46, range: 12.0, hitRadius: 0.94, hitPower: 1.45, crackR: 3.6, branches: 5, coreWeb: true,  flameH: 0.92, flameScale: 0.92, heavy: true  },
    { length: 3.54, radius: 0.084, speed: 50, range: 12.0, hitRadius: 1.08, hitPower: 1.85, crackR: 5.0, branches: 6, coreWeb: true,  flameH: 1.15, flameScale: 0.98, heavy: true  },
  ],
  erupt: [
    { vents: 1, zoneR: 0.0, ventR: 0.56, height: 10.5, centerScale: 1.00, stagger: 0.000 },
    { vents: 3, zoneR: 2.8, ventR: 0.48, height: 11.5, centerScale: 1.15, stagger: 0.095 },
    { vents: 5, zoneR: 3.9, ventR: 0.45, height: 12.5, centerScale: 1.24, stagger: 0.075 },
    { vents: 7, zoneR: 5.0, ventR: 0.42, height: 13.8, centerScale: 1.35, stagger: 0.062 },
  ],
};

// Held high in Vivi's right hand so the sculpted spearhead silhouettes boldly against the sky
const CHARGE_TILT = 0.42;
const HAND_GRIP_OFFSET = 0.24;
const PULSE_LEAD = 0.26; // inward crack heat pulse begins this many seconds before Lv2 & Lv3 arrive!
const MAX_CHARGE_STREAMS = 4; // NEVER more than 4 rising flame streams at once
const MAX_PILLARS = 14;
const MAX_RINGS = 32;
const MAX_SPARKS = 100;

const SOLAR_RAMP_GLSL = /* glsl */`
${VFX_NOISE_GLSL}
// Solar ramp derived strictly from VFX_PALETTES.solar (rich SDR contrast Bloom OFF + clean thin-seam HDR Bloom ON)
vec3 fsSolarRamp(float t) {
  vec3 ink   = vec3(${VFX_PALETTES.solar.deep.map((v) => v.toFixed(3)).join(', ')});
  vec3 crim  = vec3(${VFX_PALETTES.solar.secondary.map((v) => v.toFixed(3)).join(', ')});
  vec3 amber = vec3(${VFX_PALETTES.solar.primary.map((v) => v.toFixed(3)).join(', ')});
  vec3 core  = vec3(${VFX_PALETTES.solar.core.map((v) => v.toFixed(3)).join(', ')});
  vec3 c = mix(ink, crim, smoothstep(0.05, 0.30, t));
  c = mix(c, amber, smoothstep(0.28, 0.62, t));
  return mix(c, core, smoothstep(0.64, 0.96, t));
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
uniform float uTime, uForge, uErode;
varying vec3 vNorm, vView;
varying vec2 vUv;
varying float vPart, vDist;
${VFX_NOISE_GLSL}
void main() {
  vUv = uv;
  vPart = aPart;
  vec3 lp = position;

  // Lv0 (uForge ~0): liquid fire undulating & dripping downward;
  // Lv1 (uForge ~1): flowing/dripping molten lance taking sharp winged form;
  // Lv2-3 (uForge 2..3): hardened near-black volcanic obsidian!
  float liquid = 1.0 - smoothstep(0.05, 1.55, uForge);
  float wingGrow = smoothstep(0.26, 1.12, uForge);
  if (aPart > 0.5) {
    lp.x *= mix(0.20, 1.0, wingGrow);
    lp.z += (1.0 - wingGrow) * 0.08;
  }
  // Flowing upward flame swells + gravity-dripping magma beads sliding down the shaft (-v)
  float n1 = vfxFbm3(vec2(uv.x * 4.2 - uTime * 2.4, uv.y * 5.6 - uTime * 5.8)) - 0.5;
  float dripWave = vfxFbm3(vec2(uv.x * 6.8 + 1.7, uv.y * 7.8 + uTime * 4.2)) - 0.42;
  float bodyEnv = sin(uv.y * 3.14159265);
  float dripBulge = max(0.0, dripWave) * 0.42 * (1.0 - smoothstep(0.75, 0.98, uv.y));
  lp.xy *= 1.0 + (n1 * 0.28 + dripBulge) * liquid * bodyEnv;
  lp.x += sin(uv.y * 8.0 - uTime * 8.2) * 0.024 * liquid * bodyEnv;
  lp.y += cos(uv.y * 7.0 - uTime * 7.4) * 0.024 * liquid * bodyEnv;

  vec4 wp = modelMatrix * vec4(lp, 1.0);
  vNorm = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - wp.xyz);
  vec4 mv = viewMatrix * wp;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const LANCE_CORE_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uTime, uForge, uSeamFlare, uErode, uAlpha;
varying vec3 vNorm, vView;
varying vec2 vUv;
varying float vPart, vDist;
${SOLAR_RAMP_GLSL}
${VFX_DISSOLVE_GLSL}
${VFX_EDGE_GLSL}
void main() {
  vec3 cDeep = vec3(${VFX_PALETTES.solar.deep.map((v) => v.toFixed(3)).join(', ')});
  vec3 cSec  = vec3(${VFX_PALETTES.solar.secondary.map((v) => v.toFixed(3)).join(', ')});
  vec3 cPri  = vec3(${VFX_PALETTES.solar.primary.map((v) => v.toFixed(3)).join(', ')});
  vec3 cCore = vec3(${VFX_PALETTES.solar.core.map((v) => v.toFixed(3)).join(', ')});

  float fres = vfxFresnel(vNorm, vView, 2.2);
  vec3 keyDir = normalize(vec3(0.35, 0.85, 0.42));
  float ndl = dot(normalize(vNorm), keyDir);
  float celLit = ndl > 0.48 ? 1.0 : (ndl > 0.02 ? 0.55 : 0.20);

  // Dual-layer UV scrolling: fast rising fire tongues + slower gravity-dripping magma rivulets
  vec2 uvUp   = vec2(vUv.x * 3.8 + uTime * 0.55, vUv.y * 5.6 - uTime * 5.6);
  vec2 uvDrip = vec2(vUv.x * 6.4 - uTime * 0.25, vUv.y * 8.4 + uTime * 3.4);
  float flowUp   = vfxFbm3(uvUp);
  float flowDrip = vfxFbm3(uvDrip + vec2(flowUp * 0.55, -flowUp * 0.35));
  float voro     = vfxVoronoi(vec2(vUv.x * 5.4, vUv.y * 8.8) + vec2(flowUp * 0.28));

  // Directional erosion when planted in the ground (erodes downward into earth!)
  float erodeMask = 1.0;
  float erodeSeam = 0.0;
  if (uErode > 0.004) {
    float dirCoord = clamp(vUv.y * 0.78 + (1.0 - vPart) * 0.22, 0.0, 1.0);
    float eNoise = clamp(flowUp * 0.38 + flowDrip * 0.28 + (1.0 - smoothstep(0.12, 0.66, voro)) * 0.44, 0.0, 1.0);
    erodeMask = vfxDirErode(1.0, dirCoord, eNoise, uErode, 0.62, 0.88);
    if (erodeMask <= 0.008) discard;
    erodeSeam = vfxDirErodeSeam(1.0, dirCoord, eNoise, uErode, 0.62, 0.88);
  }

  float liquid  = 1.0 - smoothstep(0.05, 1.35, uForge);
  float harden  = smoothstep(1.42, 2.02, uForge);
  float edgeHot = smoothstep(2.34, 2.98, uForge);

  // ---- Stage 0-1: Flowing, Dripping Liquid Fire (NEVER a flat orange sheet!) ----
  // Dark cooling crust pockets contrasting with fast flowing/dripping white-gold rivulets
  float rivulet = smoothstep(0.46, 0.82, flowDrip * 0.62 + flowUp * 0.52);
  float dripDrop = smoothstep(0.58, 0.86, flowDrip) * (1.0 - smoothstep(0.72, 0.98, vUv.y));
  float moltenField = clamp(flowUp * 0.44 + flowDrip * 0.42 + rivulet * 0.28 - fres * 0.24, 0.0, 1.0);
  // Carved cel-tongue openings near tail & flanks so liquid fire looks fluid and dripping
  float liqCut = mix(1.0, smoothstep(0.24, 0.56, moltenField + smoothstep(0.18, 0.80, vUv.y) * 0.22), liquid * 0.82);
  if (liqCut <= 0.02) discard;
  vec3 moltenCol = mix(cDeep * 0.42, cSec * 0.92, smoothstep(0.12, 0.36, moltenField));
  moltenCol = mix(moltenCol, cPri * 1.12, smoothstep(0.38, 0.68, moltenField));
  moltenCol = mix(moltenCol, cCore * 1.38, clamp(smoothstep(0.70, 0.94, moltenField) + dripDrop * 0.65, 0.0, 1.0));
  // Crisp dark volcanic-ember ink contour on liquid flanks so it reads vividly against bright sky!
  moltenCol = mix(moltenCol, cDeep * 0.52, fres * 0.68);
  moltenCol = min(moltenCol, vec3(1.36));

  // ---- Stage 2-3: Near-Black Volcanic Obsidian + Glowing Gold Seams + Lv3 White-Hot Edge ----
  // Wide obsidian faces stay near-black (< 0.28) so selective HDR bloom NEVER blurs the body!
  vec3 obsShadow = vec3(0.022, 0.016, 0.020);
  vec3 obsMid    = vec3(0.055, 0.036, 0.038);
  vec3 obsLit    = vec3(0.155, 0.088, 0.078);
  vec3 obsidian  = mix(obsShadow, obsMid, smoothstep(0.18, 0.60, celLit));
  obsidian = mix(obsidian, obsLit, smoothstep(0.68, 0.98, celLit) * 0.75 + fres * 0.22);

  // Crisp glowing molten-gold seams along fuller channels, guard joint & volcanic veins
  float ridge = pow(max(1e-4, abs(cos(vUv.x * 12.56637))), 11.0);
  float bladeZone  = smoothstep(0.45, 0.65, vUv.y);
  float tipZone    = smoothstep(0.84, 0.99, vUv.y);
  float guardJoint = exp(-pow((vUv.y - 0.50) * 20.0, 2.0));
  float crackLine  = (1.0 - smoothstep(0.015, 0.075, voro)) * (0.50 + 0.50 * flowDrip);

  float seamMask;
  float edgeMask;
  if (vPart > 0.5) {
    float wingEdge = 1.0 - pow(max(1e-4, 1.0 - abs(vUv.x - 0.5) * 2.0), 4.5);
    float wingTip  = smoothstep(0.78, 0.99, vUv.y);
    seamMask = clamp(crackLine * 0.62 + (1.0 - smoothstep(0.0, 0.14, vUv.y)) * 0.72 + wingEdge * 0.34, 0.0, 1.0);
    edgeMask = clamp(wingEdge * 0.88 + wingTip * 0.90, 0.0, 1.0);
  } else {
    seamMask = clamp(ridge * (0.55 + 0.55 * bladeZone) + guardJoint * 0.85 + crackLine * 0.66, 0.0, 1.0);
    edgeMask = clamp(ridge * bladeZone * 0.94 + tipZone * 0.98, 0.0, 1.0);
  }

  // Only thin seams and the Lv3 edge go over ~2.0 HDR: rich molten GOLD seams at Lv2, WHITE-HOT cutting edge at Lv3!
  float seamBoost = 1.08 + uSeamFlare * 0.65;
  float thinSeam = smoothstep(0.56, 0.84, seamMask * (0.90 + 0.22 * uSeamFlare));
  vec3 goldLow  = vec3(1.65, 0.72, 0.08);
  vec3 goldHigh = vec3(2.25, 1.48, 0.26);
  vec3 seamCol = mix(goldLow, goldHigh, clamp(smoothstep(0.62, 0.92, seamMask) + uSeamFlare * 0.32, 0.0, 1.0));

  vec3 forgedCol = mix(obsidian, seamCol * seamBoost, thinSeam);

  // Lv3 white-hot cutting edge & spear point (strictly thin razor edges & tip; wide obsidian faces stay near-black!)
  float hotEdge = smoothstep(0.68, 0.93, edgeMask) * edgeHot;
  vec3 whiteHot = mix(vec3(2.25, 1.62, 0.55), cCore * 2.50, smoothstep(0.28, 0.82, hotEdge));
  forgedCol = mix(forgedCol, whiteHot, clamp(hotEdge * 0.96, 0.0, 0.98));

  // Blend liquid fire -> hardened near-black obsidian-gold lance cleanly
  vec3 col = mix(moltenCol, forgedCol, harden);

  // Sizzling directional erosion frontier seam as lance drains down into the earth
  if (erodeSeam > 0.01) {
    col = mix(col, cCore * 2.20, clamp(erodeSeam * 1.20, 0.0, 1.0));
  }

  float endTaper = smoothstep(0.0, 0.03, vUv.y) * (1.0 - smoothstep(0.97, 1.0, vUv.y));
  float a = clamp(uAlpha * liqCut * erodeMask * (0.95 + 0.05 * endTaper), 0.0, 1.0);
  if (a <= 0.01) discard;
  float fd = uFogD * vDist;
  float fogF = clamp(1.0 - exp(-(fd * fd)), 0.0, 0.88);
  col = mix(min(col, vec3(2.55)), uFog, fogF);
  gl_FragColor = vec4(col, a);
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
  getCrackTips = null,
  fog = { colour: new THREE.Color(0xc7d2de), density: 0.0045 },
  sunDir = new THREE.Vector3(0.45, 0.85, 0.35).normalize(),
  ribbons = null,
  circles = null,
  waves = null,
  onCast = null,
  onChargeTick = null,
  onChargePulse = null,
  onChargeStep = null,
  onChargeEnd = null,
  onStreamLaunch = null,
  onStreamArrive = null,
  onFly = null,
  onDummyHit = null,
  onLanceImpact = null,
  onImpactAftermath = null,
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
  const uForge = { value: 0 };
  const uSeamFlare = { value: 0 };
  const uErode = { value: 0 };
  const uCoreAlpha = { value: 0 };

  // ---- 1. Sculpted 3D Earth-Forged Lance (0 draws idle; zero spiral ribbons!)
  const lanceGroup = new THREE.Group();
  lanceGroup.visible = false;

  const coreMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD, uTime, uForge, uSeamFlare, uErode, uAlpha: uCoreAlpha },
    vertexShader: LANCE_CORE_VS,
    fragmentShader: LANCE_CORE_FS,
    transparent: true,
    side: THREE.DoubleSide,
  });
  const coreMesh = new THREE.Mesh(buildSolarLanceGeo(), coreMat);
  coreMesh.frustumCulled = false;

  lanceGroup.add(coreMesh);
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
  let plantedLance = null;
  const pillars = [];
  const rings = [];
  const sparks = [];

  // Reusable temporaries
  const vHand = new THREE.Vector3();
  const vFeet = new THREE.Vector3();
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
    return out.set(Math.sin(yaw), -0.14, Math.cos(yaw)).normalize();
  }

  function orientLance(posVec, dirVec, level, size, forgeVal, seamFlareVal, erodeVal, alpha) {
    const tier = FIRE_SPEAR_TIERS.lance[level] || FIRE_SPEAR_TIERS.lance[3];
    const L = tier.length * size;
    const R = tier.radius * size;
    lanceGroup.visible = true;
    lanceGroup.position.copy(posVec);
    qTmp.setFromUnitVectors(vTmp.set(0, 0, 1), dirVec);
    lanceGroup.quaternion.copy(qTmp);
    lanceGroup.scale.set(R / 0.095, R / 0.095, L / 1.24);
    uForge.value = forgeVal;
    uSeamFlare.value = seamFlareVal;
    uErode.value = erodeVal;
    uCoreAlpha.value = alpha;
  }

  const chargeStreams = [];
  const impactStreams = [];
  const vUAxis = new THREE.Vector3();
  const vVAxis = new THREE.Vector3();
  const vStreamPt = new THREE.Vector3();
  const vP0 = new THREE.Vector3();
  const vP1 = new THREE.Vector3();
  const vP2 = new THREE.Vector3();
  const vP3 = new THREE.Vector3();
  let streamSectorIdx = 0;

  function endChargeStreams() {
    for (let i = chargeStreams.length - 1; i >= 0; i--) {
      const st = chargeStreams[i];
      if (ribbons && st.rid) ribbons.end(st.rid);
    }
    chargeStreams.length = 0;
  }

  function endImpactStreams() {
    for (let i = impactStreams.length - 1; i >= 0; i--) {
      const st = impactStreams[i];
      if (ribbons && st.rid) ribbons.end(st.rid);
    }
    impactStreams.length = 0;
  }

  function evalImpactStream(st, u, out) {
    // Fast-in, slow-out swirl + organic hourglass flame silhouette coiling up around the planted lance!
    const uSwirl = 1.0 - Math.pow(1.0 - u, 1.48);
    const y = st.gy + 0.05 + st.maxH * Math.pow(u, 0.78);
    let r;
    if (u < 0.28) {
      const t0 = smoothstep(0.0, 0.28, u);
      r = lerp(st.rStart, st.rWaist, t0);
    } else if (u < 0.72) {
      const t1 = (u - 0.28) / 0.44;
      r = lerp(st.rWaist, st.rWaist * 1.12, t1);
    } else {
      const t2 = smoothstep(0.72, 1.0, u);
      r = lerp(st.rWaist * 1.12, st.rTop, t2);
    }
    r += Math.sin(u * 8.5 + st.phase) * 0.09 * st.k * Math.sin(u * Math.PI);
    const ang = st.baseAng + st.spinSign * st.turns * TAU * uSwirl;
    return out.set(st.gx + Math.cos(ang) * r, y, st.gz + Math.sin(ang) * r);
  }

  function spawnImpactSpiral(groundPos, level, k) {
    if (!ribbons) return;
    endImpactStreams();
    const [gx, gy, gz] = groundPos;
    const lv = clamp(level | 0, 0, 3);
    const count = lv >= 3 ? 4 : (lv === 2 ? 3 : 2);
    const baseYaw = rand(0, TAU);

    for (let i = 0; i < count; i++) {
      const baseAng = baseYaw + (i / count) * TAU + (rand() - 0.5) * 0.25;
      const maxH = (
        lv >= 3 ? (3.30 + rand() * 0.45) :
        lv === 2 ? (2.55 + rand() * 0.35) :
        lv === 1 ? (1.90 + rand() * 0.25) : (1.50 + rand() * 0.20)
      ) * k;
      const rStart = (
        lv >= 3 ? (1.95 + rand() * 0.75) :
        lv === 2 ? (1.45 + rand() * 0.55) :
        (0.95 + rand() * 0.35)
      ) * k;
      const rWaist = (0.72 + rand() * 0.22) * k;
      const rTop = (
        lv >= 3 ? (1.35 + rand() * 0.35) :
        lv === 2 ? (1.05 + rand() * 0.25) : (0.72 + rand() * 0.20)
      ) * k;
      const width = (lv >= 3 ? 0.56 : (lv === 2 ? 0.48 : 0.38)) * k;
      const turns = lv >= 3 ? 1.15 : (lv === 2 ? 1.05 : 0.90);
      const dur = (lv >= 3 ? 0.38 : (lv === 2 ? 0.34 : 0.30)) + rand() * 0.05;
      const life = lv >= 3 ? 0.46 : (lv === 2 ? 0.40 : 0.34);

      impactStreams.push({
        rid: 0,
        gx, gy, gz, k,
        baseAng,
        spinSign: 1,
        turns,
        maxH,
        rStart,
        rWaist,
        rTop,
        width,
        life,
        delay: i * 0.032,
        t: 0,
        dur,
        phase: rand() * TAU,
      });
    }
  }

  function stepImpactStreams(dt) {
    if (!ribbons || !impactStreams.length) return;
    for (let i = impactStreams.length - 1; i >= 0; i--) {
      const st = impactStreams[i];
      let stepDt = dt;
      if (st.delay > 0) {
        st.delay -= stepDt;
        if (st.delay > 0) continue;
        stepDt = Math.max(1e-4, -st.delay);
        st.delay = 0;
      }
      if (!st.rid) {
        st.rid = ribbons.begin({ palette: 'solar', style: 'anime', width: st.width, life: st.life, minStep: 0.05 });
        if (!st.rid) { impactStreams.splice(i, 1); continue; }
        evalImpactStream(st, 0, vStreamPt);
        ribbons.push(st.rid, arrOf(vStreamPt));
      }
      const prevT = st.t;
      const nextT = Math.min(st.dur, prevT + stepDt);
      const subSteps = Math.max(1, Math.ceil((nextT - prevT) / 0.018));
      for (let s = 1; s <= subSteps; s++) {
        const u = clamp(lerp(prevT, nextT, s / subSteps) / st.dur, 0, 1);
        evalImpactStream(st, u, vStreamPt);
        ribbons.push(st.rid, arrOf(vStreamPt));
      }
      st.t = nextT;
      if (st.t >= st.dur) {
        ribbons.end(st.rid);
        impactStreams.splice(i, 1);
      }
    }
  }

  function endFlyRibbons() {
    if (!ribbons || !flyingLance) return;
    if (flyingLance.rFire) { ribbons.end(flyingLance.rFire); flyingLance.rFire = 0; }
  }

  function dropLance(reason = 'abort') {
    if (!heldLance) return;
    const h = heldLance;
    const feetVec = h.feet ? resolveVec(h.feet, vFeet) : vFeet.copy(h.feetFallback);
    endChargeStreams();
    heldLance = null;
    onChargeEnd?.(arrOf(feetVec), { reason, level: h.level });
    if (!flyingLance && !plantedLance) lanceGroup.visible = false;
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

  /** Build orthonormal basis (vUAxis, vVAxis) perpendicular to lanceDir for Lv3 single-turn helix wind. */
  function lanceOrthoBasis(dir) {
    if (Math.abs(dir.y) < 0.92) vUAxis.set(0, 1, 0).cross(dir).normalize();
    else vUAxis.set(1, 0, 0).cross(dir).normalize();
    vVAxis.crossVectors(dir, vUAxis).normalize();
  }

  /** Evaluate a rising painted flame stream curving OUTSIDE Vivi (never across her body or legs) into the lance. */
  function evalChargeStream(st, u, feetVec, lanceCenter, lanceDir, yaw, L, k, out) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = -Math.cos(yaw), rz = Math.sin(yaw);

    vP0.set(st.sx, st.sy, st.sz);
    let ox = st.sx - feetVec.x;
    let oz = st.sz - feetVec.z;
    const dist0 = Math.hypot(ox, oz) || 1;
    ox /= dist0;
    oz /= dist0;

    // Right-hand side dot: positive = right side of Vivi (same side as lance), negative = left side
    const rightDot = ox * rx + oz * rz;
    const clearR = Math.max(1.18 * k, dist0 * 1.12);

    // P1: rises cleanly upward & outward from the crack end (never near her legs)
    vP1.set(
      feetVec.x + ox * clearR,
      feetVec.y + (rightDot >= -0.15 ? 1.15 : 1.38) * k,
      feetVec.z + oz * clearR,
    );

    if (st.wind) {
      // Lv3: approach outer flank (u 0..0.54), then wind ONCE smoothly around the elevated lance (u 0.54..1.0)!
      lanceOrthoBasis(lanceDir);
      const windU0 = 0.54;
      const entryRad = 0.30 * k;
      const entryS = -0.14 * L;
      const ca0 = Math.cos(st.phase), sa0 = Math.sin(st.phase);
      vP3.copy(lanceCenter)
        .addScaledVector(lanceDir, entryS)
        .addScaledVector(vUAxis, ca0 * entryRad)
        .addScaledVector(vVAxis, sa0 * entryRad);

      if (u <= windU0) {
        const bu = clamp(u / windU0, 0, 1);
        if (rightDot >= -0.15) {
          vP2.set(
            lanceCenter.x + rx * 0.68 * k - fx * 0.16 * k,
            Math.max(feetVec.y + 1.92 * k, lanceCenter.y - 0.15 * k),
            lanceCenter.z + rz * 0.68 * k - fz * 0.16 * k,
          );
        } else {
          // Left-side cracks sweep wide & high behind her shoulder, never crossing her torso!
          vP2.set(
            feetVec.x + ox * 0.85 * k - fx * 0.52 * k,
            feetVec.y + 2.38 * k,
            feetVec.z + oz * 0.85 * k - fz * 0.52 * k,
          );
        }
        const omt = 1 - bu;
        out.set(0, 0, 0)
          .addScaledVector(vP0, omt * omt * omt)
          .addScaledVector(vP1, 3 * omt * omt * bu)
          .addScaledVector(vP2, 3 * omt * bu * bu)
          .addScaledVector(vP3, bu * bu * bu);
      } else {
        const wu = clamp((u - windU0) / (1 - windU0), 0, 1);
        const ang = st.phase + st.windSign * wu * TAU; // exactly 1 full smooth turn around the lance!
        const rad = lerp(entryRad, 0.025 * k, Math.pow(wu, 1.35));
        const along = lerp(entryS, 0.46 * L, wu);
        const ca = Math.cos(ang), sa = Math.sin(ang);
        out.copy(lanceCenter)
          .addScaledVector(lanceDir, along)
          .addScaledVector(vUAxis, ca * rad)
          .addScaledVector(vVAxis, sa * rad);
        return out;
      }
    } else {
      // Lv1-2: smooth sweeping flame tongue arching wide around Vivi straight into the lance's gold seams!
      vP3.copy(lanceCenter).addScaledVector(lanceDir, st.seamTarget * L);
      if (rightDot >= -0.15) {
        vP2.set(
          lanceCenter.x + rx * 0.72 * k - fx * 0.14 * k,
          Math.max(feetVec.y + 1.85 * k, lanceCenter.y - 0.12 * k),
          lanceCenter.z + rz * 0.72 * k - fz * 0.14 * k,
        );
      } else {
        vP2.set(
          feetVec.x + ox * 0.90 * k - fx * 0.54 * k,
          feetVec.y + 2.34 * k,
          feetVec.z + oz * 0.90 * k - fz * 0.54 * k,
        );
      }
      const omt = 1 - u;
      out.set(0, 0, 0)
        .addScaledVector(vP0, omt * omt * omt)
        .addScaledVector(vP1, 3 * omt * omt * u)
        .addScaledVector(vP2, 3 * omt * u * u)
        .addScaledVector(vP3, u * u * u);
    }

    // Hard cylindrical body-clearance push: GUARANTEES streams go round Vivi, NEVER across her body or legs!
    if (out.y < feetVec.y + 1.88 * k) {
      const dx = out.x - feetVec.x;
      const dz = out.z - feetVec.z;
      const d = Math.hypot(dx, dz);
      const minR = 0.92 * k;
      if (d < minR) {
        const px = d > 0.04 ? dx / d : ox;
        const pz = d > 0.04 ? dz / d : oz;
        out.x = feetVec.x + px * minR;
        out.z = feetVec.z + pz * minR;
      }
    }
    return out;
  }

  function spawnChargeStream(h, feetVec, lanceCenter, lanceDir, L, wind) {
    if (!ribbons || chargeStreams.length >= MAX_CHARGE_STREAMS) return;
    const k = h.size;
    const tips = typeof getCrackTips === 'function' ? getCrackTips() : [];
    let sx, sy, sz;
    if (tips && tips.length > 0) {
      const pick = tips[streamSectorIdx % tips.length];
      streamSectorIdx++;
      sx = pick.x;
      sy = pick.y + 0.04;
      sz = pick.z;
    } else {
      // Fallback outer crack end strictly clear of her legs
      const ang = h.yaw + ((streamSectorIdx % 4) * 1.55 - 0.65) + (rand() - 0.5) * 0.35;
      streamSectorIdx++;
      const rad = (1.15 + rand() * 0.65) * k;
      sx = feetVec.x + Math.cos(ang) * rad;
      sz = feetVec.z + Math.sin(ang) * rad;
      sy = heightAt(sx, sz) + 0.04;
    }

    const width = (0.31 + h.level * 0.025) * k;
    const rid = ribbons.begin({ palette: 'solar', style: 'anime', width, life: wind ? 0.42 : 0.36, minStep: 0.05 });
    if (!rid) return;

    const st = {
      rid,
      sx, sy, sz,
      t: 0,
      dur: wind ? (0.56 + rand() * 0.12) : (0.42 + rand() * 0.10),
      wind: !!wind,
      windSign: (streamSectorIdx % 2 === 0) ? 1 : -1,
      phase: rand() * TAU,
      seamTarget: lerp(0.02, 0.38, rand()),
      level: h.level,
    };
    ribbons.push(rid, [sx, sy, sz]);
    chargeStreams.push(st);
    onStreamLaunch?.([sx, sy, sz], { level: h.level, size: k, wound: !!wind });
  }

  function stepChargeStreams(dt, h, feetVec, lanceCenter, lanceDir, L) {
    if (!ribbons) return;
    const k = h.size;

    // Target stream count by tier (NEVER more than 4 at once: Lv1=2, Lv2=3..4, Lv3=3..4 winding round lance!)
    if (!h.releasing && h.level >= 1) {
      const targetN = h.level === 1 ? 2 : (h.level === 2 ? 3 : 4);
      h.streamCd -= dt;
      if (chargeStreams.length < targetN && h.streamCd <= 0) {
        spawnChargeStream(h, feetVec, lanceCenter, lanceDir, L, h.level >= 3);
        h.streamCd = h.level === 1 ? 0.14 : (h.level === 2 ? 0.10 : 0.09);
      }
    }

    // Advance active streams with fine sub-steps so curved arcs stay ultra-smooth at any dt
    for (let i = chargeStreams.length - 1; i >= 0; i--) {
      const st = chargeStreams[i];
      const prevT = st.t;
      const nextT = Math.min(st.dur, prevT + dt);
      const subSteps = Math.max(1, Math.ceil((nextT - prevT) / 0.022));
      for (let s = 1; s <= subSteps; s++) {
        const stT = lerp(prevT, nextT, s / subSteps);
        const u = clamp(stT / st.dur, 0, 1);
        evalChargeStream(st, u, feetVec, lanceCenter, lanceDir, h.yaw, L, k, vStreamPt);
        ribbons.push(st.rid, arrOf(vStreamPt));
      }
      st.t = nextT;
      if (st.t >= st.dur) {
        ribbons.end(st.rid);
        chargeStreams.splice(i, 1);
        // Each arriving stream brightens the lance's gold seams; at Lv3, drives edge white-hot!
        h.seamFlare = Math.min(2.15, h.seamFlare + (st.level >= 3 ? 0.95 : 0.72));
        if (st.wind) h.lv3EdgeLit = Math.min(1.0, h.lv3EdgeLit + 0.55);
        onStreamArrive?.(arrOf(vStreamPt), { level: st.level, size: k, wound: st.wind });
      }
    }
  }

  // ---- 1. "The Earth Forges the Lance" (`lance`, `aimLance`, `releaseLance`) ----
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
    dropLance('restart');
    if (flyingLance) { endFlyRibbons(); flyingLance = null; }
    plantedLance = null;

    const fPos = feet ? resolveVec(feet, new THREE.Vector3()) : new THREE.Vector3(pos[0], heightAt(pos[0], pos[2]), pos[2]);
    fPos.y = heightAt(fPos.x, fPos.z);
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
      forge: 0,
      seamFlare: 0,
      lv3EdgeLit: 0,
      streamCd: 0,
      pulse2Sent: false,
      pulse3Sent: false,
      yaw,
      size,
      feet,
      feetFallback: fPos,
      posFallback: pos,
      getHand,
      hasTarget: !!tVec,
      targetVec: tVec ? tVec.clone() : new THREE.Vector3(),
      aimDir: dir0.clone(),
    };
    onCast?.(arrOf(handPos), arrOf(dir0), { kind: 'charge', feet: arrOf(fPos), level: 0, fullCharge, size });
    stepHeldLance(0);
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
    endChargeStreams();
    const handPos = resolveHand(h.getHand, 'R', h.posFallback, vHand);
    const feetVec = h.feet ? resolveVec(h.feet, vFeet) : vFeet.copy(h.feetFallback);
    // Dim her feet cracks immediately as the throw begins (half in 0.1 s, gone by 0.6 s)!
    onChargeEnd?.(arrOf(feetVec), { reason: 'throw', level: h.level });
    onCast?.(arrOf(handPos), arrOf(h.aimDir), { kind: 'lanceThrow', feet: arrOf(feetVec), level: h.level, leaves: throwHit });
    return h.level;
  }

  function computeGroundTarget(from, yaw, targetVec, maxRange) {
    // If aimed at a dummy/target within range, drive into the ground right past its feet
    if (targetVec) {
      const dx = targetVec.x - from.x;
      const dz = targetVec.z - from.z;
      const horiz = Math.hypot(dx, dz);
      if (horiz > 0.35 && horiz <= maxRange + 2.5) {
        const ux = dx / horiz, uz = dz / horiz;
        const gx = targetVec.x + ux * 0.58;
        const gz = targetVec.z + uz * 0.58;
        return new THREE.Vector3(gx, heightAt(gx, gz), gz);
      }
    }
    // Otherwise: where her aim meets the ground, no further than maxRange (~12 m) so it is always seen!
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const dist = Math.min(maxRange, 9.6);
    const gx = from.x + fx * dist;
    const gz = from.z + fz * dist;
    return new THREE.Vector3(gx, heightAt(gx, gz), gz);
  }

  function stepHeldLance(dt) {
    if (!heldLance) return;
    const h = heldLance;
    const k = h.size;
    h.t += dt;
    if (h.releasing) h.throwT += dt;

    const feetVec = h.feet ? resolveVec(h.feet, vFeet) : vFeet.copy(h.feetFallback);
    const feetY = heightAt(feetVec.x, feetVec.z);
    feetVec.y = feetY;
    const feetArr = [feetVec.x, feetY, feetVec.z];
    const handPos = resolveHand(h.getHand, 'R', h.posFallback, vHand);
    const aimTarget = h.hasTarget ? h.targetVec : null;
    aimVector(handPos, aimTarget, h.yaw, h.aimDir);

    const [g1, g2, g3] = FIRE_SPEAR_TIERS.chargeGrows;
    if (!h.releasing) {
      // Launch inward heat pulses along the cracks so each wave arrives at her feet right on Lv2 & Lv3!
      if (!h.pulse2Sent && h.t >= g2 - PULSE_LEAD) {
        h.pulse2Sent = true;
        onChargePulse?.(feetArr, { targetLevel: 2, duration: PULSE_LEAD, strength: 1.25 });
      }
      if (!h.pulse3Sent && h.t >= g3 - PULSE_LEAD) {
        h.pulse3Sent = true;
        onChargePulse?.(feetArr, { targetLevel: 3, duration: PULSE_LEAD, strength: 1.45 });
      }

      let lv = 0;
      for (const g of FIRE_SPEAR_TIERS.chargeGrows) if (h.t >= g) lv++;
      if (lv > h.level) {
        h.level = lv;
        h.streamCd = 0; // spawn rising flame stream immediately on tier-up!
        if (lv >= 2) h.seamFlare = lv === 3 ? 1.65 : 1.45;
        onChargeStep?.(arrOf(handPos), lv, { feet: feetArr, size: k });
      }
    }

    // Smooth forge progression:
    //   Lv0 (0..0.30s): 0.0 -> 0.42 (flowing liquid fire, unformed)
    //   Lv1 (0.30..0.75s): 0.56 -> 1.28 (dripping liquid fire forming into winged lance)
    //   Lv2 (0.75..1.25s): snaps to 2.15 (near-black obsidian + glowing gold seams!)
    //   Lv3 (>=1.25s): rises to 3.00 as winding streams enter (edge burns white-hot!)
    let targetForge;
    if (h.level === 0) targetForge = lerp(0.0, 0.42, clamp(h.t / Math.max(0.05, g1), 0, 1));
    else if (h.level === 1) targetForge = lerp(0.56, 1.28, clamp((h.t - g1) / Math.max(0.05, g2 - g1), 0, 1));
    else if (h.level === 2) targetForge = 2.15;
    else {
      const lv3Time = clamp((h.t - g3) / 0.42, 0, 1);
      targetForge = lerp(2.38, 3.0, Math.max(h.lv3EdgeLit, lv3Time * 0.85));
    }

    h.forge += (targetForge - h.forge) * Math.min(1, dt * (h.level >= 2 ? 14.0 : 8.0));
    h.seamFlare = Math.max(0, h.seamFlare - dt * 2.2);

    // Report charge progress to drive compact ~2 m cracks at her feet (restrained so the lance & hit stay the star!)
    if (!h.releasing) {
      let spread, heat, flameScale;
      if (h.level === 0) {
        const u0 = clamp(h.t / Math.max(0.05, g1), 0, 1);
        spread = lerp(0.16, 0.28, u0);      // 2 short cracks ~0.6 m
        heat = lerp(0.40, 0.54, u0);        // dull red glow
        flameScale = 0.0;
      } else if (h.level === 1) {
        const u1 = clamp((h.t - g1) / Math.max(0.05, g2 - g1), 0, 1);
        spread = lerp(0.36, 0.56, u1);      // branching ~1.1 m
        heat = lerp(0.62, 0.86, u1);
        flameScale = lerp(0.0, 0.14, u1);
      } else if (h.level === 2) {
        const u2 = clamp((h.t - g2) / Math.max(0.05, g3 - g2), 0, 1);
        spread = lerp(0.68, 0.82, u2);      // compact web ~1.6 m
        heat = lerp(0.92, 1.04, u2);
        flameScale = lerp(0.24, 0.36, u2);  // clean low flames along cracks
      } else {
        const u3 = clamp((h.t - g3) / 0.32, 0, 1);
        spread = lerp(0.88, 1.00, u3);      // compact Lv3 web ~2.0 m
        heat = lerp(1.04, 1.12, u3);
        flameScale = lerp(0.42, 0.58, u3);  // keeps her legs clean while rising streams steal the eye!
      }
      onChargeTick?.(feetArr, arrOf(handPos), { t: h.t, dt, level: h.level, forge: h.forge, spread, heat, flameScale, size: k });
    }

    const tier = FIRE_SPEAR_TIERS.lance[h.level] || FIRE_SPEAR_TIERS.lance[3];
    const throwU = h.releasing ? clamp(h.throwT / Math.max(0.02, h.throwHit), 0, 1) : 0;
    vAim.copy(h.aimDir);
    vAim.y += CHARGE_TILT * (1 - throwU);
    vAim.normalize();
    // Hold the 1.2x larger lance high and clear to her right so the spearhead frames boldly against the sky!
    const gripShift = lerp(HAND_GRIP_OFFSET + 0.06, HAND_GRIP_OFFSET + 0.44, throwU) * tier.length * k;
    const rx = -Math.cos(h.yaw), rz = Math.sin(h.yaw);
    vTip.copy(handPos).addScaledVector(vAim, gripShift);
    vTip.x += rx * 0.20 * k * (1 - throwU);
    vTip.z += rz * 0.20 * k * (1 - throwU);
    vTip.y += 0.34 * k * (1 - throwU);
    const scaleGrowth = lerp(0.82, 1.0, smoothstep(0.0, g2, h.t));
    const liveLen = tier.length * k * scaleGrowth;
    orientLance(vTip, vAim, h.level, k * scaleGrowth, h.forge, h.seamFlare, 0.0, smoothstep(0.0, 0.08, h.t));

    // Step rising painted flame streams from ground crack tips -> around Vivi -> fusing into the lance!
    if (dt > 0 && !h.releasing) {
      stepChargeStreams(dt, h, feetVec, vTip, vAim, liveLen);
    }

    if (h.releasing && h.throwT >= h.throwHit) {
      const from = vTip.clone();
      const lvl = h.level;
      const maxRange = tier.range * k;
      const launchTarget = h.hasTarget ? h.targetVec.clone() : null;
      const groundDest = computeGroundTarget(from, h.yaw, launchTarget, maxRange);

      // Aim cleanly through target torso first (if present), otherwise straight into ground <= 12 m!
      const initialAim = launchTarget && from.distanceTo(launchTarget) <= maxRange + 2.0
        ? launchTarget.clone().sub(from).normalize()
        : groundDest.clone().sub(from).normalize();

      endChargeStreams();

      // Short anime solar ribbon ONLY (palette 'solar', style 'anime' — no beam, no collar, no funnel!)
      const rFire = ribbons
        ? ribbons.begin({ palette: 'solar', style: 'anime', width: (0.34 + lvl * 0.06) * k, life: 0.24, minStep: 0.14 })
        : 0;
      if (rFire) ribbons.push(rFire, arrOf(from));

      const forgeFinal = Math.max(h.forge, lvl >= 3 ? 3.0 : (lvl === 2 ? 2.15 : (lvl === 1 ? 1.15 : 0.35)));
      heldLance = null;

      const totalDist = from.distanceTo(groundDest);
      const estLeft = totalDist / Math.max(1, tier.speed * k);
      onFly?.(arrOf(from), arrOf(initialAim), { kind: 'lance', level: lvl, heavy: tier.heavy, launching: true, left: estLeft });

      flyingLance = {
        level: lvl,
        tier,
        forge: forgeFinal,
        pos: from,
        dir: initialAim,
        target: launchTarget,
        groundDest,
        diving: !(launchTarget && from.distanceTo(launchTarget) <= maxRange + 2.0),
        far: 0,
        maxFar: totalDist + 3.5 * k,
        size: k,
        rFire,
        flyTimer: 0,
        done: new Set(),
      };
      // From the throw on, the lance is the brightest thing on the screen!
      const flyFlare = lvl >= 3 ? 1.45 : (lvl === 2 ? 1.15 : 0.55);
      orientLance(flyingLance.pos, flyingLance.dir, lvl, k, forgeFinal, flyFlare, 0.0, 1.0);
    }
  }

  function plantIntoGround(s, gx, gz) {
    const gy = heightAt(gx, gz);
    const groundPos = [gx, gy, gz];
    const k = s.size;
    // Steep heroic impaled angle sticking firmly into the fractured earth!
    const plantDir = s.dir.clone();
    if (plantDir.y > -0.52) {
      const hLen = Math.hypot(plantDir.x, plantDir.z) || 1;
      plantDir.x = (plantDir.x / hLen) * 0.80;
      plantDir.z = (plantDir.z / hLen) * 0.80;
      plantDir.y = -0.60;
      plantDir.normalize();
    }
    const tier = s.tier;
    const L = tier.length * k;
    // Tip is at +0.58 / 1.24 * L forward from lance center -> bury tip ~0.38 m into the ground!
    const centerBack = (0.46 * L) - 0.38 * k;
    const plantPos = new THREE.Vector3(gx, gy, gz).addScaledVector(plantDir, -Math.max(0.32 * k, centerBack));

    endFlyRibbons();
    flyingLance = null;

    plantedLance = {
      pos: plantPos,
      groundPos,
      dir: plantDir,
      level: s.level,
      tier,
      forge: Math.max(s.forge, s.level >= 2 ? (s.level >= 3 ? 3.0 : 2.15) : 1.15),
      size: k,
      t: 0,
      flareDur: 0.44,
      erodeDur: 0.92,
      smokeFired: false,
    };

    orientLance(plantPos, plantDir, s.level, k, plantedLance.forge, 1.65, 0.0, 1.0);
    spawnImpactSpiral(groundPos, s.level, k);

    onLanceImpact?.(groundPos, {
      level: s.level,
      heavy: s.level >= 2,
      scale: k,
      crackR: tier.crackR * k,
      branches: tier.branches,
      coreWeb: tier.coreWeb,
      flameH: tier.flameH * k,
      flameScale: tier.flameScale,
      dir: arrOf(plantDir),
    });
  }

  function stepFlyingLance(dt) {
    if (!flyingLance) return;
    const s = flyingLance;
    const k = s.size;
    const stepLen = s.tier.speed * k * dt;
    let left = stepLen;
    let landed = false;
    const dummies = getDummies() || [];

    while (left > 1e-4) {
      const ds = Math.min(left, 0.28 * k);
      left -= ds;
      s.pos.addScaledVector(s.dir, ds);
      s.far += ds;

      // Strike any dummy along the throw path and immediately drive downward into the ground at its feet!
      for (const d of dummies) {
        if (!d || !d.pos || s.done.has(d)) continue;
        const dist = Math.hypot(d.pos.x - s.pos.x, d.pos.z - s.pos.z);
        const r = (d.radius || 0.45) + s.tier.hitRadius * k;
        if (dist <= r && s.pos.y >= d.pos.y - 0.35 * k && s.pos.y <= d.pos.y + (d.height || 1.85) + 0.65 * k) {
          s.done.add(d);
          if (typeof d.hit === 'function') d.hit(arrOf(s.pos), s.tier.hitPower);
          const hitPos = [d.pos.x, Math.min(s.pos.y, d.pos.y + (d.height || 1.85) * 0.68), d.pos.z];
          onDummyHit?.(hitPos, { level: s.level, heavy: s.level >= 2, size: k });
          if (!s.diving) {
            s.diving = true;
            const hLen = Math.hypot(s.dir.x, s.dir.z) || 1;
            const gx = d.pos.x + (s.dir.x / hLen) * 0.62 * k;
            const gz = d.pos.z + (s.dir.z / hLen) * 0.62 * k;
            s.groundDest.set(gx, heightAt(gx, gz), gz);
            s.dir.subVectors(s.groundDest, s.pos).normalize();
          }
        }
      }

      // If approaching target plane without a dummy object, angle downward into target's feet
      if (!s.diving && s.target) {
        const dT = Math.hypot(s.target.x - s.pos.x, s.target.z - s.pos.z);
        if (dT <= 0.65 * k) {
          s.diving = true;
          s.dir.subVectors(s.groundDest, s.pos).normalize();
        }
      }

      const gy = heightAt(s.pos.x, s.pos.z);
      const distToDest = s.pos.distanceTo(s.groundDest);
      if (s.pos.y <= gy + 0.08 * k || (s.diving && distToDest <= 0.36 * k) || s.far >= s.maxFar) {
        const gx = s.diving ? s.groundDest.x : s.pos.x;
        const gz = s.diving ? s.groundDest.z : s.pos.z;
        plantIntoGround(s, gx, gz);
        landed = true;
        break;
      }
    }

    if (!landed) {
      if (ribbons && s.rFire) ribbons.push(s.rFire, arrOf(s.pos));
      s.flyTimer += dt;
      if (s.flyTimer >= 0.08) {
        s.flyTimer = 0;
        const remTime = Math.max(0, s.pos.distanceTo(s.groundDest) / Math.max(1, s.tier.speed * k));
        onFly?.(arrOf(s.pos), arrOf(s.dir), { kind: 'lance', level: s.level, heavy: s.tier.heavy, launching: false, left: remTime });
      }
      const flyFlare = s.level >= 3 ? 1.45 : (s.level === 2 ? 1.15 : 0.55);
      orientLance(s.pos, s.dir, s.level, k, s.forge, flyFlare, 0.0, 1.0);
    }
  }

  function stepPlantedLance(dt) {
    if (!plantedLance) return;
    const p = plantedLance;
    p.t += dt;

    // Later, lighter Ghibli grey-brown smoke rising out of the cracks AFTER the flame-wave climax (~0.42 s)!
    if (!p.smokeFired && p.t >= 0.42) {
      p.smokeFired = true;
      onImpactAftermath?.(p.groundPos, {
        level: p.level,
        scale: p.size,
        crackR: p.tier.crackR * p.size,
      });
    }

    const totalDur = p.flareDur + p.erodeDur;
    if (p.t >= totalDur) {
      plantedLance = null;
      if (!heldLance && !flyingLance) lanceGroup.visible = false;
      return;
    }

    let seamFlare = 0;
    let erode = 0;
    if (p.t < p.flareDur) {
      const fu = p.t / p.flareDur;
      // Flares brightly along its gold seams as fire drains back into the ground!
      seamFlare = lerp(1.75, 1.05, fu) + Math.sin(fu * Math.PI) * 0.55;
      erode = 0.0;
    } else {
      const eu = clamp((p.t - p.flareDur) / p.erodeDur, 0, 1);
      seamFlare = lerp(1.25, 0.45, eu);
      // Smooth non-linear directional erosion downward into the earth
      erode = Math.pow(eu, 0.88);
    }

    orientLance(p.pos, p.dir, p.level, p.size, p.forge, seamFlare, erode, 1.0);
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
    dropLance('erupt');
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
    stepPlantedLance(dt);
    stepImpactStreams(dt);
    stepPillars(dt);
    stepPillarFX(dt);
    if (ownCircles) circleKit.update(dt, camera);

    object.visible = isActive();
  }

  function isActive() {
    return !!(
      heldLance ||
      flyingLance ||
      plantedLance ||
      impactStreams.length ||
      pillars.length ||
      rings.length ||
      sparks.length ||
      (ownCircles && circleKit.isActive())
    );
  }

  function clear() {
    endChargeStreams();
    endImpactStreams();
    endFlyRibbons();
    heldLance = null;
    flyingLance = null;
    plantedLance = null;
    pillars.length = 0;
    rings.length = 0;
    sparks.length = 0;
    lanceGroup.visible = false;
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
