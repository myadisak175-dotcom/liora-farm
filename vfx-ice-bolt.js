/* ==========================================================================
   vfx-ice-bolt.js  —  Modular 3D Unreal × Houdini + Anime Starter Ice Skill Kit
   (ชุดสกิลธาตุน้ำแข็งเริ่มต้น คู่ขนานกับ vfx-fireball.js).

   One job: render and simulate 3 starter Ice skills built from scratch for
   both real player-perspective testing and studio inspection:
     1) quick(origin, target)  — ❄️ ศรน้ำแข็งเร็ว: frost-rune sigil -> high-speed
        faceted crystalline ice arrow + swept frost-wind slipstream -> crystal
        shatter burst + fluid-painted anime frost-wind shockwaves + cold mist.
     2) grand(origin, target)  — 🧊 ชาร์จมหาน้ำแข็ง: dual counter-rotating
        snowflake rune sigils condensing a massive faceted glacial spear ->
        supersonic launch -> Houdini radial crystal spire eruption + dual-layer
        anime frost-wind & cold-mist shockwaves + tumbling crystal shards.
     3) volley(origin, targets) — 🌨️ ยิงรัว 5 ศร: 5 staggered arc-fanned frost
        sigils launching 5 crystalline ice arrows in rapid succession!

   Zero idle draw calls (0 draws when no bolts/spires/mist/waves/shards active).
   Composes cleanly with `vfx-air-shear.js` (Mach cones & impact Schlieren domes),
   `vfx-ground-fracture.js` ('aqua' frozen cracks), and `vfx-smoke-aftermath.js`
   ('aqua' cold vapor & frost shards) via `onCast` / `onFly` / `onImpact` hooks.
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32 } from './stylized-nature.js';
import { loadPyroFlipbook, PYRO_FLIPBOOK_GLSL } from './vfx-pyro-flipbook.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ============================================================================
// 1. Shared GLSL Noise & Glacial Crystal Colour Ramp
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
  return n2(p) * 0.56 + n2(p * 2.07 + vec2(3.7, -2.1)) * 0.29 + n2(p * 4.21 - vec2(1.5, 4.2)) * 0.15;
}
float voronoiEdge(vec2 x) {
  vec2 n = floor(x), f = fract(x);
  float d1 = 8.0, d2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = vec2(h21(n + g), h21(n + g + vec2(17.3, 31.7)));
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; }
      else if (d < d2) { d2 = d; }
    }
  }
  return sqrt(d2) - sqrt(d1);
}
`;

// ============================================================================
// 2. Sculpted 3D Procedural Geometries (Cut-Crystal Arrow, Slipstream, Spires, Anime Wave)
// ============================================================================

/** Faceted 3D hexagonal crystalline ice lance/arrow pointing along +Z (z = -1.75 .. +1.42). */
function buildIceArrowGeo() {
  const rings = [
    { z:  1.42, r: 0.002, twist: 0.0,  as: 1.00 },
    { z:  0.94, r: 0.15,  twist: 0.04, as: 1.08 },
    { z:  0.36, r: 0.26,  twist: 0.08, as: 1.15 },
    { z:  0.04, r: 0.19,  twist: 0.12, as: 1.02 },
    { z: -0.14, r: 0.33,  twist: 0.52, as: 1.18 }, // crystalline barb/guard crown!
    { z: -0.46, r: 0.14,  twist: 0.20, as: 1.00 },
    { z: -1.16, r: 0.08,  twist: 0.10, as: 1.00 },
    { z: -1.75, r: 0.002, twist: 0.0,  as: 1.00 },
  ];
  const seg = 6;
  const pos = [], nor = [], uv = [];

  const pt = (ri, si) => {
    const { z, r, twist, as } = rings[ri];
    const a = (si / seg) * TAU + twist;
    const lobe = (si % 2 === 0) ? as : (2.0 - as);
    return [Math.cos(a) * r * lobe, Math.sin(a) * r * lobe, z];
  };

  // Emit non-indexed triangles with crisp faceted crystal normals!
  const pushTri = (a, b, c, uva, uvb, uvc) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uv.push(uva[0], uva[1], uvb[0], uvb[1], uvc[0], uvc[1]);
  };

  for (let r = 0; r < rings.length - 1; r++) {
    const v0 = r / (rings.length - 1);
    const v1 = (r + 1) / (rings.length - 1);
    for (let s = 0; s < seg; s++) {
      const s1 = (s + 1) % seg;
      const p00 = pt(r, s), p01 = pt(r, s1);
      const p10 = pt(r + 1, s), p11 = pt(r + 1, s1);
      const u0 = s / seg, u1 = (s + 1) / seg;
      pushTri(p00, p10, p01, [u0, v0], [u0, v1], [u1, v0]);
      pushTri(p01, p10, p11, [u1, v0], [u0, v1], [u1, v1]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** Swept aerodynamic frost-wind slipstream cone hugging the flying ice arrow along -Z. */
function buildSlipstreamGeo(segU = 32, segV = 16) {
  const pos = [], nor = [], uv = [], idx = [];
  const cols = segU + 1;
  for (let j = 0; j <= segV; j++) {
    const v = j / segV; // 0 = crystal nose -> 1 = flared frost-wind tail
    const r = v < 0.28
      ? Math.sin((v / 0.28) * Math.PI * 0.5) * 0.62
      : 0.62 + Math.pow((v - 0.28) / 0.72, 1.1) * 0.45;
    const z = lerp(1.05, -3.2, v);
    for (let i = 0; i <= segU; i++) {
      const u = i / segU, a = u * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca * r, sa * r, z);
      nor.push(ca, sa, v < 0.28 ? 0.35 : -0.15);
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

/** Houdini-style jagged cut-crystal hexagonal impact spire (y = 0 base .. 1 razor tip). */
function buildCrystalSpireGeo() {
  const rings = [
    { y: 0.00, r: 0.32, twist: 0.00 },
    { y: 0.26, r: 0.35, twist: 0.08 },
    { y: 0.64, r: 0.24, twist: 0.16 },
    { y: 0.88, r: 0.11, twist: 0.22 },
    { y: 1.00, r: 0.002, twist: 0.24 },
  ];
  const seg = 6;
  const pos = [], nor = [], uv = [];
  const pt = (ri, si) => {
    const { y, r, twist } = rings[ri];
    const a = (si / seg) * TAU + twist;
    const asym = 1.0 + 0.18 * Math.sin(si * 2.1 + ri * 0.7);
    const leanX = ri >= 2 ? 0.05 * (ri - 1) : 0.0;
    return [Math.cos(a) * r * asym + leanX, y, Math.sin(a) * r * asym];
  };
  const pushTri = (a, b, c, uva, uvb, uvc) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uv.push(uva[0], uva[1], uvb[0], uvb[1], uvc[0], uvc[1]);
  };
  for (let r = 0; r < rings.length - 1; r++) {
    const v0 = r / (rings.length - 1), v1 = (r + 1) / (rings.length - 1);
    for (let s = 0; s < seg; s++) {
      const s1 = (s + 1) % seg;
      const p00 = pt(r, s), p01 = pt(r, s1), p10 = pt(r + 1, s), p11 = pt(r + 1, s1);
      const u0 = s / seg, u1 = (s + 1) / seg;
      pushTri(p00, p01, p10, [u0, v0], [u1, v0], [u0, v1]);
      pushTri(p01, p11, p10, [u1, v0], [u1, v1], [u0, v1]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** Sleek 72-segment curved 3D anime shockwave crest lying in XZ plane (matches vfx-fireball.js ?v=2!). */
function buildWaveCollarGeo(seg = 72) {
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

/** Faceted octahedral crystal shard for bouncing 3D ice shatter debris! */
function buildShardGeo() {
  const g = new THREE.OctahedronGeometry(1, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setXYZ(i, p.getX(i) * 0.55, p.getY(i) * 1.45, p.getZ(i) * 0.42);
  }
  g.computeVertexNormals();
  return g;
}

// ============================================================================
// 3. Shaders — Cut-Crystal Refraction, Frost Slipstream, Snowflake Sigil,
//              Houdini Spires, Cryo Mist & Fluid-Painted Anime Ice Shockwaves
// ============================================================================

// ---- 3A. Faceted Crystalline Ice Arrow / Grand Spear (Instanced)
const SPEAR_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world center, w: scale
attribute vec4 iDir;   // xyz: unit forward dir, w: lengthScale
attribute vec4 iMeta;  // x: alpha (0..1), y: seed, z: spin (rad), w: chargeU (0..1)
varying vec3 vN, vV, vLocal;
varying vec2 vUv;
varying float vAlpha, vSeed, vCharge, vDist;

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

  vec3 wp = iPos.xyz + (right * rp.x + up * rp.y) * iPos.w + fwd * (position.z * iPos.w * iDir.w);
  vec3 wn = normalize(right * rn.x + up * rn.y + fwd * normal.z);

  vN = wn;
  vV = normalize(cameraPosition - wp);
  vLocal = position;
  vUv = uv;
  vAlpha = iMeta.x;
  vSeed = iMeta.y;
  vCharge = iMeta.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SPEAR_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uT, uFogD;
varying vec3 vN, vV, vLocal;
varying vec2 vUv;
varying float vAlpha, vSeed, vCharge, vDist;
${NOISE_GLSL}

void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  vec3 L = normalize(uSun);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.2);
  float diff = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
  float spec = pow(clamp(dot(reflect(-L, N), V), 0.0, 1.0), 28.0);

  // Internal Voronoi crystal fractures + shimmering cryo veins!
  float vEdge = voronoiEdge(vec2(vUv.x * 6.0 + vSeed * 11.0, vLocal.z * 3.4 - uT * 0.5));
  float vein = 1.0 - smoothstep(0.03, 0.14, vEdge);
  float tipHot = smoothstep(-0.35, 1.15, vLocal.z);

  // Deep glacial sapphire interior -> luminous electric cyan facets -> razor frost-white specular & Fresnel rim
  vec3 deepIce   = vec3(0.08, 0.26, 0.56);
  vec3 midCrystal = vec3(0.26, 0.72, 1.04);
  vec3 brightCryo = vec3(0.76, 0.98, 1.32);
  vec3 rimWhite  = vec3(1.38, 1.48, 1.56);

  vec3 col = mix(deepIce, midCrystal, clamp(0.28 + diff * 0.65 + tipHot * 0.25, 0.0, 1.0));
  col = mix(col, brightCryo, clamp(vein * 0.55 + tipHot * 0.42 + vCharge * 0.24, 0.0, 1.0));
  col = mix(col, rimWhite, clamp(fres * 0.82 + spec * 0.95, 0.0, 1.0));
  // Selective HDR diamond-cyan core glint (> 1.2 triggers crisp icy UE5 bloom halo!)
  col += vec3(0.95, 1.75, 2.45) * pow(clamp(fres * 0.72 + spec, 0.0, 1.0), 2.2) * (0.65 + 0.35 * vCharge);

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.55), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.35), vAlpha * 0.95);
}`;

// ---- 3B. Swept Curl-Fluid Frost-Wind Slipstream Mantle (NormalBlending, Instanced)
const SLIP_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world center, w: radius
attribute vec4 iDir;   // xyz: unit forward dir, w: tailScale
attribute vec4 iMeta;  // x: alpha, y: seed, z: spin, w: intensity
uniform float uT;
varying vec2 vUv;
varying float vAlpha, vSeed, vInt, vNdv, vDist;

void main() {
  if (iMeta.x <= 0.004 || iPos.w <= 0.005) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iDir.xyz + vec3(0.0, 0.0, 1e-4));
  vec3 upR = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upR, fwd));
  vec3 up = cross(fwd, right);

  float v = uv.y;
  float ang = uv.x * 6.2831853 + iMeta.z + v * 2.8;
  float swell = 1.0 + sin(ang * 3.0 - uT * 10.0 + iMeta.y * 19.0) * 0.14 * v;
  vec2 rp = vec2(cos(ang), sin(ang)) * length(position.xy) * swell;
  vec3 wp = iPos.xyz + (right * rp.x + up * rp.y) * iPos.w + fwd * (position.z * iPos.w * iDir.w);
  vec3 wn = normalize(right * cos(ang) + up * sin(ang));

  vUv = uv;
  vAlpha = iMeta.x;
  vSeed = iMeta.y;
  vInt = iMeta.w;
  vNdv = abs(dot(wn, normalize(cameraPosition - wp)));
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SLIP_FS = /* glsl */`
uniform vec3 uFog;
uniform float uT, uFogD;
varying vec2 vUv;
varying float vAlpha, vSeed, vInt, vNdv, vDist;
${NOISE_GLSL}

void main() {
  float ang = vUv.x * 6.2831853;
  float v = vUv.y;
  vec2 circ = vec2(cos(ang), sin(ang));
  vec2 fUv = circ * 2.6 + vec2(v * 3.4 - uT * 7.2, vSeed * 19.0);
  vec2 warp = vec2(fbm3(fUv) - 0.5, fbm3(fUv + vec2(3.7, -2.5)) - 0.5);
  float fluid = fbm3(fUv * 1.45 + warp * 1.65);

  float env = smoothstep(0.02, 0.16, v) * pow(max(0.0, 1.0 - v), 1.45);
  float streaks = smoothstep(0.18 + v * 0.30, 0.76, fluid + (1.0 - v) * 0.22);
  float edgeBoost = mix(1.24, 0.68, pow(vNdv, 0.8));
  float alpha = clamp(env * streaks * edgeBoost * vAlpha * 0.74, 0.0, 0.78);
  if (alpha <= 0.014) discard;

  // Deep sapphire shadow trim + luminous glacial cyan-white wind streaks (reads crisp on bright gray!)
  vec3 colDeep  = vec3(0.09, 0.26, 0.58);
  vec3 colCyan  = vec3(0.38, 0.86, 1.24);
  vec3 colWhite = vec3(1.28, 1.42, 1.50);
  vec3 col = mix(colDeep, colCyan, smoothstep(0.20, 0.64, fluid));
  col = mix(col, colWhite, smoothstep(0.64, 0.90, fluid) * (1.0 - v * 0.42));

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.52), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.38), alpha);
}`;

// ---- 3C. fwidth-AA 6-Point Crystalline Snowflake-Rune Charge Sigil (AdditiveBlending, Instanced)
const SIGIL_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world center, w: radius
attribute vec4 iAxis;  // xyz: unit forward normal, w: spin (rad)
attribute vec4 iState; // x: alpha, y: ageU, z: tier (0 quick, 1 grand), w: seed
varying vec2 vUv;
varying float vAlpha, vAge, vTier, vSeed, vDist;

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iAxis.xyz + vec3(0.0, 0.0, 1e-4));
  vec3 upR = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upR, fwd));
  vec3 up = cross(fwd, right);

  float cs = cos(iAxis.w), sn = sin(iAxis.w);
  vec2 rp = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs);
  vec3 wp = iPos.xyz + (right * rp.x + up * rp.y) * iPos.w;

  vUv = position.xy;
  vAlpha = iState.x;
  vAge = iState.y;
  vTier = iState.z;
  vSeed = iState.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SIGIL_FS = /* glsl */`
uniform float uT, uFogD;
varying vec2 vUv;
varying float vAlpha, vAge, vTier, vSeed, vDist;

void main() {
  float r = length(vUv);
  if (r >= 1.0) discard;
  float ang = atan(vUv.y, vUv.x);
  float fw = max(0.014, fwidth(r) * 1.45);

  // Crisp concentric frost rings + 6-point hexagonal crystal snowflake lattice!
  float rOuter = exp(-pow((r - 0.88) / fw, 2.0));
  float rMid   = exp(-pow((r - 0.68) / (fw * 0.92), 2.0)) * 0.82;
  float rInner = exp(-pow((r - 0.42) / (fw * 0.85), 2.0)) * 0.68;

  // 6-sided crystal hexagram + snowflake barbs
  float sA = abs(cos(ang * 3.0)) * 0.30 + 0.52;
  float sB = abs(sin(ang * 3.0)) * 0.30 + 0.52;
  float hexStar = (exp(-pow((r - sA) / (fw * 1.15), 2.0)) + exp(-pow((r - sB) / (fw * 1.15), 2.0)) * (0.45 + 0.55 * vTier)) * smoothstep(0.18, 0.36, r);

  // Radial crystal spoke rays (6 primary + 6 secondary)
  float spoke = pow(max(0.0, cos(ang * 6.0)), 14.0) * smoothstep(0.14, 0.32, r) * (1.0 - smoothstep(0.84, 0.94, r)) * 0.72;

  // Rotating rune ticks between rings
  float ticks = smoothstep(0.42, 0.85, sin(ang * (vTier > 0.5 ? 24.0 : 12.0) - uT * 3.0))
              * smoothstep(0.70, 0.74, r) * (1.0 - smoothstep(0.83, 0.86, r)) * 0.65;

  float wash = exp(-r * r * 5.2) * 0.30 + exp(-pow((r - 0.78) * 6.5, 2.0)) * 0.22;
  float lineVal = clamp(rOuter + rMid + rInner + hexStar + spoke + ticks, 0.0, 1.25);
  float alpha = clamp((lineVal * 0.88 + wash) * vAlpha, 0.0, 0.94);
  if (alpha <= 0.01) discard;

  vec3 col = mix(vec3(0.16, 0.58, 1.18), vec3(0.68, 0.96, 1.38), clamp(lineVal * 0.82, 0.0, 1.0));
  col = mix(col, vec3(1.36, 1.48, 1.56), clamp(rOuter * 0.65 + spoke * 0.45, 0.0, 1.0));
  float atten = exp(-vDist * uFogD * 0.35);
  gl_FragColor = vec4(col * alpha * atten, alpha);
}`;

// ---- 3D. Houdini-Style Cut-Crystal Impact Spires (Instanced)
const SPIRE_VS = /* glsl */`
attribute vec4 iPos;   // xyz: ground anchor, w: height (m)
attribute vec4 iAxis;  // xyz: unit growth dir, w: widthScale
attribute vec4 iState; // x: ageU (0..1), y: emerge (0..1), z: spin, w: seed
varying vec3 vN, vV;
varying vec2 vUv;
varying float vAge, vSeed, vDist;

void main() {
  if (iState.x < 0.0 || iState.x >= 1.0 || iPos.w <= 0.02 || iState.y <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 up = normalize(iAxis.xyz);
  vec3 ref = abs(up.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(ref, up));
  vec3 fwd = cross(up, right);

  float cs = cos(iState.z), sn = sin(iState.z);
  vec2 rp = vec2(position.x * cs - position.z * sn, position.x * sn + position.z * cs);
  vec2 rn = vec2(normal.x * cs - normal.z * sn, normal.x * sn + normal.z * cs);

  float hNow = iPos.w * iState.y;
  float wNow = iAxis.w * (0.45 + 0.55 * iState.y);
  vec3 wp = iPos.xyz + (right * rp.x + fwd * rp.y) * wNow + up * (position.y * hNow);
  vec3 wn = normalize(right * rn.x + fwd * rn.y + up * normal.y);

  vN = wn;
  vV = normalize(cameraPosition - wp);
  vUv = uv;
  vAge = iState.x;
  vSeed = iState.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SPIRE_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uFogD;
varying vec3 vN, vV;
varying vec2 vUv;
varying float vAge, vSeed, vDist;
${NOISE_GLSL}

void main() {
  // Shatter/sublimate dissolution cleanly at end of life via Voronoi crystal cracks!
  float vEdge = voronoiEdge(vec2(vUv.x * 5.0 + vSeed * 13.0, vUv.y * 5.0));
  float dissolve = smoothstep(0.72, 1.0, vAge);
  float cut = vEdge + (1.0 - vUv.y) * 0.35;
  if (dissolve > 0.01 && cut < dissolve * 1.15) discard;

  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  vec3 L = normalize(uSun);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.3);
  float diff = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
  float spec = pow(clamp(dot(reflect(-L, N), V), 0.0, 1.0), 26.0);
  float vein = 1.0 - smoothstep(0.03, 0.13, vEdge);

  vec3 baseDeep = vec3(0.10, 0.30, 0.62);
  vec3 midIce   = vec3(0.32, 0.76, 1.06);
  vec3 frostTip = vec3(0.84, 0.98, 1.24);
  vec3 col = mix(baseDeep, midIce, clamp(0.25 + diff * 0.62 + vUv.y * 0.25, 0.0, 1.0));
  col = mix(col, frostTip, clamp(vein * 0.52 + smoothstep(0.60, 1.0, vUv.y) * 0.45, 0.0, 1.0));
  col = mix(col, vec3(1.32, 1.44, 1.52), clamp(fres * 0.78 + spec * 0.88, 0.0, 1.0));

  float alpha = (1.0 - smoothstep(0.82, 1.0, vAge)) * 0.92;
  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.62), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.48), alpha);
}`;

// ---- 3E. Billowing Cryogenic Dry-Ice Vapor Plumes (NormalBlending + Unreal DepthFade, Depth-Sorted, Instanced)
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

const MIST_VS = /* glsl */`
uniform vec3 uSun;
attribute vec4 iPos;   // xyz: world pos, w: radius
attribute vec4 iMeta;  // x: ageU (0..1), y: glow (0 pale mist .. 1 cryo cyan), z: spin, w: seed
varying vec2 vUv;
varying vec3 vSunLocal, vBounceLocal;
varying float vAge, vGlow, vSeed, vDist, vViewZ;

