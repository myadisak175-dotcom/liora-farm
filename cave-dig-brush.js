// cave-dig-brush.js  —  🌊 ขุดน้ำ and 🖌 ทาทาง: the room of the caves she is in dug and painted by hand, as the world above's
// ways are painted (path-brush.js), on a phone or with a mouse. Water dug since 30 Nov 2026 (the user, of the tool before it,
// which drew a room's water on its map and sent it to be baked: "เครื่องมือใช้งานยากอะ ทำให้มันคล้ายๆ เครื่องมือเหมือนโลกข้างบนได้ไหม
// เห็นผลตอนนั้นเลย เล่นไปด้วยแก้ไปด้วยพร้อมๆ กัน"; asked, she chose four brushes, "ใส่มาเลยตามเห็นสมควร", what everyone gets
// EXACTLY what she sees while digging, and the old tool taken out). The ground painted the same day (the user: "ต่อไปก็
// เครื่องมือสำหรับทาทางค่ะ แนวๆ โลกข้างบน"; asked, she chose every brush offered and "ตามเห็นสมควร", a button of its own
// beside 🌊 ขุดน้ำ opening this same editor, the two switched inside it, and grass growing for real where she paints it).
//
// One job: the brush. What a stroke does to a room is cave-dig.js' (its rule: cave-dig-field.js); this file only takes her
// strokes and hands them to it. It shows at once: the room is dug or painted as her finger lifts, and she walks, wades and
// swims in it.
//
//   the camera     looks down at the room from above (its roof is not drawn from outside it: the rock is drawn only from
//                  the room's side): two fingers move it, come nearer or go back, and twist it round (the wheel zooms)
//   one finger     digs (or paints) along where it goes, from where it touches down to where it lifts
//   🌊 ขุดน้ำ | 🖌 ทาทาง   which the brushes under them are (the page's two buttons open the editor at either)
//   🌊 ขุดน้ำ
//   〰 ลำธาร       water running the way she drew it, down from where it starts (never uphill: where the ground rises it is
//                  dug deeper), into whatever water it reaches
//   💧 แอ่งน้ำ     water standing level, any shape she draws: as high as the water it touches, else a little under its rim
//   🌱 ถมดิน       ground brought back: a water dug before (the room's own too) filled in, grass ground over it
//   🪨 หิน          stones laid along where she drags (one where she taps), in the water or on its banks; she climbs them
//   🖌 ทาทาง       what lies on the floor, laid over what the room was baked with (a brush for a kind of ground the room has
//                  not is not shown: what the bake laid there is all a room's floor can show)
//   🟫 ทางเดิน     a way: the room's paving, as wide as the world above's and ragged at its edge as the bake lays one, the
//                  grass that grew there left in clumps in it
//   🌿 หญ้า        the room's ground that grows grass (its lawn, its turf): tufts come up on it at once, as thick and as tall
//                  as the room's own (where none grew before)
//   🍀 มอส  🏖 ทราย  🟤 ดิน   a patch of that kind
//   🧽 ลบ          the room's own ground as it was baked, back (what was painted taken away; a water dug stays: 🌱 ถมดิน)
//   เล็ก / กลาง / ใหญ่   how wide (cave-dig-field.js' DIG.sizes)
//   🚶 ขุดตามเท้า / ทาตามเท้า   the editor steps aside and she plays on: what she has in hand is dug behind her feet as she
//                  walks (LAG m behind: she is not dropped into it at every step; painted right to her feet), dug again every
//                  AGAIN m more of it (as the world above's). ⏹ หยุด ends it. Walked into another room, what is behind her is
//                  that room's and a new stroke begins in the next
//   ↶ ย้อน         back one stroke, dug or painted (a drag of stones is one); what Claude has put into a room for good is
//                  not undone here
//   ⋯              the strokes as text, to send to Claude (📋 คัดลอกส่งให้ Claude: the room's "dig", dug and painted, to go
//                  into its description, tools/cave-rooms/NAME.json, as it is), or pasted back in; or this phone's taken away
//   Every stroke is kept in this phone at once (cave-dig.js' keepDig): nothing to save. The room's map shows what is dug and
//   painted (the page draws it again as the editor closes).
//
//   const brush = createCaveDigBrush({ world, camera, player, onChange })     world: cave-world.js'; onChange(name): a
//                                     room's strokes changed (the page draws its map again)
//   brush.open(mode); brush.close(); brush.walk(mode)   mode 'dig' | 'paint' (left out: as it was); brush.active: the editor
//                                     is up (its camera); brush.walking; brush.mode; brush.kind (the brush in hand, of either)
//   each frame, after the player has set the camera and before the world is drawn: brush.apply()

