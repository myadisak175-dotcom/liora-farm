// district-noble.js
// The Noble's House / Patrizierhaus Urban Manor, the fourth and final of the districts' buildings for her town (the user,
// 10 Dec 2026: after the guild, the inn and the smithy she chose the noble's house in two-storey manor style with an
// octagonal corner turret, walkable ground Grand Hall, oak staircase to walkable 2nd-floor Library, Master Bedroom & Rear
// Balcony, and a private walled fountain garden). Built in the town's Central-European 1450-1700 masonry & half-timbered
// rules (docs/world-rules.md, *Houses and the town*) on town-wall-kit.js?v=8, castle-kit.js?v=3, and district-kit.js?v=2
// (borrowing stick, put, at, storey, jetty, lantern, flame, arms, chandelier).
//
// THE NOBLE'S HOUSE (3 connected walkable levels + private walled garden):
//   1. Exterior & Octagonal Corner Turret (u 0..18.0, v 0..11.6, single front jetty 0.36 m at +4.00 m): dressed ashlar stone
//      ground storey with plinth, quoins, ceremonial round-arched portal & open double oak doors, heraldic shield, flanking
//      lanterns, tall cross-mullioned stone windows; corner octagonal turret with ashlar foot, corbel collar, half-timbered
//      upper drum, slate spire & vane (peak 18.3 m); half-timbered upper storey with shutterBlue shutters under a 52° slate
//      gable roof with front dormers, tall west stone chimney stack, and proud wood verge boards.
//   2. Walkable Ground-Floor Grand Hall / Salon (u 0.6..17.4, v 0.6..11.0, floor y 0.22): flagstones with woven carpet runner,
//      oak wainscoting, beamed ceiling, grand carved stone hearth with animated flames, banquet table & high-backed chairs,
//      heraldic wall shields & tapestries, two hanging iron chandeliers, open rear garden double doors, and a 21-step grand
//      interior oak staircase up to the 2nd-floor hallway.
//   3. Walkable 2nd Floor (+4.00 m) & Balcony: central hallway landing with stairwell balustrade opening into the West Private
//      Library (floor-to-ceiling oak bookshelves with leather & parchment volumes, reading desk w/ candle & armillary sphere,
//      armchair, study table) and East Master Bedroom (four-poster canopy bed, carved wardrobe, iron-strapped chest, nightstand
//      w/ candle, dressing mirror), plus an open rear door out onto a covered viewing loggia overlooking the garden.
//   4. Private Walled Fountain Garden (u 0..18.0, v 11.6..28.0, floor y 0.03): coursed stone perimeter walls with open 2.8 m rear
//      gate, formal cross-axis stone paths, four quiet lawn parterres (kerbed clean grass — no gravel, no flowering bushes),
//      octagonal tiered stone fountain, stone benches, and a shaded SW corner timber pergola.
//
//   const nobles = createNobleKit(kit, castle, district);
//   kit.at({ x, y, z, yaw }, () => noble = nobles.noble({ plaster, roof, shutters, seed }));
//   noble returns { W, D, lot, floor, upper, ridge, eave, lamps, spots, paved }

import * as THREE from 'three';

const TAN = (deg) => Math.tan(deg * Math.PI / 180);
const V2 = ([a, b]) => new THREE.Vector2(a, b);
const ROT_OUT = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
const rng = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

export const NOBLE = {
  W: 18.0, D: 11.6, lot: 28.0, t: 0.6,
  floor: 0.22, ground: 4.0, storey: 3.1,
  jetty: 0.36, pitch: 52,
  frontDoor: { u: 9.0, w: 2.0, spring: 2.35 },
  gardenDoor: { u: 9.0, w: 1.8, spring: 2.25 },
  balconyDoor: { u: 9.0, w: 1.5, h: 2.2 },
  balcony: { u0: 5.4, u1: 12.6, v0: 11.6, v1: 13.5 },
  stair: { u0: 15.55, u1: 17.35, v0: 2.6, v1: 9.0, n: 21 },
  turret: { cx: -0.76, cz: -0.76, a0: 1.08, a1: 1.12, top: 10.8, spire: 6.0 },
  gate: { u0: 7.6, u1: 10.4 },
  fountain: { cx: 9.0, cz: 19.8, a: 2.15 },
  pergola: { u0: 0.9, u1: 5.6, v0: 22.8, v1: 27.1 },
};

