// town-textures.js
// Her textures for the town, on the town's own materials, drawn by town-merged.js's one material, on a page that asks
// for them (town-city.html?tex=1, or ?roof=1 as first): "Texture เดี๋ยว เรา ทำเอง" (10 Dec 2026). Each set is made ready
// by tools/make-town-texture.py into assets/town/SET/ (her maps kept in tools/textures/SET/); light, as she asked of the
// first ("ไม่ต้อง 4K … เอา เบาๆ แต่ ยังดู สวย พอ"): the colour at 2048 where it is seen near and big, 1024 for small pieces.
//
//   roof      her clay roof tiles (11 Dec 2026) on tileRed, tileOrange, tileOchre, tileBrown (slate, shingles as before)
//   stone     her rubble (12 Dec 2026, her pick: "กำแพงเมือง ป้อม กำแพงกันดิน") on `wallStone`: the town page's walls
//             and towers and gates, the castle, the bridges, the harbour's quays, the banks' walls (their sets draw their
//             `stone` so: town-city-world.js WALL_SETS). The houses' and every other building's stone as it was
//   dressing  her dressed blocks on `dressing` ("ขอบหิน มุมตึก ซุ้มประตู"): quoins, sills, copings, cordons, the arches'
//   door      her planks banded with iron on `doorWood` ("ประตูบ้านและร้าน"): the houses' and shops' doors (and the
//             cathedral's); the house kit's two iron straps left off (her picture has bands of its own: HOUSE_TEX)
//   boards    her upright boards on `boards` ("ผนังไม้คอกม้า โรงเก็บของ"): the inn's stable, the smithy's sheds
//
//   await enableTextures(renderer)    before the town is built: TEX.on, the house kit's switches, the pictures loaded
//   TEX.sets[name].tune[k].value      each set's sliders (SETS below); TEX.apply(name) after one moves
//   TEX.textures                      every picture (the page sends them to the GPU behind its loader: initTexture)
//   texShader(shader, { INDEX })      town-merged.js's hook into its material's shader
//
// How a textured pixel is drawn (every derivative taken before any branch; textureGrad inside it):
//   - the face's own frame: level along it, up it (from its normal); which of the kit's u and v runs level and which
//     way each goes, from the derivatives. The picture's up is always up the face, its right always along it (a door's
//     uv, turned for its old pattern, is turned back; nothing is drawn mirrored).
//   - `size` m a piece (a tile, a row of stones, a plank): `across` of them in the picture. A roof's eave starts on the
//     outline under a row of lips; each house's roof at its own place along its eaves (the house kit shifts its u).
//   - parallax from her height map (roof and wall stone: 4 to 8 steps, near her only, gone by 30 m); the normal map;
//     the gaps shaded from the height (cavity); each piece's colour evened or made to differ (tileVar, sets with
//     pieces); colour: brightness, saturation, a hue tilt, contrast (on the square root of the linear colour, as CSS
//     turns sRGB); her colour part of the way toward the kit's own (vary: the roof's four kinds of clay each toward
//     its red, orange, ochre, brown).

import * as THREE from 'three';
import { STONES } from './town-wall-kit.js';
import { HOUSE_TEX } from './town-houses-kit.js';

const BASE = './assets/town/';
const COMMON = { on: 1, bright: 1, sat: 1, hue: 0, contrast: 1, vary: 1, bump: 1, cavity: 0.3 };
// each set: its folder, its name in the tool, the kit's materials it is drawn on, how many pieces its picture holds
// along what `size` measures, what it has (parallax, each piece's colour, the roof's kinds), its sliders' defaults.
// vary: how far her picture's colour goes toward the kit's own (the game's colours: her stone and boards are darker
// than the town's; 1 her picture's average is the kit's, its stones and grain kept); the roof's four kinds of clay
// each toward its own, so it is how much one house's roof differs from the next
export const SETS = {
  roof: {
    dir: 'roof-clay', label: 'หลังคา', kinds: ['tileRed', 'tileOrange', 'tileOchre', 'tileBrown'], across: 12, pom: true, tiles: true,
    key: 'liora-roof-clay', sizeLabel: 'ขนาดกระเบื้อง (เมตร)', pieceLabel: 'สีต่างกันแต่ละแผ่น (0 = เหมือนกันหมด)',
    tune: { ...COMMON, size: 0.28, vary: 0.5, tileVar: 1, depth: 0.03, cavity: 0.35 },
  },
  stone: {
    dir: 'wall-stone', label: 'หินกำแพง', kinds: ['wallStone'], across: 20, pom: true, tiles: true,
    key: 'liora-tex-wall-stone', sizeLabel: 'ความสูงแถวหิน (เมตร)', pieceLabel: 'สีต่างกันแต่ละก้อน (0 = เหมือนกันหมด)',
    tune: { ...COMMON, size: 0.35, tileVar: 1, depth: 0.04 },
  },
  dressing: {
    dir: 'dressed-stone', label: 'หินขอบ', kinds: ['dressing'], across: 12,
    key: 'liora-tex-dressed-stone', sizeLabel: 'ความสูงก้อนหิน (เมตร)',
    tune: { ...COMMON, size: 0.3 },
  },
  door: {
    dir: 'door-planks', label: 'ประตู', kinds: ['doorWood'], across: 16,
    key: 'liora-tex-door-planks', sizeLabel: 'ความกว้างแผ่นไม้ (เมตร)',
    tune: { ...COMMON, size: 0.16 },
  },
  boards: {
    dir: 'stable-boards', label: 'ไม้คอกม้า', kinds: ['boards'], across: 12,
    key: 'liora-tex-stable-boards', sizeLabel: 'ความกว้างแผ่นไม้ (เมตร)',
    tune: { ...COMMON, size: 0.22 },
  },
};
const NAMES = Object.keys(SETS);                                   // (a set's number in the shader: its place here)
// colour matrices: the roof's four kinds, then one for each other set
const MAT_OF = {};
{ let m = 0; for (const n of NAMES) { MAT_OF[n] = m; m += SETS[n].kinds.length; } }
const MATS = NAMES.reduce((a, n) => a + SETS[n].kinds.length, 0);

