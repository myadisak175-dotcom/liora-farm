/* ==========================================================================
   serpent-lightning-fx.js  —  Unreal Engine 5 / Niagara-inspired stylized lightning VFX suite,
   tried first on serpent-vfx.html (3 Dec 2026; the user asked:
   "ช่วย ทำ เอฟเฟค สายฟ้า แบบ unreal ให้หน่อย ได้ไหม สายฟาเรายังไม่สวย", choosing all four showcase
   modes plus a live 3-palette switcher: emerald-gold, white-gold, and classic electric cyan-blue).

   One job: draw crisp, multi-tier fractal electrical arcs with true rounded capsule joints, live GPU
   42 Hz micro-crackle, stepped-leader propagation, return-stroke flash + restrike channel jitter,
   beaded plasma breakup on decay, Lichtenberg tree-root ground-burn scars, and natural depth-sorted
   storm clouds lit from within by sheet lightning. Nothing of the main game is changed.

     const lfx = createSerpentLightningFx({ heightAt, fog, sun, seed, palette })
     scene.add(lfx.object)
     lfx.play('thunderbolt' | 'tesla' | 'groundweb' | 'railstrike')
     lfx.setPalette('emerald' | 'gold' | 'electric')
     lfx.update(dt, camera)       -> Thai beat description for the trial bar
     lfx.setFog({ colour, density })
     lfx.clear()
     lfx.warm(renderer)
     lfx.light                    { at: Vector3, col: Vector3, power, radius }
     lfx.shake                    0..1 camera micro-shake trauma
     lfx.flash                    0..1 screen flash
     lfx.screen                   { impact, center: Vector3, refractR, refractW, refractAmp, hitStop }

   WORLD RULES HONOURED (docs/world-rules.md):
     - Broken ground & heaved slabs: broken-earth.js only ("ใช้ texture ดินแตกของเราดีกว่า"; no hex plates).
     - Smoke & clouds: soft domain-warped FBM cloud mass, never lumpy outlined blobs ("ไม่ทำเป็นก้อนๆ").
     - No flat glowing shockwave rings ("ไม่ชอบวงแสงแบบนี้เลย"): uses screen-space air refraction,
       Lichtenberg root-like ground scars, and 3D crawling lightning tendrils.
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32, _internal as natureInternal } from './stylized-nature.js';
import { brokenEarth, earthUniforms, BROKEN_EARTH_GLSL } from './broken-earth.js';
import { runeCirclePicture, createRuneCircle, RUNE_SPLITS } from './rune-circle.js';
import { _fx as thicketKit } from './thicket-fx.js';
import { createVfxWaves } from './vfx-waves.js';
import { createVfxAftermath } from './vfx-aftermath.js';

const { NOISE } = natureInternal;
const { ROCK_VS, ROCK_FS, col } = thicketKit;

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const LIGHTNING_MOVES = {
  thunderbolt: { loopLen: 4.5 },
  tesla:       { loopLen: 4.7 },
  groundweb:   { loopLen: 4.3 },
  railstrike:  { loopLen: 4.5 },
};

export const LIGHTNING_PALETTES = {
  emerald: {
    label: '💚💛 ทอง-มรกต',
    core: '#fffef5',
    mid:  '#ffd95c',
    edge: '#16df7b',
    alt:  '#58f7a6',
    sleeve: '#04120c',
    scorch: '#0c1812',
    cloudBelly: [0.036, 0.078, 0.064],
    cloudTop:   [0.17, 0.30, 0.25],
    light:      [0.65, 1.0, 0.58],
  },
  gold: {
    label: '✨ ทองคำขาว',
    core: '#ffffff',
    mid:  '#ffe380',
    edge: '#ff9624',
    alt:  '#ffc658',
    sleeve: '#140c03',
    scorch: '#18120a',
    cloudBelly: [0.058, 0.052, 0.045],
    cloudTop:   [0.24, 0.22, 0.19],
    light:      [1.0, 0.88, 0.52],
  },
  electric: {
    label: '💎 ฟ้า-ขาวไฟฟ้า',
    core: '#f8fdff',
    mid:  '#5ee6ff',
    edge: '#2d64ff',
    alt:  '#8f7aff',
    sleeve: '#040919',
    scorch: '#091020',
    cloudBelly: [0.034, 0.050, 0.092],
    cloudTop:   [0.15, 0.22, 0.35],
    light:      [0.48, 0.84, 1.0],
  },
};

const additive = (extra = {}) => ({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...extra,
});
const darkLayer = (extra = {}) => ({
  transparent: true, depthWrite: false, blending: THREE.NormalBlending, ...extra,
});

// ============================================================================
// 1. Custom Capsule-Jointed Subdivided Arc Strip Geometry
//    10 rows along the segment:
//      Row 0: start semicircle cap (s=0, cap=-1)
//      Row 1: start joint (s=0, cap=0)
//      Rows 2..8: 7 interior vertices (s=1/8..7/8, cap=0) displaced by live 42Hz GPU crackle!
//      Row 9: end joint (s=1, cap=0)
//      Row 10: end semicircle cap (s=1, cap=+1)
//    Guarantees zero miter spikes and zero corner gaps at any bend angle!
// ============================================================================
function buildArcCapsuleGeometry() {
  const ROWS = 7;
  const sVals = [0, 0, 0.25, 0.5, 0.75, 1, 1];
  const cVals = [-1, 0, 0, 0, 0, 0, 1];
  const pos = [];
  const cap = [];
  const idx = [];
  for (let r = 0; r < ROWS; r++) {
    pos.push(-0.5, sVals[r], 0, 0.5, sVals[r], 0);
    cap.push(-1, cVals[r], 1, cVals[r]);
    if (r < ROWS - 1) {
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

const ARC_VS = /* glsl */`
attribute vec2 aCap;         // x: -1..+1 across width, y: -1 start cap, 0 body, +1 end cap
attribute vec4 iA;           // xyz: start world, w: half-width start (m)
attribute vec4 iB;           // xyz: end world,   w: half-width end (m)
attribute vec4 iPath;        // x: s0 (0..1), y: s1 (0..1), z: reveal (0..1.2), w: dissolve (0..1)
attribute vec4 iStyle;       // x: gain, y: jitter amp (m), z: seed, w: colorMix (0=main, 1=alt, <0=sleeve skip)
uniform float uT, uSleeveScale;
varying vec2 vCap;
varying float vS, vReveal, vDiss, vGain, vSeed, vTone, vDist;
void main() {
  if (iStyle.x <= 0.002 || (uSleeveScale > 1.05 && iStyle.w < -0.5)) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  float s = position.y;
  vS = mix(iPath.x, iPath.y, s);
  if (vS > iPath.z + 0.04) {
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

  vec4 p = mix(va, vb, s);
  vec2 d = vb.xy - va.xy;
  float len = length(d);
  vec2 tang = len > 1e-4 ? d / len : vec2(0.0, 1.0);
  vec2 norm = vec2(-tang.y, tang.x);

  // Snappy 42 Hz GPU micro-crackle pinned strictly to 0 at segment joints (s=0 & s=1)
  float pin = sin(s * 3.14159265);
  float snapT = floor(uT * 42.0) * 1.93 + iStyle.z * 17.3;
  float jag = sin(s * 18.5 + snapT) * 0.58 + sin(s * 43.0 - snapT * 1.63) * 0.29 + cos(s * 79.0 + snapT * 2.3) * 0.13;
  // Project world meter jitter to view space seamlessly
  p.xy += norm * (pin * iStyle.y * jag);

  float hw = mix(iA.w, iB.w, s) * uSleeveScale;
  p.xy += norm * (aCap.x * hw) + tang * (aCap.y * hw);

  vCap = aCap;
  vReveal = iPath.z;
  vDiss = iPath.w;
  vGain = iStyle.x;
  vSeed = iStyle.z;
  vTone = abs(iStyle.w);
  vDist = length(p.xyz);
  gl_Position = projectionMatrix * p;
}`;

const ARC_SLEEVE_FS = /* glsl */`
uniform vec3 uSleeveCol, uFog;
uniform float uFogD;
varying vec2 vCap;
varying float vS, vReveal, vDiss, vGain, vDist;
void main() {
  if (vS > vReveal) discard;
  float r = length(vCap);
  if (r >= 0.999) discard;
  float omr = max(1e-4, 1.0 - r);
  float body = pow(omr, 1.65) * (1.0 - vDiss * 0.92);
  float a = clamp(body * min(1.0, vGain * 0.55) * 0.52, 0.0, 0.56);
  if (a < 0.005) discard;
  float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.85);
  vec3 col = mix(uSleeveCol, uFog, fogAmt);
  gl_FragColor = vec4(col, a);
}`;

const ARC_FS = /* glsl */`
${NOISE}
uniform vec3 uCoreCol, uMidCol, uEdgeCol, uAltCol;
uniform float uT, uFogD;
varying vec2 vCap;
varying float vS, vReveal, vDiss, vGain, vSeed, vTone, vDist;
void main() {
  if (vS > vReveal) discard;
  float r = length(vCap);
  if (r >= 0.999) discard;
  float omr = max(1e-4, 1.0 - r);

  // Beaded plasma breakup as the ionized channel decays (snaps into glowing beads instead of dull grey fade!)
  float beadNoise = noise2(vec2(vS * 26.0 + vSeed * 11.0, floor(uT * 30.0) * 0.37 + vSeed * 5.0));
  float beadMask = smoothstep(vDiss * 1.08 - 0.12, vDiss * 1.08 + 0.16, beadNoise + omr * 0.28);
  if (beadMask < 0.01) discard;

  // Blazing leader tip boost right at the advancing front
  float tipBoost = 1.0 + 1.85 * exp(-max(0.0, vReveal - vS) * 28.0) * step(vReveal, 0.99);

  // UE5 3-zone plasma falloff: razor-sharp white-hot core + rich mid plasma + soft corona sheath
  float core = pow(omr, 5.8);
  float mid  = pow(omr, 2.35);
  float halo = pow(omr, 1.15);

  vec3 outerTint = mix(uEdgeCol, uAltCol, vTone);
  vec3 col = outerTint * (halo * 0.95)
           + uMidCol * (mid * 1.45)
           + uCoreCol * (core * 2.95 * tipBoost);

  float atten = exp(-vDist * uFogD * 0.45);
  float alpha = clamp((halo * 0.55 + core * 0.9) * beadMask * vGain, 0.0, 1.0);
  gl_FragColor = vec4(col * beadMask * vGain * atten, alpha);
}`;

// ============================================================================
// 2. Procedural Lichtenberg Tree-Root Ground Scar Texture (512x512)
//    R: crisp root-vein core, G: radial progress 0(center)..1(tips), B: scorch char halo
// ============================================================================
function makeLichtenbergTexture() {
  const S = 512;
  const cScorch = document.createElement('canvas');
  const cVein = document.createElement('canvas');
  cScorch.width = cScorch.height = cVein.width = cVein.height = S;
  const gS = cScorch.getContext('2d');
  const gV = cVein.getContext('2d');

  const rng = mulberry32(20261203);
  const segs = [];
  const half = S * 0.5;
  const maxR = S * 0.46;

  function growBranch(x, y, ang, width, depth, rProg) {
    if (depth > 5 || width < 0.38 || rProg > 0.98) return;
    const steps = depth === 0 ? 16 : depth === 1 ? 12 : 8;
    const stepLen = (maxR * (depth === 0 ? 0.052 : 0.042)) * (0.75 + rng() * 0.5);
    let cx = x, cy = y, ca = ang, cw = width;
    for (let i = 0; i < steps; i++) {
      ca += (rng() - 0.5) * (0.52 + depth * 0.12);
      const nx = cx + Math.cos(ca) * stepLen;
      const ny = cy + Math.sin(ca) * stepLen;
      const nr = Math.hypot(nx - half, ny - half) / maxR;
      if (nr >= 0.97) break;
      const nw = cw * (0.935 - depth * 0.012);
      segs.push({ x0: cx, y0: cy, x1: nx, y1: ny, w: cw, r: nr });
      cx = nx; cy = ny; cw = nw;
      // Organic dendritic root forks
      const forkChance = depth === 0 ? 0.34 : depth === 1 ? 0.28 : 0.20;
      if (i > 1 && rng() < forkChance) {
        const side = rng() < 0.5 ? 1 : -1;
        growBranch(cx, cy, ca + side * (0.42 + rng() * 0.55), cw * 0.68, depth + 1, nr);
      }
    }
  }

  const roots = 9;
  for (let i = 0; i < roots; i++) {
    const baseAng = (i / roots) * TAU + (rng() - 0.5) * 0.35;
    growBranch(half, half, baseAng, 3.6, 0, 0);
  }

  // Soft scorch char pass
  gS.lineCap = 'round';
  gS.strokeStyle = '#ffffff';
  gS.shadowColor = '#ffffff';
  gS.shadowBlur = 14;
  for (const s of segs) {
    gS.lineWidth = s.w * 2.8;
    gS.beginPath();
    gS.moveTo(s.x0, s.y0);
    gS.lineTo(s.x1, s.y1);
    gS.stroke();
  }

  // Crisp dendritic vein core pass
  gV.lineCap = 'round';
  gV.strokeStyle = '#ffffff';
  gV.shadowColor = '#ffffff';
  gV.shadowBlur = 2.2;
  for (const s of segs) {
    gV.lineWidth = Math.max(0.75, s.w * 1.05);
    gV.beginPath();
    gV.moveTo(s.x0, s.y0);
    gV.lineTo(s.x1, s.y1);
    gV.stroke();
  }

  const dS = gS.getImageData(0, 0, S, S).data;
  const dV = gV.getImageData(0, 0, S, S).data;
  const out = gV.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const k = (y * S + x) * 4;
      const rad = clamp(Math.hypot(x + 0.5 - half, y + 0.5 - half) / maxR, 0, 1);
      const border = 1.0 - smooth(0.86, 0.99, rad);
      out.data[k]     = Math.round(dV[k + 3] * border);               // R: sharp plasma vein
      out.data[k + 1] = Math.round(rad * 255);                        // G: normalized radial distance
      out.data[k + 2] = Math.round(dS[k + 3] * border);               // B: soft scorched earth char
      out.data[k + 3] = 255;
    }
  }
  gV.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(cVein);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

