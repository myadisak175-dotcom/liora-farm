/* ==========================================================================
   serpent-riot-fx.js  —  four Riot Games / Unreal Engine 5 stylized boss ultimates for the leaf serpent & leaf giant,
   tried first on serpent-vfx.html (3 Dec 2026; the user asked to research AAA VFX and picked all four emerald-gold
   dark-contrast ultimates: "โทนมรกต-ทอง ดุดัน มีชั้นเงาดำตัดแสงแบบ Riot/UE5" — Ground Slash, Vacuum Implosion +
   Impact Frame, Crystal Aegis Shatter + Air Ripple, and Oblique Meteor Spear + Dark-Smoke Gold Eruption).

   One job: draw these four ultimates with true Riot / UE5 stylized value hierarchy (NormalBlending abyssal obsidian
   shadow silhouettes behind AdditiveBlending HDR gold-emerald cores, Voronoi/FBM step alpha erosion with burning rims,
   3D Soulercoaster crescent/gyro meshes, screen-space air refraction, and anime black-white Impact Frames). Nothing of
   the game is changed until she chooses which moves to wire in.

     const riot = createSerpentRiotFx({ heightAt, fog, sun, seed })
     scene.add(riot.object)
     riot.play('slash' | 'implosion' | 'shatter' | 'meteor')
     riot.update(dt, camera)      -> Thai beat description for the trial bar
     riot.setFog({ colour, density })
     riot.clear()
     riot.warm(renderer)
     riot.light                   { at: Vector3, col: Vector3, power, radius } for floor / room bounce light
     riot.shake                   0..1 impact trauma for camera micro-shake
     riot.flash                   0..1 warm-gold impact vignette
     riot.screen                  { impact, center: Vector3, refractR, refractW, refractAmp, hitStop }

   WORLD RULES HONOURED (docs/world-rules.md):
     - Broken ground & heaved slabs: broken-earth.js only ("ใช้ texture ดินแตกของเราดีกว่า"; no hex plates).
     - Small leaves & embers, never oversized leaves ("พอเป็นใบใหญ่ คือไม่สวยเลย").
     - No flat glowing shockwave rings ("ไม่ชอบวงแสงแบบนี้เลย"): uses true screen-space air refraction, 3D tilted
       Soulercoaster arcs, stepped anime spikes, ground-crawling lightning, and Voronoi-eroded dark smoke plumes.
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32, _internal as natureInternal } from './stylized-nature.js';
import { brokenEarth, earthUniforms, BROKEN_EARTH_GLSL } from './broken-earth.js';
import { runeCirclePicture, createRuneCircle, RUNE_SPLITS } from './rune-circle.js';
import { _fx as thicketKit } from './thicket-fx.js';
import { createRebirthFx } from './rebirth-fx.js';
import { createVfxWaves } from './vfx-waves.js';
import { createVfxAftermath } from './vfx-aftermath.js';

const { NOISE } = natureInternal;
const { ROCK_VS, ROCK_FS, col } = thicketKit;

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const RIOT_LOOK = {
  whiteHot: '#fffef4',
  goldHot: '#fff2b2',
  gold: '#ffd24a',
  amber: '#e68c1c',
  mintHot: '#d6ffeb',
  mint: '#5ef5a8',
  emerald: '#18d878',
  jade: '#0a7542',
  abyss: '#040a08',
  obsidian: '#081510',
  charcoal: '#0d1e17',
  seamDark: '#1c221a',
  scorch: '#182119',
  plateSide: '#36352c',
  rock: ['#3d443b', '#50584d', '#626b5d', '#2e342d'],
  dust: [0.36, 0.44, 0.36],
};

export const RIOT_MOVES = {
  slash:     { loopLen: 4.5 },
  implosion: { loopLen: 4.9 },
  shatter:   { loopLen: 4.3 },
  meteor:    { loopLen: 5.4 },
};

const additive = (extra = {}) => ({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...extra,
});
const darkLayer = (extra = {}) => ({
  transparent: true, depthWrite: false, blending: THREE.NormalBlending, ...extra,
});
const premulOver = (extra = {}) => ({
  transparent: true, depthWrite: false, premultipliedAlpha: true,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...extra,
});

// Shared GLSL Voronoi + FBM erosion helper for crisp Riot/UE5 painterly dissolve
const ERODE_GLSL = /* glsl */`
float fbm2(vec2 p) {
  return noise2(p) * 0.55 + noise2(p * 2.13 + 3.7) * 0.30 + noise2(p * 4.41 - 1.9) * 0.15;
}
float cell2(vec2 p) {
  vec2 ip = floor(p), fp = fract(p);
  float md = 4.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 h = vec2(
        fract(sin(dot(ip + g, vec2(127.1, 311.7))) * 43758.5453),
        fract(sin(dot(ip + g, vec2(269.5, 183.3))) * 43758.5453)
      );
      vec2 r = g + h - fp;
      md = min(md, dot(r, r));
    }
  }
  return sqrt(md);
}
float voronoiEdge2(vec2 p) {
  vec2 ip = floor(p), fp = fract(p);
  float f1 = 8.0, f2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 h = vec2(
        fract(sin(dot(ip + g, vec2(127.1, 311.7))) * 43758.5453),
        fract(sin(dot(ip + g, vec2(269.5, 183.3))) * 43758.5453)
      );
      vec2 r = g + h - fp;
      float d = sqrt(dot(r, r));
      if (d < f1) { f2 = f1; f1 = d; }
      else if (d < f2) { f2 = d; }
    }
  }
  return f2 - f1;
}
`;

// ---- 1. Broken-earth shader supporting BOTH directional slash trench (uMode < 0.5) & jagged star crater (uMode > 0.5)
const RIOT_EARTH_VS = /* glsl */`
varying vec2 vL, vW;
void main() {
  vL = position.xz;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const RIOT_EARTH_FS = /* glsl */`
${NOISE}
${BROKEN_EARTH_GLSL}
uniform float uMode, uProgress, uHeat, uFade, uTime, uR;
uniform vec3 uSeam, uScorch, uGoldHot, uGold, uEmerald, uAbyss;
varying vec2 vL, vW;
void main() {
  vec4 e = earthAt(vW);
  float n1 = noise2(vW * 0.85), n2 = noise2(vW * 2.5 + 4.1);
  float ragged = n1 * 0.6 + n2 * 0.4;
  float seam = smoothstep(0.17, 0.54, e.a);

  float mask = 0.0;
  float coreStrip = 0.0;
  if (uMode < 0.5) {
    // Directional ground-slash trench from z = -9.5 to z = +11.5
    float headZ = mix(-9.5, 11.8, uProgress);
    float along = smoothstep(-10.2, -8.4, vL.y) * (1.0 - smoothstep(headZ - 0.8, headZ + 0.35, vL.y));
    float halfW = 1.65 + (ragged - 0.5) * 0.95 + 0.35 * sin(vL.y * 0.7);
    float across = 1.0 - smoothstep(halfW * 0.55, halfW, abs(vL.x));
    mask = along * across;
    coreStrip = along * exp(-abs(vL.x) * 2.4);
  } else {
    // Non-circular 7-lobed star crater (never a round glowing ring)
    vec2 q = vL / max(uR, 0.01);
    float r = length(q), ang = atan(q.y, q.x);
    float lobe = 0.64 + 0.26 * sin(ang * 7.0 + n1 * 2.4) + 0.15 * cos(ang * 11.0 - n2 * 2.8);
    float rr = r / max(lobe, 0.22);
    mask = 1.0 - smoothstep(uProgress - 0.14, uProgress + 0.02, rr + (ragged - 0.5) * 0.16);
    coreStrip = mask * exp(-r * r * 3.8);
  }

  if (mask < 0.004) discard;
  float crackVis = seam * mask;
  float scorchVis = mask * (0.85 + 0.15 * n2);
  float alpha = max(crackVis * 0.95, scorchVis * 0.90) * uFade;

  // Riot value contrast: deep charred obsidian trench under blazing molten seams
  vec3 base = mix(e.rgb * 0.52, uAbyss, 0.68);
  base = mix(base, uSeam, seam * 0.8);

  float flick = 0.88 + 0.12 * sin(uTime * 22.0 + n1 * 12.0);
  float glowMask = crackGlowAt(vW) * mask * uHeat * flick;
  vec3 emissive = uEmerald * (glowMask * 1.25 + coreStrip * uHeat * 0.65)
    + mix(uGold, uGoldHot * 1.65, seam) * (crackVis * 1.45 + coreStrip * 0.55) * uHeat * flick;

  if (alpha < 0.003 && max(emissive.r, max(emissive.g, emissive.b)) < 0.004) discard;
  gl_FragColor = vec4(base * alpha + emissive * uFade, alpha);
}`;

// ---- 2. Heaved broken-earth slabs (supports radial delay OR z-trench wave delay)
const PLATE_VS = /* glsl */`
attribute vec4 aPlate;       // xy: slab center (x, z), z: delay (s), w: tilt dice
attribute vec4 aKind;        // x: lift dice, y: 1 if side wall, z: ground y, w: down along side 0..1
attribute vec2 aEarth;
uniform float uT, uSettle, uSink;
varying vec3 vN;
varying vec4 vKind;
varying vec2 vEarth;
vec3 turnAxis(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }
void main() {
  float x = clamp((uT - aPlate.z) / 0.18, 0.0, 1.0) - 1.0;
  float e = (1.0 + 2.6 * x * x * x + 1.6 * x * x) * (1.0 - uSink) * step(0.0, uT - aPlate.z);
  vec3 c = vec3(aPlate.x, aKind.z, aPlate.y);
  vec3 k = normalize(vec3(aPlate.y, 0.0, -aPlate.x) + vec3(1e-4, 0.0, 1e-4));
  float tip = (0.22 + 0.48 * aPlate.w) * e * (1.0 - 0.25 * uSettle);
  vec3 p = turnAxis(position - c, k, tip) + c;
  p.y += e * (0.15 + 0.52 * aKind.x) * (1.0 - 0.3 * uSettle) - (1.0 - e) * 0.56;
  vN = normalize(mat3(modelMatrix) * turnAxis(normal, k, tip));
  vKind = aKind; vEarth = aEarth;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const PLATE_FS = /* glsl */`
${BROKEN_EARTH_GLSL}
uniform vec3 uSun, uSide, uSeamHot, uTint;
uniform float uGlow, uHeat;
varying vec3 vN;
varying vec4 vKind;
varying vec2 vEarth;
void main() {
  vec3 n = normalize(vN);
  float l = dot(n, uSun);
  vec3 c;
  if (vKind.y > 0.5) {
    c = mix(l > 0.25 ? uSide * 1.15 : uSide * 0.72, uSeamHot * 1.5, smoothstep(0.30, 0.92, vKind.w) * uHeat);
  } else {
    vec3 e = earthAt(vEarth).rgb * 0.86;
    c = e * (l > 0.78 ? 1.1 : (l > 0.45 ? 0.92 : 0.68));
  }
  gl_FragColor = vec4(mix(c, uTint, uGlow * 0.22), 1.0);
}`;

// ---- 3. Riot/UE5 Soulercoaster Crescent Blade Shader (two passes: uDark = 1 NormalBlending obsidian wake, uDark = 0 HDR blade)
const SOULER_VS = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv; // x: 0 tail -> 1 head, y: 0 inner -> 1 outer
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SOULER_FS = /* glsl */`
${NOISE}
${ERODE_GLSL}
uniform float uT, uErode, uDark, uGain, uFlow, uKind;
uniform vec3 uAbyss, uObsidian, uEmerald, uGold, uHeart;
varying vec2 vUv;
void main() {
  float v = vUv.y * 2.0 - 1.0;
  float maskField, shape, across, leadEdge, hotSpine, rimGrad;

  if (uKind > 1.5) {
    // Seamless 360-degree mach wake cone (vUv.x wraps 0..1 around cone, vUv.y: 0 skirt tail -> 1 nose apex)
    float ang = vUv.x * 6.2831853;
    vec2 p1 = vec2(cos(ang) * 1.9 + sin(ang * 2.0) * 0.55, vUv.y * 4.2 + uT * uFlow);
    vec2 p2 = vec2(sin(ang) * 2.7 - cos(ang * 3.0) * 0.65, vUv.y * 6.4 + uT * (uFlow * 0.72));
    float streak = fbm2(p1);
    float vor = cell2(p2);
    maskField = streak * 0.62 + (1.0 - vor) * 0.38;
    shape = smoothstep(0.0, 0.45, vUv.y) * (1.0 - smoothstep(0.94, 1.0, vUv.y));
    across = 1.0;
    leadEdge = smoothstep(0.42, 0.92, vUv.y);
    hotSpine = smoothstep(0.65, 0.95, vUv.y) * (0.65 + 0.35 * streak);
    rimGrad = vUv.y;
  } else if (uKind > 0.5) {
    // Symmetric forward-cleaving crescent blade: leading nose at vUv.x = 0.5, streaming back to both horns (0 & 1)
    float symU = 1.0 - abs(vUv.x * 2.0 - 1.0);
    float scroll = symU * 2.8 + uT * uFlow;
    float streak = fbm2(vec2(scroll, v * 2.5 + 1.7));
    float vor = cell2(vec2(symU * 5.2 + uT * (uFlow * 0.65), v * 3.1));
    maskField = streak * 0.62 + (1.0 - vor) * 0.38;
    shape = smoothstep(0.0, 0.36, symU);
    across = 1.0 - smoothstep(0.18, 0.98, abs(v));
    leadEdge = exp(-pow((v - 0.38) / 0.22, 2.0)) * smoothstep(0.12, 0.92, symU);
    hotSpine = exp(-pow((v - 0.42) / 0.12, 2.0)) * smoothstep(0.22, 0.96, symU);
    rimGrad = symU;
  } else {
    // Spinning 3D orbital gyro / sky-rift slash: tail u=0 -> head u=1
    float u = vUv.x;
    float scroll = u * 3.4 - uT * uFlow;
    float streak = fbm2(vec2(scroll, v * 2.6 + 1.7));
    float vor = cell2(vec2(u * 6.5 - uT * (uFlow * 0.65), v * 3.2));
    maskField = streak * 0.62 + (1.0 - vor) * 0.38;
    shape = smoothstep(0.0, 0.34, u) * (1.0 - smoothstep(0.86, 1.0, u));
    across = 1.0 - smoothstep(0.18, 0.98, abs(v));
    leadEdge = exp(-pow((v - 0.36) / 0.20, 2.0)) * smoothstep(0.18, 0.85, u);
    hotSpine = exp(-pow((v - 0.38) / 0.11, 2.0)) * smoothstep(0.24, 0.90, u) * (1.0 - smoothstep(0.92, 1.0, u));
    rimGrad = u;
  }

  if (uDark > 0.5) {
    // Layer A: Deep Abyssal Shadow Wake + Ember Dissolve Rim
    float dVal = maskField * shape * across;
    float a = smoothstep(uErode, uErode + 0.11, dVal);
    if (a < 0.01) discard;
    float burnRim = a * (1.0 - smoothstep(uErode + 0.06, uErode + 0.22, dVal));
    vec3 darkCol = mix(uAbyss, uObsidian, maskField * 0.7);
    vec3 rimCol = mix(uEmerald, uGold * 1.35, smoothstep(0.35, 0.88, rimGrad));
    vec3 col = darkCol + rimCol * burnRim * 1.5 * uGain;
    gl_FragColor = vec4(col, a * 0.94 * clamp(uGain, 0.0, 1.0));
  } else {
    // Layer B: Stepped HDR Emerald -> Molten Gold -> White-Hot Spine
    float bVal = (maskField * 0.72 + leadEdge * 0.68) * shape * across;
    float cut = smoothstep(uErode, uErode + 0.14, bVal);
    if (cut < 0.005) discard;
    float goldBand = smoothstep(0.30, 0.66, bVal + leadEdge * 0.35);
    vec3 col = mix(uEmerald * 0.95, uGold * 1.38, goldBand);
    col = mix(col, uHeart * 1.9, clamp(hotSpine * 1.3, 0.0, 1.0));
    gl_FragColor = vec4(col * cut * uGain, 1.0);
  }
}`;

// ---- 4. Natural Domain-Warped Cloud & Smoke Sheet (4 asymmetric wispy clouds in a 2x2 384x384 canvas)
// R, G: local billow normal XY (0.5 = flat), B: inner optical thickness, A: feathery wispy density (strictly 0 before border).
function makeNaturalCloudSheet() {
  const S = 192;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S * 2;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(S * 2, S * 2);

  const makeGridNoise = (seedVal) => {
    const r = mulberry32(seedVal);
    const G = 24, g = new Float32Array(G * G);
    for (let i = 0; i < g.length; i++) g[i] = r();
    const at = (ix, iy) => g[((iy % G + G) % G) * G + ((ix % G + G) % G)];
    return (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y);
      const fx = x - ix, fy = y - iy;
      const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
      const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
      return (at(ix, iy) * (1 - ux) + at(ix + 1, iy) * ux) * (1 - uy)
           + (at(ix, iy + 1) * (1 - ux) + at(ix + 1, iy + 1) * ux) * uy;
    };
  };

  for (let tile = 0; tile < 4; tile++) {
    const nA = makeGridNoise(101 + tile * 37);
    const nB = makeGridNoise(211 + tile * 53);
    const fbm = (x, y) => nA(x, y) * 0.50 + nB(x * 2.07 + 3.1, y * 2.07 + 1.7) * 0.29
                        + nA(x * 4.23 + 7.4, y * 4.23 + 5.2) * 0.14 + nB(x * 8.5 + 2.9, y * 8.5 + 8.1) * 0.07;

    const ox = (tile % 2) * S, oy = Math.floor(tile / 2) * S;
    const dens = new Float32Array(S * S);

    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = ((x + 0.5) / S) * 2 - 1;
        const w = ((y + 0.5) / S) * 2 - 1;
        const radUnwarped = Math.hypot(u, w);
        if (radUnwarped >= 0.92) {
          dens[y * S + x] = 0;
          continue;
        }
        const px = (u + 1) * 1.55 + tile * 2.7;
        const py = (w + 1) * 2.05 + tile * 1.9;

        // 2-stage domain warp so wisps stretch and curl organically like real mist/clouds — NEVER round balls!
        const wx = fbm(px, py) - 0.5;
        const wy = fbm(px + 5.2, py + 1.3) - 0.5;
        const f = fbm(px + wx * 2.45, py + wy * 2.45);
        const detail = fbm(px * 2.3 + wy * 1.9, py * 2.3 - wx * 1.9);

        const rx = u * 0.94 + wx * 0.46;
        const ry = w * 1.06 + wy * 0.44;
        const warpedEnv = Math.pow(clamp(1.0 - Math.hypot(rx, ry) / 0.98, 0, 1), 1.05);
        // Unwarped outer feather guarantees zero quad seams at any spin angle
        const outerFeather = 1.0 - smooth(0.42, 0.90, radUnwarped);

        const cloudFbm = clamp((f * 0.68 + detail * 0.32 - 0.08) / 0.66, 0, 1);
        dens[y * S + x] = clamp(warpedEnv * outerFeather * Math.pow(cloudFbm, 0.95) * 1.48, 0, 1);
      }
    }

    // Store subtle billow normal XY in R,G so rotated clouds still catch sky & fire light from consistent world directions
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const d = dens[y * S + x];
        const dUp = dens[Math.max(0, y - 4) * S + x];
        const dDn = dens[Math.min(S - 1, y + 4) * S + x];
        const dLf = dens[y * S + Math.max(0, x - 4)];
        const dRt = dens[y * S + Math.min(S - 1, x + 4)];
        const nx = clamp(0.5 + (dLf - dRt) * 1.15, 0, 1);
        const ny = clamp(0.5 + (dDn - dUp) * 1.15, 0, 1);
        const thick = clamp(Math.pow(d, 1.30), 0, 1);

        const k = ((oy + y) * S * 2 + ox + x) * 4;
        img.data[k] = Math.round(nx * 255);
        img.data[k + 1] = Math.round(ny * 255);
        img.data[k + 2] = Math.round(thick * 255);
        img.data[k + 3] = Math.round(d * 255);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

