// town-roof-tiles.js
// The roof kit's tiles on the town's clay roofs (town-city.html?kitroof=1). The user, 12 Dec 2026, of Codex's clay roof
// kit (roof/: roof/kit.js, every tile its own, curved, its lip rolled under with a bright edge): "สวย มาก", then "เทอ อัพ
// หลัง คา ตัว ใหม่ล่าสุดลงได้ไหม"; told the kit whole weighs some seven of the town's houses a roof and comes in fixed
// sizes, she chose to see the light way first: "ไหน ทด สอบ ดู ก่อน". So the kit's own tile (its shape, its atlas, its tints
// and shade) is modelled on the clay roofs near her, at each roof's own size, in fewer pieces (24 triangles a tile, the
// kit's some 80); and every clay roof is drawn in the town's pantiles (town-wall-kit.js) at the kit's size and in its
// colour, so a roof far off and the same roof near are one roof.
//
//   await enableRoofTiles()          before the town is built: the house kit's switch (ROOF_TILES.on: a whole house's
//                                    clay eaves left to the tiles, its slopes cut on the tiles' columns and kept, its
//                                    verges' boards standing over the tiles' ends), the town's clay at the kit's size and
//                                    colour (TOWN_COURSES, TOWN_COLORS), the kit's atlas loaded
//   const t = createRoofTiles({ quarters, near, far, budget })   (quarters: town-city-quarters.js's: its whole houses)
//   t.object                         the tiles, a mesh a house (they throw no shadow: the roof under them throws it)
//   t.update(eye, ms)                each frame: a whole house whose roof is within `near` m of the eye tiled (ms a frame
//                                    at most, a house at least), one past `far` let go
//   t.settle(eye)                    every house near the eye tiled now (the first frame; pictures)
//   t.counts()                       { houses, tiles, tris }
//
// A tile, as roof/kit.js's tile(): sections along its row (PROFILE: four of the kit's six), each an arch across it
// (sin^0.84 in STEPS pieces), lower toward its tail, which the next row's lip covers; its colour the kit's: a patch of its
// atlas, one of its five tints a little lighter or darker, shaded in its hollows and bright on its lip. Rows from each
// slope's eave, columns on the slope's uv (the pantiles drawn under them line up with them); a tile cut to its slope where
// the slope ends (a hip, a verge's board, the ridge under its caps), its colour the same whichever strip of the slope
// draws it.

import * as THREE from 'three';
import { ROOF_TILES } from './town-houses-kit.js';
import { INDEX, TOWN_COLORS, TOWN_COURSES } from './town-merged.js';
import { STONES } from './town-wall-kit.js';

const W = ROOF_TILES.W;                  // m a tile across (roof/kit.js W)
const R = 0.499;                         // m a row up the slope (roof/kit.js: a row's 0.34 m run and 0.365 m rise)
const CROWN = 0.292 * W;                 // m its arch stands (the kit's crown)
const LIFT = 0.03;                       // m the tiles stand off the roof's own face (its pantiles under them: nothing in one plane)
const STEPS = 4;                         // pieces across an arch (the kit: 8)
// a tile's sections: [along its row (0 its lip, 1 the next row's lip), out of the roof (m), light]: the kit's lip's
// foot, its bright edge, just behind the edge, its tail (the kit's section between left out: the tail's light carries it)
const PROFILE = [[-0.054, -0.012, 0.78], [-0.036, 0.009, 1.3], [0.02, 0, 1], [1.065, -0.043, 0.72]];
const TINTS = [0xffefda, 0xfff9ee, 0xf3dece, 0xedd3c4, 0xfff2de].map((h) => new THREE.Color(h));
const KINDS = ['tileRed', 'tileOrange', 'tileOchre', 'tileBrown'];
const CLAY = new THREE.Color(0xaf774f);  // the kit's tiles' colour on the whole (its atlas × tints × shade): the far roofs'
const VARY = 0.35;                       // of the way from the kit's clay toward the town's own red, orange, ochre, brown
const KIND_MUL = KINDS.map(() => new THREE.Color(1, 1, 1));

export const TILES = { on: false, material: null };

// ---- before the town is built
export async function enableRoofTiles() {
  ROOF_TILES.on = TILES.on = true;
  KINDS.forEach((name, k) => {
    const i = INDEX[name], c = CLAY.clone().lerp(new THREE.Color(STONES[name].color), VARY);
    TOWN_COURSES[i].x = R; TOWN_COURSES[i].y = W;                      // (the pantiles' row and channel: the kit's)
    TOWN_COLORS[i].copy(c);
    KIND_MUL[k].setRGB(c.r / CLAY.r, c.g / CLAY.g, c.b / CLAY.b);
  });
  TILES.material = await tileMaterial();
  return TILES.material;
}

