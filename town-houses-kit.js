// town-houses-kit.js
// The town's houses, each assembled from parts by rules, no two neighbours alike. The user, 10 Dec 2026, of the houses of
// the trials so far (each the same box: one height, one gable roof, one pattern of timbers): "ปัญหาเรื่องแพทเทิร์น
// สิ่งปลูกสร้างทำไงดี", with three pictures of old half-timbered streets; of the fixes offered she chose this one first:
// "ระบบประกอบบ้านไม่ซ้ำ". Built as the town's houses are (docs/world-rules.md, *Houses and the town*: Central Europe about
// 1450–1700, a stone ground floor, timber frames above, its door on the street, windows in axes over the openings below;
// calm, structural detail, no frills), on the town wall's kit (town-wall-kit.js: makers by material, frames, solids) and
// the castle's (castle-kit.js: faces with openings, surrounds, poly, side).
//
// THE PARTS (each a choice the recipe makes): its body (width, depth; one to three timber storeys over a stone one), the
// jetties (each storey standing out over the one below, its joists' ends showing under it), the framing in one of four
// real patterns of the period (FRAMES: 'plain'; 'alemannic': wide panels, long braces; 'franconian': curved braces in
// pairs, St Andrew's crosses under the windows, often red; 'saxon': close posts, two rails, short braces at the
// corners), its timber's colour, its plaster's, its roof (eaves to the street or its gable; steep, 49–62°; tiles, slate
// or wooden shingles; a half-hip at a gable; a ridge sagging a little with age), dormers or a cross gable rising from its
// front, chimneys; a detached house may have an outside stair up to its first storey and a lean-to at an end. Its gables
// are framed in tiers as its storeys are (gableWindows, gableTimbers); under every overhang its soffit; in a row nothing
// of a house stands into its neighbour's lot (docs/town-kit.md, *The house system*).
//
//   const kit = createWallKit(), castle = createCastleKit(kit), houses = createHouseKit(kit, castle);
//   const spec = houses.recipe(rng, { L, D, detached, prev, ends, shop, tall })   a house chosen: rng() 0..1; prev the
//                     neighbour's spec (the next differs from it in height or roof, framing, plaster and roof stuff); ends:
//                     [x 0, x L] shown (a row's end, a gap) or against a neighbour; tall: its eave at least so high (m; a
//                     house against a terrace's wall). A deep house (D over 12 m) turns its gable to the street
//   kit.at({ x, y, z, yaw }, () => houses.house(spec))      in its own frame: x 0..L along its street, z 0..D into its lot
//                     (z 0 the stone storey's front, facing -z), y 0 the street. Returns { eave, ridge, front (z of its top
//                     storey's front), axes }
//   createHouseKit(kit, castle, { mode: 'light' })   the same houses from the same recipes, light, for far away (a city of
//                     hundreds: town-city-quarters.js): every face, timber, window and roof where it is, but drawn flat (a
//                     beam its front only, a window or a door a dark pane on its wall, no reveals, bars, straps or joists'
//                     ends, a roof's slopes whole); what she meets of it exactly as the whole house's (its solids)
// Everything is what she meets too (kit.solid: her floor map): she walks under the jetties (a jetty stands out over her as
// over anyone: a front jettied over the street she does not climb, as the guild hall's, district-kit.js), climbs the rest:
// the ends, the backs, the roofs, the dormers, the chimneys; up the outside stairs.

import * as THREE from 'three';
import { archOutline } from './castle-kit.js';

// (town-roof.js, her clay roof texture, sets this: each house's clay roof starts its picture at a place of its own along
// its eaves, so no two roofs begin on the same tiles; off, the uv are as always)
export const ROOF_UV = { shift: false };
// (town-roof-tiles.js, the roof kit's tiles modelled near her, town-city.html?kitroof=1, sets these. on: a whole house's
// clay eaves left to the tiles (no lips of their own), its slopes cut in strips on the tiles' columns, its verges' boards
// standing over the tiles' ends. capture: an array while a house is built whole; each clay slope pushed into it as
// { P: its corners in the world, UV: its uv (m along its eaves, up its slope), clip: [u0, u1] its tiles inside its
// verges' boards or null, key: which slope of the house, kind: its clay }. Off, every house is as it always was)
export const ROOF_TILES = { on: false, capture: null, W: 0.42 };
const TILE_MATS = new Set(['tileRed', 'tileOrange', 'tileOchre', 'tileBrown']);

const TAN = (deg) => Math.tan(deg * Math.PI / 180);
const V2 = ([a, b]) => new THREE.Vector2(a, b);
const ROT_OUT = new THREE.Matrix4().makeRotationY(-Math.PI / 2);          // a shape's (z, y) onto a face at x = 0, facing -x
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const FRAMES = ['plain', 'alemannic', 'franconian', 'saxon'];
const MAX_PANEL = { plain: 1.45, alemannic: 2.5, franconian: 1.3, saxon: 0.92 };
const PLASTERS = ['plasterWhite', 'plaster', 'plasterWhite', 'plasterOchre', 'plaster', 'plasterGrey', 'plasterButter', 'plasterPeach'];     // (quiet: a colour now and then)
const ROOF_MATS = ['tileBrown', 'tileOchre', 'slate', 'tileBrown', 'shingles', 'tileOchre', 'slate', 'tileBrown', 'tileRed'];     // (mostly clay; a town kept its wooden shingles few)
const SHUTTERS = ['shutterGreen', 'shutterRed', 'shutterBlue', 'shutterYellow'];

