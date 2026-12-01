/* ==========================================================================
   leaf-swarm-coil.js  —  the leaf swarm boss as a serpent coiled round rock (1 Dec 2026; the user, of her sketch over the
   green hall's arches, a snake wound round the upper one, its head hanging over the lower: "แบบมันรัดอยู่บนซุ้มหินนะ ทำได้
   จริงๆ เหรอ", then "ทำแบบเล่นใหญ่อลังการกว่า god of war"): a great snake of leaves some 110 m long, wound round one arch
   of rock, across onto a lower one, over its top and down its side, its neck hanging from under it and its head over
   the ground. One job: where each of its leaves should be this frame, and how it moves (leaf-swarm-forms.js hands it to
   the swarm; leaf-swarm-kit.js is what it is built with; where it lies is the page's: its `perch`).

   ASLEEP it lies on the rock as moss: its leaves flat on the arches in a band wound round them where its coils will be,
   its neck and head not there at all. WOKEN (form.wake()), its coils swell up out of the moss from the low arch back
   along the rock to its tail (peel),
   its neck pours down out of the arch and its head is made at its end (pour), its eyes open, it rears and roars, and
   settles (COIL_WAKE: the times, for the page's camera). AWAKE it hangs there: its coils breathing round the rock, its
   neck swaying, its head turned after her and its hood flaring now and then.
   ITS HEAD is not leaves (since the evening of 1 Dec 2026). It was, twice that day: a round ball of them, then broad and
   flat with eyes of streaming fire; of that the user, with her pictures of dark dragons: "สวยละ แต่หน้าตานี่ ไม่ไหว ทำ ให้
   คล้ายๆ ref ได้ไหม"; asked, she chose her first picture's head, small sharp glowing eyes, and a head sculpted. So
   serpent-head.js draws its head's shell and serpent-face.js its eyes, the inside of its mouth and its fangs, off
   form.face: where its head is this frame, its jaws turned about their hinge (FACE), how much of it has poured out of
   the rock. The swarm's own eyes and heart are not drawn on it.
   ITS SCALES (her pictures of dark dragons glowing green: "แนวๆ นี้อะ"; asked, she chose its leaves laid as scales, dark,
   glowing green down its belly, a crest of spikes): from SCALES.lat (just behind its skull: a collar of small scales
   over its back edge) to its tail its leaves lie in rows round it, each row half a scale behind the last and each
   scale between two of the row before; a crest of spikes down its spine from behind its head (CREST). Each leaf's kind
   is handed to the swarm (form.look: leaf-swarm.js draws scales, spikes and a belly's glow): asleep on the rock a leaf
   is moss, and turns into a scale as it peels off. form.surface and form.grownAt are for what hangs off it
   (serpent-mane.js, serpent-spirit-fire.js).

     createCoil(count, seed, { heightAt, perch, solid }) -> form (as leaf-swarm-forms.js says), and
       form.wake()      wakes (once asleep); form.sleep(): moss again; form.skip(): awake at once
       form.asleep, form.waking (s into its waking, or -1), form.head (Vector3: the middle of its head), form.attach (where its
                        neck leaves the rock), form.coils (Vector3: the middle of its coils)
     solid: true        for a look drawn as ONE BODY (leaf-serpent-model.js: her own model's head, its body made in code),
                        not as a cloud of leaves. A cloud smears a fast or shaking move by itself (every leaf trails its
                        place on its own spring); a solid body shows every frame of it, and every kink in its middle line.
                        So, solid: its neck is a smooth curve (neckCurveSolid: a B-spline over its springs that leaves the
                        rock along the way it lay and runs straight along its head's whole length, so it bends behind its
                        head, never at it, and never tighter than about a metre), its roll carried on from frame to frame
                        (never flipped), heavier and better damped, its jaw too; nothing shakes its spine (what trembled
                        it is handed on as form.shiver, 0..1, for its scales to rattle with); its lunge takes a little
                        longer; rearing, its whole neck lifts, not its head alone; at rest it sways wider, in slower
                        curves; its mouth shut as it hangs there; she behind its head, it does not whip from one shoulder
                        to the other. The leaves' serpent (solid left out) moves exactly as it did.
     form.attack(name)  awake and not already in one: its moves from the creature sheet (1 Dec 2026, for the model look;
                        the leaves can do them too), each to the animation standard: a breath of anticipation, the move,
                        its weight let out after it, its parts in turn (its head first, its jaws after it, its hood
                        last). COIL_MOVE says when.
                          'slither'  its coils slide along the rock toward its head (form.slide: metres slid; the body
                                     fed out into its neck) and its neck weaves from side to side in a wave that runs
                                     down it, never nearer her than KEEP; then back
                          'charge'   it rears back, its jaws opening wide as it gets there, its hood out, the light in its
                                     throat gathering (form.charge 0..1), held straining, then let down
                          'breath'   the charge, a last pull back, then it strikes at where she stood and breathes its
                                     light out there (form.beam 0..1; events 'breath' and 'breath-end'), pushed back a
                                     little by it; then its weight let out
     form.frames        { rock, neck }: its middle line's frames (n, L, C, T, U, B: on the rock, fixed; along its neck,
                        this frame's), form.dims its lengths, form.jaw and form.hood its springs, form.eyeOpen (as
                        form.face.eyeOpen), form.coreShow (solid: its throat's light as its jaws open), form.aim and
                        form.mouth (its head's way and its mouth, this frame), form.shiver (solid: how much it strains,
                        0..1), form.pulse (s since its last roar, charge or breath began: a squeeze sent back along its
                        coils)
     form.look        its leaves' kinds (4 numbers a leaf: glow, scale, spike, length; form.lookChanged), form.glowK how
                        bright its belly glows, form.layout how many of each kind it has
     form.grownAt(s)  how much of it is there at s (0 its tail .. 1 its snout) now (0 asleep; 1 awake)
     form.face        its head this frame, for serpent-head.js and serpent-face.js: eyeOpen, open (its jaws, 0 shut .. 1
                        roaring), flare (0..1: rearing, roaring, its hood spread), shown (how much of its head is there
                        0..1), hinge and hingeU (the line its jaws turn about: m back from its snout, m up from its middle
                        line), length (its head's, m);
                        rig(x, jaw, O, M) -> k: its head's frame x m back from its snout as its top jaw (+1), its bottom
                        (-1) or neither (0) is turned now: O (3 numbers) its middle line there, M (9) the ways toward its
                        snout, up and across; k how much of it is there (it pours out of the rock: beyond the pour's front
                        all of it is at the front, k 0). It makes nothing (no garbage: a head's every point goes through it);
                        point(x, u, b, jaw, out): a point x m back, u up and b across (m), by rig; frame(x, out): its
                        frame there { C, T, U, B }, no jaw; surface(x, a, depth, outP, outN): a point of its neck and
                        body as its scales lie now, x m back from its snout, a round from its top, and the way out of it
     perch (the page's: tools/cave-rooms/meadow.json's arches, meadow-serpent.js):
       arches   [{ path, r, thick }]: rock it winds round, a "rib" with "shape": "ledge" (path: the line of its top; r: how
                far it reaches either side; thick: how deep its rock goes; a number or one at each point)
       wraps    from its tail on: [{ arch, from, to, turns, end, sense }]: round arch number `arch`, along it from `from` to
                `to` (0..1 of its path), so many times round, ending at angle `end` (0: the side its across points to,
                PI/2: its top, -PI/2: under it), the angle rising (sense 1) or falling (-1) as it goes. One wrap to the
                next: a bridge of its body through the air
       neck     the way its neck hangs from where it leaves the last wrap: [[ahead, out, up], ...] metres (ahead: on the way
                it left the rock; out: toward her; up), the last its head's back; its head goes on from there toward her
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32 } from './stylized-nature.js';
import { TAU, clamp, smooth, mix, bump, wrap, SUB, Spring, Heading, cross, dot, sub, add, scale, len, norm } from './leaf-swarm-kit.js';

export const COIL_MOVES = ['slither', 'charge', 'breath'];
// its moves, s from form.attack(name): each a breath of anticipation, the move, and its weight let out after
export const COIL_MOVE = {
  // draws in; slides `slide` m, its neck weaving `weave` m either side at its middle (`head` of that at its head) at
  // `beat` a second, reaching out up to `reach` m when she is far; from `hold` slides back, still by `back`; at rest
  slither: { dip: 0.5, hold: 4.0, back: 6.3, end: 6.9, slide: 5, weave: 2.0, head: 0.75, beat: 0.36, reach: 3.5 },
  // dips; rears (its jaws opening from `jaw`, its hood from `hood`); holds straining; lets down; at rest
  charge: { dip: 0.3, up: 1.1, jaw: 0.42, hood: 0.55, hold: 2.4, end: 3.5 },
  // the charge; a last pull back at `pull`; strikes at `snap` over `strike` s; its light from `on` to `off`; at rest
  breath: { dip: 0.3, up: 1.1, jaw: 0.42, hood: 0.55, pull: 1.45, snap: 1.62, strike: 0.28, on: 1.86, off: 3.2, end: 4.7 },
};
const KEEP = 7;                              // m: its snout comes no nearer her than this as it slithers out
// its waking, s from form.wake(): its coils swell out of the moss from its tail on; its neck pours down and its head is
// made; its eyes open; it rears, roars, settles
export const COIL_WAKE = { peel0: 1.2, peel1: 6.0, pour0: 5.8, pour1: 8.4, eyes: 8.8, rear: 9.7, roar: 10.6, settle: 12.4, end: 13.6 };

const R_BODY = 1.8, GAP = 0.6;               // m: its body's half thickness; how far its belly keeps off the rock (a ledge's edges are broken and jut)
const LEAN = 0.375;                          // a ledge's faces lean back so far for a metre down (its "step" over its "layer")
const HEAD = 6.2;                            // m: its head's length, from the back of its skull to its snout
const SNOUT = { throat: 4.1, skull: 3.7, hood: 8.4, hoodW: 1.7 };      // m back from its snout: its heart (in its throat), its head's middle, its hood (and the hood's half width)
// the line its jaws turn about: m back from the end of its middle line (behind its eyes: its mouth runs back under
// them), m up from it (the corners of its mouth, as serpent-head.js's shape has them at its size); how far past the end
// of its middle line its snout may reach (m: its head is laid bigger than HEAD, about its back)
const FACE = { hinge: 4.475, hingeU: -0.322, nose: 1.2 };
// how thick its neck is just behind its head (m back, m): a collar of small scales over the back of its skull, a little
// thicker than its neck; past the last its neck's own
const NECK_R = [[5.0, 2.0], [5.6, 1.96], [6.3, 1.8], [7.0, 1.68], [7.8, 1.62]];
function neckR(x) {
  const n = NECK_R.length;
  if (x <= NECK_R[0][0]) return NECK_R[0][1];
  if (x >= NECK_R[n - 1][0]) return NECK_R[n - 1][1];
  let i = 0;
  while (x > NECK_R[i + 1][0]) i++;
  const y1 = NECK_R[i][1], y2 = NECK_R[i + 1][1], y0 = i > 0 ? NECK_R[i - 1][1] : 2 * y1 - y2, y3 = i < n - 2 ? NECK_R[i + 2][1] : 2 * y2 - y1;
  const t = (x - NECK_R[i][0]) / (NECK_R[i + 1][0] - NECK_R[i][0]);
  return 0.5 * (2 * y1 + (-y0 + y2) * t + (2 * y0 - 5 * y1 + 4 * y2 - y3) * t * t + (-y0 + 3 * y1 - 3 * y2 + y3) * t * t * t);
}
const jawAt = x => smooth(FACE.hinge + 0.5, FACE.hinge - 0.7, x);         // (how much a jaw's turn moves it there: none behind the hinge)
const STEP_S = 0.25, STEP_N = 0.25;          // m: its body's frames on the rock, and along its neck
const BELLY = 0.72 * Math.PI;                // round from its back: no leaves past this where it lies on the rock
const SIZE = { body: 2.7, neck: 2.0, head: 0.95, tail: 1.9 };   // how big its leaves are (of the swarm's own: 2.7 is 2.7 times as long and 1.85 times as wide)
const NECK_W = [0, 4.8, 5.6, 6.4, 7.4, 8.4, 9.6, 11, 12.5];     // its neck's springs, from the rock on (radians a second): heavy near the rock, quicker toward its head
// its scales (from so far back from its snout, just behind its skull, to its tail): their length (m, before their size),
// how far behind the row before the next row lies (of their length), how far apart round it (of their width: under 1,
// overlapping)
const SCALES = { lat: 5.6, base: 0.47, step: 0.52, round: 0.8 };
// its crest: spikes along its spine from so far back from its snout (m: behind its head, whose own horns are
// serpent-head.js's), so far apart along its neck and its body, leaning back so far from lying along it (rad)
const CREST = { from: 6.5, neck: 0.95, body: 1.3, lean: 0.62 };

// a ledge of rock along its path: the top line there, the way along it, how far it reaches either side, how deep
function archAt(A, u) {
  const P = A.path, n = P.length, f = clamp(u, 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(f)), t = f - i;
  const pt = k => P[clamp(k, 0, n - 1)];
  const p0 = i > 0 ? pt(i - 1) : sub(scale(pt(0), 2), pt(1)), p1 = pt(i), p2 = pt(i + 1), p3 = i < n - 2 ? pt(i + 2) : sub(scale(pt(n - 1), 2), pt(n - 2));
  const cr = (c, t) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t * t * t);
  const top = [cr(0, t), cr(1, t), cr(2, t)];
  const e = 0.02, a = [cr(0, Math.max(0, t - e)), cr(1, Math.max(0, t - e)), cr(2, Math.max(0, t - e))], b = [cr(0, Math.min(1, t + e)), cr(1, Math.min(1, t + e)), cr(2, Math.min(1, t + e))];
  const val = v => (Array.isArray(v) ? mix(v[i], v[i + 1], t) : v);
  return { top, along: norm(sub(b, a)), r: val(A.r), thick: val(A.thick) };
}

// a wrap of its body round a ledge: its middle line's points, and the way toward the rock from each (its belly)
function wrapAround(A, w, out) {
  const n = Math.ceil(w.turns * 420) + 2;
  for (let i = 0; i < n; i++) {
    const q = i / (n - 1), u = mix(w.from, w.to, q);
    const phi = w.end - (w.sense || 1) * TAU * w.turns * (1 - q);
    const X = archAt(A, u);
    const up = norm(sub([0, 1, 0], scale(X.along, X.along[1]))), across = norm(cross(X.along, up));
    const mid = [X.top[0], X.top[1] - X.thick / 2, X.top[2]];
    const s = Math.sin(phi), c = Math.cos(phi), below = 0.5 - 0.5 * s;
    const hw = Math.max(1, X.r - LEAN * X.thick * below) + GAP + R_BODY, hh = X.thick / 2 + GAP + R_BODY;
    const p = add(mid, add(scale(across, c * hw), scale(up, s * hh)));
    const belly = norm(add(scale(across, -c / hw), scale(up, -s / hh)));
    out.push({ p, belly, touch: 1 });
  }
}

// from one wrap to the next through the air: its body slung across, sagging a little
function slung(a, a0, b, b1, out, sag = 1.1) {
  const t1 = norm(sub(a.p, a0.p)), t2 = norm(sub(b1.p, b.p)), L = len(sub(b.p, a.p));
  const c1 = add(a.p, scale(t1, L * 0.42)), c2 = sub(b.p, scale(t2, L * 0.42));
  const n = Math.max(6, Math.ceil(L / 0.1));
  for (let i = 1; i < n; i++) {
    const q = i / n, m = 1 - q;
    const p = [0, 1, 2].map(k => m * m * m * a.p[k] + 3 * m * m * q * c1[k] + 3 * m * q * q * c2[k] + q * q * q * b.p[k]);
    p[1] -= sag * Math.sin(Math.PI * q);
    out.push({ p, belly: null, touch: 0 });
  }
}

// its middle line cut into frames a step apart: C (where), T (the way along), U (the way out of it: away from the rock where
// it lies on it), B (across); touch: how much it lies on the rock there
function frameLine(pts, step, U0) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + len(sub(pts[i].p, pts[i - 1].p)));
  const L = cum[cum.length - 1], n = Math.max(2, Math.round(L / step) + 1);
  const F = { n, L, C: new Float64Array(n * 3), T: new Float64Array(n * 3), U: new Float64Array(n * 3), B: new Float64Array(n * 3), touch: new Float32Array(n), bel: [] };
  let j = 0;
  for (let f = 0; f < n; f++) {
    const want = L * f / (n - 1);
    while (j < pts.length - 2 && cum[j + 1] < want) j++;
    const t = clamp((want - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]), 0, 1), a = pts[j], b = pts[j + 1];
    for (let c = 0; c < 3; c++) F.C[f * 3 + c] = mix(a.p[c], b.p[c], t);
    F.touch[f] = mix(a.touch, b.touch, t);
    F.bel.push(a.belly && b.belly ? norm(add(scale(a.belly, 1 - t), scale(b.belly, t))) : a.belly || b.belly);
  }
  let u = U0 || null;
  for (let f = 0; f < n; f++) {
    const a = Math.max(0, f - 1), b = Math.min(n - 1, f + 1);
    const T = norm([F.C[b * 3] - F.C[a * 3], F.C[b * 3 + 1] - F.C[a * 3 + 1], F.C[b * 3 + 2] - F.C[a * 3 + 2]]);
    // carried along without twisting; where it lies on the rock, turned to face away from the rock
    if (!u) u = F.bel[f] ? scale(F.bel[f], -1) : [0, 1, 0];
    u = sub(u, scale(T, dot(u, T)));
    if (len(u) < 1e-4) u = Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    u = norm(u);
    const k = F.touch[f];
    if (k > 1e-3 && F.bel[f]) {
      let w = scale(F.bel[f], -1);
      w = sub(w, scale(T, dot(w, T)));
      if (len(w) > 1e-4) u = norm(add(scale(u, 1 - k), scale(norm(w), k)));
    }
    F.T.set(T, f * 3); F.U.set(u, f * 3); F.B.set(cross(T, u), f * 3);
  }
  return F;
}

export function createCoil(count, seed, { heightAt = () => 0, perch, solid = false } = {}) {
  if (!perch || !perch.arches || !perch.wraps) throw new Error('leaf-swarm-coil: no perch');
  const rnd = mulberry32(seed * 7919 + 41);

  // ---- its body on the rock: the wraps, slung from one to the next; eased so it comes onto the rock and off it gently
  const pts = [];
  perch.wraps.forEach((w, i) => {
    const seg = [];
    wrapAround(perch.arches[w.arch], w, seg);
    if (i > 0) slung(pts[pts.length - 1], pts[pts.length - 2], seg[0], seg[1], pts, w.sag ?? 1.1);
    pts.push(...seg);
  });
  // (touch eased over 2.5 m at each end of a wrap: the way out of it turns there slowly)
  {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + len(sub(pts[i].p, pts[i - 1].p)));
    const edges = [];
    for (let i = 1; i < pts.length; i++) if (pts[i].touch !== pts[i - 1].touch) edges.push(cum[i]);
    for (let i = 0; i < pts.length; i++) {
      if (!pts[i].touch) continue;
      let k = 1;
      for (const e of edges) k *= smooth(0, 2.5, Math.abs(cum[i] - e));
      pts[i].touch = Math.max(0.001, k);
    }
  }
  const S = frameLine(pts, STEP_S, null);
  const LS = S.L;                                                        // m of it on the rock (and slung between)
  const last = S.n - 1;
  const attach = new THREE.Vector3(S.C[last * 3], S.C[last * 3 + 1], S.C[last * 3 + 2]);
  const leaveT = [S.T[last * 3], S.T[last * 3 + 1], S.T[last * 3 + 2]], leaveU = [S.U[last * 3], S.U[last * 3 + 1], S.U[last * 3 + 2]];
  const ahead0 = norm([leaveT[0], 0, leaveT[2]]);
  const NECK = perch.neck || [[1.2, 0, -1], [1.6, 0.4, -2.6], [1.2, 1.4, -4], [0.6, 2.9, -4.9], [0, 4.6, -5.3], [0, 6.4, -5.2], [0, 8.1, -4.8], [0, 9.6, -4.4]];
  let LN0 = 0;
  { let p = [0, 0, 0]; for (const q of NECK) { LN0 += len(sub(q, p)); p = q; } }
  LN0 += HEAD;
  const L0 = LS + LN0, sA = LS / L0;                                     // its whole length at rest; where its neck begins (0..1)
  const fromSnout = s => (1 - s) * L0;                                    // (m back from its snout)

  // ---- how thick it is along it (m), how big its leaves there; its hood, the collar behind its head
  function radius(s) {
    const x = fromSnout(s);                                              // m from its snout
    let r = R_BODY;
    r *= 0.16 + 0.84 * smooth(0, 13, s * L0);                             // its tail
    r *= mix(0.9, 1, smooth(LN0 - 2, LN0 + 8, x));                       // its neck a little thinner
    if (x < NECK_R[NECK_R.length - 1][0]) return neckR(x);               // the collar behind its head (NECK_R), into its neck
    return r;
  }
  const leafSize = s => {
    const x = fromSnout(s);
    return mix(SIZE.head, mix(SIZE.neck, mix(SIZE.tail, SIZE.body, smooth(0, 14, s * L0)), smooth(LN0 - 1, LN0 + 6, x)), smooth(HEAD - 0.5, HEAD + 3, x));
  };
  const touchAt = s => { if (s >= sA) return 0; const f = Math.min(last, Math.round(s / sA * last)); return S.touch[f]; };
  const crestLen = x => mix(1.6, 2.0, smooth(6, 8, x)) * mix(1, 0.85, smooth(9, 20, x)) * mix(1, 0.3, smooth(L0 - 16, L0, x));      // (m: a spike of its crest x m back from its snout)

  // ---- its leaves' places, laid as a dragon's scales (her pictures of dark dragons glowing green: "แนวๆ นี้อะ"; asked, she
  // chose its leaves laid as scales, dark, glowing green down its belly, a crest of spikes): none on its head (sculpted:
  // serpent-head.js); its crest (spikes) down its spine from behind its head; from SCALES.lat back to its tail its scales
  // in rows (scaleRows); the rest of its leaves under them, hiding any gap. Each leaf's kind (form.look, as leaf-swarm.js
  // draws it): how much it glows (its belly), a scale (once awake: asleep on the rock it is moss), a spike, its length
  const raw = [], sLat = 1 - SCALES.lat / L0;
  // its crest: spikes standing up along its spine from behind its head to its tail, leaning back. A spike's flat faces
  // to its sides (seen whole from beside it), its tip curving back
  const spike = (x, a, length, lean, out) => {
    const radial = [0, Math.cos(a), Math.sin(a)], tang = [0, -Math.sin(a), Math.cos(a)], sg = a < 0 ? -1 : 1;
    const d = norm([-Math.cos(lean), radial[1] * Math.sin(lean) + tang[1] * out * sg, radial[2] * Math.sin(lean) + tang[2] * out * sg]);
    let sd = norm(cross(tang, d));
    if (sd[0] > 0) sd = scale(sd, -1);
    raw.push({ s: 1 - x / L0, a, depth: 1.0, d, sd, ao: 0.1, moss: rnd() * TAU, jit: rnd(), size: 1, spike: 1, base: length, glow: 1 });
  };
  for (let x = CREST.from; x < L0 - 0.8; x += x < LN0 ? CREST.neck : CREST.body) spike(x, 0, crestLen(x), CREST.lean, 0);
  // its scales in rows from SCALES.lat back to its tail: the next row SCALES.step of a scale behind, each scale of it
  // between two of the row before; round it as many as it is broad (SCALES.round of their width apart: overlapping), more
  // where its hood spreads; on the rock none on its belly. As big as they need to be (f) for its leaves to go round
  function scaleRows(f, put) {
    let x = SCALES.lat, row = 0, n = 0;
    while (x < L0 - 0.15) {
      const s = 1 - x / L0, z = leafSize(s) * f, hw = SCALES.base * 0.36 * mix(1, z, 0.5);
      const r = radius(s) * (1 + 0.45 * bump(x, SNOUT.hood, SNOUT.hoodW));
      const m = Math.max(5, Math.round(TAU * r / (2 * hw * SCALES.round)));
      const onRock = touchAt(s) > 0.5;
      for (let j = 0; j < m; j++) {
        const a = wrap((j + (row & 1 ? 0.5 : 0)) / m * TAU);
        if (onRock && Math.abs(a) > BELLY) continue;
        n++;
        if (put) put(x, a, z, j, m, SCALES.step * SCALES.base * z);
      }
      x += SCALES.step * SCALES.base * z;
      row++;
    }
    return n;
  }
  const budget = count - raw.length, before = raw.length;
  let lo = 0.4, hi = 3;
  for (let it = 0; it < 40; it++) { const mid = (lo + hi) / 2; if (scaleRows(mid) > budget) lo = mid; else hi = mid; }
  const scaleF = hi;
  const glowAt = (x, a) => smooth(0.5 * Math.PI, 0.78 * Math.PI, Math.abs(a)) * smooth(SCALES.lat, SCALES.lat + 1.6, x);
  const scaleLeaf = (s, a, depth, size, ao, glow) => {
    const radial = [0, Math.cos(a), Math.sin(a)];
    const d = norm([-1, radial[1] * 0.08, radial[2] * 0.08]);
    let sd = [0, -Math.sin(a), Math.cos(a)];
    if (dot(cross(sd, d), radial) < 0) sd = scale(sd, -1);
    raw.push({ s, a, depth, d, sd, ao, moss: rnd() * TAU, jit: rnd(), size, glow });
  };
  scaleRows(scaleF, (x, a, z, j, m, step) => {
    const xx = x + (rnd() - 0.5) * 0.08 * step, aa = wrap(a + (rnd() - 0.5) * 0.08 * TAU / m), s = 1 - xx / L0;
    const depth = (m & 1) && j === m - 1 ? 1.0 : 1.0 + 0.012 * ((j & 1) * 2 - 1);      // (side by side, one a little over the next)
    const belly = Math.max(0, -Math.cos(aa));
    scaleLeaf(s, aa, depth, z, clamp(0.08 + belly * 0.3 * touchAt(s), 0, 1), glowAt(xx, aa));
  });
  const layout = { spikes: before, scales: raw.length - before, under: count - raw.length, scaleSize: +scaleF.toFixed(3) };
  // the rest of its leaves under its scales (hiding a gap where its body bends or its hood spreads)
  while (raw.length < count) {
    const s = rnd() * sLat, x = fromSnout(s);
    if (rnd() > (1 + 2 * bump(x, SNOUT.hood, SNOUT.hoodW)) / 3) continue;
    const a = (rnd() * 2 - 1) * Math.PI;
    if (touchAt(s) > 0.5 && Math.abs(a) > BELLY) continue;
    scaleLeaf(s, a, 0.82 + 0.1 * rnd(), leafSize(s) * scaleF, 0.6, 0);
  }
  raw.sort((p, q) => p.s - q.s);                                         // (leaf i the i-th from its tail)
  if (raw.length > count) raw.length = count;                            // (a look drawn as one body asks for none: leaf-serpent-model.js)
  const SL = new Float32Array(count * 4), DL = new Float32Array(count * 3), XL = new Float32Array(count * 3), AO = new Float32Array(count), SZ = new Float32Array(count);
  const MOSS = new Float32Array(count), WAKE = new Float32Array(count), ROCK = new Uint8Array(count);
  const LOOK = new Float32Array(count * 4);
  raw.forEach((r, i) => {
    SL.set([r.s, Math.cos(r.a), Math.sin(r.a), r.depth], i * 4); DL.set(r.d, i * 3); XL.set(r.sd, i * 3); AO[i] = r.ao; SZ[i] = r.size || leafSize(r.s);
    MOSS[i] = r.moss;
    ROCK[i] = r.s < sA && touchAt(r.s) > 0.5 ? 1 : 0;                    // (asleep, moss on the rock)
    LOOK.set([r.glow || 0, ROCK[i] ? 0 : 1, r.spike || 0, r.base || SCALES.base], i * 4);
    // when it wakes: from where its neck leaves the rock back along it to its tail (peel); down its neck to its snout (pour)
    WAKE[i] = r.s < sA ? mix(COIL_WAKE.peel0, COIL_WAKE.peel1 - 0.9, 1 - r.s / sA) + (r.jit - 0.5) * 0.3
      : mix(COIL_WAKE.pour0, COIL_WAKE.pour1 - 0.5, Math.pow((r.s - sA) / (1 - sA), 0.85)) + (r.jit - 0.5) * 0.12;
  });

  // ---- its neck: springs in the world, from where it leaves the rock (held) to the back of its head
  const NK = NECK.length;
  // (solid: a heavier neck that runs past its place less, a jaw that does not flap: see the top)
  const neck = NECK.map((q, k) => [0, 1, 2].map(() => new Spring(0, NECK_W[Math.min(k + 1, NECK_W.length - 1)] * (solid ? 0.86 : 1), solid ? 0.76 : 0.62)));
  const hood = new Spring(0.3, solid ? 6.5 : 7, solid ? 0.66 : 0.6), jaw = new Spring(solid ? 0.06 : 0.3, solid ? 11 : 18, solid ? 0.84 : 0.55);
  const shiverS = new Spring(0, 9, 1);
  const aimS = [new Spring(0, 5, 0.8), new Spring(-0.2, 5, 0.8), new Spring(1, 5, 0.8)];
  const heading = new Heading(Math.atan2(-ahead0[0], -ahead0[2]), 0.55, 1.6);
  const look = new THREE.Vector3(attach.x - ahead0[0] * 20, attach.y - 11, attach.z - ahead0[2] * 20);
  let reach = 0;                                                         // m its neck reaches further out toward her (the slither: form.slide)
  const neckAt = (k, out) => {                                           // where the k-th of its neck hangs at rest (its way out: heading)
    const q = NECK[k], ox = Math.sin(heading.yaw), oz = Math.cos(heading.yaw), r = reach * (k + 1) / NK;
    out[0] = attach.x + ahead0[0] * q[0] + ox * (q[1] + r); out[1] = attach.y + q[2] - 0.22 * r; out[2] = attach.z + ahead0[2] * q[0] + oz * (q[1] + r);
    return out;
  };
  const W3 = [0, 0, 0];
  const settle = () => { for (let k = 0; k < NK; k++) { neckAt(k, W3); neck[k].forEach((sp, c) => sp.set(W3[c])); } };

  // ---- its neck and head this frame: a smooth curve from the rock through the springs to its snout, cut into frames
  const NMAX = Math.ceil((LN0 * 1.6) / STEP_N) + 2;
  const N = { n: 0, L: 0, C: new Float64Array(NMAX * 3), T: new Float64Array(NMAX * 3), U: new Float64Array(NMAX * 3), B: new Float64Array(NMAX * 3) };
  const DENSE = (NK + 1) * 12 + 1, dense = new Float64Array(DENSE * 3), cum = new Float64Array(DENSE);
  const tip = [0, 0, 0];
  function neckCurve() {
    const P = k => (k < 0 ? [attach.x - leaveT[0] * 1.5, attach.y - leaveT[1] * 1.5, attach.z - leaveT[2] * 1.5]
      : k === 0 ? [attach.x, attach.y, attach.z] : k <= NK ? neck[k - 1].map(sp => sp.v) : k === NK + 1 ? tip : add(tip, sub(tip, neck[NK - 1].map(sp => sp.v))));
    let o = 0;
    for (let k = 0; k <= NK; k++) {
      const p0 = P(k - 1), p1 = P(k), p2 = P(k + 1), p3 = P(k + 2);
      for (let j = 0; j < 12; j++) {
        const t = j / 12, t2 = t * t, t3 = t2 * t;
        for (let c = 0; c < 3; c++) dense[o * 3 + c] = 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3);
        o++;
      }
    }
    dense.set(tip, o * 3);
    cum[0] = 0;
    for (let i = 1; i < DENSE; i++) cum[i] = cum[i - 1] + Math.hypot(dense[i * 3] - dense[i * 3 - 3], dense[i * 3 + 1] - dense[i * 3 - 2], dense[i * 3 + 2] - dense[i * 3 - 1]);
    const L = cum[DENSE - 1], n = clamp(Math.round(L / STEP_N) + 1, 2, NMAX);
    N.n = n; N.L = L;
    let j = 0;
    for (let f = 0; f < n; f++) {
      const want = L * f / (n - 1);
      while (j < DENSE - 2 && cum[j + 1] < want) j++;
      const t = clamp((want - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]), 0, 1);
      for (let c = 0; c < 3; c++) N.C[f * 3 + c] = mix(dense[j * 3 + c], dense[j * 3 + 3 + c], t);
    }
    // carried on from the rock without twisting; then turned a little at a time over its neck so its head's top is up
    let u = leaveU.slice();
    for (let f = 0; f < n; f++) {
      const a = Math.max(0, f - 1), b = Math.min(n - 1, f + 1);
      const T = norm([N.C[b * 3] - N.C[a * 3], N.C[b * 3 + 1] - N.C[a * 3 + 1], N.C[b * 3 + 2] - N.C[a * 3 + 2]]);
      u = sub(u, scale(T, dot(u, T)));
      if (len(u) < 1e-4) u = Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      u = norm(u);
      N.T.set(T, f * 3); N.U.set(u, f * 3);
    }
    const th = [N.T[n * 3 - 3], N.T[n * 3 - 2], N.T[n * 3 - 1]], uh = [N.U[n * 3 - 3], N.U[n * 3 - 2], N.U[n * 3 - 1]];
    let want = sub([0, 1, 0], scale(th, th[1]));
    want = len(want) < 1e-3 ? uh : norm(want);
    const twist = Math.atan2(dot(cross(uh, want), th), dot(uh, want));
    for (let f = 0; f < n; f++) {
      const k = twist * smooth(0.25, 0.85, f / (n - 1));
      const T = [N.T[f * 3], N.T[f * 3 + 1], N.T[f * 3 + 2]], u = [N.U[f * 3], N.U[f * 3 + 1], N.U[f * 3 + 2]], w = cross(T, u);
      const u2 = norm(add(scale(u, Math.cos(k)), scale(w, Math.sin(k))));
      N.U.set(u2, f * 3); N.B.set(cross(T, u2), f * 3);
    }
  }
  // ---- solid: its neck a smooth curve (a B-spline over its springs, not one through each of them): it leaves the rock
  // along the way it lay there, bends only as tightly as its springs ask over their spacing, and runs straight along its
  // head's whole length to its snout (a rigid head on a neck that bends behind it, never at it). Its roll carried on
  // from the last frame's (never flipped to the other way round), finished by the back of its head.
  const LEAD = 1.1, LEAN0 = 0.45, TOWARD = [0.8, 0.5, 0.25], RISE = 1.0, SKIP = 1, BSN = NK + 7 - SKIP, bsP = new Float64Array(BSN * 3), SEGS = BSN - 3;
  const DENSE_S = SEGS * 12 + 1, denseS = new Float64Array(DENSE_S * 3), cumS = new Float64Array(DENSE_S);
  let twistPrev = null;
  function neckCurveSolid() {
    const hb = neck[NK - 1].map(sp => sp.v), am = norm(sub(tip, hb));
    let o = 0;
    const put = (p) => { bsP[o * 3] = p[0]; bsP[o * 3 + 1] = p[1]; bsP[o * 3 + 2] = p[2]; o++; };
    // (out of the rock: along the way it lay there, turned a little toward its first spring already, so the turn down is
    // spread over its first metres)
    const A0 = [attach.x, attach.y, attach.z], first = norm(sub(neck[SKIP].map(sp => sp.v), A0)), t0 = norm(add(scale(leaveT, 1 - LEAN0), scale(first, LEAN0)));
    put(sub(A0, scale(leaveT, LEAD))); put(A0); put(add(A0, scale(t0, LEAD)));
    // (its springs, but the first SKIP: they hang too near under where it leaves the rock for a body as thick as this to
    // turn through; the last three drawn toward its head's line, its head leading: its neck turns into the way its head
    // looks over its last springs, not at its head)
    const P = [];
    for (let k = 0; k < NK - 1; k++) P.push(neck[k].map(sp => sp.v));
    let dist = 0;
    for (let k = NK - 2, i = 0; k >= Math.max(SKIP, NK - 1 - TOWARD.length); k--, i++) {
      dist += len(sub(k === NK - 2 ? hb : P[k + 1], P[k]));
      P[k] = add(scale(P[k], 1 - TOWARD[i]), scale(sub(hb, scale(am, dist)), TOWARD[i]));
    }
    for (let k = SKIP; k < NK - 1; k++) put(P[k]);
    // (a point behind its head on its head's line, half way back to its last spring: straight from there to its snout;
    // never further back than that spring, or the curve hooks)
    const back = sub(hb, P[NK - 2]), d = 0.5 * len(back) * clamp(dot(norm(back), am), 0.2, 1);
    put(sub(hb, scale(am, d))); put(hb); put(add(hb, scale(am, HEAD / 2))); put(tip); put(add(tip, scale(am, HEAD / 2)));
    let q = 0;
    for (let j = 1; j <= SEGS; j++) {
      const a = (j - 1) * 3, b = j * 3, c = (j + 1) * 3, e = (j + 2) * 3;
      for (let i = 0; i < (j === SEGS ? 13 : 12); i++) {
        const t = i / 12, t2 = t * t, t3 = t2 * t, u = 1 - t;
        const B0 = u * u * u / 6, B1 = (3 * t3 - 6 * t2 + 4) / 6, B2 = (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, B3 = t3 / 6;
        for (let k = 0; k < 3; k++) denseS[q * 3 + k] = B0 * bsP[a + k] + B1 * bsP[b + k] + B2 * bsP[c + k] + B3 * bsP[e + k];
        q++;
      }
    }
    cumS[0] = 0;
    for (let i = 1; i < DENSE_S; i++) cumS[i] = cumS[i - 1] + Math.hypot(denseS[i * 3] - denseS[i * 3 - 3], denseS[i * 3 + 1] - denseS[i * 3 - 2], denseS[i * 3 + 2] - denseS[i * 3 - 1]);
    const L = cumS[DENSE_S - 1], n = clamp(Math.round(L / STEP_N) + 1, 2, NMAX);
    N.n = n; N.L = L;
    let j = 0;
    for (let f = 0; f < n; f++) {
      const want = L * f / (n - 1);
      while (j < DENSE_S - 2 && cumS[j + 1] < want) j++;
      const t = clamp((want - cumS[j]) / Math.max(1e-6, cumS[j + 1] - cumS[j]), 0, 1);
      for (let c = 0; c < 3; c++) N.C[f * 3 + c] = mix(denseS[j * 3 + c], denseS[j * 3 + 3 + c], t);
    }
    let u = leaveU.slice();
    for (let f = 0; f < n; f++) {
      const a = Math.max(0, f - 1), b = Math.min(n - 1, f + 1);
      const T = norm([N.C[b * 3] - N.C[a * 3], N.C[b * 3 + 1] - N.C[a * 3 + 1], N.C[b * 3 + 2] - N.C[a * 3 + 2]]);
      u = sub(u, scale(T, dot(u, T)));
      if (len(u) < 1e-4) u = Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      u = norm(u);
      N.T.set(T, f * 3); N.U.set(u, f * 3);
    }
    const th = [N.T[n * 3 - 3], N.T[n * 3 - 2], N.T[n * 3 - 1]], uh = [N.U[n * 3 - 3], N.U[n * 3 - 2], N.U[n * 3 - 1]];
    let want = sub([0, 1, 0], scale(th, th[1]));
    want = len(want) < 1e-3 ? uh : norm(want);
    let twist = Math.atan2(dot(cross(uh, want), th), dot(uh, want));
    if (twistPrev !== null) twist += TAU * Math.round((twistPrev - twist) / TAU);
    // (its heading kept within its limit, its roll stays within some 200° either way: turnWithin. Should anything carry it
    // on past three quarters of a turn, it is taken back to the least: never wound up)
    if (Math.abs(twist) > 1.5 * Math.PI) twist = wrap(twist);
    twistPrev = twist;
    const fHead = Math.max(0.3, (L - HEAD) / L);
    for (let f = 0; f < n; f++) {
      const k = twist * smooth(0.08, fHead, f / (n - 1));
      const T = [N.T[f * 3], N.T[f * 3 + 1], N.T[f * 3 + 2]], uu = [N.U[f * 3], N.U[f * 3 + 1], N.U[f * 3 + 2]], w = cross(T, uu);
      const u2 = norm(add(scale(uu, Math.cos(k)), scale(w, Math.sin(k))));
      N.U.set(u2, f * 3); N.B.set(cross(T, u2), f * 3);
    }
  }
  // the frame at s (0 its tail .. 1 its snout): on the rock the fixed frames, along its neck this frame's
  const frameOf = (s, out) => {
    let F, f;
    if (s < sA) { F = S; f = s / sA * (S.n - 1); } else { F = N; f = (s - sA) / (1 - sA) * (N.n - 1); }
    const k = Math.min(F.n - 2, Math.max(0, Math.floor(f))), t = f - k, k3 = k * 3;
    for (let c = 0; c < 3; c++) {
      out.C[c] = mix(F.C[k3 + c], F.C[k3 + 3 + c], t); out.T[c] = mix(F.T[k3 + c], F.T[k3 + 3 + c], t);
      out.U[c] = mix(F.U[k3 + c], F.U[k3 + 3 + c], t); out.B[c] = mix(F.B[k3 + c], F.B[k3 + 3 + c], t);
    }
    return out;
  };
  const fr = { C: [0, 0, 0], T: [0, 0, 0], U: [0, 0, 0], B: [0, 0, 0] };
  const sAt = x => 1 - x / L0;                                           // (m back from its snout -> s)

  // ---- the form
  const POURED = 2.5 / L0, POUR_END = 1 + POURED + FACE.nose / L0;       // (its neck and head pour out of the rock: full grown 2.5 m behind the pour's front; all of it there when the front is that far past its snout)
  let pourS = sA;                                                        // how far the pour has come this frame (0..1 along it; past 1: all of it there)
  let coilMid = [0, 0, 0];
  { let n = 0; for (let f = 0; f < S.n; f += 4) { if (S.touch[f] < 0.5) continue; coilMid = add(coilMid, [S.C[f * 3], S.C[f * 3 + 1], S.C[f * 3 + 2]]); n++; } coilMid = scale(coilMid, 1 / Math.max(1, n)); }
  const form = {
    name: 'coil', count, height: 20, state: 'asleep', time: 0, move: null, beat: 'งูใบไม้ · หลับเป็นตะไคร่', grip: 1, puff: 0,
    place: { x: attach.x, z: attach.z }, get heading() { return heading.yaw; },
    core: new THREE.Vector3(), coreShow: 0, coreSize: 2.4, eyes: [], eyeOpen: 0,        // (its eyes and its mouth's glow are its face's: form.face)
    contacts: [{ x: 0, z: 0, r: 3.6, k: 0 }], focus: new THREE.Vector3(), onEvent: null, body: { x: attach.x, z: attach.z, r: 0 },
    head: new THREE.Vector3(), attach: attach.clone(), coils: new THREE.Vector3(...coilMid), length: L0,
    look: LOOK, lookChanged: true, glowK: 1, layout,                      // (its leaves' kinds, leaf-swarm.js: scales, spikes, its belly's glow; how many of each)
    // (for a look drawn as one body, leaf-serpent-model.js: its frames, lengths and springs; its moves' state)
    frames: { rock: S, neck: N }, dims: { LS, LN0, L0, HEAD, R_BODY, GAP, sA, hood: SNOUT.hood, hoodW: SNOUT.hoodW },
    jaw: 0, hood: 0, slide: 0, charge: 0, beam: 0, clock: 0, aim: new THREE.Vector3(0, 0, 1), mouth: new THREE.Vector3(), busy: false, shiver: 0, pulse: 99, solid,
    get asleep() { return form.state === 'asleep'; }, get waking() { return form.state === 'enter' ? form.time : -1; },
  };
  let clock = rnd() * 10, hoodWait = 3, hoodHold = 0, roared = false, woke = false;
  const emit = e => form.onEvent?.(e);
  form.wake = () => { if (form.state !== 'asleep') return false; form.state = 'enter'; form.time = 0; roared = false; woke = false; return true; };
  form.sleep = () => { form.state = 'asleep'; form.time = 0; settle(); twistPrev = null; };
  form.skip = () => { form.state = 'idle'; form.time = COIL_WAKE.end; roared = woke = true; };
  form.enter = () => form.skip();
  // for a page's camera: how far along it (0..1) its swelling and its pour have come at t s into its waking; a point on
  // its middle line at s
  form.peelAt = t => sA * (1 - clamp((t - COIL_WAKE.peel0) / (COIL_WAKE.peel1 - 0.9 - COIL_WAKE.peel0), 0, 1));
  form.pourAt = t => Math.min(1, mix(sA, POUR_END, smooth(COIL_WAKE.pour0, COIL_WAKE.pour1, t)));
  form.at = (s, out = new THREE.Vector3()) => { frameOf(clamp(s, 0, 1), fr); return out.set(fr.C[0], fr.C[1], fr.C[2]); };
  // how much of it is there at s (0..1) now: its coils swelling out of the moss, its neck and head pouring down (none asleep)
  form.grownAt = (s) => {
    if (form.state === 'asleep') return 0;
    if (form.state === 'idle') return 1;
    const t = form.time;
    if (s >= sA) return clamp((mix(sA, POUR_END, smooth(COIL_WAKE.pour0, COIL_WAKE.pour1, t)) - s) / POURED, 0, 1);
    const tw = mix(COIL_WAKE.peel0, COIL_WAKE.peel1 - 0.9, 1 - s / sA);
    return smooth(tw, tw + 0.85, t);
  };
  form.sA = sA;                                         // (the swarm brings it up awake: a change of shape, or a fight begun again)

  // ---- its jaws this frame: turned about a line across its head at the hinge (its top jaw up a little, its bottom one
  // well down); in front of the hinge wholly, behind it not at all (jawAt)
  const jawNow = { H: [0, 0, 0], k: [0, 0, 1], up: 0, down: 0 };
  const turnMatrix = (ang, k, R) => {
    const c = Math.cos(ang), sn = Math.sin(ang), t = 1 - c, x = k[0], y = k[1], z = k[2];
    R[0] = c + x * x * t; R[1] = x * y * t - z * sn; R[2] = x * z * t + y * sn;
    R[3] = y * x * t + z * sn; R[4] = c + y * y * t; R[5] = y * z * t - x * sn;
    R[6] = z * x * t - y * sn; R[7] = z * y * t + x * sn; R[8] = c + z * z * t;
    return R;
  };
  const mulR = (R, a, o) => {
    const x = a[0] - o[0], y = a[1] - o[1], z = a[2] - o[2];
    a[0] = o[0] + R[0] * x + R[1] * y + R[2] * z; a[1] = o[1] + R[3] * x + R[4] * y + R[5] * z; a[2] = o[2] + R[6] * x + R[7] * y + R[8] * z;
  };
  const ZERO = [0, 0, 0], Rk = new Float64Array(9);
  const fj = { C: [0, 0, 0], T: [0, 0, 0], U: [0, 0, 0], B: [0, 0, 0] }, fq = { C: [0, 0, 0], T: [0, 0, 0], U: [0, 0, 0], B: [0, 0, 0] };
  const rf = { C: [0, 0, 0], T: [0, 0, 0], U: [0, 0, 0], B: [0, 0, 0] }, rO = [0, 0, 0], rM = new Float64Array(9);
  // its head is stiff: straight back from the end of its middle line along the way it looks (its neck's line bends and
  // stretches; a skull does not), its top as its neck's last frame has it
  const hd = { T: [0, 0, 1], U: [0, 1, 0], B: [1, 0, 0] };
  function jaws() {
    const e = (N.n - 1) * 3, T = hd.T, U = hd.U, B = hd.B;
    let l = Math.hypot(tip[0] - N.C[e - 3], tip[1] - N.C[e - 2], tip[2] - N.C[e - 1]) || 1;
    T[0] = (tip[0] - N.C[e - 3]) / l; T[1] = (tip[1] - N.C[e - 2]) / l; T[2] = (tip[2] - N.C[e - 1]) / l;
    const d = N.U[e] * T[0] + N.U[e + 1] * T[1] + N.U[e + 2] * T[2];
    U[0] = N.U[e] - T[0] * d; U[1] = N.U[e + 1] - T[1] * d; U[2] = N.U[e + 2] - T[2] * d;
    l = Math.hypot(U[0], U[1], U[2]) || 1;
    U[0] /= l; U[1] /= l; U[2] /= l;
    B[0] = T[1] * U[2] - T[2] * U[1]; B[1] = T[2] * U[0] - T[0] * U[2]; B[2] = T[0] * U[1] - T[1] * U[0];
    for (let c = 0; c < 3; c++) { jawNow.H[c] = tip[c] - T[c] * FACE.hinge + U[c] * FACE.hingeU; jawNow.k[c] = B[c]; }
    jawNow.up = jaw.v * 0.22; jawNow.down = -jaw.v * 0.62;
  }
  // ---- its head this frame (serpent-head.js draws its shell, serpent-face.js its eyes, its mouth and its fangs, off this)
  const face = form.face = {
    eyeOpen: 0, open: 0, flare: 0, shown: 0, hinge: FACE.hinge, hingeU: FACE.hingeU, length: HEAD,
    frame: (x, out = fq) => frameOf(sAt(x), out),
    // its head's frame x m back from its snout, as that jaw is turned now and as far as it has poured out of the rock
    // (beyond the pour's front: at the front, none of it there). Nothing is made here: every point of its head comes through
    rig: (x, jw, O, M) => {
      const s0 = sAt(x), k = clamp((pourS - s0) / POURED, 0, 1), xf = Math.max(x, (1 - pourS) * L0);      // (its own place, or the pour's front)
      const C = rf.C, T = rf.T, U = rf.U, B = rf.B;
      if (xf <= HEAD + 1) { for (let c = 0; c < 3; c++) { C[c] = tip[c] - hd.T[c] * xf; T[c] = hd.T[c]; U[c] = hd.U[c]; B[c] = hd.B[c]; } }
      else frameOf(Math.min(s0, pourS), rf);
      const ang = jw === 0 ? 0 : (jw > 0 ? jawNow.up : jawNow.down) * jawAt(x);
      if (ang !== 0) {
        turnMatrix(ang, jawNow.k, Rk);
        mulR(Rk, C, jawNow.H); mulR(Rk, T, ZERO); mulR(Rk, U, ZERO); mulR(Rk, B, ZERO);
      }
      O[0] = C[0]; O[1] = C[1]; O[2] = C[2];
      M[0] = T[0]; M[1] = T[1]; M[2] = T[2]; M[3] = U[0]; M[4] = U[1]; M[5] = U[2]; M[6] = B[0]; M[7] = B[1]; M[8] = B[2];
      return k;
    },
    point: (x, u, b, jw, out) => {
      const k = face.rig(x, jw, rO, rM);
      out[0] = rO[0] + (rM[3] * u + rM[6] * b) * k; out[1] = rO[1] + (rM[4] * u + rM[7] * b) * k; out[2] = rO[2] + (rM[5] * u + rM[8] * b) * k;
      return out;
    },
    // a point of its neck and body as its scales lie now, x m back from its snout, a round from its top (as a leaf's), so
    // deep (1: where its scales lie), and the way out of it there (its hood and its breath as its leaves have them)
    surface: (x, a, depth, outP, outN) => {
      const s = sAt(x);
      frameOf(s, fq);
      const C = fq.C, U = fq.U, B = fq.B, ca = Math.cos(a), sa = Math.sin(a);
      const hb = bump(x, SNOUT.hood, SNOUT.hoodW) * hood.v, sq = s < sA ? breath(s) : 0;
      const r = radius(s) * depth * (1 + 0.5 * sq), ru = r * (1 - 0.4 * hb), rb = r * (1 + 1.5 * hb);
      let nx = U[0] * ca * rb + B[0] * sa * ru, ny = U[1] * ca * rb + B[1] * sa * ru, nz = U[2] * ca * rb + B[2] * sa * ru;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      outP[0] = C[0] - U[0] * sq + U[0] * ca * ru + B[0] * sa * rb + nx * form.puff;
      outP[1] = C[1] - U[1] * sq + U[1] * ca * ru + B[1] * sa * rb + ny * form.puff;
      outP[2] = C[2] - U[2] * sq + U[2] * ca * ru + B[2] * sa * rb + nz * form.puff;
      if (outN) { outN[0] = nx; outN[1] = ny; outN[2] = nz; }
      return outP;
    },
  };
  // ---- its moves (COIL_MOVE): one at a time, awake
  let move = null;
  const lockLook = new THREE.Vector3(), slideS = new Spring(0, 2.3, 1), glowS = new Spring(0, 7, 0.8), weaveS = new Spring(0, 3.2, 1);
  const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * t * (t * (6 * t - 15) + 10); };      // (no jolt at either end)
  let wavePh = 0;                                                        // (where the wave down its neck is, as it slithers)
  form.attack = (name) => {
    if (form.state !== 'idle' || move || !COIL_MOVE[name]) return false;
    // (how far it may reach out as it slithers: she is not passed over)
    const out = Math.hypot(look.x - attach.x, look.z - attach.z), rest = NECK[NK - 1][1] + HEAD;
    move = { name, t: 0, fired: new Set(), reach: clamp(out - rest - KEEP, 0, COIL_MOVE.slither.reach), side: rnd() < 0.5 ? -1 : 1 };
    form.busy = true;
    return true;
  };
  form.stop = () => { move = null; form.busy = false; form.beam = 0; };
  settle();
  // ---- solid: its head turns after her within TURN.lim of the way it hangs at rest (Z: away from where its body leaves
  // the rock, where its neck hangs untwisted), never on round and round. Turned after her round and round (the Heading,
  // as the leaves' still is), its neck wound itself up like a wrung cloth, its roll being carried on from frame to frame
  // (the user, walking her round it: "เวลาพาน้องเดินวน ละตัวบิดเลย น่าสงสาร"; three times round, 1 083°): its body leaves
  // the rock on its back under the low arch, so its neck must roll half a turn to look the way it was going, and a whole
  // turn more each time round. Now: within the limit its neck rolls at most some 150° either way; she behind it, past the
  // limit, it looks round over its shoulder (as far as its head turns); once she is well round on its other side
  // (TURN.keep past it) it swings its neck back round through the front to her, quicker (TURN.swing) and lifting it a
  // little as it goes (form.swing 0..1). form.breathe (0..1: how full its breath is; set by whoever draws it,
  // leaf-serpent-model.js) lifts its neck a little as it breathes in.
  const TURN = { lim: 150 * Math.PI / 180, keep: 12 * Math.PI / 180, swing: 2.3, lift: 1.1, breath: 0.42 };
  const Z = heading.yaw;
  let rel = 0, relW = 0;
  form.breathe = 0; form.swing = 0;
  function turnWithin(dt, sleeping) {
    if (sleeping) relW *= Math.max(0, 1 - dt * 8);
    else {
      const want = wrap(Math.atan2(look.x - attach.x, look.z - attach.z) - Z), side = rel >= 0 ? 1 : -1;
      let to = want;
      if (Math.abs(want) > TURN.lim) to = side * TURN.lim;                                  // (behind it: as far round as it goes)
      else if (Math.abs(want) > TURN.lim - TURN.keep && want * side < 0) to = rel;          // (only just round its other side: not yet)
      const k = Math.abs(to - rel) > 1.2 ? TURN.swing : 1;                                  // (a long way to go: back round through the front)
      const goal = clamp((to - rel) * 3.2, -heading.rate * k, heading.rate * k);
      relW += clamp(goal - relW, -heading.accel * dt * k, heading.accel * dt * k);
    }
    rel += relW * dt;
    if (rel > TURN.lim) { rel = TURN.lim; relW = Math.min(0, relW); } else if (rel < -TURN.lim) { rel = -TURN.lim; relW = Math.max(0, relW); }
    heading.yaw = wrap(Z + rel); heading.w = relW;
    form.swing = smooth(heading.rate * 1.05, heading.rate * TURN.swing * 0.8, Math.abs(relW));
  }

  form.update = (dt, lookAt) => {
    if (lookAt) look.copy(lookAt);
    clock += dt;
    if (form.state !== 'idle') form.time += dt;
    if (form.state === 'enter' && form.time >= COIL_WAKE.end) form.state = 'idle';
    const W = COIL_WAKE, t = form.state === 'idle' ? W.end + 1 : form.time, sleeping = form.state === 'asleep';
    // its head turns after her, heavily (when it is awake)
    if (solid) turnWithin(dt, sleeping);                                // (solid: within its limit: see turnWithin)
    else if (!sleeping) heading.toward(Math.atan2(look.x - attach.x, look.z - attach.z), dt, 1); else heading.hold(dt);
    // ---- its neck: hanging toward her, swaying; rearing and roaring as it wakes
    const w = TAU * 0.11 * clock;
    // (the leaves: its mouth a little open as it hangs there, breathing: her picture's; solid: shut, as her sheet's)
    let rear = 0, thrust = 0, hoodTo = 0.35, jawTo = solid ? 0.06 : 0.3 + 0.05 * Math.sin(TAU * 0.16 * clock), tremble = 0, flareTo = 0, weave = 0;
    form.beat = sleeping ? 'งูใบไม้ · หลับเป็นตะไคร่' : 'งูใบไม้ · รัดซุ้ม';
    form.pulse += dt;
    if (form.state === 'enter') {
      if (t < W.pour1) form.beat = 'ตื่น…';
      rear = smooth(W.rear, W.rear + 0.7, t) * (1 - smooth(W.roar, W.roar + 0.25, t));
      thrust = smooth(W.roar, W.roar + (solid ? 0.36 : 0.22), t) * (1 - smooth(W.settle, W.end, t));
      if (t >= W.rear && t < W.settle) { hoodTo = mix(1.1, 1.45, smooth(W.roar, W.roar + 0.2, t)); jawTo = t < W.roar ? 0.42 : 1; flareTo = t < W.roar ? 0.45 : 1; form.beat = t < W.roar ? 'ง้าง…' : 'คำราม!'; }
      if (t >= W.roar && t < W.settle - 0.4) tremble = 1;
      if (!woke && t >= W.eyes) { woke = true; emit({ type: 'wake', at: form.head.clone() }); }
      if (!roared && t >= W.roar + 0.05) { roared = true; form.pulse = 0; emit({ type: 'roar', at: form.head.clone(), power: 0.9 }); }
    } else if (!sleeping && move) {
      // ---- a move (COIL_MOVE): anticipation, the move, its weight let out; its head first, its jaws and hood after it
      move.t += dt;
      const m = move.t, K = COIL_MOVE[move.name], once = (k, at, e) => { if (m >= at && !move.fired.has(k)) { move.fired.add(k); emit(e()); } };
      if (move.name === 'slither') {
        form.beat = 'งูใบไม้ · เลื้อยไปตามซุ้ม';
        // drawn in a little, then its coils slid out and its neck weaving, held, and back
        slideS.to = m < K.dip ? -1.0 : m < K.hold ? K.slide : 0;
        const env = ease(K.dip, K.dip + 1.1, m) * (1 - ease(K.back - 1.3, K.back, m));
        weave = move.side * K.weave * env; wavePh = TAU * K.beat * (m - K.dip);
        rear = 0.22 * bump(m, K.dip * 0.55, 0.28);
        hoodTo = 0.35 + 0.4 * env; jawTo = (solid ? 0.06 : 0.3) + 0.08 * env; flareTo = 0.3 * env;
        once('go', K.dip, () => ({ type: 'slither', at: form.head.clone(), power: 0.4 }));
        if (m >= K.end) move = null;
      } else {
        const breath = move.name === 'breath';
        const up = ease(K.dip, K.up, m), down = breath ? 0 : ease(K.hold, K.end - 0.2, m);
        // the dip before it rears: its head forward and down a little, its jaws just parting
        thrust = 0.3 * bump(m, K.dip * 0.5, 0.16);
        rear = up * (1 - down) * (1 + 0.035 * Math.sin(TAU * 0.8 * m) * smooth(K.up, K.up + 0.5, m));        // (held: straining, slowly)
        // its jaws open as its head gets there; let down, they shut first and its hood folds last
        const shut = breath ? 0 : ease(K.hold - 0.05, K.hold + 0.6, m), fold = breath ? 0 : ease(K.hold + 0.25, K.end, m);
        jawTo = mix(mix(0.06 + 0.12 * smooth(0, K.dip, m), 1, ease(K.jaw, K.up + 0.12, m)), 0.06, shut);
        hoodTo = mix(mix(0.35, 1.45, ease(K.hood, K.up + 0.25, m)), 0.35, fold);
        glowS.to = m < K.jaw ? 0 : 1 - down; flareTo = up * (1 - down);
        if (m >= K.up && m < (breath ? K.pull : K.hold)) tremble = 0.6;
        // (let down: its head sinks a little past its place and comes back up: its weight)
        if (!breath) thrust += 0.22 * bump(m, K.end - 0.45, 0.22);
        form.beat = m < K.dip ? 'งูใบไม้ · ง้าง…' : 'งูใบไม้ · อ้าปาก เตรียมพ่น';
        once('charge', K.dip, () => { form.pulse = 0; return { type: 'charge', at: form.mouth.clone(), power: 0.5 }; });
        if (breath && m >= K.pull) {
          // a last pull back, then the strike at where she stood as it began, its light out of its jaws, then its weight let out
          if (!move.fired.has('lock')) { move.fired.add('lock'); lockLook.copy(look); }
          const pull = bump(m, K.snap - 0.04, 0.11), snap = ease(K.snap, K.snap + K.strike, m), rel = ease(K.off + 0.05, K.end - 0.25, m);
          const lit = m >= K.on && m < K.off, push = lit ? 0.12 * smooth(K.on, K.on + 0.5, m) * (1 + 0.12 * Math.sin(TAU * 2.2 * m)) : 0;       // (its light pushes it back a little)
          rear = mix(rear, (mix(1, 0.16, snap) + 0.16 * pull * (1 - snap)) * (1 - rel), smooth(K.pull, K.pull + 0.12, m));
          thrust = (snap * (1 - push) + 0.2 * bump(m, K.off + 0.3, 0.2)) * (1 - rel);
          jawTo = mix(1, 0.06, ease(K.off + 0.1, K.off + 0.8, m));
          hoodTo = mix(1.45, 0.35, ease(K.off + 0.35, K.end, m));
          glowS.to = m < K.off ? 1 : 0; flareTo = 1 - rel;
          form.beam = lit ? Math.min(1, (m - K.on) / 0.1, (K.off - m) / 0.14) : 0;
          tremble = lit ? 0.45 : 0;
          if (lit) form.beat = 'งูใบไม้ · พ่นพลัง!';
          once('on', K.on, () => { form.pulse = 0; return { type: 'breath', at: form.mouth.clone(), dir: form.aim.clone(), power: 1 }; });
          once('off', K.off, () => ({ type: 'breath-end', at: form.mouth.clone() }));
        }
        if (m >= K.end) move = null;
      }
      if (!move) { form.busy = false; form.beam = 0; glowS.to = 0; slideS.to = 0; }
    } else if (!sleeping) {
      hoodWait -= dt;
      if (hoodWait < 0 && hoodHold <= 0) { hoodHold = 1.6; hoodWait = 5 + rnd() * 4; }
      if (hoodHold > 0) { hoodHold -= dt; hoodTo = 1; jawTo = 0.56; flareTo = 0.4; form.beat = 'งูใบไม้ · แผ่แม่เบี้ย'; }
    }
    if (sleeping || form.state === 'enter') { move = null; form.busy = false; form.beam = 0; glowS.to = 0; slideS.to = 0; }
    weaveS.to = weave; shiverS.to = solid ? tremble : 0;
    const ox = Math.sin(heading.yaw), oz = Math.cos(heading.yaw), lx = Math.cos(heading.yaw), lz = -Math.sin(heading.yaw);
    // (solid, at rest: wider, in slower curves that run down its neck; the leaves' sway as it was)
    // (solid: its bob less, its breath lifting it instead: turnWithin)
    const swayA = solid ? 1.25 : 0.9, bobA = solid ? 0.24 : 0.35, swayK = solid ? 0.62 : 0.5;
    for (let k = 0; k < NK; k++) {
      neckAt(k, W3);
      const q = (k + 1) / NK, sw = q * q;
      let side = Math.sin(w + k * swayK) * swayA * sw;
      if (solid) side += Math.sin(w * 0.43 + k * 0.3 + 1.3) * 0.55 * sw;
      // slithering: a wave from the rock down its neck, widest at its middle (the body fed out goes into its bends),
      // its head carried a little with it
      if (weaveS.v) side += weaveS.v * (Math.sin(Math.PI * q) + COIL_MOVE.slither.head * sw) * Math.sin(wavePh - k * 0.5);
      W3[0] += lx * side; W3[2] += lz * side;
      W3[1] += Math.sin(w * 1.7 + k * 0.6) * bobA * sw;
      // rearing: its head drawn up and back toward the rock; roaring: thrust out toward her and down
      let along = (-3.8 * rear + 2.6 * thrust) * q * q, up = (3.4 * rear - 0.6 * thrust) * q * q;
      // (solid: rearing, its whole neck lifted, not its head alone: it rises in one curve from the rock, no U at its bottom)
      if (solid) up += 3.4 * rear * RISE * (q - q * q);
      // (solid: lifted a little as it breathes in, and as it swings its neck back round to her: turnWithin)
      if (solid) up += TURN.breath * form.breathe * q + TURN.lift * form.swing * 4 * (q - q * q);
      W3[0] += ox * along; W3[2] += oz * along; W3[1] += up;
      if (tremble && !solid) { W3[0] += Math.sin(clock * 53 + k) * 0.05 * q; W3[1] += Math.sin(clock * 61 + k * 2) * 0.05 * q; }
      for (let c = 0; c < 3; c++) neck[k][c].to = W3[c];
    }
    hood.to = hoodTo; jaw.to = jawTo;
    // its head looks at her, down a little (no further round than its neck allows)
    const hb = neck[NK - 1].map(sp => sp.v);
    const at = move && move.fired.has('lock') ? lockLook : look;
    let aim = norm([at.x - hb[0], at.y - hb[1], at.z - hb[2]]);
    if (solid) {
      // (what it looks at nearly under its head: it looks the way its neck goes, not round and round after her)
      const near = 1 - smooth(5, 11, Math.hypot(at.x - hb[0], at.z - hb[2]));
      if (near > 0) aim = norm([mix(aim[0], ox * 0.9, near), mix(aim[1], -0.42, near), mix(aim[2], oz * 0.9, near)]);
    }
    const flat = Math.hypot(aim[0], aim[2]) || 1, off = wrap(Math.atan2(aim[0], aim[2]) - heading.yaw);
    // (solid: she behind its head, it looks less and less round over a shoulder, straight on its heading when she is right
    // behind it: no whip from one shoulder to the other as she passes)
    const yaw = heading.yaw + clamp(off, -1.0, 1.0) * (solid ? 1 - smooth(1.7, Math.PI, Math.abs(off)) : 1);
    // (the leaves: its head thrown level as it roars, as it wakes, not as it strikes at her, its eyes on where she stood;
    // solid: it roars at her, its open mouth toward her as her sheet's, never its chin turned to the camera below it)
    const level = form.state === 'enter' && !solid ? thrust : 0;
    aim = norm([Math.sin(yaw) * flat, mix(clamp(aim[1] - 0.12 + 0.3 * rear + (hoodHold > 0 ? 0.14 : 0), -0.5, 0.25), 0.08, level), Math.cos(yaw) * flat]);
    aimS.forEach((sp, c) => { sp.to = aim[c]; });
    const n = Math.max(1, Math.ceil(dt / SUB)), hs = dt / n;
    for (let i = 0; i < n; i++) { for (const p of neck) for (const sp of p) sp.step(hs); hood.step(hs); jaw.step(hs); for (const sp of aimS) sp.step(hs); slideS.step(hs); glowS.step(hs); weaveS.step(hs); shiverS.step(hs); }
    form.slide = slideS.v; reach = move && move.name === 'slither' ? move.reach * clamp(slideS.v / COIL_MOVE.slither.slide, 0, 1) : reach * Math.max(0, 1 - dt * 4);
    form.charge = clamp(glowS.v, 0, 1.2); form.shiver = clamp(shiverS.v, 0, 1);
    if (sleeping) settle();
    const am = norm(aimS.map(sp => sp.v));
    const hv = neck[NK - 1].map(sp => sp.v);
    tip[0] = hv[0] + am[0] * HEAD; tip[1] = hv[1] + am[1] * HEAD; tip[2] = hv[2] + am[2] * HEAD;
    if (solid) neckCurveSolid(); else neckCurve();
    form.jaw = jaw.v; form.hood = hood.v; form.clock = clock;
    form.aim.set(am[0], am[1], am[2]);
    { const e = N.n - 1, u = [N.U[e * 3], N.U[e * 3 + 1], N.U[e * 3 + 2]];
      form.mouth.set(tip[0] - am[0] * 1.4 - u[0] * 0.35, tip[1] - am[1] * 1.4 - u[1] * 0.35, tip[2] - am[2] * 1.4 - u[2] * 0.35); }
    form.grip = 1;
    form.puff = 0.06 * Math.sin(TAU * 0.25 * clock);
    // ---- its head, its heart (in its throat; not shown: its mouth glows), how far it has poured, its jaws and its face
    frameOf(sAt(SNOUT.skull), fr); form.head.set(...fr.C); form.focus.copy(form.head);
    frameOf(sAt(SNOUT.throat), fr); form.core.set(...fr.C);
    form.coreShow = solid && !sleeping ? smooth(0.55, 0.95, jaw.v) * 0.85 : 0;      // (solid: its throat's light as its jaws open; the leaves' mouth glows on its face)
    pourS = sleeping ? sA : form.state === 'idle' ? POUR_END : mix(sA, POUR_END, smooth(W.pour0, W.pour1, t));
    jaws();
    face.open = jaw.v;
    face.eyeOpen = form.eyeOpen = sleeping ? 0 : smooth(W.eyes, W.eyes + 0.5, t) * (1 + 0.4 * smooth(0.3, 1, hood.v));
    face.shown = sleeping ? 0 : form.state === 'idle' ? 1 : smooth(W.pour1 - 0.7, W.pour1 + 0.1, t);
    face.flare += (flareTo - face.flare) * (1 - Math.exp(-dt * (flareTo > face.flare ? 9 : 2.5)));
    // its belly's glow: brighter as its fire flares, breathing slowly
    form.glowK = (1 + 0.5 * face.flare) * (1 + 0.06 * Math.sin(TAU * 0.25 * clock + 1.3));
    const gy = heightAt(form.head.x, form.head.z);
    form.contacts[0].x = form.head.x; form.contacts[0].z = form.head.z;
    form.contacts[0].k = sleeping ? 0 : 0.5 * smooth(W.pour1 - 0.5, W.pour1 + 0.5, t) * (1 - smooth(4, 12, form.head.y - gy));
    form.place.x = form.head.x; form.place.z = form.head.z;
    form.body.x = form.head.x; form.body.z = form.head.z;
  };

  // ---- each leaf this frame: where it is on its body, and, while it wakes, where it lay on the rock as moss
  const breath = s => { const x = s * LS; return 0.12 * Math.max(0, Math.sin(TAU * 0.09 * clock - x * 0.11)) ** 2; };     // (its coils squeezing round the rock: a slow wave along them)
  form.write = (P, D, Sx, V, A, Z, G) => {
    const flare = hood.v, sleeping = form.state === 'asleep', t = form.state === 'idle' ? 1e9 : form.time;
    // (its neck: drawn down out of the rock, as far as the pour has reached; full grown 2.5 m behind it)
    const idle = form.state === 'idle', pour = pourS;
    frameOf(Math.min(1, pour), fj);
    const front = fj.C;
    for (let i = 0; i < count; i++) {
      const i3 = i * 3, i4 = i * 4, s = SL[i4], ca = SL[i4 + 1], sa = SL[i4 + 2], dp = SL[i4 + 3];
      frameOf(s, fr);
      const { C, T, U, B } = fr;
      const xs = fromSnout(s), hb = bump(xs, SNOUT.hood, SNOUT.hoodW) * flare;
      const sq = s < sA ? breath(s) : 0;
      const r = radius(s) * dp * (1 + 0.5 * sq), ru = r * (1 - 0.4 * hb), rb = r * (1 + 1.5 * hb);
      const cx = C[0] - U[0] * sq, cy = C[1] - U[1] * sq, cz = C[2] - U[2] * sq, cu = ca * ru;
      let p = [cx + U[0] * cu + B[0] * sa * rb, cy + U[1] * cu + B[1] * sa * rb, cz + U[2] * cu + B[2] * sa * rb];
      const d0 = DL[i3], d1 = DL[i3 + 1], d2 = DL[i3 + 2], x0 = XL[i3], x1 = XL[i3 + 1], x2 = XL[i3 + 2];
      let d = [T[0] * d0 + U[0] * d1 + B[0] * d2, T[1] * d0 + U[1] * d1 + B[1] * d2, T[2] * d0 + U[2] * d1 + B[2] * d2];
      let x = [T[0] * x0 + U[0] * x1 + B[0] * x2, T[1] * x0 + U[1] * x1 + B[1] * x2, T[2] * x0 + U[2] * x1 + B[2] * x2];
      let v = [U[0] * ca + B[0] * sa, U[1] * ca + B[1] * sa, U[2] * ca + B[2] * sa];      // (the way out of it there)
      if (hb > 0.01) {                                                   // (spread, its hood's leaves fan out round it)
        const kk = Math.min(1, hb) * 0.8;
        d = [mix(d[0], v[0] * 0.85 - T[0] * 0.35, kk), mix(d[1], v[1] * 0.85 - T[1] * 0.35, kk), mix(d[2], v[2] * 0.85 - T[2] * 0.35, kk)];
      }
      let z = SZ[i], g = 1, ao = AO[i];
      // ---- asleep, or not yet woken there: moss on the rock (its coils), or not there at all (between the arches, its neck)
      const tw = WAKE[i], k = sleeping ? 0 : s >= sA ? (idle ? 1 : clamp((pour - s) / POURED, 0, 1)) : smooth(tw, tw + 0.85, t);
      // (moss turning into its scales as it peels off the rock)
      const kind = ROCK[i] ? k : 1;
      if (Math.abs(LOOK[i4 + 1] - kind) > 1e-3 || (kind !== LOOK[i4 + 1] && (kind === 0 || kind === 1))) { LOOK[i4 + 1] = kind; form.lookChanged = true; }
      if (k < 1) {
        if (s < sA && touchAt(s) > 0.5) {
          // flat on the rock under where its body will be, in a band as wide as it is
          const inn = GAP + R_BODY - 0.35, ps = MOSS[i];
          const m = [C[0] - U[0] * inn + B[0] * sa * R_BODY * 1.15 + T[0] * ca * 0.6, C[1] - U[1] * inn + B[1] * sa * R_BODY * 1.15 + T[1] * ca * 0.6, C[2] - U[2] * inn + B[2] * sa * R_BODY * 1.15 + T[2] * ca * 0.6];
          const md = norm([T[0] * Math.cos(ps) + B[0] * Math.sin(ps), T[1] * Math.cos(ps) + B[1] * Math.sin(ps), T[2] * Math.cos(ps) + B[2] * Math.sin(ps)]);
          const mx = cross(U, md);
          const pop = 4 * k * (1 - k) * 1.5;                             // (it swells out past its place as it peels off the rock)
          p = [mix(m[0], p[0], k) + U[0] * pop, mix(m[1], p[1], k) + U[1] * pop, mix(m[2], p[2], k) + U[2] * pop];
          d = norm([mix(md[0], d[0], k), mix(md[1], d[1], k), mix(md[2], d[2], k)]);
          x = norm([mix(mx[0], x[0], k), mix(mx[1], x[1], k), mix(mx[2], x[2], k)]);
          v = norm([mix(U[0], v[0], k), mix(U[1], v[1], k), mix(U[2], v[2], k)]);
          z *= mix(0.8, 1, k); g = mix(0.7, 1, k); ao = mix(0.62, ao, k);
        } else if (s < sA) {
          // slung between the arches: it grows there as the swelling passes
          z *= k; p = [p[0] + U[0] * 1.2 * (1 - k), p[1] + U[1] * 1.2 * (1 - k), p[2] + U[2] * 1.2 * (1 - k)];
        } else {
          // its neck: drawn down out of the rock, each leaf where the pour has reached, coming in a little from above
          if (s > pour) p = [front[0], front[1], front[2]];
          else p = [p[0], p[1] + 1.4 * (1 - k), p[2]];
          z *= k; g = mix(0.6, 1, k);
        }
      }
      P[i3] = p[0] + v[0] * form.puff; P[i3 + 1] = p[1] + v[1] * form.puff; P[i3 + 2] = p[2] + v[2] * form.puff;
      D[i3] = d[0]; D[i3 + 1] = d[1]; D[i3 + 2] = d[2];
      Sx[i3] = x[0]; Sx[i3 + 1] = x[1]; Sx[i3 + 2] = x[2];
      V[i3] = v[0]; V[i3 + 1] = v[1]; V[i3 + 2] = v[2];
      A[i] = ao;
      if (Z) Z[i] = z;
      if (G) G[i] = g;
    }
  };
  form.update(0, null);
  return form;
}
