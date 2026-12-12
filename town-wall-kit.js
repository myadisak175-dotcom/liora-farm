// town-wall-kit.js
// The town wall's stones, made in code. The user, 10 Dec 2026, choosing what comes after the trial in plain blocks
// (town-wall.html): "กำแพงหินของจริง", the walk open all along, no stairs ("อา บรรได ออก ก็ ได้ นะ มัน ปีนได้แล้ว"), the
// wall 25 m high ("อยาก ให้กำแพง สูง กว่านี้ สัก 25 เมตร"), cannons of iron on wooden carriages.
// A late-medieval town wall in the half-timbered town's manner: calm, structural detail, no frills (docs/world-rules.md,
// *Houses and the town*). A battered base with a cordon at its top; coursed rubble; a string course under the walk; an
// open parapet of merlons (each with a slit) and embrasures under dressed copings; the walk paved in flags with a dressed
// edge on the town side. Round towers with the same base, cordon and string course, a paved platform at the top inside a
// ring of merlons. The gate a round arch of voussoirs on jambs of quoins. Garrison cannons: an iron barrel with its rings
// on a carriage of two cheeks and four trucks.
// The stone's pattern is drawn in the shader from each surface's own metres (its uv: along it and up it): courses, stones
// of their own shade, soft joints that fade before they shimmer, broad patches as a brush lays them. A stand-in until her
// textures come ("Texture เดี๋ยว เรา ทำเอง ก็ได้", docs/town-kit.md). One draw per material, one shader for the stones.
//
//   const kit = createWallKit();
//   kit.wall({ outer, inner, z0, z1, walk, talus, talusTop, parapet, merlon, gate })    a straight run along z, its outer
//                      face at x = outer toward -x; gate: { z0, z1, spring, mouth } (a round arch through it, the batter cut
//                      back mouth m either side of it, so the quoins of its jambs stand clear) or null
//   kit.tower({ x, z, r, top, foot, talus, talusTop, walk, parapet, merlon, phase })    a round tower; phase: the angle
//                      (from +x toward +z) where its ring of merlons begins (towerRing says where its embrasures fall)
//   kit.cannon({ x, y, z, yaw })                    a garrison cannon standing at (x, y, z), its muzzle toward yaw
//   kit.object(only)   -> THREE.Group, one mesh per material: stone, dressing, paving, iron, wood (only: those named)
//   STONES, PLAIN, MASONRY_FN (masonryAt), Maker: its materials' colours and patterns, its maker (town-merged.js draws a
//                      whole kit by one material from them)
//   towerRing(r, merlon) -> { k, a, m }: k merlons round it, a radians each with its embrasure, m of them the merlon's
// All in three.js metres: x east, z south, y up. merlon: { high, low, len, gap } (m over the walk; m along it).
//
// Since the castle (castle-kit.js, castle-world.js; the user, 10 Dec 2026: "ปราสาท ขอ แบบ ยิ่งใหญ่ เลย นะ"), the same kit
// stands its pieces anywhere and says where they are solid, for her level (a floor map, as cave-level.js reads it):
//   kit.at({ x, y, z, yaw }, fn)    every piece made in fn stands in that frame (its x, y, z moved there, turned by yaw
//                      about y, as THREE.Matrix4.makeRotationY: local +x toward (cos yaw, -sin yaw)); frames nest
//   kit.run(A, B, y, fn)            the frame of a straight run of wall from A to B ([x, z]): local z along it from A,
//                      its outside on the right going from A to B (north up: a run going south has the west outside)
//   kit.solid(u0, u1, v0, v1, fn)   in the frame: over local x u0..u1, z v0..v1, fn(u, v, out) pushes [bottom, top, kind]
//                      (local heights; kind 'stone' | 'roof' | 'wood' | 'paving' | 'earth' | 'grass' | 'house')
//   kit.collider(u, v, r, low, high) a post or a cannon, for player-moves.js (in the frame)
//   kit.solidsAt(x, z, out), kit.solids, kit.colliders: what the pieces made say, in the world's own metres
//   kit.tower({ ..., roof: { h, over } })   a round tower with a cone roof instead of its platform and merlons
//   kit.M, kit.parapetPiece: the makers by material, for castle-kit.js
// The town wall's pieces make the same stones as before in the world's own frame (nothing of town-wall.html changes).
// The town's own colours (town-alleys-kit.js) and the river's materials (town-river-kit.js: wetStone, planks, hull,
// boatWood, rope) are makers too: empty, and so not drawn, on a page whose pieces do not use them; so are the houses'
// (town-houses-kit.js: timberRed, timberGrey, plasterWhite, plasterOchre, plasterGrey, shingles, doorWood). wallStone has
// no maker: it is `stone` as the town page's walls, towers, banks and bridges draw it (town-merged.js kit.drawAs).
// Since the districts' buildings (district-kit.js, 10 Dec 2026: the adventurers' guild, walked into), what is inside has
// makers of its own (hall*, the furniture's timber and wood, parchment, leather; glow, flame, roundels unlit; steel):
// lit by lamps (LAMPS: the page says where they hang) and by the sky only through the windows; nothing outside uses them.
// Since the inn (district-inn.js, 10 Dec 2026): a floor of boards inside (hallBoards), a stable's boarding (boards) and
// hay; sixteen lamps for a page (the guild's and the inn's together).

import * as THREE from 'three';

