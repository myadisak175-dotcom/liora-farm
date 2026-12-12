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
//   t.update(eye, ms)                each frame: the whole houses whose roofs are within `near` m of the eye tiled, a slope
//                                    at a time (ms a frame at most, a slope at least), one past `far` let go
//   t.settle(eye)                    every house near the eye tiled now (the first frame; pictures)
//   t.counts()                       { houses, tiles, tris, took (ms a house's tiles take, lately) }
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
// (each section's points across the arch, worked out once: across (m), along (of a row), up (m), shade, the atlas's uv)
const TABLE = PROFILE.map(([f, h, light]) => Array.from({ length: STEPS + 1 }, (_, j) => {
  const q = j / STEPS, arch = Math.pow(Math.sin(q * Math.PI), 0.84);
  return { across: W * (q - 0.5) * 1.006, along: f - 0.018 * arch, up: LIFT + h + arch * CROWN * (1 - 0.078 * f), shade: (0.54 + 0.46 * Math.sqrt(arch)) * light * 255, uq: q * 0.23, vf: 0.23 * (f + 0.07) };
}));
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
  const mat = new THREE.MeshLambertMaterial({ map, vertexColors: true });                    // (one-sided, as the town's faces)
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
  let sMin = Infinity, sMax = -Infinity, tMin = Infinity, tMax = -Infinity, area = 0;
  for (const [qs, qt] of Q) { sMin = Math.min(sMin, qs); sMax = Math.max(sMax, qs); tMin = Math.min(tMin, qt); tMax = Math.max(tMax, qt); }
  for (let i = 0; i < Q.length; i++) { const [s1, t1] = Q[i], [s2, t2] = Q[(i + 1) % Q.length]; area += s1 * t2 - s2 * t1; }
  const winding = area >= 0 ? 1 : -1;                                    // (its corners anticlockwise or not)
  const t0 = flip ? tMin : 0;                                           // (its eave: its rows begin there)
  // a point into the outline: where outside it, to the nearest point of its edge (the ridge's caps over a tile's tail, a
  // hip or a verge's board cutting it); its foot let down 4 cm, for the lips that hang over the eave's board, as the kit's
  const E = Q.map(([qs, qt]) => [qs, qt <= tMin + 1e-6 ? qt - 0.04 : qt]);
  const inside = (ps, pt) => {
    for (let i = 0; i < E.length; i++) {
      const [s1, t1] = E[i], [s2, t2] = E[(i + 1) % E.length];
      if (((s2 - s1) * (pt - t1) - (t2 - t1) * (ps - s1)) * winding < -1e-9) return false;
    }
    return true;
  };
  // how far the outline reaches along its eaves at a height up it
  const spanAt = (pt) => {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < E.length; i++) {
      const [s1, t1] = E[i], [s2, t2] = E[(i + 1) % E.length];
      if (Math.abs(t2 - t1) < 1e-9) { if (Math.abs(t1 - pt) < 1e-6) { lo = Math.min(lo, s1, s2); hi = Math.max(hi, s1, s2); } continue; }
      const k = (pt - t1) / (t2 - t1);
      if (k < -1e-9 || k > 1 + 1e-9) continue;
      const x = s1 + k * (s2 - s1);
      lo = Math.min(lo, x); hi = Math.max(hi, x);
    }
    return [lo, hi];
  };
  const into = (ps, pt) => {
    let inside = true, best = null, bd = Infinity;
    for (let i = 0; i < E.length; i++) {
      const [s1, t1] = E[i], [s2, t2] = E[(i + 1) % E.length], es = s2 - s1, et = t2 - t1, l2 = es * es + et * et;
      if (l2 < 1e-12) continue;
      if ((es * (pt - t1) - et * (ps - s1)) * winding < 0) inside = false;
      const k = Math.max(0, Math.min(1, ((ps - s1) * es + (pt - t1) * et) / l2)), qs = s1 + k * es, qt = t1 + k * et, d = (ps - qs) ** 2 + (pt - qt) ** 2;
      if (d < bd) { bd = d; best = [qs, qt]; }
    }
    return inside || !best ? [ps, pt] : best;
  };
  const kind = KIND_MUL[Math.max(0, KINDS.indexOf(s.kind))];
  const per = STEPS + 1, RINGS = PROFILE.length, G = new Float64Array(RINGS * per * 3);
  for (let c = Math.floor((sMin + 1e-6) / W); c * W < sMax - 1e-6; c++) {
    for (let r = Math.max(0, Math.floor((tMin - t0) / R) - 1); t0 + r * R < tMax; r++) {
      const sc = (c + 0.5) * W, tc = t0 + (r + 0.5) * R, [qs, qt] = into(sc, tc);
      if (Math.hypot(qs - sc, qt - tc) > 0.75 * W) continue;            // (a tile all but out of its slope: none)
      { const [lo, hi] = spanAt(Math.min(tMax, Math.max(tMin, tc))); if (Math.min(hi, sc + 0.5 * W) - Math.max(lo, sc - 0.5 * W) < 0.25 * W) continue; }      // (nor a sliver of one)
      if (t0 + (r + 1.06) * R < tMin) continue;                          // (under a strip's foot: the strip below has it)
      const rnd = rng(hash(seed, s.key, c, r));
      const u0 = rnd() * 0.73 + 0.015, v0 = rnd() * 0.34 + 0.025;
      const tint = TINTS[Math.floor(rnd() * 5)], lit = 0.67 + rnd() * 0.33, jitter = rnd() * 0.021;
      const base = out.p.length / 3, kr = tint.r * kind.r * lit, kg = tint.g * kind.g * lit, kb = tint.b * kind.b * lit;
      // (a tile wholly inside its slope, as most are: its points need no cutting)
      const lo = t0 + (r - 0.07 - jitter) * R, hi = t0 + (r + 1.07) * R, inner = inside(sc - 0.52 * W, lo) && inside(sc + 0.52 * W, lo) && inside(sc - 0.52 * W, hi) && inside(sc + 0.52 * W, hi);
      let m = 0;
      for (const ring of TABLE) {
        for (const e of ring) {
          let ps = sc + e.across, pt = t0 + (r + e.along - jitter) * R;
          if (!inner) [ps, pt] = into(ps, pt);
          G[m++] = O[0] + a[0] * ps + b[0] * pt + nrm[0] * e.up; G[m++] = O[1] + a[1] * ps + b[1] * pt + nrm[1] * e.up; G[m++] = O[2] + a[2] * ps + b[2] * pt + nrm[2] * e.up;
          out.u.push(Math.round((u0 + e.uq) * 65535), Math.round((v0 + e.vf) * 65535));
          out.c.push(Math.min(255, Math.round(kr * e.shade)), Math.min(255, Math.round(kg * e.shade)), Math.min(255, Math.round(kb * e.shade)));
        }
      }
      // its normals: across its arch and along its row, from its neighbours on its own grid
      for (let k = 0; k < RINGS; k++) {
        for (let j = 0; j < per; j++) {
          const at = (kk, jj) => 3 * (kk * per + jj), j0 = at(k, Math.max(0, j - 1)), j1 = at(k, Math.min(STEPS, j + 1)), k0 = at(Math.max(0, k - 1), j), k1 = at(Math.min(RINGS - 1, k + 1), j);
          const ux = G[j1] - G[j0], uy = G[j1 + 1] - G[j0 + 1], uz = G[j1 + 2] - G[j0 + 2], vx = G[k1] - G[k0], vy = G[k1 + 1] - G[k0 + 1], vz = G[k1 + 2] - G[k0 + 2];
          let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const len = Math.hypot(nx, ny, nz);
          if (len < 1e-9) { nx = nrm[0]; ny = nrm[1]; nz = nrm[2]; }                  // (a point a cut folded flat: the slope's own)
          else { const l = len * wind; nx /= l; ny /= l; nz /= l; }
          const o = at(k, j);
          out.p.push(G[o], G[o + 1], G[o + 2]);
          out.n.push(Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127));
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
// a house's tiles, a slope at a time (a job: so no frame waits long for a house)
function startTiles(it) {
  const f = it.frame;
  return { it, slopes: it.slopes, next: 0, seed: hash(Math.round(f.x * 10), Math.round(f.z * 10), Math.round((f.y || 0) * 10), 17), out: { p: [], n: [], u: [], c: [], i: [], tiles: 0 } };
}
const stepTiles = (job) => { slopeTiles(job.slopes[job.next++], job.seed, job.out); return job.next >= job.slopes.length; };
// its geometry, when every slope is done (packed for a phone's memory: the atlas's uv two bytes a number, a colour and
// a normal one)
function geometryOf(out) {
  if (!out.tiles) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(out.n), 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(Uint16Array.from(out.u), 2, true));
  g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(out.c), 3, true));
  g.setIndex(out.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(out.i, 1) : new THREE.Uint16BufferAttribute(out.i, 1));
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
  let took = 0, job = null;                                             // (ms a house's tiles have taken lately; the house being tiled)
  const finish = () => {
    const g = geometryOf(job.out);
    let mesh = null;
    if (g) {
      mesh = new THREE.Mesh(g, TILES.material);
      mesh.castShadow = false; mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      object.add(mesh);
    }
    live.set(job.it, { mesh, slopes: job.slopes });
    took = took ? took * 0.8 + job.ms * 0.2 : job.ms;
    job = null;
  };
  function update(eye, ms = budget) {
    if (!eye) return;
    for (const [it, rec] of live) if (rec.slopes !== it.slopes || it.cell.state !== 'whole' || reach(it, eye) > far) letGo(it);
    if (job && (job.slopes !== job.it.slopes || job.it.cell.state !== 'whole' || reach(job.it, eye) > far)) job = null;
    const t0 = performance.now();
    for (;;) {
      if (!job) {
        let best = null, bd = near;
        quarters.eachWhole((it) => { if (it.roof && !live.has(it)) { const d = reach(it, eye); if (d < bd) { bd = d; best = it; } } });
        if (!best) break;
        job = startTiles(best); job.ms = 0;
      }
      const t1 = performance.now(), done = stepTiles(job);                // (a slope at least each frame)
      job.ms += performance.now() - t1;
      if (done) finish();
      if (performance.now() - t0 >= ms) break;
    }
  }
  function counts() {
    let houses = 0, tiles = 0, tris = 0;
    for (const { mesh } of live.values()) if (mesh) { houses++; tiles += mesh.geometry.userData.tiles; tris += mesh.geometry.index.count / 3; }
    return { houses, tiles, tris, took: +took.toFixed(1) };
  }
  return { object, update, settle: (eye) => update(eye, Infinity), counts };
}
