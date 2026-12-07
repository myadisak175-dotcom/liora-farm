/* ==========================================================================
   vfx-fire-crescent.js  —  🌙 จันทร์เสี้ยวเพลิง (Cinder Crescent, Anime × UE5)
   (8 Dec 2026: Fire's held-charge skill in vfx-gym.html replacing 🔱 หอกไฟ while
    keeping swipe-up ☀️ เสาแสง via vfx-fire-spear.js untouched.)

   Design & Architecture (per docs/vfx-style.md & AGENTS.md):
     - Held charge (Lv.0 0s / Lv.1 0.30s / Lv.2 0.75s / Lv.3 1.25s):
       Coiled sculpted 3D painted fire crescent hovers beside Vivi's right arm
       (Lv.3 adds a counter-angled twin echo sliver), growing sharper and hotter
       at each tier over a soft terrain-hugging feet heat scorch (`mode = 1`).
     - Release & Flight:
       Brief mc_throw wind-up (~0.11 s), then hurls a tilted sculpted 3D painted
       flame crescent (Lv.3 = crossed twin X-crescents staggered 75 ms) skimming
       above real terrain with two 'solar' anime wingtip ribbons, carving a
       progressive molten ground slash scar (`mode = 0`), hitting dummies along
       its arc, and eroding cleanly via cel-cut directional Voronoi dissolution.
     - Calm Over-The-Shoulder Charge Camera (`CHARGE_CAM` / `applyChargeCam`):
       Pulls smoothly behind Vivi's aim while held, freezes heading on release,
       and hands back immediately when she walks (zero dizzy swing).

   One job: simulate & render Fire's Cinder Crescent charge, slash flight,
   ground slash scar, and calm charge camera (0 draws / 0 tris when idle,
   0 shader compilations in play).
   ========================================================================== */
import * as THREE from 'three';
import {
  VFX_PALETTES,
  VFX_NOISE_GLSL,
  VFX_DISSOLVE_GLSL,
  VFX_EDGE_GLSL,
  VFX_MASTER_SURFACE_GLSL,
  VFX_PREMUL_BLEND,
} from './vfx-shader-chunks.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const arrOf = (v) => [v.x, v.y, v.z];

export const FIRE_CRESCENT_TIERS = Object.freeze({
  chargeGrows: [0.30, 0.75, 1.25],
  tiers: [
    { radius: 1.22, width: 0.64, arc: 1.78, speed: 24, range: 10.5, roll: 0.52, twin: false, hitRadius: 1.25, hitPower: 0.90, scarLen: 6.2,  scarW: 0.72, scarDur: 2.5, licks: 3, heavy: false },
    { radius: 1.54, width: 0.80, arc: 2.02, speed: 27, range: 12.0, roll: 0.52, twin: false, hitRadius: 1.55, hitPower: 1.18, scarLen: 8.2,  scarW: 0.88, scarDur: 3.1, licks: 5, heavy: false },
    { radius: 1.90, width: 0.98, arc: 2.24, speed: 30, range: 13.5, roll: 0.52, twin: false, hitRadius: 1.90, hitPower: 1.55, scarLen: 10.4, scarW: 1.04, scarDur: 3.7, licks: 6, heavy: false },
    { radius: 2.20, width: 1.14, arc: 2.40, speed: 32, range: 15.0, roll: 0.62, twin: true,  hitRadius: 2.25, hitPower: 1.95, scarLen: 12.4, scarW: 1.22, scarDur: 4.3, licks: 8, heavy: true  },
  ],
});

// Calm over-the-shoulder charge camera (matches #375 anti-dizzy spring & hand-back)
const CHARGE_CAM = {
  tall: { cam: [0.64, 1.38, -4.90], look: [-0.14, 1.42, 3.2] },
  wide: { cam: [0.80, 1.32, -4.20], look: [-0.18, 1.45, 3.4] },
  push: 0.055,
  pushed: 1.4,
  inRate: 2.9,
  outRate: 2.4,
  after: 0.28,
  floor: 0.55,
  turn: 4.8,
  turnMax: 1.5,
  moved: 0.06,
};

const MAX_BLADES = 12;
const MAX_SCARS = 6;
const SCAR_LEN_SEG = 28;
const SCAR_WID_SEG = 5;

const SOLAR_CONSTS_GLSL = /* glsl */`
const vec3 FC_CORE = vec3(${VFX_PALETTES.solar.core.map((v) => v.toFixed(3)).join(', ')});
const vec3 FC_PRI  = vec3(${VFX_PALETTES.solar.primary.map((v) => v.toFixed(3)).join(', ')});
const vec3 FC_SEC  = vec3(${VFX_PALETTES.solar.secondary.map((v) => v.toFixed(3)).join(', ')});
const vec3 FC_DEEP = vec3(${VFX_PALETTES.solar.deep.map((v) => v.toFixed(3)).join(', ')});
`;

