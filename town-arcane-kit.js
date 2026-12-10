// town-arcane-kit.js
// The Arcane Spire & Academy modular architectural kit (town-arcane.html): 65+ m octagonal Arcane Spire with a walkable
// stone & oak Grand Rotunda Hall, curved Library Mezzanine reached by an interior stone staircase, exterior climbable
// Lower Terrace (+11 m), Star Observatory Deck (+31 m), and Open 8-Column Celestial Sanctum (+45 m) supporting the
// levitating crystal & orbiting gold armillary rings; flanked by twin Cloister Academy Wings and an entrance bridge.
//
// Built on town-wall-kit.js?v=5 (materials, frames, solids, colliders, warm interior LAMPS lighting + hall* materials),
// castle-kit.js?v=3 (arch openings, surrounds, gable roofs, turrets), and town-alleys-kit.js?v=2. Keeps Arcane-specific
// materials (pavingDark, gold, velvetBlue, crystalShell, starSlate) self-contained via kit.M.stone.constructor so
// shared town kits remain untouched.
//
//   const kit = createWallKit(), castle = createCastleKit(kit), alleys = createAlleyKit(kit, castle);
//   const arcane = createArcaneKit(kit, castle, alleys);
//   arcane.paving({ x0, x1, z0, z1, y, xCuts, zCuts, isDark, skip })
//   arcane.spire({ R0, t0, hallH, R1, midTop, R2, crownBase, crownTop, spireApex })
//   arcane.academyWing({ L, D, cloisterH, cloisterD, bays, storeys, pitch, turretEnd })
//   arcane.ceremonialBridge({ len, w })
//   arcane.overlookWall({ L, h })
//   arcane.arcaneLamp({ h })
//   arcane.stoneBench({ L })
//   arcane.academyBanner({ h })
//   scene.add(kit.object(), arcane.object())

import * as THREE from 'three';

const TAN = (deg) => Math.tan(deg * Math.PI / 180);
const K2 = Math.SQRT2 - 1;                                              // tan(22.5 deg)
const V2 = ([a, b]) => new THREE.Vector2(a, b);
const ROT_OUT = new THREE.Matrix4().makeRotationY(-Math.PI / 2);

const ARCANE_MASONRY = /* glsl */`
uniform vec3 uCourse;
uniform float uJoint;
float amHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float amNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(amHash(i), amHash(i + vec2(1.0, 0.0)), f.x), mix(amHash(i + vec2(0.0, 1.0)), amHash(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 amMasonry(vec2 m, vec3 base) {
  float H = uCourse.x, row = floor(m.y / H);
  float L = uCourse.y * (0.6 + 0.8 * amHash(vec2(row, 1.7)));
  float u = m.x + amHash(vec2(row, 9.1)) * L;
  float col = floor(u / L);
  vec2 f = vec2(fract(u / L) * L, fract(m.y / H) * H);
  float e = min(min(f.x, L - f.x), min(f.y, H - f.y));
  float px = max(length(fwidth(m)), 1e-4);
  float joint = (1.0 - smoothstep(uJoint * 0.35, uJoint, e)) * (1.0 - smoothstep(uJoint * 0.5, uJoint * 2.2, px));
  float t = amHash(vec2(col, row) + 0.37);
  vec3 c = base * (1.0 + uCourse.z * (t - 0.5) * 2.0);
  c *= 0.93 + 0.14 * amNoise(m * 0.3);
  return mix(c, base * 0.72, joint * 0.58);
}
`;

function darkSlatePaving() {
  const mat = new THREE.MeshLambertMaterial({ color: 0x7b828d });
  mat.name = 'pavingDark';
  mat.defines = { USE_UV: '' };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCourse = { value: new THREE.Vector3(0.55, 0.72, 0.08) };
    shader.uniforms.uJoint = { value: 0.018 };
    shader.fragmentShader = ARCANE_MASONRY + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = amMasonry(vUv, diffuseColor.rgb);');
  };
  mat.customProgramCacheKey = () => 'town-arcane-paving-dark';
  return mat;
}

// Regular octagon distance (apothem metric: <= R means inside octagon with flat-side half-width R)
export const octDist = (u, v) => Math.max(Math.abs(u), Math.abs(v), (Math.abs(u) + Math.abs(v)) * Math.SQRT1_2);

// 8 vertices of a flat-sided regular octagon (apothem R), CCW around (0, 0) in (x, z) starting from East-North (+R, -e)
function octVerts(R) {
  const e = R * K2;
  return [
    [R, -e], [R, e], [e, R], [-e, R],
    [-R, e], [-R, -e], [-e, -R], [e, -R],
  ];
}
// 8 outward normals matching octVerts edge k -> (k + 1) % 8
const OCT_NORMALS = [
  [1, 0], [Math.SQRT1_2, Math.SQRT1_2], [0, 1], [-Math.SQRT1_2, Math.SQRT1_2],
  [-1, 0], [-Math.SQRT1_2, -Math.SQRT1_2], [0, -1], [Math.SQRT1_2, -Math.SQRT1_2],
];

