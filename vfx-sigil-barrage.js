/* ==========================================================================
   vfx-sigil-barrage.js — Modular 3D Floating Arcane Sigil & Ice-Crystal
   Lance Barrage VFX Kit (Ice-Blue / Royal-Sapphire / Pure Frost-White)

   One job: render multi-layered 3D floating arcane magic circles (with crisp
   1024×1024 star-medallion filigree, rune-script rings, counter-rotating outer
   planes, and deep sapphire backing for daylight & night readability) that
   materialize sculpted 6-faceted 3D ice-crystal lances straight out of their
   centers and launch them in supersonic barrages onto real game terrain!

   Designed to compose cleanly with Liora's foundational VFX kits:
     - onLaunch(pos, dir, { heavy, scale }) -> triggers vfx-air-shear.js cones
     - onImpact(pos, dir, { heavy, scale }) -> triggers vfx-ground-fracture.js
       (real dry-plates cracks) + vfx-smoke-aftermath.js (frost mist & shards)

   Usage:
     import { createVfxSigilBarrage } from './vfx-sigil-barrage.js';

     const sigils = createVfxSigilBarrage({
       heightAt: (x, z) => level.heightAt(x, z),
       fog: { colour: 0x0b1630, density: 0.0085 },
       onLaunch: (pos, dir, info) => airShear.cone(pos, ...),
       onImpact: (pos, dir, info) => { groundFx.fissure(...); smokeAfter.riftVapor(...); },
       seed: 20261207,
     });
     scene.add(sigils.object);
     sigils.warm(renderer);

     sigils.barrage(casterPos, targetPos, { yaw, duration: 5.8 });
     sigils.summonHold(casterPos, targetPos, { yaw, duration: 6.4 });
     sigils.rapidSalvo(casterPos, targetPos, { yaw, duration: 5.8 });
     sigils.grandArch(casterPos, targetPos, { yaw, duration: 6.2 });
     sigils.update(dt, camera);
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
// 1. Crisp 1024×1024 Procedural Manhwa Arcane Sigil Texture Atlas (Drawn Once)
//    Matches her reference: 6 ringed 5-pointed star medallions + outer rune
//    script band + spiky compass border + razor 8-point central starburst!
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

  // Subtle radial icy-sapphire interior wash (carried in alpha + blue channel for backing pass)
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

  // 1) Outer delicate double border + radiant compass tick spikes
  glowStroke(4.2, '#effbff', 12, '#24b8ff');
  ctx.beginPath(); ctx.arc(C, C, R * 0.96, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(C, C, R * 0.925, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(C, C, R * 0.80, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(C, C, R * 0.77, 0, TAU); ctx.stroke();

  // Spiky outer radiant ticks around perimeter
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

  // 2) Crisp Arcane Rune Script Ring (between r=0.80 and r=0.925)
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

  // 3) Inner sacred hexagram + concentric geometric filigree connecting the 6 star medallions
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

  // 4) Six 5-Pointed Star Medallions (signature motif from her Pinterest ref!)
  const medCount = 6;
  const medDist = R * 0.635;
  const medR = R * 0.132;
  for (let i = 0; i < medCount; i++) {
    const a = (i / medCount) * TAU - Math.PI * 0.5;
    const mx = C + Math.cos(a) * medDist;
    const my = C + Math.sin(a) * medDist;

    // Deep sapphire medallion fill so the white 5-point star pops sharply!
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(10, 48, 152, 0.78)';
    ctx.beginPath(); ctx.arc(mx, my, medR, 0, TAU); ctx.fill();
    ctx.restore();

    glowStroke(3.8, '#f4fdff', 10, '#2ec8ff');
    ctx.beginPath(); ctx.arc(mx, my, medR, 0, TAU); ctx.stroke();
    glowStroke(2.2, '#b8f0ff', 6, '#1fa6ff');
    ctx.beginPath(); ctx.arc(mx, my, medR * 0.84, 0, TAU); ctx.stroke();

    // Crisp 5-pointed star inside each medallion
    glowStroke(3.4, '#ffffff', 10, '#44d6ff');
    strokeStar(ctx, mx, my, medR * 0.76, medR * 0.30, 5, a);
    ctx.fillStyle = 'rgba(72, 200, 255, 0.25)';
    ctx.fill();
    ctx.stroke();
  }

  // 5) Hero Central 12-Pointed / Dual-Layer Compass Starburst
  // Secondary longer thin rays pointing between medallions
  glowStroke(3.2, '#c8f5ff', 12, '#22b8ff');
  strokeStar(ctx, C, C, R * 0.74, R * 0.16, 6, -Math.PI * 0.5 + Math.PI / 6);
  ctx.fillStyle = 'rgba(32, 165, 255, 0.20)';
  ctx.fill();
  ctx.stroke();

  // Primary bold 6-pointed + 6-offset bright white-cyan compass star!
  glowStroke(5.2, '#ffffff', 16, '#48dcff');
  strokeStar(ctx, C, C, R * 0.56, R * 0.18, 6, -Math.PI * 0.5);
  ctx.fillStyle = 'rgba(135, 232, 255, 0.28)';
  ctx.fill();
  ctx.stroke();

  glowStroke(3.6, '#ffffff', 12, '#5ce2ff');
  strokeStar(ctx, C, C, R * 0.40, R * 0.13, 6, -Math.PI * 0.5 + Math.PI / 6);
  ctx.stroke();

  // 6) Blazing Pure Starlight Core Ring (where the ice-crystal lance emerges)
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

  // Crisp counter-rotating segmented outer arcane halo ring
  ctx.lineWidth = 3.0;
  const segs = 12;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * TAU + 0.05;
    const a1 = ((i + 1) / segs) * TAU - 0.05;
    ctx.beginPath();
    ctx.arc(C, C, R * 0.97, a0, a1);
    ctx.stroke();

    // Diamond star node at each segment gap
    const am = (i / segs) * TAU;
    const nx = C + Math.cos(am) * (R * 0.97);
    const ny = C + Math.sin(am) * (R * 0.97);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(nx, ny, 4.5, 0, TAU);
    ctx.fill();
  }

  // Fine inner harmonic ring + 24 tick marks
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
// 2. Sculpted 6-Faceted 3D Ice-Crystal Lance Geometry (Flat Cut-Ice Normals!)
//    Tip at +Z = 1.0, broad faceted bevel at +0.16, tapered tail at -0.58
// ============================================================================
function buildIceLanceGeo() {
  const pos = [];
  const nor = [];
  const uv = [];
  const coreFlag = []; // 0 = outer crystal facet, 1 = inner luminous spine

  function pushTri(a, b, c, uva, uvb, uvc, isCore) {
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
    const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uv.push(uva[0], uva[1], uvb[0], uvb[1], uvc[0], uvc[1]);
    coreFlag.push(isCore, isCore, isCore);
  }

  // Sculpted asymmetric 6-sided glacier crystal cross-section
  const sides = 6;
  const tip = [0, 0, 1.05];
  const tail = [0, 0, -0.56];
  const shoulderRing = [];
  const midRing = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU;
    // Slight diamond vertical ridge asymmetry for true hand-drawn anime crystal silhouette!
    const rx = (i % 3 === 0 ? 0.145 : 0.118);
    const ry = (i % 3 === 0 ? 0.155 : 0.128);
    shoulderRing.push([Math.cos(a) * rx, Math.sin(a) * ry, 0.16]);
    midRing.push([Math.cos(a + 0.12) * rx * 0.72, Math.sin(a + 0.12) * ry * 0.72, -0.18]);
  }

  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const u0 = i / sides, u1 = (i + 1) / sides;
    // Long razor-sharp front spear facets (shoulder -> tip)
    pushTri(shoulderRing[i], shoulderRing[j], tip, [u0, 0.55], [u1, 0.55], [(u0 + u1) * 0.5, 1.0], 0);
    // Mid bevel belt (mid -> shoulder)
    pushTri(midRing[i], midRing[j], shoulderRing[j], [u0, 0.25], [u1, 0.25], [u1, 0.55], 0);
    pushTri(midRing[i], shoulderRing[j], shoulderRing[i], [u0, 0.25], [u1, 0.55], [u0, 0.55], 0);
    // Tapered crystal tail facets (tail -> mid)
    pushTri(tail, midRing[j], midRing[i], [(u0 + u1) * 0.5, 0.0], [u1, 0.25], [u0, 0.25], 0);
  }

  // Secondary miniature crystal collar shards hugging the shoulder base (like real frozen ice!)
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + 0.35;
    const ca = Math.cos(a), sa = Math.sin(a);
    const rx = -sa, ry = ca;
    const base = [ca * 0.06, sa * 0.06, -0.26];
    const peak = [ca * 0.165, sa * 0.165, 0.24];
    const sideL = [ca * 0.095 + rx * 0.042, sa * 0.095 + ry * 0.042, -0.02];
    const sideR = [ca * 0.095 - rx * 0.042, sa * 0.095 - ry * 0.042, -0.02];
    pushTri(base, sideR, peak, [0, 0.1], [0.5, 0.4], [0.5, 0.9], 0);
    pushTri(base, peak, sideL, [0, 0.1], [0.5, 0.9], [1, 0.4], 0);
    pushTri(sideL, peak, sideR, [0, 0.4], [0.5, 0.9], [1, 0.4], 0);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aCore', new THREE.Float32BufferAttribute(coreFlag, 1));
  return g;
}

// ============================================================================
// 3. Shaders — Ice-Blue / Royal-Sapphire / Frost-White Manhwa Arcane Palette
// ============================================================================

// ---- 3A. Layered 3D Arcane Sigil Planes (Backing Pass + Additive Filigree Pass)
const SIGIL_VS = /* glsl */`
attribute vec4 iCenter; // xyz: world center, w: radius (m)
attribute vec4 iFwd;    // xyz: unit forward (aim dir), w: spinAngle (rad)
attribute vec4 iState;  // x: alpha (0..1), y: bloomPop (0..1.1), z: flareBoost (0..2), w: layerKind (0 main, 1 outer ring, 2 inner flare)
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
  vec2 q = position.xy; // -0.5 .. +0.5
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
  if (r >= 1.0) discard;

  if (uPass < 0.5) {
    // Pass A (NormalBlending): Deep royal-sapphire backing disc ONLY on main sigil (layer 0)
    // Guarantees razor-crisp contrast of white runes & stars even against bright daylight sky!
    if (vKind > 0.5) discard;
    vec4 t = texture2D(uMainTex, vUv);
    float discMask = (1.0 - smoothstep(0.84, 0.93, r));
    float a = clamp((discMask * 0.46 + t.a * 0.42) * vAlpha, 0.0, 0.78);
    if (a <= 0.008) discard;
    vec3 royal = mix(vec3(0.018, 0.075, 0.285), vec3(0.045, 0.195, 0.560), smoothstep(0.92, 0.20, r));
    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.65), 0.0, 0.80);
    gl_FragColor = vec4(mix(royal, uFog, fg), a);
    return;
  }

  // Pass B (AdditiveBlending): Crisp Luminous Arcane Filigree, Rune Rings & Starlight Core!
  float atten = exp(-vDist * uFogD * 0.35);
  float pulse = 0.92 + 0.08 * sin(uT * 7.5 + r * 8.0);

  if (vKind > 1.5) {
    // Layer 2: Forward 4-ray + 8-ray starlight burst right at the crystal lance emergence mouth!
    float ang = r > 1e-4 ? atan(p.y, p.x) : 0.0;
    float rays4 = pow(max(0.0, abs(cos(ang * 2.0))), 16.0);
    float rays8 = pow(max(0.0, abs(cos(ang * 4.0 + 0.39))), 20.0) * 0.55;
    float core = exp(-r * r * 14.0);
    float ring = exp(-pow((r - 0.56) * 14.0, 2.0)) * 0.65;
    float val = (core * 1.45 + (rays4 + rays8) * (1.0 - smoothstep(0.08, 0.95, r)) * 1.15 + ring) * vAlpha * (0.65 + 0.75 * vFlare) * atten;
    if (val <= 0.006) discard;
    vec3 col = mix(vec3(0.16, 0.72, 1.45), vec3(1.55, 1.85, 2.15), clamp(core + rays4 * 0.7, 0.0, 1.0));
    gl_FragColor = vec4(col * val, clamp(val, 0.0, 1.0));
    return;
  }

  vec4 tex = vKind > 0.5 ? texture2D(uRingTex, vUv) : texture2D(uMainTex, vUv);
  if (tex.a <= 0.015) discard;

  // Separate crisp pure-white filigree lines (high luminance) from glowing ice-blue aura!
  float lineBright = smoothstep(0.34, 0.86, tex.r);
  vec3 iceCyan = vec3(0.18, 0.74, 1.52);
  vec3 pureFrost = vec3(1.48, 1.82, 2.20);
  vec3 col = mix(iceCyan, pureFrost, lineBright);
  // Subtle surge right at launch or bloom pop
  col *= (1.0 + 0.48 * vFlare) * pulse;

  float val = tex.a * vAlpha * (vKind > 0.5 ? 0.94 : 1.24) * atten;
  gl_FragColor = vec4(col * val, clamp(val, 0.0, 1.0));
}`;

