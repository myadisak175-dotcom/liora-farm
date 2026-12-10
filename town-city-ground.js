// town-city-ground.js
// The town's ground as ONE surface (town-city.html?ground=1). The user, 10 Dec 2026, of three pictures of the town (a
// slit across the walk on a bank's wall, grass coming up through a lane's paving, the plaza's grey paving meeting the
// cream road up the bank at a toothed edge): "มา ไล่เก็บงาน ทางเดิน งาน พื้น ที่มัน ประกอบไม่ เรียบ ดี กว่า ค่ะ อาจจะ ต้อง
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
//   const g = createTownGround({ rect, paved, walls, edge, land })
//     rect   [x0, x1, z0, z1]: the town (m); the map is a texel every GROUND.texel m over it
//     paved  shapes paved: { line: [[x, z] …], r } (a way, r its half width), { disc: [x, z], r }, { poly: [[x, z] …] }
//     walls  shapes stood on it: houses' feet ({ poly }), walls ({ line, r }: half the thickness at its foot)
//     edge   'grass' | 'kerb' | 'earth': where the paving meets grass (her three to try: ?edge=)
//     land   the metropolis's land material (metropolis-world.js): its paint, cliff, sand and earth pictures are taken
//   g.material        the land's material in their place (MeshLambertMaterial; the land's pieces receive shadows already)
//   g.pavedAt(x, z)   m to the paving's edge, < 0 on it (a house's foot counts as paved: it is the edge's other side)
//   g.wallAt(x, z)    m to the nearest wall's foot (0 under one; GROUND.range and more: none near)
//   g.texture, g.size ([w, h] texels), g.dispose()
// The map: R the paving's distance (signed, ±range m), G the walls' (0..range m); made in about a tenth of a second.

import * as THREE from 'three';
import { MASONRY_FN, STONES } from './town-wall-kit.js';

export const GROUND = {
  texel: 0.5,                 // m a texel of the map
  range: 4,                   // m: the distances the map holds (beyond: "far")
  bin: 8,                     // m: the squares the shapes are sorted into while the map is made
  // the game's grass (stylized-grassfield.js, GROUND_COLORS and GRASS_TIP): seen in the sun as these
  grass: { deep: 0x6f9a3c, mid: 0x86ae42, sunny: 0xa2c44c, tip: 0xc6e26c },
  kerb: STONES.dressing.color,          // the kerb's stone: the kit's dressed stone
  edges: { grass: 0, kerb: 1, earth: 2 },
};

// ---- the map: signed distance to the union of the shapes, each texel's own (exact where it matters: by the edges)
function distanceMap(rect, shapes, { signed }) {
  const [x0, x1, z0, z1] = rect, T = GROUND.texel, R = GROUND.range, B = GROUND.bin;
  const w = Math.ceil((x1 - x0) / T), h = Math.ceil((z1 - z0) / T), bw = Math.ceil((x1 - x0) / B), bh = Math.ceil((z1 - z0) / B);
  const segs = [], discs = [], polys = [];
  for (const s of shapes) {
    if (s.line) for (let i = 0; i + 1 < s.line.length; i++) segs.push([s.line[i][0], s.line[i][1], s.line[i + 1][0], s.line[i + 1][1], s.r]);
    else if (s.disc) discs.push([s.disc[0], s.disc[1], s.r]);
    else if (s.poly && s.poly.length > 2) polys.push(s.poly);
  }
  // (each piece in every bin its box, grown by the range, touches)
  const bins = Array.from({ length: bw * bh }, () => ({ s: [], d: [], p: [] }));
  const put = (ax, bx, az, bz, list, item) => {
    const i0 = Math.max(0, Math.floor((ax - R - x0) / B)), i1 = Math.min(bw - 1, Math.floor((bx + R - x0) / B));
    const j0 = Math.max(0, Math.floor((az - R - z0) / B)), j1 = Math.min(bh - 1, Math.floor((bz + R - z0) / B));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) bins[j * bw + i][list].push(item);
  };
  for (const q of segs) put(Math.min(q[0], q[2]) - q[4], Math.max(q[0], q[2]) + q[4], Math.min(q[1], q[3]) - q[4], Math.max(q[1], q[3]) + q[4], 's', q);
  for (const q of discs) put(q[0] - q[2], q[0] + q[2], q[1] - q[2], q[1] + q[2], 'd', q);
  for (const p of polys) { const xs = p.map((v) => v[0]), zs = p.map((v) => v[1]); put(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), 'p', p); }
  const out = new Float32Array(w * h).fill(R);
  for (let bj = 0; bj < bh; bj++) for (let bi = 0; bi < bw; bi++) {
    const b = bins[bj * bw + bi];
    if (!b.s.length && !b.d.length && !b.p.length) continue;
    const ti0 = Math.floor(bi * B / T), ti1 = Math.min(w, Math.floor((bi + 1) * B / T)), tj0 = Math.floor(bj * B / T), tj1 = Math.min(h, Math.floor((bj + 1) * B / T));
    for (let j = tj0; j < tj1; j++) {
      const z = z0 + (j + 0.5) * T;
      for (let i = ti0; i < ti1; i++) {
        const x = x0 + (i + 0.5) * T;
        let d = R;
        for (const [ax, az, bx, bz, r] of b.s) {
          const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
          const t = l2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * vx + (z - az) * vz) / l2)) : 0;
          const dx = x - ax - vx * t, dz = z - az - vz * t, e = Math.sqrt(dx * dx + dz * dz) - r;
          if (e < d) d = e;
        }
        for (const [cx, cz, r] of b.d) { const e = Math.hypot(x - cx, z - cz) - r; if (e < d) d = e; }
        for (const p of b.p) {
          let m = Infinity, inside = false;
          for (let k = 0, n = p.length, l = n - 1; k < n; l = k++) {
            const [ax, az] = p[l], [bx, bz] = p[k], vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
            const t = l2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * vx + (z - az) * vz) / l2)) : 0;
            const dx = x - ax - vx * t, dz = z - az - vz * t, e = dx * dx + dz * dz;
            if (e < m) m = e;
            if ((az > z) !== (bz > z) && x < ax + (z - az) * vx / vz) inside = !inside;
          }
          const e = inside ? -Math.sqrt(m) : Math.sqrt(m);
          if (e < d) d = e;
        }
        out[j * w + i] = d;
      }
    }
  }
  if (!signed) for (let k = 0; k < out.length; k++) if (out[k] < 0) out[k] = 0;
  return { w, h, d: out };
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
// colours seen in the sun (sRGB) to what lit in the sun shows them (linear, over the page's sun and sky on level ground)
const vec3 TOWN_LIT = vec3(0.783, 0.746, 0.696);
vec3 townAlbedo(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)) / TOWN_LIT; }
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
  vec3 pave = masonryAt(m, uPaveBase, uPaveCourse.xyz, jw);
  float aa = max(px * 0.7, 0.025);
  float wob = (mNoise(xz * 0.9) - 0.5) * 0.35 + (mNoise(xz * 3.1) - 0.5) * 0.12;      // (an edge laid by hand, not ruled)
  vec3 under = townAlbedo(col);                                  // what lies where there is no paving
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
  float ang = floor(atan(g.y, g.x) / 0.0873 + 0.5) * 0.0873;   // (its run in steps of 5 degrees: a kerb is straight stones)
  vec2 tang = vec2(-sin(ang), cos(ang));
  float along = dot(xz - floor(xz / 24.0) * 24.0, tang), kL = 0.9, kf = fract(along / kL) * kL;
  float kj = (1.0 - smoothstep(0.012, 0.03, min(kf, kL - kf))) * (1.0 - smoothstep(0.02, 0.08, px));
  vec3 kerb = uKerb * (1.0 + 0.12 * (mHash(vec2(floor(along / kL), ang * 7.0)) - 0.5)) * (0.95 + 0.08 * mNoise(xz * 1.3));
  kerb = mix(kerb, uKerb * 0.72, kj * 0.6) * (1.0 + 0.08 * smoothstep(-0.12, -0.03, e));
  float inK = smoothstep(-0.34 - aa, -0.34 + aa, e), gut = smoothstep(-0.44 - aa, -0.44 + aa, e) * (1.0 - inK);
  pave = mix(mix(pave, kerb, inK), uPaveBase * 0.6, gut * 0.85);
  W = 1.0 - smoothstep(-aa, aa, e);
  under = mix(under, townAlbedo(earth) * 0.85, smoothstep(0.0, 0.04, e) * (1.0 - smoothstep(0.1, 0.32, e + wob * 0.3)));
