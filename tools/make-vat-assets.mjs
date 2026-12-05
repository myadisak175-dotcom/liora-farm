#!/usr/bin/env node
/* ==========================================================================
   tools/make-vat-assets.mjs  —  Offline Houdini-Style VAT 3.0 Asset Baker
   (Vertex Animation Textures: 16-bit Packed RGBA8 Positions + Animated Normals).

   Bakes TWO studio-grade 3D Vertex Animation Texture kits with zero external
   dependencies:
     1) 🔥 Fire Fluid / Pyro-Mesh VAT (`vat-fire-*`):
        - 997-vertex sculpted 3D boiling magma/plasma mushroom crown (subdivided
          icosphere + 5 helical erupting 3D flame tongues).
        - 48-frame Eulerian-Lagrangian fluid advection: explosive blast +
          toroidal mushroom vortex roll + 3D divergence-free Curl Noise +
          thermal buoyancy + per-frame recomputed normals + topological
          crevice curvature (hot magma folds vs. cooling crust) + erosion mask.
     2) ❄️ Ice Crystal Cluster Growth + RBD Shatter VAT (`vat-ice-*`):
        - 925-vertex, 30-piece flat-faceted Gothic crystal crown (1 central
          obelisk + 6 mid angled blades + 11 basal crown spikes + 12 inner
          fracture micro-shards).
        - 48-frame Houdini pipeline: staggered supersonic ground eruption
          (f0..9) -> gleaming 3D freeze & fracture-tremor telegraph (f10..22)
          -> full 3D Rigid-Body quaternion fracture + gravity + ground-plane
          bounce & tumble + staggered sublimation (f23..47).

   16-bit Precision Encoding (Mobile / WebGL2 / iOS Safari Safe):
     - `vat-*-pos.png` (W x 96 RGBA8, flipY=false, NearestFilter):
         Rows  0..47: High byte of normalized XYZ + A = Heat / Energy (0..1)
         Rows 48..95: Low  byte of normalized XYZ + A = Erosion / Solid (0..1)
     - `vat-*-norm.png` (W x 48 RGBA8, flipY=false, NearestFilter):
         Rows  0..47: Animated 3D vertex normal (n*0.5+0.5) + A = Crevice / Tip
     - `vat-*-mesh.json`: compact indexed base geometry + VAT bounds metadata.

   Also baked here, each described over its own function: 💧 the water geyser (`vat-water-*`, `bakeWaterVat`) and
   🔥🕊 the phoenix of flame (`vat-phoenix-*`, `bakePhoenixVat`) and ☢️ the mushroom cloud (`vat-nuke-*`,
   `bakeNukeVat`), both for vfx-sunfall.js.

   Usage:
     node tools/make-vat-assets.mjs                 (every asset)
     node tools/make-vat-assets.mjs --only-water    (the water alone)
     node tools/make-vat-assets.mjs phoenix nuke    (only the ones named: fire, ice, water, phoenix, nuke)
   ========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const FRAMES = 96;
const OUT_DIR = path.resolve('assets/vfx');
fs.mkdirSync(OUT_DIR, { recursive: true });

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Minimal Zero-Dependency PNG Encoder (RGBA8)
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[i] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tb = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([tb, data])), 0);
  return Buffer.concat([len, tb, data, crc]);
}
function writePng(filePath, width, height, pixels) {
  const channels = 4;
  const rowBytes = width * channels;
  const raw = Buffer.alloc((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    const rOff = y * (rowBytes + 1);
    raw[rOff] = 1; // PNG Sub filter
    const sOff = y * rowBytes;
    for (let x = 0; x < rowBytes; x++) {
      const left = x >= channels ? pixels[sOff + x - channels] : 0;
      raw[rOff + 1 + x] = (pixels[sOff + x] - left) & 0xff;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6; // RGBA8
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const compressed = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', compressed), pngChunk('IEND', Buffer.alloc(0))]);
  fs.writeFileSync(filePath, png);
  return png.length;
}

// ---- 3D Value Noise + Analytic-like 3D Divergence-Free Curl Noise
function h31(ix, iy, iz) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function noise3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);
  const c000 = h31(ix, iy, iz),         c100 = h31(ix + 1, iy, iz);
  const c010 = h31(ix, iy + 1, iz),     c110 = h31(ix + 1, iy + 1, iz);
  const c001 = h31(ix, iy, iz + 1),     c101 = h31(ix + 1, iy, iz + 1);
  const c011 = h31(ix, iy + 1, iz + 1), c111 = h31(ix + 1, iy + 1, iz + 1);
  const x00 = c000 + (c100 - c000) * ux, x10 = c010 + (c110 - c010) * ux;
  const x01 = c001 + (c101 - c001) * ux, x11 = c011 + (c111 - c011) * ux;
  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;
  return y0 + (y1 - y0) * uz;
}
function fbm3(x, y, z) {
  return (
    noise3(x, y, z) * 0.56 +
    noise3(x * 2.03 + 13.7, y * 2.03 - 9.1, z * 2.03 + 5.4) * 0.29 +
    noise3(x * 4.07 - 7.3, y * 4.07 + 19.2, z * 4.07 - 11.8) * 0.15
  );
}
function curl3(x, y, z, out) {
  const e = 0.04;
  const p1 = (a, b, c) => fbm3(a, b, c);
  const p2 = (a, b, c) => fbm3(a + 31.4, b - 17.2, c + 47.8);
  const p3 = (a, b, c) => fbm3(a - 23.9, b + 41.6, c - 13.5);
  const dP3dy = (p3(x, y + e, z) - p3(x, y - e, z)) / (2 * e);
  const dP2dz = (p2(x, y, z + e) - p2(x, y, z - e)) / (2 * e);
  const dP1dz = (p1(x, y, z + e) - p1(x, y, z - e)) / (2 * e);
  const dP3dx = (p3(x + e, y, z) - p3(x - e, y, z)) / (2 * e);
  const dP2dx = (p2(x + e, y, z) - p2(x - e, y, z)) / (2 * e);
  const dP1dy = (p1(x, y + e, z) - p1(x, y - e, z)) / (2 * e);
  out[0] = dP3dy - dP2dz;
  out[1] = dP1dz - dP3dx;
  out[2] = dP2dx - dP1dy;
  return out;
}

// ---- Quaternion Helpers for 3D RBD Shatter
function quatFromAxisAngle(ax, ay, az, angle) {
  const half = angle * 0.5;
  const s = Math.sin(half);
  return [ax * s, ay * s, az * s, Math.cos(half)];
}
function quatMul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}
function quatNorm(q) {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}
function rotateVecByQuat(vx, vy, vz, q) {
  const qx = q[0], qy = q[1], qz = q[2], qw = q[3];
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx),
  ];
}

// ---- Shared VAT Pack & Write Helper (16-bit Hi/Lo RGBA8 + Animated Normals)
function packAndSaveVat(prefix, { vertCount, indices, uvs, partIds, framesPos, framesNorm, framesA0, framesA1, framesNormA }) {
  const minP = [Infinity, Infinity, Infinity];
  const maxP = [-Infinity, -Infinity, -Infinity];
  for (let f = 0; f < FRAMES; f++) {
    const P = framesPos[f];
    for (let i = 0; i < vertCount; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      if (x < minP[0]) minP[0] = x;
      if (y < minP[1]) minP[1] = y;
      if (z < minP[2]) minP[2] = z;
      if (x > maxP[0]) maxP[0] = x;
      if (y > maxP[1]) maxP[1] = y;
      if (z > maxP[2]) maxP[2] = z;
    }
  }
  // Tiny safety pad so nothing clips at exact 0 or 65535
  for (let k = 0; k < 3; k++) {
    const pad = Math.max(0.02, (maxP[k] - minP[k]) * 0.01);
    minP[k] -= pad;
    maxP[k] += pad;
  }
  const span = [maxP[0] - minP[0], maxP[1] - minP[1], maxP[2] - minP[2]];

  const posPixels = new Uint8Array(vertCount * FRAMES * 2 * 4);
  const normPixels = new Uint8Array(vertCount * FRAMES * 4);

  for (let f = 0; f < FRAMES; f++) {
    const P = framesPos[f];
    const N = framesNorm[f];
    const A0 = framesA0[f];
    const A1 = framesA1[f];
    const NA = framesNormA[f];

    for (let i = 0; i < vertCount; i++) {
      const qx = clamp(Math.round(((P[i * 3]     - minP[0]) / span[0]) * 65535), 0, 65535);
      const qy = clamp(Math.round(((P[i * 3 + 1] - minP[1]) / span[1]) * 65535), 0, 65535);
      const qz = clamp(Math.round(((P[i * 3 + 2] - minP[2]) / span[2]) * 65535), 0, 65535);

      const hiOff = (f * vertCount + i) * 4;
      posPixels[hiOff]     = (qx >> 8) & 0xff;
      posPixels[hiOff + 1] = (qy >> 8) & 0xff;
      posPixels[hiOff + 2] = (qz >> 8) & 0xff;
      posPixels[hiOff + 3] = clamp(Math.round(A0[i] * 255), 0, 255);

      const loOff = ((FRAMES + f) * vertCount + i) * 4;
      posPixels[loOff]     = qx & 0xff;
      posPixels[loOff + 1] = qy & 0xff;
      posPixels[loOff + 2] = qz & 0xff;
      posPixels[loOff + 3] = clamp(Math.round(A1[i] * 255), 0, 255);

      const nOff = (f * vertCount + i) * 4;
      normPixels[nOff]     = clamp(Math.round((N[i * 3]     * 0.5 + 0.5) * 255), 0, 255);
      normPixels[nOff + 1] = clamp(Math.round((N[i * 3 + 1] * 0.5 + 0.5) * 255), 0, 255);
      normPixels[nOff + 2] = clamp(Math.round((N[i * 3 + 2] * 0.5 + 0.5) * 255), 0, 255);
      normPixels[nOff + 3] = clamp(Math.round(NA[i] * 255), 0, 255);
    }
  }

  const posPath = path.join(OUT_DIR, `${prefix}-pos.png`);
  const normPath = path.join(OUT_DIR, `${prefix}-norm.png`);
  const meshPath = path.join(OUT_DIR, `${prefix}-mesh.json`);

  const posBytes = writePng(posPath, vertCount, FRAMES * 2, posPixels);
  const normBytes = writePng(normPath, vertCount, FRAMES, normPixels);

  // Store rest-frame (frame 12 for preview/bounds) quantized positions rounded to 4 decimals
  const restFrame = framesPos[Math.min(12, FRAMES - 1)];
  const restPos = Array.from(restFrame, (v) => Math.round(v * 1000) / 1000);
  const uvArr = Array.from(uvs, (v) => Math.round(v * 1000) / 1000);
  const meshJson = {
    vertCount,
    frameCount: FRAMES,
    minPos: minP.map((v) => Math.round(v * 10000) / 10000),
    maxPos: maxP.map((v) => Math.round(v * 10000) / 10000),
    positions: restPos,
    uvs: uvArr,
    partIds: Array.from(partIds),
    indices: Array.from(indices),
  };
  const jsonStr = JSON.stringify(meshJson);
  fs.writeFileSync(meshPath, jsonStr);

  console.log(
    `[VAT] ${prefix}: ${vertCount} verts, ${indices.length / 3} tris, ${FRAMES} frames | ` +
    `pos=${(posBytes / 1024).toFixed(1)}KB, norm=${(normBytes / 1024).toFixed(1)}KB, mesh=${(jsonStr.length / 1024).toFixed(1)}KB | ` +
    `bounds=[${meshJson.minPos.map((n) => n.toFixed(2)).join(',')}]..[${meshJson.maxPos.map((n) => n.toFixed(2)).join(',')}]`
  );
}

/* ==========================================================================
   ASSET 1: 🔥 FIRE FLUID / PYRO-MESH VAT (`vat-fire`)
   Subdivided Icosphere (detail 3 -> 642 verts, 1280 tris) + 5 Swirling 3D
   Erupting Flame Tongues (355 verts, 665 tris) = 997 verts, 1,945 tris.
   ========================================================================== */
