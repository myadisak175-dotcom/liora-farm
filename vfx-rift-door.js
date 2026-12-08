/* ==========================================================================
   vfx-rift-door.js  —  เปิดมิติ: a tear in the air she walks through, and what is seen through it is the place it
   leads to, drawn live (vfx-gym.html; 9 Dec 2026)

   Asked for on 9 Dec 2026 with a clip (patch.gg's "the door": "tear a hole in space, walk through"): "อยากทำ สกิล เปิด
   มิติ แบบ เรียลไทม์ แนวๆ นี้อะ". She chose a door to a spot further on in the same map ("ประตูวาร์ปในแมพเดียวกัน"),
   tried in the gym first, the clip's shape in the game's own look ("ปรับเข้าสไตล์ VFX ของเกม": docs/vfx-style.md).

   What is seen, in the clip's four beats:
     crack    a jagged line of light climbs out of the ground (a white heart, the water's azure at its edges)
     split    it parts into a dark slit: shards are thrown out of it (the page's, on the `split` beat) and a few
              cracks run out over the air round it and are gone
     open     the slit opens into a tall cut-crystal shape; the dark inside it burns away from the middle out and the
              place beyond is there, drawn live by a second camera: it moves as her camera moves, as through a window
     through  she touches it: it comes over her and over her camera in one sweep, and she is on the other side. No
              cut: until her camera is through, the picture is the window's, and the window by then is the whole screen
   Nobody comes: it closes by itself (the dark comes back from its rim in, it shuts to a line, the line draws in).

   One job: the tear itself (one mesh, one draw: the window, its rim and the cracks round it), the second view it
   shows, and when each beat comes. It moves nobody and calls no other kit: the page throws the shards on `split` and
   carries her and her camera across on `through` (onBeat).

   How the window works. The door stands at `at`, facing `yaw`, and leads to `to`: everything beyond it is the world
   moved by `offset` = to - at. Before the page draws its frame, renderView() draws the scene once more from her
   camera moved by `offset`, into a target of its own, with everything nearer than the far side's plane cut away (an
   oblique near plane: the camera's own projection, its near plane laid on the door: no clipping plane, so no shader
   is made again). The window's pixels then read that picture at their own place on the screen. One-way: seen from
   behind, the tear is its dark.

   The sweep. A follow camera 5 m behind her would cross the door's plane seconds after she does, and beside or over
   the opening as often as through it. So the door comes to the camera instead: once she touches it, its plane runs
   back over her and on to her camera (RIFT_TIME.sweep s), the opening growing and centring on the camera as it comes.
   While it passes over her she is drawn where she will be (renderView's `carry`: her root moved by `offset` for the
   second view only), so she goes through the window whole. When the plane reaches the camera, `through` is told: the
   page moves her and her camera by `offset` in the same frame, and the picture does not change.

     const rift = createVfxRiftDoor({ heightAt, viewScale });      heightAt(x, z): the ground (its window's foot melts
                                                                    into it: no hard line where the two places meet)
     vfxRoot.add(rift.object);
     rift.setSize(width, height, pixelRatio);            the page's canvas (and again when it changes)
     rift.onBeat = (name, data) => { … };
         'crack'    { at }                       the line leaves the ground
         'split'    { at, right, normal, height } it parts: shards (the page's)
         'open'                                   wide open: she may have gone in a moment before (rift.passable)
         'take'                                   she touched it: it comes over her
         'through'  { offset, swept }             she is through: move her (and, swept or not, her follow camera) by offset
         'shut'                                   nobody came (or shut() was asked): it closes
         'gone'                                   nothing of it is left
     rift.open({ at, yaw, to })                  ground points (Vector3 or [x, y, z]); yaw: the way she will walk through
     rift.shut()                                 close it now (not while it is taking her)
     every frame, once her camera is placed:
       rift.enter(pos, prev, follow)  -> true    her feet now and a frame ago: it takes her if she walked into its face.
                                                 follow false (a free camera): she is through at once, nothing swept
       rift.update(dt, camera)
     in the page's render, before its own picture:
       if (rift.needsView) rift.renderView(renderer, scene, camera, { hide: [vfxRoot], carry: heroRoot })
     rift.phase        '' | 'opening' | 'open' | 'sweep' | 'shut'
     rift.passable     she may go in
     rift.isActive()   something of it is drawn
     rift.offset       to - at (a Vector3; valid while active)
     rift.clear()      gone at once (a stage is switched, a test)
     rift.warm(renderer)     its second view's target made before she first opens one (its shader: the page's own
                             renderer.compile, with this object already in the scene)

   Colours: the water's (VFX_PALETTES.water): no new element is brought in for it. Its cost: one draw of its own, and
   while the window shows (from the split until she is through, or it has shut) the scene's opaque part drawn a second
   time, at `viewScale` of the screen (not at all while it is off the screen or seen from behind).
   ========================================================================== */
