// town-merged.js
// The town's houses in few draws: everything a kit made (town-wall-kit.js: a maker a material, each its own mesh) drawn
// by ONE material that chooses each vertex's colour and pattern, so a whole quarter of houses is one draw (and one more
// for what throws no shadow worth drawing: glass, doors, shutters, ironwork, paving) instead of some twenty-five. The
// picture is the same: each material's colour, its courses of stone or tiles and its joints are the kit's own (STONES,
// PLAIN; the masonry function is the kit's, masonryAt), only chosen per vertex. A city of hundreds of houses needs it
// (town-city-quarters.js: the near houses whole, the far ones light, in one mesh for the whole town whose near cells are
// hidden where the whole houses stand).
//
//   const group = mergeKit(kit, { name })     kit's makers as one mesh (castShadow) and one flat mesh (no shadow); a
//                     maker of a material this cannot draw (the lamps' insides, stained glass …) as the kit draws it
//   const m = merger(kit, { name, free })    the same a piece at a time: m.step(n) copies about n vertices, true when
//                     done; m.group (a whole cell of houses made while she walks: no frame waits long for it)
//   const far = farMesh(geometry, hide)       a mesh of light houses (geometryOf with cells): hide is { texture, w }
//                     (hideTexture): a cell whose texel is 255 not drawn, in the picture or in the sun's map
//   geometryOf([[maker, nameIndex, cells?] …])  one geometry of several makers (cells: [[from, to, cell] …] of the
//                     maker's vertices, for aCell)
//   INDEX[name]       a material's number in the one material; NAMES
//   TOWN_COLORS[INDEX[name]]   that material's colour (a THREE.Color, the one the material draws with: set it and the
//                     town is that colour from the next frame; town-tone.js, her picture's tone, town-city.html?tone=1)
//   TONE.on = true    (set before the first set is merged: her picture's tone) the sky's light in the shade on paving
//                     that faces up multiplied by TONE.shade.value (warm: the ground's shade as hers, town-tone.js);
//                     the same as the ground painted round it has (town-city-ground.js)
//   kit.drawAs = { maker: material }   a kit's maker drawn as another material of the kit's (the town page's walls,
//                     towers, banks and bridges draw their `stone` as `wallStone`: the same look, a material of its own)
//   (town-textures.js's TEX.on, set before the first set is merged: the town's textures, her clay roof on the roofs of
//   clay and the painted rubble on the buildings' stone, in this same material; town-city.html?tex=1)
//   PAVE.world.value = 1   every piece of paving that faces up takes its pattern from where it lies in the world, not
//                     from its own piece (town-city-ground.js, her "พื้นผืนเดียว", 10 Dec 2026): pieces laid side by side,
//                     and the ground painted round them in the same paving, meet as one. 0: each piece its own (as before)
//
// Each vertex: position, normal (bytes), uv (metres, as the kit's), aMat (which material), aCell (the far mesh's).

import * as THREE from 'three';
import { STONES, PLAIN, MASONRY_FN } from './town-wall-kit.js';
import { TEX, texShader } from './town-textures.js';

export const NAMES = [...Object.keys(STONES).filter((n) => !STONES[n].lamps), ...Object.keys(PLAIN)];
export const INDEX = Object.fromEntries(NAMES.map((n, i) => [n, i]));
// (what is flat on a wall or the ground, or thin: drawn without a shadow, as the town page has always drawn it)
const FLAT = new Set(['paving', 'inPaving', 'doorWood', 'iron', 'glass', 'water', 'steel', 'shutterRed', 'shutterBlue', 'shutterGreen', 'shutterYellow']);

const COLORS = NAMES.map((n) => new THREE.Color(n in STONES ? STONES[n].color : PLAIN[n]));
export const TOWN_COLORS = COLORS;
TEX.colourOf = (name) => COLORS[INDEX[name]];                           // (a textured stone takes the town's colour as it is now: town-textures.js)
const COURSES = NAMES.map((n) => (n in STONES ? new THREE.Vector4(...STONES[n].course, STONES[n].joint) : new THREE.Vector4(1, 1, 0, -1)));      // (w < 0: a plain colour)
const N = NAMES.length;

