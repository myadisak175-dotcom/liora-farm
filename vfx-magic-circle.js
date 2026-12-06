/* ==========================================================================
   vfx-magic-circle.js  —  Unified Instanced Magic Circle / Rune Sigil Kit
   (6 Dec 2026: central shared magic circle system replacing duplicated per-
    skill circle canvases & shaders across the gym. Built on top of the shared
    surface chunks in `vfx-shader-chunks.js`: noise, directional erosion,
    soft edges, premul fog, and no-bloom-safe luminous shading.)

   One job: render and animate ALL magic circles / rune sigils across elements
   in ONE single batched instanced draw call (0 draws / 0 tris when idle,
   0 shader recompilations in play), looking crisp and luminous BOTH with
   `✨ บลูม` OFF (as in the real game) and ON, across Dark, Light, and Grass.

   Usage:
     import { createVfxMagicCircle, CIRCLE_STYLES } from './vfx-magic-circle.js';

     const circles = createVfxMagicCircle({ fog });
     vfxRoot.add(circles.object);
     circles.warm(renderer);

     // 1) Persistent handle (held charge, aimed gate, sky barrage):
     const c = circles.open({ pos, normal, radius: 0.75, style: 'frost' });
     c.set({ pos, normal, radius, charge, flare });
     c.pulse(1.0);
     c.close(0.28);

     // 2) Fire-and-forget timed circle (ground seals, volley casts):
     circles.spawn({ pos, normal: [0, 1, 0], r0: 0.9, r1: 1.2, style: 'solar', duration: 0.9 });

     // 3) Immediate per-frame stamp (callers driving their own timeline):
     circles.draw({ pos, normal, radius, style: 'frost', spin, alpha, pop, flare, dissolve });

     // Each frame (call AFTER skills that use `.draw(...)`):
     circles.update(dt, camera);
     circles.setFog({ colour, density });
     circles.setNight(isNight);
     circles.clear();

   Built-in styles (`CIRCLE_STYLES`):
     'solar'   — Fire 8-point Manhwa solar star + 4 medallions + runes
     'frost'   — Ice 6-point arcane crystal hexagram + 6 medallions + runes
     'water'   — Hydro concentric tide rings + 6 wave crescents + hydro star
     'arcane'  — Violet-gold arcane hexagram seal
     'minimal' — Plain double luminous ring + 4 cardinal diamonds (no runes)
   ========================================================================== */
import * as THREE from 'three';
import {
  VFX_BASIS_GLSL,
  VFX_NOISE_GLSL,
  VFX_DISSOLVE_GLSL,
  VFX_EDGE_GLSL,
  VFX_PREMUL_BLEND,
} from './vfx-shader-chunks.js';

const TAU = Math.PI * 2;
const MAX_CIRCLES = 64;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const hexVec3 = (h) => {
  const c = new THREE.Color(h);
  return new THREE.Vector3(c.r, c.g, c.b);
};

// Style table: pattern (0..3 atlas quadrant) + SDR/HDR-balanced linear colors
// Tuned so lines & baked optical glow read vividly EVEN WITH BLOOM OFF!
export const CIRCLE_STYLES = Object.freeze({
  solar:   { id: 0, pattern: 0, core: '#fff9ea', main: '#ffb04a', deep: '#eb3b16', back: '#2a0709', backA: 0.42 },
  frost:   { id: 1, pattern: 1, core: '#f4feff', main: '#62dcff', deep: '#1472eb', back: '#071a40', backA: 0.44 },
  water:   { id: 2, pattern: 2, core: '#f2ffff', main: '#54e4f0', deep: '#108da8', back: '#062634', backA: 0.40 },
  arcane:  { id: 3, pattern: 1, core: '#fef4ff', main: '#d48cff', deep: '#842ee8', back: '#1a0830', backA: 0.44 },
  minimal: { id: 4, pattern: 3, core: '#fff9ef', main: '#ffbe68', deep: '#eb4a2e', back: '#240a0c', backA: 0.24 },
});

const STYLE_LIST = [
  CIRCLE_STYLES.solar,
  CIRCLE_STYLES.frost,
  CIRCLE_STYLES.water,
  CIRCLE_STYLES.arcane,
  CIRCLE_STYLES.minimal,
];

function styleIdOf(name) {
  if (typeof name === 'number') return clamp(name | 0, 0, STYLE_LIST.length - 1);
  return (CIRCLE_STYLES[name] || CIRCLE_STYLES.solar).id;
}

// ============================================================================
// 1. Cached 1024x1024 2x2 Procedural Circle Atlas (Painted Once, Zero Fetch)
//    R = main inner filigree lines      G = main inner optical halo glow
//    B = counter-rotating outer ring    A = outer ring optical halo glow
// ============================================================================
let sharedCircleAtlas = null;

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