// ---- the materials: the town kit's stone (assets/town: stone, dressing), the walk's flags; iron and wood
export const STONES = {
  stone: { color: 0xb2aa9c, course: [0.48, 1.05, 0.09], joint: 0.05 },       // coursed rubble: the walls' and the towers' own
  dressing: { color: 0xcbc2b2, course: [0.36, 1.3, 0.05], joint: 0.035 },    // dressed stone: cordons, copings, quoins, voussoirs
  paving: { color: 0xa29b8f, course: [0.85, 0.95, 0.07], joint: 0.04 },      // flags: the walk, the towers' platforms
  // the castle's (castle-kit.js)
  ashlar: { color: 0xc8bfad, course: [0.42, 0.95, 0.05], joint: 0.03 },      // the church's dressed walls
  slate: { color: 0x5e6c7d, course: [0.2, 0.34, 0.08], joint: 0.025 },       // the roofs: rows of slates
  plaster: { color: 0xe6dabb, course: [2.6, 3.4, 0.025], joint: 0.001 },     // between the timbers (no joints: broad patches only)
  inStone: { color: 0x81796d, course: [0.42, 0.95, 0.05], joint: 0.03 },     // inside: the church's walls in their own dimness
  inPaving: { color: 0x736d64, course: [0.85, 0.95, 0.07], joint: 0.04 },    // inside: its floor
  // the town's own (town-alleys-kit.js): its plasters and its roofs of clay tiles, the colours of assets/town
  plasterButter: { color: 0xeece7a, course: [2.6, 3.4, 0.025], joint: 0.001 },
  plasterPeach: { color: 0xe3b085, course: [2.6, 3.4, 0.025], joint: 0.001 },
  plasterMint: { color: 0xacceac, course: [2.6, 3.4, 0.025], joint: 0.001 },
  tileRed: { color: 0xab5840, course: [0.36, 0.32, -0.16], joint: 0.03 },         // rows of clay tiles
  tileOrange: { color: 0xc87b48, course: [0.36, 0.32, -0.16], joint: 0.03 },
  tileOchre: { color: 0xbc8353, course: [0.36, 0.32, -0.16], joint: 0.03 },
  tileBrown: { color: 0x8f5940, course: [0.36, 0.32, -0.16], joint: 0.03 },
  // the river's (town-river-kit.js): stone the water wets (the courses of `stone`, so they run on across the wet line),
  // a pier's deck of weathered boards (each row a board across it), a boat's tarred planks outside and bare inside
  wetStone: { color: 0x75735f, course: [0.48, 1.05, 0.09], joint: 0.05 },
  planks: { color: 0x9a8a72, course: [0.26, 3.2, 0.12], joint: 0.016 },
  hull: { color: 0x4c3b2c, course: [0.22, 6.0, 0.07], joint: 0.012 },
  boatWood: { color: 0x9c7a55, course: [0.2, 3.0, 0.1], joint: 0.012 },
  // inside a building of the districts (district-kit.js): lit by its lamps, and by the sky only through its windows
  hallPlaster: { color: 0xeadfc4, course: [2.6, 3.4, 0.03], joint: 0.001, lamps: true },     // the walls, whitewashed
  hallPaving: { color: 0xa39a8a, course: [0.62, 0.78, 0.08], joint: 0.035, lamps: true },    // the floor's flags
  hallStone: { color: 0xb8ad9b, course: [0.36, 0.82, 0.06], joint: 0.03, lamps: true },      // the hearth, the posts' feet
  // the town's houses (town-houses-kit.js): quieter plasters (white, ochre, grey), roofs of wooden shingles (short rows,
  // each shingle its own shade), a door's planks (rows of boards: drawn upright, its uv turned)
  plasterWhite: { color: 0xefe9dc, course: [2.6, 3.4, 0.025], joint: 0.001 },
  plasterOchre: { color: 0xd9b87e, course: [2.6, 3.4, 0.025], joint: 0.001 },
  plasterGrey: { color: 0xd6d3ca, course: [2.6, 3.4, 0.025], joint: 0.001 },
  shingles: { color: 0x7d6a55, course: [0.17, 0.21, 0.16], joint: 0.02 },
  doorWood: { color: 0x5c3c26, course: [0.15, 3.0, 0.1], joint: 0.012 },
  hallBoards: { color: 0x8a6643, course: [0.2, 2.6, 0.12], joint: 0.012, lamps: true },      // a floor of boards (the inn's)
  // the inn's yard (district-inn.js): a stable's boarding (boards standing side by side, a storey tall), its hay and straw
  boards: { color: 0x84664a, course: [3.0, 0.22, 0.14], joint: 0.014 },
  hay: { color: 0xd1ad5c, course: [0.05, 0.45, 0.2], joint: 0.01 },
};
// `stone` as the town page's walls, towers, banks and bridges draw it (town-merged.js kit.drawAs): the same look, a
// material of its own, so the houses' painted rubble (town-textures.js) is not on them (theirs is a part to come)
STONES.wallStone = { ...STONES.stone };
// (masonryAt: any course and joint, for town-merged.js's one material; masonry: this material's own)
export const MASONRY_FN = /* glsl */`
float mHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float mNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mHash(i), mHash(i + vec2(1.0, 0.0)), f.x), mix(mHash(i + vec2(0.0, 1.0)), mHash(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 masonryAt(vec2 m, vec3 base, vec3 course, float jointW) {
  // Negative variation marks pantiles. Same 32 cm channels as the near eave mesh.
  if (course.z < 0.0) {
    vec2 p = m / course.yx;
    float fade = 1.0 - smoothstep(0.13, 0.55, length(fwidth(p)));
    float x = fract(p.x) - 0.5;
    float arch = 1.0 - 4.0*x*x;
    p.y += 0.085 * arch + 0.025 * mHash(vec2(floor(p.x), 5.0));
    float y = fract(p.y);
    float fired = mHash(floor(p)) - 0.5;
    float wash = mNoise(m * 0.74) - 0.5;
    float roll = 0.65 + 0.52 * arch - 0.34 * x * arch;
    float lap = 1.0 - 0.44 * smoothstep(0.78, 1.0, y) + 0.24 * (1.0 - smoothstep(0.0, 0.09, y));
    vec3 clay = base * (1.0 + wash * 0.29);
    vec3 tile = clay * (roll * lap) * (1.0 + fired * vec3(0.28,0.38,0.43));
    tile += vec3(0.075,0.046,0.025) * arch * smoothstep(0.42,0.85,mNoise(m*vec2(19.0,6.0)));
    return mix(clay * 0.97, tile, fade);
  }
  float H = course.x, row = floor(m.y / H);
  float L = course.y * (0.6 + 0.8 * mHash(vec2(row, 1.7)));               // each course its own length of stone
  float u = m.x + mHash(vec2(row, 9.1)) * L;                               // and its own break
  float col = floor(u / L);
  vec2 f = vec2(fract(u / L) * L, fract(m.y / H) * H);
  float e = min(min(f.x, L - f.x), min(f.y, H - f.y));                     // m to the nearest joint
  float px = max(length(fwidth(m)), 1e-4);
  float joint = (1.0 - smoothstep(jointW * 0.35, jointW, e)) * (1.0 - smoothstep(jointW * 0.5, jointW * 2.2, px));      // (gone before it is thinner than a pixel)
  float t = mHash(vec2(col, row) + 0.37);
  vec3 c = base * (1.0 + course.z * (t - 0.5) * 2.0);                        // a stone, a flat patch of its own shade
  c *= 0.93 + 0.14 * mNoise(m * 0.3);                                        // broad patches over many stones
  return mix(c, base * 0.74, joint * 0.55);
}
`;
const MASONRY = /* glsl */`
uniform vec3 uCourse;            // m a course is high, m a stone is long, how much one stone's shade differs from the next
uniform float uJoint;            // m a joint is wide
${MASONRY_FN}
vec3 masonry(vec2 m, vec3 base) { return masonryAt(m, base, uCourse, uJoint); }
`;
function stoneMaterial(name) {
  const S = STONES[name];
  const mat = new THREE.MeshLambertMaterial({ color: S.color });
  mat.name = name;
  mat.defines = { USE_UV: '' };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCourse = { value: new THREE.Vector3(...S.course) };
    shader.uniforms.uJoint = { value: S.joint };
    shader.fragmentShader = MASONRY + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = masonry(vUv, diffuseColor.rgb);');
    if (S.lamps) addLamps(shader);
  };
  mat.customProgramCacheKey = () => (S.lamps ? 'town-wall-masonry-lamps' : 'town-wall-masonry');
  return mat;
}

// ---- lamps inside (district-kit.js): warm light from where lamps hang, on the inside's own materials only (nothing
// outside is lit through a wall), and the sky's light inside dimmed (a roof over it: it comes in only by the windows;
// the sun's own light comes in through them as everywhere, its shadows the walls'). One set for the page: the page puts
// the lamps where they hang (world metres; w: how strong, 0: none) and may flicker one (a hearth)
export const LAMPS = {
  uLamps: { value: Array.from({ length: 16 }, () => new THREE.Vector4(0, -999, 0, 0)) },
  uLampColor: { value: new THREE.Color(1.0, 0.6, 0.3) },
  uLampReach: { value: 7.0 },                                    // m: a lamp's light is gone by then
  uIndoor: { value: 0.25 },                                      // how much of the sky's light is left inside
  uTime: { value: 0 },                                           // s: the flames' sway
};
const LAMP_FS = /* glsl */`
uniform vec4 uLamps[16];
uniform vec3 uLampColor;
uniform float uLampReach;
uniform float uIndoor;
varying vec3 vLampW;
vec3 lampLight(vec3 p, vec3 n) {
  float sum = 0.0;
  for (int i = 0; i < 16; i++) {
    vec3 d = uLamps[i].xyz - p;
    float l = length(d), f = clamp(1.0 - l / uLampReach, 0.0, 1.0);
    sum += uLamps[i].w * f * f * (0.3 + 0.7 * max(dot(n, d / max(l, 1e-3)), 0.0));
  }
  return uLampColor * sum;
}
`;
function addLamps(shader) {
  for (const k of ['uLamps', 'uLampColor', 'uLampReach', 'uIndoor']) shader.uniforms[k] = LAMPS[k];
  shader.vertexShader = 'varying vec3 vLampW;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vLampW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader = LAMP_FS + shader.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n'
    + '  reflectedLight.indirectDiffuse *= uIndoor;\n'
    + '  reflectedLight.directDiffuse += diffuseColor.rgb * lampLight(vLampW, inverseTransformDirection(normal, viewMatrix));');
}
// a plain colour inside, lit as the inside's stones are (its timber, its furniture, paper)
function lampMaterial(name, color) {
  const mat = new THREE.MeshLambertMaterial({ color });
  mat.name = name;
  mat.onBeforeCompile = (shader) => addLamps(shader);
  mat.customProgramCacheKey = () => 'town-kit-lamp-lit';
  return mat;
}
// a flame (a candle's, the hearth's): unlit, pale gold at its root to orange at its tip, its tip swaying (uv.y: up it)
function flameMaterial() {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  mat.name = 'flame';
  mat.defines = { USE_UV: '' };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = LAMPS.uTime;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n'
      + '  float sway = uv.y * uv.y * 0.012;\n'
      + '  transformed.x += sin(uTime * 7.3 + position.y * 9.0 + position.z * 5.0) * sway;\n'
      + '  transformed.z += cos(uTime * 6.1 + position.y * 7.0 + position.x * 4.0) * sway;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n'
      + '  diffuseColor.rgb = mix(vec3(1.0, 0.94, 0.66), vec3(1.0, 0.5, 0.14), smoothstep(0.12, 0.95, vUv.y));');
  };
  mat.customProgramCacheKey = () => 'town-kit-flame';
  return mat;
}
// a window seen from inside: roundels (the bull's-eye panes of the time, 11 cm across, set in lead in rows that nest),
// pale green glass lit by the day behind it (unlit); its uv in metres on the window
const ROUNDELS = /* glsl */`
vec3 roundels(vec2 m) {
  vec2 r = vec2(0.12, 0.20785), h = r * 0.5;
  vec2 a = mod(m, r) - h, b = mod(m - h, r) - h;
  vec2 g = dot(a, a) < dot(b, b) ? a : b;                                   // from the nearest pane's middle
  float d = length(g), px = max(length(fwidth(m)), 1e-4);
  float lead = smoothstep(0.049 - px, 0.049 + px * 0.5, d);
  vec3 glass = vec3(0.79, 0.86, 0.74) * (0.9 + 0.14 * (1.0 - d / 0.05));
  glass = mix(glass, vec3(0.6, 0.69, 0.56), (1.0 - smoothstep(0.007, 0.015, d)) * 0.7);   // the knob at its middle
  float far = smoothstep(0.01, 0.03, px);                                   // (from afar: an even grey, no shimmer)
  return mix(mix(glass, vec3(0.1, 0.1, 0.09), lead), mix(vec3(0.74, 0.8, 0.7), vec3(0.1, 0.1, 0.09), 0.3), far);
}
`;
function roundelsMaterial() {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  mat.name = 'roundels';
  mat.defines = { USE_UV: '' };
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = ROUNDELS + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = roundels(vUv);');
  };
  mat.customProgramCacheKey = () => 'town-kit-roundels';
  return mat;
}

