// district-kit.js
// The districts' own buildings for her town, one at a time (the user, 10 Dec 2026, offered four sets of pieces for the
// town: "อาคารประจำย่าน"; of the guild, the inn, the smithy and a noble's house she chose the adventurers' guild first,
// and that she can walk into it: "เข้าได้"). Built as the town's houses are (docs/world-rules.md, *Houses and the town*:
// Central Europe about 1450–1700, a stone ground floor, timber frames above, every detail one a mason or a carpenter made
// for a reason; calm, no frills), on the town wall's kit (town-wall-kit.js: makers by material, frames, solids, the
// inside's lamp-lit materials) and the castle's (castle-kit.js: faces with openings, timber, roofs).
//
// THE ADVENTURERS' GUILD after the guild halls of the time: the butchers' guild hall at Hildesheim (1529: a tall gable to
// the market, its storeys jettied one over another, 26 m), Michelstadt's town hall (1484: oriels with pointed roofs at
// its corners) and the Diele of a merchant's house (a hall as tall as two storeys inside the street door, a gallery of
// timber along it reached by a stair standing free in it, a high window wall). Outside: a stone ground floor 6.4 m high
// (a round-arched portal, cross windows of dressed stone, quoins, a plinth, a carved stone of arms over the door, the
// guild's sign on an iron arm, lanterns), two storeys of timber framing jettied over it (a ribbon of windows on the
// front with St Andrew's crosses under them), oriels at the two front corners under spires of slate, the great gable
// to the square in three tiers (a loading door and its hoist at the top), a slate roof of 55 degrees, a belfry on its
// ridge, a chimney. Inside, the hall: flagstones, a ceiling of beams on two oak posts, the counter under the gallery at
// the back (shelves of ledgers behind it), the quest board by the door, long tables and benches, a hearth, two
// chandeliers of candles, the stair up to the gallery; windows of roundels (bull's-eye panes in lead).
//
//   const kit = createWallKit(), castle = createCastleKit(kit), district = createDistrictKit(kit, castle);
//   kit.at({ x, y, z, yaw }, () => guild = district.guildHall({ plaster }))
//   guildHall: its own frame: x 0..W along its front (W 16), z 0..D into its lot (D 17), its front at z 0 facing -z, on
//     y 0 (the square). Returns { W, D, floor, ridge, eave, gallery, lamps: [[x, y, z, strength]], spots: { name: [x, y, z] } }
//     in that frame (the world turns lamps and spots into its own metres)
// Everything is what she meets too (kit.solid: her floor map; posts and barrels: kit.collider): she walks in through the
// portal, round the hall, up the stair to the gallery; climbs the walls and the roof outside, into the belfry.
// The other buildings of the district have files of their own and borrow these pieces (the inn: district-inn.js): stick,
// put, at, insideFace, shapeFace, storey, jetty, lantern, flame, arms, barrel, table, chandelier.

import * as THREE from 'three';

const TAN = (deg) => Math.tan(deg * Math.PI / 180);
const V2 = ([a, b]) => new THREE.Vector2(a, b);
const ROT_OUT = new THREE.Matrix4().makeRotationY(-Math.PI / 2);   // a shape's (z, y) onto a face at x = 0, facing -x
const rng = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

// the guild's sizes (its own frame, m)
export const GUILD = {
  W: 16, D: 17, t: 0.8,                      // its front, its depth; the stone walls' thickness
  floor: 0.18, ceil: 6.4,                     // the hall's floor (a step up from the square); its ceiling, the stone's top
  s1: 6.6, s2: 9.6, e: 12.4,                  // the timber storeys' feet; the eaves
  jetty: [0.4, 0.75],                         // how far the first storey stands out (front, sides), and the second (front)
  pitch: 55,
  gallery: { v0: 12.6, top: 3.4, under: 3.12 },
  stair: { u0: 13.8, u1: 15.2, v0: 7.2, v1: 12.6 },
};

