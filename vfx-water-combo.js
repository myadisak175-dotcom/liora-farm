/* ==========================================================================
   vfx-water-combo.js  —  Unreal × Houdini Stylized 3D Water Combo Kit
   (8 Dec 2026: Demon Slayer Water Breathing Deep Ocean Cobalt-Indigo +
    Masked Whitewater Foam Lace + Wet Sunlight Specular for 💧 คอมโบ 1–4)

   One job: render and drive 3D sculpted Hydro-Bolts, Beat 4's Giant Ocean
   Torrent Core + orbiting satellites, and 3D Masked Liquid Impact Splashes
   in 2 instanced draw calls (0 draws idle), sharing `vfxUnrealWaterSurface`
   from `vfx-shader-chunks.js` and trailing `'waterAnime'` ribbons from
   `vfx-ribbon-trail.js`.

   Usage:
     import { createVfxWaterCombo } from './vfx-water-combo.js';
     const waterCombo = createVfxWaterCombo({ ribbons, fog, sunDir, seed, onCast, onFly, onImpact });
     vfxRoot.add(waterCombo.object);
     waterCombo.warm(renderer);
     waterCombo.bolts(count, from, target, { beat, normal, wide });
     waterCombo.finisher(from, target, { beat: 3, normal });
     waterCombo.splash(pos, normal, { scale, life, heavy });
     waterCombo.update(dt);
     waterCombo.clear();
   ========================================================================== */
import * as THREE from 'three';
import {
  VFX_NOISE_GLSL,
  VFX_DISSOLVE_GLSL,
  VFX_BASIS_GLSL,
  VFX_WATER_SURFACE_GLSL,
  VFX_EDGE_GLSL,
  VFX_PREMUL_BLEND,
  VFX_PALETTES,
} from './vfx-shader-chunks.js';

export const WATER_COMBO = Object.freeze({
  speed: 24.0,          // m/s Hydro-Bolt flight speed (beats 1–3)
  finisherSpeed: 19.5,  // m/s Beat 4 Giant Ocean Torrent Core speed
  gap: 0.045,           // s stagger between multi-bolt shots
  length: 1.12,         // m length of standard Hydro-Bolt
  rad: 0.34,            // m radius of standard Hydro-Bolt
  grow: 0.075,          // s launch grow-in
  spread: 0.24,         // m target spread
  leave: 0.14,          // m hand spread
  bow: 0.60,            // m lateral arc bow
  bowFull: 7.0,         // m flight range for full bow
  beadDist: 0.34,       // m between trailing water beads callback signals
});

const TAU = Math.PI * 2;
const MAX_BOLTS = 16;
const MAX_SPLASHES = 12;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toFogColor(c) {
  if (c && c.isColor) return c.clone();
  if (Array.isArray(c)) return new THREE.Color(c[0], c[1], c[2]);
  return new THREE.Color(c ?? 0x9cb4c9);
}

