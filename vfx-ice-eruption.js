/* ==========================================================================
   vfx-ice-eruption.js — Modular 3D Stylized UE5 Ice-Spike & Frozen-Fluid
   Ground Eruption VFX Kit (4 Distinct 3D Crystal Shapes + Continuous Fluid Ice)

   One job: erupt FOUR distinct, hand-sculpted 3D translucent glacial ice
   crystal archetypes out of real sloped game terrain (`heightAt`) over a
   continuous, organic, terrain-conforming frozen-fluid / glacier-flow ground
   sheet (ZERO repeated circular stamps!), ending in Voronoi fracture & 3D
   bouncing crystal shatter breakup!

   4 Distinct 3D Ice Crystal Archetypes (zero cloned monotony):
     - Shape 0 (blade):   Swept curved glacial fang / scimitar ice blade
     - Shape 1 (obelisk): Chunky 6-sided quartz-ice pillar + 2 daughter crystals
     - Shape 2 (needles): Asymmetric 3-needle frost spray cluster
     - Shape 3 (slab):    Broad torn double-peak glacial ice-wall shard

   Continuous Terrain-Conforming Frozen-Fluid Sheet:
     - 40x40 terrain-hugging mesh per eruption sampling heightAt(x, z)
     - 2-stage domain-warped curl-fluid shader: sweeping frozen water currents,
       glossy wet-ice specular sheen, and crisp frost-white liquid shoreline rims

   Usage:
     import { createVfxIceEruption } from './vfx-ice-eruption.js';
     const iceFx = createVfxIceEruption({ heightAt, fog, sunDir, onErupt, onShatter });
     scene.add(iceFx.object);
     iceFx.warm(renderer);
     iceFx.ring(origin, opts);
     iceFx.line(origin, opts);
     iceFx.fan(origin, opts);
     iceFx.crescent(origin, opts);      // opts: scale, yaw, radius, duration; and (6 Dec 2026, for a small crescent swept
                                        // by a hand: each as it always was when not given) arc: [from, to] rad round yaw it
                                        // is swept from and to (+: to the left of yaw; default [-0.62 PI, 0.68 PI]), count:
                                        // how many crystals (30), sweep: s from the first to the last (0.38), hold: s each
                                        // stands before it shatters (duration - 1.6, at least 1.8), tall: times their height;
                                        // and (7 Dec 2026, for her combo's push) mid: true, from the arc's middle out to
                                        // both its ends at once (sweep: s from the middle to an end), leaning away from it
     iceFx.impactCluster(origin, opts);
     iceFx.update(dt, camera);

   Not out of the ground (6 Dec 2026, for her ice combo's thrown crystals, vfx-ice-combo.js: "ทำไม่ ไม่ เอา น้ำแข็ง
   ของเรา มา ใช้ แล้วทำให้สวย": the same crystals, held in the air; nothing above is changed by them):
     const c = iceFx.crystal(pos, opts);   // ONE crystal whose base is at pos (wherever that is): the caller's to hold,
                                           // carry and break. opts: dir (its axis, base to tip), height, rad, roll,
                                           // shape (0..3 the four archetypes; 4 the thrown crystal: pointed at both
                                           // ends, closed all round, for one seen from every side), grow (s to come to
                                           // its size: 0.16), hold (s it stands before it shatters; not given: till
                                           // c.shatter()), shatter (s breaking takes), delay, hero, quiet (true: no
                                           // shards thrown as it appears), shed (false: no vapour or dust off it as
                                           // it stands), shards, flecks (how many it breaks into), bits (times their size)
     c.move(pos, dir, roll);               // carry it (dir, roll: as they were when not given)
     c.shatter(dur);                       // break it now, over dur s
     c.alive                               // false once it is gone
     iceFx.puff(pos, opts);                // the kit's own debris thrown from a point, no crystal: opts shards, flecks,
                                           // vapor (how many of each: 0), dir (the way thrown; none: every way), speed
                                           // [lo, hi] m/s, spread (m/s across dir), lift (m/s up), radius (m they start
                                           // within), size, life (times), kind (flecks: 0 diamonds, 1 streaks, 2 dust;
                                           // none: mixed)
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
// 1. Geometry Builder Helpers + 4 Distinct 3D Ice Crystal Archetypes
//    Every shape has flat per-face cut-ice normals & aMeta(heightU, ridge, facetSeed)
// ============================================================================
function makeFacetBuilder() {
  const pos = [];
  const nor = [];
  const meta = [];

  function tri(a, b, c, ha, hb, hc, seedVal) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    meta.push(ha, 1.0, seedVal, hb, 1.0, seedVal, hc, 1.0, seedVal);
  }

  function loftRings(rings, heights, tipPt, seedOff = 0) {
    const sides = rings[0].length;
    for (let r = 0; r < rings.length - 1; r++) {
      const h0 = heights[r], h1 = heights[r + 1];
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        const fs = ((r * 7 + i * 13 + seedOff) % 19) / 19;
        tri(rings[r][i], rings[r][j], rings[r + 1][j], h0, h0, h1, fs);
        tri(rings[r][i], rings[r + 1][j], rings[r + 1][i], h0, h1, h1, (fs + 0.27) % 1);
      }
    }
    if (tipPt) {
      const top = rings[rings.length - 1];
      const topH = heights[heights.length - 1];
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        const fs = ((i * 17 + 5 + seedOff) % 23) / 23;
        tri(top[i], top[j], tipPt, topH, topH, 1.0, fs);
      }
    }
  }

  function build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aMeta', new THREE.Float32BufferAttribute(meta, 3));
    return g;
  }

  return { tri, loftRings, build };
}

// Helper to add a tilted faceted crystal prism along arbitrary offset & tilt
function addTiltedPrism(fb, { ox = 0, oy = -0.10, oz = 0, tx = 0, tz = 0, len = 0.65, rx = 0.14, rz = 0.14, sides = 5, seedOff = 0 }) {
  const dirL = Math.hypot(tx, 1, tz) || 1;
  const ax = tx / dirL, ay = 1 / dirL, az = tz / dirL;
  let ux = az, uy = 0, uz = -ax;
  const ul = Math.hypot(ux, uz);
  if (ul > 1e-3) { ux /= ul; uz /= ul; } else { ux = 1; uz = 0; }
  const vx = ay * uz - az * uy;
  const vy = az * ux - ax * uz;
  const vz = ax * uy - ay * ux;

  const pt = (localX, localY, localZ) => [
    ox + ux * localX + ax * localY + vx * localZ,
    oy + uy * localX + ay * localY + vy * localZ,
    oz + uz * localX + az * localY + vz * localZ,
  ];

  const ringDef = [
    [0.00, 1.00, 0.00],
    [0.36, 0.92, 0.34],
    [0.72, 0.56, 0.72],
  ];
  const rings = ringDef.map(([f, sc]) => {
    const arr = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU + 0.35;
      arr.push(pt(Math.cos(a) * rx * sc, f * len, Math.sin(a) * rz * sc));
    }
    return arr;
  });
  const tip = pt(rx * 0.12, len, rz * 0.08);
  fb.loftRings(rings, [0.02, 0.35, 0.72], tip, seedOff);
}

/** Shape 0: Swept Curved Glacial Fang / Scimitar Blade (Razor flat shark-fin curve!) */
function buildGlacialBladeGeo() {
  const fb = makeFacetBuilder();
  // Elongated diamond-hex blade cross-section: narrow in X, wide swept blade in Z!
  const profile = [
    [ 0.00,  1.00], // razor leading edge (+Z)
    [ 0.34,  0.22], // right bevel ridge
    [ 0.28, -0.58], // right back bevel
    [ 0.00, -0.95], // trailing notch spine (-Z)
    [-0.28, -0.58], // left back bevel
    [-0.34,  0.22], // left bevel ridge
  ];
  // Curved blade ribs: [y, widthX, chordZ, sweepZ]
  const ribs = [
    [-0.14, 0.24, 0.28,  0.00],
    [ 0.16, 0.22, 0.30,  0.04],
    [ 0.46, 0.17, 0.24,  0.11],
    [ 0.74, 0.10, 0.14,  0.21],
  ];
  const rings = ribs.map(([y, wx, cz, sz]) =>
    profile.map(([px, pz]) => [px * wx, y, sz + pz * cz]),
  );
  const tip = [0.0, 1.00, 0.33];
  fb.loftRings(rings, [0.0, 0.26, 0.54, 0.78], tip, 3);

  // Stepped crystalline notch fin jutting off the back spine!
  addTiltedPrism(fb, { ox: 0.0, oy: 0.04, oz: -0.14, tx: 0.04, tz: -0.45, len: 0.44, rx: 0.08, rz: 0.13, sides: 4, seedOff: 11 });
  return fb.build();
}

/** Shape 1: Chunky Hexagonal Quartz-Ice Obelisk + 2 Daughter Crystal Pillars */
function buildHexCrystalClusterGeo() {
  const fb = makeFacetBuilder();
  // Bold thick 6-sided faceted crystal column with asymmetric bevel crown!
  const angs = [0.0, 1.02, 2.08, 3.16, 4.18, 5.24];
  const rSc  = [1.10, 0.96, 1.08, 0.92, 1.06, 0.98];
  const ribs = [
    [-0.14, 0.32],
    [ 0.24, 0.31],
    [ 0.62, 0.28],
    [ 0.80, 0.20],
  ];
  const rings = ribs.map(([y, r]) =>
    angs.map((a, i) => [Math.cos(a) * r * rSc[i], y + (i % 2 === 0 && y > 0.7 ? 0.05 : 0), Math.sin(a) * r * rSc[i]]),
  );
  const tip = [0.04, 1.00, -0.02];
  fb.loftRings(rings, [0.0, 0.32, 0.68, 0.84], tip, 7);

  // Two chunky angled daughter crystal pillars growing out of the lower base!
  addTiltedPrism(fb, { ox: 0.16, oy: -0.08, oz: 0.10, tx: 0.52, tz: 0.26, len: 0.62, rx: 0.16, rz: 0.15, sides: 6, seedOff: 15 });
  addTiltedPrism(fb, { ox: -0.15, oy: -0.08, oz: -0.08, tx: -0.62, tz: -0.22, len: 0.48, rx: 0.14, rz: 0.13, sides: 5, seedOff: 21 });
  return fb.build();
}

/** Shape 2: Asymmetric 3-Needle Frost Spray (Crisp slender jagged crystal needles!) */
function buildNeedleBundleGeo() {
  const fb = makeFacetBuilder();
  addTiltedPrism(fb, { ox: 0.00, oy: -0.12, oz: 0.00, tx: 0.08, tz: 0.06, len: 1.08, rx: 0.11, rz: 0.11, sides: 4, seedOff: 2 });
  addTiltedPrism(fb, { ox: 0.08, oy: -0.10, oz: 0.04, tx: 0.46, tz: 0.22, len: 0.74, rx: 0.085, rz: 0.085, sides: 4, seedOff: 9 });
  addTiltedPrism(fb, { ox: -0.09, oy: -0.10, oz: -0.05, tx: -0.52, tz: -0.34, len: 0.56, rx: 0.075, rz: 0.075, sides: 4, seedOff: 17 });
  return fb.build();
}

