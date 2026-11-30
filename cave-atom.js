/* ==========================================================================
   cave-atom.js  —  an orb of magic power hanging in a room of the caves' kit, its magic circles turning round it on axles
   like a machine's, crossing as they go (since 30 Nov 2026, the stair of the moon, in place of its great moon; the user:
   "ดวงจันทร์ เปลี่ยนเป็น ลูกบอลเวทมนตร์พลังงาน ที่มีวงเวทหมุนไขว้เหมือนนิวเคลียร์อะตอม น่าจะสวยกว่า"; its circles on axles the
   same day, of the crypt's orb: "ช่วยทำให้วงแหวนมันหมุนไขว้กันไปมาได้ไหม เหมือนเครื่องจักรอะ")

     const atoms = createCaveAtoms({ atoms, fogDensity })
       atoms    the room's json "atoms" (tools/make-cave-room.py hands its description's on as they are): [ { at: [x, y, z]
                (its middle, in the air), r (m: the orb's own radius), ring (m: the outermost circle's radius, to its
                outer edge; left out: 3.2 r), rings (how many circles, one inside another: 3; 1 to 4), turn (turns a minute
                of the outermost on its axle: 3; each inside it faster on its own, the next the other way), colour:
                [r, g, b], spin (turns a minute of each circle's runes round it: 0.6; its spark runs round twenty times as
                fast), seed, power (1: full) } ]
     atoms is null when the room has none
     room.group.add(atoms.object);  every frame: atoms.update(dt)

   One job: what glows of such an orb. Nothing is lit here: its light on the rock is the bake's (give the room a lamp at
   its middle, its colour, "orb": false). Drawn: the orb, white-hot at its heart, its colour toward its rim, threads of
   light crawling over it, the whole breathing; a soft glow round it in the air; its circles, each a band of runes
   between two pairs of lines (the hand of the circles on the floors, cave-glyph.js), one inside another as a
   gyroscope's gimbals: the outermost (its radius "ring") turning on the upright, each inside it (NEST of the one round
   it, so that it turns clear of it) on an axle across the one round it, a quarter turn round from where that one's own
   axle goes through it; each at its own speed (RATE), so that they keep crossing, now one turned to her, now another
   edge on, never twice the same; a bolt where an axle goes through a circle (the outermost's own at its top and foot,
   nothing past them: the stair of the moon's summit orb clears its sarcophagus by 0.4 m), a rod of light between the
   two bolts an axle joins; the runes slowly round each circle (the next the other way), kept clear of its bolts, and a
   spark running round it, its tail behind it (the atom's electrons); motes of light drifting off the orb and fading.
   All of it added to what is behind it, written to no depth (the rock in front of it hides it), and faint far off in
   the room's fog, though less than a lamp is (it is bright: seen from the floor of a hall a hundred metres under it).
   Five draws for all of a room's orbs (the orbs, their glows, their circles, their axles, their motes; four where every
   orb has one circle), and none while no orb is in the camera's sight (each draw knows the room's orbs' bounds: three's
   own test of what is in view). Their light is their own (noCave). (Before the axles, 30 Nov 2026: three circles of one
   size on planes leaning 62 degrees, turned evenly round the upright, the whole slowly turning: an atom's; its "tilt"
   is read no more.)
   ========================================================================== */
import * as THREE from 'three';

const FOG = 0.3;                     // of the room's fog over it (a lamp's glow takes 0.6: this is brighter)
const NEST = 0.76;                   // each circle's radius, of the one round it (under INNER: it turns clear of that one)
const INNER = 0.8;                   // a circle's band, from this of its radius to its radius
const RATE = [1, -1.618, 2.618, -4.236];   // how fast each circle turns on its axle, of the outermost's (the next the other way)