import * as THREE from 'three';
import { DIG, PAINT_WAY, caveDigOf, okOp } from './cave-dig.js';

const MODES = [['dig', '🌊 ขุดน้ำ'], ['paint', '🖌 ทาทาง']];
const KINDS = [['stream', '〰 ลำธาร'], ['pool', '💧 แอ่งน้ำ'], ['fill', '🌱 ถมดิน'], ['stone', '🪨 หิน']];
// what a paint stroke lays ("on", cave-dig-field.js): a kind of ground by its name ('grow': the room's growing one), 'base'
// the room's own as baked
const PAINTS = [['paving', '🟫 ทางเดิน'], ['grow', '🌿 หญ้า'], ['moss', '🍀 มอส'], ['sand', '🏖 ทราย'], ['earth', '🟤 ดิน'], ['base', '🧽 ลบ']];
const SIZES = ['เล็ก', 'กลาง', 'ใหญ่'];
const DONE = {
  stream: 'ขุดลำธารแล้ว', pool: 'ขุดแอ่งน้ำแล้ว', fill: 'ถมดินแล้ว', stone: 'วางหินแล้ว',
  paving: 'ทาทางเดินแล้ว', grow: 'ทาหญ้าแล้ว', moss: 'ทามอสแล้ว', sand: 'ทาทรายแล้ว', earth: 'ทาดินแล้ว', base: 'ลบกลับเป็นพื้นเดิมแล้ว',
};
const WALKING = {
  stream: '🚶 เดินไปตรงไหน ลำธารก็ไหลตามหลังไป', pool: '🚶 เดินไปตรงไหน แอ่งน้ำก็ขุดตามไป', fill: '🚶 เดินไปตรงไหน ดินก็ถมตามไป', stone: '🚶 เดินไปตรงไหน หินก็วางตามไป',
  paving: '🚶 เดินไปตรงไหน ทางเดินก็ทาตามไป', grow: '🚶 เดินไปตรงไหน หญ้าก็ขึ้นตามไป', moss: '🚶 เดินไปตรงไหน มอสก็ขึ้นตามไป',
  sand: '🚶 เดินไปตรงไหน ทรายก็ทาตามไป', earth: '🚶 เดินไปตรงไหน ดินก็ทาตามไป', base: '🚶 เดินไปตรงไหน ก็ลบกลับเป็นพื้นเดิม',
};
const INK = {
  stream: 'rgba(84,196,236,0.62)', pool: 'rgba(52,140,214,0.6)', fill: 'rgba(120,196,84,0.62)', stone: 'rgba(170,176,166,0.85)',
  paving: 'rgba(226,208,170,0.72)', grow: 'rgba(120,196,84,0.62)', moss: 'rgba(84,150,72,0.66)', sand: 'rgba(238,220,164,0.72)',
  earth: 'rgba(184,141,88,0.68)', base: 'rgba(255,255,255,0.42)',
};
const STEP = 0.5;          // m between a stroke's points
const LAG = 1.2;           // m: walking, a dug stroke is dug this far behind her feet (a painted one right to them)
const AGAIN = 2.0;         // m: walking, the stroke so far dug (painted) again every this much more of it
const FOG = 0.3;           // the rooms' far dark, while the editor looks down from above: this much of it (put back as it closes)
const CSS = `
#digBrush { position:fixed; inset:0; z-index:60; touch-action:none; user-select:none; -webkit-user-select:none; font:600 13px system-ui, sans-serif; color:#10304a; pointer-events:none; }
#digBrush canvas { position:absolute; inset:0; width:100%; height:100%; pointer-events:auto; touch-action:none; }
#digBrush .bar, #digWalkBar { position:absolute; left:0; right:0; display:flex; flex-direction:column; gap:6px; padding:8px max(8px, env(safe-area-inset-right)) 8px max(8px, env(safe-area-inset-left)); pointer-events:none; }
#digBrush .head { top:env(safe-area-inset-top); }
#digBrush .foot { bottom:env(safe-area-inset-bottom); align-items:center; }
#digBrush .row, #digWalkBar .row { display:flex; flex-wrap:wrap; gap:6px; align-items:center; justify-content:center; }
#digBrush .grow { flex:1; }
#digBrush button, #digWalkBar button { pointer-events:auto; border:1px solid #ffffffaa; border-radius:999px; padding:9px 12px; background:#ffffffee; color:#10304a; font:600 13px system-ui, sans-serif; touch-action:manipulation; box-shadow:0 1px 4px #0003; }
#digBrush button.on, #digWalkBar button.on { background:#1f7fc0; color:#fff; }
#digBrush button.go, #digWalkBar button.go { background:#18a058; color:#fff; }
#digBrush button.warn { background:#fff0f0; color:#b3261e; }
#digBrush .row.modes { flex-wrap:nowrap; align-self:center; gap:2px; padding:3px; border-radius:999px; background:#dfe8ee; }
#digBrush .row.modes button { border-color:transparent; background:transparent; box-shadow:none; padding:8px 16px; }
#digBrush .row.modes button.on { background:#10304a; color:#fff; }
#digBrush .hint, #digWalkBar .hint { align-self:center; max-width:94%; padding:6px 12px; border-radius:12px; background:#0c2433cc; color:#fff; font:500 13px system-ui, sans-serif; text-align:center; }
#digBrush .panel { pointer-events:auto; width:min(100%, 460px); padding:10px 12px; border-radius:16px; background:#fffffff0; box-shadow:0 4px 18px #0004; display:flex; flex-direction:column; gap:8px; }
#digBrush .sheet { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); width:min(92%, 380px); max-height:80%; overflow:auto; padding:14px; border-radius:16px; background:#fffffffa; box-shadow:0 8px 30px #0006; display:flex; flex-wrap:wrap; gap:8px; justify-content:center; pointer-events:auto; }
#digBrush .sheet p { width:100%; margin:0 0 4px; text-align:center; font-weight:500; }
#digBrush .sheet textarea { width:100%; height:120px; font:12px monospace; }
#digWalkBar { position:fixed; top:auto; bottom:calc(112px + env(safe-area-inset-bottom)); z-index:61; align-items:center; }
@media (max-height: 520px) { #digWalkBar { bottom:calc(96px + env(safe-area-inset-bottom)); } #digWalkBar button { padding:6px 10px; } #digBrush .panel { padding:8px 10px; gap:6px; } #digBrush .panel button { padding:7px 11px; } }
body.digPainting > :not(#digBrush):not(canvas):not(script):not(style) { visibility:hidden !important; }
`;

