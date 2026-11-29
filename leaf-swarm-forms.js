/* ==========================================================================
   leaf-swarm-forms.js  —  the shapes the leaf swarm boss takes, and how it moves in each. One job: for every leaf of the
   swarm, where it should be this frame in the form it has taken. The leaves themselves, and how they fly from one
   form to the next, are leaf-swarm.js's.

     createSwarmForm(name, count, seed) -> form       name: 'giant' | 'serpent' | 'storm'; count: how many leaves
       form.update(dt, look)          moves it on by dt seconds; look (Vector3): who it looks at and strikes at
       form.write(P, D, S, V, A)      where each leaf should be: P its foot, D the way it points, S the way across it,
                                      V the way out of the body there (it is lit as the body is, not leaf by leaf),
                                      A how deep in the body's shade 0..1 (Float32Arrays: 3 a leaf, A one)
       form.enter()                   it has just been called into this shape: its way of coming up (the leaves arrive
                                      from the ground up while it does)
       form.attack() -> bool          its blow (false while it is busy)
       form.state                     'enter' | 'idle' | 'attack';  form.time: seconds into it
       form.beat                      what it is doing, in Thai, for the page
       form.core (Vector3)            where its heart, the seed that holds the leaves together, is
       form.coreShow 0..1             how much of the heart shows (the storm's eye; the serpent's open mouth)
       form.eyes                      [{ at (Vector3), size }, ...] its eyes, and form.eyeOpen 0..1 (none for the storm)
       form.contacts                  [{ x, z, r, k }, ...] where it touches the ground (soft shadows under it)
       form.focus (Vector3)           where a camera should look at it
       form.grip                      how hard its leaves hold on this frame (1; more: they keep up with a fast blow)
       form.puff                      metres the whole leaf mass swells (it breathes)
       form.onEvent(e)                set by whoever listens: { type: 'hit', at (Vector3), radius, power }

   Every leaf has one place in every form: leaf i is the i-th lowest place of each (by height, a little shuffled), so the
   leaves at the top of one form go to the top of the next, and a form is built from the ground up as they arrive.

   How each moves holds to the animation standard (README.md): a move is a few key poses, and the body is carried from
   one to the next by springs that run a little past and settle (the body first, the arms after it, the forearms and
   fists after them); held, something always moves; a blow lands with weight, never drifts.
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32 } from './stylized-nature.js';

export const SWARM_FORMS = ['giant', 'serpent', 'storm'];
export const SWARM_FORM_NAMES = { giant: 'ยักษ์', serpent: 'งู', storm: 'พายุ' };

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const bump = (x, c, w) => Math.exp(-((x - c) / w) * ((x - c) / w));
const SUB = 1 / 120;                                                  // springs are stepped at most this long at a time

// a number carried to where it is sent by a spring: w how fast (radians a second), z how much it runs past (1: not at all)
class Spring {
  constructor(v = 0, w = 12, z = 0.62) { this.v = v; this.u = 0; this.to = v; this.w = w; this.z = z; this.k = 1; }
  step(dt) {
    const w = this.w * this.k;
    this.u += (w * w * (this.to - this.v) - 2 * this.z * w * this.u) * dt;
    this.v += this.u * dt;
  }
}

// --------------------------------------------------------------------------
// 3 x 3 turns, row by row
// --------------------------------------------------------------------------
// R = Ry(y) Rx(x) Rz(z): z rolls it, x pitches it (an upright thing leans to +z, its front), y turns it
function euler(o, x, y, z) {
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  const a01 = sy * sx, a02 = sy * cx, a21 = cy * sx, a22 = cy * cx;
  o[0] = cy * cz + a01 * sz; o[1] = -cy * sz + a01 * cz; o[2] = a02;
  o[3] = cx * sz;            o[4] = cx * cz;             o[5] = -sx;
  o[6] = -sy * cz + a21 * sz; o[7] = sy * sz + a21 * cz;  o[8] = a22;
  return o;
}
function mul3(o, a, b, oi = 0, ai = 0, bi = 0) {
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++)
    o[oi + r * 3 + c] = a[ai + r * 3] * b[bi + c] + a[ai + r * 3 + 1] * b[bi + 3 + c] + a[ai + r * 3 + 2] * b[bi + 6 + c];
  return o;
}
// the turn that takes the frame (a, b, a x b) at rest to the frame (c, d, c x d) now: R = F_now F_rest^T
function frameTurn(o, oi, a, b, c, d) {
  const ra = [a, b, cross(a, b)], rc = [c, d, cross(c, d)];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++)
    o[oi + r * 3 + k] = rc[0][r] * ra[0][k] + rc[1][r] * ra[1][k] + rc[2][r] * ra[2][k];
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// --------------------------------------------------------------------------
// what every form keeps for its leaves' places
// --------------------------------------------------------------------------
// the places come in any order; they are put in order of height (each a little shuffled), so leaf i is the i-th lowest
function order(keys, rnd) {
  const idx = Array.from(keys, (k, i) => i);
  const jit = keys.map(k => k + (rnd() - 0.5) * 0.08);
  idx.sort((a, b) => jit[a] - jit[b]);
  return idx;
}
// a leaf's rest direction off a body: hanging off it and down, as leaves on a ghillie hang (on top of the body they lie
// down its slope; underneath they hang straight); n: the way out of the body there
function hangDir(n, rnd, out = 0.45, down = 0.85, wild = 0.32) {
  let t = [n[0] * n[1], -1 + n[1] * n[1], n[2] * n[1]];                // down, along the body's face there
  if (len(t) < 0.2) { const a = rnd() * TAU; t = [Math.cos(a), -0.3, Math.sin(a)]; }
  t = norm(t);
  const j = norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]);
  return norm([t[0] * down + n[0] * out + j[0] * wild, t[1] * down + n[1] * out + j[1] * wild, t[2] * down + n[2] * out + j[2] * wild]);
}
// the way across a leaf: square to it, its face toward the outside of the body, turned a little at random about it
function acrossDir(d, n, rnd, roll = 0.7) {
  let s = cross(d, n);
  if (len(s) < 0.15) s = cross(d, norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]));
  s = norm(s);
  if (dot(cross(s, d), n) < 0) s = scale(s, -1);                     // (its face, s x d, looks out of the body)
  const a = (rnd() - 0.5) * 2 * roll, c = Math.cos(a), si = Math.sin(a), w = cross(d, s);
  return norm([s[0] * c + w[0] * si, s[1] * c + w[1] * si, s[2] * c + w[2] * si]);
}

// a timeline of key poses: each from its time on (the springs carry the body from one to the next)
function keyAt(keys, t) { let k = keys[0]; for (const e of keys) if (t >= e.at) k = e; return k; }

// --------------------------------------------------------------------------
// THE GIANT: a hunched leaf giant, 6 m high, long arms with fists like boulders. It sways to a slow heavy beat; its
// blow: both fists raised over its head, held a moment, then brought down on the ground before it.
// --------------------------------------------------------------------------
const GIANT_BONES = [                                                  // name, pivot (rest, metres; it faces +z), parent
  ['root', [0, 2.35, 0], -1], ['spine', [0, 2.95, -0.05], 0], ['chest', [0, 3.75, 0.05], 1], ['head', [0, 4.85, 0.5], 2],
  ['armA', [1.55, 4.45, 0.2], 2], ['foreA', [2.05, 3.05, 0.35], 4], ['handA', [2.2, 1.75, 0.6], 5],
  ['armB', [-1.55, 4.45, 0.2], 2], ['foreB', [-2.05, 3.05, 0.35], 7], ['handB', [-2.2, 1.75, 0.6], 8],
  ['thighA', [0.85, 2.22, 0], 0], ['shinA', [1.12, 1.2, 0.24], 10], ['footA', [1.25, 0.32, 0.02], 11],
  ['thighB', [-0.85, 2.22, 0], 0], ['shinB', [-1.12, 1.2, 0.24], 13], ['footB', [-1.25, 0.32, 0.02], 14],
];
// what the leaves cover: e: an egg (middle, radii), c: a tube (from, to, radii); bone it moves with, and the bone it
// eases into near its joint (wb: how much, at most)
function giantShapes() {
  const S = [
    { e: [0, 2.42, -0.02], r: [0.98, 0.62, 0.84], bone: 0, open: true },                       // hips (none under them: the gap between its legs shows)
    { e: [0, 3.05, 0.1], r: [1.15, 0.8, 0.96], bone: 1, blend: 0, wb: 0.5 },                    // belly
    { e: [0, 3.95, 0.1], r: [1.62, 0.98, 1.1], bone: 2, blend: 1, wb: 0.4 },                    // chest
    { e: [0, 5.18, 0.9], r: [0.74, 0.68, 0.8], bone: 3, blend: 2, wb: 0.3, head: true },        // head, sunk forward
  ];
  for (const sd of [1, -1]) {
    const a = sd > 0 ? 4 : 7, t = sd > 0 ? 10 : 13;
    S.push(
      { e: [1.18 * sd, 4.45, 0.06], r: [0.8, 0.62, 0.74], bone: 2, blend: a, wb: 0.32 },          // the hump over a shoulder
      { c: [[1.55 * sd, 4.45, 0.2], [2.05 * sd, 3.05, 0.35]], r: [0.62, 0.5], bone: a, blend: 2, wb: 0.45 },
      { c: [[2.05 * sd, 3.05, 0.35], [2.2 * sd, 1.75, 0.6]], r: [0.52, 0.6], bone: a + 1, blend: a, wb: 0.5 },
      { e: [2.22 * sd, 1.18, 0.72], r: [0.74, 0.74, 0.74], bone: a + 2, blend: a + 1, wb: 0.35, fist: true },
      { c: [[0.85 * sd, 2.22, 0], [1.12 * sd, 1.2, 0.24]], r: [0.66, 0.54], bone: t, blend: 0, wb: 0.5 },
      { c: [[1.12 * sd, 1.2, 0.24], [1.25 * sd, 0.32, 0.02]], r: [0.54, 0.46], bone: t + 1, blend: t, wb: 0.5 },
      { e: [1.28 * sd, 0.24, 0.34], r: [0.54, 0.3, 0.78], bone: t + 2, blend: t + 1, wb: 0.3 },     // foot
    );
  }
  return S;
}
const eggArea = r => 4 * Math.PI * Math.pow(((r[0] * r[1]) ** 1.6 + (r[0] * r[2]) ** 1.6 + (r[1] * r[2]) ** 1.6) / 3, 1 / 1.6);

// the giant's springs: the body first, then the head and arms, the forearms and fists last
const GIANT_CH = {
  rx: 'body', ry: 'body', rz: 'body', ryaw: 'body', rpitch: 'body', rroll: 'body',
  sp: 'body', sy: 'body', sr: 'body', cp: 'body', cy: 'body', cr: 'body', hp: 'head', hy: 'head', hr: 'head',
  aP: 'arm', aR: 'arm', aY: 'arm', aE: 'fore', aW: 'hand', bP: 'arm', bR: 'arm', bY: 'arm', bE: 'fore', bW: 'hand',
};
const GIANT_W = { body: 13, head: 10, arm: 11, fore: 9, hand: 8 };
// its blow (seconds from the start): raised, held, down, up again. pull: how much harder than usual each group pulls
const GIANT_SLAM = [
  { at: 0, beat: 'ง้าง…', z: 0.72, pull: { body: 0.95, head: 1, arm: 1.15, fore: 1.1, hand: 1 },
    pose: { ry: 0.05, rz: -0.18, rpitch: -0.04, sp: -0.08, cp: -0.16, hp: -0.3, aP: -3.05, aR: -0.3, aY: 0.15, aE: 0.42, aW: 0.25, bP: -3.05, bR: -0.3, bY: 0.15, bE: 0.42, bW: 0.25 } },
  { at: 0.5, beat: 'ง้าง…', z: 0.8, pull: { body: 0.7, head: 0.8, arm: 0.8, fore: 0.8, hand: 0.8 }, tremble: 1,
    pose: { ry: 0.1, rz: -0.22, rpitch: -0.06, sp: -0.1, cp: -0.2, hp: -0.34, aP: -3.2, aR: -0.32, aY: 0.15, aE: 0.5, aW: 0.3, bP: -3.2, bR: -0.32, bY: 0.15, bE: 0.5, bW: 0.3 } },
  { at: 0.62, beat: 'ทุบ!', z: 0.72, pull: { body: 2.5, head: 2, arm: 3.1, fore: 3.2, hand: 3 }, slam: true,
    pose: { ry: -0.72, rz: 0.28, rpitch: 0.3, sp: 0.3, cp: 0.26, hp: -0.6, aP: -1.5, aR: -0.2, aY: 0.0, aE: 0.12, aW: -0.1, bP: -1.5, bR: -0.2, bY: 0.0, bE: 0.12, bW: -0.1 } },
  { at: 1.2, beat: 'ตั้งตัว', z: 0.7, pull: { body: 0.8, head: 0.9, arm: 0.8, fore: 0.8, hand: 0.8 }, release: true },
  { at: 2.0, end: true },
];
// how it comes up when called into this shape: crouched, then up with its arms flung wide, then its sway
const GIANT_ENTER = [
  { at: 0, beat: '', z: 0.7, pull: { body: 2.2, head: 2, arm: 2, fore: 2, hand: 2 },
    pose: { ry: -1.35, rz: 0.1, rpitch: 0.55, sp: 0.4, cp: 0.42, hp: -0.1, aP: -0.55, aR: 0.95, aY: -0.2, aE: 0.9, aW: 0.4, bP: -0.55, bR: 0.95, bY: -0.2, bE: 0.9, bW: 0.4 } },
  { at: 0.62, beat: '', z: 0.6, pull: { body: 1.3, head: 1.1, arm: 1.2, fore: 1.1, hand: 1 },
    pose: { ry: 0.12, rz: -0.05, rpitch: -0.12, sp: -0.12, cp: -0.26, hp: -0.45, aP: -0.55, aR: 1.25, aY: -0.35, aE: 0.55, aW: 0.3, bP: -0.55, bR: 1.25, bY: -0.35, bE: 0.55, bW: 0.3 } },
  { at: 1.25, beat: '', z: 0.66, pull: { body: 0.9, head: 1, arm: 0.9, fore: 0.9, hand: 0.9 }, release: true },
  { at: 1.9, end: true },
];

function createGiant(count, seed) {
  const rnd = mulberry32(seed * 7919 + 13);
  const nb = GIANT_BONES.length, piv = GIANT_BONES.map(b => b[1]), par = GIANT_BONES.map(b => b[2]);
  // ---- its leaves' places
  const shapes = giantShapes();
  const areas = shapes.map(s => s.e ? eggArea(s.r) : 2 * Math.PI * (s.r[0] + s.r[1]) / 2 * len(sub(s.c[1], s.c[0])) + 2 * Math.PI * ((s.r[0] + s.r[1]) / 2) ** 2);
  const total = areas.reduce((a, b) => a + b, 0);
  const raw = [];
  let left = count;
  shapes.forEach((sh, si) => {
    const n = si === shapes.length - 1 ? left : Math.round(count * areas[si] / total);
    left -= n;
    for (let k = 0; k < n; k++) {
      let p, nrm, along = 0, axisLen = 1;
      const depth = 1.02 - 0.4 * Math.pow(rnd(), 1.5);               // (most at the outside, some deeper in, to fill)
      if (sh.e) {
        let u = rnd() * 2 - 1;
        if (sh.open && u < -0.45) u = -0.45 + (u + 1) * 0.6;           // (the hips: nothing under them)
        const a = rnd() * TAU, q = Math.sqrt(1 - u * u);
        const dir = [q * Math.cos(a), u, q * Math.sin(a)];
        nrm = norm([dir[0] / sh.r[0], dir[1] / sh.r[1], dir[2] / sh.r[2]]);
        p = [sh.e[0] + sh.r[0] * dir[0] * depth, sh.e[1] + sh.r[1] * dir[1] * depth, sh.e[2] + sh.r[2] * dir[2] * depth];
        along = len(sub(p, piv[sh.bone])); axisLen = (sh.r[0] + sh.r[1] + sh.r[2]) / 3 * 1.6;
      } else {
        const A = sh.c[0], Bp = sh.c[1], ax = sub(Bp, A), L = len(ax), t = norm(ax);
        const r0 = Math.max(sh.r[0], sh.r[1]);
        let uu = -r0 / L + rnd() * (1 + 2 * r0 / L);                  // (past each end a little: the joint is round)
        const uc = clamp(uu, 0, 1), rr = mix(sh.r[0], sh.r[1], uc);
        const over = (uu < 0 ? -uu : uu > 1 ? uu - 1 : 0) * L;
        const e1 = norm(cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross(t, e1);
        const a = rnd() * TAU, ring = Math.sqrt(Math.max(0, 1 - (over / rr) ** 2));
        const radial = add(scale(e1, Math.cos(a)), scale(e2, Math.sin(a)));
        nrm = norm(add(scale(radial, ring), scale(t, (uu < 0 ? -1 : uu > 1 ? 1 : 0) * (1 - ring))));
        p = add(add(A, scale(ax, uc)), scale(nrm, rr * depth));
        along = uc * L; axisLen = L * 0.45;
      }
      const d = hangDir(nrm, rnd, sh.fist ? 0.62 : 0.45, sh.fist ? 0.55 : 0.85);
      const s = acrossDir(d, nrm, rnd);
      const wb = sh.blend !== undefined ? sh.wb * (1 - smooth(0, axisLen, along)) : 0;
      const under = smooth(-0.2, -0.9, nrm[1]);
      const ao = clamp((1 - smooth(0.62, 1.02, depth)) * 0.75 + under * 0.25 + (1 - smooth(0.4, 2.4, p[1])) * 0.18, 0, 1);
      raw.push({ p, n: nrm, d, s, ao, bone: sh.bone, blend: sh.blend ?? sh.bone, w: wb, key: p[1] / 6.2 });
    }
  });
  const ord = order(raw.map(r => r.key), rnd);
  const BONE = new Int16Array(count * 2), W = new Float32Array(count), REST = new Float32Array(count * 6);
  const DIR = new Float32Array(count * 3), SIDE = new Float32Array(count * 3), NRM = new Float32Array(count * 3), AO = new Float32Array(count);
  ord.forEach((ri, i) => {
    const r = raw[ri];
    BONE[i * 2] = r.bone; BONE[i * 2 + 1] = r.blend; W[i] = r.w; AO[i] = r.ao;
    const pa = piv[r.bone], pb = piv[r.blend];
    REST.set([r.p[0] - pa[0], r.p[1] - pa[1], r.p[2] - pa[2], r.p[0] - pb[0], r.p[1] - pb[1], r.p[2] - pb[2]], i * 6);
    DIR.set(r.d, i * 3); SIDE.set(r.s, i * 3); NRM.set(r.n, i * 3);
  });

  // ---- its springs
  const ch = {};
  for (const [k, g] of Object.entries(GIANT_CH)) ch[k] = new Spring(0, GIANT_W[g], 0.62);
  const base = {                                                     // how it stands (its sway is laid on this)
    rx: 0, ry: -0.12, rz: 0, ryaw: 0, rpitch: 0.1, rroll: 0, sp: 0.12, sy: 0, sr: 0, cp: 0.16, cy: 0, cr: 0, hp: 0, hy: 0, hr: 0,
    aP: -0.1, aR: 0.26, aY: 0.1, aE: 0.45, aW: 0.15, bP: -0.1, bR: 0.26, bY: 0.1, bE: 0.45, bW: 0.15,
  };
  for (const k in ch) { ch[k].v = ch[k].to = base[k]; }

  // ---- what it hands on each frame
  const RW = new Float64Array(nb * 9), PW = new Float64Array(nb * 3), RL = new Float64Array(9), tmp = new Float64Array(9);
  const form = {
    name: 'giant', count, height: 6.2, state: 'idle', time: 0, beat: '', grip: 1, puff: 0,
    core: new THREE.Vector3(0, 3.7, 0.2), coreShow: 0, eyes: [{ at: new THREE.Vector3(), size: 0.2 }, { at: new THREE.Vector3(), size: 0.2 }], eyeOpen: 1,
    contacts: [{ x: 1, z: 0.3, r: 1.1, k: 0.8 }, { x: -1, z: 0.3, r: 1.1, k: 0.8 }, { x: 0, z: 0.2, r: 2.6, k: 0.5 }, { x: 2, z: 1, r: 1, k: 0 }, { x: -2, z: 1, r: 1, k: 0 }],
    focus: new THREE.Vector3(0, 3.1, 0.6), onEvent: null,
  };
  let clock = rnd() * 10, keys = null, hit = false, blink = 0, blinkWait = 2;
  const look = new THREE.Vector3(0, 1.5, 12);
  form.enter = () => { form.state = 'enter'; form.time = 0; keys = GIANT_ENTER; hit = false; };
  form.attack = () => { if (form.state !== 'idle') return false; form.state = 'attack'; form.time = 0; keys = GIANT_SLAM; hit = false; return true; };

  // the bones where they are now, from the springs
  function pose() {
    const v = k => ch[k].v;
    // the root: moved and turned as a whole
    euler(RW, v('rpitch'), v('ryaw'), v('rroll'));
    PW[0] = piv[0][0] + v('rx'); PW[1] = piv[0][1] + v('ry'); PW[2] = piv[0][2] + v('rz');
    const local = { 1: [v('sp'), v('sy'), v('sr')], 2: [v('cp'), v('cy'), v('cr')], 3: [v('hp'), v('hy'), v('hr')],
      4: [v('aP'), v('aY'), v('aR')], 5: [-v('aE'), 0, 0], 6: [-v('aW'), 0, 0],
      7: [v('bP'), -v('bY'), -v('bR')], 8: [-v('bE'), 0, 0], 9: [-v('bW'), 0, 0] };
    for (let b = 1; b <= 9; b++) {
      const p = par[b], e = local[b];
      euler(RL, e[0], e[1], e[2]);
      mul3(RW, RW, RL, b * 9, p * 9, 0);
      const o = sub(piv[b], piv[p]);
      for (let r = 0; r < 3; r++) PW[b * 3 + r] = PW[p * 3 + r] + RW[p * 9 + r * 3] * o[0] + RW[p * 9 + r * 3 + 1] * o[1] + RW[p * 9 + r * 3 + 2] * o[2];
    }
    // the legs: each foot stays where it stands, the knee found between hip and foot, pointing the way it faces
    const fwd = [RW[2], RW[5], RW[8]];                                // the root's +z
    for (const t of [10, 13]) {
      const sd = t === 10 ? 1 : -1;
      const hipR = sub(piv[t], piv[0]);
      const hip = [0, 1, 2].map(r => PW[r] + RW[r * 3] * hipR[0] + RW[r * 3 + 1] * hipR[1] + RW[r * 3 + 2] * hipR[2]);
      const a = len(sub(piv[t + 1], piv[t])), b = len(sub(piv[t + 2], piv[t + 1]));
      let foot = piv[t + 2].slice(), dv = sub(foot, hip), dd = len(dv);
      const dn = scale(dv, 1 / dd);
      if (dd > a + b - 0.01) { dd = a + b - 0.01; foot = add(hip, scale(dn, dd)); }      // (stretched: the foot comes up)
      if (dd < Math.abs(a - b) + 0.05) dd = Math.abs(a - b) + 0.05;
      const x = (a * a - b * b + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, a * a - x * x));
      const pole0 = norm([fwd[0] + 0.22 * sd, fwd[1], fwd[2]]);
      const pole = norm(sub(pole0, scale(dn, dot(pole0, dn))));
      const knee = add(add(hip, scale(dn, x)), scale(pole, h));
      // rest frames: the bone's way, and the way the knee points
      const restPole = norm([0.22 * sd, 0, 1]);
      for (const [bi, A0, B0, A1, B1] of [[t, piv[t], piv[t + 1], hip, knee], [t + 1, piv[t + 1], piv[t + 2], knee, foot]]) {
        const ra = norm(sub(B0, A0)), rp = norm(sub(restPole, scale(ra, dot(restPole, ra))));
        const ca = norm(sub(B1, A1)), cp = norm(sub(pole, scale(ca, dot(pole, ca))));
        frameTurn(RW, bi * 9, ra, rp, ca, cp);
        PW.set(A1, bi * 3);
      }
      euler(RW.subarray((t + 2) * 9, (t + 2) * 9 + 9), 0, 0, 0);
      PW.set(foot, (t + 2) * 3);
    }
  }
  // a point given at rest, where it is now with bone b
  const at = (b, p) => { const o = sub(p, piv[b]); return [0, 1, 2].map(r => PW[b * 3 + r] + RW[b * 9 + r * 3] * o[0] + RW[b * 9 + r * 3 + 1] * o[1] + RW[b * 9 + r * 3 + 2] * o[2]); };

  form.update = (dt, lookAt) => {
    if (lookAt) look.copy(lookAt);
    clock += dt; form.time += dt;
    // where each spring is sent: the sway, or the move's key pose
    const f = 0.85, ph = TAU * f * clock, sway = Math.sin(ph / 2), bob = 0.5 - 0.5 * Math.cos(ph);
    const idle = {
      rx: 0.16 * sway, ry: base.ry - 0.15 * bob, rz: 0.04 * Math.sin(ph / 2 + 1.2), ryaw: 0.07 * Math.sin(ph / 2 + 0.6), rpitch: base.rpitch + 0.04 * bob, rroll: -0.045 * sway,
      sp: base.sp + 0.03 * bob, sy: -0.05 * Math.sin(ph / 2 + 0.3), sr: 0.03 * sway,
      cp: base.cp + 0.04 * Math.sin(ph + 0.5), cy: -0.1 * Math.sin(ph / 2 + 0.4), cr: 0.05 * Math.sin(ph / 2 + 1.0),
      hp: 0, hy: 0, hr: 0.06 * Math.sin(ph / 2 + 2.0),
      aP: -0.1 + 0.16 * Math.sin(ph / 2 + 0.8), aR: base.aR + 0.05 * bob, aY: 0.1, aE: 0.45 + 0.12 * Math.sin(ph / 2 + 1.4), aW: 0.15,
      bP: -0.1 - 0.16 * Math.sin(ph / 2 + 0.8), bR: base.bR + 0.05 * bob, bY: 0.1, bE: 0.45 - 0.12 * Math.sin(ph / 2 + 1.4), bW: 0.15,
    };
    let target = idle, pull = null, z = 0.62, tremble = 0, slam = false;
    form.beat = 'ยักษ์ใบไม้ · โยกตัว';
    if (keys) {
      const k = keyAt(keys, form.time);
      if (k.end) { keys = null; form.state = 'idle'; }
      else {
        if (k.beat) form.beat = k.beat;
        pull = k.pull; z = k.z ?? 0.62; tremble = k.tremble || 0; slam = !!k.slam;
        if (!k.release) target = { ...idle, ...k.pose };
      }
    }
    // its head looks at whoever it looks at (from its chest's frame), unless the move says where
    pose();
    if (!keys || !('hp' in (keyAt(keys, form.time).pose || {}))) {
      const hp = [PW[9], PW[10], PW[11]], dv = norm([look.x - hp[0], look.y - hp[1], look.z - hp[2]]);
      const c = RW.subarray(18, 27);
      const lx = c[0] * dv[0] + c[3] * dv[1] + c[6] * dv[2], ly = c[1] * dv[0] + c[4] * dv[1] + c[7] * dv[2], lz = c[2] * dv[0] + c[5] * dv[1] + c[8] * dv[2];
      target.hy = clamp(Math.atan2(lx, lz), -0.75, 0.75);
      target.hp = clamp(Math.atan2(-ly, Math.hypot(lx, lz)), -0.6, 0.65);
    }
    if (tremble) for (const k of ['aP', 'bP', 'cp']) target[k] += Math.sin(clock * 61 + k.length) * 0.025;
    for (const k in ch) {
      const s = ch[k];
      s.to = target[k] ?? base[k];
      s.z = z;
      s.k = pull ? (pull[GIANT_CH[k]] ?? 1) : 1;
    }
    const n = Math.max(1, Math.ceil(dt / SUB)), h = dt / n;
    for (let i = 0; i < n; i++) for (const k in ch) ch[k].step(h);
    pose();
    form.grip = slam ? 1.7 : 1;
    form.puff = 0.05 * Math.sin(TAU * 0.27 * clock) + (form.state === 'attack' && form.time < 0.62 ? 0.06 * smooth(0, 0.5, form.time) : 0);
    // its fists on the ground: the blow lands where they are (whatever the springs made of it)
    const fa = at(6, [2.22, 1.18, 0.72]), fb = at(9, [-2.22, 1.18, 0.72]);
    if (form.state === 'attack' && !hit && slam && (Math.min(fa[1], fb[1]) < 0.85 || form.time > 0.9)) {
      hit = true;
      form.onEvent?.({ type: 'hit', at: new THREE.Vector3((fa[0] + fb[0]) / 2, 0, (fa[2] + fb[2]) / 2), radius: 6.5, power: 1, near: [fa, fb] });
    }
    // where its heart is, its eyes, and where it touches the ground
    const cc = at(2, [0, 3.85, 0.15]);
    form.core.set(cc[0], cc[1], cc[2]);
    const e1 = at(3, [0.28, 5.24, 1.55]), e2 = at(3, [-0.28, 5.24, 1.55]);
    form.eyes[0].at.set(e1[0], e1[1], e1[2]); form.eyes[1].at.set(e2[0], e2[1], e2[2]);
    blinkWait -= dt;
    if (blinkWait < 0) { blink = 0.14; blinkWait = 2.5 + rnd() * 3; }
    blink = Math.max(0, blink - dt);
    form.eyeOpen = blink > 0 ? 0.1 : (form.state === 'attack' && form.time < 0.62 ? 1.35 : 1);
    const ft = [PW[12 * 3], PW[12 * 3 + 2], PW[15 * 3], PW[15 * 3 + 2]];
    const C = form.contacts;
    C[0].x = ft[0]; C[0].z = ft[1] + 0.3; C[1].x = ft[2]; C[1].z = ft[3] + 0.3;
    C[2].x = PW[0]; C[2].z = PW[2] + 0.2;
    C[3].x = fa[0]; C[3].z = fa[2]; C[3].k = 0.7 * (1 - smooth(0.9, 2.4, fa[1]));
    C[4].x = fb[0]; C[4].z = fb[2]; C[4].k = 0.7 * (1 - smooth(0.9, 2.4, fb[1]));
    form.focus.set(PW[0] * 0.5, 3.1, 0.6);
  };

  form.write = (P, D, S, V, A) => {
    const puff = form.puff;
    for (let i = 0; i < count; i++) {
      const b = BONE[i * 2], c = BONE[i * 2 + 1], w = W[i], u = 1 - w, i3 = i * 3, i6 = i * 6;
      const rb = b * 9, rc = c * 9;
      const ox = REST[i6], oy = REST[i6 + 1], oz = REST[i6 + 2], qx = REST[i6 + 3], qy = REST[i6 + 4], qz = REST[i6 + 5];
      const dx = DIR[i3], dy = DIR[i3 + 1], dz = DIR[i3 + 2], sx = SIDE[i3], sy = SIDE[i3 + 1], sz = SIDE[i3 + 2];
      const nx = NRM[i3], ny = NRM[i3 + 1], nz = NRM[i3 + 2];
      for (let r = 0; r < 3; r++) {
        const a0 = RW[rb + r * 3], a1 = RW[rb + r * 3 + 1], a2 = RW[rb + r * 3 + 2];
        const c0 = RW[rc + r * 3], c1 = RW[rc + r * 3 + 1], c2 = RW[rc + r * 3 + 2];
        const vn = u * (a0 * nx + a1 * ny + a2 * nz) + w * (c0 * nx + c1 * ny + c2 * nz);
        P[i3 + r] = u * (PW[b * 3 + r] + a0 * ox + a1 * oy + a2 * oz) + w * (PW[c * 3 + r] + c0 * qx + c1 * qy + c2 * qz) + vn * puff;
        D[i3 + r] = u * (a0 * dx + a1 * dy + a2 * dz) + w * (c0 * dx + c1 * dy + c2 * dz);
        S[i3 + r] = u * (a0 * sx + a1 * sy + a2 * sz) + w * (c0 * sx + c1 * sy + c2 * sz);
        V[i3 + r] = vn;
      }
      A[i] = AO[i];
    }
  };
  form.update(0, null);
  return form;
}

// --------------------------------------------------------------------------
// THE SERPENT: a great snake of leaves, some 18 m long, coiled on the ground with its front raised 5 m like a cobra's,
// a hood that spreads. It sways and keeps its head on her; its blow: drawn back into an S, held, then a strike along
// the ground at her, its jaws wide, snapping shut.
// --------------------------------------------------------------------------
const SERPENT_REST = [                                                // the line through its middle (it faces +z)
  [-0.6, 0.16, -2.0], [-1.6, 0.42, -1.2], [-1.95, 0.58, -0.1], [-1.25, 0.6, 0.85], [0.2, 0.6, 1.15], [1.65, 0.6, 0.5],
  [2.1, 0.6, -0.85], [1.3, 0.6, -1.95], [0.0, 0.66, -2.2], [-0.55, 1.5, -1.4], [-0.3, 3.0, -0.7], [0.25, 4.3, 0.15],
  [0.15, 4.95, 1.15], [0.0, 4.7, 2.15], [0.0, 4.35, 2.95],
];
const SNAKE_N = SERPENT_REST.length, FRAMES = 96;
const SERPENT_STRIKE = [
  { at: 0, beat: 'ถอยคอ ง้าง…', z: 0.72, pull: 0.75, hood: 1, jaw: 0.3,
    pts: { 9: [-0.6, 1.4, -1.6], 10: [-0.35, 2.7, -1.45], 11: [0.1, 4.1, -1.35], 12: [0.1, 5.2, -0.75], 13: [0.0, 5.35, 0.15] }, aimDown: 0.5 },
  { at: 0.46, beat: 'ถอยคอ ง้าง…', z: 0.8, pull: 0.6, hood: 1.1, jaw: 0.38, tremble: 1,
    pts: { 9: [-0.6, 1.4, -1.7], 10: [-0.35, 2.75, -1.6], 11: [0.1, 4.15, -1.5], 12: [0.1, 5.3, -0.9], 13: [0.0, 5.5, 0.0] }, aimDown: 0.55 },
  { at: 0.58, beat: 'ฉก!', z: 0.66, pull: 2.4, hood: 0.7, jaw: 1, strike: true,
    pts: { 8: [0.1, 0.62, -1.7], 9: [-0.3, 1.05, -0.5], 10: [-0.15, 1.75, 1.0], 11: [0.0, 2.15, 2.9], 12: [0.0, 2.0, 4.9], 13: [0.0, 1.7, 6.6] }, aimDown: 0.25, reach: 1.15 },
  { at: 0.76, beat: 'งับ!', z: 0.66, pull: 2.0, hood: 0.7, jaw: 0, strike: true,
    pts: { 8: [0.1, 0.62, -1.7], 9: [-0.3, 1.05, -0.5], 10: [-0.15, 1.75, 1.0], 11: [0.0, 2.15, 2.9], 12: [0.0, 2.0, 4.9], 13: [0.0, 1.7, 6.6] }, aimDown: 0.25, reach: 1.15 },
  { at: 1.05, beat: 'ถอยกลับ', z: 0.68, pull: 0.85, release: true },
  { at: 1.9, end: true },
];
const SERPENT_ENTER = [
  { at: 0, beat: '', z: 0.7, pull: 1.6, hood: 0, jaw: 0,
    pts: { 9: [-0.6, 0.7, -1.2], 10: [-0.3, 0.75, 0.2], 11: [0.1, 0.75, 1.5], 12: [0.1, 0.7, 2.6], 13: [0.0, 0.75, 3.4] }, aimDown: 0 },
  { at: 0.62, beat: '', z: 0.58, pull: 1.0, hood: 1.2, jaw: 0.65,
    pts: { 10: [-0.35, 3.1, -0.9], 11: [0.2, 4.6, -0.2], 12: [0.15, 5.4, 0.8], 13: [0.0, 5.3, 1.85] }, aimDown: 0.2 },
  { at: 1.35, beat: '', z: 0.66, pull: 0.85, release: true },
  { at: 2.0, end: true },
];

function serpentRadius(s) {
  let r = 0.12 + 0.5 * smooth(0, 0.16, s);
  r += 0.06 * bump(s, 0.42, 0.2);
  r -= 0.1 * smooth(0.66, 0.8, s);
  r += 0.3 * bump(s, 0.955, 0.04);
  return r * (1 - 0.5 * smooth(0.975, 1.0, s));
}
const HOOD_AT = 0.85, HOOD_W = 0.045, JAW_AT = 0.935;

function createSerpent(count, seed) {
  const rnd = mulberry32(seed * 6271 + 29);
  // ---- its leaves' places: along it (as much as it is thick), round it (the coil's belly is on the ground: none there)
  const raw = [];
  while (raw.length < count) {
    const s = rnd(), r = serpentRadius(s) * (1 + 0.6 * bump(s, HOOD_AT, HOOD_W));
    if (rnd() * 0.95 > r) continue;
    const a = (rnd() * 2 - 1) * Math.PI;
    if (s < 0.6 && Math.abs(a) > 0.74 * Math.PI) continue;
    const depth = 1.03 - 0.36 * Math.pow(rnd(), 1.6);
    const radial = [0, Math.cos(a), Math.sin(a)];                       // (T, U, B) frame: 0 along, cos up, sin across
    const hood = bump(s, HOOD_AT, HOOD_W), head = smooth(0.9, 0.95, s);
    const j = [(rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5];
    j[0] *= 0.6; j[1] *= 0.6; j[2] *= 0.6;
    let d = norm([-0.96 + j[0], radial[1] * (0.24 + 0.2 * hood) * (1 - 0.3 * head) + j[1], radial[2] * (0.24 + 0.2 * hood) * (1 - 0.3 * head) + j[2]]);
    if (s < 0.03) d = norm([-1, radial[1] * 0.3, radial[2] * 0.3]);
    let sd = cross(d, radial);
    if (len(sd) < 0.15) sd = cross(d, [0, 1, 0]);
    sd = norm(sd);
    if (dot(cross(sd, d), radial) < 0) sd = scale(sd, -1);
    const roll = (rnd() - 0.5) * 1.2, w = cross(d, sd);
    sd = norm(add(scale(sd, Math.cos(roll)), scale(w, Math.sin(roll))));
    const belly = Math.max(0, -Math.cos(a));
    const ao = clamp((1 - smooth(0.67, 1.03, depth)) * 0.75 + belly * 0.3 * (s < 0.6 ? 1 : 0.4) + (s < 0.6 ? 0.08 : 0), 0, 1);
    raw.push({ s, a, depth, d, sd, ao });
  }
  // (its height at rest decides the order: the coil first, the head last)
  const restH = s => { const f = s * (SNAKE_N - 1), k = Math.min(SNAKE_N - 2, Math.floor(f)), t = f - k; return mix(SERPENT_REST[k][1], SERPENT_REST[k + 1][1], t); };
  const ord = order(raw.map(r => restH(r.s) / 5 + r.s * 0.4), rnd);
  const SL = new Float32Array(count * 4), DL = new Float32Array(count * 3), XL = new Float32Array(count * 3), AO = new Float32Array(count), SZ = new Float32Array(count);
  ord.forEach((ri, i) => {
    const r = raw[ri];
    SL.set([r.s, Math.cos(r.a), Math.sin(r.a), r.depth], i * 4); DL.set(r.d, i * 3); XL.set(r.sd, i * 3); AO[i] = r.ao;
    SZ[i] = 0.78 * (1 - 0.22 * smooth(0.88, 0.95, r.s)) * (0.75 + 0.25 * smooth(0, 0.12, r.s));     // (smaller leaves: a sleek snake; smaller still on its head and tail)
  });

  // ---- its springs: a point of its middle line each (the head the quickest: the body follows it, as a whip does)
  const pts = SERPENT_REST.map((p, k) => [0, 1, 2].map(c => new Spring(p[c], mix(6, 24, (k / (SNAKE_N - 1)) ** 1.6), 0.62)));
  const hood = new Spring(0.2, 9, 0.6), jaw = new Spring(0.05, 22, 0.55);
  const form = {
    name: 'serpent', count, height: 5.5, state: 'idle', time: 0, beat: '', grip: 1, puff: 0,
    core: new THREE.Vector3(), coreShow: 0, eyes: [{ at: new THREE.Vector3(), size: 0.17 }, { at: new THREE.Vector3(), size: 0.17 }], eyeOpen: 1,
    contacts: [{ x: 0, z: -0.4, r: 3.1, k: 0.75 }, { x: 0, z: 3, r: 1.2, k: 0 }],
    focus: new THREE.Vector3(0, 2.5, 1.2), onEvent: null,
  };
  let clock = rnd() * 10, keys = null, hit = false, hoodWait = 3, hoodHold = 0;
  const look = new THREE.Vector3(0, 1.5, 12);
  form.enter = () => { form.state = 'enter'; form.time = 0; keys = SERPENT_ENTER; hit = false; };
  form.attack = () => { if (form.state !== 'idle') return false; form.state = 'attack'; form.time = 0; keys = SERPENT_STRIKE; hit = false; return true; };

  // ---- its middle line now: a smooth curve through the points, cut into frames evenly along it
  const DENSE = (SNAKE_N - 1) * 10 + 1, dense = new Float64Array(DENSE * 3), cum = new Float64Array(DENSE);
  const C = new Float64Array(FRAMES * 3), T = new Float64Array(FRAMES * 3), U = new Float64Array(FRAMES * 3), Bv = new Float64Array(FRAMES * 3);
  function curve() {
    const P = k => pts[clamp(k, 0, SNAKE_N - 1)].map(s => s.v);
    let o = 0;
    for (let k = 0; k < SNAKE_N - 1; k++) {
      const p0 = k > 0 ? P(k - 1) : sub(scale(P(0), 2), P(1)), p1 = P(k), p2 = P(k + 1), p3 = k < SNAKE_N - 2 ? P(k + 2) : sub(scale(P(SNAKE_N - 1), 2), P(SNAKE_N - 2));
      for (let j = 0; j < 10; j++) {
        const t = j / 10, t2 = t * t, t3 = t2 * t;
        for (let c = 0; c < 3; c++)
          dense[o * 3 + c] = 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3);
        o++;
      }
    }
    dense.set(P(SNAKE_N - 1), o * 3);
    cum[0] = 0;
    for (let i = 1; i < DENSE; i++) cum[i] = cum[i - 1] + Math.hypot(dense[i * 3] - dense[i * 3 - 3], dense[i * 3 + 1] - dense[i * 3 - 2], dense[i * 3 + 2] - dense[i * 3 - 1]);
    const L = cum[DENSE - 1];
    let j = 0;
    for (let f = 0; f < FRAMES; f++) {
      const want = L * f / (FRAMES - 1);
      while (j < DENSE - 2 && cum[j + 1] < want) j++;
      const t = clamp((want - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]), 0, 1);
      for (let c = 0; c < 3; c++) C[f * 3 + c] = mix(dense[j * 3 + c], dense[j * 3 + 3 + c], t);
    }
    // the way it runs; "up" carried along it without twisting (so the coil's back is up, and the raised neck's back is
    // toward its tail); then turned a little at a time over the neck so the head's top is up
    for (let f = 0; f < FRAMES; f++) {
      const a = Math.max(0, f - 1), b = Math.min(FRAMES - 1, f + 1);
      const t = norm([C[b * 3] - C[a * 3], C[b * 3 + 1] - C[a * 3 + 1], C[b * 3 + 2] - C[a * 3 + 2]]);
      T.set(t, f * 3);
      let u = f === 0 ? [0, 1, 0] : [U[f * 3 - 3], U[f * 3 - 2], U[f * 3 - 1]];
      u = norm(sub(u, scale(t, dot(u, t))));
      U.set(u, f * 3);
    }
    const th = [T[FRAMES * 3 - 3], T[FRAMES * 3 - 2], T[FRAMES * 3 - 1]], uh = [U[FRAMES * 3 - 3], U[FRAMES * 3 - 2], U[FRAMES * 3 - 1]];
    let want = norm(sub([0, 1, 0], scale(th, th[1])));
    const twist = Math.atan2(dot(cross(uh, want), th), dot(uh, want));
    for (let f = 0; f < FRAMES; f++) {
      const s = f / (FRAMES - 1), k = twist * smooth(0.5, 0.93, s);
      const t = [T[f * 3], T[f * 3 + 1], T[f * 3 + 2]], u = [U[f * 3], U[f * 3 + 1], U[f * 3 + 2]], w = cross(t, u);
      const u2 = norm(add(scale(u, Math.cos(k)), scale(w, Math.sin(k))));
      U.set(u2, f * 3); Bv.set(cross(t, u2), f * 3);
    }
  }
  const frameAt = s => { const f = clamp(s, 0, 1) * (FRAMES - 1), k = Math.min(FRAMES - 2, Math.floor(f)); return [k, f - k]; };
  const lerp3 = (A, k, t) => [mix(A[k * 3], A[k * 3 + 3], t), mix(A[k * 3 + 1], A[k * 3 + 4], t), mix(A[k * 3 + 2], A[k * 3 + 5], t)];

  form.update = (dt, lookAt) => {
    if (lookAt) look.copy(lookAt);
    clock += dt; form.time += dt;
    // where each point is sent: its sway and slither, or the move's key pose
    const w = TAU * 0.3 * clock;
    const tgt = SERPENT_REST.map(p => p.slice());
    for (let k = 1; k <= 8; k++) {                                     // the coil slithers: a ripple runs along it
      const a = Math.sin(w * 1.7 - k * 0.9) * 0.1;
      const p = SERPENT_REST[k], o = [p[0] - 0.1, p[2] + 0.5], l = Math.hypot(o[0], o[1]) || 1;
      tgt[k][0] += o[0] / l * a; tgt[k][2] += o[1] / l * a;
    }
    const swayAmp = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.12, 0.3, 0.5, 0.62, 0.6];
    for (let k = 9; k <= 13; k++) {
      tgt[k][0] += swayAmp[k] * Math.sin(w + k * 0.45);
      tgt[k][1] += 0.12 * Math.sin(w * 2 + k * 0.7) * (k - 8) / 5;
      tgt[k][2] += 0.15 * Math.sin(w * 0.5 + k * 0.3) * (k - 8) / 5;
    }
    let pull = 1, z = 0.62, hoodTo = 0.2, jawTo = 0.05, aimDown = 0.32, reach = 0.95, tremble = 0, strike = false;
    form.beat = 'งูใบไม้ · ชูคอ แผ่แม่เบี้ย';
    // now and then it spreads its hood at her
    hoodWait -= dt;
    if (hoodWait < 0 && hoodHold <= 0) { hoodHold = 1.3; hoodWait = 4 + rnd() * 3; }
    if (hoodHold > 0) { hoodHold -= dt; hoodTo = 1; jawTo = 0.22; }
    if (keys) {
      const k = keyAt(keys, form.time);
      if (k.end) { keys = null; form.state = 'idle'; }
      else {
        if (k.beat) form.beat = k.beat;
        pull = k.pull; z = k.z; tremble = k.tremble || 0; strike = !!k.strike;
        if (!k.release) {
          for (const [i, p] of Object.entries(k.pts)) tgt[+i] = p.slice();
          hoodTo = k.hood; jawTo = k.jaw; aimDown = k.aimDown; reach = k.reach || reach;
        }
      }
    }
    if (tremble) for (let k = 10; k <= 13; k++) tgt[k][0] += Math.sin(clock * 57 + k) * 0.03;
    // its head points at her (down a little), from the point before it
    const h = tgt[13], to = norm([look.x - h[0], look.y - h[1], look.z - h[2]]);
    let aim = norm([to[0] * 0.85, to[1] * 0.85 - aimDown, to[2] * 0.85 + 0.15]);
    if (aim[2] < 0.2) aim = norm([aim[0], aim[1], 0.2]);
    tgt[14] = add(h, scale(aim, reach));
    for (let k = 0; k < SNAKE_N; k++) for (let c = 0; c < 3; c++) {
      const s = pts[k][c];
      s.to = tgt[k][c]; s.z = z; s.k = pull;
    }
    hood.to = hoodTo; jaw.to = jawTo;
    jaw.k = strike ? 2 : 1;
    const n = Math.max(1, Math.ceil(dt / SUB)), hs = dt / n;
    for (let i = 0; i < n; i++) { for (const p of pts) for (const s of p) s.step(hs); hood.step(hs); jaw.step(hs); }
    curve();
    form.grip = strike ? 1.8 : 1;
    form.puff = 0.035 * Math.sin(TAU * 0.3 * clock);
    // the bite lands where its head is as its jaws close
    const [hk, ht] = frameAt(0.985), head = lerp3(C, hk, ht);
    if (form.state === 'attack' && !hit && keys && form.time > 0.74) {
      hit = true;
      form.onEvent?.({ type: 'hit', at: new THREE.Vector3(head[0], 0, head[2]), radius: 4, power: 0.8, near: [head] });
    }
    // its heart sits in its throat: its open jaws show it
    const [ck, ct] = frameAt(0.93), cc = lerp3(C, ck, ct);
    form.core.set(cc[0], cc[1], cc[2]);
    form.coreShow = smooth(0.55, 0.95, jaw.v) * 0.85;
    // its eyes, high on its head's sides, looking ahead
    const [ek, et] = frameAt(0.955), ec = lerp3(C, ek, et), eu = lerp3(U, ek, et), eb = lerp3(Bv, ek, et), et3 = lerp3(T, ek, et);
    const er = serpentRadius(0.955) * 0.96;
    for (const [i, sd] of [[0, 1], [1, -1]]) {
      const p = add(add(ec, scale(eu, er * 0.62)), add(scale(eb, sd * er * 0.75), scale(et3, 0.12)));
      form.eyes[i].at.set(p[0], p[1], p[2]);
    }
    form.eyeOpen = 1 + 0.4 * smooth(0.3, 1, hood.v);
    let sx = 0, sz = 0;
    for (let f = 0; f < FRAMES * 0.55; f++) { sx += C[f * 3]; sz += C[f * 3 + 2]; }
    const nC = Math.floor(FRAMES * 0.55) + 1;
    form.contacts[0].x = sx / nC; form.contacts[0].z = sz / nC;
    form.contacts[1].x = head[0]; form.contacts[1].z = head[2]; form.contacts[1].k = 0.7 * (1 - smooth(1.2, 3.2, head[1]));
    form.focus.set(0, 2.4, 1.2 + Math.max(0, head[2] - 3) * 0.4);
  };

  form.write = (P, D, S, V, A, Z) => {
    const flare = hood.v, open = jaw.v;
    const [jk, jt] = frameAt(JAW_AT), jc = lerp3(C, jk, jt), jb = norm(lerp3(Bv, jk, jt)), ju = lerp3(U, jk, jt);
    const jr = serpentRadius(JAW_AT);
    const hinge = add(jc, scale(ju, -jr * 0.15));
    // (the two jaws turn about the hinge's across axis: the top one up a little, the bottom one well down)
    const turn = (v, ang) => { const c = Math.cos(ang), s = Math.sin(ang), k = jb, kv = cross(k, v), kd = dot(k, v); return [v[0] * c + kv[0] * s + k[0] * kd * (1 - c), v[1] * c + kv[1] * s + k[1] * kd * (1 - c), v[2] * c + kv[2] * s + k[2] * kd * (1 - c)]; };
    for (let i = 0; i < count; i++) {
      const i3 = i * 3, i4 = i * 4, s = SL[i4], ca = SL[i4 + 1], sa = SL[i4 + 2], dp = SL[i4 + 3];
      const f = s * (FRAMES - 1), k = Math.min(FRAMES - 2, Math.floor(f)), t = f - k, k3 = k * 3;
      const tx = mix(T[k3], T[k3 + 3], t), ty = mix(T[k3 + 1], T[k3 + 4], t), tz = mix(T[k3 + 2], T[k3 + 5], t);
      const ux = mix(U[k3], U[k3 + 3], t), uy = mix(U[k3 + 1], U[k3 + 4], t), uz = mix(U[k3 + 2], U[k3 + 5], t);
      const bx = mix(Bv[k3], Bv[k3 + 3], t), by = mix(Bv[k3 + 1], Bv[k3 + 4], t), bz = mix(Bv[k3 + 2], Bv[k3 + 5], t);
      const hb = bump(s, HOOD_AT, HOOD_W) * flare;
      const r = serpentRadius(s) * dp, ru = r * (1 - 0.4 * hb), rb = r * (1 + 1.5 * hb);
      let p = [mix(C[k3], C[k3 + 3], t) + ux * ca * ru + bx * sa * rb, mix(C[k3 + 1], C[k3 + 4], t) + uy * ca * ru + by * sa * rb, mix(C[k3 + 2], C[k3 + 5], t) + uz * ca * ru + bz * sa * rb];
      const dl0 = DL[i3], dl1 = DL[i3 + 1], dl2 = DL[i3 + 2], xl0 = XL[i3], xl1 = XL[i3 + 1], xl2 = XL[i3 + 2];
      let d = [tx * dl0 + ux * dl1 + bx * dl2, ty * dl0 + uy * dl1 + by * dl2, tz * dl0 + uz * dl1 + bz * dl2];
      let x = [tx * xl0 + ux * xl1 + bx * xl2, ty * xl0 + uy * xl1 + by * xl2, tz * xl0 + uz * xl1 + bz * xl2];
      let v = [ux * ca + bx * sa, uy * ca + by * sa, uz * ca + bz * sa];
      if (hb > 0.01) {                                                 // (spread, the hood's leaves fan out round it)
        const k = Math.min(1, hb) * 0.8;
        d = [mix(d[0], v[0] * 0.85 - tx * 0.35, k), mix(d[1], v[1] * 0.85 - ty * 0.35, k), mix(d[2], v[2] * 0.85 - tz * 0.35, k)];
      }
      if (s > JAW_AT && open > 0.01) {
        const ang = ca > 0 ? open * 0.3 : -open * 0.95 * (0.5 + 0.5 * Math.min(1, -ca * 2));
        p = add(hinge, turn(sub(p, hinge), ang)); d = turn(d, ang); x = turn(x, ang); v = turn(v, ang);
      }
      P[i3] = p[0] + v[0] * form.puff; P[i3 + 1] = p[1] + v[1] * form.puff; P[i3 + 2] = p[2] + v[2] * form.puff;
      D[i3] = d[0]; D[i3 + 1] = d[1]; D[i3 + 2] = d[2];
      S[i3] = x[0]; S[i3 + 1] = x[1]; S[i3 + 2] = x[2];
      V[i3] = v[0]; V[i3 + 1] = v[1]; V[i3 + 2] = v[2];
      A[i] = AO[i];
      Z[i] = SZ[i];
    }
  };
  form.update(0, null);
  return form;
}

// --------------------------------------------------------------------------
// THE STORM: a whirlwind of leaves 8.5 m high, narrow at the ground and wide at the top, every leaf going round; its
// top leans and wanders. Its blow: it draws itself in tight and spins up, then bursts out flat along the ground as a
// ring of blades 9 m wide, and draws back in.
// --------------------------------------------------------------------------
const STORM_H = 8.5;
const STORM_BURST = [
  { at: 0, beat: 'ดูดเข้า…' }, { at: 0.95, beat: 'ระเบิดใบมีด!' }, { at: 1.35, beat: 'ใบไม้กวาดรอบ' }, { at: 1.85, beat: 'ดูดกลับ' }, { at: 2.7, end: true },
];
const STORM_ENTER = [{ at: 0, beat: '' }, { at: 1.6, end: true }];

function createStorm(count, seed) {
  const rnd = mulberry32(seed * 4013 + 7);
  const radius = h => 0.55 + 3.0 * Math.pow(h, 1.5);
  // ---- its leaves' places: up the funnel (as much as it is wide there), a skirt of them round its foot
  const RP = new Float32Array(count), CT = new Float32Array(2 * 33);
  const H0 = new Float32Array(count), PH = new Float32Array(count), RR = new Float32Array(count), SK = new Uint8Array(count), RING = new Float32Array(count * 2), AO = new Float32Array(count), TILT = new Float32Array(count);
  const raw = [];
  while (raw.length < count) {
    const skirt = rnd() < 0.09;
    let h, rr;
    if (skirt) { h = rnd() * 0.09; rr = 1.3 + 2.7 * Math.pow(rnd(), 0.8); }
    else { h = rnd(); if (rnd() * 3.85 > radius(h)) continue; rr = 0.72 + 0.36 * Math.pow(rnd(), 0.7); }
    raw.push({ h, rr, skirt, ph: rnd() * TAU, ring: [4.5 + 5 * Math.pow(rnd(), 0.6), 0.35 + 1.5 * rnd()], tilt: (rnd() - 0.5) * 0.5 });
  }
  const ord = order(raw.map(r => r.h + (r.skirt ? -0.1 : 0)), rnd);
  ord.forEach((ri, i) => {
    const r = raw[ri];
    H0[i] = r.h; PH[i] = r.ph; RR[i] = r.rr; SK[i] = r.skirt ? 1 : 0; TILT[i] = r.tilt; RING[i * 2] = r.ring[0]; RING[i * 2 + 1] = r.ring[1];
    AO[i] = r.skirt ? 0.25 : clamp((1 - smooth(0.72, 1.06, r.rr)) * 0.7 + (1 - smooth(0.0, 0.35, r.h)) * 0.25, 0, 1);
  });
  const spin = new Spring(1, 5, 0.9), tight = new Spring(1, 7, 0.7), tall = new Spring(1, 6, 0.7), blades = new Spring(0, 9, 0.75);
  const form = {
    name: 'storm', count, height: STORM_H, state: 'idle', time: 0, beat: '', grip: 1, puff: 0,
    core: new THREE.Vector3(0, 2.2, 0), coreShow: 0.8, eyes: [], eyeOpen: 0,
    contacts: [{ x: 0, z: 0, r: 2.4, k: 0.65 }], focus: new THREE.Vector3(0, 4, 0), onEvent: null,
  };
  let clock = rnd() * 10, theta = 0, keys = null, hit = false, bladeT = 0, ringTheta = 0;
  form.enter = () => { form.state = 'enter'; form.time = 0; keys = STORM_ENTER; hit = false; tall.v = 0.3; tall.u = 0; spin.v = 0.4; };
  form.attack = () => { if (form.state !== 'idle') return false; form.state = 'attack'; form.time = 0; keys = STORM_BURST; hit = false; return true; };
  const centre = (h, out) => {
    const k = Math.pow(h, 1.2);
    out[0] = Math.sin(clock * 0.55) * 0.9 * k + Math.sin(clock * 1.7 + h * 4) * 0.22 * h + Math.sin(clock * 0.21) * 0.5;
    out[1] = Math.cos(clock * 0.43) * 0.7 * k + Math.cos(clock * 1.3 + h * 3) * 0.2 * h + Math.sin(clock * 0.17 + 1) * 0.4;
  };
  const cxz = [0, 0];

  form.update = (dt) => {
    clock += dt; form.time += dt;
    let spinTo = 1, tightTo = 1, tallTo = 1, bladeTo = 0;
    form.beat = 'พายุใบไม้ · หมุนวน';
    if (keys) {
      const k = keyAt(keys, form.time);
      if (k.end) { keys = null; form.state = 'idle'; }
      else {
        if (k.beat) form.beat = k.beat;
        if (form.state === 'attack') {
          const t = form.time;
          if (t < 0.95) { spinTo = 2.6; tightTo = t < 0.82 ? 0.58 : 0.38; tallTo = 1.12; }
          else if (t < 1.85) { spinTo = 2.2; tightTo = 0.5; tallTo = 0.9; bladeTo = 1; }
          else { spinTo = 1.3; }
          if (t >= 0.95 && !hit) {
            hit = true; bladeT = 0; ringTheta = 0;
            for (let i = 0; i < count; i++) RP[i] = PH[i] + theta * (5.0 - 3.0 * H0[i]) * (SK[i] ? 1.35 : 1);      // (each leaf goes out from where it is round the funnel)
            form.onEvent?.({ type: 'hit', at: new THREE.Vector3(cxz[0], 0, cxz[1]), radius: 9.5, power: 1, ring: true }); }
        }
      }
    }
    spin.to = spinTo; tight.to = tightTo; tall.to = tallTo; blades.to = bladeTo;
    blades.k = bladeTo > blades.v ? 2.4 : 1;
    const n = Math.max(1, Math.ceil(dt / SUB)), h = dt / n;
    for (let i = 0; i < n; i++) { spin.step(h); tight.step(h); tall.step(h); blades.step(h); }
    theta += dt * spin.v;
    bladeT += dt;
    ringTheta += dt * 2.4 * Math.min(1, blades.v);
    centre(0, cxz);
    form.core.set(cxz[0], 2.0 * tall.v, cxz[1]);
    form.coreShow = 0.75 + 0.25 * smooth(0.5, 1, blades.v);
    form.contacts[0].x = cxz[0]; form.contacts[0].z = cxz[1]; form.contacts[0].r = 2.2 * tight.v + 1.2 * blades.v;
    form.focus.set(cxz[0] * 0.5, 4, cxz[1] * 0.5);
    form.grip = 1 + 0.8 * blades.v;
  };
  const c = [0, 0];
  form.write = (P, D, S, V, A, Z) => {
    const tg = tight.v, tl = tall.v, bl = clamp(blades.v, 0, 1.2), sp = theta;
    const out = smooth(0, 0.32, bladeT);                              // (the ring goes out fast, and stays)
    for (let b = 0; b <= 32; b++) { centre(b / 32, c); CT[b * 2] = c[0]; CT[b * 2 + 1] = c[1]; }      // (its wander, worked out at 33 heights)
    for (let i = 0; i < count; i++) {
      const i3 = i * 3, h = H0[i], sk = SK[i];
      const w = (5.0 - 3.0 * h) * (sk ? 1.35 : 1);                     // (its foot goes round faster than its top)
      const ang = PH[i] + sp * w;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const hb = Math.min(31.999, h * 32), b0 = hb | 0, bt = hb - b0;
      c[0] = CT[b0 * 2] + (CT[b0 * 2 + 2] - CT[b0 * 2]) * bt; c[1] = CT[b0 * 2 + 1] + (CT[b0 * 2 + 3] - CT[b0 * 2 + 1]) * bt;
      const bob = Math.sin(clock * 0.9 + PH[i] * 3) * 0.22;
      const r = sk ? RR[i] * (0.8 + 0.2 * tg) : radius(h) * RR[i] * tg;
      const y = sk ? 0.15 + h * 6 + Math.sin(clock * 2.3 + PH[i]) * 0.18 : h * STORM_H * tl + bob;
      let px = c[0] + ca * r, py = y, pz = c[1] + sa * r;
      // the way round, a little up; its face out
      let dx = -sa, dy = (sk ? 0.12 : 0.32 + 0.25 * (1 - tg)) + TILT[i], dz = ca;
      let sx = ca, sy = 0, sz = sa;
      let vx = ca, vy = 0.25, vz = sa;
      if (bl > 0.001) {
        // the ring of blades: out along the ground, flat, going round fast
        const R = RING[i * 2] * out, Y = RING[i * 2 + 1], ra = RP[i] + ringTheta, rc = Math.cos(ra), rs = Math.sin(ra);
        const qx = cxz[0] + rc * R, qz = cxz[1] + rs * R;
        px = mix(px, qx, bl); py = mix(py, Y, bl); pz = mix(pz, qz, bl);
        dx = mix(dx, -rs, bl); dy = mix(dy, 0.02, bl); dz = mix(dz, rc, bl);
        sx = mix(sx, rc, bl); sy = mix(sy, 0.0, bl); sz = mix(sz, rs, bl);
        vx = mix(vx, 0, bl); vy = mix(vy, 1, bl); vz = mix(vz, 0, bl);
      }
      P[i3] = px; P[i3 + 1] = py; P[i3 + 2] = pz;
      D[i3] = dx; D[i3 + 1] = dy; D[i3 + 2] = dz;
      S[i3] = sx; S[i3 + 1] = sy; S[i3 + 2] = sz;
      V[i3] = vx; V[i3 + 1] = vy; V[i3 + 2] = vz;
      A[i] = AO[i] * (1 - 0.6 * bl);
      Z[i] = 0.9;
    }
  };
  form.update(0);
  return form;
}

export function createSwarmForm(name, count, seed = 1) {
  if (name === 'giant') return createGiant(count, seed);
  if (name === 'serpent') return createSerpent(count, seed);
  if (name === 'storm') return createStorm(count, seed);
  throw new Error('no such form: ' + name);
}
