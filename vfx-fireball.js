/* ==========================================================================
   vfx-fireball.js  —  Modular 3D Anime–UE5 Isekai Fireball VFX Kit
   (🔥 บอลไฟยิงเร็ว · ☄️ ชาร์จวงเวทลูกยักษ์ · 🌋 ยิงรัว 5 ลูก).

   One job: render an AAA Frieren / Mushoku Tensei / UE5 Niagara-grade 3D
   fireball projectile, arcane solar-rune charge sigil, boiling plasma core,
   dark-soot-rimmed curl-fluid flame mantle, rolling flame-to-smoke comet wake,
   glowing embers, and layered pyroclastic explosion domes — designed to compose
   cleanly with `vfx-air-shear.js` (heat-haze & blast-wave air distortion),
   `vfx-ground-fracture.js` (`solar` real-crack lava plates), `vfx-smoke-aftermath.js`
   (`solar` real-crack flames & charred soot), and `vfx-waves.js`.

   Public API:
     const fireball = createVfxFireball({ heightAt, fog, sunDir, seed, onCast, onFly, onImpact });
     scene.add(fireball.object);
     fireball.quick(origin, target, opts)        // 🔥 Quick Isekai Fireball
     fireball.meteor(origin, target, opts)       // ☄️ Charged Giant Solar Fireball
     fireball.volley(origin, targets, opts)      // 🌋 5-Orb Fireball Volley (opts.origins: where each is made)
       How hard each lands is the caller's to say (5 Dec 2026: "ท่า มันควร มีระดับ ความแรง ท่ายิง ธรรดา ดู ตูมตามมาก
       ยิง รัว ก็ ตูมตามไป เห็ดไฟ ควรเป็น เอฟเฟคท่าที่มัน แรง"):
         opts.burst: 'small'   (quick, volley) it bursts into a puff of flame and sparks and a wisp of smoke, half a
                               second of it, in place of the explosion's mass of smoke, its shock arcs and its fountain
         opts.burst: 'mushroom' (meteor) a small mushroom of fire, painted (MUSH_FS: a head of puffs thrown up on a
                               short stem, its fire going to smoke, 1.4 s), in place of the explosion's mass of smoke
                               and its smoke-mist crest; its sparks and thrown rocks as they were
     fireball.launch(origin, target, opts)       // Low-level single fireball primitive
       onFly(pos, dir, info): info.left is how many seconds of its flight it has left (as it leaves, and as it flies):
       what the caller hangs on its flight should not outlast it
     fireball.blast(pos, { scale, kind, silent }) // Explosion alone, where another skill lands (vfx-sunfall.js)
     fireball.update(dt, camera)
     fireball.setFog({ colour, density })
     fireball.clear()
     fireball.warm(renderer)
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
const tmpMat = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpScale = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

// ============================================================================
// 1. Shared GLSL Noise & Thermal Blackbody Ramp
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
  return n2(p) * 0.55 + n2(p * 2.07 + vec2(3.1, -2.4)) * 0.30 + n2(p * 4.19 - vec2(1.7, 3.8)) * 0.15;
}
// Restrained Anime-UE5 thermal fire ramp: charred soot -> vermilion -> molten amber -> white-gold core (NO bloom blowout!)
vec3 fireRamp(float t) {
  vec3 soot   = vec3(0.08, 0.04, 0.045);
  vec3 red    = vec3(0.76, 0.13, 0.025);
  vec3 orange = vec3(1.14, 0.48, 0.06);
  vec3 gold   = vec3(1.36, 0.96, 0.36);
  vec3 core   = vec3(1.52, 1.38, 1.02);
  vec3 c = mix(soot, red, smoothstep(0.04, 0.28, t));
  c = mix(c, orange, smoothstep(0.24, 0.56, t));
  c = mix(c, gold, smoothstep(0.52, 0.80, t));
  return mix(c, core, smoothstep(0.78, 0.98, t));
}
`;

// ============================================================================
// 2. Procedural 3D Geometries
// ============================================================================

/** Swept aerodynamic teardrop flame mantle oriented along +Z (nose at +0.9, tail streaming to -2.6). */
function buildFlameMantleGeo(segU = 36, segV = 22) {
  const pos = [], nor = [], uv = [], idx = [];
  const cols = segU + 1;
  for (let j = 0; j <= segV; j++) {
    const v = j / segV; // 0 = nose apex, 1 = streaming flame tail tip
    // Smooth teardrop profile: rounded front dome -> thick waist -> long swept tail cone
    const r = v < 0.35
      ? Math.sin((v / 0.35) * Math.PI * 0.5) * 1.16
      : Math.pow(Math.max(0, 1.0 - (v - 0.35) / 0.65), 0.72) * 1.16;
    const z = v < 0.35
      ? Math.cos((v / 0.35) * Math.PI * 0.5) * 1.08
      : -Math.pow((v - 0.35) / 0.65, 1.08) * 2.85;
    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const a = u * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca * r, sa * r, z);
      const nx = ca, ny = sa, nz = v < 0.35 ? 0.55 * (1 - v / 0.35) : -0.18;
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

/** Swept curved 3D anime shockwave crest lying in XZ plane (0 = trailing wind-mist skirt .. 0.68 = curved wave peak .. 1 = leading compressed lip). */
function buildBlastCollarGeo(seg = 72) {
  const prof = [
    [0.54, 0.02],
    [0.64, 0.08],
    [0.74, 0.24],
    [0.83, 0.48],
    [0.91, 0.68],
    [0.98, 0.70],
    [1.04, 0.52],
    [1.08, 0.24],
    [1.12, 0.02],
  ];
  const rows = prof.length, cols = seg + 1;
  const pos = [], nor = [], uv = [], idx = [];
  for (let r = 0; r < rows; r++) {
    const [rm, yh] = prof[r];
    const p0 = prof[Math.max(0, r - 1)], p1 = prof[Math.min(rows - 1, r + 1)];
    const dr = p1[0] - p0[0], dy = p1[1] - p0[1];
    const nr = -dy, ny = dr, nl = Math.hypot(nr, ny) || 1;
    for (let c = 0; c <= seg; c++) {
      const u = c / seg, a = u * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca * rm, yh, sa * rm);
      nor.push((ca * nr) / nl, ny / nl, (sa * nr) / nl);
      uv.push(u, r / (rows - 1));
    }
  }
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < seg; c++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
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

// ============================================================================
// 3. Shaders
// ============================================================================

// ---- 3A. Boiling 3D Solar-Magma Fireball Core (Instanced)
const CORE_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world center, w: radius
attribute vec4 iDir;   // xyz: flight forward dir, w: charge/intensity (0..1)
attribute vec4 iMeta;  // x: alpha, y: seed, z: stretch (0 charging, 1 flying), w: heat (0..1)
uniform float uT;
varying vec3 vLocal, vN, vV;
varying float vAlpha, vSeed, vHeat, vDisp, vDist;
${NOISE_GLSL}

void main() {
  if (iMeta.x <= 0.004 || iPos.w <= 0.005) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iDir.xyz + vec3(0.0, 0.0, 1e-4));
  vec3 upR = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upR, fwd));
  vec3 up = cross(fwd, right);

  vec3 n0 = normalize(position);
  // Seamless 3D-projected convection noise (zero UV pole pinch from any viewing angle!)
  vec2 nUvA = n0.xy * 2.4 + vec2(uT * 2.2 + iMeta.y * 13.0, -uT * 1.8);
  vec2 nUvB = vec2(n0.x + n0.z * 0.7, n0.y - n0.z * 0.7) * 2.6 + vec2(-uT * 1.6, uT * 4.4);
  float boil = (fbm3(nUvA) * 0.52 + fbm3(nUvB) * 0.48) - 0.5;
  // Slightly elongate rear side into a hot aerodynamic comet head while flying!
  float zStretch = n0.z < 0.0 ? (1.0 + iMeta.z * 0.55) : (1.0 + iMeta.z * 0.12);
  vec3 lp = vec3(n0.x, n0.y, n0.z * zStretch) * (1.0 + boil * 0.24);
  vec3 wp = iPos.xyz + (right * lp.x + up * lp.y + fwd * lp.z) * iPos.w;
  vec3 wn = normalize(right * n0.x + up * n0.y + fwd * n0.z);

  vLocal = n0;
  vN = wn;
  vV = normalize(cameraPosition - wp);
  vAlpha = iMeta.x;
  vSeed = iMeta.y;
  vHeat = iMeta.w;
  vDisp = boil;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const CORE_FS = /* glsl */`
uniform vec3 uFog;
uniform float uT, uFogD;
varying vec3 vLocal, vN, vV;
varying float vAlpha, vSeed, vHeat, vDisp, vDist;
${NOISE_GLSL}

void main() {
  float ndv = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0);
  vec3 p = normalize(vLocal);
  vec2 uvA = p.xy * 3.0 + vec2(uT * 2.4 + vSeed * 19.0, -uT * 1.9);
  vec2 uvB = p.yz * 3.1 + vec2(-uT * 2.1, uT * 5.2 + vSeed * 11.0);
  vec2 uvC = p.zx * 3.0 + vec2(uT * 5.2, -uT * 1.7 + vSeed * 7.0);
  vec3 blend = abs(p);
  blend /= max(0.001, blend.x + blend.y + blend.z);
  float w = fbm3(uvA) * blend.z + fbm3(uvB) * blend.x + fbm3(uvC) * blend.y;
  float cells = fbm3(uvA * 1.85 + vec2(w * 1.4, -uT * 3.2)) * blend.z
              + fbm3(uvB * 1.85 + vec2(w * 1.4, uT * 3.2)) * blend.x
              + fbm3(uvC * 1.85 + vec2(-w * 1.4, uT * 3.2)) * blend.y;

  // Hot incandescent convection pockets inside, crisp vermilion-ember rim along silhouette!
  float temp = clamp(0.46 + ndv * 0.56 + (cells - 0.42) * 0.58 + vDisp * 0.45, 0.0, 1.0) * vHeat;
  vec3 col = fireRamp(temp);
  // True HDR Blackbody incandescent heart (> 1.2 triggers lush Selective HDR Bloom while keeping smoke crisp!)
  float stepBand = smoothstep(0.68, 0.82, temp);
  float whiteCore = smoothstep(0.84, 0.99, temp) * smoothstep(0.32, 0.82, ndv);
  col = mix(col, vec3(2.05, 1.25, 0.42), stepBand * 0.45);
  col += vec3(1.35, 1.05, 0.52) * whiteCore;

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.55), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.5), clamp(vAlpha, 0.0, 1.0));
}`;

// ---- 3B. Swept Curl-Fluid Flame Mantle + Charred Soot Rim (NormalBlending, Instanced)
const MANTLE_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world center, w: radius
attribute vec4 iDir;   // xyz: flight forward dir, w: tailLengthScale
attribute vec4 iMeta;  // x: alpha, y: seed, z: spin, w: heat
uniform float uT;
varying vec2 vUv;
varying float vNdotV, vAlpha, vSeed, vHeat, vDist;
${NOISE_GLSL}

void main() {
  if (iMeta.x <= 0.004 || iPos.w <= 0.005) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iDir.xyz + vec3(0.0, 0.0, 1e-4));
  vec3 upR = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upR, fwd));
  vec3 up = cross(fwd, right);

  float cs = cos(iMeta.z), sn = sin(iMeta.z);
  vec2 rp = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs);
  vec2 rn = vec2(normal.x * cs - normal.y * sn, normal.x * sn + normal.y * cs);

  // Swirling flame lick turbulence increasing along the swept tail!
  float a = uv.x * 6.2831853;
  float turb = n2(vec2(cos(a) * 2.2 + iMeta.y * 9.0, uv.y * 4.5 - uT * 7.5)) - 0.5;
  float flare = 1.0 + turb * (0.18 + 0.52 * uv.y);
  float zScaled = position.z * (position.z < 0.0 ? iDir.w : 1.0);

  vec3 wp = iPos.xyz + (right * (rp.x * flare) + up * (rp.y * flare) + fwd * zScaled) * iPos.w;
  vec3 wn = normalize(right * rn.x + up * rn.y + fwd * normal.z);
  vec3 V = normalize(cameraPosition - wp);

  vUv = uv;
  vNdotV = abs(dot(wn, V));
  vAlpha = iMeta.x;
  vSeed = iMeta.y;
  vHeat = iMeta.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const MANTLE_FS = /* glsl */`
uniform vec3 uFog;
uniform float uT, uFogD;
varying vec2 vUv;
varying float vNdotV, vAlpha, vSeed, vHeat, vDist;
${NOISE_GLSL}

void main() {
  float ang = vUv.x * 6.2831853;
  float v = vUv.y; // 0 = front nose, 1 = streaming tail tip
  vec2 circ = vec2(cos(ang + v * 1.4 - uT * 2.6), sin(ang + v * 1.4 - uT * 2.6));
  vec2 flow = circ * 2.1 + vec2(vSeed * 17.0, v * 5.2 - uT * 9.2);
  float w1 = fbm3(flow);
  float w2 = fbm3(flow * 1.85 + vec2(w1 * 1.6, -uT * 4.4));
  float flames = w1 * 0.55 + w2 * 0.45;

  // Smooth silky flame tongues tapering cleanly into the Catmull-Rom ribbon tail!
  float env = smoothstep(0.02, 0.14, v) * pow(max(0.0, 1.0 - v), 1.35);
  float cut = smoothstep(0.16 + v * 0.36, 0.72 + v * 0.18, flames);
  float mask = cut * env * (0.48 + 0.52 * (1.0 - vNdotV * 0.55));
  if (mask * vAlpha <= 0.014) discard;

  // Anime dark-soot contrast edge at flame tips & outer curl ridges so fire pops even on bright Unreal gray!
  float heat = clamp((1.0 - v * 0.70) * 0.80 + (flames - 0.35) * 0.62, 0.0, 1.0) * vHeat;
  float sootEdge = smoothstep(0.24, 0.56, v) * (1.0 - smoothstep(0.26, 0.56, heat));
  vec3 col = mix(fireRamp(heat), vec3(0.06, 0.045, 0.05), sootEdge * 0.72);

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.52), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.42), clamp(mask * vAlpha * 0.90, 0.0, 0.92));
}`;

