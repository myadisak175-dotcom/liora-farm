/* ==========================================================================
   serpent-leaf-head.js  —  the leaf serpent's head laid in its own leaves (2 Dec 2026; the user, with the link to its first
   version, #225: "อันนี้ เวอชั่น แรก คือ สวย มากแค่ ไม่ชอบ รูป ทรง ของ หัว ถ้า ประ ให้ ใบ ไม้ มัน เรียงกันเป็น รูปทรง สวย กว่า นี้
   เช่น ใบไม้ เรียง เบ้าตา ใบไม้ เรียงเป็น เขี้ยว เป็น ปากไรงี้น่าจะสวย กว่า เยอะ ไม่ต้องเพิ่มรายละเอียดอะไรเลย แค่จัดเรียง
   รูปทรงให้สวย ละเอียด"). Its first head was a round ball of leaves scattered at random; this one is the same leaves, laid
   in order into a snake's head. Nothing is added to it: its leaves are the swarm's own (leaf-swarm.js), their tones, their
   red tips, its golden eyes (the swarm's), its heart in its throat.
   One job: where each leaf of its head lies on it, in its head's own frame. leaf-swarm-coil.js carries them with its head
   (stiff along the way it looks) and its jaws (turned about their hinge), each frame.

     layLeafHead(budget, seed) -> { leaves, eyes, throat, size }
       budget     how many leaves it has for its head (the coil's: as many as its first version had there)
       leaves     [{ x, u, b, d, sd, n, size, ao, jaw, kind, teeth }]: its root x m back from its snout, u up from its middle
                  line, b across it toward its left (back, up and left: a right-handed frame, so a leaf's face is
                  cross(sd, d) here as in the world); the way it points (d), its side (sd) and the way out of its head
                  there (n: how it is lit, as the swarm lights a leaf: by its body, not by itself) as [back, up, left]; its
                  size (of the swarm's own leaf); how deep in shade (0..1); which jaw carries it (+1 the top, -1 the bottom);
                  its kind for the swarm (null, or [glow, scale, spike, length]: a fang is the swarm's slender leaf, a
                  spike); teeth: 1 for a tooth seen only as its mouth opens (it shrinks into its gum as it shuts)
       eyes       [{ x, u, b }, { ... }]: where its eyes lie (on their sockets' floors), its left one first (the swarm
                  slants its first eye up to the right on the screen, its second up to the left: from in front both glare
                  down toward its snout)
       throat     { x, u, b }: its heart, deep in its mouth
       size       how big its skin's leaves came out (as many as fit its budget)

   ITS SHAPE (LEAF_HEAD.rows): a viper's, as broad as its first head was: a blunt round snout, flat on top, widening back to
   the angles of its jaws behind its eyes (its widest, 5.8 m across), tucked in again over its neck; its bottom jaw a
   little narrower than its top one at its lips, so its top lip stands over it and its mouth's line shows shut; its mouth's
   line from its snout back under its eyes, curving up a little to the corners of its mouth. To reshape it, change the rows
   (a station along it: how wide, how high its crown, how low its chin, where its mouth's line runs).
   HOW ITS LEAVES LIE (each part by a rule of its own; every leaf as the swarm's lie: its tip back, lifted a little):
     - its skin: rows round it from its snout to the back of its skull, each row half a leaf behind the last and each
       leaf between two of the row before; small at its snout, bigger back toward its neck; its crown's bigger than its
       sides' (as a snake's head is plated on top), back and out from its middle as a frond's, its lips' and throat's
       smaller
     - its eye sockets: under each a ring of small leaves laid round its eye, each along the ring (its rim, standing out);
       a second ring round that, flowing back; inside, its floor, low and in deep shade, its eye on it (the swarm's golden
       one); over it its brow: long leaves from in front of its eye sweeping back over it, low in front and standing out
       behind (from in front an angry V); under its back corner leaves running back toward the corners of its mouth
     - its lips: a row along its top lip, back along it and drooping over the line (its edge scalloped), and one along its
       bottom lip, tucked in under it in shade
     - its fangs: one long slender leaf each side from the front of its top jaw, hanging down outside its bottom jaw even
       shut; smaller ones down its top lip and up from its bottom one, seen only as it opens its mouth
     - inside its mouth: its roof and its floor, rows of leaves in deep shade (seen only as it opens it), its heart
       glowing far back in its throat
   ========================================================================== */
