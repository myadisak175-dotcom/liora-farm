/* ==========================================================================
   vfx-water-ball.js  —  AAA Stylized 5-Technique Liquid Water / Hydro VFX Kit
   (🌊 ฟันคลื่น 3 จังหวะ · 💦 ลำน้ำกวาดแรงดันสูง · 🌊 สึนามิ Hokusai).

   Rebuilt with 3 distinct fluid-only silhouettes (ZERO fire/ice overlap,
   Studio Ghibli Ponyo × Genshin Impact × Unreal Engine SingleLayerWater):
     1. 🌊 ฟันคลื่น (`quick` / `slash`): 3-beat sweeping 3D crescent hydro-blade
        combo (+22° diagonal -> -22° counter-diagonal -> twin wide finisher)
        with razor seafoam leading arc & Voronoi trailing liquid holes.
     2. 💦 ลำน้ำกวาด (`volley` / `beam`): pressurized hydro cannon torrent
        w/ counter-twisting helical liquid braids sweeping across a 50° front arc,
        live rooster-tail splash fountain & hydraulic Voronoi cutoff.
     3. 🌊 สึนามิ (`charged` / `tsunami`): towering terrain-following Hokusai
        horseshoe tidal wave with curling barrel crest, claw-foam rim & crashing
        into the 96f FLIP Liquid Crown VAT + Wet Mirror Lagoon.

   All layers follow the 5 Water-Only AAA Liquid Techniques:
     - Live Screen-Space Liquid Refraction (`uSceneTex`) + Beer-Lambert Depth
       Absorption (crystal-clear thin rims; rich emerald-teal / sapphire cores).
     - Hard-Cut Alpha-Clipped Scrolling Voronoi Liquid Erosion + white foam rims.
     - Analytic 4-Lobe Pinching Metaball Liquid Splash Cards (ZERO smoke).
     - Cel-Glossy 2-Band Specular + Deep Ocean-Indigo Contrast Rim.
     - Half-res DepthFade soft intersection + strict 4-edge feathering.

   Public API:
     const water = createVfxWaterBall({ heightAt, fog, sunDir, seed, ribbons, onCast, onFly, onImpact });
     scene.add(water.object);
     water.quick(origin, target, opts)         // 🌊 3-Beat Crescent Hydro Slash Combo (alias: slash)
     water.volley(origin, targets, opts)       // 💦 High-Pressure Sweeping Hydro Cannon (alias: beam)
     water.geyser(origin, target, opts)        // 🌊 Towering Hokusai Tidal Wave Surge (alias: tsunami)
     water.launch(origin, target, opts)        // Low-level single-orb helper
     water.update(dt, camera)
     water.setFog({ colour, density })
     water.setDepth(depthTex, near, far, rw, rh)
     water.setSceneCopy(sceneTex, rw, rh)
     water.clear()
     water.warm(renderer)
     water.isActive()
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32 } from './stylized-nature.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;

// ============================================================================
// 1. Shared GLSL Noise, Voronoi Hard-Cut Cells, Soft Depth & Liquid Refraction
//    (STRICT WebGL2/SwiftShader rule: EVERY smoothstep(lo, hi, x) is ascending!)
// ============================================================================
const NOISE_GLSL = /* glsl */`
float h21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}
vec2 h22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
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
  return n2(p) * 0.55 + n2(p * 2.07 + vec2(3.1, -2.4)) * 0.30 + n2(p * 4.19 - vec2(1.7, 3.8)) * 0.15;
}
float voro2(vec2 p) {
  vec2 g = floor(p), f = fract(p);
  float md = 4.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y));
      vec2 r = o + (0.18 + 0.64 * h22(g + o)) - f;
      md = min(md, dot(r, r));
    }
  }
  return sqrt(md);
}
`;

const SCENE_REFRACT_GLSL = /* glsl */`
uniform sampler2D uSceneTex;
uniform float uHasScene;
uniform vec2 uRes;
vec3 sampleRefractScene(vec2 viewNxy, float strength) {
  if (uHasScene < 0.5) return vec3(0.42, 0.58, 0.68);
  vec2 suv = clamp(gl_FragCoord.xy / max(vec2(1.0), uRes), vec2(0.002), vec2(0.998));
  vec2 off = viewNxy * strength;
  vec2 uvR = clamp(suv + off * 1.14, vec2(0.002), vec2(0.998));
  vec2 uvG = clamp(suv + off,        vec2(0.002), vec2(0.998));
  vec2 uvB = clamp(suv + off * 0.86, vec2(0.002), vec2(0.998));
  return vec3(
    texture2D(uSceneTex, uvR).r,
    texture2D(uSceneTex, uvG).g,
    texture2D(uSceneTex, uvB).b
  );
}
`;

const SOFT_DEPTH_GLSL = /* glsl */`
uniform sampler2D uDepthTex;
uniform float uHasDepth, uCamNear, uCamFar;
float linearEyeZ(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uCamNear * uCamFar) / max(0.0001, (uCamFar + uCamNear - z * (uCamFar - uCamNear)));
}
float depthFade(float viewZ, float range) {
  if (uHasDepth < 0.5) return 1.0;
  vec2 suv = clamp(gl_FragCoord.xy / max(vec2(1.0), uRes), vec2(0.001), vec2(0.999));
  float sd = texture2D(uDepthTex, suv).r;
  if (sd >= 0.9999) return 1.0;
  float sceneZ = linearEyeZ(sd);
  return smoothstep(0.0, max(0.05, range), sceneZ - viewZ);
}
`;

// ============================================================================
// 2. Procedural 3D Geometries
// ============================================================================