const NATURAL_SMOKE_VS = /* glsl */`
attribute vec4 iPos;         // xyz: world pos, w: size (m across)
attribute vec4 iState;       // x: life u 0..1, y: internal fire glow, z: spin rad, w: alpha
attribute vec4 iShape;       // x: tile 0..3, y: stretch aspect, z: view-space move angle, w: shade 0(dark)..1(mist)
varying vec2 vUv, vLocal, vSpinCS;
varying vec3 vW;
varying vec4 vSt, vSh;
varying float vDist;
void main() {
  vSt = iState;
  vSh = iShape;
  if (iState.w < 0.003 || iPos.w < 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec4 viewCenter = viewMatrix * vec4(iPos.xyz, 1.0);
  vDist = length(viewCenter.xyz);

  // Align gentle wind-stretch in view space
  float ma = iShape.z, cm = cos(ma), sm = sin(ma);
  vec2 stretched = vec2(position.x * iShape.y, position.y);
  vec2 offset = vec2(stretched.x * cm - stretched.y * sm, stretched.x * sm + stretched.y * cm) * iPos.w;
  viewCenter.xy += offset;

  // Reconstruct world position so all overlapping clouds share continuous 3D sky & fire lighting
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vW = iPos.xyz + camRight * offset.x + camUp * offset.y;

  float sp = iState.z, cs = cos(sp), ss = sin(sp);
  vSpinCS = vec2(cs, ss);
  vec2 rUv = vec2(position.x * cs - position.y * ss, position.x * ss + position.y * cs) * 1.32;
  vLocal = position.xy * 2.0;
  float k = iShape.x;
  vec2 tileUv = clamp(rUv + 0.5, 0.025, 0.975);
  vUv = tileUv * 0.5 + vec2(mod(k, 2.0), 1.0 - floor(k / 2.0)) * 0.5;

  gl_Position = projectionMatrix * viewCenter;
}`;

const NATURAL_SMOKE_FS = /* glsl */`
${NOISE}
uniform sampler2D uCloudMap;
uniform float uT, uFogD, uTrenchMode;
uniform vec3 uCoreAt, uFog, uDarkBelly, uDarkTop, uMistCol, uEmerald, uGold, uHeart;
varying vec2 vUv, vLocal, vSpinCS;
varying vec3 vW;
varying vec4 vSt, vSh;
varying float vDist;
void main() {
  // Subtle live turbulent curl inside the cloud sheet so wisps breathe & drift as they disperse
  vec2 drift = vec2(
    noise2(vLocal * 1.6 + vec2(uT * 0.28, vSh.x * 3.1)) - 0.5,
    noise2(vLocal * 1.6 + vec2(-vSh.x * 2.4, uT * 0.24)) - 0.5
  ) * 0.016;
  vec4 tex = texture2D(uCloudMap, vUv + drift);

  // Feathery wispy dissipation from outer tendrils inward — NEVER a hard cutout or rim outline!
  float lifeU = vSt.x;
  float wispy = tex.a * mix(1.0, smoothstep(0.0, 0.85, tex.a), lifeU * 0.78);
  float a = wispy * vSt.w * smoothstep(0.7, 3.2, vDist);
  if (a < 0.003) discard;

  // Rotate subtle cloud billow normal back to view space so every overlapping wisp shares consistent top-down lighting!
  vec2 nTex = tex.rg * 2.0 - 1.0;
  vec2 nView = vec2(nTex.x * vSpinCS.x + nTex.y * vSpinCS.y, -nTex.x * vSpinCS.y + nTex.y * vSpinCS.x);
  float worldZenith = clamp((vW.y - 0.35) / 5.8, 0.0, 1.0);
  float skyLit = clamp(0.42 + 0.36 * worldZenith + 0.30 * nView.y + 0.10 * nView.x, 0.0, 1.0);

  vec3 darkCloud = mix(uDarkBelly, uDarkTop, skyLit);
  vec3 softMist  = uMistCol * (0.65 + 0.48 * skyLit);
  vec3 col = mix(darkCloud, softMist, vSh.w);

  // Continuous 3D volumetric fire scattering across the whole cloud bank (zero per-puff rim borders!)
  float fireDist = uTrenchMode > 0.5
    ? length(vec2(vW.x, max(0.0, vW.y - 0.65)))
    : length(vW - uCoreAt);
  float thick = tex.b;
  float scatter = exp(-fireDist * 0.21) * vSt.y * (0.45 + 0.72 * thick);
  vec3 fireTint = mix(uEmerald * 0.95, uGold * 1.32, clamp(thick * 0.72 + 0.28, 0.0, 1.0));
  fireTint = mix(fireTint, uHeart * 1.4, smoothstep(0.88, 1.5, scatter));
  col += fireTint * scatter;

  float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
  col = mix(col, uFog, fogAmt * (1.0 - 0.35 * min(scatter, 1.0)));

  gl_FragColor = vec4(col, clamp(a, 0.0, 0.78));
}`;

// ---- 5. Inverted-Fresnel Abyssal Black-Hole Sphere (for Vacuum Implosion anticipation)
const VOID_ORB_VS = /* glsl */`
varying vec3 vN, vV, vLPos;
void main() {
  vLPos = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const VOID_ORB_FS = /* glsl */`
