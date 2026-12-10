// district-smithy.js
// The medieval blacksmith & forge of the guild's quarter, the third of the districts' own buildings (the user,
// 10 Dec 2026: of the smithy and a noble's house left after the inn she chose "โรงตีเหล็ก" next, placed on the west side
// of the guild-and-inn square in town-guild.html, matching town-city.html's artisan district pattern). Built in the town's
// Central-European 1450-1700 masonry & half-timbered rules (docs/world-rules.md, *Houses and the town*) on town-wall-kit.js?v=7,
// castle-kit.js?v=3, and district-kit.js?v=2 (borrowing stick, put, at, insideFace, storey, jetty, lantern, flame, barrel).
//
// THE SMITHY (4 connected zones):
//   1. Open-Front Forge Porch (u 0..7.4, v 0..10.5, floor y 0.12): timber front posts & eave braces, steep tileBrown lean-to
//      roof pierced by a tall stone chimney stack (14.4 m), blazing forge hearth (hot coals, animated flames, splayed hood),
//      double leather bellows with rocker lever, anvil on iron-banded oak stump, water quench trough, treadle grindstone,
//      tool rack & ingot stack, wrought-iron hanging anvil sign, and wide 2.2 m arched passage into the shop.
//   2. Walk-in Weapon & Armor Shop (u 7.4..16.0, v 0..10.5, floor y 0.18): stone ground floor with double open oak doors,
//      counter with displayed blades & ledger, weapon racks (swords & polearms), two knight armor stands, wall shields,
//      hanging lantern, and rear door opening into the coal yard.
//   3. Walkable Upper Storey (+3.80 m): 20-step exterior oak staircase along the forge's back up onto a covered timber gallery,
//      open 1.45 m doorway into the half-timbered Master Smith's Room & Storage Loft (bed, desk w/ candle & blueprints, chest,
//      material racks with steel billets, leather rolls & crates) under a steep tileBrown gable roof (ridge ~12.6 m).
//   4. Paved Rear Coal & Cart Yard (u 0..16.0, v 10.5..24.0, floor y 0.03): stone yard walls with open 2.8 m rear gate, covered
//      charcoal & ore shed (coal heaps, firewood, barrels), spoked delivery cart, charcoal wheelbarrow, and spare iron rims.
//
//   const smithies = createSmithyKit(kit, castle, district);
//   kit.at({ x, y, z, yaw }, () => smithy = smithies.smithy({ plaster, roof, shutters, shedRoof, seed }));
//   smithy returns { W, lot, floor, ridge, eave, lamps: [[x, y, z, strength]], spots: { forge, shop, loft, yard, door }, paved }

import * as THREE from 'three';

const TAN = (deg) => Math.tan(deg * Math.PI / 180);
const V2 = ([a, b]) => new THREE.Vector2(a, b);
const ROT_OUT = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
const rng = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

export const SMITHY = {
  W: 16.0, D: 10.5, lot: 24.0, t: 0.6,
  forgeX1: 7.4, shopX0: 8.0,
  ground: 3.8, storey: 2.9, jetty: 0.38, pitch: 52,
  forgeFloor: 0.12, floor: 0.18,
  shopDoor: { x: 11.7, w: 1.8, spring: 2.15 },
  backDoor: { x: 11.7, w: 1.4, spring: 2.0 },
  arch: { z: 5.8, w: 2.2, spring: 2.25 },
  stair: { u0: 1.8, u1: 7.6, v0: 10.5, v1: 11.9, n: 20 },
  gallery: { u0: 7.6, u1: 15.6, v0: 10.5, v1: 12.1 },
  roomDoor: { u: 10.2, w: 1.45, h: 2.15 },
  shed: { u0: 0.45, u1: 6.4, v0: 18.0, v1: 23.4 },
};

