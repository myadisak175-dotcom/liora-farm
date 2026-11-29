/* ==========================================================================
   cave-water-tool.js  —  🌊 ขุดน้ำ: she draws a kit cave room's water herself

     const tool = await createCaveWaterTool({ name, title, floorMap, player, scene, say });
     tool.open()            the room's map, full screen: draw on it
     tool.walk(note)        back in the room, a small bar at the top: 📍 วางตรงนี้ puts a point where she stands (note: what to
                            tell her instead of how to use it; the page's, when the tool has followed her into another room)
     tool.kind              what she has in hand: 'pick' | 'stream' | 'pool' | 'stone' (read, or set)
     tool.update()          every frame (cheap: only moves her mark while the map is open)
     tool.close()           put away (what she drew stays, kept in the phone)
     tool.active            true while its map or its bar is up
     tool.dispose()

   One job: let her say WHERE a room's water is and what shape it has, and hand that on as the very words the kit bakes
   (tools/make-cave-room.py: "waterways", worn pools and worn streams). The user, 29 Nov 2026, of the worn brook in the
   guardians' gate: "ทำเป็นเครื่องมือให้เราขุดน้ำเอง น่าจะดีกว่า เรา control รูปทรงเองได้". Asked how, she chose: drawn both on
   the room's map and by dropping a point where she stands; the stream's line and widths, pools, rapids and stones, all
   hers to set ("เสนอมาให้ครบเลยค่ะ"); and, since a room's ground is BAKED by the Python tool (half a minute, not a phone's
   job), what she draws shows at once as a PREVIEW and is sent to be baked: 📋 ส่งให้ Claude, as ทาทาง's strokes are.

   WHAT SHE SETS
     a stream   its points (tap to add at the end, drag to move, ➕ between two, 🗑), a width at every point, which way it
                flows (first point to last), a rapid after a point and how far the water steps down there, how much it
                may wander by itself (0: her line as drawn), how wide the sand bar inside a bend
     a pool     where, how long and wide, turned how, how deep, which side its beach lies
     a stone    where, how big
   WHAT IT WORKS OUT (she cannot make water run uphill)
     the water's LEVEL: a new stream begins a hand under the ground at its first point (or at the level of the pool it
     starts in) and goes down a centimetre a point, more wherever the ground itself goes down; a rapid takes it down by
     what she says; a pool a stream ends in takes that stream's level; a pool by itself lies just under the lowest ground
     on its rim. A point keeps its level once it has one (moved a little, it stays). The points of the room as it is
     baked keep the levels written in its description, so a room sent back untouched bakes as before.
   WHAT IT CANNOT (said to her in the tool): the baked water still shows until the room is baked again; a water that is
     not "worn" (a fall off a ledge) is shown grey and left as it is; the bake lets a stream wander a little past her
     line and rounds its corners.

   THE PREVIEW: on the map, the water as a ribbon of her widths, white bars on a rapid, arrows the way it flows, ovals
   for pools (sand on the beach's side), dots for stones; in the room the same, laid on the ground in bright blue (one
   mesh, one draw, only while the tool is up).
   KEPT: localStorage liora.cavewater.v1.NAME (with a mark of the description it was begun from: once the room is baked
   anew from what she sent, the tool begins from the new room).
   SENT: a line of Thai and one line of JSON: { "room", "waterways" }. To put it in for good: paste "waterways" over the
   room's own in tools/cave-rooms/NAME.json, bake (python3 tools/make-cave-room.py NAME), run the checker, LOOK at it
   (banks over a metre high beside a new rapid: lower the land there, as the gate's gorge floor was).
   ========================================================================== */
import * as THREE from 'three';