/** Swept aerodynamic teardrop liquid slipstream shell oriented along +Z. */
function buildWaterMantleGeo(segU = 36, segV = 20) {
  const pos = [], nor = [], uv = [], idx = [];
  const cols = segU + 1;
  for (let j = 0; j <= segV; j++) {
    const v = j / segV;
    const r = v < 0.34
      ? Math.sin((v / 0.34) * Math.PI * 0.5) * 1.24
      : Math.pow(Math.max(0, 1.0 - (v - 0.34) / 0.66), 0.72) * 1.24;
    const z = v < 0.34
      ? Math.cos((v / 0.34) * Math.PI * 0.5) * 1.04
      : -Math.pow((v - 0.34) / 0.66, 1.05) * 2.95;
    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const a = u * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca * r, sa * r, z);
      const nx = ca, ny = sa, nz = v < 0.34 ? 0.52 * (1 - v / 0.34) : -0.18;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nor.push(nx / nl, ny / nl, nz / nl);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = j * cols + i, b = a + 1, d = a + cols, e = d + 1;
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

/** Swept curved 3D anime breaking-wave splash collar lying in XZ plane. */
function buildSplashCollarGeo(seg = 72) {
  const prof = [
    [0.28, 0.01, 0.00],
    [0.48, 0.14, 0.18],
    [0.66, 0.44, 0.38],
    [0.82, 0.82, 0.58],
    [0.95, 1.00, 0.78],
    [1.06, 0.84, 0.92],
    [1.12, 0.40, 1.00],
  ];
  const pos = [], nor = [], uv = [], idx = [];
  const rings = prof.length;
  const cols = seg + 1;
  for (let j = 0; j < rings; j++) {
    const [r, y, v] = prof[j];
    const [rp, yp] = prof[Math.max(0, j - 1)];
    const [rn, yn] = prof[Math.min(rings - 1, j + 1)];
    const dr = rn - rp, dy = yn - yp;
    const len = Math.hypot(dr, dy) || 1;
    const nRad = -dy / len, nY = dr / len;
    for (let i = 0; i <= seg; i++) {
      const u = i / seg;
      const a = u * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca * r, y, sa * r);
      nor.push(ca * nRad, nY, sa * nRad);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < rings - 1; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * cols + i, b = a + 1, d = a + cols, e = d + 1;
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

/** Curved 3D arched crescent liquid wave blade in XZ plane facing +Z (sculpted 3D height + tapered razor tips). */
function buildHydroCrescentGeo(segU = 48, segV = 12) {
  const pos = [], nor = [], uv = [], idx = [];
  const cols = segV + 1;
  const arcSpan = Math.PI * 0.94;
  for (let i = 0; i <= segU; i++) {
    const u = i / segU;
    const ang = (u - 0.5) * arcSpan;
    const sa = Math.sin(ang), ca = Math.cos(ang);
    const tipTaper = Math.sin(u * Math.PI);
    const rOuter = 1.0;
    const rInner = 1.0 - 0.70 * Math.pow(Math.max(0, tipTaper), 0.58);
    const archTip = Math.pow(Math.max(0, tipTaper), 0.70);
    for (let j = 0; j <= segV; j++) {
      const v = j / segV; // 0 = front razor edge, 1 = trailing wake
      const r = lerp(rOuter, rInner, v);
      const y = Math.sin(Math.pow(v, 0.72) * Math.PI) * 0.44 * archTip
              + (1.0 - v) * 0.06 * tipTaper
              - v * 0.14 * tipTaper;
      pos.push(sa * r, y, ca * r);
      const tilt = 0.28 + 0.52 * (1.0 - v);
      const nx = sa * tilt, ny = 0.88, nz = ca * tilt;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nor.push(nx / nl, ny / nl, nz / nl);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = i * cols + j, b = a + 1, d = a + cols, e = d + 1;
      if (i < (segU >> 1)) idx.push(a, d, b, b, d, e);
      else idx.push(a, d, e, a, e, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Pressurized hydro cannon tube along +Z (sleek nozzle throat -> focused torrent -> pressure impact flare). */
function buildHydroBeamGeo(segU = 28, segV = 44) {
  const pos = [], nor = [], uv = [], idx = [];
  const cols = segU + 1;
  for (let j = 0; j <= segV; j++) {
    const v = j / segV;
    let r;
    if (v < 0.06) r = 0.35 + 0.65 * Math.sin((v / 0.06) * Math.PI * 0.5);
    else if (v <= 0.86) r = 1.00 + 0.24 * ((v - 0.06) / 0.80);
    else r = 1.24 + 0.48 * Math.pow((v - 0.86) / 0.14, 1.4);
    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const a = u * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca * r, sa * r, v);
      const nx = ca, ny = sa, nz = v < 0.06 ? -0.32 : -0.05;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nor.push(nx / nl, ny / nl, nz / nl);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = j * cols + i, b = a + 1, d = a + cols, e = d + 1;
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

/** Twin counter-helical ribbon strips spiraling along a hydro cannon beam. */
function buildHydroHelixGeo(segV = 48) {
  const pos = [], uv = [], idx = [];
  let baseVert = 0;
  for (let strand = 0; strand < 2; strand++) {
    for (let j = 0; j <= segV; j++) {
      const v = j / segV;
      pos.push(-0.5, v, strand, 0.5, v, strand);
      uv.push(0, v, 1, v);
    }
    for (let j = 0; j < segV; j++) {
      const a = baseVert + j * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    baseVert += (segV + 1) * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Unit (u, v) horseshoe wave grid for vertex-sculpted Hokusai tsunami barrel. */
function buildTsunamiWaveGeo(segU = 48, segV = 24) {
  const pos = [], uv = [], idx = [];
  const cols = segV + 1;
  for (let i = 0; i <= segU; i++) {
    const u = i / segU;
    for (let j = 0; j <= segV; j++) {
      const v = j / segV;
      pos.push(u, v, 0);
      uv.push(u, v);
    }
  }
  for (let j = segV - 1; j >= 0; j--) {
    for (let i = 0; i < segU; i++) {
      const a = i * cols + j, b = a + 1, d = a + cols, e = d + 1;
      if (i < (segU >> 1)) idx.push(a, d, b, b, d, e);
      else idx.push(a, d, e, a, e, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// ============================================================================
// 3. AAA Water Shaders (ALL smoothstep calls strictly ascending!)
// ============================================================================

// ---- 3A. Crystal-Clear Refracting Wobbling Liquid Sphere Core (low-level orb helper)
const CORE_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: radius
attribute vec4 iDir;   // xyz: flight forward dir, w: chargeFrac (0..1)
attribute vec4 iMeta;  // x: age, y: seed, z: stretch (1..1.45), w: alpha
uniform float uT;
varying vec3 vN, vV, vLocal;
varying float vAge, vSeed, vCharge, vAlpha, vDist;

void main() {
  if (iMeta.w <= 0.004 || iPos.w <= 0.004) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(length(iDir.xyz) > 0.001 ? iDir.xyz : vec3(0.0, 0.0, -1.0));
  vec3 refU = abs(fwd.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 right = normalize(cross(refU, fwd));
  vec3 up = cross(fwd, right);

  float ph = uT * 8.4 + iMeta.y * 23.0;
  float w1 = sin(position.x * 3.4 + ph) * cos(position.y * 3.1 - ph * 0.85);
  float w2 = sin(position.z * 4.2 - ph * 1.15) * 0.55 + cos((position.x + position.y) * 5.2 + ph * 0.9) * 0.45;
  float wobble = 1.0 + (w1 * 0.11 + w2 * 0.06) * (0.65 + 0.35 * iDir.w);

  float st = max(0.72, iMeta.z);
  float invSq = 1.0 / sqrt(st);
  vec3 lp = position * wobble;
  vec3 stretched = vec3(lp.x * invSq, lp.y * invSq, lp.z * st);
  vec3 wp = iPos.xyz + (right * stretched.x + up * stretched.y + fwd * stretched.z) * iPos.w;

  vec3 ln = normalize(vec3(normal.x * st, normal.y * st, normal.z * invSq) + vec3(w1, w2, -w1) * 0.22);
  vN = normalize(right * ln.x + up * ln.y + fwd * ln.z);
  vV = normalize(cameraPosition - wp);
  vLocal = position;
  vAge = iMeta.x;
  vSeed = iMeta.y;
  vCharge = iDir.w;
  vAlpha = iMeta.w;

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const CORE_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uT, uFogD;
varying vec3 vN, vV, vLocal;
varying float vAge, vSeed, vCharge, vAlpha, vDist;
${NOISE_GLSL}
${SCENE_REFRACT_GLSL}

void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  vec3 L = normalize(uSun);

  float lon = atan(vLocal.x, vLocal.z);
  float lat = asin(clamp(vLocal.y, -1.0, 1.0));
  float rip1 = fbm3(vec2(lon * 2.2 - uT * 2.6 + vSeed * 9.0, lat * 2.8 + uT * 1.4)) - 0.5;
  float rip2 = fbm3(vec2(lon * 3.4 + uT * 1.9 - vSeed * 5.0, lat * 3.8 - uT * 2.0)) - 0.5;
  vec3 rN = normalize(N + vec3(rip1 * 0.24, rip2 * 0.24, -rip1 * 0.16));

  float ndv = clamp(dot(rN, V), 0.0, 1.0);
  float fres = pow(max(1e-4, 1.0 - ndv), 2.5);
  float ndl = dot(rN, L);

  vec3 viewN = normalize((viewMatrix * vec4(rN, 0.0)).xyz);
  vec3 bgRefr = sampleRefractScene(viewN.xy, 0.068 * (0.45 + 0.55 * (1.0 - ndv)));

  float thickness = 0.35 + ndv * 0.85;
  vec3 absorption = exp(-thickness * vec3(2.85, 0.52, 0.24));
  vec3 refracted = bgRefr * absorption;

  vec3 deepOcean  = vec3(0.010, 0.14, 0.34);
  vec3 jewelTeal  = vec3(0.030, 0.58, 0.76);
  vec3 brightAqua = vec3(0.24,  0.90, 0.94);

  float celLight = smoothstep(-0.18, 0.26, ndl);
  float celRim   = smoothstep(0.45, 0.85, fres);
  vec3 waterBody = mix(deepOcean, jewelTeal, celLight);
  waterBody = mix(waterBody, brightAqua, smoothstep(0.42, 0.82, ndl) * 0.65);

  float tintMix = clamp(0.28 + (1.0 - celLight) * 0.34 + fres * 0.28, 0.26, 0.78);
  vec3 col = mix(refracted, waterBody, tintMix);

  float caust = pow(max(1e-4, sin(lon * 3.0 - uT * 4.2 + rip1 * 5.0) * cos(lat * 4.0 + uT * 2.8) * 0.5 + 0.5), 3.5);
  float botRefr = smoothstep(-0.85, -0.15, -rN.y) * smoothstep(0.18, 0.65, ndv);
  col += vec3(0.10, 0.62, 0.74) * (caust * 0.38 + botRefr * 0.42);

  vec3 H = normalize(L + V);
  float ndh = max(dot(rN, H), 0.0);
  float celSpec1 = smoothstep(0.89, 0.935, ndh);
  float celSpec2 = smoothstep(0.955, 0.985, ndh);
  float pinGlint = pow(max(1e-4, ndh), 140.0) * 1.40;

  col = mix(col, vec3(0.008, 0.12, 0.30), celRim * (1.0 - celLight * 0.48) * 0.55);
  col = mix(col, vec3(0.96, 1.00, 1.00), celRim * celLight * 0.62);
  col = mix(col, vec3(0.96, 1.00, 1.00), celSpec1 * 0.88);
  col += vec3(1.24, 1.30, 1.32) * (celSpec2 * 0.35 + pinGlint);

  float alpha = uHasScene > 0.5 ? vAlpha : clamp((0.68 + fres * 0.28 + celSpec1 * 0.25) * vAlpha, 0.0, 0.96);
  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.42), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.22), alpha);
}`;

// ---- 3B. Hard-Cut Scrolling Voronoi Liquid Slipstream Mantle
const MANTLE_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: scale
attribute vec4 iDir;   // xyz: flight forward dir, w: chargeFrac
attribute vec4 iMeta;  // x: age, y: seed, z: spin, w: alpha
uniform float uT;
varying vec2 vUv;
varying vec3 vN, vV;
varying float vAge, vSeed, vAlpha, vDist;

void main() {
  if (iMeta.w <= 0.004 || iPos.w <= 0.004) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(length(iDir.xyz) > 0.001 ? iDir.xyz : vec3(0.0, 0.0, -1.0));
  vec3 refU = abs(fwd.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 right = normalize(cross(refU, fwd));
  vec3 up = cross(fwd, right);

  float cs = cos(iMeta.z), sn = sin(iMeta.z);
  vec2 rp = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs);
  vec2 rn = vec2(normal.x * cs - normal.y * sn, normal.x * sn + normal.y * cs);

  float ang = uv.x * 6.2831853;
  float ripple = sin(ang * 4.0 - uT * 11.5 + uv.y * 6.0 + iMeta.y * 17.0) * 0.09 * smoothstep(0.18, 0.95, uv.y);
  rp *= (1.0 + ripple);

  vec3 wp = iPos.xyz + (right * rp.x + up * rp.y + fwd * position.z) * iPos.w;
  vN = normalize(right * rn.x + up * rn.y + fwd * normal.z);
  vV = normalize(cameraPosition - wp);
  vUv = uv;
  vAge = iMeta.x;
  vSeed = iMeta.y;
  vAlpha = iMeta.w;

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const MANTLE_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uT, uFogD;
varying vec2 vUv;
varying vec3 vN, vV;
varying float vAge, vSeed, vAlpha, vDist;
${NOISE_GLSL}
${SCENE_REFRACT_GLSL}

void main() {
  float v = vUv.y;
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  vec3 L = normalize(uSun);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = pow(max(1e-4, 1.0 - ndv), 2.0);
  float ndl = dot(N, L) * 0.5 + 0.5;

  vec2 sUv = vec2(vUv.x * 4.5 + v * 1.4, v * 4.2 - uT * 5.2 + vSeed * 9.0);
  float disp = fbm3(sUv * 0.9) - 0.5;
  float v1 = voro2(sUv + vec2(disp * 0.9, -disp * 0.7));
  float v2 = voro2(sUv * 1.7 + vec2(0.0, -uT * 2.2));
  float noseCut = smoothstep(0.08, 0.24, v);
  float tailCut = 1.0 - smoothstep(0.32, 0.98, v);
  float field = (v1 * 0.65 + v2 * 0.45) * noseCut * tailCut;

  float margin = field - (0.34 + v * 0.22);
  if (margin < 0.0) discard;

  float cutAA = smoothstep(0.0, 0.045, margin);
  float foamBorder = 1.0 - smoothstep(0.01, 0.09, margin);
  float darkInk = 1.0 - smoothstep(0.0, 0.032, margin);

  vec3 viewN = normalize((viewMatrix * vec4(N, 0.0)).xyz);
  vec3 bgRefr = sampleRefractScene(viewN.xy, 0.035);
  vec3 refracted = bgRefr * exp(-0.42 * vec3(2.8, 0.56, 0.28));

  vec3 waterTint = mix(vec3(0.012, 0.22, 0.42), vec3(0.08, 0.76, 0.88), smoothstep(0.22, 0.76, ndl));
  vec3 col = mix(refracted, waterTint, 0.46 + fres * 0.28);
  col = mix(col, vec3(0.010, 0.14, 0.32), darkInk * 0.58);
  col = mix(col, vec3(0.96, 1.00, 1.00), clamp(foamBorder * 0.85, 0.0, 0.88));

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.44), 0.0, 1.0);
  float outA = (uHasScene > 0.5 ? cutAA : cutAA * 0.82) * vAlpha;
  gl_FragColor = vec4(mix(col, uFog, fg * 0.24), outA);
}`;

// ---- 3C. Skill 1: 🌊 Sweeping 3D Crescent Hydro Slash Blade (`crescentLayer`)
const CRESCENT_VS = /* glsl */`
attribute vec4 iPos;   // xyz: origin, w: radius
attribute vec4 iDir;   // xyz: forward dir, w: rollRad
attribute vec4 iMeta;  // x: ageU (0..1), y: seed, z: arcScale, w: alphaGain
uniform float uT;
varying vec2 vUv;
varying vec3 vN, vV;
varying float vAge, vSeed, vAlpha, vDist, vViewZ;

void main() {
  if (iMeta.w <= 0.004 || iPos.w <= 0.01 || iMeta.x >= 1.0) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(length(iDir.xyz) > 0.001 ? iDir.xyz : vec3(0.0, 0.0, -1.0));
  vec3 refU = abs(fwd.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 right = normalize(cross(fwd, refU));
  vec3 up = cross(right, fwd);

  float cs = cos(iDir.w), sn = sin(iDir.w);
  vec3 rRight = right * cs + up * sn;
  vec3 rUp = -right * sn + up * cs;

  float rip = sin(uv.x * 16.0 - uT * 14.0 + iMeta.y * 19.0) * 0.04 * sin(uv.x * 3.14159265);
  vec3 localP = vec3(position.x * iMeta.z, position.y + rip, position.z);
  float cp = cos(0.30), sp = sin(0.30);
  vec3 pTilt = vec3(localP.x, localP.y * cp + localP.z * sp, -localP.y * sp + localP.z * cp);
  vec3 nTilt = vec3(normal.x, normal.y * cp + normal.z * sp, -normal.y * sp + normal.z * cp);

  vec3 wp = iPos.xyz + (rRight * pTilt.x + rUp * pTilt.y + fwd * pTilt.z) * iPos.w;

  vN = normalize(rRight * nTilt.x + rUp * nTilt.y + fwd * nTilt.z);
  vV = normalize(cameraPosition - wp);
  vUv = uv;
  vAge = iMeta.x;
  vSeed = iMeta.y;
  vAlpha = iMeta.w;

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const CRESCENT_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uT, uFogD;
varying vec2 vUv;
varying vec3 vN, vV;
varying float vAge, vSeed, vAlpha, vDist, vViewZ;
${NOISE_GLSL}
${SCENE_REFRACT_GLSL}
${SOFT_DEPTH_GLSL}

void main() {
  float u = vUv.x, v = vUv.y;
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  vec3 L = normalize(uSun);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = pow(max(1e-4, 1.0 - ndv), 2.1);
  float ndl = dot(N, L);
  float soft = depthFade(vViewZ, 0.45);

  vec2 sUv = vec2(u * 6.5 + vSeed * 7.0, v * 3.8 - uT * 6.5 - vAge * 2.5);
  float disp = fbm3(sUv * 0.85) - 0.5;
  float vor = voro2(sUv + vec2(disp * 0.85, -disp * 0.65));

  float tipMask = smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.92, 1.0, u));
  float trailEdge = 1.0 - smoothstep(0.84, 0.995, v);
  float leadSolid = (1.0 - smoothstep(0.24, 0.78, v)) * 0.92;
  float trailDrop = smoothstep(0.42, 0.98, v) * 0.36;
  float fadeOut = smoothstep(0.62, 1.0, vAge) * 0.72;

  float field = (vor * 0.62 + leadSolid) * tipMask * trailEdge;
  float thresh = 0.16 + trailDrop + fadeOut;
  float margin = field - thresh;
  if (margin < 0.0) discard;

  float bladeEntry = smoothstep(0.0, 0.025, v);
  float cutAA = smoothstep(0.0, 0.045, margin) * bladeEntry * soft
              * smoothstep(0.0, 0.06, vAge) * (1.0 - smoothstep(0.74, 1.0, vAge)) * vAlpha;
  if (cutAA <= 0.01) discard;

  float leadEdge = (1.0 - smoothstep(0.0, 0.20, v)) * tipMask;
  float holeRim = 1.0 - smoothstep(0.012, 0.088, margin);
  float darkInk = 1.0 - smoothstep(0.0, 0.032, margin);

  vec3 viewN = normalize((viewMatrix * vec4(N, 0.0)).xyz);
  vec3 bgRefr = sampleRefractScene(viewN.xy, 0.028);
  vec3 refracted = bgRefr * exp(-(0.36 + (1.0 - v) * 0.36) * vec3(2.45, 0.48, 0.22));

  float celLight = smoothstep(-0.18, 0.28, ndl);
  vec3 brightAqua = vec3(0.14, 0.92, 0.98);
  vec3 deepSapphire = vec3(0.015, 0.30, 0.62);
  vec3 waterTint = mix(brightAqua, deepSapphire, smoothstep(0.14, 0.72, v)) * (0.78 + 0.28 * celLight);
  vec3 col = mix(refracted, waterTint, clamp(0.62 + (1.0 - celLight) * 0.22 + fres * 0.18, 0.56, 0.92));

  vec3 H = normalize(L + V);
  float ndh = max(dot(N, H), 0.0);
  float celSpec = smoothstep(0.86, 0.93, ndh);
  float pinGlint = pow(max(1e-4, ndh), 110.0) * 1.24;

  col = mix(col, vec3(0.008, 0.14, 0.34), darkInk * 0.62);
  col = mix(col, vec3(0.97, 1.00, 1.00), clamp(max(leadEdge * 0.94, holeRim * 0.84) + celSpec * 0.86, 0.0, 0.96));
  col += vec3(1.22, 1.28, 1.32) * pinGlint;

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.42), 0.0, 1.0);
  float outA = uHasScene > 0.5 ? cutAA : (cutAA * clamp(0.84 + leadEdge * 0.14, 0.0, 0.96));
  gl_FragColor = vec4(mix(col, uFog, fg * 0.22), outA);
}`;

// ---- 3D. Skill 2A: 💦 High-Pressure Sweeping Hydro Cannon Core (`beamCoreLayer`)
const BEAM_CORE_VS = /* glsl */`
attribute vec4 iStart; // xyz: nozzle pos, w: baseRadius
attribute vec4 iEnd;   // xyz: impact pos, w: unused
attribute vec4 iMeta;  // x: ageU, y: cutoffU (0..1), z: seed, w: alphaGain
uniform float uT;
varying vec2 vUv;
varying vec3 vN, vV;
varying float vCutoff, vSeed, vAlpha, vDist, vViewZ;

void main() {
  if (iMeta.w <= 0.004 || iStart.w <= 0.005 || iMeta.y >= 1.0) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 span = iEnd.xyz - iStart.xyz;
  float len = length(span);
  if (len <= 0.05) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = span / len;
  vec3 refU = abs(fwd.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 right = normalize(cross(refU, fwd));
  vec3 up = cross(fwd, right);

  float v = uv.y;
  float ang = uv.x * 6.2831853;
  float pEnv = smoothstep(0.0, 0.08, v) * (1.0 - smoothstep(0.92, 1.0, v));
  float wave = sin(ang * 3.0 + v * 16.0 - uT * 34.0 + iMeta.z * 11.0) * 0.11
             + cos(ang * 5.0 - v * 22.0 - uT * 26.0) * 0.06;
  float rad = iStart.w * (1.0 + wave * pEnv);

  vec3 wp = iStart.xyz + fwd * (v * len) + (right * position.x + up * position.y) * rad;
  vN = normalize(right * normal.x + up * normal.y + fwd * normal.z);
  vV = normalize(cameraPosition - wp);
  vUv = uv;
  vCutoff = iMeta.y;
  vSeed = iMeta.z;
  vAlpha = iMeta.w;

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const BEAM_CORE_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uT, uFogD;
varying vec2 vUv;
varying vec3 vN, vV;
varying float vCutoff, vSeed, vAlpha, vDist, vViewZ;
${NOISE_GLSL}
${SCENE_REFRACT_GLSL}
${SOFT_DEPTH_GLSL}

void main() {
  float v = vUv.y;
  vec3 N = normalize(gl_FrontFacing ? vN : -vN);
  vec3 V = normalize(vV);
  vec3 L = normalize(uSun);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = pow(max(1e-4, 1.0 - ndv), 2.1);
  float ndl = dot(N, L);
  float soft = depthFade(vViewZ, 0.65);

  vec2 sUv = vec2(vUv.x * 4.0 + v * 1.6, v * 5.5 - uT * 11.0 + vSeed * 13.0);
  float disp = fbm3(sUv * 0.9) - 0.5;
  float vor = voro2(sUv + vec2(disp * 0.8, -disp * 0.6));
  float streak = fbm3(vec2(vUv.x * 7.0 - uT * 2.5, v * 8.0 - uT * 15.0 + vSeed * 5.0));

  float cutMask = 1.0;
  float foamCut = 0.0;
  if (vCutoff > 0.001) {
    float cutFront = smoothstep(0.0, 0.95, vCutoff) * 1.18;
    float cutField = vor * 0.42 + v * 0.72;
    float margin = cutField - cutFront;
    if (margin < 0.0) discard;
    cutMask = smoothstep(0.0, 0.045, margin);
    foamCut = 1.0 - smoothstep(0.01, 0.09, margin);
  }

  float endFeath = smoothstep(0.0, 0.055, v) * (1.0 - smoothstep(0.92, 1.0, v));
  float alpha = cutMask * endFeath * soft * vAlpha;
  if (alpha <= 0.01) discard;

  vec3 viewN = normalize((viewMatrix * vec4(N, 0.0)).xyz);
  vec3 bgRefr = sampleRefractScene(viewN.xy, 0.032 * (0.45 + 0.55 * (1.0 - ndv)));
  vec3 refracted = bgRefr * exp(-(0.28 + ndv * 0.50) * vec3(2.4, 0.48, 0.22));

  float celLight = smoothstep(-0.20, 0.30, ndl);
  vec3 waterTint = mix(vec3(0.015, 0.34, 0.58), vec3(0.08, 0.86, 0.96), celLight);
  vec3 col = mix(refracted, waterTint, 0.52 + fres * 0.26);

  // Pressurized aerated white-aqua inner jet core & longitudinal speed streaks
  float axisCore = pow(ndv, 1.15);
  col = mix(col, vec3(0.92, 1.00, 1.00), clamp(axisCore * (0.72 + streak * 0.28), 0.0, 0.94));
  float speedStreak = pow(max(1e-4, streak), 1.5) * axisCore * 0.42;
  col = mix(col, vec3(0.96, 1.00, 1.00), clamp(speedStreak, 0.0, 0.65));

  // Crisp deep ocean-indigo contrast rim + cel-glossy specular highlight + HDR nozzle sparkle
  vec3 H = normalize(L + V);
  float ndh = max(dot(N, H), 0.0);
  float celSpec = smoothstep(0.86, 0.93, ndh);
  float pinGlint = pow(max(1e-4, ndh), 96.0) * 1.24;
  float celRim = smoothstep(0.46, 0.84, fres);

  col = mix(col, vec3(0.008, 0.16, 0.38), celRim * (1.0 - celLight * 0.45) * 0.56);
  col = mix(col, vec3(0.96, 1.00, 1.00), clamp(max(celSpec * 0.88, foamCut * 0.85) + celRim * celLight * 0.48, 0.0, 0.95));
  col += vec3(1.18, 1.28, 1.34) * (pinGlint + axisCore * pow(max(1e-4, streak), 2.4) * 0.35);

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.42), 0.0, 1.0);
  float outA = uHasScene > 0.5 ? alpha : (alpha * clamp(0.80 + axisCore * 0.16, 0.0, 0.96));
  gl_FragColor = vec4(mix(col, uFog, fg * 0.22), outA);
}`;

// ---- 3E. Skill 2B: 💦 Counter-Twisting Helical Liquid Lace Braids (`beamHelixLayer`)
const BEAM_HELIX_VS = /* glsl */`
attribute vec4 iStart; // xyz: nozzle pos, w: baseRadius
attribute vec4 iEnd;   // xyz: impact pos, w: unused
attribute vec4 iMeta;  // x: ageU, y: cutoffU (0..1), z: seed, w: alphaGain
uniform float uT;
varying vec2 vUv;
varying vec3 vN, vV;
varying float vCutoff, vSeed, vAlpha, vDist, vViewZ;

vec3 helixSpine(float v, vec3 startP, vec3 fwd, vec3 right, vec3 up, float len, float baseR, float strand, float seed) {
  float dir = strand < 0.5 ? 1.0 : -1.0;
  float ang = (v * 11.5 - uT * 20.0) * dir + strand * 3.14159265 + seed * 6.283185;
  float r = baseR * (1.12 + 0.22 * v) * (0.55 + 0.45 * sin(v * 3.14159265));
  return startP + fwd * (v * len) + (right * cos(ang) + up * sin(ang)) * r;
}

void main() {
  if (iMeta.w <= 0.004 || iStart.w <= 0.005 || iMeta.y >= 1.0) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 span = iEnd.xyz - iStart.xyz;
  float len = length(span);
  if (len <= 0.05) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = span / len;
  vec3 refU = abs(fwd.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 right = normalize(cross(refU, fwd));
  vec3 up = cross(fwd, right);

  float v = position.y;
  float strand = position.z;
  vec3 c = helixSpine(v, iStart.xyz, fwd, right, up, len, iStart.w, strand, iMeta.z);
  vec3 cP = helixSpine(max(0.0, v - 0.02), iStart.xyz, fwd, right, up, len, iStart.w, strand, iMeta.z);
  vec3 cN = helixSpine(min(1.0, v + 0.02), iStart.xyz, fwd, right, up, len, iStart.w, strand, iMeta.z);
  vec3 tang = normalize(cN - cP + vec3(1e-5, 0.0, 0.0));
  vec3 toCam = normalize(cameraPosition - c);
  vec3 side = normalize(cross(tang, toCam) + vec3(1e-5, 0.0, 0.0));

  float w = iStart.w * 0.34 * smoothstep(0.0, 0.12, v) * (1.0 - smoothstep(0.86, 1.0, v));
  vec3 wp = c + side * (position.x * w);
  vN = normalize(toCam + side * position.x * 0.45);
  vV = normalize(cameraPosition - wp);
  vUv = uv;
  vCutoff = iMeta.y;
  vSeed = iMeta.z + strand * 0.37;
  vAlpha = iMeta.w;

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const BEAM_HELIX_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uT, uFogD;
varying vec2 vUv;
varying vec3 vN, vV;
varying float vCutoff, vSeed, vAlpha, vDist, vViewZ;
${NOISE_GLSL}
${SCENE_REFRACT_GLSL}
${SOFT_DEPTH_GLSL}

void main() {
  float x = abs(vUv.x * 2.0 - 1.0), v = vUv.y;
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  float soft = depthFade(vViewZ, 0.45);

  vec2 sUv = vec2(vUv.x * 2.4 + v * 1.1, v * 11.0 - uT * 18.0 + vSeed * 15.0);
  float vor = voro2(sUv + vec2((fbm3(sUv) - 0.5) * 0.6, 0.0));

  float endFeath = smoothstep(0.0, 0.08, v) * (1.0 - smoothstep(0.88, 1.0, v));
  float sideFeath = 1.0 - smoothstep(0.68, 0.98, x);
  float cutSub = vCutoff > 0.001 ? smoothstep(0.0, 0.95, vCutoff) * (1.0 - v * 0.65) * 0.85 : 0.0;

  float field = (vor * 0.65 + (1.0 - x) * 0.45) * endFeath * sideFeath;
  float margin = field - (0.36 + cutSub);
  if (margin < 0.0) discard;

  float cutAA = smoothstep(0.0, 0.04, margin) * soft * vAlpha;
  if (cutAA <= 0.01) discard;

  float foamRim = 1.0 - smoothstep(0.01, 0.09, margin);
  float darkInk = 1.0 - smoothstep(0.0, 0.030, margin);

  vec3 viewN = normalize((viewMatrix * vec4(N, 0.0)).xyz);
  vec3 bgRefr = sampleRefractScene(viewN.xy, 0.024);
  vec3 refracted = bgRefr * exp(-0.38 * vec3(2.2, 0.45, 0.22));
  vec3 col = mix(refracted, vec3(0.08, 0.86, 0.96), 0.56);
  col = mix(col, vec3(0.008, 0.14, 0.34), darkInk * 0.52);
  col = mix(col, vec3(0.98, 1.00, 1.00), clamp(foamRim * 0.90 + (1.0 - x) * 0.36, 0.0, 0.95));

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.42), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.22), cutAA);
}`;

// ---- 3F. Skill 3: 🌊 Towering Hokusai Tidal Wave Surge (`tsunamiLayer`)
const TSUNAMI_VS = /* glsl */`
attribute vec4 iPos;   // xyz: ground origin, w: width
attribute vec4 iDir;   // xy: forward xz, z: height, w: alphaGain
attribute vec4 iState; // x: ageU, y: curlAmt (0..1), z: crashU (0..1), w: seed
uniform float uT;
varying vec2 vUv;
varying vec3 vN, vV;
varying float vAge, vCurl, vCrash, vSeed, vAlpha, vDist, vViewZ;

vec3 evalWave(float u, float v, vec3 orig, float width, vec3 fwd, vec3 right, float height, float curlAmt, float seed) {
  float s = u * 2.0 - 1.0;
  float wingH = pow(max(1e-4, 1.0 - s * s), 0.54);
  float bowZ = (1.0 - s * s) * 0.16 * width;

  float clawPh = u * 16.0 + seed * 7.0 - uT * 2.2;
  float claws = (sin(clawPh) * 0.55 + sin(clawPh * 2.3 + 1.1) * 0.45) * 0.09 * smoothstep(0.60, 1.0, v) * wingH;
  float boil = sin(u * 22.0 - uT * 5.0 + v * 9.0 + seed * 11.0) * 0.035 * wingH * smoothstep(0.10, 0.85, v);

  float yCurve = sin(clamp(v / 0.80, 0.0, 1.0) * 1.5707963);
  float curlOver = max(0.0, v - 0.74) / 0.26;
  float dropY = curlOver * curlOver * (0.18 + 0.32 * curlAmt);
  float localY = (yCurve * (0.94 + 0.12 * curlAmt) - dropY + claws) * height * wingH + boil * height;

  float footSkirt = (1.0 - smoothstep(0.0, 0.24, v)) * -0.35;
  float concavePush = pow(max(1e-4, smoothstep(0.10, 0.85, v)), 1.35) * (0.85 + 0.90 * curlAmt);
  float curlTip = curlOver * curlOver * (0.40 + 0.65 * curlAmt);
  float localZ = bowZ + (footSkirt + concavePush + curlTip) * wingH * (height * 0.30) + boil;
  float localX = s * (width * 0.5) * (1.0 + 0.08 * (1.0 - v));

  return orig + right * localX + vec3(0.0, max(-0.05, localY), 0.0) + fwd * localZ;
}

void main() {
  if (iDir.w <= 0.004 || iPos.w <= 0.1 || iDir.z <= 0.05) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec2 d2 = length(iDir.xy) > 0.001 ? normalize(iDir.xy) : vec2(0.0, -1.0);
  vec3 fwd = vec3(d2.x, 0.0, d2.y);
  vec3 right = vec3(-d2.y, 0.0, d2.x); // screen right (+X when fwd = -Z)

  float u = uv.x, v = uv.y;
  vec3 wp = evalWave(u, v, iPos.xyz, iPos.w, fwd, right, iDir.z, iState.y, iState.w);
  vec3 pU0 = evalWave(max(0.0, u - 0.018), v, iPos.xyz, iPos.w, fwd, right, iDir.z, iState.y, iState.w);
  vec3 pU1 = evalWave(min(1.0, u + 0.018), v, iPos.xyz, iPos.w, fwd, right, iDir.z, iState.y, iState.w);
  vec3 pV0 = evalWave(u, max(0.0, v - 0.018), iPos.xyz, iPos.w, fwd, right, iDir.z, iState.y, iState.w);
  vec3 pV1 = evalWave(u, min(1.0, v + 0.018), iPos.xyz, iPos.w, fwd, right, iDir.z, iState.y, iState.w);
  vec3 nW = cross(pU1 - pU0, pV1 - pV0);
  if (length(nW) < 1e-5) nW = vec3(0.0, 1.0, 0.0);

  vN = normalize(nW);
  vV = normalize(cameraPosition - wp);
  vUv = uv;
  vAge = iState.x;
  vCurl = iState.y;
  vCrash = iState.z;
  vSeed = iState.w;
  vAlpha = iDir.w;

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const TSUNAMI_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uT, uFogD;
varying vec2 vUv;
varying vec3 vN, vV;
varying float vAge, vCurl, vCrash, vSeed, vAlpha, vDist, vViewZ;
${NOISE_GLSL}
${SCENE_REFRACT_GLSL}
${SOFT_DEPTH_GLSL}

void main() {
  float u = vUv.x, v = vUv.y;
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  vec3 L = normalize(uSun);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = pow(max(1e-4, 1.0 - ndv), 2.1);
  float ndl = dot(N, L);
  float soft = depthFade(vViewZ, 0.55);

  vec2 sUv = vec2(u * 8.5 + vSeed * 5.0, v * 4.5 - uT * 4.2);
  float disp = fbm3(sUv * 0.85) - 0.5;
  float v1 = voro2(sUv + vec2(disp * 0.8, -disp * 0.7));
  float v2 = voro2(sUv * 1.9 + vec2(0.0, -uT * 2.5));

  float sideFeath = smoothstep(0.0, 0.09, u) * (1.0 - smoothstep(0.91, 1.0, u));
  float vertFeath = smoothstep(0.0, 0.06, v) * (1.0 - smoothstep(0.95, 1.0, v));

  float cutMask = 1.0;
  float foamCut = 0.0;
  if (vCrash > 0.001) {
    float wingBias = abs(u * 2.0 - 1.0) * 0.25 + smoothstep(0.55, 1.0, v) * 0.22;
    float field = (v1 * 0.62 + v2 * 0.42 + (1.0 - wingBias) * 0.35) * sideFeath * vertFeath;
    float thresh = 0.22 + smoothstep(0.0, 0.98, vCrash) * 0.92;
    float margin = field - thresh;
    if (margin < 0.0) discard;
    cutMask = smoothstep(0.0, 0.045, margin);
    foamCut = 1.0 - smoothstep(0.015, 0.10, margin);
  }

  float alpha = cutMask * sideFeath * vertFeath * soft * vAlpha;
  if (alpha <= 0.01) discard;

  float crestBand = smoothstep(0.68, 0.94, v);
  float jadeBand = smoothstep(0.46, 0.86, v);

  // Live Screen-Space Liquid Refraction (attenuated at backlit upper crest) + Ghibli Ponyo Jewel Jade Gradient
  vec3 viewN = normalize((viewMatrix * vec4(N, 0.0)).xyz);
  vec3 bgRefr = sampleRefractScene(viewN.xy, 0.022 * (0.4 + 0.6 * (1.0 - ndv)) * (1.0 - crestBand * 0.75));
  vec3 refracted = bgRefr * exp(-(0.38 + (1.0 - v) * 0.58) * vec3(2.35, 0.44, 0.18));

  vec3 deepTrough  = vec3(0.008, 0.14, 0.38);
  vec3 midEmerald  = vec3(0.02,  0.58, 0.78);
  vec3 brightJade  = vec3(0.18,  0.92, 0.94);

  float celLight = smoothstep(-0.18, 0.26, ndl);
  vec3 waterBody = mix(deepTrough, midEmerald, smoothstep(0.08, 0.60, v) * (0.65 + 0.35 * celLight));
  waterBody = mix(waterBody, brightJade, jadeBand * (0.72 + 0.28 * celLight));

  float tintMix = clamp(0.56 + (1.0 - v) * 0.22 + crestBand * 0.18, 0.54, 0.92);
  vec3 col = mix(refracted, waterBody, tintMix);

  // Hokusai curling crest seafoam fingers, flowing back-face water ribs, & ground surf apron (Hard-Cut Voronoi cells!)
  float footBand = (1.0 - smoothstep(0.02, 0.16, v)) * 0.52;
  float ribStreak = pow(max(1e-4, fbm3(vec2(u * 13.0 + vSeed * 4.0, v * 2.8 - uT * 3.4))), 2.2) * smoothstep(0.18, 0.86, v) * 0.52;
  float foamField = (v1 * 0.58 + v2 * 0.44) + crestBand * 0.48 + footBand * 0.16 + ribStreak * 0.42;
  float foamMask = smoothstep(0.75, 0.88, foamField) * max(crestBand, max(footBand * 0.52, ribStreak * 0.65));
  float foamRimLine = (smoothstep(0.70, 0.77, foamField) * (1.0 - smoothstep(0.84, 0.94, foamField))) * max(crestBand, footBand * 0.65);

  float rip1 = fbm3(vec2(u * 10.0 + vSeed * 5.0, v * 6.0 - uT * 3.8)) - 0.5;
  float rip2 = fbm3(vec2(u * 16.0 - uT * 2.1, v * 9.0 + vSeed * 7.0)) - 0.5;
  vec3 rN = normalize(N + vec3(rip1 * 0.42, rip2 * 0.36, -rip1 * 0.24));
  vec3 H = normalize(L + V);
  float ndh = max(dot(rN, H), 0.0);
  float celSpec1 = smoothstep(0.955, 0.988, ndh) * smoothstep(0.35, 0.85, v1);
  float pinGlint = pow(max(1e-4, ndh), 180.0) * 0.85;
  float celRim = smoothstep(0.45, 0.85, fres);

  col = mix(col, vec3(0.008, 0.13, 0.32), (celRim * 0.55 + foamRimLine * 0.45) * (1.0 - celLight * 0.35));
  col = mix(col, vec3(0.97, 1.00, 1.00), clamp(max(foamMask * 0.92, foamCut * 0.86) + celSpec1 * 0.58, 0.0, 0.94));
  col += vec3(1.22, 1.28, 1.32) * pinGlint;

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.42), 0.0, 1.0);
  float outA = uHasScene > 0.5 ? alpha * (0.86 + foamMask * 0.12) : (alpha * clamp(0.82 + foamMask * 0.14, 0.0, 0.96));
  gl_FragColor = vec4(mix(col, uFog, fg * 0.24), outA);
}`;

// ---- 3G. fwidth-AA 8-Petal Water-Lily & Concentric Hydro Ripple Charge Sigil
const SIGIL_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: radius
attribute vec4 iDir;   // xyz: facing dir (normal of sigil), w: spin
attribute vec4 iMeta;  // x: ageU (0..1), y: seed, z: alpha, w: pulse
varying vec2 vUv;
varying float vAge, vSeed, vAlpha, vPulse, vDist;

void main() {
  if (iMeta.z <= 0.004 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(length(iDir.xyz) > 0.001 ? iDir.xyz : vec3(0.0, 0.0, -1.0));
  vec3 refU = abs(fwd.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 right = normalize(cross(refU, fwd));
  vec3 up = cross(fwd, right);

  float cs = cos(iDir.w), sn = sin(iDir.w);
  vec2 rp = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs);
  vec3 wp = iPos.xyz + (right * rp.x + up * rp.y) * iPos.w;
  vUv = position.xy * 2.0;
  vAge = iMeta.x;
  vSeed = iMeta.y;
  vAlpha = iMeta.z;
  vPulse = iMeta.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SIGIL_FS = /* glsl */`
uniform vec3 uFog;
uniform float uT, uFogD;
varying vec2 vUv;
varying float vAge, vSeed, vAlpha, vPulse, vDist;
${NOISE_GLSL}

float aaLine(float d, float w) {
  float fw = max(0.003, fwidth(d) * 1.35);
  return 1.0 - smoothstep(w, w + fw, abs(d));
}

void main() {
  float r = length(vUv);
  if (r > 1.02) discard;
  float ang = atan(vUv.y, vUv.x);

  float ringOuter = aaLine(r - 0.88, 0.014) + aaLine(r - 0.80, 0.009) * 0.70;
  float ringMid   = aaLine(r - 0.56, 0.011) * 0.82;
  float ringInner = aaLine(r - 0.30, 0.009) * 0.72;
  float waveRing  = aaLine(r - (0.70 + 0.052 * sin(ang * 8.0 + uT * 3.2)), 0.010) * 0.86;

  float p8 = abs(cos(ang * 4.0 - uT * 0.9));
  float petalCurve = 0.32 + 0.44 * pow(max(1e-4, p8), 0.65);
  float petalLine = aaLine(r - petalCurve, 0.011) * smoothstep(0.24, 0.36, r);
  float petalFill = (1.0 - smoothstep(petalCurve - 0.04, petalCurve + 0.02, r)) * smoothstep(0.28, 0.52, r) * 0.16;

  float rip1 = fract(r * 2.2 + uT * 1.45);
  float ripRing = exp(-pow((rip1 - 0.5) * 12.0, 2.0)) * smoothstep(0.14, 0.35, r) * (1.0 - smoothstep(0.75, 0.98, r)) * 0.26;

  float segAng = mod(ang + 3.14159265 + 0.392699, 0.785398) - 0.392699;
  vec2 dotP = vec2(r - 0.84, segAng * 0.84);
  float dots = 1.0 - smoothstep(0.018, 0.036, length(dotP));

  float lineMask = clamp(ringOuter + ringMid + ringInner + waveRing + petalLine + dots * 1.10, 0.0, 1.3);
  float softGlow = (petalFill + ripRing) + exp(-r * r * 8.5) * 0.18 * (0.65 + 0.35 * vPulse);
  float mask = clamp(lineMask * 0.90 + softGlow, 0.0, 1.0);
  float alpha = mask * vAlpha * (1.0 - smoothstep(0.92, 1.02, r));
  if (alpha <= 0.012) discard;

  vec3 col = mix(vec3(0.04, 0.64, 0.82), vec3(0.36, 0.94, 0.98), smoothstep(0.18, 0.85, lineMask));
  col = mix(col, vec3(1.24, 1.34, 1.38), smoothstep(0.76, 1.25, lineMask) * (0.45 + 0.40 * vPulse));

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.45), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.25), alpha);
}`;

// ---- 3H. FLIP / Metaball Hard-Cut Liquid Splash Cards (ZERO milky smoke!)
const SPLASH_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: size
attribute vec4 iMeta;  // x: ageU (0..1), y: aspect/stretch (0.8..1.8), z: spin, w: seed
varying vec2 vUv;
varying float vAge, vSeed, vDist, vViewZ;
varying vec3 vCamR, vCamU, vCamF;

void main() {
  if (iMeta.x < 0.0 || iMeta.x >= 1.0 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 camF = normalize(cameraPosition - iPos.xyz);

  float spin = iMeta.z;
  float cs = cos(spin), sn = sin(spin);
  vec2 scaled = vec2(position.x, position.y * iMeta.y);
  vec2 rp = vec2(scaled.x * cs - scaled.y * sn, scaled.x * sn + scaled.y * cs);
  vec3 wp = iPos.xyz + (camR * rp.x + camU * rp.y) * iPos.w;

  vUv = position.xy * 2.0;
  vAge = iMeta.x;
  vSeed = iMeta.w;
  vCamR = camR * cs + camU * sn;
  vCamU = -camR * sn + camU * cs;
  vCamF = camF;

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const SPLASH_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uT, uFogD;
varying vec2 vUv;
varying float vAge, vSeed, vDist, vViewZ;
varying vec3 vCamR, vCamU, vCamF;
${NOISE_GLSL}
${SCENE_REFRACT_GLSL}
${SOFT_DEPTH_GLSL}

void main() {
  float soft = depthFade(vViewZ, 0.45);
  float spread = 0.22 + vAge * 0.62;
  float shrink = (1.0 - smoothstep(0.55, 1.0, vAge) * 0.72) * smoothstep(0.0, 0.08, vAge);
  float ph = vSeed * 6.2831;

  vec2 c0 = vec2(cos(ph) * 0.14 * spread, -0.18 + vAge * 0.10);
  vec2 c1 = vec2(cos(ph + 1.8) * 0.42 * spread, 0.16 + 0.36 * spread);
  vec2 c2 = vec2(cos(ph + 3.7) * 0.56 * spread, -0.05 + 0.48 * spread);
  vec2 c3 = vec2(cos(ph + 5.1) * 0.48 * spread, 0.36 * spread - vAge * 0.22);

  float r0 = 0.25 * shrink;
  float r1 = 0.19 * shrink;
  float r2 = 0.15 * shrink;
  float r3 = 0.13 * shrink;

  vec2 d0 = vUv - c0; float f0 = (r0 * r0) / max(0.004, dot(d0, d0));
  vec2 d1 = vUv - c1; float f1 = (r1 * r1) / max(0.004, dot(d1, d1));
  vec2 d2 = vUv - c2; float f2 = (r2 * r2) / max(0.004, dot(d2, d2));
  vec2 d3 = vUv - c3; float f3 = (r3 * r3) / max(0.004, dot(d3, d3));

  float wobble = (n2(vUv * 3.8 + vec2(vSeed * 13.0, -uT * 3.2)) - 0.5) * 0.16;
  float field = (f0 + f1 + f2 + f3) + wobble;

  float thresh = 1.08 + vAge * 0.56;
  float margin = field - thresh;
  if (margin < 0.0) discard;

  float cutAA = smoothstep(0.0, 0.18, margin) * soft;
  if (cutAA <= 0.02) discard;

  vec2 grad =
    -2.0 * (f0 * d0 / max(0.004, dot(d0, d0))
          + f1 * d1 / max(0.004, dot(d1, d1))
          + f2 * d2 / max(0.004, dot(d2, d2))
          + f3 * d3 / max(0.004, dot(d3, d3)));
  vec2 n2d = clamp(-grad * 0.14, vec2(-0.85), vec2(0.85));
  float nz = sqrt(max(0.08, 1.0 - dot(n2d, n2d)));
  vec3 worldN = normalize(vCamR * n2d.x + vCamU * n2d.y + vCamF * nz);

  vec3 L = normalize(uSun);
  vec3 H = normalize(L + vCamF);
  float ndl = dot(worldN, L);
  float ndh = max(dot(worldN, H), 0.0);
  float fres = pow(max(1e-4, 1.0 - nz), 2.2);

  vec3 bgRefr = sampleRefractScene(n2d, 0.048);
  vec3 refracted = bgRefr * exp(-(0.22 + nz * 0.36) * vec3(1.85, 0.34, 0.16));

  float celLight = smoothstep(-0.20, 0.28, ndl);
  vec3 waterTint = mix(vec3(0.022, 0.34, 0.54), vec3(0.14, 0.84, 0.92), celLight);
  vec3 col = mix(refracted, waterTint, 0.28 + (1.0 - celLight) * 0.24 + fres * 0.24);

  float rimInk = 1.0 - smoothstep(0.04, 0.42, margin);
  float celSpec = smoothstep(0.84, 0.92, ndh);
  float pinGlint = pow(max(1e-4, ndh), 100.0) * 1.28;
  col = mix(col, vec3(0.016, 0.26, 0.46), rimInk * 0.42);
  col = mix(col, vec3(0.96, 1.00, 1.00), clamp(celSpec * 0.92 + rimInk * celLight * 0.55, 0.0, 0.94));
  col += vec3(1.22, 1.28, 1.30) * pinGlint;

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.42), 0.0, 1.0);
  float outA = uHasScene > 0.5 ? cutAA : (cutAA * clamp(0.76 + celSpec * 0.20, 0.0, 0.94));
  gl_FragColor = vec4(mix(col, uFog, fg * 0.22), outA);
}`;

// ---- 3I. Hard-Cut Refracting 3D Breaking-Wave Splash Collar
const COLLAR_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world origin, w: radius
attribute vec4 iState; // x: ageU (0..1), y: height, z: spin, w: kind (0 or 1) + fract seed
varying vec2 vUv;
varying vec3 vN, vV;
varying float vAge, vSeed, vKind, vDist, vViewZ;

void main() {
  if (iState.x < 0.0 || iState.x >= 1.0 || iPos.w <= 0.05) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  float kind = floor(iState.w + 0.001);
  float seed = fract(iState.w);
  float ang = uv.x * 6.2831853;
  float ph = seed * 37.0;

  float lobeA = sin(ang * 5.0 + ph) * 0.45 + sin(ang * 9.0 - ph * 1.3 + iState.x * 2.2) * 0.34 + sin(ang * 13.0 + ph * 2.0) * 0.21;
  float lobeB = cos(ang * 6.0 - ph * 1.1) * 0.50 + cos(ang * 11.0 + ph * 1.8) * 0.34;
  float radSurge = 1.0 + lobeA * (kind < 0.5 ? 0.09 : 0.11) * smoothstep(0.10, 0.82, uv.y);
  float hSurge   = 1.0 + lobeB * (kind < 0.5 ? 0.28 : 0.22) * sin(uv.y * 3.14159265);

  float cs = cos(iState.z), sn = sin(iState.z);
  vec2 rp = vec2(position.x * cs - position.z * sn, position.x * sn + position.z * cs) * radSurge;
  vec2 rn = vec2(normal.x * cs - normal.z * sn, normal.x * sn + normal.z * cs);
  vec3 wp = iPos.xyz + vec3(rp.x * iPos.w, position.y * iState.y * hSurge, rp.y * iPos.w);
  vec3 wn = normalize(vec3(rn.x * max(0.35, iState.y / max(0.4, iPos.w)), normal.y, rn.y * max(0.35, iState.y / max(0.4, iPos.w))));

  vUv = uv;
  vN = wn;
  vV = normalize(cameraPosition - wp);
  vAge = iState.x;
  vSeed = seed;
  vKind = kind;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const COLLAR_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uT, uFogD;
varying vec2 vUv;
varying vec3 vN, vV;
varying float vAge, vSeed, vKind, vDist, vViewZ;
${NOISE_GLSL}
${SCENE_REFRACT_GLSL}
${SOFT_DEPTH_GLSL}

void main() {
  float v = vUv.y;
  vec3 N = normalize(gl_FrontFacing ? vN : -vN);
  vec3 V = normalize(vV);
  vec3 L = normalize(uSun);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = pow(max(1e-4, 1.0 - ndv), 2.2);
  float ndl = dot(N, L);
  float soft = depthFade(vViewZ, 0.36);

  vec2 sUv = vec2(vUv.x * 8.0 + vSeed * 5.0, v * 3.2 - vAge * 3.6);
  float wDisp = fbm3(sUv * 0.85) - 0.5;
  float v1 = voro2(sUv + vec2(wDisp * 0.85, -wDisp * 0.65));
  float v2 = voro2(sUv * 1.9 + vec2(-vAge * 1.4, vAge * 2.4));

  float edgeEnv = smoothstep(0.04, 0.24, v) * (1.0 - smoothstep(0.84, 0.99, v));
  float lifeCut = smoothstep(0.0, 0.05, vAge) * (1.0 - smoothstep(0.38, 0.98, vAge));

  if (vKind < 0.5) {
    float field = (v1 * 0.62 + v2 * 0.44 + (1.0 - abs(v - 0.62) * 1.4) * 0.34) * edgeEnv;
    float thresh = 0.28 + smoothstep(0.24, 0.98, vAge) * 0.68;
    float margin = field - thresh;
    if (margin < 0.0) discard;

    float cutAA = smoothstep(0.0, 0.045, margin) * soft * smoothstep(0.0, 0.05, vAge);
    float holeRim = 1.0 - smoothstep(0.015, 0.095, margin);
    float darkInk = 1.0 - smoothstep(0.0, 0.032, margin);

    vec3 viewN = normalize((viewMatrix * vec4(N, 0.0)).xyz);
    vec3 bgRefr = sampleRefractScene(viewN.xy, 0.038);
    vec3 refracted = bgRefr * exp(-0.52 * vec3(2.8, 0.54, 0.26));

    float celLight = smoothstep(-0.15, 0.28, ndl);
    vec3 waterTint = mix(vec3(0.012, 0.18, 0.36), vec3(0.05, 0.72, 0.84), celLight);
    vec3 col = mix(refracted, waterTint, 0.42 + (1.0 - celLight) * 0.30 + fres * 0.22);

    vec3 H = normalize(L + V);
    float celSpec = smoothstep(0.89, 0.94, max(dot(N, H), 0.0));
    float crestLip = exp(-pow((v - 0.76) * 9.5, 2.0));

    col = mix(col, vec3(0.010, 0.14, 0.32), darkInk * 0.55);
    col = mix(col, vec3(0.96, 1.00, 1.00), clamp(max(crestLip * 0.85, holeRim * 0.78) + celSpec * 0.85, 0.0, 0.92));

    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.48), 0.0, 1.0);
    float outA = uHasScene > 0.5 ? cutAA : (cutAA * clamp(0.76 + crestLip * 0.20, 0.0, 0.92));
    gl_FragColor = vec4(mix(col, uFog, fg * 0.28), outA);
  } else {
    float field = (v1 * 0.55 + v2 * 0.55) * edgeEnv;
    float thresh = 0.44 + smoothstep(0.20, 0.98, vAge) * 0.52;
    float margin = field - thresh;
    if (margin < 0.0) discard;

    float cutAA = smoothstep(0.0, 0.04, margin) * soft * lifeCut;
    float edgeHighlight = 1.0 - smoothstep(0.01, 0.08, margin);
    vec3 col = mix(vec3(0.04, 0.56, 0.72), vec3(0.95, 0.995, 1.00), clamp(0.55 + edgeHighlight * 0.45, 0.0, 1.0));
    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.52), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFog, fg * 0.32), clamp(cutAA * 0.82, 0.0, 0.86));
  }
}`;

// ---- 3J. Velocity-Stretched Jewel Teardrop Water Droplets & Glossy Bubbles
const DROP_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: size
attribute vec4 iVel;   // xyz: vel, w: alpha (0..1)
attribute vec4 iMeta;  // x: kind (0 droplet, 1 bubble), y: seed
varying vec2 vUv;
varying float vAlpha, vKind, vSeed, vDist;

void main() {
  if (iVel.w <= 0.004 || iPos.w <= 0.002) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 camF = normalize(cameraPosition - iPos.xyz);

  vec3 right = camR;
  vec3 up = camU;
  float lenScale = 1.0;

  if (iMeta.x < 0.5) {
    vec3 vProj = iVel.xyz - camF * dot(iVel.xyz, camF);
    float vLen = length(vProj);
    if (vLen > 0.35) {
      up = vProj / vLen;
      right = normalize(cross(camF, up));
      lenScale = clamp(1.0 + vLen * 0.25, 1.0, 4.4);
    }
  }

  vec3 wp = iPos.xyz + (right * position.x + up * (position.y * lenScale)) * iPos.w;
  vUv = position.xy * 2.0;
  vAlpha = iVel.w;
  vKind = iMeta.x;
  vSeed = iMeta.y;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const DROP_FS = /* glsl */`
uniform vec3 uFog;
uniform float uT, uFogD;
varying vec2 vUv;
varying float vAlpha, vKind, vSeed, vDist;

void main() {
  float r = length(vUv);
  if (r >= 1.0) discard;

  if (vKind < 0.5) {
    float cut = 1.0 - smoothstep(0.82, 0.98, r);
    float rimInk = smoothstep(0.60, 0.88, r);
    float botShade = smoothstep(-0.75, 0.55, vUv.y);
    float spec = 1.0 - smoothstep(0.0, 0.30, length(vUv - vec2(-0.24, 0.28)));
    vec3 col = mix(vec3(0.012, 0.24, 0.46), vec3(0.14, 0.84, 0.92), botShade);
    col = mix(col, vec3(0.010, 0.16, 0.36), rimInk * 0.65);
    col = mix(col, vec3(0.98, 1.00, 1.00), spec * 0.92);
    col += vec3(1.24, 1.30, 1.34) * pow(max(1e-4, spec), 3.0) * 0.45;
    float alpha = clamp(cut * vAlpha * 0.95, 0.0, 0.96);
    if (alpha <= 0.02) discard;
    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.42), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFog, fg * 0.20), alpha);
  } else {
    float rim   = smoothstep(0.56, 0.86, r) * (1.0 - smoothstep(0.88, 1.0, r));
    float fill  = (1.0 - smoothstep(0.0, 0.92, r)) * 0.14;
    float spec1 = 1.0 - smoothstep(0.0, 0.24, length(vUv - vec2(-0.32, 0.34)));
    float spec2 = (1.0 - smoothstep(0.0, 0.16, length(vUv - vec2(0.28, -0.30)))) * 0.55;
    float irid  = sin(atan(vUv.y, vUv.x) * 2.0 + uT * 3.5 + vSeed * 12.0) * 0.5 + 0.5;
    vec3 iridCol = mix(vec3(0.04, 0.78, 0.90), vec3(0.76, 0.92, 1.00), irid);
    vec3 col = mix(vec3(0.02, 0.44, 0.64), iridCol, rim * 0.88);
    col = mix(col, vec3(0.98, 1.00, 1.00), clamp(spec1 + spec2, 0.0, 1.0));
    float alpha = clamp((rim * 0.88 + fill + spec1 * 0.92 + spec2 * 0.55) * vAlpha, 0.0, 0.96);
    if (alpha <= 0.02) discard;
    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.42), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFog, fg * 0.20), alpha);
  }
}`;

// ============================================================================
// 4. Factory: createVfxWaterBall
// ============================================================================
export function createVfxWaterBall({
  heightAt = () => 0,
  fog = { colour: [0.83, 0.86, 0.90], density: 0.011 },
  sunDir = new THREE.Vector3(0.42, 0.80, 0.44).normalize(),
  seed = 20261242,
  ribbons = null,
  onCast = null,
  onFly = null,
  onImpact = null,
} = {}) {
  const rng = mulberry32(seed);
  const object = new THREE.Group();
  object.name = 'vfx-water-ball';

  const fogCol = fog.colour?.isColor
    ? fog.colour.clone()
    : new THREE.Color(...(fog.colour || [0.83, 0.86, 0.90]));
  const sunVec = sunDir.clone().normalize();

  const shared = {
    uT: { value: 0 },
    uFog: { value: fogCol },
    uFogD: { value: fog.density ?? 0.011 },
    uSun: { value: sunVec },
    uDepthTex: { value: null },
    uHasDepth: { value: 0 },
    uCamNear: { value: 0.15 },
    uCamFar: { value: 260 },
    uSceneTex: { value: null },
    uHasScene: { value: 0 },
    uRes: { value: new THREE.Vector2(1024, 1024) },
  };

  function makeInstanced(baseGeo, max, attrDefs, vs, fs, {
    blending = THREE.NormalBlending,
    side = THREE.FrontSide,
    depthWrite = false,
    renderOrder = 6,
  } = {}) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = baseGeo.index;
    geo.attributes.position = baseGeo.attributes.position;
    if (baseGeo.attributes.normal) geo.attributes.normal = baseGeo.attributes.normal;
    if (baseGeo.attributes.uv) geo.attributes.uv = baseGeo.attributes.uv;
    const bufs = {}, attrs = {};
    for (const [name, size] of attrDefs) {
      const arr = new Float32Array(max * size);
      const a = new THREE.InstancedBufferAttribute(arr, size);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
      bufs[name] = arr;
      attrs[name] = a;
    }
    geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: shared,
      vertexShader: vs,
      fragmentShader: fs,
      transparent: true,
      depthWrite,
      depthTest: true,
      blending,
      side,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    mesh.visible = false;
    object.add(mesh);
    return { geo, mat, mesh, bufs, attrs, max };
  }

  const MAX_ORBS = 18;
  const MAX_CRESCENTS = 8;
  const MAX_BEAMS = 4;
  const MAX_TSUNAMIS = 3;
  const MAX_SIGILS = 18;
  const MAX_SPLASH = 180;
  const MAX_COLLARS = 24;
  const MAX_DROPS = 360;

  const coreLayer = makeInstanced(
    new THREE.IcosahedronGeometry(1, 3),
    MAX_ORBS,
    [['iPos', 4], ['iDir', 4], ['iMeta', 4]],
    CORE_VS,
    CORE_FS,
    { blending: THREE.NormalBlending, side: THREE.FrontSide, depthWrite: true, renderOrder: 6 },
  );

  const mantleLayer = makeInstanced(
    buildWaterMantleGeo(36, 20),
    MAX_ORBS,
    [['iPos', 4], ['iDir', 4], ['iMeta', 4]],
    MANTLE_VS,
    MANTLE_FS,
    { blending: THREE.NormalBlending, side: THREE.DoubleSide, depthWrite: false, renderOrder: 6 },
  );

  const crescentLayer = makeInstanced(
    buildHydroCrescentGeo(44, 10),
    MAX_CRESCENTS,
    [['iPos', 4], ['iDir', 4], ['iMeta', 4]],
    CRESCENT_VS,
    CRESCENT_FS,
    { blending: THREE.NormalBlending, side: THREE.DoubleSide, depthWrite: false, renderOrder: 6 },
  );

  const beamCoreLayer = makeInstanced(
    buildHydroBeamGeo(28, 40),
    MAX_BEAMS,
    [['iStart', 4], ['iEnd', 4], ['iMeta', 4]],
    BEAM_CORE_VS,
    BEAM_CORE_FS,
    { blending: THREE.NormalBlending, side: THREE.DoubleSide, depthWrite: false, renderOrder: 6 },
  );

  const beamHelixLayer = makeInstanced(
    buildHydroHelixGeo(48),
    MAX_BEAMS,
    [['iStart', 4], ['iEnd', 4], ['iMeta', 4]],
    BEAM_HELIX_VS,
    BEAM_HELIX_FS,
    { blending: THREE.NormalBlending, side: THREE.DoubleSide, depthWrite: false, renderOrder: 6.5 },
  );

  const tsunamiLayer = makeInstanced(
    buildTsunamiWaveGeo(48, 24),
    MAX_TSUNAMIS,
    [['iPos', 4], ['iDir', 4], ['iState', 4]],
    TSUNAMI_VS,
    TSUNAMI_FS,
    { blending: THREE.NormalBlending, side: THREE.DoubleSide, depthWrite: false, renderOrder: 6 },
  );

  const sigilLayer = makeInstanced(
    new THREE.PlaneGeometry(1, 1),
    MAX_SIGILS,
    [['iPos', 4], ['iDir', 4], ['iMeta', 4]],
    SIGIL_VS,
    SIGIL_FS,
    { blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, renderOrder: 5 },
  );

  const splashLayer = makeInstanced(
    new THREE.PlaneGeometry(1, 1),
    MAX_SPLASH,
    [['iPos', 4], ['iMeta', 4]],
    SPLASH_VS,
    SPLASH_FS,
    { blending: THREE.NormalBlending, side: THREE.DoubleSide, depthWrite: false, renderOrder: 6 },
  );

  const collarLayer = makeInstanced(
    buildSplashCollarGeo(72),
    MAX_COLLARS,
    [['iPos', 4], ['iState', 4]],
    COLLAR_VS,
    COLLAR_FS,
    { blending: THREE.NormalBlending, side: THREE.DoubleSide, depthWrite: false, renderOrder: 6 },
  );

  const dropLayer = makeInstanced(
    new THREE.PlaneGeometry(1, 1),
    MAX_DROPS,
    [['iPos', 4], ['iVel', 4], ['iMeta', 4]],
    DROP_VS,
    DROP_FS,
    { blending: THREE.NormalBlending, side: THREE.DoubleSide, depthWrite: false, renderOrder: 7 },
  );

  const ALL_LAYERS = [
    coreLayer, mantleLayer, crescentLayer, beamCoreLayer, beamHelixLayer,
    tsunamiLayer, sigilLayer, splashLayer, collarLayer, dropLayer,
  ];

  // ==========================================================================
  // 5. Simulation Lists & Spawners
  // ==========================================================================
  const orbs = [];
  const crescents = [];
  const beams = [];
  const tsunamis = [];
  const sigils = [];
  const splashes = [];
  const collars = [];
  const drops = [];
  const queue = [];

  let comboBeat = 0;
  let lastSlashAt = -1e9;

  function spawnSplash(x, y, z, vx, vy, vz, r0, r1, life, aspect, spin, spinV) {
    if (splashes.length >= MAX_SPLASH) splashes.shift();
    splashes.push({
      x, y, z, vx, vy, vz,
      r0, r1,
      age: 0, life,
      aspect: aspect ?? (0.9 + rng() * 0.55),
      spin: spin ?? rng() * TAU,
      spinV: spinV ?? (rng() - 0.5) * 2.2,
      seed: rng(),
    });
  }

  function spawnDrop(x, y, z, vx, vy, vz, size, life, kind) {
    if (drops.length >= MAX_DROPS) drops.shift();
    drops.push({
      x, y, z, vx, vy, vz,
      size,
      age: 0, life,
      kind, // 0 = droplet, 1 = bubble
      seed: rng(),
      bounced: false,
    });
  }

  function spawnCollar(x, y, z, r0, r1, h0, h1, life, kind) {
    if (collars.length >= MAX_COLLARS) collars.shift();
    collars.push({
      x, y, z, r0, r1, h0, h1,
      age: 0, life,
      kind,
      spin: rng() * TAU,
      spinV: (rng() < 0.5 ? 1 : -1) * (0.45 + rng() * 0.55),
      seed: rng() * 0.99,
    });
  }

  function spawnSigil(x, y, z, dx, dy, dz, rMax, life) {
    if (sigils.length >= MAX_SIGILS) sigils.shift();
    const s = {
      x, y, z, dx, dy, dz,
      rMax,
      age: 0, life,
      spin: rng() * TAU,
      spinV: 1.55,
      seed: rng(),
    };
    sigils.push(s);
    return s;
  }

  function explodeWater(ix, iy, iz, scale, heavy) {
    const gy = heightAt(ix, iz);
    const y0 = Math.max(iy, gy + 0.05);

    spawnCollar(ix, gy + 0.03, iz, 0.40 * scale, (heavy ? 5.2 : 3.1) * scale, 0.30 * scale, (heavy ? 1.55 : 0.90) * scale, heavy ? 0.78 : 0.56, 0);
    spawnCollar(ix, gy + 0.02, iz, 0.50 * scale, (heavy ? 6.0 : 3.6) * scale, 0.16 * scale, (heavy ? 0.58 : 0.36) * scale, heavy ? 0.92 : 0.66, 1);

    const splashCount = heavy ? 22 : 12;
    for (let i = 0; i < splashCount; i++) {
      const a = (i / splashCount) * TAU + (rng() - 0.5) * 0.35;
      const ringR = (0.45 + rng() * (heavy ? 1.55 : 0.85)) * scale;
      const outSpd = (heavy ? 3.8 : 2.5) * (0.55 + rng() * 0.80) * scale;
      const upSpd = (heavy ? 4.4 : 2.9) * (0.50 + rng() * 0.85) * scale;
      spawnSplash(
        ix + Math.cos(a) * ringR,
        y0 + 0.18 + rng() * (heavy ? 0.85 : 0.42) * scale,
        iz + Math.sin(a) * ringR,
        Math.cos(a) * outSpd,
        upSpd,
        Math.sin(a) * outSpd,
        (heavy ? 0.46 : 0.30) * scale,
        (heavy ? 0.96 : 0.64) * scale,
        (heavy ? 0.68 : 0.48) + rng() * 0.22,
        0.95 + rng() * 0.55,
      );
    }

    const dropCount = heavy ? 68 : 34;
    for (let i = 0; i < dropCount; i++) {
      const a = rng() * TAU;
      const spd = (heavy ? 4.4 : 2.9) + rng() * (heavy ? 6.4 : 3.8);
      const up = (heavy ? 4.8 : 3.2) + rng() * (heavy ? 6.0 : 3.6);
      spawnDrop(
        ix + Math.cos(a) * 0.30 * scale,
        y0 + 0.20 + rng() * 0.5 * scale,
        iz + Math.sin(a) * 0.30 * scale,
        Math.cos(a) * spd * scale * 0.82,
        up * scale * 0.88,
        Math.sin(a) * spd * scale * 0.82,
        (0.068 + rng() * 0.088) * (heavy ? 1.18 : 0.92),
        0.65 + rng() * 0.55,
        0,
      );
    }

    const bubCount = heavy ? 28 : 14;
    for (let i = 0; i < bubCount; i++) {
      const a = rng() * TAU;
      const rr = (0.40 + rng() * (heavy ? 2.5 : 1.4)) * scale;
      spawnDrop(
        ix + Math.cos(a) * rr,
        y0 + 0.25 + rng() * (heavy ? 1.4 : 0.75) * scale,
        iz + Math.sin(a) * rr,
        Math.cos(a) * (0.40 + rng() * 0.85),
        0.85 + rng() * 1.35,
        Math.sin(a) * (0.40 + rng() * 0.85),
        (0.075 + rng() * 0.115) * (heavy ? 1.15 : 0.92),
        1.15 + rng() * 0.95,
        1,
      );
    }
  }

  // ---- Skill 1: 🌊 ฟันคลื่น — 3-Beat Sweeping Crescent Hydro Slash Combo
  function slash(origin, target, { scale = 1.0, beat = null } = {}) {
    const now = shared.uT.value;
    let b;
    if (beat !== null && beat !== undefined) {
      b = ((beat % 3) + 3) % 3;
    } else {
      b = (now - lastSlashAt <= 1.25) ? (comboBeat + 1) % 3 : 0;
    }
    comboBeat = b;
    lastSlashAt = now;

    const sx = origin[0], sy = origin[1], sz = origin[2];
    const tx = target[0], ty = target[1], tz = target[2];
    const hdx = tx - sx, hdz = tz - sz;
    const hLen = Math.hypot(hdx, hdz) || 1;
    const fdx = hdx / hLen, fdz = hdz / hLen;
    const dy = clamp((ty - sy) / Math.max(2.0, hLen), -0.18, 0.14);
    const dl = Math.hypot(fdx, dy, fdz) || 1;
    const dir = [fdx / dl, dy / dl, fdz / dl];

    const reach = clamp(hLen + 0.5, 5.5, 10.5);
    const startX = sx + dir[0] * 0.65, startY = sy - 0.12 + dir[1] * 0.65, startZ = sz + dir[2] * 0.65;
    const spawnCrescent = (rollRad, sc, arcScale, alphaGain, r0, r1, reachDist, delay) => {
      if (crescents.length >= MAX_CRESCENTS) crescents.shift();
      crescents.push({
        sx: startX, sy: startY, sz: startZ,
        dx: dir[0], dy: dir[1], dz: dir[2],
        rollRad,
        r0: r0 * sc,
        r1: r1 * sc,
        reach: reachDist * sc,
        arcScale,
        alphaGain,
        life: b === 2 ? 0.54 : 0.48,
        age: -delay,
        beat: b,
        scale: sc,
        seed: rng(),
        wakeAcc: 0,
        launched: false,
        impacted: false,
        flyAcc: 0,
      });
    };

    if (b === 0) {
      spawnCrescent(0.46, scale, 1.0, 0.98, 1.95, 3.55, reach, 0.0);
    } else if (b === 1) {
      spawnCrescent(-0.46, scale, 1.0, 0.98, 1.95, 3.55, reach, 0.0);
    } else {
      spawnCrescent(0.24, scale * 1.12, 1.14, 0.99, 2.05, 3.75, reach, 0.0);
      spawnCrescent(-0.24, scale * 1.05, 1.08, 0.90, 1.90, 3.50, reach, 0.045);
    }

    if (onCast) onCast([sx, sy, sz], dir, { kind: 'slash', beat: b, heavy: false, scale });
  }

  // ---- Skill 2: 💦 ลำน้ำกวาด — High-Pressure Sweeping Hydro Cannon Beam
  function beam(origin, targetsOrTarget, { scale = 1.0 } = {}) {
    const sx = origin[0], sy = origin[1], sz = origin[2];
    let tx, ty, tz;
    if (Array.isArray(targetsOrTarget) && Array.isArray(targetsOrTarget[0])) {
      let ax = 0, ay = 0, az = 0;
      for (const p of targetsOrTarget) { ax += p[0]; ay += p[1]; az += p[2]; }
      const n = targetsOrTarget.length || 1;
      tx = ax / n; ty = ay / n; tz = az / n;
    } else if (Array.isArray(targetsOrTarget)) {
      [tx, ty, tz] = targetsOrTarget;
    } else {
      tx = sx; ty = sy; tz = sz - 9.5;
    }

    const targetDist = Math.hypot(tx - sx, tz - sz);
    const reach = clamp(targetDist, 6.2, 10.6) * scale;
    const baseYaw = Math.atan2(tx - sx, tz - sz);
    const fx = Math.sin(baseYaw), fz = Math.cos(baseYaw);
    const noz = [sx + fx * 0.55, sy + 0.04, sz + fz * 0.55];
    const dir = [fx, -0.05, fz];
    const chargeTime = 0.34;
    const sweepDur = 1.45;
    const cutoffDur = 0.28;

    const sigil = spawnSigil(noz[0], noz[1], noz[2], fx, 0, fz, 0.82 * scale, chargeTime + sweepDur + 0.16);
    if (beams.length >= MAX_BEAMS) beams.shift();
    beams.push({
      nozX: noz[0], nozY: noz[1], nozZ: noz[2],
      baseYaw,
      reach,
      baseRadius: 0.24 * scale,
      scale,
      chargeTime,
      sweepDur,
      cutoffDur,
      age: 0,
      seed: rng(),
      sigil,
      ix: noz[0] + fx * reach,
      iy: heightAt(noz[0] + fx * reach, noz[2] + fz * reach) + 0.55,
      iz: noz[2] + fz * reach,
      dirX: fx, dirY: -0.06, dirZ: fz,
      launched: false,
      wakeAcc: 0,
      collarAcc: 0,
      flyAcc: 0,
      impactAcc: 0,
      sweepTick: 0,
    });

    if (onCast) onCast(noz, dir, { kind: 'beam', heavy: false, chargeTime, scale });
  }

  // ---- Skill 3: 🌊 สึนามิ — Crashing Hokusai Tidal Wave Surge
  function tsunami(origin, target, { scale = 1.0 } = {}) {
    const sx = origin[0], sy = origin[1], sz = origin[2];
    const tx = target[0], tz = target[2];
    const hdx = tx - sx, hdz = tz - sz;
    const hLen = Math.hypot(hdx, hdz) || 1;
    const fx = hdx / hLen, fz = hdz / hLen;
    const dir = [fx, 0, fz];
    const targetDist = clamp(hLen, 6.2, 10.5);
    const chargeTime = 0.85;
    const surgeDur = 0.70;
    const washDur = 0.70;

    const sigX = sx + fx * 1.8, sigZ = sz + fz * 1.8;
    spawnSigil(sigX, heightAt(sigX, sigZ) + 0.08, sigZ, 0, 1, 0, 2.4 * scale, chargeTime + 0.40);
    spawnCollar(sigX, heightAt(sigX, sigZ) + 0.03, sigZ, 0.7 * scale, 3.8 * scale, 0.22 * scale, 0.90 * scale, chargeTime + 0.2, 1);

    const sxPos = sx + fx * 1.4, szPos = sz + fz * 1.4;
    if (tsunamis.length >= MAX_TSUNAMIS) tsunamis.shift();
    tsunamis.push({
      sx: sxPos,
      sz: szPos,
      x: sxPos,
      y: heightAt(sxPos, szPos),
      z: szPos,
      fx, fz,
      dist: Math.max(2.6, targetDist - 3.0) * scale,
      width: 8.4 * scale,
      height: 4.3 * scale,
      scale,
      chargeTime,
      surgeDur,
      washDur,
      age: 0,
      seed: rng(),
      launched: false,
      crashed: false,
      chargeFlyAcc: 0,
      surgeFlyAcc: 0,
      wakeAcc: 0,
    });

    if (onCast) onCast([sx, sy, sz], dir, { kind: 'tsunami', heavy: true, chargeTime, scale });
  }

  /** Low-level single-orb projectile helper preserved for backwards compatibility. */
  function launch(origin, target, {
    scale = 1.0,
    speed = 19.5,
    arcHeight = 0.72,
    chargeTime = 0.22,
    heavy = false,
    kind = 'quick',
  } = {}) {
    if (orbs.length >= MAX_ORBS) {
      const old = orbs.shift();
      if (ribbons) {
        if (old.ribbonId) ribbons.end(old.ribbonId);
        if (old.mistRibbonId) ribbons.end(old.mistRibbonId);
      }
    }
    const sx = origin[0], sy = origin[1], sz = origin[2];
    const tx = target[0], ty = target[1], tz = target[2];
    const dx = tx - sx, dy = ty - sy, dz = tz - sz;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const dir = [dx / dist, dy / dist, dz / dist];

    const sigR = (heavy ? 1.65 : 1.02) * scale;
    spawnSigil(sx + dir[0] * 0.28, sy + dir[1] * 0.28, sz + dir[2] * 0.28, dir[0], dir[1], dir[2], sigR, chargeTime + 0.42);

    const orb = {
      sx, sy, sz,
      tx, ty, tz,
      x: sx, y: sy, z: sz,
      dx: dir[0], dy: dir[1], dz: dir[2],
      dist,
      scale,
      speed,
      arcHeight,
      chargeTime,
      flightTime: Math.max(0.18, dist / Math.max(4, speed)),
      age: 0,
      phase: 'charge',
      heavy,
      kind,
      seed: rng(),
      spin: rng() * TAU,
      wakeAcc: 0,
      flyCbAcc: 0,
      ribbonId: 0,
      mistRibbonId: 0,
    };
    orbs.push(orb);

    if (onCast) onCast([sx, sy, sz], dir, { heavy, kind, scale });
    return orb;
  }

  // ==========================================================================
  // 6. Update Loop & Buffer Packing
  // ==========================================================================
  function smoothstepJS(lo, hi, x) {
    const t = clamp((x - lo) / Math.max(1e-5, hi - lo), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function update(dt) {
    if (dt <= 0) return;
    shared.uT.value += dt;

    // 1) Step 🌊 3-beat crescent hydro slashes
    for (let i = crescents.length - 1; i >= 0; i--) {
      const c = crescents[i];
      c.age += dt;
      if (c.age < 0) continue;
      if (c.age >= c.life) {
        if (!c.impacted) {
          c.impacted = true;
          const endX = c.sx + c.dx * c.reach, endZ = c.sz + c.dz * c.reach;
          const gy = heightAt(endX, endZ);
          explodeWater(endX, gy + 0.1, endZ, c.beat === 2 ? 1.05 * c.scale : 0.72 * c.scale, false);
          if (onImpact) {
            onImpact([endX, gy, endZ], {
              kind: 'slash',
              beat: c.beat,
              scale: c.scale,
              heavy: false,
              small: c.beat < 2,
              radius: c.beat === 2 ? 3.2 * c.scale : 2.1 * c.scale,
            });
          }
        }
        crescents.splice(i, 1);
        continue;
      }

      const u = clamp(c.age / c.life, 0, 1);
      const easeOut = 1.0 - Math.pow(1.0 - u, 2.2);
      const travel = c.reach * easeOut;
      const px = c.sx + c.dx * travel;
      const pz = c.sz + c.dz * travel;
      const py = Math.max(heightAt(px, pz) + 0.55, c.sy + c.dy * travel);
      c.x = px; c.y = py; c.z = pz;
      c.curR = lerp(c.r0, c.r1, easeOut);

      if (!c.launched) {
        c.launched = true;
        if (onFly) onFly([px, py, pz], [c.dx, c.dy, c.dz], { kind: 'slash', beat: c.beat, launching: true, left: c.life });
      } else {
        c.flyAcc += dt;
        if (c.flyAcc >= 0.16) {
          c.flyAcc = 0;
          if (onFly) onFly([px, py, pz], [c.dx, c.dy, c.dz], { kind: 'slash', beat: c.beat, launching: false, left: c.life - c.age });
        }
      }

      // Tangential droplets & pinching splash arcs thrown from sweeping crescent blade
      c.wakeAcc += dt * (c.beat === 2 ? 48 : 34);
      const rx = c.dz, rz = -c.dx;
      while (c.wakeAcc >= 1) {
        c.wakeAcc -= 1;
        const sideAng = (rng() - 0.5) * 1.65;
        const sa = Math.sin(sideAng), ca = Math.cos(sideAng);
        const wx = px + (rx * sa + c.dx * ca * 0.45) * c.curR * 0.78;
        const wz = pz + (rz * sa + c.dz * ca * 0.45) * c.curR * 0.78;
        const wy = py + Math.sin(c.rollRad) * sa * c.curR * 0.45;
        if (rng() < 0.36) {
          spawnSplash(wx, wy, wz, rx * sa * 2.8 + c.dx * 1.5, 1.4 + rng() * 1.6, rz * sa * 2.8 + c.dz * 1.5,
            0.26 * c.scale, 0.56 * c.scale, 0.38, 1.15);
        }
        const isBub = rng() < 0.28 ? 1 : 0;
        spawnDrop(wx, wy, wz,
          rx * sa * (2.6 + rng() * 2.6) + c.dx * 1.6,
          (isBub ? 1.2 : 2.1) + rng() * 2.2,
          rz * sa * (2.6 + rng() * 2.6) + c.dz * 1.6,
          (isBub ? 0.068 : 0.056) * c.scale, 0.48 + rng() * 0.32, isBub);
      }

      if (!c.impacted && u >= 0.68) {
        c.impacted = true;
        const hitX = c.sx + c.dx * (c.reach * 0.88), hitZ = c.sz + c.dz * (c.reach * 0.88);
        const gy = heightAt(hitX, hitZ);
        explodeWater(hitX, gy + 0.1, hitZ, c.beat === 2 ? 1.05 * c.scale : 0.72 * c.scale, false);
        if (onImpact) {
          onImpact([hitX, gy, hitZ], {
            kind: 'slash',
            beat: c.beat,
            scale: c.scale,
            heavy: false,
            small: c.beat < 2,
            radius: c.beat === 2 ? 3.2 * c.scale : 2.1 * c.scale,
          });
        }
      }
    }

    // 2) Step 💦 High-Pressure Sweeping Hydro Cannon Beams
    for (let i = beams.length - 1; i >= 0; i--) {
      const b = beams[i];
      b.age += dt;
      const totalLife = b.chargeTime + b.sweepDur + b.cutoffDur;
      if (b.age >= totalLife) {
        beams.splice(i, 1);
        continue;
      }

      if (b.age < b.chargeTime) {
        // Charge buildup: swirl droplets into nozzle aperture
        const u = clamp(b.age / b.chargeTime, 0, 1);
        b.wakeAcc += dt * 28;
        while (b.wakeAcc >= 1) {
          b.wakeAcc -= 1;
          const a = rng() * TAU;
          const r = 1.05 * b.scale;
          spawnDrop(
            b.nozX + Math.cos(a) * r, b.nozY + Math.sin(a) * r * 0.8, b.nozZ + Math.sin(a) * r,
            -Math.cos(a) * 2.4, -Math.sin(a) * 1.4, -Math.sin(a) * 2.4,
            0.058 * b.scale, 0.32, rng() < 0.4 ? 1 : 0,
          );
        }
        b.flyAcc += dt;
        if (b.flyAcc >= 0.16) {
          b.flyAcc = 0;
          if (onFly) onFly([b.nozX, b.nozY, b.nozZ], [b.dirX, b.dirY, b.dirZ], { kind: 'beam', charging: true, chargeFrac: u });
        }
      } else {
        const activeT = b.age - b.chargeTime;
        const sweepU = clamp(activeT / b.sweepDur, 0, 1);
        // Smooth S-curve sweep across LEFT (+0.46 rad) -> RIGHT (-0.46 rad) on player screen
        const sEase = sweepU * sweepU * (3.0 - 2.0 * sweepU);
        const yaw = b.baseYaw + lerp(0.46, -0.46, sEase);
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        const rx = Math.cos(yaw), rz = -Math.sin(yaw);

        const ix = b.nozX + fx * b.reach;
        const iz = b.nozZ + fz * b.reach;
        const iy = heightAt(ix, iz) + 0.55;
        b.ix = ix; b.iy = iy; b.iz = iz;

        const ddx = ix - b.nozX, ddy = iy - b.nozY, ddz = iz - b.nozZ;
        const dl = Math.hypot(ddx, ddy, ddz) || 1;
        b.dirX = ddx / dl; b.dirY = ddy / dl; b.dirZ = ddz / dl;
        if (b.sigil) { b.sigil.dx = fx; b.sigil.dy = 0; b.sigil.dz = fz; }

        if (!b.launched) {
          b.launched = true;
          spawnCollar(ix, heightAt(ix, iz) + 0.04, iz, 0.25 * b.scale, 1.55 * b.scale, 0.22, 0.85 * b.scale, 0.22, 0);
          if (onFly) onFly([ix, iy, iz], [b.dirX, b.dirY, b.dirZ], { kind: 'beam', launching: true, charging: false, left: totalLife - b.age });
        }

        const cuttingOff = activeT > b.sweepDur;
        if (!cuttingOff) {
          b.flyAcc += dt;
          if (b.flyAcc >= 0.24) {
            b.flyAcc = 0;
            if (onFly) onFly([ix, iy, iz], [b.dirX, b.dirY, b.dirZ], { kind: 'beam', launching: false, charging: false, left: totalLife - b.age });
          }

          b.impactAcc += dt;
          if (b.impactAcc >= 0.18) {
            b.impactAcc = 0;
            b.sweepTick++;
            if (onImpact) {
              onImpact([ix, heightAt(ix, iz), iz], {
                kind: 'beamSweep',
                scale: 0.78 * b.scale,
                heavy: false,
                small: true,
                firstHit: (b.sweepTick === 1 || b.sweepTick === 4 || b.sweepTick === 7),
                silent: (b.sweepTick % 2) === 1,
                radius: 2.2 * b.scale,
              });
            }
          }

          // Snappy rooster-tail splash collar pulses & hydraulic spray right at swept impact point
          b.collarAcc += dt;
          if (b.collarAcc >= 0.15) {
            b.collarAcc = 0;
            const gy = heightAt(ix, iz);
            spawnCollar(ix, gy + 0.03, iz, 0.25 * b.scale, 1.55 * b.scale, 0.22, 0.85 * b.scale, 0.22, 0);
            spawnCollar(ix, gy + 0.02, iz, 0.30 * b.scale, 1.95 * b.scale, 0.10, 0.28 * b.scale, 0.26, 1);
          }

          b.wakeAcc += dt * 78;
          while (b.wakeAcc >= 1) {
            b.wakeAcc -= 1;
            const spread = (rng() - 0.5) * 1.4;
            if (rng() < 0.44) {
              spawnSplash(
                ix + rx * spread * 0.5, iy + 0.15 + rng() * 0.5, iz + rz * spread * 0.5,
                -fx * 2.2 + rx * spread * 2.8, 3.2 + rng() * 3.8, -fz * 2.2 + rz * spread * 2.8,
                0.32 * b.scale, 0.78 * b.scale, 0.42 + rng() * 0.18, 1.15,
              );
            }
            const isBub = rng() < 0.30 ? 1 : 0;
            spawnDrop(
              ix + rx * (rng() - 0.5) * 0.85, iy + 0.10 + rng() * 0.45, iz + rz * (rng() - 0.5) * 0.85,
              -fx * (1.8 + rng() * 3.2) + rx * (rng() - 0.5) * 5.2,
              (isBub ? 1.8 : 3.6) + rng() * 4.4,
              -fz * (1.8 + rng() * 3.2) + rz * (rng() - 0.5) * 5.2,
              (isBub ? 0.072 : 0.062) * b.scale, 0.50 + rng() * 0.34, isBub,
            );
          }
        }
      }
    }

    // 3) Step 🌊 Towering Hokusai Tidal Wave Surges
    for (let i = tsunamis.length - 1; i >= 0; i--) {
      const w = tsunamis[i];
      w.age += dt;
      const totalLife = w.chargeTime + w.surgeDur + w.washDur;
      if (w.age >= totalLife) {
        tsunamis.splice(i, 1);
        continue;
      }

      const rx = w.fz, rz = -w.fx;
      if (w.age < w.chargeTime) {
        // Rising swell buildup ahead of Vivi
        const u = clamp(w.age / w.chargeTime, 0, 1);
        w.x = w.sx + w.fx * (0.45 * u);
        w.z = w.sz + w.fz * (0.45 * u);
        w.y = heightAt(w.x, w.z);
        w.curW = w.width * (0.48 + 0.32 * smoothstepJS(0, 1, u));
        w.curH = w.height * (0.14 + 0.50 * Math.pow(u, 1.35));
        w.curlAmt = 0.12 + 0.16 * u;
        w.crashU = 0;
        w.alphaGain = smoothstepJS(0.0, 0.25, u) * 0.94;

        w.wakeAcc += dt * 32;
        while (w.wakeAcc >= 1) {
          w.wakeAcc -= 1;
          const span = (rng() - 0.5) * w.curW * 0.72;
          spawnDrop(
            w.x + rx * span, w.y + 0.2 + rng() * w.curH * 0.7, w.z + rz * span,
            (rng() - 0.5) * 1.4, 1.6 + rng() * 2.2, (rng() - 0.5) * 1.4,
            0.065 * w.scale, 0.45 + rng() * 0.25, rng() < 0.42 ? 1 : 0,
          );
        }
        w.chargeFlyAcc += dt;
        if (w.chargeFlyAcc >= 0.26) {
          w.chargeFlyAcc = 0;
          if (onFly) onFly([w.x, w.y + 1.2, w.z], [w.fx, 0, w.fz], { kind: 'tsunami', charging: true });
        }
      } else if (w.age < w.chargeTime + w.surgeDur) {
        // Towering Hokusai Tidal Wave surging forward!
        const su = clamp((w.age - w.chargeTime) / w.surgeDur, 0, 1);
        const sEase = 1.0 - Math.pow(1.0 - su, 1.65);
        w.x = w.sx + w.fx * (0.45 + w.dist * sEase);
        w.z = w.sz + w.fz * (0.45 + w.dist * sEase);
        w.y = heightAt(w.x, w.z);
        w.curW = w.width * (0.80 + 0.24 * su);
        w.curH = w.height * (0.64 + 0.40 * Math.sin(su * Math.PI * 0.72));
        w.curlAmt = 0.28 + 0.72 * smoothstepJS(0.10, 0.95, su);
        w.crashU = 0;
        w.alphaGain = 0.98;

        if (!w.launched) {
          w.launched = true;
          if (onFly) onFly([w.x, w.y + 1.4, w.z], [w.fx, 0, w.fz], { kind: 'tsunami', launching: true, surging: true, left: totalLife - w.age });
        }
        w.surgeFlyAcc += dt;
        if (w.surgeFlyAcc >= 0.20) {
          w.surgeFlyAcc = 0;
          if (onFly) onFly([w.x, w.y + 1.4, w.z], [w.fx, 0, w.fz], { kind: 'tsunami', launching: false, surging: true, left: totalLife - w.age });
        }

        // Continuous crest foam splash cards & 3D droplets sprayed forward from curling lip
        w.wakeAcc += dt * 74;
        while (w.wakeAcc >= 1) {
          w.wakeAcc -= 1;
          const s = (rng() - 0.5) * 1.45;
          const wing = Math.max(0.15, 1.0 - s * s * 0.48);
          const wx = w.x + rx * (s * w.curW * 0.42) + w.fx * (0.9 * wing);
          const wy = w.y + w.curH * (0.55 + rng() * 0.38) * wing;
          const wz = w.z + rz * (s * w.curW * 0.42) + w.fz * (0.9 * wing);
          if (rng() < 0.45) {
            spawnSplash(wx, wy, wz, w.fx * 4.5 + rx * s * 2.2, 1.8 + rng() * 2.6, w.fz * 4.5 + rz * s * 2.2,
              0.42 * w.scale, 0.95 * w.scale, 0.48 + rng() * 0.20, 1.2);
          }
          const isBub = rng() < 0.34 ? 1 : 0;
          spawnDrop(wx, wy, wz,
            w.fx * (4.2 + rng() * 4.0) + rx * s * 2.6,
            (isBub ? 1.5 : 2.6) + rng() * 3.4,
            w.fz * (4.2 + rng() * 4.0) + rz * s * 2.6,
            (isBub ? 0.085 : 0.072) * w.scale, 0.65 + rng() * 0.42, isBub);
        }
      } else {
        // Crash Climax + Hard-Cut Voronoi foam wash dissipation
        const wu = clamp((w.age - w.chargeTime - w.surgeDur) / w.washDur, 0, 1);
        if (!w.crashed) {
          w.crashed = true;
          const crashX = w.x + w.fx * 1.35;
          const crashZ = w.z + w.fz * 1.35;
          const gy = heightAt(crashX, crashZ);
          explodeWater(crashX, gy + 0.15, crashZ, 1.28 * w.scale, true);
          if (onImpact) {
            onImpact([crashX, gy, crashZ], {
              kind: 'tsunami',
              heavy: true,
              scale: 1.20 * w.scale,
              radius: 5.0 * w.scale,
            });
          }
        }
        w.x += w.fx * 0.9 * dt;
        w.z += w.fz * 0.9 * dt;
        w.y = heightAt(w.x, w.z);
        w.curW = w.width * (1.02 + 0.16 * wu);
        w.curH = w.height * Math.max(0.25, 1.0 - wu * 0.72);
        w.curlAmt = 1.0;
        w.crashU = wu;
        w.alphaGain = 0.98 * (1.0 - smoothstepJS(0.65, 1.0, wu));
      }
    }

    // 4) Step legacy single orbs (if launched via low-level `launch`)
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      o.age += dt;
      o.spin += (o.heavy ? 5.2 : 7.5) * dt;
      if (o.phase === 'charge') {
        if (o.age >= o.chargeTime) {
          o.phase = 'fly';
          o.age = 0;
          if (onFly) onFly([o.x, o.y, o.z], [o.dx, o.dy, o.dz], { charging: false, launching: true, kind: o.kind });
        }
      } else {
        const t = clamp(o.age / o.flightTime, 0, 1);
        const arc = 4.0 * t * (1.0 - t) * o.arcHeight;
        o.x = lerp(o.sx, o.tx, t);
        o.y = lerp(o.sy, o.ty, t) + arc;
        o.z = lerp(o.sz, o.tz, t);
        const gy = heightAt(o.x, o.z);
        if (t >= 1 || o.y <= gy + 0.16) {
          explodeWater(o.x, Math.max(gy, o.y - 0.10), o.z, o.scale, o.heavy);
          if (onImpact) onImpact([o.x, gy, o.z], { heavy: o.heavy, kind: o.kind, scale: o.scale, radius: (o.heavy ? 4.4 : 2.6) * o.scale });
          orbs.splice(i, 1);
        }
      }
    }

    // 5) Step sigils
    for (let i = sigils.length - 1; i >= 0; i--) {
      const s = sigils[i];
      s.age += dt;
      s.spin += s.spinV * dt;
      if (s.age >= s.life) sigils.splice(i, 1);
    }

    // 6) Step FLIP metaball liquid splash cards
    for (let i = splashes.length - 1; i >= 0; i--) {
      const p = splashes[i];
      p.age += dt;
      if (p.age >= p.life) { splashes.splice(i, 1); continue; }
      const damp = Math.exp(-1.15 * dt);
      p.vx *= damp; p.vz *= damp;
      p.vy = p.vy * damp - 8.2 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.spin += p.spinV * dt;
      const gy = heightAt(p.x, p.z) + 0.12;
      if (p.y < gy) { p.y = gy; p.vy = Math.abs(p.vy) * 0.20; }
    }

    // 7) Step breaking-wave collars
    for (let i = collars.length - 1; i >= 0; i--) {
      const c = collars[i];
      c.age += dt;
      c.spin += c.spinV * dt;
      if (c.age >= c.life) collars.splice(i, 1);
    }

    // 8) Step flying droplets & bubbles
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.age += dt;
      if (d.age >= d.life) { drops.splice(i, 1); continue; }
      if (d.kind < 0.5) {
        d.vy -= 13.8 * dt;
        const damp = Math.exp(-0.55 * dt);
        d.vx *= damp; d.vz *= damp;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        const gy = heightAt(d.x, d.z) + 0.03;
        if (d.y < gy) {
          d.y = gy;
          if (!d.bounced) {
            d.bounced = true;
            d.vy = Math.abs(d.vy) * 0.28 + 0.65;
            d.vx *= 0.58; d.vz *= 0.58;
          } else {
            d.vy = 0; d.vx *= 0.7; d.vz *= 0.7;
          }
        }
      } else {
        const damp = Math.exp(-1.75 * dt);
        d.vx = d.vx * damp + Math.sin(shared.uT.value * 3.8 + d.seed * 19.0) * 0.75 * dt;
        d.vz = d.vz * damp + Math.cos(shared.uT.value * 3.3 + d.seed * 13.0) * 0.75 * dt;
        d.vy = d.vy * damp + 1.15 * dt;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      }
    }

    packOrbs();
    packCrescents();
    packBeams();
    packTsunamis();
    packSigils();
    packSplashes();
    packCollars();
    packDrops();
  }

  function packOrbs() {
    const n = orbs.length;
    coreLayer.mesh.visible = n > 0;
    coreLayer.geo.instanceCount = n;
    mantleLayer.mesh.visible = n > 0;
    mantleLayer.geo.instanceCount = n;
    if (n === 0) return;

    const cP = coreLayer.bufs.iPos, cD = coreLayer.bufs.iDir, cM = coreLayer.bufs.iMeta;
    const mP = mantleLayer.bufs.iPos, mD = mantleLayer.bufs.iDir, mM = mantleLayer.bufs.iMeta;
    for (let i = 0; i < n; i++) {
      const o = orbs[i], k = i * 4;
      const r = 0.44 * o.scale;
      cP[k] = o.x; cP[k + 1] = o.y; cP[k + 2] = o.z; cP[k + 3] = r;
      cD[k] = o.dx; cD[k + 1] = o.dy; cD[k + 2] = o.dz; cD[k + 3] = 1.0;
      cM[k] = o.age; cM[k + 1] = o.seed; cM[k + 2] = 1.24; cM[k + 3] = 1.0;

      mP[k] = o.x; mP[k + 1] = o.y; mP[k + 2] = o.z; mP[k + 3] = r * 1.14;
      mD[k] = o.dx; mD[k + 1] = o.dy; mD[k + 2] = o.dz; mD[k + 3] = 1.0;
      mM[k] = o.age; mM[k + 1] = o.seed; mM[k + 2] = o.spin; mM[k + 3] = 0.96;
    }
    coreLayer.attrs.iPos.needsUpdate = coreLayer.attrs.iDir.needsUpdate = coreLayer.attrs.iMeta.needsUpdate = true;
    mantleLayer.attrs.iPos.needsUpdate = mantleLayer.attrs.iDir.needsUpdate = mantleLayer.attrs.iMeta.needsUpdate = true;
  }

  function packCrescents() {
    let activeCount = 0;
    const pB = crescentLayer.bufs.iPos, dB = crescentLayer.bufs.iDir, mB = crescentLayer.bufs.iMeta;
    for (let i = 0; i < crescents.length; i++) {
      const c = crescents[i];
      if (c.age < 0) continue;
      const k = activeCount * 4;
      const u = clamp(c.age / c.life, 0, 1);
      pB[k] = c.x; pB[k + 1] = c.y; pB[k + 2] = c.z; pB[k + 3] = c.curR;
      dB[k] = c.dx; dB[k + 1] = c.dy; dB[k + 2] = c.dz; dB[k + 3] = c.rollRad;
      mB[k] = u; mB[k + 1] = c.seed; mB[k + 2] = c.arcScale; mB[k + 3] = c.alphaGain;
      activeCount++;
    }
    crescentLayer.mesh.visible = activeCount > 0;
    crescentLayer.geo.instanceCount = activeCount;
    if (activeCount > 0) {
      crescentLayer.attrs.iPos.needsUpdate = crescentLayer.attrs.iDir.needsUpdate = crescentLayer.attrs.iMeta.needsUpdate = true;
    }
  }

  function packBeams() {
    let activeCount = 0;
    const cS = beamCoreLayer.bufs.iStart, cE = beamCoreLayer.bufs.iEnd, cM = beamCoreLayer.bufs.iMeta;
    const hS = beamHelixLayer.bufs.iStart, hE = beamHelixLayer.bufs.iEnd, hM = beamHelixLayer.bufs.iMeta;

    for (let i = 0; i < beams.length; i++) {
      const b = beams[i];
      if (b.age < b.chargeTime) continue;
      const activeT = b.age - b.chargeTime;
      const cutU = activeT > b.sweepDur ? clamp((activeT - b.sweepDur) / b.cutoffDur, 0, 1) : 0;
      const rampIn = smoothstepJS(0.0, 0.08, activeT);
      const pulse = 1.0 + Math.sin(shared.uT.value * 24.0 + b.seed * 9.0) * 0.07;
      const rad = b.baseRadius * rampIn * pulse;
      const alpha = rampIn * (1.0 - smoothstepJS(0.75, 1.0, cutU));

      const k = activeCount * 4;
      cS[k] = b.nozX; cS[k + 1] = b.nozY; cS[k + 2] = b.nozZ; cS[k + 3] = rad;
      cE[k] = b.ix; cE[k + 1] = b.iy; cE[k + 2] = b.iz; cE[k + 3] = 1.0;
      cM[k] = activeT; cM[k + 1] = cutU; cM[k + 2] = b.seed; cM[k + 3] = alpha;

      hS[k] = b.nozX; hS[k + 1] = b.nozY; hS[k + 2] = b.nozZ; hS[k + 3] = rad;
      hE[k] = b.ix; hE[k + 1] = b.iy; hE[k + 2] = b.iz; hE[k + 3] = 1.0;
      hM[k] = activeT; hM[k + 1] = cutU; hM[k + 2] = b.seed; hM[k + 3] = alpha;
      activeCount++;
    }

    beamCoreLayer.mesh.visible = activeCount > 0;
    beamCoreLayer.geo.instanceCount = activeCount;
    beamHelixLayer.mesh.visible = activeCount > 0;
    beamHelixLayer.geo.instanceCount = activeCount;
    if (activeCount > 0) {
      beamCoreLayer.attrs.iStart.needsUpdate = beamCoreLayer.attrs.iEnd.needsUpdate = beamCoreLayer.attrs.iMeta.needsUpdate = true;
      beamHelixLayer.attrs.iStart.needsUpdate = beamHelixLayer.attrs.iEnd.needsUpdate = beamHelixLayer.attrs.iMeta.needsUpdate = true;
    }
  }

  function packTsunamis() {
    const n = tsunamis.length;
    tsunamiLayer.mesh.visible = n > 0;
    tsunamiLayer.geo.instanceCount = n;
    if (n === 0) return;

    const pB = tsunamiLayer.bufs.iPos, dB = tsunamiLayer.bufs.iDir, sB = tsunamiLayer.bufs.iState;
    for (let i = 0; i < n; i++) {
      const w = tsunamis[i], k = i * 4;
      const total = w.chargeTime + w.surgeDur + w.washDur;
      pB[k] = w.x; pB[k + 1] = w.y; pB[k + 2] = w.z; pB[k + 3] = w.curW;
      dB[k] = w.fx; dB[k + 1] = w.fz; dB[k + 2] = w.curH; dB[k + 3] = w.alphaGain;
      sB[k] = clamp(w.age / total, 0, 1); sB[k + 1] = w.curlAmt; sB[k + 2] = w.crashU; sB[k + 3] = w.seed;
    }
    tsunamiLayer.attrs.iPos.needsUpdate = tsunamiLayer.attrs.iDir.needsUpdate = tsunamiLayer.attrs.iState.needsUpdate = true;
  }

  function packSigils() {
    const n = sigils.length;
    sigilLayer.mesh.visible = n > 0;
    sigilLayer.geo.instanceCount = n;
    if (n === 0) return;

    const pB = sigilLayer.bufs.iPos, dB = sigilLayer.bufs.iDir, mB = sigilLayer.bufs.iMeta;
    for (let i = 0; i < n; i++) {
      const s = sigils[i];
      const u = clamp(s.age / s.life, 0, 1);
      const grow = smoothstepJS(0, 0.22, u);
      const fade = 1.0 - smoothstepJS(0.68, 1.0, u);
      const r = s.rMax * (0.28 + 0.72 * grow) * (1.0 + smoothstepJS(0.65, 1.0, u) * 0.26);
      const k = i * 4;
      pB[k] = s.x; pB[k + 1] = s.y; pB[k + 2] = s.z; pB[k + 3] = r;
      dB[k] = s.dx; dB[k + 1] = s.dy; dB[k + 2] = s.dz; dB[k + 3] = s.spin;
      mB[k] = u; mB[k + 1] = s.seed; mB[k + 2] = grow * fade * 0.90; mB[k + 3] = 0.5 + 0.5 * Math.sin(u * Math.PI * 3.0);
    }
    sigilLayer.attrs.iPos.needsUpdate = sigilLayer.attrs.iDir.needsUpdate = sigilLayer.attrs.iMeta.needsUpdate = true;
  }

  function packSplashes() {
    const n = splashes.length;
    splashLayer.mesh.visible = n > 0;
    splashLayer.geo.instanceCount = n;
    if (n === 0) return;

    const pB = splashLayer.bufs.iPos, mB = splashLayer.bufs.iMeta;
    for (let i = 0; i < n; i++) {
      const p = splashes[i];
      const u = clamp(p.age / p.life, 0, 1);
      const r = lerp(p.r0, p.r1, Math.pow(u, 0.52));
      const k = i * 4;
      pB[k] = p.x; pB[k + 1] = p.y; pB[k + 2] = p.z; pB[k + 3] = r;
      mB[k] = u; mB[k + 1] = p.aspect; mB[k + 2] = p.spin; mB[k + 3] = p.seed;
    }
    splashLayer.attrs.iPos.needsUpdate = splashLayer.attrs.iMeta.needsUpdate = true;
  }

  function packCollars() {
    const n = collars.length;
    collarLayer.mesh.visible = n > 0;
    collarLayer.geo.instanceCount = n;
    if (n === 0) return;

    const pB = collarLayer.bufs.iPos, sB = collarLayer.bufs.iState;
    for (let i = 0; i < n; i++) {
      const c = collars[i];
      const u = clamp(c.age / c.life, 0, 1);
      const easeOut = 1.0 - Math.pow(1.0 - u, 2.5);
      const r = lerp(c.r0, c.r1, easeOut);
      const h = lerp(c.h0, c.h1, Math.sin(Math.pow(u, 0.65) * Math.PI * 0.85));
      const k = i * 4;
      pB[k] = c.x; pB[k + 1] = c.y; pB[k + 2] = c.z; pB[k + 3] = r;
      sB[k] = u; sB[k + 1] = h; sB[k + 2] = c.spin; sB[k + 3] = c.kind + c.seed;
    }
    collarLayer.attrs.iPos.needsUpdate = collarLayer.attrs.iState.needsUpdate = true;
  }

  function packDrops() {
    const n = drops.length;
    dropLayer.mesh.visible = n > 0;
    dropLayer.geo.instanceCount = n;
    if (n === 0) return;

    const pB = dropLayer.bufs.iPos, vB = dropLayer.bufs.iVel, mB = dropLayer.bufs.iMeta;
    for (let i = 0; i < n; i++) {
      const d = drops[i];
      const u = clamp(d.age / d.life, 0, 1);
      const alpha = smoothstepJS(0, 0.10, u) * (1.0 - smoothstepJS(0.68, 1.0, u));
      const k = i * 4;
      pB[k] = d.x; pB[k + 1] = d.y; pB[k + 2] = d.z; pB[k + 3] = d.size * (d.kind > 0.5 ? (0.85 + 0.35 * u) : (1.0 - 0.30 * u));
      vB[k] = d.vx; vB[k + 1] = d.vy; vB[k + 2] = d.vz; vB[k + 3] = alpha;
      mB[k] = d.kind; mB[k + 1] = d.seed; mB[k + 2] = 0; mB[k + 3] = 0;
    }
    dropLayer.attrs.iPos.needsUpdate = dropLayer.attrs.iVel.needsUpdate = dropLayer.attrs.iMeta.needsUpdate = true;
  }

  function setFog({ colour, density } = {}) {
    if (colour) {
      if (colour.isColor) fogCol.copy(colour);
      else fogCol.setRGB(colour[0], colour[1], colour[2]);
    }
    if (density !== undefined) shared.uFogD.value = density;
  }

  function setDepth(depthTex, near = 0.15, far = 260, rw = 1024, rh = 1024) {
    if (depthTex) {
      shared.uDepthTex.value = depthTex;
      shared.uHasDepth.value = 1.0;
      shared.uCamNear.value = near;
      shared.uCamFar.value = far;
      shared.uRes.value.set(rw, rh);
    } else {
      shared.uHasDepth.value = 0.0;
    }
  }

  function setSceneCopy(sceneTex, rw = 1024, rh = 1024) {
    if (sceneTex) {
      shared.uSceneTex.value = sceneTex;
      shared.uHasScene.value = 1.0;
      shared.uRes.value.set(rw, rh);
    } else {
      shared.uHasScene.value = 0.0;
    }
  }

  function clear() {
    for (const o of orbs) {
      if (ribbons) {
        if (o.ribbonId) ribbons.end(o.ribbonId);
        if (o.mistRibbonId) ribbons.end(o.mistRibbonId);
      }
    }
    orbs.length = 0;
    crescents.length = 0;
    beams.length = 0;
    tsunamis.length = 0;
    sigils.length = 0;
    splashes.length = 0;
    collars.length = 0;
    drops.length = 0;
    queue.length = 0;
    comboBeat = 0;
    lastSlashAt = -1e9;
    for (const l of ALL_LAYERS) {
      l.mesh.visible = false;
      l.geo.instanceCount = 0;
    }
  }

  function warm(renderer) {
    if (!renderer) return;
    const tmpScene = new THREE.Scene();
    const tmpCam = new THREE.PerspectiveCamera(45, 1, 0.1, 20);
    tmpCam.position.set(0, 1, 4);
    const meshes = ALL_LAYERS.map((l) => l.mesh);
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
    quick: slash,
    slash,
    geyser: tsunami,
    tsunami,
    volley: beam,
    beam,
    launch,
    update,
    setFog,
    setDepth,
    setSceneCopy,
    clear,
    warm,
    isActive: () => (
      orbs.length > 0 || crescents.length > 0 || beams.length > 0 || tsunamis.length > 0
      || sigils.length > 0 || splashes.length > 0 || collars.length > 0 || drops.length > 0 || queue.length > 0
    ),
  };
}
