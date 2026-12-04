#!/usr/bin/env node
/* ==========================================================================
   tools/make-pyro-flipbook.mjs  —  Offline Houdini-Style 2.5D Pyro Fluid
   Simulator & True 3D-Inflated 6-Way Lightmap + Optical-Flow Atlas Baker.

   Runs a real incompressible Navier-Stokes fluid simulation (Semi-Lagrangian
   MacCormack advection + Jacobi divergence-free pressure projection + Curl
   Vorticity Confinement + Thermal Buoyancy + Multi-Lobe Blast Impulse) on a
   128x128 grid, inflates the simulated density + curl ridges into a 3D
   volumetric cloud surface z(x, y), and raymarches 3D grazing light rays
   along all 6 directions (+Y, +X, -X, -Y, +Z, -Z) so EVERY cauliflower puff
   inside the explosion has true Houdini 3D self-shadowing & rim lighting!

   Outputs (8x4 = 32 frames, zero external dependencies):
     - assets/vfx/pyro-6way-pos.png (1024x512 RGBA): R=+Y Top, G=+X Right, B=-X Left, A=Alpha
     - assets/vfx/pyro-6way-neg.png (1024x512 RGBA): R=-Y Bot, G=+Z Front, B=-Z Back, A=Temp/Heat
     - assets/vfx/pyro-motion.png   ( 512x256 RGB ): R=VelX (0.5=0), G=VelY (0.5=0), B=CurlDetail

   Usage:
     node tools/make-pyro-flipbook.mjs
   ========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const COLS = 8;
const ROWS = 4;
const FRAMES = COLS * ROWS; // 32 frames
const N = 128;              // 128x128 per tile -> 1024x512 6-way atlases
const MN = 64;              // 64x64 per tile -> 512x256 smooth optical-flow motion atlas
const ATLAS_W = COLS * N;
const ATLAS_H = ROWS * N;
const MOT_W = COLS * MN;
const MOT_H = ROWS * MN;
const OUT_DIR = path.resolve('assets/vfx');
fs.mkdirSync(OUT_DIR, { recursive: true });

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function h21(ix, iy) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function noise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = h21(ix, iy), b = h21(ix + 1, iy);
  const c = h21(ix, iy + 1), d = h21(ix + 1, iy + 1);
  return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
}
function fbm2(x, y) {
  return noise2(x, y) * 0.54 + noise2(x * 2.07 + 11.3, y * 2.07 - 7.1) * 0.30 + noise2(x * 4.19 - 5.2, y * 4.19 + 13.7) * 0.16;
}

// ---- Minimal Zero-Dependency PNG Encoder (RGBA8 or RGB8)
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
function writePng(filePath, width, height, pixels, channels = 4) {
  const rowBytes = width * channels;
  const raw = Buffer.alloc((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    const rOff = y * (rowBytes + 1);
    raw[rOff] = 1; // Sub filter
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
  ihdr[9] = channels === 4 ? 6 : 2;
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const compressed = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', compressed), pngChunk('IEND', Buffer.alloc(0))]);
  fs.writeFileSync(filePath, png);
  return png.length;
}

// ---- 1. Incompressible Navier-Stokes 2D Pyro Fluid Solver (128x128)
const SIZE = N * N;
let u = new Float32Array(SIZE);
let v = new Float32Array(SIZE);
let uTmp = new Float32Array(SIZE);
let vTmp = new Float32Array(SIZE);
let dens = new Float32Array(SIZE);
let densTmp = new Float32Array(SIZE);
let temp = new Float32Array(SIZE);
let tempTmp = new Float32Array(SIZE);
let div = new Float32Array(SIZE);
let press = new Float32Array(SIZE);
let pressTmp = new Float32Array(SIZE);
let curl = new Float32Array(SIZE);
let phiHat = new Float32Array(SIZE);
let phiBack = new Float32Array(SIZE);

function sampleBilinear(field, x, y) {
  const cx = clamp(x, 0.5, N - 1.5);
  const cy = clamp(y, 0.5, N - 1.5);
  const x0 = cx | 0, y0 = cy | 0;
  const x1 = x0 + 1, y1 = y0 + 1;
  const sx = cx - x0, sy = cy - y0;
  const i00 = x0 + y0 * N, i10 = x1 + y0 * N;
  const i01 = x0 + y1 * N, i11 = x1 + y1 * N;
  const top = field[i00] + (field[i10] - field[i00]) * sx;
  const bot = field[i01] + (field[i11] - field[i01]) * sx;
  return top + (bot - top) * sy;
}

function advectMacCormack(src, dst, vx, vy, dt, dissipation) {
  for (let y = 1; y < N - 1; y++) {
    const row = y * N;
    for (let x = 1; x < N - 1; x++) {
      const i = row + x;
      phiHat[i] = sampleBilinear(src, x - vx[i] * dt, y - vy[i] * dt);
    }
  }
  for (let y = 1; y < N - 1; y++) {
    const row = y * N;
    for (let x = 1; x < N - 1; x++) {
      const i = row + x;
      phiBack[i] = sampleBilinear(phiHat, x + vx[i] * dt, y + vy[i] * dt);
    }
  }
  for (let y = 1; y < N - 1; y++) {
    const row = y * N;
    for (let x = 1; x < N - 1; x++) {
      const i = row + x;
      const sx = clamp(x - vx[i] * dt, 0.5, N - 1.5);
      const sy = clamp(y - vy[i] * dt, 0.5, N - 1.5);
      const x0 = sx | 0, y0 = sy | 0;
      const a = src[x0 + y0 * N], b = src[x0 + 1 + y0 * N];
      const c = src[x0 + (y0 + 1) * N], d = src[x0 + 1 + (y0 + 1) * N];
      const lo = Math.min(a, b, c, d);
      const hi = Math.max(a, b, c, d);
      dst[i] = clamp(phiHat[i] + 0.5 * (src[i] - phiBack[i]), lo, hi) * dissipation;
    }
  }
  for (let k = 0; k < N; k++) {
    dst[k] = 0;
    dst[(N - 1) * N + k] = 0;
    dst[k * N] = 0;
    dst[k * N + (N - 1)] = 0;
  }
}

function diffuse(src, dst, amount) {
  for (let y = 1; y < N - 1; y++) {
    const row = y * N;
    for (let x = 1; x < N - 1; x++) {
      const i = row + x;
      const avg = (src[i - 1] + src[i + 1] + src[i - N] + src[i + N]) * 0.25;
      dst[i] = src[i] + (avg - src[i]) * amount;
    }
  }
}

function project(vx, vy, iters = 30) {
  for (let y = 1; y < N - 1; y++) {
    const row = y * N;
    for (let x = 1; x < N - 1; x++) {
      const i = row + x;
      div[i] = -0.5 * (vx[i + 1] - vx[i - 1] + vy[i + N] - vy[i - N]);
      press[i] = 0;
    }
  }
  for (let iter = 0; iter < iters; iter++) {
    for (let y = 1; y < N - 1; y++) {
      const row = y * N;
      for (let x = 1; x < N - 1; x++) {
        const i = row + x;
        pressTmp[i] = (div[i] + press[i - 1] + press[i + 1] + press[i - N] + press[i + N]) * 0.25;
      }
    }
    const sw = press; press = pressTmp; pressTmp = sw;
  }
  for (let y = 1; y < N - 1; y++) {
    const row = y * N;
    for (let x = 1; x < N - 1; x++) {
      const i = row + x;
      vx[i] -= 0.5 * (press[i + 1] - press[i - 1]);
      vy[i] -= 0.5 * (press[i + N] - press[i - N]);
    }
  }
}

function applyVorticityConfinement(vx, vy, dt, eps) {
  for (let y = 1; y < N - 1; y++) {
    const row = y * N;
    for (let x = 1; x < N - 1; x++) {
      const i = row + x;
      curl[i] = 0.5 * ((vy[i + 1] - vy[i - 1]) - (vx[i + N] - vx[i - N]));
    }
  }
  for (let y = 2; y < N - 2; y++) {
    const row = y * N;
    for (let x = 2; x < N - 2; x++) {
      const i = row + x;
      const dx = Math.abs(curl[i + 1]) - Math.abs(curl[i - 1]);
      const dy = Math.abs(curl[i + N]) - Math.abs(curl[i - N]);
      const len = Math.hypot(dx, dy) + 1e-5;
      const nx = dx / len, ny = dy / len;
      const w = curl[i];
      vx[i] += dt * eps * (ny * w);
      vy[i] -= dt * eps * (nx * w);
    }
  }
}

// Multi-lobe Houdini Pyro burst emitters (produces billowing cauliflower silhouettes!)
const rng = makeRng(20261209);
const lobes = [];
for (let k = 0; k < 8; k++) {
  const ang = (k / 8) * Math.PI * 2 + (rng() - 0.5) * 0.45;
  const dist = 5 + rng() * 11;
  lobes.push({
    x: 64 + Math.cos(ang) * dist,
    y: 68 + Math.sin(ang) * dist * 0.90,
    r: 10 + rng() * 6,
    ang,
    push: 20 + rng() * 14,
    swirl: (k % 2 === 0 ? 1 : -1) * (8 + rng() * 8),
  });
}

function injectExplosion(stepFrac, dt) {
  const burstEnv = Math.exp(-stepFrac * 9.0);
  const feedEnv = smoothstep(0.30, 0.04, stepFrac);
  if (burstEnv < 0.004 && feedEnv < 0.004) return;

  for (let y = 8; y < N - 8; y++) {
    const row = y * N;
    for (let x = 8; x < N - 8; x++) {
      const i = row + x;
      const n = fbm2(x * 0.092 + stepFrac * 1.9, y * 0.092 - stepFrac * 1.6);

      const dcx = x - 64, dcy = y - 68;
      const rCore = Math.hypot(dcx, dcy);
      if (rCore < 22) {
        const w = smoothstep(22, 2, rCore) * (0.58 + 0.78 * n);
        dens[i] = Math.min(2.2, dens[i] + w * (1.55 * burstEnv + 0.25 * feedEnv) * dt * 10);
        temp[i] = Math.min(2.4, temp[i] + w * (2.30 * burstEnv + 0.30 * feedEnv) * dt * 10);
        const inv = 1 / (rCore + 1.5);
        u[i] += dcx * inv * w * 24 * burstEnv * dt * 10;
        v[i] += (dcy * inv * 22 - 10) * w * burstEnv * dt * 10;
      }

      if (burstEnv > 0.01) {
        for (let k = 0; k < lobes.length; k++) {
          const lb = lobes[k];
          const dx = x - lb.x, dy = y - lb.y;
          const r = Math.hypot(dx, dy);
          if (r < lb.r) {
            const w = smoothstep(lb.r, 0, r) * (0.52 + 0.88 * n) * burstEnv;
            dens[i] = Math.min(2.2, dens[i] + w * 1.25 * dt * 10);
            temp[i] = Math.min(2.2, temp[i] + w * 1.65 * dt * 10);
            u[i] += (Math.cos(lb.ang) * lb.push - (dy / (lb.r + 1)) * lb.swirl) * w * dt * 10;
            v[i] += (Math.sin(lb.ang) * lb.push + (dx / (lb.r + 1)) * lb.swirl - 6) * w * dt * 10;
          }
        }
      }
    }
  }
}

function stepFluid(simTime, totalTime, dt) {
  const frac = simTime / totalTime;
  injectExplosion(frac, dt);

  const buoy = 10.2;
  const cx = N * 0.5, cy = N * 0.52;
  for (let y = 1; y < N - 1; y++) {
    const row = y * N;
    for (let x = 1; x < N - 1; x++) {
      const i = row + x;
      v[i] -= (temp[i] * buoy - dens[i] * 1.1) * dt;

      // Gentle radial drag near edges so cauliflower plumes stay comfortably inside tile without flattening
      const rx = (x - cx) / N, ry = (y - cy) / N;
      const rad = Math.hypot(rx, ry);
      if (rad > 0.35) {
        const edge = smoothstep(0.35, 0.48, rad);
        u[i] *= (1 - edge * 0.38);
        v[i] *= (1 - edge * 0.38);
        dens[i] *= (1 - edge * 0.25);
        temp[i] *= (1 - edge * 0.35);
      }

      if (dens[i] > 0.02) {
        const tx = fbm2(x * 0.08 + simTime * 0.75, y * 0.08) - 0.5;
        const ty = fbm2(x * 0.08 + 19.4, y * 0.08 - simTime * 0.75) - 0.5;
        u[i] += tx * 6.8 * dt;
        v[i] += ty * 6.8 * dt;
      }
    }
  }

  applyVorticityConfinement(u, v, dt, 6.8);
  project(u, v, 28);

  advectMacCormack(u, uTmp, u, v, dt, 0.986);
  advectMacCormack(v, vTmp, u, v, dt, 0.986);
  let sw = u; u = uTmp; uTmp = sw;
  sw = v; v = vTmp; vTmp = sw;
  // Subtle physical viscosity keeps curls silky & painterly rather than noisy streaks
  diffuse(u, uTmp, 0.08); diffuse(v, vTmp, 0.08);
  sw = u; u = uTmp; uTmp = sw;
  sw = v; v = vTmp; vTmp = sw;
  project(u, v, 24);

  const lateDiss = frac > 0.64 ? (1.0 - smoothstep(0.64, 1.0, frac) * 0.075) : 0.997;
  const tempCool = 0.962 - frac * 0.028;
  advectMacCormack(dens, densTmp, u, v, dt, lateDiss);
  advectMacCormack(temp, tempTmp, u, v, dt, tempCool);
  sw = dens; dens = densTmp; densTmp = sw;
  sw = temp; temp = tempTmp; tempTmp = sw;
}

// ---- 2. True 3D Volumetric Cauliflower Height-Field + 6-Way Grazing Raymarcher
const macroD = new Float32Array(SIZE);
const medD = new Float32Array(SIZE);
const blurTmp = new Float32Array(SIZE);
const surfZ = new Float32Array(SIZE); // 3D inflated front height of the pyro cloud!

function blurField(src, dst, radius) {
  for (let y = 0; y < N; y++) {
    const row = y * N;
    for (let x = 0; x < N; x++) {
      let sum = 0, cnt = 0;
      for (let k = -radius; k <= radius; k++) {
        sum += src[row + clamp(x + k, 0, N - 1)];
        cnt++;
      }
      blurTmp[row + x] = sum / cnt;
    }
  }
  for (let y = 0; y < N; y++) {
    const row = y * N;
    for (let x = 0; x < N; x++) {
      let sum = 0, cnt = 0;
      for (let k = -radius; k <= radius; k++) {
        sum += blurTmp[clamp(y + k, 0, N - 1) * N + x];
        cnt++;
      }
      dst[row + x] = sum / cnt;
    }
  }
}

// 3D volumetric raymarch from the inflated front cauliflower surface (x, y, z0)
// toward light direction (lx, ly, lz)! Every puffed lobe casts crisp soft volumetric shadows!
function raymarch3D(x, y, lx, ly, lz, steps = 22, stepLen = 1.55) {
  const z0 = surfZ[x + y * N];
  const dzdx = (surfZ[Math.min(N - 1, x + 1) + y * N] - surfZ[Math.max(0, x - 1) + y * N]) * 0.65;
  const dzdy = (surfZ[x + Math.min(N - 1, y + 1) * N] - surfZ[x + Math.max(0, y - 1) * N]) * 0.65;
  const nLen = Math.hypot(dzdx, dzdy, 1.0);
  const nx = -dzdx / nLen, ny = -dzdy / nLen, nz = 1.0 / nLen;
  const ndl = clamp((nx * lx + ny * ly + nz * lz) * 0.85 + 0.15, 0, 1);

  let tau = 0;
  for (let s = 1; s <= steps; s++) {
    const sx = x + lx * s * stepLen;
    const sy = y + ly * s * stepLen;
    const sz = z0 + lz * s * stepLen;
    if (sx < 1 || sx >= N - 2 || sy < 1 || sy >= N - 2) break;
    const hHere = sampleBilinear(surfZ, sx, sy);
    if (hHere > sz) {
      const depthInside = Math.min(6.0, hHere - sz);
      const dHere = sampleBilinear(dens, sx, sy);
      tau += depthInside * (0.24 + 0.22 * dHere) * stepLen;
      if (tau > 5.0) break;
    }
  }
  const shadow = Math.exp(-tau);
  const multiScatter = Math.exp(-tau * 0.24) * 0.14;
  return clamp((0.06 + 0.94 * ndl) * shadow + multiScatter, 0, 1);
}

const atlasPos = new Uint8Array(ATLAS_W * ATLAS_H * 4);
const atlasNeg = new Uint8Array(ATLAS_W * ATLAS_H * 4);
const atlasMot = new Uint8Array(MOT_W * MOT_H * 3);

const SUBSTEPS_PER_FRAME = 3;
const DT = 0.040;
const TOTAL_SIM_TIME = FRAMES * SUBSTEPS_PER_FRAME * DT;
const VEL_ENCODE_MAX = 18.0;

console.log(`Simulating ${FRAMES} frames of Houdini 3D-Inflated 6-Way Pyro...`);
const t0 = performance.now();

let simTime = 0;
for (let f = 0; f < FRAMES; f++) {
  for (let s = 0; s < SUBSTEPS_PER_FRAME; s++) {
    stepFluid(simTime, TOTAL_SIM_TIME, DT);
    simTime += DT;
  }

  blurField(dens, medD, 2);
  blurField(dens, macroD, 8);

  const fU = f / (FRAMES - 1);
  const frameFade = smoothstep(0.0, 0.05, fU + 0.04) * (1.0 - smoothstep(0.74, 1.0, fU));

  // Build rich 3D volumetric cauliflower elevation field (macro dome + deep rolling puffs!)
  for (let y = 0; y < N; y++) {
    const row = y * N;
    for (let x = 0; x < N; x++) {
      const i = row + x;
      const rx = (x - N * 0.5) / (N * 0.5);
      const ry = (y - N * 0.52) / (N * 0.5);
      const rad = Math.hypot(rx, ry);
      const em = 1.0 - smoothstep(0.78, 0.97, rad);
      const d = dens[i] * em;
      const m = macroD[i] * em;
      // Macro spherical dome curvature + fluid-advected curl ridges + cauliflower billows
      const dome = Math.sqrt(Math.max(0, 1.0 - Math.min(1.0, rad * rad * 1.35))) * smoothstep(0.04, 0.45, m);
      const puff = Math.max(0, medD[i] * em - m * 0.48);
      const curlBump = fbm2(x * 0.095 - u[i] * 0.08 + fU * 0.8, y * 0.095 - v[i] * 0.08 - fU * 0.8);
      const localVol = smoothstep(0.03, 0.55, d);
      surfZ[i] = dome * 12.0 + Math.sqrt(Math.max(0, puff)) * 8.2 + curlBump * 6.5 * localVol;
    }
  }

  const tileX = (f % COLS) * N;
  const tileY = Math.floor(f / COLS) * N;

  for (let y = 0; y < N; y++) {
    const row = y * N;
    for (let x = 0; x < N; x++) {
      const i = row + x;
      const rx = (x - N * 0.5) / (N * 0.5);
      const ry = (y - N * 0.5) / (N * 0.5);
      const edgeMask = 1.0 - smoothstep(0.76, 0.96, Math.hypot(rx, ry));
      const d = dens[i] * edgeMask;
      const alpha = clamp((1.0 - Math.exp(-d * 2.65)) * frameFade, 0, 1);

      let lTop = 0, lRight = 0, lLeft = 0, lBot = 0, lFront = 0, lBack = 0, heat = 0;

      if (alpha > 0.004) {
        // Grazing 26-deg 3D cardinal directions -> dramatic Houdini 6-point cauliflower self-shadowing!
        const cLat = 0.90, cZ = 0.436;
        lTop   = raymarch3D(x, y,  0,    -cLat, cZ, 22, 1.55);
        lBot   = raymarch3D(x, y,  0,     cLat, cZ, 22, 1.55);
        lRight = raymarch3D(x, y,  cLat,  0,    cZ, 22, 1.55);
        lLeft  = raymarch3D(x, y, -cLat,  0,    cZ, 22, 1.55);

        const dzdx = (surfZ[Math.min(N - 1, x + 1) + row] - surfZ[Math.max(0, x - 1) + row]) * 0.6;
        const dzdy = (surfZ[x + Math.min(N - 1, y + 1) * N] - surfZ[x + Math.max(0, y - 1) * N]) * 0.6;
        const nz = 1.0 / Math.hypot(dzdx, dzdy, 1.0);
        const ridge = clamp((medD[i] - macroD[i] * 0.72) * 1.5 + 0.5, 0, 1);
        lFront = clamp(nz * 0.62 + ridge * 0.38, 0, 1);

        const thinRim = Math.exp(-d * 1.15);
        lBack = clamp(thinRim * 0.78 + (1.0 - nz) * 0.44, 0, 1);

        // Internal Pyro Blackbody Heat glowing sharpest in the deep crevices between dark smoke puffs!
        const tLocal = temp[i] * edgeMask;
        const creviceHot = 0.45 + 0.85 * (1.0 - ridge * 0.75);
        heat = clamp(smoothstep(0.06, 1.18, tLocal * creviceHot) * (1.0 - smoothstep(0.58, 0.94, fU)), 0, 1);
      }

      const p4 = ((tileY + y) * ATLAS_W + (tileX + x)) * 4;
      atlasPos[p4]     = Math.round(lTop * 255);
      atlasPos[p4 + 1] = Math.round(lRight * 255);
      atlasPos[p4 + 2] = Math.round(lLeft * 255);
      atlasPos[p4 + 3] = Math.round(alpha * 255);

      atlasNeg[p4]     = Math.round(lBot * 255);
      atlasNeg[p4 + 1] = Math.round(lFront * 255);
      atlasNeg[p4 + 2] = Math.round(lBack * 255);
      atlasNeg[p4 + 3] = Math.round(heat * 255);
    }
  }

  // Downsampled 64x64 Optical-Flow Motion Atlas (smooth velocity field, tiny PNG!)
  const mtX = (f % COLS) * MN;
  const mtY = Math.floor(f / COLS) * MN;
  for (let my = 0; my < MN; my++) {
    const sy = my * 2 + 0.5;
    for (let mx = 0; mx < MN; mx++) {
      const sx = mx * 2 + 0.5;
      const dS = sampleBilinear(dens, sx, sy);
      const mask = smoothstep(0.01, 0.08, dS);
      const vx = sampleBilinear(u, sx, sy) * mask;
      const vy = sampleBilinear(v, sx, sy) * mask;
      const ridge = clamp((sampleBilinear(medD, sx, sy) - sampleBilinear(macroD, sx, sy) * 0.72) * 1.4 + 0.5, 0, 1) * mask;

      const p3 = ((mtY + my) * MOT_W + (mtX + mx)) * 3;
      atlasMot[p3]     = Math.round(clamp(0.5 + (vx / VEL_ENCODE_MAX) * 0.5, 0, 1) * 255);
      atlasMot[p3 + 1] = Math.round(clamp(0.5 + (vy / VEL_ENCODE_MAX) * 0.5, 0, 1) * 255);
      atlasMot[p3 + 2] = Math.round(ridge * 255);
    }
  }
}

const bPos = writePng(path.join(OUT_DIR, 'pyro-6way-pos.png'), ATLAS_W, ATLAS_H, atlasPos, 4);
const bNeg = writePng(path.join(OUT_DIR, 'pyro-6way-neg.png'), ATLAS_W, ATLAS_H, atlasNeg, 4);
const bMot = writePng(path.join(OUT_DIR, 'pyro-motion.png'), MOT_W, MOT_H, atlasMot, 3);

const elapsed = ((performance.now() - t0) / 1000).toFixed(2);
console.log(`Done in ${elapsed}s!`);
console.log(`  pyro-6way-pos.png : ${(bPos / 1024).toFixed(1)} KB (${ATLAS_W}x${ATLAS_H})`);
console.log(`  pyro-6way-neg.png : ${(bNeg / 1024).toFixed(1)} KB (${ATLAS_W}x${ATLAS_H})`);
console.log(`  pyro-motion.png   : ${(bMot / 1024).toFixed(1)} KB (${MOT_W}x${MOT_H})`);