import { mulberry32 } from './stylized-nature.js';

export const LEAF_HEAD = {
  // its outline, a station at so many metres back from its snout: [x, how wide either side, how high its crown stands
  // over its middle line, how low its chin under it, its mouth's line (up from its middle line; to its gape)]
  rows: [
    [0.7, 0.98, 0.58, 0.6, -0.2],
    [1.5, 1.24, 0.82, 0.8, -0.25],
    [2.4, 1.58, 1.05, 0.98, -0.27],
    [3.2, 1.94, 1.26, 1.15, -0.25],
    [4.0, 2.32, 1.42, 1.34, -0.19],
    [4.8, 2.68, 1.52, 1.56, -0.12],
    [5.5, 2.9, 1.56, 1.76, -0.12],
    [6.1, 2.75, 1.54, 1.8, -0.12],
    [6.7, 2.3, 1.46, 1.66, -0.12],
    [7.3, 1.85, 1.36, 1.42, -0.12],
  ],
  dome: 0.7,                 // m: its snout's round end
  flat: [3.0, 2.6],          // how square it is round (its top, its bottom: 2 round, higher squarer)
  gape: 4.7,                 // m back: the corners of its mouth
  hinge: [5.0, -0.1],        // its jaws turn about a line across its head here (m back, m up)
  open: [0.16, 0.38],        // rad: as it roars (its jaw 1) its top jaw turns up so far, its bottom one down so far
  under: 0.86,               // at its lips its bottom jaw is so wide of its top one (its top lip stands over it)
  eye: [2.9, 0.84],          // its eyes: m back, how far round from its crown (rad)
  socket: [0.78, 0.56],      // its eye's ring: how far from its eye along it and across it (m)
  eyeSize: 0.44,             // its eyes (the swarm's: its first head's were 0.6, bigger than a socket)
  skin: { first: 0.7, last: 1.05, crown: 1.3, lips: 0.72, step: 0.42, round: 0.72 },     // its skin's leaves' sizes (at its snout, at its neck; on its crown and by its lips, of that), rows so far apart (of a leaf's length), leaves round a row (of its width)
  end: 7.3,                  // m back: its last row of skin (over its neck's first leaves)
  fang: { at: 1.05, length: 1.45 },                                 // its fangs: m back, how long
};

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const sgnpow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);

// ---- its outline at x: a smooth curve through the stations (its snout rounded off in front of the first)
function station(x) {
  const R = LEAF_HEAD.rows, n = R.length;
  const xc = clamp(x, R[0][0], R[n - 1][0]);
  let i = 0;
  while (i < n - 2 && xc > R[i + 1][0]) i++;
  const t = (xc - R[i][0]) / (R[i + 1][0] - R[i][0]);
  const at = (k, c) => (k < 0 ? 2 * R[0][c] - R[1][c] : k >= n ? 2 * R[n - 1][c] - R[n - 2][c] : R[k][c]);
  const cr = c => {
    const y0 = at(i - 1, c), y1 = at(i, c), y2 = at(i + 1, c), y3 = at(i + 2, c);
    return 0.5 * (2 * y1 + (-y0 + y2) * t + (2 * y0 - 5 * y1 + 4 * y2 - y3) * t * t + (-y0 + 3 * y1 - 3 * y2 + y3) * t * t * t);
  };
  let w = cr(1), top = cr(2), chin = cr(3), m = cr(4);
  // (its snout: rounded off in front of the first station, as the end of an egg)
  const D = LEAF_HEAD.dome;
  if (x < D) { const f = Math.sqrt(Math.max(0, 1 - Math.pow(1 - x / D, 2))); w *= f; top *= f; chin *= f; m *= f; }
  // (behind its gape its mouth's line runs on level)
  if (x > LEAF_HEAD.gape) m = R[5][4];
  return { w, top, chin, m };
}