/** Shape 3: Broad Torn Glacial Ice-Wall Slab (Double-peak jagged crystal sheet!) */
function buildGlacialSlabGeo() {
  const fb = makeFacetBuilder();
  // Broad flat asymmetric ice slab with primary + secondary jagged peaks
  const prof = [
    [ 0.42,  0.00], // right blade edge
    [ 0.20,  0.14], // front-right facet
    [-0.18,  0.13], // front-left facet
    [-0.38,  0.00], // left blade edge
    [-0.16, -0.13], // back-left facet
    [ 0.18, -0.14], // back-right facet
  ];
  const ribs = [
    [-0.14, 1.05, 1.05,  0.00],
    [ 0.22, 1.02, 0.96,  0.03],
    [ 0.52, 0.84, 0.78,  0.07],
    [ 0.76, 0.48, 0.52,  0.11],
  ];
  const rings = ribs.map(([y, wx, wz, offX]) =>
    prof.map(([px, pz]) => [offX + px * wx, y, pz * wz]),
  );
  const tip = [0.16, 1.00, 0.02];
  fb.loftRings(rings, [0.0, 0.30, 0.58, 0.80], tip, 13);

  // Secondary jagged shoulder peak jutting off the opposite side (double-peak mountain ice slab!)
  addTiltedPrism(fb, { ox: -0.22, oy: -0.06, oz: 0.01, tx: -0.44, tz: 0.06, len: 0.72, rx: 0.18, rz: 0.11, sides: 5, seedOff: 19 });
  return fb.build();
}

/** Shape 4: the thrown crystal. The same cut ice as the four above (their builder, their heights and facet seeds, so
 *  the one shader paints it as it paints them), but pointed at both ends and closed all round: a crystal in the air
 *  is seen from every side, from behind most of all, where the four (made to stand in the ground) are open.
 *  Along +y: a point behind (y -0.04), its shoulder a good third of the way, a longer point ahead (y 1): from its
 *  tail to its shoulder six plain faces, which are what is seen of it from behind, each its own blue.
 *
 *  Its faces are wound the other way round from the blade's, their normals left looking outward. The shader's frame
 *  for a crystal (SPIKE_VS: right, axis, fwd) is a left-handed set: it mirrors the shape, so a face wound to look
 *  outward here is culled there, and the far side of the crystal is what is seen, from inside (the blade and the
 *  small prisms are drawn so; standing, seen from the side, it is part of how the thorns look: leave them). Thrown,
 *  seen from behind, that showed the inside of its long point at a glancing angle: all frost white, no blue.
 *
 *  What the shader reads off it is set for one seen from behind with the sun on it:
 *    - its heights: a thorn's foot (0) glows pale where it stands in the frozen ground; this has no foot: its tail is
 *      a thorn's middle (0.6: the deepest), its point frost white as theirs;
 *    - its facet seeds: under 0 (theirs: 0..1), each face its own: a seed is added to how lit a face is, so its lit
 *      faces keep the deep blue the thorns show, and one face differs from the next as a cut gem's do. */
function buildThrownCrystalGeo() {
  const fb = makeFacetBuilder();
  const tri = (a, b, c, ha, hb, hc, seedVal) => fb.tri(a, c, b, ha, hc, hb, seedVal);      // (the other way round)
  // an uneven six-sided cut, broader than it is thick (its broad faces flash as it turns): [x, z]
  const profile = [
    [ 0.00,  1.00],
    [ 0.60,  0.40],
    [ 0.54, -0.48],
    [ 0.00, -0.94],
    [-0.58, -0.42],
    [-0.62,  0.46],
  ];
  // [y, across (m at rad 1), its height as the shader reads it]
  const ribs = [
    [0.16, 0.160, 0.60],
    [0.46, 0.125, 0.66],
    [0.76, 0.068, 0.82],
  ];
  const sides = profile.length;
  const rings = ribs.map(([y, w], r) =>
    profile.map(([px, pz], i) => [px * w * (i % 2 === r % 2 ? 1.06 : 0.95), y, pz * w]),
  );
  const seed = (k) => THROWN_SEED[0] + (THROWN_SEED[1] - THROWN_SEED[0]) * (((k * 37 + 11) % 23) / 23);
  for (let r = 0; r < rings.length - 1; r++) {
    const h0 = ribs[r][2], h1 = ribs[r + 1][2];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides, k = r * sides * 2 + i * 2;
      tri(rings[r][i], rings[r][j], rings[r + 1][j], h0, h0, h1, seed(k));
      tri(rings[r][i], rings[r + 1][j], rings[r + 1][i], h0, h1, h1, seed(k + 1));
    }
  }
  const tip = [0.006, 1.00, 0.012], top = rings[rings.length - 1], topH = ribs[ribs.length - 1][2];
  const tail = [-0.008, 0.0, 0.010], first = rings[0], tailH = ribs[0][2];
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    tri(top[i], top[j], tip, topH, topH, 1.0, seed(100 + i));
    tri(first[j], first[i], tail, tailH, tailH, tailH, seed(200 + i));
  }
  const g = fb.build();
  const n = g.attributes.normal.array;
  for (let i = 0; i < n.length; i++) n[i] = -n[i];      // (wound the other way, they came out looking inward)
  return g;
}
const THROWN_SEED = [-0.4, -2.4];      // the thrown crystal's facet seeds, from and to

// ============================================================================
// 2. Angular 3D Ice-Crystal Shatter Chunk Geometry (Tumbling Debris!)
// ============================================================================
function buildIceShardGeo() {
  const pos = [];
  const nor = [];
  const meta = [];

  function pushTri(a, b, c, s) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    meta.push(s, s, s);
  }

  const top = [0.02, 0.55, 0.01];
  const bot = [-0.02, -0.48, -0.01];
  const ring = [
    [ 0.22,  0.06,  0.00],
    [ 0.02, -0.04,  0.19],
    [-0.20,  0.04,  0.03],
    [-0.01, -0.02, -0.18],
  ];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    pushTri(ring[i], ring[j], top, (i * 0.23 + 0.1) % 1);
    pushTri(ring[j], ring[i], bot, (i * 0.29 + 0.5) % 1);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(meta, 1));
  return g;
}

// ============================================================================
// 3. Shaders — Continuous Frozen-Fluid Ground Sheet + Translucent Crystal Ice
// ============================================================================

// ---- 3A. Continuous Terrain-Conforming Frozen-Fluid Ice Sheet Shader!
//    * ZERO repeated circular stamps or radial spider spokes!
//    * 2-stage domain-warped curl-fluid noise paints organic flash-frozen
//      liquid ice tongues, flowing glacial wave crests, glossy wet-ice specular
//      highlights, and crisp bright frost-foam shoreline edges!
const FLUID_VS = /* glsl */`
attribute vec2 aLocal; // local XZ in eruption frame (metres)
varying vec2 vLocal;
varying vec3 vN, vW;
varying float vDist;

void main() {
  vLocal = aLocal;
  vN = normalize(normal);
  vW = position;
  vec4 mv = viewMatrix * vec4(position, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const FLUID_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uT, uFogD, uKind, uRadius, uLength, uSpread, uFade, uSeed;
uniform vec2 uArc;     // the crescent: rad from yaw it is swept from and to
uniform float uMid;    // the crescent: 1 spreads from its middle out to both ends at once
varying vec2 vLocal;
varying vec3 vN, vW;
varying float vDist;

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
  return n2(p) * 0.56 + n2(p * 2.13 + vec2(4.1, -2.7)) * 0.29 + n2(p * 4.35 - vec2(1.9, 3.3)) * 0.15;
}

void main() {
  if (uFade <= 0.004 || uSpread <= 0.004) discard;
  float sd = uSeed * 23.7;

  // 2-stage curl-fluid domain warp: creates organic flowing frozen-liquid tongues & currents!
  vec2 flowScale = uKind > 0.5 && uKind < 1.5 ? vec2(0.62, 0.34) : vec2(0.46, 0.46);
  vec2 fp = vLocal * flowScale + vec2(sd, -sd * 0.6);
  vec2 q1 = vec2(fbm3(fp) - 0.5, fbm3(fp + vec2(5.2, 1.3)) - 0.5);
  vec2 q2 = vec2(
    fbm3(fp * 1.45 + q1 * 1.85 + vec2(1.7, -uT * 0.06)) - 0.5,
    fbm3(fp * 1.45 + q1 * 1.85 + vec2(8.3,  uT * 0.05)) - 0.5
  );
  float fluidSwirl = fbm3(fp * 1.35 + q2 * 2.10);
  float fineRipple = n2(vLocal * 2.2 + q2 * 3.4);

  // Continuous Shape SDF (0 = ring/cluster splash, 1 = forward surging ribbon, 2 = flared fan, 3 = sweeping crescent)
  float shapeDist = 1.0;
  float flowAlong = 0.0;

  if (uKind < 0.5) {
    // Organic splash pool / ring
    vec2 warped = vLocal + q2 * (uRadius * 0.52);
    float r = length(warped) / max(0.35, uRadius * uSpread);
    shapeDist = r;
    flowAlong = clamp(r, 0.0, 1.0);
  } else if (uKind < 1.5) {
    // Continuous surging glacier fluid ribbon (vLocal.y = 0 .. uLength along forward dir!)
    float progLen = max(0.6, uLength * uSpread);
    float uAlong = clamp(vLocal.y / max(0.5, uLength), 0.0, 1.0);
    float backCut = smoothstep(-0.55, 0.35, vLocal.y);
    float frontCut = 1.0 - smoothstep(progLen - 0.75, progLen + 0.55, vLocal.y + q2.y * 1.25);
    float halfW = mix(0.85, 2.55, pow(uAlong, 0.82)) * (0.76 + 0.46 * fluidSwirl);
    float lat = abs(vLocal.x + q2.x * mix(0.65, 1.55, uAlong)) / max(0.35, halfW);
    shapeDist = max(lat, 1.0 - backCut * frontCut);
    flowAlong = uAlong;
  } else if (uKind < 2.5) {
    // Flared glacial fan splash
    vec2 warped = vLocal + q2 * (uRadius * 0.48);
    vec2 stretched = vec2(warped.x * 0.78, warped.y * 1.15);
    shapeDist = length(stretched) / max(0.35, uRadius * uSpread);
    flowAlong = clamp(shapeDist, 0.0, 1.0);
  } else {
    // Sweeping 230-degree crescent fluid wave around origin!
    vec2 warped = vLocal + q2 * (uRadius * 0.32);
    float r = length(warped);
    float ang = atan(warped.x, warped.y); // 0 along +Z (yaw)
    // (along the arc from uArc.x to uArc.y, either way round: -1.95 to 2.15 as it always was)
    float way = uArc.y < uArc.x ? -1.0 : 1.0;
    float along = (ang - uArc.x) * way;
    float whole = max(0.2, abs(uArc.y - uArc.x));
    float endA = mix(0.3, whole, uSpread);
    float angNorm = clamp(along / whole, 0.0, 1.0);
    float arcEnv = sin(angNorm * 3.14159265);
    float inArc = smoothstep(-0.25, 0.20, along) * (1.0 - smoothstep(endA - 0.35, endA + 0.20, along));
    flowAlong = angNorm;
    if (uMid > 0.5) {
      // (from the middle out: as far each way as the reach has come, its ends as faint as a swept one's far end)
      float reach = mix(0.15, whole * 0.5, uSpread);
      inArc = 1.0 - smoothstep(reach - 0.35, reach + 0.20, abs(along - whole * 0.5));
      flowAlong = abs(2.0 * angNorm - 1.0);
    }
    float bandHalf = max(0.35, uRadius * 0.44 * (0.35 + 0.75 * arcEnv));
    float radialD = abs(r - uRadius) / bandHalf;
    shapeDist = max(radialD, 1.0 - inArc);
  }

  // Organic liquid-frozen silhouette boundary (melts smoothly from outer tendrils inward!)
  float meltBias = (1.0 - uFade) * 0.45;
  float edgeField = shapeDist + (fluidSwirl - 0.5) * 0.32 + meltBias;
  float bodyMask = 1.0 - smoothstep(0.68, 1.00, edgeField);
  if (bodyMask <= 0.006) discard;

  // Glossy liquid-frozen shading + swirling glacial wave crests + crisp frost-white fluid shoreline!
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = normalize(uSun);
  vec3 H = normalize(L + V);
  // Subtle perturbed normal from frozen fluid ripples for real specular glint across the glacier surface!
  vec3 Nf = normalize(N + vec3((q2.x) * 0.28, 0.0, (q2.y) * 0.28));
  float spec = pow(max(0.0, dot(Nf, H)), 34.0);
  float fres = pow(1.0 - clamp(abs(dot(Nf, V)), 0.0, 1.0), 2.3);

  // Flowing frozen liquid contour bands (organic ice currents, NEVER radial spokes!)
  float waveBands = smoothstep(0.46, 0.76, sin((fluidSwirl * 5.8 - flowAlong * 3.2) * 3.14159) * 0.5 + 0.5);
  float shoreFoam = smoothstep(0.54, 0.88, edgeField) * bodyMask;
  float innerPool = 1.0 - smoothstep(0.0, 0.65, edgeField);

  vec3 deepPool   = vec3(0.028, 0.175, 0.480); // deep translucent glacier blue
  vec3 flowCyan   = vec3(0.145, 0.640, 1.150); // glowing liquid-frozen aqua currents
  vec3 frostCrest = vec3(0.880, 1.240, 1.560); // crisp frost-white wave & shoreline rim!

  vec3 col = mix(deepPool, flowCyan, clamp(fluidSwirl * 0.65 + waveBands * 0.45 + innerPool * 0.22, 0.0, 1.0));
  col = mix(col, frostCrest, clamp(shoreFoam * 0.92 + waveBands * fineRipple * 0.55, 0.0, 1.0));
  col += vec3(1.15, 1.48, 1.82) * (spec * 0.72 + fres * 0.34);

  float alpha = clamp((bodyMask * 0.78 + shoreFoam * 0.22) * uFade, 0.0, 0.90);
  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.85), 0.0, 0.88);
  col = mix(col, uFog, fg);
  gl_FragColor = vec4(col, alpha);
}`;