#else
  // earth: toward the edge stones go missing over bare earth, and the earth runs on a little way, ragged, into the grass
  float e = dP + wob;
  W = step(ec, 0.0) * step(smoothstep(-0.9, 0.0, ec) * 0.65, cell);
  pave = mix(pave, townAlbedo(earth), joint * smoothstep(-0.9, 0.0, e) * 0.8);
  under = mix(under, townAlbedo(earth), (1.0 - smoothstep(0.05, 1.5, e + (mNoise(xz * 1.7) - 0.5) * 0.7)) * gentle);
#endif
  W *= gentle * inner;
  // outside the town: the land's own paved roads, in the same paving
  W = max(W, smoothstep(0.25, 0.75, pm.g + (nFine - 0.5) * 0.12) * (1.0 - inner) * gentle);
  vec3 a = mix(under, pave, W);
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

export function createTownGround({ rect, paved, walls, edge = 'grass', land }) {
  const R = GROUND.range, P = distanceMap(rect, paved, { signed: true }), Wm = distanceMap(rect, walls, { signed: true });
  const { w, h } = P, data = new Uint8Array(w * h * 4);
  for (let k = 0; k < w * h; k++) {
    const dw = Wm.d[k], dp = Math.min(P.d[k], dw);                // (a house's foot is paving's other side: no edge drawn under it)
    data[k * 4] = Math.round(Math.min(1, Math.max(0, (dp + R) / (2 * R))) * 255);
    data[k * 4 + 1] = Math.round(Math.min(1, Math.max(0, dw / R)) * 255);
    data[k * 4 + 3] = 255;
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
  const EDGE = GROUND.edges[edge] ?? 0;
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff });
  material.name = 'town-ground';
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = 'varying vec3 vTownWP;\nvarying vec3 vTownN;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n  vTownWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vTownN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = `#define TOWN_EDGE ${EDGE}\n` + GLSL + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = townGround();');
  };
  material.customProgramCacheKey = () => `town-ground-${EDGE}`;

  const at = (arr, x, z, far) => {
    const i = Math.floor((x - x0) / GROUND.texel), j = Math.floor((z - z0) / GROUND.texel);
    return i < 0 || j < 0 || i >= w || j >= h ? far : arr[j * w + i];
  };
  return {
    material, texture, size: [w, h], rect: [x0, x0 + w * GROUND.texel, z0, z0 + h * GROUND.texel],
    pavedAt: (x, z) => Math.min(at(P.d, x, z, R), at(Wm.d, x, z, R)),
    wallAt: (x, z) => Math.max(0, at(Wm.d, x, z, R)),
    dispose() { texture.dispose(); material.dispose(); },
  };
}
