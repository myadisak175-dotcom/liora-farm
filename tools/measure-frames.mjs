#!/usr/bin/env node
/* ==========================================================================
   tools/measure-frames.mjs  —  what a frame costs, and pictures of it, in one command (since 3 Dec 2026)

     node tools/measure-frames.mjs                              the game (index.html?hour=12&time=stop) at its six views
     node tools/measure-frames.mjs --views start,vl-bridge      only these views
     node tools/measure-frames.mjs --room meadow                a kit cave room (cave-room.html?room=meadow) at each of its places
     node tools/measure-frames.mjs --page "index.html?map=valley&hour=12&time=stop"   another page of the game
     node tools/measure-frames.mjs --page serpent-vfx.html --shots-only               any page: pictures only, no counting
     node tools/measure-frames.mjs --ways up                    upright only (up | side | up,side: the default)
     node tools/measure-frames.mjs --save before.json           keep the numbers ...
     node tools/measure-frames.mjs --against before.json        ... and show each view's change against them
     node tools/measure-frames.mjs --out DIR                    where the pictures go (default: a folder in the system's temp)
     node tools/measure-frames.mjs --no-shots                   numbers only

   One job: AGENTS.md's *What a frame may cost* without writing a test each time. It opens the page headless in Chrome with
   SwiftShader (no GPU needed), serves the repo's files to it straight from disk (no server), and three.js and three-vrm
   from a local copy (installed once by itself into ~/.cache/liora-frames, or from node_modules). Then, the phone upright
   (412 × 892) and on its side (892 × 412):
     the game     at each of level.views (`start`, `vl-bridge`, `vl-plaza`, `vl-eastwood`, `vl-fallfoot`, `ea-shore`):
                  player.teleport there, let 4 frames pass, then of the next 10 frames the most draws and the most
                  triangles, every pass of a frame counted (the game resets renderer.info once a frame: that reset is
                  wrapped to keep what it held, as AGENTS.md says)
     a cave room  at each of its places (caveTrial.place(i)): the page held still and stepped by hand (caveTrial.run),
                  renderer.info reset before each frame and read after it, every pass
   and a picture of each. It prints a table, marks any view over the ceiling (780 draws, 4.8 M triangles: AGENTS.md), and
   exits 1 if one is. A SwiftShader frame takes a second or more: the whole game, both ways, takes some minutes.

   Before and after a change: run it with --save on main (or before you change anything), then with --against after.
   Put both numbers (the heaviest view, both ways) in your log entry.
   ========================================================================== */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CEILING = { draws: 780, tris: 4.8e6 };                         // AGENTS.md: *What a frame may cost*
const GAME_VIEWS = ['start', 'vl-bridge', 'vl-plaza', 'vl-eastwood', 'vl-fallfoot', 'ea-shore'];
const WAYS = { up: { width: 412, height: 892 }, side: { width: 892, height: 412 } };
const SETTLE = 4, COUNT = 10;                                       // frames let pass after a move; frames counted
const LIBS = {                                                      // what the pages load from jsDelivr, served from here instead
  'three@0.170.0': 'three',
  '@pixiv/three-vrm-springbone@3.5.5': '@pixiv/three-vrm-springbone',
};
const CACHE = path.join(os.homedir(), '.cache', 'liora-frames');
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.gif': 'image/gif', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json', '.vrm': 'model/gltf-binary', '.vrma': 'model/gltf-binary', '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm', '.txt': 'text/plain', '.ktx2': 'image/ktx2',
};

// ---- the command line
const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt; };
const flag = (name) => argv.includes(name);
if (flag('--help') || flag('-h')) { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]); process.exit(0); }
const room = opt('--room', null);
const pageUrl = room ? `cave-room.html?room=${room}` : opt('--page', 'index.html?hour=12&time=stop');
const shotsOnly = flag('--shots-only');
const noShots = flag('--no-shots');
const ways = opt('--ways', 'up,side').split(',').filter((w) => WAYS[w]);
const wantViews = opt('--views', null)?.split(',');
const outDir = opt('--out', path.join(os.tmpdir(), 'liora-frames', `${(room || pageUrl.split('?')[0].replace('.html', ''))}-${Date.now()}`));
const saveTo = opt('--save', null), against = opt('--against', null);
const waitMs = Number(opt('--wait', 8)) * 1000;
const before = against && fs.existsSync(against) ? JSON.parse(fs.readFileSync(against, 'utf8')).results : null;                     // --shots-only: how long to let the page run first

// ---- what it needs: Playwright (with Chrome or its own Chromium) and the libraries, from here, node_modules or the cache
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
for (const [spec, dir] of Object.entries(libs)) if (!dir) { console.error(`could not find or install ${spec}`); process.exit(2); }
const pw = await import(pathToFileURL(findModule('playwright')).href);
const chromium = pw.chromium || pw.default?.chromium;