function drawGlyph(ctx, x, y, s, idx) {
  ctx.save();
  ctx.translate(x, y);
  const g = idx % 8;
  ctx.beginPath();
  if (g === 0) {
    ctx.moveTo(0, -s); ctx.lineTo(0, s);
    ctx.moveTo(-s * 0.62, -s * 0.30); ctx.lineTo(0, -s); ctx.lineTo(s * 0.62, -s * 0.30);
    ctx.moveTo(-s * 0.50, s * 0.44); ctx.lineTo(s * 0.50, s * 0.44);
  } else if (g === 1) {
    ctx.moveTo(0, -s * 0.90); ctx.lineTo(s * 0.60, 0); ctx.lineTo(0, s * 0.90); ctx.lineTo(-s * 0.60, 0); ctx.closePath();
    ctx.moveTo(0, -s * 0.90); ctx.lineTo(0, s * 0.90);
  } else if (g === 2) {
    ctx.moveTo(-s * 0.58, -s * 0.84); ctx.lineTo(s * 0.58, -s * 0.84);
    ctx.moveTo(0, -s * 0.84); ctx.lineTo(0, s * 0.84);
    ctx.moveTo(-s * 0.48, s * 0.16); ctx.lineTo(s * 0.48, -s * 0.24);
  } else if (g === 3) {
    ctx.arc(0, 0, s * 0.50, 0, TAU);
    ctx.moveTo(0, -s); ctx.lineTo(0, s);
  } else if (g === 4) {
    ctx.moveTo(-s * 0.60, s * 0.78); ctx.lineTo(0, -s * 0.90); ctx.lineTo(s * 0.60, s * 0.78);
    ctx.moveTo(-s * 0.46, s * 0.22); ctx.lineTo(s * 0.46, s * 0.22);
  } else if (g === 5) {
    ctx.moveTo(-s * 0.52, -s * 0.80); ctx.lineTo(s * 0.52, s * 0.80);
    ctx.moveTo(s * 0.52, -s * 0.80); ctx.lineTo(-s * 0.52, s * 0.80);
    ctx.moveTo(-s * 0.65, 0); ctx.lineTo(s * 0.65, 0);
  } else if (g === 6) {
    ctx.moveTo(-s * 0.54, -s * 0.84); ctx.lineTo(-s * 0.54, s * 0.84);
    ctx.moveTo(-s * 0.54, -s * 0.14); ctx.lineTo(s * 0.56, -s * 0.80);
    ctx.moveTo(-s * 0.24, 0); ctx.lineTo(s * 0.56, s * 0.84);
  } else {
    ctx.moveTo(0, -s * 0.92); ctx.lineTo(s * 0.58, s * 0.76); ctx.lineTo(-s * 0.58, s * 0.76); ctx.closePath();
    ctx.moveTo(0, -s * 0.92); ctx.lineTo(0, s * 0.76);
  }
  ctx.stroke();
  ctx.restore();
}