// the kit's material (roof/kit.js materials(): its atlas with the clay's colours baked in, the vertices' colours on it),
// lit as the town is (Lambert: town-merged.js's)
async function tileMaterial() {
  const img = await new THREE.ImageLoader().loadAsync('./roof/atlas.jpg');
  const canvas = document.createElement('canvas');
  canvas.width = img.width; canvas.height = img.height;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, canvas.width, canvas.height), d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    const clay = i < d.length * 2 / 3, r = d[i], gg = d[i + 1], b = d[i + 2];
    d[i] = clay ? r * 1.09 + 4 : r * 0.86 + 10;
    d[i + 1] = clay ? gg * 0.99 + r * 0.31 + 11 : gg * 0.96 + 14;
    d[i + 2] = clay ? b * 0.73 + gg * 0.49 + r * 0.12 + 23 : b + 26;
  }
  g.putImageData(px, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.flipY = false;
  const mat = new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide });
  mat.name = 'kit-roof-tiles';
  return mat;
}

// ---- small vector helpers ([x, y, z])
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const addv = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));

// a tile's own numbers: the same tile, the same numbers, whichever strip of its slope draws it
function hash(a, b, c, d) {
  let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca77) ^ Math.imul(c | 0, 0xc2b2ae3d) ^ Math.imul(d | 0, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}
const rng = (s) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// a convex outline [[u, v] …] cut by the line u = c, kept on the side `keep` (1: u >= c, -1: u <= c)
function cut(poly, c, keep) {
  if (!isFinite(c)) return poly;
  const out = [], inside = (p) => (p[0] - c) * keep >= 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], a = inside(p), b = inside(q);
    if (a) out.push(p);
    if (a !== b) { const k = (c - p[0]) / (q[0] - p[0]); out.push([c, p[1] + k * (q[1] - p[1])]); }
  }
  return out;
}

// a slope's tiles into out (p, u, c, i: positions, the atlas's uv, colours, triangles)
function slopeTiles(s, seed, out) {
  const P = s.P, UV = s.UV, n = P.length;
  // the slope's plane: its uv to the world, from three of its corners
  let O = null, Du = null, Dv = null;
  for (const [i, j, k] of [[0, 1, 2], [0, 1, n - 1], [0, 2, n - 1], [1, 2, n - 1]]) {
    if (k >= n || j === k) continue;
    const du1 = UV[j][0] - UV[i][0], dv1 = UV[j][1] - UV[i][1], du2 = UV[k][0] - UV[i][0], dv2 = UV[k][1] - UV[i][1];
    const det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-6) continue;
    const e1 = sub(P[j], P[i]), e2 = sub(P[k], P[i]);
    Du = mul(sub(mul(e1, dv2), mul(e2, dv1)), 1 / det);
    Dv = mul(sub(mul(e2, du1), mul(e1, du2)), 1 / det);
    O = sub(sub(P[i], mul(Du, UV[i][0])), mul(Dv, UV[i][1]));
    break;
  }
  if (!O) return;
  const flip = Dv[1] < 0;                                              // (a lean-to's, a stair's pent: their uv run down)
  if (flip) Dv = mul(Dv, -1);
  let poly = UV.map(([u, v]) => [u, flip ? -v : v]);
  if (s.clip) { poly = cut(poly, s.clip[0], 1); poly = cut(poly, s.clip[1], -1); }
  if (poly.length < 3) return;
  // its own frame in metres: a along its eaves, b up it, nrm out of it (up)
  const a = unit(Du), b = unit(sub(Dv, mul(a, dot(a, Dv))));
  let nrm = cross(a, b), wind = 1;
  if (nrm[1] < 0) { nrm = mul(nrm, -1); wind = -1; }
  const Q = poly.map(([u, v]) => { const d = addv(mul(Du, u), mul(Dv, v)); return [dot(d, a), dot(d, b)]; });
  let sMin = Infinity, sMax = -Infinity, tMin = Infinity, tMax = -Infinity;
  for (const [qs, qt] of Q) { sMin = Math.min(sMin, qs); sMax = Math.max(sMax, qs); tMin = Math.min(tMin, qt); tMax = Math.max(tMax, qt); }
  const t0 = flip ? tMin : 0;                                           // (its eave: its rows begin there)
  // a point into the outline (along its rows: a tile cut at a hip or a verge keeps its row); a lip may hang 4 cm under
  // the outline's foot (over the eave's board, as the kit's)
  const into = (ps, pt) => {
    const tc = Math.min(tMax, Math.max(tMin - 0.04, pt)), tq = Math.max(tMin, tc);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < Q.length; i++) {
      const [s1, t1] = Q[i], [s2, t2] = Q[(i + 1) % Q.length];
      if (Math.abs(t2 - t1) < 1e-9) { if (Math.abs(t1 - tq) < 1e-6) { lo = Math.min(lo, s1, s2); hi = Math.max(hi, s1, s2); } continue; }
      const k = (tq - t1) / (t2 - t1);
      if (k < -1e-9 || k > 1 + 1e-9) continue;
      const x = s1 + k * (s2 - s1);
      lo = Math.min(lo, x); hi = Math.max(hi, x);
    }
    if (lo > hi) return [ps, tc];
    return [Math.min(hi, Math.max(lo, ps)), tc];
  };
  const kind = KIND_MUL[Math.max(0, KINDS.indexOf(s.kind))];
  const per = STEPS + 1;
  for (let c = Math.floor(sMin / W); c * W < sMax; c++) {
    for (let r = Math.max(0, Math.floor((tMin - t0) / R) - 1); t0 + r * R < tMax; r++) {
      const sc = (c + 0.5) * W, tc = t0 + (r + 0.5) * R, [qs, qt] = into(sc, tc);
      if (Math.hypot(qs - sc, qt - tc) > 0.75 * W) continue;            // (a tile all but out of its slope: none)
      if (t0 + (r + 1.06) * R < tMin) continue;                          // (under a strip's foot: the strip below has it)
      const rnd = rng(hash(seed, s.key, c, r));
      const u0 = rnd() * 0.73 + 0.015, v0 = rnd() * 0.34 + 0.025;
      const tint = TINTS[Math.floor(rnd() * 5)], lit = 0.67 + rnd() * 0.33, jitter = rnd() * 0.021;
      const base = out.p.length / 3;
      for (const [f, h, light] of PROFILE) {
        for (let j = 0; j <= STEPS; j++) {
          const q = j / STEPS, arch = Math.pow(Math.sin(q * Math.PI), 0.84);
          const [ps, pt] = into(sc + W * (q - 0.5) * 1.006, t0 + (r + f - jitter - 0.018 * arch) * R);
          const up = LIFT + h + arch * CROWN * (1 - 0.078 * f);
          out.p.push(O[0] + a[0] * ps + b[0] * pt + nrm[0] * up, O[1] + a[1] * ps + b[1] * pt + nrm[1] * up, O[2] + a[2] * ps + b[2] * pt + nrm[2] * up);
          out.u.push(u0 + q * 0.23, v0 + 0.23 * (f + 0.07));
          const shade = (0.54 + 0.46 * Math.sqrt(arch)) * light * lit;
          out.c.push(Math.min(1, tint.r * kind.r * shade), Math.min(1, tint.g * kind.g * shade), Math.min(1, tint.b * kind.b * shade));
        }
      }
      for (let k = 0; k + 1 < PROFILE.length; k++) {
        for (let j = 0; j < STEPS; j++) {
          const A = base + k * per + j, B = A + 1, C = A + per + 1, D = A + per;
          if (wind > 0) out.i.push(A, B, C, A, C, D); else out.i.push(A, C, B, A, D, C);
        }
      }
      out.tiles++;
    }
  }
}

