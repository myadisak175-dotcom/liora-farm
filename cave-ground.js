/* ==========================================================================
   cave-ground.js  —  the ground of a room of the caves' kit: its rock, its laid stone, and what lies on its floors

     const ground = await createCaveGround({ floor, scale, sprite, look, haze, overgrown, blocks })
       floor    the room's floor map (cave-level.js' header: spans; fl in cm) with what lies on it: `kinds` (the kinds of
                ground this room has, as tools/make-cave-room.py baked them from its GROUNDS: name, picture, tile, tint,
                grey, ragged, grows, mean, at), `paint` and, with more than three kinds, `paint2` (how much of each kind
                on each span)
       scale    what the baked light was divided by (bin.lightScale)
       sprite   { uSprPos, uSprCol }: the one light that moves (cave-light.js' uniforms, shared)
       look     the room's own colours (GROUND_LOOK, below; a room's description may change any of them, and may give a
                kind of ground its own tint by the kind's name: "moss": [r, g, b])
       haze     the mist in the rock's clefts (cave-haze.js; null: none): the rock is drawn seen through it
       overgrown  the room's json "overgrown" ({ colour }; left out: none): moss on its laid stone, where the bake says
       mouths   the room's json "mouths" (left out: none). Where one is open to a room that LOOKS OTHERWISE (the bake hands
                that room's "look" with it; since 30 Nov 2026, the blue moon fountain hall off the green temple's court),
                this room's rock, floor, laid stone, rim and fog are eased into that room's over EASE m before the mouth's
                plane, half and half on it: each room drawn so, the two meet with nothing to tell where
       blocks   the room's json "blocks" (left out: none): the set of blocks its laid stone is made of (tools/make-cave-blocks.py:
                moon, fire, ruin, rubble; assets/ground/cave-blocks.json). None: the boss hall's picture, as before
     new THREE.Mesh(geometry, ground.material)
       geometry: position, normal, aLight (rgb: the light baked on it; a: a step's or a carved thing's own tone, 0.5 none;
                 on other laid stone of an overgrown room: how much moss, from 0.5, none, to 1),
                 aInfo (r: laid stone or rock: a ramp across the laid stone's edge, 0.5 at the edge itself; g: how open to
                 the room, b: on a step, from its back, 0, to its edge, 1; on carved stone: how much moss; a: 1 a step,
                 0.5 carved stone, 0 the rest)
     ground.reads     for whatever grows from the ground (cave-grass.js): see THE GROUND READ BY WHAT GROWS, below

   One job: one material for the whole rock of any kit room (tools/make-cave-room.py bakes the mesh), so a room brings no
   drawing code of its own. (Until the kit each room had its own: fang-hall.js, cave-hall.js, boss-hall.js; their looks are
   where this one's come from.) What it draws:
     natural rock   the cliffs' brush-painted rock (cliff-paint.webp) laid on from two sides, finer copies of it up close;
                    the roof the same rock from above, darker
     its floors     damp stone, and over it WHAT LIES THERE: the room's kinds of ground, each its own picture, laid one
                    over another in the bake's order (the ways' plain ground, fallen leaves, moss, turf, earth, sand: whichever
                    the room has), their edges ragged by the stone under them, melting into one another where they meet
                    (READ.layers: the damp stone shows only where little is painted); read smooth from pictures of the
                    paint, not from the mesh's corners (FLOORS OVER ONE ANOTHER, below)
     laid stone     where the bake says built: blocks on its faces (the room's set, below; or the boss hall's picture, for
                    its joints and patches only: the stone's colour is the look's `built`); underfoot the ways' plain ground (WALK: the ground kind
                    paving's own picture, in its own colour, as light as `built`); where it faces down (an arch's
                    soffit, a bridge's or a balcony's underside) the room's set seen from below (a room without a set:
                    the boss hall's slabs, as before, where it faces straight down); its edge against the
                    rock is cut sharp where it was drawn (what lies on the floor beside it runs up to that edge), but
                    where its top lies level with the floor beside it the two melt over a hand's breadth
     steps          the bake's real steps (a way with "steps"): each its own worn stone, a little lighter or darker than
                    the next, dark at its back under the step above, a light line along its edge
     carved stone   what the bake carved finer than the room's cells (a statue): worn stone with no joints
     moss on it     an overgrown room (tools/make-cave-room.py's "overgrown"): the moss's own picture laid on the laid
                    and carved stone where the bake says moss grows (on what faces up, hanging down the faces from
                    their top edges), its edge ragged by the stone's own grain. A room without it: as it was
     the light      baked (the lamps with their shadows, the dark's own); the sprite's; a faint edge where the rock turns
                    away from the eye; the dark of the cave far off; the mist in a room's clefts (cave-haze.js), the
                    rock seen through it
   The water is cave-water.js', the grass cave-grass.js', a fall's spray cave-mist.js'; the things in a room are other
   files' (to come).

   A SET OF BLOCKS (since 30 Nov 2026; the user, of the one picture on every kit room's laid stone, which came round every
   3.3 m and showed a great wall as a grid of the very same blocks: "ดู ซ้ำ กัน ไหม"; she chose sets of their own for the
   zones, and the repeat broken). A room's description says which ("blocks": tools/make-cave-room.py hands it on), and the
   set is a picture and a map (tools/make-cave-blocks.py, which says how each is painted): the picture is laid on the
   faces from the two sides as the old one is, its light only; the map says which block a spot is in and which repeat of
   the picture that block's own copy lies in (one that runs over the picture's edge is one block, not two), so every
   block of every repeat takes a tone of its own (blockTone: its number and its repeat, hashed; "vary"). A great wall
   shows the same shapes, never the same blocks light and dark again. Over that, soft dark patches metres across and
   upright streaks down the wall ("stain", "streak"), read from the rock's own painted picture, blurred, over tens of
   metres: they never come round with the blocks. The set's "value" sets how light its stone is against the look's
   `built`. Its numbers are in assets/ground/cave-blocks.json (the tool writes them). A room that says none: as before.
   ITS UNDERSIDES (since 30 Nov 2026; the user, shown that every zone's undersides still wore the boss hall's one picture
   of square slabs, a ceiling grid coming round every 2.4 m, and asked to design them: "1 น่าทำ ออกแบบให้หน่อยได้ไหม"):
   what faces down wears the same set, seen from below, each block its own tone as on the walls, its soft stains a little
   more ("soot": smoke and damp gather under stone) and the whole a little darker ("under"). Under an arch its courses
   run along the arch, as the side's courses do: which way an underside curves is read from how its normal turns from
   pixel to pixel (an arch spanning along x turns its normal's x: its courses along z; a flat underside: along x). As a
   face turns down the side's courses fade into these over 40..50 degrees, so an arch's crown is never one row of the
   picture stretched across it (the slabs were laid there for that, and only where it faced straight down).

   A KIND OF GROUND is not written here: the shader is made for the kinds the room's bake lists, so a new kind is a line
   in the tool's GROUNDS and a picture in assets/ground/ (a room may have seven at once: three in `paint`'s r, g, b, four
   in `paint2`).

   THE GROUND READ BY WHAT GROWS. Above the ground the meadow and its grass read one map (stylized-grassfield.js: the
   ground's colour at a spot, and how much grass grows there), so a blade has no root to be seen and the grass thins out
   into earth instead of stopping at a line. Here the same: what grows reads THIS ground, the very paint and pictures its
   own shader reads, by the very same lines of shader. READ (below) is those lines, written once: where a spot's paint
   lies in the sheets' pictures, the stone under everything, how much of a kind shows at a spot, its picture's colour
   there. This file's fragment shader is put together from them, and so is cave-grass.js' vertex shader (with `reads`:
   the kinds, the uniforms themselves, their declarations, and which sheet a spot's floor is on).

   FLOORS OVER ONE ANOTHER. The floor map keeps a column's spans lowest first, so one floor is span 0 here and span 1
   three columns on, where a tunnel runs under it. Read smooth (between columns) from that, a floor's paint would mix
   with another floor's. So the spans are laid out anew as SHEETS: a floor keeps one sheet from column to column
   (followed from each span to its neighbours at about its height; a way that winds over itself changes sheet once, on
   its laid stone, where no paint lies), every sheet's edge carried two columns on (so the paint runs to the walls'
   feet). Pictures hold the sheets side by side: the floors' heights, and their paint; a bit of floor takes the paint of
   the sheet whose floor is at its own height.
   ========================================================================== */