void main() {
  if (iMeta.x < 0.0 || iMeta.x >= 1.0 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float spin = iMeta.z * 0.35;
  float cs = cos(spin), sn = sin(spin);
  vec2 rp = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs);
  vec3 wp = iPos.xyz + (camR * rp.x + camU * rp.y) * iPos.w;

  vec3 bR = camR * cs + camU * sn;
  vec3 bU = -camR * sn + camU * cs;
  vec3 bF = normalize(cameraPosition - iPos.xyz);
  float flipX = iMeta.w > 0.5 ? -1.0 : 1.0;

  vec3 Lsun = normalize(uSun);
  vec3 Lbot = normalize(vec3(0.0, -1.0, 0.28));
  vSunLocal = vec3(dot(Lsun, bR) * flipX, dot(Lsun, bU), dot(Lsun, bF));
  vBounceLocal = vec3(dot(Lbot, bR) * flipX, dot(Lbot, bU), dot(Lbot, bF));

  vUv = position.xy * 2.0;
  vAge = iMeta.x;
  vGlow = iMeta.y;
  vSeed = iMeta.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const MIST_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uFogD;
varying vec2 vUv;
varying vec3 vSunLocal, vBounceLocal;
varying float vAge, vGlow, vSeed, vDist, vViewZ;
${NOISE_GLSL}
${SOFT_DEPTH_GLSL}
${PYRO_FLIPBOOK_GLSL}

void main() {
  float soft = depthFade(vViewZ, 0.95);
  float rad = length(vUv);
  if (rad >= 1.0) discard;

  // Dedicated ultra-silky volumetric cold-vapor trail (vGlow < 0.0):
  // Gaussian-feathered sheer glacial mist streaming smoothly behind ice arrows!
  if (vGlow < 0.0) {
    float trailGlow = -vGlow;
    vec2 localUv = vUv * 0.5 + 0.5;
    if (vSeed > 0.5) localUv.x = 1.0 - localUv.x;

    vec2 wUv = vUv * 1.45 + vec2(vSeed * 17.7, -vAge * 1.25);
    float w1 = fbm3(wUv);
    float w2 = fbm3(wUv * 1.65 + vec2(w1 * 1.05, -w1 * 0.85));
    float curl = w1 * 0.55 + w2 * 0.45;

    float gauss = pow(max(0.0, 1.0 - rad), 1.65);
    float wispBreak = smoothstep(vAge * 0.50, vAge * 0.50 + 0.50, curl * 0.78 + (1.0 - rad) * 0.56);
    float lifeEnv = smoothstep(0.0, 0.14, vAge) * pow(max(0.0, 1.0 - vAge), 1.35);

    float sun6 = 0.65;
    if (uHasPyro > 0.5) {
      float animU = clamp(0.16 + vAge * 0.72, 0.0, 0.99);
      PyroSample s = samplePyroFlipbook(localUv, animU);
      sun6 = evalPyro6Way(s.pos, s.neg, normalize(vSunLocal));
      gauss *= mix(0.62, 1.0, smoothstep(0.05, 0.75, s.pos.a));
    }

    float alpha = clamp(gauss * wispBreak * lifeEnv * soft * 0.36, 0.0, 0.42);
    if (alpha <= 0.012) discard;

    vec3 mDeep = vec3(0.18, 0.40, 0.76);
    vec3 mMid  = vec3(0.56, 0.84, 1.04);
    vec3 mLit  = vec3(0.92, 0.98, 1.06);
    vec3 col = mix(mDeep, mMid, smoothstep(0.18, 0.56, sun6 * 0.65 + curl * 0.38));
    col = mix(col, mLit, smoothstep(0.56, 1.0, sun6 * 0.65 + curl * 0.38));
    float cryoKiss = trailGlow * pow(max(0.0, 1.0 - vAge * 1.9), 1.5) * (1.0 - rad * 0.7);
    col += vec3(0.30, 0.78, 1.15) * cryoKiss * 0.55;

    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.48), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFog, fg * 0.36), alpha);
    return;
  }

  if (uHasPyro > 0.5) {
    // True Houdini Pyro 32-Frame 6-Way Lit + Optical-Flow Cryogenic Dry-Ice Plume!
    vec2 localUv = vUv * 0.5 + 0.5;
    if (vSeed > 0.5) localUv.x = 1.0 - localUv.x;
    float animU = clamp(vAge * 0.94 + fract(vSeed * 7.3) * 0.06, 0.0, 0.995);
    PyroSample s = samplePyroFlipbook(localUv, animU);

    float lifeFade = smoothstep(0.0, 0.06, vAge) * (1.0 - smoothstep(0.68, 1.0, vAge));
    float alpha = clamp(s.pos.a * lifeFade * soft * 0.72, 0.0, 0.76);
    if (alpha <= 0.015) discard;

    float sun6 = evalPyro6Way(s.pos, s.neg, normalize(vSunLocal));
    float bounce6 = evalPyro6Way(s.pos, s.neg, normalize(vBounceLocal));
    float silverRim = s.neg.b * 0.36;

    // 1) Crisp Glacial Sunlight + Sapphire-Slate Shadowed Crevices
    vec3 mistDeep = vec3(0.18, 0.31, 0.54);
    vec3 mistMid  = vec3(0.54, 0.76, 0.92);
    vec3 mistLit  = vec3(0.92, 0.97, 1.03);
    vec3 col = mix(mistDeep, mistMid, smoothstep(0.16, 0.56, sun6));
    col = mix(col, mistLit, smoothstep(0.56, 1.04, sun6));
    col += vec3(0.28, 0.44, 0.62) * silverRim;

    // 2) 6-Way Glacial Floor Under-Bounce illuminating undersides (-Y) in electric cyan!
    float underGlow = bounce6 * (0.35 + 0.65 * vGlow) * (1.0 - vAge * 0.68);
    col += vec3(0.26, 0.82, 1.24) * smoothstep(0.16, 0.88, underGlow) * 0.54;

    // 3) Subsurface Cryo-Mist Core Scattering inside early turbulent folds!
    float cryoCore = clamp(s.neg.a * (0.22 + 0.85 * vGlow) * (1.0 - vAge * 0.65), 0.0, 1.0);
    col = mix(col, vec3(0.46, 0.94, 1.32), smoothstep(0.18, 0.72, cryoCore) * 0.76);

    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.68), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFog, fg * 0.50), alpha);
    return;
  }

  float r = length(vUv);
  if (r >= 1.0) discard;

  vec2 p = vUv * 1.65 + vec2(vSeed * 19.0, -vAge * 1.2);
  float w = fbm3(p);
  float n = fbm3(p * 1.7 + vec2(w * 1.35, -w * 1.1));
  float erode = smoothstep(0.18 + vAge * 0.56, 0.64 + vAge * 0.22, (1.0 - r * 0.88) * 0.72 + n * 0.52);
  float lifeFade = smoothstep(0.0, 0.08, vAge) * (1.0 - smoothstep(0.62, 1.0, vAge));
  float alpha = erode * lifeFade * soft * 0.68;
  if (alpha <= 0.015) discard;

  float z = sqrt(max(0.0, 1.0 - r * r));
  vec3 N = normalize(vec3(vUv.x, vUv.y, z));
  float sunLit = dot(N, normalize(vec3(0.35, 0.78, 0.52))) * 0.5 + 0.5;

  vec3 mistShadow = vec3(0.22, 0.34, 0.52);
  vec3 mistLit    = vec3(0.84, 0.93, 0.98);
  vec3 col = mix(mistShadow, mistLit, smoothstep(0.22, 0.82, sunLit));
  float cryoCore = clamp(vGlow * (1.0 - vAge * 0.85) * (0.45 + 0.85 * n) * (1.0 - r * 0.5), 0.0, 1.0);
  col = mix(col, vec3(0.46, 0.92, 1.30), smoothstep(0.24, 0.68, cryoCore) * 0.78);

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.70), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.52), alpha);
}`;

// ---- 3F. Fluid-Painted Anime Post-Impact Ice Shockwave (Kind 0: Translucent Frost-Wind Arcs, Kind 1: Curved Wispy Cold-Mist Crest)
const WAVE_VS = /* glsl */`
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

