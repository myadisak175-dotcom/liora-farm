// town-plaza-kit.js
// The central market plaza and giant bell tower kit: modular pieces in stone, timber, copper-slate and gilding for
// Liora's Grand Market Plaza (docs/metropolis-plan.md, docs/town-kit.md). Built on top of town-wall-kit.js (makers,
// frames, solids, colliders), castle-kit.js (faces with openings, surrounds, timber storeys, gabled roofs, turrets), and
// town-alleys-kit.js (the town's houses and stairs stepping up behind the square). Keeps plaza-only materials (dark
// paving cobbles, clock dial, gold trim, fountain water, stall/banner cloth) self-contained via kit.M.stone.constructor
// so town-wall-kit.js stays untouched.
//
//   const kit = createWallKit(), castle = createCastleKit(kit), alleys = createAlleyKit(kit, castle);
//   const plaza = createPlazaKit(kit, castle, alleys);
//   plaza.paving({ x0, x1, z0, z1, y, xCuts, zCuts, isDark, skip })
//   plaza.bellTower({ baseHalf, archW, archSpring, baseH, shaftHalf, shaftTop, belfryHalf, belfryTop, spireR, spireH })
//   plaza.fountain({ rStep1, rStep2, rRim, rIn })
//   plaza.guildHall({ L, D, arcadeH, arcadeD, bays, storeys, pitch, roof, plaster })
//   plaza.marketStall({ w, d, h, cloth, goods })
//   plaza.shopHouse({ L, D, ground, storeys, pitch, gableFront, plaster, roof, shutters, door, ends, chimney, awning })
//   plaza.streetLamp({ h })
//   plaza.stoneBench({ L })
//   plaza.bannerPost({ h, cloth })
//   scene.add(kit.object(), plaza.object())

import * as THREE from 'three';

const TAN = (deg) => Math.tan(deg * Math.PI / 180);
const V2 = ([a, b]) => new THREE.Vector2(a, b);
const ROT_OUT = new THREE.Matrix4().makeRotationY(-Math.PI / 2);

const PLAZA_MASONRY = /* glsl */`
uniform vec3 uCourse;
uniform float uJoint;
float pmHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float pmNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pmHash(i), pmHash(i + vec2(1.0, 0.0)), f.x), mix(pmHash(i + vec2(0.0, 1.0)), pmHash(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 pmMasonry(vec2 m, vec3 base) {
  float H = uCourse.x, row = floor(m.y / H);
  float L = uCourse.y * (0.6 + 0.8 * pmHash(vec2(row, 1.7)));
  float u = m.x + pmHash(vec2(row, 9.1)) * L;
  float col = floor(u / L);
  vec2 f = vec2(fract(u / L) * L, fract(m.y / H) * H);
  float e = min(min(f.x, L - f.x), min(f.y, H - f.y));
  float px = max(length(fwidth(m)), 1e-4);
  float joint = (1.0 - smoothstep(uJoint * 0.35, uJoint, e)) * (1.0 - smoothstep(uJoint * 0.5, uJoint * 2.2, px));
  float t = pmHash(vec2(col, row) + 0.37);
  vec3 c = base * (1.0 + uCourse.z * (t - 0.5) * 2.0);
  c *= 0.93 + 0.14 * pmNoise(m * 0.3);
  return mix(c, base * 0.74, joint * 0.55);
}
`;

function darkPavingMaterial() {
  const mat = new THREE.MeshLambertMaterial({ color: 0x8d887e });
  mat.name = 'pavingDark';
  mat.defines = { USE_UV: '' };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCourse = { value: new THREE.Vector3(0.55, 0.72, 0.08) };
    shader.uniforms.uJoint = { value: 0.018 };
    shader.fragmentShader = PLAZA_MASONRY + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = pmMasonry(vUv, diffuseColor.rgb);');
  };
  mat.customProgramCacheKey = () => 'town-plaza-masonry';
  return mat;
}