export const TEX = {
  on: false,
  sets: Object.fromEntries(NAMES.map((n) => [n, {
    ...SETS[n],
    tune: Object.fromEntries(Object.entries(SETS[n].tune).map(([k, v]) => [k, { value: v }])),
    defaults: { ...SETS[n].tune },
    mean: new THREE.Vector3(0.28, 0.14, 0.08),
  }])),
  textures: [],
  uniforms: {
    uTxA: { value: NAMES.map(() => new THREE.Vector4(1, 0, 1, 1)) },     // period (m), eave start, tileVar, bump
    uTxB: { value: NAMES.map(() => new THREE.Vector4(0, 0.3, 1, 0)) },   // depth (m), cavity, contrast, on
    uTxMean: { value: NAMES.map(() => new THREE.Vector3(0.28, 0.14, 0.08)) },
    uTxMat: { value: Array.from({ length: MATS }, () => new THREE.Matrix3()) },
  },
  apply,
};
NAMES.forEach((n, i) => {
  TEX.uniforms[`uTx${i}Col`] = { value: null };
  TEX.uniforms[`uTx${i}NH`] = { value: null };
  if (SETS[n].tiles) TEX.uniforms[`uTx${i}Tiles`] = { value: null };
});

// colour matrices: saturation and a hue turn that keep the luminance (the CSS filter matrices), used as CSS uses them, on
// colours near to what the eye sees (the shader turns its colour with them on the square root of the linear one: a hue
// turned on the linear colour went pink toward red)
const LR = 0.2126, LG = 0.7152, LB = 0.0722;
function hueSat(deg, sat, bright) {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const H = [
    [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928],
    [0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283],
    [0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072],
  ];
  const S = [
    [LR + (1 - LR) * sat, LG - LG * sat, LB - LB * sat],
    [LR - LR * sat, LG + (1 - LG) * sat, LB - LB * sat],
    [LR - LR * sat, LG - LG * sat, LB + (1 - LB) * sat],
  ];
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) M[i][j] += S[i][k] * H[k][j];
  return M.map((row) => row.map((v) => v * bright));
}

// one set's (or every set's) sliders into the shader's uniforms
function apply(name = null) {
  for (const n of name ? [name] : NAMES) {
    const i = NAMES.indexOf(n), set = TEX.sets[n], t = set.tune, u = TEX.uniforms;
    u.uTxA.value[i].set(set.across * t.size.value, set.v0 || 0, t.tileVar ? t.tileVar.value : 1, t.bump.value);
    u.uTxB.value[i].set(t.depth ? t.depth.value : 0, t.cavity.value, t.contrast.value, t.on.value > 0.5 ? 1 : 0);
    u.uTxMean.value[i].copy(set.mean);
    // each kind (the roof's four): her colours moved `vary` of the way toward its own (a gain on each channel, linear),
    // then the sliders' colour; all of it on the square root of the linear colour (the gains and brightness as roots)
    const v = t.vary.value, m = set.mean, G = hueSat(t.hue.value, t.sat.value, Math.sqrt(t.bright.value));
    set.kinds.forEach((k, j) => {
      const c = new THREE.Color(STONES[k].color);
      const g = [1 - v + v * c.r / m.x, 1 - v + v * c.g / m.y, 1 - v + v * c.b / m.z].map(Math.sqrt);
      const M = G.map((row) => row.map((x, jj) => x * g[jj]));
      u.uTxMat.value[MAT_OF[n] + j].set(M[0][0], M[0][1], M[0][2], M[1][0], M[1][1], M[1][2], M[2][0], M[2][1], M[2][2]);
    });
  }
}
apply();

