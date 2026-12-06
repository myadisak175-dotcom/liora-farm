/* ==========================================================================
   vfx-fire-spear.js  —  AAA Solar Fire Lance & Volcanic Eruption Kit (vfx-gym.html)
   (6 Dec 2026: "ส่วน ถ้า ชาจค้างไว้ กับ ชาร์จปัดขึ้น ก็มา ออกแบบ ใหม่"
    + Overhaul: "ทั้งคู่เลย (ทั้ง 🔱 หอกไฟ และ 🌋 ปะทุ ดูแข็ง/ไม่สวย)" ->
    Unreal x Houdini x Manhwa sculpted volcanic-obsidian lance, 1024x1024
    Solar Rune Sigil, and billowing volumetric volcanic plumes w/ zero cones)

   One job: render and simulate Fire's held-charge & swipe-up pair on the AAA
   Unreal x Houdini 6-Technique Standard (docs/world-rules.md), with 0 draws
   and 0 triangles when idle and 0 shader recompilations in play:
     1) 🔱 Solar Fire Lance (`lance` + `aimLance` + `releaseLance`, Lv.0–3):
        - Held charge over 1.25 s (`CHARGE_GROWS = [0.30, 0.75, 1.25]`), left-stick
          aiming, crisp 1024x1024 Manhwa Solar Rune Sigil + counter-rotating
          outer halo + Lv.2–3 flanking satellite sigils framed cleanly beside
          Vivi's shoulder (never covering her body or lingering over impact),
          sculpted obsidian-plasma winged halberd-lance + twin spiral flame
          streamers (feathered both ends, never cut off), piercing straight-line
          flight trailing dual Catmull-Rom `fire` + `fireSmoke` ribbons, and
          guaranteed full volcanic detonation at target/dummy impact.
     2) 🌋 Volcanic Eruption (`eruptFromHeld` / `erupt`, Lv.0–3: 1 / 3 / 5 / 7 vents):
        - Swipe up >= 48 px while charging stamps a pulsing Solar Ignition Seal
          and charred Voronoi magma calderas beneath the target (`0.24 s`
          telegraph synchronized with `SKY_THROW`), erupting staggered billowing
          volumetric magma-pyroclastic plumes (zero skinny vertical cones!),
          6-way lit 3D-simulated Houdini Pyro smoke clouds (`vfx-pyro3d-flipbook.js`
          + DepthFade), and dark-crust/incandescent-nose volcanic ejecta shards.

   Public API:
     const fireSpear = createVfxFireSpear({
       heightAt, getDummies, fog, sunDir, ribbons,
       onCast, onChargeStep, onFly, onLanceImpact, onEruptBegin, onEruptVent,
     });
     vfxRoot.add(fireSpear.object);
     await fireSpear.ready;
     fireSpear.warm(renderer);
     fireSpear.lance(opts);
     fireSpear.aimLance(yaw, target);
     fireSpear.releaseLance(opts);
     fireSpear.eruptFromHeld(opts);
     fireSpear.erupt(opts);
     fireSpear.dropLance();
     fireSpear.update(dt, camera);
     fireSpear.setFog({ colour, density });
     fireSpear.setDepth(tex, near, far, w, h);
     fireSpear.clear();
     fireSpear.isActive();
   ========================================================================== */
import * as THREE from 'three';
import { loadPyro3d, PYRO3D_GLSL } from './vfx-pyro3d-flipbook.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const arrOf = (v) => [v.x, v.y, v.z];

export const FIRE_SPEAR_TIERS = {
  chargeGrows: [0.30, 0.75, 1.25],
  lance: [
    { length: 2.15, radius: 0.048, speed: 30, range: 18, hitRadius: 0.62, hitPower: 0.80, gateR: 0.48, ribbonW: 0.16, heavy: false },
    { length: 2.50, radius: 0.056, speed: 34, range: 22, hitRadius: 0.76, hitPower: 1.05, gateR: 0.58, ribbonW: 0.22, heavy: false },
    { length: 2.85, radius: 0.065, speed: 38, range: 26, hitRadius: 0.90, hitPower: 1.35, gateR: 0.70, ribbonW: 0.28, heavy: true  },
    { length: 3.20, radius: 0.074, speed: 42, range: 30, hitRadius: 1.06, hitPower: 1.70, gateR: 0.82, ribbonW: 0.34, heavy: true  },
  ],
  erupt: [
    { vents: 1, zoneR: 0.0, ventR: 1.05, height: 2.8, centerScale: 1.00, stagger: 0.000 },
    { vents: 3, zoneR: 2.6, ventR: 1.12, height: 3.2, centerScale: 1.08, stagger: 0.105 },
    { vents: 5, zoneR: 3.7, ventR: 1.18, height: 3.6, centerScale: 1.18, stagger: 0.085 },
    { vents: 7, zoneR: 4.8, ventR: 1.26, height: 4.1, centerScale: 1.30, stagger: 0.072 },
  ],
};

// Framed cleanly beside Vivi's right shoulder so her hair, dress, and aiming stance stay 100% unobstructed
const CHARGE_TILT = 0.16;
const CHARGE_GRIP = 0.38;
const GATE_CFG = { ahead: 0.96, up: 1.48, right: 0.84 };
const MAX_SIGILS = 16; // main + satellites + ground ignition seal (x3 layers each)
const MAX_VENTS = 7;
const MAX_PYRO = 42;
const MAX_DROPS = 72;
const PASS_PAST = 1.65;

const NOISE_GLSL = /* glsl */`
float fsh21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}
float fsn2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(fsh21(i), fsh21(i + vec2(1.0, 0.0)), f.x),
    mix(fsh21(i + vec2(0.0, 1.0)), fsh21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fsFbm(vec2 p) {
  return fsn2(p) * 0.56 + fsn2(p * 2.09 + vec2(3.7, -2.1)) * 0.29 + fsn2(p * 4.23 - vec2(1.9, 4.3)) * 0.15;
}
// Restrained AAA Houdini Blackbody ramp: dark obsidian soot -> crimson magma -> amber -> white-gold core
vec3 fsFireRamp(float t) {
  vec3 soot   = vec3(0.045, 0.024, 0.028);
  vec3 red    = vec3(0.76, 0.12, 0.022);
  vec3 orange = vec3(1.18, 0.46, 0.055);
  vec3 gold   = vec3(1.42, 0.96, 0.34);
  vec3 core   = vec3(1.62, 1.44, 1.04);
  vec3 c = mix(soot, red, smoothstep(0.05, 0.30, t));
  c = mix(c, orange, smoothstep(0.26, 0.58, t));
  c = mix(c, gold, smoothstep(0.54, 0.82, t));
  return mix(c, core, smoothstep(0.80, 0.98, t));
}
`;

// ============================================================================
// 1. Cached 1024x1024 Manhwa Solar Rune Sigil Textures (Drawn Once, 0 Runtime Cost)
// ============================================================================
let sharedSolarMainTex = null;
let sharedSolarRingTex = null;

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

function drawSolarRune(ctx, x, y, size, idx) {
  ctx.save();
  ctx.translate(x, y);
  const g = idx % 8;
  const s = size;
  ctx.beginPath();
  if (g === 0) {
    ctx.moveTo(0, -s); ctx.lineTo(0, s);
    ctx.moveTo(-s * 0.65, -s * 0.3); ctx.lineTo(0, -s); ctx.lineTo(s * 0.65, -s * 0.3);
    ctx.moveTo(-s * 0.5, s * 0.45); ctx.lineTo(s * 0.5, s * 0.45);
  } else if (g === 1) {
    ctx.moveTo(0, -s * 0.92); ctx.lineTo(s * 0.62, 0); ctx.lineTo(0, s * 0.92); ctx.lineTo(-s * 0.62, 0); ctx.closePath();
    ctx.moveTo(0, -s * 0.92); ctx.lineTo(0, s * 0.92);
  } else if (g === 2) {
    ctx.moveTo(-s * 0.6, -s * 0.85); ctx.lineTo(s * 0.6, -s * 0.85);
    ctx.moveTo(0, -s * 0.85); ctx.lineTo(0, s * 0.85);
    ctx.moveTo(-s * 0.5, s * 0.15); ctx.lineTo(s * 0.5, -s * 0.25);
  } else if (g === 3) {
    ctx.arc(0, 0, s * 0.52, 0, TAU);
    ctx.moveTo(0, -s); ctx.lineTo(0, s);
  } else if (g === 4) {
    ctx.moveTo(-s * 0.62, s * 0.78); ctx.lineTo(0, -s * 0.92); ctx.lineTo(s * 0.62, s * 0.78);
    ctx.moveTo(-s * 0.48, s * 0.22); ctx.lineTo(s * 0.48, s * 0.22);
  } else if (g === 5) {
    ctx.moveTo(-s * 0.52, -s * 0.82); ctx.lineTo(s * 0.52, s * 0.82);
    ctx.moveTo(s * 0.52, -s * 0.82); ctx.lineTo(-s * 0.52, s * 0.82);
    ctx.moveTo(-s * 0.68, 0); ctx.lineTo(s * 0.68, 0);
  } else if (g === 6) {
    ctx.moveTo(-s * 0.55, -s * 0.85); ctx.lineTo(-s * 0.55, s * 0.85);
    ctx.moveTo(-s * 0.55, -s * 0.15); ctx.lineTo(s * 0.58, -s * 0.82);
    ctx.moveTo(-s * 0.25, 0); ctx.lineTo(s * 0.58, s * 0.85);
  } else {
    ctx.moveTo(-s * 0.6, -s * 0.75); ctx.lineTo(0, s * 0.88); ctx.lineTo(s * 0.6, -s * 0.75);
    ctx.moveTo(0, -s * 0.95); ctx.lineTo(0, s * 0.88);
  }
  ctx.stroke();
  ctx.restore();
}