function drawCellLayers(pattern, cellSize) {
  const S = cellSize;
  const C = S * 0.5;
  const R = S * 0.435; // generous 13% margin so bilinear/mipmaps never bleed across cells

  const mainC = document.createElement('canvas');
  mainC.width = mainC.height = S;
  const m = mainC.getContext('2d');
  m.lineCap = 'round';
  m.lineJoin = 'round';
  m.strokeStyle = '#fff';
  m.fillStyle = '#fff';

  const outerC = document.createElement('canvas');
  outerC.width = outerC.height = S;
  const o = outerC.getContext('2d');
  o.lineCap = 'round';
  o.lineJoin = 'round';
  o.strokeStyle = '#fff';
  o.fillStyle = '#fff';

  const scaleLW = (w) => Math.max(1.2, w * (S / 512));

  if (pattern === 0) {
    // 0: SOLAR — 8-point Manhwa solar star, 4 cardinal medallions, 44 solar glyphs, segmented outer ring
    m.lineWidth = scaleLW(3.0);
    m.beginPath(); m.arc(C, C, R * 0.90, 0, TAU); m.stroke();
    m.lineWidth = scaleLW(1.8);
    m.beginPath(); m.arc(C, C, R * 0.76, 0, TAU); m.stroke();
    m.beginPath(); m.arc(C, C, R * 0.73, 0, TAU); m.stroke();
    m.beginPath(); m.arc(C, C, R * 0.50, 0, TAU); m.stroke();
    m.beginPath(); m.arc(C, C, R * 0.45, 0, TAU); m.stroke();

    // Solar rune band
    m.lineWidth = scaleLW(1.9);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU;
      m.save();
      m.translate(C + Math.cos(a) * R * 0.83, C + Math.sin(a) * R * 0.83);
      m.rotate(a + Math.PI * 0.5);
      drawGlyph(m, 0, 0, R * 0.036, i * 5 + 1);
      m.restore();
    }

    // Two rotated squares (8-point frame)
    m.lineWidth = scaleLW(2.2);
    for (let k = 0; k < 2; k++) {
      m.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + (k * Math.PI) / 4;
        const x = C + Math.cos(a) * R * 0.73;
        const y = C + Math.sin(a) * R * 0.73;
        if (i === 0) m.moveTo(x, y); else m.lineTo(x, y);
      }
      m.closePath(); m.stroke();
    }

    // 4 cardinal star medallions
    const medDist = R * 0.60, medR = R * 0.115;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU - Math.PI * 0.5;
      const mx = C + Math.cos(a) * medDist, my = C + Math.sin(a) * medDist;
      m.save();
      m.globalCompositeOperation = 'destination-out';
      m.beginPath(); m.arc(mx, my, medR, 0, TAU); m.fill();
      m.restore();
      m.lineWidth = scaleLW(2.4);
      m.beginPath(); m.arc(mx, my, medR, 0, TAU); m.stroke();
      m.lineWidth = scaleLW(1.9);
      strokeStar(m, mx, my, medR * 0.74, medR * 0.24, 4, a);
      m.stroke();
    }

    // Center 8-point & 4-point solar stars
    m.lineWidth = scaleLW(2.2);
    strokeStar(m, C, C, R * 0.68, R * 0.15, 8, Math.PI / 8); m.stroke();
    m.lineWidth = scaleLW(3.2);
    strokeStar(m, C, C, R * 0.52, R * 0.14, 4, -Math.PI * 0.5); m.stroke();
    m.lineWidth = scaleLW(2.4);
    m.beginPath(); m.arc(C, C, R * 0.14, 0, TAU); m.stroke();

    // Outer counter-rotating ring + ticks
    o.lineWidth = scaleLW(2.5);
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * TAU + 0.08, a1 = ((i + 1) / 8) * TAU - 0.08;
      o.beginPath(); o.arc(C, C, R * 0.99, a0, a1); o.stroke();
      const am = (i / 8) * TAU;
      o.beginPath(); o.arc(C + Math.cos(am) * R * 0.99, C + Math.sin(am) * R * 0.99, scaleLW(3.2), 0, TAU); o.fill();
    }
    o.lineWidth = scaleLW(1.5);
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      const r0 = R * 0.915, r1 = R * (i % 6 === 0 ? 1.03 : 0.965);
      o.beginPath();
      o.moveTo(C + Math.cos(a) * r0, C + Math.sin(a) * r0);
      o.lineTo(C + Math.cos(a) * r1, C + Math.sin(a) * r1);
      o.stroke();
    }
  } else if (pattern === 1) {
    // 1: FROST / ARCANE — 6-point hexagram crystal lattice, 6 medallions, 48 arcane glyphs
    m.lineWidth = scaleLW(3.0);
    m.beginPath(); m.arc(C, C, R * 0.90, 0, TAU); m.stroke();
    m.lineWidth = scaleLW(1.9);
    m.beginPath(); m.arc(C, C, R * 0.77, 0, TAU); m.stroke();
    m.beginPath(); m.arc(C, C, R * 0.74, 0, TAU); m.stroke();
    m.beginPath(); m.arc(C, C, R * 0.51, 0, TAU); m.stroke();
    m.beginPath(); m.arc(C, C, R * 0.46, 0, TAU); m.stroke();

    // Arcane rune band
    m.lineWidth = scaleLW(1.9);
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * TAU;
      m.save();
      m.translate(C + Math.cos(a) * R * 0.835, C + Math.sin(a) * R * 0.835);
      m.rotate(a + Math.PI * 0.5);
      drawGlyph(m, 0, 0, R * 0.036, i * 3 + 2);
      m.restore();
    }

    // Hexagram (two interlocking triangles)
    m.lineWidth = scaleLW(2.3);
    for (let k = 0; k < 2; k++) {
      m.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + (k * Math.PI) / 3 - Math.PI * 0.5;
        const x = C + Math.cos(a) * R * 0.74;
        const y = C + Math.sin(a) * R * 0.74;
        if (i === 0) m.moveTo(x, y); else m.lineTo(x, y);
      }
      m.closePath(); m.stroke();
    }

    // 6 star medallions
    const medDist = R * 0.61, medR = R * 0.115;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU - Math.PI * 0.5;
      const mx = C + Math.cos(a) * medDist, my = C + Math.sin(a) * medDist;
      m.save();
      m.globalCompositeOperation = 'destination-out';
      m.beginPath(); m.arc(mx, my, medR, 0, TAU); m.fill();
      m.restore();
      m.lineWidth = scaleLW(2.3);
      m.beginPath(); m.arc(mx, my, medR, 0, TAU); m.stroke();
      m.lineWidth = scaleLW(1.8);
      strokeStar(m, mx, my, medR * 0.74, medR * 0.28, 5, a);
      m.stroke();
    }

    // Center 6-point crystalline star
    m.lineWidth = scaleLW(3.2);
    strokeStar(m, C, C, R * 0.54, R * 0.16, 6, -Math.PI * 0.5); m.stroke();
    m.lineWidth = scaleLW(2.0);
    strokeStar(m, C, C, R * 0.38, R * 0.12, 6, -Math.PI * 0.5 + Math.PI / 6); m.stroke();
    m.lineWidth = scaleLW(2.4);
    m.beginPath(); m.arc(C, C, R * 0.14, 0, TAU); m.stroke();

    // Outer counter-rotating ring (12 segments + star dots)
    o.lineWidth = scaleLW(2.5);
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * TAU + 0.06, a1 = ((i + 1) / 12) * TAU - 0.06;
      o.beginPath(); o.arc(C, C, R * 0.99, a0, a1); o.stroke();
      const am = (i / 12) * TAU;
      o.beginPath(); o.arc(C + Math.cos(am) * R * 0.99, C + Math.sin(am) * R * 0.99, scaleLW(3.0), 0, TAU); o.fill();
    }
    o.lineWidth = scaleLW(1.5);
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      const r0 = R * 0.915, r1 = R * (i % 4 === 0 ? 1.03 : 0.96);
      o.beginPath();
      o.moveTo(C + Math.cos(a) * r0, C + Math.sin(a) * r0);
      o.lineTo(C + Math.cos(a) * r1, C + Math.sin(a) * r1);
      o.stroke();
    }
  } else if (pattern === 2) {
    // 2: WATER — Flowing concentric tide rings, 6 wave crescents, clean 4-point hydro compass
    m.lineWidth = scaleLW(3.0);
    m.beginPath(); m.arc(C, C, R * 0.89, 0, TAU); m.stroke();
    m.lineWidth = scaleLW(1.8);
    m.beginPath(); m.arc(C, C, R * 0.78, 0, TAU); m.stroke();
    m.beginPath(); m.arc(C, C, R * 0.52, 0, TAU); m.stroke();

    // 6 graceful overlapping wave arcs
    m.lineWidth = scaleLW(2.5);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const cx = C + Math.cos(a) * R * 0.44;
      const cy = C + Math.sin(a) * R * 0.44;
      m.beginPath(); m.arc(cx, cy, R * 0.34, a - 1.15, a + 1.15); m.stroke();
      // Small droplet accent on outer band
      const dx = C + Math.cos(a + Math.PI / 6) * R * 0.835;
      const dy = C + Math.sin(a + Math.PI / 6) * R * 0.835;
      m.beginPath(); m.arc(dx, dy, scaleLW(4.5), 0, TAU); m.fill();
    }

    // Center 4-point hydro diamond star
    m.lineWidth = scaleLW(3.0);
    strokeStar(m, C, C, R * 0.48, R * 0.14, 4, -Math.PI * 0.5); m.stroke();
    m.lineWidth = scaleLW(2.0);
    m.beginPath(); m.arc(C, C, R * 0.18, 0, TAU); m.stroke();

    // Outer counter-rotating fluid arc segments
    o.lineWidth = scaleLW(2.6);
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * TAU + 0.12, a1 = ((i + 1) / 6) * TAU - 0.12;
      o.beginPath(); o.arc(C, C, R * 0.99, a0, a1); o.stroke();
      const am = (i / 6) * TAU;
      o.beginPath(); o.arc(C + Math.cos(am) * R * 0.99, C + Math.sin(am) * R * 0.99, scaleLW(3.6), 0, TAU); o.fill();
    }
  } else {
    // 3: MINIMAL — Clean plain double luminous ring + 4 cardinal diamond points (zero busy runes)
    m.lineWidth = scaleLW(3.4);
    m.beginPath(); m.arc(C, C, R * 0.86, 0, TAU); m.stroke();
    m.lineWidth = scaleLW(2.2);
    m.beginPath(); m.arc(C, C, R * 0.74, 0, TAU); m.stroke();

    // 4 sharp cardinal diamond points
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU - Math.PI * 0.5;
      m.save();
      m.translate(C + Math.cos(a) * R * 0.86, C + Math.sin(a) * R * 0.86);
      m.rotate(a + Math.PI * 0.5);
      m.beginPath();
      m.moveTo(0, -R * 0.14);
      m.lineTo(R * 0.045, 0);
      m.lineTo(0, R * 0.14);
      m.lineTo(-R * 0.045, 0);
      m.closePath();
      m.fill();
      m.restore();
    }

    // Subtle counter-rotating outer hairline arcs
    o.lineWidth = scaleLW(2.2);
    for (let i = 0; i < 4; i++) {
      const a0 = (i / 4) * TAU + 0.22, a1 = ((i + 1) / 4) * TAU - 0.22;
      o.beginPath(); o.arc(C, C, R * 0.97, a0, a1); o.stroke();
    }
  }

  // Bake double-blur optical glow for both layers (gives lush aura even with Bloom OFF!)
  const makeGlow = (src) => {
    const gc = document.createElement('canvas');
    gc.width = gc.height = S;
    const g = gc.getContext('2d');
    if ('filter' in g) {
      g.filter = `blur(${(S * 0.008).toFixed(1)}px)`;
      g.drawImage(src, 0, 0);
      g.filter = `blur(${(S * 0.024).toFixed(1)}px)`;
      g.globalAlpha = 0.88;
      g.drawImage(src, 0, 0);
      g.drawImage(src, 0, 0);
    } else {
      g.shadowColor = '#fff';
      g.shadowBlur = S * 0.016; g.drawImage(src, 0, 0);
      g.shadowBlur = S * 0.042; g.drawImage(src, 0, 0);
    }
    return gc;
  };

  return {
    mainLine: m.getImageData(0, 0, S, S).data,
    mainGlow: makeGlow(mainC).getContext('2d').getImageData(0, 0, S, S).data,
    outerLine: o.getImageData(0, 0, S, S).data,
    outerGlow: makeGlow(outerC).getContext('2d').getImageData(0, 0, S, S).data,
  };
}