const LICHT_VS = /* glsl */`
varying vec2 vUv;
varying float vDist;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const LICHT_SCORCH_FS = /* glsl */`
uniform sampler2D uMap;
uniform vec3 uScorchCol, uFog;
uniform float uSpread, uFade, uFogD;
varying vec2 vUv;
varying float vDist;
void main() {
  vec4 t = texture2D(uMap, vUv);
  float prog = t.g;
  float mask = smoothstep(uSpread + 0.04, uSpread - 0.05, prog);
  float charAmt = (t.b * 0.75 + smoothstep(0.22, 0.0, prog) * 0.55) * mask * uFade;
  if (charAmt < 0.01) discard;
  float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
  vec3 col = mix(uScorchCol, uFog, fogAmt);
  gl_FragColor = vec4(col, clamp(charAmt * 0.72, 0.0, 0.72));
}`;

const LICHT_GLOW_FS = /* glsl */`
uniform sampler2D uMap;
uniform vec3 uCoreCol, uMidCol, uEdgeCol;
uniform float uSpread, uHeat, uFogD;
varying vec2 vUv;
varying float vDist;
void main() {
  vec4 t = texture2D(uMap, vUv);
  float vein = t.r;
  float prog = t.g;
  if (vein < 0.015 || prog > uSpread + 0.02) discard;

  float front = exp(-max(0.0, uSpread - prog) * 14.0) * step(uSpread, 0.98);
  float localHeat = uHeat * (1.0 - prog * 0.38) + front * 1.35;
  if (localHeat < 0.01) discard;

  vec3 col = mix(uEdgeCol, uMidCol, clamp(vein * 0.85 + localHeat * 0.35, 0.0, 1.0));
  col = mix(col, uCoreCol * 2.4, smoothstep(0.68, 0.98, vein) * clamp(localHeat, 0.0, 1.3));
  float atten = exp(-vDist * uFogD * 0.5);
  float a = clamp(vein * localHeat, 0.0, 1.0);
  gl_FragColor = vec4(col * a * atten, a);
}`;

// ============================================================================
// 3. Natural Domain-Warped Storm Cloud Sheet (soft, non-lumpy, sheet-lightning lit)
// ============================================================================
function makeStormCloudSheet() {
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
    const nA = makeGridNoise(401 + tile * 37);
    const nB = makeGridNoise(521 + tile * 53);
    const fbm = (x, y) => nA(x, y) * 0.50 + nB(x * 2.07 + 3.1, y * 2.07 + 1.7) * 0.29
                        + nA(x * 4.23 + 7.4, y * 4.23 + 5.2) * 0.14 + nB(x * 8.5 + 2.9, y * 8.5 + 8.1) * 0.07;

    const ox = (tile % 2) * S, oy = Math.floor(tile / 2) * S;
    const dens = new Float32Array(S * S);

    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = ((x + 0.5) / S) * 2 - 1;
        const w = ((y + 0.5) / S) * 2 - 1;
        const radUnwarped = Math.hypot(u, w);
        if (radUnwarped >= 0.92) { dens[y * S + x] = 0; continue; }
        const px = (u + 1) * 1.55 + tile * 2.7;
        const py = (w + 1) * 2.05 + tile * 1.9;
        const wx = fbm(px, py) - 0.5;
        const wy = fbm(px + 5.2, py + 1.3) - 0.5;
        const f = fbm(px + wx * 2.45, py + wy * 2.45);
        const detail = fbm(px * 2.3 + wy * 1.9, py * 2.3 - wx * 1.9);
        const warpedEnv = Math.pow(clamp(1.0 - Math.hypot(u * 0.94 + wx * 0.46, w * 1.06 + wy * 0.44) / 0.98, 0, 1), 1.05);
        const outerFeather = 1.0 - smooth(0.42, 0.90, radUnwarped);
        const cloudFbm = clamp((f * 0.68 + detail * 0.32 - 0.08) / 0.66, 0, 1);
        dens[y * S + x] = clamp(warpedEnv * outerFeather * Math.pow(cloudFbm, 0.95) * 1.48, 0, 1);
      }
    }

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

const STORM_CLOUD_VS = /* glsl */`
attribute vec4 iPos;         // xyz: world pos, w: size
attribute vec4 iState;       // x: lifeU, y: flashPower, z: spin, w: alpha
attribute vec4 iShape;       // x: tile 0..3, y: stretch, z: tilt, w: mistMix
varying vec2 vUv, vLocal, vSpinCS;
varying vec3 vW;
varying vec4 vSt, vSh;
varying float vDist;
void main() {
  vSt = iState; vSh = iShape;
  if (iState.w < 0.003 || iPos.w < 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec4 vc = viewMatrix * vec4(iPos.xyz, 1.0);
  vDist = length(vc.xyz);
  float ma = iShape.z, cm = cos(ma), sm = sin(ma);
  vec2 st = vec2(position.x * iShape.y, position.y);
  vec2 off = vec2(st.x * cm - st.y * sm, st.x * sm + st.y * cm) * iPos.w;
  vc.xy += off;

  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vW = iPos.xyz + camRight * off.x + camUp * off.y;

  float sp = iState.z, cs = cos(sp), ss = sin(sp);
  vSpinCS = vec2(cs, ss);
  vec2 rUv = vec2(position.x * cs - position.y * ss, position.x * ss + position.y * cs) * 1.32;
  vLocal = position.xy * 2.0;
  float k = iShape.x;
  vec2 tileUv = clamp(rUv + 0.5, 0.025, 0.975);
  vUv = tileUv * 0.5 + vec2(mod(k, 2.0), 1.0 - floor(k / 2.0)) * 0.5;
  gl_Position = projectionMatrix * vc;
}`;

const STORM_CLOUD_FS = /* glsl */`
${NOISE}
uniform sampler2D uCloudMap;
uniform float uT, uFogD;
uniform vec3 uFlashAt, uFog, uDarkBelly, uDarkTop, uCoreCol, uMidCol, uEdgeCol;
varying vec2 vUv, vLocal, vSpinCS;
varying vec3 vW;
varying vec4 vSt, vSh;
varying float vDist;
void main() {
  vec2 drift = vec2(
    noise2(vLocal * 1.6 + vec2(uT * 0.26, vSh.x * 3.1)) - 0.5,
    noise2(vLocal * 1.6 + vec2(-vSh.x * 2.4, uT * 0.22)) - 0.5
  ) * 0.016;
  vec4 tex = texture2D(uCloudMap, vUv + drift);
  float wispy = tex.a * mix(1.0, smoothstep(0.0, 0.85, tex.a), vSt.x * 0.75);
  float a = wispy * vSt.w * smoothstep(0.8, 3.4, vDist);
  if (a < 0.003) discard;

  vec2 nTex = tex.rg * 2.0 - 1.0;
  vec2 nView = vec2(nTex.x * vSpinCS.x + nTex.y * vSpinCS.y, -nTex.x * vSpinCS.y + nTex.y * vSpinCS.x);
  float skyLit = clamp(0.45 + 0.35 * nView.y + 0.12 * nView.x, 0.0, 1.0);
  vec3 col = mix(uDarkBelly, uDarkTop, skyLit + vSh.w * 0.25);

  // Internal 3D sheet-lightning illumination through the storm cloud bank!
  float dFlash = length(vW - uFlashAt);
  float scatter = exp(-dFlash * 0.16) * vSt.y * (0.42 + 0.78 * tex.b);
  vec3 lTint = mix(uEdgeCol, uMidCol * 1.35, clamp(tex.b * 0.8 + 0.2, 0.0, 1.0));
  lTint = mix(lTint, uCoreCol * 1.6, smoothstep(0.85, 1.6, scatter));
  col += lTint * scatter;

  float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
  col = mix(col, uFog, fogAmt * (1.0 - 0.4 * min(scatter, 1.0)));
  gl_FragColor = vec4(col, clamp(a, 0.0, 0.78));
}`;

// ============================================================================
// 4. Plasma Contact Knots / Fork Flares & Velocity-Stretched Electric Sparks
// ============================================================================
const KNOT_VS = /* glsl */`
attribute vec4 iKnot;        // xyz: world pos, w: radius
attribute vec4 iKnotSt;      // x: power, y: spin, z: stretchX, w: tone
varying vec2 vQ;
varying float vPow, vTone, vDist;
void main() {
  if (iKnotSt.x <= 0.004 || iKnot.w <= 0.005) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec4 vc = viewMatrix * vec4(iKnot.xyz, 1.0);
  vDist = length(vc.xyz);
  float a = iKnotSt.y, cs = cos(a), ss = sin(a);
  vec2 q = position.xy * 2.0;
  vec2 rq = vec2(q.x * cs - q.y * ss, q.x * ss + q.y * cs);
  vc.xy += rq * iKnot.w;
  vQ = q * vec2(1.0, iKnotSt.z);
  vPow = iKnotSt.x;
  vTone = iKnotSt.w;
  gl_Position = projectionMatrix * vc;
}`;

const KNOT_FS = /* glsl */`
uniform vec3 uCoreCol, uMidCol, uEdgeCol, uAltCol;
uniform float uFogD;
varying vec2 vQ;
varying float vPow, vTone, vDist;
void main() {
  float r = length(vQ);
  if (r >= 0.999) discard;
  float omr = max(1e-4, 1.0 - r);
  // Crisp 4-point star flare + round plasma core
  float star = exp(-abs(vQ.x) * 9.0) * exp(-abs(vQ.y) * 2.2) + exp(-abs(vQ.y) * 9.0) * exp(-abs(vQ.x) * 2.2);
  float orb  = pow(omr, 2.8);
  float heart = pow(omr, 6.5);
  vec3 edge = mix(uEdgeCol, uAltCol, vTone);
  vec3 col = edge * (orb * 0.85) + uMidCol * ((orb + star * 0.85) * 1.25) + uCoreCol * ((heart + star * 0.55) * 2.6);
  float atten = exp(-vDist * uFogD * 0.45);
  float a = clamp((orb + star * 0.65) * vPow, 0.0, 1.0);
  gl_FragColor = vec4(col * vPow * atten, a);
}`;

const SPARK_VS = /* glsl */`
attribute vec4 iPos;         // xyz: world pos, w: size
attribute vec4 iVel;         // xyz: world velocity, w: alpha
varying vec2 vQ;
varying float vA, vDist;
void main() {
  if (iVel.w <= 0.004) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec4 vc = viewMatrix * vec4(iPos.xyz, 1.0);
  vDist = length(vc.xyz);
  vec3 vv = (viewMatrix * vec4(iVel.xyz, 0.0)).xyz;
  float sp = length(vv.xy);
  vec2 dir = sp > 0.02 ? vv.xy / sp : vec2(0.0, 1.0);
  vec2 perp = vec2(-dir.y, dir.x);
  float stretch = clamp(1.4 + sp * 0.28, 1.4, 8.5);
  vec2 q = position.xy * 2.0;
  vc.xy += (dir * q.y * stretch + perp * q.x) * iPos.w;
  vQ = q;
  vA = iVel.w;
  gl_Position = projectionMatrix * vc;
}`;

const SPARK_FS = /* glsl */`
uniform vec3 uCoreCol, uMidCol, uEdgeCol;
uniform float uFogD;
varying vec2 vQ;
varying float vA, vDist;
void main() {
  float r = length(vQ);
  if (r >= 0.999) discard;
  float omr = max(1e-4, 1.0 - r);
  float core = pow(omr, 4.2);
  float glow = pow(omr, 1.5);
  vec3 col = mix(uEdgeCol, uMidCol, glow) + uCoreCol * (core * 2.5);
  float atten = exp(-vDist * uFogD * 0.45);
  gl_FragColor = vec4(col * vA * atten, clamp(glow * vA, 0.0, 1.0));
}`;

// ============================================================================
// 5. Tesla Singularity Sphere & Broken-Earth Shaders
// ============================================================================
const TESLA_ORB_VS = /* glsl */`
varying vec3 vN, vV, vLP;
void main() {
  vLP = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const TESLA_ORB_FS = /* glsl */`
${NOISE}
uniform float uT, uPulse, uShow;
uniform vec3 uSleeveCol, uCoreCol, uMidCol, uEdgeCol;
varying vec3 vN, vV, vLP;
void main() {
  if (uShow <= 0.005) discard;
  float ndv = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
  float omN = max(1e-4, 1.0 - ndv);
  float fres = pow(omN, 2.3);
  float swirl = noise2(vLP.xy * 3.8 + vec2(uT * 3.6, -uT * 2.9)) * 0.6
              + noise2(vLP.yz * 7.2 - vec2(uT * 5.2, uT * 4.1)) * 0.4;
  float veins = smoothstep(0.66, 0.92, swirl + fres * 0.25);
  vec3 col = uSleeveCol * 0.85;
  col += uEdgeCol * (fres * 1.4 + veins * 0.9);
  col += uMidCol * (pow(omN, 5.0) * (1.5 + uPulse) + veins * 1.35);
  col += uCoreCol * (pow(omN, 11.0) * (2.2 + uPulse * 1.5) + smoothstep(0.84, 0.98, swirl) * 1.8);
  gl_FragColor = vec4(col, clamp(uShow * (0.86 + 0.14 * fres), 0.0, 0.98));
}`;

const CRACK_VS = /* glsl */`
varying vec2 vW;
varying float vDist;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xz;
  vec4 mv = viewMatrix * wp;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const CRACK_FS = /* glsl */`
${BROKEN_EARTH_GLSL}
uniform float uProgress, uR, uHeat, uFade, uTime, uFogD, uMode;
uniform vec3 uCoreCol, uMidCol, uEdgeCol, uScorchCol, uFog;
varying vec2 vW;
varying float vDist;
void main() {
  float reach = 0.0;
  float edgeMask = 0.0;
  if (uMode < 0.5) {
    float r = length(vW);
    float ang = r > 1e-4 ? atan(vW.y, vW.x) : 0.0;
    float star = 0.78 + 0.22 * cos(ang * 7.0 + sin(r * 1.1));
    float maxR = uR * uProgress * star;
    if (r > maxR + 0.5) discard;
    reach = clamp(1.0 - r / max(0.01, maxR), 0.0, 1.0);
    edgeMask = smoothstep(maxR + 0.35, maxR - 0.55, r);
  } else {
    float frontZ = mix(-9.5, 11.2, uProgress);
    float hw = 1.6 + 0.35 * sin(vW.y * 0.8 + 1.1);
    if (vW.y < -10.2 || vW.y > frontZ + 0.6 || abs(vW.x) > hw + 0.8) discard;
    reach = clamp(1.0 - abs(vW.x) / hw, 0.0, 1.0);
    edgeMask = smoothstep(hw + 0.4, hw - 0.4, abs(vW.x)) * smoothstep(frontZ + 0.4, frontZ - 0.8, vW.y);
  }
  vec4 ea = earthAt(vW);
  float glowSpread = crackGlowAt(vW);
  float seam = max(ea.a, glowSpread * 0.62);
  float pulse = 0.82 + 0.18 * sin(uTime * 16.0 - length(vW) * 2.2);
  float lava = seam * smoothstep(0.0, 0.16, reach) * uHeat * pulse;
  float charAmt = (0.28 + seam * 0.72) * edgeMask * uFade;
  float a = clamp(max(charAmt * 0.75, lava), 0.0, 0.96) * edgeMask * uFade;
  if (a < 0.008) discard;

  vec3 glow = mix(uEdgeCol * 1.2, uMidCol * 1.65, clamp(seam * 1.1 + reach * 0.35, 0.0, 1.0));
  glow = mix(glow, uCoreCol * 2.2, smoothstep(0.55, 0.95, seam) * clamp(uHeat * 0.75, 0.0, 1.0));
  vec3 outCol = mix(uScorchCol, glow, clamp(lava * 1.25, 0.0, 1.0));
  float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.9);
  outCol = mix(outCol, uFog, fogAmt * (1.0 - 0.55 * clamp(lava, 0.0, 1.0)));
  gl_FragColor = vec4(outCol, a);
}`;

const PLATE_VS = /* glsl */`
attribute vec4 aPlate;
attribute vec4 aKind;
attribute vec2 aEarth;
uniform float uT, uSettle, uSink;
varying float vSide, vLift, vDown, vTone;
varying vec3 vN, vW;
varying vec2 vEarth;
void main() {
  float e = uT - aPlate.z;
  float up = clamp(e / 0.10, 0.0, 1.0);
  float omu = 1.0 - up;
  up = 1.0 - omu * omu * omu;
  float hold = mix(1.0, 0.55, uSettle) * (1.0 - uSink);
  float lift = e < 0.0 ? 0.0 : up * hold;
  vec3 p = position;
  if (lift <= 0.001) {
    p.y = aKind.z - 0.62;
  } else {
    float tilt = (0.16 + aPlate.w * 0.24) * lift;
    vec2 out2 = aPlate.xy;
    float rl = length(out2);
    vec2 axis = rl > 0.001 ? vec2(-out2.y, out2.x) / rl : vec2(1.0, 0.0);
    vec3 rel = p - vec3(aPlate.x, aKind.z, aPlate.y);
    float cs = cos(tilt), sn = sin(tilt);
    rel = rel * cs + cross(vec3(axis.x, 0.0, axis.y), rel) * sn
        + vec3(axis.x, 0.0, axis.y) * dot(vec3(axis.x, 0.0, axis.y), rel) * (1.0 - cs);
    p = rel + vec3(aPlate.x, aKind.z + (0.14 + aKind.x * 0.28) * lift - uSink * 0.45, aPlate.y);
    vN = normal * cs + cross(vec3(axis.x, 0.0, axis.y), normal) * sn;
  }
  if (lift <= 0.001) vN = normal;
  vSide = aKind.y; vLift = lift; vDown = aKind.w; vTone = aKind.x; vEarth = aEarth;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const PLATE_FS = /* glsl */`
${BROKEN_EARTH_GLSL}
uniform vec3 uSun, uSide, uMidCol, uEdgeCol;
uniform float uGlow, uHeat;
varying float vSide, vLift, vDown, vTone;
varying vec3 vN, vW;
varying vec2 vEarth;
void main() {
  if (vLift <= 0.002) discard;
  vec3 N = normalize(vN);
  float lit = clamp(dot(N, uSun), 0.0, 1.0) * 0.55 + 0.45;
  vec3 base = vSide > 0.5 ? uSide * (0.72 + 0.28 * vTone) : vec3(0.24, 0.29, 0.25) * (0.82 + 0.26 * vTone);
  vec3 c = base * lit;
  if (vSide < 0.5) {
    vec4 cr = earthAt(vEarth);
    c = mix(c, uMidCol * 1.35, cr.a * uHeat * 0.65);
  } else {
    c += mix(uEdgeCol, uMidCol, 0.65) * (vDown * uGlow * 1.15);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

// ============================================================================
// Main Factory
// ============================================================================
export function createSerpentLightningFx({
  heightAt = () => 0,
  fog = { colour: new THREE.Vector3(0.03, 0.06, 0.05), density: 0.011 },
  sun = new THREE.Vector3(-0.38, 0.84, 0.38).normalize(),
  seed = 20261204,
  palette = 'emerald',
} = {}) {
  const rng = mulberry32(seed);
  const object = new THREE.Group();
  object.name = 'serpent-lightning-fx';

  const fogVec = fog.colour
    ? (fog.colour.isVector3 ? fog.colour.clone() : new THREE.Vector3(fog.colour[0], fog.colour[1], fog.colour[2]))
    : new THREE.Vector3(0.03, 0.06, 0.05);
  const fogD = { value: fog.density ?? 0.011 };

  // Shared live palette vectors so setPalette() updates every shader immediately (even while paused!)
  const palCore   = new THREE.Vector3();
  const palMid    = new THREE.Vector3();
  const palEdge   = new THREE.Vector3();
  const palAlt    = new THREE.Vector3();
  const palSleeve = new THREE.Vector3();
  const palScorch = new THREE.Vector3();
  const palBelly  = new THREE.Vector3();
  const palTop    = new THREE.Vector3();
  const palLight  = new THREE.Vector3();
  let curPalette  = 'emerald';

  const tmpCol = new THREE.Color();
  const setHexVec = (v3, hex) => {
    tmpCol.set(hex);
    v3.set(tmpCol.r, tmpCol.g, tmpCol.b);
  };

  function applyPaletteVectors(id) {
    curPalette = LIGHTNING_PALETTES[id] ? id : 'emerald';
    const P = LIGHTNING_PALETTES[curPalette];
    setHexVec(palCore, P.core);
    setHexVec(palMid, P.mid);
    setHexVec(palEdge, P.edge);
    setHexVec(palAlt, P.alt);
    setHexVec(palSleeve, P.sleeve);
    setHexVec(palScorch, P.scorch);
    palBelly.set(...P.cloudBelly);
    palTop.set(...P.cloudTop);
    palLight.set(...P.light);
  }
  applyPaletteVectors(palette);

  const waves = createVfxWaves({ heightAt, fog: { colour: fogVec, density: fogD.value }, seed: seed + 19 });
  const aftermath = createVfxAftermath({ heightAt, fog: { colour: fogVec, density: fogD.value }, seed: seed + 43 });
  object.add(waves.object, aftermath.object);

  // ---- 1. Instanced Capsule-Jointed Arc Pool (Dark Ionized Sleeve + HDR Additive Core)
  const MAX_SEGS = 1100;
  const arcBase = buildArcCapsuleGeometry();
  const arcGeo = new THREE.InstancedBufferGeometry();
  arcGeo.index = arcBase.index;
  arcGeo.attributes.position = arcBase.attributes.position;
  arcGeo.attributes.aCap = arcBase.attributes.aCap;

  const segAArr     = new Float32Array(MAX_SEGS * 4);
  const segBArr     = new Float32Array(MAX_SEGS * 4);
  const segPathArr  = new Float32Array(MAX_SEGS * 4);
  const segStyleArr = new Float32Array(MAX_SEGS * 4);
  arcGeo.setAttribute('iA', new THREE.InstancedBufferAttribute(segAArr, 4).setUsage(THREE.DynamicDrawUsage));
  arcGeo.setAttribute('iB', new THREE.InstancedBufferAttribute(segBArr, 4).setUsage(THREE.DynamicDrawUsage));
  arcGeo.setAttribute('iPath', new THREE.InstancedBufferAttribute(segPathArr, 4).setUsage(THREE.DynamicDrawUsage));
  arcGeo.setAttribute('iStyle', new THREE.InstancedBufferAttribute(segStyleArr, 4).setUsage(THREE.DynamicDrawUsage));
  arcGeo.instanceCount = 0;

  const uTime = { value: 0 };
  const arcSleeveMat = new THREE.ShaderMaterial({
    uniforms: {
      uT: uTime, uSleeveScale: { value: 2.35 },
      uSleeveCol: { value: palSleeve }, uFog: { value: fogVec }, uFogD: fogD,
    },
    vertexShader: ARC_VS, fragmentShader: ARC_SLEEVE_FS,
    ...darkLayer({ side: THREE.DoubleSide }),
  });
  const arcSleeveMesh = new THREE.Mesh(arcGeo, arcSleeveMat);
  arcSleeveMesh.renderOrder = 8;
  arcSleeveMesh.frustumCulled = false;
  object.add(arcSleeveMesh);

  const arcMat = new THREE.ShaderMaterial({
    uniforms: {
      uT: uTime, uSleeveScale: { value: 1.0 },
      uCoreCol: { value: palCore }, uMidCol: { value: palMid },
      uEdgeCol: { value: palEdge }, uAltCol: { value: palAlt }, uFogD: fogD,
    },
    vertexShader: ARC_VS, fragmentShader: ARC_FS,
    ...additive({ side: THREE.DoubleSide }),
  });
  const arcMesh = new THREE.Mesh(arcGeo, arcMat);
  arcMesh.renderOrder = 14;
  arcMesh.frustumCulled = false;
  object.add(arcMesh);

  const bolts = [];

  // Multi-tier 3D fractal bolt builder with sharp zig-zag kinks + tapering + optional ground hugging
  function buildFractalSegs(ax, ay, az, bx, by, bz, {
    w0 = 0.24, w1 = 0.10, steps = 18, jag = 1.15, tier = 0,
    sStart = 0, sEnd = 1, hugGround = false, sleeve = true, alt = false,
  } = {}, outSegs = [], outKnots = []) {
    const pts = [[ax, ay, az]];
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const totalLen = Math.hypot(dx, dy, dz) || 1;
    // Two orthogonal vectors perpendicular to bolt axis
    let ux = -dz, uy = 0, uz = dx;
    let ul = Math.hypot(ux, uy, uz);
    if (ul < 1e-3) { ux = 1; uy = 0; uz = 0; ul = 1; }
    ux /= ul; uz /= ul;
    let vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux;
    const vl = Math.hypot(vx, vy, vz) || 1;
    vx /= vl; vy /= vl; vz /= vl;

    let offU = 0, offV = 0;
    for (let i = 1; i < steps; i++) {
      const u = i / steps;
      const env = Math.sin(u * Math.PI);
      // Random walk + sharp angular elbows for authentic jagged electrical path
      const kick = (i % 4 === 0 ? 1.85 : 0.95) * jag * (totalLen / Math.max(8, steps)) * 0.55;
      offU = offU * 0.58 + (rng() - 0.5) * 2.0 * kick;
      offV = offV * 0.58 + (rng() - 0.5) * 2.0 * kick;
      let px = mix(ax, bx, u) + (ux * offU + vx * offV) * env;
      let py = mix(ay, by, u) + (uy * offU + vy * offV) * env;
      let pz = mix(az, bz, u) + (uz * offU + vz * offV) * env;
      if (hugGround) py = heightAt(px, pz) + 0.08 + Math.abs(offV) * 0.22;
      else py = Math.max(0.08, py);
      pts.push([px, py, pz]);
    }
    pts.push([bx, hugGround ? heightAt(bx, bz) + 0.07 : by, bz]);

    for (let i = 0; i < pts.length - 1; i++) {
      const u0 = i / (pts.length - 1);
      const u1 = (i + 1) / (pts.length - 1);
      const p0 = pts[i], p1 = pts[i + 1];
      const hw0 = mix(w0, w1, u0) * 0.5;
      const hw1 = mix(w0, w1, u1) * 0.5;
      const s0 = mix(sStart, sEnd, u0);
      const s1 = mix(sStart, sEnd, u1);
      outSegs.push({
        ax: p0[0], ay: p0[1], az: p0[2], hw0,
        bx: p1[0], by: p1[1], bz: p1[2], hw1,
        s0, s1,
        jitter: Math.min(0.28, (hw0 + hw1) * (tier === 0 ? 0.95 : 1.35)),
        seed: rng(),
        styleW: sleeve ? (alt ? 0.85 : 0.05) : -1.0,
        tierScale: tier === 0 ? 1.0 : tier === 1 ? 0.82 : 0.65,
      });

      // Spawn secondary & fine hair-thin tertiary branches!
      if (tier < 2 && i > 1 && i < pts.length - 2) {
        const branchProb = tier === 0 ? 0.34 : 0.24;
        if (rng() < branchProb) {
          const bLen = totalLen * (tier === 0 ? (0.24 + rng() * 0.28) : (0.18 + rng() * 0.22));
          const spreadA = (rng() - 0.5) * 2.4;
          const outU = Math.cos(spreadA), outV = Math.sin(spreadA);
          let tx = p0[0] + (dx / totalLen) * bLen * 0.68 + (ux * outU + vx * outV) * bLen * 0.74;
          let ty = p0[1] + (dy / totalLen) * bLen * 0.68 + (uy * outU + vy * outV) * bLen * 0.55;
          let tz = p0[2] + (dz / totalLen) * bLen * 0.68 + (uz * outU + vz * outV) * bLen * 0.74;
          if (hugGround) ty = heightAt(tx, tz) + 0.07;
          else ty = Math.max(0.12, ty);

          if (tier === 0 && outKnots.length < 16) {
            outKnots.push({ x: p0[0], y: p0[1], z: p0[2], r: w0 * 3.2, s: s0 });
          }
          buildFractalSegs(p0[0], p0[1], p0[2], tx, ty, tz, {
            w0: hw0 * 1.45, w1: Math.max(0.024, hw0 * 0.22),
            steps: tier === 0 ? 9 : 5,
            jag: jag * 1.15,
            tier: tier + 1,
            sStart: s0,
            sEnd: Math.min(1.15, s0 + (1 - s0) * 0.68),
            hugGround,
            sleeve: false,
            alt: rng() < 0.45,
          }, outSegs, outKnots);
        }
      }
    }
    return { segs: outSegs, knots: outKnots };
  }

  function spawnBolt(ax, ay, az, bx, by, bz, opts = {}) {
    const {
      life = 0.46, leadTime = 0.055, gain = 1.45, restrike = true,
      ...buildOpts
    } = opts;
    const { segs, knots } = buildFractalSegs(ax, ay, az, bx, by, bz, buildOpts);
    if (bolts.length >= 28) bolts.shift();
    bolts.push({ segs, knots, t: 0, life, leadTime, gain, restrike, phase: rng() * TAU });
  }

  // ---- 2. Lichtenberg Ground Burn Decals (NormalBlending scorch + AdditiveBlending molten veins)
  const lichtTex = makeLichtenbergTexture();
  const lichtPlane = new THREE.PlaneGeometry(21, 21).rotateX(-Math.PI / 2);
  const lichtScorchU = {
    uMap: { value: lichtTex }, uScorchCol: { value: palScorch }, uFog: { value: fogVec },
    uSpread: { value: 0 }, uFade: { value: 0 }, uFogD: fogD,
  };
  const lichtScorchMesh = new THREE.Mesh(
    lichtPlane,
    new THREE.ShaderMaterial({ uniforms: lichtScorchU, vertexShader: LICHT_VS, fragmentShader: LICHT_SCORCH_FS, ...darkLayer({ polygonOffset: true, polygonOffsetFactor: -1 }) }),
  );
  lichtScorchMesh.position.y = 0.025;
  lichtScorchMesh.renderOrder = 2;
  lichtScorchMesh.visible = false;
  object.add(lichtScorchMesh);

  const lichtGlowU = {
    uMap: { value: lichtTex }, uCoreCol: { value: palCore }, uMidCol: { value: palMid }, uEdgeCol: { value: palEdge },
    uSpread: { value: 0 }, uHeat: { value: 0 }, uFogD: fogD,
  };
  const lichtGlowMesh = new THREE.Mesh(
    lichtPlane,
    new THREE.ShaderMaterial({ uniforms: lichtGlowU, vertexShader: LICHT_VS, fragmentShader: LICHT_GLOW_FS, ...additive() }),
  );
  lichtGlowMesh.position.y = 0.035;
  lichtGlowMesh.renderOrder = 4;
  lichtGlowMesh.visible = false;
  object.add(lichtGlowMesh);

  // ---- 3. Broken-Earth Cracks + Heaved Crater Slabs
  const earth = brokenEarth();
  const earthU = {
    ...earthUniforms(earth),
    uProgress: { value: 0 }, uR: { value: 8.0 }, uHeat: { value: 0 }, uFade: { value: 1 },
    uTime, uFogD: fogD, uMode: { value: 0 },
    uCoreCol: { value: palCore }, uMidCol: { value: palMid }, uEdgeCol: { value: palEdge },
    uScorchCol: { value: palScorch }, uFog: { value: fogVec },
  };
  const earthMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({ uniforms: earthU, vertexShader: CRACK_VS, fragmentShader: CRACK_FS, transparent: true, depthWrite: false }),
  );
  earthMesh.position.y = 0.02;
  earthMesh.renderOrder = 3;
  earthMesh.visible = false;
  object.add(earthMesh);

  const plateU = {
    ...earthUniforms(earth),
    uT: { value: -1 }, uSettle: { value: 0 }, uSink: { value: 0 },
    uSun: { value: sun.clone() }, uSide: { value: new THREE.Vector3(0.18, 0.21, 0.19) },
    uMidCol: { value: palMid }, uEdgeCol: { value: palEdge }, uGlow: { value: 0 }, uHeat: { value: 0 },
  };
  const platesMesh = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.ShaderMaterial({ uniforms: plateU, vertexShader: PLATE_VS, fragmentShader: PLATE_FS }),
  );
  platesMesh.frustumCulled = false;
  platesMesh.visible = false;
  object.add(platesMesh);

  let builtPlateKind = null;
  function buildPlates(kind) {
    builtPlateKind = kind;
    let cells = [];
    if (kind === 'rail') {
      for (const zc of [-7.0, -2.5, 2.0, 6.5]) {
        for (const c of earth.platesAround(0, zc, 0.35, 2.2)) {
          if (Math.abs(c.cx) < 2.1 && c.cz > -9.2 && c.cz < 10.6) cells.push(c);
        }
      }
      cells = cells.slice(0, 38);
    } else {
      cells = earth.platesAround(0, 0, 0.75, 4.8);
    }
    if (!cells.length) { platesMesh.userData.ready = false; return; }
    const rP = mulberry32(kind === 'rail' ? 911 : 613);
    const pos = [], nor = [], pl = [], kd = [], ea = [], idx = [];
    const addV = (x, y, z, nx, ny, nz, cx, cz, when, d1, d2, side, gy, down, ex, ez) => {
      pos.push(x, y, z); nor.push(nx, ny, nz); pl.push(cx, cz, when, d1); kd.push(d2, side, gy, down); ea.push(ex, ez);
      return pos.length / 3 - 1;
    };
    for (const cell of cells) {
      const cx = cell.cx, cz = cell.cz;
      const when = kind === 'rail'
        ? clamp((cz + 9.2) / 19.8, 0, 1) * 0.28 + rP() * 0.02
        : 0.015 + clamp(Math.hypot(cx, cz) / 5.0, 0, 1) * 0.14 + rP() * 0.03;
      const gap = 0.035;
      const pts = cell.pts.map(([x, z]) => {
        const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz) || 1, k = Math.max(0, d - gap) / d;
        return [cx + dx * k, cz + dz * k, x, z];
      });
      const gy = heightAt(cx, cz) + 0.02;
      const th = 0.12 + rP() * 0.15, top = gy + th, foot = gy - 0.52;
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
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(kd, 4));
    g.setAttribute('aEarth', new THREE.Float32BufferAttribute(ea, 2));
    g.setIndex(idx);
    if (platesMesh.geometry) platesMesh.geometry.dispose();
    platesMesh.geometry = g;
    platesMesh.userData.ready = idx.length > 0;
  }
  earth.ready.then(() => { if (builtPlateKind) buildPlates(builtPlateKind); });

  // ---- 4. Natural Depth-Sorted Storm Cloud Pool
  const MAX_CLOUDS = 56;
  const cloudBase = new THREE.PlaneGeometry(1, 1, 1, 1);
  const cloudGeo = new THREE.InstancedBufferGeometry();
  cloudGeo.index = cloudBase.index;
  cloudGeo.attributes.position = cloudBase.attributes.position;
  const clPosArr = new Float32Array(MAX_CLOUDS * 4);
  const clStArr  = new Float32Array(MAX_CLOUDS * 4);
  const clShArr  = new Float32Array(MAX_CLOUDS * 4);
  cloudGeo.setAttribute('iPos', new THREE.InstancedBufferAttribute(clPosArr, 4).setUsage(THREE.DynamicDrawUsage));
  cloudGeo.setAttribute('iState', new THREE.InstancedBufferAttribute(clStArr, 4).setUsage(THREE.DynamicDrawUsage));
  cloudGeo.setAttribute('iShape', new THREE.InstancedBufferAttribute(clShArr, 4).setUsage(THREE.DynamicDrawUsage));
  cloudGeo.instanceCount = 0;

  const cloudTex = makeStormCloudSheet();
  const cloudFlashAt = new THREE.Vector3(0, 14, 0);
  let cloudFlashPow = 0;
  const cloudMat = new THREE.ShaderMaterial({
    uniforms: {
      uCloudMap: { value: cloudTex }, uT: uTime, uFogD: fogD,
      uFlashAt: { value: cloudFlashAt }, uFog: { value: fogVec },
      uDarkBelly: { value: palBelly }, uDarkTop: { value: palTop },
      uCoreCol: { value: palCore }, uMidCol: { value: palMid }, uEdgeCol: { value: palEdge },
    },
    vertexShader: STORM_CLOUD_VS, fragmentShader: STORM_CLOUD_FS,
    ...darkLayer(),
  });
  const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
  cloudMesh.renderOrder = 5;
  cloudMesh.frustumCulled = false;
  cloudMesh.visible = false;
  object.add(cloudMesh);
  const clouds = [];

  function spawnCloud(x, y, z, vx, vy, vz, {
    r0 = 4.2, r1 = 8.8, life = 2.8, alpha = 0.44, drag = 1.4, rise = 0.4, stretch = 1.55, mist = 0.0,
  } = {}) {
    if (clouds.length >= MAX_CLOUDS) clouds.shift();
    clouds.push({
      x, y, z, vx, vy, vz, r0, r1, life, t: 0, alpha, drag, rise, stretch, mist,
      tile: Math.floor(rng() * 4), spin: rng() * TAU, spinV: (rng() - 0.5) * 0.25,
      tilt: (rng() - 0.5) * 0.28, d2: 0,
    });
  }

  // ---- 5. Plasma Knots / Flares & Electric Sparks + Bouncing Rocks
  const MAX_KNOTS = 80;
  const knotBase = new THREE.PlaneGeometry(1, 1, 1, 1);
  const knotGeo = new THREE.InstancedBufferGeometry();
  knotGeo.index = knotBase.index;
  knotGeo.attributes.position = knotBase.attributes.position;
  const knPosArr = new Float32Array(MAX_KNOTS * 4);
  const knStArr  = new Float32Array(MAX_KNOTS * 4);
  knotGeo.setAttribute('iKnot', new THREE.InstancedBufferAttribute(knPosArr, 4).setUsage(THREE.DynamicDrawUsage));
  knotGeo.setAttribute('iKnotSt', new THREE.InstancedBufferAttribute(knStArr, 4).setUsage(THREE.DynamicDrawUsage));
  knotGeo.instanceCount = 0;

  const knotMesh = new THREE.Mesh(
    knotGeo,
    new THREE.ShaderMaterial({
      uniforms: { uCoreCol: { value: palCore }, uMidCol: { value: palMid }, uEdgeCol: { value: palEdge }, uAltCol: { value: palAlt }, uFogD: fogD },
      vertexShader: KNOT_VS, fragmentShader: KNOT_FS, ...additive(),
    }),
  );
  knotMesh.renderOrder = 16;
  knotMesh.frustumCulled = false;
  object.add(knotMesh);
  const knots = [];

  function spawnKnot(x, y, z, r = 1.2, life = 0.22, power = 1.25, stretch = 1.0) {
    if (knots.length >= MAX_KNOTS) knots.shift();
    knots.push({ x, y, z, r, life, t: 0, power, stretch, spin: rng() * TAU, tone: rng() });
  }

  const MAX_SPARKS = 260;
  const spkGeo = new THREE.InstancedBufferGeometry();
  spkGeo.index = knotBase.index;
  spkGeo.attributes.position = knotBase.attributes.position;
  const spkPosArr = new Float32Array(MAX_SPARKS * 4);
  const spkVelArr = new Float32Array(MAX_SPARKS * 4);
  spkGeo.setAttribute('iPos', new THREE.InstancedBufferAttribute(spkPosArr, 4).setUsage(THREE.DynamicDrawUsage));
  spkGeo.setAttribute('iVel', new THREE.InstancedBufferAttribute(spkVelArr, 4).setUsage(THREE.DynamicDrawUsage));
  spkGeo.instanceCount = 0;

  const sparkMesh = new THREE.Mesh(
    spkGeo,
    new THREE.ShaderMaterial({
      uniforms: { uCoreCol: { value: palCore }, uMidCol: { value: palMid }, uEdgeCol: { value: palEdge }, uFogD: fogD },
      vertexShader: SPARK_VS, fragmentShader: SPARK_FS, ...additive(),
    }),
  );
  sparkMesh.renderOrder = 17;
  sparkMesh.frustumCulled = false;
  object.add(sparkMesh);
  const sparks = [];

  function burstSparks(cx, cy, cz, count = 40, speed = 18, life = 0.9, size = 0.085, upBias = 0.35) {
    for (let i = 0; i < count; i++) {
      if (sparks.length >= MAX_SPARKS) sparks.shift();
      const a = rng() * TAU;
      const el = (rng() - 0.32) * 1.45;
      const sp = speed * (0.35 + rng() * 0.85);
      sparks.push({
        x: cx + (rng() - 0.5) * 0.4, y: cy + rng() * 0.3, z: cz + (rng() - 0.5) * 0.4,
        vx: Math.cos(a) * Math.cos(el) * sp,
        vy: Math.abs(Math.sin(el)) * sp + upBias * speed * 0.45,
        vz: Math.sin(a) * Math.cos(el) * sp,
        size: size * (0.65 + rng() * 0.75), life: life * (0.6 + rng() * 0.7), t: 0,
      });
    }
  }

  const MAX_ROCKS = 40;
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockPosAttr = rockGeo.attributes.position;
  const rj = mulberry32(808);
  for (let i = 0; i < rockPosAttr.count; i++) {
    const s = 0.75 + rj() * 0.45;
    rockPosAttr.setXYZ(i, rockPosAttr.getX(i) * s, rockPosAttr.getY(i) * s * 0.76, rockPosAttr.getZ(i) * s);
  }
  rockGeo.computeVertexNormals();
  const rockMesh = new THREE.InstancedMesh(
    rockGeo,
    new THREE.ShaderMaterial({
      uniforms: { uSun: { value: sun.clone() }, uAmb: { value: new THREE.Vector3(0.28, 0.34, 0.30) } },
      vertexShader: ROCK_VS, fragmentShader: ROCK_FS,
    }),
    MAX_ROCKS,
  );
  rockMesh.frustumCulled = false;
  rockMesh.count = 0;
  const rockPal = ['#353c35', '#464f46', '#566055', '#2a3029'].map((h) => new THREE.Color(h));
  for (let i = 0; i < MAX_ROCKS; i++) rockMesh.setColorAt(i, rockPal[i % rockPal.length]);
  if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
  object.add(rockMesh);
  const rocks = [];
  const tmpM = new THREE.Matrix4(), tmpP = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpS = new THREE.Vector3();

  // ---- 6. Mode-Specific Centerpieces (Tesla Singularity + Rune Seals)
  const runePic = runeCirclePicture();
  const teslaGroup = new THREE.Group();
  teslaGroup.visible = false;
  object.add(teslaGroup);

  const teslaOrbMat = new THREE.ShaderMaterial({
    uniforms: {
      uT: uTime, uPulse: { value: 0 }, uShow: { value: 0 },
      uSleeveCol: { value: palSleeve }, uCoreCol: { value: palCore },
      uMidCol: { value: palMid }, uEdgeCol: { value: palEdge },
    },
    vertexShader: TESLA_ORB_VS, fragmentShader: TESLA_ORB_FS,
    transparent: true, depthWrite: true,
  });
  const teslaOrb = new THREE.Mesh(new THREE.SphereGeometry(1.35, 32, 24), teslaOrbMat);
  teslaOrb.position.set(0, 4.6, 0);
  teslaOrb.renderOrder = 9;
  teslaGroup.add(teslaOrb);

  const bindSealPalette = (seal, useAlt = false) => {
    const U = seal.material.uniforms;
    U.uCore.value = palCore;
    U.uMain.value = palMid;
    U.uDeep.value = useAlt ? palAlt : palEdge;
    return seal;
  };

  const teslaSealA = bindSealPalette(createRuneCircle({ picture: runePic, radius: 3.1 }));
  teslaSealA.position.set(0, 4.6, 0);
  teslaSealA.rotation.x = 0.55;
  teslaGroup.add(teslaSealA);

  const teslaSealB = bindSealPalette(createRuneCircle({ picture: runePic, radius: 2.35 }), true);
  teslaSealB.position.set(0, 4.6, 0);
  teslaSealB.rotation.set(-0.62, 0, 0.48);
  teslaGroup.add(teslaSealB);

  const railSeal = bindSealPalette(createRuneCircle({ picture: runePic, radius: 3.2 }));
  railSeal.position.set(0, 2.7, -9.2);
  railSeal.rotation.x = Math.PI * 0.5;
  railSeal.visible = false;
  object.add(railSeal);

  // ---- State
  let curMode = null;
  let clock = 0;
  let shake = 0;
  let flash = 0;
  const beat = {};
  const light = { at: new THREE.Vector3(0, 4, 0), col: new THREE.Vector3(0.7, 1.0, 0.6), power: 0, radius: 24 };
  const screen = { impact: 0, center: new THREE.Vector3(0, 3, 0), refractR: 0, refractW: 0.085, refractAmp: 0, hitStop: 0 };

  function clear() {
    clock = 0;
    shake = 0;
    flash = 0;
    cloudFlashPow = 0;
    light.power = 0;
    screen.impact = 0; screen.refractAmp = 0; screen.hitStop = 0;
    for (const k of Object.keys(beat)) delete beat[k];
    waves.clear();
    aftermath.clear();

    bolts.length = 0;
    arcGeo.instanceCount = 0;
    knots.length = 0;
    knotGeo.instanceCount = 0;
    sparks.length = 0;
    spkGeo.instanceCount = 0;
    clouds.length = 0;
    cloudGeo.instanceCount = 0;
    cloudMesh.visible = false;
    rocks.length = 0;
    rockMesh.count = 0;

    lichtScorchMesh.visible = false;
    lichtGlowMesh.visible = false;
    earthMesh.visible = false;
    platesMesh.visible = false;
    teslaGroup.visible = false;
    railSeal.visible = false;
  }

  function play(mode) {
    clear();
    curMode = LIGHTNING_MOVES[mode] ? mode : 'thunderbolt';

    if (curMode === 'thunderbolt') {
      // Build overhead rolling thunderhead bank at y = 14.2..17.2 m
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * TAU + rng() * 0.35;
        const r = Math.pow(rng(), 0.65) * 6.8;
        spawnCloud(
          Math.cos(a) * r, 14.2 + rng() * 2.8, Math.sin(a) * r - 0.6,
          (rng() - 0.5) * 0.9, 0.05, (rng() - 0.5) * 0.9,
          { r0: 6.8 + rng() * 2.6, r1: 9.8 + rng() * 3.2, life: 4.5, alpha: 0.52 + rng() * 0.12, drag: 0.4, rise: 0.05, stretch: 1.75 },
        );
      }
    } else if (curMode === 'tesla') {
      teslaGroup.visible = true;
      lichtScorchMesh.visible = true;
      lichtGlowMesh.visible = true;
      lichtScorchU.uSpread.value = 0;
      lichtGlowU.uSpread.value = 0;
      // Swirling 3D curl-noise ionized plasma fluid pooling under the overcharged Tesla orb!
      aftermath.fluid([0, 0.10, 0], {
        radius: 6.2, duration: 2.65, count: 125, speed: 2.2, swirl: 3.1,
        core: palSleeve, mid: palEdge, spray: palCore, glowCol: palMid, base: palScorch, glow: 0.85,
      });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        spawnCloud(Math.cos(a) * 2.8, 3.8 + rng() * 2.2, Math.sin(a) * 2.8, (rng() - 0.5) * 1.2, 0.25, (rng() - 0.5) * 1.2, {
          r0: 4.2, r1: 7.8, life: 4.6, alpha: 0.32, drag: 0.8, rise: 0.15, stretch: 1.45, mist: 0.25,
        });
      }
    } else if (curMode === 'railstrike') {
      railSeal.visible = true;
      for (let i = 0; i < 8; i++) {
        spawnCloud((rng() - 0.5) * 3.2, 2.2 + rng() * 2.0, -9.2 + (rng() - 0.5) * 1.6, 0, 0.3, 0.4, {
          r0: 3.6, r1: 7.2, life: 2.2, alpha: 0.36, drag: 1.2, rise: 0.35, stretch: 1.5, mist: 0.18,
        });
      }
    }
  }

  function stepPools(dt, camera) {
    // 1. Pack active bolts + dynamic fork knots
    let segCount = 0;
    const liveKnotTotal = [];
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.t += dt;
      if (b.t >= b.life) { bolts.splice(i, 1); continue; }
      const u = b.t / b.life;
      const reveal = b.leadTime > 0 ? clamp(b.t / b.leadTime, 0, 1.2) : 1.2;
      // High-voltage UE5 restrike flicker envelope before beaded breakup
      let flick = 1.0;
      if (b.restrike) {
        flick = u < 0.18 ? 1.25
              : u < 0.28 ? 0.42
              : u < 0.42 ? 1.12
              : u < 0.54 ? 0.55
              : u < 0.68 ? 0.96
              : Math.max(0, 1.0 - (u - 0.68) / 0.32);
      } else {
        flick = 1.0 - smooth(0.55, 1.0, u);
      }
      const diss = smooth(0.46, 0.99, u);
      const g = b.gain * flick;

      for (let k = 0; k < b.segs.length && segCount < MAX_SEGS; k++) {
        const s = b.segs[k];
        const o = segCount * 4;
        segAArr[o]     = s.ax; segAArr[o + 1] = s.ay; segAArr[o + 2] = s.az; segAArr[o + 3] = s.hw0;
        segBArr[o]     = s.bx; segBArr[o + 1] = s.by; segBArr[o + 2] = s.bz; segBArr[o + 3] = s.hw1;
        segPathArr[o]  = s.s0; segPathArr[o + 1] = s.s1; segPathArr[o + 2] = reveal; segPathArr[o + 3] = diss;
        segStyleArr[o] = g * s.tierScale;
        segStyleArr[o + 1] = s.jitter;
        segStyleArr[o + 2] = s.seed;
        segStyleArr[o + 3] = s.styleW;
        segCount++;
      }

      if (u < 0.55) {
        for (const fk of b.knots) {
          if (reveal >= fk.s) liveKnotTotal.push({ x: fk.x, y: fk.y, z: fk.z, r: fk.r, pow: g * 0.65 * (1 - u * 1.5), spin: b.phase, stretch: 1.0, tone: 0.2 });
        }
      }
    }
    arcGeo.instanceCount = segCount;
    if (segCount > 0) {
      arcGeo.attributes.iA.needsUpdate = true;
      arcGeo.attributes.iB.needsUpdate = true;
      arcGeo.attributes.iPath.needsUpdate = true;
      arcGeo.attributes.iStyle.needsUpdate = true;
    }

    // 2. Knots / Star Flares
    for (let i = knots.length - 1; i >= 0; i--) {
      const k = knots[i];
      k.t += dt;
      if (k.t >= k.life) { knots.splice(i, 1); continue; }
      const u = k.t / k.life;
      liveKnotTotal.push({
        x: k.x, y: k.y, z: k.z,
        r: k.r * (0.75 + 0.45 * u),
        pow: k.power * (1 - u * u),
        spin: k.spin + k.t * 2.2,
        stretch: k.stretch,
        tone: k.tone,
      });
    }
    const kc = Math.min(MAX_KNOTS, liveKnotTotal.length);
    for (let i = 0; i < kc; i++) {
      const k = liveKnotTotal[i];
      knPosArr[i * 4] = k.x; knPosArr[i * 4 + 1] = k.y; knPosArr[i * 4 + 2] = k.z; knPosArr[i * 4 + 3] = k.r;
      knStArr[i * 4]  = k.pow; knStArr[i * 4 + 1] = k.spin; knStArr[i * 4 + 2] = k.stretch; knStArr[i * 4 + 3] = k.tone;
    }
    knotGeo.instanceCount = kc;
    if (kc > 0) {
      knotGeo.attributes.iKnot.needsUpdate = true;
      knotGeo.attributes.iKnotSt.needsUpdate = true;
    }

    // 3. Electric Sparks (floor bounce!)
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.t += dt;
      if (s.t >= s.life) { sparks.splice(i, 1); continue; }
      const u = s.t / s.life;
      const damp = Math.exp(-1.6 * dt);
      s.vx *= damp; s.vz *= damp; s.vy = s.vy * damp - 19.0 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const gy = heightAt(s.x, s.z) + 0.04;
      if (s.y < gy) {
        s.y = gy;
        s.vy = Math.abs(s.vy) * 0.48;
        s.vx *= 0.78; s.vz *= 0.78;
      }
      const a = (1 - smooth(0.55, 1.0, u)) * 1.25;
      spkPosArr[i * 4] = s.x; spkPosArr[i * 4 + 1] = s.y; spkPosArr[i * 4 + 2] = s.z; spkPosArr[i * 4 + 3] = s.size;
      spkVelArr[i * 4] = s.vx; spkVelArr[i * 4 + 1] = s.vy; spkVelArr[i * 4 + 2] = s.vz; spkVelArr[i * 4 + 3] = a;
    }
    spkGeo.instanceCount = sparks.length;
    if (sparks.length > 0) {
      spkGeo.attributes.iPos.needsUpdate = true;
      spkGeo.attributes.iVel.needsUpdate = true;
    }

    // 4. Depth-Sorted Natural Storm Clouds
    const cx = camera ? camera.position.x : 0;
    const cy = camera ? camera.position.y : 8;
    const cz = camera ? camera.position.z : 24;
    for (let i = clouds.length - 1; i >= 0; i--) {
      const c = clouds[i];
      c.t += dt;
      if (c.t >= c.life) { clouds.splice(i, 1); continue; }
      const damp = Math.exp(-c.drag * dt);
      c.vx *= damp; c.vz *= damp; c.vy = c.vy * damp + c.rise * dt;
      c.x += c.vx * dt; c.y = Math.max(0.35, c.y + c.vy * dt); c.z += c.vz * dt;
      c.spin += c.spinV * dt;
      c.d2 = (c.x - cx) ** 2 + (c.y - cy) ** 2 + (c.z - cz) ** 2;
    }
    if (clouds.length > 1) clouds.sort((a, b) => b.d2 - a.d2);
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      const u = c.t / c.life;
      const sz = mix(c.r0, c.r1, 1 - Math.pow(1 - u, 1.8));
      const a = c.alpha * smooth(0, 0.10, u) * Math.pow(Math.max(0, 1 - smooth(0.45, 1.0, u)), 1.15);
      clPosArr[i * 4] = c.x; clPosArr[i * 4 + 1] = c.y; clPosArr[i * 4 + 2] = c.z; clPosArr[i * 4 + 3] = sz;
      clStArr[i * 4]  = u; clStArr[i * 4 + 1] = cloudFlashPow; clStArr[i * 4 + 2] = c.spin; clStArr[i * 4 + 3] = a;
      clShArr[i * 4]  = c.tile; clShArr[i * 4 + 1] = c.stretch; clShArr[i * 4 + 2] = c.tilt; clShArr[i * 4 + 3] = c.mist;
    }
    cloudGeo.instanceCount = clouds.length;
    cloudMesh.visible = clouds.length > 0;
    if (clouds.length > 0) {
      cloudGeo.attributes.iPos.needsUpdate = true;
      cloudGeo.attributes.iState.needsUpdate = true;
      cloudGeo.attributes.iShape.needsUpdate = true;
    }

    // 5. Bouncing 3D Rocks
    for (let i = rocks.length - 1; i >= 0; i--) {
      const r = rocks[i];
      r.t += dt;
      if (r.t >= r.life) { rocks.splice(i, 1); continue; }
      r.vy -= 19.5 * dt;
      r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
      const gy = heightAt(r.x, r.z) + r.size * 0.34;
      if (r.y < gy) { r.y = gy; r.vy = Math.abs(r.vy) * 0.38; r.vx *= 0.68; r.vz *= 0.68; }
      r.rx += r.rvx * dt; r.ry += r.rvy * dt; r.rz += r.rvz * dt;
      const sh = 1 - smooth(r.life - 0.4, r.life, r.t);
      tmpP.set(r.x, r.y, r.z); tmpE.set(r.rx, r.ry, r.rz); tmpQ.setFromEuler(tmpE); tmpS.setScalar(Math.max(0.001, r.size * sh));
      tmpM.compose(tmpP, tmpQ, tmpS);
      rockMesh.setMatrixAt(i, tmpM);
    }
    rockMesh.count = rocks.length;
    if (rocks.length > 0) rockMesh.instanceMatrix.needsUpdate = true;

    waves.update(dt, camera);
    aftermath.update(dt, camera);
  }

  function update(rawDt, camera) {
    if (!curMode) return '';
    const loopLen = LIGHTNING_MOVES[curMode].loopLen;
    clock += rawDt;
    if (clock >= loopLen) {
      const keep = curMode;
      play(keep);
    }
    const t = clock;
    uTime.value = t;
    shake = Math.max(0, shake - rawDt * 2.9);
    flash = Math.max(0, flash - rawDt * 4.4);
    cloudFlashPow = Math.max(0, cloudFlashPow - rawDt * 4.8);
    screen.impact = 0;
    screen.refractAmp = 0;
    screen.hitStop = 0;
    light.col.copy(palLight);

    let label = '';

    // =========================================================================
    // 1. THUNDERBOLT: มหาสายฟ้าฟาดพื้น (Sonic Air Dome + Ionized Vapor Wave + Plasma Flames)
    // =========================================================================
    if (curMode === 'thunderbolt') {
      const T_LEAD = 0.48;
      const T_STRIKE = 0.55;
      if (t < T_STRIKE) {
        if (!beat.sheet1 && t >= 0.12) {
          beat.sheet1 = true;
          cloudFlashAt.set(-2.5, 15.2, 0.5);
          cloudFlashPow = 1.35;
          spawnBolt(-3.8, 15.6, 0.4, 2.9, 14.8, -0.8, { w0: 0.20, w1: 0.08, steps: 12, jag: 1.2, life: 0.24, leadTime: 0.04, sleeve: false });
        }
        if (!beat.sheet2 && t >= 0.30) {
          beat.sheet2 = true;
          cloudFlashAt.set(1.8, 14.8, -0.5);
          cloudFlashPow = 1.65;
          spawnBolt(3.2, 15.4, -0.6, -1.5, 14.3, 0.8, { w0: 0.22, w1: 0.08, steps: 12, jag: 1.3, life: 0.22, leadTime: 0.04, sleeve: false });
          for (let s = 0; s < 4; s++) {
            const a = (s / 4) * TAU + rng() * 0.5;
            spawnBolt(Math.cos(a) * 1.1, 0.08, Math.sin(a) * 1.1, Math.cos(a) * 0.6, 2.1 + rng() * 1.2, Math.sin(a) * 0.6, {
              w0: 0.09, w1: 0.025, steps: 7, jag: 0.9, life: 0.26, leadTime: 0.06, sleeve: false, restrike: false,
            });
          }
        }
        if (!beat.leader && t >= T_LEAD) {
          beat.leader = true;
          spawnBolt(0.2, 16.2, -0.2, 0, 0.08, 0, {
            w0: 0.14, w1: 0.07, steps: 24, jag: 1.35, life: 0.16, leadTime: 0.068, gain: 1.2, sleeve: false, restrike: false,
          });
        }
        light.at.set(0, 11, 0);
        light.power = 0.8 * cloudFlashPow;
        light.radius = 26;
        label = t < T_LEAD
          ? 'เมฆพายุสะสมประจุสายฟ้าแลบในก้อนเมฆ + เส้นประจุลอยรับจากพื้น…'
          : 'เส้นนำร่องสายฟ้า (Stepped Leader) พุ่งแหวกอากาศลงแตะพื้น!';
      } else {
        const dtS = t - T_STRIKE;
        if (dtS < 0.058) {
          screen.impact = 0.95 * (1 - smooth(0.028, 0.058, dtS));
          screen.center.set(0, 3.2, 0);
          screen.hitStop = dtS < 0.032 ? 1 : 0;
        }

        if (!beat.mainStrike) {
          beat.mainStrike = true;
          shake = 1.0;
          flash = 0.95;
          cloudFlashAt.set(0, 14.8, 0);
          cloudFlashPow = 2.6;

          spawnBolt(0.15, 16.5, -0.1, 0, 0.08, 0, {
            w0: 0.44, w1: 0.26, steps: 26, jag: 1.32, life: 0.62, leadTime: 0.018, gain: 1.75, sleeve: true,
          });
          spawnBolt(-0.6, 15.6, 0.3, -1.8, 0.08, 1.1, {
            w0: 0.22, w1: 0.07, steps: 18, jag: 1.45, life: 0.44, leadTime: 0.035, gain: 1.35, sleeve: true, alt: true,
          });

          for (let g = 0; g < 7; g++) {
            const a = (g / 7) * TAU + (rng() - 0.5) * 0.35;
            const r = 6.2 + rng() * 3.4;
            spawnBolt(0, 0.12, 0, Math.cos(a) * r, 0.08, Math.sin(a) * r, {
              w0: 0.19, w1: 0.035, steps: 14, jag: 1.25, life: 0.48 + rng() * 0.18, leadTime: 0.075,
              gain: 1.35, hugGround: true, sleeve: false, alt: g % 2 === 1,
            });
          }

          spawnKnot(0, 0.55, 0, 4.8, 0.34, 1.7, 2.4);
          spawnKnot(0, 14.8, 0, 5.2, 0.30, 1.35, 1.4);
          burstSparks(0, 0.35, 0, 150, 24, 1.35, 0.095, 0.55);

          // 3D Glassy Sonic Thunder-Dome + Rolling Ionized Ground-Vapor Wave (zero rock chunks!)
          waves.air([0, 0.3, 0], {
            radius: 13.8, height: 7.5, life: 0.72,
            core: palCore, edge: palMid, refract: 0,
          });
          waves.smoke([0, 0.3, 0], {
            radius: 11.2, count: 14, life: 2.25, heat: 1.15,
            core: palMid, edge: palEdge, smoke: palTop,
          });

          // Lingering plasma flames licking along the Lichtenberg root scars + simmering vapor!
          aftermath.flames([0, 0.05, 0], {
            radius: 5.4, duration: 3.1, tintMix: 0.72, bed: false, spots: 10, rate: 44, burst: 28,
            core: palCore, mid: palMid, edge: palEdge,
          });
          aftermath.plasma([0, 0.04, 0], {
            radius: 6.8, duration: 3.35, bed: false, arcRate: 18, vapRate: 10,
            core: palCore, mid: palMid, edge: palEdge,
          });

          lichtScorchMesh.visible = true;
          lichtGlowMesh.visible = true;
          earthMesh.visible = true;
          earthU.uMode.value = 0;
          earthU.uR.value = 7.6;
        }

        if (!beat.re1 && dtS >= 0.14) {
          beat.re1 = true;
          cloudFlashPow = 2.1;
          shake = Math.max(shake, 0.68);
          spawnBolt(-0.2, 16.4, 0.2, 0.1, 0.08, -0.1, {
            w0: 0.34, w1: 0.20, steps: 24, jag: 1.38, life: 0.42, leadTime: 0.015, gain: 1.55, sleeve: true, alt: true,
          });
          spawnKnot(0, 0.5, 0, 3.6, 0.22, 1.35, 2.0);
        }
        if (!beat.re2 && dtS >= 0.31) {
          beat.re2 = true;
          cloudFlashPow = 1.75;
          spawnBolt(0.25, 16.3, -0.15, -0.08, 0.08, 0.12, {
            w0: 0.26, w1: 0.14, steps: 22, jag: 1.45, life: 0.46, leadTime: 0.02, gain: 1.4, sleeve: false,
          });
          burstSparks(0, 0.3, 0, 55, 16, 0.95, 0.08, 0.4);
        }

        lichtScorchU.uSpread.value = clamp(dtS / 0.28, 0, 1);
        lichtScorchU.uFade.value = 1 - smooth(2.6, 3.85, dtS);
        lichtGlowU.uSpread.value = clamp(dtS / 0.25, 0, 1);
        lichtGlowU.uHeat.value = 1.65 * (1 - smooth(0.45, 2.85, dtS));

        earthU.uProgress.value = clamp(dtS / 0.22, 0, 1);
        earthU.uHeat.value = 1.45 * (1 - smooth(0.6, 2.7, dtS));
        earthU.uFade.value = 1 - smooth(2.5, 3.8, dtS);

        light.at.set(0, 2.8, 0);
        light.power = 3.2 * (1 - smooth(0.25, 2.8, dtS));
        light.radius = 30;
        label = dtS < 0.65
          ? '⚡ มหาสายฟ้าฟาดซ้ำ + คลื่นใสโซนิก 3 มิติ + ไฟพลาสมาลุกตามรากสายฟ้า!'
          : 'เปลวไฟพลาสมาและไอประจุลุกค้างตามรอยรากสายฟ้าก่อนมอดลง';
      }
    }

    // =========================================================================
    // 2. TESLA: ลูกแก้วพายุสายฟ้า (Plasma Crown Wave + Swirling 3D Curl-Fluid Pool)
    // =========================================================================
    else if (curMode === 'tesla') {
      const T_CLIMAX = 2.45;
      const showOrb = smooth(0, 0.22, t) * (1 - smooth(T_CLIMAX + 0.05, T_CLIMAX + 0.35, t));
      teslaOrb.visible = showOrb > 0.01;
      const swell = t < T_CLIMAX ? 0.85 + 0.42 * smooth(0, T_CLIMAX, t) + 0.06 * Math.sin(t * 22) : 1.55;
      teslaOrb.scale.setScalar(swell);
      teslaOrbMat.uniforms.uPulse.value = 0.6 + 0.9 * smooth(0, T_CLIMAX, t);
      teslaOrbMat.uniforms.uShow.value = showOrb;

      const sp = t * 2.4;
      teslaSealA.visible = showOrb > 0.02;
      teslaSealB.visible = showOrb > 0.02;
      teslaSealA.rotation.y = t * 0.9;
      teslaSealB.rotation.y = -t * 1.15;
      teslaSealA.userData.set({ open: showOrb, spin: [sp, -sp * 1.4, sp * 0.8], alpha: 0.9 * showOrb, pulse: 0.8, broken: 0, fill: 0.16 });
      teslaSealB.userData.set({ open: showOrb, spin: [-sp * 1.3, sp, -sp * 0.9], alpha: 0.85 * showOrb, pulse: 0.9, broken: 0, fill: 0.12 });

      if (t < T_CLIMAX) {
        const tickIdx = Math.floor(t / 0.085);
        if (beat.arcTick !== tickIdx) {
          beat.arcTick = tickIdx;
          cloudFlashAt.set(0, 4.6, 0);
          cloudFlashPow = 1.25;
          for (let k = 0; k < 3; k++) {
            const a = rng() * TAU;
            const toFloor = k < 2;
            const gr = 3.2 + rng() * 5.6;
            const tx = Math.cos(a) * gr;
            const tz = Math.sin(a) * gr;
            const ty = toFloor ? 0.08 : 2.0 + rng() * 5.8;
            const dirX = Math.cos(a), dirZ = Math.sin(a);
            spawnBolt(dirX * 1.25, 4.6 + (rng() - 0.5) * 0.9, dirZ * 1.25, tx, ty, tz, {
              w0: 0.20, w1: 0.055, steps: 15, jag: 1.45, life: 0.21, leadTime: 0.035,
              gain: 1.35, sleeve: k === 0, alt: k === 2, restrike: false,
            });
            if (toFloor) {
              spawnKnot(tx, 0.22, tz, 1.35, 0.16, 1.25, 1.8);
              burstSparks(tx, 0.15, tz, 7, 10, 0.55, 0.065, 0.35);
            }
          }
          // Subtle periodic air-pressure pulse every ~0.85 s while overcharging!
          if (tickIdx > 0 && tickIdx % 10 === 0) {
            waves.air([0, 4.4, 0], {
              radius: 7.8, height: 5.5, life: 0.48, echo: false, gain: 0.55,
              core: palCore, edge: palEdge, refract: 0,
            });
          }
        }
        lichtScorchU.uSpread.value = clamp(t / 1.8, 0, 0.78);
        lichtScorchU.uFade.value = 0.85;
        lichtGlowU.uSpread.value = clamp(t / 1.8, 0, 0.78);
        lichtGlowU.uHeat.value = 0.75 + 0.35 * Math.sin(t * 14);

        light.at.set(0, 4.6, 0);
        light.power = 2.0 + 0.4 * Math.sin(t * 24);
        light.radius = 24;
        label = 'ลูกแก้วพลาสมาประจุเต็มพิกัด + บ่อฟลูอิดไฟฟ้าไหลวนใต้ลูกแก้ว!';
      } else {
        const dtC = t - T_CLIMAX;
        if (dtC < 0.055) {
          screen.impact = 0.88 * (1 - dtC / 0.055);
          screen.center.set(0, 4.6, 0);
          screen.hitStop = dtC < 0.03 ? 1 : 0;
        }
        if (!beat.climax) {
          beat.climax = true;
          shake = 0.96;
          flash = 0.92;
          cloudFlashAt.set(0, 4.6, 0);
          cloudFlashPow = 2.5;

          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * TAU + (rng() - 0.5) * 0.25;
            const r = 6.5 + rng() * 3.8;
            const hitFloor = i % 2 === 0;
            spawnBolt(0, 4.6, 0, Math.cos(a) * r, hitFloor ? 0.08 : 2.2 + rng() * 6.2, Math.sin(a) * r, {
              w0: 0.28, w1: 0.06, steps: 16, jag: 1.4, life: 0.56 + rng() * 0.18, leadTime: 0.03,
              gain: 1.55, sleeve: i % 3 === 0, alt: i % 2 === 1,
            });
          }
          spawnKnot(0, 4.6, 0, 6.2, 0.36, 1.85, 1.4);
          burstSparks(0, 4.4, 0, 150, 25, 1.35, 0.09, 0.25);

          // 360° Glassy Air Shock + Eroded Plasma Crown + Splash Fluid Aftermath (zero rock slabs!)
          waves.air([0, 1.2, 0], {
            radius: 13.2, height: 7.4, life: 0.72,
            core: palCore, edge: palEdge, refract: 0,
          });
          waves.energy([0, 0.35, 0], {
            radius: 11.4, height: 2.6, life: 0.80, layers: 2, splash: 78,
            core: palCore, mid: palMid, edge: palEdge, spray: palCore,
          });
          aftermath.impulse([0, 4.6, 0], { strength: 16.5, up: 3.5 });
          aftermath.fluid([0, 0.10, 0], {
            radius: 7.4, duration: 2.15, count: 155, speed: 8.8, swirl: 2.8, spawnInner: true,
            core: palSleeve, mid: palEdge, spray: palCore, glowCol: palMid, base: palScorch, glow: 0.90,
          });
          aftermath.plasma([0, 0.04, 0], {
            radius: 7.2, duration: 2.15, bed: false, arcRate: 20, vapRate: 11,
            core: palCore, mid: palMid, edge: palEdge,
          });

          earthMesh.visible = true;
          earthU.uMode.value = 0;
          earthU.uR.value = 7.4;
        }

        lichtScorchU.uSpread.value = 1.0;
        lichtScorchU.uFade.value = 1 - smooth(1.2, 2.15, dtC);
        lichtGlowU.uSpread.value = 1.0;
        lichtGlowU.uHeat.value = 1.5 * (1 - smooth(0.35, 1.8, dtC));
        earthU.uProgress.value = clamp(dtC / 0.22, 0, 1);
        earthU.uHeat.value = 1.35 * (1 - smooth(0.4, 1.8, dtC));
        earthU.uFade.value = 1 - smooth(1.3, 2.15, dtC);

        light.at.set(0, 4.4, 0);
        light.power = 3.0 * (1 - smooth(0.2, 1.9, dtC));
        light.radius = 28;
        label = '💥 ลูกแก้วระเบิดคลื่นพลาสมา 360° + สะบัดฟลูอิดประจุไหลวนทั่วพื้น!';
      }
    }

    // =========================================================================
    // 3. GROUNDWEB: สายฟ้าไต่พื้นแตกราก (Low Energy Crest Wave + Simmering Plasma Field)
    // =========================================================================
    else if (curMode === 'groundweb') {
      const T_SLAM = 0.28;
      if (t < T_SLAM) {
        if (!beat.preSpark) {
          beat.preSpark = true;
          spawnKnot(0, 1.8, 0, 3.2, 0.28, 1.3, 1.2);
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * TAU;
            spawnBolt(Math.cos(a) * 2.6, 2.4, Math.sin(a) * 2.6, 0, 1.6, 0, {
              w0: 0.14, w1: 0.05, steps: 9, jag: 1.1, life: 0.26, leadTime: 0.04, sleeve: false, restrike: false,
            });
          }
        }
        light.at.set(0, 1.8, 0);
        light.power = 1.5;
        light.radius = 18;
        label = 'รวมประจุสายฟ้าอัดลงฝ่ามือ เตรียมตบกระแทกพื้น…';
      } else {
        const dtG = t - T_SLAM;
        if (!beat.slammed) {
          beat.slammed = true;
          shake = 0.92;
          flash = 0.82;
          spawnBolt(0, 6.2, 0, 0, 0.08, 0, {
            w0: 0.36, w1: 0.22, steps: 14, jag: 1.2, life: 0.44, leadTime: 0.015, gain: 1.65, sleeve: true,
          });
          spawnKnot(0, 0.45, 0, 4.6, 0.30, 1.7, 2.2);
          burstSparks(0, 0.25, 0, 110, 20, 1.15, 0.085, 0.45);

          // 10 major dendritic ground-crawling lightning roots racing outward to 10.5 m!
          for (let r = 0; r < 10; r++) {
            const a = (r / 10) * TAU + (rng() - 0.5) * 0.28;
            const dist = 8.4 + rng() * 2.6;
            spawnBolt(0, 0.10, 0, Math.cos(a) * dist, 0.08, Math.sin(a) * dist, {
              w0: 0.26, w1: 0.04, steps: 18, jag: 1.38, life: 0.72 + rng() * 0.25, leadTime: 0.16,
              gain: 1.55, hugGround: true, sleeve: r % 2 === 0, alt: r % 3 === 0,
            });
          }

          // Low ground-skimming Sculpted Energy Crest Wave + Rolling Vapor Wave (zero rock chunks!)
          waves.energy([0, 0.18, 0], {
            radius: 11.8, height: 1.85, life: 0.82, layers: 2, splash: 60,
            core: palCore, mid: palMid, edge: palEdge, spray: palCore,
          });
          waves.smoke([0, 0.25, 0], {
            radius: 10.6, count: 14, life: 2.25, heat: 1.1,
            core: palMid, edge: palEdge, smoke: palTop,
          });

          // Wide Simmering Ionized Plasma Pockets + Skittering Micro-Arcs + Rising Steam!
          aftermath.plasma([0, 0.04, 0], {
            radius: 8.4, duration: 3.65, arcRate: 26, vapRate: 14,
            core: palCore, mid: palMid, edge: palEdge, base: palScorch,
          });

          cloudFlashAt.set(0, 1.2, 0);
          cloudFlashPow = 1.8;

          lichtScorchMesh.visible = true;
          lichtGlowMesh.visible = true;
          earthMesh.visible = true;
          earthU.uMode.value = 0;
          earthU.uR.value = 8.8;
        }

        const waveIdx = Math.floor(dtG / 0.18);
        if (dtG < 1.35 && beat.webWave !== waveIdx) {
          beat.webWave = waveIdx;
          cloudFlashPow = 1.35;
          const ringR = 2.2 + (waveIdx / 7) * 6.8;
          for (let k = 0; k < 4; k++) {
            const a = rng() * TAU;
            const gx = Math.cos(a) * ringR, gz = Math.sin(a) * ringR;
            const a2 = a + (rng() - 0.5) * 0.9;
            const gx2 = Math.cos(a2) * (ringR + 1.8 + rng() * 1.8), gz2 = Math.sin(a2) * (ringR + 1.8 + rng() * 1.8);
            spawnBolt(gx, 0.10, gz, gx2, 0.10, gz2, {
              w0: 0.16, w1: 0.04, steps: 10, jag: 1.3, life: 0.34, leadTime: 0.05,
              gain: 1.35, hugGround: k % 2 === 0, sleeve: false, alt: k === 1, restrike: false,
            });
            spawnKnot(gx, 0.25, gz, 1.25, 0.18, 1.15, 1.8);
            burstSparks(gx, 0.15, gz, 8, 11, 0.65, 0.07, 0.5);
          }
        }

        lichtScorchU.uSpread.value = clamp(dtG / 0.34, 0, 1);
        lichtScorchU.uFade.value = 1 - smooth(2.5, 3.9, dtG);
        lichtGlowU.uSpread.value = clamp(dtG / 0.30, 0, 1);
        lichtGlowU.uHeat.value = 1.75 * (1 - smooth(0.75, 3.1, dtG));

        earthU.uProgress.value = clamp(dtG / 0.28, 0, 1);
        earthU.uHeat.value = 1.45 * (1 - smooth(0.8, 2.9, dtG));
        earthU.uFade.value = 1 - smooth(2.5, 3.85, dtG);

        light.at.set(0, 2.0, 0);
        light.power = 2.6 * (1 - smooth(0.4, 3.0, dtG));
        light.radius = 28;
        label = dtG < 1.35
          ? 'คลื่นประจุเรียดพื้น + สายฟ้าไต่แตกรากไม้ (Lichtenberg) ลามรอบทิศ!'
          : 'บ่อประจุไฟฟ้าเต้นระยิบพร้อมไอร้อนระเหยทั่วใยรากสายฟ้า';
      }
    }

    // =========================================================================
    // 4. RAILSTRIKE: หอกสายฟ้าพุ่งทะลวง (Mach Air Cone + Sizzling Plasma Flame Corridor)
    // =========================================================================
    else if (curMode === 'railstrike') {
      const T_FIRE = 0.72;
      if (t < T_FIRE) {
        const u = t / T_FIRE;
        const sp = t * (2.0 + 3.5 * u);
        railSeal.visible = true;
        railSeal.scale.setScalar(0.85 + 0.25 * smooth(0, 0.35, u));
        railSeal.userData.set({ open: smooth(0, 0.32, u), spin: [sp, -sp * 1.4, sp * 0.9], alpha: 0.95, pulse: 0.5 + 0.8 * u, broken: 0, fill: 0.22 * u });

        const chTick = Math.floor(t / 0.08);
        if (beat.chTick !== chTick) {
          beat.chTick = chTick;
          cloudFlashAt.set(0, 2.7, -9.2);
          cloudFlashPow = 1.4 * u;
          spawnBolt(0, 2.7, -11.4, 0, 2.7, -5.6, {
            w0: 0.22 * (0.4 + 0.6 * u), w1: 0.09, steps: 14, jag: 0.65, life: 0.14, leadTime: 0.025,
            gain: 1.45, sleeve: true, restrike: false,
          });
          for (let k = 0; k < 2; k++) {
            const a = rng() * TAU;
            spawnBolt(Math.cos(a) * 2.9, 2.7 + Math.sin(a) * 2.9, -9.2, 0, 2.7, -7.2, {
              w0: 0.11, w1: 0.04, steps: 8, jag: 0.85, life: 0.14, leadTime: 0.03, sleeve: false, alt: k === 1, restrike: false,
            });
          }
        }
        light.at.set(0, 2.7, -8.8);
        light.power = 1.8 * u;
        light.radius = 20;
        label = 'กางวงเวทประจุไฟฟ้า หลอมหอกสายฟ้าความเข้มข้นสูง…';
      } else {
        const dtF = t - T_FIRE;
        if (dtF < 0.055) {
          screen.impact = 0.90 * (1 - dtF / 0.055);
          screen.center.set(0, 2.7, -6.0);
          screen.hitStop = dtF < 0.028 ? 1 : 0;
        }

        if (!beat.fired) {
          beat.fired = true;
          shake = 0.98;
          flash = 0.92;
          cloudFlashAt.set(0, 2.7, 0);
          cloudFlashPow = 2.4;

          spawnBolt(0, 2.55, -9.5, 0, 2.15, 11.2, {
            w0: 0.44, w1: 0.24, steps: 26, jag: 0.58, life: 0.66, leadTime: 0.042, gain: 1.85, sleeve: true,
          });

          for (let h = 0; h < 2; h++) {
            const hSegs = [];
            const N = 28;
            for (let i = 0; i < N; i++) {
              const u0 = i / N, u1 = (i + 1) / N;
              const z0 = mix(-9.4, 11.0, u0), z1 = mix(-9.4, 11.0, u1);
              const r0 = 0.55 + 0.65 * Math.sin(u0 * Math.PI), r1 = 0.55 + 0.65 * Math.sin(u1 * Math.PI);
              const a0 = u0 * TAU * 3.2 + h * Math.PI, a1 = u1 * TAU * 3.2 + h * Math.PI;
              const cy0 = mix(2.55, 2.15, u0), cy1 = mix(2.55, 2.15, u1);
              hSegs.push({
                ax: Math.cos(a0) * r0, ay: cy0 + Math.sin(a0) * r0, az: z0, hw0: 0.095,
                bx: Math.cos(a1) * r1, by: cy1 + Math.sin(a1) * r1, bz: z1, hw1: 0.09,
                s0: u0, s1: u1, jitter: 0.16, seed: rng(), styleW: h === 1 ? 0.9 : 0.1, tierScale: 0.95,
              });
            }
            bolts.push({ segs: hSegs, knots: [], t: 0, life: 0.58, leadTime: 0.055, gain: 1.45, restrike: true, phase: h });
          }

          for (let s = 0; s < 8; s++) {
            const side = s % 2 === 0 ? 1 : -1;
            const z0 = -8.0 + s * 2.2;
            spawnBolt(0, 1.8, z0, side * (2.6 + rng() * 2.4), 0.08, z0 + 3.2 + rng() * 2.2, {
              w0: 0.18, w1: 0.04, steps: 11, jag: 1.25, life: 0.48 + rng() * 0.18, leadTime: 0.06,
              gain: 1.35, hugGround: false, sleeve: false, alt: s % 3 === 0,
            });
          }

          spawnKnot(0, 2.7, -9.2, 5.2, 0.32, 1.75, 1.6);
          spawnKnot(0, 2.15, 10.8, 4.4, 0.34, 1.6, 1.8);
          burstSparks(0, 2.4, -7.5, 95, 26, 1.15, 0.09, 0.25);
          burstSparks(0, 1.6, 4.5, 85, 22, 1.25, 0.085, 0.35);

          // Forward Supersonic Mach Air Cone + Parted Energy Wake!
          waves.air([0, 0.6, -8.8], {
            radius: 14.5, height: 6.4, life: 0.68, sector: 0.40, yaw: 0,
            core: palCore, edge: palMid, refract: 0,
          });
          waves.energy([0, 0.25, -8.5], {
            radius: 12.6, height: 2.3, life: 0.72, sector: 0.40, yaw: 0, layers: 2, splash: 62,
            core: palCore, mid: palMid, edge: palEdge, spray: palCore,
          });

          // Sizzling plasma flames & ionized vapor lingering along the 19 m rail corridor (zero rock chunks!)
          aftermath.flames([0, 0.05, 0.8], {
            radius: 1.7, lineLen: 19.2, yaw: 0, duration: 3.2, spreadTime: 0.28,
            tintMix: 0.75, spots: 12, rate: 48, burst: 26,
            core: palCore, mid: palMid, edge: palEdge, base: palScorch,
          });
          aftermath.plasma([0, 0.04, 0.8], {
            radius: 1.9, lineLen: 19.2, yaw: 0, duration: 3.3, spreadTime: 0.26, bed: false,
            arcRate: 18, vapRate: 11, core: palCore, mid: palMid, edge: palEdge,
          });

          for (let c = 0; c < 10; c++) {
            const zc = -8 + (c / 10) * 18;
            const side = c % 2 === 0 ? 1 : -1;
            spawnCloud(side * 1.2, 1.1 + rng() * 0.8, zc, side * (2.4 + rng() * 2.2), 0.65, 2.2, {
              r0: 3.4, r1: 7.4, life: 2.2, alpha: 0.34, drag: 1.8, rise: 0.65, stretch: 1.6, mist: 0.28,
            });
          }

          earthMesh.visible = true;
          earthU.uMode.value = 1;
        }

        if (!beat.railRe && dtF >= 0.16) {
          beat.railRe = true;
          spawnBolt(0, 2.55, -9.5, 0, 2.15, 11.2, {
            w0: 0.28, w1: 0.15, steps: 24, jag: 0.85, life: 0.42, leadTime: 0.025, gain: 1.5, sleeve: false, alt: true,
          });
        }

        const sealFade = 1 - smooth(0.25, 0.95, dtF);
        railSeal.visible = sealFade > 0.02;
        if (railSeal.visible) {
          const sp = t * 5.2;
          railSeal.userData.set({ open: 1, spin: [sp, -sp * 1.4, sp * 0.9], alpha: sealFade, pulse: 1.2, broken: smooth(0.1, 0.6, dtF), fill: 0.25 * sealFade });
        }

        earthU.uProgress.value = clamp(dtF / 0.18, 0, 1);
        earthU.uHeat.value = 1.45 * (1 - smooth(0.5, 2.6, dtF));
        earthU.uFade.value = 1 - smooth(2.4, 3.65, dtF);

        light.at.set(0, 2.5, clamp(mix(-8, 9, dtF * 4.5), -8, 9));
        light.power = 3.0 * (1 - smooth(0.25, 2.6, dtF));
        light.radius = 28;
        label = dtF < 0.72
          ? '⚡ ยิงหอกสายฟ้า + คลื่นใสโซนิกพุ่งทะลวง จุดไฟพลาสมาเป็นทางยาว!'
          : 'ไฟพลาสมาและไอประจุลุกซ่าตามแนวร่องพื้นก่อนจางหาย';
      }
    }

    const simDt = screen.hitStop > 0.5 ? rawDt * 0.08 : rawDt;
    stepPools(simDt, camera);
    return label;
  }

  function setPalette(id) {
    applyPaletteVectors(id);
    light.col.copy(palLight);
    waves.recolor({ core: palCore, mid: palMid, edge: palEdge, spray: palCore, smoke: palTop });
    aftermath.recolor({
      core: palCore, mid: palMid, edge: palEdge, spray: palCore,
      base: palScorch, fluidCore: palSleeve,
    });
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
    cam.position.set(0, 6, 22);
    cam.lookAt(0, 3, 0);
    renderer.initTexture(lichtTex);
    renderer.initTexture(cloudTex);
    waves.warm(renderer);
    aftermath.warm(renderer);
    const vis = [
      lichtScorchMesh.visible, lichtGlowMesh.visible, earthMesh.visible, platesMesh.visible,
      cloudMesh.visible, teslaGroup.visible, railSeal.visible,
    ];
    lichtScorchMesh.visible = true; lichtGlowMesh.visible = true; earthMesh.visible = true;
    platesMesh.visible = true; cloudMesh.visible = true; teslaGroup.visible = true; railSeal.visible = true;
    renderer.compile(object, cam);
    [
      lichtScorchMesh.visible, lichtGlowMesh.visible, earthMesh.visible, platesMesh.visible,
      cloudMesh.visible, teslaGroup.visible, railSeal.visible,
    ] = vis;
  }

  return {
    object,
    play,
    update,
    setPalette,
    get palette() { return curPalette; },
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
