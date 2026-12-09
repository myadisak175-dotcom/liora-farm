"""Builds the interactive houses page from the preview renderer (same shaders and materials), adding orbit
controls, view presets, a loader with real progress and phone-friendly sizing.
usage: python3 make_page.py OUT.html cdn|local   (build.sh writes out/page/index.html with its model, ground paints and tex/;
       cdn: three.js from jsDelivr, as the game; local: from /node_modules/three/)"""
import os
import sys
out, mode = sys.argv[1], sys.argv[2]
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'preview.html')).read().split('\n')
a = next(i for i, l in enumerate(src) if l.startswith('// ---------------------------------------------------------------- shaders'))
b = next(i for i, l in enumerate(src) if l.startswith('const box = new THREE.Box3().setFromObject(root);'))
core = '\n'.join(src[a:b])               # shaders, materials, refine/deform, load + merge, material pass
old = "const gltf = await new GLTFLoader().loadAsync(q.get('glb') || '../../assets/town/town.glb');"
assert old in core
core = core.replace(old, "const gltf = await gltfP; barEl.style.width = '90%'; setStatus('กำลังจัดฉาก…'); await tick();")
three = ('https://cdn.jsdelivr.net/npm/three@0.170.0/' if mode == 'cdn' else '/node_modules/three/')
HEAD = r'''<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>เมืองบ้านโครงไม้ Liora Farm</title>
<meta name="claude:search" content="An interactive 3D model of a small half-timbered town after Central European towns of about 1450-1700, made for a cozy farming game. Around an old core of hand-placed houses (a bakery with a fold-down shop counter, a store house with a cross gable and hoist, an L-shaped house with an oriel, a half-hipped cottage with a kitchen garden, an inn, and a back street of row houses) the rest of the town is laid out by rules: narrow deep lots at right angles to two parallel streets, gable-front houses with eaves-drip lanes between them, eaves-front houses in runs sharing stone fire walls that rise above the roofs, taller merchant houses with shops, signs, loading doors and hoists toward the middle, one-storey half-hipped cottages at the edges, gardens and wattle fences behind. Every house switches between three levels of detail with distance. Drag to orbit, pinch or scroll to zoom, and jump between preset views.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Mali:wght@500;600;700&display=swap" rel="stylesheet">
<style>
/* VOICE: cozy and light, a toy diorama from the game's village, nothing techy laid over it
   IDEA: a turntable model on a desk: the two houses on their lawn, turned in your hands
   PICTURE: the live 3D scene itself fills the screen; the UI floats on it as small rounded paper tags
   COLOUR and TYPE: the scene's own sky #cde6f2, ink #1f3344, roof orange #e07a35 marks the chosen view; Mali (rounded Thai)
   LAYOUT: title tag top-left, view chips along the bottom (a scrolling row on phones), loader in the middle */
:root{color-scheme:light dark;--sky:#cde6f2;--tag:light-dark(rgba(255,255,255,.88),rgba(16,30,42,.84));--ink:light-dark(#1f3344,#eaf3f8);--soft:light-dark(#4d6274,#a9bfcd);--acc:#e07a35;--line:light-dark(rgba(31,51,68,.14),rgba(234,243,248,.18))}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
html,body{height:100%}
body{margin:0;background:var(--sky);color:var(--ink);font:16px/1.5 Mali,"Noto Sans Thai",system-ui,sans-serif;overflow:hidden}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
</style>
</head>
<body>
<style>
#stage{position:fixed;inset:0;z-index:0}.tag,.load,.dock{z-index:2}#stage canvas{display:block;width:100%;height:100%;touch-action:none}
.tag{position:fixed;left:12px;top:12px;max-width:calc(100% - 24px);padding:9px 14px 8px;border-radius:14px;background:var(--tag);box-shadow:0 2px 10px rgba(20,40,60,.12)}
.tag h1{margin:0;font-size:19px;line-height:1.2;font-weight:700}
.tag p{margin:1px 0 0;font-size:13px;color:var(--soft)}
</style>
<header class="tag"><h1>บ้านโครงไม้ · Liora Farm</h1><p>อิงเมืองยุโรปกลาง ค.ศ. 1450–1700 · เมืองสร้างจากกฎ ผังแปลงลึก บ้านแถว ผนังกันไฟ · สร้างด้วย Sculta</p></header>
<div id="stage"></div>
<style>
.load{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(300px,calc(100% - 48px));padding:16px 18px 14px;border-radius:16px;background:var(--tag);box-shadow:0 4px 18px rgba(20,40,60,.16);text-align:center}
.load b{display:block;font-size:17px;font-weight:600}
.track{height:8px;margin:12px 0 8px;border-radius:8px;background:var(--line);overflow:hidden}
.fill{height:100%;width:2%;border-radius:8px;background:var(--acc);transition:width .2s}
.load small{font-size:13px;color:var(--soft)}
.load[hidden]{display:none}
</style>
<div class="load" id="load" role="status" aria-live="polite"><b id="loadT">กำลังโหลดหมู่บ้าน…</b><div class="track"><div class="fill" id="bar"></div></div><small id="status">เริ่มโหลด</small></div>
<style>
.dock{position:fixed;left:0;right:0;bottom:0;padding:0 10px 12px;display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none}
.hint{font-size:13px;line-height:1.3;color:var(--ink);background:var(--tag);padding:5px 12px;border-radius:999px;text-align:center}
.hint[hidden]{display:none}
.views{display:flex;gap:8px;max-width:100%;overflow-x:auto;padding:4px;scrollbar-width:none;pointer-events:auto;scroll-snap-type:x proximity}
.views::-webkit-scrollbar{display:none}
.views button{flex:none;scroll-snap-align:center;min-height:44px;padding:0 16px;border:1px solid var(--line);border-radius:999px;background:var(--tag);color:var(--ink);font:600 15px/1 Mali,system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(20,40,60,.10)}
.views button[aria-pressed=true]{background:var(--acc);border-color:var(--acc);color:#fff}
.views button:focus-visible{outline:3px solid var(--acc);outline-offset:2px}
.views button:disabled{opacity:.55;cursor:default}
</style>
<nav class="dock" aria-label="มุมมอง"><div class="hint" id="hint">ลากเพื่อหมุน · บีบเพื่อซูม · สองนิ้วเพื่อเลื่อน</div>
<div class="views" id="views"><button data-v="town" disabled>ภาพรวม</button><button data-v="house-a" disabled>ร้านขนมปัง</button><button data-v="house-b" disabled>โกดังมีรอก</button><button data-v="house-c" disabled>บ้านมุขยื่น</button><button data-v="house-d" disabled>กระท่อม</button><button data-v="house-e" disabled>โรงเตี๊ยม</button><button data-v="row" disabled>ถนนบ้านแถว</button><button data-v="firewall" disabled>ผนังกันไฟ</button><button data-v="merchant" disabled>บ้านพ่อค้า 3 ชั้น</button><button data-v="street2" disabled>ในตรอกบ้านแถว</button><button data-v="west" disabled>ถนนหลวงฝั่งตะวันตก</button><button data-v="aerial" disabled>มองจากฟ้า</button><button data-v="apex" disabled>ยอดหลังคา</button><button data-v="street" disabled>ระดับถนน</button></div></nav>
<script type="importmap">
{"imports":{"three":"THREE_URLbuild/three.module.js","three/addons/":"THREE_URLexamples/jsm/"}}
</script>
<script type="module">
// The same renderer as the preview images (sun shadows, painted plaster and timber, tile rows with depth),
// with orbit controls and view presets. The model and textures are this page's own files.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { toCreasedNormals, mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';

const $ = id => document.getElementById(id);
const statusEl = $('status'), barEl = $('bar'), stage = $('stage');
const setStatus = s => { statusEl.textContent = s; };
const tick = () => new Promise(r => setTimeout(r, 30));
try {
const q = new URLSearchParams();
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setSize(stage.clientWidth, stage.clientHeight);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;               // the sun never moves: draw the shadows once
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#cde6f2');
const camera = new THREE.PerspectiveCamera(30, stage.clientWidth / stage.clientHeight, 0.3, 500);   // near 0.3: depth precision for phones
const LIGHT = new THREE.Vector3(-0.4, 0.9, 0.5).normalize();
const sun = new THREE.DirectionalLight(0xffffff, 1);
sun.position.copy(LIGHT).multiplyScalar(80);
sun.castShadow = true;
const SM = renderer.capabilities.maxTextureSize >= 8192 ? 4096 : 2048;
sun.shadow.mapSize.set(SM, SM);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 30, bottom: -30, near: 1, far: 200 });
sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.012; sun.shadow.radius = 2;
scene.add(sun); scene.add(sun.target);

// ---------------------------------------------------------------- model + textures, loaded side by side with progress
let glbLoaded = 0, glbTotal = 0, texDone = 0, CFG = {};
const TEX_TOTAL = 30;
function show() {
  barEl.style.width = (2 + 48 * (glbTotal ? glbLoaded / glbTotal : 0) + 38 * texDone / TEX_TOTAL).toFixed(1) + '%';
  setStatus('โมเดล ' + (glbLoaded / 1048576).toFixed(1) + (glbTotal ? ' / ' + (glbTotal / 1048576).toFixed(1) : '') + ' MB · ลวดลาย ' + texDone + '/' + TEX_TOTAL);
}
// the model ships as JSON (its .glb bytes in base64): read it with progress, then parse the bytes in place
async function loadModel(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('โหลดโมเดลไม่ได้ (' + res.status + ')');
  let text;
  if (res.body) {
    const total = +res.headers.get('content-length') || 0, reader = res.body.getReader(), chunks = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); glbLoaded += value.length; glbTotal = Math.max(total, glbLoaded); show();
    }
    text = await new Blob(chunks).text();
  } else text = await res.text();
  const doc = JSON.parse(text);
  CFG = doc.config || {};          // footprints and tile settings of the generated houses
  const bin = atob(doc.data), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Promise((ok, fail) => new GLTFLoader().parse(bytes.buffer, '', ok, fail));
}
const gltfP = loadModel('facade_houses.json');
const tl = new THREE.TextureLoader();
async function tex(name) {
  const res = await fetch(name);
  if (!res.ok) throw new Error('โหลด ' + name + ' ไม่ได้ (' + res.status + ')');
  const t = await tl.loadAsync(URL.createObjectURL(await res.blob()));
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8;
  texDone++; show();
  return t;
}
const TILES = {}, WT = {}, jobs = [];
for (const n of ['wooden_roof_tiles_05', 'roof_tiles_09', 'roof_tiles_07']) {
  TILES[n] = {};
  for (const m of ['col', 'nor', 'ao', 'h', 'r']) jobs.push(tex('tex/' + n + '_' + m + '.webp').then(t => { TILES[n][m] = t; }));
}
// FreeStylized wall set (royalty-free): plaster wash, wood grain, cobblestone
for (const [k, n, maps] of [['plaster', 'plaster_wall_02', ['col', 'nor', 'r']], ['wood', 'wood_01', ['col', 'nor', 'ao', 'h', 'r']],
                            ['cobble', 'cobblestone_01', ['col', 'nor', 'ao', 'h', 'r']]]) {
  WT[k] = {};
  for (const m of maps) jobs.push(tex('tex/' + n + '_' + m + '.webp').then(t => { WT[k][m] = t; }));
}
let LAWN, PATH;
jobs.push(tex('cave-lawn-paint.webp').then(t => { LAWN = t; }), tex('path-paint.webp').then(t => { PATH = t; }));
await Promise.all(jobs);

'''.replace('THREE_URL', three)
TAIL = r'''
// ---------------------------------------------------------------- sun shadows sized to the scene, drawn once
const box = new THREE.Box3().setFromObject(root);
const sphere = box.getBoundingSphere(new THREE.Sphere());
const R = Math.min(sphere.radius, 60);
Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 200 });
sun.shadow.camera.updateProjectionMatrix();
sun.target.position.copy(sphere.center); sun.position.copy(sphere.center).addScaledVector(LIGHT, 80);
renderer.shadowMap.needsUpdate = true;

// ---------------------------------------------------------------- orbit + view presets (#town, #house-a..e, #row, #firewall, #merchant, #street2, #apex, #street)
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = 1.2; controls.maxDistance = 150; controls.maxPolarAngle = Math.PI * 0.6;
controls.zoomToCursor = true;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const VIEWS = {
  town: { t: sphere.center.clone().add(V3(0, -1, 0)), d: V3(-0.55, 0.62, 0.85), r: () => sphere.radius * (camera.aspect < 0.9 ? 0.42 : 0.5) },
  aerial: { t: V3(0, 0, 1), d: V3(0.04, 1, 0.42), r: () => sphere.radius * (camera.aspect < 0.9 ? 0.4 : 0.55) },
  west: { t: V3(-25, 5, 7.6), p: V3(-46.5, 1.7, 9.4) },
  'house-a': { t: V3(-12, 5.0, 2.5), d: V3(-0.35, 1.05, 0.95), r: 7.8 },
  'house-b': { t: V3(5, 6.0, 0), d: V3(0.3, 1.1, 0.95), r: 8.2 },
  'house-c': { t: V3(22, 6.6, 0), d: V3(0.45, 1.05, 0.9), r: 9.8 },
  'house-d': { t: V3(-7.5, 2.5, 15.5), d: V3(-0.55, 1.25, -0.45), r: 7.0 },
  'house-e': { t: V3(16.5, 5.0, 18.5), d: V3(0.6, 1.25, -0.6), r: 10.5 },
  apex: { t: V3(7.95, 11.45, 0), d: V3(0.55, 0.3, 1), r: 0.95 },
  street: { t: V3(0, 4.0, 2), p: V3(-21, 1.7, 9.4) },
  row: { t: V3(4, 5.5, -19), p: V3(-24, 12, -8.5) },
  firewall: { t: V3(3.2, 7.6, -15.3), p: V3(-1.4, 7.4, -5.9) },
  merchant: { t: V3(-16, 8.5, -15), d: V3(-0.3, 0.22, 1), r: 9.5 },
  street2: { t: V3(9, 5.2, -16.5), p: V3(-9, 1.7, -12.4) },
};
const fit = r => { const v = THREE.MathUtils.degToRad(camera.fov / 2), h = Math.atan(Math.tan(v) * camera.aspect); return r / Math.sin(Math.min(v, h)); };
const spot = v => v.p ? v.p.clone() : v.t.clone().addScaledVector(v.d.clone().normalize(), fit(typeof v.r === 'function' ? v.r() : v.r));
let dirty = true, tween = null, ready = false, lastSig = '';
const lodSig = () => { let s = ''; for (const { lod } of LODS.values()) s += lod.getCurrentLevel(); return s; };
const buttons = [...document.querySelectorAll('#views button')];
const mark = name => { for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.v === name)); };
function go(name, instant) {
  const v = VIEWS[name]; if (!v) return;
  mark(name);
  const t1 = v.t.clone(), p1 = spot(v);
  if (instant || reduce) { tween = null; controls.target.copy(t1); camera.position.copy(p1); controls.update(); dirty = true; return; }
  tween = { t0: controls.target.clone(), p0: camera.position.clone(), t1, p1, s: performance.now() };
}
const hint = $('hint');
if (!matchMedia('(pointer: coarse)').matches) hint.textContent = 'ลากเพื่อหมุน · ล้อเมาส์เพื่อซูม · คลิกขวาลากเพื่อเลื่อน';
controls.addEventListener('start', () => { tween = null; mark(null); hint.hidden = true; });
controls.addEventListener('change', () => { dirty = true; });
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h); camera.aspect = w / h; camera.fov = w / h < 0.9 ? 42 : 30; camera.updateProjectionMatrix(); dirty = true;
  if (ready) { renderer.render(scene, camera); dirty = false; }   // setSize clears the canvas: draw again now, not a frame later (no blank flash)
}
const sizer = new ResizeObserver(resize); sizer.observe(stage);
resize();
const fromHash = () => { const n = decodeURIComponent(location.hash.slice(1)); return VIEWS[n] ? n : null; };
go(fromHash() || 'town', true);
for (const b of buttons) {
  b.disabled = false;
  b.addEventListener('click', () => { if (fromHash() === b.dataset.v) go(b.dataset.v); else location.hash = b.dataset.v; });
}
addEventListener('hashchange', () => { const n = fromHash(); if (n) go(n); });

barEl.style.width = '96%'; setStatus('กำลังเตรียมแสงและเงา…'); await tick();
try { await renderer.compileAsync(scene, camera); } catch (e) { /* older browsers compile on first draw */ }
function frame(now) {
  requestAnimationFrame(frame);
  if (tween) {
    const k = Math.min(1, (now - tween.s) / 900), e = k < 0.5 ? 4 * k * k * k : 1 - ((2 - 2 * k) ** 3) / 2;
    controls.target.lerpVectors(tween.t0, tween.t1, e); camera.position.lerpVectors(tween.p0, tween.p1, e);
    if (k >= 1) tween = null;
    dirty = true;
  }
  if (controls.update()) dirty = true;
  if (camera.position.y < 0.45) { camera.position.y = 0.45; dirty = true; }
  if (dirty) {
    renderer.render(scene, camera); dirty = false;
    const sig = lodSig();
    if (sig !== lastSig) { lastSig = sig; renderer.shadowMap.needsUpdate = true; dirty = true; }
  }
}
renderer.render(scene, camera);
lastSig = lodSig(); renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera);
ready = true;
$('load').hidden = true;
requestAnimationFrame(frame);
window.__ready = { tris: Math.round(drawn) };
} catch (e) {
  console.error(e);
  $('loadT').textContent = 'เปิดฉากไม่สำเร็จ';
  setStatus(String((e && e.message) || e));
}
</script>
</body>
</html>
'''
open(out, 'w').write(HEAD + core + TAIL)
print('wrote', out, len(HEAD + core + TAIL), 'bytes')