// ---- 3C. Arcane Solar Fire-Rune Charge Sigil (fwidth Anti-Aliased, Instanced)
const SIGIL_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world center, w: radius
attribute vec4 iAxis;  // xyz: normal dir, w: spin
attribute vec4 iState; // x: alpha, y: ageU, z: tier (0 quick, 1 giant dual), w: seed
varying vec2 vLocal;
varying float vAlpha, vAge, vTier, vSpin, vDist;

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iAxis.xyz + vec3(0.0, 0.0, 1e-4));
  vec3 upR = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upR, fwd));
  vec3 up = cross(fwd, right);

  vec3 wp = iPos.xyz + (right * position.x + up * position.y) * iPos.w;
  vLocal = position.xy;
  vAlpha = iState.x;
  vAge = iState.y;
  vTier = iState.z;
  vSpin = iAxis.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SIGIL_FS = /* glsl */`
uniform float uT, uFogD;
varying vec2 vLocal;
varying float vAlpha, vAge, vTier, vSpin, vDist;

float aaRing(float r, float rad, float halfW) {
  float d = abs(r - rad);
  float aa = max(0.006, fwidth(r) * 1.45);
  return 1.0 - smoothstep(halfW, halfW + aa, d);
}
float hexStar(vec2 p, float rad) {
  vec2 p1 = p;
  vec2 p2 = vec2(p.x * 0.5 - p.y * 0.866025, p.x * 0.866025 + p.y * 0.5);
  float d1 = max(abs(p1.y) - rad * 0.5, abs(p1.x) * 0.866025 + p1.y * 0.5 - rad * 0.5);
  float d2 = max(abs(p2.y) - rad * 0.5, abs(p2.x) * 0.866025 + p2.y * 0.5 - rad * 0.5);
  return min(abs(d1), abs(d2));
}

void main() {
  float r = length(vLocal);
  if (r > 1.0) discard;
  float ang = atan(vLocal.y, vLocal.x);
  float a1 = ang + vSpin;
  float a2 = ang - vSpin * 1.35;

  float rings = aaRing(r, 0.93, 0.011) + aaRing(r, 0.87, 0.006) * 0.75 + aaRing(r, 0.72, 0.009) * 0.85 + aaRing(r, 0.44, 0.007) * 0.65;
  // Crisp delicate counter-rotating rune glyphs between 0.74 and 0.85
  float runeBand = smoothstep(0.75, 0.77, r) * (1.0 - smoothstep(0.84, 0.86, r));
  float runes = smoothstep(0.42, 0.62, fract(a1 * 24.0 / 6.2831853)) * smoothstep(0.22, 0.55, sin(a1 * 18.0) * 0.5 + 0.5) * runeBand * 0.72;

  // Inner counter-rotating delicate 6-point solar hexagram
  float cs = cos(a2 - ang), sn = sin(a2 - ang);
  vec2 rp = vec2(vLocal.x * cs - vLocal.y * sn, vLocal.x * sn + vLocal.y * cs);
  float starD = hexStar(rp, 0.68);
  float starAA = max(0.005, fwidth(starD) * 1.45);
  float star = (1.0 - smoothstep(0.007, 0.007 + starAA, starD)) * smoothstep(0.20, 0.30, r) * (0.55 + 0.45 * vTier);

  // Subtle amber glow halo (never obscuring Vivi or the fireball!)
  float wash = exp(-r * r * 5.2) * 0.16 + exp(-pow((r - 0.84) / 0.10, 2.0)) * 0.14;
  float lineVal = clamp(rings + runes + star, 0.0, 1.25);
  float alpha = clamp((lineVal * 0.88 + wash) * vAlpha, 0.0, 0.95);
  if (alpha <= 0.01) discard;

  vec3 col = mix(vec3(1.06, 0.38, 0.06), vec3(1.46, 1.14, 0.46), clamp(lineVal * 0.85, 0.0, 1.0));
  col = mix(col, vec3(1.55, 1.44, 1.10), clamp(rings * 0.65, 0.0, 1.0));
  float atten = exp(-vDist * uFogD * 0.35);
  gl_FragColor = vec4(col * alpha * atten, alpha);
}`;

// ---- 3D. Rolling Fire-to-Soot Comet Plume & Pyroclastic Explosion Billows (NormalBlending + Unreal DepthFade, Instanced)
const SOFT_DEPTH_GLSL = /* glsl */`
uniform sampler2D uDepthTex;
uniform float uHasDepth, uCamNear, uCamFar;
uniform vec2 uRes;
float depthFade(float viewZ, float fadeDist) {
  if (uHasDepth < 0.5) return 1.0;
  float rawD = texture2D(uDepthTex, gl_FragCoord.xy / max(uRes, vec2(1.0))).r;
  if (rawD >= 0.9999) return 1.0;
  float z = rawD * 2.0 - 1.0;
  float sceneZ = (2.0 * uCamNear * uCamFar) / max(1e-4, uCamFar + uCamNear - z * (uCamFar - uCamNear));
  return smoothstep(0.0, fadeDist, sceneZ - viewZ);
}
`;

const BILLOW_VS = /* glsl */`
uniform vec3 uSun;
attribute vec4 iPos;   // xyz: world pos, w: radius
attribute vec4 iMeta;  // x: ageU (0..1), y: heat (0 soot .. 1 blazing fire), z: spin, w: seed
varying vec2 vUv;
varying vec3 vSunLocal, vBounceLocal;
varying float vAge, vHeat, vSeed, vDist, vViewZ;

void main() {
  if (iMeta.x < 0.0 || iMeta.x >= 1.0 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  // Mild billboard tilt for Houdini pyro puffs (keeps mushroom buoyancy feeling natural!)
  float spin = iMeta.z * 0.35;
  float cs = cos(spin), sn = sin(spin);
  vec2 rp = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs);
  vec3 wp = iPos.xyz + (camR * rp.x + camU * rp.y) * iPos.w;

  // World-space billboard basis so 6-way sun & molten ground-bounce stay 3D-anchored!
  vec3 bR = camR * cs + camU * sn;
  vec3 bU = -camR * sn + camU * cs;
  vec3 bF = normalize(cameraPosition - iPos.xyz);
  float flipX = iMeta.w > 0.5 ? -1.0 : 1.0;

  vec3 Lsun = normalize(uSun);
  vec3 Lbot = normalize(vec3(0.0, -1.0, 0.28));
  vSunLocal = vec3(dot(Lsun, bR) * flipX, dot(Lsun, bU), dot(Lsun, bF));
  vBounceLocal = vec3(dot(Lbot, bR) * flipX, dot(Lbot, bU), dot(Lbot, bF));

  vUv = position.xy * 2.0; // -1..1
  vAge = iMeta.x;
  vHeat = iMeta.y;
  vSeed = iMeta.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const BILLOW_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uT, uFogD;
varying vec2 vUv;
varying vec3 vSunLocal, vBounceLocal;
varying float vAge, vHeat, vSeed, vDist, vViewZ;
${NOISE_GLSL}
${SOFT_DEPTH_GLSL}
${PYRO_FLIPBOOK_GLSL}

void main() {
  float soft = depthFade(vViewZ, 0.95);
  float rad = length(vUv);
  if (rad >= 1.0) discard;

  // A puff of flame alone (vHeat > 1.5): what a small fireball bursts into. Fire that cools from white gold in its
  // heart to red at its ragged edge, thinning away from the edge in as it ages, with no shell of soot
  if (vHeat > 1.5) {
    vec2 fUv = vUv * 0.5 + 0.5;
    if (vSeed > 0.5) fUv.x = 1.0 - fUv.x;
    vec2 lUv = vUv * 1.7 + vec2(vSeed * 13.7, -vAge * 2.4 - uT * 0.7);
    float l1 = fbm3(lUv);
    float l2 = fbm3(lUv * 1.9 + vec2(l1 * 1.3, -l1 * 1.2));
    float shape = (1.0 - rad) * 0.92 + (l1 * 0.55 + l2 * 0.45 - 0.5) * 0.62;      // (tongues: its edge is never round)
    if (uHasPyro > 0.5) {
      PyroSample fs = samplePyroFlipbook(fUv, clamp(0.06 + vAge * 0.80, 0.0, 0.99));
      shape *= mix(0.55, 1.0, smoothstep(0.05, 0.70, fs.pos.a));
    }
    float thin = 0.10 + vAge * 0.60;
    float flameA = smoothstep(thin, thin + 0.22, shape) * smoothstep(0.0, 0.08, vAge) * (1.0 - smoothstep(0.60, 1.0, vAge)) * soft;
    if (flameA <= 0.012) discard;
    float flameT = clamp((shape - thin) * 1.9 + 0.30, 0.0, 1.0) * (1.08 - vAge * 0.62);
    vec3 flameC = fireRamp(clamp(flameT, 0.0, 1.0)) * (1.0 + 0.55 * (1.0 - vAge));
    float flameFog = clamp(1.0 - exp(-vDist * uFogD * 0.42), 0.0, 1.0);
    gl_FragColor = vec4(mix(flameC, uFog, flameFog * 0.15), min(flameA, 0.96));
    return;
  }

  // Dedicated ultra-silky volumetric flight trail smoke (vHeat < 0.0):
  // Gaussian-feathered velvety overlapping puffs -> zero lumpy blobs, zero hard edges!
  if (vHeat < 0.0) {
    float trailHeat = -vHeat;
    vec2 localUv = vUv * 0.5 + 0.5;
    if (vSeed > 0.5) localUv.x = 1.0 - localUv.x;

    vec2 wUv = vUv * 1.45 + vec2(vSeed * 19.3, -vAge * 1.35);
    float w1 = fbm3(wUv);
    float w2 = fbm3(wUv * 1.65 + vec2(w1 * 1.15, -w1 * 0.95));
    float curl = w1 * 0.55 + w2 * 0.45;

    // Soft velvety Gaussian radial envelope + smooth wispy late-life breakup
    float gauss = pow(max(0.0, 1.0 - rad), 1.65);
    float wispBreak = smoothstep(vAge * 0.52, vAge * 0.52 + 0.48, curl * 0.78 + (1.0 - rad) * 0.56);
    float lifeEnv = smoothstep(0.0, 0.14, vAge) * pow(max(0.0, 1.0 - vAge), 1.35);

    float sun6 = 0.5;
    if (uHasPyro > 0.5) {
      float animU = clamp(0.18 + vAge * 0.72, 0.0, 0.99);
      PyroSample s = samplePyroFlipbook(localUv, animU);
      sun6 = evalPyro6Way(s.pos, s.neg, normalize(vSunLocal));
      // Gently blend Pyro silhouette w/ Gaussian feather so puffs fuse seamlessly into one velvet stream!
      gauss *= mix(0.62, 1.0, smoothstep(0.05, 0.75, s.pos.a));
    }

    float alpha = clamp(gauss * wispBreak * lifeEnv * soft * 0.46, 0.0, 0.52);
    if (alpha <= 0.012) discard;

    // Rich deep volcanic charcoal-black trailing smoke w/ subtle molten amber kiss right behind orb!
    vec3 sootDeep = vec3(0.020, 0.018, 0.024);
    vec3 sootMid  = vec3(0.068, 0.062, 0.070);
    vec3 sootLit  = vec3(0.155, 0.145, 0.152);
    vec3 col = mix(sootDeep, sootMid, smoothstep(0.18, 0.58, sun6 * 0.7 + curl * 0.35));
    col = mix(col, sootLit, smoothstep(0.58, 1.02, sun6 * 0.7 + curl * 0.35));
    float warmKiss = trailHeat * pow(max(0.0, 1.0 - vAge * 2.1), 1.6) * (1.0 - rad * 0.75);
    col += vec3(1.10, 0.38, 0.06) * warmKiss * (0.45 + 0.55 * curl);

    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.42), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFog, fg * 0.22), alpha);
    return;
  }

  if (uHasPyro > 0.5) {
    // True Houdini Pyro 32-Frame 6-Way Lit + Optical-Flow Cohesive Dark Volcanic Smoke!
    vec2 localUv = vUv * 0.5 + 0.5;
    if (vSeed > 0.5) localUv.x = 1.0 - localUv.x;
    float animU = clamp(vAge * 0.92 + fract(vSeed * 7.3) * 0.08, 0.0, 0.995);
    PyroSample s = samplePyroFlipbook(localUv, animU);

    // 1) Seamless fusion feathering (merges overlapping billows into ONE unified cloud body!)
    //    + natural organic turbulent breakup into wispy dark tendrils as vAge progresses!
    float radialFeather = smoothstep(1.0, 0.36, rad);
    vec2 wUv = vUv * 2.1 + vec2(vSeed * 17.3, -vAge * 1.6);
    float wCurl = fbm3(wUv);
    float wisp = fbm3(wUv * 1.85 + vec2(wCurl * 1.4, -wCurl * 1.1));
    float breakupThresh = smoothstep(0.32, 0.96, vAge) * 0.72;
    float breakup = smoothstep(breakupThresh, breakupThresh + 0.42, s.pos.a * 0.78 + wisp * 0.42 + s.detail * 0.16);

    float lifeFade = smoothstep(0.0, 0.07, vAge) * (1.0 - smoothstep(0.68, 1.0, vAge));
    float alpha = clamp(s.pos.a * radialFeather * breakup * lifeFade * soft * 0.92, 0.0, 0.92);
    if (alpha <= 0.014) discard;

    // 2) Deep Rich Volcanic Black-Charcoal 6-Way Volumetric Shading!
    float sun6 = evalPyro6Way(s.pos, s.neg, normalize(vSunLocal));
    float bounce6 = evalPyro6Way(s.pos, s.neg, normalize(vBounceLocal));
    float rimBack = s.neg.b;

    vec3 sootDeep = vec3(0.016, 0.015, 0.020);
    vec3 sootMid  = vec3(0.052, 0.048, 0.056);
    vec3 sootLit  = vec3(0.140, 0.132, 0.138);
    vec3 smokeCol = mix(sootDeep, sootMid, smoothstep(0.14, 0.56, sun6));
    smokeCol = mix(smokeCol, sootLit, smoothstep(0.56, 1.06, sun6));
    // Subtle translucent silver-smoke rim only on thin dissolving outer wisps
    smokeCol += vec3(0.065, 0.060, 0.062) * rimBack * smoothstep(0.35, 0.92, sun6) * (0.4 + 0.6 * vAge);

    // 3) Deep Volcanic Crimson-Amber Under-Bounce ONLY on the underside belly (-Y) near blast!
    float underGlow = bounce6 * (0.18 + 0.82 * vHeat) * pow(max(0.0, 1.0 - vAge), 1.35);
    smokeCol += vec3(0.95, 0.24, 0.04) * smoothstep(0.24, 0.92, underGlow) * 0.46;

    // 4) Blazing Molten Core Fire strictly inside hot inner crevices (outer smoke stays dramatic black!)
    float coreCenter = smoothstep(0.88, 0.14, rad) * smoothstep(0.18, 0.84, s.pos.a);
    float crevice = clamp(1.22 - s.detail * 0.72 - sun6 * 0.26, 0.14, 1.18);
    float heatFade = smoothstep(0.38, 0.92, vHeat) * pow(max(0.0, 1.0 - vAge * 1.05), 1.15);
    float pyroTemp = clamp(s.neg.a * heatFade * crevice * (0.34 + 0.66 * coreCenter) * 1.48, 0.0, 1.0);
    float emberMask = smoothstep(0.14, 0.62, pyroTemp) * coreCenter;
    vec3 col = mix(smokeCol, fireRamp(clamp(pyroTemp * 1.18, 0.0, 1.0)), clamp(emberMask, 0.0, 0.96));

    // Keep deep volcanic black dramatic even in bright daytime fog!
    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.45), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFog, fg * 0.22), alpha);
    return;
  }

  // Fallback procedural FBM billow when Pyro flipbook is disabled/loading
  vec2 p = vUv * 1.65 + vec2(vSeed * 19.0, -vAge * 1.4);
  float w = fbm3(p);
  float n = fbm3(p * 1.7 + vec2(w * 1.35, -w * 1.1));
  float erode = smoothstep(0.18 + vAge * 0.56, 0.62 + vAge * 0.24, (1.0 - rad * 0.88) * 0.72 + n * 0.52);
  float lifeFade = smoothstep(0.0, 0.08, vAge) * (1.0 - smoothstep(0.68, 1.0, vAge));
  float alpha = erode * lifeFade * soft * 0.90;
  if (alpha <= 0.015) discard;

  float z = sqrt(max(0.0, 1.0 - rad * rad));
  vec3 N = normalize(vec3(vUv.x, vUv.y, z));
  float sunLit = dot(N, normalize(vec3(0.35, 0.78, 0.52))) * 0.5 + 0.5;

  float fireCore = clamp(vHeat * (1.0 - vAge * 1.05) * (0.45 + 0.85 * n) * (1.0 - rad * 0.62), 0.0, 1.0);
  vec3 sootDark = vec3(0.02, 0.018, 0.024);
  vec3 sootLit  = vec3(0.13, 0.12, 0.125);
  vec3 smokeCol = mix(sootDark, sootLit, smoothstep(0.28, 0.82, sunLit));

  float emberMask = smoothstep(0.24, 0.66, fireCore);
  vec3 col = mix(smokeCol, fireRamp(clamp(fireCore * 1.15, 0.0, 1.0)), emberMask);

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.45), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.24), alpha);
}`;