export function createHouseKit(kit, castle, { mode = 'full' } = {}) {
  const M = kit.M, { solid, collider } = kit, SD = kit.SOLID_DEEP, DEEP = kit.DEEP, LITE = mode === 'light';
  const { poly, side } = castle, face = LITE ? liteFace : castle.face, surround = LITE ? liteSurround : castle.surround;

  // ---- drawing helpers
  // a quad with its own uvs, turned to face `toward`; a triangle the same
  let uShift = 0;                                                       // (ROOF_UV: this house's, m along its eaves)
  const shifted = (mk, UV) => (uShift && TILE_MATS.has(mk) ? UV.map(([a, b]) => [a + uShift, b]) : UV);
  function quad(mk, P, UV, toward) {
    UV = shifted(mk, UV);
    const o = dot(crs(sub(P[1], P[0]), sub(P[2], P[0])), toward) < 0 ? [0, 3, 2, 1] : [0, 1, 2, 3];
    M[mk].tri(P[o[0]], P[o[1]], P[o[2]], UV[o[0]], UV[o[1]], UV[o[2]]);
    M[mk].tri(P[o[0]], P[o[2]], P[o[3]], UV[o[0]], UV[o[2]], UV[o[3]]);
  }
  function tri(mk, P, UV, toward) {
    UV = shifted(mk, UV);
    const o = dot(crs(sub(P[1], P[0]), sub(P[2], P[0])), toward) < 0 ? [0, 2, 1] : [0, 1, 2];
    M[mk].tri(P[o[0]], P[o[1]], P[o[2]], UV[o[0]], UV[o[1]], UV[o[2]]);
  }
  // a clay roof's slope (a quad, or a triangle of three points), drawn, and kept for town-roof-tiles.js when it asks
  // (ROOF_TILES.capture: its corners in the world, as the maker puts them; its uv as drawn)
  function slope(mk, P, UV, toward, clip = null, key = 0) {
    (P.length === 3 ? tri : quad)(mk, P, UV, toward);
    const cap = ROOF_TILES.capture;
    if (!cap || LITE || !TILE_MATS.has(mk)) return;
    const e = M[mk].f;
    cap.push({
      P: P.map(([x, y, z]) => (e ? [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]] : [x, y, z])),
      UV: shifted(mk, UV), clip: clip && [clip[0] + uShift, clip[1] + uShift], key, kind: mk,
    });
  }
  // (light) a convex outline [z, y] flat on a face's plane at x (a run's frame: facing -x); uv its (z, y), or (y, z)
  function flat(mk, pts, x, swap = false) {
    for (let i = 1; i + 1 < pts.length; i++) {
      const P = [pts[0], pts[i], pts[i + 1]];
      tri(mk, P.map(([z, y]) => [x, y, z]), P.map(([z, y]) => (swap ? [y, z] : [z, y])), [-1, 0, 0]);
    }
  }
  const outlineOf = (h, kind = 'flat') => archOutline(h.w, h.y0, h.spring, h.kind || kind).map(([a, b]) => [a + h.z, b]);
  // (light) castle-kit.js's face: the wall whole, each glazed opening a dark pane on it; its surround a flat band behind
  function liteFace({ z0 = 0, L, y0, y1, out, holes = [] }) {
    flat(out, [[z0, y0], [z0 + L, y0], [z0 + L, y1], [z0, y1]], 0);
    for (const h of holes) if (h.glass !== false) flat('glass', outlineOf(h, 'pointed'), -0.08);
  }
  function liteSurround(h, w = 0.32, p = 0.08, mk = 'dressing') {
    flat(mk, archOutline(h.w + 2 * w, h.y0 - (h.sill === false ? 0.001 : w), h.spring, h.kind || 'pointed').map(([a, b]) => [a + h.z, b]), -0.04);
  }
  // a beam of a maker on a face (a run's frame: the face at x 0, outside toward -x), proud by d, from (za, ya) to (zb, yb)
  function beam(mk, za, ya, zb, yb, w = 0.2, d = 0.05) {
    const lz = zb - za, ly = yb - ya, l = Math.hypot(lz, ly);
    if (l < 1e-3) return;
    const nz = -ly / l * w / 2, ny = lz / l * w / 2;
    const P = [[za + nz, ya + ny], [zb + nz, yb + ny], [zb - nz, yb - ny], [za - nz, ya - ny]];
    const at = (q, x) => [x, q[1], q[0]];
    poly(mk, P.map((q) => at(q, -d)), [-1, 0, 0]);
    if (LITE) return;
    for (let k = 0; k < 4; k++) {
      const a = P[k], b = P[(k + 1) % 4], mid = [(a[0] + b[0]) / 2 - (za + zb) / 2, (a[1] + b[1]) / 2 - (ya + yb) / 2];
      poly(mk, [at(a, -d), at(b, -d), at(b, 0), at(a, 0)], [0, mid[1], mid[0]]);
    }
  }
  // a brace bowed by `bow` m at its middle (three straight pieces: the period's curved braces, adzed from a bent trunk)
  function curved(mk, za, ya, zb, yb, bow, w = 0.17) {
    if (LITE) { beam(mk, za, ya, zb, yb, w); return; }                         // (light: its bow too small to see from afar)
    const lz = zb - za, ly = yb - ya, l = Math.hypot(lz, ly), cz = (za + zb) / 2 - ly / l * bow * 2, cy = (ya + yb) / 2 + lz / l * bow * 2;
    let pz = za, py = ya;
    for (let i = 1; i <= 3; i++) {
      const t = i / 3, qz = (1 - t) * (1 - t) * za + 2 * (1 - t) * t * cz + t * t * zb, qy = (1 - t) * (1 - t) * ya + 2 * (1 - t) * t * cy + t * t * yb;
      beam(mk, pz, py, qz, qy, w);
      pz = qz; py = qy;
    }
  }
  // a face of any outline with openings (a run's frame: the face at x 0 facing -x): as castle-kit.js's face, any shape
  function shapeFace({ outline, holes = [], out, reveal, depth = 0.14 }) {
    if (LITE) { flat(out, outline, 0); for (const h of holes) if (h.glass !== false) flat('glass', outlineOf(h), -0.08); return; }
    const shape = new THREE.Shape(outline.map(V2));
    const lines = holes.map((h) => archOutline(h.w, h.y0, h.spring, h.kind || 'flat').map(([a, b]) => [a + h.z, b]));
    for (const o of lines) shape.holes.push(new THREE.Path(o.map(V2)));
    M[out].take(new THREE.ShapeGeometry(shape), ROT_OUT);
    holes.forEach((h, i) => {
      const o = lines[i], d = h.depth || depth;
      for (let k = 0; k < o.length; k++) {
        const [za, ya] = o[k], [zb, yb] = o[(k + 1) % o.length];
        const A0 = [0, ya, za], B0 = [0, yb, zb], A1 = [d, ya, za], B1 = [d, yb, zb];
        const uv = Math.abs(yb - ya) > Math.abs(zb - za) ? (p) => [p[0], p[1]] : (p) => [p[0], p[2]];
        M[reveal].tri(A0, B0, A1, uv(A0), uv(B0), uv(A1)); M[reveal].tri(B0, B1, A1, uv(B0), uv(B1), uv(A1));
      }
      if (h.glass !== false) M.glass.take(new THREE.ShapeGeometry(new THREE.Shape(o.map(V2))), ROT_OUT.clone().setPosition(d, 0, 0));
    });
  }
  // the bars of a window: one upright, one across (its small panes), just in front of its glass
  function muntins(mk, h, d = 0.14) {
    if (LITE) return;
    const x0 = d - 0.07, x1 = d - 0.03, ym = h.y0 + (h.spring - h.y0) * 0.58;
    M[mk].box(x0, x1, h.y0, h.spring, h.z - 0.022, h.z + 0.022, 'xXzZ');
    M[mk].box(x0, x1, ym - 0.022, ym + 0.022, h.z - h.w / 2, h.z + h.w / 2, 'xyY');
  }
  // a plank door in an opening (a run's frame), its boards upright, two iron straps across it
  function door(h, x = 0.3) {
    if (LITE) { flat('doorWood', outlineOf(h), -0.08, true); return; }
    const g = new THREE.ShapeGeometry(new THREE.Shape(archOutline(h.w, h.y0, h.spring, h.kind || 'flat').map(([a, b]) => V2([a + h.z, b]))));
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) { const u = uv.getX(i); uv.setXY(i, uv.getY(i), u); }      // (the boards upright)
    M.doorWood.take(g, ROT_OUT.clone().setPosition(x, 0, 0));
    for (const y of [h.y0 + 0.45, h.y0 + Math.min(1.5, h.spring - 0.25)]) M.iron.box(x - 0.025, x, y, y + 0.07, h.z - h.w / 2 + 0.08, h.z + h.w / 2 - 0.08, 'xyYzZ');
  }

  // ---- a storey of timber framing on a face (a run's frame), its pattern one of FRAMES. wins: the windows' middles
  // (local z); door: { z, w } (an upper door: the outside stair's); ends: whether each end of the face is a corner
  function frameStorey({ len, y0, h, kind, mk, plaster, wins = [], winW = 0.9, door: dr = null, shutters = null, bare = false }) {
    const wy0 = y0 + (kind === 'saxon' ? 0.95 : 0.88), wy1 = y0 + h - (kind === 'saxon' ? 0.5 : 0.42);
    const holes = wins.map((z) => ({ z, w: winW, y0: wy0, spring: wy1, kind: 'flat', depth: 0.14 }));
    if (dr) holes.push({ z: dr.z, w: dr.w, y0, spring: y0 + 2.05, kind: 'flat', depth: 0.16, glass: false, door: true });
    face({ L: len, y0, y1: y0 + h, out: plaster, holes, reveal: mk });
    for (const q of holes) {
      if (q.door) { door({ ...q, y0: y0 + 0.02 }, 0.12); continue; }
      muntins(mk, q);
      if (shutters) for (const sd of [-1, 1]) {
        const za = q.z + sd * (q.w / 2 + 0.03), zb = za + sd * (q.w / 2);
        M[shutters].box(-0.095, -0.055, q.y0, q.spring, Math.min(za, zb), Math.max(za, zb), LITE ? 'x' : 'xXyYzZ');
      }
    }
    if (LITE && bare) return;                                                    // (light: an end against a neighbour its plaster only)
    // the posts: at the corners, either side of every opening, and enough between to keep each panel to its pattern's width
    let posts = [{ z: 0.15, w: 0.3 }, { z: len - 0.15, w: 0.3 }];
    for (const q of holes) for (const sd of [-1, 1]) posts.push({ z: q.z + sd * (q.w / 2 + 0.09), w: 0.16, open: true });
    posts.sort((a, b) => a.z - b.z);
    posts = posts.filter((p, i) => i === 0 || p.z - posts[i - 1].z > 0.22 || (posts[i - 1].w = Math.max(posts[i - 1].w, p.w), false));
    const isOpen = (a, b) => holes.find((q) => q.z > a && q.z < b && q.w + 0.2 >= b - a - 0.05);
    const out = [];
    for (let i = 0; i + 1 < posts.length; i++) {
      out.push(posts[i]);
      const a = posts[i].z, b = posts[i + 1].z;
      if (!isOpen(a, b) && b - a > MAX_PANEL[kind]) {
        const k = Math.ceil((b - a) / MAX_PANEL[kind]);
        for (let j = 1; j < k; j++) out.push({ z: a + (b - a) * j / k, w: 0.16 });
      }
    }
    out.push(posts[posts.length - 1]);
    posts = out;
    const panels = [];
    for (let i = 0; i + 1 < posts.length; i++) { const a = posts[i].z, b = posts[i + 1].z, q = isOpen(a, b); panels.push({ a, b, q, end: i === 0 || i === posts.length - 2 }); }
    // sill and head, the posts
    beam(mk, 0, y0 + 0.13, len, y0 + 0.13, 0.26); beam(mk, 0, y0 + h - 0.13, len, y0 + h - 0.13, 0.26);
    for (const p of posts) beam(mk, p.z, y0 + 0.26, p.z, y0 + h - 0.26, p.w);
    // the rails: under the windows (the breast), over them
    const rb = wy0 - 0.09, rh = wy1 + 0.09;
    for (const P of panels) {
      if (P.q && P.q.door) continue;
      const inWin = !!P.q;
      if (kind !== 'alemannic' || inWin) beam(mk, P.a, rb, P.b, rb, 0.16);
      if ((kind === 'saxon' || (kind === 'franconian' && !inWin)) && rh < y0 + h - 0.35) beam(mk, P.a, rh, P.b, rh, 0.15);
    }
    // the braces, by the pattern
    const mid = len / 2;
    for (const P of panels) {
      if (P.q) {                                                               // under a window: franconian St Andrew's cross
        if (kind === 'franconian' && !P.q.door) { beam(mk, P.a + 0.1, y0 + 0.28, P.b - 0.1, rb - 0.08, 0.13); beam(mk, P.a + 0.1, rb - 0.08, P.b - 0.1, y0 + 0.28, 0.13); }
        continue;
      }
      const toMid = (P.a + P.b) / 2 < mid;                                      // (braces lean toward the face's middle)
      const [o, n] = toMid ? [P.a, P.b] : [P.b, P.a];                           // the panel's outer post, its inner
      if (kind === 'plain' && P.end) {
        beam(mk, o, y0 + 0.3, n, rb - 0.1, 0.17); beam(mk, o, y0 + h - 0.3, n, rb + 0.14, 0.17);
      } else if (kind === 'alemannic' && (P.end || P.b - P.a > 1.25)) {
        beam(mk, o, y0 + 0.3, n, y0 + h - 0.3, 0.2);                            // a long brace, sill to head
      } else if (kind === 'franconian') {
        const ym = y0 + h * 0.5;                                                // a half-man: bowed braces from the post's middle
        curved(mk, o, ym, n, y0 + 0.3, 0.06); curved(mk, o, ym, n, y0 + h - 0.3, -0.06);
      } else if (kind === 'saxon' && P.end) {
        const c = P.a < mid ? 0.15 : len - 0.15, sd = P.a < mid ? 1 : -1;      // short braces at the corner post's foot and head
        beam(mk, c + sd * 0.72, y0 + 0.28, c, y0 + 0.9, 0.15); beam(mk, c, y0 + h - 0.9, c + sd * 0.72, y0 + h - 0.28, 0.15);
      }
    }
  }

  // ---- a gable's windows by its tiers (a run's frame: the gable from zl to zl + len, its foot at e, its rakes meeting at
  // ridge; top: where its wall ends, the ridge or a half-hip's foot): in the first tier at the axes below that fit under its
  // rakes, fewer and smaller above, one in the middle where none fits. A gable's windows stand even about its middle
  function gableWindows({ zl, len, e, ridge, t, top, axes = [] }) {
    const c = zl + len / 2, hw = (y) => (ridge - y) / t, out = [], Hg = top - e;
    const tiers = Hg >= 2.6 ? [[0.85, 1.9, 0.78, 4], [2.85, 3.75, 0.66, 2], [5.05, 5.7, 0.5, 1]] : Hg >= 1.75 ? [[0.5, 1.25, 0.6, 1]] : [];
    for (const [a, b, w, most] of tiers) {
      if (e + b + 0.35 > top) break;
      const room = hw(e + b + 0.1) - 0.32 - w / 2;                              // (how far from the middle a window's middle may stand)
      if (room < 0) break;
      const groups = [];
      for (const z of axes) {
        const d = Math.abs(z - c);
        if (d > room) continue;
        const g = groups.find((q) => Math.abs(q.d - d) < 0.05);
        if (g) g.zs.push(z); else groups.push({ d, zs: [z] });
      }
      groups.sort((p, q) => p.d - q.d);
      let zs = [];
      for (const g of groups) { if (zs.length + g.zs.length > most) break; zs.push(...g.zs); }
      if (!zs.length) zs = [c];
      for (const z of zs) out.push({ z, w, y0: e + a, spring: e + b, kind: 'flat', depth: 0.12 });
    }
    return out;
  }
  // ---- a gable's timbers (a run's frame, as gableWindows): the tie at its foot, the rafters up its edges, a rail across at
  // each attic floor, posts on each beside its windows and between to its pattern's widths, a rail under its windows,
  // braces by the pattern; a half-hip's gable a head under the hip
  function gableTimbers({ zl, len, e, ridge, t, top, kind, mk, holes = [] }) {
    const c = zl + len / 2, hw = (y) => (ridge - y) / t, rakeY = (z) => ridge - Math.abs(z - c) * t, MP = MAX_PANEL[kind] || 1.3;
    beam(mk, zl, e + 0.13, zl + len, e + 0.13, 0.26);
    const yt = Math.min(top - 0.1, ridge - 0.42), yf = e + 0.26, ri = 0.13 * Math.hypot(1, t) / t;          // (the rafters' middles in from the rake: their edge 3 cm under the roof)
    for (const s of [-1, 1]) beam(mk, c + s * (hw(yf) - ri), yf, c + s * Math.max(0.05, hw(yt) - ri), yt, 0.2, 0.06);
    const half = top < ridge - 0.3;
    if (half) beam(mk, c - hw(top) + 0.05, top - 0.12, c + hw(top) - 0.05, top - 0.12, 0.22);
    const rails = [];
    for (let y = e + 2.3; y < top - 0.85 && hw(y) > 0.8; y += 2.2) rails.push(y);
    for (const y of rails) beam(mk, c - hw(y) + 0.14, y, c + hw(y) - 0.14, y, 0.2);
    const bounds = [yf, ...rails.map((y) => y + 0.1), half ? top - 0.23 : top];
    for (let i = 0; i + 1 < bounds.length; i++) {
      const y0 = bounds[i], y1 = bounds[i + 1] - (i + 2 < bounds.length ? 0.2 : 0);
      if (y1 - y0 < 0.5) continue;
      const wins = holes.filter((q) => q.y0 > y0 - 0.05 && q.y0 < y1);
      // where its posts stand: beside each window, the king post in the middle, more between, out toward the rafters
      const anchors = [];
      for (const q of wins) anchors.push(q.z - q.w / 2 - 0.09, q.z + q.w / 2 + 0.09);
      if (!wins.some((q) => Math.abs(q.z - c) < q.w / 2 + 0.25)) anchors.push(c);
      const reach = hw(y0) - 0.3;
      const pts = [c - reach, ...anchors.filter((z) => Math.abs(z - c) < reach).sort((a, b) => a - b), c + reach], zs = [];
      for (let j = 0; j + 1 < pts.length; j++) {
        const a = pts[j], b = pts[j + 1];
        if (j > 0) zs.push(a);
        if (wins.some((q) => q.z > a && q.z < b)) continue;
        const k = Math.ceil((b - a) / MP - 0.05);
        for (let m = 1; m < k; m++) zs.push(a + (b - a) * m / k);
      }
      const hAt = (z) => Math.min(y1, rakeY(z) - 0.16) - y0;
      const ps = zs.filter((z) => hAt(z) > 0.35).sort((a, b) => a - b);
      for (const z of ps) beam(mk, z, y0, z, y0 + hAt(z), 0.16);
      let rb = null;
      if (wins.length) {                                                         // a rail under its windows, a head over each
        rb = wins[0].y0 - 0.09;
        beam(mk, c - hw(rb) + 0.14, rb, c + hw(rb) - 0.14, rb, 0.15);
        for (const q of wins) if (q.spring + 0.09 < y1 - 0.3) beam(mk, q.z - q.w / 2 - 0.09, q.spring + 0.09, q.z + q.w / 2 + 0.09, q.spring + 0.09, 0.14);
      }
      // braces by the pattern, in the panels without a window (leaning toward the middle)
      for (let j = 0; j + 1 < ps.length; j++) {
        const a = ps[j], b = ps[j + 1];
        if (wins.some((q) => q.z > a && q.z < b)) {
          if (kind === 'franconian' && rb !== null && rb - y0 > 0.55) { beam(mk, a + 0.1, y0 + 0.12, b - 0.1, rb - 0.1, 0.12); beam(mk, a + 0.1, rb - 0.1, b - 0.1, y0 + 0.12, 0.12); }
          continue;
        }
        const [o, n] = (a + b) / 2 < c ? [a, b] : [b, a], hp = Math.min(hAt(a), hAt(b)), next = Math.abs(n - c) < 0.06;
        if (hp < 0.8 || b - a < 0.45) continue;
        if (kind === 'alemannic' || (kind === 'plain' && next)) beam(mk, o, y0 + 0.1, n, y0 + hp - 0.1, 0.17);
        else if (kind === 'franconian') { curved(mk, o, y0 + hp * 0.5, n, y0 + 0.1, 0.05, 0.15); curved(mk, o, y0 + hp * 0.5, n, y0 + hp - 0.1, -0.05, 0.15); }
        else if (kind === 'saxon' && next) beam(mk, n + Math.sign(o - n) * Math.min(0.6, b - a - 0.15), y0 + 0.1, n, y0 + 0.62, 0.14);
      }
    }
  }

  // ---- the stone storey's face (a run's frame): its openings with dressed surrounds, quoins at its corners, its sill course
  function stoneFace({ len, h, holes = [], quoins = [true, true], course = true, base = DEEP }) {
    face({ L: len, y0: base, y1: h, out: 'stone', holes });
    for (const q of holes) {
      surround(q, q.door ? 0.3 : q.shop ? 0.26 : 0.15, q.door || q.shop ? 0.08 : 0.06);
      if (q.door) door(q, 0.3);
      else muntins('timber', q, q.depth || 0.3);
    }
    for (const [end, sd] of [[0, 1], [len, -1]]) {                             // quoins: long and short by turns
      if (!quoins[end === 0 ? 0 : 1]) continue;
      for (let i = 0, y = 0; y < h - 0.3; i++, y += 0.34) {
        const l = i % 2 ? 0.34 : 0.62, z0 = end - sd * 0.025, z1 = end + sd * l;
        M.dressing.box(-0.025, 0, y, Math.min(h - 0.24, y + 0.32), Math.min(z0, z1), Math.max(z0, z1), LITE ? 'x' : 'xyYzZ');
      }
    }
    if (course) M.dressing.box(-0.1, 0, h - 0.22, h, 0, len, 'xyY');           // the sill course where the timber begins
  }

  // Local u follows the ridge, v points outwards. The bottom course curls
  // past the fascia. Clip at cross gables without restarting the tile pattern.
  function clayEdge(mat, a, b, t, point, outward) {
    const width = 0.32;
    for (let k = Math.floor(a / width); k < Math.ceil(b / width); k++) {
      const start = k * width;
      for (let j = 0; j < 4; j++) {
        const l = Math.max(a, start + j * width / 4), r = Math.min(b, start + (j + 1) * width / 4);
        if (r - l < 0.001) continue;
        const high = u => 0.018 + 0.082 * (1 - (2 * (u - start) / width - 1) ** 2);
        const lip = (u, d) => point(u, high(u) - 0.075 * t - d, 0.075);
        const back = u => point(u, 0.14 * t - 0.012, -0.14);
        quad(mat, [lip(l,0), lip(r,0), back(r), back(l)], [[l,0],[r,0],[r,0.24],[l,0.24]], outward.map((n,i) => i === 1 ? 1 : n));
        quad(mat, [lip(l,0.035), lip(r,0.035), point(r, -0.045, 0), point(l, -0.045, 0)],
          [[l,0.1],[r,0.1],[r,0.17],[l,0.17]], [0,-1,0]);
        quad(mat, [lip(l,0), lip(r,0), lip(r,0.035), lip(l,0.035)], [[l,0.14],[r,0.14],[r,0.18],[l,0.18]], outward);
      }
    }
  }

  // Taper each terracotta cap and close the exposed end of each overlap.
  // (the kit's tiles under it, ROOF_TILES.on: a wider cap, its sides brought down onto the tiles' crests on a slope of
  // tan `pitchTan`, so nothing shows under its rim)
  function clayRidge(mat, a, b, point, axis, across, radius, pitchTan = 0) {
    const count = Math.max(1, Math.round((b - a) / 0.52));
    let spread = Math.PI / 2;
    if (ROOF_TILES.on && pitchTan > 0) {
      radius *= 1.3;
      const crest = 0.15 * Math.hypot(1, pitchTan);
      while (spread < Math.PI * 0.8 && -0.035 + radius * Math.cos(spread) > crest - pitchTan * radius * Math.sin(spread)) spread += 0.02;
    }
    const ring = (u, r) => Array.from({ length: 7 }, (_, j) => {
      const angle = (j - 3) * spread / 3;
      return point(u, r * Math.cos(angle) - 0.035, r * Math.sin(angle));
    });
    for (let i = 0; i < count; i++) {
      const u = a + (b-a)*i/count, v = a + (b-a)*(i+1)/count;
      const A = ring(u, radius), B = ring(v, radius * 0.86);
      // Close the underside when looking up past the eaves.
      quad(mat, [A[0], B[0], B[6], A[6]], [[u,0],[v,0],[v,0.2],[u,0.2]], [0,-1,0]);
      const inner = i ? ring(u, radius * 0.86) : null;
      for (let j = 0; j < 6; j++) {
        const p = j * 0.043, q = p + 0.043;
        quad(mat, [A[j],B[j],B[j+1],A[j+1]], [[u,p],[v,p],[v,q],[u,q]], across.map((n,k) => k === 1 ? 1 : n*(j-2.5)));
        const front = axis.map(n => -n);
        if (inner) quad(mat, [A[j],A[j+1],inner[j+1],inner[j]], [[u,p],[u,q],[u+0.02,q],[u+0.02,p]], front);
        else tri(mat, [point(u,-0.035,0),A[j],A[j+1]], [[0.16,0.1],[0,p],[0,q]], front);
        if (i === count-1) tri(mat, [point(v,-0.035,0),B[j],B[j+1]], [[0.16,0.1],[0,p],[0,q]], axis);
      }
    }
  }

  // ---- a roof in its own frame: its ridge along x from 0 to Lr, its eaves along z 0 and Dr (the walls' lines) at e.
  // over: m its eaves stand out (one for both, or [z 0's, z Dr's]: a row's gable-front house keeps its eave tight to a
  // neighbour); gable: m out at each end; hip: of each gable's height, how much a half-hip takes off its top; sag: m its
  // ridge sinks at its middle; walls: each gable's wall ('timber': framed plaster; 'stone'; null: none), kind its framing,
  // gaxes its windows' axes ([x, z] points of this frame on its foot; none: its middle); hole: { x0, x1, y } the front slope
  // left out below y over x0..x1 (where a cross gable stands). Returns { ridge, ye (its lower eave), top(u, v), t }
  function roof({ Lr, Dr, e, pitch, over = 0.45, gable = [0.32, 0.32], hip = [0, 0], mat, sag = 0, walls = ['timber', 'timber'], mk, plaster, kind = 'plain', gaxes = [null, null], hole = null }) {
    const ov = Array.isArray(over) ? over : [over, over];
    const t = TAN(pitch), sn = Math.sin(pitch * Math.PI / 180), H = Dr / 2 * t, ridge = e + H, th = 0.16;
    const YE = [e - ov[0] * t, e - ov[1] * t], ZE = [-ov[0], Dr + ov[1]];         // each eave: its height, its line (z 0's side, z Dr's)
    const tH = TAN(Math.min(72, pitch + 10));
    const xa = -gable[0], xb = Lr + gable[1];
    const yh = [ridge - hip[0] * H, ridge - hip[1] * H], dx = [(ridge - yh[0]) / tH, (ridge - yh[1]) / tH];
    const xr0 = xa + dx[0], xr1 = xb - dx[1];
    const zAt = (y, sd) => Dr / 2 + sd * (ridge - y) / t;
    const ry = (x) => ridge - sag * Math.sin(Math.PI * Math.min(1, Math.max(0, (x - xr0) / Math.max(0.01, xr1 - xr0))));
    const xs = [xr0], step = LITE ? (sag > 0.05 ? 3 : Infinity) : 1;      // (light: its slopes whole, a sagging ridge in a few)
    const kitTiles = ROOF_TILES.on && !LITE && TILE_MATS.has(mat);         // (the kit's tiles on it: its strips on their columns)
    if (kitTiles) { const g = 2 * ROOF_TILES.W; for (let x = (Math.floor((xr0 + uShift) / g) + 1) * g - uShift; x < xr1 - 0.2; x += g) if (x > xr0 + 0.2) xs.push(x); }
    else for (let x = xr0 + step; x < xr1 - 0.2; x += step) xs.push(x);
    if (hole) xs.push(hole.x0, hole.x1);
    xs.push(xr1);
    xs.sort((a, b) => a - b);
    const verges = [gable[0] > 0.02 ? xa + 0.09 : -Infinity, gable[1] > 0.02 ? xb - 0.09 : Infinity];      // (the tiles: inside the verges' boards)
    for (const sd of [-1, 1]) {
      const si = sd < 0 ? 0 : 1, ye = YE[si], zE = ZE[si], zW = sd < 0 ? 0 : Dr, o = ov[si], up = [0, 1, sd * 1.2];
      const sv = (y) => (y - ye) / sn;                                           // (uv: metres up the slope from its eave)
      for (let i = 0; i + 1 < xs.length; i++) {
        const x0 = xs[i], x1 = xs[i + 1];
        if (x1 - x0 < 1e-4) continue;
        const holed = hole && sd < 0 && x0 >= hole.x0 - 1e-6 && x1 <= hole.x1 + 1e-6;
        const y0 = holed ? hole.y : ye, z0 = holed ? zAt(hole.y, sd) : zE;
        slope(mat, [[x0, y0, z0], [x1, y0, z0], [x1, ry(x1), Dr / 2], [x0, ry(x0), Dr / 2]], [[x0, sv(y0)], [x1, sv(y0)], [x1, sv(ry(x1))], [x0, sv(ry(x0))]], up, verges, si + 1);
        if (!holed) {                                                           // the eave's board and its underside to the wall
          quad('wood', [[x0, ye - th, zE], [x1, ye - th, zE], [x1, ye, zE], [x0, ye, zE]], [[x0, 0], [x1, 0], [x1, th], [x0, th]], [0, 0, sd]);
          quad('wood', [[x0, ye - th, zE], [x1, ye - th, zE], [x1, e - th, zW], [x0, e - th, zW]], [[x0, 0], [x1, 0], [x1, o], [x0, o]], [0, -1, 0]);
        }
      }
      if (!LITE && TILE_MATS.has(mat) && o > 0.2) {
        const cut = sd < 0 && hole;
        const runs = cut ? [[xa, cut.x0], [cut.x1, xb]] : [[xa, xb]];
        for (const [a,b] of runs) {
          if (!kitTiles) clayEdge(mat, a+0.04, b-0.04, t, (u,h,v) => [u,ye+h,zE+sd*v], [0,0,sd]);
          const n = Math.floor((b-a)/0.85);
          for (let j = 0; j < n; j++) {
            const x = a + (j+0.5)*(b-a)/n;
            beamLine('wood', [x,ye-th-0.055,zE], [x,e-th-0.055,zW], 0.115, 0.13);
          }
        }
      }
      // a half-hip's slope ends, the eave's ends under them
      for (const [p, q, yk, fwd] of [[xa, xr0, yh[0], true], [xr1, xb, yh[1], false]]) {
        if (q <= p + 1e-4) continue;
        const P = fwd ? [[p, ye, zE], [q, ye, zE], [q, ridge, Dr / 2], [p, yk, zAt(yk, sd)]] : [[p, ye, zE], [q, ye, zE], [q, yk, zAt(yk, sd)], [p, ridge, Dr / 2]];
        slope(mat, P, P.map(([x, y]) => [x, sv(y)]), up, verges, si + 1);
        quad('wood', [[p, ye - th, zE], [q, ye - th, zE], [q, ye, zE], [p, ye, zE]], [[p, 0], [q, 0], [q, th], [p, th]], [0, 0, sd]);
        quad('wood', [[p, ye - th, zE], [q, ye - th, zE], [q, e - th, zW], [p, e - th, zW]], [[p, 0], [q, 0], [q, o], [p, o]], [0, -1, 0]);
      }
    }
    if (!LITE && TILE_MATS.has(mat)) {
      clayRidge(mat, xr0-0.06, xr1+0.06, (u,h,v) => [u,ry(u)+h,Dr/2+v], [1,0,0], [0,0,1], 0.18, t);
    } else for (let i = 0; i + 1 < xs.length; i++) {
      const x0 = xs[i] - (i === 0 ? 0.04 : 0), x1 = xs[i + 1] + (i === xs.length - 2 ? 0.04 : 0);
      if (x1 - x0 < 1e-4) continue;
      for (const sd of [-1, 1]) quad(mat, [[x0, ry(xs[i]) + 0.08, Dr / 2], [x1, ry(xs[i + 1]) + 0.08, Dr / 2], [x1, ry(xs[i + 1]) - 0.02, Dr / 2 + sd * 0.15], [x0, ry(xs[i]) - 0.02, Dr / 2 + sd * 0.15]],
        [[x0, 0], [x1, 0], [x1, 0.16], [x0, 0.16]], [0, 1, sd]);
    }
    // each end: a half-hip's own slope (its board, its underside), a verge board standing proud of the tiles and under the
    // gable's overhang its soffit; the gable's wall under it
    for (const [k, x, sx, xr] of [[0, xa, -1, xr0], [1, xb, 1, xr1]]) {
      const yk = yh[k], xw = k === 0 ? 0 : Lr;
      if (hip[k] > 0) {
        slope(mat, [[x, yk, zAt(yk, -1)], [x, yk, zAt(yk, 1)], [xr, ridge, Dr / 2]], [[zAt(yk, -1), 0], [zAt(yk, 1), 0], [Dr / 2, (ridge - yk) / Math.sin(Math.atan(tH))]], [sx, 1, 0], null, 3 + k);
        quad('wood', [[x, yk - th, zAt(yk, -1)], [x, yk - th, zAt(yk, 1)], [x, yk, zAt(yk, 1)], [x, yk, zAt(yk, -1)]], [[0, 0], [1, 0], [1, th], [0, th]], [sx, 0, 0]);
        tri('wood', [[x, yk - th, zAt(yk, -1)], [x, yk - th, zAt(yk, 1)], [xr, ridge - th, Dr / 2]], [[zAt(yk, -1), 0], [zAt(yk, 1), 0], [Dr / 2, ridge - yk]], [-sx, -1, 0]);
      }
      for (const sd of [-1, 1]) {                                               // the verge up from the eave to the ridge or the hip
        const si = sd < 0 ? 0 : 1, ye = YE[si], zE = ZE[si], zW = sd < 0 ? 0 : Dr, zt = zAt(yk, sd), U = ROOF_TILES.on && TILE_MATS.has(mat) ? 0.17 : 0.10, W = 0.085;
        const xv = gable[k] > 0.02 ? x : x + sx * 0.012, xi = xv - sx * W;      // (at a neighbour: just out of the wall's plane)
        quad('wood', [[xv, ye - th, zE], [xv, yk - th, zt], [xv, yk + U, zt], [xv, ye + U, zE]], [[zE, 0], [zt, 0], [zt, 0.3], [zE, 0.3]], [sx, 0, 0]);
        quad('wood', [[xi, ye, zE], [xi, yk, zt], [xi, yk + U, zt], [xi, ye + U, zE]], [[zE, 0], [zt, 0], [zt, U], [zE, U]], [-sx, 0, 0]);
        quad('wood', [[xv, ye + U, zE], [xv, yk + U, zt], [xi, yk + U, zt], [xi, ye + U, zE]], [[zE, 0], [zt, 0], [zt, W], [zE, W]], [0, 1, sd * 0.5]);
        if (gable[k] > 0.02 && Math.abs(zt - zW) > 0.05)                         // (from the wall's line: the eave's underside has the corner)
          quad('wood', [[x, e - th, zW], [x, yk - th, zt], [xw, yk - th, zt], [xw, e - th, zW]], [[zW, 0], [zt, 0], [zt, gable[k]], [zW, gable[k]]], [0, -1, 0]);
      }
      const wall = walls[k];
      if (!wall) continue;
      const yw = Math.min(ridge, yk + gable[k] * tH);
      side([xw, 0], [xw, Dr], [sx, 0], (len, zOf) => {
        const za = zOf([xw, 0]), zb = zOf([xw, Dr]), zl = Math.min(za, zb);
        const outline = yw >= ridge - 1e-3 ? [[zl, e], [zl + len, e], [zl + len / 2, ridge]]
          : [[zl, e], [zl + len, e], [zl + len / 2 + (ridge - yw) / t, yw], [zl + len / 2 - (ridge - yw) / t, yw]];
        if (wall === 'stone') { shapeFace({ outline, out: 'stone', reveal: 'stone' }); return; }
        const top = Math.min(yw, ridge), axes = (gaxes[k] || [[xw, Dr / 2]]).map((p) => zOf(p));
        const holes = gableWindows({ zl, len, e, ridge, t, top, axes });
        shapeFace({ outline, holes, out: plaster, reveal: mk });
        for (const q of holes) muntins(mk, q, 0.12);
        gableTimbers({ zl, len, e, ridge, t, top, kind, mk, holes });
      });
    }
    const top = (u, v) => {
      if (u < xa || u > xb || v < ZE[0] || v > ZE[1]) return -Infinity;
      let y = ridge - Math.abs(v - Dr / 2) * t;
      if (hip[0] > 0) y = Math.min(y, yh[0] + (u - xa) * tH);
      if (hip[1] > 0) y = Math.min(y, yh[1] + (xb - u) * tH);
      return y;
    };
    return { ridge, ye: Math.min(YE[0], YE[1]), top, t };
  }

  // ---- a dormer on a roof's front slope (the roof's frame: its slope y = e + z t from the wall's line z 0)
  function dormer({ x, w, zd, h, e, t, mat, mk, plaster, pitch = 50 }) {
    const yd = e + zd * t, ye2 = yd + h, t2 = TAN(pitch), ov = 0.2, yr = ye2 + (w / 2 + ov) * t2 - ov * t2;
    const zr = (yr - e) / t + 0.2, zc = (ye2 - e) / t + 0.12;
    const clear = ROOF_TILES.on && !LITE && TILE_MATS.has(mat) ? 0.12 : 0;   // (the kit's tiles before it: its sill and foot clear of their tops)
    side([x - w / 2, zd], [x + w / 2, zd], [0, -1], (len, zOf) => {
      const a = Math.min(zOf([x - w / 2, zd]), zOf([x + w / 2, zd])), hw = { z: a + len / 2, w: Math.min(0.85, len - 0.5), y0: yd + 0.22 + clear, spring: ye2 - 0.14, kind: 'flat', depth: 0.12 };
      face({ L: len, y0: yd - 0.25, y1: ye2, out: plaster, holes: [hw], reveal: mk });
      muntins(mk, hw, 0.12);
      for (const z of [a + 0.08, a + len - 0.08]) beam(mk, z, yd - 0.1, z, ye2 - 0.05, 0.16);
      beam(mk, a, ye2 - 0.08, a + len, ye2 - 0.08, 0.16);
      if (clear) beam(mk, a, yd + 0.1, a + len, yd + 0.1, 0.36);              // (its foot a deep sill: the tiles' crests before timber)
      else beam(mk, a, yd + 0.08, a + len, yd + 0.08, 0.15);
      if (!LITE && TILE_MATS.has(mat)) {
        beam(mk, a+len/2, ye2, a+len/2, yr-0.11, 0.11);
        for (const sign of [-1,1]) {
          beam(mk, a+len/2+sign*(len/2-0.11), ye2, a+len/2, yr-0.13, 0.11);
          beam(mk, hw.z+sign*(hw.w/2+0.05), hw.y0, hw.z+sign*(hw.w/2+0.05), hw.spring, 0.10);
        }
        beam('wood', a+0.12, hw.y0-0.045, a+len-0.12, hw.y0-0.045, 0.09, 0.14);
      }
      shapeFace({ outline: [[a, ye2], [a + len, ye2], [a + len / 2, ye2 + (len / 2) * t2]], out: plaster, reveal: mk });
    });
    for (const sd of [-1, 1]) {                                                 // its cheeks, down to the slope
      const xx = x + sd * w / 2;
      tri(plaster, [[xx, yd - 0.25, zd], [xx, ye2, zd], [xx, ye2, zc]], [[zd, yd], [zd, ye2], [zc, ye2]], [sd, 0, 0]);
      const xo = x + sd * (w / 2 + ov), yo = ye2 - ov * t2;                     // its small roof, back into the big one
      if (!LITE && TILE_MATS.has(mat)) {
        if (!ROOF_TILES.on) clayEdge(mat, zd - 0.25, (yo - e) / t, t2, (u,h,v) => [xo+sd*v,yo+h,u], [sd,0,0]);
        if (sd < 0) clayRidge(mat, zd - 0.25 - 0.045, zr, (u,h,v) => [x+v,yr+h,u], [0,0,1], [1,0,0], 0.125, t2);
      }
      slope(mat, [[xo, yo, zd - 0.25], [x, yr, zd - 0.25], [x, yr, zr], [xo, yo, zr]], [[zd - 0.25, 0], [zd - 0.25, (w / 2 + ov) / Math.cos(Math.atan(t2))], [zr, (w / 2 + ov) / Math.cos(Math.atan(t2))], [zr, 0]], [sd, 1, 0],
        [zd - 0.23, Infinity], 100 + Math.round(x * 10) * 2 + (sd < 0 ? 0 : 1));
      quad('wood', [[xo, yo - 0.12, zd - 0.25], [x, yr - 0.12, zd - 0.25], [x, yr + 0.05, zd - 0.25], [xo, yo + 0.05, zd - 0.25]], [[0, 0], [1, 0], [1, 0.17], [0, 0.17]], [0, 0, -1]);
      // under its eaves: the front's overhang, the side's back to where it meets the big roof
      quad('wood', [[xo, yo - 0.12, zd - 0.25], [x, yr - 0.12, zd - 0.25], [x, yr - 0.12, zd], [xo, yo - 0.12, zd]], [[0, 0], [w / 2 + ov, 0], [w / 2 + ov, 0.25], [0, 0.25]], [0, -1, 0]);
      const zs = (yo - 0.12 - e) / t;
      if (zs > zd + 0.05) quad('wood', [[xo, yo - 0.12, zd], [xo, yo - 0.12, zs], [xx, ye2 - 0.12, zs], [xx, ye2 - 0.12, zd]], [[zd, 0], [zs, 0], [zs, ov], [zd, ov]], [0, -1, 0]);
    }
    return (u, v) => (Math.abs(u - x) <= w / 2 + ov && v >= zd - 0.25 && v <= zr ? yr - Math.abs(u - x) * t2 : -Infinity);
  }

  // ---- a cross gable rising from the front through the eaves (the roof's frame: the front wall's line at z 0)
  function crossGable({ x, w, hc, e, t, mat, mk, plaster, kind, pitch, wins }) {
    const ec = e + hc, t2 = TAN(pitch), ov = 0.35, yr = ec + (w / 2) * t2, zc = hc / t + 0.12, zr = (yr - e) / t + 0.25;
    side([x - w / 2, 0], [x + w / 2, 0], [0, -1], (len, zOf) => {
      const a = Math.min(zOf([x - w / 2, 0]), zOf([x + w / 2, 0]));
      kit.at({ z: a }, () => frameStorey({ len, y0: e, h: hc, kind, mk, plaster, wins: wins.map((u) => zOf([u, 0]) - a), winW: 0.85 }));
      const gl = gableWindows({ zl: a, len, e: ec, ridge: yr, t: t2, top: yr, axes: [a + len / 2] });
      shapeFace({ outline: [[a, ec], [a + len, ec], [a + len / 2, yr]], holes: gl, out: plaster, reveal: mk });
      for (const q of gl) muntins(mk, q, 0.12);
      gableTimbers({ zl: a, len, e: ec, ridge: yr, t: t2, top: yr, kind, mk, holes: gl });
    });
    for (const sd of [-1, 1]) {
      const xx = x + sd * w / 2;
      tri(plaster, [[xx, e, 0], [xx, ec, 0], [xx, ec, zc]], [[0, e], [0, ec], [zc, ec]], [sd, 0, 0]);
      const xo = x + sd * (w / 2 + ov), yo = ec - ov * t2, sl = (w / 2 + ov) / Math.cos(Math.atan(t2)), zm = (yo - e) / t, zs = (yo - 0.14 - e) / t;
      if (!LITE && TILE_MATS.has(mat)) {
        if (!ROOF_TILES.on) clayEdge(mat, -0.45, zm, t2, (u,h,v) => [xo+sd*v,yo+h,u], [sd,0,0]);
        if (sd < 0) clayRidge(mat, -0.45 - 0.045, zr, (u,h,v) => [x+v,yr+h,u], [0,0,1], [1,0,0], 0.125, t2);
      }
      slope(mat, [[xo, yo, -0.45], [x, yr, -0.45], [x, yr, zr], [xo, yo, zr]], [[-0.45, 0], [-0.45, sl], [zr, sl], [zr, 0]], [sd, 1, 0], [-0.43, Infinity], 50 + (sd < 0 ? 0 : 1));
      quad('wood', [[xo, yo - 0.14, -0.45], [x, yr - 0.14, -0.45], [x, yr + 0.06, -0.45], [xo, yo + 0.06, -0.45]], [[0, 0], [1, 0], [1, 0.2], [0, 0.2]], [0, 0, -1]);
      quad('wood', [[xo, yo - 0.14, -0.45], [xo, yo - 0.14, zm], [xo, yo, zm], [xo, yo, -0.45]], [[0, 0], [1, 0], [1, 0.14], [0, 0.14]], [sd, 0, 0]);
      // under its eaves: the front's overhang (under its rake), the side's back to where it meets the big roof
      quad('wood', [[xo, yo - 0.14, -0.45], [x, yr - 0.14, -0.45], [x, yr - 0.14, 0], [xo, yo - 0.14, 0]], [[0, 0], [w / 2 + ov, 0], [w / 2 + ov, 0.45], [0, 0.45]], [0, -1, 0]);
      if (zs > 0.05) quad('wood', [[xo, yo - 0.14, 0], [xo, yo - 0.14, zs], [xx, ec - 0.14, zs], [xx, ec - 0.14, 0]], [[0, 0], [zs, 0], [zs, ov], [0, ov]], [0, -1, 0]);
    }
    return { hole: { x0: x - w / 2, x1: x + w / 2, y: ec + 0.05 }, top: (u, v) => (Math.abs(u - x) <= w / 2 + ov && v >= -0.45 && v <= zr ? Math.min(yr - Math.abs(u - x) * t2, yr) : -Infinity) };
  }

  // ---- an outside stair of timber up an end wall to a door on the first storey, a landing with a pent roof over it
  // (the house's frame; sx: -1 at x 0, +1 at x L; up along +z from z0 to the landing)
  function outsideStair({ xw, sx, z0, rise, mat }) {
    const n = Math.round(rise / 0.19), r = rise / n, go = 0.27, w = 1.0, zl = z0 + n * go, ln = 1.4;
    const xn = xw + sx * 0.1, xo = xn + sx * w, x0 = Math.min(xn, xo), x1 = Math.max(xn, xo);     // (10 cm off the wall: clear of its quoins and sill course)
    if (LITE) quad('planks', [[x0, r, z0], [x1, r, z0], [x1, rise + 0.02, zl], [x0, rise + 0.02, zl]], [[x0, z0], [x1, z0], [x1, zl], [x0, zl]], [0, 1, -1]);      // (light: the flight one slope)
    else for (let i = 0; i < n; i++) {
      const y = (i + 1) * r, za = z0 + i * go;
      M.planks.box(x0, x1, y - 0.03, y + 0.02, za, za + go + 0.02, 'xXyYzZ');
    }
    M.planks.box(x0, x1, rise - 0.05, rise + 0.02, zl, zl + ln, 'xXyYzZ');     // the landing (2 cm over the wall's sill course)
    for (const xx of [xo - sx * 0.05]) {                                        // its stringer and posts on the open side (1 cm proud of the treads' ends)
      const P = [[xx, 0.1, z0], [xx, rise - 0.05, zl]];
      beamLine('timber', P[0], P[1], 0.12, 0.26);
      for (const [z, y] of [[z0 + 0.1, 0], [zl + 0.1, 0], [zl + ln - 0.1, 0]]) { M.timber.box(xx - 0.07, xx + 0.07, y, rise + 1.05, z - 0.07, z + 0.07, 'xXzZY'); collider(xx, z, 0.12, 0, rise + 1.05); }
      beamLine('timber', [xx, 1.05, z0 + 0.1], [xx, rise + 1.0, zl + 0.1], 0.08, 0.08);
      M.timber.box(xx - 0.04, xx + 0.04, rise + 0.96, rise + 1.04, zl + 0.1, zl + ln - 0.1, 'xXyYzZ');
    }
    M.timber.box(x0, x1, rise + 0.96, rise + 1.04, zl + ln - 0.12, zl + ln - 0.04, 'xXyYzZ');
    // the pent roof over the landing, from the wall out
    const yt = rise + 2.65, yo = yt - 0.75, xr = xw + sx * (w + 0.45);
    slope(mat, [[xw, yt, zl - 0.35], [xw, yt, zl + ln + 0.35], [xr, yo, zl + ln + 0.35], [xr, yo, zl - 0.35]], [[zl, 0], [zl + ln, 0], [zl + ln, 1.3], [zl, 1.3]], [sx, 1, 0], [zl - 0.33, zl + ln + 0.33], 70);
    quad('wood', [[xr, yo - 0.1, zl - 0.35], [xr, yo - 0.1, zl + ln + 0.35], [xr, yo, zl + ln + 0.35], [xr, yo, zl - 0.35]], [[0, 0], [1, 0], [1, 0.1], [0, 0.1]], [sx, 0, 0]);
    quad('wood', [[xw, yt - 0.1, zl - 0.35], [xw, yt - 0.1, zl + ln + 0.35], [xr, yo - 0.1, zl + ln + 0.35], [xr, yo - 0.1, zl - 0.35]], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, -1, 0]);
    solid(x0 - 0.1, x1 + 0.1, z0, zl + ln, (u, v, o) => {
      if (v < zl) { const i = Math.min(n - 1, Math.max(0, Math.floor((v - z0) / go))); o.push([SD, (i + 1) * r, 'wood']); }
      else if (v > zl + ln - 0.4) o.push([SD, rise + 1.05, 'wood']);              // (its rail at the landing's end: it holds her)
      else o.push([SD, rise, 'wood']);
    });
    return { door: zl + ln / 2 };
  }
  // a beam between two points in a vertical plane of constant x (w across, h deep)
  function beamLine(mk, a, b, w, h) {
    const dz = b[2] - a[2], dy = b[1] - a[1], l = Math.hypot(dz, dy), ny = dz / l * h / 2, nz = -dy / l * h / 2;
    const P = [[a[2] + nz, a[1] + ny], [b[2] + nz, b[1] + ny], [b[2] - nz, b[1] - ny], [a[2] - nz, a[1] - ny]];
    for (const xx of [a[0] - w / 2, a[0] + w / 2]) poly(mk, P.map(([z, y]) => [xx, y, z]), [xx - a[0], 0, 0]);
    for (let k = 0; k < 4; k++) { const p = P[k], q = P[(k + 1) % 4]; poly(mk, [[a[0] - w / 2, p[1], p[0]], [a[0] + w / 2, p[1], p[0]], [a[0] + w / 2, q[1], q[0]], [a[0] - w / 2, q[1], q[0]]], [0, (p[1] + q[1]) / 2 - (a[1] + b[1]) / 2, (p[0] + q[0]) / 2 - (a[2] + b[2]) / 2]); }
  }

  // ---- a lean-to against an end (the house's frame; sx: -1 at x 0, +1 at x L): walls of boards, a door in its front end,
  // its roof sloping away from the house from hi to lo
  function leanTo({ xw, sx, z0, d, w, hi, lo, mat }) {
    const xo = xw + sx * w, yAt = (x) => hi + (lo - hi) * Math.abs(x - xw) / w;
    side([xo, z0], [xo, z0 + d], [sx, 0], (len) => face({ L: len, y0: -0.05, y1: lo, out: 'planks' }));
    side([xw, z0], [xo, z0], [0, -1], (len, zOf) => {
      const zw = zOf([xw, z0]), zo = zOf([xo, z0]), dz = zw + (zo - zw) * 0.55;
      const hole = { z: dz, w: 0.95, y0: 0.02, spring: Math.min(1.95, yAt(xw + sx * w * 0.55) - 0.25), kind: 'flat', glass: false, depth: 0.08 };
      shapeFace({ outline: [[Math.min(zw, zo), -0.05], [Math.max(zw, zo), -0.05], [Math.max(zw, zo), zo > zw ? lo : hi], [Math.min(zw, zo), zo > zw ? hi : lo]], holes: [hole], out: 'planks', reveal: 'timber' });
      door(hole, 0.06);
    });
    side([xw, z0 + d], [xo, z0 + d], [0, 1], (len, zOf) => {
      const zw = zOf([xw, z0 + d]), zo = zOf([xo, z0 + d]);
      shapeFace({ outline: [[Math.min(zw, zo), -0.05], [Math.max(zw, zo), -0.05], [Math.max(zw, zo), zo > zw ? lo : hi], [Math.min(zw, zo), zo > zw ? hi : lo]], out: 'planks', reveal: 'timber' });
    });
    const xr = xo + sx * 0.3, yr = lo - 0.3 * (hi - lo) / w;
    slope(mat, [[xw, hi + 0.05, z0 - 0.3], [xw, hi + 0.05, z0 + d + 0.3], [xr, yr, z0 + d + 0.3], [xr, yr, z0 - 0.3]], [[z0, 0], [z0 + d, 0], [z0 + d, w + 0.3], [z0, w + 0.3]], [sx, 1, 0], [z0 - 0.28, z0 + d + 0.28], 60);
    quad('wood', [[xr, yr - 0.12, z0 - 0.3], [xr, yr - 0.12, z0 + d + 0.3], [xr, yr, z0 + d + 0.3], [xr, yr, z0 - 0.3]], [[0, 0], [1, 0], [1, 0.12], [0, 0.12]], [sx, 0, 0]);
    quad('wood', [[xw, hi - 0.07, z0 - 0.3], [xw, hi - 0.07, z0 + d + 0.3], [xr, yr - 0.12, z0 + d + 0.3], [xr, yr - 0.12, z0 - 0.3]], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, -1, 0]);
    for (const z of [z0 - 0.3, z0 + d + 0.3]) quad('wood', [[xw, hi - 0.07, z], [xr, yr - 0.12, z], [xr, yr, z], [xw, hi + 0.05, z]], [[0, 0], [1, 0], [1, 0.1], [0, 0.1]], [0, 0, z < z0 ? -1 : 1]);
    solid(Math.min(xw, xr), Math.max(xw, xr), z0 - 0.3, z0 + d + 0.3, (u, v, o) => { const f = Math.min(1, Math.abs(u - xw) / (w + 0.3)); o.push([SD, hi + (yr - hi) * f, 'roof']); });
  }

  // ---- the recipe: a house's parts, chosen
  function recipe(rng, { L, D, detached = false, prev = null, ends = [true, true], shop = null, tall = 0 } = {}) {
    const pick = (list) => list[Math.floor(rng() * list.length) % list.length];
    const pickNot = (list, not) => { for (let i = 0; i < 16; i++) { const v = pick(list); if (v !== not) return v; } return pick(list); };
    const narrow = L < 7.3;
    let n = narrow ? pick([2, 2, 3]) : L < 9.6 ? pick([1, 2, 2, 2, 3]) : pick([1, 2, 2]);
    let kind = rng() < (narrow ? 0.6 : 0.32) ? 'gable' : 'eaves';
    if (prev && prev.kind === kind && prev.storeys.length === n) {              // (no two alike side by side: their height or their roof)
      if (rng() < 0.5) kind = kind === 'gable' ? 'eaves' : 'gable'; else n = n === 1 ? 2 : n === 3 ? 2 : pick([1, 3]);
    }
    const least = !tall || tall <= 5.9 ? 1 : tall <= 8.6 ? 2 : 3;               // (tall: storeys enough for its eave, the stone one taller if need be)
    if (n < least) n = least;
    if (tall && n === least && least < 3 && prev && prev.storeys.length === n && prev.kind === kind) n = least + 1;
    if (D > 12) kind = 'gable';
    let stone = 2.85 + rng() * 0.5;
    const storeys = Array.from({ length: n }, (_, i) => 2.72 - i * 0.1 + rng() * 0.12);
    if (tall) stone = Math.min(4.2, Math.max(stone, tall - storeys.reduce((a, b) => a + b, 0)));
    const jetty = storeys.map((_, i) => (rng() < 0.18 ? 0 : (0.3 + rng() * 0.22) * (i ? 0.8 : 1)));
    const frame = pickNot(FRAMES, prev && prev.frame);
    const timber = frame === 'franconian' && rng() < 0.6 ? 'timberRed' : pickNot(['timber', 'timber', 'timberGrey'], prev && prev.timber);
    const plaster = pickNot(PLASTERS, prev && prev.plaster);
    const mat = pickNot(ROOF_MATS, prev && prev.roof.mat);
    const pitch = kind === 'gable' ? 55 + rng() * 7 : 49 + rng() * 7;
    const hip = kind === 'gable' ? [rng() < 0.38 ? 0.26 + rng() * 0.12 : 0, detached && rng() < 0.5 ? 0.3 : 0]
      : [ends[0] && detached && rng() < 0.45 ? 0.3 + rng() * 0.1 : 0, ends[1] && detached && rng() < 0.45 ? 0.3 + rng() * 0.1 : 0];
    // the front's axes of windows, the door's, a shop's
    const nAx = Math.max(2, Math.min(4, Math.floor((L - 0.9) / 2.25) + 1));
    const axes = Array.from({ length: nAx }, (_, i) => (i + 0.5) * L / nAx);
    const doorAx = nAx === 2 ? pick([0, 1]) : rng() < 0.5 ? Math.floor(nAx / 2) : pick([0, nAx - 1]);
    const shopAx = (shop === null ? rng() < 0.28 : shop) ? (doorAx === 0 ? 1 : 0) : -1;
    // the roof's own: dormers or a cross gable (houses with their eaves to the street), chimneys
    let dormers = [], cross = null;
    if (kind === 'eaves') {
      if (L >= 7.4 && rng() < 0.42 && !(prev && prev.roof.cross)) cross = { x: axes[Math.floor(nAx / 2)] - (nAx % 2 ? 0 : L / nAx / 2), w: Math.min(4.3, Math.max(3.0, L * 0.42)), h: 2.45 };
      else if (rng() < 0.7) { const k = L >= 8.5 && rng() < 0.6 ? 2 : 1; dormers = k === 1 ? [axes[Math.floor(nAx / 2)] - (nAx % 2 ? 0 : L / nAx / 2)] : [axes[0] + 0.2, axes[nAx - 1] - 0.2]; }
    }
    const chimneys = [];
    if (rng() < 0.78) chimneys.push(0.25 + rng() * 0.5);
    if (L > 9 && rng() < 0.4) chimneys.push(chimneys.length ? 1 - chimneys[0] : 0.8);
    const sag = rng() < 0.15 ? 0.1 + rng() * 0.06 : 0.015 + rng() * 0.05;
    const warm = ['plasterPeach', 'plasterButter', 'plasterOchre'].includes(plaster);       // (no red shutters on red timbers, no yellow on warm plaster)
    const shutterOk = SHUTTERS.filter((c) => c !== (prev && prev.shutters) && !(c === 'shutterRed' && timber === 'timberRed') && !(c === 'shutterYellow' && warm));
    const shutters = rng() < 0.28 ? pick(shutterOk) : null;
    // a detached house: an outside stair up one end, a lean-to on the other
    const stairAt = detached && n >= 1 && rng() < 0.4 ? pick([0, 1]) : -1;
    const leanAt = detached && rng() < 0.45 ? (stairAt === 0 ? 1 : stairAt === 1 ? 0 : pick([0, 1])) : -1;
    return { L, D, kind, stone, storeys, jetty, frame, timber, plaster, roof: { mat, pitch, hip, sag, dormers, cross, chimneys }, axes, doorAx, shopAx, shutters, ends, detached, stairAt, leanAt };
  }

  // ---- a house
  function house(s) {
    const { L, D, stone: S, storeys, jetty, frame: kind, timber: mk, plaster, axes, ends } = s;
    uShift = ROOF_UV.shift ? (Math.abs(Math.sin(L * 12.9898 + D * 78.233 + s.roof.pitch * 3.71) * 43758.5453) % 1) * 24 : 0;
    const n = storeys.length, ys = [], fz = [];
    { let y = S, z = 0; for (let i = 0; i < n; i++) { ys.push(y); z -= jetty[i]; fz.push(z); y += storeys[i]; } }
    const wallTop = S + storeys.reduce((a, b) => a + b, 0), e = wallTop + (TILE_MATS.has(s.roof.mat) ? 0.18 : 0), fT = n ? fz[n - 1] : 0;
    const shown = (k) => ends[k] || s.detached, base = Math.min(DEEP, s.base || DEEP);      // (base: its stone storey down to the land's lowest under it)
    // the stone storey: its front (door, windows, a shop), its back, its ends
    side([0, 0], [L, 0], [0, -1], (len, zOf) => {
      const holes = axes.map((x, i) => (i === s.doorAx ? { z: zOf([x, 0]), w: 1.15, y0: 0.03, spring: 1.78, kind: 'round', glass: false, depth: 0.32, sill: false, door: true }
        : i === s.shopAx ? { z: zOf([x, 0]), w: Math.min(2.2, L / axes.length - 0.5), y0: 0.82, spring: 1.75, kind: 'round', depth: 0.3, shop: true }
          : { z: zOf([x, 0]), w: 0.92, y0: 0.95, spring: 2.0, kind: 'flat', depth: 0.3 }));
      stoneFace({ len, h: S, holes, quoins: [shown(1), shown(0)], base });
    });
    side([0, D], [L, D], [0, 1], (len, zOf) => {
      const holes = s.detached ? axes.filter((_, i) => i % 2 === 0).map((x) => ({ z: zOf([x, D]), w: 0.85, y0: 1.0, spring: 1.95, kind: 'flat', depth: 0.3 })) : [];
      stoneFace({ len, h: S, holes, quoins: [shown(0), shown(1)], base });
    });
    for (const [k, xw, sx] of [[0, 0, -1], [1, L, 1]]) side([xw, 0], [xw, D], [sx, 0], (len, zOf) => {
      const holes = shown(k) && s.detached && D > 7 && s.leanAt !== k && s.stairAt !== k ? [{ z: zOf([xw, D * 0.62]), w: 0.85, y0: 1.0, spring: 1.95, kind: 'flat', depth: 0.3 }] : [];
      stoneFace({ len, h: S, holes, quoins: [shown(k), shown(k)], course: shown(k), base });
    });
    // the timber storeys: front (in axes over the openings below), back, ends; the jetties under them
    const stair = s.stairAt >= 0 ? { k: s.stairAt, z0: Math.max(0.6, D * 0.18) } : null;
    let stairDoor = null;
    if (stair) {
      const xw = stair.k === 0 ? 0 : L;
      ({ door: stairDoor } = outsideStair({ xw, sx: stair.k === 0 ? -1 : 1, z0: stair.z0, rise: S, mat: s.roof.mat }));
    }
    for (let i = 0; i < n; i++) {
      const y0 = ys[i], h = storeys[i], f = fz[i];
      side([0, f], [L, f], [0, -1], (len, zOf) => frameStorey({ len, y0, h, kind, mk, plaster, wins: axes.map((x) => zOf([x, f])), shutters: s.shutters }));
      side([0, D], [L, D], [0, 1], (len, zOf) => frameStorey({ len, y0, h, kind, mk, plaster, wins: s.detached || i === n - 1 ? axes.filter((_, j) => j % 2 === 1 || axes.length < 3).map((x) => zOf([x, D])) : [], shutters: s.shutters }));
      for (const [k, x0, sx] of [[0, 0, -1], [1, L, 1]]) {
        const xw = shown(k) ? x0 : x0 - sx * 0.05, fs = shown(k) ? f : f + 0.01, bs = shown(k) ? D : D - 0.01;     // (at a neighbour: nothing of it stands into the next lot)
        side([xw, fs], [xw, bs], [sx, 0], (len, zOf) => {
        const wins = shown(k) ? (len > 9 ? [0.28, 0.72] : [0.5]).map((q) => zOf([xw, f + (D - f) * q])) : [];
        const dr = i === 0 && stair && stair.k === k ? { z: zOf([xw, stairDoor]), w: 0.95 } : null;
        frameStorey({ len, y0, h, kind: shown(k) ? kind : 'plain', mk, plaster, wins: dr ? wins.filter((z) => Math.abs(z - dr.z) > 1.3) : wins, door: dr, bare: !shown(k) });
        });
      }
      // the jetty: its soffit and the ends of its joists, out over the face below
      const fb = i ? fz[i - 1] : 0;
      if (f < fb - 0.01) {
        if (LITE) M[mk].box(0.045, L - 0.045, y0 - 0.2, y0, f - 0.05, fb, 'yz');      // (light: the joists one band under it)
        else {
          quad(mk, [[0, y0, f], [L, y0, f], [L, y0, fb], [0, y0, fb]], [[0, f], [L, f], [L, fb], [0, fb]], [0, -1, 0]);
          const k = Math.max(2, Math.round(L / 0.55));
          for (let j = 0; j <= k; j++) { const x = 0.12 + (L - 0.24) * j / k; M[mk].box(x - 0.075, x + 0.075, y0 - 0.2, y0, f - 0.05, fb, 'xXyz'); }
        }
        if (shown(0)) quad(mk, [[0, y0 - 0.2, f - 0.05], [0, y0 - 0.2, fb], [0, y0, fb], [0, y0, f - 0.05]], [[f, 0], [fb, 0], [fb, 0.2], [f, 0.2]], [-1, 0, 0]);
        if (shown(1)) quad(mk, [[L, y0 - 0.2, f - 0.05], [L, y0 - 0.2, fb], [L, y0, fb], [L, y0, f - 0.05]], [[f, 0], [fb, 0], [fb, 0.2], [f, 0.2]], [1, 0, 0]);
      }
    }
    // the roof, from the top storey's front to the back; its dormers, a cross gable, its chimneys
    // Seat the sloping roof clear of the projecting top-storey beams.
    if (e > wallTop) M[mk].box(0, L, wallTop, e, fT, D, 'xXzZ');
    const R = s.roof, Dr = D - fT, gableOv = [shown(0) ? 0.32 : 0, shown(1) ? 0.32 : 0];
    const feats = [];
    let main;
    if (s.kind === 'eaves') {
      kit.at({ z: fT }, () => {
        const t = TAN(R.pitch);
        let hole = null;
        if (R.cross) {
          const c = crossGable({ x: R.cross.x, w: R.cross.w, hc: R.cross.h, e, t, mat: R.mat, mk, plaster, kind, pitch: R.pitch, wins: [R.cross.x] });
          hole = c.hole; feats.push((u, v) => c.top(u, v - fT));
        }
        const endAx = (xw) => (Dr > 9 ? [0.28, 0.72] : [0.5]).map((q) => [xw, Dr * q]);      // (over the end walls' windows)
        main = roof({ Lr: L, Dr, e, pitch: R.pitch, gable: gableOv, hip: R.hip, mat: R.mat, sag: R.sag, walls: [shown(0) ? 'timber' : 'stone', shown(1) ? 'timber' : 'stone'], mk, plaster, kind,
          gaxes: [endAx(0), endAx(L)], hole });
        for (const x of R.dormers) { const d = dormer({ x, w: 1.5, zd: 0.9, h: 1.45, e, t, mat: R.mat, mk, plaster }); feats.push((u, v) => d(u, v - fT)); }
        for (const c of R.chimneys) {
          const cx = Math.min(L - 0.7, Math.max(0.7, c * L)), cz = Dr / 2 + 0.55, top = main.ridge + 1.15;
          M.stone.box(cx - 0.42, cx + 0.42, e, top, cz - 0.32, cz + 0.32, 'xXzZ');
          M.dressing.box(cx - 0.52, cx + 0.52, top, top + 0.16, cz - 0.42, cz + 0.42);
          feats.push((u, v) => (Math.abs(u - cx) < 0.45 && Math.abs(v - fT - cz) < 0.35 ? top + 0.16 : -Infinity));
        }
      });
    } else {
      kit.at({ x: L, z: fT, yaw: -Math.PI / 2 }, () => {
        // the roof's frame: x from the front gable (0) to the back (Dr), z across (0 at the house's x L, L at its x 0)
        // its gables' windows over the axes below (the back's over the back's windows); its eaves tight against a neighbour
        const back = axes.filter((_, j) => j % 2 === 1 || axes.length < 3);
        main = roof({ Lr: Dr, Dr: L, e, pitch: R.pitch, over: [shown(1) ? 0.45 : 0.12, shown(0) ? 0.45 : 0.12], gable: [0.38, 0.32], hip: R.hip, mat: R.mat, sag: R.sag,
          walls: ['timber', 'timber'], mk, plaster, kind, gaxes: [axes.map((x) => [0, L - x]), back.map((x) => [Dr, L - x])] });
        for (const c of R.chimneys) {
          const cx = Math.min(Dr - 0.8, Math.max(0.8, c * Dr)), cz = L / 2 + 0.55, top = main.ridge + 1.15;
          M.stone.box(cx - 0.42, cx + 0.42, e, top, cz - 0.32, cz + 0.32, 'xXzZ');
          M.dressing.box(cx - 0.52, cx + 0.52, top, top + 0.16, cz - 0.42, cz + 0.42);
          feats.push((u, v) => { const a = v - fT, b = L - u; return Math.abs(a - cx) < 0.45 && Math.abs(b - cz) < 0.35 ? top + 0.16 : -Infinity; });
        }
      });
    }
    const roofTop = s.kind === 'eaves' ? (u, v) => main.top(u, v - fT) : (u, v) => main.top(v - fT, L - u);
    if (s.leanAt >= 0) {
      const k = s.leanAt, xw = k === 0 ? 0 : L, w = 2.6, d = Math.min(D - 1.2, 5.5);
      leanTo({ xw, sx: k === 0 ? -1 : 1, z0: D - d - 0.4, d, w, hi: S - 0.35, lo: 2.25, mat: R.mat });
    }
    // where she meets it: under the jetties the street's air, then the house up to its roof (its dormers, chimneys)
    const ov = 0.5;
    solid(-0.4, L + 0.4, fT - ov, D + ov, (u, v, o) => {
      let top = roofTop(u, v);
      for (const f of feats) top = Math.max(top, f(u, v));
      if (top === -Infinity) return;
      const inside = u >= 0 && u <= L;
      if (!inside) { o.push([main.ye - 0.25, top, 'roof']); return; }      // (a gable's overhang: its edge to hold)
      if (v > D) { o.push([main.ye - 0.25, top, 'roof']); return; }
      if (v >= 0) { o.push([SD, top, 'roof']); return; }
      let k = -1;
      for (let i = 0; i < n; i++) if (fz[i] <= v + 1e-6) { k = i; break; }
      o.push([k >= 0 ? ys[k] : main.ye - 0.25, top, 'roof']);
    });
    return { eave: e, ridge: main.ridge, front: fT, axes };
  }

  return { FRAMES, recipe, house, frameStorey, roof, dormer, crossGable };
}
