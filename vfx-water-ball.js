/* ==========================================================================
   vfx-water-ball.js  —  Modular 3D Anime–UE5 Isekai Water / Hydro VFX Kit
   (💧 บอลน้ำยิงเร็ว · 🌊 ชาร์จน้ำพุยักษ์ · 💦 ยิงรัว 5 ลูก).

   One job: render an AAA Studio Ghibli / Genshin Hydro / UE5 Niagara-grade 3D
   water projectile, 8-petal water-lily & concentric ripple charge sigil,
   wobbling translucent turquoise-aqua liquid core with sunlit Voronoi caustics,
   swept seafoam slipstream mantle, 6-Way Lit Pyro sea-spray mist + DepthFade,
   curved 3D breaking-wave splash collars, and arcing droplets + iridescent
   bubbles — composing cleanly with `vfx-vat.js` (96-frame 3D Water Geyser &
   Splash Crown), `vfx-parallax-decal.js` (5-Layer Tropical Caustic Lagoon Pool),
   `vfx-curl-particles.js`, `vfx-ribbon-trail.js`, `vfx-anticipation.js`,
   `vfx-camera-juice.js`, and `vfx-air-shear.js`.

   Public API:
     const water = createVfxWaterBall({ heightAt, fog, sunDir, seed, ribbons, onCast, onFly, onImpact });
     scene.add(water.object);
     water.quick(origin, target, opts)         // 💧 Quick Splash Water Ball
     water.geyser(origin, target, opts)        // 🌊 Charged Hydro Geyser Sphere
     water.volley(origin, targets, opts)       // 💦 5-Orb Rapid Hydro Volley
     water.launch(origin, target, opts)        // Low-level single water ball
     water.update(dt, camera)
     water.setFog({ colour, density })
     water.setDepth(depthTex, near, far, rw, rh)
     water.clear()
     water.warm(renderer)
     water.isActive()
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32 } from './stylized-nature.js';
import { loadPyroFlipbook, PYRO_FLIPBOOK_GLSL } from './vfx-pyro-flipbook.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;

const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpV3 = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();

// ============================================================================
// 1. Shared GLSL Noise, Voronoi Caustics, Soft Depth & Ghibli Hydro Palette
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
// Animated Voronoi sunlit water caustic web (bright sharp ridges along cell seams!)
float causticWeb(vec2 p, float t) {
  vec2 g = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y));
      vec2 r = h22(g + o);
      r = 0.5 + 0.42 * sin(t * 2.2 + 6.2831 * r);
      vec2 diff = o + r - f;
      float d = dot(diff, diff);
      if (d < d1) { d2 = d1; d1 = d; }
      else if (d < d2) { d2 = d; }
    }
  }
  float edge = sqrt(max(0.0, d2)) - sqrt(max(0.0, d1));
  return 1.0 - smoothstep(0.02, 0.24, edge);
}
// Ghibli / Genshin Hydro Turquoise-Aqua + Crisp White Seafoam ramp (distinct from frosty Ice!)
vec3 waterRamp(float t) {
  vec3 deepTeal = vec3(0.014, 0.20, 0.30);
  vec3 lagoon   = vec3(0.045, 0.54, 0.66);
  vec3 aqua     = vec3(0.18,  0.84, 0.88);
  vec3 foam     = vec3(0.92,  0.99, 1.00);
  vec3 glint    = vec3(1.38,  1.44, 1.46); // selective HDR caustic glint ONLY!
  vec3 c = mix(deepTeal, lagoon, smoothstep(0.06, 0.34, t));
  c = mix(c, aqua,  smoothstep(0.30, 0.64, t));
  c = mix(c, foam,  smoothstep(0.62, 0.86, t));
  return mix(c, glint, smoothstep(0.86, 0.99, t));
}
`;

const SOFT_DEPTH_GLSL = /* glsl */`
uniform sampler2D uDepthTex;
uniform float uHasDepth, uCamNear, uCamFar;
uniform vec2 uRes;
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

/** Swept aerodynamic teardrop water-foam slipstream mantle oriented along +Z. */
function buildWaterMantleGeo(segU = 36, segV = 22) {
  const pos = [], nor = [], uv = [], idx = [];
  const cols = segU + 1;
  for (let j = 0; j <= segV; j++) {
    const v = j / segV; // 0 = nose apex, 1 = streaming splash tail tip
    const r = v < 0.36
      ? Math.sin((v / 0.36) * Math.PI * 0.5) * 1.18
      : Math.pow(Math.max(0, 1.0 - (v - 0.36) / 0.64), 0.78) * 1.18;
    const z = v < 0.36
      ? Math.cos((v / 0.36) * Math.PI * 0.5) * 1.06
      : -Math.pow((v - 0.36) / 0.64, 1.06) * 2.75;
    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const a = u * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca * r, sa * r, z);
      const nx = ca, ny = sa, nz = v < 0.36 ? 0.52 * (1 - v / 0.36) : -0.18;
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
    [0.24, 0.02, 0.00],
    [0.42, 0.14, 0.16],
    [0.60, 0.42, 0.34],
    [0.78, 0.78, 0.54],
    [0.92, 1.00, 0.74],
    [1.04, 0.90, 0.90],
    [1.10, 0.46, 1.00],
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
// 3. Shaders (ALL smoothstep calls strictly ascending!)
// ============================================================================

// ---- 3A. Translucent Wobbling Liquid Sphere Core w/ Sunlit Voronoi Caustics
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

  // Surface-tension liquid wobble modes (organic sloshing water orb, never stiff!)
  float ph = uT * 7.8 + iMeta.y * 23.0;
  float w1 = sin(position.x * 3.4 + ph) * cos(position.y * 3.1 - ph * 0.85);
  float w2 = sin(position.z * 4.2 - ph * 1.15) * 0.55 + cos((position.x + position.y) * 5.0 + ph * 0.9) * 0.45;
  float wobble = 1.0 + (w1 * 0.095 + w2 * 0.055) * (0.65 + 0.35 * iDir.w);

  // Velocity squash-and-stretch (elongates slightly along flight path!)
  float st = max(0.72, iMeta.z);
  float invSq = 1.0 / sqrt(st);
  vec3 lp = position * wobble;
  vec3 stretched = vec3(lp.x * invSq, lp.y * invSq, lp.z * st);
  vec3 wp = iPos.xyz + (right * stretched.x + up * stretched.y + fwd * stretched.z) * iPos.w;

  vec3 ln = normalize(vec3(normal.x * st, normal.y * st, normal.z * invSq) + vec3(w1, w2, -w1) * 0.16);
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

void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  vec3 L = normalize(uSun);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.25);

  // Spherical UV for swirling liquid caustics & surface-tension foam bands
  float lon = atan(vLocal.x, vLocal.z);
  float lat = asin(clamp(vLocal.y, -1.0, 1.0));
  vec2 cUv1 = vec2(lon * 1.45 - uT * 1.35 + vSeed * 9.0, lat * 2.1 + uT * 0.85);
  vec2 cUv2 = vec2(lon * 2.35 + uT * 0.95 - vSeed * 5.0, lat * 2.9 - uT * 1.25);

  float caustA = causticWeb(cUv1, uT * 0.85 + vSeed * 6.0);
  float caustB = causticWeb(cUv2, uT * 1.10 + vSeed * 11.0);
  float caust = clamp(caustA * 0.68 + caustB * 0.48, 0.0, 1.0);

  // Anime Ghibli hydro depth shading: deep sea-teal heart -> vibrant turquoise body -> sunlit aquamarine rim
  float sunLit = dot(N, L) * 0.5 + 0.5;
  float backlit = pow(clamp(dot(-V, L), 0.0, 1.0), 2.5) * 0.45 + (1.0 - ndv) * 0.35;
  vec3 H = normalize(L + V);
  float spec = pow(max(0.0, dot(N, H)), 42.0);
  float specBroad = pow(max(0.0, dot(N, H)), 10.0);

  // Swirling white seafoam ribbons hugging the orb waist
  float foamNoise = fbm3(vec2(lon * 2.6 + uT * 2.4 + vSeed * 13.0, lat * 3.4 - uT * 1.6));
  float foamBand = smoothstep(0.56, 0.80, foamNoise + fres * 0.28) * smoothstep(0.12, 0.85, fres);

  float tone = clamp(0.16 + sunLit * 0.32 + backlit * 0.28 + caust * 0.28 + fres * 0.30, 0.0, 0.96);
  vec3 col = waterRamp(tone);
  // Crisp sunlit seafoam lace + sparkling HDR specular highlight (selective bloom > 1.18 ONLY on glint!)
  col = mix(col, vec3(0.95, 0.995, 1.0), clamp(foamBand * 0.82 + specBroad * 0.28, 0.0, 0.92));
  col += vec3(0.75, 1.18, 1.22) * caust * (0.28 + 0.42 * vCharge);
  col += vec3(1.42, 1.48, 1.50) * spec * 0.92;

  // Translucent glass-water alpha: clear enough to feel liquid, rich enough to read cleanly in bright daylight!
  float alpha = clamp((0.64 + fres * 0.32 + foamBand * 0.22 + spec * 0.30) * vAlpha, 0.0, 0.95);
  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.45), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.26), alpha);
}`;

