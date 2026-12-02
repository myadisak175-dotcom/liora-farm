/* ==========================================================================
   rebirth-fx.js  —  what the leaf serpent's second form makes as it comes, as a titan comes in Attack on Titan
   (2 Dec 2026, serpent-rebirth.js; the user, of the first try: "เอาแบบ attack on titan ยิ่งดี อลังการงานสร้างไปเลย"). One
   job: how these look and move: a bolt of golden lightning, the light of a blast, rings of its shock through the air and
   along the ground, mist (as a titan's steam, here pale green and lit gold from within) and dust, flares, sparks.

     const fx = createRebirthFx({ fog })      fog: { colour (Vector3 or [r, g, b]), density }: the room's own haze
     fx.object                                add it to the scene
     fx.bolt(from, to, o)                     a bolt of lightning from `from` down to `to` (Vector3s), forked, flickering
                                              (o: life s, width m, branches, seed)
     fx.crackle(at, o)                        small arcs leaping about a point for a while (o: radius, life, rate)
     fx.glow(at, o)                           a ball of light that swells and fades (o: size m, life s, colour, power,
                                              grow: how much bigger it gets)
     fx.glint(at, o)                          an anime flare: a long streak across and a small star (o: size, life, power)
     fx.ring(at, o)                           a ring of its shock going out (o: ground (flat along the ground) or in the
                                              air facing the camera; speed m/s, life s, width, colour, power, from m)
     fx.puff(at, vel, o)                      one puff of mist or dust (o: size, grow m/s, life, colour, glow 0..1 (lit
                                              gold from within), alpha, rise m/s², drag 1/s, spin rad/s)
     fx.cloud(at, o)                          many puffs out from a point at once (o: count, speed, up, spread, ...puff's)
     fx.sparks(at, o)                         sparks or motes flung out (o: count, speed, up, life, size, gravity, colour)
     fx.blow(at, o)                           the mist round a point blown away (o: radius, speed, up, life)
     fx.update(dt, camera)                    every frame (dt: the scene's own: slowed with it)
     fx.clear()                               all of it gone at once
     fx.warm()                                every piece shown once (its shaders made before the page's warm-up)

   FIVE DRAWS at most, none while nothing is there: the mist and dust (sorted from far to near every frame, alpha
   blended, in the room's haze), the bolts, the lights (balls and flares), the rings, the sparks (all added on). Pools:
   PUFFS puffs, SEGS segments of lightning, LIGHTS lights, RINGS rings, SPARKS sparks; past a pool's end the oldest goes.
   ========================================================================== */
import * as THREE from 'three';