export function createArcaneKit(kit, castle, _alleys) {
  const M = kit.M, { solid, collider } = kit, SD = kit.SOLID_DEEP, DEEP = kit.DEEP;
  const { face, surround, poly, side, archTop, gableRoof, turret } = castle;
  const Maker = M.stone.constructor;
  const AM = {
    pavingDark: new Maker(),
    gold: new Maker(),
    velvetBlue: new Maker(),
    crystalShell: new Maker(),
    starSlate: new Maker(),
  };
  // Always sync AM frame to kit.M.stone.f so kit.at / kit.run / castle.side transforms flow automatically
  const am = (name) => { const mk = AM[name]; mk.f = M.stone.f; return mk; };
  const targetMk = (mk) => (AM[mk] ? am(mk) : M[mk]);

  // Helper: exact mitered octagonal prism ring (0 coplanar corner overlaps!)
  function octRing(mk, rIn, rOut, y0, y1, { capTop = true, capBot = false, sideOut = true, sideIn = true } = {}) {
    const O = octVerts(rOut), I = octVerts(rIn), tgt = targetMk(mk);
    for (let k = 0; k < 8; k++) {
      const n = (k + 1) % 8, [nx, nz] = OCT_NORMALS[k];
      const o0 = O[k], o1 = O[n], i0 = I[k], i1 = I[n];
      const segOut = Math.hypot(o1[0] - o0[0], o1[1] - o0[1]);
      const segIn = Math.hypot(i1[0] - i0[0], i1[1] - i0[1]);
      if (sideOut) {
        const q = [[o1[0], y0, o1[1]], [o0[0], y0, o0[1]], [o0[0], y1, o0[1]], [o1[0], y1, o1[1]]];
        const uv = [[segOut, y0], [0, y0], [0, y1], [segOut, y1]];
        for (const c of [0, 1, 2, 0, 2, 3]) tgt.vert(q[c], [nx, 0, nz], uv[c]);
      }
      if (sideIn && rIn > 0.01) {
        const q = [[i0[0], y0, i0[1]], [i1[0], y0, i1[1]], [i1[0], y1, i1[1]], [i0[0], y1, i0[1]]];
        const uv = [[0, y0], [segIn, y0], [segIn, y1], [0, y1]];
        for (const c of [0, 1, 2, 0, 2, 3]) tgt.vert(q[c], [-nx, 0, -nz], uv[c]);
      }
      if (capTop) {
        const A = [o0[0], y1, o0[1]], B = [i0[0], y1, i0[1]], C = [i1[0], y1, i1[1]], D = [o1[0], y1, o1[1]];
        tgt.tri(A, B, C, [o0[0], o0[1]], [i0[0], i0[1]], [i1[0], i1[1]]);
        tgt.tri(A, C, D, [o0[0], o0[1]], [i1[0], i1[1]], [o1[0], o1[1]]);
      }
      if (capBot) {
        const A = [o0[0], y0, o0[1]], B = [o1[0], y0, o1[1]], C = [i1[0], y0, i1[1]], D = [i0[0], y0, i0[1]];
        tgt.tri(A, B, C, [o0[0], o0[1]], [o1[0], o1[1]], [i1[0], i1[1]]);
        tgt.tri(A, C, D, [o0[0], o0[1]], [i1[0], i1[1]], [i0[0], i0[1]]);
      }
    }
  }

  // Filled regular octagon horizontal cap at y
  function octCap(mk, R, y, up = true) {
    const V = octVerts(R), tgt = targetMk(mk), ny = up ? 1 : -1;
    const ctr = [0, y, 0];
    for (let k = 0; k < 8; k++) {
      const a = V[k], b = V[(k + 1) % 8];
      const pA = [a[0], y, a[1]], pB = [b[0], y, b[1]];
      if (up) { tgt.vert(ctr, [0, ny, 0], [0, 0]); tgt.vert(pB, [0, ny, 0], b); tgt.vert(pA, [0, ny, 0], a); }
      else { tgt.vert(ctr, [0, ny, 0], [0, 0]); tgt.vert(pA, [0, ny, 0], a); tgt.vert(pB, [0, ny, 0], b); }
    }
  }

  // Oriented box using box vertices directly in local frame for lamps, props, bookshelves & buttresses
  function box(mk, x0, x1, y0, y1, z0, z1, mask = 'xXyYzZ') {
    return targetMk(mk).box(x0, x1, y0, y1, z0, z1, mask);
  }

  const arcane = {
    AM,

    // ---- Inlaid cobblestone paving (subdivided cleanly along xCuts / zCuts so dark & pale never overlap)
    paving({ x0, x1, z0, z1, y = 0.03, xCuts = null, zCuts = null, isDark = null, skip = null }) {
      const xs = Array.from(new Set([x0, x1, ...(xCuts || [])])).filter((x) => x >= x0 - 1e-6 && x <= x1 + 1e-6).sort((a, b) => a - b);
      const zs = Array.from(new Set([z0, z1, ...(zCuts || [])])).filter((z) => z >= z0 - 1e-6 && z <= z1 + 1e-6).sort((a, b) => a - b);
      const pav = M.paving, dark = am('pavingDark');
      for (let i = 0; i + 1 < xs.length; i++) {
        const xa = xs[i], xb = xs[i + 1];
        if (xb - xa < 0.02) continue;
        for (let j = 0; j + 1 < zs.length; j++) {
          const za = zs[j], zb = zs[j + 1];
          if (zb - za < 0.02) continue;
          const cx = (xa + xb) * 0.5, cz = (za + zb) * 0.5;
          if (skip && skip(cx, cz, xa, xb, za, zb)) continue;
          const tgt = isDark && isDark(cx, cz, i, j) ? dark : pav;
          tgt.rect([xa, y, zb], [1, 0, 0], [0, 0, -1], xb - xa, zb - za, xa, -zb);
        }
      }
    },

    // ---- 65+ m Octagonal Arcane Spire & Walk-In Grand Rotunda Hall (3 climbable exterior tiers + walk-in Library Mezzanine)
    spire({ R0 = 11.4, t0 = 1.35, hallH = 11.0, R1 = 8.4, midTop = 31.0, R2 = 5.4, crownBase = 45.0, crownTop = 54.4 } = {}) {
      const parT = 1.20;                                                // 3 floorMap cells -> 100% walkable ledges & parapets
      const Rin = R0 - t0;                                              // 10.05 m inner octagonal radius
      const vo0 = octVerts(R0), vin = octVerts(Rin);
      const portalW = 4.2, portalSpring = 3.6, portalCrown = portalSpring + portalW * Math.sqrt(3) / 2;
      const wallD = 1.35, mezY = 5.20, mezBot = 4.80, mezInnerR = 6.40;
      const stairX0 = -8.4, stairX1 = -6.4, stairZ0 = -3.8, stairZ1 = 4.8; // inside Rin=10.05, rises South->North (+4.8 -> -3.8)
      const hallCeil = 10.60;

      // 1. Tier 0 — Grand Rotunda Hall (outer face at R0, inner warm lamp-lit face at Rin with depth=0.005 so zero coplanar)
      for (let k = 0; k < 8; k++) {
        const n = (k + 1) % 8, normal = OCT_NORMALS[k], isSouth = k === 2;
        side(vo0[k], vo0[n], normal, (L) => {
          const holes = isSouth
            ? [{ z: L / 2, w: portalW, y0: 0, spring: portalSpring, kind: 'pointed', depth: wallD, glass: false, sill: false }]
            : [{ z: L / 2, w: 1.75, y0: 1.50, spring: 6.20, kind: 'pointed', depth: wallD, glass: true, inner: 'roundels' }];
          face({ L, y0: DEEP, y1: hallH, out: 'ashlar', holes, reveal: 'ashlar' });
          for (const h of holes) surround(h, isSouth ? 0.36 : 0.24, isSouth ? 0.12 : 0.08);
          // Exterior base plinth outside portal (stops short of portal surround)
          if (isSouth) {
            const pOff = portalW / 2 + 0.44;
            M.dressing.box(-0.18, 0.0, DEEP, 1.15, 0, L / 2 - pOff, 'xyYZ');
            M.dressing.box(-0.18, 0.0, DEEP, 1.15, L / 2 + pOff, L + 0.18, 'xyYZ');
          } else {
            M.dressing.box(-0.18, 0.0, DEEP, 1.15, -0.02, L + 0.02, 'xyYZ');
          }
          // Swung-open oak portal doors tucked cleanly inside portal reveal
          if (isSouth) {
            for (const sd of [-1, 1]) {
              const dz = sd * (portalW / 2 - 0.14);
              M.hallWood.box(0.18, 1.24, 0.04, portalSpring + 0.35, L / 2 + dz - 0.08, L / 2 + dz + 0.08, 'xXyYzZ');
            }
          }
        });
        // Inner Rotunda face along vin[k] -> vin[n] facing inward (normal = -normal)
        side(vin[k], vin[n], [-normal[0], -normal[1]], (L) => {
          const holes = isSouth
            ? [{ z: L / 2, w: portalW, y0: 0, spring: portalSpring, kind: 'pointed', depth: 0.005, glass: false, sill: false }]
            : [{ z: L / 2, w: 1.75, y0: 1.50, spring: 6.20, kind: 'pointed', depth: 0.005, glass: false }];
          face({ L, y0: 0, y1: hallCeil, out: 'hallStone', holes });
          if (isSouth) surround({ z: L / 2, w: portalW, y0: 0, spring: portalSpring, kind: 'pointed', sill: false }, 0.20, 0.05, 'dressing');
        });
      }

      // Interior Rotunda Floor: staggered non-overlapping octagonal rings (star-compass ring 1.5 cm proud -> 0 coplanar)
      octCap('hallPaving', 5.20, 0.04, true);
      octRing('gold', 5.20, 5.75, 0.01, 0.055, { capTop: true, capBot: false, sideOut: true, sideIn: true });
      octRing('hallPaving', 5.75, Rin + 0.02, -0.10, 0.04, { capTop: true, capBot: false, sideOut: false, sideIn: false });
      // South Portal Threshold in hallPaving bridging Rin + 0.02 -> R0 through portal opening
      M.hallPaving.box(-portalW / 2 - 0.02, portalW / 2 + 0.02, -0.15, 0.04, Rin + 0.02, R0 + 0.01, 'Y');
      // 4 outer corner cobble triangles filling [-R0, +R0]^2 outside the octagon (at y = 0.03)
      {
        const e0 = R0 * K2;
        for (const [A, B, C] of [
          [[e0, -R0], [R0, -e0], [R0, -R0]],
          [[R0, e0], [e0, R0], [R0, R0]],
          [[-e0, R0], [-R0, e0], [-R0, R0]],
          [[-R0, -e0], [-e0, -R0], [-R0, -R0]],
        ]) {
          M.paving.tri([A[0], 0.03, A[1]], [B[0], 0.03, B[1]], [C[0], 0.03, C[1]], A, B, C);
        }
      }

      // Interior Rotunda Vaulted Ceiling at y = hallCeil (10.60) + radial dressed stone ribs (0.18 m below ceiling)
      octCap('hallStone', Rin + 0.02, hallCeil, false);
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 4;
        kit.at({ x: 0, y: 0, z: 0, yaw: a }, () => M.dressing.box(-Rin + 0.25, Rin - 0.25, hallCeil - 0.24, hallCeil - 0.02, -0.18, 0.18, 'xXyYzZ'));
      }

      // 4 Diagonal Diagonal Stone Buttresses (on faces k = 1, 3, 5, 7 ONLY so N/S/E/W cardinal walls stay 100% flush climbable)
      for (const k of [1, 3, 5, 7]) {
        const a = -(k * Math.PI) / 4;
        kit.at({ x: 0, y: 0, z: 0, yaw: a }, () => {
          // Local +x runs outward along ordinal normal; stays strictly below Lower Terrace cornice (y = 10.55)
          M.ashlar.box(R0 - 0.08, R0 + 2.25, DEEP, 8.85, -1.25, 1.25, 'XyzZ');
          // Sloped buttress cap (y 8.85..10.45 tapering from R0+2.25 -> R0+0.10)
          const slopeN = [2.15, 1.60], nl = Math.hypot(slopeN[0], slopeN[1]);
          const sn = [slopeN[1] / nl, slopeN[0] / nl, 0];
          const A = [R0 + 2.25, 8.85, -1.25], B = [R0 + 2.25, 8.85, 1.25], C = [R0 + 0.05, 10.45, 1.25], D = [R0 + 0.05, 10.45, -1.25];
          M.dressing.tri(A, D, B, [0, 0], [1.6, 0], [0, 2.5]); M.dressing.tri(D, C, B, [1.6, 0], [1.6, 2.5], [0, 2.5]);
          for (const sideZ of [-1.25, 1.25]) {
            M.ashlar.tri([R0 + 0.05, 8.85, sideZ], [R0 + 2.25, 8.85, sideZ], [R0 + 0.05, 10.45, sideZ], [0, 0], [2.2, 0], [0, 1.6]);
          }
          void sn;
        });
      }

      // 2. Interior Central Stepped Octagonal Dais & Furnished Rotunda Hall
      octRing('dressing', 0, 2.55, 0.04, 0.23, { capTop: true, sideIn: false });
      octRing('dressing', 0, 1.90, 0.23, 0.42, { capTop: true, sideIn: false });
      // Central Orrery pedestal (r = 0.72, y = 0.42..1.35) + animated rings placed above by world.js
      octRing('hallStone', 0, 0.68, 0.42, 1.22, { capTop: true, sideIn: false });
      octRing('gold', 0, 0.76, 1.22, 1.32, { capTop: true, sideIn: false });
      collider(0, 0, 1.25, 0, 4.5);

      // Helper: interior Oak Bookshelf (depth 0.65 along -z..0, width W, height H in hallWood/hallTimber + 3 tiers of books)
      function bookshelf(w = 2.6, h = 3.2, baseY = 0) {
        const ix0 = -w / 2 + 0.125, ix1 = w / 2 - 0.125;
        box('hallWood', ix0, ix1, baseY + 0.01, h + baseY - 0.01, -0.60, -0.46, 'yYzZ');
        for (const bx of [-w / 2 + 0.06, w / 2 - 0.06]) box('hallTimber', bx - 0.06, bx + 0.06, baseY, baseY + h, -0.62, 0.05, 'xXyYzZ');
        box('hallTimber', -w / 2 - 0.08, w / 2 + 0.08, baseY + h, baseY + h + 0.14, -0.65, 0.08, 'xXyYzZ');
        const bookMats = ['leather', 'parchment', 'velvetBlue'];
        for (let sh = 0; sh < 3; sh++) {
          const sy = baseY + 0.55 + sh * 0.88;
          box('hallWood', ix0, ix1, sy - 0.06, sy, -0.46, 0.04, 'yYzZ');
          for (let b = 0; b < 5; b++) {
            const x0 = -w / 2 + 0.24 + b * ((w - 0.48) / 5);
            box(bookMats[(sh + b) % 3], x0, x0 + 0.26, sy, sy + 0.36 + ((b + sh) % 2) * 0.08, -0.44, 0.01, 'xXyYzZ');
          }
        }
      }
      // Helper: Reading Lectern + Parchment Scroll
      function lectern(baseY = 0) {
        box('hallTimber', -0.22, 0.22, baseY, baseY + 0.14, -0.22, 0.22, 'xXyYzZ');
        box('hallWood', -0.09, 0.09, baseY + 0.14, baseY + 1.05, -0.09, 0.09, 'xXzZ');
        box('hallWood', -0.34, 0.34, baseY + 1.05, baseY + 1.15, -0.24, 0.24, 'xXyYzZ');
        box('parchment', -0.25, 0.25, baseY + 1.15, baseY + 1.19, -0.16, 0.16, 'xXYzZ');
      }
      // Helper: Standing Flame Brazier (feeds LAMPS!)
      const lamps = [];
      function brazier(wx, wy, wz, strength = 1.6) {
        kit.at({ x: wx, y: wy, z: wz }, () => {
          M.iron.box(-0.24, 0.24, 0, 0.14, -0.24, 0.24, 'xXYzZ');
          M.iron.take(new THREE.CylinderGeometry(0.06, 0.09, 1.35, 8).translate(0, 0.14 + 0.675, 0));
          am('gold').take(new THREE.CylinderGeometry(0.32, 0.16, 0.26, 8).translate(0, 1.58, 0));
          M.glow.take(new THREE.SphereGeometry(0.14, 8, 6).translate(0, 1.72, 0));
          M.flame.take(new THREE.ConeGeometry(0.11, 0.32, 7).translate(0, 1.92, 0));
          collider(0, 0, 0.35, 0, 2.2);
        });
        lamps.push([wx, wy + 1.95, wz, strength]);
      }

      // Ground bookshelves (NW, N, NE inner bays — stepped slightly inside Rin so zero overlap with windows)
      kit.at({ x: 3.4, y: 0.04, z: -8.9, yaw: 0 }, () => bookshelf(2.4, 3.0));
      kit.at({ x: -3.4, y: 0.04, z: -8.9, yaw: 0 }, () => bookshelf(2.4, 3.0));
      kit.at({ x: 8.8, y: 0.04, z: 2.2, yaw: -Math.PI / 2 }, () => bookshelf(2.4, 3.0));
      // Ground reading lecterns & glowing floor braziers
      for (const [lx, lz, lyaw] of [[-4.0, -3.5, -0.5], [4.2, -3.5, 0.5], [4.5, 4.0, 2.4]]) {
        kit.at({ x: lx, y: 0.04, z: lz, yaw: lyaw }, () => lectern());
      }
      brazier(-3.6, 0.04, 4.8, 1.7);
      brazier(3.6, 0.04, 4.8, 1.7);
      brazier(5.4, 0.04, -1.6, 1.5);
      // Interior central hanging chandelier (above void around dais, feeds central lamp)
      M.iron.take(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 6).translate(0, hallCeil - 1.6, 0));
      am('gold').take(new THREE.TorusGeometry(1.15, 0.07, 6, 16).rotateX(Math.PI / 2).translate(0, hallCeil - 3.1, 0));
      M.flame.take(new THREE.ConeGeometry(0.10, 0.28, 6).translate(1.15, hallCeil - 2.95, 0));
      M.flame.take(new THREE.ConeGeometry(0.10, 0.28, 6).translate(-1.15, hallCeil - 2.95, 0));
      lamps.push([0, hallCeil - 3.0, 0, 2.0]);

      // 3. Walkable Curved Interior Arcane Library Mezzanine (y = mezY = 5.20, slab y = mezBot..mezY, north half v <= stairZ0 & east wing u >= mezInnerR, v <= 1.2)
      const extrudePoly = (mkName, pts, y0, y1, wallEdges = [], { capTop = true, capBot = true } = {}) => {
        const tgt = M[mkName];
        if (capTop) {
          for (let i = 1; i + 1 < pts.length; i++) {
            const p0 = pts[0], p1 = pts[i], p2 = pts[i + 1];
            tgt.tri([p0[0], y1, p0[1]], [p1[0], y1, p1[1]], [p2[0], y1, p2[1]], [p0[0], p0[1]], [p1[0], p1[1]], [p2[0], p2[1]]);
          }
        }
        if (capBot) {
          for (let i = 1; i + 1 < pts.length; i++) {
            const p0 = pts[0], p1 = pts[i], p2 = pts[i + 1];
            tgt.tri([p0[0], y0, p0[1]], [p2[0], y0, p2[1]], [p1[0], y0, p1[1]], [p0[0], p0[1]], [p2[0], p2[1]], [p1[0], p1[1]]);
          }
        }
        for (const k of wallEdges) {
          const pA = pts[k], pB = pts[(k + 1) % pts.length];
          const dx = pB[0] - pA[0], dz = pB[1] - pA[1], len = Math.hypot(dx, dz);
          if (len < 1e-4) continue;
          const nrm = [-dz / len, 0, dx / len];
          const A = [pA[0], y0, pA[1]], B = [pB[0], y0, pB[1]], C = [pB[0], y1, pB[1]], D = [pA[0], y1, pA[1]];
          const uvA = [0, y0], uvB = [len, y0], uvC = [len, y1], uvD = [0, y1];
          for (const [v, uv] of [[A, uvA], [B, uvB], [C, uvC], [A, uvA], [C, uvC], [D, uvD]]) tgt.vert(v, nrm, uv);
        }
      };
      const mezI = octVerts(mezInnerR), mezO = octVerts(Rin - 0.01);
      const uInS = -(mezInnerR * Math.SQRT2 + stairZ0);
      extrudePoly('hallWood', [[-10.04, stairZ0], [uInS, stairZ0], mezI[6], mezO[6], mezO[5]], mezBot, mezY, [0, 1]);
      extrudePoly('hallWood', [mezI[6], mezI[7], mezO[7], mezO[6]], mezBot, mezY, [0]);
      extrudePoly('hallWood', [mezI[7], mezI[0], mezO[0], mezO[7]], mezBot, mezY, [0]);
      extrudePoly('hallWood', [mezI[0], [mezInnerR, 1.20], [10.04, 1.20], mezO[0]], mezBot, mezY, [0, 1]);
      // Mezzanine Balustrades sitting cleanly on the exact inner octagonal rim (y = mezY..mezY + 0.92)
      const mezB = octVerts(mezInnerR + 0.28), uOutS = -((mezInnerR + 0.28) * Math.SQRT2 + stairZ0);
      extrudePoly('hallTimber', [[uInS, stairZ0], mezI[6], mezB[6], [uOutS, stairZ0]], mezY, mezY + 0.92, [0, 2, 3], { capTop: true, capBot: false });
      extrudePoly('hallTimber', [mezI[6], mezI[7], mezB[7], mezB[6]], mezY, mezY + 0.92, [0, 2], { capTop: true, capBot: false });
      extrudePoly('hallTimber', [mezI[7], mezI[0], mezB[0], mezB[7]], mezY, mezY + 0.92, [0, 2], { capTop: true, capBot: false });
      extrudePoly('hallTimber', [mezI[0], [mezInnerR, 1.20], [mezInnerR + 0.28, 1.20], mezB[0]], mezY, mezY + 0.92, [0, 1, 2], { capTop: true, capBot: false });
      box('hallTimber', mezInnerR + 0.28, 9.95, mezY, mezY + 0.92, 0.92, 1.20, 'XYzZ');
      box('hallTimber', stairX1, uOutS - 0.004, mezY, mezY + 0.92, stairZ0 - 0.28, stairZ0, 'xXYzZ');
      // Mezzanine Upper Bookshelves + Glowing Lanterns
      kit.at({ x: -2.2, y: mezY, z: -9.1, yaw: 0 }, () => bookshelf(2.4, 3.0));
      kit.at({ x: 2.2, y: mezY, z: -9.1, yaw: 0 }, () => bookshelf(2.4, 3.0));
      kit.at({ x: 9.0, y: mezY, z: -1.6, yaw: -Math.PI / 2 }, () => bookshelf(2.4, 3.0));
      brazier(-5.2, mezY, -6.2, 1.4);
      brazier(7.6, mezY, -4.4, 1.4);

      // 4. Interior Grand Stone & Oak Mezzanine Staircase (u = stairX0..stairX1 = -8.4..-6.4, v = +4.8 -> -3.8, rise 0.04 -> 5.20)
      const nSteps = 26, runLen = stairZ1 - stairZ0, sGo = runLen / nSteps, sRise = (mezY - 0.04) / nSteps;
      for (let i = 0; i < nSteps; i++) {
        const zb = stairZ1 - i * sGo, za = zb - sGo, yPrev = 0.04 + i * sRise, yTop = 0.04 + (i + 1) * sRise;
        // Solid stone masonry carriage step + warm oak tread + side guard wall (h=0.85) on east side u=stairX1
        box('hallStone', stairX0, stairX1, 0.04, yTop - 0.05, za, zb, 'xXzZ');
        box('hallWood', stairX0, stairX1, yTop - 0.05, yTop, za, zb, 'xXYzZ');
        box('hallTimber', stairX1, stairX1 + 0.24, Math.max(0.04, yPrev - 0.1), yTop + 0.82, za, zb, 'xXYzZ');
      }
      const stairTopAt = (v) => {
        if (v >= stairZ1) return 0.04;
        if (v <= stairZ0) return mezY;
        const t = (stairZ1 - v) / runLen;
        return 0.04 + Math.min(nSteps, Math.floor(t * nSteps) + 1) * sRise;
      };

      // 5. Lower Observatory Terrace (y = hallH = 11.0, R0 = 11.4 -> R1 = 8.4, 360-deg walkable 1.80 m deck + 1.20 m parapet)
      const lowParIn = R0 - parT;                                       // 10.20 m
      octRing('paving', R1, lowParIn, hallH - 0.08, hallH, { capTop: true, capBot: false, sideOut: false, sideIn: false });
      octRing('dressing', R0, R0 + 0.24, hallH - 0.42, hallH - 0.02, { capTop: true, capBot: true, sideOut: true, sideIn: false });
      octRing('ashlar', lowParIn, R0, hallH, hallH + 1.00, { capTop: false, capBot: false, sideOut: true, sideIn: true });
      octRing('dressing', lowParIn - 0.05, R0 + 0.05, hallH + 1.00, hallH + 1.18, { capTop: true, capBot: true, sideOut: true, sideIn: true });

      // 6. Tier 2 — Main Octagonal Arcane Shaft (y = 11.0..31.0, R1 = 8.4, FLUSH climbable ashlar walls + windows + gilt trim)
      const v1 = octVerts(R1);
      for (let k = 0; k < 8; k++) {
        const n = (k + 1) % 8, normal = OCT_NORMALS[k];
        side(v1[k], v1[n], normal, (L) => {
          const wins = [
            { z: L / 2, w: 1.35, y0: hallH + 2.4, spring: hallH + 6.6, kind: 'pointed', depth: 0.45 },
            { z: L / 2, w: 1.35, y0: hallH + 10.6, spring: hallH + 14.8, kind: 'pointed', depth: 0.45 },
          ];
          face({ L, y0: hallH, y1: midTop, out: 'ashlar', holes: wins, reveal: 'ashlar' });
          for (const h of wins) surround(h, 0.22, 0.06);
        });
      }
      for (const cy of [hallH + 1.3, 20.4, 28.6]) {
        octRing('dressing', R1, R1 + 0.16, cy - 0.14, cy + 0.14, { capTop: true, capBot: true, sideOut: true, sideIn: false });
      }
      // Subtle vertical gilt inlay ribs at shaft corners
      for (const [vx, vz] of v1) am('gold').box(vx - 0.09, vx + 0.09, hallH + 1.4, midTop - 0.5, vz - 0.09, vz + 0.09, 'xXzZ');

      // 7. Tier 3 — Star Observatory Gallery (y = midTop = 31.0, R1 = 8.4 -> R2 = 5.4, 360-deg walkable 1.80 m deck + Brass Telescope)
      const midParIn = R1 - parT;                                       // 7.20 m
      octRing('paving', R2, midParIn, midTop - 0.08, midTop, { capTop: true, capBot: false, sideOut: false, sideIn: false });
      octRing('dressing', R1, R1 + 0.24, midTop - 0.42, midTop - 0.02, { capTop: true, capBot: true, sideOut: true, sideIn: false });
      octRing('ashlar', midParIn, R1, midTop, midTop + 1.00, { capTop: false, capBot: false, sideOut: true, sideIn: true });
      octRing('dressing', midParIn - 0.05, R1 + 0.05, midTop + 1.00, midTop + 1.18, { capTop: true, capBot: true, sideOut: true, sideIn: true });

      // Brass Astral Telescope mounted on East Star Observatory deck at (6.2, midTop, 0.0)
      kit.at({ x: 6.2, y: midTop, z: 0.0 }, () => {
        M.iron.box(-0.35, 0.35, 0, 0.18, -0.35, 0.35, 'xXYzZ');
        M.iron.take(new THREE.CylinderGeometry(0.10, 0.16, 1.35, 8).translate(0, 0.85, 0));
        const tube = new THREE.CylinderGeometry(0.16, 0.24, 2.35, 10);
        tube.rotateZ(-0.72);
        tube.translate(0.15, 1.72, 0);
        am('gold').take(tube);
        collider(0, 0, 0.45, 0, 2.4);
      });

      // 8. Upper Spire Core (y = 31.0..45.0, R2 = 5.4, FLUSH climbable ashlar walls + upper pointed windows)
      const v2 = octVerts(R2);
      for (let k = 0; k < 8; k++) {
        const n = (k + 1) % 8, normal = OCT_NORMALS[k];
        side(v2[k], v2[n], normal, (L) => {
          const w = { z: L / 2, w: 1.05, y0: midTop + 2.8, spring: midTop + 9.2, kind: 'pointed', depth: 0.40 };
          face({ L, y0: midTop, y1: crownBase, out: 'ashlar', holes: [w], reveal: 'ashlar' });
          surround(w, 0.18, 0.05);
        });
      }
      octRing('dressing', R2, R2 + 0.16, midTop + 1.4, midTop + 1.66, { capTop: true, capBot: true, sideOut: true, sideIn: false });

      // 9. Tier 4 — Open 8-Column Celestial Sanctum & Crown Ring (y = 45.03..54.4)
      const topParIn = R2 - parT;                                       // 4.20 m
      octCap('paving', 2.40, crownBase + 0.03, true);
      octRing('gold', 2.40, 2.75, crownBase + 0.01, crownBase + 0.048, { capTop: true, capBot: false, sideOut: true, sideIn: true });
      octRing('paving', 2.75, topParIn, crownBase - 0.08, crownBase + 0.03, { capTop: true, capBot: false, sideOut: false, sideIn: false });
      octRing('dressing', R2, R2 + 0.24, crownBase - 0.40, crownBase - 0.02, { capTop: true, capBot: true, sideOut: true, sideIn: false });
      octRing('ashlar', topParIn, R2, crownBase, crownBase + 1.00, { capTop: false, capBot: false, sideOut: true, sideIn: true });
      octRing('dressing', topParIn - 0.05, R2 + 0.05, crownBase + 1.00, crownBase + 1.18, { capTop: true, capBot: true, sideOut: true, sideIn: true });

      // 8 Corner Colonnade Stone Pillars + Gold Collars + Open Stone Crown Ring + 8 Pinnacles
      const vc = octVerts(R2 - parT * 0.5);                             // pillars centered at r = 4.80 m
      for (const [px, pz] of vc) {
        M.ashlar.take(new THREE.CylinderGeometry(0.46, 0.54, 6.80, 8).translate(px, crownBase + 1.18 + 3.40, pz));
        am('gold').take(new THREE.CylinderGeometry(0.56, 0.56, 0.26, 8).translate(px, crownBase + 1.32, pz));
        am('gold').take(new THREE.CylinderGeometry(0.54, 0.54, 0.26, 8).translate(px, 52.86, pz));
        collider(px, pz, 0.62, crownBase, 53.5);
        // Gold pinnacle spirelet at each corner atop the open crown ring
        M.dressing.box(px - 0.22, px + 0.22, crownTop, crownTop + 1.80, pz - 0.22, pz + 0.22, 'xXyZz');
        am('starSlate').take(new THREE.ConeGeometry(0.32, 1.65, 4).rotateY(Math.PI / 4).translate(px, crownTop + 1.80 + 0.825, pz));
        am('gold').take(new THREE.SphereGeometry(0.14, 8, 6).translate(px, crownTop + 3.55, pz));
      }
      octRing('ashlar', 3.80, 5.45, 53.0, crownTop - 0.22, { capTop: false, capBot: true, sideOut: true, sideIn: true });
      octRing('dressing', 3.74, 5.54, crownTop - 0.22, crownTop, { capTop: true, capBot: true, sideOut: true, sideIn: true });

      // 10. Exact Multi-Floor Collision & Climbable Solids
      solid(-R0 - 2.6, R0 + 2.6, -R0 - 2.6, R0 + 2.6, (u, v, o) => {
        const r = octDist(u, v);
        // Ordinal diagonal buttress fins outside R0 (below y = 10.45)
        if (r > R0) {
          for (const k of [1, 3, 5, 7]) {
            const a = (k * Math.PI) / 4, ca = Math.cos(a), sa = Math.sin(a);
            const lx = u * ca + v * sa, lz = -u * sa + v * ca;
            if (lx >= R0 - 0.05 && lx <= R0 + 2.25 && Math.abs(lz) <= 1.25) {
              const t = Math.max(0, Math.min(1, (lx - R0) / 2.25));
              o.push([SD, 10.45 - t * 1.60, 'stone']);
              return;
            }
          }
          return;
        }
        // Lower tier parapet & terrace outside R1 (y = 11.0 / 12.18)
        if (r > Rin) {
          // South portal cut through ground wall: walkable floor 0.04 under arch ceiling -> above hallH / parapet
          const top1 = r > lowParIn ? hallH + 1.18 : hallH;
          if (v > 0 && Math.abs(u) < portalW / 2) {
            o.push([SD, 0.04, 'paving']);
            o.push([archTop(portalW, portalSpring, 'pointed', u), top1, 'stone']);
          } else {
            o.push([SD, top1, 'stone']);
          }
          return;
        }
        // Inside Rotunda Hall (r <= Rin = 10.05): floor is ALWAYS walkable [SD, 0.04 or dais]
        let groundTop = 0.04;
        if (r <= 1.90) groundTop = 0.42;
        else if (r <= 2.55) groundTop = 0.23;

        // Interior staircase footprint (u = -8.4..-6.4, v = -3.8..+4.8) rises monotonically from 0.04 to mezY
        const onStair = u >= stairX0 - 0.05 && u <= stairX1 + 0.05 && v >= stairZ0 && v <= stairZ1;
        const onMez = r >= mezInnerR && (v <= stairZ0 || (u >= 0 && v <= 1.2));

        if (onStair) {
          o.push([SD, stairTopAt(v), 'wood']);
        } else if (onMez) {
          o.push([SD, groundTop, 'wood']);
          o.push([mezBot, mezY, 'wood']);
        } else {
          o.push([SD, groundTop, 'wood']);
        }

        // Everything ABOVE hallCeil (10.60)
        if (r > R1) {
          o.push([hallCeil, r > lowParIn ? hallH + 1.18 : hallH, 'stone']);
          return;
        }
        if (r > R2) {
          o.push([hallCeil, r > midParIn ? midTop + 1.18 : midTop, 'stone']);
          return;
        }
        // Sanctum Deck (r <= R2): open sky center + parapet rim 46.18 + Open Crown Ring overhead at 53.0..54.4
        const topRim = r > topParIn ? crownBase + 1.18 : crownBase + 0.03;
        o.push([hallCeil, topRim, 'stone']);
        if (r >= 3.74) o.push([53.0, crownTop, 'stone']);
      });

      return { lowerY: hallH, obsY: midTop, crownY: crownBase + 0.03, crystalY: 59.5, mezzanineY: mezY, lamps };
    },

    // ---- 2-Storey Gothic Academy Wing with Walkable 7-Bay Pointed-Arch Cloister & Corner Observatory Turret
    academyWing({ L = 30, D = 12, cloisterH = 5.2, cloisterD = 3.4, bays = 7, storeys = [3.6], pitch = 54, turretEnd = 'south' } = {}) {
      const bW = L / bays, archW = Math.min(2.90, bW - 1.20), spring = cloisterH - 3.05, wallD = 0.85;
      const e = cloisterH + storeys.reduce((a, b) => a + b, 0);

      // Walkable pointed cloister front at z = 0 (out toward -z)
      side([0, 0], [L, 0], [0, -1], () => {
        const holes = [];
        for (let i = 0; i < bays; i++) holes.push({ z: (i + 0.5) * bW, w: archW, y0: 0, spring, kind: 'pointed', depth: wallD, glass: false, sill: false });
        face({ L, y0: DEEP, y1: cloisterH, out: 'ashlar', inn: 'inStone', t: wallD, holes, reveal: 'ashlar' });
        for (const h of holes) surround(h, 0.26, 0.08);
        M.dressing.box(-0.18, 0.0, cloisterH - 0.34, cloisterH - 0.02, 0.02, L - 0.02, 'xyY');
      });
      for (const [ax, nx] of [[0, -1], [L, 1]]) {
        side([ax, 0], [ax, wallD], [nx, 0], (len) => face({ L: len, y0: DEEP, y1: cloisterH, out: 'ashlar' }));
        side([ax, wallD], [ax, cloisterD], [nx, 0], (len) => {
          const endArch = { z: len / 2, w: len - 0.85, y0: 0, spring: cloisterH - 2.35, kind: 'pointed', depth: wallD * 0.7, glass: false, sill: false };
          face({ L: len, y0: DEEP, y1: cloisterH, out: 'ashlar', inn: 'inStone', t: wallD * 0.7, holes: [endArch], reveal: 'ashlar' });
          surround(endArch, 0.22, 0.06);
        });
      }
      M.inPaving.box(0, L, -0.15, 0.04, 0, cloisterD, 'Y');
      poly('inStone', [[0.01, cloisterH - 0.28, wallD], [L - 0.01, cloisterH - 0.28, wallD], [L - 0.01, cloisterH - 0.28, cloisterD], [0.01, cloisterH - 0.28, cloisterD]], [0, -1, 0]);
      // Inner ground cloister wall at z = cloisterD with carved Academy doorway + lancet windows
      side([0, cloisterD], [L, cloisterD], [0, -1], () => {
        const holes = [{ z: L / 2, w: 2.0, y0: 0, spring: 2.5, kind: 'pointed', depth: 0.32, glass: false, sill: false }];
        for (let i = 0; i < bays; i++) if (i !== Math.floor(bays / 2)) holes.push({ z: (i + 0.5) * bW, w: 1.25, y0: 1.05, spring: 2.85, kind: 'pointed', depth: 0.30, glass: true });
        face({ L, y0: DEEP, y1: cloisterH, out: 'ashlar', holes, reveal: 'ashlar' });
        for (const h of holes) surround(h, h.glass === false ? 0.30 : 0.18, 0.07);
        const dp = holes[0], topD = dp.spring + dp.w * Math.sqrt(3) / 2;
        poly('wood', [[0.30, 0.04, dp.z - dp.w / 2], [0.30, 0.04, dp.z + dp.w / 2], [0.30, topD, dp.z + dp.w / 2], [0.30, topD, dp.z - dp.w / 2]], [-1, 0, 0]);
      });

      // Lower back & side stone walls (cloisterD..D) + Upper Stone Lecture Floor (y = cloisterH..e)
      side([0, D], [L, D], [0, 1], () => face({ L, y0: DEEP, y1: cloisterH, out: 'ashlar' }));
      for (const [ax, nx] of [[0, -1], [L, 1]]) side([ax, cloisterD], [ax, D], [nx, 0], (len) => face({ L: len, y0: DEEP, y1: cloisterH, out: 'ashlar' }));

      const [h1] = storeys;
      const runs = [[[0, 0], [L, 0], [0, -1]], [[0, D], [L, D], [0, 1]], [[0, 0], [0, D], [-1, 0]], [[L, 0], [L, D], [1, 0]]];
      runs.forEach(([A, B, n], f) => side(A, B, n, (len) => {
        const ws = [];
        if (f < 2) for (let i = 0; i < bays; i++) ws.push({ z: (i + 0.5) * (len / bays), w: 1.35, y0: cloisterH + 0.85, spring: cloisterH + h1 - 1.25, kind: 'pointed', mullion: true, depth: 0.35 });
        else for (const u of [len * 0.3, len * 0.7]) ws.push({ z: u, w: 1.15, y0: cloisterH + 0.85, spring: cloisterH + h1 - 1.25, kind: 'pointed', depth: 0.35 });
        face({ L: len, y0: cloisterH, y1: e, out: 'ashlar', holes: ws, reveal: 'ashlar' });
        for (const h of ws) surround(h, 0.22, 0.06);
        M.dressing.box(-0.14, 0.0, e - 0.26, e - 0.01, 0, len + 0.14, 'xyYZ');
      }));

      // Steep Slate Roof with proud wooden verge boards + Corner Observatory Turret + Stone Chimney
      const t = TAN(pitch);
      const { ridge } = gableRoof({ L, D, e, pitch, over: 0.45, gable: 0.35, ends: [true, true], endKind: 'stone', roofMat: 'slate' });
      const tx = turretEnd === 'south' ? L : 0;
      turret({ x: tx, z: 0, r: 1.75, low: cloisterH + 0.4, top: e + 2.2, h: 5.2 });
      am('gold').take(new THREE.SphereGeometry(0.18, 8, 6).translate(tx, e + 2.2 + 5.2 + 1.12, 0));
      M.stone.box(L * 0.25 - 0.55, L * 0.25 + 0.55, e, ridge + 1.4, D / 2 + 0.6, D / 2 + 1.4, 'xXzZ');
      M.dressing.box(L * 0.25 - 0.68, L * 0.25 + 0.68, ridge + 1.4, ridge + 1.6, D / 2 + 0.47, D / 2 + 1.53);

      const endArchW = cloisterD - wallD - 0.85, endSpring = cloisterH - 2.35, endMidV = (wallD + cloisterD) / 2;
      solid(-0.1, L + 0.1, -0.1, D + 0.1, (u, v, o) => {
        if (u < 0 || u > L || v < 0 || v > D) return;
        const top = e + Math.max(0, (D / 2 - Math.abs(v - D / 2)) * t);
        if (v < cloisterD) {
          const i = Math.min(bays - 1, Math.max(0, Math.floor(u / bW)));
          const dz = u - (i + 0.5) * bW;
          if (v < wallD) {
            if (Math.abs(dz) < archW / 2) {
              o.push([SD, 0.04, 'paving']);
              o.push([archTop(archW, spring, 'pointed', dz), top, 'roof']);
            } else {
              o.push([SD, top, 'roof']);
            }
          } else if (u < wallD * 0.7 || u > L - wallD * 0.7) {
            const dv = v - endMidV;
            if (Math.abs(dv) < endArchW / 2) {
              o.push([SD, 0.04, 'paving']);
              o.push([archTop(endArchW, endSpring, 'pointed', dv), top, 'roof']);
            } else {
              o.push([SD, top, 'roof']);
            }
          } else {
            o.push([SD, 0.04, 'paving']);
            o.push([cloisterH - 0.28, top, 'roof']);
          }
          return;
        }
        o.push([SD, top, 'roof']);
      });
      return { eave: e, ridge };
    },

    // ---- Ceremonial Stone Entrance Bridge (z = 0..len, x = -w/2..+w/2) with Twin Crystal Pylons
    ceremonialBridge({ len = 18, w = 12 } = {}) {
      const hW = w / 2, pw = 1.05, pIn = hW - pw;
      M.paving.rect([-pIn, 0.03, len], [1, 0, 0], [0, 0, -1], 2 * pIn, len, -pIn, -len);
      M.stone.box(-hW, hW, DEEP, 0.0, 0, len, 'xXzZ');
      for (const sx of [-1, 1]) {
        const x0 = sx < 0 ? -hW : pIn, x1 = sx < 0 ? -pIn : hW;
        M.ashlar.box(x0, x1, 0, 0.90, 0, len, 'xXzZ');
        M.dressing.box(x0 - 0.04, x1 + 0.04, 0.90, 1.06, -0.02, len + 0.02, 'xXyYzZ');
        // Twin Crystal Gate Pylon at start z = 1.2 m
        const px = sx * (hW - pw * 0.5), pz = 1.2;
        M.ashlar.box(px - 0.72, px + 0.72, 1.06, 4.10, pz - 0.72, pz + 0.72, 'xXzZ');
        M.dressing.box(px - 0.82, px + 0.82, 4.10, 4.35, pz - 0.82, pz + 0.82);
        am('gold').take(new THREE.CylinderGeometry(0.48, 0.56, 0.22, 6).translate(px, 4.46, pz));
        am('crystalShell').take(new THREE.OctahedronGeometry(0.68, 0).scale(0.85, 1.65, 0.85).translate(px, 5.75, pz));
        collider(px, pz, 0.88, 0, 5.5);
      }
      solid(-hW - 0.1, hW + 0.1, 0, len, (u, v, o) => {
        if (Math.abs(u) > hW) return;
        o.push([SD, Math.abs(u) > pIn ? 1.06 : 0.03, 'paving']);
      });
    },

    // ---- Courtyard North Overlook Retaining Wall (along x = 0..L in kit.run frame, face toward -x)
    overlookWall({ L, h = 10.0 } = {}) {
      M.stone.box(-0.20, 1.10, -h, 0.0, 0, L, 'xXzZ');
      M.ashlar.box(-0.02, 1.08, 0.0, 0.92, 0, L, 'xXzZ');
      M.dressing.box(-0.07, 1.13, 0.92, 1.08, -0.02, L + 0.02, 'xXyYzZ');
      solid(-0.1, 1.12, 0, L, (u, v, o) => { if (u >= -0.02 && u <= 1.08) o.push([SD, 1.08, 'stone']); });
    },

    // ---- Arcane Crystal Street Lamp
    arcaneLamp({ h = 4.4 } = {}) {
      M.dressing.box(-0.26, 0.26, DEEP, 0.72, -0.26, 0.26, 'xXYzZ');
      M.iron.take(new THREE.CylinderGeometry(0.06, 0.11, h - 0.72, 8).translate(0, 0.72 + (h - 0.72) / 2, 0));
      am('gold').box(-0.26, 0.26, h, h + 0.10, -0.26, 0.26);
      am('crystalShell').take(new THREE.OctahedronGeometry(0.24, 0).scale(0.9, 1.45, 0.9).translate(0, h + 0.44, 0));
      am('starSlate').take(new THREE.ConeGeometry(0.32, 0.34, 4).rotateY(Math.PI / 4).translate(0, h + 0.90, 0));
      collider(0, 0, 0.30, 0, h);
    },

    // ---- Carved Stone Courtyard Bench (walkable top y = 0.52 m)
    stoneBench({ L = 2.6 } = {}) {
      M.dressing.box(-L / 2 - 0.04, L / 2 + 0.04, 0.40, 0.52, -0.28, 0.28);
      M.dressing.box(-L / 2 + 0.16, -L / 2 + 0.46, DEEP, 0.40, -0.22, 0.22, 'xXzZ');
      M.dressing.box(L / 2 - 0.46, L / 2 - 0.16, DEEP, 0.40, -0.22, 0.22, 'xXzZ');
      solid(-L / 2 - 0.06, L / 2 + 0.06, -0.30, 0.30, (u, v, o) => { o.push([SD, 0.52, 'stone']); });
    },

    // ---- Academy Heraldic Banner Standard
    academyBanner({ h = 6.2 } = {}) {
      M.dressing.box(-0.28, 0.28, DEEP, 0.70, -0.28, 0.28, 'xXYzZ');
      M.timber.take(new THREE.CylinderGeometry(0.07, 0.11, h - 0.60, 8).translate(0, 0.70 + (h - 0.60) / 2, 0));
      M.timber.box(-0.04, 0.04, h - 0.14, h - 0.04, -0.02, 1.35);
      am('gold').take(new THREE.SphereGeometry(0.16, 8, 6).translate(0, h + 0.20, 0));
      am('velvetBlue').box(-0.03, 0.03, h - 2.35, h - 0.14, 0.16, 1.24);
      collider(0, 0, 0.30, 0, h);
    },

    // ---- Build GPU-ready Group for Arcane-specific materials
    object() {
      const group = new THREE.Group();
      group.name = 'town-arcane-extra';
      const mats = {
        pavingDark: darkSlatePaving(),
        gold: new THREE.MeshLambertMaterial({ color: 0xdfb045 }),
        velvetBlue: new THREE.MeshLambertMaterial({ color: 0x264b7c }),
        crystalShell: new THREE.MeshLambertMaterial({ color: 0x54d8f2 }),
        starSlate: new THREE.MeshLambertMaterial({ color: 0x2b3c52 }),
      };
      for (const [name, mk] of Object.entries(AM)) {
        if (!mk.p.length) continue;
        const mat = mats[name];
        mat.name = name;
        const mesh = new THREE.Mesh(mk.geometry(), mat);
        mesh.name = name;
        mesh.castShadow = name !== 'crystalShell';
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      return group;
    },
  };
  return arcane;
}