// ---- the browser: the repo served from disk at http://liora.test/, jsDelivr from the local copies
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
let browser;
try { browser = await chromium.launch({ channel: 'chrome', args: GL }); }
catch { browser = await chromium.launch({ args: GL }); }
const context = await browser.newContext({ viewport: WAYS[ways[0]], deviceScaleFactor: 1 });
const page = await context.newPage();
const blocked = new Set(), errors = [];
page.on('pageerror', (e) => errors.push(String(e.message || e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.route('**/*', async (route) => {
  const url = new URL(route.request().url());
  if (url.hostname === 'liora.test') {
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
  blocked.add(`${url.hostname}${url.pathname}`);
  return route.abort();
});

const shot = async (name) => {
  if (noShots) return null;
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: file });
  return file;
};

console.log(`opening ${pageUrl} …`);
await page.goto(`http://liora.test/${pageUrl}`, { waitUntil: 'load', timeout: 10 * 60e3 });
const results = [];

if (shotsOnly) {
  for (const way of ways) {
    await page.setViewportSize(WAYS[way]);
    await page.waitForTimeout(waitMs);
    const file = await shot(`page-${way}`);
    console.log(`${way}: ${file}`);
  }
} else if (room) {
  // ---- a kit cave room: held still, stepped by hand, every pass of each frame counted
  await page.waitForFunction(() => window.caveTrial && window.caveTrial.ready, null, { timeout: 15 * 60e3, polling: 1000 });
  const places = await page.evaluate(() => window.caveTrial.level.places.map((p, i) => p.name || p.label || `place-${i}`));
  await page.evaluate(() => { const t = window.caveTrial; t.held = true; t.renderer.info.autoReset = false; });
  for (const way of ways) {
    await page.setViewportSize(WAYS[way]);
    for (let i = 0; i < places.length; i++) {
      if (wantViews && !wantViews.includes(places[i]) && !wantViews.includes(String(i))) continue;
      const r = await page.evaluate(([i, settle, count]) => {
        const t = window.caveTrial, info = t.renderer.info;
        t.place(i);
        t.run(settle / 30, { show: false });
        let draws = 0, tris = 0;
        for (let k = 0; k < count; k++) {
          info.reset();
          t.run(1 / 30, { show: true });
          draws = Math.max(draws, info.render.calls); tris = Math.max(tris, info.render.triangles);
        }
        return { draws, tris };
      }, [i, SETTLE, COUNT]);
      const file = await shot(`${String(i).padStart(2, '0')}-${places[i].replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '_')}-${way}`);
      results.push({ view: places[i], way, ...r, shot: file });
      print(results.at(-1));
    }
  }
} else {
  // ---- the game: its views, the frame's own reset wrapped
  await page.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 15 * 60e3, polling: 1000 });
  await page.evaluate(() => {
    const i = window.__game.renderer.info, r = i.reset.bind(i);
    window.__frameN = 0; window.__last = [0, 0];
    i.reset = () => { window.__last = [i.render.calls, i.render.triangles]; window.__frameN++; r(); };
  });
  const views = await page.evaluate(() => Object.keys(window.__game.level.views || {}));
  let list = wantViews || GAME_VIEWS.filter((v) => views.includes(v));
  if (!list.length) list = ['(as it opens)'];
  const frames = async (n) => {                                       // wait n frames, giving back what each counted
    const seen = [];
    for (let k = 0; k < n; k++) {
      const before = await page.evaluate(() => window.__frameN);
      await page.waitForFunction((b) => window.__frameN > b, before, { timeout: 5 * 60e3, polling: 50 });
      seen.push(await page.evaluate(() => window.__last));
    }
    return seen;
  };
  for (const way of ways) {
    await page.setViewportSize(WAYS[way]);
    for (const v of list) {
      if (views.includes(v)) await page.evaluate((v) => { const p = window.__game.level.views[v]; window.__game.player.teleport(p.x, p.z, p.yaw); }, v);
      else if (v !== '(as it opens)') { console.log(`no view "${v}" here (it has: ${views.join(', ')})`); continue; }
      await frames(SETTLE);
      const seen = await frames(COUNT);
      const r = { draws: Math.max(...seen.map((s) => s[0])), tris: Math.max(...seen.map((s) => s[1])) };
      const file = await shot(`${v.replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '_')}-${way}`);
      results.push({ view: v, way, ...r, shot: file });
      print(results.at(-1));
    }
  }
}
await browser.close();

// ---- what came out
function print(r) {
  const over = r.draws > CEILING.draws || r.tris > CEILING.tris;
  const base = before?.find((b) => b.view === r.view && b.way === r.way);
  const diff = base ? `   (${sign(r.draws - base.draws)} draws, ${sign(((r.tris - base.tris) / 1e6).toFixed(3))} M)` : '';
  console.log(`${r.view.padEnd(16)} ${r.way.padEnd(5)} ${String(r.draws).padStart(5)} draws  ${(r.tris / 1e6).toFixed(3).padStart(7)} M${diff}${over ? '   OVER THE CEILING' : ''}`);
}
function sign(n) { return Number(n) > 0 ? `+${n}` : `${n}`; }

if (!shotsOnly) {
  const heavy = (w) => results.filter((r) => r.way === w).sort((a, b) => b.tris - a.tris)[0];
  for (const w of ways) { const h = heavy(w); if (h) console.log(`heaviest ${w}: ${h.view}, ${h.draws} draws, ${(h.tris / 1e6).toFixed(3)} M`); }
}
if (saveTo) { fs.writeFileSync(saveTo, JSON.stringify({ page: pageUrl, at: new Date().toISOString(), results }, null, 1)); console.log(`saved ${saveTo}`); }
if (!noShots) console.log(`pictures: ${outDir}`);
if (blocked.size) console.log(`not loaded (outside the repo and the local libraries): ${[...blocked].slice(0, 8).join(', ')}${blocked.size > 8 ? ' …' : ''}`);
if (errors.length) { console.log(`page errors (${errors.length}):`); for (const e of [...new Set(errors)].slice(0, 10)) console.log(`  ${e.slice(0, 300)}`); }
process.exit(results.some((r) => r.draws > CEILING.draws || r.tris > CEILING.tris) ? 1 : 0);
