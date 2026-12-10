#!/usr/bin/env node
/* ==========================================================================
   tools/make-town-city-map.mjs  —  bake building-accurate 2D map & blueprint for town-city.html

     node tools/make-town-city-map.mjs

   Boots town-city.html headless via Playwright, extracts the live placed town
   (every house in world.rows.specs & world.houses, bridging rooms, bank walls,
   stairs, guild, inn, smithy, plaza & stalls, arcane spire & academy wings,
   cathedral, bridge, harbour piers & boats, castle & walls), paints a 2520x2520
   cartographic map aligned metre-for-metre with 3D, downsamples via Pillow
   LANCZOS to 1680x1680 assets/maps/town-city-map.webp (+ .json) and builds
   1800x1800 assets/maps/town-city-blueprint.webp. Leaves metropolis-map.* untouched.
   ========================================================================== */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(os.homedir(), '.cache', 'liora-frames');
const LIBS = {
  'three@0.170.0': 'three',
  '@pixiv/three-vrm-springbone@3.5.5': '@pixiv/three-vrm-springbone',
};
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.gif': 'image/gif', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json', '.vrm': 'model/gltf-binary', '.vrma': 'model/gltf-binary', '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm', '.txt': 'text/plain', '.ktx2': 'image/ktx2',
};

function findModule(name) {
  for (const base of [ROOT, CACHE]) {
    try { return createRequire(path.join(base, 'noop.js')).resolve(name); } catch {}
  }
  try { const g = execSync('npm root -g', { encoding: 'utf8' }).trim(); return createRequire(path.join(g, 'noop.js')).resolve(name); } catch {}
  return null;
}
function libDir(pkg, version) {
  for (const base of [path.join(ROOT, 'node_modules'), path.join(CACHE, 'node_modules')]) {
    const pj = path.join(base, pkg, 'package.json');
    if (fs.existsSync(pj) && JSON.parse(fs.readFileSync(pj, 'utf8')).version === version) return path.join(base, pkg);
  }
  return null;
}
function install(specs) {
  fs.mkdirSync(CACHE, { recursive: true });
  console.log(`installing into ${CACHE}: ${specs.join(' ')} (once)`);
  execSync(`npm install --prefix "${CACHE}" --no-audit --no-fund ${specs.join(' ')}`, { stdio: 'inherit' });
}

const missing = [];
for (const [spec, pkg] of Object.entries(LIBS)) if (!libDir(pkg, spec.split('@').pop())) missing.push(spec);
if (!findModule('playwright')) missing.push('playwright');
if (missing.length) install(missing);
const libs = Object.fromEntries(Object.entries(LIBS).map(([spec, pkg]) => [spec, libDir(pkg, spec.split('@').pop())]));
for (const [spec, dir] of Object.entries(libs)) if (!dir) { console.error(`could not find ${spec}`); process.exit(2); }

const X0 = -420.0, X1 = 420.0, Z0 = -420.0, Z1 = 420.0;
const W_FINAL = 1680, H_FINAL = 1680;
const SS = 1.5;
const W_WORK = Math.round(W_FINAL * SS);
const H_WORK = Math.round(H_FINAL * SS);

