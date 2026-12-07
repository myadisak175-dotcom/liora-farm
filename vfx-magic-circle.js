/* ==========================================================================
   vfx-magic-circle.js  —  Unified Painted Magic Circle Kit (Studio Ghibli Family)
   (7 Dec 2026: central shared magic circle system replacing every duplicated
    per-skill circle canvas & shader across `vfx-gym.html`. Painted as ONE
    cohesive gouache / brush-stroke family per user choice ข — weighted
    calligraphic strokes, painted petals/medallions, lush watercolor wash, and
    plain rune-free parry rings — built on `vfx-shader-chunks.js`.)

   One job: render and animate ALL magic circles across elements in ONE single
   batched instanced draw call (0 draws / 0 tris when idle, 0 shader
   recompilations in play), plus a shared terrain-draped disc (`createDraped`)
   for large ground-hugging ultimates like `vfx-sunfall.js`. Reads crisply and
   painterly BOTH with `✨ บลูม` OFF (as in `index.html`) and ON, across Dark,
   Light, and Hill Village stages.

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

     // 2) Fire-and-forget timed circle (fireball casts, ground seals, volleys):
     circles.spawn({ pos, normal: [0, 1, 0], r0: 0.9, r1: 1.2, style: 'solar', duration: 0.9 });

     // 3) Immediate per-frame stamp (ice sigil fan, parry drill circles):
     circles.draw({ pos, normal, radius, style: 'parry', spin, alpha, open, pop, flare, dissolve });

     // 4) Terrain-draped grand ground circle (e.g. vfx-sunfall.js):
     const disc = circles.createDraped({ heightAt, segments: 56, style: 'sunfall' });
     disc.lay(cx, cz, radius * 1.22, 0.05);
     disc.set({ time, reveal, energy, burn, radius, groundY, visible });

     // Each frame (call AFTER skills that use `.draw(...)`):
     circles.update(dt, camera);
     circles.setFog({ colour, density });
     circles.setNight(isNight);
     circles.clear();

   Built-in styles (`CIRCLE_STYLES`):
     'solar'   — Painted golden-vermilion sun-petal gouache seal (Fireball / Solar Pillars)
     'frost'   — Painted sapphire medallion disc + 6-petal frost flower (Ice Sigil / Volley)
     'water'   — Painted calligraphic wave-crest arcs + 4-petal hydro bloom
     'arcane'  — Painted amethyst medallion seal
     'parry'   — Plain luminous magenta-orchid ring + clean hex focus (NO runes!)
     'sunfall' — Grand molten painted sun-seal (used by `createDraped` & instanced)
     'minimal' — Plain warm golden brush-ring (NO runes!)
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
// a fog's colour as the gym's skills hand it on: a THREE.Color, a number (0xrrggbb) or [r, g, b]
const toColour = (c, fallback = 0xc7d2de) => {
  if (c && c.isColor) return c.clone();
  if (Array.isArray(c)) return new THREE.Color(c[0], c[1], c[2]);
  return new THREE.Color(c ?? fallback);
};
const hexVec3 = (h) => {
  const c = new THREE.Color(h);
  return new THREE.Vector3(c.r, c.g, c.b);
};

// Unified painted Studio Ghibli style table (pattern 0..3 atlas quadrant + balanced SDR/HDR colors)
// Tuned so painted strokes + translucent watercolor wash read richly EVEN WITH BLOOM OFF!
export const CIRCLE_STYLES = Object.freeze({
  solar:   { id: 0, pattern: 0, core: '#fffbe8', main: '#ffb048', deep: '#e83e18', back: '#3a0b07', wash: 0.44 },
  frost:   { id: 1, pattern: 1, core: '#f4feff', main: '#64dcff', deep: '#1870ec', back: '#092258', wash: 0.62 },
  water:   { id: 2, pattern: 2, core: '#f2ffff', main: '#52e6f0', deep: '#0e8aa8', back: '#062a3a', wash: 0.46 },
  arcane:  { id: 3, pattern: 1, core: '#fef4ff', main: '#d890ff', deep: '#8230e8', back: '#200a3c', wash: 0.56 },
  parry:   { id: 4, pattern: 3, core: '#fff4ff', main: '#ff5ee8', deep: '#9c20cc', back: '#14062c', wash: 0.50 },
  sunfall: { id: 5, pattern: 0, core: '#fff7d4', main: '#ff9a2e', deep: '#db2a0c', back: '#380904', wash: 0.58 },
  minimal: { id: 6, pattern: 3, core: '#fff9ef', main: '#ffbe66', deep: '#e64e2a', back: '#280b0a', wash: 0.28 },
});

const STYLE_LIST = [
  CIRCLE_STYLES.solar,
  CIRCLE_STYLES.frost,
  CIRCLE_STYLES.water,
  CIRCLE_STYLES.arcane,
  CIRCLE_STYLES.parry,
  CIRCLE_STYLES.sunfall,
  CIRCLE_STYLES.minimal,
];

function styleIdOf(name) {
  if (typeof name === 'number') return clamp(name | 0, 0, STYLE_LIST.length - 1);
  return (CIRCLE_STYLES[name] || CIRCLE_STYLES.solar).id;
}

// ============================================================================
// 1. Cached 1024x1024 2x2 Painted Gouache Circle Atlas (Zero Network Fetch)
//    R = weighted painted brush strokes & crests
//    G = lush translucent watercolor disc / medallion wash + soft glow
//    B = counter-rotating tapered calligraphic outer brush-ring
//    A = outer brush rim glow
// ============================================================================
let sharedCircleAtlas = null;

/** Filled calligraphic arc that swells smoothly in the middle and tapers to pointed tips. */
function fillTaperedArc(ctx, cx, cy, rad, a0, a1, wMax, wMin = 0.8, steps = 28) {
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = a0 + (a1 - a0) * t;
    const swell = Math.sin(t * Math.PI);
    const w = wMin + (wMax - wMin) * Math.pow(swell, 0.72);
    const r = rad + w * 0.5;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const a = a0 + (a1 - a0) * t;
    const swell = Math.sin(t * Math.PI);
    const w = wMin + (wMax - wMin) * Math.pow(swell, 0.72);
    const r = rad - w * 0.5;
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

/** Painted organic petal / flame tongue pointing outward along angle `a` from `r0` to `r1`. */
function fillPetal(ctx, cx, cy, a, r0, r1, halfW) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(a);
  const len = r1 - r0;
  ctx.beginPath();
  ctx.moveTo(r0, 0);
  ctx.bezierCurveTo(r0 + len * 0.28, -halfW, r0 + len * 0.72, -halfW * 0.62, r1, 0);
  ctx.bezierCurveTo(r0 + len * 0.72, halfW * 0.62, r0 + len * 0.28, halfW, r0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Painted concave 4-point star jewel / sparkle diamond. */
function fillStarJewel(ctx, x, y, rOut, rIn, points = 4, rot = -Math.PI * 0.5) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? rOut : rIn;
    const a = rot + (i * Math.PI) / points;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

/** Weighted painted ring band (solid annulus with organic brush presence). */
function strokePaintedRing(ctx, cx, cy, rad, width) {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, TAU);
  ctx.stroke();
}

/** Clean painted regular polygon ring (used by plain parry circle — no runes). */
function strokePolygon(ctx, cx, cy, rad, sides, width, rot = 0) {
  ctx.lineWidth = width;
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * TAU;
    const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
}

function drawCellLayers(pattern, cellSize) {
  const S = cellSize;
  const C = S * 0.5;
  const R = S * 0.43; // generous 14% margin so mipmaps/bilinear never touch cell borders
  const px = (w) => Math.max(1.5, w * (S / 512));

  const mainC = document.createElement('canvas');
  mainC.width = mainC.height = S;
  const m = mainC.getContext('2d');
  m.lineCap = 'round'; m.lineJoin = 'round';
  m.strokeStyle = '#fff'; m.fillStyle = '#fff';

  const washC = document.createElement('canvas');
  washC.width = washC.height = S;
  const w = washC.getContext('2d');
  w.fillStyle = '#fff';

  const outerC = document.createElement('canvas');
  outerC.width = outerC.height = S;
  const o = outerC.getContext('2d');
  o.lineCap = 'round'; o.lineJoin = 'round';
  o.strokeStyle = '#fff'; o.fillStyle = '#fff';

  if (pattern === 0) {
    // ------------------------------------------------------------------
    // 0: SOLAR / SUNFALL — Painted gouache sun-petal seal (NO thin lines!)
    // ------------------------------------------------------------------
    // Soft warm watercolor disc wash (rich ring band + warm center sun-glow)
    const gw = w.createRadialGradient(C, C, R * 0.04, C, C, R * 0.96);
    gw.addColorStop(0.00, 'rgba(255,255,255,0.52)');
    gw.addColorStop(0.36, 'rgba(255,255,255,0.22)');
    gw.addColorStop(0.68, 'rgba(255,255,255,0.36)');
    gw.addColorStop(0.86, 'rgba(255,255,255,0.48)');
    gw.addColorStop(1.00, 'rgba(255,255,255,0.00)');
    w.fillStyle = gw;
    w.beginPath(); w.arc(C, C, R * 0.96, 0, TAU); w.fill();

    // Bold painted primary ring & inner sanctuary ring
    strokePaintedRing(m, C, C, R * 0.82, px(7.2));
    strokePaintedRing(m, C, C, R * 0.46, px(5.0));
    strokePaintedRing(m, C, C, R * 0.16, px(4.2));

    // 4 grand cardinal painted sun-petals + 4 warm alternating flame-drops
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU - Math.PI * 0.5;
      fillPetal(m, C, C, a, R * 0.44, R * 0.80, R * 0.095);
      // Carve crisp inner highlight jewel on each cardinal petal via subtle wash boost
      const mx = C + Math.cos(a) * R * 0.62, my = C + Math.sin(a) * R * 0.62;
      w.fillStyle = 'rgba(255,255,255,0.48)';
      w.beginPath(); w.arc(mx, my, R * 0.12, 0, TAU); w.fill();

      // Diagonal painted solar lozenge & ember pearl
      const ad = a + Math.PI * 0.25;
      fillPetal(m, C, C, ad, R * 0.48, R * 0.74, R * 0.055);
      fillStarJewel(m, C + Math.cos(ad) * R * 0.82, C + Math.sin(ad) * R * 0.82, px(11), px(4.5), 4, ad);
    }

    // Center painted 8-petal sunburst flower
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU - Math.PI * 0.5;
      fillPetal(m, C, C, a, R * 0.14, R * (i % 2 === 0 ? 0.43 : 0.34), R * (i % 2 === 0 ? 0.062 : 0.044));
    }

    // Outer counter-rotating calligraphic flame-brush arcs (8 sweeping crescents + ember beads)
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * TAU + 0.08;
      const a1 = ((i + 1) / 8) * TAU - 0.10;
      fillTaperedArc(o, C, C, R * 0.955, a0, a1, px(9.0), px(1.6));
      const am = (i / 8) * TAU;
      o.beginPath();
      o.arc(C + Math.cos(am) * R * 0.955, C + Math.sin(am) * R * 0.955, px(5.2), 0, TAU);
      o.fill();
    }
  } else if (pattern === 1) {
    // ------------------------------------------------------------------
    // 1: FROST / ARCANE — Lush painted sapphire medallion disc + frost flower
    //    (Preserves the filled sapphire medallion feel in Ghibli gouache!)
    // ------------------------------------------------------------------
    // Rich translucent sapphire gouache disc fill inside the seal
    const gw = w.createRadialGradient(C, C, R * 0.02, C, C, R * 0.94);
    gw.addColorStop(0.00, 'rgba(255,255,255,0.68)');
    gw.addColorStop(0.35, 'rgba(255,255,255,0.44)');
    gw.addColorStop(0.76, 'rgba(255,255,255,0.52)');
    gw.addColorStop(0.89, 'rgba(255,255,255,0.34)');
    gw.addColorStop(1.00, 'rgba(255,255,255,0.00)');
    w.fillStyle = gw;
    w.beginPath(); w.arc(C, C, R * 0.94, 0, TAU); w.fill();

    // Bold painted sapphire frame rings (weighted brush bands)
    strokePaintedRing(m, C, C, R * 0.83, px(7.8));
    strokePaintedRing(m, C, C, R * 0.45, px(4.6));

    // Soft painted hexagonal petal bridge connecting the 6 medallions
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * TAU - Math.PI * 0.5 + 0.18;
      const a1 = ((i + 1) / 6) * TAU - Math.PI * 0.5 - 0.18;
      fillTaperedArc(m, C, C, R * 0.65, a0, a1, px(6.0), px(1.5));
    }

    // 6 lush painted circular medallions with bright jewel centers
    const medDist = R * 0.635, medR = R * 0.128;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU - Math.PI * 0.5;
      const mx = C + Math.cos(a) * medDist, my = C + Math.sin(a) * medDist;
      // Rich filled gouache glow inside each medallion
      w.fillStyle = 'rgba(255,255,255,0.72)';
      w.beginPath(); w.arc(mx, my, medR * 0.96, 0, TAU); w.fill();
      // Clean breathing cutout on main layer so medallion ring stands out crisply
      m.save();
      m.globalCompositeOperation = 'destination-out';
      m.beginPath(); m.arc(mx, my, medR * 0.94, 0, TAU); m.fill();
      m.restore();
      strokePaintedRing(m, mx, my, medR, px(5.2));
      fillStarJewel(m, mx, my, medR * 0.62, medR * 0.24, 4, a);
    }

    // Bold painted 6-petal glacial crystal flower in the center
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU - Math.PI * 0.5;
      fillPetal(m, C, C, a, R * 0.09, R * 0.44, R * 0.072);
    }
    fillStarJewel(m, C, C, R * 0.17, R * 0.085, 6, -Math.PI * 0.5);

    // Outer counter-rotating tapered glacial crescent brush-arcs (6 graceful sweeps + frost pearls)
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * TAU + 0.11;
      const a1 = ((i + 1) / 6) * TAU - 0.11;
      fillTaperedArc(o, C, C, R * 0.96, a0, a1, px(8.8), px(1.8));
      const am = (i / 6) * TAU;
      fillStarJewel(o, C + Math.cos(am) * R * 0.96, C + Math.sin(am) * R * 0.96, px(9.5), px(4.0), 4, am);
    }
  } else if (pattern === 2) {
    // ------------------------------------------------------------------
    // 2: WATER — Flowing calligraphic wave-brush arcs + hydro lotus bloom
    // ------------------------------------------------------------------
    const gw = w.createRadialGradient(C, C, R * 0.04, C, C, R * 0.95);
    gw.addColorStop(0.00, 'rgba(255,255,255,0.48)');
    gw.addColorStop(0.42, 'rgba(255,255,255,0.24)');
    gw.addColorStop(0.76, 'rgba(255,255,255,0.42)');
    gw.addColorStop(1.00, 'rgba(255,255,255,0.00)');
    w.fillStyle = gw;
    w.beginPath(); w.arc(C, C, R * 0.95, 0, TAU); w.fill();

    strokePaintedRing(m, C, C, R * 0.82, px(6.8));
    strokePaintedRing(m, C, C, R * 0.48, px(4.4));

    // 6 flowing tapered calligraphic wave arcs + painted water-drop pearls
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      fillTaperedArc(m, C, C, R * 0.65, a - 0.36, a + 0.36, px(8.5), px(1.4));
      const dpA = a + Math.PI / 6;
      const dx = C + Math.cos(dpA) * R * 0.66, dy = C + Math.sin(dpA) * R * 0.66;
      m.beginPath(); m.arc(dx, dy, px(7.0), 0, TAU); m.fill();
    }

    // Center painted 4-petal hydro lotus + droplet ring
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU - Math.PI * 0.5;
      fillPetal(m, C, C, a, R * 0.12, R * 0.45, R * 0.085);
    }
    strokePaintedRing(m, C, C, R * 0.15, px(4.2));

    // Outer counter-rotating fluid brush crescents
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * TAU + 0.14;
      const a1 = ((i + 1) / 6) * TAU - 0.14;
      fillTaperedArc(o, C, C, R * 0.96, a0, a1, px(8.2), px(1.6));
      const am = (i / 6) * TAU;
      o.beginPath();
      o.arc(C + Math.cos(am) * R * 0.96, C + Math.sin(am) * R * 0.96, px(5.6), 0, TAU);
      o.fill();
    }
  } else {
    // ------------------------------------------------------------------
    // 3: PARRY / MINIMAL — Plain painted luminous ring + clean hex focus
    //    (ZERO RUNES, ZERO GLYPHS, ZERO STARS — matches hex-parry rule!)
    // ------------------------------------------------------------------
    const gw = w.createRadialGradient(C, C, R * 0.02, C, C, R * 0.96);
    gw.addColorStop(0.00, 'rgba(255,255,255,0.42)');
    gw.addColorStop(0.55, 'rgba(255,255,255,0.34)');
    gw.addColorStop(0.84, 'rgba(255,255,255,0.46)');
    gw.addColorStop(1.00, 'rgba(255,255,255,0.00)');
    w.fillStyle = gw;
    w.beginPath(); w.arc(C, C, R * 0.96, 0, TAU); w.fill();

    // Clean inner painted focus ring + 2 smooth nested painted hexagons (no runes!)
    strokePaintedRing(m, C, C, R * 0.78, px(5.2));
    strokePolygon(m, C, C, R * 0.74, 6, px(5.6), 0);
    strokePolygon(m, C, C, R * 0.44, 6, px(4.6), Math.PI / 6);

    // Smooth bold painted outer ring (rotates cleanly against the inner hex)
    strokePaintedRing(o, C, C, R * 0.92, px(8.2));
    for (let i = 0; i < 4; i++) {
      const a0 = (i / 4) * TAU + 0.18;
      const a1 = ((i + 1) / 4) * TAU - 0.18;
      fillTaperedArc(o, C, C, R * 0.985, a0, a1, px(4.8), px(1.2));
    }
  }

  // Extract red-channel helper + smooth gouache optical halo
  const blurLayer = (src, r1, a1, r2, a2, extraSrc = null, extraAlpha = 0) => {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    if (extraSrc && extraAlpha > 0) {
      g.globalAlpha = extraAlpha;
      g.filter = `blur(${Math.max(1, Math.round(r1 * 0.8))}px)`;
      g.drawImage(extraSrc, 0, 0);
    }
    g.globalAlpha = a1;
    g.filter = `blur(${Math.max(1, r1)}px)`;
    g.drawImage(src, 0, 0);
    g.globalAlpha = a2;
    g.filter = `blur(${Math.max(1, r2)}px)`;
    g.drawImage(src, 0, 0);
    g.filter = 'none';
    return g.getImageData(0, 0, S, S).data;
  };

  const mainPix = m.getImageData(0, 0, S, S).data;
  const mainGlowPix = blurLayer(mainC, Math.round(px(4.5)), 0.78, Math.round(px(13)), 0.42, washC, 0.88);
  const outerPix = o.getImageData(0, 0, S, S).data;
  const outerGlowPix = blurLayer(outerC, Math.round(px(4.5)), 0.80, Math.round(px(12)), 0.44);

  const n = S * S;
  const mainLine = new Uint8Array(n);
  const mainGlow = new Uint8Array(n);
  const outerLine = new Uint8Array(n);
  const outerGlow = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * 4 + 3; // alpha channel carries antialiased stroke & gouache intensity
    mainLine[i] = mainPix[p];
    mainGlow[i] = mainGlowPix[p];
    outerLine[i] = outerPix[p];
    outerGlow[i] = outerGlowPix[p];
  }
  return { mainLine, mainGlow, outerLine, outerGlow };
}

