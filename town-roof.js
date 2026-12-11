// town-roof.js
// Her clay roof texture on the town's roofs of clay tiles. The user, 11 Dec 2026: "มา ลอง texture หลังคาอันนี้ดู ใส่แบบ 4K
// เลย แล้วก็ ทำ เครื่องมือให้เรา ปรับได้", then "ไม่ต้อง 4K ก็ได้ … เอา เบาๆ แต่ ยังดู สวย พอ". Her maps (colour, normal,
// height; her fourth, "roughness", is the colour in grey) made ready by tools/make-roof-texture.py into
// assets/town/roof-clay/: colour-2k.jpg (her colour as she painted it, 2048), nh-1k.jpg (the normal's x and y and the
// height in one picture, 1024), tiles-512.png (each tile's own average colour), roof-clay.json: about 1.2 MB to load,
// about 30 MB on the GPU. Drawn by town-merged.js's one material on every face of tileRed, tileOrange, tileOchre and
// tileBrown (slate and shingles keep their drawn pattern), on a page that asks for it (town-city.html?roof=1). Its tool's
// sliders (town-roof-tuner.js) are this file's `tune`.
//
//   await enableRoof(renderer)   before the town is built: ROOF.on, the house kit's own start for each roof
//                                (town-houses-kit.js ROOF_UV), and the pictures loaded (anisotropic)
//   ROOF.on                      town-merged.js adds the roof's code to its material when it is set
//   ROOF.tune[name].value        the sliders (TUNE below); ROOF.apply() after one moves (each kind of clay's colours)
//   ROOF.textures                the three pictures (the page sends them to the GPU behind its loader: initTexture)
//   roofShader(shader, { INDEX })   town-merged.js's hook into its material's shader
//
// How a roof's pixel is drawn (every derivative taken before any branch; textureGrad inside it):
//   - uv in metres, the kit's own: u along the eaves, v along the slope (from the eave up on the roofs; down on a few
//     small ones, a lean-to's or the ridge's roll: turned so the picture's up is always up the slope). A tile is `size`
//     m square; the picture holds 12 x 12. A roof's eave starts on the outline under a row of lips; each house's roof
//     at a place of its own along its eaves (town-houses-kit.js shifts its u: no two roofs begin on the same tiles).
//   - the face's frame (level along its eaves, up its slope) from its normal; which way u runs from the derivatives.
//   - parallax from her height map (4 to 8 steps, near her only: gone by 30 m): the lips stand over the row below.
//   - colour: each tile evened toward the picture's average or left as painted (tileVar, with tiles-512); a colour
//     matrix per kind of clay: her colours moved part of the way toward the kit's own red, orange, ochre or brown, so
//     each house's roof differs from the next (vary); brightness, saturation, hue; contrast; the gaps' shade from the
//     height (cavity); the normal map's relief (bump).

import * as THREE from 'three';
import { STONES } from './town-wall-kit.js';
import { ROOF_UV } from './town-houses-kit.js';

const DIR = './assets/town/roof-clay/';
const KINDS = ['tileRed', 'tileOrange', 'tileOchre', 'tileBrown'];        // the kit's clay roofs, in slot order

// the sliders: [default, what it is]
const TUNE = {
  on: 1,           // 1 her texture, 0 the roofs as before (to compare)
  size: 0.28,      // m a tile is wide and a row is high
  bright: 1.0,     // brightness
  sat: 1.0,        // saturation
  hue: 0,          // degrees round the colour wheel (- toward red, + toward yellow; ±12: further, her clay goes pink or olive)
  contrast: 1.0,   // around the picture's average
  vary: 0.5,       // how far each house's roof goes from her colour toward its kind's own (the kit's four clays; 1: all the way)
  tileVar: 1.0,    // how much one tile differs from the next (1: as she painted them; 0: all alike; more: more)
  bump: 1.0,       // the normal map's relief
  depth: 0.03,     // m of parallax: how deep the rows stand over each other
  cavity: 0.35,    // the gaps darkened by the height map
};

