/* ==========================================================================
   vfx-ice-eruption.js — Modular 3D Stylized UE5 Ice-Spike Ground Eruption Kit
   (Deep Sapphire -> Luminous Ice-Cyan -> Pure Frost-White Cut-Crystal Spires)

   One job: erupt sculpted, jagged, translucent 3D glacial ice spikes directly
   out of real sloped game terrain (`heightAt`) with glowing frost-crust ground
   collars, internal turquoise subsurface refraction, diamond frost flecks, and
   physical 3D crystal shatter breakup at the end of their life!

   Built from her ArtStation / UE5 ice-spike references (4 Dec 2026) and
   designed to compose seamlessly with Liora's foundational VFX kits:
     - vfx-air-shear.js        (clear icy Schlieren shock domes & Mach refraction)
     - vfx-ground-fracture.js  (real dry-plates.json cracks & icy fissure flames)
     - vfx-smoke-aftermath.js  (Ghibli frost mist, 3D crystal shards & sparks)
     - vfx-sigil-barrage.js    (impactCluster() erupts right where lances strike!)

   Usage:
     import { createVfxIceEruption } from './vfx-ice-eruption.js';

     const iceFx = createVfxIceEruption({
       heightAt: (x, z) => level.heightAt(x, z),
       fog: { colour: 0x0b1630, density: 0.009 },
       sunDir: new THREE.Vector3(0.46, 0.80, 0.38).normalize(),
       onErupt: (pos, info) => { ... },
       onShatter: (pos, info) => { ... },
       seed: 20261208,
     });
     scene.add(iceFx.object);
     iceFx.warm(renderer);

     iceFx.ring(origin, { radius: 4.0, duration: 5.4 });
     iceFx.line(origin, { yaw: 0.4, length: 10.5, duration: 5.4 });
     iceFx.fan(origin, { yaw: 0.4, duration: 5.4 });
     iceFx.crescent(origin, { yaw: 0.4, radius: 3.8, duration: 5.4 });
     iceFx.impactCluster(origin, { heavy: true, scale: 1.0, duration: 3.6 });
     iceFx.update(dt, camera);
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

// ============================================================================
// 1. Sculpted Jagged 3D Ice-Crystal Spire Geometry (Flat Cut-Ice Facets + Spurs)
//    Base anchored at y = -0.14 (embedded cleanly into sloped terrain),
//    razor crystal needle tip at y = +1.0!
// ============================================================================
function buildCrystalSpireGeo() {
  const pos = [];
  const nor = [];
  const meta = []; // x: heightU (0..1), y: ridgeMask (0..1), z: facetShadeSeed (0..1)

  function pushTri(a, b, c, ma, mb, mc, seedVal) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    meta.push(ma[0], ma[1], seedVal, mb[0], mb[1], seedVal, mc[0], mc[1], seedVal);
  }

  // Asymmetric 5-sided stylized crystal shaft with slight organic curve & stepped bevels
  const SIDES = 5;
  const angs = [0.0, 1.18, 2.48, 3.82, 5.08];
  const radScale = [1.14, 0.92, 1.06, 0.88, 1.02];

  // Cross-section rings: [y, radius, bendX, bendZ]
  const ringsDef = [
    [-0.14, 0.25,  0.000,  0.000], // embedded base skirt
    [ 0.14, 0.23,  0.008,  0.004], // thick faceted lower body
    [ 0.44, 0.175, 0.024,  0.010], // mid crystal step
    [ 0.72, 0.102, 0.042,  0.016], // upper tapered bevel
  ];
  const tip = [0.058, 1.00, 0.022];

  const rings = ringsDef.map(([y, r, bx, bz]) => {
    const pts = [];
    for (let i = 0; i < SIDES; i++) {
      const rr = r * radScale[i];
      pts.push([bx + Math.cos(angs[i]) * rr, y, bz + Math.sin(angs[i]) * rr]);
    }
    return pts;
  });

  for (let r = 0; r < rings.length - 1; r++) {
    const h0 = clamp((ringsDef[r][0] + 0.14) / 1.14, 0, 1);
    const h1 = clamp((ringsDef[r + 1][0] + 0.14) / 1.14, 0, 1);
    for (let i = 0; i < SIDES; i++) {
      const j = (i + 1) % SIDES;
      const fSeed = ((r * 7 + i * 13) % 17) / 17;
      // Right-handed outward winding: base[i] -> base[j] -> upper[j]
      pushTri(rings[r][i], rings[r][j], rings[r + 1][j], [h0, 1.0], [h0, 1.0], [h1, 1.0], fSeed);
      pushTri(rings[r][i], rings[r + 1][j], rings[r + 1][i], [h0, 1.0], [h1, 1.0], [h1, 1.0], (fSeed + 0.23) % 1);
    }
  }

  // Razor needle tip pyramid from top ring
  const topRing = rings[rings.length - 1];
  const topH = clamp((ringsDef[ringsDef.length - 1][0] + 0.14) / 1.14, 0, 1);
  for (let i = 0; i < SIDES; i++) {
    const j = (i + 1) % SIDES;
    const fSeed = ((i * 19 + 5) % 23) / 23;
    pushTri(topRing[i], topRing[j], tip, [topH, 1.0], [topH, 1.0], [1.0, 1.0], fSeed);
  }

  // Two asymmetric secondary crystal buttress spurs jutting off the lower third (iconic UE5 crystal cluster silhouette!)
  const spurs = [
    { ang: 0.55, y0: -0.06, y1: 0.42, r0: 0.13, lean: 0.23 },
    { ang: 3.45, y0: -0.04, y1: 0.34, r0: 0.11, lean: 0.20 },
  ];
  for (let s = 0; s < spurs.length; s++) {
    const sp = spurs[s];
    const ca = Math.cos(sp.ang), sa = Math.sin(sp.ang);
    const rx = -sa, rz = ca;
    const b0 = [ca * 0.12 + rx * sp.r0 * 0.65, sp.y0, sa * 0.12 + rz * sp.r0 * 0.65];
    const b1 = [ca * 0.12 - rx * sp.r0 * 0.65, sp.y0, sa * 0.12 - rz * sp.r0 * 0.65];
    const b2 = [ca * (0.12 + sp.r0 * 1.1), sp.y0 + 0.03, sa * (0.12 + sp.r0 * 1.1)];
    const b3 = [ca * 0.04, sp.y0 + 0.06, sa * 0.04];
    const st = [ca * (0.14 + sp.lean), sp.y1, sa * (0.14 + sp.lean)];
    const hBase = 0.08;
    const hTip = clamp(sp.y1 + 0.25, 0.35, 0.85);
    pushTri(b0, b2, st, [hBase, 0.8], [hBase, 1.0], [hTip, 1.0], 0.18 + s * 0.37);
    pushTri(b2, b1, st, [hBase, 1.0], [hBase, 0.8], [hTip, 1.0], 0.62 + s * 0.19);
    pushTri(b1, b3, st, [hBase, 0.8], [hBase, 0.6], [hTip, 1.0], 0.41 + s * 0.27);
    pushTri(b3, b0, st, [hBase, 0.6], [hBase, 0.8], [hTip, 1.0], 0.83 - s * 0.31);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aMeta', new THREE.Float32BufferAttribute(meta, 3));
  return g;
}

// ============================================================================
// 2. Angular 3D Ice-Crystal Shatter Chunk Geometry (Tumbling Debris!)
// ============================================================================
function buildIceShardGeo() {
  const pos = [];
  const nor = [];
  const meta = [];

  function pushTri(a, b, c, s) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    meta.push(s, s, s);
  }

  // Sharp asymmetric elongated diamond shard (8 facets)
  const top = [0.02, 0.55, 0.01];
  const bot = [-0.02, -0.48, -0.01];
  const ring = [
    [ 0.22,  0.06,  0.00],
    [ 0.02, -0.04,  0.19],
    [-0.20,  0.04,  0.03],
    [-0.01, -0.02, -0.18],
  ];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    pushTri(ring[i], ring[j], top, (i * 0.23 + 0.1) % 1);
    pushTri(ring[j], ring[i], bot, (i * 0.29 + 0.5) % 1);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(meta, 1));
  return g;
}

// ============================================================================
// 3. Shaders — UE5 Translucent Inner-Glow Cut-Crystal Ice + Ground Frost Crust
// ============================================================================

// ---- 3A. 3D Sculpted Ice Spires Shader (Deep Sapphire -> Turquoise Core -> Frost White!)
const SPIKE_VS = /* glsl */`
attribute vec3 aMeta;   // x: heightU, y: ridgeMask, z: facetSeed
attribute vec4 iPos;    // xyz: world base pos, w: heightScale (m)
attribute vec4 iDir;    // xyz: unit growth axis (tilted outward!), w: radialScale (m)
attribute vec4 iState;  // x: popScale (0..1.12), y: alpha (0..1), z: shatterU (0..1), w: rollAngle (rad)

varying vec3 vN, vW, vLocal;
varying float vH, vFacet, vAlpha, vShatter, vDist;

void main() {
  if (iState.x <= 0.005 || iState.y <= 0.005 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 axis = normalize(iDir.xyz);
  vec3 refUp = abs(axis.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(refUp, axis));
  vec3 fwd = cross(axis, right);

  float cr = cos(iState.w), sr = sin(iState.w);
  vec2 lp = vec2(position.x * cr - position.z * sr, position.x * sr + position.z * cr) * (iDir.w * (0.45 + 0.55 * min(iState.x, 1.0)));
  vec2 ln = vec2(normal.x * cr - normal.z * sr, normal.x * sr + normal.z * cr);

  // Rapid ground emergence: slide up out of terrain cleanly as popScale shoots 0 -> 1.08 -> 1.0!
  float yScaled = position.y * iPos.w * iState.x;
  vec3 wp = iPos.xyz + right * lp.x + fwd * lp.y + axis * yScaled;
  vec3 wn = normalize(right * ln.x + fwd * ln.y + axis * normal.y);

  vN = wn;
  vW = wp;
  vLocal = position;
  vH = aMeta.x;
  vFacet = aMeta.z;
  vAlpha = iState.y;
  vShatter = iState.z;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SPIKE_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uFogD, uT;
varying vec3 vN, vW, vLocal;
varying float vH, vFacet, vAlpha, vShatter, vDist;

float h31(vec3 p) {
  p = fract(p * vec3(127.1, 311.7, 74.7));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}

// Fast 3D cellular fracture distance for translucent internal ice cracks & shatter breakup!
float iceCracks(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      for (int z = -1; z <= 1; z++) {
        vec3 g = vec3(float(x), float(y), float(z));
        vec3 o = vec3(
          h31(i + g),
          h31(i + g + 17.3),
          h31(i + g + 31.7)
        );
        vec3 r = g + o - f;
        float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; }
        else if (d < d2) { d2 = d; }
      }
    }
  }
  return sqrt(d2) - sqrt(d1);
}

void main() {
  // Shatter Voronoi dissolve from upper crystal facets downward when vShatter > 0!
  float crackD = iceCracks(vLocal * 7.2 + vec3(0.0, vFacet * 3.1, 0.0));
  float crackLine = 1.0 - smoothstep(0.02, 0.11, crackD);
  if (vShatter > 0.005) {
    float cellId = h31(floor(vLocal * 7.2 + vec3(0.0, vFacet * 3.1, 0.0)));
    float cutThresh = vShatter * 1.38 - (1.0 - vH) * 0.32;
    if (cellId < cutThresh - 0.06) discard;
  }

  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = normalize(uSun);
  vec3 H = normalize(L + V);

  float ndl = dot(N, L);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.25);
  float spec = pow(max(0.0, dot(N, H)), 38.0);

  // Stylized UE5 translucent cut-ice shading:
  // Deep royal-sapphire shadow planes -> vibrant glacial cyan body -> luminous frost-white core & bevels!
  vec3 deepSapphire = vec3(0.022, 0.145, 0.460);
  vec3 glacialBlue  = vec3(0.075, 0.480, 0.980);
  vec3 iceCyan      = vec3(0.320, 0.880, 1.350);
  vec3 frostWhite   = vec3(1.420, 1.820, 2.200);

  // Flat-faceted contrast between adjacent crystal planes
  float facetLit = smoothstep(-0.35, 0.82, ndl) * 0.72 + vFacet * 0.28;
  vec3 body = mix(deepSapphire, glacialBlue, clamp(facetLit, 0.0, 1.0));

  // Internal turquoise subsurface heart glowing brightest near the base & spine (ArtStation UE5 look!)
  float baseHeart = (1.0 - smoothstep(0.0, 0.62, vH)) * (0.42 + 0.58 * ndv);
  float tipSheen  = smoothstep(0.50, 0.98, vH);
  body = mix(body, iceCyan, clamp(baseHeart * 0.85 + tipSheen * 0.62, 0.0, 1.0));

  // Crisp luminous frost-white tip & grazing Fresnel crystal edges (pushes selectively over bloom 1.02!)
  float edgeGlow = fres * 0.95 + spec * 1.15 + smoothstep(0.76, 1.0, vH) * 0.65;
  vec3 col = mix(body, frostWhite, clamp(edgeGlow * 0.78, 0.0, 1.0));

  // Subtle internal ice fracture veins (brighten dramatically right before shattering!)
  float veinBoost = 0.22 + vShatter * 1.45;
  col += vec3(0.65, 1.15, 1.65) * crackLine * veinBoost;

  // Bright frost-white base collar glow where spike pierces ground
  col += vec3(0.38, 0.88, 1.35) * (1.0 - smoothstep(0.0, 0.22, vH)) * 0.55;

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.82), 0.0, 0.88);
  col = mix(col, uFog, fg);

  // Translucent crystal body: solid along grazing edges, tips & glowing heart; semi-clear in thick facets
  float alpha = clamp((0.76 + fres * 0.22 + baseHeart * 0.16 + tipSheen * 0.12) * vAlpha, 0.0, 0.98);
  gl_FragColor = vec4(col, alpha);
}`;