export function createNobleKit(kit, castle, district) {
  const M = kit.M, { solid, collider } = kit, SD = kit.SOLID_DEEP, DEEP = kit.DEEP;
  const { face, surround, beam, poly, side, archOutline, archTop } = castle;
  const { stick, put, at, jetty, lantern, flame, arms, chandelier } = district;

  function innerFaceBounds({ z0, z1, y0, y1, t, mk, holes = [] }) {
    const shape = new THREE.Shape([[z0, y0], [z1, y0], [z1, y1], [z0, y1]].map(V2));
    for (const h of holes) {
      if (h.z - h.w / 2 < z0 + 0.01 || h.z + h.w / 2 > z1 - 0.01) continue;
      shape.holes.push(new THREE.Path(archOutline(h.w, h.y0, h.spring, h.kind || 'flat').map(([a, b]) => V2([a + h.z, b]))));
    }
    M[mk].take(new THREE.ShapeGeometry(shape), ROT_OUT.clone().setPosition(t, 0, 0), true);
  }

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
    for (const y of [y0 + 0.48, y0 + 1.58]) for (const d of [-0.008, 0.088]) stick('iron', P(0.05, y, d), P(w * 0.78, y, d), 0.014, 0.07);
  }

  // ---- candle on turned iron saucer standing at (x, y, z)
  function candleAt(x, y, z, h = 0.17) {
    put('iron', new THREE.CylinderGeometry(0.065, 0.075, 0.025, 10), at(x, y + 0.012, z));
    put('parchment', new THREE.CylinderGeometry(0.026, 0.030, h, 8), at(x, y + 0.025 + h / 2, z));
    flame(x, y + 0.025 + h, z, 0.068);
  }

  // ---- carved high-backed dining chair standing on (x, y, z) facing yaw
  function chairAt(x, y, z, yaw, seatMk = 'leather') {
    const m = at(x, y, z, yaw);
    for (const [lx, lz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) {
      const h = lz > 0 ? 1.06 : 0.46;
      put('hallTimber', new THREE.BoxGeometry(0.055, h, 0.055).translate(lx, h / 2, lz), m);
    }
    put('hallWood', new THREE.BoxGeometry(0.46, 0.055, 0.46).translate(0, 0.46, 0), m);
    put(seatMk, new THREE.BoxGeometry(0.40, 0.035, 0.40).translate(0, 0.505, 0), m);
    put('hallWood', new THREE.BoxGeometry(0.38, 0.34, 0.04).translate(0, 0.84, 0.19), m);
    solid(x - 0.24, x + 0.24, z - 0.24, z + 0.24, (u, v, o) => o.push([y, y + 0.54, 'wood']));
  }

  // ---- bookshelf bay along x/z spanning w long along `dir` = 'u' or 'v' facing `facing` (+x,-x,+z,-z), standing on y = G
  function bookshelf(u0, v0, length, depth, h, axis, facing, r) {
    const u1 = axis === 'u' ? u0 + length : u0 + depth, v1 = axis === 'v' ? v0 + length : v0 + depth;
    const shelves = 4, sy0 = NOBLE.ground + 0.12;
    const stepH = (h - 0.16) / shelves;
    // end uprights & back board
    if (axis === 'v') {
      const bx0 = facing > 0 ? u0 : u1 - 0.04, bx1 = facing > 0 ? u0 + 0.04 : u1;
      M.hallWood.box(bx0, bx1, NOBLE.ground, NOBLE.ground + h, v0, v1, facing > 0 ? 'XyYzZ' : 'xyYzZ');
      for (let z = v0 + 0.04; z <= v1 - 0.02; z += (v1 - v0 - 0.08) / 2) M.hallTimber.box(u0, u1, NOBLE.ground, NOBLE.ground + h, z - 0.04, z + 0.04, 'xXzZ');
    } else {
      const bz0 = facing > 0 ? v0 : v1 - 0.04, bz1 = facing > 0 ? v0 + 0.04 : v1;
      M.hallWood.box(u0, u1, NOBLE.ground, NOBLE.ground + h, bz0, bz1, facing > 0 ? 'xXyYZ' : 'xXyYz');
      for (let x = u0 + 0.04; x <= u1 - 0.02; x += (u1 - u0 - 0.08) / 2) M.hallTimber.box(x - 0.04, x + 0.04, NOBLE.ground, NOBLE.ground + h, v0, v1, 'xXzZ');
    }
    const BOOKS = ['leather', 'parchment', 'shutterBlue', 'shutterGreen', 'shutterRed'];
    const G = NOBLE.ground;
    for (let s = 0; s <= shelves; s++) {
      const sy = sy0 + s * stepH;
      M.hallWood.box(u0 + 0.01, u1 - 0.01, sy, sy + 0.045, v0 + 0.01, v1 - 0.01, 'xXyYzZ');
      if (s === shelves) continue;
      const mid = axis === 'v' ? (v0 + v1) / 2 : (u0 + u1) / 2;
      let p = (axis === 'v' ? v0 : u0) + 0.08;
      const pMax = (axis === 'v' ? v1 : u1) - 0.08;
      while (p < pMax - 0.08) {
        if (Math.abs(p - mid) < 0.08) { p += 0.11; continue; }
        if (r() < 0.14) { p += 0.14; continue; }
        const bw = 0.045 + r() * 0.04, bh = 0.22 + r() * 0.16, mk = BOOKS[Math.floor(r() * BOOKS.length)];
        if (axis === 'v') M[mk].box(u0 + 0.06, u1 - 0.06, sy + 0.045, sy + 0.045 + bh, p, Math.min(p + bw, pMax), 'xXzZY');
        else M[mk].box(p, Math.min(p + bw, pMax), sy + 0.045, sy + 0.045 + bh, v0 + 0.06, v1 - 0.06, 'xXzZY');
        p += bw + 0.008;
      }
    }
    solid(u0 - 0.04, u1 + 0.04, v0 - 0.04, v1 + 0.04, (u, v, o) => o.push([G, G + h + 0.15, 'wood']));
  }

  // ---- octagonal corner turret helper: face normal at k * PI/4, vertices at (k +- 0.5)*PI/4
  function octPt(cx, cz, ap, k, y) {
    const R = ap / Math.cos(Math.PI / 8), ang = (k + 0.5) * Math.PI / 4;
    return [cx + Math.cos(ang) * R, y, cz + Math.sin(ang) * R];
  }

  function noble({ plaster = 'plasterWhite', roof = 'slate', shutters = 'shutterBlue', seed = 13 } = {}) {
    const N = NOBLE, { W, D, t } = N, F0 = N.floor, G = N.ground, sTop = G + N.storey, j = N.jetty;
    const tP = TAN(N.pitch), Dr = D + j, vMid = (D - j) / 2, Hroof = (Dr / 2) * tP, ridge = sTop + Hroof;
    const r = rng(seed), lamps = [], spots = {};

    // ======== 1. STONE GROUND STOREY (ashlar outside, hallPlaster inside, t = 0.60) & OCTAGONAL TURRET
    const cross = (z, w, y0, y1) => ({ z, w, y0, spring: y1, kind: 'flat', mullion: true, transom: true, inner: 'roundels', depth: t, reveal: 'dressing' });
    const doorHole = (z, d) => ({ z, w: d.w, y0: 0, spring: d.spring, kind: 'round', glass: false, sill: false, depth: t, reveal: 'dressing', door: true });

    const frontHolesGround = [];
    const groundFaces = [
      {
        A: [0, 0], B: [W, 0], n: [0, -1],
        holes: (zOf) => [
          doorHole(zOf([N.frontDoor.u, 0]), N.frontDoor),
          cross(zOf([4.6, 0]), 1.25, 1.15, 3.05),
          cross(zOf([13.4, 0]), 1.25, 1.15, 3.05),
          cross(zOf([15.8, 0]), 1.25, 1.15, 3.05),
        ],
        inner: [[[t, 0], [W - t, 0], 'hallPlaster']],
      },
      {
        A: [0, D], B: [W, D], n: [0, 1],
        holes: (zOf) => [
          doorHole(zOf([N.gardenDoor.u, D]), N.gardenDoor),
          cross(zOf([2.8, D]), 1.15, 1.15, 2.95),
          cross(zOf([5.4, D]), 1.15, 1.15, 2.95),
          cross(zOf([12.6, D]), 1.15, 1.15, 2.95),
          cross(zOf([15.4, D]), 1.15, 1.15, 2.95),
        ],
        inner: [[[t, D], [W - t, D], 'hallPlaster']],
      },
      {
        A: [0, 0], B: [0, D], n: [-1, 0],
        holes: (zOf) => [
          cross(zOf([0, 2.4]), 1.15, 1.15, 2.95),
          cross(zOf([0, 9.2]), 1.15, 1.15, 2.95),
        ],
        inner: [[[0, t], [0, D - t], 'hallPlaster']],
      },
      {
        A: [W, 0], B: [W, D], n: [1, 0],
        holes: (zOf) => [
          cross(zOf([W, 2.4]), 1.15, 1.15, 2.95),
          cross(zOf([W, 5.8]), 1.15, 1.15, 2.95),
          cross(zOf([W, 9.2]), 1.15, 1.15, 2.95),
        ],
        inner: [[[W, t], [W, D - t], 'hallPlaster']],
      },
    ];
    groundFaces.forEach((f, fi) => side(f.A, f.B, f.n, (L, zOf) => {
      const holes = f.holes(zOf);
      if (fi === 0) frontHolesGround.push(...holes);
      face({ L, y0: DEEP, y1: G, out: 'ashlar', holes, reveal: 'dressing' });
      for (const h of holes) surround(h, h.door ? 0.28 : 0.22, 0.07, 'dressing');
      for (const [P0, P1, mk] of f.inner) {
        const z0 = Math.min(zOf(P0), zOf(P1)), z1 = Math.max(zOf(P0), zOf(P1));
        innerFaceBounds({ z0, z1, y0: F0 - 0.15, y1: G - 0.20, t, mk, holes });
      }
    }));

    // Stone Plinth along clear exterior walls, Quoins on corners away from Turret, String Course on E/W/Rear
    for (const [u0, u1] of [[0.6, N.frontDoor.u - N.frontDoor.w / 2 - 0.3], [N.frontDoor.u + N.frontDoor.w / 2 + 0.3, W]]) {
      M.dressing.box(u0, u1, -0.20, 0.50, -0.06, 0, 'zY');
    }
    for (const [u0, u1] of [[0, N.gardenDoor.u - N.gardenDoor.w / 2 - 0.3], [N.gardenDoor.u + N.gardenDoor.w / 2 + 0.3, W]]) {
      M.dressing.box(u0, u1, -0.20, 0.50, D, D + 0.06, 'ZY');
    }
    M.dressing.box(-0.06, 0, -0.20, 0.50, 0.6, D, 'xY');
    M.dressing.box(W, W + 0.06, -0.20, 0.50, 0, D, 'XY');
    // Dressed String Course at y = 3.66..3.80 along West, East & Rear (skip Front where jetty sits)
    M.dressing.box(-0.07, 0, 3.66, 3.80, 0.5, D + 0.07, 'xyY');
    M.dressing.box(W, W + 0.07, 3.66, 3.80, -0.07, D + 0.07, 'XyY');
    M.dressing.box(-0.07, W + 0.07, 3.66, 3.80, D, D + 0.07, 'xXyYZ');
    // Alternating corner quoins at NE (W, 0), SE (W, D), SW (0, D) — skip NW (0, 0) clasped by turret
    for (const [cx, cz, sx, sz] of [[W, 0, 1, -1], [W, D, 1, 1], [0, D, -1, 1]]) {
      for (let q = 0, y = 0.56; y < 3.55; q++, y += 0.50) {
        const lx = q % 2 ? 0.34 : 0.54, lz = q % 2 ? 0.54 : 0.34;
        const x0 = sx > 0 ? cx - lx : cx - 0.04, x1 = sx > 0 ? cx + 0.04 : cx + lx;
        const z0 = sz > 0 ? cz - lz : cz - 0.04, z1 = sz > 0 ? cz + 0.04 : cz + lz;
        M.dressing.box(x0, x1, y, y + 0.44, z0, z1, 'xXyYzZ');
      }
    }

    // Ceremonial Front Entrance Steps, Heraldic Shield (district.arms) & Twin Flanking Wall Lanterns
    {
      const fd = N.frontDoor;
      M.dressing.box(fd.u - 1.55, fd.u + 1.55, -0.10, 0.12, -0.78, 0, 'xXzZY');
      solid(fd.u - 1.55, fd.u + 1.55, -0.78, 0, (u, v, o) => o.push([SD, v < -0.36 ? 0.12 : 0.18, 'stone']));
      arms(at(fd.u, 3.48, -0.06, Math.PI), 0.72, shutters, 'steel', false, 'timber');
      for (const sd of [-1, 1]) {
        const lx = fd.u + sd * 1.48;
        stick('iron', [lx, 2.75, 0], [lx, 2.75, -0.38], 0.035);
        stick('iron', [lx, 2.40, 0], [lx, 2.73, -0.34], 0.024);
        lantern(lx, 2.22, -0.38, 1.0);
      }
      // Open Double Oak Front Doors folded neatly back inside hall
      openLeaf({ hinge: [fd.u - fd.w / 2, t - 0.02], into: [0, 1], w: fd.w / 2, y0: F0, spring: fd.spring, arch: fd.w / 2 });
      openLeaf({ hinge: [fd.u + fd.w / 2, t - 0.02], into: [0, 1], w: fd.w / 2, y0: F0, spring: fd.spring, arch: fd.w / 2, mk: 'hallWood' });
      // Rear Garden Steps & Open Double Garden Doors
      const gd = N.gardenDoor;
      M.dressing.box(gd.u - 1.45, gd.u + 1.45, -0.10, 0.12, D, D + 0.68, 'xXzZY');
      solid(gd.u - 1.45, gd.u + 1.45, D, D + 0.68, (u, v, o) => o.push([SD, v > D + 0.34 ? 0.12 : 0.18, 'stone']));
      openLeaf({ hinge: [gd.u - gd.w / 2, D - t + 0.02], into: [0, -1], w: gd.w / 2, y0: F0, spring: gd.spring, arch: gd.w / 2 });
      openLeaf({ hinge: [gd.u + gd.w / 2, D - t + 0.02], into: [0, -1], w: gd.w / 2, y0: F0, spring: gd.spring, arch: gd.w / 2 });
    }

    // ---- Octagonal Corner Turret at SW/Front-East corner (cx = -0.76, cz = -0.76), peak ~18.3 m
    {
      const T = N.turret, { cx, cz, a0, a1, top, spire } = T;
      const basePts = Array.from({ length: 8 }, (_, k) => { const p = octPt(cx, cz, a0, k, 0); return [p[0], p[2]]; });
      const plinthPts = Array.from({ length: 8 }, (_, k) => { const p = octPt(cx, cz, a0 + 0.06, k, 0); return [p[0], p[2]]; });
      M.dressing.prism(plinthPts, DEEP, 0.56, true);
      M.ashlar.prism(basePts, 0.56, 3.60, false);
      // Corbel collar flaring cleanly from a0 (y 3.60) to a1 (y 4.05) + upper octagon drum faces (timber-framed plasterWhite)
      for (let k = 0; k < 8; k++) {
        const k1 = (k + 1) % 8, angM = (k + 1) * Math.PI / 4, nx = Math.cos(angM), nz = Math.sin(angM);
        // k = 0: between k=0 (pi/8) and k=1 (3pi/8) -> midpoint = pi/4 (into house); actual face k has normal at (k+1)*PI/4
        poly('dressing', [octPt(cx, cz, a0, k, 3.60), octPt(cx, cz, a0, k1, 3.60), octPt(cx, cz, a1, k1, 4.05), octPt(cx, cz, a1, k, 4.05)], [nx, -0.4, nz]);
        const A = octPt(cx, cz, a1, k, 0), B = octPt(cx, cz, a1, k1, 0);
        const outward = nx + nz < 0.55;
        side([A[0], A[2]], [B[0], B[2]], [nx, nz], (L) => {
          const holes = outward ? [
            { z: L / 2, w: Math.min(0.46, L - 0.30), y0: 4.95, spring: 6.35, kind: 'flat', depth: 0.12 },
            { z: L / 2, w: Math.min(0.46, L - 0.30), y0: 8.05, spring: 9.65, kind: 'flat', depth: 0.12 },
          ] : [];
          face({ L, y0: 4.05, y1: top, out: plaster, holes, reveal: 'timber' });
          for (const y of [4.16, 7.12, top - 0.11]) beam(0, y, L, y, 0.22);
          beam(0.07, 4.26, 0.07, top - 0.22, 0.14);
          beam(L - 0.07, 4.26, L - 0.07, top - 0.22, 0.14);
          for (const h of holes) {
            beam(0.14, h.y0 - 0.07, L - 0.14, h.y0 - 0.07, 0.12);
            beam(0.14, h.spring + 0.07, L - 0.14, h.spring + 0.07, 0.11);
          }
        });
      }
      // Timber eave plate & tall octagonal slate spire + iron finial + heraldic banner vane
      const ao = a1 + 0.28, apex = [cx, top + spire, cz];
      for (let k = 0; k < 8; k++) {
        const k1 = (k + 1) % 8, angM = (k + 1) * Math.PI / 4, nx = Math.cos(angM), nz = Math.sin(angM);
        poly(roof, [octPt(cx, cz, ao, k, top - 0.12), octPt(cx, cz, ao, k1, top - 0.12), apex], [nx * spire, ao, nz * spire]);
        poly('wood', [octPt(cx, cz, a1, k, top), octPt(cx, cz, a1, k1, top), octPt(cx, cz, ao, k1, top - 0.12), octPt(cx, cz, ao, k, top - 0.12)], [0, -1, 0]);
      }
      put('iron', new THREE.CylinderGeometry(0.032, 0.055, 1.8, 8), at(cx, top + spire + 0.65, cz));
      put('iron', new THREE.SphereGeometry(0.10, 10, 8), at(cx, top + spire + 0.35, cz));
      M.iron.box(cx + 0.02, cx + 0.52, top + spire + 1.0, top + spire + 1.30, cz - 0.012, cz + 0.012);
      const aoR = ao / Math.cos(Math.PI / 8);
      solid(cx - aoR - 0.1, cx + aoR + 0.1, cz - aoR - 0.1, cz + aoR + 0.1, (u, v, o) => {
        if (u > 0.20 && v > -0.14) return;
        let d = 0;
        for (let k = 0; k < 8; k++) { const am = (k + 1) * Math.PI / 4; d = Math.max(d, (u - cx) * Math.cos(am) + (v - cz) * Math.sin(am)); }
        if (d > ao) return;
        const spireY = top - 0.12 + (spire + 0.12) * Math.max(0, 1 - d / ao);
        if (d <= a0 + 0.06) { o.push([SD, spireY, 'roof']); return; }
        o.push([d <= a1 ? 4.00 : top - 0.16, spireY, 'roof']);
      });
    }

    // ======== 2. GRAND HALL / SALON INTERIOR (floor y = 0.22, ceiling underside 3.78)
    {
      const rx0 = t, rx1 = W - t, rz0 = t, rz1 = D - t, ceilY = G - 0.22;
      M.hallPaving.box(rx0, rx1, F0 - 0.04, F0, rz0, rz1, 'Y');
      // Ceiling deck & heavy transverse oak beams leaving Stairwell (u >= 15.40, v 2.20..9.00) open!
      const swU = 15.40, swV0 = 2.20, swV1 = 9.00;
      for (const [bx0, bx1, bz0, bz1] of [[rx0, swU, rz0, rz1], [swU, rx1, rz0, swV0], [swU, rx1, swV1, rz1]]) {
        M.hallWood.box(bx0, bx1, ceilY, ceilY + 0.02, bz0, bz1, 'y');
      }
      for (let v = rz0 + 0.75; v < rz1 - 0.3; v += 1.45) {
        const beamU1 = v >= swV0 - 0.12 && v <= swV1 + 0.12 ? swU : rx1;
        M.hallTimber.box(rx0, beamU1, ceilY - 0.22, ceilY, v - 0.09, v + 0.09, 'yzZ');
      }
      // Heavy longitudinal summer beam & two carved oak ceiling posts along aisle
      M.hallTimber.box(8.85, 9.15, ceilY - 0.44, ceilY - 0.22, rz0, rz1, 'xXy');
      for (const vp of [3.5, 8.1]) {
        M.hallStone.box(7.38, 7.62, F0, F0 + 0.22, vp - 0.14, vp + 0.14, 'xXzZY');
        M.hallTimber.box(7.42, 7.58, F0 + 0.22, ceilY, vp - 0.08, vp + 0.08, 'xXzZ');
        collider(7.50, vp, 0.18, F0, ceilY);
        M.hallStone.box(10.38, 10.62, F0, F0 + 0.22, vp - 0.14, vp + 0.14, 'xXzZY');
        M.hallTimber.box(10.42, 10.58, F0 + 0.22, ceilY, vp - 0.08, vp + 0.08, 'xXzZ');
        collider(10.50, vp, 0.18, F0, ceilY);
      }

      // Ceremonial woven hall runner carpet (no bottom face, 1.5 cm proud of flagstones)
      M.leather.box(7.85, 10.15, F0, F0 + 0.015, 0.9, D - 0.9, 'xXzZY');
      M[shutters].box(8.02, 9.98, F0 + 0.015, F0 + 0.024, 1.08, D - 1.08, 'xXzZY');

      // Oak wainscoting along clear lower wall panels (skipping doors, windowsills low, hearth, stair)
      for (const [wa, wb, wz] of [[rx0 + 0.1, 7.4, rz0], [10.6, 13.8, rz0], [rx0 + 0.1, 7.5, rz1 - 0.04], [10.5, 15.2, rz1 - 0.04]]) {
        M.hallTimber.box(wa, wb, F0, F0 + 1.05, wz, wz + 0.04, wz === rz0 ? 'xXZY' : 'xXzY');
      }

      // Grand Carved Stone Hearth on West Wall (u 0.6..1.78, v 4.2..7.4) — Lamp 1 (flickering)
      {
        const u0 = rx0, uf = 1.78, vc = 5.8;
        for (const [a, b] of [[vc - 1.45, vc - 0.9], [vc + 0.9, vc + 1.45]]) M.hallStone.box(u0, uf, F0, F0 + 1.45, a, b, 'XYzZ');
        M.hallTimber.box(u0, uf + 0.12, F0 + 1.45, F0 + 1.74, vc - 1.60, vc + 1.60, 'XyYzZ');
        const y0 = F0 + 1.74, b0 = [uf, vc - 1.45, vc + 1.45], b1 = [1.28, vc - 1.0, vc + 1.0];
        poly('hallPlaster', [[b0[0], y0, b0[1]], [b0[0], y0, b0[2]], [b1[0], ceilY, b1[2]], [b1[0], ceilY, b1[1]]], [1, 0.25, 0]);
        poly('hallPlaster', [[u0, y0, b0[1]], [b0[0], y0, b0[1]], [b1[0], ceilY, b1[1]], [u0, ceilY, b1[1]]], [0, 0.1, -1]);
        poly('hallPlaster', [[b0[0], y0, b0[2]], [u0, y0, b0[2]], [u0, ceilY, b1[2]], [b1[0], ceilY, b1[2]]], [0, 0.1, 1]);
        arms(at(uf + 0.12, F0 + 2.55, vc, Math.PI / 2), 0.78, shutters, 'steel', false, 'hallTimber');
        M.iron.box(u0, 1.04, F0, F0 + 1.45, vc - 0.9, vc + 0.9, 'X');
        M.hallStone.box(1.04, 2.35, F0, F0 + 0.05, vc - 1.25, vc + 1.25, 'YXzZ');
        M.glow.box(1.14, 1.64, F0 + 0.05, F0 + 0.11, vc - 0.55, vc + 0.55, 'Y');
        for (const [a, b] of [[[1.20, F0 + 0.14, vc - 0.5], [1.58, F0 + 0.14, vc + 0.45]], [[1.58, F0 + 0.15, vc - 0.45], [1.22, F0 + 0.18, vc + 0.5]], [[1.16, F0 + 0.25, vc - 0.3], [1.48, F0 + 0.28, vc + 0.35]]]) {
          stick('timber', a, b, 0.14, 0.14);
        }
        for (const [dv, h] of [[-0.3, 0.44], [0.02, 0.62], [0.3, 0.40], [-0.12, 0.32], [0.18, 0.36]]) flame(1.40 + (dv > 0 ? -0.05 : 0.04), F0 + 0.13, vc + dv, h);
        solid(u0, uf + 0.12, vc - 1.60, vc + 1.60, (u, v, o) => o.push([SD, ceilY, 'stone']));
        lamps.push([1.85, F0 + 0.65, vc, 2.2]);
      }

      // Banquet Table (u 4.6..5.9, v 3.3..7.7) + 8 Carved Chairs + Goblets & Candlesticks
      {
        const tx0 = 4.65, tx1 = 5.85, tz0 = 3.3, tz1 = 7.7, ty = F0 + 0.78;
        M.hallWood.box(tx0, tx1, ty - 0.06, ty, tz0, tz1, 'xXyYzZ');
        for (const zt of [tz0 + 0.42, tz1 - 0.42]) {
          M.hallTimber.box(tx0 + 0.14, tx1 - 0.14, F0 + 0.07, ty - 0.06, zt - 0.05, zt + 0.05, 'xXzZ');
          M.hallTimber.box(tx0 + 0.08, tx1 - 0.08, F0, F0 + 0.07, zt - 0.09, zt + 0.09, 'xXzZY');
        }
        M.hallTimber.box(5.21, 5.29, F0 + 0.34, F0 + 0.44, tz0 + 0.42, tz1 - 0.42, 'xXyY');
        M[shutters].box(tx0 + 0.24, tx1 - 0.24, ty, ty + 0.015, tz0 + 0.20, tz1 - 0.20, 'xXzZY');
        for (const zv of [4.2, 6.8]) candleAt(5.25, ty + 0.015, zv, 0.16);
        for (const [gx, gz] of [[4.95, 4.7], [5.55, 5.2], [4.95, 5.9], [5.55, 6.3], [5.00, 7.2]]) {
          put('steel', new THREE.CylinderGeometry(0.045, 0.032, 0.14, 10), at(gx, ty + 0.085, gz));
        }
        solid(tx0, tx1, tz0, tz1, (u, v, o) => o.push([SD, ty, 'wood']));
        for (const zv of [4.2, 5.5, 6.8]) { chairAt(4.15, F0, zv, -Math.PI / 2, shutters); chairAt(6.35, F0, zv, Math.PI / 2, shutters); }
        chairAt(5.25, F0, 2.72, 0, shutters);
        chairAt(5.25, F0, 8.28, Math.PI, shutters);
      }

      // Sideboard along Front-East Wall (u 11.4..14.0, v 0.62..1.30) & Tapestries
      M.hallWood.box(11.4, 14.0, F0, F0 + 0.92, rz0 + 0.02, rz0 + 0.68, 'xXzZ');
      M.hallTimber.box(11.35, 14.05, F0 + 0.92, F0 + 0.98, rz0 + 0.02, rz0 + 0.72, 'xXyYzZ');
      put('steel', new THREE.CylinderGeometry(0.18, 0.15, 0.04, 14), at(12.2, F0 + 1.00, rz0 + 0.35));
      put('steel', new THREE.CylinderGeometry(0.08, 0.11, 0.28, 10), at(13.2, F0 + 1.12, rz0 + 0.35));
      solid(11.35, 14.05, rz0, rz0 + 0.74, (u, v, o) => o.push([SD, F0 + 0.98, 'wood']));
      for (const [tu, tv, dry] of [[12.6, rz0 + 0.02, 0], [3.6, rz1 - 0.02, Math.PI]]) {
        M.hallTimber.box(tu - 0.85, tu + 0.85, F0 + 3.05, F0 + 3.12, tv - 0.03, tv + 0.03, 'xXyYzZ');
        M[shutters].box(tu - 0.72, tu + 0.72, F0 + 1.25, F0 + 3.05, dry === 0 ? tv + 0.01 : tv - 0.04, dry === 0 ? tv + 0.04 : tv - 0.01, 'xXyYzZ');
      }

      // 2 Hanging Iron Chandeliers along Main Aisle — Lamps 2 & 3
      for (const zv of [3.5, 8.1]) {
        chandelier(9.0, 2.72, zv, ceilY - 0.44, 0.72);
        lamps.push([9.0, 2.86, zv, 1.3]);
      }

      // Grand Interior Oak Staircase (u 15.55..17.35, v 2.6..9.0, 21 risers ascending South -> North +v from F0 0.22 to G 4.00)
      {
        const St = N.stair, rise = (G - F0) / St.n, going = (St.v1 - St.v0) / St.n;
        const treadAt = (v) => (v <= St.v0 ? F0 : v >= St.v1 ? G : F0 + (G - F0) * ((v - St.v0) / (St.v1 - St.v0)));
        for (let i = 0; i < St.n; i++) {
          const y = F0 + (i + 1) * rise, va = St.v0 + i * going;
          M.hallWood.box(St.u0 + 0.04, St.u1 - 0.02, y - rise, y - 0.05, va, va + 0.05, 'z');
          M.hallWood.box(St.u0 + 0.04, St.u1 - 0.02, y - 0.05, y, va - 0.02, va + going + 0.01, 'xXyYzZ');
          M.hallWood.box(St.u0 - 0.01, St.u0 + 0.03, y + 0.02, y + 0.94, va + going * 0.5 - 0.025, va + going * 0.5 + 0.025, 'xXzZ');
        }
        // Solid Oak Under-Stair Panelling along West stringer + Newel Post + Handrail
        poly('hallTimber', [[St.u0 - 0.04, F0, St.v0], [St.u0 - 0.04, F0, St.v1], [St.u0 - 0.04, G, St.v1]], [-1, 0, 0]);
        stick('hallTimber', [St.u0, F0, St.v0], [St.u0, G, St.v1], 0.09, 0.26);
        M.hallTimber.box(St.u0 - 0.08, St.u0 + 0.08, F0, F0 + 1.18, St.v0 - 0.08, St.v0 + 0.08, 'xXyYzZ');
        stick('hallTimber', [St.u0, F0 + 1.04, St.v0], [St.u0, G + 0.98, St.v1], 0.09, 0.08);
        solid(St.u0 - 0.02, St.u1 + 0.05, St.v0 - 0.05, St.v1 - 0.01, (u, v, o) => o.push([SD, treadAt(v), 'wood']));
        solid(St.u0 - 0.30, St.u0 - 0.04, St.v0 - 0.05, St.v1 - 0.05, (u, v, o) => o.push([SD, treadAt(v) + 1.02, 'wood']));
      }
    }

    // ======== 3. UPPER TIMBER STOREY (y 4.00..7.10, single front jetty 0.36 m) & STEEP 52° SLATE GABLE ROOF
    const upperFrontHoles = [];
    {
      const postsOf = (L) => { const n = Math.max(2, Math.round(L / 1.45)), st = L / n; return Array.from({ length: n + 1 }, (_, i) => i * st); };
      const upperWinsFront = (zOf) => [2.6, 5.2, 9.0, 11.4, 13.8, 16.4].map((u) => ({
        z: zOf([u, -j]), w: 0.92, y0: G + 0.95, spring: sTop - 0.42, kind: 'flat', depth: 0.14,
      }));
      side([0, 0], [W, 0], [0, -1], (L, zOf) => {
        const holes = upperWinsFront(zOf);
        const zb = zOf([0.38, 0]);
        jetty({ z0: 0, z1: zb, y: G - 0.20, out: j,
          posts: postsOf(L).filter((z) => !holes.some((h) => Math.abs(z - h.z) < h.w / 2 + 0.42)) });
      });

      const timberWall = (L, holes, hasShutters = true) => {
        face({ L, y0: G, y1: sTop, out: plaster, holes, reveal: 'timber' });
        beam(0.05, G + 0.13, L - 0.05, G + 0.13, 0.24);
        beam(0.05, sTop - 0.13, L - 0.05, sTop - 0.13, 0.24);
        const posts = postsOf(L);
        for (let i = 0; i < posts.length; i++) {
          const z = Math.min(L - 0.15, Math.max(0.15, posts[i]));
          if (holes.some((h) => Math.abs(z - h.z) < h.w / 2 + 0.10)) continue;
          beam(z, G + 0.25, z, sTop - 0.25, i === 0 || i === posts.length - 1 ? 0.28 : 0.18);
        }
        for (const h of holes) {
          if (h.door) {
            for (const sd of [-1, 1]) beam(h.z + sd * (h.w / 2 + 0.08), G + 0.04, h.z + sd * (h.w / 2 + 0.08), sTop - 0.24, 0.18);
            beam(h.z - h.w / 2 - 0.14, h.spring + 0.08, h.z + h.w / 2 + 0.14, h.spring + 0.08, 0.20);
            continue;
          }
          for (const sd of [-1, 1]) beam(h.z + sd * (h.w / 2 + 0.07), G + 0.25, h.z + sd * (h.w / 2 + 0.07), sTop - 0.24, 0.14);
          beam(h.z - h.w / 2 - 0.12, h.y0 - 0.08, h.z + h.w / 2 + 0.12, h.y0 - 0.08, 0.14);
          beam(h.z - h.w / 2 - 0.12, h.spring + 0.08, h.z + h.w / 2 + 0.12, h.spring + 0.08, 0.14);
          if (hasShutters && shutters) for (const sd of [-1, 1]) {
            const za = h.z + sd * (h.w / 2 + 0.03), zb = za + sd * (h.w / 2);
            M[shutters].box(-0.095, -0.055, h.y0, h.spring, Math.min(za, zb), Math.max(za, zb));
          }
        }
      };

      const bd = N.balconyDoor;
      const rearHoles = (zOf) => [
        { z: zOf([bd.u, D]), w: bd.w, y0: G + 0.02, spring: G + bd.h, kind: 'flat', glass: false, door: true, depth: 0.14 },
        ...[2.8, 5.2, 13.0, 15.8].map((u) => ({ z: zOf([u, D]), w: 0.90, y0: G + 0.95, spring: sTop - 0.42, kind: 'flat', depth: 0.14 })),
      ];
      const sideHoles = (L, zOf, u) => [2.4, 9.2].map((v) => ({ z: zOf([u, v]), w: 0.88, y0: G + 0.95, spring: sTop - 0.42, kind: 'flat', depth: 0.14 }));

      const decorateInside = (holes, z0, z1) => {
        innerFaceBounds({ z0, z1, y0: G - 0.02, y1: sTop - 0.16, t: 0.22, mk: 'hallPlaster', holes });
        for (const h of holes) {
          reveal(h, 0.14, 0.22, 'hallTimber');
          if (h.glass !== false) M.roundels.take(pane(h), ROT_OUT.clone().setPosition(0.18, 0, 0), true);
        }
      };

      side([0, -j], [W, -j], [0, -1], (L, zOf) => {
        const holes = upperWinsFront(zOf);
        upperFrontHoles.push(...holes);
        timberWall(L, holes, true);
        decorateInside(holes, 0.22, L - 0.22);
      });
      side([0, D], [W, D], [0, 1], (L, zOf) => {
        const holes = rearHoles(zOf);
        timberWall(L, holes, true);
        decorateInside(holes, 0.22, L - 0.22);
      });
      side([0, -j], [0, D], [-1, 0], (L, zOf) => {
        const holes = sideHoles(L, zOf, 0);
        timberWall(L, holes, false);
        decorateInside(holes, 0.22, L - 0.22);
      });
      side([W, -j], [W, D], [1, 0], (L, zOf) => {
        const holes = sideHoles(L, zOf, W);
        timberWall(L, holes, false);
        decorateInside(holes, 0.22, L - 0.22);
      });
    }

    // Steep 52° Slate Gable Roof + 2 Front Roof Dormers + West Stone Chimney Stack (peak 15.8 m)
    const over = 0.48, gab = 0.36, ye = sTop - over * tP, thR = 0.18, u0r = -gab, u1r = W + gab;
    const roofTop = (u, v) => {
      if (v > D) return 6.72 - Math.max(0, v - D) * 0.24;
      let y = sTop + (Dr / 2 - Math.abs(v - vMid)) * tP;
      for (const du of [5.2, 12.6]) {
        if (u > du - 0.85 && u < du + 0.85 && v >= -j - 0.1 && v < 4.5) {
          y = Math.max(y, 8.95 + (0.85 - Math.abs(u - du)) * 1.15);
        }
      }
      return y;
    };
    {
      const nF = [0, (Dr / 2 + over) / Math.hypot(Dr / 2 + over, Hroof + over * tP), -(Hroof + over * tP) / Math.hypot(Dr / 2 + over, Hroof + over * tP)];
      const nB = [0, (Dr / 2) / Math.hypot(Dr / 2, Hroof), Hroof / Math.hypot(Dr / 2, Hroof)];
      poly(roof, [[u0r, ye, -j - over], [u1r, ye, -j - over], [u1r, ridge, vMid], [u0r, ridge, vMid]], nF);
      poly('wood', [[u0r, ye - thR, -j - over], [u1r, ye - thR, -j - over], [u1r, ye, -j - over], [u0r, ye, -j - over]], [0, 0, -1]);
      poly('wood', [[u0r, ye - thR, -j - over], [u1r, ye - thR, -j - over], [u1r, sTop - thR, -j], [u0r, sTop - thR, -j]], [0, -1, 0]);
      // Rear slope extends 6 cm past v = D (cleanly above balcony roof)
      const vBk = D + 0.06, yeBk = sTop - 0.06 * tP;
      poly(roof, [[u0r, yeBk, vBk], [u1r, yeBk, vBk], [u1r, ridge, vMid], [u0r, ridge, vMid]], nB);
      poly('wood', [[u0r, yeBk - 0.12, vBk], [u1r, yeBk - 0.12, vBk], [u1r, yeBk, vBk], [u0r, yeBk, vBk]], [0, 0, 1]);
      poly('wood', [[u0r, yeBk - 0.12, vBk], [u1r, yeBk - 0.12, vBk], [u1r, sTop - 0.12, D], [u0r, sTop - 0.12, D]], [0, -1, 0]);
      M.dressing.box(u0r - 0.03, u1r + 0.03, ridge - 0.06, ridge + 0.16, vMid - 0.16, vMid + 0.16);
      // Gable triangles & proud verges on West (u = 0) & East (u = W)
      for (const [ux, sx] of [[0, -1], [W, 1]]) {
        const vx = ux === 0 ? u0r : u1r;
        poly(plaster, [[ux, sTop, -j], [ux, sTop, D], [ux, ridge, vMid]], [sx, 0, 0]);
        poly('wood', [[vx, ye - thR, -j - over], [vx, ridge - thR, vMid], [vx, ridge, vMid], [vx, ye, -j - over]], [sx, 0, 0]);
        poly('wood', [[vx, yeBk - thR, vBk], [vx, ridge - thR, vMid], [vx, ridge, vMid], [vx, yeBk, vBk]], [sx, 0, 0]);
        side([ux, -j], [ux, D], [sx, 0], (Lr) => {
          const yc = sTop + Hroof * 0.5;
          beam(0.15, sTop + 0.12, Lr - 0.15, sTop + 0.12, 0.24);
          beam(Lr / 4, yc, Lr * 3 / 4, yc, 0.20);
          beam(Lr / 2, sTop + 0.24, Lr / 2, ridge - 0.4, 0.20);
          beam(0.25, sTop + 0.25, Lr / 2 - 0.15, ridge - 0.35, 0.20);
          beam(Lr - 0.25, sTop + 0.25, Lr / 2 + 0.15, ridge - 0.35, 0.20);
        });
      }
      // 2 Front Dormers (du = 5.2, 12.6): face at z = 0.85, cheeks strictly above slope at x0/x1 -> back to valley (zero coplanar!)
      for (const du of [5.2, 12.6]) {
        const dw = 1.44, dBase = sTop + (0.85 + j) * tP + 0.02, dEave = dBase + 1.05, dPeak = dEave + (dw / 2 + 0.15) * 1.15;
        const dx0 = du - dw / 2, dx1 = du + dw / 2, dzF = 0.85, dzB = dzF + (dEave - sTop) / tP + j + 0.05;
        const zPk = dzF + (dPeak - sTop) / tP + j + 0.02;
        for (const [cx, sx] of [[dx0, -1], [dx1, 1]]) {
          poly(plaster, [[cx, dBase, dzF], [cx, dEave, dzF], [cx, dEave, dzB]], [sx, 0, 0]);
        }
        side([dx0, dzF], [dx1, dzF], [0, -1], (Lw) => {
          face({ L: Lw, y0: dBase, y1: dEave, out: plaster, holes: [{ z: Lw / 2, w: 0.72, y0: dBase + 0.14, spring: dEave - 0.12, kind: 'flat', depth: 0.10 }], reveal: 'timber' });
        });
        poly(plaster, [[dx0, dEave, dzF], [dx1, dEave, dzF], [du, dPeak, dzF]], [0, 0, -1]);
        poly(roof, [[dx0 - 0.14, dEave - 0.10, dzF - 0.18], [du, dPeak, dzF - 0.18], [du, dPeak, zPk], [dx0 - 0.14, dEave - 0.10, dzB]], [-1.1, 1, 0]);
        poly(roof, [[dx1 + 0.14, dEave - 0.10, dzF - 0.18], [dx1 + 0.14, dEave - 0.10, dzB], [du, dPeak, zPk], [du, dPeak, dzF - 0.18]], [1.1, 1, 0]);
        poly('wood', [[dx0 - 0.14, dEave - 0.20, dzF - 0.18], [du, dPeak - 0.10, dzF - 0.18], [du, dPeak, dzF - 0.18], [dx0 - 0.14, dEave - 0.10, dzF - 0.18]], [0, 0, -1]);
        poly('wood', [[dx1 + 0.14, dEave - 0.20, dzF - 0.18], [dx1 + 0.14, dEave - 0.10, dzF - 0.18], [du, dPeak, dzF - 0.18], [du, dPeak - 0.10, dzF - 0.18]], [0, 0, -1]);
        M.dressing.box(du - 0.08, du + 0.08, dPeak - 0.04, dPeak + 0.08, dzF - 0.18, zPk);
      }
      // Tall West Dressed Stone Chimney Stack rising from Hearth (u 0.42..1.38, v 5.15..6.45, top y 15.8)
      M.ashlar.box(0.42, 1.38, 13.0, 15.35, 5.15, 6.45, 'xXzZ');
      M.dressing.box(0.36, 1.44, 15.35, 15.55, 5.09, 6.51, 'xXyYzZ');
      for (const zv of [5.50, 6.10]) put('dressing', new THREE.CylinderGeometry(0.16, 0.19, 0.45, 10), at(0.90, 15.77, zv));
      solid(0.36, 1.44, 5.09, 6.51, (u, v, o) => o.push([13.0, 15.65, 'stone']));
    }

    // ======== 4. WALKABLE 2ND FLOOR (+4.00 m): UPPER HALLWAY, PRIVATE LIBRARY & MASTER BEDROOM
    {
      const rx0 = 0.22, rx1 = W - 0.22, rz0 = -j + 0.22, rz1 = D - 0.22, ceilY = sTop - 0.16;
      const swU = 15.40, swV0 = 2.20, swV1 = 9.00;
      // Upper floorboards (3 rects skipping stairwell) & ceiling deck
      for (const [bx0, bx1, bz0, bz1] of [[rx0, swU, rz0, rz1], [swU, rx1, rz0, swV0], [swU, rx1, swV1, rz1]]) {
        M.hallBoards.box(bx0, bx1, G - 0.04, G, bz0, bz1, 'Y');
      }
      M.hallWood.box(rx0, rx1, ceilY - 0.02, ceilY, rz0, rz1, 'y');
      for (let v = rz0 + 0.7; v < rz1 - 0.3; v += 1.3) M.hallTimber.box(rx0, rx1, ceilY - 0.18, ceilY - 0.02, v - 0.07, v + 0.07, 'yzZ');

      // Stairwell Guard Balustrade on 2nd Floor (u = 15.32 along v 2.20..9.00, v = 2.20 along u 15.32..rx1)
      stick('hallTimber', [15.32, G + 0.96, swV0], [15.32, G + 0.96, swV1], 0.09, 0.08);
      stick('hallTimber', [15.32, G + 0.10, swV0], [15.32, G + 0.10, swV1], 0.08, 0.07);
      for (let v = swV0 + 0.24; v < swV1 - 0.16; v += 0.26) M.hallWood.box(15.30, 15.34, G + 0.13, G + 0.92, v - 0.02, v + 0.02, 'xXzZ');
      stick('hallTimber', [15.32, G + 0.96, swV0], [rx1, G + 0.96, swV0], 0.09, 0.08);
      for (let u = 15.56; u < rx1 - 0.16; u += 0.26) M.hallWood.box(u - 0.02, u + 0.02, G + 0.13, G + 0.92, swV0 - 0.02, swV0 + 0.02, 'xXzZ');
      M.hallTimber.box(15.26, 15.38, G, G + 1.06, swV0 - 0.06, swV0 + 0.06, 'xXyYzZ');
      M.hallTimber.box(15.26, 15.38, G, G + 1.06, swV1 - 0.06, swV1 + 0.06, 'xXyYzZ');
      solid(15.24, 15.40, swV0, swV1, (u, v, o) => o.push([G, G + 1.02, 'wood']));
      solid(15.24, rx1, swV0 - 0.08, swV0 + 0.08, (u, v, o) => o.push([G, G + 1.02, 'wood']));

      // Interior Partition Walls (non-overlapping segments; ALL solids strictly start at G!)
      const partWallU = (ux0, ux1, va, vb, door) => {
        const len = vb - va, dZ = door.v - va, dH = G + door.h;
        side([ux0, va], [ux0, vb], [-1, 0], () => {
          face({ L: len, y0: G, y1: ceilY, t: ux1 - ux0, out: 'hallPlaster', inn: 'hallPlaster', reveal: 'hallTimber',
            holes: door ? [{ z: dZ, w: door.w, y0: G + 0.01, spring: dH, kind: 'flat', glass: false }] : [] });
        });
        solid(ux0, ux1, va, vb, (u, v, o) => {
          if (door && Math.abs(v - door.v) < door.w / 2) { o.push([dH, ceilY, 'wood']); return; }
          o.push([G, ceilY, 'wood']);
        });
      };
      const partWallV = (ua, ub, vz0, vz1, door) => {
        const len = ub - ua, dZ = door.u - ua, dH = G + door.h;
        side([ua, vz0], [ub, vz0], [0, -1], (L, zOf) => {
          face({ L: len, y0: G, y1: ceilY, t: vz1 - vz0, out: 'hallPlaster', inn: 'hallPlaster', reveal: 'hallTimber',
            holes: door ? [{ z: zOf([door.u, vz0]), w: door.w, y0: G + 0.01, spring: dH, kind: 'flat', glass: false }] : [] });
        });
        solid(ua, ub, vz0, vz1, (u, v, o) => {
          if (door && Math.abs(u - door.u) < door.w / 2) { o.push([dH, ceilY, 'wood']); return; }
          o.push([G, ceilY, 'wood']);
        });
      };
      // West Partition dividing Library (u < 7.10) with 1.6 m open doorway at v = 9.0..10.6
      partWallU(7.10, 7.30, rz0, rz1, { v: 9.8, w: 1.6, h: 2.25 });
      // Bedroom South-to-Hallway Partition (v 8.00..8.20, u 7.30..15.16) with 1.6 m open doorway at u = 10.8..12.4
      partWallV(7.30, 15.16, 8.00, 8.20, { u: 11.6, w: 1.6, h: 2.25 });
      // East Partition screening Stairwell from Master Bedroom (u 15.16..15.36, v -0.14..8.20, doorway-free)
      partWallU(15.16, 15.36, rz0, 8.20, null);

      // Upper Hallway Hanging Lantern (Lamp 4) + Balcony Door Leaf (open into hallway)
      stick('iron', [11.6, ceilY, 9.8], [11.6, G + 2.42, 9.8], 0.02);
      lantern(11.6, G + 2.12, 9.8, 1.05);
      lamps.push([11.6, G + 2.25, 9.8, 1.1]);
      openLeaf({ hinge: [N.balconyDoor.u - N.balconyDoor.w / 2, D - 0.22], into: [0, -1], w: N.balconyDoor.w, y0: G, flat: G + N.balconyDoor.h });

      // ---- WEST ROOM: PRIVATE LIBRARY & STUDY (u 0.22..7.10, v -0.14..11.38)
      // Chimney Breast against West wall
      M.hallStone.box(rx0, 1.10, G, ceilY, 4.7, 6.9, 'XzZ');
      M.hallTimber.box(rx0, 1.20, G + 1.48, G + 1.68, 4.55, 7.05, 'XyYzZ');
      arms(at(1.21, G + 2.22, 5.8, Math.PI / 2), 0.62, shutters, 'steel', false, 'hallTimber');
      solid(rx0, 1.20, 4.55, 7.05, (u, v, o) => o.push([G, ceilY, 'stone']));
      // Floor-to-ceiling Oak Bookshelves along East partition & Front wall
      bookshelf(6.48, 0.70, 6.80, 0.56, 2.42, 'v', -1, r);
      bookshelf(1.20, 0.75, 3.20, 0.52, 2.42, 'u', 1, r);
      // Scholar's Reading Desk (u 2.8..4.8, v 2.0..2.95) + Open Tome + Armillary Globe + Candle (Lamp 5) + Armchair
      {
        const dx0 = 2.8, dx1 = 4.8, dz0 = 2.0, dz1 = 2.95, dy = G + 0.76;
        M.hallWood.box(dx0, dx1, dy - 0.06, dy, dz0, dz1, 'xXyYzZ');
        for (const [lx, lz] of [[dx0 + 0.08, dz0 + 0.08], [dx1 - 0.08, dz0 + 0.08], [dx0 + 0.08, dz1 - 0.08], [dx1 - 0.08, dz1 - 0.08]]) {
          M.hallTimber.box(lx - 0.04, lx + 0.04, G, dy - 0.06, lz - 0.04, lz + 0.04, 'xXzZ');
        }
        // Open book + parchment scroll
        M.leather.box(3.35, 3.92, dy, dy + 0.02, 2.30, 2.72, 'xXzZY');
        for (const sd of [-1, 1]) poly('parchment', [[3.63, dy + 0.045, 2.34], [3.63 + sd * 0.24, dy + 0.025, 2.34], [3.63 + sd * 0.24, dy + 0.025, 2.68], [3.63, dy + 0.045, 2.68]], [0, 1, 0]);
        // Small Brass/Steel Armillary Sphere
        put('iron', new THREE.CylinderGeometry(0.11, 0.14, 0.06, 10), at(4.32, dy + 0.03, 2.45));
        put('steel', new THREE.TorusGeometry(0.15, 0.014, 6, 18), at(4.32, dy + 0.22, 2.45));
        put('steel', new THREE.TorusGeometry(0.15, 0.014, 6, 18).rotateY(Math.PI / 2), at(4.32, dy + 0.22, 2.45));
        candleAt(3.05, dy, 2.32, 0.17);
        lamps.push([3.05, dy + 0.28, 2.32, 1.0]);
        solid(dx0, dx1, dz0, dz1, (u, v, o) => o.push([G, dy, 'wood']));
        chairAt(3.65, G, 3.45, Math.PI, shutters);
      }
      // Rear-West Study Table + Reading Chair
      M.hallWood.box(1.5, 3.1, G + 0.70, G + 0.76, 8.6, 9.6, 'xXyYzZ');
      for (const [lx, lz] of [[1.6, 8.7], [3.0, 8.7], [1.6, 9.5], [3.0, 9.5]]) M.hallTimber.box(lx - 0.04, lx + 0.04, G, G + 0.70, lz - 0.04, lz + 0.04, 'xXzZ');
      M.parchment.box(1.85, 2.45, G + 0.76, G + 0.78, 8.85, 9.35, 'xXzZY');
      solid(1.5, 3.1, 8.6, 9.6, (u, v, o) => o.push([G, G + 0.76, 'wood']));
      chairAt(2.30, G, 10.1, Math.PI, 'leather');
      M[shutters].box(2.0, 5.2, G, G + 0.015, 4.4, 7.4, 'xXzZY');

      // ---- EAST ROOM: MASTER BEDROOM (u 7.30..15.16, v -0.14..8.00)
      {
        // Four-Poster Canopy Bed (u 7.45..9.85, v 2.6..5.0)
        const bx0 = 7.50, bx1 = 9.85, bz0 = 2.65, bz1 = 4.95;
        M.hallWood.box(bx0, bx1, G + 0.22, G + 0.50, bz0, bz1, 'xXyYzZ');
        M.parchment.box(bx0 + 0.08, bx1 - 0.08, G + 0.50, G + 0.66, bz0 + 0.08, bz1 - 0.08, 'xXzZY');
        M[shutters].box(bx0 + 0.65, bx1 - 0.06, G + 0.54, G + 0.69, bz0 + 0.05, bz1 - 0.05, 'xXzZY');
        M.leather.box(bx0 + 0.95, bx1 - 0.12, G + 0.69, G + 0.73, bz0 + 0.22, bz1 - 0.22, 'xXzZY');
        for (const pz of [bz0 + 0.55, bz1 - 0.55]) M.parchment.box(bx0 + 0.16, bx0 + 0.58, G + 0.66, G + 0.80, pz - 0.32, pz + 0.32, 'xXzZY');
        for (const [px, pz] of [[bx0 + 0.06, bz0 + 0.06], [bx1 - 0.06, bz0 + 0.06], [bx0 + 0.06, bz1 - 0.06], [bx1 - 0.06, bz1 - 0.06]]) {
          M.hallTimber.box(px - 0.055, px + 0.055, G, G + 2.30, pz - 0.055, pz + 0.055, 'xXzZ');
          collider(px, pz, 0.10, G, G + 2.30);
        }
        M.hallTimber.box(bx0, bx1, G + 2.26, G + 2.34, bz0, bz1, 'xXyYzZ');
        M[shutters].box(bx0 - 0.03, bx1 + 0.03, G + 2.02, G + 2.26, bz0 - 0.03, bz1 + 0.03, 'xXzZ');
        solid(bx0, bx1, bz0, bz1, (u, v, o) => o.push([G, G + 0.72, 'wood']));
        // Woven Rug
        M.leather.box(10.3, 13.6, G, G + 0.015, 2.2, 5.4, 'xXzZY');
        M[shutters].box(10.5, 13.4, G + 0.015, G + 0.024, 2.4, 5.2, 'xXzZY');
        // Nightstand + Candle (Lamp 6)
        M.hallWood.box(7.52, 8.20, G, G + 0.66, 1.70, 2.38, 'xXzZY');
        candleAt(7.86, G + 0.66, 2.04, 0.16);
        lamps.push([7.86, G + 0.94, 2.04, 1.0]);
        solid(7.52, 8.20, 1.70, 2.38, (u, v, o) => o.push([G, G + 0.66, 'wood']));
        // Iron-strapped Noble Chest at foot of bed
        M.hallWood.box(10.35, 11.05, G, G + 0.56, 3.10, 4.50, 'xXzZ');
        M.hallTimber.box(10.33, 11.07, G + 0.56, G + 0.62, 3.08, 4.52, 'xXyYzZ');
        for (const z of [3.32, 3.80, 4.28]) M.iron.box(10.32, 11.08, G, G + 0.63, z - 0.025, z + 0.025, 'xXzZY');
        solid(10.33, 11.07, 3.08, 4.52, (u, v, o) => o.push([G, G + 0.63, 'wood']));
        // Carved Wardrobe along East Partition (u 14.32..15.14, v 1.4..4.4)
        M.hallTimber.box(14.34, 15.14, G, G + 2.22, 1.4, 4.4, 'xyYzZ');
        M.hallWood.box(14.32, 14.34, G + 0.08, G + 2.14, 1.5, 4.3, 'x');
        solid(14.32, 15.14, 1.4, 4.4, (u, v, o) => o.push([G, G + 2.24, 'wood']));
      }
    }

    // ======== 5. REAR VIEWING BALCONY / LOGGIA (u 5.4..12.6, v 11.6..13.5, floor y = 4.00)
    {
      const B = N.balcony, gv1 = B.v1, bRoofTop = 6.72, bRoofEave = 6.18;
      // Balcony stone-trimmed deck + 4 columns CLEAR of both 9.0 m doorways!
      M.dressing.box(B.u0, B.u1, G - 0.28, G, D, gv1, 'xXyYzZ');
      M.wood.box(B.u0 + 0.14, B.u1 - 0.14, G - 0.02, G + 0.01, D, gv1 - 0.14, 'Y');
      const cols = [5.62, 7.65, 10.35, 12.38];
      for (const u of cols) {
        M.dressing.box(u - 0.16, u + 0.16, 0.03, 0.28, gv1 - 0.30, gv1, 'xXzZY');
        M.timber.box(u - 0.11, u + 0.11, 0.28, G - 0.28, gv1 - 0.26, gv1 - 0.04, 'xXzZ');
        M.timber.box(u - 0.10, u + 0.10, G, bRoofEave - 0.05, gv1 - 0.25, gv1 - 0.05, 'xXzZ');
        collider(u, gv1 - 0.15, 0.18, 0.03, bRoofEave);
        for (const sd of [-1, 1]) {
          if ((sd < 0 && u < B.u0 + 0.5) || (sd > 0 && u > B.u1 - 0.5)) continue;
          stick('timber', [u + sd * 0.1, bRoofEave - 0.65, gv1 - 0.15], [u + sd * 0.65, bRoofEave - 0.08, gv1 - 0.15], 0.10, 0.11);
        }
      }
      // Balcony balustrade along rear (v = gv1 - 0.15) & ends
      const vz = gv1 - 0.15;
      stick('wood', [B.u0 + 0.12, G + 0.96, vz], [B.u1 - 0.12, G + 0.96, vz], 0.10, 0.08);
      stick('wood', [B.u0 + 0.12, G + 0.10, vz], [B.u1 - 0.12, G + 0.10, vz], 0.09, 0.07);
      for (const bx of [B.u0 + 0.14, B.u1 - 0.14]) {
        stick('wood', [bx, G + 0.96, D], [bx, G + 0.96, vz], 0.10, 0.08);
        stick('wood', [bx, G + 0.10, D], [bx, G + 0.10, vz], 0.09, 0.07);
      }
      for (let u = B.u0 + 0.34; u < B.u1 - 0.30; u += 0.24) {
        if (cols.some((c) => Math.abs(c - u) < 0.16)) continue;
        M.wood.box(u - 0.04, u + 0.04, G + 0.13, G + 0.92, vz - 0.02, vz + 0.02, 'xXzZ');
      }
      for (let v = D + 0.22; v < vz - 0.18; v += 0.24) {
        for (const bx of [B.u0 + 0.14, B.u1 - 0.14]) M.wood.box(bx - 0.02, bx + 0.02, G + 0.13, G + 0.92, v - 0.04, v + 0.04, 'xXzZ');
      }
      solid(B.u0, B.u1, vz - 0.16, gv1, (u, v, o) => o.push([G - 0.28, G + 1.02, 'wood']));
      for (const [x0, x1] of [[B.u0, B.u0 + 0.28], [B.u1 - 0.28, B.u1]]) solid(x0, x1, D, gv1, (u, v, o) => o.push([G - 0.28, G + 1.02, 'wood']));

      // Sloped Slate Loggia Roof + Hanging Balcony Lantern (Lamp 7)
      const gOver = gv1 + 0.34, thG = 0.14, nG = [0, gOver - D, bRoofTop - bRoofEave];
      poly(roof, [[B.u0 - 0.22, bRoofTop, D], [B.u1 + 0.22, bRoofTop, D], [B.u1 + 0.22, bRoofEave, gOver], [B.u0 - 0.22, bRoofEave, gOver]], nG);
      poly('wood', [[B.u0 - 0.22, bRoofEave - thG, gOver], [B.u1 + 0.22, bRoofEave - thG, gOver], [B.u1 + 0.22, bRoofEave, gOver], [B.u0 - 0.22, bRoofEave, gOver]], [0, 0, 1]);
      poly('wood', [[B.u0 - 0.22, bRoofEave - thG, gOver], [B.u1 + 0.22, bRoofEave - thG, gOver], [B.u1 + 0.22, bRoofTop - thG, D], [B.u0 - 0.22, bRoofTop - thG, D]], [0, -1, 0]);
      for (const [vx, sx] of [[B.u0 - 0.22, -1], [B.u1 + 0.22, 1]]) poly('wood', [[vx, bRoofTop - thG, D], [vx, bRoofEave - thG, gOver], [vx, bRoofEave, gOver], [vx, bRoofTop, D]], [sx, 0, 0]);
      stick('iron', [9.0, bRoofEave + 0.10, 12.6], [9.0, G + 2.22, 12.6], 0.02);
      lantern(9.0, G + 1.92, 12.6, 1.0);
      lamps.push([9.0, G + 2.05, 12.6, 1.0]);
    }

    // ======== 6. PRIVATE WALLED FOUNTAIN GARDEN (u 0..18.0, v 11.6..28.0)
    {
      // Formal Paving Terrace, Cross Walks & Fountain Plaza
      M.paving.box(0.45, W - 0.45, -0.15, 0.03, D, 14.4, 'Y');
      M.paving.box(7.4, 10.6, -0.15, 0.03, 14.4, 16.2, 'Y');
      M.paving.box(7.4, 10.6, -0.15, 0.03, 23.4, N.lot + 0.2, 'Y');
      M.paving.box(5.4, 12.6, -0.15, 0.03, 16.2, 23.4, 'Y');
      M.paving.box(0.45, 5.4, -0.15, 0.03, 18.8, 20.8, 'Y');
      M.paving.box(12.6, W - 0.45, -0.15, 0.03, 18.8, 20.8, 'Y');
      M.paving.box(0.9, 5.6, -0.15, 0.03, 22.8, 27.1, 'Y');

      // 4 Quiet Lawn Parterre Kerbs (no gravel, no flowering bushes — clean grass inside!)
      for (const [ku0, ku1, kv0, kv1] of [
        [1.1, 6.7, 15.0, 18.1],
        [11.3, 16.9, 15.0, 18.1],
        [11.3, 16.9, 21.5, 26.8],
        [1.1, 6.7, 21.5, 22.4],
      ]) {
        const kw = 0.22;
        M.dressing.box(ku0, ku1, 0.03, 0.22, kv0, kv0 + kw, 'xXzZY');
        M.dressing.box(ku0, ku1, 0.03, 0.22, kv1 - kw, kv1, 'xXzZY');
        M.dressing.box(ku0, ku0 + kw, 0.03, 0.22, kv0 + kw, kv1 - kw, 'xXY');
        M.dressing.box(ku1 - kw, ku1, 0.03, 0.22, kv0 + kw, kv1 - kw, 'xXY');
        solid(ku0, ku1, kv0, kv1, (u, v, o) => {
          if (u < ku0 + kw || u > ku1 - kw || v < kv0 + kw || v > kv1 - kw) o.push([SD, 0.22, 'stone']);
        });
      }

      // Walled Garden Perimeter (stone h 2.35 + dressed coping 2.52) with Open 2.8 m Rear Gate (u 7.6..10.4)
      for (const [ux0, ux1] of [[0, 0.45], [W - 0.45, W]]) {
        M.stone.box(ux0, ux1, DEEP, 2.35, D + 0.06, N.lot - 0.45, 'xXzZ');
        M.dressing.box(ux0 - 0.05, ux1 + 0.05, 2.35, 2.52, D + 0.06, N.lot - 0.45, 'xXyYzZ');
        solid(ux0, ux1, D, N.lot, (u, v, o) => o.push([SD, 2.52, 'stone']));
      }
      for (const [gx0, gx1] of [[0, N.gate.u0], [N.gate.u1, W]]) {
        M.stone.box(gx0, gx1, DEEP, 2.35, N.lot - 0.45, N.lot, 'xXzZ');
        M.dressing.box(gx0 - 0.04, gx1 + 0.04, 2.35, 2.52, N.lot - 0.48, N.lot + 0.04, 'xXyYzZ');
        solid(gx0, gx1, N.lot - 0.45, N.lot, (u, v, o) => o.push([SD, 2.52, 'stone']));
      }
      // Dressed Gate Piers + Finial Balls + Open Wrought-Iron Gate Leaves folded cleanly into garden
      for (const px of [N.gate.u0 - 0.26, N.gate.u1 + 0.26]) {
        M.dressing.box(px - 0.28, px + 0.28, -0.1, 3.05, N.lot - 0.54, N.lot + 0.10, 'xXzZY');
        M.dressing.box(px - 0.34, px + 0.34, 3.05, 3.20, N.lot - 0.60, N.lot + 0.16, 'xXyYzZ');
        put('dressing', new THREE.SphereGeometry(0.24, 12, 10), at(px, 3.40, N.lot - 0.22));
        solid(px - 0.30, px + 0.30, N.lot - 0.56, N.lot + 0.12, (u, v, o) => o.push([SD, 3.20, 'stone']));
      }
      for (const gx of [N.gate.u0 + 0.04, N.gate.u1 - 0.04]) {
        const vz0 = N.lot - 1.72, vz1 = N.lot - 0.46;
        for (const y of [0.35, 1.55]) M.iron.box(gx - 0.02, gx + 0.02, y, y + 0.05, vz0, vz1, 'xXyYzZ');
        for (let vz = vz0 + 0.04; vz <= vz1 - 0.02; vz += 0.18) M.iron.box(gx - 0.015, gx + 0.015, 0.25, 1.80, vz - 0.015, vz + 0.015, 'xXyYzZ');
        solid(gx - 0.08, gx + 0.08, vz0, vz1, (u, v, o) => o.push([SD, 1.85, 'stone']));
      }

      // Octagonal Tiered Stone Fountain (cx = 9.0, cz = 19.8)
      {
        const F = N.fountain, { cx, cz, a } = F, rin = a - 0.28;
        for (let k = 0; k < 8; k++) {
          const k1 = (k + 1) % 8, angM = (k + 1) * Math.PI / 4, nx = Math.cos(angM), nz = Math.sin(angM);
          const Ao = octPt(cx, cz, a, k, 0), Bo = octPt(cx, cz, a, k1, 0);
          const Ai = octPt(cx, cz, rin, k, 0), Bi = octPt(cx, cz, rin, k1, 0);
          poly('dressing', [[Ao[0], 0.03, Ao[2]], [Bo[0], 0.03, Bo[2]], [Bo[0], 0.68, Bo[2]], [Ao[0], 0.68, Ao[2]]], [nx, 0, nz]);
          poly('dressing', [[Bi[0], 0.54, Bi[2]], [Ai[0], 0.54, Ai[2]], [Ai[0], 0.68, Ai[2]], [Bi[0], 0.68, Bi[2]]], [-nx, 0, -nz]);
          poly('dressing', [[Ao[0], 0.68, Ao[2]], [Bo[0], 0.68, Bo[2]], [Bi[0], 0.68, Bi[2]], [Ai[0], 0.68, Ai[2]]], [0, 1, 0]);
          const wPts = octPt(cx, cz, rin + 0.01, k, 0.56), wPts1 = octPt(cx, cz, rin + 0.01, k1, 0.56);
          poly('water', [[cx, 0.56, cz], wPts1, wPts], [0, 1, 0]);
        }
        put('dressing', new THREE.CylinderGeometry(0.24, 0.34, 1.38, 12), at(cx, 0.72, cz));
        put('dressing', new THREE.CylinderGeometry(0.86, 0.42, 0.26, 16), at(cx, 1.48, cz));
        put('water', new THREE.CylinderGeometry(0.76, 0.76, 0.04, 16), at(cx, 1.61, cz));
        put('dressing', new THREE.CylinderGeometry(0.14, 0.20, 0.58, 10), at(cx, 1.90, cz));
        put('dressing', new THREE.CylinderGeometry(0.38, 0.20, 0.16, 12), at(cx, 2.22, cz));
        put('dressing', new THREE.SphereGeometry(0.14, 10, 8), at(cx, 2.38, cz));
        solid(cx - 2.35, cx + 2.35, cz - 2.35, cz + 2.35, (u, v, o) => {
          let d = 0;
          for (let k = 0; k < 8; k++) { const am = (k + 1) * Math.PI / 4; d = Math.max(d, (u - cx) * Math.cos(am) + (v - cz) * Math.sin(am)); }
          if (d > a) return;
          if (Math.hypot(u - cx, v - cz) < 0.42) { o.push([SD, 2.48, 'stone']); return; }
          o.push([SD, d >= rin ? 0.70 : 0.56, 'stone']);
        });
      }

      // 3 Dressed Stone Garden Benches overlooking Fountain Plaza
      for (const [bx0, bx1, bz0, bz1] of [[5.8, 7.2, 16.5, 17.1], [10.8, 12.2, 16.5, 17.1], [10.8, 12.2, 22.5, 23.1]]) {
        M.dressing.box(bx0, bx1, 0.40, 0.48, bz0, bz1, 'xXyYzZ');
        for (const lx of [bx0 + 0.16, bx1 - 0.16]) M.dressing.box(lx - 0.09, lx + 0.09, 0.03, 0.40, bz0 + 0.05, bz1 - 0.05, 'xXzZ');
        solid(bx0, bx1, bz0, bz1, (u, v, o) => o.push([SD, 0.48, 'stone']));
      }

      // Shaded SW Garden Pergola (u 0.9..5.6, v 22.8..27.1) + Garden Bench + Hanging Lantern (Lamp 8)
      {
        const P = N.pergola, pyTop = 2.90;
        for (const [pu, pv] of [[P.u0 + 0.35, P.v0 + 0.35], [P.u1 - 0.35, P.v0 + 0.35], [P.u0 + 0.35, P.v1 - 0.35], [P.u1 - 0.35, P.v1 - 0.35]]) {
          M.dressing.box(pu - 0.16, pu + 0.16, 0.03, 0.28, pv - 0.16, pv + 0.16, 'xXzZY');
          M.timber.box(pu - 0.10, pu + 0.10, 0.28, pyTop, pv - 0.10, pv + 0.10, 'xXzZ');
          collider(pu, pv, 0.18, 0.03, pyTop);
        }
        M.timber.box(P.u0 + 0.15, P.u1 - 0.15, pyTop, pyTop + 0.18, P.v0 + 0.26, P.v0 + 0.44, 'xXyYzZ');
        M.timber.box(P.u0 + 0.15, P.u1 - 0.15, pyTop, pyTop + 0.18, P.v1 - 0.44, P.v1 - 0.26, 'xXyYzZ');
        for (let u = P.u0 + 0.45; u <= P.u1 - 0.45; u += 0.64) {
          M.wood.box(u - 0.05, u + 0.05, pyTop + 0.18, pyTop + 0.32, P.v0 + 0.10, P.v1 - 0.10, 'xXyYzZ');
        }
        // Timber & stone pergola bench along rear garden wall
        M.dressing.box(1.8, 4.6, 0.03, 0.42, 26.15, 26.65, 'xXzZY');
        M.wood.box(1.75, 4.65, 0.42, 0.48, 26.10, 26.70, 'xXyYzZ');
        solid(1.75, 4.65, 26.10, 26.70, (u, v, o) => o.push([SD, 0.48, 'wood']));
        stick('iron', [3.25, pyTop + 0.18, 24.95], [3.25, 2.55, 24.95], 0.02);
        lantern(3.25, 2.25, 24.95, 1.0);
        lamps.push([3.25, 2.38, 24.95, 0.9]);
      }
    }

    // ======== 7. MASTER MULTI-FLOOR SOLID MAP FOR MANOR SHELL & ROOF
    solid(0, W, -j, D, (u, v, o) => {
      const top = roofTop(u, v);
      // Front Jetty band (v -0.36..0)
      if (v < 0) {
        const isUpperFront = v >= -j && v <= -j + 0.22;
        if (isUpperFront) { o.push([G - 0.22, top, 'roof']); return; }
        o.push([G - 0.22, top, 'roof']);
        return;
      }

      const inGroundWall = u < t || u > W - t || v < t || v > D - t;
      const inUpperAir = u > 0.22 && u < W - 0.22 && v > -j + 0.22 && v < D - 0.22;
      const inStairwell = u >= N.stair.u0 - 0.15 && u <= W - 0.22 && v >= 2.20 && v < 9.00;
      const isBalconyDoor = v >= D - 0.24 && Math.abs(u - N.balconyDoor.u) < N.balconyDoor.w / 2;

      if (inGroundWall) {
        const isFrontDoor = v < t && Math.abs(u - N.frontDoor.u) < N.frontDoor.w / 2;
        const isGardenDoor = v > D - t && Math.abs(u - N.gardenDoor.u) < N.gardenDoor.w / 2;
        if (isFrontDoor || isGardenDoor) {
          o.push([SD, F0, 'paving']);
          const ceil = isFrontDoor
            ? archTop(N.frontDoor.w, N.frontDoor.spring, 'round', u - N.frontDoor.u)
            : archTop(N.gardenDoor.w, N.gardenDoor.spring, 'round', u - N.gardenDoor.u);
          if (isBalconyDoor) { o.push([ceil, G, 'wood']); o.push([G + N.balconyDoor.h, top, 'roof']); }
          else if (inUpperAir) { o.push([ceil, G, 'wood']); o.push([sTop - 0.16, top, 'roof']); }
          else o.push([ceil, top, 'stone']);
          return;
        }
        if (isBalconyDoor) { o.push([SD, G, 'stone']); o.push([G + N.balconyDoor.h, top, 'roof']); return; }
        if (inUpperAir) { o.push([SD, G, 'stone']); o.push([sTop - 0.16, top, 'roof']); return; }
        o.push([SD, top, 'stone']);
        return;
      }

      // Ground Interior (y 0.22) + Upper Floorboards (skipping stairwell!) + Roof Shell
      o.push([SD, F0, 'paving']);
      if (!inStairwell) o.push([G - 0.22, G, 'wood']);
      o.push([sTop - 0.16, top, 'roof']);
    });

    // Cover Balcony Roof solid above v = 11.6..13.85 (keep air below G and between G..6.18 open!)
    solid(N.balcony.u0 - 0.22, N.balcony.u1 + 0.22, D, N.balcony.v1 + 0.34, (u, v, o) => {
      if (u >= N.balcony.u0 && u <= N.balcony.u1 && v <= N.balcony.v1) o.push([G - 0.28, G, 'wood']);
      o.push([6.05, 6.72, 'roof']);
    });

    // Curated navigation viewpoints (local frame)
    spots.door = [9.0, 0.03, -4.4];
    spots.hall = [9.0, F0, 2.8];
    spots.hearth = [4.0, F0, 8.8];
    spots.landing = [14.2, G, 9.8];
    spots.library = [4.8, G, 7.6];
    spots.bedroom = [12.4, G, 5.4];
    spots.balcony = [9.0, G, 12.5];
    spots.garden = [9.0, 0.03, 15.6];
    spots.pergola = [3.6, 0.03, 24.4];

    return {
      W, D, lot: N.lot, floor: F0, upper: G, ridge, eave: sTop, lamps, spots,
      paved: [
        [0.45, W - 0.45, D, 14.4],
        [7.4, 10.6, 14.4, N.lot + 0.4],
        [5.4, 12.6, 16.2, 23.4],
        [0.45, W - 0.45, 18.8, 20.8],
        [0.9, 5.6, 22.8, 27.1],
      ],
    };
  }

  return { noble };
}