// ---- 3D2. A strong fireball's small mushroom of fire, painted (burst 'mushroom', 5 Dec 2026: "ไม่ อยากให้ เห็ด เหมือน
// นิวเคลียร์ มัน ดู อลังการไป"; she chose "เห็ดไฟแบบภาพวาด เล็กๆ"). One upright quad turned to the camera about its own
// axis, on which the mushroom is drawn as a shape (a head of eight puffs run together, wider than tall, on a stem flared
// at its foot, fire on the ground) and painted in flat patches with wavering brush edges: white gold, gold, orange, red,
// deep red in each puff's heart outward, then smoke in three tones, each puff lit as a ball from the sun's side. Thrown up
// in a third of a second, its puffs going to smoke from the crown down as it tops out, broken up from the edge in, the
// ground's fire first and the head last (MUSH_LIFE)
const MUSH_VS = /* glsl */`
uniform vec3 uSun;
attribute vec4 iPos;   // xyz: its foot, on the ground; w: its scale
attribute vec4 iMeta;  // x: seconds it has lived, y: its life (s), z: seed
varying vec2 vQ, vSunQ;
varying float vT, vLife, vSeed, vDist, vViewZ;

void main() {
  if (iMeta.x < 0.0 || iMeta.x >= iMeta.y || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 toCam = cameraPosition - iPos.xyz;
  toCam.y = 0.0;
  vec3 F = dot(toCam, toCam) > 1e-6 ? normalize(toCam) : vec3(0.0, 0.0, 1.0);
  vec3 R = normalize(cross(vec3(0.0, 1.0, 0.0), F));
  vec2 q = vec2(position.x * 5.2, (position.y + 0.5) * 4.6 - 0.15);      // metres at scale 1: 5.2 across, from 0.15 under its foot to 4.45 up
  vec3 wp = iPos.xyz + (R * q.x + vec3(0.0, q.y, 0.0)) * iPos.w;
  vec3 L = normalize(uSun);
  vSunQ = normalize(vec2(dot(L, R), max(0.25, L.y)));
  vQ = q;
  vT = iMeta.x;
  vLife = iMeta.y;
  vSeed = iMeta.z;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const MUSH_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD;
varying vec2 vQ, vSunQ;
varying float vT, vLife, vSeed, vDist, vViewZ;
${NOISE_GLSL}
${SOFT_DEPTH_GLSL}

// the head's puffs: where (from the head's middle, in units of its size) and how big. A cauliflower wider than tall
const vec3 PUFFS[8] = vec3[8](
  vec3( 0.00,  0.05, 0.60),
  vec3(-0.62, -0.10, 0.46),
  vec3( 0.64, -0.08, 0.45),
  vec3(-0.40,  0.38, 0.46),
  vec3( 0.38,  0.40, 0.47),
  vec3( 0.02,  0.60, 0.42),
  vec3(-0.95, -0.18, 0.30),
  vec3( 0.95, -0.15, 0.30)
);

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

// painted in flat patches: deep red, red, orange, gold, white gold over what is under (the smoke)
vec3 paint(vec3 under, float T) {
  float e = 0.035;
  vec3 c = mix(under, vec3(0.36, 0.075, 0.035), smoothstep(0.16 - e, 0.16 + e, T));
  c = mix(c, vec3(0.80, 0.16, 0.035), smoothstep(0.32 - e, 0.32 + e, T));
  c = mix(c, vec3(1.22, 0.46, 0.06), smoothstep(0.50 - e, 0.50 + e, T));
  c = mix(c, vec3(1.42, 0.95, 0.32), smoothstep(0.70 - e, 0.70 + e, T));
  return mix(c, vec3(1.70, 1.52, 1.05), smoothstep(0.94 - e, 0.94 + e, T));
}
// smoke, in three flat tones by how much sun it takes
vec3 smokeTone(float lit) {
  float e = 0.035;
  vec3 c = mix(vec3(0.075, 0.066, 0.070), vec3(0.15, 0.135, 0.14), smoothstep(0.42 - e, 0.42 + e, lit));
  return mix(c, vec3(0.27, 0.245, 0.245), smoothstep(0.70 - e, 0.70 + e, lit));
}

void main() {
  float t = vT;
  vec2 q = vQ;
  // (its seed made whole here: a varying is not quite the same at every pixel, and a hash of it was, edges speckled)
  float sd = floor(vSeed * 97.0 + 0.5) * 0.17;
  float flash = 1.25 * (1.0 - smoothstep(0.0, 0.14, t));

  // where its head is and how big (metres at scale 1): thrown up off the ground and slowing, then only drifting;
  // its puffs part a little as it rolls
  float hc = 0.45 + 1.75 * (1.0 - exp(-t / 0.16)) + 0.20 * t;
  float rh = 0.35 + 0.80 * (1.0 - exp(-t / 0.10)) + 0.10 * t;
  float spread = smoothstep(0.10, 1.20, t);

  // the head: its puffs run together, each with a wavering edge, laid over each other as a painter lays them, the lower
  // in front (so where two meet, the line is the front one's round edge, with a little shadow on the one behind); the
  // puff a pixel is on gives its light and its heat
  vec2 p = (q - vec2(0.0, hc)) / rh;
  float dH = 1e5, best = 1e5, front = -1e5, br = 1.0, nr = 1.0;
  vec2 bc = vec2(0.0), nc = vec2(0.0);
  float DK[8], PR[8];
  for (int k = 0; k < 8; k++) {
    vec3 P = PUFFS[k];
    float fk = float(k);
    vec2 c = (P.xy + (vec2(h21(vec2(fk, sd)), h21(vec2(sd, fk + 3.1))) - 0.5) * 0.10) * (1.0 + 0.18 * spread);
    c.y += 0.06 * spread * (P.y + 0.5);
    float r = P.z * (0.94 + 0.12 * h21(vec2(fk * 1.7, sd * 0.3))) * (1.0 + 0.10 * spread);
    vec2 w = p - c;
    float dk = length(w) - r * (1.0 + 0.10 * (fbm3(vec2(atan(w.y, w.x) * 1.3 + fk * 4.0, t * 0.9 + sd)) - 0.5));
    float pr = -c.y + 0.20 * h21(vec2(fk + 7.0, sd));
    DK[k] = dk;
    PR[k] = pr;
    dH = smin(dH, dk, 0.10);
    if (dk < 0.0 && pr > front) { front = pr; bc = c; br = r; }
    if (dk < best) { best = dk; nc = c; nr = r; }
  }
  if (front < -1e4) { bc = nc; br = nr; }
  float behind = 0.0;
  for (int k = 0; k < 8; k++) {
    if (PR[k] > front && DK[k] > 0.0) behind = max(behind, 1.0 - smoothstep(0.0, 0.12, DK[k]));
  }
  float dHead = dH * rh;

  // the stem, drawn up under it as it goes: flared at its foot, opening into the head
  float yt = hc - 0.30 * rh;
  float grow = smoothstep(0.03, 0.18, t);
  float wob = 0.07 * sin(q.y * 2.6 + t * 3.0 + sd) + 0.08 * (fbm3(vec2(q.y * 1.3 - t * 1.5, sd)) - 0.5);
  float ws = (0.30 + 0.30 * exp(-max(q.y, 0.0) / 0.35) + 0.26 * smoothstep(yt - 0.9, yt, q.y)) * grow;
  float dStem = max(abs(q.x - wob) - ws, max(-q.y, q.y - yt));

  // the fire on the ground at its foot, going down as the head goes up
  float rb = 0.85 + 0.55 * (1.0 - exp(-t / 0.08));
  float hb = 0.08 + 0.42 * (1.0 - smoothstep(0.20, 0.75, t));
  float dBase = (length(q / vec2(rb, hb)) - 1.0) * hb;

  float inHead = 1.0 - smoothstep(-0.06, 0.06, dHead - min(dStem, dBase));
  float inBase = (1.0 - inHead) * (1.0 - smoothstep(-0.06, 0.06, dBase - dStem));
  float inStem = 1.0 - inHead - inBase;

  float d = smin(smin(dHead, dStem, 0.26), dBase, 0.30);
  float strokes = mix(fbm3(vec2(q.x * 5.0, q.y * 1.2 - t * 1.6) + sd), fbm3(vec2(q.x * 3.2 + t * 0.3, q.y * 3.2 - t * 0.9) + sd), inHead);
  d += 0.04 * (fbm3(q * vec2(2.6, 1.4) + vec2(sd, -t * 0.8)) - 0.5);      // (a brush's wavering edge)

  // going: broken up into puffs from the edge in, the ground's fire first, then the stem, the head last
  float go = inHead * smoothstep(0.80, vLife, t) + inStem * smoothstep(0.50, 1.00, t) + inBase * smoothstep(0.35, 0.80, t);
  d += go * (0.20 + 1.20 * fbm3(q * 1.9 + vec2(sd * 0.7, -t * 0.4))) * 0.8 * rh;

  // how hot: the head's heart, low in its middle, and a little each puff's own; the crown's puffs going to smoke first
  // and the underside's last; the stem and the ground's fire a little sooner
  vec2 v = (p - bc) / br;
  float inner = clamp(1.0 - length(v), 0.0, 1.0);
  float crownness = clamp(bc.y * 1.2 + 0.3, 0.0, 1.0);
  float cool = 0.70 - 0.28 * crownness;
  float fireH = 1.0 - smoothstep(cool - 0.30, cool + 0.25, t);
  float fireS = 1.0 - smoothstep(0.25, 0.70, t);
  float fireB = 1.0 - smoothstep(0.15, 0.55, t);
  float innerS = clamp(1.0 - abs(q.x - wob) / max(ws, 0.01), 0.0, 1.0);
  float innerB = clamp(-dBase / max(hb, 0.05), 0.0, 1.0);
  float coreHead = clamp(1.0 - length((p - vec2(0.0, -0.08)) / vec2(1.05, 0.78)), 0.0, 1.0);
  float T = inHead * fireH * (0.28 + 0.62 * coreHead + 0.22 * inner + 0.28 * (strokes - 0.5) - 0.22 * behind)
          + inStem * fireS * (0.45 + 0.60 * innerS + 0.30 * (strokes - 0.5))
          + inBase * fireB * (0.50 + 0.60 * innerB + 0.30 * (strokes - 0.5)) + flash;

  // the smoke's light: each puff lit as a ball from the sun's side (the stem and the ground's fire from above)
  vec3 n3 = normalize(vec3(v, sqrt(max(0.0, 1.0 - dot(v, v)))));
  float smokyH = 1.0 - fireH;
  float lit = mix(0.55 + 0.20 * (strokes - 0.5), dot(n3, normalize(vec3(vSunQ, 0.55))) * 0.5 + 0.5 + 0.18 * (strokes - 0.5) - 0.30 * behind * (1.0 - 0.6 * smokyH), inHead);
  vec3 under = smokeTone(lit) + vec3(0.50, 0.14, 0.03) * (1.0 - crownness) * fireH * inHead * (1.0 - n3.y) * 0.5;
  vec3 c = paint(under, T);

  // (as it goes to smoke its edge feathers and it lets the light through: smoke is one soft mass, never lumps with an
  // outline, docs/world-rules.md)
  float smoky = 1.0 - smoothstep(0.10, 0.40, T);
  float a = smoothstep(0.0, mix(0.05, 0.32, smoky), -d);
  if (a <= 0.01) discard;
  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.42), 0.0, 1.0);
  c = mix(c, uFog, fg * 0.2);
  float alpha = a * mix(0.97, 0.74, smoky) * (1.0 - smoothstep(vLife - 0.25, vLife, t)) * depthFade(vViewZ, 0.45);
  if (alpha <= 0.01) discard;
  gl_FragColor = vec4(c, alpha);
}`;

