/* ==========================================================================
   vfx-smoke-aftermath.js  —  Anime–Ghibli Hybrid Smoke After-Effects Kit (3 Dec 2026)
   Replaces generic rock explosions with lingering, sculpted painterly smoke
   rising seamlessly out of glowing ground fissures, blast craters, cleave
   trenches, and arcane/frost rifts:

     - Art Direction ("อนิเมะ–จิบลิไฮบริด เนียนนุ่มเป็นแผ่นลอนเดียวกัน ขอบพู่กันบางๆ รับแสงไฟ/เวท"):
       * Procedural 512×512 (2×2 tile) curl-warped painterly cloud sheet with
         Gaussian-smoothed 2D cumulus height normals + circular Voronoi bubble
         sakuga hole-dissolve field (zero angular/star cutouts)
       * Unified macro-volume lighting across back-to-front sorted billows so
         overlapping puffs shade into one creamy, cohesive Ghibli cumulus mass
       * Delicate brush-edge whisper accent + glowing fire/magic under-lighting
       * Soft feathered ground-contact skirt + fissure-hugging 3D painted veils
         + creeping floor blanket + curved wispy trails + HDR embers/motes

   Usage:
     const smokeAfter = createVfxSmokeAftermath({ heightAt, fog, seed })
     scene.add(smokeAfter.object)
     smokeAfter.fissureSmoke([x, y, z], { scale, duration, palette })
     smokeAfter.craterSmoke([x, y, z], { scale, duration, palette })
     smokeAfter.trenchSmoke([x, y, z], { yaw, length, scale, duration, palette })
     smokeAfter.riftVapor([x, y, z], { scale, duration, palette })
     smokeAfter.impactToAftermath([x, y, z], { scale, duration, palette })
     smokeAfter.setPalette('ember' | 'aqua' | 'emerald' | 'ink')
     smokeAfter.update(dt, camera)
     smokeAfter.warm(renderer)
     smokeAfter.clear()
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

// Palette RGB triplets calibrated for LinearSRGBColorSpace + Selective Bloom (threshold = 1.02)
// Smoke fills stay <= 0.94 so painted Ghibli clouds never wash out in bloom while ONLY cracks/embers > 1.05 glow.
export const SMOKE_AFTERMATH_PALETTES = {
  ember: {
    id: 'ember',
    label: '🔥 เพลิงถ่านไฟ',
    shadow:     [0.125, 0.118, 0.145],
    mid:        [0.310, 0.295, 0.335],
    lit:        [0.585, 0.562, 0.598],
    rim:        [0.805, 0.775, 0.790],
    ink:        [0.038, 0.032, 0.045],
    scorchBase: [0.055, 0.036, 0.030],
    underGlow:  [0.980, 0.450, 0.095],
    crackEdge:  [0.960, 0.280, 0.045],
    crackMid:   [1.260, 0.660, 0.140],
    crackCore:  [1.480, 0.960, 0.400],
    moteCol:    [1.480, 0.720, 0.180],
    sparkCore:  [1.860, 1.340, 0.620],
    sootCol:    [0.040, 0.034, 0.036],
  },
  warmAsh: {
    id: 'warmAsh',
    label: '🌫️ ควันอุ่นจิบลิ',
    shadow:     [0.240, 0.215, 0.205],
    mid:        [0.445, 0.405, 0.382],
    lit:        [0.685, 0.638, 0.602],
    rim:        [0.865, 0.822, 0.780],
    ink:        [0.125, 0.105, 0.098],
    scorchBase: [0.075, 0.056, 0.048],
    underGlow:  [0.960, 0.480, 0.140],
    crackEdge:  [0.960, 0.280, 0.045],
    crackMid:   [1.260, 0.660, 0.140],
    crackCore:  [1.480, 0.960, 0.400],
    moteCol:    [1.380, 0.720, 0.220],
    sparkCore:  [1.720, 1.280, 0.640],
    sootCol:    [0.180, 0.155, 0.142],
  },
  soot: {
    id: 'soot',
    label: '🖤 เขม่าดำภูเขาไฟ',
    shadow:     [0.020, 0.018, 0.025],
    mid:        [0.062, 0.058, 0.068],
    lit:        [0.145, 0.138, 0.146],
    rim:        [0.230, 0.218, 0.226],
    ink:        [0.014, 0.012, 0.018],
    scorchBase: [0.032, 0.022, 0.020],
    underGlow:  [1.040, 0.420, 0.080],
    crackEdge:  [0.960, 0.280, 0.045],
    crackMid:   [1.260, 0.660, 0.140],
    crackCore:  [1.480, 0.960, 0.400],
    moteCol:    [1.480, 0.720, 0.180],
    sparkCore:  [1.860, 1.340, 0.620],
    sootCol:    [0.026, 0.022, 0.026],
  },
  aqua: {
    id: 'aqua',
    label: '❄️ ไอเวทฟ้าวีวี่',
    shadow:     [0.215, 0.305, 0.435],
    mid:        [0.440, 0.600, 0.775],
    lit:        [0.735, 0.855, 0.938],
    rim:        [0.915, 0.960, 0.988],
    ink:        [0.048, 0.082, 0.142],
    scorchBase: [0.035, 0.042, 0.056],
    underGlow:  [0.260, 0.820, 0.990],
    crackEdge:  [0.180, 0.680, 0.980],
    crackMid:   [0.540, 1.120, 1.440],
    crackCore:  [0.920, 1.400, 1.560],
    moteCol:    [0.640, 1.280, 1.580],
    sparkCore:  [1.280, 1.720, 1.980],
    sootCol:    [0.420, 0.680, 0.920],
  },
  emerald: {
    id: 'emerald',
    label: '🌿 เพลิงมรกตงู',
    shadow:     [0.075, 0.142, 0.118],
    mid:        [0.195, 0.345, 0.265],
    lit:        [0.410, 0.590, 0.460],
    rim:        [0.660, 0.815, 0.665],
    ink:        [0.022, 0.048, 0.038],
    scorchBase: [0.028, 0.036, 0.032],
    underGlow:  [0.250, 0.930, 0.490],
    crackEdge:  [0.140, 0.780, 0.400],
    crackMid:   [0.480, 1.240, 0.650],
    crackCore:  [0.980, 1.480, 0.880],
    moteCol:    [0.680, 1.420, 0.620],
    sparkCore:  [1.340, 1.860, 1.040],
    sootCol:    [0.028, 0.062, 0.044],
  },
  ink: {
    id: 'ink',
    label: '🖤 หมึกอนิเมะ',
    shadow:     [0.155, 0.158, 0.178],
    mid:        [0.365, 0.370, 0.398],
    lit:        [0.665, 0.672, 0.702],
    rim:        [0.865, 0.870, 0.892],
    ink:        [0.028, 0.028, 0.038],
    scorchBase: [0.038, 0.038, 0.045],
    underGlow:  [0.880, 0.860, 0.820],
    crackEdge:  [0.740, 0.720, 0.680],
    crackMid:   [1.080, 1.060, 1.000],
    crackCore:  [1.340, 1.320, 1.260],
    moteCol:    [1.220, 1.200, 1.140],
    sparkCore:  [1.580, 1.560, 1.500],
    sootCol:    [0.024, 0.024, 0.032],
  },
};

function computeCurl3(x, y, z, t, scale, out) {
  const px = x * scale, py = y * scale, pz = z * scale;
  const t1 = t * 0.58, t2 = t * 0.42;
  const dx = Math.sin(py * 1.7 + t1) - Math.cos(pz * 1.5 - t2)
           + 0.45 * (Math.sin(py * 3.2 - t2 * 1.5) - Math.cos(pz * 3.0 + t1 * 1.3));
  const dy = Math.sin(pz * 1.6 + t2) - Math.cos(px * 1.8 + t1)
           + 0.45 * (Math.sin(pz * 3.1 + t1 * 1.4) - Math.cos(px * 3.3 - t2 * 1.5));
  const dz = Math.sin(px * 1.5 - t1) - Math.cos(py * 1.6 + t2)
           + 0.45 * (Math.sin(px * 3.0 + t2 * 1.5) - Math.cos(py * 3.1 - t1 * 1.4));
  out[0] = dx * 0.48;
  out[1] = dy * 0.48;
  out[2] = dz * 0.48;
  return out;
}

// ============================================================================
// Procedural 512x512 (2x2 Tiles) Anime–Ghibli Painterly Smoke Atlas
//   R: Dense painted cumulus core with soft feathery brush wisps at perimeter
//   G, B: Wide-smoothed 2D cumulus height-field normals (0.5 + gx, 0.5 + gy)
//   A: Smooth circular Voronoi bubble hole-dissolve field (never jagged petals!)
// ============================================================================
let sharedAtlasTex = null;
function getGhibliSmokeAtlas() {
  if (sharedAtlasTex) return sharedAtlasTex;
  const S = 256;
  const FULL = S * 2;
  const canvas = document.createElement('canvas');
  canvas.width = FULL;
  canvas.height = FULL;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(FULL, FULL);
  const densBuf = new Float32Array(S * S);

  const makeFbm = (seedVal) => {
    const r = mulberry32(seedVal);
    const G = 32;
    const g = new Float32Array(G * G);
    for (let i = 0; i < g.length; i++) g[i] = r();
    const at = (ix, iy) => g[((iy % G + G) % G) * G + ((ix % G + G) % G)];
    const n2 = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y);
      const fx = x - ix, fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      return (at(ix, iy) * (1 - ux) + at(ix + 1, iy) * ux) * (1 - uy)
           + (at(ix, iy + 1) * (1 - ux) + at(ix + 1, iy + 1) * ux) * uy;
    };
    return (x, y) => n2(x, y) * 0.56 + n2(x * 2.05 + 3.7, y * 2.05 + 1.9) * 0.29 + n2(x * 4.1 + 7.1, y * 4.1 + 5.3) * 0.15;
  };

  for (let tile = 0; tile < 4; tile++) {
    const tx = (tile % 2) * S;
    const ty = Math.floor(tile / 2) * S;
    const rng = mulberry32(91021 + tile * 1337);
    const fbm = makeFbm(4400 + tile * 719);

    // 6 overlapping lush curved cumulus strokes for rich organic silhouette
    const lobes = [];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + (rng() - 0.5) * 0.7;
      const dist = k === 0 ? 0.04 : 0.14 + rng() * 0.19;
      lobes.push({
        cx: Math.cos(a) * dist,
        cy: Math.sin(a) * dist - (k === 0 ? 0.04 : 0.02),
        rx: k === 0 ? 0.36 : 0.24 + rng() * 0.15,
        ry: k === 0 ? 0.31 : 0.20 + rng() * 0.14,
        rot: (rng() - 0.5) * 1.4,
      });
    }

    densBuf.fill(0);
    for (let y = 0; y < S; y++) {
      const v = ((y + 0.5) / S) * 2 - 1;
      for (let x = 0; x < S; x++) {
        const u = ((x + 0.5) / S) * 2 - 1;
        const outerRad = Math.hypot(u, v);
        if (outerRad >= 0.94) continue;
        const outerFeather = 1.0 - smooth(0.64, 0.93, outerRad);

        const w1x = fbm((u + 1.5) * 1.9, (v + 1.5) * 1.9) - 0.5;
        const w1y = fbm((u + 4.3) * 1.9, (v + 2.7) * 1.9) - 0.5;
        const wu = u + w1x * 0.22;
        const wv = v + w1y * 0.22;

        let lobeEnv = 0;
        for (let k = 0; k < lobes.length; k++) {
          const L = lobes[k];
          const cr = Math.cos(L.rot), sr = Math.sin(L.rot);
          const dx = wu - L.cx, dy = wv - L.cy;
          const lx = (dx * cr - dy * sr) / L.rx;
          const ly = (dx * sr + dy * cr) / L.ry;
          const d2 = lx * lx + ly * ly;
          if (d2 < 2.2) {
            const g = Math.exp(-d2 * 1.32);
            // Smooth polynomial smin-style union for creamy contiguous cumulus shape
            lobeEnv = Math.max(lobeEnv, g) + Math.min(lobeEnv, g) * 0.14;
          }
        }
        lobeEnv = clamp(lobeEnv, 0, 1);
        const f = fbm((wu + 2.0) * 2.2, (wv + 2.0) * 2.2);
        const ridge = smooth(0.18, 0.76, f * 0.45 + lobeEnv * 0.72);
        const d = clamp(lobeEnv * outerFeather * (0.55 + 0.62 * ridge), 0, 1);
        densBuf[y * S + x] = d;
      }
    }

    for (let y = 0; y < S; y++) {
      const v = ((y + 0.5) / S) * 2 - 1;
      for (let x = 0; x < S; x++) {
        const u = ((x + 0.5) / S) * 2 - 1;
        const d = densBuf[y * S + x];
        // Wide smooth central difference (4 px) so cumulus relief is silky painterly with zero grain
        const x0 = Math.max(0, x - 4), x1 = Math.min(S - 1, x + 4);
        const y0 = Math.max(0, y - 4), y1 = Math.min(S - 1, y + 4);
        const gx = (densBuf[y * S + x1] - densBuf[y * S + x0]) * 2.1;
        const gy = (densBuf[y0 * S + x] - densBuf[y1 * S + x]) * 2.1;

        // Broad curl-warped painterly dissolve field (soft organic erosion without small polka-dot rings)
        const hw1 = fbm((u + 2.4) * 1.35, (v + 2.4) * 1.35);
        const hw2 = fbm((u + 4.8) * 2.4 + (hw1 - 0.5) * 1.1, (v + 1.9) * 2.4 - (hw1 - 0.5) * 1.1);
        const holeVal = clamp((hw1 * 0.58 + hw2 * 0.42 - 0.14) / 0.72, 0, 1);

        const idx = ((ty + y) * FULL + (tx + x)) * 4;
        img.data[idx]     = Math.round(d * 255);
        img.data[idx + 1] = Math.round(clamp(0.5 + gx * 0.5, 0, 1) * 255);
        img.data[idx + 2] = Math.round(clamp(0.5 - gy * 0.5, 0, 1) * 255);
        img.data[idx + 3] = Math.round(holeVal * 255);
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  sharedAtlasTex = tex;
  return tex;
}

// ============================================================================
// 1. Organic Scorched Basin Bed (Multi-lobed puddle or cleave corridor)
// ============================================================================
const BASIN_VS = /* glsl */`
attribute vec4 iBed;      // xyz: world center, w: halfWidth / radius
attribute vec4 iBedShape; // x: halfLen (0=patch, >0=corridor), y: yaw, z: spread, w: fade
attribute vec4 iBedStyle; // x: seed, y: heat, z: 0, w: 0
varying vec2 vLocal;
varying vec3 vW;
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
  vec2 lp = vec2(position.x * 2.0 * hw, -position.y * 2.0 * hl);
  vec2 rotXZ = vec2(lp.x * cy + lp.y * sy, -lp.x * sy + lp.y * cy);
  vec3 wp = vec3(iBed.x + rotXZ.x, iBed.y + 0.024, iBed.z + rotXZ.y);
  vLocal = lp;
  vW = wp;
  vRad = iBed.w;
  vShape = iBedShape;
  vStyle = iBedStyle;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const BASIN_FS = /* glsl */`
${NOISE}
uniform float uT, uGlowPass, uFogD;
uniform vec3 uFog, uScorchBase, uCrackEdge, uCrackMid, uCrackCore;
varying vec2 vLocal;
varying vec3 vW;
varying vec4 vShape, vStyle;
varying float vRad, vDist;

float fbmBed(vec2 p) {
  return noise2(p) * 0.55 + noise2(p * 2.15 + 3.7) * 0.30 + noise2(p * 4.5 - 1.9) * 0.15;
}

