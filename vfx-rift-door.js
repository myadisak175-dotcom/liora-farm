/* ==========================================================================
   vfx-rift-door.js  —  ประตูมิติ: a door torn in the air, the place it leads to seen through it live, and walked through

   Asked for with a clip (patch.gg's "the door": "tear a hole in space, walk through"): first as a skill, "อยากทำ สกิล
   เปิด มิติ แบบ เรียลไทม์ แนวๆ นี้อะ" (9 Dec 2026, begun in the VFX gym, #411), then as her teleport, "ทำ teleport แนวๆ
   นี้ได้ไหม": she chose the game's 📍 ไปที่… (index.html ?rift=1): a place picked there opens this door before her, and
   through it is that place, as its view in the map frames it.

   What is seen, in the clip's beats:
     crack    a line of white light climbs out of the air, glowing, its light on the ground under it
     split    it parts into a dark slit (a deep blue with a few points of light in it): splinters of light are thrown
              out of it, cracks run out over the air round it like cracks in glass, and fade
     open     the slit opens into a tall cut shape; the dark burns away from its middle out and the place beyond is there,
              drawn live by a second camera: it moves as her camera moves, as through a window
     through  she walks into it: it comes over her and over her camera in one sweep, and she is on the other side,
              facing the way the place is seen. No cut: until her camera is through, the picture is the window's, and
              the window by then is the whole screen
   Nobody comes: it closes by itself (the dark comes back from its rim in, it shuts to a line, the line draws in).

   The air round it (9 Dec 2026, "ตอนฉีกเปิดแรงขึ้น: อากาศรอบรอยแยกบิดเหมือนกระจกร้าว"): as the line climbs, the air
   along it bends as over a fire, the bend racing up it; as it parts, the air round it breaks like a pane of glass, each
   piece between its cracks knocked a little out of line (what lies behind is seen through each piece shifted and turned,
   its colours split a hair at the edges), and settles back as the cracks fade. What lies behind it is a picture of its
   own (renderSnap: her own camera, only what is beyond its plane, only where the air is broken), taken while the line
   climbs and parts, before its window has a picture to show; after that the last one is held.

   Both ways (the same day, "เดิน เข้าเดิน ออก ได้ดี ไหม"): a door may be kept (`keep`): once she is through, it stands
   where it was, open, instead of being gone; a second door, opened `wide` (no crack, no parting: it is simply there),
   stands at the far side facing back and leads here, and she steps out of it (the page, rift-teleport.js, makes the
   pair). A door is a window only from the side one walks into it: from behind it is its rim and its glow, and what is
   behind it is seen through it (so her camera, coming out behind the far door, sees what it saw through the near one).

   One job: the door itself (the tear: one mesh with its window, rim, glow and cracks; the light it throws on the
   ground; its splinters; the broken air round it while it parts: three draws, four as it parts), the second view it
   shows, and when each beat comes. It moves nobody: the page carries her and her camera across on `through` (onBeat).

   How the window works. The door stands at `at` facing `yaw` (the way she walks into it) and leads to `to`, facing
   `toYaw`: everything beyond it is the world carried by the door's own move, M = to · turn(toYaw - yaw) · at⁻¹. Before
   the page draws its frame, renderView() draws the scene once more from her camera carried by M, into a picture of its
   own, with everything nearer than the far side's plane cut away (an oblique near plane: the camera's own projection,
   its near plane laid on the far door: no clipping plane, so no shader is made again). The window's pixels then read
   that picture at their own place on the screen. A window only from before its face: from behind, its rim and glow, and
   what is behind it seen through it.

   The sweep. A follow camera some metres behind her would cross the door's plane well after she does, and beside or
   over the opening as often as through it. So the door comes to the camera instead: once she walks into it, its plane
   runs back over her and on to her camera (RIFT_TIME.sweep s), the opening growing and centring on the camera as it
   comes. While it passes over her she is drawn where she will be (renderView's `carry`), so she goes through the
   window whole. When the plane reaches the camera, `through` is told: the page moves her and her camera by M in the
   same frame, and the picture does not change.

     const rift = createVfxRiftDoor({ heightAt, viewScale });      heightAt(x, z): the ground (the window's foot melts
                                                                    into it: no hard line where the two places meet)
     createVfxRiftDoor({ …, view: other.view })        two doors that share one picture (only one window is drawn a frame)
     scene.add(rift.object);                             before the page's warm-up (its shaders are made with the rest)
     rift.setSize(width, height, pixelRatio);            the page's canvas (and again when it changes)
     rift.onBeat = (name, data) => { … };
         'crack'    { at }                       the line appears
         'split'    { at }                       it parts
         'open'                                  wide open: she may have walked in a moment before (rift.passable)
         'take'                                  she walked into it: it comes over her
         'through'  { map(p, out), matrix, turn, swept }   she is through: map her across (her camera: by matrix, the
                                                 door's move); turn: how far she turns (radians)
         'shut'                                  nobody came (or shut() was asked): it closes
         'gone'                                  nothing of it is left
     rift.open({ at, yaw, to, toYaw })           ground points (Vector3 or [x, y, z]); yaw: the way she walks into it;
                                                 toYaw: the way she faces coming out (default: yaw)
              { …, wide: true }                  already open (the far one of a pair: she steps out of it)
              { …, hold: s }                     how long it stays open when nobody comes (RIFT_TIME.hold; Infinity)
     rift.keep = true                            once she is through, it stands where it was, open (a pair's)
     rift.hold = s                               (as open's, from now)
     rift.alpha = 0..1                           how much of it is drawn (the far one of a pair fades in as she comes)
     rift.dim()                                  its window its dark this frame (another door's is the one drawn)
     rift.blind(true | false)                    while another door's view is drawn: its window dark, its picture not read
     rift.shut()                                 close it now (not while it is taking her)
     every frame, once her camera is placed:
       rift.enter(pos, prev, follow)  -> true    her feet now and a frame ago: it takes her if she walked into its face.
                                                 follow false (a free camera): she is through at once, nothing swept
       rift.update(dt, camera)
     before the page draws its own picture:
       if (rift.needsView) rift.renderView(renderer, scene, camera, { carry: herRoot, onView(viewCam, map), onDone() })
         carry    her root (or a list of roots): while the door passes over her she is drawn where she will be
         onView   just before the second view is drawn: what follows her may be put where the view is (the grass)
         onDone   just after: put back
       if (rift.needsSnap) rift.renderSnap(renderer, scene, camera, { hide, onView(snapCam, share), onDone() })
                                                 (before renderView: what lies behind the broken air round it, while
                                                 it climbs and parts; onView: the page may draw it lighter, share: how
                                                 much of the screen it is drawn on; onDone: put back)
     rift.map(p, out)  a point carried by the door: where it is on the far side
     rift.phase        '' | 'opening' | 'open' | 'sweep' | 'shut'
     rift.sweepT       0..1: how far the sweep has come (0 when there is none)
     rift.passable     she may walk in
     rift.covers       its window fills her whole screen (as it sweeps over her camera): the page need draw nothing else
     rift.share        how much of her screen its window takes (0..1)
     rift.rushing      it is well on its way over her camera: drawn over everything (nothing before it is seen)
     rift.isActive()   something of it is drawn
     rift.clear()      gone at once
     rift.warm(renderer)     its second view's picture made before she first opens one (its shaders: the page's own
                             warm-up, with this object already in the scene)

   Colours: the water's (VFX_PALETTES.water). Its cost: three draws of its own (four while the air round it is broken),
   and while the window shows (from the split until she is through, or it has shut) the scene drawn a second time, at
   `viewScale` of the screen (not at all while it is off the screen or seen from behind); while the line climbs and parts,
   before that, the scene beyond its plane drawn a second time where the air is broken, at half the screen's resolution.
   ========================================================================== */
import * as THREE from 'three';
import { VFX_NOISE_GLSL, VFX_PALETTES, VFX_PREMUL_BLEND } from './vfx-shader-chunks.js';

// When each part of it comes, s from open()
export const RIFT_TIME = Object.freeze({
  crack: 0.10,        // the line appears
  climb: 0.34,        // s it takes to reach its full height, brightening
  split: 0.50,        // it parts
  widen: 0.42,        // s it takes to open wide
  clearFrom: 0.10,    // s after the split that the dark begins to burn away
  clear: 0.34,        // s that takes
  pass: 0.78,         // she may walk in (it is open wide enough by then)
  hold: 10.0,         // s it stays open, from wide open, when nobody comes
  sweep: 0.36,        // s it takes to come over her and her camera
  shut: 0.36,         // s it takes to close
  cracks: 1.10,       // s the cracks round it last after the split
});