// ---- Heightmap + Ghibli Terrain + Water + Quarter Paving Base Layer (in Node TypedArrays)
function buildTerrainRGBA(plan, config, castlePlan) {
  const L = plan.land;
  const binPath = path.join(ROOT, 'assets/heightmaps/metropolis.bin');
  const buf = fs.readFileSync(binPath);
  const raw = new Uint16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2);
  const H = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) H[i] = (raw[i] / 65535.0) * L.range + L.base;

  const metroH = (x, z) => {
    const fx = (x - L.x0) / L.cell, fz = (z - L.z0) / L.cell;
    const i = Math.max(0, Math.min(L.nx - 2, Math.floor(fx)));
    const j = Math.max(0, Math.min(L.nz - 2, Math.floor(fz)));
    const u = Math.max(0, Math.min(1, fx - i));
    const v = Math.max(0, Math.min(1, fz - j));
    const idx = j * L.nx + i;
    return (H[idx] * (1 - u) + H[idx + 1] * u) * (1 - v) + (H[idx + L.nx] * (1 - u) + H[idx + L.nx + 1] * u) * v;
  };

  // Exact castleLand() extension from town-city-world.js
  const CF = { x: config.castle.x, y: config.castle.top - castlePlan.ward, z: config.castle.z };
  const CO = castlePlan.outer, CI = castlePlan.innerWard, CR = castlePlan.ramp, CT = castlePlan.road.terrace;
  const BERM = 1.6, sk = config.castle.skirt + 9;
  const castleBox = [CF.x + CO.z0 - sk, CF.x + CO.z1 + sk, CF.z - CO.x1 - sk, CF.z - config.castle.fore + sk];
  const sdBox = (x, z, x0, x1, z0, z1) => {
    const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1);
    return dx > 0 || dz > 0 ? Math.hypot(dx, dz) : -Math.min(x - x0, x1 - x, z - z0, z1 - z);
  };
  const cHash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
  const cNoise = (x, z) => {
    const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j;
    const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    return (cHash(i, j) * (1 - u) + cHash(i + 1, j) * u) * (1 - v) + (cHash(i, j + 1) * (1 - u) + cHash(i + 1, j + 1) * u) * v;
  };
  const cTowers = [...castlePlan.cannonTowers, ...castlePlan.coneTowers];
  const castleH = (x, z) => {
    if (x <= castleBox[0] || x >= castleBox[1] || z <= castleBox[2] || z >= castleBox[3]) return -Infinity;
    const lx = -(z - CF.z), lz = x - CF.x;
    let d = sdBox(lx, lz, CO.x0 - CO.talus - BERM, CO.x1 + CO.talus + BERM, CO.z0 - CO.talus - BERM, CO.z1 + CO.talus + BERM);
    for (const t of cTowers) d = Math.min(d, Math.hypot(lx - t.x, lz - t.z) - (t.r + CO.talus + BERM));
    d = Math.min(d, sdBox(lx, lz, config.castle.fore, CT.x1, CT.z0, CT.z1));
    if (d > config.castle.skirt) return -Infinity;
    const e = d > 0.4 ? d + Math.min(1, (d - 0.4) / 2) * (cNoise(lx * 0.2, lz * 0.2) - 0.5) * 2.2 : d;
    const fall = Math.max(0, e) * 3.6;
    const plat = castlePlan.ward - (fall > 0 ? fall - 0.5 * Math.sin(2 * Math.PI * (fall / 3.1 + cNoise(lx * 0.05, lz * 0.05))) : 0);
    let si = sdBox(lx, lz, CI.x0 - 0.4, CI.x1 + 0.4, CI.z0 - 0.4, CI.z1 - 1.8);
    for (const t of castlePlan.innerTowers) si = Math.min(si, Math.hypot(lx - t.x, lz - t.z) - (t.r + 0.4));
    si = Math.min(si, sdBox(lx, lz, CR.x, CI.x0, CR.z - CR.len - CR.landing, CR.z - CR.len));
    return Math.max(plat, castlePlan.inner - Math.max(0, si) * 10) + CF.y;
  };

  const N = W_WORK * H_WORK;
  const hGrid = new Float32Array(N);
  const stepX = (X1 - X0) / W_WORK, stepZ = (Z1 - Z0) / H_WORK;
  for (let j = 0; j < H_WORK; j++) {
    const z = Z0 + (j + 0.5) * stepZ;
    const row = j * W_WORK;
    for (let i = 0; i < W_WORK; i++) {
      const x = X0 + (i + 0.5) * stepX;
      hGrid[row + i] = Math.max(metroH(x, z), castleH(x, z));
    }
  }

  // Separable Gaussian blur (sigma ~ 1.1) for clean hillshade & slope
  const kWeights = [0.0088, 0.068, 0.242, 0.3624, 0.242, 0.068, 0.0088];
  const hTmp = new Float32Array(N);
  const hSmooth = new Float32Array(N);
  for (let j = 0; j < H_WORK; j++) {
    const row = j * W_WORK;
    for (let i = 0; i < W_WORK; i++) {
      let sum = 0;
      for (let k = -3; k <= 3; k++) {
        const ii = i + k < 0 ? 0 : i + k >= W_WORK ? W_WORK - 1 : i + k;
        sum += hGrid[row + ii] * kWeights[k + 3];
      }
      hTmp[row + i] = sum;
    }
  }
  for (let j = 0; j < H_WORK; j++) {
    const row = j * W_WORK;
    for (let i = 0; i < W_WORK; i++) {
      let sum = 0;
      for (let k = -3; k <= 3; k++) {
        const jj = j + k < 0 ? 0 : j + k >= H_WORK ? H_WORK - 1 : j + k;
        sum += hTmp[jj * W_WORK + i] * kWeights[k + 3];
      }
      hSmooth[row + i] = sum;
    }
  }

  // Felzenszwalb 2D exact Euclidean distance transform (in pixels)
  const edt2d = (isFeature) => {
    const INF = 1e12;
    const g = new Float32Array(N);
    for (let i = 0; i < N; i++) g[i] = isFeature(i) ? 0 : INF;
    const dim = Math.max(W_WORK, H_WORK);
    const f = new Float32Array(dim), v = new Int32Array(dim), zz = new Float32Array(dim + 1);
    const pass = (len, stride, base) => {
      for (let q = 0, o = base; q < len; q++, o += stride) f[q] = g[o];
      let k = 0; v[0] = 0; zz[0] = -Infinity; zz[1] = Infinity;
      for (let q = 1; q < len; q++) {
        if (f[q] >= INF && f[v[k]] >= INF) continue;
        let s;
        while (true) {
          s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
          if (s <= zz[k] && k > 0) k--; else break;
        }
        k++; v[k] = q; zz[k] = s; zz[k + 1] = Infinity;
      }
      k = 0;
      for (let q = 0, o = base; q < len; q++, o += stride) {
        while (zz[k + 1] < q) k++;
        const p = v[k];
        g[o] = (q - p) * (q - p) + f[p];
      }
    };
    for (let i = 0; i < W_WORK; i++) pass(H_WORK, W_WORK, i);
    for (let j = 0; j < H_WORK; j++) pass(W_WORK, 1, j * W_WORK);
    for (let i = 0; i < N; i++) g[i] = Math.sqrt(g[i]) * stepX;
    return g;
  };

  const wl = plan.waterLevel || 0.0;
  const distWater = edt2d((i) => hGrid[i] <= wl);
  const distLand = edt2d((i) => hGrid[i] > wl);

  // Outer wall polygon mask so quarter paving stays inside city walls
  const outerPoly = plan.walls.outer.map(([x, z]) => [x, z]);
  const pointInPoly = (x, z, poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  };

  // Quarter paving mask (per level, gentle slope, inside outer wall)
  const qBoxes = config.quarters.map((Q) => [...Q.box, Q.level[0] - 0.35, Q.level[1] + 0.35]);
  const qPave = new Uint8Array(N);
  for (let j = 0; j < H_WORK; j++) {
    const z = Z0 + (j + 0.5) * stepZ;
    const row = j * W_WORK;
    for (let i = 0; i < W_WORK; i++) {
      const x = X0 + (i + 0.5) * stepX;
      if (x < -210 || x > 215 || z < -55 || z > 196) continue;
      const y = hGrid[row + i];
      let hit = false;
      for (const b of qBoxes) {
        if (x >= b[0] && x <= b[1] && z >= b[2] && z <= b[3] && y >= b[4] && y <= b[5]) { hit = true; break; }
      }
      if (!hit) continue;
      const ia = Math.max(0, i - 1), ib = Math.min(W_WORK - 1, i + 1);
      const ja = Math.max(0, j - 1), jb = Math.min(H_WORK - 1, j + 1);
      const dx = (hSmooth[row + ib] - hSmooth[row + ia]) / (2 * stepX);
      const dz = (hSmooth[jb * W_WORK + i] - hSmooth[ja * W_WORK + i]) / (2 * stepZ);
      if (Math.hypot(dx, dz) < 0.45 && pointInPoly(x, z, outerPoly)) qPave[row + i] = 1;
    }
  }

  const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const C = {
    grassLow: hex('#86bf4c'), grassMid: hex('#a2cc5c'), grassHigh: hex('#c0d97a'), alpine: hex('#dfe8eb'),
    rockLit: hex('#d8c6a4'), rockDark: hex('#8f775c'), beyond: hex('#dfe8d8'),
    waterEdge: hex('#2b7ea6'), waterDeep: hex('#2b82b4'), waterMid: hex('#4bb3dc'), waterShallow: hex('#78d4e8'),
    sand: hex('#e7d6a5'), pave: hex('#e1d7c0'), paveEdge: hex('#9e927c'),
  };
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const play = L.play;
  const rgba = new Uint8Array(N * 4);

  for (let j = 0; j < H_WORK; j++) {
    const z = Z0 + (j + 0.5) * stepZ;
    const row = j * W_WORK;
    const j0 = Math.max(0, j - 1), j1 = Math.min(H_WORK - 1, j + 1);
    for (let i = 0; i < W_WORK; i++) {
      const k = row + i;
      const x = X0 + (i + 0.5) * stepX;
      const h = hGrid[k];
      const i0 = Math.max(0, i - 1), i1 = Math.min(W_WORK - 1, i + 1);
      const dx = (hSmooth[row + i1] - hSmooth[row + i0]) / (2 * stepX);
      const dz = (hSmooth[j1 * W_WORK + i] - hSmooth[j0 * W_WORK + i]) / (2 * stepZ);
      const slope = Math.hypot(dx, dz);
      const light = Math.max(0.55, Math.min(1.32, 1.0 + (dx * 0.62 + dz * 0.62) * 0.52));

      let col = lerp3(C.grassLow, C.grassMid, sm(2.0, 26.0, h));
      col = lerp3(col, C.grassHigh, sm(26.0, 56.0, h));
      // (the far mountains' alpine tint, not the castle's crag: its top at 114 m since 10 Dec 2026, tools/castle_crag.py)
      const crag = (1 - sm(100.0, 125.0, Math.abs(x))) * sm(-345.0, -320.0, z) * (1 - sm(-125.0, -110.0, z));
      col = lerp3(col, C.alpine, sm(76.0, 118.0, h) * (1 - crag));

      const drift = cNoise(x * 0.055 + 1.3, z * 0.055 - 2.1);
      const df = 0.94 + 0.11 * drift;
      col[0] *= df; col[1] *= df; col[2] *= df;

      const rock = sm(0.50, 0.95, slope);
      if (rock > 0.001) {
        const rc = lerp3(C.rockDark, C.rockLit, sm(0.6, 1.3, light));
        col = lerp3(col, rc, rock);
      }
      const lf = 0.88 + 0.12 * Math.max(0.65, Math.min(1.25, light));
      col[0] *= lf; col[1] *= lf; col[2] *= lf;

      // Topographic contours (5 m minor, 10 m major)
      if (h > 0.25) {
        const b5 = Math.floor(h / 5.0), b10 = Math.floor(h / 10.0);
        const hR = i + 1 < W_WORK ? hGrid[k + 1] : h, hD = j + 1 < H_WORK ? hGrid[k + W_WORK] : h;
        const is10 = (hR > 0.25 && Math.floor(hR / 10.0) !== b10) || (hD > 0.25 && Math.floor(hD / 10.0) !== b10)
          || (i > 0 && hGrid[k - 1] > 0.25 && Math.floor(hGrid[k - 1] / 10.0) !== b10)
          || (j > 0 && hGrid[k - W_WORK] > 0.25 && Math.floor(hGrid[k - W_WORK] / 10.0) !== b10);
        const is5 = (hR > 0.25 && Math.floor(hR / 5.0) !== b5) || (hD > 0.25 && Math.floor(hD / 5.0) !== b5);
        if (is10) col = lerp3(col, [58, 50, 38], 0.28);
        else if (is5) col = lerp3(col, [75, 65, 48], 0.16);
      }

      // Built-up quarter paving on level flats (with 1-2px kerb/edge against grass)
      if (qPave[k]) {
        const edge = !qPave[row + i0] || !qPave[row + i1] || !qPave[j0 * W_WORK + i] || !qPave[j1 * W_WORK + i];
        if (edge) col = C.paveEdge.slice();
        else {
          const stoneVar = 0.96 + 0.06 * cHash(Math.floor(x * 1.1), Math.floor(z * 1.1));
          col = [C.pave[0] * stoneVar, C.pave[1] * stoneVar, C.pave[2] * stoneVar];
        }
      }

      // Sand & river
      if (h <= wl) {
        const depth = wl - h;
        if (distLand[k] < 1.3) col = C.waterEdge.slice();
        else if (depth > 2.2) col = C.waterDeep.slice();
        else if (depth > 0.75) col = C.waterMid.slice();
        else col = C.waterShallow.slice();
      } else if (distWater[k] < 8.0 && h < 1.25) {
        const sw = (1.0 - sm(0.0, 1.25, h)) * (1.0 - sm(3.5, 8.0, distWater[k])) * 0.85;
        col = lerp3(col, C.sand, sw);
      }

      // Border wash outside playable area
      const off = Math.max(play[0] - x, x - play[1], play[2] - z, z - play[3]);
      if (off > -2.0) col = lerp3(col, C.beyond, sm(-2.0, 22.0, off) * 0.52);

      const o = k * 4;
      rgba[o] = Math.max(0, Math.min(255, Math.round(col[0])));
      rgba[o + 1] = Math.max(0, Math.min(255, Math.round(col[1])));
      rgba[o + 2] = Math.max(0, Math.min(255, Math.round(col[2])));
      rgba[o + 3] = 255;
    }
  }
  return rgba;
}

// ---- Boot town-city.html headless & extract live world layout + paint Canvas 2D map
const pw = await import(pathToFileURL(findModule('playwright')).href);
const chromium = pw.chromium || pw.default?.chromium;
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let browser;
try { browser = await chromium.launch({ channel: 'chrome', args: GL }); }
catch { browser = await chromium.launch({ args: GL }); }