// ---- 3B. 3D Sculpted Ice Spires Shader (Shared by all 4 crystal archetypes!)
const SPIKE_VS = /* glsl */`
attribute vec3 aMeta;   // x: heightU, y: ridgeMask, z: facetSeed
attribute vec4 iPos;    // xyz: world base pos, w: heightScale (m)
attribute vec4 iDir;    // xyz: unit growth axis (tilted outward!), w: radialScale (m)
attribute vec4 iState;  // x: popScale (0..1.12), y: alpha (0..1), z: shatterU (0..1), w: rollAngle (rad)

varying vec3 vN, vW, vLocal;
varying float vH, vFacet, vAlpha, vShatter, vDist;

void main() {
  if (iState.x <= 0.005 || iState.y <= 0.005 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 axis = normalize(iDir.xyz);
  vec3 refUp = abs(axis.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(refUp, axis));
  vec3 fwd = cross(axis, right);

  float cr = cos(iState.w), sr = sin(iState.w);
  vec2 lp = vec2(position.x * cr - position.z * sr, position.x * sr + position.z * cr) * (iDir.w * (0.45 + 0.55 * min(iState.x, 1.0)));
  vec2 ln = vec2(normal.x * cr - normal.z * sr, normal.x * sr + normal.z * cr);

  float yScaled = position.y * iPos.w * iState.x;
  vec3 wp = iPos.xyz + right * lp.x + fwd * lp.y + axis * yScaled;
  vec3 wn = normalize(right * ln.x + fwd * ln.y + axis * normal.y);

  vN = wn;
  vW = wp;
  vLocal = position;
  vH = aMeta.x;
  vFacet = aMeta.z;
  vAlpha = iState.y;
  vShatter = iState.z;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SPIKE_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uFogD, uT;
varying vec3 vN, vW, vLocal;
varying float vH, vFacet, vAlpha, vShatter, vDist;

float h31(vec3 p) {
  p = fract(p * vec3(127.1, 311.7, 74.7));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}

float iceCracks(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      for (int z = -1; z <= 1; z++) {
        vec3 g = vec3(float(x), float(y), float(z));
        vec3 o = vec3(h31(i + g), h31(i + g + 17.3), h31(i + g + 31.7));
        vec3 r = g + o - f;
        float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; }
        else if (d < d2) { d2 = d; }
      }
    }
  }
  return sqrt(d2) - sqrt(d1);
}

void main() {
  float crackD = iceCracks(vLocal * 7.2 + vec3(0.0, vFacet * 3.1, 0.0));
  float crackLine = 1.0 - smoothstep(0.02, 0.11, crackD);
  if (vShatter > 0.005) {
    float cellId = h31(floor(vLocal * 7.2 + vec3(0.0, vFacet * 3.1, 0.0)));
    float cutThresh = vShatter * 1.38 - (1.0 - vH) * 0.32;
    if (cellId < cutThresh - 0.06) discard;
  }

  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = normalize(uSun);
  vec3 H = normalize(L + V);

  float ndl = dot(N, L);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.25);
  float spec = pow(max(0.0, dot(N, H)), 38.0);

  vec3 deepSapphire = vec3(0.022, 0.145, 0.460);
  vec3 glacialBlue  = vec3(0.075, 0.480, 0.980);
  vec3 iceCyan      = vec3(0.320, 0.880, 1.350);
  vec3 frostWhite   = vec3(1.420, 1.820, 2.200);

  float facetLit = smoothstep(-0.35, 0.82, ndl) * 0.72 + vFacet * 0.28;
  vec3 body = mix(deepSapphire, glacialBlue, clamp(facetLit, 0.0, 1.0));

  float baseHeart = (1.0 - smoothstep(0.0, 0.62, vH)) * (0.42 + 0.58 * ndv);
  float tipSheen  = smoothstep(0.50, 0.98, vH);
  body = mix(body, iceCyan, clamp(baseHeart * 0.85 + tipSheen * 0.62, 0.0, 1.0));

  float edgeGlow = fres * 0.95 + spec * 1.15 + smoothstep(0.76, 1.0, vH) * 0.65;
  vec3 col = mix(body, frostWhite, clamp(edgeGlow * 0.78, 0.0, 1.0));

  float veinBoost = 0.22 + vShatter * 1.45;
  col += vec3(0.65, 1.15, 1.65) * crackLine * veinBoost;
  col += vec3(0.38, 0.88, 1.35) * (1.0 - smoothstep(0.0, 0.22, vH)) * 0.55;

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.82), 0.0, 0.88);
  col = mix(col, uFog, fg);

  float alpha = clamp((0.76 + fres * 0.22 + baseHeart * 0.16 + tipSheen * 0.12) * vAlpha, 0.0, 0.98);
  gl_FragColor = vec4(col, alpha);
}`;

// ---- 3C. 3D Tumbling Shatter Ice Shards Shader
const SHARD_VS = /* glsl */`
attribute float aSeed;
attribute vec4 iPos;
attribute vec4 iRot;

varying vec3 vN, vW;
varying float vSeed, vAlpha, vDist;

void main() {
  if (iRot.w <= 0.004 || iPos.w <= 0.005) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  float cx = cos(iRot.x), sx = sin(iRot.x);
  float cy = cos(iRot.y), sy = sin(iRot.y);
  float cz = cos(iRot.z), sz = sin(iRot.z);

  vec3 p = position * iPos.w;
  vec3 n = normal;
  p = vec3(p.x * cz - p.y * sz, p.x * sz + p.y * cz, p.z);
  n = vec3(n.x * cz - n.y * sz, n.x * sz + n.y * cz, n.z);
  p = vec3(p.x, p.y * cx - p.z * sx, p.y * sx + p.z * cx);
  n = vec3(n.x, n.y * cx - n.z * sx, n.y * sx + n.z * cx);
  p = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
  n = vec3(n.x * cy + n.z * sy, n.y, -n.x * sy + n.z * cy);

  vec3 wp = iPos.xyz + p;
  vN = normalize(n);
  vW = wp;
  vSeed = aSeed;
  vAlpha = iRot.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SHARD_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uFogD;
varying vec3 vN, vW;
varying float vSeed, vAlpha, vDist;

void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = normalize(uSun);
  vec3 H = normalize(L + V);
  float ndl = dot(N, L) * 0.5 + 0.5;
  float fres = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.0);
  float spec = pow(max(0.0, dot(N, H)), 28.0);

  vec3 col = mix(vec3(0.06, 0.36, 0.88), vec3(0.45, 0.94, 1.42), clamp(ndl * 0.72 + vSeed * 0.28, 0.0, 1.0));
  col = mix(col, vec3(1.50, 1.88, 2.22), clamp(fres * 0.75 + spec * 1.1, 0.0, 1.0));
  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.82), 0.0, 0.88);
  col = mix(col, uFog, fg);
  gl_FragColor = vec4(col, clamp(0.88 * vAlpha, 0.0, 0.96));
}`;

// ---- 3D. Silky Sinking Dry-Ice Cold Vapor Shader (Drifts Downward off Crystal Faces!)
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

  // Slightly wider horizontal sprawl as cold heavy vapor settles downward!
  float rx = iPos.w * (1.05 + iMeta.w * 0.45);
  float ry = iPos.w * (0.85 + iMeta.w * 0.25);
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

  // Domain-warped sheer wispy cryogenic vapor (silky sinking cold-air veil, NEVER opaque cloud blobs!)
  vec2 uv = vec2(p.x * 1.18, p.y * 1.75) + vec2(vSeed * 13.7, vSeed * 7.3 + vAge * 0.70);
  vec2 warp = vec2(fbm3(uv) - 0.5, fbm3(uv + vec2(4.2, -1.9)) - 0.5);
  float wisp = fbm3(uv * 1.40 + warp * 1.55);
  float radial = pow(max(0.0, 1.0 - r * r), 2.15);
  float dissolve = smoothstep(0.32 + vAge * 0.32, 0.84 + vAge * 0.14, wisp);
  float a = radial * dissolve * vAlpha;
  if (a <= 0.004) discard;

  // Cold glacial-white silky mist fading into sheer glacier-cyan shadow
  float lit = clamp(0.42 + 0.34 * (p.y * 0.5 + 0.5) + 0.34 * wisp, 0.0, 1.0);
  vec3 col = mix(vec3(0.36, 0.78, 1.12), vec3(0.84, 0.96, 1.08), lit);
  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.82), 0.0, 0.88);
  col = mix(col, uFog, fg);
  gl_FragColor = vec4(col, clamp(a, 0.0, 0.22));
}`;

// ---- 3E. Crisp Drifting Diamond Frost Sparkles, Fine Ice Dust & Launch Streaks
const FLECK_VS = /* glsl */`
attribute vec4 iPos;
attribute vec4 iVel;
attribute vec4 iMeta;

