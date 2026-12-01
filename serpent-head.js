/* ==========================================================================
   serpent-head.js  —  the leaf serpent's head, sculpted (the evening of 1 Dec 2026; the user, of its head made of
   leaves, broad and flat with eyes of streaming fire, and with her picture of a dark serpent-dragon: "สวยละ แต่หน้าตานี่
   ไม่ไหว ทำ ให้คล้ายๆ ref ได้ไหม"; asked, she chose that picture's head, its eyes small, sharp and glowing, and its head
   sculpted and sharp-edged, its body still scales of leaves). One job: its head's shell: snout, skull, jaws, brows,
   horns. Its eyes, the inside of its mouth and its fangs are serpent-face.js's, laid on this shape (headLip, HEAD_EYE).

     const head = createSerpentHead({ form, fog, sun })   form: the coil (form.face.rig: where its head is this frame, its
                                                          jaws turned, how much of it has poured out of the rock); fog:
                                                          the room's { colour, density }, as its leaves'; sun: the way
                                                          the room's light comes from
     head.object        add it (meadow-serpent.js puts it in the swarm's object: shown, hidden and warmed with it)
     head.update(dt)    every frame, after the swarm's
     headLip(x) -> [half width, height] of its lips' line x m back from its snout; HEAD_EYE: where an eye lies (on the
     floor of its socket: SOCKET);
     headRig(F, x, jaw, O, M), headPoint(F, x, u, b, jaw, out): form.face's rig and point for a place of this shape (its
     shape's own measure laid at its size: HEAD_SIZE)

   ITS SHAPE (her picture's: a serpent's head with a dragon's brow and horns), in its head's own measure: x m back from
   the tip of its snout, b m out from its middle, u m up from its middle line (HEAD: a row for each place along it).
   A wedge: a blunt snout a metre and a half across, widening in a step under its brows to cheeks four metres across
   behind its eyes (so from in front both eyes show, on the step); its skull's roof rising from its snout over its brow
   to its crown; a ridge of a brow over each eye, low at its snout and high and far out behind, overhanging the eye (from
   in front an angry V); UNDER EACH BROW ITS EYE'S SOCKET (SOCKET; her, of its eyes lying on the flat of its skull the
   night it was sculpted: "ช่วงตา ทำ ให้ดู เป็น เบ้าตา"): a hollow in its side wall, low and narrow toward its snout, tall
   and deep behind, darker than its darkest scale, its eye deep in it on its floor (a coal of fire: serpent-face.js), a
   cheekbone standing out under it;
   its lower jaw slimmer, its chin sharp; a web of skin at each corner of its mouth, lit from inside
   when it opens. ITS HORNS, swept back: a great horn from the end of each brow, two lesser under it down the edge of its
   skull, one at the corner of its jaw, a pair nearer its crown; fins down the middle of its skull that run on into the
   crest of spikes down its spine (leaf-swarm-coil.js: CREST); thorns on its brows and under its chin.
   Made of ribbons along its length: each smooth along it and sharp-edged against the next (its planes: the anime way of
   drawing a hard thing), its horns flat-faced. Dark as its scales (the swarm's SWARM_SCALES tones, lit as they are),
   great plates drawn on it in rows as its scales lie, each a tone deeper at its root; its undersides lifted a little by
   the meadow's light from below; its lips, the web at its mouth's corners and the tips of its fins take the green of
   its glow, more as its mouth opens.
   EVERY FRAME each of its points is laid by the frame of its place along its head (form.face.rig: a horn's every point
   by its root's, so a horn is stiff), so it bends with its neck, opens with its jaws, and pours out of the rock with its
   neck as it wakes. Nothing is made in a frame.
   ========================================================================== */
import * as THREE from 'three';
import { SWARM_SCALES } from './leaf-swarm.js';