export function createDistrictKit(kit, castle) {
  const M = kit.M, { solid, collider } = kit, SD = kit.SOLID_DEEP, DEEP = kit.DEEP;
  const { face, surround, beam, gableRoof, poly, side, archOutline, archTop } = castle;

  // ---- a stick: a beam (of any maker) from a to b, w across (level) and h deep (in the plane that holds it upright)
  const A3 = new THREE.Vector3(), B3 = new THREE.Vector3(), X3 = new THREE.Vector3(), Y3 = new THREE.Vector3(), Z3 = new THREE.Vector3();
  function stick(mk, a, b, w, h = w) {
    A3.set(a[0], a[1], a[2]); B3.set(b[0], b[1], b[2]);
    const L = A3.distanceTo(B3);
    Z3.subVectors(B3, A3).divideScalar(L);
    X3.set(0, 1, 0).cross(Z3);
    if (X3.lengthSq() < 1e-6) X3.set(1, 0, 0); else X3.normalize();
    Y3.crossVectors(Z3, X3);
    const m = new THREE.Matrix4().makeBasis(X3, Y3, Z3).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    M[mk].take(new THREE.BoxGeometry(w, h, L), m);
  }
  // a geometry put where a matrix says (in the frame it is made in)
  const put = (mk, g, m) => M[mk].take(g, m);
  const at = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);

  // ---- the inside of a run's wall (its face at x = t, facing +x), with the outside's openings
  function insideFace({ L, y0, y1, t, mk, holes = [] }) {
    const shape = new THREE.Shape([[0, y0], [L, y0], [L, y1], [0, y1]].map(V2));
    for (const h of holes) shape.holes.push(new THREE.Path(archOutline(h.w, h.y0, h.spring, h.kind || 'flat').map(([a, b]) => V2([a + h.z, b]))));
    M[mk].take(new THREE.ShapeGeometry(shape), ROT_OUT.clone().setPosition(t, 0, 0), true);
  }

  // ---- a face of any outline (a gable's tier) in a run's frame (at x = 0 facing -x): its openings, their reveals and
  // glass; a door's opening gets no glass (its door is drawn by who asked for it)
  function shapeFace({ outline, holes = [], out, reveal = 'timber' }) {
    const shape = new THREE.Shape(outline.map(V2));
    const lines = holes.map((h) => archOutline(h.w, h.y0, h.spring, h.kind || 'flat').map(([a, b]) => [a + h.z, b]));
    for (const o of lines) shape.holes.push(new THREE.Path(o.map(V2)));
    M[out].take(new THREE.ShapeGeometry(shape), ROT_OUT);
    holes.forEach((h, i) => {
      const o = lines[i], d = h.depth || 0.14, rv = M[h.reveal || reveal];
      for (let k = 0; k < o.length; k++) {
        const [za, ya] = o[k], [zb, yb] = o[(k + 1) % o.length];
        const A0 = [0, ya, za], B0 = [0, yb, zb], A1 = [d, ya, za], B1 = [d, yb, zb];
        const uv = Math.abs(yb - ya) > Math.abs(zb - za) ? (p) => [p[0], p[1]] : (p) => [p[0], p[2]];
        rv.tri(A0, B0, A1, uv(A0), uv(B0), uv(A1)); rv.tri(B0, B1, A1, uv(B0), uv(B1), uv(A1));
      }
      if (h.glass !== false) M.glass.take(new THREE.ShapeGeometry(new THREE.Shape(o.map(V2))), ROT_OUT.clone().setPosition(d, 0, 0));
    });
  }

  // ---- a storey of half-timbering (a run's frame): sill and head, posts about 1.4 m apart, its windows (windows:
  // 'ribbon' in every panel but the ends, 'alternate' in every other), a breast rail and a lintel rail at each window, a
  // St Andrew's cross under each (crosses), storey-high braces in the end panels; returns its posts' z
  function storey({ L, y0, h, plaster, windows = 'alternate', crosses = false }) {
    const n = Math.max(2, Math.round(L / 1.4)), step = L / n, wy0 = y0 + 1.0, wy1 = y0 + h - 0.45;
    const isWin = (i) => i > 0 && i < n - 1 && (windows === 'ribbon' || (windows === 'alternate' && i % 2 === 1));
    const holes = [];
    for (let i = 0; i < n; i++) if (isWin(i)) holes.push({ z: (i + 0.5) * step, w: Math.min(0.88, step - 0.4), y0: wy0, spring: wy1, kind: 'flat', depth: 0.14 });
    face({ L, y0, y1: y0 + h, out: plaster, holes, reveal: 'timber' });
    beam(0, y0 + 0.13, L, y0 + 0.13, 0.26); beam(0, y0 + h - 0.13, L, y0 + h - 0.13, 0.26);
    const posts = [];
    for (let i = 0; i <= n; i++) {
      const z = Math.min(L - 0.15, Math.max(0.15, i * step));
      beam(z, y0 + 0.26, z, y0 + h - 0.26, i === 0 || i === n ? 0.3 : 0.2);
      posts.push(i * step);
    }
    for (let i = 0; i < n; i++) {
      const za = i * step + 0.1, zb = (i + 1) * step - 0.1;
      if (isWin(i)) {
        beam(za, wy0 - 0.08, zb, wy0 - 0.08, 0.16);
        beam(za, wy1 + 0.08, zb, wy1 + 0.08, 0.14);
        if (crosses) { beam(za + 0.04, y0 + 0.3, zb - 0.04, wy0 - 0.2, 0.12); beam(zb - 0.04, y0 + 0.3, za + 0.04, wy0 - 0.2, 0.12); }
      } else if (i === 0 || i === n - 1) {
        const [p, q] = i === 0 ? [za, zb] : [zb, za];
        beam(p, y0 + 0.3, q, y0 + h * 0.55, 0.18); beam(p, y0 + h - 0.3, q, y0 + h * 0.55 + 0.25, 0.18);
      } else beam(za, y0 + h * 0.5, zb, y0 + h * 0.5, 0.15);
    }
    return posts;
  }

  // ---- a jetty: where a storey stands out over the one below (a run's frame, the lower face at x = 0): the joists'
  // heads out to `out`, a board filling between them, the soffit under them, a bracket (a Knagge) under each post above
  function jetty({ z0, z1, y, out, posts = [], drop = 0.6 }) {
    for (let z = z0 + 0.35; z < z1 - 0.2; z += 0.7) M.timber.box(-out - 0.03, 0, y - 0.02, y + 0.2, z - 0.1, z + 0.1, 'xyzZ');
    M.wood.box(-out - 0.01, -out + 0.02, y, y + 0.2, z0, z1, 'x');
    M.wood.box(-out, 0, y, y + 0.02, z0, z1, 'y');                         // (2 cm over the joists' undersides: not in one plane)
    for (const z of posts) {
      if (z < z0 + 0.25 || z > z1 - 0.25) continue;
      const lo = y - drop, a = [0, lo, z - 0.09], b = [0, y - 0.02, z - 0.09], c = [-out + 0.04, y - 0.02, z - 0.09];
      const a2 = [0, lo, z + 0.09], b2 = [0, y - 0.02, z + 0.09], c2 = [-out + 0.04, y - 0.02, z + 0.09];
      poly('timber', [a, b, c], [0, 0, -1]); poly('timber', [a2, b2, c2], [0, 0, 1]);
      poly('timber', [a, c, c2, a2], [-drop, -out, 0]);
    }
  }

  // ---- the guild's arms: a shield, two swords crossed over it (matrix m: the arms' own frame, x to the right, y up,
  // z out of its face, its middle at 0); s: its height; shieldMk, swordMk: their makers; both: the swords on its back too
  function arms(m, s, shieldMk, swordMk, both = false, gripMk = null) {
    const w = s * 0.82, h = s, sh = new THREE.Shape();
    sh.moveTo(-w / 2, h / 2); sh.lineTo(w / 2, h / 2); sh.lineTo(w / 2, h * 0.02);
    sh.quadraticCurveTo(w / 2, -h * 0.32, 0, -h / 2); sh.quadraticCurveTo(-w / 2, -h * 0.32, -w / 2, h * 0.02); sh.lineTo(-w / 2, h / 2);
    const th = s * 0.06;
    put(shieldMk, new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -th), m);
    for (const face of both ? [1, -1] : [1]) for (const sd of [-1, 1]) {
      const r = new THREE.Matrix4().makeRotationZ(sd * 0.68), z0 = face > 0 ? 0.004 : -th - 0.004, dz = face * s * 0.016;
      const bit = (mk, g) => put(mk, g.translate(0, 0, z0 + face * dz / 2), m.clone().multiply(r));
      bit(swordMk, new THREE.BoxGeometry(s * 0.07, s * 0.86, Math.abs(dz)).translate(0, s * 0.05, 0));        // the blade
      bit(swordMk, new THREE.BoxGeometry(s * 0.32, s * 0.06, Math.abs(dz) * 1.6).translate(0, -s * 0.38, 0));  // the guard
      bit(gripMk || swordMk, new THREE.BoxGeometry(s * 0.05, s * 0.17, Math.abs(dz) * 1.4).translate(0, -s * 0.5, 0));   // the grip
      bit(swordMk, new THREE.BoxGeometry(s * 0.09, s * 0.07, Math.abs(dz) * 1.8).translate(0, -s * 0.61, 0));  // the pommel
    }
  }

  // ---- a lantern: an iron frame round panes that glow, its little roof; standing at (x, y, z) (its foot)
  function lantern(x, y, z, s = 1) {
    const a = 0.1 * s, h = 0.28 * s;
    M.glow.box(x - a + 0.01, x + a - 0.01, y + 0.03, y + h - 0.03, z - a + 0.01, z + a - 0.01);
    M.iron.box(x - a - 0.015, x + a + 0.015, y, y + 0.035, z - a - 0.015, z + a + 0.015);
    M.iron.box(x - a - 0.015, x + a + 0.015, y + h - 0.03, y + h, z - a - 0.015, z + a + 0.015);
    for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) M.iron.box(x + dx * a - 0.014, x + dx * a + 0.014, y, y + h, z + dz * a - 0.014, z + dz * a + 0.014, 'xXzZ');
    const top = [x, y + h + 0.13 * s, z], c = (dx, dz) => [x + dx * (a + 0.03), y + h, z + dz * (a + 0.03)];
    poly('iron', [c(-1, -1), c(1, -1), top], [0, 0.5, -1]); poly('iron', [c(1, -1), c(1, 1), top], [1, 0.5, 0]);
    poly('iron', [c(1, 1), c(-1, 1), top], [0, 0.5, 1]); poly('iron', [c(-1, 1), c(-1, -1), top], [-1, 0.5, 0]);
    M.iron.box(x - 0.012, x + 0.012, y + h + 0.1 * s, y + h + 0.2 * s, z - 0.012, z + 0.012);
  }

  // ---- a flame (a candle's, the hearth's): a teardrop standing on (x, y, z), h tall
  const FLAME = (() => {
    const pts = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector2(Math.max(0.0001, Math.sin(Math.PI * Math.pow(t, 0.75)) * (1 - t * 0.35) * 0.32), t)); }
    return new THREE.LatheGeometry(pts, 7);
  })();
  const flame = (x, y, z, h) => put('flame', FLAME.clone().scale(h, h, h), at(x, y, z));

  // ---- a barrel standing on (x, y, z): its staves bulging, two iron hoops
  const BARREL = (() => {
    const pts = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector2(0.27 + 0.05 * Math.sin(Math.PI * t), t * 0.86)); }
    return new THREE.LatheGeometry(pts, 14);
  })();
  function barrel(x, y, z, mk = 'hallWood') {
    put(mk, BARREL.clone(), at(x, y, z));
    M[mk].ring(x, z, 0, 0.27, y + 0.86, true);
    for (const hy of [0.14, 0.72]) put('iron', new THREE.CylinderGeometry(0.31, 0.31, 0.05, 14, 1, true), at(x, y + hy, z));
    collider(x, z, 0.33, y - 0.1, y + 0.9);
  }

  // ---- an oriel at a corner (Michelstadt's): eight faces about (cx, cz), `a` from its middle to a face, corbelled out
  // of the stone corner (bx, bz) from `low`, timber-framed from y0 to y1 (a window in each face on each storey, `mid`
  // between them), a spire of slates `spire` high over an eave, an iron finial
  function oriel({ cx, cz, a, bx, bz, low, y0, mid, y1, spire, plaster }) {
    const R = (ap) => ap / Math.cos(Math.PI / 8), th = (k) => k * Math.PI / 4;
    const pt = (k, ap, x = cx, z = cz, y = 0) => [x + Math.cos(th(k) + Math.PI / 8) * R(ap), y, z + Math.sin(th(k) + Math.PI / 8) * R(ap)];
    // (vertex k between face k and face k + 1; face k faces th(k) + PI / 8 ... corrected below: face k between vertex k - 1 and k)
    const V = (k, ap, y, x = cx, z = cz) => { const p = pt(k, ap, x, z); return [p[0], y, p[2]]; };
    const nrm = (k) => [Math.cos(th(k) + Math.PI / 4), Math.sin(th(k) + Math.PI / 4)];      // face k: from vertex k to k + 1
    for (let k = 0; k < 8; k++) {
      const k1 = (k + 1) % 8, [nx, nz] = nrm(k);
      // the corbel: dressed stone from the small ring at the corner up to the oriel's foot
      poly('dressing', [V(k, 0.16, low, bx, bz), V(k1, 0.16, low, bx, bz), V(k1, a, y0), V(k, a, y0)], [nx, -0.9, nz]);
      // the faces, timber-framed
      const A = V(k, a, 0), B = V(k1, a, 0);
      side([A[0], A[2]], [B[0], B[2]], [nx, nz], (L) => {
        const w = Math.min(0.5, L - 0.34), win = (b) => ({ z: L / 2, w, y0: b + 0.85, spring: b + 2.15, kind: 'flat', depth: 0.12 });
        face({ L, y0, y1, out: plaster, holes: [win(y0), win(mid)], reveal: 'timber' });
        for (const y of [y0 + 0.12, mid, y1 - 0.12]) beam(0, y, L, y, 0.22);
        beam(0.07, y0 + 0.22, 0.07, y1 - 0.22, 0.14); beam(L - 0.07, y0 + 0.22, L - 0.07, y1 - 0.22, 0.14);
        for (const b of [y0, mid]) { beam(0.14, b + 0.77, L - 0.14, b + 0.77, 0.12); beam(0.14, b + 2.23, L - 0.14, b + 2.23, 0.11); }
      });
    }
    M.dressing.ring(bx, bz, 0, R(0.16), low, false);
    // the eave and its spire: slates from an overhang to a point; an iron finial
    const ao = a + 0.24, apex = [cx, y1 + spire, cz];
    for (let k = 0; k < 8; k++) {
      const k1 = (k + 1) % 8, [nx, nz] = nrm(k);
      poly('slate', [V(k, ao, y1 - 0.12), V(k1, ao, y1 - 0.12), apex], [nx * spire, ao, nz * spire]);
      poly('wood', [V(k, a, y1), V(k1, a, y1), V(k1, ao, y1 - 0.12), V(k, ao, y1 - 0.12)], [0, -1, 0]);
    }
    put('iron', new THREE.CylinderGeometry(0.03, 0.05, 1.3, 6), at(cx, y1 + spire + 0.45, cz));
    put('iron', new THREE.SphereGeometry(0.09, 10, 7), at(cx, y1 + spire + 0.32, cz));
    solid(cx - ao - 0.1, cx + ao + 0.1, cz - ao - 0.1, cz + ao + 0.1, (u, v, o) => {
      const d = Math.hypot(u - cx, v - cz);
      if (d > ao) return;
      const topY = y1 - 0.12 + (spire + 0.12) * Math.max(0, 1 - d / ao);
      o.push([d < a ? y0 - (y0 - low) * Math.max(0, 1 - d / a) : y1 - 0.2, topY, 'roof']);
    });
  }

  // ---- a belfry on the ridge (a Dachreiter): an eight-sided base hung with slates, an open belfry of posts and rails
  // round a floor she can stand on, the bell, an eight-sided spire, a finial with its vane
  function belfry({ x, z, ridge, a = 1.15, spire = 5.6 }) {
    const R = (ap) => ap / Math.cos(Math.PI / 8), pts = (ap) => Array.from({ length: 8 }, (_, k) => [x + Math.cos((k + 0.5) * Math.PI / 4) * R(ap), z + Math.sin((k + 0.5) * Math.PI / 4) * R(ap)]);
    const f = ridge + 1.35, h = ridge + 3.55;                                   // its floor; the head of its posts
    M.slate.prism(pts(a), ridge - 2.4, f - 0.18, false);
    M.wood.prism(pts(a + 0.06), f - 0.2, f, false);
    poly('wood', pts(a).map(([px, pz]) => [px, f, pz]), [0, 1, 0]);
    const P = pts(a - 0.08);
    for (let k = 0; k < 8; k++) {
      const [px, pz] = P[k], [qx, qz] = P[(k + 1) % 8];
      M.timber.box(px - 0.08, px + 0.08, f, h, pz - 0.08, pz + 0.08, 'xXzZ');
      stick('timber', [px, f + 0.95, pz], [qx, f + 0.95, qz], 0.1, 0.12);
      stick('timber', [px, f + 0.12, pz], [qx, f + 0.12, qz], 0.1, 0.1);
      stick('timber', [px, h - 0.08, pz], [qx, h - 0.08, qz], 0.14, 0.16);
      for (let s = 1; s < 4; s++) { const t = s / 4; stick('timber', [px + (qx - px) * t, f + 0.17, pz + (qz - pz) * t], [px + (qx - px) * t, f + 0.9, pz + (qz - pz) * t], 0.05, 0.05); }
      collider(px, pz, 0.12, f, h);
    }
    // the bell, hung from a yoke
    stick('timber', [x - R(a) + 0.15, h - 0.35, z], [x + R(a) - 0.15, h - 0.35, z], 0.16, 0.18);
    const bell = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; bell.push(new THREE.Vector2(0.4 * (0.28 + 0.72 * Math.pow(t, 1.6)) + (t > 0.85 ? (t - 0.85) * 0.5 : 0), 0.82 * (1 - t))); }
    put('iron', new THREE.LatheGeometry(bell, 16), at(x, h - 1.3, z));
    put('iron', new THREE.CylinderGeometry(0.06, 0.06, 0.2, 6), at(x, h - 0.38, z));
    // its spire and finial, the vane
    const ao = a + 0.26, apex = [x, h + spire, z], E = pts(ao);
    for (let k = 0; k < 8; k++) {
      const [ax, az] = E[k], [bx2, bz2] = E[(k + 1) % 8], am = (k + 1) * Math.PI / 4;
      poly('slate', [[ax, h - 0.1, az], [bx2, h - 0.1, bz2], apex], [Math.cos(am) * spire, ao, Math.sin(am) * spire]);
      const [ix, iz] = pts(a)[k], [jx, jz] = pts(a)[(k + 1) % 8];
      poly('wood', [[ix, h, iz], [jx, h, jz], [bx2, h - 0.1, bz2], [ax, h - 0.1, az]], [0, -1, 0]);
    }
    put('iron', new THREE.CylinderGeometry(0.035, 0.06, 1.9, 6), at(x, h + spire + 0.7, z));
    put('iron', new THREE.SphereGeometry(0.11, 10, 7), at(x, h + spire + 0.35, z));
    M.iron.box(x + 0.03, x + 0.62, h + spire + 1.1, h + spire + 1.42, z - 0.012, z + 0.012);
    solid(x - ao - 0.1, x + ao + 0.1, z - ao - 0.1, z + ao + 0.1, (u, v, o) => {
      let d = 0;
      for (let k = 0; k < 8; k++) { const am = (k + 1) * Math.PI / 4; d = Math.max(d, (u - x) * Math.cos(am) + (v - z) * Math.sin(am)); }
      if (d > ao) return;
      if (d < a) o.push([ridge - 2.4, f, 'roof']);
      if (d > a - 0.3 && d < a) o.push([f, f + 1.05, 'wood']);
      o.push([h - 0.12, h + spire * Math.max(0, 1 - d / ao), 'roof']);
    });
    return { floor: f, head: h };
  }

  // ---- inside: a trestle table and its two benches (along z), standing on y
  function table(x, z0, z1, y, r) {
    M.hallWood.box(x - 0.45, x + 0.45, y + 0.72, y + 0.78, z0, z1);
    for (const zt of [z0 + 0.38, z1 - 0.38]) {
      M.hallWood.box(x - 0.34, x + 0.34, y + 0.06, y + 0.72, zt - 0.03, zt + 0.03, 'xXzZ');
      M.hallWood.box(x - 0.4, x + 0.4, y, y + 0.07, zt - 0.06, zt + 0.06, 'xXzZY');
    }
    M.hallWood.box(x - 0.04, x + 0.04, y + 0.42, y + 0.52, z0 + 0.38, z1 - 0.38, 'xXyY');
    for (const sd of [-1, 1]) {
      const xb = x + sd * 0.74;
      M.hallWood.box(xb - 0.16, xb + 0.16, y + 0.42, y + 0.47, z0 + 0.08, z1 - 0.08);
      for (const ze of [z0 + 0.3, z1 - 0.3]) M.hallWood.box(xb - 0.13, xb + 0.13, y, y + 0.42, ze - 0.025, ze + 0.025, 'xXzZ');
      solid(xb - 0.2, xb + 0.2, z0 + 0.08, z1 - 0.08, (u, v, o) => o.push([SD, y + 0.47, 'wood']));
    }
    solid(x - 0.45, x + 0.45, z0, z1, (u, v, o) => o.push([SD, y + 0.78, 'wood']));
    // what is on it: a few tankards of pewter, a trencher
    for (let i = 0; i < 3; i++) {
      const tz = z0 + 0.5 + r() * (z1 - z0 - 1.0), tx = x + (r() < 0.5 ? -1 : 1) * (0.18 + r() * 0.15);
      put('steel', new THREE.CylinderGeometry(0.045, 0.05, 0.14, 10), at(tx, y + 0.85, tz));
    }
    M.hallWood.box(x - 0.13, x + 0.13, y + 0.78, y + 0.8, (z0 + z1) / 2 - 0.18, (z0 + z1) / 2 + 0.18, 'xXzZY');
  }

  // ---- inside: a chandelier of candles (an iron ring hung on three chains) at (x, y, z), its hook at `hook`
  function chandelier(x, y, z, hook, r = 0.62) {
    put('iron', new THREE.TorusGeometry(r, 0.035, 6, 28).rotateX(Math.PI / 2), at(x, y, z));
    for (let k = 0; k < 4; k++) { const t = k * Math.PI / 2; stick('iron', [x, y, z], [x + Math.cos(t) * r, y, z + Math.sin(t) * r], 0.025); }
    for (let k = 0; k < 3; k++) { const t = k * 2 * Math.PI / 3 + 0.3; stick('iron', [x + Math.cos(t) * r, y, z + Math.sin(t) * r], [x, hook, z], 0.018); }
    for (let k = 0; k < 8; k++) {
      const t = (k + 0.5) * Math.PI / 4, cx = x + Math.cos(t) * r, cz = z + Math.sin(t) * r;
      put('iron', new THREE.CylinderGeometry(0.05, 0.035, 0.04, 8), at(cx, y + 0.04, cz));
      put('parchment', new THREE.CylinderGeometry(0.026, 0.028, 0.17, 7), at(cx, y + 0.145, cz));
      flame(cx, y + 0.235, cz, 0.065);
    }
  }

  // ---- THE ADVENTURERS' GUILD (its own frame: see the header)
  function guildHall({ plaster = 'plaster', seed = 5 } = {}) {
    const G = GUILD, { W, D, t } = G, F0 = G.floor, CEIL = G.ceil, e = G.e, t55 = TAN(G.pitch);
    const span = W / 2 + G.jetty[0], ridge = e + span * t55, r = rng(seed);
    const roofTop = (u) => e + (span - Math.abs(u - W / 2)) * t55;
    const lamps = [], spots = {};
    const S = G.stair, GA = G.gallery, rise = (GA.top - F0) / 18, going = (S.v1 - S.v0) / 18;
    const treadAt = (v) => F0 + Math.min(18, Math.max(0, Math.floor((v - S.v0) / going) + 1)) * rise;

    // ======== the stone ground floor: its four faces, outside (coursed stone) and in (whitewashed)
    const portal = { w: 3.2, y0: 0, spring: 3.2, kind: 'round', glass: false, sill: false, depth: t, reveal: 'dressing' };
    const cross = (z, w, y0, y1) => ({ z, w, y0, spring: y1, kind: 'flat', mullion: true, inner: 'roundels', depth: t, reveal: 'dressing', transom: true });
    const win = (z, w, y0, y1) => ({ z, w, y0, spring: y1, kind: 'flat', inner: 'roundels', depth: t, reveal: 'dressing' });
    const faces = [
      // [A, B, n, holes as a function of zOf]
      [[0, 0], [W, 0], [0, -1], (zOf) => [{ ...portal, z: zOf([W / 2, 0]) }, cross(zOf([3.2, 0]), 1.5, 1.6, 4.0), cross(zOf([W - 3.2, 0]), 1.5, 1.6, 4.0),
        cross(zOf([3.2, 0]), 1.3, 4.7, 5.9), cross(zOf([W - 3.2, 0]), 1.3, 4.7, 5.9)]],
      [[0, D], [W, D], [0, 1], (zOf) => [{ w: 1.3, y0: 0, spring: 2.1, kind: 'round', glass: false, sill: false, depth: t, reveal: 'dressing', z: zOf([W / 2, D]), door: true },
        win(zOf([2.6, D]), 1.1, 1.3, 2.6), win(zOf([W - 2.6, D]), 1.1, 1.3, 2.6),
        ...[3.0, 6.2, 9.8, 13.0].map((u) => win(zOf([u, D]), 1.1, 3.95, 5.75))]],
      [[0, 0], [0, D], [-1, 0], (zOf) => [cross(zOf([0, 3.8]), 1.3, 1.5, 3.6), cross(zOf([0, 13.4]), 1.3, 1.5, 3.0),
        cross(zOf([0, 3.8]), 1.2, 4.7, 5.9), win(zOf([0, 14.6]), 1.1, 3.95, 5.75)]],
      [[W, 0], [W, D], [1, 0], (zOf) => [cross(zOf([W, 6.3]), 1.1, 1.5, 3.4), cross(zOf([W, 3.7]), 1.2, 4.7, 5.9),
        cross(zOf([W, 9.9]), 1.2, 4.7, 5.9), win(zOf([W, 14.6]), 1.1, 3.95, 5.75)]],
    ];
    const plinthGaps = [];
    faces.forEach(([A, B, n, holesOf], f) => side(A, B, n, (L, zOf) => {
      const holes = holesOf(zOf);
      face({ L, y0: DEEP, y1: CEIL, out: 'stone', holes, reveal: 'dressing' });
      insideFace({ L, y0: F0 - 0.3, y1: CEIL, t, mk: 'hallPlaster', holes });
      // oak panelling along the hall's walls to the height of a chair-back (board and batten, a rail on top, a skirting),
      // not across a door, nor behind the hearth
      {
        const skip = holes.filter((h) => h.y0 < F0 + 1.25).map((h) => [h.z - h.w / 2 - 0.35, h.z + h.w / 2 + 0.35]);
        if (f === 2) skip.push([7.3, 10.7]);
        skip.sort((a, b) => a[0] - b[0]);
        let z = t;
        for (const [a, b] of [...skip, [L - t, L - t]]) {
          const z1 = Math.min(a, L - t);
          if (z1 - z > 0.3) {
            M.hallWood.box(t, t + 0.03, F0, F0 + 1.15, z, z1, 'X');
            M.hallTimber.box(t, t + 0.065, F0 + 1.12, F0 + 1.21, z, z1, 'XyY');
            M.hallTimber.box(t, t + 0.05, F0, F0 + 0.11, z, z1, 'XY');
            for (let q = z + 0.3; q < z1 - 0.15; q += 0.55) M.hallTimber.box(t, t + 0.045, F0 + 0.11, F0 + 1.12, q - 0.03, q + 0.03, 'XzZ');
          }
          z = Math.max(z, b);
        }
      }
      for (const h of holes) {
        if (h.kind === 'round') surround(h, h.door ? 0.3 : 0.46, h.door ? 0.08 : 0.12);
        else surround(h, 0.2, 0.06);
        if (h.transom) M.dressing.box(0.18, 0.49, h.y0 + (h.spring - h.y0) * 0.62 - 0.08, h.y0 + (h.spring - h.y0) * 0.62 + 0.08, h.z - h.w / 2, h.z + h.w / 2, 'xXyY');
        if (h.door) {                                                       // the back door, shut: boards outside and in, iron straps
          const top = h.spring + h.w / 2, pane = new THREE.ShapeGeometry(new THREE.Shape(archOutline(h.w, 0, h.spring, 'round').map(([a, b]) => V2([a + h.z, b]))));
          M.wood.take(pane.clone(), ROT_OUT.clone().setPosition(0.36, 0, 0));
          M.hallWood.take(pane, ROT_OUT.clone().setPosition(0.44, 0, 0), true);
          for (const y of [0.45, 1.6]) M.iron.box(0.33, 0.36, y, y + 0.07, h.z - h.w / 2 + 0.05, h.z + h.w / 2 - 0.25, 'xyYzZ');
          M.dressing.box(0, t, -0.2, F0, h.z - h.w / 2, h.z + h.w / 2, 'Y');
          void top;
        }
      }
      // the plinth (a course of dressed stone along its foot, not across the portal or the back door)
      const gaps = holes.filter((h) => h.y0 === 0).map((h) => [h.z - h.w / 2 - (h.door ? 0.3 : 1.0), h.z + h.w / 2 + (h.door ? 0.3 : 1.0)]).sort((a, b) => a[0] - b[0]);
      let z = 0;
      for (const [a, b] of [...gaps, [L, L]]) { if (a > z + 0.05) M.dressing.box(-0.07, 0, -0.1, 0.5, z, a, 'xY'); z = Math.max(z, b); }
      plinthGaps.push(gaps);
      if (f === 1) M.wood.box(-0.03, 0, CEIL, G.s1, -G.jetty[0], L + G.jetty[0], 'xyY');   // the back: no jetty, a board where the timber begins
    }));
    // quoins at the four corners: long and short stones by turns, proud of both faces
    for (const [cx, cz, sx, sz] of [[0, 0, 1, 1], [W, 0, -1, 1], [0, D, 1, -1], [W, D, -1, -1]]) {
      for (let i = 0, y = 0.5; y + 0.46 < CEIL - 0.04; i++, y += 0.5) {       // (all under the stone's top)
        const la = i % 2 ? 0.45 : 0.85, lb = i % 2 ? 0.85 : 0.45;
        const x0 = Math.min(cx - sx * 0.03, cx + sx * la), x1 = Math.max(cx - sx * 0.03, cx + sx * la);
        const z0 = Math.min(cz - sz * 0.03, cz + sz * lb), z1 = Math.max(cz - sz * 0.03, cz + sz * lb);
        M.dressing.box(x0, x1, y, y + 0.46, z0, z1, (sx > 0 ? 'x' : 'X') + (sz > 0 ? 'z' : 'Z') + 'yY' + (sx > 0 ? 'X' : 'x') + (sz > 0 ? 'Z' : 'z'));
      }
    }
    // the threshold and the step before the portal; benches of stone along the front either side
    M.dressing.box(W / 2 - 1.6, W / 2 + 1.6, -0.2, F0, 0, t, 'Y');
    M.dressing.box(W / 2 - 2.4, W / 2 + 2.4, -0.2, F0, -1.15, 0, 'Yzx X'.replace(' ', ''));
    for (const [u0, u1] of [[0.9, 2.6], [W - 2.6, W - 0.9]]) {
      M.dressing.box(u0, u1, 0.38, 0.46, -0.5, 0, 'xXzY');
      M.stone.box(u0 + 0.1, u1 - 0.1, -0.1, 0.38, -0.42, 0, 'xXz');
      solid(u0, u1, -0.5, 0, (u, v, o) => o.push([SD, 0.46, 'stone']));
    }
    solid(W / 2 - 2.4, W / 2 + 2.4, -1.15, 0, (u, v, o) => o.push([SD, F0, 'stone']));
    // the stone of arms over the portal; the guild's sign on its iron arm; lanterns either side of the portal
    side([0, 0], [W, 0], [0, -1], (L, zOf) => {
      const zc = zOf([W / 2, 0]);
      M.dressing.box(-0.08, 0, 5.05, 6.2, zc - 0.72, zc + 0.72);
      arms(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)).setPosition(-0.08, 5.62, zc), 0.92, 'dressing', 'dressing');
      // the sign: an arm of iron out over the square, a brace under it, the board hung across it (seen walking along)
      const zs = zOf([5.0, 0]);
      stick('iron', [0, 4.8, zs], [-1.75, 4.8, zs], 0.05, 0.06);
      stick('iron', [0, 3.95, zs], [-1.15, 4.78, zs], 0.04);
      for (const xc of [-0.62, -1.5]) stick('iron', [xc, 4.78, zs], [xc, 4.52, zs], 0.018);
      M.iron.box(-1.75, -1.67, 4.7, 4.9, zs - 0.03, zs + 0.03);
      arms(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1)).setPosition(-1.06, 3.98, zs + 0.03), 1.1, 'shutterRed', 'steel', true, 'wood');
      for (const dz of [-2.35, 2.35]) {
        const z = zc + dz;
        stick('iron', [0, 3.72, z], [-0.38, 3.72, z], 0.035);
        stick('iron', [-0.38, 3.74, z], [-0.38, 3.55, z], 0.02);
        lantern(-0.38, 3.12, z);
      }
      spots.sign = [-1.06, 3.98, zs];
    });

    // ======== the jetties, the two timber storeys, the oriels
    const [j1, j2] = G.jetty;
    let p1f = [], p2f = [];
    side([-j1, -j1], [W + j1, -j1], [0, -1], (L) => { p1f = storey({ L, y0: G.s1, h: 2.8, plaster, windows: 'ribbon', crosses: true }); });
    side([-j1, -j2], [W + j1, -j2], [0, -1], (L) => { p2f = storey({ L, y0: G.s2, h: e - G.s2, plaster, windows: 'ribbon', crosses: true }); });
    const sides = [];
    for (const [A, B, n] of [[[-j1, -j1], [-j1, D], [-1, 0]], [[W + j1, -j1], [W + j1, D], [1, 0]]]) {
      side(A, B, n, (L) => { sides.push(storey({ L, y0: G.s1, h: G.s2 - G.s1, plaster, windows: 'alternate' })); });
    }
    for (const [A, B, n] of [[[-j1, -j2], [-j1, D], [-1, 0]], [[W + j1, -j2], [W + j1, D], [1, 0]]]) side(A, B, n, (L) => storey({ L, y0: G.s2, h: e - G.s2, plaster, windows: 'alternate' }));
    side([-j1, D], [W + j1, D], [0, 1], (L) => storey({ L, y0: G.s1, h: G.s2 - G.s1, plaster, windows: 'alternate' }));
    side([-j1, D], [W + j1, D], [0, 1], (L) => storey({ L, y0: G.s2, h: e - G.s2, plaster, windows: 'alternate' }));
    // the jetties under them: the front twice (the stone's top, then the first storey's), the sides once
    side([0, 0], [W, 0], [0, -1], () => jetty({ z0: -j1, z1: W + j1, y: CEIL, out: j1, posts: p1f.map((z) => z - j1) }));
    side([-j1, -j1], [W + j1, -j1], [0, -1], () => jetty({ z0: 0, z1: W + 2 * j1, y: G.s2 - 0.2, out: j2 - j1, posts: p2f, drop: 0.45 }));
    side([0, 0], [0, D], [-1, 0], () => jetty({ z0: 0, z1: D, y: CEIL, out: j1, posts: sides[0].map((z) => z - j1) }));
    side([W, 0], [W, D], [1, 0], () => jetty({ z0: 0, z1: D, y: CEIL, out: j1, posts: sides[1] }));
    for (const x0 of [-j1, W]) M.wood.box(x0, x0 + j1, CEIL - 0.02, G.s1, D, D + 0.02, 'Z');      // (the side jetties' ends, at the back)
    // the oriels at the front corners, corbelled out of the quoins
    for (const [cx, bx] of [[-0.32, -0.1], [W + 0.32, W + 0.1]]) oriel({ cx, cz: -0.66, a: 1.05, bx, bz: -0.1, low: 4.85, y0: G.s1, mid: G.s2, y1: e + 0.9, spire: 6.3, plaster });

    // ======== the roof: slates at 55 degrees, its ridge from the great gable to the back gable
    kit.at({ x: W + j1, z: -j2, yaw: -Math.PI / 2 }, () => gableRoof({ L: D + j2, D: W + 2 * j1, e, pitch: G.pitch, over: 0.55, gable: 0.45, ends: [false, false], endKind: plaster, roofMat: 'slate' }));
    // the gables, in three tiers and a point (a run's frame, its middle at L / 2): timber-framed, windows; the great one
    // to the square has the loading door in its third tier and the hoist over it, the back one only windows
    const hw = (y) => (ridge - y) / t55;
    const gable = (L, tiers, hoist) => {
      const zc = L / 2;
      tiers.forEach(([ya, yb, wins, door], i) => {
        const A = hw(ya), B = Math.max(0, hw(yb)), small = i === 2;
        const outline = B > 0.01 ? [[zc - A, ya], [zc + A, ya], [zc + B, yb], [zc - B, yb]] : [[zc - A, ya], [zc + A, ya], [zc, yb]];
        const tall = Math.min(1.5, yb - ya - 1.2);
        const holes = wins.map((dz) => ({ z: zc + dz, w: small ? 0.62 : 0.8, y0: ya + 0.72, spring: ya + 0.72 + (small ? 1.0 : tall), kind: 'flat', depth: 0.14 }));
        if (door) holes.push({ z: zc, w: 1.2, y0: ya + 0.22, spring: ya + 2.05, kind: 'flat', depth: 0.16, glass: false });
        shapeFace({ outline, holes, out: plaster });
        beam(zc - A + 0.2, ya + 0.13, zc + A - 0.2, ya + 0.13, 0.26);
        if (B > 0.01) beam(zc - B, yb - 0.11, zc + B, yb - 0.11, 0.2);
        const off = 0.16;
        beam(zc - A + off, ya + 0.1, zc - B + off * (B > 0.01 ? 1 : 0.3), yb - (B > 0.01 ? 0 : 0.35), 0.24);
        beam(zc + A - off, ya + 0.1, zc + B - off * (B > 0.01 ? 1 : 0.3), yb - (B > 0.01 ? 0 : 0.35), 0.24);
        for (let k = -6; k <= 6; k++) {                                       // posts, as far as the slopes let them
          const z = zc + k * 1.2, top = Math.min(yb - 0.22, ridge - (Math.abs(z - zc) + 0.3) * t55);
          if (top - ya < 0.8 || holes.some((h) => Math.abs(h.z - z) < h.w / 2 + 0.12)) continue;
          beam(z, ya + 0.26, z, top, 0.18);
        }
        for (const h of holes) {
          beam(h.z - h.w / 2 - 0.1, h.y0 - 0.08, h.z + h.w / 2 + 0.1, h.y0 - 0.08, 0.14);
          beam(h.z - h.w / 2 - 0.1, h.spring + 0.08, h.z + h.w / 2 + 0.1, h.spring + 0.08, 0.14);
          for (const sd of [-1, 1]) beam(h.z + sd * (h.w / 2 + 0.08), h.y0 - 0.1, h.z + sd * (h.w / 2 + 0.08), h.spring + 0.1, 0.14);
          if (h.glass === false) {                                            // the loading door, shut: two leaves, iron straps
            poly('wood', [[0.15, h.y0, h.z - h.w / 2], [0.15, h.y0, h.z + h.w / 2], [0.15, h.spring, h.z + h.w / 2], [0.15, h.spring, h.z - h.w / 2]], [-1, 0, 0]);
            M.timber.box(0.1, 0.15, h.y0, h.spring, h.z - 0.02, h.z + 0.02, 'xzZ');
            for (const y of [h.y0 + 0.35, h.spring - 0.35]) M.iron.box(0.11, 0.15, y, y + 0.06, h.z - h.w / 2 + 0.05, h.z + h.w / 2 - 0.05, 'xyY');
          }
        }
        if (i < 3) M.wood.box(-0.13, 0, yb - 0.04, yb + 0.14, zc - hw(yb) + 0.05, zc + hw(yb) - 0.05, 'xyY');     // a moulded beam between the tiers
      });
      if (!hoist) return;
      // the hoist: a beam out over the loading door, its pulley and rope, the hook
      const yh = 21.5;
      stick('timber', [0.4, yh, zc], [-1.55, yh, zc], 0.22, 0.28);
      M.iron.box(-1.36, -1.18, yh - 0.36, yh - 0.12, zc - 0.05, zc + 0.05);
      put('iron', new THREE.CylinderGeometry(0.15, 0.15, 0.07, 14).rotateX(Math.PI / 2), at(-1.27, yh - 0.42, zc));
      stick('wood', [-1.43, yh - 0.42, zc], [-1.43, 18.9, zc], 0.025);
      M.iron.box(-1.46, -1.4, 18.62, 18.92, zc - 0.03, zc + 0.03);
    };
    side([-j1, -j2], [W + j1, -j2], [0, -1], (L) => gable(L, [[e, 15.3, [-4.8, -2.4, 0, 2.4, 4.8]], [15.3, 18.2, [-2.4, 0, 2.4]], [18.2, 20.9, [-1.95, 1.95], true], [20.9, ridge, []]], true));
    side([-j1, D], [W + j1, D], [0, 1], (L) => gable(L, [[e, 15.3, [-4.2, -1.4, 1.4, 4.2]], [15.3, 18.2, [-1.6, 1.6]], [18.2, 20.9, [0]], [20.9, ridge, []]], false));
    spots.gable = [W / 2, 18.2, -j2];

    // ======== the belfry on the ridge, a third of the way back; the hearth's chimney near the ridge
    const bf = belfry({ x: W / 2, z: 5.2, ridge });
    {
      const cx = W / 2 - 1.3, cz = 9.0, top = ridge + 1.25;
      M.stone.box(cx - 0.5, cx + 0.5, ridge - 4, top, cz - 0.42, cz + 0.42, 'xXzZ');
      M.dressing.box(cx - 0.62, cx + 0.62, top, top + 0.22, cz - 0.54, cz + 0.54);
      solid(cx - 0.5, cx + 0.5, cz - 0.42, cz + 0.42, (u, v, o) => o.push([ridge - 4, top + 0.22, 'stone']));
    }

    // ======== the hall: its floor, its ceiling of boards on joists, the great beam on its two posts
    M.hallPaving.box(t, W - t, F0 - 0.05, F0, t, D - t, 'Y');
    M.hallWood.box(t, W - t, CEIL, CEIL + 0.02, t, D - t, 'y');
    for (let u = t + 0.55; u < W - t - 0.3; u += 0.9) M.hallTimber.box(u - 0.1, u + 0.1, CEIL - 0.24, CEIL, t, D - t, 'xXy');
    M.hallTimber.box(t, W - t, CEIL - 0.68, CEIL - 0.24, 6.48, 6.92, 'yzZ');
    for (const u of [5.0, 11.0]) {
      M.hallTimber.box(u - 0.18, u + 0.18, F0 + 0.3, CEIL - 0.68, 6.52, 6.88, 'xXzZ');
      M.hallStone.box(u - 0.27, u + 0.27, F0, F0 + 0.3, 6.43, 6.97, 'xXzZY');
      for (const sd of [-1, 1]) stick('hallTimber', [u + sd * 0.12, CEIL - 1.75, 6.7], [u + sd * 1.15, CEIL - 0.66, 6.7], 0.15, 0.17);
      collider(u, 6.7, 0.3, F0, CEIL);
    }
    // the gallery along the back: its floor on joists, the beam along its edge on two posts, braces; its balustrade
    const g0 = GA.v0;
    M.hallWood.box(t, W - t, GA.under, GA.top, g0, D - t, 'Yyz');
    M.hallTimber.box(t, W - t, GA.under - 0.34, GA.under, g0 - 0.12, g0 + 0.22, 'yzZ');
    for (let u = t + 0.6; u < W - t - 0.3; u += 1.2) M.hallTimber.box(u - 0.08, u + 0.08, GA.under - 0.2, GA.under, g0 + 0.22, D - t, 'xXy');
    for (const u of [4.2, 11.8]) {
      M.hallTimber.box(u - 0.16, u + 0.16, F0 + 0.25, GA.under - 0.34, g0 - 0.1, g0 + 0.2, 'xXzZ');
      M.hallStone.box(u - 0.24, u + 0.24, F0, F0 + 0.25, g0 - 0.17, g0 + 0.27, 'xXzZY');
      for (const sd of [-1, 1]) stick('hallTimber', [u + sd * 0.12, GA.under - 1.25, g0 + 0.05], [u + sd * 0.95, GA.under - 0.32, g0 + 0.05], 0.13, 0.15);
      collider(u, g0 + 0.05, 0.24, F0, GA.under);
    }
    const bal = { u0: t, u1: S.u0, v: g0 + 0.02, y: GA.top };
    stick('hallTimber', [bal.u0, bal.y + 1.0, bal.v], [bal.u1, bal.y + 1.0, bal.v], 0.11, 0.09);
    stick('hallTimber', [bal.u0, bal.y + 0.08, bal.v], [bal.u1, bal.y + 0.08, bal.v], 0.08, 0.08);
    const newels = [bal.u0 + 0.07, 4.2, 11.8, bal.u1];
    for (let u = bal.u0 + 0.2; u < bal.u1 - 0.1; u += 0.22) {
      if (newels.some((n) => Math.abs(n - u) < 0.14)) continue;                 // (none inside a newel: not in one plane with it)
      M.hallWood.box(u - 0.05, u + 0.05, bal.y + 0.12, bal.y + 0.96, bal.v - 0.02, bal.v + 0.02, 'xXzZ');
    }
    for (const u of newels) M.hallTimber.box(u - 0.07, u + 0.07, bal.y, bal.y + 1.16, bal.v - 0.07, bal.v + 0.07);
    solid(t, S.u0, g0 - 0.15, g0 + 0.15, (u, v, o) => o.push([GA.under, GA.top + 1.08, 'wood']));
    // the guild's arms on the balustrade, over the counter; a long bench and a chest along the gallery's back wall
    arms(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1)).setPosition(W / 2, GA.top + 0.5, g0 - 0.08), 1.05, 'leather', 'steel', false, 'hallTimber');
    M.hallWood.box(4.0, 12.0, GA.top + 0.42, GA.top + 0.47, D - t - 0.42, D - t - 0.08);
    for (const u of [4.3, 8.0, 11.7]) M.hallWood.box(u - 0.14, u + 0.14, GA.top, GA.top + 0.42, D - t - 0.38, D - t - 0.12, 'xXzZ');
    solid(4.0, 12.0, D - t - 0.42, D - t, (u, v, o) => o.push([GA.top, GA.top + 0.47, 'wood']));
    M.hallWood.box(1.6, 2.7, GA.top, GA.top + 0.62, D - t - 0.62, D - t - 0.05);
    for (const du of [0.15, 0.95]) M.iron.box(1.6 + du - 0.04, 1.6 + du + 0.04, GA.top, GA.top + 0.64, D - t - 0.64, D - t - 0.04, 'xXzY');
    solid(1.6, 2.7, D - t - 0.62, D - t, (u, v, o) => o.push([GA.top, GA.top + 0.62, 'wood']));

    // ---- the stair up to the gallery, standing free along the wall (open treads on two strings, a rail on its open side)
    for (let i = 0; i < 18; i++) {
      const y = F0 + (i + 1) * rise, v0 = S.v0 + i * going;
      M.hallWood.box(S.u0 + 0.04, S.u1 - 0.02, y - 0.05, y, v0, v0 + going + 0.03, 'Yyz');
      M.hallWood.box(S.u0 - 0.025, S.u0 + 0.025, y + 0.02, y + 0.96, v0 + going * 0.5 - 0.025, v0 + going * 0.5 + 0.025, 'xXzZ');      // (inside the string's faces)
    }
    for (const u of [S.u0, S.u1 - 0.06]) stick('hallTimber', [u, F0 + 0.02, S.v0 - 0.12], [u, GA.top - 0.16, S.v1], 0.08, 0.3);
    M.hallTimber.box(S.u0 - 0.08, S.u0 + 0.08, F0, F0 + 1.15, S.v0 - 0.08, S.v0 + 0.08);
    stick('hallTimber', [S.u0, F0 + 1.02, S.v0], [S.u0, GA.top + 1.0, S.v1], 0.1, 0.08);
    solid(S.u0, S.u1, S.v0, S.v1, (u, v, o) => o.push([SD, treadAt(v), 'wood']));
    solid(S.u0 - 0.4, S.u0, S.v0 + 0.2, S.v1, (u, v, o) => o.push([SD, treadAt(v) + 1.0, 'wood']));
    barrel(S.u0 + 0.55, F0, 11.35); barrel(S.u1 - 0.38, F0, 11.75); barrel(S.u0 + 0.6, F0, 12.15);

    // ---- the counter under the gallery: panelled, its top of darker oak; a ledger open on it, lanterns at its ends
    M.hallWood.box(4.7, 11.3, F0, F0 + 1.05, 13.35, 14.15, 'xXzZ');
    M.hallTimber.box(4.65, 11.35, F0 + 1.05, F0 + 1.11, 13.3, 14.2);
    M.hallTimber.box(4.7, 11.3, F0, F0 + 0.1, 13.31, 13.36, 'zY');
    for (let u = 4.75; u < 11.3; u += 0.66) M.hallTimber.box(u - 0.04, u + 0.04, F0 + 0.1, F0 + 1.02, 13.31, 13.35, 'zxX');
    M.hallTimber.box(4.72, 11.28, F0 + 0.92, F0 + 0.98, 13.31, 13.35, 'zyY');
    solid(4.65, 11.35, 13.3, 14.2, (u, v, o) => o.push([SD, F0 + 1.11, 'wood']));
    {
      const y = F0 + 1.11, u = 7.2, v = 13.72;
      M.leather.box(u - 0.25, u + 0.25, y, y + 0.012, v - 0.17, v + 0.17, 'xXzZY');
      for (const sd of [-1, 1]) poly('parchment', [[u, y + 0.035, v - 0.15], [u + sd * 0.23, y + 0.016, v - 0.15], [u + sd * 0.23, y + 0.016, v + 0.15], [u, y + 0.035, v + 0.15]], [0, 1, 0]);
      put('iron', new THREE.CylinderGeometry(0.03, 0.035, 0.06, 8), at(u + 0.42, y + 0.03, v + 0.05));
      stick('parchment', [u + 0.42, y + 0.06, v + 0.05], [u + 0.5, y + 0.2, v + 0.08], 0.012);
      for (const lu of [5.0, 11.0]) { lantern(lu, y, 13.75, 0.95); lamps.push([lu, y + 0.25, 13.75, 0.8]); }
    }
    spots.counter = [W / 2, F0, 11.8];
    // shelves behind it on the back wall, either side of the back door: ledgers and books
    for (const [u0, u1] of [[3.3, 6.7], [9.3, 12.7]]) {
      const v1 = D - t, v0 = v1 - 0.42;
      M.hallWood.box(u0, u1, F0, F0 + 2.52, v1 - 0.03, v1, 'z');
      for (const u of [u0, (u0 + u1) / 2, u1]) M.hallWood.box(u - 0.04, u + 0.04, F0, F0 + 2.52, v0, v1, 'xXzY');
      for (const sy of [0.08, 0.72, 1.36, 2.0]) {
        M.hallWood.box(u0, u1, F0 + sy, F0 + sy + 0.04, v0, v1, 'yYz');
        let u = u0 + 0.06;
        while (u < u1 - 0.1) {
          if (Math.abs(u - (u0 + u1) / 2) < 0.07) { u += 0.1; continue; }
          const bw = 0.05 + r() * 0.05, bh = 0.2 + r() * 0.16;
          if (r() < 0.12) { u += 0.12; continue; }
          M[r() < 0.75 ? 'leather' : 'parchment'].box(u, u + bw, F0 + sy + 0.04, F0 + sy + 0.04 + bh, v0 + 0.04, v1 - 0.06, 'xXzY');
          u += bw + 0.006;
        }
      }
      solid(u0, u1, v0, v1, (u, v, o) => o.push([SD, F0 + 2.56, 'wood']));
    }

    // ---- the quest board by the door, on the wall to her left as she comes in: notices pinned on it, a little roof
    {
      const uB = W - t, v0 = 1.8, v1 = 5.6, y0 = F0 + 0.95, y1 = F0 + 2.75;
      M.hallWood.box(uB - 0.1, uB, y0, y1, v0, v1, 'x');
      for (const [a, b, c, d] of [[y0 - 0.05, y0 + 0.08, v0 - 0.06, v1 + 0.06], [y1 - 0.08, y1 + 0.05, v0 - 0.06, v1 + 0.06], [y0, y1, v0 - 0.06, v0 + 0.06], [y0, y1, v1 - 0.06, v1 + 0.06]]) M.hallTimber.box(uB - 0.14, uB, a, b, c, d, 'xyYzZ');
      poly('hallWood', [[uB, y1 + 0.4, v0 - 0.25], [uB, y1 + 0.4, v1 + 0.25], [uB - 0.42, y1 + 0.16, v1 + 0.25], [uB - 0.42, y1 + 0.16, v0 - 0.25]], [-0.5, 1, 0]);
      poly('hallWood', [[uB, y1 + 0.37, v0 - 0.25], [uB - 0.42, y1 + 0.13, v0 - 0.25], [uB - 0.42, y1 + 0.13, v1 + 0.25], [uB, y1 + 0.37, v1 + 0.25]], [0, -1, 0]);
      for (const v of [v0 - 0.1, v1 + 0.1]) stick('hallTimber', [uB, y1 - 0.25, v], [uB - 0.38, y1 + 0.15, v], 0.07);
      const rows = [y0 + 0.2, y0 + 0.78, y0 + 1.32], cols = 6;
      for (let ri = 0; ri < rows.length; ri++) for (let ci = 0; ci < cols; ci++) {
        if (r() < 0.22) continue;
        const w = 0.24 + r() * 0.13, h = 0.3 + r() * 0.14, vc = v0 + 0.36 + ci * ((v1 - v0 - 0.72) / (cols - 1)) + (r() - 0.5) * 0.12;
        const yc = rows[ri] + h / 2 + (r() - 0.5) * 0.08, a = (r() - 0.5) * 0.12, c = Math.cos(a), s = Math.sin(a), x = uB - 0.105;
        const P = (dv, dy) => [x, yc + dv * s + dy * c, vc + dv * c - dy * s];
        poly('parchment', [P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2)], [-1, 0, 0]);
        const pin = P(0, h / 2 - 0.03);
        M.iron.box(x - 0.012, x, pin[1] - 0.012, pin[1] + 0.012, pin[2] - 0.012, pin[2] + 0.012, 'x');
        if (r() < 0.4) { const sl = P(w / 2 - 0.06, -h / 2 + 0.06); M.leather.box(x - 0.01, x, sl[1] - 0.025, sl[1] + 0.025, sl[2] - 0.025, sl[2] + 0.025, 'x'); }
      }
      stick('iron', [uB, y1 + 0.62, (v0 + v1) / 2], [uB - 0.32, y1 + 0.62, (v0 + v1) / 2], 0.03);
      lantern(uB - 0.32, y1 + 0.28, (v0 + v1) / 2, 0.9);
      lamps.push([uB - 0.5, y1 + 0.4, (v0 + v1) / 2, 0.8]);
      spots.board = [uB - 1.6, F0, (v0 + v1) / 2];
    }

    // ---- the hearth on the right-hand wall: its jambs and mantel beam, a hood up to the ceiling, the fire
    {
      const u0 = t, uf = 1.78, vc = 9.0;
      for (const [a, b] of [[vc - 1.45, vc - 0.9], [vc + 0.9, vc + 1.45]]) M.hallStone.box(u0, uf, F0, F0 + 1.4, a, b, 'XYzZ');
      M.hallTimber.box(u0, uf + 0.1, F0 + 1.38, F0 + 1.66, vc - 1.55, vc + 1.55, 'XyYzZ');
      const y0 = F0 + 1.66, b0 = [uf, vc - 1.45, vc + 1.45], b1 = [1.32, vc - 1.0, vc + 1.0];
      poly('hallPlaster', [[b0[0], y0, b0[1]], [b0[0], y0, b0[2]], [b1[0], CEIL, b1[2]], [b1[0], CEIL, b1[1]]], [1, 0.25, 0]);
      poly('hallPlaster', [[u0, y0, b0[1]], [b0[0], y0, b0[1]], [b1[0], CEIL, b1[1]], [u0, CEIL, b1[1]]], [0, 0.1, -1]);
      poly('hallPlaster', [[b0[0], y0, b0[2]], [u0, y0, b0[2]], [u0, CEIL, b1[2]], [b1[0], CEIL, b1[2]]], [0, 0.1, 1]);
      M.iron.box(u0, 1.06, F0, F0 + 1.38, vc - 0.9, vc + 0.9, 'X');
      M.iron.box(1.06, uf, F0 + 1.36, F0 + 1.38, vc - 0.9, vc + 0.9, 'y');
      M.hallStone.box(1.06, 2.35, F0, F0 + 0.04, vc - 1.25, vc + 1.25, 'YXzZ');
      M.glow.box(1.16, 1.66, F0 + 0.04, F0 + 0.1, vc - 0.55, vc + 0.55, 'Y');
      for (const [a, b] of [[[1.22, F0 + 0.13, vc - 0.5], [1.6, F0 + 0.13, vc + 0.45]], [[1.6, F0 + 0.14, vc - 0.45], [1.24, F0 + 0.17, vc + 0.5]], [[1.18, F0 + 0.24, vc - 0.3], [1.5, F0 + 0.28, vc + 0.35]]]) stick('timber', a, b, 0.14, 0.14);
      for (const [dv, h] of [[-0.3, 0.42], [0.02, 0.58], [0.3, 0.38], [-0.12, 0.3], [0.18, 0.33]]) flame(1.42 + (dv > 0 ? -0.06 : 0.04), F0 + 0.12, vc + dv, h);
      solid(u0, uf + 0.1, vc - 1.55, vc + 1.55, (u, v, o) => o.push([SD, CEIL, 'stone']));
      lamps.push([1.75, F0 + 0.55, vc, 2.0]);
      spots.hearth = [4.6, F0, vc + 2.4];
    }

    // ---- the tables and their benches, the chandeliers over the aisle, a lantern by the door and on the gallery
    for (const x of [3.8, 12.15]) for (const [z0, z1] of [[2.0, 4.9], [8.1, 11.0]]) table(x, z0, z1, F0, r);
    for (const z of [3.6, 9.8]) { chandelier(W / 2, F0 + 3.38, z, CEIL - 0.24); lamps.push([W / 2, F0 + 3.4, z, 1.5]); }
    lantern(W / 2, GA.top + 1.75, D - t - 0.25); stick('iron', [W / 2, GA.top + 2.12, D - t], [W / 2, GA.top + 2.12, D - t - 0.25], 0.03);
    lamps.push([W / 2, GA.top + 1.9, D - t - 0.6, 0.9]);

    // ---- the doors of the portal, standing open into the hall: oak boards, their arched tops, iron straps
    {
      const R = portal.w / 2, top = (s) => portal.spring + Math.sqrt(Math.max(0, R * R - (R - s) * (R - s)));
      const leaf = new THREE.Shape([V2([0, F0 + 0.01]), V2([R - 0.03, F0 + 0.01])]);
      for (let i = 8; i >= 0; i--) { const s = (R - 0.03) * i / 8; leaf.lineTo(s, top(s) - 0.03); }
      const g = new THREE.ExtrudeGeometry(leaf, { depth: 0.08, bevelEnabled: false, curveSegments: 1 });
      const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0));      // (its x into the hall, its thickness toward -x)
      for (const sd of [-1, 1]) {
        const hu = W / 2 + sd * R, u0 = sd > 0 ? hu : hu - 0.08;                // (folded back beside its jamb, clear of the way through)
        put('wood', g.clone(), basis.clone().setPosition(u0 + 0.08, 0, t + 0.02));
        for (const y of [F0 + 0.5, F0 + 1.75, F0 + 2.95]) {
          if (sd > 0) M.iron.box(u0 - 0.012, u0, y, y + 0.08, t + 0.1, t + R * 0.85, 'xyY');
          else M.iron.box(u0 + 0.08, u0 + 0.092, y, y + 0.08, t + 0.1, t + R * 0.85, 'XyY');
        }
        solid(u0 - 0.15, u0 + 0.23, t, t + R, (u, v, o) => o.push([SD, F0 + 3.2, 'wood']));
      }
    }

    // ======== where she meets the house itself: the walls (the portal open), the storeys over the hall, the jetties,
    // the gallery, the roof
    solid(-j1, W + j1, -j2, D, (u, v, o) => {
      const top = roofTop(u);
      if (u >= 0 && u <= W && v >= 0 && v <= D) {
        if (u < t || u > W - t || v < t || v > D - t) {
          if (v < t && Math.abs(u - W / 2) < portal.w / 2) { o.push([SD, F0, 'paving']); o.push([archTop(portal.w, portal.spring, 'round', u - W / 2), top, 'stone']); return; }
          o.push([SD, top, 'stone']); return;
        }
        o.push([SD, F0, 'paving']);
        if (v > g0) o.push([GA.under, GA.top, 'wood']);
        o.push([CEIL, top, 'roof']);
        return;
      }
      if (v >= -j1) o.push([CEIL - 0.02, top, 'roof']);
      else o.push([G.s2 - 0.22, top, 'roof']);
    });

    return { W, D, floor: F0, ridge, eave: e, gallery: GA, belfry: bf, lamps, spots };
  }

  return { guildHall, stick, put, at, insideFace, shapeFace, storey, jetty, lantern, flame, arms, barrel, table, chandelier };
}