function getSharedCircleAtlas() {
  if (sharedCircleAtlas) return sharedCircleAtlas;
  const CELL = 512;
  const ATLAS = CELL * 2;
  const data = new Uint8Array(ATLAS * ATLAS * 4);

  for (let pat = 0; pat < 4; pat++) {
    const layers = drawCellLayers(pat, CELL);
    const ox = (pat % 2) * CELL;
    const oy = ((pat >> 1) & 1) * CELL;
    for (let y = 0; y < CELL; y++) {
      const srcRow = y * CELL;
      const dstRow = (oy + y) * ATLAS;
      for (let x = 0; x < CELL; x++) {
        const si = srcRow + x;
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
// 2. Shared Instanced Painted Circle Shader (1 Draw Call, Bloom OFF + ON Safe)
// ============================================================================
const NSTYLES = STYLE_LIST.length;

const CIRCLE_VS = /* glsl */`
attribute vec4 iCenter; // xyz: world pos, w: radius (m)
attribute vec4 iAxis;   // xyz: unit facing normal, w: spin (rad)
attribute vec4 iState;  // x: alpha (0..1), y: pop scale (0..1.3), z: flare/charge (0..2), w: dissolve (0..1)
attribute vec4 iMeta;   // x: styleId (0..6), y: seed, z: openSweep (0..1), w: unused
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

  vP = position.xy * 2.0;
  vState = iState;
  vMeta = iMeta.xy;
  vSpin = iAxis.w;
  vSweep = iMeta.z;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const CIRCLE_FS = /* glsl */`
#define NSTYLES ${NSTYLES}
uniform sampler2D uAtlas;
uniform vec3 uCore[NSTYLES];
uniform vec3 uMain[NSTYLES];
uniform vec3 uDeep[NSTYLES];
uniform vec3 uBack[NSTYLES];
uniform float uWash[NSTYLES];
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
  float washAmt = uWash[0], pat = uPattern[0];
  if (sid == 1)      { coreC = uCore[1]; mainC = uMain[1]; deepC = uDeep[1]; backC = uBack[1]; washAmt = uWash[1]; pat = uPattern[1]; }
  else if (sid == 2) { coreC = uCore[2]; mainC = uMain[2]; deepC = uDeep[2]; backC = uBack[2]; washAmt = uWash[2]; pat = uPattern[2]; }
  else if (sid == 3) { coreC = uCore[3]; mainC = uMain[3]; deepC = uDeep[3]; backC = uBack[3]; washAmt = uWash[3]; pat = uPattern[3]; }
  else if (sid == 4) { coreC = uCore[4]; mainC = uMain[4]; deepC = uDeep[4]; backC = uBack[4]; washAmt = uWash[4]; pat = uPattern[4]; }
  else if (sid == 5) { coreC = uCore[5]; mainC = uMain[5]; deepC = uDeep[5]; backC = uBack[5]; washAmt = uWash[5]; pat = uPattern[5]; }
  else if (sid == 6) { coreC = uCore[6]; mainC = uMain[6]; deepC = uDeep[6]; backC = uBack[6]; washAmt = uWash[6]; pat = uPattern[6]; }

  float alpha = vState.x;
  float flare = vState.z;
  float dissolve = vState.w;
  float edgeFeather = 1.0 - smoothstep(0.90, 0.99, r);

  // Dual counter-rotating painted brush samples from the single 2x2 gouache atlas
  vec2 pMain  = vfxRot2(vP,  vSpin);
  vec2 pOuter = vfxRot2(vP, -vSpin * 1.35);
  vec4 tMain  = texture2D(uAtlas, cellUv(pat, pMain));
  vec4 tOuter = texture2D(uAtlas, cellUv(pat, pOuter));

  // Subtle organic gouache brush grain so painted strokes feel hand-painted, never flat digital plastic
  float grain = 0.86 + 0.24 * vfxNoise2(pMain * 7.5 + vec2(vMeta.y * 9.1, uTime * 0.25));

  // Radial draw-in reveal when opening (0 -> 1)
  float ang = r > 1e-4 ? atan(vP.y, vP.x) : 0.0;
  float openMask = vSweep >= 0.99 ? 1.0 : smoothstep(0.0, 0.16, vSweep * 1.16 - r * 0.84);

  // Shared FBM directional dissolve when closing (erodes with sizzling luminous seam!)
  float nVal = vfxFbm3(pMain * 3.6 + vec2(vMeta.y * 13.7, -uTime * 0.55));
  float erodeMask = 1.0;
  float erodeSeam = 0.0;
  if (dissolve > 0.005) {
    float radialBias = clamp(1.12 - r * 0.44, 0.24, 1.0);
    erodeMask = vfxErode(radialBias, nVal, dissolve, 0.18);
    erodeSeam = vfxErodeEdge(radialBias, nVal, dissolve, 0.15);
  }

  float mask = openMask * erodeMask * edgeFeather * alpha;
  if (mask <= 0.005 && erodeSeam <= 0.01) discard;

  float pulse = 0.94 + 0.06 * sin(uTime * 6.5 + r * 5.0 + vMeta.y * 6.283);

  // Weighted painted strokes (R + B): rich pigmented body with gleaming bright core ridge
  float rawStroke = max(tMain.r, tOuter.b * 0.94);
  float stroke = rawStroke > 1e-3 ? clamp(pow(max(rawStroke, 1e-4), 0.78) * 1.18 * grain, 0.0, 1.0) * mask : 0.0;

  // Lush translucent watercolor wash & gouache glow (G + A)
  float rawWash = clamp(tMain.g * 0.88 + tOuter.a * 0.58, 0.0, 1.35);
  float glow = rawWash > 1e-3 ? pow(clamp(rawWash, 1e-4, 1.0), 1.08) * (0.78 + 0.22 * pulse) * mask : 0.0;

  // Optional emergence / charge heart glow (for parry charge-up & spear emergence)
  if (flare > 0.01) {
    float coreDot = exp(-r * r * 12.0);
    float rays4 = sid == 4 ? 0.0 : pow(max(1e-4, abs(cos(ang * 2.0 - vSpin * 0.5))), 14.0) * 0.36;
    float rayEnv = (1.0 - smoothstep(0.12, 0.88, r)) * flare * mask;
    glow += (coreDot * 0.68 + rays4) * rayEnv;
    stroke = clamp(stroke + coreDot * 0.52 * rayEnv, 0.0, 1.0);
  }

  // Sizzling bright dissolve rim along the active erosion edge
  float seamBoost = erodeSeam * edgeFeather * alpha * (rawWash + rawStroke + 0.35);
  stroke = clamp(stroke + seamBoost * 0.62, 0.0, 1.0);
  glow += seamBoost * 0.68;

  // Painterly translucent gouache bed (richer sapphire/elemental body on filled medallion styles,
  // crisp stroke-hugging contrast on open styles; reads vividly on grass & sky with Bloom OFF!)
  float washCover = clamp(rawWash * 0.88 + rawStroke * 0.45, 0.0, 1.0);
  float backA = washCover * washAmt * mix(0.42, 0.84, uDay) * mask;
  vec3 bedCol = mix(backC, deepC * 0.62, 0.42 * washCover);

  vec4 outCol = vfxPremulLuminous(
    bedCol, backA,
    coreC * 1.24, mainC * 1.14, stroke,
    deepC * 1.02, glow * 0.92,
    uDay
  );
  if (outCol.a <= 0.006) discard;

  outCol.rgb = vfxFogPremul(outCol.rgb, outCol.a, uFog, uFogD, vDist);
  gl_FragColor = outCol;
}`;

// ============================================================================
// 2B. Shared Terrain-Draped Painted Circle Shader (for grand ground ultimates
//     like `vfx-sunfall.js` — uses the EXACT SAME painted atlas & shader chunks!)
// ============================================================================
const DRAPED_VS = /* glsl */`
uniform float uExt;
varying vec2 vP;
varying vec3 vW;
varying float vDist;
void main() {
  vP = (uv - 0.5) * 2.0 * uExt;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vec4 mv = viewMatrix * wp;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const DRAPED_FS = /* glsl */`
uniform sampler2D uAtlas;
uniform vec3 uCore, uMain, uDeep, uBack, uFog;
uniform float uPattern, uWash, uExt, uTime, uDay, uFogD;
uniform float uReveal, uEnergy, uBurn, uR, uGroundY;
varying vec2 vP;
varying vec3 vW;
varying float vDist;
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
  vec2 p = vP / max(uExt, 1e-4); // normalized -1..+1 inside the painted atlas cell
  float r = length(vP);          // 0..uExt (1.0 = nominal radius, up to ~1.22 for outer glow)
  if (r >= uExt) discard;

  // Subtle parallax depth between inner & outer painted layers so the grand ground seal feels monumental
  vec3 V = normalize(cameraPosition - vW);
  vec2 par = V.xz / max(V.y, 0.45) / max(uR, 1.0);
  vec2 pMain  = vfxRot2(p - par * 0.24,  uTime * 0.18);
  vec2 pOuter = vfxRot2(p,              -uTime * 0.14);

  vec4 tMain  = texture2D(uAtlas, cellUv(uPattern, pMain));
  vec4 tOuter = texture2D(uAtlas, cellUv(uPattern, pOuter));

  float grain = 0.85 + 0.25 * vfxFbm3(p * 3.4 + vec2(uTime * 0.14, -uTime * 0.09));
  float rawStroke = max(tMain.r, tOuter.b * 0.94);
  float stroke = rawStroke > 1e-3 ? clamp(pow(max(rawStroke, 1e-4), 0.76) * 1.24 * grain, 0.0, 1.0) : 0.0;
  float rawWash = clamp(tMain.g * 0.90 + tOuter.a * 0.64, 0.0, 1.35);

  // Subtle molten vein warmth across the painted gouache wash
  float veins = 1.0 - abs(vfxFbm3(p * 3.8 + vec2(uTime * 0.12, -uTime * 0.08)) * 2.0 - 1.0);
  float fill = rawWash * 0.62 + veins * veins * veins * 0.34 * (1.0 - smoothstep(0.84, 1.05, r));

  // Outward radial reveal from center with bright molten leading front
  float rv = 1.0 - smoothstep(uReveal - 0.08, uReveal, r);
  float fd = (r - uReveal + 0.02) / 0.045;
  float front = exp(-fd * fd) * (1.0 - smoothstep(1.02, 1.18, uReveal));

  // Center-outward FBM ember burn-out once the ultimate lands
  float burnAt = uBurn * 1.32 - 0.05;
  float bField = vfxFbm3(p * 4.2 + vec2(7.3, -3.1)) * 0.34 + r * 0.78;
  float alive = smoothstep(burnAt - 0.10, burnAt, bField);
  float seam = (1.0 - smoothstep(0.0, 0.09, bField - burnAt)) * alive * step(0.001, uBurn);

  // Soft outer rim + cliff-height cutoff so it never smears up vertical cliffs
  float edge = (1.0 - smoothstep(uExt * 0.88, uExt * 0.99, r))
             * (1.0 - smoothstep(1.3, 2.6, abs(vW.y - uGroundY)));
  float mask = rv * alive * edge;
  if (mask <= 0.005 && front * edge <= 0.005) discard;

  float eBoost = 0.62 + 0.30 * uEnergy;
  float backA = clamp(fill * uWash * mix(0.46, 0.78, uDay), 0.0, 0.68) * mask;
  vec3 bedCol = mix(uBack, uDeep * 0.56, 0.44);
  float petalShade = 0.48 + 0.42 * grain * (0.65 + 0.35 * veins);
  float litStroke = clamp((stroke * petalShade * eBoost + seam * 0.85) * mask + front * edge * 0.95, 0.0, 1.0);
  float litGlow = (fill * 0.78 * eBoost + seam * 0.88) * mask + front * edge * 0.85;

  vec4 outCol = vfxPremulLuminous(
    bedCol, backA,
    uCore * (1.06 + 0.16 * uEnergy), uMain * (1.12 + 0.16 * uEnergy), litStroke,
    uDeep * (1.04 + 0.16 * uEnergy), litGlow,
    uDay
  );
  if (outCol.a <= 0.006) discard;
  outCol.rgb = vfxFogPremul(outCol.rgb, outCol.a, uFog, uFogD, vDist);
  gl_FragColor = outCol;
}`;

function buildDrapedDiscGeo(segments = 56) {
  const N = segments;
  const pos = new Float32Array((N + 1) * (N + 1) * 3);
  const uv = new Float32Array((N + 1) * (N + 1) * 2);
  const idx = [];
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const k = j * (N + 1) + i;
      uv[k * 2] = i / N;
      uv[k * 2 + 1] = j / N;
    }
  }
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i;
      idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.userData.N = N;
  return g;
}

// ============================================================================
// 3. Factory
// ============================================================================
export function createVfxMagicCircle({
  fog = { colour: new THREE.Color(0xc7d2de), density: 0.0045 },
  night = false,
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
  object.name = 'vfx-magic-circle';

  const atlasTex = getSharedCircleAtlas();
  const baseGeo = buildUnitQuadGeo();
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', baseGeo.attributes.position);
  geo.setAttribute('uv', baseGeo.attributes.uv);
  geo.setIndex(baseGeo.index);
  geo.instanceCount = 0;

  const aCenter = new Float32Array(MAX_CIRCLES * 4);
  const aAxis   = new Float32Array(MAX_CIRCLES * 4);
  const aState  = new Float32Array(MAX_CIRCLES * 4);
  const aMeta   = new Float32Array(MAX_CIRCLES * 4);
  const bCenter = new THREE.InstancedBufferAttribute(aCenter, 4).setUsage(THREE.DynamicDrawUsage);
  const bAxis   = new THREE.InstancedBufferAttribute(aAxis, 4).setUsage(THREE.DynamicDrawUsage);
  const bState  = new THREE.InstancedBufferAttribute(aState, 4).setUsage(THREE.DynamicDrawUsage);
  const bMeta   = new THREE.InstancedBufferAttribute(aMeta, 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iCenter', bCenter);
  geo.setAttribute('iAxis', bAxis);
  geo.setAttribute('iState', bState);
  geo.setAttribute('iMeta', bMeta);

  const uniforms = {
    uAtlas:   { value: atlasTex },
    uCore:    { value: STYLE_LIST.map((s) => hexVec3(s.core)) },
    uMain:    { value: STYLE_LIST.map((s) => hexVec3(s.main)) },
    uDeep:    { value: STYLE_LIST.map((s) => hexVec3(s.deep)) },
    uBack:    { value: STYLE_LIST.map((s) => hexVec3(s.back)) },
    uWash:    { value: STYLE_LIST.map((s) => s.wash) },
    uPattern: { value: STYLE_LIST.map((s) => s.pattern) },
    uFog:     { value: toColour(fog.colour) },
    uFogD:    { value: fog.density ?? 0.0045 },
    uTime:    { value: 0 },
    uDay:     { value: night ? 0.0 : 1.0 },
  };

  const mat = new THREE.ShaderMaterial({
    vertexShader: CIRCLE_VS,
    fragmentShader: CIRCLE_FS,
    uniforms,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    ...VFX_PREMUL_BLEND,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 22;
  object.add(mesh);

  const managed = [];
  const immediate = [];
  const drapedList = [];
  let simTime = 0;

  function norm3(v, fallbackY = 1) {
    const x = v ? v[0] : 0;
    const y = v ? v[1] : fallbackY;
    const z = v ? v[2] : 0;
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  }

  function open({
    pos = [0, 0.05, 0],
    normal = [0, 1, 0],
    radius = 1.0,
    style = 'solar',
    spin = rand() * TAU,
    spinRate = 0.62,
    openDur = 0.22,
    flare = 0.0,
  } = {}) {
    const [nx, ny, nz] = norm3(normal);
    const entry = {
      kind: 'handle',
      alive: true,
      x: pos[0], y: pos[1], z: pos[2],
      nx, ny, nz,
      r0: radius, r1: radius, radius,
      styleId: styleIdOf(style),
      spin, spinRate,
      age: 0,
      openDur: Math.max(0.02, openDur),
      duration: Infinity,
      closing: false,
      closeAge: 0,
      closeDur: 0.28,
      charge: 1.0,
      flare,
      pulse: 0.0,
      alpha: 1.0,
      seed: rand(),
    };
    managed.push(entry);

    return {
      get alive() { return entry.alive; },
      set(opts = {}) {
        if (!entry.alive) return;
        if (opts.pos) { entry.x = opts.pos[0]; entry.y = opts.pos[1]; entry.z = opts.pos[2]; }
        if (opts.normal) {
          const n = norm3(opts.normal);
          entry.nx = n[0]; entry.ny = n[1]; entry.nz = n[2];
        }
        if (opts.radius !== undefined) entry.radius = opts.radius;
        if (opts.style !== undefined) entry.styleId = styleIdOf(opts.style);
        if (opts.spin !== undefined) entry.spin = opts.spin;
        if (opts.spinRate !== undefined) entry.spinRate = opts.spinRate;
        if (opts.charge !== undefined) entry.charge = clamp(opts.charge, 0, 1);
        if (opts.flare !== undefined) entry.flare = Math.max(0, opts.flare);
        if (opts.alpha !== undefined) entry.alpha = clamp(opts.alpha, 0, 1);
      },
      pulse(strength = 1.0) {
        if (!entry.alive) return;
        entry.pulse = Math.max(entry.pulse, clamp(strength, 0, 2));
        entry.flare = Math.max(entry.flare, clamp(strength, 0, 1.6));
      },
      close(dur = 0.28) {
        if (!entry.alive || entry.closing) return;
        entry.closing = true;
        entry.closeAge = 0;
        entry.closeDur = Math.max(0.04, dur);
      },
      kill() {
        entry.alive = false;
      },
    };
  }

  function spawn({
    pos = [0, 0.05, 0],
    normal = [0, 1, 0],
    r0 = 0.9,
    r1 = r0,
    style = 'solar',
    duration = 0.85,
    openDur = 0.16,
    closeDur = 0.30,
    spin = rand() * TAU,
    spinRate = 0.68,
    flare = 0.0,
    alpha = 1.0,
  } = {}) {
    const [nx, ny, nz] = norm3(normal);
    const total = Math.max(0.08, duration);
    const cDur = clamp(closeDur, 0.04, total * 0.72);
    managed.push({
      kind: 'timed',
      alive: true,
      x: pos[0], y: pos[1], z: pos[2],
      nx, ny, nz,
      r0, r1, radius: r0,
      styleId: styleIdOf(style),
      spin, spinRate,
      age: 0,
      openDur: clamp(openDur, 0.02, total * 0.5),
      duration: total,
      closing: false,
      closeAge: 0,
      closeDur: cDur,
      charge: 1.0,
      flare,
      pulse: 0.0,
      alpha: clamp(alpha, 0, 1),
      seed: rand(),
    });
  }

  function draw({
    pos = [0, 0.05, 0],
    normal = [0, 1, 0],
    radius = 1.0,
    style = 'solar',
    spin = 0,
    alpha = 1.0,
    open: openSweep = 1.0,
    pop = 1.0,
    flare = 0.0,
    dissolve = 0.0,
    seed: sVal = 0.5,
  } = {}) {
    if (alpha <= 0.004 || radius <= 0.01 || pop <= 0.004 || dissolve >= 0.996) return;
    const [nx, ny, nz] = norm3(normal);
    immediate.push({
      x: pos[0], y: pos[1], z: pos[2],
      nx, ny, nz,
      radius,
      styleId: styleIdOf(style),
      spin,
      alpha: clamp(alpha, 0, 1),
      openSweep: clamp(openSweep, 0, 1),
      pop: Math.max(0, pop),
      flare: Math.max(0, flare),
      dissolve: clamp(dissolve, 0, 1),
      seed: sVal,
    });
  }

  /** Creates a terrain-draped ground circle sharing the exact same painted atlas & chunks. */
  function createDraped({
    heightAt = () => 0,
    segments = 56,
    style = 'sunfall',
    ext = 1.22,
    renderOrder = -5,
  } = {}) {
    const st = STYLE_LIST[styleIdOf(style)];
    const dGeo = buildDrapedDiscGeo(segments);
    const dUniforms = {
      uAtlas:   { value: atlasTex },
      uCore:    { value: hexVec3(st.core) },
      uMain:    { value: hexVec3(st.main) },
      uDeep:    { value: hexVec3(st.deep) },
      uBack:    { value: hexVec3(st.back) },
      uPattern: { value: st.pattern },
      uWash:    { value: st.wash },
      uExt:     { value: ext },
      uFog:     { value: uniforms.uFog.value.clone() },
      uFogD:    { value: uniforms.uFogD.value },
      uTime:    { value: 0 },
      uDay:     { value: uniforms.uDay.value },
      uReveal:  { value: 0 },
      uEnergy:  { value: 1 },
      uBurn:    { value: 0 },
      uR:       { value: 6 },
      uGroundY: { value: 0 },
    };
    const dMat = new THREE.ShaderMaterial({
      vertexShader: DRAPED_VS,
      fragmentShader: DRAPED_FS,
      uniforms: dUniforms,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
      ...VFX_PREMUL_BLEND,
    });
    const dMesh = new THREE.Mesh(dGeo, dMat);
    dMesh.frustumCulled = false;
    dMesh.visible = false;
    dMesh.renderOrder = renderOrder;

    const handle = {
      mesh: dMesh,
      uniforms: dUniforms,
      lay(cx, cz, halfSpan, lift = 0.05) {
        const N = dGeo.userData.N;
        const p = dGeo.attributes.position;
        for (let j = 0; j <= N; j++) {
          const dz = (j / N - 0.5) * 2 * halfSpan;
          for (let i = 0; i <= N; i++) {
            const dx = (i / N - 0.5) * 2 * halfSpan;
            const x = cx + dx, z = cz + dz;
            p.setXYZ(j * (N + 1) + i, x, heightAt(x, z) + lift, z);
          }
        }
        p.needsUpdate = true;
        dGeo.computeBoundingSphere();
      },
      set(opts = {}) {
        if (opts.time !== undefined) dUniforms.uTime.value = opts.time;
        if (opts.reveal !== undefined) dUniforms.uReveal.value = opts.reveal;
        if (opts.energy !== undefined) dUniforms.uEnergy.value = opts.energy;
        if (opts.burn !== undefined) dUniforms.uBurn.value = opts.burn;
        if (opts.radius !== undefined) dUniforms.uR.value = opts.radius;
        if (opts.groundY !== undefined) dUniforms.uGroundY.value = opts.groundY;
        if (opts.visible !== undefined) dMesh.visible = !!opts.visible;
      },
      clear() {
        dMesh.visible = false;
        dUniforms.uReveal.value = 0;
        dUniforms.uBurn.value = 0;
      },
    };
    drapedList.push(handle);
    return handle;
  }

  let count = 0;
  function pushSlot(x, y, z, radius, nx, ny, nz, spin, alpha, pop, flare, dissolve, styleId, seedVal, openSweep) {
    if (count >= MAX_CIRCLES) return;
    const j = count * 4;
    aCenter[j] = x; aCenter[j + 1] = y; aCenter[j + 2] = z; aCenter[j + 3] = radius;
    aAxis[j] = nx; aAxis[j + 1] = ny; aAxis[j + 2] = nz; aAxis[j + 3] = spin;
    aState[j] = alpha; aState[j + 1] = pop; aState[j + 2] = flare; aState[j + 3] = dissolve;
    aMeta[j] = styleId; aMeta[j + 1] = seedVal; aMeta[j + 2] = openSweep; aMeta[j + 3] = 0;
    count++;
  }

  function update(dt) {
    const step = Math.max(0, Math.min(dt, 0.08));
    simTime += step;
    uniforms.uTime.value = simTime;
    count = 0;

    for (let i = managed.length - 1; i >= 0; i--) {
      const e = managed[i];
      if (!e.alive) { managed.splice(i, 1); continue; }
      e.age += step;
      e.spin += e.spinRate * step;
      e.pulse = Math.max(0, e.pulse - step * 3.8);
      if (e.kind === 'handle' && e.flare > 0) e.flare = Math.max(0, e.flare - step * 2.8);

      let dissolve = 0.0;
      let fadeA = 1.0;
      if (e.kind === 'timed') {
        if (e.age >= e.duration) { managed.splice(i, 1); continue; }
        const u = e.age / e.duration;
        e.radius = lerp(e.r0, e.r1, smoothstep(0, 0.35, u));
        const rem = e.duration - e.age;
        if (rem < e.closeDur) {
          dissolve = clamp(1 - rem / e.closeDur, 0, 1);
          fadeA = 1 - dissolve * dissolve;
        }
      } else if (e.closing) {
        e.closeAge += step;
        if (e.closeAge >= e.closeDur) { e.alive = false; managed.splice(i, 1); continue; }
        dissolve = clamp(e.closeAge / e.closeDur, 0, 1);
        fadeA = 1 - dissolve * dissolve;
      }

      const openT = clamp(e.age / e.openDur, 0, 1);
      const pop = (0.34 + 0.66 * smoothstep(0, 1, openT)) * (1 + 0.14 * e.pulse);
      const alpha = e.alpha * smoothstep(0, 0.25, openT) * fadeA;
      pushSlot(
        e.x, e.y, e.z, e.radius,
        e.nx, e.ny, e.nz, e.spin,
        alpha, pop, e.flare, dissolve,
        e.styleId, e.seed, openT,
      );
    }

    for (let i = 0; i < immediate.length; i++) {
      const s = immediate[i];
      pushSlot(
        s.x, s.y, s.z, s.radius,
        s.nx, s.ny, s.nz, s.spin,
        s.alpha, s.pop, s.flare, s.dissolve,
        s.styleId, s.seed, s.openSweep,
      );
    }
    immediate.length = 0;

    geo.instanceCount = count;
    mesh.visible = count > 0;
    if (count > 0) {
      bCenter.needsUpdate = true;
      bAxis.needsUpdate = true;
      bState.needsUpdate = true;
      bMeta.needsUpdate = true;
    }
  }

  function setFog(nextFog) {
    if (!nextFog) return;
    if (nextFog.colour) uniforms.uFog.value.copy(toColour(nextFog.colour));
    if (nextFog.density !== undefined) uniforms.uFogD.value = nextFog.density;
    for (const d of drapedList) {
      if (nextFog.colour) d.uniforms.uFog.value.copy(uniforms.uFog.value);
      if (nextFog.density !== undefined) d.uniforms.uFogD.value = nextFog.density;
    }
  }

  function setNight(isNight) {
    const dayVal = isNight ? 0.0 : 1.0;
    uniforms.uDay.value = dayVal;
    for (const d of drapedList) d.uniforms.uDay.value = dayVal;
  }

  function clear() {
    managed.length = 0;
    immediate.length = 0;
    count = 0;
    geo.instanceCount = 0;
    mesh.visible = false;
  }

  function warm(renderer) {
    if (!renderer) return;
    renderer.initTexture(atlasTex);
    const wasVis = mesh.visible;
    const wasCount = geo.instanceCount;
    mesh.visible = true;
    geo.instanceCount = 1;
    aCenter[0] = 0; aCenter[1] = -999; aCenter[2] = 0; aCenter[3] = 1;
    aAxis[0] = 0; aAxis[1] = 1; aAxis[2] = 0; aAxis[3] = 0;
    aState[0] = 1; aState[1] = 1; aState[2] = 0; aState[3] = 0;
    aMeta[0] = 0; aMeta[1] = 0.5; aMeta[2] = 1; aMeta[3] = 0;
    bCenter.needsUpdate = bAxis.needsUpdate = bState.needsUpdate = bMeta.needsUpdate = true;
    const cam = new THREE.PerspectiveCamera();
    renderer.compile(object, cam);
    mesh.visible = wasVis;
    geo.instanceCount = wasCount;
  }

  return {
    object,
    ready: Promise.resolve(true),
    isReady: () => true,
    isActive: () => count > 0 || managed.length > 0 || immediate.length > 0,
    styles: CIRCLE_STYLES,
    open,
    spawn,
    draw,
    createDraped,
    update,
    setFog,
    setNight,
    clear,
    warm,
  };
}