import * as THREE from 'three';
import { VFX_NOISE_GLSL, VFX_PALETTES, VFX_PREMUL_BLEND } from './vfx-shader-chunks.js';

// When each part of it comes, s from open() (her cast's press: the page times her move to these)
export const RIFT_TIME = Object.freeze({
  crack: 0.12,        // the line leaves the ground
  climb: 0.22,        // s it takes to climb to its full height (her hand goes up with it)
  split: 0.36,        // it parts
  widen: 0.40,        // s it takes to open wide
  clearFrom: 0.07,    // s after the split that the dark begins to burn away
  clear: 0.30,        // s that takes
  pass: 0.60,         // she may go in (it is open wide enough by then)
  hold: 7.0,          // s it stays open, from wide open, when nobody comes
  sweep: 0.36,        // s it takes to come over her and her camera
  shut: 0.32,         // s it takes to close
});

// Its shape (m, from the ground point it stands on): a tall shard, cut in facets, a little to one side at its top.
// Two chains of corners up its sides ([y, x]), and the line it opens from and shuts to (the crack: a jagged spine).
const Y0 = -0.30, H = 3.95, YC = 1.85;      // its foot (in the ground), its top, the height of its middle
const LEFT = [[Y0, 0.00], [0.10, -0.46], [0.55, -0.60], [1.05, -0.88], [1.50, -0.78], [1.95, -1.04], [2.50, -0.74], [2.85, -0.80], [3.35, -0.40], [H, 0.10]];
const RIGHT = [[Y0, 0.00], [0.20, 0.44], [0.70, 0.66], [1.25, 0.74], [1.65, 1.02], [2.20, 0.90], [2.60, 0.60], [3.10, 0.52], [3.60, 0.22], [H, 0.10]];
const SPINE = [[Y0, 0.00], [0.40, 0.07], [0.90, -0.05], [1.50, 0.09], [2.10, -0.06], [2.70, 0.08], [3.30, 0.00], [H, 0.10]];
const RIM_W = 0.085;        // m: its rim when open
const CRACK_W = 0.030;      // m: each half of the line it opens from
const ZIP = 0.55;           // how much later its ends part than its middle
// The cracks that run out over the air as it parts: [height of its root, side (-1 left, 1 right), angle from straight
// out (rad, up positive), length (m)]. Few, and gone in half a second
const FRACTURES = [[0.62, -1, -0.35, 0.50], [1.95, -1, 0.20, 0.78], [2.86, -1, 0.75, 0.46], [3.36, -1, 1.05, 0.34],
  [1.66, 1, 0.10, 0.82], [2.62, 1, 0.55, 0.52], [0.72, 1, -0.40, 0.44]];
