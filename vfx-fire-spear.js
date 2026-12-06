/* ==========================================================================
   vfx-fire-spear.js  —  2D Painted Sakuga Spear-Throw & Solar Light Pillars
   (6 Dec 2026: "หยุดปรับโค้ด 3D ไว้ก่อน — มาออกแบบด้วยเทคนิคใหม่ (วาดภาพ/Flipbook 2D
    แบบอนิเมะจริงมาแปะแทนการสร้างเส้นด้วยโค้ด)" — HoYoverse / Ufotable 2D Painted
    Anime VFX workflow using 3 zero-halo RGBA WebP assets in `assets/vfx/`:
       1) 🔱 หอกไฟ (2D Painted Sakuga Crimson Spear-Throw):
          - Held charge: minimalist painted double-ring flame halo
            (`sakuga-charge-halo.webp`) framed beside Vivi's right shoulder +
            sculpted obsidian-crimson winged halberd-lance (ZERO busy runes,
            ZERO satellite circles, ZERO straight laser-sticks!).
          - On Throw & Pierce: hand-painted coral-crimson & white-rose
            spear-beam w/ electric cyan-magenta tail shimmer
            (`sakuga-spear-beam.webp`) on 3 crossed 3D longitudinal planes
            (0°/60°/120°, 6 tris total!) + 4-frame 2×2 hand-painted anime
            Sonic-Ring & Flame-Crown Flipbook (`sakuga-impact-2x2.webp`,
            2 tris per collar!) at launch & target pierce. ZERO stiff speed-
            needles, ZERO blocky explosions, ZERO dark smoke!
       2) ☀️ เสาแสง (Solar Light Pillars, swipe up Lv.0–3: 1 / 3 / 5 / 7 pillars):
          crisp ground Manhwa Solar Sigils -> pure monumental vertical Solar Light
          Pillars shooting straight skyward with rising halo rings & golden motes.)

   One job: render and simulate Fire's held-charge & swipe-up pair with 0 draws
   and 0 triangles when idle and 0 shader recompilations in play.
   ========================================================================== */
import * as THREE from 'three';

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
    { length: 2.15, radius: 0.046, speed: 42, range: 18, hitRadius: 0.62, hitPower: 0.85, gateR: 0.58, beamR: 0.92, collarR: 1.25, heavy: false },
    { length: 2.45, radius: 0.052, speed: 46, range: 22, hitRadius: 0.76, hitPower: 1.10, gateR: 0.68, beamR: 1.10, collarR: 1.48, heavy: false },
    { length: 2.75, radius: 0.058, speed: 50, range: 26, hitRadius: 0.90, hitPower: 1.40, gateR: 0.78, beamR: 1.28, collarR: 1.72, heavy: true  },
    { length: 3.05, radius: 0.064, speed: 54, range: 30, hitRadius: 1.06, hitPower: 1.75, gateR: 0.88, beamR: 1.46, collarR: 1.96, heavy: true  },
  ],
  erupt: [
    { vents: 1, zoneR: 0.0, ventR: 0.56, height: 10.5, centerScale: 1.00, stagger: 0.000 },
    { vents: 3, zoneR: 2.8, ventR: 0.48, height: 11.5, centerScale: 1.15, stagger: 0.095 },
    { vents: 5, zoneR: 3.9, ventR: 0.45, height: 12.5, centerScale: 1.24, stagger: 0.075 },
    { vents: 7, zoneR: 5.0, ventR: 0.42, height: 13.8, centerScale: 1.35, stagger: 0.062 },
  ],
};

// Framed cleanly beside Vivi's right shoulder (never covers her body or face)
const CHARGE_TILT = 0.14;
const CHARGE_GRIP = 0.36;
const GATE_CFG = { ahead: 0.96, up: 1.48, right: 0.84 };
const MAX_SIGILS = 20;
const MAX_HALOS = 6;
const MAX_PILLARS = 14;
const MAX_BEAMS = 8;
const MAX_COLLARS = 10;
const MAX_RINGS = 32;
const MAX_SPARKS = 100;
const PASS_PAST = 2.6;

let sharedSakugaPack = null;

function loadSakugaTextures() {
  if (sharedSakugaPack) return sharedSakugaPack;
  const loader = new THREE.TextureLoader();
  let loaded = 0;
  const prep = (tex) => {
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };
  const makeFallback = () => {
    const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat);
    t.needsUpdate = true;
    return t;
  };
  const loadOne = (url) => new Promise((resolve) => {
    loader.load(
      url,
      (tex) => { loaded++; resolve(prep(tex)); },
      undefined,
      () => { loaded++; resolve(makeFallback()); },
    );
  });

  const pack = {
    beamTex: makeFallback(),
    impactTex: makeFallback(),
    haloTex: makeFallback(),
    isReady: () => loaded >= 3,
    ready: null,
  };
  pack.ready = Promise.all([
    loadOne('./assets/vfx/sakuga-spear-beam.webp?v=1').then((t) => { pack.beamTex = t; }),
    loadOne('./assets/vfx/sakuga-impact-2x2.webp?v=1').then((t) => { pack.impactTex = t; }),
    loadOne('./assets/vfx/sakuga-charge-halo.webp?v=1').then((t) => { pack.haloTex = t; }),
  ]).then(() => pack);
  sharedSakugaPack = pack;
  return pack;
}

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
// Pure Solar Anime Ramp (for Solar Pillars & Sigils)
vec3 fsSolarRamp(float t) {
  vec3 ink    = vec3(0.14, 0.022, 0.024);
  vec3 crim   = vec3(0.82, 0.14, 0.032);
  vec3 amber  = vec3(1.24, 0.56, 0.085);
  vec3 gold   = vec3(1.52, 1.12, 0.44);
  vec3 core   = vec3(1.78, 1.66, 1.32);
  vec3 c = mix(ink, crim, smoothstep(0.04, 0.28, t));
  c = mix(c, amber, smoothstep(0.24, 0.56, t));
  c = mix(c, gold, smoothstep(0.52, 0.80, t));
  return mix(c, core, smoothstep(0.78, 0.98, t));
}
// Sakuga Supersonic Crimson-Coral Spear Ramp (matched 1-to-1 to her reference photo!)
// Deep wine-crimson ink -> blazing ruby-coral -> peach-gold -> blinding white-rose heart
vec3 fsSakugaRamp(float t) {
  vec3 ink   = vec3(0.20, 0.015, 0.032);
  vec3 ruby  = vec3(1.05, 0.085, 0.145);
  vec3 coral = vec3(1.44, 0.360, 0.210);
  vec3 peach = vec3(1.68, 0.960, 0.560);
  vec3 core  = vec3(1.92, 1.820, 1.680);
  vec3 c = mix(ink, ruby, smoothstep(0.04, 0.26, t));
  c = mix(c, coral, smoothstep(0.22, 0.52, t));
  c = mix(c, peach, smoothstep(0.48, 0.78, t));
  return mix(c, core, smoothstep(0.75, 0.96, t));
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

  const bg = ctx.createRadialGradient(C, C, R * 0.04, C, C, R * 0.98);
  bg.addColorStop(0.0,  'rgba(255, 232, 185, 0.30)');
  bg.addColorStop(0.32, 'rgba(255, 86, 48, 0.18)');
  bg.addColorStop(0.75, 'rgba(195, 22, 30, 0.15)');
  bg.addColorStop(0.95, 'rgba(115, 12, 18, 0.08)');
  bg.addColorStop(1.0,  'rgba(115, 12, 18, 0.0)');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.arc(C, C, R * 0.98, 0, TAU); ctx.fill();

  const glowStroke = (lw, col = '#fff8ec', blur = 10, blurCol = '#ff442c') => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = blurCol;
    ctx.shadowBlur = blur;
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
  };

  glowStroke(3.8, '#fff7e6', 12, '#ff4828');
  ctx.beginPath(); ctx.arc(C, C, R * 0.96, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(C, C, R * 0.925, 0, TAU); ctx.stroke();
  glowStroke(2.4, '#ffc88c', 8, '#ff3222');
  ctx.beginPath(); ctx.arc(C, C, R * 0.79, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(C, C, R * 0.76, 0, TAU); ctx.stroke();

  glowStroke(2.2, '#ffdab8', 6, '#ff4024');
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU;
    const major = i % 6 === 0;
    const r0 = R * 0.925;
    const r1 = R * (major ? 1.032 : 0.986);
    ctx.beginPath();
    ctx.moveTo(C + Math.cos(a) * r0, C + Math.sin(a) * r0);
    ctx.lineTo(C + Math.cos(a) * r1, C + Math.sin(a) * r1);
    ctx.stroke();
  }

  glowStroke(2.6, '#fff0d8', 7, '#ff4828');
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    const gx = C + Math.cos(a) * (R * 0.858);
    const gy = C + Math.sin(a) * (R * 0.858);
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(a + Math.PI * 0.5);
    drawSolarRune(ctx, 0, 0, R * 0.035, i * 5 + 1);
    ctx.restore();
  }

  glowStroke(3.0, '#ffcb8c', 10, '#ff3420');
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

  glowStroke(2.2, '#ffb878', 8, '#ff2e1c');
  ctx.beginPath(); ctx.arc(C, C, R * 0.53, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(C, C, R * 0.47, 0, TAU); ctx.stroke();

  const medDist = R * 0.62;
  const medR = R * 0.122;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU - Math.PI * 0.5;
    const mx = C + Math.cos(a) * medDist;
    const my = C + Math.sin(a) * medDist;
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(58, 10, 14, 0.82)';
    ctx.beginPath(); ctx.arc(mx, my, medR, 0, TAU); ctx.fill();
    ctx.restore();

    glowStroke(3.2, '#fff5e2', 10, '#ff4828');
    ctx.beginPath(); ctx.arc(mx, my, medR, 0, TAU); ctx.stroke();
    glowStroke(2.0, '#ffc284', 6, '#ff3420');
    ctx.beginPath(); ctx.arc(mx, my, medR * 0.82, 0, TAU); ctx.stroke();
    glowStroke(2.8, '#ffffff', 9, '#ff6a38');
    strokeStar(ctx, mx, my, medR * 0.74, medR * 0.24, 4, a);
    ctx.fillStyle = 'rgba(255, 110, 62, 0.28)';
    ctx.fill();
    ctx.stroke();
  }

  glowStroke(3.0, '#ffd296', 12, '#ff3e24');
  strokeStar(ctx, C, C, R * 0.72, R * 0.15, 8, Math.PI / 8);
  ctx.fillStyle = 'rgba(255, 68, 38, 0.16)';
  ctx.fill();
  ctx.stroke();

  glowStroke(4.6, '#ffffff', 16, '#ff6c36');
  strokeStar(ctx, C, C, R * 0.56, R * 0.15, 4, -Math.PI * 0.5);
  ctx.fillStyle = 'rgba(255, 152, 86, 0.26)';
  ctx.fill();
  ctx.stroke();

  glowStroke(3.0, '#fff7ec', 10, '#ff582c');
  strokeStar(ctx, C, C, R * 0.38, R * 0.12, 8, 0);
  ctx.stroke();

  const core = ctx.createRadialGradient(C, C, 0, C, C, R * 0.24);
  core.addColorStop(0.0, 'rgba(255, 255, 250, 0.96)');
  core.addColorStop(0.38, 'rgba(255, 174, 102, 0.56)');
  core.addColorStop(0.76, 'rgba(255, 58, 34, 0.18)');
  core.addColorStop(1.0, 'rgba(180, 18, 22, 0.0)');
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.fillStyle = core;
  ctx.beginPath(); ctx.arc(C, C, R * 0.24, 0, TAU); ctx.fill();
  ctx.restore();

  glowStroke(3.4, '#ffffff', 12, '#ff8644');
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
  ctx.shadowColor = '#ff4a28';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = '#fff2de';

  ctx.lineWidth = 2.6;
  const segs = 8;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * TAU + 0.08;
    const a1 = ((i + 1) / segs) * TAU - 0.08;
    ctx.beginPath(); ctx.arc(C, C, R * 0.96, a0, a1); ctx.stroke();
    const am = (i / segs) * TAU;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(C + Math.cos(am) * (R * 0.96), C + Math.sin(am) * (R * 0.96), 4.0, 0, TAU); ctx.fill();
  }

  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#ffb474';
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
// 2. Sculpted Sakuga Geometries (Matched 1-to-1 to her Reference Photo!)
// ============================================================================