function getSharedCircleAtlas() {
  if (sharedCircleAtlas) return sharedCircleAtlas;
  const CELL = 512;
  const ATLAS = CELL * 2; // 1024x1024 (4 MB GPU RAM)
  const data = new Uint8Array(ATLAS * ATLAS * 4);
  const offsets = [[0, 0], [CELL, 0], [0, CELL], [CELL, CELL]];

  for (let p = 0; p < 4; p++) {
    const layers = drawCellLayers(p, CELL);
    const [ox, oy] = offsets[p];
    for (let y = 0; y < CELL; y++) {
      const dstRow = (oy + y) * ATLAS;
      const srcRow = y * CELL;
      for (let x = 0; x < CELL; x++) {
        const si = (srcRow + x) * 4 + 3; // alpha channel of white-drawn canvas
        const di = (dstRow + ox + x) * 4;
        data[di]     = layers.mainLine[si];
        data[di + 1] = layers.mainGlow[si];
        data[di + 2] = layers.outerLine[si];
        data[di + 3] = layers.outerGlow[si];
      }
    }
  }

  const tex = new THREE.DataTexture(data, ATLAS, ATLAS, THREE.RGBAFormat);
  tex.flipY = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  sharedCircleAtlas = tex;
  return tex;
}

function buildUnitQuadGeo() {
  const pos = new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]);
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