const rgb = h => new THREE.Vector3(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

// ---- how big it is. Its shape below is written at a first size (a head 6.2 m from its snout to the back of its skull,
// as leaf-swarm-coil.js's HEAD); it is laid so much bigger, about the back of its skull on its middle line (its snout
// then reaches past the end of the coil's middle line: FACE.nose there; its jaws' hinge there is headX(HEAD.corner),
// HEAD.cornerU * k up: change this, change FACE). Everything here and in serpent-face.js is in the shape's own measure
// and goes through headRig / headPoint
export const HEAD_SIZE = { k: 1.15, back: 6.2 };
export const headX = (x) => HEAD_SIZE.back - (HEAD_SIZE.back - x) * HEAD_SIZE.k;
export function headRig(F, x, jw, O, M) { return F.rig(headX(x), jw, O, M) * HEAD_SIZE.k; }
export function headPoint(F, x, u, b, jw, out) { return F.point(headX(x), u * HEAD_SIZE.k, b * HEAD_SIZE.k, jw, out); }

// ---- its shape: a row for each place along it (m back from its snout); half widths (B) and heights (U), m
const XS = [0.0, 0.3, 0.9, 1.6, 2.2, 2.6, 3.3, 3.9, 4.5, 5.1, 5.7, 6.3, 6.9];
export const HEAD = {
  // its top jaw and skull, from its lip up: its lip; its cheek (its widest, low); its temple (the top of its side
  // wall); its shoulder (where its roof begins); its crown (its middle line)
  lipB: [0.30, 0.50, 0.70, 0.86, 0.98, 1.10, 1.62, 1.88, 2.00, 1.90, 1.42, 1.24, 1.12],
  lipU: [-0.20, -0.26, -0.32, -0.36, -0.37, -0.37, -0.35, -0.32, -0.29, -0.26, -0.20, -0.16, -0.12],
  cheekB: [0.33, 0.55, 0.77, 0.93, 1.06, 1.18, 1.86, 2.08, 2.12, 1.94, 1.46, 1.28, 1.14],
  cheekU: [0.00, 0.03, 0.05, 0.07, 0.09, 0.12, 0.20, 0.28, 0.30, 0.26, 0.16, 0.10, 0.06],
  templeB: [0.27, 0.47, 0.68, 0.84, 0.97, 1.13, 1.84, 2.04, 2.04, 1.82, 1.36, 1.18, 1.06],
  templeU: [0.12, 0.30, 0.38, 0.44, 0.52, 0.64, 0.92, 1.04, 1.04, 0.98, 0.76, 0.68, 0.62],
  shB: [0.14, 0.26, 0.38, 0.46, 0.54, 0.66, 1.20, 1.46, 1.52, 1.38, 1.04, 0.90, 0.80],
  shU: [0.16, 0.38, 0.48, 0.54, 0.62, 0.74, 1.14, 1.32, 1.36, 1.30, 1.10, 0.98, 0.90],
  topU: [0.20, 0.50, 0.64, 0.72, 0.82, 0.94, 1.28, 1.50, 1.56, 1.50, 1.30, 1.14, 1.04],
  // its lower jaw, from its lip down: its side; its edge (where its underside begins); its middle line underneath
  jawB: [0.28, 0.44, 0.62, 0.78, 0.90, 1.00, 1.50, 1.82, 1.96, 1.86, 1.42, 1.24, 1.12],
  jawU: [-0.26, -0.34, -0.42, -0.48, -0.52, -0.56, -0.64, -0.74, -0.80, -0.78, -0.66, -0.60, -0.56],
  edgeB: [0.18, 0.30, 0.42, 0.52, 0.60, 0.68, 0.96, 1.20, 1.30, 1.24, 1.00, 0.88, 0.80],
  edgeU: [-0.34, -0.48, -0.60, -0.72, -0.82, -0.90, -1.08, -1.26, -1.36, -1.38, -1.20, -1.08, -1.00],
  botU: [-0.36, -0.52, -0.66, -0.78, -0.88, -0.96, -1.14, -1.32, -1.42, -1.44, -1.26, -1.14, -1.06],
  corner: 4.7, cornerU: -0.28,      // the corners of its mouth (its jaws' hinge, and its height): behind it its lips are one seam
  band: 0.14,           // m: the edge of each lip, which takes its mouth's glow
};
const at = (tab, x) => {
  if (x <= XS[0]) return tab[0];
  const n = XS.length;
  if (x >= XS[n - 1]) return tab[n - 1];
  let i = 0;
  while (x > XS[i + 1]) i++;
  return tab[i] + (tab[i + 1] - tab[i]) * (x - XS[i]) / (XS[i + 1] - XS[i]);
};
// ---- its eyes' sockets: a hollow in its skull's side wall under each brow, its eye on its floor (her, of its eyes
// lying on the flat of its skull: "ช่วงตา ทำ ให้ดู เป็น เบ้าตา อะ อันนี้ ดูไม่ เป็น เบ้าตา"). Rows along it: m back; how far up
// its side wall (0 its cheek's line .. 1 its temple's) its upper rim, its floor's upper edge, its floor's lower edge,
// its lower rim; how deep its floor is there (m). Its first and last rows are its corners (shut: nothing deep): low and
// narrow toward its snout, tall and deep behind, so it slants up and back as a glare does. `in`: the way into its head
// from that wall [back, up, out]; `lip`: how far its lower rim stands out of the wall (m: a cheekbone under its eye).
// Its eye lies on its floor: HEAD_EYE is worked out from this
export const SOCKET = { rows: [[2.2, 0.42, 0.42, 0.42, 0.42, 0], [2.6, 0.84, 0.76, 0.2, 0.08, 0.2], [3.3, 0.98, 0.92, 0.14, 0.04, 0.27], [3.65, 0.66, 0.66, 0.66, 0.66, 0]], in: [0.68, -0.04, -0.73], lip: 0.06 };
// (rows put in between the drawn ones, on the straight lines between them, so its shape is as drawn: the sockets'
// corners are at two such)
for (const x of SOCKET.rows.map(r => r[0])) {
  if (XS.includes(x)) continue;
  let i = 0;
  while (XS[i + 1] < x) i++;
  const q = (x - XS[i]) / (XS[i + 1] - XS[i]);
  for (const t of Object.values(HEAD)) if (Array.isArray(t)) t.splice(i + 1, 0, t[i] + (t[i + 1] - t[i]) * q);
  XS.splice(i + 1, 0, x);
}
// its lips' line x m back from its snout: [half its mouth's width, its height]
export function headLip(x) { return [at(HEAD.lipB, x), at(HEAD.lipU, x)]; }
// an eye, on the floor of its socket under its brow (its right; its left: b and the ways' last number turned about):
// its middle (the middle of the socket's floor); the way along it toward its outer corner (the floor's own, rising
// toward its outer end), its up (the floor's), the way out of its head there [back, up, out]; half the length and half
// the height of its picture on that floor (m: the coal of fire burning in the hollow, serpent-face.js; a little bigger
// than the floor: the socket's own walls hide what is past it)
export const HEAD_EYE = (() => {
  const IN = SOCKET.in, [r1, r2] = SOCKET.rows.filter(r => r[5] > 0);
  // (a point of the socket's floor [back, up, out]: its row, how far up the wall)
  const P = (r, f) => { const c = [at(HEAD.cheekB, r[0]), at(HEAD.cheekU, r[0])], t = [at(HEAD.templeB, r[0]), at(HEAD.templeU, r[0])];
    return [r[0] + IN[0] * r[5], c[1] + (t[1] - c[1]) * f + IN[1] * r[5], c[0] + (t[0] - c[0]) * f + IN[2] * r[5]]; };
  const mid = (a, b) => a.map((v, k) => (v + b[k]) / 2), sub = (a, b) => a.map((v, k) => v - b[k]), norm = (a) => { const l = Math.hypot(...a); return a.map(v => v / l); };
  const a = mid(P(r1, r1[2]), P(r1, r1[3])), b = mid(P(r2, r2[2]), P(r2, r2[3])), c = mid(a, b);
  const along = norm(sub(b, a)), up = norm(mid(sub(P(r1, r1[2]), P(r1, r1[3])), sub(P(r2, r2[2]), P(r2, r2[3]))));
  let out = norm([along[1] * up[2] - along[2] * up[1], along[2] * up[0] - along[0] * up[2], along[0] * up[1] - along[1] * up[0]]);
  if (out[2] < 0) out = out.map(v => -v);
  return { x: c[0], u: c[1], b: c[2], along, up, out, half: 0.58, tall: 0.29 };
})();
// its brows: the ridge's line [x, b, u] and how big it is there
const BROW = [[2.05, 0.74, 0.70, 0.3], [2.6, 1.2, 0.78, 0.78], [3.3, 1.84, 1.04, 1], [3.95, 2.04, 1.16, 0.85]];
// its horns: root (x, u, b), the way it points [back, up, out], its length, half its width and half its thickness at its
// root (m), how it curves [back, up, out] (of its length), its jaw (1 top, -1 bottom), whether its tip glows. `mid`:
// one on its middle line, else one each side
const HORNS = [
  { x: 3.95, u: 1.10, b: 1.90, dir: [0.80, 0.40, 0.45], len: 3.0, w: 0.34, thin: 0.28, curve: [0.0, 0.16, 0.04] },      // the great horn off the end of its brow
  { x: 4.55, u: 0.80, b: 2.00, dir: [0.84, 0.14, 0.52], len: 2.2, w: 0.28, thin: 0.24, curve: [0.0, 0.10, 0.02] },
  { x: 4.85, u: 0.26, b: 1.98, dir: [0.86, -0.08, 0.50], len: 1.7, w: 0.26, thin: 0.22, curve: [0.0, 0.04, 0.04] },
  { x: 4.55, u: -0.86, b: 1.88, dir: [0.80, -0.36, 0.48], len: 1.3, w: 0.22, thin: 0.2, curve: [0.0, -0.06, 0.04], jw: -1 },   // at the corner of its jaw
  { x: 4.45, u: 1.40, b: 0.95, dir: [0.84, 0.52, 0.16], len: 2.4, w: 0.28, thin: 0.24, curve: [0.0, 0.14, 0.0] },       // nearer its crown
  { x: 3.05, u: 1.06, b: 1.50, dir: [0.55, 0.78, 0.30], len: 0.55, w: 0.14, thin: 0.12 },                                // thorns on its brow
  { x: 3.5, u: 1.16, b: 1.80, dir: [0.60, 0.72, 0.34], len: 0.8, w: 0.16, thin: 0.14 },
  { x: 0.9, u: -0.62, b: 0.24, dir: [0.55, -0.82, 0.12], len: 0.42, w: 0.12, thin: 0.1, jw: -1 },                        // under its chin
  { x: 1.6, u: -0.74, b: 0.32, dir: [0.58, -0.80, 0.14], len: 0.55, w: 0.13, thin: 0.11, jw: -1 },
  { mid: true, x: 3.3, u: 1.22, len: 0.5 }, { mid: true, x: 3.9, u: 1.44, len: 0.8 }, { mid: true, x: 4.5, u: 1.50, len: 1.05 },
  { mid: true, x: 5.1, u: 1.44, len: 1.25 }, { mid: true, x: 5.7, u: 1.24, len: 1.4 }, { mid: true, x: 6.2, u: 1.10, len: 1.45 },
];
const FIN = { lean: 0.62, w: 0.3, thin: 0.07 };       // its middle fins: leaning back so far from lying along it (as its spine's spikes: CREST.lean)

const v3 = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};

