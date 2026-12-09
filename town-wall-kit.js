// town-wall-kit.js
// The town wall's stones, made in code. The user, 10 Dec 2026, choosing what comes after the trial in plain blocks
// (town-wall.html): "กำแพงหินของจริง", the walk open all along, no stairs ("อา บรรได ออก ก็ ได้ นะ มัน ปีนได้แล้ว"), the
// wall 25 m high ("อยาก ให้กำแพง สูง กว่านี้ สัก 25 เมตร"), cannons of iron on wooden carriages.
// A late-medieval town wall in the half-timbered town's manner: calm, structural detail, no frills (docs/world-rules.md,
// *Houses and the town*). A battered base with a cordon at its top; coursed rubble; a string course under the walk; an
// open parapet of merlons (each with a slit) and embrasures under dressed copings; the walk paved in flags with a dressed
// edge on the town side. Round towers with the same base, cordon and string course, a paved platform at the top inside a
// ring of merlons. The gate a round arch of voussoirs on jambs of quoins. Garrison cannons: an iron barrel with its rings
// on a carriage of two cheeks and four trucks.
// The stone's pattern is drawn in the shader from each surface's own metres (its uv: along it and up it): courses, stones
// of their own shade, soft joints that fade before they shimmer, broad patches as a brush lays them. A stand-in until her
// textures come ("Texture เดี๋ยว เรา ทำเอง ก็ได้", docs/town-kit.md). One draw per material, one shader for the stones.
//
//   const kit = createWallKit();
//   kit.wall({ outer, inner, z0, z1, walk, talus, talusTop, parapet, merlon, gate })    a straight run along z, its outer
//                      face at x = outer toward -x; gate: { z0, z1, spring, mouth } (a round arch through it, the batter cut
//                      back mouth m either side of it, so the quoins of its jambs stand clear) or null
//   kit.tower({ x, z, r, top, foot, talus, talusTop, walk, parapet, merlon, phase })    a round tower; phase: the angle
//                      (from +x toward +z) where its ring of merlons begins (towerRing says where its embrasures fall)
//   kit.cannon({ x, y, z, yaw })                    a garrison cannon standing at (x, y, z), its muzzle toward yaw
//   kit.object()       -> THREE.Group, one mesh per material: stone, dressing, paving, iron, wood
//   towerRing(r, merlon) -> { k, a, m }: k merlons round it, a radians each with its embrasure, m of them the merlon's
// All in three.js metres: x east, z south, y up. merlon: { high, low, len, gap } (m over the walk; m along it).

import * as THREE from 'three';

// ---- the materials: the town kit's stone (assets/town: stone, dressing), the walk's flags; iron and wood
const STONES = {
  stone: { color: 0xb2aa9c, course: [0.48, 1.05, 0.09], joint: 0.05 },       // coursed rubble: the walls' and the towers' own
  dressing: { color: 0xcbc2b2, course: [0.36, 1.3, 0.05], joint: 0.035 },    // dressed stone: cordons, copings, quoins, voussoirs
  paving: { color: 0xa29b8f, course: [0.85, 0.95, 0.07], joint: 0.04 },      // flags: the walk, the towers' platforms
};
const MASONRY = /* glsl */`
uniform vec3 uCourse;            // m a course is high, m a stone is long, how much one stone's shade differs from the next
uniform float uJoint;            // m a joint is wide
float mHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float mNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mHash(i), mHash(i + vec2(1.0, 0.0)), f.x), mix(mHash(i + vec2(0.0, 1.0)), mHash(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 masonry(vec2 m, vec3 base) {
  float H = uCourse.x, row = floor(m.y / H);
  float L = uCourse.y * (0.6 + 0.8 * mHash(vec2(row, 1.7)));               // each course its own length of stone
  float u = m.x + mHash(vec2(row, 9.1)) * L;                               // and its own break
  float col = floor(u / L);
  vec2 f = vec2(fract(u / L) * L, fract(m.y / H) * H);
  float e = min(min(f.x, L - f.x), min(f.y, H - f.y));                     // m to the nearest joint
  float px = max(length(fwidth(m)), 1e-4);
  float joint = (1.0 - smoothstep(uJoint * 0.35, uJoint, e)) * (1.0 - smoothstep(uJoint * 0.5, uJoint * 2.2, px));      // (gone before it is thinner than a pixel)
  float t = mHash(vec2(col, row) + 0.37);
  vec3 c = base * (1.0 + uCourse.z * (t - 0.5) * 2.0);                       // a stone, a flat patch of its own shade
  c *= 0.93 + 0.14 * mNoise(m * 0.3);                                        // broad patches over many stones
  return mix(c, base * 0.74, joint * 0.55);
}
`;
function stoneMaterial(name) {
  const S = STONES[name];
  const mat = new THREE.MeshLambertMaterial({ color: S.color });
  mat.name = name;
  mat.defines = { USE_UV: '' };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCourse = { value: new THREE.Vector3(...S.course) };
    shader.uniforms.uJoint = { value: S.joint };
    shader.fragmentShader = MASONRY + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = masonry(vUv, diffuseColor.rgb);');
  };
  mat.customProgramCacheKey = () => 'town-wall-masonry';
  return mat;
}