import * as THREE from 'three';
import { HAZE_VS, HAZE_FS } from './cave-haze.js';

export const GROUND_LOOK = {
  fog: '#0a1420', fogDensity: 0.018, rim: '#2b4d68',
  rock: [0.8, 0.85, 0.95], floor: [0.62, 0.66, 0.74],
  built: [0.62, 0.63, 0.66],                         // the colour of laid stone (old pale stone; the boss hall's: about 0.2, 0.22, 0.28)
  rockTile: [13, 7],                                 // m: one repeat of the rock's painted picture, along a wall and up it (a great hall's: larger, or its walls show the repeat)
};
// what laid stone shows underfoot (a bridge's deck, a court, a landing): the ways' plain ground, the very picture of the
// ground kind "paving" (tools/make-cave-room.py GROUNDS; painted by tools/make-path-paint.py cave: the hill village's ways'
// brush in the colours of the rock the user sent: keep the two alike), read in its own colour divided by its mean light
// (norm), times the look's `built`. Until 29 Nov 2026: the boss hall's slabs (the user, of the gate and the green hall:
// "Texture อิฐอะ อยู่บนสิ่งปลูกสร้างคือสวย พออยู่บนทางเดินไม่สวย"; "เราชอบเรียบๆ ไม่ชอบลายเยอะ แค่สิ่งก่อสร้างก็ตาลายแล้ว")
export const WALK = { picture: 'cave-walk-paint.webp', tile: 4.0, norm: 0.4004 };
const NONE = -32768;
const EASE = 6.0;             // m before a mouth over which a room's look is eased into the next room's (half and half on its plane)

const loadTex = (url) => new Promise((res) => {
  new THREE.TextureLoader().load(url, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 4; t.needsUpdate = true; res(t);
  }, undefined, () => res(null));
});
// a set's map (which block a spot is in): read as it is, never blended (a blend of two blocks' numbers is a third's)
const loadMap = (url) => new Promise((res) => {
  new THREE.TextureLoader().load(url, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
    t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; res(t);
  }, undefined, () => res(null));
});
// the sets of blocks (tools/make-cave-blocks.py writes them): fetched once for every room
const SETS = new Map();
const blockSets = (ground) => {
  if (!SETS.has(ground)) SETS.set(ground, fetch(ground + 'cave-blocks.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
  return SETS.get(ground);
};
const hex3 = (h) => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); };
export const num = (v) => { const s = String(+(+v).toFixed(5)); return /[.e]/.test(s) ? s : s + '.0'; };      // a figure as a shader reads one

