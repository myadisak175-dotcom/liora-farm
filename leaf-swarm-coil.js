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
   ITS HEAD (the user, 1 Dec 2026, of its head seen from the hill: "ปรับ design หน้าตา กับ ปาก ของงู ดีไหม ปาก มัน กลมอะ แล้ว ก็
   ตา อยาก ทำ เป็น แบบ เปลวไฟ อนิมะอะ"; asked, she chose a wide mouth with fangs): broad and flat as a dragon's, widest across its
   jaws behind its eyes, its snout flat; a crest of leaves for a brow over each eye, low in front and swept up behind
   (an angry V from in front); its lips a line along each side from its snout back under its eyes, its leaves kept off
   it so its mouth shows through even shut, its jaws hinged behind its eyes (FACE). Its eyes, the inside of its mouth and
   its fangs are not leaves: serpent-face.js draws them, off form.face. The swarm's own eyes and heart are not drawn on it.
   ITS SCALES (the same evening, her pictures of dark dragons glowing green: "แนวๆ นี้อะ"; asked, she chose its leaves laid
   as scales, dark, glowing green down its belly, a crest of spikes): from SCALES.lat back to its tail its leaves lie in
   rows round it, each row half a scale behind the last and each scale between two of the row before; its head's leaves
   scattered as before, lying flatter; a crest of spikes down its spine and a crown of them behind its eyes (CREST), its
   brows a ridge of thorns. Each leaf's kind is handed to the swarm (form.look: leaf-swarm.js draws scales, spikes and a
   belly's glow): asleep on the rock a leaf is moss, and turns into a scale as it peels off. form.surface and
   form.grownAt are for what hangs off it (serpent-mane.js, serpent-spirit-fire.js).

     createCoil(count, seed, { heightAt, perch }) -> form (as leaf-swarm-forms.js says), and
       form.wake()      wakes (once asleep); form.sleep(): moss again; form.skip(): awake at once
       form.asleep, form.waking (s into its waking, or -1), form.head (Vector3: the middle of its head), form.attach (where its
                        neck leaves the rock), form.coils (Vector3: the middle of its coils)
     form.look        its leaves' kinds (4 numbers a leaf: glow, scale, spike, length; form.lookChanged), form.glowK how
                        bright its belly glows, form.layout how many of each kind it has
     form.grownAt(s)  how much of it is there at s (0 its tail .. 1 its snout) now (0 asleep; 1 awake)
     form.face        its face this frame, for serpent-face.js: eyes [{ at, dir (the way its fire streams: back, out and
                        up), side }], eyeOpen, open (its jaws, 0 shut .. 1 roaring), flare (its fire flaring 0..1), shown (how
                        much of its head is there 0..1), hinge (m back from its snout), lip { ca, sa }, radii(x) -> [half
                        height, half width] x m back from its snout, point(x, u, b, jaw, out): a point of its head x m back,
                        u up and b across (m) on its top jaw (+1) or its bottom (-1) as that jaw is turned now; turn(v, x, jaw,
                        out): a way at x turned as that jaw is; frame(x, out): its frame there { C, T, U, B };
                        surface(x, a, depth, outP, outN): a point of its body as its scales lie now, x m back from its
                        snout, a round from its top, and the way out of it there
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

export const COIL_MOVES = [];
// its waking, s from form.wake(): its coils swell out of the moss from its tail on; its neck pours down and its head is
// made; its eyes open; it rears, roars, settles
export const COIL_WAKE = { peel0: 1.2, peel1: 6.0, pour0: 5.8, pour1: 8.4, eyes: 8.8, rear: 9.7, roar: 10.6, settle: 12.4, end: 13.6 };

const R_BODY = 1.8, GAP = 0.6;               // m: its body's half thickness; how far its belly keeps off the rock (a ledge's edges are broken and jut)
const LEAN = 0.375;                          // a ledge's faces lean back so far for a metre down (its "step" over its "layer")
const HEAD = 6.2;                            // m: its head's length, from the back of its skull to its snout
const SNOUT = { throat: 4.1, skull: 3.7, hood: 8.4, hoodW: 1.7 };      // m back from its snout: its heart (in its throat), its head's middle, its hood (and the hood's half width)
// its face, m back from its snout and radians round from its top: its jaws' hinge (behind its eyes: its mouth runs back
// under them); its eyes; its lips' line round each side (below its middle) and the gap its leaves keep off it (its mouth
// shows through even shut, the gap narrowing to nothing at the hinge); how flat and broad its head is; its brows
const FACE = { hinge: 4.7, eyes: 3.45, eyeA: 1.0, lip: 1.96, gap: 0.075, flatU: 0.42, flatB: 0.22, brows: 54 };
// how thick its head is from its snout back (m back, m): broad, widest across its jaws, narrow behind its skull, its hood
// after; past the last its neck's own
const HEAD_R = [[0, 0.74], [0.9, 1.3], [2.0, 1.95], [3.1, 2.42], [4.2, 2.72], [5.2, 2.58], [6.2, 2.0], [6.9, 1.45], [7.6, 1.55], [8.3, 1.62]];
function headR(x) {
  const n = HEAD_R.length;
  if (x <= 0) return HEAD_R[0][1];
  if (x >= HEAD_R[n - 1][0]) return HEAD_R[n - 1][1];
  let i = 0;
  while (x > HEAD_R[i + 1][0]) i++;
  const y1 = HEAD_R[i][1], y2 = HEAD_R[i + 1][1], y0 = i > 0 ? HEAD_R[i - 1][1] : 2 * y1 - y2, y3 = i < n - 2 ? HEAD_R[i + 2][1] : 2 * y2 - y1;
  const t = (x - HEAD_R[i][0]) / (HEAD_R[i + 1][0] - HEAD_R[i][0]);
  return 0.5 * (2 * y1 + (-y0 + y2) * t + (2 * y0 - 5 * y1 + 4 * y2 - y3) * t * t + (-y0 + 3 * y1 - 3 * y2 + y3) * t * t * t);
}
const flatAt = x => 1 - smooth(5.8, 7.2, x);                            // (how much of its head's flatness there: none on its neck)
const jawAt = x => smooth(FACE.hinge + 0.5, FACE.hinge - 0.7, x);         // (how much a jaw's turn moves it there: none behind the hinge)
const STEP_S = 0.25, STEP_N = 0.25;          // m: its body's frames on the rock, and along its neck
const BELLY = 0.72 * Math.PI;                // round from its back: no leaves past this where it lies on the rock
const SIZE = { body: 2.7, neck: 2.0, head: 0.95, tail: 1.9 };   // how big its leaves are (of the swarm's own: 2.7 is 2.7 times as long and 1.85 times as wide)
const NECK_W = [0, 4.8, 5.6, 6.4, 7.4, 8.4, 9.6, 11, 12.5];     // its neck's springs, from the rock on (radians a second): heavy near the rock, quicker toward its head
// its scales (from so far back from its snout to its tail; in front of it its head's leaves are scattered): their length
// (m, before their size), how far behind the row before the next row lies (of their length), how far apart round it (of
// their width: under 1, overlapping)
const SCALES = { lat: 5.4, base: 0.47, step: 0.52, round: 0.8 };
// its crest: spikes along its spine from so far back from its snout (m), so far apart along its neck and its body, leaning
// back so far from lying along it (rad); its crown, so many either side behind its eyes
const CREST = { from: 4.5, neck: 0.95, body: 1.3, lean: 0.62, crown: 5 };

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

export function createCoil(count, seed, { heightAt = () => 0, perch } = {}) {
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

  // ---- how thick it is along it (m), how big its leaves there; its hood and head
  function radius(s) {
    const x = fromSnout(s);                                              // m from its snout
    let r = R_BODY;
    r *= 0.16 + 0.84 * smooth(0, 13, s * L0);                             // its tail
    r *= mix(0.9, 1, smooth(LN0 - 2, LN0 + 8, x));                       // its neck a little thinner
    if (x < HEAD_R[HEAD_R.length - 1][0]) return headR(x);               // its head (HEAD_R), into its neck
    return r;
  }
  const leafSize = s => {
    const x = fromSnout(s);
    return mix(SIZE.head, mix(SIZE.neck, mix(SIZE.tail, SIZE.body, smooth(0, 14, s * L0)), smooth(LN0 - 1, LN0 + 6, x)), smooth(HEAD - 0.5, HEAD + 3, x));
  };
  const areaOf = z => z * (1 + z) / 2;                                    // (a leaf's length grows with its size, its width half as fast)
  let wMax = 0;
  for (let i = 0; i <= 400; i++) { const s = i / 400; wMax = Math.max(wMax, radius(s) * (1 + 0.6 * bump(fromSnout(s), SNOUT.hood, SNOUT.hoodW)) / areaOf(leafSize(s))); }
  const touchAt = s => { if (s >= sA) return 0; const f = Math.min(last, Math.round(s / sA * last)); return S.touch[f]; };
  const crestLen = x => mix(1.3, 2.0, smooth(4.5, 7.5, x)) * mix(1, 0.85, smooth(9, 20, x)) * mix(1, 0.3, smooth(L0 - 16, L0, x));      // (m: a spike of its crest x m back from its snout)

  // ---- its leaves' places. Since 1 Dec 2026 laid as a dragon's scales (her pictures of dark dragons glowing green: "แนวๆ
  // นี้อะ"; asked, she chose its leaves laid as scales, dark, glowing green down its belly, a crest of spikes): its head
  // (in front of SCALES.lat) scattered as before, as thick as it is broad, each leaf on its top jaw or its bottom one and
  // kept off its lips, lying flatter; its brows; its crest (spikes); from SCALES.lat back to its tail its scales in rows
  // (scaleRows); the rest of its leaves under them, hiding any gap. Each leaf's kind (form.look, as leaf-swarm.js draws
  // it): how much it glows (its belly), a scale (once awake: asleep on the rock it is moss), a spike, its length
  const raw = [], LIP = FACE.lip, sLat = 1 - SCALES.lat / L0;
  // (its head as thick with leaves as the old scattering made it: its share of them)
  let wHead = 0, wAll = 0;
  for (let i = 0; i < 4000; i++) {
    const s = (i + 0.5) / 4000, x = fromSnout(s);
    const w = radius(s) * (1 + 0.6 * bump(x, SNOUT.hood, SNOUT.hoodW)) / areaOf(leafSize(s)) * (touchAt(s) > 0.5 ? BELLY / Math.PI : 1);
    wAll += w; if (x < SCALES.lat) wHead += w;
  }
  const nHead = Math.round((count - 2 * FACE.brows) * wHead / wAll);
  while (raw.length < nHead) {
    const s = sLat + rnd() * (1 - sLat), x = fromSnout(s), hoodK = bump(x, SNOUT.hood, SNOUT.hoodW), r = radius(s) * (1 + 0.6 * hoodK);
    if (rnd() * wMax * 1.02 > r / areaOf(leafSize(s))) continue;
    let a = (rnd() * 2 - 1) * Math.PI;
    const depth = 1.03 - 0.36 * Math.pow(rnd(), 1.6);
    // (in front of its jaws' hinge: on its top jaw or its bottom one, and kept off its lips' line, the gap narrowing to
    // nothing at the hinge; its leaves squeezed up or down, as thick as before)
    const aa = Math.abs(a), sg = a < 0 ? -1 : 1, upper = aa < LIP ? 1 : 0;
    const gap = x < FACE.hinge + 0.3 ? FACE.gap * smooth(FACE.hinge + 0.3, FACE.hinge - 1.0, x) : 0;
    if (gap > 0) a = sg * (upper ? aa * (LIP - gap) / LIP : LIP + gap + (aa - LIP) * (Math.PI - LIP - gap) / (Math.PI - LIP));
    const radial = [0, Math.cos(a), Math.sin(a)];                        // (T, U, B): 0 along, cos out, sin across
    const head = 1 - smooth(HEAD - 0.4, HEAD + 0.6, x);
    const j = [(rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.08];
    const out = (0.24 + 0.2 * hoodK) * (1 - 0.3 * head) * 0.2 + (!upper && x < FACE.hinge ? 0.12 : 0);      // (lying flatter, as scales; its chin's standing out a little)
    let d = norm([-0.96 + j[0], radial[1] * out + j[1], radial[2] * out + j[2]]);
    if (x < 0.4) d = norm([-1, radial[1] * 0.3, radial[2] * 0.3]);
    let sd = cross(d, radial);
    if (len(sd) < 0.15) sd = cross(d, [0, 1, 0]);
    sd = norm(sd);
    if (dot(cross(sd, d), radial) < 0) sd = scale(sd, -1);
    const roll = (rnd() - 0.5) * 0.3, ww = cross(d, sd);
    sd = norm(add(scale(sd, Math.cos(roll)), scale(ww, Math.sin(roll))));
    const ao = clamp((1 - smooth(0.67, 1.03, depth)) * 0.75 + 0.05, 0, 1);
    raw.push({ s, a, depth, d, sd, ao, moss: rnd() * TAU, jit: rnd(), upper });
  }
  // its brows: a ridge of leaves over each eye, from low on its snout in front of the eye back and up over it, standing
  // out higher and bigger behind (from in front an angry V); lying along it, back and out, their faces forward; in shade;
  // slender as spikes (a ridge of thorns), not glowing
  for (const side of [1, -1]) {
    for (let i = 0; i < FACE.brows; i++) {
      const q = (i + rnd()) / FACE.brows, x = mix(FACE.eyes - 1.15, FACE.eyes + 0.95, q) + (rnd() - 0.5) * 0.2;
      const a = side * (mix(FACE.eyeA - 0.45, FACE.eyeA - 0.02, q) + (rnd() - 0.5) * 0.08);
      const radial = [0, Math.cos(a), Math.sin(a)];
      const d = norm([-0.8 + (rnd() - 0.5) * 0.2, 0.22 + 0.12 * q + (rnd() - 0.5) * 0.2, side * 0.56 + (rnd() - 0.5) * 0.2]);      // (along its brow's line, back and out)
      let sd = norm(cross([1, 0, 0], d));
      const roll = (rnd() - 0.5) * 0.5, ww = cross(d, sd);
      sd = norm(add(scale(sd, Math.cos(roll)), scale(ww, Math.sin(roll))));
      if (dot(cross(d, sd), radial) < 0) sd = scale(sd, -1);
      raw.push({ s: 1 - x / L0, a, depth: mix(1.0, 1.08, q) + (rnd() - 0.5) * 0.04, d, sd, ao: 0.42, moss: rnd() * TAU, jit: rnd(), upper: 1,
        lift: 0.04 + 0.45 * Math.pow(q, 1.4) + (rnd() - 0.5) * 0.08, size: mix(1.1, 1.45, q), spike: 0.7, base: SCALES.base * 1.25 });
    }
  }
  // its crest: spikes standing up along its spine from the top of its head to its tail, leaning back, longest behind its
  // head; a crown of them either side of it behind its eyes, swept back and out. A spike's flat faces to its sides (seen
  // whole from beside it), its tip curving back
  const spike = (x, a, length, lean, out) => {
    const radial = [0, Math.cos(a), Math.sin(a)], tang = [0, -Math.sin(a), Math.cos(a)], sg = a < 0 ? -1 : 1;
    const d = norm([-Math.cos(lean), radial[1] * Math.sin(lean) + tang[1] * out * sg, radial[2] * Math.sin(lean) + tang[2] * out * sg]);
    let sd = norm(cross(tang, d));
    if (sd[0] > 0) sd = scale(sd, -1);
    raw.push({ s: 1 - x / L0, a, depth: 1.0, d, sd, ao: 0.1, moss: rnd() * TAU, jit: rnd(), upper: Math.abs(a) < LIP ? 1 : 0, size: 1, spike: 1, base: length, glow: 1 });
  };
  for (const side of [1, -1]) for (let i = 0; i < CREST.crown; i++) { const q = i / (CREST.crown - 1); spike(mix(2.9, 6.3, q), side * mix(0.46, 0.3, q), mix(0.95, 2.3, q), mix(0.5, 0.42, q), 0.32); }
  for (let x = CREST.from; x < L0 - 0.8; x += x < LN0 ? CREST.neck : CREST.body) spike(x, 0, crestLen(x), CREST.lean, 0);
  // its scales in rows from SCALES.lat back to its tail: the next row SCALES.step of a scale behind, each scale of it
  // between two of the row before; round it as many as it is broad (SCALES.round of their width apart: overlapping), more
  // where its hood spreads; on the rock none on its belly. As big as they need to be (f) for its leaves to go round
  function scaleRows(f, put) {
    let x = SCALES.lat, row = 0, n = 0;
    while (x < L0 - 0.15) {
      const s = 1 - x / L0, z = leafSize(s) * f, hw = SCALES.base * 0.36 * mix(1, z, 0.5);
      const r = radius(s) * (1 + 0.45 * bump(x, SNOUT.hood, SNOUT.hoodW)), fl = flatAt(x), ru = r * (1 - FACE.flatU * fl), rb = r * (1 + FACE.flatB * fl);
      const m = Math.max(5, Math.round(TAU * Math.sqrt((ru * ru + rb * rb) / 2) / (2 * hw * SCALES.round)));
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
    raw.push({ s, a, depth, d, sd, ao, moss: rnd() * TAU, jit: rnd(), upper: 1, size, glow });
  };
  scaleRows(scaleF, (x, a, z, j, m, step) => {
    const xx = x + (rnd() - 0.5) * 0.08 * step, aa = wrap(a + (rnd() - 0.5) * 0.08 * TAU / m), s = 1 - xx / L0;
    const depth = (m & 1) && j === m - 1 ? 1.0 : 1.0 + 0.012 * ((j & 1) * 2 - 1);      // (side by side, one a little over the next)
    const belly = Math.max(0, -Math.cos(aa));
    scaleLeaf(s, aa, depth, z, clamp(0.08 + belly * 0.3 * touchAt(s), 0, 1), glowAt(xx, aa));
  });
  const layout = { head: nHead, brows: 2 * FACE.brows, spikes: before - nHead - 2 * FACE.brows, scales: raw.length - before, under: count - raw.length, scaleSize: +scaleF.toFixed(3) };
  // the rest of its leaves under its scales (hiding a gap where its body bends or its hood spreads)
  while (raw.length < count) {
    const s = rnd() * sLat, x = fromSnout(s);
    if (rnd() > (1 + 2 * bump(x, SNOUT.hood, SNOUT.hoodW)) / 3) continue;
    const a = (rnd() * 2 - 1) * Math.PI;
    if (touchAt(s) > 0.5 && Math.abs(a) > BELLY) continue;
    scaleLeaf(s, a, 0.82 + 0.1 * rnd(), leafSize(s) * scaleF, 0.6, 0);
  }
  raw.sort((p, q) => p.s - q.s);                                         // (leaf i the i-th from its tail)
  const SL = new Float32Array(count * 4), DL = new Float32Array(count * 3), XL = new Float32Array(count * 3), AO = new Float32Array(count), SZ = new Float32Array(count);
  const MOSS = new Float32Array(count), WAKE = new Float32Array(count), LIFT = new Float32Array(count), UPPER = new Uint8Array(count), ROCK = new Uint8Array(count);
  const LOOK = new Float32Array(count * 4);
  raw.forEach((r, i) => {
    SL.set([r.s, Math.cos(r.a), Math.sin(r.a), r.depth], i * 4); DL.set(r.d, i * 3); XL.set(r.sd, i * 3); AO[i] = r.ao; SZ[i] = r.size || leafSize(r.s);
    MOSS[i] = r.moss; LIFT[i] = r.lift || 0; UPPER[i] = r.upper;
    ROCK[i] = r.s < sA && touchAt(r.s) > 0.5 ? 1 : 0;                    // (asleep, moss on the rock)
    LOOK.set([r.glow || 0, ROCK[i] ? 0 : 1, r.spike || 0, r.base || SCALES.base], i * 4);
    // when it wakes: from where its neck leaves the rock back along it to its tail (peel); down its neck to its snout (pour)
    WAKE[i] = r.s < sA ? mix(COIL_WAKE.peel0, COIL_WAKE.peel1 - 0.9, 1 - r.s / sA) + (r.jit - 0.5) * 0.3
      : mix(COIL_WAKE.pour0, COIL_WAKE.pour1 - 0.5, Math.pow((r.s - sA) / (1 - sA), 0.85)) + (r.jit - 0.5) * 0.12;
  });

  // ---- its neck: springs in the world, from where it leaves the rock (held) to the back of its head
  const NK = NECK.length;
  const neck = NECK.map((q, k) => [0, 1, 2].map(() => new Spring(0, NECK_W[Math.min(k + 1, NECK_W.length - 1)], 0.62)));
  const hood = new Spring(0.3, 7, 0.6), jaw = new Spring(0.05, 18, 0.55);
  const aimS = [new Spring(0, 5, 0.8), new Spring(-0.2, 5, 0.8), new Spring(1, 5, 0.8)];
  const heading = new Heading(Math.atan2(-ahead0[0], -ahead0[2]), 0.55, 1.6);
  const look = new THREE.Vector3(attach.x - ahead0[0] * 20, attach.y - 11, attach.z - ahead0[2] * 20);
  const neckAt = (k, out) => {                                           // where the k-th of its neck hangs at rest (its way out: heading)
    const q = NECK[k], ox = Math.sin(heading.yaw), oz = Math.cos(heading.yaw);
    out[0] = attach.x + ahead0[0] * q[0] + ox * q[1]; out[1] = attach.y + q[2]; out[2] = attach.z + ahead0[2] * q[0] + oz * q[1];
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
  let coilMid = [0, 0, 0];
  { let n = 0; for (let f = 0; f < S.n; f += 4) { if (S.touch[f] < 0.5) continue; coilMid = add(coilMid, [S.C[f * 3], S.C[f * 3 + 1], S.C[f * 3 + 2]]); n++; } coilMid = scale(coilMid, 1 / Math.max(1, n)); }
  const form = {
    name: 'coil', count, height: 20, state: 'asleep', time: 0, move: null, beat: 'งูใบไม้ · หลับเป็นตะไคร่', grip: 1, puff: 0,
    place: { x: attach.x, z: attach.z }, get heading() { return heading.yaw; },
    core: new THREE.Vector3(), coreShow: 0, coreSize: 2.4, eyes: [], eyeOpen: 0,        // (its eyes and its mouth's glow are its face's: form.face)
    contacts: [{ x: 0, z: 0, r: 3.6, k: 0 }], focus: new THREE.Vector3(), onEvent: null, body: { x: attach.x, z: attach.z, r: 0 },
    head: new THREE.Vector3(), attach: attach.clone(), coils: new THREE.Vector3(...coilMid), length: L0,
    look: LOOK, lookChanged: true, glowK: 1, layout,                      // (its leaves' kinds, leaf-swarm.js: scales, spikes, its belly's glow; how many of each)
    get asleep() { return form.state === 'asleep'; }, get waking() { return form.state === 'enter' ? form.time : -1; },
  };
  let clock = rnd() * 10, hoodWait = 3, hoodHold = 0, roared = false, woke = false;
  const emit = e => form.onEvent?.(e);
  form.wake = () => { if (form.state !== 'asleep') return false; form.state = 'enter'; form.time = 0; roared = false; woke = false; return true; };
  form.sleep = () => { form.state = 'asleep'; form.time = 0; settle(); };
  form.skip = () => { form.state = 'idle'; form.time = COIL_WAKE.end; roared = woke = true; };
  form.enter = () => form.skip();
  // for a page's camera: how far along it (0..1) its swelling and its pour have come at t s into its waking; a point on
  // its middle line at s
  form.peelAt = t => sA * (1 - clamp((t - COIL_WAKE.peel0) / (COIL_WAKE.peel1 - 0.9 - COIL_WAKE.peel0), 0, 1));
  form.pourAt = t => Math.min(1, mix(sA, 1 + 2.5 / L0, smooth(COIL_WAKE.pour0, COIL_WAKE.pour1, t)));
  form.at = (s, out = new THREE.Vector3()) => { frameOf(clamp(s, 0, 1), fr); return out.set(fr.C[0], fr.C[1], fr.C[2]); };
  // how much of it is there at s (0..1) now: its coils swelling out of the moss, its neck and head pouring down (none asleep)
  form.grownAt = (s) => {
    if (form.state === 'asleep') return 0;
    if (form.state === 'idle') return 1;
    const t = form.time;
    if (s >= sA) return clamp((mix(sA, 1 + 2.5 / L0, smooth(COIL_WAKE.pour0, COIL_WAKE.pour1, t)) - s) / (2.5 / L0), 0, 1);
    const tw = mix(COIL_WAKE.peel0, COIL_WAKE.peel1 - 0.9, 1 - s / sA);
    return smooth(tw, tw + 0.85, t);
  };
  form.sA = sA;                                         // (the swarm brings it up awake: a change of shape, or a fight begun again)

  // ---- its jaws this frame: turned about a line across its head at the hinge, at its lips' height (its top jaw up a
  // little, its bottom one well down); in front of the hinge wholly, behind it not at all (jawAt)
  const jawNow = { H: [0, 0, 0], k: [0, 0, 1], up: 0, down: 0 };
  const turnAbout = (v, ang, k) => {
    const c = Math.cos(ang), sn = Math.sin(ang), kv = cross(k, v), kd = dot(k, v);
    return [v[0] * c + kv[0] * sn + k[0] * kd * (1 - c), v[1] * c + kv[1] * sn + k[1] * kd * (1 - c), v[2] * c + kv[2] * sn + k[2] * kd * (1 - c)];
  };
  // (as matrices for its leaves: wholly turned in front of the hinge, most of them; each its own on the ramp to it)
  const turnMatrix = (ang, k, R) => {
    const c = Math.cos(ang), sn = Math.sin(ang), t = 1 - c, x = k[0], y = k[1], z = k[2];
    R[0] = c + x * x * t; R[1] = x * y * t - z * sn; R[2] = x * z * t + y * sn;
    R[3] = y * x * t + z * sn; R[4] = c + y * y * t; R[5] = y * z * t - x * sn;
    R[6] = z * x * t - y * sn; R[7] = z * y * t + x * sn; R[8] = c + z * z * t;
    return R;
  };
  const mulR = (R, a, o = 0) => {
    const x = a[0] - o[0], y = a[1] - o[1], z = a[2] - o[2];
    a[0] = o[0] + R[0] * x + R[1] * y + R[2] * z; a[1] = o[1] + R[3] * x + R[4] * y + R[5] * z; a[2] = o[2] + R[6] * x + R[7] * y + R[8] * z;
  };
  const ZERO = [0, 0, 0], Rup = new Float64Array(9), Rdn = new Float64Array(9), Rk = new Float64Array(9);
  const fj = { C: [0, 0, 0], T: [0, 0, 0], U: [0, 0, 0], B: [0, 0, 0] }, fq = { C: [0, 0, 0], T: [0, 0, 0], U: [0, 0, 0], B: [0, 0, 0] };
  function jaws() {
    const sH = sAt(FACE.hinge);
    frameOf(sH, fj);
    const ru = radius(sH) * (1 - FACE.flatU * flatAt(FACE.hinge));
    jawNow.H = add(fj.C, scale(fj.U, Math.cos(FACE.lip) * ru * 0.8));
    jawNow.k = norm(fj.B.slice());
    jawNow.up = jaw.v * 0.22; jawNow.down = -jaw.v * 0.62;
    turnMatrix(jawNow.up, jawNow.k, Rup); turnMatrix(jawNow.down, jawNow.k, Rdn);
  }
  // ---- its face (serpent-face.js draws its eyes, the inside of its mouth and its fangs off this)
  const face = form.face = {
    eyes: [{ at: new THREE.Vector3(), dir: new THREE.Vector3(), side: 1 }, { at: new THREE.Vector3(), dir: new THREE.Vector3(), side: -1 }],
    eyeOpen: 0, open: 0, flare: 0, shown: 0, hinge: FACE.hinge, lip: { ca: Math.cos(FACE.lip), sa: Math.sin(FACE.lip) },
    radii: x => { const r = radius(sAt(x)), f = flatAt(x); return [r * (1 - FACE.flatU * f), r * (1 + FACE.flatB * f)]; },
    frame: (x, out = fq) => frameOf(sAt(x), out),
    point: (x, u, b, jw, out) => {
      frameOf(sAt(x), fq);
      let p = [fq.C[0] + fq.U[0] * u + fq.B[0] * b, fq.C[1] + fq.U[1] * u + fq.B[1] * b, fq.C[2] + fq.U[2] * u + fq.B[2] * b];
      const ang = (jw > 0 ? jawNow.up : jawNow.down) * jawAt(x);
      if (ang !== 0) p = add(jawNow.H, turnAbout(sub(p, jawNow.H), ang, jawNow.k));
      out[0] = p[0]; out[1] = p[1]; out[2] = p[2];
      return out;
    },
    turn: (v, x, jw, out) => {
      const ang = (jw > 0 ? jawNow.up : jawNow.down) * jawAt(x), w = ang !== 0 ? turnAbout(v, ang, jawNow.k) : v;
      out[0] = w[0]; out[1] = w[1]; out[2] = w[2];
      return out;
    },
    // a point of its body as its scales lie now, x m back from its snout, a round from its top (as a leaf's), so deep (1:
    // where its scales lie), and the way out of it there (its hood, its breath, its flat head, its jaws as its leaves have them)
    surface: (x, a, depth, outP, outN) => {
      const s = sAt(x);
      frameOf(s, fq);
      const C = fq.C, U = fq.U, B = fq.B, ca = Math.cos(a), sa = Math.sin(a);
      const hb = bump(x, SNOUT.hood, SNOUT.hoodW) * hood.v, fl = flatAt(x), sq = s < sA ? breath(s) : 0;
      const fu = 1 - FACE.flatU * fl, fb = 1 + FACE.flatB * fl;
      const r = radius(s) * depth * (1 + 0.5 * sq), ru = r * (1 - 0.4 * hb) * fu, rb = r * (1 + 1.5 * hb) * fb;
      let p = [0, 1, 2].map(c => C[c] - U[c] * sq + U[c] * ca * ru + B[c] * sa * rb);
      let n = norm([0, 1, 2].map(c => U[c] * ca * fb + B[c] * sa * fu));
      p = [0, 1, 2].map(c => p[c] + n[c] * form.puff);
      const ang = (Math.abs(a) < FACE.lip ? jawNow.up : jawNow.down) * jawAt(x);
      if (ang !== 0) { p = add(jawNow.H, turnAbout(sub(p, jawNow.H), ang, jawNow.k)); n = turnAbout(n, ang, jawNow.k); }
      outP[0] = p[0]; outP[1] = p[1]; outP[2] = p[2];
      if (outN) { outN[0] = n[0]; outN[1] = n[1]; outN[2] = n[2]; }
      return outP;
    },
  };
  const P3 = [0, 0, 0], D3 = [0, 0, 0];
  form.attack = () => false;
  settle();

  form.update = (dt, lookAt) => {
    if (lookAt) look.copy(lookAt);
    clock += dt;
    if (form.state !== 'idle') form.time += dt;
    if (form.state === 'enter' && form.time >= COIL_WAKE.end) form.state = 'idle';
    const W = COIL_WAKE, t = form.state === 'idle' ? W.end + 1 : form.time, sleeping = form.state === 'asleep';
    // its head turns after her, heavily (when it is awake)
    if (!sleeping) heading.toward(Math.atan2(look.x - attach.x, look.z - attach.z), dt, 1); else heading.hold(dt);
    // ---- its neck: hanging toward her, swaying; rearing and roaring as it wakes
    const w = TAU * 0.11 * clock;
    let rear = 0, thrust = 0, hoodTo = 0.35, jawTo = 0.05, tremble = 0, flareTo = 0;
    form.beat = sleeping ? 'งูใบไม้ · หลับเป็นตะไคร่' : 'งูใบไม้ · รัดซุ้ม';
    if (form.state === 'enter') {
      if (t < W.pour1) form.beat = 'ตื่น…';
      rear = smooth(W.rear, W.rear + 0.7, t) * (1 - smooth(W.roar, W.roar + 0.25, t));
      thrust = smooth(W.roar, W.roar + 0.22, t) * (1 - smooth(W.settle, W.end, t));
      if (t >= W.rear && t < W.settle) { hoodTo = mix(1.1, 1.45, smooth(W.roar, W.roar + 0.2, t)); jawTo = t < W.roar ? 0.3 : 1; flareTo = t < W.roar ? 0.45 : 1; form.beat = t < W.roar ? 'ง้าง…' : 'คำราม!'; }
      if (t >= W.roar && t < W.settle - 0.4) tremble = 1;
      if (!woke && t >= W.eyes) { woke = true; emit({ type: 'wake', at: form.head.clone() }); }
      if (!roared && t >= W.roar + 0.05) { roared = true; emit({ type: 'roar', at: form.head.clone(), power: 0.9 }); }
    } else if (!sleeping) {
      hoodWait -= dt;
      if (hoodWait < 0 && hoodHold <= 0) { hoodHold = 1.6; hoodWait = 5 + rnd() * 4; }
      if (hoodHold > 0) { hoodHold -= dt; hoodTo = 1; jawTo = 0.25; flareTo = 0.4; form.beat = 'งูใบไม้ · แผ่แม่เบี้ย'; }
    }
    const ox = Math.sin(heading.yaw), oz = Math.cos(heading.yaw);
    for (let k = 0; k < NK; k++) {
      neckAt(k, W3);
      const q = (k + 1) / NK, sw = q * q;
      W3[0] += Math.cos(heading.yaw) * Math.sin(w + k * 0.5) * 0.9 * sw; W3[2] += -Math.sin(heading.yaw) * Math.sin(w + k * 0.5) * 0.9 * sw;
      W3[1] += Math.sin(w * 1.7 + k * 0.6) * 0.35 * sw;
      // rearing: its head drawn up and back toward the rock; roaring: thrust out toward her and down
      W3[0] += ox * (-3.8 * rear + 2.6 * thrust) * q * q; W3[2] += oz * (-3.8 * rear + 2.6 * thrust) * q * q;
      W3[1] += (3.4 * rear - 0.6 * thrust) * q * q;
      if (tremble) { W3[0] += Math.sin(clock * 53 + k) * 0.05 * q; W3[1] += Math.sin(clock * 61 + k * 2) * 0.05 * q; }
      for (let c = 0; c < 3; c++) neck[k][c].to = W3[c];
    }
    hood.to = hoodTo; jaw.to = jawTo;
    // its head looks at her, down a little (no further round than its neck allows)
    const hb = neck[NK - 1].map(sp => sp.v);
    let aim = norm([look.x - hb[0], look.y - hb[1], look.z - hb[2]]);
    const flat = Math.hypot(aim[0], aim[2]) || 1, off = wrap(Math.atan2(aim[0], aim[2]) - heading.yaw), yaw = heading.yaw + clamp(off, -1.0, 1.0);
    aim = norm([Math.sin(yaw) * flat, mix(clamp(aim[1] - 0.12 + 0.3 * rear + (hoodHold > 0 ? 0.14 : 0), -0.5, 0.25), 0.08, thrust), Math.cos(yaw) * flat]);
    aimS.forEach((sp, c) => { sp.to = aim[c]; });
    const n = Math.max(1, Math.ceil(dt / SUB)), hs = dt / n;
    for (let i = 0; i < n; i++) { for (const p of neck) for (const sp of p) sp.step(hs); hood.step(hs); jaw.step(hs); for (const sp of aimS) sp.step(hs); }
    if (sleeping) settle();
    const am = norm(aimS.map(sp => sp.v));
    const hv = neck[NK - 1].map(sp => sp.v);
    tip[0] = hv[0] + am[0] * HEAD; tip[1] = hv[1] + am[1] * HEAD; tip[2] = hv[2] + am[2] * HEAD;
    neckCurve();
    form.grip = 1;
    form.puff = 0.06 * Math.sin(TAU * 0.25 * clock);
    // ---- its head, its heart (in its throat; not shown: its mouth glows), its jaws and its face
    frameOf(sAt(SNOUT.skull), fr); form.head.set(...fr.C); form.focus.copy(form.head);
    frameOf(sAt(SNOUT.throat), fr); form.core.set(...fr.C);
    form.coreShow = 0;
    jaws();
    face.open = jaw.v;
    face.eyeOpen = sleeping ? 0 : smooth(W.eyes, W.eyes + 0.5, t) * (1 + 0.4 * smooth(0.3, 1, hood.v));
    face.shown = sleeping ? 0 : form.state === 'idle' ? 1 : smooth(W.pour1 - 0.7, W.pour1 + 0.1, t);
    face.flare += (flareTo - face.flare) * (1 - Math.exp(-dt * (flareTo > face.flare ? 9 : 2.5)));
    // its belly's glow: brighter as its fire flares, breathing slowly
    form.glowK = (1 + 0.5 * face.flare) * (1 + 0.06 * Math.sin(TAU * 0.25 * clock + 1.3));
    {
      const [ru, rb] = face.radii(FACE.eyes), ce = Math.cos(FACE.eyeA), se = Math.sin(FACE.eyeA);
      frameOf(sAt(FACE.eyes), fr);
      for (const e of face.eyes) {
        face.point(FACE.eyes, ce * ru * 1.02, e.side * se * rb * 1.02, 1, P3);
        e.at.set(P3[0], P3[1], P3[2]);
        const dir = norm(add(add(scale(fr.T, -0.55), scale(fr.B, e.side * 0.8)), scale(fr.U, 0.12)));      // (out to its side and back: from in front, out)
        face.turn(dir, FACE.eyes, 1, D3);
        e.dir.set(D3[0], D3[1], D3[2]);
      }
    }
    const gy = heightAt(form.head.x, form.head.z);
    form.contacts[0].x = form.head.x; form.contacts[0].z = form.head.z;
    form.contacts[0].k = sleeping ? 0 : 0.5 * smooth(W.pour1 - 0.5, W.pour1 + 0.5, t) * (1 - smooth(4, 12, form.head.y - gy));
    form.place.x = form.head.x; form.place.z = form.head.z;
    form.body.x = form.head.x; form.body.z = form.head.z;
  };

  // ---- each leaf this frame: where it is on its body, and, while it wakes, where it lay on the rock as moss
  const breath = s => { const x = s * LS; return 0.12 * Math.max(0, Math.sin(TAU * 0.09 * clock - x * 0.11)) ** 2; };     // (its coils squeezing round the rock: a slow wave along them)
  form.write = (P, D, Sx, V, A, Z, G) => {
    const flare = hood.v, W = COIL_WAKE, sleeping = form.state === 'asleep', t = form.state === 'idle' ? 1e9 : form.time;
    const J = jawNow, jawsOpen = J.up !== 0 || J.down !== 0;
    // (its neck and head: drawn down out of the rock, as far as the pour has reached; full grown 2.5 m behind it)
    const POURED = 2.5 / L0, idle = form.state === 'idle';
    const pour = sleeping ? sA : idle ? 1 + POURED : mix(sA, 1 + POURED, smooth(W.pour0, W.pour1, t));
    const front = frameOf(Math.min(1, pour), { C: [0, 0, 0], T: [0, 0, 0], U: [0, 0, 0], B: [0, 0, 0] }).C;
    for (let i = 0; i < count; i++) {
      const i3 = i * 3, i4 = i * 4, s = SL[i4], ca = SL[i4 + 1], sa = SL[i4 + 2], dp = SL[i4 + 3];
      frameOf(s, fr);
      const { C, T, U, B } = fr;
      const xs = fromSnout(s), hb = bump(xs, SNOUT.hood, SNOUT.hoodW) * flare, flat = flatAt(xs);
      const sq = s < sA ? breath(s) : 0;
      const fu = 1 - FACE.flatU * flat, fb = 1 + FACE.flatB * flat, lift = LIFT[i];
      const r = radius(s) * dp * (1 + 0.5 * sq), ru = r * (1 - 0.4 * hb) * fu, rb = r * (1 + 1.5 * hb) * fb;
      const cx = C[0] - U[0] * sq, cy = C[1] - U[1] * sq, cz = C[2] - U[2] * sq, cu = ca * ru + lift;
      let p = [cx + U[0] * cu + B[0] * sa * rb, cy + U[1] * cu + B[1] * sa * rb, cz + U[2] * cu + B[2] * sa * rb];
      const d0 = DL[i3], d1 = DL[i3 + 1], d2 = DL[i3 + 2], x0 = XL[i3], x1 = XL[i3 + 1], x2 = XL[i3 + 2];
      let d = [T[0] * d0 + U[0] * d1 + B[0] * d2, T[1] * d0 + U[1] * d1 + B[1] * d2, T[2] * d0 + U[2] * d1 + B[2] * d2];
      let x = [T[0] * x0 + U[0] * x1 + B[0] * x2, T[1] * x0 + U[1] * x1 + B[1] * x2, T[2] * x0 + U[2] * x1 + B[2] * x2];
      // (the way out of it there: on its flat head the way out of its flattened round, its top lit as a top)
      let v = flat > 0.01 ? norm([U[0] * ca * fb + B[0] * sa * fu, U[1] * ca * fb + B[1] * sa * fu, U[2] * ca * fb + B[2] * sa * fu]) : [U[0] * ca + B[0] * sa, U[1] * ca + B[1] * sa, U[2] * ca + B[2] * sa];
      if (hb > 0.01) {                                                   // (spread, its hood's leaves fan out round it)
        const kk = Math.min(1, hb) * 0.8;
        d = [mix(d[0], v[0] * 0.85 - T[0] * 0.35, kk), mix(d[1], v[1] * 0.85 - T[1] * 0.35, kk), mix(d[2], v[2] * 0.85 - T[2] * 0.35, kk)];
      }
      if (jawsOpen && xs < FACE.hinge + 0.5) {
        const jk = jawAt(xs);
        if (jk > 0) {
          const R = jk > 0.999 ? (UPPER[i] ? Rup : Rdn) : turnMatrix((UPPER[i] ? J.up : J.down) * jk, J.k, Rk);
          mulR(R, p, J.H); mulR(R, d, ZERO); mulR(R, x, ZERO); mulR(R, v, ZERO);
        }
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
          // its neck and head: drawn down out of the rock, each leaf where the pour has reached, coming in a little from above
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