// ---- making surfaces: every vertex with its normal and its uv in metres (along the surface, up it)
class Maker {
  constructor() { this.p = []; this.n = []; this.u = []; }
  vert(p, n, uv) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(uv[0], uv[1]); }
  // a flat rectangle from o, lu metres along U and lv along V (unit vectors); its face is U x V; uv from (u0, v0)
  rect(o, U, V, lu, lv, u0 = 0, v0 = 0) {
    const n = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
    const P = (a, b) => [o[0] + U[0] * a + V[0] * b, o[1] + U[1] * a + V[1] * b, o[2] + U[2] * a + V[2] * b];
    const c = [P(0, 0), P(lu, 0), P(lu, lv), P(0, lv)], t = [[u0, v0], [u0 + lu, v0], [u0 + lu, v0 + lv], [u0, v0 + lv]];
    for (const i of [0, 1, 2, 0, 2, 3]) this.vert(c[i], n, t[i]);
  }
  // a triangle (counter-clockwise seen from its face), its uvs given
  tri(a, b, c, ua, ub, uc) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1;
    for (const [p, uv] of [[a, ua], [b, ub], [c, uc]]) this.vert(p, [n[0] / l, n[1] / l, n[2] / l], uv);
  }
  // an axis-aligned box, its faces' uv in metres (up the sides; over the top and bottom)
  box(x0, x1, y0, y1, z0, z1, faces = 'xXyYzZ') {
    const X = x1 - x0, Y = y1 - y0, Z = z1 - z0;
    if (faces.includes('X')) this.rect([x1, y0, z1], [0, 0, -1], [0, 1, 0], Z, Y, -z1, y0);
    if (faces.includes('x')) this.rect([x0, y0, z0], [0, 0, 1], [0, 1, 0], Z, Y, z0, y0);
    if (faces.includes('Z')) this.rect([x0, y0, z1], [1, 0, 0], [0, 1, 0], X, Y, x0, y0);
    if (faces.includes('z')) this.rect([x1, y0, z0], [-1, 0, 0], [0, 1, 0], X, Y, -x1, y0);
    if (faces.includes('Y')) this.rect([x0, y1, z1], [1, 0, 0], [0, 0, -1], X, Z, x0, -z1);
    if (faces.includes('y')) this.rect([x0, y0, z0], [1, 0, 0], [0, 0, 1], X, Z, x0, z0);
  }
  // a prism: an outline in (x, z) stood from y0 to y1, caps and sides (sides' u: metres round the outline)
  prism(pts, y0, y1, caps = true) {
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const P = area > 0 ? pts.slice().reverse() : pts;                       // (clockwise in x, z: its sides face out)
    let s = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1e-6) continue;
      this.rect([a[0], y0, a[1]], [(b[0] - a[0]) / l, 0, (b[1] - a[1]) / l], [0, 1, 0], l, y1 - y0, s, y0);
      s += l;
    }
    if (!caps) return;
    const tris = THREE.ShapeUtils.triangulateShape(P.map(([x, z]) => new THREE.Vector2(x, z)), []);
    for (const [i, j, k] of tris) {
      const a = P[i], b = P[j], c = P[k], cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      const [q, r] = cr < 0 ? [b, c] : [c, b];                              // (its top faces up, its bottom down)
      this.tri([a[0], y1, a[1]], [q[0], y1, q[1]], [r[0], y1, r[1]], [a[0], a[1]], [q[0], q[1]], [r[0], r[1]]);
      this.tri([a[0], y0, a[1]], [r[0], y0, r[1]], [q[0], y0, q[1]], [a[0], a[1]], [r[0], r[1]], [q[0], q[1]]);
    }
  }
  // the side of a round thing: radius r0 at y0 to r1 at y1 (a batter when they differ), from angle a0 to a1, smooth round
  round(cx, cz, r0, r1, y0, y1, a0 = 0, a1 = Math.PI * 2, outward = true) {
    const k = Math.max(3, Math.ceil(Math.abs(a1 - a0) * Math.max(r0, r1) / 0.75)), rm = (r0 + r1) / 2;
    const ny = (r0 - r1), nh = (y1 - y0), nl = Math.hypot(ny, nh) || 1, s = outward ? 1 : -1;
    for (let i = 0; i < k; i++) {
      const ta = a0 + (a1 - a0) * i / k, tb = a0 + (a1 - a0) * (i + 1) / k;
      const V = (t, r, y) => [cx + Math.cos(t) * r, y, cz + Math.sin(t) * r];
      const N = (t) => [s * Math.cos(t) * nh / nl, s * ny / nl, s * Math.sin(t) * nh / nl];
      const A0 = V(ta, r0, y0), B0 = V(tb, r0, y0), A1 = V(ta, r1, y1), B1 = V(tb, r1, y1);
      const ua = [-ta * rm, y0], ub = [-tb * rm, y0], uA = [-ta * rm, y1], uB = [-tb * rm, y1];
      // (seen from outside, the angle growing runs to the left: B then A along the bottom)
      const quad = outward ? [[B0, ub, tb], [A0, ua, ta], [A1, uA, ta], [B1, uB, tb]] : [[A0, ua, ta], [B0, ub, tb], [B1, uB, tb], [A1, uA, ta]];
      for (const i2 of [0, 1, 2, 0, 2, 3]) this.vert(quad[i2][0], N(quad[i2][2]), quad[i2][1]);
    }
  }
  // a flat ring (or disc, rIn 0) at height y facing up (or down)
  ring(cx, cz, rIn, rOut, y, up = true, a0 = 0, a1 = Math.PI * 2) {
    const k = Math.max(3, Math.ceil(Math.abs(a1 - a0) * rOut / 0.75));
    for (let i = 0; i < k; i++) {
      const ta = a0 + (a1 - a0) * i / k, tb = a0 + (a1 - a0) * (i + 1) / k;
      const p = (t, r) => [cx + Math.cos(t) * r, y, cz + Math.sin(t) * r], uv = (q) => [q[0], q[2]];
      const oa = p(ta, rOut), ob = p(tb, rOut), ia = p(ta, rIn), ib = p(tb, rIn);
      // (seen from above, with z down the page, the angle growing turns clockwise)
      if (up) { this.tri(oa, ia, ob, uv(oa), uv(ia), uv(ob)); if (rIn > 0) this.tri(ia, ib, ob, uv(ia), uv(ib), uv(ob)); }
      else { this.tri(oa, ob, ia, uv(oa), uv(ob), uv(ia)); if (rIn > 0) this.tri(ia, ob, ib, uv(ia), uv(ob), uv(ib)); }
    }
  }
  // a geometry made elsewhere (position, normal, uv), moved by m
  take(g, m) {
    const h = g.index ? g.toNonIndexed() : g;
    if (m) h.applyMatrix4(m);
    const P = h.attributes.position, N = h.attributes.normal, U = h.attributes.uv;
    for (let i = 0; i < P.count; i++) this.vert([P.getX(i), P.getY(i), P.getZ(i)], [N.getX(i), N.getY(i), N.getZ(i)], U ? [U.getX(i), U.getY(i)] : [0, 0]);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    return g;
  }
}

