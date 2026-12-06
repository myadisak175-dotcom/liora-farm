/* ==========================================================================
   vfx-ice-sigil.js — Aimed Arcane Ice-Sigil Lance Salvo & Sky Sigil Barrage
   (ธาตุน้ำแข็ง: กดค้าง 💠 หอกรูน = เปิดวงเวทรูนยิงหอกน้ำแข็งตรงตามทิศที่เล็ง
    · ปัดขึ้น ^ ฝนรูน = เปิดวงเวทรูนบนฟ้าถล่มห่าหอกน้ำแข็งลงมา)

   One job: render and choreograph Ice's held-charge & swipe-up skills built
   on the primary 6-technique standard while obeying *Her ice is one ice*
   (`docs/world-rules.md`, `docs/agent-notes.md`):
     - Zero custom/separate ice crystal meshes! ALL held, flying, and impact
       crystals are spawned & carried through `vfx-ice-eruption.js` (`ice`):
       `ice.crystal(..., { shape: 4 })`, `ice.crystal(..., { shape: 0..2 })`,
       and `ice.puff(...)`.
     - This module renders ONLY:
         1) Royal-sapphire backing discs (NormalBlending, SDR contrast)
         2) Crisp 1024x1024 Manhwa arcane star-medallion sigil filigree,
            counter-rotating segmented outer halo rings, and forward starlight
            emergence flares (AdditiveBlending, 3 instances per active sigil)
         3) Feathered supersonic starlight emergence shafts with 0.5x DepthFade
     - Zero idle draw calls (0 draws / 0 tris when no sigils or shafts active).
   ========================================================================== */
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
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

export const ICE_SIGIL_TIERS = {
  chargeGrows: [0.30, 0.75, 1.25],
  salvo: [
    { count: 1, heroLen: 1.85, heroRad: 0.96, wingLen: 0,    wingRad: 0,    sigilR: 0.66, wingR: 0,    speed: 38, range: 18, hitPower: 0.85, stagger: 0.000, heavy: false },
    { count: 3, heroLen: 2.08, heroRad: 1.04, wingLen: 1.56, wingRad: 0.78, sigilR: 0.74, wingR: 0.50, speed: 41, range: 21, hitPower: 1.05, stagger: 0.050, heavy: false },
    { count: 5, heroLen: 2.30, heroRad: 1.12, wingLen: 1.70, wingRad: 0.84, sigilR: 0.80, wingR: 0.52, speed: 44, range: 24, hitPower: 1.35, stagger: 0.045, heavy: true  },
    { count: 7, heroLen: 2.52, heroRad: 1.20, wingLen: 1.84, wingRad: 0.88, sigilR: 0.84, wingR: 0.54, speed: 48, range: 27, hitPower: 1.70, stagger: 0.042, heavy: true  },
  ],
  sky: [
    { sigils: 3, lances: 5,  grand: false, zoneR: 2.1, heightMin: 4.5, heightMax: 5.5, sigilR: 0.92, lanceLen: 2.15, lanceRad: 1.06, grandR: 0,    grandLen: 0,    grandRad: 0,    cadence: 0.115, speed: 36, skyDur: 1.55 },
    { sigils: 5, lances: 9,  grand: false, zoneR: 3.1, heightMin: 4.6, heightMax: 5.9, sigilR: 0.96, lanceLen: 2.35, lanceRad: 1.14, grandR: 0,    grandLen: 0,    grandRad: 0,    cadence: 0.100, speed: 38, skyDur: 1.95 },
    { sigils: 7, lances: 14, grand: true,  zoneR: 4.1, heightMin: 4.7, heightMax: 6.2, sigilR: 1.00, lanceLen: 2.50, lanceRad: 1.20, grandR: 1.80, grandLen: 3.65, grandRad: 1.65, cadence: 0.090, speed: 41, skyDur: 2.45 },
    { sigils: 9, lances: 20, grand: true,  zoneR: 4.9, heightMin: 4.8, heightMax: 6.5, sigilR: 1.04, lanceLen: 2.65, lanceRad: 1.24, grandR: 2.15, grandLen: 4.25, grandRad: 1.85, cadence: 0.082, speed: 44, skyDur: 2.95 },
  ],
};

// Hero-local [right, up, ahead] offsets scaled by heroSize (unobstructed fan halo framing Vivi)
const HOLD_SLOTS = [
  [ 0.90, 1.28,  0.64], // 0: hero hand sigil (Lv.0+, right & forward of hand)
  [-1.14, 1.48,  0.26], // 1: Lv.1 left wing
  [-0.06, 2.66,  0.08], // 2: Lv.1 crown apex
  [-2.24, 1.32,  0.34], // 3: Lv.2 far-left wing
  [ 2.12, 1.88,  0.24], // 4: Lv.2 far-right wing
  [-1.24, 2.74,  0.06], // 5: Lv.3 high-left crown
  [ 1.24, 2.86,  0.06], // 6: Lv.3 high-right crown
];

const MAX_SIGILS = 32;
const MAX_SHAFTS = 32;

const SKY_CAM = {
  inRate: 5.5,
  outRate: 3.4,
  back: 2.45,
  backSide: 1.65,
  under: 2.4,
  underSide: 2.0,
  fov: 4.6,
};

// ============================================================================
// 1. Crisp Cached Procedural Manhwa Arcane Sigil Textures (Drawn Once)
// ============================================================================
let sharedMainSigilTex = null;
let sharedOuterRingTex = null;

function strokeStar(ctx, cx, cy, rOut, rIn, points, rot = -Math.PI * 0.5) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? rOut : rIn;
    const a = rot + (i * Math.PI) / points;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawArcaneGlyph(ctx, x, y, size, idx) {
  ctx.save();
  ctx.translate(x, y);
  const g = idx % 8;
  const s = size;
  ctx.beginPath();
  if (g === 0) {
    ctx.moveTo(0, -s); ctx.lineTo(0, s);
    ctx.moveTo(-s * 0.65, -s * 0.35); ctx.lineTo(s * 0.65, -s * 0.35);
    ctx.moveTo(-s * 0.5, s * 0.45); ctx.lineTo(0, -s * 0.2); ctx.lineTo(s * 0.5, s * 0.45);
  } else if (g === 1) {
    ctx.moveTo(-s * 0.55, -s * 0.8); ctx.lineTo(s * 0.55, -s * 0.8);
    ctx.lineTo(-s * 0.55, s * 0.8); ctx.lineTo(s * 0.55, s * 0.8);
    ctx.moveTo(0, -s); ctx.lineTo(0, s);
  } else if (g === 2) {
    ctx.moveTo(0, -s * 0.9); ctx.lineTo(s * 0.65, 0); ctx.lineTo(0, s * 0.9); ctx.lineTo(-s * 0.65, 0); ctx.closePath();
    ctx.moveTo(-s * 0.75, 0); ctx.lineTo(s * 0.75, 0);
  } else if (g === 3) {
    ctx.moveTo(-s * 0.6, -s * 0.85); ctx.lineTo(-s * 0.6, s * 0.85);
    ctx.moveTo(-s * 0.6, 0); ctx.lineTo(s * 0.6, -s * 0.75);
    ctx.moveTo(-s * 0.1, -s * 0.25); ctx.lineTo(s * 0.65, s * 0.85);
  } else if (g === 4) {
    ctx.arc(0, 0, s * 0.55, -Math.PI * 0.75, Math.PI * 0.75);
    ctx.moveTo(0, -s); ctx.lineTo(0, s);
  } else if (g === 5) {
    ctx.moveTo(-s * 0.65, -s * 0.75); ctx.lineTo(0, s * 0.85); ctx.lineTo(s * 0.65, -s * 0.75);
    ctx.moveTo(-s * 0.55, 0); ctx.lineTo(s * 0.55, 0);
  } else if (g === 6) {
    ctx.moveTo(-s * 0.5, -s * 0.85); ctx.lineTo(s * 0.5, s * 0.85);
    ctx.moveTo(s * 0.5, -s * 0.85); ctx.lineTo(-s * 0.5, s * 0.85);
    ctx.moveTo(-s * 0.65, -s * 0.85); ctx.lineTo(s * 0.65, -s * 0.85);
  } else {
    ctx.moveTo(0, -s * 0.95); ctx.lineTo(s * 0.6, s * 0.75); ctx.lineTo(-s * 0.6, s * 0.75); ctx.closePath();
    ctx.moveTo(0, -s * 0.95); ctx.lineTo(0, s * 0.75);
  }
  ctx.stroke();
  ctx.restore();
}