// ============================================================================
// 1. Sculpted 3D Crescent Blade Mesh (1 Instanced Draw, 0 Idle)
// ============================================================================
function buildCrescentBladeGeo(arcSeg = 44, chordSeg = 10) {
  const pos = [];
  const uv = [];
  const idx = [];
  const rows = chordSeg + 1;
  const cols = arcSeg + 1;
  for (let iv = 0; iv <= chordSeg; iv++) {
    const v = iv / chordSeg; // 0 = inner trailing wake, 1 = razor front cutting lip
    for (let iu = 0; iu <= arcSeg; iu++) {
      const u = iu / arcSeg; // 0..1 along arc
      const angNorm = u - 0.5;
      const hornTaper = Math.sin(u * Math.PI);
      const chordFactor = 0.05 + 0.95 * Math.pow(Math.max(1e-4, hornTaper), 0.70);
      const yOffset = (1.0 - v) * chordFactor; // 0 at outer cutting edge, inward for wake
      const zCamber = Math.sin(v * Math.PI) * Math.pow(Math.max(1e-4, hornTaper), 0.75) * 0.24;
      pos.push(angNorm, yOffset, zCamber);
      uv.push(u, v);
    }
  }
  for (let iv = 0; iv < chordSeg; iv++) {
    for (let iu = 0; iu < arcSeg; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const BLADE_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world center, w: outer radius (m)
attribute vec4 iAxis;  // xyz: unit forward aim dir, w: roll angle (rad)
attribute vec4 iGeom;  // x: chord width (m), y: arc sweep (rad), z: spinOffset (rad), w: glowGain
attribute vec4 iState; // x: alpha, y: dissolveU (0..1), z: coreBoost, w: seed

varying vec2 vUv;
varying vec3 vNorm, vView;
varying float vAlpha, vDissolve, vBoost, vGlow, vSeed, vDist, vViewZ;

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.02 || iGeom.x <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iAxis.xyz + vec3(0.0, 0.0, 1e-5));
  vec3 upRef = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 r0 = normalize(cross(upRef, fwd));
  vec3 u0 = cross(fwd, r0);
  float cr = cos(iAxis.w), sr = sin(iAxis.w);
  vec3 slashRight = r0 * cr + u0 * sr;
  vec3 slashUp    = -r0 * sr + u0 * cr;

  float u = uv.x;
  float v = uv.y;
  float ang = position.x * iGeom.y + iGeom.z;
  float ca = cos(ang), sa = sin(ang);
  // Scooped 47-degree 3D crescent arch: trailing wake pulls backward AND inward along slashUp
  float cosHalf = cos(iGeom.y * 0.5);
  float apex = clamp((ca - cosHalf) / max(0.18, 1.0 - cosHalf), 0.0, 1.0);
  float wakePull = position.y * iGeom.x;
  float rad = max(0.05, iPos.w - wakePull * 0.58);
  float archH = apex * iPos.w * 0.56 - wakePull * 0.62;
  vec3 radDir = fwd * ca + slashRight * sa;
  vec3 wp = iPos.xyz + radDir * rad + slashUp * (archH + position.z * iGeom.x * 0.55);
  vec3 wn = normalize(slashUp * (0.66 - 0.28 * v) + radDir * (0.34 + 0.56 * v));

  vUv = uv;
  vNorm = wn;
  vView = normalize(cameraPosition - wp);
  vAlpha = iState.x;
  vDissolve = iState.y;
  vBoost = iState.z;
  vGlow = iGeom.w;
  vSeed = iState.w;

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const BLADE_FS = /* glsl */`
uniform vec3 uFog;
uniform float uT, uFogD, uHasDepth, uNear, uFar;
uniform vec2 uRes;
uniform sampler2D uDepthTex;

varying vec2 vUv;
varying vec3 vNorm, vView;
varying float vAlpha, vDissolve, vBoost, vGlow, vSeed, vDist, vViewZ;

${SOLAR_CONSTS_GLSL}
${VFX_NOISE_GLSL}
${VFX_DISSOLVE_GLSL}
${VFX_EDGE_GLSL}
${VFX_MASTER_SURFACE_GLSL}

void main() {
  float u = vUv.x;
  float v = vUv.y;

  // Tapered horns and soft outer bevel: strictly 0 before all geometry borders!
  float tipMask = smoothstep(0.0, 0.16, u) * (1.0 - smoothstep(0.84, 1.0, u));
  float outerClip = 1.0 - smoothstep(0.91, 1.0, v);

  // Swept painted anime brushwork tearing off inner trailing wake
  float sd = vSeed * 19.3;
  float trailStreaks = vfxFbm3(vec2(u * 2.8 - uT * 5.6 + sd, v * 8.8 + u * 2.1));
  float fineCombs    = vfxFbm3(vec2(u * 5.6 - uT * 8.4 - sd, v * 15.0));
  float wakeFade     = smoothstep(0.06 + (1.0 - trailStreaks) * 0.36, 0.56, v);
  float razorEdge    = exp(-pow((v - 0.88) * 18.0, 2.0)) * (0.86 + 0.14 * fineCombs);
  float shapeMask    = clamp((wakeFade * (0.58 + 0.42 * fineCombs) * outerClip + razorEdge * 0.94) * tipMask, 0.0, 1.0);
  if (shapeMask <= 0.008) discard;

  float dirCoord = clamp(v * 0.58 + (1.0 - abs(u * 2.0 - 1.0)) * 0.42, 0.0, 1.0);
  float coreHeat = clamp(razorEdge * (0.95 + 0.28 * vBoost) + smoothstep(0.68, 0.90, v) * trailStreaks * 0.24, 0.0, 1.0);
  float fres     = vfxFresnel(vNorm, vView, 2.0) * 0.32;

  vec4 surf = vfxMasterSurfaceDual(
    vec2(u + vSeed * 0.37, v), shapeMask, coreHeat, dirCoord, 0.52, 0.82, uT,
    vec2(-6.8, -1.2), vec2(2.8, 7.0),
    vec2(-1.9, 1.45), vec2(3.6, 5.4),
    0.30, vDissolve, vAlpha, vGlow + vBoost * 0.35, 0.48, fres,
    FC_CORE * (1.0 + vBoost * 0.24), FC_PRI, FC_SEC, FC_DEEP
  );
  if (surf.a <= 0.006) discard;

  if (uHasDepth > 0.5) {
    float df = vfxSoftDepth(uDepthTex, gl_FragCoord.xy, uRes, vViewZ, uNear, uFar, 1.15);
    surf *= df;
    if (surf.a <= 0.006) discard;
  }
  surf.rgb = vfxFogPremul(surf.rgb, surf.a, uFog, uFogD, vDist);
  gl_FragColor = surf;
}`;

// ============================================================================
// 2. Terrain-Conforming Fiery Slash Scar & Feet Heat Scorch (1 Draw, 0 Idle)
// ============================================================================
const SCAR_VS = /* glsl */`
attribute vec4 aMeta; // x: revealU, y: coolU, z: heatBoost, w: mode (0=slash scar, 1=feet scorch)
attribute float aSeed;

varying vec2 vUv;
varying vec4 vMeta;
varying float vSeed, vDist;

void main() {
  vUv = uv;
  vMeta = aMeta;
  vSeed = aSeed;
  vec4 mv = viewMatrix * vec4(position, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SCAR_FS = /* glsl */`
uniform vec3 uFog;
uniform float uT, uFogD;

varying vec2 vUv;
varying vec4 vMeta;
varying float vSeed, vDist;

${SOLAR_CONSTS_GLSL}
${VFX_NOISE_GLSL}
${VFX_DISSOLVE_GLSL}
${VFX_EDGE_GLSL}

void main() {
  float revealU = vMeta.x;
  float coolU   = vMeta.y;
  float hot     = vMeta.z;
  float mode    = vMeta.w;

  if (mode >= 0.5) {
    // Mode 1: Compact soft painted ground heat scorch beneath Vivi during charge (no polka-dots/rings)
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r >= 0.94) discard;
    float env = pow(max(1e-4, 1.0 - smoothstep(0.06, 0.92, r)), 1.65);
    float n = vfxFbm3(p * 3.0 + vec2(vSeed * 11.0, uT * 0.42));
    float veinN = vfxFbm3(p * 3.8 + vec2(n * 0.7 + vSeed * 5.0, -uT * 0.24));
    float vein = (1.0 - smoothstep(0.0, 0.14, abs(veinN - 0.5))) * (1.0 - smoothstep(0.18, 0.82, r));

    float cool = 1.0 - smoothstep(0.10, 0.95, coolU);
    float alpha = clamp((env * 0.32 * (0.55 + 0.45 * n) + vein * 0.34 * cool) * hot, 0.0, 0.68);
    if (alpha <= 0.006) discard;

    vec3 col = mix(FC_DEEP * 0.62, FC_SEC * 0.92, vein * cool);
    col = mix(col, FC_PRI * 1.10, smoothstep(0.45, 0.95, vein * hot) * cool);
    vec3 pre = min(col * alpha, vec3(1.32));
    pre = vfxFogPremul(pre, alpha, uFog, uFogD, vDist);
    gl_FragColor = vec4(pre, alpha);
    return;
  }

  // Mode 0: Progressive jagged fiery slash scar along ground
  float u = vUv.x;
  float v = vUv.y;
  float endTaper = pow(max(1e-4, sin(u * 3.14159265)), 0.68);
  if (endTaper <= 0.01) discard;

  float progMask = 1.0 - smoothstep(max(0.001, revealU - 0.08), max(0.002, revealU + 0.015), u);
  if (progMask <= 0.006) discard;

  float sd = vSeed * 17.7;
  float latWarp = (vfxFbm3(vec2(u * 7.2 + sd, sd * 0.4)) - 0.5) * 0.26;
  float latNorm = abs((v - 0.5) * 2.0 + latWarp) / max(0.08, endTaper);
  if (latNorm >= 1.0) discard;

  float bodyMask = (1.0 - smoothstep(0.46, 0.98, latNorm)) * progMask;
  if (bodyMask <= 0.006) discard;

  vec2 sUv = vec2(u * 8.5 + sd, (v - 0.5) * 3.8);
  float fbm = vfxFbm3(sUv - vec2(uT * 0.45, 0.0));
  float ridgeN = vfxFbm3(sUv * 1.65 + vec2(fbm * 0.55));
  float cracks = clamp((1.0 - smoothstep(0.0, 0.16, abs(ridgeN - 0.5))) * 0.85 + smoothstep(0.56, 0.92, fbm) * 0.35, 0.0, 1.0);
  float centerGash = exp(-latNorm * latNorm * 13.5);

  // Outer-to-inner cooling + Voronoi directional dissolve
  float dirCoord = clamp((1.0 - latNorm) * 0.72 + endTaper * 0.28, 0.0, 1.0);
  float dissolve = smoothstep(0.32, 0.98, coolU);
  float eroded = vfxDirErode(bodyMask, dirCoord, clamp(fbm * 0.55 + cracks * 0.45, 0.0, 1.0), dissolve, 0.45, 0.76);
  if (eroded <= 0.006) discard;
  float seam = vfxDirErodeSeam(bodyMask, dirCoord, clamp(fbm * 0.55 + cracks * 0.45, 0.0, 1.0), dissolve, 0.45, 0.76);

  float coolHeat = 1.0 - smoothstep(0.0, 0.88, coolU + latNorm * 0.22);
  float hotCore = clamp((centerGash * 0.92 + cracks * 0.64) * coolHeat + seam * 0.75, 0.0, 1.0);
  float alpha = clamp(bodyMask * eroded * (0.68 + 0.28 * hotCore), 0.0, 0.92);
  if (alpha <= 0.006) discard;

  vec3 col = mix(FC_DEEP * 0.55, FC_SEC * 1.05, smoothstep(0.10, 0.48, hotCore));
  col = mix(col, FC_PRI * 1.18, smoothstep(0.40, 0.78, hotCore));
  col = mix(col, FC_CORE * (1.10 + 0.42 * hot), smoothstep(0.74, 0.98, hotCore));

  vec3 pre = min(col * alpha, vec3(1.62));
  pre = vfxFogPremul(pre, alpha, uFog, uFogD, vDist);
  gl_FragColor = vec4(pre, alpha);
}`;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createVfxFireCrescent({
  heightAt = () => 0,
  getDummies = () => [],
  fog = { colour: 0xd4dbe6, density: 0.011 },
  ribbons = null,
  seed = 20261208,
  onCast = null,
  onChargeTick = null,
  onChargeStep = null,
  onChargeEnd = null,
  onLaunch = null,
  onFly = null,
  onDummyHit = null,
  onScarLick = null,
  onScarAftermath = null,
} = {}) {
  const rng = mulberry32(seed);
  const rand = (a, b) => a + (b - a) * rng();

  const object = new THREE.Group();
  object.name = 'vfx-fire-crescent';

  const fogCol = fog?.colour?.isColor
    ? fog.colour.clone()
    : (Array.isArray(fog?.colour) ? new THREE.Color(...fog.colour) : new THREE.Color(fog?.colour ?? 0xd4dbe6));
  const uT = { value: 0 };
  const uFog = { value: new THREE.Vector3(fogCol.r, fogCol.g, fogCol.b) };
  const uFogD = { value: fog?.density ?? 0.011 };
  const uDepthTex = { value: null };
  const uHasDepth = { value: 0.0 };
  const uNear = { value: 0.15 };
  const uFar = { value: 260.0 };
  const uRes = { value: new THREE.Vector2(800, 600) };

  // ---- Mesh 1: Instanced Sculpted 3D Fire Crescents
  const bladeBase = buildCrescentBladeGeo(44, 10);
  const bGeo = new THREE.InstancedBufferGeometry();
  bGeo.index = bladeBase.index;
  bGeo.setAttribute('position', bladeBase.attributes.position);
  bGeo.setAttribute('uv', bladeBase.attributes.uv);

  const bPosArr = new Float32Array(MAX_BLADES * 4);
  const bAxisArr = new Float32Array(MAX_BLADES * 4);
  const bGeomArr = new Float32Array(MAX_BLADES * 4);
  const bStateArr = new Float32Array(MAX_BLADES * 4);
  const attrBPos = new THREE.InstancedBufferAttribute(bPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrBAxis = new THREE.InstancedBufferAttribute(bAxisArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrBGeom = new THREE.InstancedBufferAttribute(bGeomArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrBState = new THREE.InstancedBufferAttribute(bStateArr, 4).setUsage(THREE.DynamicDrawUsage);
  bGeo.setAttribute('iPos', attrBPos);
  bGeo.setAttribute('iAxis', attrBAxis);
  bGeo.setAttribute('iGeom', attrBGeom);
  bGeo.setAttribute('iState', attrBState);
  bGeo.instanceCount = 0;

  const bladeMat = new THREE.ShaderMaterial({
    uniforms: { uT, uFog, uFogD, uDepthTex, uHasDepth, uNear, uFar, uRes },
    vertexShader: BLADE_VS,
    fragmentShader: BLADE_FS,
    side: THREE.DoubleSide,
    ...VFX_PREMUL_BLEND,
  });
  const bladeMesh = new THREE.Mesh(bGeo, bladeMat);
  bladeMesh.frustumCulled = false;
  bladeMesh.renderOrder = 6;
  bladeMesh.visible = false;
  object.add(bladeMesh);

  // ---- Mesh 2: Terrain-Conforming Slash Scars & Feet Heat Scorch
  const vertsPerScar = (SCAR_LEN_SEG + 1) * (SCAR_WID_SEG + 1);
  const trisPerScar = SCAR_LEN_SEG * SCAR_WID_SEG * 2;
  const maxScarVerts = MAX_SCARS * vertsPerScar;
  const maxScarIdx = MAX_SCARS * trisPerScar * 3;
  const sPosArr = new Float32Array(maxScarVerts * 3);
  const sUvArr = new Float32Array(maxScarVerts * 2);
  const sMetaArr = new Float32Array(maxScarVerts * 4);
  const sSeedArr = new Float32Array(maxScarVerts);
  const sIdxArr = new Uint16Array(maxScarIdx);

  let sip = 0;
  for (let s = 0; s < MAX_SCARS; s++) {
    const base = s * vertsPerScar;
    const cols = SCAR_WID_SEG + 1;
    for (let il = 0; il < SCAR_LEN_SEG; il++) {
      for (let iw = 0; iw < SCAR_WID_SEG; iw++) {
        const a = base + il * cols + iw;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        sIdxArr[sip++] = a; sIdxArr[sip++] = c; sIdxArr[sip++] = b;
        sIdxArr[sip++] = b; sIdxArr[sip++] = c; sIdxArr[sip++] = d;
      }
    }
  }
  const sGeo = new THREE.BufferGeometry();
  const attrSPos = new THREE.BufferAttribute(sPosArr, 3).setUsage(THREE.DynamicDrawUsage);
  const attrSUv = new THREE.BufferAttribute(sUvArr, 2).setUsage(THREE.DynamicDrawUsage);
  const attrSMeta = new THREE.BufferAttribute(sMetaArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrSSeed = new THREE.BufferAttribute(sSeedArr, 1).setUsage(THREE.DynamicDrawUsage);
  sGeo.setAttribute('position', attrSPos);
  sGeo.setAttribute('uv', attrSUv);
  sGeo.setAttribute('aMeta', attrSMeta);
  sGeo.setAttribute('aSeed', attrSSeed);
  sGeo.setIndex(new THREE.BufferAttribute(sIdxArr, 1));
  sGeo.setDrawRange(0, 0);

  const scarMat = new THREE.ShaderMaterial({
    uniforms: { uT, uFog, uFogD },
    vertexShader: SCAR_VS,
    fragmentShader: SCAR_FS,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    ...VFX_PREMUL_BLEND,
  });
  const scarMesh = new THREE.Mesh(sGeo, scarMat);
  scarMesh.frustumCulled = false;
  scarMesh.renderOrder = 3;
  scarMesh.visible = false;
  object.add(scarMesh);

  // ---- Runtime Pools & Camera State
  let held = null;
  const blades = [];
  const scars = [];
  let feetScorch = null;
  let lastScarSeams = [];

  // Calm over-the-shoulder charge camera state (matches #375)
  let camK = 0;
  let camLeft = 0;
  let camT = 0;
  let camWay = 0;
  let camSpin = 0;
  let camWasHeld = false;
  const camStood = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const camAim = new THREE.Camera();

  const warmCam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  const vHand = new THREE.Vector3();
  const vFeet = new THREE.Vector3();
  const vTmp = new THREE.Vector3();

  function resolveVec(src, out) {
    if (!src) return out.set(0, 0, 0);
    if (Array.isArray(src)) return out.set(src[0], src[1], src[2]);
    return out.copy(src);
  }

  function resolveHand(getHand, which, fallback, out) {
    if (typeof getHand === 'function') {
      const p = getHand(which, out);
      if (p) return p.isVector3 ? out.copy(p) : out.set(p[0], p[1], p[2]);
    }
    return resolveVec(fallback, out);
  }

  function computeHornTips(cx, cy, cz, dirX, dirY, dirZ, roll, radius, arc, spin) {
    const upRefY = Math.abs(dirY) < 0.94 ? 1 : 0;
    const upRefX = upRefY ? 0 : 1;
    // cross(upRef, fwd)
    let rx = upRefY * dirZ - 0 * dirY;
    let ry = 0 * dirX - upRefX * dirZ;
    let rz = upRefX * dirY - upRefY * dirX;
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;
    // cross(fwd, r0)
    const ux = dirY * rz - dirZ * ry;
    const uy = dirZ * rx - dirX * rz;
    const uz = dirX * ry - dirY * rx;
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const srx = rx * cr + ux * sr;
    const sry = ry * cr + uy * sr;
    const srz = rz * cr + uz * sr;
    const sux = -rx * sr + ux * cr;
    const suy = -ry * sr + uy * cr;
    const suz = -rz * sr + uz * cr;
    const cosHalf = Math.cos(arc * 0.5);

    const tips = [];
    for (const side of [-1, 1]) {
      const ang = side * arc * 0.46 + spin;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const r = radius * 0.96;
      const apex = clamp((ca - cosHalf) / Math.max(0.18, 1.0 - cosHalf), 0, 1);
      const archH = apex * radius * 0.56;
      tips.push([
        cx + (dirX * ca + srx * sa) * r + sux * archH,
        cy + (dirY * ca + sry * sa) * r + suy * archH,
        cz + (dirZ * ca + srz * sa) * r + suz * archH,
      ]);
    }
    return tips;
  }

  function endBladeRibbons(b) {
    if (!ribbons || !b.ribbons) return;
    for (const id of b.ribbons) if (id) ribbons.end(id);
    b.ribbons.length = 0;
  }

  function spawnFlyingBlade({
    pos,
    dir,
    level,
    tier,
    roll,
    size,
    delay = 0,
    isTwin = false,
    scarRef = null,
    targetVec = null,
  }) {
    if (blades.length >= MAX_BLADES) {
      const old = blades.shift();
      endBladeRibbons(old);
    }
    blades.push({
      x: pos[0], y: pos[1], z: pos[2],
      dx: dir[0], dy: dir[1], dz: dir[2],
      level,
      tier,
      roll,
      size,
      delay,
      isTwin,
      scarRef,
      targetVec: targetVec ? targetVec.clone() : null,
      t: 0,
      launched: false,
      dist: 0,
      maxDist: tier.range * size,
      speed: tier.speed * size,
      radius0: tier.radius * size * 0.78,
      radius1: tier.radius * size * (isTwin ? 0.96 : 1.15),
      width: tier.width * size * (isTwin ? 0.88 : 1.0),
      arc: tier.arc,
      spin: isTwin ? 0.08 : -0.06,
      spinRate: isTwin ? -0.45 : 0.45,
      ribbons: [],
      done: new Set(),
      hitOnce: false,
      seed: rand(0, 1),
    });
  }

  function buildScarSeams(sc) {
    const seams = [];
    const segs = 10;
    const fx = Math.sin(sc.yaw), fz = Math.cos(sc.yaw);
    const rx = -fz, rz = fx;
    for (let i = 0; i < segs; i++) {
      const u0 = i / segs;
      const u1 = (i + 1) / segs;
      const s0 = u0 * sc.length;
      const s1 = u1 * sc.length;
      const j0 = Math.sin(u0 * 9.0 + sc.seed * 12.0) * sc.width * 0.14;
      const j1 = Math.sin(u1 * 9.0 + sc.seed * 12.0) * sc.width * 0.14;
      const ax = sc.x + fx * s0 + rx * j0;
      const az = sc.z + fz * s0 + rz * j0;
      const bx = sc.x + fx * s1 + rx * j1;
      const bz = sc.z + fz * s1 + rz * j1;
      seams.push({
        ax, az, bx, bz,
        nx: rx, nz: rz,
        len: Math.hypot(bx - ax, bz - az),
        heat: 0.9 - 0.35 * Math.abs((u0 + u1) * 0.5 - 0.5),
      });
    }
    return seams;
  }

  function spawnGroundScar({ origin, yaw, level, tier, size }) {
    if (scars.length >= MAX_SCARS) scars.shift();
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const sx = origin[0] + fx * (1.25 * size);
    const sz = origin[2] + fz * (1.25 * size);
    const sc = {
      x: sx,
      z: sz,
      yaw,
      length: tier.scarLen * size,
      width: tier.scarW * size,
      duration: tier.scarDur,
      level,
      size,
      licks: tier.licks,
      nextLick: 0,
      revealU: 0.02,
      coolT: 0,
      carvedDone: false,
      aftermathDone: false,
      seed: rand(0, 1),
      seams: [],
    };
    sc.seams = buildScarSeams(sc);
    lastScarSeams = sc.seams;
    scars.push(sc);
    return sc;
  }

  // ---- Held Charge API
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
    const fVec = feet ? resolveVec(feet, new THREE.Vector3()) : new THREE.Vector3(pos[0], heightAt(pos[0], pos[2]), pos[2]);
    fVec.y = heightAt(fVec.x, fVec.z);
    const tVec = target ? new THREE.Vector3(target[0], target[1], target[2]) : null;
    const handPos = resolveHand(getHand, 'R', pos, vHand);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const dir0 = tVec
      ? tVec.clone().sub(handPos).setY(0).normalize()
      : new THREE.Vector3(fx, 0, fz);
    if (dir0.lengthSq() < 1e-4) dir0.set(fx, 0, fz);

    held = {
      t: 0,
      camT: 0,
      holding: !!hold,
      releasing: false,
      throwT: 0,
      throwHit,
      fullCharge,
      level: hold ? 0 : 3,
      yaw,
      size,
      feet,
      feetFallback: fVec,
      posFallback: [...pos],
      getHand,
      hasTarget: !!tVec,
      targetVec: tVec ? tVec.clone() : new THREE.Vector3(),
      aimDir: dir0.clone(),
      pulseFlare: 0,
      seed: rand(0, 1),
    };

    feetScorch = {
      x: fVec.x,
      z: fVec.z,
      radius: 0.95 * size,
      hot: 0.35,
      cool: 0,
      cooling: false,
      seed: rand(0, 1),
    };

    onCast?.(arrOf(handPos), arrOf(dir0), {
      kind: 'charge',
      feet: arrOf(fVec),
      level: held.level,
      fullCharge,
      size,
    });
    return held.level;
  }

  function aimLance(yaw, target = undefined) {
    if (!held || !held.holding) return;
    held.yaw = yaw;
    if (target !== undefined) {
      if (target) {
        if (Array.isArray(target)) held.targetVec.set(target[0], target[1], target[2]);
        else held.targetVec.copy(target);
        held.hasTarget = true;
      } else {
        held.hasTarget = false;
      }
    }
  }

  function dropLance(reason = 'drop') {
    if (!held) return;
    const h = held;
    held = null;
    if (reason !== 'release') camLeft = 0;
    if (feetScorch) feetScorch.cooling = true;
    const feetVec = h.feet ? resolveVec(h.feet, vFeet) : vFeet.copy(h.feetFallback);
    feetVec.y = heightAt(feetVec.x, feetVec.z);
    onChargeEnd?.(arrOf(feetVec), { reason, level: h.level });
  }

  function releaseLance({ throwHit = 0.11, yaw, target } = {}) {
    if (!held) return -1;
    const h = held;
    if (yaw !== undefined) h.yaw = yaw;
    if (target !== undefined) aimLance(h.yaw, target);
    if (h.releasing) return h.level;

    h.holding = false;
    h.releasing = true;
    h.throwT = 0;
    h.throwHit = Math.max(0.03, throwHit);
    camLeft = CHARGE_CAM.after;
    if (feetScorch) feetScorch.cooling = true;

    const handPos = resolveHand(h.getHand, 'R', h.posFallback, vHand);
    const feetVec = h.feet ? resolveVec(h.feet, vFeet) : vFeet.copy(h.feetFallback);
    feetVec.y = heightAt(feetVec.x, feetVec.z);

    onChargeEnd?.(arrOf(feetVec), { reason: 'release', level: h.level });
    onCast?.(arrOf(handPos), arrOf(h.aimDir), {
      kind: 'release',
      feet: arrOf(feetVec),
      level: h.level,
      leaves: h.throwHit,
    });
    return h.level;
  }

  // ---- Calm Non-Dizzy Charge Camera (`CHARGE_CAM`, mirrors #375)
  function applyChargeCam(dt, camera, heroPos, heading, size = 1) {
    if (held && held.holding) {
      if (!camWasHeld && camK < 0.002) {
        camWay = Math.atan2(heroPos.x - camera.position.x, heroPos.z - camera.position.z);
        camSpin = 0;
      }
      camWasHeld = true;
      camLeft = CHARGE_CAM.after;
      camT = held.camT;
      camStood.copy(heroPos);
      const w0 = CHARGE_CAM.turn;
      const step = Math.min(dt, 0.05);
      camSpin += (wrapAngle(heading - camWay) * w0 * w0 - 2 * w0 * camSpin) * step;
      camSpin = clamp(camSpin, -CHARGE_CAM.turnMax, CHARGE_CAM.turnMax);
      camWay = wrapAngle(camWay + camSpin * dt);
    } else {
      camWasHeld = false;
      camLeft = Math.max(0, camLeft - dt);
      if (heroPos.distanceToSquared(camStood) > CHARGE_CAM.moved * CHARGE_CAM.moved) camLeft = 0;
    }

    const want = (held && held.holding) || camLeft > 0 ? 1 : 0;
    camK += (want - camK) * Math.min(1, dt * (want > camK ? CHARGE_CAM.inRate : CHARGE_CAM.outRate));
    if (camK < 0.002) { camK = 0; return 0; }

    const P = camera.aspect < 1 ? CHARGE_CAM.tall : CHARGE_CAM.wide;
    const k = size;
    const fx = Math.sin(camWay), fz = Math.cos(camWay);
    const rx = -fz, rz = fx;
    const back = P.cam[2] * (1 + CHARGE_CAM.push * (1 - smoothstep(0, CHARGE_CAM.pushed, camT)));
    camPos.set(
      heroPos.x + (rx * P.cam[0] + fx * back) * k,
      heroPos.y + P.cam[1] * k,
      heroPos.z + (rz * P.cam[0] + fz * back) * k,
    );
    camPos.y = Math.max(camPos.y, heightAt(camPos.x, camPos.z) + CHARGE_CAM.floor * k);
    camLook.set(
      heroPos.x + (rx * P.look[0] + fx * P.look[2]) * k,
      heroPos.y + P.look[1] * k,
      heroPos.z + (rz * P.look[0] + fz * P.look[2]) * k,
    );
    camAim.position.copy(camPos);
    camAim.lookAt(camLook);
    const w = smoothstep(0, 1, camK);
    camera.position.lerp(camPos, w);
    camera.quaternion.slerp(camAim.quaternion, w);
    camera.updateMatrixWorld();
    return 0;
  }

  // ---- Per-Frame Update
  function pushBladeInstance(count, x, y, z, rad, dx, dy, dz, roll, width, arc, spin, glow, alpha, dissolve, boost, seedVal) {
    if (count >= MAX_BLADES) return count;
    const j = count * 4;
    bPosArr[j] = x; bPosArr[j + 1] = y; bPosArr[j + 2] = z; bPosArr[j + 3] = rad;
    bAxisArr[j] = dx; bAxisArr[j + 1] = dy; bAxisArr[j + 2] = dz; bAxisArr[j + 3] = roll;
    bGeomArr[j] = width; bGeomArr[j + 1] = arc; bGeomArr[j + 2] = spin; bGeomArr[j + 3] = glow;
    bStateArr[j] = alpha; bStateArr[j + 1] = dissolve; bStateArr[j + 2] = boost; bStateArr[j + 3] = seedVal;
    return count + 1;
  }

  function writeScarQuad(slotIdx, cx, cz, dirX, dirZ, rightX, rightZ, length, width, halfIsCenter, revealU, coolU, hot, mode, seedVal) {
    const baseV = slotIdx * vertsPerScar;
    const cols = SCAR_WID_SEG + 1;
    for (let il = 0; il <= SCAR_LEN_SEG; il++) {
      const u = il / SCAR_LEN_SEG;
      const along = halfIsCenter ? (u - 0.5) * length : u * length;
      const zig = halfIsCenter ? 0 : Math.sin(u * 9.0 + seedVal * 12.0) * width * 0.14;
      for (let iw = 0; iw <= SCAR_WID_SEG; iw++) {
        const v = iw / SCAR_WID_SEG;
        const lat = (v - 0.5) * width + zig;
        const wx = cx + dirX * along + rightX * lat;
        const wz = cz + dirZ * along + rightZ * lat;
        const wy = heightAt(wx, wz) + 0.042;
        const vi = baseV + il * cols + iw;
        const v3 = vi * 3;
        const v2 = vi * 2;
        const v4 = vi * 4;
        sPosArr[v3] = wx; sPosArr[v3 + 1] = wy; sPosArr[v3 + 2] = wz;
        sUvArr[v2] = u; sUvArr[v2 + 1] = v;
        sMetaArr[v4] = revealU; sMetaArr[v4 + 1] = coolU; sMetaArr[v4 + 2] = hot; sMetaArr[v4 + 3] = mode;
        sSeedArr[vi] = seedVal;
      }
    }
  }

  function update(dt, camera) {
    if (camera) warmCam.position.copy(camera.position);
    uT.value += dt;

    let bCount = 0;

    // 1) Step held charge crescent
    if (held) {
      const h = held;
      h.t += dt;
      if (h.holding) h.camT += dt;
      else h.throwT += dt;
      h.pulseFlare = Math.max(0, h.pulseFlare - dt * 2.8);

      const k = h.size;
      const feetVec = h.feet ? resolveVec(h.feet, vFeet) : vFeet.copy(h.feetFallback);
      feetVec.y = heightAt(feetVec.x, feetVec.z);
      const handPos = resolveHand(h.getHand, 'R', h.posFallback, vHand);

      let aimYaw = h.yaw;
      if (h.hasTarget) {
        const dx = h.targetVec.x - feetVec.x;
        const dz = h.targetVec.z - feetVec.z;
        if (dx * dx + dz * dz > 0.04) aimYaw = Math.atan2(dx, dz);
      }
      const fx = Math.sin(aimYaw), fz = Math.cos(aimYaw);
      const rx = -fz, rz = fx;
      h.aimDir.set(fx, 0, fz);

      if (h.holding) {
        let lv = 0;
        for (const g of FIRE_CRESCENT_TIERS.chargeGrows) if (h.t >= g) lv++;
        if (lv > h.level) {
          h.level = lv;
          h.pulseFlare = lv === 3 ? 0.85 : 0.55;
          onChargeStep?.(arrOf(handPos), lv, { feet: arrOf(feetVec), size: k });
        }
        onChargeTick?.(arrOf(feetVec), arrOf(handPos), {
          t: h.t,
          dt,
          level: h.level,
          progress: clamp(h.t / Math.max(0.1, h.fullCharge), 0, 1),
          size: k,
        });
      }

      if (feetScorch && !feetScorch.cooling) {
        feetScorch.x = feetVec.x;
        feetScorch.z = feetVec.z;
        feetScorch.radius = (0.95 + h.level * 0.24) * k;
        feetScorch.hot = lerp(0.35, 0.98, clamp(h.t / Math.max(0.1, h.fullCharge), 0, 1));
      }

      const throwU = h.releasing ? clamp(h.throwT / Math.max(0.02, h.throwHit), 0, 1) : 0;
      const lvl = h.level;
      const tier = FIRE_CRESCENT_TIERS.tiers[lvl] || FIRE_CRESCENT_TIERS.tiers[3];

      // Coiled crescent hovers cleanly beside Vivi's right arm, pulling back slightly on throw wind-up
      const coilRad = lerp(0.54, 1.06, clamp(h.t / Math.max(0.1, h.fullCharge), 0, 1)) * k * (1 + throwU * 0.14);
      const coilWid = lerp(0.34, 0.64, clamp(h.t / Math.max(0.1, h.fullCharge), 0, 1)) * k;
      const coilArc = lerp(1.45, 2.22, clamp(h.t / Math.max(0.1, h.fullCharge), 0, 1));
      const bx = handPos.x + rx * (0.34 - 0.10 * throwU) * k + fx * (0.10 - 0.22 * throwU) * k;
      const by = handPos.y + 0.16 * k;
      const bz = handPos.z + rz * (0.34 - 0.10 * throwU) * k + fz * (0.10 - 0.22 * throwU) * k;

      const fadeIn = smoothstep(0.0, 0.10, h.t);
      const coilSpin = -0.32 + Math.sin(h.t * 4.5) * 0.08 - throwU * 0.42;
      const boost = lerp(0.20, 1.25, lvl / 3) + h.pulseFlare + throwU * 0.45;
      bCount = pushBladeInstance(
        bCount,
        bx, by, bz,
        coilRad, fx, 0, fz, 0.85,
        coilWid, coilArc, coilSpin,
        1.0 + lvl * 0.10, fadeIn * 0.96, 0.0, boost, h.seed,
      );

      // Lv.3 counter-angled echo sliver signaling Twin Cross-Slash readiness
      if (lvl >= 3) {
        const echoIn = smoothstep(FIRE_CRESCENT_TIERS.chargeGrows[2], FIRE_CRESCENT_TIERS.chargeGrows[2] + 0.22, h.t);
        if (echoIn > 0.01) {
          bCount = pushBladeInstance(
            bCount,
            bx - rx * 0.04 * k, by + 0.06 * k, bz - rz * 0.04 * k,
            coilRad * 0.82, fx, 0, fz, -0.38,
            coilWid * 0.90, coilArc * 0.96, -coilSpin * 0.72,
            1.08, echoIn * 0.90, 0.0, boost * 0.85, h.seed + 0.37,
          );
        }
      }

      if (h.releasing && h.throwT >= h.throwHit) {
        const origin = [
          feetVec.x + fx * 0.72 * k,
          heightAt(feetVec.x + fx * 0.72 * k, feetVec.z + fz * 0.72 * k) + 1.04 * k,
          feetVec.z + fz * 0.72 * k,
        ];
        const scarRef = spawnGroundScar({
          origin: [feetVec.x, feetVec.y, feetVec.z],
          yaw: aimYaw,
          level: lvl,
          tier,
          size: k,
        });
        const tVec = h.hasTarget ? h.targetVec : null;
        spawnFlyingBlade({
          pos: origin,
          dir: [fx, 0, fz],
          level: lvl,
          tier,
          roll: tier.roll,
          size: k,
          delay: 0,
          isTwin: false,
          scarRef,
          targetVec: tVec,
        });
        if (tier.twin) {
          spawnFlyingBlade({
            pos: origin,
            dir: [fx, 0, fz],
            level: lvl,
            tier,
            roll: -tier.roll,
            size: k,
            delay: 0.070,
            isTwin: true,
            scarRef: null,
            targetVec: tVec,
          });
        }
        held = null;
      }
    }

    // 2) Step flying 3D crescents
    const dummies = getDummies ? getDummies() : [];
    for (let i = blades.length - 1; i >= 0; i--) {
      const b = blades[i];
      b.t += dt;
      const age = b.t - b.delay;
      if (age < 0) continue;

      if (!b.launched) {
        b.launched = true;
        if (ribbons) {
          const rw = (0.14 + b.level * 0.03) * b.size;
          const rlife = 0.24 + b.level * 0.03;
          b.ribbons.push(
            ribbons.begin({ palette: 'fire', width: rw, life: rlife, minStep: 0.10 }),
            ribbons.begin({ palette: 'fire', width: rw, life: rlife, minStep: 0.10 }),
          );
          const tips = computeHornTips(b.x, b.y, b.z, b.dx, b.dy, b.dz, b.roll, b.radius0, b.arc, b.spin);
          if (b.ribbons[0]) ribbons.push(b.ribbons[0], tips[0]);
          if (b.ribbons[1]) ribbons.push(b.ribbons[1], tips[1]);
        }
        onLaunch?.([b.x, b.y, b.z], [b.dx, b.dy, b.dz], {
          level: b.level,
          roll: b.roll,
          isTwin: b.isTwin,
          heavy: b.tier.heavy,
          size: b.size,
        });
      }

      const stepDist = b.speed * dt;
      b.x += b.dx * stepDist;
      b.z += b.dz * stepDist;
      b.dist += stepDist;
      // Hug real terrain height smoothly while skimming forward
      const gy = heightAt(b.x, b.z);
      b.y = gy + 1.04 * b.size;
      b.spin += b.spinRate * dt;

      const u = clamp(b.dist / Math.max(0.1, b.maxDist), 0, 1);
      const rad = lerp(b.radius0, b.radius1, smoothstep(0, 0.35, u));
      const dissolve = smoothstep(0.66, 1.0, u);
      const alpha = smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.90, 1.0, u));

      // Progressive ground scar reveal behind primary crescent
      if (b.scarRef) {
        const scarU = clamp((b.dist + 0.35 * b.size) / Math.max(0.5, b.scarRef.length), 0, 1);
        b.scarRef.revealU = Math.max(b.scarRef.revealU, scarU);
      }

      // Check dummy collisions along crescent arc
      if (dummies && dummies.length && dissolve < 0.72) {
        const rx = -b.dz, rz = b.dx;
        for (let di = 0; di < dummies.length; di++) {
          const dm = dummies[di];
          if (!dm || !dm.pos || b.done.has(di)) continue;
          const vx = dm.pos.x - b.x;
          const vz = dm.pos.z - b.z;
          const fwdOff = vx * b.dx + vz * b.dz;
          const latOff = Math.abs(vx * rx + vz * rz);
          const rHit = (dm.radius || 0.45) + b.tier.hitRadius * b.size;
          if (Math.abs(fwdOff) <= 1.05 * b.size && latOff <= rHit) {
            b.done.add(di);
            const hitY = dm.pos.y + (dm.height || 1.85) * 0.56;
            const hitPos = [dm.pos.x, hitY, dm.pos.z];
            if (typeof dm.hit === 'function') dm.hit(hitPos, b.isTwin ? b.tier.hitPower * 0.65 : b.tier.hitPower);
            onDummyHit?.(hitPos, {
              level: b.level,
              dir: [b.dx, b.dy, b.dz],
              isTwin: b.isTwin,
              heavy: b.tier.heavy,
              size: b.size,
              first: !b.hitOnce,
            });
            b.hitOnce = true;
          }
        }
      }

      if (dissolve < 0.72 && b.ribbons.length) {
        const tips = computeHornTips(b.x, b.y, b.z, b.dx, b.dy, b.dz, b.roll, rad, b.arc, b.spin);
        if (b.ribbons[0]) ribbons.push(b.ribbons[0], tips[0]);
        if (b.ribbons[1]) ribbons.push(b.ribbons[1], tips[1]);
      } else if (dissolve >= 0.72 && b.ribbons.length) {
        endBladeRibbons(b);
      }

      onFly?.([b.x, b.y, b.z], [b.dx, b.dy, b.dz], {
        level: b.level,
        heavy: b.tier.heavy,
        isTwin: b.isTwin,
        left: Math.max(0, (b.maxDist - b.dist) / Math.max(1, b.speed)),
      });

      if (b.dist >= b.maxDist || alpha <= 0.004) {
        endBladeRibbons(b);
        blades.splice(i, 1);
        continue;
      }

      const boost = (1.15 + b.level * 0.14) * (1.0 - 0.35 * dissolve);
      bCount = pushBladeInstance(
        bCount,
        b.x, b.y, b.z,
        rad, b.dx, b.dy, b.dz, b.roll,
        b.width, b.arc, b.spin,
        1.08 + b.level * 0.08, alpha, dissolve, boost, b.seed,
      );
    }

    bGeo.instanceCount = bCount;
    bladeMesh.visible = bCount > 0;
    if (bCount > 0) {
      attrBPos.needsUpdate = true;
      attrBAxis.needsUpdate = true;
      attrBGeom.needsUpdate = true;
      attrBState.needsUpdate = true;
    }

    // 3) Step ground slash scars & feet heat scorch
    let sSlots = 0;

    if (feetScorch) {
      if (feetScorch.cooling) {
        feetScorch.cool += dt / 0.44;
      }
      if (feetScorch.cool >= 1.0) {
        feetScorch = null;
      } else if (sSlots < MAX_SCARS) {
        writeScarQuad(
          sSlots++,
          feetScorch.x, feetScorch.z,
          0, 1, -1, 0,
          feetScorch.radius * 2, feetScorch.radius * 2,
          true, 1.0, feetScorch.cool, feetScorch.hot, 1.0, feetScorch.seed,
        );
      }
    }

    for (let i = scars.length - 1; i >= 0; i--) {
      const sc = scars[i];
      // Ensure reveal completes even if crescent expired early
      if (sc.revealU < 1.0) {
        sc.revealU = Math.min(1.0, sc.revealU + dt * 2.6);
      }
      while (sc.nextLick < sc.licks && sc.revealU >= (sc.nextLick + 0.45) / sc.licks) {
        const uL = (sc.nextLick + 0.5) / sc.licks;
        const fx = Math.sin(sc.yaw), fz = Math.cos(sc.yaw);
        const rx = -fz, rz = fx;
        const zig = Math.sin(uL * 9.0 + sc.seed * 12.0) * sc.width * 0.14;
        const lx = sc.x + fx * (uL * sc.length) + rx * zig;
        const lz = sc.z + fz * (uL * sc.length) + rz * zig;
        onScarLick?.([lx, heightAt(lx, lz), lz], {
          level: sc.level,
          index: sc.nextLick,
          count: sc.licks,
          yaw: sc.yaw,
          size: sc.size,
        });
        sc.nextLick++;
      }

      if (sc.revealU >= 0.99) {
        sc.coolT += dt;
        if (!sc.aftermathDone && sc.coolT >= 0.36) {
          sc.aftermathDone = true;
          const fx = Math.sin(sc.yaw), fz = Math.cos(sc.yaw);
          const mx = sc.x + fx * (sc.length * 0.5);
          const mz = sc.z + fz * (sc.length * 0.5);
          onScarAftermath?.([mx, heightAt(mx, mz), mz], {
            level: sc.level,
            yaw: sc.yaw,
            length: sc.length,
            size: sc.size,
            seams: sc.seams,
          });
        }
      }

      const coolU = clamp(sc.coolT / sc.duration, 0, 1);
      if (coolU >= 1.0) {
        scars.splice(i, 1);
        continue;
      }

      if (sSlots < MAX_SCARS) {
        const fx = Math.sin(sc.yaw), fz = Math.cos(sc.yaw);
        const rx = -fz, rz = fx;
        writeScarQuad(
          sSlots++,
          sc.x, sc.z,
          fx, fz, rx, rz,
          sc.length, sc.width,
          false, sc.revealU, coolU, 0.75 + sc.level * 0.25, 0.0, sc.seed,
        );
      }
    }

    sGeo.setDrawRange(0, sSlots * trisPerScar * 3);
    scarMesh.visible = sSlots > 0;
    if (sSlots > 0) {
      attrSPos.needsUpdate = true;
      attrSUv.needsUpdate = true;
      attrSMeta.needsUpdate = true;
      attrSSeed.needsUpdate = true;
    }

    object.visible = isActive();
  }

  function isActive() {
    return !!(held || blades.length > 0 || scars.length > 0 || feetScorch);
  }

  function clear() {
    held = null;
    for (const b of blades) endBladeRibbons(b);
    blades.length = 0;
    scars.length = 0;
    feetScorch = null;
    camK = 0; camLeft = 0; camWasHeld = false;
    bGeo.instanceCount = 0;
    bladeMesh.visible = false;
    sGeo.setDrawRange(0, 0);
    scarMesh.visible = false;
    object.visible = false;
  }

  function setDepth(tex, near = 0.15, far = 260, w = 800, h = 600) {
    uDepthTex.value = tex || null;
    uHasDepth.value = tex ? 1.0 : 0.0;
    uNear.value = near;
    uFar.value = far;
    uRes.value.set(w, h);
  }

  function setFog({ colour, density } = {}) {
    if (colour != null) {
      fogCol.set(colour);
      uFog.value.set(fogCol.r, fogCol.g, fogCol.b);
    }
    if (density != null) uFogD.value = density;
  }

  function warm(renderer, targetScene = null, targetCam = null) {
    if (!renderer) return;
    const wasVis = object.visible;
    const bVis = bladeMesh.visible;
    const sVis = scarMesh.visible;
    const bIc = bGeo.instanceCount;
    const sDr = sGeo.drawRange.count;

    object.visible = true;
    bladeMesh.visible = true;
    bGeo.instanceCount = 1;
    bPosArr[0] = 0; bPosArr[1] = -30; bPosArr[2] = 0; bPosArr[3] = 0.1;
    bAxisArr[0] = 0; bAxisArr[1] = 0; bAxisArr[2] = 1; bAxisArr[3] = 0;
    bGeomArr[0] = 0.1; bGeomArr[1] = 1.0; bGeomArr[2] = 0; bGeomArr[3] = 1.0;
    bStateArr[0] = 0.0; bStateArr[1] = 0.0; bStateArr[2] = 0.0; bStateArr[3] = 0.0;
    attrBPos.needsUpdate = attrBAxis.needsUpdate = attrBGeom.needsUpdate = attrBState.needsUpdate = true;

    scarMesh.visible = true;
    writeScarQuad(0, 0, -30, 0, 1, -1, 0, 1, 1, true, 0, 1, 0, 0, 0);
    attrSPos.needsUpdate = attrSUv.needsUpdate = attrSMeta.needsUpdate = attrSSeed.needsUpdate = true;
    sGeo.setDrawRange(0, trisPerScar * 3);

    renderer.compile(targetScene || object, targetCam || warmCam);

    bGeo.instanceCount = bIc;
    bladeMesh.visible = bVis;
    sGeo.setDrawRange(0, sDr);
    scarMesh.visible = sVis;
    object.visible = wasVis;
  }

  return {
    object,
    ready: Promise.resolve(),
    isReady: () => true,
    isActive,
    get holdingLance() { return !!(held && held.holding); },
    get lanceLevel() { return held ? held.level : -1; },
    get chargeCamOn() { return camK > 0; },
    get chargeCamYaw() { return camWay + Math.PI; },
    getScarSeams: () => lastScarSeams,
    lance,
    aimLance,
    releaseLance,
    dropLance,
    applyChargeCam,
    update,
    setFog,
    setDepth,
    clear,
    warm,
  };
}