// Its shape (m, from the ground point it stands on): a tall shard, cut in facets, a little to one side at its top.
// Two chains of corners up its sides ([y, x]), and the line it opens from and shuts to (the crack: a jagged spine)
const Y0 = -0.30, H = 3.95, YC = 1.85;      // its foot (in the ground), its top, the height of its middle
const LEFT = [[Y0, 0.00], [0.10, -0.46], [0.55, -0.60], [1.05, -0.88], [1.50, -0.78], [1.95, -1.04], [2.50, -0.74], [2.85, -0.80], [3.35, -0.40], [H, 0.10]];
const RIGHT = [[Y0, 0.00], [0.20, 0.44], [0.70, 0.66], [1.25, 0.74], [1.65, 1.02], [2.20, 0.90], [2.60, 0.60], [3.10, 0.52], [3.60, 0.22], [H, 0.10]];
const SPINE = [[Y0, 0.00], [0.40, 0.07], [0.90, -0.05], [1.50, 0.09], [2.10, -0.06], [2.70, 0.08], [3.30, 0.00], [H, 0.10]];
const RIM_W = 0.075;        // m: its rim when open
const CRACK_W = 0.026;      // m: each half of the line it opens from
const HALO = { crack: 0.34, open: 0.20 };      // m: the glow round the line, and round the rim once open
const ZIP = 0.55;           // how much later its ends part than its middle
const FRACTURE_W = 0.020;   // m: half a crack's width at its root (it ends in a point)
// She walks into its face: through its opening as it is at her hips, or into its rim (margin: about her own half
// width: a body that would touch the rim is taken, not passed through its edge), from this far before its plane
const ENTER = { hip: 0.9, margin: 0.3, before: 0.55, after: 0.45, tall: 2.4 };
const SWEEP = { scale: 4.6, wider: 0.6, past: 0.6, near: 0.30 };      // how big it grows as it comes, and how much wider it tears; how far past the camera it aims; the camera is through this far before it
const VIEW_FAR = 8;         // the second view sees this many times as far (an oblique near plane tilts the far one)
const FOOT = { soft: 0.30, x: 1.2 };      // m over the ground that its window melts into it; the ground is read this far to each side of its middle (m, at its own size)
const SHARDS = 44;          // splinters thrown out as it parts
const GROUND = { w: 3.6, d: 2.6 };        // m: the light it throws on the ground (across, along)
// The broken air round it: the bend along the line as it climbs (m each side, m it shifts what is behind), and the
// panes between its cracks as it parts (m each is knocked out of line, at least and at most; how far it turns, rad;
// s to the knock's height, and s it settles back in; how much its colours split at the edges)
const GLASS = { shimmerW: 0.34, shimmer: 0.07, knock: [0.09, 0.20], turn: 0.05, rise: 0.05, settle: 1.05, split: 0.10, top: 0.55 };

const chainAt = (chain, y) => {
  if (y <= chain[0][0]) return chain[0][1];
  for (let i = 1; i < chain.length; i++) {
    if (y <= chain[i][0]) {
      const a = chain[i - 1], b = chain[i];
      return a[1] + (b[1] - a[1]) * ((y - a[0]) / (b[0] - a[0]));
    }
  }
  return chain[chain.length - 1][1];
};
// a small fixed random (the cracks' and splinters' own: the same door every time)
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// The cracks that run out over the air as it parts: each from a corner of its rim, out, bending, a branch off some.
// [height of its root, side, angle from straight out (rad, up positive), length (m)]
function fractureLines() {
  const rnd = seeded(91), lines = [];
  const roots = [[0.30, -1], [0.62, -1], [1.10, -1], [1.62, -1], [1.95, -1], [2.45, -1], [2.86, -1], [3.36, -1],
    [0.40, 1], [0.72, 1], [1.30, 1], [1.66, 1], [2.10, 1], [2.62, 1], [3.10, 1], [3.55, 1]];
  for (const [y, side] of roots) {
    const ang = (y - YC) * 0.32 + (rnd() - 0.5) * 0.7;
    const len = 0.34 + rnd() * 0.62;
    const pts = [[0, 0]];
    let a = ang, x = 0, yy = 0;
    const n = 4;
    for (let i = 1; i <= n; i++) {
      a += (rnd() - 0.5) * 0.9;
      x += Math.cos(a) * len / n; yy += Math.sin(a) * len / n;
      pts.push([x, yy]);
    }
    lines.push({ y, side, pts, u0: 0 });
    if (rnd() < 0.55) {                                 // a branch, off its second or third corner
      const k = 1 + Math.floor(rnd() * 2), from = pts[k], b = ang + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.5);
      const bl = len * (0.30 + rnd() * 0.25), bp = [[from[0], from[1]]];
      for (let i = 1; i <= 2; i++) bp.push([from[0] + Math.cos(b) * bl * i / 2, from[1] + Math.sin(b) * bl * i / 2 + (rnd() - 0.5) * 0.04]);
      lines.push({ y, side, pts: bp, u0: k / n });
    }
  }
  return lines;
}

// One geometry: its glow (kind 3, drawn first), the window (kind 0), its rim (kind 1) and the cracks round it (kind 2)
//   position   where the corner is when it is wide open (x, y; z 0)
//   aSpine     the line's x at the corner's height: closed, every corner is there
//   aData      kind; then window: 1 at its edge .. 0 on the line, the half width there (m), -
//                         rim, glow: 0 its inner edge .. 1 its outer, the way along it (m), its side (-1, 1)
//                         crack: -, 0 at its root .. 1 at its point (a branch from where it leaves), -
//   aNrm       rim, glow: the way out from the window there (the corner's mitre in its length); crack: the corner from its root
function buildGeometry() {
  const ys = new Set();
  for (const c of [LEFT, RIGHT, SPINE]) for (const p of c) ys.add(+p[0].toFixed(4));
  for (let y = Y0; y < H; y += 0.12) ys.add(+y.toFixed(4));
  const rows = [...ys].sort((a, b) => a - b);
  const pos = [], spine = [], data = [], nrm = [], index = [];
  const push = (x, y, sx, k, a, b, c, nx = 0, ny = 0) => { pos.push(x, y, 0); spine.push(sx); data.push(k, a, b, c); nrm.push(nx, ny); return pos.length / 3 - 1; };

  // a strip up each side along its chain (the rim, and its glow), its outer edge set out along the corner's mitre
  const sideStrip = (kind) => {
    for (const [chain, side] of [[LEFT, -1], [RIGHT, 1]]) {
      let along = 0, last = null, lastPt = null;
      for (let i = 0; i < rows.length; i++) {
        const y = rows[i], x = chainAt(chain, y), sx = chainAt(SPINE, y);
        const ya = rows[Math.max(0, i - 1)], yb = rows[Math.min(rows.length - 1, i + 1)];
        const out = (y0, y1) => {                 // the way out from a stretch of the chain
          const dx = chainAt(chain, y1) - chainAt(chain, y0), dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
          return [side * dy / l, -side * dx / l];
        };
        const n0 = out(ya, y), n1 = out(y, yb);
        let mx = (i === 0 ? n1[0] : n0[0]) + (i === rows.length - 1 ? n0[0] : n1[0]);
        let my = (i === 0 ? n1[1] : n0[1]) + (i === rows.length - 1 ? n0[1] : n1[1]);
        const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
        const mitre = Math.min(1.7, 1 / Math.max(0.3, mx * n1[0] + my * n1[1]));
        if (lastPt) along += Math.hypot(x - lastPt[0], y - lastPt[1]);
        lastPt = [x, y];
        const pair = [push(x, y, sx, kind, 0, along, side, mx * mitre, my * mitre), push(x, y, sx, kind, 1, along, side, mx * mitre, my * mitre)];
        if (last) index.push(last[0], last[1], pair[1], last[0], pair[1], pair[0]);
        last = pair;
      }
    }
  };
  sideStrip(3);                                   // its glow, first: the window and the rim are drawn over its inner part

  // the window: two strips, from the line out to each side
  let prev = null;
  for (const y of rows) {
    const sx = chainAt(SPINE, y), xl = chainAt(LEFT, y), xr = chainAt(RIGHT, y);
    const row = [push(xl, y, sx, 0, 1, sx - xl, 0), push(sx, y, sx, 0, 0, sx - xl, 0), push(sx, y, sx, 0, 0, xr - sx, 0), push(xr, y, sx, 0, 1, xr - sx, 0)];
    if (prev) index.push(prev[0], prev[1], row[1], prev[0], row[1], row[0], prev[2], prev[3], row[3], prev[2], row[3], row[2]);
    prev = row;
  }
  sideStrip(1);                                   // its rim

  // the cracks: each a strip along its corners, from a point on the rim out to a point
  for (const { y, side, pts, u0 } of fractureLines()) {
    const chain = side < 0 ? LEFT : RIGHT, x = chainAt(chain, y), sx = chainAt(SPINE, y);
    let last = null;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / tl, ty = (b[1] - a[1]) / tl;
      const u = u0 + (1 - u0) * i / (pts.length - 1), w = FRACTURE_W * (1 - u) * (u0 > 0 ? 0.8 : 1);
      const px = side * pts[i][0], py = pts[i][1];
      const pair = [push(x, y, sx, 2, 0, u, 0, px - ty * w * side, py + tx * w), push(x, y, sx, 2, 0, u, 0, px + ty * w * side, py - tx * w)];
      if (last) index.push(last[0], last[1], pair[1], last[0], pair[1], pair[0]);
      last = pair;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aSpine', new THREE.Float32BufferAttribute(spine, 1));
  geo.setAttribute('aData', new THREE.Float32BufferAttribute(data, 4));
  geo.setAttribute('aNrm', new THREE.Float32BufferAttribute(nrm, 2));
  geo.setIndex(index);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, YC, 0), 3.0);
  return geo;
}