// stained glass, seen from inside a church (castle-kit.js): small panes of deep colour in lead, lit by the day behind them
// (drawn unlit: they glow in the dim nave), brighter toward the top of each light; its uv in metres on the window
const STAINED = /* glsl */`
float sHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 stained(vec2 m) {
  vec2 q = vec2(m.x + m.y, m.y - m.x) / 0.36;                              // diamond quarries in their lead
  vec2 c = floor(q), f = fract(q);
  float e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
  float px = max(length(fwidth(q)), 1e-4);
  float lead = 1.0 - smoothstep(0.03, 0.03 + max(0.05, px * 1.5), e);
  float h = sHash(c), band = fract(m.y / 1.7);
  // calm (her rule: "เราชอบเรียบๆ ไม่ชอบลายเยอะ"): the deep blue of the old glass, a band of ruby and gold every 1.7 m
  vec3 col = band < 0.22 ? (h < 0.6 ? vec3(0.6, 0.11, 0.15) : vec3(0.84, 0.6, 0.2))
           : (h < 0.55 ? vec3(0.11, 0.22, 0.6) : h < 0.9 ? vec3(0.16, 0.32, 0.72) : vec3(0.48, 0.66, 0.86));
  col *= 0.86 + 0.22 * sHash(c + 3.1);
  return mix(col, vec3(0.05, 0.045, 0.04), lead);
}
`;
function stainedMaterial() {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  mat.defines = { USE_UV: '' };
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = STAINED + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = stained(vUv);');
  };
  mat.customProgramCacheKey = () => 'castle-stained';
  return mat;
}

// the plain colours (no pattern): one table for kit.object() and town-merged.js
export const PLAIN = {
  iron: 0x34363a, wood: 0x7a5a3b, timber: 0x4b3323, glass: 0x2b3747, water: 0x1d2c33, rope: 0xb09a72, steel: 0xb3bbc2,
  shutterRed: 0x9a1b15, shutterBlue: 0x224b91, shutterGreen: 0x265732, shutterYellow: 0xc97a1b, timberRed: 0x5f2b1d, timberGrey: 0x5e5247,
};

// ---- making surfaces: every vertex with its normal and its uv in metres (along the surface, up it)
export class Maker {
  constructor() { this.p = []; this.n = []; this.u = []; this.f = null; }
  vert(p, n, uv) {
    const e = this.f;                                                        // (the frame it stands in: turned and moved; none: the world's own)
    if (e) {
      const x = p[0], y = p[1], z = p[2], a = n[0], b = n[1], c = n[2];
      this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      this.n.push(e[0] * a + e[4] * b + e[8] * c, e[1] * a + e[5] * b + e[9] * c, e[2] * a + e[6] * b + e[10] * c);
    } else { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); }
    this.u.push(uv[0], uv[1]);
  }
  // a flat rectangle from o, lu metres along U and lv along V (unit vectors); its face is U x V; uv from (u0, v0)
  rect(o, U, V, lu, lv, u0 = 0, v0 = 0) {
    const n = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
    const P = (a, b) => [o[0] + U[0] * a + V[0] * b, o[1] + U[1] * a + V[1] * b, o[2] + U[2] * a + V[2] * b];
    const c = [P(0, 0), P(lu, 0), P(lu, lv), P(0, lv)], t = [[u0, v0], [u0 + lu, v0], [u0 + lu, v0 + lv], [u0, v0 + lv]];
    for (const i of [0, 1, 2, 0, 2, 3]) this.vert(c[i], n, t[i]);
  }
  // a triangle (counter-clockwise seen from its face), its uvs given
  tri(a, b, c, ua, ub, uc) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1;
    for (const [p, uv] of [[a, ua], [b, ub], [c, uc]]) this.vert(p, [n[0] / l, n[1] / l, n[2] / l], uv);
  }
  // an axis-aligned box, its faces' uv in metres (up the sides; over the top and bottom)
  box(x0, x1, y0, y1, z0, z1, faces = 'xXyYzZ') {
    const X = x1 - x0, Y = y1 - y0, Z = z1 - z0;
    if (faces.includes('X')) this.rect([x1, y0, z1], [0, 0, -1], [0, 1, 0], Z, Y, -z1, y0);
    if (faces.includes('x')) this.rect([x0, y0, z0], [0, 0, 1], [0, 1, 0], Z, Y, z0, y0);
    if (faces.includes('Z')) this.rect([x0, y0, z1], [1, 0, 0], [0, 1, 0], X, Y, x0, y0);
    if (faces.includes('z')) this.rect([x1, y0, z0], [-1, 0, 0], [0, 1, 0], X, Y, -x1, y0);
    if (faces.includes('Y')) this.rect([x0, y1, z1], [1, 0, 0], [0, 0, -1], X, Z, x0, -z1);
    if (faces.includes('y')) this.rect([x0, y0, z0], [1, 0, 0], [0, 0, 1], X, Z, x0, z0);
  }
  // a prism: an outline in (x, z) stood from y0 to y1, caps and sides (sides' u: metres round the outline)
  prism(pts, y0, y1, caps = true) {
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const P = area > 0 ? pts.slice().reverse() : pts;                       // (clockwise in x, z: its sides face out)
    let s = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1e-6) continue;
      this.rect([a[0], y0, a[1]], [(b[0] - a[0]) / l, 0, (b[1] - a[1]) / l], [0, 1, 0], l, y1 - y0, s, y0);
      s += l;
    }
    if (!caps) return;
    const tris = THREE.ShapeUtils.triangulateShape(P.map(([x, z]) => new THREE.Vector2(x, z)), []);
    for (const [i, j, k] of tris) {
      const a = P[i], b = P[j], c = P[k], cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      const [q, r] = cr < 0 ? [b, c] : [c, b];                              // (its top faces up, its bottom down)
      this.tri([a[0], y1, a[1]], [q[0], y1, q[1]], [r[0], y1, r[1]], [a[0], a[1]], [q[0], q[1]], [r[0], r[1]]);
      this.tri([a[0], y0, a[1]], [r[0], y0, r[1]], [q[0], y0, q[1]], [a[0], a[1]], [r[0], r[1]], [q[0], q[1]]);
    }
  }
  // the side of a round thing: radius r0 at y0 to r1 at y1 (a batter when they differ), from angle a0 to a1, smooth round
  round(cx, cz, r0, r1, y0, y1, a0 = 0, a1 = Math.PI * 2, outward = true) {
    const k = Math.max(3, Math.ceil(Math.abs(a1 - a0) * Math.max(r0, r1) / 0.75)), rm = (r0 + r1) / 2;
    const ny = (r0 - r1), nh = (y1 - y0), nl = Math.hypot(ny, nh) || 1, s = outward ? 1 : -1;
    for (let i = 0; i < k; i++) {
      const ta = a0 + (a1 - a0) * i / k, tb = a0 + (a1 - a0) * (i + 1) / k;
      const V = (t, r, y) => [cx + Math.cos(t) * r, y, cz + Math.sin(t) * r];
      const N = (t) => [s * Math.cos(t) * nh / nl, s * ny / nl, s * Math.sin(t) * nh / nl];
      const A0 = V(ta, r0, y0), B0 = V(tb, r0, y0), A1 = V(ta, r1, y1), B1 = V(tb, r1, y1);
      const ua = [-ta * rm, y0], ub = [-tb * rm, y0], uA = [-ta * rm, y1], uB = [-tb * rm, y1];
      // (seen from outside, the angle growing runs to the left: B then A along the bottom)
      const quad = outward ? [[B0, ub, tb], [A0, ua, ta], [A1, uA, ta], [B1, uB, tb]] : [[A0, ua, ta], [B0, ub, tb], [B1, uB, tb], [A1, uA, ta]];
      for (const i2 of [0, 1, 2, 0, 2, 3]) this.vert(quad[i2][0], N(quad[i2][2]), quad[i2][1]);
    }
  }
  // a flat ring (or disc, rIn 0) at height y facing up (or down)
  ring(cx, cz, rIn, rOut, y, up = true, a0 = 0, a1 = Math.PI * 2) {
    const k = Math.max(3, Math.ceil(Math.abs(a1 - a0) * rOut / 0.75));
    for (let i = 0; i < k; i++) {
      const ta = a0 + (a1 - a0) * i / k, tb = a0 + (a1 - a0) * (i + 1) / k;
      const p = (t, r) => [cx + Math.cos(t) * r, y, cz + Math.sin(t) * r], uv = (q) => [q[0], q[2]];
      const oa = p(ta, rOut), ob = p(tb, rOut), ia = p(ta, rIn), ib = p(tb, rIn);
      // (seen from above, with z down the page, the angle growing turns clockwise)
      if (up) { this.tri(oa, ia, ob, uv(oa), uv(ia), uv(ob)); if (rIn > 0) this.tri(ia, ib, ob, uv(ia), uv(ib), uv(ob)); }
      else { this.tri(oa, ob, ia, uv(oa), uv(ob), uv(ia)); if (rIn > 0) this.tri(ia, ob, ib, uv(ia), uv(ob), uv(ib)); }
    }
  }
  // a geometry made elsewhere (position, normal, uv), moved by m; flip: turned to face the other way
  take(g, m, flip = false) {
    const h = g.index ? g.toNonIndexed() : g;
    if (m) h.applyMatrix4(m);
    const P = h.attributes.position, N = h.attributes.normal, U = h.attributes.uv, s = flip ? -1 : 1;
    for (let i = 0; i < P.count; i++) {
      const j = flip ? i - (i % 3) + [0, 2, 1][i % 3] : i;
      this.vert([P.getX(j), P.getY(j), P.getZ(j)], [s * N.getX(j), s * N.getY(j), s * N.getZ(j)], U ? [U.getX(j), U.getY(j)] : [0, 0]);
    }
  }
  // a cone (a spire's or a tower's roof): radius r at y0 to its apex at y0 + h, in bands (its slates' rows narrowing
  // as they go up: u is metres round at each height), from angle a0 to a1; sides: k (0: as many as its size asks)
  cone(cx, cz, r, y0, h, a0 = 0, a1 = Math.PI * 2, k = 0, bands = 0) {
    k = k || Math.max(6, Math.ceil(Math.abs(a1 - a0) * r / 0.75));
    bands = bands || Math.max(2, Math.ceil(h / 2.4));
    const l = Math.hypot(r, h), ny = r / l, nh = h / l;
    const N = (t) => [Math.cos(t) * nh, ny, Math.sin(t) * nh];
    for (let b = 0; b < bands; b++) {
      const f0 = b / bands, f1 = (b + 1) / bands, r0 = r * (1 - f0), r1 = r * (1 - f1), y0b = y0 + h * f0, y1b = y0 + h * f1;
      for (let i = 0; i < k; i++) {
        const ta = a0 + (a1 - a0) * i / k, tb = a0 + (a1 - a0) * (i + 1) / k;
        const V = (t, rr, y) => [cx + Math.cos(t) * rr, y, cz + Math.sin(t) * rr];
        const A0 = V(ta, r0, y0b), B0 = V(tb, r0, y0b), A1 = V(ta, r1, y1b), B1 = V(tb, r1, y1b);
        const q = [[B0, [-tb * r0, y0b], tb], [A0, [-ta * r0, y0b], ta], [A1, [-ta * r1, y1b], ta], [B1, [-tb * r1, y1b], tb]];
        for (const i2 of b === bands - 1 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) this.vert(q[i2][0], N(q[i2][2]), q[i2][1]);
      }
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    return g;
  }
}

