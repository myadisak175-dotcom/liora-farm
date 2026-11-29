/* ==========================================================================
   cave-flowers.js  —  the flowers of a room of the caves' kit: drifts of small flowers open over the grass

     const flowers = createCaveFlowers({ bin, flowers, scale, sprite, kind, fog, fogDensity, haze })
       bin        the room's baked file (an ArrayBuffer)
       flowers    its json's bin.flowers: { count, root, rnd, light } (where each lies in the file)
       scale      what the baked light was divided by (bin.lightScale)
       sprite     { uSprPos, uSprCol }: the one light that moves (cave-light.js' uniforms, shared)
       kind       a word from FLOWERS (the room's "flowers")
       fog, fogDensity   the room's own dark (or bright) far off
       haze       the room's mist in its clefts (cave-haze.js; null: none): the flowers veiled by it as the ground is
     room.group.add(flowers.object);  every frame: flowers.update(dt, camera)
     flowers.follow(fn, box)          the ground dug by hand under them (cave-dig.js): as the grass's (cave-grass.js)

   One job: draw the flowers tools/make-cave-room.py scattered (a room's "flowers": the bake says WHERE: in drifts, on
   the ground that grows grass, not in water, not on steep ground; scatter(), as the grass). The user's reference for a
   great green hall (29 Nov 2026): meadows white with flowers. cave-room.js makes it for a room that has any.

   Each flower is one small square lying open to the roof, tipped a little toward the eye (so a drift reads as a
   carpet from her height, and from above as stars), a hand over the ground (the grass's height); its five petals and
   its heart are cut in the fragment shader: no picture. Baked on each: where it stands, its own dice (turn, size,
   phase, tint), the light there (as the rock under it is lit). It nods with the cave's slow breath, as the grass does.
   Far off there are fewer of them (as cave-grass.js thins its tufts) and each is drawn larger, so a drift keeps its
   white. Their light is their own (noCave): baked, and the sprite's.

   A LOOK OF FLOWER is a line in FLOWERS: its petals' colour, its heart's, how big, how high over the ground, how much
   of its colour it keeps in the shade (a white flower is not grey in a shadow).
   ========================================================================== */
import * as THREE from 'three';
import { HAZE_VS, HAZE_FS } from './cave-haze.js';

export const FLOWERS = {
  white: { petal: '#ffffff', heart: '#f4d758', size: 0.135, lift: 0.15, own: 0.3 },      // the reference's: small white stars
  blue: { petal: '#bfd9ff', heart: '#fff2a8', size: 0.13, lift: 0.15, own: 0.3 },
  glow: { petal: '#c8fff1', heart: '#ffffff', size: 0.13, lift: 0.15, own: 0.7 },         // a little light of their own
};