${NOISE}
${ERODE_GLSL}
uniform float uT, uTight, uShow;
uniform vec3 uAbyss, uEmerald, uGold, uHeart;
varying vec3 vN, vV, vLPos;
void main() {
  if (uShow < 0.005) discard;
  float ndv = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
  float rim = 1.0 - ndv;
  float boil = fbm2(vLPos.xy * 3.2 + vec2(uT * 4.5, -uT * 3.8));
  float corona = smoothstep(0.46, 0.92, rim + (boil - 0.5) * 0.26);
  float hotLip = smoothstep(0.74, 0.96, rim + (boil - 0.5) * 0.16);

  vec3 col = uAbyss;
  col = mix(col, uEmerald * (1.2 + uTight * 0.6), corona);
  col = mix(col, mix(uGold, uHeart, uTight * 0.65) * (1.55 + uTight * 0.8), hotLip);

  float alpha = smoothstep(0.98, 0.72, rim - boil * 0.15) * uShow;
  alpha = max(alpha, corona * uShow);
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}`;

// ---- 6. Stepped Anime Spikes & Vacuum Suction Needles (supports both outward burst & inward suction!)
const SPIKE_VS = /* glsl */`
attribute vec4 aDirLen;      // xyz: unit dir, w: length (m)
attribute vec4 aTiming;      // x: delay (s), y: half-width (m), z: travel (m), w: tone (-1 dark shadow, 0..1 gold..emerald)
uniform float uT, uInward;
uniform vec3 uOrigin;
varying vec2 vSp;
varying float vShow, vTone;
void main() {
  vec3 dir = normalize(aDirLen.xyz);
  float u = position.y;
  float footDist, tipDist, widthScale;

  if (uInward > 0.5) {
    // Looping inward vacuum suction streaks pulling from outer shell into uOrigin
    float cyc = fract(uT * 1.65 + aTiming.x * 3.7);
    float pull = cyc * cyc;
    float outerR = 3.5 + aTiming.z * 0.75;
    tipDist = mix(outerR, 0.25, pull);
    footDist = min(outerR + 1.4, tipDist + aDirLen.w * (0.45 + 0.75 * cyc));
    vShow = smoothstep(0.0, 0.15, cyc) * (1.0 - smoothstep(0.86, 1.0, cyc)) * uInward;
    widthScale = 1.6;
  } else {
    float dt = uT - aTiming.x;
    float shoot = clamp(dt / 0.068, 0.0, 1.0);
    float tail = clamp((dt - 0.12) / 0.30, 0.0, 1.0);
    vShow = step(0.0, dt) * (1.0 - smoothstep(0.86, 1.0, tail));
    float easeOut = 1.0 - (1.0 - shoot) * (1.0 - shoot);
    tipDist = (0.4 + aDirLen.w) * easeOut + aTiming.z * tail;
    footDist = 0.25 * easeOut + (aDirLen.w + aTiming.z * 0.92) * tail * tail;
    widthScale = 2.4 * (1.0 - 0.68 * tail);
  }

  float profile = smoothstep(0.0, 0.22, u) * (1.0 - u);
  vec3 p = uOrigin + dir * mix(footDist, tipDist, u);
  vec3 side = normalize(cross(dir, cameraPosition - p) + vec3(1e-5, 0.0, 0.0));
  p += side * position.x * aTiming.y * profile * widthScale * step(0.001, vShow);
  vSp = vec2(position.x, u);
  vTone = aTiming.w;
  gl_Position = vShow > 0.001 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(0.0, 0.0, -2.0, 1.0);
}`;
const SPIKE_FS = /* glsl */`
uniform vec3 uHeart, uGold, uEmerald, uAbyss;
uniform float uGain, uDarkPass;
varying vec2 vSp;
varying float vShow, vTone;
void main() {
  float ax = abs(vSp.x);
  if (uDarkPass > 0.5) {
    if (vTone >= -0.2) discard;
    float body = 1.0 - smoothstep(0.45, 0.78, ax);
    if (body < 0.02) discard;
    float rim = body * (1.0 - smoothstep(0.20, 0.45, ax));
    vec3 col = uAbyss + uGold * rim * 0.85;
    gl_FragColor = vec4(col, body * vShow * 0.90);
    return;
  }
  if (vTone < -0.2) discard;
  float core = 1.0 - smoothstep(0.12, 0.20, ax);
  float body = 1.0 - smoothstep(0.42, 0.55, ax);
  float glow = exp(-ax * 5.6) * 0.26;
  vec3 outer = mix(uGold, uEmerald, clamp(vTone, 0.0, 1.0));
  vec3 col = outer * glow + outer * body * 0.95 + uHeart * core * 1.55;
  float tipFade = 1.0 - smoothstep(0.90, 1.0, vSp.y) * 0.35;
  gl_FragColor = vec4(col * vShow * tipFade * uGain, 1.0);
}`;

// ---- 7. Geodesic Crystal Aegis Dome + Stress Fracture Shader (for `shatter`)
const AEGIS_VS = /* glsl */`
varying vec3 vL, vN, vV;
void main() {
  vL = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const AEGIS_FS = /* glsl */`
${NOISE}
${ERODE_GLSL}
uniform float uT, uBuild, uCrack, uHitGlow;
uniform vec3 uAbyss, uJade, uEmerald, uGold, uHeart;
varying vec3 vL, vN, vV;
void main() {
  if (uBuild < 0.005) discard;
  float r = length(vL.xy);
  float reveal = 1.0 - smoothstep(uBuild * 1.15 - 0.12, uBuild * 1.15 + 0.02, r / 3.8);
  if (reveal < 0.01) discard;

  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  float fres = pow(1.0 - abs(dot(N, V)), 2.2);

  // Chiseled polygonal crystal lattice (f2 - f1 Voronoi seams) + spiderweb stress fractures
  float facetEdge = voronoiEdge2(vL.xy * 1.45);
  float facetSeam = 1.0 - smoothstep(0.0, 0.065, facetEdge);
  vec2 dImp = vL.xy - vec2(0.0, 0.15);
  float dR = length(dImp);
  float webEdge = voronoiEdge2(vL.xy * 2.65 + vec2(noise2(vL.xy * 3.1) * 0.45));
  float radLine = voronoiEdge2(vec2(atan(dImp.y, dImp.x) * 2.8 + noise2(vL.xy * 2.4) * 0.85, dR * 1.15));
  float crackLine = max(1.0 - smoothstep(0.0, 0.075, webEdge), 1.0 - smoothstep(0.0, 0.085, radLine));
  float fracture = crackLine * (1.0 - smoothstep(uCrack * 4.2 - 0.4, uCrack * 4.2 + 0.1, dR)) * step(0.02, uCrack);

  vec3 glass = mix(uAbyss, uJade, 0.36 + 0.45 * fres);
  vec3 col = glass
    + uEmerald * (fres * 0.95 + facetSeam * 0.55)
    + mix(uGold * 1.45, uHeart * 1.95, fracture) * (facetSeam * 0.38 + fracture * (1.45 + uHitGlow));
  float impactSpot = exp(-dR * dR * 1.5) * uHitGlow;
  col += uHeart * impactSpot * 1.45;

  float rimBand = smoothstep(3.18, 3.56, r);
  col += uGold * rimBand * 1.15;

  float alpha = clamp((0.68 + 0.30 * fres + facetSeam * 0.35 + fracture * 0.65 + rimBand * 0.4) * reveal, 0.0, 0.96);
  gl_FragColor = vec4(col, alpha);
}`;

// ---- 8. Instanced 3D Chiseled Crystal Shards (tumbling + floor bounce + Voronoi end dissolve)
const SHARD_VS = /* glsl */`
attribute vec4 iPos;         // xyz: world pos, w: scale
attribute vec4 iRot;         // xyz: Euler angles, w: dissolve 0..1
attribute vec4 iTone;        // x: gold/emerald mix, y: emissive boost, z: show, w: -
varying vec3 vN, vV, vLP;
varying vec4 vTone;
varying float vDiss;
mat3 rotXYZ(vec3 e) {
  float cx = cos(e.x), sx = sin(e.x), cy = cos(e.y), sy = sin(e.y), cz = cos(e.z), sz = sin(e.z);
  return mat3(
    cy * cz, -cy * sz, sy,
    sx * sy * cz + cx * sz, -sx * sy * sz + cx * cz, -sx * cy,
    -cx * sy * cz + sx * sz, cx * sy * sz + sx * cz, cx * cy
  );
}
void main() {
  vTone = iTone;
  vDiss = iRot.w;
  if (iTone.z < 0.005 || iPos.w < 0.005) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  mat3 R = rotXYZ(iRot.xyz);
  vec3 wp = iPos.xyz + (R * position) * iPos.w;
  vLP = position;
  vN = normalize(R * normal);
  vV = normalize(cameraPosition - wp);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const SHARD_FS = /* glsl */`
${NOISE}
${ERODE_GLSL}
uniform vec3 uSun, uAbyss, uJade, uEmerald, uGold, uHeart;
varying vec3 vN, vV, vLP;
varying vec4 vTone;
varying float vDiss;
void main() {
  float n = cell2(vLP.xy * 4.5 + vTone.x * 5.0);
  if (n < vDiss) discard;
  float burn = 1.0 - smoothstep(vDiss, vDiss + 0.16, n);

  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  float fres = pow(1.0 - abs(dot(N, V)), 2.0);
  float spec = pow(max(0.0, dot(reflect(-uSun, N), V)), 18.0);
  float lit = 0.5 + 0.5 * dot(N, uSun);

  vec3 body = mix(uAbyss, mix(uJade, uEmerald, lit), 0.72);
  vec3 accent = mix(uEmerald, uGold, vTone.x);
  vec3 col = body
    + accent * (fres * 1.35 + vTone.y * 0.75)
    + uHeart * (spec * 1.45 + burn * 1.65 * step(0.02, vDiss));
  gl_FragColor = vec4(col, 0.94);
}`;

// ---- 9. Cursed Abyssal Sky Rift & Oblique Meteor Spear Shader
const SPEAR_VS = /* glsl */`
varying vec2 vUv;
varying vec3 vN, vV;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const SPEAR_FS = /* glsl */`
${NOISE}
${ERODE_GLSL}
uniform float uT, uErode, uGlow;
uniform vec3 uAbyss, uEmerald, uGold, uHeart;
varying vec2 vUv;
varying vec3 vN, vV;
void main() {
  float n = fbm2(vec2(vUv.x * 5.0, vUv.y * 8.0 - uT * 5.5));
  if (n < uErode) discard;
  float burn = 1.0 - smoothstep(uErode, uErode + 0.16, n);
  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.8);
  float tipHot = smoothstep(0.55, 1.0, 1.0 - vUv.y);
  // Obsidian cursed iron core laced with blazing gold-emerald veins
  float vein = smoothstep(0.56, 0.72, noise2(vec2(vUv.x * 9.0, vUv.y * 14.0 - uT * 4.0)));
  vec3 col = uAbyss
    + uEmerald * (fres * 1.15 + vein * 0.9)
    + mix(uGold, uHeart, tipHot) * (tipHot * 1.55 + vein * 1.25 + burn * 1.5) * uGlow;
  gl_FragColor = vec4(col, 0.98);
}`;

// ---- 10. Small Instanced Leaves & Glowing Cinders (delicate scale per world-rules.md)
const CINDER_VS = /* glsl */`
attribute vec4 iPos;         // xyz, w: size (m)
attribute vec4 iDir;         // xyz: velocity dir, w: spin
attribute vec4 iLook;        // x: tone, y: cinder(1) vs leaf(0), z: alpha, w: -
varying vec2 vUv;
varying vec4 vLook;
void main() {
  if (iLook.z < 0.003 || iPos.w < 0.002) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 d = normalize(iDir.xyz + vec3(1e-5, 1e-4, 0.0));
  vec3 upRef = abs(d.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 s0 = normalize(cross(d, upRef));
  vec3 u0 = cross(s0, d);
  float ca = cos(iDir.w), sa = sin(iDir.w);
  vec3 s = s0 * ca + u0 * sa;
  vec3 wp = iPos.xyz + (d * position.y + s * position.x * 0.52) * iPos.w;
  vUv = position.xy;
  vLook = iLook;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const CINDER_FS = /* glsl */`
uniform vec3 uJade, uEmerald, uGold, uHeart;
varying vec2 vUv;
varying vec4 vLook;
void main() {
  float y = vUv.y * 0.5 + 0.5;
  float w = pow(max(sin(3.14159 * y), 0.0), 0.78) * 0.95;
  if (abs(vUv.x) > w) discard;
  vec3 leaf = mix(uJade, uEmerald, vLook.x) * (0.75 + 0.45 * y);
  vec3 cinder = mix(mix(uEmerald, uGold, step(0.42, vLook.x)), uHeart, smoothstep(0.45, 0.95, y)) * 1.55;
  vec3 col = mix(leaf, cinder, vLook.y);
  float a = vLook.z;
  gl_FragColor = vec4(col * a, a * (1.0 - 0.65 * vLook.y));
}`;

// ---- 11. Dual-colour kinked lightning bolts (gold & emerald)
const BOLT_VS = /* glsl */`
attribute vec4 iA;
attribute vec4 iB;
varying vec2 vQ;
varying float vK, vEm;
void main() {
  vec4 a = viewMatrix * vec4(iA.xyz, 1.0), b = viewMatrix * vec4(iB.xyz, 1.0);
  vec4 p = mix(a, b, position.y);
  vec2 d = b.xy - a.xy; float l = length(d);
  vec2 n = l > 1e-5 ? vec2(-d.y, d.x) / l : vec2(1.0, 0.0);
  p.xy += n * position.x * iA.w;
  vQ = position.xy;
  vEm = iB.w < 0.0 ? 1.0 : 0.0;
  vK = abs(iB.w);
  gl_Position = projectionMatrix * p;
}`;
const BOLT_FS = /* glsl */`
uniform vec3 uHeart, uGold, uEmerald;
varying vec2 vQ;
varying float vK, vEm;
void main() {
  float x = abs(vQ.x);
  float core = 1.0 - smoothstep(0.08, 0.22, x);
  float glow = exp(-x * 3.5) * 0.85;
  vec3 outer = mix(uGold, uEmerald, vEm);
  gl_FragColor = vec4((uHeart * core * 1.75 + outer * glow * 1.2) * vK, 1.0);
}`;

// ---- Geometry helpers: 3D curved Soulercoaster crescent mesh (with thickness so edge-on angles never vanish)
function makeSoulerCrescentGeo({ radius = 4.2, arc = Math.PI * 1.18, width = 2.1, spine = 0.28, segU = 38, segV = 8 } = {}) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segU; i++) {
    const u = i / segU;
    const a = (u - 0.5) * arc;
    const taper = Math.pow(Math.sin(Math.PI * u), 0.62);
    const w = width * taper;
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j <= segV; j++) {
      const v = j / segV; // 0 inner -> 1 outer
      const r = radius + (v - 0.5) * w;
      const zBulge = Math.sin(Math.PI * v) * spine * taper;
      pos.push(sa * r, ca * r, zBulge);
      uv.push(u, v);
    }
  }
  for (let i = 0; i < segU; i++) {
    for (let j = 0; j < segV; j++) {
      const a = i * (segV + 1) + j, b = a + 1, c = a + segV + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// 3D Chiseled hexagonal crystal prism for Aegis shatter
function makeCrystalShardGeo() {
  const sides = 6;
  const pos = [];
  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz) => { pos.push(ax, ay, az, bx, by, bz, cx, cy, cz); };
  const ringLo = [], ringHi = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU;
    const r = i % 2 === 0 ? 0.22 : 0.16;
    ringLo.push([Math.cos(a) * r, -0.36, Math.sin(a) * r * 0.72]);
    ringHi.push([Math.cos(a) * r * 0.85, 0.34, Math.sin(a) * r * 0.62]);
  }
  for (let i = 0; i < sides; i++) {
    const ni = (i + 1) % sides;
    const L0 = ringLo[i], L1 = ringLo[ni], H0 = ringHi[i], H1 = ringHi[ni];
    pushTri(0, -0.78, 0, L1[0], L1[1], L1[2], L0[0], L0[1], L0[2]);
    pushTri(L0[0], L0[1], L0[2], L1[0], L1[1], L1[2], H1[0], H1[1], H1[2]);
    pushTri(L0[0], L0[1], L0[2], H1[0], H1[1], H1[2], H0[0], H0[1], H0[2]);
    pushTri(H0[0], H0[1], H0[2], H1[0], H1[1], H1[2], 0, 0.88, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// Curved geodesic shield dome cap facing +Z
function makeAegisDomeGeo(radius = 3.55, capAngle = 0.84, rings = 7, segs = 24) {
  const pos = [];
  const pt = (ri, si) => {
    const phi = (ri / rings) * capAngle;
    const th = (si / segs) * TAU;
    const sp = Math.sin(phi), cp = Math.cos(phi);
    return [Math.sin(th) * sp * radius, Math.cos(th) * sp * radius, (cp - Math.cos(capAngle)) * radius * 1.15];
  };
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const p00 = pt(r, s), p01 = pt(r, s + 1), p10 = pt(r + 1, s), p11 = pt(r + 1, s + 1);
      if (r > 0) pos.push(...p00, ...p10, ...p01);
      pos.push(...p01, ...p10, ...p11);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function createSerpentRiotFx({
  heightAt = () => 0,
  fog = { colour: [0.070, 0.118, 0.112], density: 0.0072 },
  sun = new THREE.Vector3(0.38, 0.82, 0.42).normalize(),
  slashBlade = null, // optional posed sword marker for the playable character trial
  seed = 41,
} = {}) {
  const rng = mulberry32(seed * 613 + 29);
  const object = new THREE.Group();
  object.name = 'serpentRiotFx';

  const fogVec = fog.colour.isVector3 ? fog.colour.clone() : new THREE.Vector3(...fog.colour);
  const fogD = { value: fog.density ?? 0.0072 };

  const subFx = createRebirthFx({ fog: { colour: fogVec, density: fogD.value } });
  const waves = createVfxWaves({ heightAt, fog: { colour: fogVec, density: fogD.value }, seed: seed * 17 + 3 });
  const aftermath = createVfxAftermath({ heightAt, fog: { colour: fogVec, density: fogD.value }, seed: seed * 29 + 7 });
  object.add(subFx.object, waves.object, aftermath.object);

  // ---- Shared 1: Broken-earth trench & star-crater plane
  const earth = brokenEarth();
  const earthU = {
    ...earthUniforms(earth),
    uMode: { value: 0 }, uProgress: { value: 0 }, uHeat: { value: 0 },
    uFade: { value: 0 }, uTime: { value: 0 }, uR: { value: 8.2 },
    uSeam: { value: col(RIOT_LOOK.seamDark) }, uScorch: { value: col(RIOT_LOOK.scorch) },
    uAbyss: { value: col(RIOT_LOOK.abyss) }, uGoldHot: { value: col(RIOT_LOOK.whiteHot) },
    uGold: { value: col(RIOT_LOOK.gold) }, uEmerald: { value: col(RIOT_LOOK.emerald) },
  };
  const earthMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 30, 1, 1).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: earthU, vertexShader: RIOT_EARTH_VS, fragmentShader: RIOT_EARTH_FS,
      ...premulOver({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    }),
  );
  earthMesh.position.y = 0.03;
  earthMesh.renderOrder = 1;
  earthMesh.frustumCulled = false;
  earthMesh.visible = false;
  object.add(earthMesh);

  // ---- Shared 2: Heaved broken-earth stone slabs
  const plateU = {
    ...earthUniforms(earth),
    uT: { value: -1 }, uSettle: { value: 0 }, uSink: { value: 0 },
    uSun: { value: sun.clone() }, uSide: { value: col(RIOT_LOOK.plateSide) },
    uSeamHot: { value: col(RIOT_LOOK.gold) }, uTint: { value: col(RIOT_LOOK.mintHot) },
    uGlow: { value: 0 }, uHeat: { value: 0 },
  };
  const platesMesh = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.ShaderMaterial({ uniforms: plateU, vertexShader: PLATE_VS, fragmentShader: PLATE_FS }),
  );
  platesMesh.frustumCulled = false;
  platesMesh.visible = false;
  object.add(platesMesh);

  let plateLayout = null;
  function buildPlates(mode) {
    plateLayout = mode;
    let cells = [];
    if (mode === 'trench') {
      // Gather real broken-earth Voronoi slabs along the z = -9..+11 slash corridor (flanking both sides)
      for (const zc of [-7.5, -3.5, 0.5, 4.5, 8.5]) {
        const sub = earth.platesAround(0, zc, 0.45, 2.55);
        for (const c of sub) {
          if (Math.abs(c.cx) < 2.4 && c.cz > -9.2 && c.cz < 11.2) cells.push(c);
        }
      }
      cells = cells.slice(0, 42);
    } else {
      const [rMin, rMax] = mode === 'meteor' ? [0.75, 5.4] : [0.9, 4.6];
      cells = earth.platesAround(0, 0, rMin, rMax);
    }
    if (!cells.length) { platesMesh.userData.ready = false; return; }
    const rP = mulberry32(mode === 'trench' ? 303 : mode === 'meteor' ? 509 : 701);
    const pos = [], nor = [], pl = [], kind = [], ea = [], idx = [];
    const addV = (x, y, z, nx, ny, nz, cx, cz, when, d1, d2, side, gy, down, ex, ez) => {
      pos.push(x, y, z); nor.push(nx, ny, nz); pl.push(cx, cz, when, d1); kind.push(d2, side, gy, down); ea.push(ex, ez);
      return pos.length / 3 - 1;
    };
    for (const cell of cells) {
      const cx = cell.cx, cz = cell.cz;
      const when = mode === 'trench'
        ? clamp((cz + 9.2) / 20.5, 0, 1) * 0.62 + rP() * 0.03
        : 0.015 + clamp(Math.hypot(cx, cz) / 5.4, 0, 1) * 0.14 + rP() * 0.035;
      const gap = 0.035;
      const pts = cell.pts.map(([x, z]) => {
        const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz) || 1, k = Math.max(0, d - gap) / d;
        return [cx + dx * k, cz + dz * k, x, z];
      });
      const gy = heightAt(cx, cz) + 0.02;
      const th = 0.12 + rP() * 0.16, top = gy + th, foot = gy - 0.54;
      const d1 = rP(), d2 = rP();
      const t0 = pos.length / 3;
      addV(cx, top, cz, 0, 1, 0, cx, cz, when, d1, d2, 0, gy, 0, cx, cz);
      pts.forEach(([x, z, ex, ez]) => addV(x, top, z, 0, 1, 0, cx, cz, when, d1, d2, 0, gy, 0, ex, ez));
      for (let k = 0; k < pts.length; k++) idx.push(t0, t0 + 1 + (k + 1) % pts.length, t0 + 1 + k);
      for (let k = 0; k < pts.length; k++) {
        const [ax, az] = pts[k], [bx, bz] = pts[(k + 1) % pts.length];
        let nx = bz - az, nz = -(bx - ax);
        const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
        if (nx * (ax - cx) + nz * (az - cz) < 0) { nx = -nx; nz = -nz; }
        const a = addV(ax, top, az, nx, 0, nz, cx, cz, when, d1, d2, 1, gy, 0, 0, 0);
        const b = addV(bx, top, bz, nx, 0, nz, cx, cz, when, d1, d2, 1, gy, 0, 0, 0);
        const c = addV(ax, foot, az, nx, 0, nz, cx, cz, when, d1, d2, 1, gy, 1, 0, 0);
        const d = addV(bx, foot, bz, nx, 0, nz, cx, cz, when, d1, d2, 1, gy, 1, 0, 0);
        idx.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aPlate', new THREE.Float32BufferAttribute(pl, 4));
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 4));
    g.setAttribute('aEarth', new THREE.Float32BufferAttribute(ea, 2));
    g.setIndex(idx);
    platesMesh.geometry.dispose();
    platesMesh.geometry = g;
    platesMesh.userData.ready = idx.length > 0;
  }
  earth.ready.then(() => { if (plateLayout) buildPlates(plateLayout); });

  // ---- Shared 3: Natural Depth-Sorted Cloud & Smoke Pool (NormalBlending, soft domain-warped wisps, zero hard blobs!)
  const MAX_PLUMES = 96;
  const plumeBase = new THREE.PlaneGeometry(1.0, 1.0, 1, 1);
  const plumeGeo = new THREE.InstancedBufferGeometry();
  plumeGeo.index = plumeBase.index;
  plumeGeo.attributes.position = plumeBase.attributes.position;
  const plumePosArr = new Float32Array(MAX_PLUMES * 4);
  const plumeStArr = new Float32Array(MAX_PLUMES * 4);
  const plumeShArr = new Float32Array(MAX_PLUMES * 4);
  plumeGeo.setAttribute('iPos', new THREE.InstancedBufferAttribute(plumePosArr, 4).setUsage(THREE.DynamicDrawUsage));
  plumeGeo.setAttribute('iState', new THREE.InstancedBufferAttribute(plumeStArr, 4).setUsage(THREE.DynamicDrawUsage));
  plumeGeo.setAttribute('iShape', new THREE.InstancedBufferAttribute(plumeShArr, 4).setUsage(THREE.DynamicDrawUsage));
  plumeGeo.instanceCount = 0;

  const cloudTex = makeNaturalCloudSheet();
  const plumeU = {
    uCloudMap: { value: cloudTex },
    uT: { value: 0 },
    uFogD: fogD,
    uTrenchMode: { value: 0 },
    uCoreAt: { value: new THREE.Vector3(0, 2.5, 0) },
    uFog: { value: fogVec },
    uDarkBelly: { value: new THREE.Vector3(0.042, 0.088, 0.072) },
    uDarkTop: { value: new THREE.Vector3(0.20, 0.34, 0.28) },
    uMistCol: { value: new THREE.Vector3(0.50, 0.66, 0.56) },
    uEmerald: { value: col(RIOT_LOOK.emerald) },
    uGold: { value: col(RIOT_LOOK.gold) },
    uHeart: { value: col(RIOT_LOOK.whiteHot) },
  };
  const plumeMat = new THREE.ShaderMaterial({
    uniforms: plumeU, vertexShader: NATURAL_SMOKE_VS, fragmentShader: NATURAL_SMOKE_FS,
    ...darkLayer(),
  });
  const plumeMesh = new THREE.Mesh(plumeGeo, plumeMat);
  plumeMesh.renderOrder = 5;
  plumeMesh.frustumCulled = false;
  plumeMesh.visible = false;
  object.add(plumeMesh);
  const plumes = [];

  function spawnPlume(x, y, z, vx, vy, vz, {
    r0 = 3.2, r1 = 7.4, life = 2.6, heat = 1.15, alpha = 0.30,
    drag = 1.45, rise = 0.85, stretch = 1.35, shade = 0.0, align = 0, spinV = null,
  } = {}) {
    if (plumes.length >= MAX_PLUMES) plumes.shift();
    plumes.push({
      x, y, z, vx, vy, vz, r0, r1, life, t: 0, heat, alpha, drag, rise,
      stretch, shade, align, tile: Math.floor(rng() * 4),
      spin: rng() * TAU, spinV: spinV ?? (rng() - 0.5) * 0.32,
      turb: rng() * TAU, d2: 0,
    });
  }

  // ---- Shared 4: Dual-Pass Stepped Anime Spikes (Dark Obsidian Shadow Spikes + Bright HDR Gold-Emerald Spikes)
  const MAX_SPIKES = 56;
  const spikeQuad = new THREE.PlaneGeometry(1, 1, 1, 4);
  spikeQuad.translate(0, 0.5, 0);
  const spDirArr = new Float32Array(MAX_SPIKES * 4);
  const spTimArr = new Float32Array(MAX_SPIKES * 4);
  const spikeInstGeo = new THREE.InstancedBufferGeometry();
  spikeInstGeo.index = spikeQuad.index;
  spikeInstGeo.attributes.position = spikeQuad.attributes.position;
  spikeInstGeo.setAttribute('aDirLen', new THREE.InstancedBufferAttribute(spDirArr, 4).setUsage(THREE.DynamicDrawUsage));
  spikeInstGeo.setAttribute('aTiming', new THREE.InstancedBufferAttribute(spTimArr, 4).setUsage(THREE.DynamicDrawUsage));
  spikeInstGeo.instanceCount = 0;

  const makeSpikeUniforms = (darkPass) => ({
    uT: { value: 0 },
    uInward: { value: 0 },
    uOrigin: { value: new THREE.Vector3(0, 1.5, 0) },
    uHeart: { value: col(RIOT_LOOK.whiteHot) },
    uGold: { value: col(RIOT_LOOK.gold) },
    uEmerald: { value: col(RIOT_LOOK.emerald) },
    uAbyss: { value: col(RIOT_LOOK.abyss) },
    uGain: { value: 1 },
    uDarkPass: { value: darkPass },
  });
  const darkSpikeU = makeSpikeUniforms(1);
  const brightSpikeU = makeSpikeUniforms(0);
  const darkSpikeMesh = new THREE.Mesh(spikeInstGeo, new THREE.ShaderMaterial({
    uniforms: darkSpikeU, vertexShader: SPIKE_VS, fragmentShader: SPIKE_FS, ...darkLayer({ side: THREE.DoubleSide }),
  }));
  darkSpikeMesh.renderOrder = 3;
  darkSpikeMesh.frustumCulled = false;
  darkSpikeMesh.visible = false;
  object.add(darkSpikeMesh);

  const brightSpikeMesh = new THREE.Mesh(spikeInstGeo, new THREE.ShaderMaterial({
    uniforms: brightSpikeU, vertexShader: SPIKE_VS, fragmentShader: SPIKE_FS, ...additive({ side: THREE.DoubleSide }),
  }));
  brightSpikeMesh.renderOrder = 8;
  brightSpikeMesh.frustumCulled = false;
  brightSpikeMesh.visible = false;
  object.add(brightSpikeMesh);

  function configureSpikes(origin, count, fn) {
    const n = Math.min(count, MAX_SPIKES);
    for (let i = 0; i < n; i++) {
      const s = fn(i, n);
      spDirArr[i * 4] = s.dx; spDirArr[i * 4 + 1] = s.dy; spDirArr[i * 4 + 2] = s.dz; spDirArr[i * 4 + 3] = s.len;
      spTimArr[i * 4] = s.delay; spTimArr[i * 4 + 1] = s.w; spTimArr[i * 4 + 2] = s.travel; spTimArr[i * 4 + 3] = s.tone;
    }
    spikeInstGeo.attributes.aDirLen.needsUpdate = true;
    spikeInstGeo.attributes.aTiming.needsUpdate = true;
    spikeInstGeo.instanceCount = n;
    darkSpikeU.uOrigin.value.copy(origin);
    brightSpikeU.uOrigin.value.copy(origin);
    darkSpikeMesh.visible = true;
    brightSpikeMesh.visible = true;
  }

  // ---- Shared 5: Bouncing 3D Rocks (for slash, cataclysmic meteor)
  const MAX_ROCKS = 54;
  const rockGeo = new THREE.IcosahedronGeometry(0.48, 0);
  {
    const rp = rockGeo.attributes.position, rv = new THREE.Vector3(), rrk = mulberry32(93);
    for (let i = 0; i < rp.count; i++) {
      rv.fromBufferAttribute(rp, i);
      rv.multiplyScalar(0.80 + 0.36 * ((Math.sin(rv.x * 13 + rv.y * 7 + rv.z * 19) * 0.5 + 0.5) * 0.7 + rrk() * 0.3));
      rp.setXYZ(i, rv.x, rv.y, rv.z);
    }
    rockGeo.computeVertexNormals();
  }
  const rockMesh = new THREE.InstancedMesh(rockGeo, new THREE.ShaderMaterial({
    uniforms: { uSun: { value: sun.clone() } }, vertexShader: ROCK_VS, fragmentShader: ROCK_FS,
  }), MAX_ROCKS);
  rockMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rockMesh.frustumCulled = false;
  rockMesh.count = 0;
  {
    const cTmp = new THREE.Color();
    for (let i = 0; i < MAX_ROCKS; i++) rockMesh.setColorAt(i, cTmp.set(RIOT_LOOK.rock[i % RIOT_LOOK.rock.length]));
    rockMesh.instanceColor.needsUpdate = true;
  }
  object.add(rockMesh);
  const rocks = [];
  const tmpMat = new THREE.Matrix4(), tmpPos = new THREE.Vector3(), tmpQuat = new THREE.Quaternion(), tmpEuler = new THREE.Euler(), tmpScl = new THREE.Vector3();

  function spawnRock(x, y, z, vx, vy, vz, size, life = 2.6) {
    if (rocks.length >= MAX_ROCKS) return;
    rocks.push({
      x, y, z, vx, vy, vz, size, life, t: 0,
      rx: rng() * TAU, ry: rng() * TAU, rz: rng() * TAU,
      rvx: (rng() - 0.5) * 9, rvy: (rng() - 0.5) * 9, rvz: (rng() - 0.5) * 9,
    });
  }

  // ---- Shared 6: Delicate Instanced Cinders & Small Cursed Leaves (280 instances, 1 draw)
  const MAX_CINDERS = 280;
  const cinBase = new THREE.PlaneGeometry(2, 2, 1, 2);
  const cinGeo = new THREE.InstancedBufferGeometry();
  cinGeo.index = cinBase.index;
  cinGeo.attributes.position = cinBase.attributes.position;
  const cinPos = new Float32Array(MAX_CINDERS * 4);
  const cinDir = new Float32Array(MAX_CINDERS * 4);
  const cinLook = new Float32Array(MAX_CINDERS * 4);
  cinGeo.setAttribute('iPos', new THREE.InstancedBufferAttribute(cinPos, 4).setUsage(THREE.DynamicDrawUsage));
  cinGeo.setAttribute('iDir', new THREE.InstancedBufferAttribute(cinDir, 4).setUsage(THREE.DynamicDrawUsage));
  cinGeo.setAttribute('iLook', new THREE.InstancedBufferAttribute(cinLook, 4).setUsage(THREE.DynamicDrawUsage));
  cinGeo.instanceCount = 0;
  const cinderMesh = new THREE.Mesh(cinGeo, new THREE.ShaderMaterial({
    uniforms: {
      uJade: { value: col(RIOT_LOOK.jade) },
      uEmerald: { value: col(RIOT_LOOK.emerald) },
      uGold: { value: col(RIOT_LOOK.gold) },
      uHeart: { value: col(RIOT_LOOK.whiteHot) },
    },
    vertexShader: CINDER_VS, fragmentShader: CINDER_FS,
    ...premulOver({ side: THREE.DoubleSide }),
  }));
  cinderMesh.renderOrder = 7;
  cinderMesh.frustumCulled = false;
  cinderMesh.visible = false;
  object.add(cinderMesh);
  const cinders = [];

  function spawnCinder(x, y, z, vx, vy, vz, { size = 0.13, life = 1.9, glow = 1, drag = 1.2, rise = 1.1 } = {}) {
    if (cinders.length >= MAX_CINDERS) return;
    cinders.push({
      x, y, z, vx, vy, vz, size, life, t: 0, glow, drag, rise,
      tone: rng(), spin: rng() * TAU, spinV: (rng() - 0.5) * 11,
    });
  }

  // ---- Shared 7: Dual-colour forked lightning pool (1 draw)
  const MAX_BOLT_SEGS = 280;
  const boltBase = new THREE.PlaneGeometry(2, 1, 1, 1);
  boltBase.translate(0, 0.5, 0);
  const boltGeo = new THREE.InstancedBufferGeometry();
  boltGeo.index = boltBase.index;
  boltGeo.attributes.position = boltBase.attributes.position;
  const boltA = new Float32Array(MAX_BOLT_SEGS * 4);
  const boltB = new Float32Array(MAX_BOLT_SEGS * 4);
  boltGeo.setAttribute('iA', new THREE.InstancedBufferAttribute(boltA, 4).setUsage(THREE.DynamicDrawUsage));
  boltGeo.setAttribute('iB', new THREE.InstancedBufferAttribute(boltB, 4).setUsage(THREE.DynamicDrawUsage));
  boltGeo.instanceCount = 0;
  const boltMesh = new THREE.Mesh(boltGeo, new THREE.ShaderMaterial({
    uniforms: {
      uHeart: { value: col(RIOT_LOOK.whiteHot) },
      uGold: { value: col(RIOT_LOOK.gold) },
      uEmerald: { value: col(RIOT_LOOK.emerald) },
    },
    vertexShader: BOLT_VS, fragmentShader: BOLT_FS, ...additive(),
  }));
  boltMesh.renderOrder = 9;
  boltMesh.frustumCulled = false;
  object.add(boltMesh);
  const bolts = [];

  function addBolt(ax, ay, az, bx, by, bz, { width = 0.24, life = 0.36, emerald = false, segs = 12, jag = 0.65, branches = 2 } = {}) {
    const segList = [];
    const buildChain = (x0, y0, z0, x1, y1, z1, n, w, jg) => {
      let px = x0, py = y0, pz = z0;
      for (let i = 1; i <= n; i++) {
        const f = i / n, env = Math.sin(Math.PI * f);
        const nx = i === n ? x1 : mix(x0, x1, f) + (rng() - 0.5) * 2 * jg * env;
        const ny = i === n ? y1 : Math.max(0.08, mix(y0, y1, f) + (rng() - 0.5) * 1.4 * jg * env);
        const nz = i === n ? z1 : mix(z0, z1, f) + (rng() - 0.5) * 2 * jg * env;
        segList.push([px, py, pz, nx, ny, nz, w * (1 - 0.32 * f)]);
        px = nx; py = ny; pz = nz;
      }
    };
    buildChain(ax, ay, az, bx, by, bz, segs, width, jag);
    for (let b = 0; b < branches; b++) {
      const pick = segList[Math.floor((0.2 + 0.55 * rng()) * segList.length)];
      if (!pick) continue;
      const sx = pick[3], sy = pick[4], sz = pick[5];
      buildChain(
        sx, sy, sz,
        sx + (rng() - 0.5) * 3.6, Math.max(0.1, sy + (rng() - 0.6) * 2.6), sz + (rng() - 0.5) * 3.6,
        5, width * 0.52, jag * 0.6,
      );
    }
    bolts.push({ t: 0, life, emerald, segList });
  }

  // Shared rune pictures & emerald-gold look for sacred seals
  const runeLook = { core: RIOT_LOOK.whiteHot, main: RIOT_LOOK.gold, deep: RIOT_LOOK.emerald };
  const runeTexGround = runeCirclePicture('ground', { size: 1024, seed: 47 });
  const runeTexSky = runeCirclePicture('sky', { size: 1024, seed: 59 });

  // =========================================================================
  // ULTIMATE 1: `slash` — คลื่นฟันผ่าปฐพี (Ground-Cleaving Dark-Backed Blade)
  // =========================================================================
  const slashGroup = new THREE.Group();
  slashGroup.visible = false;
  object.add(slashGroup);

  const makeSoulerMat = (dark, kind = 0) => new THREE.ShaderMaterial({
    uniforms: {
      uT: { value: 0 }, uErode: { value: 0 }, uDark: { value: dark }, uGain: { value: 1 }, uFlow: { value: 5.2 }, uKind: { value: kind },
      uAbyss: { value: col(RIOT_LOOK.abyss) }, uObsidian: { value: col(RIOT_LOOK.obsidian) },
      uEmerald: { value: col(RIOT_LOOK.emerald) }, uGold: { value: col(RIOT_LOOK.gold) }, uHeart: { value: col(RIOT_LOOK.whiteHot) },
    },
    vertexShader: SOULER_VS, fragmentShader: SOULER_FS,
    ...(dark ? darkLayer({ side: THREE.DoubleSide }) : additive({ side: THREE.DoubleSide })),
  });

  // Main travelling vertical crescent wave (standing upright in Y-Z plane, tilted 14 deg diagonally)
  const slashRig = new THREE.Group();
  slashGroup.add(slashRig);
  const slashTilt = new THREE.Group();
  slashTilt.position.set(0, 3.55, 0);
  slashTilt.rotation.z = 0.24;
  slashRig.add(slashTilt);

  const slashDarkGeo = makeSoulerCrescentGeo({ radius: 5.05, arc: Math.PI * 1.18, width: 3.15, spine: 0.48, segU: 40, segV: 8 });
  const slashBrightGeo = makeSoulerCrescentGeo({ radius: 4.95, arc: Math.PI * 1.08, width: 2.35, spine: 0.34, segU: 40, segV: 8 });
  const slashDarkMat = makeSoulerMat(1, 1);
  const slashBrightMat = makeSoulerMat(0, 1);

  // Rz(+PI/2) then Ry(+PI/2) maps local nose (0,+r,0) -> (0,0,+r) and horns (±r,0,0) -> (0,±r,0)
  const slashDarkMesh = new THREE.Mesh(slashDarkGeo, slashDarkMat);
  slashDarkMesh.rotation.order = 'ZYX';
  slashDarkMesh.rotation.set(0, Math.PI / 2, Math.PI / 2);
  slashDarkMesh.position.set(0, 0, -0.38);
  slashDarkMesh.renderOrder = 3;
  slashDarkMesh.frustumCulled = false;
  slashTilt.add(slashDarkMesh);

  const slashBrightMesh = new THREE.Mesh(slashBrightGeo, slashBrightMat);
  slashBrightMesh.rotation.order = 'ZYX';
  slashBrightMesh.rotation.set(0, Math.PI / 2, Math.PI / 2);
  slashBrightMesh.renderOrder = 7;
  slashBrightMesh.frustumCulled = false;
  slashTilt.add(slashBrightMesh);

  // Secondary cross-wake crescent skimming diagonally across the lower flank
  const flankTilt = new THREE.Group();
  flankTilt.position.set(0, 2.2, -0.55);
  flankTilt.rotation.z = -0.68;
  slashRig.add(flankTilt);
  const flankBrightMat = makeSoulerMat(0, 1);
  const flankMesh = new THREE.Mesh(
    makeSoulerCrescentGeo({ radius: 3.35, arc: Math.PI * 0.98, width: 1.55, spine: 0.24, segU: 30, segV: 6 }),
    flankBrightMat,
  );
  flankMesh.rotation.order = 'ZYX';
  flankMesh.rotation.set(0, Math.PI / 2, Math.PI / 2);
  flankMesh.renderOrder = 7;
  flankMesh.frustumCulled = false;
  flankTilt.add(flankMesh);

  const bladeRelease = new THREE.Vector3();
  if (slashBlade) {
    // Local +Y is the nose of a crescent. Map it to forward +Z and local X to
    // vertical before tilting the two cutting planes about their shared nose.
    for (const mesh of [slashDarkMesh, slashBrightMesh, flankMesh]) {
      mesh.rotation.set(0, Math.PI / 2, Math.PI / 2, 'YXZ');
    }
    slashTilt.position.set(0, 0, -4.95);
    flankTilt.position.set(0, 0, -3.35);
    slashTilt.rotation.z = 0.72;
    flankTilt.rotation.z = -0.72;
  }

  // =========================================================================
  // ULTIMATE 2: `implosion` — ลูกพลังสูญญากาศ (Vacuum Orb + Impact Frame)
  // =========================================================================
  const impGroup = new THREE.Group();
  impGroup.visible = false;
  object.add(impGroup);

  const voidOrbMat = new THREE.ShaderMaterial({
    uniforms: {
      uT: { value: 0 }, uTight: { value: 0 }, uShow: { value: 0 },
      uAbyss: { value: col(RIOT_LOOK.abyss) }, uEmerald: { value: col(RIOT_LOOK.emerald) },
      uGold: { value: col(RIOT_LOOK.gold) }, uHeart: { value: col(RIOT_LOOK.whiteHot) },
    },
    vertexShader: VOID_ORB_VS, fragmentShader: VOID_ORB_FS,
    ...darkLayer(),
  });
  const voidOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 3), voidOrbMat);
  voidOrb.position.set(0, 4.6, 0);
  voidOrb.renderOrder = 8;
  voidOrb.frustumCulled = false;
  impGroup.add(voidOrb);

  const impRune = createRuneCircle({ picture: runeTexSky, look: runeLook, radius: 3.9, split: RUNE_SPLITS.sky });
  impRune.position.set(0, 4.6, 0);
  impRune.rotation.x = 0.52;
  impRune.rotation.z = -0.28;
  impRune.renderOrder = 3;
  impGroup.add(impRune);

  // 3 intersecting 3D spherical Gyro-Slash arcs on detonation (tilted in 3D, never flat horizontal rings!)
  const gyroGeo = makeSoulerCrescentGeo({ radius: 1.0, arc: Math.PI * 1.55, width: 0.42, spine: 0.08, segU: 40, segV: 6 });
  const gyroArcs = [
    [0.68, 0.25, 0.55],
    [-0.74, 1.15, -0.62],
    [1.22, -0.85, 0.35],
  ].map(([rx, ry, rz]) => {
    const mDark = makeSoulerMat(1);
    const mBright = makeSoulerMat(0);
    const g = new THREE.Group();
    g.position.set(0, 4.6, 0);
    g.rotation.set(rx, ry, rz);
    const md = new THREE.Mesh(gyroGeo, mDark);
    md.scale.setScalar(1.06);
    md.renderOrder = 3;
    md.frustumCulled = false;
    const mb = new THREE.Mesh(gyroGeo, mBright);
    mb.renderOrder = 7;
    mb.frustumCulled = false;
    g.add(md, mb);
    impGroup.add(g);
    return { group: g, dark: mDark, bright: mBright, rx, ry, rz };
  });

  // =========================================================================
  // ULTIMATE 3: `shatter` — เกราะมรกตแตกสลาย (Crystal Aegis Reflect & Shatter)
  // =========================================================================
  const shatterGroup = new THREE.Group();
  shatterGroup.visible = false;
  object.add(shatterGroup);

  const aegisMat = new THREE.ShaderMaterial({
    uniforms: {
      uT: { value: 0 }, uBuild: { value: 0 }, uCrack: { value: 0 }, uHitGlow: { value: 0 },
      uAbyss: { value: col(RIOT_LOOK.abyss) }, uJade: { value: col(RIOT_LOOK.jade) },
      uEmerald: { value: col(RIOT_LOOK.emerald) }, uGold: { value: col(RIOT_LOOK.gold) },
      uHeart: { value: col(RIOT_LOOK.whiteHot) },
    },
    vertexShader: AEGIS_VS, fragmentShader: AEGIS_FS,
    ...darkLayer({ side: THREE.DoubleSide }),
  });
  const aegisDome = new THREE.Mesh(makeAegisDomeGeo(3.55, 0.86, 7, 26), aegisMat);
  aegisDome.position.set(0, 3.6, 0.8);
  aegisDome.renderOrder = 5;
  aegisDome.frustumCulled = false;
  shatterGroup.add(aegisDome);

  const aegisRune = createRuneCircle({ picture: runeTexSky, look: runeLook, radius: 3.15, split: RUNE_SPLITS.sky });
  aegisRune.rotation.x = Math.PI / 2;
  aegisRune.position.set(0, 3.6, 1.95);
  aegisRune.renderOrder = 6;
  shatterGroup.add(aegisRune);

  // 88 Instanced 3D Crystal Shards with physics & floor bounce
  const MAX_SHARDS = 88;
  const shardGeo = makeCrystalShardGeo();
  const shPosArr = new Float32Array(MAX_SHARDS * 4);
  const shRotArr = new Float32Array(MAX_SHARDS * 4);
  const shToneArr = new Float32Array(MAX_SHARDS * 4);
  shardGeo.setAttribute('iPos', new THREE.InstancedBufferAttribute(shPosArr, 4).setUsage(THREE.DynamicDrawUsage));
  shardGeo.setAttribute('iRot', new THREE.InstancedBufferAttribute(shRotArr, 4).setUsage(THREE.DynamicDrawUsage));
  shardGeo.setAttribute('iTone', new THREE.InstancedBufferAttribute(shToneArr, 4).setUsage(THREE.DynamicDrawUsage));
  const shardMesh = new THREE.InstancedMesh(shardGeo, new THREE.ShaderMaterial({
    uniforms: {
      uSun: { value: sun.clone() },
      uAbyss: { value: col(RIOT_LOOK.abyss) }, uJade: { value: col(RIOT_LOOK.jade) },
      uEmerald: { value: col(RIOT_LOOK.emerald) }, uGold: { value: col(RIOT_LOOK.gold) },
      uHeart: { value: col(RIOT_LOOK.whiteHot) },
    },
    vertexShader: SHARD_VS, fragmentShader: SHARD_FS,
    transparent: true, depthWrite: true,
  }), MAX_SHARDS);
  shardMesh.renderOrder = 6;
  shardMesh.frustumCulled = false;
  shardMesh.count = 0;
  shatterGroup.add(shardMesh);
  const shards = [];

  // Counter-slash crescents unleashed when the Aegis shatters
  const counterSlashes = [0.62, -0.68].map((roll) => {
    const mD = makeSoulerMat(1, 1), mB = makeSoulerMat(0, 1);
    const g = new THREE.Group();
    g.position.set(0, 3.6, 1.4);
    g.rotation.z = roll;
    const md = new THREE.Mesh(slashDarkGeo, mD);
    md.rotation.order = 'ZYX'; md.rotation.set(0, Math.PI / 2, Math.PI / 2);
    md.scale.setScalar(0.85); md.renderOrder = 3; md.frustumCulled = false;
    const mb = new THREE.Mesh(slashBrightGeo, mB);
    mb.rotation.order = 'ZYX'; mb.rotation.set(0, Math.PI / 2, Math.PI / 2);
    mb.scale.setScalar(0.82); mb.renderOrder = 7; mb.frustumCulled = false;
    g.add(md, mb);
    shatterGroup.add(g);
    return { group: g, dark: mD, bright: mB };
  });

  // =========================================================================
  // ULTIMATE 4: `meteor` — หอกอุกกาบาตทมิฬ (Oblique Meteor Spear & Dark Plume)
  // =========================================================================
  const meteorGroup = new THREE.Group();
  meteorGroup.visible = false;
  object.add(meteorGroup);

  const RIFT_POS = new THREE.Vector3(-11.5, 21.0, -7.5);
  const METEOR_DIR = new THREE.Vector3(11.5, -21.0, 7.5).normalize(); // ~55 deg steep diagonal

  // Sky Rift (dark abyssal tear + blazing gold-emerald crescent lips)
  const riftGroup = new THREE.Group();
  riftGroup.position.copy(RIFT_POS);
  riftGroup.lookAt(0, 0, 0);
  const riftDarkMat = makeSoulerMat(1, 0);
  const riftBrightMat = makeSoulerMat(0, 0);
  const riftGeo = makeSoulerCrescentGeo({ radius: 3.4, arc: Math.PI * 1.65, width: 1.85, spine: 0.25, segU: 34, segV: 6 });
  const riftD = new THREE.Mesh(riftGeo, riftDarkMat); riftD.scale.set(1.35, 0.65, 1.0); riftD.renderOrder = 3; riftD.frustumCulled = false;
  const riftB = new THREE.Mesh(riftGeo, riftBrightMat); riftB.scale.set(1.25, 0.55, 1.0); riftB.renderOrder = 7; riftB.frustumCulled = false;
  riftGroup.add(riftD, riftB);
  meteorGroup.add(riftGroup);

  // Target lock-on rune on stage floor
  const meteorRune = createRuneCircle({ picture: runeTexGround, look: runeLook, radius: 5.6, split: RUNE_SPLITS.ground });
  meteorRune.position.y = 0.05;
  meteorRune.renderOrder = 3;
  meteorGroup.add(meteorRune);

  // Colossal Cursed Obsidian-Gold Spear + Mach Wake Cone
  const spearRig = new THREE.Group();
  const spearMat = new THREE.ShaderMaterial({
    uniforms: {
      uT: { value: 0 }, uErode: { value: -0.1 }, uGlow: { value: 1.3 },
      uAbyss: { value: col(RIOT_LOOK.abyss) }, uEmerald: { value: col(RIOT_LOOK.emerald) },
      uGold: { value: col(RIOT_LOOK.gold) }, uHeart: { value: col(RIOT_LOOK.whiteHot) },
    },
    vertexShader: SPEAR_VS, fragmentShader: SPEAR_FS, transparent: true,
  });
  // Tapered 8.8m chiseled 6-sided war-spear pointing along -Y in local space, rotated so +Z of lookAt aligns tip!
  const spearBladeGeo = new THREE.ConeGeometry(0.62, 8.8, 6, 8, false);
  spearBladeGeo.rotateX(Math.PI / 2); // tip at +Z!
  spearBladeGeo.translate(0, 0, -2.6); // tip leads at z = +1.8, tail at z = -7.0
  const spearMesh = new THREE.Mesh(spearBladeGeo, spearMat);
  spearMesh.renderOrder = 6;
  spearMesh.frustumCulled = false;
  spearRig.add(spearMesh);

  // Mach wake cone trailing the spear during flight
  const wakeConeGeo = new THREE.ConeGeometry(2.35, 11.5, 18, 8, true);
  wakeConeGeo.rotateX(Math.PI / 2); // apex at +Z, open skirt toward -Z
  wakeConeGeo.translate(0, 0, -4.2);
  const wakeBrightMat = makeSoulerMat(0, 2);
  const wakeDarkMat = makeSoulerMat(1, 2);
  const wakeDarkMesh = new THREE.Mesh(wakeConeGeo, wakeDarkMat);
  wakeDarkMesh.scale.setScalar(1.14);
  wakeDarkMesh.renderOrder = 3;
  wakeDarkMesh.frustumCulled = false;
  const wakeBrightMesh = new THREE.Mesh(wakeConeGeo, wakeBrightMat);
  wakeBrightMesh.renderOrder = 7;
  wakeBrightMesh.frustumCulled = false;
  spearRig.add(wakeDarkMesh, wakeBrightMesh);
  meteorGroup.add(spearRig);

  // =========================================================================
  // RUNTIME STATE & UPDATE LOOP
  // =========================================================================
  const light = {
    at: new THREE.Vector3(0, 3, 0),
    col: new THREE.Vector3(1.0, 0.85, 0.42),
    power: 0,
    radius: 20,
  };
  const screen = {
    impact: 0,                       // 0..1 anime black-white Impact Frame strength
    center: new THREE.Vector3(0, 3, 0),
    refractR: 0,                     // 0..1.2 normalized screen radius of air-ripple wave
    refractW: 0.08,                  // wave band width
    refractAmp: 0,                   // UV refraction amplitude
    hitStop: 0,                      // brief simulation time-dilation factor (0 = normal, 1 = frozen)
  };
  let curMode = null;
  let clock = 0;
  let shake = 0;
  let flash = 0;
  const beat = {};
  const V = new THREE.Vector3(), V2 = new THREE.Vector3();

  function resetScreen() {
    screen.impact = 0;
    screen.center.set(0, 3, 0);
    screen.refractR = 0;
    screen.refractW = 0.08;
    screen.refractAmp = 0;
    screen.hitStop = 0;
  }

  function clear() {
    curMode = null;
    clock = 0;
    shake = 0;
    flash = 0;
    light.power = 0;
    resetScreen();
    subFx.clear();
    waves.clear();
    aftermath.clear();

    earthMesh.visible = false;
    platesMesh.visible = false;
    slashGroup.visible = false;
    impGroup.visible = false;
    shatterGroup.visible = false;
    meteorGroup.visible = false;
    darkSpikeMesh.visible = false;
    brightSpikeMesh.visible = false;
    spikeInstGeo.instanceCount = 0;

    plumes.length = 0;
    plumeGeo.instanceCount = 0;
    plumeMesh.visible = false;
    rocks.length = 0;
    rockMesh.count = 0;
    cinders.length = 0;
    cinGeo.instanceCount = 0;
    cinderMesh.visible = false;
    shards.length = 0;
    shardMesh.count = 0;
    bolts.length = 0;
    boltGeo.instanceCount = 0;
  }

  function play(mode) {
    clear();
    curMode = RIOT_MOVES[mode] ? mode : 'slash';
    plumeU.uTrenchMode.value = curMode === 'slash' ? 1 : 0;
    for (const k of Object.keys(beat)) delete beat[k];

    if (curMode === 'slash') {
      slashGroup.visible = true;
      earthMesh.visible = true;
      earthU.uMode.value = 0;
      earthU.uProgress.value = 0;
      earthU.uHeat.value = 0;
      earthU.uFade.value = 1;
      slashRig.visible = false;
      // Anticipation suction needles at z = -8.8
      configureSpikes(V.set(0, 2.7, -8.8), 28, (i, n) => {
        const a = (i / n) * TAU + rng() * 0.25, elev = (rng() - 0.35) * 0.9;
        return {
          dx: Math.cos(a) * Math.cos(elev), dy: Math.sin(elev), dz: Math.sin(a) * Math.cos(elev),
          len: 1.5 + rng() * 1.4, delay: rng(), w: 0.11 + rng() * 0.08, travel: 2.2 + rng() * 2.0,
          tone: i % 3 === 0 ? 0.85 : 0.12,
        };
      });
      darkSpikeU.uInward.value = 1;
      brightSpikeU.uInward.value = 1;
    } else if (curMode === 'implosion') {
      impGroup.visible = true;
      voidOrb.visible = true;
      impRune.visible = true;
      for (const g of gyroArcs) g.group.visible = false;
      earthMesh.visible = false;
      // Pre-seed cursed 3D curl-noise fluid streams on the floor so the vacuum orb sucks them upward!
      aftermath.fluid([0, 0.15, 0], {
        radius: 7.4, duration: 1.5, count: 145, speed: 1.8, swirl: 3.2,
        core: RIOT_LOOK.obsidian, mid: RIOT_LOOK.emerald, spray: RIOT_LOOK.goldHot,
        glowCol: RIOT_LOOK.gold, base: RIOT_LOOK.abyss, glow: 0.72, bedGlow: 0.85,
      });
      // Vacuum inward needles around (0, 4.6, 0)
      configureSpikes(V.set(0, 4.6, 0), 42, (i, n) => {
        const a = (i / n) * TAU + rng() * 0.2, elev = (rng() - 0.5) * 1.75;
        return {
          dx: Math.cos(a) * Math.cos(elev), dy: Math.sin(elev), dz: Math.sin(a) * Math.cos(elev),
          len: 1.8 + rng() * 1.8, delay: rng(), w: 0.10 + rng() * 0.09, travel: 3.5 + rng() * 3.2,
          tone: i % 5 === 0 ? -1.0 : (i % 2 === 0 ? 0.12 : 0.88),
        };
      });
      darkSpikeU.uInward.value = 1;
      brightSpikeU.uInward.value = 1;
    } else if (curMode === 'shatter') {
      shatterGroup.visible = true;
      aegisDome.visible = true;
      aegisRune.visible = true;
      aegisMat.uniforms.uBuild.value = 0.02;
      aegisMat.uniforms.uCrack.value = 0;
      aegisMat.uniforms.uHitGlow.value = 0;
      for (const cs of counterSlashes) cs.group.visible = false;
    } else if (curMode === 'meteor') {
      meteorGroup.visible = true;
      riftGroup.visible = true;
      meteorRune.visible = true;
      spearRig.visible = false;
      wakeDarkMesh.visible = true;
      wakeBrightMesh.visible = true;
      spearMat.uniforms.uErode.value = -0.1;
      earthMesh.visible = false;
      buildPlates('meteor');
    }
  }

  function stepPools(dt, camera) {
    plumeU.uT.value = clock;
    // 1. Natural depth-sorted cloud & smoke wisps
    const cx = camera ? camera.position.x : 0;
    const cy = camera ? camera.position.y : 6;
    const cz = camera ? camera.position.z : 20;
    const vm = camera ? camera.matrixWorldInverse.elements : null;

    for (let i = plumes.length - 1; i >= 0; i--) {
      const p = plumes[i];
      p.t += dt;
      if (p.t >= p.life) { plumes.splice(i, 1); continue; }
      const damp = Math.exp(-p.drag * dt);
      const curlX = Math.sin(clock * 1.15 + p.turb + p.y * 0.35) * 0.65;
      const curlZ = Math.cos(clock * 1.05 + p.turb * 1.3 + p.x * 0.35) * 0.65;
      p.vx = p.vx * damp + curlX * dt;
      p.vz = p.vz * damp + curlZ * dt;
      p.vy = p.vy * damp + p.rise * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.32, p.y + p.vy * dt);
      p.z += p.vz * dt;
      p.spin += p.spinV * dt;
      const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz;
      p.d2 = dx * dx + dy * dy + dz * dz;
    }

    if (plumes.length > 1) plumes.sort((a, b) => b.d2 - a.d2);

    for (let i = 0; i < plumes.length; i++) {
      const p = plumes[i];
      const u = p.t / p.life;
      const size = mix(p.r0, p.r1, 1 - Math.pow(1 - u, 1.85));
      const heat = p.heat * Math.pow(Math.max(0, 1 - u * 1.12), 1.35);
      const envA = smooth(0, 0.10, u) * Math.pow(Math.max(0, 1 - smooth(0.36, 1.0, u)), 1.12);
      const alpha = Math.min(0.66, p.alpha * 1.65) * envA;

      let moveAng = Math.sin(p.turb) * 0.18;
      if (p.align > 0 && vm) {
        const vxV = vm[0] * p.vx + vm[4] * p.vy + vm[8] * p.vz;
        const vyV = vm[1] * p.vx + vm[5] * p.vy + vm[9] * p.vz;
        if (vxV * vxV + vyV * vyV > 0.04) moveAng = mix(moveAng, Math.atan2(vyV, vxV), p.align);
      }

      plumePosArr[i * 4] = p.x;
      plumePosArr[i * 4 + 1] = p.y;
      plumePosArr[i * 4 + 2] = p.z;
      plumePosArr[i * 4 + 3] = size;

      plumeStArr[i * 4] = u;
      plumeStArr[i * 4 + 1] = heat;
      plumeStArr[i * 4 + 2] = p.spin;
      plumeStArr[i * 4 + 3] = alpha;

      plumeShArr[i * 4] = p.tile;
      plumeShArr[i * 4 + 1] = p.stretch;
      plumeShArr[i * 4 + 2] = moveAng;
      plumeShArr[i * 4 + 3] = p.shade;
    }

    plumeGeo.instanceCount = plumes.length;
    plumeMesh.visible = plumes.length > 0;
    if (plumes.length) {
      plumeGeo.attributes.iPos.needsUpdate = true;
      plumeGeo.attributes.iState.needsUpdate = true;
      plumeGeo.attributes.iShape.needsUpdate = true;
    }

    // 2. Bouncing rocks
    for (let i = rocks.length - 1; i >= 0; i--) {
      const r = rocks[i];
      r.t += dt;
      if (r.t >= r.life) { rocks.splice(i, 1); continue; }
      r.vy -= 19.5 * dt;
      r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
      const gy = heightAt(r.x, r.z) + r.size * 0.34;
      if (r.y < gy) {
        r.y = gy;
        r.vy = Math.abs(r.vy) * 0.36;
        r.vx *= 0.68; r.vz *= 0.68;
      }
      r.rx += r.rvx * dt; r.ry += r.rvy * dt; r.rz += r.rvz * dt;
      const shrink = 1 - smooth(r.life - 0.4, r.life, r.t);
      tmpPos.set(r.x, r.y, r.z);
      tmpEuler.set(r.rx, r.ry, r.rz);
      tmpQuat.setFromEuler(tmpEuler);
      tmpScl.setScalar(Math.max(0.001, r.size * shrink));
      tmpMat.compose(tmpPos, tmpQuat, tmpScl);
      rockMesh.setMatrixAt(i, tmpMat);
    }
    rockMesh.count = rocks.length;
    if (rocks.length) rockMesh.instanceMatrix.needsUpdate = true;

    // 3. Cinders & small leaves
    for (let i = cinders.length - 1; i >= 0; i--) {
      const c = cinders[i];
      c.t += dt;
      if (c.t >= c.life) { cinders.splice(i, 1); continue; }
      const u = c.t / c.life;
      const damp = Math.exp(-c.drag * dt);
      c.vx *= damp; c.vz *= damp; c.vy = c.vy * damp + c.rise * dt;
      c.x += c.vx * dt; c.y = Math.max(0.06, c.y + c.vy * dt); c.z += c.vz * dt;
      c.spin += c.spinV * dt;
      const a = smooth(0, 0.08, u) * (1 - smooth(0.68, 1.0, u));
      cinPos[i * 4] = c.x; cinPos[i * 4 + 1] = c.y; cinPos[i * 4 + 2] = c.z; cinPos[i * 4 + 3] = c.size;
      cinDir[i * 4] = c.vx; cinDir[i * 4 + 1] = c.vy; cinDir[i * 4 + 2] = c.vz; cinDir[i * 4 + 3] = c.spin;
      cinLook[i * 4] = c.tone; cinLook[i * 4 + 1] = c.glow; cinLook[i * 4 + 2] = a; cinLook[i * 4 + 3] = 0;
    }
    cinGeo.instanceCount = cinders.length;
    cinderMesh.visible = cinders.length > 0;
    if (cinders.length) {
      cinGeo.attributes.iPos.needsUpdate = true;
      cinGeo.attributes.iDir.needsUpdate = true;
      cinGeo.attributes.iLook.needsUpdate = true;
    }

    // 4. Crystal shards (tumbling + stage-floor bounce)
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i];
      s.t += dt;
      if (s.t >= s.life) { shards.splice(i, 1); continue; }
      const u = s.t / s.life;
      s.vy -= 17.5 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const gy = heightAt(s.x, s.z) + s.scale * 0.22;
      if (s.y < gy) {
        s.y = gy;
        s.vy = Math.abs(s.vy) * 0.44;
        s.vx *= 0.74; s.vz *= 0.74;
        s.rvx *= 0.7; s.rvy *= 0.7;
      }
      s.rx += s.rvx * dt; s.ry += s.rvy * dt; s.rz += s.rvz * dt;
      const diss = smooth(0.54, 1.0, u);
      shPosArr[i * 4] = s.x; shPosArr[i * 4 + 1] = s.y; shPosArr[i * 4 + 2] = s.z; shPosArr[i * 4 + 3] = s.scale;
      shRotArr[i * 4] = s.rx; shRotArr[i * 4 + 1] = s.ry; shRotArr[i * 4 + 2] = s.rz; shRotArr[i * 4 + 3] = diss;
      shToneArr[i * 4] = s.tone; shToneArr[i * 4 + 1] = 1.35 * (1 - u * 0.7); shToneArr[i * 4 + 2] = 1; shToneArr[i * 4 + 3] = 0;
    }
    shardMesh.count = shards.length;
    if (shards.length) {
      shardGeo.attributes.iPos.needsUpdate = true;
      shardGeo.attributes.iRot.needsUpdate = true;
      shardGeo.attributes.iTone.needsUpdate = true;
    }

    // 5. Dual-colour lightning bolts
    let sc = 0;
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.t += dt;
      if (b.t >= b.life) { bolts.splice(i, 1); continue; }
      const u = b.t / b.life;
      const flick = u < 0.24 ? 1.0 : u < 0.40 ? 0.25 : u < 0.62 ? 0.92 : Math.max(0, 1 - (u - 0.62) / 0.38);
      const signed = (b.emerald ? -1 : 1) * flick;
      for (const s of b.segList) {
        if (sc >= MAX_BOLT_SEGS) break;
        boltA[sc * 4] = s[0]; boltA[sc * 4 + 1] = s[1]; boltA[sc * 4 + 2] = s[2]; boltA[sc * 4 + 3] = s[6];
        boltB[sc * 4] = s[3]; boltB[sc * 4 + 1] = s[4]; boltB[sc * 4 + 2] = s[5]; boltB[sc * 4 + 3] = signed;
        sc++;
      }
    }
    boltGeo.instanceCount = sc;
    if (sc > 0) {
      boltGeo.attributes.iA.needsUpdate = true;
      boltGeo.attributes.iB.needsUpdate = true;
    }

    subFx.update(dt, camera);
    waves.update(dt, camera);
    aftermath.update(dt, camera);
  }

  function update(rawDt, camera) {
    if (!curMode) return '';
    // Honour brief Riot/anime hit-stop right on impact frame while still advancing screen timer
    const loopLen = RIOT_MOVES[curMode].loopLen;
    clock += rawDt;
    if (clock >= loopLen) {
      const keep = curMode;
      play(keep);
    }
    const t = clock;
    earthU.uTime.value = t;
    shake = Math.max(0, shake - rawDt * 2.8);
    flash = Math.max(0, flash - rawDt * 4.2);
    screen.impact = 0;
    screen.refractAmp = 0;
    screen.hitStop = 0;

    let label = '';

    // -----------------------------------------------------------------
    // 1. SLASH: คลื่นฟันผ่าปฐพี (Wind-Shear Blast Wave + Lingering Trench Flames, No Rock Slabs)
    // -----------------------------------------------------------------
    if (curMode === 'slash') {
      // The directional wave meshes have their sector centre at local -X (u = 0.5).
      const waveYaw = slashBlade ? Math.PI / 2 : 0;
      if (t < 0.50) {
        // Anticipation charge at z = -8.8
        const ch = smooth(0, 0.46, t);
        darkSpikeU.uT.value = t;
        brightSpikeU.uT.value = t;
        brightSpikeU.uGain.value = 1.15 * ch;
        if (!beat.warn && t >= 0.40) {
          beat.warn = true;
          subFx.glint(V.set(0, 2.8, -8.8), { size: 5.5, life: 0.32, stretch: 11, power: 1.45 });
          for (let k = 0; k < 2; k++) {
            spawnPlume((k - 0.5) * 1.1, 2.2 + k * 0.6, -8.8, (k - 0.5) * 1.4, 0.55, 0.4, {
              r0: 3.0, r1: 6.2, life: 1.15, heat: 1.15, alpha: 0.24, stretch: 1.45, shade: 0.24,
            });
          }
        }
        light.at.set(0, 2.8, -8.8);
        light.col.set(0.55, 1.0, 0.62);
        light.power = 1.5 * ch;
        light.radius = 16;
        label = 'บอสเงื้อรวบรวมพลังทมิฬ-ทอง เตรียมฟาดคลื่นฟัน…';
      } else {
        if (!beat.launch) {
          beat.launch = true;
          if (slashBlade) slashBlade.getWorldPosition(bladeRelease);
          slashRig.visible = true;
          shake = 0.92;
          flash = 0.72;
          // Burst outward spikes from launch point!
          darkSpikeU.uInward.value = 0;
          brightSpikeU.uInward.value = 0;
          configureSpikes(V.set(0, 2.4, -8.4), 26, (i, n) => {
            const a = (i / n) * TAU + (rng() - 0.5) * 0.2;
            const fwd = 0.35 + 0.65 * Math.abs(Math.sin(a));
            return {
              dx: Math.cos(a) * 0.85, dy: 0.12 + Math.abs(Math.sin(a * 1.5)) * 0.65, dz: fwd,
              len: 2.2 + rng() * 2.6, delay: rng() * 0.04, w: 0.14 + rng() * 0.1, travel: 4.5 + rng() * 4.5,
              tone: i % 4 === 0 ? -1.0 : (i % 2 === 0 ? 0.1 : 0.85),
            };
          });
          subFx.sparks(V.set(0, 2.2, -8.2), { count: 85, speed: 24, up: 0.35, life: 1.2, size: 0.2, gravity: 7, drag: 1.3 });

          // Directional forward 3D Glassy Air-Shear + Eroded Energy Wave!
          waves.air([0, 0.35, -8.2], {
            radius: 13.5, height: 6.2, life: 0.74, sector: 0.44, yaw: waveYaw,
            core: RIOT_LOOK.whiteHot, edge: RIOT_LOOK.mint, refract: 0,
          });
          waves.energy([0, 0.2, -8.2], {
            radius: 11.8, height: 2.35, life: 0.78, sector: 0.44, yaw: waveYaw, layers: 2, splash: 64,
            core: RIOT_LOOK.whiteHot, mid: RIOT_LOOK.gold, edge: RIOT_LOOK.emerald, spray: RIOT_LOOK.goldHot,
          });

          // Lingering scorched ground flames & rising embers licking along the 19 m cleaved scar!
          aftermath.flames([0, 0.05, 0.8], {
            radius: 1.85, lineLen: 19.2, yaw: 0, duration: 3.35, spreadTime: 0.86,
            tintMix: 0.36, spots: 14, rate: 56, burst: 28,
            core: RIOT_LOOK.whiteHot, mid: RIOT_LOOK.gold, edge: RIOT_LOOK.emerald, base: RIOT_LOOK.abyss,
          });
        }

        const st = t - 0.50;
        darkSpikeU.uT.value = st;
        brightSpikeU.uT.value = st;
        brightSpikeU.uGain.value = 1.3;

        // Blade travels majestically from z = -8.6 to z = +10.2 over 0.96 s!
        const travelU = clamp(st / 0.96, 0, 1);
        const easeMove = 1 - Math.pow(1 - travelU, 1.48);
        const trenchProgress = clamp(st / 0.90, 0, 1);
        let curZ = mix(-8.6, 10.2, easeMove);
        if (slashBlade) {
          // Leave the sword once, then follow the leading edge of the ground shader.
          const detach = smooth(0, 0.16, st);
          curZ = mix(bladeRelease.z, mix(-9.5, 11.8, trenchProgress), detach);
          slashRig.position.set(bladeRelease.x * (1 - detach), mix(bladeRelease.y, 1.30, detach), curZ);
          slashRig.scale.setScalar(mix(0.16, 0.49, detach));
        } else {
          slashRig.position.set(0, 0, curZ);
          slashRig.scale.setScalar(0.88 + 0.34 * smooth(0, 0.25, travelU));
        }

        const dissolve = smooth(0.84, 1.52, st);
        slashDarkMat.uniforms.uT.value = t;
        slashDarkMat.uniforms.uErode.value = mix(0.08, 0.96, dissolve);
        slashDarkMat.uniforms.uGain.value = 1 - smooth(1.25, 1.56, st);

        slashBrightMat.uniforms.uT.value = t;
        slashBrightMat.uniforms.uErode.value = mix(0.11, 0.98, dissolve);
        slashBrightMat.uniforms.uGain.value = 1.55 * (1 - smooth(1.2, 1.52, st));

        flankBrightMat.uniforms.uT.value = t * 1.15;
        flankBrightMat.uniforms.uErode.value = mix(0.14, 0.98, dissolve);
        flankBrightMat.uniforms.uGain.value = 1.2 * (1 - smooth(1.15, 1.45, st));
        slashRig.visible = st < 1.58;

        // Screen-space air distortion wave hugging the moving blade front!
        if (st < 1.05) {
          if (slashBlade) screen.center.copy(slashRig.position);
          else screen.center.set(0, 2.8, curZ);
          screen.refractR = 0.06 + 0.22 * travelU;
          screen.refractW = 0.075;
          screen.refractAmp = 0.020 * (1 - smooth(0.68, 1.05, st));
        }
        if (st < 0.055) {
          screen.impact = 0.85 * (1 - st / 0.055);
          if (!slashBlade) screen.center.set(0, 2.6, -6.5);
        }

        // Unzip glowing molten-seam trench (no popped rock slabs — flames lick along the cut instead!)
        earthU.uProgress.value = trenchProgress;
        earthU.uHeat.value = 1.45 * (1 - smooth(1.3, 3.6, st));
        earthU.uFade.value = 1 - smooth(2.8, 3.95, st);

        // Emit soft overlapping smoke banks, sparks, small leaves & mid-path air shear while blade carves forward
        const stepIdx = Math.floor(travelU * 14);
        if (travelU < 0.98 && beat.wakeStep !== stepIdx) {
          beat.wakeStep = stepIdx;
          const side = stepIdx % 2 === 0 ? 1 : -1;
          spawnPlume(
            side * (0.8 + rng() * 1.4), 0.95 + rng() * 0.75, curZ - 1.4 + (rng() - 0.5) * 1.1,
            side * (2.0 + rng() * 2.4), 0.9 + rng() * 1.2, 1.6 + rng() * 1.4,
            {
              r0: 3.4 + rng() * 1.4, r1: 7.4 + rng() * 2.4, life: 2.1 + rng() * 0.6,
              heat: 1.18, alpha: 0.26 + rng() * 0.08, drag: 1.65, rise: 0.85,
              stretch: 1.55 + rng() * 0.25, shade: stepIdx % 3 === 0 ? 0.34 : 0.06,
            },
          );
          if (stepIdx === 6) {
            waves.air([0, 0.3, curZ], {
              radius: 9.5, height: 4.5, life: 0.55, sector: 0.42, yaw: waveYaw, echo: false,
              core: RIOT_LOOK.goldHot, edge: RIOT_LOOK.emerald, refract: 0,
            });
          }
          plumeU.uCoreAt.value.set(0, 1.6, curZ);
          for (let k = 0; k < 9; k++) {
            spawnCinder((rng() - 0.5) * 2.2, 0.5 + rng() * 2.4, curZ - 0.8, (rng() - 0.5) * 7, 2.5 + rng() * 5.5, 4 + rng() * 6, {
              size: 0.11 + rng() * 0.08, life: 1.6 + rng() * 0.8, glow: k % 3 === 0 ? 0 : 1,
            });
          }
          if (stepIdx % 3 === 0) {
            addBolt(0, 0.25, curZ - 3.5, (rng() - 0.5) * 2.4, 0.35, curZ + 0.5, { width: 0.22, life: 0.32, emerald: stepIdx % 2 === 1, segs: 9, jag: 0.45, branches: 2 });
          }
        }

        light.at.set(0, 2.4, clamp(curZ, -8, 10));
        light.col.set(0.85, 0.96, 0.46);
        light.power = 2.4 * (1 - smooth(1.2, 3.5, st));
        light.radius = 22;
        label = st < 0.98
          ? 'คลื่นดาบมรกต-ทอง + คลื่นใสเฉือนอากาศ ผ่าพื้นจุดเปลวไฟยาว!'
          : 'เปลวไฟลุกค้างตามรอยผ่าปฐพี พร้อมม่านควันลอยจางตามธรรมชาติ';
      }
    }

    // -----------------------------------------------------------------
    // 2. IMPLOSION: ลูกพลังสูญญากาศ + คลื่น 3 ชั้น + ของเหลว Fluid ไหลวน
    // -----------------------------------------------------------------
    else if (curMode === 'implosion') {
      const T_DET = 1.35;
      if (t < T_DET) {
        const u = t / T_DET;
        // Grow to 2.15 m dark abyssal black-hole sphere, then violently compress at u > 0.82 down to 0.18 m!
        const compress = smooth(0.80, 0.99, u);
        const orbScale = mix(0.55 + 1.65 * smooth(0, 0.52, u), 0.16, compress);
        voidOrb.visible = true;
        voidOrb.scale.setScalar(orbScale);
        voidOrbMat.uniforms.uT.value = t;
        voidOrbMat.uniforms.uTight.value = smooth(0.45, 0.98, u);
        voidOrbMat.uniforms.uShow.value = smooth(0, 0.10, u);

        impRune.visible = true;
        impRune.rotation.y = Math.sin(t * 2.2) * 0.35;
        impRune.scale.setScalar(mix(1.18, 0.22, compress));
        const sp = t * (1.8 + 3.2 * u);
        impRune.userData.set({ open: smooth(0, 0.32, u), spin: [sp, -sp * 1.4, sp * 0.8], alpha: (1 - compress * 0.65) * 0.85, pulse: 0.35 + 0.5 * u, broken: 0, fill: 0.15 * u });

        const suctionShow = 1 - smooth(0.84, 0.98, u);
        darkSpikeU.uT.value = t;
        brightSpikeU.uT.value = t;
        darkSpikeU.uInward.value = suctionShow;
        brightSpikeU.uInward.value = suctionShow;
        brightSpikeU.uGain.value = 1.25;

        // Pull 3D curl-noise fluid streams upward off the floor into the singularity!
        aftermath.suction([0, 4.6, 0], { radius: 11.5, pull: 21.0 * (0.5 + 0.8 * u), swirl: 9.2 });

        // Subtle inward air-suction warp right before detonation
        screen.center.set(0, 4.6, 0);
        screen.refractR = mix(0.34, 0.05, u);
        screen.refractW = 0.11;
        screen.refractAmp = -0.016 * smooth(0.25, 0.95, u);

        light.at.set(0, 4.6, 0);
        light.col.set(0.38, 1.0, 0.62);
        light.power = 1.6 * (1 - 0.65 * compress);
        light.radius = 18;
        label = u < 0.80
          ? 'ลูกพลังทมิฬดูดสายหมึกพลังงาน Fluid และอากาศขึ้นสู่จุดศูนย์กลาง…'
          : 'บีบอัดสูญญากาศเงียบกริบก่อนระเบิด!';
      } else {
        const dtDet = t - T_DET;
        // 1. Anime Black-White-Gold Impact Frame (0.00 -> 0.085 s: ~5 frames at 60fps so clearly crisp & pauseable!)
        if (dtDet < 0.085) {
          screen.impact = 1.0 - smooth(0.045, 0.085, dtDet);
          screen.center.set(0, 4.6, 0);
          screen.hitStop = dtDet < 0.04 ? 1 : 0;
        }

        if (!beat.detonated) {
          beat.detonated = true;
          voidOrb.visible = false;
          impRune.visible = false;
          shake = 1.0;
          flash = 0.95;

          // Outward dark + HDR gold-emerald anime spikes!
          darkSpikeU.uInward.value = 0;
          brightSpikeU.uInward.value = 0;
          configureSpikes(V.set(0, 4.6, 0), 46, (i, n) => {
            const a = (i / n) * TAU + (rng() - 0.5) * 0.16;
            const elev = (rng() - 0.45) * 1.55;
            return {
              dx: Math.cos(a) * Math.cos(elev), dy: Math.sin(elev), dz: Math.sin(a) * Math.cos(elev),
              len: 2.6 + rng() * 3.4, delay: rng() * 0.045, w: 0.14 + rng() * 0.12, travel: 5.0 + rng() * 5.5,
              tone: i % 4 === 0 ? -1.0 : (i % 2 === 0 ? 0.08 : 0.88),
            };
          });

          // Volumetric 3D Natural Storm-Cloud Mass lit warm gold-emerald from deep inside (0, 4.6, 0)!
          plumeU.uCoreAt.value.set(0, 4.6, 0);
          for (let i = 0; i < 28; i++) {
            const a = rng() * TAU;
            const elev = (rng() - 0.44) * 1.45;
            const coreR = Math.pow(rng(), 0.58) * 1.65;
            const sp = 3.8 + rng() * 6.8;
            spawnPlume(
              Math.cos(a) * Math.cos(elev) * coreR,
              4.6 + Math.sin(elev) * coreR,
              Math.sin(a) * Math.cos(elev) * coreR,
              Math.cos(a) * Math.cos(elev) * sp,
              Math.sin(elev) * sp + 0.6,
              Math.sin(a) * Math.cos(elev) * sp,
              {
                r0: 3.6 + rng() * 1.9, r1: 8.0 + rng() * 3.8, life: 2.15 + rng() * 0.75,
                heat: 1.35, alpha: 0.27 + rng() * 0.10, drag: 2.05, rise: 0.75,
                stretch: 1.25 + rng() * 0.35, shade: i % 5 === 0 ? 0.32 : 0.04,
              },
            );
          }

          // Dynamic 3D Unreal Blast Waves: Glassy Air Dome + Eroded Energy Crown + Rolling Smoke Vortex!
          waves.air([0, 1.4, 0], {
            radius: 13.8, height: 7.6, life: 0.74,
            core: RIOT_LOOK.whiteHot, edge: RIOT_LOOK.mint, refract: 0.028,
          });
          waves.energy([0, 0.35, 0], {
            radius: 11.6, height: 2.65, life: 0.82, layers: 2, splash: 80,
            core: RIOT_LOOK.whiteHot, mid: RIOT_LOOK.gold, edge: RIOT_LOOK.emerald, spray: RIOT_LOOK.goldHot,
          });
          waves.smoke([0, 0.35, 0], {
            radius: 11.0, count: 16, life: 2.25, heat: 1.15,
            core: RIOT_LOOK.gold, edge: RIOT_LOOK.emerald, smoke: [0.10, 0.19, 0.15],
          });

          // Blast existing fluid outward + leave Swirling Cursed 3D Curl-Noise Fluid Pool on the floor (no rock slabs!)
          aftermath.impulse([0, 4.6, 0], { strength: 18.5, up: 4.0 });
          aftermath.fluid([0, 0.12, 0], {
            radius: 7.6, duration: 3.35, count: 185, speed: 9.2, swirl: 2.65, spawnInner: true,
            core: RIOT_LOOK.obsidian, mid: RIOT_LOOK.emerald, spray: RIOT_LOOK.goldHot,
            glowCol: RIOT_LOOK.gold, base: RIOT_LOOK.abyss, glow: 0.78, bedGlow: 1.25,
          });

          // Forked golden & emerald lightning + crisp core glint
          subFx.glint(V.set(0, 4.6, 0), { size: 8.5, life: 0.48, stretch: 13, power: 1.55 });
          subFx.glow(V.set(0, 4.6, 0), { size: 8.5, life: 0.38, grow: 0.3, power: 0.85 });
          subFx.sparks(V.set(0, 4.6, 0), { count: 110, speed: 26, up: 0.2, life: 1.45, size: 0.21, gravity: 6.5, drag: 1.35 });
          for (let b = 0; b < 8; b++) {
            const a = (b / 8) * TAU + rng() * 0.3;
            addBolt(0, 4.6, 0, Math.cos(a) * 6.8, 0.2 + rng() * 4.5, Math.sin(a) * 6.8, {
              width: 0.26, life: 0.44, emerald: b % 2 === 1, segs: 12, jag: 0.65, branches: 2,
            });
          }
          for (let k = 0; k < 120; k++) {
            const a = rng() * TAU, elev = (rng() - 0.4) * 1.4, sp = 6 + rng() * 14;
            spawnCinder(0, 4.6, 0, Math.cos(a) * sp, Math.sin(elev) * sp + 2, Math.sin(a) * sp, {
              size: 0.11 + rng() * 0.08, life: 2.0 + rng() * 1.1, glow: k % 4 === 0 ? 0 : 1, drag: 1.5, rise: 0.8,
            });
          }
        }

        darkSpikeU.uT.value = dtDet;
        brightSpikeU.uT.value = dtDet;
        brightSpikeU.uGain.value = 1.45;

        // Expand & erode the 3 tilted 3D Gyro Soulercoaster arcs!
        const gyroU = clamp(dtDet / 1.05, 0, 1);
        for (let i = 0; i < gyroArcs.length; i++) {
          const g = gyroArcs[i];
          g.group.visible = dtDet < 1.12;
          const sc = mix(1.2, 6.4 + i * 0.65, 1 - Math.pow(1 - gyroU, 2.4));
          g.group.scale.setScalar(sc);
          g.group.rotation.z = g.rz + dtDet * (i % 2 === 0 ? 4.2 : -4.6);
          const er = mix(0.10, 0.98, Math.pow(gyroU, 0.88));
          g.dark.uniforms.uT.value = t;
          g.dark.uniforms.uErode.value = er;
          g.dark.uniforms.uGain.value = 1 - smooth(0.75, 1.05, gyroU);
          g.bright.uniforms.uT.value = t;
          g.bright.uniforms.uErode.value = er;
          g.bright.uniforms.uGain.value = 1.5 * (1 - smooth(0.72, 1.02, gyroU));
        }

        if (waves.screen.refractAmp > 0.0004) {
          screen.center.copy(waves.screen.center);
          screen.refractR = waves.screen.refractR;
          screen.refractW = waves.screen.refractW;
          screen.refractAmp = waves.screen.refractAmp;
        }

        light.at.set(0, 4.4, 0);
        light.col.set(1.0, 0.88, 0.44);
        light.power = 2.8 * (1 - smooth(0.15, 2.6, dtDet));
        light.radius = 25;
        label = dtDet < 0.14
          ? '⚡ IMPACT FRAME! ระเบิดสูญญากาศตัดขาว-ดำ!'
          : dtDet < 1.15
          ? 'คลื่นใสบิดอากาศ + คลื่นพลังงานสะบัดหยด Fluid + เมฆพายุทมิฬ!'
          : 'ของเหลวพลังงาน (3D Curl Fluid) ไหลวนเรืองแสงบนพื้นก่อนระเหย';
      }
    }

    // -----------------------------------------------------------------
    // 3. SHATTER: เกราะมรกตแตกสลาย + คลื่นใส 3 มิติ + บ่อไอประจุมรกต
    // -----------------------------------------------------------------
    else if (curMode === 'shatter') {
      const T_HIT = 0.82;
      const T_BREAK = 1.25;
      if (t < T_BREAK) {
        const build = smooth(0, 0.34, t);
        aegisMat.uniforms.uT.value = t;
        aegisMat.uniforms.uBuild.value = build;
        const sp = t * 1.45;
        const hitFrac = t >= T_HIT ? (t - T_HIT) / (T_BREAK - T_HIT) : 0;
        aegisRune.userData.set({ open: build, spin: [sp, -sp * 1.35, sp * 0.7], alpha: 0.95, pulse: t >= T_HIT ? 1.15 : 0.35, broken: smooth(0, 0.42, hitFrac), fill: 0.22 });

        if (t >= T_HIT) {
          if (!beat.hit) {
            beat.hit = true;
            shake = 0.58;
            flash = 0.42;
            subFx.bolt(V.set(0, 6.4, 13.5), V2.set(0, 3.75, 1.95), { life: 0.38, width: 1.8, branches: 5 });
            subFx.glint(V.set(0, 3.75, 2.0), { size: 6.2, life: 0.36, stretch: 10, power: 1.45 });
            subFx.sparks(V.set(0, 3.75, 2.0), { count: 48, speed: 16, up: 0.25, life: 0.75, size: 0.16, gravity: 6 });
          }
          const ct = (t - T_HIT) / (T_BREAK - T_HIT);
          aegisMat.uniforms.uCrack.value = smooth(0, 0.85, ct);
          aegisMat.uniforms.uHitGlow.value = 1.35 * (0.6 + 0.4 * Math.sin(ct * 28));
          aegisDome.position.z = 0.8 - 0.14 * Math.sin(ct * Math.PI) + (rng() - 0.5) * 0.06 * ct;
          label = 'รับแรงปะทะ! รอยร้าวสีทองวิ่งลามทั่วเกราะคริสตัล…';
        } else {
          aegisDome.position.z = 0.8;
          label = 'กางเกราะคริสตัลมรกต-ทอง + ตราเวทศักดิ์สิทธิ์…';
        }
        light.at.set(0, 3.6, 2.2);
        light.col.set(0.35, 1.0, 0.62);
        light.power = t >= T_HIT ? 2.1 : 1.25 * build;
        light.radius = 18;
      } else {
        const dtBrk = t - T_BREAK;
        if (!beat.shattered) {
          beat.shattered = true;
          aegisDome.visible = false;
          aegisRune.visible = false;
          shake = 0.96;
          flash = 0.85;

          // Spawn 88 3D faceted emerald-gold crystal shards across the dome surface!
          for (let i = 0; i < MAX_SHARDS; i++) {
            const phi = (0.08 + 0.90 * Math.sqrt(rng())) * 0.86;
            const th = rng() * TAU;
            const sx = Math.sin(th) * Math.sin(phi) * 3.45;
            const sy = 3.6 + Math.cos(th) * Math.sin(phi) * 3.45;
            const sz = 0.8 + (Math.cos(phi) - Math.cos(0.86)) * 3.9;
            const outSp = 8.5 + rng() * 11.5;
            shards.push({
              x: sx, y: Math.max(0.35, sy), z: sz,
              vx: (sx / 3.5) * outSp + (rng() - 0.5) * 3.0,
              vy: ((sy - 3.2) / 3.5) * outSp * 0.75 + 2.2 + rng() * 4.5,
              vz: 4.5 + rng() * 8.5,
              scale: 0.24 + rng() * 0.34,
              rx: rng() * TAU, ry: rng() * TAU, rz: rng() * TAU,
              rvx: (rng() - 0.5) * 14, rvy: (rng() - 0.5) * 14, rvz: (rng() - 0.5) * 14,
              tone: i % 3 === 0 ? 0.88 : 0.18,
              life: 2.35 + rng() * 0.65, t: 0,
            });
          }

          // Crisp 3D Glassy Air-Pressure Dome + Echo Shell + Forward Crystal Energy Splash!
          waves.air([0, 1.8, 1.8], {
            radius: 12.8, height: 7.0, life: 0.76,
            core: RIOT_LOOK.mintHot, edge: RIOT_LOOK.emerald, refract: 0.032,
          });
          waves.energy([0, 0.35, 1.8], {
            radius: 10.2, height: 2.2, life: 0.70, sector: 0.56, yaw: 0, layers: 2, splash: 56,
            core: RIOT_LOOK.whiteHot, mid: RIOT_LOOK.mint, edge: RIOT_LOOK.gold, spray: RIOT_LOOK.mintHot,
          });

          // Simmering jade-gold ionized plasma & rising crystal mist on the ground!
          aftermath.plasma([0, 0.05, 3.0], {
            radius: 5.8, duration: 2.85, arcRate: 15, vapRate: 11,
            core: RIOT_LOOK.whiteHot, mid: RIOT_LOOK.mint, edge: RIOT_LOOK.gold, base: RIOT_LOOK.obsidian,
          });

          // Soft airy volumetric jade vapor dispersing naturally across the dome volume
          plumeU.uCoreAt.value.set(0, 3.4, 1.8);
          for (let i = 0; i < 18; i++) {
            const ox = (rng() - 0.5) * 3.4;
            const oy = 1.2 + rng() * 4.1;
            const oz = 0.7 + rng() * 1.8;
            spawnPlume(
              ox, oy, oz,
              ox * (1.2 + rng() * 1.4) + (rng() - 0.5) * 2.2,
              (oy - 2.8) * 0.75 + 0.6 + rng() * 1.1,
              1.6 + rng() * 3.2,
              {
                r0: 3.2 + rng() * 1.6, r1: 6.8 + rng() * 2.8, life: 1.65 + rng() * 0.6,
                heat: 0.95, alpha: 0.19 + rng() * 0.08, drag: 2.2, rise: 0.75,
                stretch: 1.32 + rng() * 0.32, shade: 0.46 + rng() * 0.30,
              },
            );
          }
          darkSpikeU.uInward.value = 0;
          brightSpikeU.uInward.value = 0;
          configureSpikes(V.set(0, 3.6, 1.6), 30, (i, n) => {
            const a = (i / n) * TAU + (rng() - 0.5) * 0.2;
            return {
              dx: Math.cos(a) * 0.92, dy: Math.sin(a) * 0.85, dz: 0.35 + rng() * 0.55,
              len: 2.0 + rng() * 2.5, delay: rng() * 0.03, w: 0.13 + rng() * 0.09, travel: 4.2 + rng() * 4.0,
              tone: i % 5 === 0 ? -1.0 : (i % 2 === 0 ? 0.15 : 0.85),
            };
          });
          subFx.glint(V.set(0, 3.6, 1.8), { size: 8.4, life: 0.48, stretch: 12, power: 1.55 });
          subFx.sparks(V.set(0, 3.6, 1.8), { count: 95, speed: 22, up: 0.3, life: 1.35, size: 0.19, gravity: 7.5, drag: 1.3 });
          for (let b = 0; b < 6; b++) {
            const a = (b / 6) * TAU;
            addBolt(0, 3.6, 1.6, Math.cos(a) * 5.2, Math.max(0.2, 3.6 + Math.sin(a) * 4.2), 3.8 + rng() * 2.5, {
              width: 0.22, life: 0.35, emerald: b % 2 === 0, segs: 9, jag: 0.5, branches: 1,
            });
          }
        }

        darkSpikeU.uT.value = dtBrk;
        brightSpikeU.uT.value = dtBrk;
        brightSpikeU.uGain.value = 1.35;

        // Counter-slash crescents sweeping outward
        const csU = clamp(dtBrk / 0.65, 0, 1);
        for (const cs of counterSlashes) {
          cs.group.visible = dtBrk < 0.70;
          cs.group.position.z = 1.4 + csU * 6.5;
          cs.group.scale.setScalar(0.75 + 0.65 * csU);
          const er = mix(0.12, 0.98, csU);
          cs.dark.uniforms.uT.value = t; cs.dark.uniforms.uErode.value = er; cs.dark.uniforms.uGain.value = 1 - smooth(0.65, 1.0, csU);
          cs.bright.uniforms.uT.value = t; cs.bright.uniforms.uErode.value = er; cs.bright.uniforms.uGain.value = 1.4 * (1 - smooth(0.65, 1.0, csU));
        }

        if (waves.screen.refractAmp > 0.0004) {
          screen.center.copy(waves.screen.center);
          screen.refractR = waves.screen.refractR;
          screen.refractW = waves.screen.refractW;
          screen.refractAmp = waves.screen.refractAmp;
        }
        if (dtBrk < 0.045) {
          screen.impact = 0.72 * (1 - dtBrk / 0.045);
          screen.center.set(0, 3.6, 1.8);
        }

        light.at.set(0, 2.8, 2.5);
        light.col.set(0.55, 1.0, 0.64);
        light.power = 2.5 * (1 - smooth(0.1, 2.2, dtBrk));
        light.radius = 22;
        label = dtBrk < 0.85
          ? 'เกราะแตกกระจายเป็นคริสตัล 3 มิติ + คลื่นใสบิดอากาศ 2 ชั้น!'
          : 'เศษคริสตัลระเหิดสลาย เหลือบ่อไอประจุมรกตระเหยบนพื้น';
      }
    }

    // -----------------------------------------------------------------
    // 4. METEOR: หอกอุกกาบาตทมิฬ (Heavy Earth Slam: Keeps Rock Slabs + Triple Wave + Blackbody Crater Flames!)
    // -----------------------------------------------------------------
    else if (curMode === 'meteor') {
      const T_FALL = 0.92;
      const T_IMPACT = 1.28;

      // Sky rift tears open & closes after meteor launches
      const riftOpen = smooth(0, 0.28, t) * (1 - smooth(1.35, 2.05, t));
      riftGroup.visible = riftOpen > 0.01;
      riftGroup.rotation.z = t * 1.2;
      riftGroup.scale.setScalar(0.55 + 0.65 * smooth(0, 0.38, t));
      riftDarkMat.uniforms.uT.value = t;
      riftDarkMat.uniforms.uErode.value = mix(0.88, 0.14, riftOpen);
      riftDarkMat.uniforms.uGain.value = riftOpen;
      riftBrightMat.uniforms.uT.value = t;
      riftBrightMat.uniforms.uErode.value = mix(0.90, 0.16, riftOpen);
      riftBrightMat.uniforms.uGain.value = 1.45 * riftOpen;

      if (t < T_FALL) {
        const u = t / T_FALL;
        meteorRune.visible = true;
        meteorRune.scale.setScalar(mix(1.18, 0.88, u * u));
        const sp = t * (0.9 + 1.8 * u);
        meteorRune.userData.set({ open: smooth(0, 0.35, u), spin: [sp, -sp * 1.3, sp * 0.75], alpha: 0.95, pulse: 0.35 + 0.75 * u, broken: 0, fill: 0.25 * u });

        if (!beat.riftBolt && t >= 0.32) {
          beat.riftBolt = true;
          addBolt(RIFT_POS.x, RIFT_POS.y, RIFT_POS.z, RIFT_POS.x + 3.2, RIFT_POS.y - 4.5, RIFT_POS.z + 2.5, {
            width: 0.3, life: 0.42, emerald: false, segs: 10, jag: 0.7, branches: 2,
          });
        }
        light.at.set(0, 2.5, 0);
        light.col.set(0.95, 0.84, 0.38);
        light.power = 1.1 * u;
        light.radius = 20;
        label = 'ฉีกรอยแยกมิติทมิฬบนฟ้า + ล็อกเป้าตราเวทบนพื้น…';
      } else if (t < T_IMPACT) {
        const fu = (t - T_FALL) / (T_IMPACT - T_FALL);
        const easeIn = fu * fu * (0.35 + 0.65 * fu);
        spearRig.visible = true;
        spearRig.position.lerpVectors(RIFT_POS, V.set(0, 0.4, 0), easeIn);
        spearRig.lookAt(V2.copy(spearRig.position).add(METEOR_DIR));
        spearMat.uniforms.uT.value = t;
        spearMat.uniforms.uGlow.value = 1.65;
        wakeDarkMat.uniforms.uT.value = t * 1.4;
        wakeDarkMat.uniforms.uErode.value = 0.16;
        wakeDarkMat.uniforms.uGain.value = 1.0;
        wakeBrightMat.uniforms.uT.value = t * 1.4;
        wakeBrightMat.uniforms.uErode.value = 0.18;
        wakeBrightMat.uniforms.uGain.value = 1.55;

        const sp = t * 3.2;
        meteorRune.userData.set({ open: 1, spin: [sp, -sp * 1.3, sp * 0.75], alpha: 1, pulse: 1.2, broken: 0, fill: 0.35 });

        // Trail continuous soft cloud contrail along the diagonal flight path
        const trailIdx = Math.floor(fu * 14);
        if (beat.trailIdx !== trailIdx) {
          beat.trailIdx = trailIdx;
          spawnPlume(
            spearRig.position.x + (rng() - 0.5) * 0.7,
            spearRig.position.y + (rng() - 0.5) * 0.7,
            spearRig.position.z + (rng() - 0.5) * 0.7,
            -METEOR_DIR.x * 2.2 + (rng() - 0.5) * 1.2,
            0.95 + rng() * 0.7,
            -METEOR_DIR.z * 2.2 + (rng() - 0.5) * 1.2,
            {
              r0: 2.6 + rng() * 0.9, r1: 5.8 + rng() * 1.6, life: 1.55,
              heat: 1.15, alpha: 0.22, drag: 1.9, rise: 0.85,
              stretch: 1.55, align: 0.65, shade: 0.22,
            },
          );
          plumeU.uCoreAt.value.copy(spearRig.position);
        }

        light.at.copy(spearRig.position);
        light.col.set(1.0, 0.86, 0.42);
        light.power = 2.2;
        light.radius = 24;
        label = 'หอกอุกกาบาตทมิฬ-ทองพุ่งเฉียงแหวกอากาศลงมา!';
      } else {
        const dtImp = t - T_IMPACT;
        if (dtImp < 0.065) {
          screen.impact = 0.95 * (1 - smooth(0.03, 0.065, dtImp));
          screen.center.set(0, 1.5, 0);
          screen.hitStop = dtImp < 0.035 ? 1 : 0;
        }

        if (!beat.struck) {
          beat.struck = true;
          shake = 1.0;
          flash = 0.95;
          spearRig.visible = true;
          spearRig.position.set(0, 0.25, 0);
          spearRig.lookAt(METEOR_DIR);
          wakeDarkMesh.visible = false;
          wakeBrightMesh.visible = false;
          meteorRune.visible = false;

          earthMesh.visible = true;
          earthU.uMode.value = 1;
          earthU.uR.value = 9.2;
          platesMesh.visible = !!platesMesh.userData.ready;

          // Triple-layered Unreal Cataclysm Blast Wave: Glassy Dome + Rolling Smoke Vortex + Flared Fire Crown!
          waves.air([0, 0.4, 0], {
            radius: 14.8, height: 8.0, life: 0.78,
            core: RIOT_LOOK.goldHot, edge: RIOT_LOOK.emerald, refract: 0.030,
          });
          waves.smoke([0, 0.35, 0], {
            radius: 12.6, count: 18, life: 2.55, heat: 1.4,
            core: RIOT_LOOK.gold, edge: RIOT_LOOK.emerald, smoke: [0.10, 0.16, 0.13],
          });
          waves.energy([0, 0.25, 0], {
            radius: 11.8, height: 2.75, life: 0.84, layers: 2, splash: 76,
            core: RIOT_LOOK.whiteHot, mid: RIOT_LOOK.gold, edge: RIOT_LOOK.amber, spray: RIOT_LOOK.goldHot,
          });

          // Lingering Planckian Blackbody Flames roaring between the shattered crater slabs!
          aftermath.flames([0, 0.1, 0], {
            radius: 6.4, duration: 3.6, tintMix: 0.20, bed: false, spots: 12, rate: 58, burst: 42,
            core: RIOT_LOOK.whiteHot, mid: RIOT_LOOK.gold, edge: RIOT_LOOK.emerald,
          });

          // Rising volcanic storm clouds
          plumeU.uCoreAt.value.set(0, 1.9, 0);
          for (let i = 0; i < 24; i++) {
            const hFrac = i / 24;
            const sp = 3.0 + hFrac * 9.8;
            const dirSign = i % 3 === 0 ? -1 : 1;
            const bx = dirSign * 0.46 + (rng() - 0.5) * 0.42;
            const by = 0.80 + rng() * 0.38;
            const bz = dirSign * 0.30 + (rng() - 0.5) * 0.42;
            spawnPlume(
              (rng() - 0.5) * 1.8,
              0.95 + hFrac * 2.2,
              (rng() - 0.5) * 1.8,
              bx * sp,
              by * sp,
              bz * sp,
              {
                r0: 3.2 + rng() * 1.8, r1: 7.4 + rng() * 3.4, life: 2.6 + rng() * 0.9,
                heat: 1.45 * (1 - 0.35 * hFrac), alpha: 0.27 + rng() * 0.10, drag: 1.8, rise: 1.45,
                stretch: 1.25 + rng() * 0.3, shade: hFrac * 0.28,
              },
            );
          }

          // Oblique dark + bright anime impact spikes!
          darkSpikeU.uInward.value = 0;
          brightSpikeU.uInward.value = 0;
          configureSpikes(V.set(0, 0.8, 0), 38, (i, n) => {
            const a = (i / n) * TAU + (rng() - 0.5) * 0.18;
            const up = 0.22 + Math.pow(rng(), 0.7) * 0.75;
            const rr = Math.sqrt(Math.max(0.04, 1 - up * up));
            return {
              dx: Math.cos(a) * rr + 0.18, dy: up, dz: Math.sin(a) * rr + 0.12,
              len: 2.8 + rng() * 3.8, delay: rng() * 0.05, w: 0.15 + rng() * 0.12, travel: 5.2 + rng() * 5.8,
              tone: i % 4 === 0 ? -1.0 : (i % 2 === 0 ? 0.08 : 0.86),
            };
          });

          // Bouncing 3D rocks (kept specifically for heavy meteor slam!) + lightning + cinders
          for (let r = 0; r < 34; r++) {
            const a = rng() * TAU, sp = 5.5 + rng() * 10.5;
            spawnRock(Math.cos(a) * 1.1, 0.4, Math.sin(a) * 1.1, Math.cos(a) * sp, 6.5 + rng() * 8.5, Math.sin(a) * sp, 0.22 + rng() * 0.32, 2.9);
          }
          for (let b = 0; b < 8; b++) {
            const a = (b / 8) * TAU;
            addBolt(0, 0.3, 0, Math.cos(a) * 7.4, 0.35 + (b % 2) * 4.5, Math.sin(a) * 7.4, {
              width: 0.28, life: 0.48, emerald: b % 2 === 1, segs: 12, jag: 0.65, branches: 2,
            });
          }
          addBolt(0, 0.4, 0, -METEOR_DIR.x * 8.5, -METEOR_DIR.y * 8.5, -METEOR_DIR.z * 8.5, {
            width: 0.34, life: 0.58, emerald: false, segs: 14, jag: 0.55, branches: 3,
          });
          subFx.glint(V.set(0, 1.5, 0), { size: 9.5, life: 0.48, stretch: 13, power: 1.6 });
          subFx.glow(V.set(0, 1.6, 0), { size: 9.0, life: 0.40, grow: 0.3, power: 0.85 });
          subFx.sparks(V.set(0, 0.8, 0), { count: 120, speed: 26, up: 0.55, life: 1.6, size: 0.22, gravity: 8.0, drag: 1.3 });
          for (let k = 0; k < 130; k++) {
            const a = rng() * TAU, sp = 4 + rng() * 13;
            spawnCinder(Math.cos(a) * 1.2, 0.6 + rng() * 2.5, Math.sin(a) * 1.2, Math.cos(a) * sp, 3.5 + rng() * 9.5, Math.sin(a) * sp, {
              size: 0.11 + rng() * 0.08, life: 2.2 + rng() * 1.4, glow: k % 5 === 0 ? 0 : 1, drag: 1.3, rise: 1.35,
            });
          }
        }

        darkSpikeU.uT.value = dtImp;
        brightSpikeU.uT.value = dtImp;
        brightSpikeU.uGain.value = 1.45;

        spearMat.uniforms.uT.value = t;
        spearMat.uniforms.uGlow.value = 1.6 * (1 - smooth(1.5, 3.4, dtImp));
        spearMat.uniforms.uErode.value = mix(-0.08, 1.05, smooth(1.85, 3.65, dtImp));
        spearRig.visible = dtImp < 3.7;

        if (waves.screen.refractAmp > 0.0004) {
          screen.center.copy(waves.screen.center);
          screen.refractR = waves.screen.refractR;
          screen.refractW = waves.screen.refractW;
          screen.refractAmp = waves.screen.refractAmp;
        }

        earthU.uProgress.value = clamp(dtImp / 0.22, 0, 1);
        earthU.uHeat.value = 1.55 * (1 - smooth(0.8, 3.1, dtImp));
        earthU.uFade.value = 1 - smooth(2.8, 4.0, dtImp);
        plateU.uT.value = dtImp;
        plateU.uHeat.value = 1.4 * (1 - smooth(0.8, 2.8, dtImp));
        plateU.uGlow.value = 1 - smooth(0.5, 1.8, dtImp);
        plateU.uSettle.value = smooth(0.7, 2.0, dtImp);
        plateU.uSink.value = smooth(2.7, 3.9, dtImp);

        light.at.set(0, 2.6, 0);
        light.col.set(1.0, 0.84, 0.38);
        light.power = 3.0 * (1 - smooth(0.2, 3.1, dtImp));
        light.radius = 28;
        label = dtImp < 1.35
          ? 'ปักพื้นถล่ม! คลื่นระเบิด 3 ชั้น + แผ่นดินยกตัว + เปลวไฟลุกท่วมหลุม!'
          : 'เปลวไฟ Blackbody ลุกโชนค้างในหลุมหินแตก พร้อมม่านควันลอยสลาย';
      }
    }

    const simDt = screen.hitStop > 0.5 ? rawDt * 0.08 : rawDt;
    stepPools(simDt, camera);
    return label;
  }

  function setFog({ colour, density } = {}) {
    if (colour) {
      if (colour.isVector3) fogVec.copy(colour);
      else fogVec.set(colour[0], colour[1], colour[2]);
    }
    if (density !== undefined) fogD.value = density;
    waves.setFog({ colour: fogVec, density: fogD.value });
    aftermath.setFog({ colour: fogVec, density: fogD.value });
  }

  function warm(renderer) {
    const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 300);
    cam.position.set(0, 6, 20);
    cam.lookAt(0, 3, 0);
    renderer.initTexture(cloudTex);
    waves.warm(renderer);
    aftermath.warm(renderer);
    const vis = [
      earthMesh.visible, platesMesh.visible, slashGroup.visible, impGroup.visible,
      shatterGroup.visible, meteorGroup.visible, darkSpikeMesh.visible, brightSpikeMesh.visible,
      cinderMesh.visible, plumeMesh.visible,
    ];
    earthMesh.visible = true; platesMesh.visible = true; slashGroup.visible = true; impGroup.visible = true;
    shatterGroup.visible = true; meteorGroup.visible = true; darkSpikeMesh.visible = true; brightSpikeMesh.visible = true;
    cinderMesh.visible = true; plumeMesh.visible = true;
    renderer.compile(object, cam);
    [
      earthMesh.visible, platesMesh.visible, slashGroup.visible, impGroup.visible,
      shatterGroup.visible, meteorGroup.visible, darkSpikeMesh.visible, brightSpikeMesh.visible,
      cinderMesh.visible, plumeMesh.visible,
    ] = vis;
  }

  return {
    object,
    play,
    update,
    setFog,
    clear,
    warm,
    light,
    screen,
    get shake() { return shake; },
    get flash() { return flash; },
    get mode() { return curMode; },
  };
}