void main() {
  float seed = vStyle.x * 19.3;
  float spread = vShape.z;
  float fade = vShape.w;
  float heat = vStyle.y;
  vec2 wp = vLocal / max(0.25, vRad);
  vec2 warp = vec2(
    fbmBed(wp * 1.45 + vec2(seed, uT * 0.05)) - 0.5,
    fbmBed(wp * 1.45 + vec2(-seed * 0.7, -uT * 0.04)) - 0.5
  );

  float distNorm;
  if (vShape.x > 0.05) {
    float hl = vShape.x;
    float alongProg = mix(-hl, hl, spread);
    float alongMask = smoothstep(-hl - 0.6, -hl + 0.8, vLocal.y)
                    * (1.0 - smoothstep(alongProg - 0.5, alongProg + 0.8, vLocal.y));
    if (alongMask <= 0.004) discard;
    float across = abs(vLocal.x + warp.x * vRad * 0.52) / max(0.2, vRad * (0.72 + 0.35 * fbmBed(vec2(vLocal.y * 0.45, seed))));
    distNorm = across / max(0.05, alongMask);
  } else {
    vec2 q = wp + warp * 0.52;
    float r = length(q);
    float ang = r > 1e-4 ? atan(q.y, q.x) : 0.0;
    float lobes = 0.72 + 0.19 * sin(ang * 5.0 + seed) + 0.13 * cos(ang * 8.0 - seed * 1.3);
    distNorm = r / max(0.26, lobes * max(0.08, spread));
  }

  if (distNorm >= 1.02) discard;
  float mask = 1.0 - smoothstep(0.32, 1.00, distNorm);

  if (uGlowPass < 0.5) {
    float detail = fbmBed(vW.xz * 1.15 + warp * 0.85);
    float a = mask * smoothstep(0.15, 0.78, detail + mask * 0.35) * fade * 0.74;
    if (a <= 0.006) discard;
    float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
    gl_FragColor = vec4(mix(uScorchBase, uFog, fogAmt), clamp(a, 0.0, 0.78));
    return;
  }

  float coal = fbmBed(vW.xz * 1.7 + warp * 0.7);
  float seamN = fbmBed(vW.xz * 2.9 - warp * 0.85 + vec2(seed * 0.4));
  float seam = (1.0 - smoothstep(0.0, 0.12, abs(seamN - 0.50))) * smoothstep(0.30, 0.75, coal);
  float flick = 0.86 + 0.14 * sin(uT * 9.0 + coal * 10.0 + seed);
  float glow = (smoothstep(0.46, 0.86, coal) * 0.50 + seam * 0.88) * mask * heat * flick;
  vec3 col = mix(uCrackEdge, uCrackMid, smoothstep(0.45, 0.78, coal + seam * 0.35));
  col = mix(col, uCrackCore, smoothstep(0.74, 0.95, coal + seam * 0.4) * clamp(heat, 0.0, 1.0));
  float val = glow * fade * exp(-vDist * uFogD * 0.45);
  if (val <= 0.004) discard;
  gl_FragColor = vec4(col * val, clamp(val, 0.0, 1.0));
}`;

// ============================================================================
// 2. Shared Mitered Ground Fissures + Crack-Hugging Smoke Veil Curtains
// ============================================================================
function buildFissureSegGeo() {
  const uSteps = 4;
  const pos = [];
  const idx = [];
  for (let i = 0; i <= uSteps; i++) {
    const u = i / uSteps;
    pos.push(-1, u, 0, 1, u, 0);
    if (i < uSteps) {
      const b = i * 2;
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

function buildCurtainSegGeo(uSteps = 4, vSteps = 7) {
  const pos = [];
  const idx = [];
  for (let iv = 0; iv <= vSteps; iv++) {
    const v = iv / vSteps;
    for (let iu = 0; iu <= uSteps; iu++) {
      pos.push(iu / uSteps, v, 0);
    }
  }
  const stride = uSteps + 1;
  for (let iv = 0; iv < vSteps; iv++) {
    for (let iu = 0; iu < uSteps; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

const FISSURE_VS = /* glsl */`
attribute vec4 iEndA;    // xyz: world start, w: halfWidth0
attribute vec4 iEndB;    // xyz: world end, w: halfWidth1
attribute vec4 iMiter;   // xy: miter0 XZ, zw: miter1 XZ
attribute vec4 iProf;    // x: uMeters0, y: uMeters1, z: veilH0, w: veilH1
attribute vec4 iTherm;   // x: heat0, y: heat1, z: fade, w: smokeOpacity
varying vec2 vFissUv;
varying float vHeat, vFade, vDist;