// ============================================================================
// 1. Procedural Streamlined Fluted 3D Hydro-Bolt Geometry (576 tris)
//    Aligned along +Z: tail tip at z = -0.48, blunt hydro nose at z = +0.52.
// ============================================================================
function buildHydroBoltGeo(radSeg = 18, lenSeg = 16) {
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];

  const profileAt = (v, ang) => {
    const z = -0.48 + v * 1.00;
    // Blunt hydrodynamic wave nose (v near 0.78..1.0) tapering smoothly to helical tail (v = 0)
    const nose = Math.sqrt(Math.max(0, 1.0 - Math.pow(clamp((v - 0.72) / 0.28, 0, 1), 2.0)));
    const tail = Math.pow(clamp(v / 0.76, 0, 1), 0.72);
    const flute = 1.0 + 0.14 * Math.sin(ang * 3.0 - v * 6.5) * Math.sin(v * Math.PI);
    const r = Math.max(0.002, (v < 0.72 ? tail : nose) * flute);
    return [r, z];
  };

  for (let iy = 0; iy <= lenSeg; iy++) {
    const v = iy / lenSeg;
    for (let ix = 0; ix <= radSeg; ix++) {
      const u = ix / radSeg;
      const ang = u * TAU;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const [r, z] = profileAt(v, ang);
      pos.push(ca * r, sa * r, z);
      uv.push(u, v);

      // Analytic finite-difference surface normal for smooth wet specular highlights
      const dv = 0.015, da = 0.025;
      const [rV1, zV1] = profileAt(Math.min(1, v + dv), ang);
      const [rV0, zV0] = profileAt(Math.max(0, v - dv), ang);
      const [rA1] = profileAt(v, ang + da);
      const [rA0] = profileAt(v, ang - da);
      const dPz = zV1 - zV0;
      const dPr = rV1 - rV0;
      const dPa = (rA1 - rA0) / (2 * da);
      // Tangent along +v: (ca*dPr, sa*dPr, dPz); tangent along +ang: (-sa*r + ca*dPa, ca*r + sa*dPa, 0)
      const tvx = ca * dPr, tvy = sa * dPr, tvz = dPz;
      const tax = -sa * r + ca * dPa, tay = ca * r + sa * dPa, taz = 0;
      let nx = tay * tvz - taz * tvy;
      let ny = taz * tvx - tax * tvz;
      let nz = tax * tvy - tay * tvx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nor.push(nx / nl, ny / nl, nz / nl);
    }
  }

  const row = radSeg + 1;
  for (let iy = 0; iy < lenSeg; iy++) {
    for (let ix = 0; ix < radSeg; ix++) {
      const a = iy * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

// ============================================================================
// 2. Procedural Flared 3D Liquid Splash-Cup Geometry (448 tris)
//    Aligned along +Z: tight throat at z = 0 -> sweeping outward curling crown.
// ============================================================================
function buildWaterSplashGeo(radSeg = 28, ringSeg = 8) {
  // [radial, zForward]
  const profile = [
    [0.14, 0.00],
    [0.32, 0.16],
    [0.52, 0.34],
    [0.72, 0.46],
    [0.88, 0.49],
    [1.00, 0.44],
    [1.09, 0.34],
    [1.15, 0.20],
    [1.18, 0.05],
  ];
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];

  for (let iy = 0; iy <= ringSeg; iy++) {
    const v = iy / ringSeg;
    const [radBase, zBase] = profile[iy];
    const [rPrev, zPrev] = profile[Math.max(0, iy - 1)];
    const [rNext, zNext] = profile[Math.min(ringSeg, iy + 1)];
    const dr = rNext - rPrev, dz = zNext - zPrev;
    for (let ix = 0; ix <= radSeg; ix++) {
      const u = ix / radSeg;
      const a = u * TAU;
      const lobe = 1.0 + 0.12 * Math.sin(a * 7.0) * v;
      const ca = Math.cos(a), sa = Math.sin(a);
      const r = radBase * lobe;
      pos.push(ca * r, sa * r, zBase);
      // Outward/forward normal across curved splash cup
      let nx = ca * dz, ny = sa * dz, nz = -dr;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nor.push(nx / nl, ny / nl, nz / nl);
      uv.push(u, v);
    }
  }

  const row = radSeg + 1;
  for (let iy = 0; iy < ringSeg; iy++) {
    for (let ix = 0; ix < radSeg; ix++) {
      const a = iy * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

// ============================================================================
// 3. Shaders (using shared VFX_WATER_SURFACE_GLSL)
// ============================================================================
const BOLT_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world center, w: radius (m)
attribute vec4 iAxis;  // xyz: unit flight dir, w: length (m)
attribute vec4 iState; // x: alpha, y: ageU (0..1), z: roll (rad), w: seed

uniform float uT;

varying vec2 vUv;
varying vec3 vNorm, vView;
varying float vAlpha, vAge, vSeed, vDist;
${VFX_BASIS_GLSL}

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.005) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iAxis.xyz + vec3(0.0, 0.0, 1e-5));
  vec3 right, up;
  vfxBasisFromDir(fwd, right, up);
  float cr = cos(iState.z), sr = sin(iState.z);
  vec3 rRot = right * cr + up * sr;
  vec3 uRot = -right * sr + up * cr;

  // Dynamic traveling hydrodynamic surface ripple along bolt body
  float ripple = 1.0 + 0.09 * sin(uv.y * 10.0 - uT * 20.0 + iState.w * 6.28318);
  vec3 lp = vec3(position.xy * (iPos.w * ripple), position.z * iAxis.w);
  vec3 wp = iPos.xyz + rRot * lp.x + uRot * lp.y + fwd * lp.z;

  vec3 nLocal = normalize(vec3(normal.xy / max(0.05, iPos.w), normal.z / max(0.05, iAxis.w)));
  vec3 wn = normalize(rRot * nLocal.x + uRot * nLocal.y + fwd * nLocal.z);

  vUv = uv;
  vNorm = wn;
  vView = normalize(cameraPosition - wp);
  vAlpha = iState.x;
  vAge = iState.y;
  vSeed = iState.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const BOLT_FS = /* glsl */`
uniform vec3 uCore, uPri, uSec, uDeep, uFog;
uniform float uT, uFogD;

varying vec2 vUv;
varying vec3 vNorm, vView;
varying float vAlpha, vAge, vSeed, vDist;
${VFX_NOISE_GLSL}
${VFX_DISSOLVE_GLSL}
${VFX_EDGE_GLSL}
${VFX_WATER_SURFACE_GLSL}

void main() {
  if (vAlpha <= 0.006) discard;
  float u = vUv.x;
  float v = vUv.y; // 0 = tail tip, 1 = forward rounded hydro nose

  vec2 cUv = vec2(cos(u * 6.2831853), sin(u * 6.2831853));
  vec2 flowUv = cUv * 1.45 + vec2(v * 3.8 - uT * 4.8, vSeed * 11.3);
  vec2 foamUv = cUv * 2.15 + vec2(v * 4.6 - uT * 3.2, vSeed * 7.7);

  // Cohesive rounded wave-nose (v > 0.42), tapering into trailing helical liquid ribbons at tail
  float spiralRib = 0.5 + 0.5 * sin(u * 18.849556 - v * 9.0 + uT * 10.0);
  float shapeMask = clamp(smoothstep(0.0, 0.28, v) * (0.76 + 0.24 * spiralRib + smoothstep(0.55, 0.92, v) * 0.36), 0.0, 1.0);
  if (shapeMask <= 0.008) discard;

  float dissolveU = smoothstep(0.74, 1.0, vAge);
  float crestRidge = pow(max(1e-4, spiralRib), 7.0);
  float tipCap = smoothstep(0.84, 0.99, v) * 0.54;
  float foamBias = clamp(tipCap + crestRidge * 0.60, 0.0, 0.85);

  vec4 surf = vfxUnrealWaterSurface(
    flowUv, foamUv, vNorm, vView,
    shapeMask, v, dissolveU, foamBias,
    vAlpha, 0.88, uCore, uPri, uSec, uDeep
  );
  if (surf.a <= 0.008) discard;
  surf.rgb = vfxFogPremul(surf.rgb, surf.a, uFog, uFogD, vDist);
  gl_FragColor = surf;
}`;

const SPLASH_VS = /* glsl */`
attribute vec4 iPos;   // xyz: impact center, w: radius (m)
attribute vec4 iAxis;  // xyz: splash outward normal, w: axial height (m)
attribute vec4 iState; // x: alpha, y: ageU (0..1), z: spin (rad), w: seed

varying vec2 vUv;
varying vec3 vNorm, vView;
varying float vAlpha, vAge, vSeed, vDist;
${VFX_BASIS_GLSL}

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iAxis.xyz + vec3(0.0, 1e-5, 0.0));
  vec3 right, up;
  vfxBasisFromDir(fwd, right, up);
  float cr = cos(iState.z), sr = sin(iState.z);
  vec3 rRot = right * cr + up * sr;
  vec3 uRot = -right * sr + up * cr;

  vec3 wp = iPos.xyz + (rRot * position.x + uRot * position.y) * iPos.w + fwd * (position.z * iAxis.w);
  vec3 wn = normalize(rRot * normal.x + uRot * normal.y + fwd * normal.z);

  vUv = uv;
  vNorm = wn;
  vView = normalize(cameraPosition - wp);
  vAlpha = iState.x;
  vAge = iState.y;
  vSeed = iState.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SPLASH_FS = /* glsl */`
uniform vec3 uCore, uPri, uSec, uDeep, uFog;
uniform float uT, uFogD;

varying vec2 vUv;
varying vec3 vNorm, vView;
varying float vAlpha, vAge, vSeed, vDist;
${VFX_NOISE_GLSL}
${VFX_DISSOLVE_GLSL}
${VFX_EDGE_GLSL}
${VFX_WATER_SURFACE_GLSL}

void main() {
  if (vAlpha <= 0.006) discard;
  float ang = vUv.x * 6.2831853;
  float v = vUv.y; // 0 = inner throat, 1 = flared outer splash tongues

  vec2 circ = vec2(cos(ang), sin(ang));
  vec2 flowUv = circ * 2.4 + vec2(v * 3.6 - vAge * 4.4, vSeed * 13.7);
  vec2 foamUv = circ * 3.4 + vec2(v * 4.2 - vAge * 3.8, vSeed * 9.3);

  // Scalloped spiky liquid splash tongues so outer rim never clips on a circle!
  float nLobe = vfxFbm3(flowUv * 1.15);
  float finA = pow(max(1e-4, 0.5 + 0.5 * sin(ang * 7.0 + vSeed * 21.1 + nLobe * 2.2)), 2.15);
  float finB = pow(max(1e-4, 0.5 + 0.5 * cos(ang * 13.0 - vSeed * 17.3 + nLobe * 1.6)), 2.45);
  float finPeak = clamp(0.30 + 0.38 * finA + 0.24 * finB + (nLobe - 0.5) * 0.18, 0.20, 0.94);
  float tipDist = finPeak - v;
  if (tipDist < 0.0) discard;

  float shapeMask = clamp(smoothstep(0.0, 0.14, v) * smoothstep(0.0, 0.12, tipDist), 0.0, 1.0);
  float dissolveU = smoothstep(0.16, 0.95, vAge);
  // Inner throat breaks up first -> flying whitewater droplets burst outward!
  float dirCoord = clamp(v * 0.72 + (1.0 - tipDist) * 0.28, 0.0, 1.0);
  float tipFoam = (1.0 - smoothstep(0.012, 0.11, tipDist)) * smoothstep(0.20, 0.65, nLobe + 0.30);
  float foamBias = clamp(max(tipFoam, (1.0 - smoothstep(0.06, 0.28, v)) * 0.45), 0.0, 1.0);

  vec4 surf = vfxUnrealWaterSurface(
    flowUv, foamUv, vNorm, vView,
    shapeMask, dirCoord, dissolveU, foamBias,
    vAlpha, 1.05, uCore, uPri, uSec, uDeep
  );
  if (surf.a <= 0.008) discard;
  surf.rgb = vfxFogPremul(surf.rgb, surf.a, uFog, uFogD, vDist);
  gl_FragColor = surf;
}`;

// ============================================================================
// 4. Main Factory: createVfxWaterCombo
// ============================================================================
export function createVfxWaterCombo({
  ribbons = null,
  fog = { colour: 0x9cb4c9, density: 0.0045 },
  sunDir = null,
  seed = 20261208,
  onCast = null,
  onFly = null,
  onImpact = null,
} = {}) {
  const rng = mulberry32(seed);
  const rand = (a, b) => a + (b - a) * rng();
  const C = WATER_COMBO;
  const pal = VFX_PALETTES.water;

  const object = new THREE.Group();
  object.name = 'vfx-water-combo';

  const fogCol = toFogColor(fog?.colour);
  const sharedUniforms = {
    uT: { value: 0 },
    uCore: { value: new THREE.Vector3(...pal.core) },
    uPri: { value: new THREE.Vector3(...pal.primary) },
    uSec: { value: new THREE.Vector3(...pal.secondary) },
    uDeep: { value: new THREE.Vector3(...pal.deep) },
    uFog: { value: fogCol },
    uFogD: { value: fog?.density ?? 0.0045 },
  };
  void sunDir;

  // ---- Instanced 3D Hydro-Bolts (1 draw call)
  const baseBoltGeo = buildHydroBoltGeo(18, 16);
  const boltGeo = new THREE.InstancedBufferGeometry();
  boltGeo.index = baseBoltGeo.index;
  boltGeo.attributes.position = baseBoltGeo.attributes.position;
  boltGeo.attributes.normal = baseBoltGeo.attributes.normal;
  boltGeo.attributes.uv = baseBoltGeo.attributes.uv;

  const boltPos = new Float32Array(MAX_BOLTS * 4);
  const boltAxis = new Float32Array(MAX_BOLTS * 4);
  const boltState = new Float32Array(MAX_BOLTS * 4);
  const bPosAttr = new THREE.InstancedBufferAttribute(boltPos, 4).setUsage(THREE.DynamicDrawUsage);
  const bAxisAttr = new THREE.InstancedBufferAttribute(boltAxis, 4).setUsage(THREE.DynamicDrawUsage);
  const bStateAttr = new THREE.InstancedBufferAttribute(boltState, 4).setUsage(THREE.DynamicDrawUsage);
  boltGeo.setAttribute('iPos', bPosAttr);
  boltGeo.setAttribute('iAxis', bAxisAttr);
  boltGeo.setAttribute('iState', bStateAttr);
  boltGeo.instanceCount = 0;

  const boltMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    vertexShader: BOLT_VS,
    fragmentShader: BOLT_FS,
    side: THREE.DoubleSide,
    ...VFX_PREMUL_BLEND,
  });
  const boltMesh = new THREE.Mesh(boltGeo, boltMat);
  boltMesh.frustumCulled = false;
  boltMesh.visible = false;
  boltMesh.renderOrder = 8;
  boltMesh.userData.noGrade = true;
  object.add(boltMesh);

  // ---- Instanced 3D Masked Liquid Impact Splashes (1 draw call)
  const baseSplashGeo = buildWaterSplashGeo(28, 8);
  const splashGeo = new THREE.InstancedBufferGeometry();
  splashGeo.index = baseSplashGeo.index;
  splashGeo.attributes.position = baseSplashGeo.attributes.position;
  splashGeo.attributes.normal = baseSplashGeo.attributes.normal;
  splashGeo.attributes.uv = baseSplashGeo.attributes.uv;

  const splashPos = new Float32Array(MAX_SPLASHES * 4);
  const splashAxis = new Float32Array(MAX_SPLASHES * 4);
  const splashState = new Float32Array(MAX_SPLASHES * 4);
  const sPosAttr = new THREE.InstancedBufferAttribute(splashPos, 4).setUsage(THREE.DynamicDrawUsage);
  const sAxisAttr = new THREE.InstancedBufferAttribute(splashAxis, 4).setUsage(THREE.DynamicDrawUsage);
  const sStateAttr = new THREE.InstancedBufferAttribute(splashState, 4).setUsage(THREE.DynamicDrawUsage);
  splashGeo.setAttribute('iPos', sPosAttr);
  splashGeo.setAttribute('iAxis', sAxisAttr);
  splashGeo.setAttribute('iState', sStateAttr);
  splashGeo.instanceCount = 0;

  const splashMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    vertexShader: SPLASH_VS,
    fragmentShader: SPLASH_FS,
    side: THREE.DoubleSide,
    ...VFX_PREMUL_BLEND,
  });
  const splashMesh = new THREE.Mesh(splashGeo, splashMat);
  splashMesh.frustumCulled = false;
  splashMesh.visible = false;
  splashMesh.renderOrder = 9;
  splashMesh.userData.noGrade = true;
  object.add(splashMesh);

  const flying = [];
  const activeSplashes = [];

  function endRibbons(n) {
    if (ribbons) for (const id of n.ribbons) if (id >= 0) ribbons.end(id);
    n.ribbons.length = 0;
  }

  function splash(pos, normal = [0, 1, 0], { scale = 1.0, life = 0.36, heavy = false } = {}) {
    const nrm = unit(normal);
    const spawnOne = (sc, lf, delay) => {
      if (activeSplashes.length >= MAX_SPLASHES) activeSplashes.shift();
      activeSplashes.push({
        x: pos[0] + nrm[0] * 0.06,
        y: pos[1] + nrm[1] * 0.06,
        z: pos[2] + nrm[2] * 0.06,
        nx: nrm[0], ny: nrm[1], nz: nrm[2],
        r0: 0.25 * sc,
        r1: (heavy ? 1.85 : 1.18) * sc,
        h0: 0.32 * sc,
        h1: (heavy ? 1.55 : 0.96) * sc,
        spin: rng() * TAU,
        spinRate: rand(-2.2, 2.2),
        seed: rng(),
        age: -delay,
        life: lf,
      });
    };
    spawnOne(scale, life, 0);
    if (heavy || scale > 1.1) {
      spawnOne(scale * 1.24, life * 1.15, 0.045);
    }
  }

  function land(n) {
    endRibbons(n);
    const last = n.index === n.count - 1;
    if (!n.finisher) {
      splash(n.to, n.normal, { scale: n.wave ? 1.15 : (last ? 1.02 : 0.84), life: n.wave ? 0.40 : 0.34, heavy: false });
    }
    if (onImpact) {
      onImpact(n.to, {
        beat: n.beat,
        index: n.index,
        count: n.count,
        last,
        wave: !!n.wave,
        finisher: !!n.finisher,
        heavy: !!n.finisher,
        dir: n.way,
        normal: n.normal,
      });
    }
  }

  function bolts(count, from, target, { beat = 0, normal = null, wide = false } = {}) {
    count = Math.max(1, Math.min(3, count | 0));
    const dx = target[0] - from[0], dy = target[1] - from[1], dz = target[2] - from[2];
    const far = Math.hypot(dx, dy, dz) || 1;
    const dir = [dx / far, dy / far, dz / far];
    let sx = dir[2], sz = -dir[0];
    const sl = Math.hypot(sx, sz) || 1;
    sx /= sl; sz /= sl;
    const side = [sx, 0, sz];
    const face = normal ? unit(normal) : [-dir[0], -dir[1], -dir[2]];
    const over = unit(cross(side, face));
    const lay = count === 1
      ? [[0, 0]]
      : count === 2
        ? (wide ? [[-1.35, 0.10], [1.35, -0.10]] : [[-0.95, 0.18], [0.95, -0.18]])
        : (wide ? [[0, 0.55], [-1.35, -0.15], [1.35, -0.15]] : [[0, 0.72], [-0.95, -0.22], [0.95, -0.22]]);
    const bowAmt = (wide ? 1.08 : C.bow) * Math.min(1, far / C.bowFull);
    const spreadAmt = wide ? 0.44 : C.spread;

    for (let i = 0; i < count; i++) {
      if (flying.length >= MAX_BOLTS) { const old = flying.shift(); endRibbons(old); }
      const [a, b] = lay[i];
      const f = [from[0] + side[0] * a * C.leave, from[1] + b * C.leave * 0.7, from[2] + side[2] * a * C.leave];
      const to = [
        target[0] + (side[0] * a + over[0] * b) * spreadAmt,
        target[1] + (side[1] * a + over[1] * b) * spreadAmt,
        target[2] + (side[2] * a + over[2] * b) * spreadAmt,
      ];
      const ex = to[0] - f[0], ey = to[1] - f[1], ez = to[2] - f[2], el = Math.hypot(ex, ey, ez) || 1;
      flying.push({
        beat, index: i, count, from: f, to,
        dir: [ex / el, ey / el, ez / el],
        way: [ex / el, ey / el, ez / el],
        far: el,
        normal: face,
        bow: [side[0] * a * bowAmt, b * bowAmt * 0.50, side[2] * a * bowAmt],
        side, over,
        speed: C.speed,
        length: C.length * (wide ? 1.12 : 1.0),
        rad: C.rad * (wide ? 1.14 : 1.0),
        wave: wide,
        finisher: false,
        orbiters: null,
        wait: i * (wide ? 0.030 : C.gap),
        t: 0,
        spin: rng() * TAU,
        turn: rand(6.2, 9.5) * (i % 2 === 0 ? 1 : -1),
        seed: rng(),
        ribbons: [],
        flown: false,
        beadLeft: 0.05,
        tail: [f[0], f[1], f[2]],
      });
    }
  }

  /** Beat 4 Finisher: Giant Pressurized Spinning 3D Ocean Torrent Core + 2 Orbiting Surge Satellites + Twin Ribbons */
  function finisher(from, target, { beat = 3, normal = null } = {}) {
    if (flying.length >= MAX_BOLTS) { const old = flying.shift(); endRibbons(old); }
    const dx = target[0] - from[0], dy = target[1] - from[1], dz = target[2] - from[2];
    const far = Math.hypot(dx, dy, dz) || 1;
    const dir = [dx / far, dy / far, dz / far];
    let sx = dir[2], sz = -dir[0];
    const sl = Math.hypot(sx, sz) || 1;
    sx /= sl; sz /= sl;
    const side = [sx, 0, sz];
    const upV = unit(cross(dir, side));
    const face = normal ? unit(normal) : [-dir[0], -dir[1], -dir[2]];
    flying.push({
      beat, index: 0, count: 1, from: [...from], to: [...target],
      dir, way: [...dir], far,
      normal: face,
      bow: [0, 0.24, 0],
      side, over: upV,
      speed: C.finisherSpeed,
      length: 1.98,
      rad: 0.62,
      wave: false,
      finisher: true,
      orbiters: [
        { phase: 0, rad: 0.46, spin: rng() * TAU, seed: rng() },
        { phase: Math.PI, rad: 0.46, spin: rng() * TAU, seed: rng() },
      ],
      wait: 0,
      t: 0,
      spin: rng() * TAU,
      turn: 10.5,
      seed: rng(),
      ribbons: [],
      flown: false,
      beadLeft: 0.02,
      tail: [...from],
    });
  }

  function update(dt) {
    if (!dt || dt <= 0) return;
    sharedUniforms.uT.value += dt;

    let boltCount = 0;
    const pushBoltInst = (cx, cy, cz, rad, dx, dy, dz, len, alpha, ageU, roll, sd) => {
      if (boltCount >= MAX_BOLTS) return;
      const o = boltCount * 4;
      boltPos[o] = cx; boltPos[o + 1] = cy; boltPos[o + 2] = cz; boltPos[o + 3] = rad;
      boltAxis[o] = dx; boltAxis[o + 1] = dy; boltAxis[o + 2] = dz; boltAxis[o + 3] = len;
      boltState[o] = alpha; boltState[o + 1] = ageU; boltState[o + 2] = roll; boltState[o + 3] = sd;
      boltCount++;
    };

    for (let i = 0; i < flying.length; i++) {
      const n = flying[i];
      if (n.wait > 0) { n.wait -= dt; if (n.wait > 0) continue; n.t = -n.wait; }
      else n.t += dt;

      const launching = !n.flown;
      if (launching) {
        n.flown = true;
        if (ribbons) {
          if (n.finisher) {
            n.ribbons.push(
              ribbons.begin({ palette: 'waterAnime', style: 'anime', width: 0.46, life: 0.40, minStep: 0.08 }),
              ribbons.begin({ palette: 'waterAnime', style: 'anime', width: 0.34, life: 0.36, minStep: 0.08 }),
              ribbons.begin({ palette: 'waterCrack', style: 'anime', width: 0.64, life: 0.44, minStep: 0.08 }),
              ribbons.begin({ palette: 'waterCrack', style: 'anime', width: 0.56, life: 0.42, minStep: 0.08 }),
            );
          } else {
            n.ribbons.push(
              ribbons.begin({ palette: 'waterAnime', style: 'anime', width: n.wave ? 0.34 : 0.28, life: n.wave ? 0.30 : 0.26, minStep: 0.08 }),
              ribbons.begin({ palette: 'waterCrack', style: 'anime', width: n.wave ? 0.52 : 0.42, life: n.wave ? 0.36 : 0.30, minStep: 0.08 }),
            );
          }
        }
        if (n.index === 0 && onCast) {
          onCast(n.from, n.dir, { beat: n.beat, count: n.count, wave: !!n.wave, finisher: !!n.finisher });
        }
      }

      const gone = n.t * n.speed;
      const head = gone + n.length * 0.5;
      if (head >= n.far) {
        land(n);
        flying.splice(i--, 1);
        continue;
      }

      const u = clamp(gone / n.far, 0, 1);
      const uAhead = clamp((gone + n.length * 0.45) / n.far, 0, 1);
      const ka = Math.sin(Math.PI * u), kb = Math.sin(Math.PI * uAhead);
      const ax = n.from[0] + n.dir[0] * gone + n.bow[0] * ka;
      const ay = n.from[1] + n.dir[1] * gone + n.bow[1] * ka;
      const az = n.from[2] + n.dir[2] * gone + n.bow[2] * ka;
      const bx = n.from[0] + n.dir[0] * (gone + n.length * 0.45) + n.bow[0] * kb;
      const by = n.from[1] + n.dir[1] * (gone + n.length * 0.45) + n.bow[1] * kb;
      const bz = n.from[2] + n.dir[2] * (gone + n.length * 0.45) + n.bow[2] * kb;
      const lx = bx - ax, ly = by - ay, lz = bz - az, ll = Math.hypot(lx, ly, lz) || 1;
      n.way = [lx / ll, ly / ll, lz / ll];

      const growK = clamp(n.t / (n.finisher ? 0.095 : C.grow), 0.15, 1.0);
      const roll = n.spin + n.turn * n.t;
      pushBoltInst(ax, ay, az, n.rad * growK, n.way[0], n.way[1], n.way[2], n.length * growK, 0.96, u * 0.72, roll, n.seed);

      if (n.finisher && n.orbiters) {
        for (let oi = 0; oi < n.orbiters.length; oi++) {
          const o = n.orbiters[oi];
          const ang = o.phase + n.t * 15.0;
          const ca = Math.cos(ang) * o.rad, sa = Math.sin(ang) * o.rad;
          const ox = n.side[0] * ca + n.over[0] * sa;
          const oy = n.side[1] * ca + n.over[1] * sa;
          const oz = n.side[2] * ca + n.over[2] * sa;
          pushBoltInst(
            ax + ox, ay + oy, az + oz,
            0.29 * growK, n.way[0], n.way[1], n.way[2], 1.04 * growK,
            0.94, u * 0.72, -roll * 1.3 + o.spin, o.seed
          );
          if (ribbons && n.ribbons[oi] >= 0) ribbons.push(n.ribbons[oi], [ax + ox * 0.88, ay + oy * 0.88, az + oz * 0.88]);
          if (ribbons && n.ribbons[2 + oi] >= 0) {
            const cAng = o.phase - n.t * 13.5 + 1.1;
            const cRad = o.rad * 1.44;
            const cx = n.side[0] * Math.cos(cAng) * cRad + n.over[0] * Math.sin(cAng) * cRad;
            const cy = n.side[1] * Math.cos(cAng) * cRad + n.over[1] * Math.sin(cAng) * cRad;
            const cz = n.side[2] * Math.cos(cAng) * cRad + n.over[2] * Math.sin(cAng) * cRad;
            ribbons.push(n.ribbons[2 + oi], [ax + cx - n.way[0] * 0.14, ay + cy - n.way[1] * 0.14, az + cz - n.way[2] * 0.14]);
          }
        }
      } else if (ribbons) {
        if (n.ribbons[0] >= 0) {
          ribbons.push(n.ribbons[0], [ax - n.way[0] * n.length * 0.25, ay - n.way[1] * n.length * 0.25, az - n.way[2] * n.length * 0.25]);
        }
        if (n.ribbons[1] >= 0) {
          const ha = n.spin + n.t * 14.5;
          const hr = n.rad * 1.12;
          const hx = n.side[0] * Math.cos(ha) * hr + n.over[0] * Math.sin(ha) * hr;
          const hy = n.side[1] * Math.cos(ha) * hr + n.over[1] * Math.sin(ha) * hr;
          const hz = n.side[2] * Math.cos(ha) * hr + n.over[2] * Math.sin(ha) * hr;
          ribbons.push(n.ribbons[1], [ax + hx - n.way[0] * n.length * 0.12, ay + hy - n.way[1] * n.length * 0.12, az + hz - n.way[2] * n.length * 0.12]);
        }
      }

      const step = Math.hypot(ax - n.tail[0], ay - n.tail[1], az - n.tail[2]);
      n.beadLeft -= step * (n.finisher ? 1.8 : 1.0);
      const emitBead = n.beadLeft <= 0;
      if (emitBead) n.beadLeft = C.beadDist;
      n.tail[0] = ax; n.tail[1] = ay; n.tail[2] = az;

      if (onFly && (n.index === 0 || emitBead)) {
        onFly([ax, ay, az], n.way, {
          beat: n.beat,
          index: n.index,
          count: n.count,
          launching,
          finisher: !!n.finisher,
          shedBead: emitBead,
          left: Math.max(0, n.far - head) / n.speed,
        });
      }
    }

    boltMesh.visible = boltCount > 0;
    boltGeo.instanceCount = boltCount;
    if (boltCount > 0) {
      bPosAttr.needsUpdate = true;
      bAxisAttr.needsUpdate = true;
      bStateAttr.needsUpdate = true;
    }

    // Step 3D Liquid Splash bursts
    let splashCount = 0;
    for (let i = activeSplashes.length - 1; i >= 0; i--) {
      const s = activeSplashes[i];
      s.age += dt;
      if (s.age < 0) continue;
      if (s.age >= s.life) { activeSplashes.splice(i, 1); continue; }
      const u = s.age / s.life;
      const ease = 1.0 - Math.pow(1.0 - u, 3.2);
      const rad = s.r0 + (s.r1 - s.r0) * ease;
      const ht = s.h0 + (s.h1 - s.h0) * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.52);
      const alpha = Math.min(1, u / 0.10) * (1.0 - Math.max(0, (u - 0.65) / 0.35));
      if (splashCount < MAX_SPLASHES) {
        const o = splashCount * 4;
        splashPos[o] = s.x; splashPos[o + 1] = s.y; splashPos[o + 2] = s.z; splashPos[o + 3] = rad;
        splashAxis[o] = s.nx; splashAxis[o + 1] = s.ny; splashAxis[o + 2] = s.nz; splashAxis[o + 3] = ht;
        splashState[o] = alpha; splashState[o + 1] = u; splashState[o + 2] = s.spin + s.spinRate * s.age; splashState[o + 3] = s.seed;
        splashCount++;
      }
    }

    splashMesh.visible = splashCount > 0;
    splashGeo.instanceCount = splashCount;
    if (splashCount > 0) {
      sPosAttr.needsUpdate = true;
      sAxisAttr.needsUpdate = true;
      sStateAttr.needsUpdate = true;
    }
  }

  function setFog({ colour, density } = {}) {
    if (colour !== undefined && colour !== null) {
      if (colour.isColor) fogCol.copy(colour);
      else if (Array.isArray(colour)) fogCol.setRGB(colour[0], colour[1], colour[2]);
      else fogCol.set(colour);
    }
    if (density !== undefined) sharedUniforms.uFogD.value = density;
  }

  function clear() {
    for (const n of flying) endRibbons(n);
    flying.length = 0;
    activeSplashes.length = 0;
    boltMesh.visible = false;
    boltGeo.instanceCount = 0;
    splashMesh.visible = false;
    splashGeo.instanceCount = 0;
  }

  function warm(renderer) {
    if (!renderer) return;
    const tmpScene = new THREE.Scene();
    const tmpCam = new THREE.PerspectiveCamera(45, 1, 0.1, 20);
    tmpCam.position.set(0, 1, 4);
    const meshes = [boltMesh, splashMesh];
    const vis = meshes.map((m) => m.visible);
    for (const m of meshes) { m.visible = true; tmpScene.add(m); }
    renderer.compile(tmpScene, tmpCam);
    for (let i = 0; i < meshes.length; i++) {
      meshes[i].visible = vis[i];
      object.add(meshes[i]);
    }
  }

  return {
    object,
    bolts,
    finisher,
    splash,
    update,
    setFog,
    clear,
    warm,
    isActive: () => flying.length > 0 || activeSplashes.length > 0,
    get stats() { return { bolts: flying.length, splashes: activeSplashes.length }; },
  };
}
