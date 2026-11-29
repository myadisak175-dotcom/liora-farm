/* ==========================================================================
   leaf-swarm-serpent.js  —  the leaf swarm boss as a serpent: a great snake of leaves some 18 m long, coiled on the
   ground with its front raised 5 m like a cobra's, a hood that spreads. One job: where each of its leaves should be this
   frame, and how it moves (leaf-swarm-forms.js hands it to the swarm; leaf-swarm-kit.js is what it is built with).

   It lies in the world: its coil's middle at (place), facing (heading), turning after her slowly while its head keeps on
   her. Its body is a line through 15 points, each carried by a spring IN THE WORLD (the head's the quickest, the tail's the
   slowest): so when it goes, its body follows its head as a whip does, and when it turns its coil swings round after it.
   Too far from her (12 m) it slides its coil toward her, and stops 8.5 m off.

   Its blows (each read by its wind-up, tracking her while it winds up, committed once it goes):
     blow    drawn back into an S, its coil gathered back under it, held a breath (still creeping back and up), then its
             coil and after it its head thrown along the ground at her, jaws wide, snapping shut and pressed down where
             they bit; drawn back up heavily (as all its strikes are: a heavy thing does not snap back)
     combo   three strikes in a row, ONE MOVEMENT: drawn back into an S on one side, across to her other side, straight
             back up that side into the S the other way and across again while it still draws back, swung up high to
             the middle (a longer breath, hood wide, still creeping back), then straight at her and further; its coil
             gathered back before each and carried forward behind it (its weight), its head let go a moment after its
             coil (fastest as it gets there, never a jump on the screen), pressed down where the last one bit
     delay   reared up 7 m, hood spread, swaying slowly, slowly... then down on her from above
     rush    coiled low, then its whole body launched at her along the ground (its tail last), a bite at the end, and it
             coils again where it landed
     sweep   its tail swung round it along the ground in a full circle, its head drawn up out of the way
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32 } from './stylized-nature.js';
import { TAU, clamp, smooth, mix, bump, wrap, SUB, Spring, Heading, place, cross, dot, sub, add, scale, len, norm, order, keyAt, keyEnd } from './leaf-swarm-kit.js';

export const SERPENT_MOVES = ['blow', 'combo', 'delay', 'rush', 'sweep'];

const REST = [                                                         // the line through its middle (its own frame: facing +z, y over the ground)
  [-0.6, 0.16, -2.0], [-1.6, 0.42, -1.2], [-1.95, 0.58, -0.1], [-1.25, 0.6, 0.85], [0.2, 0.6, 1.15], [1.65, 0.6, 0.5],
  [2.1, 0.6, -0.85], [1.3, 0.6, -1.95], [0.0, 0.66, -2.2], [-0.55, 1.5, -1.4], [-0.3, 3.0, -0.7], [0.25, 4.3, 0.15],
  [0.15, 4.95, 1.15], [0.0, 4.7, 2.15], [0.0, 4.35, 2.95],
];
const SN = REST.length, FRAMES = 96;
// the strike's neck and head (scaled along to reach her where she is: reach)
const STRIKE = { 8: [0.1, 0.62, -1.7], 9: [-0.3, 1.05, -0.5], 10: [-0.15, 1.75, 1.0], 11: [0.0, 2.15, 2.9], 12: [0.0, 2.0, 4.9], 13: [0.0, 1.7, 6.6] };
const DRAWN = { 9: [-0.6, 1.4, -1.6], 10: [-0.35, 2.7, -1.45], 11: [0.1, 4.1, -1.35], 12: [0.1, 5.2, -0.75], 13: [0.0, 5.35, 0.15] };
const DRAWN2 = { 9: [-0.6, 1.4, -1.7], 10: [-0.35, 2.75, -1.6], 11: [0.1, 4.15, -1.5], 12: [0.1, 5.3, -0.9], 13: [0.0, 5.5, 0.0] };
const DRAWN_LOW = { 9: [-0.55, 1.4, -1.5], 10: [-0.3, 2.5, -1.2], 11: [0.1, 3.7, -1.0], 12: [0.1, 4.6, -0.4], 13: [0.0, 4.75, 0.4] };
const REAR = { 9: [-0.3, 2.0, -1.2], 10: [0.0, 4.2, -1.0], 11: [0.0, 6.0, -0.55], 12: [0.0, 7.1, 0.25], 13: [0.0, 7.3, 1.3] };
const COIL_LOW = { 9: [-0.45, 0.9, -0.9], 10: [-0.2, 1.3, 0.2], 11: [0.1, 1.5, 1.2], 12: [0.05, 1.45, 2.0], 13: [0.0, 1.3, 2.6] };
// launched: its neck and head low and straight out, its body a line behind it
const LUNGE = { 0: [0.3, 0.2, -9.6], 1: [-0.2, 0.4, -8.4], 2: [0.25, 0.55, -7.2], 3: [-0.2, 0.6, -6.0], 4: [0.2, 0.62, -4.8], 5: [-0.15, 0.62, -3.6],
  6: [0.1, 0.62, -2.5], 7: [-0.05, 0.62, -1.5], 8: [0.0, 0.66, -0.6], 9: [0.0, 0.8, 0.5], 10: [0.0, 0.9, 1.9], 11: [0.0, 1.0, 3.2], 12: [0.0, 1.0, 4.4], 13: [0.0, 0.95, 5.5] };
const NECK_UP = { 9: [-0.5, 1.8, -1.8], 10: [-0.3, 3.4, -1.8], 11: [0.0, 5.0, -1.6], 12: [0.0, 6.0, -1.0], 13: [0.0, 6.2, -0.1] };
// its combo's: drawn back into an S on one side of the line to her (S_R: its neck bowed out to its left, its head back
// to its right: it goes from there across to her other side), the same mirrored, and drawn up high for the last one
const mirror = pts => Object.fromEntries(Object.entries(pts).map(([k, p]) => [k, [-p[0], p[1], p[2]]]));
const S_R = { 9: [-0.3, 1.35, -1.5], 10: [0.75, 2.45, -1.3], 11: [0.6, 3.65, -1.15], 12: [-0.65, 4.45, -0.6], 13: [-1.45, 4.5, 0.3] };
const S_L = mirror(S_R);
const HIGH = { 9: [-0.6, 1.45, -1.75], 10: [-0.4, 2.85, -1.75], 11: [0.1, 4.3, -1.75], 12: [0.1, 5.5, -1.25], 13: [0.0, 5.8, -0.4] };
// bitten: its head pressed down where it landed, its neck sagging behind it
const BITTEN = { 8: [0.1, 0.62, -1.7], 9: [-0.3, 1.0, -0.5], 10: [-0.15, 1.55, 1.0], 11: [0.0, 1.8, 2.9], 12: [0.0, 1.6, 4.9], 13: [0.0, 1.3, 6.5] };
const DRIVE = [0.55, 0.8, 0.92, 1, 1, 1, 1, 1, 1, 1];                    // (how much of a key's drive each point of its coil takes: its tail's tip the least)

// ---- its blows. A key's points hold from its time on (the springs carry the body there). track: how fast it turns after
// her (0: committed); aim: its head's way off the line to her (rad); reach: its strike drawn out to where she is;
// lunge: its whole body launched at her; sweep: its tail swung round; sway: its raised neck swaying slowly; face: its
// points turned to the line to her (as a strike's are, but not drawn out); drive: its coil carried so many metres toward
// her (back from her: under 0), the weight behind a strike: each point of it follows on its own spring, its tail last.
// Its blows land (hits): 'bite' where its head is at `at` (thud: the ground jolts with it, dust under its head),
// 'plunge' where its head comes down, 'trail' along its tail while it sweeps.
// THE COMBO IS ONE MOVEMENT: a key is sent before the one before it has settled (the springs keep what speed they have),
// so its head never stands between two strikes; a strike is held no harder than pull ~1 (its head some 60 m/s at its
// fastest: over a metre a frame at 60 would be a jump on the screen).
const MOVES = {
  blow: {
    keys: [
      // drawn back into an S, its coil gathered back under it (its weight on its tail), its hood spreading
      { at: 0, beat: 'ถอยคอ ง้าง…', z: 0.85, pull: 0.55, hood: 1, jaw: 0.3, pts: DRAWN, face: true, drive: -0.5, aimDown: 0.5, track: 1.4 },
      // held a breath, trembling, still creeping back and up (never quite still)
      { at: 0.34, beat: 'ถอยคอ ง้าง…', z: 1.0, pull: 0.3, hood: 1.15, jaw: 0.4, tremble: 1, pts: HIGH, face: true, drive: -0.75, aimDown: 0.55, track: 0.5 },
      // the strike: its coil first, then its head let go (fastest as it gets there), along the ground at her
      { at: 0.6, beat: 'ฉก!', z: 0.66, pull: 0.45, hood: 0.8, jaw: 0.7, strike: true, pts: STRIKE, reach: true, drive: 1.0, aimDown: 0.25, head: 1.15, track: 0 },
      { at: 0.67, beat: 'ฉก!', z: 0.64, pull: 0.85, hood: 0.7, jaw: 1, strike: true, pts: STRIKE, reach: true, drive: 1.0, aimDown: 0.25, head: 1.15, track: 0 },
      // its jaws shut on her, its head pressed down where it bit
      { at: 0.8, beat: 'งับ!', z: 0.8, pull: 0.9, hood: 0.75, jaw: 0, strike: true, pts: BITTEN, reach: true, drive: 0.85, aimDown: 0.4, head: 1.15, track: 0 },
      // drawn back up, heavily (a heavy thing does not snap back)
      { at: 1.12, beat: 'ถอยกลับ', z: 0.8, pull: 0.45, release: true, track: 0.5 },
      { at: 1.95, end: true },
    ],
    hits: [{ at: 0.8, kind: 'bite', radius: 2.2, hurt: 2.0, power: 0.8, thud: 0.8 }],
  },
  combo: {
    keys: [
      // gathered back to its right, its coil drawn in; across to her left side (its coil goes first, then its head is
      // let go: fastest as it gets there); the bite: its jaws shut as it lands
      { at: 0, beat: 'คอมโบ 1…', z: 0.8, pull: 0.7, hood: 0.9, jaw: 0.3, pts: S_R, face: true, drive: -0.45, aimDown: 0.45, track: 2 },
      { at: 0.27, beat: 'ฉก!', z: 0.66, pull: 0.45, hood: 0.8, jaw: 0.7, strike: true, pts: STRIKE, reach: true, aim: 0.38, drive: 0.7, aimDown: 0.25, head: 1.1, track: 0 },
      { at: 0.34, beat: 'ฉก!', z: 0.66, pull: 0.9, hood: 0.7, jaw: 1, strike: true, pts: STRIKE, reach: true, aim: 0.38, drive: 0.7, aimDown: 0.25, head: 1.1, track: 0 },
      { at: 0.46, beat: 'งับ!', z: 0.66, pull: 0.9, hood: 0.7, jaw: 0, strike: true, pts: STRIKE, reach: true, aim: 0.38, drive: 0.7, aimDown: 0.25, head: 1.1, track: 0 },
      // straight back up that side into the S the other way (not waited for: the second goes while it still draws back)
      { at: 0.53, beat: 'คอมโบ 2…', z: 0.74, pull: 0.62, hood: 0.95, jaw: 0.35, pts: S_L, face: true, drive: -0.45, aimDown: 0.45, track: 2.2 },
      { at: 0.79, beat: 'ฉก!', z: 0.66, pull: 0.45, hood: 0.8, jaw: 0.7, strike: true, pts: STRIKE, reach: true, aim: -0.38, drive: 0.7, aimDown: 0.25, head: 1.1, track: 0 },
      { at: 0.86, beat: 'ฉก!', z: 0.66, pull: 0.9, hood: 0.7, jaw: 1, strike: true, pts: STRIKE, reach: true, aim: -0.38, drive: 0.7, aimDown: 0.25, head: 1.1, track: 0 },
      { at: 0.98, beat: 'งับ!', z: 0.66, pull: 0.9, hood: 0.7, jaw: 0, strike: true, pts: STRIKE, reach: true, aim: -0.38, drive: 0.7, aimDown: 0.25, head: 1.1, track: 0 },
      // a longer breath: swung up to the middle, hood wide, and still creeping back and up while it waits
      { at: 1.05, beat: 'คอมโบ 3…', z: 0.78, pull: 0.55, hood: 1.2, jaw: 0.4, pts: DRAWN2, face: true, drive: -0.6, aimDown: 0.55, track: 1.6 },
      { at: 1.33, beat: 'คอมโบ 3…', z: 1.0, pull: 0.3, hood: 1.3, jaw: 0.45, tremble: 1, pts: HIGH, face: true, drive: -0.75, aimDown: 0.6, track: 1.2 },
      // the third straight at her and further, its whole coil behind it; its head pressed down where it bit
      { at: 1.6, beat: 'ฉก!', z: 0.66, pull: 0.45, hood: 0.8, jaw: 0.7, strike: true, pts: STRIKE, reach: true, more: 1.2, drive: 1.1, aimDown: 0.22, head: 1.2, track: 0 },
      { at: 1.67, beat: 'ฉก!', z: 0.64, pull: 0.82, hood: 0.7, jaw: 1, strike: true, pts: STRIKE, reach: true, more: 1.2, drive: 1.1, aimDown: 0.22, head: 1.2, track: 0 },
      { at: 1.8, beat: 'งับ!', z: 0.8, pull: 0.9, hood: 0.75, jaw: 0, strike: true, pts: BITTEN, reach: true, more: 1.2, drive: 0.9, aimDown: 0.4, head: 1.2, track: 0 },
      { at: 2.12, beat: 'ถอยกลับ', z: 0.8, pull: 0.45, release: true, track: 0.5 },          // (heavily, as the single strike's)
      { at: 2.9, end: true },
    ],
    hits: [{ at: 0.46, kind: 'bite', radius: 2.0, hurt: 1.9, power: 0.55 }, { at: 0.98, kind: 'bite', radius: 2.0, hurt: 1.9, power: 0.55 },
      { at: 1.8, kind: 'bite', radius: 2.2, hurt: 2.1, power: 0.85, thud: 0.9 }],
  },
  delay: {
    keys: [
      { at: 0, beat: 'ชูคอสูง…', z: 0.72, pull: 0.85, hood: 1.35, jaw: 0.35, pts: REAR, aimDown: 0.7, track: 1.2 },
      { at: 0.55, beat: 'เงื้อค้าง…', z: 0.85, pull: 0.55, hood: 1.4, jaw: 0.3, pts: REAR, sway: 1, aimDown: 0.75, track: 0.55 },
      { at: 1.95, beat: 'จู่โจม!', z: 0.64, pull: 2.8, hood: 0.8, jaw: 1, strike: true, plunge: true, aimDown: 1.1, head: 1.0, track: 0 },
      { at: 2.12, beat: 'งับ!', z: 0.66, pull: 2.2, hood: 0.8, jaw: 0, strike: true, plunge: true, aimDown: 1.1, head: 1.0, track: 0 },
      { at: 2.5, beat: 'ถอยกลับ', z: 0.68, pull: 0.8, release: true, track: 0.4 },
      { at: 3.25, end: true },
    ],
    hits: [{ at: 2.12, kind: 'plunge', radius: 3.5, hurt: 2.6, power: 1 }],
  },
  rush: {
    keys: [
      { at: 0, beat: 'ขดตัว…', z: 0.72, pull: 1.0, hood: 0.6, jaw: 0.25, pts: COIL_LOW, aimDown: 0.2, track: 2 },
      { at: 0.42, beat: 'พุ่ง!', z: 0.66, pull: 1.6, hood: 0.5, jaw: 1, strike: true, lunge: { to: 0.84 }, pts: LUNGE, aimDown: 0.12, head: 1.1, track: 0 },
      { at: 0.84, beat: 'งับ!', z: 0.66, pull: 1.6, hood: 0.5, jaw: 0, strike: true, pts: LUNGE, aimDown: 0.12, head: 1.1, track: 0 },
      { at: 1.1, beat: 'ขดกลับ', z: 0.66, pull: 0.85, release: true, track: 0.6 },
      { at: 2.2, end: true },
    ],
    hits: [{ at: 0.84, kind: 'bite', radius: 2.4, hurt: 2.3, power: 1 }],
  },
  sweep: {
    keys: [
      { at: 0, beat: 'ง้างหาง…', z: 0.72, pull: 0.9, tail: 2.2, hood: 1.0, jaw: 0.3, pts: NECK_UP, sweep: { from: -1.4, to: -1.4 }, aimDown: 0.6, track: 1.4 },
      { at: 0.45, beat: 'ฟาดหาง!', z: 0.66, pull: 1.6, tail: 3.2, hood: 1.0, jaw: 0.5, pts: NECK_UP, sweep: { from: -1.4, to: -1.4 + TAU - 0.25 }, aimDown: 0.6, track: 0 },
      { at: 1.08, beat: 'ฟาดหาง!', z: 0.7, pull: 1.0, hood: 0.8, jaw: 0.2, pts: NECK_UP, aimDown: 0.5, track: 0 },
      { at: 1.3, beat: 'ถอยกลับ', z: 0.68, pull: 0.8, release: true, track: 0.5 },
      { at: 2.0, end: true },
    ],
    hits: [{ at: 0.45, kind: 'trail', until: 1.08, radius: 1.6, hurt: 1.6, power: 0.7 }],
  },
};
const ENTER = {
  keys: [
    { at: 0, beat: '', z: 0.7, pull: 1.6, hood: 0, jaw: 0, pts: { 9: [-0.6, 0.7, -1.2], 10: [-0.3, 0.75, 0.2], 11: [0.1, 0.75, 1.5], 12: [0.1, 0.7, 2.6], 13: [0.0, 0.75, 3.4] }, aimDown: 0, track: 0.3 },
    { at: 0.62, beat: '', z: 0.58, pull: 1.0, hood: 1.2, jaw: 0.65, pts: { 10: [-0.35, 3.1, -0.9], 11: [0.2, 4.6, -0.2], 12: [0.15, 5.4, 0.8], 13: [0.0, 5.3, 1.85] }, aimDown: 0.2, track: 0.6 },
    { at: 1.35, beat: '', z: 0.66, pull: 0.85, release: true, track: 1 },
    { at: 2.0, end: true },
  ],
  hits: [],
};

function radius(s) {
  let r = 0.12 + 0.5 * smooth(0, 0.16, s);
  r += 0.06 * bump(s, 0.42, 0.2);
  r -= 0.1 * smooth(0.66, 0.8, s);
  r += 0.3 * bump(s, 0.955, 0.04);
  return r * (1 - 0.5 * smooth(0.975, 1.0, s));
}
const HOOD_AT = 0.85, HOOD_W = 0.045, JAW_AT = 0.935, FAR = 12, NEAR = 8.5, SLIDE = 1.6;

export function createSerpent(count, seed, { heightAt = () => 0 } = {}) {
  const rnd = mulberry32(seed * 6271 + 29);
  // ---- its leaves' places: along it (as much as it is thick), round it (the coil's belly is on the ground: none there)
  const raw = [];
  while (raw.length < count) {
    const s = rnd(), r = radius(s) * (1 + 0.6 * bump(s, HOOD_AT, HOOD_W));
    if (rnd() * 0.95 > r) continue;
    const a = (rnd() * 2 - 1) * Math.PI;
    if (s < 0.6 && Math.abs(a) > 0.74 * Math.PI) continue;
    const depth = 1.03 - 0.36 * Math.pow(rnd(), 1.6);
    const radial = [0, Math.cos(a), Math.sin(a)];                       // (T, U, B) frame: 0 along, cos up, sin across
    const hood = bump(s, HOOD_AT, HOOD_W), head = smooth(0.9, 0.95, s);
    const j = [(rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3];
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
  const restH = s => { const f = s * (SN - 1), k = Math.min(SN - 2, Math.floor(f)), t = f - k; return mix(REST[k][1], REST[k + 1][1], t); };
  const ord = order(raw.map(r => restH(r.s) / 5 + r.s * 0.4), rnd);
  const SL = new Float32Array(count * 4), DL = new Float32Array(count * 3), XL = new Float32Array(count * 3), AO = new Float32Array(count), SZ = new Float32Array(count);
  ord.forEach((ri, i) => {
    const r = raw[ri];
    SL.set([r.s, Math.cos(r.a), Math.sin(r.a), r.depth], i * 4); DL.set(r.d, i * 3); XL.set(r.sd, i * 3); AO[i] = r.ao;
    SZ[i] = 0.78 * (1 - 0.22 * smooth(0.88, 0.95, r.s)) * (0.75 + 0.25 * smooth(0, 0.12, r.s));     // (smaller leaves: a sleek snake; smaller still on its head and tail)
  });

  // ---- its place, heading, and the springs of its middle line (in the world: the head's the quickest)
  const at0 = { x: 0, z: 0 }, heading = new Heading(0, 0.75, 3.5);
  const pts = REST.map((p, k) => [0, 1, 2].map(c => new Spring(0, mix(6, 24, (k / (SN - 1)) ** 1.6), 0.62)));
  const hood = new Spring(0.2, 9, 0.6), jaw = new Spring(0.05, 22, 0.55);
  const W3 = [0, 0, 0];
  function settle() {
    REST.forEach((p, k) => { place(W3, p[0], p[1], p[2], at0.x, at0.z, heading.yaw); W3[1] += heightAt(W3[0], W3[2]); pts[k].forEach((s, c) => s.set(W3[c])); });
  }
  settle();
  const form = {
    name: 'serpent', count, height: 5.5, state: 'idle', time: 0, move: null, beat: '', grip: 1, puff: 0,
    place: at0, get heading() { return heading.yaw; },
    core: new THREE.Vector3(), coreShow: 0, eyes: [{ at: new THREE.Vector3(), size: 0.17 }, { at: new THREE.Vector3(), size: 0.17 }], eyeOpen: 1,
    contacts: [{ x: 0, z: 0, r: 3.1, k: 0.75 }, { x: 0, z: 0, r: 1.2, k: 0 }],
    focus: new THREE.Vector3(0, 2.5, 1.2), onEvent: null, body: { x: 0, z: 0, r: 2.3 },
  };
  let clock = rnd() * 10, move = null, keys = null, hits = [], hitDone = [], hoodWait = 3, hoodHold = 0, speed = 0, sliding = false, lunge = null, trailT = 0, committed = null, reachK = 1;
  const look = new THREE.Vector3(0, 1.5, 12);
  const emit = e => form.onEvent?.(e);
  form.enter = (where = null) => {
    if (where) { at0.x = where.x; at0.z = where.z; heading.set(where.yaw ?? heading.yaw); }
    move = 'enter'; keys = ENTER.keys; hits = ENTER.hits; hitDone = []; lunge = null; committed = null;
    form.state = 'enter'; form.time = 0; form.move = null; speed = 0; sliding = false;
    settle();
  };
  form.attack = (name = 'blow') => {
    if (form.state !== 'idle' || !MOVES[name]) return false;
    move = name; keys = MOVES[name].keys; hits = MOVES[name].hits; hitDone = hits.map(() => false); lunge = null; committed = null; trailT = 0; reachK = 1;
    form.state = 'attack'; form.time = 0; form.move = name; speed = 0; sliding = false;
    return true;
  };

  // ---- its middle line now: a smooth curve through the points, cut into frames evenly along it
  const DENSE = (SN - 1) * 10 + 1, dense = new Float64Array(DENSE * 3), cum = new Float64Array(DENSE);
  const C = new Float64Array(FRAMES * 3), T = new Float64Array(FRAMES * 3), U = new Float64Array(FRAMES * 3), Bv = new Float64Array(FRAMES * 3);
  function curve() {
    const P = k => pts[clamp(k, 0, SN - 1)].map(s => s.v);
    let o = 0;
    for (let k = 0; k < SN - 1; k++) {
      const p0 = k > 0 ? P(k - 1) : sub(scale(P(0), 2), P(1)), p1 = P(k), p2 = P(k + 1), p3 = k < SN - 2 ? P(k + 2) : sub(scale(P(SN - 1), 2), P(SN - 2));
      for (let j = 0; j < 10; j++) {
        const t = j / 10, t2 = t * t, t3 = t2 * t;
        for (let c = 0; c < 3; c++)
          dense[o * 3 + c] = 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3);
        o++;
      }
    }
    dense.set(P(SN - 1), o * 3);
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
      u = sub(u, scale(t, dot(u, t)));
      if (len(u) < 1e-4) u = [0, 1, 0];
      U.set(norm(u), f * 3);
    }
    const th = [T[FRAMES * 3 - 3], T[FRAMES * 3 - 2], T[FRAMES * 3 - 1]], uh = [U[FRAMES * 3 - 3], U[FRAMES * 3 - 2], U[FRAMES * 3 - 1]];
    let want = sub([0, 1, 0], scale(th, th[1]));
    want = len(want) < 1e-3 ? uh : norm(want);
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
    const k0 = keys ? keyAt(keys, form.time) : null;
    if (k0 && k0.end) { keys = null; move = null; form.state = 'idle'; form.move = null; }
    const key = keys ? keyAt(keys, form.time) : null;
    const toX = look.x - at0.x, toZ = look.z - at0.z, dist = Math.hypot(toX, toZ), want = Math.atan2(toX, toZ);
    // ---- where it goes: its coil slides toward her when she is far; its lunge
    if (!keys) {
      if (!sliding && dist > FAR) sliding = true;
      if (sliding && dist < NEAR) sliding = false;
      speed += clamp((sliding ? SLIDE : 0) - speed, -2 * dt, 1.5 * dt);
      heading.toward(want, dt, sliding ? 1.1 : 0.8);
    } else {
      speed += clamp(-speed, -3 * dt, 3 * dt);
      const tr = key.track ?? 0;
      if (tr > 0) heading.toward(want, dt, tr); else heading.hold(dt);
    }
    if (key && key.lunge && !lunge) {
      // its head to land just before her: its body carried so far, or (nearer than its reach) its reach drawn in
      const reach = dist - 0.4, d = clamp(reach - 5.5, 0, 10);
      reachK = clamp(reach / 5.5, 0.35, 1);
      lunge = { t0: key.at, t1: key.lunge.to, x0: at0.x, z0: at0.z, x1: at0.x + toX / (dist || 1) * d, z1: at0.z + toZ / (dist || 1) * d };
    }
    if (lunge) {
      const s = clamp((form.time - lunge.t0) / (lunge.t1 - lunge.t0), 0, 1), e = 1 - (1 - s) * (1 - s);
      at0.x = mix(lunge.x0, lunge.x1, e); at0.z = mix(lunge.z0, lunge.z1, e);
      if (s >= 1) lunge = null;
    } else {
      at0.x += Math.sin(heading.yaw) * speed * dt; at0.z += Math.cos(heading.yaw) * speed * dt;
    }
    // her place in its own frame, kept from when it struck (a strike goes where she WAS)
    const lx = toX * Math.cos(heading.yaw) - toZ * Math.sin(heading.yaw), lz = toX * Math.sin(heading.yaw) + toZ * Math.cos(heading.yaw);
    if (key && key.track === 0) { if (!committed) committed = { lx, lz, y: look.y }; } else committed = null;
    const her = committed || { lx, lz, y: look.y };
    // ---- where each point is sent (its own frame): its sway and slither, or the move's key pose
    const w = TAU * 0.3 * clock;
    const tgt = REST.map(p => p.slice());
    const rip = 0.1 + 0.25 * smooth(0.2, 1.4, speed);
    for (let k = 1; k <= 8; k++) {                                     // the coil slithers: a ripple runs along it (more as it goes)
      const a = Math.sin(w * (1.7 + 2 * smooth(0.2, 1.4, speed)) - k * 0.9) * rip;
      const p = REST[k], o = [p[0] - 0.1, p[2] + 0.5], l = Math.hypot(o[0], o[1]) || 1;
      tgt[k][0] += o[0] / l * a; tgt[k][2] += o[1] / l * a;
    }
    const swayAmp = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.12, 0.3, 0.5, 0.62, 0.6];
    for (let k = 9; k <= 13; k++) {
      tgt[k][0] += swayAmp[k] * Math.sin(w + k * 0.45);
      tgt[k][1] += 0.12 * Math.sin(w * 2 + k * 0.7) * (k - 8) / 5;
      tgt[k][2] += 0.15 * Math.sin(w * 0.5 + k * 0.3) * (k - 8) / 5;
    }
    let pull = 1, z = 0.62, hoodTo = 0.2, jawTo = 0.05, aimDown = 0.32, headLen = 0.95, tremble = 0, strike = false;
    form.beat = sliding ? 'งูใบไม้ · เลื้อยเข้าหา' : 'งูใบไม้ · ชูคอ แผ่แม่เบี้ย';
    hoodWait -= dt;
    if (!keys && hoodWait < 0 && hoodHold <= 0) { hoodHold = 1.3; hoodWait = 4 + rnd() * 3; }
    if (hoodHold > 0) { hoodHold -= dt; hoodTo = 1; jawTo = 0.22; }
    let aimYaw = null;                                                 // (the way its head is turned, when a key says: else at her)
    if (key) {
      if (key.beat) form.beat = key.beat;
      pull = key.pull; z = key.z; tremble = key.tremble || 0; strike = !!key.strike;
      if (!key.release) {
        hoodTo = key.hood; jawTo = key.jaw; aimDown = key.aimDown ?? aimDown; headLen = key.head ?? headLen;
        const ang = key.aim || 0;
        if (key.pts) {
          // a strike reaches out to where she was (each point of it further on as she is further), turned off the line to
          // her by its aim
          const herZ = Math.hypot(her.lx, her.lz), herA = Math.atan2(her.lx, her.lz) + ang;
          const sc = key.reach ? clamp((herZ - 1.0 + (key.more || 0)) / 6.6, 0.45, 1.25) : 1;
          const turn = key.reach || key.face ? herA : ang;
          for (const [i, p] of Object.entries(key.pts)) {
            const k = +i;
            let x = p[0], y = p[1], zz = p[2];
            if (key.reach && k >= 10) zz = mix(p[2], p[2] * sc, (k - 9) / 4);
            if (key.pts === LUNGE) zz *= reachK;                            // (launched at her from nearer than its length: it reaches no further than her)
            if (turn) { const c = Math.cos(turn), s = Math.sin(turn); const x2 = x * c + zz * s; zz = -x * s + zz * c; x = x2; }
            tgt[k] = [x, y, zz];
          }
          aimYaw = key.reach ? herA : ang || null;
        }
        if (key.drive) {
          // its coil carried toward her (or back from her): the weight behind a strike
          const a = Math.atan2(her.lx, her.lz) + ang, dx = Math.sin(a) * key.drive, dz = Math.cos(a) * key.drive;
          for (let k = 0; k <= 9; k++) { tgt[k][0] += dx * DRIVE[k]; tgt[k][2] += dz * DRIVE[k]; }
        }
        if (key.plunge) {
          // down on her from above: its head to where she was, its neck arched over behind it
          const d = clamp(Math.hypot(her.lx, her.lz) - 0.4, 2.5, 8), a = Math.atan2(her.lx, her.lz), c = Math.cos(a), s = Math.sin(a);
          const P = { 9: [0, 2.0, -1.0], 10: [0, 4.1, 0.1 * d], 11: [0, 5.0, 0.45 * d], 12: [0, 3.6, 0.78 * d], 13: [0, 1.2, d] };
          for (const [i, p] of Object.entries(P)) tgt[+i] = [p[2] * s, p[1], p[2] * c];
          aimYaw = a;
        }
        if (key.sway) {
          const sw = Math.sin(clock * 2.4) * 0.9, sw2 = Math.sin(clock * 2.4 - 0.6) * 0.5;
          for (let k = 11; k <= 13; k++) tgt[k][0] += (k === 11 ? sw2 : sw) * (k - 10) / 3;
        }
        if (key.sweep) {
          // its tail out along the ground round it, as a whip goes: its body ahead, its tip trailing behind
          const span = Math.max(0.05, keyEnd(keys, key.at) - key.at), e = smooth(0, 1, (form.time - key.at) / span);
          const th = mix(key.sweep.from, key.sweep.to, e);
          const R = [6.8, 5.9, 5.0, 4.1, 3.3, 2.7, 2.3, 2.0];
          for (let k = 0; k <= 7; k++) {
            const a = th - (7 - k) * 0.2;
            tgt[k] = [Math.sin(a) * R[k], k === 0 ? 0.22 : 0.45 + 0.02 * k, Math.cos(a) * R[k] - 0.6];
          }
        }
      }
    }
    if (tremble) for (let k = 10; k <= 13; k++) tgt[k][0] += Math.sin(clock * 57 + k) * 0.03;
    // its head points at her (down a little), from the point before it; committed, where she was
    const h = tgt[13];
    const herL = [her.lx, her.y - heightAt(at0.x, at0.z), her.lz];
    let aim = norm([herL[0] - h[0], herL[1] - h[1], herL[2] - h[2]]);
    if (aimYaw !== null && !key?.plunge) { const c = Math.cos(aimYaw), s = Math.sin(aimYaw); aim = norm([s * 0.85, -0.1, c * 0.85]); }
    aim = norm([aim[0] * 0.85, aim[1] * 0.85 - aimDown, aim[2] * 0.85]);
    tgt[14] = add(h, scale(aim, headLen));
    // ---- the points carried there in the world (each over the ground where it is)
    for (let k = 0; k < SN; k++) {
      place(W3, tgt[k][0], tgt[k][1], tgt[k][2], at0.x, at0.z, heading.yaw);
      W3[1] += heightAt(W3[0], W3[2]);
      const tk = key && !key.release && key.tail && k <= 7 ? key.tail : 1;      // (its tail held harder while it sweeps: it keeps up)
      for (let c = 0; c < 3; c++) { const s = pts[k][c]; s.to = W3[c]; s.z = z; s.k = pull * tk; }
    }
    hood.to = hoodTo; jaw.to = jawTo;
    jaw.k = strike ? 2 : 1;
    const n = Math.max(1, Math.ceil(dt / SUB)), hs = dt / n;
    for (let i = 0; i < n; i++) { for (const p of pts) for (const s of p) s.step(hs); hood.step(hs); jaw.step(hs); }
    // (the coil never sinks into the ground)
    for (let k = 0; k <= 9; k++) { const p = pts[k], gy = heightAt(p[0].v, p[2].v) + 0.14; if (p[1].v < gy) { p[1].v = gy; if (p[1].u < 0) p[1].u = 0; } }
    curve();
    form.grip = strike ? 1.9 : key && key.sweep ? 1.6 : 1;
    form.puff = 0.035 * Math.sin(TAU * 0.3 * clock);
    // ---- its blows land
    const [hk, ht] = frameAt(0.985), head = lerp3(C, hk, ht);
    hits.forEach((hd, i) => {
      if (hitDone[i] || form.time < hd.at) return;
      if (hd.kind === 'trail') {
        if (form.time > hd.until) { hitDone[i] = true; return; }
        trailT -= dt;
        if (trailT <= 0) {
          trailT = 0.04;
          const near = [0.0, 0.06, 0.14].map(s => { const [k, t] = frameAt(s); return lerp3(C, k, t); });
          emit({ type: 'trail', at: new THREE.Vector3(near[0][0], 0, near[0][2]), near, dust: [near[0]], radius: hd.radius, hurt: hd.hurt, power: hd.power, move });
        }
        return;
      }
      hitDone[i] = true;
      const gy = heightAt(head[0], head[2]);
      emit({ type: hd.kind === 'plunge' ? 'hit' : 'bite', at: new THREE.Vector3(head[0], hd.kind === 'plunge' ? gy : head[1], head[2]), near: [head], radius: hd.radius, hurt: hd.hurt, power: hd.power, move });
      if (hd.thud) emit({ type: 'step', at: new THREE.Vector3(head[0], gy, head[2]), power: hd.thud });
    });
    // ---- its heart sits in its throat: its open jaws show it
    const [ck, ct] = frameAt(0.93), cc = lerp3(C, ck, ct);
    form.core.set(cc[0], cc[1], cc[2]);
    form.coreShow = smooth(0.55, 0.95, jaw.v) * 0.85;
    const [ek, et] = frameAt(0.955), ec = lerp3(C, ek, et), eu = lerp3(U, ek, et), eb = lerp3(Bv, ek, et), et3 = lerp3(T, ek, et);
    const er = radius(0.955) * 0.96;
    for (const [i, sd] of [[0, 1], [1, -1]]) {
      const p = add(add(ec, scale(eu, er * 0.62)), add(scale(eb, sd * er * 0.75), scale(et3, 0.12)));
      form.eyes[i].at.set(p[0], p[1], p[2]);
    }
    form.eyeOpen = 1 + 0.4 * smooth(0.3, 1, hood.v);
    let sx = 0, sz = 0;
    const nC = Math.floor(FRAMES * 0.55) + 1;
    for (let f = 0; f < nC; f++) { sx += C[f * 3]; sz += C[f * 3 + 2]; }
    form.contacts[0].x = sx / nC; form.contacts[0].z = sz / nC;
    form.contacts[1].x = head[0]; form.contacts[1].z = head[2]; form.contacts[1].k = 0.7 * (1 - smooth(1.2, 3.2, head[1] - heightAt(head[0], head[2])));
    form.focus.set(sx / nC, heightAt(at0.x, at0.z) + 2.4, sz / nC);
    form.body.x = sx / nC; form.body.z = sz / nC;
  };

  form.write = (P, D, S, V, A, Z) => {
    const flare = hood.v, open = jaw.v;
    const [jk, jt] = frameAt(JAW_AT), jc = lerp3(C, jk, jt), jb = norm(lerp3(Bv, jk, jt)), ju = lerp3(U, jk, jt);
    const jr = radius(JAW_AT);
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
      const r = radius(s) * dp, ru = r * (1 - 0.4 * hb), rb = r * (1 + 1.5 * hb);
      let p = [mix(C[k3], C[k3 + 3], t) + ux * ca * ru + bx * sa * rb, mix(C[k3 + 1], C[k3 + 4], t) + uy * ca * ru + by * sa * rb, mix(C[k3 + 2], C[k3 + 5], t) + uz * ca * ru + bz * sa * rb];
      const dl0 = DL[i3], dl1 = DL[i3 + 1], dl2 = DL[i3 + 2], xl0 = XL[i3], xl1 = XL[i3 + 1], xl2 = XL[i3 + 2];
      let d = [tx * dl0 + ux * dl1 + bx * dl2, ty * dl0 + uy * dl1 + by * dl2, tz * dl0 + uz * dl1 + bz * dl2];
      let x = [tx * xl0 + ux * xl1 + bx * xl2, ty * xl0 + uy * xl1 + by * xl2, tz * xl0 + uz * xl1 + bz * xl2];
      let v = [ux * ca + bx * sa, uy * ca + by * sa, uz * ca + bz * sa];
      if (hb > 0.01) {                                                 // (spread, the hood's leaves fan out round it)
        const kk = Math.min(1, hb) * 0.8;
        d = [mix(d[0], v[0] * 0.85 - tx * 0.35, kk), mix(d[1], v[1] * 0.85 - ty * 0.35, kk), mix(d[2], v[2] * 0.85 - tz * 0.35, kk)];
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
      if (Z) Z[i] = SZ[i];
    }
  };
  form.update(0, null);
  return form;
}
