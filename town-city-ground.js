// town-city-ground.js
// The town's ground as ONE surface (town-city.html; ?ground=0: as before). The user, 10 Dec 2026, of three pictures of
// the town (a slit across the walk on a bank's wall, grass coming up through a lane's paving, the plaza's grey paving
// meeting the cream road up the bank at a toothed edge): "มา ไล่เก็บงาน ทางเดิน งาน พื้น ที่มัน ประกอบไม่ เรียบ ดี กว่า ค่ะ อาจจะ ต้อง
// ทำ texture สำหรับ พื้น หรือที ไอเดียไหม"; of the ways offered she chose "พื้นผืนเดียว", all three edges to try side by
// side ("หญ้าแทรกร่องหิน", "คันหินขอบถนน", "ดินเหยียบจางๆ") and the game's brush-stroke grass ("ลายพู่กันแบบหญ้าในเกม").
//
// What was wrong: the ground was three things that did not know each other. The metropolis's land (flat green; its
// roads a cream pattern painted a metre a texel, stretched up the ramps), the kit's grey paving laid on it as flat boxes
// a stretch of a lane at a time (each at the highest of the land under its middle: steps between stretches, wedges at
// every bend, the land up through it where it rose at a side) and the banks' walks (boxes along each piece of the wall:
// wedges, some metres wide, wherever the wall turns).
// What it is now: the ways, the squares, the plaza and the flights' courts are painted on the land itself, so they lie on
// it as it lies (no step, no wedge, nothing through them), in the kit's own paving (town-wall-kit.js: STONES.paving and
// masonryAt, its pattern held to the world's x and z, as every horizontal piece of the kit's paving is now too:
// town-merged.js, worldPaving), lit as the kit's stone is (Lambert: the sun's shadows fall on it as on the houses). Where
// the paving ends at open ground, one of her three edges; along every wall's foot a little grime, so the houses stand in
// the ground and not on it; elsewhere grass in the game's flat tones laid on in long dabs (stylized-grassfield.js's
// painterly look: clumpAt, strokeAt, dabColor). Outside the town the land is as it was (its sand, its cliffs, its roads),
// its grass in the same dabs. The banks' walks are one strip each (town-city-banks.js, strip).
//
//   const g = createTownGround({ rect, paved, sloped, walls, edge, land })
//     rect   [x0, x1, z0, z1]: the town (m); the map is a texel every GROUND.texel m over it
//     paved  shapes paved: { line: [[x, z] …], r } (a way, r its half width), { disc: [x, z], r }, { poly: [[x, z] …] }
//     sloped shapes paved however steep the land under them (the stairways' borders and their ends: stone round stone)
//     walls  shapes stood on it: houses' feet ({ poly }), walls ({ line, r }: half the thickness at its foot)
//     areas  [{ box: [x0, x1, z0, z1], level: [lo, hi] }]: the built-up quarters, paved throughout on their level
//     edge   'grass' | 'kerb' | 'earth': where the paving meets grass (her three to try: ?edge=)
//     land   the metropolis's land material (metropolis-world.js): its paint, cliff, sand and earth pictures are taken
//     heightAt(x, z)  the land's height (its slope: nothing paved up a bank)
//     tone   true: her picture's tone may be laid on (town-tone.js, town-city.html?tone=1): the page's light given to the
//            ground (g.tone.lit; g.tone.litPaved with the paving's shade warmed by g.tone.shade), and the ways trodden
//            sand down their middle with the flags only along the houses' fronts (g.tone.ways 0..1, g.tone.sand,
//            g.tone.band, g.tone.pave, g.tone.kerb); without it nothing changes
//     open   (with tone) the places flagged throughout, never sand: the squares, the plaza, the flights' courts
//   g.material        the land's material in their place (MeshLambertMaterial; the land's pieces receive shadows already)
//   g.pavedAt(x, z)   m to the paving's edge, < 0 on it (a house's foot counts as paved: it is the edge's other side)
//   g.wallAt(x, z)    m to the nearest wall's foot (0 under one; GROUND.range and more: none near)
//   g.texture, g.size ([w, h] texels), g.dispose()
// The map: R the paving's distance (signed, ±range m), G the walls' (0..range m), B (with open) inside an open place;
// made in about a tenth of a second.

import * as THREE from 'three';
import { MASONRY_FN, STONES } from './town-wall-kit.js';
import { PAVE_DRIFT } from './town-merged.js';