const vertexFor = (haze) => /* glsl */`
attribute vec3 iRoot;      // where it stands
attribute vec4 iRnd;       // turn, size, phase, tint (each 0..1)
attribute vec4 iLight;     // rgb: the light baked on it
uniform float uTime, uSize, uLift, uScale, uOwn;
uniform vec4 uSprPos;
uniform vec3 uSprCol;
varying vec2 vUv;
varying vec3 vL;
varying float vD, vTint;${haze ? `${HAZE_VS}
varying vec3 vW;` : ''}
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec3 foot = (modelMatrix * vec4(iRoot, 1.0)).xyz;
  vec3 toC = cameraPosition - foot; float dist = length(toC);
  float size = uSize * (0.7 + 0.6 * iRnd.y) * (1.0 + dist * 0.03);           // far ones larger: a drift keeps its white
  // its own plane: open to the roof, tipped toward the eye; turned as it likes
  vec3 n = normalize(vec3(0.0, 1.0, 0.0) + toC / max(dist, 1e-3) * 0.6);
  float ta = iRnd.x * 6.2832;
  vec3 a = vec3(cos(ta), 0.0, sin(ta));
  vec3 ax = normalize(a - n * dot(a, n)), bx = cross(n, ax);
  // the cave's slow breath (the grass's own): it nods
  float gust = noise2(foot.xz * 0.16 - uTime * vec2(0.21, 0.13));
  float nod = (gust - 0.4) * 0.07 + sin(uTime * 1.7 + iRnd.z * 6.2832) * 0.012;
  vec3 p = foot + vec3(0.86 * nod, uLift * (0.75 + 0.5 * iRnd.z), 0.5 * nod) + (ax * position.x + bx * position.y) * size;
  vUv = position.xy * 2.0;
  vTint = iRnd.w;
  // the light where it stands: baked, and the sprite's; a flower keeps some colour of its own in the shade
  vec3 L = iLight.rgb * uScale;
  vec3 d = uSprPos.xyz - foot; float sd = length(d);
  float k = sd / max(uSprPos.w, 1e-3);
  L += uSprCol * (uSprPos.w > 0.0 ? (1.0 - smoothstep(0.0, 1.0, k)) / (1.0 + 9.0 * k * k) : 0.0);
  vL = L * (1.0 - uOwn) + vec3(uOwn) * (0.55 + 0.45 * min(dot(L, vec3(0.333)) * 1.4, 1.0));
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vD = length(mv.xyz);${haze ? `
  vW = p;      // (the mist in the room's clefts: veiled as the ground under it is)
  vHaze = hazeAlong(cameraPosition, (p - cameraPosition) / max(vD, 1e-3), vD);` : ''}
  gl_Position = projectionMatrix * mv;
}`;
const fragmentFor = (haze) => /* glsl */`
uniform vec3 uPetal, uHeart, uFogCol;
uniform float uFogD;
varying vec2 vUv;
varying vec3 vL;
varying float vD, vTint;${haze ? `${HAZE_FS}
varying vec3 vW;` : ''}
void main() {
  float r = length(vUv), an = atan(vUv.y, vUv.x);
  float edge = mix(0.34, 1.0, pow(abs(cos(an * 2.5)), 0.7));        // five petals, each to a soft point
  float w = fwidth(r) * 0.9 + 1e-4;
  float alpha = 1.0 - smoothstep(edge - w, edge + w, r);
  if (alpha < 0.05) discard;
  vec3 col = mix(uHeart, uPetal * (0.9 + 0.1 * smoothstep(0.2, 0.9, r)), smoothstep(0.17, 0.27, r));
  col *= 0.94 + 0.06 * vTint;                                       // (each a touch its own white)
  col *= mix(0.9, 1.0, smoothstep(0.0, 0.25, abs(sin(an * 2.5))));    // (a line of shade between two petals)
  col = min(col * vL, vec3(1.0));
  col = mix(col, uFogCol, clamp(1.0 - exp(-vD * uFogD), 0.0, 0.88));${haze ? `
  col = hazeOver(col, vW, vL);` : ''}
  gl_FragColor = vec4(col, alpha);
}`;

const hex3 = (h) => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); };
const CELL = 18, STOREY = 8;       // m: the pieces they are drawn in
const NEAR = 26, THIN = 0.3;       // m: within this of the eye every flower is drawn; the share of them drawn far away