// ============================================================================
// 2. Shared Instanced Circle Shader (1 Draw Call, Premul No-Bloom-Safe)
// ============================================================================
const CIRCLE_VS = /* glsl */`
attribute vec4 iCenter; // xyz: world pos, w: radius (m)
attribute vec4 iAxis;   // xyz: unit facing normal, w: spin (rad)
attribute vec4 iState;  // x: alpha (0..1), y: open/pop (0..1.2), z: flare (0..2), w: dissolve (0..1)
attribute vec4 iMeta;   // x: styleId (0..4), y: seed, z: openSweep (0..1), w: unused
varying vec2 vP;        // local -1..+1
varying vec4 vState;
varying vec2 vMeta;     // x: styleId, y: seed
varying float vSpin, vSweep, vDist;
${VFX_BASIS_GLSL}
void main() {
  if (iState.x <= 0.004 || iCenter.w <= 0.01 || iState.y <= 0.004 || iState.w >= 0.996) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 right, up;
  vfxBasisFromDir(iAxis.xyz, right, up);
  vec2 q = position.xy * (iCenter.w * 2.0 * iState.y);
  vec3 wp = iCenter.xyz + right * q.x + up * q.y;

  vP = position.xy * 2.0; // -1..+1
  vState = iState;
  vMeta = iMeta.xy;
  vSpin = iAxis.w;
  vSweep = iMeta.z;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const CIRCLE_FS = /* glsl */`
#define NSTYLES 5
uniform sampler2D uAtlas;
uniform vec3 uCore[NSTYLES];
uniform vec3 uMain[NSTYLES];
uniform vec3 uDeep[NSTYLES];
uniform vec3 uBack[NSTYLES];
uniform float uBackA[NSTYLES];
uniform float uPattern[NSTYLES];
uniform vec3 uFog;
uniform float uFogD, uTime, uDay;
varying vec2 vP;
varying vec4 vState;
varying vec2 vMeta;
varying float vSpin, vSweep, vDist;
${VFX_BASIS_GLSL}
${VFX_NOISE_GLSL}
${VFX_DISSOLVE_GLSL}
${VFX_EDGE_GLSL}

vec2 cellUv(float pat, vec2 p) {
  float col = mod(pat, 2.0);
  float row = floor(pat * 0.5);
  vec2 local = clamp(p * 0.5 + 0.5, vec2(0.01), vec2(0.99));
  return (vec2(col, row) + local) * 0.5;
}