const WAVE_FS = /* glsl */`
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
  float topLit = dot(N, normalize(vec3(0.32, 0.84, 0.44))) * 0.5 + 0.5;
  float soft = depthFade(vViewZ, 0.45);

  vec2 circ = vec2(cos(ang + vSeed * 6.283), sin(ang + vSeed * 6.283));
  vec2 circSlow = vec2(cos(ang - vAge * 0.45 + vSeed * 9.1), sin(ang - vAge * 0.45 + vSeed * 9.1));
  vec2 fCoord = circ * 2.5 + vec2(v * 2.6 - vAge * 3.2, vSeed * 15.7);
  vec2 warp = vec2(fbm3(fCoord) - 0.5, fbm3(fCoord + vec2(4.1, -2.7)) - 0.5);
  float fluidA = fbm3(fCoord * 1.42 + warp * 1.72);
  float fluidB = fbm3(circSlow * 4.4 + warp * 1.25 + vec2(v * 3.6 - vAge * 4.4, vSeed * 7.3));

  if (vKind < 0.5) {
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

    vec3 colDeep  = vec3(0.12, 0.34, 0.78);
    vec3 colCyan  = vec3(0.36, 0.82, 1.18);
    vec3 colIce   = vec3(0.76, 0.98, 1.32);
    vec3 colWhite = vec3(1.26, 1.38, 1.46);

    float hot = clamp(leadArc * 1.05 + midArc * 0.45 + rays * 0.32 * (1.0 - vAge * 0.65), 0.0, 1.0);
    vec3 col = mix(colDeep, colCyan, clamp(0.35 + 0.65 * topLit, 0.0, 1.0));
    col = mix(col, colIce, smoothstep(0.26, 0.66, hot));
    col = mix(col, colWhite, smoothstep(0.68, 0.96, hot));

    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.58), 0.0, 1.0);
    gl_FragColor = vec4(mix(min(col, vec3(1.38)), uFog, fg * 0.42), alpha);
  } else {
    float bandEnv = smoothstep(0.02, 0.26, v) * (1.0 - smoothstep(0.62, 0.98, v));
    float smokeDensity = smoothstep(0.18 + vAge * 0.44, 0.74 + vAge * 0.16, fluidA * 0.64 + fluidB * 0.36 + bandEnv * 0.24);
    float vWarp = v + (fluidB - 0.5) * 0.14;
    float crestLip = exp(-pow((vWarp - 0.62) * 9.0, 2.0)) * (0.35 + 0.65 * fluidA) * (1.0 - vAge * 0.55);

    float lifeFade = smoothstep(0.0, 0.07, vAge) * (1.0 - smoothstep(0.56, 1.0, vAge));
    float alpha = clamp((bandEnv * smokeDensity * (0.48 + 0.22 * fres) + crestLip * 0.26) * lifeFade * soft, 0.0, 0.62);
    if (alpha <= 0.012) discard;

    vec3 sShadow = vec3(0.20, 0.32, 0.50);
    vec3 sMid    = vec3(0.48, 0.70, 0.88);
    vec3 sLit    = vec3(0.84, 0.94, 0.99);
    float shade = clamp(topLit * 0.72 + fluidA * 0.36, 0.0, 1.0);
    vec3 col = mix(sShadow, sMid, smoothstep(0.22, 0.58, shade));
    col = mix(col, sLit, smoothstep(0.56, 0.88, shade));

    float innerGlow = (1.0 - vAge * 1.25) * (1.0 - smoothstep(0.14, 0.64, v)) * (0.40 + 0.75 * fluidA);
    vec3 cryoCol = mix(vec3(0.26, 0.76, 1.18), vec3(0.82, 0.98, 1.36), smoothstep(0.42, 0.82, innerGlow));
    col = mix(col, cryoCol, smoothstep(0.18, 0.62, innerGlow) * 0.78);
    col = mix(col, vec3(0.94, 0.98, 1.04), clamp(crestLip * 0.52 + fres * 0.24, 0.0, 0.65));

    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.65), 0.0, 1.0);
    gl_FragColor = vec4(mix(min(col, vec3(1.30)), uFog, fg * 0.52), alpha);
  }
}`;