// ---- 3E. Fluid-Painted Anime Post-Explosion Shockwave (Kind 0: Sweeping Translucent Anime Flame-Wind Arcs, Kind 1: Curved Wispy Anime Smoke-Mist Crest)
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

  // Smooth organic anime billowing undulation (fluid & sweeping, never jagged!)
  float lobeA = sin(ang * 3.0 + ph) * 0.52 + sin(ang * 6.0 - ph * 1.4 + iState.x * 2.2) * 0.32 + sin(ang * 10.0 + ph * 2.1) * 0.16;
  float lobeB = cos(ang * 4.0 - ph * 1.2) * 0.55 + cos(ang * 8.0 + ph * 1.9) * 0.30;
  float radSurge = 1.0 + lobeA * (kind < 0.5 ? 0.065 : 0.095) * smoothstep(0.10, 0.80, uv.y);
  float hSurge   = 1.0 + lobeB * (kind < 0.5 ? 0.18 : 0.24) * sin(uv.y * 3.14159265);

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
  float v = vUv.y; // 0 = soft inner trailing mist skirt -> 0.65 = curved crest -> 1 = compressed outer lip
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 1.75);
  float topLit = dot(N, normalize(vec3(0.32, 0.84, 0.44))) * 0.5 + 0.5;
  float soft = depthFade(vViewZ, 0.45);

  // Seamless periodic circular coordinates + 2-stage curl-fluid domain warp (matches vfx-anime-waves.js!)
  vec2 circ = vec2(cos(ang + vSeed * 6.283), sin(ang + vSeed * 6.283));
  vec2 circSlow = vec2(cos(ang - vAge * 0.45 + vSeed * 9.1), sin(ang - vAge * 0.45 + vSeed * 9.1));
  vec2 fCoord = circ * 2.5 + vec2(v * 2.6 - vAge * 3.2, vSeed * 15.7);
  vec2 warp = vec2(fbm3(fCoord) - 0.5, fbm3(fCoord + vec2(4.1, -2.7)) - 0.5);
  float fluidA = fbm3(fCoord * 1.42 + warp * 1.72);
  float fluidB = fbm3(circSlow * 4.4 + warp * 1.25 + vec2(v * 3.6 - vAge * 4.4, vSeed * 7.3));

  if (vKind < 0.5) {
    // ---- MODE 0: Sweeping Translucent Anime Flame-Wind Shock Arcs (Sleek Frieren/Sakuga Kinetic Ring!)
    float vWarp = v + (fluidA - 0.5) * 0.16;
    float edgeFade = smoothstep(0.02, 0.24, v) * (1.0 - smoothstep(0.84, 0.99, v));

    float arcBreak = smoothstep(0.22 + vAge * 0.34, 0.68 + vAge * 0.18, fluidA * 0.68 + fluidB * 0.32);
    float leadArc  = exp(-pow((vWarp - 0.78) * 10.5, 2.0)) * (0.45 + 0.75 * arcBreak);
    float midArc   = exp(-pow((vWarp - 0.54) * 8.5, 2.0)) * smoothstep(0.34 + vAge * 0.28, 0.78, fluidB) * 0.55;

    float rayA = n2(vec2(ang * 9.5 + vSeed * 19.0, v * 1.5 - vAge * 4.8));
    float rayB = n2(vec2(ang * 20.0 - vSeed * 13.0, v * 2.4 - vAge * 7.2));
    float rays = smoothstep(0.46 + vAge * 0.26, 0.82, rayA * 0.58 + rayB * 0.42);
    float veil = smoothstep(0.14, 0.74, v) * (1.0 - smoothstep(0.80, 0.98, v)) * rays * (0.34 + 0.48 * fluidA);

    float lifeFade = smoothstep(0.0, 0.06, vAge) * (1.0 - smoothstep(0.48, 1.0, vAge));
    float density = (leadArc * 0.78 + midArc * 0.46 + veil * 0.52) * edgeFade * (0.72 + 0.36 * fres);
    float alpha = clamp(density * lifeFade * soft, 0.0, 0.74);
    if (alpha <= 0.012) discard;

    vec3 colMist  = vec3(0.92, 0.46, 0.20);
    vec3 colDeep  = vec3(0.72, 0.22, 0.07);
    vec3 colGold  = vec3(1.20, 0.74, 0.24);
    vec3 colCream = vec3(1.36, 1.24, 0.98);

    float hot = clamp(leadArc * 1.05 + midArc * 0.45 + rays * 0.32 * (1.0 - vAge * 0.65), 0.0, 1.0);
    vec3 col = mix(colDeep, colMist, clamp(0.35 + 0.65 * topLit, 0.0, 1.0));
    col = mix(col, colGold, smoothstep(0.24, 0.66, hot));
    col = mix(col, colCream, smoothstep(0.68, 0.96, hot));

    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.58), 0.0, 1.0);
    gl_FragColor = vec4(mix(min(col, vec3(1.36)), uFog, fg * 0.42), alpha);
  } else {
    // ---- MODE 1: Curved 3D Translucent Wispy Anime Smoke-Dust Wave Crest (soft smoky edges + fiery under-glow!)
    float bandEnv = smoothstep(0.02, 0.26, v) * (1.0 - smoothstep(0.62, 0.98, v));
    float smokeDensity = smoothstep(0.18 + vAge * 0.44, 0.74 + vAge * 0.16, fluidA * 0.64 + fluidB * 0.36 + bandEnv * 0.24);
    float vWarp = v + (fluidB - 0.5) * 0.14;
    float crestLip = exp(-pow((vWarp - 0.62) * 9.0, 2.0)) * (0.35 + 0.65 * fluidA) * (1.0 - vAge * 0.55);

    float lifeFade = smoothstep(0.0, 0.07, vAge) * (1.0 - smoothstep(0.56, 1.0, vAge));
    float alpha = clamp((bandEnv * smokeDensity * (0.48 + 0.22 * fres) + crestLip * 0.26) * lifeFade * soft, 0.0, 0.64);
    if (alpha <= 0.012) discard;

    vec3 sShadow = vec3(0.22, 0.19, 0.21);
    vec3 sMid    = vec3(0.46, 0.41, 0.40);
    vec3 sLit    = vec3(0.76, 0.70, 0.66);
    float shade = clamp(topLit * 0.72 + fluidA * 0.36, 0.0, 1.0);
    vec3 col = mix(sShadow, sMid, smoothstep(0.22, 0.58, shade));
    col = mix(col, sLit, smoothstep(0.56, 0.88, shade));

    float innerGlow = (1.0 - vAge * 1.25) * (1.0 - smoothstep(0.14, 0.64, v)) * (0.40 + 0.75 * fluidA);
    vec3 emberCol = mix(vec3(1.06, 0.42, 0.10), vec3(1.30, 0.86, 0.34), smoothstep(0.42, 0.82, innerGlow));
    col = mix(col, emberCol, smoothstep(0.18, 0.62, innerGlow) * 0.82);

    col = mix(col, vec3(0.96, 0.90, 0.82), clamp(crestLip * 0.52 + fres * 0.24, 0.0, 0.65));

    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.65), 0.0, 1.0);
    gl_FragColor = vec4(mix(min(col, vec3(1.30)), uFog, fg * 0.52), alpha);
  }
}`;

// ---- 3G. Houdini RBD Multi-Shape Asymmetric Volcanic Basalt Chunks (Heavy Meteor Slam ONLY!)
const CHUNK_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: scale
attribute vec4 iRot;   // xyz: euler rot, w: alpha
attribute vec4 iShape; // xyz: non-uniform Voronoi aspect, w: heat (0 cooled .. 1 glowing lava crack)
varying vec3 vN, vLocal;
varying float vAlpha, vHeat, vDist;

mat3 rotEuler(vec3 r) {
  float cx = cos(r.x), sx = sin(r.x);
  float cy = cos(r.y), sy = sin(r.y);
  float cz = cos(r.z), sz = sin(r.z);
  return mat3(
    cy * cz, -cy * sz, sy,
    cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy,
    sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy
  );
}

void main() {
  if (iRot.w <= 0.005 || iPos.w <= 0.005) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 lp = position * iShape.xyz;
  lp.x += lp.y * (iShape.z - 0.8) * 0.42;
  mat3 R = rotEuler(iRot.xyz);
  vec3 wp = iPos.xyz + (R * lp) * iPos.w;
  vN = normalize(R * (normal / max(iShape.xyz, vec3(0.2))));
  vLocal = position;
  vAlpha = iRot.w;
  vHeat = iShape.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const CHUNK_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uFogD;
varying vec3 vN, vLocal;
varying float vAlpha, vHeat, vDist;
${NOISE_GLSL}

void main() {
  vec3 N = normalize(vN);
  float diff = dot(N, normalize(uSun)) * 0.5 + 0.5;
  vec3 rock = mix(vec3(0.11, 0.10, 0.11), vec3(0.30, 0.27, 0.25), smoothstep(0.18, 0.85, diff));
  float vein = smoothstep(0.56, 0.82, n2(vLocal.xy * 4.5 + vLocal.z * 3.1));
  vec3 col = mix(rock, vec3(1.38, 0.56, 0.08), vein * vHeat * 0.92);
  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.65), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.5), vAlpha);
}`;