export const PAVE = { world: { value: 0 } };
export const TONE = { on: false, shade: { value: new THREE.Vector3(1, 1, 1) } };
// (paving laid in the world drifts a little, warmer and cooler, lighter and darker, over tens of metres, as a town's
// paving laid at many times does: the same here and on the ground painted round it, town-city-ground.js; after MASONRY_FN)
export const PAVE_DRIFT = /* glsl */`
vec3 paveDrift(vec2 m, vec3 base) {
  return base * (1.0 + 0.09 * (mNoise(m * 0.035) - 0.5)) * mix(vec3(1.02, 1.0, 0.97), vec3(0.97, 0.99, 1.02), mNoise(m * 0.021 + 7.0));
}
`;
const FRAG = /* glsl */`
uniform vec3 uTownColor[${N}];
uniform vec4 uTownCourse[${N}];
uniform float uTownPaveWorld;
flat varying float vTownMat;
varying vec3 vTownW;
varying float vTownUp;
${MASONRY_FN}
${PAVE_DRIFT}
`;
const HIDE = /* glsl */`
attribute float aCell;
uniform sampler2D uTownHide;
uniform int uTownHideW;
`;
const HIDE_AT = /* glsl */`
  { int id = int(aCell + 0.5); if (texelFetch(uTownHide, ivec2(id % uTownHideW, id / uTownHideW), 0).r > 0.5) gl_Position = vec4(0.0, 0.0, 2.0, 1.0); }
`;

// the one material: the kit's materials chosen per vertex (hide: the far mesh's, its hidden cells left out)
function townMaterial(hide = null) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  mat.name = hide ? 'town-far' : 'town';
  mat.defines = { USE_UV: '' };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTownColor = { value: COLORS };
    shader.uniforms.uTownCourse = { value: COURSES };
    shader.uniforms.uTownPaveWorld = PAVE.world;
    let vs = 'attribute float aMat;\nflat varying float vTownMat;\nvarying vec3 vTownW;\nvarying float vTownUp;\n' + (hide ? HIDE : '') + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n  vTownMat = aMat;\n  vTownW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vTownUp = normalize(mat3(modelMatrix) * objectNormal).y;');
    if (hide) {
      shader.uniforms.uTownHide = hide.uniforms.uTownHide; shader.uniforms.uTownHideW = hide.uniforms.uTownHideW;
      vs = vs.replace('#include <project_vertex>', '#include <project_vertex>' + HIDE_AT);
    }
    shader.vertexShader = vs;
    shader.fragmentShader = FRAG + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { int i = int(vTownMat + 0.5); vec4 c = uTownCourse[i];
    bool world = i == ${INDEX.paving} && uTownPaveWorld > 0.5 && vTownUp > 0.7;      // (PAVE.world)
    vec2 tuv = world ? vec2(vTownW.x, -vTownW.z) : vUv;
    vec3 base = world ? paveDrift(tuv, uTownColor[i]) : uTownColor[i];
    diffuseColor.rgb = c.w < 0.0 ? base : masonryAt(tuv, base, c.xyz, c.w); }`);
    if (TEX.on) texShader(shader, { INDEX });                            // (the town's textures: town-textures.js, ?tex=1)
    if (TONE.on) {                                                       // (her picture's tone: town-tone.js, ?tone=1)
      shader.uniforms.uTownShade = TONE.shade;
      shader.fragmentShader = 'uniform vec3 uTownShade;\n' + shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  if (int(vTownMat + 0.5) == ${INDEX.paving} && vTownUp > 0.7) reflectedLight.indirectDiffuse *= uTownShade;`);
    }
  };
  mat.customProgramCacheKey = () => (hide ? 'town-merged-far' : 'town-merged') + (TEX.on ? '-tex' : '') + (TONE.on ? '-tone' : '');
  return mat;
}
let shared = null;
const theMaterial = () => shared || (shared = townMaterial());

// the far mesh's shadow: drawn into the sun's map as any mesh, its hidden cells left out there too
function hiddenDepth(hide) {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTownHide = hide.uniforms.uTownHide; shader.uniforms.uTownHideW = hide.uniforms.uTownHideW;
    shader.vertexShader = HIDE + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>' + HIDE_AT);
  };
  mat.customProgramCacheKey = () => 'town-merged-far-depth';
  return mat;
}

// which cells are hidden: a texel a cell (w across), 255 hidden
export function hideTexture(count, w = 64) {
  const h = Math.max(1, Math.ceil(count / w)), data = new Uint8Array(w * h);
  const texture = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType);
  texture.needsUpdate = true;
  return {
    texture, data, uniforms: { uTownHide: { value: texture }, uTownHideW: { value: w } },
    set(cell, hidden) { const v = hidden ? 255 : 0; if (data[cell] !== v) { data[cell] = v; texture.needsUpdate = true; } },
  };
}