// The broken air round it, one geometry: the strip along its line that bends as it climbs (kind 0), and the panes of
// air between its cracks (kind 1): each crack from the rim out is a pane's side, the rim its inner edge, a line from
// one crack's point to the next its outer; each cut in two across, half way out (a crack round it); over its top one
// pane, up to a point over it. A pane is a fan from its middle (each of its triangles drawn on its own, so that each
// edge knows whether it is a crack), so its edges are known in it (aG.y: 1 at its middle, 0 on its edge). Its knock is
// whole at the rim and none at its outer edge (aW.x): the air beyond its cracks' points is whole, no line where it ends.
// Only the cracks round it are drawn as lines here (aW.y, on some of them): the cracks out from the rim are the tear's own.
//   aMid    a pane's middle (m, on the door)
//   aCell   a pane: how far it is knocked out of line at the rim (m, x y), how far it turns (rad), its own random (0..1)
//   aG      kind; then the strip: across it (-1..1); a pane: 1 at its middle .. 0 on its edge
//   aW      a pane: how much of its knock is here (1 at the rim .. 0 at its outer edge); its edge here a crack (0..1)
function buildGlass() {
  const rnd = seeded(53);
  const pos = [], mid = [], cell = [], g = [], w = [];
  const vert = (x, y, mx, my, c, k, e, ww, line) => { pos.push(x, y, 0); mid.push(mx, my); cell.push(...c); g.push(k, e); w.push(ww, line); };
  // the strip along the line
  const strip = [];
  for (let y = Y0; y < H + 0.12; y += 0.12) {
    const sx = chainAt(SPINE, Math.min(y, H)), sw = GLASS.shimmerW;
    strip.push([[sx - sw, y, -1], [sx, y, 0], [sx + sw, y, 1]]);
  }
  for (let i = 1; i < strip.length; i++) {
    const a = strip[i - 1], b = strip[i];
    for (const [p, q, r] of [[a[0], a[1], b[1]], [a[0], b[1], b[0]], [a[1], a[2], b[2]], [a[1], b[2], b[1]]]) {
      for (const [x, y, across] of [p, q, r]) vert(x, y, 0, 0, [0, 0, 0, 0], 0, across, 0, 0);
    }
  }
  // a pane: its edge (a ring of [x, y, its knock here, the edge from here to the next a crack]), fanned from its middle,
  // knocked out of line outward (more the nearer the rim)
  const pane = (ring, near) => {
    let cx = 0, cy = 0, cw = 0;
    for (const [x, y, k] of ring) { cx += x; cy += y; cw += k; }
    cx /= ring.length; cy /= ring.length; cw /= ring.length;
    const out = Math.sign(cx - chainAt(SPINE, Math.min(Math.max(cy, Y0), H))) || 1;
    let dx = out * 1.0 + (rnd() - 0.5) * 0.9, dy = (cy - YC) * 0.18 + (rnd() - 0.5) * 0.9;
    if (cy > H - 0.2) { dx *= 0.5; dy = Math.abs(dy) + 0.8; }                     // (the pane over its top: up)
    const l = Math.hypot(dx, dy) || 1, [k0, k1] = GLASS.knock;
    const k = near ? k0 + (k1 - k0) * (0.55 + 0.45 * rnd()) : k0 + (k1 - k0) * 0.7 * rnd();
    const c = [dx / l * k, dy / l * k, (rnd() - 0.5) * 2 * GLASS.turn, rnd()];
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length], line = p[3] || 0;
      vert(cx, cy, cx, cy, c, 1, 1, cw, line);
      vert(p[0], p[1], cx, cy, c, 1, 0, p[2], line);
      vert(q[0], q[1], cx, cy, c, 1, 0, q[2], line);
    }
  };
  // each side's cracks (the main ones, not their branches), from its foot up: its corners, out from the rim
  const sides = { [-1]: [], [1]: [] };
  for (const f of fractureLines()) {
    if (f.u0 > 0) continue;
    const chain = f.side < 0 ? LEFT : RIGHT, x0 = chainAt(chain, f.y);
    sides[f.side].push({ y: f.y, pts: f.pts.map(([px, py]) => [x0 + f.side * px, f.y + py]) });
  }
  // (a point on a crack, its knock: whole at the rim, none at its point)
  const at = (pts, i, line = 0) => [pts[i][0], pts[i][1], 1 - i / (pts.length - 1), line];
  const rim = (chain, y0, y1) => chain.filter(([y]) => y > y0 + 1e-4 && y < y1 - 1e-4).map(([y, x]) => [x, y, 1, 0]);
  for (const s of [-1, 1]) {
    const list = sides[s].sort((p, q) => p.y - q.y), chain = s < 0 ? LEFT : RIGHT;
    for (let i = 0; i + 1 < list.length; i++) {
      // (cut across at its own place on each of its two cracks, so that the cuts of one pane and the next do not join
      // into a second rim; a crack drawn along the cut on some of them, the others two panes knocked apart without one)
      const a = list[i].pts, b = list[i + 1].pts;
      const ha = 1 + Math.floor(rnd() * (a.length - 2)), hb = Math.max(1, Math.min(b.length - 2, ha + Math.floor(rnd() * 3) - 1));
      const round = rnd() < 0.45 ? 0.55 : 0;
      // the inner pane: the rim between the two, out along the upper crack half way, across, back down the lower
      const inner = [at(a, 0), ...rim(chain, list[i].y, list[i + 1].y)];
      for (let k = 0; k <= hb; k++) inner.push(at(b, k, k === hb ? round : 0));
      for (let k = ha; k >= 1; k--) inner.push(at(a, k));
      pane(inner, true);
      // the outer: from half way out to each crack's point, and across between the points (no line there)
      const outer = [];
      for (let k = ha; k < a.length; k++) outer.push(at(a, k));
      for (let k = b.length - 1; k >= hb; k--) outer.push(at(b, k, k === hb ? round : 0));
      pane(outer, false);
    }
  }
  // over its top: from the topmost crack on its left, up round its top to the topmost on its right, out to that one's
  // point, up to a point over it, and back down to the left one's point
  const l = sides[-1][sides[-1].length - 1], r = sides[1][sides[1].length - 1];
  if (l && r) {
    const ring = [at(l.pts, 0), ...rim(LEFT, l.y, H), [LEFT[LEFT.length - 1][1], H, 1, 0], ...rim(RIGHT, r.y, H).reverse()];
    for (let k = 0; k < r.pts.length; k++) ring.push(at(r.pts, k));
    ring.push([chainAt(SPINE, H), H + GLASS.top, 0, 0]);
    for (let k = l.pts.length - 1; k >= 1; k--) ring.push(at(l.pts, k));
    pane(ring, true);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aMid', new THREE.Float32BufferAttribute(mid, 2));
  geo.setAttribute('aCell', new THREE.Float32BufferAttribute(cell, 4));
  geo.setAttribute('aG', new THREE.Float32BufferAttribute(g, 2));
  geo.setAttribute('aW', new THREE.Float32BufferAttribute(w, 2));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, YC, 0), 3.6);
  return geo;
}

const RIFT_VS = /* glsl */`
attribute float aSpine;
attribute vec4 aData;
attribute vec2 aNrm;
uniform float uOpen, uOver, uLo, uHi;
varying vec4 vData;
varying vec4 vClip;
varying vec2 vAt;      // where it is on the door (m)
varying float vZip;
varying float vUp;     // its height in the world
void main() {
  float y = position.y;
  // its middle parts first, its ends after
  float v = (y - (${Y0.toFixed(3)})) / ${(H - Y0).toFixed(3)};
  float zip = clamp(uOpen * ${(1 + ZIP).toFixed(3)} - ${ZIP.toFixed(3)} * abs(v - 0.47) * 2.0, 0.0, 1.0);
  zip = zip * zip * (3.0 - 2.0 * zip);
  vec2 p = vec2(mix(aSpine, position.x, zip * uOver), y);
  float ends = smoothstep(0.0, 0.34, y - uLo) * smoothstep(0.0, 0.34, uHi - y);
  if (aData.x > 2.5) {
    // its glow: both sides of the line while it is a line, outside the rim once open; thin at its ends
    vec2 n = normalize(mix(vec2(aData.w, 0.0), aNrm, zip));
    float w = mix(${HALO.crack.toFixed(3)}, ${HALO.open.toFixed(3)}, zip) * (0.35 + 0.65 * ends);
    p += n * (${RIM_W.toFixed(3)} * 0.5 * zip + w * aData.y);
  } else if (aData.x > 1.5) {
    p += aNrm;                                              // a crack: carried on the rim's corner it runs from
  } else if (aData.x > 0.5) {
    // the rim: straight out to the sides while it is a line, along its corners once it is open; to a point at its ends
    vec2 n = normalize(mix(vec2(aData.w, 0.0), aNrm, zip));
    float w = mix(${CRACK_W.toFixed(3)}, ${RIM_W.toFixed(3)} * mix(1.0, length(aNrm), zip), zip);
    p += n * (w * aData.y * ends);
  }
  vData = aData;
  vAt = p;
  vZip = zip;
  vUp = (modelMatrix * vec4(p, 0.0, 1.0)).y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0);
  vClip = gl_Position;
}
`;