void main() {
  float r = length(vP);
  if (r >= 0.99) discard;

  int sid = int(clamp(vMeta.x + 0.5, 0.0, float(NSTYLES - 1)));
  vec3 coreC = uCore[0], mainC = uMain[0], deepC = uDeep[0], backC = uBack[0];
  float backAmt = uBackA[0], pat = uPattern[0];
  // Static unrolled palette select (WebGL1-safe on all mobile GPUs)
  if (sid == 1)      { coreC = uCore[1]; mainC = uMain[1]; deepC = uDeep[1]; backC = uBack[1]; backAmt = uBackA[1]; pat = uPattern[1]; }
  else if (sid == 2) { coreC = uCore[2]; mainC = uMain[2]; deepC = uDeep[2]; backC = uBack[2]; backAmt = uBackA[2]; pat = uPattern[2]; }
  else if (sid == 3) { coreC = uCore[3]; mainC = uMain[3]; deepC = uDeep[3]; backC = uBack[3]; backAmt = uBackA[3]; pat = uPattern[3]; }
  else if (sid == 4) { coreC = uCore[4]; mainC = uMain[4]; deepC = uDeep[4]; backC = uBack[4]; backAmt = uBackA[4]; pat = uPattern[4]; }

  float alpha = vState.x;
  float flare = vState.z;
  float dissolve = vState.w;
  float edgeFeather = 1.0 - smoothstep(0.91, 0.99, r);

  // Dual counter-rotating samples from the single packed 2x2 atlas
  vec2 pMain  = vfxRot2(vP,  vSpin);
  vec2 pOuter = vfxRot2(vP, -vSpin * 1.45);
  vec4 tMain  = texture2D(uAtlas, cellUv(pat, pMain));
  vec4 tOuter = texture2D(uAtlas, cellUv(pat, pOuter));

  // Radial draw-in reveal when opening (0 -> 1)
  float ang = r > 1e-4 ? atan(vP.y, vP.x) : 0.0;
  float openMask = vSweep >= 0.99 ? 1.0 : smoothstep(0.0, 0.14, vSweep * 1.15 - r * 0.85);

  // Shared FBM directional dissolve when closing (erodes outer rim inward w/ bright ember seam!)
  float nVal = vfxFbm3(pMain * 3.8 + vec2(vMeta.y * 13.7, -uTime * 0.6));
  float erodeMask = 1.0;
  float erodeSeam = 0.0;
  if (dissolve > 0.005) {
    float radialBias = clamp(1.12 - r * 0.45, 0.25, 1.0);
    erodeMask = vfxErode(radialBias, nVal, dissolve, 0.18);
    erodeSeam = vfxErodeEdge(radialBias, nVal, dissolve, 0.14);
  }

  float mask = openMask * erodeMask * edgeFeather * alpha;
  if (mask <= 0.005 && erodeSeam <= 0.01) discard;

  float pulse = 0.93 + 0.07 * sin(uTime * 7.2 + r * 6.0 + vMeta.y * 6.283);
  float rawLine = max(tMain.r, tOuter.b * 0.95);
  float line = rawLine > 1e-3 ? clamp(pow(max(rawLine, 1e-4), 0.68) * 1.28, 0.0, 1.0) * mask : 0.0;
  float rawGlow = clamp(tMain.g * 0.78 + tOuter.a * 0.66, 0.0, 1.35);
  float glow = rawGlow > 1e-3 ? pow(clamp(rawGlow, 1e-4, 1.0), 1.22) * (0.76 + 0.24 * pulse) * mask : 0.0;

  // Optional emergence flare (4-pt + 8-pt subtle star flash when a spell fires through)
  if (flare > 0.01) {
    float rays4 = pow(max(1e-4, abs(cos(ang * 2.0 - vSpin * 0.6))), 16.0);
    float rays8 = pow(max(1e-4, abs(cos(ang * 4.0 + vSpin * 0.5))), 20.0) * 0.42;
    float coreDot = exp(-r * r * 16.0);
    float rayEnv = (1.0 - smoothstep(0.10, 0.88, r)) * flare * mask;
    glow += (coreDot * 0.55 + (rays4 + rays8) * 0.46) * rayEnv;
    line = clamp(line + coreDot * 0.48 * rayEnv, 0.0, 1.0);
  }

  // Sizzling bright dissolve rim along the active erosion edge
  float seamBoost = erodeSeam * edgeFeather * alpha * (tMain.g + tMain.r + 0.35);
  line = clamp(line + seamBoost * 0.65, 0.0, 1.0);
  glow += seamBoost * 0.70;

  // Stroke-hugging SDR contrast bed (NO muddy filled disc: open gaps stay clear over grass & sky!)
  float discSoft = (1.0 - smoothstep(0.78, 0.94, r)) * 0.18;
  float strokeBed = clamp(rawGlow * 0.95 + rawLine * 0.65, 0.0, 1.0);
  float backA = (discSoft + strokeBed * 0.82) * backAmt * mix(0.28, 0.78, uDay) * mask;

  // Restrained HDR boost (1.28x core) so Bloom ON adds crisp polish without blowout,
  // while Bloom OFF stays crisp, gleaming, and legible on every background!
  vec4 outCol = vfxPremulLuminous(
    backC, backA,
    coreC * 1.28, mainC * 1.18, line,
    deepC * 1.04, glow,
    uDay
  );
  if (outCol.a <= 0.006) discard;

  outCol.rgb = vfxFogPremul(outCol.rgb, outCol.a, uFog, uFogD, vDist);
  gl_FragColor = outCol;
}`;

// ============================================================================
// 3. Factory
// ============================================================================
export function createVfxMagicCircle({
  fog = { colour: new THREE.Color(0xc7d2de), density: 0.0045 },
  night = false,
  seed = 20261206,
} = {}) {
  let rngState = (seed >>> 0) || 1;
  const rand = () => {
    rngState = (rngState + 0x6D2B79F5) | 0;
    let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const object = new THREE.Group();
  object.name = 'vfx-magic-circle';

  const atlasTex = getSharedCircleAtlas();
  const fogCol = fog && fog.colour
    ? (fog.colour.isColor ? fog.colour.clone() : new THREE.Color(fog.colour))
    : new THREE.Color(0xc7d2de);

  const uTime = { value: 0 };
  const uFog = { value: fogCol };
  const uFogD = { value: fog && fog.density !== undefined ? fog.density : 0.0045 };
  const uDay = { value: night ? 0.0 : 1.0 };

  const geo = new THREE.InstancedBufferGeometry().copy(buildUnitQuadGeo());
  const aCenter = new Float32Array(MAX_CIRCLES * 4);
  const aAxis   = new Float32Array(MAX_CIRCLES * 4);
  const aState  = new Float32Array(MAX_CIRCLES * 4);
  const aMeta   = new Float32Array(MAX_CIRCLES * 4);
  const attrCenter = new THREE.InstancedBufferAttribute(aCenter, 4);
  const attrAxis   = new THREE.InstancedBufferAttribute(aAxis, 4);
  const attrState  = new THREE.InstancedBufferAttribute(aState, 4);
  const attrMeta   = new THREE.InstancedBufferAttribute(aMeta, 4);
  geo.setAttribute('iCenter', attrCenter);
  geo.setAttribute('iAxis', attrAxis);
  geo.setAttribute('iState', attrState);
  geo.setAttribute('iMeta', attrMeta);
  geo.instanceCount = 0;

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTex },
      uCore: { value: STYLE_LIST.map((s) => hexVec3(s.core)) },
      uMain: { value: STYLE_LIST.map((s) => hexVec3(s.main)) },
      uDeep: { value: STYLE_LIST.map((s) => hexVec3(s.deep)) },
      uBack: { value: STYLE_LIST.map((s) => hexVec3(s.back)) },
      uBackA: { value: STYLE_LIST.map((s) => s.backA) },
      uPattern: { value: STYLE_LIST.map((s) => s.pattern) },
      uFog,
      uFogD,
      uTime,
      uDay,
    },
    vertexShader: CIRCLE_VS,
    fragmentShader: CIRCLE_FS,
    side: THREE.DoubleSide,
    ...VFX_PREMUL_BLEND,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.userData.noGrade = true;
  object.add(mesh);

  const warmCam = new THREE.PerspectiveCamera(48, 1, 0.15, 200);
  warmCam.updateMatrixWorld();

  // Active state: persistent handles, timed bursts, and immediate per-frame stamps
  const handles = [];
  const bursts = [];
  const immediates = [];

  /** Open a persistent magic circle handle (`set`, `pulse`, `close`, `kill`). */
  function open({
    pos = [0, 1, 0],
    normal = [0, 0, 1],
    radius = 0.75,
    style = 'solar',
    spin = rand() * TAU,
    spinRate = 0.72,
    openDur = 0.16,
    flare = 0.15,
  } = {}) {
    const rec = {
      px: Array.isArray(pos) ? pos[0] : pos.x,
      py: Array.isArray(pos) ? pos[1] : pos.y,
      pz: Array.isArray(pos) ? pos[2] : pos.z,
      nx: Array.isArray(normal) ? normal[0] : normal.x,
      ny: Array.isArray(normal) ? normal[1] : normal.y,
      nz: Array.isArray(normal) ? normal[2] : normal.z,
      radius,
      styleId: styleIdOf(style),
      spin,
      spinRate,
      openDur: Math.max(0.02, openDur),
      t: 0,
      alpha: 1,
      flare,
      pulseFlare: 0,
      pulseKick: 0,
      closing: false,
      closeT: 0,
      closeDur: 0.28,
      seed: rand(),
      alive: true,
    };
    handles.push(rec);

    return {
      get alive() { return rec.alive; },
      set(opts = {}) {
        if (!rec.alive) return;
        if (opts.pos) {
          rec.px = Array.isArray(opts.pos) ? opts.pos[0] : opts.pos.x;
          rec.py = Array.isArray(opts.pos) ? opts.pos[1] : opts.pos.y;
          rec.pz = Array.isArray(opts.pos) ? opts.pos[2] : opts.pos.z;
        }
        if (opts.normal) {
          rec.nx = Array.isArray(opts.normal) ? opts.normal[0] : opts.normal.x;
          rec.ny = Array.isArray(opts.normal) ? opts.normal[1] : opts.normal.y;
          rec.nz = Array.isArray(opts.normal) ? opts.normal[2] : opts.normal.z;
        }
        if (opts.radius !== undefined) rec.radius = opts.radius;
        if (opts.style !== undefined) rec.styleId = styleIdOf(opts.style);
        if (opts.alpha !== undefined) rec.alpha = opts.alpha;
        if (opts.flare !== undefined) rec.flare = opts.flare;
        if (opts.spin !== undefined) rec.spin = opts.spin;
      },
      pulse(strength = 1.0) {
        if (!rec.alive) return;
        rec.pulseFlare = Math.max(rec.pulseFlare, strength);
        rec.pulseKick = Math.max(rec.pulseKick, 0.14 * strength);
      },
      close(fadeDur = 0.28) {
        if (!rec.alive || rec.closing) return;
        rec.closing = true;
        rec.closeT = 0;
        rec.closeDur = Math.max(0.05, fadeDur);
      },
      kill() {
        rec.alive = false;
      },
    };
  }

  /** Spawn a fire-and-forget timed magic circle (auto open, hold/expand, noise dissolve). */
  function spawn({
    pos = [0, 0.06, 0],
    normal = [0, 1, 0],
    r0 = 0.85,
    r1 = r0,
    style = 'solar',
    duration = 0.90,
    openDur = 0.14,
    closeDur = 0.30,
    spin = rand() * TAU,
    spinRate = 0.85,
    flare = 0.45,
  } = {}) {
    if (bursts.length >= MAX_CIRCLES) bursts.shift();
    bursts.push({
      px: Array.isArray(pos) ? pos[0] : pos.x,
      py: Array.isArray(pos) ? pos[1] : pos.y,
      pz: Array.isArray(pos) ? pos[2] : pos.z,
      nx: Array.isArray(normal) ? normal[0] : normal.x,
      ny: Array.isArray(normal) ? normal[1] : normal.y,
      nz: Array.isArray(normal) ? normal[2] : normal.z,
      r0,
      r1,
      styleId: styleIdOf(style),
      t: 0,
      dur: Math.max(0.10, duration),
      openDur: Math.max(0.03, openDur),
      closeDur: Math.max(0.06, closeDur),
      spin,
      spinRate,
      flare,
      seed: rand(),
    });
  }

  /** Immediate per-frame stamp for callers managing their own timeline. */
  function draw({
    pos = [0, 1, 0],
    normal = [0, 0, 1],
    radius = 0.75,
    style = 'frost',
    spin = 0,
    alpha = 1,
    open: openSweep = 1,
    pop = 1,
    flare = 0,
    dissolve = 0,
    seed: instSeed = 0.37,
  } = {}) {
    if (alpha <= 0.004 || radius <= 0.01 || immediates.length >= MAX_CIRCLES) return;
    immediates.push({
      pos, normal, radius, styleId: styleIdOf(style), spin, alpha, openSweep, pop, flare, dissolve, seed: instSeed,
    });
  }

  function update(dt) {
    uTime.value += dt;
    let count = 0;

    const pushSlot = (px, py, pz, r, nx, ny, nz, spin, alpha, pop, flare, dissolve, styleId, sVal, sweep) => {
      if (count >= MAX_CIRCLES || alpha <= 0.004 || r <= 0.01 || dissolve >= 0.995) return;
      const j = (count++) * 4;
      aCenter[j] = px; aCenter[j + 1] = py; aCenter[j + 2] = pz; aCenter[j + 3] = r;
      aAxis[j] = nx;   aAxis[j + 1] = ny;   aAxis[j + 2] = nz;   aAxis[j + 3] = spin;
      aState[j] = alpha; aState[j + 1] = pop; aState[j + 2] = flare; aState[j + 3] = dissolve;
      aMeta[j] = styleId; aMeta[j + 1] = sVal; aMeta[j + 2] = sweep; aMeta[j + 3] = 0;
    };

    // 1) Persistent handles
    for (let i = handles.length - 1; i >= 0; i--) {
      const h = handles[i];
      if (!h.alive) { handles.splice(i, 1); continue; }
      h.t += dt;
      h.spin += h.spinRate * dt;
      h.pulseFlare = Math.max(0, h.pulseFlare - dt * 3.8);
      h.pulseKick = Math.max(0, h.pulseKick - dt * 1.2);
      let dissolve = 0;
      let fadeA = 1;
      if (h.closing) {
        h.closeT += dt;
        const cu = clamp(h.closeT / h.closeDur, 0, 1);
        if (cu >= 1) { h.alive = false; handles.splice(i, 1); continue; }
        dissolve = cu;
        fadeA = 1.0 - smoothstep(0.65, 1.0, cu);
      }
      const ou = clamp(h.t / h.openDur, 0, 1);
      const pop = (0.68 + 0.32 * smoothstep(0, 1, ou) + 0.06 * Math.sin(ou * Math.PI)) * (1.0 + h.pulseKick);
      pushSlot(
        h.px, h.py, h.pz, h.radius,
        h.nx, h.ny, h.nz, h.spin,
        h.alpha * smoothstep(0, 0.35, ou) * fadeA,
        pop,
        h.flare + h.pulseFlare,
        dissolve,
        h.styleId, h.seed, ou,
      );
    }

    // 2) Timed one-shot bursts
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.t += dt;
      if (b.t >= b.dur) { bursts.splice(i, 1); continue; }
      const u = b.t / b.dur;
      const ou = clamp(b.t / b.openDur, 0, 1);
      const closeStart = Math.max(b.openDur, b.dur - b.closeDur);
      const dissolve = b.t > closeStart ? clamp((b.t - closeStart) / Math.max(0.04, b.dur - closeStart), 0, 1) : 0;
      const r = lerp(b.r0, b.r1, smoothstep(0.0, 0.58, u));
      const pop = 0.66 + 0.34 * smoothstep(0, 1, ou) + 0.05 * Math.sin(ou * Math.PI);
      const alpha = smoothstep(0, 0.35, ou) * (1.0 - smoothstep(0.65, 1.0, dissolve));
      const flare = b.flare * (1.0 - u * 0.55);
      pushSlot(
        b.px, b.py, b.pz, r,
        b.nx, b.ny, b.nz, b.spin + b.t * b.spinRate,
        alpha, pop, flare, dissolve,
        b.styleId, b.seed, ou,
      );
    }

    // 3) Immediate per-frame stamps (consumed once)
    for (let i = 0; i < immediates.length; i++) {
      const m = immediates[i];
      const px = Array.isArray(m.pos) ? m.pos[0] : m.pos.x;
      const py = Array.isArray(m.pos) ? m.pos[1] : m.pos.y;
      const pz = Array.isArray(m.pos) ? m.pos[2] : m.pos.z;
      const nx = Array.isArray(m.normal) ? m.normal[0] : m.normal.x;
      const ny = Array.isArray(m.normal) ? m.normal[1] : m.normal.y;
      const nz = Array.isArray(m.normal) ? m.normal[2] : m.normal.z;
      pushSlot(px, py, pz, m.radius, nx, ny, nz, m.spin, m.alpha, m.pop, m.flare, m.dissolve, m.styleId, m.seed, m.openSweep);
    }
    immediates.length = 0;

    geo.instanceCount = count;
    mesh.visible = count > 0;
    object.visible = count > 0;
    if (count > 0) {
      attrCenter.needsUpdate = true;
      attrAxis.needsUpdate = true;
      attrState.needsUpdate = true;
      attrMeta.needsUpdate = true;
    }
  }

  function clear() {
    for (const h of handles) h.alive = false;
    handles.length = 0;
    bursts.length = 0;
    immediates.length = 0;
    geo.instanceCount = 0;
    mesh.visible = false;
    object.visible = false;
  }

  function warm(renderer) {
    if (!renderer) return;
    const wasObj = object.visible;
    const wasMesh = mesh.visible;
    const wasIC = geo.instanceCount;
    object.visible = true;
    mesh.visible = true;
    aCenter[0] = 0; aCenter[1] = -20; aCenter[2] = 0; aCenter[3] = 0.01;
    aAxis[0] = 0;   aAxis[1] = 1;     aAxis[2] = 0;   aAxis[3] = 0;
    aState[0] = 0.01; aState[1] = 1;  aState[2] = 0;  aState[3] = 0;
    aMeta[0] = 0;   aMeta[1] = 0;     aMeta[2] = 1;   aMeta[3] = 0;
    geo.instanceCount = 1;
    attrCenter.needsUpdate = attrAxis.needsUpdate = attrState.needsUpdate = attrMeta.needsUpdate = true;
    renderer.initTexture(atlasTex);
    renderer.compile(object, warmCam);
    geo.instanceCount = wasIC;
    mesh.visible = wasMesh;
    object.visible = wasObj;
  }

  return {
    object,
    ready: Promise.resolve(),
    isReady: () => true,
    isActive: () => handles.length > 0 || bursts.length > 0 || immediates.length > 0 || geo.instanceCount > 0,
    styles: Object.keys(CIRCLE_STYLES),
    open,
    spawn,
    draw,
    update,
    setFog({ colour, density } = {}) {
      if (colour !== undefined) uFog.value.copy(colour.isColor ? colour : new THREE.Color(colour));
      if (density !== undefined) uFogD.value = density;
    },
    setNight(isNight) {
      uDay.value = isNight ? 0.0 : 1.0;
    },
    clear,
    warm,
  };
}