// ---- 3G. Houdini RBD 4-Archetype Asymmetric Voronoi Crystal Shards (Instanced)
const SHARD_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: size
attribute vec4 iRot;   // xyz: euler rot, w: alpha
attribute vec4 iShape; // xyz: non-uniform Voronoi crystal aspect, w: shear/skew
varying vec3 vN, vV;
varying float vAlpha, vDist;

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
  if (iRot.w <= 0.005 || iPos.w <= 0.002) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 lp = position * iShape.xyz;
  lp.x += lp.y * iShape.w;
  mat3 R = rotEuler(iRot.xyz);
  vec3 wp = iPos.xyz + (R * lp) * iPos.w;
  vN = normalize(R * (normal / max(iShape.xyz, vec3(0.15))));
  vV = normalize(cameraPosition - wp);
  vAlpha = iRot.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SHARD_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uFogD;
varying vec3 vN, vV;
varying float vAlpha, vDist;

void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  vec3 L = normalize(uSun);
  float diff = dot(N, L) * 0.5 + 0.5;
  float fres = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.0);
  float spec = pow(clamp(dot(reflect(-L, N), V), 0.0, 1.0), 22.0);
  vec3 col = mix(vec3(0.20, 0.58, 1.02), vec3(0.86, 0.98, 1.32), clamp(diff * 0.65 + fres * 0.55, 0.0, 1.0));
  col += vec3(0.65, 0.88, 1.0) * spec;
  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.55), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.35), vAlpha * 0.94);
}`;

// ============================================================================
// 4. Factory: createVfxIceBolt
// ============================================================================
export function createVfxIceBolt({
  heightAt = () => 0,
  fog = { colour: [0.83, 0.86, 0.90], density: 0.011 },
  sunDir = new THREE.Vector3(0.42, 0.80, 0.44).normalize(),
  seed = 20261224,
  ribbons = null,
  circles = null,
  onCast = null,
  onFly = null,
  onImpact = null,
} = {}) {
  const rng = mulberry32(seed);
  const object = new THREE.Group();
  object.name = 'vfx-ice-bolt-root';
  let vatSpires = false;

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

  const MAX_BOLTS = 12;
  const MAX_SIGILS = 12;
  const MAX_SPIRES = 72;
  const MAX_MIST = 240;
  const MAX_WAVES = 18;
  const MAX_SHARDS = 220;

  function makeInstanced(baseGeo, attrs, mat, renderOrder) {
    const geo = new THREE.InstancedBufferGeometry();
    if (baseGeo.index) geo.index = baseGeo.index;
    geo.setAttribute('position', baseGeo.attributes.position);
    if (baseGeo.attributes.normal) geo.setAttribute('normal', baseGeo.attributes.normal);
    if (baseGeo.attributes.uv) geo.setAttribute('uv', baseGeo.attributes.uv);
    const arrays = {}, buffers = {};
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

  // 1) Faceted Crystalline Ice Arrows / Grand Spears
  const spearLayer = makeInstanced(
    buildIceArrowGeo(),
    [['iPos', MAX_BOLTS, 4], ['iDir', MAX_BOLTS, 4], ['iMeta', MAX_BOLTS, 4]],
    new THREE.ShaderMaterial({
      uniforms: { uT: uTime, uSun, uFog, uFogD },
      vertexShader: SPEAR_VS,
      fragmentShader: SPEAR_FS,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide,
    }),
    5,
  );

  // 2) Swept Frost-Wind Slipstream Mantles
  const slipLayer = makeInstanced(
    buildSlipstreamGeo(32, 16),
    [['iPos', MAX_BOLTS, 4], ['iDir', MAX_BOLTS, 4], ['iMeta', MAX_BOLTS, 4]],
    new THREE.ShaderMaterial({
      uniforms: { uT: uTime, uFog, uFogD },
      vertexShader: SLIP_VS,
      fragmentShader: SLIP_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
    }),
    6,
  );

  // 3) 6-Point Crystalline Snowflake-Rune Charge Sigils
  const sigilLayer = makeInstanced(
    new THREE.PlaneGeometry(2, 2),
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

  // 4) Houdini-Style Cut-Crystal Impact Spires
  const spireLayer = makeInstanced(
    buildCrystalSpireGeo(),
    [['iPos', MAX_SPIRES, 4], ['iAxis', MAX_SPIRES, 4], ['iState', MAX_SPIRES, 4]],
    new THREE.ShaderMaterial({
      uniforms: { uSun, uFog, uFogD },
      vertexShader: SPIRE_VS,
      fragmentShader: SPIRE_FS,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide,
    }),
    4,
  );

  // 5) Billowing Houdini 6-Way Pyro Cryogenic Dry-Ice Vapor Plumes (+ Unreal DepthFade!)
  const pyro = loadPyroFlipbook();
  const mistLayer = makeInstanced(
    new THREE.PlaneGeometry(1, 1),
    [['iPos', MAX_MIST, 4], ['iMeta', MAX_MIST, 4]],
    new THREE.ShaderMaterial({
      uniforms: pyro.bind({ uSun, uFog, uFogD, uDepthTex, uHasDepth, uCamNear, uCamFar, uRes }),
      vertexShader: MIST_VS,
      fragmentShader: MIST_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
    }),
    5,
  );

  // 6) Dual-Layer Fluid-Painted Anime Post-Impact Frost Shockwaves (+ Unreal DepthFade!)
  const waveLayer = makeInstanced(
    buildWaveCollarGeo(72),
    [['iPos', MAX_WAVES, 4], ['iState', MAX_WAVES, 4]],
    new THREE.ShaderMaterial({
      uniforms: { uT: uTime, uFog, uFogD, uDepthTex, uHasDepth, uCamNear, uCamFar, uRes },
      vertexShader: WAVE_VS,
      fragmentShader: WAVE_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
    }),
    6,
  );

  // 7) Houdini RBD 4-Archetype Asymmetric Voronoi Crystal Shards
  const shardLayer = makeInstanced(
    buildShardGeo(),
    [['iPos', MAX_SHARDS, 4], ['iRot', MAX_SHARDS, 4], ['iShape', MAX_SHARDS, 4]],
    new THREE.ShaderMaterial({
      uniforms: { uSun, uFog, uFogD },
      vertexShader: SHARD_VS,
      fragmentShader: SHARD_FS,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide,
    }),
    7,
  );

  // ---- Active Pools
  const bolts = [];
  const sigils = [];
  const spires = [];
  const mists = [];
  const waves = [];
  const shards = [];
  const sched = [];

  function spawnSigil(pos, dir, rTarget, life, tier = 0) {
    if (circles) {
      circles.spawn({
        pos,
        normal: dir,
        r0: rTarget * 0.62,
        r1: rTarget,
        style: 'frost',
        duration: life,
        openDur: 0.14,
        closeDur: 0.28,
        flare: tier > 0 ? 0.72 : 0.36,
        spin: rng() * TAU,
      });
      return;
    }
    if (sigils.length >= MAX_SIGILS) sigils.shift();
    sigils.push({
      x: pos[0], y: pos[1], z: pos[2],
      dx: dir[0], dy: dir[1], dz: dir[2],
      rTarget, age: 0, life, tier,
      spin: rng() * TAU, seed: rng(),
    });
  }

  function spawnSpire(x, y, z, ax, ay, az, h, w, life, delay = 0) {
    if (spires.length >= MAX_SPIRES) spires.shift();
    const al = Math.hypot(ax, ay, az) || 1;
    spires.push({
      x, y, z, ax: ax / al, ay: ay / al, az: az / al,
      h, w, age: -delay, life,
      spin: rng() * TAU, seed: rng(),
    });
  }

  function spawnMist(x, y, z, vx, vy, vz, r0, r1, life, glow, drag = 1.6) {
    if (mists.length >= MAX_MIST) mists.shift();
    mists.push({
      x, y, z, vx, vy, vz, r0, r1, age: 0, life, glow, drag,
      spin: rng() * TAU, spinV: (rng() - 0.5) * 2.0, seed: rng(),
    });
  }

  function spawnWave(x, y, z, r0, r1, h0, h1, life, kind = 0) {
    if (waves.length >= MAX_WAVES) waves.shift();
    waves.push({
      x, y, z, r0, r1, h0, h1, age: 0, life, kind,
      spin: rng() * TAU, seed: rng() * 0.95,
    });
  }

  const SHARD_ARCHETYPES = [
    [0.52, 1.65, 0.44,  0.22], // razor crystal splinter
    [1.45, 0.36, 1.18, -0.15], // broad flat ice plate
    [1.12, 0.88, 0.56,  0.32], // beveled crystal wedge
    [0.86, 1.05, 0.92, -0.26], // chunky Voronoi crystal prism
  ];

  function spawnShard(x, y, z, vx, vy, vz, size, life, grav = 9.5) {
    if (shards.length >= MAX_SHARDS) shards.shift();
    const a = SHARD_ARCHETYPES[(shards.length + Math.floor(rng() * 4)) & 3];
    shards.push({
      x, y, z, vx, vy, vz, size, age: 0, life, grav, settled: false,
      sx: a[0] * (0.85 + rng() * 0.30),
      sy: a[1] * (0.85 + rng() * 0.30),
      sz: a[2] * (0.85 + rng() * 0.30),
      sk: a[3] * (0.6 + rng() * 0.8),
      rx: rng() * TAU, ry: rng() * TAU, rz: rng() * TAU,
      rvx: (rng() - 0.5) * 14, rvy: (rng() - 0.5) * 14, rvz: (rng() - 0.5) * 14,
    });
  }

  function detonate(bolt) {
    const ix = bolt.x, iz = bolt.z;
    const gy = heightAt(ix, iz);
    const iy = Math.max(gy + 0.12, bolt.y);
    const sc = bolt.blastScale;
    const heavy = sc >= 1.25;

    // 1) Houdini-Style Radial Cut-Crystal Spire Burst erupting from impact!
    // (Yields center stage cleanly when 30-piece Houdini VAT Crystal Growth+RBD Shatter is active)
    if (!vatSpires) {
      const spireCount = heavy ? 14 : Math.round(5 * sc);
      for (let i = 0; i < spireCount; i++) {
        const ringT = i / spireCount;
        const a = ringT * TAU + (rng() - 0.5) * 0.35;
        const isCenter = heavy && i < 3;
        const dist = isCenter ? (0.18 + rng() * 0.55) * sc : (0.55 + rng() * (heavy ? 1.85 : 0.95)) * sc;
        const sx = ix + Math.cos(a) * dist;
        const sz = iz + Math.sin(a) * dist;
        const sy = heightAt(sx, sz) - 0.08;
        const tilt = isCenter ? 0.18 + rng() * 0.22 : 0.42 + rng() * 0.48;
        const ax = Math.cos(a) * Math.sin(tilt);
        const ay = Math.cos(tilt);
        const az = Math.sin(a) * Math.sin(tilt);
        const h = (isCenter ? (2.1 + rng() * 1.1) : (0.95 + rng() * 1.25)) * sc;
        const w = (isCenter ? 0.72 : 0.42 + rng() * 0.26) * sc;
        spawnSpire(sx, sy, sz, ax, ay, az, h, w, (heavy ? 2.8 : 1.7) + rng() * 0.6, i * 0.014);
      }
    }

    // 2) Billowing Cryogenic Dry-Ice Vapor Cloud (sinks & rolls outward cleanly!)
    const mistCount = Math.round(16 * Math.min(1.8, sc));
    for (let i = 0; i < mistCount; i++) {
      const th = rng() * TAU;
      const ph = rng() * Math.PI * 0.62;
      const spd = (1.5 + rng() * 3.4) * sc;
      const vx = Math.cos(th) * Math.sin(ph) * spd;
      const vy = Math.cos(ph) * spd * 0.82 + 0.45 * sc;
      const vz = Math.sin(th) * Math.sin(ph) * spd;
      const isCore = i < mistCount * 0.45;
      spawnMist(
        ix + vx * 0.10, iy + 0.20 + vy * 0.06, iz + vz * 0.10,
        vx, vy, vz,
        (isCore ? 0.48 : 0.68) * sc,
        (isCore ? 2.05 : 3.05) * sc,
        (isCore ? 0.72 : 1.38 + rng() * 0.55) * Math.min(1.4, 0.78 + sc * 0.32),
        isCore ? 1.0 : 0.52 + rng() * 0.30,
        2.2,
      );
    }

    // 3) Dual-Layer Fluid-Painted Anime Post-Impact Frost Shockwaves (airy cold-mist crest + sweeping translucent ice-wind arcs!)
    spawnWave(ix, gy + 0.04, iz, 0.55 * sc, 3.65 * sc, 0.36 * sc, 1.02 * sc, 0.90 + sc * 0.20, 1);
    spawnWave(ix, gy + 0.05, iz, 0.68 * sc, 4.45 * sc, 0.24 * sc, 0.70 * sc, 0.54 + sc * 0.14, 0);
    if (heavy) {
      spawnWave(ix, gy + 0.06, iz, 1.05 * sc, 5.25 * sc, 0.28 * sc, 0.60 * sc, 0.72, 0);
    }

    // 4) Explosive Houdini RBD Multi-Shape Crystal Shatter Shards (bounce & settle!)
    const shCount = Math.round(30 * Math.min(1.9, sc));
    for (let i = 0; i < shCount; i++) {
      const a = rng() * TAU;
      const spd = (2.6 + rng() * 8.2) * sc;
      const vy = (2.8 + rng() * 7.0) * sc;
      spawnShard(
        ix + Math.cos(a) * 0.35 * sc, iy + 0.35, iz + Math.sin(a) * 0.35 * sc,
        Math.cos(a) * spd, vy, Math.sin(a) * spd,
        (0.08 + rng() * 0.11) * Math.min(1.45, 0.8 + sc * 0.35),
        1.45 + rng() * 1.15,
        11.2,
      );
    }

    if (ribbons) {
      if (bolt.ribbonId) { ribbons.end(bolt.ribbonId); bolt.ribbonId = 0; }
      if (bolt.mistRibbonId) { ribbons.end(bolt.mistRibbonId); bolt.mistRibbonId = 0; }
    }

    if (onImpact) {
      onImpact([ix, gy, iz], {
        kind: bolt.kind,
        radius: 3.4 * sc,
        scale: sc,
        heavy,
      });
    }
  }

  function launch(origin, target, {
    kind = 'quick',
    chargeTime = 0.20,
    scale = 0.72,
    lengthScale = 1.25,
    speed = 18.5,
    arcLift = 0.16,
    blastScale = 1.0,
    sigilScale = 1.0,
    tier = 0,
  } = {}) {
    if (bolts.length >= MAX_BOLTS) bolts.shift();
    const ox = origin[0], oy = origin[1], oz = origin[2];
    const tx = target[0], ty = target[1], tz = target[2];
    const dx = tx - ox, dy = ty - oy, dz = tz - oz;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const fx = dx / dist, fy = dy / dist, fz = dz / dist;

    // Open crisp snowflake-rune sigil right in front of caster (sized cleanly above floor level)!
    const rSig0 = Math.min(1.18, Math.max(0.76, scale * 1.12 * sigilScale));
    spawnSigil([ox + fx * 0.26, oy + fy * 0.26 + 0.08, oz + fz * 0.26], [fx, fy, fz], rSig0, chargeTime + 0.38, tier);
    if (tier >= 1) {
      const rSig1 = Math.min(1.42, scale * 1.24 * sigilScale);
      spawnSigil([ox + fx * 0.68, oy + fy * 0.68 + 0.12, oz + fz * 0.68], [fx, fy, fz], rSig1, chargeTime + 0.45, 1);
    }

    const flightDur = clamp(dist / Math.max(6, speed), 0.16, 1.5);
    bolts.push({
      kind,
      ox, oy, oz, tx, ty, tz,
      x: ox, y: oy, z: oz,
      fx, fy, fz,
      chargeTime,
      flightDur,
      arcLift,
      scale,
      lengthScale,
      blastScale,
      tier,
      age: 0,
      launched: false,
      ribbonId: 0,
      mistRibbonId: 0,
      trailAcc: 0,
      heatAcc: 0,
      spin: rng() * TAU,
      seed: rng(),
    });

    if (onCast) {
      onCast(origin, [fx, fy, fz], { kind, scale, tier, heavy: tier >= 1 });
    }
  }

  // ---- 3 Curated Starter Ice Presets (exact mirror of Fireball's 3 starter moves!)
  function quick(origin, target, { scale = 1.0 } = {}) {
    launch(origin, target, {
      kind: 'quick',
      chargeTime: 0.20,
      scale: 0.66 * scale,
      lengthScale: 1.25,
      speed: 19.0,
      arcLift: 0.14,
      blastScale: 1.0 * scale,
      sigilScale: 1.0,
      tier: 0,
    });
  }

  function grand(origin, target, { scale = 1.0 } = {}) {
    launch(origin, target, {
      kind: 'grand',
      chargeTime: 0.90,
      scale: 1.18 * scale,
      lengthScale: 1.48,
      speed: 16.5,
      arcLift: 0.42,
      blastScale: 1.62 * scale,
      sigilScale: 1.25,
      tier: 1,
    });
  }

  function volley(origin, targets, { scale = 1.0 } = {}) {
    const list = Array.isArray(targets) && targets.length
      ? targets
      : [[0, 1.0, -3.4], [-2.5, 1.0, -2.8], [2.5, 1.0, -2.8], [-4.5, 1.0, -1.8], [4.5, 1.0, -1.8]];
    const ox = origin[0], oy = origin[1], oz = origin[2];
    // Compute caster right vector from primary target so the 5 frost sigils fan cleanly left-to-right!
    const t0 = list[0];
    let fx = t0[0] - ox, fz = t0[2] - oz;
    const fl = Math.hypot(fx, fz) || 1;
    fx /= fl; fz /= fl;
    const rx = -fz, rz = fx;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      const u = (i - (list.length - 1) * 0.5);
      const sideOff = u * 0.52;
      const liftOff = 0.28 + Math.max(0, 1.0 - Math.abs(u) * 0.45) * 0.35;
      sched.push({
        delay: i * 0.16,
        fn: () => launch(
          [ox + rx * sideOff, oy + liftOff, oz + rz * sideOff],
          t,
          {
            kind: 'volley',
            chargeTime: 0.16,
            scale: 0.56 * scale,
            lengthScale: 1.20,
            speed: 20.0,
            arcLift: 0.22 + (i % 2) * 0.18,
            blastScale: 0.84 * scale,
            sigilScale: 0.88,
            tier: 0,
          },
        ),
      });
    }
  }

  // ---- Simulation Update & GPU Buffer Upload
  function update(dt, camera) {
    uTime.value += dt;

    for (let i = sched.length - 1; i >= 0; i--) {
      sched[i].delay -= dt;
      if (sched[i].delay <= 0) sched.splice(i, 1)[0].fn();
    }

    // 1) Step flying & charging ice bolts
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.age += dt;
      b.spin += dt * (b.launched ? 8.5 : 2.6);

      if (b.age < b.chargeTime) {
        const cu = clamp(b.age / Math.max(0.01, b.chargeTime), 0, 1);
        const pinch = b.tier >= 1 && cu > 0.84 ? (cu - 0.84) / 0.16 : 0;
        const pinchEase = pinch * pinch;
        const recoil = -0.34 * pinchEase;
        b.x = b.ox + b.fx * (0.28 + 0.24 * cu + recoil);
        b.y = b.oy + b.fy * (0.28 + 0.24 * cu + recoil);
        b.z = b.oz + b.fz * (0.28 + 0.24 * cu + recoil);
        const growS = 0.20 + 0.85 * Math.pow(Math.min(1, cu / 0.86), 0.62);
        b.curS = b.scale * (growS * (1.0 - 0.16 * pinchEase));
        b.curLen = b.lengthScale * (0.55 + 0.45 * cu + 0.22 * pinchEase);
        b.alpha = Math.min(1, cu * 3.5);
        b.chargeU = cu;

        b.trailAcc += dt * (b.tier >= 1 ? 22 : 10);
        while (b.trailAcc >= 1) {
          b.trailAcc -= 1;
          const a = rng() * TAU, el = (rng() - 0.4) * 2.0;
          const dist = b.scale * (2.2 + rng() * 1.8);
          const sx = b.x + Math.cos(a) * dist;
          const sy = b.y + el * b.scale * 1.2;
          const sz = b.z + Math.sin(a) * dist;
          spawnShard(sx, sy, sz, (b.x - sx) * 3.8, (b.y - sy) * 3.8, (b.z - sz) * 3.8, 0.055, 0.30, 0.0);
        }
        b.heatAcc += dt;
        if (b.tier >= 1 && b.heatAcc >= 0.30 && onFly) {
          b.heatAcc = 0;
          onFly([b.x, b.y, b.z], [b.fx, b.fy, b.fz], { kind: b.kind, scale: b.curS, charging: true });
        }
      } else {
        if (!b.launched) {
          b.launched = true;
          b.ox = b.x; b.oy = b.y; b.oz = b.z;
          b.heatAcc = 0;
          if (ribbons) {
            b.ribbonId = ribbons.begin({
              palette: 'ice',
              width: b.scale * (b.tier >= 1 ? 1.38 : 1.08),
              life: b.tier >= 1 ? 0.54 : 0.40,
              minStep: 0.14,
            });
            ribbons.push(b.ribbonId, [b.x, b.y, b.z]);
          }
          if (onFly) onFly([b.x, b.y, b.z], [b.fx, b.fy, b.fz], { kind: b.kind, scale: b.scale, launching: true });
        }
        const fu = clamp((b.age - b.chargeTime) / b.flightDur, 0, 1);
        const prevX = b.x, prevY = b.y, prevZ = b.z;
        const ease = fu < 0.22 ? fu * 0.92 + 0.08 * fu * fu : fu;
        b.x = lerp(b.ox, b.tx, ease);
        b.z = lerp(b.oz, b.tz, ease);
        b.y = lerp(b.oy, b.ty, ease) + Math.sin(ease * Math.PI) * b.arcLift;
        const vx = b.x - prevX, vy = b.y - prevY, vz = b.z - prevZ;
        const vl = Math.hypot(vx, vy, vz);
        if (vl > 1e-4) { b.fx = vx / vl; b.fy = vy / vl; b.fz = vz / vl; }
        b.curS = b.scale;
        b.curLen = b.lengthScale * 1.15;
        b.alpha = 1.0;
        b.chargeU = 1.0;
        if (b.ribbonId && ribbons) ribbons.push(b.ribbonId, [b.x, b.y, b.z]);

        // Dense sub-stepped silky volumetric cold-vapor trail (negative glow = velvety trail mode!) + crystal flecks
        b.trailAcc += dt * (b.tier >= 1 ? 82 : 60);
        const steps = Math.floor(b.trailAcc);
        if (steps > 0) {
          b.trailAcc -= steps;
          for (let sIdx = 0; sIdx < steps; sIdx++) {
            const sf = (sIdx + 0.5) / steps;
            const mx = lerp(prevX, b.x, sf);
            const my = lerp(prevY, b.y, sf);
            const mz = lerp(prevZ, b.z, sf);
            const jx = (rng() - 0.5) * b.scale * 0.14;
            const jy = (rng() - 0.5) * b.scale * 0.14;
            const jz = (rng() - 0.5) * b.scale * 0.14;
            spawnMist(
              mx - b.fx * b.scale * 0.45 + jx,
              my - b.fy * b.scale * 0.45 + jy,
              mz - b.fz * b.scale * 0.45 + jz,
              -b.fx * 0.55 + jx * 0.8, -0.22 + rng() * 0.24, -b.fz * 0.55 + jz * 0.8,
              b.scale * 0.30, b.scale * 1.72,
              0.56 + rng() * 0.24,
              -0.78, // negative = ultra-silky Gaussian-feathered volumetric cold-vapor trail!
              2.5,
            );
            if (rng() < 0.34) {
              spawnShard(
                mx + jx * 2.5, my + jy * 2.5, mz + jz * 2.5,
                -b.fx * 1.8 + (rng() - 0.5) * 1.6, (rng() - 0.3) * 1.3, -b.fz * 1.8 + (rng() - 0.5) * 1.6,
                0.040 + rng() * 0.036, 0.36 + rng() * 0.26, 4.8,
              );
            }
          }
        }
        b.heatAcc += dt;
        if (b.heatAcc >= 0.16 && onFly) {
          b.heatAcc = 0;
          onFly([b.x, b.y, b.z], [b.fx, b.fy, b.fz], { kind: b.kind, scale: b.scale, launching: false });
        }

        if (fu >= 1.0) {
          detonate(b);
          bolts.splice(i, 1);
        }
      }
    }

    // 2) Step sigils
    for (let i = sigils.length - 1; i >= 0; i--) {
      const s = sigils[i];
      s.age += dt;
      s.spin += dt * (s.tier >= 1 ? 1.8 : 2.8);
      if (s.age >= s.life) sigils.splice(i, 1);
    }

    // 3) Step Houdini impact crystal spires
    for (let i = spires.length - 1; i >= 0; i--) {
      const sp = spires[i];
      sp.age += dt;
      if (sp.age >= sp.life) spires.splice(i, 1);
    }

    // 4) Step dry-ice vapor plumes (cryogenic sinking + drag!)
    for (let i = mists.length - 1; i >= 0; i--) {
      const m = mists[i];
      m.age += dt;
      if (m.age >= m.life) { mists.splice(i, 1); continue; }
      const damp = Math.exp(-m.drag * dt);
      m.vx *= damp; m.vy = m.vy * damp - 0.32 * dt; m.vz *= damp;
      m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
      const floorY = heightAt(m.x, m.z) + 0.16;
      if (m.y < floorY) { m.y = floorY; m.vy = Math.max(0, m.vy); }
      m.spin += m.spinV * dt;
    }

    // 5) Step anime frost shockwaves
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i];
      w.age += dt;
      w.spin += dt * 0.55;
      if (w.age >= w.life) waves.splice(i, 1);
    }

    // 6) Step Houdini RBD 4-archetype crystal shards (bounce & settle cleanly on ground!)
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i];
      s.age += dt;
      if (s.age >= s.life) { shards.splice(i, 1); continue; }
      if (!s.settled) {
        s.vy -= s.grav * dt;
        s.vx *= Math.exp(-0.65 * dt);
        s.vz *= Math.exp(-0.65 * dt);
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        s.rx += s.rvx * dt; s.ry += s.rvy * dt; s.rz += s.rvz * dt;
        const gy = heightAt(s.x, s.z) + Math.max(0.03, s.size * s.sy * 0.42);
        if (s.y <= gy) {
          s.y = gy;
          if (Math.abs(s.vy) < 0.95) {
            s.vy = 0; s.vx *= 0.45; s.vz *= 0.45;
            s.rvx *= 0.25; s.rvy *= 0.25; s.rvz *= 0.25;
            if (Math.hypot(s.vx, s.vz) < 0.22) s.settled = true;
          } else {
            s.vy = Math.abs(s.vy) * 0.36;
            s.vx *= 0.60; s.vz *= 0.60;
            s.rvx *= 0.65; s.rvy *= 0.65; s.rvz *= 0.65;
          }
        }
      }
    }

    // ---- Upload to Instanced GPU Buffers (0 draws when idle!)
    const nB = bolts.length;
    spearLayer.geo.instanceCount = nB;
    slipLayer.geo.instanceCount = nB;
    spearLayer.mesh.visible = nB > 0;
    slipLayer.mesh.visible = nB > 0;
    if (nB > 0) {
      for (let i = 0; i < nB; i++) {
        const b = bolts[i], j = i * 4;
        spearLayer.arrays.iPos[j] = b.x; spearLayer.arrays.iPos[j + 1] = b.y; spearLayer.arrays.iPos[j + 2] = b.z; spearLayer.arrays.iPos[j + 3] = b.curS;
        spearLayer.arrays.iDir[j] = b.fx; spearLayer.arrays.iDir[j + 1] = b.fy; spearLayer.arrays.iDir[j + 2] = b.fz; spearLayer.arrays.iDir[j + 3] = b.curLen;
        spearLayer.arrays.iMeta[j] = b.alpha; spearLayer.arrays.iMeta[j + 1] = b.seed; spearLayer.arrays.iMeta[j + 2] = b.spin; spearLayer.arrays.iMeta[j + 3] = b.chargeU;

        slipLayer.arrays.iPos[j] = b.x; slipLayer.arrays.iPos[j + 1] = b.y; slipLayer.arrays.iPos[j + 2] = b.z; slipLayer.arrays.iPos[j + 3] = b.curS * 1.12;
        slipLayer.arrays.iDir[j] = b.fx; slipLayer.arrays.iDir[j + 1] = b.fy; slipLayer.arrays.iDir[j + 2] = b.fz; slipLayer.arrays.iDir[j + 3] = b.launched ? 1.45 : 0.45;
        slipLayer.arrays.iMeta[j] = b.launched ? b.alpha : b.alpha * 0.5; slipLayer.arrays.iMeta[j + 1] = b.seed; slipLayer.arrays.iMeta[j + 2] = b.spin; slipLayer.arrays.iMeta[j + 3] = 1.0;
      }
      spearLayer.buffers.iPos.needsUpdate = spearLayer.buffers.iDir.needsUpdate = spearLayer.buffers.iMeta.needsUpdate = true;
      slipLayer.buffers.iPos.needsUpdate = slipLayer.buffers.iDir.needsUpdate = slipLayer.buffers.iMeta.needsUpdate = true;
    }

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

    const nSp = spires.length;
    spireLayer.geo.instanceCount = nSp;
    spireLayer.mesh.visible = nSp > 0;
    if (nSp > 0) {
      for (let i = 0; i < nSp; i++) {
        const sp = spires[i], j = i * 4;
        const u = sp.age < 0 ? -1 : clamp(sp.age / sp.life, 0, 1);
        const emerge = sp.age < 0 ? 0 : Math.min(1, 1 - Math.pow(1 - Math.min(1, sp.age / 0.12), 3));
        spireLayer.arrays.iPos[j] = sp.x; spireLayer.arrays.iPos[j + 1] = sp.y; spireLayer.arrays.iPos[j + 2] = sp.z; spireLayer.arrays.iPos[j + 3] = sp.h;
        spireLayer.arrays.iAxis[j] = sp.ax; spireLayer.arrays.iAxis[j + 1] = sp.ay; spireLayer.arrays.iAxis[j + 2] = sp.az; spireLayer.arrays.iAxis[j + 3] = sp.w;
        spireLayer.arrays.iState[j] = u; spireLayer.arrays.iState[j + 1] = emerge; spireLayer.arrays.iState[j + 2] = sp.spin; spireLayer.arrays.iState[j + 3] = sp.seed;
      }
      spireLayer.buffers.iPos.needsUpdate = spireLayer.buffers.iAxis.needsUpdate = spireLayer.buffers.iState.needsUpdate = true;
    }

    const nM = mists.length;
    mistLayer.geo.instanceCount = nM;
    mistLayer.mesh.visible = nM > 0;
    if (nM > 0) {
      if (camera) {
        const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
        for (let i = 0; i < nM; i++) {
          const m = mists[i];
          const dx = m.x - cx, dy = m.y - cy, dz = m.z - cz;
          m._d2 = dx * dx + dy * dy + dz * dz;
        }
        mists.sort((a, b) => b._d2 - a._d2);
      }
      for (let i = 0; i < nM; i++) {
        const m = mists[i], j = i * 4;
        const u = clamp(m.age / m.life, 0, 1);
        const rad = lerp(m.r0, m.r1, Math.pow(u, 0.52));
        mistLayer.arrays.iPos[j] = m.x; mistLayer.arrays.iPos[j + 1] = m.y; mistLayer.arrays.iPos[j + 2] = m.z; mistLayer.arrays.iPos[j + 3] = rad;
        mistLayer.arrays.iMeta[j] = u; mistLayer.arrays.iMeta[j + 1] = m.glow; mistLayer.arrays.iMeta[j + 2] = m.spin; mistLayer.arrays.iMeta[j + 3] = m.seed;
      }
      mistLayer.buffers.iPos.needsUpdate = mistLayer.buffers.iMeta.needsUpdate = true;
    }

    const nW = waves.length;
    waveLayer.geo.instanceCount = nW;
    waveLayer.mesh.visible = nW > 0;
    if (nW > 0) {
      for (let i = 0; i < nW; i++) {
        const w = waves[i], j = i * 4;
        const u = clamp(w.age / w.life, 0, 1);
        const expU = Math.pow(u, w.kind === 0 ? 0.36 : 0.46);
        const rad = lerp(w.r0, w.r1, expU);
        const h = lerp(w.h0, w.h1, Math.sin(u * Math.PI * (w.kind === 0 ? 0.82 : 0.72)));
        waveLayer.arrays.iPos[j] = w.x; waveLayer.arrays.iPos[j + 1] = w.y; waveLayer.arrays.iPos[j + 2] = w.z; waveLayer.arrays.iPos[j + 3] = rad;
        waveLayer.arrays.iState[j] = u; waveLayer.arrays.iState[j + 1] = h; waveLayer.arrays.iState[j + 2] = w.spin; waveLayer.arrays.iState[j + 3] = w.kind + w.seed;
      }
      waveLayer.buffers.iPos.needsUpdate = waveLayer.buffers.iState.needsUpdate = true;
    }

    const nSh = shards.length;
    shardLayer.geo.instanceCount = nSh;
    shardLayer.mesh.visible = nSh > 0;
    if (nSh > 0) {
      for (let i = 0; i < nSh; i++) {
        const s = shards[i], j = i * 4;
        const u = clamp(s.age / s.life, 0, 1);
        const alpha = (1 - Math.pow(clamp((u - 0.72) / 0.28, 0, 1), 1.6)) * Math.min(1, u * 12);
        shardLayer.arrays.iPos[j] = s.x; shardLayer.arrays.iPos[j + 1] = s.y; shardLayer.arrays.iPos[j + 2] = s.z; shardLayer.arrays.iPos[j + 3] = s.size * (1 - u * 0.25);
        shardLayer.arrays.iRot[j] = s.rx; shardLayer.arrays.iRot[j + 1] = s.ry; shardLayer.arrays.iRot[j + 2] = s.rz; shardLayer.arrays.iRot[j + 3] = alpha;
        shardLayer.arrays.iShape[j] = s.sx; shardLayer.arrays.iShape[j + 1] = s.sy; shardLayer.arrays.iShape[j + 2] = s.sz; shardLayer.arrays.iShape[j + 3] = s.sk;
      }
      shardLayer.buffers.iPos.needsUpdate = shardLayer.buffers.iRot.needsUpdate = shardLayer.buffers.iShape.needsUpdate = true;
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
    if (colour) uFog.value.copy(colour.isColor ? colour : new THREE.Color(...colour));
    if (density !== undefined) uFogD.value = density;
  }

  function clear() {
    for (const b of bolts) if (b.ribbonId && ribbons) ribbons.end(b.ribbonId);
    bolts.length = 0;
    sigils.length = 0;
    spires.length = 0;
    mists.length = 0;
    waves.length = 0;
    shards.length = 0;
    sched.length = 0;
    spearLayer.geo.instanceCount = 0; spearLayer.mesh.visible = false;
    slipLayer.geo.instanceCount = 0; slipLayer.mesh.visible = false;
    sigilLayer.geo.instanceCount = 0; sigilLayer.mesh.visible = false;
    spireLayer.geo.instanceCount = 0; spireLayer.mesh.visible = false;
    mistLayer.geo.instanceCount = 0; mistLayer.mesh.visible = false;
    waveLayer.geo.instanceCount = 0; waveLayer.mesh.visible = false;
    shardLayer.geo.instanceCount = 0; shardLayer.mesh.visible = false;
  }

  function warm(renderer) {
    if (!renderer) return;
    const tmpScene = new THREE.Scene();
    const tmpCam = new THREE.PerspectiveCamera(45, 1, 0.1, 20);
    tmpCam.position.set(0, 1, 4);
    const meshes = [spearLayer.mesh, slipLayer.mesh, sigilLayer.mesh, spireLayer.mesh, mistLayer.mesh, waveLayer.mesh, shardLayer.mesh];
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
    grand,
    volley,
    launch,
    update,
    setDepth,
    setFog,
    setVatSpires: (v) => { vatSpires = !!v; },
    clear,
    warm,
    isActive: () => bolts.length > 0 || sigils.length > 0 || spires.length > 0 || mists.length > 0 || waves.length > 0 || shards.length > 0 || sched.length > 0,
  };
}