export const ROOF = {
  on: false,
  tune: Object.fromEntries(Object.entries(TUNE).map(([k, v]) => [k, { value: v }])),
  defaults: { ...TUNE },
  textures: [],
  uniforms: {
    uRoofCol: { value: null }, uRoofNH: { value: null }, uRoofTiles: { value: null },
    uRoofOn: { value: 1 }, uRoofPeriod: { value: 12 * TUNE.size }, uRoofV0: { value: 0 },
    uRoofMean: { value: new THREE.Vector3(0.28, 0.14, 0.08) },
    uRoofTileVar: { value: 1 }, uRoofBump: { value: 1 }, uRoofDepth: { value: 0.03 }, uRoofCavity: { value: 0.35 },
    uRoofContrast: { value: 1 },
    uRoofMat: { value: KINDS.map(() => new THREE.Matrix3()) },
  },
  apply,
};

// ---- each kind of clay's own colour (the kit's: red, orange, ochre, brown), linear; her picture's average comes with it
const KIND_COL = KINDS.map((k) => new THREE.Color(STONES[k].color));

// colour matrices: saturation and a hue turn that keep the luminance (the CSS filter matrices), used as CSS uses them,
// on colours near to what the eye sees (the shader turns its colour with them on the square root of the linear one: a
// hue turned on the linear colour went pink toward red)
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

// the sliders into the shader's uniforms
function apply() {
  const t = ROOF.tune, u = ROOF.uniforms;
  u.uRoofOn.value = t.on.value > 0.5 ? 1 : 0;
  u.uRoofPeriod.value = 12 * t.size.value;
  u.uRoofTileVar.value = t.tileVar.value;
  u.uRoofBump.value = t.bump.value;
  u.uRoofDepth.value = t.depth.value;
  u.uRoofCavity.value = t.cavity.value;
  u.uRoofContrast.value = t.contrast.value;
  // each kind: her colours moved `vary` of the way toward its own (a gain on each channel, linear), then the sliders'
  // colour; all of it on the square root of the linear colour (so the gains and brightness go in as their roots)
  const v = t.vary.value, m = u.uRoofMean.value, G = hueSat(t.hue.value, t.sat.value, Math.sqrt(t.bright.value));
  KIND_COL.forEach((c, i) => {
    const g = [1 - v + v * c.r / m.x, 1 - v + v * c.g / m.y, 1 - v + v * c.b / m.z].map(Math.sqrt);
    const M = G.map((row) => row.map((x, j) => x * g[j]));
    u.uRoofMat.value[i].set(M[0][0], M[0][1], M[0][2], M[1][0], M[1][1], M[1][2], M[2][0], M[2][1], M[2][2]);
  });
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
  t.anisotropy = aniso;                                                   // (roofs are seen aslant: keep them sharp)
  t.needsUpdate = true;
  return t;
}

export async function enableRoof(renderer) {
  ROOF.on = true;
  ROOF_UV.shift = true;
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const meta = await (await fetch(DIR + 'roof-clay.json', { cache: 'no-cache' })).json();
  const [col, nh, tiles] = await Promise.all([
    picture(DIR + meta.colour + '?v=1', true, aniso),
    picture(DIR + meta.relief + '?v=1', false, aniso),
    picture(DIR + meta.tile_means + '?v=1', true, 1),
  ]);
  const u = ROOF.uniforms;
  u.uRoofCol.value = col; u.uRoofNH.value = nh; u.uRoofTiles.value = tiles;
  u.uRoofV0.value = meta.eave_v0;
  u.uRoofMean.value.set(...meta.mean_linear);
  apply();
  ROOF.textures = [col, nh, tiles];
  return ROOF;
}