const RIFT_FS = /* glsl */`
precision highp float;
uniform sampler2D tView;
uniform float uTime, uLo, uHi, uClear, uLive, uFrHead, uFrTail, uFlash, uGlow, uSize;
uniform vec3 uCore, uPrimary, uSecondary, uDeep;
uniform vec3 uFoot;      // the ground's height under it: to its left, at its middle, to its right
uniform float uFootOn;   // 1: its foot melts into the ground; 0 (as it rushes at her camera): it is whole
uniform float uAlpha;    // how much of it is drawn (the far one of a pair, fading in as she comes through)
varying vec4 vData;
varying vec4 vClip;
varying vec2 vAt;
varying float vZip;
varying float vUp;
${VFX_NOISE_GLSL}

// the dark between the two places: the palette's deep, slow bands of its marine rising through it (hard steps), and
// a few small points of light, as in the clip
vec3 riftDark(vec2 p) {
  float n = vfxFbm3(p * vec2(1.3, 0.75) + vec2(0.0, -uTime * 0.32));
  float band = 0.55 * smoothstep(0.50, 0.53, n) + 0.45 * smoothstep(0.66, 0.69, n);
  vec3 col = mix(uDeep * 0.78, uSecondary * 0.74, band * 0.55);
  vec2 g = p * vec2(9.0, 6.0) + vec2(0.0, -uTime * 0.25);
  vec2 id = floor(g), f = fract(g);
  float h = vfxHash21(id);
  vec2 c = vec2(0.25) + 0.5 * vfxHash22(id + 7.1);
  float r = length((f - c) * vec2(1.0, 1.5));
  float aa = max(fwidth(r), 0.02);
  float star = step(0.80, h) * (1.0 - smoothstep(0.07 - aa, 0.07 + aa, r)) * (0.55 + 0.45 * sin(uTime * 5.0 + h * 50.0));
  return mix(col, uCore, clamp(star, 0.0, 1.0) * 0.85);
}

void main() {
  if (vAt.y < uLo || vAt.y > uHi) discard;
  float kind = vData.x;
  if (kind > 2.5) {
    // ---- its glow: added light (no cover), strongest at the line, gone at its edge; flickering a little
    float b = vData.y;
    float flick = 0.85 + 0.15 * vfxNoise2(vec2(vData.z * 3.0 - uTime * 7.0, vData.w));
    float k = (1.0 - b) * (1.0 - b) * uGlow * flick;
    vec3 col = mix(uPrimary, uCore, 0.35 + 0.4 * (1.0 - b)) * k;
    gl_FragColor = vec4(col * uAlpha, 0.0);
    return;
  }
  if (kind < 0.5) {
    // ---- the window: only from the side one walks into it (from behind, what is behind it is seen through it)
    if (gl_FrontFacing) discard;
    vec3 dark = riftDark(vAt);
    vec3 col = dark;
    float inFrom = (1.0 - vData.y) * vData.z * vZip * uSize;        // m from its rim, inward
    if (uLive > 0.5 && uClear > 0.001) {
      vec2 suv = vClip.xy / vClip.w * 0.5 + 0.5;
      vec3 seen = texture2D(tView, suv).rgb;
      // the dark burns away from the line out to the rim, in torn patches; a thin hard seam rides the front (azure,
      // its leading edge white)
      float f = vData.y * 0.46 + vfxFbm3(vAt * vec2(2.3, 1.5) + 11.3) * 0.54;
      float front = uClear * 1.26 - 0.13;
      float aa = max(fwidth(f), 0.003);
      float cleared = 1.0 - smoothstep(front - aa, front + aa, f);
      float going = step(uClear, 0.999);
      float seam = smoothstep(front - aa, front + aa, f) * (1.0 - smoothstep(front + 0.030 - aa, front + 0.030 + aa, f)) * going;
      float lead = smoothstep(front - aa, front + aa, f) * (1.0 - smoothstep(front + 0.009 - aa, front + 0.009 + aa, f)) * going;
      // the cut's own thickness: just inside the rim the place beyond is seen through a thin pane of the water's azure
      float edge = 1.0 - smoothstep(0.0, 0.10, inFrom);
      seen = mix(seen, seen * 0.6 + uPrimary * 0.36, edge * 0.5);
      col = mix(dark, seen, cleared);
      col = mix(col, uPrimary, seam);
      col = mix(col, uCore, lead);
    }
    col += uCore * uFlash * 0.25;
    // its foot melts into the ground it stands in: the two places meet without a line
    float k = clamp(abs(vAt.x) / ${FOOT.x.toFixed(2)}, 0.0, 2.5);
    float ground = mix(uFoot.y, vAt.x < 0.0 ? uFoot.x : uFoot.z, k);
    float a = (uFootOn > 0.5 ? smoothstep(0.0, ${FOOT.soft.toFixed(2)}, vUp - ground) : 1.0) * uAlpha;
    gl_FragColor = vec4(col * a, a);
    return;
  }
  if (kind < 1.5) {
    // ---- the rim: hard bands, the hole's side first: a dark edge (the cut's shadow), the white heart, azure, and a
    // torn outer edge of marine; light racing along it. A line while it is shut: the heart in its middle, brighter
    float b = vData.y, along = vData.z;
    float torn = vfxNoise2(vec2(along * 5.2 - uTime * 0.9, vData.w * 3.1 + 0.37));
    float outer = 0.78 + 0.22 * torn;
    float aa = max(fwidth(b), 0.01);
    if (b > outer + aa) discard;
    float deepW = 0.22 * smoothstep(0.15, 0.7, vZip);
    float run = smoothstep(0.50, 0.62, vfxNoise2(vec2(along * 1.5 - uTime * 2.6, 3.7)));
    vec3 col = uDeep;
    col = mix(col, uCore * (1.0 + 0.3 * uFlash), smoothstep(deepW - aa, deepW + aa, b));
    col = mix(col, mix(uPrimary, uCore, run * 0.7 + (1.0 - vZip) * 0.6), smoothstep(0.54 - aa, 0.54 + aa, b));
    col = mix(col, uSecondary * 1.25, smoothstep(0.82 - aa, 0.82 + aa, b) * vZip);
    float a = (1.0 - smoothstep(outer - aa, outer + aa, b)) * uAlpha;
    gl_FragColor = vec4(col * a, a);
    return;
  }
  // ---- a crack over the air: it runs out from the rim, and is gone from its root after it
  float u = vData.z;
  if (u > uFrHead || u < uFrTail) discard;
  float head = smoothstep(uFrHead - 0.22, uFrHead, u);                // (brightest where it is running)
  vec3 col = mix(uCore, uPrimary, smoothstep(0.30, 0.95, u) * 0.5) * (0.9 + 0.3 * head);
  gl_FragColor = vec4(col * uAlpha, uAlpha);
}
`;

// ---- the light it throws on the ground under it: added, soft, an oval along its foot
const GROUND_VS = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const GROUND_FS = /* glsl */`
precision highp float;
uniform float uGlow;
uniform vec3 uCore, uPrimary;
varying vec2 vUv;
void main() {
  float d = length(vUv);
  float k = (1.0 - smoothstep(0.0, 1.0, d));
  k *= k;
  vec3 col = mix(uPrimary, uCore, k * 0.5) * k * uGlow * 0.55;
  gl_FragColor = vec4(col, 0.0);
}
`;

// ---- its splinters: hard little shards of light thrown out of the line as it parts, falling, gone small (each a
// quad turned to the camera, drawn out along its way while it is fast)
const SHARD_VS = /* glsl */`
attribute vec3 aStart;
attribute vec3 aVel;
attribute vec4 aLife;      // life (s), size (m), delay (s), spin
uniform float uT;
varying vec2 vQ;
varying float vK;
void main() {
  float t = uT - aLife.z;
  if (t < 0.0 || t > aLife.x) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vQ = vec2(0.0); vK = 0.0; return; }
  float drag = 1.0 / (1.0 + 1.6 * t);
  vec3 vel = aVel * drag + vec3(0.0, -5.5 * t, 0.0);
  vec3 p = aStart + aVel * (log(1.0 + 1.6 * t) / 1.6) + vec3(0.0, -2.75 * t * t, 0.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vec3 vv = (modelViewMatrix * vec4(vel, 0.0)).xyz;
  vec2 dir = length(vv.xy) > 1e-4 ? normalize(vv.xy) : vec2(cos(aLife.w), sin(aLife.w));
  float life = t / aLife.x;
  float s = aLife.y * pow(1.0 - life, 0.7);
  float stretch = 1.0 + min(2.2, length(vv) * 0.35);
  vec2 side = vec2(-dir.y, dir.x);
  mv.xy += dir * position.y * s * stretch + side * position.x * s * 0.55;
  gl_Position = projectionMatrix * mv;
  vQ = position.xy;
  vK = 1.0 - life;
}
`;
const SHARD_FS = /* glsl */`
precision highp float;
uniform vec3 uCore, uPrimary;
varying vec2 vQ;
varying float vK;
void main() {
  float r = abs(vQ.x) + abs(vQ.y);                     // a diamond
  float aa = max(fwidth(r), 0.02);
  float a = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
  if (a < 0.01) discard;
  vec3 col = mix(uCore, uPrimary, smoothstep(0.25, 0.7, r));
  gl_FragColor = vec4(col * a, a);
}
`;

// ---- the broken air round it: what lies behind it (its own picture, tSnap: her camera's, uSnapPV) seen through the
// air, bent along the line as it climbs, and through each pane knocked out of line as it parts
const GLASS_VS = /* glsl */`
attribute vec2 aMid;
attribute vec4 aCell;
attribute vec2 aG;
attribute vec2 aW;
varying vec2 vAt;
varying vec2 vMid;
varying vec4 vCell;
varying vec2 vG;
varying vec2 vW;
varying vec3 vWorld;
varying vec3 vAcross;     // the door's way across, in the world (a metre of it)
varying vec3 vUpW;        // and its way up
void main() {
  vAt = position.xy; vMid = aMid; vCell = aCell; vG = aG; vW = aW;
  vec4 w = modelMatrix * vec4(position.xy, 0.0, 1.0);
  vWorld = w.xyz;
  vAcross = (modelMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz;
  vUpW = (modelMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const GLASS_FS = /* glsl */`