export const REBIRTH_FX = {
  puffs: 150, segs: 300, lights: 16, rings: 12, sparks: 260,
  bolt: { hot: [1.0, 0.97, 0.86], gold: [1.0, 0.7, 0.22] },
  mist: [0.76, 0.87, 0.81], mistGlow: [1.0, 0.74, 0.32], dust: [0.5, 0.55, 0.42],
};
const v3 = (c) => (c && c.isVector3 ? c.clone() : new THREE.Vector3(...(c || [1, 1, 1])));
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- the puffs' picture: four clouds in a 2 x 2 sheet. Red: how it is lit (from above: its top lighter, its belly
// darker), green: how thick (its glow), alpha: how thick. Each a heap of soft balls, its edge broken by soft noise
function noise2(seed) {
  const r = rng(seed), G = 16, g = new Float32Array(G * G);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const at = (i, j) => g[((j % G + G) % G) * G + ((i % G + G) % G)];
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    return (at(i, j) * (1 - su) + at(i + 1, j) * su) * (1 - sv) + (at(i, j + 1) * (1 - su) + at(i + 1, j + 1) * su) * sv;
  };
}
function cloudSheet() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S * 2;
  const g = c.getContext('2d'), img = g.createImageData(S * 2, S * 2);
  for (let v = 0; v < 4; v++) {
    const nz = noise2(31 + v * 7), nr = noise2(57 + v * 13);
    const ox = (v % 2) * S, oy = Math.floor(v / 2) * S;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S - 0.5, w = (y + 0.5) / S - 0.5;
      // (a soft round, its edge pushed in and out round it by noise; inside it soft noise of two sizes, nothing in rows)
      const ang = Math.atan2(w, u), rim = 0.33 + 0.13 * nr(Math.cos(ang) * 2.2 + 4, Math.sin(ang) * 2.2 + 4);
      const r = Math.hypot(u, w * 1.1) / rim;
      const f = 0.6 * nz(x / S * 4 + v, y / S * 4) + 0.4 * nz(x / S * 9 + 5, y / S * 9 + v);
      const d = (1 - smooth(0.15, 1.0, r)) * (0.55 + 0.75 * f);
      const lit = clamp(0.5 + 0.5 * (0.5 - w) + 0.25 * (f - 0.5), 0, 1);           // (canvas y runs down: its top lighter)
      const k = ((oy + y) * S * 2 + ox + x) * 4;
      img.data[k] = Math.round(lit * 255); img.data[k + 1] = Math.round(clamp(d, 0, 1) * 255); img.data[k + 2] = 0;
      img.data[k + 3] = Math.round(clamp(Math.pow(clamp(d, 0, 1), 1.4) * 1.1, 0, 1) * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

const FOG = /* glsl */`
uniform vec3 uFog; uniform float uFogD;
float fogK(float d) { return clamp(1.0 - exp(-d * uFogD), 0.0, 0.9); }`;

// mist and dust: camera-facing, turned a little, alpha blended
const PUFF_VS = /* glsl */`
attribute vec4 iPos;                 // xyz; w: size (m across)
attribute vec4 iCol;                 // rgb; a: how thick
attribute vec4 iMisc;                // x: turn (rad), y: glow (lit gold from within), z: which cloud (0..3), w: -
varying vec2 vUv; varying vec4 vCol; varying float vGlow, vDist, vR;
void main() {
  vec4 c = viewMatrix * vec4(iPos.xyz, 1.0);
  float a = iMisc.x, s = sin(a), co = cos(a);
  vec2 q = vec2(position.x * co - position.y * s, position.x * s + position.y * co);
  c.xy += q * iPos.w;
  float k = iMisc.z;
  vUv = (position.xy + 0.5) * 0.5 + vec2(mod(k, 2.0), floor(k / 2.0)) * 0.5;
  vUv.y = 1.0 - vUv.y;
  vCol = iCol; vGlow = iMisc.y; vDist = length(c.xyz); vR = length(position.xy) * 2.0;
  gl_Position = projectionMatrix * c;
}`;
const PUFF_FS = /* glsl */`
uniform sampler2D uMap; uniform vec3 uGlowC;
${FOG}
varying vec2 vUv; varying vec4 vCol; varying float vGlow, vDist, vR;
void main() {
  vec4 t = texture2D(uMap, vUv);
  float a = t.a * vCol.a;
  if (a < 0.004) discard;
  // lit from above, darker in its belly; gold from within where it is thick, round its middle
  vec3 col = vCol.rgb * (0.55 + 0.6 * t.r);
  col += uGlowC * vGlow * (0.35 + 1.2 * t.g) * (1.0 - 0.6 * vR);
  col = mix(col, uFog, fogK(vDist) * (1.0 - 0.5 * min(vGlow, 1.0)));
  // (close to the camera it thins, so a puff it goes through does not fill the picture)
  a *= smoothstep(0.6, 3.0, vDist);
  gl_FragColor = vec4(col, a);
}`;

// lightning: each segment a strip facing the camera, white-hot along its middle, gold to its edges
const BOLT_VS = /* glsl */`
attribute vec4 iA;                   // its start; w: how wide (m)
attribute vec4 iB;                   // its end; w: how bright
varying vec2 vQ; varying float vK, vDist;
void main() {
  vec4 a = viewMatrix * vec4(iA.xyz, 1.0), b = viewMatrix * vec4(iB.xyz, 1.0);
  vec4 p = mix(a, b, position.y);
  vec2 d = b.xy - a.xy; float l = length(d);
  vec2 n = l > 1e-5 ? vec2(-d.y, d.x) / l : vec2(1.0, 0.0);
  p.xy += n * position.x * iA.w;
  vQ = position.xy; vK = iB.w; vDist = length(p.xyz);
  gl_Position = projectionMatrix * p;
}`;
const BOLT_FS = /* glsl */`
uniform vec3 uHot, uGold;
${FOG}
varying vec2 vQ; varying float vK, vDist;
void main() {
  float x = abs(vQ.x);
  float core = 1.0 - smoothstep(0.06, 0.2, x);
  float glow = exp(-x * 3.2) * 0.75;
  vec3 col = (uHot * core * 1.6 + uGold * glow) * vK;
  gl_FragColor = vec4(col * (1.0 - 0.6 * fogK(vDist)), 1.0);
}`;

// lights: a round glow (x 0) or a flare (x 1: a long streak across the picture and a small four-pointed star)
const LIGHT_VS = /* glsl */`
attribute vec4 iAt;                  // where; w: how big (m)
attribute vec4 iCol;                 // rgb; a: how bright
attribute vec2 iKind;                // x: 0 a ball, 1 a flare; y: (a flare) how long its streak, of its size
varying vec2 vQ; varying vec4 vCol; varying vec2 vKind; varying float vDist;
void main() {
  vec4 c = viewMatrix * vec4(iAt.xyz, 1.0);
  c.xyz += normalize(-c.xyz) * min(iAt.w * 0.45, max(0.0, -c.z - 0.5));      // (toward the camera: not cut off by what it is in)
  vec2 q = position.xy * 2.0;
  vec2 s = iKind.x > 0.5 ? vec2(iAt.w * iKind.y, iAt.w) : vec2(iAt.w);
  c.xy += q * s * 0.5;
  vQ = q; vCol = iCol; vKind = iKind; vDist = length(c.xyz);
  gl_Position = projectionMatrix * c;
}`;
const LIGHT_FS = /* glsl */`
uniform vec3 uHot;
${FOG}
varying vec2 vQ; varying vec4 vCol; varying vec2 vKind; varying float vDist;
void main() {
  vec3 col;
  if (vKind.x < 0.5) {
    float d = length(vQ);
    float g = exp(-d * 3.4) * 0.85 + exp(-d * 10.0) * 0.9;
    col = vCol.rgb * g + uHot * exp(-d * 22.0) * 0.8;
    col *= 1.0 - smoothstep(0.7, 1.0, d);
  } else {
    float ax = abs(vQ.x), ay = abs(vQ.y);                      // (its streak: thin, as long as the flare is wide)
    float streak = exp(-ay * 26.0) * (1.0 - smoothstep(0.0, 1.0, ax)) * (1.0 - ax);
    vec2 p = vec2(vQ.x * vKind.y, vQ.y);
    float star = exp(-length(p) * 7.0) + exp(-abs(p.x) * 30.0 - abs(p.y) * 3.0) * 0.6 + exp(-abs(p.y) * 30.0 - abs(p.x) * 3.0) * 0.6;
    col = vCol.rgb * (streak * 0.9 + star * 0.8) + uHot * exp(-length(p) * 18.0);
  }
  gl_FragColor = vec4(col * vCol.a * (1.0 - 0.55 * fogK(vDist)), 1.0);
}`;

// rings: a thin bright ring and a soft wake behind it; facing the camera (in the air) or flat on the ground
const RING_VS = /* glsl */`
attribute vec4 iAt;                  // its middle; w: how far it has gone (m)
attribute vec4 iCol;                 // rgb; a: how bright
attribute vec2 iRing;                // x: how wide its edge (m); y: 0 in the air, 1 on the ground
varying vec2 vQ; varying vec4 vCol; varying vec2 vRing; varying float vR, vDist;
void main() {
  float R = iAt.w + iRing.x * 3.0;
  vec4 c;
  if (iRing.y > 0.5) {
    c = viewMatrix * vec4(iAt.xyz + vec3(position.x, 0.0, position.y) * 2.0 * R, 1.0);
  } else {
    c = viewMatrix * vec4(iAt.xyz, 1.0);
    c.xy += position.xy * 2.0 * R;
  }
  vQ = position.xy * 2.0 * R; vCol = iCol; vRing = iRing; vR = iAt.w; vDist = length(c.xyz);
  gl_Position = projectionMatrix * c;
}`;
const RING_FS = /* glsl */`
${FOG}
varying vec2 vQ; varying vec4 vCol; varying vec2 vRing; varying float vR, vDist;
void main() {
  float r = length(vQ), w = max(vRing.x, 0.05);
  float edge = exp(-pow((r - vR) / w, 2.0));
  float wake = r < vR ? smoothstep(vR * 0.35, vR, r) * 0.22 : 0.0;         // (a faint sheet behind its edge)
  float a = (edge + wake) * vCol.a;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol.rgb * a * (1.0 - 0.6 * fogK(vDist)), 1.0);
}`;

// sparks: small soft points of light, stretched along their way as they fly
const SPARK_VS = /* glsl */`
attribute vec4 iPos;                 // xyz; w: size
attribute vec4 iVel;                 // its way (m/s); w: how bright
attribute vec3 iCol;
varying vec2 vQ; varying vec3 vCol; varying float vK, vDist;
void main() {
  vec4 c = viewMatrix * vec4(iPos.xyz, 1.0);
  vec3 v = mat3(viewMatrix) * iVel.xyz;
  vec2 d = v.xy; float l = length(d);
  vec2 along = l > 1e-4 ? d / l : vec2(0.0, 1.0), across = vec2(-along.y, along.x);
  float stretch = 1.0 + min(l * 0.05, 3.0);
  c.xy += across * position.x * iPos.w + along * position.y * iPos.w * stretch;
  vQ = position.xy * 2.0; vCol = iCol; vK = iVel.w; vDist = length(c.xyz);
  gl_Position = projectionMatrix * c;
}`;
const SPARK_FS = /* glsl */`
${FOG}
varying vec2 vQ; varying vec3 vCol; varying float vK, vDist;
void main() {
  float d = length(vQ);
  float g = exp(-d * d * 4.0);
  gl_FragColor = vec4(vCol * g * vK * (1.0 - 0.5 * fogK(vDist)), 1.0);
}`;

export function createRebirthFx({ fog = null } = {}) {
  const K = REBIRTH_FX;
  const object = new THREE.Group(); object.name = 'rebirthFx';
  const fogU = { uFog: { value: fog ? v3(fog.colour) : new THREE.Vector3(0.58, 0.76, 0.7) }, uFogD: { value: fog ? fog.density : 0.015 } };
  const quad = (q) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
  const dyn = (g, name, n, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
  const mesh = (g, mat, order) => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = order; m.visible = false; mat.userData.noCave = true; object.add(m); return m; };
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

  // ---- the mist and dust
  const pg = quad([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]);
  const pPos = dyn(pg, 'iPos', K.puffs, 4), pCol = dyn(pg, 'iCol', K.puffs, 4), pMisc = dyn(pg, 'iMisc', K.puffs, 4);
  const puffMesh = mesh(pg, new THREE.ShaderMaterial({ uniforms: { uMap: { value: cloudSheet() }, uGlowC: { value: v3(K.mistGlow) }, ...fogU },
    vertexShader: PUFF_VS, fragmentShader: PUFF_FS, transparent: true, depthWrite: false }), 8);
  const puffs = [];
  // ---- the bolts
  const bg = quad([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]);
  const bA = dyn(bg, 'iA', K.segs, 4), bB = dyn(bg, 'iB', K.segs, 4);
  const boltMesh = mesh(bg, new THREE.ShaderMaterial({ uniforms: { uHot: { value: v3(K.bolt.hot) }, uGold: { value: v3(K.bolt.gold) }, ...fogU },
    vertexShader: BOLT_VS, fragmentShader: BOLT_FS, side: THREE.DoubleSide, ...add }), 10);
  const bolts = [];
  // ---- the lights
  const lg = quad([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]);
  const lAt = dyn(lg, 'iAt', K.lights, 4), lCol = dyn(lg, 'iCol', K.lights, 4), lKind = dyn(lg, 'iKind', K.lights, 2);
  const lightMesh = mesh(lg, new THREE.ShaderMaterial({ uniforms: { uHot: { value: v3(K.bolt.hot) }, ...fogU },
    vertexShader: LIGHT_VS, fragmentShader: LIGHT_FS, ...add }), 11);
  const lights = [];
  // ---- the rings
  const rg = quad([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]);
  const rAt = dyn(rg, 'iAt', K.rings, 4), rCol = dyn(rg, 'iCol', K.rings, 4), rRing = dyn(rg, 'iRing', K.rings, 2);
  const ringMesh = mesh(rg, new THREE.ShaderMaterial({ uniforms: { ...fogU }, vertexShader: RING_VS, fragmentShader: RING_FS, side: THREE.DoubleSide, ...add }), 9);
  const rings = [];
  // ---- the sparks
  const sg = quad([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]);
  const sPos = dyn(sg, 'iPos', K.sparks, 4), sVel = dyn(sg, 'iVel', K.sparks, 4), sCol = dyn(sg, 'iCol', K.sparks, 3);
  const sparkMesh = mesh(sg, new THREE.ShaderMaterial({ uniforms: { ...fogU }, vertexShader: SPARK_VS, fragmentShader: SPARK_FS, ...add }), 12);
  const sparks = [];

  const push = (list, max, item) => { if (list.length >= max) list.shift(); list.push(item); return item; };
  const rnd = rng(7);
  const T = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3();

  // a jagged line from a to b: halved again and again, each middle pushed aside by a share of its length
  function jag(a, b, depth, rough, r) {
    let pts = [a.clone(), b.clone()];
    for (let d = 0; d < depth; d++) {
      const next = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const p = pts[i - 1], q = pts[i], l = p.distanceTo(q);
        T.subVectors(q, p).normalize();
        U.set(r() - 0.5, r() - 0.5, r() - 0.5);
        U.addScaledVector(T, -U.dot(T)).normalize();
        const m = p.clone().add(q).multiplyScalar(0.5).addScaledVector(U, l * rough * (0.5 + r() * 0.5));
        next.push(m, q);
      }
      pts = next;
    }
    return pts;
  }
  function boltShape(b) {
    const r = rng(b.seed);
    const main = jag(b.from, b.to, 6, 0.2, r);
    const segs = [];
    for (let i = 1; i < main.length; i++) segs.push([main[i - 1], main[i], b.width * (1 - 0.35 * i / main.length), 1]);
    // its forks: from points along it, out and down, thinner
    for (let k = 0; k < b.branches; k++) {
      const i0 = 4 + Math.floor(r() * (main.length - 12)), p = main[i0], rest = p.distanceTo(b.to);
      W.subVectors(b.to, p).normalize();
      U.set(r() - 0.5, -0.2, r() - 0.5).normalize();
      const end = p.clone().addScaledVector(W, rest * (0.25 + 0.25 * r())).addScaledVector(U, rest * (0.2 + 0.25 * r()));
      const br = jag(p, end, 4, 0.24, r);
      for (let i = 1; i < br.length; i++) segs.push([br[i - 1], br[i], b.width * 0.5 * (1 - 0.6 * i / br.length), 0.6]);
    }
    return segs;
  }

  const fx = {
    object,
    bolt(from, to, o = {}) {
      const b = { kind: 'bolt', from: from.clone(), to: to.clone(), t: 0, life: o.life ?? 0.6, width: o.width ?? 0.7, branches: o.branches ?? 5, seed: o.seed ?? Math.floor(rnd() * 1e6), shape: null, flick: 0 };
      b.shape = boltShape(b);
      return push(bolts, 24, b);
    },
    crackle(at, o = {}) {
      return push(bolts, 24, { kind: 'crackle', at: typeof at === 'function' ? at : at.clone(), t: 0, life: o.life ?? 1.2, radius: o.radius ?? 2.5, rate: o.rate ?? 22, width: o.width ?? 0.16, arcs: [], next: 0 });
    },
    glow(at, o = {}) {
      return push(lights, K.lights, { at: at.clone(), t: 0, life: o.life ?? 0.8, size: o.size ?? 6, grow: o.grow ?? 0.6, col: v3(o.colour || [1.0, 0.78, 0.36]), power: o.power ?? 1, kind: 0, follow: o.follow || null });
    },
    glint(at, o = {}) {
      return push(lights, K.lights, { at: at.clone(), t: 0, life: o.life ?? 0.7, size: o.size ?? 2, grow: 0.15, col: v3(o.colour || [1.0, 0.82, 0.45]), power: o.power ?? 1, kind: 1, stretch: o.stretch ?? 9, follow: o.follow || null });
    },
    ring(at, o = {}) {
      return push(rings, K.rings, { at: at.clone(), t: 0, life: o.life ?? 1.2, speed: o.speed ?? 30, from: o.from ?? 0.5, width: o.width ?? 0.6, col: v3(o.colour || [1.0, 0.86, 0.6]), power: o.power ?? 0.8, ground: !!o.ground, slow: o.slow ?? 1.2 });
    },
    puff(at, vel, o = {}) {
      return push(puffs, K.puffs, {
        p: at.clone(), v: vel.clone(), t: 0, life: o.life ?? 3, size: o.size ?? 4, grow: o.grow ?? 1.2, col: v3(o.colour || K.mist), glow: o.glow ?? 0,
        glowFade: o.glowFade ?? 1.2, alpha: o.alpha ?? 0.6, rise: o.rise ?? 0.6, drag: o.drag ?? 1.4, spin: o.spin ?? (rnd() - 0.5) * 0.4, turn: (rnd() - 0.5) * 0.7,
        kind: Math.floor(rnd() * 4), fadeIn: o.fadeIn ?? 0.18, swirl: o.swirl || null, keep: 1, fadeAt: (o.life ?? 3) * 0.45,
      });
    },
    cloud(at, o = {}) {
      const n = o.count ?? 16, sp = o.speed ?? 10, up = o.up ?? 0.3, flat = o.flat ?? 0;
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2, y = (rnd() * 2 - 1) * (1 - flat), r = Math.sqrt(Math.max(0, 1 - y * y));
        const s = sp * (0.55 + 0.45 * rnd());
        U.set(Math.cos(a) * r, y + up, Math.sin(a) * r).normalize().multiplyScalar(s);
        T.copy(at).addScaledVector(U, (o.start ?? 0.4) / Math.max(1, sp));
        fx.puff(T, U, { ...o, size: (o.size ?? 4) * (0.7 + 0.6 * rnd()), life: (o.life ?? 3) * (0.75 + 0.5 * rnd()) });
      }
    },
    sparks(at, o = {}) {
      const n = o.count ?? 30, sp = o.speed ?? 8;
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2, y = (rnd() * 2 - 1) * (o.flat ? 0.3 : 1), r = Math.sqrt(Math.max(0, 1 - y * y));
        U.set(Math.cos(a) * r, y + (o.up ?? 0.4), Math.sin(a) * r).normalize().multiplyScalar(sp * (0.3 + 0.7 * rnd()));
        const p = at.clone(); if (o.spread) p.add(T.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(o.spread * 2));
        push(sparks, K.sparks, { p, v: U.clone(), t: 0, life: (o.life ?? 1.2) * (0.5 + 0.5 * rnd()), size: (o.size ?? 0.12) * (0.6 + 0.8 * rnd()), g: o.gravity ?? 4, drag: o.drag ?? 1.2, col: v3(o.colour || [1.0, 0.78, 0.35]), power: o.power ?? 1 });
      }
    },
    // the mist round a point blown away: each puff within `radius` (along the ground) sent out and up, gone in `life` s
    blow(at, o = {}) {
      const R = o.radius ?? 8, sp = o.speed ?? 10, up = o.up ?? 2, life = o.life ?? 1;
      for (const q of puffs) {
        const dx = q.p.x - at.x, dz = q.p.z - at.z, d = Math.hypot(dx, dz);
        if (d > R) continue;
        const k = 1 - 0.5 * d / R;
        q.v.x += (dx / (d || 1)) * sp * k; q.v.z += (dz / (d || 1)) * sp * k; q.v.y += up * k;
        // (it fades from as thick as it is now over what is left of it)
        const left = Math.min(q.life - q.t, life * (0.7 + 0.6 * rnd()));
        q.keep *= 1 - smooth(q.fadeAt, q.life, q.t); q.fadeAt = q.t; q.life = q.t + left;
        q.swirl = null; q.grow += 2;
      }
    },
    clear() { puffs.length = 0; bolts.length = 0; lights.length = 0; rings.length = 0; sparks.length = 0; fx.update(0, null); },
    get busy() { return puffs.length + bolts.length + lights.length + rings.length + sparks.length > 0; },

    update(dt, camera) {
      // ---- the mist and dust: drifting on, slowing in the air, rising, swelling; sorted far to near
      for (let i = puffs.length - 1; i >= 0; i--) {
        const q = puffs[i];
        q.t += dt;
        if (q.t >= q.life) { puffs.splice(i, 1); continue; }
        const k = Math.exp(-q.drag * dt);
        q.v.multiplyScalar(k); q.v.y += q.rise * dt;
        if (q.swirl) {
          // (turned round an upright line, drawn in toward it a little: mist wound round what stands in it)
          const s = q.swirl, dx = q.p.x - s.at.x, dz = q.p.z - s.at.z, r = Math.hypot(dx, dz) || 1;
          q.v.x += (-dz / r * s.spin - dx / r * s.pull) * dt * 3; q.v.z += (dx / r * s.spin - dz / r * s.pull) * dt * 3;
        }
        q.p.addScaledVector(q.v, dt);
        q.size += q.grow * dt * Math.exp(-q.t * 0.4);
        q.turn += q.spin * dt;
      }
      let n = 0;
      if (camera && puffs.length) {
        const e = camera.matrixWorldInverse.elements;
        for (const q of puffs) q.z = e[2] * q.p.x + e[6] * q.p.y + e[10] * q.p.z + e[14];
        puffs.sort((a, b) => a.z - b.z);                               // (most negative: furthest)
      }
      for (const q of puffs) {
        const a = q.alpha * q.keep * smooth(0, q.fadeIn, q.t) * (1 - smooth(q.fadeAt, q.life, q.t));
        pPos.array.set([q.p.x, q.p.y, q.p.z, q.size], n * 4);
        pCol.array.set([q.col.x, q.col.y, q.col.z, a], n * 4);
        pMisc.array.set([q.turn, q.glow * Math.exp(-q.t / q.glowFade), q.kind, 0], n * 4);
        n++;
      }
      pg.instanceCount = n; puffMesh.visible = n > 0;
      if (n) pPos.needsUpdate = pCol.needsUpdate = pMisc.needsUpdate = true;

      // ---- the bolts: each flickers (bright, nearly gone, bright again, a little moved), then fades
      let m = 0;
      const seg = (a, b, w, k) => { if (m >= K.segs) return; bA.array.set([a.x, a.y, a.z, w], m * 4); bB.array.set([b.x, b.y, b.z, k], m * 4); m++; };
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i];
        b.t += dt;
        if (b.t >= b.life) { bolts.splice(i, 1); continue; }
        if (b.kind === 'bolt') {
          const u = b.t / b.life;
          const flick = u < 0.08 ? 1 : u < 0.15 ? 0.25 : u < 0.3 ? 1 : u < 0.38 ? 0.35 : u < 0.5 ? 0.85 : 0.85 * (1 - smooth(0.5, 1, u));
          const step = u < 0.15 ? 0 : u < 0.38 ? 1 : 2;
          if (step !== b.flick) { b.flick = step; b.seed += 17; b.shape = boltShape(b); }     // (each flash a little moved)
          for (const [a, c, w, k] of b.shape) seg(a, c, w * (0.7 + 0.3 * flick), k * flick);
        } else {
          // (small arcs leaping about a point: each a few jagged steps, gone in a moment)
          const live = 1 - smooth(b.life * 0.7, b.life, b.t);
          b.next -= dt * b.rate * live;
          while (b.next <= 0) {
            b.next += 1;
            const at = b.at.isVector3 ? b.at : b.at(), r = rng(Math.floor(rnd() * 1e6));
            U.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(b.radius * (0.4 + 0.6 * r()));
            W.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(b.radius * (0.3 + 0.5 * r()));
            const p0 = at.clone().add(U), p1 = p0.clone().add(W);
            b.arcs.push({ pts: jag(p0, p1, 3, 0.35, r), t: 0 });
          }
          for (let j = b.arcs.length - 1; j >= 0; j--) {
            const a = b.arcs[j]; a.t += dt;
            if (a.t > 0.09) { b.arcs.splice(j, 1); continue; }
            const k = 1 - a.t / 0.09;
            for (let s = 1; s < a.pts.length; s++) seg(a.pts[s - 1], a.pts[s], b.width, k * 0.9);
          }
        }
      }
      bg.instanceCount = m; boltMesh.visible = m > 0;
      if (m) bA.needsUpdate = bB.needsUpdate = true;

      // ---- the lights
      let l = 0;
      for (let i = lights.length - 1; i >= 0; i--) {
        const g = lights[i];
        g.t += dt;
        if (g.t >= g.life) { lights.splice(i, 1); continue; }
      }
      for (const g of lights) {
        const u = g.t / g.life, at = g.follow ? g.follow() : g.at;
        const k = g.kind ? smooth(0, 0.08, u) * (1 - smooth(0.25, 1, u)) : (1 - smooth(0.05, 1, u)) * smooth(0, 0.03, u);
        const s = g.size * (1 + g.grow * smooth(0, 1, u));
        lAt.array.set([at.x, at.y, at.z, s], l * 4); lCol.array.set([g.col.x, g.col.y, g.col.z, g.power * k], l * 4); lKind.array.set([g.kind, g.stretch || 1], l * 2);
        l++;
      }
      lg.instanceCount = l; lightMesh.visible = l > 0;
      if (l) lAt.needsUpdate = lCol.needsUpdate = lKind.needsUpdate = true;

      // ---- the rings: out fast, slowing; fading
      let r = 0;
      for (let i = rings.length - 1; i >= 0; i--) { const q = rings[i]; q.t += dt; if (q.t >= q.life) rings.splice(i, 1); }
      for (const q of rings) {
        // (out at `speed` at first, slowing: it has gone speed * life / p by its end)
        const u = q.t / q.life, p = q.slow + 1, R = q.from + q.speed * q.life / p * (1 - Math.pow(1 - u, p));
        const a = q.power * (1 - smooth(0.2, 1, u)) * smooth(0, 0.04, u);
        rAt.array.set([q.at.x, q.at.y + (q.ground ? 0.12 : 0), q.at.z, R], r * 4); rCol.array.set([q.col.x, q.col.y, q.col.z, a], r * 4); rRing.array.set([q.width * (1 + u), q.ground ? 1 : 0], r * 2);
        r++;
      }
      rg.instanceCount = r; ringMesh.visible = r > 0;
      if (r) rAt.needsUpdate = rCol.needsUpdate = rRing.needsUpdate = true;

      // ---- the sparks
      let s = 0;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const q = sparks[i];
        q.t += dt;
        if (q.t >= q.life) { sparks.splice(i, 1); continue; }
        q.v.multiplyScalar(Math.exp(-q.drag * dt)); q.v.y -= q.g * dt;
        q.p.addScaledVector(q.v, dt);
      }
      for (const q of sparks) {
        const k = q.power * (1 - smooth(0.4, 1, q.t / q.life)) * smooth(0, 0.05, q.t);
        sPos.array.set([q.p.x, q.p.y, q.p.z, q.size], s * 4); sVel.array.set([q.v.x, q.v.y, q.v.z, k], s * 4); sCol.array.set([q.col.x, q.col.y, q.col.z], s * 3);
        s++;
      }
      sg.instanceCount = s; sparkMesh.visible = s > 0;
      if (s) sPos.needsUpdate = sVel.needsUpdate = sCol.needsUpdate = true;
    },
    warm() {
      for (const [g, m] of [[pg, puffMesh], [bg, boltMesh], [lg, lightMesh], [rg, ringMesh], [sg, sparkMesh]]) { g.instanceCount = 1; m.visible = true; }
      object.visible = true;
    },
  };
  return fx;
}