const context = await browser.newContext({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.on('pageerror', (e) => console.error('[pageerror]', e.message));

let terrainBuf = null;
let savedPngBuf = null;

await page.route('**/*', async (route) => {
  const url = new URL(route.request().url());
  if (url.hostname === 'liora.test') {
    if (url.pathname === '/__terrain.bin') {
      return route.fulfill({ status: 200, body: Buffer.from(terrainBuf), headers: { 'content-type': 'application/octet-stream' } });
    }
    if (url.pathname === '/__save_map' && route.request().method() === 'POST') {
      savedPngBuf = route.request().postDataBuffer();
      return route.fulfill({ status: 200, body: 'ok' });
    }
    const file = path.join(ROOT, decodeURIComponent(url.pathname));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, body: fs.readFileSync(file), headers: { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' } });
  }
  if (url.hostname === 'cdn.jsdelivr.net') {
    for (const [spec, dir] of Object.entries(libs)) {
      const pre = `/npm/${spec}/`;
      if (url.pathname.startsWith(pre)) {
        const file = path.join(dir, url.pathname.slice(pre.length));
        if (fs.existsSync(file)) return route.fulfill({ status: 200, body: fs.readFileSync(file), headers: { 'content-type': 'text/javascript' } });
      }
    }
  }
  return route.abort();
});

console.log('[make-town-city-map] opening town-city.html …');
await page.goto('http://liora.test/town-city.html?sound=0&dpr=1&ground=0', { waitUntil: 'load', timeout: 5 * 60e3 });
await page.waitForFunction(() => window.cityTrial && window.cityTrial.ready, null, { timeout: 5 * 60e3, polling: 500 });

console.log('[make-town-city-map] extracting live world data …');
const worldData = await page.evaluate(async () => {
  const w = window.cityTrial.world;
  const { PLAN: CASTLE } = await import('./castle-world.js');
  const { GUILD } = await import('./district-kit.js');
  const { INN } = await import('./district-inn.js');
  const { SMITHY } = await import('./district-smithy.js');
  const mapSpec = (s) => ({
    L: s.L, D: s.D, kind: s.kind,
    at: s.at, yaw: s.yaw,
    front: s.out ? s.out.front : -0.35,
    mat: s.roof ? s.roof.mat : 'tileBrown',
    cross: s.roof && s.roof.cross ? s.roof.cross : null,
  });
  const qData = w.config.quarters.map((Q) => ({
    name: Q.name, box: Q.box, level: Q.level, bridges: Q.bridges || 0,
    lanes: Q.lanes.map((l) => ({ pts: l.pts, half: l.half, again: !!l.again, paved: l.paved !== false })),
    alleys: Q.alleys,
    squares: Q.squares || [],
  }));
  // Match bridge rooms from rows.gaps per quarter exactly as town-city-world.js does
  const gapsAll = w.rows.gaps.map((g) => ({ o: g.o, w: g.w, yaw: g.yaw, h: w.ground(g.o[0], g.o[1]) }));
  const bridgeRooms = [];
  for (const Q of w.config.quarters) {
    const [x0, x1, z0, z1] = Q.box;
    const isEast = Q.name === 'lower-east', isWest = Q.name === 'lower-west';
    const picked = gapsAll.filter((g) => {
      if (!(g.w > 2.0 && g.w < 3.3)) return false;
      const [gx, gz] = g.o;
      if (gx < x0 || gx > x1 || gz < z0 || gz > z1) return false;
      if (g.h < Q.level[0] - 0.35 || g.h > Q.level[1] + 0.35) return false;
      if (isWest && gx > 60) return false;
      if (isEast && gx < 60) return false;
      return true;
    }).slice(0, Q.bridges || 0);
    for (const g of picked) bridgeRooms.push(g);
  }
  // Bank heights & runs
  const bankRuns = {};
  for (const [k, b] of Object.entries(w.bankOf)) {
    bankRuns[k] = b.runs.map((r) => ({ x0: r.x0, x1: r.x1, face: r.face, back: r.back, h: r.U - r.L }));
  }
  return {
    plan: w.plan,
    config: { ...w.config, quarters: qData },
    walls: w.walls,
    bankRuns,
    rowHouses: w.rows.specs.map(mapSpec),
    lotHouses: w.houses.map(mapSpec),
    bridgeRooms,
    CASTLE, GUILD, INN, SMITHY,
  };
});

console.log(`[make-town-city-map] extracted ${worldData.rowHouses.length} row + ${worldData.lotHouses.length} lot houses, ${worldData.bridgeRooms.length} bridge rooms`);
console.log('[make-town-city-map] rendering 2520x2520 terrain & hillshade …');
terrainBuf = buildTerrainRGBA(worldData.plan, worldData.config, worldData.CASTLE);

console.log('[make-town-city-map] painting Vector Cartography layers …');
await page.evaluate(async ({ W_WORK, H_WORK, X0, X1, Z0, Z1, d }) => {
  const res = await fetch('/__terrain.bin');
  const ab = await res.arrayBuffer();
  const rgba = new Uint8ClampedArray(ab);

  const canvas = document.createElement('canvas');
  canvas.width = W_WORK; canvas.height = H_WORK;
  const ctx = canvas.getContext('2d');
  ctx.putImageData(new ImageData(rgba, W_WORK, H_WORK), 0, 0);

  const K = W_WORK / (X1 - X0);
  const P = (x, z) => [(x - X0) * K, (z - Z0) * K];
  const toW = (f, u, v) => {
    const c = Math.cos(f.yaw || 0), s = Math.sin(f.yaw || 0);
    return [f.x + u * c + v * s, f.z - u * s + v * c];
  };
  const frameBox = (f, u0, u1, v0, v1) => [
    P(...toW(f, u0, v0)), P(...toW(f, u1, v0)), P(...toW(f, u1, v1)), P(...toW(f, u0, v1)),
  ];
  const boxPts = (x, z, w, l, yaw, lx0 = -0.5, lx1 = 0.5, lz0 = -0.5, lz1 = 0.5) => {
    const c = Math.cos(yaw || 0), s = Math.sin(yaw || 0);
    return [[lx0, lz0], [lx1, lz0], [lx1, lz1], [lx0, lz1]].map(([a, b]) => P(x + a * w * c + b * l * s, z - a * w * s + b * l * c));
  };
  const drawPoly = (pts, fill, stroke = null, lw = 1) => {
    if (!pts.length) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); }
  };
  const drawStroke = (pts, widthM, fill, cap = 'round') => {
    if (pts.length < 2) return;
    ctx.beginPath();
    const [x0, y0] = P(pts[0][0], pts[0][1]);
    ctx.moveTo(x0, y0);
    for (let i = 1; i < pts.length; i++) { const [px, py] = P(pts[i][0], pts[i][1]); ctx.lineTo(px, py); }
    ctx.strokeStyle = fill;
    ctx.lineWidth = Math.max(1, widthM * K);
    ctx.lineCap = cap;
    ctx.lineJoin = 'round';
    ctx.stroke();
  };
  const drawCircle = (x, z, rM, fill, stroke = null, lw = 1) => {
    const [cx, cy] = P(x, z);
    ctx.beginPath();
    ctx.arc(cx, cy, rM * K, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  };

  const COL = {
    waterStreak: 'rgba(180, 236, 247, 0.56)',
    waterMid: '#4bb3dc',
    way: '#ecd9a0', wayEdge: '#b99c62',
    pave: '#e1d7c0', paveDark: '#b8ae99', paveEdge: '#9e927c',
    stone: '#d7ccb6', stoneDark: '#8a7f6e',
    wall: '#dcd2bd', wallEdge: '#5c5448',
    plank: '#b07b45', plankEdge: '#6b4928',
    roofEdge: '#4f271c',
    roofs: {
      tileRed: ['#c94726', '#962e14'],
      tileOrange: ['#de6b2c', '#aa4818'],
      tileOchre: ['#cf702b', '#9c4c18'],
      tileBrown: ['#8c5134', '#5e321e'],
      shingles: ['#9c856c', '#6e5b48'],
      slate: ['#6e849c', '#4a5d73'],
    },
  };

  const { plan, config, bankRuns, rowHouses, lotHouses, bridgeRooms, CASTLE, GUILD, INN, SMITHY } = d;
  const STAIRS = new Set(['market_north_steps', 'west_alley_steps', 'mid_central_steps', 'east_alley_steps']);
  const CF = { x: config.castle.x, z: config.castle.z, yaw: Math.PI / 2 };

  // Keep track of footprints so trees never overlap real buildings or streets
  const occupied = [];
  const markOcc = (x, z, r) => occupied.push([x, z, r * r]);

  // ---- Layer 2: River Streaks, Roads, Lanes, Alleys, Squares, then Plazas/Courts (so road caps stay neat)
  drawStroke(plan.river.map((r) => [r[0], r[1]]), 4.5, COL.waterStreak);

  // Plan roads (excluding stairs drawn in Layer 3)
  for (const r of plan.roads) {
    if (STAIRS.has(r.id)) continue;
    drawStroke(r.pts, r.half * 2 + 1.4, r.paved ? COL.paveEdge : COL.wayEdge);
    drawStroke(r.pts, r.half * 2, r.paved ? COL.pave : COL.way);
  }

  // Quarter lanes, alleys, squares
  for (const Q of config.quarters) {
    for (const l of Q.lanes) {
      if (l.again || !l.paved) continue;
      drawStroke(l.pts, (l.half + 0.8) * 2 + 0.8, COL.paveEdge);
      drawStroke(l.pts, (l.half + 0.8) * 2, COL.pave);
    }
    for (const a of Q.alleys) {
      drawStroke(a, 3.1 + 0.6, COL.paveEdge);
      drawStroke(a, 3.1, COL.pave);
    }
    for (const S of Q.squares) drawCircle(S.x, S.z, S.r, COL.pave, COL.paveEdge, 0.5 * K);
  }

  // Market plaza
  drawPoly(boxPts(config.plaza.x, config.plaza.z, 92, 64, 0), COL.pave, COL.paveEdge, 0.9 * K);
  drawPoly(boxPts(config.plaza.x, config.plaza.z, 20, 62, 0), COL.paveDark);
  drawPoly(boxPts(config.plaza.x, config.plaza.z, 86, 5, 0), COL.paveDark);

  // Arcane court
  const AF0 = { x: config.arcane.x, z: config.arcane.z, yaw: 0 };
  drawPoly(frameBox(AF0, -17, 30, -16.5, 27), COL.pave, COL.paveEdge, 0.8 * K);
  drawPoly(frameBox(AF0, 11.4, 30, -5, 5), COL.paveDark);

  // Cathedral forecourt
  const CatF = { x: config.cathedral.x, z: config.cathedral.z, yaw: 0 };
  drawPoly(frameBox(CatF, -37, 37, -33, 38), COL.pave, COL.paveEdge, 0.8 * K);
  drawPoly(frameBox(CatF, -6.5, 6.5, 17.8, 38), COL.paveDark);

  // Royal library & Arena
  const libD = plan.districts.find((q) => q.id === 'royal_library');
  if (libD) drawPoly(boxPts(libD.x, libD.z, libD.w * 0.88, libD.d * 0.88, 0), COL.pave, COL.paveEdge, 0.8 * K);
  const arD = plan.districts.find((q) => q.id === 'arena');
  if (arD) {
    drawCircle(arD.x, arD.z, 36.0, COL.pave, COL.stoneDark, 2.2 * K);
    drawCircle(arD.x, arD.z, 23.4, '#e3cda3', COL.paveEdge, 1.0 * K);
    markOcc(arD.x, arD.z, 38);
  }

  // Guild / Inn / Smithy yards
  const gf = { x: config.guild.x + GUILD.W / 2, z: config.guild.front, yaw: Math.PI };
  const inf = { x: config.inn.x + INN.W / 2, z: config.inn.front, yaw: Math.PI };
  const smf = { x: config.smithy.x + SMITHY.W / 2, z: config.smithy.front, yaw: Math.PI };
  drawPoly(frameBox(gf, 0, GUILD.W, -2, GUILD.D), COL.pave);
  drawPoly(frameBox(inf, 0, INN.W, -2, INN.lot), COL.pave);
  drawPoly(frameBox(smf, -0.6, SMITHY.W + 0.6, -1.8, SMITHY.lot), COL.pave);

  // Harbour quay pad
  drawPoly(boxPts((config.harbour.x0 + config.harbour.x1) / 2, (210 + config.harbour.face) / 2,
    config.harbour.x1 - config.harbour.x0, config.harbour.face - 210, 0), COL.pave, COL.paveEdge, 0.7 * K);

  // Castle forecourt terrace, outer & inner wards, trodden earth ways, ramp
  const CT = CASTLE.road.terrace;
  drawPoly(frameBox(CF, CT.x0, CT.x1, CT.z0, CT.z1), COL.pave, COL.stoneDark, 0.7 * K);
  drawPoly(frameBox(CF, CASTLE.outer.x0, CASTLE.outer.x1, CASTLE.outer.z0, CASTLE.outer.z1), '#9ab868');
  for (const w of CASTLE.ways) {
    drawStroke([toW(CF, w[0], w[1]), toW(CF, w[2], w[3])], w[4] * 2 + 0.8, COL.wayEdge);
    drawStroke([toW(CF, w[0], w[1]), toW(CF, w[2], w[3])], w[4] * 2, COL.way);
  }
  drawPoly(frameBox(CF, CASTLE.innerWard.x0, CASTLE.innerWard.x1, CASTLE.innerWard.z0, CASTLE.innerWard.z1), COL.pave, COL.paveEdge, 0.7 * K);
  drawPoly(frameBox(CF, CASTLE.ramp.x - CASTLE.ramp.w, CASTLE.ramp.x, CASTLE.ramp.z - CASTLE.ramp.len - CASTLE.ramp.landing, CASTLE.ramp.z), COL.stone, COL.stoneDark, 0.6 * K);

  // ---- Layer 3: Stone Retaining Banks, Terrace Walks & Stairs
  const zAt = (pts, x) => {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      if (x <= bx) return az + (bz - az) * (x - ax) / Math.max(1e-6, bx - ax);
    }
    return pts[pts.length - 1][1];
  };
  for (const list of Object.values(bankRuns)) {
    for (const r of list) {
      const front = [], back = [];
      for (let x = r.x0; x <= r.x1 + 0.01; x = Math.min(r.x1, x + 1.5)) {
        const fx = zAt(r.face, x), bx = Math.min(fx - 5.2, zAt(r.back, x) - 0.4);
        front.push(P(x, fx));
        back.push(P(x, bx));
        if (x >= r.x1 - 1e-6) break;
      }
      drawPoly([...front, ...back.reverse()], COL.pave, COL.paveEdge, 0.4 * K);
      drawStroke(r.face, 0.9, COL.stoneDark, 'butt');
      drawStroke(r.face, 0.45, COL.stone, 'butt');
    }
  }

  const drawStair = (ax, az, bx, bz, wM) => {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.5) return;
    const dx = (bx - ax) / len, dz = (bz - az) / len;
    const nx = -dz, nz = dx;
    const hw = wM * 0.5;
    const pts = [
      P(ax - nx * hw, az - nz * hw), P(ax + nx * hw, az + nz * hw),
      P(bx + nx * hw, bz + nz * hw), P(bx - nx * hw, bz - nz * hw),
    ];
    drawPoly(pts, COL.stone, COL.stoneDark, 0.7 * K);
    const nSteps = Math.max(3, Math.floor(len / 1.1));
    ctx.strokeStyle = '#736a5a';
    ctx.lineWidth = Math.max(0.8, 0.28 * K);
    for (let s = 1; s < nSteps; s++) {
      const t = s / nSteps, px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
      const [xA, yA] = P(px - nx * (hw - 0.3), pz - nz * (hw - 0.3));
      const [xB, yB] = P(px + nx * (hw - 0.3), pz + nz * (hw - 0.3));
      ctx.beginPath(); ctx.moveTo(xA, yA); ctx.lineTo(xB, yB); ctx.stroke();
    }
  };
  for (const r of plan.roads) {
    if (!STAIRS.has(r.id)) continue;
    const a = r.pts[0], b = r.pts[r.pts.length - 1];
    drawStair(a[0], a[1], b[0], b[1], r.half * 2);
  }
  for (const [k, bRuns] of Object.entries(bankRuns)) {
    const stList = config.banks[k].stairs || [];
    for (const r of bRuns) {
      const half = Math.max(1, Math.round(r.h / 2 / 0.18));
      const runLen = 2 * half * 0.34 + 2.0 + 2.4;
      for (const s of stList) {
        if (s.x - runLen / 2 < r.x0 + 1 || s.x + runLen / 2 > r.x1 - 1) continue;
        const za = zAt(r.face, s.x - runLen / 2) + 1.3, zb = zAt(r.face, s.x + runLen / 2) + 1.3;
        drawStair(s.x - runLen / 2, za, s.x + runLen / 2, zb, 2.4);
      }
      if (r.x0 < -170 && !plan.town) {
        const X = config.banks.wallLane.x;
        drawStair(X, r.face[0][1] - 0.8, X, r.face[0][1] + 9.0, 2.4);
      }
    }
    // the flights by the town wall, top to foot as the plan's town ground dug them (tools/town_ground.py)
    for (const f of plan.town?.flights || []) if (f.bank === k) drawStair(f.x, f.top, f.x, f.bottom, f.w);
  }

  // ---- Layer 4: Bridges, Harbour Quay, Piers & Boats
  // Grand Stone Bridge (x=21, z=196..280, W=9)
  const B = config.bridge;
  const bzMid = (B.z0 + B.z1) * 0.5, bLen = B.z1 - B.z0;
  drawPoly(boxPts(B.x, bzMid, B.W + 2.0, bLen, 0), COL.stoneDark);
  drawPoly(boxPts(B.x, bzMid, B.W, bLen, 0), COL.pave);
  // 3 Stone cutwater piers along the bridge
  for (const pz of [220, 238, 256]) {
    const pw = B.W * 0.5 + 2.6;
    drawPoly([P(B.x - pw, pz), P(B.x - B.W * 0.5 - 0.7, pz - 1.7), P(B.x - B.W * 0.5 - 0.7, pz + 1.7)], COL.stone, COL.stoneDark, 0.5 * K);
    drawPoly([P(B.x + pw, pz), P(B.x + B.W * 0.5 + 0.7, pz - 1.7), P(B.x + B.W * 0.5 + 0.7, pz + 1.7)], COL.stone, COL.stoneDark, 0.5 * K);
  }

  // Castle Bridge (0, -132) -> (-8, -181): only while the town has one (since 10 Dec 2026 the road up the crag's face, its
  // tiers among the plan's roads)
  const CB = config.castleBridge;
  if (CB) {
    drawStroke([CB.from, CB.to], CB.W + 1.8, COL.stoneDark, 'butt');
    drawStroke([CB.from, CB.to], CB.W, COL.pave, 'butt');
  }

  // Harbour quay coping, water stairs, 4 timber piers & 5 boats
  const H = config.harbour;
  drawPoly(boxPts((H.x0 + H.x1) * 0.5, H.face - 0.3, H.x1 - H.x0, 0.8, 0), COL.stone, COL.stoneDark, 0.5 * K);
  drawStair(H.stairs, H.face, H.stairs, H.face + 6.4, 2.0);
  for (const px of H.piers) {
    drawPoly(boxPts(px, H.face + 7.5, 3.2, 15.0, 0), COL.plank, COL.plankEdge, 0.5 * K);
    ctx.strokeStyle = COL.plankEdge;
    ctx.lineWidth = Math.max(0.6, 0.22 * K);
    for (let u = 2; u < 15; u += 2.2) {
      const [aX, aY] = P(px - 1.5, H.face + u), [bX, bY] = P(px + 1.5, H.face + u);
      ctx.beginPath(); ctx.moveTo(aX, aY); ctx.lineTo(bX, bY); ctx.stroke();
    }
  }
  const drawBoat = (kind, x, z, yaw, L = kind === 'barge' ? 12.5 : 4.4, wB = kind === 'barge' ? 2.7 : 1.36) => {
    const f = { x, z, yaw };
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const t = -1 + 2 * i / 12, u = t * L * 0.5;
      const fb = t > 0 ? 1 - Math.pow(t, kind === 'barge' ? 2.6 : 2.0) : 1 - 0.22 * t * t;
      pts.push(P(...toW(f, u, wB * 0.5 * fb)));
    }
    for (let i = 12; i >= 0; i--) {
      const t = -1 + 2 * i / 12, u = t * L * 0.5;
      const fb = t > 0 ? 1 - Math.pow(t, kind === 'barge' ? 2.6 : 2.0) : 1 - 0.22 * t * t;
      pts.push(P(...toW(f, u, -wB * 0.5 * fb)));
    }
    drawPoly(pts, '#8d653e', '#3c2a1a', 0.5 * K);
    if (kind === 'barge') {
      drawPoly(frameBox(f, -L * 0.42, -L * 0.16, -wB * 0.34, wB * 0.34), '#6b472b', '#3c2a1a', 0.4 * K);
    }
  };
  drawBoat('barge', (H.piers[1] + H.piers[2]) / 2, H.face + 1.49, 0, 12.5, 2.7);
  drawBoat('barge', H.piers[0] + 3.09, H.face + 8, -Math.PI / 2, 11.5, 2.7);
  drawBoat('rowboat', H.piers[2] + 2.42, H.face + 11.5, -Math.PI / 2 + 0.05);
  drawBoat('rowboat', H.piers[3] - 2.42, H.face + 10, -Math.PI / 2 - 0.04);
  drawBoat('rowboat', H.stairs + 1.2, H.face + 4.15, Math.PI / 2 + 0.06);

  // ---- Layer 5: Soft Drop Shadows
  const shC = document.createElement('canvas');
  shC.width = W_WORK; shC.height = H_WORK;
  const shX = shC.getContext('2d');
  shX.fillStyle = 'rgba(26, 40, 28, 0.30)';
  const shPoly = (pts) => {
    shX.beginPath();
    shX.moveTo(pts[0][0] + 1.6 * K, pts[0][1] + 1.6 * K);
    for (let i = 1; i < pts.length; i++) shX.lineTo(pts[i][0] + 1.6 * K, pts[i][1] + 1.6 * K);
    shX.closePath(); shX.fill();
  };
  for (const s of [...rowHouses, ...lotHouses]) {
    shPoly(frameBox({ x: s.at[0], z: s.at[1], yaw: s.yaw }, 0, s.L, s.front, s.D));
  }
  shPoly(frameBox(gf, 0, GUILD.W, 0, GUILD.D));
  shPoly(frameBox(inf, 0, INN.W, 0, INN.D));
  shPoly(frameBox(smf, 0, SMITHY.W, 0, SMITHY.D));
  shPoly(boxPts(config.arcane.x, config.arcane.z, 22, 22, 0));
  shPoly(boxPts(config.cathedral.x, config.cathedral.z - 6, 36, 54, 0));
  shPoly(frameBox(CF, CASTLE.outer.x0, CASTLE.outer.x1, CASTLE.outer.z0, CASTLE.outer.z1));
  ctx.save();
  ctx.filter = `blur(${(0.95 * K).toFixed(2)}px)`;
  ctx.drawImage(shC, 0, 0);
  ctx.restore();

  // ---- Layer 6: ~488 Real Houses, Wells & Alley Bridging Rooms
  const drawHouse = (s) => {
    const f = { x: s.at[0], z: s.at[1], yaw: s.yaw };
    const u0 = -0.15, u1 = s.L + 0.15, v0 = s.front - 0.15, v1 = s.D + 0.15;
    const [lit, dark] = COL.roofs[s.mat] || COL.roofs.tileBrown;
    const c = Math.cos(f.yaw || 0), sn = Math.sin(f.yaw || 0);
    if (s.kind === 'gable') {
      const um = (u0 + u1) * 0.5;
      const westLit = (-c * -0.6 + sn * -0.6) > (c * -0.6 - sn * -0.6);
      drawPoly(frameBox(f, u0, um, v0, v1), westLit ? lit : dark);
      drawPoly(frameBox(f, um, u1, v0, v1), westLit ? dark : lit);
      drawStroke([toW(f, um, v0), toW(f, um, v1)], 0.25, '#f2d9b8', 'butt');
    } else {
      const vm = (v0 + v1) * 0.5;
      const frontLit = (-sn * -0.6 - c * -0.6) > (sn * -0.6 + c * -0.6);
      drawPoly(frameBox(f, u0, u1, v0, vm), frontLit ? lit : dark);
      drawPoly(frameBox(f, u0, u1, vm, v1), frontLit ? dark : lit);
      drawStroke([toW(f, u0, vm), toW(f, u1, vm)], 0.25, '#f2d9b8', 'butt');
      if (s.cross) {
        const cx = s.cross.x, hw = s.cross.w * 0.5;
        drawPoly(frameBox(f, cx - hw, cx, v0 - 0.3, vm), lit, COL.roofEdge, 0.3 * K);
        drawPoly(frameBox(f, cx, cx + hw, v0 - 0.3, vm), dark, COL.roofEdge, 0.3 * K);
      }
    }
    drawPoly(frameBox(f, u0, u1, v0, v1), null, COL.roofEdge, 0.42 * K);
    const ctr = toW(f, s.L * 0.5, s.D * 0.5);
    markOcc(ctr[0], ctr[1], Math.hypot(s.L, s.D) * 0.5 + 3.0);
  };
  for (const s of rowHouses) drawHouse(s);
  for (const s of lotHouses) drawHouse(s);

  // Wells in quarter squares
  for (const Q of config.quarters) {
    for (const S of Q.squares) {
      if (!S.well) continue;
      drawCircle(S.x + 2.2, S.z - 1.2, 1.35, '#a85a32', '#4f271c', 0.4 * K);
    }
  }

  // Alley bridging rooms
  const BR_ROOFS = ['tileBrown', 'tileOchre', 'slate'];
  bridgeRooms.forEach((g, idx) => {
    const f = { x: g.o[0], z: g.o[1], yaw: g.yaw };
    const [lit, dark] = COL.roofs[BR_ROOFS[idx % BR_ROOFS.length]];
    const vMid = 0.6 + 2.7;
    drawPoly(frameBox(f, 0, g.w, 0.4, vMid), lit);
    drawPoly(frameBox(f, 0, g.w, vMid, 6.2), dark);
    drawPoly(frameBox(f, 0, g.w, 0.4, 6.2), null, COL.roofEdge, 0.38 * K);
  });

  // ---- Layer 7: Hero Landmarks & District Buildings
  // 5a. Bell / Clocktower at (0, 108) & Fountain at (0, 134)
  drawPoly(boxPts(0, 108, 17.8, 17.8, 0), '#4a5f78', '#2a384a', 0.9 * K);
  drawPoly(boxPts(0, 108, 12.6, 12.6, 0), '#627c9c', '#2a384a', 0.7 * K);
  drawCircle(0, 108, 3.2, '#f4cc64', '#5c4514', 0.6 * K);

  drawCircle(0, 134, 7.6, COL.stone, COL.stoneDark, 0.8 * K);
  drawCircle(0, 134, 5.45, COL.waterMid, '#2b7ea6', 0.5 * K);
  drawCircle(0, 134, 1.8, '#b4ecf7', COL.stoneDark, 0.4 * K);

  // 5b. 8 Market Stalls
  const STALL_COLS = ['#c9493b', '#4271a8', '#4a965c'];
  for (let i = 0; i < 4; i++) {
    const col = Math.floor(i / 2), row = i % 2;
    drawPoly(boxPts(18.5 + col * 8.5, 4 + row * 9.0 + 128, 4.4, 2.6, Math.PI / 2), STALL_COLS[i % 3], '#4f271c', 0.35 * K);
    drawPoly(boxPts(-21.5 - col * 8.5, 4 + row * 9.0 + 128, 4.4, 2.6, -Math.PI / 2), STALL_COLS[(i + 1) % 3], '#4f271c', 0.35 * K);
  }

  // 6a. Guild Hall
  drawPoly(frameBox(gf, -0.4, 8, -0.8, GUILD.D + 0.4), '#6c829b');
  drawPoly(frameBox(gf, 8, GUILD.W + 0.4, -0.8, GUILD.D + 0.4), '#4c6078');
  drawPoly(frameBox(gf, -0.4, GUILD.W + 0.4, -0.8, GUILD.D + 0.4), null, '#2a384a', 0.7 * K);
  drawStroke([toW(gf, 8, -0.8), toW(gf, 8, GUILD.D + 0.4)], 0.35, '#9fb6cf', 'butt');
  for (const cx of [0, GUILD.W]) { const [ox, oz] = toW(gf, cx, -0.3); drawCircle(ox, oz, 1.5, '#6c829b', '#2a384a', 0.5 * K); }
  { const [bx, bz] = toW(gf, 8, 5.8); drawCircle(bx, bz, 1.4, '#f4cc64', '#2a384a', 0.5 * K); }
  markOcc(config.guild.x, config.guild.front - 8, 16);

  // 6b. Coaching Inn
  drawPoly(frameBox(inf, -0.4, INN.W + 0.4, -0.6, 5.2), '#d95b30');
  drawPoly(frameBox(inf, -0.4, INN.W + 0.4, 5.2, INN.D + 0.4), '#a83d1c');
  drawPoly(frameBox(inf, -0.4, INN.W + 0.4, -0.6, INN.D + 0.4), null, COL.roofEdge, 0.65 * K);
  drawPoly(frameBox(inf, 3.9, 9.3, -0.8, 4.0), '#de7339', COL.roofEdge, 0.45 * K);
  drawPoly(frameBox(inf, -0.2, 2.2, 11, 20), '#cf702b');
  drawPoly(frameBox(inf, 2.2, 4.4, 11, 20), '#9c4c18');
  drawPoly(frameBox(inf, -0.2, 4.4, 11, 20), null, COL.roofEdge, 0.5 * K);
  drawPoly(frameBox(inf, 5.8, 18.2, 20, 23), '#9c4c18');
  drawPoly(frameBox(inf, 5.8, 18.2, 23, 26.2), '#6e3714');
  drawPoly(frameBox(inf, 5.8, 18.2, 20, 26.2), null, COL.roofEdge, 0.55 * K);
  drawStroke([toW(inf, 17.5, 11), toW(inf, 17.5, 20)], 0.6, COL.stoneDark, 'butt');
  markOcc(config.inn.x, config.inn.front - 13, 18);

  // 7. Smithy & Forge
  drawPoly(frameBox(smf, -0.3, 7.4, -0.5, SMITHY.D + 0.3), '#9c5838', COL.roofEdge, 0.55 * K);
  drawPoly(frameBox(smf, 7.4, 11.7, -0.5, SMITHY.D + 0.3), '#8a4c2e');
  drawPoly(frameBox(smf, 11.7, SMITHY.W + 0.3, -0.5, SMITHY.D + 0.3), '#63321c');
  drawPoly(frameBox(smf, 7.4, SMITHY.W + 0.3, -0.5, SMITHY.D + 0.3), null, COL.roofEdge, 0.55 * K);
  { const [chx, chz] = toW(smf, 3.6, 5.2); drawCircle(chx, chz, 1.5, '#c8bfad', '#5c5448', 0.5 * K); }
  drawPoly(frameBox(smf, 0.45, 6.4, 18.0, 23.4), '#8a735c', COL.roofEdge, 0.5 * K);
  drawStroke([toW(smf, 0.4, 10.5), toW(smf, 0.4, 23.6), toW(smf, 15.6, 23.6), toW(smf, 15.6, 10.5)], 0.5, COL.stoneDark, 'square');
  markOcc(config.smithy.x, config.smithy.front - 12, 16);

  // 10. Arcane Spire & Twin Academy Wings
  const awNorth = { x: config.arcane.x + 15, z: config.arcane.z - 16.5, yaw: Math.PI };
  const awWest = { x: config.arcane.x - 17, z: config.arcane.z - 14, yaw: -Math.PI / 2 };
  for (const wf of [awNorth, awWest]) {
    drawPoly(frameBox(wf, 0, 30, 0, 6), '#5a72a6');
    drawPoly(frameBox(wf, 0, 30, 6, 12), '#3c4d78');
    drawPoly(frameBox(wf, 0, 30, 0, 12), null, '#222c4a', 0.65 * K);
  }
  const octPts = (cx, cz, R) => Array.from({ length: 8 }, (_, k) => {
    const a = (k + 0.5) * Math.PI / 4;
    return P(cx + Math.cos(a) * R, cz + Math.sin(a) * R);
  });
  drawPoly(octPts(config.arcane.x, config.arcane.z, 11.4), '#4b5c8a', '#26304d', 0.8 * K);
  drawPoly(octPts(config.arcane.x, config.arcane.z, 7.6), '#5e76b0', '#26304d', 0.5 * K);
  drawCircle(config.arcane.x, config.arcane.z, 5.2, '#7cc6f0', '#f4cc64', 0.7 * K);
  markOcc(config.arcane.x, config.arcane.z, 34);

  // 11. Grand Cathedral
  drawPoly(frameBox(CatF, -15.5, 15.5, -15, 5), '#4a6078', '#2a384a', 0.6 * K);
  drawPoly(frameBox(CatF, -8.2, 0, -25, 5), '#6784a6');
  drawPoly(frameBox(CatF, 0, 8.2, -25, 5), '#4a6078');
  drawPoly(frameBox(CatF, -8.2, 8.2, -25, 5), null, '#2a384a', 0.6 * K);
  drawPoly(frameBox(CatF, -22, 22, -25.4, -20), '#6c88ab');
  drawPoly(frameBox(CatF, -22, 22, -20, -14.5), '#4e6785');
  drawPoly(frameBox(CatF, -22, 22, -25.4, -14.5), null, '#2a384a', 0.6 * K);
  const apsePts = [];
  for (let k = 0; k <= 5; k++) { const a = -Math.PI + k * Math.PI / 5; apsePts.push(P(...toW(CatF, Math.cos(a) * 8.2, -25 + Math.sin(a) * 8.2))); }
  drawPoly(apsePts, '#4e6785', '#2a384a', 0.6 * K);
  drawPoly(frameBox(CatF, -6.5, 6.5, 5, 14), '#5a7696', '#2a384a', 0.5 * K);
  for (const [tx0, tx1] of [[-15.5, -6.5], [6.5, 15.5]]) {
    drawPoly(frameBox(CatF, tx0, tx1, 5, 14), '#728fae', '#2a384a', 0.7 * K);
    const [scx, scz] = toW(CatF, (tx0 + tx1) * 0.5, 9.5);
    drawCircle(scx, scz, 2.8, '#536d8a', '#f4cc64', 0.5 * K);
  }
  { const [fx, fz] = toW(CatF, 0, -20); drawCircle(fx, fz, 2.2, '#f4cc64', '#2a384a', 0.45 * K); }
  markOcc(config.cathedral.x, config.cathedral.z, 40);

  // 13. Royal Library Rotunda
  drawCircle(0, -104, 16.0, '#c86d46', '#6b341e', 0.9 * K);
  drawCircle(0, -104, 8.0, '#de8256', '#6b341e', 0.5 * K);
  markOcc(0, -104, 20);

  // 14. Royal Castle (actual castle-world.js layout at CF)
  const CO = CASTLE.outer;
  const cOuterCorners = [[CO.x0 + 2, CO.z0 + 2], [CO.x0 + 2, CO.z1 - 2], [CO.x1 - 2, CO.z1 - 2], [CO.x1 - 2, CO.z0 + 2]];
  drawStroke([...cOuterCorners, cOuterCorners[0]].map(([u, v]) => toW(CF, u, v)), CO.thick + 1.4, COL.wallEdge, 'square');
  drawStroke([...cOuterCorners, cOuterCorners[0]].map(([u, v]) => toW(CF, u, v)), CO.thick, COL.wall, 'square');
  // Outer castle gate opening
  drawPoly(frameBox(CF, CO.x0 - 0.5, CO.x0 + CO.thick + 0.5, CASTLE.gate.z - CASTLE.gate.w * 0.5, CASTLE.gate.z + CASTLE.gate.w * 0.5), '#e5dac3', COL.wallEdge, 0.5 * K);
  for (const t of CASTLE.cannonTowers) {
    const [tx, tz] = toW(CF, t.x, t.z);
    drawCircle(tx, tz, t.r, COL.wall, COL.wallEdge, 0.8 * K);
    drawCircle(tx, tz, t.r - 1.2, COL.pave, COL.stoneDark, 0.35 * K);
  }
  for (const t of CASTLE.coneTowers) {
    const [tx, tz] = toW(CF, t.x, t.z);
    drawCircle(tx, tz, t.r, '#4e6785', '#2a384a', 0.8 * K);
    drawCircle(tx, tz, t.r * 0.45, '#6e89ab');
  }
  // Castle Church
  {
    const ch = CASTLE.church, chF = { x: toW(CF, ch.x, ch.z)[0], z: toW(CF, ch.x, ch.z)[1], yaw: CF.yaw };
    drawPoly(frameBox(chF, 11, 36, -5.8, 0), '#6784a6');
    drawPoly(frameBox(chF, 11, 36, 0, 5.8), '#4a6078');
    drawPoly(frameBox(chF, 11, 36, -5.8, 5.8), null, '#2a384a', 0.5 * K);
    const apPts = [];
    for (let k = 0; k <= 5; k++) { const a = -Math.PI / 2 + k * Math.PI / 5; apPts.push(P(...toW(chF, 36 + Math.cos(a) * 5.8, Math.sin(a) * 5.8))); }
    drawPoly(apPts, '#4a6078', '#2a384a', 0.5 * K);
    drawPoly(frameBox(chF, 0, 11, -5.5, 5.5), '#5a7696', '#2a384a', 0.6 * K);
    const [scx, scz] = toW(chF, 5.5, 0);
    drawCircle(scx, scz, 2.2, '#7896b8', '#2a384a', 0.4 * K);
  }
  // Barracks, Stables & Well
  for (const b of [CASTLE.barracks, CASTLE.stables]) {
    drawPoly(frameBox(CF, b.x, b.x + b.L, b.z, b.z + b.D * 0.5), '#6e8296');
    drawPoly(frameBox(CF, b.x, b.x + b.L, b.z + b.D * 0.5, b.z + b.D), '#4e6073');
    drawPoly(frameBox(CF, b.x, b.x + b.L, b.z, b.z + b.D), null, '#2a384a', 0.55 * K);
  }
  { const [wx, wz] = toW(CF, CASTLE.well.x, CASTLE.well.z); drawCircle(wx, wz, 1.6, '#b45a34', '#4f271c', 0.4 * K); }
  // Inner Ward walls, towers & gate tower
  const CI = CASTLE.innerWard;
  const cInnerPts = [[CI.x0 + 1.5, CI.z0 + 1.5], [CI.x0 + 1.5, CI.z1 - 1.5], [CI.x1 - 1.5, CI.z1 - 1.5], [CI.x1 - 1.5, CI.z0 + 1.5]];
  drawStroke([...cInnerPts, cInnerPts[0]].map(([u, v]) => toW(CF, u, v)), CI.thick + 1.2, COL.wallEdge, 'square');
  drawStroke([...cInnerPts, cInnerPts[0]].map(([u, v]) => toW(CF, u, v)), CI.thick, COL.wall, 'square');
  for (const t of CASTLE.innerTowers) { const [tx, tz] = toW(CF, t.x, t.z); drawCircle(tx, tz, t.r, '#4e6785', '#2a384a', 0.7 * K); }
  { const g = CASTLE.gateTower; drawPoly(frameBox(CF, g.x - g.s, g.x + g.s, g.z - g.s, g.z + g.s), COL.wall, COL.wallEdge, 0.7 * K); }
  // Palace (u: x..x+L, v: z..z+D)
  {
    const Pa = CASTLE.palace;
    drawPoly(frameBox(CF, Pa.x, Pa.x + Pa.L, Pa.z, Pa.z + Pa.D * 0.5), '#5e7694');
    drawPoly(frameBox(CF, Pa.x, Pa.x + Pa.L, Pa.z + Pa.D * 0.5, Pa.z + Pa.D), '#435870');
    drawPoly(frameBox(CF, Pa.x, Pa.x + Pa.L, Pa.z, Pa.z + Pa.D), null, '#2a384a', 0.65 * K);
    for (const tx of [Pa.x, Pa.x + Pa.L]) { const [px, pz] = toW(CF, tx, Pa.z + Pa.D); drawCircle(px, pz, 2.4, '#4e6785', '#2a384a', 0.5 * K); }
  }
  // Great Keep (16x16 + 4 corner bartizans)
  {
    const Kp = CASTLE.keep;
    drawPoly(frameBox(CF, Kp.x - Kp.s, Kp.x + Kp.s, Kp.z - Kp.s, Kp.z + Kp.s), '#c9bfa8', '#453e34', 0.9 * K);
    drawPoly(frameBox(CF, Kp.x - Kp.s + 1.5, Kp.x + Kp.s - 1.5, Kp.z - Kp.s + 1.5, Kp.z + Kp.s - 1.5), '#a29b8f', '#6e6456', 0.5 * K);
    for (const [du, dv] of [[-Kp.s, -Kp.s], [Kp.s, -Kp.s], [-Kp.s, Kp.s], [Kp.s, Kp.s]]) {
      const [bx, bz] = toW(CF, Kp.x + du, Kp.z + dv);
      drawCircle(bx, bz, 2.5, '#4a6484', '#2a384a', 0.6 * K);
    }
  }
  markOcc(8, -242, 68);

  // ---- Layer 8: Outer & Inner City Walls, Connector Bridges, Bastion Towers & Gate Flanking Towers
  const outerVerts = (d.walls && d.walls.outer) || plan.walls.outer;
  const innerVerts = (d.walls && d.walls.inner) || plan.walls.inner;
  const wallBridges = (d.walls && d.walls.bridges) || [];
  for (const b of wallBridges) {
    drawStroke([b.from, b.to], (b.w || 3.2) + 1.6, COL.wallEdge, 'butt');
  }
  const drawCityWallBody = (verts, thickM) => {
    const pts = verts.map(([x, z]) => [x, z]);
    drawStroke(pts, thickM + 1.6, COL.wallEdge);
    drawStroke(pts, thickM, COL.wall);
  };
  const drawCityWallTowers = (verts, towerR, outerGateTowers = false) => {
    if (outerGateTowers) {
      const G = config.gateTower;
      const outerGates = plan.gates.filter((g) => g.wall === 'outer');
      for (let i = 0; i + 1 < verts.length; i++) {
        const [ax, az] = verts[i], [bx, bz] = verts[i + 1];
        const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
        for (const g of outerGates) {
          const d0 = (g.x - ax) * ux + (g.z - az) * uz, off = Math.abs((g.x - ax) * uz - (g.z - az) * ux);
          if (d0 > 8 && d0 < len - 8 && off < 6) {
            for (const sd of [-1, 1]) {
              const s = d0 + sd * G.side, tx = ax + ux * s - uz * G.out, tz = az + uz * s + ux * G.out;
              drawCircle(tx, tz, G.r, COL.wall, COL.wallEdge, 0.85 * K);
              drawCircle(tx, tz, G.r - 1.0, COL.pave);
            }
          }
        }
      }
    }
    for (const [vx, vz] of verts) {
      drawCircle(vx, vz, towerR, COL.wall, COL.wallEdge, 0.9 * K);
      drawCircle(vx, vz, towerR - 1.1, COL.pave);
    }
  };
  drawCityWallBody(outerVerts, config.outer.thick);
  drawCityWallBody(innerVerts, config.inner.thick);
  for (const b of wallBridges) {
    drawStroke([b.from, b.to], b.w || 3.2, COL.wall, 'round');
  }
  for (const e of (d.walls && d.walls.elbows) || []) {
    drawCircle(e.at[0], e.at[1], 2.8, COL.wall, COL.wallEdge, 0.7 * K);
    drawCircle(e.at[0], e.at[1], 2.1, COL.pave);
  }
  drawCityWallTowers(outerVerts, config.outer.tower.r, true);
  drawCityWallTowers(innerVerts, config.inner.tower.r, false);
  for (const g of plan.gates) drawPoly(boxPts(g.x, g.z, g.width + 1.2, 6.5, g.yaw), '#e5dac3', COL.wallEdge, 0.6 * K);

  // ---- Layer 9: Natural Tree Clusters (skipped over buildings/walls/water)
  let seed = 314;
  const tRng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const treeCenters = [
    [-112, -82, 4.0, 'tree'], [-118, -108, 4.2, 'tree'], [-68, -74, 3.8, 'tree'],
    [242, -55, 5.0, 'tree'], [250, -10, 5.5, 'pine'], [246, 35, 4.8, 'tree'],
    [242, 145, 5.0, 'tree'], [215, 196, 5.2, 'tree'],
    [-145, 315, 6.0, 'tree'], [-85, 330, 5.8, 'pine'], [-25, 345, 6.2, 'tree'],
    [135, 310, 5.5, 'tree'], [210, 290, 6.0, 'pine'], [315, 180, 6.5, 'pine'],
    [-130, -255, 6.5, 'pine'], [-95, -280, 7.0, 'pine'], [105, -270, 6.8, 'pine'],
    [145, -245, 6.5, 'pine'], [-275, -180, 7.0, 'pine'], [340, -160, 7.2, 'pine'],
    [-280, -35, 5.5, 'pine'], [-335, 15, 6.0, 'tree'], [-345, 225, 6.0, 'tree'],
  ];
  const hSample = (x, z) => {
    const i = Math.max(0, Math.min(W_WORK - 1, Math.floor((x - X0) * K)));
    const j = Math.max(0, Math.min(H_WORK - 1, Math.floor((z - Z0) * K)));
    const o = (j * W_WORK + i) * 4;
    // Skip river blue pixels
    return rgba[o + 2] > rgba[o + 1] + 25;
  };
  for (const [cx0, cz0, rad, kind] of treeCenters) {
    for (let t = 0; t < 7; t++) {
      const tx = cx0 + (tRng() * 2 - 1) * rad * 2.2;
      const tz = cz0 + (tRng() * 2 - 1) * rad * 2.2;
      const rm = 2.8 + tRng() * 2.4;
      if (hSample(tx, tz)) continue;
      if (occupied.some(([ox, oz, r2]) => (tx - ox) * (tx - ox) + (tz - oz) * (tz - oz) < r2)) continue;
      const [dark, lit] = kind === 'pine' ? ['#3d8a4b', '#5aa85a'] : ['#5fa63c', '#8fcb52'];
      const [cx, cy] = P(tx, tz);
      const rp = rm * K;
      ctx.beginPath(); ctx.arc(cx, cy, rp, 0, Math.PI * 2);
      ctx.fillStyle = dark; ctx.fill();
      ctx.strokeStyle = '#386326'; ctx.lineWidth = Math.max(1, 0.4 * K); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx - rp * 0.22, cy - rp * 0.22, rp * 0.47, rp * 0.47, 0, 0, Math.PI * 2);
      ctx.fillStyle = lit; ctx.fill();
    }
  }

  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'));
  await fetch('/__save_map', { method: 'POST', body: blob });
}, { W_WORK, H_WORK, X0, X1, Z0, Z1, d: worldData });