// ---- READ: the ground at a spot, in shader text, written once (see THE GROUND READ BY WHAT GROWS). In scope where these
// are used: `xz` (the spot), `sheet` (which sheet its floor is on), `pc` and `pd` (the paint there), `rag` (the stone's
// own, for a ragged edge), LUM. `read(sampler, uv)` is how a picture is read there: plainly in a fragment shader; from a
// smaller copy of it in a vertex shader (one read stands for a whole tuft's foot)
const AT = ['pc.r', 'pc.g', 'pc.b', 'pd.r', 'pd.g', 'pd.b', 'pd.a'];
const plain = (s, uv) => `texture2D(${s}, ${uv})`;
export const READ = {
  // where the spot's paint lies in the sheets' pictures
  where: 'vec2((clamp((xz.y - uMapBox.y) * uMapBox.z, uHalf, 1.0 - uHalf) + sheet) / float(SHEETS), (xz.x - uMapBox.x) * uMapBox.w)',
  // the paint there
  paint: (kinds, at) => `vec4 pc = texture2D(uFloorP, ${at});${kinds.some((k) => k.at > 2) ? ` vec4 pd = texture2D(uFloorP2, ${at});` : ''}`,
  // the damp stone under everything, and what it does to an edge
  stone: (read = plain, tint = 'uFloorTint') => `${read('uCliff', 'xz * uCliffTile.x * 1.9 + 0.11')}.rgb * ${tint} * (0.6 + 0.8 * ${read('uCliff', 'xz * uCliffTile.x * 7.0 + 0.71')}.r)`,
  rag: '(dot(stone, LUM) - 0.3) * 1.8',
  // how much of a kind shows at the spot (0: none of it; 1: all)
  shows: (k) => `smoothstep(0.32, 0.62, ${AT[k.at]} + rag * ${num(k.ragged)})`,
  // its picture's colour there, tinted (kind number i of the room's)
  colour: (k, i, read = plain) => {
    const tex = `${read(`uK${i}`, `xz * ${num(1 / k.tile)}`)}.rgb`;
    return `${k.grey ? `vec3(dot(${tex}, LUM) / ${num(k.grey)})` : k.norm ? `(${tex} / ${num(k.norm)})` : tex} * uKT${i}`;
  },
  // how the kinds lie on one another at the spot, from the last laid down to the first: each over what is under it, as
  // much as it shows. Where they all fade at once (a seam: two kinds meeting, each fading out by itself) the stone under
  // them is NOT let through: that share goes to the kinds there, by how much of each the paint says lies there, so they
  // melt into one another (until 29 Nov 2026 a dark line of damp stone showed between them: the user, "รอยต่อแต่ละ
  // texture มันไม่ blend กัน"). The stone shows only where little is painted. After it, in scope: gw{i} (how much of kind
  // i is seen there; they and gbare sum to 1), gc{i} (its colour; read only where it lies), gbare, gcol (the ground's
  // colour there, the stone's share in it). (tools/make-cave-room.py's lying() is the same, for where grass grows)
  layers: (kinds, read = plain) => {
    const per = kinds.map((k, i) => [k, i]).reverse().map(([k, i]) => `
  float gm${i} = ${AT[k.at]}, gw${i} = 0.0; vec3 gc${i} = vec3(0.0);      // ${k.name}
  ga = ${READ.shows(k)}; gw${i} = ga * gleft; gleft *= 1.0 - ga; gtotal += gm${i};
  if (gw${i} > 0.0 || gm${i} > 0.004) { gc${i} = ${READ.colour(k, i, read)}; gcol += gc${i} * gw${i}; gpool += gc${i} * gm${i}; }`).join('');
    return `
  float ga, gleft = 1.0, gtotal = 0.0; vec3 gcol = vec3(0.0), gpool = vec3(0.0);${per}
  float gbare = gleft * (1.0 - smoothstep(0.32, 0.62, gtotal + rag * 0.3));
  float gfill = (gleft - gbare) / max(gtotal, 1e-3);
  gcol += gpool * gfill + stone * gbare;${kinds.map((k, i) => ` gw${i} += gm${i} * gfill;`).join('')}`;
  },
  // what a shader that reads the ground declares
  pars: (kinds) => `
uniform sampler2D uCliff;
${kinds.map((k, i) => `uniform sampler2D uK${i}; uniform vec3 uKT${i};      // ${k.name}`).join('\n')}
uniform sampler2D uFloorP;                  // the sheets side by side: their paint
${kinds.some((k) => k.at > 2) ? 'uniform sampler2D uFloorP2;' : ''}
uniform vec4 uMapBox;                       // the floor map: x0, z0 (less half a cell), 1 / (nz * cell), 1 / (nx * cell)
uniform float uHalf;                        // half a column, of one sheet's width
uniform vec2 uCliffTile;
uniform vec3 uFloorTint;
const vec3 LUM = vec3(0.3, 0.59, 0.11);`,
};

// the floor map's spans as sheets (see FLOORS OVER ONE ANOTHER): pictures of K sheets side by side (u along z, v along x)
function sheetsOf(floor) {
  const { nx, nz } = floor, n = nx * nz, K = floor.layers || 1, fl = floor.fl, W = K * nz;
  const sheet = new Int8Array(K * n).fill(-1);
  const freeIn = (col, want) => {                          // a sheet no other span of this column has: the one wanted, if it may
    let used = 0;
    for (let s = 0; s < K; s++) { const q = s * n + col; if (fl[q] === NONE) break; if (sheet[q] >= 0) used |= 1 << sheet[q]; }
    if (want >= 0 && !(used & (1 << want))) return want;
    for (let s = 0; s < K; s++) if (!(used & (1 << s))) return s;
    return 0;
  };
  const stack = [];
  for (let q0 = 0; q0 < K * n; q0++) {
    if (fl[q0] === NONE || sheet[q0] >= 0) continue;
    sheet[q0] = freeIn(q0 % n, -1); stack.push(q0);
    while (stack.length) {
      const q = stack.pop(), col = q % n, i = (col / nz) | 0, j = col % nz, f = fl[q];
      for (let e = 0; e < 4; e++) {
        const a = i + (e === 0 ? -1 : e === 1 ? 1 : 0), b = j + (e === 2 ? -1 : e === 3 ? 1 : 0);
        if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
        const c2 = a * nz + b;
        for (let s = 0; s < K; s++) {
          const q2 = s * n + c2;
          if (fl[q2] === NONE) break;
          if (sheet[q2] >= 0 || Math.abs(fl[q2] - f) > 60) continue;       // (cm: the same floor, a column on)
          sheet[q2] = freeIn(c2, sheet[q]); stack.push(q2);
        }
      }
    }
  }
  // the paint: 4 bytes a span from `paint`, 4 more from `paint2` where the room has it (8 kept side by side here)
  const two = !!floor.paint2, C = two ? 8 : 4;
  const H = new Float32Array(W * nx).fill(-1e4), A = new Uint8Array(W * nx * C);
  for (let q = 0; q < K * n; q++) {
    if (fl[q] === NONE) continue;
    const col = q % n, i = (col / nz) | 0, j = col % nz, t = i * W + sheet[q] * nz + j;
    H[t] = fl[q] / 100;
    for (let c = 0; c < 4; c++) A[t * C + c] = floor.paint[q * 4 + c];
    if (two) for (let c = 0; c < 4; c++) A[t * C + 4 + c] = floor.paint2[q * 4 + c];
  }
  // every sheet's edge carried on two columns (its paint to the walls' feet; no other sheet's paint read in at its edge)
  const sum = new Float64Array(C);
  for (let pass = 0; pass < 2; pass++) {
    const H0 = H.slice(), A0 = A.slice();
    for (let s = 0; s < K; s++) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const t = i * W + s * nz + j;
      if (H0[t] > -1e3) continue;
      let m = 0, h = 0; sum.fill(0);
      for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) for (let c = Math.max(0, j - 1); c <= Math.min(nz - 1, j + 1); c++) {
        const u = a * W + s * nz + c;
        if (H0[u] > -1e3) { m++; h += H0[u]; for (let e = 0; e < C; e++) sum[e] += A0[u * C + e]; }
      }
      if (m) { H[t] = h / m; for (let e = 0; e < C; e++) A[t * C + e] = sum[e] / m; }
    }
  }
  const P = new Uint8Array(W * nx * 4), P2 = two ? new Uint8Array(W * nx * 4) : null;
  for (let t = 0; t < W * nx; t++) for (let c = 0; c < 4; c++) { P[t * 4 + c] = A[t * C + c]; if (two) P2[t * 4 + c] = A[t * C + 4 + c]; }
  // which sheet the floor at a spot is on (the sheet whose floor there is nearest that height), as the shader finds it
  const sheetOf = (x, y, z) => {
    const i = Math.min(nx - 1, Math.max(0, Math.round((x - floor.x0) / floor.cell))), j = Math.min(nz - 1, Math.max(0, Math.round((z - floor.z0) / floor.cell)));
    let best = 1e9, at = 0;
    for (let s = 0; s < K; s++) { const d = Math.abs(H[i * W + s * nz + j] - y); if (d < best) { best = d; at = s; } }
    return at;
  };
  return { H, P, P2, W, K, sheetOf };
}

const vertexFor = (haze) => /* glsl */`
attribute vec4 aLight;
attribute vec4 aInfo;
uniform float uScale;
varying vec3 vW, vN, vL;
varying vec4 vI;
varying float vD, vTone;${haze ? HAZE_VS : ''}
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  vL = aLight.rgb * uScale; vTone = 0.75 + 0.5 * aLight.a; vI = aInfo;
  vec4 mv = viewMatrix * w;
  vD = length(mv.xyz);${haze ? `
  vHaze = hazeAlong(cameraPosition, (w.xyz - cameraPosition) / max(vD, 1e-3), vD);` : ''}
  gl_Position = projectionMatrix * mv;
}`;

// the fragment shader for a room's kinds of ground: each laid over the ones before it, where its byte of the paint says
// (READ.layers: melting into one another at a seam)
const fragmentFor = (kinds, haze, grown, mouths = 0, set = false) => {
  const ease = Array.from({ length: mouths }, (_, i) => `
  {                                                // a mouth to a room that looks otherwise: this room's look eased into that one's, half and half on its plane
    float mIn = max(uM${i}A.z * (uM${i}A.y - mix(vW.z, vW.x, uM${i}A.x)), 0.0);
    float mK = 0.5 * (1.0 - smoothstep(0.0, uM${i}A.w, mIn)) * (1.0 - smoothstep(uM${i}B.y, uM${i}B.y + 3.0, abs(mix(vW.x, vW.z, uM${i}A.x) - uM${i}B.x)))
             * (1.0 - smoothstep(0.0, 3.0, max(uM${i}B.z - vW.y, vW.y - uM${i}B.w)));
    kRock = mix(kRock, uM${i}Rock, mK); kFloor = mix(kFloor, uM${i}Floor, mK); kBuilt = mix(kBuilt, uM${i}Built, mK);
    kFog = mix(kFog, uM${i}Fog, mK); kRim = mix(kRim, uM${i}Rim, mK); kFogD = mix(kFogD, uM${i}FogD, mK);
  }`).join('');
  return /* glsl */`