precision highp float;
uniform sampler2D tSnap;
uniform mat4 uSnapPV;
uniform float uShimmer, uKnock, uHi, uTime;
uniform vec3 uCore, uPrimary;
varying vec2 vAt;
varying vec2 vMid;
varying vec4 vCell;
varying vec2 vG;
varying vec2 vW;
varying vec3 vWorld;
varying vec3 vAcross;
varying vec3 vUpW;
// what lies behind the door at a point of it (m on the door), as her camera saw it when the picture was taken
vec3 behind(vec2 p) {
  vec3 wp = vWorld + vAcross * (p.x - vAt.x) + vUpW * (p.y - vAt.y);
  vec4 c = uSnapPV * vec4(wp, 1.0);
  vec2 uv = clamp(c.xy / c.w * 0.5 + 0.5, vec2(0.001), vec2(0.999));
  return texture2D(tSnap, uv).rgb;
}
void main() {
  if (vG.x < 0.5) {
    // the bend along the line as it climbs: what is behind shifted across it, in waves racing up it, most at the line,
    // none above where it has climbed to
    float across = vG.y;
    float k = uShimmer * (1.0 - smoothstep(0.25, 1.0, abs(across))) * (1.0 - smoothstep(uHi - 0.05, uHi + 0.30, vAt.y));
    if (k < 0.003) discard;
    float wave = sin(vAt.y * 11.0 - uTime * 21.0 + across * 1.7) * 0.65 + sin(vAt.y * 27.0 - uTime * 37.0 + 1.3) * 0.35;
    vec3 col = behind(vAt + vec2(wave * k * ${GLASS.shimmer.toFixed(3)}, 0.0));
    float a = smoothstep(0.0, 0.3, k);
    gl_FragColor = vec4(col * a, a);
    return;
  }
  // a pane: knocked out of line and turned about its middle (wholly at the rim, not at all where its cracks end), what
  // is behind it seen through it moved the same way, its colours split a hair along the move; a crack round it a hard
  // bright line; a thin band of light across it
  float j = uKnock * vW.x;
  if (uKnock < 0.003) discard;
  float t = -vCell.z * j, cs = cos(t), sn = sin(t);
  vec2 q = vAt - vCell.xy * j - vMid;
  vec2 s = vMid + vec2(cs * q.x - sn * q.y, sn * q.x + cs * q.y);
  vec2 sp = (s - vAt) * ${GLASS.split.toFixed(3)};
  vec3 col = vec3(behind(s + sp).r, behind(s).g, behind(s - sp).b);
  float band = fract(dot(vAt - vMid, vec2(0.83, 0.56)) * 1.6 + vCell.w * 7.0);
  float bw = max(fwidth(band), 0.002);
  float sheen = smoothstep(0.0, bw, band) * (1.0 - smoothstep(0.055 - bw, 0.055 + bw, band));
  col += mix(uPrimary, uCore, 0.5) * sheen * 0.22 * j;
  float e = vG.y, ew = max(fwidth(e), 1e-4);
  float edge = (1.0 - smoothstep(ew * 0.6, ew * 1.6, e)) * vW.y;
  col = mix(col, mix(uPrimary, uCore, 0.7), edge * clamp(uKnock * 2.2, 0.0, 1.0));
  float a = smoothstep(0.0, 0.25, uKnock);
  gl_FragColor = vec4(col * a, a);
}
`;

function buildShards() {
  const rnd = seeded(37);
  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  base.setIndex([0, 1, 2, 0, 2, 3]);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.getAttribute('position'));
  const start = new Float32Array(SHARDS * 3), vel = new Float32Array(SHARDS * 3), life = new Float32Array(SHARDS * 4);
  for (let i = 0; i < SHARDS; i++) {
    const side = i % 2 ? 1 : -1, y = 0.25 + rnd() * (H - 0.8);
    start.set([chainAt(SPINE, y) + side * 0.04, y, 0], i * 3);
    const out = 1.0 + rnd() * 2.8;                                          // out to its side, a little up, toward her
    vel.set([side * out, 0.4 + rnd() * 1.8 + (y - YC) * 0.25, -(0.2 + rnd() * 0.9)], i * 3);
    const big = rnd() < 0.15;
    life.set([0.45 + rnd() * 0.55, big ? 0.055 + rnd() * 0.03 : 0.022 + rnd() * 0.026, rnd() * 0.12, rnd() * 6.28], i * 4);
  }
  geo.setAttribute('aStart', new THREE.InstancedBufferAttribute(start, 3));
  geo.setAttribute('aVel', new THREE.InstancedBufferAttribute(vel, 3));
  geo.setAttribute('aLife', new THREE.InstancedBufferAttribute(life, 4));
  geo.instanceCount = SHARDS;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, YC, 0), 6.0);
  return geo;
}

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOut = (u) => 1 - (1 - u) * (1 - u) * (1 - u);
const easeBack = (u) => { const c = 1.25, x = u - 1; return 1 + (c + 1) * x * x * x + c * x * x; };      // a little past, and back
const toVec = (v, out) => (Array.isArray(v) ? out.set(v[0], v[1], v[2]) : out.copy(v));

// (a door's window while another door's view is drawn: its picture not read, its window its dark)
const BLANK = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
BLANK.needsUpdate = true;

export function createVfxRiftDoor({ heightAt = null, viewScale = 0.6, hdr = false, view: shared = null } = {}) {
  const object = new THREE.Group();
  object.name = 'vfx-rift-door';
  const P = VFX_PALETTES.water;
  const colours = {
    uCore: { value: new THREE.Vector3(...P.core) }, uPrimary: { value: new THREE.Vector3(...P.primary) },
    uSecondary: { value: new THREE.Vector3(...P.secondary) }, uDeep: { value: new THREE.Vector3(...P.deep) },
  };

  // what is seen through it: the scene from her camera carried to the far side (a pair shares one: shared)
  const view = shared || new THREE.WebGLRenderTarget(4, 4, {
    type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: 4,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, stencilBuffer: false,
  });
  const viewCam = new THREE.PerspectiveCamera();
  viewCam.matrixAutoUpdate = false;
  viewCam.matrixWorldAutoUpdate = false;      // (its matrices are written here, from her camera's)
  // what lies behind the broken air round it: her own camera's view beyond its plane, at half the screen's resolution
  const snap = new THREE.WebGLRenderTarget(4, 4, {
    type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, stencilBuffer: false,
  });
  const snapCam = new THREE.PerspectiveCamera();
  snapCam.matrixAutoUpdate = false;
  snapCam.matrixWorldAutoUpdate = false;

  const uniforms = {
    tView: { value: view.texture },
    uTime: { value: 0 }, uOpen: { value: 0 }, uOver: { value: 1 }, uLo: { value: Y0 }, uHi: { value: Y0 },
    uClear: { value: 0 }, uLive: { value: 1 }, uFrHead: { value: 0 }, uFrTail: { value: 0 }, uFlash: { value: 0 }, uGlow: { value: 0 }, uSize: { value: 1 },
    uFoot: { value: new THREE.Vector3() }, uFootOn: { value: 1 }, uAlpha: { value: 1 },
    ...colours,
  };
  const mesh = new THREE.Mesh(buildGeometry(), new THREE.ShaderMaterial({
    uniforms, vertexShader: RIFT_VS, fragmentShader: RIFT_FS, side: THREE.DoubleSide, depthTest: true, ...VFX_PREMUL_BLEND,
  }));
  mesh.frustumCulled = false;      // (its corners are moved in its shader; it is hidden when there is none)
  mesh.renderOrder = 10;
  mesh.visible = false;
  const groundU = { uGlow: { value: 0 }, ...colours };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(GROUND.w, GROUND.d), new THREE.ShaderMaterial({
    uniforms: groundU, vertexShader: GROUND_VS, fragmentShader: GROUND_FS, depthTest: true, ...VFX_PREMUL_BLEND,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  ground.renderOrder = 9;
  ground.visible = false;
  const shardU = { uT: { value: 0 }, ...colours };
  const shards = new THREE.Mesh(buildShards(), new THREE.ShaderMaterial({
    uniforms: shardU, vertexShader: SHARD_VS, fragmentShader: SHARD_FS, side: THREE.DoubleSide, depthTest: true, ...VFX_PREMUL_BLEND,
  }));
  shards.frustumCulled = false;
  shards.renderOrder = 11;
  shards.visible = false;
  // the broken air round it (drawn before its light on the ground and its tear, which lie over it)
  const glassU = { tSnap: { value: snap.texture }, uSnapPV: { value: new THREE.Matrix4() }, uShimmer: { value: 0 }, uKnock: { value: 0 },
    uHi: uniforms.uHi, uTime: uniforms.uTime, uCore: colours.uCore, uPrimary: colours.uPrimary };
  const glass = new THREE.Mesh(buildGlass(), new THREE.ShaderMaterial({
    uniforms: glassU, vertexShader: GLASS_VS, fragmentShader: GLASS_FS, side: THREE.DoubleSide, depthTest: true, ...VFX_PREMUL_BLEND,
  }));
  glass.renderOrder = 8;
  glass.visible = false;
  object.add(glass, ground, mesh, shards);

  // ---- where it stands, and its state
  const at = new THREE.Vector3(), to = new THREE.Vector3();
  const nrm = new THREE.Vector3(0, 0, 1), right = new THREE.Vector3(1, 0, 0), nrmTo = new THREE.Vector3(0, 0, 1);
  const M = new THREE.Matrix4(), turnM = new THREE.Matrix4(), tmpM = new THREE.Matrix4();
  let yaw = 0, toYaw = 0, turn = 0;
  let phase = '', t = 0, tOpen = 0, tSweep = 0, tShut = 0, tSplit = -1, shutFrom = { open: 1, clear: 1, hi: H };
  let said = {};
  let live = true, seen = true;      // her camera is before its face; it is on the screen
  let back = 0;                      // m its plane has come back from where it stood (the sweep)
  let grow = 0;                      // 0..1 of the sweep's growing and centring
  let sCam = -5;                     // her camera before its plane (m; negative: before its face)
  const camAt = new THREE.Vector2(); // her camera on the door (m right of its middle line, m over its foot)
  const rel = new THREE.Vector3(), plane = new THREE.Plane(), planeAt = new THREE.Vector3();
  const corner = new THREE.Vector4(), inv = new THREE.Matrix4(), rectM = new THREE.Matrix4(), ray = new THREE.Ray(), hit = new THREE.Vector3();
  let covers = false;                // the window fills her whole screen (the sweep's end): nothing but it need be drawn
  let rushing = false;               // the sweep, well on its way to her camera: drawn over everything, its foot whole
  let share = 0;                     // how much of her screen the window's rectangle takes (0..1)
  let keep = false;                  // once she is through, it stands where it was, open (a pair's)
  let hold = RIFT_TIME.hold;         // s it stays open when nobody comes
  let alpha = 1;                     // how much of it is drawn
  let wide = false;                  // opened already open (no crack, no parting, no broken air)
  let glassOn = false, snapTaken = false;      // the air round it is broken (seen); there is a picture of what is behind it
  let liveWas = 1;                   // (its window's state while it is blind)
  const clip = new THREE.Vector4(), q = new THREE.Vector4();
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sphere = new THREE.Sphere();
  const carried = [];
  const api = { object, onBeat: null };
  const beat = (name, data) => { if (api.onBeat) api.onBeat(name, data); };

  // a point carried by the door: where it is on the far side
  const mapPoint = (p, out = new THREE.Vector3()) => out.copy(p).applyMatrix4(M);

  function place() {
    // (the sweep: come back toward the camera, grown about its middle, its middle brought to where the camera is)
    const s = 1 + (SWEEP.scale - 1) * grow;
    const cx = camAt.x * grow, cy = YC + (camAt.y - YC) * grow;
    mesh.position.copy(at).addScaledVector(nrm, -back).addScaledVector(right, cx);
    mesh.position.y += cy - YC * s;
    mesh.rotation.set(0, yaw, 0);
    mesh.scale.set(s, s, 1);
    uniforms.uSize.value = s;
    mesh.updateMatrixWorld(true);
    // the ground under it, to its left, at its middle and to its right
    const mx = mesh.position.x, mz = mesh.position.z, d = FOOT.x * s;
    if (heightAt) uniforms.uFoot.value.set(heightAt(mx - right.x * d, mz - right.z * d), heightAt(mx, mz), heightAt(mx + right.x * d, mz + right.z * d));
    else uniforms.uFoot.value.setScalar(at.y);
  }

  function hide() {
    phase = ''; covers = false; rushing = false;
    mesh.material.depthTest = true; uniforms.uFootOn.value = 1;
    mesh.visible = false; ground.visible = false; shards.visible = false; glass.visible = false; glassOn = false;
    back = 0; grow = 0; tSplit = -1;
    uniforms.uOpen.value = 0; uniforms.uClear.value = 0; uniforms.uFlash.value = 0; uniforms.uGlow.value = 0; groundU.uGlow.value = 0;
    glassU.uShimmer.value = 0; glassU.uKnock.value = 0;
  }

  // wide open where it stands, as it is once it has opened (a pair's far door, and a kept one once she is through it)
  function stand() {
    phase = 'open'; tOpen = 0; covers = false; rushing = false; back = 0; grow = 0;
    live = false; seen = false; share = 0;                             // (until its next update: her camera may be elsewhere now)
    mesh.material.depthTest = true; uniforms.uFootOn.value = 1;
    uniforms.uOpen.value = 1; uniforms.uOver.value = 1; uniforms.uClear.value = 1; uniforms.uFlash.value = 0;
    uniforms.uLo.value = Y0; uniforms.uHi.value = H + 0.02;
    uniforms.uGlow.value = 0.35; groundU.uGlow.value = 0.4 * alpha;
    place();
  }

  function open({ at: a, yaw: y = 0, to: b, toYaw: ty = y, wide: w = false, hold: h = RIFT_TIME.hold }) {
    toVec(a, at); toVec(b, to);
    yaw = y; toYaw = ty; turn = toYaw - yaw;
    nrm.set(Math.sin(yaw), 0, Math.cos(yaw));
    right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    nrmTo.set(Math.sin(toYaw), 0, Math.cos(toYaw));
    // the door's move: from `at` to `to`, turned by `turn`
    M.makeTranslation(-at.x, -at.y, -at.z).premultiply(turnM.makeRotationY(turn)).premultiply(tmpM.makeTranslation(to.x, to.y, to.z));
    phase = 'opening'; t = 0; tOpen = 0; said = {}; tSplit = -1;
    back = 0; grow = 0;
    uniforms.uOpen.value = 0; uniforms.uOver.value = 1; uniforms.uClear.value = 0;
    uniforms.uLo.value = Y0; uniforms.uHi.value = Y0;
    uniforms.uFrHead.value = 0; uniforms.uFrTail.value = 0; uniforms.uFlash.value = 0; uniforms.uGlow.value = 0;
    mesh.visible = true;
    // its light on the ground and its splinters stand where it opened (they do not come with the sweep)
    const gy = heightAt ? Math.max(heightAt(at.x, at.z), heightAt(at.x - right.x, at.z - right.z), heightAt(at.x + right.x, at.z + right.z)) : at.y;
    ground.position.set(at.x, gy + 0.03, at.z);
    ground.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ');      // (laid flat, then turned with it)
    ground.visible = true; groundU.uGlow.value = 0;
    shards.position.copy(at); shards.rotation.set(0, yaw, 0); shards.visible = false;
    glass.position.copy(at); glass.rotation.set(0, yaw, 0); glass.updateMatrixWorld(true);
    glass.visible = false; glassOn = false; snapTaken = false; glassU.uShimmer.value = 0; glassU.uKnock.value = 0;
    keep = false; hold = h; wide = !!w; alpha = 1; uniforms.uAlpha.value = 1;
    if (wide) { said = { crack: true, split: true }; stand(); return; }      // (simply there: no beat)
    place();
  }

  function shut() {
    if (phase !== 'open' && phase !== 'opening') return false;
    shutFrom = { open: uniforms.uOpen.value, clear: uniforms.uClear.value, hi: uniforms.uHi.value };
    phase = 'shut'; tShut = 0;
    uniforms.uOver.value = 1;
    beat('shut');
    return true;
  }

  function through(swept) {
    const m = M.clone();
    if (keep) stand(); else hide();                                    // (a pair's: it stays where it was, open)
    beat('through', { map: (p, out = new THREE.Vector3()) => out.copy(p).applyMatrix4(m), matrix: m, turn, swept });
    if (!keep) beat('gone');
  }

  // Her feet now and a frame ago: did she walk into its face? Then it takes her
  function enter(pos, prev = null, follow = true) {
    if (!api.passable) return false;
    const px = pos.x - at.x, pz = pos.z - at.z;
    const s = px * nrm.x + pz * nrm.z, lx = px * right.x + pz * right.z, up = pos.y - at.y;
    let sWas = s, lxWas = lx;
    if (prev) { const qx = prev.x - at.x, qz = prev.z - at.z; sWas = qx * nrm.x + qz * nrm.z; lxWas = qx * right.x + qz * right.z; }
    if (up < -1.2 || up > ENTER.tall) return false;
    if (sWas >= 0.05 || s < sWas - 1e-4) return false;                  // (from behind it, or backing away: no)
    const lo = chainAt(LEFT, ENTER.hip) - ENTER.margin, hi = chainAt(RIGHT, ENTER.hip) + ENTER.margin;
    let inside = s >= -ENTER.before && s <= ENTER.after && lx >= lo && lx <= hi;
    if (!inside && sWas < 0 && s > ENTER.after) {                       // (through it in one step: a blink)
      const f = sWas / (sWas - s), l = lxWas + (lx - lxWas) * f;
      inside = l >= lo && l <= hi;
    }
    if (!inside) return false;
    if (!follow || sCam > -0.8) { through(false); return true; }        // (no camera to bring through its face: at once)
    phase = 'sweep'; tSweep = 0;
    beat('take');
    return true;
  }

  function update(dt, camera) {
    if (!phase) return;
    const T = RIFT_TIME, u = uniforms;
    camera.updateMatrixWorld();
    u.uTime.value += dt;
    rel.subVectors(camera.position, at);
    sCam = rel.dot(nrm);
    camAt.set(rel.dot(right), rel.y);
    if (tSplit >= 0) tSplit += dt;

    if (phase === 'opening') {
      t += dt;
      if (t >= T.crack && !said.crack) { said.crack = true; beat('crack', { at: at.clone() }); }
      const climb = easeOut(clamp01((t - T.crack) / T.climb));
      u.uHi.value = Y0 + (H - Y0 + 0.02) * climb;
      u.uLo.value = Y0;
      // the line brightens as it climbs, flares as it parts, and settles to a soft glow round the open rim
      u.uGlow.value = t < T.split ? 0.4 + 1.0 * climb : 1.4 * Math.max(0, 1 - (t - T.split) / 0.55) + 0.35;
      groundU.uGlow.value = t < T.split ? 0.5 * climb : 0.4 + 0.9 * Math.max(0, 1 - (t - T.split) / 0.6);
      if (t >= T.split) {
        if (!said.split) { said.split = true; tSplit = 0; shards.visible = true; beat('split', { at: at.clone() }); }
        const k = easeBack(clamp01((t - T.split) / T.widen));
        u.uOpen.value = Math.min(1, k); u.uOver.value = Math.max(1, k);
        u.uClear.value = clamp01((t - T.split - T.clearFrom) / T.clear);
        u.uFlash.value = Math.max(0, 1 - (t - T.split) / 0.16);
        if (t >= T.split + T.widen) { phase = 'open'; tOpen = 0; u.uOpen.value = 1; u.uOver.value = 1; u.uClear.value = 1; u.uFlash.value = 0; beat('open'); }
      }
    } else if (phase === 'open') {
      tOpen += dt;
      u.uGlow.value = 0.35 + 0.05 * Math.sin(u.uTime.value * 3.0);
      groundU.uGlow.value = 0.4 * alpha;
      if (tOpen >= hold) shut();
    } else if (phase === 'sweep') {
      // its plane runs back over her to her camera, faster as it comes; the opening grows, tears a little wider, and
      // centres on the camera
      tSweep += dt;
      const w = clamp01(tSweep / T.sweep);
      u.uOpen.value = 1; u.uClear.value = 1; u.uFlash.value = 0; u.uHi.value = H + 0.02;
      u.uOver.value = 1 + SWEEP.wider * w * w;
      u.uGlow.value = 0.35 * (1 - w);
      groundU.uGlow.value = 0.4 * (1 - w);
      grow = w * w * (3 - 2 * w);
      back = Math.max(back, Math.pow(w, 1.6) * (-sCam + SWEEP.past));
      // well on its way to her camera, it is drawn over everything (the ground right before the camera no longer
      // stands in front of it) and its foot is whole: it fills the screen a few frames sooner (rift.covers)
      rushing = grow > 0.2;
      mesh.material.depthTest = !rushing;
      u.uFootOn.value = rushing ? 0 : 1;
      if (back >= -sCam - SWEEP.near || w >= 1) { through(true); return; }
    } else if (phase === 'shut') {
      // the dark comes back from the rim in, it shuts to a line, and the line draws in to its middle and is gone
      tShut += dt;
      const w = clamp01(tShut / T.shut);
      u.uClear.value = shutFrom.clear * (1 - clamp01(w / 0.34));
      u.uOpen.value = shutFrom.open * (1 - easeOut(clamp01((w - 0.10) / 0.46)));
      const d0 = clamp01((w - 0.46) / 0.54), draw = d0 * d0 * (3 - 2 * d0), hi = shutFrom.hi;
      u.uLo.value = Y0 + (YC - Y0) * draw;
      u.uHi.value = hi - (hi - YC) * draw;
      u.uFlash.value = 0;
      u.uGlow.value = 0.35 + 0.6 * Math.sin(Math.PI * clamp01((w - 0.3) / 0.7));
      groundU.uGlow.value = 0.4 * (1 - w);
      if (w >= 1) { hide(); beat('gone'); return; }
    }
    // its cracks run out as it parts, and fade from their roots
    if (tSplit >= 0) {
      u.uFrHead.value = clamp01(tSplit / 0.12) * 1.001;
      u.uFrTail.value = clamp01((tSplit - 0.25) / (T.cracks - 0.25)) * 1.002;
      shardU.uT.value = tSplit;
      if (tSplit > 1.3) shards.visible = false;
    } else { u.uFrHead.value = 0; u.uFrTail.value = 0; }
    // the air round it: bent along the line as it climbs; broken as it parts, knocked out of line at once, settling back
    // as its cracks fade (a little shiver in it as it settles)
    let sh = 0, kn = 0;
    if (!wide && phase === 'opening' && t >= T.crack) sh = t < T.split ? clamp01((t - T.crack) / T.climb) : Math.max(0, 1 - (t - T.split) / 0.15);
    if (!wide && tSplit >= 0) {
      const rise = clamp01(tSplit / GLASS.rise), s0 = clamp01((tSplit - 0.18) / (GLASS.settle - 0.18));
      kn = rise * rise * (3 - 2 * rise) * (1 - s0 * s0 * (3 - 2 * s0)) * (1 + 0.16 * Math.sin(tSplit * 31) * Math.exp(-tSplit * 5));
    }
    glassU.uShimmer.value = sh; glassU.uKnock.value = kn;
    u.uAlpha.value = alpha;
    place();

    covers = phase === 'sweep' && coversScreen(camera);
    // seen from before its face, and on the screen? (else its window is its dark, and no second view is drawn)
    live = sCam + back < -0.02;
    u.uLive.value = live ? 1 : 0;
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pv);
    sphere.center.set(0, YC, 0).applyMatrix4(mesh.matrixWorld);
    sphere.radius = 2.8 * mesh.scale.x;
    seen = frustum.intersectsSphere(sphere);
    const r = windowRect(camera);
    share = covers ? 1 : (r.x1 - r.x0) * (r.y1 - r.y0) / 4;
    // the broken air is drawn while it is broken and seen from before its face (its picture is of what lies beyond)
    sphere.center.set(0, YC + 0.4, 0).applyMatrix4(glass.matrixWorld);
    sphere.radius = 3.6;
    glassOn = (sh > 0.003 || kn > 0.003) && sCam < -0.3 && frustum.intersectsSphere(sphere);
    glass.visible = glassOn && snapTaken;
  }

  // The window's rectangle on her screen (NDC, -1..1), padded, the whole screen when a corner of it is behind her camera.
  // Its corners: the widest it opens (and a little), from its foot to its top
  const rect = { x0: -1, y0: -1, x1: 1, y1: 1 };
  function windowRect(camera) {
    const ox = 1.25 * Math.max(1, uniforms.uOver.value);                     // (its widest, torn wider as it rushes)
    return screenRect(camera, mesh.matrixWorld, -ox, ox, Y0, H + 0.1, rect);
  }
  // a rectangle on the door (m: x0..x1 across, y0..y1 up, on it as `matrix` places it), on her screen (NDC), padded
  function screenRect(camera, matrix, ax, bx, ay, by, out) {
    rectM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(matrix);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, behind = false;
    for (const [x, y] of [[ax, ay], [bx, ay], [ax, by], [bx, by], [ax, YC], [bx, YC]]) {
      corner.set(x, y, 0, 1).applyMatrix4(rectM);
      if (corner.w <= 0.05) { behind = true; break; }
      const nx = corner.x / corner.w, ny = corner.y / corner.w;
      x0 = Math.min(x0, nx); x1 = Math.max(x1, nx); y0 = Math.min(y0, ny); y1 = Math.max(y1, ny);
    }
    if (behind) { out.x0 = -1; out.y0 = -1; out.x1 = 1; out.y1 = 1; return out; }
    out.x0 = Math.max(-1, x0 - 0.04); out.y0 = Math.max(-1, y0 - 0.04); out.x1 = Math.min(1, x1 + 0.04); out.y1 = Math.min(1, y1 + 0.04);
    if (out.x1 - out.x0 < 0.02) { out.x0 = Math.max(-1, out.x0 - 0.01); out.x1 = Math.min(1, out.x1 + 0.01); }
    if (out.y1 - out.y0 < 0.02) { out.y0 = Math.max(-1, out.y0 - 0.01); out.y1 = Math.min(1, out.y1 + 0.01); }
    return out;
  }
  // a camera's frustum narrowed to a rectangle of the screen (NDC): what is not in it is not drawn at all (three's
  // culling, the level's and the grass's go by it); drawn into that part of the picture (renderInto)
  function narrow(cam, r) {
    const e = cam.projectionMatrix.elements, cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, hx = (r.x1 - r.x0) / 2, hy = (r.y1 - r.y0) / 2;
    e[0] /= hx; e[8] = (e[8] + cx) / hx; e[5] /= hy; e[9] = (e[9] + cy) / hy;
  }
  // its near plane laid on a plane of the world (an oblique near plane: http://www.terathon.com/code/oblique.html, as
  // three.js' Reflector does it): nothing on this side of it is drawn. The plane's normal points the way that is kept
  function obliqueNear(cam, normal, point) {
    plane.setFromNormalAndCoplanarPoint(normal, point).applyMatrix4(cam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = cam.projectionMatrix.elements;
    q.x = (Math.sign(clip.x) + e[8]) / e[0];
    q.y = (Math.sign(clip.y) + e[9]) / e[5];
    q.z = -1.0;
    q.w = (1.0 + e[10]) / e[14];
    clip.multiplyScalar(2.0 / clip.dot(q));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1.0; e[14] = clip.w;
  }
  // the scene from `cam` into that part of `target` that the rectangle r is of the screen, with things hidden for it
  function renderInto(renderer, scene, cam, target, r, hidden) {
    const W = target.width, Hh = target.height;
    const px0 = Math.max(0, Math.floor((r.x0 + 1) / 2 * W)), py0 = Math.max(0, Math.floor((r.y0 + 1) / 2 * Hh));
    const px1 = Math.min(W, Math.ceil((r.x1 + 1) / 2 * W)), py1 = Math.min(Hh, Math.ceil((r.y1 + 1) / 2 * Hh));
    if (px1 - px0 < 1 || py1 - py0 < 1) return false;                   // (none of it on the screen)
    target.viewport.set(px0, py0, px1 - px0, py1 - py0);
    target.scissor.copy(target.viewport);
    target.scissorTest = true;
    const shown = hidden.map((o) => o.visible);
    for (const o of hidden) o.visible = false;
    const self = object.visible;
    object.visible = false;
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.clear(true, true, false);
    renderer.render(scene, cam);
    renderer.setRenderTarget(was);
    object.visible = self;
    hidden.forEach((o, i) => { o.visible = shown[i]; });
    return true;
  }
  // Does the window, as it sweeps over her camera, fill the whole screen? (each corner of the screen seen through it,
  // well inside its rim and above where its foot melts into the ground): then nothing else need be drawn
  function coversScreen(camera) {
    inv.copy(mesh.matrixWorld).invert();
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ray.origin.setFromMatrixPosition(camera.matrixWorld);
      ray.direction.set(sx, sy, 0.5).unproject(camera).sub(ray.origin).normalize();
      ray.origin.applyMatrix4(inv); ray.direction.transformDirection(inv);      // (into the door's own space: its plane is z = 0)
      if (Math.abs(ray.direction.z) < 1e-5) return false;
      const k = -ray.origin.z / ray.direction.z;
      if (!(k > 0)) return false;
      const lx = ray.origin.x + ray.direction.x * k, ly = ray.origin.y + ray.direction.y * k;
      if (ly < (rushing ? Y0 + 0.1 : 0.5) || ly > H - 0.3) return false;
      const mid = chainAt(SPINE, ly), over = uniforms.uOver.value;               // (torn wider as it rushes: uOver)
      if (lx < mid + (chainAt(LEFT, ly) - mid) * over + 0.12 || lx > mid + (chainAt(RIGHT, ly) - mid) * over - 0.12) return false;
      if (rushing) continue;                                                     // (drawn over everything, its foot whole)
      hit.set(lx, ly, 0).applyMatrix4(mesh.matrixWorld);
      if (heightAt && hit.y - heightAt(hit.x, hit.z) < FOOT.soft + 0.1) return false;
    }
    return true;
  }

  // The second view: the scene from her camera carried by the door, nothing nearer than the far side's plane.
  //   carry    her root (or a list: her and what goes with her, each a child of the scene): while the door passes
  //            over her she is drawn where she will be (the sweep only)
  //   onView   (viewCam, map): just before it is drawn; onDone: just after
  function renderView(renderer, scene, camera, { carry = null, onView = null, onDone = null, hide: hidden = [] } = {}) {
    if (!api.needsView) return false;
    camera.updateMatrixWorld();
    viewCam.fov = camera.fov; viewCam.aspect = camera.aspect; viewCam.near = camera.near; viewCam.zoom = camera.zoom;
    viewCam.far = rushing ? camera.far : camera.far * VIEW_FAR;            // (no oblique near plane while it rushes: her camera's own)
    viewCam.updateProjectionMatrix();
    // only the part of the screen the window covers is drawn (its corners as her camera sees them, with room to spare):
    // the view's frustum narrowed to it, and of the picture only those pixels
    const r = windowRect(camera);
    narrow(viewCam, r);
    viewCam.matrixWorld.multiplyMatrices(M, camera.matrixWorld);
    viewCam.matrixWorldInverse.copy(viewCam.matrixWorld).invert();
    viewCam.matrixWorld.decompose(viewCam.position, viewCam.quaternion, viewCam.scale);
    // its near plane laid on the far side's plane. Not as it rushes over her camera: drawn over everything then, its
    // window shows all the place as her camera will see it once through (what stands between there and the far door
    // too: nothing comes into sight only as she arrives), and the ground right before her camera is not cut away
    if (!rushing) obliqueNear(viewCam, nrmTo, planeAt.copy(at).addScaledVector(nrm, -back).applyMatrix4(M));
    viewCam.projectionMatrixInverse.copy(viewCam.projectionMatrix).invert();

    const carrying = phase === 'sweep' ? [].concat(carry || []).filter(Boolean) : [];
    for (let i = 0; i < carrying.length; i++) {
      const o = carrying[i];
      if (!carried[i]) carried[i] = { pos: new THREE.Vector3(), rot: 0 };
      carried[i].pos.copy(o.position); carried[i].rot = o.rotation.y;
      o.position.applyMatrix4(M); o.rotation.y += turn; o.updateMatrixWorld(true);
    }
    if (onView) onView(viewCam, mapPoint);
    renderInto(renderer, scene, viewCam, view, r, hidden);
    if (onDone) onDone();
    for (let i = 0; i < carrying.length; i++) { const o = carrying[i]; o.position.copy(carried[i].pos); o.rotation.y = carried[i].rot; o.updateMatrixWorld(true); }
    return true;
  }

  // What lies behind the broken air round it: her own camera's view, only beyond its plane (an oblique near plane on
  // it: she and what stands before it are not in it), only where the air is broken, at half the screen's resolution.
  // Taken each frame while the line climbs and parts (rift.needsSnap); held once its window has a picture to show
  const glassBox = new THREE.Box3(), snapRect = { x0: -1, y0: -1, x1: 1, y1: 1 };
  let snapShare = 0;
  function renderSnap(renderer, scene, camera, { hide: hidden = [], onView = null, onDone = null } = {}) {
    if (!api.needsSnap) return false;
    camera.updateMatrixWorld();
    snapCam.fov = camera.fov; snapCam.aspect = camera.aspect; snapCam.near = camera.near; snapCam.far = camera.far; snapCam.zoom = camera.zoom;
    snapCam.updateProjectionMatrix();
    // (the picture is read where the screen is: through her camera as it is now, whole)
    glassU.uSnapPV.value.multiplyMatrices(snapCam.projectionMatrix, camera.matrixWorldInverse);
    if (!glass.geometry.boundingBox) glass.geometry.computeBoundingBox();
    glassBox.copy(glass.geometry.boundingBox);
    const r = screenRect(camera, glass.matrixWorld, glassBox.min.x, glassBox.max.x, glassBox.min.y, glassBox.max.y, snapRect);
    narrow(snapCam, r);
    snapCam.matrixWorld.copy(camera.matrixWorld);
    snapCam.matrixWorldInverse.copy(camera.matrixWorldInverse);
    snapCam.matrixWorld.decompose(snapCam.position, snapCam.quaternion, snapCam.scale);
    obliqueNear(snapCam, nrm, at);
    snapCam.projectionMatrixInverse.copy(snapCam.projectionMatrix).invert();
    snapShare = (r.x1 - r.x0) * (r.y1 - r.y0) / 4;
    if (onView) onView(snapCam, snapShare);
    renderInto(renderer, scene, snapCam, snap, r, hidden);
    if (onDone) onDone();
    snapTaken = true;
    glass.visible = glassOn;
    return true;
  }

  function setSize(width, height, pixelRatio = 1) {
    view.setSize(Math.max(2, Math.floor(width * pixelRatio * viewScale)), Math.max(2, Math.floor(height * pixelRatio * viewScale)));
    snap.setSize(Math.max(2, Math.floor(width * pixelRatio * 0.5)), Math.max(2, Math.floor(height * pixelRatio * 0.5)));
  }

  // Its second view's picture made known to the renderer before she first opens one (a phone freezes a moment for it
  // otherwise). Its shaders are made by the page's own warm-up, as long as this object is in the scene by then
  function warm(renderer) {
    const target = renderer.getRenderTarget();
    for (const rt of [view, snap]) { renderer.setRenderTarget(rt); renderer.clear(true, true, false); }
    renderer.setRenderTarget(target);
    renderer.initTexture(BLANK);
  }

  Object.assign(api, {
    open, shut, enter, update, renderView, renderSnap, setSize, warm,
    map: mapPoint,
    clear() { if (phase) { hide(); beat('gone'); } },
    isActive: () => phase !== '',
    // its window its dark this frame (another door's is the one drawn)
    dim() { uniforms.uLive.value = 0; },
    // while another door's view is drawn (this one may be in it): its window dark, its picture (theirs too) not read
    blind(on) {
      if (on) { liveWas = uniforms.uLive.value; uniforms.tView.value = BLANK; uniforms.uLive.value = 0; } else { uniforms.tView.value = view.texture; uniforms.uLive.value = liveWas; }
    },
    view,
  });
  Object.defineProperties(api, {
    phase: { get: () => phase },
    passable: { get: () => phase === 'open' || (phase === 'opening' && t >= RIFT_TIME.pass) },
    needsView: { get: () => phase !== '' && live && seen && uniforms.uClear.value > 0.001 && alpha > 0.01 },
    needsSnap: { get: () => phase === 'opening' && glassOn && uniforms.uClear.value <= 0.001 },
    covers: { get: () => covers && live },
    rushing: { get: () => rushing },
    share: { get: () => (phase && live && seen ? share : 0) },
    sweepT: { get: () => (phase === 'sweep' ? clamp01(tSweep / RIFT_TIME.sweep) : 0) },
    keep: { get: () => keep, set: (v) => { keep = !!v; } },
    hold: { get: () => hold, set: (v) => { hold = v; } },
    alpha: { get: () => alpha, set: (v) => { alpha = clamp01(v); uniforms.uAlpha.value = alpha; if (phase === 'open') groundU.uGlow.value = 0.4 * alpha; } },
    yaw: { get: () => yaw },
    toYaw: { get: () => toYaw },
    at: { get: () => at },
    to: { get: () => to },
    turn: { get: () => turn },
  });
  return api;
}