// ---- its shell, made once: every point's place along its head (its rig: x and jaw), where it is from that place's
// middle [toward its snout, up, across] and the way out of it there; triangles
function sculpt() {
  const rigs = [], keys = new Map();
  const rigOf = (x, jw) => { const k = Math.round(x * 1000) + ':' + jw; let i = keys.get(k); if (i === undefined) { i = rigs.length / 2; keys.set(k, i); rigs.push(x, jw); } return i; };
  const rig = [], loc = [], nor = [], uv = [], look = [], idx = [];
  // a point: x m back, u up, b across; o: f (m toward its snout from there: a horn's points), jw, uv, glow, ao, tip, kind
  const pt = (x, u, b, o = {}) => ({ x, u, b, f: o.f || 0, jw: o.jw ?? 1, uv: o.uv || [x, b], glow: o.glow || 0, ao: o.ao || 0, tip: o.tip ?? -1, kind: o.kind || 0 });
  const put = (p) => { rig.push(rigOf(p.x, p.jw)); loc.push(p.f, p.u, p.b); nor.push(0, 0, 0); uv.push(p.uv[0], p.uv[1]); look.push(p.glow, p.ao, p.tip, p.kind); return rig.length - 1; };
  const w3 = (p) => [p.f - p.x, p.u, p.b];                              // (toward its snout, up, across: a right hand's)
  const addN = (i, n) => { nor[i * 3] += n[0]; nor[i * 3 + 1] += n[1]; nor[i * 3 + 2] += n[2]; };
  // a ribbon along it: rows of two points; smooth along it, a hard edge either side. inside(mid): a point inside it
  // there (its faces look away from it); given: the way out of it, where its own shape cannot say (a web folded shut)
  function ribbon(rows, inside, given = null) {
    const I = rows.map(([a, b]) => [put(a), put(b)]);
    for (let i = 0; i < rows.length - 1; i++) {
      const a0 = w3(rows[i][0]), b0 = w3(rows[i][1]), a1 = w3(rows[i + 1][0]), b1 = w3(rows[i + 1][1]);
      let n = given || v3.cross(v3.sub(b1, a0), v3.sub(a1, b0));
      const l = v3.len(n);
      if (l < 1e-9) continue;
      n = v3.mul(n, 1 / l);
      const mid = v3.mul(v3.add(v3.add(a0, b0), v3.add(a1, b1)), 0.25);
      if (!given && v3.dot(n, v3.sub(mid, inside(mid))) < 0) n = v3.mul(n, -1);
      for (const k of [I[i][0], I[i][1], I[i + 1][0], I[i + 1][1]]) addN(k, n);
      let t = v3.cross(v3.sub(b0, a0), v3.sub(b1, a0));
      if (v3.len(t) < 1e-9) t = v3.cross(v3.sub(b1, a0), v3.sub(a1, a0));      // (a row shut to a point: by its other half)
      if (v3.dot(t, n) >= 0) idx.push(I[i][0], I[i][1], I[i + 1][1], I[i][0], I[i + 1][1], I[i + 1][0]);
      else idx.push(I[i][0], I[i + 1][1], I[i][1], I[i][0], I[i + 1][0], I[i + 1][1]);
    }
  }
  // a flat face of three points
  function flat(a, b, c, inside) {
    const A = w3(a), B = w3(b), C = w3(c);
    let n = v3.cross(v3.sub(B, A), v3.sub(C, A));
    const l = v3.len(n);
    if (l < 1e-9) return;
    n = v3.mul(n, 1 / l);
    const mid = v3.mul(v3.add(v3.add(A, B), C), 1 / 3), out = v3.dot(n, v3.sub(mid, inside(mid))) >= 0;
    if (!out) n = v3.mul(n, -1);
    const ia = put(a), ib = put(b), ic = put(c);
    for (const k of [ia, ib, ic]) addN(k, n);
    if (out) idx.push(ia, ib, ic); else idx.push(ia, ic, ib);
  }
  const d2 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const upIn = (m) => [m[0], 0.25, 0], lowIn = (m) => [m[0], -0.75, 0];
  const H = HEAD, n = XS.length;

  for (const sd of [1, -1]) {
    // ---- its top jaw and skull: five ribbons a side (the edge of its lip, its jaw's wall, its side wall, its roof's
    // shoulder, its roof); the way round it from its middle line, for the plates drawn on it
    const up = XS.map((x, i) => {
      const L0 = [H.lipB[i], H.lipU[i]], C = [H.cheekB[i], H.cheekU[i]], T = [H.templeB[i], H.templeU[i]], S = [H.shB[i], H.shU[i]], K = [0, H.topU[i]];
      const dl = d2(L0, C) || 1, L1 = [L0[0] + (C[0] - L0[0]) / dl * H.band, L0[1] + (C[1] - L0[1]) / dl * H.band];
      const lS = d2(K, S), lT = lS + d2(S, T), lC = lT + d2(T, C), lL1 = lC + d2(C, L1), lL0 = lL1 + H.band;
      const so = SOCKET.rows.find(r => r[0] === x) || null;
      return { x, L0, L1, C, T, S, K, lS, lT, lC, lL1, lL0, lip: x <= 3.9 ? 1 : x <= 4.5 ? 0.6 : 0, so, fa: so ? so[1] : 0.5, fb: so ? so[4] : 0.5, open: so && so[5] > 0 ? 1 : 0 };
    });
    // (a point of its side wall, so far up it from its cheek's line to its temple's; how far round it is)
    const W = (r, f) => [r.C[0] + (r.T[0] - r.C[0]) * f, r.C[1] + (r.T[1] - r.C[1]) * f], lW = (r, f) => r.lC + (r.lT - r.lC) * f;
    const U = (r, q, l, o = {}) => pt(r.x, q[1], sd * q[0], { uv: [r.x, sd * l], ...o });
    ribbon(up.map(r => [U(r, r.L0, r.lL0, { glow: r.lip }), U(r, r.L1, r.lL1)]), upIn);
    ribbon(up.map(r => [U(r, r.L1, r.lL1), U(r, r.C, r.lC)]), upIn);
    // (its side wall in two, under and over its eye's socket: one line everywhere else)
    // (its lower rim stands out of the wall where the socket is open: so far out, as pt's f, u and b)
    const IN = SOCKET.in, lipAt = (r) => { const q = W(r, r.fb), l = SOCKET.lip * r.open; return [-IN[1] * l + q[1], sd * (q[0] - IN[2] * l), IN[0] * l]; };
    ribbon(up.map(r => { const l = lipAt(r); return [U(r, r.C, r.lC), pt(r.x, l[0], l[1], { f: l[2], uv: [r.x, sd * lW(r, r.fb)] })]; }), upIn);
    ribbon(up.map(r => [U(r, W(r, r.fa), lW(r, r.fa), { ao: 0.3 * r.open }), U(r, r.T, r.lT)]), upIn);
    // ---- its eye's socket, in that wall: its roof under its brow (in the dark), its floor (its eye lies on it; the
    // dark of the hollow, a little of its eye's light), the ledge under its eye (its rim catches the light). Shut to a
    // point at its corners; its floor slopes down into it from its inner corner and stands steep at its outer
    const so = up.filter(r => r.so);
    const SP = (r, f, deep, o) => { const q = W(r, f), d = r.so[5] * deep; return pt(r.x, q[1] + IN[1] * d, sd * (q[0] + IN[2] * d), { f: -IN[0] * d, kind: 3, ...o }); };
    const SL = (r, o) => { const l = lipAt(r); return pt(r.x, l[0], l[1], { f: l[2], kind: 3, ...o }); };
    ribbon(so.map(r => [SP(r, r.so[1], 0, { ao: 0.75 }), SP(r, r.so[2], 1, { ao: 1 })]), (m) => [m[0], m[1] + 0.5, m[2]]);
    ribbon(so.map(r => [SP(r, r.so[2], 1, { ao: 1, glow: 1 }), SP(r, r.so[3], 1, { ao: 1, glow: 1 })]), upIn);
    ribbon(so.map(r => [SP(r, r.so[3], 1, { ao: 0.85 }), SL(r, { ao: 0.0 })]), (m) => [m[0], m[1] - 0.5, m[2]]);
    ribbon(up.map(r => [U(r, r.T, r.lT), U(r, r.S, r.lS)]), upIn);
    ribbon(up.map(r => [U(r, r.S, r.lS), U(r, r.K, 0)]), upIn);
    // ---- its lower jaw: the edge of its lip (a little inside its top lip's; behind the corners of its mouth, the
    // same seam), its wall, its underside
    const low = XS.map((x, i) => {
      const seam = x > H.corner, M0 = seam ? [H.lipB[i], H.lipU[i]] : [H.lipB[i] * 0.97, H.lipU[i] - 0.03], J = [H.jawB[i], H.jawU[i]], E = [H.edgeB[i], H.edgeU[i]], Bt = [0, H.botU[i]];
      const dl = d2(M0, J) || 1, M1 = [M0[0] + (J[0] - M0[0]) / dl * H.band * 0.85, M0[1] + (J[1] - M0[1]) / dl * H.band * 0.85];
      const lE = d2(Bt, E), lJ = lE + d2(E, J), lM1 = lJ + d2(J, M1), lM0 = lM1 + H.band;
      return { x, M0, M1, J, E, Bt, lE, lJ, lM1, lM0, lip: x <= 3.9 ? 1 : x <= 4.5 ? 0.6 : 0 };
    });
    const Lw = (r, q, l, o = {}) => pt(r.x, q[1], sd * q[0], { jw: -1, uv: [r.x, sd * (9 + l)], ...o });
    ribbon(low.map(r => [Lw(r, r.M0, r.lM0, { glow: r.lip }), Lw(r, r.M1, r.lM1)]), lowIn);
    ribbon(low.map(r => [Lw(r, r.M1, r.lM1), Lw(r, r.J, r.lJ)]), lowIn);
    ribbon(low.map(r => [Lw(r, r.J, r.lJ), Lw(r, r.E, r.lE)]), lowIn);
    ribbon(low.map(r => [Lw(r, r.E, r.lE), Lw(r, r.Bt, 0)]), lowIn);
    // ---- the web of skin at the corner of its mouth, from its top lip to its bottom (folded shut: no size)
    const web = XS.map((x, i) => i).filter(i => XS[i] >= 3.3 && XS[i] <= 5.1).map(i => [pt(XS[i], H.lipU[i], sd * H.lipB[i], { kind: 2 }), pt(XS[i], XS[i] > H.corner ? H.lipU[i] : H.lipU[i] - 0.03, sd * H.lipB[i] * (XS[i] > H.corner ? 1 : 0.97), { jw: -1, kind: 2 })]);
    ribbon(web, null, [0, 0, sd]);
    // ---- its brow: a ridge over its eye, its outer edge overhanging
    const br = BROW.map(([x, b, u, k]) => ({ x, b, u, k,
      i: pt(x, u + 0.0 * k, sd * (b - 0.5 * k)), t: pt(x, u + 0.26 * k, sd * (b - 0.08 * k)), o: pt(x, u + 0.1 * k, sd * (b + 0.24 * k)), w: pt(x, u - 0.2 * k, sd * (b - 0.04 * k), { ao: 0.6 }) }));
    const brIn = (m) => { let j = 0; while (j < br.length - 2 && -m[0] > br[j + 1].x) j++; const a = br[j], c = br[j + 1], q = Math.min(1, Math.max(0, (-m[0] - a.x) / (c.x - a.x))); return [m[0], a.u + (c.u - a.u) * q - 0.02, sd * (a.b + (c.b - a.b) * q - 0.1)]; };
    ribbon(br.map(r => [r.i, r.t]), brIn);
    ribbon(br.map(r => [r.t, r.o]), brIn);
    ribbon(br.map(r => [{ ...r.o, ao: 0.6 }, r.w]), brIn);
    flat(br[0].i, br[0].t, br[0].o, brIn); flat(br[0].i, br[0].o, br[0].w, brIn);
    // ---- the tip of its snout and of its chin
    const u0 = up[0], nose = pt(-0.26, -0.02, 0), noseIn = () => [-0.6, 0.15, 0];
    const ringU = [u0.L0, u0.L1, u0.C, u0.T, u0.S, u0.K];
    for (let j = 0; j < ringU.length - 1; j++) flat(nose, pt(0, ringU[j][1], sd * ringU[j][0]), pt(0, ringU[j + 1][1], sd * ringU[j + 1][0]), noseIn);
    flat(nose, pt(0, u0.L0[1], sd * u0.L0[0]), pt(0, u0.L0[1], 0), noseIn);
    const l0 = low[0], chin = pt(-0.14, -0.3, 0, { jw: -1 }), chinIn = () => [-0.6, -0.5, 0];
    const ringL = [l0.M0, l0.M1, l0.J, l0.E, l0.Bt];
    for (let j = 0; j < ringL.length - 1; j++) flat(chin, pt(0, ringL[j][1], sd * ringL[j][0], { jw: -1 }), pt(0, ringL[j + 1][1], sd * ringL[j + 1][0], { jw: -1 }), chinIn);
    flat(chin, pt(0, l0.M0[1], sd * l0.M0[0], { jw: -1 }), pt(0, l0.M0[1], 0, { jw: -1 }), chinIn);
  }
  // ---- its horns: four flat faces each, in two lengths, to a point; stiff (every point by its root's place)
  function horn(h, sd) {
    const jw = h.jw ?? 1, mid = !!h.mid;
    const dir = mid ? [Math.cos(FIN.lean), Math.sin(FIN.lean), 0] : h.dir, cv = mid ? [0.1, -0.02, 0] : h.curve || [0, 0, 0];
    const d = v3.norm([-dir[0], dir[1], sd * dir[2]]), c = [-cv[0], cv[1], sd * cv[2]];
    // across it: e1 level (a fin's thickness), e2 the other way (its breadth)
    let e1 = v3.cross(d, [0, 1, 0]);
    if (v3.len(e1) < 0.2) e1 = v3.cross(d, [0, 0, 1]);
    e1 = v3.norm(e1);
    const e2 = v3.norm(v3.cross(d, e1));
    const w = mid ? FIN.w * (0.6 + 0.4 * h.len / 1.65) : h.w, thin = mid ? FIN.thin : h.thin, L = h.len, b0 = mid ? 0 : sd * h.b;
    const axis = (t) => v3.add(v3.mul(d, L * t), v3.mul(c, L * t * t));
    const P = (o, t) => pt(h.x, h.u + o[1], b0 + o[2], { f: o[0], jw, tip: Math.max(0, t), kind: 1, glow: h.glow ?? (mid ? 1 : 0.55) });
    const ring = (t, s) => { const a = axis(t); return [v3.add(a, v3.mul(e1, thin * s)), v3.add(a, v3.mul(e2, w * s)), v3.add(a, v3.mul(e1, -thin * s)), v3.add(a, v3.mul(e2, -w * s))]; };
    const r0 = ring(-0.08, 1.05), r1 = ring(0.46, 0.6), tip = axis(1);
    const base = [-h.x, h.u, b0];
    const inAt = (t) => () => v3.add(base, axis(t));
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4;
      ribbon([[P(r0[j], -0.08), P(r0[k], -0.08)], [P(r1[j], 0.46), P(r1[k], 0.46)]], inAt(0.2));
      flat(P(r1[j], 0.46), P(r1[k], 0.46), P(tip, 1), inAt(0.7));
    }
  }
  for (const h of HORNS) { if (h.mid) horn(h, 1); else { horn(h, 1); horn(h, -1); } }

  for (let i = 0; i < nor.length; i += 3) { const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l; }
  return { rigs, rig: Uint16Array.from(rig), loc: Float32Array.from(loc), nor: Float32Array.from(nor), uv: Float32Array.from(uv), look: Float32Array.from(look), idx, n: rig.length };
}