// ---- 3B. Terrain-Conforming Glowing Ice-Crust & Frost Rime Collar Shader
const CRUST_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world center, w: radius (m)
attribute vec4 iTilt;  // xyz: terrain unit normal, w: rotAngle (rad)
attribute vec4 iState; // x: alpha (0..1), y: growthU (0..1), z: glowBoost (0..2), w: seed

varying vec2 vUv;
varying float vAlpha, vGrow, vGlow, vSeed, vDist;

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 up = normalize(iTilt.xyz);
  vec3 refX = abs(up.x) < 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0);
  vec3 right = normalize(cross(up, refX));
  vec3 fwd = cross(right, up);

  float cs = cos(iTilt.w), sn = sin(iTilt.w);
  vec2 q = position.xy;
  vec2 rq = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs) * (iPos.w * 2.0 * (0.25 + 0.75 * iState.y));

  vec3 wp = iPos.xyz + right * rq.x + fwd * rq.y + up * 0.045;
  vUv = position.xy + 0.5;
  vAlpha = iState.x;
  vGrow = iState.y;
  vGlow = iState.z;
  vSeed = iState.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const CRUST_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uPass;
varying vec2 vUv;
varying float vAlpha, vGrow, vGlow, vSeed, vDist;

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

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r >= 1.0) discard;

  float ang = r > 1e-4 ? atan(p.y, p.x) : 0.0;
  // Jagged crystalline snowflake-star perimeter (never a plain soft circle!)
  float jag = n2(vec2(ang * 3.8 + vSeed * 19.0, r * 3.5)) * 0.34
            + abs(sin(ang * 6.0 + vSeed * 11.0)) * 0.14;
  float edge = 1.0 - smoothstep(0.42, 0.96, r + jag * 0.45);
  if (edge <= 0.01) discard;

  // Radial jagged ice-fracture veins radiating under the frozen crust
  float cracks = pow(max(0.0, 1.0 - abs(sin(ang * 5.0 + n2(p * 4.5 + vSeed * 9.0) * 2.4))), 10.0)
               * (1.0 - smoothstep(0.10, 0.90, r));
  float frostGrain = n2(p * 8.5 + vSeed * 13.0);

  if (uPass < 0.5) {
    // Pass A (NormalBlending): Deep frozen sapphire-cobalt ice bed + frosted rime skirt
    vec3 darkIce = vec3(0.032, 0.165, 0.420);
    vec3 rimeRim = vec3(0.450, 0.780, 1.020);
    vec3 col = mix(darkIce, rimeRim, smoothstep(0.35, 0.85, frostGrain * 0.65 + (1.0 - edge) * 0.55));
    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.82), 0.0, 0.88);
    col = mix(col, uFog, fg);
    gl_FragColor = vec4(col, clamp(edge * 0.68 * vAlpha, 0.0, 0.78));
  } else {
    // Pass B (AdditiveBlending): Incandescent glacial cyan-white heart & radial ice veins!
    float heart = exp(-r * r * 5.2) * (0.65 + 0.55 * vGlow);
    float val = (heart + cracks * 0.95) * edge * vAlpha;
    if (val <= 0.008) discard;
    vec3 col = mix(vec3(0.14, 0.72, 1.48), vec3(1.32, 1.78, 2.15), clamp(heart + cracks * 0.6, 0.0, 1.0));
    float atten = exp(-vDist * uFogD * 0.45);
    gl_FragColor = vec4(col * val * atten, clamp(val, 0.0, 1.0));
  }
}`;

// ---- 3C. 3D Tumbling Shatter Ice Shards Shader
const SHARD_VS = /* glsl */`
attribute float aSeed;
attribute vec4 iPos;   // xyz: world pos, w: scale (m)
attribute vec4 iRot;   // x: pitch, y: yaw, z: roll, w: alpha (0..1)

