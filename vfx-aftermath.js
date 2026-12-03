/* ==========================================================================
   vfx-aftermath.js  —  reusable Lingering Ground After-Effects Kit (3 Dec 2026),
   adapted from her Unreal VFX + 3D Fluid + Blackbody Fire references:
   "พื้น ที่แตก หลัง ร่าย สกิลเค้า มี after effects ด้วย เช่นเปลวไฟ หรือไม่ ก็ พวก fluids ต่างๆ
   เราก็ควรมีชุดของเรา ไม่ต้องระเบิดเป็นหินแตกตลอด เราควรทำให้หลากหลาย"

   One job: draw rich, varied lingering ground after-effects after skill impacts
   (so skills don't all explode into repetitive 3D broken rock slabs):
     1) aftermath.flames(origin, opts) — Scorched char seam + Planckian Blackbody /
                                         spirit-tinted flame tongues & buoyant curl embers
                                         licking up along patches or slash/rail corridors
     2) aftermath.fluid(origin, opts)  — Organic flowing liquid/ink ground pool +
                                         hundreds of 3D divergence-free curl-noise fluid
                                         droplets & streams (supports suction() & impulse()!)
     3) aftermath.plasma(origin, opts) — Simmering ionized plasma pockets + skittering
                                         live 42 Hz micro-arcs + rising ionized steam wisps

   Usage:
     const after = createVfxAftermath({ heightAt, fog, seed })
     scene.add(after.object)
     after.flames(v3, { radius, duration, lineLen, yaw, blackbody, core, mid, edge })
     after.fluid(v3, { radius, duration, count, swirl, core, mid, spray, glow })
     after.plasma(v3, { radius, duration, lineLen, yaw, core, mid, edge, scorch })
     after.suction(v3, { radius, pull, lift })    // call per-frame during vacuum charge
     after.impulse(v3, { strength, up })          // call once on detonation shockwave
     after.update(dt, camera)
     after.setFog({ colour, density })
     after.clear()
     after.warm(renderer)
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32, _internal as natureInternal } from './stylized-nature.js';

const { NOISE } = natureInternal;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const tmpColor = new THREE.Color();
function toRgb3(c, fallback = [1, 1, 1]) {
  if (!c) return [...fallback];
  if (Array.isArray(c)) return [c[0], c[1], c[2]];
  if (c.isVector3) return [c.x, c.y, c.z];
  if (c.isColor) return [c.r, c.g, c.b];
  tmpColor.set(c);
  return [tmpColor.r, tmpColor.g, tmpColor.b];
}

// Divergence-free 3D multi-octave curl velocity field (from her 3D Fluid ref)
function computeCurl3(x, y, z, t, scale, out) {
  const px = x * scale, py = y * scale, pz = z * scale;
  const t1 = t * 0.72, t2 = t * 0.54;
  const dx = Math.sin(py * 1.7 + t1) - Math.cos(pz * 1.5 - t2)
           + 0.5 * (Math.sin(py * 3.4 - t2 * 1.6) - Math.cos(pz * 3.1 + t1 * 1.3));
  const dy = Math.sin(pz * 1.6 + t2) - Math.cos(px * 1.8 + t1)
           + 0.5 * (Math.sin(pz * 3.3 + t1 * 1.4) - Math.cos(px * 3.5 - t2 * 1.5));
  const dz = Math.sin(px * 1.5 - t1) - Math.cos(py * 1.6 + t2)
           + 0.5 * (Math.sin(px * 3.2 + t2 * 1.5) - Math.cos(py * 3.3 - t1 * 1.4));
  out[0] = dx * 0.56;
  out[1] = dy * 0.56;
  out[2] = dz * 0.56;
  return out;
}

// ============================================================================
// Physically-Based Planckian Blackbody Radiator 1D LUT (500 K -> 10,000 K)
// Adapted from createBlackbodyTexture() in her Unreal VFX Showcase ref
// ============================================================================
let sharedBlackbodyTex = null;
function getBlackbodyTexture() {
  if (sharedBlackbodyTex) return sharedBlackbodyTex;
  const width = 256;
  const data = new Uint8Array(width * 4);

  function planck(wNm, T) {
    const w = wNm * 1e-9;
    const c1 = 3.741771e-16;
    const c2 = 1.438777e-2;
    const ex = Math.min(700, c2 / (w * T));
    return c1 / (Math.pow(w, 5) * (Math.exp(ex) - 1.0));
  }

  for (let i = 0; i < width; i++) {
    const tNorm = i / (width - 1);
    const T = 500 + Math.pow(tNorm, 1.55) * 9500;
    let X = 0, Y = 0, Z = 0;
    for (let w = 380; w <= 780; w += 10) {
      const M = planck(w, T);
      const xBar = 1.056 * Math.exp(-0.5 * Math.pow((w - 599.8) / (w < 599.8 ? 37.9 : 31.0), 2))
                 + 0.362 * Math.exp(-0.5 * Math.pow((w - 442.0) / (w < 442.0 ? 16.0 : 26.7), 2))
                 - 0.065 * Math.exp(-0.5 * Math.pow((w - 501.1) / (w < 501.1 ? 20.4 : 26.2), 2));
      const yBar = 0.821 * Math.exp(-0.5 * Math.pow((w - 568.8) / (w < 568.8 ? 46.9 : 40.5), 2))
                 + 0.286 * Math.exp(-0.5 * Math.pow((w - 530.9) / (w < 530.9 ? 16.3 : 31.1), 2));
      const zBar = 1.217 * Math.exp(-0.5 * Math.pow((w - 437.0) / (w < 437.0 ? 11.8 : 36.0), 2))
                 + 0.681 * Math.exp(-0.5 * Math.pow((w - 459.0) / (w < 459.0 ? 26.0 : 13.8), 2));
      X += M * xBar; Y += M * yBar; Z += M * zBar;
    }
    let r =  3.2406 * X - 1.5372 * Y - 0.4986 * Z;
    let g = -0.9689 * X + 1.8758 * Y + 0.0415 * Z;
    let b =  0.0557 * X - 0.2040 * Y + 1.0570 * Z;
    const maxC = Math.max(r, g, b, 1e-9);
    const gain = Math.pow(tNorm, 0.55);
    r = clamp((r / maxC) * gain, 0, 1);
    g = clamp((g / maxC) * gain, 0, 1);
    b = clamp((b / maxC) * gain, 0, 1);

    const idx = i * 4;
    data[idx]     = Math.round(Math.pow(r, 0.85) * 255);
    data[idx + 1] = Math.round(Math.pow(g, 0.85) * 255);
    data[idx + 2] = Math.round(Math.pow(b, 0.85) * 255);
    data[idx + 3] = 255;
  }

  const tex = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  sharedBlackbodyTex = tex;
  return tex;
}

// Soft wispy vapor cloud sheet for rising ionized steam
let sharedVaporTex = null;
function getVaporTexture() {
  if (sharedVaporTex) return sharedVaporTex;
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(S, S);
  const r = mulberry32(9917);
  const G = 20, g = new Float32Array(G * G);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const at = (ix, iy) => g[((iy % G + G) % G) * G + ((ix % G + G) % G)];
  const n2 = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    return (at(ix, iy) * (1 - ux) + at(ix + 1, iy) * ux) * (1 - uy)
         + (at(ix, iy + 1) * (1 - ux) + at(ix + 1, iy + 1) * ux) * uy;
  };
  const fbm = (x, y) => n2(x, y) * 0.55 + n2(x * 2.1 + 3.4, y * 2.1 + 1.9) * 0.30 + n2(x * 4.3 + 7.1, y * 4.3 + 5.3) * 0.15;

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = ((x + 0.5) / S) * 2 - 1;
      const w = ((y + 0.5) / S) * 2 - 1;
      const rad = Math.hypot(u, w);
      if (rad >= 0.94) continue;
      const wx = fbm((u + 1) * 1.9, (w + 1) * 2.2) - 0.5;
      const wy = fbm((u + 1) * 1.9 + 4.3, (w + 1) * 2.2 + 2.1) - 0.5;
      const f = fbm((u + 1) * 2.1 + wx * 2.2, (w + 1) * 2.4 + wy * 2.2);
      const feather = 1.0 - smooth(0.35, 0.92, rad);
      const d = clamp(feather * smooth(0.18, 0.78, f) * 1.35, 0, 1);
      const k = (y * S + x) * 4;
      img.data[k] = 255;
      img.data[k + 1] = 255;
      img.data[k + 2] = Math.round(Math.pow(Math.max(1e-4, d), 1.25) * 255);
      img.data[k + 3] = Math.round(d * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  sharedVaporTex = tex;
  return tex;
}

// ============================================================================
// 1. Organic Ground Aftermath Bed Shader (Supports 3 Distinct Modes & Line/Patch):
//      kind 0: Scorched Char & Cooling Coal Embers (for flames)
//      kind 1: Wet Flowing Liquid / Ink Pool with Curl Ripples (for fluid)
//      kind 2: Simmering Ionized Plasma Pockets & Charge Waves (for plasma)
//    NEVER a round glowing ring — organic domain-warped multi-lobed patches
//    or ragged directional slash/rail corridors!
// ============================================================================
const BED_VS = /* glsl */`
attribute vec4 iBed;         // xyz: world center, w: halfWidth / radius
attribute vec4 iBedShape;    // x: halfLength (0 = radial patch, >0 = corridor), y: yaw, z: spread 0..1, w: fade 0..1
attribute vec4 iBedStyle;    // x: kind (0=coal, 1=fluid, 2=plasma), y: heat, z: seed, w: -
attribute vec3 iColCore;
attribute vec3 iColMid;
attribute vec3 iColEdge;
attribute vec3 iColBase;
varying vec2 vLocal;
varying vec3 vW, vCore, vMid, vEdge, vBase;
varying vec4 vShape, vStyle;
varying float vRad, vDist;

void main() {
  if (iBedShape.w <= 0.004 || iBed.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  float hw = iBed.w * 1.25;
  float hl = (iBedShape.x > 0.05 ? iBedShape.x + iBed.w * 0.6 : iBed.w) * 1.25;
  float cy = cos(iBedShape.y), sy = sin(iBedShape.y);
  // Negate position.y when mapping XY -> XZ so normal points +Y (upward toward camera)!
  vec2 lp = vec2(position.x * 2.0 * hw, -position.y * 2.0 * hl);
  vec2 rotXZ = vec2(lp.x * cy + lp.y * sy, -lp.x * sy + lp.y * cy);
  vec3 wp = vec3(iBed.x + rotXZ.x, iBed.y + 0.032, iBed.z + rotXZ.y);

  vLocal = lp;
  vW = wp;
  vRad = iBed.w;
  vShape = iBedShape;
  vStyle = iBedStyle;
  vCore = iColCore; vMid = iColMid; vEdge = iColEdge; vBase = iColBase;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const BED_FS = /* glsl */`
