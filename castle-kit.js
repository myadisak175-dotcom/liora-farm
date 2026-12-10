// castle-kit.js
// The castle's pieces, made in code on the town wall's stone kit (town-wall-kit.js: its makers by material, its frames,
// its solids). The user, 10 Dec 2026: "ปราสาท ขอ แบบ ยิ่งใหญ่ เลย นะ โซนปราสาท ก็ สำรวจได้ มี โบสถ์ มี อะไรก็ว่าไป",
// after the choice she was shown: a fortress on its rock (Hohensalzburg: thick walls, a great keep, a palace) with the
// warmth of Burg Eltz (a stone base, storeys of timber framing over it, small turrets with pointed roofs). Calm and
// structural, as the half-timbered town and its wall (docs/world-rules.md, *Houses and the town*): no frills, every
// detail one a mason or a carpenter made for a reason.
//
//   const kit = createWallKit(), castle = createCastleKit(kit);
//   kit.at({ x, y, z, yaw }, () => castle.church({ ... }))      each piece in its own frame (local x, y, z as below)
//   castle.squareTower({ s, top, talus, talusTop, strings, parapet, merlon, bartizan, roof, passage, windows, door })
//                     a square tower round (0, 0), 2s wide: the keep (its corner turrets: bartizan { r, low, up, h }),
//                     a gate tower (passage { w, spring }: an arched way through it along x), a pyramid roof (roof
//                     { h, over }) or a platform behind merlons
//   castle.building({ L, D, base, floors, pitch, over, gable, ends, turrets, chimneys, windows, doors, foot })
//                     a house of the castle: x 0..L, z 0..D (z 0 its front), a stone base `base` high, storeys of timber
//                     framing (floors: their heights), a slate roof, its ridge along x
//   castle.church({ T, bays, bay, wall, eave, pitch, towerTop, spire, hall })
//                     the church: its axis along +x (the west tower's front at x 0, T square), a nave of `bays` bays, an
//                     apse round (T + bays * bay, 0); walk-in: the portal, the tower's hall, the nave, pews, the altar
//   castle.ramp({ len, rise, w, landing })   a stone ramp rising along +x over len, z 0..w, a parapet on its z < 0 side
//   castle.well()     the well: a ring of stone with its lid, two posts, a windlass, a little roof
//   castle.turret({ x, z, r, low, top, h })  a round turret corbelled out from `low`, its cone of slates
// Holes in a face: face({ L, y0, y1, t, out, inn, holes }) in a run's frame (kit.run); archOutline / archTop: an opening.
// Everything is what she meets too (kit.solid: her floor map), and the well's posts are colliders (kit.collider).

import * as THREE from 'three';

const TAN = (deg) => Math.tan(deg * Math.PI / 180);
const V2 = ([a, b]) => new THREE.Vector2(a, b);
const ROT_OUT = new THREE.Matrix4().makeRotationY(-Math.PI / 2);          // a shape's (z, y) onto a face at x = 0, facing -x
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// a surface's uv in metres: over a flat one (x, z); along a wall (its horizontal run, y)
const uvOf = (p, n) => (Math.abs(n[1]) > 0.7 ? [p[0], p[2]] : Math.abs(n[0]) > Math.abs(n[2]) ? [p[2], p[1]] : [p[0], p[1]]);

// ---- an opening: a rectangle w wide from y0 to its springing, under a round arch, a pointed one (two arcs of radius w:
// an equilateral arch) or none ('flat'); its points counter-clockwise in (z, y), its middle at z = 0
export function archOutline(w, y0, spring, kind = 'pointed', segs = 7) {
  const pts = [[-w / 2, y0], [w / 2, y0], [w / 2, spring]];
  if (kind === 'round') for (let i = 1; i < 2 * segs; i++) { const t = i / (2 * segs) * Math.PI; pts.push([Math.cos(t) * w / 2, spring + Math.sin(t) * w / 2]); }
  else if (kind === 'pointed') {
    for (let i = 1; i <= segs; i++) { const t = i / segs * Math.PI / 3; pts.push([-w / 2 + Math.cos(t) * w, spring + Math.sin(t) * w]); }
    for (let i = segs - 1; i >= 1; i--) { const t = i / segs * Math.PI / 3; pts.push([w / 2 - Math.cos(t) * w, spring + Math.sin(t) * w]); }
  }
  pts.push([-w / 2, spring]);
  return pts;
}
export function archTop(w, spring, kind, z) {
  const a = Math.abs(z);
  if (a >= w / 2 || kind === 'flat') return spring;
  if (kind === 'round') return spring + Math.sqrt(w * w / 4 - a * a);
  return spring + Math.sqrt(Math.max(0, w * w - (a + w / 2) * (a + w / 2)));
}
const archRise = (w, kind) => (kind === 'round' ? w / 2 : kind === 'flat' ? 0 : w * Math.sqrt(3) / 2);