varying vec3 vN, vW;
varying float vSeed, vAlpha, vDist;

void main() {
  if (iRot.w <= 0.004 || iPos.w <= 0.005) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  float cx = cos(iRot.x), sx = sin(iRot.x);
  float cy = cos(iRot.y), sy = sin(iRot.y);
  float cz = cos(iRot.z), sz = sin(iRot.z);

  // Rotate local vertex & face normal by pitch/yaw/roll
  vec3 p = position * iPos.w;
  vec3 n = normal;

  // Z roll
  p = vec3(p.x * cz - p.y * sz, p.x * sz + p.y * cz, p.z);
  n = vec3(n.x * cz - n.y * sz, n.x * sz + n.y * cz, n.z);
  // X pitch
  p = vec3(p.x, p.y * cx - p.z * sx, p.y * sx + p.z * cx);
  n = vec3(n.x, n.y * cx - n.z * sx, n.y * sx + n.z * cx);
  // Y yaw
  p = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
  n = vec3(n.x * cy + n.z * sy, n.y, -n.x * sy + n.z * cy);

  vec3 wp = iPos.xyz + p;
  vN = normalize(n);
  vW = wp;
  vSeed = aSeed;
  vAlpha = iRot.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SHARD_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uFogD;
varying vec3 vN, vW;
varying float vSeed, vAlpha, vDist;

void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = normalize(uSun);
  vec3 H = normalize(L + V);
  float ndl = dot(N, L) * 0.5 + 0.5;
  float fres = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.0);
  float spec = pow(max(0.0, dot(N, H)), 28.0);

  vec3 col = mix(vec3(0.06, 0.36, 0.88), vec3(0.45, 0.94, 1.42), clamp(ndl * 0.72 + vSeed * 0.28, 0.0, 1.0));
  col = mix(col, vec3(1.50, 1.88, 2.22), clamp(fres * 0.75 + spec * 1.1, 0.0, 1.0));
  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.82), 0.0, 0.88);
  col = mix(col, uFog, fg);
  gl_FragColor = vec4(col, clamp(0.88 * vAlpha, 0.0, 0.96));
}`;

// ---- 3D. Crisp Drifting Diamond Frost Sparkles & Razor Launch Streaks
const FLECK_VS = /* glsl */`
attribute vec4 iPos;  // xyz: world pos, w: size (m)
attribute vec4 iVel;  // xyz: velocity, w: stretch
attribute vec4 iMeta; // x: alpha, y: spin, z: seed, w: kind (0 diamond sparkle, 1 velocity streak)

varying vec2 vUv;
varying float vAlpha, vSeed, vKind, vDist;