// a point of its skin x m back, a round from its crown (0 its crown, PI its chin) on its left side: [x, u, b]
function skin(x, a) {
  const S = station(x), c = Math.cos(a), s = Math.sin(a);
  const [pt, pb] = LEAF_HEAD.flat, top = c >= 0;
  const u = top ? sgnpow(c, 2 / pt) * S.top : sgnpow(c, 2 / pb) * S.chin;
  let b = Math.pow(Math.abs(s), 2 / (top ? pt : pb)) * S.w;
  // (its bottom jaw a little narrower than its top one at its lips, in front of its gape)
  const G = LEAF_HEAD.gape;
  if (x < G + 0.7) {
    const k = mix(LEAF_HEAD.under, 1, smooth(G - 1.0, G + 0.7, x));
    b *= mix(1, k, smooth(S.m + 0.02, S.m - 0.2, u));
  }
  return [x, u, b];
}
// its skin there: the point, the way out of it, its two ways along it (back along it; round it toward its chin), and how
// many metres round it an angle is there (dsda)
function frameAt(x, a) {
  const e = 1e-3, p = skin(x, a);
  const px = sub(skin(x + e, a), skin(x - e, a)), pa = sub(skin(x, a + e), skin(x, a - e));
  let n = norm(cross(px, pa));
  if (dot(n, [0, p[1], p[2]]) < 0) n = scale(n, -1);
  return { p, n, back: norm(px), down: norm(pa), dsda: len(pa) / (2 * e) };
}
// how a leaf there is lit: as the body is, by the way out of its head from its middle and its skin's own way, softened
function litAt(f) {
  const r = norm([0, f.p[1], f.p[2] * 0.8]);
  return norm(add(scale(f.n, 0.55), scale(r, 0.45)));
}
// round its outline on its left side, from its crown (0) to its chin (PI): how far round each angle is (m)
function arcTable(x, k = 180) {
  const A = new Float64Array(k + 1), S = new Float64Array(k + 1);
  let prev = skin(x, 0);
  for (let i = 0; i <= k; i++) {
    const a = Math.PI * i / k, p = skin(x, a);
    A[i] = a; S[i] = i ? S[i - 1] + Math.hypot(p[1] - prev[1], p[2] - prev[2]) : 0;
    prev = p;
  }
  return { A, S, total: S[k], at(s) { let i = 0; while (i < k - 1 && S[i + 1] < s) i++; const t = (s - S[i]) / Math.max(1e-9, S[i + 1] - S[i]); return mix(A[i], A[i + 1], clamp(t, 0, 1)); } };
}
// the angle round from its crown where its mouth's line is at x
function lipAngle(x) {
  const S = station(Math.min(x, LEAF_HEAD.gape));
  let lo = 0.2, hi = Math.PI - 0.05;
  for (let it = 0; it < 32; it++) { const mid = (lo + hi) / 2; if (skin(x, mid)[1] > S.m) lo = mid; else hi = mid; }
  return lo;
}
// which jaw carries a point of its skin: its top jaw over its mouth's line, its bottom one under it (behind its hinge
// the coil turns a jaw there not at all)
const jawOf = (x, u) => (u >= station(Math.min(x, LEAF_HEAD.gape)).m ? 1 : -1);

// the way across a leaf: in its skin, square to the way it points, turned so the leaf faces out (its face toward n)
function sideOf(d, n, roll = 0) {
  let sd = cross(d, n);
  if (len(sd) < 1e-4) sd = cross(d, [0, 1, 0]);
  sd = norm(sd);
  if (dot(cross(sd, d), n) < 0) sd = scale(sd, -1);
  if (roll) { const w = cross(d, sd); sd = norm(add(scale(sd, Math.cos(roll)), scale(w, Math.sin(roll)))); }
  return sd;
}

