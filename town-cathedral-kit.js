// town-cathedral-kit.js
// The Grand Twin-Spire Cathedral modular kit (town-cathedral.html): Gothic cream ashlar masonry, blue-slate spires
// & vaults, gold trim, glowing radial Rose Window & stained glass, warm LAMPS-lit nave & High Altar, walkable Organ
// Loft (+6.20 m) with Golden Pipe Organ via interior 28-step staircase, and Twin 61.8 m Bell Towers climbable on
// flush outer walls to the +34.0 m Open Belfries & Elevated Skybridge.
//
// Built on town-wall-kit.js?v=6 (materials, frames, solids, colliders, warm interior LAMPS lighting + hall* materials)
// and castle-kit.js?v=3 (arch outlines, openings, surrounds, poly, side). Cathedral-only materials (pavingDark, gold,
// organBrass, carpetRed, roseGlass) stay self-contained via kit.M.stone.constructor synced to M.stone.f.
//
//   const kit = createWallKit(), castle = createCastleKit(kit), cath = createCathedralKit(kit, castle);
//   cath.paving({ x0, x1, z0, z1, y, xCuts, zCuts, isDark, skip })
//   const meta = cath.cathedral()
//   cath.terraceParapet({ L, h })
//   cath.cathedralLamp({ h })
//   cath.stoneBench({ L })
//   cath.cathedralBanner({ h })

import * as THREE from 'three';

const TAN = (deg) => Math.tan(deg * Math.PI / 180);
const V2 = ([a, b]) => new THREE.Vector2(a, b);
const ROT_OUT = new THREE.Matrix4().makeRotationY(-Math.PI / 2);

const CATH_MASONRY = /* glsl */`
uniform vec3 uCourse;
uniform float uJoint;
float cmHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float cmNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cmHash(i), cmHash(i + vec2(1.0, 0.0)), f.x), mix(cmHash(i + vec2(0.0, 1.0)), cmHash(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 cmMasonry(vec2 m, vec3 base) {
  float H = uCourse.x, row = floor(m.y / H);
  float L = uCourse.y * (0.6 + 0.8 * cmHash(vec2(row, 1.7)));
  float u = m.x + cmHash(vec2(row, 9.1)) * L;
  float col = floor(u / L);
  vec2 f = vec2(fract(u / L) * L, fract(m.y / H) * H);
  float e = min(min(f.x, L - f.x), min(f.y, H - f.y));
  float px = max(length(fwidth(m)), 1e-4);
  float joint = (1.0 - smoothstep(uJoint * 0.35, uJoint, e)) * (1.0 - smoothstep(uJoint * 0.5, uJoint * 2.2, px));
  float t = cmHash(vec2(col, row) + 0.37);
  vec3 c = base * (1.0 + uCourse.z * (t - 0.5) * 2.0);
  c *= 0.93 + 0.14 * cmNoise(m * 0.3);
  return mix(c, base * 0.72, joint * 0.58);
}
`;

function darkPavingMat() {
  const mat = new THREE.MeshLambertMaterial({ color: 0x7f8691 });
  mat.name = 'pavingDark';
  mat.defines = { USE_UV: '' };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCourse = { value: new THREE.Vector3(0.58, 0.76, 0.08) };
    shader.uniforms.uJoint = { value: 0.018 };
    shader.fragmentShader = CATH_MASONRY + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = cmMasonry(vUv, diffuseColor.rgb);');
  };
  mat.customProgramCacheKey = () => 'town-cathedral-paving-dark';
  return mat;
}

// Radial Gothic Rose Window shader (12 luminous ruby/sapphire/gold stained-glass petals separated by dark lead cames)
const ROSE_GLASS_FS = /* glsl */`
float rgHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 roseGlassColor(vec2 uv) {
  vec2 p = uv * 2.0 - 1.0;
  float r = length(p);
  float a = atan(p.y, p.x);
  float sec = a * 6.0 / 3.14159265;
  float sf = abs(fract(sec + 0.5) - 0.5);
  float ray = sin(a * 12.0) * 0.5 + 0.5;
  float petal = r * 5.0;
  float ring = fract(petal);
  float px = max(length(fwidth(uv)) * 2.0, 1e-3);
  float ringLead = 1.0 - smoothstep(0.03, 0.03 + px * 3.0, min(ring, 1.0 - ring));
  float spokeLead = 1.0 - smoothstep(0.04, 0.04 + px * 2.0, sf * max(r, 0.15));
  float lead = max(ringLead, spokeLead);
  float cellId = floor(petal) + floor(sec + 6.0) * 7.0;
  float h = rgHash(vec2(floor(sec + 6.0), floor(petal)));
  vec3 sapphire = vec3(0.14, 0.34, 0.84);
  vec3 ruby = vec3(0.76, 0.15, 0.22);
  vec3 gold = vec3(0.95, 0.72, 0.24);
  vec3 col = r < 0.22 ? mix(vec3(1.0, 0.88, 0.45), gold, r / 0.22)
    : r < 0.52 ? (mod(floor(sec + 6.0), 2.0) < 0.5 ? ruby : sapphire)
    : r < 0.82 ? mix(sapphire, gold, step(0.62, h))
    : mix(ruby, gold, ray * 0.55);
  col *= 0.90 + 0.18 * rgHash(vec2(cellId, 2.3));
  return mix(col, vec3(0.05, 0.045, 0.04), lead * 0.92);
}
`;
function roseGlassMat() {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  mat.name = 'roseGlass';
  mat.defines = { USE_UV: '' };
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = ROSE_GLASS_FS + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = roseGlassColor(vUv);');
  };
  mat.customProgramCacheKey = () => 'town-cathedral-rose-glass';
  return mat;
}