export function createCaveDigBrush({ world, camera, player, onChange = () => {} }) {
  if (!document.getElementById('digBrushCss')) { const st = document.createElement('style'); st.id = 'digBrushCss'; st.textContent = CSS; document.head.append(st); }
  const here = () => caveDigOf(world.room);
  let mode = 'dig', kind = 'stream', paintKind = PAINT_WAY, size = 1, active = false, walking = false, sheet = null;
  const cur = () => (mode === 'paint' ? paintKind : kind);                 // (the brush in hand)
  // the paint brushes this room has: a kind of ground the bake laid in it (its growing one only where it grows grass), and 🧽
  const paints = () => {
    const room = world.room, kinds = (room && room.floorMap && room.floorMap.kinds) || [], has = (name) => kinds.some((k) => k.name === name);
    return PAINTS.filter(([k]) => k === 'base' || (k === 'grow' ? kinds.some((x) => x.grows) && !!room.grass : has(k)));
  };
  const fitPaint = () => { const P = paints(); if (!P.some(([k]) => k === paintKind)) paintKind = P[0][0]; };

  // ---- a room's strokes changed: dug into it again from the room as baked, her level read off it again, kept in this phone
  const dug = (R, name, extra = null) => {
    R.apply(extra);
    const box = R.dig.stats.changed;
    if (box) world.relevel(name, box);
  };
  const keep = (R) => { try { R.keep(); return true; } catch { say('เก็บในเครื่องนี้ไม่ได้ (เบราว์เซอร์ไม่ให้เก็บข้อมูล)'); return false; } };
  const add = (R, name, ops) => {
    R.mine.push(...ops);
    dug(R, name);
    keep(R);
    onChange(name);
  };
  const undo = () => {
    const R = here(), name = world.name;
    if (!R.mine.length) return say(R.baked.length ? 'ที่เหลือใส่ไว้ถาวรแล้ว ย้อนจากตรงนี้ไม่ได้ (ใช้ 🌱 ถมดิน หรือ 🧽 ลบ ทับได้)' : 'ไม่มีอะไรให้ย้อนแล้ว');
    const last = R.mine.pop();
    if (last.g) while (R.mine.length && R.mine[R.mine.length - 1].g === last.g) R.mine.pop();      // (a drag of stones: all of it)
    dug(R, name); keep(R); onChange(name);
    say('ย้อนแล้ว');
  };

  // ---- the camera: it looks down at a point of a floor from above (tilted a little, so the ground still reads)
  const cam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 1.12, dist: 18 };
  const D = new THREE.Vector3(), Rt = new THREE.Vector3(), Fw = new THREE.Vector3();
  const place = () => {
    cam.dist = Math.min(70, Math.max(4, cam.dist));
    const cp = Math.cos(cam.pitch);
    D.set(Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), Math.cos(cam.yaw) * cp);
    camera.up.set(0, 1, 0);
    camera.position.set(cam.x, cam.y, cam.z).addScaledVector(D, cam.dist);
    camera.lookAt(cam.x, cam.y, cam.z);
    camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  };
  const lookAtHer = () => {
    const p = player.position, c = camera.position;
    cam.x = p.x; cam.z = p.z; cam.y = p.y;
    cam.yaw = Math.atan2(c.x - p.x, c.z - p.z);
  };
  // the rooms' far dark thinned while it looks down from above (a uniform: nothing made again), put back as it closes
  const fogs = new Map();
  const thin = (on) => {
    if (on) world.group.traverse((o) => { for (const m of [].concat(o.material || [])) { const u = m && m.uniforms && m.uniforms.uFogD; if (u && !fogs.has(u)) { fogs.set(u, u.value); u.value *= FOG; } } });
    else { for (const [u, v] of fogs) u.value = v; fogs.clear(); }
  };

  // ---- the page
  const root = document.createElement('div'); root.id = 'digBrush';
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  const head = document.createElement('div'); head.className = 'bar head';
  const foot = document.createElement('div'); foot.className = 'bar foot';
  const hint = document.createElement('div'); hint.className = 'hint';
  root.append(cv, head, foot);
  const walkBar = document.createElement('div'); walkBar.id = 'digWalkBar';
  const walkHint = document.createElement('div'); walkHint.className = 'hint';
  const row = (kids, cls = '') => { const r = document.createElement('div'); r.className = cls ? 'row ' + cls : 'row'; r.append(...kids); return r; };
  const btn = (label, fn, cls = '') => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (cls) b.className = cls;
    b.onpointerdown = (e) => e.stopPropagation(); b.onclick = (e) => { e.stopPropagation(); fn(); };
    return b;
  };
  const stop = (el) => { for (const t of ['pointerdown', 'pointermove', 'pointerup', 'wheel']) el.addEventListener(t, (e) => e.stopPropagation()); return el; };
  const closeSheet = () => { if (sheet) { sheet.remove(); sheet = null; } };
  const openSheet = (title, kids) => {
    closeSheet();
    sheet = stop(document.createElement('div')); sheet.className = 'sheet';
    const p = document.createElement('p'); p.textContent = title;
    sheet.append(p, ...kids, btn('ปิด', closeSheet));
    root.append(sheet);
  };
  let W = 1, Hh = 1;
  const fit = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = root.clientWidth || innerWidth; Hh = root.clientHeight || innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  // ---- where a finger touches a floor: along the line of sight, through the room's air, to where it meets one
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const onFloor = (sx, sy) => {
    ndc.set(sx / W * 2 - 1, -(sy / Hh) * 2 + 1); ray.setFromCamera(ndc, camera);
    const p = here().dig.pick(ray.ray.origin, ray.ray.direction);
    return p ? [p.x, p.y, p.z] : null;
  };

  // ---- fingers: one digs (paints), two move / zoom / twist the view
  const fingers = new Map();
  let stroke = null, pinch = null;
  const local = (e) => { const r = root.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const two = () => { const [a, b] = [...fingers.values()]; return { mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]), ang: Math.atan2(b[1] - a[1], b[0] - a[0]) }; };
  const grow = (pts, w) => {
    if (!w || !here().dig.inPart(w[0], w[2])) return;
    const l = pts[pts.length - 1];
    if (!l || Math.hypot(w[0] - l[0], w[2] - l[2]) >= STEP) pts.push(w);
  };
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    const [x, y] = local(e);
    fingers.set(e.pointerId, [x, y]);
    if (fingers.size === 2) { stroke = null; const t = two(); pinch = { ...t, dist: cam.dist, x: cam.x, z: cam.z, yaw: cam.yaw }; return; }
    if (fingers.size === 1) { stroke = { pts: [] }; grow(stroke.pts, onFloor(x, y)); }
  });
  cv.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    const [x, y] = local(e);
    fingers.set(e.pointerId, [x, y]);
    if (pinch && fingers.size >= 2) {
      const t = two();
      cam.dist = pinch.dist * pinch.d / Math.max(20, t.d);
      cam.yaw = pinch.yaw - (t.ang - pinch.ang);
      const k = cam.dist * 2 * Math.tan(camera.fov * Math.PI / 360) / Hh;        // metres per pixel at the point looked at
      Rt.set(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)); Fw.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
      const dx = t.mx - pinch.mx, dy = t.my - pinch.my;
      cam.x = pinch.x - Rt.x * dx * k + Fw.x * dy * k * 1.2; cam.z = pinch.z - Rt.z * dx * k + Fw.z * dy * k * 1.2;
      const f = here().dig.floorNear(cam.x, cam.z, cam.y, 3);                  // (its floor there: on the same storey)
      if (f === f) cam.y = f;
      return;
    }
    if (stroke) grow(stroke.pts, onFloor(x, y));
  });
  const up = (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.delete(e.pointerId);
    if (fingers.size < 2) pinch = null;
    if (fingers.size === 0 && stroke) { const pts = stroke.pts; stroke = null; finish(pts); }
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { cam.dist *= 1 + e.deltaY * 0.0012; }, { passive: true });

  // ---- a stroke made: stones every so far along it (one where she taps), any other thing one stroke
  const gap = () => 2 * DIG.sizes.stone[size] * DIG.STONE.wide + 0.5;
  const needsWater = () => mode === 'dig' && (kind === 'stream' || kind === 'pool');
  const stonesAlong = (R, pts) => {             // (pts: [x, y, z] where her finger went; one drag of stones undone as one)
    const ops = [], group = 'g' + Date.now().toString(36);
    let left = 0;
    for (let i = 0; i < pts.length; i++) {
      if (i) left -= Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]);
      if (left > 0) continue;
      const op = R.dig.makeOp('stone', size, [[pts[i][0], pts[i][2]]], pts[i][1]);
      if (op) { op.g = group; ops.push(op); left = gap(); }
    }
    return ops;
  };
  const finish = (pts) => {
    const paint = mode === 'paint';
    if (!pts.length) return say(paint ? 'ตรงนี้ทาไม่ได้ (ลากบนพื้นของห้องนี้)' : 'ตรงนี้ขุดไม่ได้ (ลากบนพื้นของห้องนี้)');
    const R = here(), name = world.name;
    if (needsWater() && !R.dig.canWater) return say('ห้องนี้ยังไม่มีน้ำให้ขุด');
    let ops = [];
    const line = pts.map((p) => [p[0], p[2]]);
    if (paint) { fitPaint(); const op = R.dig.makeOp('paint', size, line, pts[0][1], null, paintKind); if (op) ops = [op]; }
    else if (kind === 'stone') ops = stonesAlong(R, pts);
    else { const op = R.dig.makeOp(kind, size, line, pts[0][1]); if (op) ops = [op]; }
    if (!ops.length) return say(paint ? 'ตรงนี้ทาไม่ได้' : 'ตรงนี้ขุดไม่ได้');
    add(R, name, ops);
    say(DONE[cur()] + ' (เก็บในเครื่องนี้แล้ว)');
    panel();
  };

  // ---- 🚶 dug (painted) behind her as she walks: the editor steps aside, a small bar stays
  let walk = null;
  const begin = () => {
    if (mode === 'paint') fitPaint();
    const R = here(), p = player.position;
    walk = { R, name: world.name, mode, pts: [[p.x, p.z]], y: p.y, was: R.dig.snapshot(), done: 0, stones: [], group: 'g' + Date.now().toString(36), run: 0 };
  };
  const behind = () => {                         // the trail so far, less the last LAG m of it when it is dug (and how long that is)
    const P = walk.pts, lag = walk.mode === 'paint' ? 0 : LAG;
    let cut = P.length;
    if (lag > 0) {
      let len = 0;
      cut = 0;
      for (let i = P.length - 1; i > 0; i--) { len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (len >= lag) { cut = i; break; } }
    }
    let run = 0;
    for (let i = 1; i < cut; i++) run += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    return { pts: P.slice(0, cut), run };
  };
  const walkOps = (pts) => {
    if (walk.mode === 'dig' && kind === 'stone') return walk.stones;
    if (!pts.length) return [];
    const op = walk.mode === 'paint' ? walk.R.dig.makeOp('paint', size, pts, walk.y, walk.was, paintKind) : walk.R.dig.makeOp(kind, size, pts, walk.y, walk.was);
    return op ? [op] : [];
  };
  const followFeet = () => {
    if (!walk) return;
    if (world.name !== walk.name) { end(); begin(); walkUI(); return; }      // (into another room: what is behind her is that room's)
    const p = player.position, P = walk.pts, l = P[P.length - 1];
    if (!walk.R.dig.inPart(p.x, p.z) || Math.hypot(p.x - l[0], p.z - l[1]) < STEP) return;
    P.push([p.x, p.z]);
    const B = behind();
    if (walk.mode === 'dig' && kind === 'stone') {            // (a stone each so far: laid where she was LAG m ago, kept as it was laid)
      if (!B.pts.length || B.run - walk.run < (walk.stones.length ? gap() : 0)) return;
      const at = B.pts[B.pts.length - 1], op = walk.R.dig.makeOp('stone', size, [at], player.position.y, walk.was);
      walk.run = B.run;
      if (!op) return;
      op.g = walk.group; walk.stones.push(op);
      dug(walk.R, walk.name, walk.stones);
      return;
    }
    if (B.pts.length < 2 || B.run - walk.done < AGAIN) return;
    walk.done = B.run;
    dug(walk.R, walk.name, walkOps(B.pts));
  };
  const end = () => {                            // the whole trail, to her feet, kept
    if (!walk) return;
    const ops = walkOps(walk.pts);
    if (ops.length) { add(walk.R, walk.name, ops); }
    else dug(walk.R, walk.name);
    walk = null;
  };
  const startWalk = () => {
    if (needsWater() && !here().dig.canWater) return say('ห้องนี้ยังไม่มีน้ำให้ขุด');
    walking = true; begin();
    closeSheet(); root.remove(); document.body.classList.remove('digPainting'); thin(false);
    document.body.append(walkBar); walkUI();
  };
  const stopWalk = () => {
    if (!walking) return;
    walking = false;
    end();
    walkBar.remove();
    if (active) { document.body.append(root); document.body.classList.add('digPainting'); thin(true); lookAtHer(); fit(); panel(); }
  };
  const walkUI = () => {
    walkHint.textContent = WALKING[cur()];
    walkBar.replaceChildren(walkHint, row([
      ...kindButtons(),
      ...sizeButtons(),
      btn('⏹ หยุด', stopWalk, 'go'),
    ]));
    stop(walkBar);
  };
  const choose = (k) => { if (PAINTS.some(([n]) => n === k)) { mode = 'paint'; paintKind = k; } else { mode = 'dig'; kind = k; } };
  const setKind = (k) => { if (walking) { end(); choose(k); begin(); walkUI(); } else { choose(k); if (active) panel(); } };
  const setMode = (m) => {
    if (m !== 'dig' && m !== 'paint') return;
    if (walking) { end(); mode = m; begin(); walkUI(); return; }
    mode = m; said = '';
    if (active) panel();
  };
  const setSize = (i) => { if (walking) { end(); size = i; begin(); walkUI(); } else { size = i; if (active) panel(); } };

  // ---- words
  let sayTimer = 0, said = '';
  const say = (text) => { said = text; clearTimeout(sayTimer); sayTimer = setTimeout(() => { said = ''; showHint(); }, 3200); showHint(); if (walking) walkHint.textContent = text || WALKING[cur()]; };
  const showHint = () => {
    hint.textContent = said || (mode === 'paint' ? 'นิ้วเดียวลากเพื่อทา · สองนิ้วเลื่อน ซูม และบิดเพื่อหมุน' : 'นิ้วเดียวลากเพื่อขุด · สองนิ้วเลื่อน ซูม และบิดเพื่อหมุน');
    if (walking && !said) walkHint.textContent = WALKING[cur()];
  };

  // ---- the buttons
  const kindButtons = () => (mode === 'paint' ? (fitPaint(), paints()) : KINDS).map(([k, name]) => btn(name, () => setKind(k), cur() === k ? 'on' : ''));
  const sizeButtons = () => SIZES.map((name, i) => btn(name, () => setSize(i), size === i ? 'on' : ''));
  const top = () => {
    head.replaceChildren(row([
      btn('✕ ออก', close), btn('↶ ย้อน', undo), btn(mode === 'paint' ? '🚶 ทาตามเท้า' : '🚶 ขุดตามเท้า', startWalk),
      Object.assign(document.createElement('span'), { className: 'grow' }), btn('⋯', more),
    ]), hint);
    showHint();
  };
  const panel = () => {
    top();
    const p = stop(document.createElement('div')); p.className = 'panel';
    p.append(row(MODES.map(([m, name]) => btn(name, () => setMode(m), mode === m ? 'on' : '')), 'modes'), row(kindButtons()), row(sizeButtons()));
    foot.replaceChildren(p);
  };
  const more = () => {
    const R = here(), name = world.name, out = document.createElement('textarea');
    out.value = JSON.stringify({ room: name, dig: R.all() });
    openSheet(`ที่ขุดและทาในห้อง ${world.room.layout.title || name} เป็นข้อความ: คัดลอกส่งให้ Claude เพื่อใส่ลงห้องถาวรให้ทุกคน (เหมือนที่เห็นตอนขุดและทาทุกอย่าง) หรือวางข้อมูลที่เคยคัดลอกไว้`, [
      out,
      btn('📋 คัดลอกส่งให้ Claude', () => {
        out.select(); const done = () => say('คัดลอกแล้ว ส่งให้ Claude ได้เลย');
        if (navigator.clipboard) navigator.clipboard.writeText(out.value).then(done, () => { document.execCommand('copy'); done(); }); else { document.execCommand('copy'); done(); }
      }, 'go'),
      btn('ใช้ข้อมูลนี้', () => {
        let v = null; try { v = JSON.parse(out.value); } catch { /* not ours */ }
        const ops = v && Array.isArray(v.dig) ? v.dig : null;
        if (!ops || !ops.every(okOp)) return say('ข้อความนี้ไม่ใช่ข้อมูลที่ขุดหรือทา');
        if (v.room && v.room !== name) return say(`ข้อมูลนี้เป็นของห้อง ${v.room} (ไปที่ห้องนั้นก่อน)`);
        const ids = new Set(R.baked.map((o) => o.id));
        R.mine = ops.filter((o) => !ids.has(o.id));
        dug(R, name); keep(R); onChange(name); closeSheet(); say('ใช้ข้อมูลนี้แล้ว');
      }),
      btn('ลบที่ขุดและทาในเครื่องนี้ทั้งหมด', () => {
        if (!R.mine.length) return say('ห้องนี้ไม่มีที่ขุดหรือทาในเครื่องนี้');
        if (!window.confirm('ลบที่ขุดและทาในห้องนี้ (ที่เก็บในเครื่องนี้) ทั้งหมด?')) return;
        R.mine = []; dug(R, name); keep(R); onChange(name); closeSheet(); say('ลบแล้ว');
      }, 'warn'),
    ]);
  };

  // ---- the stroke under the finger, before it is down, as wide as it will show
  const shown = () => {                          // m: half of how wide it will show
    if (mode === 'paint') { const way = paintKind === PAINT_WAY, r = DIG.sizes[way ? 'way' : 'patch'][size]; return way ? r * (DIG.WAY - DIG.SEEN) : r; }
    return kind === 'stone' ? DIG.sizes.stone[size] * DIG.STONE.wide : DIG.sizes[kind][size];
  };
  const v3 = new THREE.Vector3();
  const toScreen = (x, y, z) => { v3.set(x, y + 0.05, z).project(camera); return [(v3.x * 0.5 + 0.5) * W, (-v3.y * 0.5 + 0.5) * Hh]; };
  const draw = () => {
    g.clearRect(0, 0, W, Hh);
    if (!stroke || !stroke.pts.length) return;
    const pts = stroke.pts, r = shown(), [ax, ay] = toScreen(pts[0][0], pts[0][1], pts[0][2]);
    const [bx, by] = toScreen(pts[0][0] + r, pts[0][1], pts[0][2]), px = Math.max(3, Math.hypot(bx - ax, by - ay));
    g.strokeStyle = g.fillStyle = INK[cur()];
    if (mode === 'dig' && kind === 'stone') {
      let left = 0;
      pts.forEach((p, i) => {
        if (i) left -= Math.hypot(p[0] - pts[i - 1][0], p[2] - pts[i - 1][2]);
        if (left > 0) return;
        const [sx, sy] = toScreen(p[0], p[1], p[2]);
        g.beginPath(); g.arc(sx, sy, px, 0, Math.PI * 2); g.fill(); left = gap();
      });
      return;
    }
    g.lineWidth = px * 2; g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    pts.forEach(([x, y, z], i) => { const [sx, sy] = toScreen(x, y, z); if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy); });
    if (pts.length === 1) g.lineTo(ax + 0.1, ay);
    g.stroke();
  };

  // ---- open / close
  const open = (m = null) => {
    if (walking) stopWalk();
    if (m === 'dig' || m === 'paint') { mode = m; said = ''; }
    if (active) { panel(); return; }
    lookAtHer();
    document.body.append(root);
    document.body.classList.add('digPainting');
    thin(true); fit(); active = true; panel();
    const R = here();
    say(R.mine.length ? `ขุดและทาไว้แล้ว ${R.mine.length} ครั้ง (เก็บในเครื่องนี้)` : '');
  };
  const close = () => {
    if (walking) stopWalk();
    if (!active) return;
    active = false; stroke = null; fingers.clear(); pinch = null;
    closeSheet(); root.remove(); thin(false);
    document.body.classList.remove('digPainting');
    onChange(world.name);
  };
  addEventListener('resize', () => { if (active) fit(); });

  return {
    get active() { return active && !walking; },
    get walking() { return walking; },
    get mode() { return mode; }, set mode(m) { setMode(m); },
    get kind() { return cur(); }, set kind(k) { if (KINDS.some(([n]) => n === k) || PAINTS.some(([n]) => n === k)) setKind(k); },
    get size() { return size; }, set size(i) { setSize(Math.max(0, Math.min(2, i | 0))); },
    paints: () => paints().map(([k]) => k),
    open, close, walk: (m = null) => { if (m) setMode(m); if (!walking) startWalk(); }, stopWalk,
    apply() { if (walking) { followFeet(); return; } if (!active) return; place(); draw(); },
    // (for tests)
    _state: () => ({ mode, kind, paintKind, size, active, walking, cam: { ...cam }, room: world.name, mine: here().mine.length, baked: here().baked.length, walk: walk && walk.pts.length }),
    _stroke: (pts, k = cur(), s = size) => { choose(k); size = s; const y = pts.length && pts[0].length > 2 ? pts[0][1] : player.position.y; finish(pts.map((p) => (p.length > 2 ? [...p] : [p[0], y, p[1]]))); },
    _undo: undo, _say: () => (walking ? walkHint.textContent : hint.textContent), _more: more, _cam: cam,
  };
}