// ---- the shader (town-merged.js's material)
const PARS = /* glsl */`
uniform sampler2D uRoofCol, uRoofNH, uRoofTiles;
uniform float uRoofOn, uRoofPeriod, uRoofV0, uRoofTileVar, uRoofBump, uRoofDepth, uRoofCavity, uRoofContrast;
uniform vec3 uRoofMean;
uniform mat3 uRoofMat[4];
vec3 roofN = vec3(0.0, 0.0, 1.0);
mat3 roofTBN;
bool roofHit = false;
`;
const COLOUR = /* glsl */`
{
  // (derivatives first, outside any branch: every pixel of the draw takes them)
  vec2 rDx = dFdx(vUv), rDy = dFdy(vUv);
  vec3 rPx = dFdx(-vViewPosition), rPy = dFdy(-vViewPosition);
  int rI = int(vTownMat + 0.5), rSlot = ROOF_SLOT;
  if (rSlot >= 0 && uRoofOn > 0.5) {
    vec3 rN = normalize(vNormal);
    // the face's own frame: level along its eaves, up its slope; which way its u and v run, from the derivatives
    vec3 rUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    vec3 rT = cross(rUp, rN);
    float rTl = length(rT);
    rT = rTl > 1e-3 ? rT / rTl : normalize(rPx - rN * dot(rPx, rN) + vec3(1e-6));
    vec3 rB = cross(rN, rT);
    vec3 rQ1 = cross(rPy, rN), rQ0 = cross(rN, rPx);
    if (dot(rQ1 * rDx.x + rQ0 * rDy.x, rT) < 0.0) rT = -rT;
    float rVs = dot(rQ1 * rDx.y + rQ0 * rDy.y, rB) < 0.0 ? -1.0 : 1.0;          // (v down the slope: the picture turned)
    roofTBN = mat3(rT, rB, rN);
    vec2 rt = vec2(vUv.x / uRoofPeriod, uRoofV0 - rVs * vUv.y / uRoofPeriod);
    vec2 rgx = vec2(rDx.x, -rVs * rDx.y) / uRoofPeriod, rgy = vec2(rDy.x, -rVs * rDy.y) / uRoofPeriod;
    // parallax, near her only: each row's lips stand over the row below them
    vec3 rV = normalize(vViewPosition);
    vec3 rVt = vec3(dot(rV, rT), dot(rV, rB), dot(rV, rN));
    float rDep = uRoofDepth * (1.0 - smoothstep(18.0, 30.0, length(vViewPosition)));
    if (rDep > 1e-4 && rVt.z > 0.06) {
      float layers = mix(8.0, 4.0, clamp(rVt.z, 0.0, 1.0)), lstep = 1.0 / layers;
      vec2 d = vec2(rVt.x, -rVt.y) / rVt.z * rDep / uRoofPeriod * lstep;
      vec2 tc = rt;
      float cur = 0.0, deep = 1.0 - textureGrad(uRoofNH, tc, rgx, rgy).b;
      for (int k = 0; k < 8; k++) {
        if (cur >= deep || float(k) >= layers) break;
        tc -= d; cur += lstep;
        deep = 1.0 - textureGrad(uRoofNH, tc, rgx, rgy).b;
      }
      vec2 tp = tc + d;
      float after = deep - cur, before = (1.0 - textureGrad(uRoofNH, tp, rgx, rgy).b) - cur + lstep;
      float w = clamp(after / min(after - before, -1e-5), 0.0, 1.0);
      rt = mix(tc, tp, w);
    }
    vec4 rNH = textureGrad(uRoofNH, rt, rgx, rgy);
    vec3 rCol = textureGrad(uRoofCol, rt, rgx, rgy).rgb;
    vec3 rTile = textureGrad(uRoofTiles, rt, rgx, rgy).rgb;
    rCol *= pow(uRoofMean / max(rTile, vec3(1e-3)), vec3(1.0 - uRoofTileVar));     // each tile as painted (1) or evened (0)
    vec3 rG = max(uRoofMat[rSlot] * sqrt(rCol), vec3(0.0));                        // (turned near to how the eye sees it)
    rCol = max(rG * rG, vec3(1e-5));
    float rLum = max(dot(uRoofMean, vec3(0.2126, 0.7152, 0.0722)), 1e-3);
    rCol = rLum * pow(rCol / rLum, vec3(uRoofContrast));
    rCol *= mix(1.0, smoothstep(0.02, 0.5, rNH.b), uRoofCavity);
    diffuseColor.rgb = rCol;
    vec2 rXY = rNH.rg * 2.0 - 1.0;
    roofN = vec3(rXY * uRoofBump, sqrt(max(1.0 - dot(rXY, rXY), 0.0)));
    roofHit = true;
  }
}
`;
const NORMAL = /* glsl */`
#include <normal_fragment_maps>
  if (roofHit) normal = normalize(roofTBN * roofN);
`;

export function roofShader(shader, { INDEX }) {
  // which kind of clay this pixel's material is (-1: not a roof of clay), written out (no uniform array: the town's
  // one material already holds two of its own, and a phone has few uniforms to give)
  const slot = KINDS.map((k, i) => (k in INDEX ? `rI == ${INDEX[k]} ? ${i} : ` : '')).join('') + '-1';
  Object.assign(shader.uniforms, ROOF.uniforms);
  shader.fragmentShader = PARS + shader.fragmentShader
    .replace('#include <normal_fragment_begin>', COLOUR.replace('ROOF_SLOT', slot) + '#include <normal_fragment_begin>')
    .replace('#include <normal_fragment_maps>', NORMAL);
}