// ---- 3B. Sculpted 6-Faceted 3D Ice-Crystal Lance Shader (Manhwa Cut-Ice Specular!)
const LANCE_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world anchor, w: lengthScale (m)
attribute vec4 iFwd;   // xyz: unit forward dir, w: radialScale (m)
attribute vec4 iState; // x: alpha (0..1), y: emergeClip (-0.6..1.1), z: chargeGlow (0..1.5), w: roll (rad)
varying vec3 vN, vW;
varying vec2 vUv;
varying float vLocalZ, vAlpha, vClip, vCharge, vDist;

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iFwd.xyz);
  vec3 upRef = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upRef, fwd));
  vec3 up = cross(fwd, right);

  float cr = cos(iState.w), sr = sin(iState.w);
  vec2 rp = vec2(position.x * cr - position.y * sr, position.x * sr + position.y * cr) * iFwd.w;
  vec2 rn = vec2(normal.x * cr - normal.y * sr, normal.x * sr + normal.y * cr);

  vec3 wp = iPos.xyz + right * rp.x + up * rp.y + fwd * (position.z * iPos.w);
  vec3 wn = normalize(right * rn.x + up * rn.y + fwd * normal.z);

  vN = wn;
  vW = wp;
  vUv = uv;
  vLocalZ = position.z;
  vAlpha = iState.x;
  vClip = iState.y;
  vCharge = iState.z;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const LANCE_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uFogD, uT;
varying vec3 vN, vW;
varying vec2 vUv;
varying float vLocalZ, vAlpha, vClip, vCharge, vDist;

void main() {
  // Smooth crystallization emergence straight out of the floating sigil plane!
  if (vLocalZ < vClip) discard;
  float emergeRim = exp(-max(0.0, vLocalZ - vClip) * 14.0);

  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = normalize(uSun);
  vec3 H = normalize(L + V);

  float ndl = dot(N, L);
  float fres = pow(max(1e-4, 1.0 - abs(dot(N, V))), 2.1);
  float spec = pow(max(0.0, dot(N, H)), 26.0);

  // Manhwa faceted glacier ice 3-step tone: deep royal cobalt -> glacial cyan -> frost white!
  vec3 deepIce   = vec3(0.038, 0.165, 0.480);
  vec3 midIce    = vec3(0.145, 0.620, 0.985);
  vec3 brightIce = vec3(0.680, 0.940, 1.180);

  vec3 col = mix(deepIce, midIce, smoothstep(-0.25, 0.45, ndl));
  col = mix(col, brightIce, smoothstep(0.55, 0.92, ndl) * 0.72);

  // Razor-crisp crystalline facet bevel & glacial tip glow (triggers selective HDR bloom > 1.02!)
  float tipHot = smoothstep(0.55, 1.02, vLocalZ);
  float facetEdge = smoothstep(0.50, 0.96, fres);
  col += vec3(0.32, 0.85, 1.35) * fres * (0.85 + 0.35 * vCharge);
  col += vec3(1.45, 1.80, 2.10) * (spec * 1.15 + facetEdge * 0.42 + tipHot * 0.55 + emergeRim * 0.95);

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.65), 0.0, 0.82);
  col = mix(col, uFog, fg * (1.0 - clamp(tipHot * 0.5 + fres * 0.4, 0.0, 0.7)));
  gl_FragColor = vec4(col, clamp(vAlpha * (0.88 + 0.12 * fres), 0.0, 0.98));
}`;

// ---- 3C. Supersonic Ice-Beam Slipstream Trails & Diagonal Atmospheric Light Shafts
const TRAIL_VS = /* glsl */`
attribute vec4 iHead; // xyz: head pos, w: length (m)
attribute vec4 iDir;  // xyz: unit forward dir, w: halfWidth (m)
attribute vec4 iMeta; // x: alpha, y: coreBoost, z: kind (0 supersonic trail, 1 atmospheric light shaft), w: seed
varying vec2 vUv;
varying float vAlpha, vBoost, vKind, vSeed, vDist;