export function towerRing(r, merlon) {
  const step = merlon.len + merlon.gap, k = Math.max(4, Math.round(2 * Math.PI * r / step)), a = 2 * Math.PI / k;
  return { k, a, m: a * merlon.len / step };
}

export function createWallKit() {
  const M = { stone: new Maker(), dressing: new Maker(), paving: new Maker(), iron: new Maker(), wood: new Maker() };
  const DEEP = -5;                                                           // m: where what stands in the ground begins

  // ---- a parapet's piece along z on a wall: a merlon (a slit through it) or an embrasure, a dressed coping on each
  const parapetPiece = (x0, x1, y, z0, z1, high, isMerlon) => {
    const cap = 0.22, over = 0.05, top = y + high;
    if (isMerlon && z1 - z0 > 0.9) {
      const zc = (z0 + z1) / 2, w = 0.06, s0 = y + 0.45, s1 = top - cap - 0.3;      // the slit: 12 cm, from 45 cm over the walk
      M.stone.box(x0, x1, y, s0, z0, z1);
      M.stone.box(x0, x1, s0, s1, z0, zc - w, 'xXzZ'); M.stone.box(x0, x1, s0, s1, zc + w, z1, 'xXzZ');
      M.stone.box(x0, x1, s1, top - cap, z0, z1, 'xXyzZ');
    } else M.stone.box(x0, x1, y, top - cap, z0, z1, 'xXzZ');
    M.dressing.box(x0 - over, x1 + over, top - cap, top, z0, z1);
  };

  const kit = {
    // a straight run of wall
    wall({ outer, inner, z0, z1, walk, talus, talusTop, parapet, merlon, gate = null }) {
      const pave = 0.1, P1 = outer + parapet, step = merlon.len + merlon.gap, mouth = gate ? (gate.mouth || 0) : 0;
      const runs = gate ? [[z0, gate.z0 - mouth], [gate.z1 + mouth, z1]] : [[z0, z1]];      // (the batter and its cordon cut back round the gate)
      const gw = 1.6;                                                         // m of wall either side of the arch in its slab
      // the body: up to the walk's flags, the gate's slab with its arch through it
      for (const [a, b] of gate ? [[z0, gate.z0 - gw], [gate.z1 + gw, z1]] : runs) M.stone.box(outer, inner, DEEP, walk - pave, a, b, 'xXy');
      if (gate) kit.gateSlab({ outer, inner, walk: walk - pave, talus, talusTop, ...gate, gw });
      // the batter: from the field up to the cordon, the gate's passage through it
      for (const [a, b] of runs) {
        const s = Math.hypot(talus, talusTop);
        M.stone.rect([outer - talus, 0, a], [0, 0, 1], [talus / s, talusTop / s, 0], b - a, s, a, 0);
        M.stone.box(outer - talus, outer, DEEP, 0, a, b, 'x');                 // (its foot, where the field falls away)
      }
      if (gate) for (const [zz, dir] of [[gate.z0 - mouth, 1], [gate.z1 + mouth, -1]]) {      // the batter's sides at the gate's mouth
        const A = [outer - talus, 0, zz], B = [outer, 0, zz], C = [outer, talusTop, zz];
        if (dir > 0) M.stone.tri(A, B, C, [outer - talus, 0], [outer, 0], [outer, talusTop]);
        else M.stone.tri(A, C, B, [outer - talus, 0], [outer, talusTop], [outer, 0]);
      }
      // the cordon at the batter's top and the string course under the walk, along the outer face
      for (const [a, b] of runs) M.dressing.box(outer - 0.24, outer, talusTop - 0.16, talusTop + 0.16, a + (a > z0 ? 0.03 : 0), b - (b < z1 ? 0.03 : 0), 'xyYzZ');      // (its ends just short of the batter's cut: not in one plane with it)
      M.dressing.box(outer - 0.16, outer, walk - 0.75, walk - 0.45, z0, z1, 'xyYzZ');
      // the walk: flags, and a dressed edge on the town side
      M.paving.box(P1, inner - 0.36, walk - pave, walk, z0, z1, 'Y');
      M.dressing.box(inner - 0.36, inner + 0.03, walk - pave, walk + 0.03, z0, z1, 'XYzZ');
      // the parapet, open all along
      for (let s = 0; s < z1 - z0 - 1e-6; s += step) {
        const za = z0 + s, zm = Math.min(z1, za + merlon.len), zb = Math.min(z1, za + step);
        parapetPiece(outer, P1, walk - pave, za, zm, merlon.high + pave, true);
        if (zb > zm) parapetPiece(outer, P1, walk - pave, zm, zb, merlon.low + pave, false);
      }
    },

    // the slab of wall the gate's arch goes through (its two faces, the vault, the jambs' quoins, the voussoirs)
    gateSlab({ outer, inner, walk, talus, talusTop, z0, z1, spring, gw }) {
      const r = (z1 - z0) / 2, zc = (z0 + z1) / 2;
      const s = new THREE.Shape();
      s.moveTo(-r - gw, DEEP); s.lineTo(r + gw, DEEP); s.lineTo(r + gw, walk); s.lineTo(-r - gw, walk); s.lineTo(-r - gw, DEEP);
      const hole = new THREE.Path();
      hole.moveTo(-r, 0); hole.lineTo(-r, spring); hole.absarc(0, spring, r, Math.PI, 0, true); hole.lineTo(r, 0); hole.lineTo(-r, 0);
      s.holes.push(hole);
      const slab = new THREE.ExtrudeGeometry(s, { depth: inner - outer, bevelEnabled: false, curveSegments: 28 });
      M.stone.take(slab, new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(inner, 0, zc));
      // voussoirs round the arch and quoins up its jambs, on both faces, a little proud of them
      const N = 17, gap = 0.016, depth = 0.14, ring = 0.8;
      for (const [x, ry] of [[outer, -Math.PI / 2], [inner, Math.PI / 2]]) {
        const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, zc);
        for (let i = 0; i < N; i++) {
          const ta = Math.PI - i * Math.PI / N - gap, tb = Math.PI - (i + 1) * Math.PI / N + gap;
          const out = ring + (i % 2 ? 0.0 : 0.18);                                // (long and short, as they were laid)
          const v = new THREE.Shape([
            new THREE.Vector2(Math.cos(ta) * r, spring + Math.sin(ta) * r), new THREE.Vector2(Math.cos(ta) * (r + out), spring + Math.sin(ta) * (r + out)),
            new THREE.Vector2(Math.cos(tb) * (r + out), spring + Math.sin(tb) * (r + out)), new THREE.Vector2(Math.cos(tb) * r, spring + Math.sin(tb) * r)]);
          M.dressing.take(new THREE.ExtrudeGeometry(v, { depth, bevelEnabled: false }), m);
        }
        for (let j = 0, y = 0; y < spring - 0.05; j++) {
          const h = Math.min(0.6, spring - y), w = j % 2 ? 0.55 : 0.85;
          for (const side of [-1, 1]) {
            const q = new THREE.Shape([new THREE.Vector2(side * r, y + 0.01), new THREE.Vector2(side * (r + w), y + 0.01),
              new THREE.Vector2(side * (r + w), y + h - 0.01), new THREE.Vector2(side * r, y + h - 0.01)]);
            M.dressing.take(new THREE.ExtrudeGeometry(q, { depth, bevelEnabled: false }), m);
          }
          y += h;
        }
      }
    },

    // a round tower
    tower({ x, z, r, top, foot = 0, talus, talusTop, walk, parapet, merlon, phase = 0 }) {
      const rAt = (y) => r + talus * (talusTop - y) / talusTop, rf = rAt(foot);
      M.stone.round(x, z, rf, rf, DEEP, foot);                               // (under the batter's foot, where the field falls away)
      M.stone.round(x, z, rf, r, foot, talusTop);                            // the batter
      M.stone.round(x, z, r, r, talusTop, top);
      M.dressing.round(x, z, r + 0.24, r + 0.24, talusTop - 0.16, talusTop + 0.16);      // the cordon
      M.dressing.ring(x, z, r, r + 0.24, talusTop + 0.16, true); M.dressing.ring(x, z, r, r + 0.24, talusTop - 0.16, false);
      M.dressing.round(x, z, r + 0.16, r + 0.16, walk - 0.75, walk - 0.45);  // the string course, level with the wall's
      M.dressing.ring(x, z, r, r + 0.16, walk - 0.45, true); M.dressing.ring(x, z, r, r + 0.16, walk - 0.75, false);
      M.paving.ring(x, z, 0, r - parapet, top, true);                        // the platform
      // the ring of merlons and embrasures, copings over them
      const { k, a, m } = towerRing(r, merlon), rin = r - parapet;
      const sector = (t0, t1, r0, r1, y0, y1, mk) => {
        const pts = [], n = Math.max(2, Math.ceil((t1 - t0) * r1 / 0.4));
        for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n; pts.push([x + Math.cos(t) * r1, z + Math.sin(t) * r1]); }
        for (let i = n; i >= 0; i--) { const t = t0 + (t1 - t0) * i / n; pts.push([x + Math.cos(t) * r0, z + Math.sin(t) * r0]); }
        mk.prism(pts, y0, y1);
      };
      for (let i = 0; i < k; i++) {
        const t0 = phase + i * a, tm = t0 + m, t1 = t0 + a, cap = 0.22, slit = 0.12 / r;
        const hi = top + merlon.high, lo = top + merlon.low, tc = (t0 + tm) / 2;
        sector(t0, tc - slit / 2, rin, r, top, hi - cap, M.stone); sector(tc + slit / 2, tm, rin, r, top, hi - cap, M.stone);
        sector(tc - slit / 2, tc + slit / 2, rin, r, top, top + 0.45, M.stone); sector(tc - slit / 2, tc + slit / 2, rin, r, hi - cap - 0.3, hi - cap, M.stone);
        sector(t0, tm, rin - 0.05, r + 0.05, hi - cap, hi, M.dressing);
        sector(tm, t1, rin, r, top, lo - cap, M.stone);
        sector(tm, t1, rin - 0.05, r + 0.05, lo - cap, lo, M.dressing);
      }
    },

    // a garrison cannon: its barrel of iron with its rings, its carriage of two cheeks on four trucks
    cannon({ x, y, z, yaw }) {
      const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
      const put = (mk, g) => mk.take(g, m);
      const axisZ = (g) => { g.rotateX(Math.PI / 2); return g; };
      const ironRound = (r0, r1, len, zc) => { const g = axisZ(new THREE.CylinderGeometry(r1, r0, len, 18, 1)); g.translate(0, 0.86, zc); return g; };
      put(M.iron, ironRound(0.27, 0.2, 2.3, 0.35));                           // the barrel, breech to muzzle (+z)
      for (const [zc, rr] of [[-0.55, 0.3], [0.05, 0.27], [1.42, 0.25]]) put(M.iron, ironRound(rr, rr, 0.1, zc));   // its rings and its swell
      { const g = new THREE.SphereGeometry(0.27, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); g.rotateX(-Math.PI / 2); g.translate(0, 0.86, -0.8); put(M.iron, g); }   // the breech
      { const g = new THREE.SphereGeometry(0.09, 10, 8); g.translate(0, 0.86, -1.1); put(M.iron, g); }      // the cascabel
      { const g = new THREE.CylinderGeometry(0.07, 0.07, 0.8, 10); g.rotateZ(Math.PI / 2); g.translate(0, 0.86, -0.05); put(M.iron, g); }   // the trunnions
      for (const sx of [-0.29, 0.29]) {                                       // the cheeks: stepped up toward the trunnions
        const s = new THREE.Shape([new THREE.Vector2(-1.0, 0.3), new THREE.Vector2(0.55, 0.3), new THREE.Vector2(0.55, 0.82), new THREE.Vector2(0.15, 0.82),
          new THREE.Vector2(-0.2, 0.66), new THREE.Vector2(-0.55, 0.62), new THREE.Vector2(-1.0, 0.45)]);
        const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false });
        g.rotateY(-Math.PI / 2); g.translate(sx + 0.06, 0, 0);                // (shape: z along, y up; 12 cm thick across x)
        put(M.wood, g);
      }
      const bx = new Maker(); bx.box(-0.29, 0.29, 0.34, 0.44, 0.25, 0.5); bx.box(-0.29, 0.29, 0.34, 0.44, -0.9, -0.65);      // the transoms
      bx.box(-0.42, 0.42, 0.2, 0.32, 0.3, 0.46); bx.box(-0.42, 0.42, 0.2, 0.32, -0.86, -0.7);                                 // the axletrees
      put(M.wood, bx.geometry());
      for (const sx of [-0.45, 0.45]) for (const sz of [0.38, -0.78]) {      // the trucks
        const g = new THREE.CylinderGeometry(0.2, 0.2, 0.1, 16); g.rotateZ(Math.PI / 2); g.translate(sx, 0.2, sz); put(M.wood, g);
      }
    },

    object() {
      const group = new THREE.Group();
      group.name = 'town-wall';
      const mats = {
        stone: stoneMaterial('stone'), dressing: stoneMaterial('dressing'), paving: stoneMaterial('paving'),
        iron: new THREE.MeshLambertMaterial({ color: 0x34363a }), wood: new THREE.MeshLambertMaterial({ color: 0x7a5a3b }),
      };
      for (const [name, mk] of Object.entries(M)) {
        if (!mk.p.length) continue;
        const mesh = new THREE.Mesh(mk.geometry(), mats[name]);
        mesh.name = name; mesh.castShadow = true; mesh.receiveShadow = true;
        group.add(mesh);
      }
      return group;
    },
  };
  return kit;
}