// ---- the pictures
async function picture(url, srgb, aniso) {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode();                                                     // (decoded off the page's thread)
  const t = new THREE.Texture(img);
  t.flipY = false;                                                        // (the shader reads the picture top row first)
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso;                                                   // (walls and roofs are seen aslant: keep them sharp)
  t.needsUpdate = true;
  return t;
}

export async function enableTextures(renderer) {
  TEX.on = true;
  Object.assign(HOUSE_TEX, { roofShift: true, noStraps: true });
  const aniso = renderer.capabilities.getMaxAnisotropy();
  await Promise.all(NAMES.map(async (n, i) => {
    const set = TEX.sets[n], dir = BASE + set.dir + '/';
    const meta = await (await fetch(dir + set.dir + '.json', { cache: 'no-cache' })).json();
    const [col, nh, tiles] = await Promise.all([
      picture(dir + meta.colour + '?v=1', true, aniso),
      picture(dir + meta.relief + '?v=1', false, aniso),
      set.tiles ? picture(dir + meta.tile_means + '?v=1', true, 1) : null,
    ]);
    const u = TEX.uniforms;
    u[`uTx${i}Col`].value = col; u[`uTx${i}NH`].value = nh;
    if (tiles) u[`uTx${i}Tiles`].value = tiles;
    set.mean.set(...meta.mean_linear);
    set.v0 = meta.eave_v0 || 0;
    TEX.textures.push(col, nh, ...(tiles ? [tiles] : []));
  }));
  apply();
  return TEX;
}