const FRACTURE_W = 0.028;   // m: half its width at its root (it ends in a point)
// She walks into its face: within this of its middle line, from this far before its plane
const ENTER = { half: 0.64, before: 0.55, after: 0.45, tall: 2.4 };
const SWEEP = { scale: 3.2, past: 0.6, near: 0.30 };      // how big it grows as it comes; how far past the camera it aims; the camera is through this far before it
const VIEW_FAR = 8;         // the second view sees this many times as far (an oblique near plane tilts the far one)
const FOOT = { soft: 0.30, x: 1.2 };      // m over the ground that its window melts into it; the ground is read this far to each side of its middle (m, at its own size)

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

// One geometry: the window (kind 0), its rim (kind 1) and the cracks round it (kind 2)
//   position   where the corner is when it is wide open (x, y; z 0)
//   aSpine     the line's x at the corner's height: closed, every corner is there
//   aData      kind; then window: 1 at its edge .. 0 on the line, the half width there (m), -
//                         rim: 0 its inner edge .. 1 its outer, the way along it (m), its side (-1, 1)
//                         crack: -, 0 at its root .. 1 at its point, -
//   aNrm       rim: the way out from the window there (the corner's mitre in its length); crack: the corner from its root
function buildGeometry() {
  const ys = new Set();
  for (const c of [LEFT, RIGHT, SPINE]) for (const p of c) ys.add(+p[0].toFixed(4));
  for (let y = Y0; y < H; y += 0.12) ys.add(+y.toFixed(4));
  const rows = [...ys].sort((a, b) => a - b);
  const pos = [], spine = [], data = [], nrm = [], index = [];
  const push = (x, y, sx, k, a, b, c, nx = 0, ny = 0) => { pos.push(x, y, 0); spine.push(sx); data.push(k, a, b, c); nrm.push(nx, ny); return pos.length / 3 - 1; };

  // the window: two strips, from the line out to each side
  let prev = null;
  for (const y of rows) {
    const sx = chainAt(SPINE, y), xl = chainAt(LEFT, y), xr = chainAt(RIGHT, y);
    const row = [push(xl, y, sx, 0, 1, sx - xl, 0), push(sx, y, sx, 0, 0, sx - xl, 0), push(sx, y, sx, 0, 0, xr - sx, 0), push(xr, y, sx, 0, 1, xr - sx, 0)];
    if (prev) index.push(prev[0], prev[1], row[1], prev[0], row[1], row[0], prev[2], prev[3], row[3], prev[2], row[3], row[2]);
    prev = row;
  }
  // its rim: a strip up each side, its outer edge set out along the corner's mitre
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
      const pair = [push(x, y, sx, 1, 0, along, side, mx * mitre, my * mitre), push(x, y, sx, 1, 1, along, side, mx * mitre, my * mitre)];
      if (last) index.push(last[0], last[1], pair[1], last[0], pair[1], pair[0]);
      last = pair;
    }
  }
  // the cracks: each a strip of three stretches with one bend, from a point on the rim out to a point
  for (const [y, side, ang, len] of FRACTURES) {
    const chain = side < 0 ? LEFT : RIGHT, x = chainAt(chain, y), sx = chainAt(SPINE, y);
    const bend = ang + (side * y * 7.3 % 1 - 0.5) * 0.9;                 // (each bends its own way)
    const pts = [[0, 0], [Math.cos(ang) * len * 0.5, Math.sin(ang) * len * 0.5]];
    pts.push([pts[1][0] + Math.cos(bend) * len * 0.28, pts[1][1] + Math.sin(bend) * len * 0.28]);
    pts.push([pts[2][0] + Math.cos(ang) * len * 0.22, pts[2][1] + Math.sin(ang) * len * 0.22]);
    let last = null;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / tl, ty = (b[1] - a[1]) / tl;
      const u = i / (pts.length - 1), w = FRACTURE_W * (1 - u);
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
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, YC, 0), 2.6);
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
  if (aData.x > 1.5) {
    p += aNrm;                                              // a crack: carried on the rim's corner it runs from
  } else if (aData.x > 0.5) {
    // the rim: straight out to the sides while it is a line, along its corners once it is open; to a point at its ends
    vec2 n = normalize(mix(vec2(aData.w, 0.0), aNrm, zip));
    float w = mix(${CRACK_W.toFixed(3)}, ${RIM_W.toFixed(3)} * mix(1.0, length(aNrm), zip), zip);
    w *= smoothstep(0.0, 0.34, y - uLo) * smoothstep(0.0, 0.34, uHi - y);
    p += n * (w * aData.y);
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
uniform float uTime, uLo, uHi, uClear, uLive, uFrHead, uFrTail, uFlash, uSize;
uniform vec3 uCore, uPrimary, uSecondary, uDeep;
uniform vec3 uFoot;      // the ground's height under it: to its left, at its middle, to its right
varying vec4 vData;
varying vec4 vClip;
varying vec2 vAt;
varying float vZip;
varying float vUp;
${VFX_NOISE_GLSL}

// the dark between the two places: the palette's deep, a few slow bands of its marine rising through it (hard steps)
vec3 riftDark(vec2 p) {
  float n = vfxFbm3(p * vec2(1.3, 0.75) + vec2(0.0, -uTime * 0.32));
  float band = 0.55 * smoothstep(0.50, 0.53, n) + 0.45 * smoothstep(0.66, 0.69, n);
  return mix(uDeep * 0.82, uSecondary * 0.78, band * 0.6);
}

void main() {
  if (vAt.y < uLo || vAt.y > uHi) discard;
  float kind = vData.x;
  if (kind < 0.5) {
    // ---- the window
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
      // the cut's own thickness: just inside the rim the place beyond is seen through the water's azure
      float edge = 1.0 - smoothstep(0.0, 0.11, inFrom);
      seen = mix(seen, seen * 0.55 + uPrimary * 0.42, edge * 0.55);
      col = mix(dark, seen, cleared);
      col = mix(col, uPrimary, seam);
      col = mix(col, uCore, lead);
    }
    col += uCore * uFlash * 0.22;
    // its foot melts into the ground it stands in: the two places meet without a line
    float k = clamp(abs(vAt.x) / ${FOOT.x.toFixed(2)}, 0.0, 2.5);
    float ground = mix(uFoot.y, vAt.x < 0.0 ? uFoot.x : uFoot.z, k);
    float a = smoothstep(0.0, ${FOOT.soft.toFixed(2)}, vUp - ground);
    gl_FragColor = vec4(col * a, a);
    return;
  }
  if (kind < 1.5) {
    // ---- the rim: hard bands, the hole's side first: a dark edge (the cut's shadow), the white heart, azure, and a
    // torn outer edge of marine; light racing along it. A line while it is shut: the heart in its middle
    float b = vData.y, along = vData.z;
    float torn = vfxNoise2(vec2(along * 5.2 - uTime * 0.9, vData.w * 3.1 + 0.37));
    float outer = 0.78 + 0.22 * torn;
    float aa = max(fwidth(b), 0.01);
    if (b > outer + aa) discard;
    float deepW = 0.20 * smoothstep(0.15, 0.7, vZip);
    float run = smoothstep(0.50, 0.62, vfxNoise2(vec2(along * 1.5 - uTime * 2.6, 3.7)));
    vec3 col = uDeep;
    col = mix(col, uCore * (1.0 + 0.25 * uFlash), smoothstep(deepW - aa, deepW + aa, b));
    col = mix(col, mix(uPrimary, uCore, run * 0.7), smoothstep(0.52 - aa, 0.52 + aa, b));
    col = mix(col, uSecondary * 1.25, smoothstep(0.80 - aa, 0.80 + aa, b));
    float a = 1.0 - smoothstep(outer - aa, outer + aa, b);
    gl_FragColor = vec4(col * a, a);
    return;
  }
  // ---- a crack over the air: it runs out from the rim and is gone from its root after it
  float u = vData.z;
  if (u > uFrHead || u < uFrTail) discard;
  float head = smoothstep(uFrHead - 0.22, uFrHead, u);                // (brightest where it is running)
  vec3 col = mix(uCore, uPrimary, smoothstep(0.25, 0.9, u) * 0.6) * (0.85 + 0.35 * head);
  gl_FragColor = vec4(col, 1.0);
}
`;

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOut = (u) => 1 - (1 - u) * (1 - u) * (1 - u);
const easeBack = (u) => { const c = 1.25, x = u - 1; return 1 + (c + 1) * x * x * x + c * x * x; };      // a little past, and back
const toVec = (v, out) => (Array.isArray(v) ? out.set(v[0], v[1], v[2]) : out.copy(v));

export function createVfxRiftDoor({ heightAt = null, viewScale = 0.75 } = {}) {
  const object = new THREE.Group();
  object.name = 'vfx-rift-door';
  const P = VFX_PALETTES.water;

  // what is seen through it: the scene from her camera moved to the far side
  const view = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType, samples: 4, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, stencilBuffer: false,
  });
  const viewCam = new THREE.PerspectiveCamera();
  viewCam.matrixAutoUpdate = false;
  viewCam.matrixWorldAutoUpdate = false;      // (its matrices are written here, from her camera's)

  const uniforms = {
    tView: { value: view.texture },
    uTime: { value: 0 }, uOpen: { value: 0 }, uOver: { value: 1 }, uLo: { value: Y0 }, uHi: { value: Y0 },
    uClear: { value: 0 }, uLive: { value: 1 }, uFrHead: { value: 0 }, uFrTail: { value: 0 }, uFlash: { value: 0 }, uSize: { value: 1 },
    uCore: { value: new THREE.Vector3(...P.core) }, uPrimary: { value: new THREE.Vector3(...P.primary) },
    uSecondary: { value: new THREE.Vector3(...P.secondary) }, uDeep: { value: new THREE.Vector3(...P.deep) },
    uFoot: { value: new THREE.Vector3() },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader: RIFT_VS, fragmentShader: RIFT_FS, side: THREE.DoubleSide, depthTest: true, ...VFX_PREMUL_BLEND,
  });
  const mesh = new THREE.Mesh(buildGeometry(), material);
  mesh.frustumCulled = false;      // (its corners are moved in its shader; it is hidden when there is none)
  mesh.visible = false;
  object.add(mesh);

  // ---- where it stands, and its state
  const at = new THREE.Vector3(), to = new THREE.Vector3(), offset = new THREE.Vector3();
  const nrm = new THREE.Vector3(0, 0, 1), right = new THREE.Vector3(1, 0, 0);
  let yaw = 0;
  let phase = '', t = 0, tOpen = 0, tSweep = 0, tShut = 0, shutFrom = { open: 1, clear: 1 };
  let said = {};
  let live = true, seen = true;      // her camera is before its face; it is on the screen
  let back = 0;                      // m its plane has come back from where it stood (the sweep)
  let grow = 0;                      // 0..1 of the sweep's growing and centring
  let sCam = -5;                     // her camera before its plane (m; negative: before its face)
  const camAt = new THREE.Vector2(); // her camera on the door (m right of its middle line, m over its foot)
  const rel = new THREE.Vector3(), tmp = new THREE.Vector3(), plane = new THREE.Plane(), planeAt = new THREE.Vector3();
  const clip = new THREE.Vector4(), q = new THREE.Vector4();
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sphere = new THREE.Sphere();
  const api = { object, onBeat: null };
  const beat = (name, data) => { if (api.onBeat) api.onBeat(name, data); };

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
    phase = '';
    mesh.visible = false;
    back = 0; grow = 0;
    uniforms.uOpen.value = 0; uniforms.uClear.value = 0; uniforms.uFlash.value = 0;
  }

  function open({ at: a, yaw: y = 0, to: b }) {
    toVec(a, at); toVec(b, to);
    offset.subVectors(to, at);
    yaw = y;
    nrm.set(Math.sin(yaw), 0, Math.cos(yaw));
    right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    phase = 'opening'; t = 0; tOpen = 0; said = {};
    back = 0; grow = 0;
    uniforms.uOpen.value = 0; uniforms.uOver.value = 1; uniforms.uClear.value = 0;
    uniforms.uLo.value = Y0; uniforms.uHi.value = Y0;
    uniforms.uFrHead.value = 0; uniforms.uFrTail.value = 0; uniforms.uFlash.value = 0;
    mesh.visible = true;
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
    const off = offset.clone();
    hide();
    beat('through', { offset: off, swept });
    beat('gone');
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
    let inside = s >= -ENTER.before && s <= ENTER.after && Math.abs(lx) <= ENTER.half;
    if (!inside && sWas < 0 && s > ENTER.after) {                       // (through it in one step: a blink)
      const f = sWas / (sWas - s);
      inside = Math.abs(lxWas + (lx - lxWas) * f) <= ENTER.half;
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
    u.uTime.value += dt;
    rel.subVectors(camera.position, at);
    sCam = rel.dot(nrm);
    camAt.set(rel.dot(right), rel.y);

    if (phase === 'opening') {
      t += dt;
      if (t >= T.crack && !said.crack) { said.crack = true; beat('crack', { at: at.clone() }); }
      u.uHi.value = Y0 + (H - Y0 + 0.02) * easeOut(clamp01((t - T.crack) / T.climb));
      if (t >= T.split) {
        if (!said.split) { said.split = true; beat('split', { at: at.clone(), right: right.clone(), normal: nrm.clone(), height: H }); }
        const k = easeBack(clamp01((t - T.split) / T.widen));
        u.uOpen.value = Math.min(1, k); u.uOver.value = Math.max(1, k);
        u.uClear.value = clamp01((t - T.split - T.clearFrom) / T.clear);
        const f = t - T.split;
        u.uFrHead.value = clamp01(f / 0.09) * 1.001;
        u.uFrTail.value = clamp01((f - 0.10) / 0.42) * 1.002;
        u.uFlash.value = Math.max(0, 1 - f / 0.16);
        if (t >= T.split + T.widen) { phase = 'open'; tOpen = 0; u.uOpen.value = 1; u.uOver.value = 1; u.uClear.value = 1; u.uFlash.value = 0; u.uFrTail.value = 1.002; beat('open'); }
      }
    } else if (phase === 'open') {
      tOpen += dt;
      if (tOpen >= T.hold) shut();
    } else if (phase === 'sweep') {
      // its plane runs back over her to her camera, faster as it comes; the opening grows and centres on the camera
      tSweep += dt;
      const w = clamp01(tSweep / T.sweep);
      u.uOpen.value = 1; u.uOver.value = 1; u.uClear.value = 1; u.uFlash.value = 0; u.uFrTail.value = 1.002; u.uHi.value = H + 0.02;
      grow = w * w * (3 - 2 * w);
      back = Math.max(back, Math.pow(w, 1.6) * (-sCam + SWEEP.past));
      if (back >= -sCam - SWEEP.near || w >= 1) { through(true); return; }
    } else if (phase === 'shut') {
      // the dark comes back from the rim in, it shuts to a line, and the line draws in to its middle and is gone
      tShut += dt;
      const w = clamp01(tShut / T.shut);
      u.uClear.value = shutFrom.clear * (1 - clamp01(w / 0.34));
      u.uOpen.value = shutFrom.open * (1 - easeOut(clamp01((w - 0.10) / 0.46)));
      const d0 = clamp01((w - 0.46) / 0.54), draw = d0 * d0 * (3 - 2 * d0), hi = shutFrom.hi ?? H;
      u.uLo.value = Y0 + (YC - Y0) * draw;
      u.uHi.value = hi - (hi - YC) * draw;
      u.uFrTail.value = 1.002; u.uFlash.value = 0;
      if (w >= 1) { hide(); beat('gone'); return; }
    }
    place();

    // seen from before its face, and on the screen? (else its window is its dark, and no second view is drawn)
    live = sCam + back < -0.02;
    u.uLive.value = live ? 1 : 0;
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pv);
    sphere.center.set(0, YC, 0).applyMatrix4(mesh.matrixWorld);
    sphere.radius = 2.6 * mesh.scale.x;
    seen = frustum.intersectsSphere(sphere);
  }

  // The second view: the scene from her camera moved by `offset`, nothing nearer than the far side's plane.
  //   hide    objects not drawn in it (the page's see-through effects: this tear with them)
  //   carry   her root: while the door passes over her she is drawn where she will be (the sweep only)
  function renderView(renderer, scene, camera, { hide: hidden = [], carry = null } = {}) {
    if (!api.needsView) return false;
    camera.updateMatrixWorld();
    viewCam.fov = camera.fov; viewCam.aspect = camera.aspect; viewCam.near = camera.near; viewCam.far = camera.far * VIEW_FAR; viewCam.zoom = camera.zoom;
    viewCam.updateProjectionMatrix();
    viewCam.matrixWorld.copy(camera.matrixWorld);
    viewCam.matrixWorld.elements[12] += offset.x; viewCam.matrixWorld.elements[13] += offset.y; viewCam.matrixWorld.elements[14] += offset.z;
    viewCam.matrixWorldInverse.copy(viewCam.matrixWorld).invert();
    // its near plane laid on the far side's plane (an oblique near plane: http://www.terathon.com/code/oblique.html, as
    // three.js' Reflector does it)
    planeAt.copy(at).addScaledVector(nrm, -back).add(offset);
    plane.setFromNormalAndCoplanarPoint(nrm, planeAt).applyMatrix4(viewCam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const pm = viewCam.projectionMatrix, e = pm.elements;
    q.x = (Math.sign(clip.x) + e[8]) / e[0];
    q.y = (Math.sign(clip.y) + e[9]) / e[5];
    q.z = -1.0;
    q.w = (1.0 + e[10]) / e[14];
    clip.multiplyScalar(2.0 / clip.dot(q));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1.0; e[14] = clip.w;
    viewCam.projectionMatrixInverse.copy(pm).invert();

    const shown = hidden.map((o) => o.visible);
    for (const o of hidden) o.visible = false;
    const carried = carry && phase === 'sweep';
    if (carried) { carry.position.add(offset); carry.updateMatrixWorld(true); }
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(view);
    renderer.clear(true, true, false);
    renderer.render(scene, viewCam);
    renderer.setRenderTarget(target);
    if (carried) { carry.position.sub(offset); carry.updateMatrixWorld(true); }
    hidden.forEach((o, i) => { o.visible = shown[i]; });
    return true;
  }

  function setSize(width, height, pixelRatio = 1) {
    view.setSize(Math.max(2, Math.floor(width * pixelRatio * viewScale)), Math.max(2, Math.floor(height * pixelRatio * viewScale)));
  }

  // Its second view's target made known to the renderer before she first opens one (a phone freezes a moment for it
  // otherwise). Its shader is made by the page's own warm-up, renderer.compile(scene, camera), as long as this object is
  // in the scene by then: a shader is keyed by the scene's lights too, so one made here in a bare scene is never the one
  // play uses
  function warm(renderer) {
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(view);
    renderer.clear(true, true, false);
    renderer.setRenderTarget(target);
  }

  Object.assign(api, {
    open, shut, enter, update, renderView, setSize, warm,
    clear() { if (phase) { hide(); beat('gone'); } },
    isActive: () => phase !== '',
    offset,
    view,
  });
  Object.defineProperties(api, {
    phase: { get: () => phase },
    passable: { get: () => phase === 'open' || (phase === 'opening' && t >= RIFT_TIME.pass) },
    needsView: { get: () => phase !== '' && live && seen && uniforms.uClear.value > 0.001 },
    yaw: { get: () => yaw },
    at: { get: () => at },
    to: { get: () => to },
  });
  return api;
}