// ---- where each circle is at a time: the outermost turned on the upright, each inside it on its parent's axle across it
// (its x, then its y, ...): a circle's frame, its plane its x and y. "at" the angles the orb's circles stand at at no
// time, "rate" how fast each turns on its axle (rad a second); its own axle: its y when k is even, its x when odd
const GIMBAL = /* glsl */`
mat3 aboutX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 aboutY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 gimbal(float k, vec4 at, vec4 rate) {
  vec4 g = at + rate * uTime;
  mat3 m = aboutY(g.x);
  if (k > 0.5) m = m * aboutX(g.y);
  if (k > 1.5) m = m * aboutY(g.z);
  if (k > 2.5) m = m * aboutX(g.w);
  return m;
}`;

// ---- the orb: a ball for each, the light worked out where it is seen
const ORB_VS = /* glsl */`
attribute vec4 aAt;              // its middle, its radius (m)
attribute vec4 aLook;            // its dice, how bright
attribute vec3 aCol;
varying vec3 vN;
varying vec3 vW;
varying vec3 vCol;
varying vec4 vLook;
varying float vD;
void main() {
  vN = normalize(position);
  vec3 wp = aAt.xyz + position * aAt.w;
  vW = wp; vCol = aCol; vLook = aLook;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const NOISE = /* glsl */`
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1.0, 0.0, 0.0)), f.x), mix(h3(i + vec3(0.0, 1.0, 0.0)), h3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(h3(i + vec3(0.0, 0.0, 1.0)), h3(i + vec3(1.0, 0.0, 1.0)), f.x), mix(h3(i + vec3(0.0, 1.0, 1.0)), h3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
vec3 turnY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z); }`;
const ORB_FS = /* glsl */`
uniform float uTime;
uniform float uFogD;
varying vec3 vN;
varying vec3 vW;
varying vec3 vCol;
varying vec4 vLook;
varying float vD;
${NOISE}
void main() {
  vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
  float f = clamp(dot(N, V), 0.0, 1.0);                                 // 1: facing her, 0: at its rim
  float t = uTime + vLook.x * 40.0;
  // threads of light crawling over it: two layers of noise turning about the upright their own ways, bright where each
  // crosses its middle level
  vec3 p1 = turnY(N, t * 0.31) * 2.3 + vec3(0.0, t * 0.11, 0.0);
  vec3 p2 = turnY(N, -t * 0.23) * 3.6 + vec3(11.0, 5.0 - t * 0.16, 3.0);
  float n1 = n3(p1) * 0.68 + n3(p1 * 2.07 + 7.0) * 0.32, n2 = n3(p2) * 0.68 + n3(p2 * 2.13 + 3.0) * 0.32;
  float th = pow(1.0 - min(abs(n1 - 0.5) * 2.0, 1.0), 9.0) + 0.75 * pow(1.0 - min(abs(n2 - 0.5) * 2.0, 1.0), 12.0);
  float heart = pow(f, 5.0), rim = pow(1.0 - f, 2.0);
  float breathe = 0.9 + 0.1 * sin(uTime * 2.1 + vLook.x * 9.0);
  // deep in its colour between its white heart and its bright rim; the threads white where they are thin
  vec3 col = vCol * vCol * (0.16 + 0.8 * rim) + vec3(0.96, 0.98, 1.0) * heart * 0.62 + mix(vCol, vec3(1.0), 0.5) * th * (0.45 + 0.4 * f);
  gl_FragColor = vec4(col * breathe * vLook.y * exp(-vD * uFogD * ${FOG}), 1.0);
}`;

// ---- the glow round it: a square turned to the eye
const GLOW_VS = /* glsl */`
attribute vec4 aAt;
attribute vec4 aLook;
attribute vec3 aCol;
varying vec2 vP;
varying vec3 vCol;
varying vec4 vLook;
varying float vD;
void main() {
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float s = aAt.w * 6.0;                                                // (this many times the orb's radius, to its edge)
  vec3 wp = aAt.xyz + (right * position.x + up * position.y) * 2.0 * s;
  vP = position.xy * 2.0; vCol = aCol; vLook = aLook;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const GLOW_FS = /* glsl */`
uniform float uTime;
uniform float uFogD;
varying vec2 vP;
varying vec3 vCol;
varying vec4 vLook;
varying float vD;
void main() {
  float q = length(vP);
  if (q > 1.0) discard;
  float breathe = 0.88 + 0.12 * sin(uTime * 2.1 + vLook.x * 9.0);
  float a = 0.34 * exp(-q * q * 22.0) + 0.22 * exp(-q * 5.5) + 0.07 * exp(-q * 2.2);   // (close round the orb, then a long faint skirt)
  a *= mix(0.2, 1.0, smoothstep(0.11, 0.2, q));                        // (little over the orb itself: its own light shows there)
  a *= smoothstep(1.0, 0.7, q) * breathe * vLook.y * exp(-vD * uFogD * ${FOG});
  gl_FragColor = vec4(mix(vCol, vec3(1.0), 0.25) * a, 1.0);
}`;

// ---- its circles: a band for each, one inside another, each turning on its axle
const RING_VS = /* glsl */`
uniform float uTime;
attribute vec4 aAt;              // the orb's middle, this circle's outer radius (m)
attribute vec4 aRing;            // which circle it is (0 the outermost), its dice, its inner edge (of its outer radius), how many circles the orb has
attribute vec4 aLook;            // spin of its runes (turns a minute; under 0 the other way), how bright, how many runes
attribute vec4 aTurn;            // where the orb's circles stand on their axles at no time (rad), the outermost first
attribute vec4 aRate;            // how fast each turns on its axle (rad a second)
attribute vec3 aCol;
varying vec2 vP;                 // x: round it (rad), y: across the band (0 its inner edge .. 1 its outer)
varying vec4 vLook;
varying vec4 vRing;
varying vec3 vCol;
varying vec2 vCell;              // a rune's cell: how wide, how high (m)
varying vec2 vBand;              // its band's middle radius, its width (m)
varying float vD;
${GIMBAL}
void main() {
  float a = position.x * 6.2831853;
  float rr = aAt.w * mix(aRing.z, 1.0, position.y);
  vec3 wp = aAt.xyz + gimbal(aRing.x, aTurn, aRate) * vec3(cos(a), sin(a), 0.0) * rr;
  vP = vec2(a, position.y); vLook = aLook; vRing = aRing; vCol = aCol;
  float mid = aAt.w * (1.0 + aRing.z) * 0.5, band = aAt.w * (1.0 - aRing.z);
  vCell = vec2(6.2831853 * mid / max(aLook.z, 1.0), band * 0.27);
  vBand = vec2(mid, band);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const RING_FS = /* glsl */`
uniform float uTime;
uniform float uFogD;
varying vec2 vP;
varying vec4 vLook;
varying vec4 vRing;
varying vec3 vCol;
varying vec2 vCell;
varying vec2 vBand;
varying float vD;
#define PI 3.14159265
float hash(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
float line(float d, float w, float px) { return smoothstep(w + px, w - px * 0.5, d) + 0.32 * exp(-d * d / (w * w * 14.0)); }
// one rune in its cell (cave-glyph.js' own strokes: the same hand)
float rune(vec2 p, float id, float w, float px) {
  float h = hash(id), d = 9.0;
  vec2 A = vec2(-0.42, -0.72), B = vec2(0.42, -0.72), C = vec2(0.42, 0.72), D = vec2(-0.42, 0.72);
  vec2 T = vec2(0.0, 0.72), U = vec2(0.0, -0.72);
  if (h < 0.5) d = min(d, seg(p, T, U));
  if (fract(h * 7.0) < 0.5) d = min(d, seg(p, A, D)); else d = min(d, seg(p, B, C));
  if (fract(h * 13.0) < 0.45) d = min(d, seg(p, D, C));
  if (fract(h * 17.0) < 0.45) d = min(d, seg(p, A, B));
  if (fract(h * 23.0) < 0.5) d = min(d, seg(p, D, B)); else if (fract(h * 29.0) < 0.6) d = min(d, seg(p, A, C));
  if (fract(h * 31.0) < 0.4) d = min(d, abs(length(p - vec2(0.0, 0.12)) - 0.3));
  if (fract(h * 37.0) < 0.35) d = min(d, seg(p, vec2(-0.42, 0.0), vec2(0.42, 0.0)));
  return line(d, w, px);
}
// a bolt where an axle goes through the band: a boss, a ring round it (q in widths of the band, from the bolt's middle)
float bolt(vec2 q, float px) {
  float d = length(q);
  return line(abs(d - 0.3), 0.035, px) + 1.2 * smoothstep(0.12 + px, 0.12 - px, d) + 0.25 * smoothstep(0.3, 0.1, d);
}
void main() {
  float y = vP.y, px = max(fwidth(y), 0.002);
  float spin = vLook.x * 2.0 * PI / 60.0;                               // (rad a second)
  float a = 0.0;
  // the lines along its edges, a finer one inside each
  a += line(abs(y - 0.93), 0.032, px) + line(abs(y - 0.07), 0.032, px);
  a += 0.6 * line(abs(y - 0.82), 0.012, px) + 0.6 * line(abs(y - 0.18), 0.012, px);
  // its bolts: where its own axle goes through it (its top and foot when it turns on the upright of the one round it, its
  // sides when on that one's level axle), and a quarter turn round from those, where the axle of the circle inside it does
  float own = mod(vRing.x + 0.5, 2.0) < 1.0 ? 0.5 * PI : 0.0;
  float wide = vBand.x / vBand.y;                                       // (a radian round it, in widths of its band)
  float u = mod(vP.x - own, PI), v = mod(vP.x - own - 0.5 * PI, PI);
  float uo = min(u, PI - u) * wide;
  float uc = vRing.x + 1.5 < vRing.w ? min(v, PI - v) * wide : 99.0;
  float bolts = bolt(vec2(uo, y - 0.5), px) + bolt(vec2(uc, y - 0.5), px);
  // the runes between, turning round it, kept clear of its bolts
  float n = vLook.z, r = vP.x - spin * uTime;
  float cell = r / (2.0 * PI) * n, id = mod(floor(cell), n) + vRing.y * 97.0;
  vec2 rp = vec2((fract(cell) - 0.5) * vCell.x / vCell.y, (y - 0.5) / 0.27);       // (in a rune's half heights)
  if (abs(rp.y) < 1.2) a += 0.85 * rune(rp, id, 0.09, px / 0.27) * smoothstep(0.45, 0.8, min(uo, uc));
  a += 0.1;                                                             // (the band faintly lit all through: a ring of light from afar)
  // its spark, running round it twenty times as fast, its tail behind it
  float s = mod(-(vP.x - spin * 20.0 * uTime - vRing.y * 6.2831853), 2.0 * PI);   // (how far behind the spark, rad)
  float spark = exp(-s * 3.2) * (1.0 - smoothstep(0.0, 0.5, abs(y - 0.5))) + 0.5 * exp(-s * s * 400.0);
  float breathe = 0.86 + 0.14 * sin(uTime * 1.7 + vRing.y * 6.0);
  float edge = smoothstep(0.0, 0.04, y) * smoothstep(1.0, 0.96, y);
  a = a * breathe * edge;
  vec3 col = mix(vCol, vec3(1.0, 0.88, 0.66), clamp(a - 0.9, 0.0, 1.0) * 0.5) * a * 0.78 + mix(vCol, vec3(1.0), 0.7) * spark * 2.2
           + mix(vCol, vec3(1.0), 0.6) * bolts * edge * 0.95;
  gl_FragColor = vec4(col * vLook.y * exp(-vD * uFogD * ${FOG}), 1.0);
}`;

// ---- their axles: a rod of light from a circle's bolts to the bolts of the one round it, along the axle it turns on; a
// strip turned to the eye
const AXLE_VS = /* glsl */`
uniform float uTime;
attribute vec4 aAt;              // the orb's middle
attribute vec4 aPin;             // the circle it turns (0 the outermost), which way along its axle (1 or -1), from, to (m from the orb's middle)
attribute vec4 aTurn;
attribute vec4 aRate;
attribute vec4 aLook;            // how bright, its half width (m)
attribute vec3 aCol;
varying vec2 vQ;                 // x: along it (0 .. 1), y: across it (-1 .. 1)
varying vec4 vLook;
varying vec3 vCol;
varying float vD;
${GIMBAL}
void main() {
  vec3 ax = gimbal(aPin.x, aTurn, aRate) * (mod(aPin.x + 0.5, 2.0) < 1.0 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)) * aPin.y;
  vec3 p = aAt.xyz + ax * mix(aPin.z, aPin.w, position.x);
  vec3 c = cross(ax, cameraPosition - p);
  p += c / max(length(c), 1e-4) * position.y * aLook.y;
  vQ = position.xy; vLook = aLook; vCol = aCol;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const AXLE_FS = /* glsl */`
uniform float uFogD;
varying vec2 vQ;
varying vec4 vLook;
varying vec3 vCol;
varying float vD;
void main() {
  float s = abs(vQ.y);
  float a = 0.5 * smoothstep(1.0, 0.5, s) + 0.9 * exp(-s * s * 14.0);   // (a rod of light, white along its core)
  gl_FragColor = vec4(mix(vCol, vec3(1.0), 0.5) * a * vLook.x * exp(-vD * uFogD * ${FOG}), 1.0);
}`;

// ---- motes of light drifting off it
const MOTE_VS = /* glsl */`
uniform float uTime;
uniform float uFogD;
uniform float uPx;               // (the drawing's height in pixels, by the lens: a metre at a metre's distance)
attribute vec4 aAt;              // the orb's middle, its radius
attribute vec4 aMote;            // the way it drifts (x, y, z), when it set out (0..1)
attribute vec4 aLook;            // how far it goes (m), how bright, how large (m), how fast (lives a second)
attribute vec3 aCol;
varying float vA;
varying vec3 vCol;
void main() {
  float life = fract(uTime * aLook.w + aMote.w);
  vec3 dir = normalize(aMote.xyz);
  float sw = uTime * 0.6 + aMote.w * 30.0;
  vec3 wp = aAt.xyz + dir * mix(aAt.w * 0.9, aLook.x, life) + vec3(sin(sw), 0.4 * cos(sw * 1.3), cos(sw)) * 0.5 * life;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aLook.z * uPx / max(-mv.z, 0.5), 1.0, 48.0);
  vA = sin(life * 3.14159) * aLook.y * exp(mv.z * uFogD * ${FOG});
  vCol = aCol;
}`;
const MOTE_FS = /* glsl */`
varying float vA;
varying vec3 vCol;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float d = dot(q, q);
  if (d > 1.0) discard;
  float a = (exp(-d * 6.0) + 0.6 * exp(-d * 22.0)) * vA;
  gl_FragColor = vec4(mix(vCol, vec3(1.0), 0.5) * a, 1.0);
}`;

const SEGS = 192;                    // round a circle

export function createCaveAtoms({ atoms = null, fogDensity = 0.015 } = {}) {
  const list = Array.isArray(atoms) ? atoms.filter((g) => g && Array.isArray(g.at) && g.at.length === 3 && g.r > 0) : [];
  if (!list.length) return null;
  const group = new THREE.Group(); group.name = 'cave-atoms';
  const time = { value: 0 }, fog = { value: fogDensity }, px = { value: 800 }, made = [];
  const colOf = (g) => g.colour || [0.72, 0.88, 1.0];
  const additive = (vs, fs, extra = {}) => {
    const m = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: { uTime: time, uFogD: fog, ...extra },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    m.userData.noCave = true; made.push(m);
    return m;
  };
  const inst = (base, attrs, count) => {
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    for (const [k, v] of Object.entries(base.attributes)) g.setAttribute(k, v);
    for (const [k, [a, n]] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, n));
    g.instanceCount = count; made.push(g);
    return g;
  };
  const at = new Float32Array(list.length * 4), look = new Float32Array(list.length * 4), col = new Float32Array(list.length * 3);
  list.forEach((g, i) => {
    at.set([g.at[0], g.at[1], g.at[2], g.r], i * 4);
    look.set([((g.seed ?? i) * 0.618034 + 0.13) % 1, g.power ?? 1, 0, 0], i * 4);
    col.set(colOf(g), i * 3);
  });

  // the orbs
  const ball = new THREE.IcosahedronGeometry(1, 4); made.push(ball);
  const orbs = new THREE.Mesh(inst(ball, { aAt: [at, 4], aLook: [look, 4], aCol: [col, 3] }, list.length), additive(ORB_VS, ORB_FS));
  orbs.material.side = THREE.FrontSide;
  orbs.name = 'cave-atom-orbs'; orbs.renderOrder = 5;
  // their glows
  const quad = new THREE.PlaneGeometry(1, 1); made.push(quad);
  const glows = new THREE.Mesh(inst(quad, { aAt: [at, 4], aLook: [look, 4], aCol: [col, 3] }, list.length), additive(GLOW_VS, GLOW_FS));
  glows.name = 'cave-atom-glows'; glows.renderOrder = 4;

  // their circles: a band round from 0 to 1 (x) and across from its inner edge to its outer (y); one inside another, each
  // a smaller copy of the one round it (the same runes), turning on its axle
  const band = new THREE.BufferGeometry();
  const bp = new Float32Array((SEGS + 1) * 2 * 3), bi = [];
  for (let k = 0; k <= SEGS; k++) {
    bp.set([k / SEGS, 0, 0, k / SEGS, 1, 0], k * 6);
    if (k < SEGS) { const a = k * 2; bi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  band.setAttribute('position', new THREE.BufferAttribute(bp, 3));
  band.setIndex(bi); made.push(band);
  const rings = [], pins = [];
  list.forEach((g, i) => {
    const n = Math.min(4, Math.max(1, Math.round(g.rings ?? 3))), R = g.ring ?? g.r * 3.2;
    const dice = ((g.seed ?? i) * 0.618034 + 0.37) % 1;
    const w = (g.turn ?? 3) * 2 * Math.PI / 60 * (0.92 + 0.16 * ((dice * 7.31) % 1));     // (the outermost, rad a second)
    const turn = [0, 1, 2, 3].map((k) => ((dice * (k + 1) * 3.7 + k * 0.29) % 1) * 2 * Math.PI), rate = RATE.map((q) => q * w);
    const runes = Math.max(12, Math.round(2 * Math.PI * R * 0.9 / 1.15)), col = colOf(g), power = g.power ?? 1;
    const mid = (k) => R * NEST ** k * (1 + INNER) / 2;
    for (let k = 0; k < n; k++) {
      const Rk = R * NEST ** k, spin = (g.spin ?? 0.6) * (k % 2 ? -1 : 1) * (1 + 0.15 * k);
      rings.push({ at: [g.at[0], g.at[1], g.at[2], Rk], ring: [k, (dice + k * 0.381966) % 1, INNER, n], look: [spin, power, runes, 0], turn, rate, col });
      if (k) for (const way of [1, -1]) {
        pins.push({ at: [g.at[0], g.at[1], g.at[2], 0], pin: [k, way, mid(k), mid(k - 1)], look: [power, Rk * 0.02, 0, 0], turn, rate, col });
      }
    }
  });
  const flat = (items, key, size) => { const a = new Float32Array(items.length * size); items.forEach((r, k) => a.set(r[key], k * size)); return a; };
  const circles = new THREE.Mesh(inst(band, { aAt: [flat(rings, 'at', 4), 4], aRing: [flat(rings, 'ring', 4), 4], aLook: [flat(rings, 'look', 4), 4],
    aTurn: [flat(rings, 'turn', 4), 4], aRate: [flat(rings, 'rate', 4), 4], aCol: [flat(rings, 'col', 3), 3] }, rings.length), additive(RING_VS, RING_FS));
  circles.name = 'cave-atom-circles'; circles.renderOrder = 5;

  // their axles (none where every orb has one circle): a strip along each (x 0 .. 1), across it (y -1 .. 1)
  const rod = new THREE.BufferGeometry();
  rod.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0]), 3));
  rod.setIndex([0, 1, 2, 1, 3, 2]); made.push(rod);
  const axles = pins.length && new THREE.Mesh(inst(rod, { aAt: [flat(pins, 'at', 4), 4], aPin: [flat(pins, 'pin', 4), 4], aLook: [flat(pins, 'look', 4), 4],
    aTurn: [flat(pins, 'turn', 4), 4], aRate: [flat(pins, 'rate', 4), 4], aCol: [flat(pins, 'col', 3), 3] }, pins.length), additive(AXLE_VS, AXLE_FS));
  if (axles) { axles.name = 'cave-atom-axles'; axles.renderOrder = 5; }

  // their motes
  const MOTES = 56, mp = new Float32Array(list.length * MOTES * 3);
  const mAt = new Float32Array(list.length * MOTES * 4), mMote = new Float32Array(list.length * MOTES * 4), mLook = new Float32Array(list.length * MOTES * 4), mCol = new Float32Array(list.length * MOTES * 3);
  let rnd = 0.5;
  const next = () => (rnd = (rnd * 9301 + 49297) % 233280 / 233280);
  list.forEach((g, i) => {
    rnd = (((g.seed ?? i) * 0.618034) % 1) * 0.9 + 0.05;
    const R = g.ring ?? g.r * 3.2;
    for (let k = 0; k < MOTES; k++) {
      const j = i * MOTES + k, u = next() * 2 - 1, a = next() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      mAt.set([g.at[0], g.at[1], g.at[2], g.r], j * 4);
      mMote.set([s * Math.cos(a), u, s * Math.sin(a), next()], j * 4);
      mLook.set([R * (0.75 + 0.6 * next()), (g.power ?? 1) * (0.5 + 0.5 * next()), 0.16 + 0.14 * next(), 0.12 + 0.12 * next()], j * 4);
      mCol.set(colOf(g), j * 3);
    }
  });
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  mg.setAttribute('aAt', new THREE.BufferAttribute(mAt, 4));
  mg.setAttribute('aMote', new THREE.BufferAttribute(mMote, 4));
  mg.setAttribute('aLook', new THREE.BufferAttribute(mLook, 4));
  mg.setAttribute('aCol', new THREE.BufferAttribute(mCol, 3));
  made.push(mg);
  const motes = new THREE.Points(mg, additive(MOTE_VS, MOTE_FS, { uPx: px }));
  motes.name = 'cave-atom-motes'; motes.renderOrder = 6;
  const size = new THREE.Vector2();
  motes.onBeforeRender = (renderer, scene, camera) => { renderer.getDrawingBufferSize(size); px.value = size.y * 0.5 * camera.projectionMatrix.elements[5]; };

  // what is in view: the orbs' bounds, with their glows, circles, axles and motes (none of it reaches further than this)
  const box = new THREE.Box3();
  list.forEach((g) => { const R = Math.max(g.r * 6.0, (g.ring ?? g.r * 3.2) * 1.4 + 0.6); box.expandByPoint(new THREE.Vector3(g.at[0] - R, g.at[1] - R, g.at[2] - R)); box.expandByPoint(new THREE.Vector3(g.at[0] + R, g.at[1] + R, g.at[2] + R)); });
  const bounds = box.getBoundingSphere(new THREE.Sphere());
  const drawn = [glows, orbs, circles, axles, motes].filter(Boolean);
  for (const m of drawn) { m.geometry.boundingSphere = bounds.clone(); m.geometry.boundingBox = box.clone(); m.frustumCulled = true; }
  group.add(...drawn);
  return {
    object: group, stats: { orbs: list.length, circles: rings.length, axles: pins.length, motes: list.length * MOTES },
    update(dt) { time.value += dt; },
    dispose() { made.forEach((m) => m.dispose()); },
  };
}