export function createCathedralKit(kit, castle) {
  const M = kit.M, { solid, collider } = kit, SD = kit.SOLID_DEEP, DEEP = kit.DEEP;
  const { face, surround, poly, side, archTop } = castle;
  const Maker = M.stone.constructor;
  const CM = {
    pavingDark: new Maker(),
    gold: new Maker(),
    organBrass: new Maker(),
    carpetRed: new Maker(),
    roseGlass: new Maker(),
  };
  const cm = (name) => { const mk = CM[name]; mk.f = M.stone.f; return mk; };
  const targetMk = (mk) => (CM[mk] ? cm(mk) : M[mk]);
  const box = (mk, x0, x1, y0, y1, z0, z1, faces = 'xXyYzZ') => targetMk(mk).box(x0, x1, y0, y1, z0, z1, faces);

  return {
    CM,

    object() {
      const group = new THREE.Group();
      group.name = 'town-cathedral-extras';
      const mats = {
        pavingDark: darkPavingMat(),
        gold: new THREE.MeshLambertMaterial({ color: 0xe8bc4e }),
        organBrass: new THREE.MeshLambertMaterial({ color: 0xdcb458 }),
        carpetRed: new THREE.MeshLambertMaterial({ color: 0x9c282e }),
        roseGlass: roseGlassMat(),
      };
      for (const [name, mk] of Object.entries(CM)) {
        if (!mk.p.length) continue;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(mk.p, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(mk.n, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(mk.u, 2));
        const mesh = new THREE.Mesh(g, mats[name]);
        mesh.name = `cathedral-${name}`;
        mesh.castShadow = name !== 'roseGlass';
        mesh.receiveShadow = name !== 'roseGlass';
        group.add(mesh);
      }
      return group;
    },

    // Grid-split plaza paving (zero overlap around buildings & steps)
    paving({ x0, x1, z0, z1, y = 0.03, xCuts = [], zCuts = [], isDark = null, skip = null }) {
      const xs = [x0, ...xCuts.filter((x) => x > x0 + 0.05 && x < x1 - 0.05), x1].sort((a, b) => a - b);
      const zs = [z0, ...zCuts.filter((z) => z > z0 + 0.05 && z < z1 - 0.05), z1].sort((a, b) => a - b);
      const pav = M.paving, dark = cm('pavingDark');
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

    // ---- Grand Cruciform Twin-Spire Gothic Cathedral (total spire cross height 61.8 m, facing South +z)
    cathedral() {
      const baseY = 0.54;                                                 // sanctuary + main nave interior floor height
      const loftY = 6.20, loftBot = 5.72;                                 // walkable Organ Loft + West Tower landing
      const belfryY = 34.03;                                              // walkable Belfry decks + Skybridge height
      const wallT = 1.40;                                                 // outer tower wall thickness
      const towerS = 9.0, twX0 = -15.5, twX1 = -6.5, teX0 = 6.5, teX1 = 15.5, tz0 = 5.0, tz1 = 14.0;
      const eave = 21.5, naveW = 15.4, hw = naveW / 2, iw = 6.5, pit = 57, pitchT = TAN(pit);
      const ridge = eave + hw * pitchT;                                   // 21.5 + 7.7 * 1.54 = 33.36 m
      const navZ0 = -15.0, navZ1 = 5.0, bays = 4, bay = 5.0;              // Nave 20 m (4 x 5 m bays)
      const tranZ0 = -25.0, tranZ1 = -15.0, tranX = 21.5, tranWinY = 17.5;
      const ridgeT = eave + 5.0 * pitchT;                                 // Transept ridge = 29.20 m
      const apseZ = -25.0, apseSides = 5, apseStep = Math.PI / apseSides;
      const stairX0 = -11.4, stairX1 = -9.4, stairZ0 = -3.8, stairZ1 = 5.0; // 28-step staircase rising South -> +6.20 m
      const lamps = [];

      // 1. Three Ceremonial Forecourt Stone Steps & South Parvis Landing (y = 0.03 -> 0.54)
      box('paving', -16.5, 16.5, DEEP, 0.20, 17.2, 17.8, 'xXYZ');
      box('paving', -16.5, 16.5, DEEP, 0.37, 16.6, 17.2, 'xXYZ');
      box('paving', -16.5, 16.5, DEEP, baseY, 16.0, 16.6, 'xXYZ');
      box('paving', -16.5, 16.5, DEEP, baseY, 14.0, 16.0, 'xXYZ');
      // Subtle flanking stair cheek blocks at x = ±16.5..±17.1
      for (const sx of [-1, 1]) {
        const cx0 = sx < 0 ? -17.1 : 16.5, cx1 = sx < 0 ? -16.5 : 17.1;
        box('dressing', cx0, cx1, DEEP, 0.72, 14.0, 17.85, 'xXYzZ');
      }

      // 2. Twin 61.8 m Monumental Gothic Bell Towers (West: x -15.5..-6.5, East: x +6.5..+15.5, z +5.0..+14.0)
      const southPortal = { w: 2.6, y0: 0, spring: 3.4, kind: 'pointed', glass: false, sill: false };
      const northAisleArch = { w: 4.6, y0: 0, spring: 6.4, kind: 'pointed', glass: false, sill: false };
      const innerArch = { w: 3.4, y0: 0, spring: 7.4, kind: 'pointed', glass: false, sill: false };

      for (const isWest of [true, false]) {
        const sx = isWest ? -1 : 1;
        const xA = isWest ? twX0 : teX0, xB = isWest ? twX1 : teX1, tcX = (xA + xB) * 0.5, tcZ = (tz0 + tz1) * 0.5;
        const outerX = isWest ? xA : xB, innerX = isWest ? xB : xA;
        const winPair = (L) => [
          { z: L / 2, w: 1.5, y0: 13.5, spring: 18.2, kind: 'pointed', depth: 0.55, mullion: true },
          { z: L / 2, w: 1.5, y0: 23.0, spring: 28.6, kind: 'pointed', depth: 0.55, mullion: true },
        ];
        // Outer flush climbable shaft (South z=14, Outer X x=±15.5, North z=5 from 13.5..34.0)
        side([xA, tz1], [xB, tz1], [0, 1], (L) => {
          const hs = [{ ...southPortal, z: L / 2, depth: wallT }, ...winPair(L)];
          face({ L, y0: DEEP, y1: 34.0, out: 'ashlar', holes: hs, reveal: 'ashlar' });
          for (const h of hs) surround(h, h === hs[0] ? 0.34 : 0.20, 0.05);
        });
        side([outerX, tz0], [outerX, tz1], [sx, 0], (L) => {
          const hs = [{ z: L / 2, w: 1.4, y0: 3.0, spring: 7.4, kind: 'pointed', depth: 0.55, mullion: true }, ...winPair(L)];
          face({ L, y0: DEEP, y1: 34.0, out: 'ashlar', holes: hs, reveal: 'ashlar' });
          for (const h of hs) surround(h, 0.20, 0.05);
        });
        // North tower face (z = 5.0): opens cleanly into Side Aisle (0.54..10.5) above aisle roof cleanly to 34.0
        side([xA, tz0], [xB, tz0], [0, -1], (L) => {
          const hs = [{ ...northAisleArch, z: L / 2, depth: wallT }, ...winPair(L)];
          face({ L, y0: DEEP, y1: 34.0, out: 'ashlar', holes: hs, reveal: 'ashlar' });
          surround(hs[1], 0.20, 0.05); surround(hs[2], 0.20, 0.05);
        });
        // Inner tower shaft above Central Westwork / Organ Loft roof (y = 22.0..34.0 facing inward toward Skybridge)
        side([innerX, tz0], [innerX, tz1], [-sx, 0], (L) => {
          const hs = [{ z: L / 2, w: 1.5, y0: 23.8, spring: 28.6, kind: 'pointed', depth: 0.55, mullion: true }];
          face({ L, y0: 21.8, y1: 34.0, out: 'ashlar', holes: hs, reveal: 'ashlar' });
          surround(hs[0], 0.20, 0.05);
        });
        // Lower inner face separating Tower Hall from Central Narthex/Organ Loft (y = DEEP..21.8 with tall pointed archway)
        side([innerX, tz0], [innerX, tz1], [-sx, 0], (L) => {
          const hs = [{ ...innerArch, z: L / 2, depth: wallT }];
          face({ L, y0: DEEP, y1: 21.8, out: 'hallStone', holes: hs, reveal: 'hallStone' });
        });
        // Tower lower hall interior lined faces (South, Outer X, North, Inner X) + Timber Ceiling + Paving Floor (0.54)
        const txIn0 = xA + wallT, txIn1 = xB - wallT, tzIn0 = tz0 + wallT, tzIn1 = tz1 - wallT;
        side([txIn0, tzIn1], [txIn1, tzIn1], [0, -1], (L) => face({ L, y0: 0, y1: 11.2, out: 'hallStone', holes: [{ ...southPortal, z: L / 2, depth: 0.005, glass: false }] }));
        side([isWest ? txIn0 : txIn1, tzIn0], [isWest ? txIn0 : txIn1, tzIn1], [-sx, 0], (L) => face({ L, y0: 0, y1: 11.2, out: 'hallStone' }));
        side([isWest ? txIn1 : txIn0, tzIn0], [isWest ? txIn1 : txIn0, tzIn1], [sx, 0], (L) => face({ L, y0: 0, y1: 11.2, out: 'hallStone', holes: [{ ...innerArch, z: L / 2, depth: 0.005, glass: false }] }));
        side([txIn0, tzIn0], [txIn1, tzIn0], [0, 1], (L) => face({ L, y0: 0, y1: 11.2, out: 'hallStone', holes: [{ ...northAisleArch, z: L / 2, depth: 0.005, glass: false }] }));
        poly('hallTimber', [[txIn0, 11.2, tzIn0], [txIn1, 11.2, tzIn0], [txIn1, 11.2, tzIn1], [txIn0, 11.2, tzIn1]], [0, -1, 0]);
        box('hallPaving', txIn0, txIn1, DEEP, baseY, tzIn0, tzIn1, 'Y');
        box('hallPaving', tcX - northAisleArch.w / 2 - 0.05, tcX + northAisleArch.w / 2 + 0.05, DEEP, baseY, tz0 + 0.01, tzIn0, 'Y');
        box('hallPaving', tcX - southPortal.w / 2 - 0.05, tcX + southPortal.w / 2 + 0.05, DEEP, baseY, tzIn1, tz1 - 0.01, 'Y');
        box('hallPaving', isWest ? txIn1 : innerX + 0.01, isWest ? innerX - 0.01 : txIn0, DEEP, baseY, tcZ - innerArch.w / 2 - 0.05, tcZ + innerArch.w / 2 + 0.05, 'Y');
        // Swung-open oak tower doors
        for (const sd of [-1, 1]) {
          const dx = tcX + sd * (southPortal.w / 2 - 0.14);
          box('doorWood', dx - 0.07, dx + 0.07, baseY, 3.6, tz1 - 1.25, tz1 - 0.15, 'xXyYzZ');
        }
        // Subtle climbable string courses around tower shaft (protrude 0.08 m so outer faces remain easily climbable)
        for (const cy of [10.5, 22.0]) {
          box('dressing', xA - 0.08, xB + 0.08, cy - 0.16, cy + 0.16, tz0 - 0.08, tz1 + 0.08, 'xXyYzZ');
        }
        box('dressing', xA - 0.18, xB + 0.18, 33.48, 33.96, tz0 - 0.18, tz1 + 0.18, 'xXyYzZ');

        // --- Open 4-Arch Belfry Lantern (y = 34.03..42.5) ---
        box('paving', xA + 1.2, xB - 1.2, 33.48, belfryY, tz0 + 1.2, tz1 - 1.2, 'Y');
        // Perimeter stone parapet (1.20 m thick = 3 cells): full on South/Outer/North; inner face split cleanly outside Skybridge z=7.3..11.7
        const parInX0 = xA + 1.2, parInX1 = xB - 1.2, parInZ0 = tz0 + 1.2, parInZ1 = tz1 - 1.2;
        const pTop = 35.03, copTop = 35.21;
        box('ashlar', xA, xB, 34.0, pTop, tz1 - 1.2, tz1, 'xXZz');
        box('dressing', xA - 0.05, xB + 0.05, pTop, copTop, tz1 - 1.25, tz1 + 0.05, 'xXyYzZ');
        box('ashlar', xA, xB, 34.0, pTop, tz0, tz0 + 1.2, 'xXZz');
        box('dressing', xA - 0.05, xB + 0.05, pTop, copTop, tz0 - 0.05, tz0 + 1.25, 'xXyYzZ');
        box('ashlar', isWest ? xA : parInX1, isWest ? parInX0 : xB, 34.0, pTop, tz0 + 1.2, tz1 - 1.2, 'xX');
        box('dressing', (isWest ? xA : parInX1) - 0.05, (isWest ? parInX0 : xB) + 0.05, pTop, copTop, tz0 + 1.25, tz1 - 1.25, 'xXyYzZ');
        // Corner corner piers (1.8 x 1.8 m, y = 34.0..42.5) + Belfry pointed spandrel ring (y = 40.2..42.5)
        for (const [px0, px1] of [[xA, xA + 1.8], [xB - 1.8, xB]]) {
          for (const [pz0, pz1] of [[tz0, tz0 + 1.8], [tz1 - 1.8, tz1]]) {
            box('ashlar', px0, px1, 34.0, 42.5, pz0, pz1, 'xXzZ');
          }
        }
        const belfryHole = { z: towerS / 2, w: 5.4, y0: 34.0, spring: 36.8, kind: 'pointed', depth: 1.2, glass: false, sill: false };
        for (const [A, B, n] of [
          [[xA, tz1], [xB, tz1], [0, 1]],
          [[xA, tz0], [xB, tz0], [0, -1]],
          [[xA, tz0], [xA, tz1], [-1, 0]],
          [[xB, tz0], [xB, tz1], [1, 0]],
        ]) {
          side(A, B, n, () => {
            face({ L: towerS, y0: 40.0, y1: 42.5, out: 'ashlar', holes: [belfryHole], reveal: 'ashlar' });
          });
        }
        // Timber bell yoke beam overhead inside Belfry (world.js animates organBrass bell around bellCenters)
        box('hallTimber', xA + 1.6, xB - 1.6, 40.5, 41.0, tcZ - 0.25, tcZ + 0.25, 'xXyYzZ');

        // --- Belfry Cornice, Walkable Spire Deck (+42.5 m), 4 Pinnacles, 59 m Octagonal Slate Spire + 61.8 m Gold Cross ---
        box('dressing', xA - 0.16, xB + 0.16, 42.22, 42.52, tz0 - 0.16, tz1 + 0.16, 'xXyYzZ');
        box('paving', xA + 1.0, xB - 1.0, 42.3, 42.56, tz0 + 1.0, tz1 - 1.0, 'Y');
        box('ashlar', xA, xB, 42.52, 43.48, tz1 - 0.9, tz1, 'xXZz');
        box('dressing', xA - 0.05, xB + 0.05, 43.48, 43.68, tz1 - 0.95, tz1 + 0.05, 'xXyYzZ');
        box('ashlar', xA, xB, 42.52, 43.48, tz0, tz0 + 0.9, 'xXZz');
        box('dressing', xA - 0.05, xB + 0.05, 43.48, 43.68, tz0 - 0.05, tz0 + 0.95, 'xXyYzZ');
        box('ashlar', xA, xA + 0.9, 42.52, 43.48, tz0 + 0.9, tz1 - 0.9, 'xX');
        box('dressing', xA - 0.05, xA + 0.95, 43.48, 43.68, tz0 + 0.95, tz1 - 0.95, 'xXyYzZ');
        box('ashlar', xB - 0.9, xB, 42.52, 43.48, tz0 + 0.9, tz1 - 0.9, 'xX');
        box('dressing', xB - 0.95, xB + 0.05, 43.48, 43.68, tz0 + 0.95, tz1 - 0.95, 'xXyYzZ');
        // 4 Corner Pinnacles at spire walk (y = 42.52..47.4)
        for (const px of [xA + 0.55, xB - 0.55]) for (const pz of [tz0 + 0.55, tz1 - 0.55]) {
          box('dressing', px - 0.35, px + 0.35, 43.68, 45.4, pz - 0.35, pz + 0.35, 'xXyZz');
          targetMk('slate').take(new THREE.ConeGeometry(0.48, 2.0, 4).rotateY(Math.PI / 4).translate(px, 46.4, pz));
          cm('gold').take(new THREE.SphereGeometry(0.14, 8, 6).translate(px, 47.48, pz));
        }
        // Octagonal Slate Spire (42.5..59.0 m) + Golden Finial Cross (59.0..61.8 m)
        const Rs = 3.25, apex = 59.0;
        for (let k = 0; k < 8; k++) {
          const ta = (k + 0.5) * Math.PI / 4, tb = (k + 1.5) * Math.PI / 4, am = (k + 1) * Math.PI / 4;
          const A = [tcX + Math.cos(ta) * Rs, 42.5, tcZ + Math.sin(ta) * Rs];
          const B = [tcX + Math.cos(tb) * Rs, 42.5, tcZ + Math.sin(tb) * Rs];
          poly('slate', [A, B, [tcX, apex, tcZ]], [Math.cos(am) * 16.5, Rs, Math.sin(am) * 16.5]);
        }
        box('gold', tcX - 0.10, tcX + 0.10, apex - 0.2, apex + 2.8, tcZ - 0.10, tcZ + 0.10, 'xXyYzZ');
        box('gold', tcX - 0.72, tcX + 0.72, apex + 1.65, apex + 1.88, tcZ - 0.10, tcZ + 0.10, 'xXyYzZ');
        cm('gold').take(new THREE.SphereGeometry(0.24, 10, 8).translate(tcX, apex - 0.1, tcZ));
      }

      // 3. Elevated Walkable Stone Skybridge between Twin Belfries (x = -6.5..+6.5, z = +7.3..+11.7, y = 34.03 m)
      box('paving', -6.5, 6.5, 33.25, belfryY, 8.3, 10.7, 'Y');
      box('dressing', -6.5, 6.5, 33.10, 33.40, 7.3, 11.7, 'yYzZ');
      // Under-bridge arch spanning x = -6.5..+6.5 cleanly under 33.10 cornice
      side([-6.5, 11.7], [6.5, 11.7], [0, 1], () => {
        const arc = { z: 6.5, w: 6.8, y0: 29.0, spring: 29.1, kind: 'round', depth: 4.4, glass: false, sill: false };
        face({ L: 13.0, y0: 29.0, y1: 33.10, out: 'ashlar', holes: [arc], reveal: 'ashlar' });
      });
      // Walkable Skybridge South & North Parapets (z = 10.7..11.7 and 7.3..8.3, y = 33.4..35.20 -> open at ends to Belfries!)
      for (const [pz0, pz1] of [[7.3, 8.3], [10.7, 11.7]]) {
        box('ashlar', -6.5, 6.5, 33.40, 35.02, pz0, pz1, 'xXzZ');
        box('dressing', -6.5, 6.5, 35.02, 35.20, pz0 - 0.05, pz1 + 0.05, 'xXyYzZ');
      }
      box('gold', -6.48, 6.48, 34.55, 34.68, 11.70, 11.76, 'ZxyY');

      // 4. Central Westwork Façade, Great Gothic Portal & Luminous Radial Rose Window (x = -6.5..+6.5, z = +5.0..+14.0)
      const mainPortal = { w: 4.6, y0: 0, spring: 4.8, kind: 'pointed', glass: false, sill: false };
      side([-6.5, 14.0], [6.5, 14.0], [0, 1], () => {
        const p = { ...mainPortal, z: 6.5, depth: 1.4 };
        face({ L: 13.0, y0: DEEP, y1: 12.80, out: 'ashlar', holes: [p], reveal: 'ashlar' });
        surround(p, 0.42, 0.08);
      });
      side([-6.5, 12.6], [6.5, 12.6], [0, -1], () => {
        face({ L: 13.0, y0: 0, y1: 12.80, out: 'hallStone', holes: [{ ...mainPortal, z: 6.5, depth: 0.005, glass: false }] });
      });
      // Main Portal floor threshold + swung-open Oak/Gold Grand Portal Doors
      box('hallPaving', -mainPortal.w / 2 - 0.05, mainPortal.w / 2 + 0.05, DEEP, baseY, 12.58, 13.99, 'Y');
      for (const sd of [-1, 1]) {
        const dx = sd * (mainPortal.w / 2 - 0.16);
        box('doorWood', dx - 0.09, dx + 0.09, baseY, 5.2, 12.65, 13.92, 'xXyYzZ');
      }
      // Rose Window Band (y = 13.10..22.0, center (0, 17.55), radius R = 4.0)
      {
        const rwShape = new THREE.Shape([[-6.5, 13.10], [6.5, 13.10], [6.5, 22.0], [-6.5, 22.0]].map(V2));
        const rwHole = new THREE.Path();
        rwHole.absarc(0, 17.55, 4.0, 0, Math.PI * 2, true);
        rwShape.holes.push(rwHole);
        const rwGeo = new THREE.ShapeGeometry(rwShape, 24);
        M.ashlar.take(rwGeo, new THREE.Matrix4().makeTranslation(0, 0, 14.0));
        M.hallStone.take(rwGeo, new THREE.Matrix4().makeTranslation(0, 0, 12.6), true);
        // Circular stone reveal (z = 12.6..14.0 facing inward toward axis (0, 17.55))
        for (let k = 0; k < 24; k++) {
          const a0 = (k / 24) * Math.PI * 2, a1 = ((k + 1) / 24) * Math.PI * 2;
          const R = 4.0;
          const P0 = [Math.cos(a0) * R, 17.55 + Math.sin(a0) * R, 12.6];
          const P1 = [Math.cos(a1) * R, 17.55 + Math.sin(a1) * R, 12.6];
          const Q0 = [Math.cos(a0) * R, 17.55 + Math.sin(a0) * R, 14.0];
          const Q1 = [Math.cos(a1) * R, 17.55 + Math.sin(a1) * R, 14.0];
          M.ashlar.tri(P0, Q0, Q1, [k * 0.5, 0], [k * 0.5, 1.4], [(k + 1) * 0.5, 1.4]);
          M.ashlar.tri(P0, Q1, P1, [k * 0.5, 0], [(k + 1) * 0.5, 1.4], [(k + 1) * 0.5, 0]);
        }
        // Double luminous Rose Glass disks (outside facing +z at z=13.34, inside facing -z at z=13.26)
        const disk = new THREE.CircleGeometry(3.99, 24);
        cm('roseGlass').take(disk, new THREE.Matrix4().makeTranslation(0, 17.55, 13.34));
        cm('roseGlass').take(disk, new THREE.Matrix4().makeTranslation(0, 17.55, 13.26), true);
        // Outer Gold & Inner Stone Surround Torus + 12 crisp radial tracery spokes + central wheel hub
        cm('gold').take(new THREE.TorusGeometry(4.06, 0.22, 8, 28).translate(0, 17.55, 14.04));
        M.dressing.take(new THREE.TorusGeometry(4.05, 0.20, 8, 28).translate(0, 17.55, 12.56));
        for (let k = 0; k < 12; k++) {
          const ang = (k / 12) * Math.PI * 2;
          const spoke = new THREE.CylinderGeometry(0.06, 0.06, 7.9, 6);
          spoke.rotateZ(ang);
          spoke.translate(0, 17.55, 13.30);
          M.dressing.take(spoke);
        }
        cm('gold').take(new THREE.TorusGeometry(0.85, 0.12, 8, 16).translate(0, 17.55, 13.30));
      }
      // Westwork Gallery Gablet & Gold Trim (y = 22.0..25.8) + Central Westwork Roof (z = +5.0..+12.6, y = 21.5..22.3)
      box('dressing', -6.55, 6.55, 12.80, 13.10, 12.56, 14.08, 'xXyYzZ');
      box('ashlar', -6.5, 6.5, 22.0, 23.6, 12.6, 14.0, 'xXZz');
      box('dressing', -6.55, 6.55, 23.6, 23.9, 12.55, 14.05, 'xXyYzZ');
      box('gold', -6.48, 6.48, 23.9, 24.08, 13.90, 14.02, 'ZXY');
      poly('ashlar', [[-4.8, 23.9, 14.0], [4.8, 23.9, 14.0], [0, 26.6, 14.0]], [0, 0, 1]);
      poly('ashlar', [[-4.8, 23.9, 12.6], [0, 26.6, 12.6], [4.8, 23.9, 12.6]], [0, 0, -1]);
      box('paving', -6.5, 6.5, 21.4, 22.05, 5.0, 12.6, 'Y');

      // 5. Walkable Organ Loft (+6.20 m), Pipe Organ & Interior 28-Step West Aisle Staircase
      box('hallWood', -14.08, -7.92, loftBot, loftY, 6.42, 10.50, 'xXyYzZ');
      box('hallWood', -13.28, -8.72, loftBot, loftY, 5.02, 6.42, 'xXyYzZ');
      box('hallWood', -7.92, -6.51, loftBot, loftY, 7.82, 10.48, 'xXyYzZ');
      box('hallWood', -6.49, 6.49, loftBot, loftY, 5.02, 12.58, 'xXyYzZ');
      // 2 Carved Oak Pillars under Organ Loft North edge (z = +5.15, x = ±2.4, y = 0.54..5.72) + North Balustrade (y = 6.20..7.12)
      for (const px of [-2.4, 2.4]) {
        box('hallStone', px - 0.34, px + 0.34, baseY, 0.92, 5.04, 5.68, 'xXyZz');
        box('hallTimber', px - 0.24, px + 0.24, 0.92, loftBot, 5.12, 5.58, 'xXzZ');
      }
      box('hallTimber', -6.48, 6.48, loftY, loftY + 0.14, 5.04, 5.30, 'xXYzZ');
      box('hallTimber', -6.48, 6.48, loftY + 0.80, loftY + 0.92, 5.04, 5.30, 'xXyYzZ');
      for (let bx = -5.95; bx <= 6.0; bx += 0.85) {
        box('hallTimber', bx - 0.06, bx + 0.06, loftY + 0.14, loftY + 0.80, 5.11, 5.23, 'xXzZ');
      }
      // South & North Gallery Balustrades on West Tower Landing (keeps staircase mouth u = -11.4..-9.4 open!)
      box('hallTimber', -14.06, -7.94, loftY, loftY + 0.92, 10.22, 10.50, 'xXYzZ');
      box('hallTimber', -9.4, -8.74, loftY, loftY + 0.92, 5.04, 5.30, 'xXYzZ');
      box('hallTimber', -13.26, -11.4, loftY, loftY + 0.92, 5.04, 5.30, 'xXYzZ');

      // Monumental Golden Pipe Organ at Organ Loft South Wall (x = -4.6..+4.6, z = +11.1..+12.4, dips at center under Rose Window!)
      box('hallTimber', -4.7, 4.7, loftY, loftY + 1.95, 11.2, 12.45, 'xXYzZ');
      box('hallTimber', -4.85, 4.85, loftY + 1.95, loftY + 2.15, 11.1, 12.50, 'xXYzZ');
      // 3 Pipe Organ Towers (Left, Right tall brass pipes + Center low gilded pipes framing Rose Window above y = 13.5)
      for (let i = 0; i < 15; i++) {
        const px = -4.2 + i * 0.60;
        const distCtr = Math.abs(px);
        const h = distCtr < 1.65 ? 2.6 + (1.65 - distCtr) * 0.4 : 4.6 + (1.0 - Math.abs(distCtr - 3.0) * 0.45);
        cm('organBrass').take(new THREE.CylinderGeometry(0.16, 0.16, h, 8).translate(px, loftY + 2.15 + h * 0.5, 11.55));
        box('gold', px - 0.18, px + 0.18, loftY + 2.15 + h, loftY + 2.28 + h, 11.35, 11.75, 'xXyYzZ');
      }
      for (const tx of [-3.0, 3.0]) {
        box('hallTimber', tx - 1.55, tx - 1.35, loftY + 2.15, loftY + 7.1, 11.25, 12.3, 'xXYzZ');
        box('hallTimber', tx + 1.35, tx + 1.55, loftY + 2.15, loftY + 7.1, 11.25, 12.3, 'xXYzZ');
        box('hallTimber', tx - 1.65, tx + 1.65, loftY + 7.1, loftY + 7.38, 11.2, 12.38, 'xXyYzZ');
      }
      // Organ Console & Oak Bench at (0, loftY, +9.6)
      box('hallTimber', -1.05, 1.05, loftY, loftY + 1.15, 10.2, 10.95, 'xXYzZ');
      box('parchment', -0.82, 0.82, loftY + 0.92, loftY + 1.06, 9.95, 10.22, 'xXYzZ');
      box('hallWood', -0.85, 0.85, loftY, loftY + 0.48, 9.25, 9.65, 'xXYzZ');

      // 28-Step Interior Stone & Oak Staircase (x = -11.4..-9.4, z = -3.8..+5.0, rises North -> South up to loftY = 6.20)
      const nSteps = 28, runLen = stairZ1 - stairZ0, sGo = runLen / nSteps, sRise = (loftY - baseY) / nSteps;
      for (let i = 0; i < nSteps; i++) {
        const za = stairZ0 + i * sGo, zb = za + sGo, yPrev = baseY + i * sRise, yTop = baseY + (i + 1) * sRise;
        box('hallStone', stairX0, stairX1, baseY, yTop - 0.05, za, zb, 'xXzZ');
        box('hallWood', stairX0, stairX1, yTop - 0.05, yTop, za, zb, 'xXYzZ');
        // Side guard wall on East edge strictly starting at stairX1 (zero overlap with stone/wood!)
        box('hallTimber', stairX1, stairX1 + 0.24, Math.max(baseY, yPrev - 0.1), yTop + 0.85, za, zb, 'xXYzZ');
      }
      const stairTopAt = (v) => {
        if (v <= stairZ0) return baseY;
        if (v >= stairZ1) return loftY;
        const t = (v - stairZ0) / runLen;
        return baseY + Math.min(nSteps, Math.floor(t * nSteps) + 1) * sRise;
      };

      // 6. Central Narthex, Grand Nave, Side Aisles & Flying Buttresses (z = -15.0..+5.0)
      // Central stone paving (z = -25.0..+12.6, x = -6.5..+6.5) + Crimson Carpet Runner (y = baseY + 0.015)
      box('hallPaving', -6.5, -1.6, DEEP, baseY, tranZ0, 12.6, 'Y');
      box('hallPaving', 1.6, 6.5, DEEP, baseY, tranZ0, 12.6, 'Y');
      box('hallPaving', -1.6, 1.6, DEEP, baseY, -21.5, 12.6, 'Y'); // under carpet + sanctum step edge
      box('carpetRed', -1.6, 1.6, baseY, baseY + 0.02, -21.5, 12.6, 'xXYzZ');

      // Nave Arcades (|x| = 6.5..7.7, y = 0.54..10.5) & Clerestory (y = 10.5..21.5), 4 x 5.0 m bays centered at z = -12.5..-2.5, +2.5
      const bayZ = [-12.5, -7.5, -2.5, 2.5];
      const mkArcade = (wx, zOf) => bayZ.map((wz) => ({ z: zOf([wx, wz]), w: 3.7, y0: 0, spring: 6.2, kind: 'pointed', glass: false, sill: false }));
      const mkCler = (wx, zOf) => bayZ.map((wz) => ({ z: zOf([wx, wz]), w: 1.75, y0: 13.8, spring: 17.8, kind: 'pointed', inner: 'stained', mullion: true, depth: 1.2 }));
      const mkAisleWin = (wx, zOf) => bayZ.map((wz) => ({ z: zOf([wx, wz]), w: 1.85, y0: 2.8, spring: 6.8, kind: 'pointed', inner: 'stained', mullion: true, depth: 1.1 }));
      for (const sd of [-1, 1]) {
        const inX = sd * 6.5, outX = sd * 7.7, aisleOut = sd * 14.2, aisleIn = sd * 13.1;
        // Arcade Lower Wall (y = DEEP..10.5) + Clerestory Upper Wall (y = 10.5..21.5)
        side([inX, navZ0], [inX, navZ1], [-sd, 0], (L, zOf) => {
          face({ L, y0: DEEP, y1: 10.5, out: 'hallStone', holes: mkArcade(inX, zOf).map((h) => ({ ...h, depth: 1.2 })), reveal: 'hallStone' });
          face({ L, y0: 10.5, y1: eave, out: 'hallStone', holes: mkCler(inX, zOf).map((h) => ({ ...h, depth: 0.005, glass: false })) });
        });
        side([outX, navZ0], [outX, navZ1], [sd, 0], (L, zOf) => {
          face({ L, y0: DEEP, y1: 10.5, out: 'hallStone', holes: mkArcade(outX, zOf).map((h) => ({ ...h, depth: 0.005, glass: false })) });
          const cl = mkCler(outX, zOf);
          face({ L, y0: 10.5, y1: eave, out: 'ashlar', holes: cl, reveal: 'ashlar' });
          for (const h of cl) surround(h, 0.22, 0.05);
        });
        // Floor paving under the 4 Arcade arches + inner aisle arcade cornice at y = 10.4..10.72
        for (const wz of bayZ) box('hallPaving', Math.min(inX, outX), Math.max(inX, outX), DEEP, baseY, wz - 1.9, wz + 1.9, 'Y');
        box('hallStone', sd < 0 ? inX : inX - 0.16, sd < 0 ? inX + 0.16 : inX, 10.4, 10.72, navZ0, navZ1, 'xXyYzZ');

        // Side Aisle Wall (x = ±14.2 out / ±13.1 inside) + Aisle Paving & Timber Ceiling (y = 9.8) + Lean-to Slate Roof (10.35 -> 13.4)
        side([aisleOut, navZ0], [aisleOut, navZ1], [sd, 0], (L, zOf) => {
          const aw = mkAisleWin(aisleOut, zOf);
          face({ L, y0: DEEP, y1: 10.6, out: 'ashlar', holes: aw, reveal: 'ashlar' });
          for (const h of aw) surround(h, 0.22, 0.05);
        });
        side([aisleIn, navZ0], [aisleIn, navZ1], [-sd, 0], (L, zOf) => {
          face({ L, y0: baseY, y1: 10.6, out: 'hallStone', holes: mkAisleWin(aisleIn, zOf).map((h) => ({ ...h, depth: 0.005, glass: false })) });
        });
        box('hallPaving', Math.min(outX, aisleIn), Math.max(outX, aisleIn), DEEP, baseY, navZ0, navZ1, 'Y');
        poly('hallTimber', [[outX, 9.8, navZ0], [outX, 9.8, navZ1], [aisleIn, 9.8, navZ1], [aisleIn, 9.8, navZ0]], [0, -1, 0]);
        // Lean-to Aisle Slate Roof from outer wall (y=10.35 at x=±14.6) to Nave wall (y=13.4 at x=±7.7)
        const eaveA = sd * 14.6;
        poly('slate', [[outX, 13.4, navZ0], [outX, 13.4, navZ1], [eaveA, 10.35, navZ1], [eaveA, 10.35, navZ0]], [sd * 3.05, 6.9, 0]);
        poly('wood', [[outX, 13.2, navZ0], [outX, 13.2, navZ1], [eaveA, 10.15, navZ1], [eaveA, 10.15, navZ0]], [0, -1, 0]);
        poly('wood', [[eaveA, 10.15, navZ0], [eaveA, 10.15, navZ1], [eaveA, 10.35, navZ1], [eaveA, 10.35, navZ0]], [sd, 0, 0]);

        // Flying Buttresses at bay piers (z = 0, -5, -10, -15): Stepped Outer Pier + Pinnacle + Sloped Stone Arch Strut
        for (const bz of [0.0, -5.0, -10.0, -15.0]) {
          const px0 = sd < 0 ? -16.1 : 14.2, px1 = sd < 0 ? -14.2 : 16.1, pinX = sd < 0 ? -15.15 : 15.15;
          box('ashlar', px0, px1, DEEP, 14.8, bz - 0.55, bz + 0.55, sd < 0 ? 'xyYzZ' : 'XyYzZ');
          box('dressing', px0 - 0.08, px1 + 0.08, 14.8, 15.1, bz - 0.62, bz + 0.62, 'xXyYzZ');
          targetMk('slate').take(new THREE.ConeGeometry(0.62, 2.2, 4).rotateY(Math.PI / 4).translate(pinX, 16.2, bz));
          cm('gold').take(new THREE.SphereGeometry(0.14, 8, 6).translate(pinX, 17.38, bz));
          // Flying arch beam rising from outer pier (y=13.5..14.6) to Nave clerestory (y=17.4..18.5 at x=±7.7)
          const ax0 = sd * 14.2, ax1 = sd * 7.7;
          poly('ashlar', [[ax0, 14.5, bz + 0.32], [ax1, 18.6, bz + 0.32], [ax1, 17.6, bz + 0.32], [ax0, 13.5, bz + 0.32]], [0, 0, 1]);
          poly('ashlar', [[ax0, 14.5, bz - 0.32], [ax0, 13.5, bz - 0.32], [ax1, 17.6, bz - 0.32], [ax1, 18.6, bz - 0.32]], [0, 0, -1]);
          poly('dressing', [[ax0, 14.5, bz - 0.32], [ax1, 18.6, bz - 0.32], [ax1, 18.6, bz + 0.32], [ax0, 14.5, bz + 0.32]], [-sd * 4.1, 6.5, 0]);
          poly('ashlar', [[ax0, 13.5, bz - 0.32], [ax0, 13.5, bz + 0.32], [ax1, 17.6, bz + 0.32], [ax1, 17.6, bz - 0.32]], [sd * 4.1, -6.5, 0]);
        }
      }

      // 7. Nave & Crossing Pointed Barrel Vault (z = -25.0..+5.0, springing 16.0 -> crown 21.0 m) + Transverse Ribs + Slate Roof
      const vSpring = 16.0, vCrown = 21.0;
      const vR = (iw * iw + (vCrown - vSpring) ** 2) / (2 * iw);
      const naveCeilAt = (x) => {
        const dx = Math.abs(x) - (iw - vR);
        return Math.abs(x) >= iw ? vSpring : vSpring + Math.sqrt(Math.max(0, vR * vR - dx * dx));
      };
      {
        const segs = 12, prof = [];
        for (let i = 0; i <= segs; i++) { const vx = -iw + (2 * iw * i) / segs; prof.push([vx, naveCeilAt(vx)]); }
        for (let i = 0; i < segs; i++) {
          const [xa, ya] = prof[i], [xb, yb] = prof[i + 1], xm = (xa + xb) * 0.5;
          poly('hallTimber', [[xa, ya, tranZ0], [xa, ya, navZ1], [xb, yb, navZ1], [xb, yb, tranZ0]], [-xm * 0.25, -1, 0]);
          // Vault transverse stone ribs at each Nave bay + Crossing boundary
          for (const rz of [0.0, -5.0, -10.0, -15.0, -25.0]) {
            poly('hallStone', [[xa, ya - 0.24, rz - 0.22], [xb, yb - 0.24, rz - 0.22], [xb, yb - 0.24, rz + 0.22], [xa, ya - 0.24, rz + 0.22]], [-xm * 0.25, -1, 0]);
            poly('hallStone', [[xa, ya - 0.24, rz - 0.22], [xa, ya, rz - 0.22], [xb, yb, rz - 0.22], [xb, yb - 0.24, rz - 0.22]], [0, 0, -1]);
            poly('hallStone', [[xa, ya - 0.24, rz + 0.22], [xb, yb - 0.24, rz + 0.22], [xb, yb, rz + 0.22], [xa, ya, rz + 0.22]], [0, 0, 1]);
          }
        }
        // Main Roof Slate Slopes (z = -25.0..+5.0) + South Gable Closing Wall at z = +5.0
        const oRoof = 0.55, yeRoof = eave - oRoof * pitchT;
        for (const sd of [-1, 1]) {
          const xE = sd * (hw + oRoof);
          poly('slate', [[xE, yeRoof, tranZ0 - 0.3], [xE, yeRoof, navZ1 + 0.3], [0, ridge, navZ1 + 0.3], [0, ridge, tranZ0 - 0.3]], [sd * pitchT, 1, 0]);
          poly('wood', [[xE, yeRoof - 0.2, tranZ0 - 0.3], [xE, yeRoof - 0.2, navZ1 + 0.3], [sd * hw, eave - 0.2, navZ1 + 0.3], [sd * hw, eave - 0.2, tranZ0 - 0.3]], [0, -1, 0]);
        }
        box('gold', -0.18, 0.18, ridge - 0.05, ridge + 0.22, tranZ0, navZ1 + 0.25, 'xXyYzZ');
        // South Nave Gable above Organ Loft roof (z = +5.0 facing South y = 21.5..ridge)
        poly('ashlar', [[-hw, eave, navZ1], [hw, eave, navZ1], [0, ridge, navZ1]], [0, 0, 1]);
        poly('hallStone', [[-iw, vSpring, navZ1], [0, vCrown, navZ1], [iw, vSpring, navZ1]], [0, 0, -1]);
      }

      // 8. Oak Cathedral Pews (2 x 6 rows in Nave) & 4 Hanging Golden Nave Chandeliers (LAMPS)
      for (const sd of [-1, 1]) {
        const px0 = sd < 0 ? -5.3 : 2.1, px1 = sd < 0 ? -2.1 : 5.3;
        for (let i = 0; i < 6; i++) {
          const pz = 2.5 - i * 2.8;
          box('hallWood', px0 + 0.08, px1 - 0.08, baseY + 0.38, baseY + 0.48, pz - 0.45, pz, 'xXyYzZ');
          box('hallTimber', px0 + 0.08, px1 - 0.08, baseY + 0.48, baseY + 1.02, pz - 0.08, pz + 0.02, 'xXyYzZ');
          box('hallTimber', px0, px0 + 0.08, baseY, baseY + 1.06, pz - 0.48, pz + 0.04, 'xXyYzZ');
          box('hallTimber', px1 - 0.08, px1, baseY, baseY + 1.06, pz - 0.48, pz + 0.04, 'xXyYzZ');
        }
      }
      for (const cz of [2.5, -2.5, -7.5, -12.5]) {
        box('iron', -0.05, 0.05, 10.6, vCrown - 0.1, cz - 0.05, cz + 0.05, 'xXzZ');
        cm('gold').take(new THREE.TorusGeometry(1.15, 0.07, 6, 16).rotateX(Math.PI / 2).translate(0, 10.6, cz));
        for (const ox of [-1.15, 1.15]) M.flame.take(new THREE.ConeGeometry(0.09, 0.26, 6).translate(ox, 10.78, cz));
        lamps.push([0, 10.3, cz, 1.8]);
      }

      // 9. Grand Cruciform Transepts (x = ±6.5..±21.5, z = -25.0..-15.0) & Crossing Flèche Spire (48.5 m)
      const crossingArch = { z: 5.0, w: 7.4, y0: 0, spring: 13.0, kind: 'pointed', glass: false, sill: false };
      for (const sd of [-1, 1]) {
        const inX = sd * 6.5, outX = sd * 7.7, endX = sd * tranX, endIn = sd * (tranX - 1.2);
        // Crossing Arch Pier walls (z = -25.0..-15.0 at x = ±6.5..±7.7) + Crossing Floor strip
        side([inX, tranZ0], [inX, tranZ1], [-sd, 0], () => face({ L: 10.0, y0: DEEP, y1: eave, out: 'hallStone', holes: [{ ...crossingArch, depth: 1.2 }], reveal: 'hallStone' }));
        side([outX, tranZ0], [outX, tranZ1], [sd, 0], () => face({ L: 10.0, y0: DEEP, y1: eave, out: 'hallStone', holes: [{ ...crossingArch, depth: 0.005, glass: false }] }));
        box('hallPaving', Math.min(inX, outX), Math.max(inX, outX), DEEP, baseY, -23.7, -16.3, 'Y');

        // North Transept Wall (z = -25.0 / -23.8)
        const northWX = [sd * 11.5, sd * 17.5];
        side([outX, tranZ0], [endX, tranZ0], [0, -1], (L, zOf) => {
          const hs = northWX.map((wx) => ({ z: zOf([wx, tranZ0]), w: 1.75, y0: 4.0, spring: 11.5, kind: 'pointed', inner: 'stained', mullion: true, depth: 1.2 }));
          face({ L, y0: DEEP, y1: eave, out: 'ashlar', holes: hs, reveal: 'ashlar' });
          for (const h of hs) surround(h, 0.22, 0.05);
        });
        side([inX, tranZ0 + 1.2], [endIn, tranZ0 + 1.2], [0, 1], (L, zOf) => {
          const hs = northWX.map((wx) => ({ z: zOf([wx, tranZ0 + 1.2]), w: 1.75, y0: 4.0, spring: 11.5, kind: 'pointed', depth: 0.005, glass: false }));
          face({ L, y0: baseY, y1: eave, out: 'hallStone', holes: hs });
        });

        // South Transept Wall (z = -15.0 / -16.2): Side-Aisle-to-Transept Arch (|x|=7.7..13.1, y<=10.6) + Upper/Outer Ashlar
        side([sd * 14.2, tranZ1], [endX, tranZ1], [0, 1], (L, zOf) => {
          const hs = [{ z: zOf([sd * 17.8, tranZ1]), w: 1.75, y0: 4.0, spring: 11.5, kind: 'pointed', inner: 'stained', mullion: true, depth: 1.2 }];
          face({ L, y0: DEEP, y1: eave, out: 'ashlar', holes: hs, reveal: 'ashlar' });
          surround(hs[0], 0.22, 0.05);
        });
        side([outX, tranZ1], [sd * 14.2, tranZ1], [0, 1], (L, zOf) => {
          const hs = [{ z: zOf([sd * 11.0, tranZ1]), w: 1.60, y0: 14.2, spring: 18.0, kind: 'pointed', inner: 'stained', mullion: true, depth: 1.2 }];
          face({ L, y0: 10.6, y1: eave, out: 'ashlar', holes: hs, reveal: 'ashlar' });
          surround(hs[0], 0.20, 0.05);
        });
        side([outX, tranZ1], [sd * 13.1, tranZ1], [0, 1], (L, zOf) => {
          const hs = [{ z: zOf([sd * 10.4, tranZ1]), w: 3.8, y0: 0, spring: 6.2, kind: 'pointed', glass: false, sill: false, depth: 1.2 }];
          face({ L, y0: DEEP, y1: 10.6, out: 'hallStone', holes: hs, reveal: 'hallStone' });
        });
        side([inX, tranZ1 - 1.2], [endIn, tranZ1 - 1.2], [0, -1], (L, zOf) => {
          const hs = [
            { z: zOf([sd * 10.4, tranZ1 - 1.2]), w: 3.8, y0: 0, spring: 6.2, kind: 'pointed', depth: 0.005, glass: false },
            { z: zOf([sd * 11.0, tranZ1 - 1.2]), w: 1.60, y0: 14.2, spring: 18.0, kind: 'pointed', depth: 0.005, glass: false },
            { z: zOf([sd * 17.8, tranZ1 - 1.2]), w: 1.75, y0: 4.0, spring: 11.5, kind: 'pointed', depth: 0.005, glass: false },
          ];
          face({ L, y0: 0, y1: eave, out: 'hallStone', holes: hs });
        });
        box('hallPaving', Math.min(sd * 8.4, sd * 12.4), Math.max(sd * 8.4, sd * 12.4), DEEP, baseY, tranZ1 - 1.19, tranZ1 - 0.01, 'Y');

        // Transept Gable End Wall (x = ±21.5 / ±20.3) with Triple Lancet Windows & Gable Triangle
        const tgWZ = [-22.4, -20.0, -17.6];
        const mkEndWin = (wx, zOf) => [
          { z: zOf([wx, tgWZ[0]]), w: 1.65, y0: 4.0, spring: 12.0, kind: 'pointed', inner: 'stained', mullion: true, depth: 1.2 },
          { z: zOf([wx, tgWZ[1]]), w: 2.05, y0: 4.0, spring: 13.5, kind: 'pointed', inner: 'stained', mullion: true, depth: 1.2 },
          { z: zOf([wx, tgWZ[2]]), w: 1.65, y0: 4.0, spring: 12.0, kind: 'pointed', inner: 'stained', mullion: true, depth: 1.2 },
        ];
        side([endX, tranZ0], [endX, tranZ1], [sd, 0], (L, zOf) => {
          const hs = mkEndWin(endX, zOf);
          face({ L, y0: DEEP, y1: eave, out: 'ashlar', holes: hs, reveal: 'ashlar' });
          for (const h of hs) surround(h, 0.20, 0.05);
        });
        side([endIn, tranZ0 + 1.2], [endIn, tranZ1 - 1.2], [-sd, 0], (L, zOf) => {
          face({ L, y0: baseY, y1: eave, out: 'hallStone', holes: mkEndWin(endIn, zOf).map((h) => ({ ...h, depth: 0.005, glass: false })) });
        });
        poly('ashlar', [[endX, eave, tranZ0], [endX, eave, tranZ1], [endX, ridgeT, -20.0]], [sd, 0, 0]);
        poly('hallStone', [[endIn, 16.0, tranZ0 + 1.2], [endIn, 20.5, -20.0], [endIn, 16.0, tranZ1 - 1.2]], [-sd, 0, 0]);
        // Transept Floor Paving & Timber Vault Ceiling (z = -23.8..-16.2)
        box('hallPaving', Math.min(inX, endIn), Math.max(inX, endIn), DEEP, baseY, tranZ0 + 1.2, tranZ1 - 1.2, 'Y');
        poly('hallTimber', [[inX, 20.5, -20.0], [endIn, 20.5, -20.0], [endIn, 16.0, tranZ1 - 1.2], [inX, 16.0, tranZ1 - 1.2]], [0, -1, -0.45]);
        poly('hallTimber', [[inX, 20.5, -20.0], [inX, 16.0, tranZ0 + 1.2], [endIn, 16.0, tranZ0 + 1.2], [endIn, 20.5, -20.0]], [0, -1, 0.45]);
        // Exact Valley-Mitered Transept Slate Roofs meeting Main Nave slope cleanly (|x| = 2.7 + |z+20| -> 0 clipping/coplanar!)
        const yeT = eave - 0.45 * pitchT;
        poly('slate', [[sd * 2.7, ridgeT, -20.0], [sd * (tranX + 0.45), ridgeT, -20.0], [sd * (tranX + 0.45), yeT, -14.55], [sd * 8.15, yeT, -14.55]], [0, 1, pitchT]);
        poly('slate', [[sd * 2.7, ridgeT, -20.0], [sd * 8.15, yeT, -25.45], [sd * (tranX + 0.45), yeT, -25.45], [sd * (tranX + 0.45), ridgeT, -20.0]], [0, 1, -pitchT]);
      }
      // Central Crossing Golden Vault Boss + Slender Octagonal Crossing Flèche Spire (y = 32.0..48.5 m)
      cm('gold').take(new THREE.OctahedronGeometry(0.55, 0).translate(0, vCrown - 0.15, -20.0));
      targetMk('ashlar').take(new THREE.CylinderGeometry(1.75, 2.05, 8.2, 8).translate(0, 33.8, -20.0));
      targetMk('slate').take(new THREE.ConeGeometry(2.15, 9.6, 8).translate(0, 42.6, -20.0));
      cm('gold').take(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 6).translate(0, 48.2, -20.0));

      // 10. 5-Sided Polygonal Gothic Apse (center (0, -25.0), radius hw=7.7 / iw=6.5), Stepped Sanctuary Dais & High Altar
      const apsePt = (k, r) => [Math.cos(-Math.PI + k * apseStep) * r, apseZ + Math.sin(-Math.PI + k * apseStep) * r];
      const apseExt = 1.2 * Math.tan(apseStep / 2) + 0.04;
      for (let k = 0; k < apseSides; k++) {
        const A = apsePt(k, hw), B = apsePt(k + 1, hw), dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz);
        const am = -Math.PI + (k + 0.5) * apseStep, nx = Math.cos(am), nz = Math.sin(am);
        side([A[0] - (dx / l) * apseExt, A[1] - (dz / l) * apseExt], [B[0] + (dx / l) * apseExt, B[1] + (dz / l) * apseExt], [nx, nz], (L) => {
          const wh = { z: L / 2, w: 1.75, y0: 4.5, spring: 14.0, kind: 'pointed', inner: 'stained', mullion: true, depth: 1.2 };
          face({ L, y0: DEEP, y1: eave, out: 'ashlar', holes: [wh], reveal: 'ashlar' });
          surround(wh, 0.20, 0.05);
        });
        const Ai = apsePt(k, iw), Bi = apsePt(k + 1, iw);
        side(Ai, Bi, [-nx, -nz], (L) => {
          face({ L, y0: baseY, y1: eave, out: 'hallStone', holes: [{ z: L / 2, w: 1.75, y0: 4.5, spring: 14.0, kind: 'pointed', depth: 0.005, glass: false }] });
        });
      }
      // Apse Conical Slate Roof + Sanctuary Vault Ceiling + Stepped Dais + High Altar + Golden Reredos Cross + 2 Sanctuary Candelabra
      {
        const Ro = (hw + 0.55) / Math.cos(apseStep / 2), yeRoof = eave - 0.55 * pitchT;
        for (let k = 0; k < apseSides; k++) {
          const a0 = -Math.PI + k * apseStep, a1 = a0 + apseStep, am = (a0 + a1) * 0.5;
          const r0 = k === 0 ? hw + 0.55 : Ro, r1 = k === apseSides - 1 ? hw + 0.55 : Ro;
          const P = (a, r, y) => [Math.cos(a) * r, y, apseZ + Math.sin(a) * r];
          poly('slate', [P(a0, r0, yeRoof), P(a1, r1, yeRoof), [0, ridge, apseZ]], [Math.cos(am), 1 / pitchT, Math.sin(am)]);
          const Ai = apsePt(k, iw), Bi = apsePt(k + 1, iw);
          poly('hallTimber', [[0, vSpring + 1.5, apseZ], [Ai[0], vSpring, Ai[1]], [Bi[0], vSpring, Bi[1]]], [0, -1, 0]);
        }
        // Curved Chancel Arch Tympanum closing North Nave Vault down to Apse ceiling baseline (z = -25.0, facing +z)
        const apBaseY = (x) => vSpring + (1.0 - Math.min(1, Math.abs(x) / iw)) * 1.5;
        const tSegs = 12;
        for (let i = 0; i < tSegs; i++) {
          const xa = -iw + (2 * iw * i) / tSegs, xb = -iw + (2 * iw * (i + 1)) / tSegs;
          const ya = naveCeilAt(xa), yb = naveCeilAt(xb);
          poly('hallStone', [[xa, apBaseY(xa), apseZ], [xb, apBaseY(xb), apseZ], [xb, yb, apseZ], [xa, ya, apseZ]], [0, 0, 1]);
        }
      }
      // 3 Sanctuary Steps (z = -21.5..-22.9 rising 0.54 -> 1.08) + Apse Sanctuary Platform (y = 1.08)
      box('hallStone', -6.5, 6.5, DEEP, 0.72, -21.95, -21.5, 'YZ');
      box('hallStone', -6.5, 6.5, DEEP, 0.90, -22.40, -21.95, 'YZ');
      box('hallStone', -6.5, 6.5, DEEP, 1.08, -32.2, -22.40, 'YZ');
      // High Altar Table (y = 1.08..2.22), Crimson Altar Cloth, 4 Gold Candlesticks & Golden Sunburst Reredos Cross
      box('hallStone', -2.3, 2.3, 1.08, 2.20, -27.5, -25.7, 'xXyYzZ');
      box('carpetRed', -2.36, 2.36, 2.20, 2.24, -27.56, -25.64, 'xXyYzZ');
      collider(0, -26.6, 2.35, 1.08, 2.5);
      for (const cx of [-1.75, -0.95, 0.95, 1.75]) {
        cm('gold').take(new THREE.CylinderGeometry(0.05, 0.11, 0.45, 8).translate(cx, 2.46, -26.5));
        M.flame.take(new THREE.ConeGeometry(0.06, 0.18, 6).translate(cx, 2.77, -26.5));
      }
      box('gold', -0.14, 0.14, 2.24, 6.40, -27.85, -27.55, 'xXyYzZ');
      box('gold', -1.25, 1.25, 4.55, 4.82, -27.85, -27.55, 'xXyYzZ');
      cm('gold').take(new THREE.TorusGeometry(0.95, 0.08, 8, 20).translate(0, 4.68, -27.7));

      // 2 Tall Golden Sanctuary Candelabra (at x = ±4.2, z = -23.5 -> LAMPS 5 & 6) + 2 Organ Loft Lanterns (LAMPS 7 & 8)
      for (const sx of [-4.2, 4.2]) {
        box('iron', sx - 0.24, sx + 0.24, 1.08, 1.22, -23.74, -23.26, 'xXYzZ');
        cm('gold').take(new THREE.CylinderGeometry(0.07, 0.11, 2.0, 8).translate(sx, 2.22, -23.5));
        M.glow.take(new THREE.SphereGeometry(0.15, 8, 6).translate(sx, 3.25, -23.5));
        M.flame.take(new THREE.ConeGeometry(0.12, 0.34, 7).translate(sx, 3.50, -23.5));
        collider(sx, -23.5, 0.38, 1.08, 3.6);
        lamps.push([sx, 3.5, -23.5, 2.0]);
      }
      for (const ox of [-5.2, 5.2]) {
        box('iron', ox - 0.20, ox + 0.20, loftY, loftY + 0.12, 6.2, 6.6, 'xXYzZ');
        cm('gold').take(new THREE.CylinderGeometry(0.06, 0.09, 1.55, 8).translate(ox, loftY + 0.90, 6.4));
        M.flame.take(new THREE.ConeGeometry(0.10, 0.28, 7).translate(ox, loftY + 1.82, 6.4));
        lamps.push([ox, loftY + 1.85, 6.4, 1.7]);
      }

      // 11. Exact Multi-Floor Solid Collision & Climbable Walls
      solid(-22.5, 22.5, -33.5, 18.2, (u, v, o) => {
        // Steps & South Parvis Landing (z = 14.0..17.8)
        if (v > 14.0) {
          if (Math.abs(u) > 17.1 || v > 17.85) return;
          if (Math.abs(u) > 16.5) { o.push([SD, 0.72, 'stone']); return; }
          const stY = v > 17.2 ? 0.20 : v > 16.6 ? 0.37 : baseY;
          o.push([SD, stY, 'paving']);
          return;
        }
        // Central Skybridge + Westwork Band (z = 5.0..14.0, |u| <= 6.5)
        if (v >= tz0 && Math.abs(u) <= 6.5) {
          // Ground Floor Main Portal Reveal (z = 12.6..14.0) vs Central Narthex & Organ Loft (z = 5.0..12.6)
          if (v > 12.6) {
            if (Math.abs(u) < mainPortal.w / 2) {
              o.push([SD, baseY, 'paving']);
              o.push([archTop(mainPortal.w, mainPortal.spring, 'pointed', u), 23.6, 'stone']);
            } else {
              o.push([SD, 23.6, 'stone']);
            }
          } else {
            // Walkable ground Narthex (0.54) + walkable Organ Loft (5.72..6.20) + Westwork roof (22.0)
            o.push([SD, baseY + (Math.abs(u) < 1.6 ? 0.02 : 0), 'paving']);
            o.push([loftBot, loftY, 'wood']);
            o.push([21.4, 22.05, 'stone']);
          }
          // Elevated Skybridge at +34.03 m (z = 7.3..11.7)
          if (v >= 7.3 && v <= 11.7) {
            const bridgeTop = (v < 8.3 || v > 10.7) ? 35.20 : belfryY;
            o.push([30.8, bridgeTop, 'paving']);
          }
          return;
        }
        // Twin Bell Towers (z = 5.0..14.0, |u| = 6.5..15.5)
        if (v >= tz0 && Math.abs(u) >= 6.5 && Math.abs(u) <= 15.5) {
          const isWest = u < 0;
          const tcX = isWest ? -11.0 : 11.0;
          const relU = u - tcX, absRU = Math.abs(relU);
          // South Portal & North Aisle Arch cuts + Inner Arch to Narthex/Organ Loft + West Tower Landing (+6.20)
          const inCore = absRU < 4.5 - wallT && v > tz0 + wallT && v < tz1 - wallT;
          const inS = v >= tz1 - wallT && absRU < southPortal.w / 2;
          const inN = v <= tz0 + wallT && absRU < northAisleArch.w / 2;
          const inInner = (isWest ? u > twX1 - wallT : u < teX0 + wallT) && Math.abs(v - 9.5) < innerArch.w / 2;
          const onLanding = isWest && ((inCore && v <= 10.5) || inN || (inInner && v <= 10.5));
          let ceilingLow = 34.0;
          if (inCore) ceilingLow = 11.2;
          else if (inS) ceilingLow = archTop(southPortal.w, southPortal.spring, 'pointed', relU);
          else if (inN) ceilingLow = archTop(northAisleArch.w, northAisleArch.spring, 'pointed', relU);
          else if (inInner) ceilingLow = archTop(innerArch.w, innerArch.spring, 'pointed', v - 9.5);

          if (inCore || inS || inN || inInner) {
            o.push([SD, baseY, 'paving']);
            if (onLanding) { o.push([loftBot, loftY, 'wood']); o.push([ceilingLow, 33.9, 'stone']); }
            else o.push([ceilingLow, 33.9, 'stone']);
          } else {
            o.push([SD, 33.9, 'stone']);
          }
          // Walkable Belfry (+34.03 m) & Open Arch Bays / Parapets & Spire Walk (+42.56 m)
          const inSkybridgeMouth = v >= 7.3 && v <= 11.7 && (isWest ? u > twX1 - 1.25 : u < teX0 + 1.25);
          const onCornerPier = (Math.abs(u - twX0) < 1.85 || Math.abs(u - twX1) < 1.85 || Math.abs(u - teX0) < 1.85 || Math.abs(u - teX1) < 1.85)
            && (v < tz0 + 1.85 || v > tz1 - 1.85);
          const onParapetRim = !inSkybridgeMouth && (absRU > 4.5 - 1.25 || v < tz0 + 1.25 || v > tz1 - 1.25);
          if (onCornerPier) {
            o.push([33.9, 43.68, 'stone']);
          } else if (onParapetRim) {
            o.push([33.9, 35.21, 'stone']);
            o.push([40.0, 43.68, 'stone']);
          } else {
            o.push([33.9, belfryY, 'paving']);
            o.push([42.3, 42.56, 'paving']);
          }
          return;
        }
        // Outside Twin Towers/Nave (z >= navZ0)
        if (v >= navZ0) {
          // Nave Center & Side Aisles (|u| <= 14.2) + Buttress Piers (|u| <= 16.1 at z = 0, -5, -10, -15)
          if (Math.abs(u) <= 6.5) {
            let navTop = baseY + (Math.abs(u) < 1.6 ? 0.02 : 0);
            if (Math.abs(u) >= 2.1 && Math.abs(u) <= 5.3) {
              for (let i = 0; i < 6; i++) {
                const pz = 2.5 - i * 2.8;
                if (v >= pz - 0.48 && v <= pz + 0.04) { navTop = baseY + (v > pz - 0.08 ? 1.02 : 0.48); break; }
              }
            }
            o.push([SD, navTop, navTop > baseY + 0.1 ? 'wood' : 'paving']);
            o.push([naveCeilAt(u), Math.max(naveCeilAt(u), ridge - Math.abs(u) * pitchT), 'roof']);
            return;
          }
          if (Math.abs(u) <= 7.7) {
            const zMod = ((v + 15.0) % bay + bay) % bay - bay / 2;
            const cTop = Math.abs(zMod) < 1.85 ? archTop(3.7, 6.2, 'pointed', zMod) : 10.5;
            if (Math.abs(zMod) < 1.85) o.push([SD, baseY, 'paving']);
            else { o.push([SD, 10.5, 'stone']); }
            if (Math.abs(zMod) < 1.85) o.push([cTop, eave, 'roof']);
            else o.push([10.5, eave, 'roof']);
            return;
          }
          if (Math.abs(u) <= 13.1) {
            // West Side Aisle contains 28-step Staircase (x = -11.4..-9.4, z = -3.8..+5.0)
            const onStair = u >= stairX0 - 0.05 && u <= stairX1 + 0.05 && v >= stairZ0 && v <= stairZ1;
            o.push([SD, onStair ? stairTopAt(v) : baseY, onStair ? 'wood' : 'paving']);
            const aisleRoof = 10.35 + (14.6 - Math.abs(u)) / 6.9 * 3.05;
            o.push([9.8, Math.max(9.8, aisleRoof), 'roof']);
            return;
          }
          if (Math.abs(u) <= 14.2) {
            o.push([SD, 10.6, 'stone']);
            return;
          }
          if (Math.abs(u) <= 16.1) {
            for (const bz of [0.0, -5.0, -10.0, -15.0]) {
              if (Math.abs(v - bz) < 0.6) { o.push([SD, 15.1, 'stone']); return; }
            }
          }
          return;
        }
        // Grand Transepts & Crossing (z = -25.0..-15.0)
        if (v >= tranZ0) {
          if (Math.abs(u) <= 6.5) {
            o.push([SD, v < -22.4 ? 1.08 : v < -21.95 ? 0.90 : v < -21.5 ? 0.72 : baseY + (Math.abs(u) < 1.6 ? 0.02 : 0), 'paving']);
            o.push([naveCeilAt(u), ridge - Math.abs(u) * pitchT, 'roof']);
            return;
          }
          if (Math.abs(u) <= 7.7) {
            if (Math.abs(v + 20.0) < 3.7) {
              o.push([SD, baseY, 'paving']);
              o.push([archTop(7.4, 13.0, 'pointed', v + 20.0), eave, 'roof']);
            } else {
              o.push([SD, eave, 'roof']);
            }
            return;
          }
          if (Math.abs(u) <= tranX - 1.2 && v > tranZ0 + 1.2 && v < tranZ1 - 1.2) {
            o.push([SD, baseY, 'paving']);
            const roofT = eave + (5.0 - Math.abs(v + 20.0)) * pitchT;
            o.push([16.0, roofT, 'roof']);
            return;
          }
          if (v >= tranZ1 - 1.2 && Math.abs(Math.abs(u) - 10.4) < 1.9) {
            o.push([SD, baseY, 'paving']);
            o.push([archTop(3.8, 6.2, 'pointed', Math.abs(u) - 10.4), eave, 'roof']);
            return;
          }
          if (Math.abs(u) <= tranX) {
            o.push([SD, eave, 'roof']);
          }
          return;
        }
        // 5-Sided Polygonal Chancel & Apse (z < -25.0)
        let dAp = -Infinity;
        for (let k = 0; k < apseSides; k++) {
          const am = -Math.PI + (k + 0.5) * apseStep;
          dAp = Math.max(dAp, u * Math.cos(am) + (v - apseZ) * Math.sin(am));
        }
        const apO = hw * Math.cos(apseStep / 2), apI = iw * Math.cos(apseStep / 2);
        if (dAp <= apO) {
          const rAp = eave + ((apO - dAp) / apO) * (ridge - eave);
          if (dAp >= apI) o.push([SD, rAp, 'roof']);
          else {
            o.push([SD, 1.08, 'paving']);
            o.push([vSpring, rAp, 'roof']);
          }
        }
      });

      return {
        lamps,
        bellCenters: [[-11.0, 39.2, 9.5], [11.0, 39.2, 9.5]],
        belfryY,
        loftY,
        baseY,
      };
    },

    // Low Stately Terrace Retaining Parapet along East / North / West plaza edge
    terraceParapet({ L = 12, h = 10 } = {}) {
      box('ashlar', 0, 1.0, -h, 1.05, 0, L, 'xXyZz');
      box('dressing', -0.05, 1.05, 1.05, 1.22, -0.02, L + 0.02, 'xXyYzZ');
      solid(-0.1, 1.1, 0, L, (u, v, o) => { if (u >= 0 && u <= 1.0 && v >= 0 && v <= L) o.push([SD, 1.22, 'stone']); });
    },

    // Stately Forecourt Gold & Glass Lantern Post
    cathedralLamp({ h = 4.4 } = {}) {
      box('ashlar', -0.26, 0.26, 0, 0.65, -0.26, 0.26, 'xXYzZ');
      box('dressing', -0.30, 0.30, 0.65, 0.78, -0.30, 0.30, 'xXYzZ');
      targetMk('iron').take(new THREE.CylinderGeometry(0.08, 0.11, h - 0.9, 8).translate(0, 0.78 + (h - 0.9) * 0.5, 0));
      cm('gold').take(new THREE.CylinderGeometry(0.28, 0.18, 0.16, 6).translate(0, h - 0.04, 0));
      targetMk('glow').take(new THREE.OctahedronGeometry(0.22, 0).scale(0.9, 1.25, 0.9).translate(0, h + 0.25, 0));
      cm('gold').take(new THREE.ConeGeometry(0.26, 0.28, 6).translate(0, h + 0.58, 0));
      collider(0, 0, 0.32, 0, h + 0.6);
    },

    // Carved Forecourt Stone Bench
    stoneBench({ L = 2.8 } = {}) {
      for (const sx of [-L * 0.36, L * 0.36]) box('ashlar', sx - 0.22, sx + 0.22, 0, 0.42, -0.28, 0.28, 'xXzZ');
      box('dressing', -L / 2, L / 2, 0.42, 0.56, -0.34, 0.34, 'xXyYzZ');
      collider(0, 0, L * 0.45, 0, 0.6);
    },

    // Heraldic Sunlit Cathedral Processional Banner (Gold & Royal Sapphire)
    cathedralBanner({ h = 6.2 } = {}) {
      box('ashlar', -0.28, 0.28, 0, 0.58, -0.28, 0.28, 'xXYzZ');
      box('timber', -0.07, 0.07, 0.58, h, -0.07, 0.07, 'xXzZ');
      box('gold', 0.07, 1.35, h - 0.22, h - 0.08, -0.06, 0.06, 'xXyYzZ');
      cm('gold').take(new THREE.SphereGeometry(0.16, 8, 6).translate(0, h + 0.12, 0));
      box('gold', 0.18, 1.22, h - 2.35, h - 0.22, -0.03, 0.03, 'xXyYzZ');
      collider(0, 0, 0.32, 0, h);
    },

    solid: (x0, x1, z0, z1, fn) => solid(x0, x1, z0, z1, fn),
    collider,
  };
}