export const GROUND = {
  texel: 0.5,                 // m a texel of the map
  range: 4,                   // m: the distances the map holds (beyond: "far")
  bin: 8,                     // m: the squares the shapes are sorted into while the map is made
  apron: 0.8,                 // m of paving round every house's and wall's foot
  wallRange: 2.5,             // m: the walls' distances the map holds (the grime is 0.85 m, the apron 0.8)
  steep: 0.47,                // the land's slope (rise over run, about 25°) past which nothing is paved
  // the game's grass (stylized-grassfield.js, GROUND_COLORS and GRASS_TIP): seen in the sun as these
  grass: { deep: 0x6f9a3c, mid: 0x86ae42, sunny: 0xa2c44c, tip: 0xc6e26c },
  kerb: STONES.dressing.color,          // the kerb's stone: the kit's dressed stone
  edges: { grass: 0, kerb: 1, earth: 2 },
};

// ---- the map: signed distance to the union of the shapes, each texel's own (exact where it matters: by the edges);
// beyond `range` m from every shape, `range`. Shapes: { line, r } (a chain of segments, r its half width), { disc, r },
// { box: [ox, oz, xx, xz, L, D] } (a rectangle from its corner o, L along the unit x (xx, xz), D along its left-hand
// side (-xz, xx)), { poly: [[x, z] …] }
function distanceMap(rect, shapes, range = GROUND.range) {
  const [x0, x1, z0, z1] = rect, T = GROUND.texel, R = range, B = GROUND.bin;
  const w = Math.ceil((x1 - x0) / T), h = Math.ceil((z1 - z0) / T), bw = Math.ceil((x1 - x0) / B), bh = Math.ceil((z1 - z0) / B);
  const pieces = [], bins = Array.from({ length: bw * bh }, () => []);
  const put = (q, ax, bx, az, bz) => {
    const n = pieces.push(q) - 1;
    const i0 = Math.max(0, Math.floor((ax - R - x0) / B)), i1 = Math.min(bw - 1, Math.floor((bx + R - x0) / B));
    const j0 = Math.max(0, Math.floor((az - R - z0) / B)), j1 = Math.min(bh - 1, Math.floor((bz + R - z0) / B));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) bins[j * bw + i].push(n);
  };
  for (const s of shapes) {
    if (s.line) for (let i = 0; i + 1 < s.line.length; i++) {
      const [ax, az] = s.line[i], [bx, bz] = s.line[i + 1], r = s.r;
      put([0, ax, az, bx - ax, bz - az, r], Math.min(ax, bx) - r, Math.max(ax, bx) + r, Math.min(az, bz) - r, Math.max(az, bz) + r);
    } else if (s.disc) put([1, s.disc[0], s.disc[1], s.r], s.disc[0] - s.r, s.disc[0] + s.r, s.disc[1] - s.r, s.disc[1] + s.r);
    else if (s.box) {
      const [ox, oz, xx, xz, L, D] = s.box, cx = [ox, ox + xx * L, ox + xx * L - xz * D, ox - xz * D], cz = [oz, oz + xz * L, oz + xz * L + xx * D, oz + xx * D];
      put([2, ox, oz, xx, xz, L, D], Math.min(...cx), Math.max(...cx), Math.min(...cz), Math.max(...cz));
    } else if (s.poly && s.poly.length > 2) { const xs = s.poly.map((v) => v[0]), zs = s.poly.map((v) => v[1]); put([3, s.poly], Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)); }
  }
  const out = new Float32Array(w * h).fill(R);
  for (let bj = 0; bj < bh; bj++) for (let bi = 0; bi < bw; bi++) {
    const list = bins[bj * bw + bi];
    if (!list.length) continue;
    const Q = list.map((n) => pieces[n]), nq = Q.length;
    const ti0 = Math.floor(bi * B / T), ti1 = Math.min(w, Math.floor((bi + 1) * B / T)), tj0 = Math.floor(bj * B / T), tj1 = Math.min(h, Math.floor((bj + 1) * B / T));
    for (let j = tj0; j < tj1; j++) {
      const z = z0 + (j + 0.5) * T;
      for (let i = ti0; i < ti1; i++) {
        const x = x0 + (i + 0.5) * T;
        let d = R;
        for (let k = 0; k < nq; k++) {
          const q = Q[k];
          let e;
          if (q[0] === 0) {                                                  // a segment, its half width r
            const px = x - q[1], pz = z - q[2], vx = q[3], vz = q[4], l2 = vx * vx + vz * vz;
            let t = l2 > 0 ? (px * vx + pz * vz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
            const dx = px - vx * t, dz = pz - vz * t; e = Math.sqrt(dx * dx + dz * dz) - q[5];
          } else if (q[0] === 1) {
            const dx = x - q[1], dz = z - q[2]; e = Math.sqrt(dx * dx + dz * dz) - q[3];
          } else if (q[0] === 2) {                                           // a rectangle: in its own frame
            const px = x - q[1], pz = z - q[2], u = px * q[3] + pz * q[4], v = -px * q[4] + pz * q[3];
            const ax = Math.abs(u - q[5] / 2) - q[5] / 2, az = Math.abs(v - q[6] / 2) - q[6] / 2, mx = ax > 0 ? ax : 0, mz = az > 0 ? az : 0;
            e = Math.sqrt(mx * mx + mz * mz) + Math.min(Math.max(ax, az), 0);
          } else {
            const p = q[1];
            let m = Infinity, inside = false;
            for (let a = 0, n = p.length, l = n - 1; a < n; l = a++) {
              const ax = p[l][0], az = p[l][1], vx = p[a][0] - ax, vz = p[a][1] - az, l2 = vx * vx + vz * vz;
              let t = l2 > 0 ? ((x - ax) * vx + (z - az) * vz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
              const dx = x - ax - vx * t, dz = z - az - vz * t, s2 = dx * dx + dz * dz;
              if (s2 < m) m = s2;
              if ((az > z) !== (p[a][1] > z) && x < ax + (z - az) * vx / vz) inside = !inside;
            }
            e = inside ? -Math.sqrt(m) : Math.sqrt(m);
          }
          if (e < d) d = e;
        }
        out[j * w + i] = d;
      }
    }
  }
  return { w, h, d: out };
}

// ---- the same for a picture of where something is (1) or not (0): signed distance in m to its edge, to a texel (the
// distance to the nearest texel on the edge: Felzenszwalb and Huttenlocher's transform, a column and a row at a time)
function maskDistance(mask, w, h) {
  const INF = (w * w + h * h) * 2, n = Math.max(w, h), f = new Float32Array(n), v = new Int32Array(n), zz = new Float32Array(n + 1);
  const pass = (g, len, stride, base) => {
    for (let q = 0, o = base; q < len; q++, o += stride) f[q] = g[o];
    let k = 0; v[0] = 0; zz[0] = -Infinity; zz[1] = Infinity;
    for (let q = 1; q < len; q++) {
      let s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
      while (s <= zz[k]) { k--; s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; zz[k] = s; zz[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0, o = base; q < len; q++, o += stride) { while (zz[k + 1] < q) k++; const p = v[k]; g[o] = (q - p) * (q - p) + f[p]; }
  };
  // (the edge: a texel inside with one of its four neighbours outside)
  const g = new Float32Array(w * h);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
    const m = mask[k], edge = m && ((i > 0 && !mask[k - 1]) || (i < w - 1 && !mask[k + 1]) || (j > 0 && !mask[k - w]) || (j < h - 1 && !mask[k + w]));
    g[k] = edge ? 0 : INF;
  }
  for (let i = 0; i < w; i++) pass(g, h, w, i);
  for (let j = 0; j < h; j++) pass(g, w, 1, j * w);
  const out = new Float32Array(w * h), T = GROUND.texel;
  for (let k = 0; k < w * h; k++) { const d = Math.sqrt(g[k]); out[k] = mask[k] ? -(d + 0.5) * T : (d - 0.5) * T; }
  return out;
}

const GLSL = /* glsl */`
uniform sampler2D uTown, uPaint, uCliffPaint, uSandPaint, uPathPaint;
uniform vec4 uTownBox;          // the map's x0, z0, x1, z1 (m)
uniform vec4 uLandRect;         // the land's own paint map: x0, z0, 1 / width, 1 / depth
uniform vec2 uTownTexel;        // a texel of the map, in its uv
uniform float uTownRange;
uniform vec3 uPaveBase, uKerb, uGrassDeep, uGrassMid, uGrassSunny, uGrassTip;
uniform vec4 uPaveCourse;       // the kit's paving: a course's height, a stone's length, its shade's spread; the joint
varying vec3 vTownWP;
varying vec3 vTownN;
${MASONRY_FN}
${PAVE_DRIFT}
// colours seen in the sun (sRGB) to what lit in the sun shows them (linear, over the page's sun and sky on level ground)
#ifdef TOWN_TONE
uniform vec3 uTownLit;          // (her picture's tone, town-tone.js: the page's light as it is now)
uniform vec3 uTownLitP;         // the same on the paving and the sand, their shade warmed (uTownShade)
uniform vec3 uTownShade;        // the sky's light in the shade multiplied by it where paved (1: as before)
uniform float uWays, uWaysBand; // how much of a way is sand (0: none, as before); m of flags along the houses' fronts
uniform vec3 uWaysSand;         // the ways' sand as she sees it in the sun (sRGB)
#define TOWN_LIT uTownLit
float tPaved = 0.0;             // (how much this pixel is paved: its shade warmed by that much)
vec3 townAlbedoP(vec3 c) { c = max(c, 0.0); return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)) / uTownLitP; }
#else
const vec3 TOWN_LIT = vec3(0.783, 0.746, 0.696);
#endif
vec3 townAlbedo(vec3 c) { c = max(c, 0.0); return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)) / TOWN_LIT; }
// the game's painterly grass (stylized-grassfield.js): a few flat tones, in long dabs that all lean the same way
float townClump(vec2 xz) { return mNoise(xz * 0.6) * 0.65 + mNoise(xz * 1.7 + 9.0) * 0.35; }
float townStroke(vec2 xz) {
  vec2 q = vec2(xz.x * 0.82 + xz.y * 0.57, -xz.x * 0.57 + xz.y * 0.82);
  return mNoise(vec2(q.x * 0.55, q.y * 1.9)) * 0.6 + mNoise(vec2(q.x * 1.5 + 5.0, q.y * 4.6)) * 0.4;
}
vec3 townDab(vec3 ground, vec3 tip, float v) {
  vec3 light = mix(ground * 1.17, tip, 0.3);
  vec3 c = ground * vec3(0.8, 0.94, 0.9);                       // deep
  c = mix(c, ground, step(0.4, v));                             // the everyday green
  c = mix(c, mix(ground, light, 0.62), step(0.52, v));          // light
  return mix(c, light, step(0.71, v));                          // sunlit accents, used sparingly
}
vec3 townGround() {
  vec3 wp = vTownWP, n = normalize(vTownN);
  vec2 xz = wp.xz;
  float px = max(length(fwidth(xz)), 1e-4);                     // m a pixel
  float nBroad = mNoise(xz * 0.025) * 0.65 + mNoise(xz * 0.09) * 0.35, nFine = mNoise(xz * 0.45);
  // ---- what is not paved: grass in dabs (far off their mean, so nothing shimmers), and as the land had them its sand,
  // its earth roads and its cliffs
  vec3 base = mix(mix(uGrassDeep, uGrassMid, smoothstep(0.30, 0.62, nBroad)), uGrassSunny, smoothstep(0.62, 0.86, nBroad) * 0.7);
  vec3 grass = mix(townDab(base, uGrassTip, townClump(xz) * 0.45 + townStroke(xz) * 0.55), base, smoothstep(0.08, 0.35, px));
  float alp = smoothstep(74.0, 118.0, wp.y + (nBroad - 0.5) * 18.0);
  grass = mix(grass, mix(vec3(0.62, 0.70, 0.72), vec3(0.88, 0.93, 0.96), smoothstep(92.0, 128.0, wp.y)), alp * 0.85);
  vec4 pm = texture2D(uPaint, clamp((xz - uLandRect.xy) * uLandRect.zw, 0.0, 1.0));
  vec3 earth = mix(texture2D(uPathPaint, xz / 4.2).rgb, texture2D(uPathPaint, mat2(0.8, -0.6, 0.6, 0.8) * xz / 6.0).rgb, 0.4) * vec3(1.06, 1.02, 0.96);
  // (a town's trodden earth: the game's path paint, quieter and a little darker beside the grey stone)
  vec3 tEarth = mix(earth, vec3(dot(earth, vec3(0.3, 0.59, 0.11))), 0.35) * vec3(0.86, 0.84, 0.82);
  float sandW = smoothstep(0.15, 0.75, pm.b + (nFine - 0.5) * 0.18);
  vec3 col = grass;
  if (sandW > 0.001) {
    vec3 sand = mix(texture2D(uSandPaint, xz / 4.1).rgb, texture2D(uSandPaint, mat2(0.8, -0.6, 0.6, 0.8) * xz / 6.3).rgb, 0.35);
    sand = mix(sand, sand * vec3(0.68, 0.64, 0.58), 1.0 - smoothstep(0.0, 0.45, wp.y));
    col = mix(col, sand, sandW);
  }
  // ---- the town's map (in from its edge a few metres, the land's own paint gives way to it)
  vec2 tuv = (xz - uTownBox.xy) / (uTownBox.zw - uTownBox.xy);
  float inT = step(0.0, tuv.x) * step(tuv.x, 1.0) * step(0.0, tuv.y) * step(tuv.y, 1.0);
  float inner = inT * smoothstep(0.0, 6.0, min(min(xz.x - uTownBox.x, uTownBox.z - xz.x), min(xz.y - uTownBox.y, uTownBox.w - xz.y)));
  vec4 tm = texture2D(uTown, tuv);
  float dP = mix(uTownRange, tm.r * 2.0 * uTownRange - uTownRange, inT);      // m to the paving's edge (< 0 on it)
  float dW = mix(uTownRange, tm.g * uTownRange, inT);                          // m to a wall's foot
  col = mix(col, earth, smoothstep(0.25, 0.75, pm.r + (nFine - 0.5) * 0.22) * (1.0 - sandW * 0.6) * (1.0 - inner));
  float gentle = smoothstep(0.80, 0.90, n.y);                   // (a way never climbs a bank: paving only where the land is gentle)
  // ---- the kit's paving (masonryAt, its cell and joint known), held to the world
  vec2 m = vec2(xz.x, -xz.y);
  float H = uPaveCourse.x, row = floor(m.y / H), L = uPaveCourse.y * (0.6 + 0.8 * mHash(vec2(row, 1.7)));
  float u = m.x + mHash(vec2(row, 9.1)) * L, cell = mHash(vec2(floor(u / L), row) + 0.37);
  vec2 f = vec2(fract(u / L) * L, fract(m.y / H) * H);
  float e0 = min(min(f.x, L - f.x), min(f.y, H - f.y)), jw = uPaveCourse.w;
  float joint = (1.0 - smoothstep(jw * 0.35, jw, e0)) * (1.0 - smoothstep(jw * 0.5, jw * 2.2, px));
  vec3 pBase = paveDrift(m, uPaveBase), plain = masonryAt(m, pBase, uPaveCourse.xyz, jw), pave = plain;      // (plain: as laid)
  float aa = max(px * 0.7, 0.025);
  float wob = (mNoise(xz * 0.9) - 0.5) * 0.35 + (mNoise(xz * 3.1) - 0.5) * 0.12;      // (an edge laid by hand, not ruled)
  vec3 under = townAlbedo(col);                                  // what lies where there is no paving
#ifdef TOWN_TONE
  // her picture's streets (town-tone.js): a way trodden sand down its middle, its flags only along the houses' fronts
  // (uWaysBand m out from a wall's foot, ragged: a stone laid whole or not at all, by its middle); the open places
  // (squares, the plaza, the courts: the map's B) flagged throughout
  if (uWays > 0.0) {
    vec2 mw = vec2((floor(u / L) + 0.5) * L - mHash(vec2(row, 9.1)) * L, (row + 0.5) * H), xw = vec2(mw.x, -mw.y);
    vec4 tw = texture2D(uTown, (xw - uTownBox.xy) / (uTownBox.zw - uTownBox.xy));
    float dw = mix(uTownRange, tw.g * uTownRange, inT);
    float band = uWaysBand + (cell - 0.5) * 0.6 + (mNoise(xw * 0.35) - 0.5) * 0.4;
    float flag = max(step(dw, band), step(0.5, tw.b * inT));
    // the sand: the game's path brush, its strokes kept, in her picture's sand; a little dust where it meets the flags
    vec3 pm0 = textureLod(uPathPaint, vec2(0.5), 14.0).rgb;
    float lr = dot(earth, vec3(0.299, 0.587, 0.114)) / max(dot(pm0, vec3(0.299, 0.587, 0.114)), 0.02);
    vec3 sand = uWaysSand * clamp(mix(1.0, lr, 0.85), 0.55, 1.35) * (1.0 + 0.10 * (nBroad - 0.5));
    sand *= 1.0 - 0.08 * (1.0 - smoothstep(band, band + 0.9, dW));
    pave = mix(pave, townAlbedoP(sand), (1.0 - flag) * uWays);
  }
#endif
  float W = 0.0;
#if TOWN_EDGE != 1
  // (the stone this pixel is part of, by its middle: a stone at the edge is laid whole or not at all, so the edge runs
  // round the stones)
  vec2 mc = vec2((floor(u / L) + 0.5) * L - mHash(vec2(row, 9.1)) * L, (row + 0.5) * H), xzc = vec2(mc.x, -mc.y);
  float ec = mix(uTownRange, texture2D(uTown, (xzc - uTownBox.xy) / (uTownBox.zw - uTownBox.xy)).r * 2.0 * uTownRange - uTownRange, inT)
           + (mNoise(xzc * 0.9) - 0.5) * 0.35 + (mNoise(xzc * 3.1) - 0.5) * 0.12;
#endif
#if TOWN_EDGE == 0
  // grass in the joints: toward the edge stones go missing and grass fills the gaps between them
  W = step(ec, 0.0) * step(smoothstep(-1.3, 0.0, ec) * 0.6, cell);
  pave = mix(pave, townAlbedo(grass) * 0.92, joint * smoothstep(-1.3, 0.0, dP + wob) * 0.9);
#elif TOWN_EDGE == 1
  // a kerb: a row of long dressed stones along the edge, a gutter inside it, a thin line of earth at its foot
  float e = dP;
  vec2 g = vec2(texture2D(uTown, tuv + vec2(uTownTexel.x, 0.0)).r - texture2D(uTown, tuv - vec2(uTownTexel.x, 0.0)).r,
                texture2D(uTown, tuv + vec2(0.0, uTownTexel.y)).r - texture2D(uTown, tuv - vec2(0.0, uTownTexel.y)).r);
  // (deep in the paving the map is flat, g is (0, 0) and atan(0, 0) is NaN on the iPhone's GPU: through the mixes below
  // that NaN blacked out whole patches of the paving; there is no kerb there, so any direction does)
  g = dot(g, g) > 1e-10 ? g : vec2(1.0, 0.0);
  float ang = floor(atan(g.y, g.x) / 0.0873 + 0.5) * 0.0873;   // (its run in steps of 5 degrees: a kerb is straight stones)
  vec2 tang = vec2(-sin(ang), cos(ang));
  float along = dot(xz - floor(xz / 24.0) * 24.0, tang), kL = 0.9, kf = fract(along / kL) * kL;
  float kj = (1.0 - smoothstep(0.012, 0.03, min(kf, kL - kf))) * (1.0 - smoothstep(0.02, 0.08, px));
  vec3 kerb = uKerb * (1.0 + 0.12 * (mHash(vec2(floor(along / kL), ang * 7.0)) - 0.5)) * (0.95 + 0.08 * mNoise(xz * 1.3));
  kerb = mix(kerb, uKerb * 0.72, kj * 0.6) * (1.0 + 0.08 * smoothstep(-0.12, -0.03, e));
  float inK = smoothstep(-0.34 - aa, -0.34 + aa, e), gut = smoothstep(-0.44 - aa, -0.44 + aa, e) * (1.0 - inK);
  pave = mix(mix(pave, kerb, inK), pBase * 0.6, gut * 0.85);
  W = 1.0 - smoothstep(-aa, aa, e);
  under = mix(under, townAlbedo(tEarth) * 0.85, smoothstep(0.0, 0.04, e) * (1.0 - smoothstep(0.1, 0.32, e + wob * 0.3)));
#else
  // earth: toward the edge stones go missing over bare earth, and the earth runs on a little way, ragged, into the grass
  float e = dP + wob;
  W = step(ec, 0.0) * step(smoothstep(-0.9, 0.0, ec) * 0.65, cell);
  pave = mix(pave, townAlbedo(tEarth), joint * smoothstep(-0.9, 0.0, e) * 0.8);
  under = mix(under, townAlbedo(tEarth), (1.0 - smoothstep(0.05, 1.1, e + (mNoise(xz * 1.7) - 0.5) * 0.6)) * gentle);
#endif
  W *= inner;                                                    // (the town's map holds the land's slope already: GROUND.steep)
#ifdef TOWN_TONE
  tPaved = W;
#endif
  // outside the town: the land's own paved roads, in the same paving as laid (no edge of the town's)
  float Wold = smoothstep(0.25, 0.75, pm.g + (nFine - 0.5) * 0.12) * (1.0 - inner) * gentle;
  vec3 a = mix(mix(under, plain, Wold), pave, W);
  // the cliffs, as the land had them
  float cliffW = 1.0 - smoothstep(0.56, 0.78, n.y + (nFine - 0.5) * 0.10);
  if (cliffW > 0.001) {
    vec2 pw = pow(abs(n.xz), vec2(4.0)); pw /= max(pw.x + pw.y, 1e-4);
    vec3 cliff = texture2D(uCliffPaint, wp.zy * vec2(0.14, 0.20)).rgb * pw.x + texture2D(uCliffPaint, wp.xy * vec2(0.14, 0.20)).rgb * pw.y;
    a = mix(a, townAlbedo(cliff), cliffW);
  }
  // the grime of a wall's foot: the houses stand in the ground, not on it
  float grime = (1.0 - smoothstep(0.0, 0.85, dW + (mNoise(xz * 2.3) - 0.5) * 0.25)) * 0.3 * inT;
  return a * (1.0 - grime) * mix(vec3(1.0), vec3(0.93, 0.96, 0.9), grime);
}
`;

export function createTownGround({ rect, paved, sloped = [], walls, areas = [], edge = 'grass', land, heightAt, tone = false, open = null }) {
  const R = GROUND.range, T = GROUND.texel, P = distanceMap(rect, paved), Wm = distanceMap(rect, walls, GROUND.wallRange);
  const S = sloped.length ? distanceMap(rect, sloped) : null;
  const O = tone && open && open.length ? distanceMap(rect, open, 1) : null;      // (her picture's tone: the open places)
  const { w, h } = P, data = new Uint8Array(w * h * 4);
  // the land's height at every texel (its slope from them: nothing paved up a bank)
  const Hg = new Float32Array(w * h);
  for (let j = 0, k = 0; j < h; j++) { const z = rect[2] + (j + 0.5) * T; for (let i = 0; i < w; i++, k++) Hg[k] = heightAt(rect[0] + (i + 0.5) * T, z); }
  // the built-up quarters paved throughout, each on its own level (a town's open ground between its houses is stone, not
  // lawn; its banks, gardens and the land outside the quarters keep their grass)
  if (areas.length) {
    const mask = new Uint8Array(w * h), Ar = Float64Array.from(areas.flatMap((a) => [...a.box, a.level[0] - 0.3, a.level[1] + 0.3])), na = areas.length;
    for (let j = 0, k = 0; j < h; j++) {
      const z = rect[2] + (j + 0.5) * T;
      for (let i = 0; i < w; i++, k++) {
        const x = rect[0] + (i + 0.5) * T, y = Hg[k];
        for (let a = 0; a < na * 6; a += 6) if (x >= Ar[a] && x <= Ar[a + 1] && z >= Ar[a + 2] && z <= Ar[a + 3] && y >= Ar[a + 4] && y <= Ar[a + 5]) { mask[k] = 1; break; }
      }
    }
    const A = maskDistance(mask, w, h);
    for (let k = 0; k < w * h; k++) if (A[k] < P.d[k]) P.d[k] = A[k];
  }
  for (let j = 0, k = 0; j < h; j++) {
    for (let i = 0; i < w; i++, k++) {
      const dw = Wm.d[k], gx = Hg[k + (i < w - 1 ? 1 : 0)] - Hg[k - (i > 0 ? 1 : 0)], gz = Hg[k + (j < h - 1 ? w : 0)] - Hg[k - (j > 0 ? w : 0)];
      // paved: the ways' shapes, and a little apron round every house and wall (the slips between houses, a wall's foot:
      // no grass edge drawn there); never up a bank: past GROUND.steep the paving ends, by the land's own slope (smooth,
      // not the land's triangles)
      const s = Math.sqrt(gx * gx + gz * gz) / (2 * T), dp = Math.min(Math.max(Math.min(P.d[k], dw - GROUND.apron), (s - GROUND.steep) * 6), S ? S.d[k] : R);
      data[k * 4] = Math.round(Math.min(1, Math.max(0, (dp + R) / (2 * R))) * 255);
      data[k * 4 + 1] = Math.round(Math.min(1, Math.max(0, dw / R)) * 255);
      if (O) data[k * 4 + 2] = Math.round(Math.min(1, Math.max(0, 0.5 - O.d[k] / 2)) * 255);
      data[k * 4 + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.generateMipmaps = true;
  texture.needsUpdate = true;

  const [x0, x1, z0, z1] = rect, LU = land.uniforms;
  const uniforms = {
    uTown: { value: texture }, uTownBox: { value: new THREE.Vector4(x0, z0, x0 + w * GROUND.texel, z0 + h * GROUND.texel) },
    uTownTexel: { value: new THREE.Vector2(1 / w, 1 / h) }, uTownRange: { value: R },
    uPaint: LU.uPaint, uLandRect: LU.uLandRect, uCliffPaint: LU.uCliffPaint, uSandPaint: LU.uSandPaint, uPathPaint: LU.uPathPaint,
    uPaveBase: { value: new THREE.Color(STONES.paving.color) }, uPaveCourse: { value: new THREE.Vector4(...STONES.paving.course, STONES.paving.joint) },
    uKerb: { value: new THREE.Color(GROUND.kerb) },
    // (sRGB as she sees them in the sun: townAlbedo turns them into what is lit)
    uGrassDeep: { value: new THREE.Color().setHex(GROUND.grass.deep, THREE.NoColorSpace) }, uGrassMid: { value: new THREE.Color().setHex(GROUND.grass.mid, THREE.NoColorSpace) },
    uGrassSunny: { value: new THREE.Color().setHex(GROUND.grass.sunny, THREE.NoColorSpace) }, uGrassTip: { value: new THREE.Color().setHex(GROUND.grass.tip, THREE.NoColorSpace) },
  };
  if (tone) Object.assign(uniforms, {
    uTownLit: { value: new THREE.Vector3(0.783, 0.746, 0.696) }, uTownLitP: { value: new THREE.Vector3(0.783, 0.746, 0.696) },
    uTownShade: { value: new THREE.Vector3(1, 1, 1) },
    uWays: { value: 0 }, uWaysBand: { value: 1.5 }, uWaysSand: { value: new THREE.Color().setHex(0xc7b793, THREE.NoColorSpace) },
  });
  const EDGE = GROUND.edges[edge] ?? 0;
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff });
  material.name = 'town-ground';
  // (the land a hair behind whatever lies flush on it: the stone bridge's deck runs onto the land at exactly its height,
  // and the two drew over each other by turns, flickering on the iPhone: "ภาพ มัน กระพริบ ตรง สะพาน นอกเมือง")
  material.polygonOffset = true; material.polygonOffsetFactor = 1; material.polygonOffsetUnits = 2;
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = 'varying vec3 vTownWP;\nvarying vec3 vTownN;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n  vTownWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vTownN = normalize(mat3(modelMatrix) * objectNormal);');
    let fs = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = townGround();');
    if (tone) fs = fs.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse *= mix(vec3(1.0), uTownShade, tPaved);');
    sh.fragmentShader = `#define TOWN_EDGE ${EDGE}\n` + (tone ? '#define TOWN_TONE\n' : '') + GLSL + fs;
  };
  material.customProgramCacheKey = () => `town-ground-${EDGE}${tone ? '-tone' : ''}`;

  // (read back from the map itself: nothing else is kept once it is made)
  const at = (x, z, c) => {
    const i = Math.floor((x - x0) / GROUND.texel), j = Math.floor((z - z0) / GROUND.texel);
    return i < 0 || j < 0 || i >= w || j >= h ? 255 : data[(j * w + i) * 4 + c];
  };
  return {
    material, texture, size: [w, h], rect: [x0, x0 + w * GROUND.texel, z0, z0 + h * GROUND.texel],
    pavedAt: (x, z) => at(x, z, 0) / 255 * 2 * R - R,
    wallAt: (x, z) => at(x, z, 1) / 255 * R,
    tone: tone ? {
      lit: uniforms.uTownLit.value, litPaved: uniforms.uTownLitP.value, shade: uniforms.uTownShade.value,
      ways: uniforms.uWays, band: uniforms.uWaysBand, sand: uniforms.uWaysSand.value,
      pave: uniforms.uPaveBase.value, kerb: uniforms.uKerb.value,
    } : null,
    // (with tone: where a way is sand rather than flags, for her steps' sound; as the map has it, a stone's edge aside)
    sandAt: (x, z) => !!tone && at(x, z, 0) < 128 && at(x, z, 2) < 128 && at(x, z, 1) / 255 * R > uniforms.uWaysBand.value + 0.25,
    dispose() { texture.dispose(); material.dispose(); },
  };
}