varying vec2 vUv;
varying float vAlpha, vSeed, vKind, vDist;

void main() {
  if (iMeta.x <= 0.004 || iPos.w <= 0.002) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 right, up;
  vec2 sc;

  if (iMeta.w > 0.5 && iMeta.w < 1.5) {
    vec3 v = iVel.xyz;
    float spd = length(v);
    vec3 dir = spd > 0.05 ? v / spd : camUp;
    vec3 toCam = normalize(cameraPosition - iPos.xyz);
    right = normalize(cross(dir, toCam));
    up = dir;
    sc = vec2(iPos.w * 0.42, iPos.w * clamp(1.8 + spd * 0.45, 1.8, 7.5));
  } else {
    float cs = cos(iMeta.y), sn = sin(iMeta.y);
    right = camRight * cs + camUp * sn;
    up    = -camRight * sn + camUp * cs;
    sc = vec2(iPos.w, iPos.w * iVel.w);
  }

  vec3 wp = iPos.xyz + right * (position.x * sc.x) + up * (position.y * sc.y);
  vUv = position.xy + 0.5;
  vAlpha = iMeta.x;
  vSeed = iMeta.z;
  vKind = iMeta.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const FLECK_FS = /* glsl */`
uniform float uT, uFogD;
varying vec2 vUv;
varying float vAlpha, vSeed, vKind, vDist;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float shape;
  if (vKind > 1.5) {
    // Kind 2: Ultra-fine shimmering frost-crystal dust / ice-mist pinpoint sparkle
    float r2 = dot(p, p);
    float crossGlint = exp(-abs(p.x) * 10.0 - abs(p.y) * 2.2) + exp(-abs(p.y) * 10.0 - abs(p.x) * 2.2);
    shape = clamp(exp(-r2 * 6.5) + crossGlint * 0.55, 0.0, 1.0);
  } else if (vKind > 0.5) {
    shape = exp(-p.x * p.x * 16.0) * (1.0 - smoothstep(0.15, 1.0, abs(p.y)));
  } else {
    float d = abs(p.x) + abs(p.y);
    float star = exp(-abs(p.x) * 8.0 - abs(p.y) * 1.4) + exp(-abs(p.y) * 8.0 - abs(p.x) * 1.4);
    shape = clamp((1.0 - smoothstep(0.28, 0.85, d)) + star * 0.42, 0.0, 1.0);
  }
  float tw = vKind > 1.5 ? (0.45 + 0.55 * sin(uT * 12.5 + vSeed * 57.0)) : (0.72 + 0.28 * sin(uT * 9.5 + vSeed * 43.0));
  float a = shape * vAlpha * tw * exp(-vDist * uFogD * 0.35);
  if (a <= 0.008) discard;
  vec3 col = mix(vec3(0.28, 0.86, 1.55), vec3(1.55, 1.92, 2.25), clamp(shape, 0.0, 1.0));
  gl_FragColor = vec4(col * a, clamp(a, 0.0, 1.0));
}`;

// ============================================================================
// 4. Main Factory: createVfxIceEruption
// ============================================================================
export function createVfxIceEruption({
  heightAt = () => 0,
  fog = { colour: 0x0b1630, density: 0.009 },
  sunDir = new THREE.Vector3(0.46, 0.80, 0.38).normalize(),
  onErupt = null,
  onShatter = null,
  seed = 20261208,
  maxSpikes = 200,
  maxShards = 220,
  maxVapors = 160,
  maxFlecks = 360,
} = {}) {
  const rng = mulberry32(seed);
  const rand = (a, b) => a + (b - a) * rng();

  const object = new THREE.Group();
  object.name = 'vfx-ice-eruption';

  let sampleHeight = heightAt;
  const sun = sunDir.clone().normalize();
  const fogCol = new THREE.Color(fog?.colour ?? 0x0b1630);

  const uT = { value: 0 };
  const uFogD = { value: fog?.density ?? 0.009 };
  const uFog = { value: new THREE.Vector3(fogCol.r, fogCol.g, fogCol.b) };
  const uSun = { value: sun.clone() };

  function terrainNormalAt(x, z) {
    const e = 0.35;
    const gx = (sampleHeight(x + e, z) - sampleHeight(x - e, z)) / (2 * e);
    const gz = (sampleHeight(x, z + e) - sampleHeight(x, z - e)) / (2 * e);
    const len = Math.hypot(-gx, 1, -gz) || 1;
    return [-gx / len, 1 / len, -gz / len];
  }

  // ---- Layer A: Continuous Terrain-Conforming Frozen-Fluid Ground Sheet Pool (up to 4 concurrent!)
  const FLUID_POOL_SIZE = 4;
  const F_SEG = 36;
  const F_VERTS = (F_SEG + 1) * (F_SEG + 1);
  const fluidIdx = [];
  const fStride = F_SEG + 1;
  for (let j = 0; j < F_SEG; j++) {
    for (let i = 0; i < F_SEG; i++) {
      const a = j * fStride + i;
      const b = a + 1;
      const c = a + fStride;
      const d = c + 1;
      fluidIdx.push(a, c, b, b, c, d);
    }
  }

  const fluidSlots = [];
  for (let s = 0; s < FLUID_POOL_SIZE; s++) {
    const posArr = new Float32Array(F_VERTS * 3);
    const norArr = new Float32Array(F_VERTS * 3);
    const locArr = new Float32Array(F_VERTS * 2);
    const geo = new THREE.BufferGeometry();
    const attrPos = new THREE.BufferAttribute(posArr, 3).setUsage(THREE.DynamicDrawUsage);
    const attrNor = new THREE.BufferAttribute(norArr, 3).setUsage(THREE.DynamicDrawUsage);
    const attrLoc = new THREE.BufferAttribute(locArr, 2).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', attrPos);
    geo.setAttribute('normal', attrNor);
    geo.setAttribute('aLocal', attrLoc);
    geo.setIndex(fluidIdx);

    const uniforms = {
      uSun, uFog, uFogD, uT,
      uKind: { value: 0 },
      uArc: { value: new THREE.Vector2(-1.95, 2.15) },
      uMid: { value: 0 },
      uRadius: { value: 3.5 },
      uLength: { value: 10.0 },
      uSpread: { value: 0 },
      uFade: { value: 0 },
      uSeed: { value: 0.5 },
    };
    const mesh = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: FLUID_VS,
        fragmentShader: FLUID_FS,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      }),
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    mesh.visible = false;
    object.add(mesh);

    fluidSlots.push({
      mesh, uniforms, posArr, norArr, locArr, attrPos, attrNor, attrLoc,
      active: false, t: 0, life: 4.5, spreadDur: 0.35,
    });
  }
  let nextFluidSlot = 0;

  function spawnFluidSheet(ox, oz, {
    kind = 0,     // 0 pool/ring, 1 line ribbon, 2 fan, 3 crescent
    yaw = 0,
    radius = 3.8,
    length = 10.0,
    spreadDur = 0.34,
    life = 5.0,
    arc = null,   // a crescent's: [from, to] rad round yaw (as it always was: -1.95 to 2.15)
    mid = false,  // a crescent's: spread from its middle out to both ends (else from `from` to `to`)
  }) {
    const slot = fluidSlots[nextFluidSlot % FLUID_POOL_SIZE];
    nextFluidSlot++;

    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);

    // Local bounding box covering full fluid spread cleanly
    let minX, maxX, minZ, maxZ;
    if (kind === 1) {
      const halfW = Math.max(3.6, radius * 1.35);
      minX = -halfW; maxX = halfW;
      minZ = -1.2; maxZ = length + 1.8;
    } else if (kind === 3) {
      const span = radius * 1.68;
      minX = -span; maxX = span;
      minZ = -span; maxZ = span;
    } else {
      const span = radius * 1.48;
      minX = -span; maxX = span;
      minZ = -span; maxZ = span;
    }

    let k = 0;
    for (let j = 0; j <= F_SEG; j++) {
      const v = j / F_SEG;
      const lz = mix(minZ, maxZ, v);
      for (let i = 0; i <= F_SEG; i++) {
        const u = i / F_SEG;
        const lx = mix(minX, maxX, u);
        const wx = ox + rx * lx + fx * lz;
        const wz = oz + rz * lx + fz * lz;
        const wy = sampleHeight(wx, wz) + 0.045;
        const n = terrainNormalAt(wx, wz);

        const p3 = k * 3;
        const p2 = k * 2;
        slot.posArr[p3] = wx; slot.posArr[p3 + 1] = wy; slot.posArr[p3 + 2] = wz;
        slot.norArr[p3] = n[0]; slot.norArr[p3 + 1] = n[1]; slot.norArr[p3 + 2] = n[2];
        slot.locArr[p2] = lx; slot.locArr[p2 + 1] = lz;
        k++;
      }
    }
    slot.attrPos.needsUpdate = true;
    slot.attrNor.needsUpdate = true;
    slot.attrLoc.needsUpdate = true;

    slot.uniforms.uKind.value = kind;
    slot.uniforms.uArc.value.set(arc ? arc[0] : -1.95, arc ? arc[1] : 2.15);
    slot.uniforms.uMid.value = mid ? 1 : 0;
    slot.uniforms.uRadius.value = radius;
    slot.uniforms.uLength.value = length;
    slot.uniforms.uSeed.value = rng();
    slot.uniforms.uSpread.value = 0.01;
    slot.uniforms.uFade.value = 0.01;
    slot.active = true;
    slot.t = 0;
    slot.life = life;
    slot.spreadDur = spreadDur;
    slot.mesh.visible = true;
  }

  // ---- Layer B: 4 Distinct Sculpted 3D Ice Crystal Archetype Instanced Meshes!
  const spikeMat = new THREE.ShaderMaterial({
    uniforms: { uSun, uFog, uFogD, uT },
    vertexShader: SPIKE_VS,
    fragmentShader: SPIKE_FS,
    transparent: true, depthWrite: true, side: THREE.FrontSide,
  });

  const shapeBaseGeos = [
    buildGlacialBladeGeo(),      // 0: swept curved glacial blade
    buildHexCrystalClusterGeo(), // 1: chunky hexagonal quartz pillar cluster
    buildNeedleBundleGeo(),      // 2: asymmetric 3-needle frost spray
    buildGlacialSlabGeo(),       // 3: broad torn double-peak glacial wall shard
    buildThrownCrystalGeo(),     // 4: the thrown crystal (only ever asked for by name: crystal({ shape: 4 }))
  ];

  const MAX_PER_SHAPE = Math.ceil(maxSpikes * 0.65);
  const shapeLayers = shapeBaseGeos.map((baseGeo) => {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', baseGeo.attributes.position);
    geo.setAttribute('normal', baseGeo.attributes.normal);
    geo.setAttribute('aMeta', baseGeo.attributes.aMeta);
    const posArr = new Float32Array(MAX_PER_SHAPE * 4);
    const dirArr = new Float32Array(MAX_PER_SHAPE * 4);
    const stArr  = new Float32Array(MAX_PER_SHAPE * 4);
    const attrPos = new THREE.InstancedBufferAttribute(posArr, 4).setUsage(THREE.DynamicDrawUsage);
    const attrDir = new THREE.InstancedBufferAttribute(dirArr, 4).setUsage(THREE.DynamicDrawUsage);
    const attrSt  = new THREE.InstancedBufferAttribute(stArr, 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', attrPos);
    geo.setAttribute('iDir', attrDir);
    geo.setAttribute('iState', attrSt);
    geo.instanceCount = 0;

    const mesh = new THREE.Mesh(geo, spikeMat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    mesh.visible = false;
    object.add(mesh);

    return { geo, mesh, posArr, dirArr, stArr, attrPos, attrDir, attrSt, count: 0 };
  });

  // ---- Layer C: 3D Tumbling Shatter Ice-Crystal Shards
  const shardBase = buildIceShardGeo();
  const shGeo = new THREE.InstancedBufferGeometry();
  shGeo.setAttribute('position', shardBase.attributes.position);
  shGeo.setAttribute('normal', shardBase.attributes.normal);
  shGeo.setAttribute('aSeed', shardBase.attributes.aSeed);
  const shPosArr = new Float32Array(maxShards * 4);
  const shRotArr = new Float32Array(maxShards * 4);
  const attrShPos = new THREE.InstancedBufferAttribute(shPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrShRot = new THREE.InstancedBufferAttribute(shRotArr, 4).setUsage(THREE.DynamicDrawUsage);
  shGeo.setAttribute('iPos', attrShPos);
  shGeo.setAttribute('iRot', attrShRot);
  shGeo.instanceCount = 0;

  const shardMesh = new THREE.Mesh(
    shGeo,
    new THREE.ShaderMaterial({
      uniforms: { uSun, uFog, uFogD },
      vertexShader: SHARD_VS,
      fragmentShader: SHARD_FS,
      transparent: true, depthWrite: true, side: THREE.FrontSide,
    }),
  );
  shardMesh.frustumCulled = false;
  shardMesh.renderOrder = 5;
  shardMesh.visible = false;

  // ---- Layer D: Silky Sinking Dry-Ice Cold Vapor Wisps Shedding off Crystal Meshes!
  const vQuad = new THREE.PlaneGeometry(1, 1);
  const vGeo = new THREE.InstancedBufferGeometry();
  vGeo.index = vQuad.index;
  vGeo.setAttribute('position', vQuad.attributes.position);
  const vpPosArr  = new Float32Array(maxVapors * 4);
  const vpMetaArr = new Float32Array(maxVapors * 4);
  const attrVpPos  = new THREE.InstancedBufferAttribute(vpPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrVpMeta = new THREE.InstancedBufferAttribute(vpMetaArr, 4).setUsage(THREE.DynamicDrawUsage);
  vGeo.setAttribute('iPos', attrVpPos);
  vGeo.setAttribute('iMeta', attrVpMeta);
  vGeo.instanceCount = 0;

  const vaporMesh = new THREE.Mesh(
    vGeo,
    new THREE.ShaderMaterial({
      uniforms: { uFog, uT, uFogD },
      vertexShader: VAPOR_VS,
      fragmentShader: VAPOR_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    }),
  );
  vaporMesh.frustumCulled = false;
  vaporMesh.renderOrder = 6;
  vaporMesh.visible = false;

  // ---- Layer E: Crisp Drifting Diamond Frost Sparkles, Fine Ice Dust & Launch Streaks
  const fQuad = new THREE.PlaneGeometry(1, 1);
  const fGeo = new THREE.InstancedBufferGeometry();
  fGeo.index = fQuad.index;
  fGeo.setAttribute('position', fQuad.attributes.position);
  const flPosArr  = new Float32Array(maxFlecks * 4);
  const flVelArr  = new Float32Array(maxFlecks * 4);
  const flMetaArr = new Float32Array(maxFlecks * 4);
  const attrFlPos  = new THREE.InstancedBufferAttribute(flPosArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrFlVel  = new THREE.InstancedBufferAttribute(flVelArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrFlMeta = new THREE.InstancedBufferAttribute(flMetaArr, 4).setUsage(THREE.DynamicDrawUsage);
  fGeo.setAttribute('iPos', attrFlPos);
  fGeo.setAttribute('iVel', attrFlVel);
  fGeo.setAttribute('iMeta', attrFlMeta);
  fGeo.instanceCount = 0;

  const fleckMesh = new THREE.Mesh(
    fGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT, uFogD },
      vertexShader: FLECK_VS,
      fragmentShader: FLECK_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  fleckMesh.frustumCulled = false;
  fleckMesh.renderOrder = 7;
  fleckMesh.visible = false;

  object.add(shardMesh, vaporMesh, fleckMesh);

  // ---- Simulation Pools
  const spikes = [];
  const shards = [];
  const vapors = [];
  const flecks = [];
  const callbacks = [];

  function toVec3(v, fallback = [0, 0, 0]) {
    if (!v) return [...fallback];
    if (Array.isArray(v)) return [v[0], v[1], v[2]];
    return [v.x || 0, v.y || 0, v.z || 0];
  }

  function spawnVapor(x, y, z, opts = {}) {
    if (vapors.length >= maxVapors) vapors.shift();
    vapors.push({
      x, y, z,
      vx: opts.vx ?? rand(-0.42, 0.42),
      vy: opts.vy ?? rand(-0.62, -0.22), // Cold heavy dry-ice vapor sinks gracefully!
      vz: opts.vz ?? rand(-0.42, 0.42),
      r0: opts.r0 ?? rand(0.42, 0.78),
      r1: opts.r1 ?? rand(0.95, 1.55),
      spin: rand(0, TAU),
      spinRate: rand(-0.55, 0.55),
      alpha: opts.alpha ?? rand(0.30, 0.46),
      life: opts.life ?? rand(1.35, 2.35),
      t: 0,
      seed: rng(),
    });
  }

  function spawnFleck(x, y, z, opts = {}) {
    if (flecks.length >= maxFlecks) flecks.shift();
    const kind = opts.kind ?? 0;
    flecks.push({
      x, y, z,
      vx: opts.vx ?? rand(-0.6, 0.6),
      vy: opts.vy ?? rand(0.25, 1.45),
      vz: opts.vz ?? rand(-0.6, 0.6),
      drag: opts.drag ?? (kind === 1 ? 2.4 : kind === 2 ? 0.55 : 0.75),
      size: opts.size ?? (kind === 1 ? rand(0.032, 0.062) : kind === 2 ? rand(0.035, 0.088) : rand(0.045, 0.115)),
      stretch: kind === 2 ? 1.0 : rand(1.0, 1.45),
      spin: rand(0, TAU),
      spinRate: rand(-3.0, 3.0),
      alpha: opts.alpha ?? rand(0.72, 1.0),
      life: opts.life ?? (kind === 1 ? rand(0.38, 0.78) : rand(1.6, 3.2)),
      kind,
      t: 0,
      seed: rng(),
    });
  }

  function spawnShard(x, y, z, opts = {}) {
    if (shards.length >= maxShards) shards.shift();
    shards.push({
      x, y, z,
      vx: opts.vx ?? rand(-2.8, 2.8),
      vy: opts.vy ?? rand(2.2, 5.8),
      vz: opts.vz ?? rand(-2.8, 2.8),
      scale: opts.scale ?? rand(0.14, 0.34),
      rx: rand(0, TAU), ry: rand(0, TAU), rz: rand(0, TAU),
      vrx: rand(-9.0, 9.0), vry: rand(-9.0, 9.0), vrz: rand(-9.0, 9.0),
      life: opts.life ?? rand(0.95, 1.65),
      t: 0,
      bounced: false,
    });
  }

  function spawnSpike(x, z, opts = {}) {
    if (spikes.length >= maxSpikes) spikes.shift().gone = true;
    const y = opts.y ?? sampleHeight(x, z);      // (a held crystal's base is where it is put, not on the ground)
    const dir = opts.dir ? [...opts.dir] : [0, 1, 0];
    const dl = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    dir[0] /= dl; dir[1] /= dl; dir[2] /= dl;

    const spike = {
      x, y, z,
      dx: dir[0], dy: dir[1], dz: dir[2],
      height: opts.height ?? rand(1.4, 2.8),
      rad: opts.rad ?? rand(0.85, 1.35),
      roll: opts.roll ?? rand(0, TAU),
      shape: opts.shape ?? Math.floor(rng() * 4), // 0 blade, 1 obelisk, 2 needles, 3 slab
      delay: opts.delay ?? 0,
      holdDur: opts.holdDur ?? 3.2,
      shatterDur: opts.shatterDur ?? 0.65,
      erupted: false,
      shattered: false,
      hero: !!opts.hero,
      vaporAcc: rand(0, 0.22),
      dustAcc: rand(0, 0.14),
      t: 0,
      // (a held crystal's: each as it always was when not given)
      popDur: opts.grow ?? 0.16,
      quiet: !!opts.quiet,
      shed: opts.shed !== false,
      shN: opts.shards ?? null,
      flN: opts.flecks ?? null,
      bits: opts.bits ?? 1,
      gone: false,
    };
    spikes.push(spike);
    return spike;
  }

  function scheduleEvent(delay, fn) {
    callbacks.push({ delay, t: 0, fn });
  }

  // --------------------------------------------------------------------------
  // 4 Signature ArtStation / UE5 Presets + Modular `impactCluster`
  // Mixing ALL 4 distinct 3D ice crystal shapes over continuous frozen fluid!
  // --------------------------------------------------------------------------

  /** 1) `ring`: 360° Glacial Ring Burst — continuous frozen fluid pool + rich mix of blades, slabs, obelisks & needle sprays! */
  function ring(origin, opts = {}) {
    const [ox, , oz] = toVec3(origin);
    const sc = opts.scale ?? 1.0;
    const radius = (opts.radius ?? 3.6) * sc;
    const duration = opts.duration ?? 5.4;
    const holdBase = Math.max(1.8, duration - 1.5);

    spawnFluidSheet(ox, oz, { kind: 0, radius: radius * 1.48, spreadDur: 0.28, life: duration });

    // Hero outer ring alternating dramatic Glacial Blades (0), Broad Slabs (3), and Chunky Obelisks (1)
    const outerN = 14;
    for (let i = 0; i < outerN; i++) {
      const a = (i / outerN) * TAU + rand(-0.12, 0.12);
      const r = radius * rand(0.88, 1.08);
      const tiltOut = rand(0.45, 0.80);
      const shape = [0, 3, 1, 0, 1, 3][i % 6];
      const isColossus = i % 2 === 0;
      spawnSpike(ox + Math.cos(a) * r, oz + Math.sin(a) * r, {
        dir: [Math.cos(a) * tiltOut, 1.0, Math.sin(a) * tiltOut],
        height: (isColossus ? rand(2.8, 4.0) : rand(1.9, 2.8)) * sc,
        rad: (shape === 3 ? rand(1.15, 1.50) : isColossus ? rand(1.05, 1.45) : rand(0.82, 1.15)) * sc,
        shape,
        delay: 0.08 + rand(0.0, 0.14),
        holdDur: holdBase + rand(-0.2, 0.25),
        hero: isColossus,
      });
    }

    // Inner & perimeter jagged frost needle sprays (2) + low crystal pillars (1) + angled blades (0)
    const innerN = 26;
    for (let i = 0; i < innerN; i++) {
      const a = (i / innerN) * TAU + rand(-0.1, 0.1);
      const isOuter = i % 2 === 0;
      const r = radius * (isOuter ? rand(1.02, 1.28) : rand(0.55, 0.85));
      const tiltOut = isOuter ? rand(0.75, 1.20) : rand(0.24, 0.55);
      const shape = isOuter ? 2 : (i % 3 === 0 ? 1 : 2);
      spawnSpike(ox + Math.cos(a) * r, oz + Math.sin(a) * r, {
        dir: [Math.cos(a) * tiltOut, 1.0, Math.sin(a) * tiltOut],
        height: rand(1.1, 2.25) * sc,
        rad: rand(0.68, 1.02) * sc,
        shape,
        delay: (isOuter ? 0.14 : 0.03) + rand(0.0, 0.14),
        holdDur: holdBase - 0.1 + rand(-0.2, 0.2),
        hero: false,
      });
    }

    scheduleEvent(0.05, () => {
      if (onErupt) onErupt([ox, sampleHeight(ox, oz), oz], { kind: 'ring', radius, scale: sc });
    });
  }

  /** 2) `line`: Progressive Surging Glacial Ridge — ONE continuous flowing frozen-fluid glacier ribbon + 4 varied crystal shapes! */
  function line(origin, opts = {}) {
    const [ox, , oz] = toVec3(origin);
    const sc = opts.scale ?? 1.0;
    const yaw = opts.yaw ?? 0.4;
    const length = (opts.length ?? 10.5) * sc;
    const duration = opts.duration ?? 5.4;
    const holdBase = Math.max(1.8, duration - 1.7);

    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);

    // ONE continuous pouring frozen-fluid ribbon hugging the hillside (ZERO repeated circles!)
    spawnFluidSheet(ox, oz, { kind: 1, yaw, radius: 2.35 * sc, length, spreadDur: 0.48, life: duration });

    // Center surging crest: curved glacial blades (0), broad double-peak slabs (3), & chunky quartz obelisks (1)
    const mainSteps = 13;
    for (let i = 0; i < mainSteps; i++) {
      const u = i / (mainSteps - 1);
      const dist = 0.45 * sc + u * length;
      const lat = rand(-0.34, 0.34) * sc;
      const x = ox + fx * dist + rx * lat;
      const z = oz + fz * dist + rz * lat;
      const leanFwd = mix(0.45, 0.88, u) + rand(-0.1, 0.1);
      const leanSide = rand(-0.22, 0.22);
      const shape = i >= mainSteps - 2 ? 0 : [1, 0, 3, 0, 1, 3][i % 6];
      const h = mix(1.05, 4.35, Math.pow(u, 1.15)) * rand(0.88, 1.12) * sc;
      const r = mix(0.70, 1.62, u) * sc;

      spawnSpike(x, z, {
        dir: [fx * leanFwd + rx * leanSide, 1.0, fz * leanFwd + rz * leanSide],
        height: h,
        rad: r,
        shape,
        delay: u * 0.46,
        holdDur: holdBase - u * 0.22,
        hero: i >= mainSteps - 4,
      });
    }

    // Flanking low crystal clusters: 3-needle sprays (2) + angled slabs (3) + chunky obelisks (1)
    const flankN = 22;
    for (let i = 0; i < flankN; i++) {
      const u = (i + 0.5) / flankN;
      const side = i % 2 === 0 ? 1 : -1;
      const dist = 0.5 * sc + u * length * 0.98;
      const lat = side * mix(0.42, 1.55, u) * rand(0.75, 1.25) * sc;
      const x = ox + fx * dist + rx * lat;
      const z = oz + fz * dist + rz * lat;
      const leanFwd = mix(0.35, 0.72, u);
      const leanSide = side * rand(0.55, 1.05);
      const shape = [2, 1, 2, 3][i % 4];

      spawnSpike(x, z, {
        dir: [fx * leanFwd + rx * leanSide, 1.0, fz * leanFwd + rz * leanSide],
        height: mix(0.78, 2.35, u) * rand(0.8, 1.2) * sc,
        rad: mix(0.55, 1.08, u) * sc,
        shape,
        delay: u * 0.46 + rand(0.02, 0.08),
        holdDur: holdBase - u * 0.25,
        hero: false,
      });
    }

    scheduleEvent(0.06, () => {
      const mx = ox + fx * length * 0.52;
      const mz = oz + fz * length * 0.52;
      if (onErupt) onErupt([mx, sampleHeight(mx, mz), mz], { kind: 'line', yaw, length, scale: sc });
    });
  }

  /** 3) `fan`: Explosive Glacial Crown / Fan Burst — wide organic frozen-fluid splash + heroic mixed crystal crown! */
  function fan(origin, opts = {}) {
    const [ox, , oz] = toVec3(origin);
    const sc = opts.scale ?? 1.0;
    const yaw = opts.yaw ?? 0.0;
    const duration = opts.duration ?? 5.4;
    const holdBase = Math.max(1.9, duration - 1.45);

    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);

    spawnFluidSheet(ox, oz, { kind: 2, yaw, radius: 4.1 * sc, spreadDur: 0.25, life: duration });

    // Iconic V-Crown hero spires using varied shapes: swept blades (0), broad double-peak slabs (3), chunky obelisks (1)
    const crownSlots = [
      // [latOff, fwdOff, tiltLat, tiltFwd, height, rad, delay, shape, hero]
      [-0.55,  0.05, -0.42, 0.12, 4.35, 1.62, 0.02, 0, true],
      [ 0.55,  0.05,  0.48, 0.15, 4.15, 1.56, 0.03, 3, true],
      [ 0.00,  0.14,  0.04, 0.24, 3.65, 1.48, 0.00, 1, true],
      [-1.35,  0.00, -0.92, 0.10, 3.35, 1.38, 0.06, 3, true],
      [ 1.35,  0.00,  0.96, 0.12, 3.25, 1.34, 0.07, 0, true],
      [-2.10, -0.10, -1.45, 0.05, 2.55, 1.12, 0.10, 2, false],
      [ 2.10, -0.10,  1.48, 0.05, 2.50, 1.10, 0.11, 2, false],
    ];
    for (const [lo, fo, tl, tf, h, rad, dly, shape, hero] of crownSlots) {
      const x = ox + rx * lo * sc + fx * fo * sc;
      const z = oz + rz * lo * sc + fz * fo * sc;
      spawnSpike(x, z, {
        dir: [rx * tl + fx * tf, 1.0, rz * tl + fz * tf],
        height: h * sc,
        rad: rad * sc,
        shape,
        delay: dly,
        holdDur: holdBase + rand(-0.15, 0.2),
        hero,
      });
    }

    // 22 diverse base & skirt crystals (needle sprays, obelisks, slabs & small blades)
    for (let i = 0; i < 22; i++) {
      const u = (i / 21) * 2 - 1;
      const lo = u * 2.35 * sc + rand(-0.25, 0.25) * sc;
      const fo = rand(-0.65, 0.85) * sc;
      const tl = u * 1.45 + rand(-0.35, 0.35);
      const tf = rand(-0.45, 0.72);
      const x = ox + rx * lo + fx * fo;
      const z = oz + rz * lo + fz * fo;
      const shape = [2, 1, 3, 0][i % 4];
      spawnSpike(x, z, {
        dir: [rx * tl + fx * tf, 1.0, rz * tl + fz * tf],
        height: mix(2.45, 1.15, Math.abs(u)) * rand(0.75, 1.25) * sc,
        rad: mix(1.06, 0.65, Math.abs(u)) * sc,
        shape,
        delay: Math.abs(u) * 0.14 + rand(0.0, 0.06),
        holdDur: holdBase - 0.1 + rand(-0.15, 0.15),
        hero: false,
      });
    }

    scheduleEvent(0.03, () => {
      if (onErupt) onErupt([ox, sampleHeight(ox, oz), oz], { kind: 'fan', radius: 3.6 * sc, scale: sc });
    });
  }

  /** 4) `crescent`: Sweeping 230° Crescent Ice-Spike Arc — continuous sweeping crescent fluid wave + curved blades & needles! */
  function crescent(origin, opts = {}) {
    const [ox, , oz] = toVec3(origin);
    const sc = opts.scale ?? 1.0;
    const yaw = opts.yaw ?? 0.2;
    const radius = (opts.radius ?? 3.7) * sc;
    const duration = opts.duration ?? 5.4;
    const holdBase = opts.hold ?? Math.max(1.8, duration - 1.6);
    const sweep = opts.sweep ?? 0.38;
    const tall = opts.tall ?? 1.0;
    const arc = opts.arc || null;                      // [from, to] rad round yaw: swept from the first to the second
    const way = arc && arc[1] < arc[0] ? -1 : 1;       // (the other way round: the crystals lean the way it is swept)
    const mid = !!opts.mid;                            // from the arc's middle out to both its ends at once (a push)

    // ONE continuous sweeping crescent frozen-fluid wake around Vivi!
    spawnFluidSheet(ox, oz, { kind: 3, yaw, radius, spreadDur: sweep, life: duration, arc, mid });

    const startA = yaw + (arc ? arc[0] : -Math.PI * 0.62);
    const endA   = yaw + (arc ? arc[1] : Math.PI * 0.68);

    const count = opts.count ?? 30;
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const a = mix(startA, endA, u) + rand(-0.04, 0.04);
      const env = Math.pow(Math.sin(clamp(u, 0.02, 0.98) * Math.PI), 0.72);
      const radJitter = rand(-0.55, 0.55) * sc * (0.35 + 0.65 * env);
      const r = radius + radJitter;
      const x = ox + Math.sin(a) * r;
      const z = oz + Math.cos(a) * r;

      // (from the middle: each comes up as far after the first as it is from the middle, and leans away from it)
      const from = mid ? Math.abs(2 * u - 1) : u;
      const side = mid ? Math.sign(u - 0.5) * Math.min(1, from * 3) : 1;
      const outX = Math.sin(a), outZ = Math.cos(a);
      const tanX = Math.cos(a) * way * side, tanZ = -Math.sin(a) * way * side;
      const leanOut = mix(0.55, 0.95, env);
      const leanTan = 0.52;

      const isCrest = i % 3 === 0 && env > 0.55;
      const shape = env < 0.35 ? 2 : (isCrest ? (i % 6 === 0 ? 3 : 0) : [0, 1, 2][i % 3]);
      spawnSpike(x, z, {
        dir: [outX * leanOut + tanX * leanTan, 1.0, outZ * leanOut + tanZ * leanTan],
        height: mix(0.95, 3.65, env) * (isCrest ? 1.15 : rand(0.72, 1.02)) * sc * tall,
        rad: mix(0.60, 1.36, env) * sc,
        shape,
        delay: from * sweep + rand(0.0, 0.03),
        holdDur: holdBase - from * 0.20,
        hero: isCrest,
      });
    }

    scheduleEvent(0.08, () => {
      const mx = ox + Math.sin(yaw) * radius;
      const mz = oz + Math.cos(yaw) * radius;
      if (onErupt) onErupt([mx, sampleHeight(mx, mz), mz], { kind: 'crescent', radius, scale: sc });
    });
  }

  /** 5) `impactCluster`: Punchy local frozen-fluid + mixed crystal burst (for sigil-barrage lance impacts!) */
  function impactCluster(origin, opts = {}) {
    const [ox, , oz] = toVec3(origin);
    const heavy = !!opts.heavy;
    const sc = (opts.scale ?? 1.0) * (heavy ? 1.12 : 0.68);
    const duration = opts.duration ?? (heavy ? 3.8 : 2.9);
    const holdBase = Math.max(1.2, duration - 1.05);

    if (heavy) {
      spawnFluidSheet(ox, oz, { kind: 0, radius: 3.6 * sc, spreadDur: 0.22, life: duration });
    }

    const n = heavy ? 15 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rand(-0.22, 0.22);
      const r = (i === 0 ? 0.12 : rand(0.35, heavy ? 1.85 : 1.05)) * sc;
      const tiltOut = i === 0 ? 0.18 : rand(0.42, 0.98);
      const isHero = heavy && i < 5;
      const shape = isHero ? [0, 3, 1, 0, 3][i % 5] : [2, 1, 0, 3][i % 4];
      spawnSpike(ox + Math.cos(a) * r, oz + Math.sin(a) * r, {
        dir: [Math.cos(a) * tiltOut, 1.0, Math.sin(a) * tiltOut],
        height: (isHero ? rand(2.3, 3.4) : rand(1.0, 2.0)) * sc,
        rad: (isHero ? rand(1.02, 1.38) : rand(0.65, 0.96)) * sc,
        shape,
        delay: (i === 0 ? 0.0 : rand(0.0, 0.09)),
        holdDur: holdBase + rand(-0.15, 0.18),
        hero: isHero,
      });
    }
  }

  /** 6) `crystal`: ONE crystal not out of the ground, the caller's to hold, carry and break (the header says how) */
  function crystal(pos, opts = {}) {
    const [x, y, z] = toVec3(pos);
    const s = spawnSpike(x, z, {
      ...opts,
      y,
      height: opts.height ?? 1.0,
      rad: opts.rad ?? 1.0,
      roll: opts.roll ?? 0,
      shape: opts.shape ?? 4,
      holdDur: opts.hold ?? Infinity,
      shatterDur: opts.shatter ?? 0.3,
    });
    return {
      move(p, dir, roll) {
        if (s.gone) return;
        if (Array.isArray(p)) { s.x = p[0]; s.y = p[1]; s.z = p[2]; } else { s.x = p.x; s.y = p.y; s.z = p.z; }
        if (dir) {
          const l = Math.hypot(dir[0], dir[1], dir[2]) || 1;
          s.dx = dir[0] / l; s.dy = dir[1] / l; s.dz = dir[2] / l;
        }
        if (roll !== undefined) s.roll = roll;
      },
      shatter(dur) {
        if (s.gone) return;
        const age = s.t - s.delay;
        if (age < s.holdDur) s.holdDur = Math.max(0, age);
        if (dur !== undefined) s.shatterDur = dur;
      },
      get alive() { return !s.gone; },
    };
  }

  /** 7) `puff`: the kit's own debris (shards, frost flecks, cold vapour) thrown from a point, with no crystal */
  function puff(pos, opts = {}) {
    const [x, y, z] = toVec3(pos);
    const d = opts.dir ? toVec3(opts.dir) : null;
    if (d) { const l = Math.hypot(d[0], d[1], d[2]) || 1; d[0] /= l; d[1] /= l; d[2] /= l; }
    const [lo, hi] = opts.speed || [1.0, 3.0];
    const spread = opts.spread ?? 1.5, lift = opts.lift ?? 0, r = opts.radius ?? 0.05;
    const size = opts.size ?? 1, life = opts.life ?? 1;
    const vel = () => {
      const sp = rand(lo, hi);
      if (d) return [d[0] * sp + rand(-spread, spread), d[1] * sp + rand(-spread, spread) + lift, d[2] * sp + rand(-spread, spread)];
      const a = rand(0, TAU), up = rand(-1, 1), flat = Math.sqrt(1 - up * up);
      return [Math.cos(a) * flat * sp, up * sp + lift, Math.sin(a) * flat * sp];
    };
    for (let i = 0; i < (opts.shards || 0); i++) {
      const v = vel();
      spawnShard(x + rand(-r, r), y + rand(-r, r), z + rand(-r, r), {
        vx: v[0], vy: v[1], vz: v[2], scale: rand(0.10, 0.20) * size, life: rand(0.7, 1.15) * life,
      });
    }
    for (let i = 0; i < (opts.flecks || 0); i++) {
      const v = vel();
      const kind = opts.kind ?? (i % 3 === 0 ? 1 : (i % 2 === 0 ? 2 : 0));
      spawnFleck(x + rand(-r, r), y + rand(-r, r), z + rand(-r, r), {
        vx: v[0], vy: v[1], vz: v[2], kind,
        size: (kind === 1 ? rand(0.032, 0.062) : kind === 2 ? rand(0.035, 0.088) : rand(0.045, 0.115)) * size,
        life: (kind === 1 ? rand(0.38, 0.78) : rand(0.9, 1.8)) * life,
      });
    }
    for (let i = 0; i < (opts.vapor || 0); i++) {
      const v = vel();
      spawnVapor(x + rand(-r, r), y + rand(-r, r), z + rand(-r, r), {
        vx: v[0] * 0.3, vy: v[1] * 0.3 - rand(0.10, 0.30), vz: v[2] * 0.3,
        r0: rand(0.16, 0.26) * size, r1: rand(0.46, 0.74) * size, alpha: rand(0.16, 0.26), life: rand(0.7, 1.15) * life,
      });
    }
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
    for (const s of spikes) s.gone = true;
    spikes.length = 0;
    shards.length = 0;
    vapors.length = 0;
    flecks.length = 0;
    callbacks.length = 0;
    for (const slot of fluidSlots) {
      slot.active = false;
      slot.mesh.visible = false;
    }
    for (const L of shapeLayers) {
      L.geo.instanceCount = 0;
      L.mesh.visible = false;
    }
    shGeo.instanceCount = 0;
    vGeo.instanceCount = 0;
    fGeo.instanceCount = 0;
    shardMesh.visible = false;
    vaporMesh.visible = false;
    fleckMesh.visible = false;
  }

  function update(dt) {
    if (!dt || dt <= 0) return;
    uT.value += dt;

    for (let i = callbacks.length - 1; i >= 0; i--) {
      const cb = callbacks[i];
      cb.t += dt;
      if (cb.t >= cb.delay) {
        callbacks.splice(i, 1);
        cb.fn();
      }
    }

    // 1) Update Continuous Frozen-Fluid Ground Sheets
    for (const slot of fluidSlots) {
      if (!slot.active) continue;
      slot.t += dt;
      if (slot.t >= slot.life) {
        slot.active = false;
        slot.mesh.visible = false;
        continue;
      }
      const u = slot.t / slot.life;
      const spread = smooth(0.0, 1.0, clamp(slot.t / slot.spreadDur, 0, 1));
      const fade = smooth(0.0, 0.08, u) * (1.0 - smooth(0.68, 1.0, u));
      slot.uniforms.uSpread.value = spread;
      slot.uniforms.uFade.value = fade;
      slot.mesh.visible = fade > 0.005;
    }

    // 2) Update All 4 Distinct 3D Ice Crystal Shape Layers + Continuous Sub-Zero Cold Aura!
    for (const L of shapeLayers) L.count = 0;

    for (let i = spikes.length - 1; i >= 0; i--) {
      const s = spikes[i];
      s.t += dt;
      const age = s.t - s.delay;
      if (age < 0) continue;
      const totalLife = s.holdDur + s.shatterDur;
      if (age >= totalLife) { spikes.splice(i, 1); s.gone = true; continue; }

      if (!s.erupted && s.quiet) s.erupted = true;
      if (!s.erupted) {
        s.erupted = true;
        const burstN = s.hero ? 5 : 2;
        for (let k = 0; k < burstN; k++) {
          spawnShard(s.x + rand(-0.2, 0.2), s.y + 0.25, s.z + rand(-0.2, 0.2), {
            vx: s.dx * rand(1.5, 4.2) + rand(-1.8, 1.8),
            vy: rand(2.5, s.hero ? 6.2 : 4.2),
            vz: s.dz * rand(1.5, 4.2) + rand(-1.8, 1.8),
            scale: rand(0.12, s.hero ? 0.28 : 0.20),
            life: rand(0.75, 1.35),
          });
        }
        // Immediate sheer wisp of sub-zero cold vapor hugging the newly erupted crystal!
        if (s.hero) {
          const vf = rand(0.24, 0.68);
          spawnVapor(
            s.x + s.dx * s.height * vf + rand(-0.20, 0.20),
            s.y + s.dy * s.height * vf + rand(-0.10, 0.14),
            s.z + s.dz * s.height * vf + rand(-0.20, 0.20),
            { r0: rand(0.32, 0.52), r1: rand(0.82, 1.24), alpha: rand(0.18, 0.28), life: rand(1.2, 1.85) },
          );
        }
        const fleckN = s.hero ? 7 : 3;
        for (let k = 0; k < fleckN; k++) {
          spawnFleck(
            s.x + s.dx * rand(0.2, s.height * 0.75),
            s.y + s.dy * rand(0.2, s.height * 0.75),
            s.z + s.dz * rand(0.2, s.height * 0.75),
            {
              vx: s.dx * rand(1.6, 4.0) + rand(-1.2, 1.2),
              vy: rand(0.8, 3.2),
              vz: s.dz * rand(1.6, 4.0) + rand(-1.2, 1.2),
              kind: k % 3 === 0 ? 1 : (k % 2 === 0 ? 2 : 0),
              life: rand(0.65, 2.1),
            },
          );
        }
      }

      const popU = clamp(age / s.popDur, 0, 1);
      const pm = popU - 1.0;
      const popScale = clamp(1.0 + 2.3 * pm * pm * pm + 1.3 * pm * pm, 0, 1.12);

      const shatterU = age > s.holdDur ? clamp((age - s.holdDur) / s.shatterDur, 0, 1) : 0;

      // Continuous sheer dry-ice cold vapor & drifting frost dust shedding off the ice crystal mesh!
      if (s.shed && shatterU < 0.25 && age > 0.14) {
        s.vaporAcc += dt;
        const vaporEvery = s.hero ? 0.44 : 1.15;
        if (s.vaporAcc >= vaporEvery) {
          s.vaporAcc = 0;
          const frac = rand(0.16, 0.72);
          spawnVapor(
            s.x + s.dx * s.height * frac + rand(-0.20, 0.20),
            s.y + s.dy * s.height * frac + rand(-0.08, 0.12),
            s.z + s.dz * s.height * frac + rand(-0.20, 0.20),
            {
              vx: s.dx * rand(0.12, 0.42) + rand(-0.28, 0.28),
              vy: rand(-0.62, -0.26),
              vz: s.dz * rand(0.12, 0.42) + rand(-0.28, 0.28),
              r0: (s.hero ? rand(0.30, 0.50) : rand(0.22, 0.38)),
              r1: (s.hero ? rand(0.76, 1.18) : rand(0.56, 0.90)),
              alpha: s.hero ? rand(0.16, 0.26) : rand(0.12, 0.20),
              life: rand(1.15, 1.85),
            },
          );
        }

        s.dustAcc += dt;
        const dustEvery = s.hero ? 0.11 : 0.26;
        if (s.dustAcc >= dustEvery) {
          s.dustAcc = 0;
          const frac = rand(0.18, 0.98);
          spawnFleck(
            s.x + s.dx * s.height * frac + rand(-0.36, 0.36),
            s.y + s.dy * s.height * frac + rand(-0.22, 0.36),
            s.z + s.dz * s.height * frac + rand(-0.36, 0.36),
            {
              vx: rand(-0.46, 0.46),
              vy: rand(-0.24, 0.34), // lazily hovering / gently settling icy frost dust!
              vz: rand(-0.46, 0.46),
              size: rand(0.042, 0.094),
              kind: rng() < 0.65 ? 2 : 0,
              alpha: rand(0.80, 1.0),
              life: rand(1.4, 2.6),
            },
          );
        }
      }

      if (shatterU > 0.12 && !s.shattered) {
        s.shattered = true;
        if (s.hero && onShatter) {
          onShatter([s.x, s.y + s.height * 0.45, s.z], { height: s.height });
        }
        // Burst of freezing dry-ice mist as the crystal shatters!
        if (s.hero) {
          spawnVapor(
            s.x + s.dx * s.height * 0.45,
            s.y + s.dy * s.height * 0.45,
            s.z + s.dz * s.height * 0.45,
            { r0: 0.46, r1: 1.24, vy: -0.28, alpha: 0.24, life: 1.35 },
          );
        }
        const shN = s.shN ?? (s.hero ? 7 : 3);
        for (let k = 0; k < shN; k++) {
          const frac = rand(0.22, 0.88);
          spawnShard(
            s.x + s.dx * s.height * frac + rand(-0.15, 0.15),
            s.y + s.dy * s.height * frac + rand(-0.15, 0.15),
            s.z + s.dz * s.height * frac + rand(-0.15, 0.15),
            {
              vx: s.dx * rand(1.0, 3.5) + rand(-2.2, 2.2),
              vy: rand(1.4, 4.4),
              vz: s.dz * rand(1.0, 3.5) + rand(-2.2, 2.2),
              scale: rand(0.14, s.hero ? 0.34 : 0.24) * s.bits,
              life: rand(0.85, 1.45),
            },
          );
        }
        for (let k = 0; k < (s.flN ?? (s.hero ? 6 : 2)); k++) {
          const frac = rand(0.2, 0.9);
          spawnFleck(
            s.x + s.dx * s.height * frac,
            s.y + s.dy * s.height * frac,
            s.z + s.dz * s.height * frac,
            { vx: rand(-1.4, 1.4), vy: rand(0.4, 2.2), vz: rand(-1.4, 1.4), kind: k % 2 === 0 ? 2 : 0, life: rand(0.9, 1.9) },
          );
        }
      }

      const alpha = smooth(0.0, 0.05, age) * (1.0 - smooth(0.70, 1.0, shatterU));
      const L = shapeLayers[s.shape === 4 ? 4 : s.shape & 3];
      if (L.count < MAX_PER_SHAPE) {
        const j = L.count * 4;
        L.posArr[j] = s.x; L.posArr[j + 1] = s.y; L.posArr[j + 2] = s.z; L.posArr[j + 3] = s.height;
        L.dirArr[j] = s.dx; L.dirArr[j + 1] = s.dy; L.dirArr[j + 2] = s.dz; L.dirArr[j + 3] = s.rad;
        L.stArr[j] = popScale; L.stArr[j + 1] = alpha; L.stArr[j + 2] = shatterU; L.stArr[j + 3] = s.roll;
        L.count++;
      }
    }

    for (const L of shapeLayers) {
      L.geo.instanceCount = L.count;
      L.mesh.visible = L.count > 0;
      if (L.count > 0) {
        L.attrPos.needsUpdate = true; L.attrDir.needsUpdate = true; L.attrSt.needsUpdate = true;
      }
    }

    // 3) Update 3D Tumbling Shatter Ice Shards (Gravity + Ground Bounce!)
    let shCount = 0;
    for (let i = shards.length - 1; i >= 0; i--) {
      const sh = shards[i];
      sh.t += dt;
      if (sh.t >= sh.life) { shards.splice(i, 1); continue; }
      sh.vy -= 11.8 * dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.z += sh.vz * dt;
      const gy = sampleHeight(sh.x, sh.z) + 0.06;
      if (sh.y < gy) {
        sh.y = gy;
        if (!sh.bounced) {
          sh.bounced = true;
          sh.vy = Math.abs(sh.vy) * 0.34;
          sh.vx *= 0.58;
          sh.vz *= 0.58;
        } else {
          sh.vy = 0;
          sh.vx *= Math.exp(-6.0 * dt);
          sh.vz *= Math.exp(-6.0 * dt);
        }
      }
      sh.rx += sh.vrx * dt;
      sh.ry += sh.vry * dt;
      sh.rz += sh.vrz * dt;
      const u = sh.t / sh.life;
      const alpha = smooth(0.0, 0.08, u) * (1.0 - smooth(0.62, 1.0, u));
      const sc = sh.scale * (1.0 - smooth(0.65, 1.0, u) * 0.65);
      const j = shCount * 4;
      shPosArr[j] = sh.x; shPosArr[j + 1] = sh.y; shPosArr[j + 2] = sh.z; shPosArr[j + 3] = sc;
      shRotArr[j] = sh.rx; shRotArr[j + 1] = sh.ry; shRotArr[j + 2] = sh.rz; shRotArr[j + 3] = alpha;
      shCount++;
    }

    // 4) Update Silky Sinking Dry-Ice Cold Vapor Wisps
    let vCount = 0;
    for (let i = vapors.length - 1; i >= 0; i--) {
      const vp = vapors[i];
      vp.t += dt;
      if (vp.t >= vp.life) { vapors.splice(i, 1); continue; }
      const damp = Math.exp(-0.85 * dt);
      vp.vx *= damp;
      vp.vz *= damp;
      vp.x += vp.vx * dt;
      vp.y += vp.vy * dt;
      vp.z += vp.vz * dt;
      // Gently hug above terrain floor as heavy cold air pools near the ground!
      const floorY = sampleHeight(vp.x, vp.z) + 0.22;
      if (vp.y < floorY) {
        vp.y = floorY;
        vp.vy = 0;
      }
      vp.spin += vp.spinRate * dt;
      const u = vp.t / vp.life;
      const a = vp.alpha * smooth(0.0, 0.18, u) * (1.0 - smooth(0.50, 1.0, u));
      const rad = mix(vp.r0, vp.r1, Math.pow(u, 0.72));
      const j = vCount * 4;
      vpPosArr[j] = vp.x; vpPosArr[j + 1] = vp.y; vpPosArr[j + 2] = vp.z; vpPosArr[j + 3] = rad;
      vpMetaArr[j] = a; vpMetaArr[j + 1] = vp.spin; vpMetaArr[j + 2] = vp.seed; vpMetaArr[j + 3] = u;
      vCount++;
    }

    // 5) Update Drifting Diamond Frost Sparkles, Fine Ice Dust & Streaks
    let fCount = 0;
    for (let i = flecks.length - 1; i >= 0; i--) {
      const f = flecks[i];
      f.t += dt;
      if (f.t >= f.life) { flecks.splice(i, 1); continue; }
      const damp = Math.exp(-f.drag * dt);
      f.vx *= damp;
      if (f.kind === 2) {
        // Gentle swirling sub-zero frost dust breeze
        f.vx += Math.sin(uT.value * 2.2 + f.seed * 19.0) * 0.25 * dt;
        f.vz += Math.cos(uT.value * 1.9 + f.seed * 23.0) * 0.25 * dt;
        f.vy = f.vy * damp - 0.12 * dt;
      } else {
        f.vy = f.vy * damp + (f.kind === 1 ? -3.4 : 0.10) * dt;
      }
      f.vz *= damp;
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      f.spin += f.spinRate * dt;
      const u = f.t / f.life;
      const a = f.alpha * smooth(0.0, 0.12, u) * (1.0 - smooth(0.55, 1.0, u));
      const j = fCount * 4;
      flPosArr[j] = f.x; flPosArr[j + 1] = f.y; flPosArr[j + 2] = f.z; flPosArr[j + 3] = f.size * (1.0 - u * 0.30);
      flVelArr[j] = f.vx; flVelArr[j + 1] = f.vy; flVelArr[j + 2] = f.vz; flVelArr[j + 3] = f.stretch;
      flMetaArr[j] = a; flMetaArr[j + 1] = f.spin; flMetaArr[j + 2] = f.seed; flMetaArr[j + 3] = f.kind;
      fCount++;
    }

    shGeo.instanceCount = shCount;
    shardMesh.visible = shCount > 0;
    if (shCount > 0) {
      attrShPos.needsUpdate = true; attrShRot.needsUpdate = true;
    }

    vGeo.instanceCount = vCount;
    vaporMesh.visible = vCount > 0;
    if (vCount > 0) {
      attrVpPos.needsUpdate = true; attrVpMeta.needsUpdate = true;
    }

    fGeo.instanceCount = fCount;
    fleckMesh.visible = fCount > 0;
    if (fCount > 0) {
      attrFlPos.needsUpdate = true; attrFlVel.needsUpdate = true; attrFlMeta.needsUpdate = true;
    }
  }

  function warm(renderer) {
    const dummyCam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    const savedF = fluidSlots[0].mesh.visible;
    fluidSlots[0].mesh.visible = true;
    const savedS = shapeLayers.map((L) => L.mesh.visible);
    shapeLayers.forEach((L) => { L.mesh.visible = true; L.geo.instanceCount = 1; L.stArr[0] = 0; });
    const savedSh = shardMesh.visible;
    const savedVp = vaporMesh.visible;
    const savedFl = fleckMesh.visible;
    shardMesh.visible = true; shGeo.instanceCount = 1; shRotArr[3] = 0;
    vaporMesh.visible = true; vGeo.instanceCount = 1; vpMetaArr[0] = 0;
    fleckMesh.visible = true; fGeo.instanceCount = 1; flMetaArr[0] = 0;
    renderer.compile(object, dummyCam);
    fluidSlots[0].mesh.visible = savedF;
    shapeLayers.forEach((L, i) => { L.geo.instanceCount = 0; L.mesh.visible = savedS[i]; });
    shGeo.instanceCount = 0; shardMesh.visible = savedSh;
    vGeo.instanceCount = 0; vaporMesh.visible = savedVp;
    fGeo.instanceCount = 0; fleckMesh.visible = savedFl;
  }

  return {
    object,
    ring,
    line,
    fan,
    crescent,
    impactCluster,
    crystal,
    puff,
    setHeightAt,
    setFog,
    setSunDir,
    update,
    clear,
    warm,
    get stats() {
      let totalSpikes = 0;
      for (const L of shapeLayers) totalSpikes += L.geo.instanceCount;
      let activeFluids = 0;
      for (const s of fluidSlots) if (s.active) activeFluids++;
      return {
        spikes: totalSpikes,
        shapes: shapeLayers.map((L) => L.geo.instanceCount),
        crusts: activeFluids,
        vapors: vGeo.instanceCount,
        shards: shGeo.instanceCount,
        flecks: fGeo.instanceCount,
      };
    },
  };
}