const HEAD_VS = /* glsl */`
uniform float uFogD;
attribute vec3 aNormal;
attribute vec2 aUv;                  // m back from its snout; m round it from its middle line (its lower jaw's past 9)
attribute vec4 aLook;                // how much it takes its mouth's glow (a socket: its eye's); how deep in shade; along a horn 0..1 (-1: not one); 0 shell, 1 horn, 2 web, 3 its eye's socket
varying vec3 vN;
varying vec2 vUv;
varying vec4 vLook;
varying vec3 vToEye;
varying float vHaze;
void main() {
  vec4 mv = viewMatrix * vec4(position, 1.0);
  vN = aNormal; vUv = aUv; vLook = aLook; vToEye = cameraPosition - position;
  vHaze = clamp(1.0 - exp(-length(mv.xyz) * uFogD), 0.0, 0.88);       // (the room's fog: as its leaves')
  gl_Position = projectionMatrix * mv;
}`;
const HEAD_FS = /* glsl */`
uniform vec3 uSun, uFwd, uD0, uD1, uD2, uD3, uD4, uG0, uG1, uHaze;
uniform float uGlow, uOpen;
varying vec3 vN;
varying vec2 vUv;
varying vec4 vLook;
varying vec3 vToEye;
varying float vHaze;
float edge(float e, float v) { return smoothstep(e - 0.012, e + 0.012, v); }
vec3 tone(float v) {
  vec3 c = mix(uD0, uD1, edge(0.26, v));
  c = mix(c, uD2, edge(0.43, v));
  c = mix(c, uD3, edge(0.61, v));
  return mix(c, uD4, edge(0.83, v));
}
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  float glow = vLook.x, ao = vLook.y, tip = vLook.z, kind = vLook.w, g = min(uGlow, 1.4), lit = 0.0;
  // lit as its scales are (the room's light, the sky's), its undersides lifted a little by the meadow's light from below
  float lam = dot(n, uSun) * 0.5 + 0.5, sky = n.y * 0.5 + 0.5, under = max(-n.y, 0.0);
  float v = lam * 0.6 + sky * 0.16 + 0.03 + 0.22 * under * under + 0.14 * max(dot(n, uFwd), 0.0) - ao * 0.34;      // (and a little from before it: the planes of its face read from where she stands)
  vec3 col;
  if (kind > 2.5) {
    // its eye's socket: a hollow under its brow, the deeper in it the darker, darker than its darkest scale; the ledge
    // under its eye lit as the rest of it at its rim; a little of its eye's light on its floor
    col = mix(tone(max(v, 0.1)), uD0 * 0.36, smoothstep(0.2, 0.9, ao));
    col = mix(col, uG0 * 0.6, glow * 0.14 * min(g, 1.2));
  } else if (kind > 1.5) {
    // the web at its mouth's corner: dark skin, the glow of its mouth through it
    lit = 0.45 * smoothstep(0.1, 0.8, uOpen) * g;
    col = mix(uD0, uG0, lit);
  } else {
    if (kind < 0.5) {
      // great plates in rows as its scales lie: each row half a plate round from the last, each plate a tone deeper at
      // its root, where the plate before lies over it
      vec2 P = vec2(0.94, 0.84);
      float row = floor(vUv.x / P.y), fy = fract(vUv.x / P.y);
      float fx = fract(vUv.y / P.x + 0.5 * mod(row, 2.0)), t = abs(fx - 0.5) * 2.0;
      float lobe = 0.52 * sqrt(max(0.0, 1.0 - (1.0 - t) * (1.0 - t)));
      float d = fy - lobe;
      v -= 0.17 * (d > 0.0 ? 1.0 - smoothstep(0.0, 0.34, d) : 0.0) * smoothstep(0.5, 1.3, vUv.x);      // (none on the tip of its snout)
      // its nostrils: a dark slit either side of the tip of its snout
      vec2 q = vec2(vUv.x - 0.5, abs(vUv.y) - 0.3);
      q = vec2(q.x * 0.86 + q.y * 0.5, -q.x * 0.5 + q.y * 0.86) / vec2(0.2, 0.04);
      if (abs(vUv.y) < 1.2) v -= 0.4 * (1.0 - smoothstep(0.6, 1.0, dot(q, q)));
    }
    v = max(v, 0.29 - 0.2 * ao) - 0.0;
    col = tone(v);
    if (kind > 0.5) {
      // a horn: its tip takes the glow (its fins as its spine's spikes do)
      float k = edge(0.66, tip) * glow * min(g, 1.3);
      col = mix(col, mix(uG0, uG1, edge(0.84, tip)), k);
      lit = k;
    } else if (glow > 0.0) {
      // its lips: the light of its mouth on their edge, more as it opens
      float k = smoothstep(0.25, 0.95, glow) * (0.3 + 0.7 * smoothstep(0.05, 0.7, uOpen)) * g * 0.8;
      col = mix(col, mix(uG0, uG1, smoothstep(0.7, 1.0, glow) * 0.6), k);
      lit = k;
    }
  }
  // (its edges turned from the eye catch a little of its glow: it reads against the dark of the hall)
  float rim = 1.0 - max(dot(n, normalize(vToEye)), 0.0);
  col = mix(col, uG0, edge(0.86, rim) * 0.22 * g * (1.0 - lit));
  gl_FragColor = vec4(mix(col, uHaze, vHaze * (1.0 - 0.55 * lit)), 1.0);
}`;