void main() {
  float side = position.x;
  float u = position.y;
  float heat = mix(iTherm.x, iTherm.y, u);
  if (iTherm.z <= 0.004 || max(iTherm.x, iTherm.y) <= 0.004) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 baseP = mix(iEndA.xyz, iEndB.xyz, u);
  vec2 mit = mix(iMiter.xy, iMiter.zw, u);
  float hw = mix(iEndA.w, iEndB.w, u) * 2.15;
  vec3 wp = vec3(baseP.x + mit.x * side * hw, baseP.y + 0.028, baseP.z + mit.y * side * hw);
  vFissUv = vec2(side, mix(iProf.x, iProf.y, u));
  vHeat = heat;
  vFade = iTherm.z;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const FISSURE_FS = /* glsl */`
${NOISE}
uniform float uT, uGlowPass, uFogD;
uniform vec3 uFog, uScorchBase, uCrackEdge, uCrackMid, uCrackCore;
varying vec2 vFissUv;
varying float vHeat, vFade, vDist;

void main() {
  float uM = vFissUv.y;
  float jag = (noise2(vec2(uM * 3.4, 2.1)) - 0.5) * 0.24
            + (noise2(vec2(uM * 8.6, 6.7)) - 0.5) * 0.12;
  float d = abs(vFissUv.x + jag);
  if (d >= 1.0) discard;
  float edgeSafe = 1.0 - smoothstep(0.55, 0.94, abs(vFissUv.x));

  float grain = noise2(vec2(uM * 4.5, vFissUv.x * 5.2 + 1.3)) * 0.65
              + noise2(vec2(uM * 10.5, vFissUv.x * 11.0 - 2.4)) * 0.35;

  if (uGlowPass < 0.5) {
    float tipFade = smoothstep(0.05, 0.34, vHeat);
    float charMask = (1.0 - smoothstep(0.14, 0.66, d + (0.5 - grain) * 0.22)) * edgeSafe * tipFade * vFade;
    float cleftDark = (1.0 - smoothstep(0.0, 0.34, d)) * edgeSafe * tipFade * 0.62 * vFade;
    float a = clamp(charMask * 0.66 + cleftDark, 0.0, 0.88);
    if (a <= 0.006) discard;
    float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
    gl_FragColor = vec4(mix(uScorchBase * 0.58, uFog, fogAmt), a);
    return;
  }

  float pulse = 0.88 + 0.12 * sin(uM * 2.8 - uT * 7.5);
  float glowTipFade = smoothstep(0.05, 0.34, vHeat);
  float seamWidth = 0.26 * clamp(vHeat, 0.52, 1.15);
  float tipQuiet = mix(0.0, 0.055, smoothstep(0.20, 0.55, vHeat));
  float coreSeam = (1.0 - smoothstep(seamWidth * 0.28, seamWidth, d + (0.48 - grain) * tipQuiet)) * edgeSafe;
  float rimGlow = exp(-max(0.0, d - seamWidth * 0.35) * 5.6) * edgeSafe * 0.44 * (0.65 + 0.35 * grain);
  float val = (coreSeam * 1.24 + rimGlow) * clamp(vHeat, 0.0, 1.18) * glowTipFade * pulse * vFade;
  if (val <= 0.005) discard;

  float t = clamp(0.18 + (coreSeam * 0.72 + rimGlow * 0.24) * clamp(vHeat, 0.25, 1.05), 0.08, 1.0);
  vec3 col = mix(uCrackEdge, uCrackMid, smoothstep(0.22, 0.64, t));
  col = mix(col, uCrackCore, smoothstep(0.68, 0.96, t));
  float atten = exp(-vDist * uFogD * 0.45);
  gl_FragColor = vec4(col * val * atten, clamp(val, 0.0, 1.0));
}`;

// Welded Crack-Hugging 3D Fissure-Smoke Veil (rounded, billow-soft root mist emerging directly from cracks)
const VEIL_VS = /* glsl */`
attribute vec4 iEndA;
attribute vec4 iEndB;
attribute vec4 iMiter;
attribute vec4 iProf;    // x: uM0, y: uM1, z: veilH0, w: veilH1
attribute vec4 iTherm;   // x: heat0, y: heat1, z: fade, w: smokeOpacity
uniform float uT;
varying vec2 vCurtUv;
varying vec3 vW, vN;
varying float vHeat, vFade, vSmokeOp, vDist;

void main() {
  float u = position.x;
  float v = position.y;
  float heat = mix(iTherm.x, iTherm.y, u);
  float h = mix(iProf.z, iProf.w, u);
  if (iTherm.z <= 0.004 || iTherm.w <= 0.004 || max(iProf.z, iProf.w) <= 0.02) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }

  float uM = mix(iProf.x, iProf.y, u);
  vec3 baseP = mix(iEndA.xyz, iEndB.xyz, u);
  vec2 mit = mix(iMiter.xy, iMiter.zw, u);
  float mLen = length(mit);
  vec2 mitN = mLen > 1e-4 ? mit / mLen : vec2(1.0, 0.0);

  float vBend = pow(max(1e-4, v), 1.15);
  float sway = sin(uM * 1.15 - uT * 1.9 + v * 2.2) * 0.68
             + cos(uM * 2.1 - uT * 2.8 - v * 1.5 + 1.1) * 0.32;
  float lat = sway * (0.14 + 0.22 * h) * vBend;

  vec3 camRight = vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]);
  float crLen = length(camRight);
  camRight = crLen > 1e-3 ? camRight / crLen : vec3(1.0, 0.0, 0.0);
  float crBillow = sin(uM * 1.8 - uT * 2.2 + v * 1.8) * 0.16 * sin(v * 3.14159265);

  vec3 wp = vec3(
    baseP.x + mitN.x * lat + camRight.x * crBillow,
    baseP.y + 0.015 + h * v,
    baseP.z + mitN.y * lat + camRight.z * crBillow
  );

  vCurtUv = vec2(uM, v);
  vW = wp;
  vN = normalize(vec3(mitN.x, 0.48, mitN.y));
  vHeat = heat;
  vFade = iTherm.z;
  vSmokeOp = iTherm.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const VEIL_FS = /* glsl */`
${NOISE}
uniform float uT, uFogD;
uniform vec3 uFog, uShadow, uMid, uLit, uRim, uInk, uUnderGlow, uCrackCore, uLightDir;
varying vec2 vCurtUv;
varying vec3 vW, vN;
varying float vHeat, vFade, vSmokeOp, vDist;

float fbmVeil(vec2 p) {
  return noise2(p) * 0.56 + noise2(p * 2.1 + 4.3) * 0.29 + noise2(p * 4.3 - 1.7) * 0.15;
}

void main() {
  float uM = vCurtUv.x;
  float v = vCurtUv.y;

  // Rounded billowing low wisps dissolving smoothly well before v=1 (ZERO spiky triangle tops!)
  vec2 flow = vec2(uM * 0.72 + sin(v * 2.8 - uT * 1.35) * 0.24, v * 1.35 - uT * 0.75);
  float wisp = fbmVeil(flow * 1.55) * 0.65 + fbmVeil(flow * 2.9 + vec2(3.7, -uT * 0.95)) * 0.35;

  float baseHold = smoothstep(0.0, 0.14, v);
  float topCeiling = 1.0 - smoothstep(0.54, 0.92, v);
  float heatSoft = smoothstep(0.08, 0.35, vHeat);
  float dens = smoothstep(0.24, 0.72, wisp + (1.0 - v) * 0.24) * topCeiling * baseHold * heatSoft;

  vec3 V = length(cameraPosition - vW) > 1e-4 ? normalize(cameraPosition - vW) : vec3(0.0, 0.0, 1.0);
  float ndv = abs(dot(normalize(vN), V));
  float angleSoft = pow(max(1e-4, ndv), 0.58);
  float a = clamp(dens * angleSoft * vSmokeOp * vFade * 0.74, 0.0, 0.72);
  if (a <= 0.008) discard;

  float ndotl = dot(normalize(vN * (dot(vN, V) >= 0.0 ? 1.0 : -1.0)), normalize(uLightDir)) * 0.5 + 0.5;
  float skyShade = clamp(ndotl * 0.65 + v * 0.35 + (wisp - 0.5) * 0.15, 0.0, 1.0);
  vec3 col = mix(uShadow, uMid, smoothstep(0.24, 0.44, skyShade));
  col = mix(col, uLit, smoothstep(0.50, 0.72, skyShade));
  col = mix(col, uRim, smoothstep(0.78, 0.94, skyShade) * 0.35);

  float crackProx = exp(-v * 4.2) * vHeat;
  float scatter = crackProx * (0.58 + 0.52 * (1.0 - dens * 0.5));
  vec3 fireTint = mix(uUnderGlow, uCrackCore, smoothstep(0.65, 1.35, scatter));
  col = mix(col, max(col, fireTint * 0.94), clamp(scatter * 0.78, 0.0, 0.88));

  float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
  col = mix(col, uFog, fogAmt * (1.0 - clamp(crackProx * 0.45, 0.0, 0.45)));
  gl_FragColor = vec4(clamp(col, 0.0, 0.96), a);
}`;

// ============================================================================
// 3. Ground-Skimming Creeping Mist Blanket (Flat horizontal curled discs)
// ============================================================================
const BLANKET_VS = /* glsl */`
attribute vec4 iPos;    // xyz: world pos, w: radius
attribute vec4 iMeta;   // x: lifeU, y: spin, z: heatGlow, w: alpha
attribute vec4 iMeta2;  // x: tile 0..3, y: seed, z: cx, w: cz
attribute vec2 iSlope;  // x: dh/dx, y: dh/dz local terrain slope
varying vec2 vUv, vLocal;
varying vec3 vW;
varying vec4 vMeta, vMeta2;
varying float vDist;

void main() {
  if (iMeta.w <= 0.004 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  float sp = iMeta.y, cs = cos(sp), ss = sin(sp);
  vec2 p = position.xy * iPos.w * 2.0;
  vec2 rp = vec2(p.x * cs - p.y * ss, p.x * ss + p.y * cs);
  float rNorm = clamp(length(position.xy) * 2.0, 0.0, 1.0);
  float lift = (0.5 + 0.5 * sin(rNorm * 3.0 - iMeta.x * 4.0 + iMeta2.y * 6.28)) * 0.06 * rNorm;
  float slopeY = rp.x * iSlope.x + rp.y * iSlope.y;
  vec3 wp = vec3(iPos.x + rp.x, iPos.y + lift + slopeY, iPos.z + rp.y);

  vW = wp;
  vLocal = position.xy * 2.0;
  vMeta = iMeta;
  vMeta2 = iMeta2;
  float k = floor(iMeta2.x + 0.5);
  vec2 tileUv = clamp(position.xy * 1.15 + 0.5, 0.02, 0.98);
  vUv = tileUv * 0.5 + vec2(mod(k, 2.0), 1.0 - floor(k / 2.0)) * 0.5;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const BLANKET_FS = /* glsl */`
${NOISE}
uniform sampler2D uAtlas;
uniform float uT, uFogD;
uniform vec3 uFog, uShadow, uMid, uLit, uInk, uUnderGlow, uCrackCore;
varying vec2 vUv, vLocal;
varying vec3 vW;
varying vec4 vMeta, vMeta2;
varying float vDist;

void main() {
  vec2 drift = vec2(
    noise2(vLocal * 1.5 + vec2(uT * 0.22, vMeta2.y * 4.1)) - 0.5,
    noise2(vLocal * 1.5 + vec2(-vMeta2.y * 3.2, -uT * 0.19)) - 0.5
  ) * 0.024;
  vec4 tex = texture2D(uAtlas, vUv + drift);
  float holeCut = smoothstep(vMeta.x * 0.65 - 0.16, vMeta.x * 0.65 + 0.14, tex.a);
  float radFade = 1.0 - smoothstep(0.45, 0.92, length(vLocal));
  float dens = tex.r * radFade * mix(1.0, holeCut, smoothstep(0.32, 0.88, vMeta.x));
  float a = clamp(dens * vMeta.w * 0.56, 0.0, 0.58);
  if (a <= 0.008) discard;

  vec2 nTex = tex.gb * 2.0 - 1.0;
  float shade = clamp(0.45 + 0.24 * nTex.y + 0.12 * nTex.x + 0.22 * dens, 0.0, 1.0);
  vec3 col = mix(uShadow, uMid, smoothstep(0.24, 0.44, shade));
  col = mix(col, uLit, smoothstep(0.52, 0.74, shade));

  float edgeInk = smoothstep(0.06, 0.22, dens) * (1.0 - smoothstep(0.22, 0.40, dens));
  col = mix(col, uInk, edgeInk * 0.18);

  float hearthDist = length(vW.xz - vMeta2.zw);
  float under = exp(-hearthDist * 0.34) * vMeta.z * (0.48 + 0.52 * (1.0 - dens * 0.5));
  col = mix(col, mix(uUnderGlow, uCrackCore * 0.85, clamp(under * 0.65, 0.0, 0.75)), clamp(under * 0.74, 0.0, 0.86));

  float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
  col = mix(col, uFog, fogAmt);
  gl_FragColor = vec4(clamp(col, 0.0, 0.95), a);
}`;

// ============================================================================
// 4. Unified Macro-Lit Painterly Cloud Billows (Depth-Sorted Back-to-Front!)
//    * Macro volume normal (68%) + smooth atlas height normal (32%)
//    * Creamy 3.5-step Ghibli painterly shading + subtle brush rim whisper
//    * Circular Voronoi sakuga hole-dissolve + true molten/magic under-glow
// ============================================================================
const BILLOW_VS = /* glsl */`
attribute vec4 iPos;     // xyz: world pos, w: radius
attribute vec4 iState;   // x: lifeU, y: fireGlow, z: spin, w: alpha
attribute vec4 iShape;   // x: tile 0..3, y: aspectX, z: groundY, w: seed
attribute vec4 iCluster; // xyz: parent plume anchor, w: macroGlowR
varying vec2 vLocal, vSpinCS, vTileOff;
varying vec3 vW;
varying vec4 vSt, vSh, vCl;
varying float vDist;

void main() {
  if (iState.w <= 0.004 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec4 mvCenter = viewMatrix * vec4(iPos.xyz, 1.0);
  vDist = length(mvCenter.xyz);

  float sp = iState.z, cs = cos(sp), ss = sin(sp);
  vSpinCS = vec2(cs, ss);
  vec2 offset = vec2(position.x * iShape.y, position.y) * iPos.w;
  mvCenter.xy += offset;

  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vW = iPos.xyz + camRight * offset.x + camUp * offset.y;

  vLocal = position.xy * 2.0;
  float tk = floor(iShape.x + 0.5);
  vTileOff = vec2(mod(tk, 2.0), 1.0 - floor(tk / 2.0)) * 0.5;
  vSt = iState;
  vSh = iShape;
  vCl = iCluster;
  gl_Position = projectionMatrix * mvCenter;
}`;

const BILLOW_FS = /* glsl */`
${NOISE}
uniform sampler2D uAtlas;
uniform float uT, uFogD;
uniform vec3 uFog, uShadow, uMid, uLit, uRim, uInk, uUnderGlow, uCrackCore, uLightDir;
varying vec2 vLocal, vSpinCS, vTileOff;
varying vec3 vW;
varying vec4 vSt, vSh, vCl;
varying float vDist;

void main() {
  float rad = length(vLocal);
  if (rad >= 0.98) discard;
  float radFeather = 1.0 - smoothstep(0.64, 0.96, rad);
  vec2 rLocal = vec2(vLocal.x * vSpinCS.x - vLocal.y * vSpinCS.y, vLocal.x * vSpinCS.y + vLocal.y * vSpinCS.x);
  vec2 tileUv = clamp(rLocal * 0.49 + 0.5, 0.03, 0.97);
  vec2 baseUv = tileUv * 0.5 + vTileOff;

  float seed = vSh.w * 11.7;
  vec2 drift = vec2(
    noise2(vLocal * 1.4 + vec2(uT * 0.22, seed)) - 0.5,
    noise2(vLocal * 1.4 + vec2(-seed * 0.8, uT * 0.19)) - 0.5
  ) * 0.022;
  vec4 tex = texture2D(uAtlas, baseUv + drift);

  // Broad smooth curl-eroded dissolve near older wisps without dark internal circles
  float lifeU = vSt.x;
  float dissolveThresh = smoothstep(0.42, 0.98, lifeU) * 0.80;
  float holeMask = 1.0;
  if (dissolveThresh > 0.02) {
    holeMask = smoothstep(dissolveThresh - 0.16, dissolveThresh + 0.18, tex.a);
  }

  float groundFeather = smoothstep(0.06, 0.68, vW.y - vSh.z);
  float distFade = smoothstep(0.7, 2.8, vDist);
  float dens = tex.r * radFeather * holeMask * groundFeather;
  float a = clamp(dens * vSt.w * distFade, 0.0, 0.91);
  if (a <= 0.008) discard;

  // Unified Macro-Volume Lighting: 68% plume-cluster normal + 32% smooth local billow relief
  vec2 nTex = tex.gb * 2.0 - 1.0;
  vec2 nRot = vec2(nTex.x * vSpinCS.x + nTex.y * vSpinCS.y, -nTex.x * vSpinCS.y + nTex.y * vSpinCS.x);
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 camFwd   = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vec3 nLocal3 = normalize(camRight * nRot.x + camUp * nRot.y + camFwd * 0.72);

  vec3 dCl = vec3(vW.x - vCl.x, (vW.y - (vCl.y + 0.38)) * 0.65, vW.z - vCl.z);
  float clLen = length(dCl);
  vec3 nMacro = clLen > 1e-3 ? dCl / clLen : vec3(0.0, 1.0, 0.0);
  vec3 N = normalize(mix(nLocal3, nMacro, 0.68));

  float ndotl = dot(N, normalize(uLightDir)) * 0.5 + 0.5;
  float heightLift = clamp((vW.y - vSh.z) * 0.085, 0.0, 0.22);
  float paintTone = clamp(ndotl * 0.80 + heightLift + (noise2(vW.xz * 0.85 + seed) - 0.5) * 0.06, 0.0, 1.0);

  // Creamy soft-feathered Ghibli painterly bands
  vec3 col = mix(uShadow, uMid, smoothstep(0.22, 0.40, paintTone));
  col = mix(col, uLit, smoothstep(0.45, 0.66, paintTone));
  col = mix(col, uRim, smoothstep(0.74, 0.92, paintTone) * 0.55);

  // Delicate hand-painted brush whisper on outer wisp perimeter only
  float outerWhisper = smoothstep(0.05, 0.18, tex.r) * (1.0 - smoothstep(0.18, 0.36, tex.r));
  float brushAccent = outerWhisper * 0.14;
  col = mix(col, uInk, brushAccent);

  // Warm molten / magic bounce light radiating from cracks underneath
  float fireRadius = max(1.4, vCl.w);
  float radialDist = length(vec2(vW.x - vCl.x, vW.z - vCl.z));
  float vertDist = max(0.0, vW.y - vSh.z);
  float proximity = exp(-radialDist / (fireRadius * 1.18)) * exp(-vertDist * 0.40);
  float bellyFacing = clamp(0.48 - N.y * 0.56, 0.16, 1.0);
  float subSurf = 0.45 + 0.55 * (1.0 - tex.r * 0.52);
  float under = clamp(proximity * bellyFacing * subSurf * vSt.y * 1.32, 0.0, 1.0);
  vec3 fireGlow = mix(uUnderGlow * 0.90, uCrackCore * 0.92, smoothstep(0.42, 0.95, under));
  col = mix(col, max(col, fireGlow), under * 0.84);

  float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
  col = mix(col, uFog, fogAmt * (1.0 - under * 0.42));
  gl_FragColor = vec4(clamp(col, 0.0, 0.96), a);
}`;

// ============================================================================
// 5. Soft Swirling Cloud-Curl Ribbons (Rounded wispy trails, ZERO sharp needles!)
// ============================================================================
function buildRibbonGeo(segCount = 10) {
  const pos = [];
  const idx = [];
  for (let i = 0; i <= segCount; i++) {
    const s = i / segCount;
    pos.push(-1, s, 0, 1, s, 0);
    if (i < segCount) {
      const b = i * 2;
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

const RIBBON_VS = /* glsl */`
attribute vec4 iRoot;  // xyz: root world pos, w: swirlR
attribute vec4 iShape; // x: width, y: height, z: phase, w: spin
attribute vec4 iMeta;  // x: lifeU, y: fireGlow, z: alpha, w: dirAngle
uniform float uT;
varying vec2 vUv;
varying float vHeat, vFade, vDist;

void main() {
  if (iMeta.z <= 0.004 || iShape.y <= 0.02) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  float side = position.x;
  float s = position.y;
  float u = iMeta.x;
  float reach = smoothstep(0.0, 0.25, u);
  float ss = s * mix(0.28, 1.0, reach);

  float th = iMeta.w + ss * iShape.w + sin(ss * 3.6 - uT * 1.7 + iShape.z) * 0.65;
  float r = iRoot.w * (0.45 + 0.95 * ss);
  vec3 center = iRoot.xyz + vec3(
    cos(th) * r + sin(ss * 2.8 - uT * 1.2 + iShape.z) * 0.28,
    ss * iShape.y,
    sin(th) * r + cos(ss * 2.6 - uT * 1.1 + iShape.z) * 0.28
  );

  vec3 toCam = length(cameraPosition - center) > 1e-4 ? normalize(cameraPosition - center) : vec3(0.0, 0.0, 1.0);
  vec3 tang = normalize(vec3(-sin(th) * 0.85, 0.72, cos(th) * 0.85));
  vec3 right = cross(toCam, tang);
  float rl = length(right);
  right = rl > 1e-4 ? right / rl : vec3(1.0, 0.0, 0.0);

  // Stay rounded rather than pinching down to a sharp geometric needle!
  float wBand = 0.65 + 0.35 * sin(s * 3.14159265);
  vec3 wp = center + right * (side * iShape.x * wBand);

  vUv = vec2(side * 0.5 + 0.5, s);
  vHeat = iMeta.y * exp(-s * 2.4);
  vFade = iMeta.z * (1.0 - smoothstep(0.55, 1.0, u));
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const RIBBON_FS = /* glsl */`
${NOISE}
uniform float uT, uFogD;
uniform vec3 uFog, uMid, uLit, uInk, uUnderGlow;
varying vec2 vUv;
varying float vHeat, vFade, vDist;

void main() {
  float across = abs(vUv.x * 2.0 - 1.0);
  float endSoft = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
  float body = pow(max(1e-4, smoothstep(1.0, 0.12, across)), 1.35);
  float n = noise2(vec2(vUv.y * 3.6 - uT * 1.05, vUv.x * 2.0));
  float a = body * endSoft * smoothstep(0.22, 0.72, n + 0.25) * vFade * 0.44;
  if (a <= 0.008) discard;

  vec3 col = mix(uMid, uLit, smoothstep(0.25, 0.78, vUv.y));
  col = mix(col, max(col, uUnderGlow * 0.92), clamp(vHeat * 0.72, 0.0, 0.82));

  float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
  col = mix(col, uFog, fogAmt);
  gl_FragColor = vec4(clamp(col, 0.0, 0.96), clamp(a, 0.0, 0.55));
}`;

// ============================================================================
// 6A. Tumbling 3D Charred Soot / Ash Flakes, Half-Burnt Cinders & Soot Wisps
//     (NormalBlending: 1 draw call; true 3D pitch/yaw/roll flutter in wind!)
// ============================================================================
const SOOT_VS = /* glsl */`
attribute vec4 iPos;  // xyz: world pos, w: size (m)
attribute vec4 iRot;  // x: pitch, y: yaw, z: roll, w: aspect
attribute vec4 iMeta; // x: alpha, y: emberHeat (0..1), z: seed, w: kind (0 flake, 1 chip, 2 micro-soot wisp)
varying vec2 vUv;
varying vec3 vN;
varying float vAlpha, vHeat, vSeed, vKind, vDist;

void main() {
  if (iMeta.x <= 0.004 || iPos.w <= 0.003) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec2 q = position.xy; // -0.5 .. +0.5
  vec4 mv;
  if (iMeta.w > 1.5) {
    // Kind 2: delicate dark charcoal soot wisp swirling around flame mouths (soft billboard)
    float cs = cos(iRot.z), sn = sin(iRot.z);
    vec2 rq = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs) * vec2(iPos.w * iRot.w, iPos.w);
    mv = viewMatrix * vec4(iPos.xyz, 1.0);
    mv.xy += rq;
    vN = vec3(0.0, 1.0, 0.0);
  } else {
    // Kind 0 & 1: true 3D tumbling papery ash/soot flake flipping freely in curl updrafts!
    vec3 lp = vec3(q.x * iPos.w * iRot.w, q.y * iPos.w, 0.0);
    float cz = cos(iRot.z), sz = sin(iRot.z);
    vec3 p1 = vec3(lp.x * cz - lp.y * sz, lp.x * sz + lp.y * cz, 0.0);
    float cx = cos(iRot.x), sx = sin(iRot.x);
    vec3 p2 = vec3(p1.x, p1.y * cx, p1.y * sx);
    float cy = cos(iRot.y), sy = sin(iRot.y);
    vec3 wp = iPos.xyz + vec3(p2.x * cy + p2.z * sy, p2.y, -p2.x * sy + p2.z * cy);

    // Flake normal after 3D rotation for subtle Ghibli sun glint as it tumbles
    vec3 n1 = vec3(0.0, -sx, cx);
    vN = normalize(vec3(n1.x * cy + n1.z * sy, n1.y, -n1.x * sy + n1.z * cy));
    mv = viewMatrix * vec4(wp, 1.0);
  }

  vUv = q * 2.0; // -1 .. +1
  vAlpha = iMeta.x;
  vHeat = iMeta.y;
  vSeed = iMeta.z;
  vKind = iMeta.w;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SOOT_FS = /* glsl */`
${NOISE}
uniform float uT, uFogD;
uniform vec3 uFog, uSootCol, uMid, uCrackEdge, uCrackMid, uCrackCore, uLightDir;
varying vec2 vUv;
varying vec3 vN;
varying float vAlpha, vHeat, vSeed, vKind, vDist;

void main() {
  float r = length(vUv);
  if (r >= 1.0) discard;

  if (vKind > 1.5) {
    // Delicate feathery dark soot wisp weaving softly through lower flames & smoke (never a round blot!)
    float n = noise2(vUv * 2.2 + vec2(vSeed * 13.7, -uT * 1.4)) * 0.58
            + noise2(vUv * 4.8 - vec2(uT * 1.1, vSeed * 7.3)) * 0.42;
    float edge = (1.0 - smoothstep(0.18, 0.94, r)) * smoothstep(0.38, 0.82, n + 0.08);
    float a = edge * vAlpha * 0.34;
    if (a <= 0.005) discard;
    vec3 col = mix(uSootCol, uCrackEdge * 0.55, clamp(vHeat * 0.45 * (1.0 - r), 0.0, 0.50));
    float fg = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
    gl_FragColor = vec4(mix(col, uFog, fg), a);
    return;
  }

  // Organic torn papery ash / charred soot / frost-crystal flake silhouette (NEVER a circle or square!)
  float ang = r > 1e-4 ? atan(vUv.y, vUv.x) : 0.0;
  float ph = vSeed * 19.7;
  float shape = 0.68
    + 0.17 * cos(ang * 3.0 + ph)
    + 0.11 * sin(ang * 5.0 - ph * 1.4)
    + (vKind > 0.5 ? 0.08 * cos(ang * 7.0 + ph * 2.1) : 0.05 * sin(ang * 4.0 + ph * 0.8));
  float dEdge = r / max(0.32, shape);
  float mask = 1.0 - smoothstep(0.76, 1.0, dEdge);
  if (mask <= 0.01) discard;

  // Painterly matte soot flake shading + glancing sun highlight when tumbling face-on
  float ndl = abs(dot(normalize(vN), normalize(uLightDir)));
  float sheen = smoothstep(0.50, 0.92, ndl) * 0.28;
  vec3 baseCol = mix(uSootCol, mix(uSootCol * 1.55, uMid * 0.52, 0.38), sheen);

  // Half-burnt glowing ember edge on freshly lifted hot cinders (cools into dark soot as it climbs!)
  float emberSide = smoothstep(0.05, 0.85, vUv.x * cos(ph) + vUv.y * sin(ph) + 0.22);
  float rimBand = smoothstep(0.42, 0.92, dEdge) * emberSide * vHeat;
  float flick = 0.82 + 0.18 * sin(uT * 14.0 + vSeed * 37.0);
  vec3 hotRim = mix(uCrackEdge, uCrackMid * 1.22, smoothstep(0.35, 0.85, vHeat));
  vec3 col = mix(baseCol, hotRim * flick, clamp(rimBand * 1.15, 0.0, 0.95));

  float fg = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
  col = mix(col, uFog, fg * (1.0 - clamp(rimBand * 0.6, 0.0, 0.6)));
  gl_FragColor = vec4(col, clamp(mask * vAlpha, 0.0, 0.94));
}`;

// ============================================================================
// 6B. Multi-Tier Micro-Sparks & Fine Twinkling Ember Dust (AdditiveBlending)
//     kind 0: velocity-stretched crisp streaking micro-sparks (Niagara style)
//     kind 1: ultra-fine drifting ember pinpoints & shimmering dust motes
// ============================================================================
const MOTE_VS = /* glsl */`
attribute vec4 iPos;  // xyz: world pos, w: width/size (m)
attribute vec4 iVel;  // xyz: velocity,  w: stretchGain
attribute vec4 iMeta; // x: alpha, y: seed, z: kind (0 spark streak, 1 fine ember dust), w: heat
varying vec2 vUv;
varying float vAlpha, vSeed, vKind, vHeat, vDist;

void main() {
  if (iMeta.x <= 0.004 || iPos.w <= 0.002) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec4 mv = viewMatrix * vec4(iPos.xyz, 1.0);
  vDist = length(mv.xyz);
  vec2 q = position.xy; // -0.5 .. +0.5

  if (iMeta.z < 0.5) {
    // Kind 0: Velocity-aligned razor micro-spark streak!
    vec3 vv = (viewMatrix * vec4(iVel.xyz, 0.0)).xyz;
    float sp = length(vv.xy);
    vec2 upDir = sp > 0.04 ? vv.xy / sp : vec2(0.0, 1.0);
    vec2 sideDir = vec2(upDir.y, -upDir.x);
    float stretch = clamp(2.0 + sp * 0.52 * iVel.w, 1.8, 7.6);
    mv.xy += sideDir * (q.x * iPos.w) + upDir * (q.y * iPos.w * stretch);
  } else {
    // Kind 1: Ultra-fine floating ember pinpoint / shimmering magic dust
    mv.xy += q * iPos.w;
  }

  vUv = q * 2.0; // -1 .. +1
  vAlpha = iMeta.x;
  vSeed = iMeta.y;
  vKind = iMeta.z;
  vHeat = iMeta.w;
  gl_Position = projectionMatrix * mv;
}`;

const MOTE_FS = /* glsl */`
uniform float uT, uFogD;
uniform vec3 uMoteCol, uSparkCore, uCrackEdge;
varying vec2 vUv;
varying float vAlpha, vSeed, vKind, vHeat, vDist;

void main() {
  float atten = exp(-vDist * uFogD * 0.45);

  if (vKind < 0.5) {
    // Razor-sharp streaking spark: incandescent head at vUv.y > 0, fiery tapering tail behind
    float xDist = abs(vUv.x) / max(0.18, 1.0 - max(0.0, -vUv.y) * 0.72);
    if (xDist >= 1.0 || abs(vUv.y) >= 1.0) discard;
    float head = exp(-((vUv.y - 0.34) * (vUv.y - 0.34) * 5.0 + xDist * xDist * 7.0));
    float body = (1.0 - smoothstep(0.10, 1.0, xDist)) * smoothstep(-1.0, 0.35, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
    float flick = 0.78 + 0.22 * sin(uT * 24.0 + vSeed * 53.0);
    float val = (head * 1.65 + body * 0.96) * vAlpha * flick * atten;
    if (val <= 0.005) discard;
    vec3 col = mix(uCrackEdge, uMoteCol, smoothstep(0.05, 0.52, body));
    col = mix(col, uSparkCore, clamp(head * 1.22, 0.0, 1.0));
    gl_FragColor = vec4(col * val, clamp(val, 0.0, 1.0));
    return;
  }

  // Ultra-fine twinkling ember / shimmering magic dust pinpoint
  float d2 = dot(vUv, vUv);
  if (d2 >= 1.0) discard;
  float core = exp(-d2 * 10.5);
  float halo = exp(-d2 * 3.2) * 0.46;
  float tw = 0.5 + 0.5 * sin(uT * (9.0 + vSeed * 8.0) + vSeed * 47.0);
  float flick = 0.48 + 0.52 * (tw * tw);
  float val = (core * 1.55 + halo) * vAlpha * flick * atten;
  if (val <= 0.005) discard;
  vec3 col = mix(uMoteCol, uSparkCore, clamp(core * 0.98 * vHeat, 0.0, 1.0));
  gl_FragColor = vec4(col * val, clamp(val, 0.0, 1.0));
}`;

export function createVfxSmokeAftermath({
  heightAt = () => 0,
  groundVisible = true,
  fog = { colour: 0x161922, density: 0.008 },
  seed = 20261205,
  maxBillows = 180,
  maxFissures = 72,
  maxRibbons = 28,
  maxSoot = 260,
  maxMotes = 260,
} = {}) {
  const rng = mulberry32(seed);
  const rand = (a, b) => a + (b - a) * rng();

  const object = new THREE.Group();
  object.name = 'vfx-smoke-aftermath';

  let pal = SMOKE_AFTERMATH_PALETTES.ember;
  const lightDir = new THREE.Vector3(0.52, 0.78, 0.36).normalize();
  const atlasTex = getGhibliSmokeAtlas();

  const uT = { value: 0 };
  const uFogD = { value: fog?.density ?? 0.008 };
  const fogCol = new THREE.Color(fog?.colour ?? 0x161922);
  const uFog = { value: new THREE.Vector3(fogCol.r, fogCol.g, fogCol.b) };
  const uShadow = { value: new THREE.Vector3(...pal.shadow) };
  const uMid = { value: new THREE.Vector3(...pal.mid) };
  const uLit = { value: new THREE.Vector3(...pal.lit) };
  const uRim = { value: new THREE.Vector3(...pal.rim) };
  const uInk = { value: new THREE.Vector3(...pal.ink) };
  const uScorchBase = { value: new THREE.Vector3(...pal.scorchBase) };
  const uUnderGlow = { value: new THREE.Vector3(...pal.underGlow) };
  const uCrackEdge = { value: new THREE.Vector3(...pal.crackEdge) };
  const uCrackMid = { value: new THREE.Vector3(...pal.crackMid) };
  const uCrackCore = { value: new THREE.Vector3(...pal.crackCore) };
  const uMoteCol = { value: new THREE.Vector3(...pal.moteCol) };
  const uSparkCore = { value: new THREE.Vector3(...pal.sparkCore) };
  const uSootCol = { value: new THREE.Vector3(...pal.sootCol) };
  const uLightDir = { value: lightDir.clone() };

  // ---- Layer 1: Organic Scorched Basins
  const MAX_BASINS = 8;
  const basQuad = new THREE.PlaneGeometry(1, 1);
  const basGeo = new THREE.InstancedBufferGeometry();
  basGeo.index = basQuad.index;
  basGeo.setAttribute('position', basQuad.attributes.position);
  const bBedArr = new Float32Array(MAX_BASINS * 4);
  const bShapeArr = new Float32Array(MAX_BASINS * 4);
  const bStyleArr = new Float32Array(MAX_BASINS * 4);
  const attrBBed = new THREE.InstancedBufferAttribute(bBedArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrBShape = new THREE.InstancedBufferAttribute(bShapeArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrBStyle = new THREE.InstancedBufferAttribute(bStyleArr, 4).setUsage(THREE.DynamicDrawUsage);
  basGeo.setAttribute('iBed', attrBBed);
  basGeo.setAttribute('iBedShape', attrBShape);
  basGeo.setAttribute('iBedStyle', attrBStyle);
  basGeo.instanceCount = 0;

  const basinDarkMesh = new THREE.Mesh(
    basGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT, uGlowPass: { value: 0 }, uFog, uFogD, uScorchBase, uCrackEdge, uCrackMid, uCrackCore },
      vertexShader: BASIN_VS,
      fragmentShader: BASIN_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    }),
  );
  basinDarkMesh.frustumCulled = false;
  basinDarkMesh.renderOrder = 0;
  basinDarkMesh.visible = false;

  const basinGlowMesh = new THREE.Mesh(
    basGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT, uGlowPass: { value: 1 }, uFog, uFogD, uScorchBase, uCrackEdge, uCrackMid, uCrackCore },
      vertexShader: BASIN_VS,
      fragmentShader: BASIN_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    }),
  );
  basinGlowMesh.frustumCulled = false;
  basinGlowMesh.renderOrder = 1;
  basinGlowMesh.visible = false;
  object.add(basinDarkMesh, basinGlowMesh);

  // ---- Layer 2 & 3: Shared Mitered Fissures + Crack-Hugging Smoke Veils
  const MAX_FISS_SEGS = maxFissures * 6;
  const fisBase = buildFissureSegGeo();
  const fisGeo = new THREE.InstancedBufferGeometry();
  fisGeo.index = fisBase.index;
  fisGeo.setAttribute('position', fisBase.attributes.position);

  const veilBase = buildCurtainSegGeo(4, 7);
  const veilGeo = new THREE.InstancedBufferGeometry();
  veilGeo.index = veilBase.index;
  veilGeo.setAttribute('position', veilBase.attributes.position);

  const fsEndAArr = new Float32Array(MAX_FISS_SEGS * 4);
  const fsEndBArr = new Float32Array(MAX_FISS_SEGS * 4);
  const fsMitArr  = new Float32Array(MAX_FISS_SEGS * 4);
  const fsProfArr = new Float32Array(MAX_FISS_SEGS * 4);
  const fsThrmArr = new Float32Array(MAX_FISS_SEGS * 4);

  const attrFsA = new THREE.InstancedBufferAttribute(fsEndAArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrFsB = new THREE.InstancedBufferAttribute(fsEndBArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrFsM = new THREE.InstancedBufferAttribute(fsMitArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrFsP = new THREE.InstancedBufferAttribute(fsProfArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrFsT = new THREE.InstancedBufferAttribute(fsThrmArr, 4).setUsage(THREE.DynamicDrawUsage);

  for (const g of [fisGeo, veilGeo]) {
    g.setAttribute('iEndA', attrFsA);
    g.setAttribute('iEndB', attrFsB);
    g.setAttribute('iMiter', attrFsM);
    g.setAttribute('iProf', attrFsP);
    g.setAttribute('iTherm', attrFsT);
  }
  fisGeo.instanceCount = 0;
  veilGeo.instanceCount = 0;

  const fissureDarkMesh = new THREE.Mesh(
    fisGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT, uGlowPass: { value: 0 }, uFog, uFogD, uScorchBase, uCrackEdge, uCrackMid, uCrackCore },
      vertexShader: FISSURE_VS,
      fragmentShader: FISSURE_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    }),
  );
  fissureDarkMesh.frustumCulled = false;
  fissureDarkMesh.renderOrder = 2;
  fissureDarkMesh.visible = false;

  const fissureGlowMesh = new THREE.Mesh(
    fisGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT, uGlowPass: { value: 1 }, uFog, uFogD, uScorchBase, uCrackEdge, uCrackMid, uCrackCore },
      vertexShader: FISSURE_VS,
      fragmentShader: FISSURE_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    }),
  );
  fissureGlowMesh.frustumCulled = false;
  fissureGlowMesh.renderOrder = 3;
  fissureGlowMesh.visible = false;

  const veilMesh = new THREE.Mesh(
    veilGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT, uFog, uFogD, uShadow, uMid, uLit, uRim, uInk, uUnderGlow, uCrackCore, uLightDir },
      vertexShader: VEIL_VS,
      fragmentShader: VEIL_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    }),
  );
  veilMesh.frustumCulled = false;
  veilMesh.renderOrder = 5;
  veilMesh.visible = false;
  object.add(fissureDarkMesh, fissureGlowMesh, veilMesh);

  // ---- Layer 4: Ground-Skimming Creeping Mist Blanket
  const MAX_BLANKETS = 48;
  const blQuad = new THREE.PlaneGeometry(1, 1);
  const blGeo = new THREE.InstancedBufferGeometry();
  blGeo.index = blQuad.index;
  blGeo.setAttribute('position', blQuad.attributes.position);
  const blPosArr = new Float32Array(MAX_BLANKETS * 4);
  const blMetaArr = new Float32Array(MAX_BLANKETS * 4);
  const blMeta2Arr = new Float32Array(MAX_BLANKETS * 4);
  const blSlopeArr = new Float32Array(MAX_BLANKETS * 2);
  const attrBlPos = new THREE.InstancedBufferAttribute(blPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrBlMeta = new THREE.InstancedBufferAttribute(blMetaArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrBlMeta2 = new THREE.InstancedBufferAttribute(blMeta2Arr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrBlSlope = new THREE.InstancedBufferAttribute(blSlopeArr, 2).setUsage(THREE.DynamicDrawUsage);
  blGeo.setAttribute('iPos', attrBlPos);
  blGeo.setAttribute('iMeta', attrBlMeta);
  blGeo.setAttribute('iMeta2', attrBlMeta2);
  blGeo.setAttribute('iSlope', attrBlSlope);
  blGeo.instanceCount = 0;

  const blanketMesh = new THREE.Mesh(
    blGeo,
    new THREE.ShaderMaterial({
      uniforms: { uAtlas: { value: atlasTex }, uT, uFog, uFogD, uShadow, uMid, uLit, uInk, uUnderGlow, uCrackCore },
      vertexShader: BLANKET_VS,
      fragmentShader: BLANKET_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    }),
  );
  blanketMesh.frustumCulled = false;
  blanketMesh.renderOrder = 4;
  blanketMesh.visible = false;
  object.add(blanketMesh);

  // ---- Layer 5: Unified Depth-Sorted Painterly Cloud Billows
  const bwQuad = new THREE.PlaneGeometry(1, 1);
  const bwGeo = new THREE.InstancedBufferGeometry();
  bwGeo.index = bwQuad.index;
  bwGeo.setAttribute('position', bwQuad.attributes.position);
  const bwPosArr = new Float32Array(maxBillows * 4);
  const bwStArr = new Float32Array(maxBillows * 4);
  const bwShArr = new Float32Array(maxBillows * 4);
  const bwClArr = new Float32Array(maxBillows * 4);
  const attrBwPos = new THREE.InstancedBufferAttribute(bwPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrBwSt = new THREE.InstancedBufferAttribute(bwStArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrBwSh = new THREE.InstancedBufferAttribute(bwShArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrBwCl = new THREE.InstancedBufferAttribute(bwClArr, 4).setUsage(THREE.DynamicDrawUsage);
  bwGeo.setAttribute('iPos', attrBwPos);
  bwGeo.setAttribute('iState', attrBwSt);
  bwGeo.setAttribute('iShape', attrBwSh);
  bwGeo.setAttribute('iCluster', attrBwCl);
  bwGeo.instanceCount = 0;

  const billowMesh = new THREE.Mesh(
    bwGeo,
    new THREE.ShaderMaterial({
      uniforms: { uAtlas: { value: atlasTex }, uT, uFog, uFogD, uShadow, uMid, uLit, uRim, uInk, uUnderGlow, uCrackCore, uLightDir },
      vertexShader: BILLOW_VS,
      fragmentShader: BILLOW_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    }),
  );
  billowMesh.frustumCulled = false;
  billowMesh.renderOrder = 6;
  billowMesh.visible = false;
  object.add(billowMesh);

  // ---- Layer 6: Soft Swirling Ribbons + Buoyant HDR Embers/Motes
  const ribBase = buildRibbonGeo(10);
  const ribGeo = new THREE.InstancedBufferGeometry();
  ribGeo.index = ribBase.index;
  ribGeo.setAttribute('position', ribBase.attributes.position);
  const rbRootArr = new Float32Array(maxRibbons * 4);
  const rbShArr = new Float32Array(maxRibbons * 4);
  const rbMetaArr = new Float32Array(maxRibbons * 4);
  const attrRbRoot = new THREE.InstancedBufferAttribute(rbRootArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrRbSh = new THREE.InstancedBufferAttribute(rbShArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrRbMeta = new THREE.InstancedBufferAttribute(rbMetaArr, 4).setUsage(THREE.DynamicDrawUsage);
  ribGeo.setAttribute('iRoot', attrRbRoot);
  ribGeo.setAttribute('iShape', attrRbSh);
  ribGeo.setAttribute('iMeta', attrRbMeta);
  ribGeo.instanceCount = 0;

  const ribbonMesh = new THREE.Mesh(
    ribGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT, uFog, uFogD, uMid, uLit, uInk, uUnderGlow },
      vertexShader: RIBBON_VS,
      fragmentShader: RIBBON_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    }),
  );
  ribbonMesh.frustumCulled = false;
  ribbonMesh.renderOrder = 7;
  ribbonMesh.visible = false;

  // ---- Layer 6A: Tumbling 3D Charred Soot / Ash Flakes, Half-Burnt Cinders & Soot Wisps
  const sootQuad = new THREE.PlaneGeometry(1, 1);
  const sootGeo = new THREE.InstancedBufferGeometry();
  sootGeo.index = sootQuad.index;
  sootGeo.setAttribute('position', sootQuad.attributes.position);
  const stPosArr  = new Float32Array(maxSoot * 4);
  const stRotArr  = new Float32Array(maxSoot * 4);
  const stMetaArr = new Float32Array(maxSoot * 4);
  const attrStPos  = new THREE.InstancedBufferAttribute(stPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrStRot  = new THREE.InstancedBufferAttribute(stRotArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrStMeta = new THREE.InstancedBufferAttribute(stMetaArr, 4).setUsage(THREE.DynamicDrawUsage);
  sootGeo.setAttribute('iPos', attrStPos);
  sootGeo.setAttribute('iRot', attrStRot);
  sootGeo.setAttribute('iMeta', attrStMeta);
  sootGeo.instanceCount = 0;

  const sootMesh = new THREE.Mesh(
    sootGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT, uFog, uFogD, uSootCol, uMid, uCrackEdge, uCrackMid, uCrackCore, uLightDir },
      vertexShader: SOOT_VS,
      fragmentShader: SOOT_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    }),
  );
  sootMesh.frustumCulled = false;
  sootMesh.renderOrder = 8;
  sootMesh.visible = false;

  // ---- Layer 6B: Velocity-Stretched Micro-Sparks & Fine Twinkling Ember Dust
  const mtQuad = new THREE.PlaneGeometry(1, 1);
  const mtGeo = new THREE.InstancedBufferGeometry();
  mtGeo.index = mtQuad.index;
  mtGeo.setAttribute('position', mtQuad.attributes.position);
  const mtPosArr  = new Float32Array(maxMotes * 4);
  const mtVelArr  = new Float32Array(maxMotes * 4);
  const mtMetaArr = new Float32Array(maxMotes * 4);
  const attrMtPos  = new THREE.InstancedBufferAttribute(mtPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrMtVel  = new THREE.InstancedBufferAttribute(mtVelArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrMtMeta = new THREE.InstancedBufferAttribute(mtMetaArr, 4).setUsage(THREE.DynamicDrawUsage);
  mtGeo.setAttribute('iPos', attrMtPos);
  mtGeo.setAttribute('iVel', attrMtVel);
  mtGeo.setAttribute('iMeta', attrMtMeta);
  mtGeo.instanceCount = 0;

  const moteMesh = new THREE.Mesh(
    mtGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT, uFogD, uMoteCol, uSparkCore, uCrackEdge },
      vertexShader: MOTE_VS,
      fragmentShader: MOTE_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  moteMesh.frustumCulled = false;
  moteMesh.renderOrder = 9;
  moteMesh.visible = false;
  object.add(ribbonMesh, sootMesh, moteMesh);

  // ---- Simulation Arrays
  const basins = [];
  const fissureNets = [];
  const blankets = [];
  const billows = [];
  const ribbons = [];
  const sootFlakes = [];
  const motes = [];
  const emitters = [];
  const curlTmp = [0, 0, 0];

  function extractOrigin(origin) {
    if (!origin) return [0, heightAt(0, 0), 0];
    if (Array.isArray(origin)) {
      return [origin[0], Number.isFinite(origin[1]) ? origin[1] : heightAt(origin[0], origin[2]), origin[2]];
    }
    const x = origin.x || 0, z = origin.z || 0;
    return [x, Number.isFinite(origin.y) ? origin.y : heightAt(x, z), z];
  }

  function appendPolylineSegments(pts, uStart, outSegs) {
    const n = pts.length;
    if (n < 2) return;
    const nxArr = new Float32Array(n - 1);
    const nzArr = new Float32Array(n - 1);
    const lenArr = new Float32Array(n - 1);
    for (let i = 0; i < n - 1; i++) {
      const dx = pts[i + 1].x - pts[i].x;
      const dz = pts[i + 1].z - pts[i].z;
      const l = Math.hypot(dx, dz) || 1e-4;
      lenArr[i] = l;
      nxArr[i] = -dz / l;
      nzArr[i] = dx / l;
    }
    const mxArr = new Float32Array(n);
    const mzArr = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (i === 0) {
        mxArr[i] = nxArr[0]; mzArr[i] = nzArr[0];
      } else if (i === n - 1) {
        mxArr[i] = nxArr[n - 2]; mzArr[i] = nzArr[n - 2];
      } else {
        let sx = nxArr[i - 1] + nxArr[i];
        let sz = nzArr[i - 1] + nzArr[i];
        const sl = Math.hypot(sx, sz);
        if (sl < 1e-3) {
          mxArr[i] = nxArr[i]; mzArr[i] = nzArr[i];
        } else {
          sx /= sl; sz /= sl;
          const dot = Math.max(0.48, sx * nxArr[i] + sz * nzArr[i]);
          const scale = Math.min(2.05, 1 / dot);
          mxArr[i] = sx * scale;
          mzArr[i] = sz * scale;
        }
      }
    }
    let uCur = uStart;
    for (let i = 0; i < n - 1; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const uNext = uCur + lenArr[i];
      outSegs.push({
        ax: p0.x, ay: heightAt(p0.x, p0.z), az: p0.z, w0: p0.w,
        bx: p1.x, by: heightAt(p1.x, p1.z), bz: p1.z, w1: p1.w,
        mx0: mxArr[i], mz0: mzArr[i],
        mx1: mxArr[i + 1], mz1: mzArr[i + 1],
        u0: uCur, u1: uNext,
        h0: p0.h, h1: p1.h,
        s0: p0.s, s1: p1.s,
      });
      uCur = uNext;
    }
  }

  function pushBasin(x, z, opts = {}) {
    if (basins.length >= MAX_BASINS) basins.shift();
    basins.push({
      x, y: heightAt(x, z), z,
      radius: opts.radius ?? 3.6,
      halfLen: opts.halfLen ?? 0,
      yaw: opts.yaw ?? 0,
      life: opts.duration ?? 5.0,
      spreadTime: opts.spreadTime ?? 0.25,
      t: 0,
      heat: opts.heat ?? 1.15,
      seed: rng(),
    });
  }

  function spawnBillow(x, y, z, opts = {}) {
    if (billows.length >= maxBillows) billows.shift();
    billows.push({
      x, y, z,
      vx: opts.vx ?? 0, vy: opts.vy ?? 1.0, vz: opts.vz ?? 0,
      ay: opts.ay ?? 0.35,
      drag: opts.drag ?? 0.85,
      r0: opts.r0 ?? 1.15,
      r1: opts.r1 ?? 2.85,
      alpha: opts.alpha ?? 0.78,
      fire: opts.fire ?? 1.0,
      aspect: opts.aspect ?? rand(1.16, 1.48),
      spin: rand(0, TAU),
      spinRate: rand(-0.28, 0.28),
      tile: Math.floor(rng() * 4),
      seed: rng(),
      cx: opts.cx ?? x,
      cy: opts.cy ?? y,
      cz: opts.cz ?? z,
      glowR: opts.glowR ?? 4.2,
      curlScale: opts.curlScale ?? 0.34,
      curlStr: opts.curlStr ?? 0.82,
      life: opts.life ?? 2.9,
      t: 0,
      groundY: heightAt(x, z),
      dist2: 0,
    });
  }

  function spawnBlanket(x, z, opts = {}) {
    if (blankets.length >= MAX_BLANKETS) blankets.shift();
    const gy = heightAt(x, z);
    const yOff = opts.yOff ?? rand(0.10, 0.20);
    blankets.push({
      x, y: gy + yOff, yOff, z,
      vx: opts.vx ?? 0, vz: opts.vz ?? 0,
      drag: opts.drag ?? 1.25,
      r0: opts.r0 ?? 1.35,
      r1: opts.r1 ?? 3.1,
      alpha: opts.alpha ?? 0.72,
      heat: opts.heat ?? 1.0,
      spin: rand(0, TAU),
      spinRate: rand(-0.25, 0.25),
      tile: Math.floor(rng() * 4),
      seed: rng(),
      cx: opts.cx ?? x,
      cz: opts.cz ?? z,
      life: opts.life ?? 3.4,
      t: 0,
    });
  }

  function spawnRibbon(x, z, opts = {}) {
    if (ribbons.length >= maxRibbons) ribbons.shift();
    ribbons.push({
      x, y: heightAt(x, z) + 0.08, z,
      rad: opts.rad ?? rand(0.65, 1.35),
      width: opts.width ?? rand(0.55, 0.92),
      height: opts.height ?? rand(2.2, 3.6),
      phase: rng() * TAU,
      spin: (rng() < 0.5 ? -1 : 1) * rand(1.6, 2.8),
      dirAngle: opts.dirAngle ?? rand(0, TAU),
      heat: opts.heat ?? 0.95,
      alpha: opts.alpha ?? 0.56,
      life: opts.life ?? 2.6,
      t: 0,
    });
  }

  function spawnSoot(x, y, z, opts = {}) {
    if (sootFlakes.length >= maxSoot) sootFlakes.shift();
    const kind = opts.kind ?? (rng() < 0.62 ? 0 : 1);
    sootFlakes.push({
      x, y, z,
      vx: opts.vx ?? rand(-0.45, 0.45),
      vy: opts.vy ?? (kind === 2 ? rand(0.85, 1.55) : rand(0.65, 1.85)),
      vz: opts.vz ?? rand(-0.45, 0.45),
      ay: opts.ay ?? (kind === 2 ? 0.22 : rand(0.08, 0.28)),
      drag: opts.drag ?? (kind === 2 ? 1.15 : rand(0.75, 1.45)),
      size: opts.size ?? (kind === 2 ? rand(0.24, 0.48) : rand(0.055, 0.145)),
      sizeEnd: opts.sizeEnd ?? (kind === 2 ? rand(0.58, 0.96) : null),
      aspect: opts.aspect ?? (kind === 2 ? rand(1.05, 1.35) : rand(1.15, 2.15)),
      pitch: rand(0, TAU),
      yaw: rand(0, TAU),
      roll: rand(0, TAU),
      dp: kind === 2 ? 0 : rand(-5.2, 5.2),
      dy: kind === 2 ? 0 : rand(-4.6, 4.6),
      dr: kind === 2 ? rand(-1.2, 1.2) : rand(-6.2, 6.2),
      alpha: opts.alpha ?? (kind === 2 ? rand(0.54, 0.72) : rand(0.78, 0.95)),
      heat: opts.heat ?? (rng() < 0.42 ? rand(0.55, 1.0) : 0.0),
      coolRate: opts.coolRate ?? rand(0.55, 1.15),
      curlStr: opts.curlStr ?? (kind === 2 ? 0.95 : rand(1.15, 2.05)),
      life: opts.life ?? (kind === 2 ? rand(1.4, 2.2) : rand(2.2, 3.8)),
      kind,
      t: 0,
      seed: rng(),
    });
  }

  function spawnMote(x, y, z, opts = {}) {
    if (motes.length >= maxMotes) motes.shift();
    const kind = opts.kind ?? 1; // 0 = velocity-stretched spark streak, 1 = ultra-fine twinkling ember/dust
    motes.push({
      x, y, z,
      vx: opts.vx ?? rand(-0.35, 0.35),
      vy: opts.vy ?? (kind === 0 ? rand(2.4, 5.2) : rand(0.95, 2.15)),
      vz: opts.vz ?? rand(-0.35, 0.35),
      ay: opts.ay ?? (kind === 0 ? rand(-2.2, -0.6) : rand(0.05, 0.24)),
      drag: opts.drag ?? (kind === 0 ? 1.55 : 0.85),
      size: opts.size ?? (kind === 0 ? rand(0.028, 0.056) : rand(0.042, 0.095)),
      stretch: opts.stretch ?? rand(0.85, 1.35),
      heat: opts.heat ?? rand(0.75, 1.15),
      curlStr: opts.curlStr ?? (kind === 0 ? 0.85 : 1.55),
      life: opts.life ?? (kind === 0 ? rand(0.55, 1.25) : rand(1.6, 3.0)),
      kind,
      t: 0,
      seed: rng(),
    });
  }

  // Unified real-crack fine-particle burst & continuous breather (soot flakes, hot cinders, wisps, sparks & dust!)
  function burstFineDetails(ox, oy, oz, {
    pickSeam = null,
    radius = 4.6,
    sc = 1.0,
    sootCount = 44,
    sparkCount = 24,
    dustCount = 32,
    wispCount = 12,
    hotCinders = 0.55,
  } = {}) {
    const sampleSpot = (jit = 0.14) => {
      if (pickSeam) return pickSeam(jit * sc);
      const a = rand(0, TAU);
      const r = Math.sqrt(rng()) * radius * 0.72;
      const x = ox + Math.cos(a) * r;
      const z = oz + Math.sin(a) * r;
      return { x, y: heightAt(x, z), z, nx: Math.cos(a), nz: Math.sin(a), heat: 1.0 };
    };

    // 1) Tumbling 3D charred soot/ash flakes & half-burnt cinders lifted straight out of real cracks
    for (let i = 0; i < sootCount; i++) {
      const sp = sampleSpot(0.16);
      const d = Math.hypot(sp.x - ox, sp.z - oz) || 1;
      const outS = rand(0.25, 1.25) * sc;
      spawnSoot(sp.x, sp.y + rand(0.08, 0.85) * sc, sp.z, {
        vx: ((sp.x - ox) / d) * outS + rand(-0.45, 0.45) * sc,
        vy: rand(0.85, 2.35) * sc,
        vz: ((sp.z - oz) / d) * outS + rand(-0.45, 0.45) * sc,
        size: rand(0.055, 0.145) * sc,
        heat: rng() < hotCinders ? rand(0.65, 1.05) : 0.0,
        kind: rng() < 0.60 ? 0 : 1,
        life: rand(2.2, 3.8),
      });
    }

    // 2) Delicate dark charcoal soot wisps curling directly around the crack flame mouths
    for (let i = 0; i < wispCount; i++) {
      const sp = sampleSpot(0.10);
      spawnSoot(sp.x, sp.y + rand(0.18, 0.55) * sc, sp.z, {
        vx: rand(-0.28, 0.28) * sc,
        vy: rand(0.85, 1.55) * sc,
        vz: rand(-0.28, 0.28) * sc,
        size: rand(0.28, 0.52) * sc,
        sizeEnd: rand(0.68, 1.15) * sc,
        heat: rand(0.4, 0.85),
        kind: 2,
        life: rand(1.4, 2.2),
      });
    }

    // 3) Velocity-stretched crisp micro-spark streaks shooting up from real cracks!
    for (let i = 0; i < sparkCount; i++) {
      const sp = sampleSpot(0.08);
      const a = rand(0, TAU);
      const outSpd = rand(0.65, 2.45) * sc;
      spawnMote(sp.x, sp.y + rand(0.06, 0.32) * sc, sp.z, {
        vx: Math.cos(a) * outSpd,
        vy: rand(2.4, 5.4) * sc,
        vz: Math.sin(a) * outSpd,
        size: rand(0.026, 0.052) * sc,
        stretch: rand(0.9, 1.45),
        kind: 0,
        life: rand(0.55, 1.25),
      });
    }

    // 4) Ultra-fine twinkling ember pinpoints & shimmering dust drifting through the plume
    for (let i = 0; i < dustCount; i++) {
      const sp = sampleSpot(0.20);
      spawnMote(sp.x, sp.y + rand(0.15, 1.65) * sc, sp.z, {
        vx: rand(-0.32, 0.32) * sc,
        vy: rand(0.75, 1.85) * sc,
        vz: rand(-0.32, 0.32) * sc,
        size: rand(0.036, 0.082) * sc,
        kind: 1,
        life: rand(1.7, 3.2),
      });
    }
  }

  function tickFineDetails(ox, oz, { pickSeam = null, radius = 4.6, sc = 1.0, hotCinders = 0.50 } = {}) {
    const sampleSpot = (jit = 0.12) => {
      if (pickSeam) return pickSeam(jit * sc);
      const a = rand(0, TAU);
      const r = Math.sqrt(rng()) * radius * 0.65;
      const x = ox + Math.cos(a) * r;
      const z = oz + Math.sin(a) * r;
      return { x, y: heightAt(x, z), z, nx: Math.cos(a), nz: Math.sin(a), heat: 0.9 };
    };
    // 2 tumbling charred soot/ash flakes per tick
    for (let k = 0; k < 2; k++) {
      const sp = sampleSpot(0.14);
      spawnSoot(sp.x, sp.y + rand(0.10, 0.45) * sc, sp.z, {
        vx: rand(-0.35, 0.35) * sc,
        vy: rand(0.75, 1.85) * sc,
        vz: rand(-0.35, 0.35) * sc,
        size: rand(0.052, 0.135) * sc,
        heat: rng() < hotCinders ? rand(0.55, 0.95) : 0.0,
        kind: rng() < 0.62 ? 0 : 1,
        life: rand(2.2, 3.5),
      });
    }
    // Delicate dark soot wisp swirling around crack flames
    if (rng() < 0.52) {
      const sp = sampleSpot(0.08);
      spawnSoot(sp.x, sp.y + rand(0.16, 0.42) * sc, sp.z, {
        vx: rand(-0.22, 0.22) * sc,
        vy: rand(0.85, 1.45) * sc,
        vz: rand(-0.22, 0.22) * sc,
        size: rand(0.24, 0.46) * sc,
        sizeEnd: rand(0.62, 1.02) * sc,
        heat: rand(0.35, 0.80),
        kind: 2,
        life: rand(1.3, 2.0),
      });
    }
    // Fine twinkling ember dust pinpoint
    const dp = sampleSpot(0.14);
    spawnMote(dp.x, dp.y + rand(0.12, 0.45) * sc, dp.z, {
      vx: rand(-0.28, 0.28) * sc,
      vy: rand(0.95, 2.05) * sc,
      vz: rand(-0.28, 0.28) * sc,
      size: rand(0.036, 0.080) * sc,
      kind: 1,
      life: rand(1.6, 2.9),
    });
    // Occasional fast zipping micro-spark crackling out of a real crack!
    if (rng() < 0.58) {
      const kp = sampleSpot(0.06);
      const a = rand(0, TAU);
      spawnMote(kp.x, kp.y + 0.10, kp.z, {
        vx: Math.cos(a) * rand(0.55, 1.85) * sc,
        vy: rand(2.3, 4.6) * sc,
        vz: Math.sin(a) * rand(0.55, 1.85) * sc,
        size: rand(0.025, 0.048) * sc,
        stretch: rand(0.9, 1.35),
        kind: 0,
        life: rand(0.48, 1.05),
      });
    }
  }

  function buildBranchingNet(ox, oz, opts = {}) {
    const segs = [];
    const branches = opts.branches ?? 6;
    const radius = opts.radius ?? 4.6;
    const veilScale = opts.veilScale ?? 1.0;
    const yawOffset = opts.yaw ?? rand(0, TAU);

    for (let b = 0; b < branches; b++) {
      const a0 = yawOffset + (b / branches) * TAU + rand(-0.22, 0.22);
      const steps = 4 + Math.floor(rng() * 3);
      const len = radius * rand(0.62, 0.84);
      const pts = [];
      let cx = ox + Math.cos(a0) * 0.14;
      let cz = oz + Math.sin(a0) * 0.14;
      let curA = a0;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const w = Math.max(0.14, mix(0.25, 0.14, u) * (radius / 4.2));
        const tipFade = Math.sin(u * Math.PI) * 0.82 + (1.0 - u) * 0.22;
        const h = (i === steps ? 0.0 : tipFade * rand(0.62, 0.96)) * veilScale;
        const s = i === steps ? 0.0 : (1.0 - Math.pow(u, 1.8)) * 1.1;
        pts.push({ x: cx, z: cz, w, h, s });
        curA += rand(-0.36, 0.36);
        const dl = (len / steps) * rand(0.84, 1.16);
        cx += Math.cos(curA) * dl;
        cz += Math.sin(curA) * dl;

        if (i === 2 && rng() < 0.72) {
          const subA = curA + (rng() < 0.5 ? 1 : -1) * rand(0.50, 0.88);
          const subPts = [{ x: cx, z: cz, w: Math.max(0.12, w * 0.75), h: h * 0.85, s: s * 0.92 }];
          let sx = cx, sz = cz, sa = subA;
          for (let j = 1; j <= 3; j++) {
            const su = j / 3;
            sa += rand(-0.32, 0.32);
            sx += Math.cos(sa) * (len * 0.19);
            sz += Math.sin(sa) * (len * 0.19);
            subPts.push({
              x: sx, z: sz,
              w: Math.max(0.12, mix(w * 0.78, 0.12, su)),
              h: h * (1.0 - su) * 0.9,
              s: j === 3 ? 0.0 : s * (1.0 - su),
            });
          }
          appendPolylineSegments(subPts, u * len, segs);
        }
      }
      appendPolylineSegments(pts, 0, segs);
    }
    return segs;
  }

  function makeSeamPicker(seams) {
    if (!seams || !seams.length) return null;
    const weights = new Float32Array(seams.length);
    let total = 0;
    for (let i = 0; i < seams.length; i++) {
      const s = seams[i];
      total += Math.max(0.02, (s.len || 0.25) * Math.max(0.18, s.heat ?? 0.8));
      weights[i] = total;
    }
    if (total <= 1e-5) return null;
    return function pick(jitter = 0.12) {
      const target = rng() * total;
      let lo = 0, hi = seams.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (weights[mid] < target) lo = mid + 1;
        else hi = mid;
      }
      const sg = seams[lo];
      const t = rng();
      const j = jitter > 0 ? rand(-jitter, jitter) : 0;
      const x = mix(sg.ax, sg.bx, t) + (sg.nx || 0) * j;
      const z = mix(sg.az, sg.bz, t) + (sg.nz || 0) * j;
      const y = heightAt(x, z);
      return { x, y, z, nx: sg.nx || 1, nz: sg.nz || 0, heat: sg.heat ?? 0.9 };
    };
  }

  // --------------------------------------------------------------------------
  // Preset Emitters (read real crack seam data via opts.seams when paired!)
  // --------------------------------------------------------------------------

  /** 1) `fissureSmoke`: Branching glowing cracks breathing cohesive Ghibli cumulus mounds */
  function fissureSmoke(origin, opts = {}) {
    if (opts.palette) setPalette(opts.palette);
    const [ox, oy, oz] = extractOrigin(origin);
    const sc = opts.scale ?? 1.0;
    const duration = opts.duration ?? 5.4;
    const radius = (opts.radius ?? 4.6) * sc;
    const alphaScale = opts.alphaScale ?? 1.0;
    const countScale = opts.countScale ?? 1.0;
    const pickSeam = makeSeamPicker(opts.seams);

    let segs = null;
    if (groundVisible || !pickSeam) {
      pushBasin(ox, oz, { radius: radius * 0.85, duration, spreadTime: 0.28, heat: 1.08 });
      segs = buildBranchingNet(ox, oz, { branches: 6, radius, veilScale: 0.92 * sc });
      if (fissureNets.length >= 6) fissureNets.shift();
      fissureNets.push({ segs, life: duration, t: 0, spreadTime: 0.26, heat: 1.18, smokeOp: 0.86 * alphaScale, seed: rng() });
    }

    const blanketN = Math.max(4, Math.round(14 * countScale));
    for (let i = 0; i < blanketN; i++) {
      let bx, bz, vx, vz;
      if (pickSeam) {
        const sp = pickSeam(0.18 * sc);
        bx = sp.x; bz = sp.z;
        const side = i % 2 === 0 ? 1 : -1;
        vx = sp.nx * side * rand(0.28, 0.58) + (bx - ox) * 0.08;
        vz = sp.nz * side * rand(0.28, 0.58) + (bz - oz) * 0.08;
      } else {
        const a = (i / blanketN) * TAU + rand(-0.2, 0.2);
        const r = rand(0.6, radius * 0.65);
        bx = ox + Math.cos(a) * r; bz = oz + Math.sin(a) * r;
        vx = Math.cos(a) * rand(0.30, 0.65); vz = Math.sin(a) * rand(0.30, 0.65);
      }
      spawnBlanket(bx, bz, {
        vx, vz,
        r0: 1.38 * sc, r1: rand(2.3, 3.4) * sc, alpha: 0.68 * alphaScale, heat: 1.05,
        cx: ox, cz: oz, life: rand(2.5, 3.5),
      });
    }

    // Cohesive central + real-crack interlocking cumulus body
    const billowN = Math.max(6, Math.round(24 * countScale));
    for (let i = 0; i < billowN; i++) {
      let px, pz, py;
      if (pickSeam && i >= Math.floor(billowN * 0.33)) {
        const sp = pickSeam(0.16 * sc);
        px = sp.x; pz = sp.z;
        py = sp.y + rand(0.45, 1.85) * sc;
      } else {
        const u = i / Math.max(1, billowN - 1);
        const a = i * 2.39996;
        const rad = Math.sqrt(u) * radius * 0.48;
        px = ox + Math.cos(a) * rad;
        pz = oz + Math.sin(a) * rad;
        py = heightAt(px, pz) + mix(0.55, 2.35, 1.0 - Math.sqrt(u) * 0.65) * sc;
      }
      spawnBillow(px, py, pz, {
        vx: (px - ox) * 0.14 + rand(-0.15, 0.15),
        vy: rand(0.70, 1.35) * sc,
        vz: (pz - oz) * 0.14 + rand(-0.15, 0.15),
        r0: rand(1.12, 1.62) * sc, r1: rand(2.25, 3.15) * sc,
        alpha: rand(0.70, 0.82) * alphaScale, fire: 1.12,
        cx: ox, cy: oy + 0.85 * sc, cz: oz, glowR: radius * 0.95,
        life: rand(2.4, 3.3),
      });
    }
    const lowCount = Math.max(3, Math.round((pickSeam ? 8 : Math.min(7, segs.length)) * countScale));
    for (let i = 0; i < lowCount; i++) {
      let px, pz;
      if (pickSeam) {
        const sp = pickSeam(0.10 * sc);
        px = sp.x; pz = sp.z;
      } else {
        const sg = segs[Math.floor((i / lowCount) * segs.length)];
        px = mix(sg.ax, sg.bx, 0.5) + rand(-0.22, 0.22) * sc;
        pz = mix(sg.az, sg.bz, 0.5) + rand(-0.22, 0.22) * sc;
      }
      spawnBillow(px, heightAt(px, pz) + rand(0.24, 0.52) * sc, pz, {
        vx: (px - ox) * 0.14, vy: rand(0.55, 1.02) * sc, vz: (pz - oz) * 0.14,
        r0: rand(0.90, 1.22) * sc, r1: rand(2.05, 2.85) * sc,
        alpha: rand(0.64, 0.76) * alphaScale, fire: 1.25,
        cx: ox, cy: oy + 0.78 * sc, cz: oz, glowR: radius * 0.95, life: rand(2.4, 3.3),
      });
    }
    const topN = Math.max(2, Math.round(5 * countScale));
    for (let i = 0; i < topN; i++) {
      const a = (i / topN) * TAU + rand(-0.2, 0.2);
      const r = rand(0.45, radius * 0.34);
      const px = ox + Math.cos(a) * r;
      const pz = oz + Math.sin(a) * r;
      spawnBillow(px, heightAt(px, pz) + rand(1.4, 2.6) * sc, pz, {
        vx: Math.cos(a + 0.6) * 0.36, vy: rand(1.4, 2.0) * sc, vz: Math.sin(a + 0.6) * 0.36,
        r0: rand(0.62, 0.85) * sc, r1: rand(1.55, 2.25) * sc,
        alpha: rand(0.54, 0.66) * alphaScale, fire: 0.92, curlStr: 1.15,
        cx: ox, cy: oy + 0.85 * sc, cz: oz, glowR: radius * 0.95, life: rand(2.3, 3.1),
      });
    }

    burstFineDetails(ox, oy, oz, {
      pickSeam, radius, sc,
      sootCount: Math.round(44 * countScale),
      sparkCount: Math.round(22 * countScale),
      dustCount: Math.round(30 * countScale),
      wispCount: Math.round(12 * countScale),
      hotCinders: 0.58,
    });

    emitters.push({
      life: duration * 0.78, t: 0, rate: 0.082, acc: 0,
      tick() {
        let px, pz, py;
        if (pickSeam) {
          const sp = pickSeam(0.10 * sc);
          px = sp.x; py = sp.y; pz = sp.z;
        } else {
          const sg = segs[Math.floor(rng() * segs.length)];
          px = mix(sg.ax, sg.bx, rng()) * 0.75 + ox * 0.25 + rand(-0.22, 0.22);
          pz = mix(sg.az, sg.bz, rng()) * 0.75 + oz * 0.25 + rand(-0.22, 0.22);
          py = heightAt(px, pz);
        }
        spawnBillow(px, py + rand(0.32, 0.70), pz, {
          vx: (px - ox) * 0.12 + rand(-0.14, 0.14),
          vy: rand(0.85, 1.45) * sc,
          vz: (pz - oz) * 0.12 + rand(-0.14, 0.14),
          r0: rand(1.10, 1.54) * sc, r1: rand(2.35, 3.25) * sc,
          alpha: rand(0.66, 0.78), fire: 1.08,
          cx: ox, cy: oy + 0.85 * sc, cz: oz, glowR: radius * 0.95,
          life: rand(2.4, 3.1),
        });
        tickFineDetails(ox, oz, { pickSeam, radius, sc, hotCinders: 0.55 });
      },
    });
  }

  /** 2) `craterSmoke`: Slumped cracked crater + glowing hearth + tall twisting Ghibli plume */
  function craterSmoke(origin, opts = {}) {
    if (opts.palette) setPalette(opts.palette);
    const [ox, oy, oz] = extractOrigin(origin);
    const sc = opts.scale ?? 1.0;
    const duration = opts.duration ?? 5.6;
    const radius = (opts.radius ?? 4.8) * sc;
    const pickSeam = makeSeamPicker(opts.seams);

    let segs = null;
    if (groundVisible || !pickSeam) {
      pushBasin(ox, oz, { radius, duration, spreadTime: 0.22, heat: 1.25 });
      segs = buildBranchingNet(ox, oz, { branches: 7, radius: radius * 1.0, veilScale: 0.78 * sc });
      if (fissureNets.length >= 6) fissureNets.shift();
      fissureNets.push({ segs, life: duration, t: 0, spreadTime: 0.22, heat: 1.22, smokeOp: 0.80, seed: rng() });
    }

    for (let i = 0; i < 16; i++) {
      let bx, bz, vx, vz;
      if (pickSeam) {
        const sp = pickSeam(0.18 * sc);
        bx = sp.x; bz = sp.z;
        const d = Math.hypot(bx - ox, bz - oz) || 1;
        vx = ((bx - ox) / d) * rand(0.42, 0.88);
        vz = ((bz - oz) / d) * rand(0.42, 0.88);
      } else {
        const a = (i / 16) * TAU + rand(-0.18, 0.18);
        const r = rand(1.0, radius * 0.72);
        bx = ox + Math.cos(a) * r; bz = oz + Math.sin(a) * r;
        vx = Math.cos(a) * rand(0.45, 0.95); vz = Math.sin(a) * rand(0.45, 0.95);
      }
      spawnBlanket(bx, bz, {
        vx, vz,
        r0: 1.35 * sc, r1: rand(2.5, 3.6) * sc, alpha: 0.68, heat: 1.12, cx: ox, cz: oz, life: rand(2.6, 3.6),
      });
    }

    // Creamy S-curved rising cumulus column anchored above crater core
    for (let i = 0; i < 24; i++) {
      const u = i / 23;
      const sx = ox + Math.sin(u * 3.8) * 0.58 * sc + rand(-0.38, 0.38) * sc;
      const sz = oz + Math.cos(u * 3.4) * 0.48 * sc + rand(-0.38, 0.38) * sc;
      const py = heightAt(sx, sz) + (0.45 + u * 4.5) * sc;
      spawnBillow(sx, py, sz, {
        vx: Math.cos(u * 3.8) * 0.30, vy: rand(1.05, 1.65) * sc, vz: Math.sin(u * 3.4) * 0.30,
        r0: (1.28 - u * 0.22) * sc, r1: (2.45 + (1 - u) * 0.82) * sc,
        alpha: mix(0.80, 0.66, u), fire: 1.18,
        cx: ox, cy: oy + 1.3 * sc, cz: oz, glowR: radius,
        life: rand(2.5, 3.5),
      });
    }
    const lowCount = pickSeam ? 8 : Math.min(6, segs.length);
    for (let i = 0; i < lowCount; i++) {
      let px, pz;
      if (pickSeam) {
        const sp = pickSeam(0.10 * sc);
        px = sp.x; pz = sp.z;
      } else {
        const sg = segs[Math.floor((i / 6) * segs.length)];
        px = mix(sg.ax, sg.bx, 0.5) + rand(-0.22, 0.22) * sc;
        pz = mix(sg.az, sg.bz, 0.5) + rand(-0.22, 0.22) * sc;
      }
      spawnBillow(px, heightAt(px, pz) + rand(0.28, 0.56) * sc, pz, {
        vx: (px - ox) * 0.15, vy: rand(0.58, 1.08) * sc, vz: (pz - oz) * 0.15,
        r0: rand(0.88, 1.18) * sc, r1: rand(2.05, 2.85) * sc,
        alpha: rand(0.62, 0.74), fire: 1.25,
        cx: ox, cy: oy + 1.15 * sc, cz: oz, glowR: radius, life: rand(2.3, 3.2),
      });
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + rand(-0.2, 0.2);
      const r = rand(0.35, 1.05) * sc;
      const px = ox + Math.cos(a) * r;
      const pz = oz + Math.sin(a) * r;
      spawnBillow(px, heightAt(px, pz) + rand(2.0, 3.8) * sc, pz, {
        vx: Math.cos(a + 0.8) * 0.42, vy: rand(1.4, 2.0) * sc, vz: Math.sin(a + 0.8) * 0.42,
        r0: rand(0.62, 0.85) * sc, r1: rand(1.55, 2.25) * sc,
        alpha: rand(0.54, 0.66), fire: 0.92, curlStr: 1.15,
        cx: ox, cy: oy + 1.3 * sc, cz: oz, glowR: radius, life: rand(2.2, 3.0),
      });
    }

    burstFineDetails(ox, oy, oz, { pickSeam, radius, sc, sootCount: 52, sparkCount: 28, dustCount: 36, wispCount: 14, hotCinders: 0.60 });

    emitters.push({
      life: duration * 0.78, t: 0, rate: 0.078, acc: 0,
      tick(age) {
        const sw = age * 2.3;
        const fromSeam = pickSeam && rng() < 0.55;
        let px, py, pz;
        if (fromSeam) {
          const sp = pickSeam(0.08 * sc);
          px = sp.x; py = sp.y; pz = sp.z;
        } else {
          px = ox + Math.cos(sw) * 0.48 * sc;
          pz = oz + Math.sin(sw) * 0.44 * sc;
          py = heightAt(px, pz);
        }
        spawnBillow(px, py + 0.44 * sc, pz, {
          vx: Math.cos(sw + 1.1) * 0.42, vy: rand(1.25, 1.90) * sc, vz: Math.sin(sw + 1.1) * 0.42,
          r0: rand(1.10, 1.48) * sc, r1: rand(2.45, 3.30) * sc,
          alpha: 0.72, fire: 1.14, cx: ox, cy: oy + 1.35 * sc, cz: oz, glowR: radius, life: rand(2.4, 3.2),
        });
        tickFineDetails(ox, oz, { pickSeam, radius, sc, hotCinders: 0.58 });
      },
    });
  }

  /** 3) `trenchSmoke`: Directional cleave/spear corridor crack with rolling painted cloud crest */
  function trenchSmoke(origin, opts = {}) {
    if (opts.palette) setPalette(opts.palette);
    const [ox, oy, oz] = extractOrigin(origin);
    const sc = opts.scale ?? 1.0;
    const duration = opts.duration ?? 5.4;
    const len = (opts.length ?? 11.5) * sc;
    const halfLen = len * 0.5;
    const yaw = opts.yaw ?? 0.35;
    const dirX = Math.sin(yaw), dirZ = Math.cos(yaw);
    const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
    const pickSeam = makeSeamPicker(opts.seams);

    if (groundVisible || !pickSeam) {
      pushBasin(ox, oz, { radius: 1.80 * sc, halfLen, yaw, duration, spreadTime: 0.30, heat: 1.15 });
      const segs = [];
      const mainPts = [];
      const steps = 10;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const along = mix(-halfLen, halfLen, u);
        const zig = (i > 0 && i < steps ? (rng() - 0.5) * 0.62 : 0) * sc;
        const wx = ox + dirX * along + rightX * zig;
        const wz = oz + dirZ * along + rightZ * zig;
        const endFade = Math.sin(u * Math.PI);
        const w = Math.max(0.12 * sc, mix(0.24, 0.14, u * 0.4) * endFade * sc);
        const h = endFade * 1.05 * sc;
        const s = 1.1 * (0.25 + 0.75 * endFade);
        mainPts.push({ x: wx, z: wz, w, h, s: i === 0 || i === steps ? 0.0 : s });

        if (i > 1 && i < steps - 1 && i % 2 === 0) {
          for (const side of [-1, 1]) {
            if (rng() > 0.72) continue;
            const sLen = rand(1.2, 2.4) * sc;
            const sPts = [{ x: wx, z: wz, w: Math.max(0.12 * sc, 0.15 * sc), h: h * 0.78, s: 0.95 }];
            let sx = wx, sz = wz;
            for (let j = 1; j <= 3; j++) {
              const su = j / 3;
              sx += (rightX * side * 0.82 + dirX * 0.56 + (rng() - 0.5) * 0.22) * (sLen / 3);
              sz += (rightZ * side * 0.82 + dirZ * 0.56 + (rng() - 0.5) * 0.22) * (sLen / 3);
              sPts.push({
                x: sx, z: sz,
                w: Math.max(0.12 * sc, mix(0.14, 0.12, su) * sc),
                h: h * (1.0 - su) * 0.8,
                s: j === 3 ? 0.0 : (1.0 - su) * 0.95,
              });
            }
            appendPolylineSegments(sPts, u * len, segs);
          }
        }
      }
      appendPolylineSegments(mainPts, 0, segs);
      if (fissureNets.length >= 6) fissureNets.shift();
      fissureNets.push({ segs, life: duration, t: 0, spreadTime: 0.30, heat: 1.15, smokeOp: 0.86, seed: rng() });
    }

    for (let i = 0; i < 24; i++) {
      let px, pz, gy;
      if (pickSeam) {
        const sp = pickSeam(0.14 * sc);
        px = sp.x; pz = sp.z; gy = sp.y;
      } else {
        const u = i / 23;
        const along = mix(-halfLen * 0.84, halfLen * 0.84, u);
        px = ox + dirX * along + rightX * rand(-0.42, 0.42);
        pz = oz + dirZ * along + rightZ * rand(-0.42, 0.42);
        gy = heightAt(px, pz);
      }
      spawnBillow(px, gy + rand(0.35, 1.38) * sc, pz, {
        vx: rightX * rand(-0.35, 0.35) + dirX * 0.18,
        vy: rand(0.75, 1.35) * sc,
        vz: rightZ * rand(-0.35, 0.35) + dirZ * 0.18,
        r0: 1.10 * sc, r1: rand(2.05, 2.95) * sc,
        alpha: 0.72, fire: 1.08,
        cx: px, cy: gy + 0.55, cz: pz, glowR: 3.6 * sc, life: rand(2.4, 3.2),
      });
      if (i % 2 === 0) {
        spawnBlanket(px, pz, {
          vx: rightX * (i % 4 === 0 ? 0.52 : -0.52), vz: rightZ * (i % 4 === 0 ? 0.52 : -0.52),
          r0: 1.22 * sc, r1: 2.48 * sc, alpha: 0.64, heat: 1.0, cx: px, cz: pz, life: 2.9,
        });
      }
    }
    for (let i = 0; i < 6; i++) {
      let px, pz, gy;
      if (pickSeam) {
        const sp = pickSeam(0.10 * sc);
        px = sp.x; pz = sp.z; gy = sp.y;
      } else {
        const along = mix(-halfLen * 0.78, halfLen * 0.78, (i + 0.5) / 6);
        px = ox + dirX * along + rightX * rand(-0.24, 0.24) * sc;
        pz = oz + dirZ * along + rightZ * rand(-0.24, 0.24) * sc;
        gy = heightAt(px, pz);
      }
      spawnBillow(px, gy + rand(0.24, 0.52) * sc, pz, {
        vx: rightX * rand(-0.28, 0.28), vy: rand(0.55, 0.95) * sc, vz: rightZ * rand(-0.28, 0.28),
        r0: rand(0.90, 1.18) * sc, r1: rand(1.98, 2.75) * sc,
        alpha: rand(0.64, 0.74), fire: 1.25,
        cx: px, cy: gy + 0.50 * sc, cz: pz, glowR: 3.5 * sc, life: rand(2.3, 3.1),
      });
    }
    for (let i = 0; i < 5; i++) {
      const along = mix(-halfLen * 0.68, halfLen * 0.68, i / 4);
      const px = ox + dirX * along + rightX * rand(-0.25, 0.25) * sc;
      const pz = oz + dirZ * along + rightZ * rand(-0.25, 0.25) * sc;
      const gy = heightAt(px, pz);
      spawnBillow(px, gy + rand(1.1, 2.1) * sc, pz, {
        vx: rightX * rand(-0.3, 0.3) + dirX * 0.16, vy: rand(1.4, 2.0) * sc, vz: rightZ * rand(-0.3, 0.3) + dirZ * 0.16,
        r0: rand(0.62, 0.85) * sc, r1: rand(1.55, 2.25) * sc,
        alpha: rand(0.54, 0.66), fire: 0.92, curlStr: 1.15,
        cx: px, cy: gy + 0.55 * sc, cz: pz, glowR: 3.6 * sc, life: rand(2.2, 3.0),
      });
    }

    burstFineDetails(ox, oy, oz, { pickSeam, radius: halfLen * 0.75, sc, sootCount: 44, sparkCount: 24, dustCount: 30, wispCount: 12, hotCinders: 0.55 });

    emitters.push({
      life: duration * 0.75, t: 0, rate: 0.082, acc: 0,
      tick() {
        let px, pz, gy;
        if (pickSeam) {
          const sp = pickSeam(0.10 * sc);
          px = sp.x; pz = sp.z; gy = sp.y;
        } else {
          const along = rand(-halfLen * 0.84, halfLen * 0.84);
          px = ox + dirX * along + rightX * rand(-0.32, 0.32);
          pz = oz + dirZ * along + rightZ * rand(-0.32, 0.32);
          gy = heightAt(px, pz);
        }
        spawnBillow(px, gy + rand(0.32, 0.64), pz, {
          vx: rightX * rand(-0.30, 0.30), vy: rand(0.85, 1.45) * sc, vz: rightZ * rand(-0.30, 0.30),
          r0: 1.02 * sc, r1: rand(2.1, 2.9) * sc, alpha: 0.70, fire: 1.05,
          cx: px, cy: gy + 0.5, cz: pz, glowR: 3.5 * sc, life: rand(2.2, 3.0),
        });
        tickFineDetails(ox, oz, { pickSeam, radius: halfLen * 0.75, sc, hotCinders: 0.52 });
      },
    });
  }

  /** 4) `riftVapor`: Arcane / ice glowing crack pouring heavy creeping painted floor mist */
  function riftVapor(origin, opts = {}) {
    if (opts.palette) setPalette(opts.palette);
    const [ox, oy, oz] = extractOrigin(origin);
    const sc = opts.scale ?? 1.0;
    const duration = opts.duration ?? 5.6;
    const radius = (opts.radius ?? 5.2) * sc;
    const pickSeam = makeSeamPicker(opts.seams);

    let segs = null;
    if (groundVisible || !pickSeam) {
      pushBasin(ox, oz, { radius: radius * 0.9, duration, spreadTime: 0.30, heat: 1.12 });
      segs = buildBranchingNet(ox, oz, { branches: 5, radius: radius * 0.90, veilScale: 0.62 * sc });
      if (fissureNets.length >= 6) fissureNets.shift();
      fissureNets.push({ segs, life: duration, t: 0, spreadTime: 0.28, heat: 1.15, smokeOp: 0.76, seed: rng() });
    }

    for (let i = 0; i < 22; i++) {
      let bx, bz, vx, vz;
      if (pickSeam) {
        const sp = pickSeam(0.18 * sc);
        bx = sp.x; bz = sp.z;
        const side = i % 2 === 0 ? 1 : -1;
        vx = sp.nx * side * rand(0.45, 0.95);
        vz = sp.nz * side * rand(0.45, 0.95);
      } else {
        const a = (i / 22) * TAU + rand(-0.18, 0.18);
        const r = rand(0.7, radius * 0.78);
        bx = ox + Math.cos(a) * r; bz = oz + Math.sin(a) * r;
        vx = Math.cos(a) * rand(0.55, 1.15); vz = Math.sin(a) * rand(0.55, 1.15);
      }
      spawnBlanket(bx, bz, {
        vx, vz,
        r0: 1.48 * sc, r1: rand(2.8, 4.0) * sc, alpha: 0.72, heat: 1.12, cx: ox, cz: oz, life: rand(2.8, 3.8),
      });
    }
    for (let i = 0; i < 18; i++) {
      let px, pz, gy;
      if (pickSeam) {
        const sp = pickSeam(0.15 * sc);
        px = sp.x; pz = sp.z; gy = sp.y;
      } else {
        const a = (i / 18) * TAU + rand(-0.22, 0.22);
        const r = rand(0.5, radius * 0.62);
        px = ox + Math.cos(a) * r; pz = oz + Math.sin(a) * r; gy = heightAt(px, pz);
      }
      spawnBillow(px, gy + rand(0.32, 1.30) * sc, pz, {
        vx: (px - ox) * 0.14 + rand(-0.22, 0.22), vy: rand(0.45, 0.95) * sc, vz: (pz - oz) * 0.14 + rand(-0.22, 0.22),
        r0: 1.18 * sc, r1: rand(2.35, 3.30) * sc,
        alpha: 0.64, fire: 1.12, cx: ox, cy: oy + 0.45, cz: oz, glowR: radius, life: rand(2.6, 3.5),
      });
    }
    const lowCount = pickSeam ? 7 : Math.min(6, segs.length);
    for (let i = 0; i < lowCount; i++) {
      let px, pz;
      if (pickSeam) {
        const sp = pickSeam(0.10 * sc);
        px = sp.x; pz = sp.z;
      } else {
        const sg = segs[Math.floor((i / 6) * segs.length)];
        px = mix(sg.ax, sg.bx, 0.5) + rand(-0.22, 0.22) * sc;
        pz = mix(sg.az, sg.bz, 0.5) + rand(-0.22, 0.22) * sc;
      }
      spawnBillow(px, heightAt(px, pz) + rand(0.22, 0.48) * sc, pz, {
        vx: (px - ox) * 0.16, vy: rand(0.42, 0.85) * sc, vz: (pz - oz) * 0.16,
        r0: rand(0.90, 1.20) * sc, r1: rand(2.05, 2.85) * sc,
        alpha: rand(0.60, 0.72), fire: 1.25,
        cx: ox, cy: oy + 0.42 * sc, cz: oz, glowR: radius, life: rand(2.4, 3.3),
      });
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + rand(-0.2, 0.2);
      const r = rand(0.45, radius * 0.35);
      const px = ox + Math.cos(a) * r;
      const pz = oz + Math.sin(a) * r;
      spawnBillow(px, heightAt(px, pz) + rand(1.1, 2.0) * sc, pz, {
        vx: Math.cos(a + 0.7) * 0.38, vy: rand(1.4, 2.0) * sc, vz: Math.sin(a + 0.7) * 0.38,
        r0: rand(0.62, 0.85) * sc, r1: rand(1.55, 2.25) * sc,
        alpha: rand(0.54, 0.66), fire: 0.92, curlStr: 1.15,
        cx: ox, cy: oy + 0.45 * sc, cz: oz, glowR: radius, life: rand(2.3, 3.1),
      });
    }

    burstFineDetails(ox, oy, oz, { pickSeam, radius, sc, sootCount: 34, sparkCount: 18, dustCount: 40, wispCount: 8, hotCinders: 0.65 });

    emitters.push({
      life: duration * 0.78, t: 0, rate: 0.088, acc: 0,
      tick() {
        let px, pz, gy, vx, vz;
        if (pickSeam) {
          const sp = pickSeam(0.12 * sc);
          px = sp.x; pz = sp.z; gy = sp.y;
          const side = rng() < 0.5 ? 1 : -1;
          vx = sp.nx * side * 0.65;
          vz = sp.nz * side * 0.65;
        } else {
          const a = rand(0, TAU);
          const r = rand(0.4, radius * 0.55);
          px = ox + Math.cos(a) * r; pz = oz + Math.sin(a) * r; gy = heightAt(px, pz);
          vx = Math.cos(a) * 0.75; vz = Math.sin(a) * 0.75;
        }
        spawnBlanket(px, pz, {
          vx, vz,
          r0: 1.40 * sc, r1: 3.35 * sc, alpha: 0.64, heat: 1.05, cx: ox, cz: oz, life: rand(2.6, 3.4),
        });
        spawnBillow(px, gy + 0.34 * sc, pz, {
          vx: vx * 0.75, vy: rand(0.55, 1.02) * sc, vz: vz * 0.75,
          r0: 1.12 * sc, r1: 2.65 * sc, alpha: 0.60, fire: 1.05, cx: ox, cy: oy + 0.42, cz: oz, glowR: radius, life: rand(2.4, 3.2),
        });
        tickFineDetails(ox, oz, { pickSeam, radius, sc, hotCinders: 0.62 });
      },
    });
  }

  /** 5) `impactToAftermath`: Surge wave on impact rolling straight into glowing crater + fissure aftermath */
  function impactToAftermath(origin, opts = {}) {
    if (opts.palette) setPalette(opts.palette);
    const [ox, oy, oz] = extractOrigin(origin);
    const sc = opts.scale ?? 1.0;
    const pickSeam = makeSeamPicker(opts.seams);

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + rand(-0.15, 0.15);
      const spd = rand(3.2, 5.2) * sc;
      const px = ox + Math.cos(a) * 0.8 * sc;
      const pz = oz + Math.sin(a) * 0.8 * sc;
      spawnBillow(px, heightAt(px, pz) + rand(0.35, 0.95) * sc, pz, {
        vx: Math.cos(a) * spd, vy: rand(1.0, 2.2) * sc, vz: Math.sin(a) * spd,
        drag: 2.35, r0: 1.12 * sc, r1: rand(2.7, 3.7) * sc,
        alpha: 0.78, fire: 1.35, cx: ox, cy: oy + 0.8 * sc, cz: oz, glowR: 5.4 * sc, life: rand(2.3, 3.1),
      });
    }
    // High-energy shockwave burst of streaking micro-sparks & flying charred soot flakes
    for (let i = 0; i < 36; i++) {
      const a = rand(0, TAU);
      const spd = rand(1.8, 5.4) * sc;
      spawnMote(ox + Math.cos(a) * 0.35 * sc, oy + rand(0.15, 0.45), oz + Math.sin(a) * 0.35 * sc, {
        vx: Math.cos(a) * spd, vy: rand(2.8, 6.2) * sc, vz: Math.sin(a) * spd,
        size: rand(0.030, 0.058) * sc, stretch: rand(1.1, 1.6), kind: 0, life: rand(0.65, 1.35),
      });
    }
    for (let i = 0; i < 32; i++) {
      const a = rand(0, TAU);
      const spd = rand(1.4, 3.8) * sc;
      spawnSoot(ox + Math.cos(a) * 0.6 * sc, oy + rand(0.20, 0.75), oz + Math.sin(a) * 0.6 * sc, {
        vx: Math.cos(a) * spd, vy: rand(1.6, 3.8) * sc, vz: Math.sin(a) * spd,
        size: rand(0.065, 0.165) * sc, heat: rng() < 0.62 ? rand(0.65, 1.05) : 0.0,
        kind: rng() < 0.55 ? 0 : 1, life: rand(2.4, 4.0),
      });
    }
    craterSmoke([ox, oy, oz], { scale: sc * 1.06, duration: opts.duration ?? 5.6, radius: 5.0, seams: opts.seams });
  }


  function setPalette(idOrObj) {
    const next = typeof idOrObj === 'string' ? SMOKE_AFTERMATH_PALETTES[idOrObj] : idOrObj;
    if (!next) return pal;
    pal = next;
    uShadow.value.set(...pal.shadow);
    uMid.value.set(...pal.mid);
    uLit.value.set(...pal.lit);
    uRim.value.set(...pal.rim);
    uInk.value.set(...pal.ink);
    uScorchBase.value.set(...pal.scorchBase);
    uUnderGlow.value.set(...pal.underGlow);
    uCrackEdge.value.set(...pal.crackEdge);
    uCrackMid.value.set(...pal.crackMid);
    uCrackCore.value.set(...pal.crackCore);
    uMoteCol.value.set(...pal.moteCol);
    if (pal.sparkCore) uSparkCore.value.set(...pal.sparkCore);
    if (pal.sootCol) uSootCol.value.set(...pal.sootCol);
    return pal;
  }

  function setLightDir(v3) {
    if (!v3) return;
    lightDir.copy(v3).normalize();
    uLightDir.value.copy(lightDir);
  }

  function setFog({ colour, density } = {}) {
    if (colour != null) {
      fogCol.set(colour);
      uFog.value.set(fogCol.r, fogCol.g, fogCol.b);
    }
    if (density != null) uFogD.value = density;
  }

  function clear() {
    basins.length = 0;
    fissureNets.length = 0;
    blankets.length = 0;
    billows.length = 0;
    ribbons.length = 0;
    sootFlakes.length = 0;
    motes.length = 0;
    emitters.length = 0;
    basGeo.instanceCount = 0;
    fisGeo.instanceCount = 0;
    veilGeo.instanceCount = 0;
    blGeo.instanceCount = 0;
    bwGeo.instanceCount = 0;
    ribGeo.instanceCount = 0;
    sootGeo.instanceCount = 0;
    mtGeo.instanceCount = 0;
    basinDarkMesh.visible = false;
    basinGlowMesh.visible = false;
    fissureDarkMesh.visible = false;
    fissureGlowMesh.visible = false;
    veilMesh.visible = false;
    blanketMesh.visible = false;
    billowMesh.visible = false;
    ribbonMesh.visible = false;
    sootMesh.visible = false;
    moteMesh.visible = false;
  }

  function update(dt, camera) {
    if (!dt || dt <= 0) return;
    uT.value += dt;
    const tNow = uT.value;

    for (let i = emitters.length - 1; i >= 0; i--) {
      const E = emitters[i];
      E.t += dt;
      if (E.t >= E.life) {
        emitters.splice(i, 1);
        continue;
      }
      E.acc += dt;
      while (E.acc >= E.rate) {
        E.acc -= E.rate;
        E.tick(E.t);
      }
    }

    let bCount = 0;
    for (let i = basins.length - 1; i >= 0; i--) {
      const b = basins[i];
      b.t += dt;
      if (b.t >= b.life) { basins.splice(i, 1); continue; }
      const u = b.t / b.life;
      const spread = smooth(0, 1, clamp(b.t / b.spreadTime, 0, 1));
      const fade = (1.0 - smooth(0.62, 1.0, u)) * smooth(0.0, 0.08, u);
      const j = bCount * 4;
      bBedArr[j] = b.x; bBedArr[j + 1] = b.y; bBedArr[j + 2] = b.z; bBedArr[j + 3] = b.radius;
      bShapeArr[j] = b.halfLen; bShapeArr[j + 1] = b.yaw; bShapeArr[j + 2] = spread; bShapeArr[j + 3] = fade;
      bStyleArr[j] = b.seed; bStyleArr[j + 1] = b.heat * (1.0 - smooth(0.45, 0.98, u) * 0.55); bStyleArr[j + 2] = 0; bStyleArr[j + 3] = 0;
      bCount++;
    }
    basGeo.instanceCount = groundVisible ? bCount : 0;
    basinDarkMesh.visible = groundVisible && bCount > 0;
    basinGlowMesh.visible = groundVisible && bCount > 0;
    if (groundVisible && bCount > 0) {
      attrBBed.needsUpdate = true; attrBShape.needsUpdate = true; attrBStyle.needsUpdate = true;
    }

    let fCount = 0;
    for (let i = fissureNets.length - 1; i >= 0; i--) {
      const fn = fissureNets[i];
      fn.t += dt;
      if (fn.t >= fn.life) { fissureNets.splice(i, 1); continue; }
      const u = fn.t / fn.life;
      const spread = smooth(0, 1, clamp(fn.t / fn.spreadTime, 0, 1));
      const fade = (1.0 - smooth(0.64, 1.0, u)) * smooth(0.0, 0.06, u);
      const smokeOp = fn.smokeOp * (1.0 - smooth(0.58, 1.0, u)) * smooth(0.0, 0.14, u);
      const heatMul = fn.heat * (1.0 - smooth(0.50, 0.98, u) * 0.58);
      for (let k = 0; k < fn.segs.length && fCount < MAX_FISS_SEGS; k++) {
        const sg = fn.segs[k];
        const j = fCount * 4;
        fsEndAArr[j] = sg.ax; fsEndAArr[j + 1] = sg.ay; fsEndAArr[j + 2] = sg.az; fsEndAArr[j + 3] = sg.w0;
        fsEndBArr[j] = sg.bx; fsEndBArr[j + 1] = sg.by; fsEndBArr[j + 2] = sg.bz; fsEndBArr[j + 3] = sg.w1;
        fsMitArr[j] = sg.mx0; fsMitArr[j + 1] = sg.mz0; fsMitArr[j + 2] = sg.mx1; fsMitArr[j + 3] = sg.mz1;
        fsProfArr[j] = sg.u0; fsProfArr[j + 1] = sg.u1; fsProfArr[j + 2] = sg.h0 * spread; fsProfArr[j + 3] = sg.h1 * spread;
        fsThrmArr[j] = sg.s0 * heatMul; fsThrmArr[j + 1] = sg.s1 * heatMul; fsThrmArr[j + 2] = fade; fsThrmArr[j + 3] = smokeOp;
        fCount++;
      }
    }
    fisGeo.instanceCount = groundVisible ? fCount : 0;
    veilGeo.instanceCount = 0;
    const fVis = groundVisible && fCount > 0;
    fissureDarkMesh.visible = fVis;
    fissureGlowMesh.visible = fVis;
    veilMesh.visible = false;
    if (fVis) {
      attrFsA.needsUpdate = true; attrFsB.needsUpdate = true; attrFsM.needsUpdate = true;
      attrFsP.needsUpdate = true; attrFsT.needsUpdate = true;
    }

    let blCount = 0;
    const slopeEps = 0.55;
    for (let i = blankets.length - 1; i >= 0; i--) {
      const b = blankets[i];
      b.t += dt;
      if (b.t >= b.life) { blankets.splice(i, 1); continue; }
      const damp = Math.exp(-b.drag * dt);
      b.vx *= damp; b.vz *= damp;
      computeCurl3(b.x, b.y, b.z, tNow, 0.35, curlTmp);
      b.x += (b.vx + curlTmp[0] * 0.42) * dt;
      b.z += (b.vz + curlTmp[2] * 0.42) * dt;
      const gy = heightAt(b.x, b.z);
      b.y = gy + b.yOff;
      const sx = clamp((heightAt(b.x + slopeEps, b.z) - heightAt(b.x - slopeEps, b.z)) / (2 * slopeEps), -0.65, 0.65);
      const sz = clamp((heightAt(b.x, b.z + slopeEps) - heightAt(b.x, b.z - slopeEps)) / (2 * slopeEps), -0.65, 0.65);
      b.spin += b.spinRate * dt;
      const u = b.t / b.life;
      const rad = mix(b.r0, b.r1, smooth(0, 0.85, u));
      const a = b.alpha * smooth(0.0, 0.14, u) * (1.0 - smooth(0.55, 1.0, u));
      const j = blCount * 4;
      blPosArr[j] = b.x; blPosArr[j + 1] = b.y; blPosArr[j + 2] = b.z; blPosArr[j + 3] = rad;
      blMetaArr[j] = u; blMetaArr[j + 1] = b.spin; blMetaArr[j + 2] = b.heat * (1.0 - smooth(0.35, 0.95, u) * 0.6); blMetaArr[j + 3] = a;
      blMeta2Arr[j] = b.tile; blMeta2Arr[j + 1] = b.seed; blMeta2Arr[j + 2] = b.cx; blMeta2Arr[j + 3] = b.cz;
      blSlopeArr[blCount * 2] = sx; blSlopeArr[blCount * 2 + 1] = sz;
      blCount++;
    }
    blGeo.instanceCount = blCount;
    blanketMesh.visible = blCount > 0;
    if (blCount > 0) {
      attrBlPos.needsUpdate = true; attrBlMeta.needsUpdate = true; attrBlMeta2.needsUpdate = true; attrBlSlope.needsUpdate = true;
    }

    const camX = camera ? camera.position.x : 0;
    const camY = camera ? camera.position.y : 3;
    const camZ = camera ? camera.position.z : 14;
    for (let i = billows.length - 1; i >= 0; i--) {
      const p = billows[i];
      p.t += dt;
      if (p.t >= p.life) { billows.splice(i, 1); continue; }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp; p.vy = (p.vy * damp) + p.ay * dt; p.vz *= damp;
      computeCurl3(p.x, p.y, p.z, tNow, p.curlScale, curlTmp);
      p.x += (p.vx + curlTmp[0] * p.curlStr) * dt;
      p.y += (p.vy + curlTmp[1] * p.curlStr * 0.32) * dt;
      p.z += (p.vz + curlTmp[2] * p.curlStr) * dt;
      p.groundY = heightAt(p.x, p.z);
      if (p.y < p.groundY + 0.14) p.y = p.groundY + 0.14;
      p.spin += p.spinRate * dt;
      const dx = p.x - camX, dy = p.y - camY, dz = p.z - camZ;
      p.dist2 = dx * dx + dy * dy + dz * dz;
    }
    if (billows.length > 1) billows.sort((a, b) => b.dist2 - a.dist2);

    const bwCount = billows.length;
    for (let i = 0; i < bwCount; i++) {
      const p = billows[i];
      const u = p.t / p.life;
      const rad = mix(p.r0, p.r1, smooth(0, 0.72, u));
      const a = p.alpha * smooth(0.0, 0.14, u) * (1.0 - smooth(0.62, 1.0, u));
      const j = i * 4;
      bwPosArr[j] = p.x; bwPosArr[j + 1] = p.y; bwPosArr[j + 2] = p.z; bwPosArr[j + 3] = rad;
      bwStArr[j] = u; bwStArr[j + 1] = p.fire * (1.0 - smooth(0.35, 0.96, u) * 0.5); bwStArr[j + 2] = p.spin; bwStArr[j + 3] = a;
      bwShArr[j] = p.tile; bwShArr[j + 1] = p.aspect; bwShArr[j + 2] = p.groundY; bwShArr[j + 3] = p.seed;
      bwClArr[j] = p.cx; bwClArr[j + 1] = p.cy; bwClArr[j + 2] = p.cz; bwClArr[j + 3] = p.glowR;
    }
    bwGeo.instanceCount = bwCount;
    billowMesh.visible = bwCount > 0;
    if (bwCount > 0) {
      attrBwPos.needsUpdate = true; attrBwSt.needsUpdate = true; attrBwSh.needsUpdate = true; attrBwCl.needsUpdate = true;
    }

    ribbons.length = 0;
    ribGeo.instanceCount = 0;
    ribbonMesh.visible = false;

    // 6A: Tumbling 3D charred soot/ash flakes, hot cinders & crack-mouth soot wisps
    let sCount = 0;
    for (let i = sootFlakes.length - 1; i >= 0; i--) {
      const s = sootFlakes[i];
      s.t += dt;
      if (s.t >= s.life) { sootFlakes.splice(i, 1); continue; }
      const damp = Math.exp(-s.drag * dt);
      s.vx *= damp;
      s.vy = s.vy * damp + s.ay * dt;
      s.vz *= damp;
      computeCurl3(s.x, s.y, s.z, tNow, s.kind === 2 ? 0.48 : 0.78, curlTmp);
      // Aerodynamic paper-flake flutter oscillation in thermal wind
      const flutter = s.kind === 2 ? 0 : Math.sin(tNow * 5.4 + s.seed * 31.0) * 0.42;
      s.x += (s.vx + curlTmp[0] * s.curlStr + flutter) * dt;
      s.y += (s.vy + curlTmp[1] * s.curlStr * 0.28) * dt;
      s.z += (s.vz + curlTmp[2] * s.curlStr + Math.cos(tNow * 4.7 + s.seed * 27.0) * (s.kind === 2 ? 0 : 0.36)) * dt;
      const gy = heightAt(s.x, s.z);
      if (s.y < gy + 0.04) s.y = gy + 0.04;
      s.pitch += s.dp * dt;
      s.yaw += s.dy * dt;
      s.roll += s.dr * dt;
      s.heat *= Math.exp(-s.coolRate * dt);

      const u = s.t / s.life;
      const sz = s.sizeEnd != null ? mix(s.size, s.sizeEnd, smooth(0, 0.85, u)) : s.size * (1.0 - u * 0.22);
      const a = s.alpha * smooth(0.0, 0.08, u) * (1.0 - smooth(0.62, 1.0, u));
      const j = sCount * 4;
      stPosArr[j] = s.x; stPosArr[j + 1] = s.y; stPosArr[j + 2] = s.z; stPosArr[j + 3] = sz;
      stRotArr[j] = s.pitch; stRotArr[j + 1] = s.yaw; stRotArr[j + 2] = s.roll; stRotArr[j + 3] = s.aspect;
      stMetaArr[j] = a; stMetaArr[j + 1] = s.heat; stMetaArr[j + 2] = s.seed; stMetaArr[j + 3] = s.kind;
      sCount++;
    }
    sootGeo.instanceCount = sCount;
    sootMesh.visible = sCount > 0;
    if (sCount > 0) {
      attrStPos.needsUpdate = true; attrStRot.needsUpdate = true; attrStMeta.needsUpdate = true;
    }

    // 6B: Velocity-stretched crisp micro-sparks & ultra-fine twinkling ember dust
    let mCount = 0;
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i];
      m.t += dt;
      if (m.t >= m.life) { motes.splice(i, 1); continue; }
      const damp = Math.exp(-m.drag * dt);
      computeCurl3(m.x, m.y, m.z, tNow, m.kind === 0 ? 0.65 : 0.72, curlTmp);
      m.vx = m.vx * damp + curlTmp[0] * m.curlStr * dt;
      m.vy = m.vy * damp + (m.ay + curlTmp[1] * m.curlStr * 0.25) * dt;
      m.vz = m.vz * damp + curlTmp[2] * m.curlStr * dt;
      m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
      const gy = heightAt(m.x, m.z);
      if (m.y < gy + 0.04) { m.y = gy + 0.04; m.vy = Math.abs(m.vy) * 0.35; }

      const u = m.t / m.life;
      const a = smooth(0.0, m.kind === 0 ? 0.06 : 0.14, u) * (1.0 - smooth(m.kind === 0 ? 0.48 : 0.58, 1.0, u));
      const j = mCount * 4;
      mtPosArr[j] = m.x; mtPosArr[j + 1] = m.y; mtPosArr[j + 2] = m.z; mtPosArr[j + 3] = m.size * (1.0 - u * 0.38);
      mtVelArr[j] = m.vx; mtVelArr[j + 1] = m.vy; mtVelArr[j + 2] = m.vz; mtVelArr[j + 3] = m.stretch;
      mtMetaArr[j] = a; mtMetaArr[j + 1] = m.seed; mtMetaArr[j + 2] = m.kind; mtMetaArr[j + 3] = m.heat * (1.0 - u * 0.45);
      mCount++;
    }
    mtGeo.instanceCount = mCount;
    moteMesh.visible = mCount > 0;
    if (mCount > 0) {
      attrMtPos.needsUpdate = true; attrMtVel.needsUpdate = true; attrMtMeta.needsUpdate = true;
    }
  }

  function setHeightAt(fn) {
    if (typeof fn === 'function') heightAt = fn;
  }

  function setGroundVisible(v) {
    groundVisible = !!v;
    if (!groundVisible) {
      basinDarkMesh.visible = false;
      basinGlowMesh.visible = false;
      fissureDarkMesh.visible = false;
      fissureGlowMesh.visible = false;
    }
  }

  function warm(renderer) {
    renderer.initTexture(atlasTex);
    const saved = [
      basinDarkMesh.visible, basinGlowMesh.visible,
      fissureDarkMesh.visible, fissureGlowMesh.visible,
      veilMesh.visible, blanketMesh.visible,
      billowMesh.visible, ribbonMesh.visible,
      sootMesh.visible, moteMesh.visible,
    ];
    basinDarkMesh.visible = true; basinGlowMesh.visible = true;
    fissureDarkMesh.visible = true; fissureGlowMesh.visible = true;
    veilMesh.visible = false; blanketMesh.visible = true;
    billowMesh.visible = true; ribbonMesh.visible = false;
    sootMesh.visible = true; moteMesh.visible = true;
    basGeo.instanceCount = 1;
    fisGeo.instanceCount = 1;
    veilGeo.instanceCount = 0;
    blGeo.instanceCount = 1;
    bwGeo.instanceCount = 1;
    ribGeo.instanceCount = 0;
    sootGeo.instanceCount = 1;
    mtGeo.instanceCount = 1;
    bShapeArr[3] = 0; fsThrmArr[2] = 0; blMetaArr[3] = 0; bwStArr[3] = 0; stMetaArr[0] = 0; mtMetaArr[0] = 0;
    const dummyCam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    renderer.compile(object, dummyCam);
    basGeo.instanceCount = 0; fisGeo.instanceCount = 0; veilGeo.instanceCount = 0;
    blGeo.instanceCount = 0; bwGeo.instanceCount = 0; ribGeo.instanceCount = 0;
    sootGeo.instanceCount = 0; mtGeo.instanceCount = 0;
    [
      basinDarkMesh.visible, basinGlowMesh.visible,
      fissureDarkMesh.visible, fissureGlowMesh.visible,
      veilMesh.visible, blanketMesh.visible,
      billowMesh.visible, ribbonMesh.visible,
      sootMesh.visible, moteMesh.visible,
    ] = saved;
    veilMesh.visible = false;
    ribbonMesh.visible = false;
  }

  return {
    object,
    fissureSmoke,
    craterSmoke,
    trenchSmoke,
    riftVapor,
    impactToAftermath,
    setPalette,
    setLightDir,
    setFog,
    setHeightAt,
    setGroundVisible,
    update,
    clear,
    warm,
    get stats() {
      return {
        basins: groundVisible ? basins.length : 0,
        fissureSegs: groundVisible ? fisGeo.instanceCount : 0,
        blankets: blankets.length,
        billows: billows.length,
        ribbons: ribbons.length,
        soot: sootFlakes.length,
        motes: motes.length,
        palette: pal.id,
        groundVisible,
      };
    },
  };
}