// ---- the shader (town-merged.js's material)
const PARS = () => /* glsl */`
${NAMES.map((n, i) => `uniform sampler2D uTx${i}Col, uTx${i}NH${SETS[n].tiles ? `, uTx${i}Tiles` : ''};`).join('\n')}
uniform vec4 uTxA[${NAMES.length}], uTxB[${NAMES.length}];
uniform vec3 uTxMean[${NAMES.length}];
uniform mat3 uTxMat[${MATS}];
vec3 txN = vec3(0.0, 0.0, 1.0);
mat3 txTBN;
bool txHit = false;
// one set's pixel: t its place in the picture, gx gy its gradients, Vt the eye's way in the face's frame; its colour,
// and its normal in that frame (nOut)
vec3 txDraw(sampler2D col, sampler2D nh, sampler2D tiles, bool hasTiles, bool pom, vec4 A, vec4 B, vec3 mean, mat3 M,
            vec2 t, vec2 gx, vec2 gy, vec3 Vt, float dist, out vec3 nOut) {
  float dep = pom ? B.x * (1.0 - smoothstep(18.0, 30.0, dist)) : 0.0;
  if (dep > 1e-4 && Vt.z > 0.06) {                       // parallax, near her only: what stands out stands over what is behind
    float layers = mix(8.0, 4.0, clamp(Vt.z, 0.0, 1.0)), lstep = 1.0 / layers;
    vec2 d = vec2(Vt.x, -Vt.y) / Vt.z * dep / A.x * lstep;
    vec2 tc = t;
    float cur = 0.0, deep = 1.0 - textureGrad(nh, tc, gx, gy).b;
    for (int k = 0; k < 8; k++) {
      if (cur >= deep || float(k) >= layers) break;
      tc -= d; cur += lstep;
      deep = 1.0 - textureGrad(nh, tc, gx, gy).b;
    }
    vec2 tp = tc + d;
    float after = deep - cur, before = (1.0 - textureGrad(nh, tp, gx, gy).b) - cur + lstep;
    t = mix(tc, tp, clamp(after / min(after - before, -1e-5), 0.0, 1.0));
  }
  vec4 rel = textureGrad(nh, t, gx, gy);
  vec3 c = textureGrad(col, t, gx, gy).rgb;
  if (hasTiles) c *= pow(mean / max(textureGrad(tiles, t, gx, gy).rgb, vec3(1e-3)), vec3(1.0 - A.z));   // each piece as painted (1) or evened (0)
  vec3 g = max(M * sqrt(c), vec3(0.0));                                                         // (turned near to how the eye sees it)
  c = max(g * g, vec3(1e-5));
  float lum = max(dot(mean, vec3(0.2126, 0.7152, 0.0722)), 1e-3);
  c = lum * pow(c / lum, vec3(B.z));
  c *= mix(1.0, smoothstep(0.02, 0.5, rel.b), B.y);
  vec2 xy = rel.rg * 2.0 - 1.0;
  nOut = vec3(xy * A.w, sqrt(max(1.0 - dot(xy, xy), 0.0)));
  return c;
}
`;
const COLOUR = (matOf, calls) => /* glsl */`
{
  // (derivatives first, outside any branch: every pixel of the draw takes them)
  vec2 tDx = dFdx(vUv), tDy = dFdy(vUv);
  vec3 tPx = dFdx(-vViewPosition), tPy = dFdy(-vViewPosition);
  int tI = int(vTownMat + 0.5), tM = ${matOf};
  int tS = tM < 0 ? -1 : (tM < ${SETS.roof.kinds.length} ? 0 : tM - ${SETS.roof.kinds.length - 1});
  if (tS >= 0 && uTxB[tS].w > 0.5) {
    vec3 tN = normalize(vNormal);
    vec3 tUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    vec3 tQ1 = cross(tPy, tN), tQ0 = cross(tN, tPx);
    vec3 tUd = tQ1 * tDx.x + tQ0 * tDy.x, tVd = tQ1 * tDx.y + tQ0 * tDy.y;        // the way u and v run on the face
    vec3 tT = cross(tUp, tN);
    float tTl = length(tT);
    tT = tTl > 0.25 ? tT / tTl : normalize(tUd + vec3(1e-6));                     // level along it (near level: its own u)
    vec3 tB = cross(tN, tT);                                                         // up it
    float tu = dot(tUd, tT), bu = dot(tUd, tB), tv = dot(tVd, tT), bv = dot(tVd, tB);
    bool uLevel = abs(tu) >= abs(bu);
    float su = (uLevel ? tu : bu) < 0.0 ? -1.0 : 1.0, sv = (uLevel ? bv : tv) < 0.0 ? -1.0 : 1.0;
    vec2 hw = uLevel ? vec2(su * vUv.x, sv * vUv.y) : vec2(sv * vUv.y, su * vUv.x);      // m along the face, m up it
    vec2 hx = uLevel ? vec2(su * tDx.x, sv * tDx.y) : vec2(sv * tDx.y, su * tDx.x);
    vec2 hy = uLevel ? vec2(su * tDy.x, sv * tDy.y) : vec2(sv * tDy.y, su * tDy.x);
    vec4 A = uTxA[tS];
    vec2 t = vec2(hw.x / A.x, A.y - hw.y / A.x);
    vec2 gx = vec2(hx.x, -hx.y) / A.x, gy = vec2(hy.x, -hy.y) / A.x;
    vec3 tV = normalize(vViewPosition);
    vec3 Vt = vec3(dot(tV, tT), dot(tV, tB), dot(tV, tN));
    float dist = length(vViewPosition);
    txTBN = mat3(tT, tB, tN);
    vec3 c;
${calls}
    diffuseColor.rgb = c;
    txHit = true;
  }
}
`;
const NORMAL = /* glsl */`
#include <normal_fragment_maps>
  if (txHit) normal = normalize(txTBN * txN);
`;

export function texShader(shader, { INDEX }) {
  // which colour matrix a pixel's material takes (-1: none of hers), written out (no uniform array: the town's one
  // material already holds two of its own, and a phone has few uniforms to give)
  const kinds = [];
  for (const n of NAMES) SETS[n].kinds.forEach((k, j) => { if (k in INDEX) kinds.push(`tI == ${INDEX[k]} ? ${MAT_OF[n] + j} : `); });
  const matOf = kinds.join('') + '-1';
  // each set's call, its own pictures (a sampler cannot be chosen by a number in a phone's shader)
  const calls = NAMES.map((n, i) => {
    const s = SETS[n], m = n === 'roof' ? 'tM' : String(MAT_OF[n]);
    const call = `c = txDraw(uTx${i}Col, uTx${i}NH, ${s.tiles ? `uTx${i}Tiles` : `uTx${i}NH`}, ${s.tiles ? 'true' : 'false'}, ${s.pom ? 'true' : 'false'}, A, uTxB[${i}], uTxMean[${i}], uTxMat[${m}], t, gx, gy, Vt, dist, txN);`;
    return `    ${i === 0 ? 'if' : i === NAMES.length - 1 ? 'else' : 'else if'}${i === NAMES.length - 1 ? '' : ` (tS == ${i})`} ${call}`;
  }).join('\n');
  Object.assign(shader.uniforms, TEX.uniforms);
  shader.fragmentShader = PARS() + shader.fragmentShader
    .replace('#include <normal_fragment_begin>', COLOUR(matOf, calls) + '#include <normal_fragment_begin>')
    .replace('#include <normal_fragment_maps>', NORMAL);
}