// ---- 3F. Velocity-Stretched Glowing Coal Embers & Flame Sparks (Instanced)
const EMBER_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: size
attribute vec4 iVel;   // xyz: vel, w: alpha (0..1)
attribute vec4 iMeta;  // x: heat (0 dark ash .. 1 blazing spark), y: seed
varying vec2 vUv;
varying float vAlpha, vHeat, vDist;

void main() {
  if (iVel.w <= 0.004 || iPos.w <= 0.002) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 vel = iVel.xyz;
  float spd = length(vel);
  vec3 dir = spd > 0.05 ? vel / spd : vec3(0.0, 1.0, 0.0);
  vec3 toCam = normalize(cameraPosition - iPos.xyz);
  vec3 side = cross(toCam, dir);
  float sl = length(side);
  side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);

  float stretch = 1.0 + min(4.2, spd * 0.22) * iMeta.x;
  vec3 wp = iPos.xyz + side * (position.x * iPos.w) + dir * (position.y * iPos.w * stretch);
  vUv = position.xy * 2.0;
  vAlpha = iVel.w;
  vHeat = iMeta.x;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const EMBER_FS = /* glsl */`
uniform float uFogD;
varying vec2 vUv;
varying float vAlpha, vHeat, vDist;

void main() {
  float r = length(vUv);
  if (r >= 1.0) discard;
  float core = pow(max(0.0, 1.0 - r), 1.9);
  vec3 col = mix(vec3(0.95, 0.32, 0.05), vec3(1.52, 1.32, 0.72), clamp(vHeat * 0.7 + core * 0.5, 0.0, 1.0));
  float atten = exp(-vDist * uFogD * 0.35);
  gl_FragColor = vec4(col * core * vAlpha * atten, clamp(core * vAlpha, 0.0, 1.0));
}`;