void main() {
  if (iMeta.x <= 0.004 || iPos.w <= 0.002) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 right, up;
  vec2 sc;

  if (iMeta.w > 0.5) {
    vec3 v = iVel.xyz;
    float spd = length(v);
    vec3 dir = spd > 0.05 ? v / spd : camUp;
    vec3 toCam = normalize(cameraPosition - iPos.xyz);
    right = normalize(cross(dir, toCam));
    up = dir;
    sc = vec2(iPos.w * 0.42, iPos.w * clamp(1.8 + spd * 0.45, 1.8, 7.5));
  } else {
    float cs = cos(iMeta.y), sn = sin(iMeta.y);
    right = camRight * cs + camUp * sn;
    up    = -camRight * sn + camUp * cs;
    sc = vec2(iPos.w, iPos.w * iVel.w);
  }

  vec3 wp = iPos.xyz + right * (position.x * sc.x) + up * (position.y * sc.y);
  vUv = position.xy + 0.5;
  vAlpha = iMeta.x;
  vSeed = iMeta.z;
  vKind = iMeta.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const FLECK_FS = /* glsl */`
uniform float uT, uFogD;
varying vec2 vUv;
varying float vAlpha, vSeed, vKind, vDist;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float shape;
  if (vKind > 0.5) {
    float core = exp(-p.x * p.x * 16.0) * (1.0 - smoothstep(0.15, 1.0, abs(p.y)));
    shape = core;
  } else {
    float d = abs(p.x) + abs(p.y);
    float star = exp(-abs(p.x) * 8.0 - abs(p.y) * 1.4) + exp(-abs(p.y) * 8.0 - abs(p.x) * 1.4);
    shape = clamp((1.0 - smoothstep(0.28, 0.85, d)) + star * 0.42, 0.0, 1.0);
  }
  float tw = 0.72 + 0.28 * sin(uT * 9.5 + vSeed * 43.0);
  float a = shape * vAlpha * tw * exp(-vDist * uFogD * 0.35);
  if (a <= 0.008) discard;
  vec3 col = mix(vec3(0.22, 0.82, 1.55), vec3(1.55, 1.92, 2.25), clamp(shape, 0.0, 1.0));
  gl_FragColor = vec4(col * a, clamp(a, 0.0, 1.0));
}`;

// ============================================================================
// 4. Main Factory: createVfxIceEruption
// ============================================================================
export function createVfxIceEruption({
  heightAt = () => 0,
  fog = { colour: 0x0b1630, density: 0.009 },
  sunDir = new THREE.Vector3(0.46, 0.80, 0.38).normalize(),
  onErupt = null,
  onShatter = null,
  seed = 20261208,
  maxSpikes = 180,
  maxCrusts = 48,
  maxShards = 220,
  maxFlecks = 260,
} = {}) {
  const rng = mulberry32(seed);
  const rand = (a, b) => a + (b - a) * rng();

  const object = new THREE.Group();
  object.name = 'vfx-ice-eruption';

  let sampleHeight = heightAt;
  const sun = sunDir.clone().normalize();
  const fogCol = new THREE.Color(fog?.colour ?? 0x0b1630);

  const uT = { value: 0 };
  const uFogD = { value: fog?.density ?? 0.009 };
  const uFog = { value: new THREE.Vector3(fogCol.r, fogCol.g, fogCol.b) };
  const uSun = { value: sun.clone() };

  function terrainNormalAt(x, z) {
    const e = 0.35;
    const gx = (sampleHeight(x + e, z) - sampleHeight(x - e, z)) / (2 * e);
    const gz = (sampleHeight(x, z + e) - sampleHeight(x, z - e)) / (2 * e);
    const len = Math.hypot(-gx, 1, -gz) || 1;
    return [-gx / len, 1 / len, -gz / len];
  }

  // ---- Layer A: Terrain-Conforming Glowing Ice-Crust Collars (Backing + Additive Glow)
  const cQuad = new THREE.PlaneGeometry(1, 1);
  const cGeo = new THREE.InstancedBufferGeometry();
  cGeo.index = cQuad.index;
  cGeo.setAttribute('position', cQuad.attributes.position);
  const crPosArr  = new Float32Array(maxCrusts * 4);
  const crTiltArr = new Float32Array(maxCrusts * 4);
  const crStArr   = new Float32Array(maxCrusts * 4);
  const attrCrPos  = new THREE.InstancedBufferAttribute(crPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrCrTilt = new THREE.InstancedBufferAttribute(crTiltArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrCrSt   = new THREE.InstancedBufferAttribute(crStArr, 4).setUsage(THREE.DynamicDrawUsage);
  cGeo.setAttribute('iPos', attrCrPos);
  cGeo.setAttribute('iTilt', attrCrTilt);
  cGeo.setAttribute('iState', attrCrSt);
  cGeo.instanceCount = 0;

  const crustBackMesh = new THREE.Mesh(
    cGeo,
    new THREE.ShaderMaterial({
      uniforms: { uFog, uFogD, uPass: { value: 0 } },
      vertexShader: CRUST_VS,
      fragmentShader: CRUST_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    }),
  );
  crustBackMesh.frustumCulled = false;
  crustBackMesh.renderOrder = 2;
  crustBackMesh.visible = false;

  const crustGlowMesh = new THREE.Mesh(
    cGeo,
    new THREE.ShaderMaterial({
      uniforms: { uFog, uFogD, uPass: { value: 1 } },
      vertexShader: CRUST_VS,
      fragmentShader: CRUST_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  crustGlowMesh.frustumCulled = false;
  crustGlowMesh.renderOrder = 3;
  crustGlowMesh.visible = false;

  // ---- Layer B: Sculpted 3D Translucent Cut-Crystal Ice Spires
  const spireBase = buildCrystalSpireGeo();
  const sGeo = new THREE.InstancedBufferGeometry();
  sGeo.setAttribute('position', spireBase.attributes.position);
  sGeo.setAttribute('normal', spireBase.attributes.normal);
  sGeo.setAttribute('aMeta', spireBase.attributes.aMeta);
  const spPosArr = new Float32Array(maxSpikes * 4);
  const spDirArr = new Float32Array(maxSpikes * 4);
  const spStArr  = new Float32Array(maxSpikes * 4);
  const attrSpPos = new THREE.InstancedBufferAttribute(spPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrSpDir = new THREE.InstancedBufferAttribute(spDirArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrSpSt  = new THREE.InstancedBufferAttribute(spStArr, 4).setUsage(THREE.DynamicDrawUsage);
  sGeo.setAttribute('iPos', attrSpPos);
  sGeo.setAttribute('iDir', attrSpDir);
  sGeo.setAttribute('iState', attrSpSt);
  sGeo.instanceCount = 0;

  const spikeMesh = new THREE.Mesh(
    sGeo,
    new THREE.ShaderMaterial({
      uniforms: { uSun, uFog, uFogD, uT },
      vertexShader: SPIKE_VS,
      fragmentShader: SPIKE_FS,
      transparent: true, depthWrite: true, side: THREE.FrontSide,
    }),
  );
  spikeMesh.frustumCulled = false;
  spikeMesh.renderOrder = 4;
  spikeMesh.visible = false;

  // ---- Layer C: 3D Tumbling Shatter Ice-Crystal Shards
  const shardBase = buildIceShardGeo();
  const shGeo = new THREE.InstancedBufferGeometry();
  shGeo.setAttribute('position', shardBase.attributes.position);
  shGeo.setAttribute('normal', shardBase.attributes.normal);
  shGeo.setAttribute('aSeed', shardBase.attributes.aSeed);
  const shPosArr = new Float32Array(maxShards * 4);
  const shRotArr = new Float32Array(maxShards * 4);
  const attrShPos = new THREE.InstancedBufferAttribute(shPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrShRot = new THREE.InstancedBufferAttribute(shRotArr, 4).setUsage(THREE.DynamicDrawUsage);
  shGeo.setAttribute('iPos', attrShPos);
  shGeo.setAttribute('iRot', attrShRot);
  shGeo.instanceCount = 0;

  const shardMesh = new THREE.Mesh(
    shGeo,
    new THREE.ShaderMaterial({
      uniforms: { uSun, uFog, uFogD },
      vertexShader: SHARD_VS,
      fragmentShader: SHARD_FS,
      transparent: true, depthWrite: true, side: THREE.FrontSide,
    }),
  );
  shardMesh.frustumCulled = false;
  shardMesh.renderOrder = 5;
  shardMesh.visible = false;

  // ---- Layer D: Crisp Drifting Diamond Frost Sparkles & Launch Streaks
  const fQuad = new THREE.PlaneGeometry(1, 1);
  const fGeo = new THREE.InstancedBufferGeometry();
  fGeo.index = fQuad.index;
  fGeo.setAttribute('position', fQuad.attributes.position);
  const flPosArr  = new Float32Array(maxFlecks * 4);
  const flVelArr  = new Float32Array(maxFlecks * 4);
  const flMetaArr = new Float32Array(maxFlecks * 4);
  const attrFlPos  = new THREE.InstancedBufferAttribute(flPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrFlVel  = new THREE.InstancedBufferAttribute(flVelArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrFlMeta = new THREE.InstancedBufferAttribute(flMetaArr, 4).setUsage(THREE.DynamicDrawUsage);
  fGeo.setAttribute('iPos', attrFlPos);
  fGeo.setAttribute('iVel', attrFlVel);
  fGeo.setAttribute('iMeta', attrFlMeta);
  fGeo.instanceCount = 0;

  const fleckMesh = new THREE.Mesh(
    fGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT, uFogD },
      vertexShader: FLECK_VS,
      fragmentShader: FLECK_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  fleckMesh.frustumCulled = false;
  fleckMesh.renderOrder = 6;
  fleckMesh.visible = false;

  object.add(crustBackMesh, crustGlowMesh, spikeMesh, shardMesh, fleckMesh);

  // ---- Simulation Pools
  const spikes = [];
  const crusts = [];
  const shards = [];
  const flecks = [];
  const callbacks = [];

  function toVec3(v, fallback = [0, 0, 0]) {
    if (!v) return [...fallback];
    if (Array.isArray(v)) return [v[0], v[1], v[2]];
    return [v.x || 0, v.y || 0, v.z || 0];
  }

  function spawnFleck(x, y, z, opts = {}) {
    if (flecks.length >= maxFlecks) flecks.shift();
    const kind = opts.kind ?? 0;
    flecks.push({
      x, y, z,
      vx: opts.vx ?? rand(-0.6, 0.6),
      vy: opts.vy ?? rand(0.25, 1.45),
      vz: opts.vz ?? rand(-0.6, 0.6),
      drag: opts.drag ?? (kind === 1 ? 2.4 : 0.75),
      size: opts.size ?? (kind === 1 ? rand(0.032, 0.062) : rand(0.042, 0.115)),
      stretch: rand(1.0, 1.45),
      spin: rand(0, TAU),
      spinRate: rand(-3.0, 3.0),
      alpha: opts.alpha ?? rand(0.72, 1.0),
      life: opts.life ?? (kind === 1 ? rand(0.38, 0.78) : rand(1.5, 3.1)),
      kind,
      t: 0,
      seed: rng(),
    });
  }

  function spawnShard(x, y, z, opts = {}) {
    if (shards.length >= maxShards) shards.shift();
    shards.push({
      x, y, z,
      vx: opts.vx ?? rand(-2.8, 2.8),
      vy: opts.vy ?? rand(2.2, 5.8),
      vz: opts.vz ?? rand(-2.8, 2.8),
      scale: opts.scale ?? rand(0.14, 0.34),
      rx: rand(0, TAU), ry: rand(0, TAU), rz: rand(0, TAU),
      vrx: rand(-9.0, 9.0), vry: rand(-9.0, 9.0), vrz: rand(-9.0, 9.0),
      life: opts.life ?? rand(0.95, 1.65),
      t: 0,
      bounced: false,
    });
  }

  function spawnCrust(x, z, opts = {}) {
    if (crusts.length >= maxCrusts) crusts.shift();
    const y = sampleHeight(x, z);
    const n = terrainNormalAt(x, z);
    crusts.push({
      x, y, z,
      nx: n[0], ny: n[1], nz: n[2],
      radius: opts.radius ?? 1.65,
      rot: rand(0, TAU),
      delay: opts.delay ?? 0,
      life: opts.life ?? 4.6,
      t: 0,
      seed: rng(),
    });
  }

  function spawnSpike(x, z, opts = {}) {
    if (spikes.length >= maxSpikes) spikes.shift();
    const y = sampleHeight(x, z);
    const dir = opts.dir ? [...opts.dir] : [0, 1, 0];
    const dl = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    dir[0] /= dl; dir[1] /= dl; dir[2] /= dl;

    spikes.push({
      x, y, z,
      dx: dir[0], dy: dir[1], dz: dir[2],
      height: opts.height ?? rand(1.4, 2.8),
      rad: opts.rad ?? rand(0.85, 1.35),
      roll: rand(0, TAU),
      delay: opts.delay ?? 0,
      holdDur: opts.holdDur ?? 3.2,
      shatterDur: opts.shatterDur ?? 0.65,
      erupted: false,
      shattered: false,
      hero: !!opts.hero,
      t: 0,
    });
  }

  function scheduleEvent(delay, fn) {
    callbacks.push({ delay, t: 0, fn });
  }

  // --------------------------------------------------------------------------
  // 4 Signature ArtStation / UE5 Presets + Modular `impactCluster`
  // --------------------------------------------------------------------------

  /** 1) `ring`: 360° Glacial Ring Burst (IceMoon + RTVFX AOE) — concentric jagged ice crown + frosted crater eye! */
  function ring(origin, opts = {}) {
    const [ox, , oz] = toVec3(origin);
    const sc = opts.scale ?? 1.0;
    const radius = (opts.radius ?? 3.6) * sc;
    const duration = opts.duration ?? 5.4;
    const holdBase = Math.max(1.8, duration - 1.5);

    spawnCrust(ox, oz, { radius: radius * 1.28, delay: 0.0, life: duration });

    // 8 radial outer crust lobes hugging the sloped terrain
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + rand(-0.15, 0.15);
      spawnCrust(ox + Math.cos(a) * radius * 0.85, oz + Math.sin(a) * radius * 0.85, {
        radius: 1.65 * sc, delay: 0.04 + i * 0.012, life: duration - 0.15,
      });
    }

    // Hero outer ring of tall outward-flaring glacial spires (14 giants)
    const outerN = 14;
    for (let i = 0; i < outerN; i++) {
      const a = (i / outerN) * TAU + rand(-0.12, 0.12);
      const r = radius * rand(0.88, 1.08);
      const tiltOut = rand(0.48, 0.82);
      const isColossus = i % 2 === 0;
      spawnSpike(ox + Math.cos(a) * r, oz + Math.sin(a) * r, {
        dir: [Math.cos(a) * tiltOut, 1.0, Math.sin(a) * tiltOut],
        height: (isColossus ? rand(2.9, 4.1) : rand(2.0, 2.9)) * sc,
        rad: (isColossus ? rand(1.15, 1.55) : rand(0.82, 1.15)) * sc,
        delay: 0.08 + rand(0.0, 0.14),
        holdDur: holdBase + rand(-0.2, 0.25),
        hero: isColossus,
      });
    }

    // Dense inner & perimeter needle frost spikes (30 crisp needles like IceMoon!)
    const innerN = 30;
    for (let i = 0; i < innerN; i++) {
      const a = (i / innerN) * TAU + rand(-0.1, 0.1);
      const isOuter = i % 2 === 0;
      const r = radius * (isOuter ? rand(1.02, 1.28) : rand(0.55, 0.85));
      const tiltOut = isOuter ? rand(0.75, 1.22) : rand(0.22, 0.55);
      spawnSpike(ox + Math.cos(a) * r, oz + Math.sin(a) * r, {
        dir: [Math.cos(a) * tiltOut, 1.0, Math.sin(a) * tiltOut],
        height: rand(1.1, 2.2) * sc,
        rad: rand(0.58, 0.92) * sc,
        delay: (isOuter ? 0.14 : 0.03) + rand(0.0, 0.14),
        holdDur: holdBase - 0.1 + rand(-0.2, 0.2),
        hero: false,
      });
    }

    scheduleEvent(0.05, () => {
      if (onErupt) onErupt([ox, sampleHeight(ox, oz), oz], { kind: 'ring', radius, scale: sc });
    });
  }

  /** 2) `line`: Progressive Forward-Surging Glacial Spike Ridge (Top-Right ArtStation Stylized Ice Spikes!) */
  function line(origin, opts = {}) {
    const [ox, , oz] = toVec3(origin);
    const sc = opts.scale ?? 1.0;
    const yaw = opts.yaw ?? 0.4;
    const length = (opts.length ?? 10.5) * sc;
    const duration = opts.duration ?? 5.4;
    const holdBase = Math.max(1.8, duration - 1.7);

    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);

    // Marching frost-crust ground trail along the real terrain slope
    const crustSteps = 9;
    for (let i = 0; i < crustSteps; i++) {
      const u = i / (crustSteps - 1);
      const dist = u * length;
      spawnCrust(ox + fx * dist, oz + fz * dist, {
        radius: mix(1.05, 2.25, u) * sc,
        delay: u * 0.42,
        life: duration - u * 0.35,
      });
    }

    // Center spine of escalating forward-leaning glacial crystal spires!
    const mainSteps = 13;
    for (let i = 0; i < mainSteps; i++) {
      const u = i / (mainSteps - 1);
      const dist = 0.4 * sc + u * length;
      const lat = rand(-0.32, 0.32) * sc;
      const x = ox + fx * dist + rx * lat;
      const z = oz + fz * dist + rz * lat;
      const leanFwd = mix(0.45, 0.88, u) + rand(-0.1, 0.1);
      const leanSide = rand(-0.22, 0.22);
      const h = mix(1.05, 4.35, Math.pow(u, 1.15)) * rand(0.88, 1.12) * sc;
      const r = mix(0.68, 1.65, u) * sc;

      spawnSpike(x, z, {
        dir: [fx * leanFwd + rx * leanSide, 1.0, fz * leanFwd + rz * leanSide],
        height: h,
        rad: r,
        delay: u * 0.46,
        holdDur: holdBase - u * 0.22,
        hero: i >= mainSteps - 4,
      });
    }

    // Flanking low lateral crystal teeth & frost needles along both sides of the ridge
    const flankN = 26;
    for (let i = 0; i < flankN; i++) {
      const u = (i + 0.5) / flankN;
      const side = i % 2 === 0 ? 1 : -1;
      const dist = 0.5 * sc + u * length * 0.98;
      const lat = side * mix(0.38, 1.45, u) * rand(0.75, 1.25) * sc;
      const x = ox + fx * dist + rx * lat;
      const z = oz + fz * dist + rz * lat;
      const leanFwd = mix(0.35, 0.72, u);
      const leanSide = side * rand(0.55, 1.05);

      spawnSpike(x, z, {
        dir: [fx * leanFwd + rx * leanSide, 1.0, fz * leanFwd + rz * leanSide],
        height: mix(0.75, 2.45, u) * rand(0.8, 1.2) * sc,
        rad: mix(0.50, 1.05, u) * sc,
        delay: u * 0.46 + rand(0.02, 0.08),
        holdDur: holdBase - u * 0.25,
        hero: false,
      });
    }

    scheduleEvent(0.06, () => {
      if (onErupt) onErupt([ox + fx * length * 0.52, sampleHeight(ox + fx * length * 0.52, oz + fz * length * 0.52), oz + fz * length * 0.52], {
        kind: 'line', yaw, length, scale: sc,
      });
    });
  }

  /** 3) `fan`: Explosive Glacial Crown / Fan Eruption (Middle-Center ArtStation Hero Ice Burst!) */
  function fan(origin, opts = {}) {
    const [ox, , oz] = toVec3(origin);
    const sc = opts.scale ?? 1.0;
    const yaw = opts.yaw ?? 0.0;
    const duration = opts.duration ?? 5.4;
    const holdBase = Math.max(1.9, duration - 1.45);

    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);

    spawnCrust(ox, oz, { radius: 3.4 * sc, delay: 0.0, life: duration });
    spawnCrust(ox + rx * 1.6 * sc, oz + rz * 1.6 * sc, { radius: 2.0 * sc, delay: 0.05, life: duration - 0.1 });
    spawnCrust(ox - rx * 1.6 * sc, oz - rz * 1.6 * sc, { radius: 2.0 * sc, delay: 0.05, life: duration - 0.1 });

    // Colossal flared V-Crown main spires (the iconic dramatic twin-wing silhouette in her middle ArtStation shots!)
    const crownSlots = [
      // [latOff, fwdOff, tiltLat, tiltFwd, height, rad, delay, hero]
      [-0.55, 0.05, -0.42, 0.12, 4.35, 1.68, 0.02, true],
      [ 0.55, 0.05,  0.48, 0.15, 4.15, 1.62, 0.03, true],
      [ 0.00, 0.12,  0.04, 0.25, 3.65, 1.50, 0.00, true],
      [-1.35, 0.00, -0.92, 0.10, 3.35, 1.38, 0.06, true],
      [ 1.35, 0.00,  0.96, 0.12, 3.25, 1.36, 0.07, true],
      [-2.10, -0.1, -1.45, 0.05, 2.55, 1.12, 0.10, false],
      [ 2.10, -0.1,  1.48, 0.05, 2.50, 1.10, 0.11, false],
    ];
    for (const [lo, fo, tl, tf, h, rad, dly, hero] of crownSlots) {
      const x = ox + rx * lo * sc + fx * fo * sc;
      const z = oz + rz * lo * sc + fz * fo * sc;
      spawnSpike(x, z, {
        dir: [rx * tl + fx * tf, 1.0, rz * tl + fz * tf],
        height: h * sc,
        rad: rad * sc,
        delay: dly,
        holdDur: holdBase + rand(-0.15, 0.2),
        hero,
      });
    }

    // 26 dense crystalline heart & skirt spikes bursting outward at steep angles
    for (let i = 0; i < 26; i++) {
      const u = (i / 25) * 2 - 1; // -1 .. +1 across fan
      const lo = u * 2.35 * sc + rand(-0.25, 0.25) * sc;
      const fo = rand(-0.65, 0.85) * sc;
      const tl = u * 1.45 + rand(-0.35, 0.35);
      const tf = rand(-0.45, 0.72);
      const x = ox + rx * lo + fx * fo;
      const z = oz + rz * lo + fz * fo;
      spawnSpike(x, z, {
        dir: [rx * tl + fx * tf, 1.0, rz * tl + fz * tf],
        height: mix(2.55, 1.15, Math.abs(u)) * rand(0.75, 1.25) * sc,
        rad: mix(1.08, 0.62, Math.abs(u)) * sc,
        delay: Math.abs(u) * 0.14 + rand(0.0, 0.06),
        holdDur: holdBase - 0.1 + rand(-0.15, 0.15),
        hero: false,
      });
    }

    scheduleEvent(0.03, () => {
      if (onErupt) onErupt([ox, sampleHeight(ox, oz), oz], { kind: 'fan', radius: 3.6 * sc, scale: sc });
    });
  }

  /** 4) `crescent`: Sweeping 230° Crescent Ice-Spike Arc (Top-Left ArtStation Ice Slash!) */
  function crescent(origin, opts = {}) {
    const [ox, , oz] = toVec3(origin);
    const sc = opts.scale ?? 1.0;
    const yaw = opts.yaw ?? 0.2;
    const radius = (opts.radius ?? 3.7) * sc;
    const duration = opts.duration ?? 5.4;
    const holdBase = Math.max(1.8, duration - 1.6);

    const startA = yaw - Math.PI * 0.62;
    const endA   = yaw + Math.PI * 0.68;

    const crustN = 10;
    for (let i = 0; i < crustN; i++) {
      const u = i / (crustN - 1);
      const a = mix(startA, endA, u);
      const r = radius * mix(0.88, 1.08, Math.sin(u * Math.PI));
      spawnCrust(ox + Math.sin(a) * r, oz + Math.cos(a) * r, {
        radius: mix(0.95, 1.85, Math.sin(u * Math.PI)) * sc,
        delay: u * 0.34,
        life: duration - u * 0.28,
      });
    }

    // Sweeping crest of angled razor frost spikes leaning along tangent + outward!
    const count = 34;
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const a = mix(startA, endA, u) + rand(-0.04, 0.04);
      const env = Math.pow(Math.sin(clamp(u, 0.02, 0.98) * Math.PI), 0.72);
      const radJitter = rand(-0.55, 0.55) * sc * (0.35 + 0.65 * env);
      const r = radius + radJitter;
      const x = ox + Math.sin(a) * r;
      const z = oz + Math.cos(a) * r;

      // Outward + sweeping tangential lean!
      const outX = Math.sin(a), outZ = Math.cos(a);
      const tanX = Math.cos(a), tanZ = -Math.sin(a);
      const leanOut = mix(0.55, 0.95, env);
      const leanTan = 0.52;

      const isCrest = i % 3 === 0 && env > 0.55;
      spawnSpike(x, z, {
        dir: [outX * leanOut + tanX * leanTan, 1.0, outZ * leanOut + tanZ * leanTan],
        height: mix(0.95, 3.65, env) * (isCrest ? 1.15 : rand(0.72, 1.02)) * sc,
        rad: mix(0.58, 1.38, env) * sc,
        delay: u * 0.38 + rand(0.0, 0.03),
        holdDur: holdBase - u * 0.20,
        hero: isCrest,
      });
    }

    scheduleEvent(0.08, () => {
      const mx = ox + Math.sin(yaw) * radius;
      const mz = oz + Math.cos(yaw) * radius;
      if (onErupt) onErupt([mx, sampleHeight(mx, mz), mz], { kind: 'crescent', radius, scale: sc });
    });
  }

  /** 5) `impactCluster`: Punchy local ice-crystal ground burst — made to plug directly into `sigil-barrage-vfx.html` impacts! */
  function impactCluster(origin, opts = {}) {
    const [ox, , oz] = toVec3(origin);
    const heavy = !!opts.heavy;
    const sc = (opts.scale ?? 1.0) * (heavy ? 1.12 : 0.68);
    const duration = opts.duration ?? (heavy ? 3.8 : 2.9);
    const holdBase = Math.max(1.2, duration - 1.05);

    spawnCrust(ox, oz, { radius: (heavy ? 2.85 : 1.55) * sc, delay: 0.0, life: duration });

    const n = heavy ? 16 : 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rand(-0.22, 0.22);
      const r = (i === 0 ? 0.12 : rand(0.35, heavy ? 1.85 : 1.05)) * sc;
      const tiltOut = i === 0 ? 0.18 : rand(0.42, 0.98);
      const isHero = heavy && i < 5;
      spawnSpike(ox + Math.cos(a) * r, oz + Math.sin(a) * r, {
        dir: [Math.cos(a) * tiltOut, 1.0, Math.sin(a) * tiltOut],
        height: (isHero ? rand(2.3, 3.4) : rand(1.0, 2.0)) * sc,
        rad: (isHero ? rand(1.05, 1.42) : rand(0.62, 0.95)) * sc,
        delay: (i === 0 ? 0.0 : rand(0.0, 0.09)),
        holdDur: holdBase + rand(-0.15, 0.18),
        hero: isHero,
      });
    }
  }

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

  function setSunDir(v3) {
    if (!v3) return;
    sun.copy(v3).normalize();
    uSun.value.copy(sun);
  }

  function clear() {
    spikes.length = 0;
    crusts.length = 0;
    shards.length = 0;
    flecks.length = 0;
    callbacks.length = 0;
    sGeo.instanceCount = 0;
    cGeo.instanceCount = 0;
    shGeo.instanceCount = 0;
    fGeo.instanceCount = 0;
    crustBackMesh.visible = false;
    crustGlowMesh.visible = false;
    spikeMesh.visible = false;
    shardMesh.visible = false;
    fleckMesh.visible = false;
  }

  function update(dt) {
    if (!dt || dt <= 0) return;
    uT.value += dt;

    // Scheduled eruption callbacks
    for (let i = callbacks.length - 1; i >= 0; i--) {
      const cb = callbacks[i];
      cb.t += dt;
      if (cb.t >= cb.delay) {
        callbacks.splice(i, 1);
        cb.fn();
      }
    }

    // 1) Update Terrain-Conforming Glowing Ice Crusts
    let cCount = 0;
    for (let i = crusts.length - 1; i >= 0; i--) {
      const c = crusts[i];
      c.t += dt;
      const age = c.t - c.delay;
      if (age < 0) continue;
      if (age >= c.life) { crusts.splice(i, 1); continue; }
      const grow = smooth(0.0, 0.18, age);
      const fade = 1.0 - smooth(c.life - 0.85, c.life, age);
      const glow = 1.0 - smooth(0.0, 0.75, age);
      const j = cCount * 4;
      crPosArr[j] = c.x; crPosArr[j + 1] = c.y; crPosArr[j + 2] = c.z; crPosArr[j + 3] = c.radius;
      crTiltArr[j] = c.nx; crTiltArr[j + 1] = c.ny; crTiltArr[j + 2] = c.nz; crTiltArr[j + 3] = c.rot;
      crStArr[j] = fade; crStArr[j + 1] = grow; crStArr[j + 2] = glow; crStArr[j + 3] = c.seed;
      cCount++;
    }

    // 2) Update 3D Sculpted Ice Spires (Pop -> Hold -> Crack & Shatter into 3D Shards!)
    let sCount = 0;
    for (let i = spikes.length - 1; i >= 0; i--) {
      const s = spikes[i];
      s.t += dt;
      const age = s.t - s.delay;
      if (age < 0) continue;
      const totalLife = s.holdDur + s.shatterDur;
      if (age >= totalLife) { spikes.splice(i, 1); continue; }

      // On eruption moment: spray razor ice launch streaks + 3D ice chips!
      if (!s.erupted) {
        s.erupted = true;
        const burstN = s.hero ? 5 : 2;
        for (let k = 0; k < burstN; k++) {
          spawnShard(s.x + rand(-0.2, 0.2), s.y + 0.25, s.z + rand(-0.2, 0.2), {
            vx: s.dx * rand(1.5, 4.2) + rand(-1.8, 1.8),
            vy: rand(2.5, s.hero ? 6.2 : 4.2),
            vz: s.dz * rand(1.5, 4.2) + rand(-1.8, 1.8),
            scale: rand(0.12, s.hero ? 0.28 : 0.20),
            life: rand(0.75, 1.35),
          });
        }
        const fleckN = s.hero ? 7 : 3;
        for (let k = 0; k < fleckN; k++) {
          spawnFleck(
            s.x + s.dx * rand(0.2, s.height * 0.7),
            s.y + s.dy * rand(0.2, s.height * 0.7),
            s.z + s.dz * rand(0.2, s.height * 0.7),
            {
              vx: s.dx * rand(1.8, 4.5) + rand(-1.2, 1.2),
              vy: rand(1.0, 3.8),
              vz: s.dz * rand(1.8, 4.5) + rand(-1.2, 1.2),
              kind: k % 2,
              life: rand(0.55, 1.85),
            },
          );
        }
      }

      // Snappy spring-overshoot pop (0 -> 1.07 -> 1.0 in ~0.16s!)
      const popU = clamp(age / 0.16, 0, 1);
      const pm = popU - 1.0;
      const popScale = clamp(1.0 + 2.3 * pm * pm * pm + 1.3 * pm * pm, 0, 1.12);

      // Shatter phase near end of life: fractures light up, spike dissolves & bursts into 3D crystal shards!
      const shatterU = age > s.holdDur ? clamp((age - s.holdDur) / s.shatterDur, 0, 1) : 0;
      if (shatterU > 0.12 && !s.shattered) {
        s.shattered = true;
        if (s.hero && onShatter) {
          onShatter([s.x, s.y + s.height * 0.45, s.z], { height: s.height });
        }
        const shN = s.hero ? 7 : 3;
        for (let k = 0; k < shN; k++) {
          const frac = rand(0.22, 0.88);
          spawnShard(
            s.x + s.dx * s.height * frac + rand(-0.15, 0.15),
            s.y + s.dy * s.height * frac + rand(-0.15, 0.15),
            s.z + s.dz * s.height * frac + rand(-0.15, 0.15),
            {
              vx: s.dx * rand(1.0, 3.5) + rand(-2.2, 2.2),
              vy: rand(1.4, 4.4),
              vz: s.dz * rand(1.0, 3.5) + rand(-2.2, 2.2),
              scale: rand(0.14, s.hero ? 0.34 : 0.24),
              life: rand(0.85, 1.45),
            },
          );
        }
        for (let k = 0; k < (s.hero ? 6 : 2); k++) {
          const frac = rand(0.2, 0.9);
          spawnFleck(
            s.x + s.dx * s.height * frac,
            s.y + s.dy * s.height * frac,
            s.z + s.dz * s.height * frac,
            { vx: rand(-1.4, 1.4), vy: rand(0.4, 2.2), vz: rand(-1.4, 1.4), kind: 0, life: rand(0.9, 1.9) },
          );
        }
      }

      const alpha = smooth(0.0, 0.05, age) * (1.0 - smooth(0.70, 1.0, shatterU));
      const j = sCount * 4;
      spPosArr[j] = s.x; spPosArr[j + 1] = s.y; spPosArr[j + 2] = s.z; spPosArr[j + 3] = s.height;
      spDirArr[j] = s.dx; spDirArr[j + 1] = s.dy; spDirArr[j + 2] = s.dz; spDirArr[j + 3] = s.rad;
      spStArr[j] = popScale; spStArr[j + 1] = alpha; spStArr[j + 2] = shatterU; spStArr[j + 3] = s.roll;
      sCount++;
    }

    // 3) Update 3D Tumbling Ice Shards (Gravity + Ground Bounce!)
    let shCount = 0;
    for (let i = shards.length - 1; i >= 0; i--) {
      const sh = shards[i];
      sh.t += dt;
      if (sh.t >= sh.life) { shards.splice(i, 1); continue; }
      sh.vy -= 11.8 * dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.z += sh.vz * dt;
      const gy = sampleHeight(sh.x, sh.z) + 0.06;
      if (sh.y < gy) {
        sh.y = gy;
        if (!sh.bounced) {
          sh.bounced = true;
          sh.vy = Math.abs(sh.vy) * 0.34;
          sh.vx *= 0.58;
          sh.vz *= 0.58;
        } else {
          sh.vy = 0;
          sh.vx *= Math.exp(-6.0 * dt);
          sh.vz *= Math.exp(-6.0 * dt);
        }
      }
      sh.rx += sh.vrx * dt;
      sh.ry += sh.vry * dt;
      sh.rz += sh.vrz * dt;
      const u = sh.t / sh.life;
      const alpha = smooth(0.0, 0.08, u) * (1.0 - smooth(0.62, 1.0, u));
      const sc = sh.scale * (1.0 - smooth(0.65, 1.0, u) * 0.65);
      const j = shCount * 4;
      shPosArr[j] = sh.x; shPosArr[j + 1] = sh.y; shPosArr[j + 2] = sh.z; shPosArr[j + 3] = sc;
      shRotArr[j] = sh.rx; shRotArr[j + 1] = sh.ry; shRotArr[j + 2] = sh.rz; shRotArr[j + 3] = alpha;
      shCount++;
    }

    // 4) Update Drifting Diamond Frost Sparkles & Streaks
    let fCount = 0;
    for (let i = flecks.length - 1; i >= 0; i--) {
      const f = flecks[i];
      f.t += dt;
      if (f.t >= f.life) { flecks.splice(i, 1); continue; }
      const damp = Math.exp(-f.drag * dt);
      f.vx *= damp;
      f.vy = f.vy * damp + (f.kind === 1 ? -3.4 : 0.16) * dt;
      f.vz *= damp;
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      f.spin += f.spinRate * dt;
      const u = f.t / f.life;
      const a = f.alpha * smooth(0.0, 0.10, u) * (1.0 - smooth(0.58, 1.0, u));
      const j = fCount * 4;
      flPosArr[j] = f.x; flPosArr[j + 1] = f.y; flPosArr[j + 2] = f.z; flPosArr[j + 3] = f.size * (1.0 - u * 0.35);
      flVelArr[j] = f.vx; flVelArr[j + 1] = f.vy; flVelArr[j + 2] = f.vz; flVelArr[j + 3] = f.stretch;
      flMetaArr[j] = a; flMetaArr[j + 1] = f.spin; flMetaArr[j + 2] = f.seed; flMetaArr[j + 3] = f.kind;
      fCount++;
    }

    cGeo.instanceCount = cCount;
    crustBackMesh.visible = cCount > 0;
    crustGlowMesh.visible = cCount > 0;
    if (cCount > 0) {
      attrCrPos.needsUpdate = true; attrCrTilt.needsUpdate = true; attrCrSt.needsUpdate = true;
    }

    sGeo.instanceCount = sCount;
    spikeMesh.visible = sCount > 0;
    if (sCount > 0) {
      attrSpPos.needsUpdate = true; attrSpDir.needsUpdate = true; attrSpSt.needsUpdate = true;
    }

    shGeo.instanceCount = shCount;
    shardMesh.visible = shCount > 0;
    if (shCount > 0) {
      attrShPos.needsUpdate = true; attrShRot.needsUpdate = true;
    }

    fGeo.instanceCount = fCount;
    fleckMesh.visible = fCount > 0;
    if (fCount > 0) {
      attrFlPos.needsUpdate = true; attrFlVel.needsUpdate = true; attrFlMeta.needsUpdate = true;
    }
  }

  function warm(renderer) {
    const meshes = [crustBackMesh, crustGlowMesh, spikeMesh, shardMesh, fleckMesh];
    const saved = meshes.map((m) => m.visible);
    meshes.forEach((m) => { m.visible = true; });
    cGeo.instanceCount = 1; sGeo.instanceCount = 1; shGeo.instanceCount = 1; fGeo.instanceCount = 1;
    crStArr[0] = 0; spStArr[0] = 0; shRotArr[3] = 0; flMetaArr[0] = 0;
    const dummyCam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    renderer.compile(object, dummyCam);
    cGeo.instanceCount = 0; sGeo.instanceCount = 0; shGeo.instanceCount = 0; fGeo.instanceCount = 0;
    meshes.forEach((m, i) => { m.visible = saved[i]; });
  }

  return {
    object,
    ring,
    line,
    fan,
    crescent,
    impactCluster,
    setHeightAt,
    setFog,
    setSunDir,
    update,
    clear,
    warm,
    get stats() {
      return {
        spikes: sGeo.instanceCount,
        crusts: cGeo.instanceCount,
        shards: shGeo.instanceCount,
        flecks: fGeo.instanceCount,
      };
    },
  };
}