function getSolarSigilMainTex() {
  if (sharedSolarMainTex) return sharedSolarMainTex;
  const S = 1024;
  const C = S * 0.5;
  const R = S * 0.455;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  // Subtle molten amber radial wash inside outer ring
  const bg = ctx.createRadialGradient(C, C, R * 0.04, C, C, R * 0.98);
  bg.addColorStop(0.0,  'rgba(255, 232, 165, 0.34)');
  bg.addColorStop(0.32, 'rgba(255, 118, 28, 0.20)');
  bg.addColorStop(0.75, 'rgba(195, 34, 10, 0.18)');
  bg.addColorStop(0.95, 'rgba(120, 16, 6, 0.10)');
  bg.addColorStop(1.0,  'rgba(120, 16, 6, 0.0)');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.arc(C, C, R * 0.98, 0, TAU); ctx.fill();

  const glowStroke = (lw, col = '#fff8e2', blur = 10, blurCol = '#ff6a18') => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = blurCol;
    ctx.shadowBlur = blur;
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
  };

  // Hairline precision concentric Solar rings (crisp Manhwa linework, zero chunky blocks!)
  glowStroke(4.0, '#fff7de', 12, '#ff6814');
  ctx.beginPath(); ctx.arc(C, C, R * 0.96, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(C, C, R * 0.925, 0, TAU); ctx.stroke();
  glowStroke(2.6, '#ffcf7a', 8, '#ff4d0e');
  ctx.beginPath(); ctx.arc(C, C, R * 0.79, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(C, C, R * 0.76, 0, TAU); ctx.stroke();

  // 72 fine astrolabe degree ticks + 12 spear-tip solar crown needles
  glowStroke(2.4, '#ffdfb0', 6, '#ff5c12');
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU;
    const major = i % 6 === 0;
    const r0 = R * 0.925;
    const r1 = R * (major ? 1.035 : 0.988);
    ctx.beginPath();
    ctx.moveTo(C + Math.cos(a) * r0, C + Math.sin(a) * r0);
    ctx.lineTo(C + Math.cos(a) * r1, C + Math.sin(a) * r1);
    ctx.stroke();
  }

  // 48 carved Solar arcane glyphs around the collar
  glowStroke(2.8, '#fff2cf', 7, '#ff6a18');
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    const gx = C + Math.cos(a) * (R * 0.858);
    const gy = C + Math.sin(a) * (R * 0.858);
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(a + Math.PI * 0.5);
    drawSolarRune(ctx, 0, 0, R * 0.036, i * 5 + 1);
    ctx.restore();
  }

  // Interlaced 8-point royal Solar octagram (2 rotated squares)
  glowStroke(3.2, '#ffd485', 10, '#ff5010');
  for (let k = 0; k < 2; k++) {
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + (k * Math.PI) / 4;
      const x = C + Math.cos(a) * (R * 0.76);
      const y = C + Math.sin(a) * (R * 0.76);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // Inner concentric sanctuary rings
  glowStroke(2.4, '#ffc46a', 8, '#ff480c');
  ctx.beginPath(); ctx.arc(C, C, R * 0.53, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(C, C, R * 0.47, 0, TAU); ctx.stroke();

  // 4 cardinal Solar Eclipse medallions with dark obsidian cores & crisp 4-point flames
  const medDist = R * 0.62;
  const medR = R * 0.125;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU - Math.PI * 0.5;
    const mx = C + Math.cos(a) * medDist;
    const my = C + Math.sin(a) * medDist;
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(58, 12, 8, 0.82)';
    ctx.beginPath(); ctx.arc(mx, my, medR, 0, TAU); ctx.fill();
    ctx.restore();

    glowStroke(3.4, '#fff6db', 10, '#ff6814');
    ctx.beginPath(); ctx.arc(mx, my, medR, 0, TAU); ctx.stroke();
    glowStroke(2.0, '#ffcb74', 6, '#ff4c0e');
    ctx.beginPath(); ctx.arc(mx, my, medR * 0.82, 0, TAU); ctx.stroke();
    glowStroke(3.0, '#ffffff', 9, '#ff8e24');
    strokeStar(ctx, mx, my, medR * 0.74, medR * 0.24, 4, a);
    ctx.fillStyle = 'rgba(255, 145, 42, 0.30)';
    ctx.fill();
    ctx.stroke();
  }

  // Central razor 8-point Solar Corona Starburst
  glowStroke(3.2, '#ffd98a', 12, '#ff5c14');
  strokeStar(ctx, C, C, R * 0.72, R * 0.15, 8, Math.PI / 8);
  ctx.fillStyle = 'rgba(255, 92, 22, 0.16)';
  ctx.fill();
  ctx.stroke();

  glowStroke(4.8, '#ffffff', 16, '#ff8e26');
  strokeStar(ctx, C, C, R * 0.56, R * 0.16, 4, -Math.PI * 0.5);
  ctx.fillStyle = 'rgba(255, 184, 72, 0.28)';
  ctx.fill();
  ctx.stroke();

  glowStroke(3.2, '#fff9e6', 10, '#ff7a1c');
  strokeStar(ctx, C, C, R * 0.38, R * 0.12, 8, 0);
  ctx.stroke();

  // White-gold heart
  const core = ctx.createRadialGradient(C, C, 0, C, C, R * 0.24);
  core.addColorStop(0.0, 'rgba(255, 255, 245, 0.96)');
  core.addColorStop(0.38, 'rgba(255, 198, 86, 0.58)');
  core.addColorStop(0.76, 'rgba(255, 82, 18, 0.20)');
  core.addColorStop(1.0, 'rgba(180, 24, 6, 0.0)');
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.fillStyle = core;
  ctx.beginPath(); ctx.arc(C, C, R * 0.24, 0, TAU); ctx.fill();
  ctx.restore();

  glowStroke(3.6, '#ffffff', 12, '#ffa438');
  ctx.beginPath(); ctx.arc(C, C, R * 0.14, 0, TAU); ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  sharedSolarMainTex = tex;
  return tex;
}

function getSolarOuterRingTex() {
  if (sharedSolarRingTex) return sharedSolarRingTex;
  const S = 512;
  const C = S * 0.5;
  const R = S * 0.45;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = '#ff6c18';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = '#fff3d4';

  // 8 sleek segmented celestial arcs with glowing solar beads
  ctx.lineWidth = 2.8;
  const segs = 8;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * TAU + 0.08;
    const a1 = ((i + 1) / segs) * TAU - 0.08;
    ctx.beginPath(); ctx.arc(C, C, R * 0.96, a0, a1); ctx.stroke();
    const am = (i / segs) * TAU;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(C + Math.cos(am) * (R * 0.96), C + Math.sin(am) * (R * 0.96), 4.2, 0, TAU); ctx.fill();
  }

  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#ffbf68';
  ctx.beginPath(); ctx.arc(C, C, R * 0.87, 0, TAU); ctx.stroke();
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * TAU;
    ctx.beginPath();
    ctx.moveTo(C + Math.cos(a) * (R * 0.87), C + Math.sin(a) * (R * 0.87));
    ctx.lineTo(C + Math.cos(a) * (R * (i % 4 === 0 ? 0.945 : 0.910)), C + Math.sin(a) * (R * (i % 4 === 0 ? 0.945 : 0.910)));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  sharedSolarRingTex = tex;
  return tex;
}

// ============================================================================
// 2. Sculpted 3D Geometries (Zero Plastic Tubes / Zero Skinny Cones!)
// ============================================================================

/**
 * Sculpted Anime-UE5 Solar Obsidian-Plasma Halberd-Lance (+Z tip = +0.58, tail = -0.66).
 * Combines:
 *   - Elongated 4-ridge hollow-ground razor crystal-blade spearhead
 *   - Sleek tapered obsidian forged shaft with needle butt-spike (zero cut-off ends)
 *   - Twin swept-back crescent flame-wing cross-guard blades (Valkyrie silhouette!)
 * `aPart`: 0 = shaft/blade core, 1 = swept wing guards
 */