// one geometry of several makers: [[maker, index, cells]]; cells, when given: [[from, to, cell]] of its vertices
export function geometryOf(list, withCells = false) {
  let n = 0;
  for (const [mk] of list) n += mk.p.length / 3;
  const P = new Float32Array(n * 3), Nn = new Int8Array(n * 3), U = new Float32Array(n * 2), A = new Uint8Array(n), C = withCells ? new Uint16Array(n) : null;
  let o = 0;
  for (const [mk, idx, cells] of list) {
    const k = mk.p.length / 3, src = mk.n;
    P.set(mk.p, o * 3); U.set(mk.u, o * 2);
    for (let i = 0, j = o * 3; i < k * 3; i++, j++) Nn[j] = Math.round(src[i] * 127);
    A.fill(idx, o, o + k);
    if (C && cells) for (const [a, b, c] of cells) C.fill(c, o + a, o + b);
    o += k;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  g.setAttribute('aMat', new THREE.BufferAttribute(A, 1));
  if (C) g.setAttribute('aCell', new THREE.BufferAttribute(C, 1));
  g.computeBoundingSphere();
  return g;
}
// (once on the GPU its arrays are not needed: let them go, the near houses come and go)
export function release(g) { for (const a of Object.values(g.attributes)) a.onUpload(function () { this.array = null; }); }

export function merger(kit, { name = 'town', free = false } = {}) {
  const group = new THREE.Group();
  group.name = name;
  const groups = [], rest = [];
  for (const shadow of [true, false]) {
    const list = [];
    for (const [n, mk] of Object.entries(kit.M)) if (mk.p.length && n in INDEX && FLAT.has(n) !== shadow) list.push([mk, INDEX[(kit.drawAs && kit.drawAs[n]) || n]]);
    if (!list.length) continue;
    const count = list.reduce((a, [mk]) => a + mk.p.length / 3, 0);
    groups.push({ shadow, list, i: 0, from: 0, o: 0, P: new Float32Array(count * 3), N: new Int8Array(count * 3), U: new Float32Array(count * 2), A: new Uint8Array(count) });
  }
  for (const [n, mk] of Object.entries(kit.M)) if (mk.p.length && !(n in INDEX)) rest.push(n);
  let g = 0;
  return {
    group,
    // copies about n vertices; true when the meshes are made
    step(n = Infinity) {
      while (g < groups.length) {
        const G = groups[g];
        if (G.i < G.list.length) {
          const [mk, idx] = G.list[G.i], k = mk.p.length / 3, to = Math.min(k, G.from + n);
          for (let v = G.from, o = G.o; v < to; v++, o++) {
            const a = v * 3, b = o * 3, c = v * 2, d = o * 2;
            G.P[b] = mk.p[a]; G.P[b + 1] = mk.p[a + 1]; G.P[b + 2] = mk.p[a + 2];
            G.N[b] = Math.round(mk.n[a] * 127); G.N[b + 1] = Math.round(mk.n[a + 1] * 127); G.N[b + 2] = Math.round(mk.n[a + 2] * 127);
            G.U[d] = mk.u[c]; G.U[d + 1] = mk.u[c + 1]; G.A[o] = idx;
          }
          G.o += to - G.from;
          n -= to - G.from;
          if (to < k) { G.from = to; return false; }
          G.i++; G.from = 0;
          if (n <= 0) return false;
          continue;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(G.P, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(G.N, 3, true));
        geo.setAttribute('uv', new THREE.BufferAttribute(G.U, 2));
        geo.setAttribute('aMat', new THREE.BufferAttribute(G.A, 1));
        geo.computeBoundingSphere();
        if (free) release(geo);
        const m = new THREE.Mesh(geo, theMaterial());
        m.name = G.shadow ? name : name + '-flat'; m.castShadow = G.shadow; m.receiveShadow = true;
        group.add(m);
        g++;
        return g >= groups.length && !rest.length ? true : false;
      }
      if (rest.length) {
        for (const m of [...kit.object(rest).children]) {
          if (free && m.isMesh && m.geometry) release(m.geometry);
          group.add(m);
        }
        rest.length = 0;
      }
      return true;
    },
  };
}
export function mergeKit(kit, opts) { const m = merger(kit, opts); while (!m.step()); return m.group; }

export function farMesh(geometry, hide) {
  const m = new THREE.Mesh(geometry, townMaterial(hide));
  m.name = 'town-far'; m.castShadow = true; m.receiveShadow = true;
  m.customDepthMaterial = hiddenDepth(hide);
  m.frustumCulled = false;                      // (one mesh for the whole town)
  return m;
}