export function createCaveFlowers({ bin, flowers, scale = 4, sprite = null, kind = 'white', fog = null, fogDensity = 0.018, haze = null } = {}) {
  const look = FLOWERS[kind] || FLOWERS.white;
  const n = flowers.count;
  const root = new Float32Array(bin, flowers.root, n * 3), rnd = new Uint8Array(bin, flowers.rnd, n * 4), light = new Uint8Array(bin, flowers.light, n * 4);
  const uniforms = {
    uTime: { value: 0 }, uSize: { value: look.size }, uLift: { value: look.lift }, uScale: { value: scale }, uOwn: { value: look.own },
    uPetal: { value: hex3(look.petal) }, uHeart: { value: hex3(look.heart) },
    uSprPos: sprite ? sprite.uSprPos : { value: new THREE.Vector4(0, -999, 0, 0) },
    uSprCol: sprite ? sprite.uSprCol : { value: new THREE.Vector3(0, 0, 0) },
    uFogCol: { value: fog || hex3('#0a1420') }, uFogD: { value: fogDensity },
    ...(haze ? haze.uniforms : {}),                        // (the room's mist: the same objects as the ground's)
  };
  const material = new THREE.ShaderMaterial({ vertexShader: vertexFor(haze), fragmentShader: fragmentFor(haze), uniforms, side: THREE.DoubleSide, alphaToCoverage: true });
  material.userData.noCave = true;                       // (their light is their own: baked, and the sprite's read here)
  const quad = new THREE.BufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], 3));
  quad.setIndex([0, 1, 2, 2, 1, 3]);
  const object = new THREE.Group();
  object.name = 'cave-flowers';
  // the flowers by the piece of the room each stands in, each piece's in the order of their own dice (so the first
  // so-many of a piece are an even scatter of it)
  const cells = new Map();
  for (let i = 0; i < n; i++) {
    const key = Math.floor(root[i * 3] / CELL) + ',' + Math.floor(root[i * 3 + 1] / STOREY) + ',' + Math.floor(root[i * 3 + 2] / CELL);
    let c = cells.get(key); if (!c) cells.set(key, c = []);
    c.push(i);
  }
  const dice = (i) => rnd[i * 4 + 2] * 256 + rnd[i * 4];
  const made = [], pieces = [];
  for (const ids of cells.values()) {
    ids.sort((a, b) => dice(a) - dice(b) || a - b);
    const m = ids.length, r3 = new Float32Array(m * 3), r4 = new Uint8Array(m * 4), l4 = new Uint8Array(m * 4);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    ids.forEach((i, k) => {
      for (let e = 0; e < 3; e++) { const v = root[i * 3 + e]; r3[k * 3 + e] = v; if (v < lo[e]) lo[e] = v; if (v > hi[e]) hi[e] = v; }
      for (let e = 0; e < 4; e++) { r4[k * 4 + e] = rnd[i * 4 + e]; l4[k * 4 + e] = light[i * 4 + e]; }
    });
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    g.setAttribute('iRoot', new THREE.InstancedBufferAttribute(r3, 3));
    g.setAttribute('iRnd', new THREE.InstancedBufferAttribute(r4, 4, true));
    g.setAttribute('iLight', new THREE.InstancedBufferAttribute(l4, 4, true));
    g.instanceCount = m;
    const mid = new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
    g.boundingSphere = new THREE.Sphere(mid, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 1.0);
    const mesh = new THREE.Mesh(g, material);
    mesh.name = 'cave-flowers-cell';
    object.add(mesh); made.push(g); pieces.push({ g, m, mid, r: g.boundingSphere.radius });
  }
  const eye = new THREE.Vector3();
  return {
    object, uniforms, look,
    stats: { flowers: n, triangles: n * 2, cells: made.length },
    update(dt, camera = null) {
      uniforms.uTime.value += dt;
      if (!camera) return;
      camera.getWorldPosition(eye);
      for (const c of pieces) {                              // far off: a share of each piece's flowers
        const d = eye.distanceTo(c.mid) - c.r, share = d <= NEAR ? 1 : Math.max(THIN, Math.pow(NEAR / d, 1.2));
        c.g.instanceCount = Math.max(1, Math.ceil(c.m * share));
      }
    },
    // the ground under them changed by hand (cave-dig.js): fn(x, y, z) -> the height a tuft's foot stands at now, or NaN
    // where none stands any more (under water, in a stone); box [x0, x1, z0, z1]: only the pieces over it are asked (every
    // piece moved before is put back first). fn null: all back where the bake put them
    follow(fn, box = null) {
      for (const c of pieces) {
        const over = !!fn && (!box || (c.mid.x + c.r >= box[0] && c.mid.x - c.r <= box[1] && c.mid.z + c.r >= box[2] && c.mid.z - c.r <= box[3]));
        if (!over && !c.moved) continue;
        const at = c.g.attributes.iRoot, a = at.array;
        if (!c.orig) c.orig = a.slice();
        const o = c.orig;
        let moved = false;
        for (let i = 0; i < c.m; i++) {
          let y = o[i * 3 + 1];
          if (over) { const v = fn(o[i * 3], y, o[i * 3 + 2]); y = v === v ? v : y - 1000; }
          if (y !== o[i * 3 + 1]) moved = true;
          a[i * 3 + 1] = y;
        }
        c.moved = moved; at.needsUpdate = true;
      }
    },
    dispose() { for (const g of made) g.dispose(); quad.dispose(); material.dispose(); },
  };
}