export function createSerpentHead({ form, fog = null, sun = new THREE.Vector3(0.3, 0.88, -0.37) } = {}) {
  const F = form.face;
  if (!F || !F.rig) throw new Error('serpent-head: its form has no head to lay it on');
  const S = sculpt(), SC = SWARM_SCALES.spirit;
  const haze = fog ? (fog.colour.isVector3 ? fog.colour.clone() : new THREE.Vector3(fog.colour[0], fog.colour[1], fog.colour[2])) : new THREE.Vector3(0.6, 0.7, 0.6);
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(S.n * 3), 3), nor = new THREE.BufferAttribute(new Float32Array(S.n * 3), 3);
  pos.setUsage(THREE.DynamicDrawUsage); nor.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pos); geo.setAttribute('aNormal', nor);
  geo.setAttribute('aUv', new THREE.BufferAttribute(S.uv, 2)); geo.setAttribute('aLook', new THREE.BufferAttribute(S.look, 4));
  geo.setIndex(S.idx);
  const uniforms = { uSun: { value: sun.clone().normalize() }, uFwd: { value: new THREE.Vector3(0, 0, 1) }, uHaze: { value: haze }, uFogD: { value: fog ? fog.density : 0 }, uGlow: { value: 1 }, uOpen: { value: 0 },
    uG0: { value: rgb(SC.glow[0]) }, uG1: { value: rgb(SC.glow[1]) } };
  SC.scale.forEach((c, i) => { uniforms['uD' + i] = { value: rgb(c) }; });
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: HEAD_VS, fragmentShader: HEAD_FS, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;

  // ---- this frame: each place along it once (its frame, its jaw turned, how much of it is there), then its points
  const nR = S.rigs.length / 2, RO = new Float64Array(nR * 3), RM = new Float64Array(nR * 9), RK = new Float64Array(nR);
  const O = [0, 0, 0], M = new Float64Array(9), sBack = 1 - (headX(XS[XS.length - 1]) + 0.3) / form.length;
  const head = {
    object: mesh, triangles: S.idx.length / 3,
    update() {
      mesh.visible = form.grownAt(sBack) > 0.001;
      if (!mesh.visible) return;
      uniforms.uGlow.value = form.glowK ?? 1; uniforms.uOpen.value = F.open;
      headRig(F, 3, 0, O, M);
      uniforms.uFwd.value.set(M[0], M[1], M[2]);                       // (the way it looks)
      for (let r = 0; r < nR; r++) {
        RK[r] = headRig(F, S.rigs[r * 2], S.rigs[r * 2 + 1], O, M);
        RO[r * 3] = O[0]; RO[r * 3 + 1] = O[1]; RO[r * 3 + 2] = O[2];
        for (let c = 0; c < 9; c++) RM[r * 9 + c] = M[c];
      }
      const P = pos.array, N = nor.array, L = S.loc, Nl = S.nor, R = S.rig;
      for (let v = 0; v < S.n; v++) {
        const r = R[v], r3 = r * 3, r9 = r * 9, v3i = v * 3, k = RK[r];
        const f = L[v3i] * k, u = L[v3i + 1] * k, b = L[v3i + 2] * k, nf = Nl[v3i], nu = Nl[v3i + 1], nb = Nl[v3i + 2];
        P[v3i] = RO[r3] + RM[r9] * f + RM[r9 + 3] * u + RM[r9 + 6] * b;
        P[v3i + 1] = RO[r3 + 1] + RM[r9 + 1] * f + RM[r9 + 4] * u + RM[r9 + 7] * b;
        P[v3i + 2] = RO[r3 + 2] + RM[r9 + 2] * f + RM[r9 + 5] * u + RM[r9 + 8] * b;
        N[v3i] = RM[r9] * nf + RM[r9 + 3] * nu + RM[r9 + 6] * nb;
        N[v3i + 1] = RM[r9 + 1] * nf + RM[r9 + 4] * nu + RM[r9 + 7] * nb;
        N[v3i + 2] = RM[r9 + 2] * nf + RM[r9 + 5] * nu + RM[r9 + 8] * nb;
      }
      pos.needsUpdate = nor.needsUpdate = true;
    },
    setSun(v) { uniforms.uSun.value.copy(v).normalize(); },
  };
  return head;
}