export function createSmithyKit(kit, castle, district) {
  const M = kit.M, { solid, collider } = kit, SD = kit.SOLID_DEEP, DEEP = kit.DEEP;
  const { face, surround, beam, poly, side, archOutline, archTop, timberStorey } = castle;
  const { stick, put, at, insideFace, storey, jetty, lantern, flame, barrel } = district;

  function reveal(h, d0, d1, mk) {
    const o = archOutline(h.w, h.y0, h.spring, h.kind || 'flat').map(([a, b]) => [a + h.z, b]);
    for (let k = 0; k < o.length; k++) {
      const [za, ya] = o[k], [zb, yb] = o[(k + 1) % o.length];
      const A0 = [d0, ya, za], B0 = [d0, yb, zb], A1 = [d1, ya, za], B1 = [d1, yb, zb];
      const uv = Math.abs(yb - ya) > Math.abs(zb - za) ? (p) => [p[0], p[1]] : (p) => [p[0], p[2]];
      M[mk].tri(A0, B0, A1, uv(A0), uv(B0), uv(A1));
      M[mk].tri(B0, B1, A1, uv(B0), uv(B1), uv(A1));
    }
  }
  const pane = (h) => new THREE.ShapeGeometry(new THREE.Shape(archOutline(h.w, h.y0, h.spring, h.kind || 'flat').map(([a, b]) => V2([a + h.z, b]))));

  function openLeaf({ hinge: [hx, hz], into: [ix, iz], w, y0, spring = 0, arch = w / 2, flat = null, mk = 'hallWood' }) {
    const R = arch, top = (s) => (flat !== null ? flat : spring + Math.sqrt(Math.max(0, R * R - (R - s) * (R - s))));
    const sh = new THREE.Shape([V2([0, y0 + 0.01]), V2([w - 0.02, y0 + 0.01])]);
    for (let i = 12; i >= 0; i--) { const s = (w - 0.02) * i / 12; sh.lineTo(s, top(s) - 0.03); }
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(ix, 0, iz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-iz, 0, ix)).setPosition(hx, 0, hz);
    put(mk, new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false, curveSegments: 1 }), m);
    const P = (s, y, d) => [hx + ix * s - iz * d, y, hz + iz * s + ix * d];
    for (const y of [y0 + 0.45, y0 + 1.55]) for (const d of [-0.008, 0.088]) stick('iron', P(0.05, y, d), P(w * 0.78, y, d), 0.014, 0.07);
  }

  function innerFaceBounds({ z0, z1, y0, y1, t, mk, holes = [] }) {
    const shape = new THREE.Shape([[z0, y0], [z1, y0], [z1, y1], [z0, y1]].map(V2));
    for (const h of holes) {
      if (h.z - h.w / 2 < z0 + 0.01 || h.z + h.w / 2 > z1 - 0.01) continue;
      shape.holes.push(new THREE.Path(archOutline(h.w, h.y0, h.spring, h.kind || 'flat').map(([a, b]) => V2([a + h.z, b]))));
    }
    M[mk].take(new THREE.ShapeGeometry(shape), ROT_OUT.clone().setPosition(t, 0, 0), true);
  }

  // ---- forged broadsword placed along local Y (from hilt bottom 0 to tip H), centered at origin
  function swordAt(m, L = 1.02) {
    put('leather', new THREE.CylinderGeometry(0.018, 0.02, 0.16, 6), at(0, 0.10, 0).premultiply(m));
    put('iron', new THREE.BoxGeometry(0.24, 0.035, 0.04), at(0, 0.20, 0).premultiply(m));
    put('iron', new THREE.SphereGeometry(0.03, 6, 6), at(0, 0.01, 0).premultiply(m));
    put('steel', new THREE.BoxGeometry(0.055, L - 0.22, 0.016), at(0, 0.22 + (L - 0.22) * 0.5, 0).premultiply(m));
  }

  // ---- knight armor stand standing on (x, y, z), facing angle ry
  function armorStand(x, y, z, ry = 0) {
    const m = at(x, y, z, ry);
    put('hallTimber', new THREE.CylinderGeometry(0.18, 0.22, 0.08, 12), at(0, 0.04, 0).premultiply(m));
    put('hallTimber', new THREE.CylinderGeometry(0.04, 0.05, 1.56, 8), at(0, 0.82, 0).premultiply(m));
    put('hallTimber', new THREE.BoxGeometry(0.58, 0.05, 0.05), at(0, 1.38, 0).premultiply(m));
    put('steel', new THREE.CylinderGeometry(0.22, 0.18, 0.52, 10), at(0, 1.16, 0).premultiply(m));
    for (const sd of [-1, 1]) put('steel', new THREE.SphereGeometry(0.11, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.6), at(sd * 0.26, 1.40, 0).premultiply(m));
    put('steel', new THREE.CylinderGeometry(0.11, 0.13, 0.25, 10), at(0, 1.62, 0).premultiply(m));
    put('steel', new THREE.SphereGeometry(0.115, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), at(0, 1.74, 0).premultiply(m));
    // tilted heater shield braced at side
    const sm = at(-0.24, 0.72, 0.14, 0.28).premultiply(m);
    put('leather', new THREE.BoxGeometry(0.04, 0.62, 0.44), sm);
    put('steel', new THREE.BoxGeometry(0.05, 0.08, 0.36), sm);
    collider(x, z, 0.32, y, y + 1.85);
  }

  // ---- spoked cart wheel in x = xc plane (radius R)
  function wheel(xc, y, z, R) {
    put('wood', new THREE.TorusGeometry(R - 0.04, 0.042, 6, 24).rotateY(Math.PI / 2), at(xc, y, z));
    put('iron', new THREE.TorusGeometry(R - 0.004, 0.016, 4, 24).rotateY(Math.PI / 2), at(xc, y, z));
    put('wood', new THREE.CylinderGeometry(0.09, 0.09, 0.18, 10).rotateZ(Math.PI / 2), at(xc, y, z));
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      stick('wood', [xc, y + Math.sin(a) * 0.09, z + Math.cos(a) * 0.09], [xc, y + Math.sin(a) * (R - 0.06), z + Math.cos(a) * (R - 0.06)], 0.04, 0.03);
    }
  }

  function smithy({ plaster = 'plasterOchre', roof = 'tileBrown', shutters = 'shutterRed', shedRoof = 'tileBrown', seed = 9 } = {}) {
    const S = SMITHY, { W, D, t, forgeX1: fx, shopX0: sx0, ground: G, jetty: j } = S;
    const F0 = S.floor, Ff = S.forgeFloor, sTop = G + S.storey, tP = TAN(S.pitch);
    const Dr = D + j;
    const r = rng(seed), lamps = [], spots = {};

    // ======== 1. OPEN-FRONT FORGE PORCH (u 0..7.4, v 0..10.5, floor y 0.12)
    M.paving.box(0.6, fx, -0.2, Ff, 0, D, 'Y');
    M.dressing.box(0.6, fx, -0.1, Ff, -0.45, 0, 'YzxX');
    solid(0.6, fx, -0.45, 0, (u, v, o) => o.push([SD, Ff, 'stone']));

    // Outer North stone wall of Forge (u 0..0.6, v 0..10.5, y DEEP..3.8) + plinth & corner quoins
    side([0, 0], [0, D], [-1, 0], (L) => {
      const win = { z: L / 2, w: 0.9, y0: 1.5, spring: 2.5, kind: 'flat', depth: 0.25 };
      face({ L, y0: DEEP, y1: G, out: 'stone', holes: [win], reveal: 'dressing' });
      surround(win, 0.16, 0.05);
      M.dressing.box(-0.06, 0, -0.1, 0.48, 0, L, 'xYz');
    });
    M.stone.box(0, 0.6, DEEP, G, -0.001, 0, 'z');
    M.stone.box(0, 0.6, DEEP, G, D, D + 0.001, 'Z');
    side([0.6, 0], [0.6, D], [1, 0], (L) => face({ L, y0: 0, y1: G, out: 'stone' }));
    // Front North & South corner quoins (u 0 and u W at v 0)
    for (const [cx, su] of [[0, 1], [W, -1]]) {
      for (let i = 0, y = 0.5; y + 0.44 < G - 0.05; i++, y += 0.5) {
        const la = i % 2 ? 0.42 : 0.78, lb = i % 2 ? 0.78 : 0.42;
        const x0 = Math.min(cx - su * 0.03, cx + su * la), x1 = Math.max(cx - su * 0.03, cx + su * la);
        M.dressing.box(x0, x1, y, y + 0.44, -0.03, lb, (su > 0 ? 'x' : 'X') + 'zyY' + (su > 0 ? 'X' : 'x') + 'Z');
      }
    }

    // Timber posts & front eave plate for Open Forge Porch
    for (const u of [0.80, 3.8, 7.1]) {
      M.dressing.box(u - 0.17, u + 0.17, -0.05, 0.30, 0.02, 0.36, 'xXzZY');
      M.timber.box(u - 0.12, u + 0.12, 0.30, 3.25, 0.07, 0.31, 'xXzZ');
      collider(u, 0.19, 0.22, 0, 3.4);
    }
    M.timber.box(0.61, fx - 0.01, 3.25, 3.52, 0.04, 0.34, 'xXyYzZ');
    for (const u of [0.92, 3.68, 3.92, 6.98]) {
      const sd = (u === 0.92 || u === 3.92) ? 1 : -1;
      stick('timber', [u - sd * 0.02, 2.55, 0.19], [u + sd * 0.65, 3.25, 0.19], 0.11, 0.12);
    }
    // Rear timber beam across forge back (v = D - 0.28..D, supporting forge rafters)
    for (const u of [0.80, 3.8]) {
      M.dressing.box(u - 0.16, u + 0.16, -0.05, 0.26, D - 0.32, D - 0.01, 'xXzZY');
      M.timber.box(u - 0.11, u + 0.11, 0.26, 3.25, D - 0.27, D - 0.05, 'xXzZ');
      if (u > 1) collider(u, D - 0.16, 0.2, 0, 3.3);
    }

    // Lean-to Forge Roof (slopes u = -0.35, y = 3.28 up to u = 7.39, y = 6.22; overhang v = -0.4..10.55)
    {
      const ua = -0.35, ub = 7.39, ya = 3.28, yb = 6.22, va = -0.4, vb = 10.55, th = 0.16;
      const dx = ub - ua, dy = yb - ya, nl = Math.hypot(dx, dy);
      poly(roof, [[ua, ya, va], [ua, ya, vb], [ub, yb, vb], [ub, yb, va]], [-dy / nl, dx / nl, 0]);
      poly('wood', [[ua, ya - th, va], [ua, ya - th, vb], [ua, ya, vb], [ua, ya, va]], [-1, 0, 0]);
      poly('wood', [[ua, ya - th, va], [ua, ya - th, vb], [0, ya - th + (0 - ua) * dy / dx, vb], [0, ya - th + (0 - ua) * dy / dx, va]], [0, -1, 0]);
      poly('wood', [[0, ya - th + (0 - ua) * dy / dx, vb], [0, ya - th + (0 - ua) * dy / dx, va], [ub, yb - th, va], [ub, yb - th, vb]], [dy / nl, -dx / nl, 0]);
      for (const [vz, sz] of [[va, -1], [vb, 1]]) poly('wood', [[ua, ya - th, vz], [ub, yb - th, vz], [ub, yb, vz], [ua, ya, vz]], [0, 0, sz]);
      for (let v = 1.2; v <= D - 0.6; v += 1.65) stick('timber', [0.05, ya + (0.05 - ua) * dy / dx - 0.14, v], [ub - 0.05, yb - 0.14, v], 0.12, 0.14);
    }

    // Tall Masonry Forge Chimney Stack (u 0.62..2.25, v 4.2..7.4) + Forge Hearth, Fire, & Splayed Hood
    {
      const cu0 = 0.62, cu1 = 2.25, cv0 = 4.2, cv1 = 7.4, chTop = 14.2;
      // Stone hearth jambs & bench
      for (const [za, zb] of [[cv0, cv0 + 0.55], [cv1 - 0.55, cv1]]) M.stone.box(cu0, cu1, Ff, 1.85, za, zb, 'XYzZ');
      M.stone.box(cu0, cu1 + 0.18, Ff, 0.96, cv0, cv1, 'XYzZ');
      // Tapered chimney breast rising into tall square stack
      poly('stone', [[cu1, 1.85, cv0], [cu1, 1.85, cv1], [cu1 - 0.45, G, cv1 - 0.3], [cu1 - 0.45, G, cv0 + 0.3]], [1, 0.25, 0]);
      poly('stone', [[cu0, 1.85, cv0], [cu1, 1.85, cv0], [cu1 - 0.45, G, cv0 + 0.3], [cu0, G, cv0 + 0.3]], [0, 0.15, -1]);
      poly('stone', [[cu1, 1.85, cv1], [cu0, 1.85, cv1], [cu0, G, cv1 - 0.3], [cu1 - 0.45, G, cv1 - 0.3]], [0, 0.15, 1]);
      M.stone.box(cu0, cu1 - 0.45, G, chTop, cv0 + 0.3, cv1 - 0.3, 'xXzZ');
      M.dressing.box(cu0 - 0.12, cu1 - 0.33, chTop, chTop + 0.24, cv0 + 0.18, cv1 - 0.18, 'xXyYzZ');
      M.iron.box(cu0 + 0.1, cu1 - 0.55, chTop + 0.20, chTop + 0.25, cv0 + 0.45, cv1 - 0.45, 'Y');
      // Firebed, coals (glow), flames, iron hood & bellows tuyere
      M.iron.box(cu0, 1.45, 0.96, 1.85, cv0 + 0.55, cv1 - 0.55, 'X');
      M.iron.box(1.45, cu1 + 0.12, 0.96, 1.04, cv0 + 0.55, cv1 - 0.55, 'XYzZ');
      M.glow.box(1.48, cu1 + 0.02, 1.04, 1.12, cv0 + 0.85, cv1 - 0.85, 'Y');
      // Glowing steel bar heated inside coals + iron tongs handle
      M.steel.box(1.52, 2.15, 1.10, 1.16, 5.75, 5.83, 'XyYzZ');
      M.glow.box(1.40, 1.72, 1.11, 1.17, 5.74, 5.84, 'Y');
      for (const [dv, fh] of [[-0.42, 0.48], [-0.12, 0.68], [0.16, 0.62], [0.42, 0.44], [0.0, 0.38]]) {
        flame(1.75 + (dv > 0 ? -0.08 : 0.06), 1.12, 5.8 + dv, fh);
      }
      // Splayed dark iron forge hood catching sparks (y = 1.85..2.02)
      M.iron.box(cu0, cu1 + 0.18, 1.85, 2.02, cv0 - 0.04, cv1 + 0.04, 'xXyYzZ');
      solid(cu0, cu1 + 0.18, cv0, cv1, (u, v, o) => o.push([SD, chTop + 0.24, 'stone']));
      lamps.push([2.55, 1.45, 5.8, 2.4]);
    }

    // Double Leather Bellows next to Hearth (u 0.7..2.1, v 2.0..4.1)
    {
      for (const [vx0, vx1] of [[2.15, 3.85]]) {
        for (const z of [2.25, 3.75]) {
          M.timber.box(0.85, 1.95, Ff, Ff + 0.95, z - 0.08, z + 0.08, 'xXzZ');
        }
        void vx0; void vx1;
      }
      M.wood.box(0.75, 2.05, 1.05, 1.13, 2.20, 3.90, 'xXyYzZ');
      poly('leather', [[0.82, 1.13, 2.35], [1.98, 1.13, 2.35], [1.95, 1.62, 3.80], [0.85, 1.62, 3.80]], [0, 1, -0.3]);
      poly('leather', [[0.82, 1.13, 2.35], [0.85, 1.62, 3.80], [0.82, 1.13, 3.80]], [-1, 0, 0]);
      poly('leather', [[1.98, 1.13, 2.35], [1.98, 1.13, 3.80], [1.95, 1.62, 3.80]], [1, 0, 0]);
      poly('leather', [[0.85, 1.62, 3.80], [1.95, 1.62, 3.80], [1.98, 1.13, 3.80], [0.82, 1.13, 3.80]], [0, 0.3, 1]);
      M.wood.box(0.82, 1.98, 1.60, 1.67, 2.25, 3.82, 'xXyYzZ');
      // Tuyere iron nozzle into forge & overhead rocking pump beam
      M.iron.box(1.32, 1.50, 1.14, 1.32, 3.82, 4.25, 'xXyY');
      M.timber.box(1.34, 1.48, 2.45, 2.57, 2.4, 4.0, 'xXyYzZ');
      stick('iron', [1.41, 2.45, 2.5], [1.41, 1.67, 2.5], 0.025);
      stick('iron', [1.41, 2.45, 3.8], [2.45, 1.45, 3.8], 0.02);
      solid(0.75, 2.05, 2.20, 3.90, (u, v, o) => o.push([SD, 1.67, 'wood']));
    }

    // Master Anvil on Iron-Banded Oak Stump (u = 4.1, v = 5.4)
    {
      const ax = 4.1, az = 5.4;
      put('wood', new THREE.CylinderGeometry(0.32, 0.36, 0.62, 12), at(ax, Ff + 0.31, az));
      for (const hy of [0.16, 0.48]) put('iron', new THREE.CylinderGeometry(0.355, 0.355, 0.045, 12, 1, true), at(ax, Ff + hy, az));
      const ay = Ff + 0.62;
      M.iron.box(ax - 0.22, ax + 0.22, ay, ay + 0.10, az - 0.32, az + 0.32, 'xXyYzZ');
      M.iron.box(ax - 0.13, ax + 0.13, ay + 0.10, ay + 0.24, az - 0.18, az + 0.18, 'xXzZ');
      M.steel.box(ax - 0.16, ax + 0.16, ay + 0.24, ay + 0.42, az - 0.34, az + 0.24, 'xXyYzZ');
      put('steel', new THREE.ConeGeometry(0.11, 0.34, 8).rotateX(Math.PI / 2), at(ax, ay + 0.34, az + 0.40));
      // Forging hammer resting on anvil
      M.timber.box(ax - 0.02, ax + 0.02, ay + 0.42, ay + 0.46, az - 0.28, az + 0.06, 'xXyYzZ');
      M.steel.box(ax - 0.07, ax + 0.07, ay + 0.42, ay + 0.50, az + 0.06, az + 0.14, 'xXyYzZ');
      collider(ax, az, 0.45, Ff, 1.35);
    }

    // Quench Water Trough (u 4.8..6.15, v 2.6..3.32)
    {
      const x0 = 4.8, x1 = 6.15, z0 = 2.6, z1 = 3.32, h = Ff + 0.72;
      M.wood.box(x0, x1, Ff, h - 0.12, z0, z1, 'xXzZ');
      for (const [a, b, c, d] of [[x0, x0 + 0.09, z0, z1], [x1 - 0.09, x1, z0, z1], [x0, x1, z0, z0 + 0.09], [x0, x1, z1 - 0.09, z1]]) {
        M.wood.box(a, b, h - 0.12, h, c, d, 'xXzZY');
      }
      M.iron.box(x0 - 0.01, x1 + 0.01, Ff + 0.28, Ff + 0.34, z0 - 0.01, z1 + 0.01, 'xXzZ');
      M.water.box(x0 + 0.09, x1 - 0.09, h - 0.14, h - 0.09, z0 + 0.09, z1 - 0.09, 'Y');
      solid(x0, x1, z0, z1, (u, v, o) => o.push([SD, h, 'wood']));
    }

    // Treadle Grindstone Wheel (u = 5.4, v = 8.0)
    {
      const gx = 5.4, gz = 8.0;
      for (const sd of [-1, 1]) {
        stick('timber', [gx - 0.38, Ff, gz + sd * 0.22], [gx, Ff + 0.86, gz + sd * 0.22], 0.07);
        stick('timber', [gx + 0.38, Ff, gz + sd * 0.22], [gx, Ff + 0.86, gz + sd * 0.22], 0.07);
      }
      M.wood.box(gx - 0.40, gx + 0.40, Ff + 0.34, Ff + 0.48, gz - 0.17, gz + 0.17, 'xXyYzZ');
      put('dressing', new THREE.CylinderGeometry(0.42, 0.42, 0.16, 18).rotateX(Math.PI / 2), at(gx, Ff + 0.86, gz));
      put('iron', new THREE.CylinderGeometry(0.035, 0.035, 0.65, 8).rotateX(Math.PI / 2), at(gx, Ff + 0.86, gz));
      stick('iron', [gx, Ff + 0.86, gz + 0.32], [gx + 0.18, Ff + 0.94, gz + 0.42], 0.03);
      collider(gx, gz, 0.52, Ff, 1.45);
    }

    // Stacked Iron & Steel Ingots Pallet + Forge Tool Rack (against North stone wall u = 0.62..1.35, v = 8.0..9.8)
    {
      M.wood.box(0.65, 1.38, Ff, Ff + 0.14, 8.2, 9.75, 'xXYzZ');
      for (let iy = 0; iy < 3; iy++) {
        for (let ix = 0; ix < 2; ix++) {
          const mk = (iy + ix) % 2 ? 'steel' : 'iron';
          M[mk].box(0.72 + ix * 0.28, 0.96 + ix * 0.28, Ff + 0.14 + iy * 0.10, Ff + 0.23 + iy * 0.10, 8.35 + iy * 0.05, 9.55 - iy * 0.05, 'xXyYzZ');
        }
      }
      solid(0.65, 1.38, 8.2, 9.75, (u, v, o) => o.push([SD, Ff + 0.44, 'wood']));
      barrel(2.7, Ff, 9.85, 'wood');
    }

    // ======== 2. WEAPON & ARMOR SHOP GROUND FLOOR (u 7.4..16.0, v 0..10.5)
    const cross = (z, w, y0, y1) => ({ z, w, y0, spring: y1, kind: 'flat', mullion: true, transom: true, inner: 'roundels', depth: t, reveal: 'dressing' });
    const doorHole = (z, d) => ({ z, w: d.w, y0: 0, spring: d.spring, kind: 'round', glass: false, sill: false, depth: t, reveal: 'dressing', door: true });
    const archHole = (z) => ({ z, w: S.arch.w, y0: 0, spring: S.arch.spring, kind: 'round', glass: false, sill: false, depth: t, reveal: 'dressing', arch: true });
    const wallList = [
      // Shop West Dividing Wall (u 7.4, facing -x into Forge Porch) with 2.2 m wide connecting arch
      { A: [fx, 0], B: [fx, D], n: [-1, 0], holes: (zOf) => [archHole(zOf([fx, S.arch.z]))],
        inner: [[[fx, t], [fx, D - t], 'hallPlaster', [3.2, 6.2]]] },
      // Shop Front Wall (v 0, u 7.4..16.0, facing -z into square)
      { A: [fx, 0], B: [W, 0], n: [0, -1], holes: (zOf) => [cross(zOf([9.4, 0]), 1.35, 1.4, 3.1), doorHole(zOf([S.shopDoor.x, 0]), S.shopDoor), cross(zOf([14.0, 0]), 1.35, 1.4, 3.1)],
        inner: [[[sx0, 0], [W - t, 0], 'hallPlaster']] },
      // Shop Rear Wall (v D, u 7.4..16.0, facing +z into yard)
      { A: [fx, D], B: [W, D], n: [0, 1], holes: (zOf) => [doorHole(zOf([S.backDoor.x, D]), S.backDoor), cross(zOf([14.1, D]), 1.15, 1.4, 3.05)],
        inner: [[[sx0, D], [W - t, D], 'hallPlaster']] },
      // Shop East/South Outer Wall (u 16.0, v 0..10.5, facing +x into south lane)
      { A: [W, 0], B: [W, D], n: [1, 0], holes: (zOf) => [cross(zOf([W, 3.0]), 1.25, 1.4, 3.1), cross(zOf([W, 7.6]), 1.25, 1.4, 3.1)],
        inner: [[[W, t], [W, D - t], 'hallPlaster', [1.3, 5.5]]] },
    ];
    const shopFrontHoles = [];
    wallList.forEach((f, fi) => side(f.A, f.B, f.n, (L, zOf) => {
      const holes = f.holes(zOf);
      if (fi === 1) shopFrontHoles.push(...holes);
      face({ L, y0: DEEP, y1: G, out: 'stone', holes, reveal: 'dressing' });
      for (const [P0, P1, mk, skipAt] of f.inner) {
        const z0 = Math.min(zOf(P0), zOf(P1)), z1 = Math.max(zOf(P0), zOf(P1));
        innerFaceBounds({ z0, z1, y0: F0 - 0.25, y1: G, t, mk, holes });
        // Oak panelling around inside of shop (skips doors/arch/weapon racks)
        const skip = holes.filter((h) => h.y0 < F0 + 1.25 && h.z > z0 && h.z < z1).map((h) => [h.z - h.w / 2 - 0.32, h.z + h.w / 2 + 0.32]);
        if (skipAt) skip.push(skipAt.slice());
        skip.sort((a, b) => a[0] - b[0]);
        let z = z0;
        for (const [a, b] of [...skip, [z1, z1]]) {
          const zz = Math.min(a, z1);
          if (zz - z > 0.3) {
            M.hallWood.box(t, t + 0.03, F0, F0 + 1.15, z, zz, 'X');
            M.hallTimber.box(t, t + 0.065, F0 + 1.12, F0 + 1.21, z, zz, 'XyY');
            M.hallTimber.box(t, t + 0.05, F0, F0 + 0.11, z, zz, 'XY');
            for (let q = z + 0.3; q < zz - 0.15; q += 0.55) M.hallTimber.box(t, t + 0.045, F0 + 0.11, F0 + 1.12, q - 0.03, q + 0.03, 'XzZ');
          }
          z = Math.max(z, b);
        }
      }
      for (const h of holes) {
        surround(h, (h.door || h.arch) ? 0.26 : 0.18, (h.door || h.arch) ? 0.07 : 0.05);
        if (h.transom) M.dressing.box(0.1, 0.41, h.y0 + (h.spring - h.y0) * 0.62 - 0.06, h.y0 + (h.spring - h.y0) * 0.62 + 0.06, h.z - h.w / 2, h.z + h.w / 2, 'xXyY');
      }
      const gaps = holes.filter((h) => h.y0 === 0).map((h) => [h.z - h.w / 2 - 0.28, h.z + h.w / 2 + 0.28]).sort((a, b) => a[0] - b[0]);
      let z = 0;
      for (const [a, b] of [...gaps, [L, L]]) { if (a > z + 0.05) M.dressing.box(-0.06, 0, -0.1, 0.48, z, a, 'xY'); z = Math.max(z, b); }
    }));

    // Dressed Door Steps & Thresholds + Open Doors
    M.dressing.box(S.shopDoor.x - 1.1, S.shopDoor.x + 1.1, -0.2, F0, 0, t, 'Y');
    M.dressing.box(S.shopDoor.x - 1.35, S.shopDoor.x + 1.35, -0.2, F0, -0.85, 0, 'YzxX');
    solid(S.shopDoor.x - 1.35, S.shopDoor.x + 1.35, -0.85, 0, (u, v, o) => o.push([SD, F0, 'stone']));
    M.dressing.box(S.backDoor.x - 0.85, S.backDoor.x + 0.85, -0.2, F0, D - t, D, 'Y');
    M.dressing.box(fx, sx0, -0.2, F0, S.arch.z - S.arch.w / 2 - 0.05, S.arch.z + S.arch.w / 2 + 0.05, 'Y');
    for (const sd of [-1, 1]) {
      const jamb = S.shopDoor.x + sd * S.shopDoor.w / 2, R = S.shopDoor.w / 2;
      openLeaf({ hinge: [sd < 0 ? jamb : jamb + 0.08, t + 0.02], into: [0, 1], w: R - 0.01, y0: F0, spring: S.shopDoor.spring, arch: R });
      solid(Math.min(jamb, jamb + sd * 0.28), Math.max(jamb, jamb + sd * 0.28), t, t + R, (u, v, o) => o.push([SD, F0 + 2.8, 'wood']));
    }
    openLeaf({ hinge: [S.backDoor.x + S.backDoor.w / 2, D - t - 0.02], into: [0, -1], w: S.backDoor.w, y0: F0, spring: S.backDoor.spring });
    solid(S.backDoor.x + S.backDoor.w / 2, S.backDoor.x + S.backDoor.w / 2 + 0.28, D - t - S.backDoor.w, D - t, (u, v, o) => o.push([SD, F0 + 2.5, 'wood']));

    // Exterior Shop Sign (Hanging Iron Anvil Bracket) & Front Lantern
    {
      const ux = 8.15, y = 4.55, zw = -j, ze = -2.0, zc = -1.35, yb = y - 1.15;
      M.iron.box(ux - 0.05, ux + 0.05, y - 0.50, y + 0.08, zw - 0.02, zw, 'zxXyY');
      stick('iron', [ux, y, zw], [ux, y, ze], 0.045, 0.055);
      stick('iron', [ux, y - 0.45, zw], [ux, y - 0.03, zw - 1.05], 0.035);
      put('iron', new THREE.SphereGeometry(0.055, 8, 6), at(ux, y, ze));
      M.iron.box(ux - 0.14, ux + 0.14, yb, yb + 0.10, zc - 0.24, zc + 0.24, 'xXyYzZ');
      M.iron.box(ux - 0.08, ux + 0.08, yb + 0.10, yb + 0.22, zc - 0.15, zc + 0.15, 'xXzZ');
      M.steel.box(ux - 0.11, ux + 0.11, yb + 0.22, yb + 0.36, zc - 0.32, zc + 0.22, 'xXyYzZ');
      for (const dz of [-0.18, 0.18]) stick('iron', [ux, y - 0.03, zc + dz], [ux, yb + 0.36, zc + dz], 0.015);
      for (const x of [S.shopDoor.x - 1.24, S.shopDoor.x + 1.24]) {
        stick('iron', [x, 2.85, 0.02], [x, 2.85, -0.36], 0.032);
        stick('iron', [x, 2.87, -0.36], [x, 2.68, -0.36], 0.018);
        lantern(x, 2.28, -0.36);
      }
    }

    // Shop Interior: Hall Floorboards, Timber Ceiling Beams, Hanging Lantern (Lamp 2), Counter, Weapon Racks & Armor Stands
    {
      M.hallBoards.box(sx0, W - t, F0 - 0.05, F0, t, D - t, 'Y');
      M.hallWood.box(sx0, W - t, G - 0.18, G - 0.16, t, D - t, 'y');
      for (let v = t + 0.7; v < D - t - 0.3; v += 1.05) M.hallTimber.box(sx0, W - t, G - 0.38, G - 0.18, v - 0.08, v + 0.08, 'yzZ');
      M.hallTimber.box(11.55, 11.85, G - 0.64, G - 0.38, t, D - t, 'xXy');
      // Hanging lantern (Lamp 2)
      stick('iron', [11.7, G - 0.64, 4.8], [11.7, 2.95, 4.8], 0.02);
      lantern(11.7, 2.65, 4.8, 1.15);
      lamps.push([11.7, 2.80, 4.8, 1.4]);

      // Weapon Shop Counter (u 12.6..15.2, v 6.2..7.0)
      const cx0 = 12.6, cx1 = 15.2, cz0 = 6.2, cz1 = 7.0, cy = F0 + 1.04;
      M.hallWood.box(cx0, cx1, F0, cy, cz0, cz1, 'xXzZ');
      M.hallTimber.box(cx0 - 0.04, cx1 + 0.04, cy, cy + 0.06, cz0 - 0.05, cz1 + 0.05, 'xXyYzZ');
      solid(cx0 - 0.05, cx1 + 0.05, cz0 - 0.05, cz1 + 0.05, (u, v, o) => o.push([SD, cy + 0.06, 'wood']));
      // Forged display sword, dagger, & open ledger on counter
      M.leather.box(12.85, 13.75, cy + 0.06, cy + 0.075, cz0 + 0.14, cz1 - 0.14, 'xXzZY');
      swordAt(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(13.68, cy + 0.085, 6.6), 0.78);
      M.leather.box(14.0, 14.48, cy + 0.06, cy + 0.072, cz0 + 0.18, cz1 - 0.18, 'xXzZY');
      for (const sd of [-1, 1]) poly('parchment', [[14.24, cy + 0.09, 6.44], [14.24 + sd * 0.21, cy + 0.075, 6.44], [14.24 + sd * 0.21, cy + 0.075, 6.76], [14.24, cy + 0.09, 6.76]], [0, 1, 0]);
      lantern(14.85, cy + 0.06, 6.6, 0.9);

      // Vertical Weapon Racks along East interior wall (u 14.8..15.38, v 1.2..5.4)
      {
        const rx0 = 14.82, rx1 = W - t - 0.02, rz0 = 1.2, rz1 = 5.4;
        M.hallTimber.box(rx0, rx1, F0, F0 + 0.18, rz0, rz1, 'xYzZ');
        for (const z of [rz0 + 0.08, (rz0 + rz1) / 2, rz1 - 0.08]) M.hallTimber.box(rx0 + 0.14, rx1, F0 + 0.18, F0 + 2.25, z - 0.06, z + 0.06, 'xzZ');
        M.hallWood.box(rx0 + 0.1, rx1, F0 + 1.48, F0 + 1.56, rz0, rz1, 'xyYzZ');
        for (let z = rz0 + 0.35; z <= rz1 - 0.35; z += 0.56) swordAt(at(rx0 + 0.22, F0 + 1.18, z).multiply(new THREE.Matrix4().makeRotationX(Math.PI)), 1.05);
        solid(rx0, rx1, rz0, rz1, (u, v, o) => o.push([SD, F0 + 2.25, 'wood']));
      }
      // 2 Knight Armor Stands inside Shop
      armorStand(9.2, F0, 2.0, -Math.PI * 0.65);
      armorStand(14.3, F0, 8.8, Math.PI * 0.78);
      // Wall Shields & Crossed Blades mounted above West Arch panelling
      for (const zv of [1.8, 3.0, 4.1]) {
        district.arms(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)).setPosition(sx0 + 0.12, F0 + 1.95, zv), 0.76, 'leather', 'steel', false, 'hallTimber');
      }
      barrel(8.45, F0, 8.8);
      barrel(9.15, F0, 9.2);
    }

    // ======== 3. UPPER TIMBER STOREY (y 3.8..6.7 m), WALKABLE MASTER ROOM, 20-STEP STAIR & COVERED GALLERY
    // Jetty along Front (v = -j..0, u = fx..W, y = G = 3.8)
    const postsOf = (L) => { const n = Math.max(2, Math.round(L / 1.35)), st = L / n; return Array.from({ length: n + 1 }, (_, i) => i * st); };
    side([fx, 0], [W, 0], [0, -1], (L) => jetty({ z0: 0, z1: L, y: G - 0.20, out: j,
      posts: postsOf(L).filter((z) => !shopFrontHoles.some((h) => !h.door && Math.abs(z - h.z) < h.w / 2 + 0.45)) }));

    // Exterior Timber Framing (Shop Upper Storey: Front, South, West blank above Forge roof, Rear with roomDoor & windows)
    side([fx, -j], [W, -j], [0, -1], (L) => timberStorey({ L, y0: G, h: S.storey, plaster, shutters }));
    side([W, -j], [W, D], [1, 0], (L) => timberStorey({ L, y0: G, h: S.storey, plaster, shutters }));
    side([fx, -j], [fx, D], [-1, 0], (L) => timberStorey({ L, y0: G, h: S.storey, plaster, windows: false }));
    const rdW = S.roomDoor.w, rdH = G + S.roomDoor.h;
    const roomWins = [{ z: 8.6 - (12.8 - fx), w: 0.72, y0: G + 0.95, spring: G + 1.95, kind: 'flat', depth: 0.14 },
      { z: 8.6 - (14.4 - fx), w: 0.72, y0: G + 0.95, spring: G + 1.95, kind: 'flat', depth: 0.14 }];
    side([fx, D], [W, D], [0, 1], (L, zOf) => {
      const door = { z: zOf([S.roomDoor.u, D]), w: rdW, y0: G + 0.02, spring: rdH, kind: 'flat', glass: false, depth: 0.14 };
      const wins = roomWins.map((rw, idx) => ({ ...rw, z: zOf([idx === 0 ? 12.6 : 14.3, D]) }));
      face({ L, y0: G, y1: sTop, out: plaster, holes: [door, ...wins], reveal: 'timber' });
      beam(0.05, sTop - 0.12, L - 0.05, sTop - 0.12, 0.24);
      beam(0.05, G + 0.13, door.z - rdW / 2 - 0.12, G + 0.13, 0.22);
      beam(door.z + rdW / 2 + 0.12, G + 0.13, L - 0.05, G + 0.13, 0.22);
      for (const z of [0.15, L - 0.15, door.z - rdW / 2 - 0.08, door.z + rdW / 2 + 0.08]) beam(z, G + 0.05, z, sTop - 0.2, 0.18);
      beam(door.z - rdW / 2 - 0.14, rdH + 0.1, door.z + rdW / 2 + 0.14, rdH + 0.1, 0.2);
      for (const h of wins) {
        for (const sd of [-1, 1]) beam(h.z + sd * (h.w / 2 + 0.07), G + 0.28, h.z + sd * (h.w / 2 + 0.07), sTop - 0.24, 0.14);
        beam(h.z - h.w / 2 - 0.12, h.y0 - 0.08, h.z + h.w / 2 + 0.12, h.y0 - 0.08, 0.14);
        beam(h.z - h.w / 2 - 0.12, h.spring + 0.08, h.z + h.w / 2 + 0.12, h.spring + 0.08, 0.14);
      }
      // Inside rear face + reveals + roundels
      const za = zOf([fx + 0.18, D]), zb = zOf([W - 0.18, D]);
      innerFaceBounds({ z0: Math.min(za, zb), z1: Math.max(za, zb), y0: G - 0.02, y1: sTop - 0.16, t: 0.18, mk: 'hallPlaster', holes: [door, ...wins] });
      reveal(door, 0.14, 0.18, 'hallTimber');
      for (const h of wins) { reveal(h, 0.14, 0.18, 'hallTimber'); M.roundels.take(pane(h), ROT_OUT.clone().setPosition(0.165, 0, 0), true); }
    });

    // Inside faces for Upper Room Front, South, and West walls
    {
      const storeyWins = (L) => { const n = Math.max(2, Math.round(L / 1.35)), st = L / n, out = []; for (let i = 1; i < n - 1; i += 2) out.push({ z: (i + 0.5) * st, w: Math.min(0.95, st - 0.36), y0: G + 0.95, spring: sTop - 0.42, kind: 'flat' }); return out; };
      const fromIn = (holes) => { for (const h of holes) { reveal(h, 0.14, 0.18, 'hallTimber'); M.roundels.take(pane(h), ROT_OUT.clone().setPosition(0.165, 0, 0), true); } };
      side([fx, -j], [W, -j], [0, -1], (L) => {
        const holes = storeyWins(L);
        innerFaceBounds({ z0: 0.18, z1: L - 0.18, y0: G - 0.02, y1: sTop - 0.16, t: 0.18, mk: 'hallPlaster', holes });
        fromIn(holes);
      });
      side([W, -j], [W, D], [1, 0], (L, zOf) => {
        const z0 = zOf([W, D - 0.18]), z1 = zOf([W, -j + 0.18]);
        const holes = storeyWins(L).filter((h) => h.z > Math.min(z0, z1) + 0.05 && h.z < Math.max(z0, z1) - 0.05);
        innerFaceBounds({ z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0: G - 0.02, y1: sTop - 0.16, t: 0.18, mk: 'hallPlaster', holes });
        fromIn(holes);
      });
      side([fx, -j], [fx, D], [-1, 0], (L, zOf) => {
        const z0 = zOf([fx, -j + 0.18]), z1 = zOf([fx, D - 0.18]);
        innerFaceBounds({ z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0: G - 0.02, y1: sTop - 0.16, t: 0.18, mk: 'hallPlaster', holes: [] });
      });
    }

    // Shop Main Gable Roof (ridge runs u-axis at v = (D - j)/2 = 5.06; rear slope stops cleanly at v = D so it never cuts gallery roof!)
    const over = 0.45, gab = 0.35, Hroof = (Dr / 2) * tP, ridge = sTop + Hroof, ye = sTop - over * tP, thR = 0.18;
    const vMid = (D - j) / 2, u0r = fx - gab, u1r = W + gab;
    const roofTop = (u, v) => {
      if (v > D) return 6.42 - (v - D) * 0.25;
      return sTop + (Dr / 2 - Math.abs(v - vMid)) * tP;
    };
    {
      const nFront = [0, (Dr / 2 + over) / Math.hypot(Dr / 2 + over, Hroof + over * tP), -(Hroof + over * tP) / Math.hypot(Dr / 2 + over, Hroof + over * tP)];
      const nBack = [0, (Dr / 2) / Math.hypot(Dr / 2, Hroof), Hroof / Math.hypot(Dr / 2, Hroof)];
      // Front slope with overhanging eave & soffit
      poly(roof, [[u0r, ye, -j - over], [u1r, ye, -j - over], [u1r, ridge, vMid], [u0r, ridge, vMid]], nFront);
      poly('wood', [[u0r, ye - thR, -j - over], [u1r, ye - thR, -j - over], [u1r, ye, -j - over], [u0r, ye, -j - over]], [0, 0, -1]);
      poly('wood', [[u0r, ye - thR, -j - over], [u1r, ye - thR, -j - over], [u1r, sTop - thR, -j], [u0r, sTop - thR, -j]], [0, -1, 0]);
      // Rear slope extends 6 cm past v = D so wood eave fascia never overlaps rear plasterOchre or timber
      const vBk = D + 0.06, yeBk = sTop - 0.06 * tP;
      poly(roof, [[u0r, yeBk, vBk], [u1r, yeBk, vBk], [u1r, ridge, vMid], [u0r, ridge, vMid]], nBack);
      poly('wood', [[u0r, yeBk - 0.12, vBk], [u1r, yeBk - 0.12, vBk], [u1r, yeBk, vBk], [u0r, yeBk, vBk]], [0, 0, 1]);
      poly('wood', [[u0r, yeBk - 0.12, vBk], [u1r, yeBk - 0.12, vBk], [u1r, sTop - 0.12, D], [u0r, sTop - 0.12, D]], [0, -1, 0]);
      M.dressing.box(u0r - 0.03, u1r + 0.03, ridge - 0.06, ridge + 0.15, vMid - 0.15, vMid + 0.15);
      // Gable triangles & verges on West (u = fx) & East (u = W)
      for (const [ux, sx] of [[fx, -1], [W, 1]]) {
        const vx = ux === fx ? u0r : u1r;
        poly(plaster, [[ux, sTop, -j], [ux, sTop, D], [ux, ridge, vMid]], [sx, 0, 0]);
        poly('wood', [[vx, ye - thR, -j - over], [vx, ridge - thR, vMid], [vx, ridge, vMid], [vx, ye, -j - over]], [sx, 0, 0]);
        poly('wood', [[vx, yeBk - thR, vBk], [vx, ridge - thR, vMid], [vx, ridge, vMid], [vx, yeBk, vBk]], [sx, 0, 0]);
        side([ux, -j], [ux, D], [sx, 0], (Lr) => {
          const yc = sTop + Hroof * 0.5;
          beam(0.15, sTop + 0.12, Lr - 0.15, sTop + 0.12, 0.24);
          beam(Lr / 4, yc, Lr * 3 / 4, yc, 0.2);
          beam(Lr / 2, sTop + 0.24, Lr / 2, ridge - 0.4, 0.2);
          beam(0.25, sTop + 0.25, Lr / 2 - 0.15, ridge - 0.35, 0.2);
          beam(Lr - 0.25, sTop + 0.25, Lr / 2 + 0.15, ridge - 0.35, 0.2);
        });
      }
    }

    // Master Smith's Room & Material Storage Loft Interior (u 7.62..15.82, v -0.18..10.30, y = 3.80..6.54 m)
    {
      const rx0 = fx + 0.20, rx1 = W - 0.20, rz0 = -j + 0.20, rz1 = D - 0.20, ceilY = sTop - 0.16;
      M.hallBoards.box(rx0, rx1, G - 0.04, G, rz0, rz1, 'Y');
      M.hallWood.box(rx0, rx1, ceilY - 0.02, ceilY, rz0, rz1, 'y');
      for (let z = rz0 + 0.6; z < rz1 - 0.3; z += 1.0) M.hallTimber.box(rx0, rx1, ceilY - 0.18, ceilY - 0.02, z - 0.07, z + 0.07, 'yzZ');
      // Corner timber posts inside upper room
      for (const [x0, x1, z0, z1, f] of [
        [rx0, rx0 + 0.14, rz0, rz0 + 0.14, 'XZ'], [rx1 - 0.14, rx1, rz0, rz0 + 0.14, 'xZ'],
        [rx0, rx0 + 0.14, rz1 - 0.14, rz1, 'Xz'], [rx1 - 0.14, rx1, rz1 - 0.14, rz1, 'xz'],
      ]) M.hallTimber.box(x0, x1, G, ceilY - 0.02, z0, z1, f);
      // Master Smith's Bed along South-Front corner (u 13.4..15.7, v 0.7..1.9)
      M.hallWood.box(13.4, 15.65, G, G + 0.42, 0.7, 1.9, 'xXzZY');
      M.hallWood.box(15.55, 15.65, G, G + 1.02, 0.7, 1.9, 'xXyYzZ');
      M.parchment.box(13.5, 15.5, G + 0.42, G + 0.56, 0.76, 1.84, 'xXzZY');
      M.leather.box(13.52, 14.75, G + 0.48, G + 0.60, 0.72, 1.88, 'xXzZY');
      M.parchment.box(14.95, 15.45, G + 0.56, G + 0.68, 0.90, 1.70, 'xXzZY');
      solid(13.4, 15.7, 0.7, 1.9, (u, v, o) => o.push([G, G + 0.62, 'wood']));
      // Master's Desk under front window (u 11.2..12.6, v 0.1..0.95) with blueprint & flickering/warm candle (Lamp 3)
      M.hallWood.box(11.2, 12.6, G + 0.72, G + 0.78, 0.1, 0.9, 'xXyYzZ');
      for (const [dx, dz] of [[11.3, 0.2], [12.5, 0.2], [11.3, 0.8], [12.5, 0.8]]) M.hallTimber.box(dx - 0.04, dx + 0.04, G, G + 0.72, dz - 0.04, dz + 0.04, 'xXzZ');
      M.parchment.box(11.4, 12.15, G + 0.78, G + 0.80, 0.25, 0.72, 'xXzZY');
      put('iron', new THREE.CylinderGeometry(0.06, 0.06, 0.02, 10), at(12.35, G + 0.79, 0.42));
      put('parchment', new THREE.CylinderGeometry(0.028, 0.03, 0.16, 8), at(12.35, G + 0.88, 0.42));
      flame(12.35, G + 0.96, 0.42, 0.07);
      lamps.push([12.35, G + 1.04, 0.42, 0.9]);
      solid(11.2, 12.6, 0.1, 0.9, (u, v, o) => o.push([G, G + 0.78, 'wood']));
      // Strongbox Chest (u 14.5..15.5, v 3.0..3.65)
      M.hallWood.box(14.5, 15.5, G, G + 0.56, 3.0, 3.65, 'xXzZ');
      M.hallTimber.box(14.48, 15.52, G + 0.56, G + 0.62, 2.98, 3.67, 'xXyYzZ');
      for (const z of [3.16, 3.49]) M.iron.box(14.47, 15.53, G, G + 0.63, z - 0.025, z + 0.025, 'xXzZY');
      solid(14.48, 15.52, 2.98, 3.67, (u, v, o) => o.push([G, G + 0.63, 'wood']));
      // Material Storage Shelves along West wall (u 7.64..8.45, v 1.4..5.6): steel billets, leather rolls, wooden crates
      {
        const bx0 = rx0 + 0.02, bx1 = rx0 + 0.62, bz0 = 1.4, bz1 = 5.6;
        for (const z of [bz0, (bz0 + bz1) / 2, bz1]) M.hallTimber.box(bx0, bx1, G, G + 2.15, z - 0.05, z + 0.05, 'xXzZY');
        for (const sy of [0.12, 0.86, 1.62]) {
          M.hallWood.box(bx0 + 0.02, bx1 - 0.02, G + sy, G + sy + 0.05, bz0 + 0.01, bz1 - 0.01, 'xXyYzZ');
          for (let vz = bz0 + 0.3; vz < bz1 - 0.3; vz += 0.95) {
            if (sy < 0.5) M.steel.box(bx0 + 0.12, bx1 - 0.08, G + sy + 0.05, G + sy + 0.30, vz - 0.22, vz + 0.22, 'xXyYzZ');
            else if (sy < 1.2) put('leather', new THREE.CylinderGeometry(0.11, 0.11, 0.44, 8).rotateX(Math.PI / 2), at(bx0 + 0.32, G + sy + 0.16, vz));
            else M.hallWood.box(bx0 + 0.1, bx1 - 0.1, G + sy + 0.05, G + sy + 0.42, vz - 0.24, vz + 0.24, 'xXyYzZ');
          }
        }
        solid(bx0, bx1 + 0.08, bz0, bz1, (u, v, o) => o.push([G, G + 2.15, 'wood']));
      }
      openLeaf({ hinge: [S.roomDoor.u - rdW / 2, D - 0.18], into: [0, -1], w: rdW, y0: G, flat: rdH });
    }

    // Covered Rear Timber Gallery (u 7.6..15.6, v 10.5..12.1, floor y 3.80) + Pent Roof + Exterior 20-Step Staircase
    {
      const ga = S.gallery, gv1 = ga.v1, gE = 6.08, gRoofTop = 6.45;
      M.wood.box(ga.u0, ga.u1, G - 0.32, G, D, gv1, 'xXyYzZ');
      const galPosts = [ga.u0 + 0.14, 9.45, 13.25, ga.u1 - 0.14];
      for (const u of galPosts) {
        M.dressing.box(u - 0.15, u + 0.15, 0, 0.24, gv1 - 0.26, gv1 + 0.04, 'xXzZY');
        M.timber.box(u - 0.10, u + 0.10, 0.24, gE - 0.18, gv1 - 0.21, gv1 - 0.01, 'xXzZ');
        collider(u, gv1 - 0.11, 0.16, 0, gE);
        for (const sd of [-1, 1]) {
          if ((sd < 0 && u < ga.u0 + 0.5) || (sd > 0 && u > ga.u1 - 0.5)) continue;
          stick('timber', [u + sd * 0.1, gE - 0.85, gv1 - 0.11], [u + sd * 0.72, gE - 0.18, gv1 - 0.11], 0.11, 0.12);
        }
      }
      // Gallery balustrade along yard edge (v = gv1 - 0.11, u = ga.u0..ga.u1) and East end (u = ga.u1 - 0.11)
      const yb = G, vz = gv1 - 0.11;
      stick('wood', [ga.u0, yb + 0.96, vz], [ga.u1 - 0.08, yb + 0.96, vz], 0.09, 0.08);
      stick('wood', [ga.u0, yb + 0.1, vz], [ga.u1 - 0.08, yb + 0.1, vz], 0.08, 0.07);
      stick('wood', [ga.u1 - 0.11, yb + 0.96, D], [ga.u1 - 0.11, yb + 0.96, vz], 0.09, 0.08);
      stick('wood', [ga.u1 - 0.11, yb + 0.1, D], [ga.u1 - 0.11, yb + 0.1, vz], 0.08, 0.07);
      for (let u = ga.u0 + 0.24; u < ga.u1 - 0.24; u += 0.24) {
        if (galPosts.some((p) => Math.abs(p - u) < 0.16)) continue;
        M.wood.box(u - 0.04, u + 0.04, yb + 0.13, yb + 0.92, vz - 0.02, vz + 0.02, 'xXzZ');
      }
      for (let v = D + 0.22; v < vz - 0.18; v += 0.24) M.wood.box(ga.u1 - 0.13, ga.u1 - 0.09, yb + 0.13, yb + 0.92, v - 0.04, v + 0.04, 'xXzZ');
      solid(ga.u0, ga.u1, vz - 0.14, gv1, (u, v, o) => o.push([G - 0.32, G + 1.05, 'wood']));
      solid(ga.u1 - 0.25, ga.u1, D, gv1, (u, v, o) => o.push([G - 0.32, G + 1.05, 'wood']));

      // Sloped Pent Tile Roof over Gallery (from v = D, y = 6.45 down to v = gv1 + 0.35, y = 5.95)
      const gOver = gv1 + 0.35, yeG = 5.95, thG = 0.14, nG = [0, gOver - D, gRoofTop - yeG];
      poly(roof, [[fx - 0.1, gRoofTop, D], [W + 0.15, gRoofTop, D], [W + 0.15, yeG, gOver], [fx - 0.1, yeG, gOver]], nG);
      poly('wood', [[fx - 0.1, yeG - thG, gOver], [W + 0.15, yeG - thG, gOver], [W + 0.15, yeG, gOver], [fx - 0.1, yeG, gOver]], [0, 0, 1]);
      poly('wood', [[fx - 0.1, yeG - thG, gOver], [W + 0.15, yeG - thG, gOver], [W + 0.15, gRoofTop - thG, D], [fx - 0.1, gRoofTop - thG, D]], [0, -1, 0]);
      for (const [vx, sx] of [[fx - 0.1, -1], [W + 0.15, 1]]) poly('wood', [[vx, gRoofTop - thG, D], [vx, yeG - thG, gOver], [vx, yeG, gOver], [vx, gRoofTop, D]], [sx, 0, 0]);

      // Exterior 20-Step Oak Staircase climbing West -> East along u = 1.8..7.6, v = 10.5..11.9
      const St = S.stair, rise = G / St.n, going = (St.u1 - St.u0) / St.n;
      const treadAt = (u) => {
        if (u <= St.u0) return 0.03;
        if (u >= St.u1) return G;
        return 0.03 + (G - 0.03) * ((u - St.u0) / (St.u1 - St.u0));
      };
      for (let i = 0; i < St.n; i++) {
        const y = (i + 1) * rise, ua = St.u0 + i * going;
        M.wood.box(ua, ua + going + 0.02, y - 0.05, y, St.v0 + 0.05, St.v1 - 0.05, 'Yyx');
        M.wood.box(ua + going * 0.5 - 0.025, ua + going * 0.5 + 0.025, y + 0.02, y + 0.94, St.v1 - 0.09, St.v1 - 0.04, 'xXzZ');
      }
      for (const v of [St.v0 + 0.06, St.v1 - 0.06]) stick('timber', [St.u0 - 0.1, 0.03, v], [St.u1 - 0.02, G - 0.16, v], 0.08, 0.28);
      M.timber.box(St.u0 - 0.08, St.u0 + 0.08, 0.03, 1.12, St.v1 - 0.14, St.v1, 'xXyYzZ');
      stick('timber', [St.u0, 1.02, St.v1 - 0.065], [St.u1 - 0.04, G + 0.96, St.v1 - 0.065], 0.09, 0.08);
      solid(St.u0 - 0.1, St.u1, St.v0, St.v1, (u, v, o) => o.push([SD, treadAt(u), 'wood']));
      solid(St.u0, St.u1 - 0.1, St.v1 - 0.02, St.v1 + 0.30, (u, v, o) => o.push([SD, treadAt(u) + 0.98, 'wood']));
      // Lantern hanging by upper door on gallery
      stick('iron', [11.2, G + 2.25, D], [11.2, G + 2.25, D + 0.32], 0.028);
      lantern(11.2, G + 1.92, D + 0.32, 0.95);
    }

    // ======== 4. PAVED REAR COAL YARD, CHARCOAL SHED, DELIVERY CART & WHEELBARROW (u 0..16, v 10.5..24)
    M.paving.box(0.4, W - 0.4, -0.2, 0.03, D, S.lot - 0.4, 'Y');
    M.paving.box(9.1, 11.9, -0.2, 0.03, S.lot - 0.4, S.lot + 0.1, 'Y');
    // Yard Stone Walls along North (u 0..0.4), South (u 15.6..16.0), Rear (v 23.6..24.0 with 2.8 m gate u 9.1..11.9)
    for (const [ux0, ux1] of [[0, 0.4], [W - 0.4, W]]) {
      M.stone.box(ux0, ux1, DEEP, 2.35, D + 0.06, S.lot - 0.4, 'xXzZ');
      M.dressing.box(ux0 - 0.06, ux1 + 0.06, 2.35, 2.50, D + 0.06, S.lot - 0.4, 'xXyYzZ');
      solid(ux0, ux1, D, S.lot, (u, v, o) => o.push([SD, 2.50, 'stone']));
    }
    for (const [gx0, gx1] of [[0, 9.1], [11.9, W]]) {
      M.stone.box(gx0, gx1, DEEP, 2.35, S.lot - 0.4, S.lot, 'xXzZ');
      M.dressing.box(gx0 - 0.04, gx1 + 0.04, 2.35, 2.50, S.lot - 0.42, S.lot + 0.02, 'xXyYzZ');
      solid(gx0, gx1, S.lot - 0.4, S.lot, (u, v, o) => o.push([SD, 2.50, 'stone']));
    }
    for (const px of [9.0, 12.0]) {
      M.dressing.box(px - 0.25, px + 0.25, -0.1, 2.75, S.lot - 0.48, S.lot + 0.08, 'xXzZY');
      solid(px - 0.25, px + 0.25, S.lot - 0.48, S.lot + 0.08, (u, v, o) => o.push([SD, 2.75, 'stone']));
    }

    // Covered Charcoal & Ore Shed in NW corner of Yard (u 0.45..6.4, v 18.0..23.4)
    {
      const sh = S.shed, sy0 = 2.65, sy1 = 3.65;
      for (const u of [sh.u0 + 0.14, 3.4, sh.u1 - 0.14]) {
        M.timber.box(u - 0.10, u + 0.10, 0.03, sy0, sh.v0 + 0.04, sh.v0 + 0.24, 'xXzZ');
        collider(u, sh.v0 + 0.14, 0.16, 0, sy0);
      }
      M.boards.box(sh.u1 - 0.08, sh.u1, 0.03, sy0, sh.v0 + 0.24, sh.v1, 'xXzZ');
      const nSh = [0, sh.v1 - sh.v0, sy0 - sy1];
      poly(shedRoof, [[sh.u0, sy0, sh.v0 - 0.25], [sh.u1 + 0.25, sy0, sh.v0 - 0.25], [sh.u1 + 0.25, sy1, sh.v1 + 0.15], [sh.u0, sy1, sh.v1 + 0.15]], nSh);
      poly('wood', [[sh.u0, sy0 - 0.12, sh.v0 - 0.25], [sh.u1 + 0.25, sy0 - 0.12, sh.v0 - 0.25], [sh.u1 + 0.25, sy0, sh.v0 - 0.25], [sh.u0, sy0, sh.v0 - 0.25]], [0, 0, -1]);
      poly('wood', [[sh.u0, sy0 - 0.12, sh.v0 - 0.25], [sh.u1 + 0.25, sy0 - 0.12, sh.v0 - 0.25], [sh.u1 + 0.25, sy1 - 0.12, sh.v1 + 0.15], [sh.u0, sy1 - 0.12, sh.v1 + 0.15]], [0, -1, 0]);
      // Charcoal Heaps + Split Firewood + 3 Storage Barrels inside Shed
      poly('iron', [[0.8, 0.03, 19.4], [3.1, 0.03, 19.4], [2.7, 0.95, 22.8], [1.2, 0.95, 22.8]], [0, 1, -0.3]);
      poly('iron', [[0.8, 0.03, 19.4], [1.2, 0.95, 22.8], [0.8, 0.03, 22.8]], [-1, 0.4, 0]);
      poly('iron', [[3.1, 0.03, 19.4], [3.1, 0.03, 22.8], [2.7, 0.95, 22.8]], [1, 0.4, 0]);
      solid(0.8, 3.1, 19.4, 23.0, (u, v, o) => o.push([SD, 0.95, 'stone']));
      for (let i = 0; i < 4; i++) {
        M.wood.box(3.55, 4.95, 0.03 + i * 0.16, 0.18 + i * 0.16, 21.8 + i * 0.05, 23.2, 'xXyYzZ');
      }
      barrel(5.55, 0.03, 22.4, 'wood');
      barrel(5.55, 0.03, 21.5, 'wood');
      barrel(14.8, 0.03, 19.8, 'wood');
    }

    // Blacksmith Iron-Wheeled Delivery Cart (u 9.0..10.6, v 15.8..18.4)
    {
      const x0 = 9.1, x1 = 10.5, z0 = 15.8, z1 = 18.4, yb = 0.82, wz = 17.2, R = 0.60;
      M.wood.box(x0, x1, yb, yb + 0.08, z0, z1, 'xXyYzZ');
      for (const [a, b] of [[x0, x0 + 0.07], [x1 - 0.07, x1]]) M.wood.box(a, b, yb + 0.08, yb + 0.44, z0, z1, 'xXzZY');
      M.wood.box(x0 + 0.07, x1 - 0.07, yb + 0.08, yb + 0.42, z1 - 0.07, z1, 'zZY');
      M.wood.box(x0 + 0.07, x1 - 0.07, yb + 0.08, yb + 0.48, z0, z0 + 0.07, 'zZY');
      // Cargo: dark iron bars & charcoal sacks inside cart bed
      M.iron.box(x0 + 0.20, x1 - 0.20, yb + 0.08, yb + 0.34, z0 + 0.25, z1 - 0.30, 'xXyYzZ');
      stick('iron', [x0 - 0.34, R, wz], [x1 + 0.34, R, wz], 0.07, 0.07);
      for (const x of [x0 - 0.22, x1 + 0.22]) { wheel(x, R, wz, R); collider(x, wz, 0.28, 0, 2 * R); }
      for (const x of [x0 + 0.18, x1 - 0.18]) stick('wood', [x, yb + 0.02, z0 + 0.2], [x, 0.08, z0 - 1.8], 0.08, 0.09);
      solid(x0, x1, z0, z1, (u, v, o) => o.push([SD, yb + 0.34, 'wood']));
    }

    // Charcoal Wheelbarrow (u 6.0, v 15.0) + Leaning Iron Wheel Rims along South Yard Wall
    {
      const wx = 6.0, wz = 15.0, Rw = 0.28;
      wheel(wx, Rw, wz - 0.65, Rw);
      M.wood.box(wx - 0.34, wx + 0.34, 0.32, 0.66, wz - 0.45, wz + 0.45, 'xXyYzZ');
      M.iron.box(wx - 0.28, wx + 0.28, 0.64, 0.78, wz - 0.38, wz + 0.38, 'xXyYzZ');
      for (const sx of [-0.26, 0.26]) {
        stick('timber', [wx + sx, Rw, wz - 0.65], [wx + sx, 0.56, wz + 1.05], 0.05);
        M.timber.box(wx + sx - 0.03, wx + sx + 0.03, 0.03, 0.34, wz + 0.35, wz + 0.41, 'xXzZ');
      }
      collider(wx, wz, 0.52, 0, 0.85);
      for (const zv of [14.6, 15.8, 17.0]) put('iron', new THREE.TorusGeometry(0.46, 0.035, 6, 18).rotateY(Math.PI / 2), at(W - 0.52, 0.48, zv));
    }

    // ======== 5. MULTI-FLOOR SOLID MAP FOR SMITHY BUILDING
    solid(0, W, -j, D, (u, v, o) => {
      const top = roofTop(u, v);
      // Front jetty soffit band above square walkway
      if (v < 0) {
        if (u >= fx) o.push([G - 0.22, top, 'roof']);
        return;
      }
      // Forge Porch Zone (u 0..7.4, v 0..10.5)
      if (u < fx) {
        if (u < t) { o.push([SD, 6.2, 'stone']); return; } // North outer stone wall + lean-to edge
        o.push([SD, Ff, 'paving']);
        const rTop = 3.28 + (u + 0.35) / 7.74 * 2.94;
        if (v <= 10.45) o.push([Math.max(3.15, rTop - 0.18), Math.max(3.35, rTop), 'roof']);
        return;
      }
      // Weapon Shop Ground Wall vs Interior vs Upper Master's Room (u 7.4..16.0, v 0..10.5)
      const inShopWall = u < sx0 || u > W - t || v < t || v > D - t;
      const inRoomAir = u > fx + 0.55 && u < W - 0.55 && v > 0.25 && v < D - 0.55;
      const inRoomDoor = v >= D - 0.58 && Math.abs(u - S.roomDoor.u) < S.roomDoor.w / 2;

      if (inShopWall) {
        const isArch = u < sx0 && Math.abs(v - S.arch.z) < S.arch.w / 2;
        const isFrontDoor = v < t && Math.abs(u - S.shopDoor.x) < S.shopDoor.w / 2;
        const isBackDoor = v > D - t && Math.abs(u - S.backDoor.x) < S.backDoor.w / 2;
        if (isArch || isFrontDoor || isBackDoor) {
          o.push([SD, F0, 'wood']);
          const ceil = isArch ? archTop(S.arch.w, S.arch.spring, 'round', v - S.arch.z)
            : isFrontDoor ? archTop(S.shopDoor.w, S.shopDoor.spring, 'round', u - S.shopDoor.x)
            : archTop(S.backDoor.w, S.backDoor.spring, 'round', u - S.backDoor.x);
          if (inRoomDoor) { o.push([ceil, G, 'wood']); o.push([rdH, top, 'roof']); }
          else if (inRoomAir) { o.push([ceil, G, 'wood']); o.push([sTop - 0.16, top, 'roof']); }
          else o.push([ceil, top, 'stone']);
          return;
        }
        if (inRoomDoor) { o.push([SD, G, 'stone']); o.push([rdH, top, 'roof']); return; }
        if (inRoomAir) { o.push([SD, G, 'stone']); o.push([sTop - 0.16, top, 'roof']); return; }
        o.push([SD, top, 'stone']);
        return;
      }
      // Interior Floor (y 0.18) + Upper Loft Floor (y 3.80) + Ceiling/Roof
      o.push([SD, F0, 'wood']);
      if (inRoomAir || inRoomDoor) o.push([G - 0.20, G, 'wood']);
      o.push([sTop - 0.16, top, 'roof']);
    });

    // Gallery floor & pent roof solid over v = 10.5..12.1
    solid(fx - 0.1, W + 0.15, D, S.gallery.v1 + 0.35, (u, v, o) => {
      if (u >= S.gallery.u0 && u <= S.gallery.u1 && v <= S.gallery.v1) o.push([G - 0.32, G, 'wood']);
      o.push([5.95, 6.45, 'roof']);
    });

    // Local camera/navigation viewpoints (converted to world by town-guild-world / town-city-world)
    spots.forge = [6.2, Ff, 2.6];
    spots.shop = [11.2, F0, 3.2];
    spots.loft = [9.4, G, 6.4];
    spots.yard = [13.2, 0.03, 14.5];
    spots.door = [9.5, 0.03, -3.8];

    return {
      W, lot: S.lot, floor: F0, ridge, eave: sTop, lamps, spots,
      paved: [[0.4, W - 0.4, D, S.lot], [9.1, 11.9, S.lot, S.lot + 0.4]],
    };
  }

  return { smithy };
}