void main() {
  if (iMeta.x <= 0.004 || iHead.w <= 0.02) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 dir = normalize(iDir.xyz);
  float s = position.y + 0.5; // 0 = tail, 1 = head
  float side = position.x * 2.0; // -1 .. +1
  vec3 center = iHead.xyz - dir * ((1.0 - s) * iHead.w);
  vec3 toCam = length(cameraPosition - center) > 1e-4 ? normalize(cameraPosition - center) : vec3(0.0, 0.0, 1.0);
  vec3 right = cross(toCam, dir);
  float rl = length(right);
  right = rl > 1e-4 ? right / rl : vec3(1.0, 0.0, 0.0);

  float taper = iMeta.z > 0.5 ? (0.75 + 0.25 * sin(s * 3.14159)) : mix(0.18, 1.0, smoothstep(0.0, 0.82, s));
  vec3 wp = center + right * (side * iDir.w * taper);

  vUv = vec2(side, s);
  vAlpha = iMeta.x;
  vBoost = iMeta.y;
  vKind = iMeta.z;
  vSeed = iMeta.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const TRAIL_FS = /* glsl */`
uniform float uT, uFogD;
varying vec2 vUv;
varying float vAlpha, vBoost, vKind, vSeed, vDist;

void main() {
  float across = abs(vUv.x);
  float s = vUv.y;
  float atten = exp(-vDist * uFogD * 0.38);

  if (vKind > 0.5) {
    // Soft diagonal atmospheric frost-blue light shaft (matches the Pinterest backdrop shafts!)
    float env = pow(max(1e-4, 1.0 - across), 1.85) * smoothstep(0.0, 0.28, s) * (1.0 - smoothstep(0.65, 1.0, s));
    float shimmer = 0.85 + 0.15 * sin(uT * 2.2 + vSeed * 19.0 + s * 4.0);
    float val = env * vAlpha * shimmer * atten;
    if (val <= 0.004) discard;
    vec3 col = mix(vec3(0.10, 0.45, 1.05), vec3(0.55, 0.88, 1.25), pow(max(1e-4, 1.0 - across), 3.0));
    gl_FragColor = vec4(col * val, clamp(val, 0.0, 1.0));
    return;
  }

  // Razor-sharp supersonic lance slipstream streak
  float core = exp(-across * across * 9.5) * smoothstep(0.0, 0.72, s) * (1.0 - smoothstep(0.90, 1.0, s));
  float outer = pow(max(1e-4, 1.0 - across), 2.2) * smoothstep(0.0, 0.45, s) * (1.0 - smoothstep(0.88, 1.0, s));
  float val = (core * 1.45 + outer * 0.65) * vAlpha * vBoost * atten;
  if (val <= 0.005) discard;
  vec3 col = mix(vec3(0.14, 0.68, 1.45), vec3(1.55, 1.88, 2.15), clamp(core * 1.1, 0.0, 1.0));
  gl_FragColor = vec4(col * val, clamp(val, 0.0, 1.0));
}`;

// ---- 3D. Drifting Crisp Diamond Frost Crystals, Fine Ice Dust & Streaking Ice Sparks
const FLAKE_VS = /* glsl */`
attribute vec4 iPos;  // xyz: world pos, w: size (m)
attribute vec4 iVel;  // xyz: vel, w: stretch
attribute vec4 iMeta; // x: alpha, y: spin, z: seed, w: kind (0 diamond frost speck, 1 streaking ice spark, 2 fine frost dust)
varying vec2 vUv;
varying float vAlpha, vSeed, vKind, vDist;

void main() {
  if (iMeta.x <= 0.004 || iPos.w <= 0.002) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec4 mv = viewMatrix * vec4(iPos.xyz, 1.0);
  vDist = length(mv.xyz);
  vec2 q = position.xy;

  if (iMeta.w > 0.5 && iMeta.w < 1.5) {
    vec3 vv = (viewMatrix * vec4(iVel.xyz, 0.0)).xyz;
    float sp = length(vv.xy);
    vec2 upDir = sp > 0.04 ? vv.xy / sp : vec2(0.0, 1.0);
    vec2 sideDir = vec2(upDir.y, -upDir.x);
    float st = clamp(1.8 + sp * 0.45 * iVel.w, 1.6, 6.8);
    mv.xy += sideDir * (q.x * iPos.w) + upDir * (q.y * iPos.w * st);
  } else {
    float cs = cos(iMeta.y), sn = sin(iMeta.y);
    float sx = iMeta.w > 1.5 ? iPos.w : iPos.w * 1.45;
    vec2 rq = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs) * vec2(sx, iPos.w);
    mv.xy += rq;
  }

  vUv = q * 2.0;
  vAlpha = iMeta.x;
  vSeed = iMeta.z;
  vKind = iMeta.w;
  gl_Position = projectionMatrix * mv;
}`;

const FLAKE_FS = /* glsl */`
uniform float uT, uFogD;
varying vec2 vUv;
varying float vAlpha, vSeed, vKind, vDist;

void main() {
  float atten = exp(-vDist * uFogD * 0.42);
  if (vKind > 1.5) {
    // Kind 2: Ultra-fine shimmering frost-crystal dust pinpoint cross-glint
    float r2 = dot(vUv, vUv);
    if (r2 >= 1.0) discard;
    float crossGlint = exp(-abs(vUv.x) * 10.0 - abs(vUv.y) * 2.2) + exp(-abs(vUv.y) * 10.0 - abs(vUv.x) * 2.2);
    float shape = clamp(exp(-r2 * 6.5) + crossGlint * 0.55, 0.0, 1.0);
    float tw = 0.45 + 0.55 * sin(uT * (11.5 + vSeed * 5.0) + vSeed * 57.0);
    float val = shape * vAlpha * tw * atten;
    if (val <= 0.005) discard;
    vec3 col = mix(vec3(0.32, 0.86, 1.55), vec3(1.55, 1.90, 2.22), shape);
    gl_FragColor = vec4(col * val, clamp(val, 0.0, 1.0));
    return;
  }
  if (vKind > 0.5) {
    float xDist = abs(vUv.x) / max(0.18, 1.0 - max(0.0, -vUv.y) * 0.72);
    if (xDist >= 1.0 || abs(vUv.y) >= 1.0) discard;
    float head = exp(-((vUv.y - 0.34) * (vUv.y - 0.34) * 5.0 + xDist * xDist * 7.5));
    float body = (1.0 - smoothstep(0.12, 1.0, xDist)) * smoothstep(-1.0, 0.35, vUv.y);
    float val = (head * 1.6 + body * 0.85) * vAlpha * atten;
    if (val <= 0.005) discard;
    vec3 col = mix(vec3(0.24, 0.78, 1.55), vec3(1.52, 1.86, 2.15), clamp(head * 1.2, 0.0, 1.0));
    gl_FragColor = vec4(col * val, clamp(val, 0.0, 1.0));
    return;
  }

  // Sharp faceted diamond ice-crystal glint (matches the bright floating crystal flecks in her ref!)
  float d = abs(vUv.x) * 1.15 + abs(vUv.y) * 0.85;
  if (d >= 1.0) discard;
  float body = 1.0 - smoothstep(0.55, 1.0, d);
  float core = 1.0 - smoothstep(0.0, 0.45, d);
  float tw = 0.65 + 0.35 * sin(uT * (6.5 + vSeed * 6.0) + vSeed * 37.0);
  float val = (body * 0.92 + core * 0.65) * vAlpha * tw * atten;
  if (val <= 0.005) discard;
  vec3 col = mix(vec3(0.32, 0.82, 1.52), vec3(1.42, 1.76, 2.05), core);
  gl_FragColor = vec4(col * val, clamp(val, 0.0, 1.0));
}`;

// ---- 3E. Silky Sinking Dry-Ice Cold Vapor Wisps Shedding off 3D Ice Lances
const VAPOR_VS = /* glsl */`
attribute vec4 iPos;  // xyz: world pos, w: radius (m)
attribute vec4 iMeta; // x: alpha (0..1), y: spin (rad), z: seed, w: ageU (0..1)
varying vec2 vUv;
varying float vAlpha, vSeed, vAge, vDist;

void main() {
  if (iMeta.x <= 0.004 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float cs = cos(iMeta.y), sn = sin(iMeta.y);
  vec3 right = camRight * cs + camUp * sn;
  vec3 up    = -camRight * sn + camUp * cs;

  float rx = iPos.w * (1.05 + iMeta.w * 0.42);
  float ry = iPos.w * (0.85 + iMeta.w * 0.24);
  vec3 wp = iPos.xyz + right * (position.x * rx * 2.0) + up * (position.y * ry * 2.0);
  vUv = position.xy + 0.5;
  vAlpha = iMeta.x;
  vSeed = iMeta.z;
  vAge = iMeta.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const VAPOR_FS = /* glsl */`
uniform vec3 uFog;
uniform float uT, uFogD;
varying vec2 vUv;
varying float vAlpha, vSeed, vAge, vDist;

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
  return n2(p) * 0.56 + n2(p * 2.13 + vec2(3.7, -2.1)) * 0.29 + n2(p * 4.35 - vec2(1.5, 4.2)) * 0.15;
}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r >= 1.0) discard;

  vec2 uv = vec2(p.x * 1.18, p.y * 1.75) + vec2(vSeed * 13.7, vSeed * 7.3 + vAge * 0.70);
  vec2 warp = vec2(fbm3(uv) - 0.5, fbm3(uv + vec2(4.2, -1.9)) - 0.5);
  float wisp = fbm3(uv * 1.40 + warp * 1.55);
  float radial = pow(max(0.0, 1.0 - r * r), 2.10);
  float dissolve = smoothstep(0.30 + vAge * 0.32, 0.82 + vAge * 0.14, wisp);
  float a = radial * dissolve * vAlpha;
  if (a <= 0.004) discard;

  float lit = clamp(0.42 + 0.34 * (p.y * 0.5 + 0.5) + 0.34 * wisp, 0.0, 1.0);
  vec3 col = mix(vec3(0.36, 0.78, 1.12), vec3(0.84, 0.96, 1.08), lit);
  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.82), 0.0, 0.88);
  col = mix(col, uFog, fg);
  gl_FragColor = vec4(col, clamp(a, 0.0, 0.25));
}`;

// ============================================================================
// 4. Main Factory: createVfxSigilBarrage
// ============================================================================
export function createVfxSigilBarrage({
  heightAt = () => 0,
  fog = { colour: 0x0b1630, density: 0.0085 },
  sunDir = new THREE.Vector3(0.45, 0.82, 0.36),
  onLaunch = null,
  onImpact = null,
  seed = 20261207,
  maxSigils = 24,
  maxVapors = 84,
  maxFlakes = 320,
} = {}) {
  const rng = mulberry32(seed);
  const rand = (a, b) => a + (b - a) * rng();

  const object = new THREE.Group();
  object.name = 'vfx-sigil-barrage';

  let sampleHeight = heightAt;
  const sun = sunDir.clone().normalize();
  const fogCol = new THREE.Color(fog?.colour ?? 0x0b1630);

  const uT = { value: 0 };
  const uFogD = { value: fog?.density ?? 0.0085 };
  const uFog = { value: new THREE.Vector3(fogCol.r, fogCol.g, fogCol.b) };
  const uSun = { value: sun.clone() };

  const mainSigilTex = getSigilMainTexture();
  const outerRingTex = getSigilOuterRingTexture();

  // ---- Layer A: 3D Multi-Plane Arcane Sigils (up to 3 planes per sigil)
  const MAX_PLANES = maxSigils * 3;
  const sQuad = new THREE.PlaneGeometry(1, 1);
  const sGeo = new THREE.InstancedBufferGeometry();
  sGeo.index = sQuad.index;
  sGeo.setAttribute('position', sQuad.attributes.position);
  const sgCenArr = new Float32Array(MAX_PLANES * 4);
  const sgFwdArr = new Float32Array(MAX_PLANES * 4);
  const sgStArr  = new Float32Array(MAX_PLANES * 4);
  const attrSgCen = new THREE.InstancedBufferAttribute(sgCenArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrSgFwd = new THREE.InstancedBufferAttribute(sgFwdArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrSgSt  = new THREE.InstancedBufferAttribute(sgStArr, 4).setUsage(THREE.DynamicDrawUsage);
  sGeo.setAttribute('iCenter', attrSgCen);
  sGeo.setAttribute('iFwd', attrSgFwd);
  sGeo.setAttribute('iState', attrSgSt);
  sGeo.instanceCount = 0;

  const sigilBackMesh = new THREE.Mesh(
    sGeo,
    new THREE.ShaderMaterial({
      uniforms: { uMainTex: { value: mainSigilTex }, uRingTex: { value: outerRingTex }, uT, uPass: { value: 0 }, uFog, uFogD },
      vertexShader: SIGIL_VS,
      fragmentShader: SIGIL_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    }),
  );
  sigilBackMesh.frustumCulled = false;
  sigilBackMesh.renderOrder = 3;
  sigilBackMesh.visible = false;

  const sigilGlowMesh = new THREE.Mesh(
    sGeo,
    new THREE.ShaderMaterial({
      uniforms: { uMainTex: { value: mainSigilTex }, uRingTex: { value: outerRingTex }, uT, uPass: { value: 1 }, uFog, uFogD },
      vertexShader: SIGIL_VS,
      fragmentShader: SIGIL_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  sigilGlowMesh.frustumCulled = false;
  sigilGlowMesh.renderOrder = 5;
  sigilGlowMesh.visible = false;

  // ---- Layer B: Sculpted 6-Faceted 3D Ice-Crystal Lances
  const lanceBase = buildIceLanceGeo();
  const lGeo = new THREE.InstancedBufferGeometry();
  lGeo.setAttribute('position', lanceBase.attributes.position);
  lGeo.setAttribute('normal', lanceBase.attributes.normal);
  lGeo.setAttribute('uv', lanceBase.attributes.uv);
  const lnPosArr = new Float32Array(maxSigils * 4);
  const lnFwdArr = new Float32Array(maxSigils * 4);
  const lnStArr  = new Float32Array(maxSigils * 4);
  const attrLnPos = new THREE.InstancedBufferAttribute(lnPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrLnFwd = new THREE.InstancedBufferAttribute(lnFwdArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrLnSt  = new THREE.InstancedBufferAttribute(lnStArr, 4).setUsage(THREE.DynamicDrawUsage);
  lGeo.setAttribute('iPos', attrLnPos);
  lGeo.setAttribute('iFwd', attrLnFwd);
  lGeo.setAttribute('iState', attrLnSt);
  lGeo.instanceCount = 0;

  const lanceMesh = new THREE.Mesh(
    lGeo,
    new THREE.ShaderMaterial({
      uniforms: { uSun, uFog, uFogD, uT },
      vertexShader: LANCE_VS,
      fragmentShader: LANCE_FS,
      transparent: true, depthWrite: true, side: THREE.FrontSide,
    }),
  );
  lanceMesh.frustumCulled = false;
  lanceMesh.renderOrder = 4;
  lanceMesh.visible = false;

  // ---- Layer C: Supersonic Ice-Beam Slipstream Trails & Diagonal Frost Light Shafts
  const MAX_TRAILS = maxSigils + 12;
  const trQuad = new THREE.PlaneGeometry(1, 1);
  const trGeo = new THREE.InstancedBufferGeometry();
  trGeo.index = trQuad.index;
  trGeo.setAttribute('position', trQuad.attributes.position);
  const trHeadArr = new Float32Array(MAX_TRAILS * 4);
  const trDirArr  = new Float32Array(MAX_TRAILS * 4);
  const trMetaArr = new Float32Array(MAX_TRAILS * 4);
  const attrTrHead = new THREE.InstancedBufferAttribute(trHeadArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrTrDir  = new THREE.InstancedBufferAttribute(trDirArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrTrMeta = new THREE.InstancedBufferAttribute(trMetaArr, 4).setUsage(THREE.DynamicDrawUsage);
  trGeo.setAttribute('iHead', attrTrHead);
  trGeo.setAttribute('iDir', attrTrDir);
  trGeo.setAttribute('iMeta', attrTrMeta);
  trGeo.instanceCount = 0;

  const trailMesh = new THREE.Mesh(
    trGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT, uFogD },
      vertexShader: TRAIL_VS,
      fragmentShader: TRAIL_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  trailMesh.frustumCulled = false;
  trailMesh.renderOrder = 6;
  trailMesh.visible = false;

  // ---- Layer D: Crisp Drifting Diamond Frost Crystals & Streaking Ice Sparks
  const flQuad = new THREE.PlaneGeometry(1, 1);
  const flGeo = new THREE.InstancedBufferGeometry();
  flGeo.index = flQuad.index;
  flGeo.setAttribute('position', flQuad.attributes.position);
  const flPosArr  = new Float32Array(maxFlakes * 4);
  const flVelArr  = new Float32Array(maxFlakes * 4);
  const flMetaArr = new Float32Array(maxFlakes * 4);
  const attrFlPos  = new THREE.InstancedBufferAttribute(flPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrFlVel  = new THREE.InstancedBufferAttribute(flVelArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrFlMeta = new THREE.InstancedBufferAttribute(flMetaArr, 4).setUsage(THREE.DynamicDrawUsage);
  flGeo.setAttribute('iPos', attrFlPos);
  flGeo.setAttribute('iVel', attrFlVel);
  flGeo.setAttribute('iMeta', attrFlMeta);
  flGeo.instanceCount = 0;

  const flakeMesh = new THREE.Mesh(
    flGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT, uFogD },
      vertexShader: FLAKE_VS,
      fragmentShader: FLAKE_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  flakeMesh.frustumCulled = false;
  flakeMesh.renderOrder = 7;
  flakeMesh.visible = false;

  // ---- Layer E: Silky Sinking Dry-Ice Cold Vapor Wisps Shedding off 3D Ice Lances
  const vpQuad = new THREE.PlaneGeometry(1, 1);
  const vpGeo = new THREE.InstancedBufferGeometry();
  vpGeo.index = vpQuad.index;
  vpGeo.setAttribute('position', vpQuad.attributes.position);
  const vpPosArr  = new Float32Array(maxVapors * 4);
  const vpMetaArr = new Float32Array(maxVapors * 4);
  const attrVpPos  = new THREE.InstancedBufferAttribute(vpPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrVpMeta = new THREE.InstancedBufferAttribute(vpMetaArr, 4).setUsage(THREE.DynamicDrawUsage);
  vpGeo.setAttribute('iPos', attrVpPos);
  vpGeo.setAttribute('iMeta', attrVpMeta);
  vpGeo.instanceCount = 0;

  const vaporMesh = new THREE.Mesh(
    vpGeo,
    new THREE.ShaderMaterial({
      uniforms: { uFog, uFogD, uT },
      vertexShader: VAPOR_VS,
      fragmentShader: VAPOR_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    }),
  );
  vaporMesh.frustumCulled = false;
  vaporMesh.renderOrder = 6;
  vaporMesh.visible = false;

  object.add(sigilBackMesh, lanceMesh, sigilGlowMesh, vaporMesh, trailMesh, flakeMesh);

  // ---- Active Simulation Pools
  const units = [];   // floating sigil + lance units
  const shafts = [];  // atmospheric diagonal cold light beams
  const vapors = [];  // silky sinking dry-ice cold vapor wisps off ice lances
  const flakes = [];  // drifting diamond crystal motes, frost dust & launch sparks
  const sched = [];   // timed sequence callbacks

  function toVec3(v, fallback = [0, 0, 0]) {
    if (!v) return [...fallback];
    if (Array.isArray(v)) return [v[0], v[1], v[2]];
    return [v.x || 0, v.y || 0, v.z || 0];
  }

  function spawnVapor(x, y, z, opts = {}) {
    if (vapors.length >= maxVapors) vapors.shift();
    vapors.push({
      x, y, z,
      vx: opts.vx ?? rand(-0.34, 0.34),
      vy: opts.vy ?? rand(-0.56, -0.24),
      vz: opts.vz ?? rand(-0.34, 0.34),
      r0: opts.r0 ?? rand(0.24, 0.44),
      r1: opts.r1 ?? rand(0.74, 1.28),
      alpha: opts.alpha ?? rand(0.32, 0.50),
      spin: rand(0, TAU),
      spinRate: rand(-0.55, 0.55),
      life: opts.life ?? rand(1.15, 2.05),
      t: 0,
      seed: rng(),
    });
  }

  function spawnFlake(x, y, z, opts = {}) {
    if (flakes.length >= maxFlakes) flakes.shift();
    const kind = opts.kind ?? 0;
    flakes.push({
      x, y, z,
      vx: opts.vx ?? rand(-0.45, 0.45),
      vy: opts.vy ?? rand(-0.25, 0.55),
      vz: opts.vz ?? rand(-0.45, 0.45),
      drag: opts.drag ?? (kind === 1 ? 1.8 : kind === 2 ? 0.55 : 0.45),
      size: opts.size ?? (kind === 1 ? rand(0.030, 0.056) : kind === 2 ? rand(0.024, 0.054) : rand(0.045, 0.115)),
      stretch: opts.stretch ?? rand(1.0, 1.5),
      spin: rand(0, TAU),
      spinRate: rand(-2.8, 2.8),
      alpha: opts.alpha ?? rand(0.75, 1.0),
      life: opts.life ?? (kind === 1 ? rand(0.45, 0.95) : kind === 2 ? rand(1.1, 2.2) : rand(1.6, 3.2)),
      kind,
      t: 0,
      seed: rng(),
    });
  }

  function spawnUnit({
    x, y, z,
    tx, ty, tz,
    radius = 1.15,
    lanceLen = 1.85,
    lanceRad = 0.92,
    summonDelay = 0,
    launchAt = 1.8,   // null = hover/hold indefinitely for duration
    holdLife = 5.4,
    speed = 28.0,
    heavy = false,
  }) {
    if (units.length >= maxSigils) units.shift();
    const dx = tx - x, dy = ty - y, dz = tz - z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const fx = dx / dist, fy = dy / dist, fz = dz / dist;

    units.push({
      sx: x, sy: y, sz: z,
      tx, ty, tz,
      fx, fy, fz,
      dist,
      lx: x, ly: y, lz: z,
      radius,
      lanceLen,
      lanceRad,
      summonDelay,
      launchAt,
      holdLife,
      speed,
      heavy,
      spin: rand(0, TAU),
      spinRate: (rng() < 0.5 ? 1 : -1) * rand(0.55, 0.95),
      roll: rand(0, TAU),
      phase: rng() * TAU,
      t: 0,
      launched: false,
      impacted: false,
      impactT: 0,
      sigilFadeT: 0,
      flakeAcc: 0,
      vaporAcc: rand(0, 0.22),
      dustAcc: rand(0, 0.10),
    });
  }

  function spawnLightShafts(cx, cy, cz, dirX, dirY, dirZ, count = 4, life = 5.6) {
    const upRef = Math.abs(dirY) < 0.94 ? [0, 1, 0] : [1, 0, 0];
    let rx = upRef[1] * dirZ - upRef[2] * dirY;
    let ry = upRef[2] * dirX - upRef[0] * dirZ;
    let rz = upRef[0] * dirY - upRef[1] * dirX;
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;

    for (let i = 0; i < count; i++) {
      const off = (i - (count - 1) * 0.5) * 2.15 + rand(-0.4, 0.4);
      shafts.push({
        hx: cx + rx * off + dirX * 4.5,
        hy: cy + 2.4 + rand(-0.6, 1.2) + dirY * 4.5,
        hz: cz + rz * off + dirZ * 4.5,
        dx: dirX, dy: dirY, dz: dirZ,
        len: rand(12.0, 16.5),
        width: rand(1.05, 1.75),
        alpha: rand(0.15, 0.23),
        life,
        t: 0,
        seed: rng(),
      });
    }
  }

  // Helper: compute canonical 7-sigil Pinterest diagonal arch layout around caster
  // (Upper-left high, upper-center crown, mid-right stepped, lower-right by hand!)
  function computePinterestFormation(caster, target, yaw, scale = 1.0) {
    const [cx, cy, cz] = toVec3(caster);
    const [tx, ty, tz] = toVec3(target);
    const fwdX = Math.sin(yaw), fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);

    // [rightOff, upOff, backOff, sigilRadius, lanceLen, aimRightOff, aimFwdOff]
    const slots = [
      [-2.10, 3.70, -0.55, 1.18, 1.95, -1.65,  0.45], // top-left dramatic sigil
      [-0.20, 4.25, -0.85, 1.32, 2.20, -0.25,  0.00], // high crown hero sigil
      [ 1.75, 3.45, -0.45, 1.16, 1.95,  1.40, -0.30], // upper-right sigil
      [-2.25, 2.15, -0.10, 1.10, 1.85, -1.95, -0.85], // mid-left shoulder sigil
      [ 2.05, 2.25,  0.25, 1.02, 1.75,  1.85,  0.65], // mid-right inner sigil
      [ 2.35, 1.38,  0.70, 1.12, 1.90,  0.75, -1.05], // low-right hand sigil (just like Pinterest!)
      [-1.00, 2.85, -0.95, 1.06, 1.80,  0.15,  1.25], // back-left depth sigil
    ];

    return slots.map(([ro, uo, bo, rad, len, aro, afo]) => {
      const sx = cx + rightX * ro * scale + fwdX * bo * scale;
      const sy = cy + uo * scale;
      const sz = cz + rightZ * ro * scale + fwdZ * bo * scale;
      const gx = tx + rightX * aro * scale + fwdX * afo * scale;
      const gz = tz + rightZ * aro * scale + fwdZ * afo * scale;
      const gy = sampleHeight(gx, gz);
      return { sx, sy, sz, gx, gy, gz, rad: rad * scale, len: len * scale };
    });
  }

  // --------------------------------------------------------------------------
  // 4 Curated Modular Presets
  // --------------------------------------------------------------------------

  /** 1) `barrage`: Full signature sequence — 7 sigils bloom -> ice lances emerge -> staggered supersonic volley -> terrain shatter! */
  function barrage(casterPos, targetPos, opts = {}) {
    const sc = opts.scale ?? 1.0;
    const duration = opts.duration ?? 5.8;
    const [cx, cy, cz] = toVec3(casterPos);
    const [tx, ty, tz] = toVec3(targetPos);
    const yaw = opts.yaw ?? Math.atan2(tx - cx, tz - cz);
    const formation = computePinterestFormation([cx, cy, cz], [tx, ty, tz], yaw, sc);

    const dx = tx - cx, dy = (ty - 0.5) - (cy + 2.8), dz = tz - cz;
    const dl = Math.hypot(dx, dy, dz) || 1;
    spawnLightShafts(cx, cy, cz, dx / dl, dy / dl, dz / dl, 4, duration);

    formation.forEach((f, idx) => {
      spawnUnit({
        x: f.sx, y: f.sy, z: f.sz,
        tx: f.gx, ty: f.gy, tz: f.gz,
        radius: f.rad,
        lanceLen: f.len,
        lanceRad: 0.94 * sc,
        summonDelay: idx * 0.085,
        launchAt: 1.55 + idx * 0.16,
        holdLife: duration,
        speed: 29.0 * sc,
        heavy: idx === 1, // hero crown lance triggers primary heavy frost fracture!
      });
    });

    // Ambient crystalline snow/frost flecks drifting diagonally through the formation
    for (let i = 0; i < 42; i++) {
      spawnFlake(
        cx + rand(-3.5, 3.5) * sc,
        cy + rand(0.6, 4.6) * sc,
        cz + rand(-2.0, 2.5) * sc,
        { vx: (dx / dl) * rand(0.6, 1.8), vy: rand(-0.35, 0.45), vz: (dz / dl) * rand(0.6, 1.8), size: rand(0.045, 0.11) * sc, life: rand(2.2, 4.0) },
      );
    }
  }

  /** 2) `summonHold`: Iconic Pinterest archmage pose — 7 intricate sigils & 3D ice lances hover/spin cleanly for 360° close inspection! */
  function summonHold(casterPos, targetPos, opts = {}) {
    const sc = opts.scale ?? 1.0;
    const duration = opts.duration ?? 6.4;
    const [cx, cy, cz] = toVec3(casterPos);
    const [tx, ty, tz] = toVec3(targetPos);
    const yaw = opts.yaw ?? Math.atan2(tx - cx, tz - cz);
    const formation = computePinterestFormation([cx, cy, cz], [tx, ty, tz], yaw, sc);

    const dx = tx - cx, dy = (ty - 0.5) - (cy + 2.8), dz = tz - cz;
    const dl = Math.hypot(dx, dy, dz) || 1;
    spawnLightShafts(cx, cy, cz, dx / dl, dy / dl, dz / dl, 5, duration);

    formation.forEach((f, idx) => {
      spawnUnit({
        x: f.sx, y: f.sy, z: f.sz,
        tx: f.gx, ty: f.gy, tz: f.gz,
        radius: f.rad,
        lanceLen: f.len,
        lanceRad: 0.96 * sc,
        summonDelay: idx * 0.08,
        launchAt: null, // stays hovering & breathing!
        holdLife: duration,
        speed: 28.0,
        heavy: false,
      });
    });

    for (let i = 0; i < 56; i++) {
      spawnFlake(
        cx + rand(-3.8, 3.8) * sc,
        cy + rand(0.5, 4.8) * sc,
        cz + rand(-2.2, 2.6) * sc,
        { vx: (dx / dl) * rand(0.7, 1.6), vy: rand(-0.3, 0.35), vz: (dz / dl) * rand(0.7, 1.6), size: rand(0.045, 0.115) * sc, life: rand(2.8, 5.2) },
      );
    }
  }

  /** 3) `rapidSalvo`: Fast cascading salvo — sigils open & immediately fire supersonic ice lances in a sweeping rhythm! */
  function rapidSalvo(casterPos, targetPos, opts = {}) {
    const sc = opts.scale ?? 1.0;
    const duration = opts.duration ?? 5.6;
    const [cx, cy, cz] = toVec3(casterPos);
    const [tx, ty, tz] = toVec3(targetPos);
    const yaw = opts.yaw ?? Math.atan2(tx - cx, tz - cz);
    const fwdX = Math.sin(yaw), fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);

    const dx = tx - cx, dy = (ty - 0.5) - (cy + 2.8), dz = tz - cz;
    const dl = Math.hypot(dx, dy, dz) || 1;
    spawnLightShafts(cx, cy, cz, dx / dl, dy / dl, dz / dl, 4, duration);

    const count = 11;
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const ang = mix(-1.25, 1.25, u) + rand(-0.18, 0.18);
      const ro = Math.sin(ang) * rand(2.2, 3.2) * sc;
      const uo = (1.65 + Math.cos(ang) * 2.15 + rand(-0.25, 0.35)) * sc;
      const bo = rand(-0.7, 0.4) * sc;
      const sx = cx + rightX * ro + fwdX * bo;
      const sy = cy + uo;
      const sz = cz + rightZ * ro + fwdZ * bo;

      const gx = tx + rightX * mix(-2.2, 2.2, u) * sc + fwdX * rand(-1.3, 1.3) * sc;
      const gz = tz + rightZ * mix(-2.2, 2.2, u) * sc + fwdZ * rand(-1.3, 1.3) * sc;
      const gy = sampleHeight(gx, gz);

      spawnUnit({
        x: sx, y: sy, z: sz,
        tx: gx, ty: gy, tz: gz,
        radius: rand(0.95, 1.22) * sc,
        lanceLen: rand(1.75, 2.15) * sc,
        lanceRad: 0.90 * sc,
        summonDelay: i * 0.19,
        launchAt: i * 0.19 + 0.52,
        holdLife: duration,
        speed: 32.0 * sc,
        heavy: i === 4 || i === 9,
      });
    }
  }

  /** 4) `grandArch`: Sovereign 8-sigil royal halo + colossal overhead arch-sigil firing a giant glacial lance! */
  function grandArch(casterPos, targetPos, opts = {}) {
    const sc = opts.scale ?? 1.0;
    const duration = opts.duration ?? 6.2;
    const [cx, cy, cz] = toVec3(casterPos);
    const [tx, ty, tz] = toVec3(targetPos);
    const yaw = opts.yaw ?? Math.atan2(tx - cx, tz - cz);
    const fwdX = Math.sin(yaw), fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);

    const dx = tx - cx, dy = (ty - 0.5) - (cy + 3.2), dz = tz - cz;
    const dl = Math.hypot(dx, dy, dz) || 1;
    spawnLightShafts(cx, cy, cz, dx / dl, dy / dl, dz / dl, 5, duration);

    // 8 escort sigils forming a royal arched halo
    const escortCount = 8;
    for (let i = 0; i < escortCount; i++) {
      const a = mix(-Math.PI * 0.46, Math.PI * 0.46, i / (escortCount - 1));
      const arcR = 3.15 * sc;
      const ro = Math.sin(a) * arcR;
      const uo = (1.35 + Math.cos(a) * 2.55) * sc;
      const bo = -0.55 * sc;
      const sx = cx + rightX * ro + fwdX * bo;
      const sy = cy + uo;
      const sz = cz + rightZ * ro + fwdZ * bo;

      const gx = tx + rightX * Math.sin(a) * 2.35 * sc + fwdX * rand(-1.0, 1.0) * sc;
      const gz = tz + rightZ * Math.sin(a) * 2.35 * sc + fwdZ * rand(-1.0, 1.0) * sc;
      const gy = sampleHeight(gx, gz);

      spawnUnit({
        x: sx, y: sy, z: sz,
        tx: gx, ty: gy, tz: gz,
        radius: 1.05 * sc,
        lanceLen: 1.85 * sc,
        lanceRad: 0.88 * sc,
        summonDelay: i * 0.065,
        launchAt: 1.35 + i * 0.09,
        holdLife: duration,
        speed: 31.0 * sc,
        heavy: false,
      });
    }

    // Colossal Sovereign Overhead Arch-Sigil & Giant Glacial Lance!
    const hx = cx - fwdX * 0.9 * sc;
    const hy = cy + 4.95 * sc;
    const hz = cz - fwdZ * 0.9 * sc;
    spawnUnit({
      x: hx, y: hy, z: hz,
      tx, ty: sampleHeight(tx, tz), tz,
      radius: 2.15 * sc,
      lanceLen: 3.35 * sc,
      lanceRad: 1.48 * sc,
      summonDelay: 0.42,
      launchAt: 2.35,
      holdLife: duration,
      speed: 35.0 * sc,
      heavy: true,
    });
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
    units.length = 0;
    shafts.length = 0;
    vapors.length = 0;
    flakes.length = 0;
    sched.length = 0;
    sGeo.instanceCount = 0;
    lGeo.instanceCount = 0;
    trGeo.instanceCount = 0;
    vpGeo.instanceCount = 0;
    flGeo.instanceCount = 0;
    sigilBackMesh.visible = false;
    sigilGlowMesh.visible = false;
    lanceMesh.visible = false;
    vaporMesh.visible = false;
    trailMesh.visible = false;
    flakeMesh.visible = false;
  }

  function update(dt) {
    if (!dt || dt <= 0) return;
    uT.value += dt;
    const tNow = uT.value;

    let pCount = 0;
    let lCount = 0;
    let tCount = 0;

    for (let i = units.length - 1; i >= 0; i--) {
      const u = units[i];
      u.t += dt;
      if (u.t >= u.holdLife + 0.5) {
        units.splice(i, 1);
        continue;
      }
      const age = u.t - u.summonDelay;
      if (age < 0) continue;

      u.spin += u.spinRate * dt;
      u.roll += (u.launched && !u.impacted ? 8.5 : 0.45) * dt;

      // 1) Sigil Bloom Pop (outBack spring 0 -> 1.06 -> 1.0) & Post-Launch Fade
      const popU = clamp(age / 0.28, 0, 1);
      const pm = popU - 1.0;
      const popScale = clamp(1.0 + 2.1 * pm * pm * pm + 1.1 * pm * pm, 0, 1.12);

      let sigilAlpha = smooth(0.0, 0.16, age);
      let flareBoost = (1.0 - smooth(0.0, 0.36, age)) * 1.45;

      // 2) Lance Emergence -> Hover -> Supersonic Launch -> Embedded Ground Stick -> Sublimate
      const emergeU = smooth(0.18, 0.62, age);
      let lanceAlpha = smooth(0.16, 0.30, age);
      let emergeClip = mix(0.95, -0.60, emergeU);
      let chargeGlow = emergeU * (0.45 + 0.25 * Math.sin(tNow * 6.0 + u.phase));

      const hoverDrift = Math.sin(tNow * 3.1 + u.phase) * 0.08;
      if (u.launchAt == null || u.t < u.launchAt) {
        // Hovering cleanly through the center of the floating sigil!
        const slideOff = mix(-0.45, 0.28, emergeU) + hoverDrift;
        u.lx = u.sx + u.fx * slideOff;
        u.ly = u.sy + u.fy * slideOff;
        u.lz = u.sz + u.fz * slideOff;

        // Pre-launch flare surge 0.22s before firing
        if (u.launchAt != null && u.launchAt - u.t < 0.25) {
          const pre = 1.0 - (u.launchAt - u.t) / 0.25;
          flareBoost = Math.max(flareBoost, pre * 1.75);
          chargeGlow += pre * 0.95;
        }
        // Hold-mode fade near end of cycle
        if (u.launchAt == null) {
          const endFade = 1.0 - smooth(u.holdLife - 0.55, u.holdLife, u.t);
          sigilAlpha *= endFade;
          lanceAlpha *= endFade;
        }
      } else {
        // LAUNCHED!
        if (!u.launched) {
          u.launched = true;
          if (onLaunch) {
            onLaunch([u.sx, u.sy, u.sz], [u.fx, u.fy, u.fz], { heavy: u.heavy, radius: u.radius });
          }
          // Launch shower of crisp streaking ice-crystal sparks straight out of the sigil mouth!
          const sparkN = u.heavy ? 18 : 9;
          for (let k = 0; k < sparkN; k++) {
            spawnFlake(
              u.sx + rand(-0.35, 0.35) * u.radius,
              u.sy + rand(-0.35, 0.35) * u.radius,
              u.sz + rand(-0.35, 0.35) * u.radius,
              {
                vx: u.fx * rand(5.5, 11.5) + rand(-2.2, 2.2),
                vy: u.fy * rand(5.5, 11.5) + rand(-1.6, 2.0),
                vz: u.fz * rand(5.5, 11.5) + rand(-2.2, 2.2),
                size: rand(0.030, 0.056),
                kind: 1,
                life: rand(0.35, 0.72),
              },
            );
          }
        }
        u.sigilFadeT += dt;
        flareBoost = Math.max(flareBoost, (1.0 - smooth(0.0, 0.24, u.sigilFadeT)) * 2.0);
        sigilAlpha *= 1.0 - smooth(0.18, 0.85, u.sigilFadeT);

        const flightT = u.t - u.launchAt;
        const travel = flightT * u.speed;
        if (!u.impacted) {
          if (travel >= u.dist) {
            u.impacted = true;
            u.impactT = 0;
            u.lx = u.tx - u.fx * (u.lanceLen * 0.28);
            u.ly = u.ty - u.fy * (u.lanceLen * 0.28);
            u.lz = u.tz - u.fz * (u.lanceLen * 0.28);
            if (onImpact) {
              onImpact([u.tx, u.ty, u.tz], [u.fx, u.fy, u.fz], { heavy: u.heavy, radius: u.radius });
            }
            // Shatter burst of bright diamond crystal shards & cold mist off impact spot!
            const impN = u.heavy ? 28 : 12;
            for (let k = 0; k < impN; k++) {
              const a = rand(0, TAU);
              const spd = rand(1.8, u.heavy ? 6.8 : 4.2);
              spawnFlake(u.tx, u.ty + 0.14, u.tz, {
                vx: Math.cos(a) * spd,
                vy: rand(1.8, u.heavy ? 6.2 : 4.0),
                vz: Math.sin(a) * spd,
                size: rand(0.036, 0.072),
                kind: k % 2 === 0 ? 1 : 0,
                life: rand(0.55, 1.35),
              });
            }
            const vpImpN = u.heavy ? 6 : 3;
            for (let k = 0; k < vpImpN; k++) {
              const a = rand(0, TAU);
              const spd = rand(0.45, 1.45);
              spawnVapor(u.tx + rand(-0.25, 0.25), u.ty + rand(0.18, 0.55), u.tz + rand(-0.25, 0.25), {
                vx: Math.cos(a) * spd,
                vy: rand(-0.35, 0.25),
                vz: Math.sin(a) * spd,
                r0: rand(0.28, 0.48),
                r1: rand(0.88, 1.48),
                alpha: rand(0.36, 0.54),
                life: rand(1.2, 2.0),
              });
            }
          } else {
            u.lx = u.sx + u.fx * travel;
            u.ly = u.sy + u.fy * travel;
            u.lz = u.sz + u.fz * travel;
            chargeGlow = 1.45;
          }
        } else {
          // Embedded in real hillside -> shimmers then sublimates from tail to tip!
          u.impactT += dt;
          const stickDur = u.heavy ? 2.1 : 1.55;
          const subU = smooth(stickDur * 0.45, stickDur, u.impactT);
          emergeClip = mix(-0.60, 1.08, subU);
          lanceAlpha = 1.0 - smooth(stickDur * 0.65, stickDur, u.impactT);
          chargeGlow = (1.0 - subU) * 0.75;
        }

        // Supersonic slipstream trail behind flying lance (fades cleanly after impact)
        if (tCount < MAX_TRAILS) {
          const trailFade = u.impacted ? (1.0 - smooth(0.0, 0.28, u.impactT)) : 1.0;
          if (trailFade > 0.01) {
            const trLen = Math.min(travel + 0.6, u.lanceLen * 2.45);
            const j = tCount * 4;
            trHeadArr[j] = u.lx + u.fx * (u.lanceLen * 0.35);
            trHeadArr[j + 1] = u.ly + u.fy * (u.lanceLen * 0.35);
            trHeadArr[j + 2] = u.lz + u.fz * (u.lanceLen * 0.35);
            trHeadArr[j + 3] = trLen;
            trDirArr[j] = u.fx; trDirArr[j + 1] = u.fy; trDirArr[j + 2] = u.fz;
            trDirArr[j + 3] = (u.heavy ? 0.36 : 0.22) * trailFade;
            trMetaArr[j] = trailFade * 0.92;
            trMetaArr[j + 1] = u.heavy ? 1.35 : 1.08;
            trMetaArr[j + 2] = 0; // supersonic trail
            trMetaArr[j + 3] = u.phase;
            tCount++;
          }
        }
      }

      // Gentle ambient drifting crystal motes shedding off active sigils
      if (sigilAlpha > 0.25) {
        u.flakeAcc += dt;
        if (u.flakeAcc >= 0.14) {
          u.flakeAcc = 0;
          spawnFlake(
            u.sx + rand(-0.75, 0.75) * u.radius,
            u.sy + rand(-0.75, 0.75) * u.radius,
            u.sz + rand(-0.45, 0.45) * u.radius,
            {
              vx: u.fx * rand(0.5, 1.4) + rand(-0.3, 0.3),
              vy: rand(-0.25, 0.45),
              vz: u.fz * rand(0.5, 1.4) + rand(-0.3, 0.3),
              size: rand(0.040, 0.095),
              kind: 0,
              life: rand(1.4, 2.6),
            },
          );
        }
      }

      // Continuous sub-zero cold-air aura shedding directly off hovering & embedded 3D ice lances!
      if (lanceAlpha > 0.22 && emergeClip < 0.75 && (!u.launched || u.impacted)) {
        u.vaporAcc += dt;
        const vaporInt = u.heavy ? 0.22 : 0.34;
        if (u.vaporAcc >= vaporInt) {
          u.vaporAcc -= vaporInt;
          const along = rand(Math.max(-0.25, emergeClip + 0.15), 0.88) * u.lanceLen;
          const spread = 0.24 * u.lanceRad;
          spawnVapor(
            u.lx + u.fx * along + rand(-spread, spread),
            u.ly + u.fy * along + rand(-spread, spread),
            u.lz + u.fz * along + rand(-spread, spread),
            {
              vx: rand(-0.28, 0.28) + u.fx * 0.18,
              vy: rand(-0.56, -0.24),
              vz: rand(-0.28, 0.28) + u.fz * 0.18,
              r0: rand(0.24, 0.42) * u.lanceRad,
              r1: rand(0.76, 1.24) * u.lanceRad,
              alpha: rand(0.32, 0.48),
              life: rand(1.2, 2.0),
            },
          );
        }
        u.dustAcc += dt;
        const dustInt = u.heavy ? 0.11 : 0.17;
        if (u.dustAcc >= dustInt) {
          u.dustAcc -= dustInt;
          const along = rand(Math.max(-0.25, emergeClip + 0.10), 0.96) * u.lanceLen;
          const spread = 0.38 * u.lanceRad;
          spawnFlake(
            u.lx + u.fx * along + rand(-spread, spread),
            u.ly + u.fy * along + rand(-spread, spread),
            u.lz + u.fz * along + rand(-spread, spread),
            {
              vx: rand(-0.32, 0.32),
              vy: rand(-0.22, 0.28),
              vz: rand(-0.32, 0.32),
              size: rand(0.026, 0.056) * Math.max(0.85, u.lanceRad),
              alpha: rand(0.70, 0.98),
              kind: 2,
              life: rand(1.1, 2.1),
            },
          );
        }
      }

      // Push 3 Layered 3D Planes per Active Sigil:
      //   Plane 0: Main star-medallion arcane disc (at 0.0)
      //   Plane 1: Counter-rotating outer rune-filigree ring (offset behind by -0.08 * r)
      //   Plane 2: Forward starlight emergence flare (offset forward by +0.06 * r)
      if (sigilAlpha > 0.006 && pCount + 3 <= MAX_PLANES) {
        // Main disc
        let j = pCount * 4;
        sgCenArr[j] = u.sx; sgCenArr[j + 1] = u.sy; sgCenArr[j + 2] = u.sz; sgCenArr[j + 3] = u.radius;
        sgFwdArr[j] = u.fx; sgFwdArr[j + 1] = u.fy; sgFwdArr[j + 2] = u.fz; sgFwdArr[j + 3] = u.spin;
        sgStArr[j]  = sigilAlpha; sgStArr[j + 1] = popScale; sgStArr[j + 2] = flareBoost; sgStArr[j + 3] = 0;
        pCount++;

        // Counter-rotating outer filigree plane (gives real 3D parallax depth on orbit!)
        const backOff = -0.085 * u.radius;
        j = pCount * 4;
        sgCenArr[j] = u.sx + u.fx * backOff;
        sgCenArr[j + 1] = u.sy + u.fy * backOff;
        sgCenArr[j + 2] = u.sz + u.fz * backOff;
        sgCenArr[j + 3] = u.radius * 1.09;
        sgFwdArr[j] = u.fx; sgFwdArr[j + 1] = u.fy; sgFwdArr[j + 2] = u.fz; sgFwdArr[j + 3] = -u.spin * 1.35 + u.phase;
        sgStArr[j]  = sigilAlpha * 0.92; sgStArr[j + 1] = popScale; sgStArr[j + 2] = flareBoost * 0.8; sgStArr[j + 3] = 1;
        pCount++;

        // Forward starlight burst aperture right where the ice lance emerges
        const fwdOff = 0.065 * u.radius;
        j = pCount * 4;
        sgCenArr[j] = u.sx + u.fx * fwdOff;
        sgCenArr[j + 1] = u.sy + u.fy * fwdOff;
        sgCenArr[j + 2] = u.sz + u.fz * fwdOff;
        sgCenArr[j + 3] = u.radius * 0.58;
        sgFwdArr[j] = u.fx; sgFwdArr[j + 1] = u.fy; sgFwdArr[j + 2] = u.fz; sgFwdArr[j + 3] = u.spin * 0.5;
        sgStArr[j]  = sigilAlpha * (0.62 + 0.38 * emergeU); sgStArr[j + 1] = popScale; sgStArr[j + 2] = flareBoost; sgStArr[j + 3] = 2;
        pCount++;
      }

      // Push Sculpted 3D Ice-Crystal Lance
      if (lanceAlpha > 0.006 && emergeClip < 1.04 && lCount < maxSigils) {
        const j = lCount * 4;
        lnPosArr[j] = u.lx; lnPosArr[j + 1] = u.ly; lnPosArr[j + 2] = u.lz; lnPosArr[j + 3] = u.lanceLen;
        lnFwdArr[j] = u.fx; lnFwdArr[j + 1] = u.fy; lnFwdArr[j + 2] = u.fz; lnFwdArr[j + 3] = u.lanceRad;
        lnStArr[j]  = lanceAlpha; lnStArr[j + 1] = emergeClip; lnStArr[j + 2] = chargeGlow; lnStArr[j + 3] = u.roll;
        lCount++;
      }
    }

    // Atmospheric diagonal cold light shafts
    for (let i = shafts.length - 1; i >= 0; i--) {
      const sh = shafts[i];
      sh.t += dt;
      if (sh.t >= sh.life) { shafts.splice(i, 1); continue; }
      if (tCount >= MAX_TRAILS) continue;
      const u = sh.t / sh.life;
      const a = sh.alpha * smooth(0.0, 0.14, u) * (1.0 - smooth(0.72, 1.0, u));
      const j = tCount * 4;
      trHeadArr[j] = sh.hx; trHeadArr[j + 1] = sh.hy; trHeadArr[j + 2] = sh.hz; trHeadArr[j + 3] = sh.len;
      trDirArr[j] = sh.dx; trDirArr[j + 1] = sh.dy; trDirArr[j + 2] = sh.dz; trDirArr[j + 3] = sh.width;
      trMetaArr[j] = a; trMetaArr[j + 1] = 1.0; trMetaArr[j + 2] = 1; trMetaArr[j + 3] = sh.seed;
      tCount++;
    }

    // Silky sinking dry-ice cold vapor wisps drifting off 3D ice lances
    let vCount = 0;
    for (let i = vapors.length - 1; i >= 0; i--) {
      const v = vapors[i];
      v.t += dt;
      if (v.t >= v.life) { vapors.splice(i, 1); continue; }
      const u = v.t / v.life;
      const damp = Math.exp(-1.15 * dt);
      v.vx = v.vx * damp + Math.sin(tNow * 1.9 + v.seed * 23.0) * 0.16 * dt;
      v.vz = v.vz * damp + Math.cos(tNow * 1.7 + v.seed * 19.0) * 0.16 * dt;
      v.vy = v.vy * Math.exp(-0.55 * dt) - 0.14 * dt;
      v.x += v.vx * dt;
      v.y += v.vy * dt;
      v.z += v.vz * dt;
      const floorY = sampleHeight(v.x, v.z) + 0.22;
      if (v.y < floorY) {
        v.y = floorY;
        v.vy = Math.max(0, v.vy * -0.15);
      }
      v.spin += v.spinRate * dt;
      const r = mix(v.r0, v.r1, smooth(0.0, 0.85, u));
      const a = v.alpha * smooth(0.0, 0.18, u) * (1.0 - smooth(0.55, 1.0, u));
      const j = vCount * 4;
      vpPosArr[j] = v.x; vpPosArr[j + 1] = v.y; vpPosArr[j + 2] = v.z; vpPosArr[j + 3] = r;
      vpMetaArr[j] = a; vpMetaArr[j + 1] = v.spin; vpMetaArr[j + 2] = v.seed; vpMetaArr[j + 3] = u;
      vCount++;
    }

    // Drifting diamond frost crystals, fine ice dust & launch sparks
    let fCount = 0;
    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i];
      f.t += dt;
      if (f.t >= f.life) { flakes.splice(i, 1); continue; }
      const damp = Math.exp(-f.drag * dt);
      f.vx *= damp;
      f.vz *= damp;
      if (f.kind === 2) {
        f.vx += Math.sin(tNow * 2.4 + f.seed * 31.0) * 0.22 * dt;
        f.vz += Math.cos(tNow * 2.1 + f.seed * 27.0) * 0.22 * dt;
        f.vy = f.vy * damp + (0.06 * Math.cos(tNow * 2.6 + f.seed * 19.0) - 0.04) * dt;
      } else {
        f.vy = f.vy * damp + (f.kind === 1 ? -1.8 : 0.08 * Math.sin(tNow * 3.0 + f.seed * 17.0)) * dt;
      }
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      f.spin += f.spinRate * dt;
      const u = f.t / f.life;
      const a = f.alpha * smooth(0.0, 0.12, u) * (1.0 - smooth(0.55, 1.0, u));
      const j = fCount * 4;
      flPosArr[j] = f.x; flPosArr[j + 1] = f.y; flPosArr[j + 2] = f.z; flPosArr[j + 3] = f.size * (1.0 - u * 0.35);
      flVelArr[j] = f.vx; flVelArr[j + 1] = f.vy; flVelArr[j + 2] = f.vz; flVelArr[j + 3] = f.stretch;
      flMetaArr[j] = a; flMetaArr[j + 1] = f.spin; flMetaArr[j + 2] = f.seed; flMetaArr[j + 3] = f.kind;
      fCount++;
    }

    sGeo.instanceCount = pCount;
    sigilBackMesh.visible = pCount > 0;
    sigilGlowMesh.visible = pCount > 0;
    if (pCount > 0) {
      attrSgCen.needsUpdate = true; attrSgFwd.needsUpdate = true; attrSgSt.needsUpdate = true;
    }

    lGeo.instanceCount = lCount;
    lanceMesh.visible = lCount > 0;
    if (lCount > 0) {
      attrLnPos.needsUpdate = true; attrLnFwd.needsUpdate = true; attrLnSt.needsUpdate = true;
    }

    trGeo.instanceCount = tCount;
    trailMesh.visible = tCount > 0;
    if (tCount > 0) {
      attrTrHead.needsUpdate = true; attrTrDir.needsUpdate = true; attrTrMeta.needsUpdate = true;
    }

    vpGeo.instanceCount = vCount;
    vaporMesh.visible = vCount > 0;
    if (vCount > 0) {
      attrVpPos.needsUpdate = true; attrVpMeta.needsUpdate = true;
    }

    flGeo.instanceCount = fCount;
    flakeMesh.visible = fCount > 0;
    if (fCount > 0) {
      attrFlPos.needsUpdate = true; attrFlVel.needsUpdate = true; attrFlMeta.needsUpdate = true;
    }
  }

  function warm(renderer) {
    renderer.initTexture(mainSigilTex);
    renderer.initTexture(outerRingTex);
    const saved = [sigilBackMesh.visible, sigilGlowMesh.visible, lanceMesh.visible, vaporMesh.visible, trailMesh.visible, flakeMesh.visible];
    sigilBackMesh.visible = true;
    sigilGlowMesh.visible = true;
    lanceMesh.visible = true;
    vaporMesh.visible = true;
    trailMesh.visible = true;
    flakeMesh.visible = true;
    sGeo.instanceCount = 1;
    lGeo.instanceCount = 1;
    vpGeo.instanceCount = 1;
    trGeo.instanceCount = 1;
    flGeo.instanceCount = 1;
    sgStArr[0] = 0; lnStArr[0] = 0; vpMetaArr[0] = 0; trMetaArr[0] = 0; flMetaArr[0] = 0;
    const dummyCam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    renderer.compile(object, dummyCam);
    sGeo.instanceCount = 0; lGeo.instanceCount = 0; vpGeo.instanceCount = 0; trGeo.instanceCount = 0; flGeo.instanceCount = 0;
    [sigilBackMesh.visible, sigilGlowMesh.visible, lanceMesh.visible, vaporMesh.visible, trailMesh.visible, flakeMesh.visible] = saved;
  }

  return {
    object,
    barrage,
    summonHold,
    rapidSalvo,
    grandArch,
    setHeightAt,
    setFog,
    setSunDir,
    update,
    clear,
    warm,
    get stats() {
      return {
        sigils: units.length,
        sigilPlanes: sGeo.instanceCount,
        lances: lGeo.instanceCount,
        vapors: vpGeo.instanceCount,
        trails: trGeo.instanceCount,
        flakes: flGeo.instanceCount,
      };
    },
  };
}