function buildIcosphere(detail = 3) {
  const phi = (1 + Math.sqrt(5)) * 0.5;
  const verts = [
    [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
    [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
    [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
  ].map(([x, y, z]) => {
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  });

  let tris = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];

  for (let d = 0; d < detail; d++) {
    const midCache = new Map();
    const mid = (a, b) => {
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (midCache.has(k)) return midCache.get(k);
      const va = verts[a], vb = verts[b];
      const mx = (va[0] + vb[0]) * 0.5;
      const my = (va[1] + vb[1]) * 0.5;
      const mz = (va[2] + vb[2]) * 0.5;
      const l = Math.hypot(mx, my, mz);
      const idx = verts.length;
      verts.push([mx / l, my / l, mz / l]);
      midCache.set(k, idx);
      return idx;
    };
    const next = [];
    for (const [a, b, c] of tris) {
      const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    tris = next;
  }
  return { verts, tris };
}

function bakeFireVat() {
  const rng = makeRng(20261241);
  const ico = buildIcosphere(3); // 642 verts, 1280 tris
  const coreCount = ico.verts.length;

  // Build adjacency lists for topological crevice curvature calculation
  const adj = Array.from({ length: coreCount }, () => new Set());
  const indices = [];
  for (const [a, b, c] of ico.tris) {
    indices.push(a, b, c);
    adj[a].add(b); adj[a].add(c);
    adj[b].add(a); adj[b].add(c);
    adj[c].add(a); adj[c].add(b);
  }

  // Add 6 razor-thin sculpted 3D Crescent Flame Blades peeling off the upper mushroom crown
  const TONGUES = 6;
  const RINGS = 9;
  const RADIAL = 6;
  const tongueMeta = [];
  const tongueConfigs = [];
  for (let k = 0; k < TONGUES; k++) {
    const baseAngle = (k / TONGUES) * TAU + (rng() - 0.5) * 0.25;
    tongueConfigs.push({
      baseAngle,
      twist: (k % 2 === 0 ? 1 : -1) * (1.15 + rng() * 0.55),
      startY: 0.72 + (k % 3) * 0.28,
      reachR: 1.35 + rng() * 0.45,
      reachH: 1.75 + rng() * 0.65,
      thick: 0.13 + rng() * 0.04,
      delay: 0.04 + k * 0.02,
      phase: rng() * TAU,
    });
  }

  const uvs = [];
  const partIds = [];
  for (let i = 0; i < coreCount; i++) {
    const v = ico.verts[i];
    uvs.push(Math.atan2(v[2], v[0]) / TAU + 0.5, v[1] * 0.5 + 0.5);
    partIds.push(0); // 0 = main sculpted 3D cauliflower pyro dome
  }

  let vertCursor = coreCount;
  for (let k = 0; k < TONGUES; k++) {
    const startV = vertCursor;
    for (let r = 0; r < RINGS; r++) {
      const s = r / (RINGS - 1);
      for (let j = 0; j < RADIAL; j++) {
        const th = (j / RADIAL) * TAU;
        tongueMeta.push({ k, s, th, isTip: false });
        uvs.push(j / RADIAL, s);
        partIds.push(1 + k);
        vertCursor++;
      }
    }
    const tipIdx = vertCursor;
    tongueMeta.push({ k, s: 1.04, th: 0, isTip: true });
    uvs.push(0.5, 1.0);
    partIds.push(1 + k);
    vertCursor++;

    for (let r = 0; r < RINGS - 1; r++) {
      const rowA = startV + r * RADIAL;
      const rowB = startV + (r + 1) * RADIAL;
      for (let j = 0; j < RADIAL; j++) {
        const jn = (j + 1) % RADIAL;
        indices.push(rowA + j, rowB + jn, rowB + j);
        indices.push(rowA + j, rowA + jn, rowB + jn);
      }
    }
    const topRow = startV + (RINGS - 1) * RADIAL;
    for (let j = 0; j < RADIAL; j++) {
      const jn = (j + 1) % RADIAL;
      indices.push(topRow + j, topRow + jn, tipIdx);
    }
  }

  const vertCount = vertCursor;
  const initDir = ico.verts;

  // Pre-generate 14 volumetric Houdini cauliflower billow lobes (3D metaball-like puffs)
  // that inflate & roll outward-and-upward over the 48 frames so the 3D silhouette has crisp
  // rounded pyro billows separated by deep incandescent magma crevices!
  const LOBES = [];
  for (let l = 0; l < 14; l++) {
    const golden = l * 2.399963;
    const isSkirt = l < 5;
    const isCrown = l >= 10;
    const elev = isSkirt ? (0.12 + rng() * 0.25) : isCrown ? (0.85 + rng() * 0.45) : (0.45 + rng() * 0.45);
    const dirX = Math.cos(golden) * Math.cos(elev);
    const dirY = Math.sin(elev);
    const dirZ = Math.sin(golden) * Math.cos(elev);
    LOBES.push({
      dir: [dirX, dirY, dirZ],
      amp: isCrown ? (0.62 + rng() * 0.25) : isSkirt ? (0.48 + rng() * 0.22) : (0.55 + rng() * 0.24),
      sharp: 3.4 + rng() * 1.8,
      rollSpeed: 0.45 + rng() * 0.55,
      phase: rng() * TAU,
    });
  }

  const framesPos = [];
  const framesNorm = [];
  const framesA0 = []; // Heat (0..1)
  const framesA1 = []; // Erosion solidness (0..1)
  const framesNormA = []; // Crevice concavity (0=outer cauliflower crest, 1=deep incandescent magma valley)
  const curlTmp = [0, 0, 0];

  for (let f = 0; f < FRAMES; f++) {
    const u = f / (FRAMES - 1);
    // C-infinity continuous curves: fast punchy initial blast seamlessly decelerating into
    // uninterrupted buoyant billowing rise & toroidal mushroom roll (ZERO stall or pop!)
    const grow = 1 - Math.exp(-u * 6.0);
    const swell = Math.pow(u, 0.72);
    const rise = u * (0.65 + 0.35 * u);

    const posArr = new Float32Array(vertCount * 3);
    const normArr = new Float32Array(vertCount * 3);
    const a0Arr = new Float32Array(vertCount);
    const a1Arr = new Float32Array(vertCount);
    const naArr = new Float32Array(vertCount);

    // 1) Sculpted 3D Grounded Volcanic Mushroom / Cauliflower Pyro Dome (continuous fluid motion!)
    for (let i = 0; i < coreCount; i++) {
      const [nx, ny, nz] = initDir[i];
      const hNorm = clamp(ny * 0.5 + 0.5, 0, 1); // 0 = ground base, 1 = top crown
      const baseSkirt = Math.exp(-hNorm * 6.5) * 0.52;
      const crownFlare = smoothstep(0.28, 0.88, hNorm) * (0.44 + 0.20 * swell);
      const stemPinch = 1.0 - Math.exp(-Math.pow((hNorm - 0.26) / 0.16, 2)) * (0.20 + 0.08 * swell);

      // Continuous toroidal roll so cauliflower puffs visibly churn UP & OVER the crown from f=0..95!
      const rollAngle = u * 1.95;
      const horiz = Math.hypot(nx, nz) + 1e-5;
      const hx = nx / horiz, hz = nz / horiz;
      const rnx = nx * Math.cos(rollAngle * 0.38) + hx * ny * Math.sin(rollAngle * 0.38);
      const rny = ny * Math.cos(rollAngle * 0.38) - horiz * Math.sin(rollAngle * 0.38);
      const rnz = nz * Math.cos(rollAngle * 0.38) + hz * ny * Math.sin(rollAngle * 0.38);

      // Sum 14 rounded Houdini cauliflower billow lobes -> puffy crests & deep incandescent valleys
      let billow = 0;
      for (let l = 0; l < LOBES.length; l++) {
        const L = LOBES[l];
        const d = Math.max(0, rnx * L.dir[0] + rny * L.dir[1] + rnz * L.dir[2]);
        const puff = Math.pow(d, L.sharp) * L.amp * (0.80 + 0.24 * Math.sin(u * 3.6 * L.rollSpeed + L.phase));
        billow = Math.max(billow, puff) + puff * 0.22;
      }

      const nRaw = fbm3(rnx * 2.3 + 4.1, rny * 2.3 - u * 2.4, rnz * 2.3 - 3.2);
      const fineBillow = (1.0 - Math.abs(nRaw * 2.0 - 1.0)) * 0.30;

      // Start smoothly at impact fireball size (0.44m) so there is zero pop-in discontinuity!
      const radBase = (0.44 + (0.96 + swell * 0.58) * grow) * (stemPinch + baseSkirt + crownFlare);
      const disp = (billow * 0.68 + fineBillow) * (0.30 + 0.90 * grow);
      const rOut = radBase + disp;

      // Continuous upward buoyancy: hugs crater floor at base, rises smoothly to ~3.6m without stalling
      const yProfile = Math.pow(hNorm, 0.84) * (0.52 + (1.85 + rise * 1.35) * grow);
      const yLift = Math.max(0.03, yProfile + (billow * 0.44 + fineBillow * 0.32) * grow * hNorm);

      // Continuous 3D curl turbulence drift
      curl3(nx * 1.4 + 1.7, ny * 1.4 - u * 2.2, nz * 1.4 + 2.9, curlTmp);
      const cw = 0.24 * grow * (0.25 + 0.75 * hNorm);

      posArr[i * 3]     = hx * (horiz * rOut) + curlTmp[0] * cw;
      posArr[i * 3 + 1] = Math.max(0.03, yLift + curlTmp[1] * cw * 0.65);
      posArr[i * 3 + 2] = hz * (horiz * rOut) + curlTmp[2] * cw;

      const valley = clamp(1.0 - billow * 1.25 - fineBillow * 0.8, 0, 1);
      naArr[i] = valley;
    }

    // 2) Evaluate 6 Razor-Thin Crescent 3D Flame Blades curling smoothly off the crown!
    for (let m = 0; m < tongueMeta.length; m++) {
      const idx = coreCount + m;
      const meta = tongueMeta[m];
      const cfg = tongueConfigs[meta.k];
      const tu = clamp((u - cfg.delay) / (1 - cfg.delay), 0, 1);
      const tGrow = 1 - Math.exp(-tu * 5.6);
      const drift = Math.pow(tu, 0.85);
      const s = meta.s;
      const reachS = s * tGrow;

      const angle = cfg.baseAngle + cfg.twist * reachS * (0.72 + 0.52 * drift);
      const rad = 0.55 + cfg.reachR * Math.pow(reachS, 0.78) * (0.85 + 0.38 * drift);
      const height = cfg.startY + cfg.reachH * Math.sin(reachS * Math.PI * 0.62) + drift * 0.85 * s;

      const spX = Math.cos(angle) * rad;
      const spY = height;
      const spZ = Math.sin(angle) * rad;

      const s2 = Math.min(1.05, reachS + 0.05);
      const a2 = cfg.baseAngle + cfg.twist * s2 * (0.72 + 0.52 * drift);
      const r2 = 0.55 + cfg.reachR * Math.pow(s2, 0.78) * (0.85 + 0.38 * drift);
      const h2 = cfg.startY + cfg.reachH * Math.sin(s2 * Math.PI * 0.62) + drift * 0.85 * Math.min(1, s + 0.05);
      let tx = Math.cos(a2) * r2 - spX, ty = h2 - spY, tz = Math.sin(a2) * r2 - spZ;
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      let rx = -tz, ry = 0, rz = tx;
      let rl = Math.hypot(rx, ry, rz);
      if (rl < 1e-4) { rx = 1; ry = 0; rz = 0; rl = 1; }
      rx /= rl; rz /= rl;
      const bx = ty * rz - tz * ry;
      const by = tz * rx - tx * rz;
      const bz = tx * ry - ty * rx;

      const flare = Math.sin(clamp(s, 0, 1) * Math.PI) * 0.92 + (1 - clamp(s, 0, 1)) * 0.12;
      const lifeThick = smoothstep(0.0, 0.12, tu) * (1.0 - smoothstep(0.42, 0.96, tu) * 0.82);
      const bladeW = meta.isTip ? 0 : cfg.thick * 1.9 * flare * lifeThick;
      const bladeT = meta.isTip ? 0 : cfg.thick * 0.38 * flare * lifeThick;

      const ca = Math.cos(meta.th), sa = Math.sin(meta.th);
      const ox = rx * ca * bladeW + bx * sa * bladeT;
      const oy = ry * ca * bladeW + by * sa * bladeT;
      const oz = rz * ca * bladeW + bz * sa * bladeT;

      posArr[idx * 3]     = spX + ox;
      posArr[idx * 3 + 1] = Math.max(0.20, spY + oy);
      posArr[idx * 3 + 2] = spZ + oz;

      a0Arr[idx] = clamp((0.92 - s * 0.28) * (1.0 - smoothstep(0.22, 0.88, tu) * 0.80), 0.05, 1.0);
      const erode = 1.0 - smoothstep(0.30 - s * 0.12, 0.92 - s * 0.08, tu);
      a1Arr[idx] = clamp(erode * smoothstep(0.0, 0.08, tu), 0, 1);
      naArr[idx] = 0.85;
    }

    // Recompute exact area-weighted 3D vertex normals for the entire frame
    for (let tIdx = 0; tIdx < indices.length; tIdx += 3) {
      const ia = indices[tIdx], ib = indices[tIdx + 1], ic = indices[tIdx + 2];
      const ax = posArr[ia * 3], ay = posArr[ia * 3 + 1], az = posArr[ia * 3 + 2];
      const bx = posArr[ib * 3], by = posArr[ib * 3 + 1], bz = posArr[ib * 3 + 2];
      const cx = posArr[ic * 3], cy = posArr[ic * 3 + 1], cz = posArr[ic * 3 + 2];
      const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
      const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
      const fnx = e1y * e2z - e1z * e2y;
      const fny = e1z * e2x - e1x * e2z;
      const fnz = e1x * e2y - e1y * e2x;
      normArr[ia * 3] += fnx; normArr[ia * 3 + 1] += fny; normArr[ia * 3 + 2] += fnz;
      normArr[ib * 3] += fnx; normArr[ib * 3 + 1] += fny; normArr[ib * 3 + 2] += fnz;
      normArr[ic * 3] += fnx; normArr[ic * 3 + 1] += fny; normArr[ic * 3 + 2] += fnz;
    }
    for (let i = 0; i < vertCount; i++) {
      const nx = normArr[i * 3], ny = normArr[i * 3 + 1], nz = normArr[i * 3 + 2];
      const l = Math.hypot(nx, ny, nz) || 1;
      normArr[i * 3] = nx / l;
      normArr[i * 3 + 1] = ny / l;
      normArr[i * 3 + 2] = nz / l;
    }

    // Combine geometric mesh concavity + billow valley depth for high-contrast Houdini Pyro crevices!
    for (let i = 0; i < coreCount; i++) {
      let ax = 0, ay = 0, az = 0, cnt = 0;
      for (const nb of adj[i]) { ax += posArr[nb * 3]; ay += posArr[nb * 3 + 1]; az += posArr[nb * 3 + 2]; cnt++; }
      const dx = (ax / cnt) - posArr[i * 3];
      const dy = (ay / cnt) - posArr[i * 3 + 1];
      const dz = (az / cnt) - posArr[i * 3 + 2];
      const dot = dx * normArr[i * 3] + dy * normArr[i * 3 + 1] + dz * normArr[i * 3 + 2];
      const geoConcave = clamp(0.45 + dot * 7.5, 0, 1);
      const crevice = clamp(naArr[i] * 0.55 + geoConcave * 0.65, 0, 1);
      naArr[i] = crevice;

      const coolWave = smoothstep(0.05, 0.82, u);
      const groundHeat = Math.exp(-posArr[i * 3 + 1] * 0.85) * 0.36 * (1.0 - u * 0.68);
      const crestCool = (1.0 - crevice) * (0.48 + 0.44 * coolWave);
      const heat = clamp(0.96 - crestCool - coolWave * 0.38 + groundHeat + crevice * 0.24, 0.0, 1.0);
      a0Arr[i] = heat;

      // Smooth fade-in and gradual organic erosion tail so the 3D dome melts cleanly into dark Pyro smoke!
      const lobeBias = (1.0 - crevice) * 0.18 + fbm3(posArr[i * 3] * 1.5, posArr[i * 3 + 1] * 1.5, posArr[i * 3 + 2] * 1.5) * 0.16;
      const solid = 1.0 - smoothstep(0.44 - lobeBias * 0.32, 0.99 - lobeBias * 0.18, u);
      a1Arr[i] = clamp(solid * smoothstep(0.0, 0.045, u), 0, 1);
    }

    framesPos.push(posArr);
    framesNorm.push(normArr);
    framesA0.push(a0Arr);
    framesA1.push(a1Arr);
    framesNormA.push(naArr);
  }

  packAndSaveVat('vat-fire', {
    vertCount,
    indices,
    uvs,
    partIds,
    framesPos,
    framesNorm,
    framesA0,
    framesA1,
    framesNormA,
  });
}

/* ==========================================================================
   ASSET 2: ❄️ ICE CRYSTAL CLUSTER GROWTH + RBD SHATTER VAT (`vat-ice`)
   30 independent flat-faceted Gothic crystal pieces (925 verts, 369 tris):
     - 1 Central Hero Obelisk (6-sided, tall)
     - 6 Mid-Ring Angled Crystal Blades (5-sided)
     - 11 Outer Basal Crown Spikes (5-sided)
     - 12 Inner Fracture Micro-Shards (4-sided diamond splinters)
   48 frames: Staggered Eruption (f0..9) -> Gleaming Hold + Fracture Tremor
   (f10..22) -> Full 3D Quaternion RBD Shatter + Gravity Bounce (f23..47).
   ========================================================================== */
function makeFacetedCrystalPiece({ sides, radiusBase, radiusMid, height, tipHeight, asym, rng }) {
  // Local space: Y along crystal growth axis (0 = base, height = apex tip)
  const baseRing = [];
  const midRing = [];
  for (let j = 0; j < sides; j++) {
    const a = (j / sides) * TAU + (rng() - 0.5) * 0.16;
    const rMod = 1.0 + (rng() - 0.5) * asym;
    baseRing.push([Math.cos(a) * radiusBase * rMod, 0, Math.sin(a) * radiusBase * rMod]);
    midRing.push([Math.cos(a + 0.05) * radiusMid * rMod, height - tipHeight, Math.sin(a + 0.05) * radiusMid * rMod]);
  }
  const tip = [(rng() - 0.5) * radiusMid * 0.25, height, (rng() - 0.5) * radiusMid * 0.25];
  const rootTip = [(rng() - 0.5) * radiusBase * 0.18, -radiusBase * 0.65, (rng() - 0.5) * radiusBase * 0.18];

  const localPos = [];
  const localNorm = [];
  const tipWeights = [];
  const localUVs = [];
  const localIdx = [];

  const pushTri = (a, b, c, wa, wb, wc, uva, uvb, uvc) => {
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
    const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const i0 = localPos.length;
    localPos.push(a, b, c);
    localNorm.push([nx, ny, nz], [nx, ny, nz], [nx, ny, nz]);
    tipWeights.push(wa, wb, wc);
    localUVs.push(uva, uvb, uvc);
    localIdx.push(i0, i0 + 1, i0 + 2);
  };

  // Flat-faceted crystal sides (quads split cleanly with shared facet normal)
  for (let j = 0; j < sides; j++) {
    const jn = (j + 1) % sides;
    const b0 = baseRing[j], b1 = baseRing[jn];
    const m0 = midRing[j],  m1 = midRing[jn];
    const u0 = j / sides, u1 = (j + 1) / sides;
    // Compute one flat outward face normal for the quad (b0, m0, m1, b1)
    const e1x = m0[0] - b0[0], e1y = m0[1] - b0[1], e1z = m0[2] - b0[2];
    const e2x = b1[0] - b0[0], e2y = b1[1] - b0[1], e2z = b1[2] - b0[2];
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const i0 = localPos.length;
    localPos.push(b0, m0, m1, b1);
    localNorm.push([nx, ny, nz], [nx, ny, nz], [nx, ny, nz], [nx, ny, nz]);
    tipWeights.push(0.08, 0.72, 0.72, 0.08);
    localUVs.push([u0, 0.0], [u0, 0.72], [u1, 0.72], [u1, 0.0]);
    localIdx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);

    // Chiseled pyramid apex facet (m0, tip, m1) -> outward & upward!
    pushTri(m0, tip, m1, 0.75, 1.0, 0.75, [u0, 0.72], [(u0 + u1) * 0.5, 1.0], [u1, 0.72]);
    // Chiseled fracture root bottom (b0, b1, rootTip) -> outward & downward (solid tumbling chunks!)
    pushTri(b0, b1, rootTip, 0.08, 0.08, 0.22, [u0, 0.0], [u1, 0.0], [(u0 + u1) * 0.5, 0.0]);
  }

  return { localPos, localNorm, tipWeights, localUVs, localIdx };
}

function bakeIceVat() {
  const rng = makeRng(20261252);
  const pieces = [];

  // Build local-to-world orientation quaternion from tilt axis + yaw
  const makeOrientQuat = (azim, tilt) => {
    // Tilt outward along (cos(azim), 0, sin(azim)): rotation axis is (-sin(azim), 0, cos(azim))
    const ax = -Math.sin(azim), az = Math.cos(azim);
    const qTilt = quatFromAxisAngle(ax, 0, az, tilt);
    const qSpin = quatFromAxisAngle(0, 1, 0, rng() * TAU);
    return quatNorm(quatMul(qTilt, qSpin));
  };

  // 1) Central Hero Gothic Crystal Obelisk (6-sided, commanding silhouette!)
  pieces.push({
    tier: 0,
    mesh: makeFacetedCrystalPiece({ sides: 6, radiusBase: 0.44, radiusMid: 0.34, height: 3.15, tipHeight: 1.05, asym: 0.24, rng }),
    rootPos: [0.0, -0.06, 0.0],
    azim: 0.65,
    tilt: 0.16,
    orientQ: makeOrientQuat(0.65, 0.16),
    growStart: 0.0,
    growDur: 0.22,
    shatterFrame: 46,
  });

  // 2) 6 Mid-Ring Angled Crystal Blades
  for (let i = 0; i < 6; i++) {
    const azim = (i / 6) * TAU + (rng() - 0.5) * 0.28;
    const dist = 0.42 + rng() * 0.36;
    const tilt = 0.36 + rng() * 0.24;
    const h = 1.95 + rng() * 0.78;
    pieces.push({
      tier: 1,
      mesh: makeFacetedCrystalPiece({ sides: 5, radiusBase: 0.26 + rng() * 0.09, radiusMid: 0.20 + rng() * 0.07, height: h, tipHeight: h * 0.36, asym: 0.30, rng }),
      rootPos: [Math.cos(azim) * dist, -0.06, Math.sin(azim) * dist],
      azim,
      tilt,
      orientQ: makeOrientQuat(azim, tilt),
      growStart: 0.018 + (i % 3) * 0.016,
      growDur: 0.21,
      shatterFrame: 45 + (i % 3),
    });
  }

  // 3) 11 Outer Basal Crown Spikes
  for (let i = 0; i < 11; i++) {
    const azim = (i / 11) * TAU + 0.19 + (rng() - 0.5) * 0.22;
    const dist = 0.85 + rng() * 0.72;
    const tilt = 0.62 + rng() * 0.34;
    const h = 1.05 + rng() * 0.68;
    pieces.push({
      tier: 2,
      mesh: makeFacetedCrystalPiece({ sides: 5, radiusBase: 0.18 + rng() * 0.08, radiusMid: 0.14 + rng() * 0.06, height: h, tipHeight: h * 0.40, asym: 0.34, rng }),
      rootPos: [Math.cos(azim) * dist, -0.04, Math.sin(azim) * dist],
      azim,
      tilt,
      orientQ: makeOrientQuat(azim, tilt),
      growStart: 0.036 + (i % 4) * 0.015,
      growDur: 0.20,
      shatterFrame: 44 + (i % 4),
    });
  }

  // 4) 12 Inner Fracture Diamond Micro-Shards (burst fastest on RBD shatter!)
  for (let i = 0; i < 12; i++) {
    const azim = (i / 12) * TAU + 0.41 + (rng() - 0.5) * 0.25;
    const dist = 0.22 + rng() * 0.65;
    const tilt = 0.25 + rng() * 0.55;
    const h = 0.58 + rng() * 0.48;
    pieces.push({
      tier: 3,
      mesh: makeFacetedCrystalPiece({ sides: 4, radiusBase: 0.12 + rng() * 0.05, radiusMid: 0.10 + rng() * 0.04, height: h, tipHeight: h * 0.48, asym: 0.36, rng }),
      rootPos: [Math.cos(azim) * dist, 0.12 + rng() * 0.55, Math.sin(azim) * dist],
      azim,
      tilt,
      orientQ: makeOrientQuat(azim, tilt),
      growStart: 0.024 + (i % 3) * 0.018,
      growDur: 0.19,
      shatterFrame: 43 + (i % 3),
    });
  }

  // Assemble unified index buffer + UVs + partIds + RBD initial states
  const indices = [];
  const uvs = [];
  const partIds = [];
  let vertCursor = 0;

  for (let pIdx = 0; pIdx < pieces.length; pIdx++) {
    const p = pieces[pIdx];
    p.startVert = vertCursor;
    const m = p.mesh;

    let cx = 0, cy = 0, cz = 0;
    p.grownWorldPos = [];
    p.grownWorldNorm = [];
    for (let i = 0; i < m.localPos.length; i++) {
      const lp = m.localPos[i];
      const ln = m.localNorm[i];
      const wp = rotateVecByQuat(lp[0], lp[1], lp[2], p.orientQ);
      const wn = rotateVecByQuat(ln[0], ln[1], ln[2], p.orientQ);
      const wx = p.rootPos[0] + wp[0];
      const wy = p.rootPos[1] + wp[1];
      const wz = p.rootPos[2] + wp[2];
      p.grownWorldPos.push([wx, wy, wz]);
      p.grownWorldNorm.push(wn);
      cx += wx; cy += wy; cz += wz;
    }
    const n = m.localPos.length;
    p.centroid = [cx / n, cy / n, cz / n];
    p.relPos = [];
    let maxR = 0;
    for (let i = 0; i < n; i++) {
      const rx = p.grownWorldPos[i][0] - p.centroid[0];
      const ry = p.grownWorldPos[i][1] - p.centroid[1];
      const rz = p.grownWorldPos[i][2] - p.centroid[2];
      p.relPos.push([rx, ry, rz]);
      const d = Math.hypot(rx, ry, rz);
      if (d > maxR) maxR = d;
    }
    p.boundR = maxR * 0.44;
    p.growthAxis = rotateVecByQuat(0, 1, 0, p.orientQ);

    // Smooth, graceful 3D RBD velocity & spin (<= 6 deg/frame at 96 frames -> zero chord-shrink wobble!)
    const outDist = Math.hypot(p.centroid[0], p.centroid[2]) + 1e-4;
    const ox = p.tier === 0 ? Math.cos(p.azim) : p.centroid[0] / outDist;
    const oz = p.tier === 0 ? Math.sin(p.azim) : p.centroid[2] / outDist;
    const radSpd = (p.tier === 0 ? 1.35 : p.tier === 1 ? 2.75 : p.tier === 2 ? 3.85 : 4.95) * (0.84 + rng() * 0.36);
    const upSpd  = (p.tier === 0 ? 4.35 : p.tier === 1 ? 3.95 : p.tier === 2 ? 3.35 : 4.90) * (0.84 + rng() * 0.36);
    p.rbdPos = [...p.centroid];
    p.rbdVel = [ox * radSpd + (rng() - 0.5) * 0.7, upSpd, oz * radSpd + (rng() - 0.5) * 0.7];
    p.rbdQ = [0, 0, 0, 1];
    p.rbdAngVel = [(rng() - 0.5) * 7.2, (rng() - 0.5) * 6.4, (rng() - 0.5) * 7.2];
    p.sublimateStart = 72 + Math.floor(rng() * 10);
    p.rbdInited = false;
    p.lastScale = 1.0;

    for (let i = 0; i < m.localIdx.length; i++) indices.push(vertCursor + m.localIdx[i]);
    for (let i = 0; i < m.localUVs.length; i++) uvs.push(m.localUVs[i][0], m.localUVs[i][1]);
    for (let i = 0; i < n; i++) partIds.push(pIdx);
    vertCursor += n;
  }

  const vertCount = vertCursor;
  const framesPos = [];
  const framesNorm = [];
  const framesA0 = []; // Inner Frost/Diamond Energy Flash (0..1)
  const framesA1 = []; // Solidness / Sublimation Mask (0..1)
  const framesNormA = []; // Crystal Tip / Facet Highlight Factor (0..1)

  const dt = 2.15 / (FRAMES - 1); // matches real-time playback speed cleanly!
  const SUBS = 4;
  const subDt = dt / SUBS;
  const GRAV = -12.8;

  for (let f = 0; f < FRAMES; f++) {
    const u = f / (FRAMES - 1);
    const posArr = new Float32Array(vertCount * 3);
    const normArr = new Float32Array(vertCount * 3);
    const a0Arr = new Float32Array(vertCount);
    const a1Arr = new Float32Array(vertCount);
    const naArr = new Float32Array(vertCount);

    for (let pIdx = 0; pIdx < pieces.length; pIdx++) {
      const p = pieces[pIdx];
      const m = p.mesh;
      const n = m.localPos.length;

      if (f < p.shatterFrame) {
        // Phase 1 & 2: Continuous Glacial Eruption + Alive Crystalline Creep + Smooth Fracture Build-up!
        const gu = clamp((u - p.growStart) / p.growDur, 0, 1);
        // Smooth C1 cubic-out emergence + alive +5.5% glacial creep up to shatter (NEVER dead-still!)
        const emerge = 1.0 - Math.pow(1.0 - gu, 3.0);
        const holdU = clamp((f - (p.growStart + p.growDur) * (FRAMES - 1)) / Math.max(1, p.shatterFrame - (p.growStart + p.growDur) * (FRAMES - 1)), 0, 1);
        const creep = smoothstep(0.0, 1.0, holdU) * 0.055;
        const scale = Math.max(0.008, emerge * (1.0 + creep));
        const bury = (1.0 - emerge) * -0.88 + creep * 0.14;
        p.lastScale = scale;

        // Smooth continuous pre-shatter fracture hum (envelope ramps up & back to 0 cleanly before shatter!)
        const preU = clamp((f - (p.shatterFrame - 10)) / 10, 0, 1);
        const humEnv = Math.sin(preU * Math.PI) * 0.020;
        const tx = Math.sin(preU * TAU * 3.0 + pIdx * 1.7) * humEnv;
        const ty = Math.cos(preU * TAU * 3.0 + pIdx * 2.3) * humEnv * 0.5;
        const tz = Math.sin(preU * TAU * 3.0 + pIdx * 3.1) * humEnv;

        const eruptFlash = Math.exp(-gu * 3.2) * 0.90;
        const preShatterFlash = smoothstep(p.shatterFrame - 10, p.shatterFrame - 1, f) * 0.88;
        const energy = clamp(0.24 + eruptFlash + preShatterFlash, 0, 1);
        const solid = smoothstep(0.0, 0.12, gu);

        let cx = 0, cy = 0, cz = 0;
        for (let i = 0; i < n; i++) {
          const vi = p.startVert + i;
          const lp = m.localPos[i];
          const wp = rotateVecByQuat(lp[0] * scale, lp[1] * scale, lp[2] * scale, p.orientQ);
          const wx = p.rootPos[0] + wp[0] + p.growthAxis[0] * bury + tx;
          const wy = p.rootPos[1] + wp[1] + p.growthAxis[1] * bury + ty;
          const wz = p.rootPos[2] + wp[2] + p.growthAxis[2] * bury + tz;
          posArr[vi * 3]     = wx;
          posArr[vi * 3 + 1] = wy;
          posArr[vi * 3 + 2] = wz;
          cx += wx; cy += wy; cz += wz;

          const wn = p.grownWorldNorm[i];
          normArr[vi * 3]     = wn[0];
          normArr[vi * 3 + 1] = wn[1];
          normArr[vi * 3 + 2] = wn[2];

          a0Arr[vi] = energy;
          a1Arr[vi] = solid;
          naArr[vi] = m.tipWeights[i];
        }
        // Track exact final grown centroid so RBD shatter starts at IDENTICAL position (0.000m jump!)
        p.lastCentroid = [cx / n, cy / n, cz / n];
      } else {
        // Phase 3: Seamless 4x Sub-Stepped 3D Houdini RBD Shatter + Elastic Bounce + Silky Sublimation!
        if (!p.rbdInited) {
          p.rbdInited = true;
          if (p.lastCentroid) p.rbdPos = [...p.lastCentroid];
        } else {
          // Smooth 3-frame fracture acceleration ramp so crystals crack apart fluidly without a harsh snap!
          const framesSince = f - p.shatterFrame;
          const ramp = smoothstep(0.0, 3.0, framesSince);
          const stepDt = subDt * (0.35 + 0.65 * ramp);

          for (let sub = 0; sub < SUBS; sub++) {
            p.rbdVel[1] += GRAV * stepDt;
            p.rbdPos[0] += p.rbdVel[0] * stepDt;
            p.rbdPos[1] += p.rbdVel[1] * stepDt;
            p.rbdPos[2] += p.rbdVel[2] * stepDt;

            const wLen = Math.hypot(p.rbdAngVel[0], p.rbdAngVel[1], p.rbdAngVel[2]);
            if (wLen > 1e-4) {
              const dq = quatFromAxisAngle(p.rbdAngVel[0] / wLen, p.rbdAngVel[1] / wLen, p.rbdAngVel[2] / wLen, wLen * stepDt);
              p.rbdQ = quatNorm(quatMul(dq, p.rbdQ));
            }

            // Smooth ground collision bounce on centroid (NEVER squash/teleport individual vertices!)
            const floorY = Math.max(0.14, p.boundR * 0.58);
            if (p.rbdPos[1] < floorY && p.rbdVel[1] < 0) {
              p.rbdPos[1] = floorY;
              if (p.rbdVel[1] < -0.45) {
                p.rbdVel[1] = -p.rbdVel[1] * 0.42;
                p.rbdVel[0] *= 0.78;
                p.rbdVel[2] *= 0.78;
                p.rbdAngVel[0] *= 0.74;
                p.rbdAngVel[1] *= 0.74;
                p.rbdAngVel[2] *= 0.74;
              } else {
                p.rbdVel[1] = 0;
                p.rbdVel[0] *= 0.90;
                p.rbdVel[2] *= 0.90;
                p.rbdAngVel[0] *= 0.88;
                p.rbdAngVel[1] *= 0.88;
                p.rbdAngVel[2] *= 0.88;
              }
            }
          }
        }

        const framesSinceShatter = f - p.shatterFrame;
        const shatterFlash = Math.exp(-framesSinceShatter * 0.22);
        const subl = 1.0 - smoothstep(p.sublimateStart, FRAMES - 1, f);
        const shrink = p.lastScale * (0.28 + 0.72 * Math.pow(subl, 0.50));

        for (let i = 0; i < n; i++) {
          const vi = p.startVert + i;
          const rp = p.relPos[i];
          const rotP = rotateVecByQuat(rp[0] * shrink, rp[1] * shrink, rp[2] * shrink, p.rbdQ);
          posArr[vi * 3]     = p.rbdPos[0] + rotP[0];
          posArr[vi * 3 + 1] = p.rbdPos[1] + rotP[1];
          posArr[vi * 3 + 2] = p.rbdPos[2] + rotP[2];

          const wn = p.grownWorldNorm[i];
          const rotN = rotateVecByQuat(wn[0], wn[1], wn[2], p.rbdQ);
          normArr[vi * 3]     = rotN[0];
          normArr[vi * 3 + 1] = rotN[1];
          normArr[vi * 3 + 2] = rotN[2];

          a0Arr[vi] = clamp(0.18 + shatterFlash * 0.82, 0, 1);
          a1Arr[vi] = clamp(subl, 0, 1);
          naArr[vi] = m.tipWeights[i];
        }
      }
    }

    framesPos.push(posArr);
    framesNorm.push(normArr);
    framesA0.push(a0Arr);
    framesA1.push(a1Arr);
    framesNormA.push(naArr);
  }

  packAndSaveVat('vat-ice', {
    vertCount,
    indices,
    uvs,
    partIds,
    framesPos,
    framesNorm,
    framesA0,
    framesA1,
    framesNormA,
  });
}

// ============================================================================
// 3) 💧 FLIP-Style Sculpted Liquid Crown Splash + 5 Sweeping Wave Crescents +
//    16 Ballistic 3D Pinching Droplet Blobs VAT (96-frame, ZERO stiff cylinder!)
// ============================================================================
function bakeWaterVat() {
  const rng = makeRng(20261248);
  const indices = [];
  const uvs = [];
  const partIds = [];
  const verts = [];

  function addVert(desc, u, v, pid) {
    const idx = verts.length;
    verts.push(desc);
    uvs.push(u, v);
    partIds.push(pid);
    return idx;
  }

  // ---- Part A: Open Trumpet-Flared Scalloped Liquid Crown Bowl (40 x 14) ----
  // Classic high-speed FLIP splash crown: gracefully concave, flaring wide outward w/ 9 scalloped peaks!
  const colU = 40, colV = 14;
  const colStart = verts.length;
  for (let j = 0; j <= colV; j++) {
    const v = j / colV; // 0 = ground pool merge, 1 = scalloped liquid crown rim
    for (let i = 0; i <= colU; i++) {
      const u = i / colU;
      addVert({ kind: 0, u, v, ang: u * TAU }, u, v, 0.0);
    }
  }
  const colRow = colU + 1;
  for (let j = 0; j < colV; j++) {
    for (let i = 0; i < colU; i++) {
      const a = colStart + j * colRow + i;
      const b = a + 1;
      const c = a + colRow;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  // ---- Part B: 5 Broad Sweeping Genshin/Hokusai Crescent Water-Wave Sheets ----
  // Broad curved concave liquid sheets spiraling UP & OUT around the crown (ideal for Hard-Cut Voronoi erosion!)
  const sheetCount = 5;
  const sLenSeg = 12, sWidSeg = 4;
  for (let s = 0; s < sheetCount; s++) {
    const baseAng = (s / sheetCount) * TAU + (rng() - 0.5) * 0.25;
    const sweepArc = 1.45 + rng() * 0.45; // sweeping spiral angle around crown
    const rStart = 0.65 + rng() * 0.35;
    const rEnd = 2.45 + rng() * 0.75;
    const hPeak = 1.65 + rng() * 0.85;
    const maxW = 0.58 + rng() * 0.20;
    const phase = rng() * 0.08;
    const sStart = verts.length;
    for (let j = 0; j <= sLenSeg; j++) {
      const v = j / sLenSeg; // 0 = base wave tail -> 1 = curling crest tip
      for (let i = 0; i <= sWidSeg; i++) {
        const u = i / sWidSeg; // 0..1 across curved blade width
        addVert({ kind: 1, u, v, baseAng, sweepArc, rStart, rEnd, hPeak, maxW, phase, sid: s }, u, v, 0.25 + (s / sheetCount) * 0.30);
      }
    }
    const sRow = sWidSeg + 1;
    for (let j = 0; j < sLenSeg; j++) {
      for (let i = 0; i < sWidSeg; i++) {
        const a = sStart + j * sRow + i;
        const b = a + 1;
        const c = a + sRow;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  // ---- Part C: 16 Sculpted 3D Pinching Liquid Droplet Blobs (Ballistic Arcs!) ----
  // Smooth 8x6 liquid pearl spheres detaching from crown peaks & arcing with velocity stretch!
  const dropCount = 16;
  const dSegU = 8, dSegV = 6;
  for (let dIdx = 0; dIdx < dropCount; dIdx++) {
    const ang = (dIdx / dropCount) * TAU + (rng() - 0.5) * 0.28;
    const delay = 0.04 + rng() * 0.14;
    const r0 = 0.85 + rng() * 0.45;
    const y0 = 0.85 + rng() * 0.65;
    const vRad = 1.75 + rng() * 1.65;
    const vUp = 2.65 + rng() * 2.15;
    const radius = 0.058 + rng() * 0.052;
    const dStart = verts.length;
    for (let j = 0; j <= dSegV; j++) {
      const phi = (j / dSegV) * Math.PI;
      for (let i = 0; i <= dSegU; i++) {
        const th = (i / dSegU) * TAU;
        const lx = Math.sin(phi) * Math.cos(th);
        const ly = Math.cos(phi);
        const lz = Math.sin(phi) * Math.sin(th);
        addVert(
          { kind: 2, lx, ly, lz, ang, delay, r0, y0, vRad, vUp, radius, did: dIdx },
          i / dSegU,
          j / dSegV,
          0.62 + (dIdx / dropCount) * 0.35,
        );
      }
    }
    const dRow = dSegU + 1;
    for (let j = 0; j < dSegV; j++) {
      for (let i = 0; i < dSegU; i++) {
        const a = dStart + j * dRow + i;
        const b = a + 1;
        const c = a + dRow;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  const vertCount = verts.length;
  const framesPos = [];
  const framesNorm = [];
  const framesA0 = [];
  const framesA1 = [];
  const framesNormA = [];

  for (let f = 0; f < FRAMES; f++) {
    const t = f / (FRAMES - 1); // 0 .. 1
    // Fast juicy initial burst -> graceful liquid flare -> outward collapse & tear apart!
    const surge = Math.pow(smoothstep(0.0, 0.22, t), 0.65);
    const flare = smoothstep(0.0, 0.85, t);
    const gravFall = Math.pow(smoothstep(0.32, 1.0, t), 1.55);
    const spin = t * 2.25;

    const posArr = new Float32Array(vertCount * 3);
    const a0Arr = new Float32Array(vertCount);
    const a1Arr = new Float32Array(vertCount);
    const naArr = new Float32Array(vertCount);

    for (let vi = 0; vi < vertCount; vi++) {
      const d = verts[vi];
      let x = 0, y = 0, z = 0;
      let foam = 0, solid = 1, tipW = 0;

      if (d.kind === 0) {
        // ---- Open Trumpet-Flared Scalloped FLIP Crown Bowl ----
        const v = d.v;
        const ang = d.ang - spin * (0.28 + 0.35 * v);

        // 9 organic asymmetric crown spikes along the upper lip!
        const crownLobe =
          Math.sin(d.ang * 9.0 + 0.4) * 0.42 +
          Math.sin(d.ang * 5.0 - 1.3) * 0.34 +
          Math.cos(d.ang * 13.0 + 2.1) * 0.16;
        const spikeLift = smoothstep(0.35, 1.0, v) * (0.26 + 0.36 * crownLobe);

        // Concave open trumpet flare: wide foot -> graceful sweeping curve outward -> curled thin lip!
        const baseR = 0.68 + flare * 0.85;
        const lipFlare = Math.pow(v, 1.45) * (1.25 + flare * 1.15) * (1.0 + 0.14 * crownLobe);
        const ripple = (fbm3(Math.cos(ang) * 1.8 + 3.0, v * 3.0 - t * 4.5, Math.sin(ang) * 1.8 + 3.0) - 0.5) * 0.24;
        const r = (baseR + lipFlare) * (0.42 + 0.58 * surge) + ripple * v;

        // Height rises smoothly with crown peaks, curls slightly over at tip, and settles under gravity
        const maxH = (1.72 + spikeLift * 1.25) * surge * (1.0 - gravFall * 0.48);
        const curlBack = v > 0.84 ? Math.pow((v - 0.84) / 0.16, 1.8) * 0.28 * flare : 0.0;
        y = Math.max(0.01, Math.sin(v * Math.PI * 0.54) * maxH - curlBack + ripple * 0.14 * v);
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r;

        // Foam only on razor-thin outer crown rim (v > 0.78) so the body stays crystal-clear refracting glass!
        foam = clamp(smoothstep(0.76, 1.0, v) * (0.65 + 0.35 * Math.max(0, crownLobe)) + (1.0 - smoothstep(0.0, 0.14, v)) * 0.30, 0, 1);
        // Directional Hard-Cut Erosion eats organically from the scalloped tips downward!
        const erodeStart = 0.44 + (1.0 - v) * 0.20;
        solid = clamp((1.0 - smoothstep(erodeStart, 0.98, t)) * smoothstep(0.0, 0.04, t), 0, 1);
        tipW = clamp(v, 0, 1);
      } else if (d.kind === 1) {
        // ---- 5 Broad Sweeping Genshin/Hokusai Crescent Water-Wave Sheets ----
        const lt = clamp((t - d.phase) / Math.max(0.1, 1.0 - d.phase), 0, 1);
        const sGrow = Math.pow(smoothstep(0.0, 0.26, lt), 0.68);
        const v = d.v;
        const side = (d.u - 0.5) * 2.0; // -1 .. +1 across curved wave width

        // Crescent blade width: sleek tail -> broad curving wave belly -> pointed splash crest tip!
        const widthEnv = Math.sin(Math.pow(v, 0.78) * Math.PI) * (0.85 + 0.25 * (1.0 - v));
        const halfW = d.maxW * widthEnv * (0.45 + 0.65 * sGrow);

        const sweep = d.baseAng + v * d.sweepArc * (0.55 + 0.45 * sGrow) - lt * 1.10;
        const rCenter = lerp(d.rStart, d.rEnd, Math.pow(v, 0.85)) * (0.50 + 0.55 * sGrow + 0.28 * lt);
        // Graceful upward arching wave crest that gently drops late in life
        const hCenter = Math.sin(Math.pow(v, 0.75) * Math.PI * 0.86) * d.hPeak * sGrow * (1.0 - Math.pow(smoothstep(0.45, 1.0, lt), 1.4) * 0.42) + 0.18;

        // Concave shell cross-section tilted outward like a real breaking ocean wave!
        const cup = (1.0 - side * side) * 0.22 * widthEnv;
        const cx = Math.cos(sweep), cz = Math.sin(sweep);
        const tiltRad = side * halfW * 0.58 + cup;
        const tiltY = side * halfW * 0.82;

        x = cx * (rCenter + tiltRad);
        z = cz * (rCenter + tiltRad);
        y = Math.max(0.03, hCenter + tiltY);

        // Crisp white foam ONLY on the leading top lip (side > 0.55) & curling tip (v > 0.75)!
        foam = clamp(smoothstep(0.45, 1.0, side) * 0.78 + smoothstep(0.72, 1.0, v) * 0.55, 0, 1);
        solid = clamp((1.0 - smoothstep(0.40, 0.96, lt + (1.0 - v) * 0.16)) * smoothstep(0.0, 0.05, lt), 0, 1);
        tipW = clamp(v * 0.75 + Math.abs(side) * 0.25, 0, 1);
      } else {
        // ---- 16 Sculpted 3D Ballistic Liquid Droplet Blobs ----
        const lt = clamp((t - d.delay) / Math.max(0.1, 1.0 - d.delay), 0, 1);
        const dtPhys = lt * 1.15; // seconds of ballistic flight
        const g = 7.4;
        const rPos = d.r0 + d.vRad * dtPhys * (1.0 - 0.18 * lt);
        const yPos = Math.max(0.04, d.y0 + d.vUp * dtPhys - 0.5 * g * dtPhys * dtPhys);
        const cx = Math.cos(d.ang), cz = Math.sin(d.ang);

        // Instantaneous velocity tangent to stretch the 3D droplet smoothly into a teardrop!
        const vr = d.vRad * (1.0 - 0.36 * lt);
        const vy = d.vUp - g * dtPhys;
        const vx = cx * vr, vz = cz * vr;
        const vl = Math.hypot(vx, vy, vz) || 1;
        const fx = vx / vl, fy = vy / vl, fz = vz / vl;
        // Orthonormal basis around flight vector
        let rx = -fz, ry = 0, rz = fx;
        const rl = Math.hypot(rx, ry, rz) || 1;
        rx /= rl; rz /= rl;
        const ux = fy * rz - fz * ry;
        const uy = fz * rx - fx * rz;
        const uz = fx * ry - fy * rx;

        const lifeEnv = smoothstep(0.0, 0.08, lt) * (1.0 - smoothstep(0.68, 0.98, lt));
        const rad = d.radius * lifeEnv;
        const stretch = 1.0 + Math.min(1.6, vl * 0.22);
        const invS = 1.0 / Math.sqrt(stretch);

        const sx = d.lx * rad * invS;
        const sy = d.ly * rad * stretch;
        const sz = d.lz * rad * invS;

        x = cx * rPos + rx * sx + fx * sy + ux * sz;
        y = Math.max(0.02, yPos + ry * sx + fy * sy + uy * sz);
        z = cz * rPos + rz * sx + fz * sy + uz * sz;

        foam = 0.08; // crystal-clear jewel liquid droplet!
        solid = lifeEnv > 0.02 ? 1.0 : 0.0;
        tipW = 0.92;
      }

      posArr[vi * 3] = x;
      posArr[vi * 3 + 1] = y;
      posArr[vi * 3 + 2] = z;
      a0Arr[vi] = foam;
      a1Arr[vi] = solid;
      naArr[vi] = tipW;
    }

    // Recompute smooth area-weighted vertex normals for true Screen-Space Liquid Refraction!
    const normArr = new Float32Array(vertCount * 3);
    for (let k = 0; k < indices.length; k += 3) {
      const ia = indices[k], ib = indices[k + 1], ic = indices[k + 2];
      const ax = posArr[ia * 3], ay = posArr[ia * 3 + 1], az = posArr[ia * 3 + 2];
      const bx = posArr[ib * 3], by = posArr[ib * 3 + 1], bz = posArr[ib * 3 + 2];
      const cx = posArr[ic * 3], cy = posArr[ic * 3 + 1], cz = posArr[ic * 3 + 2];
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      normArr[ia * 3] += nx; normArr[ia * 3 + 1] += ny; normArr[ia * 3 + 2] += nz;
      normArr[ib * 3] += nx; normArr[ib * 3 + 1] += ny; normArr[ib * 3 + 2] += nz;
      normArr[ic * 3] += nx; normArr[ic * 3 + 1] += ny; normArr[ic * 3 + 2] += nz;
    }
    for (let vi = 0; vi < vertCount; vi++) {
      const nx = normArr[vi * 3], ny = normArr[vi * 3 + 1], nz = normArr[vi * 3 + 2];
      const nl = Math.hypot(nx, ny, nz);
      if (nl > 1e-5) {
        normArr[vi * 3] = nx / nl;
        normArr[vi * 3 + 1] = ny / nl;
        normArr[vi * 3 + 2] = nz / nl;
      } else {
        normArr[vi * 3] = 0; normArr[vi * 3 + 1] = 1; normArr[vi * 3 + 2] = 0;
      }
    }

    framesPos.push(posArr);
    framesNorm.push(normArr);
    framesA0.push(a0Arr);
    framesA1.push(a1Arr);
    framesNormA.push(naArr);
  }

  packAndSaveVat('vat-water', {
    vertCount,
    indices,
    uvs,
    partIds,
    framesPos,
    framesNorm,
    framesA0,
    framesA1,
    framesNormA,
  });
}

/* ==========================================================================
   ASSET 4: 🔥🕊 PHOENIX OF FLAME VAT (`vat-phoenix`), for ☀️ ตะวันถล่ม (vfx-sunfall.js, 5 Dec 2026)
   A phoenix made of blades of flame: a body (a lathe, 98 verts), a crest of three, two wing arms, eleven feathers
   a wing, five tail plumes = 1,174 verts, 2,088 tris. It faces +Z; the runtime turns it to the caster.
   Over its 96 frames: it comes up out of the ground folded (f0..15), throws its wings open in a tall V with an
   overshoot, the feathers following one after another (f6..33), still rising, beats once, slowly (f34..63), then
   lifts away and burns from the feather tips inward, the tail from its ends up, the wing arms, the body and the
   head last (f58..95).
   Each blade is a flat diamond in section; uv.x is 0 on its spine and 1 on its edges (the runtime tears the
   edges into tongues of flame there), uv.y runs root to tip. Alpha channels: A0 heat, A1 how much is left,
   normal's A how far along the blade (0 on the body).
   ========================================================================== */
function bakePhoenixVat() {
  const N_F = 11;                                    // feathers a wing
  const easeOut = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const easeOutBack = (x) => { x = clamp(x, 0, 1); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
  const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  const uvs = [], partIds = [], indices = [];
  let vertCursor = 0;

  // ---- the body: a lathe about its spine, a point under it and the beak's point over it
  const BODY_RINGS = 12, BODY_RAD = 8;
  for (let r = 0; r < BODY_RINGS; r++) for (let j = 0; j < BODY_RAD; j++) { uvs.push(0, r / (BODY_RINGS - 1)); partIds.push(0); vertCursor++; }
  const bodyBottom = vertCursor++; uvs.push(0, 0); partIds.push(0);
  const bodyBeak = vertCursor++; uvs.push(0, 1); partIds.push(0);
  for (let r = 0; r < BODY_RINGS - 1; r++) for (let j = 0; j < BODY_RAD; j++) {
    const jn = (j + 1) % BODY_RAD, a = r * BODY_RAD + j, b = r * BODY_RAD + jn, c = (r + 1) * BODY_RAD + j, d = (r + 1) * BODY_RAD + jn;
    indices.push(a, c, b, b, c, d);
  }
  for (let j = 0; j < BODY_RAD; j++) {
    const jn = (j + 1) % BODY_RAD;
    indices.push(bodyBottom, j, jn);
    indices.push(bodyBeak, (BODY_RINGS - 1) * BODY_RAD + jn, (BODY_RINGS - 1) * BODY_RAD + j);
  }

  // ---- the blades
  const blades = [];
  const addBlade = (def) => {
    def.start = vertCursor;
    for (let r = 0; r < def.rings; r++) for (let j = 0; j < 4; j++) { uvs.push(j % 2 === 0 ? 1 : 0, r / (def.rings - 1)); partIds.push(def.part); vertCursor++; }
    for (let r = 0; r < def.rings - 1; r++) for (let j = 0; j < 4; j++) {
      const jn = (j + 1) % 4, a = def.start + r * 4 + j, b = def.start + r * 4 + jn, c = def.start + (r + 1) * 4 + j, d = def.start + (r + 1) * 4 + jn;
      indices.push(a, c, b, b, c, d);
    }
    blades.push(def);
  };
  for (let k = 0; k < 3; k++) addBlade({ kind: 'crest', k, rings: 6, part: 1 });
  for (const side of [1, -1]) addBlade({ kind: 'arm', side, rings: 10, part: 2 });
  for (const side of [1, -1]) for (let j = 0; j < N_F; j++) addBlade({ kind: 'feather', side, j, rings: 8, part: 3 + j });
  for (let k = 0; k < 5; k++) addBlade({ kind: 'tail', k, rings: 11, part: 20 + k });
  const vertCount = vertCursor;

  // a wing's arm: a curve from the shoulder to the wingtip, folded down along the body or thrown up in a V
  const FOLD = [[0.50, 5.6, 0.0], [1.25, 4.7, -0.7], [1.45, 3.0, -0.8], [0.90, 1.6, -0.5]];
  const OPEN = [[0.50, 5.6, 0.0], [2.30, 8.7, -0.35], [4.70, 10.3, -0.2], [5.60, 11.5, 0.45]];
  const armAt = (cp, a) => {
    const b = 1 - a, w0 = b * b * b, w1 = 3 * b * b * a, w2 = 3 * b * a * a, w3 = a * a * a;
    return [0, 1, 2].map((i) => cp[0][i] * w0 + cp[1][i] * w1 + cp[2][i] * w2 + cp[3][i] * w3);
  };

  const framesPos = [], framesNorm = [], framesA0 = [], framesA1 = [], framesNormA = [];
  const curlTmp = [0, 0, 0];
  const line = [];                                   // a blade's centre line this frame: [x, y, z] a ring

  for (let f = 0; f < FRAMES; f++) {
    const u = f / (FRAMES - 1);
    const posArr = new Float32Array(vertCount * 3), normArr = new Float32Array(vertCount * 3);
    const a0Arr = new Float32Array(vertCount), a1Arr = new Float32Array(vertCount), naArr = new Float32Array(vertCount);

    const rise = -3.4 * (1 - easeOut(u / 0.16)) + 2.2 * smoothstep(0.10, 0.50, u) + 1.9 * smoothstep(0.58, 1.0, u);     // (up out of the ground, on up as the wings open, away as it burns)
    let sp = easeOutBack((u - 0.06) / 0.30);
    sp += 0.075 * Math.sin((u - 0.36) * TAU * 1.7) * smoothstep(0.36, 0.44, u) * (1 - smoothstep(0.60, 0.70, u));
    sp += 0.15 * smoothstep(0.64, 1.0, u);
    const cool = 1 - 0.42 * smoothstep(0.62, 1.0, u);
    const flash = 0.22 * smoothstep(0.14, 0.26, u) * (1 - smoothstep(0.30, 0.46, u));
    const born = smoothstep(0.0, 0.05, u);
    const armCp = (side) => FOLD.map((p, i) => [side * (p[0] + (OPEN[i][0] - p[0]) * sp), p[1] + (OPEN[i][1] - p[1]) * sp + rise, p[2] + (OPEN[i][2] - p[2]) * sp]);

    // 1) the body
    const grow = easeOut(u / 0.10);
    const spine = (h) => [0, 3.0 + 4.55 * h + rise, -0.15 + 0.75 * h * h];
    for (let r = 0; r < BODY_RINGS; r++) {
      const h = r / (BODY_RINGS - 1), c = spine(h);
      const ch = (h - 0.48) / 0.24, hd = (h - 0.93) / 0.07;
      const rad = (0.20 + 0.56 * Math.exp(-ch * ch) + 0.20 * Math.exp(-hd * hd)) * grow * (1 + 0.035 * Math.sin(u * 40 + h * 9));
      for (let j = 0; j < BODY_RAD; j++) {
        const th = (j / BODY_RAD) * TAU, i = r * BODY_RAD + j;
        posArr[i * 3] = c[0] + Math.cos(th) * rad;
        posArr[i * 3 + 1] = c[1];
        posArr[i * 3 + 2] = c[2] + Math.sin(th) * rad * 0.86;
        const tE = 0.78 + 0.12 * h;
        a0Arr[i] = clamp(1.0 * cool + flash, 0.05, 1);
        a1Arr[i] = (1 - smoothstep(tE, tE + 0.07, u)) * born;
        naArr[i] = 0;
      }
    }
    const tailBase = spine(0), head = spine(1);
    posArr.set([tailBase[0], tailBase[1] - 0.35 * grow, tailBase[2]], bodyBottom * 3);
    posArr.set([head[0], head[1] - 0.18, head[2] + 0.80 * grow], bodyBeak * 3);
    a0Arr[bodyBottom] = a0Arr[bodyBeak] = clamp(cool + flash, 0.05, 1);
    a1Arr[bodyBottom] = (1 - smoothstep(0.78, 0.85, u)) * born;
    a1Arr[bodyBeak] = (1 - smoothstep(0.90, 0.97, u)) * born;

    // 2) the blades
    for (const bl of blades) {
      const rings = bl.rings;
      let width0 = 0.4, thick = 0.2, heat0 = 0.98, heatDrop = 0.5, tE0 = 0.62, tESpan = 0.22, tEFade = 0.15, appear = 0.02;
      let cp = null;
      line.length = 0;
      if (bl.kind === 'arm') {
        cp = armCp(bl.side);
        for (let r = 0; r < rings; r++) line.push(armAt(cp, (r / (rings - 1)) * 0.97));
        width0 = 0.40; thick = 0.55; heat0 = 1.0; heatDrop = 0.3; tE0 = 0.60; tESpan = 0.16; tEFade = 0.12;
      } else if (bl.kind === 'feather') {
        cp = armCp(bl.side);
        const jn = bl.j / (N_F - 1);
        const root = armAt(cp, 0.10 + 0.90 * Math.pow(jn, 0.9));
        root[2] += 0.035 * bl.j;                                              // (laid over each other like shingles)
        // folded they all hang down; open they fan from hanging down (the innermost) round to flaring up and out (the outermost)
        const phiOpen = (10 + 140 * Math.pow(jn, 1.1)) * Math.PI / 180, phiFold = (3 + 5 * jn) * Math.PI / 180;
        const phi = phiFold + (phiOpen - phiFold) * clamp(sp, 0, 1.3);
        const dir = norm3([bl.side * Math.sin(phi), -Math.cos(phi), 0.06]);
        const ext = easeOutBack((u - 0.07 - 0.010 * bl.j) / 0.24);
        const len = (3.5 + 1.5 * Math.sin(Math.PI * Math.pow(jn, 0.8) * 0.9)) * (0.30 + 0.70 * ext);
        const wAx = norm3(cross([0, 0, 1], dir));
        for (let r = 0; r < rings; r++) {
          const s = r / (rings - 1), s2 = s * s;
          const c = [
            root[0] + dir[0] * len * s + bl.side * 0.25 * len * 0.22 * s2,
            root[1] + dir[1] * len * s + 0.75 * len * 0.22 * s2,
            root[2] + dir[2] * len * s + 0.15 * len * 0.22 * s2,
          ];
          const wv = 0.05 * len * s2 * Math.sin(7 * s - u * 26 + bl.j * 1.3), wz = 0.24 * s2 * Math.sin(5 * s - u * 20 + bl.j * 0.7 + bl.side);
          c[0] += wAx[0] * wv; c[1] += wAx[1] * wv; c[2] += wz;
          curl3(c[0] * 0.35 + bl.j * 1.7, c[1] * 0.35 - u * 7, c[2] * 0.35 + bl.side * 3, curlTmp);
          const cw = 0.05 + 0.40 * s2;
          c[0] += curlTmp[0] * cw; c[1] += curlTmp[1] * cw; c[2] += curlTmp[2] * cw * 0.5;
          line.push(c);
        }
        width0 = (0.66 - 0.22 * jn) * (0.55 + 0.45 * ext); thick = 0.20;
        tE0 = 0.62 - 0.08 * jn; tESpan = 0.18; tEFade = 0.12; appear = 0.05 + 0.010 * bl.j;
      } else if (bl.kind === 'crest') {
        const head2 = spine(0.97), k = bl.k - 1;
        const dir = norm3([k * 0.30, 0.85, -0.55]);
        const len = (1.5 + (bl.k === 1 ? 0.6 : 0)) * easeOutBack((u - 0.10) / 0.22);
        for (let r = 0; r < rings; r++) {
          const s = r / (rings - 1), s2 = s * s;
          line.push([
            head2[0] + dir[0] * len * s + 0.16 * Math.sin(u * 30 + bl.k * 2 + s * 3) * s2,
            head2[1] + 0.30 + dir[1] * len * s - 0.25 * len * s2,
            head2[2] - 0.05 + dir[2] * len * s - 0.55 * len * s2,
          ]);
        }
        width0 = 0.24; thick = 0.30; heat0 = 1.0; heatDrop = 0.35; tE0 = 0.80; tESpan = 0.08; tEFade = 0.07; appear = 0.09;
      } else {                                                                  // a tail plume
        const k = bl.k - 2, root = spine(0.04);
        const len = easeOut(u / 0.22);
        const drop = Math.max(0.3, root[1] - 0.45);
        for (let r = 0; r < rings; r++) {
          const s = (r / (rings - 1)) * len, s2 = s * s;
          const c = [
            root[0] + Math.sin(k * 0.5) * (1.7 * s + 4.4 * s2) + 0.40 * s * Math.sin(4.5 * s - u * 14 + bl.k),
            Math.max(0.22, root[1] - drop * (1 - Math.pow(1 - s, 1.6)) + (1.5 - Math.abs(k) * 0.25) * s2 * s2),
            root[2] - 0.05 + (0.9 - Math.abs(k) * 0.15) * s + 0.30 * s * Math.sin(3.7 * s - u * 11 + bl.k * 2),
          ];
          curl3(c[0] * 0.3 + bl.k * 2.1, c[1] * 0.3 - u * 5, c[2] * 0.3, curlTmp);
          c[0] += curlTmp[0] * 0.5 * s2; c[2] += curlTmp[2] * 0.4 * s2;
          line.push(c);
        }
        width0 = 0.60 - Math.abs(k) * 0.06; thick = 0.22; heat0 = 0.92; heatDrop = 0.50; tE0 = 0.50; tESpan = 0.28; tEFade = 0.12; appear = 0.04;
      }

      for (let r = 0; r < rings; r++) {
        const s = r / (rings - 1);
        const p = line[r], pa = line[Math.max(0, r - 1)], pb = line[Math.min(rings - 1, r + 1)];
        const t = norm3([pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]]);
        let wAx = cross([0, 0, 1], t);
        if (Math.hypot(wAx[0], wAx[1], wAx[2]) < 1e-3) wAx = [1, 0, 0];
        wAx = norm3(wAx);
        const nAx = cross(t, wAx);
        const leaf = bl.kind === 'arm' ? (1 - 0.72 * s) + 0.12 : Math.sin(Math.PI * Math.pow(s, 0.75)) * 0.9 + 0.1 * (1 - s);
        const W = width0 * leaf * (r === rings - 1 && bl.kind !== 'arm' ? 0 : 1), Th = W * thick + (r === rings - 1 ? 0 : 0.015);
        for (let j = 0; j < 4; j++) {
          const i = bl.start + r * 4 + j, ca = j === 0 ? 1 : j === 2 ? -1 : 0, sa = j === 1 ? 1 : j === 3 ? -1 : 0;
          posArr[i * 3] = p[0] + wAx[0] * ca * W + nAx[0] * sa * Th;
          posArr[i * 3 + 1] = p[1] + wAx[1] * ca * W + nAx[1] * sa * Th;
          posArr[i * 3 + 2] = p[2] + wAx[2] * ca * W + nAx[2] * sa * Th;
          const tE = tE0 + tESpan * (1 - s);
          a0Arr[i] = clamp((heat0 - heatDrop * s) * cool + flash, 0.05, 1);
          a1Arr[i] = (1 - smoothstep(tE, tE + tEFade, u)) * smoothstep(appear, appear + 0.05, u);
          naArr[i] = s;
        }
      }
    }

    // 3) this frame's normals
    for (let tIdx = 0; tIdx < indices.length; tIdx += 3) {
      const ia = indices[tIdx], ib = indices[tIdx + 1], ic = indices[tIdx + 2];
      const ax = posArr[ia * 3], ay = posArr[ia * 3 + 1], az = posArr[ia * 3 + 2];
      const e1x = posArr[ib * 3] - ax, e1y = posArr[ib * 3 + 1] - ay, e1z = posArr[ib * 3 + 2] - az;
      const e2x = posArr[ic * 3] - ax, e2y = posArr[ic * 3 + 1] - ay, e2z = posArr[ic * 3 + 2] - az;
      const fnx = e1y * e2z - e1z * e2y, fny = e1z * e2x - e1x * e2z, fnz = e1x * e2y - e1y * e2x;
      for (const i of [ia, ib, ic]) { normArr[i * 3] += fnx; normArr[i * 3 + 1] += fny; normArr[i * 3 + 2] += fnz; }
    }
    for (let i = 0; i < vertCount; i++) {
      const l = Math.hypot(normArr[i * 3], normArr[i * 3 + 1], normArr[i * 3 + 2]);
      if (l > 1e-8) { normArr[i * 3] /= l; normArr[i * 3 + 1] /= l; normArr[i * 3 + 2] /= l; } else { normArr[i * 3 + 2] = 1; }
    }

    framesPos.push(posArr); framesNorm.push(normArr); framesA0.push(a0Arr); framesA1.push(a1Arr); framesNormA.push(naArr);
  }

  packAndSaveVat('vat-phoenix', { vertCount, indices, uvs, partIds, framesPos, framesNorm, framesA0, framesA1, framesNormA });
}

/* ==========================================================================
   ASSET 5: ☢️ MUSHROOM CLOUD VAT (`vat-nuke`), where ☀️ ตะวันถล่ม lands (vfx-sunfall.js, 5 Dec 2026:
   "โดมเห็ดไฟ อะ อยาก ให้มัน ดู เหมือน ระเบิด นิวเคลียร์ไป เลย")
   A mushroom cloud in four parts, 2,017 verts, 3,960 tris, about 18 m tall and 19 m across at its end:
     part 0  the cap (a lathe, 1,145 verts): a white-hot ball swelling on the ground, that lifts, flattens and
             grows a rolled rim (a vortex ring: its skin rolls outward and under all the while)
     part 1  the stem (336): from the ground up into the cap, a flared skirt at its foot, its skin drawn upward
     part 2  the base surge (320): a low ring of dust and fire rolling out round the stem's foot (inside 6.8 m: never as far as she stands)
     part 3, 4  two condensation rings (108 each) round the stem: thin hoops, running outward
   It burns away from the cap's middle and the stem's foot, the cap's rolled rim last: a ring of fire in the sky
   (what the phoenix opens its wings in). Alpha channels as the fire's: A0 heat, A1 how much is left, the normal's
   A how deep a fold the point is in (1: a hot valley between two billows).
   The cap's size over its life is `nukeCapAt` here and in vfx-vat.js (where its embers are shed): keep them alike.
   ========================================================================== */
function nukeCapAt(u) {
  const easeOut = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const ball = easeOut(u / 0.055);                                      // the ball of fire swelling on the ground
  const rise = 1 - Math.pow(1 - clamp((u - 0.07) / 0.60, 0, 1), 2.4);   // the lift: fast off the ground, slowing as it tops out
  const late = smoothstep(0.45, 1.0, u);                                // its last slow climb and spread
  return {
    ball, rise, late,
    Rc: 1.2 + 4.3 * ball + 2.9 * rise + 1.1 * late,                     // the cap's radius
    H: 0.5 + 0.9 * ball + 9.6 * rise + 1.3 * late,                      // the height of its widest
  };
}
function bakeNukeVat() {
  const CAP_RINGS = 26, CAP_SEG = 44, STEM_RINGS = 14, STEM_SEG = 24, SURGE_MIN = 8, SURGE_SEG = 40, RING_SEG = 36;
  const easeOut = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const puffs = (n) => clamp(Math.abs(n * 2 - 1) * 1.9, 0, 1);          // 0 in a crease between two billows, 1 on a billow's crown
  const uvs = [], partIds = [], indices = [];
  let cursor = 0;
  const lattice = (rows, seg, part, wrapRows) => {          // rows x seg points, closed round; wrapRows: closed along the rows too (a torus)
    const start = cursor;
    for (let r = 0; r < rows; r++) for (let j = 0; j < seg; j++) { uvs.push(j / seg, r / Math.max(1, rows - 1)); partIds.push(part); cursor++; }
    const rmax = wrapRows ? rows : rows - 1;
    for (let r = 0; r < rmax; r++) for (let j = 0; j < seg; j++) {
      const rn = (r + 1) % rows, jn = (j + 1) % seg;
      const a = start + r * seg + j, b = start + r * seg + jn, c = start + rn * seg + j, d = start + rn * seg + jn;
      indices.push(a, c, b, b, c, d);
    }
    return start;
  };
  const capPole = cursor++; uvs.push(0.5, 0); partIds.push(0);
  const capStart = lattice(CAP_RINGS, CAP_SEG, 0, false);
  for (let j = 0; j < CAP_SEG; j++) indices.push(capPole, capStart + j, capStart + (j + 1) % CAP_SEG);
  const stemStart = lattice(STEM_RINGS, STEM_SEG, 1, false);
  const surgeStart = lattice(SURGE_MIN, SURGE_SEG, 2, true);
  const ringStart = [lattice(3, RING_SEG, 3, true), lattice(3, RING_SEG, 4, true)];
  const vertCount = cursor;

  const framesPos = [], framesNorm = [], framesA0 = [], framesA1 = [], framesNormA = [];
  for (let f = 0; f < FRAMES; f++) {
    const u = f / (FRAMES - 1);
    const posArr = new Float32Array(vertCount * 3), normArr = new Float32Array(vertCount * 3);
    const a0Arr = new Float32Array(vertCount), a1Arr = new Float32Array(vertCount), naArr = new Float32Array(vertCount);

    const { rise, Rc, H } = nukeCapAt(u);
    const ht = Rc * (1.0 - 0.56 * rise);                                // how high its top stands over its widest
    const b = Rc * (0.12 + 0.30 * rise);                                // the rolled rim's radius
    const Rs = Rc * 0.22;                                               // the stem's
    const born = smoothstep(0.0, 0.02, u);
    const capHeat = 1.0 - 0.28 * smoothstep(0.05, 0.30, u) - 0.27 * smoothstep(0.30, 0.60, u) - 0.15 * smoothstep(0.60, 0.90, u);
    const roll = u * 4.0;                                               // how far its skin has rolled

    // 1) the cap: an arc over the top, round the rolled rim, and in under it to the stem
    const capPoint = (v, th, out) => {
      let rr, yy, nr, ny;
      if (v <= 0.46) {
        const t = (v / 0.46) * Math.PI * 0.5;
        rr = Rc * Math.sin(t); yy = H + ht * Math.cos(t);
        nr = Math.sin(t) * ht; ny = Math.cos(t) * Rc;
      } else if (v <= 0.92) {
        const be = ((v - 0.46) / 0.46) * Math.PI;
        rr = (Rc - b) + b * Math.cos(be); yy = H - b * Math.sin(be);
        nr = Math.cos(be); ny = -Math.sin(be);
      } else {
        const k = (v - 0.92) / 0.08;
        rr = (Rc - 2 * b) + (Rs * 0.95 - (Rc - 2 * b)) * k; yy = H - 0.30 * b * k;
        nr = 0; ny = -1;
      }
      const nl = Math.hypot(nr, ny) || 1; nr /= nl; ny /= nl;
      const cx = Math.cos(th), cz = Math.sin(th);
      // billows that roll with the skin: big ones, smaller ones on them, creases between
      const q = 0.55 + 0.75 * (rr / Rc);
      const big = puffs(fbm3(cx * q + 3.1, cz * q - 1.7, v * 2.6 - roll));
      const small = puffs(fbm3(cx * q * 2.3 - 7.3, cz * q * 2.3 + 4.2, v * 6.0 - roll * 1.8));
      const billow = big * 0.70 + small * 0.30;
      const amp = Rc * 0.26 * (0.15 + 0.85 * rise) * (v < 0.05 ? v / 0.05 : 1) * (v > 0.92 ? 0.3 : 1);
      const disp = (billow - 0.35) * amp;
      out[0] = cx * (rr + nr * disp); out[1] = Math.max(0.05, yy + ny * disp); out[2] = cz * (rr + nr * disp);
      out[3] = clamp(1.0 - billow * 1.8, 0, 1);                         // how deep a fold
      return out;
    };
    const tmp = [0, 0, 0, 0];
    capPoint(0, 0, tmp);
    posArr.set([0, tmp[1], 0], capPole * 3);
    a0Arr[capPole] = clamp(capHeat - 0.08, 0.05, 1); a1Arr[capPole] = (1 - smoothstep(0.62, 0.73, u)) * born; naArr[capPole] = 0.3;
    for (let r = 0; r < CAP_RINGS; r++) {
      const v = (r + 1) / CAP_RINGS;
      const tE = 0.62 + 0.24 * Math.exp(-Math.pow((v - 0.62) / 0.20, 2));
      for (let j = 0; j < CAP_SEG; j++) {
        const i = capStart + r * CAP_SEG + j;
        capPoint(v, (j / CAP_SEG) * TAU, tmp);
        posArr[i * 3] = tmp[0]; posArr[i * 3 + 1] = tmp[1]; posArr[i * 3 + 2] = tmp[2];
        // (its underside glows; its crown cools first)
        a0Arr[i] = clamp(capHeat + 0.22 * smoothstep(0.62, 0.85, v) - 0.08 * (1 - smoothstep(0.0, 0.30, v)), 0.05, 1);
        a1Arr[i] = (1 - smoothstep(tE, tE + 0.11, u)) * born;
        naArr[i] = tmp[3];
      }
    }

    // 2) the stem: from the ground into the cap, a skirt at its foot, its skin drawn upward and a little round
    const yTop = Math.max(0.6, H - b * 0.25), stemGrow = smoothstep(0.04, 0.14, u);
    for (let r = 0; r < STEM_RINGS; r++) {
      const h = r / (STEM_RINGS - 1), y = h * yTop;
      const rad = Rs * (1 + 1.6 * Math.exp(-y / 1.8) + 0.70 * smoothstep(0.70, 1.0, h)) * stemGrow;
      const tE = 0.58 + 0.14 * h;
      for (let j = 0; j < STEM_SEG; j++) {
        const i = stemStart + r * STEM_SEG + j, th = (j / STEM_SEG) * TAU + u * 1.3 * h;
        const cx = Math.cos(th), cz = Math.sin(th);
        const big = puffs(fbm3(cx * 1.1 + 9.0, y * 0.30 - u * 6.0, cz * 1.1 - 4.0));
        const small = puffs(fbm3(cx * 2.6, y * 0.75 - u * 10.0, cz * 2.6 + 2.0));
        const billow = big * 0.7 + small * 0.3;
        const rr = rad + (billow - 0.35) * Rs * 0.75 * stemGrow;
        posArr[i * 3] = cx * rr; posArr[i * 3 + 1] = Math.max(0.03, y); posArr[i * 3 + 2] = cz * rr;
        a0Arr[i] = clamp(0.85 - 0.45 * smoothstep(0.10, 0.60, u) + 0.15 * h, 0.05, 1);
        a1Arr[i] = (1 - smoothstep(tE, tE + 0.12, u)) * smoothstep(0.04, 0.09, u);
        naArr[i] = clamp(1.0 - billow * 1.8, 0, 1);
      }
    }

    // 3) the base surge: a low ring of dust and fire rolling out round the stem's foot
    const Rm = 1.8 + 3.4 * easeOut((u - 0.02) / 0.40), am = 0.45 + 0.65 * smoothstep(0.05, 0.36, u);      // (never as far as she stands: inside 6.8 m)
    for (let r = 0; r < SURGE_MIN; r++) {
      const ph = (r / SURGE_MIN) * TAU - u * 6.0;                                   // (it rolls as it runs)
      for (let j = 0; j < SURGE_SEG; j++) {
        const i = surgeStart + r * SURGE_SEG + j, th = (j / SURGE_SEG) * TAU;
        const cx = Math.cos(th), cz = Math.sin(th);
        const n = fbm3(cx * Rm * 0.20 + 1.3, cz * Rm * 0.20 - 2.2, (r / SURGE_MIN) * 1.5 + u * 3.0);
        const lump = puffs(fbm3(cx * 2.4 + 6.0, cz * 2.4 + 1.0, Math.sin(ph) * 0.8 + u * 2.0));
        const a = am * (0.60 + 0.50 * n + 0.30 * lump);
        posArr[i * 3] = cx * (Rm + a * Math.cos(ph));
        posArr[i * 3 + 1] = Math.max(0.03, am * 0.70 + a * Math.sin(ph) * 0.70);
        posArr[i * 3 + 2] = cz * (Rm + a * Math.cos(ph));
        a0Arr[i] = clamp(0.90 - 0.38 * smoothstep(0.05, 0.36, u), 0.05, 1);      // (it stays fire: gone before it could cool to a grey wall)
        a1Arr[i] = (1 - smoothstep(0.24 + 0.08 * n, 0.38 + 0.08 * n, u)) * smoothstep(0.02, 0.05, u);
        naArr[i] = clamp(1.0 - lump * 1.6, 0, 1);
      }
    }

    // 4) two condensation rings round the stem: thin hoops of vapour, running outward as the cloud climbs
    for (let k = 0; k < 2; k++) {
      const t0 = 0.12 + 0.08 * k;
      const run = easeOut((u - t0) / 0.42);
      const gone = smoothstep(0.34 + 0.05 * k, 0.50 + 0.05 * k, u);                  // (it thins to nothing: vapour does not break into pieces)
      const Rk = Rs * 1.5 + Rc * (0.50 + 0.22 * k) * run, yk = H * (0.38 + 0.25 * k), w = (0.10 + 0.12 * run) * (1 - gone);
      for (let r = 0; r < 3; r++) {
        for (let j = 0; j < RING_SEG; j++) {
          const i = ringStart[k] + r * RING_SEG + j, th = (j / RING_SEG) * TAU;
          const wob = 0.22 * Math.sin(th * 3 + k * 2 + u * 6);
          const rr = Rk + (r === 0 ? -w : r === 1 ? 0 : w);
          const yy = yk + wob + (r === 1 ? 1.5 * w : 0);
          posArr[i * 3] = Math.cos(th) * rr; posArr[i * 3 + 1] = Math.max(0.05, yy); posArr[i * 3 + 2] = Math.sin(th) * rr;
          a0Arr[i] = 0.2;
          a1Arr[i] = smoothstep(t0, t0 + 0.04, u) * (gone < 0.98 ? 1 : 0);
          naArr[i] = r === 1 ? 0 : 1;
        }
      }
    }

    // this frame's normals
    for (let tIdx = 0; tIdx < indices.length; tIdx += 3) {
      const ia = indices[tIdx], ib = indices[tIdx + 1], ic = indices[tIdx + 2];
      const ax = posArr[ia * 3], ay = posArr[ia * 3 + 1], az = posArr[ia * 3 + 2];
      const e1x = posArr[ib * 3] - ax, e1y = posArr[ib * 3 + 1] - ay, e1z = posArr[ib * 3 + 2] - az;
      const e2x = posArr[ic * 3] - ax, e2y = posArr[ic * 3 + 1] - ay, e2z = posArr[ic * 3 + 2] - az;
      const fnx = e1y * e2z - e1z * e2y, fny = e1z * e2x - e1x * e2z, fnz = e1x * e2y - e1y * e2x;
      for (const i of [ia, ib, ic]) { normArr[i * 3] += fnx; normArr[i * 3 + 1] += fny; normArr[i * 3 + 2] += fnz; }
    }
    for (let i = 0; i < vertCount; i++) {
      const l = Math.hypot(normArr[i * 3], normArr[i * 3 + 1], normArr[i * 3 + 2]);
      if (l > 1e-8) { normArr[i * 3] /= l; normArr[i * 3 + 1] /= l; normArr[i * 3 + 2] /= l; } else { normArr[i * 3 + 1] = 1; }
    }
    framesPos.push(posArr); framesNorm.push(normArr); framesA0.push(a0Arr); framesA1.push(a1Arr); framesNormA.push(naArr);
  }
  packAndSaveVat('vat-nuke', { vertCount, indices, uvs, partIds, framesPos, framesNorm, framesA0, framesA1, framesNormA });
}

/* ==========================================================================
   ASSET 6: 🔥🌪 AAA Inferno Vortex Pillar VAT (`vat-pillar`, "เสาไฟพุ่งขึ้นฟ้า" — Charged Fire Skill)
   Sculpted 4-layer volumetric fire tornado built in ONE instanced VAT draw call
   (drawn in exact volumetric layer order inside the index buffer):
     - Part 1 (drawn 1st, 36x24): Outer roaring crimson flame-tornado mantle
       — wide cauldron base (r ~ 2.45m) hugging the crater, muscular pinched
       twisting waist (r ~ 1.25m), surging flared crown (r ~ 2.1m, H ~ 8.4m)
       with 6 helical ridges & curl-noise crest sway.
     - Part 0 (drawn 2nd, 28x20): Inner incandescent white-gold solar plasma
       core (ndv-feathered in PILLAR_VAT_FS so it radiates through the mantle).
     - Part 2 (drawn 3rd, 5 x 24x5): 5 broad sweeping anime crescent helical
       fire-dragon ribbons whipping 1.35 turns upward & flaring into the sky.
     - Part 3 (drawn 4th, 3 x 36x5): 3 counter-rotating tilted kinetic
       solar-flare vortex halos (cauldron base, mid-waist +13°, upper -15°).
   2,564 verts, 4,504 tris, 96 frames. All outward normals verified.
   Alpha channels: A0 = heat (0..1), A1 = remaining solidness (0..1),
   NormA = normalized height/progress s (0..1) for smooth directional burn-out.
   ========================================================================== */
function bakePillarVat() {
  const easeOut = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const easeOutBack = (x) => {
    x = clamp(x, 0, 1);
    const c1 = 1.35, c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  };
  const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const rng = makeRng(20261209);

  const uvs = [], partIds = [], indices = [];
  let vertCursor = 0;

  // ---- Part 1 (drawn FIRST): Outer Crimson Flame Tornado Mantle (36 radial x 24 height)
  const M_RAD = 36, M_RINGS = 24, M_START = vertCursor;
  for (let r = 0; r < M_RINGS; r++) {
    const v = r / (M_RINGS - 1);
    for (let j = 0; j < M_RAD; j++) {
      uvs.push(j / M_RAD, v);
      partIds.push(1);
      vertCursor++;
    }
  }
  for (let r = 0; r < M_RINGS - 1; r++) {
    for (let j = 0; j < M_RAD; j++) {
      const jn = (j + 1) % M_RAD;
      const a = M_START + r * M_RAD + j;
      const b = M_START + r * M_RAD + jn;
      const c = M_START + (r + 1) * M_RAD + j;
      const d = M_START + (r + 1) * M_RAD + jn;
      indices.push(a, c, b, b, c, d); // outward radial normal
    }
  }

  // ---- Part 0 (drawn SECOND): Inner Incandescent Solar Plasma Core (28 radial x 20 height)
  const C_RAD = 28, C_RINGS = 20, C_START = vertCursor;
  for (let r = 0; r < C_RINGS; r++) {
    const v = r / (C_RINGS - 1);
    for (let j = 0; j < C_RAD; j++) {
      uvs.push(j / C_RAD, v);
      partIds.push(0);
      vertCursor++;
    }
  }
  for (let r = 0; r < C_RINGS - 1; r++) {
    for (let j = 0; j < C_RAD; j++) {
      const jn = (j + 1) % C_RAD;
      const a = C_START + r * C_RAD + j;
      const b = C_START + r * C_RAD + jn;
      const c = C_START + (r + 1) * C_RAD + j;
      const d = C_START + (r + 1) * C_RAD + jn;
      indices.push(a, c, b, b, c, d); // outward radial normal
    }
  }

  // ---- Part 2 (drawn THIRD): 5 Broad Sweeping Anime Helical Fire-Dragon Ribbons (36 x 5 silky curved shells)
  const N_RIB = 5, RIB_RINGS = 36, RIB_W = 5;
  const ribbons = [];
  for (let k = 0; k < N_RIB; k++) {
    const start = vertCursor;
    const part = 2 + k;
    for (let r = 0; r < RIB_RINGS; r++) {
      const s = r / (RIB_RINGS - 1);
      for (let j = 0; j < RIB_W; j++) {
        // uv.x = 0 on hot central spine .. 1 at both feathered ribbon edges
        uvs.push(Math.abs((j / (RIB_W - 1)) * 2 - 1), s);
        partIds.push(part);
        vertCursor++;
      }
    }
    for (let r = 0; r < RIB_RINGS - 1; r++) {
      for (let j = 0; j < RIB_W - 1; j++) {
        const a = start + r * RIB_W + j;
        const b = start + r * RIB_W + (j + 1);
        const c = start + (r + 1) * RIB_W + j;
        const d = start + (r + 1) * RIB_W + (j + 1);
        indices.push(a, b, c, b, d, c); // wAx x t = outward normal
      }
    }
    ribbons.push({
      k,
      start,
      part,
      th0: (k / N_RIB) * TAU + (rng() - 0.5) * 0.22,
      height: 6.4 + (k % 2 === 0 ? 1.15 : 0.45) + rng() * 0.45,
      turns: 1.52 + rng() * 0.36,
      width: 0.40 + rng() * 0.16,
      rBase: 2.05 + rng() * 0.32,
      rTop: 2.55 + rng() * 0.60,
      delay: 0.010 * k,
      ph: rng() * TAU,
    });
  }

  // ---- Part 3 (drawn FOURTH): 3 Counter-Rotating Tilted Kinetic Solar-Flare Vortex Halos (36 x 5)
  const H_RAD = 36, H_W = 5;
  const halos = [
    { part: 10, y0: 0.28, y1: 1.25, r0: 1.55, r1: 3.45, bandH: 0.34, tiltX: 0.07,  tiltZ: -0.05, spinDir: 1.0,  uStart: 0.00, uEnd: 0.50, ph: 0.4 },
    { part: 11, y0: 1.55, y1: 3.95, r0: 1.20, r1: 2.45, bandH: 0.32, tiltX: 0.24,  tiltZ: 0.14,  spinDir: -1.3, uStart: 0.04, uEnd: 0.72, ph: 2.1 },
    { part: 12, y0: 3.25, y1: 6.25, r0: 1.55, r1: 3.25, bandH: 0.38, tiltX: -0.25, tiltZ: 0.16,  spinDir: 1.45, uStart: 0.08, uEnd: 0.80, ph: 4.3 },
  ];
  for (const h of halos) {
    h.start = vertCursor;
    for (let k = 0; k < H_W; k++) {
      const edgeU = Math.abs((k / (H_W - 1)) * 2 - 1); // 0 center crest .. 1 feathered top/bottom edges
      for (let j = 0; j < H_RAD; j++) {
        uvs.push(edgeU, j / H_RAD);
        partIds.push(h.part);
        vertCursor++;
      }
    }
    for (let k = 0; k < H_W - 1; k++) {
      for (let j = 0; j < H_RAD; j++) {
        const jn = (j + 1) % H_RAD;
        const a = h.start + k * H_RAD + j;
        const b = h.start + k * H_RAD + jn;
        const c = h.start + (k + 1) * H_RAD + j;
        const d = h.start + (k + 1) * H_RAD + jn;
        indices.push(a, c, b, b, c, d); // outward normal
      }
    }
  }

  // ---- Part 4 (drawn FIFTH): 22 Asymmetric Jagged Volcanic Rock Chips & Tapered Ember Slivers (sucked up the tornado funnel!)
  const N_DEBRIS = 22;
  const OCTA_V = [
    [0.12, 1.15, -0.08], [1.05, 0.14, 0.18], [-0.15, -0.10, 0.92],
    [-0.88, 0.18, -0.12], [0.10, -0.16, -0.95], [-0.18, -0.92, 0.14],
  ];
  const OCTA_I = [
    0, 2, 1,  0, 3, 2,  0, 4, 3,  0, 1, 4,
    5, 1, 2,  5, 2, 3,  5, 3, 4,  5, 4, 1,
  ];
  const debris = [];
  for (let m = 0; m < N_DEBRIS; m++) {
    const start = vertCursor;
    const isFlake = m % 2 === 1;
    for (let v = 0; v < 6; v++) {
      uvs.push(isFlake ? 1.0 : 0.0, v / 5);
      partIds.push(20);
      vertCursor++;
    }
    for (const idx of OCTA_I) indices.push(start + idx);
    const ax = norm3([rng() - 0.5, rng() - 0.5, rng() - 0.5]);
    const verts = OCTA_V.map((p) => [
      p[0] * (0.65 + rng() * 0.65),
      p[1] * (0.65 + rng() * 0.65),
      p[2] * (0.65 + rng() * 0.65),
    ]);
    debris.push({
      start,
      isFlake,
      verts,
      th0: (m / N_DEBRIS) * TAU + (rng() - 0.5) * 0.4,
      uDelay: 0.02 + rng() * 0.22,
      uSpan: 0.58 + rng() * 0.30,
      orbitSpd: (7.4 + rng() * 5.2) * (rng() < 0.15 ? -0.85 : 1.0),
      rBias: 0.90 + rng() * 0.44,
      maxH: 5.2 + rng() * 3.4,
      sx: isFlake ? (0.14 + rng() * 0.09) : (0.075 + rng() * 0.065),
      sy: isFlake ? (0.022 + rng() * 0.014) : (0.060 + rng() * 0.065),
      sz: isFlake ? (0.042 + rng() * 0.032) : (0.065 + rng() * 0.065),
      axis: ax,
      tumSpd: 9.0 + rng() * 14.0,
      ph: rng() * TAU,
    });
  }

  const vertCount = vertCursor;
  const framesPos = [], framesNorm = [], framesA0 = [], framesA1 = [], framesNormA = [];
  const curlTmp = [0, 0, 0], line = [], rads = [];

  const H_MANTLE = 7.2;
  const H_CORE = 6.1;

  // Shared living S-Curve tornado whip centerline (every layer dances along this exact curve!)
  const swayAt = (h, u) => {
    const amp = (0.10 + 0.52 * Math.pow(clamp(h, 0, 1), 1.32)) * smoothstep(0.0, 0.16, u);
    const ph = u * 6.4 - h * 3.35;
    return [amp * Math.sin(ph), amp * Math.cos(ph * 0.90 + 0.65)];
  };

  for (let f = 0; f < FRAMES; f++) {
    const u = f / (FRAMES - 1);
    const posArr = new Float32Array(vertCount * 3);
    const normArr = new Float32Array(vertCount * 3);
    const a0Arr = new Float32Array(vertCount);
    const a1Arr = new Float32Array(vertCount);
    const naArr = new Float32Array(vertCount);

    const born = smoothstep(0.0, 0.035, u);
    const grow = easeOutBack(u / 0.13);
    const growClamp = Math.min(1.05, grow);
    const flash = 0.20 * (1 - smoothstep(0.03, 0.18, u));
    const cool = 1.0 - 0.42 * smoothstep(0.52, 1.0, u);
    const lift = 0.65 * Math.pow(smoothstep(0.56, 1.0, u), 1.35);
    const pinchEnd = 1.0 - 0.48 * smoothstep(0.56, 1.0, u);
    const spin = u * 5.6;

    // 1) Outer Crimson Flame Tornado Mantle (Part 1: wide suction base -> tight pinched tornado waist -> wide flared anime funnel!)
    for (let r = 0; r < M_RINGS; r++) {
      const h = r / (M_RINGS - 1);
      const yBase = h * H_MANTLE * growClamp + lift * (0.15 + 0.85 * h);
      const baseSkirt = 1.48 * Math.exp(-h * 6.0);
      const waist = 0.72 + 0.08 * Math.sin(h * Math.PI);
      const crownFlare = 1.28 * Math.pow(smoothstep(0.32, 0.88, h), 1.42);
      const topTaper = 1.0 - 0.22 * smoothstep(0.86, 1.0, h);
      const rProfile = (baseSkirt + waist + crownFlare) * topTaper * Math.min(1.0, grow) * pinchEnd;
      const [swayX, swayZ] = swayAt(h, u);

      for (let j = 0; j < M_RAD; j++) {
        const th = (j / M_RAD) * TAU;
        const i = M_START + r * M_RAD + j;
        const helixA = Math.sin(6 * th - h * 8.2 - spin * 2.5);
        const helixB = Math.cos(3 * th - h * 5.0 - spin * 1.8 + 1.3);
        const wave = 1.0 + (0.17 * helixA + 0.10 * helixB) * (0.25 + 0.75 * smoothstep(0.06, 0.45, h));
        const crownLeap = (0.72 * helixA + 0.45 * helixB) * smoothstep(0.48, 1.0, h) * Math.min(1.0, grow);
        const rr = rProfile * wave;
        let px = swayX + Math.cos(th) * rr;
        let py = Math.max(0.02, yBase + crownLeap);
        let pz = swayZ + Math.sin(th) * rr;
        curl3(px * 0.42, py * 0.36 - u * 7.2, pz * 0.42, curlTmp);
        const cAmt = 0.36 * Math.pow(h, 1.35);
        px += curlTmp[0] * cAmt;
        pz += curlTmp[2] * cAmt;

        posArr[i * 3] = px;
        posArr[i * 3 + 1] = py;
        posArr[i * 3 + 2] = pz;

        const crestHot = 0.10 * Math.max(0, helixA);
        a0Arr[i] = clamp((0.88 - 0.36 * h + crestHot) * cool + flash, 0.08, 1.0);
        const tE = 0.54 + 0.22 * (1.0 - Math.abs(h - 0.45));
        a1Arr[i] = (1.0 - smoothstep(tE, tE + 0.22, u)) * born;
        naArr[i] = h;
      }
    }

    // 2) Inner Incandescent Solar Plasma Core (Part 0: sleek S-bending blazing funnel inside negative-space windows!)
    const coreGrow = easeOutBack(u / 0.11);
    for (let r = 0; r < C_RINGS; r++) {
      const h = r / (C_RINGS - 1);
      const yBase = h * H_CORE * Math.min(1.04, coreGrow) + lift * (0.15 + 0.85 * h);
      const basePool = 0.66 * Math.exp(-h * 5.6);
      const colRad = 0.40 + 0.56 * Math.pow(smoothstep(0.30, 0.88, h), 1.38);
      const tipTaper = 1.0 - 0.68 * smoothstep(0.72, 1.0, h);
      const rProfile = (basePool + colRad) * tipTaper * Math.min(1.0, coreGrow) * pinchEnd;
      const [swayX, swayZ] = swayAt(h * (H_CORE / H_MANTLE), u);

      for (let j = 0; j < C_RAD; j++) {
        const th = (j / C_RAD) * TAU;
        const i = C_START + r * C_RAD + j;
        const flute = Math.sin(5 * th - h * 7.2 - spin * 3.1);
        const rr = rProfile * (1.0 + 0.15 * flute * (0.3 + 0.7 * h));
        posArr[i * 3] = swayX + Math.cos(th) * rr;
        posArr[i * 3 + 1] = Math.max(0.04, yBase + 0.28 * flute * smoothstep(0.45, 1.0, h));
        posArr[i * 3 + 2] = swayZ + Math.sin(th) * rr;

        a0Arr[i] = clamp((0.98 - 0.26 * h) * cool + flash, 0.10, 1.0);
        const tE = 0.50 + 0.24 * (1.0 - h * 0.6);
        a1Arr[i] = (1.0 - smoothstep(tE, tE + 0.20, u)) * born;
        naArr[i] = h;
      }
    }

    // 3) 5 Broad Sweeping Anime Helical Wind-Fire Ribbons (Part 2: 1.5x faster spin hugging S-curve waist -> flaring wide!)
    for (const rb of ribbons) {
      const ext = easeOutBack((u - rb.delay) / 0.15);
      const extClamp = Math.min(1.04, Math.max(0, ext));
      const ribBorn = smoothstep(rb.delay, rb.delay + 0.04, u);
      line.length = 0;
      rads.length = 0;

      for (let r = 0; r < RIB_RINGS; r++) {
        const s = r / (RIB_RINGS - 1);
        const th = rb.th0 + spin * 1.48 + rb.turns * TAU * s + 0.22 * Math.sin(u * 15 + rb.ph + s * 4.5);
        const rBase = rb.rBase * Math.exp(-s * 4.2);
        const rWaist = 1.02 * (1.0 - 0.14 * Math.sin(s * Math.PI));
        const rFlare = (rb.rTop - 0.96) * Math.pow(smoothstep(0.36, 0.96, s), 1.42);
        const rr = (rBase + rWaist + rFlare) * (0.35 + 0.65 * Math.min(1.0, extClamp)) * (1.0 - 0.28 * smoothstep(0.60, 1.0, u));
        const yy = (0.14 + rb.height * s) * (0.14 + 0.86 * extClamp) + lift * (0.20 + 0.80 * s);
        const [swX, swZ] = swayAt(clamp(yy / H_MANTLE, 0, 1), u);
        const c = [swX + Math.cos(th) * rr, Math.max(0.06, yy), swZ + Math.sin(th) * rr];
        curl3(c[0] * 0.45 + rb.k * 2.3, c[1] * 0.36 - u * 7.8, c[2] * 0.45, curlTmp);
        c[0] += curlTmp[0] * 0.26 * s * s;
        c[2] += curlTmp[2] * 0.26 * s * s;
        line.push(c);
        rads.push([Math.cos(th), 0, Math.sin(th)]);
      }

      for (let r = 0; r < RIB_RINGS; r++) {
        const s = r / (RIB_RINGS - 1);
        const p = line[r], pa = line[Math.max(0, r - 1)], pb = line[Math.min(RIB_RINGS - 1, r + 1)];
        const t = norm3([pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]]);
        let wAx = cross(t, rads[r]);
        if (Math.hypot(wAx[0], wAx[1], wAx[2]) < 1e-3) wAx = [-rads[r][2], 0, rads[r][0]];
        wAx = norm3(wAx);
        const nAx = norm3(cross(wAx, t)); // strictly outward radial normal!

        const profile = Math.sin(Math.PI * Math.pow(s, 0.70));
        const W = rb.width * profile * (0.45 + 0.55 * Math.min(1.0, extClamp));
        for (let j = 0; j < RIB_W; j++) {
          const sW = (j / (RIB_W - 1)) * 2 - 1;
          const cup = (1 - sW * sW) * 0.18 * W;
          const i = rb.start + r * RIB_W + j;
          posArr[i * 3]     = p[0] + wAx[0] * sW * W + nAx[0] * cup;
          posArr[i * 3 + 1] = Math.max(0.04, p[1] + wAx[1] * sW * W + nAx[1] * cup);
          posArr[i * 3 + 2] = p[2] + wAx[2] * sW * W + nAx[2] * cup;

          a0Arr[i] = clamp((0.98 - 0.32 * s) * cool + flash * 0.85, 0.12, 1.0);
          const tE = 0.48 + 0.24 * s + 0.03 * Math.sin(rb.ph);
          a1Arr[i] = (1.0 - smoothstep(tE, tE + 0.20, u)) * ribBorn;
          naArr[i] = s;
        }
      }
    }

    // 4) 3 Counter-Rotating Tilted Kinetic Solar-Flare Vortex Halos (Part 3: locked to S-curve centerline!)
    for (const hl of halos) {
      const hu = clamp((u - hl.uStart) / (hl.uEnd - hl.uStart), 0, 1);
      const alive = u >= hl.uStart && u <= hl.uEnd;
      const expand = easeOut(hu);
      const rMid = lerp(hl.r0, hl.r1, expand);
      const yMid = lerp(hl.y0, hl.y1, Math.pow(hu, 0.78));
      const [swX, swZ] = swayAt(clamp(yMid / H_MANTLE, 0, 1), u);
      const bandScale = Math.sin(Math.PI * Math.pow(hu, 0.55));
      const cX = Math.cos(hl.tiltX), sX = Math.sin(hl.tiltX);
      const cZ = Math.cos(hl.tiltZ), sZ = Math.sin(hl.tiltZ);
      const hSpin = hl.spinDir * u * 8.2 + hl.ph;

      for (let k = 0; k < H_W; k++) {
        const sK = (k / (H_W - 1)) * 2 - 1;
        for (let j = 0; j < H_RAD; j++) {
          const th = (j / H_RAD) * TAU + hSpin;
          const i = hl.start + k * H_RAD + j;
          const wave = 1.0 + 0.08 * Math.sin(3 * th + hl.ph) + 0.045 * Math.cos(5 * th - u * 17);
          const rr = (rMid + sK * hl.bandH * 0.65 * bandScale) * wave;
          const lx = Math.cos(th) * rr;
          const ly = sK * hl.bandH * 0.55 * bandScale + (1 - sK * sK) * 0.08;
          const lz = Math.sin(th) * rr;
          const y1 = ly * cX - lz * sX;
          const z1 = ly * sX + lz * cX;
          const x2 = lx * cZ - y1 * sZ;
          const y2 = lx * sZ + y1 * cZ;

          posArr[i * 3] = swX + x2;
          posArr[i * 3 + 1] = Math.max(0.05, yMid + y2);
          posArr[i * 3 + 2] = swZ + z1;

          a0Arr[i] = clamp((0.96 - 0.35 * hu) + flash * 0.6, 0.15, 1.0);
          a1Arr[i] = alive ? smoothstep(0.0, 0.12, hu) * (1.0 - smoothstep(0.58, 1.0, hu)) : 0.0;
          naArr[i] = hu;
        }
      }
    }

    // 5) 22 Orbiting Volcanic Rock Shards & Flaming Cinder-Leaves (Part 4: sucked inward at base -> flung spiraling up funnel!)
    for (const db of debris) {
      const du = clamp((u - db.uDelay) / db.uSpan, 0, 1);
      const alive = u >= db.uDelay && u <= db.uDelay + db.uSpan;
      const env = alive ? smoothstep(0.0, 0.10, du) * (1.0 - smoothstep(0.74, 1.0, du)) : 0.0;
      // Suction-funnel orbital path: pulled in from crater rim -> tight tornado waist -> flung wide at top!
      const hOrb = Math.pow(du, 0.85);
      const yOrb = 0.14 + db.maxH * hOrb;
      const rIn = 2.65 * Math.exp(-hOrb * 4.2);
      const rWaist = 1.18;
      const rOut = 2.05 * Math.pow(smoothstep(0.32, 1.0, hOrb), 1.35);
      const rOrb = (rIn + rWaist + rOut) * db.rBias;
      const th = db.th0 + du * db.orbitSpd + 0.3 * Math.sin(du * 9.0 + db.ph);
      const [swX, swZ] = swayAt(clamp(yOrb / H_MANTLE, 0, 1), u);
      const cx = swX + Math.cos(th) * rOrb;
      const cy = Math.max(0.08, yOrb);
      const cz = swZ + Math.sin(th) * rOrb;
      const q = quatFromAxisAngle(db.axis[0], db.axis[1], db.axis[2], du * db.tumSpd + db.ph);
      const szScale = Math.max(0.001, env);

      for (let v = 0; v < 6; v++) {
        const i = db.start + v;
        const dv = db.verts[v];
        const lv = rotateVecByQuat(dv[0] * db.sx * szScale, dv[1] * db.sy * szScale, dv[2] * db.sz * szScale, q);
        posArr[i * 3] = cx + lv[0];
        posArr[i * 3 + 1] = cy + lv[1];
        posArr[i * 3 + 2] = cz + lv[2];
        a0Arr[i] = clamp(0.92 - 0.35 * du + (db.isFlake ? 0.12 : 0.0), 0.15, 1.0);
        a1Arr[i] = env;
        naArr[i] = db.isFlake ? 1.0 : 0.0;
      }
    }

    // 6) Smooth per-frame vertex normals
    for (let tIdx = 0; tIdx < indices.length; tIdx += 3) {
      const ia = indices[tIdx], ib = indices[tIdx + 1], ic = indices[tIdx + 2];
      const ax = posArr[ia * 3], ay = posArr[ia * 3 + 1], az = posArr[ia * 3 + 2];
      const e1x = posArr[ib * 3] - ax, e1y = posArr[ib * 3 + 1] - ay, e1z = posArr[ib * 3 + 2] - az;
      const e2x = posArr[ic * 3] - ax, e2y = posArr[ic * 3 + 1] - ay, e2z = posArr[ic * 3 + 2] - az;
      const fnx = e1y * e2z - e1z * e2y, fny = e1z * e2x - e1x * e2z, fnz = e1x * e2y - e1y * e2x;
      for (const idx of [ia, ib, ic]) {
        normArr[idx * 3] += fnx;
        normArr[idx * 3 + 1] += fny;
        normArr[idx * 3 + 2] += fnz;
      }
    }
    for (let i = 0; i < vertCount; i++) {
      const l = Math.hypot(normArr[i * 3], normArr[i * 3 + 1], normArr[i * 3 + 2]);
      if (l > 1e-8) {
        normArr[i * 3] /= l;
        normArr[i * 3 + 1] /= l;
        normArr[i * 3 + 2] /= l;
      } else {
        normArr[i * 3 + 1] = 1;
      }
    }
    framesPos.push(posArr);
    framesNorm.push(normArr);
    framesA0.push(a0Arr);
    framesA1.push(a1Arr);
    framesNormA.push(naArr);
  }

  packAndSaveVat('vat-pillar', { vertCount, indices, uvs, partIds, framesPos, framesNorm, framesA0, framesA1, framesNormA });
}

// node tools/make-vat-assets.mjs                 every asset
// node tools/make-vat-assets.mjs --only-water    the water alone
// node tools/make-vat-assets.mjs phoenix nuke    only the ones named (fire, ice, water, phoenix, nuke, pillar)
const named = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const onlyWater = process.argv.includes('--only-water');
const want = (name) => (onlyWater ? name === 'water' : !named.length || named.includes(name));
if (want('fire')) bakeFireVat();
if (want('ice')) bakeIceVat();
if (want('water')) bakeWaterVat();
if (want('phoenix')) bakePhoenixVat();
if (want('nuke')) bakeNukeVat();
if (want('pillar')) bakePillarVat();