// ---- 3B. Swept Liquid Seafoam Slipstream Mantle (Hugging Flying Water Orb)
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

  // Flowing spiral liquid flutter along the trailing skirt
  float ang = uv.x * 6.2831853;
  float ripple = sin(ang * 4.0 - uT * 10.5 + uv.y * 6.0 + iMeta.y * 17.0) * 0.08 * smoothstep(0.20, 0.95, uv.y);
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

void main() {
  float v = vUv.y; // 0 = front nose, 1 = trailing splash tail
  float ang = vUv.x * 6.2831853;
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 1.65);

  // Seamless spiraling water curtains & white seafoam ribbons streaming backward
  vec2 p = vec2(cos(ang + v * 2.2), sin(ang + v * 2.2)) * 2.2 + vec2(v * 3.2 - uT * 5.2, vSeed * 14.0);
  float w1 = fbm3(p);
  float w2 = fbm3(p * 1.85 + vec2(w1 * 1.25, -w1 * 0.95));
  float streaks = smoothstep(0.28 + v * 0.34, 0.72 + v * 0.14, w1 * 0.56 + w2 * 0.44);

  float noseFade = smoothstep(0.06, 0.24, v);
  float tailFade = 1.0 - smoothstep(0.55, 0.98, v);
  float alpha = clamp(streaks * noseFade * tailFade * (0.48 + 0.52 * fres) * vAlpha * 0.78, 0.0, 0.80);
  if (alpha <= 0.014) discard;

  float foamEdge = smoothstep(0.54, 0.84, w2 + fres * 0.30);
  vec3 col = mix(vec3(0.05, 0.62, 0.76), vec3(0.32, 0.92, 0.95), smoothstep(0.20, 0.75, w1));
  col = mix(col, vec3(0.96, 1.0, 1.0), foamEdge * 0.85);
  col += vec3(0.35, 0.55, 0.58) * fres * foamEdge;

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.48), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.30), alpha);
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

  // Outer twin hydro rings + counter-rotating 8-petal water-lily mandala!
  float ringOuter = aaLine(r - 0.88, 0.016) + aaLine(r - 0.80, 0.010) * 0.72;
  float ringMid   = aaLine(r - 0.56, 0.012) * 0.85;
  float ringInner = aaLine(r - 0.30, 0.010) * 0.75;

  // Flowing wave ripple modulated around the outer border
  float waveRing = aaLine(r - (0.70 + 0.055 * sin(ang * 8.0 + uT * 3.2)), 0.011) * 0.90;

  // 8 sculpted lotus/water-drop petals!
  float p8 = abs(cos(ang * 4.0 - uT * 0.9));
  float petalCurve = 0.32 + 0.44 * pow(p8, 0.65);
  float petalLine = aaLine(r - petalCurve, 0.012) * smoothstep(0.24, 0.36, r);
  float petalFill = (1.0 - smoothstep(petalCurve - 0.04, petalCurve + 0.02, r)) * smoothstep(0.28, 0.52, r) * 0.22;

  // Expanding concentric water ripple pulse (inward during charge, outward on burst!)
  float rip1 = fract(r * 2.2 + uT * 1.45);
  float ripRing = exp(-pow((rip1 - 0.5) * 12.0, 2.0)) * smoothstep(0.14, 0.35, r) * (1.0 - smoothstep(0.75, 0.98, r)) * 0.34;

  // 8 sparkling dewdrop dots on the outer ring
  float segAng = mod(ang + 3.14159265 + 0.392699, 0.785398) - 0.392699;
  vec2 dotP = vec2(r - 0.84, segAng * 0.84);
  float dots = 1.0 - smoothstep(0.018, 0.036, length(dotP));

  float lineMask = clamp(ringOuter + ringMid + ringInner + waveRing + petalLine + dots * 1.15, 0.0, 1.4);
  float softGlow = (petalFill + ripRing) + exp(-r * r * 7.5) * 0.26 * (0.65 + 0.35 * vPulse);
  float mask = clamp(lineMask * 0.92 + softGlow, 0.0, 1.0);
  float alpha = mask * vAlpha * (1.0 - smoothstep(0.92, 1.02, r));
  if (alpha <= 0.012) discard;

  vec3 col = mix(vec3(0.06, 0.72, 0.82), vec3(0.54, 0.98, 1.00), smoothstep(0.18, 0.85, lineMask));
  col = mix(col, vec3(1.36, 1.44, 1.46), smoothstep(0.72, 1.25, lineMask) * (0.55 + 0.45 * vPulse));

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.45), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.25), alpha);
}`;

// ---- 3D. 6-Way Lit Houdini Pyro Flipbook Sea-Spray Mist & Foaming Splash Clouds + 0.5x Soft Particles
const SPRAY_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: size
attribute vec4 iMeta;  // x: ageU (0..1), y: kind (<0 flight sea-spray, >=0 impact sea-mist foaminess), z: spin, w: seed
uniform vec3 uSun;
varying vec2 vUv;
varying vec3 vSunLocal, vBounceLocal;
varying float vAge, vKind, vSeed, vDist, vViewZ;

void main() {
  if (iMeta.x < 0.0 || iMeta.x >= 1.0 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float spin = iMeta.z * 0.45;
  float cs = cos(spin), sn = sin(spin);
  vec2 rp = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs);
  vec3 wp = iPos.xyz + (camR * rp.x + camU * rp.y) * iPos.w;

  vec3 bR = camR * cs + camU * sn;
  vec3 bU = -camR * sn + camU * cs;
  vec3 bF = normalize(cameraPosition - iPos.xyz);
  float flipX = iMeta.w > 0.5 ? -1.0 : 1.0;

  vec3 Lsun = normalize(uSun);
  vec3 Lbot = normalize(vec3(0.0, -1.0, 0.25));
  vSunLocal    = vec3(dot(Lsun, bR) * flipX, dot(Lsun, bU), dot(Lsun, bF));
  vBounceLocal = vec3(dot(Lbot, bR) * flipX, dot(Lbot, bU), dot(Lbot, bF));

  vUv = position.xy * 2.0; // -1..1
  vAge = iMeta.x;
  vKind = iMeta.y;
  vSeed = iMeta.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const SPRAY_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uT, uFogD;
varying vec2 vUv;
varying vec3 vSunLocal, vBounceLocal;
varying float vAge, vKind, vSeed, vDist, vViewZ;
${NOISE_GLSL}
${SOFT_DEPTH_GLSL}
${PYRO_FLIPBOOK_GLSL}

void main() {
  float soft = depthFade(vViewZ, 0.85);
  float rad = length(vUv);
  if (rad >= 1.0) discard;

  // Dedicated silky Gaussian-feathered sea-spray flight wake (vKind < 0.0 -> zero lumpy blobs!)
  if (vKind < 0.0) {
    float wakeStrength = -vKind;
    vec2 localUv = vUv * 0.5 + 0.5;
    if (vSeed > 0.5) localUv.x = 1.0 - localUv.x;

    vec2 wUv = vUv * 1.55 + vec2(vSeed * 19.3, -vAge * 1.45);
    float w1 = fbm3(wUv);
    float w2 = fbm3(wUv * 1.7 + vec2(w1 * 1.15, -w1 * 0.90));
    float curl = w1 * 0.55 + w2 * 0.45;

    float gauss = pow(max(0.0, 1.0 - rad), 1.70);
    float wispBreak = smoothstep(vAge * 0.54, vAge * 0.54 + 0.46, curl * 0.78 + (1.0 - rad) * 0.54);
    float lifeEnv = smoothstep(0.0, 0.14, vAge) * pow(max(0.0, 1.0 - vAge), 1.38);

    float sun6 = 0.62;
    if (uHasPyro > 0.5) {
      float animU = clamp(0.18 + vAge * 0.72, 0.0, 0.99);
      PyroSample s = samplePyroFlipbook(localUv, animU);
      sun6 = evalPyro6Way(s.pos, s.neg, normalize(vSunLocal));
      gauss *= mix(0.60, 1.0, smoothstep(0.05, 0.75, s.pos.a));
    }

    float alpha = clamp(gauss * wispBreak * lifeEnv * soft * 0.42 * wakeStrength, 0.0, 0.48);
    if (alpha <= 0.012) discard;

    vec3 mistDeep = vec3(0.08, 0.56, 0.68);
    vec3 mistMid  = vec3(0.42, 0.88, 0.94);
    vec3 mistLit  = vec3(0.94, 0.995, 1.00);
    vec3 col = mix(mistDeep, mistMid, smoothstep(0.16, 0.56, sun6 * 0.68 + curl * 0.34));
    col = mix(col, mistLit, smoothstep(0.56, 0.98, sun6 * 0.68 + curl * 0.34));

    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.42), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFog, fg * 0.25), alpha);
    return;
  }

  // Impact foaming sea-mist clouds (6-Way Sunlit Pyro Flipbook + Turquoise Lagoon Under-Bounce!)
  float radialFeather = 1.0 - smoothstep(0.34, 1.0, rad);
  vec2 wUv = vUv * 2.1 + vec2(vSeed * 17.3, -vAge * 1.5);
  float wCurl = fbm3(wUv);
  float wisp = fbm3(wUv * 1.8 + vec2(wCurl * 1.35, -wCurl * 1.05));
  float lifeFade = smoothstep(0.0, 0.08, vAge) * (1.0 - smoothstep(0.62, 1.0, vAge));

  if (uHasPyro > 0.5) {
    vec2 localUv = vUv * 0.5 + 0.5;
    if (vSeed > 0.5) localUv.x = 1.0 - localUv.x;
    float animU = clamp(vAge * 0.90 + fract(vSeed * 7.3) * 0.10, 0.0, 0.995);
    PyroSample s = samplePyroFlipbook(localUv, animU);

    float breakupThresh = smoothstep(0.28, 0.94, vAge) * 0.68;
    float breakup = smoothstep(breakupThresh, breakupThresh + 0.44, s.pos.a * 0.78 + wisp * 0.42 + s.detail * 0.14);
    float alpha = clamp(s.pos.a * radialFeather * breakup * lifeFade * soft * 0.68, 0.0, 0.72);
    if (alpha <= 0.014) discard;

    float sun6    = evalPyro6Way(s.pos, s.neg, normalize(vSunLocal));
    float bounce6 = evalPyro6Way(s.pos, s.neg, normalize(vBounceLocal));
    float rimBack = s.neg.b;

    vec3 mistDeep = vec3(0.05, 0.42, 0.56);
    vec3 mistMid  = vec3(0.26, 0.78, 0.86);
    vec3 mistLit  = vec3(0.92, 0.99, 1.00);
    vec3 col = mix(mistDeep, mistMid, smoothstep(0.14, 0.54, sun6));
    col = mix(col, mistLit, smoothstep(0.52, 0.96, sun6 + vKind * 0.18));
    // Sunlit white rim on outer spray wisps
    col += vec3(0.24, 0.30, 0.32) * rimBack * smoothstep(0.32, 0.90, sun6);
    // Vibrant turquoise lagoon bounce-light on the underside belly (-Y)!
    float underAqua = bounce6 * (0.35 + 0.65 * vKind) * pow(max(0.0, 1.0 - vAge), 1.15);
    col = mix(col, vec3(0.10, 0.86, 0.90), smoothstep(0.24, 0.88, underAqua) * 0.45);

    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.46), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFog, fg * 0.28), alpha);
    return;
  }

  // Procedural fallback when Pyro flipbook is disabled
  float erode = smoothstep(0.20 + vAge * 0.54, 0.64 + vAge * 0.22, (1.0 - rad * 0.86) * 0.70 + wisp * 0.50);
  float alpha = erode * lifeFade * soft * 0.64;
  if (alpha <= 0.014) discard;
  float z = sqrt(max(0.0, 1.0 - rad * rad));
  vec3 N = normalize(vec3(vUv.x, vUv.y, z));
  float sunLit = dot(N, normalize(vec3(0.35, 0.80, 0.48))) * 0.5 + 0.5;
  vec3 col = mix(vec3(0.08, 0.54, 0.68), vec3(0.93, 0.99, 1.00), smoothstep(0.24, 0.84, sunLit));
  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.46), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.30), alpha);
}`;

