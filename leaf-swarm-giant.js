/* ==========================================================================
   leaf-swarm-giant.js  —  the leaf swarm boss as a giant: a hunched figure of leaves 6 m high, long arms with fists like
   boulders. One job: where each of its leaves should be this frame, and how it moves (leaf-swarm-forms.js hands it to the
   swarm; leaf-swarm-kit.js is what it is built with).

   It stands in the world: its middle at (place), facing (heading), and it turns after whom it looks at no faster than its
   bulk allows. Its feet are planted where they stand. Too far from her (9 m) it walks at her, and stops 6.5 m off: a heavy
   walk in time with its stride (2.8 m, one foot after the other, each in the air four tenths of it, a step a little under
   a second), each foot set down a little ahead of its hip and lifted again a little behind it, so its legs reach and do
   not slide; its body high as a foot passes and dropping as the foot lands, rolling over the foot it stands on, its hips
   and shoulders turning against each other, its long arms swinging against its legs. Standing, a foot left too far from its
   place (by a turn, a blow) steps back to it. Each footfall is felt in its weight (an event: a little dust, its body
   dipping, the ground jolting a little).

   Its blows (a souls game's boss: each read by its wind-up, tracking her while it winds up, committed once it swings):
     blow    both fists raised over its head, held a moment, brought down on the ground before it
     combo   three in a row, ONE MOVEMENT (no blow stands before the next begins): a right hook (it steps in on its left
             foot, its hips and chest turned into it, then its shoulder, then its elbow let go: the fist lands on her and
             is dragged on across), the left hook thrown out of the first one's swing the same way off the other foot, the
             right arm carried on round behind it and up over its head as it rises; a held breath; then it drops its
             weight on a last step and the fist comes over the top onto the ground before it, elbow last
     delay   its right fist cocked behind its head and HELD, much longer than she expects, creeping at her; then all at once
     rush    a deep crouch, its arms swung forward as its legs push, a leap at her 5 m high: its arms on up over its head,
             wide, its hands meeting there and clasped (its two fists one great hammer); hung a moment at the top, drawn
             back, its elbows up beside its head and bent hard, the fists behind it, its body bent back like a bow; then
             down hard in turn, as a whip goes: its body first, its upper arms swung over after it with its elbows still
             bent (the fists trailing), then its elbows snapped straight, the fists down on the ground where she stood as
             it jumped
     sweep   both arms out, a full turn on the spot with its fists low; then it staggers (a moment to strike it)
   A key may hold its hands together (clasp): each fist is sent to its side of the middle of the two, and each arm
   reaches for it as an arm does, at its shoulder and its elbow (holdHands), whatever its springs do between keys.
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32 } from './stylized-nature.js';
import {
  TAU, clamp, smooth, mix, wrap, SUB, Spring, Heading, place, euler, mul3, frameTurn,
  cross, dot, sub, add, scale, len, norm, order, hangDir, acrossDir, eggArea, keyAt, keyEnd,
} from './leaf-swarm-kit.js';

export const GIANT_MOVES = ['blow', 'combo', 'delay', 'rush', 'sweep'];

const BONES = [                                                       // name, pivot (rest, metres; its middle on the ground, facing +z), parent
  ['root', [0, 2.35, 0], -1], ['spine', [0, 2.95, -0.05], 0], ['chest', [0, 3.75, 0.05], 1], ['head', [0, 4.85, 0.5], 2],
  ['armA', [1.55, 4.45, 0.2], 2], ['foreA', [2.05, 3.05, 0.35], 4], ['handA', [2.2, 1.75, 0.6], 5],
  ['armB', [-1.55, 4.45, 0.2], 2], ['foreB', [-2.05, 3.05, 0.35], 7], ['handB', [-2.2, 1.75, 0.6], 8],
  ['thighA', [0.85, 2.22, 0], 0], ['shinA', [1.12, 1.2, 0.24], 10], ['footA', [1.25, 0.32, 0.02], 11],
  ['thighB', [-0.85, 2.22, 0], 0], ['shinB', [-1.12, 1.2, 0.24], 13], ['footB', [-1.25, 0.32, 0.02], 14],
];
// (A is its left, at +x; B its right)
const FIST = { a: [2.22, 1.18, 0.72], b: [-2.22, 1.18, 0.72] };
const FIST_BONE = { a: 6, b: 9 };
// what the leaves cover: e: an egg (middle, radii), c: a tube (from, to, radii); the bone it moves with, and the bone it
// eases into near its joint (wb: how much, at most)
function shapes() {
  const S = [
    { e: [0, 2.42, -0.02], r: [0.98, 0.62, 0.84], bone: 0, open: true },                       // hips (none under them: the gap between its legs shows)
    { e: [0, 3.05, 0.1], r: [1.15, 0.8, 0.96], bone: 1, blend: 0, wb: 0.5 },                    // belly
    { e: [0, 3.95, 0.1], r: [1.62, 0.98, 1.1], bone: 2, blend: 1, wb: 0.4 },                    // chest
    { e: [0, 5.18, 0.9], r: [0.74, 0.68, 0.8], bone: 3, blend: 2, wb: 0.3 },                    // head, sunk forward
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

// its springs: the body first, then the head and arms, the forearms and fists last
const CH = {
  rx: 'body', ry: 'body', rz: 'body', ryaw: 'body', rpitch: 'body', rroll: 'body',
  sp: 'body', sy: 'body', sr: 'body', cp: 'body', cy: 'body', cr: 'body', hp: 'head', hy: 'head', hr: 'head',
  aP: 'arm', aR: 'arm', aY: 'arm', aE: 'fore', aW: 'hand', bP: 'arm', bR: 'arm', bY: 'arm', bE: 'fore', bW: 'hand',
};
const GW = { body: 13, head: 10, arm: 11, fore: 9, hand: 8 };
const ARM = { aP: 'a', aR: 'a', aY: 'a', aE: 'a', aW: 'a', bP: 'b', bR: 'b', bY: 'b', bE: 'b', bW: 'b' };
const BASE = {                                                         // how it stands (its sway is laid on this)
  rx: 0, ry: -0.12, rz: 0, ryaw: 0, rpitch: 0.1, rroll: 0, sp: 0.12, sy: 0, sr: 0, cp: 0.16, cy: 0, cr: 0, hp: 0, hy: 0, hr: 0,
  aP: -0.1, aR: 0.26, aY: 0.1, aE: 0.45, aW: 0.15, bP: -0.1, bR: 0.26, bY: 0.1, bE: 0.45, bW: 0.15,
};
const PULL = (b, h, a, f, d) => ({ body: b, head: h, arm: a, fore: f, hand: d });

// ---- its blows. A key pose holds from its time on; the springs carry the body between them (z: how much it runs past;
// pull: how much harder than usual each group pulls). track: how fast it turns after her meanwhile (0: committed);
// advance: metres it goes forward over the key (or { to, min, max }: as far as brings her `to` m before it, between min
// and max), pushed hardest at the key's start; with `over` (s), over that long, eased in and out, whatever keys follow;
// spin: a turn of its own over the key; leap: its jump; feet: 'plant' (they step to keep up), 'hold' (planted: only a
// key's own step moves one), 'pivot' (turned on the spot with it), 'air'; step: { foot (0 its left, 1 its right), lead,
// dur, lift, power }: that foot set down `lead` m ahead of its place under where the key's push will bring its body, in
// dur s, its weight coming down on it (power); unwind: an arm that has gone right round comes back a whole turn (the
// same pose: so it does not wind back the long way after); grip: how hard its leaves hold to it (else by its arms' pull);
// ease: { a, b }: one arm's pull apart from the other's (the arm that only follows the blow).
// Its blows land (hits): 'ground' when its fist reaches the ground after `at` (or `wait` s after at the latest), 'swing'
// at `at`, 'trail' all the while from at to until, as its fists (or its `arm`'s) sweep by, 'land' as it comes down from
// its leap
// the combo's poses: its body's (its weight back over its right leg; driven across to its left, to its right; risen to
// its full height; dropped), and each arm's, fitted so its fists are where each blow wants them (it at 0, facing +z: a
// fist cocked 6 m up behind its shoulder; down before it on its own side, 4.6 m out; dragged across low, through where
// she stands, to its far side)
const CB = {
  back: { rx: -0.3, ry: -0.38, rz: -0.12, ryaw: -0.25, rpitch: 0.12, rroll: 0.05, sy: -0.12, cy: -0.4, cp: 0.1, sp: 0.1 },
  left: { rx: 0.3, ry: -0.55, rz: 0.2, ryaw: 0.28, rpitch: 0.24, rroll: -0.05, sy: 0.15, cy: 0.45, cp: 0.28, sp: 0.16 },
  right: { rx: -0.3, ry: -0.55, rz: 0.2, ryaw: -0.28, rpitch: 0.24, rroll: 0.05, sy: -0.15, cy: -0.45, cp: 0.28, sp: 0.16 },
  up: { rx: -0.12, ry: -0.1, rz: -0.12, ryaw: -0.12, rpitch: -0.08, rroll: 0, sy: -0.08, cy: -0.28, cp: -0.24, sp: -0.08 },      // (no higher than its legs reach from where its feet stand: higher, and they are dragged in under it)
  down: { rx: 0.1, ry: -0.82, rz: 0.25, ryaw: 0.1, rpitch: 0.32, rroll: 0, sy: 0.06, cy: 0.18, cp: 0.44, sp: 0.32 },
  cockB: { bP: -1.98, bR: 1.13, bY: -0.06, bE: 1.57, bW: 0.3 }, cockA: { aP: -2.34, aR: 1.11, aY: -0.12, aE: 1.5, aW: 0.3 },
  frontA: { aP: -0.23, aR: 0.11, aY: 0.45, aE: 1.61, aW: 0 },
  atB: { bP: -0.57, bR: 0.63, bY: 0.44, bE: 0.7, bW: -0.05 }, atA: { aP: -0.57, aR: 0.63, aY: 0.44, aE: 0.7, aW: -0.05 },
  throughB: { bP: -0.97, bR: 0.92, bY: -1.8, bE: 0.28, bW: 0 }, throughA: { aP: -0.97, aR: 0.92, aY: -1.8, aE: 0.28, aW: 0 },
  lowB: { bP: 1.05, bR: 0.78, bY: -0.87, bE: 1.3, bW: 0.1 },              // (swung back low behind it, bent: clear of the ground)
  overB: { bP: 4.0, bR: -0.08, bY: 0.3, bE: 1.0, bW: 0.35 },              // (on up behind it and over its head: the back way round)
  lowFrontA: { aP: 0.28, aR: 0.13, aY: 0.06, aE: 1.06, aW: 0 },
  groundB: { bP: 4.52, bR: 0.05, bY: -0.15, bE: 0.1, bW: -0.1 },          // (and on round, over the top and down before it)
  backA: { aP: 1.23, aR: 1.4, aY: 0.42, aE: 1.49, aW: 0.1 },
  close: { to: 4.6, min: 0.2, max: 1.0 },                                  // (each blow's step: as far as brings her 4.6 m before it)
};
const MOVES = {
  blow: {
    keys: [
      { at: 0, beat: 'ง้าง…', z: 0.72, track: 1.3, pull: PULL(0.95, 1, 1.15, 1.1, 1),
        pose: { ry: 0.05, rz: -0.18, rpitch: -0.04, sp: -0.08, cp: -0.16, hp: -0.3, aP: -3.05, aR: -0.3, aY: 0.15, aE: 0.42, aW: 0.25, bP: -3.05, bR: -0.3, bY: 0.15, bE: 0.42, bW: 0.25 } },
      { at: 0.5, beat: 'ง้าง…', z: 0.8, track: 0.3, pull: PULL(0.7, 0.8, 0.8, 0.8, 0.8), tremble: 1,
        pose: { ry: 0.1, rz: -0.22, rpitch: -0.06, sp: -0.1, cp: -0.2, hp: -0.34, aP: -3.2, aR: -0.32, aY: 0.15, aE: 0.5, aW: 0.3, bP: -3.2, bR: -0.32, bY: 0.15, bE: 0.5, bW: 0.3 } },
      { at: 0.62, beat: 'ทุบ!', z: 0.72, track: 0, pull: PULL(2.5, 2, 3.1, 3.2, 3),
        pose: { ry: -0.72, rz: 0.28, rpitch: 0.3, sp: 0.3, cp: 0.26, hp: -0.6, aP: -1.5, aR: -0.2, aY: 0.0, aE: 0.12, aW: -0.1, bP: -1.5, bR: -0.2, bY: 0.0, bE: 0.12, bW: -0.1 } },
      { at: 1.2, beat: 'ตั้งตัว', z: 0.7, track: 0.4, pull: PULL(0.8, 0.9, 0.8, 0.8, 0.8), release: true },
      { at: 2.0, end: true },
    ],
    hits: [{ at: 0.62, arm: 'both', kind: 'ground', radius: 6.5, hurt: 3.0, power: 1 }],
  },
  combo: {
    keys: [
      // 1, its right: winding up (still going back as it goes), its weight back over its right leg and turned that way,
      // its right fist cocked high behind its shoulder (its elbow out), its left arm out before it
      { at: 0, beat: 'คอมโบ 1…', z: 0.8, track: 1.6, feet: 'hold', pull: PULL(0.8, 1, 0.72, 0.75, 0.8),
        pose: { ...CB.back, ...CB.cockB, ...CB.frontA } },
      // it goes, from the ground up: a step with its left foot and its hips driven across, its fist left behind a moment...
      { at: 0.48, beat: 'ฮุก!', z: 0.66, track: 0, feet: 'hold', advance: CB.close, over: 0.34, step: { foot: 0, lead: 0.35, dur: 0.3, lift: 0.3, power: 0.9 },
        pull: PULL(1.0, 1, 0.9, 0.9, 0.9), grip: 1.5,
        pose: { ...CB.left, ...CB.cockB, bE: 1.75, ...CB.cockA } },
      // ...then its shoulder: its elbow before it, still bent...
      { at: 0.56, beat: 'ฮุก!', z: 0.66, track: 0, feet: 'hold', pull: PULL(1.0, 1, 1.2, 0.8, 0.9), grip: 1.5,
        pose: { ...CB.left, ...CB.atB, bE: 1.5, ...CB.cockA } },
      // ...then its elbow lets go: its fist down before it, at her...
      { at: 0.65, beat: 'ฮุก!', z: 0.66, track: 0, feet: 'hold', pull: PULL(1.0, 1, 1.2, 1.8, 1.4), grip: 1.5,
        pose: { ...CB.left, ...CB.atB, ...CB.cockA } },
      // ...and dragged on across, low, to its left (its left arm has come up behind it meanwhile: the next is wound up)
      { at: 0.73, beat: 'ฮุก!', z: 0.62, track: 0, feet: 'hold', pull: PULL(0.9, 1, 1.15, 1.2, 1.2), grip: 1.5,
        pose: { ...CB.left, ...CB.throughB, ...CB.cockA } },
      // 2, its left, back the other way out of the first (no rest between): its right foot, its hips, its shoulder, its
      // elbow; its right arm swung back low behind it as it turns
      { at: 0.96, beat: 'ฮุก!', z: 0.66, track: 0, feet: 'hold', advance: CB.close, over: 0.34, step: { foot: 1, lead: 0.35, dur: 0.3, lift: 0.3, power: 0.9 },
        pull: PULL(1.0, 1, 0.9, 0.9, 0.9), ease: { b: 0.7 }, grip: 1.5,
        pose: { ...CB.right, ...CB.cockA, aE: 1.7, ...CB.lowB } },
      { at: 1.04, beat: 'ฮุก!', z: 0.66, track: 0, feet: 'hold', pull: PULL(1.0, 1, 1.2, 0.8, 0.9), ease: { b: 0.55 }, grip: 1.5,
        pose: { ...CB.right, ...CB.atA, aE: 1.5, ...CB.lowB } },
      { at: 1.13, beat: 'ฮุก!', z: 0.66, track: 0, feet: 'hold', pull: PULL(1.0, 1, 1.2, 1.8, 1.4), ease: { b: 0.45 }, grip: 1.5,
        pose: { ...CB.right, ...CB.atA, ...CB.lowB } },
      { at: 1.21, beat: 'ฮุก!', z: 0.62, track: 0, feet: 'hold', pull: PULL(0.9, 1, 1.15, 1.2, 1.2), ease: { b: 0.6 }, grip: 1.5,
        pose: { ...CB.right, ...CB.throughA, ...CB.lowB } },
      // 3: still turning with it, its right arm goes on up behind it and over its head as it straightens, bent back (it
      // turns to her again)...
      { at: 1.4, beat: 'คอมโบ 3…', z: 0.78, track: 1.4, feet: 'hold', pull: PULL(0.7, 1, 0.72, 0.75, 0.8),
        pose: { ...CB.up, ...CB.overB, ...CB.lowFrontA } },
      // ...held a breath at the top, trembling, a little further back yet
      { at: 1.8, beat: 'คอมโบ 3…', z: 0.85, track: 0.8, feet: 'hold', tremble: 1, pull: PULL(0.6, 0.8, 0.6, 0.6, 0.6),
        pose: { ...CB.up, ry: -0.05, rpitch: -0.12, cp: -0.3, ...CB.overB, bE: 1.15, ...CB.lowFrontA } },
      // and down: a step, its body dropped first, its arm over after it with the elbow still bent...
      { at: 2.02, beat: 'ทุบ!', z: 0.66, track: 0, feet: 'hold', advance: CB.close, over: 0.3, step: { foot: 0, lead: 0.3, dur: 0.24, lift: 0.35, power: 1.1 },
        pull: PULL(1.3, 1.4, 1.15, 0.9, 0.9), grip: 1.6,
        pose: { ...CB.down, ...CB.overB, bP: 4.2, bE: 1.4, bW: 0.1, ...CB.backA } },
      // ...then its elbow snapped straight: its fist on the ground
      { at: 2.14, beat: 'ทุบ!', z: 0.66, track: 0, feet: 'hold', pull: PULL(1.5, 1.6, 1.7, 2.4, 2.2), grip: 1.7,
        pose: { ...CB.down, ...CB.groundB, ...CB.backA } },
      // (its arm has gone right round: the same arm a whole turn back)
      { at: 2.42, beat: 'ทุบ!', z: 0.62, track: 0, feet: 'hold', unwind: true, pull: PULL(1.4, 1.2, 1.6, 1.6, 1.4),
        pose: { ...CB.down, ...CB.groundB, bP: CB.groundB.bP - TAU, ...CB.backA } },
      { at: 2.95, beat: 'ตั้งตัว', z: 0.7, track: 0.4, pull: PULL(0.8, 0.9, 0.8, 0.8, 0.8), release: true },
      { at: 3.7, end: true },
    ],
    hits: [
      { at: 0.7, until: 0.92, arm: 'b', kind: 'trail', radius: 2.6, hurt: 2.2, power: 0.55 },
      { at: 1.18, until: 1.4, arm: 'a', kind: 'trail', radius: 2.6, hurt: 2.2, power: 0.55 },
      { at: 2.14, arm: 'b', kind: 'ground', wait: 0.3, radius: 4.5, hurt: 2.6, power: 0.85 },
    ],
  },
  delay: {
    keys: [
      // its right fist cocked behind its head, its body wound right
      { at: 0, beat: 'ง้าง…', z: 0.7, track: 1.4, pull: PULL(1.0, 1, 1.15, 1.1, 1),
        pose: { ry: 0.02, rpitch: -0.06, cy: -0.75, cp: -0.12, sy: -0.2, hp: -0.15, bP: -2.55, bR: 0.95, bY: 0.55, bE: 1.35, bW: 0.4, aP: -0.95, aR: 0.55, aE: 0.5 } },
      // ...held, longer than she expects, creeping at her; trembling, its eyes burning
      { at: 0.45, beat: 'ง้างค้าง…', z: 0.85, track: 0.45, advance: 0.5, tremble: 1, glare: 1, pull: PULL(0.6, 0.7, 0.6, 0.6, 0.6),
        pose: { ry: 0.0, rpitch: -0.04, cy: -0.82, cp: -0.14, sy: -0.22, hp: -0.18, bP: -2.65, bR: 0.98, bY: 0.6, bE: 1.42, bW: 0.45, aP: -1.0, aR: 0.6, aE: 0.45 } },
      // all at once: down across its body to the ground before it
      { at: 1.75, beat: 'ฟาด!', z: 0.6, track: 0, advance: 0.9, pull: PULL(3.4, 2.4, 4.0, 3.8, 3.4),
        pose: { ry: -0.62, rpitch: 0.32, ryaw: 0.3, cy: 0.85, sy: 0.25, cp: 0.45, sp: 0.3, hp: -0.55, bP: -1.1, bR: 0.25, bY: -0.75, bE: 0.12, bW: -0.15, aP: -0.2, aR: 0.8, aE: 0.4 } },
      { at: 1.95, beat: 'ฟาด!', z: 0.66, track: 0, pull: PULL(1.4, 1.2, 1.4, 1.4, 1.2),
        pose: { ry: -0.7, rpitch: 0.35, ryaw: 0.35, cy: 1.0, sy: 0.3, cp: 0.48, sp: 0.32, hp: -0.4, bP: -1.0, bR: 0.3, bY: -1.05, bE: 0.15, aP: 0.1, aR: 0.9, aE: 0.4 } },
      { at: 2.45, beat: 'ตั้งตัว', z: 0.7, track: 0.4, pull: PULL(0.8, 0.9, 0.8, 0.8, 0.8), release: true },
      { at: 3.15, end: true },
    ],
    hits: [{ at: 1.75, arm: 'b', kind: 'ground', radius: 5, hurt: 3.0, power: 1, wait: 0.25 }],
  },
  rush: {
    keys: [
      // crouched deep, arms swung back, its head up at her
      { at: 0, beat: 'ย่อตัว…', z: 0.72, track: 1.8, pull: PULL(1.6, 1.2, 1.5, 1.4, 1.2),
        pose: { ry: -1.25, rpitch: 0.48, sp: 0.34, cp: 0.38, hp: -0.75, aP: 0.75, bP: 0.75, aR: 0.45, bR: 0.45, aE: 0.35, bE: 0.35 } },
      // its arms swung forward from behind it as its legs push (before its feet leave the ground, as a jump goes)...
      { at: 0.4, beat: 'ย่อตัว…', z: 0.72, track: 0.8, pull: PULL(1.3, 1.2, 1.5, 2.2, 1.6),
        pose: { ry: -0.95, rpitch: 0.36, sp: 0.24, cp: 0.24, hp: -0.7, aP: -1.8, bP: -1.8, aR: 0.55, bR: 0.55, aE: 1.45, bE: 1.45, aW: 0.1, bW: 0.1 } },
      // ...up: its body flung open, its arms swung on up over its head, apart
      { at: 0.55, beat: 'กระโดด!', z: 0.72, track: 0, feet: 'air', leap: { to: 1.5, height: 5.0 }, pull: PULL(1.3, 1.3, 1.5, 1.4, 1.3),
        pose: { ry: 0.15, rpitch: 0.05, sp: 0, cp: -0.05, hp: -0.4, aP: -2.6, bP: -2.6, aR: -0.6, bR: -0.6, aY: 1.0, bY: 1.0, aE: 0.75, bE: 0.75, aW: -0.2, bW: -0.2 } },
      // its hands meet high over its head: clasped from here until it has struck
      { at: 0.72, beat: 'กระโดด!', z: 0.7, track: 0, feet: 'air', clasp: 1, pull: PULL(1.6, 1.3, 1.8, 1.7, 1.5),
        pose: { ry: 0.2, rpitch: -0.08, sp: -0.06, cp: -0.1, hp: -0.45, aP: -2.84, bP: -2.84, aR: -0.77, bR: -0.77, aY: 1.44, bY: 1.44, aE: 0.78, bE: 0.78, aW: -0.22, bW: -0.22 } },
      // hung at the top, drawn back: its elbows up beside its head, bent hard, the clasped fists behind it; its body bent
      // back like a bow
      { at: 0.98, beat: 'กระโดด!', z: 0.7, track: 0, feet: 'air', clasp: 1, pull: PULL(1.4, 1.2, 1.5, 1.4, 1.2),
        pose: { ry: 0.15, rpitch: -0.16, sp: -0.12, cp: -0.18, hp: -0.5, aP: -2.51, bP: -2.51, aR: -1.05, bR: -1.05, aY: 0.91, bY: 0.91, aE: 1.55, bE: 1.55, aW: -0.4, bW: -0.4 } },
      // down: its body first, folding forward; its upper arms after it, swung over and down, its elbows still bent, the
      // clasped fists trailing behind them...
      { at: 1.14, beat: 'ทุบ!', z: 0.7, track: 0, feet: 'air', clasp: 1, pull: PULL(1.5, 1.4, 1.5, 0.9, 0.9),
        pose: { ry: -0.2, rpitch: 0.32, sp: 0.32, cp: 0.42, hp: -0.55, aP: -1.5, bP: -1.5, aR: -0.7, bR: -0.7, aY: 0.5, bY: 0.5, aE: 1.4, bE: 1.4, aW: -0.2, bW: -0.2 } },
      // ...then its elbows snapped straight, the fists whipped down past its elbows to the ground
      { at: 1.3, beat: 'ทุบ!', z: 0.68, track: 0, feet: 'air', clasp: 1, pull: PULL(2.2, 1.8, 2.2, 3.2, 2.8),
        pose: { ry: -0.25, rpitch: 0.38, sp: 0.36, cp: 0.46, hp: -0.55, aP: -1.75, bP: -1.75, aR: -0.55, bR: -0.55, aY: 0, bY: 0, aE: 0.12, bE: 0.12, aW: -0.1, bW: -0.1 } },
      { at: 1.5, beat: 'ทุบ!', z: 0.6, track: 0, clasp: 1, pull: PULL(2.6, 2, 3, 3, 3),
        pose: { ry: -1.05, rpitch: 0.42, rz: 0.25, sp: 0.35, cp: 0.42, hp: -0.55, aP: -1.82, bP: -1.82, aR: -0.55, bR: -0.55, aY: 0, bY: 0, aE: 0.1, bE: 0.1, aW: -0.1, bW: -0.1 } },
      { at: 2.15, beat: 'ตั้งตัว', z: 0.7, track: 0.5, pull: PULL(0.8, 0.9, 0.8, 0.8, 0.8), release: true },
      { at: 2.9, end: true },
    ],
    hits: [{ at: 1.5, arm: 'both', kind: 'land', radius: 7, hurt: 3.6, power: 1.2 }],
  },
  sweep: {
    keys: [
      // wound right, low, both arms out to its sides
      { at: 0, beat: 'เหวี่ยง…', z: 0.7, track: 1.4, pull: PULL(1.2, 1, 1.3, 1.2, 1.1),
        pose: { ry: -0.5, rpitch: 0.12, ryaw: -0.4, cy: -0.85, sy: -0.25, hp: -0.1, aP: -0.35, bP: -0.35, aR: 0.95, bR: 0.95, aY: 0.1, bY: 0.1, aE: 0.15, bE: 0.15 } },
      // a full turn on the spot, the fists low and far out
      { at: 0.48, beat: 'กวาด!', z: 0.66, track: 0, feet: 'pivot', spin: TAU + 0.85, pull: PULL(2.2, 1.4, 2.4, 2.2, 2),
        pose: { ry: -0.58, rpitch: 0.1, ryaw: 0.25, cy: 0.45, sy: 0.15, hp: 0.05, aP: -0.25, bP: -0.25, aR: 0.9, bR: 0.9, aY: -0.1, bY: -0.1, aE: 0.1, bE: 0.1 } },
      // off balance: it staggers (her moment to strike it)
      { at: 1.02, beat: 'เสียหลัก', z: 0.55, track: 0, pull: PULL(1.2, 0.9, 1.1, 1.0, 0.9),
        pose: { ry: -0.78, rpitch: 0.38, rroll: 0.14, rx: 0.3, cy: 0.6, sp: 0.25, cp: 0.3, hp: 0.35, aP: -0.45, aR: 0.45, aE: 0.5, bP: 0.15, bR: 0.4, bE: 0.6 } },
      { at: 1.75, beat: 'ตั้งตัว', z: 0.7, track: 0.4, pull: PULL(0.8, 0.9, 0.8, 0.8, 0.8), release: true },
      { at: 2.45, end: true },
    ],
    hits: [{ at: 0.48, kind: 'trail', until: 1.02, radius: 1.7, hurt: 1.8, power: 0.7 }],
  },
};
// how it comes up when called into this shape: crouched, then up with its arms flung wide, then its sway
const ENTER = {
  keys: [
    { at: 0, beat: '', z: 0.7, track: 0.3, pull: PULL(2.2, 2, 2, 2, 2),
      pose: { ry: -1.35, rz: 0.1, rpitch: 0.55, sp: 0.4, cp: 0.42, hp: -0.1, aP: -0.55, aR: 0.95, aY: -0.2, aE: 0.9, aW: 0.4, bP: -0.55, bR: 0.95, bY: -0.2, bE: 0.9, bW: 0.4 } },
    { at: 0.62, beat: '', z: 0.6, track: 0.6, pull: PULL(1.3, 1.1, 1.2, 1.1, 1),
      pose: { ry: 0.12, rz: -0.05, rpitch: -0.12, sp: -0.12, cp: -0.26, hp: -0.45, aP: -0.55, aR: 1.25, aY: -0.35, aE: 0.55, aW: 0.3, bP: -0.55, bR: 1.25, bY: -0.35, bE: 0.55, bW: 0.3 } },
    { at: 1.25, beat: '', z: 0.66, track: 1, pull: PULL(0.9, 1, 0.9, 0.9, 0.9), release: true },
    { at: 1.9, end: true },
  ],
  hits: [],
};

// its coming up as the leaf serpent's second form, as a titan comes in Attack on Titan (2 Dec 2026, serpent-rebirth.js:
// form.enter(where, 'rebirth', o); the user, of the first try: "เร็วไป ไม่สมูท ... อยากให้เปลี่ยนร่างแล้วโดดลงมา ... เอาแบบ
// attack on titan"). It is built where it stands (high on an arch) and leaps down before her. o: when each part comes,
// s from its coming up (REBIRTH_GIANT has the scene's), and where it lands (`land`: [x, z] of its own world) and how
// high over where it leaps from it goes (`hop`, m of its own). It stands upright, its head bowed, its arms a little out
// (so its shape reads as it is built) while its leaves gather into it from its feet up; the mist torn off it, it takes
// a breath; its head comes up slowly to her (its own look: no `hp` in those keys); a quick tuck, then the roar, its
// arms flung wide and up, its chest out, its head thrown back, trembling; the roar dies and it looks down at her; a deep
// crouch, its arms swung back; its arms swung forward as its legs push, and off, its body flung open; spread at the top
// of its leap; bracing as it falls, its legs reaching down for the ground; down hard into a crouch on its right fist,
// its left arm out behind it, its head up at her; held, then it rises slowly to its full height, looking down at her.
// No two of its poses are each other's mirror (its arms each their own), and each lands in the one after it on springs
export const REBIRTH_GIANT = { gather: 0.6, reveal: 3.6, look: 4.6, roar: 5.6, crouch: 7.6, jump: 8.1, land: 10.3, rise: 11.6, stand: 13.0, hop: 1.6, thud: 4.0 };
const REBIRTH = (opts) => {
  const o = { ...REBIRTH_GIANT, ...(opts || {}) };
  return {
    keys: [
      // built where it stands: upright, its head bowed, its arms a little out from it
      { at: 0, z: 0.8, track: 0.08, feet: 'hold', pull: PULL(1.0, 1.0, 1.0, 1.0, 1.0),
        pose: { ry: 0.0, rpitch: 0.08, sp: 0.06, cp: 0.06, hp: 0.55, hy: 0, aP: -0.08, aR: 0.62, aY: 0.05, aE: 0.42, aW: 0.2, bP: -0.02, bR: 0.58, bY: 0.08, bE: 0.5, bW: 0.24 } },
      // the mist torn off it: a breath, its chest coming up, its head still bowed
      { at: o.reveal, z: 0.88, track: 0.05, feet: 'hold', pull: PULL(0.55, 0.5, 0.55, 0.55, 0.55),
        pose: { ry: 0.0, rpitch: 0.02, sp: 0.0, cp: -0.06, hp: 0.5, hy: 0, aP: -0.05, aR: 0.52, aY: 0.05, aE: 0.36, aW: 0.18, bP: 0.06, bR: 0.56, bY: 0.1, bE: 0.52, bW: 0.22 } },
      // its head comes up slowly to her (its own look), its eyes burning
      { at: o.look, z: 0.9, track: 0.25, feet: 'hold', glare: 1, pull: PULL(0.5, 0.42, 0.5, 0.5, 0.5),
        pose: { ry: 0.0, rpitch: -0.02, sp: -0.04, cp: -0.12, aP: -0.12, aR: 0.55, aY: 0.08, aE: 0.5, aW: 0.2, bP: 0.0, bR: 0.6, bY: 0.1, bE: 0.62, bW: 0.24 } },
      // a quick tuck, gathering itself, its arms drawn in...
      { at: o.roar - 0.35, z: 0.75, track: 0.1, feet: 'hold', tremble: 1, glare: 1, pull: PULL(1.6, 1.4, 1.6, 1.5, 1.4),
        pose: { ry: -0.35, rz: 0.06, rpitch: 0.25, sp: 0.2, cp: 0.3, hp: 0.35, aP: -0.5, aR: 0.25, aY: 0.4, aE: 1.5, aW: 0.4, bP: -0.56, bR: 0.3, bY: 0.46, bE: 1.56, bW: 0.42 } },
      // ...and the roar: its arms flung wide and up, its chest out, its head thrown back
      { at: o.roar, z: 0.55, track: 0.15, feet: 'hold', glare: 1, pull: PULL(2.6, 2.4, 2.6, 2.4, 2.2),
        pose: { ry: 0.02, rz: -0.1, rpitch: -0.24, sp: -0.2, cp: -0.42, hp: -0.75, aP: -1.55, aR: 1.38, aY: -0.3, aE: 0.32, aW: 0.1, bP: -1.48, bR: 1.44, bY: -0.24, bE: 0.4, bW: 0.14 } },
      // held, trembling, its head brought down at her
      { at: o.roar + 0.55, z: 0.7, track: 0.4, feet: 'hold', tremble: 1, glare: 1, pull: PULL(1.1, 1.0, 1.1, 1.0, 1.0),
        pose: { ry: 0.0, rz: -0.06, rpitch: -0.1, sp: -0.14, cp: -0.32, hp: -0.3, aP: -1.25, aR: 1.3, aY: -0.2, aE: 0.5, aW: 0.25, bP: -1.2, bR: 1.34, bY: -0.16, bE: 0.56, bW: 0.28 } },
      // the roar dies: its arms come down, it looks down at her
      { at: o.roar + 1.5, z: 0.78, track: 0.5, feet: 'hold', glare: 1, pull: PULL(0.85, 0.8, 0.85, 0.85, 0.8),
        pose: { ry: -0.05, rpitch: 0.06, sp: 0.04, cp: 0.0, aP: -0.55, aR: 0.92, aY: 0.0, aE: 0.62, aW: 0.2, bP: -0.45, bR: 0.98, bY: 0.05, bE: 0.7, bW: 0.24 } },
      // a deep crouch, its arms swung back, its head up at her (eased down: it gathers itself, it does not drop)
      { at: o.crouch, z: 0.75, track: 0.6, feet: 'hold', glare: 1, pull: PULL(0.85, 1.0, 1.0, 1.0, 1.0),
        pose: { ry: -1.25, rpitch: 0.46, sp: 0.32, cp: 0.36, hp: -0.42, aP: 0.75, bP: 0.82, aR: 0.45, bR: 0.5, aY: 0.05, bY: 0.1, aE: 0.35, bE: 0.42, aW: 0.1, bW: 0.12 } },
      // its arms swung forward from behind it as its legs push it up off the arch, its body still rising fast as its feet
      // leave it (as a jump goes: it does not pop up out of a crouch it still holds); in the air its hips no higher or
      // lower than this, near enough, so nothing but its leap lifts it (no second push up there)
      { at: o.jump - 0.12, z: 0.8, track: 0.3, feet: 'hold', glare: 1, pull: PULL(1.3, 1.2, 1.5, 2.0, 1.5),
        pose: { ry: -0.3, rpitch: 0.28, sp: 0.18, cp: 0.18, hp: -0.5, aP: -1.6, bP: -1.7, aR: 0.55, bR: 0.6, aY: 0.1, bY: 0.12, aE: 1.3, bE: 1.4, aW: 0.1, bW: 0.1 } },
      // ...off: its body flung open, its arms on up over its head, apart
      { at: o.jump, z: 0.8, track: 0, feet: 'air', glare: 1, leap: { to: o.land, height: o.hop, land: o.at, thud: o.thud }, pull: PULL(0.9, 1.1, 1.3, 1.3, 1.2),
        pose: { ry: -0.15, rpitch: -0.05, sp: -0.05, cp: -0.12, hp: -0.3, aP: -2.4, bP: -2.3, aR: 0.8, bR: 0.9, aY: 0.6, bY: 0.55, aE: 0.6, bE: 0.7, aW: -0.1, bW: -0.12 } },
      // IN THE AIR (2 Dec 2026, the user, of the clip: "ตอนโดดลงตรงนี้ เหมือนจะมีจังหวะที่ไม่ต่อเนื่องอยู่นิด เหมือนโมเมนตัมหาย"):
      // it never holds a pose up there; each key is sent before the one before it has settled, so its body goes on
      // moving from its leap to its landing, as its blows do (the rule of #189)
      // spread as it comes to the top of it, its back arched
      { at: o.jump + 0.4, z: 0.8, track: 0, feet: 'air', glare: 1, pull: PULL(0.8, 0.9, 0.8, 0.8, 0.8),
        pose: { ry: -0.05, rpitch: -0.12, sp: -0.1, cp: -0.15, hp: -0.15, aP: -1.9, aR: 1.25, aY: 0.2, aE: 0.45, aW: 0.0, bP: -1.8, bR: 1.3, bY: 0.15, bE: 0.52, bW: 0.04 } },
      // tipping over the top of it: its body turning forward and down toward her, its arms coming round in front of it
      { at: o.jump + 0.85, z: 0.8, track: 0, feet: 'air', reach: 0.5, glare: 1, pull: PULL(0.75, 0.9, 0.75, 0.75, 0.75),
        pose: { ry: 0.0, rpitch: 0.08, sp: 0.04, cp: 0.04, hp: -0.25, aP: -1.4, aR: 1.1, aY: 0.15, aE: 0.65, aW: 0.05, bP: -1.5, bR: 1.0, bY: 0.12, bE: 0.6, bW: 0.04 } },
      // falling: bracing, its arms coming forward and down, its legs reaching down for the ground
      { at: o.land - 0.85, z: 0.8, track: 0, feet: 'air', reach: 1, glare: 1, pull: PULL(0.85, 1.0, 0.9, 0.9, 0.9),
        pose: { ry: 0.05, rpitch: 0.25, sp: 0.18, cp: 0.22, hp: -0.35, aP: -0.9, aR: 0.9, aY: 0.1, aE: 0.9, aW: 0.1, bP: -1.1, bR: 0.7, bY: 0.1, bE: 0.7, bW: 0.06 } },
      // the last of its fall: its right arm reaching down for the ground it is to land on its fist on, its left drawn back
      { at: o.land - 0.38, z: 0.8, track: 0, feet: 'air', reach: 1, glare: 1, pull: PULL(1.0, 1.0, 1.1, 1.1, 1.0),
        pose: { ry: 0.0, rpitch: 0.33, sp: 0.2, cp: 0.22, hp: -0.4, aP: -0.15, aR: 0.95, aY: 0.2, aE: 0.5, aW: 0.15, bP: -1.25, bR: 0.5, bY: 0.1, bE: 0.4, bW: -0.05 } },
      // down hard: a deep crouch on its right fist, its left arm out behind it, its head up at her
      { at: o.land, z: 0.5, track: 0.15, feet: 'hold', glare: 1, pull: PULL(2.8, 2.0, 2.6, 2.4, 2.2),
        pose: { ry: -1.45, rz: 0.12, rpitch: 0.36, sp: 0.2, cp: 0.16, hp: -0.45, aP: 0.5, aR: 1.0, aY: 0.3, aE: 0.7, aW: 0.2, bP: -0.95, bR: 0.32, bY: 0.1, bE: 0.15, bW: -0.2 } },
      // held there, its weight settling
      { at: o.land + 0.35, z: 0.8, track: 0.15, feet: 'hold', tremble: 1, glare: 1, pull: PULL(1.0, 1.0, 1.0, 1.0, 1.0),
        pose: { ry: -1.35, rz: 0.1, rpitch: 0.33, sp: 0.18, cp: 0.14, hp: -0.4, aP: 0.45, aR: 0.96, aY: 0.28, aE: 0.72, aW: 0.2, bP: -0.95, bR: 0.34, bY: 0.1, bE: 0.18, bW: -0.2 } },
      // it rises slowly, its fist off the ground (its own look at her from here)...
      { at: o.rise, z: 0.9, track: 0.3, feet: 'hold', glare: 1, pull: PULL(0.55, 0.6, 0.55, 0.55, 0.55),
        pose: { ry: -0.8, rz: 0.04, rpitch: 0.2, sp: 0.12, cp: 0.08, aP: 0.1, aR: 0.7, aY: 0.1, aE: 0.62, aW: 0.18, bP: -0.45, bR: 0.5, bY: 0.08, bE: 0.62, bW: 0.1 } },
      // ...to its full height, its chest out, looking down at her
      { at: o.stand, z: 0.85, track: 0.6, feet: 'hold', glare: 1, pull: PULL(0.6, 0.7, 0.6, 0.6, 0.6),
        pose: { ry: -0.06, rpitch: 0.0, sp: -0.02, cp: -0.1, aP: -0.15, aR: 0.5, aY: 0.08, aE: 0.55, aW: 0.18, bP: -0.08, bR: 0.56, bY: 0.1, bE: 0.62, bW: 0.22 } },
      { at: o.stand + 0.9, z: 0.66, track: 1, pull: PULL(0.8, 0.9, 0.8, 0.8, 0.8), release: true },
      { at: o.stand + 1.6, end: true },
    ],
    // (as it lands: the leaves round its fist knocked loose, and the scene's own blast: serpent-rebirth.js)
    hits: [{ at: o.land, kind: 'land', arm: 'b', radius: 6.5, hurt: 0, power: 1.3 }],
  };
};

// its feet: where they stand at rest (x, z of the ankle), how high the ankle is; standing, how far off its place a foot
// may be before it steps back to it; how fast it walks, from how far, to how near
const FOOT = [[1.25, 0.08], [-1.25, 0.08]], ANKLE = 0.32, STRAY = 0.5, WALK = 1.5, FAR = 9, NEAR = 6.5;
// its walk: a stride (both feet, one after the other) of STRIDE m: its left foot goes at 0, its right at half way, each in
// the air SWING of the stride, lifted LIFT m at the most, set down AHEAD of the stride a little in front of its hip;
// the body's sway is put a little ahead of the feet (LEAD of the stride), as its springs lag it
const STRIDE = 2.8, SWING = 0.42, LIFT = 0.42, AHEAD = 0.29, LEAD = 0.04, FIRST = 0.7, PRE = 0.5 * 2.0 * FIRST * FIRST;
const NARROW = 1.05;                                                  // (walking, its feet a little closer in under its hips than standing)
// its leap: of the time in the air, the way up takes this share (the way down is quicker: it comes down hard); its clasped
// fists come down this far ahead of its middle (m), so it lands this far short of where she stood
const UP = 0.62, SLAM = 4.1;
// its hands held together (a key's clasp): its fists' middles this far apart (they press into one another), how fast its
// hands come together and let go (1/s)
const GRIP = 0.9, CLASP_IN = 11, CLASP_OUT = 5;

export function createGiant(count, seed, { heightAt = () => 0 } = {}) {
  const rnd = mulberry32(seed * 7919 + 13);
  const nb = BONES.length, piv = BONES.map(b => b[1]), par = BONES.map(b => b[2]);
  // ---- its leaves' places
  const sh = shapes();
  const areas = sh.map(s => s.e ? eggArea(s.r) : 2 * Math.PI * (s.r[0] + s.r[1]) / 2 * len(sub(s.c[1], s.c[0])) + 2 * Math.PI * ((s.r[0] + s.r[1]) / 2) ** 2);
  const total = areas.reduce((a, b) => a + b, 0);
  const raw = [];
  let left = count;
  sh.forEach((s, si) => {
    const n = si === sh.length - 1 ? left : Math.round(count * areas[si] / total);
    left -= n;
    for (let k = 0; k < n; k++) {
      let p, nrm, along = 0, axisLen = 1;
      const depth = 1.02 - 0.4 * Math.pow(rnd(), 1.5);               // (most at the outside, some deeper in, to fill)
      if (s.e) {
        let u = rnd() * 2 - 1;
        if (s.open && u < -0.45) u = -0.45 + (u + 1) * 0.6;
        const a = rnd() * TAU, q = Math.sqrt(1 - u * u);
        const dir = [q * Math.cos(a), u, q * Math.sin(a)];
        nrm = norm([dir[0] / s.r[0], dir[1] / s.r[1], dir[2] / s.r[2]]);
        p = [s.e[0] + s.r[0] * dir[0] * depth, s.e[1] + s.r[1] * dir[1] * depth, s.e[2] + s.r[2] * dir[2] * depth];
        along = len(sub(p, piv[s.bone])); axisLen = (s.r[0] + s.r[1] + s.r[2]) / 3 * 1.6;
      } else {
        const A = s.c[0], Bp = s.c[1], ax = sub(Bp, A), L = len(ax), t = norm(ax);
        const r0 = Math.max(s.r[0], s.r[1]);
        const uu = -r0 / L + rnd() * (1 + 2 * r0 / L);               // (past each end a little: the joint is round)
        const uc = clamp(uu, 0, 1), rr = mix(s.r[0], s.r[1], uc);
        const over = (uu < 0 ? -uu : uu > 1 ? uu - 1 : 0) * L;
        const e1 = norm(cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross(t, e1);
        const a = rnd() * TAU, ring = Math.sqrt(Math.max(0, 1 - (over / rr) ** 2));
        const radial = add(scale(e1, Math.cos(a)), scale(e2, Math.sin(a)));
        nrm = norm(add(scale(radial, ring), scale(t, (uu < 0 ? -1 : uu > 1 ? 1 : 0) * (1 - ring))));
        p = add(add(A, scale(ax, uc)), scale(nrm, rr * depth));
        along = uc * L; axisLen = L * 0.45;
      }
      const d = hangDir(nrm, rnd, s.fist ? 0.62 : 0.45, s.fist ? 0.55 : 0.85);
      const x = acrossDir(d, nrm, rnd);
      const wb = s.blend !== undefined ? s.wb * (1 - smooth(0, axisLen, along)) : 0;
      const under = smooth(-0.2, -0.9, nrm[1]);
      const ao = clamp((1 - smooth(0.62, 1.02, depth)) * 0.75 + under * 0.25 + (1 - smooth(0.4, 2.4, p[1])) * 0.18, 0, 1);
      raw.push({ p, n: nrm, d, s: x, ao, bone: s.bone, blend: s.blend ?? s.bone, w: wb, key: p[1] / 6.2 });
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

  // ---- its springs, its place and heading, its feet
  const ch = {};
  for (const [k, g] of Object.entries(CH)) { ch[k] = new Spring(BASE[k], GW[g], 0.62); }
  const at0 = { x: 0, z: 0 }, heading = new Heading(0, 1.1, 4.5);
  let lift = 0, speed = 0, walking = false;
  let gait = 0, gaitOn = false, walkW = 0;                         // its walk: how far through a stride (0..1), whether it is walking, how much
  let clasp = 0;                                                     // how far its hands are held together (0..1)
  let reachK = 0;                                                    // in the air, how far its legs reach down for the ground (0 tucked .. 1: a key's `reach`)
  const feet = FOOT.map(([x, z], i) => ({ i, x, z, yaw: 0, fx: 0, fz: 0, fyaw: 0, tx: 0, tz: 0, tyaw: 0, t: -1, dur: 0.4, h: 0.4, side: i === 0 ? 1 : -1 }));
  let feetMode = 'plant';

  // ---- what it hands on each frame
  const RW = new Float64Array(nb * 9), PW = new Float64Array(nb * 3), RL = new Float64Array(9), RH = new Float64Array(9);
  const form = {
    name: 'giant', count, height: 6.2, state: 'idle', time: 0, move: null, beat: '', grip: 1, puff: 0,
    place: at0, get heading() { return heading.yaw; },
    core: new THREE.Vector3(), coreShow: 0, eyes: [{ at: new THREE.Vector3(), size: 0.2 }, { at: new THREE.Vector3(), size: 0.2 }], eyeOpen: 1,
    contacts: [0, 1, 2, 3, 4].map(() => ({ x: 0, z: 0, r: 1, k: 0 })),
    focus: new THREE.Vector3(0, 3.1, 0), onEvent: null,
    reach: 0, slide: 0,                                               // (how far its legs fell short of a foot in the air, how far a planted foot slid after its leg, this frame, m: for tests)
  };
  let clock = rnd() * 10, move = null, keys = null, hits = [], hitDone = [], leap = null, spinDone = 0, spinSpan = null, trailT = 0;
  let keyWas = null, push = null;                                    // (the key it was in last frame; its push forward now: { t0, span, d, eased })
  // an arm that has gone right round (its windmill) is the same arm a whole turn back: brought back, so it never unwinds
  const unwind = () => { for (const k of ['aP', 'bP']) { const sp = ch[k]; while (sp.v > 2.0) sp.v -= TAU; while (sp.v < -4.3) sp.v += TAU; } };
  const look = new THREE.Vector3(0, 1.5, 12);
  const emit = e => form.onEvent?.(e);
  const body = form.body = { x: 0, z: 0, r: 1.7 };

  function plantAll() {
    const p = [0, 0, 0];
    for (const f of feet) {
      place(p, FOOT[f.i][0], 0, FOOT[f.i][1], at0.x, at0.z, heading.yaw);
      f.x = p[0]; f.z = p[2]; f.yaw = heading.yaw; f.t = -1;
    }
  }
  form.enter = (where = null, how = null, o = null) => {
    if (where) { at0.x = where.x; at0.z = where.z; heading.set(where.yaw ?? heading.yaw); }
    const E = how === 'rebirth' ? REBIRTH(o) : ENTER;               // ('rebirth': the leaf serpent's second form, REBIRTH)
    move = 'enter'; keys = E.keys; hits = E.hits; hitDone = []; leap = null; spinSpan = null; keyWas = null; push = null; unwind();
    form.state = 'enter'; form.time = 0; form.move = null; speed = 0; walking = false; lift = 0; feetMode = 'plant'; gaitOn = false; walkW = 0; clasp = 0; reachK = 0;
    plantAll();
  };
  form.attack = (name = 'blow') => {
    if (form.state !== 'idle' || !MOVES[name]) return false;
    move = name; keys = MOVES[name].keys; hits = MOVES[name].hits; hitDone = hits.map(() => false); leap = null; spinSpan = null; trailT = 0; keyWas = null; push = null; unwind();
    form.state = 'attack'; form.time = 0; form.move = name; speed = 0; walking = false;
    return true;
  };

  // ---- the bones where they are now, from the springs, its place and heading, and its feet
  const hipW = [0, 0, 0], tmp3 = [0, 0, 0];
  function pose() {
    const v = k => ch[k].v;
    const gy = heightAt(at0.x, at0.z);
    euler(RH, 0, heading.yaw, 0);
    euler(RL, v('rpitch'), v('ryaw'), v('rroll'));
    mul3(RW, RH, RL, 0, 0, 0);
    place(tmp3, piv[0][0] + v('rx'), piv[0][1] + v('ry'), piv[0][2] + v('rz'), at0.x, at0.z, heading.yaw);
    PW[0] = tmp3[0]; PW[1] = gy + lift + tmp3[1]; PW[2] = tmp3[2];
    const loc = { 1: [v('sp'), v('sy'), v('sr')], 2: [v('cp'), v('cy'), v('cr')], 3: [v('hp'), v('hy'), v('hr')],
      4: [v('aP'), v('aY'), v('aR')], 5: [-v('aE'), 0, 0], 6: [-v('aW'), 0, 0],
      7: [v('bP'), -v('bY'), -v('bR')], 8: [-v('bE'), 0, 0], 9: [-v('bW'), 0, 0] };
    for (let b = 1; b <= 9; b++) {
      const p = par[b], e = loc[b];
      euler(RL, e[0], e[1], e[2]);
      mul3(RW, RW, RL, b * 9, p * 9, 0);
      const o = sub(piv[b], piv[p]);
      for (let r = 0; r < 3; r++) PW[b * 3 + r] = PW[p * 3 + r] + RW[p * 9 + r * 3] * o[0] + RW[p * 9 + r * 3 + 1] * o[1] + RW[p * 9 + r * 3 + 2] * o[2];
    }
    if (clasp > 0.001) holdHands(clasp);
    // the legs: each foot where it stands (or tucked under it in the air), the knee found between hip and foot, pointing
    // the way it faces
    const fwd = [RW[2], RW[5], RW[8]];
    for (const f of feet) {
      const t = f.i === 0 ? 10 : 13, sd = f.side;
      const hr = sub(piv[t], piv[0]);
      for (let r = 0; r < 3; r++) hipW[r] = PW[r] + RW[r * 3] * hr[0] + RW[r * 3 + 1] * hr[1] + RW[r * 3 + 2] * hr[2];
      let foot;
      if (feetMode === 'air') {
        // (tucked under it; reaching down for the ground as a key says: `reach`)
        const o = [sd * (0.2 + 0.1 * reachK), -1.45 - 0.45 * reachK, 0.42 - 0.3 * reachK];
        foot = [0, 1, 2].map(r => hipW[r] + RW[r * 3] * o[0] + RW[r * 3 + 1] * o[1] + RW[r * 3 + 2] * o[2]);
      } else {
        let fx = f.x, fz = f.z, up = 0;
        if (f.t >= 0) { const e = smooth(0, 1, f.t); fx = mix(f.fx, f.tx, e); fz = mix(f.fz, f.tz, e); up = Math.sin(Math.PI * Math.pow(f.t, 0.8)) * f.h; }      // (up early, down hard)
        foot = [fx, heightAt(fx, fz) + ANKLE + up, fz];
      }
      const a = len(sub(piv[t + 1], piv[t])), b = len(sub(piv[t + 2], piv[t + 1]));
      let dv = sub(foot, hipW), dd = len(dv);
      const dn = scale(dv, 1 / (dd || 1));
      if (dd > a + b - 0.01 && feetMode !== 'air' && f.t < 0) {
        // (a planted foot its leg cannot reach: drawn along the ground toward it, as far as it must; a slide is less seen
        // than a foot in the air)
        const gx = hipW[0] - foot[0], gz = hipW[2] - foot[2], gl = Math.hypot(gx, gz) || 1, R = a + b - 0.02;
        const hy = hipW[1] - foot[1], flat = Math.sqrt(Math.max(0, R * R - hy * hy)), go = Math.max(0, gl - flat);
        form.slide = Math.max(form.slide, go);
        f.x += gx / gl * go; f.z += gz / gl * go;
        foot = [f.x, heightAt(f.x, f.z) + ANKLE, f.z];
        dv = sub(foot, hipW); dd = len(dv);
        dn[0] = dv[0] / dd; dn[1] = dv[1] / dd; dn[2] = dv[2] / dd;
      }
      if (dd > a + b - 0.01) { form.reach = Math.max(form.reach, dd - (a + b - 0.01)); dd = a + b - 0.01; foot = add(hipW, scale(dn, dd)); }      // (stretched: the foot comes up)
      if (dd < Math.abs(a - b) + 0.05) dd = Math.abs(a - b) + 0.05;
      const x = (a * a - b * b + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, a * a - x * x));
      const pole0 = norm([fwd[0] + 0.22 * sd * Math.cos(heading.yaw), fwd[1], fwd[2] - 0.22 * sd * Math.sin(heading.yaw)]);
      const pole = norm(sub(pole0, scale(dn, dot(pole0, dn))));
      const knee = add(add(hipW, scale(dn, x)), scale(pole, h));
      const restPole = norm([0.22 * sd, 0, 1]);
      for (const [bi, A0, B0, A1, B1] of [[t, piv[t], piv[t + 1], hipW.slice(), knee], [t + 1, piv[t + 1], piv[t + 2], knee, foot]]) {
        const ra = norm(sub(B0, A0)), rp = norm(sub(restPole, scale(ra, dot(restPole, ra))));
        const ca = norm(sub(B1, A1)), cp = norm(sub(pole, scale(ca, dot(pole, ca))));
        frameTurn(RW, bi * 9, ra, rp, ca, cp);
        PW.set(A1, bi * 3);
      }
      const fy = feetMode === 'air' ? heading.yaw : f.t >= 0 ? f.fyaw + wrap(f.tyaw - f.fyaw) * smooth(0, 1, f.t) : f.yaw;
      euler(RW, 0, fy, 0, (t + 2) * 9);
      PW.set(foot, (t + 2) * 3);
    }
  }
  // a point given at rest, where it is now with bone b
  const at = (b, p) => { const o = sub(p, piv[b]); return [0, 1, 2].map(r => PW[b * 3 + r] + RW[b * 9 + r * 3] * o[0] + RW[b * 9 + r * 3 + 1] * o[1] + RW[b * 9 + r * 3 + 2] * o[2]); };
  const fist = arm => at(FIST_BONE[arm], FIST[arm]);
  // its hands held together, c of the way: each fist sent to its side of the middle of the two (GRIP apart, across its
  // chest), each arm reaching for it as an arm does, at its shoulder and its elbow (two bones: the elbow found between,
  // bent the way its springs had it bent), so its elbows bend and straighten to bring its fists together. Its arms' key
  // poses bring them near each other; this makes them meet, whatever its springs do between keys
  const Q = new Float64Array(9), QR = new Float64Array(9);
  // bones b .. b + n - 1 turned about the point o, so that the way u comes to lie along the way v (the least turn)
  function turnBones(b, n, o, u, v) {
    const un = norm(u), vn = norm(v), w = cross(un, vn), sn = len(w);
    if (sn < 1e-7) return;
    const x = w[0] / sn, y = w[1] / sn, z = w[2] / sn, ang = Math.atan2(sn, dot(un, vn)), co = Math.cos(ang), si = Math.sin(ang), k = 1 - co;
    Q[0] = co + x * x * k; Q[1] = x * y * k - z * si; Q[2] = x * z * k + y * si;
    Q[3] = y * x * k + z * si; Q[4] = co + y * y * k; Q[5] = y * z * k - x * si;
    Q[6] = z * x * k - y * si; Q[7] = z * y * k + x * si; Q[8] = co + z * z * k;
    for (let j = b; j < b + n; j++) {
      mul3(QR, Q, RW, 0, 0, j * 9); RW.set(QR, j * 9);
      if (j === b) continue;
      const o0 = PW[j * 3] - o[0], o1 = PW[j * 3 + 1] - o[1], o2 = PW[j * 3 + 2] - o[2];
      for (let r = 0; r < 3; r++) PW[j * 3 + r] = o[r] + Q[r * 3] * o0 + Q[r * 3 + 1] * o1 + Q[r * 3 + 2] * o2;
    }
  }
  function holdHands(c) {
    const fa = fist('a'), fb = fist('b'), X = norm(sub([PW[12], PW[13], PW[14]], [PW[21], PW[22], PW[23]]));
    const m = scale(add(fa, fb), 0.5);
    for (const [b, f, sd, arm] of [[4, fa, 1, 'a'], [7, fb, -1, 'b']]) {
      const goal = add(m, scale(X, sd * GRIP / 2)), t = add(f, scale(sub(goal, f), c));
      const s = [PW[b * 3], PW[b * 3 + 1], PW[b * 3 + 2]], e = [PW[b * 3 + 3], PW[b * 3 + 4], PW[b * 3 + 5]];
      const A = len(sub(e, s)), B = len(sub(f, e)), toT = sub(t, s);
      const d = clamp(len(toT), Math.abs(A - B) + 0.02, A + B - 0.02), dn = norm(toT);
      // (the elbow keeps to the side it was bent to; straight, to the side it bends away from)
      let side = sub(sub(e, s), scale(dn, dot(sub(e, s), dn)));
      if (len(side) < 1e-3) side = [-RW[b * 9 + 2], -RW[b * 9 + 5], -RW[b * 9 + 8]];
      side = norm(sub(side, scale(dn, dot(side, dn))));
      const x = (A * A - B * B + d * d) / (2 * d), h = Math.sqrt(Math.max(0, A * A - x * x));
      const e2 = add(add(s, scale(dn, x)), scale(side, h));
      turnBones(b, 3, s, sub(e, s), sub(e2, s));
      turnBones(b + 1, 2, e2, sub(fist(arm), e2), sub(add(s, scale(dn, d)), e2));
    }
  }

  // ---- a foot sent from where it stands to (tx, tz), turned to tyaw, in dur s, lifted h at the most
  function sendFoot(f, tx, tz, tyaw, dur, h, pow = null) {
    f.fx = f.x; f.fz = f.z; f.fyaw = f.yaw; f.tx = tx; f.tz = tz; f.tyaw = tyaw; f.dur = dur; f.h = h; f.t = 0; f.pow = pow;
  }
  // ---- its feet. In the air: tucked under it (pose). Turned on the spot (the sweep): each about its middle. Otherwise a
  // foot in the air goes on to where it was sent and comes down heavily; walking, the feet go one after the other in time
  // with its stride, each to where it will be under its hip as the foot comes down, a little ahead; standing, a foot left
  // too far from its place steps back to it (one at a time, unless it has been carried far)
  const home = [0, 0, 0];
  function stepFeet(dt, vx, vz, dyaw, gaitWas) {
    if (feetMode === 'air') return;
    if (feetMode === 'pivot') {
      const c = Math.cos(dyaw), s = Math.sin(dyaw);
      const turn = (x, z) => { const dx = x - at0.x, dz = z - at0.z; return [at0.x + dx * c + dz * s, at0.z - dx * s + dz * c]; };
      for (const f of feet) {
        [f.x, f.z] = turn(f.x, f.z);
        if (f.t >= 0) { [f.fx, f.fz] = turn(f.fx, f.fz); [f.tx, f.tz] = turn(f.tx, f.tz); }
        f.yaw = wrap(f.yaw + dyaw); f.tyaw = wrap(f.tyaw + dyaw); f.fyaw = wrap(f.fyaw + dyaw);
      }
      return;
    }
    for (const f of feet) if (f.t >= 0) {
      f.t += dt / f.dur;
      if (f.t >= 1) {
        f.t = -1; f.x = f.tx; f.z = f.tz; f.yaw = f.tyaw;
        // (its weight comes down on it: its body dips, its chest after it, and it rolls a little over that foot)
        const k = f.pow ?? (gaitOn ? 1 : 0.6);
        ch.ry.u -= 0.75 * k; ch.cp.u += 0.3 * k; ch.rroll.u -= 0.25 * f.side * k;
        emit({ type: 'step', at: new THREE.Vector3(f.x, heightAt(f.x, f.z), f.z), power: 0.35 * k });
      }
    }
    if (feetMode === 'hold') return;
    if (gaitOn) {
      const stride = (f, dur) => {
        const sp = Math.hypot(vx, vz), ux = vx / (sp || 1), uz = vz / (sp || 1), ahead = AHEAD * STRIDE * clamp(sp / WALK, 0.35, 1);
        const yaw = wrap(heading.yaw + heading.w * dur);
        place(home, NARROW * Math.sign(FOOT[f.i][0]), 0, FOOT[f.i][1], at0.x + vx * dur, at0.z + vz * dur, yaw);
        sendFoot(f, home[0] + ux * ahead, home[2] + uz * ahead, yaw, dur, LIFT);
      };
      for (const f of feet) {
        const go = f.i === 0 ? 0 : 0.5;
        const crossed = go === 0 ? gait < gaitWas : gaitWas < go && gait >= go;
        if (!crossed || f.t >= 0) continue;
        stride(f, clamp(SWING * STRIDE / Math.max(Math.hypot(vx, vz), 1.0), 0.5, 0.85));
      }
      // (a foot left too far from its place by a turn or a push goes early, if the other is down: it comes down when its
      // turn would have brought it down, so the stride keeps its time)
      for (const f of feet) {
        if (f.t >= 0 || feet[1 - f.i].t >= 0) continue;
        place(home, NARROW * Math.sign(FOOT[f.i][0]), 0, FOOT[f.i][1], at0.x, at0.z, heading.yaw);
        if (Math.hypot(f.x - home[0], f.z - home[2]) <= 1.05) continue;
        const left = (((f.i === 0 ? 0 : 0.5) + SWING - gait) % 1 + 1) % 1;
        stride(f, clamp(left * STRIDE / Math.max(Math.hypot(vx, vz), 1.0), 0.45, 1.0));
        break;
      }
      return;
    }
    const errs = feet.map(f => {
      place(home, FOOT[f.i][0], 0, FOOT[f.i][1], at0.x, at0.z, heading.yaw);
      return { f, hx: home[0], hz: home[2], e: Math.hypot(f.x - home[0], f.z - home[2]) + Math.abs(wrap(f.yaw - heading.yaw)) * 0.9 };
    }).sort((a, b) => b.e - a.e);
    const busy = feet.filter(f => f.t >= 0).length;
    for (const { f, hx, hz, e } of errs) {
      if (f.t >= 0 || e < STRAY) continue;
      if (busy > 0 && e < 1.4) continue;
      const tx = hx + vx * 0.3, tz = hz + vz * 0.3, reach = Math.hypot(tx - f.x, tz - f.z);
      sendFoot(f, tx, tz, heading.yaw, clamp(0.42 + 0.06 * reach, 0.42, 0.55), 0.25 + 0.2 * Math.min(1, reach / 1.4));
      break;
    }
  }

  form.update = (dt, lookAt) => {
    if (lookAt) look.copy(lookAt);
    clock += dt; form.time += dt;
    const k = keys ? keyAt(keys, form.time) : null;
    if (k && k.end) { keys = null; move = null; form.state = 'idle'; form.move = null; feetMode = 'plant'; }
    const key = keys ? keyAt(keys, form.time) : null;
    // ---- where it goes: toward her when she is far (its walk); a blow's own going (forward, a leap, a turn)
    const toX = look.x - at0.x, toZ = look.z - at0.z, dist = Math.hypot(toX, toZ);
    const want = Math.atan2(toX, toZ);
    const yaw0 = heading.yaw;
    let vx = 0, vz = 0;
    if (!keys) {
      if (!walking && dist > FAR) walking = true;
      if (walking && dist < NEAR) walking = false;
      // (facing well away from her, it turns where it stands first, and walks once it is round)
      const off = Math.abs(wrap(want - heading.yaw)), goTo = walking ? WALK * (1 - smooth(0.25, 0.55, off)) : 0;
      speed += clamp(goTo - speed, -2.5 * dt, 2.0 * dt);
      heading.toward(want, dt, walking ? 0.9 : 0.75);
    } else {
      speed += clamp(0 - speed, -3 * dt, 3 * dt);
      const tr = key.track ?? 0;
      if (tr > 0) heading.toward(want, dt, tr); else heading.hold(dt);
    }
    const fx = Math.sin(heading.yaw), fz = Math.cos(heading.yaw);
    vx += fx * speed; vz += fz * speed;
    // a key begun: its push forward, its step, an arm brought back a whole turn
    let stepNow = null;
    if (key !== keyWas) {
      keyWas = key;
      if (key && key.advance) {
        const a = key.advance, d = typeof a === 'number' ? a : clamp(dist - a.to, a.min ?? 0, a.max ?? 1);
        push = { t0: key.at, span: Math.max(0.05, key.over ?? keyEnd(keys, key.at) - key.at), d, eased: key.over !== undefined };
      }
      if (key && key.step) stepNow = key.step;
      if (key && key.unwind) unwind();
    }
    if (push) {
      const e = (form.time - push.t0) / push.span;
      if (!keys || e >= 1) push = null;
      else {
        // (pushed hardest at its start, and none at its end; eased: gathering, then spent: d metres in all, either way)
        const sp = push.d / push.span * (push.eased ? Math.PI / 2 * Math.sin(Math.PI * e) : 2 * (1 - e));
        vx += fx * sp; vz += fz * sp;
      }
    }
    if (stepNow) {
      const f = feet[stepNow.foot], ahead = (push ? push.d : 0) + (stepNow.lead ?? 0.3);
      place(home, FOOT[f.i][0], 0, FOOT[f.i][1] + ahead, at0.x, at0.z, heading.yaw);
      sendFoot(f, home[0], home[2], heading.yaw, stepNow.dur ?? 0.3, stepNow.lift ?? 0.3, stepNow.power ?? 0.8);
    }
    // its leap: it lands where she stood as it jumped (short of her, so its clasped fists come down on her); or, as a key
    // says (`land`: [x, z]), there, on a true arc from the ground it leaps from to the ground there, however much higher
    // or lower (its second form leaping down off an arch: REBIRTH), `height` m over where it leaps from at its top, as
    // anything thrown goes (its way along the ground at one pace, its height a parabola)
    if (key && key.leap && !leap) {
      if (key.leap.land) {
        const [x1, z1] = key.leap.land, y0 = heightAt(at0.x, at0.z), dy = heightAt(x1, z1) - y0, H = Math.max(key.leap.height, dy + 0.3);
        const b = 2 * H + 2 * Math.sqrt(Math.max(0, H * H - dy * H));
        leap = { t0: key.at, t1: key.leap.to, x0: at0.x, z0: at0.z, x1, z1, arc: { y0, b, a: b - dy }, thud: key.leap.thud ?? 2.2 };
      } else {
        const d = clamp(dist - SLAM, 0, 15), ux = toX / (dist || 1), uz = toZ / (dist || 1);     // (right by her: straight up, and down on her)
        leap = { t0: key.at, t1: key.leap.to, x0: at0.x, z0: at0.z, x1: at0.x + ux * d, z1: at0.z + uz * d, h: key.leap.height };
      }
      heading.set(want);
    }
    feetMode = key ? (key.feet || 'plant') : 'plant';
    const reachTo = (key && key.reach) || 0;
    reachK += (reachTo - reachK) * (1 - Math.exp(-dt * (reachTo > reachK ? 5 : 8)));
    if (leap) {
      const s = clamp((form.time - leap.t0) / (leap.t1 - leap.t0), 0, 1), e = smooth(0, 1, s);
      if (leap.arc) {
        at0.x = mix(leap.x0, leap.x1, s); at0.z = mix(leap.z0, leap.z1, s);
        lift = leap.arc.y0 + leap.arc.b * s - leap.arc.a * s * s - heightAt(at0.x, at0.z);
      } else {
        at0.x = mix(leap.x0, leap.x1, e); at0.z = mix(leap.z0, leap.z1, e);
        const q = s < UP ? 0.5 * s / UP : 0.5 + 0.5 * (s - UP) / (1 - UP);
        lift = leap.h * (1 - (2 * q - 1) * (2 * q - 1));
      }
      if (s >= 1) { const thud = leap.thud ?? 2.2; leap = null; lift = 0; feetMode = key && key.feet === 'hold' ? 'hold' : 'plant'; plantAll(); ch.ry.u -= thud; }
    } else {
      at0.x += vx * dt; at0.z += vz * dt;
    }
    // its turn of its own (the sweep): eased in and out over the key
    if (key && key.spin) {
      const span = keyEnd(keys, key.at) - key.at, s = smooth(0, 1, (form.time - key.at) / span);
      if (spinSpan !== key) { spinSpan = key; spinDone = 0; }
      const turned = key.spin * s;
      heading.yaw = wrap(heading.yaw + turned - spinDone);
      spinDone = turned;
    }
    const dyaw = wrap(heading.yaw - yaw0);
    // ---- its stride: on while it walks, going on by the ground it covers (so its feet keep to the ground); the foot further
    // behind goes first
    let gaitWas = gait;
    const goes = !keys && speed > 0.25;
    if (goes && !gaitOn) {
      // its first step a long one, straight away, set down where it would be in its stride as its body gathers speed
      // (2 m/s² for FIRST s: PRE m); the stride then taken up from there, so its other foot goes once its body has gone
      // some way past it, as in its stride
      gaitOn = true;
      const ahead = ft => (ft.x - at0.x) * fx + (ft.z - at0.z) * fz;
      const first = ahead(feet[0]) <= ahead(feet[1]) ? feet[0] : feet[1];
      gait = gaitWas = ((first.i === 0 ? 0 : 0.5) + SWING - PRE / STRIDE + 1) % 1;
      if (first.t < 0) {
        // (set down the way it will be going as it comes down: still turning a little toward her)
        const yg = wrap(heading.yaw + clamp(wrap(want - heading.yaw), -0.5, 0.5)), gx = Math.sin(yg), gz = Math.cos(yg);
        place(home, NARROW * Math.sign(FOOT[first.i][0]), 0, FOOT[first.i][1], at0.x + gx * PRE, at0.z + gz * PRE, yg);
        sendFoot(first, home[0] + gx * AHEAD * STRIDE, home[2] + gz * AHEAD * STRIDE, yg, FIRST, LIFT);
      }
    } else if (!goes) gaitOn = false;
    if (gaitOn) gait = (gait + speed * dt / STRIDE) % 1;
    walkW += ((gaitOn ? smooth(0.1, 0.9, speed / WALK) : 0) - walkW) * Math.min(1, dt * 6);
    // ---- where each spring is sent: its sway standing, its walk's sway, or the move's key pose
    const ph = TAU * 0.85 * clock, sway = Math.sin(ph / 2), bob = 0.5 - 0.5 * Math.cos(ph);
    const g = TAU * (gait + LEAD), cg = Math.cos(g), sg = Math.sin(g), ca = Math.cos(g - 0.35);
    const high = Math.cos(2 * g - 0.42 * TAU);                       // (walking: high as a foot passes its other, low just after it lands)
    const w = walkW, s0 = 1 - w;
    const idle = {
      // its hips over the foot it stands on, high and low with its steps, a little forward; turned with the leg that swings
      rx: 0.16 * sway * s0 - 0.24 * sg * w, ry: BASE.ry - 0.15 * bob * s0 + (0.07 * high - 0.12) * w, rz: 0.04 * Math.sin(ph / 2 + 1.2) * s0 + 0.06 * w,
      ryaw: 0.07 * Math.sin(ph / 2 + 0.6) * s0 + 0.1 * cg * w, rpitch: BASE.rpitch + 0.04 * bob * s0 + 0.07 * w, rroll: -0.045 * sway * s0 + 0.08 * sg * w,
      sp: BASE.sp + 0.03 * bob * s0, sy: -0.05 * Math.sin(ph / 2 + 0.3) * s0, sr: 0.03 * sway * s0 - 0.03 * sg * w,
      // its shoulders turned against its hips, its chest nodding with its steps
      cp: BASE.cp + 0.04 * Math.sin(ph + 0.5) * s0 + 0.03 * high * w, cy: -0.1 * Math.sin(ph / 2 + 0.4) * s0 - 0.13 * cg * w, cr: 0.05 * Math.sin(ph / 2 + 1.0) * s0 - 0.04 * sg * w,
      hp: 0, hy: 0, hr: 0.06 * Math.sin(ph / 2 + 2.0),
      // its long arms swung against its legs (a little after them), the one forward bent more
      aP: -0.1 + 0.16 * Math.sin(ph / 2 + 0.8) * s0 - 0.34 * ca * w, aR: BASE.aR + 0.05 * bob * s0, aY: 0.1, aE: 0.45 + 0.12 * Math.sin(ph / 2 + 1.4) * s0 + 0.2 * Math.max(0, ca) * w, aW: 0.15,
      bP: -0.1 - 0.16 * Math.sin(ph / 2 + 0.8) * s0 + 0.34 * ca * w, bR: BASE.bR + 0.05 * bob * s0, bY: 0.1, bE: 0.45 - 0.12 * Math.sin(ph / 2 + 1.4) * s0 + 0.2 * Math.max(0, -ca) * w, bW: 0.15,
    };
    let target = idle, pull = null, z = 0.62, tremble = 0, glare = 0;
    form.beat = walking ? 'ยักษ์ใบไม้ · เดินเข้าหา' : 'ยักษ์ใบไม้ · โยกตัว';
    if (key) {
      if (key.beat) form.beat = key.beat;
      pull = key.pull; z = key.z ?? 0.62; tremble = key.tremble || 0; glare = key.glare || 0;
      if (!key.release) target = { ...idle, ...key.pose };
    }
    // its hands held together where the key says (they come together quickly, and let go more slowly)
    const claspTo = key && !key.release ? key.clasp || 0 : 0;
    clasp += (claspTo - clasp) * (1 - Math.exp(-dt * (claspTo > clasp ? CLASP_IN : CLASP_OUT)));
    // its head looks at her (from its chest's frame), unless the move says where
    pose();
    if (!key || !key.pose || !('hp' in key.pose) || key.release) {
      const hp = [PW[9], PW[10], PW[11]], dv = norm([look.x - hp[0], look.y - hp[1], look.z - hp[2]]);
      const c = RW.subarray(18, 27);
      const lx = c[0] * dv[0] + c[3] * dv[1] + c[6] * dv[2], ly = c[1] * dv[0] + c[4] * dv[1] + c[7] * dv[2], lz = c[2] * dv[0] + c[5] * dv[1] + c[8] * dv[2];
      target.hy = clamp(Math.atan2(lx, lz), -0.75, 0.75);
      target.hp = clamp(Math.atan2(-ly, Math.hypot(lx, lz)), -0.6, 0.65);
    }
    if (tremble) for (const kk of ['aP', 'bP', 'bE', 'cp']) target[kk] += Math.sin(clock * 61 + kk.length * 1.7) * 0.025;
    const ease = key && !key.release ? key.ease : null;               // (one arm's pull apart from the other's: the arm that only follows)
    for (const kk in ch) {
      const s = ch[kk];
      s.to = target[kk] ?? BASE[kk];
      s.z = z;
      s.k = (pull ? (pull[CH[kk]] ?? 1) : 1) * (ease && ARM[kk] ? ease[ARM[kk]] ?? 1 : 1);
    }
    const n = Math.max(1, Math.ceil(dt / SUB)), h = dt / n;
    for (let i = 0; i < n; i++) for (const kk in ch) ch[kk].step(h);
    stepFeet(dt, vx, vz, dyaw, gaitWas);
    form.reach = 0; form.slide = 0;
    pose();
    form.grip = key ? key.grip ?? (key.pull && key.pull.arm > 2 ? 1.7 : 1) : 1;
    form.puff = 0.05 * Math.sin(TAU * 0.27 * clock) + (glare ? 0.07 * smooth(0.45, 0.9, form.time) : 0) + (move === 'blow' && form.time < 0.62 ? 0.06 * smooth(0, 0.5, form.time) : 0);
    // ---- its blows land
    const gyF = a => heightAt(a[0], a[2]);
    hits.forEach((hd, i) => {
      if (hitDone[i] || form.time < hd.at) return;
      if (hd.kind === 'trail') {
        if (form.time > hd.until) { hitDone[i] = true; return; }
        trailT -= dt;
        if (trailT <= 0) {
          trailT = 0.045;
          const near = hd.arm ? [fist(hd.arm)] : [fist('a'), fist('b')], dust = near.filter(p => p[1] - gyF(p) < 1.3);
          emit({ type: 'trail', at: new THREE.Vector3(near[0][0], 0, near[0][2]), near, dust, radius: hd.radius, hurt: hd.hurt, power: hd.power, move });
        }
        return;
      }
      const arms = hd.arm === 'both' ? ['a', 'b'] : [hd.arm];
      const near = arms.map(fist);
      const low = Math.min(...near.map(p => p[1] - gyF(p)));
      const ready = hd.kind === 'swing' || (hd.kind === 'land' ? !leap && form.time >= hd.at : low < 0.85 || form.time > hd.at + (hd.wait ?? 0.3));
      if (!ready) return;
      hitDone[i] = true;
      const cx = near.reduce((s, p) => s + p[0], 0) / near.length, cz = near.reduce((s, p) => s + p[2], 0) / near.length;
      const on = hd.kind === 'swing' ? near[0][1] : heightAt(cx, cz);
      emit({ type: hd.kind === 'swing' ? 'swing' : 'hit', at: new THREE.Vector3(cx, on, cz), near, radius: hd.radius, hurt: hd.hurt, power: hd.power, move });
    });
    // ---- where its heart is, its eyes, and where it touches the ground
    const cc = at(2, [0, 3.85, 0.15]);
    form.core.set(cc[0], cc[1], cc[2]);
    const e1 = at(3, [0.28, 5.24, 1.55]), e2 = at(3, [-0.28, 5.24, 1.55]);
    form.eyes[0].at.set(e1[0], e1[1], e1[2]); form.eyes[1].at.set(e2[0], e2[1], e2[2]);
    form.eyeOpen = (Math.sin(clock * 0.9) > 0.985 ? 0.12 : 1) * (glare ? 1.45 : 1) * (move === 'blow' && form.time < 0.62 ? 1.35 : 1);
    const C = form.contacts, airK = 1 - smooth(0.2, 3.5, lift);
    for (const ft of feet) {
      const p = [PW[(ft.i === 0 ? 12 : 15) * 3], PW[(ft.i === 0 ? 12 : 15) * 3 + 2]];
      const c = C[ft.i]; c.x = p[0]; c.z = p[1]; c.r = 1.1; c.k = 0.8 * airK;
    }
    C[2].x = PW[0]; C[2].z = PW[2]; C[2].r = 2.6; C[2].k = 0.5 * (1 - smooth(0.2, 4, lift)) + 0.25;
    const fa = fist('a'), fb = fist('b');
    C[3].x = fa[0]; C[3].z = fa[2]; C[3].r = 1; C[3].k = 0.7 * (1 - smooth(0.9, 2.4, fa[1] - gyF(fa)));
    C[4].x = fb[0]; C[4].z = fb[2]; C[4].r = 1; C[4].k = 0.7 * (1 - smooth(0.9, 2.4, fb[1] - gyF(fb)));
    form.focus.set(PW[0], heightAt(at0.x, at0.z) + 3.1 + lift, PW[2]);
    // (what she cannot walk through: its body, at her height; nothing while it is up in its leap)
    body.x = PW[0]; body.z = PW[2]; body.r = lift > 1.2 ? 0 : 1.7;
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
  plantAll();
  form.update(0, null);
  return form;
}