// ============================================================================
// 4. Factory: createVfxFireball
// ============================================================================
export function createVfxFireball({
  heightAt = () => 0,
  fog = { colour: [0.83, 0.86, 0.90], density: 0.011 },
  sunDir = new THREE.Vector3(0.42, 0.80, 0.44).normalize(),
  seed = 20261221,
  ribbons = null,
  onCast = null,
  onFly = null,
  onImpact = null,
} = {}) {
  const rng = mulberry32(seed);
  const object = new THREE.Group();
  object.name = 'vfx-fireball-root';

  const fogCol = fog.colour?.isColor ? fog.colour.clone() : new THREE.Color(...(fog.colour || [0.83, 0.86, 0.90]));
  const uTime = { value: 0 };
  const uFog = { value: fogCol };
  const uFogD = { value: fog.density ?? 0.011 };
  const uSun = { value: sunDir.clone().normalize() };
  const uDepthTex = { value: null };
  const uHasDepth = { value: 0 };
  const uCamNear = { value: 0.15 };
  const uCamFar = { value: 260 };
  const uRes = { value: new THREE.Vector2(1, 1) };

  // ---- Instanced Pool Builders
  const MAX_ORBS = 10;
  const MAX_SIGILS = 10;
  const MAX_BILLOWS = 240;
  const MAX_COLLARS = 18;
  const MAX_EMBERS = 220;
  const MAX_CHUNKS = 64;
  const MAX_MUSH = 4;
  const MUSH_LIFE = 1.4;      // s: the painted mushroom's whole life

  function makeInstanced(baseGeo, attrs, mat, renderOrder) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = baseGeo.index;
    geo.setAttribute('position', baseGeo.attributes.position);
    if (baseGeo.attributes.normal) geo.setAttribute('normal', baseGeo.attributes.normal);
    if (baseGeo.attributes.uv) geo.setAttribute('uv', baseGeo.attributes.uv);
    const arrays = {};
    const buffers = {};
    for (const [name, count, stride] of attrs) {
      const arr = new Float32Array(count * stride);
      const buf = new THREE.InstancedBufferAttribute(arr, stride).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, buf);
      arrays[name] = arr;
      buffers[name] = buf;
    }
    geo.instanceCount = 0;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    mesh.visible = false;
    object.add(mesh);
    return { geo, mesh, arrays, buffers };
  }

  // 1) Boiling Solar-Magma Core Spheres
  const coreBase = new THREE.SphereGeometry(1, 24, 18);
  const coreLayer = makeInstanced(
    coreBase,
    [['iPos', MAX_ORBS, 4], ['iDir', MAX_ORBS, 4], ['iMeta', MAX_ORBS, 4]],
    new THREE.ShaderMaterial({
      uniforms: { uT: uTime, uFog, uFogD },
      vertexShader: CORE_VS,
      fragmentShader: CORE_FS,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide,
    }),
    5,
  );

  // 2) Swept Dark-Rimmed Curl-Fluid Flame Mantle
  const mantleBase = buildFlameMantleGeo(34, 20);
  const mantleLayer = makeInstanced(
    mantleBase,
    [['iPos', MAX_ORBS, 4], ['iDir', MAX_ORBS, 4], ['iMeta', MAX_ORBS, 4]],
    new THREE.ShaderMaterial({
      uniforms: { uT: uTime, uFog, uFogD },
      vertexShader: MANTLE_VS,
      fragmentShader: MANTLE_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
    }),
    6,
  );

  // 3) Arcane Solar-Rune Charge Sigils
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const sigilLayer = makeInstanced(
    quadGeo,
    [['iPos', MAX_SIGILS, 4], ['iAxis', MAX_SIGILS, 4], ['iState', MAX_SIGILS, 4]],
    new THREE.ShaderMaterial({
      uniforms: { uT: uTime, uFogD },
      vertexShader: SIGIL_VS,
      fragmentShader: SIGIL_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
    7,
  );

  // 4) Rolling Fire-to-Soot Comet Plumes & Houdini 6-Way Pyro Explosion Billows (+ Unreal DepthFade!)
  const pyro = loadPyroFlipbook();
  const billowQuad = new THREE.PlaneGeometry(1, 1);
  const billowLayer = makeInstanced(
    billowQuad,
    [['iPos', MAX_BILLOWS, 4], ['iMeta', MAX_BILLOWS, 4]],
    new THREE.ShaderMaterial({
      uniforms: pyro.bind({ uT: uTime, uSun, uFog, uFogD, uDepthTex, uHasDepth, uCamNear, uCamFar, uRes }),
      vertexShader: BILLOW_VS,
      fragmentShader: BILLOW_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
    }),
    4,
  );

  // 4b) A strong fireball's small mushroom of fire, painted (MUSH_VS / MUSH_FS: one upright quad each; drawn after the
  // crater's smoke, vfx-smoke-aftermath.js's plume (6, 7), so that its head of fire is not muddied by the column rising
  // through it, and before that module's soot and motes (8, 9))
  const mushLayer = makeInstanced(
    billowQuad,
    [['iPos', MAX_MUSH, 4], ['iMeta', MAX_MUSH, 4]],
    new THREE.ShaderMaterial({
      uniforms: { uSun, uFog, uFogD, uDepthTex, uHasDepth, uCamNear, uCamFar, uRes },
      vertexShader: MUSH_VS,
      fragmentShader: MUSH_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
    }),
    7.5,
  );

  // 5) Curved 3D Fluid-Painted Anime Post-Explosion Shockwave Rings (+ Unreal DepthFade!)
  const collarBase = buildBlastCollarGeo(72);
  const collarLayer = makeInstanced(
    collarBase,
    [['iPos', MAX_COLLARS, 4], ['iState', MAX_COLLARS, 4]],
    new THREE.ShaderMaterial({
      uniforms: { uT: uTime, uFog, uFogD, uDepthTex, uHasDepth, uCamNear, uCamFar, uRes },
      vertexShader: COLLAR_VS,
      fragmentShader: COLLAR_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
    }),
    5,
  );

  // 6) Glowing Coal Embers & Sparks
  const emberLayer = makeInstanced(
    billowQuad,
    [['iPos', MAX_EMBERS, 4], ['iVel', MAX_EMBERS, 4], ['iMeta', MAX_EMBERS, 4]],
    new THREE.ShaderMaterial({
      uniforms: { uFogD },
      vertexShader: EMBER_VS,
      fragmentShader: EMBER_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
    8,
  );

  // 7) Houdini RBD Asymmetric Volcanic Basalt Chunks (Heavy Meteor Slam ONLY!)
  const chunkBase = new THREE.DodecahedronGeometry(1, 0);
  const chunkLayer = makeInstanced(
    chunkBase,
    [['iPos', MAX_CHUNKS, 4], ['iRot', MAX_CHUNKS, 4], ['iShape', MAX_CHUNKS, 4]],
    new THREE.ShaderMaterial({
      uniforms: { uSun, uFog, uFogD },
      vertexShader: CHUNK_VS,
      fragmentShader: CHUNK_FS,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide,
    }),
    5,
  );

  // ---- Active Pools
  const orbs = [];
  const sigils = [];
  const billows = [];
  const collars = [];
  const embers = [];
  const chunks = [];
  const mushes = [];
  const sched = []; // delayed actions for staggered volley

  function spawnBillow(x, y, z, vx, vy, vz, r0, r1, life, heat, drag = 1.6) {
    if (billows.length >= MAX_BILLOWS) billows.shift();
    billows.push({
      x, y, z, vx, vy, vz,
      r0, r1, age: 0, life,
      heat, drag,
      spin: rng() * TAU,
      spinV: (rng() - 0.5) * 2.2,
      seed: rng(),
    });
  }

  function spawnEmber(x, y, z, vx, vy, vz, size, life, heat = 1.0, grav = 4.2) {
    if (embers.length >= MAX_EMBERS) embers.shift();
    embers.push({ x, y, z, vx, vy, vz, size, age: 0, life, heat, grav, seed: rng() });
  }

  function spawnCollar(x, y, z, r0, r1, h0, h1, life, kind = 0) {
    if (collars.length >= MAX_COLLARS) collars.shift();
    collars.push({ x, y, z, r0, r1, h0, h1, age: 0, life, kind, spin: rng() * TAU, seed: rng() * 0.95 });
  }

  function spawnSigil(pos, dir, rTarget, life, tier = 0) {
    if (sigils.length >= MAX_SIGILS) sigils.shift();
    sigils.push({
      x: pos[0], y: pos[1], z: pos[2],
      dx: dir[0], dy: dir[1], dz: dir[2],
      rTarget, age: 0, life, tier,
      spin: rng() * TAU,
      seed: rng(),
    });
  }

  // A strong fireball's own (the charged one's meteor: opts.burst 'mushroom'): a small mushroom of fire, painted (5 Dec
  // 2026, of the baked mushroom cloud made small for it: "ไม่ อยากให้ เห็ด เหมือน นิวเคลียร์ มัน ดู อลังการไป"; she
  // chose "เห็ดไฟแบบภาพวาด เล็กๆ"): flame bursting over the ground, and the mushroom painted (MUSH_FS): a round head of
  // fire thrown up on a short stem in a third of a second, its fire going to smoke as it tops out, gone in MUSH_LIFE.
  // No rolled rim, no ring of dust, nothing baked. Its size: sc 1.65 (the meteor's), its head about 3.9 m up at most
  function mushroom(ix, gy, iz, sc) {
    const m = sc / 1.65;
    // flame bursting over the ground
    for (let i = 0; i < 6; i++) {
      const th = (i / 6) * TAU + (rng() - 0.5) * 0.8;
      const spd = (1.6 + rng() * 1.4) * m;
      spawnBillow(
        ix + Math.cos(th) * 0.30 * m, gy + (0.25 + rng() * 0.30) * m, iz + Math.sin(th) * 0.30 * m,
        Math.cos(th) * spd, (0.8 + rng() * 0.8) * m, Math.sin(th) * spd,
        1.30 * m, (3.20 + rng() * 0.60) * m, 0.30 + rng() * 0.12, 2.0, 3.2,
      );
    }
    // the mushroom itself, painted
    if (mushes.length >= MAX_MUSH) mushes.shift();
    mushes.push({ x: ix, y: gy, z: iz, scale: m, age: 0, life: MUSH_LIFE, seed: rng() });
    // one arc of flame-wind over the ground (no smoke-mist crest: no ring of dust)
    spawnCollar(ix, gy + 0.05, iz, 0.68 * sc, 4.45 * sc, 0.24 * sc, 0.72 * sc, 0.54 + sc * 0.14, 0);
  }

  // the explosion's mass of smoke and its shock arcs: an ordinary landing's, and blast's
  function explosionMass(ix, iy, iz, gy, sc) {
    // 1) Cohesive Unified Houdini Pyro Explosion Mass:
    //    (A) Tight inner molten heart -> (B) Heavy overlapping dark-black soot dome -> (C) Rising breaking-apart crown!
    const coreCount = Math.round(7 * Math.min(1.6, sc));
    for (let i = 0; i < coreCount; i++) {
      const th = (i / coreCount) * TAU + (rng() - 0.5) * 0.6;
      const spd = (0.45 + rng() * 0.95) * sc;
      spawnBillow(
        ix + Math.cos(th) * 0.22 * sc,
        iy + 0.30 + rng() * 0.45 * sc,
        iz + Math.sin(th) * 0.22 * sc,
        Math.cos(th) * spd,
        (0.95 + rng() * 1.15) * sc,
        Math.sin(th) * spd,
        0.95 * sc,
        2.65 * sc,
        (0.62 + rng() * 0.26) * Math.min(1.35, 0.82 + sc * 0.28),
        0.92 + rng() * 0.08,
        3.1,
      );
    }
    const domeCount = Math.round(14 * Math.min(1.6, sc));
    for (let i = 0; i < domeCount; i++) {
      // Fibonacci-jittered hemisphere so overlapping billows fuse into ONE seamless rolling body!
      const th = i * 2.39996 + (rng() - 0.5) * 0.35;
      const ph = Math.acos(1 - ((i + 0.5) / domeCount) * 0.82);
      const spd = (0.85 + rng() * 1.65) * sc;
      const vx = Math.cos(th) * Math.sin(ph) * spd;
      const vy = Math.cos(ph) * spd * 1.05 + 0.85 * sc;
      const vz = Math.sin(th) * Math.sin(ph) * spd;
      spawnBillow(
        ix + Math.cos(th) * Math.sin(ph) * 0.38 * sc,
        gy + 0.38 + Math.cos(ph) * 0.52 * sc,
        iz + Math.sin(th) * Math.sin(ph) * 0.38 * sc,
        vx, vy, vz,
        (1.08 + rng() * 0.28) * sc,
        (3.45 + rng() * 0.85) * sc,
        (1.55 + rng() * 0.65) * Math.min(1.35, 0.80 + sc * 0.30),
        0.10 + rng() * 0.20, // deep volcanic charcoal-black outer shell!
        2.9,
      );
    }
    // Rising cohesive mushroom crown that slowly drifts & breaks apart into natural wisps
    for (let i = 0; i < 6; i++) {
      const a = i * 2.39996 + rng() * 0.4;
      const rad = (0.18 + rng() * 0.42) * sc;
      spawnBillow(
        ix + Math.cos(a) * rad, gy + 0.45 + i * 0.24 * sc, iz + Math.sin(a) * rad,
        Math.cos(a) * (0.45 + rng() * 0.45) * sc,
        (1.45 + i * 0.28) * sc,
        Math.sin(a) * (0.45 + rng() * 0.45) * sc,
        0.92 * sc, (3.25 + rng() * 0.65) * sc,
        1.85 + rng() * 0.65,
        0.06 + rng() * 0.12,
        1.85,
      );
    }

    // 2) Dual-Layer Fluid-Painted Anime Post-Explosion Shockwaves (airy smoke-mist crest + sweeping translucent flame-wind shock arcs!)
    spawnCollar(ix, gy + 0.04, iz, 0.55 * sc, 3.65 * sc, 0.36 * sc, 1.06 * sc, 0.92 + sc * 0.20, 1);
    spawnCollar(ix, gy + 0.05, iz, 0.68 * sc, 4.45 * sc, 0.24 * sc, 0.72 * sc, 0.54 + sc * 0.14, 0);
    if (sc >= 1.25) {
      // Giant meteor adds a fast wide outer anime wind-flame shock echo!
      spawnCollar(ix, gy + 0.06, iz, 1.05 * sc, 5.25 * sc, 0.28 * sc, 0.62 * sc, 0.72, 0);
    }
  }

  function detonate(orb, silent = false) {
    const ix = orb.x, iz = orb.z;
    const gy = heightAt(ix, iz);
    const iy = Math.max(gy + 0.15, orb.y);
    const sc = orb.blastScale;

    if (orb.burst === 'small') {
      // A small fireball: it bursts into a puff of flame (heat 2: flame alone), a few tongues going up, one small
      // ring of flame-wind over the ground, a handful of sparks, and one wisp of smoke after: half a second of it
      for (let i = 0; i < 5; i++) {
        const th = (i / 5) * TAU + (rng() - 0.5) * 0.9;
        const spd = (0.5 + rng() * 1.0) * sc;
        spawnBillow(
          ix + Math.cos(th) * 0.16 * sc, iy + (0.05 + rng() * 0.30) * sc, iz + Math.sin(th) * 0.16 * sc,
          Math.cos(th) * spd, (0.5 + rng() * 1.0) * sc, Math.sin(th) * spd,
          0.90 * sc, (2.40 + rng() * 0.50) * sc, 0.36 + rng() * 0.14, 2.0, 2.8,
        );
      }
      for (let i = 0; i < 3; i++) {
        const a = rng() * TAU;
        spawnBillow(
          ix + Math.cos(a) * 0.10 * sc, iy + (0.25 + i * 0.16) * sc, iz + Math.sin(a) * 0.10 * sc,
          Math.cos(a) * 0.3 * sc, (1.7 + rng() * 0.8) * sc, Math.sin(a) * 0.3 * sc,
          0.72 * sc, (1.75 + rng() * 0.40) * sc, 0.44 + rng() * 0.18, 2.0, 2.2,
        );
      }
      // (its wisp of smoke comes when the flame has thinned: made with it, it stood in the flame's heart as a black ball)
      const wx = ix + (rng() - 0.5) * 0.2 * sc, wz = iz + (rng() - 0.5) * 0.2 * sc, wy = iy + 0.75 * sc;
      sched.push({ delay: 0.30, fn: () => spawnBillow(wx, wy, wz, 0, 0.9 * sc, 0, 0.70 * sc, 1.70 * sc, 0.75, -0.12, 1.6) });
      spawnCollar(ix, gy + 0.04, iz, 0.25 * sc, 1.50 * sc, 0.12 * sc, 0.40 * sc, 0.36, 0);
      const sparks = Math.round(12 * Math.min(1.4, sc));
      for (let i = 0; i < sparks; i++) {
        const a = rng() * TAU;
        const spd = (1.4 + rng() * 3.6) * sc;
        spawnEmber(
          ix + Math.cos(a) * 0.15 * sc, iy + 0.15, iz + Math.sin(a) * 0.15 * sc,
          Math.cos(a) * spd, (1.8 + rng() * 3.6) * sc, Math.sin(a) * spd,
          0.050 + rng() * 0.045, 0.40 + rng() * 0.50, 0.55 + rng() * 0.45, 8.5,
        );
      }
      landed(orb, ix, gy, iz, sc, silent, true);
      return;
    }
    if (orb.burst === 'mushroom') mushroom(ix, gy, iz, sc);
    else explosionMass(ix, iy, iz, gy, sc);

    // 3) Radial glowing coal sparks & embers fountain!
    const spCount = Math.round(32 * Math.min(1.9, sc));
    for (let i = 0; i < spCount; i++) {
      const a = rng() * TAU;
      const spd = (2.8 + rng() * 8.5) * sc;
      const vy = (2.4 + rng() * 7.2) * sc;
      spawnEmber(
        ix + Math.cos(a) * 0.35 * sc, iy + 0.35, iz + Math.sin(a) * 0.35 * sc,
        Math.cos(a) * spd, vy, Math.sin(a) * spd,
        (0.065 + rng() * 0.085) * Math.min(1.4, 0.8 + sc * 0.35),
        0.65 + rng() * 0.95,
        0.55 + rng() * 0.45,
        8.5,
      );
    }

    // 4) Houdini RBD multi-shape volcanic basalt chunks (ONLY on heavy Meteor slams!)
    if (sc >= 1.25) {
      const shapes = [
        [1.35, 0.48, 0.92], // flat crater slab
        [0.62, 1.32, 0.70], // jagged spike chunk
        [1.15, 0.85, 0.65], // beveled wedge
        [0.88, 0.74, 1.18], // chunky rock block
      ];
      for (let i = 0; i < 18; i++) {
        if (chunks.length >= MAX_CHUNKS) chunks.shift();
        const a = rng() * TAU;
        const spd = (2.6 + rng() * 6.8) * sc;
        const vy = (3.6 + rng() * 6.2) * sc;
        const sh = shapes[i % shapes.length];
        chunks.push({
          x: ix + Math.cos(a) * (0.4 + rng() * 0.9) * sc,
          y: gy + 0.25 + rng() * 0.4,
          z: iz + Math.sin(a) * (0.4 + rng() * 0.9) * sc,
          vx: Math.cos(a) * spd, vy, vz: Math.sin(a) * spd,
          size: (0.11 + rng() * 0.14) * sc,
          sx: sh[0] * (0.85 + rng() * 0.3), sy: sh[1] * (0.85 + rng() * 0.3), sz: sh[2] * (0.85 + rng() * 0.3),
          rx: rng() * TAU, ry: rng() * TAU, rz: rng() * TAU,
          rvx: (rng() - 0.5) * 12, rvy: (rng() - 0.5) * 12, rvz: (rng() - 0.5) * 12,
          age: 0, life: 2.2 + rng() * 1.1, settled: false,
        });
      }
    }

    landed(orb, ix, gy, iz, sc, silent, false);
  }

  // it has landed: its trails end, and the caller is told (small: it burst small, a puff of flame: opts.burst)
  function landed(orb, ix, gy, iz, sc, silent, small) {
    if (ribbons) {
      if (orb.ribbonId) { ribbons.end(orb.ribbonId); orb.ribbonId = 0; }
      if (orb.smokeRibbonId) { ribbons.end(orb.smokeRibbonId); orb.smokeRibbonId = 0; }
    }

    if (onImpact && !silent) {
      onImpact([ix, gy, iz], {
        kind: orb.kind,
        radius: small ? 1.4 * sc : 3.4 * sc,
        scale: sc,
        heavy: !small && sc >= 1.25,
        small,
      });
    }
  }

  /** Detonate at a spot with no orb flown there (a skill that lands something of its own, as vfx-sunfall.js does):
   *  the same explosion mass, shock arcs, embers and chunks. silent: onImpact is not called (the caller composes the rest). */
  function blast(pos, { scale = 1.0, kind = 'blast', silent = false } = {}) {
    detonate({ x: pos[0], y: pos[1], z: pos[2], blastScale: scale, kind, ribbonId: 0, smokeRibbonId: 0 }, silent);
  }

  /** Low-level launch primitive: charge at origin -> fly toward target -> detonate! */
  function launch(origin, target, {
    kind = 'quick',
    chargeTime = 0.22,
    radius = 0.44,
    speed = 15.5,
    arcLift = 0.35,
    blastScale = 1.0,
    sigilScale = 1.0,
    tier = 0,
    burst = null,
  } = {}) {
    if (orbs.length >= MAX_ORBS) orbs.shift();
    const ox = origin[0], oy = origin[1], oz = origin[2];
    const tx = target[0], ty = target[1], tz = target[2];
    const dx = tx - ox, dy = ty - oy, dz = tz - oz;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const fx = dx / dist, fy = dy / dist, fz = dz / dist;

    // Open solar fire-rune sigil right in front of caster's palm!
    const sigPos = [ox + fx * 0.22, oy + fy * 0.22, oz + fz * 0.22];
    spawnSigil(sigPos, [fx, fy, fz], Math.min(1.22, Math.max(0.78, radius * 1.65 * sigilScale)), chargeTime + 0.40, tier);
    if (tier >= 1) {
      // Counter-depth secondary outer mandala for Charged Giant Meteor!
      spawnSigil([ox + fx * 0.55, oy + fy * 0.55 + 0.10, oz + fz * 0.55], [fx, fy, fz], Math.min(1.48, radius * 1.45 * sigilScale), chargeTime + 0.46, 1);
    }

    const flightDur = clamp(dist / Math.max(4, speed), 0.18, 1.8);
    orbs.push({
      kind,
      ox, oy, oz, tx, ty, tz,
      x: ox, y: oy, z: oz,
      fx, fy, fz,
      chargeTime,
      flightDur,
      arcLift,
      radius,
      blastScale,
      burst,
      tier,
      age: 0,
      launched: false,
      done: false,
      ribbonId: 0,
      smokeRibbonId: 0,
      trailAcc: 0,
      heatAcc: 0,
      spin: rng() * TAU,
      seed: rng(),
    });

    if (onCast) {
      onCast(origin, [fx, fy, fz], { kind, radius, tier, heavy: tier >= 1 });
    }
  }

  // ---- 3 Curated Isekai Fireball Presets
  function quick(origin, target, { scale = 1.0, burst = null } = {}) {
    launch(origin, target, {
      kind: 'quick',
      chargeTime: 0.24,
      radius: 0.46 * scale,
      speed: 14.2,
      arcLift: 0.28,
      blastScale: 1.0 * scale,
      sigilScale: 1.0,
      tier: 0,
      burst,
    });
  }

  function meteor(origin, target, { scale = 1.0, burst = null } = {}) {
    launch(origin, target, {
      kind: 'meteor',
      chargeTime: 0.96,
      radius: 1.02 * scale,
      speed: 11.2,
      arcLift: 0.95,
      blastScale: 1.65 * scale,
      sigilScale: 1.18,
      tier: 1,
      burst,
    });
  }

  // origins (optional): where each shot is made, one for each target (her palm as it strikes: vfx-gym.html's fire
  // casts); without them they stand in a row over origin
  function volley(origin, targets, { scale = 1.0, origins = null, burst = null } = {}) {
    const list = Array.isArray(targets) && targets.length
      ? targets
      : [[0, 1.0, -3.4], [-2.5, 1.0, -2.8], [2.5, 1.0, -2.8], [-4.5, 1.0, -1.8], [4.5, 1.0, -1.8]];
    const ox = origin[0], oy = origin[1], oz = origin[2];
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      const sideOff = (i - (list.length - 1) * 0.5) * 0.42;
      const liftOff = (i % 2 === 0 ? 0.15 : 0.45);
      const at = origins && origins[i] ? origins[i] : [ox + sideOff, oy + liftOff, oz];
      sched.push({
        delay: i * 0.19,
        fn: () => launch(
          at,
          t,
          {
            kind: 'volley',
            chargeTime: 0.18,
            radius: 0.38 * scale,
            speed: 14.8,
            arcLift: 0.55 + (i % 2) * 0.35,
            blastScale: 0.85 * scale,
            sigilScale: 0.88,
            tier: 0,
            burst,
          },
        ),
      });
    }
  }

  // ---- Simulation Update & GPU Buffer Upload
  function update(dt, camera) {
    uTime.value += dt;

    // 1) Process scheduled volley launches
    for (let i = sched.length - 1; i >= 0; i--) {
      sched[i].delay -= dt;
      if (sched[i].delay <= 0) {
        const s = sched.splice(i, 1)[0];
        s.fn();
      }
    }

    // 2) Step active fireballs (Charge -> Flight -> Detonate)
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      o.age += dt;
      o.spin += dt * (o.launched ? 6.5 : 3.2);

      if (o.age < o.chargeTime) {
        // Charging at palm: inward suction embers + growing boiling orb + Sakuga pre-launch pinch!
        const cu = clamp(o.age / Math.max(0.01, o.chargeTime), 0, 1);
        const pinch = o.tier >= 1 && cu > 0.84 ? (cu - 0.84) / 0.16 : 0;
        const pinchEase = pinch * pinch;
        const recoil = -0.22 * pinchEase;
        o.x = o.ox + o.fx * (0.28 + 0.20 * cu + recoil);
        o.y = o.oy + o.fy * (0.28 + 0.20 * cu + recoil);
        o.z = o.oz + o.fz * (0.28 + 0.20 * cu + recoil);
        const growR = 0.22 + 0.84 * Math.pow(Math.min(1, cu / 0.86), 0.65);
        o.curR = o.radius * (growR * (1.0 - 0.22 * pinchEase));
        o.stretch = 0.0;
        o.alpha = Math.min(1, cu * 3.0);

        o.trailAcc += dt * (o.tier >= 1 ? 26 : 12);
        while (o.trailAcc >= 1) {
          o.trailAcc -= 1;
          const a = rng() * TAU, el = (rng() - 0.4) * 2.0;
          const dist = o.radius * (2.4 + rng() * 1.8);
          const sx = o.x + Math.cos(a) * dist;
          const sy = o.y + el * o.radius * 1.4;
          const sz = o.z + Math.sin(a) * dist;
          spawnEmber(sx, sy, sz, (o.x - sx) * 3.4, (o.y - sy) * 3.4, (o.z - sz) * 3.4, 0.065, 0.34, 0.95, 0.0);
        }
        // Subtle heat-shimmer pulse during giant charge
        o.heatAcc += dt;
        if (o.tier >= 1 && o.heatAcc >= 0.32 && onFly) {
          o.heatAcc = 0;
          onFly([o.x, o.y, o.z], [o.fx, o.fy, o.fz], { kind: o.kind, radius: o.curR, charging: true });
        }
      } else {
        // Launch beat!
        if (!o.launched) {
          o.launched = true;
          o.ox = o.x; o.oy = o.y; o.oz = o.z;
          o.heatAcc = 0;
          if (ribbons) {
            o.ribbonId = ribbons.begin({
              palette: 'fire',
              width: o.radius * (o.tier >= 1 ? 1.85 : 1.48),
              life: o.tier >= 1 ? 0.58 : 0.42,
              minStep: 0.14,
            });
            ribbons.push(o.ribbonId, [o.x, o.y, o.z]);
          }
          if (onFly) onFly([o.x, o.y, o.z], [o.fx, o.fy, o.fz], { kind: o.kind, radius: o.radius, launching: true, left: o.flightDur });
        }
        const fu = clamp((o.age - o.chargeTime) / o.flightDur, 0, 1);
        const prevX = o.x, prevY = o.y, prevZ = o.z;
        // Slight anime arc + accelerating punch
        const ease = fu < 0.25 ? fu * 0.9 + 0.1 * fu * fu : fu;
        o.x = lerp(o.ox, o.tx, ease);
        o.z = lerp(o.oz, o.tz, ease);
        o.y = lerp(o.oy, o.ty, ease) + Math.sin(fu * Math.PI) * o.arcLift;

        const vx = (o.x - prevX) / Math.max(1e-4, dt);
        const vy = (o.y - prevY) / Math.max(1e-4, dt);
        const vz = (o.z - prevZ) / Math.max(1e-4, dt);
        const vl = Math.hypot(vx, vy, vz);
        if (vl > 0.1) { o.fx = vx / vl; o.fy = vy / vl; o.fz = vz / vl; }

        o.curR = o.radius * (1.0 + Math.sin(fu * Math.PI) * 0.12);
        o.stretch = 1.0;
        o.alpha = 1.0;
        if (o.ribbonId && ribbons) ribbons.push(o.ribbonId, [o.x, o.y, o.z]);

        // Dense sub-stepped silky volumetric dark volcanic smoke trail (negative heat = velvety trail mode!) + embers
        o.trailAcc += dt * (o.tier >= 1 ? 92 : 70);
        const steps = Math.floor(o.trailAcc);
        if (steps > 0) {
          o.trailAcc -= steps;
          for (let sIdx = 0; sIdx < steps; sIdx++) {
            const sf = (sIdx + 0.5) / steps;
            const bx = lerp(prevX, o.x, sf);
            const by = lerp(prevY, o.y, sf);
            const bz = lerp(prevZ, o.z, sf);
            const jx = (rng() - 0.5) * o.curR * 0.16;
            const jy = (rng() - 0.5) * o.curR * 0.16;
            const jz = (rng() - 0.5) * o.curR * 0.16;
            spawnBillow(
              bx - o.fx * o.curR * 0.45 + jx,
              by - o.fy * o.curR * 0.45 + jy,
              bz - o.fz * o.curR * 0.45 + jz,
              -o.fx * 0.65 + (rng() - 0.5) * 0.24,
              0.38 + rng() * 0.34,
              -o.fz * 0.65 + (rng() - 0.5) * 0.24,
              o.curR * 0.36, o.curR * 2.05,
              0.68 + rng() * 0.28,
              -0.62, // negative = ultra-silky Gaussian-feathered volumetric trail smoke!
              2.6,
            );
            if (rng() < 0.34) {
              spawnEmber(
                bx - o.fx * o.curR * 0.45 + jx * 2.5,
                by + jy * 2.5,
                bz - o.fz * o.curR * 0.45 + jz * 2.5,
                -o.fx * (2.2 + rng() * 2.8) + (rng() - 0.5) * 1.6,
                0.4 + rng() * 1.4,
                -o.fz * (2.2 + rng() * 2.8) + (rng() - 0.5) * 1.6,
                0.048 + rng() * 0.040,
                0.42 + rng() * 0.42,
                0.94,
                3.6,
              );
            }
          }
        }

        // Periodic heat-haze distortion cones along flight path!
        o.heatAcc += dt;
        if (o.heatAcc >= 0.16 && onFly) {
          o.heatAcc = 0;
          onFly([o.x, o.y, o.z], [o.fx, o.fy, o.fz], { kind: o.kind, radius: o.curR, flying: true, left: (1 - fu) * o.flightDur });
        }

        if (fu >= 1.0) {
          detonate(o);
          orbs.splice(i, 1);
        }
      }
    }

    // 3) Step sigils
    for (let i = sigils.length - 1; i >= 0; i--) {
      const s = sigils[i];
      s.age += dt;
      s.spin += dt * (s.tier >= 1 ? 1.8 : 2.8);
      if (s.age >= s.life) sigils.splice(i, 1);
    }

    // 4) Step rolling billows (tight unified expansion -> gentle late curl-wind dispersion!)
    for (let i = billows.length - 1; i >= 0; i--) {
      const b = billows[i];
      b.age += dt;
      if (b.age >= b.life) { billows.splice(i, 1); continue; }
      const u = b.age / b.life;
      const damp = Math.exp(-b.drag * dt);
      const curlDisp = u * u * 0.55;
      const ang = b.seed * TAU + uTime.value * 0.9;
      b.vx = b.vx * damp + Math.cos(ang) * curlDisp * dt;
      b.vy = b.vy * damp + (0.62 - u * 0.25) * dt;
      b.vz = b.vz * damp + Math.sin(ang) * curlDisp * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      b.spin += b.spinV * dt;
    }

    // 4b) Step the painted mushrooms
    for (let i = mushes.length - 1; i >= 0; i--) {
      mushes[i].age += dt;
      if (mushes[i].age >= mushes[i].life) mushes.splice(i, 1);
    }

    // 5) Step blast collars
    for (let i = collars.length - 1; i >= 0; i--) {
      const c = collars[i];
      c.age += dt;
      c.spin += dt * 0.55;
      if (c.age >= c.life) collars.splice(i, 1);
    }

    // 6) Step embers
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i];
      e.age += dt;
      if (e.age >= e.life) { embers.splice(i, 1); continue; }
      e.vy -= e.grav * dt;
      e.vx *= Math.exp(-0.9 * dt);
      e.vz *= Math.exp(-0.9 * dt);
      e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
      const gy = heightAt(e.x, e.z) + 0.04;
      if (e.y < gy) { e.y = gy; e.vy = Math.abs(e.vy) * 0.35; e.vx *= 0.6; e.vz *= 0.6; }
    }

    // ---- Upload to Instanced GPU Buffers (0 draws when empty!)
    // Orbs (Core + Flame Mantle)
    const nOrbs = orbs.length;
    coreLayer.geo.instanceCount = nOrbs;
    mantleLayer.geo.instanceCount = nOrbs;
    coreLayer.mesh.visible = nOrbs > 0;
    mantleLayer.mesh.visible = nOrbs > 0;
    if (nOrbs > 0) {
      for (let i = 0; i < nOrbs; i++) {
        const o = orbs[i], j = i * 4;
        coreLayer.arrays.iPos[j] = o.x; coreLayer.arrays.iPos[j + 1] = o.y; coreLayer.arrays.iPos[j + 2] = o.z; coreLayer.arrays.iPos[j + 3] = o.curR;
        coreLayer.arrays.iDir[j] = o.fx; coreLayer.arrays.iDir[j + 1] = o.fy; coreLayer.arrays.iDir[j + 2] = o.fz; coreLayer.arrays.iDir[j + 3] = 1.0;
        coreLayer.arrays.iMeta[j] = o.alpha; coreLayer.arrays.iMeta[j + 1] = o.seed; coreLayer.arrays.iMeta[j + 2] = o.stretch; coreLayer.arrays.iMeta[j + 3] = 1.0;

        mantleLayer.arrays.iPos[j] = o.x; mantleLayer.arrays.iPos[j + 1] = o.y; mantleLayer.arrays.iPos[j + 2] = o.z; mantleLayer.arrays.iPos[j + 3] = o.curR * 1.18;
        mantleLayer.arrays.iDir[j] = o.fx; mantleLayer.arrays.iDir[j + 1] = o.fy; mantleLayer.arrays.iDir[j + 2] = o.fz; mantleLayer.arrays.iDir[j + 3] = o.launched ? 1.45 : 0.55;
        mantleLayer.arrays.iMeta[j] = o.alpha; mantleLayer.arrays.iMeta[j + 1] = o.seed; mantleLayer.arrays.iMeta[j + 2] = o.spin; mantleLayer.arrays.iMeta[j + 3] = 1.0;
      }
      coreLayer.buffers.iPos.needsUpdate = coreLayer.buffers.iDir.needsUpdate = coreLayer.buffers.iMeta.needsUpdate = true;
      mantleLayer.buffers.iPos.needsUpdate = mantleLayer.buffers.iDir.needsUpdate = mantleLayer.buffers.iMeta.needsUpdate = true;
    }

    // Sigils
    const nSig = sigils.length;
    sigilLayer.geo.instanceCount = nSig;
    sigilLayer.mesh.visible = nSig > 0;
    if (nSig > 0) {
      for (let i = 0; i < nSig; i++) {
        const s = sigils[i], j = i * 4;
        const u = clamp(s.age / s.life, 0, 1);
        const pop = Math.min(1, u / 0.14);
        const rad = s.rTarget * (0.28 + 0.72 * (1 - Math.pow(1 - pop, 3)));
        const alpha = pop * (1 - Math.pow(clamp((u - 0.65) / 0.35, 0, 1), 1.6));
        sigilLayer.arrays.iPos[j] = s.x; sigilLayer.arrays.iPos[j + 1] = s.y; sigilLayer.arrays.iPos[j + 2] = s.z; sigilLayer.arrays.iPos[j + 3] = rad;
        sigilLayer.arrays.iAxis[j] = s.dx; sigilLayer.arrays.iAxis[j + 1] = s.dy; sigilLayer.arrays.iAxis[j + 2] = s.dz; sigilLayer.arrays.iAxis[j + 3] = s.spin;
        sigilLayer.arrays.iState[j] = alpha; sigilLayer.arrays.iState[j + 1] = u; sigilLayer.arrays.iState[j + 2] = s.tier; sigilLayer.arrays.iState[j + 3] = s.seed;
      }
      sigilLayer.buffers.iPos.needsUpdate = sigilLayer.buffers.iAxis.needsUpdate = sigilLayer.buffers.iState.needsUpdate = true;
    }

    // Billows (back-to-front depth sort relative to camera for clean NormalBlending pyroclastic layering!)
    const nBil = billows.length;
    billowLayer.geo.instanceCount = nBil;
    billowLayer.mesh.visible = nBil > 0;
    if (nBil > 0) {
      if (camera) {
        const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
        for (let i = 0; i < nBil; i++) {
          const b = billows[i];
          const dx = b.x - cx, dy = b.y - cy, dz = b.z - cz;
          b._d2 = dx * dx + dy * dy + dz * dz;
        }
        billows.sort((a, b) => b._d2 - a._d2);
      }
      for (let i = 0; i < nBil; i++) {
        const b = billows[i], j = i * 4;
        const u = clamp(b.age / b.life, 0, 1);
        const rad = lerp(b.r0, b.r1, Math.pow(u, 0.52));
        billowLayer.arrays.iPos[j] = b.x; billowLayer.arrays.iPos[j + 1] = b.y; billowLayer.arrays.iPos[j + 2] = b.z; billowLayer.arrays.iPos[j + 3] = rad;
        billowLayer.arrays.iMeta[j] = u; billowLayer.arrays.iMeta[j + 1] = b.heat; billowLayer.arrays.iMeta[j + 2] = b.spin; billowLayer.arrays.iMeta[j + 3] = b.seed;
      }
      billowLayer.buffers.iPos.needsUpdate = billowLayer.buffers.iMeta.needsUpdate = true;
    }

    // The painted mushrooms
    const nMush = mushes.length;
    mushLayer.geo.instanceCount = nMush;
    mushLayer.mesh.visible = nMush > 0;
    if (nMush > 0) {
      for (let i = 0; i < nMush; i++) {
        const mu = mushes[i], j = i * 4;
        mushLayer.arrays.iPos[j] = mu.x; mushLayer.arrays.iPos[j + 1] = mu.y; mushLayer.arrays.iPos[j + 2] = mu.z; mushLayer.arrays.iPos[j + 3] = mu.scale;
        mushLayer.arrays.iMeta[j] = mu.age; mushLayer.arrays.iMeta[j + 1] = mu.life; mushLayer.arrays.iMeta[j + 2] = mu.seed; mushLayer.arrays.iMeta[j + 3] = 0;
      }
      mushLayer.buffers.iPos.needsUpdate = mushLayer.buffers.iMeta.needsUpdate = true;
    }

    // Sakuga Anime Post-Explosion Shockwaves (Sedov-Taylor decelerating expansion!)
    const nCol = collars.length;
    collarLayer.geo.instanceCount = nCol;
    collarLayer.mesh.visible = nCol > 0;
    if (nCol > 0) {
      for (let i = 0; i < nCol; i++) {
        const c = collars[i], j = i * 4;
        const u = clamp(c.age / c.life, 0, 1);
        const expU = Math.pow(u, c.kind === 0 ? 0.36 : 0.46);
        const rad = lerp(c.r0, c.r1, expU);
        const h = lerp(c.h0, c.h1, Math.sin(u * Math.PI * (c.kind === 0 ? 0.82 : 0.72)));
        collarLayer.arrays.iPos[j] = c.x; collarLayer.arrays.iPos[j + 1] = c.y; collarLayer.arrays.iPos[j + 2] = c.z; collarLayer.arrays.iPos[j + 3] = rad;
        collarLayer.arrays.iState[j] = u; collarLayer.arrays.iState[j + 1] = h; collarLayer.arrays.iState[j + 2] = c.spin; collarLayer.arrays.iState[j + 3] = c.kind + c.seed;
      }
      collarLayer.buffers.iPos.needsUpdate = collarLayer.buffers.iState.needsUpdate = true;
    }

    // Embers
    const nEmb = embers.length;
    emberLayer.geo.instanceCount = nEmb;
    emberLayer.mesh.visible = nEmb > 0;
    if (nEmb > 0) {
      for (let i = 0; i < nEmb; i++) {
        const e = embers[i], j = i * 4;
        const u = clamp(e.age / e.life, 0, 1);
        const alpha = (1 - u * u) * Math.min(1, u * 10);
        emberLayer.arrays.iPos[j] = e.x; emberLayer.arrays.iPos[j + 1] = e.y; emberLayer.arrays.iPos[j + 2] = e.z; emberLayer.arrays.iPos[j + 3] = e.size * (1 - u * 0.45);
        emberLayer.arrays.iVel[j] = e.vx; emberLayer.arrays.iVel[j + 1] = e.vy; emberLayer.arrays.iVel[j + 2] = e.vz; emberLayer.arrays.iVel[j + 3] = alpha;
        emberLayer.arrays.iMeta[j] = e.heat; emberLayer.arrays.iMeta[j + 1] = e.seed;
      }
      emberLayer.buffers.iPos.needsUpdate = emberLayer.buffers.iVel.needsUpdate = emberLayer.buffers.iMeta.needsUpdate = true;
    }

    // 7) Step & Upload Houdini RBD Volcanic Basalt Chunks (bounce & settle on ground!)
    for (let i = chunks.length - 1; i >= 0; i--) {
      const c = chunks[i];
      c.age += dt;
      if (c.age >= c.life) { chunks.splice(i, 1); continue; }
      if (!c.settled) {
        c.vy -= 14.5 * dt;
        c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        c.rx += c.rvx * dt; c.ry += c.rvy * dt; c.rz += c.rvz * dt;
        const gy = heightAt(c.x, c.z) + c.size * c.sy * 0.52;
        if (c.y <= gy) {
          c.y = gy;
          if (Math.abs(c.vy) < 1.1) {
            c.vy = 0; c.vx *= 0.45; c.vz *= 0.45;
            c.rvx *= 0.25; c.rvy *= 0.25; c.rvz *= 0.25;
            if (Math.hypot(c.vx, c.vz) < 0.25) c.settled = true;
          } else {
            c.vy = Math.abs(c.vy) * 0.34;
            c.vx *= 0.58; c.vz *= 0.58;
            c.rvx *= 0.65; c.rvy *= 0.65; c.rvz *= 0.65;
          }
        }
      }
    }
    const nChk = chunks.length;
    chunkLayer.geo.instanceCount = nChk;
    chunkLayer.mesh.visible = nChk > 0;
    if (nChk > 0) {
      for (let i = 0; i < nChk; i++) {
        const c = chunks[i], j = i * 4;
        const u = clamp(c.age / c.life, 0, 1);
        const alpha = 1 - Math.pow(clamp((u - 0.74) / 0.26, 0, 1), 1.6);
        const heat = Math.max(0, 1 - u * 1.45);
        chunkLayer.arrays.iPos[j] = c.x; chunkLayer.arrays.iPos[j + 1] = c.y; chunkLayer.arrays.iPos[j + 2] = c.z; chunkLayer.arrays.iPos[j + 3] = c.size;
        chunkLayer.arrays.iRot[j] = c.rx; chunkLayer.arrays.iRot[j + 1] = c.ry; chunkLayer.arrays.iRot[j + 2] = c.rz; chunkLayer.arrays.iRot[j + 3] = alpha;
        chunkLayer.arrays.iShape[j] = c.sx; chunkLayer.arrays.iShape[j + 1] = c.sy; chunkLayer.arrays.iShape[j + 2] = c.sz; chunkLayer.arrays.iShape[j + 3] = heat;
      }
      chunkLayer.buffers.iPos.needsUpdate = chunkLayer.buffers.iRot.needsUpdate = chunkLayer.buffers.iShape.needsUpdate = true;
    }
  }

  function setDepth(tex, near, far, w, h) {
    uDepthTex.value = tex || null;
    uHasDepth.value = tex ? 1.0 : 0.0;
    if (near !== undefined) uCamNear.value = near;
    if (far !== undefined) uCamFar.value = far;
    if (w !== undefined && h !== undefined) uRes.value.set(w, h);
  }

  function setFog({ colour, density } = {}) {
    if (colour) {
      if (colour.isColor) uFog.value.copy(colour);
      else uFog.value.set(...colour);
    }
    if (density !== undefined) uFogD.value = density;
  }

  function clear() {
    for (const o of orbs) if (o.ribbonId && ribbons) ribbons.end(o.ribbonId);
    orbs.length = 0;
    sigils.length = 0;
    billows.length = 0;
    collars.length = 0;
    embers.length = 0;
    chunks.length = 0;
    mushes.length = 0;
    sched.length = 0;
    for (const l of [coreLayer, mantleLayer, sigilLayer, billowLayer, mushLayer, collarLayer, emberLayer, chunkLayer]) {
      l.geo.instanceCount = 0;
      l.mesh.visible = false;
    }
  }

  function warm(renderer) {
    if (!renderer) return;
    const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
    cam.position.set(0, 4, 14);
    cam.lookAt(0, 1.5, 0);
    const layers = [coreLayer, mantleLayer, sigilLayer, billowLayer, mushLayer, collarLayer, emberLayer, chunkLayer];
    const prev = layers.map((l) => l.mesh.visible);
    layers.forEach((l) => { l.mesh.visible = true; });
    renderer.compile(object, cam);
    layers.forEach((l, i) => { l.mesh.visible = prev[i]; });
  }

  return {
    object,
    blast,
    quick,
    meteor,
    volley,
    launch,
    update,
    setDepth,
    setFog,
    clear,
    warm,
    isActive: () => orbs.length > 0 || sigils.length > 0 || billows.length > 0 || collars.length > 0 || embers.length > 0 || chunks.length > 0 || mushes.length > 0 || sched.length > 0,
    get stats() {
      return {
        orbs: orbs.length,
        sigils: sigils.length,
        billows: billows.length,
        collars: collars.length,
        embers: embers.length,
        chunks: chunks.length,
      };
    },
  };
}