export function createPlazaKit(kit, castle, alleys) {
  const M = kit.M, { solid, collider } = kit, SD = kit.SOLID_DEEP, DEEP = kit.DEEP;
  const { face, surround, beam, timberStorey, gableRoof, turret, poly, side, archTop } = castle;
  const Maker = M.stone.constructor;
  const PM = {
    pavingDark: new Maker(), gold: new Maker(), clockDial: new Maker(), fountainWater: new Maker(),
    clothRed: new Maker(), clothBlue: new Maker(), clothGreen: new Maker(), clothCream: new Maker(),
  };
  // Always mirror kit.M.stone.f so every plaza material honors kit.at / kit.run / castle.side automatically
  const pm = (name) => { const mk = PM[name]; mk.f = M.stone.f; return mk; };

  // Helper: clock face on a castle.side() face (face sits at x = 0 facing -x; strictly staggered along x so 0 coplanar planes)
  function clockFace(zc, yc, rOut = 2.82) {
    const segs = 24, rDial = rOut - 0.30, rBezelIn = rDial + 0.01;
    // 1. Gold moulded bezel ring: x = -0.18..+0.02 (back inside stone wall, front proud 18 cm)
    const bezel = new THREE.Shape();
    bezel.absarc(zc, yc, rOut, 0, Math.PI * 2, false);
    bezel.holes.push(new THREE.Path().absarc(zc, yc, rBezelIn, 0, Math.PI * 2, true));
    pm('gold').take(new THREE.ExtrudeGeometry(bezel, { depth: 0.20, bevelEnabled: false, curveSegments: segs }), ROT_OUT.clone().setPosition(0.02, 0, 0));

    // 2. Dark slate clock dial disc: x = -0.10..+0.02 (front 8 cm behind bezel front, 2 cm in front of stone)
    const dial = new THREE.CylinderGeometry(rDial, rDial, 0.12, segs);
    dial.rotateZ(Math.PI / 2);
    dial.translate(-0.04, yc, zc);
    pm('clockDial').take(dial);

    // 3. Inner gold chapter ring & 12 hour markers: x = -0.14..-0.08 (front 4 cm proud of dial)
    const ring = new THREE.Shape();
    ring.absarc(zc, yc, rDial * 0.69, 0, Math.PI * 2, false);
    ring.holes.push(new THREE.Path().absarc(zc, yc, rDial * 0.64, 0, Math.PI * 2, true));
    pm('gold').take(new THREE.ExtrudeGeometry(ring, { depth: 0.06, bevelEnabled: false, curveSegments: segs }), ROT_OUT.clone().setPosition(-0.08, 0, 0));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, len = i % 3 === 0 ? 0.44 : 0.30, w = i % 3 === 0 ? 0.11 : 0.07;
      const rr = rDial * 0.80;
      const g = new THREE.BoxGeometry(0.06, len, w);
      g.rotateX(a);
      g.translate(-0.11, yc + Math.cos(a) * rr, zc + Math.sin(a) * rr);
      pm('gold').take(g);
    }

    // 4. Hour hand (~10 o'clock): x = -0.20..-0.13
    {
      const a = -Math.PI / 3, hLen = rDial * 0.48;
      const g = new THREE.BoxGeometry(0.07, hLen, 0.15);
      g.translate(0, hLen * 0.38, 0);
      g.rotateX(a);
      g.translate(-0.165, yc, zc);
      pm('gold').take(g);
    }
    // 5. Minute hand (~2 o'clock): x = -0.26..-0.19
    {
      const a = Math.PI / 3, mLen = rDial * 0.72;
      const g = new THREE.BoxGeometry(0.07, mLen, 0.10);
      g.translate(0, mLen * 0.40, 0);
      g.rotateX(a);
      g.translate(-0.225, yc, zc);
      pm('gold').take(g);
    }
    // 6. Central gilt boss: x = -0.32..-0.18
    {
      const g = new THREE.CylinderGeometry(0.20, 0.24, 0.14, 12);
      g.rotateZ(Math.PI / 2);
      g.translate(-0.25, yc, zc);
      pm('gold').take(g);
    }
  }

  // Helper: 12-sided stone cylinder / frustum (matches polygon top & side precisely)
  function polyColumn(mk, cx, cz, r0, r1, y0, y1, sides = 12, capTop = true, capBot = false) {
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * r0, cz + Math.sin(a) * r0, cx + Math.cos(a) * r1, cz + Math.sin(a) * r1]);
    }
    const target = PM[mk] ? pm(mk) : M[mk];
    for (let i = 0; i < sides; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % sides], am = ((i + 0.5) / sides) * Math.PI * 2;
      const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
      const ny = (r0 - r1), nh = (y1 - y0), nl = Math.hypot(ny, nh) || 1;
      const nrm = [Math.cos(am) * nh / nl, ny / nl, Math.sin(am) * nh / nl];
      const A0 = [p0[0], y0, p0[1]], B0 = [p1[0], y0, p1[1]], A1 = [p0[2], y1, p0[3]], B1 = [p1[2], y1, p1[3]];
      const q = [[B0, [i + 1, y0]], [A0, [i, y0]], [A1, [i, y1]], [B1, [i + 1, y1]]];
      for (const k of [0, 1, 2, 0, 2, 3]) target.vert(q[k][0], nrm, [q[k][1][0] * l, q[k][1][1]]);
    }
    if (capTop) {
      for (let i = 1; i < sides - 1; i++) {
        const A = [pts[0][2], y1, pts[0][3]], B = [pts[i + 1][2], y1, pts[i + 1][3]], C = [pts[i][2], y1, pts[i][3]];
        target.tri(A, B, C, [A[0], A[2]], [B[0], B[2]], [C[0], C[2]]);
      }
    }
    if (capBot) {
      for (let i = 1; i < sides - 1; i++) {
        const A = [pts[0][0], y0, pts[0][1]], B = [pts[i][0], y0, pts[i][1]], C = [pts[i + 1][0], y0, pts[i + 1][1]];
        target.tri(A, B, C, [A[0], A[2]], [B[0], B[2]], [C[0], C[2]]);
      }
    }
  }

  const plaza = {
    PM,

    // ---- Inlaid cobblestone paving (subdivided cleanly along xCuts / zCuts so dark & pale never overlap)
    paving({ x0, x1, z0, z1, y = 0.03, xCuts = null, zCuts = null, isDark = null, skip = null }) {
      const xs = Array.from(new Set([x0, x1, ...(xCuts || [])])).filter((x) => x >= x0 - 1e-6 && x <= x1 + 1e-6).sort((a, b) => a - b);
      const zs = Array.from(new Set([z0, z1, ...(zCuts || [])])).filter((z) => z >= z0 - 1e-6 && z <= z1 + 1e-6).sort((a, b) => a - b);
      const pav = M.paving, dark = pm('pavingDark');
      for (let i = 0; i + 1 < xs.length; i++) {
        const xa = xs[i], xb = xs[i + 1];
        if (xb - xa < 0.02) continue;
        for (let j = 0; j + 1 < zs.length; j++) {
          const za = zs[j], zb = zs[j + 1];
          if (zb - za < 0.02) continue;
          const cx = (xa + xb) * 0.5, cz = (za + zb) * 0.5;
          if (skip && skip(cx, cz, xa, xb, za, zb)) continue;
          const target = isDark && isDark(cx, cz, i, j) ? dark : pav;
          target.rect([xa, y, zb], [1, 0, 0], [0, 0, -1], xb - xa, zb - za, xa, -zb);
        }
      }
    },

    // ---- 60+ m Monumental 4-Way Open-Arch Bell & Clocktower (climbable outside to Lower Gallery 12.5m, Sky Belfry 39m, Spire Walk 46.5m)
    bellTower({ baseHalf = 8.9, archW = 7.0, archSpring = 5.4, baseH = 12.5, shaftHalf = 6.3, shaftTop = 39.0, belfryHalf = 3.9, belfryTop = 46.5, spireR = 1.65, spireH = 15.8 } = {}) {
      const bH = baseHalf, aH = archW / 2, bCrown = archSpring + aH, parT = 1.15;
      const archSpec = { w: archW, y0: 0, spring: archSpring, kind: 'round', depth: bH - aH, glass: false, sill: false };
      const bFaces = [[[-bH, -bH], [-bH, bH], [-1, 0]], [[-bH, bH], [bH, bH], [0, 1]], [[bH, bH], [bH, -bH], [1, 0]], [[bH, -bH], [-bH, -bH], [0, -1]]];
      const innerSpandrel = (d, zMid, w, spring, yTop) => {
        const segs = 14, r = w / 2;
        for (let i = 0; i < segs; i++) {
          const t0 = i / segs * Math.PI, t1 = (i + 1) / segs * Math.PI;
          const z0 = zMid + Math.cos(t0) * r, y0 = spring + Math.sin(t0) * r;
          const z1 = zMid + Math.cos(t1) * r, y1 = spring + Math.sin(t1) * r;
          poly('inStone', [[d, y0, z0], [d, yTop, z0], [d, yTop, z1], [d, y1, z1]], [1, 0, 0]);
        }
      };

      // 1. Base (y 0..baseH) with 4 open walk-through arches meeting cleanly at the central crossing (±aH)
      bFaces.forEach(([A, B, n]) => side(A, B, n, (L) => {
        const arch = { ...archSpec, z: L / 2 };
        face({ L, y0: DEEP, y1: baseH, out: 'ashlar', holes: [arch], reveal: 'ashlar' });
        surround(arch, 0.42, 0.12);
        innerSpandrel(bH - aH, L / 2, archW, archSpring, bCrown + 0.05);
        // Plinths only on outer piers beside the arch surround (0 coplanar with surround)
        const sOut = aH + 0.42 + 0.06;
        M.dressing.box(-0.18, 0.0, DEEP, 1.35, 0, L / 2 - sOut, 'xyYZ');
        M.dressing.box(-0.18, 0.0, DEEP, 1.35, L / 2 + sOut, L + 0.18, 'xyYZ');
        // Lower gallery cornice lip (stops 2 cm short of gallery top)
        M.dressing.box(-0.22, 0.0, baseH - 0.42, baseH - 0.02, 0, L + 0.22, 'xyYZ');
      }));

      // Crossing floor (inPaving y=0.04 spanning the 4 arch tunnels without overlapping corner piers or exterior paving)
      M.inPaving.box(-aH, aH, -0.15, 0.04, -bH, bH, 'Y');
      M.inPaving.box(-bH, -aH, -0.15, 0.04, -aH, aH, 'Y');
      M.inPaving.box(aH, bH, -0.15, 0.04, -aH, aH, 'Y');
      // Crossing vaulted-effect coffered ceiling at y = bCrown + 0.05 (inset ribs)
      poly('inStone', [[-aH, bCrown + 0.05, -aH], [aH, bCrown + 0.05, -aH], [aH, bCrown + 0.05, aH], [-aH, bCrown + 0.05, aH]], [0, -1, 0]);
      M.dressing.box(-0.22, 0.22, bCrown - 0.18, bCrown - 0.01, -aH + 0.02, aH - 0.02, 'xXyzZ');
      M.dressing.box(-aH + 0.02, -0.23, bCrown - 0.18, bCrown - 0.01, -0.22, 0.22, 'xXyzZ');
      M.dressing.box(0.23, aH - 0.02, bCrown - 0.18, bCrown - 0.01, -0.22, 0.22, 'xXyzZ');

      // Lower Gallery walk (y = baseH, between ±shaftHalf and ±parapetIn) + Flush 1.15 m Climbable Parapet
      const lowParIn = bH - parT;
      for (const [xa, xb, za, zb] of [
        [-lowParIn, lowParIn, -lowParIn, -shaftHalf],
        [-lowParIn, lowParIn, shaftHalf, lowParIn],
        [-lowParIn, -shaftHalf, -shaftHalf, shaftHalf],
        [shaftHalf, lowParIn, -shaftHalf, shaftHalf],
      ]) M.paving.rect([xa, baseH, zb], [1, 0, 0], [0, 0, -1], xb - xa, zb - za, xa, -zb);

      bFaces.forEach(([A, B, n]) => side(A, B, n, (L) => {
        // (each side's parapet and coping stop short of the corner ahead, where the next side's own run starts: the
        // two used to overlap there, their faces in one plane, and flickered on the iPhone)
        M.ashlar.box(0, parT, baseH, baseH + 1.00, 0, L - parT, 'xXz');
        M.dressing.box(-0.05, parT + 0.05, baseH + 1.00, baseH + 1.18, -0.05, L - parT - 0.05, 'xXyYz');
      }));

      // 2. Main Clock Shaft (y = baseH..shaftTop, ±shaftHalf, FLUSH climbable vertical walls)
      const sH = shaftHalf;
      const sFaces = [[[-sH, -sH], [-sH, sH], [-1, 0]], [[-sH, sH], [sH, sH], [0, 1]], [[sH, sH], [sH, -sH], [1, 0]], [[sH, -sH], [-sH, -sH], [0, -1]]];
      sFaces.forEach(([A, B, n]) => side(A, B, n, (L) => {
        const wins = [-1.45, 1.45].map((dz) => ({ z: L / 2 + dz, w: 1.05, y0: baseH + 2.8, spring: baseH + 8.6, kind: 'pointed', depth: 0.45 }));
        face({ L, y0: baseH, y1: shaftTop, out: 'ashlar', holes: wins, reveal: 'ashlar' });
        for (const h of wins) surround(h, 0.24, 0.06);
        for (const cy of [baseH + 1.4, 24.4, 27.2]) M.dressing.box(-0.14, 0.0, cy - 0.16, cy + 0.16, 0, L + 0.14, 'xyYZ');
        // Giant Clock Face centered at y = 33.0 m
        clockFace(L / 2, 33.0, 2.82);
        // Belfry gallery cornice (2 cm below shaftTop) + Flush 1.15 m Climbable Parapet
        M.dressing.box(-0.24, 0.0, shaftTop - 0.45, shaftTop - 0.02, 0, L + 0.24, 'xyYZ');
        M.ashlar.box(0, parT, shaftTop, shaftTop + 1.00, 0, L - parT, 'xXz');
        M.dressing.box(-0.05, parT + 0.05, shaftTop + 1.00, shaftTop + 1.18, -0.05, L - parT - 0.05, 'xXyYz');
      }));

      // 3. Sky Gallery & Open Belfry Floor (y = shaftTop, cut cleanly around the 4 piers inside ±belfryHalf)
      const skyParIn = sH - parT, fH = belfryHalf, fArchIn = fH - parT; // fArchIn = 2.75 m
      for (const [xa, xb, za, zb] of [
        [-skyParIn, skyParIn, -skyParIn, -fH],
        [-skyParIn, skyParIn, fH, skyParIn],
        [-skyParIn, -fH, -fH, fH],
        [fH, skyParIn, -fH, fH],
      ]) M.paving.rect([xa, shaftTop, zb], [1, 0, 0], [0, 0, -1], xb - xa, zb - za, xa, -zb);
      // Open belfry interior inPaving floor (2.5 cm proud step sitting cleanly above 39.005 ashlar sill)
      M.inPaving.box(-fArchIn, fArchIn, shaftTop + 0.006, shaftTop + 0.03, -fH, fH, 'xXYzZ');
      M.inPaving.box(-fH, -fArchIn, shaftTop + 0.006, shaftTop + 0.03, -fArchIn, fArchIn, 'xYzZ');
      M.inPaving.box(fArchIn, fH, shaftTop + 0.006, shaftTop + 0.03, -fArchIn, fArchIn, 'XYzZ');

      // 4. Open Belfry (y = shaftTop..belfryTop, ±belfryHalf, 4 open 5.50m round arches)
      const fArchW = 2 * fArchIn, fSpring = shaftTop + 3.60, fCrown = fSpring + fArchIn;
      const fFaces = [[[-fH, -fH], [-fH, fH], [-1, 0]], [[-fH, fH], [fH, fH], [0, 1]], [[fH, fH], [fH, -fH], [1, 0]], [[fH, -fH], [-fH, -fH], [0, -1]]];
      fFaces.forEach(([A, B, n]) => side(A, B, n, (L) => {
        const arch = { z: L / 2, w: fArchW, y0: shaftTop + 0.005, spring: fSpring, kind: 'round', depth: fH - fArchIn, glass: false, sill: false };
        face({ L, y0: shaftTop - 0.12, y1: belfryTop, out: 'ashlar', holes: [arch], reveal: 'ashlar' });
        surround(arch, 0.28, 0.08);
        innerSpandrel(fH - fArchIn, L / 2, fArchW, fSpring, fCrown + 0.05);
        M.dressing.box(-0.20, 0.0, belfryTop - 0.40, belfryTop - 0.02, 0, L + 0.20, 'xyYZ');
        M.ashlar.box(0, parT, belfryTop, belfryTop + 1.00, 0, L - parT, 'xXz');
        M.dressing.box(-0.05, parT + 0.05, belfryTop + 1.00, belfryTop + 1.18, -0.05, L - parT - 0.05, 'xXyYz');
      }));
      // Belfry ceiling (flat stone at crown + 0.05) + heavy timber bell beam
      poly('inStone', [[-fArchIn, fCrown + 0.05, -fArchIn], [fArchIn, fCrown + 0.05, -fArchIn], [fArchIn, fCrown + 0.05, fArchIn], [-fArchIn, fCrown + 0.05, fArchIn]], [0, -1, 0]);
      M.timber.box(-fArchIn - 0.02, fArchIn + 0.02, fCrown - 0.72, fCrown - 0.34, -0.22, 0.22, 'xXyYzZ');

      // 5. Spire Walk (y = belfryTop), Corner Pinnacles, Octagonal Slate Spire & Gold Finial
      const spParIn = fH - parT;
      M.paving.rect([-spParIn, belfryTop, -spParIn], [1, 0, 0], [0, 0, -1], 2 * spParIn, 2 * spParIn, -spParIn, -spParIn);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const px = sx * (fH - parT * 0.5), pz = sz * (fH - parT * 0.5), py = belfryTop + 1.18;
        M.dressing.box(px - 0.22, px + 0.22, py, py + 1.75, pz - 0.22, pz + 0.22, 'xXyZz');
        M.slate.cone(px, pz, 0.30, py + 1.75, 1.55, 0, Math.PI * 2, 4, 2);
        pm('gold').take(new THREE.SphereGeometry(0.11, 8, 6).translate(px, py + 3.38, pz));
      }
      M.dressing.round(0, 0, spireR + 0.05, spireR + 0.05, belfryTop - 0.02, belfryTop + 0.24, 0, Math.PI * 2);
      M.slate.cone(0, 0, spireR, belfryTop + 0.24, spireH, Math.PI / 8, Math.PI * 2 + Math.PI / 8, 8, 6);
      const spTip = belfryTop + 0.24 + spireH;
      pm('gold').take(new THREE.CylinderGeometry(0.08, 0.14, 2.8, 10).translate(0, spTip + 1.15, 0));
      pm('gold').take(new THREE.SphereGeometry(0.28, 12, 10).translate(0, spTip + 0.85, 0));
      pm('gold').take(new THREE.BoxGeometry(1.15, 0.14, 0.14).translate(0, spTip + 2.05, 0));

      // 6. Exact Multi-Floor Collision & Climbable Solids
      const Ra = spireR * Math.cos(Math.PI / 8);
      solid(-bH - 0.1, bH + 0.1, -bH - 0.1, bH + 0.1, (u, v, o) => {
        const au = Math.abs(u), av = Math.abs(v), d = Math.max(au, av);
        if (d > bH) return;
        const topBase = d > lowParIn ? baseH + 1.18 : baseH;
        const underArch = au < aH || av < aH;
        const baseArchCeil = (au < aH && av < aH) ? bCrown : (au < aH ? archTop(archW, archSpring, 'round', u) : archTop(archW, archSpring, 'round', v));
        if (d > sH) {
          if (underArch) { o.push([SD, 0.04, 'paving']); o.push([baseArchCeil, topBase, 'stone']); }
          else o.push([SD, topBase, 'stone']);
          return;
        }
        let shaftLow = SD;
        if (underArch) { o.push([SD, 0.04, 'paving']); shaftLow = baseArchCeil; }
        if (d > fH) {
          o.push([shaftLow, d > skyParIn ? shaftTop + 1.18 : shaftTop, 'stone']);
          return;
        }
        // Core shaft + belfry + spire
        let spireTop = belfryTop;
        if (d > spParIn) spireTop = belfryTop + 1.18;
        else {
          let rho = 0;
          for (let k = 0; k < 8; k++) {
            const a = (k + 0.5) * Math.PI / 4;
            rho = Math.max(rho, u * Math.cos(a) + v * Math.sin(a));
          }
          if (rho < Ra) spireTop = Math.max(belfryTop, belfryTop + 0.24 + spireH * (1 - rho / Ra));
        }
        if (au < fArchIn || av < fArchIn) {
          o.push([shaftLow, shaftTop + 0.01, 'stone']);
          const fCeil = (au < fArchIn && av < fArchIn) ? fCrown + 0.05 : (au < fArchIn ? archTop(fArchW, fSpring, 'round', u) : archTop(fArchW, fSpring, 'round', v));
          o.push([fCeil, spireTop, spireTop > belfryTop + 1.2 ? 'roof' : 'stone']);
        } else {
          o.push([shaftLow, spireTop, spireTop > belfryTop + 1.2 ? 'roof' : 'stone']);
        }
      });

      return { apex: spTip + 2.55, galleryY: shaftTop, spireWalkY: belfryTop, bellY: fCrown - 0.72 };
    },

    // ---- Grand Tiered Stone Fountain (12-sided carved basins, turquoise water, gilded spouts)
    fountain({ rStep1 = 7.6, rStep2 = 7.0, rRim = 6.2, rIn = 5.45 } = {}) {
      // Lower plinth steps
      polyColumn('dressing', 0, 0, rStep1, rStep1, DEEP, 0.22, 12, true, false);
      polyColumn('dressing', 0, 0, rStep2, rStep2, 0.22, 0.44, 12, true, false);
      // Outer basin wall (ashlar outer + inner ring wall + dressed coping + inner paving floor)
      polyColumn('ashlar', 0, 0, rRim, rRim, 0.44, 1.20, 12, false, false);
      M.ashlar.round(0, 0, rIn, rIn, 0.65, 1.20, 0, Math.PI * 2, false);
      polyColumn('dressing', 0, 0, rRim + 0.14, rRim + 0.14, 1.20, 1.38, 12, true, false);
      M.dressing.ring(0, 0, rRim, rRim + 0.14, 1.20, false);
      M.dressing.ring(0, 0, rIn - 0.08, rRim, 1.38, true);
      M.dressing.round(0, 0, rIn - 0.08, rIn - 0.08, 1.20, 1.38, 0, Math.PI * 2, false);
      M.paving.ring(0, 0, 1.15, rIn, 0.65, true);
      pm('fountainWater').ring(0, 0, 0.90, rIn - 0.02, 1.16, true);

      // Central column & mid carved basin (stepped collar + bright upright drum so it reads solid from below)
      polyColumn('ashlar', 0, 0, 1.45, 1.10, 0.65, 1.85, 8, true, false);
      polyColumn('dressing', 0, 0, 0.92, 0.80, 1.85, 2.55, 8, false, false);
      polyColumn('dressing', 0, 0, 1.15, 2.75, 2.55, 2.88, 12, false, false);
      polyColumn('ashlar', 0, 0, 2.95, 2.95, 2.88, 3.25, 12, false, false);
      M.dressing.ring(0, 0, 2.75, 2.95, 2.88, false);
      M.dressing.ring(0, 0, 2.55, 2.95, 3.25, true);
      M.dressing.round(0, 0, 2.55, 2.55, 2.98, 3.25, 0, Math.PI * 2, false);
      M.paving.ring(0, 0, 0.55, 2.55, 2.98, true);
      pm('fountainWater').ring(0, 0, 0.55, 2.55, 3.12, true);

      // Upper pedestal & top carved basin (stepped collar + bright upright drum) + gilt finial
      polyColumn('dressing', 0, 0, 0.62, 0.50, 2.98, 4.45, 8, false, false);
      polyColumn('dressing', 0, 0, 0.68, 1.36, 4.45, 4.72, 12, false, false);
      polyColumn('ashlar', 0, 0, 1.48, 1.48, 4.72, 5.05, 12, false, false);
      M.dressing.ring(0, 0, 1.36, 1.48, 4.72, false);
      M.dressing.ring(0, 0, 1.16, 1.48, 5.05, true);
      M.dressing.round(0, 0, 1.16, 1.16, 4.82, 5.05, 0, Math.PI * 2, false);
      M.paving.ring(0, 0, 0.34, 1.16, 4.82, true);
      pm('fountainWater').ring(0, 0, 0.34, 1.16, 4.94, true);

      polyColumn('dressing', 0, 0, 0.38, 0.22, 4.82, 5.85, 8, true, false);
      pm('gold').take(new THREE.SphereGeometry(0.28, 10, 8).translate(0, 6.08, 0));
      pm('gold').take(new THREE.ConeGeometry(0.12, 0.45, 8).translate(0, 6.45, 0));
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        const g = new THREE.CylinderGeometry(0.05, 0.07, 0.55, 8);
        g.rotateZ(Math.PI / 2 - 0.35);
        g.rotateY(a);
        g.translate(Math.cos(a) * 1.42, 4.98, Math.sin(a) * 1.42);
        pm('gold').take(g);
      }

      solid(-rStep1 - 0.1, rStep1 + 0.1, -rStep1 - 0.1, rStep1 + 0.1, (u, v, o) => {
        const r = Math.hypot(u, v);
        if (r > rStep1) return;
        let top = 0.22;
        if (r < 0.7) top = 6.35;
        else if (r < 1.48) top = 5.05;
        else if (r < 2.95) top = 3.25;
        else if (r < rIn) top = 0.65;
        else if (r < rRim + 0.14) top = 1.38;
        else if (r < rStep2) top = 0.44;
        o.push([SD, top, 'stone']);
      });
    },

    // ---- Grand Guild Hall with Walkable 5-Bay Covered Stone Arcade (x 0..L, z 0..D, front at z 0 toward -z)
    guildHall({ L = 28, D = 14, arcadeH = 4.6, arcadeD = 3.6, bays = 5, storeys = [3.6, 3.2], pitch = 54, roof = 'slate', plaster = 'plaster' } = {}) {
      const bW = L / bays, archW = bW - 1.15, spring = arcadeH - 2.35, crown = spring + archW / 2;
      const wallD = 0.90, ceilY = Math.min(arcadeH - 0.04, Math.max(arcadeH - 0.28, crown + 0.06));
      const e = arcadeH + storeys.reduce((a, b) => a + b, 0);

      // Ground arcade front at z = 0 (out toward -z, reveals back to wallD)
      side([0, 0], [L, 0], [0, -1], () => {
        const holes = [];
        for (let i = 0; i < bays; i++) holes.push({ z: (i + 0.5) * bW, w: archW, y0: 0, spring, kind: 'round', depth: wallD, glass: false, sill: false });
        face({ L, y0: DEEP, y1: arcadeH, out: 'ashlar', inn: 'inStone', t: wallD, holes, reveal: 'ashlar' });
        for (const h of holes) surround(h, 0.28, 0.08);
        M.dressing.box(-0.18, 0.0, arcadeH - 0.34, arcadeH - 0.02, 0.02, L - 0.02, 'xyY');
      });
      // Arcade ends at x = 0 and x = L (cap front wall thickness + open end arch with inner stone face)
      for (const [ax, nx] of [[0, -1], [L, 1]]) {
        side([ax, 0], [ax, wallD], [nx, 0], (len) => face({ L: len, y0: DEEP, y1: arcadeH, out: 'ashlar' }));
        side([ax, wallD], [ax, arcadeD], [nx, 0], (len) => {
          const endArch = { z: len / 2, w: len - 0.85, y0: 0, spring: arcadeH - 2.1, kind: 'round', depth: wallD * 0.7, glass: false, sill: false };
          face({ L: len, y0: DEEP, y1: arcadeH, out: 'ashlar', inn: 'inStone', t: wallD * 0.7, holes: [endArch], reveal: 'ashlar' });
          surround(endArch, 0.24, 0.06);
        });
      }
      // Arcade inner floor (y = 0.04) & ceiling (y = ceilY, above arch crown)
      M.inPaving.box(0, L, -0.15, 0.04, 0, arcadeD, 'Y');
      poly('inStone', [[0.01, ceilY, wallD], [L - 0.01, ceilY, wallD], [L - 0.01, ceilY, arcadeD], [0.01, ceilY, arcadeD]], [0, -1, 0]);
      // Inner stone hall wall along z = arcadeD (with grand guild portal & mullioned windows)
      side([0, arcadeD], [L, arcadeD], [0, -1], () => {
        const holes = [{ z: L / 2, w: 2.3, y0: 0, spring: 2.7, kind: 'round', depth: 0.35, glass: false, sill: false }];
        for (let i = 0; i < bays; i++) {
          if (i === Math.floor(bays / 2)) continue;
          holes.push({ z: (i + 0.5) * bW, w: 1.45, y0: 1.15, spring: 2.95, kind: 'flat', depth: 0.32 });
        }
        face({ L, y0: DEEP, y1: arcadeH, out: 'ashlar', holes, reveal: 'ashlar' });
        for (const h of holes) surround(h, h.glass === false ? 0.36 : 0.20, 0.08);
        const dp = holes[0], topD = dp.spring + dp.w / 2;
        poly('wood', [[0.32, 0.04, dp.z - dp.w / 2], [0.32, 0.04, dp.z + dp.w / 2], [0.32, topD, dp.z + dp.w / 2], [0.32, topD, dp.z - dp.w / 2]], [-1, 0, 0]);
      });

      // Lower back & side stone walls (z = arcadeD..D, y = DEEP..arcadeH)
      side([0, D], [L, D], [0, 1], () => face({ L, y0: DEEP, y1: arcadeH, out: 'ashlar' }));
      for (const [ax, nx] of [[0, -1], [L, 1]]) {
        side([ax, arcadeD], [ax, D], [nx, 0], (len) => face({ L: len, y0: DEEP, y1: arcadeH, out: 'ashlar' }));
      }

      // Upper Storeys (ceremonial stone 1st floor + timber-framed 2nd floor, sitting flush above arcadeH)
      const [h1, h2] = storeys;
      const runs = [[[0, 0], [L, 0], [0, -1]], [[0, D], [L, D], [0, 1]], [[0, 0], [0, D], [-1, 0]], [[L, 0], [L, D], [1, 0]]];
      runs.forEach(([A, B, n], f) => side(A, B, n, (len) => {
        const ws = [];
        if (f < 2) {
          for (let i = 0; i < bays; i++) ws.push({ z: (i + 0.5) * (len / bays), w: 1.35, y0: arcadeH + 0.95, spring: arcadeH + h1 - 1.15, kind: 'round', mullion: true, depth: 0.35 });
        } else {
          for (const u of [len * 0.28, len * 0.72]) ws.push({ z: u, w: 1.15, y0: arcadeH + 0.95, spring: arcadeH + h1 - 1.15, kind: 'round', depth: 0.35 });
        }
        face({ L: len, y0: arcadeH, y1: arcadeH + h1, out: 'ashlar', holes: ws, reveal: 'ashlar' });
        for (const h of ws) surround(h, 0.22, 0.06);
        M.dressing.box(-0.14, 0.0, arcadeH + h1 - 0.26, arcadeH + h1 - 0.01, 0, len + 0.14, 'xyYZ');
        timberStorey({ L: len, y0: arcadeH + h1, h: h2, plaster, windows: true });
      }));

      // Steep Gabled Roof + Central Cross Gable (Zwerchhaus) + Twin Corner Turrets + Chimneys
      const { ridge } = gableRoof({ L, D, e, pitch, over: 0.50, gable: 0.35, ends: [true, true], endKind: plaster, roofMat: roof });
      // Central Cross Gable overlooking plaza
      const cw = 7.2, cx0 = (L - cw) / 2, ch = (cw / 2) * TAN(pitch);
      poly(plaster, [[cx0, e, 0], [cx0 + cw, e, 0], [L / 2, e + ch, 0]], [0, 0, -1]);
      side([cx0, 0], [cx0 + cw, 0], [0, -1], (Lr) => {
        beam(0.15, e + 0.12, Lr - 0.15, e + 0.12, 0.24);
        beam(Lr / 2, e + 0.24, Lr / 2, e + ch - 0.35, 0.2);
      });
      kit.at({ x: L / 2 + cw / 2, z: 0, yaw: -Math.PI / 2 }, () => {
        gableRoof({ L: D * 0.45, D: cw, e, pitch, over: 0.38, gable: 0.28, ends: [false, false], endKind: plaster, roofMat: roof });
      });
      pm('gold').take(new THREE.CylinderGeometry(0.05, 0.08, 2.2, 8).translate(L / 2, e + ch + 0.85, -0.1));
      pm('gold').take(new THREE.SphereGeometry(0.18, 10, 8).translate(L / 2, e + ch + 1.95, -0.1));

      turret({ x: 0, z: 0, r: 1.55, low: arcadeH + 0.4, top: e + 1.8, h: 4.8 });
      turret({ x: L, z: 0, r: 1.55, low: arcadeH + 0.4, top: e + 1.8, h: 4.8 });
      for (const cx of [L * 0.22, L * 0.78]) {
        const top = ridge + 1.4;
        M.stone.box(cx - 0.55, cx + 0.55, e, top, D / 2 + 0.6, D / 2 + 1.4, 'xXzZ');
        M.dressing.box(cx - 0.68, cx + 0.68, top, top + 0.20, D / 2 + 0.47, D / 2 + 1.53);
      }

      const t = TAN(pitch), endArchW = arcadeD - wallD - 0.85, endSpring = arcadeH - 2.1, endMidV = (wallD + arcadeD) / 2;
      solid(-0.1, L + 0.1, -0.1, D + 0.1, (u, v, o) => {
        if (u < 0 || u > L || v < 0 || v > D) return;
        let top = e + (D / 2 - Math.abs(v - D / 2)) * t;
        if (v < D * 0.45 && Math.abs(u - L / 2) < cw / 2) top = Math.max(top, e + (cw / 2 - Math.abs(u - L / 2)) * t);
        if (v < arcadeD) {
          const i = Math.min(bays - 1, Math.max(0, Math.floor(u / bW)));
          const dz = u - (i + 0.5) * bW;
          if (v < wallD) {
            if (Math.abs(dz) < archW / 2) {
              o.push([SD, 0.04, 'paving']);
              o.push([archTop(archW, spring, 'round', dz), top, 'roof']);
            } else {
              o.push([SD, top, 'roof']);
            }
          } else if (u < wallD * 0.7 || u > L - wallD * 0.7) {
            const dv = v - endMidV;
            if (Math.abs(dv) < endArchW / 2) {
              o.push([SD, 0.04, 'paving']);
              o.push([archTop(endArchW, endSpring, 'round', dv), top, 'roof']);
            } else {
              o.push([SD, top, 'roof']);
            }
          } else {
            o.push([SD, 0.04, 'paving']);
            o.push([ceilY, top, 'roof']);
          }
          return;
        }
        o.push([SD, top, 'roof']);
      });
      return { eave: e, ridge };
    },

    // ---- Covered Wooden Market Stall (4 timber posts, plank counter, non-overlapping striped cloth awning, goods)
    marketStall({ w = 4.4, d = 2.6, h = 2.75, cloth = 'clothRed', goods = 0 } = {}) {
      const cH = 0.92, ph = 0.13;
      // Posts (at 4 corners) + colliders
      for (const px of [0.16, w - 0.16]) for (const pz of [0.16, d - 0.16]) {
        const yTop = pz < d / 2 ? h : h - 0.35;
        M.wood.box(px - ph / 2, px + ph / 2, DEEP, yTop, pz - ph / 2, pz + ph / 2, 'xXzZ');
        collider(px, pz, 0.22, 0, yTop);
      }
      // Side & back rails + plank counter
      M.wood.box(0.08, w - 0.08, cH - 0.08, cH, 0.06, d - 0.12, 'xXyYzZ');
      M.wood.box(0.16, w - 0.16, 0.02, cH - 0.08, 0.20, d - 0.20, 'xXzZ');

      // Sloped striped awning (non-overlapping alternating strips along x, y higher in front z=0..d)
      const yf = h + 0.10, yb = h - 0.38, nStripes = 8, sw = w / nStripes, th = 0.06;
      const nrm = [0, (d + 0.5) / Math.hypot(d + 0.5, yf - yb), -(yf - yb) / Math.hypot(d + 0.5, yf - yb)];
      for (let i = 0; i < nStripes; i++) {
        const xa = i * sw, xb = (i + 1) * sw;
        const cMk = pm(i % 2 === 0 ? cloth : 'clothCream');
        const A = [xa, yf, -0.30], B = [xb, yf, -0.30], C = [xb, yb, d + 0.22], Dp = [xa, yb, d + 0.22];
        cMk.tri(A, Dp, B, [xa, -0.3], [xa, d + 0.2], [xb, -0.3]);
        cMk.tri(Dp, C, B, [xa, d + 0.2], [xb, d + 0.2], [xb, -0.3]);
        // Front valance flap hanging neatly
        cMk.rect([xa, yf - 0.24, -0.30], [1, 0, 0], [0, 1, 0], sw, 0.24, xa, yf - 0.24);
        // Underside & back thickness in wood
        M.wood.tri([xa, yf - th, -0.30], [xb, yf - th, -0.30], [xb, yb - th, d + 0.22], [xa, 0], [xb, 0], [xb, d]);
        M.wood.tri([xa, yf - th, -0.30], [xb, yb - th, d + 0.22], [xa, yb - th, d + 0.22], [xa, 0], [xb, d], [xa, d]);
        void nrm;
      }
      // Simple wooden crates / cloth bolts on the counter
      M.timber.box(0.35, 1.05, cH, cH + 0.42, 0.40, 1.05, 'xXYzZ');
      M.timber.box(w - 1.15, w - 0.35, cH, cH + 0.36, 0.45, 1.15, 'xXYzZ');
      if (goods % 2 === 0) {
        const gMk = pm(cloth === 'clothRed' ? 'clothBlue' : 'clothRed');
        gMk.box(1.5, 2.5, cH, cH + 0.28, 0.45, 0.95, 'xXYzZ');
      } else {
        pm('gold').take(new THREE.CylinderGeometry(0.24, 0.24, 0.44, 10).translate(w * 0.48, cH + 0.22, 0.72));
      }

      solid(-0.05, w + 0.05, -0.3, d + 0.22, (u, v, o) => {
        if (u < 0 || u > w) return;
        const t = Math.max(0, Math.min(1, (v + 0.30) / (d + 0.52)));
        const roofY = yf + (yb - yf) * t;
        if (v >= 0.06 && v <= d - 0.12) { o.push([SD, cH, 'wood']); o.push([roofY - th, roofY, 'wood']); }
        else o.push([roofY - th, roofY, 'wood']);
      });
    },

    // ---- Plaza Merchant Townhouse (ground stone shopfront arch + timber upper storeys + optional awning)
    shopHouse({ L = 8.5, D = 11.5, ground = 3.5, storeys = [3.0, 2.8], pitch = 54, gableFront = true,
      plaster = 'plaster', roof = 'tileRed', shutters = null, door = 1.6, ends = [true, true], chimney = null, awning = true } = {}) {
      const e = ground + storeys.reduce((a, b) => a + b, 0);
      const levels = [];
      { let y = ground; for (const h of storeys) { levels.push([y, h]); y += h; } }
      const dAt = door !== null ? Math.max(1.2, Math.min(2.2, door)) : 1.5;

      // Front at z = 0: stone shop arch + pedestrian door
      side([0, 0], [L, 0], [0, -1], (len) => {
        const archW = Math.max(2.2, Math.min(3.4, len - dAt - 1.5));
        const az = Math.min(len - 1.2 - archW / 2, Math.max(dAt + 1.0 + archW / 2, len * 0.62));
        const sp = Math.min(1.35, ground - archW / 2 - 0.35);
        const holes = [
          { z: dAt, w: 1.05, y0: 0, spring: 2.25, kind: 'flat', depth: 0.32, glass: false, sill: false },
          { z: az, w: archW, y0: 0, spring: sp, kind: 'round', depth: 0.34, glass: false, sill: false },
        ];
        face({ L: len, y0: DEEP, y1: ground, out: 'stone', holes, reveal: 'dressing' });
        for (const h of holes) surround(h, 0.18, 0.05);
        poly('wood', [[0.30, 0, dAt - 0.525], [0.30, 0, dAt + 0.525], [0.30, 2.25, dAt + 0.525], [0.30, 2.25, dAt - 0.525]], [-1, 0, 0]);
        poly('wood', [[0.30, 0, az - archW / 2], [0.30, 0, az + archW / 2], [0.30, 0.92, az + archW / 2], [0.30, 0.92, az - archW / 2]], [-1, 0, 0]);
        poly('glass', [[0.32, 0.92, az - archW / 2], [0.32, 0.92, az + archW / 2], [0.32, sp + archW / 2, az + archW / 2], [0.32, sp + archW / 2, az - archW / 2]], [-1, 0, 0]);
        M.dressing.box(-0.1, 0.0, ground - 0.25, ground - 0.01, 0.01, len - 0.01, 'xyY');
        if (awning) {
          poly('wood', [[-0.95, ground - 0.95, 0.4], [0, ground - 0.55, 0.4], [0, ground - 0.55, len - 0.4], [-0.95, ground - 0.95, len - 0.4]], [-0.4, 0.9, 0]);
          poly('wood', [[-0.95, ground - 1.03, 0.4], [0, ground - 0.63, 0.4], [0, ground - 0.63, len - 0.4], [-0.95, ground - 1.03, len - 0.4]], [0.4, -0.9, 0]);
        }
        for (const [y0, h] of levels) timberStorey({ L: len, y0, h, plaster, shutters });
      });

      // Back wall
      side([0, D], [L, D], [0, 1], (len) => {
        face({ L: len, y0: DEEP, y1: ground, out: 'stone' });
        M.dressing.box(-0.08, 0.0, ground - 0.22, ground - 0.01, 0.01, len - 0.01, 'xyY');
        for (const [y0, h] of levels) timberStorey({ L: len, y0, h, plaster, shutters });
      });

      // Ends (only if exposed)
      [[[0, 0], [0, D], [-1, 0], ends[0]], [[L, 0], [L, D], [1, 0], ends[1]]].forEach(([A, B, n, shows]) => {
        if (!shows) return;
        side(A, B, n, (len) => {
          face({ L: len, y0: DEEP, y1: ground, out: 'stone' });
          M.dressing.box(-0.08, 0.0, ground - 0.22, ground - 0.01, 0.01, len - 0.01, 'xyY');
          for (const [y0, h] of levels) timberStorey({ L: len, y0, h, plaster, shutters, windows: len > 7 });
        });
      });

      const t = TAN(pitch);
      let ridge;
      if (gableFront) kit.at({ x: L, yaw: -Math.PI / 2 }, () => { ridge = gableRoof({ L: D, D: L, e, pitch, over: 0.35, gable: 0.32, ends: [true, true], endKind: plaster, roofMat: roof }).ridge; });
      else ridge = gableRoof({ L, D, e, pitch, over: 0.45, gable: 0.3, ends: [true, true], endKind: plaster, roofMat: roof }).ridge;

      if (chimney !== null) {
        const [cx, cz] = gableFront ? [L / 2 + 0.9, chimney] : [chimney, D / 2 + 0.9], top = ridge + 1.2;
        M.stone.box(cx - 0.45, cx + 0.45, e, top, cz - 0.35, cz + 0.35, 'xXzZ');
        M.dressing.box(cx - 0.56, cx + 0.56, top, top + 0.18, cz - 0.46, cz + 0.46);
      }
      solid(0, L, 0, D, (u, v, o) => {
        let top = gableFront ? e + (L / 2 - Math.abs(u - L / 2)) * t : e + (D / 2 - Math.abs(v - D / 2)) * t;
        if (chimney !== null) { const [cx, cz] = gableFront ? [L / 2 + 0.9, chimney] : [chimney, D / 2 + 0.9]; if (Math.abs(u - cx) < 0.45 && Math.abs(v - cz) < 0.35) top = ridge + 1.38; }
        o.push([SD, top, 'roof']);
      });
      return { eave: e, ridge };
    },

    // ---- Carved Plaza Street Lamp (stone plinth, wrought-iron post & lantern)
    streetLamp({ h = 4.2 } = {}) {
      M.dressing.box(-0.24, 0.24, DEEP, 0.65, -0.24, 0.24, 'xXYzZ');
      M.iron.take(new THREE.CylinderGeometry(0.06, 0.10, h - 0.65, 8).translate(0, 0.65 + (h - 0.65) / 2, 0));
      M.iron.box(-0.24, 0.24, h, h + 0.08, -0.24, 0.24);
      pm('gold').take(new THREE.CylinderGeometry(0.18, 0.13, 0.42, 4).rotateY(Math.PI / 4).translate(0, h + 0.29, 0));
      M.iron.take(new THREE.ConeGeometry(0.28, 0.28, 4).rotateY(Math.PI / 4).translate(0, h + 0.64, 0));
      collider(0, 0, 0.28, 0, h);
    },

    // ---- Carved Dressed Stone Bench (sittable/walkable at y = 0.52 m)
    stoneBench({ L = 2.6 } = {}) {
      M.dressing.box(-L / 2 - 0.04, L / 2 + 0.04, 0.40, 0.52, -0.28, 0.28);
      M.dressing.box(-L / 2 + 0.16, -L / 2 + 0.46, DEEP, 0.40, -0.22, 0.22, 'xXzZ');
      M.dressing.box(L / 2 - 0.46, L / 2 - 0.16, DEEP, 0.40, -0.22, 0.22, 'xXzZ');
      solid(-L / 2 - 0.06, L / 2 + 0.06, -0.30, 0.30, (u, v, o) => { o.push([SD, 0.52, 'stone']); });
    },

    // ---- Heraldic Plaza Banner Standard
    bannerPost({ h = 6.2, cloth = 'clothBlue' } = {}) {
      M.dressing.box(-0.28, 0.28, DEEP, 0.70, -0.28, 0.28, 'xXYzZ');
      M.timber.take(new THREE.CylinderGeometry(0.07, 0.11, h - 0.60, 8).translate(0, 0.70 + (h - 0.60) / 2, 0));
      M.timber.box(-0.04, 0.04, h - 0.14, h - 0.04, -0.02, 1.35);
      pm('gold').take(new THREE.SphereGeometry(0.16, 8, 6).translate(0, h + 0.20, 0));
      pm(cloth).box(-0.03, 0.03, h - 2.35, h - 0.14, 0.16, 1.24);
      collider(0, 0, 0.30, 0, h);
    },

    // ---- Build GPU-ready Group of plaza-only materials (pavingDark, gold, clockDial, fountainWater, cloth*)
    object() {
      const group = new THREE.Group();
      group.name = 'town-plaza-extra';
      const mats = {
        pavingDark: darkPavingMaterial(),
        gold: new THREE.MeshLambertMaterial({ color: 0xdca83b }),
        clockDial: new THREE.MeshLambertMaterial({ color: 0x1c2b3c }),
        fountainWater: new THREE.MeshLambertMaterial({ color: 0x3fb4c6 }),
        clothRed: new THREE.MeshLambertMaterial({ color: 0xa9382e }),
        clothBlue: new THREE.MeshLambertMaterial({ color: 0x2c5c8c }),
        clothGreen: new THREE.MeshLambertMaterial({ color: 0x356b46 }),
        clothCream: new THREE.MeshLambertMaterial({ color: 0xebe2cc }),
      };
      for (const [name, mk] of Object.entries(PM)) {
        if (!mk.p.length) continue;
        const mat = mats[name];
        mat.name = name;
        const mesh = new THREE.Mesh(mk.geometry(), mat);
        mesh.name = name;
        mesh.castShadow = name !== 'fountainWater';
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      return group;
    },
  };
  return plaza;
}