export function createCastleKit(kit) {
  const M = kit.M, { solid, collider } = kit, SD = kit.SOLID_DEEP, DEEP = kit.DEEP;

  // a flat convex polygon of a material, facing toward `toward`
  const poly = (mk, pts, toward) => {
    const n = crs(sub(pts[1], pts[0]), sub(pts[2], pts[0])), P = dot(n, toward) < 0 ? pts.slice().reverse() : pts;
    for (let i = 1; i < P.length - 1; i++) M[mk].tri(P[0], P[i], P[i + 1], uvOf(P[0], toward), uvOf(P[i], toward), uvOf(P[i + 1], toward));
  };
  // a straight face's frame from A to B ([x, z] in the frame it is made in) with its outside toward n ([x, z]): local z
  // along it (from whichever end leaves n on the right), local -x toward n (kit.run); fn(L, zOf): zOf(point) its z
  const side = (A, B, n, fn) => {
    const dx = B[0] - A[0], dz = B[1] - A[1];
    if (-dz * n[0] + dx * n[1] < 0) [A, B] = [B, A];
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L;
    kit.run(A, B, 0, () => fn(L, (P) => (P[0] - A[0]) * ux + (P[1] - A[1]) * uz));
  };

  // ---- a face of wall with its openings, in a run's frame (local z along it, its outer face at x = 0 facing -x): z0 to
  // z0 + L, y0 to y1. Each hole { z (its middle), w, y0, spring, kind, depth, glass, inner, mullion, louvre }: its
  // reveal `depth` deep (through the wall, t, when the face inside is drawn too), a pane in it (from outside 'glass'; from
  // inside `inner`: 'stained' or 'glass'), a stone mullion up its middle, or a belfry's louvres. out / inn: the makers of
  // the face outside, and of the one inside (at x = t), or none
  function face({ z0 = 0, L, y0, y1, t = 1, out, inn = null, holes = [], reveal = null }) {
    const shape = new THREE.Shape([[z0, y0], [z0 + L, y0], [z0 + L, y1], [z0, y1]].map(V2));
    const lines = holes.map((h) => archOutline(h.w, h.y0, h.spring, h.kind || 'pointed').map(([a, b]) => [a + h.z, b]));
    for (const o of lines) shape.holes.push(new THREE.Path(o.map(V2)));
    const g = new THREE.ShapeGeometry(shape);
    M[out].take(g, ROT_OUT);
    if (inn) M[inn].take(g, ROT_OUT.clone().setPosition(t, 0, 0), true);
    holes.forEach((h, i) => {
      const o = lines[i], d = h.depth || (inn ? t : 0.3), rv = M[h.reveal || reveal || out];
      if (d > 0.01) for (let k = 0; k < o.length; k++) {                       // the reveal: each edge from the face back d, facing into the opening (none for a face whose reveal another draws)
        const [za, ya] = o[k], [zb, yb] = o[(k + 1) % o.length];
        const A0 = [0, ya, za], B0 = [0, yb, zb], A1 = [d, ya, za], B1 = [d, yb, zb];
        const uv = Math.abs(yb - ya) > Math.abs(zb - za) ? (p) => [p[0], p[1]] : (p) => [p[0], p[2]];
        rv.tri(A0, B0, A1, uv(A0), uv(B0), uv(A1)); rv.tri(B0, B1, A1, uv(B0), uv(B1), uv(A1));
      }
      const pane = new THREE.ShapeGeometry(new THREE.Shape(o.map(V2)));
      const kind = h.kind || 'pointed', gx = h.inner ? d * 0.4 : d;            // (a window seen through: its glass in the wall's middle)
      if (h.louvre) {                                                          // a belfry's louvres: dark behind, slats sloping down and out
        M.timber.take(pane, ROT_OUT.clone().setPosition(d, 0, 0));
        const top = h.spring + archRise(h.w, kind) * 0.6;
        for (let y = h.y0 + 0.4; y < top; y += 0.42) {
          const a = [0.1, y + 0.16, h.z - h.w / 2], b = [0.1, y + 0.16, h.z + h.w / 2], c = [0.32, y + 0.36, h.z + h.w / 2], e = [0.32, y + 0.36, h.z - h.w / 2];
          poly('timber', [a, b, c, e], [-0.7, -0.7, 0]);
        }
      } else if (h.glass !== false) {
        M.glass.take(pane, ROT_OUT.clone().setPosition(gx, 0, 0));
        if (h.inner) M[h.inner].take(pane, ROT_OUT.clone().setPosition(gx + 0.03, 0, 0), true);
      }
      if (h.mullion) {                                                         // a stone mullion: two lights under one arch
        const top = h.spring + archRise(h.w, kind) - 0.06;
        M.dressing.box(Math.max(0.02, gx - 0.14), gx + 0.17, h.y0, top, h.z - 0.09, h.z + 0.09, 'xXzZ');
      }
    });
  }

  // ---- a dressed surround round an opening (thickened outward by w, a sill w under it, proud of the face by p): its
  // jambs and its arch's voussoirs in one band, in a run's frame
  function surround(h, w = 0.32, p = 0.08, mk = 'dressing') {
    const kind = h.kind || 'pointed';
    const outer = archOutline(h.w + 2 * w, h.y0 - (h.sill === false ? 0.001 : w), h.spring, kind).map(([a, b]) => [a + h.z, b]);
    const inner = archOutline(h.w, h.y0, h.spring, kind).map(([a, b]) => [a + h.z, b]);
    const s = new THREE.Shape(outer.map(V2));
    s.holes.push(new THREE.Path(inner.map(V2)));
    M[mk].take(new THREE.ExtrudeGeometry(s, { depth: p, bevelEnabled: false, curveSegments: 1 }), ROT_OUT);
  }

  // ---- a beam of timber on a face (a run's frame: proud of x = 0 toward -x by d), from (za, ya) to (zb, yb), w wide
  function beam(za, ya, zb, yb, w = 0.2, d = 0.05) {
    const lz = zb - za, ly = yb - ya, l = Math.hypot(lz, ly), nz = -ly / l * w / 2, ny = lz / l * w / 2;
    const P = [[za + nz, ya + ny], [zb + nz, yb + ny], [zb - nz, yb - ny], [za - nz, ya - ny]];
    const at = (q, x) => [x, q[1], q[0]];
    poly('timber', P.map((q) => at(q, -d)), [-1, 0, 0]);
    for (let k = 0; k < 4; k++) {                                              // its sides, from its face back to the wall
      const a = P[k], b = P[(k + 1) % 4], mid = [(a[0] + b[0]) / 2 - (za + zb) / 2, (a[1] + b[1]) / 2 - (ya + yb) / 2];
      poly('timber', [at(a, -d), at(b, -d), at(b, 0), at(a, 0)], [0, mid[1], mid[0]]);
    }
  }

  // ---- half-timbering on a storey (a run's frame): sill and head, posts, a rail under the windows, braces at the ends;
  // a window in every other panel (recessed panes in the plaster). plaster: its colour (a maker's name); door: the panel
  // a door is in (its middle along); shutters: a maker's name: a pair of shutters, open, beside each window
  function timberStorey({ L, y0, h, windows = true, plaster = 'plaster', door = null, shutters = null }) {
    const n = Math.max(2, Math.round(L / 1.35)), step = L / n, wy0 = y0 + 0.95, wy1 = y0 + h - 0.42;
    const holes = [], dp = door === null ? -1 : Math.max(0, Math.min(n - 1, Math.floor(door / step)));
    if (windows) for (let i = 1; i < n - 1; i += 2) if (i !== dp) holes.push({ z: (i + 0.5) * step, w: Math.min(0.95, step - 0.36), y0: wy0, spring: wy1, kind: 'flat', depth: 0.14 });
    const dw = Math.min(1.05, step - 0.3), dTop = y0 + Math.min(2.3, h - 0.38);
    if (dp >= 0) holes.push({ z: (dp + 0.5) * step, w: dw, y0, spring: dTop, kind: 'flat', depth: 0.16, glass: false, door: true });
    face({ L, y0, y1: y0 + h, out: plaster, holes, reveal: 'timber' });
    for (const q of holes) {
      if (q.door) { poly('wood', [[0.15, y0, q.z - dw / 2], [0.15, y0, q.z + dw / 2], [0.15, dTop, q.z + dw / 2], [0.15, dTop, q.z - dw / 2]], [-1, 0, 0]); continue; }
      if (shutters) for (const sd of [-1, 1]) {                                 // (each the window's height, half its width, swung open flat to the wall)
        const za = q.z + sd * (q.w / 2 + 0.03), zb = za + sd * (q.w / 2);
        M[shutters].box(-0.095, -0.055, q.y0, q.spring, Math.min(za, zb), Math.max(za, zb));      // (over the posts: in front of their faces)
      }
    }
    if (dp >= 0) {                                                              // the door's frame: its posts and its head
      const zc = (dp + 0.5) * step;
      beam(zc - dw / 2 - 0.07, y0 + 0.26, zc - dw / 2 - 0.07, dTop, 0.14); beam(zc + dw / 2 + 0.07, y0 + 0.26, zc + dw / 2 + 0.07, dTop, 0.14);
      beam(zc - dw / 2 - 0.14, dTop + 0.1, zc + dw / 2 + 0.14, dTop + 0.1, 0.2);
    }
    beam(0, y0 + 0.13, L, y0 + 0.13, 0.26); beam(0, y0 + h - 0.13, L, y0 + h - 0.13, 0.26);
    for (let i = 0; i <= n; i++) beam(Math.min(L - 0.15, Math.max(0.15, i * step)), y0 + 0.26, Math.min(L - 0.15, Math.max(0.15, i * step)), y0 + h - 0.26, i === 0 || i === n ? 0.3 : 0.2);      // (the corner posts within the face: the next face's own meets them at the corner)
    for (let i = 0; i < n; i++) {
      const za = i * step + 0.1, zb = (i + 1) * step - 0.1;
      if (i !== dp) beam(za, wy0 - 0.08, zb, wy0 - 0.08, 0.16);               // the breast rail (none across a door)
      if ((i === 0 || i === n - 1) && i !== dp) {                              // braces in the end panels
        const [p, q] = i === 0 ? [za, zb] : [zb, za];
        beam(p, y0 + 0.3, q, wy0 - 0.16, 0.17); beam(p, y0 + h - 0.3, q, wy0 + 0.12, 0.17);
      }
    }
  }

  // ---- a gabled roof of slates over x 0..L, z 0..D (in the frame it is made in), its ridge along x at z D/2, its eaves
  // at y e (the walls' head), over m out at the eaves and `gable` m out at the gables (or [at x 0, at x L]: none where a
  // neighbour's roof goes on); ends: which gables to wall in, as `endKind` ('plaster': timber-framed; or a stone)
  function gableRoof({ L, D, e, pitch, over = 0.45, gable = 0.3, ends = [true, true], endKind = 'plaster', roofMat = 'slate' }) {
    const [g0, g1] = Array.isArray(gable) ? gable : [gable, gable];
    const t = TAN(pitch), H = (D / 2) * t, ridge = e + H, x0 = -g0, x1 = L + g1, ye = e - over * t, th = 0.18;
    for (const sd of [-1, 1]) {                                                // each slope: its slates, its edge, its underside to the wall
      const zE = sd < 0 ? -over : D + over, zW = sd < 0 ? 0 : D, up = [0, 1, -sd * 0.0001];
      const n = [0, (D / 2 + over) / Math.hypot(D / 2 + over, H + over * t), sd * (H + over * t) / Math.hypot(D / 2 + over, H + over * t)];
      poly(roofMat, [[x0, ye, zE], [x1, ye, zE], [x1, ridge, D / 2], [x0, ridge, D / 2]], n);
      poly('wood', [[x0, ye - th, zE], [x1, ye - th, zE], [x1, ye, zE], [x0, ye, zE]], [0, 0, sd]);
      poly('wood', [[x0, ye - th, zE], [x1, ye - th, zE], [x1, e - th, zW], [x0, e - th, zW]], [0, -1, 0]);
      void up;
    }
    M.dressing.box(x0 - 0.03, x1 + 0.03, ridge - 0.06, ridge + 0.16, D / 2 - 0.16, D / 2 + 0.16);   // the ridge's cap (just past the verges)
    for (const [x, sx, g] of [[x0, -1, g0], [x1, 1, g1]]) if (g > 0) for (const sd of [-1, 1]) {      // the verges: boards under the slates' edges (none where the roof meets a wall)
      const zE = sd < 0 ? -over : D + over;
      poly('wood', [[x, ye - th, zE], [x, ridge - th, D / 2], [x, ridge, D / 2], [x, ye, zE]], [sx, 0, 0]);
    }
    for (const [x, sx, on] of [[0, -1, ends[0]], [L, 1, ends[1]]]) {           // the gables: a wall's triangle up to the ridge
      if (!on) continue;
      poly(endKind, [[x, e, 0], [x, e, D], [x, ridge, D / 2]], [sx, 0, 0]);
      if (endKind.startsWith('plaster')) side([x, 0], [x, D], [sx, 0], (Lr) => {      // its timbers: the tie, a collar, a king post, the rakes
        const yc = e + H * 0.5;
        beam(0.15, e + 0.12, Lr - 0.15, e + 0.12, 0.24);
        beam(Lr / 4, yc, Lr * 3 / 4, yc, 0.2);
        beam(Lr / 2, e + 0.24, Lr / 2, ridge - 0.4, 0.2);
        beam(0.25, e + 0.25, Lr / 2 - 0.15, ridge - 0.35, 0.2); beam(Lr - 0.25, e + 0.25, Lr / 2 + 0.15, ridge - 0.35, 0.2);
      });
    }
    return { ridge, ye };
  }

  // ---- a round turret: corbelled out from `low` (an upturned cone of dressed stone), its wall up to `top`, slits, a cone
  // of slates h high, an iron finial
  function turret({ x, z, r, low, top, h, slits = true }) {
    const c = low + r * 1.1;
    M.dressing.round(x, z, 0.35, r, low, c);
    M.stone.round(x, z, r, r, c, top);
    M.dressing.round(x, z, r + 0.1, r + 0.1, top - 0.32, top - 0.08);
    M.dressing.ring(x, z, r, r + 0.1, top - 0.08, true); M.dressing.ring(x, z, r, r + 0.1, top - 0.32, false);
    const R = r + 0.3;
    M.wood.ring(x, z, r, R, top, false);
    M.slate.cone(x, z, R, top, h);
    M.iron.take(new THREE.CylinderGeometry(0.035, 0.06, 1.5, 6).translate(x, top + h + 0.45, z));
    M.iron.take(new THREE.SphereGeometry(0.1, 8, 6).translate(x, top + h + 0.3, z));
    if (slits && top - c > 2) for (let a = 0.4; a < Math.PI * 2; a += Math.PI / 2) {
      const cx = x + Math.cos(a) * (r + 0.01), cz = z + Math.sin(a) * (r + 0.01), y = (c + top) / 2, tx = -Math.sin(a) * 0.08, tz = Math.cos(a) * 0.08;
      poly('glass', [[cx - tx, y - 0.55, cz - tz], [cx + tx, y - 0.55, cz + tz], [cx + tx, y + 0.55, cz + tz], [cx - tx, y + 0.55, cz - tz]], [Math.cos(a), 0, Math.sin(a)]);
    }
    solid(x - R, x + R, z - R, z + R, (u, v, o) => {
      const d = Math.hypot(u - x, v - z);
      if (d < r) o.push([low + Math.max(0, (d - 0.35) / (r - 0.35)) * r * 1.1, top + h * (1 - d / R), 'roof']);
    });
  }

  // ---- a band of dressed stone round a square (a cordon, a string course) at y, w proud: four boxes, each to the next
  function band(s, y, w, hgt = 0.3) {
    for (const [A, B, n] of [[[-s, -s], [-s, s], [-1, 0]], [[-s, s], [s, s], [0, 1]], [[s, s], [s, -s], [1, 0]], [[s, -s], [-s, -s], [0, -1]]]) {
      side(A, B, n, (L) => M.dressing.box(-w, 0, y - hgt / 2, y + hgt / 2, 0, L + w, 'xyYZ'));
    }
  }

  const castle = {
    archOutline, archTop, face, surround, beam, turret, gableRoof, poly, side, timberStorey,

    // ---- a square tower: the keep, a gate tower
    squareTower({ s, top, talus = 0, talusTop = 0, strings = [], parapet = 0.8, merlon = null, bartizan = null, roof = null,
      passage = null, windows = [], door = null, stone = 'stone' }) {
      const pave = 0.1, faces = [[[-s, -s], [-s, s], [-1, 0]], [[-s, s], [s, s], [0, 1]], [[s, s], [s, -s], [1, 0]], [[s, -s], [-s, -s], [0, -1]]];
      faces.forEach(([A, B, n], f) => side(A, B, n, (L) => {
        const holes = windows.filter((w) => w.face === f).map((w) => ({ kind: 'round', depth: 0.35, ...w }));
        const all = holes.slice();
        let arch = null;
        if (passage && n[0] !== 0) { arch = { z: L / 2, w: passage.w, y0: 0, spring: passage.spring, kind: 'round', glass: false, depth: 0.001, sill: false }; all.push(arch); }
        if (door && door.face === f) all.push({ z: L / 2, w: door.w, y0: 0, spring: door.spring, kind: 'round', glass: false, depth: 0.3, sill: false, door: true });
        face({ L, y0: talus > 0 ? talusTop : DEEP, y1: top, out: stone, holes: all });
        for (const h of all) surround(h, h === arch ? 0.6 : h.door ? 0.45 : 0.22, h === arch ? 0.12 : 0.07);
        for (const h of all) if (h.door) poly('wood', [[0.29, 0, L / 2 - h.w / 2], [0.29, 0, L / 2 + h.w / 2], [0.29, h.spring + h.w / 2, L / 2 + h.w / 2], [0.29, h.spring + h.w / 2, L / 2 - h.w / 2]], [-1, 0, 0]);
        if (talus > 0) {                                                       // the batter: a slope out to its foot, meeting the next at the corner
          poly(stone, [[-talus, 0, -talus], [-talus, 0, L + talus], [0, talusTop, L], [0, talusTop, 0]], [-talusTop, talus, 0]);
          M[stone].box(-talus, 0, DEEP, 0, -talus, L + talus, 'x');
        }
      }));
      if (talus > 0) band(s, talusTop, 0.24);
      for (const y of strings) band(s, y, 0.14);
      if (passage) {                                                           // the passage: its walls, its vault, its floor
        const w = passage.w, sp = passage.spring;
        side([-s, w / 2], [s, w / 2], [0, -1], (L) => face({ L, y0: 0, y1: sp, out: stone }));
        side([-s, -w / 2], [s, -w / 2], [0, 1], (L) => face({ L, y0: 0, y1: sp, out: stone }));
        for (let i = 0; i < 14; i++) {
          const ta = Math.PI * i / 14, tb = Math.PI * (i + 1) / 14;
          const za = Math.cos(ta) * w / 2, ya = sp + Math.sin(ta) * w / 2, zb = Math.cos(tb) * w / 2, yb = sp + Math.sin(tb) * w / 2;
          poly(stone, [[-s, ya, za], [s, ya, za], [s, yb, zb], [-s, yb, zb]], [0, -(ya + yb) / 2 + sp, -(za + zb)]);
        }
        M.paving.box(-s - 0.3, s + 0.3, 0, 0.04, -w / 2, w / 2, 'Y');
      }
      // its top: a pyramid roof, or a platform behind a parapet of merlons (its corners in turrets: bartizans)
      const step = merlon ? merlon.len + merlon.gap : 1, b = bartizan ? bartizan.r * 0.75 : 0;
      if (roof) {
        const S = s + roof.over, apex = top + roof.h;
        M.dressing.box(-s - 0.12, s + 0.12, top - 0.4, top - 0.1, -s - 0.12, s + 0.12, 'xXzZy');
        for (const [A, B, n] of faces) {
          const a = [A[0] / s * S, top, A[1] / s * S], c = [B[0] / s * S, top, B[1] / s * S];
          poly('slate', [a, c, [0, apex, 0]], [n[0] * roof.h, S, n[1] * roof.h]);
          poly('wood', [a, c, [B[0], top, B[1]], [A[0], top, A[1]]], [0, -1, 0]);
        }
        M.iron.take(new THREE.CylinderGeometry(0.05, 0.08, 2.6, 8).translate(0, apex + 0.8, 0));
        M.iron.take(new THREE.SphereGeometry(0.15, 10, 8).translate(0, apex + 0.6, 0));
      } else {
        M.paving.box(-s + parapet, s - parapet, top - pave, top, -s + parapet, s - parapet, 'Y');
        faces.forEach(([A, B, n]) => side(A, B, n, (L) => {
          const a0 = b, a1 = L - b, k = Math.max(1, Math.round((a1 - a0 + merlon.gap) / step)), st = (a1 - a0 + merlon.gap) / k;
          for (let i = 0; i < k; i++) {
            const za = a0 + i * st, zm = za + st - merlon.gap;
            kit.parapetPiece(0, parapet, top - pave, za, zm, merlon.high + pave, true);
            if (i < k - 1) kit.parapetPiece(0, parapet, top - pave, zm, za + st, merlon.low + pave, false);
          }
          if (b > 0) { kit.parapetPiece(0, parapet, top - pave, 0, a0, merlon.low + pave, false); kit.parapetPiece(0, parapet, top - pave, a1, L, merlon.low + pave, false); }
        }));
        if (bartizan) for (const [[cx, cz]] of faces) {
          const o = bartizan.r * 0.32;
          turret({ x: cx + Math.sign(cx) * o, z: cz + Math.sign(cz) * o, r: bartizan.r, low: top - bartizan.low, top: top + bartizan.up, h: bartizan.h });
        }
      }
      // where she meets it: the batter, the body, the parapet's merlons or the roof; the passage under its vault
      const S = roof ? s + roof.over : s;
      solid(-s - talus - 0.1, s + talus + 0.1, -s - talus - 0.1, s + talus + 0.1, (u, v, o) => {
        const d = Math.max(Math.abs(u), Math.abs(v));
        if (d > s) { if (talus > 0 && d < s + talus) o.push([SD, talusTop * (1 - (d - s) / talus), 'stone']); return; }
        let t = top;
        if (roof) t = top + roof.h * (1 - d / S);
        else if (d > s - parapet) {
          const along = (Math.abs(u) > Math.abs(v) ? v : u) + s, q = along - b;
          t += q > 0 && q < 2 * s - 2 * b && ((q % step) + step) % step < merlon.len ? merlon.high : merlon.low;
        }
        if (passage && Math.abs(v) < passage.w / 2) { o.push([SD, 0.04, 'paving']); o.push([archTop(passage.w, passage.spring, 'round', v), t, 'stone']); return; }
        o.push([SD, t, roof ? 'roof' : 'stone']);
      });
    },

    // ---- a house of the castle: the palace, the barracks, the stables
    building({ L, D, base, floors = [], pitch = 55, over = 0.45, gable = 0.3, ends = [true, true], turrets = [], chimneys = [],
      windows = [], doors = [], baseStone = 'stone', foot = 0, endKind = 'plaster' }) {
      const e = base + floors.reduce((a, b) => a + b, 0);
      // its faces: 0 the front (z 0), 1 the back (z D), 2 the end at x 0, 3 the end at x L
      const runs = [[[0, 0], [L, 0], [0, -1]], [[0, D], [L, D], [0, 1]], [[0, 0], [0, D], [-1, 0]], [[L, 0], [L, D], [1, 0]]];
      runs.forEach(([A, B, n], f) => side(A, B, n, (len, zOf) => {
        const at = (w) => ({ ...w, z: zOf([n[1] !== 0 ? w.x : (n[0] < 0 ? 0 : L), n[1] !== 0 ? (n[1] < 0 ? 0 : D) : w.x]) });
        const ws = windows.filter((w) => w.face === f).map((w) => ({ kind: 'flat', depth: 0.32, ...at(w) }));
        const ds = doors.filter((w) => w.face === f).map((w) => ({ kind: 'round', depth: 0.3, glass: false, sill: false, y0: foot, ...at(w) }));
        face({ L: len, y0: Math.min(DEEP, foot - 1), y1: base, out: baseStone, holes: [...ws, ...ds] });
        for (const h of ws) surround(h, 0.18, 0.06);
        for (const h of ds) {
          surround(h, 0.4, 0.1);
          const top = h.spring + archRise(h.w, h.kind);
          poly('wood', [[0.29, foot, h.z - h.w / 2], [0.29, foot, h.z + h.w / 2], [0.29, top, h.z + h.w / 2], [0.29, top, h.z - h.w / 2]], [-1, 0, 0]);
        }
        if (floors.length) M.dressing.box(-0.1, 0, base - 0.25, base, -0.1, len, 'xyYZ');      // a sill course where the timber begins
        let y = base;
        for (const h of floors) { timberStorey({ L: len, y0: y, h, windows: f < 2 || len > 7 }); y += h; }
      }));
      const { ridge } = gableRoof({ L, D, e, pitch, over, gable, ends, endKind });
      for (const t of turrets) turret(t);
      for (const c of chimneys) {
        const top = ridge + 1.4;
        M.stone.box(c.x - 0.55, c.x + 0.55, e, top, c.z - 0.4, c.z + 0.4, 'xXzZ');
        M.dressing.box(c.x - 0.68, c.x + 0.68, top, top + 0.22, c.z - 0.53, c.z + 0.53);
      }
      const t = TAN(pitch);
      solid(0, L, 0, D, (u, v, o) => {
        let top = e + (D / 2 - Math.abs(v - D / 2)) * t;
        for (const c of chimneys) if (Math.abs(u - c.x) < 0.55 && Math.abs(v - c.z) < 0.4) top = Math.max(top, ridge + 1.62);
        o.push([SD, top, 'roof']);
      });
      return { eave: e, ridge };
    },

    // ---- the church: a west tower with its spire, a nave of tall pointed windows between buttresses, an apse
    church({ T = 11, bays = 5, bay = 5, wall = 1.2, eave = 15, pitch = 60, towerTop = 34, spire = 32, hall = 11 }) {
      const hw = T / 2, iw = hw - wall, tw = 1.8, X1 = T + bays * bay;         // the nave: x T to X1, as wide as the tower
      const t = TAN(pitch), ridge = eave + hw * t;
      const spring = 12.0, crown = 15.4;                                       // its ceiling: a pointed barrel of boards
      const R = (iw * iw + (crown - spring) ** 2) / (2 * iw);                  // (two arcs of radius R, from either wall's head)
      const ceilAt = (z) => { const dz = Math.abs(z) - (iw - R); return Math.abs(z) >= iw ? spring : spring + Math.sqrt(Math.max(0, R * R - dz * dz)); };
      const portal = { w: 3.0, y0: 0, spring: 4.2, kind: 'pointed', glass: false, sill: false };
      const tArch = { w: 3.6, y0: 0, spring: 6.6, kind: 'pointed', glass: false, sill: false };
      // the tower: four faces (the portal in the west one), string courses, the belfry's louvres, a parapet round the walk
      const tFaces = [[[0, -hw], [0, hw], [-1, 0]], [[0, -hw], [T, -hw], [0, -1]], [[0, hw], [T, hw], [0, 1]], [[T, -hw], [T, hw], [1, 0]]];
      tFaces.forEach(([A, B, n], f) => side(A, B, n, (L) => {
        const bel = [-1.35, 1.35].map((dz) => ({ z: L / 2 + dz, w: 1.5, y0: 25, spring: 29.6, louvre: true, depth: 0.5 }));
        const mid = [{ z: L / 2, w: 1.1, y0: 15.5, spring: 19, depth: 0.45 }];
        if (f === 0) {
          const p = { ...portal, z: L / 2, depth: tw };
          face({ L, y0: DEEP, y1: towerTop, out: 'ashlar', holes: [p, ...mid, ...bel], reveal: 'ashlar' });
          surround(p, 0.5, 0.14);
        } else if (f === 3) face({ L, y0: eave - 0.4, y1: towerTop, out: 'ashlar', holes: bel });
        else face({ L, y0: DEEP, y1: towerTop, out: 'ashlar', holes: [...mid, ...bel] });
        for (const h of f === 3 ? bel : [...mid, ...bel]) surround(h, 0.22, 0.06);
        for (const y of f === 3 ? [22.5] : [hall + 0.6, 22.5]) M.dressing.box(-0.14, 0, y - 0.15, y + 0.15, -0.14, L, 'xyYz');
        M.dressing.box(-0.3, 0, towerTop - 0.7, towerTop, -0.3, L, 'xyYz');      // the cornice under the parapet
        M.ashlar.box(0, 0.9, towerTop, towerTop + 1.0, 0, L, 'xXzZ');             // the parapet (thick enough to climb onto) and its coping
        M.dressing.box(-0.05, 0.95, towerTop + 1.0, towerTop + 1.18, -0.05, L);
      }));
      // its hall inside (a flat ceiling of stone), the arch through into the nave
      {
        const a = tw, b2 = T - tw, c = hw - tw;
        side([a, -c], [a, c], [1, 0], (L) => face({ L, y0: 0, y1: hall, out: 'inStone', holes: [{ ...portal, z: L / 2, depth: 0.001 }] }));
        side([b2, -c], [b2, c], [-1, 0], (L) => face({ L, y0: 0, y1: hall, out: 'inStone', holes: [{ ...tArch, z: L / 2, depth: tw }], reveal: 'inStone' }));
        side([a, c], [b2, c], [0, -1], (L) => face({ L, y0: 0, y1: hall, out: 'inStone' }));
        side([a, -c], [b2, -c], [0, 1], (L) => face({ L, y0: 0, y1: hall, out: 'inStone' }));
        poly('inStone', [[a, hall, -c], [b2, hall, -c], [b2, hall, c], [a, hall, c]], [0, -1, 0]);
        M.inPaving.box(0, b2 + tw, 0, 0.04, -c, c, 'Y');
        M.inPaving.box(0, a, 0, 0.04, -portal.w / 2, portal.w / 2, 'Y');
        // (the nave's own face of the tower's wall: the arch, up to the ceiling)
        side([T + 0.02, -iw], [T + 0.02, iw], [1, 0], (L) => face({ L, y0: 0, y1: crown + 0.2, out: 'inStone', holes: [{ ...tArch, z: L / 2, depth: 0.001 }] }));      // (2 cm proud of the tower's own face: not in one plane with it)
      }
      // the spire: eight faces of slates from the walk to its cross
      {
        const cx = T / 2, Rs = 3.0, apex = towerTop + spire;
        for (let k = 0; k < 8; k++) {
          const ta = (k + 0.5) * Math.PI / 4, tb = (k + 1.5) * Math.PI / 4, am = (k + 1) * Math.PI / 4;
          const A = [cx + Math.cos(ta) * Rs, towerTop, Math.sin(ta) * Rs], B = [cx + Math.cos(tb) * Rs, towerTop, Math.sin(tb) * Rs];
          poly('slate', [A, B, [cx, apex, 0]], [Math.cos(am) * spire, Rs, Math.sin(am) * spire]);
        }
        M.paving.box(0.9, T - 0.9, towerTop - 0.1, towerTop, -hw + 0.9, hw - 0.9, 'Y');
        M.iron.box(cx - 0.07, cx + 0.07, apex - 0.3, apex + 2.6, -0.07, 0.07);
        M.iron.box(cx - 0.07, cx + 0.07, apex + 1.55, apex + 1.75, -0.65, 0.65);
        M.iron.take(new THREE.SphereGeometry(0.2, 10, 8).translate(cx, apex - 0.1, 0));
      }
      // the nave: its walls bay by bay, a tall window of stained glass in each, buttresses between
      const win = (z, w = 2.1) => ({ z, w, y0: 4.2, spring: 10.0, kind: 'pointed', inner: 'stained', mullion: true, depth: wall });
      for (const sd of [-1, 1]) {
        for (let i = 0; i < bays; i++) {
          const xa = T + i * bay, xb = xa + bay + (i === bays - 1 ? 0.45 : 0), xc = xa + bay / 2;
          side([xa, sd * hw], [xb, sd * hw], [0, sd], (L, zOf) => {
            const h = win(zOf([xc, sd * hw]));
            face({ L, y0: DEEP, y1: eave, t: wall, out: 'ashlar', inn: 'inStone', holes: [h], reveal: 'ashlar' });
            surround(h, 0.2, 0.05);
          });
        }
        for (let i = 1; i <= bays; i++) castle.buttress(T + i * bay, sd * hw, sd, eave - 1.5);
      }
      // the apse: five sides of a ten-sided figure round (X1, 0), a window in each, buttresses at its corners
      const sides = 5, step = Math.PI / sides, pv = (k, r) => [X1 + Math.cos(-Math.PI / 2 + k * step) * r, Math.sin(-Math.PI / 2 + k * step) * r];
      const ext = wall * Math.tan(step / 2) + 0.05;
      for (let k = 0; k < sides; k++) {
        const A = pv(k, hw), B = pv(k + 1, hw), dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz), am = -Math.PI / 2 + (k + 0.5) * step;
        side([A[0] - dx / l * ext, A[1] - dz / l * ext], [B[0] + dx / l * ext, B[1] + dz / l * ext], [Math.cos(am), Math.sin(am)], (L) => {
          const h = win(L / 2, 1.5);
          face({ L, y0: DEEP, y1: eave, t: wall, out: 'ashlar', inn: 'inStone', holes: [h], reveal: 'ashlar' });
          surround(h, 0.2, 0.05);
        });
        if (k > 0) { const [bx, bz] = pv(k, hw), a = -Math.PI / 2 + k * step; kit.at({ x: bx, z: bz, yaw: Math.PI / 2 - a }, () => castle.buttress(0, 0, 1, eave - 1.5)); }
      }
      // the roofs: the nave's two slopes, the apse's five, the ridge's cap; the eaves' undersides
      {
        const o = 0.6, ye = eave - o * t, th = 0.2;
        for (const sd of [-1, 1]) {
          const zE = sd * (hw + o);
          poly('slate', [[T, ye, zE], [X1, ye, zE], [X1, ridge, 0], [T, ridge, 0]], [0, 1, sd * t]);
          poly('wood', [[T, ye - th, zE], [X1, ye - th, zE], [X1, eave - th, sd * hw], [T, eave - th, sd * hw]], [0, -1, 0]);
          poly('wood', [[T, ye - th, zE], [X1, ye - th, zE], [X1, ye, zE], [T, ye, zE]], [0, 0, sd]);
        }
        M.dressing.box(T, X1, ridge - 0.08, ridge + 0.18, -0.18, 0.18, 'xXyYzZ');
        const Ro = (hw + o) / Math.cos(step / 2);
        for (let k = 0; k < sides; k++) {
          const a0 = -Math.PI / 2 + k * step, a1 = a0 + step, am = (a0 + a1) / 2;
          const P = (a, r, y) => [X1 + Math.cos(a) * r, y, Math.sin(a) * r];
          const r0 = k === 0 ? hw + o : Ro, r1 = k === sides - 1 ? hw + o : Ro;    // (its first and last corners on the nave's eave line)
          const e0 = P(a0, r0, ye), e1 = P(a1, r1, ye);
          poly('slate', [e0, e1, [X1, ridge, 0]], [Math.cos(am), 1 / t, Math.sin(am)]);
          poly('wood', [[e0[0], ye - th, e0[2]], [e1[0], ye - th, e1[2]], P(a1, hw, eave - th), P(a0, hw, eave - th)], [0, -1, 0]);
        }
      }
      // inside: the floor, the ceiling's boards and ribs, the chancel arch's wall over the apse, the apse's ceiling,
      // the sanctuary's step, the altar, the pews
      M.inPaving.box(T, X1 + 0.5, 0, 0.04, -iw, iw, 'Y');
      {
        const segs = 10, prof = [];
        for (let i = 0; i <= segs; i++) { const z = -iw + 2 * iw * i / segs; prof.push([z, ceilAt(z)]); }
        for (let i = 0; i < segs; i++) {
          const [za, ya] = prof[i], [zb, yb] = prof[i + 1], zm = (za + zb) / 2;
          poly('timber', [[T, ya, za], [X1, ya, za], [X1, yb, zb], [T, yb, zb]], [0, -1, -zm * 0.3]);
          for (let r = 1; r < bays; r++) {                                     // a rib at each bay, under the boards
            const x = T + r * bay;
            poly('wood', [[x - 0.15, ya - 0.18, za], [x - 0.15, yb - 0.18, zb], [x + 0.15, yb - 0.18, zb], [x + 0.15, ya - 0.18, za]], [0, -1, -zm * 0.3]);
            poly('wood', [[x - 0.15, ya - 0.18, za], [x - 0.15, yb - 0.18, zb], [x - 0.15, yb, zb], [x - 0.15, ya, za]], [-1, 0, 0]);
            poly('wood', [[x + 0.15, ya - 0.18, za], [x + 0.15, yb - 0.18, zb], [x + 0.15, yb, zb], [x + 0.15, ya, za]], [1, 0, 0]);
          }
        }
        for (const sd of [-1, 1]) {                                            // a dressed cornice inside, where the barrel springs
          const z0 = sd * iw, z1 = sd * (iw - 0.18);
          poly('dressing', [[T, spring - 0.35, z1], [X1, spring - 0.35, z1], [X1, spring, z1], [T, spring, z1]], [0, 0, -sd]);
          poly('dressing', [[T, spring - 0.35, z0], [X1, spring - 0.35, z0], [X1, spring - 0.35, z1], [T, spring - 0.35, z1]], [0, -1, 0]);
        }
        // the chancel arch's wall: over the way into the apse, up to the barrel, facing the nave
        const wallShape = new THREE.Shape([[-iw, spring], ...prof.slice(1, -1).map(([z, y]) => [z, y]).reverse().reverse(), [iw, spring]].map(V2));
        M.inStone.take(new THREE.ShapeGeometry(wallShape), new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(X1, 0, 0));
        // the apse's ceiling, flat at the walls' head; its floor up a step (the sanctuary)
        const Ri = (hw - wall) / Math.cos(step / 2), ring = [];
        for (let k = 0; k <= sides; k++) ring.push(pv(k, k === 0 || k === sides ? iw : Ri));
        for (let k = 0; k < sides; k++) {
          const a = ring[k], b = ring[k + 1];
          poly('timber', [[X1, spring, 0], [a[0], spring, a[1]], [b[0], spring, b[1]]], [0, -1, 0]);
          poly('inPaving', [[X1, 0.34, 0], [a[0], 0.34, a[1]], [b[0], 0.34, b[1]]], [0, 1, 0]);
        }
        M.inPaving.box(X1 - 2.2, X1 + 0.02, 0, 0.34, -iw, iw, 'xY');
      }
      const pewX = (i) => T + 3.0 + i * 1.75;
      for (const sd of [-1, 1]) for (let i = 0; i < 9; i++) {
        const x = pewX(i), z0 = Math.min(sd * 0.9, sd * (iw - 0.7)), z1 = Math.max(sd * 0.9, sd * (iw - 0.7));
        M.wood.box(x, x + 0.5, 0.42, 0.5, z0, z1); M.wood.box(x + 0.44, x + 0.52, 0.5, 1.0, z0, z1);
        M.wood.box(x - 0.02, x + 0.54, 0.04, 1.05, z0 - 0.06, z0); M.wood.box(x - 0.02, x + 0.54, 0.04, 1.05, z1, z1 + 0.06);
      }
      M.dressing.box(X1 + 1.6, X1 + 2.6, 0.34, 1.3, -1.25, 1.25);
      M.plaster.box(X1 + 1.55, X1 + 2.65, 1.3, 1.34, -1.35, 1.35);
      // where she meets it
      const apo = hw * Math.cos(step / 2);
      const apseD = (u, v) => {
        let d = -Infinity;
        for (let k = 0; k < sides; k++) { const a = -Math.PI / 2 + (k + 0.5) * step; d = Math.max(d, (u - X1) * Math.cos(a) + v * Math.sin(a)); }
        return d;
      };
      const butt = (q) => (q < 0.55 ? eave - 1.5 : q < 1.05 ? 10 : q < 1.6 ? 5 : -Infinity);
      solid(-0.1, X1 + hw + 2, -hw - 2, hw + 2, (u, v, o) => {
        const av = Math.abs(v);
        if (u < T) {                                                           // the tower
          if (u < 0 || av > hw) return;
          const d = Math.max(Math.abs(u - T / 2), av);
          let top = towerTop;
          if (d > hw - 0.9) top += 1.18;
          else {
            let rho = 0;
            for (let k = 0; k < 8; k++) { const a = (k + 1) * Math.PI / 4; rho = Math.max(rho, (u - T / 2) * Math.cos(a) + v * Math.sin(a)); }
            const Ra = 3.0 * Math.cos(Math.PI / 8);
            if (rho < Ra) top = towerTop + spire * (1 - rho / Ra);
          }
          if (u > tw && u < T - tw && av < hw - tw) { o.push([SD, 0.04, 'paving']); o.push([hall, top, 'stone']); return; }
          if (u <= tw && av < portal.w / 2) { o.push([SD, 0.04, 'paving']); o.push([archTop(portal.w, portal.spring, 'pointed', v), top, 'stone']); return; }
          if (u >= T - tw && av < tArch.w / 2) { o.push([SD, 0.04, 'paving']); o.push([archTop(tArch.w, tArch.spring, 'pointed', v), top, 'stone']); return; }
          o.push([SD, top, 'stone']); return;
        }
        if (u >= X1) {                                                         // the apse
          const d = apseD(u, v);
          if (d > apo) {
            for (let k = 1; k < sides; k++) {
              const a = -Math.PI / 2 + k * step, r = (u - X1) * Math.cos(a) + v * Math.sin(a), x = -(u - X1) * Math.sin(a) + v * Math.cos(a);
              if (Math.abs(x) < 0.6 && r > hw - 0.3 && r < hw + 1.6) { o.push([SD, butt(r - hw), 'stone']); return; }
            }
            return;
          }
          const roof = eave + (apo - d) / apo * (ridge - eave);
          if (d > apo - wall) { o.push([SD, roof, 'roof']); return; }
          o.push([SD, 0.34, 'paving']);
          if (av < 1.25 && u > X1 + 1.6 && u < X1 + 2.6) o.push([0.34, 1.34, 'stone']);
          o.push([spring, roof, 'roof']); return;
        }
        if (av > hw) {                                                         // the nave's buttresses
          for (let i = 1; i <= bays; i++) if (Math.abs(u - (T + i * bay)) < 0.6 && av < hw + 1.6) { o.push([SD, butt(av - hw), 'stone']); return; }
          return;
        }
        const roof = eave + (hw - av) * t;
        if (av > iw) { o.push([SD, roof, 'roof']); return; }
        o.push([SD, u > X1 - 2.2 ? 0.34 : 0.04, 'paving']);
        for (let i = 0; i < 9; i++) { const x = pewX(i); if (u > x - 0.02 && u < x + 0.54 && av > 0.84 && av < iw - 0.64) o.push([0.04, 1.05, 'wood']); }
        o.push([u > X1 - 0.6 ? Math.min(ceilAt(v), spring) : ceilAt(v), roof, 'roof']);
      });
      return { ridge, X1, apex: towerTop + spire, hall };
    },

    // ---- a buttress against a wall at (x, z) (the wall's face along x), out toward side ±z: stepped back twice as it
    // rises, each step weathered by a slope of dressed stone
    buttress(x, z, sd, top) {
      const w = 0.6, steps = [[0, 5, 1.6], [5, 10, 1.05], [10, top, 0.55]];
      steps.forEach(([y0, y1, d], i) => {
        const zb = z + sd * d, next = i + 1 < steps.length ? steps[i + 1][2] : 0, zN = z + sd * next, yA = y1 - 0.45, yB = y1 + 0.25;
        M.ashlar.box(x - w, x + w, y0 === 0 ? DEEP : y0, yA, Math.min(z, zb), Math.max(z, zb), sd > 0 ? 'xXZ' : 'xXz');
        poly('dressing', [[x - w, yA, zb], [x + w, yA, zb], [x + w, yB, zN], [x - w, yB, zN]], [0, 1, sd]);
        poly('dressing', [[x - w + 0.005, yA, zb], [x - w + 0.005, yB, zN], [x - w + 0.005, yA, zN]], [-1, 0, 0]);      // (5 mm in: not in one plane with the step above)
        poly('dressing', [[x + w - 0.005, yA, zb], [x + w - 0.005, yB, zN], [x + w - 0.005, yA, zN]], [1, 0, 0]);
      });
    },

    // ---- a stone ramp rising along +x over len to rise, z 0..w; a level landing `landing` m long at its top; its open
    // side (z < 0) a retaining wall up from the ground with a parapet
    ramp({ len, rise, w, landing = 0 }) {
      const L = len + landing, yAt = (u) => (u < len ? rise * u / len : rise), pw = 0.55, ph = 1.0;
      poly('paving', [[0, 0.04, 0], [len, rise + 0.04, 0], [len, rise + 0.04, w], [0, 0.04, w]], [-rise, len, 0]);
      if (landing) M.paving.box(len, L, rise, rise + 0.04, 0, w, 'Y');
      // the retaining wall's outer face (from the ground up to the parapet's top) and the parapet's inner face
      poly('stone', [[0, DEEP, -pw], [L, DEEP, -pw], [L, rise + ph, -pw], [len, rise + ph, -pw], [0, ph, -pw]], [0, 0, -1]);
      poly('stone', [[0, 0, 0], [len, rise, 0], [len, rise + ph, 0], [0, ph, 0]], [0, 0, 1]);
      if (landing) poly('stone', [[len, rise, 0], [L, rise, 0], [L, rise + ph, 0], [len, rise + ph, 0]], [0, 0, 1]);
      poly('stone', [[0, DEEP, -pw], [0, DEEP, 0], [0, ph, 0], [0, ph, -pw]], [-1, 0, 0]);
      poly('stone', [[L, DEEP, -pw], [L, DEEP, 0], [L, rise + ph, 0], [L, rise + ph, -pw]], [1, 0, 0]);
      // the coping
      const cy = ph + 0.12;
      M.dressing.box(-0.05, 0, ph, cy, -pw - 0.05, 0.05, 'xyYzZ');
      poly('dressing', [[0, cy, -pw - 0.05], [len, rise + cy, -pw - 0.05], [len, rise + cy, 0.05], [0, cy, 0.05]], [-rise, len, 0]);
      if (landing) M.dressing.box(len, L + 0.05, rise + ph, rise + cy, -pw - 0.05, 0.05, 'XYyzZ');
      else poly('dressing', [[len, rise + ph, -pw - 0.05], [len, rise + ph, 0.05], [len, rise + cy, 0.05], [len, rise + cy, -pw - 0.05]], [1, 0, 0]);
      poly('dressing', [[0, ph, -pw - 0.05], [len, rise + ph, -pw - 0.05], [len, rise + cy, -pw - 0.05], [0, cy, -pw - 0.05]], [0, 0, -1]);
      poly('dressing', [[0, ph, 0.05], [len, rise + ph, 0.05], [len, rise + cy, 0.05], [0, cy, 0.05]], [0, 0, 1]);
      poly('dressing', [[0, ph, -pw - 0.05], [len, rise + ph, -pw - 0.05], [len, rise + ph, -pw], [0, ph, -pw]], [rise, -len, 0]);
      poly('dressing', [[0, ph, 0], [len, rise + ph, 0], [len, rise + ph, 0.05], [0, ph, 0.05]], [rise, -len, 0]);
      solid(-0.1, L, -pw - 0.1, w, (u, v, o) => {
        if (u < 0) return;
        if (v < 0) { o.push([SD, yAt(u) + cy, 'stone']); return; }
        o.push([SD, yAt(u) + 0.04, 'paving']);
      });
    },

    // ---- the well: a ring of stone and its coping, a lid of planks, two posts, a beam and its windlass, a little roof
    well() {
      const r = 1.35, ri = 0.95, h = 0.9;
      M.stone.round(0, 0, r, r, DEEP, h); M.stone.round(0, 0, ri, ri, -1.2, h, 0, Math.PI * 2, false);
      M.dressing.ring(0, 0, ri - 0.05, r + 0.08, h + 0.12, true); M.dressing.round(0, 0, r + 0.08, r + 0.08, h, h + 0.12);
      M.dressing.ring(0, 0, r, r + 0.08, h, false);
      M.water.ring(0, 0, 0, ri, -0.9, true);
      for (let i = -2; i <= 2; i++) M.wood.box(-ri + 0.05, ri - 0.05, h + 0.12, h + 0.2, i * 0.34 - 0.15, i * 0.34 + 0.15);
      for (const x of [-1.25, 1.25]) { M.wood.box(x - 0.11, x + 0.11, h + 0.12, 3.05, -0.11, 0.11); collider(x, 0, 0.25, 0, 3.1); }
      M.wood.box(-1.5, 1.5, 2.85, 3.05, -0.1, 0.1);
      M.wood.take(new THREE.CylinderGeometry(0.12, 0.12, 2.3, 10).rotateZ(Math.PI / 2).translate(0, 2.35, 0));
      kit.at({ x: -1.7, z: -0.9 }, () => gableRoof({ L: 3.4, D: 1.8, e: 3.05, pitch: 45, over: 0.12, gable: 0.15, ends: [false, false] }));
      solid(-r - 0.1, r + 0.1, -r - 0.1, r + 0.1, (u, v, o) => { if (Math.hypot(u, v) < r + 0.08) o.push([SD, h + 0.2, 'stone']); });
    },
  };
  return castle;
}