${NOISE}
uniform float uT, uGlowPass, uFogD;
uniform vec3 uFog;
varying vec2 vLocal;
varying vec3 vW, vCore, vMid, vEdge, vBase;
varying vec4 vShape, vStyle;
varying float vRad, vDist;

float fbmBed(vec2 p) {
  return noise2(p) * 0.54 + noise2(p * 2.15 + 3.7) * 0.30 + noise2(p * 4.5 - 1.9) * 0.16;
}

void main() {
  float seed = vStyle.z * 19.3;
  float spread = vShape.z;
  float fade = vShape.w;
  float heat = vStyle.y;
  float kind = vStyle.x;

  // Domain-warped coordinates so puddles, char patches, and plasma fields look organic & painted
  vec2 wp = vLocal / max(0.25, vRad);
  vec2 warp = vec2(
    fbmBed(wp * 1.45 + vec2(seed, uT * (kind > 0.5 && kind < 1.5 ? 0.24 : 0.05))) - 0.5,
    fbmBed(wp * 1.45 + vec2(-seed * 0.7, -uT * (kind > 0.5 && kind < 1.5 ? 0.20 : 0.04))) - 0.5
  );

  float distNorm;
  if (vShape.x > 0.05) {
    // Ragged corridor (for directional slash / railstrike!)
    float hl = vShape.x;
    float alongProg = mix(-hl, hl, spread);
    float alongMask = smoothstep(-hl - 0.6, -hl + 0.8, vLocal.y)
                    * (1.0 - smoothstep(alongProg - 0.5, alongProg + 0.8, vLocal.y));
    if (alongMask <= 0.004) discard;
    float across = abs(vLocal.x + warp.x * vRad * 0.55) / max(0.2, vRad * (0.72 + 0.38 * fbmBed(vec2(vLocal.y * 0.45, seed))));
    distNorm = across / max(0.05, alongMask);
  } else {
    // Organic multi-lobed splash / puddle / scorch contour (NEVER a geometric circle!)
    vec2 q = wp + warp * 0.48;
    float r = length(q);
    float ang = r > 1e-4 ? atan(q.y, q.x) : 0.0;
    float lobes = 0.74 + 0.18 * sin(ang * 5.0 + seed) + 0.12 * cos(ang * 8.0 - seed * 1.3);
    distNorm = r / max(0.28, lobes * max(0.08, spread));
  }

  if (distNorm >= 1.05) discard;
  float mask = 1.0 - smoothstep(0.58, 1.02, distNorm);

  if (uGlowPass < 0.5) {
    // Pass A (NormalBlending): Dark scorched char / deep ink-liquid puddle / ionized ground shadow
    float detail = fbmBed(vW.xz * 0.95 + warp * 0.8);
    float bodyAlpha = mask * (0.58 + 0.42 * detail) * fade;
    if (kind > 0.5 && kind < 1.5) {
      // Liquid fluid pool: rich dark glossy ink/jade pool with soft feathered shoreline
      bodyAlpha = smoothstep(0.06, 0.48, mask * (0.65 + 0.52 * detail)) * fade * 0.88;
    } else if (kind > 1.5) {
      bodyAlpha *= 0.68;
    } else {
      bodyAlpha *= 0.84;
    }
    if (bodyAlpha <= 0.006) discard;

    vec3 col = vBase;
    if (kind > 0.5 && kind < 1.5) {
      // Wet specular sky & rim sheen on the liquid surface!
      vec3 V = normalize(cameraPosition - vW);
      float rip1 = fbmBed(vW.xz * 1.45 + warp * 1.3 + vec2(uT * 0.42, -uT * 0.34));
      float rip2 = fbmBed(vW.xz * 1.45 + warp * 1.3 + vec2(uT * 0.42 + 0.09, -uT * 0.34));
      vec3 N = normalize(vec3((rip1 - rip2) * 4.2, 1.0, (rip2 - 0.5) * 1.6));
      float fres = pow(max(1e-4, 1.0 - max(0.0, dot(N, V))), 2.3);
      col = mix(vBase, vEdge * 0.72 + vec3(0.14, 0.22, 0.20), clamp(fres * 0.85, 0.0, 0.9));
    }
    float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
    col = mix(col, uFog, fogAmt);
    gl_FragColor = vec4(col, clamp(bodyAlpha, 0.0, 0.90));
    return;
  }

  // Pass B (AdditiveBlending): Glowing embers / swirling curl-fluid streams / simmering plasma ripples
  float glow = 0.0;
  vec3 col = vEdge;

  if (kind < 0.5) {
    // Mode 0: Glowing coal seams, magma-char veins & flickering ember pockets
    float coal = fbmBed(vW.xz * 1.65 + warp * 0.72);
    float seamNoise = fbmBed(vW.xz * 2.85 - warp * 0.9 + vec2(seed * 0.4));
    float seam = (1.0 - smoothstep(0.0, 0.13, abs(seamNoise - 0.50))) * smoothstep(0.28, 0.75, coal);
    float flick = 0.84 + 0.16 * sin(uT * 13.0 + coal * 11.0 + seed);
    float emberPocket = smoothstep(0.42, 0.82, coal) * 0.75 + seam * 0.95;
    glow = emberPocket * mask * heat * flick * 1.35;
    col = mix(vEdge, vMid * 1.45, smoothstep(0.45, 0.78, coal + seam * 0.35));
    col = mix(col, vCore * 2.1, smoothstep(0.72, 0.95, coal + seam * 0.4) * clamp(heat, 0.0, 1.0));
  } else if (kind < 1.5) {
    // Mode 1: Swirling curl-liquid veins, eddy currents & luminous wet shoreline
    vec2 qw = wp + warp * 0.42;
    float r = length(qw);
    float ang = r > 1e-4 ? atan(qw.y, qw.x) : 0.0;
    vec2 flowUv = vec2(r * 2.3 - uT * 0.58, ang * 1.8 + sin(r * 2.5 - uT * 1.25) * 0.9) + warp * 1.4;
    float stream = fbmBed(flowUv * 1.65);
    float vein = smoothstep(0.44, 0.82, stream) * mask;
    float eddy = (1.0 - smoothstep(0.0, 0.12, abs(stream - 0.56))) * mask;
    float shoreline = exp(-pow(max(1e-4, (distNorm - 0.74) / 0.15), 2.0)) * (0.45 + 0.55 * smoothstep(0.35, 0.75, stream)) * mask;
    glow = (vein * 0.88 + eddy * 0.72 + shoreline * 0.82) * heat * 1.18;
    col = mix(vEdge, vMid * 1.38, smoothstep(0.50, 0.84, stream + eddy * 0.3));
    col = mix(col, vCore * 1.90, smoothstep(0.76, 0.95, stream + shoreline * 0.25));
  } else {
    // Mode 2: Simmering Ionized Plasma Pockets & Traveling Charge Waves
    float cellA = fbmBed(vW.xz * 1.55 + vec2(uT * 0.48, -uT * 0.36) + warp);
    float cellB = fbmBed(vW.xz * 2.95 - vec2(uT * 0.75, uT * 0.60));
    float fil = 1.0 - smoothstep(0.0, 0.11, abs((cellA * 0.6 + cellB * 0.4) - 0.52));
    float wave = 0.5 + 0.5 * sin(distNorm * 10.5 - uT * 6.2 + cellA * 5.0);
    float ion = (smoothstep(0.46, 0.84, cellA * 0.6 + cellB * 0.4) * 0.75 + fil * 0.85) * (0.55 + 0.45 * wave) * mask;
    glow = ion * heat * 1.38;
    col = mix(vEdge, vMid * 1.45, wave * 0.75);
    col = mix(col, vCore * 2.15, clamp(fil * 0.85 + smoothstep(0.74, 0.94, cellA * 0.55 + cellB * 0.45), 0.0, 1.0));
  }

  float val = glow * fade * exp(-vDist * uFogD * 0.45);
  if (val <= 0.004) discard;
  gl_FragColor = vec4(col * val, clamp(val, 0.0, 1.0));
}`;

// ============================================================================
// 2. Physically-Based Blackbody + Spirit Flame Tongues & Buoyant Embers Shader
//    Samples the 256x1 Planckian Blackbody LUT (createBlackbodyTexture) and
//    shapes billowing, upward-licking FBM flame tongues & crisp embers!
// ============================================================================
const FLAME_PART_VS = /* glsl */`
attribute vec4 iPos;         // xyz: world pos, w: width (m)
attribute vec4 iVel;         // xyz: velocity, w: heightScale
attribute vec4 iState;       // x: heat 0..1.2, y: alpha, z: tintMix (0=Blackbody, 1=Palette), w: seed
attribute vec3 iColCore;
attribute vec3 iColMid;
attribute vec3 iColEdge;
varying vec2 vUv;
varying vec3 vCore, vMid, vEdge;
varying float vHeat, vAlpha, vTint, vSeed, vDist;
void main() {
  if (iState.y <= 0.004 || iPos.w <= 0.003) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec4 vc = viewMatrix * vec4(iPos.xyz, 1.0);
  vDist = length(vc.xyz);
  vec3 vv = (viewMatrix * vec4(iVel.xyz, 0.0)).xyz;
  float sp = length(vv.xy);
  vec2 upDir = sp > 0.05 ? normalize(mix(vec2(0.0, 1.0), vv.xy / sp, 0.42)) : vec2(0.0, 1.0);
  vec2 sideDir = vec2(upDir.y, -upDir.x);

  vec2 q = position.xy; // -0.5 .. +0.5
  float w = iPos.w;
  float h = iPos.w * iVel.w;
  vc.xy += sideDir * (q.x * w) + upDir * ((q.y + 0.40) * h);

  vUv = q * 2.0; // -1 .. +1
  vHeat = iState.x;
  vAlpha = iState.y;
  vTint = iState.z;
  vSeed = iState.w;
  vCore = iColCore; vMid = iColMid; vEdge = iColEdge;
  gl_Position = projectionMatrix * vc;
}`;

const FLAME_PART_FS = /* glsl */`
${NOISE}
uniform sampler2D uBlackbody;
uniform float uT, uFogD;
varying vec2 vUv;
varying vec3 vCore, vMid, vEdge;
varying float vHeat, vAlpha, vTint, vSeed, vDist;
void main() {
  // Sculpted licking Unreal ground-flame silhouette with scrolling multi-octave FBM tongues!
  float y01 = clamp(vUv.y * 0.5 + 0.5, 0.0, 1.0);
  float sway = (noise2(vec2(y01 * 2.4 - uT * 5.4, vSeed * 11.3)) - 0.5) * 0.52 * pow(max(1e-4, y01), 0.85);
  float taper = sin(clamp(y01 * 0.92 + 0.08, 0.05, 1.0) * 3.14159265 * 0.88) * mix(1.05, 0.24, pow(max(1e-4, y01), 1.05));
  float xNorm = abs(vUv.x + sway) / max(0.14, taper);
  float baseRound = smoothstep(0.0, 0.18, y01) * (1.0 - smoothstep(0.84, 1.02, y01));
  if (xNorm >= 1.18 || baseRound <= 0.002) discard;

  float lick = noise2(vec2((vUv.x + sway) * 2.2 + vSeed * 7.1, y01 * 3.4 - uT * 7.2)) * 0.62
             + noise2(vec2((vUv.x - sway) * 4.8 - vSeed * 3.7, y01 * 6.8 - uT * 11.4)) * 0.38;
  float edgeErode = xNorm + (0.52 - lick) * 0.58 * (0.25 + 0.75 * y01);
  float mask = smoothstep(1.02, 0.24, edgeErode) * baseRound;
  if (mask <= 0.006) discard;

  float coreMask = smoothstep(0.72, 0.06, edgeErode) * (1.0 - 0.52 * y01);
  // Keep localHeat in the incandescent 1,600 K -> 7,500 K band of our Planckian Blackbody LUT!
  float localHeat = clamp(0.24 + vHeat * (0.38 + 0.52 * coreMask + 0.20 * lick) * (1.0 - 0.26 * y01), 0.16, 0.98);

  vec3 bbCol = texture2D(uBlackbody, vec2(localHeat, 0.5)).rgb * (1.65 + 1.35 * coreMask);
  vec3 palCol = mix(vEdge * 1.15, vMid * 1.55, smoothstep(0.28, 0.68, localHeat));
  palCol = mix(palCol, vCore * 2.35, smoothstep(0.68, 0.95, localHeat));
  vec3 col = mix(bbCol, palCol, vTint);

  float atten = exp(-vDist * uFogD * 0.45);
  float a = clamp(mask * vAlpha, 0.0, 1.0);
  gl_FragColor = vec4(col * a * atten, a);
}`;

// ============================================================================
// 3. 3D Divergence-Free Curl-Noise Fluid Droplets & Streams Shader
//    Directly adapted from fluidFragmentShader in her 3D Fluid Simulation ref:
//    Core -> Mid -> Spray 3-stop colour ramp + off-center droplet specular +
//    ribbon-like velocity stretch for swirling eddies!
// ============================================================================
const FLUID_PART_VS = /* glsl */`
attribute vec4 iPos;         // xyz: world pos, w: radius (m)
attribute vec4 iVel;         // xyz: world vel, w: alpha
attribute vec4 iLook;        // x: density 0(spray)..1(core), y: glow, z: stretchGain, w: -
attribute vec3 iColCore;
attribute vec3 iColMid;
attribute vec3 iColSpray;
varying vec2 vQ;
varying vec3 vCore, vMid, vSpray;
varying float vAlpha, vDens, vGlow, vDist;
void main() {
  if (iVel.w <= 0.004 || iPos.w <= 0.003) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec4 vc = viewMatrix * vec4(iPos.xyz, 1.0);
  vDist = length(vc.xyz);
  vec3 vv = (viewMatrix * vec4(iVel.xyz, 0.0)).xyz;
  float sp = length(vv.xy);
  vec2 dir = sp > 0.03 ? vv.xy / sp : vec2(1.0, 0.0);
  vec2 perp = vec2(-dir.y, dir.x);
  float stretch = clamp(1.0 + sp * iLook.z, 1.0, 4.1);
  vec2 q = position.xy * 2.0;
  vc.xy += (dir * q.y * stretch + perp * q.x) * iPos.w;

  vQ = q;
  vAlpha = iVel.w;
  vDens = iLook.x;
  vGlow = iLook.y;
  vCore = iColCore; vMid = iColMid; vSpray = iColSpray;
  gl_Position = projectionMatrix * vc;
}`;

const FLUID_PART_FS = /* glsl */`
uniform float uFogD, uFogMix;
uniform vec3 uFog;
varying vec2 vQ;
varying vec3 vCore, vMid, vSpray;
varying float vAlpha, vDens, vGlow, vDist;
void main() {
  float r = length(vQ);
  if (r >= 0.999) discard;
  float soft = pow(max(1e-4, 1.0 - r), 1.45);
  // Signature off-center liquid droplet specular highlight from her 3D Fluid ref!
  float spec = pow(max(1e-4, 1.0 - length(vQ - vec2(-0.24, 0.26))), 4.2);

  // Rich glossy 3-stop ramp (deep liquid edge -> saturated mid -> luminous spray core + wet highlight)
  vec3 liquidBody = mix(vCore + vMid * 0.22, vMid * 1.25, smoothstep(0.15, 0.78, soft));
  vec3 col = mix(mix(vMid * 1.2, vSpray * 1.35, 0.65), liquidBody, smoothstep(0.18, 0.70, vDens));
  col = col * (0.95 + vGlow * 1.15) + (vSpray * 0.75 + vec3(0.48)) * (spec * (0.65 + 0.65 * vGlow));

  float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.85) * uFogMix;
  col = mix(col, uFog, fogAmt * (1.0 - 0.5 * clamp(vGlow, 0.0, 1.0)));

  float a = clamp(soft * vAlpha * mix(0.65, 0.95, vDens), 0.0, 0.95);
  gl_FragColor = vec4(col * a, a * (1.0 - 0.55 * clamp(vGlow, 0.0, 1.0)));
}`;

// ============================================================================
// 4. Skittering Ground Plasma Micro-Arcs (Capsule-jointed, 42 Hz live crackle)
//    & Soft Rising Ionized Vapor Wisps
// ============================================================================
function buildMiniArcGeo() {
  const sVals = [0, 0, 0.33, 0.67, 1, 1];
  const cVals = [-1, 0, 0, 0, 0, 1];
  const pos = [], cap = [], idx = [];
  for (let r = 0; r < sVals.length; r++) {
    pos.push(-0.5, sVals[r], 0, 0.5, sVals[r], 0);
    cap.push(-1, cVals[r], 1, cVals[r]);
    if (r < sVals.length - 1) {
      const b = r * 2;
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aCap', new THREE.Float32BufferAttribute(cap, 2));
  g.setIndex(idx);
  return g;
}

const MINI_ARC_VS = /* glsl */`
attribute vec2 aCap;
attribute vec4 iA;           // xyz: start, w: halfWidth
attribute vec4 iB;           // xyz: end, w: gain
attribute vec4 iMeta;        // x: seed, y: jitter, z: -, w: -
attribute vec3 iCore;
attribute vec3 iEdge;
uniform float uT;
varying vec2 vCap;
varying vec3 vCore, vEdge;
varying float vGain, vDist;
void main() {
  if (iB.w <= 0.004) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec4 va = viewMatrix * vec4(iA.xyz, 1.0);
  vec4 vb = viewMatrix * vec4(iB.xyz, 1.0);
  if (va.z > -0.12 && vb.z > -0.12) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  va.z = min(va.z, -0.12);
  vb.z = min(vb.z, -0.12);
  float s = position.y;
  vec4 p = mix(va, vb, s);
  vec2 d = vb.xy - va.xy;
  float len = length(d);
  vec2 tang = len > 1e-4 ? d / len : vec2(0.0, 1.0);
  vec2 norm = vec2(-tang.y, tang.x);

  float pin = sin(s * 3.14159265);
  float snap = floor(uT * 42.0) * 1.9 + iMeta.x * 17.1;
  float jag = sin(s * 19.0 + snap) * 0.65 + cos(s * 41.0 - snap * 1.5) * 0.35;
  p.xy += norm * (pin * iMeta.y * jag);
  p.xy += norm * (aCap.x * iA.w) + tang * (aCap.y * iA.w);

  vCap = aCap;
  vGain = iB.w;
  vCore = iCore;
  vEdge = iEdge;
  vDist = length(p.xyz);
  gl_Position = projectionMatrix * p;
}`;

const MINI_ARC_FS = /* glsl */`
uniform float uFogD;
varying vec2 vCap;
varying vec3 vCore, vEdge;
varying float vGain, vDist;
void main() {
  float r = length(vCap);
  if (r >= 0.999) discard;
  float omr = max(1e-4, 1.0 - r);
  float core = pow(omr, 5.2);
  float halo = pow(omr, 1.35);
  vec3 col = vEdge * (halo * 1.25) + vCore * (core * 2.65);
  float atten = exp(-vDist * uFogD * 0.45);
  gl_FragColor = vec4(col * vGain * atten, clamp((halo * 0.6 + core) * vGain, 0.0, 1.0));
}`;

const VAPOR_VS = /* glsl */`
attribute vec4 iPos;         // xyz: world pos, w: size
attribute vec4 iState;       // x: alpha, y: spin, z: stretchY, w: glow
attribute vec3 iCol;
varying vec2 vUv;
varying vec3 vCol;
varying float vAlpha, vGlow, vDist;
void main() {
  if (iState.x <= 0.003 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec4 vc = viewMatrix * vec4(iPos.xyz, 1.0);
  vDist = length(vc.xyz);
  vec2 q = position.xy;
  vc.x += q.x * iPos.w;
  vc.y += q.y * iPos.w * iState.z;

  float cs = cos(iState.y), ss = sin(iState.y);
  vec2 rUv = vec2(q.x * cs - q.y * ss, q.x * ss + q.y * cs) * 1.25;
  vUv = clamp(rUv + 0.5, 0.02, 0.98);
  vAlpha = iState.x;
  vGlow = iState.w;
  vCol = iCol;
  gl_Position = projectionMatrix * vc;
}`;

const VAPOR_FS = /* glsl */`
uniform sampler2D uVaporMap;
uniform vec3 uFog;
uniform float uFogD;
varying vec2 vUv;
varying vec3 vCol;
varying float vAlpha, vGlow, vDist;
void main() {
  vec4 t = texture2D(uVaporMap, vUv);
  float a = t.a * vAlpha * smoothstep(0.6, 2.8, vDist) * 0.58;
  if (a <= 0.003) discard;
  vec3 mistTone = mix(uFog * 1.45 + vec3(0.11, 0.14, 0.13), vCol * 0.82 + vec3(0.14), clamp(0.22 + 0.35 * t.b + vGlow * 0.28, 0.0, 0.78));
  float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.85);
  vec3 col = mix(mistTone, uFog, fogAmt * 0.65);
  gl_FragColor = vec4(col, clamp(a, 0.0, 0.42));
}`;

// ============================================================================
// Factory: createVfxAftermath
// ============================================================================
export function createVfxAftermath({
  heightAt = () => 0,
  fog = { colour: [0.07, 0.12, 0.11], density: 0.008 },
  seed = 20261206,
} = {}) {
  const rng = mulberry32(seed);
  const object = new THREE.Group();
  object.name = 'vfx-aftermath';

  const fogVec = fog.colour
    ? (fog.colour.isVector3 ? fog.colour.clone() : new THREE.Vector3(fog.colour[0], fog.colour[1], fog.colour[2]))
    : new THREE.Vector3(0.07, 0.12, 0.11);
  const fogD = { value: fog.density ?? 0.008 };
  const uTime = { value: 0 };

  const blackbodyTex = getBlackbodyTexture();
  const vaporTex = getVaporTexture();

  // ---- 1. Ground Beds (Dark Base Pass + Additive Glow/Ripple Pass, up to 8 active beds)
  const MAX_BEDS = 8;
  const bedQuad = new THREE.PlaneGeometry(1, 1);
  const bedGeo = new THREE.InstancedBufferGeometry();
  bedGeo.index = bedQuad.index;
  bedGeo.setAttribute('position', bedQuad.attributes.position);

  const bedPosArr   = new Float32Array(MAX_BEDS * 4);
  const bedShapeArr = new Float32Array(MAX_BEDS * 4);
  const bedStyleArr = new Float32Array(MAX_BEDS * 4);
  const bedCoreArr  = new Float32Array(MAX_BEDS * 3);
  const bedMidArr   = new Float32Array(MAX_BEDS * 3);
  const bedEdgeArr  = new Float32Array(MAX_BEDS * 3);
  const bedBaseArr  = new Float32Array(MAX_BEDS * 3);
  bedGeo.setAttribute('iBed',      new THREE.InstancedBufferAttribute(bedPosArr, 4).setUsage(THREE.DynamicDrawUsage));
  bedGeo.setAttribute('iBedShape', new THREE.InstancedBufferAttribute(bedShapeArr, 4).setUsage(THREE.DynamicDrawUsage));
  bedGeo.setAttribute('iBedStyle', new THREE.InstancedBufferAttribute(bedStyleArr, 4).setUsage(THREE.DynamicDrawUsage));
  bedGeo.setAttribute('iColCore',  new THREE.InstancedBufferAttribute(bedCoreArr, 3).setUsage(THREE.DynamicDrawUsage));
  bedGeo.setAttribute('iColMid',   new THREE.InstancedBufferAttribute(bedMidArr, 3).setUsage(THREE.DynamicDrawUsage));
  bedGeo.setAttribute('iColEdge',  new THREE.InstancedBufferAttribute(bedEdgeArr, 3).setUsage(THREE.DynamicDrawUsage));
  bedGeo.setAttribute('iColBase',  new THREE.InstancedBufferAttribute(bedBaseArr, 3).setUsage(THREE.DynamicDrawUsage));
  bedGeo.instanceCount = 0;

  const bedDarkMesh = new THREE.Mesh(
    bedGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT: uTime, uGlowPass: { value: 0 }, uFog: { value: fogVec }, uFogD: fogD },
      vertexShader: BED_VS,
      fragmentShader: BED_FS,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
  );
  bedDarkMesh.frustumCulled = false;
  bedDarkMesh.renderOrder = 0;
  bedDarkMesh.visible = false;

  const bedGlowMesh = new THREE.Mesh(
    bedGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT: uTime, uGlowPass: { value: 1 }, uFog: { value: fogVec }, uFogD: fogD },
      vertexShader: BED_VS,
      fragmentShader: BED_FS,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    }),
  );
  bedGlowMesh.frustumCulled = false;
  bedGlowMesh.renderOrder = 2;
  bedGlowMesh.visible = false;
  object.add(bedDarkMesh, bedGlowMesh);

  // ---- 2. Lingering Blackbody / Spirit Flame Tongues & Buoyant Embers
  const MAX_FLAMES = 320;
  const flQuad = new THREE.PlaneGeometry(1, 1);
  const flGeo = new THREE.InstancedBufferGeometry();
  flGeo.index = flQuad.index;
  flGeo.setAttribute('position', flQuad.attributes.position);

  const flPosArr  = new Float32Array(MAX_FLAMES * 4);
  const flVelArr  = new Float32Array(MAX_FLAMES * 4);
  const flStArr   = new Float32Array(MAX_FLAMES * 4);
  const flCoreArr = new Float32Array(MAX_FLAMES * 3);
  const flMidArr  = new Float32Array(MAX_FLAMES * 3);
  const flEdgeArr = new Float32Array(MAX_FLAMES * 3);
  flGeo.setAttribute('iPos',     new THREE.InstancedBufferAttribute(flPosArr, 4).setUsage(THREE.DynamicDrawUsage));
  flGeo.setAttribute('iVel',     new THREE.InstancedBufferAttribute(flVelArr, 4).setUsage(THREE.DynamicDrawUsage));
  flGeo.setAttribute('iState',   new THREE.InstancedBufferAttribute(flStArr, 4).setUsage(THREE.DynamicDrawUsage));
  flGeo.setAttribute('iColCore', new THREE.InstancedBufferAttribute(flCoreArr, 3).setUsage(THREE.DynamicDrawUsage));
  flGeo.setAttribute('iColMid',  new THREE.InstancedBufferAttribute(flMidArr, 3).setUsage(THREE.DynamicDrawUsage));
  flGeo.setAttribute('iColEdge', new THREE.InstancedBufferAttribute(flEdgeArr, 3).setUsage(THREE.DynamicDrawUsage));
  flGeo.instanceCount = 0;

  const flameMesh = new THREE.Mesh(
    flGeo,
    new THREE.ShaderMaterial({
      uniforms: { uBlackbody: { value: blackbodyTex }, uT: uTime, uFogD: fogD },
      vertexShader: FLAME_PART_VS,
      fragmentShader: FLAME_PART_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  flameMesh.frustumCulled = false;
  flameMesh.renderOrder = 6;
  flameMesh.visible = false;
  object.add(flameMesh);

  // ---- 3. 3D Divergence-Free Curl-Noise Fluid Droplets & Streams
  const MAX_FLUID = 680;
  const fdQuad = new THREE.PlaneGeometry(1, 1);
  const fdGeo = new THREE.InstancedBufferGeometry();
  fdGeo.index = fdQuad.index;
  fdGeo.setAttribute('position', fdQuad.attributes.position);

  const fdPosArr   = new Float32Array(MAX_FLUID * 4);
  const fdVelArr   = new Float32Array(MAX_FLUID * 4);
  const fdLookArr  = new Float32Array(MAX_FLUID * 4);
  const fdCoreArr  = new Float32Array(MAX_FLUID * 3);
  const fdMidArr   = new Float32Array(MAX_FLUID * 3);
  const fdSprayArr = new Float32Array(MAX_FLUID * 3);
  fdGeo.setAttribute('iPos',      new THREE.InstancedBufferAttribute(fdPosArr, 4).setUsage(THREE.DynamicDrawUsage));
  fdGeo.setAttribute('iVel',      new THREE.InstancedBufferAttribute(fdVelArr, 4).setUsage(THREE.DynamicDrawUsage));
  fdGeo.setAttribute('iLook',     new THREE.InstancedBufferAttribute(fdLookArr, 4).setUsage(THREE.DynamicDrawUsage));
  fdGeo.setAttribute('iColCore',  new THREE.InstancedBufferAttribute(fdCoreArr, 3).setUsage(THREE.DynamicDrawUsage));
  fdGeo.setAttribute('iColMid',   new THREE.InstancedBufferAttribute(fdMidArr, 3).setUsage(THREE.DynamicDrawUsage));
  fdGeo.setAttribute('iColSpray', new THREE.InstancedBufferAttribute(fdSprayArr, 3).setUsage(THREE.DynamicDrawUsage));
  fdGeo.instanceCount = 0;

  const fluidMesh = new THREE.Mesh(
    fdGeo,
    new THREE.ShaderMaterial({
      uniforms: { uFog: { value: fogVec }, uFogD: fogD, uFogMix: { value: 0.65 } },
      vertexShader: FLUID_PART_VS,
      fragmentShader: FLUID_PART_FS,
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  fluidMesh.frustumCulled = false;
  fluidMesh.renderOrder = 4;
  fluidMesh.visible = false;
  object.add(fluidMesh);

  // ---- 4. Skittering Ground Micro-Arcs & Rising Ionized Vapor
  const MAX_ARCS = 110;
  const arcBase = buildMiniArcGeo();
  const arcGeo = new THREE.InstancedBufferGeometry();
  arcGeo.index = arcBase.index;
  arcGeo.setAttribute('position', arcBase.attributes.position);
  arcGeo.setAttribute('aCap', arcBase.attributes.aCap);

  const arcAArr    = new Float32Array(MAX_ARCS * 4);
  const arcBArr    = new Float32Array(MAX_ARCS * 4);
  const arcMetaArr = new Float32Array(MAX_ARCS * 4);
  const arcCoreArr = new Float32Array(MAX_ARCS * 3);
  const arcEdgeArr = new Float32Array(MAX_ARCS * 3);
  arcGeo.setAttribute('iA',    new THREE.InstancedBufferAttribute(arcAArr, 4).setUsage(THREE.DynamicDrawUsage));
  arcGeo.setAttribute('iB',    new THREE.InstancedBufferAttribute(arcBArr, 4).setUsage(THREE.DynamicDrawUsage));
  arcGeo.setAttribute('iMeta', new THREE.InstancedBufferAttribute(arcMetaArr, 4).setUsage(THREE.DynamicDrawUsage));
  arcGeo.setAttribute('iCore', new THREE.InstancedBufferAttribute(arcCoreArr, 3).setUsage(THREE.DynamicDrawUsage));
  arcGeo.setAttribute('iEdge', new THREE.InstancedBufferAttribute(arcEdgeArr, 3).setUsage(THREE.DynamicDrawUsage));
  arcGeo.instanceCount = 0;

  const arcMesh = new THREE.Mesh(
    arcGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT: uTime, uFogD: fogD },
      vertexShader: MINI_ARC_VS,
      fragmentShader: MINI_ARC_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  arcMesh.frustumCulled = false;
  arcMesh.renderOrder = 7;
  arcMesh.visible = false;

  const MAX_VAPOR = 64;
  const vpQuad = new THREE.PlaneGeometry(1, 1);
  const vpGeo = new THREE.InstancedBufferGeometry();
  vpGeo.index = vpQuad.index;
  vpGeo.setAttribute('position', vpQuad.attributes.position);

  const vpPosArr = new Float32Array(MAX_VAPOR * 4);
  const vpStArr  = new Float32Array(MAX_VAPOR * 4);
  const vpColArr = new Float32Array(MAX_VAPOR * 3);
  vpGeo.setAttribute('iPos',   new THREE.InstancedBufferAttribute(vpPosArr, 4).setUsage(THREE.DynamicDrawUsage));
  vpGeo.setAttribute('iState', new THREE.InstancedBufferAttribute(vpStArr, 4).setUsage(THREE.DynamicDrawUsage));
  vpGeo.setAttribute('iCol',   new THREE.InstancedBufferAttribute(vpColArr, 3).setUsage(THREE.DynamicDrawUsage));
  vpGeo.instanceCount = 0;

  const vaporMesh = new THREE.Mesh(
    vpGeo,
    new THREE.ShaderMaterial({
      uniforms: { uVaporMap: { value: vaporTex }, uFog: { value: fogVec }, uFogD: fogD },
      vertexShader: VAPOR_VS,
      fragmentShader: VAPOR_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    }),
  );
  vaporMesh.frustumCulled = false;
  vaporMesh.renderOrder = 5;
  vaporMesh.visible = false;
  object.add(arcMesh, vaporMesh);

  // ---- Active Simulation State
  const beds = [];
  const emitters = []; // lingering ground emitters (flame patches, fluid eddies, plasma zones)
  const flameParts = [];
  const fluidParts = [];
  const microArcs = [];
  const vapors = [];
  const curlTmp = [0, 0, 0];
  let activeSuction = null;

  function extractOrigin(origin) {
    if (!origin) return [0, 0, 0];
    if (Array.isArray(origin)) return [origin[0], origin[1], origin[2]];
    return [origin.x || 0, origin.y || 0, origin.z || 0];
  }

  function pushBed(x, z, opts) {
    if (beds.length >= MAX_BEDS) beds.shift();
    beds.push({
      x,
      y: heightAt(x, z),
      z,
      r: opts.radius ?? 5.5,
      halfLen: opts.halfLen ?? 0,
      yaw: opts.yaw ?? 0,
      kind: opts.kind ?? 0,
      life: opts.duration ?? 3.2,
      spreadTime: opts.spreadTime ?? 0.24,
      t: 0,
      heat: opts.heat ?? 1.25,
      core: opts.core,
      mid: opts.mid,
      edge: opts.edge,
      base: opts.base,
      seed: rng(),
    });
  }

  function spawnFlameParticle(x, y, z, vx, vy, vz, opts) {
    if (flameParts.length >= MAX_FLAMES) flameParts.shift();
    flameParts.push({
      x, y, z, vx, vy, vz,
      w: opts.w,
      hScale: opts.hScale,
      heat0: opts.heat,
      buoy: opts.buoy,
      drag: opts.drag,
      curl: opts.curl,
      tint: opts.tint,
      life: opts.life,
      t: 0,
      seed: rng(),
      core: opts.core,
      mid: opts.mid,
      edge: opts.edge,
    });
  }

  function spawnFluidDroplet(x, y, z, vx, vy, vz, opts) {
    if (fluidParts.length >= MAX_FLUID) fluidParts.shift();
    fluidParts.push({
      x, y, z, vx, vy, vz,
      ox: opts.ox ?? x,
      oz: opts.oz ?? z,
      size: opts.size,
      dens: opts.dens,
      glow: opts.glow,
      swirl: opts.swirl ?? 1.8,
      curlScale: opts.curlScale ?? 0.42,
      curlStr: opts.curlStr ?? 2.8,
      groundHug: opts.groundHug ?? 1.0,
      stretch: opts.stretch ?? 0.12,
      life: opts.life,
      t: 0,
      core: opts.core,
      mid: opts.mid,
      spray: opts.spray,
    });
  }

  // --------------------------------------------------------------------------
  // 1) Lingering Scorched Ground Flames & Rising Embers
  // --------------------------------------------------------------------------
  function flames(origin, opts = {}) {
    const [ox, , oz] = extractOrigin(origin);
    const radius = opts.radius ?? 5.4;
    const halfLen = (opts.lineLen ?? 0) * 0.5;
    const yaw = opts.yaw ?? 0;
    const duration = opts.duration ?? 3.1;
    const tint = opts.tintMix ?? (opts.blackbody ? 0.0 : 0.52);
    const core = toRgb3(opts.core ?? '#fffef2');
    const mid  = toRgb3(opts.mid  ?? '#ffd24a');
    const edge = toRgb3(opts.edge ?? '#18d878');
    const base = toRgb3(opts.base ?? '#111914');

    if (opts.bed !== false) {
      pushBed(ox, oz, {
        radius, halfLen, yaw, kind: 0, duration: duration + 0.5,
        spreadTime: opts.spreadTime ?? 0.25, heat: opts.heat ?? 1.35,
        core, mid, edge, base,
      });
    }

    // Create clustered flame hearth spots so fire licks naturally in irregular patches (never a uniform ring!)
    const spots = [];
    const nSpots = opts.spots ?? (halfLen > 0.1 ? 11 : 9);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    for (let i = 0; i < nSpots; i++) {
      let lx, lz;
      if (halfLen > 0.1) {
        const u = (i + 0.2 + 0.6 * rng()) / nSpots;
        lz = mix(-halfLen * 0.92, halfLen * 0.92, u);
        lx = (rng() - 0.5) * radius * 1.15;
      } else {
        const a = (i / nSpots) * TAU + (rng() - 0.5) * 0.65;
        const r = radius * (0.14 + 0.72 * Math.pow(rng(), 0.62));
        lx = Math.cos(a) * r;
        lz = Math.sin(a) * r;
      }
      spots.push({
        x: ox + lx * cy + lz * sy,
        z: oz - lx * sy + lz * cy,
        scale: 0.85 + 0.65 * rng(),
        delay: halfLen > 0.1 ? ((i / nSpots) * (opts.spreadTime ?? 0.35)) : (rng() * 0.12),
      });
    }

    // Immediate burst of tongues + embers on impact
    const burst = opts.burst ?? 36;
    for (let i = 0; i < burst; i++) {
      const sp = spots[i % spots.length];
      const gy = heightAt(sp.x, sp.z);
      const isEmber = i % 4 === 3;
      spawnFlameParticle(
        sp.x + (rng() - 0.5) * 0.72,
        gy + 0.04 + rng() * 0.14,
        sp.z + (rng() - 0.5) * 0.72,
        (rng() - 0.5) * 2.0,
        isEmber ? (3.0 + rng() * 4.8) : (0.95 + rng() * 1.85),
        (rng() - 0.5) * 2.0,
        {
          w: isEmber ? (0.12 + rng() * 0.09) : (0.92 + rng() * 0.68) * sp.scale,
          hScale: isEmber ? 1.7 : (1.85 + rng() * 0.75),
          heat: 0.88 + rng() * 0.30,
          buoy: isEmber ? 3.2 : 3.4,
          drag: isEmber ? 1.1 : 2.6,
          curl: isEmber ? 3.2 : 1.6,
          tint,
          life: isEmber ? (1.15 + rng() * 0.9) : (0.68 + rng() * 0.52),
          core, mid, edge,
        },
      );
    }

    emitters.push({
      type: 'flames',
      ox, oz, spots,
      duration,
      t: 0,
      acc: 0,
      rate: opts.rate ?? 48,
      tint,
      core, mid, edge,
    });
  }

  // --------------------------------------------------------------------------
  // 2) 3D Curl-Noise Fluid Pool & Swirling Streams (Supports suction & impulse)
  // --------------------------------------------------------------------------
  function fluid(origin, opts = {}) {
    const [ox, oy, oz] = extractOrigin(origin);
    const radius = opts.radius ?? 6.2;
    const duration = opts.duration ?? 3.4;
    const core  = toRgb3(opts.core  ?? '#0c3b2e');
    const mid   = toRgb3(opts.mid   ?? '#18d878');
    const spray = toRgb3(opts.spray ?? '#d8ffec');
    const glowCol = toRgb3(opts.glowCol ?? '#ffd24a');
    const base  = toRgb3(opts.base  ?? '#071410');
    const glow  = opts.glow ?? 0.68;
    const swirl = opts.swirl ?? 2.2;

    if (opts.bed !== false) {
      pushBed(ox, oz, {
        radius, halfLen: (opts.lineLen ?? 0) * 0.5, yaw: opts.yaw ?? 0,
        kind: 1, duration: duration + 0.5, spreadTime: opts.spreadTime ?? 0.28,
        heat: opts.bedGlow ?? 1.25, core: spray, mid: glowCol, edge: mid, base,
      });
    }

    // Initial wave of 3D curl-noise fluid droplets & ribbons
    const count = opts.count ?? 160;
    const outSpeed = opts.speed ?? 6.2;
    for (let i = 0; i < count; i++) {
      const a = rng() * TAU;
      const r = radius * (opts.spawnInner ? (0.06 + 0.35 * rng()) : (0.12 + 0.78 * Math.sqrt(rng())));
      const px = ox + Math.cos(a) * r;
      const pz = oz + Math.sin(a) * r;
      const gy = heightAt(px, pz);
      const isCore = rng() < 0.55;
      const sp = outSpeed * (0.25 + 0.75 * rng()) * (opts.spawnInner ? 1.0 : 0.42);
      const tang = swirl * (0.75 + 0.65 * rng());
      spawnFluidDroplet(
        px,
        Math.max(gy + 0.08, oy + 0.08 + rng() * (opts.heightSpread ?? 0.55)),
        pz,
        Math.cos(a) * sp - Math.sin(a) * tang,
        (opts.upSpeed ?? 1.5) * rng(),
        Math.sin(a) * sp + Math.cos(a) * tang,
        {
          ox, oz,
          size: (isCore ? 0.34 : 0.19) * (0.75 + 0.6 * rng()) * (opts.dropScale ?? 1.0),
          dens: isCore ? (0.60 + rng() * 0.38) : (0.08 + rng() * 0.42),
          glow: glow * (isCore ? 0.92 : 1.32),
          swirl,
          curlScale: opts.curlScale ?? 0.44,
          curlStr: opts.curlStr ?? 3.3,
          groundHug: opts.groundHug ?? 1.0,
          stretch: 0.18,
          life: (1.45 + rng() * 1.45) * (opts.lifeScale ?? 1.0),
          core, mid, spray,
        },
      );
    }

    if (duration > 0.25) {
      emitters.push({
        type: 'fluid',
        ox, oz, radius,
        duration,
        t: 0,
        acc: 0,
        rate: opts.rate ?? 68,
        swirl, glow,
        dropScale: opts.dropScale ?? 1.0,
        core, mid, spray,
      });
    }
  }

  // Pull active fluid droplets spiraling inward toward a singularity/charge core!
  function suction(origin, opts = {}) {
    const [ox, oy, oz] = extractOrigin(origin);
    activeSuction = {
      x: ox, y: oy, z: oz,
      radius: opts.radius ?? 9.5,
      pull: opts.pull ?? 18.0,
      swirl: opts.swirl ?? 8.5,
    };
  }

  // Blast active fluid droplets radially outward on detonation (`push = strength / (0.6 + dist)`)!
  function impulse(origin, opts = {}) {
    const [ox, oy, oz] = extractOrigin(origin);
    const strength = opts.strength ?? 15.0;
    const up = opts.up ?? 4.2;
    for (let i = 0; i < fluidParts.length; i++) {
      const p = fluidParts[i];
      const dx = p.x - ox, dy = p.y - oy, dz = p.z - oz;
      const dist = Math.hypot(dx, dy, dz);
      const inv = dist > 1e-3 ? 1 / dist : 1;
      const push = strength / (0.65 + dist * 0.55);
      p.vx += (dist > 1e-3 ? dx * inv : (rng() - 0.5)) * push;
      p.vy += Math.abs(dy * inv) * push * 0.35 + up * (0.4 + 0.6 * rng());
      p.vz += (dist > 1e-3 ? dz * inv : (rng() - 0.5)) * push;
    }
  }

  // --------------------------------------------------------------------------
  // 3) Simmering Ionized Plasma Veins, Skittering Micro-Arcs & Rising Vapor
  // --------------------------------------------------------------------------
  function plasma(origin, opts = {}) {
    const [ox, , oz] = extractOrigin(origin);
    const radius = opts.radius ?? 6.0;
    const halfLen = (opts.lineLen ?? 0) * 0.5;
    const yaw = opts.yaw ?? 0;
    const duration = opts.duration ?? 3.0;
    const core = toRgb3(opts.core ?? '#ffffff');
    const mid  = toRgb3(opts.mid  ?? '#ffd862');
    const edge = toRgb3(opts.edge ?? '#18df7b');
    const base = toRgb3(opts.base ?? '#081410');

    if (opts.bed !== false) {
      pushBed(ox, oz, {
        radius, halfLen, yaw, kind: 2, duration: duration + 0.4,
        spreadTime: opts.spreadTime ?? 0.22, heat: opts.heat ?? 1.35,
        core, mid, edge, base,
      });
    }

    emitters.push({
      type: 'plasma',
      ox, oz, radius, halfLen, yaw,
      duration,
      t: 0,
      arcAcc: 0,
      vapAcc: 0,
      arcRate: opts.arcRate ?? 20,
      vapRate: opts.vapRate ?? 8,
      core, mid, edge,
    });
  }

  function spawnMicroArc(x0, y0, z0, x1, y1, z1, core, edge, hw = 0.062) {
    const steps = 4;
    let px = x0, py = y0, pz = z0;
    for (let s = 1; s <= steps; s++) {
      if (microArcs.length >= MAX_ARCS) microArcs.shift();
      const u = s / steps;
      const pin = Math.sin(u * Math.PI);
      const nx = mix(x0, x1, u) + (rng() - 0.5) * 0.45 * pin;
      const nz = mix(z0, z1, u) + (rng() - 0.5) * 0.45 * pin;
      const ny = Math.max(heightAt(nx, nz) + 0.05, mix(y0, y1, u) + pin * (0.10 + rng() * 0.24));
      microArcs.push({
        ax: px, ay: py, az: pz,
        bx: nx, by: ny, bz: nz,
        hw: hw * (1 - 0.30 * u),
        life: 0.16 + rng() * 0.14,
        t: 0,
        seed: rng(),
        jitter: 0.055,
        core, edge,
      });
      px = nx; py = ny; pz = nz;
    }
  }

  function update(dt) {
    uTime.value += dt;

    // 1. Step Active Lingering Ground Emitters
    for (let i = emitters.length - 1; i >= 0; i--) {
      const em = emitters[i];
      em.t += dt;
      if (em.t >= em.duration) { emitters.splice(i, 1); continue; }
      const lifeLeft = 1 - smooth(0.45, 1.0, em.t / em.duration);

      if (em.type === 'flames') {
        em.acc += dt * em.rate * (0.35 + 0.65 * lifeLeft);
        while (em.acc >= 1) {
          em.acc -= 1;
          const sp = em.spots[Math.floor(rng() * em.spots.length)];
          if (em.t < sp.delay) continue;
          const gy = heightAt(sp.x, sp.z);
          const isEmber = rng() < 0.28;
          spawnFlameParticle(
            sp.x + (rng() - 0.5) * 0.65,
            gy + 0.03 + rng() * 0.10,
            sp.z + (rng() - 0.5) * 0.65,
            (rng() - 0.5) * 1.0,
            isEmber ? (2.0 + rng() * 3.0) : (0.65 + rng() * 1.35) * (0.5 + 0.5 * lifeLeft),
            (rng() - 0.5) * 1.0,
            {
              w: isEmber ? (0.09 + rng() * 0.08) : (0.82 + rng() * 0.62) * sp.scale * (0.58 + 0.42 * lifeLeft),
              hScale: isEmber ? 1.6 : (1.85 + rng() * 0.75),
              heat: (0.76 + rng() * 0.34) * (0.60 + 0.40 * lifeLeft),
              buoy: isEmber ? 2.8 : 2.9,
              drag: isEmber ? 1.2 : 2.7,
              curl: isEmber ? 2.8 : 1.5,
              tint: em.tint,
              life: isEmber ? (0.95 + rng() * 0.75) : (0.58 + rng() * 0.46),
              core: em.core, mid: em.mid, edge: em.edge,
            },
          );
        }
      } else if (em.type === 'fluid') {
        em.acc += dt * em.rate * (0.35 + 0.65 * lifeLeft);
        while (em.acc >= 1) {
          em.acc -= 1;
          const a = rng() * TAU;
          const r = em.radius * (0.12 + 0.76 * Math.sqrt(rng()));
          const px = em.ox + Math.cos(a) * r;
          const pz = em.oz + Math.sin(a) * r;
          const gy = heightAt(px, pz);
          const isCore = rng() < 0.58;
          spawnFluidDroplet(
            px, gy + 0.08 + rng() * 0.18, pz,
            -Math.sin(a) * em.swirl * 1.15, 0.25 + rng() * 0.55, Math.cos(a) * em.swirl * 1.15,
            {
              ox: em.ox, oz: em.oz,
              size: (isCore ? 0.30 : 0.17) * (0.75 + 0.55 * rng()) * em.dropScale,
              dens: isCore ? (0.60 + rng() * 0.36) : (0.10 + rng() * 0.38),
              glow: em.glow * (0.45 + 0.55 * lifeLeft),
              swirl: em.swirl,
              curlScale: 0.44,
              curlStr: 3.1,
              groundHug: 1.0,
              stretch: 0.17,
              life: 1.05 + rng() * 1.05,
              core: em.core, mid: em.mid, spray: em.spray,
            },
          );
        }
      } else if (em.type === 'plasma') {
        const cy = Math.cos(em.yaw), sy = Math.sin(em.yaw);
        const pickGroundPt = () => {
          let lx, lz;
          if (em.halfLen > 0.1) {
            lz = (rng() * 2 - 1) * em.halfLen * 0.92;
            lx = (rng() - 0.5) * em.radius * 1.25;
          } else {
            const a = rng() * TAU;
            const r = em.radius * (0.10 + 0.82 * Math.sqrt(rng()));
            lx = Math.cos(a) * r;
            lz = Math.sin(a) * r;
          }
          return [em.ox + lx * cy + lz * sy, em.oz - lx * sy + lz * cy];
        };

        em.arcAcc += dt * em.arcRate * (0.35 + 0.65 * lifeLeft);
        while (em.arcAcc >= 1) {
          em.arcAcc -= 1;
          const [x0, z0] = pickGroundPt();
          const ang = rng() * TAU;
          const hop = 0.85 + rng() * 1.65;
          const x1 = x0 + Math.cos(ang) * hop;
          const z1 = z0 + Math.sin(ang) * hop;
          spawnMicroArc(
            x0, heightAt(x0, z0) + 0.06, z0,
            x1, heightAt(x1, z1) + 0.06, z1,
            em.core, rng() < 0.5 ? em.mid : em.edge,
            0.056 + rng() * 0.036,
          );
        }

        em.vapAcc += dt * em.vapRate * (0.4 + 0.6 * lifeLeft);
        while (em.vapAcc >= 1) {
          em.vapAcc -= 1;
          if (vapors.length >= MAX_VAPOR) vapors.shift();
          const [vx, vz] = pickGroundPt();
          vapors.push({
            x: vx, y: heightAt(vx, vz) + 0.35, z: vz,
            vy: 0.55 + rng() * 0.75,
            size0: 1.45 + rng() * 0.95,
            size1: 2.85 + rng() * 1.65,
            spin: rng() * TAU,
            spinV: (rng() - 0.5) * 0.6,
            alpha: 0.24 + rng() * 0.12,
            glow: 0.45 * lifeLeft,
            life: 1.45 + rng() * 0.95,
            t: 0,
            col: rng() < 0.45 ? em.mid : em.edge,
          });
        }
      }
    }

    // 2. Pack Ground Beds
    for (let i = beds.length - 1; i >= 0; i--) {
      const b = beds[i];
      b.t += dt;
      if (b.t >= b.life) { beds.splice(i, 1); continue; }
    }
    for (let i = 0; i < beds.length; i++) {
      const b = beds[i];
      const u = b.t / b.life;
      const spread = clamp(b.t / Math.max(0.05, b.spreadTime), 0, 1);
      const fade = 1 - smooth(0.62, 1.0, u);
      const heat = b.heat * (1 - smooth(0.30, 0.96, u));
      const o4 = i * 4, o3 = i * 3;
      bedPosArr[o4]   = b.x; bedPosArr[o4 + 1] = b.y; bedPosArr[o4 + 2] = b.z; bedPosArr[o4 + 3] = b.r;
      bedShapeArr[o4] = b.halfLen; bedShapeArr[o4 + 1] = b.yaw; bedShapeArr[o4 + 2] = spread; bedShapeArr[o4 + 3] = fade;
      bedStyleArr[o4] = b.kind; bedStyleArr[o4 + 1] = heat; bedStyleArr[o4 + 2] = b.seed; bedStyleArr[o4 + 3] = 0;
      bedCoreArr[o3]  = b.core[0]; bedCoreArr[o3 + 1] = b.core[1]; bedCoreArr[o3 + 2] = b.core[2];
      bedMidArr[o3]   = b.mid[0];  bedMidArr[o3 + 1]  = b.mid[1];  bedMidArr[o3 + 2]  = b.mid[2];
      bedEdgeArr[o3]  = b.edge[0]; bedEdgeArr[o3 + 1] = b.edge[1]; bedEdgeArr[o3 + 2] = b.edge[2];
      bedBaseArr[o3]  = b.base[0]; bedBaseArr[o3 + 1] = b.base[1]; bedBaseArr[o3 + 2] = b.base[2];
    }
    bedGeo.instanceCount = beds.length;
    bedDarkMesh.visible = beds.length > 0;
    bedGlowMesh.visible = beds.length > 0;
    if (beds.length > 0) {
      bedGeo.attributes.iBed.needsUpdate = true;
      bedGeo.attributes.iBedShape.needsUpdate = true;
      bedGeo.attributes.iBedStyle.needsUpdate = true;
      bedGeo.attributes.iColCore.needsUpdate = true;
      bedGeo.attributes.iColMid.needsUpdate = true;
      bedGeo.attributes.iColEdge.needsUpdate = true;
      bedGeo.attributes.iColBase.needsUpdate = true;
    }

    // 3. Step & Pack Blackbody / Spirit Flame Tongues & Embers
    for (let i = flameParts.length - 1; i >= 0; i--) {
      const f = flameParts[i];
      f.t += dt;
      if (f.t >= f.life) { flameParts.splice(i, 1); continue; }
      const u = f.t / f.life;
      const heatNow = f.heat0 * Math.pow(Math.max(0, 1 - u), 0.78);
      computeCurl3(f.x, f.y, f.z, uTime.value, 0.55, curlTmp);
      const damp = Math.exp(-f.drag * dt);
      f.vx = f.vx * damp + curlTmp[0] * f.curl * dt;
      f.vz = f.vz * damp + curlTmp[2] * f.curl * dt;
      f.vy = f.vy * damp + (f.buoy * heatNow + curlTmp[1] * 0.65) * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;

      const grow = smooth(0, 0.14, u);
      const shrink = mix(1.0, 0.35, u * u);
      const alpha = smooth(0, 0.10, u) * Math.pow(Math.max(0, 1 - u), 1.15);
      const o4 = i * 4, o3 = i * 3;
      flPosArr[o4]  = f.x; flPosArr[o4 + 1] = f.y; flPosArr[o4 + 2] = f.z; flPosArr[o4 + 3] = f.w * grow * shrink;
      flVelArr[o4]  = f.vx; flVelArr[o4 + 1] = f.vy; flVelArr[o4 + 2] = f.vz; flVelArr[o4 + 3] = f.hScale;
      flStArr[o4]   = heatNow; flStArr[o4 + 1] = alpha; flStArr[o4 + 2] = f.tint; flStArr[o4 + 3] = f.seed;
      flCoreArr[o3] = f.core[0]; flCoreArr[o3 + 1] = f.core[1]; flCoreArr[o3 + 2] = f.core[2];
      flMidArr[o3]  = f.mid[0];  flMidArr[o3 + 1]  = f.mid[1];  flMidArr[o3 + 2]  = f.mid[2];
      flEdgeArr[o3] = f.edge[0]; flEdgeArr[o3 + 1] = f.edge[1]; flEdgeArr[o3 + 2] = f.edge[2];
    }
    flGeo.instanceCount = flameParts.length;
    flameMesh.visible = flameParts.length > 0;
    if (flameParts.length > 0) {
      flGeo.attributes.iPos.needsUpdate = true;
      flGeo.attributes.iVel.needsUpdate = true;
      flGeo.attributes.iState.needsUpdate = true;
      flGeo.attributes.iColCore.needsUpdate = true;
      flGeo.attributes.iColMid.needsUpdate = true;
      flGeo.attributes.iColEdge.needsUpdate = true;
    }

    // 4. Step & Pack 3D Curl-Noise Fluid Droplets & Streams
    for (let i = fluidParts.length - 1; i >= 0; i--) {
      const p = fluidParts[i];
      p.t += dt;
      if (p.t >= p.life) { fluidParts.splice(i, 1); continue; }
      const u = p.t / p.life;

      computeCurl3(p.x, p.y, p.z, uTime.value, p.curlScale, curlTmp);
      const drag = Math.exp(-2.2 * dt);
      p.vx = p.vx * drag + curlTmp[0] * p.curlStr * dt;
      p.vy = p.vy * drag + curlTmp[1] * (p.curlStr * 0.45) * dt - 6.8 * p.groundHug * dt;
      p.vz = p.vz * drag + curlTmp[2] * p.curlStr * dt;

      //Gentle vortex eddy around pool origin
      const rx = p.x - p.ox, rz = p.z - p.oz;
      const rLen = Math.hypot(rx, rz);
      if (rLen > 0.15 && !activeSuction) {
        p.vx += (-rz / rLen) * p.swirl * 1.45 * dt;
        p.vz += (rx / rLen) * p.swirl * 1.45 * dt;
      }

      // Optional live vacuum suction toward an implosion/charge core!
      if (activeSuction) {
        const sx = activeSuction.x - p.x;
        const sy = activeSuction.y - p.y;
        const sz = activeSuction.z - p.z;
        const sd = Math.hypot(sx, sy, sz);
        if (sd > 0.15 && sd < activeSuction.radius) {
          const pullF = activeSuction.pull / (0.8 + sd * 0.55);
          p.vx += (sx / sd) * pullF * dt - (sz / Math.max(0.3, Math.hypot(sx, sz))) * activeSuction.swirl * dt;
          p.vy += (sy / sd) * pullF * dt;
          p.vz += (sz / sd) * pullF * dt + (sx / Math.max(0.3, Math.hypot(sx, sz))) * activeSuction.swirl * dt;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const gy = heightAt(p.x, p.z) + 0.065;
      if (p.y < gy) {
        p.y = gy;
        p.vy = Math.abs(p.vy) * 0.22;
      }

      const grow = smooth(0, 0.09, u);
      const shrink = mix(1.0, 0.34, Math.pow(Math.max(1e-4, u), 0.85));
      const alpha = smooth(0, 0.08, u) * (1 - smooth(0.68, 1.0, u));
      const o4 = i * 4, o3 = i * 3;
      fdPosArr[o4]   = p.x; fdPosArr[o4 + 1] = p.y; fdPosArr[o4 + 2] = p.z; fdPosArr[o4 + 3] = p.size * grow * shrink;
      fdVelArr[o4]   = p.vx; fdVelArr[o4 + 1] = p.vy; fdVelArr[o4 + 2] = p.vz; fdVelArr[o4 + 3] = alpha;
      fdLookArr[o4]  = p.dens; fdLookArr[o4 + 1] = p.glow * (1 - 0.45 * u); fdLookArr[o4 + 2] = p.stretch; fdLookArr[o4 + 3] = 0;
      fdCoreArr[o3]  = p.core[0];  fdCoreArr[o3 + 1]  = p.core[1];  fdCoreArr[o3 + 2]  = p.core[2];
      fdMidArr[o3]   = p.mid[0];   fdMidArr[o3 + 1]   = p.mid[1];   fdMidArr[o3 + 2]   = p.mid[2];
      fdSprayArr[o3] = p.spray[0]; fdSprayArr[o3 + 1] = p.spray[1]; fdSprayArr[o3 + 2] = p.spray[2];
    }
    activeSuction = null;
    fdGeo.instanceCount = fluidParts.length;
    fluidMesh.visible = fluidParts.length > 0;
    if (fluidParts.length > 0) {
      fdGeo.attributes.iPos.needsUpdate = true;
      fdGeo.attributes.iVel.needsUpdate = true;
      fdGeo.attributes.iLook.needsUpdate = true;
      fdGeo.attributes.iColCore.needsUpdate = true;
      fdGeo.attributes.iColMid.needsUpdate = true;
      fdGeo.attributes.iColSpray.needsUpdate = true;
    }

    // 5. Step & Pack Skittering Plasma Micro-Arcs
    for (let i = microArcs.length - 1; i >= 0; i--) {
      const a = microArcs[i];
      a.t += dt;
      if (a.t >= a.life) { microArcs.splice(i, 1); continue; }
      const u = a.t / a.life;
      const gain = (1 - smooth(0.45, 1.0, u)) * 1.25;
      const o4 = i * 4, o3 = i * 3;
      arcAArr[o4]    = a.ax; arcAArr[o4 + 1] = a.ay; arcAArr[o4 + 2] = a.az; arcAArr[o4 + 3] = a.hw;
      arcBArr[o4]    = a.bx; arcBArr[o4 + 1] = a.by; arcBArr[o4 + 2] = a.bz; arcBArr[o4 + 3] = gain;
      arcMetaArr[o4] = a.seed; arcMetaArr[o4 + 1] = a.jitter; arcMetaArr[o4 + 2] = 0; arcMetaArr[o4 + 3] = 0;
      arcCoreArr[o3] = a.core[0]; arcCoreArr[o3 + 1] = a.core[1]; arcCoreArr[o3 + 2] = a.core[2];
      arcEdgeArr[o3] = a.edge[0]; arcEdgeArr[o3 + 1] = a.edge[1]; arcEdgeArr[o3 + 2] = a.edge[2];
    }
    arcGeo.instanceCount = microArcs.length;
    arcMesh.visible = microArcs.length > 0;
    if (microArcs.length > 0) {
      arcGeo.attributes.iA.needsUpdate = true;
      arcGeo.attributes.iB.needsUpdate = true;
      arcGeo.attributes.iMeta.needsUpdate = true;
      arcGeo.attributes.iCore.needsUpdate = true;
      arcGeo.attributes.iEdge.needsUpdate = true;
    }

    // 6. Step & Pack Rising Ionized Vapor Wisps
    for (let i = vapors.length - 1; i >= 0; i--) {
      const v = vapors[i];
      v.t += dt;
      if (v.t >= v.life) { vapors.splice(i, 1); continue; }
      const u = v.t / v.life;
      v.y += v.vy * dt;
      v.x += Math.sin(uTime.value * 1.4 + v.spin * 3.0) * 0.35 * dt;
      v.spin += v.spinV * dt;
      const sz = mix(v.size0, v.size1, u);
      const a = v.alpha * smooth(0, 0.16, u) * (1 - smooth(0.42, 1.0, u));
      const o4 = i * 4, o3 = i * 3;
      vpPosArr[o4] = v.x; vpPosArr[o4 + 1] = v.y; vpPosArr[o4 + 2] = v.z; vpPosArr[o4 + 3] = sz;
      vpStArr[o4]  = a; vpStArr[o4 + 1] = v.spin; vpStArr[o4 + 2] = 1.25 + 0.35 * u; vpStArr[o4 + 3] = v.glow * (1 - u);
      vpColArr[o3] = v.col[0]; vpColArr[o3 + 1] = v.col[1]; vpColArr[o3 + 2] = v.col[2];
    }
    vpGeo.instanceCount = vapors.length;
    vaporMesh.visible = vapors.length > 0;
    if (vapors.length > 0) {
      vpGeo.attributes.iPos.needsUpdate = true;
      vpGeo.attributes.iState.needsUpdate = true;
      vpGeo.attributes.iCol.needsUpdate = true;
    }
  }

  function clear() {
    beds.length = 0;
    emitters.length = 0;
    flameParts.length = 0;
    fluidParts.length = 0;
    microArcs.length = 0;
    vapors.length = 0;
    activeSuction = null;
    bedGeo.instanceCount = 0;
    flGeo.instanceCount = 0;
    fdGeo.instanceCount = 0;
    arcGeo.instanceCount = 0;
    vpGeo.instanceCount = 0;
    bedDarkMesh.visible = false;
    bedGlowMesh.visible = false;
    flameMesh.visible = false;
    fluidMesh.visible = false;
    arcMesh.visible = false;
    vaporMesh.visible = false;
  }

  function setFog({ colour, density } = {}) {
    if (colour) {
      if (colour.isVector3) fogVec.copy(colour);
      else fogVec.set(colour[0], colour[1], colour[2]);
    }
    if (density !== undefined) fogD.value = density;
  }

  function warm(renderer) {
    if (!renderer) return;
    renderer.initTexture(blackbodyTex);
    renderer.initTexture(vaporTex);
    const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 300);
    cam.position.set(0, 6, 20);
    cam.lookAt(0, 1, 0);
    const vis = [bedDarkMesh.visible, bedGlowMesh.visible, flameMesh.visible, fluidMesh.visible, arcMesh.visible, vaporMesh.visible];
    bedDarkMesh.visible = bedGlowMesh.visible = flameMesh.visible = fluidMesh.visible = arcMesh.visible = vaporMesh.visible = true;
    renderer.compile(object, cam);
    [bedDarkMesh.visible, bedGlowMesh.visible, flameMesh.visible, fluidMesh.visible, arcMesh.visible, vaporMesh.visible] = vis;
  }

  function recolor(pal = {}) {
    const cCore = pal.core ? toRgb3(pal.core) : null;
    const cMid  = pal.mid  ? toRgb3(pal.mid)  : null;
    const cEdge = pal.edge ? toRgb3(pal.edge) : null;
    const cSpray = pal.spray ? toRgb3(pal.spray) : cCore;
    const cBase = pal.base ? toRgb3(pal.base) : null;
    const tint = pal.tintMix;

    for (const b of beds) {
      if (cCore) b.core = cCore;
      if (cMid)  b.mid = cMid;
      if (cEdge) b.edge = cEdge;
      if (cBase) b.base = cBase;
    }
    for (const em of emitters) {
      if (cCore) em.core = cCore;
      if (cMid)  em.mid = cMid;
      if (cEdge) em.edge = cEdge;
      if (cSpray && em.spray) em.spray = cSpray;
      if (tint !== undefined && em.tint !== undefined) em.tint = tint;
    }
    for (const f of flameParts) {
      if (cCore) f.core = cCore;
      if (cMid)  f.mid = cMid;
      if (cEdge) f.edge = cEdge;
      if (tint !== undefined) f.tint = tint;
    }
    for (const p of fluidParts) {
      if (pal.fluidCore) p.core = toRgb3(pal.fluidCore);
      if (cEdge) p.mid = cEdge;
      if (cSpray) p.spray = cSpray;
    }
    for (const a of microArcs) {
      if (cCore) a.core = cCore;
      if (cEdge) a.edge = cEdge;
    }
    for (const v of vapors) {
      if (cEdge) v.col = cEdge;
    }
    update(0);
  }

  return {
    object,
    flames,
    fluid,
    plasma,
    suction,
    impulse,
    recolor,
    update,
    clear,
    setFog,
    warm,
    _blackbody: blackbodyTex,
  };
}