const NONE = -32768;
const KEY = (room) => `liora.cavewater.v1.${room}`;
export const WATER_TOOL = {
  w: [1.2, 6, 0.1], dy: [0, 1.2, 0.05], wander: [0, 1.5, 0.05], bar: [0, 4, 0.1], r: [2, 12, 0.2], turn: [0, 175, 5], deep: [0.6, 2.5, 0.05],
  beach: [0, 345, 15], stone: [0.4, 1.6, 0.05],                           // each: least, most, step (what her sliders allow)
  fresh: { w: 2.6, wander: 0.35, bar: 2.0, deep: 0.6, rapid: 0.5, a: 5, b: 4, pool: 1.1, shelf: 2.2, lumpy: 0.3, stone: 0.8 },
  under: 0.25,                                                            // m a new water lies under the ground beside it
  gentle: 0.01,                                                           // m a stream goes down from one point to the next by itself
  foot: 1.9,                                                              // m after a rapid's head its foot is put
  steep: 0.09,                                                            // a stretch steeper than this is drawn as a rapid (the bake's own: 0.05 to 0.13)
};
const T = WATER_TOOL;
const r2 = (v) => Math.round(v * 100) / 100;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---- the room's words <-> what she edits -------------------------------------------------------------------------
// a stream: { n, top, pts: [{ x, z, f, w, dy }], keep, worn }   top: its first point's level; dy: how far the water goes
//           down from this point to the next; f: the floor there (which storey); keep / worn: its other words, untouched
// a pool:   { n, x, z, a, b, level, f, at, deepest, keep, worn }   at, deepest: as offsets from its middle
// a stone:  { x, z, r, own }                                       own: the piece of the room it was written under
export function fromRoom(waterways = []) {
  const M = { streams: [], pools: [], stones: [], fixed: [] };
  waterways.forEach((piece, n) => {
    const [kind, s] = Object.entries(piece)[0];
    if (!s.worn || (kind !== 'stream' && kind !== 'pool')) { M.fixed.push({ n, piece }); return; }
    const { stones = [], ...worn } = s.worn === true ? {} : s.worn;
    const lev = kind === 'stream' ? s.path[0][1] : s.level;
    for (const [x, z, r] of stones) M.stones.push({ x, z, r, own: n, f: lev + 0.3 });
    if (kind === 'stream') {
      const { path, wide, worn: _w, ...keep } = s;
      const pts = path.map((p, i) => ({ x: p[0], z: p[2], f: p[1] + 0.3, w: Array.isArray(wide) ? wide[i] : (wide ?? 1.6), dy: i + 1 < path.length ? Math.max(0, r2(p[1] - path[i + 1][1])) : 0 }));
      M.streams.push({ n, top: path[0][1], pts, keep, worn });
    } else {
      const { at, level, worn: _w, ...keep } = s, mid = worn.mid || at, r = Array.isArray(worn.r) ? worn.r : [worn.r ?? 4, worn.r ?? 4];
      const { mid: _m, r: _r, deepest, ...rest } = worn;
      M.pools.push({ n, x: mid[0], z: mid[1], a: r[0], b: r[1], level, f: level + 0.3, at: [at[0] - mid[0], at[1] - mid[1]], deepest: deepest ? [deepest[0] - mid[0], deepest[1] - mid[1]] : null, keep, worn: rest });
    }
  });
  return M;
}
export const levelsOf = (s) => { const L = [s.top]; for (let i = 0; i + 1 < s.pts.length; i++) L.push(L[i] - s.pts[i].dy); return L; };
const inPool = (p, x, z, grow = 1.1) => {
  const t = (p.worn.turn || 0) * Math.PI / 180, dx = x - p.x, dz = z - p.z, a = dx * Math.cos(t) + dz * Math.sin(t), b = -dx * Math.sin(t) + dz * Math.cos(t);
  return Math.hypot(a / p.a, b / p.b) <= grow;
};
const poolAt = (M, x, z) => M.pools.find((p) => inPool(p, x, z)) || null;
const toLine = (s, x, z) => {                                             // how far a spot is from a stream's line (m)
  let best = Infinity;
  for (let i = 0; i + 1 < s.pts.length; i++) {
    const a = s.pts[i], b = s.pts[i + 1], ux = b.x - a.x, uz = b.z - a.z, t = clamp(((x - a.x) * ux + (z - a.z) * uz) / (ux * ux + uz * uz || 1), 0, 1);
    best = Math.min(best, Math.hypot(x - a.x - ux * t, z - a.z - uz * t));
  }
  return best;
};
// the levels she does not set: a stream that starts in a pool starts at its level; a pool a stream ends in takes the
// stream's; a pool by itself, just under the lowest ground on its rim (rimLow: given by the tool, which knows the ground)
export function settle(M, rimLow = (p) => p.f) {
  for (let pass = 0; pass < 4; pass++) {
    for (const s of M.streams) {
      if (!s.pts.length) continue;
      const a = s.pts[0], e = s.pts[s.pts.length - 1], P = poolAt(M, a.x, a.z), Q = s.pts.length > 1 ? poolAt(M, e.x, e.z) : null;
      if (P && P.level != null) s.top = P.level; else if (s.top == null) s.top = a.f - T.under;
      if (Q && Q !== P) Q.level = r2(levelsOf(s).pop());
    }
    for (const p of M.pools) if (p.level == null) p.level = r2(rimLow(p) - 0.12);
  }
  return M;
}
export function toRoom(M, rimLow) {
  settle(M, rimLow);
  const out = [], own = new Map(), all = [...M.streams.filter((s) => s.pts.length > 1), ...M.pools];
  for (const o of M.stones) {                                             // a stone goes back under the piece it came from; a new one, under the nearest water
    let to = o.own != null ? all.find((q) => q.n === o.own) : null;
    if (!to) to = M.pools.find((p) => inPool(p, o.x, o.z, 1.3)) || M.streams.filter((s) => s.pts.length > 1).sort((a, b) => toLine(a, o.x, o.z) - toLine(b, o.x, o.z))[0] || M.pools[0];
    if (to) own.set(to, [...(own.get(to) || []), [r2(o.x), r2(o.z), r2(o.r)]]);
  }
  const stonesOf = (q) => (own.has(q) ? { stones: own.get(q) } : {});
  for (const f of M.fixed) out.push([f.n, f.piece]);
  M.streams.forEach((s, k) => {
    if (s.pts.length < 2) return;
    const L = levelsOf(s);
    out.push([s.n ?? 1000 + k, { stream: { path: s.pts.map((p, i) => [r2(p.x), r2(L[i]), r2(p.z)]), wide: s.pts.map((p) => r2(p.w)), ...s.keep, worn: { ...s.worn, ...stonesOf(s) } } }]);
  });
  M.pools.forEach((p, k) => {
    const off = (o) => [r2(p.x + o[0]), r2(p.z + o[1])];
    out.push([p.n ?? 2000 + k, { pool: { at: off(p.at), level: r2(p.level), ...p.keep, worn: { mid: [r2(p.x), r2(p.z)], r: [r2(p.a), r2(p.b)], ...p.worn, ...(p.deepest ? { deepest: off(p.deepest) } : {}), ...stonesOf(p) } } }]);
  });
  return out.sort((a, b) => a[0] - b[0]).map((o) => o[1]);
}
// a stream's line as it is drawn: smooth through her points, every 0.5 m or so; each sample its width and whether it is
// on a rapid
export function ribbon(s) {
  const P = s.pts, out = [];
  if (P.length < 2) return out;
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], len = Math.hypot(c.x - b.x, c.z - b.z), n = Math.max(2, Math.ceil(len / 0.5));
    const rapid = b.dy >= 0.2 && b.dy / Math.max(len, 0.1) > T.steep;
    for (let k = i ? 1 : 0; k <= n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t, h = (p0, p1, p2, p3) => 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
      out.push({ x: h(a.x, b.x, c.x, d.x), z: h(a.z, b.z, c.z, d.z), w: b.w + (c.w - b.w) * t, f: b.f + (c.f - b.f) * t, rapid, seg: i });
    }
  }
  for (let k = 0; k < out.length; k++) {                                  // across it: the line's own side
    const a = out[Math.max(0, k - 1)], b = out[Math.min(out.length - 1, k + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    out[k].nx = -(b.z - a.z) / l; out[k].nz = (b.x - a.x) / l;
  }
  return out;
}

const CSS = `
#cwt { position:fixed; inset:0; z-index:40; display:none; background:#0d1f26; touch-action:none; font:13px system-ui; color:#eafcff; -webkit-user-select:none; user-select:none; }
#cwt.open { display:block; }
#cwt canvas { position:absolute; inset:0; width:100%; height:100%; touch-action:none; }
#cwt .top { position:absolute; left:0; right:0; top:0; padding:calc(8px + env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) 8px max(10px,env(safe-area-inset-left)); display:flex; gap:8px; align-items:flex-start;
  background:linear-gradient(#0d1f26f2,#0d1f2600); pointer-events:none; }
#cwt .top b { font:700 15px system-ui; } #cwt .top small { display:block; opacity:.85; margin-top:2px; font:500 12px system-ui; max-width:70vw; }
#cwt .top .x { margin-left:auto; pointer-events:auto; }
#cwt .dock { position:absolute; left:0; right:0; bottom:0; padding:8px max(8px,env(safe-area-inset-right)) calc(8px + env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left)); background:#0d1f26ee; border-top:1px solid #9fe9ff33;
  display:flex; flex-direction:column; gap:6px; max-height:52vh; overflow-y:auto; touch-action:pan-y; }
@media (orientation: landscape) {
  #cwt .dock { left:auto; top:0; width:min(46vw, 400px); max-height:none; border-top:0; border-left:1px solid #9fe9ff33; padding-top:calc(52px + env(safe-area-inset-top)); }
  #cwt .top { right:min(46vw, 400px); } #cwt .top .x { position:fixed; right:max(10px,env(safe-area-inset-right)); top:calc(8px + env(safe-area-inset-top)); z-index:2; }
  #cwt label { flex-basis:100%; }
}
#cwt .row, #cwtWalk { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
#cwt button, #cwtWalk button, #cwtSheet button { border:1px solid #9fe9ff66; border-radius:999px; padding:8px 12px; background:#0c2730; color:#eafcff; font:700 13px system-ui; touch-action:manipulation; }
#cwt button.on, #cwtWalk button.on { background:#1d6d7a; border-color:#c9f8ff; }
#cwt button.go, #cwtSheet button.go { background:#2f7d4a; border-color:#c6f7d2; }
#cwt button.bad { border-color:#ffb3a8aa; color:#ffd9d3; }
#cwt label { display:flex; align-items:center; gap:8px; flex:1 1 260px; min-width:0; font:600 12px system-ui; }
#cwt label span { flex:0 0 auto; min-width:92px; } #cwt label output { flex:0 0 52px; text-align:right; font-variant-numeric:tabular-nums; }
#cwt input[type=range] { flex:1 1 auto; min-width:60px; height:30px; accent-color:#58d6ee; touch-action:pan-x; }
#cwt .what { font:700 12px system-ui; color:#ffe9a8; flex:1 1 100%; }
#cwt .note { font:500 11px system-ui; opacity:.8; flex:1 1 100%; }
#cwtWalk { position:fixed; left:calc(8px + env(safe-area-inset-left)); top:calc(40px + env(safe-area-inset-top)); z-index:5; display:none; padding:6px 8px; border-radius:16px; background:#0d1f26dd; border:1px solid #9fe9ff55;
  max-width:min(300px, calc(100vw - 124px)); justify-content:flex-start; }
#cwtWalk.open { display:flex; } #cwtWalk button { padding:7px 10px; font-size:12px; } #cwtWalk i { font:600 11px system-ui; color:#ffe9a8; font-style:normal; flex:1 1 100%; }
#cwtSheet { position:fixed; inset:0; z-index:50; display:none; background:#06131acc; padding:calc(16px + env(safe-area-inset-top)) 14px 16px; font:13px system-ui; color:#eafcff; }
#cwtSheet.open { display:flex; flex-direction:column; gap:10px; }
#cwtSheet textarea { flex:1 1 auto; min-height:120px; border-radius:10px; border:1px solid #9fe9ff66; background:#0c2730; color:#dff; font:12px ui-monospace,monospace; padding:10px; -webkit-user-select:text; user-select:text; }
#cwtSay { position:fixed; left:50%; transform:translateX(-50%); top:calc(150px + env(safe-area-inset-top)); z-index:60; padding:8px 14px; border-radius:999px; background:#102c35f2; border:1px solid #9fe9ff88; color:#fff;
  font:700 13px system-ui; pointer-events:none; opacity:0; transition:opacity .25s; max-width:86vw; text-align:center; }
#cwtSay.on { opacity:1; }
`;

export async function createCaveWaterTool({ name, title = name, floorMap, player, scene, say: sayOut = null } = {}) {
  const F = floorMap, n2 = F.nx * F.nz;
  // ---- the ground, from the room's own floor map: the floors over a spot, the one nearest a height; where the baked
  // water lies, the land is taken as a hand over that water (its bed is dug already: a new point there is no rapid)
  const floorsAt = (x, z) => {
    const i = Math.round((x - F.x0) / F.cell), j = Math.round((z - F.z0) / F.cell), out = [];
    if (i < 0 || j < 0 || i >= F.nx || j >= F.nz) return out;
    for (let q = i * F.nz + j; q < n2 * F.layers && F.fl[q] !== NONE; q += n2) out.push(F.water && F.water[q] !== NONE && F.water[q] > F.fl[q] ? [F.fl[q] / 100, F.water[q] / 100 + T.under, F.water[q] / 100] : [F.fl[q] / 100, F.fl[q] / 100, null]);
    return out;
  };
  const near = (x, z, y) => { let best = null; for (const f of floorsAt(x, z)) if (!best || Math.abs(f[0] - y) < Math.abs(best[0] - y)) best = f; return best; };
  const floorNear = (x, z, y) => { const f = near(x, z, y); return f ? f[0] : null; };       // the rock there (to lay the preview on)
  const landNear = (x, z, y) => { const f = near(x, z, y); return f ? f[1] : null; };        // the land there (to set a level by)
  const rimLow = (p) => {
    let low = Infinity; const t = (p.worn.turn || 0) * Math.PI / 180;
    for (let k = 0; k < 16; k++) {
      const u = k / 16 * Math.PI * 2, a = Math.cos(u) * p.a * 1.05, b = Math.sin(u) * p.b * 1.05, g = landNear(p.x + a * Math.cos(t) - b * Math.sin(t), p.z + a * Math.sin(t) + b * Math.cos(t), p.f);
      if (g != null) low = Math.min(low, g);
    }
    return Number.isFinite(low) ? low : p.f;
  };

  // ---- the room's own water, and what she has drawn over it
  const [desc, mapInfo] = await Promise.all([
    fetch(`./tools/cave-rooms/${name}.json`, { cache: 'no-cache' }).then((r) => r.json()),
    fetch(`./assets/maps/cave-room-${name}-map.json`, { cache: 'no-cache' }).then((r) => r.json()),
  ]);
  const base = JSON.stringify(desc.waterways || []);
  const mark = String(base.length) + ':' + [...base].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);       // (which description this was begun from)
  let M = fromRoom(JSON.parse(base)), undo = [], sel = null, act = null, tool = 'pick', walking = false, dirty = false;
  try {
    const kept = JSON.parse(localStorage.getItem(KEY(name)) || 'null');
    if (kept && kept.mark === mark && kept.M) { M = kept.M; dirty = true; }
  } catch (e) { /* (nothing kept, or not readable: begin from the room) */ }
  const keep = () => { try { localStorage.setItem(KEY(name), JSON.stringify({ mark, M })); } catch (e) { /* (full: she still has it on screen) */ } };
  const img = new Image(); img.src = `./assets/maps/${mapInfo.file}`;

  // ---- the page's pieces
  if (!document.getElementById('cwtCss')) { const st = document.createElement('style'); st.id = 'cwtCss'; st.textContent = CSS; document.head.append(st); }
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (text, fn, cls = '') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = (e) => { e.stopPropagation(); fn(); }; return b; };
  const root = el('div'); root.id = 'cwt';
  const cv = el('canvas'), ctx = cv.getContext('2d'), top = el('div', 'top'), head = el('div'), dock = el('div', 'dock');
  head.append(el('b', '', `🌊 ขุดน้ำ · ${title}`), el('small', '', 'สีฟ้าสด = ที่วาด (ตัวอย่าง) · น้ำจริงเปลี่ยนเมื่อส่งให้ Claude อบ' + (M.fixed.length ? ' · เส้นประ = น้ำแบบเดิม แก้ที่นี่ไม่ได้' : '')));
  top.append(head, btn('✕', () => api.close(), 'x'));
  root.append(cv, top, dock);
  const hud = el('div'); hud.id = 'cwtWalk';
  const sheet = el('div'); sheet.id = 'cwtSheet';
  const toast = el('div'); toast.id = 'cwtSay';
  document.body.append(root, hud, sheet, toast);
  let sayT = 0;
  const say = (t) => { if (sayOut) sayOut(t); toast.textContent = t; toast.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => toast.classList.remove('on'), 2200); };

  // ---- the preview in the room: one mesh laid on the ground (her water bright blue, rapids white, pools deeper blue,
  // stones grey, a post at every point)
  const geo = new THREE.BufferGeometry();
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false; scene.add(mesh);
  const C = { old: [0.25, 0.85, 1.0, 0.3], oldPool: [0.2, 0.62, 1.0, 0.3], water: [0.25, 0.85, 1.0, 0.62], rapid: [1, 1, 1, 0.85], pool: [0.2, 0.62, 1.0, 0.6], sand: [0.95, 0.86, 0.6, 0.7], stone: [0.62, 0.62, 0.6, 0.95], post: [1.0, 0.72, 0.2, 0.95], pick: [1.0, 0.95, 0.3, 1] };
  function lay() {
    const pos = [], col = [], LIFT = 0.07;
    const tri = (a, b, c, k) => { pos.push(...a, ...b, ...c); col.push(...k, ...k, ...k); };
    // a spot of the preview: on the rock there, or on the baked water where there is some; where the nearest floor is
    // another storey's (past a gorge's brink, in a wall), it keeps its own height
    const on = (x, z, f, up = LIFT) => { const g = near(x, z, f); return [x, (!g || Math.abs(g[0] - f) > 1.8 ? f : g[2] != null ? g[2] - up + 0.03 : g[0]) + up, z]; };
    for (const s of M.streams) {
      const R = ribbon(s);
      for (let k = 0; k + 1 < R.length; k++) {
        const a = R[k], b = R[k + 1], c = a.rapid && k % 2 === 0 ? C.rapid : s.n != null ? C.old : C.water;
        const a0 = on(a.x - a.nx * a.w / 2, a.z - a.nz * a.w / 2, a.f), a1 = on(a.x + a.nx * a.w / 2, a.z + a.nz * a.w / 2, a.f), b0 = on(b.x - b.nx * b.w / 2, b.z - b.nz * b.w / 2, b.f), b1 = on(b.x + b.nx * b.w / 2, b.z + b.nz * b.w / 2, b.f);
        const am = on(a.x, a.z, a.f), bm = on(b.x, b.z, b.f);              // (its middle too: the ribbon bends over a bank)
        tri(a0, am, b0, c); tri(am, bm, b0, c); tri(am, a1, bm, c); tri(a1, b1, bm, c);
      }
      s.pts.forEach((p, i) => {                                           // a post at each point
        const g = floorNear(p.x, p.z, p.f) ?? p.f, k = sel && sel.s === s && sel.i === i ? C.pick : C.post, w = 0.06, h = 1.1;
        tri([p.x - w, g, p.z], [p.x + w, g, p.z], [p.x, g + h, p.z], k); tri([p.x, g, p.z - w], [p.x, g, p.z + w], [p.x, g + h, p.z], k);
      });
    }
    for (const p of M.pools) {
      const t = (p.worn.turn || 0) * Math.PI / 180, be = (p.worn.beach ?? null), N = 28, ring = [];
      for (let k = 0; k < N; k++) { const u = k / N * Math.PI * 2, a = Math.cos(u) * p.a, b = Math.sin(u) * p.b; ring.push([p.x + a * Math.cos(t) - b * Math.sin(t), p.z + a * Math.sin(t) + b * Math.cos(t)]); }
      const mid = on(p.x, p.z, p.f);
      for (let k = 0; k < N; k++) {
        const a = ring[k], b = ring[(k + 1) % N], ang = Math.atan2(a[1] - p.z, a[0] - p.x), sandy = be != null && Math.cos(ang - be * Math.PI / 180) > 0.55;
        const ha = on((a[0] + p.x) / 2, (a[1] + p.z) / 2, p.f), hb = on((b[0] + p.x) / 2, (b[1] + p.z) / 2, p.f), ea = on(a[0], a[1], p.f), eb = on(b[0], b[1], p.f);
        const blue = p.n != null ? C.oldPool : C.pool;
        tri(mid, ha, hb, blue); tri(ha, ea, hb, sandy ? C.sand : blue); tri(ea, eb, hb, sandy ? C.sand : blue);
      }
    }
    for (const o of M.stones) {
      const g = floorNear(o.x, o.z, o.f ?? player.position.y) ?? player.position.y, N = 8, k = sel && sel.o === o ? C.pick : C.stone, tip = [o.x, g + o.r * 0.8, o.z];
      for (let q = 0; q < N; q++) { const u = q / N * Math.PI * 2, v = (q + 1) / N * Math.PI * 2; tri([o.x + Math.cos(u) * o.r, g + 0.05, o.z + Math.sin(u) * o.r], [o.x + Math.cos(v) * o.r, g + 0.05, o.z + Math.sin(v) * o.r], tip, k); }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    geo.computeBoundingSphere();
  }

  // ---- the map: world <-> screen (north up), her finger
  const view = { x: player.position.x, z: player.position.z, s: 9 };       // the world spot at the screen's middle; px a metre
  const W = () => cv.clientWidth, H = () => cv.clientHeight;
  // the map's middle: in the part of the screen the dock leaves free (upright: the dock takes the lower part; on its
  // side: the right). A fixed spot either way, so the map never jumps as the dock grows
  const mid = () => (W() > H() ? [(W() - dock.offsetWidth) / 2, H() / 2] : [W() / 2, H() * 0.34]);
  const toS = (x, z) => { const m = mid(); return [(x - view.x) * view.s + m[0], (z - view.z) * view.s + m[1]]; };
  const toW = (sx, sy) => { const m = mid(); return [(sx - m[0]) / view.s + view.x, (sy - m[1]) / view.s + view.z]; };
  function draw() {
    if (!root.classList.contains('open')) return;
    const dpr = Math.min(devicePixelRatio || 1, 2), w = W(), h = H();
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#0d1f26'; ctx.fillRect(0, 0, w, h);
    const [ix, iy] = toS(mapInfo.x0, mapInfo.z0);
    if (img.complete && img.naturalWidth) ctx.drawImage(img, ix, iy, (mapInfo.x1 - mapInfo.x0) * view.s, (mapInfo.z1 - mapInfo.z0) * view.s);
    ctx.lineJoin = ctx.lineCap = 'round';
    for (const f of M.fixed) {                                            // a water this tool leaves alone: grey, dashed
      const s = Object.values(f.piece)[0];
      if (!s.path) { if (s.at) { const [x, y] = toS(s.at[0], s.at[s.at.length - 1]); ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.setLineDash([5, 5]); ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]); } continue; }
      ctx.beginPath(); s.path.forEach((p, i) => { const [x, y] = toS(p[0], p[2]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.setLineDash([6, 6]); ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
    }
    for (const p of M.pools) {
      const [x, y] = toS(p.x, p.z), t = (p.worn.turn || 0) * Math.PI / 180, picked = sel && sel.p === p;
      ctx.beginPath(); ctx.ellipse(x, y, p.a * view.s, p.b * view.s, t, 0, Math.PI * 2); ctx.fillStyle = '#2f9bffaa'; ctx.fill();
      ctx.strokeStyle = picked ? '#ffe94d' : '#ffffff'; ctx.lineWidth = picked ? 3 : 1.5; ctx.stroke();
      if (p.worn.beach != null) {                                         // its beach: sand along that side
        const b = p.worn.beach * Math.PI / 180; ctx.beginPath();
        for (let k = -8; k <= 8; k++) { const u = b + k / 8 * 0.95, e = [Math.cos(u), Math.sin(u)], a0 = e[0] * Math.cos(t) + e[1] * Math.sin(t), b0 = -e[0] * Math.sin(t) + e[1] * Math.cos(t), rr = 1 / Math.hypot(a0 / p.a, b0 / p.b);
          const X = x + e[0] * rr * view.s, Y = y + e[1] * rr * view.s; k === -8 ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); }
        ctx.strokeStyle = '#f5df9c'; ctx.lineWidth = 6; ctx.stroke();
      }
      ctx.fillStyle = picked ? '#ffe94d' : '#fff'; ctx.font = '18px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('💧', x, y);
    }
    for (const s of M.streams) {
      const R = ribbon(s);
      if (R.length) {
        ctx.beginPath();
        R.forEach((q, k) => { const [x, y] = toS(q.x - q.nx * q.w / 2, q.z - q.nz * q.w / 2); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        for (let k = R.length - 1; k >= 0; k--) { const q = R[k], [x, y] = toS(q.x + q.nx * q.w / 2, q.z + q.nz * q.w / 2); ctx.lineTo(x, y); }
        ctx.closePath(); ctx.fillStyle = '#38d8ffb0'; ctx.fill(); ctx.strokeStyle = act === s ? '#ffe94d' : '#ffffff'; ctx.lineWidth = act === s ? 2.5 : 1.2; ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
        R.forEach((q, k) => {                                             // white bars on a rapid; an arrow now and then the way it flows
          if (q.rapid && k % 2 === 0) { const [x0, y0] = toS(q.x - q.nx * q.w / 2, q.z - q.nz * q.w / 2), [x1, y1] = toS(q.x + q.nx * q.w / 2, q.z + q.nz * q.w / 2); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
          if (k % 12 === 6 && !q.rapid) { const [x, y] = toS(q.x, q.z), ux = q.nz, uy = -q.nx, a = 5; ctx.beginPath(); ctx.moveTo(x - ux * a - uy * a, y - uy * a + ux * a); ctx.lineTo(x + ux * a, y + uy * a); ctx.lineTo(x - ux * a + uy * a, y - uy * a - ux * a); ctx.strokeStyle = '#0b4a5c'; ctx.stroke(); ctx.strokeStyle = '#fff'; }
        });
      }
      s.pts.forEach((p, i) => {
        const [x, y] = toS(p.x, p.z), picked = sel && sel.s === s && sel.i === i;
        ctx.beginPath(); ctx.arc(x, y, picked ? 9 : 6.5, 0, Math.PI * 2); ctx.fillStyle = picked ? '#ffe94d' : i === 0 ? '#7dffb0' : '#ffffff'; ctx.fill(); ctx.strokeStyle = '#0b4a5c'; ctx.lineWidth = 2; ctx.stroke();
      });
    }
    for (const o of M.stones) {
      const [x, y] = toS(o.x, o.z), picked = sel && sel.o === o;
      ctx.beginPath(); ctx.arc(x, y, Math.max(5, o.r * view.s), 0, Math.PI * 2); ctx.fillStyle = '#9a9a94'; ctx.fill(); ctx.strokeStyle = picked ? '#ffe94d' : '#2b2b2b'; ctx.lineWidth = picked ? 3 : 1.5; ctx.stroke();
    }
    const [mx, my] = toS(player.position.x, player.position.z);           // her
    ctx.beginPath(); ctx.arc(mx, my, 7, 0, Math.PI * 2); ctx.fillStyle = '#ff9d2e'; ctx.fill(); ctx.strokeStyle = '#fffdf2'; ctx.lineWidth = 3; ctx.stroke();
  }

  // ---- what she does
  const snap = () => { undo.push(JSON.stringify(M)); if (undo.length > 40) undo.shift(); };
  const index = (o) => (o ? { s: M.streams.indexOf(o.s), i: o.i, p: M.pools.indexOf(o.p), o: M.stones.indexOf(o.o) } : null);
  const changed = (panelToo = true) => { dirty = true; settle(M, rimLow); keep(); lay(); draw(); if (panelToo) panel(); hudText(); };
  const back = () => {
    if (!undo.length) { say('ไม่มีอะไรให้ย้อนแล้ว'); return; }
    const a = act ? M.streams.indexOf(act) : -1; M = JSON.parse(undo.pop()); sel = null; act = M.streams[a] || null; changed();
  };
  const hintAt = (s) => (s && s.pts.length ? s.pts[s.pts.length - 1].f : null);
  const hintFor = (x, z) => {                                             // which floor a tap on the map means: that of the water nearest it (within 10 m), else her own
    let best = null, bd = 10;
    for (const s of M.streams) for (const p of s.pts) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p.f; } }
    for (const p of M.pools) { const d = Math.hypot(p.x - x, p.z - z) - Math.max(p.a, p.b); if (d < bd) { bd = d; best = p.f; } }
    return best ?? player.position.y;
  };
  function addPoint(x, z, f) {
    const g = floorNear(x, z, f);
    if (g == null) { say('ตรงนี้เป็นหิน วางไม่ได้'); return false; }
    snap();
    if (!act) { act = { top: null, pts: [], keep: { deep: T.fresh.deep }, worn: { wander: T.fresh.wander, bar: T.fresh.bar, seed: 1 + M.streams.length } }; M.streams.push(act); }
    const s = act, last = s.pts[s.pts.length - 1], p = { x: r2(x), z: r2(z), f: g, w: last ? last.w : T.fresh.w, dy: 0 };
    if (!last) { const P = poolAt(M, x, z); s.top = P && P.level != null ? P.level : r2(landNear(x, z, f) - T.under); }
    else { const L = levelsOf(s).pop(), want = Math.min(L - T.gentle, landNear(x, z, f) - T.under); last.dy = r2(Math.max(0, L - want)); }
    s.pts.push(p); sel = { s, i: s.pts.length - 1 }; changed(); return true;
  }
  function addPool(x, z, f) {
    const g = floorNear(x, z, f);
    if (g == null) { say('ตรงนี้เป็นหิน วางไม่ได้'); return false; }
    snap();
    const p = { x: r2(x), z: r2(z), a: T.fresh.a, b: T.fresh.b, level: null, f: g, at: [0, 0], deepest: null, keep: {}, worn: { deep: T.fresh.pool, lumpy: T.fresh.lumpy, beach: 0, shelf: T.fresh.shelf, seed: 11 + M.pools.length } };
    M.pools.push(p); sel = { p }; tool = 'pick'; changed(); return true;
  }
  function addStone(x, z, f) {
    const g = floorNear(x, z, f);
    if (g == null) { say('ตรงนี้เป็นหิน วางไม่ได้'); return false; }
    snap(); const o = { x: r2(x), z: r2(z), r: T.fresh.stone, f: g }; M.stones.push(o); sel = { o }; changed(); return true;
  }
  const put = (x, z, f) => (tool === 'stream' ? addPoint(x, z, f ?? hintAt(act) ?? hintFor(x, z)) : tool === 'pool' ? addPool(x, z, f ?? hintFor(x, z)) : tool === 'stone' ? addStone(x, z, f ?? hintFor(x, z)) : false);
  function rapidAt(s, i, drop) {                                          // the water steps down after this point; its foot a little on (a point of its own she can move)
    const p = s.pts[i], q = s.pts[i + 1];
    if (!q) { say('วางจุดถัดไปก่อน แก่งต้องมีน้ำไหลต่อ'); return; }
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    if (drop >= 0.2 && len > T.foot + 0.7) {
      const t = T.foot / len; s.pts.splice(i + 1, 0, { x: r2(p.x + (q.x - p.x) * t), z: r2(p.z + (q.z - p.z) * t), f: p.f + (q.f - p.f) * t, w: p.w, dy: p.dy >= 0.2 ? 0 : p.dy });
    }
    p.dy = r2(drop);
  }
  function relevel(s) {                                                   // its levels anew from the ground (turned to flow the other way)
    const a = s.pts[0], P = poolAt(M, a.x, a.z); s.top = P && P.level != null ? P.level : r2((landNear(a.x, a.z, a.f) ?? a.f) - T.under); let L = s.top;
    s.pts.forEach((p, i) => { const q = s.pts[i + 1]; if (!q) { p.dy = 0; return; } const want = Math.min(L - T.gentle, (landNear(q.x, q.z, q.f) ?? q.f) - T.under); p.dy = r2(Math.max(0, L - want)); L -= p.dy; });
  }

  // ---- the dock: her tools, and the sliders of what is picked
  const slider = (label, [lo, hi, st], value, unit, set) => {
    const l = el('label'), i = el('input'), o = el('output', '', `${value}${unit}`);
    i.type = 'range'; i.min = lo; i.max = hi; i.step = st; i.value = value;
    let fresh = true; i.addEventListener('pointerdown', () => { fresh = true; });
    i.oninput = () => { if (fresh) { snap(); fresh = false; } const v = Number(i.value); o.textContent = `${v}${unit}`; set(v); changed(false); };
    l.append(el('span', '', label), i, o); return l;
  };
  function panel() {
    const rows = [], row = (...kids) => { const r = el('div', 'row'); r.append(...kids); rows.push(r); return r; };
    const pickTool = (t) => () => { tool = t; if (t !== 'stream' && sel && sel.s) sel = null; panel(); draw(); hudText(); };
    row(btn('✋ เลือก/เลื่อน', pickTool('pick'), tool === 'pick' ? 'on' : ''), btn('〰 ลำธาร', pickTool('stream'), tool === 'stream' ? 'on' : ''), btn('＋ สายใหม่', () => { act = null; sel = null; tool = 'stream'; panel(); draw(); say('แตะบนแผนที่เพื่อเริ่มสายใหม่ (จุดแรก = ต้นน้ำ)'); }),
      btn('💧 แอ่งน้ำ', pickTool('pool'), tool === 'pool' ? 'on' : ''), btn('🪨 หิน', pickTool('stone'), tool === 'stone' ? 'on' : ''), btn('↩ ย้อน', back));
    if (sel && sel.s) {
      const s = sel.s, i = sel.i, p = s.pts[i], L = levelsOf(s);
      const under = (landNear(p.x, p.z, p.f) ?? p.f) - L[i];                // (how far the water lies under the land beside it)
      row(el('div', 'what', `จุดที่ ${i + 1}/${s.pts.length} ของลำธาร${i === 0 ? ' · ต้นน้ำ' : i === s.pts.length - 1 ? ' · ปลายน้ำ' : ''} · น้ำต่ำกว่าพื้น ${Math.max(0, under).toFixed(2)} ม.${under > 1.2 ? ' ⚠ ตลิ่งจะสูง' : under < 0.05 ? ' ⚠ น้ำจะปริ่มพื้น' : ''}`));
      row(slider('กว้างตรงนี้', T.w, p.w, ' ม.', (v) => { p.w = v; }));
      if (i + 1 < s.pts.length) row(slider('แก่งหลังจุดนี้', T.dy, clamp(p.dy, 0, T.dy[1]), ' ม.', (v) => { rapidAt(s, i, v); }));
      row(btn('➕ แทรกจุดถัดไป', () => { const q = s.pts[i + 1]; if (!q) { say('จุดนี้เป็นจุดสุดท้าย แตะบนแผนที่เพื่อต่อสาย'); return; } snap(); s.pts.splice(i + 1, 0, { x: r2((p.x + q.x) / 2), z: r2((p.z + q.z) / 2), f: (p.f + q.f) / 2, w: r2((p.w + q.w) / 2), dy: r2(p.dy / 2) }); p.dy = r2(p.dy / 2); sel = { s, i: i + 1 }; changed(); }),
        btn('🗑 ลบจุด', () => { snap(); if (i > 0) s.pts[i - 1].dy = r2(s.pts[i - 1].dy + p.dy); else if (s.pts[1]) s.top = L[1]; s.pts.splice(i, 1); if (!s.pts.length) { M.streams.splice(M.streams.indexOf(s), 1); act = null; } sel = null; changed(); }, 'bad'));
      row(el('div', 'what', 'ทั้งสาย'));
      row(slider('ให้น้ำคดเองเพิ่ม', T.wander, s.worn.wander ?? 0.8, ' ม.', (v) => { s.worn.wander = v; }), slider('สันทรายในโค้ง', T.bar, s.worn.bar ?? 2.4, ' ม.', (v) => { s.worn.bar = v; }));
      row(btn('⇄ กลับทิศน้ำไหล', () => { snap(); s.pts.reverse(); relevel(s); sel = null; changed(); say('กลับทิศแล้ว ระดับน้ำคิดใหม่ตามพื้น'); }),
        btn('🗑 ลบทั้งสาย', () => { snap(); M.streams.splice(M.streams.indexOf(s), 1); act = null; sel = null; changed(); }, 'bad'));
    } else if (sel && sel.p) {
      const p = sel.p;
      row(el('div', 'what', 'แอ่งน้ำ (ลากที่ 💧 เพื่อย้าย) · ระดับน้ำคิดให้เองจากพื้นรอบแอ่งหรือจากลำธารที่ไหลลงมา'));
      row(slider('ยาว', T.r, p.a, ' ม.', (v) => { p.a = v; if (p.n == null) p.level = null; }), slider('กว้าง', T.r, p.b, ' ม.', (v) => { p.b = v; if (p.n == null) p.level = null; }));
      row(slider('หมุน', T.turn, p.worn.turn ?? 0, '°', (v) => { p.worn.turn = v; }), slider('ลึก', T.deep, p.worn.deep ?? 1.1, ' ม.', (v) => { p.worn.deep = v; }));
      row(slider('หาดทรายฝั่ง', T.beach, p.worn.beach ?? 0, '°', (v) => { p.worn.beach = v; }), btn('🗑 ลบแอ่ง', () => { snap(); M.pools.splice(M.pools.indexOf(p), 1); sel = null; changed(); }, 'bad'));
    } else if (sel && sel.o) {
      const o = sel.o;
      row(el('div', 'what', 'ก้อนหิน (ลากเพื่อย้าย)'));
      row(slider('ขนาด', T.stone, o.r, ' ม.', (v) => { o.r = v; }), btn('🗑 ลบหิน', () => { snap(); M.stones.splice(M.stones.indexOf(o), 1); sel = null; changed(); }, 'bad'));
    } else row(el('div', 'note', tool === 'stream' ? 'แตะบนแผนที่เพื่อวางจุดต่อท้ายสาย (จุดเขียว = ต้นน้ำ) · แตะจุดเพื่อปรับ ลากเพื่อย้าย' : tool === 'pool' ? 'แตะบนแผนที่ตรงที่อยากได้แอ่งน้ำ' : tool === 'stone' ? 'แตะบนแผนที่เพื่อวางก้อนหิน' : 'ลากเพื่อเลื่อนแผนที่ สองนิ้วเพื่อซูม · แตะจุด/💧/หินเพื่อปรับ'));
    row(btn('🚶 เดินไปวางเอง', () => api.walk()), btn('📋 ส่งให้ Claude', send, 'go'), btn('🧹 ล้างที่วาด', () => { if (!dirty) { say('ยังไม่ได้วาดอะไรเพิ่ม'); return; } snap(); M = fromRoom(JSON.parse(base)); sel = null; act = null; changed(); dirty = false; try { localStorage.removeItem(KEY(name)); } catch (e) { /* */ } say('กลับเป็นน้ำของห้องตามเดิมแล้ว (กด ↩ ถ้าเปลี่ยนใจ)'); }, 'bad'));
    dock.replaceChildren(...rows);
  }
  // ---- the bar while she walks
  const hudNote = el('i');
  function hudText() {
    hudNote.textContent = tool === 'stream' ? (act ? `ลำธาร: ${act.pts.length} จุด` : 'ลำธารสายใหม่: จุดแรก = ต้นน้ำ') : tool === 'pool' ? 'แอ่งน้ำ' : tool === 'stone' ? 'ก้อนหิน' : 'เลือกเครื่องมือก่อน';
    for (const b of hud.querySelectorAll('button[data-t]')) b.classList.toggle('on', b.dataset.t === tool);
  }
  {
    const t = (text, k) => { const b = btn(text, () => { tool = k; if (k === 'stream' && !act) act = M.streams[M.streams.length - 1] || null; hudText(); }); b.dataset.t = k; return b; };
    hud.append(t('〰', 'stream'), t('💧', 'pool'), t('🪨', 'stone'),
      btn('📍 วางตรงนี้', () => { if (tool === 'pick') { say('เลือก 〰 💧 หรือ 🪨 ก่อน'); return; } if (put(player.position.x, player.position.z, player.position.y)) say(tool === 'stream' ? 'วางจุดแล้ว เดินต่อแล้ววางจุดถัดไป' : 'วางแล้ว'); if (walking && tool === 'pick') tool = 'pool'; hudText(); }, 'go'),
      btn('↩', back), btn('🗺 แผนที่', () => api.open()), btn('✓ เสร็จ', () => api.close()), hudNote);
  }
  // ---- 📋 the words to send
  function send() {
    const waterways = toRoom(JSON.parse(JSON.stringify(M)), rimLow);
    const text = `ขุดน้ำ · ห้อง ${name} (${title}) · ลำธาร ${M.streams.length} สาย แอ่ง ${M.pools.length} หิน ${M.stones.length} ก้อน\n${JSON.stringify({ room: name, waterways })}`;
    const out = el('textarea'); out.value = text; out.readOnly = true;
    const done = () => say('คัดลอกแล้ว ส่งให้ Claude ได้เลย');
    sheet.replaceChildren(el('b', '', 'น้ำที่วาดทั้งหมดเป็นข้อความ: คัดลอกแล้วส่งให้ Claude เพื่ออบเป็นน้ำจริง'), out,
      btn('📋 คัดลอกข้อมูล', () => { out.select(); if (navigator.clipboard) navigator.clipboard.writeText(out.value).then(done, () => { document.execCommand('copy'); done(); }); else { document.execCommand('copy'); done(); } }, 'go'),
      btn('ปิด', () => sheet.classList.remove('open')));
    sheet.classList.add('open');
    return text;
  }

  // ---- her finger on the map: a tap puts or picks; a drag moves what is under it, or the map; two fingers zoom
  const fingers = new Map(); let drag = null, pinch = null;
  const hit = (sx, sy) => {
    let best = null, bd = tool === 'pick' ? 24 : 14;                      // (with a tool that puts things down she must touch a mark squarely to pick it: a tap beside one puts)
    for (const s of M.streams) s.pts.forEach((p, i) => { const [x, y] = toS(p.x, p.z), d = Math.hypot(x - sx, y - sy); if (d < bd) { bd = d; best = { s, i }; } });
    for (const o of M.stones) { const [x, y] = toS(o.x, o.z), d = Math.hypot(x - sx, y - sy) - Math.max(0, o.r * view.s - 10); if (d < bd) { bd = d; best = { o }; } }
    for (const p of M.pools) { const [x, y] = toS(p.x, p.z), d = Math.hypot(x - sx, y - sy); if (d < bd) { bd = d; best = { p }; } }
    return best;
  };
  const at = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId); const [x, y] = at(e); fingers.set(e.pointerId, [x, y]);
    if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: view.s }; drag = null; return; }
    drag = { id: e.pointerId, x, y, moved: false, what: hit(x, y), view: { ...view }, snapped: false };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    const [x, y] = at(e); fingers.set(e.pointerId, [x, y]);
    if (pinch && fingers.size === 2) { const [a, b] = [...fingers.values()]; view.s = clamp(pinch.s * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d, 3, 60); draw(); return; }
    if (!drag || drag.id !== e.pointerId) return;
    if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) < 8) return;
    drag.moved = true;
    if (drag.what) {                                                      // move what she holds
      if (!drag.snapped) { snap(); drag.snapped = true; sel = drag.what; if (sel.s) act = sel.s; }
      const [wx, wz] = toW(x, y), o = drag.what.s ? drag.what.s.pts[drag.what.i] : drag.what.p || drag.what.o, g = floorNear(wx, wz, o.f ?? player.position.y);
      if (g != null) { o.x = r2(wx); o.z = r2(wz); if (drag.what.p && o.n == null) { o.f = g; o.level = null; } else if (!drag.what.p) o.f = drag.what.s ? o.f : g; }
      dirty = true; settle(M, rimLow); lay(); draw();
    } else { view.x = drag.view.x - (x - drag.x) / view.s; view.z = drag.view.z - (y - drag.y) / view.s; draw(); }
  });
  const up = (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.delete(e.pointerId); if (fingers.size < 2) pinch = null;
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag; drag = null;
    if (d.moved) { if (d.what) changed(); return; }
    if (d.what) { sel = d.what; if (sel.s) { act = sel.s; if (tool !== 'stream') tool = 'pick'; } else tool = 'pick'; panel(); lay(); draw(); return; }
    const [wx, wz] = toW(d.x, d.y);
    if (tool === 'pick') { if (sel) { sel = null; panel(); lay(); draw(); } return; }
    put(wx, wz);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { view.s = clamp(view.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15), 3, 60); draw(); }, { passive: true });
  const onSize = () => draw(); addEventListener('resize', onSize);
  img.onload = draw;

  const api = {
    room: name,                                                          // (whose water this is)
    open() { walking = false; hud.classList.remove('open'); root.classList.add('open'); mesh.visible = true; view.x = player.position.x; view.z = player.position.z; settle(M, rimLow); lay(); panel(); draw(); },
    walk(note = 'เดินไปตรงที่อยากให้น้ำผ่าน แล้วกด 📍 วางตรงนี้') { walking = true; root.classList.remove('open'); hud.classList.add('open'); mesh.visible = true; if (tool === 'pick') tool = 'stream'; if (tool === 'stream' && !act) act = M.streams[M.streams.length - 1] || null; settle(M, rimLow); lay(); hudText(); say(note); },
    close() { walking = false; root.classList.remove('open'); hud.classList.remove('open'); sheet.classList.remove('open'); mesh.visible = false; },
    update() { /* (nothing moves by itself: the map is drawn when she touches it) */ },
    get active() { return root.classList.contains('open') || walking; },
    get kind() { return tool; },
    set kind(v) { if (['pick', 'stream', 'pool', 'stone'].includes(v)) { tool = v; if (root.classList.contains('open')) panel(); hudText(); } },
    get isOpen() { return root.classList.contains('open'); },
    dispose() { api.close(); removeEventListener('resize', onSize); scene.remove(mesh); geo.dispose(); mat.dispose(); root.remove(); hud.remove(); sheet.remove(); toast.remove(); },
    // for tests
    _state: () => ({ M, sel: index(sel), act: M.streams.indexOf(act), tool, dirty, view, undo: undo.length, mark, triangles: geo.getAttribute('position') ? geo.getAttribute('position').count / 3 : 0 }),
    _toScreen: toS, _put: put, _view: (x, z, s) => { view.x = x; view.z = z; if (s) view.s = s; draw(); }, _tool: (t) => { tool = t; panel(); hudText(); }, _new: () => { act = null; sel = null; tool = 'stream'; }, _send: send, _waterways: () => toRoom(JSON.parse(JSON.stringify(M)), rimLow),
    _floors: floorsAt,
  };
  return api;
}