uniform sampler2D uBlocks, uWalk;${set ? '' : `
uniform sampler2D uSlabs;`}${mouths ? `
${Array.from({ length: mouths }, (_, i) => `uniform vec4 uM${i}A, uM${i}B; uniform vec3 uM${i}Rock, uM${i}Floor, uM${i}Built, uM${i}Fog, uM${i}Rim; uniform float uM${i}FogD;`).join('\n')}` : ''}${grown ? `
uniform sampler2D uMoss;                    // an overgrown room: the moss on its laid stone
uniform vec3 uGrowTint;` : ''}${set ? `
uniform sampler2D uBlockMap;                // a set of blocks: which block a spot is in (r), its copy's repeat from here (g, b)
uniform vec4 uBlockSet;                     // x: 1 / its size (m); y: its light against the room's (its value over its picture's mean); z: how far a block's tone strays
uniform vec4 uBlockStain;                   // x: soft dark patches metres across; y: upright streaks down a wall; z: how light what faces down is; w: more patches under it
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
// every block of every repeat a tone of its own: by its number and the repeat its own copy lies in
float blockTone(vec2 q) {
  vec3 m = texture2D(uBlockMap, q).rgb * 255.0;
  if (m.r < 0.5) return 1.0;                                   // (a joint)
  vec2 home = floor(q) + floor(m.gb / 100.0 + 0.5) - 1.0;
  vec3 k = vec3(m.r, home);
  return 1.0 + uBlockSet.z * (hash13(k) + hash13(k + 17.31) - 1.0);       // (two dice: most blocks near the middle, a few far)
}` : ''}
uniform sampler2D uFloorH;                  // the sheets side by side: their floors' heights (m)
${READ.pars(kinds)}
uniform vec3 uBuiltTile;                    // repeats a metre of the blocks, of the slabs, of the worn rock underfoot
uniform vec3 uTint, uBuilt, uFogCol, uRim;
uniform float uFogD;
uniform vec4 uSprPos;
uniform vec3 uSprCol;
varying vec3 vW, vN, vL;
varying vec4 vI;
varying float vD, vTone;${haze ? HAZE_FS : ''}
void main() {
  vec3 kRock = uTint, kFloor = uFloorTint, kBuilt = uBuilt, kFog = uFogCol, kRim = uRim;      // (the room's look: eased at a mouth, below)
  float kFogD = uFogD;${ease}
  vec3 n = normalize(vN);
  vec2 pw = pow(abs(n.xz), vec2(4.0)); pw /= max(pw.x + pw.y, 1e-4);
  vec2 ua = vec2(vW.z, vW.y), ub = vec2(vW.x, vW.y);
  float up = smoothstep(0.5, 0.86, n.y), down = smoothstep(-0.3, -0.7, n.y);${set ? `
  // which way an underside curves: an arch spanning along x turns its normal's x fastest (a metre on), and its courses
  // run along z; a flat underside turns neither (its courses along x). Read from the pixel's neighbours, out of any branch
  vec3 dnx = dFdx(n), dny = dFdy(n);
  float foot = max(length(dFdx(vW)) + length(dFdy(vW)), 1e-4);
  float turnX = (abs(dnx.x) + abs(dny.x)) / foot, turnZ = (abs(dnx.z) + abs(dny.z)) / foot;
  float along = smoothstep(0.015, 0.05, turnX + turnZ) * turnX / max(turnX + turnZ, 1e-5);` : ''}
  // laid stone's edge against the rock: sharp, where it was drawn; but where its top lies level with the floor beside it
  // (a bridge's deck, a court, meeting the way) the two melt over a hand's breadth or so (29 Nov 2026: underfoot they are
  // one picture now, and a sharp line showed where they met). Its steps and its carved stone stay sharp
  float soft = mix(0.03, 0.16, up * (1.0 - step(0.25, vI.a)));
  float built = smoothstep(0.5 - soft, 0.5 + soft, vI.r);
  vec3 alb;
  if (built < 0.998) {
    // ---- natural rock
    float near = 1.0 - smoothstep(7.0, 18.0, vD);
    vec3 wall = texture2D(uCliff, ua * uCliffTile).rgb * pw.x + texture2D(uCliff, ub * uCliffTile).rgb * pw.y;
    if (near > 0.0) {
      vec3 fine = texture2D(uCliff, ua * uCliffTile * 3.7 + 0.53).rgb * pw.x + texture2D(uCliff, ub * uCliffTile * 3.7 + 0.53).rgb * pw.y;
      wall = mix(wall, wall * (0.45 + 1.1 * fine), 0.65 * near);
      float closer = 1.0 - smoothstep(2.5, 8.0, vD);
      if (closer > 0.0) {
        vec3 finer = texture2D(uCliff, ua * uCliffTile * 10.0 + 0.21).rgb * pw.x + texture2D(uCliff, ub * uCliffTile * 10.0 + 0.21).rgb * pw.y;
        wall = mix(wall, wall * (0.4 + 1.2 * finer), 0.55 * closer);
      }
    }
    vec3 roof = texture2D(uCliff, vW.xz * uCliffTile.x * 1.4 + 0.37).rgb;
    alb = mix(wall * kRock, roof * kRock * 0.9, down);
    if (up > 0.002) {
      // underfoot: damp stone, and over it what the bake's paint says lies there, each kind's edge ragged by the stone
      vec2 xz = vW.xz;
      vec3 stone = ${READ.stone(plain, 'kFloor')};
      vec3 ground = stone;
      // the sheet whose floor is at this height: its paint
      float u = (xz.y - uMapBox.y) * uMapBox.z, v = (xz.x - uMapBox.x) * uMapBox.w;
      float best = 1e3, sheet = 0.0;
      for (int s = 0; s < SHEETS; s++) {
        float d = abs(vW.y - texture2D(uFloorH, vec2((clamp(u, 0.0, 1.0) + float(s)) / float(SHEETS), v)).r);
        if (d < best) { best = d; sheet = float(s); }
      }
      float onFloor = 1.0 - smoothstep(0.5, 1.1, best);
      if (onFloor > 0.0) {
        ${READ.paint(kinds, READ.where)}
        float rag = ${READ.rag};${READ.layers(kinds)}
        ground = mix(stone, gcol, onFloor);
      }
      alb = mix(alb, ground, up);
    }
  }
  // ---- laid stone: a step; carved stone (a statue); or blocks on its faces, the ways' ground underfoot, slabs from below
  if (built > 0.002) {
    vec3 laid;
    float grow = 0.0;                              // (how much moss the bake says is on it)
    if (vI.a > 0.75) {
      float worn = texture2D(uCliff, vW.xz * 0.23 + vW.y * 0.37).r, fine = texture2D(uCliff, vW.xz * 0.9 + vW.y * 0.61).g;
      laid = kBuilt * (0.42 + 0.5 * worn + 0.4 * fine) * vTone * (0.5 + 0.5 * smoothstep(0.0, 0.32, vI.b)) + 0.07 * smoothstep(0.88, 1.0, vI.b);
    } else if (vI.a > 0.25) {
      // worn stone with no joints: the rock's own painted picture, large and fine, from the sides and from above
      float worn = mix(texture2D(uCliff, ua * 0.19 + 0.13).r * pw.x + texture2D(uCliff, ub * 0.19 + 0.13).r * pw.y, texture2D(uCliff, vW.xz * 0.19 + 0.13).r, up);
      float fine = mix(texture2D(uCliff, ua * 0.83 + 0.61).g * pw.x + texture2D(uCliff, ub * 0.83 + 0.61).g * pw.y, texture2D(uCliff, vW.xz * 0.83 + 0.61).g, up);
      laid = kBuilt * (0.15 + 0.46 * worn + 0.37 * fine) * vTone * (1.0 - 0.2 * down);
      grow = vI.b;
    } else {
${set ? `      // the room's set of blocks: each block its own tone; soft stains metres across and streaks down the wall over them,
      // read from the rock's painted picture blurred (its small copies) over tens of metres: they never come round with it
      vec2 qa = ua * uBlockSet.x, qb = ub * uBlockSet.x;
      float blocks = (dot(texture2D(uBlocks, qa).rgb, LUM) * blockTone(qa) * pw.x + dot(texture2D(uBlocks, qb).rgb, LUM) * blockTone(qb) * pw.y) * uBlockSet.y;
      float blot = texture2D(uCliff, ua * 0.043 + 0.31, 3.0).g * pw.x + texture2D(uCliff, ub * 0.043 + 0.71, 3.0).g * pw.y;      // ('patch' is a word GLSL keeps)
      float streak = texture2D(uCliff, vec2(ua.x * 0.33, ua.y * 0.021) + 0.13, 1.5).b * pw.x + texture2D(uCliff, vec2(ub.x * 0.33, ub.y * 0.021) + 0.57, 1.5).b * pw.y;
      blocks *= 1.0 - uBlockStain.x * (1.0 - smoothstep(0.5, 0.63, blot)) - uBlockStain.y * smoothstep(0.53, 0.66, streak);
      // what faces down (an arch's soffit, a bridge's or a balcony's underside, a stair seen from below): the same set seen
      // from below, its courses along the arch where the underside curves (\`along\`), each block its own tone, its soft
      // stains a little more (the set's soot: smoke and damp gather under stone), the whole as light as the set's "under";
      // as a face turns down the side's courses fade into these (over 40..50 degrees), so an arch's crown is never one row
      // of the picture stretched across it
      float hb = pow(max(-n.y, 0.0), 8.0), wb = hb / max(hb + pow(abs(n.x), 8.0) + pow(abs(n.z), 8.0), 1e-6);
      float below = 0.0;
      if (wb > 0.002) {
        vec2 qx = vW.xz * uBlockSet.x, qz = vW.zx * uBlockSet.x;
        below = dot(texture2D(uBlocks, qx).rgb, LUM) * blockTone(qx);
        if (along > 0.002) below = mix(below, dot(texture2D(uBlocks, qz).rgb, LUM) * blockTone(qz), along);
        float blotB = texture2D(uCliff, vW.xz * 0.043 + 0.47, 3.0).g;
        below *= uBlockSet.y * (1.0 - (uBlockStain.x + uBlockStain.w) * (1.0 - smoothstep(0.5, 0.63, blotB)));
      }
      vec3 walk = texture2D(uWalk, vW.xz * uBuiltTile.z).rgb / ${num(WALK.norm)};
      laid = kBuilt * mix(vec3(mix(mix(blocks, blocks * uBlockStain.z, down), below * uBlockStain.z, wb)), walk, up);` : `
      float blocks = (dot(texture2D(uBlocks, ua * uBuiltTile.x).rgb, LUM) * pw.x + dot(texture2D(uBlocks, ub * uBuiltTile.x).rgb, LUM) * pw.y) / 0.245;
      float slabs = dot(texture2D(uSlabs, vW.xz * uBuiltTile.y).rgb, LUM) / 0.187;
      vec3 walk = texture2D(uWalk, vW.xz * uBuiltTile.z).rgb / ${num(WALK.norm)};
      // (what faces straight down, an arch's crown, a lintel's underside: slabs seen from below, as underfoot. Read from
      // the side, as a face is, its one height was one row of the blocks' picture: a joint's row, and the whole strip black)
      float under = smoothstep(-0.9, -0.985, n.y);
      laid = kBuilt * mix(vec3(mix(blocks, blocks * 0.8, down)), mix(walk, vec3(slabs * (1.0 - 0.2 * under)), under / max(up + under, 1e-4)), max(up, under));`}
      grow = max((vTone - 0.75) * 4.0 - 1.0, 0.0);
    }${grown ? `
    if (grow > 0.02) {
      // moss on it: its own picture, from above on what faces up, from the sides down a face; its edge ragged
      vec3 moss = mix(texture2D(uMoss, ua * 0.2778).rgb * pw.x + texture2D(uMoss, ub * 0.2778).rgb * pw.y, texture2D(uMoss, vW.xz * 0.2778).rgb, up) * uGrowTint;
      float grain = mix(dot(texture2D(uCliff, ua * 0.53 + 0.29).rgb, LUM) * pw.x + dot(texture2D(uCliff, ub * 0.53 + 0.29).rgb, LUM) * pw.y, dot(texture2D(uCliff, vW.xz * 0.53 + 0.29).rgb, LUM), up);
      laid = mix(laid, moss, smoothstep(0.36, 0.58, grow + (grain - 0.33) * 0.9) * 0.92);
    }` : ''}
    alb = built > 0.998 ? laid : mix(alb, laid, built);
  }
  // ---- the light: baked; the sprite's
  vec3 L = vL;
  vec3 d = uSprPos.xyz - vW; float dist = length(d);
  float k = dist / max(uSprPos.w, 1e-3);
  float s = uSprPos.w > 0.0 ? (1.0 - smoothstep(0.0, 1.0, k)) / (1.0 + 9.0 * k * k) : 0.0;
  L += uSprCol * s * clamp(dot(n, d / max(dist, 1e-3)) * 0.65 + 0.35, 0.0, 1.0);
  vec3 col = alb * L;
  vec3 vdir = normalize(cameraPosition - vW);
  col += kRim * pow(1.0 - max(dot(n, vdir), 0.0), 3.0) * (0.35 + 0.65 * vI.g) * (1.0 - 0.85 * up);
  col = mix(col, kFog, clamp(1.0 - exp(-vD * kFogD), 0.0, 0.88));${haze ? `
  col = hazeOver(col, vW, L);` : ''}
  gl_FragColor = vec4(col, 1.0);
}`;
};

export async function createCaveGround({ ground = './assets/ground/', floor, scale = 4, sprite = null, look = null, haze = null, overgrown = null, mouths = null, blocks: setName = null } = {}) {
  look = { ...GROUND_LOOK, ...(look || {}) };
  const other = (mouths || []).filter((m) => m.open && m.look);       // (the mouths to rooms that look otherwise)
  const kinds = floor.kinds || [];
  // the room's set of blocks (none: the boss hall's picture, as before)
  const set = setName ? (await blockSets(ground))[setName] || null : null;
  if (setName && !set) console.warn(`cave-ground: no set of blocks called "${setName}" in ${ground}cave-blocks.json: the old blocks instead`);
  const blockMap = set ? await loadMap(ground + set.map) : null;
  // every picture once, though two kinds (or a kind and the laid stone) may share one
  const pictures = new Map();
  const picture = (file) => { if (!pictures.has(file)) pictures.set(file, loadTex(ground + file)); return pictures.get(file); };
  const useSet = !!(set && blockMap);
  const [cliff, blocks, walk, ...kindTex] = await Promise.all(['cliff-paint.webp', useSet ? set.picture : 'boss-blocks-paint.webp', WALK.picture, ...kinds.map((k) => k.picture)].map(picture));
  const slabs = useSet ? null : await picture('boss-slabs-paint.webp');      // (a room with a set wears it underneath too)
  const moss = overgrown ? await picture('cave-rockmoss-paint.webp') : null;      // (an overgrown room: the moss on its laid stone)
  const { nx, nz, x0, z0, cell } = floor;
  const { H, P, P2, W, K, sheetOf } = sheetsOf(floor);
  const floorH = new THREE.DataTexture(H, W, nx, THREE.RedFormat, THREE.FloatType);
  const floorP = new THREE.DataTexture(P, W, nx, THREE.RGBAFormat);
  const floorP2 = P2 ? new THREE.DataTexture(P2, W, nx, THREE.RGBAFormat) : null;
  floorH.magFilter = floorH.minFilter = THREE.NearestFilter;
  const made = [floorH, floorP, floorP2].filter(Boolean);
  for (const t of made) {
    if (t !== floorH) t.magFilter = t.minFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.needsUpdate = true;
  }
  const fogCol = hex3(look.fog), v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
  // a kind's tint: the room's own for it (look[its name]), else the bake's (a word there: the look of that name)
  const tintOf = (k) => v3(look[k.name] || (typeof k.tint === 'string' ? look[k.tint] : k.tint) || [1, 1, 1]);
  // what a reading of the ground needs (READ.pars): shared, the very same, with whatever grows from it
  const read = {
    uCliff: { value: cliff }, uFloorP: { value: floorP }, ...(floorP2 ? { uFloorP2: { value: floorP2 } } : {}),
    uMapBox: { value: new THREE.Vector4(x0 - cell / 2, z0 - cell / 2, 1 / (nz * cell), 1 / (nx * cell)) }, uHalf: { value: 0.5 / nz },
    uCliffTile: { value: new THREE.Vector2(1 / look.rockTile[0], 1 / look.rockTile[1]) }, uFloorTint: { value: v3(look.floor) },
  };
  kinds.forEach((k, i) => { read['uK' + i] = { value: kindTex[i] }; read['uKT' + i] = { value: tintOf(k) }; });
  const uniforms = {
    ...read,
    uScale: { value: scale }, uBlocks: { value: blocks }, ...(slabs ? { uSlabs: { value: slabs } } : {}), uWalk: { value: walk }, uFloorH: { value: floorH },
    uBuiltTile: { value: new THREE.Vector3(0.3, 0.42, 1 / WALK.tile) }, uTint: { value: v3(look.rock) }, uBuilt: { value: v3(look.built) },
    uFogCol: { value: fogCol }, uFogD: { value: look.fogDensity }, uRim: { value: hex3(look.rim) },
    uSprPos: sprite ? sprite.uSprPos : { value: new THREE.Vector4(0, -999, 0, 0) },
    uSprCol: sprite ? sprite.uSprCol : { value: new THREE.Vector3(0, 0, 0) },
    ...(haze ? haze.uniforms : {}),                      // (the mist's own: shared, moved by haze.update)
    ...(moss ? { uMoss: { value: moss }, uGrowTint: { value: v3(overgrown.colour || look.moss || [0.8, 1, 0.8]) } } : {}),
    ...(useSet ? {
      uBlockMap: { value: blockMap },
      uBlockSet: { value: new THREE.Vector4(1 / set.size, (set.value ?? 1) / set.norm, set.vary ?? 0.15, 0) },
      uBlockStain: { value: new THREE.Vector4(set.stain ?? 0.15, set.streak ?? 0, set.under ?? 0.8, set.soot ?? 0) },
    } : {}),
  };
  // a mouth to a room that looks otherwise: where it is (across which axis, its plane, which side is this room's, how far
  // in its look is eased: EASE m), how wide and high round it, and that room's look
  other.forEach((m, i) => {
    const o = { ...GROUND_LOOK, ...m.look }, ax = m.axis === 0 ? 0 : 2, h = m.high || 3.2;
    uniforms['uM' + i + 'A'] = { value: new THREE.Vector4(ax === 0 ? 1 : 0, m.at[ax], m.sign, EASE) };
    uniforms['uM' + i + 'B'] = { value: new THREE.Vector4(m.at[ax === 0 ? 2 : 0], (m.wide || 3.2) / 2 + 1.5, m.at[1] - 1.5, m.at[1] + h + 2) };
    uniforms['uM' + i + 'Rock'] = { value: v3(o.rock) }; uniforms['uM' + i + 'Floor'] = { value: v3(o.floor) }; uniforms['uM' + i + 'Built'] = { value: v3(o.built) };
    uniforms['uM' + i + 'Fog'] = { value: hex3(o.fog) }; uniforms['uM' + i + 'Rim'] = { value: hex3(o.rim) }; uniforms['uM' + i + 'FogD'] = { value: o.fogDensity };
  });
  const material = new THREE.ShaderMaterial({ vertexShader: vertexFor(haze), fragmentShader: fragmentFor(kinds, haze, !!moss, other.length, useSet), uniforms, defines: { SHEETS: K } });
  material.userData.noCave = true;                       // (its light is its own: baked, and the sprite's read here)
  return {
    material, uniforms, fogColor: fogCol, sheets: K, kinds: kinds.map((k) => k.name),
    reads: { kinds, uniforms: read, pars: READ.pars(kinds), defines: { SHEETS: K }, sheetOf },
    dispose() { material.dispose(); for (const t of made) t.dispose(); if (blockMap) blockMap.dispose(); for (const p of pictures.values()) p.then((t) => t && t.dispose()); },
  };
}
