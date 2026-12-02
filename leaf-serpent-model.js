/* ==========================================================================
   leaf-serpent-model.js  —  the leaf serpent drawn as a model instead of leaves (1 Dec 2026; the user, of the green hall's
   serpent made of leaves, sending an .fbx of its head sculpted after her creature sheet: "ก็เป็นงูเก่านั้นแหละ อันนั้นใช้
   code อยากลองตัวโมเดลดู ว่าจะดูดีกว่าเดิมไหม"; asked, she chose the sculpt's own shape with the sheet's detail, its mouth
   to open, and its body made in code). One job: the serpent's look as one body: her head, a body built here, drawn along
   the coil's frames each frame (leaf-swarm-coil.js moves it: the same perch, waking, neck and moves as the leaves).

     const serpent = await createSerpentModel({ form, fog, sun })     form: createCoil(..., { solid: true }) (leaf-swarm-coil.js)
     serpent.object          add it to the scene: its body, its head, its flames
     serpent.update(dt, look) every frame: the coil moved (look: her eyes), then drawn where it is
     serpent.onEvent(e)      set by whoever listens: the coil's events (its waking, its roar, its moves)
     serpent.setSun(v)       the way toward the sun (the room's sky)
     serpent.warm()          every piece shown once (its shaders made before the page's warm-up)

   HER HEAD (assets/models/leaf-serpent-head.*, made by tools/make-leaf-serpent-head.py from her .fbx): 6.2 m from the back
   of its skull to its snout, as the leaves' head, RIGID on the last 6.2 m of the coil's path (the coil keeps them
   straight for a solid look; its neck alone stretches or draws in: pathArc); its jaw turned about its hinge by the coil's
   jaw spring, its teeth drawn back into its gums while its mouth is shut (a tooth's tip carries its length: aTip), the
   light in its throat as its jaws open and as it charges. ITS EYES are drawn here, not painted (the user, of a painted
   pair: "texture ตรงตายังผิด"): the file says where each eyeball is on her sculpt (its frame, its outline's upper and
   lower edges, how it domes) and the picture only darkens its socket; the head's shader draws on it a burning amber eye
   within a dark line, a slit pupil, a glint, sharp from however near; opening with the coil's eyeOpen, and a blink now
   and then (BLINK) while it is still. ITS BODY, made here after her sheet's pieces: a tube with cream plates under its
   belly (the sculpt's own under its jaw), its back and sides covered in leaf plates as her head's are (creased down the
   middle, thick, pointed, lying back toward its tail, in rows that interlock, on to its tail's tip), white flowers among
   them, vines hanging where its coils pass under the rock, and its tail ending in a tuft of long leaves swept back as her
   sheet's tail (TUFT; the user, of its tail as it first was, a bare pale stub and a flat yellow fan: "เก็บ texture ตรงหาง
   อีกนิดค่ะ ยังดูไม่สวย"). ALIVE (2 Dec 2026; the user, in play: "อยากให้ลำตัวน้องมีอนิเมชั่นขยับได้ด้วยตอนเล่น ... อยากให้ดู
   มีชีวิตจริงๆ ดูหายใจได้"; LIFE says how much of each): awake, IT BREATHES in time with the breath she hears
   (serpent-breath.js: its rhythm, from her take; serpent.breathFrom, the page's, hands it the sound's own clock): its
   chest swells, its neck and its coils nearest it most, its plates lifting off it as gills, its neck lifted a little as
   it breathes in (form.breathe: leaf-swarm-coil.js), a squeeze running along its coils with each breath, and as it
   breathes out a soft mist out of its nostrils; its coils creep a little along the rock in slow waves, now bunching now
   stretching, as a snake's body never quite still; where its body is slung from one arch to the next it sways with its
   weight; its tail's end hangs off the arch, curling and swaying, and flicks now and then; its eyes look at her (each
   pupil after her, before its head is round: GAZE); its forked tongue flicks out past its snout now and then (TONGUE),
   more often when she is near. As it charges its light its chest swells full. Asleep, none of it: moss.
   Every triangle of it is wound to face out (its material draws front faces only): as first made
   they faced in, so its tube was seen from inside (its far wall, its cream belly, through the near one: the pale stub)
   and its flowers were never drawn. Every point of it knows how far along it is from
   its tail (aX) and where it lies round it (its position, in the frame there: along, out, across): the vertex shader
   lays it on the coil's middle line, read from a picture of frames (FRAMES) written each frame.
   ASLEEP its coils are moss: pressed flat on the rock in a band, dark; WAKING they swell out of it from the low arch back
   to its tail (the coil's own times: COIL_WAKE), then its neck pours down out of the rock as the leaves' does, and its
   head grows out of the end of its neck (POUR: the coil's own pour). Nothing slides along its neck as it comes: every
   part of it comes out where it lies, drawn into the pour's front beyond it and grown to its whole girth over the
   POUR.grow metres behind it (the user, of its head slid out of the end of its body as it first was: "ไม่เป็นเนื้อ
   เดียวกับลำตัว ไม่สมูทเลย"; she chose "ไหลแบบงูใบไม้"). AS IT MOVES (the coil laid `solid`: leaf-swarm-coil.js) its scales rattle as it strains (form.shiver),
   a squeeze runs back along its coils as it roars, charges or breathes (form.pulse), its vines shiver. Its flames
   (เปลวพลัง) burn at the tips of the big leaves behind its head and of its tail's three longest leaves.
   ========================================================================== */
import * as THREE from 'three';
import { COIL_WAKE } from './leaf-swarm-coil.js';
import { mulberry32, uniforms as natureUniforms } from './stylized-nature.js';
import { createSerpentBreath, BREATH } from './serpent-breath.js';

const FW = 1024;                                 // the frames' picture: points along its middle line
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mixn = (a, b, t) => a + (b - a) * t;
const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

// its colours: the game's leaf tones (as the leaves' swarm: SWARM_PALETTES.green), the sculpt's cream belly, moss
const LEAF = ['#2c4520', '#466533', '#728e3e', '#a6b822', '#dde43a'].map(hex);
const COL = {
  back: hex('#34522a'), side: hex('#4f7434'), belly: hex('#eddcb4'), bellyShade: hex('#d2bb8c'),
  petal: hex('#f7f3e6'), petalTip: hex('#fff9ec'), petalBase: hex('#e8dcc0'), heart: hex('#f2b33a'), heart2: hex('#e07a22'),
  vine: hex('#3a5626'), vineLeaf: hex('#6b9638'), moss: hex('#41602c'),
};
// its kinds of part (aPart.x); FIN: the long leaves of its tail's tuft (buildBody: TUFT)
const K = { TUBE: 0, PLATE: 1, PETAL: 2, HEART: 3, VINE: 4, VLEAF: 5, FIN: 6 };
const TUFT_FLAMES = 3;                           // its tail's longest leaves with a flame licking off their tips
// waking, its neck pours down out of the rock as the coil's own pour (leaf-swarm-coil.js: POUR_END, POURED; shot 3 of its
// coming out follows that front, meadow-serpent.js): the front goes from where its neck leaves the rock to `end` m past
// its snout (all of it there) over COIL_WAKE.pour0 .. pour1; each part grown to its whole girth over the `grow` m behind it
const POUR = { end: 3.7, grow: 2.5 };
// its head: how much later than its middle a point of it grows out, by how far it is from its middle (m: up to `core`
// none, then `k` a metre, at most `most`; its middle `y` m over its neck's line). Every point of it is whole by the time
// the front is `end` past its snout (its snout's tip last: 0.07 + 2.5 < 3.7)
const HEAD_LAG = { y: 0.4, core: 1.5, k: 0.9, most: 3.0 };
const headLagJS = (x, y) => Math.min(Math.max(Math.hypot(x, y - HEAD_LAG.y) - HEAD_LAG.core, 0) * HEAD_LAG.k, HEAD_LAG.most);
// ALIVE (see the top): how much of each, awake
const LIFE = {
  // its breath: its chest (m back from its snout: full from `chest[1]` to `chest[2]`, none before `chest[0]` or past
  // `chest[3]`) wider across by `wide` and deeper by `deep` (of its girth) at a full breath, its plates' tips lifted `plate` m
  chest: [6.6, 10.0, 34.0, 60.0], wide: 0.14, deep: 0.075, plate: 0.13,
  // its coils creeping along the rock: m either way, a wave every `period` s, `wave` m long; none within `still` m of
  // where its neck leaves the rock, nor at its tail's end
  creep: 0.17, period: 7.0, wave: 26.0, still: 9.0,
  sling: 0.16,                                 // m: where it is slung from one arch to the next, its sway
  // its tail's last `tail` m off the arch: hanging `hang` m and swinging `swing` m at its end; a flick every `flick` s
  tail: 7.0, hang: 0.9, swing: 0.8, flick: [7, 14],
};
// its tongue: flicked out `reach` m past its snout (its root stays in its mouth), out in `out` s, quivering `hold` s, in in
// `back` s (twice running, `gap` s apart, `twice` of the time); every `every` s (`near` when she is within `close` m);
// not with its mouth open, in a move, or as it comes out
const TONGUE = { reach: 2.2, out: 0.09, hold: 0.24, back: 0.12, gap: 0.07, every: [3.5, 8], near: [2, 4.5], close: 16, twice: 0.4 };
// its eyes after her: how far each pupil goes along its eye (of its half length) and up it (of its height), how quickly,
// and how often it darts to her again
const GAZE = { along: 0.3, up: 0.16, rate: 22, dart: [0.35, 1.6] };

// --------------------------------------------------------------------------- its body's rest shape
// how thick it is at x metres from its tail (L its whole length, LN0 its neck and head): the leaves' own profile (tail,
// thinner neck), the last metres drawn in and lifted to meet the back of her head's skull, and ending inside it
function bodyRadius(x, L, LN0, R) {
  const fromSnout = L - x;
  let r = R * (0.16 + 0.84 * smooth(0, 13, x));
  r *= mixn(0.9, 1, smooth(LN0 - 2, LN0 + 8, fromSnout));
  r = mixn(r, 1.42, smooth(8.5, 6.6, fromSnout));
  r *= 1 - 0.8 * smooth(6.4, 4.2, fromSnout);
  return r;
}
const bodyLift = (x, L) => 0.38 * smooth(12, 6.2, L - x);            // (m up, toward her skull's middle)