function buildSolarLanceGeo(radSeg = 24) {
  const pos = [], nor = [], uv = [], part = [], idx = [];
  const pushVert = (x, y, z, nx, ny, nz, u, v, p) => {
    pos.push(x, y, z);
    const nl = Math.hypot(nx, ny, nz) || 1;
    nor.push(nx / nl, ny / nl, nz / nl);
    uv.push(u, v);
    part.push(p);
  };

  // Part A: Sleek forged shaft -> collar -> elongated hollow-ground diamond spearhead
  const prof = [
    [-0.66, 0.000, 0.00], // needle tail spike
    [-0.56, 0.072, 0.05],
    [-0.44, 0.112, 0.08], // pommel diamond swell
    [-0.36, 0.078, 0.04],
    [-0.10, 0.088, 0.05], // slender forged shaft
    [ 0.01, 0.135, 0.18], // cross-guard collar
    [ 0.06, 0.210, 0.34], // crisp diamond blade shoulder (sleek, NOT a fat carrot!)
    [ 0.15, 0.178, 0.42],
    [ 0.28, 0.120, 0.44],
    [ 0.42, 0.056, 0.42],
    [ 0.52, 0.018, 0.36],
    [ 0.58, 0.000, 0.00], // razor lance point
  ];
  const rows = prof.length;
  const cols = radSeg + 1;
  for (let r = 0; r < rows; r++) {
    const [z, rad, fluteAmt] = prof[r];
    const p0 = prof[Math.max(0, r - 1)], p1 = prof[Math.min(rows - 1, r + 1)];
    const dz = p1[0] - p0[0], dr = p1[1] - p0[1];
    const v = r / (rows - 1);
    for (let c = 0; c <= radSeg; c++) {
      const u = c / radSeg;
      const a = u * TAU;
      // Hollow-ground 4-ridge diamond blade cross-section (flat bevels, razor ridges!)
      const c4 = Math.cos(a * 4.0);
      const flute = 1.0 + fluteAmt * (c4 * 0.72 + Math.pow(Math.max(0, c4), 3.0) * 0.38);
      // Slight elliptical blade flattening along X for sword/spear silhouette
      const rx = rad * flute * (1.0 + 0.28 * smoothstep(0.45, 0.85, v));
      const ry = rad * flute * (1.0 - 0.18 * smoothstep(0.45, 0.85, v));
      const ca = Math.cos(a), sa = Math.sin(a);
      pushVert(ca * rx, sa * ry, z, ca * dz, sa * dz, -dr, u, v, 0.0);
    }
  }
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < radSeg; c++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }

  // Part B: Twin swept-back crescent flame-wing cross-guard blades (left & right of collar)
  const wSeg = 14;
  for (const side of [-1, 1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= wSeg; i++) {
      const t = i / wSeg; // 0 = root at collar, 1 = sharp swept tip
      const span = lerp(0.10, 0.44, Math.pow(t, 0.82)) * side;
      const zMid = lerp(0.08, -0.19, Math.pow(t, 1.15)) + Math.sin(t * Math.PI) * 0.07;
      const chord = Math.sin(Math.pow(t, 0.65) * Math.PI) * 0.115 + (1 - t) * 0.025;
      const thick = Math.sin(t * Math.PI) * 0.028 + 0.004;
      // 4 diamond-profile ring vertices around wing blade (leading, top, trailing, bottom)
      pushVert(span, 0.0,    zMid + chord * 0.55, side * 0.25, 0.0,  0.95, 0.0, t, 1.0);
      pushVert(span, thick,  zMid,                side * 0.15, 0.96, 0.15, 0.25, t, 1.0);
      pushVert(span, 0.0,    zMid - chord * 0.65, side * 0.25, 0.0, -0.95, 0.5, t, 1.0);
      pushVert(span, -thick, zMid,                side * 0.15, -0.96, 0.15, 0.75, t, 1.0);
      pushVert(span, 0.0,    zMid + chord * 0.55, side * 0.25, 0.0,  0.95, 1.0, t, 1.0);
    }
    for (let i = 0; i < wSeg; i++) {
      for (let k = 0; k < 4; k++) {
        const a = base + i * 5 + k, b = a + 1, d = a + 5, e = d + 1;
        if (side > 0) idx.push(a, d, b, b, d, e);
        else idx.push(a, b, d, b, e, d);
      }
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(idx);
  return g;
}

/**
 * Twin sculpted helical flame streamer ribbons coiling sleekly around the lance
 * and streaming cleanly behind it (feathered to zero width at nose & tail).
 */
function buildFlameHelixRibbonsGeo(lenSeg = 34) {
  const pos = [], nor = [], uv = [], idx = [];
  for (let h = 0; h < 2; h++) {
    const base = pos.length / 3;
    const phase = h * Math.PI;
    for (let i = 0; i <= lenSeg; i++) {
      const v = i / lenSeg; // 0 = flowing tail (-0.82), 1 = razor nose (+0.54)
      const z = lerp(-0.82, 0.54, v);
      const turns = lerp(-1.65, 0.95, v) * TAU + phase;
      const env = Math.sin(v * Math.PI);
      const rOrbit = (0.095 + 0.095 * Math.sin(v * Math.PI * 0.85)) * (0.50 + 0.50 * (1 - v * 0.45));
      const width = env * (0.044 + 0.028 * (1 - v));
      const cx = Math.cos(turns) * rOrbit;
      const cy = Math.sin(turns) * rOrbit;
      // Tangent-tilted ribbon cross vector (angled outward like wind-swept flame blades)
      const tx = -Math.sin(turns), ty = Math.cos(turns);
      const ox = Math.cos(turns), oy = Math.sin(turns);
      const sx = ox * 0.72 + tx * 0.35;
      const sy = oy * 0.72 + ty * 0.35;
      const nx = -sy, ny = sx;
      pos.push(cx - sx * width, cy - sy * width, z);
      nor.push(nx, ny, 0.18);
      uv.push(0.0, v);
      pos.push(cx + sx * width, cy + sy * width, z);
      nor.push(nx, ny, 0.18);
      uv.push(1.0, v);
    }
    for (let i = 0; i < lenSeg; i++) {
      const a = base + i * 2, b = a + 1, d = a + 2, e = d + 1;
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

/** Unit quad (-0.5..+0.5) for instanced Manhwa Solar Sigil layers & Pyro3D billboards. */
function buildUnitQuadGeo() {
  const pos = new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]);
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

/** Grounded XZ quad (-1..+1) for terrain-aligned volcanic caldera crack decals. */
function buildGroundQuadGeo() {
  const pos = new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]);
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  return g;
}

/**
 * Sculpted Volumetric Billowing Volcanic Eruption Plume (ZERO skinny toothpick cones!).
 * Broad rounded-dome pyroclastic geyser profile: hugs the ground crater at y = 0,
 * swells into rolling turbulent magma shoulders at y = 0.28..0.72, and rounds organically
 * into a billowing volcanic dome crown at y = 1.0 (matches vatFx.fireBurst aesthetics!).
 */
function buildVolcanicPlumeGeo(radSeg = 32, hSeg = 24) {
  const pos = [], nor = [], uv = [], idx = [];
  const cols = radSeg + 1;
  for (let r = 0; r <= hSeg; r++) {
    const v = r / hSeg; // 0 = crater root, 1 = rounded billowing crown apex
    // Broad caldera skirt -> muscular boiling dome body -> rounded pillow cap
    const dome = Math.sin(Math.pow(v, 0.72) * Math.PI);
    const rootSkirt = (1.0 - smoothstep(0.0, 0.22, v)) * 0.42;
    const shoulder = smoothstep(0.18, 0.62, v) * (1.0 - smoothstep(0.72, 1.0, v)) * 0.24;
    const rad = Math.max(0.0, (dome * 0.88 + rootSkirt + shoulder) * (v > 0.999 ? 0.0 : 1.0));
    const y = Math.pow(v, 0.88);
    const drdv = v < 0.5 ? 0.28 : -0.65;
    for (let c = 0; c <= radSeg; c++) {
      const u = c / radSeg;
      const a = u * TAU;
      // Organic multi-lobed billowing cloud folds (never faceted cylinder!)
      const lobe = 1.0 + (0.14 * Math.sin(a * 5.0 + v * 3.1) + 0.08 * Math.cos(a * 8.0 - v * 4.7)) * Math.sin(v * Math.PI);
      const ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca * rad * lobe, y, sa * rad * lobe);
      const nl = Math.hypot(ca, -drdv, sa) || 1;
      nor.push(ca / nl, -drdv / nl, sa / nl);
      uv.push(u, v);
    }
  }
  for (let r = 0; r < hSeg; r++) {
    for (let c = 0; c < radSeg; c++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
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

/** Asymmetric faceted volcanic magma cinder shard (NOT a flat yellow sphere polka-dot!). */
function buildVolcanicShardGeo() {
  const g = new THREE.IcosahedronGeometry(0.12, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const stretchY = y > 0 ? 1.55 : 0.72;
    const jag = 0.78 + 0.42 * Math.abs(Math.sin(x * 19.3 + y * 11.7 + z * 23.1));
    p.setXYZ(i, x * 0.72 * jag, y * stretchY, z * 0.68 * jag);
  }
  g.computeVertexNormals();
  return g;
}

// ============================================================================
// 3. Shaders (Obsidian-Plasma Contrast + 1024px Manhwa Sigils + Volumetric Plumes)
// ============================================================================

const LANCE_CORE_VS = /* glsl */`
attribute float aPart;
uniform float uTime, uCharge, uLevel;
varying vec3 vNorm, vView, vLocal;
varying vec2 vUv;
varying float vPart, vDist;
${NOISE_GLSL}
void main() {
  vUv = uv;
  vPart = aPart;
  vLocal = position;
  vec3 lp = position;
  // Subtle molten surface shimmer along the core shaft only (keeps razor blade & wings crisp!)
  float shimmer = (fsFbm(vec2(uv.x * 5.0 - uTime * 3.0, uv.y * 6.0 - uTime * 5.2)) - 0.5);
  lp.xy *= 1.0 + shimmer * 0.055 * (1.0 - aPart) * (0.4 + 0.6 * uCharge) * sin(uv.y * 3.14159);
  vec4 wp = modelMatrix * vec4(lp, 1.0);
  vNorm = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - wp.xyz);
  vec4 mv = viewMatrix * wp;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const LANCE_CORE_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uTime, uCharge, uLevel, uAlpha;
varying vec3 vNorm, vView, vLocal;
varying vec2 vUv;
varying float vPart, vDist;
${NOISE_GLSL}
void main() {
  float ndv = clamp(abs(dot(normalize(vNorm), normalize(vView))), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.1);
  float flow = fsFbm(vec2(vUv.x * 4.5 + vUv.y * 1.4 - uTime * 2.2, vUv.y * 6.5 - uTime * 5.4));
  float veins = smoothstep(0.58, 0.88, fsFbm(vec2(vUv.x * 8.0 + uTime * 0.9, vUv.y * 9.0 - uTime * 4.8)));

  vec3 col;
  if (vPart > 0.5) {
    // Swept crescent wing-guard blades: dark forged volcanic-obsidian core + razor fiery golden edge
    float edgeMask = pow(1.0 - abs(vUv.x - 0.5) * 2.0, 1.8);
    float bladeRim = clamp(fres * 0.85 + smoothstep(0.45, 0.98, vUv.y) * 0.72 + (1.0 - edgeMask) * 0.55, 0.0, 1.0);
    vec3 darkObs = vec3(0.06, 0.022, 0.024);
    vec3 wingFire = fsFireRamp(clamp(0.32 + 0.58 * bladeRim + 0.14 * uCharge, 0.0, 1.0));
    col = mix(darkObs, wingFire, smoothstep(0.18, 0.78, bladeRim));
  } else {
    // Sculpted 4-ridge hollow-ground diamond lance:
    // Dark obsidian-crimson hollow bevels contrasted against incandescent molten-gold ridges & white-hot spear tip!
    float ridge = pow(max(1e-4, abs(cos(vUv.x * 12.56637))), 3.4);
    float bladeZone = smoothstep(0.42, 0.62, vUv.y);
    float tipHot = smoothstep(0.68, 0.97, vUv.y);
    // Flowing magma core channels along the 4 ridges + inner plasma spine
    float spine = clamp(ridge * (0.45 + 0.55 * bladeZone) + veins * 0.42 + tipHot * 0.78 + fres * 0.48, 0.0, 1.0);
    vec3 obsidian = mix(vec3(0.14, 0.028, 0.022), vec3(0.56, 0.095, 0.024), flow * 0.65 + bladeZone * 0.35);
    vec3 magma = fsFireRamp(clamp(0.36 + 0.60 * spine + 0.10 * (uLevel / 3.0), 0.0, 1.0));
    col = mix(obsidian, magma, smoothstep(0.14, 0.70, spine));
    // Incandescent solar tip gleam (selective HDR bloom catches ONLY the razor edge & tip!)
    col += vec3(0.62, 0.42, 0.14) * tipHot * (0.55 + 0.45 * uCharge);
  }

  float endFade = smoothstep(0.0, 0.06, vUv.y) * (1.0 - smoothstep(0.95, 1.0, vUv.y));
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  col = mix(col, uFog, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(col, uAlpha * (0.90 + 0.10 * endFade));
}`;

const MANTLE_VS = /* glsl */`
uniform float uTime, uCharge;
varying vec2 vUv;
varying float vDist, vViewZ;
void main() {
  vUv = uv;
  // Spin the twin spiral flame ribbons fast around the lance axis (+Z)
  float spin = uTime * (6.2 + 3.2 * uCharge) - uv.y * 2.2;
  float cs = cos(spin), sn = sin(spin);
  vec3 lp = position;
  float swell = 1.0 + 0.18 * sin(uv.y * 12.0 - uTime * 11.0) * sin(uv.y * 3.14159);
  lp.xy = vec2(lp.x * cs - lp.y * sn, lp.x * sn + lp.y * cs) * swell;
  vec4 wp = modelMatrix * vec4(lp, 1.0);
  vec4 mv = viewMatrix * wp;
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const MANTLE_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uTime, uLevel, uAlpha;
uniform sampler2D uDepthTex;
uniform float uHasDepth, uNear, uFar;
uniform vec2 uRes;
varying vec2 vUv;
varying float vDist, vViewZ;
${NOISE_GLSL}
float linDepthM(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(1e-4, uFar + uNear - z * (uFar - uNear));
}
void main() {
  // Feathered width & zero cut-off ends (smooth fade at both tail vUv.y -> 0 and tip vUv.y -> 1)
  float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
  float ends = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.76, 1.0, vUv.y));
  float turb = fsFbm(vec2(vUv.x * 3.5 + uTime * 2.0, vUv.y * 7.5 - uTime * 10.5));
  float erode = smoothstep(0.18, 0.72, across * 0.78 + turb * 0.62);
  float df = 1.0;
  if (uHasDepth > 0.5) {
    float rawD = texture2D(uDepthTex, gl_FragCoord.xy / max(uRes, vec2(1.0))).r;
    if (rawD < 0.9999) {
      float sd = linDepthM(rawD);
      df = clamp((sd - vViewZ) * 1.4, 0.0, 1.0);
    }
  }
  float a = clamp(erode * ends * df * uAlpha * (0.72 + 0.08 * uLevel), 0.0, 0.96);
  if (a <= 0.006) discard;

  // Dark volcanic soot outer lick -> glowing vermilion -> molten gold inner core
  float heat = clamp(across * 0.62 + turb * 0.35 + vUv.y * 0.28, 0.0, 1.0);
  vec3 col = fsFireRamp(heat);
  vec3 preCol = col * a;
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  preCol = mix(preCol, uFog * a, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(preCol, a);
}`;

// ---- Manhwa Solar Rune Sigil (Instanced: Dark Obsidian-Crimson Backing + Additive Filigree)
const SIGIL_VS = /* glsl */`
attribute vec4 iCenter; // xyz: world center, w: radius (m)
attribute vec4 iFwd;    // xyz: unit forward normal, w: spinAngle (rad)
attribute vec4 iState;  // x: alpha (0..1), y: popScale (0..1.15), z: flareBoost (0..2), w: layerKind (0 main, 1 outer ring, 2 inner starburst)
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
uniform float uTime, uPass, uFogD;
uniform vec3 uFog;
varying vec2 vUv;
varying float vAlpha, vFlare, vKind, vDist;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r >= 0.985) discard;

  // Pass 0: Deep obsidian-crimson backing disc so bright Solar gold filigree pops on Light Studio & sunny Hill Village!
  if (uPass < 0.5) {
    if (vKind > 0.5) discard;
    vec4 t = texture2D(uMainTex, vUv);
    float discMask = 1.0 - smoothstep(0.84, 0.94, r);
    float a = clamp((discMask * 0.40 + t.a * 0.42) * vAlpha, 0.0, 0.72);
    if (a <= 0.008) discard;
    float radialCore = 1.0 - smoothstep(0.18, 0.92, r);
    vec3 backing = mix(vec3(0.055, 0.015, 0.012), vec3(0.24, 0.042, 0.012), radialCore);
    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.65), 0.0, 0.80);
    gl_FragColor = vec4(mix(backing, uFog, fg), a);
    return;
  }

  // Pass 1: Crisp Additive Solar Filigree & Starlight Ignition Flare
  float atten = exp(-vDist * uFogD * 0.32);
  float pulse = 0.92 + 0.08 * sin(uTime * 8.0 + r * 7.5);
  float edgeFeather = 1.0 - smoothstep(0.92, 0.985, r);

  if (vKind > 1.5) {
    float ang = r > 1e-4 ? atan(p.y, p.x) : 0.0;
    float rays4 = pow(max(1e-4, abs(cos(ang * 2.0))), 18.0);
    float rays8 = pow(max(1e-4, abs(cos(ang * 4.0 + 0.39))), 22.0) * 0.48;
    float core = exp(-r * r * 18.0);
    float ringD = (r - 0.56) * 15.0;
    float ring = exp(-ringD * ringD) * 0.42;
    float rayMask = 1.0 - smoothstep(0.08, 0.92, r);
    float val = (core * 0.65 + (rays4 + rays8) * rayMask * 0.56 + ring) * edgeFeather * vAlpha * (0.36 + 0.58 * vFlare) * atten;
    if (val <= 0.006) discard;
    vec3 col = mix(vec3(1.12, 0.36, 0.06), vec3(1.65, 1.38, 0.82), clamp(core + rays4 * 0.65, 0.0, 1.0));
    gl_FragColor = vec4(col * val, clamp(val, 0.0, 1.0));
    return;
  }

  vec4 tex = vKind > 0.5 ? texture2D(uRingTex, vUv) : texture2D(uMainTex, vUv);
  if (tex.a <= 0.015) discard;
  float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
  // Rich Molten Crimson-Amber -> White-Gold highlights (keeps selective bloom refined, zero washout!)
  vec3 tint = mix(vec3(1.12, 0.34, 0.05), vec3(1.56, 1.28, 0.68), smoothstep(0.32, 0.92, lum));
  float boost = (0.78 + 0.42 * vFlare) * pulse * edgeFeather * vAlpha * atten;
  vec3 col = tint * tex.a * boost;
  gl_FragColor = vec4(col, clamp(tex.a * vAlpha, 0.0, 1.0));
}`;

// ---- Eruption 1: Terrain-Aligned Charred Basalt Caldera + Voronoi Magma Fissures (Instanced)
const CRACK_VS = /* glsl */`
attribute vec4 iPos;   // xyz: ground pos, w: radius
attribute vec4 iRot;   // xyzw: quaternion aligning +Y to ground normal
attribute vec4 iState; // x: ageU, y: seed, z: magmaHeat (0..1), w: alpha
varying vec2 vUv;
varying float vAge, vSeed, vHeat, vAlpha, vDist;
vec3 qrot(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
void main() {
  vUv = uv;
  vAge = iState.x;
  vSeed = iState.y;
  vHeat = iState.z;
  vAlpha = iState.w;
  if (vAlpha <= 0.003 || iPos.w <= 0.005) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 lp = position * iPos.w;
  vec3 wp = iPos.xyz + qrot(iRot, lp);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const CRACK_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uTime;
varying vec2 vUv;
varying float vAge, vSeed, vHeat, vAlpha, vDist;
${NOISE_GLSL}
// 2D Voronoi edge distance for authentic fractured volcanic basalt plates (NOT spider lines!)
float voronoiEdge(vec2 x) {
  vec2 n = floor(x), f = fract(x);
  float d1 = 8.0, d2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = vec2(fsh21(n + g), fsh21(n + g + vec2(17.3, 41.7)));
      vec2 r = g + o * 0.84 - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; }
      else if (d < d2) { d2 = d; }
    }
  }
  return sqrt(d2) - sqrt(d1);
}
void main() {
  vec2 p = vUv - 0.5;
  float r = length(p) * 2.0;
  float nWarp = fsFbm(p * 6.5 + vec2(vSeed * 13.0, -vSeed * 9.0)) - 0.5;
  float rWarped = r + nWarp * 0.22;
  float radialFade = 1.0 - smoothstep(0.46, 0.94, rWarped);
  if (radialFade <= 0.003 || vAlpha <= 0.003) discard;

  // Fractured basalt Voronoi cracks + textured molten caldera vent heart
  vec2 vp = p * 7.8 + vec2(vSeed * 21.0, vSeed * 13.0) + nWarp * 0.55;
  float edge = voronoiEdge(vp);
  float crackW = mix(0.11, 0.035, smoothstep(0.18, 0.85, r));
  float voroCrack = (1.0 - smoothstep(crackW * 0.25, crackW, edge)) * (1.0 - smoothstep(0.32, 0.90, rWarped));
  float heart = (1.0 - smoothstep(0.06, 0.28, rWarped)) * (0.55 + 0.45 * (1.0 - smoothstep(0.04, 0.22, edge)));
  float lavaMask = clamp(max(voroCrack, heart * 0.78), 0.0, 1.0);

  // Broad dark charred basalt caldera crust so magma fissures pop cleanly on bright floors
  float scorch = (1.0 - smoothstep(0.28, 0.94, rWarped)) * 0.86;
  float a = clamp((scorch * 0.78 + lavaMask * 0.96) * radialFade * vAlpha, 0.0, 1.0);
  if (a <= 0.005) discard;

  float pulse = 0.86 + 0.14 * sin(uTime * 12.0 + vSeed * 24.0 - r * 5.0);
  float tHot = clamp((lavaMask * 0.74 + heart * 0.22) * vHeat * pulse, 0.0, 0.86);
  vec3 basalt = mix(vec3(0.035, 0.028, 0.032), vec3(0.075, 0.052, 0.048), smoothstep(0.05, 0.25, edge));
  vec3 col = mix(basalt, fsFireRamp(0.18 + 0.68 * tHot), lavaMask * clamp(vHeat * 1.05, 0.10, 1.0));
  vec3 preCol = col * a;
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  preCol = mix(preCol, uFog * a, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(preCol, a);
}`;

// ---- Eruption 2: Billowing Volumetric Houdini-Style Magma Plumes (Instanced, ZERO Cones!)
const PLUME_VS = /* glsl */`
attribute vec4 iPos;   // xyz: ground pos, w: radius
attribute vec4 iState; // x: ageU, y: height, z: seed, w: alpha
uniform float uTime;
varying vec3 vNorm, vView, vLocal;
varying vec2 vUv;
varying float vAge, vSeed, vAlpha, vDist, vViewZ, vDisp;
${NOISE_GLSL}
void main() {
  vUv = uv;
  vAge = iState.x;
  vSeed = iState.z;
  vAlpha = iState.w;
  if (vAlpha <= 0.003 || iPos.w <= 0.005 || iState.y <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  // Organic boiling upward curl-billowing displacement (matches vatFx.fireBurst rolling silhouette!)
  float roll1 = fsFbm(vec2(uv.x * 3.8 + vSeed * 9.0, uv.y * 2.8 - uTime * 3.1 - vAge * 1.8));
  float roll2 = fsFbm(vec2(uv.x * 7.5 - uTime * 1.6, uv.y * 5.6 - uTime * 5.4 + vSeed * 15.0));
  float disp = (roll1 - 0.45) * 0.42 + (roll2 - 0.5) * 0.20;
  vDisp = clamp(roll1 * 0.65 + roll2 * 0.35, 0.0, 1.0);

  vec3 lp = position;
  float env = sin(uv.y * 3.14159);
  float swell = 1.0 + disp * (0.45 + 0.55 * env) + vAge * 0.26 * smoothstep(0.15, 0.85, uv.y);
  lp.x *= iPos.w * swell;
  lp.z *= iPos.w * swell;
  lp.y *= iState.y * (1.0 + disp * 0.14 * uv.y);
  vLocal = lp;

  vec3 wp = iPos.xyz + lp;
  vNorm = normalize(normal + vec3(lp.x * 0.12, 0.0, lp.z * 0.12));
  vView = normalize(cameraPosition - wp);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const PLUME_FS = /* glsl */`
uniform vec3 uFog, uSunDir;
uniform float uFogD, uTime;
uniform sampler2D uDepthTex;
uniform float uHasDepth, uNear, uFar;
uniform vec2 uRes;
varying vec3 vNorm, vView, vLocal;
varying vec2 vUv;
varying float vAge, vSeed, vAlpha, vDist, vViewZ, vDisp;
${NOISE_GLSL}
float linDepthC(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(1e-4, uFar + uNear - z * (uFar - uNear));
}
void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(vView);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float sunLit = clamp(dot(N, normalize(uSunDir)) * 0.5 + 0.5, 0.0, 1.0);

  // Rolling magma-crust turbulence matching Houdini VAT fireBurst
  float n1 = fsFbm(vec2(vUv.x * 4.5 + vSeed * 7.0, vUv.y * 3.8 - uTime * 3.6));
  float n2 = fsFbm(vec2(vUv.x * 9.0 - uTime * 1.5, vUv.y * 7.2 - uTime * 6.4 + vSeed * 13.0));
  float magmaField = clamp(n1 * 0.58 + n2 * 0.42, 0.0, 1.0);

  // Directional erosion: burns away crown & grazing outline first into rising smoke, crater foot last!
  float footSoft = smoothstep(0.0, 0.07, vUv.y);
  float crownSoft = 1.0 - smoothstep(0.76, 1.0, vUv.y);
  float edgeSoft = smoothstep(0.08, 0.44, ndv);
  float erodeCut = vAge * 1.05 + vUv.y * 0.30 + (1.0 - ndv) * 0.24;
  float solid = smoothstep(erodeCut - 0.14, erodeCut + 0.22, magmaField + 0.28);

  float df = 1.0;
  if (uHasDepth > 0.5) {
    float rawD = texture2D(uDepthTex, gl_FragCoord.xy / max(uRes, vec2(1.0))).r;
    if (rawD < 0.9999) {
      float sd = linDepthC(rawD);
      df = clamp((sd - vViewZ) * 0.85, 0.0, 1.0);
    }
  }

  float a = clamp(solid * footSoft * crownSoft * edgeSoft * df * vAlpha * 1.08, 0.0, 0.97);
  if (a <= 0.006) discard;

  // Rich volcanic contrast: deep charcoal-soot billow ridges + boiling vermilion-gold lava fissures inside folds!
  float crevice = clamp((1.0 - vDisp) * 0.55 + (1.0 - vUv.y) * 0.45 + magmaField * 0.35, 0.0, 1.0);
  float cooling = 1.0 - smoothstep(0.28, 0.92, vAge);
  float heat = clamp((crevice * 0.92 - 0.14) * (0.45 + 0.65 * cooling), 0.0, 1.0);
  vec3 sootCrust = mix(vec3(0.038, 0.028, 0.034), vec3(0.16, 0.12, 0.11), sunLit);
  vec3 lavaCol = fsFireRamp(clamp(heat * 1.08, 0.0, 1.0));
  // Sizzling ember burn seam right along erosion boundary
  float burnSeam = smoothstep(0.0, 0.22, solid) * (1.0 - smoothstep(0.22, 0.55, solid)) * cooling;
  vec3 col = mix(sootCrust, lavaCol, smoothstep(0.18, 0.68, heat));
  col += vec3(1.38, 0.54, 0.10) * burnSeam * 0.72;

  vec3 preCol = col * a;
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  preCol = mix(preCol, uFog * a, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(preCol, a);
}`;

// ---- Eruption 3: Instanced 3D-Simulated Houdini Pyro Smoke Plumes (6-Way Lit + DepthFade)
const PYRO3D_BILLOW_VS = /* glsl */`
uniform vec3 uSunDir;
attribute vec4 iPos;   // xyz: world center, w: radius
attribute vec4 iMeta;  // x: ageU, y: clip (0..2), z: spin, w: heatBoost
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vSunLocal, vBounceLocal;
varying float vDist, vViewZ;
void main() {
  vUv = uv;
  vMeta = iMeta;
  if (iPos.w <= 0.005 || iMeta.x >= 0.995) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  float spin = iMeta.z * 0.45;
  float cs = cos(spin), sn = sin(spin);
  vec2 lp = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs) * iPos.w;
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = iPos.xyz + camR * lp.x + camU * lp.y;

  vec3 bR = camR * cs + camU * sn;
  vec3 bU = -camR * sn + camU * cs;
  vec3 bF = normalize(cameraPosition - iPos.xyz);
  vec3 Lsun = normalize(uSunDir);
  vec3 Lbot = normalize(vec3(0.0, -1.0, 0.26));
  vSunLocal = vec3(dot(Lsun, bR), dot(Lsun, bU), dot(Lsun, bF));
  vBounceLocal = vec3(dot(Lbot, bR), dot(Lbot, bU), dot(Lbot, bF));

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const PYRO3D_BILLOW_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uHasDepth, uNear, uFar;
uniform vec2 uRes;
uniform sampler2D uDepthTex;
${PYRO3D_GLSL}
${NOISE_GLSL}
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vSunLocal, vBounceLocal;
varying float vDist, vViewZ;
float linDepthP(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(1e-4, uFar + uNear - z * (uFar - uNear));
}
void main() {
  float age = clamp(vMeta.x, 0.0, 0.998);
  float radFeather = 1.0 - smoothstep(0.32, 0.49, length(vUv - 0.5));
  if (radFeather <= 0.003 || uHasPyro3 < 0.5) discard;

  Pyro3d s = samplePyro3d(vUv, age, vMeta.y);
  float lifeEnv = smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.70, 1.0, age));
  float df = 1.0;
  if (uHasDepth > 0.5) {
    float rawD = texture2D(uDepthTex, gl_FragCoord.xy / max(uRes, vec2(1.0))).r;
    if (rawD < 0.9999) {
      float sd = linDepthP(rawD);
      df = clamp((sd - vViewZ) * 0.90, 0.0, 1.0);
    }
  }
  float a = clamp(s.alpha * radFeather * lifeEnv * df * 0.94, 0.0, 0.96);
  if (a <= 0.005) discard;

  float sunLit = pyro3dLit(s, normalize(vSunLocal));
  float underLit = pyro3dLit(s, normalize(vBounceLocal));
  float skyLit = s.pos.r * 0.6 + (s.pos.g + s.pos.b) * 0.2;
  vec3 smokeCol = mix(vec3(0.028, 0.026, 0.032), vec3(0.11, 0.10, 0.105), smoothstep(0.06, 0.45, sunLit));
  smokeCol = mix(smokeCol, vec3(0.33, 0.30, 0.28), smoothstep(0.42, 0.95, sunLit));
  smokeCol += vec3(0.028, 0.034, 0.044) * skyLit;
  float fireGlow = clamp(s.fireLit * 0.88 + underLit * 0.62, 0.0, 1.0) * vMeta.w * (1.0 - smoothstep(0.24, 0.86, age));
  smokeCol += vec3(1.12, 0.30, 0.05) * (fireGlow * 0.72);
  float emberHeart = clamp(s.heat * vMeta.w * (1.0 - age * 0.70), 0.0, 1.0);
  vec3 col = mix(smokeCol, fsFireRamp(clamp(emberHeart * 1.08, 0.0, 1.0)), smoothstep(0.08, 0.48, emberHeart));

  vec3 preCol = col * a;
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  preCol = mix(preCol, uFog * a, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(preCol, a);
}`;

// ---- Eruption 4: Ballistic Volcanic Obsidian-Magma Cinder Shards (Instanced)
const DROP_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: scale
attribute vec4 iVel;   // xyz: velocity, w: alpha
varying float vAlpha, vDist, vLead;
varying vec3 vNorm, vView;
void main() {
  vAlpha = iVel.w;
  if (vAlpha <= 0.003 || iPos.w <= 0.002) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 vDir = normalize(iVel.xyz + vec3(0.0, 0.01, 0.0));
  vec3 side = normalize(cross(abs(vDir.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), vDir));
  vec3 bin = cross(vDir, side);
  float spd = clamp(length(iVel.xyz) * 0.16, 1.0, 3.0);
  vec3 lp = (side * position.x + bin * position.z + vDir * (position.y * spd)) * iPos.w;
  vec3 wp = iPos.xyz + lp;
  vLead = clamp(position.y * 5.0 + 0.5, 0.0, 1.0);
  vNorm = normalize(side * normal.x + bin * normal.z + vDir * normal.y);
  vView = normalize(cameraPosition - wp);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const DROP_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD;
varying float vAlpha, vDist, vLead;
varying vec3 vNorm, vView;
${NOISE_GLSL}
void main() {
  // Cooled dark obsidian cinder shell with glowing molten-orange leading edge & hot crevices
  float fres = pow(1.0 - clamp(abs(dot(normalize(vNorm), normalize(vView))), 0.0, 1.0), 1.6);
  float heat = clamp(vLead * 0.72 + fres * 0.42, 0.0, 1.0);
  vec3 col = mix(vec3(0.07, 0.035, 0.038), fsFireRamp(0.32 + 0.66 * heat), smoothstep(0.18, 0.85, heat));
  vec3 preCol = col * vAlpha;
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  preCol = mix(preCol, uFog * vAlpha, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(preCol, vAlpha);
}`;

// ============================================================================
// 4. Factory
// ============================================================================

export function createVfxFireSpear({
  heightAt = () => 0,
  getDummies = () => [],
  fog = { colour: new THREE.Color(0xc7d2de), density: 0.0045 },
  sunDir = new THREE.Vector3(0.45, 0.85, 0.35).normalize(),
  ribbons = null,
  onCast = null,
  onChargeStep = null,
  onFly = null,
  onLanceImpact = null,
  onEruptBegin = null,
  onEruptVent = null,
  seed = 20261207,
} = {}) {
  let rngState = (seed >>> 0) || 1;
  const rand = () => {
    rngState = (rngState + 0x6D2B79F5) | 0;
    let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const object = new THREE.Group();
  object.name = 'vfx-fire-spear';

  const pyro3d = loadPyro3d();
  const mainSigilTex = getSolarSigilMainTex();
  const outerRingTex = getSolarOuterRingTex();

  const fogCol = fog && fog.colour ? (fog.colour.isColor ? fog.colour.clone() : new THREE.Color(fog.colour)) : new THREE.Color(0xc7d2de);
  const uFog = { value: fogCol };
  const uFogD = { value: fog && fog.density !== undefined ? fog.density : 0.0045 };
  const uSun = { value: sunDir.clone().normalize() };
  const uDepth = { value: null };
  const uHasDepth = { value: 0.0 };
  const uNear = { value: 0.15 };
  const uFar = { value: 260.0 };
  const uRes = { value: new THREE.Vector2(800, 600) };

  const PREMUL = {
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquation: THREE.AddEquation,
  };

  // ---- 1. Sculpted Solar Halberd-Lance + Twin Spiral Flame Streamers (2 draws active, 0 idle)
  const uTime = { value: 0 };
  const uCharge = { value: 0 };
  const uLevel = { value: 0 };
  const uCoreAlpha = { value: 0 };

  const lanceGroup = new THREE.Group();
  lanceGroup.visible = false;

  const coreMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD, uTime, uCharge, uLevel, uAlpha: uCoreAlpha },
    vertexShader: LANCE_CORE_VS,
    fragmentShader: LANCE_CORE_FS,
    transparent: true,
    side: THREE.DoubleSide,
  });
  const coreMesh = new THREE.Mesh(buildSolarLanceGeo(), coreMat);
  coreMesh.frustumCulled = false;

  const mantleMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD, uTime, uLevel, uCharge, uAlpha: uCoreAlpha, uDepthTex: uDepth, uHasDepth, uNear, uFar, uRes },
    vertexShader: MANTLE_VS,
    fragmentShader: MANTLE_FS,
    side: THREE.DoubleSide,
    ...PREMUL,
  });
  const mantleMesh = new THREE.Mesh(buildFlameHelixRibbonsGeo(), mantleMat);
  mantleMesh.frustumCulled = false;

  lanceGroup.add(coreMesh, mantleMesh);
  object.add(lanceGroup);

  // ---- 2. Instanced Manhwa Solar Rune Sigils (Backing Pass + Additive Filigree Pass = 2 draws active, 0 idle)
  const sigilCap = MAX_SIGILS * 3;
  const sigCenter = new Float32Array(sigilCap * 4);
  const sigFwd = new Float32Array(sigilCap * 4);
  const sigState = new Float32Array(sigilCap * 4);
  const sigCenterAttr = new THREE.InstancedBufferAttribute(sigCenter, 4);
  const sigFwdAttr = new THREE.InstancedBufferAttribute(sigFwd, 4);
  const sigStateAttr = new THREE.InstancedBufferAttribute(sigState, 4);

  const sigilGeo = new THREE.InstancedBufferGeometry().copy(buildUnitQuadGeo());
  sigilGeo.setAttribute('iCenter', sigCenterAttr);
  sigilGeo.setAttribute('iFwd', sigFwdAttr);
  sigilGeo.setAttribute('iState', sigStateAttr);
  sigilGeo.instanceCount = 0;

  const sigilBackMat = new THREE.ShaderMaterial({
    uniforms: { uMainTex: { value: mainSigilTex }, uRingTex: { value: outerRingTex }, uTime, uPass: { value: 0.0 }, uFog, uFogD },
    vertexShader: SIGIL_VS,
    fragmentShader: SIGIL_FS,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const sigilBackMesh = new THREE.Mesh(sigilGeo, sigilBackMat);
  sigilBackMesh.visible = false;
  sigilBackMesh.frustumCulled = false;
  sigilBackMesh.renderOrder = 3;

  const sigilAddMat = new THREE.ShaderMaterial({
    uniforms: { uMainTex: { value: mainSigilTex }, uRingTex: { value: outerRingTex }, uTime, uPass: { value: 1.0 }, uFog, uFogD },
    vertexShader: SIGIL_VS,
    fragmentShader: SIGIL_FS,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sigilAddMesh = new THREE.Mesh(sigilGeo, sigilAddMat);
  sigilAddMesh.visible = false;
  sigilAddMesh.frustumCulled = false;
  sigilAddMesh.renderOrder = 4;
  object.add(sigilBackMesh, sigilAddMesh);

  // ---- 3. Volcanic Eruption Instanced Layers (1 draw each active, 0 idle)
  const crackGeo = new THREE.InstancedBufferGeometry().copy(buildGroundQuadGeo());
  const crPos = new Float32Array(MAX_VENTS * 4);
  const crRot = new Float32Array(MAX_VENTS * 4);
  const crState = new Float32Array(MAX_VENTS * 4);
  const crPosAttr = new THREE.InstancedBufferAttribute(crPos, 4);
  const crRotAttr = new THREE.InstancedBufferAttribute(crRot, 4);
  const crStateAttr = new THREE.InstancedBufferAttribute(crState, 4);
  crackGeo.setAttribute('iPos', crPosAttr);
  crackGeo.setAttribute('iRot', crRotAttr);
  crackGeo.setAttribute('iState', crStateAttr);
  crackGeo.instanceCount = 0;

  const crackMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD, uTime },
    vertexShader: CRACK_VS,
    fragmentShader: CRACK_FS,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    ...PREMUL,
  });
  const crackMesh = new THREE.Mesh(crackGeo, crackMat);
  crackMesh.visible = false;
  crackMesh.frustumCulled = false;
  object.add(crackMesh);

  const plumeGeo = new THREE.InstancedBufferGeometry().copy(buildVolcanicPlumeGeo());
  const plPos = new Float32Array(MAX_VENTS * 4);
  const plState = new Float32Array(MAX_VENTS * 4);
  const plPosAttr = new THREE.InstancedBufferAttribute(plPos, 4);
  const plStateAttr = new THREE.InstancedBufferAttribute(plState, 4);
  plumeGeo.setAttribute('iPos', plPosAttr);
  plumeGeo.setAttribute('iState', plStateAttr);
  plumeGeo.instanceCount = 0;

  const plumeMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD, uSunDir: uSun, uTime, uDepthTex: uDepth, uHasDepth, uNear, uFar, uRes },
    vertexShader: PLUME_VS,
    fragmentShader: PLUME_FS,
    side: THREE.DoubleSide,
    ...PREMUL,
  });
  const plumeMesh = new THREE.Mesh(plumeGeo, plumeMat);
  plumeMesh.visible = false;
  plumeMesh.frustumCulled = false;
  object.add(plumeMesh);

  const pyroGeo = new THREE.InstancedBufferGeometry().copy(buildUnitQuadGeo());
  const pyPos = new Float32Array(MAX_PYRO * 4);
  const pyMeta = new Float32Array(MAX_PYRO * 4);
  const pyPosAttr = new THREE.InstancedBufferAttribute(pyPos, 4);
  const pyMetaAttr = new THREE.InstancedBufferAttribute(pyMeta, 4);
  pyroGeo.setAttribute('iPos', pyPosAttr);
  pyroGeo.setAttribute('iMeta', pyMetaAttr);
  pyroGeo.instanceCount = 0;

  const pyroUniforms = { uFog, uFogD, uSunDir: uSun, uHasDepth, uNear, uFar, uRes, uDepthTex: uDepth };
  pyro3d.bind(pyroUniforms);
  const pyroMat = new THREE.ShaderMaterial({
    uniforms: pyroUniforms,
    vertexShader: PYRO3D_BILLOW_VS,
    fragmentShader: PYRO3D_BILLOW_FS,
    ...PREMUL,
  });
  const pyroMesh = new THREE.Mesh(pyroGeo, pyroMat);
  pyroMesh.visible = false;
  pyroMesh.frustumCulled = false;
  object.add(pyroMesh);

  const dropGeo = new THREE.InstancedBufferGeometry().copy(buildVolcanicShardGeo());
  const drPos = new Float32Array(MAX_DROPS * 4);
  const drVel = new Float32Array(MAX_DROPS * 4);
  const drPosAttr = new THREE.InstancedBufferAttribute(drPos, 4);
  const drVelAttr = new THREE.InstancedBufferAttribute(drVel, 4);
  dropGeo.setAttribute('iPos', drPosAttr);
  dropGeo.setAttribute('iVel', drVelAttr);
  dropGeo.instanceCount = 0;

  const dropMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD },
    vertexShader: DROP_VS,
    fragmentShader: DROP_FS,
    ...PREMUL,
  });
  const dropMesh = new THREE.Mesh(dropGeo, dropMat);
  dropMesh.visible = false;
  dropMesh.frustumCulled = false;
  object.add(dropMesh);

  // ---- Active Simulation State ----
  let heldLance = null;
  let flyingLance = null;
  const sigilFades = []; // transient flaring sigils (gate launch snap + ground eruption seal)
  const vents = [];
  const pyros = [];
  const drops = [];

  // Reusable temporaries
  const vHand = new THREE.Vector3();
  const vFeet = new THREE.Vector3();
  const vGate = new THREE.Vector3();
  const vGateDir = new THREE.Vector3();
  const vRight = new THREE.Vector3();
  const vUp2 = new THREE.Vector3();
  const vAim = new THREE.Vector3();
  const vTip = new THREE.Vector3();
  const vTmp = new THREE.Vector3();
  const vNorm = new THREE.Vector3();
  const vUp = new THREE.Vector3(0, 1, 0);
  const qTmp = new THREE.Quaternion();
  const warmCam = new THREE.PerspectiveCamera(48, 1, 0.15, 200);
  warmCam.updateMatrixWorld();

  function resolveVec(src, out) {
    if (Array.isArray(src)) return out.set(src[0], src[1], src[2]);
    return out.copy(src);
  }

  function resolveHand(getHand, which, posArr, out) {
    if (typeof getHand === 'function') {
      const h = getHand(which, out);
      if (h) {
        if (Array.isArray(h)) out.set(h[0], h[1], h[2]);
        else out.copy(h);
        return out;
      }
    }
    return out.set(posArr[0], posArr[1], posArr[2]);
  }

  function aimVector(from, targetVec, yaw, out) {
    if (targetVec) {
      out.subVectors(targetVec, from);
      if (out.lengthSq() > 1e-6) return out.normalize();
    }
    return out.set(Math.sin(yaw), -0.055, Math.cos(yaw)).normalize();
  }

  function surfaceQuat(x, z, yaw, out) {
    const e = 0.35;
    const hx = heightAt(x + e, z) - heightAt(x - e, z);
    const hz = heightAt(x, z + e) - heightAt(x, z - e);
    vNorm.set(-hx, 2 * e, -hz).normalize();
    out.setFromUnitVectors(vUp, vNorm);
    qTmp.setFromAxisAngle(vUp, yaw);
    return out.multiply(qTmp);
  }

  function orientLance(posVec, dirVec, level, size, chargeU, alpha) {
    const tier = FIRE_SPEAR_TIERS.lance[level] || FIRE_SPEAR_TIERS.lance[3];
    const L = tier.length * size;
    const R = tier.radius * size;
    lanceGroup.visible = true;
    lanceGroup.position.copy(posVec);
    qTmp.setFromUnitVectors(vTmp.set(0, 0, 1), dirVec);
    lanceGroup.quaternion.copy(qTmp);
    // Mesh local Z spans [-0.66..+0.58] (1.24 m), shaft cross-section radius ~0.095
    lanceGroup.scale.set(R / 0.095, R / 0.095, L / 1.24);
    uCharge.value = chargeU;
    uLevel.value = level;
    uCoreAlpha.value = alpha;
  }

  function endFlyRibbons() {
    if (!ribbons || !flyingLance) return;
    if (flyingLance.rFire) { ribbons.end(flyingLance.rFire); flyingLance.rFire = 0; }
    if (flyingLance.rSmoke) { ribbons.end(flyingLance.rSmoke); flyingLance.rSmoke = 0; }
  }

  function dropLance() {
    if (!heldLance) return;
    heldLance = null;
    if (!flyingLance) lanceGroup.visible = false;
  }

  function pushSigilFade({ pos, fwd, r0, r1, dur, flare = 1.0, spin = 0 }) {
    if (sigilFades.length >= 6) sigilFades.shift();
    sigilFades.push({
      pos: pos.clone(),
      fwd: fwd.clone().normalize(),
      r0,
      r1,
      t: 0,
      dur,
      flare,
      spin,
    });
  }

  // ---- 1. Held Solar Fire Lance (`lance`, `aimLance`, `releaseLance`) ----
  function lance({
    pos = [0, 1.32, 0],
    target = null,
    yaw = 0,
    getHand = null,
    feet = null,
    size = 1,
    hold = true,
    fullCharge = 1.25,
    throwHit = 0.11,
  } = {}) {
    dropLance();
    if (flyingLance) { endFlyRibbons(); flyingLance = null; }

    const fPos = feet ? resolveVec(feet, new THREE.Vector3()) : new THREE.Vector3(pos[0], heightAt(pos[0], pos[2]), pos[2]);
    const tVec = target ? new THREE.Vector3(target[0], target[1], target[2]) : null;
    const handPos = resolveHand(getHand, 'R', pos, new THREE.Vector3());
    const dir0 = aimVector(handPos, tVec, yaw, new THREE.Vector3());

    heldLance = {
      t: 0,
      holding: !!hold,
      releasing: false,
      throwT: 0,
      fullCharge,
      throwHit,
      level: 0,
      yaw,
      size,
      feet,
      feetFallback: fPos,
      posFallback: pos,
      getHand,
      hasTarget: !!tVec,
      targetVec: tVec ? tVec.clone() : new THREE.Vector3(),
      gatePos: new THREE.Vector3(),
      gateDir: dir0.clone(),
      gateR: FIRE_SPEAR_TIERS.lance[0].gateR * size,
    };
    stepHeldLance(0);
    onCast?.(arrOf(handPos), arrOf(dir0), { kind: 'charge', level: 0, fullCharge });
  }

  function aimLance(yaw, target = null) {
    if (!heldLance || !heldLance.holding) return;
    heldLance.yaw = yaw;
    if (target) {
      if (Array.isArray(target)) heldLance.targetVec.set(target[0], target[1], target[2]);
      else heldLance.targetVec.copy(target);
      heldLance.hasTarget = true;
    } else {
      heldLance.hasTarget = false;
    }
  }

  function releaseLance({ throwHit = 0.11, yaw, target } = {}) {
    if (!heldLance) return -1;
    const h = heldLance;
    if (yaw !== undefined) h.yaw = yaw;
    if (target !== undefined) aimLance(h.yaw, target);
    if (h.releasing) return h.level;
    h.holding = false;
    h.releasing = true;
    h.throwT = 0;
    h.throwHit = throwHit;
    const handPos = resolveHand(h.getHand, 'R', h.posFallback, vHand);
    onCast?.(arrOf(handPos), arrOf(h.gateDir), { kind: 'lanceThrow', level: h.level, leaves: throwHit });
    return h.level;
  }

  function stepHeldLance(dt) {
    if (!heldLance) return;
    const h = heldLance;
    const k = h.size;
    h.t += dt;
    if (h.releasing) h.throwT += dt;

    const feetVec = h.feet ? resolveVec(h.feet, vFeet) : vFeet.copy(h.feetFallback);
    const handPos = resolveHand(h.getHand, 'R', h.posFallback, vHand);

    if (!h.releasing) {
      let lv = 0;
      for (const g of FIRE_SPEAR_TIERS.chargeGrows) if (h.t >= g) lv++;
      if (lv > h.level) {
        h.level = lv;
        onChargeStep?.(arrOf(handPos), lv);
      }
    }

    // Place Solar Rune Gate cleanly beside her right shoulder & slightly ahead (never blocking Vivi!)
    const sn = Math.sin(h.yaw), cs = Math.cos(h.yaw);
    // In this game heading = yaw where forward = (sin, 0, cos), right = (-cos, 0, sin)
    const rx = -cs, rz = sn;
    vGate.set(
      feetVec.x + (sn * GATE_CFG.ahead + rx * GATE_CFG.right) * k,
      feetVec.y + GATE_CFG.up * k,
      feetVec.z + (cs * GATE_CFG.ahead + rz * GATE_CFG.right) * k,
    );
    const aimTarget = h.hasTarget ? h.targetVec : null;
    aimVector(vGate, aimTarget, h.yaw, vGateDir);
    h.gatePos.copy(vGate);
    h.gateDir.copy(vGateDir);

    const tier = FIRE_SPEAR_TIERS.lance[h.level] || FIRE_SPEAR_TIERS.lance[3];
    const closeU = h.releasing ? 1.0 : clamp(h.t / Math.max(0.05, h.fullCharge), 0, 1);
    h.gateR = tier.gateR * k;

    // Frame the sculpted lance cleanly floating through the right-shoulder Solar Sigil (100% clear of Vivi!)
    const throwU = h.releasing ? clamp(h.throwT / Math.max(0.02, h.throwHit), 0, 1) : 0;
    vAim.copy(vGateDir);
    vAim.y += CHARGE_TILT * (1 - throwU);
    vAim.normalize();
    // Anchor at the Solar Sigil center pulled slightly back while charging, lunging forward on throw
    vTip.copy(vGate).addScaledVector(vAim, lerp(-0.14, 0.42, throwU) * tier.length * CHARGE_GRIP * k);
    orientLance(vTip, vAim, h.level, k, closeU, smoothstep(0.0, 0.08, h.t));

    if (h.releasing && h.throwT >= h.throwHit) {
      const from = h.gatePos.clone();
      const dir = h.gateDir.clone().normalize();
      const launchTarget = h.hasTarget ? h.targetVec.clone() : null;
      const targetDist = launchTarget ? from.distanceTo(launchTarget) : 8.5 * k;
      const lvl = h.level;
      const stopAt = Math.min(tier.range * k, targetDist + PASS_PAST * k);

      // Quick crisp 0.22 s launch-flash sigil dissolve (never lingers over impact!)
      pushSigilFade({ pos: h.gatePos, fwd: dir, r0: h.gateR, r1: h.gateR * 1.24, dur: 0.22, flare: 1.75, spin: uTime.value * 1.4 });
      heldLance = null;

      let rFire = 0, rSmoke = 0;
      if (ribbons) {
        rSmoke = ribbons.begin({ palette: 'fireSmoke', width: tier.ribbonW * 1.85 * k, life: 0.44, expand: 2.0, minStep: 0.14 });
        rFire  = ribbons.begin({ palette: 'fire', width: tier.ribbonW * k, life: 0.26, minStep: 0.12 });
        const fArr = arrOf(from);
        ribbons.push(rSmoke, fArr);
        ribbons.push(rFire, fArr);
      }

      const estLeft = (stopAt - 0.01) / (tier.speed * k);
      onFly?.(arrOf(from), arrOf(dir), { kind: 'lance', level: lvl, heavy: tier.heavy, launching: true, left: estLeft });

      flyingLance = {
        level: lvl,
        tier,
        pos: from,
        dir,
        target: launchTarget,
        targetDist,
        far: 0.01,
        stopAt,
        size: k,
        rFire,
        rSmoke,
        flyTimer: 0,
        done: new Set(),
        detonated: false,
      };
      orientLance(flyingLance.pos, flyingLance.dir, lvl, k, 1.0, 1.0);
    }
  }

  function triggerFinalLanceDetonation(s, posArr) {
    if (s.detonated) return;
    s.detonated = true;
    const [ix, iy, iz] = posArr;
    const gy = heightAt(ix, iz);
    // Burst a brief molten ground-seal ring + 3D Pyro smoke billows right out of the lance impact!
    pushSigilFade({
      pos: new THREE.Vector3(ix, gy + 0.08, iz),
      fwd: new THREE.Vector3(0, 1, 0),
      r0: (0.95 + 0.32 * s.level) * s.size,
      r1: (2.35 + 0.55 * s.level) * s.size,
      dur: 0.48,
      flare: 1.5,
      spin: rand() * TAU,
    });
    const puffN = 4 + s.level * 2;
    for (let i = 0; i < puffN; i++) {
      const a = (i / puffN) * TAU + (rand() - 0.5) * 0.4;
      const r0 = (0.75 + 0.25 * rand()) * (0.85 + 0.16 * s.level) * s.size;
      spawnPyroPuff(
        [ix + Math.cos(a) * 0.55, gy + 0.5 + rand() * 0.9, iz + Math.sin(a) * 0.55],
        [Math.cos(a) * (1.8 + rand() * 2.2), 2.2 + rand() * 2.6, Math.sin(a) * (1.8 + rand() * 2.2)],
        r0,
        r0 * (2.1 + rand() * 0.6),
        1.15 + rand() * 0.55,
        1.12,
      );
    }
    const dropN = 6 + s.level * 4;
    for (let i = 0; i < dropN; i++) {
      const a = rand() * TAU;
      const hSp = 2.0 + rand() * 4.8;
      const vSp = 5.2 + rand() * 6.4;
      spawnLavaDrop(ix, Math.max(iy, gy + 0.35), iz, Math.cos(a) * hSp, vSp, Math.sin(a) * hSp, 0.55 + rand() * 0.65, 0.72 + rand() * 0.55);
    }
    onLanceImpact?.([ix, iy, iz], {
      level: s.level,
      heavy: s.tier.heavy,
      scale: 0.82 + 0.14 * s.level,
      pierceHit: false,
    });
  }

  function stepFlyingLance(dt) {
    if (!flyingLance) return;
    const s = flyingLance;
    const k = s.size;
    const stepLen = s.tier.speed * k * dt;
    let left = stepLen;
    let over = false;
    const dummies = getDummies() || [];

    while (left > 1e-4) {
      const ds = Math.min(left, 0.32 * k);
      left -= ds;
      s.pos.addScaledVector(s.dir, ds);
      s.far += ds;

      for (const d of dummies) {
        if (!d || !d.pos || s.done.has(d)) continue;
        const dist = Math.hypot(d.pos.x - s.pos.x, d.pos.z - s.pos.z);
        const r = (d.radius || 0.45) + s.tier.hitRadius * k;
        if (dist <= r && s.pos.y >= d.pos.y - 0.35 * k && s.pos.y <= d.pos.y + (d.height || 1.85) + 0.65 * k) {
          s.done.add(d);
          if (typeof d.hit === 'function') d.hit(arrOf(s.pos), s.tier.hitPower);
          const hitPos = [d.pos.x, Math.min(s.pos.y, d.pos.y + (d.height || 1.85) * 0.72), d.pos.z];
          if (!s.detonated) {
            // GUARANTEED full Solar Lance detonation right on the primary target hit!
            triggerFinalLanceDetonation(s, hitPos);
            // Let the lance visibly pierce a short distance past the explosion
            s.stopAt = Math.min(s.stopAt, s.far + 1.35 * k);
          } else {
            onLanceImpact?.(hitPos, {
              level: s.level, heavy: false, scale: 0.56 + 0.08 * s.level, pierceHit: true,
            });
          }
        }
      }

      if (!s.detonated && s.target && s.far >= s.targetDist - 0.30 * k) {
        triggerFinalLanceDetonation(s, arrOf(s.pos));
      }

      const gy = heightAt(s.pos.x, s.pos.z);
      if (s.pos.y <= gy + 0.14 * k) {
        s.pos.y = gy + 0.14 * k;
        triggerFinalLanceDetonation(s, arrOf(s.pos));
        over = true;
        break;
      }

      if (s.far >= s.stopAt) {
        triggerFinalLanceDetonation(s, arrOf(s.pos));
        over = true;
        break;
      }
    }

    if (ribbons) {
      const pArr = arrOf(s.pos);
      if (s.rSmoke) ribbons.push(s.rSmoke, pArr);
      if (s.rFire) ribbons.push(s.rFire, pArr);
    }

    s.flyTimer += dt;
    if (!over && s.flyTimer >= 0.09) {
      s.flyTimer = 0;
      const remTime = Math.max(0, (s.stopAt - s.far) / Math.max(1, s.tier.speed * k));
      onFly?.(arrOf(s.pos), arrOf(s.dir), { kind: 'lance', level: s.level, heavy: s.tier.heavy, launching: false, left: remTime });
    }

    if (over) {
      endFlyRibbons();
      flyingLance = null;
      if (!heldLance) lanceGroup.visible = false;
    } else {
      orientLance(s.pos, s.dir, s.level, k, 1.0, 1.0);
    }
  }

  // ---- 2. Volcanic Eruption from Swipe-Up (`eruptFromHeld`, `erupt`) ----
  function spawnPyroPuff(pos, vel, r0, r1, life, heatBoost = 1.0) {
    if (pyros.length >= MAX_PYRO) pyros.shift();
    pyros.push({
      x: pos[0], y: pos[1], z: pos[2],
      vx: vel[0], vy: vel[1], vz: vel[2],
      r0, r1, age: 0, life,
      clip: Math.floor(rand() * 3),
      spin: (rand() - 0.5) * TAU,
      spinRate: (rand() - 0.5) * 0.9,
      heatBoost,
    });
  }

  function spawnLavaDrop(x, y, z, vx, vy, vz, scale, life) {
    if (drops.length >= MAX_DROPS) drops.shift();
    drops.push({ x, y, z, vx, vy, vz, scale, age: 0, life });
  }

  function erupt({
    centre = [0, 0, -4.5],
    yaw = 0,
    level = 3,
    size = 1,
    telegraph = 0.24,
  } = {}) {
    const lv = clamp(level | 0, 0, 3);
    const cfg = FIRE_SPEAR_TIERS.erupt[lv];
    const cx = centre[0], cz = centre[2];
    const k = size;
    const count = cfg.vents;

    const specs = [{ x: cx, z: cz, delay: 0, isCenter: true, scale: cfg.centerScale * k }];
    const outerN = count - 1;
    const baseAng = yaw + 0.42;
    for (let i = 0; i < outerN; i++) {
      const a = baseAng + (i / outerN) * TAU + (rand() - 0.5) * 0.24;
      const dist = cfg.zoneR * (0.76 + rand() * 0.26) * k;
      specs.push({
        x: cx + Math.sin(a) * dist,
        z: cz + Math.cos(a) * dist,
        delay: (i + 1) * cfg.stagger,
        isCenter: false,
        scale: (0.76 + rand() * 0.18) * k,
      });
    }

    const cgy = heightAt(cx, cz);
    // Stamp a dramatic glowing Solar Ignition Seal flat on the ground during the 0.24s telegraph!
    pushSigilFade({
      pos: new THREE.Vector3(cx, cgy + 0.07, cz),
      fwd: new THREE.Vector3(0, 1, 0),
      r0: (1.55 + lv * 0.55) * k,
      r1: (2.45 + lv * 0.85) * k,
      dur: telegraph + 0.34,
      flare: 1.65,
      spin: yaw,
    });

    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      if (vents.length >= MAX_VENTS) vents.shift();
      const gy = heightAt(sp.x, sp.z);
      vents.push({
        x: sp.x,
        y: gy,
        z: sp.z,
        t: -sp.delay,
        telegraph,
        eruptDur: sp.isCenter ? 1.50 : 1.30,
        coolDur: sp.isCenter ? 1.80 : 1.45,
        radius: cfg.ventR * sp.scale,
        height: cfg.height * sp.scale,
        level: lv,
        isCenter: sp.isCenter,
        index: i,
        count,
        seed: rand(),
        quat: surfaceQuat(sp.x, sp.z, rand() * TAU, new THREE.Quaternion()),
        erupted: false,
        smokeSpawned: 0,
      });
    }

    onEruptBegin?.([cx, cgy, cz], lv);
    return lv;
  }

  function eruptFromHeld({ centre, yaw } = {}) {
    const h = heldLance;
    const lv = h ? h.level : 3;
    const useYaw = yaw !== undefined ? yaw : (h ? h.yaw : 0);
    const size = h ? h.size : 1;
    dropLance();
    // Do NOT leave a giant gate hanging over Vivi's face when flicking into Eruption!
    return erupt({ centre, yaw: useYaw, level: lv, size, telegraph: 0.24 });
  }

  function triggerVentBurst(v) {
    const dummies = getDummies() || [];
    for (const d of dummies) {
      if (!d || !d.pos || typeof d.hit !== 'function') continue;
      const dist = Math.hypot(d.pos.x - v.x, d.pos.z - v.z);
      if (dist <= v.radius * 1.45 + (d.radius || 0.45)) {
        d.hit([v.x, v.y, v.z], v.isCenter ? 1.55 : 0.90);
      }
    }

    // Surging 6-way lit 3D-simulated Houdini Pyro smoke clouds erupting out of every vent
    const puffN = v.isCenter ? (4 + v.level) : 3;
    for (let i = 0; i < puffN; i++) {
      const a = (i / puffN) * TAU + (rand() - 0.5) * 0.6;
      const rOff = v.radius * (0.18 + 0.42 * rand());
      const vy = (2.6 + rand() * 3.0) * (v.isCenter ? 1.18 : 0.95);
      const r0 = v.radius * (0.98 + 0.36 * rand());
      spawnPyroPuff(
        [v.x + Math.cos(a) * rOff, v.y + 0.55 + rand() * v.height * 0.30, v.z + Math.sin(a) * rOff],
        [Math.cos(a) * (1.2 + rand() * 1.5), vy, Math.sin(a) * (1.2 + rand() * 1.5)],
        r0,
        r0 * (2.15 + rand() * 0.65),
        1.45 + rand() * 0.70,
        v.isCenter ? 1.15 : 0.96,
      );
    }

    // Sculpted obsidian-magma volcanic ejecta shards arcing outward
    const dropN = v.isCenter ? (8 + v.level * 3) : 4;
    for (let i = 0; i < dropN; i++) {
      const a = rand() * TAU;
      const hSp = 1.8 + rand() * 4.6;
      const vSp = 6.2 + rand() * (v.isCenter ? 7.0 : 4.8);
      spawnLavaDrop(
        v.x + Math.cos(a) * 0.30,
        v.y + 0.25,
        v.z + Math.sin(a) * 0.30,
        Math.cos(a) * hSp,
        vSp,
        Math.sin(a) * hSp,
        0.58 + rand() * 0.72,
        0.75 + rand() * 0.60,
      );
    }

    onEruptVent?.([v.x, v.y, v.z], {
      level: v.level,
      isCenter: v.isCenter,
      index: v.index,
      count: v.count,
      radius: v.radius,
      height: v.height,
    });
  }

  function stepEruption(dt) {
    let crCount = 0;
    let plCount = 0;
    for (let i = vents.length - 1; i >= 0; i--) {
      const v = vents[i];
      v.t += dt;
      if (v.t < 0) continue;

      const totalDur = v.telegraph + v.eruptDur + v.coolDur;
      if (v.t >= totalDur) {
        vents.splice(i, 1);
        continue;
      }

      if (!v.erupted && v.t >= v.telegraph) {
        v.erupted = true;
        triggerVentBurst(v);
      }

      if (v.erupted && v.smokeSpawned < 2 && v.t >= v.telegraph + (v.smokeSpawned + 1) * 0.28) {
        v.smokeSpawned++;
        const a = rand() * TAU;
        spawnPyroPuff(
          [v.x + Math.cos(a) * 0.38, v.y + v.height * 0.30, v.z + Math.sin(a) * 0.38],
          [Math.cos(a) * 1.15, 2.3 + rand() * 1.8, Math.sin(a) * 1.15],
          v.radius * 1.10,
          v.radius * 2.65,
          1.45 + rand() * 0.55,
          0.78,
        );
      }

      // Ground fractured basalt caldera disc
      const ci = crCount++;
      const c4 = ci * 4;
      const crackIn = smoothstep(0.0, 0.14, v.t);
      const crackOut = smoothstep(totalDur, totalDur - 0.85, v.t);
      const radMult = v.t < v.telegraph ? lerp(0.55, 1.0, v.t / v.telegraph) : 1.10;
      const heat = v.t < v.telegraph
        ? lerp(0.42, 1.0, v.t / v.telegraph)
        : 1.0 - smoothstep(v.telegraph + v.eruptDur * 0.4, totalDur - 0.2, v.t) * 0.86;
      crPos[c4] = v.x; crPos[c4 + 1] = v.y + 0.05; crPos[c4 + 2] = v.z; crPos[c4 + 3] = v.radius * 1.65 * radMult;
      crRot[c4] = v.quat.x; crRot[c4 + 1] = v.quat.y; crRot[c4 + 2] = v.quat.z; crRot[c4 + 3] = v.quat.w;
      crState[c4] = v.t / totalDur; crState[c4 + 1] = v.seed; crState[c4 + 2] = heat; crState[c4 + 3] = crackIn * crackOut;

      // Billowing volumetric magma plume ONLY on outer vents!
      // (Center vent is heroed by vatFx.fireBurst Houdini magma dome so NOTHING stabs through its crown!)
      if (!v.isCenter && v.erupted && v.t < v.telegraph + v.eruptDur * 0.88) {
        const erAge = (v.t - v.telegraph) / (v.eruptDur * 0.88);
        const ki = plCount++;
        const k4 = ki * 4;
        const rise = smoothstep(0.0, 0.18, erAge);
        const swellR = 0.85 + 0.35 * smoothstep(0.0, 0.45, erAge);
        const plAlpha = smoothstep(0.0, 0.08, erAge) * smoothstep(1.0, 0.52, erAge);
        plPos[k4] = v.x; plPos[k4 + 1] = v.y - 0.08; plPos[k4 + 2] = v.z; plPos[k4 + 3] = v.radius * 1.18 * swellR;
        plState[k4] = erAge; plState[k4 + 1] = v.height * 0.72 * rise; plState[k4 + 2] = v.seed; plState[k4 + 3] = plAlpha;
      }
    }

    crackGeo.instanceCount = crCount;
    crackMesh.visible = crCount > 0;
    if (crCount > 0) crPosAttr.needsUpdate = crRotAttr.needsUpdate = crStateAttr.needsUpdate = true;

    plumeGeo.instanceCount = plCount;
    plumeMesh.visible = plCount > 0;
    if (plCount > 0) plPosAttr.needsUpdate = plStateAttr.needsUpdate = true;

    // 2) Step 3D-Simulated Pyro Smoke Plumes (back-to-front sorted)
    for (let i = pyros.length - 1; i >= 0; i--) {
      const p = pyros[i];
      p.age += dt;
      if (p.age >= p.life) { pyros.splice(i, 1); continue; }
      const drag = Math.exp(-1.55 * dt);
      p.vx *= drag; p.vz *= drag;
      p.vy = p.vy * Math.exp(-0.95 * dt) + 0.65 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.spin += p.spinRate * dt;
    }
    const pCount = pyros.length;
    pyroGeo.instanceCount = pCount;
    pyroMesh.visible = pCount > 0;
    if (pCount > 0) {
      const cx = warmCam.position.x, cy = warmCam.position.y, cz = warmCam.position.z;
      for (let i = 0; i < pCount; i++) {
        const p = pyros[i];
        p._d2 = (p.x - cx) ** 2 + (p.y - cy) ** 2 + (p.z - cz) ** 2;
      }
      pyros.sort((a, b) => b._d2 - a._d2);
      for (let i = 0; i < pCount; i++) {
        const p = pyros[i], j = i * 4;
        const u = clamp(p.age / p.life, 0, 1);
        pyPos[j] = p.x; pyPos[j + 1] = p.y; pyPos[j + 2] = p.z; pyPos[j + 3] = lerp(p.r0, p.r1, Math.pow(u, 0.56));
        pyMeta[j] = u; pyMeta[j + 1] = p.clip; pyMeta[j + 2] = p.spin; pyMeta[j + 3] = p.heatBoost;
      }
      pyPosAttr.needsUpdate = pyMetaAttr.needsUpdate = true;
    }

    // 3) Step Ballistic Volcanic Obsidian-Magma Shards
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.age += dt;
      if (d.age >= d.life) { drops.splice(i, 1); continue; }
      d.vy -= 17.5 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      const gy = heightAt(d.x, d.z);
      if (d.y <= gy + 0.04) drops.splice(i, 1);
    }
    const dCount = drops.length;
    dropGeo.instanceCount = dCount;
    dropMesh.visible = dCount > 0;
    if (dCount > 0) {
      for (let i = 0; i < dCount; i++) {
        const d = drops[i], j = i * 4;
        const u = clamp(d.age / d.life, 0, 1);
        drPos[j] = d.x; drPos[j + 1] = d.y; drPos[j + 2] = d.z; drPos[j + 3] = d.scale * (1.0 - u * 0.42);
        drVel[j] = d.vx; drVel[j + 1] = d.vy; drVel[j + 2] = d.vz; drVel[j + 3] = smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.65, u);
      }
      drPosAttr.needsUpdate = drVelAttr.needsUpdate = true;
    }
  }

  function stepSigils(dt) {
    let idx = 0;
    const writeSigil = (pos, fwd, radius, alpha, pop, flare, spinMain, spinOuter) => {
      if (idx + 3 > sigilCap || alpha <= 0.004 || radius <= 0.01) return;
      const fx = fwd.x, fy = fwd.y, fz = fwd.z;
      // 0: Main 1024px Manhwa Solar Sigil
      let j = idx * 4;
      sigCenter[j] = pos.x; sigCenter[j + 1] = pos.y; sigCenter[j + 2] = pos.z; sigCenter[j + 3] = radius;
      sigFwd[j] = fx; sigFwd[j + 1] = fy; sigFwd[j + 2] = fz; sigFwd[j + 3] = spinMain;
      sigState[j] = alpha; sigState[j + 1] = pop; sigState[j + 2] = flare; sigState[j + 3] = 0.0;
      idx++;
      // 1: Counter-rotating segmented celestial outer ring (offset slightly forward along fwd)
      j = idx * 4;
      sigCenter[j] = pos.x + fx * 0.05; sigCenter[j + 1] = pos.y + fy * 0.05; sigCenter[j + 2] = pos.z + fz * 0.05; sigCenter[j + 3] = radius * 1.12;
      sigFwd[j] = fx; sigFwd[j + 1] = fy; sigFwd[j + 2] = fz; sigFwd[j + 3] = spinOuter;
      sigState[j] = alpha * 0.92; sigState[j + 1] = pop; sigState[j + 2] = flare; sigState[j + 3] = 1.0;
      idx++;
      // 2: Inner solar starburst emergence flare
      j = idx * 4;
      sigCenter[j] = pos.x + fx * 0.08; sigCenter[j + 1] = pos.y + fy * 0.08; sigCenter[j + 2] = pos.z + fz * 0.08; sigCenter[j + 3] = radius * 0.72;
      sigFwd[j] = fx; sigFwd[j + 1] = fy; sigFwd[j + 2] = fz; sigFwd[j + 3] = -spinMain * 0.7;
      sigState[j] = alpha; sigState[j + 1] = pop; sigState[j + 2] = flare; sigState[j + 3] = 2.0;
      idx++;
    };

    // A) Active Held Charge Gate + Lv.2–3 flanking orbital micro-sigils (framed beside Vivi!)
    if (heldLance) {
      const h = heldLance;
      const tIn = smoothstep(0.0, 0.14, h.t);
      const pop = lerp(0.58, 1.0, tIn) * (1.0 + 0.04 * Math.sin(uTime.value * 9.0));
      const flare = 0.45 + 0.35 * (h.level / 3.0) + (h.releasing ? 0.85 : 0.0);
      writeSigil(h.gatePos, h.gateDir, h.gateR, tIn, pop, flare, uTime.value * 0.85, -uTime.value * 1.25);

      // Lv.2–3 escalation: flanking royal solar halo satellites (left-upper & right-lower, clear of Vivi's face!)
      if (h.level >= 2) {
        const upRef = Math.abs(h.gateDir.y) < 0.94 ? vUp : vTmp.set(1, 0, 0);
        vRight.crossVectors(upRef, h.gateDir).normalize();
        vUp2.crossVectors(h.gateDir, vRight).normalize();
        const satN = h.level >= 3 ? 2 : 1;
        for (let s = 0; s < satN; s++) {
          const sign = s === 0 ? 1 : -1;
          const satPos = vTmp.copy(h.gatePos)
            .addScaledVector(vRight, sign * h.gateR * 0.92)
            .addScaledVector(vUp2, (s === 0 ? 0.56 : -0.34) * h.gateR)
            .addScaledVector(h.gateDir, -0.18 * h.size);
          writeSigil(satPos, h.gateDir, h.gateR * 0.44, tIn * 0.88, pop, flare * 0.9, -uTime.value * 1.35 * sign, uTime.value * 1.7 * sign);
        }
      }
    }

    // B) Transient flaring sigils (lance launch flash + ground ignition seal for Eruption)
    for (let i = sigilFades.length - 1; i >= 0; i--) {
      const f = sigilFades[i];
      f.t += dt;
      if (f.t >= f.dur) {
        sigilFades.splice(i, 1);
        continue;
      }
      const u = f.t / f.dur;
      const r = lerp(f.r0, f.r1, smoothstep(0.0, 0.72, u));
      const a = smoothstep(0.0, 0.14, u) * (1.0 - smoothstep(0.48, 1.0, u));
      writeSigil(f.pos, f.fwd, r, a, 1.0, f.flare * (1.0 - u * 0.5), f.spin + u * 1.4, -f.spin - u * 2.1);
    }

    sigilGeo.instanceCount = idx;
    const vis = idx > 0;
    sigilBackMesh.visible = vis;
    sigilAddMesh.visible = vis;
    if (vis) sigCenterAttr.needsUpdate = sigFwdAttr.needsUpdate = sigStateAttr.needsUpdate = true;
  }

  function update(dt, camera) {
    if (camera) warmCam.position.copy(camera.position);
    uTime.value += dt;

    stepHeldLance(dt);
    stepFlyingLance(dt);
    stepEruption(dt);
    stepSigils(dt);

    const active = isActive();
    object.visible = active;
  }

  function isActive() {
    return !!(
      heldLance ||
      flyingLance ||
      sigilFades.length ||
      vents.length ||
      pyros.length ||
      drops.length
    );
  }

  function clear() {
    endFlyRibbons();
    heldLance = null;
    flyingLance = null;
    sigilFades.length = 0;
    vents.length = 0;
    pyros.length = 0;
    drops.length = 0;
    lanceGroup.visible = false;
    sigilBackMesh.visible = false;
    sigilAddMesh.visible = false;
    crackMesh.visible = false;
    plumeMesh.visible = false;
    pyroMesh.visible = false;
    dropMesh.visible = false;
    sigilGeo.instanceCount = 0;
    crackGeo.instanceCount = 0;
    plumeGeo.instanceCount = 0;
    pyroGeo.instanceCount = 0;
    dropGeo.instanceCount = 0;
    object.visible = false;
  }

  function warm(renderer) {
    if (!renderer) return;
    const saved = [];
    const prep = (m, attrPos = null, attrB = null) => {
      saved.push({ m, visible: m.visible, ic: m.geometry?.instanceCount });
      m.visible = true;
      if (m.geometry && m.geometry.isInstancedBufferGeometry) {
        if (attrPos) { attrPos[0] = 0; attrPos[1] = -20; attrPos[2] = 0; attrPos[3] = 0.01; }
        if (attrB) { attrB[0] = 0; attrB[1] = 0.01; attrB[2] = 0; attrB[3] = 0.01; }
        m.geometry.instanceCount = 1;
      }
    };
    const wasVis = object.visible;
    const lgVis = lanceGroup.visible;
    object.visible = true;
    lanceGroup.visible = true;
    prep(coreMesh);
    prep(mantleMesh);
    prep(sigilBackMesh, sigCenter, sigState);
    prep(sigilAddMesh, sigCenter, sigState);
    prep(crackMesh, crPos, crState);
    prep(plumeMesh, plPos, plState);
    prep(pyroMesh, pyPos, pyMeta);
    prep(dropMesh, drPos, drVel);
    sigFwd[2] = 1;
    crRot[3] = 1;
    sigCenterAttr.needsUpdate = sigFwdAttr.needsUpdate = sigStateAttr.needsUpdate = true;
    crPosAttr.needsUpdate = crRotAttr.needsUpdate = crStateAttr.needsUpdate = true;
    plPosAttr.needsUpdate = plStateAttr.needsUpdate = true;
    pyPosAttr.needsUpdate = pyMetaAttr.needsUpdate = true;
    drPosAttr.needsUpdate = drVelAttr.needsUpdate = true;

    renderer.initTexture(mainSigilTex);
    renderer.initTexture(outerRingTex);
    renderer.compile(object, warmCam);
    pyro3d.warm(renderer);

    for (const entry of saved) {
      entry.m.visible = entry.visible;
      if (entry.m.geometry && entry.m.geometry.isInstancedBufferGeometry) {
        entry.m.geometry.instanceCount = entry.ic || 0;
      }
    }
    lanceGroup.visible = lgVis;
    object.visible = wasVis;
  }

  return {
    object,
    ready: pyro3d.ready,
    isReady: () => pyro3d.isReady(),
    isActive,
    get holdingLance() { return !!(heldLance && heldLance.holding); },
    get lanceLevel() { return heldLance ? heldLance.level : -1; },
    get eruptBusy() { return vents.length > 0; },
    lance,
    aimLance,
    releaseLance,
    dropLance,
    erupt,
    eruptFromHeld,
    update,
    setFog({ colour, density } = {}) {
      if (colour !== undefined) uFog.value.copy(colour.isColor ? colour : new THREE.Color(colour));
      if (density !== undefined) uFogD.value = density;
    },
    setDepth(tex, near = 0.15, far = 260, w = 800, h = 600) {
      uDepth.value = tex || null;
      uHasDepth.value = tex ? 1.0 : 0.0;
      uNear.value = near;
      uFar.value = far;
      uRes.value.set(w, h);
    },
    clear,
    warm,
  };
}