// ---- 3E. Curved 3D Anime Breaking-Wave Splash Collar (Kind 0: Turquoise Breaking Crest + White Foam, Kind 1: Sea-Mist Skirt)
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

  // Fluid anime splash crown undulation (smooth wave lobes rising & curling outward!)
  float lobeA = sin(ang * 4.0 + ph) * 0.48 + sin(ang * 7.0 - ph * 1.3 + iState.x * 2.4) * 0.32 + sin(ang * 11.0 + ph * 2.0) * 0.20;
  float lobeB = cos(ang * 5.0 - ph * 1.1) * 0.52 + cos(ang * 9.0 + ph * 1.8) * 0.34;
  float radSurge = 1.0 + lobeA * (kind < 0.5 ? 0.085 : 0.105) * smoothstep(0.10, 0.82, uv.y);
  float hSurge   = 1.0 + lobeB * (kind < 0.5 ? 0.26 : 0.22) * sin(uv.y * 3.14159265);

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
uniform vec3 uFog;
uniform float uT, uFogD;
varying vec2 vUv;
varying vec3 vN, vV;
varying float vAge, vSeed, vKind, vDist, vViewZ;
${NOISE_GLSL}
${SOFT_DEPTH_GLSL}

void main() {
  float ang = vUv.x * 6.2831853;
  float v = vUv.y;
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 1.75);
  float topLit = dot(N, normalize(vec3(0.36, 0.84, 0.42))) * 0.5 + 0.5;
  float soft = depthFade(vViewZ, 0.42);

  vec2 circ = vec2(cos(ang + vSeed * 6.283), sin(ang + vSeed * 6.283));
  vec2 circSlow = vec2(cos(ang - vAge * 0.5 + vSeed * 9.1), sin(ang - vAge * 0.5 + vSeed * 9.1));
  vec2 fCoord = circ * 2.6 + vec2(v * 2.8 - vAge * 3.4, vSeed * 15.7);
  vec2 warp = vec2(fbm3(fCoord) - 0.5, fbm3(fCoord + vec2(4.1, -2.7)) - 0.5);
  float fluidA = fbm3(fCoord * 1.45 + warp * 1.65);
  float fluidB = fbm3(circSlow * 4.5 + warp * 1.20 + vec2(v * 3.8 - vAge * 4.6, vSeed * 7.3));

  if (vKind < 0.5) {
    // ---- MODE 0: Sweeping Ghibli Turquoise Breaking-Wave Crest w/ Pure White Seafoam Lip!
    float vWarp = v + (fluidA - 0.5) * 0.16;
    float edgeFade = smoothstep(0.02, 0.22, v) * (1.0 - smoothstep(0.84, 0.99, v));

    float foamBreak = smoothstep(0.20 + vAge * 0.36, 0.66 + vAge * 0.18, fluidA * 0.64 + fluidB * 0.36);
    float crestLip  = exp(-pow((vWarp - 0.78) * 10.0, 2.0)) * (0.48 + 0.72 * foamBreak);
    float midRibbon = exp(-pow((vWarp - 0.52) * 8.2, 2.0)) * smoothstep(0.30 + vAge * 0.28, 0.76, fluidB) * 0.58;
    float bodySheet = smoothstep(0.14, 0.72, v) * (1.0 - smoothstep(0.80, 0.98, v)) * (0.38 + 0.52 * fluidA);

    float lifeFade = smoothstep(0.0, 0.06, vAge) * (1.0 - smoothstep(0.48, 1.0, vAge));
    float density = (crestLip * 0.85 + midRibbon * 0.48 + bodySheet * 0.54) * edgeFade * (0.72 + 0.38 * fres);
    float alpha = clamp(density * lifeFade * soft, 0.0, 0.82);
    if (alpha <= 0.012) discard;

    vec3 deepTeal = vec3(0.014, 0.28, 0.42);
    vec3 aqua     = vec3(0.075, 0.70, 0.80);
    vec3 foam     = vec3(0.92,  0.98, 0.99);
    vec3 glint    = vec3(1.10,  1.16, 1.18);

    vec3 col = mix(deepTeal, aqua, clamp(0.24 + 0.76 * topLit, 0.0, 1.0));
    float foamAmt = clamp(crestLip * 1.05 + midRibbon * 0.45 + fres * 0.30, 0.0, 1.0);
    col = mix(col, foam, smoothstep(0.34, 0.78, foamAmt));
    col = mix(col, glint, smoothstep(0.80, 0.99, foamAmt) * (1.0 - vAge * 0.55));

    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.55), 0.0, 1.0);
    gl_FragColor = vec4(mix(min(col, vec3(1.14)), uFog, fg * 0.36), alpha);
  } else {
    // ---- MODE 1: Frothy Translucent Sea-Mist Splash Skirt Skimming Over Ground
    float bandEnv = smoothstep(0.02, 0.24, v) * (1.0 - smoothstep(0.62, 0.98, v));
    float mistDensity = smoothstep(0.18 + vAge * 0.44, 0.74 + vAge * 0.16, fluidA * 0.62 + fluidB * 0.38 + bandEnv * 0.24);
    float vWarp = v + (fluidB - 0.5) * 0.14;
    float foamRim = exp(-pow((vWarp - 0.64) * 9.0, 2.0)) * (0.38 + 0.62 * fluidA) * (1.0 - vAge * 0.52);

    float lifeFade = smoothstep(0.0, 0.07, vAge) * (1.0 - smoothstep(0.54, 1.0, vAge));
    float alpha = clamp((bandEnv * mistDensity * (0.46 + 0.24 * fres) + foamRim * 0.30) * lifeFade * soft, 0.0, 0.64);
    if (alpha <= 0.012) discard;

    vec3 mDeep = vec3(0.06, 0.48, 0.60);
    vec3 mMid  = vec3(0.32, 0.84, 0.90);
    vec3 mLit  = vec3(0.94, 0.995, 1.00);
    float shade = clamp(topLit * 0.68 + fluidA * 0.36, 0.0, 1.0);
    vec3 col = mix(mDeep, mMid, smoothstep(0.20, 0.58, shade));
    col = mix(col, mLit, smoothstep(0.56, 0.88, shade + foamRim * 0.45));

    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.62), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFog, fg * 0.44), alpha);
  }
}`;

// ---- 3F. Velocity-Stretched Sparkling Water Droplets (kind 0) & Glossy Iridescent Bubbles (kind 1)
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

  // Droplets stretch smoothly along velocity vector like anime splash teardrops; bubbles stay round!
  if (iMeta.x < 0.5) {
    vec3 vProj = iVel.xyz - camF * dot(iVel.xyz, camF);
    float vLen = length(vProj);
    if (vLen > 0.35) {
      up = vProj / vLen;
      right = normalize(cross(camF, up));
      lenScale = clamp(1.0 + vLen * 0.24, 1.0, 4.2);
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
    // Glossy turquoise-white teardrop splash droplet w/ sunlit specular spark!
    float body = 1.0 - smoothstep(0.28, 0.98, r);
    float spec = 1.0 - smoothstep(0.0, 0.34, length(vUv - vec2(-0.24, 0.26)));
    float rim  = smoothstep(0.42, 0.82, r) * (1.0 - smoothstep(0.84, 1.0, r));
    vec3 col = mix(vec3(0.06, 0.72, 0.84), vec3(0.82, 0.99, 1.00), clamp(rim * 0.7 + spec * 0.8, 0.0, 1.0));
    col += vec3(1.38, 1.44, 1.46) * spec * 0.75;
    float alpha = clamp((body * 0.88 + spec * 0.25) * vAlpha, 0.0, 0.96);
    if (alpha <= 0.015) discard;
    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.45), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFog, fg * 0.22), alpha);
  } else {
    // Iridescent translucent soap/sea bubble (crisp rim + pastel rainbow tint + twin sun dots!)
    float rim  = smoothstep(0.54, 0.86, r) * (1.0 - smoothstep(0.88, 1.0, r));
    float fill = (1.0 - smoothstep(0.0, 0.92, r)) * 0.16;
    float spec1 = 1.0 - smoothstep(0.0, 0.24, length(vUv - vec2(-0.32, 0.34)));
    float spec2 = (1.0 - smoothstep(0.0, 0.16, length(vUv - vec2(0.28, -0.30)))) * 0.55;
    float irid = sin(atan(vUv.y, vUv.x) * 2.0 + uT * 3.5 + vSeed * 12.0) * 0.5 + 0.5;
    vec3 iridCol = mix(vec3(0.26, 0.96, 0.98), vec3(0.78, 0.92, 1.00), irid);
    vec3 col = mix(vec3(0.18, 0.82, 0.90), iridCol, rim * 0.85);
    col += vec3(1.35, 1.42, 1.45) * (spec1 + spec2);
    float alpha = clamp((rim * 0.86 + fill + spec1 * 0.9 + spec2 * 0.5) * vAlpha, 0.0, 0.95);
    if (alpha <= 0.015) discard;
    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.45), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFog, fg * 0.22), alpha);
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
  const pyro = loadPyroFlipbook();

  const shared = {
    uT: { value: 0 },
    uFog: { value: fogCol },
    uFogD: { value: fog.density ?? 0.011 },
    uSun: { value: sunVec },
    uDepthTex: { value: null },
    uHasDepth: { value: 0 },
    uCamNear: { value: 0.15 },
    uCamFar: { value: 260 },
    uRes: { value: new THREE.Vector2(1024, 1024) },
  };

  function makeInstanced(baseGeo, max, attrDefs, vs, fs, {
    blending = THREE.NormalBlending,
    side = THREE.FrontSide,
    depthWrite = false,
    renderOrder = 5,
    extraUniforms = null,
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
      uniforms: extraUniforms ? { ...shared, ...extraUniforms } : shared,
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
  const MAX_SPRAY = 260;
  const MAX_COLLARS = 24;
  const MAX_DROPS = 340;

  const coreLayer = makeInstanced(
    new THREE.IcosahedronGeometry(1, 3),
    MAX_ORBS,
    [['iPos', 4], ['iDir', 4], ['iMeta', 4]],
    CORE_VS,
    CORE_FS,
    { blending: THREE.NormalBlending, side: THREE.FrontSide, depthWrite: false, renderOrder: 6 },
  );

  const mantleLayer = makeInstanced(
    buildWaterMantleGeo(34, 20),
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

  const sprayLayer = makeInstanced(
    new THREE.PlaneGeometry(1, 1),
    MAX_SPRAY,
    [['iPos', 4], ['iMeta', 4]],
    SPRAY_VS,
    SPRAY_FS,
    {
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      renderOrder: 5,
      extraUniforms: pyro.uniforms,
    },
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
  const sprays = [];
  const collars = [];
  const drops = [];
  const queue = [];

  function spawnSpray(x, y, z, vx, vy, vz, r0, r1, life, kind, spinRate) {
    if (sprays.length >= MAX_SPRAY) sprays.shift();
    sprays.push({
      x, y, z, vx, vy, vz,
      r0, r1,
      age: 0, life,
      kind,
      spin: rng() * TAU,
      spinV: spinRate ?? (rng() - 0.5) * 1.4,
      seed: rng(),
    });
  }

  function spawnDrop(x, y, z, vx, vy, vz, size, life, kind) {
    if (drops.length >= MAX_DROPS) drops.shift();
    drops.push({
      x, y, z, vx, vy, vz,
      size,
      age: 0, life,
      kind, // 0 = droplet (gravity + splash bounce), 1 = floating iridescent bubble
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

    // 1) Dual curved 3D breaking-wave splash collars (turquoise crest + frothy sea-mist skirt!)
    spawnCollar(ix, gy + 0.04, iz, 0.35 * scale, (heavy ? 5.6 : 3.4) * scale, 0.35 * scale, (heavy ? 1.85 : 1.05) * scale, heavy ? 0.84 : 0.62, 0);
    spawnCollar(ix, gy + 0.03, iz, 0.45 * scale, (heavy ? 6.6 : 4.0) * scale, 0.25 * scale, (heavy ? 1.10 : 0.68) * scale, heavy ? 1.02 : 0.74, 1);
    if (heavy) {
      // Echo second surge wave slightly later for dramatic hydro geyser punch!
      spawnCollar(ix, gy + 0.06, iz, 0.28 * scale, 4.4 * scale, 0.45 * scale, 2.35 * scale, 0.72, 0);
    }

    // 2) 6-Way Lit Houdini Pyro foaming sea-mist clouds rising & spreading gently!
    const mistCount = heavy ? 28 : 16;
    for (let i = 0; i < mistCount; i++) {
      const a = (i / mistCount) * TAU + (rng() - 0.5) * 0.38;
      const ringR = (0.35 + rng() * (heavy ? 1.85 : 1.05)) * scale;
      const outSpd = (heavy ? 2.4 : 1.5) * (0.45 + rng() * 0.85) * scale;
      const upSpd = (heavy ? 2.8 : 1.7) * (0.35 + rng() * 0.90) * scale;
      spawnSpray(
        ix + Math.cos(a) * ringR,
        y0 + 0.15 + rng() * (heavy ? 1.1 : 0.55) * scale,
        iz + Math.sin(a) * ringR,
        Math.cos(a) * outSpd,
        upSpd,
        Math.sin(a) * outSpd,
        (heavy ? 0.95 : 0.60) * scale,
        (heavy ? 2.75 : 1.75) * scale,
        (heavy ? 1.25 : 0.88) + rng() * 0.45,
        0.55 + rng() * 0.45,
      );
    }

    // 3) Arcing sparkling turquoise teardrop droplets (kind 0)
    const dropCount = heavy ? 56 : 30;
    for (let i = 0; i < dropCount; i++) {
      const a = rng() * TAU;
      const spd = (heavy ? 4.2 : 2.8) + rng() * (heavy ? 6.2 : 3.8);
      const up = (heavy ? 4.6 : 3.0) + rng() * (heavy ? 5.8 : 3.4);
      spawnDrop(
        ix + Math.cos(a) * 0.28 * scale,
        y0 + 0.18 + rng() * 0.5 * scale,
        iz + Math.sin(a) * 0.28 * scale,
        Math.cos(a) * spd * scale * 0.82,
        up * scale * 0.86,
        Math.sin(a) * spd * scale * 0.82,
        (0.065 + rng() * 0.085) * (heavy ? 1.18 : 0.92),
        0.65 + rng() * 0.55,
        0,
      );
    }

    // 4) Floating glossy iridescent bubbles rising out of the splash (kind 1)
    const bubCount = heavy ? 32 : 16;
    for (let i = 0; i < bubCount; i++) {
      const a = rng() * TAU;
      const rr = (0.35 + rng() * (heavy ? 2.6 : 1.5)) * scale;
      spawnDrop(
        ix + Math.cos(a) * rr,
        y0 + 0.25 + rng() * (heavy ? 1.6 : 0.85) * scale,
        iz + Math.sin(a) * rr,
        Math.cos(a) * (0.45 + rng() * 0.95),
        0.85 + rng() * 1.45,
        Math.sin(a) * (0.45 + rng() * 0.95),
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
      phase: 'charge', // 'charge' -> 'fly' -> done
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
        // Sakuga final-14% recoil pull-back + anticipation pinch on heavy hydro sphere!
        const recoil = o.heavy ? Math.pow(smoothstepJS(0.70, 1.0, u), 1.6) * 0.34 : 0;
        const bob = Math.sin(o.age * 9.0 + o.seed * 6.0) * 0.04;
        o.x = o.sx - o.dx * recoil;
        o.y = o.sy - o.dy * recoil + bob;
        o.z = o.sz - o.dz * recoil;

        // Swirl droplets & bubbles inward around charging sphere
        o.wakeAcc += dt * (o.heavy ? 24 : 10);
        while (o.wakeAcc >= 1) {
          o.wakeAcc -= 1;
          const a = rng() * TAU;
          const r = (o.heavy ? 1.45 : 0.72) * o.scale;
          const isBub = rng() < 0.45 ? 1 : 0;
          spawnDrop(
            o.x + Math.cos(a) * r,
            o.y + (rng() - 0.5) * r * 0.8,
            o.z + Math.sin(a) * r,
            -Math.cos(a) * 2.2 - Math.sin(a) * 1.4,
            isBub ? 0.9 : (rng() - 0.3) * 1.2,
            -Math.sin(a) * 2.2 + Math.cos(a) * 1.4,
            (isBub ? 0.075 : 0.055) * o.scale,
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
              width: (o.heavy ? 0.62 : 0.36) * o.scale,
              life: o.heavy ? 0.56 : 0.38,
              minStep: 0.14,
            });
            o.mistRibbonId = ribbons.begin({
              palette: 'waterMist',
              width: (o.heavy ? 0.98 : 0.58) * o.scale,
              life: o.heavy ? 0.72 : 0.48,
              minStep: 0.18,
              expand: 1.55,
            });
            ribbons.push(o.ribbonId, [o.x, o.y, o.z]);
            ribbons.push(o.mistRibbonId, [o.x, o.y, o.z]);
          }
          if (onFly) onFly([o.x, o.y, o.z], [o.dx, o.dy, o.dz], { charging: false, launching: true, kind: o.kind });
        }
      } else {
        // Flying along graceful parabolic arc!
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

        // Silky Gaussian sea-spray flight wake + sparkling droplets & bubbles!
        o.wakeAcc += dt * (o.heavy ? 58 : 34);
        while (o.wakeAcc >= 1) {
          o.wakeAcc -= 1;
          const jit = 0.24 * o.scale;
          spawnSpray(
            o.x - o.dx * 0.35 * o.scale + (rng() - 0.5) * jit,
            o.y - o.dy * 0.35 * o.scale + (rng() - 0.5) * jit,
            o.z - o.dz * 0.35 * o.scale + (rng() - 0.5) * jit,
            -o.dx * 1.4 + (rng() - 0.5) * 0.9,
            0.35 + rng() * 0.65,
            -o.dz * 1.4 + (rng() - 0.5) * 0.9,
            (o.heavy ? 0.44 : 0.26) * o.scale,
            (o.heavy ? 1.18 : 0.70) * o.scale,
            o.heavy ? 0.56 : 0.40,
            o.heavy ? -1.0 : -0.78, // negative kind -> ultra-silky Gaussian sea-spray flight wake!
          );
          if (rng() < 0.52) {
            const isBub = rng() < 0.38 ? 1 : 0;
            spawnDrop(
              o.x + (rng() - 0.5) * 0.42 * o.scale,
              o.y + (rng() - 0.5) * 0.42 * o.scale,
              o.z + (rng() - 0.5) * 0.42 * o.scale,
              -o.dx * (1.2 + rng() * 2.2) + (rng() - 0.5) * 2.2,
              (isBub ? 0.65 : 1.1) + rng() * 1.4,
              -o.dz * (1.2 + rng() * 2.2) + (rng() - 0.5) * 2.2,
              (isBub ? 0.068 : 0.052) * o.scale,
              isBub ? (0.75 + rng() * 0.55) : (0.45 + rng() * 0.32),
              isBub,
            );
          }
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

    // 4) Step sea-spray mist clouds
    for (let i = sprays.length - 1; i >= 0; i--) {
      const p = sprays[i];
      p.age += dt;
      if (p.age >= p.life) { sprays.splice(i, 1); continue; }
      const damp = Math.exp(-1.85 * dt);
      p.vx *= damp;
      p.vy = p.vy * damp + (p.kind < 0 ? 0.32 : 0.55) * dt;
      p.vz *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.spin += p.spinV * dt;
      const gy = heightAt(p.x, p.z) + 0.08;
      if (p.y < gy) { p.y = gy; p.vy = Math.abs(p.vy) * 0.22; }
    }

    // 5) Step splash wave collars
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
        // Droplet: crisp ballistic arc + light skim splash on ground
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
        // Bubble: airy buoyant float with gentle sinusoidal sway!
        const damp = Math.exp(-1.75 * dt);
        d.vx = d.vx * damp + Math.sin(shared.uT.value * 3.8 + d.seed * 19.0) * 0.75 * dt;
        d.vz = d.vz * damp + Math.cos(shared.uT.value * 3.3 + d.seed * 13.0) * 0.75 * dt;
        d.vy = d.vy * damp + 1.15 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
      }
    }

    // ---- Upload Instance Buffers (0 draws when empty!) ----
    packOrbs();
    packSigils();
    packSprays();
    packCollars();
    packDrops();
  }

  function smoothstepJS(lo, hi, x) {
    const t = clamp((x - lo) / Math.max(1e-5, hi - lo), 0, 1);
    return t * t * (3 - 2 * t);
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
      let mantleAlpha = 0.92;
      if (o.phase === 'charge') {
        const u = clamp(o.age / Math.max(0.01, o.chargeTime), 0, 1);
        // Sakuga Anticipation: smooth swell then final-14% compression pinch before launch snap!
        const swell = Math.pow(smoothstepJS(0, 0.86, u), 0.72);
        const pinch = o.heavy ? 1.0 - smoothstepJS(0.84, 1.0, u) * 0.24 : 1.0;
        r = (0.14 + 0.38 * swell) * o.scale * pinch;
        chargeF = u;
        stretch = 1.0 - (1.0 - pinch) * 0.35;
        mantleAlpha = smoothstepJS(0.35, 0.95, u) * 0.42;
      }
      cP[k] = o.x; cP[k + 1] = o.y; cP[k + 2] = o.z; cP[k + 3] = r;
      cD[k] = o.dx; cD[k + 1] = o.dy; cD[k + 2] = o.dz; cD[k + 3] = chargeF;
      cM[k] = o.age; cM[k + 1] = o.seed; cM[k + 2] = stretch; cM[k + 3] = 1.0;

      mP[k] = o.x; mP[k + 1] = o.y; mP[k + 2] = o.z; mP[k + 3] = r * 1.12;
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
      mB[k] = u; mB[k + 1] = s.seed; mB[k + 2] = grow * fade * 0.92; mB[k + 3] = 0.5 + 0.5 * Math.sin(u * Math.PI * 3.0);
    }
    sigilLayer.attrs.iPos.needsUpdate = true;
    sigilLayer.attrs.iDir.needsUpdate = true;
    sigilLayer.attrs.iMeta.needsUpdate = true;
  }

  function packSprays() {
    const n = sprays.length;
    sprayLayer.mesh.visible = n > 0;
    sprayLayer.geo.instanceCount = n;
    if (n === 0) return;

    const pB = sprayLayer.bufs.iPos, mB = sprayLayer.bufs.iMeta;
    for (let i = 0; i < n; i++) {
      const p = sprays[i];
      const u = clamp(p.age / p.life, 0, 1);
      const r = lerp(p.r0, p.r1, Math.pow(u, 0.58));
      const k = i * 4;
      pB[k] = p.x; pB[k + 1] = p.y; pB[k + 2] = p.z; pB[k + 3] = r;
      mB[k] = u; mB[k + 1] = p.kind; mB[k + 2] = p.spin; mB[k + 3] = p.seed;
    }
    sprayLayer.attrs.iPos.needsUpdate = true;
    sprayLayer.attrs.iMeta.needsUpdate = true;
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

  function clear() {
    for (const o of orbs) {
      if (ribbons) {
        if (o.ribbonId) ribbons.end(o.ribbonId);
        if (o.mistRibbonId) ribbons.end(o.mistRibbonId);
      }
    }
    orbs.length = 0;
    sigils.length = 0;
    sprays.length = 0;
    collars.length = 0;
    drops.length = 0;
    queue.length = 0;
    for (const l of [coreLayer, mantleLayer, sigilLayer, sprayLayer, collarLayer, dropLayer]) {
      l.mesh.visible = false;
      l.geo.instanceCount = 0;
    }
  }

  function warm(renderer) {
    if (!renderer) return;
    const tmpScene = new THREE.Scene();
    const tmpCam = new THREE.PerspectiveCamera(45, 1, 0.1, 20);
    tmpCam.position.set(0, 1, 4);
    const meshes = [coreLayer.mesh, mantleLayer.mesh, sigilLayer.mesh, sprayLayer.mesh, collarLayer.mesh, dropLayer.mesh];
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
    clear,
    warm,
    isActive: () => orbs.length > 0 || sigils.length > 0 || sprays.length > 0 || collars.length > 0 || drops.length > 0 || queue.length > 0,
  };
}