function getSigilMainTexture() {
  if (sharedMainSigilTex) return sharedMainSigilTex;
  const S = 1024;
  const C = S * 0.5;
  const R = S * 0.455;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  const bgGrad = ctx.createRadialGradient(C, C, R * 0.04, C, C, R * 0.98);
  bgGrad.addColorStop(0.0,  'rgba(180, 240, 255, 0.34)');
  bgGrad.addColorStop(0.32, 'rgba(38, 158, 255, 0.22)');
  bgGrad.addColorStop(0.76, 'rgba(18, 86, 220, 0.20)');
  bgGrad.addColorStop(0.95, 'rgba(14, 62, 185, 0.14)');
  bgGrad.addColorStop(1.0,  'rgba(14, 62, 185, 0.0)');
  ctx.fillStyle = bgGrad;
  ctx.beginPath();
  ctx.arc(C, C, R * 0.98, 0, TAU);
  ctx.fill();

  const glowStroke = (lw, col = '#ffffff', blur = 10, blurCol = '#2ec8ff') => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = blurCol;
    ctx.shadowBlur = blur;
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
  };

  glowStroke(4.2, '#effbff', 12, '#24b8ff');
  ctx.beginPath(); ctx.arc(C, C, R * 0.96, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(C, C, R * 0.925, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(C, C, R * 0.80, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(C, C, R * 0.77, 0, TAU); ctx.stroke();

  glowStroke(2.8, '#d4f6ff', 8, '#1fa6ff');
  const outerTicks = 72;
  for (let i = 0; i < outerTicks; i++) {
    const a = (i / outerTicks) * TAU;
    const isMajor = i % 6 === 0;
    const r0 = R * 0.925;
    const r1 = R * (isMajor ? 1.03 : 0.992);
    ctx.beginPath();
    ctx.moveTo(C + Math.cos(a) * r0, C + Math.sin(a) * r0);
    ctx.lineTo(C + Math.cos(a) * r1, C + Math.sin(a) * r1);
    ctx.stroke();
  }

  glowStroke(3.0, '#f4fdff', 7, '#2cc6ff');
  const glyphCount = 54;
  for (let i = 0; i < glyphCount; i++) {
    const a = (i / glyphCount) * TAU;
    const gx = C + Math.cos(a) * (R * 0.862);
    const gy = C + Math.sin(a) * (R * 0.862);
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(a + Math.PI * 0.5);
    drawArcaneGlyph(ctx, 0, 0, R * 0.036, i * 3 + 1);
    ctx.restore();
  }

  glowStroke(3.4, '#b8efff', 10, '#1da4ff');
  for (let k = 0; k < 2; k++) {
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + (k * Math.PI) / 3 - Math.PI * 0.5;
      const x = C + Math.cos(a) * (R * 0.77);
      const y = C + Math.sin(a) * (R * 0.77);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }
  glowStroke(2.6, '#9ce8ff', 8, '#1a96ff');
  ctx.beginPath(); ctx.arc(C, C, R * 0.54, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(C, C, R * 0.48, 0, TAU); ctx.stroke();

  const medCount = 6;
  const medDist = R * 0.635;
  const medR = R * 0.132;
  for (let i = 0; i < medCount; i++) {
    const a = (i / medCount) * TAU - Math.PI * 0.5;
    const mx = C + Math.cos(a) * medDist;
    const my = C + Math.sin(a) * medDist;

    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(10, 48, 152, 0.78)';
    ctx.beginPath(); ctx.arc(mx, my, medR, 0, TAU); ctx.fill();
    ctx.restore();

    glowStroke(3.8, '#f4fdff', 10, '#2ec8ff');
    ctx.beginPath(); ctx.arc(mx, my, medR, 0, TAU); ctx.stroke();
    glowStroke(2.2, '#b8f0ff', 6, '#1fa6ff');
    ctx.beginPath(); ctx.arc(mx, my, medR * 0.84, 0, TAU); ctx.stroke();

    glowStroke(3.4, '#ffffff', 10, '#44d6ff');
    strokeStar(ctx, mx, my, medR * 0.76, medR * 0.30, 5, a);
    ctx.fillStyle = 'rgba(72, 200, 255, 0.25)';
    ctx.fill();
    ctx.stroke();
  }

  glowStroke(3.2, '#c8f5ff', 12, '#22b8ff');
  strokeStar(ctx, C, C, R * 0.74, R * 0.16, 6, -Math.PI * 0.5 + Math.PI / 6);
  ctx.fillStyle = 'rgba(32, 165, 255, 0.20)';
  ctx.fill();
  ctx.stroke();

  glowStroke(5.2, '#ffffff', 16, '#48dcff');
  strokeStar(ctx, C, C, R * 0.56, R * 0.18, 6, -Math.PI * 0.5);
  ctx.fillStyle = 'rgba(135, 232, 255, 0.28)';
  ctx.fill();
  ctx.stroke();

  glowStroke(3.6, '#ffffff', 12, '#5ce2ff');
  strokeStar(ctx, C, C, R * 0.40, R * 0.13, 6, -Math.PI * 0.5 + Math.PI / 6);
  ctx.stroke();

  const coreGrad = ctx.createRadialGradient(C, C, 0, C, C, R * 0.26);
  coreGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.96)');
  coreGrad.addColorStop(0.35, 'rgba(145, 236, 255, 0.62)');
  coreGrad.addColorStop(0.75, 'rgba(38, 168, 255, 0.22)');
  coreGrad.addColorStop(1.0, 'rgba(18, 92, 230, 0.0)');
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.fillStyle = coreGrad;
  ctx.beginPath(); ctx.arc(C, C, R * 0.26, 0, TAU); ctx.fill();
  ctx.restore();

  glowStroke(4.0, '#ffffff', 12, '#6ae6ff');
  ctx.beginPath(); ctx.arc(C, C, R * 0.15, 0, TAU); ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  sharedMainSigilTex = tex;
  return tex;
}

function getSigilOuterRingTexture() {
  if (sharedOuterRingTex) return sharedOuterRingTex;
  const S = 512;
  const C = S * 0.5;
  const R = S * 0.45;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = '#28c2ff';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = '#e6faff';

  ctx.lineWidth = 3.0;
  const segs = 12;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * TAU + 0.05;
    const a1 = ((i + 1) / segs) * TAU - 0.05;
    ctx.beginPath();
    ctx.arc(C, C, R * 0.97, a0, a1);
    ctx.stroke();

    const am = (i / segs) * TAU;
    const nx = C + Math.cos(am) * (R * 0.97);
    const ny = C + Math.sin(am) * (R * 0.97);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(nx, ny, 4.5, 0, TAU);
    ctx.fill();
  }

  ctx.lineWidth = 2.0;
  ctx.strokeStyle = '#9be8ff';
  ctx.beginPath(); ctx.arc(C, C, R * 0.87, 0, TAU); ctx.stroke();
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU;
    ctx.beginPath();
    ctx.moveTo(C + Math.cos(a) * (R * 0.87), C + Math.sin(a) * (R * 0.87));
    ctx.lineTo(C + Math.cos(a) * (R * (i % 3 === 0 ? 0.945 : 0.915)), C + Math.sin(a) * (R * (i % 3 === 0 ? 0.945 : 0.915)));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  sharedOuterRingTex = tex;
  return tex;
}

// ============================================================================
// 2. Shaders — Backing + Additive Sigil Filigree + Feathered Starlight Shafts
// ============================================================================
const SIGIL_VS = /* glsl */`
attribute vec4 iCenter; // xyz: world center, w: radius (m)
attribute vec4 iFwd;    // xyz: unit forward (aim dir), w: spinAngle (rad)
attribute vec4 iState;  // x: alpha (0..1), y: bloomPop (0..1.15), z: flareBoost (0..2), w: layerKind (0 main, 1 outer ring, 2 inner flare)
varying vec2 vUv;
varying float vAlpha, vFlare, vKind, vDist;

void main() {
  if (iState.x <= 0.004 || iCenter.w <= 0.01 || iState.y <= 0.004) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iFwd.xyz);
  vec3 upRef = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upRef, fwd));
  vec3 up = cross(fwd, right);

  float cs = cos(iFwd.w), sn = sin(iFwd.w);
  vec2 q = position.xy;
  vec2 rq = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs) * (iCenter.w * 2.0 * iState.y);

  vec3 wp = iCenter.xyz + right * rq.x + up * rq.y;
  vUv = position.xy + 0.5;
  vAlpha = iState.x;
  vFlare = iState.z;
  vKind = iState.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SIGIL_FS = /* glsl */`
uniform sampler2D uMainTex, uRingTex;
uniform float uT, uPass, uFogD;
uniform vec3 uFog;
varying vec2 vUv;
varying float vAlpha, vFlare, vKind, vDist;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r >= 0.985) discard;

  if (uPass < 0.5) {
    if (vKind > 0.5) discard;
    vec4 t = texture2D(uMainTex, vUv);
    float discMask = 1.0 - smoothstep(0.84, 0.93, r);
    float a = clamp((discMask * 0.44 + t.a * 0.40) * vAlpha, 0.0, 0.76);
    if (a <= 0.008) discard;
    float radialCore = 1.0 - smoothstep(0.20, 0.92, r);
    vec3 royal = mix(vec3(0.018, 0.075, 0.285), vec3(0.045, 0.195, 0.560), radialCore);
    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.65), 0.0, 0.80);
    gl_FragColor = vec4(mix(royal, uFog, fg), a);
    return;
  }

  float atten = exp(-vDist * uFogD * 0.35);
  float pulse = 0.92 + 0.08 * sin(uT * 7.5 + r * 8.0);
  float edgeFeather = 1.0 - smoothstep(0.92, 0.985, r);

  if (vKind > 1.5) {
    float ang = r > 1e-4 ? atan(p.y, p.x) : 0.0;
    float rays4 = pow(max(1e-4, abs(cos(ang * 2.0))), 16.0);
    float rays8 = pow(max(1e-4, abs(cos(ang * 4.0 + 0.39))), 20.0) * 0.50;
    float core = exp(-r * r * 16.0);
    float ringD = (r - 0.56) * 14.0;
    float ring = exp(-ringD * ringD) * 0.48;
    float rayMask = 1.0 - smoothstep(0.08, 0.94, r);
    float val = (core * 0.68 + (rays4 + rays8) * rayMask * 0.58 + ring) * edgeFeather * vAlpha * (0.42 + 0.56 * vFlare) * atten;
    if (val <= 0.006) discard;
    vec3 col = mix(vec3(0.14, 0.68, 1.38), vec3(1.10, 1.46, 1.88), clamp(core + rays4 * 0.65, 0.0, 1.0));
    gl_FragColor = vec4(col * val, clamp(val, 0.0, 1.0));
    return;
  }

  vec4 tex = vKind > 0.5 ? texture2D(uRingTex, vUv) : texture2D(uMainTex, vUv);
  if (tex.a <= 0.015) discard;

  float lineBright = smoothstep(0.36, 0.88, tex.r);
  vec3 iceCyan = vec3(0.16, 0.68, 1.44);
  vec3 pureFrost = vec3(1.12, 1.46, 1.86);
  vec3 col = mix(iceCyan, pureFrost, lineBright) * (0.96 + 0.36 * vFlare) * pulse;
  float val = tex.a * edgeFeather * vAlpha * (vKind > 0.5 ? 0.84 : 0.96) * atten;
  gl_FragColor = vec4(col * val, clamp(val, 0.0, 1.0));
}`;

const SHAFT_VS = /* glsl */`
attribute vec4 iHead; // xyz: head pos, w: length (m)
attribute vec4 iDir;  // xyz: unit forward dir, w: halfWidth (m)
attribute vec4 iMeta; // x: alpha, y: coreBoost, z: seed, w: unused
varying vec2 vUv;
varying float vAlpha, vBoost, vDist;