export function layLeafHead(budget, seed = 7) {
  const rnd = mulberry32(seed * 104729 + 17);
  const H = LEAF_HEAD, SK = H.skin;
  const left = [];                         // (its left side's leaves: mirrored onto its right after)
  const put = (o) => left.push({ jaw: jawOf(o.x, o.u), kind: null, teeth: 0, ao: 0.08, ...o });

  // ---- its eye: its socket's middle on its skin, and a point round it: so far along it (m, + back) and across it (m, +
  // toward its crown), on its skin, lifted h off it
  const E = frameAt(H.eye[0], H.eye[1]);
  const aroundEye = (along, across, h = 0) => {
    const f = frameAt(H.eye[0] + along, H.eye[1] - across / E.dsda);
    return { ...f, p: add(f.p, scale(f.n, h)) };
  };
  // (within its socket's outer ring: its socket's own leaves there, not its skin's)
  const inSocket = (x, a, grow = 1) => {
    const dx = (x - H.eye[0]) / (H.socket[0] * 1.55 * grow), da = ((H.eye[1] - a) * E.dsda) / (H.socket[1] * 1.6 * grow);
    return dx * dx + da * da < 1;
  };

  // ---- its skin: rows round it, each half a leaf behind the last, each leaf between two of the row before; bigger on its
  // crown, smaller down by its lips and on its throat
  const sizeAt = (x, a, lipA) => {
    const base = mix(SK.first, SK.last, smooth(0.4, H.end - 0.4, x)) * mix(1.5, 1, smooth(0.05, 0.75, x));
    const crown = mix(SK.crown, 1, smooth(0.25, 0.85, a));
    const lip = x < H.gape + 0.3 ? mix(1, SK.lips, Math.exp(-Math.pow((a - lipA) / 0.32, 2))) : 1;
    const throat = mix(1, 0.85, smooth(2.2, 2.9, a));
    return base * crown * lip * throat;
  };
  const lengthOf = z => 0.47 * z, widthOf = z => 0.27 * mix(1, z, 0.5);   // (a leaf's length and width at a size, as leaf-swarm.js draws the mean leaf)
  function skinRows(F, emit) {
    let x = 0.12, row = 0, n = 0;
    while (x < H.end) {
      const T = arcTable(x), lipA = lipAngle(x);
      // round it: leaves spaced by their own width there (bigger on its crown: fewer)
      const pos = [];
      let s = (row & 1 ? 0.75 : 0.25) * widthOf(sizeAt(x, 0, lipA) * F) * SK.round;
      while (s < T.total) {
        const a = T.at(s), z = sizeAt(x, a, lipA) * F;
        pos.push([a, z]);
        s += widthOf(z) * SK.round;
      }
      for (const [a, z] of pos) {
        if (inSocket(x, a)) continue;
        if (x < H.gape && Math.abs(a - lipA) < 0.06) continue;           // (its lips' own rows)
        n += 2;
        if (emit) emit(x, a, z);
      }
      x += SK.step * lengthOf(sizeAt(x, 0.6, lipA) * F);
      row++;
    }
    return n;
  }
  const skinLeaf = (x, a, z) => {
    const f = frameAt(x, a);
    // its tip back along its skin, lifted a little; on its crown back and a little out from its middle, as a frond's; on
    // the end of its snout up and back over it (its top jaw's) or down under its chin (its bottom one's), not round it
    const crown = 1 - smooth(0.2, 0.8, a), lipA = lipAngle(x), nose = 1 - smooth(0.1, 0.9, x);
    let d = norm(add(add(f.back, scale(f.n, 0.18)), scale(f.down, 0.18 * crown)));
    if (nose > 0) d = norm(add(scale(d, 1 - nose), scale(f.down, (a < lipA ? -1.2 : 1.2) * nose)));
    d = norm(add(d, [(rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.06]));
    const p = add(f.p, scale(f.n, (rnd() - 0.5) * 0.03));
    // (in shade: in the groove over its top lip, toward its throat)
    const groove = x < H.gape + 0.2 ? Math.exp(-Math.pow((a - lipA - 0.12) / 0.16, 2)) : 0;
    const shade = 0.06 + 0.35 * groove + 0.2 * smooth(2.0, 2.9, a);
    put({ x: p[0], u: p[1], b: p[2], d, sd: sideOf(d, f.n, (rnd() - 0.5) * 0.3), n: litAt(f), size: z * (0.93 + 0.14 * rnd()), ao: clamp(shade, 0, 0.7) });
  };

  // ---- its eye socket: a ring of small leaves round its eye, each along the ring (its rim, standing out); a second ring
  // round that, flowing back; its floor low and in deep shade
  const SR = H.socket;
  const RING = 18, RING2 = 22;
  for (let i = 0; i < RING; i++) {
    const th = TAU * i / RING, c = Math.cos(th), s = Math.sin(th);
    const q = aroundEye(SR[0] * c, SR[1] * s, 0.16);
    const tang = norm(add(scale(q.back, -s * SR[0]), scale(q.down, -c * SR[1])));      // (round it: up its front, back over its top, down its back)
    const outw = norm(add(scale(q.back, c), scale(q.down, -s)));                      // (away from its eye, in its skin)
    const d = norm(add(add(scale(tang, 0.88), scale(outw, 0.22)), scale(q.n, 0.22)));
    const n = norm(add(scale(q.n, 0.45), [0, 0.75, 0]));                              // (lit from above: its rim bright round the dark)
    put({ x: q.p[0], u: q.p[1], b: q.p[2], d, sd: sideOf(d, q.n), n, size: 0.78, ao: 0, jaw: 1 });
  }
  for (let i = 0; i < RING2; i++) {
    const th = TAU * (i + 0.5) / RING2, c = Math.cos(th), s = Math.sin(th);
    const q = aroundEye(SR[0] * 1.36 * c, SR[1] * 1.4 * s, 0.07);
    const outw = norm(add(scale(q.back, c), scale(q.down, -s)));
    const d = norm(add(add(scale(outw, 0.6), scale(q.back, 0.55)), scale(q.n, 0.14)));
    put({ x: q.p[0], u: q.p[1], b: q.p[2], d, sd: sideOf(d, q.n), n: litAt(q), size: 0.8, ao: 0.06, jaw: 1 });
  }
  for (let i = 0; i < 13; i++) {
    // (its socket's floor: low in it, round its eye, in deep shade; a ring of it inside its rim)
    const ring = i >= 4, th = ring ? TAU * (i - 4) / 9 : TAU * i / 4, r = ring ? 0.7 : 0.3;
    const q = aroundEye(SR[0] * r * Math.cos(th), SR[1] * r * Math.sin(th), ring ? -0.08 : -0.16);
    const d = norm(add(q.back, scale(q.n, -0.15)));
    put({ x: q.p[0], u: q.p[1], b: q.p[2], d, sd: sideOf(d, q.n), n: norm([0.5, -0.7, 0.3]), size: ring ? 0.6 : 0.62, ao: ring ? 0.85 : 0.95, jaw: 1 });
  }
  // its brow: long leaves from in front of its eye sweeping back over it, low in front, standing out behind
  const BROW = 7;
  for (let i = 0; i < BROW; i++) {
    const t = i / (BROW - 1), th = mix(3.0, 0.7, t);
    const q = aroundEye(SR[0] * 1.12 * Math.cos(th), SR[1] * 1.22 * Math.sin(th) + 0.06, 0.12 + 0.1 * t);
    const d = norm(add(add(scale(q.back, 1), scale(q.down, 0.18 - 0.2 * t)), scale(q.n, 0.05 + 0.07 * t)));
    const n = norm(add(scale(q.n, 0.4), [0, 0.8, 0]));
    put({ x: q.p[0], u: q.p[1], b: q.p[2], d, sd: sideOf(d, q.n), n, size: mix(1.2, 1.7, t), ao: 0, jaw: 1 });
  }
  // under its eye's back corner: leaves running back toward the corners of its mouth
  for (let i = 0; i < 4; i++) {
    const th = mix(-0.3, -1.15, i / 3), q = aroundEye(SR[0] * 1.3 * Math.cos(th), SR[1] * 1.35 * Math.sin(th), 0.06);
    const d = norm(add(add(scale(q.back, 1), scale(q.down, 0.42)), scale(q.n, 0.18)));
    put({ x: q.p[0], u: q.p[1], b: q.p[2], d, sd: sideOf(d, q.n), n: litAt(q), size: 0.95 - 0.08 * i, ao: 0.12, jaw: 1 });
  }

  // ---- its lips: a row along its top lip (back along it, drooping over the line: its edge scalloped), and one along its
  // bottom lip, tucked in under it in shade
  for (let x = 0.3; x < H.gape - 0.05; x += 0.22) {
    const la = lipAngle(x), f = frameAt(x, la - 0.03), f2 = frameAt(x + 0.05, lipAngle(x + 0.05) - 0.03), along = norm(sub(f2.p, f.p));
    const d = norm(add(add(scale(along, 0.9), scale(f.down, 0.26)), scale(f.n, 0.14)));
    put({ x: f.p[0], u: f.p[1] + 0.03, b: f.p[2], d, sd: sideOf(d, f.n), n: litAt(f), size: mix(0.74, 0.95, x / H.gape), ao: 0, jaw: 1 });
    const xg = x + 0.11, g = frameAt(xg, lipAngle(xg) + 0.06), g2 = frameAt(xg + 0.05, lipAngle(xg + 0.05) + 0.06), along2 = norm(sub(g2.p, g.p));
    const d2 = norm(add(add(scale(along2, 0.95), scale(g.down, 0.1)), scale(g.n, 0.06)));
    put({ x: g.p[0], u: g.p[1] - 0.02, b: g.p[2], d: d2, sd: sideOf(d2, g.n), n: norm(add(g.n, [0, -0.8, 0])), size: mix(0.58, 0.72, x / H.gape), ao: 0.6, jaw: -1 });
  }

  // ---- its fangs: a long slender leaf each side from the front of its top jaw, down outside its bottom jaw; smaller
  // ones down its top lip and up from its bottom one, seen as it opens its mouth (each the swarm's slender leaf, a spike)
  const fangAt = (x, up, length, out, teeth) => {
    const S = station(x), la = lipAngle(x), f = frameAt(x, la);
    const root = up ? [x, S.m + 0.06, f.p[2] - 0.04] : [x, S.m - 0.12, f.p[2] * H.under - 0.12];
    const d = norm([up ? 0.24 : -0.1, up ? -1 : 1, out]);
    const n = norm([0.2, 0.7, 1]);
    put({ x: root[0], u: root[1], b: root[2], d, sd: sideOf(d, n), n, size: 1, ao: 0, jaw: up ? 1 : -1, kind: [0, 0, 1, length], teeth });
  };
  fangAt(H.fang.at, true, H.fang.length, 0.12, 0);
  for (const [x, l] of [[1.9, 0.62], [2.7, 0.52], [3.5, 0.42]]) fangAt(x, true, l, 0.03, 1);
  for (const [x, l] of [[0.75, 0.66], [1.55, 0.5], [2.4, 0.4]]) fangAt(x, false, l, 0.08, 1);

  // ---- inside its mouth: its roof and its floor, rows of leaves in deep shade (its heart far back in its throat), and the
  // insides of its jaws down to them (so its open mouth is dark, not the backs of its skin's leaves)
  for (let x = 0.6; x < H.gape - 0.25; x += 0.46) {
    const S = station(x), w = S.w * 0.86 * smooth(0.2, 1.1, x), deep = smooth(0.3, 1.8, x);
    const k = Math.max(1, Math.round(w / 0.36));
    for (const [jw, side] of [[1, 0.84], [-1, 0.84 * H.under]]) {
      const d = norm([1, 0, 0]), n = [0, jw > 0 ? -0.3 : 0.3, -1];
      put({ x, u: S.m + jw * (0.12 + 0.2 * deep), b: S.w * side * smooth(0.2, 1.1, x), d, sd: sideOf(d, norm(n)), n: norm([0.6, -0.7, -0.4]), size: 1.0, ao: 1, jaw: jw });
    }
    for (let j = 0; j < k; j++) {
      const b = ((j + 0.5) / k) * w, arch = 1 - Math.pow(b / Math.max(w, 1e-3), 2);
      const dr = norm([1, 0.06, 0.12 * b / Math.max(w, 1e-3)]), df = norm([1, -0.06, 0.12 * b / Math.max(w, 1e-3)]);
      put({ x, u: S.m + 0.1 + 0.4 * arch * deep, b, d: dr, sd: sideOf(dr, [0, -1, 0]), n: norm([0.8, -0.6, 0]), size: 1.15, ao: 1, jaw: 1 });
      put({ x, u: S.m - 0.14 - 0.42 * arch * deep, b, d: df, sd: sideOf(df, [0, 1, 0]), n: norm([0.8, -0.6, 0]), size: 1.15, ao: 1, jaw: -1 });
    }
  }

  // ---- its skin, at as big a size as the leaves left over need (the rest of its budget); then under it a few more,
  // hiding any gap, until the budget is spent
  const fixed = left.length * 2;
  let lo = 0.5, hi = 2.5;
  for (let it = 0; it < 36; it++) { const mid = (lo + hi) / 2; if (fixed + skinRows(mid) > budget) lo = mid; else hi = mid; }
  const F = hi;
  skinRows(F, skinLeaf);
  while (left.length * 2 + 1 < budget) {
    const x = 0.6 + rnd() * (H.end - 1.0), a = 0.1 + rnd() * (Math.PI - 0.2);
    if (inSocket(x, a, 0.8)) continue;
    const f = frameAt(x, a);
    const d = norm(add(f.back, scale(f.n, 0.1)));
    put({ x, u: f.p[1] - f.n[1] * 0.12, b: f.p[2] - f.n[2] * 0.12, d, sd: sideOf(d, f.n), n: litAt(f), size: mix(SK.first, SK.last, x / H.end) * F, ao: 0.4 });
  }

  // ---- mirrored onto its right side (and, if its budget is odd, one more under its chin)
  const leaves = [];
  for (const o of left) {
    leaves.push(o);
    const m = { ...o, b: -o.b, d: [o.d[0], o.d[1], -o.d[2]], n: [o.n[0], o.n[1], -o.n[2]] };
    m.sd = sideOf(m.d, m.n);
    leaves.push(m);
  }
  if (leaves.length < budget) {
    const f = frameAt(3, Math.PI);
    const d = norm(add(f.back, scale(f.n, 0.1)));
    leaves.push({ x: 3, u: f.p[1] + 0.12, b: 0, d, sd: sideOf(d, [0, -1, 0]), n: [0, -1, 0], size: SK.first * F, ao: 0.4, jaw: -1, kind: null, teeth: 0 });
  }
  if (leaves.length > budget) leaves.length = budget;                      // (never more than it has: a budget smaller than its eyes, lips and fangs)
  const eyeP = add(E.p, scale(E.n, -0.06));
  const eyes = [{ x: eyeP[0], u: eyeP[1], b: eyeP[2] }, { x: eyeP[0], u: eyeP[1], b: -eyeP[2] }];
  const throat = { x: H.gape - 0.3, u: station(H.gape).m, b: 0 };
  return { leaves, eyes, throat, size: F };
}
