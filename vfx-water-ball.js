/* ==========================================================================
   vfx-water-ball.js  —  AAA Stylized 5-Technique Liquid Water / Hydro VFX Kit
   (💧 บอลน้ำยิงเร็ว · 🌊 ชาร์จน้ำพุยักษ์ · 💦 ยิงรัว 5 ลูก).

   Built specifically for CRYSTAL-CLEAR LIQUID WATER (Genshin Impact × Riot ×
   Unreal Engine SingleLayerWater × Studio Ghibli Ponyo — ZERO milky smoke!):
     1. True Screen-Space Liquid Refraction (`uSceneTex`) + Beer-Lambert Depth
        Absorption (thin edges stay crystal-clear glass bending the live world;
        thick interiors deepen into jewel emerald-teal & ocean sapphire).
     2. Hard-Cut Alpha-Clipped Scrolling Voronoi Liquid Erosion (crisp cel-cut
        liquid holes tearing off wave sheets & ribbons with thin white foam rims).
     3. Analytic 4-Lobe Pinching Metaball Liquid Splash Cards (replaces smoky
        Pyro billboards with glossy pinching FLIP-style liquid arcs & beads!).
     4. Cel-Glossy 2-Band Specular + Deep Ocean-Indigo Underside Contrast
        (water pops dramatically even over bright studio floors & green grass).
     5. Composes cleanly with `vfx-vat.js` (96-frame FLIP Liquid Crown + 5
        Wave Crescents + 16 Ballistic 3D Droplet Blobs), `vfx-parallax-decal.js`
        (Wet Mirror Puddle), `vfx-curl-particles.js`, `vfx-ribbon-trail.js`,
        `vfx-anticipation.js`, `vfx-camera-juice.js`, and `vfx-air-shear.js`.

   Public API:
     const water = createVfxWaterBall({ heightAt, fog, sunDir, seed, ribbons, onCast, onFly, onImpact });
     scene.add(water.object);
     water.quick(origin, target, opts)         // 💧 Quick Splash Water Ball
     water.geyser(origin, target, opts)        // 🌊 Charged Hydro Crown Sphere
     water.volley(origin, targets, opts)       // 💦 5-Orb Rapid Hydro Volley
     water.launch(origin, target, opts)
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
// 2D Voronoi cell distance for Genshin / Riot Hard-Cut Liquid Erosion holes!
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

// ============================================================================
// 3. AAA Water Shaders (ALL smoothstep calls strictly ascending!)
// ============================================================================

// ---- 3A. Crystal-Clear Refracting Wobbling Liquid Sphere Core (True SceneColor Refraction + Beer-Lambert Jewel Tint!)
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

  // Living surface-tension liquid wobble modes (organic sloshing water globe!)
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

  // Subtle flowing surface capillary ripple perturbing normal for living glass refraction!
  float lon = atan(vLocal.x, vLocal.z);
  float lat = asin(clamp(vLocal.y, -1.0, 1.0));
  float rip1 = fbm3(vec2(lon * 2.2 - uT * 2.6 + vSeed * 9.0, lat * 2.8 + uT * 1.4)) - 0.5;
  float rip2 = fbm3(vec2(lon * 3.4 + uT * 1.9 - vSeed * 5.0, lat * 3.8 - uT * 2.0)) - 0.5;
  vec3 rN = normalize(N + vec3(rip1 * 0.24, rip2 * 0.24, -rip1 * 0.16));

  float ndv = clamp(dot(rN, V), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.5);
  float ndl = dot(rN, L);

  // 1) True Screen-Space Glass-Water Refraction bending the world behind the water globe!
  vec3 viewN = normalize((viewMatrix * vec4(rN, 0.0)).xyz);
  vec3 bgRefr = sampleRefractScene(viewN.xy, 0.068 * (0.45 + 0.55 * (1.0 - ndv)));

  // 2) Beer-Lambert Optical Depth Absorption: thick center absorbs red -> jewel aquamarine-sapphire; thin rim stays crystal glass!
  float thickness = 0.35 + ndv * 0.85;
  vec3 absorption = exp(-thickness * vec3(2.85, 0.52, 0.24));
  vec3 refracted = bgRefr * absorption;

  // 3) Crisp 2-Step Anime Cel Value Contrast (deep ocean-indigo underside shadow + bright turquoise skylight!)
  vec3 deepOcean  = vec3(0.010, 0.14, 0.34);
  vec3 jewelTeal  = vec3(0.030, 0.58, 0.76);
  vec3 brightAqua = vec3(0.24,  0.90, 0.94);

  float celLight = smoothstep(-0.18, 0.26, ndl);
  float celRim   = smoothstep(0.45, 0.85, fres);
  vec3 waterBody = mix(deepOcean, jewelTeal, celLight);
  waterBody = mix(waterBody, brightAqua, smoothstep(0.42, 0.82, ndl) * 0.65);

  // Crystal-clear blend: background refracts visibly right through the liquid globe!
  float tintMix = clamp(0.28 + (1.0 - celLight) * 0.34 + fres * 0.28, 0.26, 0.78);
  vec3 col = mix(refracted, waterBody, tintMix);

  // Swirling subtle interior sunlit caustics + internal aqua refraction band at bottom crescent!
  float caust = pow(max(0.0, sin(lon * 3.0 - uT * 4.2 + rip1 * 5.0) * cos(lat * 4.0 + uT * 2.8) * 0.5 + 0.5), 3.5);
  float botRefr = smoothstep(-0.85, -0.15, -rN.y) * smoothstep(0.18, 0.65, ndv);
  col += vec3(0.10, 0.62, 0.74) * (caust * 0.38 + botRefr * 0.42);

  // 4) Razor-Sharp 2-Band Cel-Glossy Specular Crescent + Sky Rim + Deep Indigo Silhouette Outline!
  vec3 H = normalize(L + V);
  float ndh = max(dot(rN, H), 0.0);
  float celSpec1 = smoothstep(0.89, 0.935, ndh);
  float celSpec2 = smoothstep(0.955, 0.985, ndh);
  float pinGlint = pow(ndh, 140.0) * 1.40;

  // Crisp dark ocean-indigo silhouette outline makes the transparent water globe POP on bright floors!
  col = mix(col, vec3(0.008, 0.12, 0.30), celRim * (1.0 - celLight * 0.48) * 0.55);
  // Crisp thin white rim highlight on sunlit edge
  col = mix(col, vec3(0.96, 1.00, 1.00), celRim * celLight * 0.62);
  // Razor-sharp anime specular crescent + tiny HDR sparkle dot (>1.22 ONLY on pinpoint glint!)
  col = mix(col, vec3(0.96, 1.00, 1.00), celSpec1 * 0.88);
  col += vec3(1.24, 1.30, 1.32) * (celSpec2 * 0.35 + pinGlint);

  float alpha = uHasScene > 0.5 ? vAlpha : clamp((0.68 + fres * 0.28 + celSpec1 * 0.25) * vAlpha, 0.0, 0.96);
  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.42), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.22), alpha);
}`;

// ---- 3B. Hard-Cut Scrolling Voronoi Liquid Slipstream Mantle (Genshin / Riot Liquid Ribbon Shell!)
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
  float v = vUv.y; // 0 = front nose, 1 = trailing liquid whips
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  vec3 L = normalize(uSun);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.0);
  float ndl = dot(N, L) * 0.5 + 0.5;

  // Hard-Cut Scrolling Voronoi Liquid Erosion tearing crisp liquid ribbons & droplets off the flying orb!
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

// ---- 3C. fwidth-AA 8-Petal Water-Lily & Concentric Hydro Ripple Charge Sigil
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
  vUv = position.xy * 2.0; // -1..1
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
  float petalCurve = 0.32 + 0.44 * pow(p8, 0.65);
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

// ---- 3D. FLIP / Metaball Hard-Cut Liquid Splash Cards (REPLACES SMOKE BILLBOARDS COMPLETELY!)
//      Analytic 4-lobe pinching metaballs: glossy cel-refracting water arcs & breaking droplets!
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

  vUv = position.xy * 2.0; // -1..1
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

  // 4-Lobe Animated Pinching Metaball Liquid Field:
  // Starts as a cohesive curved anime splash arc -> stretches & pinches off into glossy liquid beads!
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

  // Subtle organic ripple warp on the metaball contour
  float wobble = (n2(vUv * 3.8 + vec2(vSeed * 13.0, -uT * 3.2)) - 0.5) * 0.16;
  float field = (f0 + f1 + f2 + f3) + wobble;

  // Hard-cut glossy liquid threshold (pinches cleanly into sparkling liquid pearls!)
  float thresh = 1.08 + vAge * 0.56;
  float margin = field - thresh;
  if (margin < 0.0) discard;

  float cutAA = smoothstep(0.0, 0.18, margin) * soft;
  if (cutAA <= 0.02) discard;

  // Analytic gradient of the metaball field -> true curved 3D liquid normal for glass refraction & cel specular!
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
  float fres = pow(1.0 - nz, 2.2);

  // Crystal-clear Screen-Space Refraction + Sunlit Tropical Beer-Lambert Tint!
  vec3 bgRefr = sampleRefractScene(n2d, 0.048);
  vec3 refracted = bgRefr * exp(-(0.22 + nz * 0.36) * vec3(1.85, 0.34, 0.16));

  // Sparkling sunlit aquamarine liquid shading w/ crisp ocean-teal rim!
  float celLight = smoothstep(-0.20, 0.28, ndl);
  vec3 waterTint = mix(vec3(0.022, 0.34, 0.54), vec3(0.14, 0.84, 0.92), celLight);
  vec3 col = mix(refracted, waterTint, 0.28 + (1.0 - celLight) * 0.24 + fres * 0.24);

  // Crisp ocean-teal rim + bright white anime specular crescent!
  float rimInk = 1.0 - smoothstep(0.04, 0.42, margin);
  float celSpec = smoothstep(0.84, 0.92, ndh);
  float pinGlint = pow(ndh, 100.0) * 1.28;
  col = mix(col, vec3(0.016, 0.26, 0.46), rimInk * 0.42);
  col = mix(col, vec3(0.96, 1.00, 1.00), clamp(celSpec * 0.92 + rimInk * celLight * 0.55, 0.0, 0.94));
  col += vec3(1.22, 1.28, 1.30) * pinGlint;

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.42), 0.0, 1.0);
  float outA = uHasScene > 0.5 ? cutAA : (cutAA * clamp(0.76 + celSpec * 0.20, 0.0, 0.94));
  gl_FragColor = vec4(mix(col, uFog, fg * 0.22), outA);
}`;

// ---- 3E. Hard-Cut Refracting 3D Breaking-Wave Splash Collar (Kind 0: Refracting Wave Crest, Kind 1: Hard-Cut Surf Lace)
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
  float fres = pow(1.0 - ndv, 2.2);
  float ndl = dot(N, L);
  float soft = depthFade(vViewZ, 0.36);

  // Seamless periodic circular coordinates + Hard-Cut Voronoi Liquid Holes!
  vec2 sUv = vec2(vUv.x * 8.0 + vSeed * 5.0, v * 3.2 - vAge * 3.6);
  float wDisp = fbm3(sUv * 0.85) - 0.5;
  float v1 = voro2(sUv + vec2(wDisp * 0.85, -wDisp * 0.65));
  float v2 = voro2(sUv * 1.9 + vec2(-vAge * 1.4, vAge * 2.4));

  float edgeEnv = smoothstep(0.04, 0.24, v) * (1.0 - smoothstep(0.84, 0.99, v));
  float lifeCut = smoothstep(0.0, 0.05, vAge) * (1.0 - smoothstep(0.38, 0.98, vAge));

  if (vKind < 0.5) {
    // ---- MODE 0: Hard-Cut Refracting Breaking-Wave Crest w/ Deep Ocean Shadow & Crisp White Foam Lip!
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
    // ---- MODE 1: Low-Skimming Hard-Cut Seafoam Surf Lace (crisp breaking ocean foam bubbles, ZERO muddy fog!)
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

// ---- 3F. Velocity-Stretched Jewel Teardrop Water Droplets (kind 0) & Glossy Iridescent Bubbles (kind 1)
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
  vUv = position.xy * 2.0; // -1..1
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
    // High-contrast glossy jewel-sapphire & turquoise anime water teardrop (pops even on bright white floor!)
    float cut = 1.0 - smoothstep(0.82, 0.98, r);
    float rimInk = smoothstep(0.60, 0.88, r);
    float botShade = smoothstep(-0.75, 0.55, vUv.y);
    float spec = 1.0 - smoothstep(0.0, 0.30, length(vUv - vec2(-0.24, 0.28)));
    vec3 col = mix(vec3(0.012, 0.24, 0.46), vec3(0.14, 0.84, 0.92), botShade);
    col = mix(col, vec3(0.010, 0.16, 0.36), rimInk * 0.65);
    col = mix(col, vec3(0.98, 1.00, 1.00), spec * 0.92);
    col += vec3(1.24, 1.30, 1.34) * pow(spec, 3.0) * 0.45;
    float alpha = clamp(cut * vAlpha * 0.95, 0.0, 0.96);
    if (alpha <= 0.02) discard;
    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.42), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFog, fg * 0.20), alpha);
  } else {
    // Crisp iridescent translucent bubble w/ dark-teal contrast rim + twin sunlight pearls!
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

  // ==========================================================================
  // 5. Simulation Lists & Spawners
  // ==========================================================================
  const orbs = [];
  const sigils = [];
  const splashes = [];
  const collars = [];
  const drops = [];
  const queue = [];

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
      kind, // 0 = droplet (ballistic + splash bounce), 1 = floating iridescent bubble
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
    sigils.push({
      x, y, z, dx, dy, dz,
      rMax,
      age: 0, life,
      spin: rng() * TAU,
      spinV: 1.55,
      seed: rng(),
    });
  }

  function explodeWater(ix, iy, iz, scale, heavy) {
    const gy = heightAt(ix, iz);
    const y0 = Math.max(iy, gy + 0.05);

    // 1) Crisp Hard-Cut Refracting Breaking-Wave Crown + Low Surf Lace!
    spawnCollar(ix, gy + 0.03, iz, 0.40 * scale, (heavy ? 5.2 : 3.1) * scale, 0.30 * scale, (heavy ? 1.55 : 0.90) * scale, heavy ? 0.78 : 0.56, 0);
    spawnCollar(ix, gy + 0.02, iz, 0.50 * scale, (heavy ? 6.0 : 3.6) * scale, 0.16 * scale, (heavy ? 0.58 : 0.36) * scale, heavy ? 0.92 : 0.66, 1);

    // 2) FLIP-Style Hard-Cut Metaball Liquid Splash Arcs bursting radially (ZERO smoke clouds!)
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

    // 3) Crisp jewel-sapphire/turquoise arcing teardrop droplets (kind 0)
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

    // 4) Glossy floating iridescent bubbles rising gently from the splash (kind 1)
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

  function quick(origin, target, { scale = 1.0 } = {}) {
    return launch(origin, target, {
      scale: 0.96 * scale,
      speed: 20.5,
      arcHeight: 0.58 * scale,
      chargeTime: 0.20,
      heavy: false,
      kind: 'quick',
    });
  }

  function geyser(origin, target, { scale = 1.0 } = {}) {
    return launch(origin, target, {
      scale: 1.52 * scale,
      speed: 16.5,
      arcHeight: 1.15 * scale,
      chargeTime: 0.88,
      heavy: true,
      kind: 'geyser',
    });
  }

  function volley(origin, targets, { scale = 1.0, stagger = 0.095 } = {}) {
    const list = Array.isArray(targets) && targets.length ? targets : [[origin[0], origin[1], origin[2] - 10]];
    for (let i = 0; i < list.length; i++) {
      const fanOff = (i - (list.length - 1) * 0.5) * 0.22;
      const o = [origin[0] + fanOff * 0.5, origin[1] + Math.abs(fanOff) * 0.14, origin[2]];
      queue.push({
        delay: i * stagger,
        origin: o,
        target: list[i],
        opts: {
          scale: 0.82 * scale,
          speed: 21.5 + (i % 2) * 1.4,
          arcHeight: (0.65 + (i % 3) * 0.24) * scale,
          chargeTime: 0.14,
          heavy: false,
          kind: 'volley',
        },
      });
    }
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

    // 1) Process queued volley shots
    for (let i = queue.length - 1; i >= 0; i--) {
      queue[i].delay -= dt;
      if (queue[i].delay <= 0) {
        const q = queue[i];
        queue.splice(i, 1);
        launch(q.origin, q.target, q.opts);
      }
    }

    // 2) Step active water orbs
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      o.age += dt;
      o.spin += (o.heavy ? 5.2 : 7.5) * dt;

      if (o.phase === 'charge') {
        const u = clamp(o.age / Math.max(0.01, o.chargeTime), 0, 1);
        const recoil = o.heavy ? Math.pow(smoothstepJS(0.70, 1.0, u), 1.6) * 0.34 : 0;
        const bob = Math.sin(o.age * 9.0 + o.seed * 6.0) * 0.04;
        o.x = o.sx - o.dx * recoil;
        o.y = o.sy - o.dy * recoil + bob;
        o.z = o.sz - o.dz * recoil;

        // Swirl crisp droplets & bubbles inward around charging sphere
        o.wakeAcc += dt * (o.heavy ? 24 : 10);
        while (o.wakeAcc >= 1) {
          o.wakeAcc -= 1;
          const a = rng() * TAU;
          const r = (o.heavy ? 1.45 : 0.72) * o.scale;
          const isBub = rng() < 0.42 ? 1 : 0;
          spawnDrop(
            o.x + Math.cos(a) * r,
            o.y + (rng() - 0.5) * r * 0.8,
            o.z + Math.sin(a) * r,
            -Math.cos(a) * 2.2 - Math.sin(a) * 1.4,
            isBub ? 0.9 : (rng() - 0.3) * 1.2,
            -Math.sin(a) * 2.2 + Math.cos(a) * 1.4,
            (isBub ? 0.075 : 0.058) * o.scale,
            0.42 + rng() * 0.25,
            isBub,
          );
        }

        if (o.heavy) {
          o.flyCbAcc += dt;
          if (o.flyCbAcc >= 0.28) {
            o.flyCbAcc = 0;
            if (onFly) onFly([o.x, o.y, o.z], [o.dx, o.dy, o.dz], { charging: true, kind: o.kind });
          }
        }

        if (o.age >= o.chargeTime) {
          o.phase = 'fly';
          o.age = 0;
          o.flyCbAcc = 0;
          o.wakeAcc = 0;
          if (ribbons) {
            o.ribbonId = ribbons.begin({
              palette: 'water',
              width: (o.heavy ? 0.58 : 0.34) * o.scale,
              life: o.heavy ? 0.54 : 0.36,
              minStep: 0.14,
            });
            o.mistRibbonId = ribbons.begin({
              palette: 'waterMist',
              width: (o.heavy ? 0.88 : 0.50) * o.scale,
              life: o.heavy ? 0.64 : 0.44,
              minStep: 0.18,
              expand: 1.35,
            });
            ribbons.push(o.ribbonId, [o.x, o.y, o.z]);
            ribbons.push(o.mistRibbonId, [o.x, o.y, o.z]);
          }
          if (onFly) onFly([o.x, o.y, o.z], [o.dx, o.dy, o.dz], { charging: false, launching: true, kind: o.kind });
        }
      } else {
        const t = clamp(o.age / o.flightTime, 0, 1);
        const prevX = o.x, prevY = o.y, prevZ = o.z;
        const arc = 4.0 * t * (1.0 - t) * o.arcHeight;
        o.x = lerp(o.sx, o.tx, t);
        o.y = lerp(o.sy, o.ty, t) + arc;
        o.z = lerp(o.sz, o.tz, t);

        const vx = o.x - prevX, vy = o.y - prevY, vz = o.z - prevZ;
        const vl = Math.hypot(vx, vy, vz);
        if (vl > 1e-4) { o.dx = vx / vl; o.dy = vy / vl; o.dz = vz / vl; }

        if (ribbons) {
          if (o.ribbonId) ribbons.push(o.ribbonId, [o.x, o.y, o.z]);
          if (o.mistRibbonId) ribbons.push(o.mistRibbonId, [o.x, o.y, o.z]);
        }

        // Crisp pinching metaball liquid beads & flying droplets trailing behind orb (ZERO smoke!)
        o.wakeAcc += dt * (o.heavy ? 32 : 20);
        while (o.wakeAcc >= 1) {
          o.wakeAcc -= 1;
          if (rng() < 0.45) {
            const jit = 0.22 * o.scale;
            spawnSplash(
              o.x - o.dx * 0.38 * o.scale + (rng() - 0.5) * jit,
              o.y - o.dy * 0.38 * o.scale + (rng() - 0.5) * jit,
              o.z - o.dz * 0.38 * o.scale + (rng() - 0.5) * jit,
              -o.dx * 1.6 + (rng() - 0.5) * 1.6,
              0.45 + rng() * 1.15,
              -o.dz * 1.6 + (rng() - 0.5) * 1.6,
              (o.heavy ? 0.38 : 0.24) * o.scale,
              (o.heavy ? 0.72 : 0.46) * o.scale,
              o.heavy ? 0.44 : 0.34,
              1.1 + rng() * 0.4,
            );
          }
          const isBub = rng() < 0.34 ? 1 : 0;
          spawnDrop(
            o.x + (rng() - 0.5) * 0.42 * o.scale,
            o.y + (rng() - 0.5) * 0.42 * o.scale,
            o.z + (rng() - 0.5) * 0.42 * o.scale,
            -o.dx * (1.2 + rng() * 2.2) + (rng() - 0.5) * 2.2,
            (isBub ? 0.65 : 1.1) + rng() * 1.4,
            -o.dz * (1.2 + rng() * 2.2) + (rng() - 0.5) * 2.2,
            (isBub ? 0.068 : 0.056) * o.scale,
            isBub ? (0.75 + rng() * 0.55) : (0.45 + rng() * 0.32),
            isBub,
          );
        }

        o.flyCbAcc += dt;
        if (o.flyCbAcc >= 0.14) {
          o.flyCbAcc = 0;
          if (onFly) onFly([o.x, o.y, o.z], [o.dx, o.dy, o.dz], { charging: false, launching: false, kind: o.kind });
        }

        const gy = heightAt(o.x, o.z);
        if (t >= 1 || o.y <= gy + 0.16) {
          const iy = Math.max(gy, o.y - 0.10);
          if (ribbons) {
            if (o.ribbonId) ribbons.end(o.ribbonId);
            if (o.mistRibbonId) ribbons.end(o.mistRibbonId);
          }
          explodeWater(o.x, iy, o.z, o.scale, o.heavy);
          if (onImpact) {
            onImpact([o.x, gy, o.z], {
              heavy: o.heavy,
              kind: o.kind,
              scale: o.scale,
              radius: (o.heavy ? 4.4 : 2.6) * o.scale,
            });
          }
          orbs.splice(i, 1);
        }
      }
    }

    // 3) Step sigils
    for (let i = sigils.length - 1; i >= 0; i--) {
      const s = sigils[i];
      s.age += dt;
      s.spin += s.spinV * dt;
      if (s.age >= s.life) sigils.splice(i, 1);
    }

    // 4) Step FLIP metaball liquid splash cards (ballistic arc w/ gravity!)
    for (let i = splashes.length - 1; i >= 0; i--) {
      const p = splashes[i];
      p.age += dt;
      if (p.age >= p.life) { splashes.splice(i, 1); continue; }
      const damp = Math.exp(-1.15 * dt);
      p.vx *= damp;
      p.vz *= damp;
      p.vy = p.vy * damp - 8.2 * dt; // true liquid gravity pull!
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.spin += p.spinV * dt;
      const gy = heightAt(p.x, p.z) + 0.12;
      if (p.y < gy) { p.y = gy; p.vy = Math.abs(p.vy) * 0.20; }
    }

    // 5) Step breaking-wave collars
    for (let i = collars.length - 1; i >= 0; i--) {
      const c = collars[i];
      c.age += dt;
      c.spin += c.spinV * dt;
      if (c.age >= c.life) collars.splice(i, 1);
    }

    // 6) Step flying droplets & floating bubbles
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.age += dt;
      if (d.age >= d.life) { drops.splice(i, 1); continue; }
      if (d.kind < 0.5) {
        d.vy -= 13.8 * dt;
        const damp = Math.exp(-0.55 * dt);
        d.vx *= damp;
        d.vz *= damp;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        const gy = heightAt(d.x, d.z) + 0.03;
        if (d.y < gy) {
          d.y = gy;
          if (!d.bounced) {
            d.bounced = true;
            d.vy = Math.abs(d.vy) * 0.28 + 0.65;
            d.vx *= 0.58;
            d.vz *= 0.58;
          } else {
            d.vy = 0;
            d.vx *= 0.7;
            d.vz *= 0.7;
          }
        }
      } else {
        const damp = Math.exp(-1.75 * dt);
        d.vx = d.vx * damp + Math.sin(shared.uT.value * 3.8 + d.seed * 19.0) * 0.75 * dt;
        d.vz = d.vz * damp + Math.cos(shared.uT.value * 3.3 + d.seed * 13.0) * 0.75 * dt;
        d.vy = d.vy * damp + 1.15 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
      }
    }

    packOrbs();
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
      const o = orbs[i];
      const k = i * 4;
      let r = 0.44 * o.scale;
      let chargeF = 1.0;
      let stretch = 1.24;
      let mantleAlpha = 0.96;
      if (o.phase === 'charge') {
        const u = clamp(o.age / Math.max(0.01, o.chargeTime), 0, 1);
        const swell = Math.pow(smoothstepJS(0, 0.86, u), 0.72);
        const pinch = o.heavy ? 1.0 - smoothstepJS(0.84, 1.0, u) * 0.24 : 1.0;
        r = (0.14 + 0.38 * swell) * o.scale * pinch;
        chargeF = u;
        stretch = 1.0 - (1.0 - pinch) * 0.35;
        mantleAlpha = smoothstepJS(0.35, 0.95, u) * 0.55;
      }
      cP[k] = o.x; cP[k + 1] = o.y; cP[k + 2] = o.z; cP[k + 3] = r;
      cD[k] = o.dx; cD[k + 1] = o.dy; cD[k + 2] = o.dz; cD[k + 3] = chargeF;
      cM[k] = o.age; cM[k + 1] = o.seed; cM[k + 2] = stretch; cM[k + 3] = 1.0;

      mP[k] = o.x; mP[k + 1] = o.y; mP[k + 2] = o.z; mP[k + 3] = r * 1.14;
      mD[k] = o.dx; mD[k + 1] = o.dy; mD[k + 2] = o.dz; mD[k + 3] = chargeF;
      mM[k] = o.age; mM[k + 1] = o.seed; mM[k + 2] = o.spin; mM[k + 3] = mantleAlpha;
    }
    coreLayer.attrs.iPos.needsUpdate = true;
    coreLayer.attrs.iDir.needsUpdate = true;
    coreLayer.attrs.iMeta.needsUpdate = true;
    mantleLayer.attrs.iPos.needsUpdate = true;
    mantleLayer.attrs.iDir.needsUpdate = true;
    mantleLayer.attrs.iMeta.needsUpdate = true;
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
    sigilLayer.attrs.iPos.needsUpdate = true;
    sigilLayer.attrs.iDir.needsUpdate = true;
    sigilLayer.attrs.iMeta.needsUpdate = true;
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
    splashLayer.attrs.iPos.needsUpdate = true;
    splashLayer.attrs.iMeta.needsUpdate = true;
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
    collarLayer.attrs.iPos.needsUpdate = true;
    collarLayer.attrs.iState.needsUpdate = true;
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
    dropLayer.attrs.iPos.needsUpdate = true;
    dropLayer.attrs.iVel.needsUpdate = true;
    dropLayer.attrs.iMeta.needsUpdate = true;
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
    sigils.length = 0;
    splashes.length = 0;
    collars.length = 0;
    drops.length = 0;
    queue.length = 0;
    for (const l of [coreLayer, mantleLayer, sigilLayer, splashLayer, collarLayer, dropLayer]) {
      l.mesh.visible = false;
      l.geo.instanceCount = 0;
    }
  }

  function warm(renderer) {
    if (!renderer) return;
    const tmpScene = new THREE.Scene();
    const tmpCam = new THREE.PerspectiveCamera(45, 1, 0.1, 20);
    tmpCam.position.set(0, 1, 4);
    const meshes = [coreLayer.mesh, mantleLayer.mesh, sigilLayer.mesh, splashLayer.mesh, collarLayer.mesh, dropLayer.mesh];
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
    quick,
    geyser,
    volley,
    launch,
    update,
    setFog,
    setDepth,
    setSceneCopy,
    clear,
    warm,
    isActive: () => orbs.length > 0 || sigils.length > 0 || splashes.length > 0 || collars.length > 0 || drops.length > 0 || queue.length > 0,
  };
}