void main() {
  if (iMeta.x <= 0.004 || iHead.w <= 0.02) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 dir = normalize(iDir.xyz);
  float s = position.y + 0.5;
  float side = position.x * 2.0;
  vec3 center = iHead.xyz - dir * ((1.0 - s) * iHead.w);
  vec3 toCam = length(cameraPosition - center) > 1e-4 ? normalize(cameraPosition - center) : vec3(0.0, 0.0, 1.0);
  vec3 right = cross(toCam, dir);
  float rl = length(right);
  right = rl > 1e-4 ? right / rl : vec3(1.0, 0.0, 0.0);

  float taper = smoothstep(0.0, 0.24, s) * (1.0 - smoothstep(0.84, 1.0, s));
  vec3 wp = center + right * (side * iDir.w * mix(0.22, 1.0, taper));

  vUv = vec2(side, s);
  vAlpha = iMeta.x;
  vBoost = iMeta.y;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SHAFT_FS = /* glsl */`
uniform float uFogD, uUseDepth, uNear, uFar;
uniform sampler2D uDepth;
uniform vec2 uRes;
varying vec2 vUv;
varying float vAlpha, vBoost, vDist;

float linearizeD(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(1e-4, uFar + uNear - z * (uFar - uNear));
}

void main() {
  float across = clamp(abs(vUv.x), 0.0, 1.0);
  float s = vUv.y;
  float lenFade = smoothstep(0.0, 0.18, s) * (1.0 - smoothstep(0.76, 1.0, s));
  float sideFade = pow(max(1e-4, 1.0 - across), 2.2);
  float coreFade = pow(max(1e-4, 1.0 - across), 6.0);
  float atten = exp(-vDist * uFogD * 0.45);

  float soft = 1.0;
  if (uUseDepth > 0.5) {
    float rawD = texture2D(uDepth, gl_FragCoord.xy / max(uRes, vec2(1.0))).r;
    if (rawD < 0.9999) {
      float sceneZ = linearizeD(rawD);
      soft = smoothstep(0.02, 0.72, sceneZ - vDist);
    }
  }

  float a = (sideFade * 0.42 + coreFade * 0.85) * lenFade * vAlpha * atten * soft;
  if (a <= 0.005) discard;
  vec3 col = mix(vec3(0.24, 0.78, 1.48), vec3(1.50, 1.84, 2.15), coreFade) * (0.75 + 0.45 * vBoost);
  gl_FragColor = vec4(col * a, clamp(a, 0.0, 1.0));
}`;

// ============================================================================
// 3. Factory: createVfxIceSigil
// ============================================================================
export function createVfxIceSigil({
  ice,
  ribbons = null,
  heightAt = () => 0,
  getDummies = null,
  fog = { colour: 0x0b1630, density: 0.009 },
  sunDir = new THREE.Vector3(0.42, 0.80, 0.44).normalize(),
  seed = 20261209,
  onCast = null,
  onChargeStep = null,
  onLaunch = null,
  onFly = null,
  onImpact = null,
  onSkyBegin = null,
  onSkyImpact = null,
} = {}) {
  if (!ice || !ice.crystal || !ice.puff) {
    throw new Error('vfx-ice-sigil: requires ice: createVfxIceEruption(...) so all ice crystals share one look');
  }

  const rng = mulberry32(seed);
  const rand = (lo, hi) => lo + (hi - lo) * rng();

  const object = new THREE.Group();
  object.name = 'vfx-ice-sigil';

  const fogCol = new THREE.Color(fog?.colour ?? 0x0b1630);
  const uT = { value: 0 };
  const uFog = { value: new THREE.Vector3(fogCol.r, fogCol.g, fogCol.b) };
  const uFogD = { value: fog?.density ?? 0.009 };
  const uMainTex = { value: getSigilMainTexture() };
  const uRingTex = { value: getSigilOuterRingTexture() };
  const uDepth = { value: null };
  const uUseDepth = { value: 0 };
  const uNear = { value: 0.15 };
  const uFar = { value: 260 };
  const uRes = { value: new THREE.Vector2(824, 1784) };

  // ---- 3 Instanced Meshes (0 draws when idle)
  const planeGeo = new THREE.PlaneGeometry(1, 1);

  function buildSigilMesh(capacity, passVal, blending, renderOrder) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = planeGeo.index;
    geo.setAttribute('position', planeGeo.attributes.position);
    const centers = new Float32Array(capacity * 4);
    const fwds    = new Float32Array(capacity * 4);
    const states  = new Float32Array(capacity * 4);
    const aC = new THREE.InstancedBufferAttribute(centers, 4).setUsage(THREE.DynamicDrawUsage);
    const aF = new THREE.InstancedBufferAttribute(fwds, 4).setUsage(THREE.DynamicDrawUsage);
    const aS = new THREE.InstancedBufferAttribute(states, 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iCenter', aC);
    geo.setAttribute('iFwd', aF);
    geo.setAttribute('iState', aS);
    geo.instanceCount = 0;

    const mat = new THREE.ShaderMaterial({
      uniforms: { uMainTex, uRingTex, uT, uPass: { value: passVal }, uFogD, uFog },
      vertexShader: SIGIL_VS,
      fragmentShader: SIGIL_FS,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    mesh.visible = false;
    object.add(mesh);
    return { geo, mesh, centers, fwds, states, aC, aF, aS, count: 0 };
  }

  const sigilBack = buildSigilMesh(MAX_SIGILS, 0.0, THREE.NormalBlending, 3);
  const sigilAdd  = buildSigilMesh(MAX_SIGILS * 3, 1.0, THREE.AdditiveBlending, 5);

  const shaftGeo = new THREE.InstancedBufferGeometry();
  shaftGeo.index = planeGeo.index;
  shaftGeo.setAttribute('position', planeGeo.attributes.position);
  const shHeads = new Float32Array(MAX_SHAFTS * 4);
  const shDirs  = new Float32Array(MAX_SHAFTS * 4);
  const shMetas = new Float32Array(MAX_SHAFTS * 4);
  const aShH = new THREE.InstancedBufferAttribute(shHeads, 4).setUsage(THREE.DynamicDrawUsage);
  const aShD = new THREE.InstancedBufferAttribute(shDirs, 4).setUsage(THREE.DynamicDrawUsage);
  const aShM = new THREE.InstancedBufferAttribute(shMetas, 4).setUsage(THREE.DynamicDrawUsage);
  shaftGeo.setAttribute('iHead', aShH);
  shaftGeo.setAttribute('iDir', aShD);
  shaftGeo.setAttribute('iMeta', aShM);
  shaftGeo.instanceCount = 0;

  const shaftMat = new THREE.ShaderMaterial({
    uniforms: { uFogD, uUseDepth, uDepth, uNear, uFar, uRes },
    vertexShader: SHAFT_VS,
    fragmentShader: SHAFT_FS,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const shaftMesh = new THREE.Mesh(shaftGeo, shaftMat);
  shaftMesh.frustumCulled = false;
  shaftMesh.renderOrder = 5;
  shaftMesh.visible = false;
  object.add(shaftMesh);

  // ---- Runtime state
  let held = null;       // Held charge salvo state while button is held
  const sigils = [];     // Persistent fading/sky sigils: { x,y,z, dx,dy,dz, radius, spin, spinRate, t, fadeAt, dur, flare, flareDecay, popDur }
  const lances = [];     // Flying lances: { wait, t, x,y,z, dx,dy,dz, len, rad, speed, range, goneDist, power, hero, level, lead, spin, spinRate, c, ribbons, dustAcc, dummiesHit, heavy, sky, final, grand, toY }
  const shafts = [];     // Supersonic emergence light shafts: { x,y,z, dx,dy,dz, len, width, boost, t, dur }
  let skyOp = null;      // Active sky sigil barrage op

  let skyK = 0;
  let lastPortal = new THREE.Vector3(0, 5.5, 0);
  const skyFocus = new THREE.Vector3();
  const skyBackVec = new THREE.Vector3();

  // ---- Math helpers
  function tierForTime(t) {
    let lv = 0;
    for (const g of ICE_SIGIL_TIERS.chargeGrows) if (t >= g) lv++;
    return lv;
  }

  function unitDir(x, y, z) {
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  }

  function holdAnchorAndDir(slotIdx, h) {
    const sz = h.size || 1;
    const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
    const rx = -fz, rz = fx;
    const feet = h.feet || { x: h.origin[0], y: h.origin[1] - 1.2 * sz, z: h.origin[2] };
    const [ox, oy, oz] = HOLD_SLOTS[slotIdx];
    const sx = feet.x + rx * (ox * sz) + fx * (oz * sz);
    const sy = feet.y + oy * sz;
    const szW = feet.z + rz * (ox * sz) + fz * (oz * sz);

    let ax, ay, az;
    if (h.target) {
      [ax, ay, az] = h.target;
    } else {
      const aimDist = slotIdx === 0 ? 9.2 : 7.8;
      const gx = feet.x + fx * aimDist;
      const gz = feet.z + fz * aimDist;
      ax = gx;
      ay = heightAt(gx, gz) + (slotIdx === 0 ? 0.55 : 0.20);
      az = gz;
    }
    const dir = unitDir(ax - sx, ay - sy, az - szW);
    return { pos: [sx, sy, szW], dir, targetPos: [ax, ay, az] };
  }

  function ribbonCountFree() {
    if (!ribbons) return 0;
    let active = 0;
    for (const l of lances) active += l.ribbons.length;
    return Math.max(0, 14 - active);
  }

  function attachLanceRibbons(l, dual) {
    if (!ribbons) return;
    const free = ribbonCountFree();
    if (free >= (dual ? 2 : 1)) {
      l.ribbons.push(ribbons.begin({ palette: 'iceMist', width: dual ? 0.36 : 0.24, life: dual ? 0.28 : 0.22 }));
      if (dual) l.ribbons.push(ribbons.begin({ palette: 'ice', width: 0.10, life: 0.10 }));
    } else if (free >= 1) {
      l.ribbons.push(ribbons.begin({ palette: 'iceMist', width: 0.22, life: 0.20 }));
    }
  }

  function endLanceRibbons(l) {
    if (!ribbons) return;
    for (const id of l.ribbons) ribbons.end(id);
    l.ribbons.length = 0;
  }

  function spawnShaft(pos, dir, len, width, dur = 0.26, boost = 1.0) {
    if (shafts.length >= MAX_SHAFTS) shafts.shift();
    shafts.push({
      x: pos[0], y: pos[1], z: pos[2],
      dx: dir[0], dy: dir[1], dz: dir[2],
      len, width, boost, t: 0, dur,
    });
  }

  function spawnSigil(pos, dir, radius, fadeAt, dur, flare = 0.8) {
    if (sigils.length >= MAX_SIGILS) sigils.shift();
    sigils.push({
      x: pos[0], y: pos[1], z: pos[2],
      dx: dir[0], dy: dir[1], dz: dir[2],
      radius,
      spin: rand(0, TAU),
      spinRate: (rng() < 0.5 ? 1 : -1) * rand(0.45, 0.72),
      t: 0,
      fadeAt,
      dur,
      flare,
      flareDecay: 2.2,
      popDur: 0.16,
    });
  }

  function openHoldSlot(h, slotIdx, tier) {
    const isHero = slotIdx === 0;
    const len = isHero ? tier.heroLen : tier.wingLen;
    const rad = isHero ? tier.heroRad : tier.wingRad;
    const sigR = isHero ? tier.sigilR : tier.wingR;
    const { pos, dir } = holdAnchorAndDir(slotIdx, h);
    const tail = [
      pos[0] - dir[0] * (len * 0.28),
      pos[1] - dir[1] * (len * 0.28),
      pos[2] - dir[2] * (len * 0.28),
    ];
    const spin = rand(0, TAU);
    const c = ice.crystal(tail, {
      dir, height: len, rad, roll: spin, shape: 4,
      grow: 0.18, quiet: true, shed: false, shards: 0, flecks: 0,
    });
    h.slots.push({
      idx: slotIdx,
      pos, dir, len, rad, sigR,
      spin,
      spinRate: (slotIdx % 2 === 0 ? 1 : -1) * 1.4,
      t: 0,
      c,
    });
  }

  // ---- Held Aimed Lance Salvo API
  function lance({
    pos = [0, 1.3, 0],
    target = null,
    yaw = Math.PI,
    getHand = null,
    feet = null,
    size = 1,
    hold = true,
    fullCharge = 1.25,
  } = {}) {
    if (held) dropLance();
    const lv = hold ? 0 : 3;
    const tier = ICE_SIGIL_TIERS.salvo[lv];
    held = {
      origin: [...pos],
      target: target ? [...target] : null,
      yaw,
      getHand,
      feet,
      size,
      fullCharge,
      t: 0,
      level: lv,
      slots: [],
    };
    const needSlots = hold ? 1 : tier.count;
    for (let i = 0; i < needSlots; i++) openHoldSlot(held, i, tier);
    const a0 = holdAnchorAndDir(0, held);
    if (onCast) onCast(a0.pos, a0.dir, { kind: 'charge', level: lv, fullCharge });
    return lv;
  }

  function aimLance(yaw, target = undefined) {
    if (!held) return;
    held.yaw = yaw;
    if (target !== undefined) held.target = target ? [...target] : null;
  }

  function dropLance() {
    if (!held) return;
    for (const s of held.slots) {
      if (s.c && s.c.alive) s.c.shatter(0.06);
    }
    held = null;
  }

  function releaseLance({ throwHit = 0.12, yaw = undefined, target = undefined } = {}) {
    if (!held) return 0;
    const h = held;
    held = null;
    if (yaw !== undefined) h.yaw = yaw;
    if (target !== undefined) h.target = target ? [...target] : null;

    const lv = h.level;
    const tier = ICE_SIGIL_TIERS.salvo[lv];
    const count = h.slots.length;
    const order = [];
    for (let i = count - 1; i >= 0; i--) order.push(h.slots[i]); // outer wings fire first, hero slot last!

    const launchAtBase = Math.max(0.04, throwHit - 0.04);
    const aHero = holdAnchorAndDir(0, h);
    if (onCast) onCast(aHero.pos, aHero.dir, { kind: 'lanceThrow', level: lv, leaves: launchAtBase, count });

    for (let k = 0; k < order.length; k++) {
      const s = order[k];
      const isHero = s.idx === 0;
      const len = isHero ? tier.heroLen : tier.wingLen;
      const rad = isHero ? tier.heroRad : tier.wingRad;
      const sigR = isHero ? tier.sigilR : tier.wingR;
      const { pos, dir } = holdAnchorAndDir(s.idx, h);
      const wait = launchAtBase + k * tier.stagger;

      // Keep this rune sigil alive through the lance launch + fade out with an emergence burst
      spawnSigil(pos, dir, sigR, wait + 0.14, wait + 0.44, 0.35);

      const tail = [
        pos[0] - dir[0] * (len * 0.11),
        pos[1] - dir[1] * (len * 0.11),
        pos[2] - dir[2] * (len * 0.11),
      ];
      if (s.c && s.c.alive) s.c.move(tail, dir, s.spin);
      lances.push({
        wait,
        launched: false,
        t: 0,
        x: tail[0], y: tail[1], z: tail[2],
        dx: dir[0], dy: dir[1], dz: dir[2],
        sigilPos: pos,
        len,
        rad,
        speed: tier.speed,
        range: tier.range,
        goneDist: 0,
        power: tier.hitPower * (isHero ? 1.15 : 0.72),
        hero: isHero,
        lead: k === order.length - 1,
        level: lv,
        heavy: tier.heavy && isHero,
        index: k,
        count,
        spin: s.spin,
        spinRate: (isHero ? 5.2 : 6.4) * (s.idx % 2 === 0 ? 1 : -1),
        c: s.c,
        ribbons: [],
        dustAcc: 0,
        dummiesHit: new Set(),
        sky: false,
        final: isHero,
        grand: false,
      });
    }
    return lv;
  }

  // ---- Held Swipe-Up Sky Sigil Barrage API
  function skyBarrageFromHeld({ centre = [0, 0, 0], yaw = Math.PI } = {}) {
    const usedLv = Math.max(0, held ? held.level : 0);
    if (held) {
      for (const s of held.slots) {
        const { pos, dir } = holdAnchorAndDir(s.idx, held);
        spawnSigil(pos, [dir[0] * 0.3, 0.92, dir[2] * 0.3], s.sigR * 0.85, 0.04, 0.28, 1.3);
        if (s.c && s.c.alive) s.c.shatter(0.14);
        ice.puff(pos, { flecks: 5, vapor: 1, dir: [0, 1, 0], speed: [0.8, 2.6], radius: 0.14, size: 0.75, life: 0.55 });
      }
      held = null;
    }

    const cfg = ICE_SIGIL_TIERS.sky[usedLv] || ICE_SIGIL_TIERS.sky[3];
    const [cx, , cz] = centre;
    const gy = heightAt(cx, cz);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = -fz, rz = fx;
    const totalCloseAt = 0.24 + cfg.lances * cfg.cadence + (cfg.grand ? 0.38 : 0.22);

    const skySigilSpecs = [];
    for (let i = 0; i < cfg.sigils; i++) {
      const frac = cfg.sigils === 1 ? 0 : (i / (cfg.sigils - 1)) * 2 - 1;
      const archX = frac * cfg.zoneR * 0.95;
      const odd = i % 2 === 1;
      const aheadZ = 1.55 + Math.abs(frac) * 0.85 + (odd ? 0.95 : 0.0);
      const sx = cx + rx * archX + fx * aheadZ;
      const sz = cz + rz * archX + fz * aheadZ;
      const archY = mix(cfg.heightMin, cfg.heightMax, 1.0 - frac * frac * 0.55) + (odd ? 0.48 : -0.16);
      const sy = gy + archY;
      // Target point inside landing circle biased near crescent zone
      const aG = (i * 2.39996 + 0.5) % TAU;
      const lr = cfg.zoneR * Math.sqrt(((i + 0.5) / cfg.sigils)) * 0.75;
      const lx = cx + Math.cos(aG) * lr;
      const lz = cz + Math.sin(aG) * lr;
      const aimD = unitDir(lx - sx, heightAt(lx, lz) - sy, lz - sz);
      skySigilSpecs.push({
        pos: [sx, sy, sz],
        dir: aimD,
        radius: cfg.sigilR * rand(0.92, 1.08),
        spawnAt: 0.22 + i * 0.032,
        spawned: false,
      });
    }

    let grandSpec = null;
    if (cfg.grand) {
      const gx = cx + fx * 2.25;
      const gz = cz + fz * 2.25;
      const apexY = gy + cfg.heightMax + 1.05;
      const gDir = unitDir(cx - gx, gy - apexY, cz - gz);
      grandSpec = {
        pos: [gx, apexY, gz],
        dir: gDir,
        radius: cfg.grandR,
        spawnAt: 0.24 + Math.max(0.25, cfg.lances * cfg.cadence * 0.52),
        spawned: false,
      };
    }

    const skyLances = [];
    for (let i = 0; i < cfg.lances; i++) {
      const sig = skySigilSpecs[i % skySigilSpecs.length];
      const aG = (i * 2.3999632 + rand(-0.2, 0.2)) % TAU;
      const rZone = cfg.zoneR * Math.sqrt((i + 0.45) / cfg.lances) * 0.95;
      const tx = cx + Math.cos(aG) * rZone;
      const tz = cz + Math.sin(aG) * rZone;
      const ty = heightAt(tx, tz);
      const dir = unitDir(tx - sig.pos[0], ty - sig.pos[1], tz - sig.pos[2]);
      const finalSingle = !cfg.grand && i === cfg.lances - 1;
      skyLances.push({
        fireAt: 0.34 + i * cfg.cadence,
        fired: false,
        pos: sig.pos,
        dir,
        len: cfg.lanceLen * rand(0.94, 1.08),
        rad: cfg.lanceRad * rand(0.94, 1.06),
        final: finalSingle,
        grand: false,
        bloomGround: i % 2 === 0,
        index: i,
      });
    }
    if (grandSpec) {
      skyLances.push({
        fireAt: Math.max(grandSpec.spawnAt + 0.36, 0.34 + cfg.lances * cfg.cadence + 0.08),
        fired: false,
        pos: grandSpec.pos,
        dir: grandSpec.dir,
        len: cfg.grandLen,
        rad: cfg.grandRad,
        final: true,
        grand: true,
        bloomGround: false,
        index: cfg.lances,
      });
    }

    lastPortal.set(cx + fx * 1.3, gy + cfg.heightMax * 0.88, cz + fz * 1.3);
    skyOp = {
      centre: [cx, gy, cz],
      yaw,
      level: usedLv,
      cfg,
      t: 0,
      closeAt: totalCloseAt,
      finDoneAt: totalCloseAt + 0.55,
      sigilSpecs: skySigilSpecs,
      grandSpec,
      pendingLances: skyLances,
      emergeWin: 0.14,
    };

    if (onSkyBegin) onSkyBegin([cx, gy, cz], usedLv, [lastPortal.x, lastPortal.y, lastPortal.z]);
    return usedLv;
  }

  function fireSkyLance(spec, op) {
    const [sx, sy, sz] = spec.pos;
    const d = spec.dir;
    const len = spec.len;
    const tail = [
      sx - d[0] * (len * 0.36),
      sy - d[1] * (len * 0.36),
      sz - d[2] * (len * 0.36),
    ];
    const c = ice.crystal(tail, {
      dir: d, height: len, rad: spec.rad, roll: rand(0, TAU), shape: 4,
      grow: 0.12, quiet: true, shed: false, shards: 0, flecks: 0,
    });
    const l = {
      wait: 0.08,
      launched: false,
      t: 0,
      x: tail[0], y: tail[1], z: tail[2],
      dx: d[0], dy: d[1], dz: d[2],
      sigilPos: spec.pos,
      len,
      rad: spec.rad,
      speed: spec.grand ? op.cfg.speed * 1.15 : op.cfg.speed,
      range: 24,
      goneDist: 0,
      power: spec.grand ? 1.85 : 0.72,
      hero: spec.grand || spec.final,
      lead: spec.grand || spec.final,
      level: op.level,
      heavy: spec.grand,
      index: spec.index,
      count: op.pendingLances.length,
      spin: rand(0, TAU),
      spinRate: (spec.index % 2 === 0 ? 1 : -1) * 5.6,
      c,
      ribbons: [],
      dustAcc: 0,
      dummiesHit: new Set(),
      sky: true,
      final: spec.final,
      grand: spec.grand,
      bloomGround: spec.bloomGround,
    };
    lances.push(l);
  }

  function applySkyCam(dt, camera, heroPos, heading, size = 1) {
    const active = !!skyOp;
    let want = 0;
    if (active) {
      want = skyOp.t < skyOp.closeAt - 0.15 ? 1.0 : 0.42;
    }
    const rate = want > skyK ? SKY_CAM.inRate : SKY_CAM.outRate;
    skyK += (want - skyK) * Math.min(1, dt * rate);
    if (skyK < 0.002) { skyK = 0; return 0; }

    const k = size;
    const tall = camera.aspect < 1;
    const under = (tall ? SKY_CAM.under : SKY_CAM.underSide) * k;
    skyFocus.set(
      lastPortal.x * 0.70 + heroPos.x * 0.30,
      lastPortal.y - under,
      lastPortal.z * 0.70 + heroPos.z * 0.30,
    );
    skyBackVec.set(0, 0, 1).applyQuaternion(camera.quaternion);
    const back = (tall ? SKY_CAM.back : SKY_CAM.backSide) * k * skyK;
    camera.position.addScaledVector(skyBackVec, back);
    camera.position.y = Math.max(camera.position.y - 0.14 * k * skyK, heroPos.y + 0.65 * k);
    camera.lookAt(
      mix(heroPos.x + Math.sin(heading) * 3.8 * k, skyFocus.x, skyK * 0.62),
      mix(heroPos.y + 1.15 * k, skyFocus.y, skyK * 0.68),
      mix(heroPos.z + Math.cos(heading) * 3.8 * k, skyFocus.z, skyK * 0.62),
    );
    return SKY_CAM.fov * skyK;
  }

  function landLance(l, lx, ly, lz) {
    endLanceRibbons(l);
    const d = [l.dx, l.dy, l.dz];
    const gy = heightAt(lx, lz);
    const hitY = Math.max(ly, gy);
    const sink = l.grand ? 0.36 : 0.22;
    const tip = [lx + d[0] * sink, hitY + d[1] * sink, lz + d[2] * sink];
    if (l.c && l.c.alive) {
      l.c.move([tip[0] - d[0] * l.len, tip[1] - d[1] * l.len, tip[2] - d[2] * l.len], d, l.spin);
      l.c.shatter(l.grand ? 0.42 : 0.28);
    }

    const landPos = [lx, gy, lz];
    if (l.sky) {
      if (l.bloomGround && !l.final) {
        for (let k = 0; k < 2; k++) {
          const a = rand(0, TAU);
          const tall = rand(0.55, 0.85);
          ice.crystal(landPos, {
            dir: [Math.cos(a) * 0.55, 1.0, Math.sin(a) * 0.55],
            height: tall, rad: tall * 0.70, shape: k % 2 === 0 ? 0 : 2,
            grow: 0.08, hold: 0.24, shatter: 0.28, quiet: true, shed: false, shards: 1, flecks: 2,
          });
        }
      }
      ice.puff(landPos, {
        shards: l.grand ? 10 : 4,
        flecks: l.grand ? 18 : 7,
        vapor: l.grand ? 3 : 1,
        dir: [0, 1, 0],
        speed: l.grand ? [2.0, 5.2] : [1.4, 3.6],
        spread: l.grand ? 3.2 : 1.8,
        lift: 1.0,
        radius: 0.12,
        size: l.grand ? 1.15 : 0.72,
        life: 0.85,
      });
      if (getDummies) {
        const hitR = l.grand ? 3.4 : 1.35;
        for (const dm of getDummies()) {
          if (!dm || !dm.pos || typeof dm.hit !== 'function') continue;
          const dist = Math.hypot(dm.pos.x - lx, dm.pos.z - lz);
          if (dist <= hitR + (dm.radius || 0.45)) dm.hit(landPos, l.grand ? 1.7 : 0.65);
        }
      }
      if (onSkyImpact) {
        onSkyImpact(landPos, { level: l.level, final: !!l.final, grand: !!l.grand, index: l.index, dir: d });
      }
      return;
    }

    // Aimed Lance terminal impact
    const smallCount = l.hero ? 4 : 2;
    for (let k = 0; k < smallCount; k++) {
      const a = (k / smallCount) * TAU + rand(-0.2, 0.2);
      const tall = (l.hero ? rand(0.62, 0.95) : rand(0.38, 0.58)) * (0.85 + 0.1 * l.level);
      ice.crystal(landPos, {
        dir: [Math.cos(a) * 0.72, 1.0, Math.sin(a) * 0.72],
        height: tall, rad: tall * 0.68, shape: k % 3,
        grow: 0.08, hold: 0.26, shatter: 0.30, quiet: true, shed: false, shards: 1, flecks: 2,
      });
    }
    ice.puff(landPos, {
      shards: l.hero ? 8 : 3,
      flecks: l.hero ? 14 : 6,
      vapor: l.hero ? 2 : 1,
      dir: [0, 1, 0],
      speed: [1.5, 4.0],
      spread: 2.2,
      lift: 0.9,
      radius: 0.10,
      size: l.hero ? 0.92 : 0.65,
      life: 0.8,
    });
    if (onImpact) {
      onImpact(landPos, {
        level: l.level,
        hero: l.hero,
        heavy: l.heavy,
        scale: 0.78 + 0.14 * l.level,
        dir: d,
        pierceHit: false,
      });
    }
  }

  function pushSigilInstance(x, y, z, dx, dy, dz, radius, spin, alpha, pop, flare) {
    if (sigilBack.count < MAX_SIGILS) {
      const j = sigilBack.count * 4;
      sigilBack.centers[j] = x; sigilBack.centers[j + 1] = y; sigilBack.centers[j + 2] = z; sigilBack.centers[j + 3] = radius;
      sigilBack.fwds[j] = dx; sigilBack.fwds[j + 1] = dy; sigilBack.fwds[j + 2] = dz; sigilBack.fwds[j + 3] = spin;
      sigilBack.states[j] = alpha; sigilBack.states[j + 1] = pop; sigilBack.states[j + 2] = flare; sigilBack.states[j + 3] = 0;
      sigilBack.count++;
    }
    const maxAdd = MAX_SIGILS * 3;
    const pushLayer = (cx, cy, cz, rL, sp, fl, kind) => {
      if (sigilAdd.count >= maxAdd) return;
      const j = sigilAdd.count * 4;
      sigilAdd.centers[j] = cx; sigilAdd.centers[j + 1] = cy; sigilAdd.centers[j + 2] = cz; sigilAdd.centers[j + 3] = rL;
      sigilAdd.fwds[j] = dx; sigilAdd.fwds[j + 1] = dy; sigilAdd.fwds[j + 2] = dz; sigilAdd.fwds[j + 3] = sp;
      sigilAdd.states[j] = alpha; sigilAdd.states[j + 1] = pop; sigilAdd.states[j + 2] = fl; sigilAdd.states[j + 3] = kind;
      sigilAdd.count++;
    };
    pushLayer(x, y, z, radius, spin, flare, 0);
    pushLayer(x - dx * 0.04, y - dy * 0.04, z - dz * 0.04, radius * 1.14, -spin * 1.65, flare * 0.85, 1);
    pushLayer(x + dx * 0.04, y + dy * 0.04, z + dz * 0.04, radius * 0.62, spin * 0.4, flare, 2);
  }

  function update(dt) {
    if (!dt || dt <= 0) return;
    uT.value += dt;

    sigilBack.count = 0;
    sigilAdd.count = 0;

    // 1) Update held shoulder sigils & emerging crystals
    if (held) {
      held.t += dt;
      const nextLv = tierForTime(held.t);
      if (nextLv > held.level) {
        held.level = nextLv;
        const tier = ICE_SIGIL_TIERS.salvo[nextLv];
        const s0 = held.slots[0];
        if (s0) {
          if (s0.c && s0.c.alive) s0.c.shatter(0.05);
          const { pos: p0, dir: d0 } = holdAnchorAndDir(0, held);
          const tail0 = [
            p0[0] - d0[0] * (tier.heroLen * 0.14),
            p0[1] - d0[1] * (tier.heroLen * 0.14),
            p0[2] - d0[2] * (tier.heroLen * 0.14),
          ];
          s0.len = tier.heroLen;
          s0.rad = tier.heroRad;
          s0.sigR = tier.sigilR;
          s0.c = ice.crystal(tail0, {
            dir: d0, height: tier.heroLen, rad: tier.heroRad, roll: s0.spin, shape: 4,
            grow: 0.14, quiet: true, shed: false, shards: 0, flecks: 0,
          });
        }
        while (held.slots.length < tier.count) openHoldSlot(held, held.slots.length, tier);
        const a0 = holdAnchorAndDir(0, held);
        if (onChargeStep) onChargeStep(a0.pos, nextLv);
      }
      const tier = ICE_SIGIL_TIERS.salvo[held.level];
      for (const s of held.slots) {
        s.t += dt;
        s.spin += s.spinRate * dt;
        const isHero = s.idx === 0;
        const len = isHero ? tier.heroLen : tier.wingLen;
        const rad = isHero ? tier.heroRad : tier.wingRad;
        const sigR = isHero ? tier.sigilR : tier.wingR;
        const { pos, dir } = holdAnchorAndDir(s.idx, held);
        s.pos = pos; s.dir = dir; s.len = len; s.rad = rad; s.sigR = sigR;
        const popU = clamp(s.t / 0.16, 0, 1);
        const pop = smooth(0, 1, popU) * (1.0 + 0.08 * Math.sin(popU * Math.PI));
        const emerge = smooth(0.02, 0.28, s.t);
        const tail = [
          pos[0] - dir[0] * (len * mix(0.28, 0.11, emerge)),
          pos[1] - dir[1] * (len * mix(0.28, 0.11, emerge)),
          pos[2] - dir[2] * (len * mix(0.28, 0.11, emerge)),
        ];
        if (s.c && s.c.alive) s.c.move(tail, dir, s.spin);
        pushSigilInstance(pos[0], pos[1], pos[2], dir[0], dir[1], dir[2], sigR, uT.value * 0.58 + s.idx * 0.7, clamp(popU * 1.4, 0, 1), pop, 0.10 + 0.16 * (held.level / 3));
      }
    }

    // 2) Step sky sigil barrage choreography
    if (skyOp) {
      const op = skyOp;
      op.t += dt;
      for (const sp of op.sigilSpecs) {
        if (!sp.spawned && op.t >= sp.spawnAt) {
          sp.spawned = true;
          spawnSigil(sp.pos, sp.dir, sp.radius, op.closeAt - sp.spawnAt, op.finDoneAt - sp.spawnAt, 0.9);
          ice.puff(sp.pos, { flecks: 6, vapor: 1, dir: sp.dir, speed: [0.5, 2.0], radius: 0.22, size: 0.8, life: 0.5 });
        }
      }
      if (op.grandSpec && !op.grandSpec.spawned && op.t >= op.grandSpec.spawnAt) {
        op.grandSpec.spawned = true;
        const g = op.grandSpec;
        spawnSigil(g.pos, g.dir, g.radius, op.closeAt - g.spawnAt + 0.2, op.finDoneAt - g.spawnAt + 0.2, 1.5);
        ice.puff(g.pos, { flecks: 10, vapor: 2, dir: g.dir, speed: [0.8, 2.8], radius: 0.35, size: 1.05, life: 0.65 });
      }
      for (const lSpec of op.pendingLances) {
        if (!lSpec.fired && op.t >= lSpec.fireAt) {
          lSpec.fired = true;
          fireSkyLance(lSpec, op);
        }
      }
      if (op.t >= op.closeAt + 0.15 && lances.every((l) => !l.sky)) {
        skyOp = null;
      }
    }

    // 3) Step persistent / sky / fading sigils
    for (let i = sigils.length - 1; i >= 0; i--) {
      const s = sigils[i];
      s.t += dt;
      if (s.t >= s.dur) { sigils.splice(i, 1); continue; }
      s.spin += s.spinRate * dt;
      s.flare = Math.max(0, s.flare - dt * s.flareDecay);
      const inA = smooth(0, s.popDur, s.t);
      const outA = 1.0 - smooth(s.fadeAt, s.dur, s.t);
      const pop = smooth(0, s.popDur, s.t) * (1.0 - smooth(s.fadeAt, s.dur, s.t) * 0.22);
      pushSigilInstance(s.x, s.y, s.z, s.dx, s.dy, s.dz, s.radius, s.spin, inA * outA, pop, s.flare);
    }

    // 4) Step flying crystal lances
    const dummies = getDummies ? getDummies() : [];
    for (let i = lances.length - 1; i >= 0; i--) {
      const l = lances[i];
      if (l.wait > 0) {
        l.wait -= dt;
        l.spin += l.spinRate * 0.3 * dt;
        if (l.c && l.c.alive) l.c.move([l.x, l.y, l.z], [l.dx, l.dy, l.dz], l.spin);
        if (l.wait > 0) continue;
        l.t = -l.wait;
      } else {
        l.t += dt;
      }

      const launching = !l.launched;
      if (launching) {
        l.launched = true;
        attachLanceRibbons(l, l.hero || l.grand);
        spawnShaft(
          [l.sigilPos[0] + l.dx * (l.len * 0.9), l.sigilPos[1] + l.dy * (l.len * 0.9), l.sigilPos[2] + l.dz * (l.len * 0.9)],
          [l.dx, l.dy, l.dz],
          l.grand ? 5.6 : (l.hero ? 4.0 : 2.8),
          l.grand ? 0.62 : (l.hero ? 0.36 : 0.24),
          l.grand ? 0.34 : 0.24,
          l.grand ? 1.5 : 1.0,
        );
        ice.puff(l.sigilPos, {
          flecks: l.hero ? 8 : 4,
          vapor: 1,
          dir: [l.dx, l.dy, l.dz],
          speed: [1.4, 4.2],
          spread: 1.0,
          radius: 0.10,
          size: 0.72,
          life: 0.55,
        });
        if (!l.sky && onLaunch) {
          onLaunch(l.sigilPos, [l.dx, l.dy, l.dz], {
            level: l.level, hero: l.hero, heavy: l.heavy, index: l.index, count: l.count,
          });
        }
      }

      if (!l.c || !l.c.alive) {
        endLanceRibbons(l);
        lances.splice(i, 1);
        continue;
      }

      const stepD = l.speed * dt;
      l.x += l.dx * stepD;
      l.y += l.dy * stepD;
      l.z += l.dz * stepD;
      l.goneDist += stepD;
      l.spin += l.spinRate * dt;

      const tipX = l.x + l.dx * l.len;
      const tipY = l.y + l.dy * l.len;
      const tipZ = l.z + l.dz * l.len;

      // Dummy piercing check along aimed flight
      if (!l.sky && dummies.length) {
        for (let di = 0; di < dummies.length; di++) {
          const dm = dummies[di];
          if (!dm || !dm.pos || typeof dm.hit !== 'function' || l.dummiesHit.has(di)) continue;
          const distXZ = Math.hypot(tipX - dm.pos.x, tipZ - dm.pos.z);
          const rHit = (dm.radius || 0.45) + 0.48;
          if (distXZ <= rHit && tipY >= dm.pos.y - 0.3 && tipY <= dm.pos.y + (dm.height || 1.85) + 0.5) {
            l.dummiesHit.add(di);
            dm.hit([tipX, tipY, tipZ], l.power);
            ice.puff([tipX, tipY, tipZ], {
              shards: l.hero ? 4 : 2, flecks: 6, dir: [-l.dx, 0.3, -l.dz],
              speed: [1.4, 3.6], spread: 1.8, radius: 0.08, size: 0.65, life: 0.6,
            });
            if (onImpact) {
              onImpact([tipX, tipY, tipZ], {
                level: l.level, hero: l.hero, heavy: false, scale: 0.72, dir: [l.dx, l.dy, l.dz], pierceHit: true,
              });
            }
          }
        }
      }

      const gy = heightAt(tipX, tipZ);
      if (tipY <= gy + 0.04 || l.goneDist >= l.range) {
        landLance(l, tipX, tipY, tipZ);
        lances.splice(i, 1);
        continue;
      }

      l.c.move([l.x, l.y, l.z], [l.dx, l.dy, l.dz], l.spin);
      for (const id of l.ribbons) ribbons.push(id, [l.x, l.y, l.z]);

      l.dustAcc -= stepD;
      if (l.dustAcc <= 0) {
        l.dustAcc = l.sky ? 0.95 : 0.45;
        ice.puff([l.x, l.y, l.z], {
          flecks: 1, kind: rng() < 0.35 ? 0 : 2, speed: [0.05, 0.4], radius: 0.08, size: 0.8, life: 0.4,
        });
      }

      if (!l.sky && l.lead && onFly) {
        const leftDist = Math.max(0, l.range - l.goneDist);
        const estGroundDist = l.dy < -0.02 ? Math.max(0, (tipY - gy) / -l.dy) : leftDist;
        const leftSec = Math.min(leftDist, estGroundDist) / Math.max(1, l.speed);
        onFly([tipX, tipY, tipZ], [l.dx, l.dy, l.dz], {
          level: l.level, hero: l.hero, heavy: l.heavy, launching, left: leftSec,
        });
      }
    }

    // 5) Step emergence light shafts
    let shCount = 0;
    for (let i = shafts.length - 1; i >= 0; i--) {
      const sh = shafts[i];
      sh.t += dt;
      if (sh.t >= sh.dur) { shafts.splice(i, 1); continue; }
      const u = sh.t / sh.dur;
      const a = smooth(0, 0.14, u) * (1.0 - smooth(0.35, 1.0, u));
      if (shCount < MAX_SHAFTS) {
        const j = shCount * 4;
        shHeads[j] = sh.x; shHeads[j + 1] = sh.y; shHeads[j + 2] = sh.z; shHeads[j + 3] = sh.len;
        shDirs[j] = sh.dx; shDirs[j + 1] = sh.dy; shDirs[j + 2] = sh.dz; shDirs[j + 3] = sh.width * (1.0 - u * 0.4);
        shMetas[j] = a; shMetas[j + 1] = sh.boost; shMetas[j + 2] = i * 0.37; shMetas[j + 3] = 0;
        shCount++;
      }
    }

    // 6) Upload instanced buffers
    sigilBack.geo.instanceCount = sigilBack.count;
    sigilBack.mesh.visible = sigilBack.count > 0;
    if (sigilBack.count > 0) {
      sigilBack.aC.needsUpdate = true; sigilBack.aF.needsUpdate = true; sigilBack.aS.needsUpdate = true;
    }

    sigilAdd.geo.instanceCount = sigilAdd.count;
    sigilAdd.mesh.visible = sigilAdd.count > 0;
    if (sigilAdd.count > 0) {
      sigilAdd.aC.needsUpdate = true; sigilAdd.aF.needsUpdate = true; sigilAdd.aS.needsUpdate = true;
    }

    shaftGeo.instanceCount = shCount;
    shaftMesh.visible = shCount > 0;
    if (shCount > 0) {
      aShH.needsUpdate = true; aShD.needsUpdate = true; aShM.needsUpdate = true;
    }
  }

  function clear() {
    dropLance();
    skyOp = null;
    skyK = 0;
    sigils.length = 0;
    for (const l of lances) {
      endLanceRibbons(l);
      if (l.c && l.c.alive) l.c.shatter(0.05);
    }
    lances.length = 0;
    shafts.length = 0;
    sigilBack.geo.instanceCount = 0; sigilBack.mesh.visible = false;
    sigilAdd.geo.instanceCount = 0;  sigilAdd.mesh.visible = false;
    shaftGeo.instanceCount = 0;      shaftMesh.visible = false;
  }

  function setDepth(tex, near, far, rw, rh) {
    if (tex) {
      uDepth.value = tex;
      uUseDepth.value = 1;
      if (near !== undefined) uNear.value = near;
      if (far !== undefined) uFar.value = far;
      if (rw && rh) uRes.value.set(rw, rh);
    } else {
      uDepth.value = null;
      uUseDepth.value = 0;
    }
  }

  function setFog({ colour, density } = {}) {
    if (colour != null) {
      fogCol.set(colour);
      uFog.value.set(fogCol.r, fogCol.g, fogCol.b);
    }
    if (density != null) uFogD.value = density;
  }

  function setSunDir() {
    // Ice crystal shading belongs to iceErupt; kept as interface parity.
  }

  function warm(renderer) {
    const dummyCam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    const saved = [sigilBack.mesh.visible, sigilAdd.mesh.visible, shaftMesh.visible];
    sigilBack.mesh.visible = true; sigilBack.geo.instanceCount = 1; sigilBack.states[0] = 0; sigilBack.aS.needsUpdate = true;
    sigilAdd.mesh.visible = true;  sigilAdd.geo.instanceCount = 1;  sigilAdd.states[0] = 0;  sigilAdd.aS.needsUpdate = true;
    shaftMesh.visible = true;      shaftGeo.instanceCount = 1;      shMetas[0] = 0;          aShM.needsUpdate = true;
    renderer.compile(object, dummyCam);
    sigilBack.geo.instanceCount = 0; sigilBack.mesh.visible = saved[0];
    sigilAdd.geo.instanceCount = 0;  sigilAdd.mesh.visible = saved[1];
    shaftGeo.instanceCount = 0;      shaftMesh.visible = saved[2];
  }

  return {
    object,
    ready: Promise.resolve(),
    isReady: () => true,
    isActive: () => !!held || !!skyOp || sigils.length > 0 || lances.length > 0 || shafts.length > 0,
    get lanceHolding() { return !!held; },
    get lanceLevel() { return held ? held.level : -1; },
    get skyBusy() { return !!skyOp; },
    lance,
    aimLance,
    releaseLance,
    dropLance,
    skyBarrageFromHeld,
    applySkyCam,
    setDepth,
    setFog,
    setSunDir,
    update,
    clear,
    warm,
  };
}