export function towerRing(r, merlon) {
  const step = merlon.len + merlon.gap, k = Math.max(4, Math.round(2 * Math.PI * r / step)), a = 2 * Math.PI / k;
  return { k, a, m: a * merlon.len / step };
}

export function createWallKit() {
  const M = { stone: new Maker(), dressing: new Maker(), paving: new Maker(), iron: new Maker(), wood: new Maker() };
  for (const name of ['ashlar', 'slate', 'plaster', 'inStone', 'inPaving', 'timber', 'glass', 'stained', 'water']) M[name] = new Maker();      // (the castle's)
  for (const name of ['plasterButter', 'plasterPeach', 'plasterMint', 'tileRed', 'tileOrange', 'tileOchre', 'tileBrown',
    'shutterRed', 'shutterBlue', 'shutterGreen', 'shutterYellow']) M[name] = new Maker();      // (the town's)
  for (const name of ['wetStone', 'planks', 'hull', 'boatWood', 'rope']) M[name] = new Maker();      // (the river's)
  for (const name of ['hallPlaster', 'hallPaving', 'hallStone', 'hallTimber', 'hallWood', 'parchment', 'leather', 'glow', 'flame',
    'roundels', 'steel']) M[name] = new Maker();                                               // (the districts' buildings: district-kit.js)
  for (const name of ['timberRed', 'timberGrey', 'plasterWhite', 'plasterOchre', 'plasterGrey', 'shingles', 'doorWood']) M[name] = new Maker();      // (the town's houses: town-houses-kit.js)
  for (const name of ['hallBoards', 'boards', 'hay']) M[name] = new Maker();                  // (the inn's: district-inn.js)
  const DEEP = -5;                                                           // m: where what stands in the ground begins
  const SOLID_DEEP = -40;                                                    // m (in its frame): where what she meets of a piece begins

  // ---- frames: where a piece stands ({ x, y, z, yaw }; none: the world's own, as the town wall's pieces always were)
  let F = { x: 0, y: 0, z: 0, yaw: 0 };
  const setFrame = (f) => {
    F = f;
    const e = !f.x && !f.y && !f.z && !f.yaw ? null : new THREE.Matrix4().makeRotationY(f.yaw).setPosition(f.x, f.y, f.z).elements;
    for (const mk of Object.values(M)) mk.f = e;
  };
  const compose = (a, b) => {
    const c = Math.cos(a.yaw), s = Math.sin(a.yaw), bx = b.x || 0, bz = b.z || 0;
    return { x: a.x + bx * c + bz * s, y: a.y + (b.y || 0), z: a.z - bx * s + bz * c, yaw: a.yaw + (b.yaw || 0) };
  };
  // ---- what she meets: each piece's solids, kept with the frame it was made in
  const solids = [], colliders = [];
  const solid = (u0, u1, v0, v1, fn) => {
    const f = F, c = Math.cos(f.yaw), s = Math.sin(f.yaw);
    const xs = [], zs = [];
    for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) { xs.push(f.x + u * c + v * s); zs.push(f.z - u * s + v * c); }
    solids.push({
      box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)],
      at(x, z, out) {
        const dx = x - f.x, dz = z - f.z, u = dx * c - dz * s, v = dx * s + dz * c;
        if (u < u0 || u > u1 || v < v0 || v > v1) return;
        const n0 = out.length;
        fn(u, v, out);
        for (let i = n0; i < out.length; i++) { out[i][0] += f.y; out[i][1] += f.y; }
      },
    });
  };
  const collider = (u, v, r, low, high) => {
    const f = F, c = Math.cos(f.yaw), s = Math.sin(f.yaw);
    colliders.push([f.x + u * c + v * s, f.z - u * s + v * c, r, low + f.y, high + f.y]);
  };

  // ---- a parapet's piece along z on a wall: a merlon (a slit through it) or an embrasure, a dressed coping on each
  const parapetPiece = (x0, x1, y, z0, z1, high, isMerlon) => {
    const cap = 0.22, over = 0.05, top = y + high;
    if (isMerlon && z1 - z0 > 0.9) {
      const zc = (z0 + z1) / 2, w = 0.06, s0 = y + 0.45, s1 = top - cap - 0.3;      // the slit: 12 cm, from 45 cm over the walk
      M.stone.box(x0, x1, y, s0, z0, z1);
      M.stone.box(x0, x1, s0, s1, z0, zc - w, 'xXzZ'); M.stone.box(x0, x1, s0, s1, zc + w, z1, 'xXzZ');
      M.stone.box(x0, x1, s1, top - cap, z0, z1, 'xXyzZ');
    } else M.stone.box(x0, x1, y, top - cap, z0, z1, 'xXzZ');
    M.dressing.box(x0 - over, x1 + over, top - cap, top, z0, z1);
  };
  const clipOut = (a, b, gaps) => {
    let segs = [[a, b]];
    for (const [ga, gb] of gaps) {
      const next = [];
      for (const [u, v] of segs) {
        if (gb <= u + 1e-4 || ga >= v - 1e-4) next.push([u, v]);
        else { if (ga > u + 0.05) next.push([u, ga]); if (gb < v - 0.05) next.push([gb, v]); }
      }
      segs = next;
    }
    return segs;
  };
  const normAng = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const angPos = (a) => { const p = a % (Math.PI * 2); return p < 0 ? p + Math.PI * 2 : p; };

  const kit = {
    // a straight run of wall (openings: optional [[za, zb], ...] along local z where the outer parapet is left open)
    wall({ outer, inner, z0, z1, walk, talus, talusTop, parapet, merlon, gate = null, openings = null, caps = false }) {
      const pave = 0.1, P1 = outer + parapet, step = merlon.len + merlon.gap, mouth = gate ? (gate.mouth || 0) : 0;
      const openList = openings && openings.length ? openings.filter(([a, b]) => b > z0 + 0.05 && a < z1 - 0.05) : null;
      // where she meets it (town-wall-world.js reads the town wall's from its own plan, as it did)
      {
        const merlonAt = (q) => ((q % step) + step) % step < merlon.len;
        const r = gate ? (gate.z1 - gate.z0) / 2 : 0, c = gate ? (gate.z0 + gate.z1) / 2 : 0;
        solid(outer - talus - 0.01, inner, z0, z1, (x, z, out) => {
          if (talus > 0 && x <= outer && !(gate && z > gate.z0 - mouth && z < gate.z1 + mouth)) out.push([SOLID_DEEP, talusTop * (x - (outer - talus)) / talus, 'stone']);
          if (x > outer && x < inner) {
            const isOpen = openList && openList.some(([a, b]) => z > a && z < b);
            const top = !isOpen && x < P1 ? walk + (merlonAt(z - z0) ? merlon.high : merlon.low) : walk;
            if (gate && z > gate.z0 && z < gate.z1) out.push([gate.spring + Math.sqrt(Math.max(0, r * r - (z - c) * (z - c))), top, 'stone']);
            else out.push([SOLID_DEEP, top, 'stone']);
          }
        });
      }
      const runs = gate ? [[z0, gate.z0 - mouth], [gate.z1 + mouth, z1]] : [[z0, z1]];      // (the batter and its cordon cut back round the gate)
      const gw = 1.6;                                                         // m of wall either side of the arch in its slab
      // the body: up to the walk's flags, the gate's slab with its arch through it
      for (const [a, b] of gate ? [[z0, gate.z0 - gw], [gate.z1 + gw, z1]] : runs) M.stone.box(outer, inner, DEEP, walk - pave, a, b, caps ? 'xXyzZ' : 'xXy');
      if (gate) kit.gateSlab({ outer, inner, walk: walk - pave, talus, talusTop, ...gate, gw });
      // the batter: from the field up to the cordon, the gate's passage through it
      if (talus > 0) for (const [a, b] of runs) {
        const s = Math.hypot(talus, talusTop);
        M.stone.rect([outer - talus, 0, a], [0, 0, 1], [talus / s, talusTop / s, 0], b - a, s, a, 0);
        M.stone.box(outer - talus, outer, DEEP, 0, a, b, 'x');                 // (its foot, where the field falls away)
      }
      if (gate && talus > 0) for (const [zz, dir] of [[gate.z0 - mouth, 1], [gate.z1 + mouth, -1]]) {      // the batter's sides at the gate's mouth
        const A = [outer - talus, 0, zz], B = [outer, 0, zz], C = [outer, talusTop, zz];
        if (dir > 0) M.stone.tri(A, B, C, [outer - talus, 0], [outer, 0], [outer, talusTop]);
        else M.stone.tri(A, C, B, [outer - talus, 0], [outer, talusTop], [outer, 0]);
      }
      // the cordon at the batter's top and the string course under the walk, along the outer face
      if (talus > 0) for (const [a, b] of runs) M.dressing.box(outer - 0.24, outer, talusTop - 0.16, talusTop + 0.16, a + (a > z0 ? 0.03 : 0), b - (b < z1 ? 0.03 : 0), 'xyYzZ');      // (its ends just short of the batter's cut: not in one plane with it)
      M.dressing.box(outer - 0.16, outer, walk - 0.75, walk - 0.45, z0, z1, 'xyYzZ');
      // the walk: flags, and a dressed edge on the town side
      M.paving.box(P1, inner - 0.36, walk - pave, walk, z0, z1, 'Y');
      M.dressing.box(inner - 0.36, inner + 0.03, walk - pave, walk + 0.03, z0, z1, 'xXyYzZ');
      // the parapet, open along every slice not in `openings` (at an opening, the walk continues to the outer face)
      for (let s = 0; s < z1 - z0 - 1e-6; s += step) {
        const za = z0 + s, zm = Math.min(z1, za + merlon.len), zb = Math.min(z1, za + step);
        if (!openList) {
          parapetPiece(outer, P1, walk - pave, za, zm, merlon.high + pave, true);
          if (zb > zm) parapetPiece(outer, P1, walk - pave, zm, zb, merlon.low + pave, false);
        } else {
          for (const [ua, ub] of clipOut(za, zm, openList)) parapetPiece(outer, P1, walk - pave, ua, ub, merlon.high + pave, true);
          if (zb > zm) for (const [ua, ub] of clipOut(zm, zb, openList)) parapetPiece(outer, P1, walk - pave, ua, ub, merlon.low + pave, false);
        }
      }
      if (openList) for (const [oa, ob] of openList) M.paving.box(outer, P1, walk - pave, walk, Math.max(z0, oa), Math.min(z1, ob), 'xY');
    },

    // the slab of wall the gate's arch goes through (its two faces, the vault, the jambs' quoins, the voussoirs)
    gateSlab({ outer, inner, walk, talus, talusTop, z0, z1, spring, gw }) {
      const r = (z1 - z0) / 2, zc = (z0 + z1) / 2;
      const s = new THREE.Shape();
      s.moveTo(-r - gw, DEEP); s.lineTo(r + gw, DEEP); s.lineTo(r + gw, walk); s.lineTo(-r - gw, walk); s.lineTo(-r - gw, DEEP);
      const hole = new THREE.Path();
      hole.moveTo(-r, 0); hole.lineTo(-r, spring); hole.absarc(0, spring, r, Math.PI, 0, true); hole.lineTo(r, 0); hole.lineTo(-r, 0);
      s.holes.push(hole);
      const slab = new THREE.ExtrudeGeometry(s, { depth: inner - outer, bevelEnabled: false, curveSegments: 28 });
      M.stone.take(slab, new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(inner, 0, zc));
      // voussoirs round the arch and quoins up its jambs, on both faces, a little proud of them
      const N = 17, gap = 0.016, depth = 0.14, ring = 0.8;
      for (const [x, ry] of [[outer, -Math.PI / 2], [inner, Math.PI / 2]]) {
        const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, zc);
        for (let i = 0; i < N; i++) {
          const ta = Math.PI - i * Math.PI / N - gap, tb = Math.PI - (i + 1) * Math.PI / N + gap;
          const out = ring + (i % 2 ? 0.0 : 0.18);                                // (long and short, as they were laid)
          const v = new THREE.Shape([
            new THREE.Vector2(Math.cos(ta) * r, spring + Math.sin(ta) * r), new THREE.Vector2(Math.cos(ta) * (r + out), spring + Math.sin(ta) * (r + out)),
            new THREE.Vector2(Math.cos(tb) * (r + out), spring + Math.sin(tb) * (r + out)), new THREE.Vector2(Math.cos(tb) * r, spring + Math.sin(tb) * r)]);
          M.dressing.take(new THREE.ExtrudeGeometry(v, { depth, bevelEnabled: false }), m);
        }
        for (let j = 0, y = 0; y < spring - 0.05; j++) {
          const h = Math.min(0.6, spring - y), w = j % 2 ? 0.55 : 0.85;
          for (const side of [-1, 1]) {
            const q = new THREE.Shape([new THREE.Vector2(side * r, y + 0.01), new THREE.Vector2(side * (r + w), y + 0.01),
              new THREE.Vector2(side * (r + w), y + h - 0.01), new THREE.Vector2(side * r, y + h - 0.01)]);
            M.dressing.take(new THREE.ExtrudeGeometry(q, { depth, bevelEnabled: false }), m);
          }
          y += h;
        }
      }
    },

    // a round tower; roof: { h, over }: a cone roof h high, its eaves over m out, in place of the platform and merlons;
    // roof: { h, over, drum, lift }: the platform and its merlons kept, the cone on a round drum `drum` m across its middle,
    // `lift` m high (she climbs onto the merlons and walks round the drum: a cone's tip is no top she could stand on)
    // doors: optional [{ angle (rad outward from tower +x toward +z), y (sill height), w, spring }] to make a hollow
    //        walk-through chamber across the wall walk (and interior stairs when two doors meet at different heights)
    tower({ x, z, r, top, foot = 0, talus, talusTop, walk, parapet, merlon, phase = 0, roof = null, doors = null }) {
      const rAt = (y) => (talus > 0 ? r + talus * (talusTop - y) / talusTop : r), rf = rAt(foot);
      const drum = roof && roof.drum ? roof.drum : 0, R = roof ? (drum || r) + roof.over : r, coneY = drum ? top + roof.lift : top;
      const wallT = Math.min(1.0, r * 0.2), rIn = r - wallT;
      const openDoors = doors && doors.length ? doors.map((d) => {
        const w = d.w ?? 2.8, hw = w / 2, sp = d.y + (d.spring ?? 2.4), da = Math.asin(Math.min(0.72, hw / r));
        return { angle: angPos(d.angle), y: d.y, w, hw, sp, springRel: d.spring ?? 2.4, da, a0: angPos(d.angle - da), a1: angPos(d.angle + da) };
      }).sort((p, q) => p.angle - q.angle) : null;

      let yLo = 0, yHi = 0, ceilY = top, floorAt = null;
      if (openDoors) {
        yLo = Math.min(...openDoors.map((d) => d.y));
        yHi = Math.max(...openDoors.map((d) => d.y));
        const maxPeak = Math.max(...openDoors.map((d) => d.sp + d.hw));
        ceilY = Math.min(top - 0.8, maxPeak + 0.5);
        if (yHi - yLo <= 0.25) {
          floorAt = () => yLo;
        } else {
          // sloped interior landing -> stair -> landing from the lowest door toward the highest
          const dLo = openDoors.reduce((a, b) => (b.y < a.y ? b : a));
          const dHi = openDoors.reduce((a, b) => (b.y > a.y ? b : a));
          const px = Math.cos(dHi.angle) - Math.cos(dLo.angle), pz = Math.sin(dHi.angle) - Math.sin(dLo.angle);
          const pl = Math.hypot(px, pz) || 1, ux = px / pl, uz = pz / pl;
          const projS = (d, edge) => {
            let best = edge > 0 ? -Infinity : Infinity;
            for (const rr of [rIn * 0.96, rIn]) for (const da2 of [-d.da, 0, d.da]) {
              const s = rr * (Math.cos(d.angle + da2) * ux + Math.sin(d.angle + da2) * uz);
              best = edge > 0 ? Math.max(best, s) : Math.min(best, s);
            }
            return best;
          };
          const sLo = Math.max(projS(dLo, 1) + 0.15, -rIn * 0.65);
          const sHi = Math.min(projS(dHi, -1) - 0.15, rIn * 0.65);
          const sA = Math.min(sLo, (sLo + sHi) * 0.5 - 1.0), sB = Math.max(sHi, (sLo + sHi) * 0.5 + 1.0);
          const stepsN = Math.max(2, Math.round((yHi - yLo) / 0.21));
          const stepH = (yHi - yLo) / stepsN, stepGo = (sB - sA) / stepsN;
          floorAt = (dx, dz) => {
            const s = dx * ux + dz * uz;
            if (s <= sA) return yLo;
            if (s >= sB) return yHi;
            const k = Math.min(stepsN - 1, Math.max(0, Math.floor((s - sA) / stepGo)));
            return yLo + (k + 1) * stepH;
          };
          // store stair plan for mesh generation below
          floorAt.plan = { ux, uz, sA, sB, stepsN, stepH, stepGo };
        }
      }

      // where she meets it: the batter, the body (or hollow chamber + vaulted doorways), the merlons / cone roof
      solid(x - rf - 0.1, x + rf + 0.1, z - rf - 0.1, z + rf + 0.1, (u, v, out) => {
        const dx = u - x, dz = v - z, d = Math.hypot(dx, dz);
        if (d >= rf) return;
        if (d > r) { out.push([SOLID_DEEP, talusTop * (1 - (d - r) / talus), 'stone']); return; }
        let tTop = top, topKind = 'stone';
        if (roof && (!drum || d < drum)) { tTop = coneY + roof.h * (1 - d / R); topKind = 'roof'; }
        else if (d > r - parapet) {
          const R0 = towerRing(r, merlon), w = (((Math.atan2(dz, dx) - phase) % R0.a) + R0.a) % R0.a;
          tTop = top + (w < R0.m ? merlon.high : merlon.low);
        }
        if (openDoors && d < rIn) {
          out.push([SOLID_DEEP, floorAt(dx, dz), 'paving']);
          out.push([ceilY, tTop, topKind]);
          return;
        }
        if (openDoors) {
          const ang = angPos(Math.atan2(dz, dx));
          for (const dr of openDoors) {
            const diff = Math.abs(normAng(ang - dr.angle));
            if (diff < dr.da) {
              const frac = (d * Math.sin(diff)) / dr.hw;
              const archTopY = Math.min(ceilY, dr.sp + Math.sqrt(Math.max(0, 1 - frac * frac)) * dr.hw);
              if (archTopY - dr.y >= 1.8) {
                out.push([SOLID_DEEP, dr.y, 'paving']);
                out.push([archTopY, tTop, topKind]);
                return;
              }
            }
          }
        }
        out.push([SOLID_DEEP, tTop, topKind]);
      });

      const sector = (t0, t1, r0, r1, y0, y1, mk) => {
        const pts = [], n = Math.max(2, Math.ceil(Math.abs(t1 - t0) * r1 / 0.4));
        for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n; pts.push([x + Math.cos(t) * r1, z + Math.sin(t) * r1]); }
        for (let i = n; i >= 0; i--) { const t = t0 + (t1 - t0) * i / n; pts.push([x + Math.cos(t) * r0, z + Math.sin(t) * r0]); }
        mk.prism(pts, y0, y1);
      };

      const bodyLow = talus > 0 ? talusTop : foot;
      if (foot > DEEP) M.stone.round(x, z, rf, rf, DEEP, foot);              // (under the batter's foot, where the field falls away)
      if (talus > 0) M.stone.round(x, z, rf, r, foot, talusTop);             // the batter

      if (!openDoors) {
        M.stone.round(x, z, r, r, bodyLow, top);
        if (talus > 0) {
          M.dressing.round(x, z, r + 0.24, r + 0.24, talusTop - 0.16, talusTop + 0.16);
          M.dressing.ring(x, z, r, r + 0.24, talusTop + 0.16, true); M.dressing.ring(x, z, r, r + 0.24, talusTop - 0.16, false);
        }
        if (walk) {
          M.dressing.round(x, z, r + 0.16, r + 0.16, walk - 0.75, walk - 0.45);
          M.dressing.ring(x, z, r, r + 0.16, walk - 0.45, true); M.dressing.ring(x, z, r, r + 0.16, walk - 0.75, false);
        }
      } else {
        // ---- hollow walk-through chamber: unified outer shell from drumBot..top per solidArc & doorway slice (no T-junction slits)
        const rClip = rIn + 0.04, drumBot = Math.min(bodyLow, yLo);
        if (talus > 0) {
          M.dressing.round(x, z, r + 0.24, r + 0.24, talusTop - 0.16, talusTop + 0.16);
          M.dressing.ring(x, z, r, r + 0.24, talusTop + 0.16, true); M.dressing.ring(x, z, r, r + 0.24, talusTop - 0.16, false);
        }
        // find solid wall arcs outside every doorway's angular span (handle sorted intervals cleanly on [0, 2*PI])
        const cuts = [];
        for (const dr of openDoors) {
          const a = dr.angle - dr.da, b = dr.angle + dr.da;
          if (a < 0) { cuts.push([0, b]); cuts.push([a + Math.PI * 2, Math.PI * 2]); }
          else if (b > Math.PI * 2) { cuts.push([a, Math.PI * 2]); cuts.push([0, b - Math.PI * 2]); }
          else cuts.push([a, b]);
        }
        cuts.sort((p, q) => p[0] - q[0]);
        const mergedCuts = [];
        for (const c of cuts) {
          const last = mergedCuts[mergedCuts.length - 1];
          if (last && c[0] <= last[1] + 1e-4) last[1] = Math.max(last[1], c[1]);
          else mergedCuts.push(c.slice());
        }
        const solidArcs = [];
        let cursor = 0;
        for (const [ca, cb] of mergedCuts) {
          if (ca > cursor + 1e-4) solidArcs.push([cursor, ca]);
          cursor = Math.max(cursor, cb);
        }
        if (cursor < Math.PI * 2 - 1e-4) solidArcs.push([cursor, Math.PI * 2]);
        for (const [sa, sb] of solidArcs) {
          M.stone.round(x, z, r, r, drumBot, top, sa, sb, true);
          M.inStone.round(x, z, rIn, rIn, yLo, ceilY, sa, sb, false);
          if (walk && walk - 0.75 > yLo) {
            // string course below the upper walk level, capped cleanly beside any opening cutting it
            const sc0 = walk - 0.75, sc1 = walk - 0.45;
            M.dressing.round(x, z, r + 0.16, r + 0.16, sc0, sc1, sa, sb, true);
            M.dressing.ring(x, z, r, r + 0.16, sc1, true, sa, sb);
            M.dressing.ring(x, z, r, r + 0.16, sc0, false, sa, sb);
            if (sa > 0 || sb < Math.PI * 2 - 1e-4) {
              for (const [ang, flip] of [[sa, false], [sb, true]]) {
                const pa = [x + Math.cos(ang) * r, sc0, z + Math.sin(ang) * r], pb = [x + Math.cos(ang) * (r + 0.16), sc0, z + Math.sin(ang) * (r + 0.16)];
                const pc = [pb[0], sc1, pb[2]], pd = [pa[0], sc1, pa[2]];
                if (flip) { M.dressing.tri(pa, pb, pc, [0, 0], [0.16, 0], [0.16, 0.3]); M.dressing.tri(pa, pc, pd, [0, 0], [0.16, 0.3], [0, 0.3]); }
                else { M.dressing.tri(pa, pc, pb, [0, 0], [0.16, 0.3], [0.16, 0]); M.dressing.tri(pa, pd, pc, [0, 0], [0, 0.3], [0.16, 0.3]); }
              }
            }
          }
        }
        if (walk && walk - 0.75 <= yLo) {
          M.dressing.round(x, z, r + 0.16, r + 0.16, yLo - 0.75, yLo - 0.45);
          M.dressing.ring(x, z, r, r + 0.16, yLo - 0.45, true); M.dressing.ring(x, z, r, r + 0.16, yLo - 0.75, false);
        }
        // chamber ceiling & floor (flat disc or landing + circular steps)
        M.inStone.ring(x, z, 0, rClip, ceilY, false);
        if (!floorAt.plan) {
          M.inPaving.ring(x, z, 0, rClip, yLo - 0.004, true);
          M.stone.ring(x, z, 0, rClip, yLo - 0.25, false);
        } else {
          const { ux, uz, sA, sB, stepsN, stepH, stepGo } = floorAt.plan;
          const chordStrip = (sa, sb, botY, topY) => {
            const a = Math.max(-rClip + 0.02, sa), b = Math.min(rClip - 0.02, sb);
            if (b - a < 0.04) return;
            const n = Math.max(2, Math.ceil((b - a) / 0.35)), pts = [];
            const toW = (s, t) => [x + s * ux - t * uz, z + s * uz + t * ux];
            for (let i = 0; i <= n; i++) { const s = a + (b - a) * i / n, w = Math.sqrt(Math.max(0.01, rClip * rClip - s * s)); pts.push(toW(s, -w)); }
            for (let i = n; i >= 0; i--) { const s = a + (b - a) * i / n, w = Math.sqrt(Math.max(0.01, rClip * rClip - s * s)); pts.push(toW(s, w)); }
            M.inPaving.prism(pts, botY, topY, true);
          };
          chordStrip(-rClip, sA, yLo - 0.25, yLo - 0.004);
          for (let k = 0; k < stepsN; k++) {
            const ya = yLo + k * stepH, yb = yLo + (k + 1) * stepH;
            chordStrip(sA + k * stepGo, sA + (k + 1) * stepGo + 0.02, Math.max(yLo - 0.25, ya - 0.12), yb - 0.004);
          }
          chordStrip(sB, rClip, Math.max(yLo - 0.25, yHi - 0.45), yHi - 0.004);
        }
        // each arched doorway: apron below sill, threshold sill, jamb reveals, spandrels + soffit, curved voussoirs & quoins
        const SLICES = 12, pt = (ang, rr, yy) => [x + Math.cos(ang) * rr, yy, z + Math.sin(ang) * rr];
        const cylN = (ang) => [Math.cos(ang), 0, Math.sin(ang)];
        for (const dr of openDoors) {
          const a0 = dr.angle - dr.da, a1 = dr.angle + dr.da;
          if (dr.y > yLo + 0.01) M.inStone.round(x, z, rIn, rIn, yLo, dr.y, a0, a1, false);
          // threshold sill (6 mm below exact walk height to stay flush with zero coplanar overlap)
          const sillTop = dr.y - 0.006, sillBot = Math.min(dr.y - 0.35, yLo - 0.25);
          {
            const n = 6, pts = [], sa0 = a0 - 0.004, sa1 = a1 + 0.004;
            for (let i = 0; i <= n; i++) { const t = sa0 + (sa1 - sa0) * i / n; pts.push([x + Math.cos(t) * (r + 0.04), z + Math.sin(t) * (r + 0.04)]); }
            for (let i = n; i >= 0; i--) { const t = sa0 + (sa1 - sa0) * i / n; pts.push([x + Math.cos(t) * (rIn - 0.04), z + Math.sin(t) * (rIn - 0.04)]); }
            M.paving.prism(pts, sillBot, sillTop, true);
          }
          // jamb reveals (in dressing) at a0 and a1 from sill up to springing height, wound to face INTO the doorway
          for (const [ang, flip] of [[a0, true], [a1, false]]) {
            const P0 = pt(ang, rIn - 0.01, dr.y - 0.02), P1 = pt(ang, r + 0.01, dr.y - 0.02), P2 = pt(ang, r + 0.01, dr.sp + 0.01), P3 = pt(ang, rIn - 0.01, dr.sp + 0.01);
            const u = (p) => [Math.hypot(p[0] - x, p[2] - z), p[1]];
            if (flip) { M.dressing.tri(P0, P1, P2, u(P0), u(P1), u(P2)); M.dressing.tri(P0, P2, P3, u(P0), u(P2), u(P3)); }
            else { M.dressing.tri(P0, P2, P1, u(P0), u(P2), u(P1)); M.dressing.tri(P0, P3, P2, u(P0), u(P3), u(P2)); }
          }
          // outer apron (drumBot..dr.y) & vaulted arch spandrels (outer M.stone up to top, inner M.inStone) & soffit (M.dressing)
          for (let i = 0; i < SLICES; i++) {
            const t0 = a0 + (a1 - a0) * i / SLICES, t1 = a0 + (a1 - a0) * (i + 1) / SLICES;
            const n0 = cylN(t0), n1 = cylN(t1);
            if (dr.y > drumBot + 0.01) {
              const B0 = pt(t0, r, drumBot), B1 = pt(t1, r, drumBot), T1 = pt(t1, r, dr.y), T0 = pt(t0, r, dr.y);
              M.stone.vert(B0, n0, [-t0 * r, drumBot]); M.stone.vert(T1, n1, [-t1 * r, dr.y]); M.stone.vert(B1, n1, [-t1 * r, drumBot]);
              M.stone.vert(B0, n0, [-t0 * r, drumBot]); M.stone.vert(T0, n0, [-t0 * r, dr.y]); M.stone.vert(T1, n1, [-t1 * r, dr.y]);
            }
            const u0 = -1 + 2 * i / SLICES, u1 = -1 + 2 * (i + 1) / SLICES;
            const ay0 = Math.min(ceilY - 0.04, dr.sp + Math.sqrt(Math.max(0, 1 - u0 * u0)) * dr.hw);
            const ay1 = Math.min(ceilY - 0.04, dr.sp + Math.sqrt(Math.max(0, 1 - u1 * u1)) * dr.hw);
            const Oa = pt(t0, r, ay0), Ob = pt(t1, r, ay1), Oc = pt(t1, r, top), Od = pt(t0, r, top);
            M.stone.vert(Oa, n0, [-t0 * r, ay0]); M.stone.vert(Oc, n1, [-t1 * r, top]); M.stone.vert(Ob, n1, [-t1 * r, ay1]);
            M.stone.vert(Oa, n0, [-t0 * r, ay0]); M.stone.vert(Od, n0, [-t0 * r, top]); M.stone.vert(Oc, n1, [-t1 * r, top]);
            const Ia = pt(t0, rIn, ay0), Ib = pt(t1, rIn, ay1), Ic = pt(t1, rIn, ceilY), Id = pt(t0, rIn, ceilY);
            M.inStone.tri(Ia, Ib, Ic, [-t0 * rIn, ay0], [-t1 * rIn, ay1], [-t1 * rIn, ceilY]);
            M.inStone.tri(Ia, Ic, Id, [-t0 * rIn, ay0], [-t1 * rIn, ceilY], [-t0 * rIn, ceilY]);
            M.dressing.tri(Ia, Oa, Ob, [-t0 * rIn, 0], [-t0 * r, 1], [-t1 * r, 1]);
            M.dressing.tri(Ia, Ob, Ib, [-t0 * rIn, 0], [-t1 * r, 1], [-t1 * rIn, 0]);
          }
          // proud dressed-stone arch voussoirs & jamb quoins curved cleanly along the outer tower cylinder
          const Nv = 11, vGap = 0.018, ringW = 0.28, arcHW = dr.da * r;
          const rInV = r - 0.05, rOutV = r + 0.09;
          const emitQuad = (A, B, C, D, ua, ub, uc, ud, outRef) => {
            const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
            const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
            if (n[0] * outRef[0] + n[1] * outRef[1] + n[2] * outRef[2] >= 0) {
              M.dressing.tri(A, B, C, ua, ub, uc); M.dressing.tri(A, C, D, ua, uc, ud);
            } else {
              M.dressing.tri(A, C, B, ua, uc, ub); M.dressing.tri(A, D, C, ua, ud, uc);
            }
          };
          for (let i = 0; i < Nv; i++) {
            const ta = Math.PI - i * Math.PI / Nv - vGap, tb = Math.PI - (i + 1) * Math.PI / Nv + vGap;
            const outW = ringW + (i % 2 ? 0.0 : 0.08);
            const corners = [
              [Math.cos(ta) * arcHW, Math.min(ceilY - 0.04, dr.sp + Math.sin(ta) * dr.hw)],
              [Math.cos(ta) * (arcHW + outW), Math.min(top - 0.1, dr.sp + Math.sin(ta) * (dr.hw + outW))],
              [Math.cos(tb) * (arcHW + outW), Math.min(top - 0.1, dr.sp + Math.sin(tb) * (dr.hw + outW))],
              [Math.cos(tb) * arcHW, Math.min(ceilY - 0.04, dr.sp + Math.sin(tb) * dr.hw)],
            ];
            const O = corners.map(([s, yv]) => pt(dr.angle + s / r, rOutV, yv));
            const I = corners.map(([s, yv]) => pt(dr.angle + s / r, rInV, yv));
            const cen = [0, 0, 0];
            for (const p of [...O, ...I]) { cen[0] += p[0] / 8; cen[1] += p[1] / 8; cen[2] += p[2] / 8; }
            const ref = (pts) => {
              const m = [0, 0, 0];
              for (const p of pts) { m[0] += p[0] / 4; m[1] += p[1] / 4; m[2] += p[2] / 4; }
              return [m[0] - cen[0], m[1] - cen[1], m[2] - cen[2]];
            };
            const uvs = corners.map(([s, yv]) => [s, yv]);
            emitQuad(O[0], O[1], O[2], O[3], uvs[0], uvs[1], uvs[2], uvs[3], ref(O));
            emitQuad(I[0], I[1], I[2], I[3], uvs[0], uvs[1], uvs[2], uvs[3], ref(I));
            for (let k = 0; k < 4; k++) {
              const nk = (k + 1) % 4;
              const sidePts = [O[k], O[nk], I[nk], I[k]];
              const horiz = Math.abs(corners[nk][0] - corners[k][0]) >= Math.abs(corners[nk][1] - corners[k][1]);
              const ua = horiz ? [corners[k][0], 0] : [0, corners[k][1]];
              const ub = horiz ? [corners[nk][0], 0] : [0, corners[nk][1]];
              const uc = horiz ? [corners[nk][0], rOutV - rInV] : [rOutV - rInV, corners[nk][1]];
              const ud = horiz ? [corners[k][0], rOutV - rInV] : [rOutV - rInV, corners[k][1]];
              emitQuad(O[k], O[nk], I[nk], I[k], ua, ub, uc, ud, ref(sidePts));
            }
          }
          for (let j = 0, qy = dr.y; qy < dr.sp - 0.05; j++) {
            const qh = Math.min(0.5, dr.sp - qy), qw = j % 2 ? 0.22 : 0.34, dq = qw / r;
            sector(a0 - dq, a0 + 0.005, rInV, rOutV, qy + 0.01, qy + qh - 0.01, M.dressing);
            sector(a1 - 0.005, a1 + dq, rInV, rOutV, qy + 0.01, qy + qh - 0.01, M.dressing);
            qy += qh;
          }
        }
      }
      if (roof) {
        // the wall's head (or the drum's): a dressed cornice, the eaves' underside over it, the cone of slates, an iron
        // finial at its tip
        const rr = drum || r;
        if (drum) M.stone.round(x, z, drum, drum, top - 0.2, coneY);
        M.dressing.round(x, z, rr + 0.14, rr + 0.14, coneY - 0.42, coneY - 0.12);
        M.dressing.ring(x, z, rr, rr + 0.14, coneY - 0.12, true); M.dressing.ring(x, z, rr, rr + 0.14, coneY - 0.42, false);
        M.wood.ring(x, z, rr, R, coneY, false);
        M.slate.cone(x, z, R, coneY, roof.h);
        const tip = coneY + roof.h;
        M.iron.take(new THREE.CylinderGeometry(0.05, 0.09, 2.4, 8).translate(x, tip + 0.7, z));
        M.iron.take(new THREE.SphereGeometry(0.16, 10, 8).translate(x, tip + 0.55, z));
        if (!drum) return;
      }
      M.paving.ring(x, z, drum, r - parapet, top, true);                     // the platform
      // the ring of merlons and embrasures, copings over them
      const { k, a, m } = towerRing(r, merlon), rin = r - parapet;
      for (let i = 0; i < k; i++) {
        const t0 = phase + i * a, tm = t0 + m, t1 = t0 + a, cap = 0.22, slit = 0.12 / r;
        const hi = top + merlon.high, lo = top + merlon.low, tc = (t0 + tm) / 2;
        sector(t0, tc - slit / 2, rin, r, top, hi - cap, M.stone); sector(tc + slit / 2, tm, rin, r, top, hi - cap, M.stone);
        sector(tc - slit / 2, tc + slit / 2, rin, r, top, top + 0.45, M.stone); sector(tc - slit / 2, tc + slit / 2, rin, r, hi - cap - 0.3, hi - cap, M.stone);
        sector(t0, tm, rin - 0.05, r + 0.05, hi - cap, hi, M.dressing);
        sector(tm, t1, rin, r, top, lo - cap, M.stone);
        sector(tm, t1, rin - 0.05, r + 0.05, lo - cap, lo, M.dressing);
      }
    },

    // a garrison cannon: its barrel of iron with its rings, its carriage of two cheeks on four trucks
    cannon({ x, y, z, yaw }) {
      const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
      const put = (mk, g) => mk.take(g, m);
      collider(x, z, 0.8, y - 0.1, y + 1.4);
      const axisZ = (g) => { g.rotateX(Math.PI / 2); return g; };
      const ironRound = (r0, r1, len, zc) => { const g = axisZ(new THREE.CylinderGeometry(r1, r0, len, 18, 1)); g.translate(0, 0.86, zc); return g; };
      put(M.iron, ironRound(0.27, 0.2, 2.3, 0.35));                           // the barrel, breech to muzzle (+z)
      for (const [zc, rr] of [[-0.55, 0.3], [0.05, 0.27], [1.42, 0.25]]) put(M.iron, ironRound(rr, rr, 0.1, zc));   // its rings and its swell
      { const g = new THREE.SphereGeometry(0.27, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); g.rotateX(-Math.PI / 2); g.translate(0, 0.86, -0.8); put(M.iron, g); }   // the breech
      { const g = new THREE.SphereGeometry(0.09, 10, 8); g.translate(0, 0.86, -1.1); put(M.iron, g); }      // the cascabel
      { const g = new THREE.CylinderGeometry(0.07, 0.07, 0.8, 10); g.rotateZ(Math.PI / 2); g.translate(0, 0.86, -0.05); put(M.iron, g); }   // the trunnions
      for (const sx of [-0.29, 0.29]) {                                       // the cheeks: stepped up toward the trunnions
        const s = new THREE.Shape([new THREE.Vector2(-1.0, 0.3), new THREE.Vector2(0.55, 0.3), new THREE.Vector2(0.55, 0.82), new THREE.Vector2(0.15, 0.82),
          new THREE.Vector2(-0.2, 0.66), new THREE.Vector2(-0.55, 0.62), new THREE.Vector2(-1.0, 0.45)]);
        const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false });
        g.rotateY(-Math.PI / 2); g.translate(sx + 0.06, 0, 0);                // (shape: z along, y up; 12 cm thick across x)
        put(M.wood, g);
      }
      const bx = new Maker(); bx.box(-0.29, 0.29, 0.34, 0.44, 0.25, 0.5); bx.box(-0.29, 0.29, 0.34, 0.44, -0.9, -0.65);      // the transoms
      bx.box(-0.42, 0.42, 0.2, 0.32, 0.3, 0.46); bx.box(-0.42, 0.42, 0.2, 0.32, -0.86, -0.7);                                 // the axletrees
      put(M.wood, bx.geometry());
      for (const sx of [-0.45, 0.45]) for (const sz of [0.38, -0.78]) {      // the trucks
        const g = new THREE.CylinderGeometry(0.2, 0.2, 0.1, 16); g.rotateZ(Math.PI / 2); g.translate(sx, 0.2, sz); put(M.wood, g);
      }
    },

    // ---- frames and what she meets (the castle's: see the header)
    M, parapetPiece, solids, colliders, solid, collider, DEEP, SOLID_DEEP,
    at(f, fn) { const was = F; setFrame(compose(was, f)); try { fn(); } finally { setFrame(was); } },
    run(A, B, y, fn) {
      const dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz);
      kit.at({ x: A[0], y, z: A[1], yaw: Math.atan2(dx / L, dz / L) }, () => fn(L));
    },
    solidsAt(x, z, out) { for (const q of solids) if (x >= q.box[0] && x <= q.box[1] && z >= q.box[2] && z <= q.box[3]) q.at(x, z, out); return out; },

    object(only = null) {
      const group = new THREE.Group();
      group.name = 'town-wall';
      const mats = {
        stone: stoneMaterial('stone'), dressing: stoneMaterial('dressing'), paving: stoneMaterial('paving'),
        iron: new THREE.MeshLambertMaterial({ color: PLAIN.iron }), wood: new THREE.MeshLambertMaterial({ color: PLAIN.wood }),
      };
      const extra = {                                                        // (the castle's, made only where a piece uses them)
        ashlar: () => stoneMaterial('ashlar'), slate: () => stoneMaterial('slate'), plaster: () => stoneMaterial('plaster'),
        inStone: () => stoneMaterial('inStone'), inPaving: () => stoneMaterial('inPaving'),
        timber: () => new THREE.MeshLambertMaterial({ color: PLAIN.timber }),
        glass: () => new THREE.MeshLambertMaterial({ color: PLAIN.glass }),
        stained: () => stainedMaterial(),
        water: () => new THREE.MeshLambertMaterial({ color: PLAIN.water }),
        plasterButter: () => stoneMaterial('plasterButter'), plasterPeach: () => stoneMaterial('plasterPeach'), plasterMint: () => stoneMaterial('plasterMint'),
        tileRed: () => stoneMaterial('tileRed'), tileOrange: () => stoneMaterial('tileOrange'), tileOchre: () => stoneMaterial('tileOchre'), tileBrown: () => stoneMaterial('tileBrown'),
        shutterRed: () => new THREE.MeshLambertMaterial({ color: PLAIN.shutterRed }), shutterBlue: () => new THREE.MeshLambertMaterial({ color: PLAIN.shutterBlue }),
        shutterGreen: () => new THREE.MeshLambertMaterial({ color: PLAIN.shutterGreen }), shutterYellow: () => new THREE.MeshLambertMaterial({ color: PLAIN.shutterYellow }),
        wetStone: () => stoneMaterial('wetStone'), planks: () => stoneMaterial('planks'), hull: () => stoneMaterial('hull'), boatWood: () => stoneMaterial('boatWood'),
        rope: () => new THREE.MeshLambertMaterial({ color: PLAIN.rope }),
        hallPlaster: () => stoneMaterial('hallPlaster'), hallPaving: () => stoneMaterial('hallPaving'), hallStone: () => stoneMaterial('hallStone'),
        hallBoards: () => stoneMaterial('hallBoards'), boards: () => stoneMaterial('boards'), hay: () => stoneMaterial('hay'),
        hallTimber: () => lampMaterial('hallTimber', 0x4d3424), hallWood: () => lampMaterial('hallWood', 0x80593a),
        parchment: () => lampMaterial('parchment', 0xeadcb6), leather: () => lampMaterial('leather', 0x6f3b27),
        glow: () => new THREE.MeshBasicMaterial({ color: 0xffc27a }), flame: () => flameMaterial(), roundels: () => roundelsMaterial(),
        steel: () => new THREE.MeshLambertMaterial({ color: PLAIN.steel }),
        timberRed: () => new THREE.MeshLambertMaterial({ color: PLAIN.timberRed }), timberGrey: () => new THREE.MeshLambertMaterial({ color: PLAIN.timberGrey }),
        plasterWhite: () => stoneMaterial('plasterWhite'), plasterOchre: () => stoneMaterial('plasterOchre'), plasterGrey: () => stoneMaterial('plasterGrey'),
        shingles: () => stoneMaterial('shingles'), doorWood: () => stoneMaterial('doorWood'),
      };
      const LIGHTS = ['stained', 'glass', 'glow', 'flame', 'roundels'];       // (seen through, or giving light: no shadow of their own)
      for (const [name, mk] of Object.entries(M)) {
        if (!mk.p.length || (only && !only.includes(name))) continue;
        const mat = mats[name] || (mats[name] = extra[name]());
        mat.name = name;
        const mesh = new THREE.Mesh(mk.geometry(), mat);
        mesh.name = name; mesh.castShadow = !LIGHTS.includes(name); mesh.receiveShadow = !['stained', 'glow', 'flame', 'roundels'].includes(name);
        group.add(mesh);
      }
      return group;
    },
  };
  return kit;
}