// a house's tiles: one geometry
function tilesOf(it) {
  const f = it.frame, seed = hash(Math.round(f.x * 10), Math.round(f.z * 10), Math.round((f.y || 0) * 10), 17);
  const out = { p: [], u: [], c: [], i: [], tiles: 0 };
  for (const s of it.slopes) slopeTiles(s, seed, out);
  if (!out.tiles) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(out.u, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(out.c, 3));
  g.setIndex(out.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(out.i, 1) : new THREE.Uint16BufferAttribute(out.i, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.userData.tiles = out.tiles;
  return g;
}

// ---- the tiles near her
export function createRoofTiles({ quarters, near = 30, far = 38, budget = 3 } = {}) {
  const object = new THREE.Group();
  object.name = 'kit-roof-tiles';
  const live = new Map();                                              // a house's item → { mesh, slopes }
  // (a speck of the material always in the scene, far under the land: its shader made in the page's warm-up, not in play)
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -900, 0, 0.001, -900, 0, 0, -900, 0.001], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
    const speck = new THREE.Mesh(g, TILES.material);
    speck.frustumCulled = false; speck.receiveShadow = true;
    object.add(speck);
  }
  const reach = (it, eye) => Math.max(0, Math.hypot(eye.x - it.roof[0], eye.y - it.roof[1], eye.z - it.roof[2]) - it.roof[3]);
  const letGo = (it) => {
    const rec = live.get(it);
    if (rec.mesh) { object.remove(rec.mesh); rec.mesh.geometry.dispose(); }
    live.delete(it);
  };
  const build = (it) => {
    const g = tilesOf(it);
    let mesh = null;
    if (g) {
      mesh = new THREE.Mesh(g, TILES.material);
      mesh.castShadow = false; mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      object.add(mesh);
    }
    live.set(it, { mesh, slopes: it.slopes });
  };
  function update(eye, ms = budget) {
    if (!eye) return;
    for (const [it, rec] of live) if (rec.slopes !== it.slopes || it.cell.state !== 'whole' || reach(it, eye) > far) letGo(it);
    const t0 = performance.now();
    for (;;) {
      let best = null, bd = near;
      quarters.eachWhole((it) => { if (it.roof && !live.has(it)) { const d = reach(it, eye); if (d < bd) { bd = d; best = it; } } });
      if (!best) break;
      build(best);
      if (performance.now() - t0 >= ms) break;
    }
  }
  function counts() {
    let houses = 0, tiles = 0, tris = 0;
    for (const { mesh } of live.values()) if (mesh) { houses++; tiles += mesh.geometry.userData.tiles; tris += mesh.geometry.index.count / 3; }
    return { houses, tiles, tris };
  }
  return { object, update, settle: (eye) => update(eye, Infinity), counts };
}