/** Sculpted Anime-UE5 Obsidian-Crimson Winged Valkyrie Halberd-Lance (+Z tip = +0.58, tail = -0.66). */
function buildSolarLanceGeo(radSeg = 24) {
  const pos = [], nor = [], uv = [], part = [], idx = [];
  const pushVert = (x, y, z, nx, ny, nz, u, v, p) => {
    pos.push(x, y, z);
    const nl = Math.hypot(nx, ny, nz) || 1;
    nor.push(nx / nl, ny / nl, nz / nl);
    uv.push(u, v);
    part.push(p);
  };

  const prof = [
    [-0.66, 0.000, 0.00],
    [-0.56, 0.072, 0.05],
    [-0.44, 0.112, 0.08],
    [-0.36, 0.078, 0.04],
    [-0.10, 0.088, 0.05],
    [ 0.01, 0.135, 0.18],
    [ 0.06, 0.210, 0.34],
    [ 0.15, 0.178, 0.42],
    [ 0.28, 0.120, 0.44],
    [ 0.42, 0.056, 0.42],
    [ 0.52, 0.018, 0.36],
    [ 0.58, 0.000, 0.00],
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
      const c4 = Math.cos(a * 4.0);
      const flute = 1.0 + fluteAmt * (c4 * 0.72 + Math.pow(Math.max(0, c4), 3.0) * 0.38);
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

  const wSeg = 14;
  for (const side of [-1, 1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= wSeg; i++) {
      const t = i / wSeg;
      const span = lerp(0.10, 0.44, Math.pow(t, 0.82)) * side;
      const zMid = lerp(0.08, -0.19, Math.pow(t, 1.15)) + Math.sin(t * Math.PI) * 0.07;
      const chord = Math.sin(Math.pow(t, 0.65) * Math.PI) * 0.115 + (1 - t) * 0.025;
      const thick = Math.sin(t * Math.PI) * 0.028 + 0.004;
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

/** Sleek twin spiral crimson-gold ribbons coiling around the held/flying lance. */
function buildFlameHelixRibbonsGeo(lenSeg = 32) {
  const pos = [], nor = [], uv = [], idx = [];
  for (let h = 0; h < 2; h++) {
    const base = pos.length / 3;
    const phase = h * Math.PI;
    for (let i = 0; i <= lenSeg; i++) {
      const v = i / lenSeg;
      const z = lerp(-0.82, 0.54, v);
      const turns = lerp(-1.65, 0.95, v) * TAU + phase;
      const env = Math.sin(v * Math.PI);
      const rOrbit = (0.092 + 0.090 * Math.sin(v * Math.PI * 0.85)) * (0.50 + 0.50 * (1 - v * 0.45));
      const width = env * (0.042 + 0.026 * (1 - v));
      const cx = Math.cos(turns) * rOrbit;
      const cy = Math.sin(turns) * rOrbit;
      const tx = -Math.sin(turns), ty = Math.cos(turns);
      const ox = Math.cos(turns), oy = Math.sin(turns);
      const sx = ox * 0.72 + tx * 0.35;
      const sy = oy * 0.72 + ty * 0.35;
      pos.push(cx - sx * width, cy - sy * width, z);
      nor.push(-sy, sx, 0.18);
      uv.push(0.0, v);
      pos.push(cx + sx * width, cy + sy * width, z);
      nor.push(-sy, sx, 0.18);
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

/** Unit quad (-0.5..+0.5) for instanced Manhwa Solar Sigils, rings & starbursts. */
function buildUnitQuadGeo() {
  const pos = new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]);
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

/** Pure Open Vertical Solar Light Pillar Cylinder (`y = 0..1`, dual concentric shells). */
function buildSolarPillarGeo(radSeg = 28, hSeg = 24) {
  const pos = [], nor = [], uv = [], layer = [], idx = [];
  const cols = radSeg + 1;
  const shells = [
    { id: 0.0, rad: 1.00 },
    { id: 1.0, rad: 0.28 },
  ];
  for (const sh of shells) {
    const base = pos.length / 3;
    for (let r = 0; r <= hSeg; r++) {
      const v = r / hSeg;
      const rootFlare = 1.0 + (1.0 - smoothstep(0.0, 0.14, v)) * (sh.id < 0.5 ? 0.34 : 0.18);
      const topSwell = 1.0 + smoothstep(0.65, 1.0, v) * (sh.id < 0.5 ? 0.14 : 0.0);
      const rad = sh.rad * rootFlare * topSwell;
      for (let c = 0; c <= radSeg; c++) {
        const u = c / radSeg;
        const a = u * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        pos.push(ca * rad, v, sa * rad);
        nor.push(ca, 0.0, sa);
        uv.push(u, v);
        layer.push(sh.id);
      }
    }
    for (let r = 0; r < hSeg; r++) {
      for (let c = 0; c < radSeg; c++) {
        const a = base + r * cols + c, b = a + 1, d = a + cols, e = d + 1;
        idx.push(a, d, b, b, d, e);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aLayer', new THREE.Float32BufferAttribute(layer, 1));
  g.setIndex(idx);
  return g;
}

/**
 * 2D PAINTED SAKUGA SPEAR-BEAM ON 3 CROSSED LONGITUDINAL PLANES (6 tris total!)
 * Renders `sakuga-spear-beam.webp` (tail at u=0, razor spearhead tip at u=1,
 * white-rose core aligned to exact v=0.500!) on 3 intersecting quads at 0°/60°/120°
 * around the local +Z thrust axis (Z spans -0.24..+1.00) so the hand-painted 2D
 * artwork reads lush and 3D from every camera angle (portrait, landscape, diagonal).
 */
function buildSakugaCrossPlanesGeo() {
  const pos = [], nor = [], uv = [], idx = [];
  const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
  const zTail = -0.24;
  const zTip = 1.00;
  for (let k = 0; k < angles.length; k++) {
    const a = angles[k];
    const ca = Math.cos(a), sa = Math.sin(a);
    const nx = -sa, ny = ca; // plane normal orthogonal to quad span & Z axis
    const base = pos.length / 3;
    pos.push(
      -ca, -sa, zTail,
       ca,  sa, zTail,
       ca,  sa, zTip,
      -ca, -sa, zTip,
    );
    nor.push(nx, ny, 0, nx, ny, 0, nx, ny, 0, nx, ny, 0);
    // u: 0 = chromatic cyan-magenta tail, 1 = razor spearhead tip; v: 0.5 = exact white core!
    uv.push(0, 0, 0, 1, 1, 1, 1, 0);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Razor-thin anime needle speed-streak / diamond light-mote octahedron. */
function buildLightSparkGeo() {
  const g = new THREE.OctahedronGeometry(0.048, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setXYZ(i, p.getX(i) * 0.42, p.getY(i) * 2.6, p.getZ(i) * 0.42);
  }
  g.computeVertexNormals();
  return g;
}

// ============================================================================
// 3. Shaders (Sakuga Chromatic Spear-Beam + Jagged Mach Crown + Solar Pillars)
// ============================================================================

const LANCE_CORE_VS = /* glsl */`
attribute float aPart;
uniform float uTime, uCharge, uLevel;
varying vec3 vNorm, vView;
varying vec2 vUv;
varying float vPart, vDist;
${NOISE_GLSL}
void main() {
  vUv = uv;
  vPart = aPart;
  vec3 lp = position;
  float shimmer = (fsFbm(vec2(uv.x * 5.0 - uTime * 3.0, uv.y * 6.0 - uTime * 5.2)) - 0.5);
  lp.xy *= 1.0 + shimmer * 0.045 * (1.0 - aPart) * (0.4 + 0.6 * uCharge) * sin(uv.y * 3.14159);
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
varying vec3 vNorm, vView;
varying vec2 vUv;
varying float vPart, vDist;
${NOISE_GLSL}
void main() {
  float ndv = clamp(abs(dot(normalize(vNorm), normalize(vView))), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.0);
  float flow = fsFbm(vec2(vUv.x * 4.5 + vUv.y * 1.4 - uTime * 2.2, vUv.y * 6.5 - uTime * 5.4));
  float veins = smoothstep(0.58, 0.88, fsFbm(vec2(vUv.x * 8.0 + uTime * 0.9, vUv.y * 9.0 - uTime * 4.8)));

  vec3 col;
  if (vPart > 0.5) {
    float edgeMask = pow(1.0 - abs(vUv.x - 0.5) * 2.0, 1.8);
    float bladeRim = clamp(fres * 0.85 + smoothstep(0.45, 0.98, vUv.y) * 0.72 + (1.0 - edgeMask) * 0.55, 0.0, 1.0);
    vec3 darkObs = vec3(0.09, 0.018, 0.028);
    vec3 wingFire = fsSakugaRamp(clamp(0.32 + 0.60 * bladeRim + 0.14 * uCharge, 0.0, 1.0));
    col = mix(darkObs, wingFire, smoothstep(0.18, 0.76, bladeRim));
  } else {
    float ridge = pow(max(1e-4, abs(cos(vUv.x * 12.56637))), 3.4);
    float bladeZone = smoothstep(0.42, 0.62, vUv.y);
    float tipHot = smoothstep(0.68, 0.97, vUv.y);
    float spine = clamp(ridge * (0.45 + 0.55 * bladeZone) + veins * 0.42 + tipHot * 0.80 + fres * 0.50, 0.0, 1.0);
    vec3 obsidian = mix(vec3(0.15, 0.022, 0.032), vec3(0.66, 0.075, 0.095), flow * 0.65 + bladeZone * 0.35);
    vec3 magma = fsSakugaRamp(clamp(0.36 + 0.60 * spine + 0.10 * (uLevel / 3.0), 0.0, 1.0));
    col = mix(obsidian, magma, smoothstep(0.14, 0.68, spine));
    col += vec3(0.68, 0.42, 0.34) * tipHot * (0.55 + 0.45 * uCharge);
  }

  float endFade = smoothstep(0.0, 0.06, vUv.y) * (1.0 - smoothstep(0.95, 1.0, vUv.y));
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  col = mix(col, uFog, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(col, uAlpha * (0.92 + 0.08 * endFade));
}`;

const MANTLE_VS = /* glsl */`
uniform float uTime, uCharge;
varying vec2 vUv;
varying float vDist, vViewZ;
void main() {
  vUv = uv;
  float spin = uTime * (6.6 + 3.4 * uCharge) - uv.y * 2.2;
  float cs = cos(spin), sn = sin(spin);
  vec3 lp = position;
  float swell = 1.0 + 0.14 * sin(uv.y * 12.0 - uTime * 11.0) * sin(uv.y * 3.14159);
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
  float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
  float ends = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.76, 1.0, vUv.y));
  float streak = fsFbm(vec2(vUv.x * 3.2 + uTime * 1.8, vUv.y * 7.2 - uTime * 10.0));
  float erode = smoothstep(0.16, 0.70, across * 0.82 + streak * 0.56);
  float df = 1.0;
  if (uHasDepth > 0.5) {
    float rawD = texture2D(uDepthTex, gl_FragCoord.xy / max(uRes, vec2(1.0))).r;
    if (rawD < 0.9999) {
      float sd = linDepthM(rawD);
      df = clamp((sd - vViewZ) * 1.4, 0.0, 1.0);
    }
  }
  float a = clamp(erode * ends * df * uAlpha * (0.70 + 0.08 * uLevel), 0.0, 0.94);
  if (a <= 0.006) discard;
  float heat = clamp(across * 0.68 + streak * 0.28 + vUv.y * 0.28, 0.0, 1.0);
  vec3 col = fsSakugaRamp(heat);
  vec3 preCol = col * a;
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  preCol = mix(preCol, uFog * a, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(preCol, a);
}`;

// ---- Manhwa Solar Rune Sigils (Instanced)
const SIGIL_VS = /* glsl */`
attribute vec4 iCenter;
attribute vec4 iFwd;
attribute vec4 iState;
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

  if (uPass < 0.5) {
    if (vKind > 0.5) discard;
    vec4 t = texture2D(uMainTex, vUv);
    float discMask = 1.0 - smoothstep(0.84, 0.94, r);
    float a = clamp((discMask * 0.38 + t.a * 0.42) * vAlpha, 0.0, 0.70);
    if (a <= 0.008) discard;
    float radialCore = 1.0 - smoothstep(0.18, 0.92, r);
    vec3 backing = mix(vec3(0.06, 0.014, 0.018), vec3(0.28, 0.035, 0.025), radialCore);
    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.65), 0.0, 0.80);
    gl_FragColor = vec4(mix(backing, uFog, fg), a);
    return;
  }

  float atten = exp(-vDist * uFogD * 0.32);
  float pulse = 0.92 + 0.08 * sin(uTime * 8.0 + r * 7.5);
  float edgeFeather = 1.0 - smoothstep(0.92, 0.985, r);

  if (vKind > 1.5) {
    float ang = r > 1e-4 ? atan(p.y, p.x) : 0.0;
    float rays4 = pow(max(1e-4, abs(cos(ang * 2.0))), 18.0);
    float rays8 = pow(max(1e-4, abs(cos(ang * 4.0 + 0.39))), 22.0) * 0.46;
    float core = exp(-r * r * 18.0);
    float ringD = (r - 0.56) * 15.0;
    float ring = exp(-ringD * ringD) * 0.38;
    float rayMask = 1.0 - smoothstep(0.08, 0.92, r);
    float val = (core * 0.65 + (rays4 + rays8) * rayMask * 0.54 + ring) * edgeFeather * vAlpha * (0.34 + 0.56 * vFlare) * atten;
    if (val <= 0.006) discard;
    vec3 col = mix(vec3(1.18, 0.28, 0.14), vec3(1.72, 1.44, 0.92), clamp(core + rays4 * 0.65, 0.0, 1.0));
    gl_FragColor = vec4(col * val, clamp(val, 0.0, 1.0));
    return;
  }

  vec4 tex = vKind > 0.5 ? texture2D(uRingTex, vUv) : texture2D(uMainTex, vUv);
  if (tex.a <= 0.015) discard;
  float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
  vec3 tint = mix(vec3(1.18, 0.26, 0.12), vec3(1.64, 1.32, 0.78), smoothstep(0.32, 0.92, lum));
  float boost = (0.78 + 0.42 * vFlare) * pulse * edgeFeather * vAlpha * atten;
  vec3 col = tint * tex.a * boost;
  gl_FragColor = vec4(col, clamp(tex.a * vAlpha, 0.0, 1.0));
}`;

// ---- Pure Monumental Vertical Solar Light Pillars (Instanced, kept pristine!)
const PILLAR_VS = /* glsl */`
attribute float aLayer;
attribute vec4 iPos;
attribute vec4 iState;
uniform float uTime;
varying vec3 vNorm, vView;
varying vec2 vUv;
varying float vLayer, vAge, vSeed, vAlpha, vDist, vViewZ;
void main() {
  vUv = uv;
  vLayer = aLayer;
  vAge = iState.x;
  vSeed = iState.z;
  vAlpha = iState.w;
  if (vAlpha <= 0.003 || iPos.w <= 0.004 || iState.y <= 0.02) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 lp = position;
  float pulse = 1.0 + (1.0 - aLayer) * 0.045 * sin(uv.y * 10.0 - uTime * 14.0 + vSeed * 12.0);
  lp.x *= iPos.w * pulse;
  lp.z *= iPos.w * pulse;
  lp.y *= iState.y;
  vec3 wp = iPos.xyz + lp;
  vNorm = normalize(normal);
  vView = normalize(cameraPosition - wp);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const PILLAR_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD, uTime;
uniform sampler2D uDepthTex;
uniform float uHasDepth, uNear, uFar;
uniform vec2 uRes;
varying vec3 vNorm, vView;
varying vec2 vUv;
varying float vLayer, vAge, vSeed, vAlpha, vDist, vViewZ;
${NOISE_GLSL}
float linDepthP(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(1e-4, uFar + uNear - z * (uFar - uNear));
}
void main() {
  float ndv = clamp(abs(dot(normalize(vNorm), normalize(vView))), 0.0, 1.0);
  float footSoft = smoothstep(0.0, 0.035, vUv.y);
  float skySoft  = 1.0 - smoothstep(0.62, 1.0, vUv.y);

  float flutes = 0.5 + 0.5 * sin(vUv.x * 18.84955 + vUv.y * 2.5 - uTime * 3.6 + vSeed * 9.0);
  float silk = fsFbm(vec2(vUv.x * 4.0 + vSeed * 5.0, vUv.y * 4.5 - uTime * 7.8));

  float df = 1.0;
  if (uHasDepth > 0.5) {
    float rawD = texture2D(uDepthTex, gl_FragCoord.xy / max(uRes, vec2(1.0))).r;
    if (rawD < 0.9999) {
      float sd = linDepthP(rawD);
      df = clamp((sd - vViewZ) * 1.2, 0.0, 1.0);
    }
  }

  vec3 col;
  float a;
  if (vLayer > 0.5) {
    float coreProfile = pow(ndv, 1.55);
    a = clamp(coreProfile * footSoft * skySoft * df * vAlpha * 0.94, 0.0, 0.96);
    if (a <= 0.005) discard;
    col = mix(vec3(1.36, 0.78, 0.18), vec3(1.62, 1.46, 1.02), pow(ndv, 1.0));
  } else {
    float sheath = pow(ndv, 0.68) * (0.50 + 0.26 * flutes + 0.26 * silk);
    float edgeFade = smoothstep(0.05, 0.36, ndv);
    a = clamp(sheath * edgeFade * footSoft * skySoft * df * vAlpha * 0.84, 0.0, 0.90);
    if (a <= 0.005) discard;
    float heat = clamp(pow(ndv, 1.1) * 0.66 + silk * 0.24 + (1.0 - vUv.y) * 0.18, 0.0, 0.90);
    col = fsSolarRamp(heat);
    float rimInk = (1.0 - smoothstep(0.16, 0.56, ndv)) * 0.64;
    col = mix(col, vec3(0.42, 0.055, 0.020), rimInk);
  }

  vec3 preCol = col * a;
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  preCol = mix(preCol, uFog * a, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(preCol, a);
}`;

// ---- 2D PAINTED SAKUGA SPEAR-BEAM ON CROSSED 3D PLANES (`sakuga-spear-beam.webp`)
const BEAM_VS = /* glsl */`
attribute vec4 iStart;  // xyz: collar origin pos, w: live ribbon half-width
attribute vec4 iEnd;    // xyz: spear tip pos, w: alpha
attribute vec4 iMeta;   // x: ageU (0..1), y: seed, z: rollAngle, w: lengthScale
varying vec3 vNorm, vView;
varying vec2 vUv;
varying float vAlpha, vAge, vDist;
void main() {
  vUv = uv;
  vAlpha = iEnd.w;
  vAge = iMeta.x;
  if (vAlpha <= 0.003 || iStart.w <= 0.002) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 diff = iEnd.xyz - iStart.xyz;
  float len = max(0.2, length(diff));
  vec3 fwd = diff / len;
  vec3 upRef = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 r0 = normalize(cross(upRef, fwd));
  vec3 u0 = cross(fwd, r0);
  float cs = cos(iMeta.z), sn = sin(iMeta.z);
  vec3 right = r0 * cs + u0 * sn;
  vec3 up    = -r0 * sn + u0 * cs;

  // Instantaneous Sakuga head-shoot-out over first 8% of life
  float shoot = smoothstep(0.0, 0.08, vAge);
  float zPos = position.z * len * mix(0.28, 1.0, shoot);
  vec3 wp = iStart.xyz + fwd * zPos + (right * position.x + up * position.y) * iStart.w;
  vNorm = normalize(right * normal.x + up * normal.y);
  vView = normalize(cameraPosition - wp);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const BEAM_FS = /* glsl */`
uniform sampler2D uBeamTex;
uniform vec3 uFog;
uniform float uFogD;
varying vec3 vNorm, vView;
varying vec2 vUv;
varying float vAlpha, vAge, vDist;
void main() {
  vec4 tex = texture2D(uBeamTex, vUv);
  if (tex.a <= 0.012) discard;

  // Soft glancing-angle fade on edge-on planes, keeping the blazing white core solid from behind Vivi
  float ndv = abs(dot(normalize(vNorm), normalize(vView)));
  float coreBand = exp(-pow((vUv.y - 0.5) * 9.0, 2.0));
  float viewMask = mix(smoothstep(0.06, 0.34, ndv), 1.0, coreBand * 0.72);

  // Directional Sakuga anime erosion from rear tails forward into the razor white core
  float tailErode = smoothstep(0.22, 0.96, vAge);
  float keepWeight = tex.a * (0.48 + 0.52 * vUv.x + 0.36 * coreBand);
  float erodeMask = smoothstep(tailErode * 0.78, tailErode * 0.78 + 0.24, keepWeight);

  float a = clamp(tex.a * viewMask * erodeMask * vAlpha, 0.0, 0.98);
  if (a <= 0.008) discard;

  // Decode sRGB painted artwork to linear + selective HDR lift ONLY on the blinding white-rose heart
  vec3 lin = pow(max(tex.rgb, vec3(0.0)), vec3(2.2));
  float whiteCore = smoothstep(0.74, 0.98, min(tex.r, min(tex.g, tex.b)));
  vec3 col = lin * (1.16 + whiteCore * 0.95);

  vec3 preCol = col * a;
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  preCol = mix(preCol, uFog * a, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(preCol, a);
}`;

// ---- 4-FRAME 2x2 HAND-PAINTED ANIME SAKUGA FLIPBOOK (`sakuga-impact-2x2.webp`)
const COLLAR_VS = /* glsl */`
attribute vec4 iCenter; // xyz: world pos, w: half-size radius
attribute vec4 iFwd;    // xyz: spear thrust dir, w: roll angle
attribute vec4 iState;  // x: ageU (0..1), y: seed, z: floorY, w: alpha
varying vec2 vUv;
varying float vAge, vAlpha, vDist, vWorldY, vFloorY;
void main() {
  vUv = uv;
  vAge = iState.x;
  vFloorY = iState.z;
  vAlpha = iState.w;
  if (vAlpha <= 0.003 || iCenter.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iFwd.xyz);
  vec3 upRef = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upRef, fwd));
  vec3 up = cross(fwd, right);

  float cs = cos(iFwd.w), sn = sin(iFwd.w);
  vec2 q = position.xy;
  vec2 rq = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs) * (iCenter.w * 2.0);
  vec3 wp = iCenter.xyz + right * rq.x + up * rq.y;
  vWorldY = wp.y;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const COLLAR_FS = /* glsl */`
uniform sampler2D uImpactTex;
uniform vec3 uFog;
uniform float uFogD;
varying vec2 vUv;
varying float vAge, vAlpha, vDist, vWorldY, vFloorY;

vec4 sampleFlip2x2(float idx, vec2 uv) {
  float col = mod(idx, 2.0);
  // WebGL flipY=true: top row (frames 0,1) lives at v in [0.5..1.0], bottom row (2,3) at [0.0..0.5]
  float row = 1.0 - floor(idx * 0.5);
  vec2 cellUv = (vec2(col, row) + clamp(uv, vec2(0.01), vec2(0.99))) * 0.5;
  return texture2D(uImpactTex, cellUv);
}

void main() {
  float groundSoft = smoothstep(vFloorY - 0.02, vFloorY + 0.20, vWorldY);
  if (groundSoft <= 0.005) discard;

  // Sakuga anime keyframe cadence: snappy Frame 0 -> Hero hold on Peak Frame 1 -> Frame 2 -> Frame 3
  float fPos;
  if (vAge < 0.14) {
    fPos = (vAge / 0.14) * 1.0;
  } else if (vAge < 0.48) {
    fPos = 1.0 + smoothstep(0.36, 0.48, vAge);
  } else if (vAge < 0.76) {
    fPos = 2.0 + smoothstep(0.64, 0.76, vAge);
  } else {
    fPos = 3.0;
  }
  float f0 = floor(clamp(fPos, 0.0, 3.0));
  float f1 = min(f0 + 1.0, 3.0);
  float frac = fract(fPos);

  vec4 t0 = sampleFlip2x2(f0, vUv);
  vec4 t1 = sampleFlip2x2(f1, vUv);
  // Premul-safe cross-blend between keyframes so edges stay crisp without dark dips
  vec3 c0 = pow(max(t0.rgb, vec3(0.0)), vec3(2.2));
  vec3 c1 = pow(max(t1.rgb, vec3(0.0)), vec3(2.2));
  float aRaw = mix(t0.a, t1.a, frac);
  if (aRaw <= 0.012) discard;
  vec3 lin = (c0 * t0.a * (1.0 - frac) + c1 * t1.a * frac) / max(aRaw, 1e-4);

  float a = clamp(aRaw * groundSoft * vAlpha, 0.0, 0.98);
  if (a <= 0.008) discard;

  // Selective HDR glow on golden-white highlights only; coral brushwork stays razor-crisp
  float hot = smoothstep(0.68, 0.98, max(lin.r, max(lin.g, lin.b)));
  vec3 col = lin * (1.18 + hot * 0.72);

  vec3 preCol = col * a;
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  preCol = mix(preCol, uFog * a, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(preCol, a);
}`;

// ---- MINIMALIST PAINTED CHARGE HALO (`sakuga-charge-halo.webp`, 2 tris, ZERO clutter!)
const HALO_VS = /* glsl */`
attribute vec4 iCenter; // xyz: world pos, w: half-size radius
attribute vec4 iFwd;    // xyz: aim dir, w: spin angle
attribute vec4 iState;  // x: alpha, y: popScale, z: flareBoost, w: unused
varying vec2 vUv;
varying float vAlpha, vFlare, vDist;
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
  vUv = uv;
  vAlpha = iState.x;
  vFlare = iState.z;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const HALO_FS = /* glsl */`
uniform sampler2D uHaloTex;
uniform vec3 uFog;
uniform float uFogD, uTime;
varying vec2 vUv;
varying float vAlpha, vFlare, vDist;
void main() {
  vec4 tex = texture2D(uHaloTex, vUv);
  if (tex.a <= 0.012) discard;

  float pulse = 0.94 + 0.06 * sin(uTime * 7.5);
  float a = clamp(tex.a * vAlpha, 0.0, 0.96);
  if (a <= 0.008) discard;

  vec3 lin = pow(max(tex.rgb, vec3(0.0)), vec3(2.2));
  float bright = smoothstep(0.66, 0.98, max(tex.r, max(tex.g, tex.b)));
  vec3 col = lin * (1.10 + bright * (0.45 + 0.45 * vFlare)) * pulse;

  vec3 preCol = col * a;
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  preCol = mix(preCol, uFog * a, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(preCol, a);
}`;

// ---- Crisp Concentric Solar Halo Rings (for Solar Light Pillars & subtle ground glow)
const RING_VS = /* glsl */`
attribute vec4 iCenter;
attribute vec4 iNormal;
attribute vec4 iState;
varying vec2 vUv;
varying float vAge, vThick, vKind, vAlpha, vDist;
void main() {
  vUv = uv;
  vAge = iState.x;
  vThick = iState.y;
  vKind = iNormal.w;
  vAlpha = iState.w;
  if (vAlpha <= 0.003 || iCenter.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 fwd = normalize(iNormal.xyz);
  vec3 upRef = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(upRef, fwd));
  vec3 up = cross(fwd, right);

  float cs = cos(iState.z), sn = sin(iState.z);
  vec2 q = position.xy;
  vec2 rq = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs) * (iCenter.w * 2.0);
  vec3 wp = iCenter.xyz + right * rq.x + up * rq.y;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const RING_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD;
varying vec2 vUv;
varying float vAge, vThick, vKind, vAlpha, vDist;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r >= 0.99) discard;
  float edgeClip = 1.0 - smoothstep(0.88, 0.99, r);

  vec3 col;
  float a;
  if (vKind > 1.5) {
    float glow = exp(-r * r * 5.2) * edgeClip;
    float innerRing = exp(-pow((r - 0.52) * 14.0, 2.0)) * 0.52;
    a = clamp((glow * 0.58 + innerRing * 0.48) * vAlpha, 0.0, 0.85);
    if (a <= 0.005) discard;
    col = mix(vec3(0.86, 0.14, 0.12), vec3(1.52, 1.08, 0.52), clamp(glow * 1.1 + innerRing, 0.0, 1.0));
  } else if (vKind > 0.5) {
    float ang = r > 1e-4 ? atan(p.y, p.x) : 0.0;
    float cross4 = pow(max(1e-4, abs(cos(ang * 2.0))), 26.0) * (1.0 - smoothstep(0.0, 0.96, r));
    float diag4  = pow(max(1e-4, abs(cos(ang * 2.0 + 0.7854))), 30.0) * (1.0 - smoothstep(0.0, 0.62, r)) * 0.55;
    float core   = exp(-r * r * 28.0);
    float val = clamp((core * 1.0 + cross4 * 0.95 + diag4) * edgeClip * vAlpha, 0.0, 1.0);
    if (val <= 0.006) discard;
    col = mix(vec3(1.28, 0.28, 0.16), vec3(1.92, 1.82, 1.56), clamp(core + cross4 * 0.75, 0.0, 1.0));
    a = val;
  } else {
    float w = max(0.018, vThick);
    float d = abs(r - 0.82);
    float coreLine = exp(-pow(d / (w * 0.45), 2.0));
    float rimGlow  = exp(-pow(d / (w * 1.35), 2.0));
    float innerFade = exp(-pow(max(0.0, 0.82 - r) / (w * 2.6), 2.0)) * 0.26 * step(r, 0.82);
    float val = clamp((coreLine * 0.95 + rimGlow * 0.52 + innerFade) * edgeClip * vAlpha, 0.0, 0.96);
    if (val <= 0.006) discard;
    col = mix(vec3(0.92, 0.16, 0.10), vec3(1.78, 1.56, 1.16), clamp(coreLine * 0.92 + rimGlow * 0.25, 0.0, 1.0));
    a = val;
  }

  vec3 preCol = col * a;
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  preCol = mix(preCol, uFog * a, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(preCol, a);
}`;

// ---- Razor-Stretched Sakuga Anime Needle Speed-Lines & Golden Solar Motes (Instanced)
const SPARK_VS = /* glsl */`
attribute vec4 iPos; // xyz: world pos, w: scale
attribute vec4 iVel; // xyz: velocity, w: alpha
attribute vec4 iCol; // rgb: tint, w: stretchBoost (1 = mote, 6..13 = razor anime speed-needle!)
varying vec3 vTint;
varying float vAlpha, vDist;
void main() {
  vAlpha = iVel.w;
  vTint = iCol.rgb;
  if (vAlpha <= 0.003 || iPos.w <= 0.002) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 vDir = normalize(iVel.xyz + vec3(0.0, 0.02, 0.0));
  vec3 side = normalize(cross(abs(vDir.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), vDir));
  vec3 bin = cross(vDir, side);
  float stretch = clamp(length(iVel.xyz) * 0.24 * iCol.w, 0.9, 14.0);
  vec3 lp = (side * position.x + bin * position.z + vDir * (position.y * stretch)) * iPos.w;
  vec4 mv = viewMatrix * vec4(iPos.xyz + lp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SPARK_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD;
varying vec3 vTint;
varying float vAlpha, vDist;
void main() {
  vec3 col = vTint * vAlpha;
  float fd = uFogD * vDist;
  float fogF = 1.0 - exp(-(fd * fd));
  col = mix(col, uFog * vAlpha, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(col, vAlpha);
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

  const mainSigilTex = getSolarSigilMainTex();
  const outerRingTex = getSolarOuterRingTex();
  const sakugaPack = loadSakugaTextures();
  const uBeamTex = { value: sakugaPack.beamTex };
  const uImpactTex = { value: sakugaPack.impactTex };
  const uHaloTex = { value: sakugaPack.haloTex };
  const ready = sakugaPack.ready.then(() => {
    uBeamTex.value = sakugaPack.beamTex;
    uImpactTex.value = sakugaPack.impactTex;
    uHaloTex.value = sakugaPack.haloTex;
  });

  const fogCol = fog && fog.colour ? (fog.colour.isColor ? fog.colour.clone() : new THREE.Color(fog.colour)) : new THREE.Color(0xc7d2de);
  const uFog = { value: fogCol };
  const uFogD = { value: fog && fog.density !== undefined ? fog.density : 0.0045 };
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

  const uTime = { value: 0 };
  const uCharge = { value: 0 };
  const uLevel = { value: 0 };
  const uCoreAlpha = { value: 0 };

  // ---- 1. Sculpted Winged Halberd-Lance (1 draw active, 0 idle — clean silhouette, no busy ribbons!)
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
  mantleMesh.visible = false;

  lanceGroup.add(coreMesh, mantleMesh);
  object.add(lanceGroup);

  // ---- 2. Instanced Manhwa Solar Rune Sigils (for ☀️ เสาแสง ground seals only; 0 draws idle)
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

  // ---- 2b. Minimalist 2D Painted Charge Halo (`sakuga-charge-halo.webp`, 2 tris, ZERO clutter!)
  const haloGeo = new THREE.InstancedBufferGeometry().copy(buildUnitQuadGeo());
  const hlCenter = new Float32Array(MAX_HALOS * 4);
  const hlFwd = new Float32Array(MAX_HALOS * 4);
  const hlState = new Float32Array(MAX_HALOS * 4);
  const hlCenterAttr = new THREE.InstancedBufferAttribute(hlCenter, 4);
  const hlFwdAttr = new THREE.InstancedBufferAttribute(hlFwd, 4);
  const hlStateAttr = new THREE.InstancedBufferAttribute(hlState, 4);
  haloGeo.setAttribute('iCenter', hlCenterAttr);
  haloGeo.setAttribute('iFwd', hlFwdAttr);
  haloGeo.setAttribute('iState', hlStateAttr);
  haloGeo.instanceCount = 0;

  const haloMat = new THREE.ShaderMaterial({
    uniforms: { uHaloTex, uFog, uFogD, uTime },
    vertexShader: HALO_VS,
    fragmentShader: HALO_FS,
    side: THREE.DoubleSide,
    ...PREMUL,
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  haloMesh.visible = false;
  haloMesh.frustumCulled = false;
  haloMesh.renderOrder = 4;
  object.add(haloMesh);

  // ---- 3. Pure Monumental Vertical Solar Light Pillars (1 instanced draw active, 0 idle)
  const pillarGeo = new THREE.InstancedBufferGeometry().copy(buildSolarPillarGeo());
  const pilPos = new Float32Array(MAX_PILLARS * 4);
  const pilState = new Float32Array(MAX_PILLARS * 4);
  const pilPosAttr = new THREE.InstancedBufferAttribute(pilPos, 4);
  const pilStateAttr = new THREE.InstancedBufferAttribute(pilState, 4);
  pillarGeo.setAttribute('iPos', pilPosAttr);
  pillarGeo.setAttribute('iState', pilStateAttr);
  pillarGeo.instanceCount = 0;

  const pillarMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD, uTime, uDepthTex: uDepth, uHasDepth, uNear, uFar, uRes },
    vertexShader: PILLAR_VS,
    fragmentShader: PILLAR_FS,
    side: THREE.DoubleSide,
    ...PREMUL,
  });
  const pillarMesh = new THREE.Mesh(pillarGeo, pillarMat);
  pillarMesh.visible = false;
  pillarMesh.frustumCulled = false;
  pillarMesh.renderOrder = 5;
  object.add(pillarMesh);

  // ---- 4. 2D Painted Sakuga Spear-Beam on 3 Crossed Planes (`sakuga-spear-beam.webp`, 6 tris!)
  const beamGeo = new THREE.InstancedBufferGeometry().copy(buildSakugaCrossPlanesGeo());
  const bmStart = new Float32Array(MAX_BEAMS * 4);
  const bmEnd = new Float32Array(MAX_BEAMS * 4);
  const bmMeta = new Float32Array(MAX_BEAMS * 4);
  const bmStartAttr = new THREE.InstancedBufferAttribute(bmStart, 4);
  const bmEndAttr = new THREE.InstancedBufferAttribute(bmEnd, 4);
  const bmMetaAttr = new THREE.InstancedBufferAttribute(bmMeta, 4);
  beamGeo.setAttribute('iStart', bmStartAttr);
  beamGeo.setAttribute('iEnd', bmEndAttr);
  beamGeo.setAttribute('iMeta', bmMetaAttr);
  beamGeo.instanceCount = 0;

  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uBeamTex, uFog, uFogD },
    vertexShader: BEAM_VS,
    fragmentShader: BEAM_FS,
    side: THREE.DoubleSide,
    ...PREMUL,
  });
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.visible = false;
  beamMesh.frustumCulled = false;
  beamMesh.renderOrder = 5;
  object.add(beamMesh);

  // ---- 5. 4-Frame 2x2 Hand-Painted Sakuga Sonic-Ring Flipbook (`sakuga-impact-2x2.webp`, 2 tris!)
  const collarGeo = new THREE.InstancedBufferGeometry().copy(buildUnitQuadGeo());
  const clCenter = new Float32Array(MAX_COLLARS * 4);
  const clFwd = new Float32Array(MAX_COLLARS * 4);
  const clState = new Float32Array(MAX_COLLARS * 4);
  const clCenterAttr = new THREE.InstancedBufferAttribute(clCenter, 4);
  const clFwdAttr = new THREE.InstancedBufferAttribute(clFwd, 4);
  const clStateAttr = new THREE.InstancedBufferAttribute(clState, 4);
  collarGeo.setAttribute('iCenter', clCenterAttr);
  collarGeo.setAttribute('iFwd', clFwdAttr);
  collarGeo.setAttribute('iState', clStateAttr);
  collarGeo.instanceCount = 0;

  const collarMat = new THREE.ShaderMaterial({
    uniforms: { uImpactTex, uFog, uFogD },
    vertexShader: COLLAR_VS,
    fragmentShader: COLLAR_FS,
    side: THREE.DoubleSide,
    ...PREMUL,
  });
  const collarMesh = new THREE.Mesh(collarGeo, collarMat);
  collarMesh.visible = false;
  collarMesh.frustumCulled = false;
  collarMesh.renderOrder = 6;
  object.add(collarMesh);

  // ---- 6. Crisp Concentric Solar Halo Rings (for Solar Light Pillars & subtle ground glow)
  const ringGeo = new THREE.InstancedBufferGeometry().copy(buildUnitQuadGeo());
  const rgCenter = new Float32Array(MAX_RINGS * 4);
  const rgNormal = new Float32Array(MAX_RINGS * 4);
  const rgState = new Float32Array(MAX_RINGS * 4);
  const rgCenterAttr = new THREE.InstancedBufferAttribute(rgCenter, 4);
  const rgNormalAttr = new THREE.InstancedBufferAttribute(rgNormal, 4);
  const rgStateAttr = new THREE.InstancedBufferAttribute(rgState, 4);
  ringGeo.setAttribute('iCenter', rgCenterAttr);
  ringGeo.setAttribute('iNormal', rgNormalAttr);
  ringGeo.setAttribute('iState', rgStateAttr);
  ringGeo.instanceCount = 0;

  const ringMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD },
    vertexShader: RING_VS,
    fragmentShader: RING_FS,
    side: THREE.DoubleSide,
    ...PREMUL,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.visible = false;
  ringMesh.frustumCulled = false;
  ringMesh.renderOrder = 6;
  object.add(ringMesh);

  // ---- 7. Gentle Rising Golden Solar Motes (for ☀️ เสาแสง only — ZERO spiky throw needles!)
  const sparkGeo = new THREE.InstancedBufferGeometry().copy(buildLightSparkGeo());
  const spPos = new Float32Array(MAX_SPARKS * 4);
  const spVel = new Float32Array(MAX_SPARKS * 4);
  const spCol = new Float32Array(MAX_SPARKS * 4);
  const spPosAttr = new THREE.InstancedBufferAttribute(spPos, 4);
  const spVelAttr = new THREE.InstancedBufferAttribute(spVel, 4);
  const spColAttr = new THREE.InstancedBufferAttribute(spCol, 4);
  sparkGeo.setAttribute('iPos', spPosAttr);
  sparkGeo.setAttribute('iVel', spVelAttr);
  sparkGeo.setAttribute('iCol', spColAttr);
  sparkGeo.instanceCount = 0;

  const sparkMat = new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD },
    vertexShader: SPARK_VS,
    fragmentShader: SPARK_FS,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sparkMesh = new THREE.Mesh(sparkGeo, sparkMat);
  sparkMesh.visible = false;
  sparkMesh.frustumCulled = false;
  sparkMesh.renderOrder = 7;
  object.add(sparkMesh);

  // ---- Active Simulation State ----
  let heldLance = null;
  let flyingLance = null;
  const sigilFades = [];
  const haloFades = [];
  const pillars = [];
  const beams = [];
  const collars = [];
  const rings = [];
  const sparks = [];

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
    return out.set(Math.sin(yaw), -0.045, Math.cos(yaw)).normalize();
  }

  function orientLance(posVec, dirVec, level, size, chargeU, alpha) {
    const tier = FIRE_SPEAR_TIERS.lance[level] || FIRE_SPEAR_TIERS.lance[3];
    const L = tier.length * size;
    const R = tier.radius * size;
    lanceGroup.visible = true;
    lanceGroup.position.copy(posVec);
    qTmp.setFromUnitVectors(vTmp.set(0, 0, 1), dirVec);
    lanceGroup.quaternion.copy(qTmp);
    lanceGroup.scale.set(R / 0.095, R / 0.095, L / 1.24);
    uCharge.value = chargeU;
    uLevel.value = level;
    uCoreAlpha.value = alpha;
  }

  function endFlyRibbons() {
    if (!ribbons || !flyingLance) return;
    if (flyingLance.rFire) { ribbons.end(flyingLance.rFire); flyingLance.rFire = 0; }
  }

  function dropLance() {
    if (!heldLance) return;
    heldLance = null;
    if (!flyingLance) lanceGroup.visible = false;
  }

  function pushSigilFade({ pos, fwd, r0, r1, dur, flare = 1.0, spin = 0 }) {
    if (sigilFades.length >= 14) sigilFades.shift();
    sigilFades.push({ pos: pos.clone(), fwd: fwd.clone().normalize(), r0, r1, t: 0, dur, flare, spin });
  }

  function pushRing({ pos, normal, r0, r1, thick = 0.06, kind = 0, dur = 0.42, riseY = 0, spin = 0 }) {
    if (rings.length >= MAX_RINGS) rings.shift();
    rings.push({
      x: pos[0], y: pos[1], z: pos[2],
      nx: normal[0], ny: normal[1], nz: normal[2],
      r0, r1, thick, kind, t: 0, dur, riseY, spin,
    });
  }

  function pushBeam(startArr, endArr, rMax, dur = 0.48) {
    if (beams.length >= MAX_BEAMS) beams.shift();
    beams.push({
      sx: startArr[0], sy: startArr[1], sz: startArr[2],
      ex: endArr[0], ey: endArr[1], ez: endArr[2],
      rMax, t: 0, dur, seed: rand(), roll: rand() * TAU,
    });
  }

  function pushHaloFade({ pos, fwd, r0, r1, dur = 0.24, spin = 0 }) {
    if (haloFades.length >= MAX_HALOS) haloFades.shift();
    haloFades.push({ pos: pos.clone(), fwd: fwd.clone().normalize(), r0, r1, t: 0, dur, spin });
  }

  function pushCollar(posArr, fwdArr, r0, r1, dur = 0.46) {
    if (collars.length >= MAX_COLLARS) collars.shift();
    collars.push({
      x: posArr[0], y: posArr[1], z: posArr[2],
      fx: fwdArr[0], fy: fwdArr[1], fz: fwdArr[2],
      floorY: heightAt(posArr[0], posArr[2]),
      r0, r1, t: 0, dur, seed: rand(), spin: rand() * TAU,
    });
  }

  function pushSpark(x, y, z, vx, vy, vz, scale, life, { floatUp = false, stretch = 1.0, rgb = [1.72, 1.32, 0.72] } = {}) {
    if (sparks.length >= MAX_SPARKS) sparks.shift();
    sparks.push({ x, y, z, vx, vy, vz, scale, age: 0, life, floatUp, stretch, r: rgb[0], g: rgb[1], b: rgb[2] });
  }

  // ---- 1. Held Sakuga Solar Piercing Lance (`lance`, `aimLance`, `releaseLance`) ----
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

    const sn = Math.sin(h.yaw), cs = Math.cos(h.yaw);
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

    const throwU = h.releasing ? clamp(h.throwT / Math.max(0.02, h.throwHit), 0, 1) : 0;
    vAim.copy(vGateDir);
    vAim.y += CHARGE_TILT * (1 - throwU);
    vAim.normalize();
    vTip.copy(vGate).addScaledVector(vAim, lerp(-0.14, 0.42, throwU) * tier.length * CHARGE_GRIP * k);
    orientLance(vTip, vAim, h.level, k, closeU, smoothstep(0.0, 0.08, h.t));

    if (h.releasing && h.throwT >= h.throwHit) {
      const from = h.gatePos.clone();
      const dir = h.gateDir.clone().normalize();
      const launchTarget = h.hasTarget ? h.targetVec.clone() : null;
      const targetDist = launchTarget ? from.distanceTo(launchTarget) : 8.5 * k;
      const lvl = h.level;
      const stopAt = Math.min(tier.range * k, targetDist + PASS_PAST * k);

      // === 2D PAINTED SAKUGA LAUNCH SNAP (Minimalist halo fades -> 2x2 Flipbook + Crossed 2D Spear-Beam!) ===
      const fArr = arrOf(from);
      const dArr = arrOf(dir);
      // Clean launch glow-out of the charge halo
      pushHaloFade({ pos: from, fwd: dir, r0: h.gateR, r1: h.gateR * 1.38, dur: 0.22, spin: uTime.value * 0.72 });
      // 1. Sleek 4-Frame 2x2 Hand-Painted Sonic-Ring Flipbook right at launch (compact so it never crowds portrait camera!)
      const launchCollarPos = [from.x + dir.x * 0.95 * k, from.y + dir.y * 0.95 * k, from.z + dir.z * 0.95 * k];
      pushCollar(launchCollarPos, dArr, tier.collarR * 0.48 * k, tier.collarR * 0.76 * k, 0.34);
      // 2. Hand-Painted 2D Sakuga Spear-Beam on 3 crossed planes shooting cleanly downrange!
      const launchLen = (7.2 + lvl * 1.25) * k;
      const launchTip = [launchCollarPos[0] + dir.x * launchLen, launchCollarPos[1] + dir.y * launchLen, launchCollarPos[2] + dir.z * launchLen];
      pushBeam(launchCollarPos, launchTip, tier.beamR * 0.94 * k, 0.44);

      heldLance = null;

      const estLeft = (stopAt - 0.01) / (tier.speed * k);
      onFly?.(fArr, dArr, { kind: 'lance', level: lvl, heavy: tier.heavy, launching: true, left: estLeft });

      flyingLance = {
        level: lvl,
        tier,
        startPos: from.clone(),
        pos: from,
        dir,
        target: launchTarget,
        targetDist,
        far: 0.01,
        stopAt,
        size: k,
        rFire: 0,
        flyTimer: 0,
        done: new Set(),
        piercedPrimary: false,
      };
      orientLance(flyingLance.pos, flyingLance.dir, lvl, k, 1.0, 1.0);
    }
  }

  function triggerSakugaPierce(s, posArr, isPrimary) {
    const [ix, iy, iz] = posArr;
    const gy = heightAt(ix, iz);
    const sc = (0.86 + 0.15 * s.level) * s.size;
    const dirArr = arrOf(s.dir);
    const pierceY = Math.max(iy, gy + 1.08);
    const pPos = [ix, pierceY, iz];

    // === 2D PAINTED SAKUGA PIERCE-THROUGH (Hand-Painted Spear-Beam + 4-Frame 2x2 Flipbook!) ===
    // 1. Hand-Painted 2D Sakuga Spear-Beam slicing cleanly through the hollow sonic ring!
    const beamLen = (isPrimary ? (8.2 + s.level * 1.45) : 5.2) * s.size;
    const beamTip = [
      pPos[0] + s.dir.x * beamLen,
      pPos[1] + s.dir.y * beamLen,
      pPos[2] + s.dir.z * beamLen,
    ];
    pushBeam(pPos, beamTip, s.tier.beamR * (isPrimary ? 1.12 : 0.78) * s.size, isPrimary ? (0.54 + 0.05 * s.level) : 0.36);

    // 2. Hero 4-Frame 2x2 Hand-Painted Sonic-Ring & Flame-Crown Flipbook at the pierce point!
    pushCollar(pPos, dirArr, s.tier.collarR * 0.84 * s.size, s.tier.collarR * (isPrimary ? 1.24 : 0.86) * s.size, isPrimary ? 0.50 : 0.34);

    // 3. Subtle clean ground warmth directly beneath the pierce point (ZERO broken rocks / ZERO smoke!)
    if (isPrimary) {
      pushRing({ pos: [ix, gy + 0.06, iz], normal: [0, 1, 0], r0: 0.36 * sc, r1: 1.45 * sc, thick: 0.042, kind: 2, dur: 0.76 });
    }

    onLanceImpact?.(pPos, {
      level: s.level,
      heavy: isPrimary && s.tier.heavy,
      scale: sc,
      pierceHit: !isPrimary,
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
          const first = !s.piercedPrimary;
          s.piercedPrimary = true;
          triggerSakugaPierce(s, hitPos, first);
          if (first) s.stopAt = Math.min(s.stopAt, s.far + 1.95 * k);
        }
      }

      if (!s.piercedPrimary && s.target && s.far >= s.targetDist - 0.30 * k) {
        s.piercedPrimary = true;
        triggerSakugaPierce(s, arrOf(s.pos), true);
      }

      const gy = heightAt(s.pos.x, s.pos.z);
      if (s.pos.y <= gy + 0.14 * k) {
        s.pos.y = gy + 0.14 * k;
        if (!s.piercedPrimary) {
          s.piercedPrimary = true;
          triggerSakugaPierce(s, arrOf(s.pos), true);
        }
        over = true;
        break;
      }

      if (s.far >= s.stopAt) {
        if (!s.piercedPrimary) {
          s.piercedPrimary = true;
          triggerSakugaPierce(s, arrOf(s.pos), true);
        }
        over = true;
        break;
      }
    }

    if (ribbons && s.rFire) ribbons.push(s.rFire, arrOf(s.pos));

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

  // ---- 2. ☀️ Solar Light Pillars from Swipe-Up (`eruptFromHeld`, `erupt`) ----
  function erupt({
    centre = [0, 0, -4.5],
    yaw = 0,
    level = 3,
    size = 1,
    telegraph = 0.22,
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
      const a = baseAng + (i / outerN) * TAU;
      const dist = cfg.zoneR * k;
      specs.push({
        x: cx + Math.sin(a) * dist,
        z: cz + Math.cos(a) * dist,
        delay: (i + 1) * cfg.stagger,
        isCenter: false,
        scale: (0.76 + 0.06 * (i % 2)) * k,
      });
    }

    const cgy = heightAt(cx, cz);

    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      if (pillars.length >= MAX_PILLARS) pillars.shift();
      const gy = heightAt(sp.x, sp.z);
      const r = cfg.ventR * sp.scale;
      pillars.push({
        x: sp.x, y: gy, z: sp.z,
        t: -sp.delay,
        telegraph,
        beamDur: sp.isCenter ? 1.15 : 0.92,
        radius: r,
        height: cfg.height * sp.scale,
        level: lv,
        isCenter: sp.isCenter,
        index: i,
        count,
        seed: rand(),
        ignited: false,
        sigilStamped: false,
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
    return erupt({ centre, yaw: useYaw, level: lv, size, telegraph: 0.22 });
  }

  function triggerPillarIgnition(p) {
    const dummies = getDummies() || [];
    for (const d of dummies) {
      if (!d || !d.pos || typeof d.hit !== 'function') continue;
      const dist = Math.hypot(d.pos.x - p.x, d.pos.z - p.z);
      if (dist <= p.radius * 1.65 + (d.radius || 0.45)) {
        d.hit([p.x, p.y, p.z], p.isCenter ? 1.65 : 0.95);
      }
    }

    pushRing({ pos: [p.x, p.y + 0.08, p.z], normal: [0, 1, 0], r0: p.radius * 0.65, r1: p.radius * (p.isCenter ? 3.2 : 2.3), thick: 0.052, kind: 0, dur: 0.48 });
    pushRing({ pos: [p.x, p.y + 0.35, p.z], normal: [0, 1, 0], r0: p.radius * 1.12, r1: p.radius * 1.48, thick: 0.048, kind: 0, dur: 0.62, riseY: p.height * 0.42 });
    pushRing({ pos: [p.x, p.y + 0.05, p.z], normal: [0, 1, 0], r0: p.radius * 1.05, r1: p.radius * 1.85, thick: 0.06, kind: 2, dur: 1.05 });

    const sparkN = p.isCenter ? (14 + p.level * 4) : 6;
    for (let i = 0; i < sparkN; i++) {
      const a = rand() * TAU;
      const rr = p.radius * (0.25 + 0.85 * rand());
      pushSpark(
        p.x + Math.cos(a) * rr,
        p.y + 0.15 + rand() * 1.6,
        p.z + Math.sin(a) * rr,
        Math.cos(a) * (0.35 + rand() * 0.85),
        2.8 + rand() * 5.2,
        Math.sin(a) * (0.35 + rand() * 0.85),
        0.55 + rand() * 0.68,
        0.75 + rand() * 0.68,
        { floatUp: true, stretch: 1.0, rgb: [1.68, 1.26, 0.56] },
      );
    }

    onEruptVent?.([p.x, p.y, p.z], {
      level: p.level,
      isCenter: p.isCenter,
      index: p.index,
      count: p.count,
      radius: p.radius,
      height: p.height,
    });
  }

  function stepPillars(dt) {
    let pCount = 0;
    for (let i = pillars.length - 1; i >= 0; i--) {
      const p = pillars[i];
      p.t += dt;
      if (p.t < 0) continue;

      if (!p.sigilStamped) {
        p.sigilStamped = true;
        pushSigilFade({
          pos: new THREE.Vector3(p.x, p.y + 0.06, p.z),
          fwd: new THREE.Vector3(0, 1, 0),
          r0: p.radius * (p.isCenter ? 1.85 : 1.38),
          r1: p.radius * (p.isCenter ? 2.25 : 1.68),
          dur: p.telegraph + p.beamDur * 0.72,
          flare: p.isCenter ? 1.55 : 1.15,
          spin: p.seed * TAU,
        });
      }

      const totalDur = p.telegraph + p.beamDur;
      if (p.t >= totalDur) { pillars.splice(i, 1); continue; }

      if (!p.ignited && p.t >= p.telegraph) {
        p.ignited = true;
        triggerPillarIgnition(p);
      }

      const idx = pCount++;
      const j = idx * 4;
      if (!p.ignited) {
        const tu = clamp(p.t / Math.max(0.02, p.telegraph), 0, 1);
        const lockR = p.radius * lerp(0.18, 0.06, tu);
        pilPos[j] = p.x; pilPos[j + 1] = p.y - 0.05; pilPos[j + 2] = p.z; pilPos[j + 3] = lockR;
        pilState[j] = 0.0; pilState[j + 1] = p.height * lerp(0.55, 0.92, tu); pilState[j + 2] = p.seed; pilState[j + 3] = 0.55 * smoothstep(0.0, 0.25, tu);
      } else {
        const bu = clamp((p.t - p.telegraph) / p.beamDur, 0, 1);
        const snapIn = smoothstep(0.0, 0.07, bu);
        const pinchOut = 1.0 - smoothstep(0.42, 1.0, bu);
        const liveR = p.radius * snapIn * (0.04 + 0.96 * Math.pow(pinchOut, 0.85));
        const liveH = p.height * smoothstep(0.0, 0.09, bu);
        const liveA = snapIn * (1.0 - smoothstep(0.68, 1.0, bu));
        pilPos[j] = p.x; pilPos[j + 1] = p.y - 0.08; pilPos[j + 2] = p.z; pilPos[j + 3] = liveR;
        pilState[j] = bu; pilState[j + 1] = liveH; pilState[j + 2] = p.seed; pilState[j + 3] = liveA;
      }
    }

    pillarGeo.instanceCount = pCount;
    pillarMesh.visible = pCount > 0;
    if (pCount > 0) pilPosAttr.needsUpdate = pilStateAttr.needsUpdate = true;
  }

  function stepSakugaElements(dt) {
    // 1. 2D Painted Sakuga Spear-Beams on 3 Crossed Planes (`sakuga-spear-beam.webp`)
    let bCount = 0;
    for (let i = beams.length - 1; i >= 0; i--) {
      const b = beams[i];
      b.t += dt;
      if (b.t >= b.dur) { beams.splice(i, 1); continue; }
      const u = b.t / b.dur;
      const snap = smoothstep(0.0, 0.06, u);
      const widthEnv = 1.0 - smoothstep(0.32, 1.0, u) * 0.42;
      const j = (bCount++) * 4;
      bmStart[j] = b.sx; bmStart[j + 1] = b.sy; bmStart[j + 2] = b.sz; bmStart[j + 3] = b.rMax * snap * widthEnv;
      bmEnd[j] = b.ex; bmEnd[j + 1] = b.ey; bmEnd[j + 2] = b.ez; bmEnd[j + 3] = snap * (1.0 - smoothstep(0.58, 1.0, u));
      bmMeta[j] = u; bmMeta[j + 1] = b.seed; bmMeta[j + 2] = b.roll; bmMeta[j + 3] = 1.0;
    }
    beamGeo.instanceCount = bCount;
    beamMesh.visible = bCount > 0;
    if (bCount > 0) bmStartAttr.needsUpdate = bmEndAttr.needsUpdate = bmMetaAttr.needsUpdate = true;

    // 2. 4-Frame 2x2 Hand-Painted Sakuga Sonic-Ring Flipbook (`sakuga-impact-2x2.webp`)
    let cCount = 0;
    for (let i = collars.length - 1; i >= 0; i--) {
      const c = collars[i];
      c.t += dt;
      if (c.t >= c.dur) { collars.splice(i, 1); continue; }
      const u = c.t / c.dur;
      const ease = 1.0 - Math.pow(1.0 - u, 2.8);
      const rad = lerp(c.r0, c.r1, ease);
      const alpha = smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(0.68, 1.0, u));
      const j = (cCount++) * 4;
      clCenter[j] = c.x; clCenter[j + 1] = c.y; clCenter[j + 2] = c.z; clCenter[j + 3] = rad;
      clFwd[j] = c.fx; clFwd[j + 1] = c.fy; clFwd[j + 2] = c.fz; clFwd[j + 3] = c.spin + u * 0.22;
      clState[j] = u; clState[j + 1] = c.seed; clState[j + 2] = c.floorY; clState[j + 3] = alpha;
    }
    collarGeo.instanceCount = cCount;
    collarMesh.visible = cCount > 0;
    if (cCount > 0) clCenterAttr.needsUpdate = clFwdAttr.needsUpdate = clStateAttr.needsUpdate = true;

    // 3. Crisp Solar Halo Rings (for Solar Light Pillars & subtle ground warmth)
    let rCount = 0;
    for (let i = rings.length - 1; i >= 0; i--) {
      const rg = rings[i];
      rg.t += dt;
      if (rg.t >= rg.dur) { rings.splice(i, 1); continue; }
      const u = rg.t / rg.dur;
      const ease = 1.0 - Math.pow(1.0 - u, 2.6);
      const rad = lerp(rg.r0, rg.r1, ease);
      const alpha = smoothstep(0.0, 0.10, u) * (1.0 - smoothstep(0.32, 1.0, u));
      const j = (rCount++) * 4;
      rgCenter[j] = rg.x; rgCenter[j + 1] = rg.y + rg.riseY * ease; rgCenter[j + 2] = rg.z; rgCenter[j + 3] = rad;
      rgNormal[j] = rg.nx; rgNormal[j + 1] = rg.ny; rgNormal[j + 2] = rg.nz; rgNormal[j + 3] = rg.kind;
      rgState[j] = u; rgState[j + 1] = rg.thick * (1.0 - u * 0.45); rgState[j + 2] = rg.spin; rgState[j + 3] = alpha;
    }
    ringGeo.instanceCount = rCount;
    ringMesh.visible = rCount > 0;
    if (rCount > 0) rgCenterAttr.needsUpdate = rgNormalAttr.needsUpdate = rgStateAttr.needsUpdate = true;

    // 4. Gentle Rising Golden Solar Motes (for ☀️ เสาแสง only)
    let sCount = 0;
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.age += dt;
      if (sp.age >= sp.life) { sparks.splice(i, 1); continue; }
      const drag = Math.exp(-2.6 * dt);
      sp.vx *= drag; sp.vz *= drag;
      sp.vy = sp.vy * Math.exp(-1.8 * dt) + (sp.floatUp ? 1.15 * dt : 0.0);
      sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.z += sp.vz * dt;
      const u = sp.age / sp.life;
      const j = (sCount++) * 4;
      spPos[j] = sp.x; spPos[j + 1] = sp.y; spPos[j + 2] = sp.z; spPos[j + 3] = sp.scale * (1.0 - u * 0.50);
      spVel[j] = sp.vx; spVel[j + 1] = sp.vy; spVel[j + 2] = sp.vz; spVel[j + 3] = smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.42, 1.0, u));
      spCol[j] = sp.r; spCol[j + 1] = sp.g; spCol[j + 2] = sp.b; spCol[j + 3] = sp.stretch;
    }
    sparkGeo.instanceCount = sCount;
    sparkMesh.visible = sCount > 0;
    if (sCount > 0) spPosAttr.needsUpdate = spVelAttr.needsUpdate = spColAttr.needsUpdate = true;
  }

  function stepHalos(dt) {
    let idx = 0;
    const writeHalo = (pos, fwd, radius, alpha, pop, flare, spin) => {
      if (idx >= MAX_HALOS || alpha <= 0.004 || radius <= 0.01) return;
      const j = (idx++) * 4;
      hlCenter[j] = pos.x; hlCenter[j + 1] = pos.y; hlCenter[j + 2] = pos.z; hlCenter[j + 3] = radius;
      hlFwd[j] = fwd.x; hlFwd[j + 1] = fwd.y; hlFwd[j + 2] = fwd.z; hlFwd[j + 3] = spin;
      hlState[j] = alpha; hlState[j + 1] = pop; hlState[j + 2] = flare; hlState[j + 3] = 0.0;
    };

    // Single clean minimalist painted charge halo beside Vivi's right shoulder (ZERO clutter, ZERO satellites!)
    if (heldLance) {
      const h = heldLance;
      const tIn = smoothstep(0.0, 0.14, h.t);
      const pop = lerp(0.62, 1.0, tIn) * (1.0 + 0.03 * Math.sin(uTime.value * 7.5));
      const flare = 0.25 + 0.35 * (h.level / 3.0) + (h.releasing ? 0.85 : 0.0);
      writeHalo(h.gatePos, h.gateDir, h.gateR, tIn, pop, flare, uTime.value * 0.72);
    }

    for (let i = haloFades.length - 1; i >= 0; i--) {
      const f = haloFades[i];
      f.t += dt;
      if (f.t >= f.dur) { haloFades.splice(i, 1); continue; }
      const u = f.t / f.dur;
      const r = lerp(f.r0, f.r1, 1.0 - Math.pow(1.0 - u, 2.5));
      const a = 1.0 - smoothstep(0.15, 1.0, u);
      writeHalo(f.pos, f.fwd, r, a, 1.0, 0.9 * (1.0 - u), f.spin + u * 0.55);
    }

    haloGeo.instanceCount = idx;
    haloMesh.visible = idx > 0;
    if (idx > 0) hlCenterAttr.needsUpdate = hlFwdAttr.needsUpdate = hlStateAttr.needsUpdate = true;
  }

  function stepSigils(dt) {
    let idx = 0;
    const writeSigil = (pos, fwd, radius, alpha, pop, flare, spinMain, spinOuter) => {
      if (idx + 3 > sigilCap || alpha <= 0.004 || radius <= 0.01) return;
      const fx = fwd.x, fy = fwd.y, fz = fwd.z;
      let j = idx * 4;
      sigCenter[j] = pos.x; sigCenter[j + 1] = pos.y; sigCenter[j + 2] = pos.z; sigCenter[j + 3] = radius;
      sigFwd[j] = fx; sigFwd[j + 1] = fy; sigFwd[j + 2] = fz; sigFwd[j + 3] = spinMain;
      sigState[j] = alpha; sigState[j + 1] = pop; sigState[j + 2] = flare; sigState[j + 3] = 0.0;
      idx++;
      j = idx * 4;
      sigCenter[j] = pos.x + fx * 0.04; sigCenter[j + 1] = pos.y + fy * 0.04; sigCenter[j + 2] = pos.z + fz * 0.04; sigCenter[j + 3] = radius * 1.12;
      sigFwd[j] = fx; sigFwd[j + 1] = fy; sigFwd[j + 2] = fz; sigFwd[j + 3] = spinOuter;
      sigState[j] = alpha * 0.92; sigState[j + 1] = pop; sigState[j + 2] = flare; sigState[j + 3] = 1.0;
      idx++;
      j = idx * 4;
      sigCenter[j] = pos.x + fx * 0.07; sigCenter[j + 1] = pos.y + fy * 0.07; sigCenter[j + 2] = pos.z + fz * 0.07; sigCenter[j + 3] = radius * 0.72;
      sigFwd[j] = fx; sigFwd[j + 1] = fy; sigFwd[j + 2] = fz; sigFwd[j + 3] = -spinMain * 0.7;
      sigState[j] = alpha; sigState[j + 1] = pop; sigState[j + 2] = flare; sigState[j + 3] = 2.0;
      idx++;
    };

    for (let i = sigilFades.length - 1; i >= 0; i--) {
      const f = sigilFades[i];
      f.t += dt;
      if (f.t >= f.dur) { sigilFades.splice(i, 1); continue; }
      const u = f.t / f.dur;
      const r = lerp(f.r0, f.r1, smoothstep(0.0, 0.55, u));
      const a = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.55, 1.0, u));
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
    stepPillars(dt);
    stepSakugaElements(dt);
    stepHalos(dt);
    stepSigils(dt);

    object.visible = isActive();
  }

  function isActive() {
    return !!(
      heldLance ||
      flyingLance ||
      haloFades.length ||
      sigilFades.length ||
      pillars.length ||
      beams.length ||
      collars.length ||
      rings.length ||
      sparks.length
    );
  }

  function clear() {
    endFlyRibbons();
    heldLance = null;
    flyingLance = null;
    haloFades.length = 0;
    sigilFades.length = 0;
    pillars.length = 0;
    beams.length = 0;
    collars.length = 0;
    rings.length = 0;
    sparks.length = 0;
    lanceGroup.visible = false;
    haloMesh.visible = false;
    sigilBackMesh.visible = false;
    sigilAddMesh.visible = false;
    pillarMesh.visible = false;
    beamMesh.visible = false;
    collarMesh.visible = false;
    ringMesh.visible = false;
    sparkMesh.visible = false;
    haloGeo.instanceCount = 0;
    sigilGeo.instanceCount = 0;
    pillarGeo.instanceCount = 0;
    beamGeo.instanceCount = 0;
    collarGeo.instanceCount = 0;
    ringGeo.instanceCount = 0;
    sparkGeo.instanceCount = 0;
    object.visible = false;
  }

  function warm(renderer) {
    if (!renderer) return;
    const saved = [];
    const prep = (m, attrA = null, attrB = null) => {
      saved.push({ m, visible: m.visible, ic: m.geometry?.instanceCount });
      m.visible = true;
      if (m.geometry && m.geometry.isInstancedBufferGeometry) {
        if (attrA) { attrA[0] = 0; attrA[1] = -20; attrA[2] = 0; attrA[3] = 0.01; }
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
    prep(haloMesh, hlCenter, hlState);
    prep(sigilBackMesh, sigCenter, sigState);
    prep(sigilAddMesh, sigCenter, sigState);
    prep(pillarMesh, pilPos, pilState);
    prep(beamMesh, bmStart, bmEnd);
    prep(collarMesh, clCenter, clState);
    prep(ringMesh, rgCenter, rgState);
    prep(sparkMesh, spPos, spVel);
    hlFwd[2] = 1;
    sigFwd[2] = 1;
    bmEnd[2] = 1;
    bmMeta[3] = 1;
    clFwd[2] = 1;
    rgNormal[1] = 1;
    spCol[0] = 1; spCol[1] = 1; spCol[2] = 1; spCol[3] = 1;
    hlCenterAttr.needsUpdate = hlFwdAttr.needsUpdate = hlStateAttr.needsUpdate = true;
    sigCenterAttr.needsUpdate = sigFwdAttr.needsUpdate = sigStateAttr.needsUpdate = true;
    pilPosAttr.needsUpdate = pilStateAttr.needsUpdate = true;
    bmStartAttr.needsUpdate = bmEndAttr.needsUpdate = bmMetaAttr.needsUpdate = true;
    clCenterAttr.needsUpdate = clFwdAttr.needsUpdate = clStateAttr.needsUpdate = true;
    rgCenterAttr.needsUpdate = rgNormalAttr.needsUpdate = rgStateAttr.needsUpdate = true;
    spPosAttr.needsUpdate = spVelAttr.needsUpdate = spColAttr.needsUpdate = true;

    renderer.initTexture(mainSigilTex);
    renderer.initTexture(outerRingTex);
    renderer.initTexture(uBeamTex.value);
    renderer.initTexture(uImpactTex.value);
    renderer.initTexture(uHaloTex.value);
    renderer.compile(object, warmCam);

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
    ready,
    isReady: () => sakugaPack.isReady(),
    isActive,
    get holdingLance() { return !!(heldLance && heldLance.holding); },
    get lanceLevel() { return heldLance ? heldLance.level : -1; },
    get eruptBusy() { return false; },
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