await browser.close();
if (!savedPngBuf) { console.error('Failed to capture rendered map PNG'); process.exit(1); }

const tmpPng = path.join(os.tmpdir(), `town-city-map-raw-${Date.now()}.png`);
fs.writeFileSync(tmpPng, savedPngBuf);
console.log('[make-town-city-map] downsampling & annotating blueprint with Pillow …');

const pyScript = `
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(${JSON.stringify(ROOT)})
out = root / 'assets/maps'
out.mkdir(parents=True, exist_ok=True)
raw = Image.open(${JSON.stringify(tmpPng)}).convert('RGB')
clean = raw.resize((${W_FINAL}, ${H_FINAL}), Image.LANCZOS)
clean.save(out / 'town-city-map.webp', quality=88, method=6)

json_path = out / 'town-city-map.json'
json_path.write_text(json.dumps({
    'file': 'town-city-map.webp?v=6',
    'x0': ${X0}, 'z0': ${Z0}, 'x1': ${X1}, 'z1': ${Z1},
    'width': ${W_FINAL}, 'height': ${H_FINAL},
    'play': [-380.0, 380.0, -380.0, 380.0],
}) + '\\n', encoding='utf-8')

def load_font(size, bold=True):
    paths = [
        '/usr/share/fonts/opentype/tlwg/Loma-Bold.otf' if bold else '/usr/share/fonts/opentype/tlwg/Loma.otf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    ]
    for p in paths:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

BW = 1800
bp = clean.resize((BW, BW), Image.LANCZOS).convert('RGBA')
db = ImageDraw.Draw(bp)
BK = BW / (${X1} - ${X0})
BP = lambda x, z: ((x - ${X0}) * BK, (z - ${Z0}) * BK)

db.rectangle([BP(-380, -380), BP(380, 380)], outline=(255, 255, 255, 160), width=3)

f_title = load_font(30, bold=True)
f_sub = load_font(19, bold=False)
f_lbl = load_font(19, bold=True)
f_sm = load_font(16, bold=True)

title_txt = 'LIORA TOWN · แผนผังเมืองและสิ่งปลูกสร้างจริง (760 × 760 ม.)'
sub_txt = 'บ้านแถว ซอกตรอก กำแพงหินซ้อนชั้น · กิลด์ โรงเตี๊ยม โรงตีเหล็ก · หอเวทย์ มหาวิหาร ปราสาทหลวง'
tw_m = max(db.textbbox((0, 0), title_txt, font=f_title)[2], db.textbbox((0, 0), sub_txt, font=f_sub)[2])
db.rounded_rectangle([24, 20, 68 + tw_m, 104], radius=16, fill=(18, 34, 46, 222), outline=(255, 245, 214, 180), width=2)
db.text((44, 30), title_txt, font=f_title, fill='#fffdf2')
db.text((44, 68), sub_txt, font=f_sub, fill='#cbe7f5')

cx_r, cy_r = BW - 76, 76
db.ellipse([cx_r - 44, cy_r - 44, cx_r + 44, cy_r + 44], fill=(18, 34, 46, 220), outline=(255, 245, 214, 180), width=2)
db.polygon([(cx_r, cy_r - 32), (cx_r - 12, cy_r + 6), (cx_r, cy_r - 2), (cx_r + 12, cy_r + 6)], fill='#e74c3c')
db.text((cx_r - 8, cy_r + 10), 'N', font=f_lbl, fill='#fffdf2')

sx0, sy0 = 32, BW - 58
bar_px = int(100.0 * BK)
db.rounded_rectangle([sx0 - 14, sy0 - 30, sx0 + bar_px * 2 + 54, sy0 + 26], radius=12, fill=(18, 34, 46, 215))
db.rectangle([sx0, sy0, sx0 + bar_px, sy0 + 10], fill='#fffdf2')
db.rectangle([sx0 + bar_px, sy0, sx0 + bar_px * 2, sy0 + 10], fill='#56bfe6')
db.text((sx0, sy0 - 22), '0', font=f_sm, fill='#fffdf2')
db.text((sx0 + bar_px - 22, sy0 - 22), '100 ม.', font=f_sm, fill='#fffdf2')
db.text((sx0 + bar_px * 2 - 22, sy0 - 22), '200 ม.', font=f_sm, fill='#fffdf2')

keys = [
    ('#3ba8d8', '0.0 ม.  แม่น้ำใหญ่โอบเมือง (ลึก -4.6 ม.)'),
    ('#86bf4c', '+2.5–4 ม. ท่าเรือ 4 สะพานไม้ / ทุ่งรับมอน / ชานเมือง'),
    ('#a2cc5c', '+6.5–7 ม. เมืองล่าง (กิลด์ โรงเตี๊ยม โรงตีเหล็ก)'),
    ('#b5d46c', '+16 / +26 ม. ย่านบ้านลดหลั่น / หอเวทและสถาบัน'),
    ('#cedb7d', '+37.0 ม. กำแพงชั้นใน (มหาวิหาร / หอสมุด / ขุนนาง)'),
    ('#d8c6a4', '+54.0 ม. ผาปราสาทหลวง (ทิวเขา +145 ม.)'),
]
key_title = 'ระดับความสูง (Elevation Key)'
max_kw = max([db.textbbox((0, 0), key_title, font=f_lbl)[2]] + [46 + db.textbbox((0, 0), t, font=f_sm)[2] for _, t in keys])
ex0, ey0 = BW - 22 - max_kw - 24, BW - 235
db.rounded_rectangle([ex0, ey0, BW - 22, BW - 22], radius=16, fill=(18, 34, 46, 224), outline=(255, 245, 214, 160), width=2)
db.text((ex0 + 18, ey0 + 12), key_title, font=f_lbl, fill='#ffe599')
for idx_k, (sw, txt) in enumerate(keys):
    yy = ey0 + 44 + idx_k * 27
    db.rounded_rectangle([ex0 + 18, yy + 3, ex0 + 36, yy + 21], radius=4, fill=sw, outline='#ffffff')
    db.text((ex0 + 46, yy), txt, font=f_sm, fill='#eef7fc')

CALLOUTS = [
    ('14. ปราสาทหลวง (+54 / ยอด +120 ม.)', (8, -242), (8, -335)),
    ('13. หอสมุดหลวง (+37 ม.)', (0, -104), (0, -155)),
    ('12. ย่านขุนนาง (+36.5 ม.)', (-90, -96), (-205, -148)),
    ('11. มหาวิหารหลวง (+38 / ยอด +100 ม.)', (106, -101), (245, -152)),
    ('10. หอคอยเวทและสถาบัน (+27 / ยอด +91 ม.)', (-146, -18), (-288, -48)),
    ('8. ย่านบ้านลดหลั่น (+16 / +26 ม.)', (-20, 26), (-20, 10)),
    ('9. ลานประลองยุทธ์ (+16.5 ม.)', (135, 30), (268, 22)),
    ('1. ทุ่งรับมอนสแตมบีด (+3.2 ม.)', (-300, 95), (-300, 52)),
    ('6. กิลด์ & โรงเตี๊ยม (+7 ม.)', (-111, 118), (-160, 165)),
    ('5. จัตุรัสกลาง & หอระฆัง (ยอด +67 ม.)', (0, 118), (0, 92)),
    ('7. โรงตีเหล็ก & ย่านช่าง (+6.5 ม.)', (114, 126), (255, 152)),
    ('2. ท่าเรือการค้า (+2.5 ม.)', (-72, 226), (-175, 260)),
    ('3. สะพานหินหลวง (+7.8 ม.)', (21, 242), (155, 232)),
    ('4. ชานเมืองฝั่งใต้ (+4 ม.)', (48, 318), (65, 368)),
    ('แม่น้ำใหญ่โอบเมือง (0.0 ม.)', (290, -30), (315, -72)),
]
for label, target, anchor in CALLOUTS:
    tx, ty = BP(*target)
    ax, ay = BP(*anchor)
    db.line([(tx, ty), (ax, ay)], fill='#fff5cc', width=2)
    db.ellipse([tx - 5, ty - 5, tx + 5, ty + 5], fill='#ffae42', outline='#12222e', width=2)
    bbox = db.textbbox((0, 0), label, font=f_sm)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    px0 = max(16, min(BW - tw - 32, ax - tw / 2 - 10))
    py0 = max(112, min(BW - 44, ay - th / 2 - 6))
    db.rounded_rectangle([px0, py0, px0 + tw + 20, py0 + th + 12], radius=10, fill=(18, 34, 46, 226), outline=(255, 230, 153, 190), width=2)
    db.text((px0 + 10, py0 + 5), label, font=f_sm, fill='#fffdf2')

bp.convert('RGB').save(out / 'town-city-blueprint.webp', quality=90, method=6)
print(f"[make-town-city-map] wrote town-city-map.webp ({(out / 'town-city-map.webp').stat().st_size // 1024} kB) and town-city-blueprint.webp ({(out / 'town-city-blueprint.webp').stat().st_size // 1024} kB)")
`;

execFileSync('python3', ['-c', pyScript], { stdio: 'inherit' });
try { fs.unlinkSync(tmpPng); } catch {}