function buildBody(dims, seed) {
  const { L0: L, LN0, LS, R_BODY: R } = dims;
  const rnd = mulberry32(seed * 131 + 7);
  const P = [], N = [], C = [], X = [], RR = [], PART = [], HANG = [], idx = [];
  const add = (x, t, u, b, nt, nu, nb, col, part, hang = [0, 0, 0, 0]) => {
    P.push(t, u, b); N.push(nt, nu, nb); C.push(col[0], col[1], col[2]); X.push(x); RR.push(bodyRadius(x, L, LN0, R)); PART.push(...part); HANG.push(...hang);
    return X.length - 1;
  };
  const xEnd = L - 4.0;
  // ---- the tube: rings 0.3 m apart, 26 round; its belly flattened a little
  const SEG = 26, rings = Math.ceil(xEnd / 0.3) + 1, ring0 = X.length;
  for (let i = 0; i < rings; i++) {
    const x = Math.min(xEnd, i * 0.3), r = bodyRadius(x, L, LN0, R), lift = bodyLift(x, L);
    for (let j = 0; j <= SEG; j++) {
      const th = (j / SEG) * TAU, cu = Math.cos(th), sb = Math.sin(th);
      const flat = 1 - 0.13 * smooth(-0.35, -1, cu);
      const dU = cu * r * flat + lift, dB = sb * r * (1 + 0.06 * smooth(-0.2, -0.9, cu));
      // colour round it: its back dark moss green, its sides greener, its belly cream (narrowing to a line on to its tail's
      // tip, as under her sheet's tail: the leaves close round it there)
      const tailK = smooth(3.4, 0.6, x), belly = smooth(-0.2 - 0.75 * tailK, -0.6 - 0.4 * tailK, cu);
      const g = [mixn(COL.back[0], COL.side[0], smooth(0.9, 0.1, cu)), mixn(COL.back[1], COL.side[1], smooth(0.9, 0.1, cu)), mixn(COL.back[2], COL.side[2], smooth(0.9, 0.1, cu))];
      const col = [mixn(g[0], COL.belly[0], belly), mixn(g[1], COL.belly[1], belly), mixn(g[2], COL.belly[2], belly)];
      add(x, 0, dU, dB, 0, cu, sb, col, [K.TUBE, belly, j / SEG, 0]);
    }
  }
  // EVERY TRIANGLE IS WOUND TO FACE OUT (counter-clockwise seen from outside): its material draws front faces only. In
  // the frame (along, out, across) = (T, U, B), B = T x U: round it from its back (+U) toward +B is a turn about +T.
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < SEG; j++) {
    const a = ring0 + i * (SEG + 1) + j, b = a + 1, c = a + SEG + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  // the tail's tip closed, and the end inside her head
  for (const [i, sgn] of [[0, -1], [rings - 1, 1]]) {
    const x = Math.min(xEnd, i * 0.3), r = bodyRadius(x, L, LN0, R), centre = add(x + sgn * Math.min(0.35, r * 0.6), 0, bodyLift(x, L), 0, sgn, 0, 0, i ? COL.back : COL.side, [K.TUBE, 0, 0, 0]);
    for (let j = 0; j < SEG; j++) { const a = ring0 + i * (SEG + 1) + j; sgn < 0 ? idx.push(centre, a + 1, a) : idx.push(centre, a, a + 1); }
  }
  // ---- a leaf plate: base on the body at (x, th) (th from its back round toward +B), lying back toward its tail, `len`
  // long, `wid` wide; creased down its middle, thick at its base, its tip lifted a little; rows across it -1, 0, 1.
  // `thin` makes it thinner as the tail is (its crease, its thickness, how far it stands off the body); `dice` its own
  // throw of the dice (the rows on to the tail's tip have their own, so the rest lie as they did)
  function plate(x, th, len, wid, kind = K.PLATE, liftDeg = 13, tone = 0.5, glowTip = 0, { thin = 1, dice = rnd } = {}) {
    const r = bodyRadius(x, L, LN0, R), ST = 6, base = X.length;
    const lift = bodyLift(x, L);
    const halfAng = (wid / 2) / Math.max(0.3, r);
    const tanL = Math.tan(liftDeg * Math.PI / 180), seed = dice();
    const top = [], bot = [];
    for (let s = 0; s < ST; s++) {
      const u = s / (ST - 1);
      const w = Math.pow(Math.sin(Math.PI * (0.14 + 0.86 * u)), 0.75) * (1 - 0.15 * u) * (u > 0.97 ? 0.05 : 1);
      const along = -u * len, xr = x + along;                      // (its tip toward its tail)
      const h = u * len * tanL * (1 - 0.35 * u) + 0.06 * thin;     // (its lift off the body)
      const thick = (0.16 * (1 - u) + 0.04) * thin;
      const rowT = [], rowB = [];
      for (const v of [-1, 0, 1]) {
        const a = th + v * halfAng * w, cu = Math.cos(a), sb = Math.sin(a);
        const crease = (1 - v * v) * 0.09 * (1 - u * 0.7) * thin;
        const rTop = r + h + crease + 0.02 * thin, rBot = r + h - thick + 0.02 * thin;
        const toneU = clamp(tone + 0.42 * u - 0.12 * (1 - u) + (v === 0 ? -0.06 : 0.02), 0, 1);
        let col = leafTone(toneU);
        if (glowTip > 0 && u > 0.45) { const g = smooth(0.45, 1, u); col = [mixn(col[0], 1.0, g * 0.9), mixn(col[1], 0.78, g * 0.85), mixn(col[2], 0.28, g * 0.8)]; }
        rowT.push(add(xr, 0, cu * rTop + lift, sb * rTop, 0.15, cu, sb, col, [kind, u, v, seed + (glowTip > 0 ? 10 : 0)]));
        const cb = leafTone(clamp(toneU - 0.18, 0, 1));
        rowB.push(add(xr, 0, cu * rBot + lift, sb * rBot, -0.2, -cu, -sb, cb, [kind, u, v, seed]));
      }
      top.push(rowT); bot.push(rowB);
    }
    for (let s = 0; s < ST - 1; s++) for (let k = 0; k < 2; k++) {
      const a = top[s][k], b = top[s][k + 1], c = top[s + 1][k], d = top[s + 1][k + 1];
      idx.push(a, c, b, b, c, d);                                // (its top: out)
      const e = bot[s][k], f = bot[s][k + 1], g = bot[s + 1][k], h = bot[s + 1][k + 1];
      idx.push(e, f, g, f, h, g);                                // (its underside: in, toward the body)
    }
    for (let s = 0; s < ST - 1; s++) {                           // its edges, left and right
      idx.push(top[s][0], bot[s][0], top[s + 1][0], bot[s][0], bot[s + 1][0], top[s + 1][0]);
      idx.push(top[s][2], top[s + 1][2], bot[s][2], bot[s][2], top[s + 1][2], bot[s + 1][2]);
    }
    idx.push(top[0][0], top[0][1], bot[0][0], bot[0][0], top[0][1], bot[0][1], top[0][1], top[0][2], bot[0][1], bot[0][1], top[0][2], bot[0][2]);
    return base;
  }
  function leafTone(v) {
    v = clamp(v, 0, 1) * (LEAF.length - 1); const i = Math.min(LEAF.length - 2, Math.floor(v)), t = v - i;
    return [mixn(LEAF[i][0], LEAF[i + 1][0], t), mixn(LEAF[i][1], LEAF[i + 1][1], t), mixn(LEAF[i][2], LEAF[i + 1][2], t)];
  }
  // ---- its back and sides: rows of plates, each row's five set between the last row's
  const plateEnd = L - 6.6;
  let row = 0, x = 3.2;
  const placed = [];
  while (x < plateEnd) {
    const r = bodyRadius(x, L, LN0, R), k = Math.pow(r / R, 0.8);
    const offs = row % 2 ? [-81, -27, 27, 81] : [-108, -54, 0, 54, 108];
    for (const deg of offs) {
      const th = (deg + (rnd() - 0.5) * 10) * Math.PI / 180;
      const big = rnd() < 0.18 ? 1.22 : 1, len = 2.45 * k * (0.8 + 0.36 * rnd()) * big, wid = 1.5 * k * (0.82 + 0.3 * rnd()) * big;
      plate(x + len * 0.55, th, len, wid, K.PLATE, 9 + 10 * rnd(), 0.3 + 0.28 * rnd() + (Math.abs(deg) > 70 ? -0.06 : 0.04));
      placed.push([x, th]);
    }
    x += 1.05 * Math.pow(r / R, 0.7) * (0.92 + 0.16 * rnd());
    row++;
  }
  // ---- on to its tail's tip: rows of plates as those above, smaller and thinner as its tail narrows (as first made the
  // last 2.8 m were bare). Their own dice, so every plate, flower and vine from 3.2 m on lies as it did
  const dt = mulberry32(seed * 977 + 3);
  for (let tx = 3.2, tr = 1; ; tr++) {
    tx -= 1.05 * Math.pow(bodyRadius(tx, L, LN0, R) / R, 0.7) * (0.92 + 0.16 * dt());
    if (tx < 0.3) break;
    const r = bodyRadius(tx, L, LN0, R), k = Math.pow(r / R, 0.8), thin = clamp(k / 0.37, 0.55, 1);
    const offs = tr % 2 ? [-81, -27, 27, 81] : [-108, -54, 0, 54, 108];
    for (const deg of offs) {
      const th = (deg + (dt() - 0.5) * 10) * Math.PI / 180;
      const len = 2.45 * k * (0.85 + 0.3 * dt()), wid = 1.5 * k * (0.85 + 0.26 * dt());
      plate(tx + len * 0.55, th, len, wid, K.PLATE, 9 + 8 * dt(), 0.32 + 0.26 * dt() + (Math.abs(deg) > 70 ? -0.06 : 0.04), 0, { thin, dice: dt });
    }
  }
  // ---- its tail's end: a tuft of long leaves swept back off its tip, as her sheet's tail (หาง (Tail)): the longest on its
  // back, rising off it and curling up toward its tip, the others round it shorter, lying over one another; their tips
  // burning (เปลวพลัง). (As first made: a flat fan of five, gold from their middles, off a bare stub.) Laid in the frame
  // 0.6 m from its tip (aX 0.6): each springs from its skin `x0` m from its tip, `th` degrees round from its back (toward
  // +B), and is swept back past its tip, rising `rise` degrees off its line and `curl` more by its own tip, turned `twist`
  // degrees about its length; `tone` its green (the game's leaf tones, as the plates'). The first three burn (TUFT_FLAMES)
  for (let i = 0; i < 5; i++) rnd();                      // (the five throws its first fan took: its flowers and vines lie where they did)
  const TUFT = [
    //  th,   x0,  len,  wid, rise, curl, twist, tone
    [   0, 0.95,  3.7, 1.36,   20,   30,     0, 0.50],
    [ -34, 0.75,  3.1, 1.16,   14,   22,    -8, 0.46],
    [  34, 0.75,  3.1, 1.16,   14,   22,     8, 0.46],
    [ -78, 0.55,  2.4, 0.94,    8,   15,   -12, 0.42],
    [  78, 0.55,  2.4, 0.94,    8,   15,    12, 0.42],
    [-132, 0.40,  1.7, 0.74,    4,    9,   -14, 0.38],
    [ 132, 0.40,  1.7, 0.74,    4,    9,    14, 0.38],
  ];
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const tuftTips = [], td = mulberry32(seed * 613 + 11);
  for (const [thDeg, x0, len, wid, rise, curl, twist, tone] of TUFT) {
    const th = thDeg * Math.PI / 180, ST = 9, top = [], bot = [], bseed = td();
    const n = [0, Math.cos(th), Math.sin(th)], e = [0, -Math.sin(th), Math.cos(th)];     // (out from the tail there; round it)
    const dirAt = (u) => { const el = (rise + curl * u * u) * Math.PI / 180; return [-Math.cos(el), n[1] * Math.sin(el), n[2] * Math.sin(el)]; };
    const r0 = bodyRadius(x0, L, LN0, R) + 0.04, ds = len / (ST - 1);
    let at = [x0 - 0.6, n[1] * r0, n[2] * r0];                                        // (its root, in the frame 0.6 m from the tip)
    for (let s = 0; s < ST; s++) {
      const u = s / (ST - 1), d = dirAt(u);
      const tw = twist * u * Math.PI / 180, de = cross3(d, e);                         // (across it: round the tail, turned about its length)
      const ac = [e[0] * Math.cos(tw) + de[0] * Math.sin(tw), e[1] * Math.cos(tw) + de[1] * Math.sin(tw), e[2] * Math.cos(tw) + de[2] * Math.sin(tw)];
      const nn = cross3(d, ac);                                                        // (its top's face, out: d and ac are square and whole)
      const w = Math.pow(Math.sin(Math.PI * (0.08 + 0.92 * u)), 0.6) * (1 - 0.15 * u) * (u > 0.99 ? 0.04 : 1) * wid / 2;
      const crease = 0.09 * (1 - 0.6 * u) * wid, thick = 0.09 * (1 - u) + 0.03;
      const gl = smooth(0.6, 1, u), rt = [], rb = [];
      for (const v of [-1, 0, 1]) {
        const c = (1 - v * v) * crease, q = [at[0] + ac[0] * v * w, at[1] + ac[1] * v * w, at[2] + ac[2] * v * w];
        let col = leafTone(clamp(tone + 0.34 * u + (v === 0 ? -0.07 : 0.02), 0, 1));
        col = [mixn(col[0], 1.0, gl * 0.85), mixn(col[1], 0.78, gl * 0.8), mixn(col[2], 0.3, gl * 0.8)];     // (gold toward its tip)
        rt.push(add(0.6, q[0] + nn[0] * c, q[1] + nn[1] * c, q[2] + nn[2] * c, nn[0], nn[1], nn[2], col, [K.FIN, u, v, bseed]));
        rb.push(add(0.6, q[0] - nn[0] * thick, q[1] - nn[1] * thick, q[2] - nn[2] * thick, -nn[0], -nn[1], -nn[2], leafTone(clamp(tone - 0.14 + 0.2 * u, 0, 1)), [K.FIN, u, v, bseed]));
      }
      top.push(rt); bot.push(rb);
      if (s === ST - 1 && tuftTips.length < TUFT_FLAMES) tuftTips.push({ at: at.slice(), dir: d });
      const dm = dirAt(u + 0.5 / (ST - 1));                                            // (on along it to the next)
      at = [at[0] + dm[0] * ds, at[1] + dm[1] * ds, at[2] + dm[2] * ds];
    }
    for (let s = 0; s < ST - 1; s++) {
      for (let k = 0; k < 2; k++) {
        const a = top[s][k], b = top[s][k + 1], c = top[s + 1][k], d = top[s + 1][k + 1];
        idx.push(a, c, b, b, c, d);                                                    // (its top: out)
        const f = bot[s][k], g = bot[s][k + 1], h = bot[s + 1][k], m = bot[s + 1][k + 1];
        idx.push(f, g, h, g, m, h);                                                    // (its underside)
      }
      idx.push(top[s][0], bot[s][0], top[s + 1][0], bot[s][0], bot[s + 1][0], top[s + 1][0]);   // (its edges)
      idx.push(top[s][2], top[s + 1][2], bot[s][2], bot[s][2], top[s + 1][2], bot[s + 1][2]);
    }
  }
  // ---- white flowers among the plates on its back (five petals, a golden heart)
  const flowerN = Math.round(L * 0.62);
  for (let i = 0; i < flowerN; i++) {
    const fx = 4 + rnd() * (L - 14), th = (rnd() - 0.5) * 2.1, r = bodyRadius(fx, L, LN0, R);
    if (r < 0.7) continue;
    const size = (0.42 + 0.3 * rnd()) * Math.pow(r / R, 0.6), lift = bodyLift(fx, L) , seed = rnd();
    const cu = Math.cos(th), sb = Math.sin(th), h = r + 0.62 + 0.12 * rnd();          // (on the plates, not under them)
    const n = [0, cu, sb], e1 = [1, 0, 0], e2 = [0, -sb, cu];              // (its face out from the body; across it along and round)
    const at = (a, d, up) => [d * Math.cos(a) * e1[0] + d * Math.sin(a) * e2[0] + n[0] * up, d * Math.cos(a) * e1[1] + d * Math.sin(a) * e2[1] + n[1] * (h + up) + lift, d * Math.cos(a) * e1[2] + d * Math.sin(a) * e2[2] + n[2] * (h + up)];
    const spin = rnd() * TAU;
    for (let k = 0; k < 5; k++) {
      const a = spin + k * TAU / 5, w = 0.55;
      const p0 = at(a, size * 0.12, 0.05), p1 = at(a - w * 0.5, size * 0.55, 0.12), p2 = at(a, size, 0.06), p3 = at(a + w * 0.5, size * 0.55, 0.12);
      const v0 = add(fx, p0[0], p0[1], p0[2], 0, cu, sb, COL.petalBase, [K.PETAL, 0, 0, seed]);
      const v1 = add(fx, p1[0], p1[1], p1[2], 0, cu, sb, COL.petal, [K.PETAL, 0.6, -1, seed]);
      const v2 = add(fx, p2[0], p2[1], p2[2], 0, cu, sb, COL.petalTip, [K.PETAL, 1, 0, seed]);
      const v3 = add(fx, p3[0], p3[1], p3[2], 0, cu, sb, COL.petal, [K.PETAL, 0.6, 1, seed]);
      idx.push(v0, v2, v1, v0, v3, v2);
    }
    const c0 = at(0, 0, 0.16), centre = add(fx, c0[0], c0[1], c0[2], 0, cu, sb, COL.heart, [K.HEART, 0, 0, seed]);
    const ring = [];
    for (let k = 0; k < 6; k++) { const p = at(k * TAU / 6, size * 0.2, 0.09); ring.push(add(fx, p[0], p[1], p[2], 0, cu, sb, COL.heart2, [K.HEART, 1, 0, seed])); }
    for (let k = 0; k < 6; k++) idx.push(centre, ring[(k + 1) % 6], ring[k]);
  }
  // ---- vines hanging where its coils pass over air (decided again each frame: where its outside faces down)
  const vineN = 46;
  for (let i = 0; i < vineN; i++) {
    const vx = 6 + rnd() * (LS - 10), th = (rnd() - 0.5) * 0.9;             // (on its outside: where that faces down, it hangs)
    const r = bodyRadius(vx, L, LN0, R), len = 2.2 + 6 * rnd() * rnd(), seed = rnd();
    const cu = Math.cos(th), sb = Math.sin(th), base = [0, cu * (r + 0.05), sb * (r + 0.05)];
    const STV = Math.max(4, Math.round(len / 0.45)), ring = [];
    for (let s = 0; s <= STV; s++) {
      const hgt = len * s / STV, rad = 0.13 * (1 - 0.45 * s / STV), row = [];
      for (let k = 0; k < 3; k++) {
        const a = k * TAU / 3 + seed * 6;
        row.push(add(vx, base[0], base[1], base[2], Math.cos(a), 0, Math.sin(a), COL.vine, [K.VINE, s / STV, k, seed], [hgt, Math.cos(a) * rad, Math.sin(a) * rad, 0]));
      }
      ring.push(row);
      if (s > 0 && s < STV) {                                        // a leaf at every knot, turning round it
        const a = seed * 9 + s * 2.4, lw = 0.55 * (1 - 0.3 * s / STV), dx = Math.cos(a), dz = Math.sin(a);
        const q0 = add(vx, base[0], base[1], base[2], dx, 0.3, dz, COL.vineLeaf, [K.VLEAF, 0, 0, seed], [hgt, 0, 0, 0]);
        const q1 = add(vx, base[0], base[1], base[2], dx, 0.3, dz, COL.vineLeaf, [K.VLEAF, 0.5, -1, seed], [hgt + 0.08, dx * lw * 0.55 - dz * lw * 0.28, dz * lw * 0.55 + dx * lw * 0.28, 0]);
        const q2 = add(vx, base[0], base[1], base[2], dx, 0.3, dz, COL.vineLeaf, [K.VLEAF, 1, 0, seed], [hgt + 0.26, dx * lw, dz * lw, 0]);
        const q3 = add(vx, base[0], base[1], base[2], dx, 0.3, dz, COL.vineLeaf, [K.VLEAF, 0.5, 1, seed], [hgt + 0.08, dx * lw * 0.55 + dz * lw * 0.28, dz * lw * 0.55 - dx * lw * 0.28, 0]);
        idx.push(q0, q1, q2, q0, q2, q3, q0, q2, q1, q0, q3, q2);   // (seen from above and from below: she is under it)
      }
    }
    for (let s = 0; s < STV; s++) for (let k = 0; k < 3; k++) {
      const a = ring[s][k], b = ring[s][(k + 1) % 3], c = ring[s + 1][k], d = ring[s + 1][(k + 1) % 3];
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aX', new THREE.Float32BufferAttribute(X, 1));
  g.setAttribute('aR', new THREE.Float32BufferAttribute(RR, 1));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(PART, 4));
  g.setAttribute('aHang', new THREE.Float32BufferAttribute(HANG, 4));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  return { geometry: g, flowers: flowerN, tuftTips };
}

// --------------------------------------------------------------------------- the shaders: body, head
const LIGHT = /* glsl */`
uniform vec3 uSun;
vec3 litBy(vec3 n, vec3 alb, float inside) {
  float lam = dot(n, uSun) * 0.5 + 0.5, sky = n.y * 0.5 + 0.5;
  float lit = smoothstep(0.40, 0.62, lam);
  vec3 shade = mix(vec3(0.50, 0.56, 0.66), vec3(1.10, 1.06, 0.98), lit) * (0.86 + 0.18 * sky);
  shade = mix(shade, vec3(0.75), inside * 0.65);
  return alb * shade;
}`;
const FRAMES = /* glsl */`
uniform sampler2D uFrames;           // FW x 3: its middle line's points (+ how much it lies on the rock), along, out
uniform float uLtot, uLS, uNeckL, uNeckRest, uSlide, uLbody, uHeadL, uFront, uGrow;
vec3 fC, fT, fU, fB; float fTouch;
void frameAt(float arc) {
  float f = clamp(arc / uLtot, 0.0, 1.0) * float(${FW - 1});
  int i0 = int(floor(f)); int i1 = min(i0 + 1, ${FW - 1}); float t = f - float(i0);
  vec4 c0 = texelFetch(uFrames, ivec2(i0, 0), 0), c1 = texelFetch(uFrames, ivec2(i1, 0), 0);
  fC = mix(c0.xyz, c1.xyz, t); fTouch = mix(c0.w, c1.w, t);
  fT = normalize(mix(texelFetch(uFrames, ivec2(i0, 1), 0).xyz, texelFetch(uFrames, ivec2(i1, 1), 0).xyz, t));
  fU = mix(texelFetch(uFrames, ivec2(i0, 2), 0).xyz, texelFetch(uFrames, ivec2(i1, 2), 0).xyz, t);
  fU = normalize(fU - fT * dot(fU, fT));
  fB = cross(fT, fU);
}
// how far along its path a point x metres from its tail is drawn: its coils slid (the slither). Past the rock: its head
// kept to the last uHeadL metres of the path as it is (it is rigid: the coil keeps them straight), its neck alone
// stretched or drawn in to fill the rest
float pathArc(float x) {
  float a = x + uSlide;
  if (a < uLS) return a;
  float n = a - uLS, part = uNeckRest - uHeadL;
  return n < part ? uLS + n * (uNeckL - uHeadL) / part : uLS + uNeckL - (uNeckRest - n);
}`;

const BODY_VS = /* glsl */`
${FRAMES}
uniform float uTime, uWind, uT, uAsleep, uClock, uHood, uFogD, uGap;
uniform float uPeel0, uPeel1, uShiver, uPulse;
uniform float uAlive, uBreath, uBreathT, uFlick;           // (alive: 0 asleep .. 1 awake; its breath: 0 out .. 1 in; s into its take; its tail's flick)
uniform vec2 uBurst;                 // (its second form, serpent-rebirth.js: x m from where it bursts, y where (m from its tail): gone inside that; x <= 0: whole)
attribute float aX, aR;
attribute vec4 aPart, aHang;
attribute vec3 color;
varying vec3 vN, vCol; varying vec4 vPart; varying float vK, vHaze, vX, vGlow;
// its coils creeping along the rock (LIFE): m along its path at arc
float creepAt(float arc) {
  return uAlive * ${LIFE.creep.toFixed(3)} * sin(6.2832 * uClock / ${LIFE.period.toFixed(2)} - arc * ${(6.2832 / LIFE.wave).toFixed(4)})
    * smoothstep(0.0, 3.0, arc) * (1.0 - smoothstep(uLS - ${LIFE.still.toFixed(1)}, uLS - 2.0, arc));
}
void main() {
  float kind = aPart.x;
  // ---- its neck pouring down out of the rock (waking): beyond the pour's front not there yet (drawn into the front),
  // grown to its whole girth over the uGrow metres behind it, every part where it lies (nothing slides along its neck)
  float grow = aX > uLS ? clamp((uFront - aX) / uGrow, 0.0, 1.0) : 1.0;
  float arc = pathArc(aX > uLS ? min(aX, uFront) : aX);
  if (arc < uLS) arc += creepAt(arc);                       // (awake: its coils creep along the rock in slow waves)
  frameAt(arc);
  vec3 off = position;                                      // (along, out, across: in the frame there)
  float rock = 1.0 - step(uLS, arc);
  // ---- awake there? on the rock, the swelling from the low arch back to its tail (each plate in its own time)
  float jit = fract(aPart.w * 7.13) - 0.5;
  float tw = mix(uPeel0, uPeel1 - 0.9, 1.0 - clamp(arc / uLS, 0.0, 1.0)) + jit * 0.3;
  float k = uAsleep > 0.5 ? 0.0 : (rock > 0.5 ? smoothstep(tw, tw + 0.85, uT) : 1.0);
  // ---- its coils squeezing round the rock (a slow wave along them, once a breath, toward its neck as it breathes in),
  // its hood spread
  float sq = rock * 0.12 * pow(max(0.0, sin(6.2832 * uBreathT / ${BREATH.loop.toFixed(2)} - arc * 0.11 + 2.0)), 2.0);
  // (a roar, a charge, a breath: a squeeze sent back along its coils from where its neck leaves the rock, its weight)
  float pc = uLS - uPulse * 24.0;
  sq += rock * 0.34 * exp(-pow((arc - pc) / 3.2, 2.0)) * exp(-uPulse * 0.32) * step(uPulse, 6.0);
  float fromSnout = uLbody - aX;
  float hb = exp(-pow((fromSnout - 8.4) / 1.9, 2.0)) * clamp(uHood - 0.3, 0.0, 1.2);
  off.z *= 1.0 + 0.55 * hb; off.y *= 1.0 - 0.12 * hb;
  // ---- its breath: its chest swells, wider than deeper (LIFE.chest: its neck from behind its head back along its coils)
  float chest = smoothstep(${LIFE.chest[0].toFixed(1)}, ${LIFE.chest[1].toFixed(1)}, fromSnout) * (1.0 - smoothstep(${LIFE.chest[2].toFixed(1)}, ${LIFE.chest[3].toFixed(1)}, fromSnout));
  float br = uBreath * chest;
  off.z *= 1.0 + ${LIFE.wide.toFixed(3)} * br; off.y *= 1.0 + ${LIFE.deep.toFixed(3)} * br;
  if (kind > 0.5 && kind < 1.5) {                          // (a plate: its tip lifted out as the hood spreads, as it breathes in, and stirring)
    vec2 rad = normalize(off.yz + vec2(1e-4, 0.0));
    off.yz += rad * aPart.y * (hb * 1.3 + ${LIFE.plate.toFixed(3)} * br + 0.045 * sin(uTime * (2.2 + fract(aPart.w * 3.1) * 1.6) + aPart.w * 6.28 + aX * 0.4)
      + uShiver * 0.085 * sin(uTime * (27.0 + fract(aPart.w * 5.7) * 9.0) + aPart.w * 40.0 + aX * 1.7));      // (straining: its scales rattle)
  }
  off.yz *= 1.0 + 0.5 * sq;
  off *= grow;                                              // (pouring out: drawn into its middle line ahead of the front)
  vec3 p = fC - fU * sq + fT * off.x + fU * off.y + fB * off.z;
  vec3 n = normalize(fT * normal.x + fU * normal.y + fB * normal.z);
  // ---- its tail's end off the arch, hanging, curling and swaying (a wave out along it), flicking now and then; where it
  // is slung from one arch to the next, swaying with its weight (LIFE)
  if (rock > 0.5) {
    float tk = uAlive * pow(1.0 - clamp(aX / ${LIFE.tail.toFixed(1)}, 0.0, 1.0), 2.0);
    float ph = uClock * 0.85 - (${LIFE.tail.toFixed(1)} - aX) * 0.55;
    float swing = (sin(ph) + 0.35 * sin(ph * 2.3 + 1.7)) * ${LIFE.swing.toFixed(2)} * tk + uFlick * 1.4 * tk * tk;
    p += fU * (${LIFE.hang.toFixed(2)} * tk * (0.75 + 0.25 * sin(uClock * 0.4))) + fB * swing;
    float sl = uAlive * (1.0 - smoothstep(0.0, 0.6, fTouch)) * (1.0 - smoothstep(uLS - 7.0, uLS - 1.5, arc));      // (none where its neck leaves the rock)
    p += fB * (${LIFE.sling.toFixed(2)} * sl * sin(uClock * 0.52 + arc * 0.04));
  }
  // ---- a vine: hangs straight down from where it is tied, swaying; drawn up where its outside does not face down
  if (kind > 3.5 && kind < 5.5) {
    float h = aHang.x, down = max(smoothstep(0.25, 0.6, -fU.y), smoothstep(0.5, 0.2, fTouch));
    h *= down * k;
    float sw = pow(h, 1.15);
    p += vec3(aHang.y, 0.0, aHang.z) * (0.3 + 0.7 * step(0.5, down)) + vec3(0.0, -h, 0.0)
       + vec3(sin(uTime * 0.9 + aPart.w * 6.3 + h * 0.35), 0.0, cos(uTime * 0.7 + aPart.w * 4.1 + h * 0.3)) * (0.06 + 0.04 * uWind + 0.05 * uShiver) * sw;
    n = normalize(vec3(normal.x, 0.25, normal.z));
  }
  // ---- asleep or not yet woken there: moss pressed flat on the rock in a band; slung between arches: not there yet
  if (k < 1.0) {
    if (rock > 0.5 && fTouch > 0.5) {
      float inn = uGap + aR - 0.3;
      vec3 o = kind > 5.5 ? off * 0.18 : off;               // (its tail's long leaves folded close: pressed flat they stood out past the rock)
      vec3 m = fC - fU * inn + fT * o.x + fB * o.z * 1.12 + fU * (o.y + aR) * 0.07;
      float pop = 4.0 * k * (1.0 - k) * 1.5;
      p = mix(m, p, k) + fU * pop;
      n = normalize(mix(fU, n, k));
      if (kind > 1.5 && kind < 3.5) p = mix(m, p, k * k);
    } else {
      p = fC + (p - fC) * k + fU * 1.2 * (1.0 - k);
    }
  }
  // ---- bursting into leaves (its second form): gone into its middle line where the burst has reached, as its leaves fly
  // off it there (serpent-rebirth.js)
  if (uBurst.x > 0.0) p = mix(fC, p, smoothstep(uBurst.x - 1.6, uBurst.x, abs(aX - uBurst.y)));
  vN = n; vCol = color; vPart = aPart; vK = k; vX = aX;
  vGlow = kind > 5.5 ? smoothstep(0.6, 1.0, aPart.y) : (aPart.w > 9.0 ? smoothstep(0.45, 1.0, aPart.y) : 0.0);   // (its tail's leaves' tips)
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vHaze = clamp(1.0 - exp(-length(mv.xyz) * uFogD), 0.0, 0.88);
  gl_Position = projectionMatrix * mv;
}`;
const BODY_FS = /* glsl */`
${LIGHT}
uniform vec3 uHaze, uMoss;
uniform float uTime, uFlame;
uniform vec3 uCrack, uCrackC;        // (its second form coming: how much light breaks out of it, from where (m from its tail), how far; its colour)
varying vec3 vN, vCol; varying vec4 vPart; varying float vK, vHaze, vX, vGlow;
float hash(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  float kind = vPart.x; vec3 alb = vCol;
  if (kind < 0.5) {
    // the tube: its belly's plates across it (each overlapping the one behind), the green above mottled
    float belly = vPart.y, ph = fract(vX / 0.78);
    float groove = smoothstep(0.08, 0.0, ph) * belly, edge = smoothstep(0.32, 0.05, ph) * belly;
    alb = mix(alb, vec3(0.76, 0.66, 0.48), groove * 0.85);
    alb = mix(alb, vec3(0.98, 0.95, 0.86), edge * 0.25);
    alb *= 0.92 + 0.1 * sin(vX * 1.7 + vPart.z * 19.0) * (1.0 - belly);
  } else if (kind < 1.5 || kind > 5.5) {
    // a leaf plate: darker down its crease, its edges lighter
    float u = vPart.y, v = vPart.z;
    alb *= 1.0 - 0.16 * exp(-v * v / 0.02) * (1.0 - u * 0.5);
    alb = mix(alb, alb * 1.18 + vec3(0.03, 0.04, 0.0), smoothstep(0.75, 1.0, abs(v)) * 0.6);
  }
  vec3 col = litBy(n, alb, 0.0);
  // asleep: moss
  float mn = 0.82 + 0.12 * sin(vX * 5.1 + vPart.z * 23.0) * sin(vX * 2.3 - vPart.z * 11.0) + 0.14 * hash(floor(vX * 7.0) + floor(vPart.z * 29.0) * 13.0);
  col = mix(litBy(n, uMoss * mn, 0.0), col, smoothstep(0.0, 0.9, vK));
  // its flames' leaves: their tips glowing
  float fl = vGlow * uFlame * (0.85 + 0.15 * sin(uTime * 9.0 + vPart.w * 30.0 + vPart.y * 6.0));
  col += vec3(1.0, 0.62, 0.2) * fl * 0.9 * vK;
  if (uCrack.x > 0.0) {
    // ---- its second form coming (serpent-rebirth.js): light breaking out of it along seams, spreading out along it from
    // where its heart is (uCrack: how much; m from its tail; how far it has spread), pulsing out along it
    float d = abs(vX - uCrack.y), m = uCrack.x * (1.0 - smoothstep(uCrack.z - 9.0, uCrack.z, d));
    float seam;
    if (kind < 0.5) {                                       // (the tube: a net of seams, as between scales)
      float q = vX * 0.42, r = vPart.z * 3.0;
      float a = abs(fract(q + r + 0.3 * sin(vX * 1.3 + vPart.z * 9.0)) - 0.5), b = abs(fract(q - r + 0.3 * sin(vX * 0.9 - vPart.z * 7.0)) - 0.5);
      float w = 0.04 + 0.05 * m;
      seam = max(1.0 - smoothstep(0.0, w + fwidth(a), a), 1.0 - smoothstep(0.0, w + fwidth(b), b));
    } else seam = smoothstep(0.62, 0.98, abs(vPart.z)) * 0.9 + 0.2;          // (a plate: its edges)
    float pulse = 0.68 + 0.32 * sin(uTime * 13.0 - d * 0.5);
    col += uCrackC * m * (seam * pulse * 1.7 + 0.16);
  }
  gl_FragColor = vec4(mix(col, uHaze, vHaze * (uCrack.x > 0.0 ? 0.7 : 1.0)), 1.0);
}`;
const HEAD_VS = /* glsl */`
attribute float aJaw; attribute float aKind;
attribute vec4 aTip;                  // (its normals again, all four numbers: at a tooth's tip the fourth is its length)
uniform float uJaw, uFogD, uToothMax, uFrontZ, uGrow, uTime, uTongue; uniform vec3 uHinge;
uniform float uGone; uniform vec3 uThroat;            // (its second form: its head gone into its throat as it bursts, 0..1)
varying vec2 vUv; varying vec3 vN, vL, vRest, vCam; varying float vKind, vHaze;
float headLag(vec3 p) {
  return min(max(length(vec2(p.x, p.y - ${HEAD_LAG.y.toFixed(3)})) - ${HEAD_LAG.core.toFixed(3)}, 0.0) * ${HEAD_LAG.k.toFixed(3)}, ${HEAD_LAG.most.toFixed(3)});
}
void main() {
  vec3 p = position, nn = normal.xyz;
  // a tooth's tip is drawn back into its gum while its mouth is shut, and out as its jaws part
  p -= aTip.xyz * (aTip.w * uToothMax * (1.0 - smoothstep(0.03, 0.24, uJaw)));
  // its tongue (TONGUE): flicked out past its snout (uTongue: 0 in .. 1 out), its root kept in its mouth, drawn out from
  // there, its fork quivering up and down out past its snout and spread a little
  if (aKind > 2.5) {
    p.z += uTongue * ${TONGUE.reach.toFixed(2)} * smoothstep(-3.0, -1.0, p.z);
    float out_ = smoothstep(0.15, 1.6, p.z) * uTongue;
    p.y += out_ * (-0.14 + 0.13 * sin(uTime * 41.0 + p.z * 2.4));
    p.x *= 1.0 + 0.7 * out_;
  }
  vRest = p;
  float c = cos(uJaw), s = sin(uJaw);
  vec3 q = p - uHinge;
  vec3 pr = vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c) + uHinge;
  vec3 nr = vec3(nn.x, nn.y * c - nn.z * s, nn.y * s + nn.z * c);
  p = mix(p, pr, aJaw); nn = normalize(mix(nn, nr, aJaw));
  vUv = uv; vL = p; vKind = aKind;
  // growing out of the end of its neck as the pour comes (its neck's own rule): beyond the front drawn into its middle
  // line there (its snout at z 0, the back of its skull at -6.2), grown to its whole size over the uGrow metres behind it;
  // what stands out from its skull (its horns, the big leaves behind it) unfolding out of it after, the further out the
  // later (HEAD_LAG), so nothing stands up out of its neck before its head is there
  float g = clamp((uFrontZ - p.z - headLag(p)) / uGrow, 0.0, 1.0);
  p = vec3(p.xy * g, min(p.z, uFrontZ));
  if (uGone > 0.0) p = mix(p, uThroat, uGone);
  vN = normalize(mat3(modelMatrix) * nn);
  vCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;     // (the camera in its head's own frame, as vRest is: its eyes)
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vHaze = clamp(1.0 - exp(-length(mv.xyz) * uFogD), 0.0, 0.88);
  gl_Position = projectionMatrix * mv;
}`;
// ITS EYE is drawn here, not painted (a painted one was soft and ragged from as near as she comes): the picture is only
// dark round its socket; on the eyeball, in the eyeball's own frame (the file's: its middle, along it toward its snout,
// up across it, out of it; its outline's upper and lower edges; how it domes), a burning amber eye filling it within a
// dark line: hot round a slit pupil, deeper toward its corners, a glint; shut, only its dark socket shows, and it opens
// from a line along its middle with uEyeOpen (its waking, a blink). What hangs over the eyeball (its brow) is told from
// it by how far out it is. Up close (the eye shot of its second form's scene) every edge of it is as sharp as near as
// the camera comes: no light of the folds of its head over it or out of its socket's paint (HEAD_FS' uCrackH).
const HEAD_FS = /* glsl */`
${LIGHT}
uniform sampler2D uMap; uniform vec3 uThroat, uHaze;
uniform vec3 uEyeAt[2], uEyeAlong[2], uEyeUp[2], uEyeOut[2], uEyeTop[2], uEyeBottom[2]; uniform vec4 uEyeDome[2]; uniform vec2 uEyeSize[2];
uniform float uEyeOpen, uEyeGlow, uFlame, uCore, uTime; uniform vec2 uGaze[2];
uniform float uCrackH; uniform vec3 uCrackC;          // (its second form coming: light breaking out of the folds of its head)
varying vec2 vUv; varying vec3 vN, vL, vRest, vCam; varying float vKind, vHaze;
// where the camera's ray through a point of its head (q, from its eye's middle) first meets the eyeball's dome, if near
// it (else the point itself): its eye is drawn as it lies on its dome, as a true dome is seen. Drawn where each point
// of its head is, it showed a straight step across it where one fold of her coarse eyeball (51 triangles for 1.36 m)
// lies behind another, seen from below: plain up close
vec3 onDome(vec3 q, int i) {
  vec3 o = vCam - uEyeAt[i], v = q - o;
  float t0 = length(v); vec3 d = v / max(t0, 1e-4);
  vec4 dm = uEyeDome[i];
  float oX = dot(o, uEyeAlong[i]), oY = dot(o, uEyeUp[i]), oD = dot(o, uEyeOut[i]);
  float dX = dot(d, uEyeAlong[i]), dY = dot(d, uEyeUp[i]), dD = dot(d, uEyeOut[i]);
  // (along the ray, how far its point is off the dome: a t^2 + b t + c; where it is 0 first, ahead of the camera)
  float a = -(dm.z * dX * dX + dm.w * dY * dY);
  float b = dD - dm.y * dX - 2.0 * (dm.z * oX * dX + dm.w * oY * dY);
  float c = oD - dm.x - dm.y * oX - dm.z * oX * oX - dm.w * oY * oY;
  float disc = b * b - 4.0 * a * c, t = t0;
  if (disc >= 0.0) {
    float h = -0.5 * (b + (b < 0.0 ? -1.0 : 1.0) * sqrt(disc));          // (the two roots without cancelling)
    float t1 = abs(a) > 1e-8 ? h / a : 1e9, t2 = abs(h) > 1e-8 ? c / h : 1e9;
    float tn = min(t1, t2), tf = max(t1, t2);
    t = tn > 0.0 ? tn : tf;                                            // (where the ray first meets it)
  }
  return t > t0 - 0.8 && t < t0 + 0.25 ? o + d * t : q;
}
// rgb: its colour there; a: how much of the eye is there; halo: its light on the dark round it
vec4 eyeAt(vec3 q, int i, float open, out float halo) {
  vec4 dm = uEyeDome[i];
  float X0 = dot(q, uEyeAlong[i]), Y0 = dot(q, uEyeUp[i]), D0 = dot(q, uEyeOut[i]);
  float ball = 1.0 - smoothstep(0.045, 0.075, abs(D0 - (dm.x + dm.y * X0 + dm.z * X0 * X0 + dm.w * Y0 * Y0)));   // (on the eyeball, not on what hangs over it)
  vec3 qd = onDome(q, i);
  float X = dot(qd, uEyeAlong[i]), Y = dot(qd, uEyeUp[i]), A = uEyeSize[i].x, tall = uEyeSize[i].y;
  float s = clamp(X / A, -1.0, 1.0), rt = sqrt(max(0.0, 1.0 - s * s));
  float hi = rt * (uEyeTop[i].x + uEyeTop[i].y * s + uEyeTop[i].z * s * s), lo = -rt * (uEyeBottom[i].x + uEyeBottom[i].y * s + uEyeBottom[i].z * s * s);
  float mid = 0.5 * (hi + lo), hh = max(0.0, 0.5 * (hi - lo) - 0.035) * open;                     // (0.035 m in from its lids: the dark line round it)
  float y = Y - mid, aa = max(fwidth(Y), 1e-4) * 1.1;
  // (as much of a pixel as it covers where it is thinner than one, toward its corners: drawn at half a pixel's strength
  // however thin, its tips ran on past where it is seen as a dotted hairline, sharp-edged up close)
  float in_ = (1.0 - smoothstep(-aa, aa, abs(y) - hh)) * step(abs(X), A) * ball * clamp(hh / aa, 0.0, 1.0);
  float m = abs(y) / max(hh, 1e-3);
  // its pupil and the fire round it after her (GAZE: uGaze, of its half length along it and of its opening up it)
  float yp = y - uGaze[i].y * hh, mp = abs(yp) / max(hh, 1e-3), px = X - (0.10 + uGaze[i].x) * A;
  float r = sqrt(0.45 * mp * mp + (px * px) / (A * A * 0.62));
  vec3 c = mix(vec3(1.0, 0.95, 0.66), vec3(1.0, 0.80, 0.25), smoothstep(0.0, 0.30, r));
  c = mix(c, vec3(1.0, 0.56, 0.11), smoothstep(0.26, 0.66, r));
  c = mix(c, vec3(0.86, 0.29, 0.07), smoothstep(0.6, 1.0, r));
  c = mix(c, vec3(0.32, 0.10, 0.02), smoothstep(1.0 - 0.05 / max(hh, 0.05), 1.0, m));       // a dark amber line just inside its edge
  // its pupil: a slit, upright, pointed at both ends
  float ph = 0.86 * hh, pw = 0.19 * tall * sqrt(max(0.0, 1.0 - (yp * yp) / max(ph * ph, 1e-5)));
  float ax = max(fwidth(X), 1e-4) * 1.1;
  c = mix(c, vec3(0.13, 0.04, 0.01), (1.0 - smoothstep(pw - ax, pw + ax, abs(px))) * step(abs(yp), ph));
  // a glint, up and back from where its pupil rests (the light's: it stays as its pupil moves)
  vec2 g = vec2(X - 0.10 * A + 0.62 * tall, y - 0.36 * hh);
  c = mix(c, vec3(1.0, 0.99, 0.9), (1.0 - smoothstep(0.09 * tall, 0.17 * tall, length(g))) * 0.85 * smoothstep(0.5, 0.9, open));
  halo = exp(-max(0.0, abs(y) - hh) / tall * 3.2) * step(abs(X), A * 1.1) * step(abs(Y), tall * 1.6) * open * ball;
  return vec4(c, in_);
}
// round its eye: how far outside the eyeball's outline a point is (m, across its lids and round its corners), and how far
// off the eyeball's dome (its brow hangs further out than its lids; the far side of its head is far behind)
vec2 aroundEye(vec3 q, int i) {
  float X = dot(q, uEyeAlong[i]), Y = dot(q, uEyeUp[i]), D = dot(q, uEyeOut[i]), A = uEyeSize[i].x;
  vec4 dm = uEyeDome[i];
  float s = clamp(X / A, -1.0, 1.0), rt = sqrt(max(0.0, 1.0 - s * s));
  float hi = rt * (uEyeTop[i].x + uEyeTop[i].y * s + uEyeTop[i].z * s * s), lo = -rt * (uEyeBottom[i].x + uEyeBottom[i].y * s + uEyeBottom[i].z * s * s);
  float ex = max(abs(X) - A, 0.0), ey = max(max(Y - hi, lo - Y), 0.0);
  return vec2(length(vec2(ex, ey)), abs(D - (dm.x + dm.y * X + dm.z * X * X + dm.w * Y * Y)));
}
void main() {
  vec4 t = texture2D(uMap, vUv);
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  float inside = step(0.5, vKind), flesh = inside * (1.0 - step(1.5, vKind)) + step(2.5, vKind);   // (in its mouth: its flesh and tongue, its teeth)
  vec3 col = litBy(n, t.rgb, 0.0);
  // in its mouth: lit warm from within more than by the hall (her sheet's mouth glows), its teeth brighter still
  col = mix(col, t.rgb * (0.80 + 0.14 * n.y), inside * 0.62);
  float core = uCore * exp(-distance(vL, uThroat) * 0.42);
  col += vec3(1.0, 0.74, 0.32) * core * (flesh * 1.5 + (inside - flesh) * 0.8);
  col = mix(col, vec3(1.0, 0.93, 0.62), clamp(core * flesh * 0.55, 0.0, 0.8));               // (white hot in its throat as it gathers)
  // its eyes
  int ei = vRest.x > 0.0 ? 0 : 1;
  vec3 q = vRest - uEyeAt[ei];
  float eyeA = 0.0;
  if (inside < 0.5 && dot(q, q) < uEyeSize[ei].x * uEyeSize[ei].x * 1.7) {
    float halo;
    vec4 e = eyeAt(q, ei, clamp(uEyeOpen, 0.0, 1.0), halo);
    col += vec3(1.0, 0.42, 0.08) * halo * 0.22 * uEyeGlow;
    col = mix(col, e.rgb * (0.82 + 0.3 * uEyeGlow + 0.3 * uCrackH), e.a);      // (its second form coming: blazing)
    eyeA = e.a;
  }
  // its burning leaf tips (where the picture glows)
  float flick = 0.85 + 0.15 * sin(uTime * 9.0 + vL.x * 3.0 + vL.z * 2.0);
  float g = (1.0 - t.a) * uFlame * flick;
  col += t.rgb * g * 0.9 + vec3(1.0, 0.55, 0.15) * g * 0.25;
  if (uCrackH > 0.0) {
    // its second form coming (serpent-rebirth.js): light out of the dark folds of its head, pulsing. None out of its eye's
    // socket (dark in the picture, so it lit up in the paint's own ragged shape round its eye, and over its eye, its pupil
    // washed out: the user, of the eye shot close, "Texture ตาของบอส พอดูใกล้ๆ แบบนี้ไม่เนียนเลย"): its eye blazes on its
    // own instead (above), as sharp as it is drawn, in its dark socket
    float crev = 1.0 - smoothstep(0.05, 0.2, dot(t.rgb, vec3(0.3, 0.55, 0.15)));
    vec2 ae = aroundEye(q, ei);
    float sock = (1.0 - smoothstep(0.10, 0.24, ae.x)) * (1.0 - smoothstep(0.4, 0.7, ae.y));
    col += uCrackC * uCrackH * (crev * (1.0 - inside) * (1.0 - sock) * 1.5 * (0.68 + 0.32 * sin(uTime * 13.0 + vL.z * 1.4)) + 0.16 * (1.0 - eyeA));
  }
  gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
}`;
// its flames: camera-facing tongues of light at the tips of its big leaves, flickering
const FLAME_VS = /* glsl */`
attribute vec4 iAt;                 // where (in the world, written each frame); w: how big
attribute vec4 iDir;                // the way it licks (in the world); w: its own dice
uniform float uTime;
varying vec2 vQ; varying float vDice;
void main() {
  vec4 c = viewMatrix * vec4(iAt.xyz, 1.0);
  vec3 d = (viewMatrix * vec4(iDir.xyz, 0.0)).xyz;
  vec2 up = normalize(d.xy + vec2(0.0, 0.35));
  vec2 side = vec2(-up.y, up.x);
  float s = iAt.w * (0.9 + 0.12 * sin(uTime * 7.0 + iDir.w * 20.0));
  c.xy += (side * position.x * 0.55 + up * (position.y + 0.25) * 1.25) * s;
  vQ = position.xy; vDice = iDir.w;
  gl_Position = projectionMatrix * c;
}`;
const FLAME_FS = /* glsl */`
uniform float uTime, uFlame;
varying vec2 vQ; varying float vDice;
void main() {
  // a tongue: round at its root, licking up to a point, wavering
  float y = vQ.y * 0.5 + 0.5;
  float x = vQ.x + 0.18 * sin(uTime * 6.0 + y * 5.0 + vDice * 9.0) * y;
  float w = (1.0 - y) * (0.55 + 0.45 * sqrt(max(0.0, 1.0 - y))) * 0.55 + 0.02;
  float a = smoothstep(w, w * 0.35, abs(x)) * smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.6, y);
  float core = smoothstep(w * 0.55, 0.0, abs(x)) * (1.0 - y);
  vec3 col = mix(vec3(1.0, 0.45, 0.12), vec3(1.0, 0.86, 0.45), core);
  gl_FragColor = vec4(col * a * uFlame, 1.0);
}`;

// --------------------------------------------------------------------------- the serpent
export async function createSerpentModel({ form, fog = null, sun = new THREE.Vector3(0.3, 0.88, -0.37), seed = 7, base = './assets/models/' } = {}) {
  const dims = form.dims;
  // ---- her head
  const [meta, bin, map] = await Promise.all([
    fetch(base + 'leaf-serpent-head.json').then(r => r.json()),
    fetch(base + 'leaf-serpent-head.bin').then(r => r.arrayBuffer()),
    new THREE.TextureLoader().loadAsync(base + 'leaf-serpent-head.webp'),
  ]);
  map.colorSpace = THREE.NoColorSpace; map.anisotropy = 4;
  const n = meta.points, m = meta.triangles, o = meta.offsets;
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, o[0], n * 3), 3));
  const nrm = new THREE.BufferAttribute(new Int8Array(bin, o[1], n * 4), 4, true);
  hg.setAttribute('normal', nrm); hg.setAttribute('aTip', nrm);          // (the same numbers twice: a normal is read as three, a tooth's tip needs the fourth)
  hg.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bin, o[2], n * 2), 2, true));
  hg.setAttribute('aJaw', new THREE.BufferAttribute(new Uint8Array(bin, o[3], n), 1, true));
  hg.setAttribute('aKind', new THREE.BufferAttribute(new Uint8Array(bin, o[4], n), 1, false));
  hg.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, o[5], m * 3), 1));
  hg.computeBoundingSphere();
  const SUN = { value: sun.clone().normalize() };
  const haze = fog ? (fog.colour.isVector3 ? fog.colour.clone() : new THREE.Vector3(...fog.colour)) : new THREE.Vector3(0.6, 0.7, 0.75);
  const common = { uSun: SUN, uHaze: { value: haze }, uFogD: { value: fog ? fog.density : 0 }, uTime: natureUniforms.uTime, uWind: natureUniforms.uWind, uFlame: { value: 1 },
    uCrackC: { value: new THREE.Vector3(1.0, 0.78, 0.32) } };
  const V3 = k => ({ value: meta.eyes.map(e => new THREE.Vector3(...e[k])) });
  const headU = { ...common, uMap: { value: map }, uJaw: { value: 0 }, uHinge: { value: new THREE.Vector3(...meta.hinge) }, uToothMax: { value: meta.toothMax }, uFrontZ: { value: -1e4 }, uGrow: { value: POUR.grow },
    uEyeAt: V3('at'), uEyeAlong: V3('along'), uEyeUp: V3('up'), uEyeOut: V3('out'), uEyeTop: V3('top'), uEyeBottom: V3('bottom'),
    uEyeDome: { value: meta.eyes.map(e => new THREE.Vector4(...e.dome)) }, uEyeSize: { value: meta.eyes.map(e => new THREE.Vector2(e.half, e.tall)) },
    uEyeOpen: { value: 0 }, uEyeGlow: { value: 0 }, uCore: { value: 0 }, uThroat: { value: new THREE.Vector3(...meta.throat) },
    uTongue: { value: 0 }, uGaze: { value: [new THREE.Vector2(), new THREE.Vector2()] }, uGone: { value: 0 }, uCrackH: { value: 0 } };
  const head = new THREE.Mesh(hg, new THREE.ShaderMaterial({ uniforms: headU, vertexShader: HEAD_VS, fragmentShader: HEAD_FS }));
  head.matrixAutoUpdate = false; head.frustumCulled = false;
  // ---- its body
  const built = buildBody(dims, seed);
  const frames = new Float32Array(FW * 3 * 4);
  const tex = new THREE.DataTexture(frames, FW, 3, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const bodyU = { ...common, uFrames: { value: tex }, uLtot: { value: 1 }, uLS: { value: dims.LS }, uNeckL: { value: dims.LN0 }, uNeckRest: { value: dims.LN0 }, uHeadL: { value: meta.head },
    uSlide: { value: 0 }, uFront: { value: dims.LS }, uGrow: { value: POUR.grow }, uLbody: { value: dims.L0 }, uT: { value: 0 }, uAsleep: { value: 1 }, uClock: { value: 0 }, uHood: { value: 0.35 },
    uGap: { value: dims.GAP }, uPeel0: { value: COIL_WAKE.peel0 }, uPeel1: { value: COIL_WAKE.peel1 }, uMoss: { value: new THREE.Vector3(...COL.moss) },
    uShiver: { value: 0 }, uPulse: { value: 99 }, uAlive: { value: 0 }, uBreath: { value: 0 }, uBreathT: { value: 0 }, uFlick: { value: 0 },
    uBurst: { value: new THREE.Vector2(-1, 0) }, uCrack: { value: new THREE.Vector3(0, 0, 0) } };
  const body = new THREE.Mesh(built.geometry, new THREE.ShaderMaterial({ uniforms: bodyU, vertexShader: BODY_VS, fragmentShader: BODY_FS }));
  body.frustumCulled = false;
  // ---- its flames: the head's (from the file) and its tail's longest leaves'
  const FL = meta.flames.length + built.tuftTips.length;
  const fg = new THREE.InstancedBufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  fg.setIndex([0, 1, 2, 0, 2, 3]);
  const iAt = new THREE.InstancedBufferAttribute(new Float32Array(FL * 4), 4), iDir = new THREE.InstancedBufferAttribute(new Float32Array(FL * 4), 4);
  iAt.setUsage(THREE.DynamicDrawUsage); iDir.setUsage(THREE.DynamicDrawUsage);
  fg.setAttribute('iAt', iAt); fg.setAttribute('iDir', iDir); fg.instanceCount = FL;
  const flames = new THREE.Mesh(fg, new THREE.ShaderMaterial({ uniforms: { uTime: natureUniforms.uTime, uFlame: { value: 1 } }, vertexShader: FLAME_VS, fragmentShader: FLAME_FS,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  flames.frustumCulled = false; flames.renderOrder = 5;
  for (let i = 0; i < FL; i++) iDir.array[i * 4 + 3] = (i * 0.618) % 1;

  // ---- its breath: its rhythm, and the mist out of its nostrils (serpent-breath.js)
  const breath = createSerpentBreath({ fog });

  const object = new THREE.Group();
  object.add(body, head, flames, breath.object);
  // breathFrom: set by the page, () => s into her breath's take as it is heard now (serpent-sounds.js), or null
  const serpent = { object, form, body, head, flames, breath, breathFrom: null, onEvent: null, meta, triangles: built.geometry.index.count / 3 + m };
  form.onEvent = e => serpent.onEvent?.(e);
  serpent.setSun = v => { SUN.value.copy(v).normalize(); };

  // ---- its frames' picture, this frame: its path from its tail's end along the rock, then along its neck
  const R = form.frames.rock, NK = form.frames.neck;
  const lerpFrame = (F, f, out, c) => {
    const k = Math.min(F.n - 2, Math.max(0, Math.floor(f))), t = f - k, a = k * 3, b = a + 3;
    out[0] = F.C[a] + (F.C[b] - F.C[a]) * t; out[1] = F.C[a + 1] + (F.C[b + 1] - F.C[a + 1]) * t; out[2] = F.C[a + 2] + (F.C[b + 2] - F.C[a + 2]) * t;
    out[3] = F.T[a] + (F.T[b] - F.T[a]) * t; out[4] = F.T[a + 1] + (F.T[b + 1] - F.T[a + 1]) * t; out[5] = F.T[a + 2] + (F.T[b + 2] - F.T[a + 2]) * t;
    out[6] = F.U[a] + (F.U[b] - F.U[a]) * t; out[7] = F.U[a + 1] + (F.U[b + 1] - F.U[a + 1]) * t; out[8] = F.U[a + 2] + (F.U[b + 2] - F.U[a + 2]) * t;
    out[9] = c ? c[k] + (c[Math.min(F.n - 1, k + 1)] - c[k]) * t : 0;
    return out;
  };
  const tmp = new Float64Array(10);
  function writeFrames() {
    const LS = dims.LS, Ltot = LS + NK.L;
    for (let i = 0; i < FW; i++) {
      const arc = (i / (FW - 1)) * Ltot;
      if (arc < LS) lerpFrame(R, arc / LS * (R.n - 1), tmp, R.touch); else lerpFrame(NK, (arc - LS) / NK.L * (NK.n - 1), tmp, null);
      const a = i * 4, b = (FW + i) * 4, c = (2 * FW + i) * 4;
      frames[a] = tmp[0]; frames[a + 1] = tmp[1]; frames[a + 2] = tmp[2]; frames[a + 3] = tmp[9];
      frames[b] = tmp[3]; frames[b + 1] = tmp[4]; frames[b + 2] = tmp[5];
      frames[c] = tmp[6]; frames[c + 1] = tmp[7]; frames[c + 2] = tmp[8];
    }
    tex.needsUpdate = true;
    bodyU.uLtot.value = Ltot; bodyU.uNeckL.value = NK.L;
  }
  // a point and frame on its path at arc metres (as the shader reads it)
  const F0 = new Float64Array(10);
  const frameAtArc = (arc) => {
    const LS = dims.LS;
    if (arc < LS) return lerpFrame(R, clamp(arc, 0, LS) / LS * (R.n - 1), F0, R.touch);
    return lerpFrame(NK, clamp((arc - LS) / NK.L, 0, 1) * (NK.n - 1), F0, null);
  };
  const creepAt = (arc) => bodyU.uAlive.value * LIFE.creep * Math.sin(TAU * bodyU.uClock.value / LIFE.period - arc * (6.2832 / LIFE.wave))
    * smooth(0, 3, arc) * (1 - smooth(dims.LS - LIFE.still, dims.LS - 2, arc));
  const pathArc = (x) => {
    const a = x + bodyU.uSlide.value;
    if (a < dims.LS) return a + creepAt(a);
    const n = a - dims.LS, rest = bodyU.uNeckRest.value, part = rest - meta.head;
    return n < part ? dims.LS + n * (NK.L - meta.head) / part : dims.LS + NK.L - (rest - n);
  };

  const hm = new THREE.Matrix4(), vT = new THREE.Vector3(), vU = new THREE.Vector3(), vB = new THREE.Vector3(), vP = new THREE.Vector3(), vQ = new THREE.Vector3();
  const BLINK = [0.07, 0.05, 0.13, 3.5, 4];          // s: its lids shut, held, open; then 3.5 to 7.5 s to the next
  let blinkIn = BLINK[3], blinkT = 0;
  // ALIVE (LIFE, TONGUE, GAZE): how awake (eased), its tongue's flick, its tail's flick, its pupils
  const rand = ([a, b]) => a + Math.random() * (b - a), ease = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  let alive = 0, tongueIn = rand(TONGUE.every), tongueT = -1, flicks = 1, flickIn = rand(LIFE.flick), flickT = -1, flickSide = 1, dartIn = 0;
  const gazeTo = [new THREE.Vector2(), new THREE.Vector2()], vL = new THREE.Vector3(), vE = new THREE.Vector3(), hmInv = new THREE.Matrix4();
  serpent.update = (dt, look) => {
    // its breath this frame (the sound's own clock when it is heard: the page's breathFrom), before its neck is moved:
    // its neck lifts as it breathes in (form.breathe), its chest swells (uBreath); the sound's loop starts where this is
    const heard = serpent.breathFrom ? serpent.breathFrom() : null;
    breath.tick(dt, heard);
    form.breathT = breath.t;
    form.breathe = breath.full * alive;
    form.update(dt, look);
    const W = COIL_WAKE, asleep = form.asleep, t = form.state === 'idle' ? 1e3 : form.time;
    const aliveTo = asleep ? 0 : form.state === 'idle' ? 1 : smooth(W.settle, W.end, t);
    alive += (aliveTo - alive) * (1 - Math.exp(-dt * (aliveTo > alive ? 1.5 : 6)));
    // its neck pouring down out of the rock, its head growing out of its end (POUR: the coil's own pour; m from its tail)
    const front = asleep ? dims.LS : dims.LS + (dims.L0 + POUR.end - dims.LS) * (form.state === 'idle' ? 1 : smooth(W.pour0, W.pour1, t));
    bodyU.uFront.value = front; headU.uFrontZ.value = front - dims.L0;
    bodyU.uSlide.value = form.slide;
    bodyU.uNeckRest.value = dims.LN0 + form.slide;                         // (slid out, more of it in its neck; drawn in, less)
    bodyU.uT.value = t; bodyU.uAsleep.value = asleep ? 1 : 0; bodyU.uClock.value = form.clock; bodyU.uHood.value = form.hood;
    bodyU.uShiver.value = form.shiver || 0; bodyU.uPulse.value = Math.min(99, form.pulse ?? 99);
    // alive: its breath (its chest full as it charges its light), its coils creeping, its tail, its flick now and then
    bodyU.uAlive.value = alive; bodyU.uBreathT.value = breath.t;
    bodyU.uBreath.value = Math.max(breath.full * alive, (form.charge || 0) * 0.95);
    flickIn -= dt;
    if (flickT < 0 && flickIn < 0 && alive > 0.9) { flickT = 0; flickSide = Math.random() < 0.5 ? -1 : 1; }
    if (flickT >= 0) { flickT += dt; if (flickT > 1.8) { flickT = -1; flickIn = rand(LIFE.flick); } }
    bodyU.uFlick.value = flickT >= 0 ? flickSide * Math.exp(-3.2 * flickT) * Math.sin(7.5 * flickT) * alive : 0;
    writeFrames();
    // ---- her head: its snout where its body's snout is drawn, along the chord of its last 6.2 m, its top up
    const snoutArc = pathArc(dims.L0), backArc = pathArc(dims.L0 - meta.head);
    frameAtArc(snoutArc); vP.set(F0[0], F0[1], F0[2]); vU.set(F0[6], F0[7], F0[8]);
    frameAtArc(backArc); vQ.set(F0[0], F0[1], F0[2]);
    vT.subVectors(vP, vQ); if (vT.lengthSq() < 1e-6) vT.set(F0[3], F0[4], F0[5]); vT.normalize();
    vU.addScaledVector(vT, -vU.dot(vT)).normalize(); vB.crossVectors(vU, vT);          // (her model's +x: U x T)
    hm.makeBasis(vB, vU, vT).setPosition(vP);
    head.matrix.copy(hm); head.matrixWorldNeedsUpdate = true;
    head.visible = !asleep && front - dims.L0 > meta.bounds[0][2] + 0.01;            // (once the front has reached its rearmost leaf)
    // its jaw (the coil's spring: 1 is wide), a little more than the leaves' so the throat shows; its eyes; its throat
    headU.uJaw.value = clamp(form.jaw - 0.07, 0, 1.15) * 0.66 + (form.shiver || 0) * 0.012 * Math.sin(form.clock * 37);
    // its eyes: open as the coil says, and a blink now and then while it is still (not as it gathers its breath or breathes)
    blinkIn -= dt;
    if (blinkIn < 0 && !blinkT && !asleep && form.state === 'idle' && !form.busy) { blinkT = 1e-6; }
    if (blinkIn < 0 && (form.busy || form.state !== 'idle')) blinkIn = 1 + Math.random() * 2;
    let lid = 1;
    if (blinkT) {
      blinkT += dt;
      lid = blinkT < BLINK[0] ? 1 - smooth(0, BLINK[0], blinkT) : blinkT < BLINK[0] + BLINK[1] ? 0 : smooth(BLINK[0] + BLINK[1], BLINK[0] + BLINK[1] + BLINK[2], blinkT);
      if (blinkT > BLINK[0] + BLINK[1] + BLINK[2]) { blinkT = 0; blinkIn = BLINK[3] + Math.random() * BLINK[4]; }
    }
    headU.uEyeOpen.value = Math.min(1, form.eyeOpen || 0) * lid; headU.uEyeGlow.value = Math.min(1.3, form.eyeOpen || 0) * (0.35 + 0.65 * lid);
    // its tongue flicked out now and then (TONGUE), more often when she is near; never with its mouth open or in a move
    const nearHer = look ? look.distanceTo(vP.setFromMatrixPosition(hm)) < TONGUE.close : false;
    const free = alive > 0.9 && form.state === 'idle' && !form.busy && form.jaw < 0.2;
    tongueIn -= dt;
    if (tongueT < 0 && tongueIn < 0 && free) { tongueT = 0; flicks = Math.random() < TONGUE.twice ? 2 : 1; }
    let tg = 0;
    if (tongueT >= 0) {
      tongueT += dt;
      const t1 = TONGUE.out, t2 = t1 + TONGUE.hold, t3 = t2 + TONGUE.back, per = t3 + TONGUE.gap;
      const u = tongueT - Math.floor(tongueT / per) * per;
      tg = u < t1 ? ease(u / t1) : u < t2 ? 1 : u < t3 ? 1 - ease((u - t2) / TONGUE.back) : 0;
      if (tongueT >= flicks * per - TONGUE.gap || (!free && u >= t3)) { tongueT = -1; tg = 0; tongueIn = rand(nearHer ? TONGUE.near : TONGUE.every); }
    }
    headU.uTongue.value = tg;
    // its pupils after her (GAZE): each to where she is seen from it, darting there now and then (at once if she has
    // moved far), quickly
    if (look) {
      hmInv.copy(hm).invert(); vL.copy(look).applyMatrix4(hmInv);          // (her, in its head's frame)
      dartIn -= dt;
      meta.eyes.forEach((e, i) => {
        vE.set(vL.x - e.at[0], vL.y - e.at[1], vL.z - e.at[2]).normalize();
        const ga = clamp((vE.x * e.along[0] + vE.y * e.along[1] + vE.z * e.along[2]) * 1.4, -1, 1) * GAZE.along;
        const gu = clamp((vE.x * e.up[0] + vE.y * e.up[1] + vE.z * e.up[2]) * 1.6, -1, 1) * GAZE.up;
        if (dartIn < 0 || Math.hypot(ga - gazeTo[i].x, gu - gazeTo[i].y) > 0.12) gazeTo[i].set(ga + (Math.random() - 0.5) * 0.05, gu + (Math.random() - 0.5) * 0.04);
      });
      if (dartIn < 0) dartIn = rand(GAZE.dart);
    }
    const kg = 1 - Math.exp(-dt * GAZE.rate);
    headU.uGaze.value.forEach((g, i) => { g.x += (gazeTo[i].x - g.x) * kg; g.y += (gazeTo[i].y - g.y) * kg; });
    headU.uCore.value = Math.max(form.coreShow * 0.6, form.charge * (0.85 + 0.15 * Math.sin(form.clock * 23)));
    const fl = asleep ? 0 : 0.55 + 0.45 * smooth(W.eyes, W.end, t) + 0.6 * form.charge;
    headU.uFlame.value = bodyU.uFlame.value = flames.material.uniforms.uFlame.value = fl;
    // ---- its flames: at the head's tips (its frame) and its tail's longest leaves' tips (its tail's frame)
    let k = 0;
    head.updateMatrixWorld();
    const fz = headU.uFrontZ.value;
    for (const f of meta.flames) {
      const g = clamp((fz - f.at[2] - headLagJS(f.at[0], f.at[1])) / POUR.grow, 0, 1);      // (its leaf grown out as its head grows: HEAD_VS)
      vQ.set(f.at[0] * g, f.at[1] * g, Math.min(f.at[2], fz)).applyMatrix4(hm); vP.set(f.dir[0], f.dir[1], f.dir[2]).transformDirection(hm);
      iAt.array.set([vQ.x + vP.x * 0.35, vQ.y + vP.y * 0.35, vQ.z + vP.z * 0.35, (1.1 + f.reach * 0.6) * g * (head.visible ? 1 : 0) * (1 - burst.gone)], k * 4);
      iDir.array[k * 4] = vP.x; iDir.array[k * 4 + 1] = vP.y; iDir.array[k * 4 + 2] = vP.z; k++;
    }
    const tailArc = pathArc(0.6), tk = form.asleep ? 0 : smooth(W.peel1 - 0.6, W.peel1 + 0.2, t);    // (once its tail's leaves have unfolded)
    frameAtArc(tailArc);
    const bx = F0[4] * F0[8] - F0[5] * F0[7], by = F0[5] * F0[6] - F0[3] * F0[8], bz = F0[3] * F0[7] - F0[4] * F0[6];   // (B = T x U)
    // (its tail's end hanging and swinging, as the body's shader has it there)
    const tl = alive * (1 - 0.6 / LIFE.tail) ** 2, ph = form.clock * 0.85 - (LIFE.tail - 0.6) * 0.55;
    const hangU = LIFE.hang * tl * (0.75 + 0.25 * Math.sin(form.clock * 0.4));
    const swingB = (Math.sin(ph) + 0.35 * Math.sin(ph * 2.3 + 1.7)) * LIFE.swing * tl + bodyU.uFlick.value * 1.4 * tl * tl;
    for (const { at: [a, u0, b0], dir: [da, du, db] } of built.tuftTips) {        // (each at its leaf's tip, licking on the way it points)
      const u = u0 + hangU, b = b0 + swingB;
      vQ.set(F0[0] + F0[3] * a + F0[6] * u + bx * b, F0[1] + F0[4] * a + F0[7] * u + by * b, F0[2] + F0[5] * a + F0[8] * u + bz * b);
      iAt.array.set([vQ.x, vQ.y, vQ.z, 1.25 * tk * keptAt(0.6)], k * 4);
      iDir.array[k * 4] = F0[3] * da + F0[6] * du + bx * db; iDir.array[k * 4 + 1] = F0[4] * da + F0[7] * du + by * db + 0.3; iDir.array[k * 4 + 2] = F0[5] * da + F0[8] * du + bz * db; k++;
    }
    iAt.needsUpdate = iDir.needsUpdate = true;
    // ---- the mist of its breath as it breathes out (not as it charges its light)
    breath.update(dt, head.visible && burst.gone < 0.3 ? hm : null, alive * (1 - Math.min(1, form.charge || 0)));
    if (burst.gone >= 1) head.visible = false;
  };

  // ---- ITS SECOND FORM (serpent-rebirth.js, 2 Dec 2026): light breaking out of it along seams, then gone into leaves from
  // where its heart is out along it, its head into its throat. serpent.rebirth.crack(k, from, reach): how much light (0..1),
  // from where (m from its tail), how far out along it so far (m); .burst(front, from, gone): gone within `front` m of
  // `from` (0: whole), its head gone into its throat (0..1); .whole(): as it was. .skin(n, rnd): n points on its skin as it
  // is drawn now, for leaves to burst out of ({ P, N: n x 3, X: m from its tail (its head's: L0 + its own z, its snout L0) });
  // .throat(out): its throat in the world (where its heart is)
  const burst = { front: -1, from: 0, gone: 0 };
  const keptAt = (x) => (burst.front > 0 ? smooth(burst.front - 1.6, burst.front, Math.abs(x - burst.from)) : 1);
  const posA = hg.getAttribute('position').array, kindA = hg.getAttribute('aKind').array, jawA = hg.getAttribute('aJaw').array;
  const nrmA = nrm.array;
  const outer = [];                                                      // (her head's outside: not its mouth, teeth or tongue)
  for (let i = 0; i < n; i++) if (kindA[i] === 0) outer.push(i);
  serpent.rebirth = {
    crack(k, from, reach) { bodyU.uCrack.value.set(k, from, reach); headU.uCrackH.value = k; },
    burst(front, from, gone) {
      burst.front = front; burst.from = from; burst.gone = clamp(gone, 0, 1);
      bodyU.uBurst.value.set(front, from); headU.uGone.value = burst.gone;
    },
    whole() { this.crack(0, 0, 0); this.burst(-1, 0, 0); },
    throat: (out = new THREE.Vector3()) => out.set(meta.throat[0], meta.throat[1], meta.throat[2]).applyMatrix4(hm),
    skin(count, rnd = Math.random, headShare = 0.07) {
      const P = new Float32Array(count * 3), N = new Float32Array(count * 3), X = new Float32Array(count);
      const nh = Math.round(count * headShare), nb = count - nh, L = dims.L0, xEnd = L - 4.0;
      // its body, as many points to a metre as it is round there (the tube's own sum: by its girth)
      const STEP = 0.25, steps = Math.ceil(xEnd / STEP), cum = new Float64Array(steps + 1);
      for (let i = 0; i < steps; i++) cum[i + 1] = cum[i] + bodyRadius((i + 0.5) * STEP, L, dims.LN0, dims.R_BODY);
      const tot = cum[steps];
      for (let i = 0; i < nb; i++) {
        const want = ((i + rnd()) / nb) * tot;
        let lo = 0, hi = steps;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= want) lo = m; else hi = m; }
        const x = Math.min(xEnd, (lo + (want - cum[lo]) / Math.max(1e-6, cum[lo + 1] - cum[lo])) * STEP);
        frameAtArc(pathArc(x));
        const r = bodyRadius(x, L, dims.LN0, dims.R_BODY), lift = bodyLift(x, L);
        const th = (i * 2.399963 + rnd() * 0.9) % TAU, cu = Math.cos(th), sb = Math.sin(th);
        const flat = 1 - 0.13 * smooth(-0.35, -1, cu), dU = cu * r * flat + lift + cu * 0.12, dB = sb * (r * (1 + 0.06 * smooth(-0.2, -0.9, cu)) + 0.12);
        const tl = Math.hypot(F0[3], F0[4], F0[5]) || 1, Tx = F0[3] / tl, Ty = F0[4] / tl, Tz = F0[5] / tl;
        const td = F0[6] * Tx + F0[7] * Ty + F0[8] * Tz;
        let Ux = F0[6] - Tx * td, Uy = F0[7] - Ty * td, Uz = F0[8] - Tz * td;
        const ul = Math.hypot(Ux, Uy, Uz) || 1; Ux /= ul; Uy /= ul; Uz /= ul;
        const Bx = Ty * Uz - Tz * Uy, By = Tz * Ux - Tx * Uz, Bz = Tx * Uy - Ty * Ux;      // (B = T x U, as the shader's)
        P[i * 3] = F0[0] + Ux * dU + Bx * dB; P[i * 3 + 1] = F0[1] + Uy * dU + By * dB; P[i * 3 + 2] = F0[2] + Uz * dU + Bz * dB;
        let nx = Ux * cu + Bx * sb, ny = Uy * cu + By * sb, nz = Uz * cu + Bz * sb;
        const l = Math.hypot(nx, ny, nz) || 1;
        N[i * 3] = nx / l; N[i * 3 + 1] = ny / l; N[i * 3 + 2] = nz / l;
        X[i] = x;
      }
      // its head: points of her sculpt's outside, its jaw as it is open now, where its head is now
      const c = Math.cos(headU.uJaw.value), s = Math.sin(headU.uJaw.value), H = meta.hinge, e = hm.elements;
      for (let k = 0; k < nh; k++) {
        const v = outer[Math.floor(rnd() * outer.length)], i = nb + k, w = jawA[v] / 255;
        let px = posA[v * 3], py = posA[v * 3 + 1], pz = posA[v * 3 + 2], nx = nrmA[v * 4] / 127, ny = nrmA[v * 4 + 1] / 127, nz = nrmA[v * 4 + 2] / 127;
        if (w > 0) {
          const qy = py - H[1], qz = pz - H[2];
          py += (qy * c - qz * s + H[1] - py) * w; pz += (qy * s + qz * c + H[2] - pz) * w;
          const my = ny * c - nz * s, mz = ny * s + nz * c;
          ny += (my - ny) * w; nz += (mz - nz) * w;
        }
        px += nx * 0.1; py += ny * 0.1; pz += nz * 0.1;
        P[i * 3] = e[0] * px + e[4] * py + e[8] * pz + e[12]; P[i * 3 + 1] = e[1] * px + e[5] * py + e[9] * pz + e[13]; P[i * 3 + 2] = e[2] * px + e[6] * py + e[10] * pz + e[14];
        const wx = e[0] * nx + e[4] * ny + e[8] * nz, wy = e[1] * nx + e[5] * ny + e[9] * nz, wz = e[2] * nx + e[6] * ny + e[10] * nz, wl = Math.hypot(wx, wy, wz) || 1;
        N[i * 3] = wx / wl; N[i * 3 + 1] = wy / wl; N[i * 3 + 2] = wz / wl;
        X[i] = L + pz;
      }
      return { P, N, X };
    },
  };
  serpent.warm = () => { object.traverse(o => { o.visible = true; }); breath.warm(); };
  serpent.update(0, null);
  return serpent;
}
