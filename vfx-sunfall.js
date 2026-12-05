/* ==========================================================================
   vfx-sunfall.js  —  ☀️ ตะวันถล่ม (Sunfall): the fire element's ultimate, on the gym's standard (5 Dec 2026).

   Asked after a clip she sent (an Unreal student's portfolio piece, thirteen seconds): a wide ring of fire opens on the
   ground round a caster, lances of fire rise out of it and shoot into the sky, the sky goes dark, a ring of fire tears
   across the clouds and they part round a burning sun, meteors rain, the sun falls as a lance of light and a great burst
   stands where it lands, a phoenix's shadow in the embers. "ทำ VFX แนวๆ นี้ค่ะ แต่อลังการกว่า": so here the whole world dims
   as in an eclipse while the fire keeps its light, the camera looks up past her into the sky and whips down with the
   fall, and the phoenix is real: a baked mesh that opens its wings and burns away (vfx-vat.js, `phoenixRise`).
   And where the sun lands, a mushroom cloud ("โดมเห็ดไฟ อะ อยาก ให้มัน ดู เหมือน ระเบิด นิวเคลียร์ไป เลย", the same day):
   the page's, on the 'impact' beat (vfx-vat.js, `nukeRise`, SUNFALL_TIME.cloud seconds long); this module times the
   phoenix to come up inside it and out through its cap as it burns away, lights the world with its flash, keeps the
   sky's glow and the clouds' light on its cap as it climbs, and pulls its camera back to hold all of it.

   One job: draw what is this skill's own, and say when each beat comes. Everything the kit already has (the explosion's
   6-way-lit smoke, the baked mushroom cloud and phoenix, curl embers, the crater's parallax decal, the real cracks, air
   distortion, the impact frame and hit-stop, the suction before) is called by the page on those beats, as the fire and
   ice kits' pages do (vfx-gym.html).

     const sunfall = createVfxSunfall({ heightAt, seed, ribbons, onBeat })
     vfxRoot.add(sunfall.object)
     sunfall.cast(caster, target, { radius, bounds })    caster, target: [x, y, z]; bounds { minX, maxX, minZ, maxZ }:
                                                          where its meteors may land
     every frame: sunfall.update(dt, camera)
     sunfall.cine(playerPos, tall, out)     its camera, for a page that wants it: out.w (0..1: how much of it),
                                            out.pos, out.look (Vector3), out.fov (degrees added)
     sunfall.eclipse     0..1: how dark the world is (her tint, a page's lights)
     sunfall.warmth      0..1.6: how much of the sun's light is on her
     sunfall.isActive(), sunfall.clear(), sunfall.warm(renderer)
     SUNFALL_TIME        when each beat comes, in seconds from the cast

   onBeat(name, data), once each:
     'cast'       { target, radius }                 the circle opens
     'lances'     { target, radius }                 the lances stand up out of it
     'lanceBurst' { pos }                            a few times as they shoot up: a spot on the rim
     'pillar'     { pos }                            the pillar of light goes up
     'skyStar'    { pos }                            a star lights in the sky
     'skyRing'    { pos }                            the ring of fire tears across the clouds
     'sunRise'    { pos }                            the sun comes down through the hole
     'meteorHit'  { pos, hero, index }               a meteor lands (hero: one in three, the big ones)
     'condense'   { pos }                            the sun draws itself together
     'fall'       { from, to }                       it falls
     'impact'     { pos, radius }                    it lands (the page: the mushroom cloud)
     'phoenix'    { pos, yaw }                       the phoenix rises, inside the cloud (yaw: facing the caster)
     'end'        {}

   What it draws (24 draws at most, about 18 k triangles; nothing when idle):
     - the eclipse: one draw over the whole picture that multiplies it down and adds the sun's glow on the sky, drawn in
       the opaque pass after the world and before the baked meshes (renderOrder 2; vfx-vat.js's are 3) and before
       everything see-through: the land, the sky and she go dark, no effect does. No extra pass.
     - the sun's light on the land: one soft additive disc laid on the ground (30 m)
     - the circle: one disc laid on the ground, all of it drawn by its shader: a molten rim with teeth of flame, a band of
       runes, a twelve-rayed sun and a hexagram, in three layers that turn against each other, the deeper two seen
       through the ground (parallax); flames along its rim
     - the lances (76, one instanced strip), the pillar and the fall's beam (one strip), the star (one square)
     - the sky: the ring of fire (one ring), the clouds (56 squares of the kit's 6-way-lit pyro flipbook, lit from the
       sun's side, pulled inward during condense), god rays (10 shafts), the sun (a ball, its corona, 8 3D solar
       prominence arcs, the fire wound round it, the cone of light under it, 48 condense suction filaments)
     - anti-gravity levitating basalt debris around the caster (36 shards) that rise, tremble and slam down with her
     - the meteors (12 streaks, with the kit's ribbons behind them), the burst's petals of flame (32), secondary ground
       fire-sweep, 42 arcing molten lava ejecta, 2 soft Wilson condensation rings around the mushroom stem/cap,
       16 volcanic pyro-lightning bolts + sub-branches, 4 S-curving phoenix wingtip & tail flame streamers + 72
       swirling glowing fire feathers, and 240 embers left glowing over the ground
   Phone-safe shaders: no arrays, no loops; no power of a negative number; smoothstep's edges always in order.
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32 } from './stylized-nature.js';
import { loadPyroFlipbook, PYRO_FLIPBOOK_GLSL } from './vfx-pyro-flipbook.js';

export const SUNFALL_TIME = {
  rim: 0.30, lances: 1.10, launch: 1.50, pillar: 2.12, star: 2.62, ring: 2.76, sun: 3.20, sunFull: 4.10,
  rain: 3.90, rainStep: 0.115, rainCount: 12, rainFlight: 0.48, condense: 5.25, fall: 5.75, impact: 6.05,
  phoenix: 8.40, lift: 10.8, end: 13.0,
  cloud: 4.4,           // how long the mushroom cloud stands where it lands (the page's: vfx-vat.js nukeRise)
};
const TL = SUNFALL_TIME;
const TAU = Math.PI * 2;
const SIGIL_EXT = 1.22;            // the circle's disc reaches this many radii (the rim's teeth and glow)
const POOL_R = 30;                 // the sun's light on the land, m
const SWEEP_R = 17.5;              // secondary ground fire-sweep radius, m
const SUN_UP = 34, SUN_FWD = 7;    // where the sun hangs: over the target, a little beyond it
const SUN_R = 5.2;
const CLOUD_IN = 15, CLOUD_OUT = 58, SKY_REACH = 72;
const LANCES = 76, CLOUDS = 56, METEORS = TL.rainCount, PETALS = 32, EMBERS = 240;
const MAX_ARC_SEGS = 360, FEATHERS = 72, PHOENIX_STREAMS = 4, DEBRIS = 36, GOD_RAYS = 10, PROMS = 8, SUCTION = 48, EJECTA = 42;

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const ease = (x) => x * x * (3 - 2 * x);
const easeOut = (x) => 1 - (1 - x) * (1 - x) * (1 - x);

const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
const OVER = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

const NOISE = /* glsl */`
float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float h21(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { return vn(p) * 0.55 + vn(p * 2.07 + vec2(3.1, -2.4)) * 0.30 + vn(p * 4.19 - vec2(1.7, 3.8)) * 0.15; }
vec2 rot2(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
// fire by its heat, 0..1.15: char, crimson, orange, gold, white (over 1: the bloom's)
vec3 fireRamp(float t) {
  vec3 c = mix(vec3(0.03, 0.02, 0.025), vec3(0.30, 0.035, 0.01), smoothstep(0.04, 0.22, t));
  c = mix(c, vec3(0.98, 0.15, 0.02), smoothstep(0.22, 0.44, t));
  c = mix(c, vec3(2.05, 0.60, 0.06), smoothstep(0.44, 0.66, t));
  c = mix(c, vec3(2.90, 1.70, 0.42), smoothstep(0.66, 0.88, t));
  c = mix(c, vec3(3.50, 2.85, 1.75), smoothstep(0.88, 1.10, t));
  return c;
}
`;
const NOISE3 = /* glsl */`
float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float vn3(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  float x00 = mix(h31(i), h31(i + vec3(1, 0, 0)), u.x), x10 = mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), u.x);
  float x01 = mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), u.x), x11 = mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), u.x);
  return mix(mix(x00, x10, u.y), mix(x01, x11, u.y), u.z);
}
float fbm3(vec3 p) { return vn3(p) * 0.56 + vn3(p * 2.04 + vec3(13.1, -7.4, 5.2)) * 0.29 + vn3(p * 4.11 + vec3(-6.3, 17.8, -11.2)) * 0.15; }
`;
const BILLBOARD = /* glsl */`
vec3 camRight() { return vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); }
vec3 camUp() { return vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); }
vec3 camBack() { return vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); }
`;

// ---- the eclipse: the whole picture multiplied down, the fire left alone (see the header)
const VEIL_VS = /* glsl */`
uniform vec3 uGlowPos; varying vec2 vUv; varying vec3 vSun;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  vec4 c = projectionMatrix * viewMatrix * vec4(uGlowPos, 1.0);
  vSun = vec3(c.xy / max(abs(c.w), 1e-4) * 0.5 + 0.5, step(0.0, c.w));      // where the sun is on the screen (z: 0 behind the camera)
  gl_Position = vec4(position.xy, 0.9999, 1.0);
}`;
const VEIL_FS = /* glsl */`
uniform float uK, uGlow, uAspect; varying vec2 vUv; varying vec3 vSun;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float m = mix(1.0, 0.30, uK) * (1.0 - 0.26 * dot(p, p) * uK);
  vec2 d = (vUv - vSun.xy) * vec2(uAspect, 1.0);
  float g = exp(-dot(d, d) * 4.5) * uGlow * vSun.z;
  // out: what is added (the dusk's own colour, the sun's glow on the sky), and in alpha what the picture is multiplied by
  gl_FragColor = vec4(vec3(0.020, 0.007, 0.028) * uK + vec3(0.52, 0.095, 0.03) * g + vec3(0.42, 0.20, 0.06) * g * g, m);
}`;

const DISC_VS = /* glsl */`
attribute vec2 aP; uniform float uExt; varying vec2 vP; varying vec3 vW;
void main() { vP = aP * uExt; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

const POOL_FS = /* glsl */`
uniform float uGain, uT; uniform vec3 uCol; varying vec2 vP; varying vec3 vW;
${NOISE}
void main() {
  float r = length(vP);
  float f = 1.0 - smoothstep(0.0, 1.0, r);
  float fl = 0.86 + 0.14 * vn(vec2(uT * 5.0, 0.3)) + 0.10 * (vn(vW.xz * 0.35 + uT * 0.6) - 0.5);
  gl_FragColor = vec4(uCol * (f * f * uGain * fl), 1.0);
}`;

// ---- the circle: three layers of lines, the deeper two read through the ground
const SIGIL_FS = /* glsl */`
uniform float uT, uReveal, uEnergy, uBurn, uR, uGroundY;
varying vec2 vP; varying vec3 vW;
${NOISE}
float lineAA(float d, float w, float aa) { return 1.0 - smoothstep(w, w + aa, abs(d)); }
float sdTri(vec2 p, float r) {          // an equilateral triangle, its half side r
  const float k = 1.7320508;
  p.x = abs(p.x) - r; p.y = p.y + r / k;
  if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) * 0.5;
  p.x -= clamp(p.x, -2.0 * r, 0.0);
  return -length(p) * sign(p.y);
}
float layerRim(vec2 p, float aa) {
  float r = length(p), th = atan(p.y, p.x);
  float n = fbm(vec2(th * 5.0 + uT * 0.9, r * 9.0 - uT * 0.7));
  float body = (1.0 - smoothstep(0.014, 0.042, abs(r - 1.0))) * (0.30 + 1.05 * n * n);
  float l = lineAA(r - 0.945, 0.0035, aa) + lineAA(r - 1.058, 0.0035, aa);
  float a = fract(th * 24.0 / 6.2831853);
  float tri = 1.0 - abs(a - 0.5) * 2.0;
  float tooth = (r - 1.066) / 0.085;
  float teeth = smoothstep(-0.03, 0.03, tooth) * (1.0 - smoothstep(tri - 0.10, tri + 0.001, tooth)) * (0.55 + 0.6 * n);
  return body + l + teeth;
}
float layerRunes(vec2 p, float aa) {
  float r = length(p), th = atan(p.y, p.x) / 6.2831853 + 0.5;
  float l = lineAA(r - 0.775, 0.003, aa) + lineAA(r - 0.905, 0.003, aa);
  float band = step(0.795, r) * step(r, 0.888);
  float cu = th * 30.0, id = floor(cu), u = fract(cu), v = (r - 0.795) / 0.093;
  float h1 = h11(id + 3.7), h2 = h11(id * 1.31 + 9.2), h3 = h11(id * 2.17 + 1.3), h4 = h11(id * 0.73 + 5.9);
  float inV = smoothstep(0.10, 0.17, v) * (1.0 - smoothstep(0.83, 0.90, v));
  float inU = smoothstep(0.14, 0.21, u) * (1.0 - smoothstep(0.79, 0.86, u));
  float sA = (1.0 - smoothstep(0.045, 0.085, abs(u - (0.30 + 0.40 * step(0.5, h1))))) * inV;
  float sB = (1.0 - smoothstep(0.055, 0.105, abs(v - (0.28 + 0.44 * step(0.5, h2))))) * inU * step(0.28, h2 + h4 * 0.4);
  float sC = (1.0 - smoothstep(0.05, 0.10, abs(mix(u - v, u + v - 1.0, step(0.5, h3))))) * inU * inV * step(0.35, h4);
  float sD = (1.0 - smoothstep(0.10, 0.15, length(vec2(u, v) - 0.5))) * step(0.78, h1 + h3 * 0.5);
  return l + max(max(sA, sB), max(sC, sD)) * band * 0.95;
}
float layerStar(vec2 p, float aa) {
  float r = length(p), th = atan(p.y, p.x);
  float cu = th * 12.0 / 6.2831853, a = fract(cu), odd = mod(floor(cu), 2.0);
  float tri = 1.0 - abs(a - 0.5) * 2.0;
  float rs = mix(0.515, mix(0.655, 0.745, odd), tri * tri * (3.0 - 2.0 * tri));
  float star = lineAA(r - rs, 0.0055, aa * 1.6);
  float l = lineAA(r - 0.50, 0.003, aa) + lineAA(r - 0.285, 0.003, aa) + lineAA(r - 0.165, 0.0025, aa);
  float hex = lineAA(sdTri(p, 0.424), 0.0035, aa) + lineAA(sdTri(vec2(p.x, -p.y), 0.424), 0.0035, aa);
  float thf = mod(th + 0.5235988, 1.0471976) - 0.5235988;
  float beads = lineAA(length(vec2(cos(thf), sin(thf)) * r - vec2(0.392, 0.0)) - 0.043, 0.003, aa);
  float swirl = fbm(vec2(th * 3.0 + r * 16.0 - uT * 2.2, r * 7.0));
  float core = (1.0 - smoothstep(0.02, 0.13, r)) * (0.7 + swirl);
  return star + l + hex * step(r, 0.50) + beads + core;
}
void main() {
  vec2 p = vP;
  float r = length(p);
  float aa = clamp(fwidth(p.x) + fwidth(p.y), 0.0015, 0.04);
  vec3 V = normalize(cameraPosition - vW);
  vec2 par = V.xz / max(V.y, 0.45) / uR;                   // the shift of a layer one metre down, in radii
  float e0 = layerRim(p, aa);
  float e1 = layerRunes(rot2(p - par * 0.32, uT * 0.20), aa);
  float e2 = layerStar(rot2(p - par * 0.78, -uT * 0.13), aa);
  float lines = min(e0 + e1 * 0.85 + e2 * 0.72, 1.35);
  float fillN = fbm(p * 3.2 + vec2(uT * 0.12, -uT * 0.08));
  float veins = 1.0 - abs(fillN * 2.0 - 1.0);
  float fill = (1.0 - smoothstep(0.15, 1.0, r)) * 0.55 + veins * veins * veins * 0.40 * (1.0 - smoothstep(0.86, 1.0, r));
  vec3 hot = mix(vec3(1.30, 0.34, 0.05), vec3(2.2, 1.45, 0.55), clamp(lines - 0.75, 0.0, 1.0));
  vec3 col = hot * lines * (0.62 + 0.38 * uEnergy) + vec3(0.80, 0.12, 0.025) * fill * (0.5 + 0.45 * uEnergy);
  // it opens outward from its middle, a bright front running ahead
  float rv = 1.0 - smoothstep(uReveal - 0.07, uReveal, r);
  float fd = (r - uReveal + 0.02) / 0.04;
  float front = exp(-fd * fd) * (1.0 - smoothstep(1.02, 1.18, uReveal));
  col = col * rv + vec3(2.4, 1.3, 0.45) * front;
  // and burns out from its middle once the sun has landed, an ember seam along the edge of what is left
  float burnAt = uBurn * 1.3 - 0.05;
  float field = fbm(p * 4.0 + 7.3) * 0.32 + r * 0.78;
  float alive = smoothstep(burnAt - 0.10, burnAt, field);
  float seam = (1.0 - smoothstep(0.0, 0.09, field - burnAt)) * alive * step(0.001, uBurn);
  col = col * alive + vec3(2.2, 0.85, 0.14) * seam * rv;
  // (where the ground climbs away from the circle's own level, a cliff's face, it is not drawn)
  float edge = (1.0 - smoothstep(1.13, 1.21, r)) * (1.0 - smoothstep(1.3, 2.6, abs(vW.y - uGroundY)));
  float alpha = clamp(fill * 0.60 + lines * 0.5, 0.0, 0.84) * rv * alive;
  gl_FragColor = vec4(col * edge, alpha * edge);
}`;

const RIM_VS = /* glsl */`
uniform vec3 uCenter; uniform float uH, uT; varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 o = normalize(vec3(position.x - uCenter.x, 0.0, position.z - uCenter.z) + vec3(1e-5, 0.0, 0.0));
  float sway = sin(uT * 3.1 + uv.x * 44.0) * 0.10 * uv.y;
  vec3 p = position + vec3(0.0, uH * uv.y, 0.0) + o * (0.22 * uv.y * uv.y * uH + sway);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const RIM_FS = /* glsl */`
uniform float uT, uIgnite, uFlare, uGain; varying vec2 vUv;
${NOISE}
void main() {
  float u = vUv.x, v = vUv.y;
  float du = abs(fract(u + 0.25) - 0.5) * 2.0;                       // it catches from the near side round to the far
  float lit = 1.0 - smoothstep(uIgnite * 1.12 - 0.10, uIgnite * 1.12, du);
  float n1 = fbm(vec2(u * 46.0, v * 2.2 - uT * 2.6));
  float n2 = fbm(vec2(u * 110.0 + 5.0, v * 4.0 - uT * 4.4));
  float hgt = max(0.04, (0.26 + 0.74 * fbm(vec2(u * 30.0, uT * 1.3))) * uFlare);
  float vv = v + (n1 - 0.5) * 0.30;
  float body = 1.0 - smoothstep(hgt * 0.25, hgt, vv);
  float core = 1.0 - smoothstep(0.0, hgt * 0.42, v + (n2 - 0.5) * 0.16);
  float foot = smoothstep(0.0, 0.035, v);
  float temp = body * (0.30 + 0.22 * n2) + core * 0.34;
  gl_FragColor = vec4(fireRamp(temp) * (body * lit * foot * uGain * 0.75), 1.0);
}`;

// ---- the lances: each stands up out of the circle, holds, then goes, drawing together toward the sun's place
const LANCE_VS = /* glsl */`
attribute vec3 iBase; attribute vec4 iInfo;      // iInfo: its start, a die, its length standing, how long it holds
uniform float uT; uniform vec3 uAim;
varying vec2 vUv; varying float vFade; varying float vSeed;
void main() {
  float tl = uT - iInfo.x;
  float em = clamp(tl / 0.20, 0.0, 1.0);
  float stand = iInfo.z * (em * (2.0 - em) + sin(em * 3.14159) * 0.22);
  float tt = max(0.0, tl - iInfo.w);
  float accel = 165.0 + 70.0 * iInfo.y;
  float speed = accel * tt;
  float tipY = iBase.y + stand + 0.5 * accel * tt * tt;
  float len = stand + min(speed * 0.09, 17.0);
  float tailY = max(iBase.y, tipY - len);
  float y = mix(tailY, tipY, position.y);
  float span = max(1.0, uAim.y - iBase.y);
  float k = clamp((y - iBase.y) / span, 0.0, 1.0);
  vec2 xz = mix(iBase.xz, uAim.xz, k * sqrt(k) * 0.92);
  vec3 c = vec3(xz.x, y, xz.y);
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - c) + vec3(1e-5, 0.0, 0.0));
  float w = (0.13 + 0.06 * iInfo.y) * (1.0 + min(speed * 0.012, 1.4)) * step(0.0, tl);
  vec3 wp = c + side * position.x * w;
  vUv = vec2(position.x + 0.5, position.y);
  vFade = (1.0 - smoothstep(uAim.y - 10.0, uAim.y + 2.0, tailY)) * step(0.0, tl);
  vSeed = iInfo.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const LANCE_FS = /* glsl */`
uniform float uT; varying vec2 vUv; varying float vFade; varying float vSeed;
${NOISE}
void main() {
  float x = abs(vUv.x * 2.0 - 1.0), v = vUv.y;
  float w = 1.0 - smoothstep(0.80, 1.0, v);                     // the point
  float n = vn(vec2(v * 9.0 - uT * 7.0, vSeed * 40.0));
  float shape = 1.0 - smoothstep(w * 0.50, w + 0.001, x + (n - 0.5) * 0.25 * (1.0 - v));
  float core = 1.0 - smoothstep(0.0, 0.14 * max(w, 0.05), x);
  float tail = smoothstep(0.0, 0.40, v);
  vec3 col = (vec3(1.05, 0.30, 0.045) * shape + vec3(1.7, 1.15, 0.5) * core) * tail * vFade;
  gl_FragColor = vec4(col * (1.0 - smoothstep(0.78, 1.0, x)), 1.0);              // (its torn edge may reach the strip's: never a straight cut there)
}`;

// ---- a beam between two points (the pillar going up, the sun's fall coming down), turned to the camera about its line
const BEAM_VS = /* glsl */`
attribute vec2 aUV; uniform vec3 uA, uB; uniform float uW;
varying vec2 vUv;
void main() {
  vec3 P = mix(uA, uB, aUV.y);
  vec3 side = normalize(cross(uB - uA, cameraPosition - P) + vec3(1e-5, 0.0, 0.0));
  vUv = aUV;
  gl_Position = projectionMatrix * viewMatrix * vec4(P + side * aUV.x * uW, 1.0);
}`;
const BEAM_FS = /* glsl */`
uniform float uT, uHead, uTail, uGain, uLen; varying vec2 vUv;
${NOISE}
void main() {
  float x = abs(vUv.x), v = vUv.y;
  // (it narrows to a point at its head: a strip that just stops is a flat end, a picture cut off)
  float xx = x / (0.06 + 0.94 * smoothstep(0.0, 0.085, uHead - v));
  float core = exp(-xx * xx * 40.0), glow = exp(-xx * xx * 5.5);
  float n = fbm(vec2(x * 2.5 + 3.0, v * uLen * 0.22 - uT * 9.0));
  float filled = (1.0 - smoothstep(uHead - 0.02, uHead + 0.001, v)) * smoothstep(uTail - 0.001, uTail + 0.05, v);
  float hd = (v - uHead) * uLen * 0.35;
  float head = exp(-hd * hd) * exp(-x * x * 9.0);
  vec3 col = (vec3(2.6, 2.1, 1.3) * core + vec3(1.3, 0.42, 0.07) * glow * (0.5 + 0.9 * n)) * filled + vec3(3.0, 2.4, 1.5) * head;
  // (down to nothing well before the strip's own edges, its far end too: the light at its head was cut flat there)
  gl_FragColor = vec4(col * uGain * (1.0 - smoothstep(0.50, 1.0, x)) * (1.0 - smoothstep(0.86, 1.0, v)), 1.0);
}`;

const FLARE_VS = /* glsl */`
uniform vec3 uPos; uniform vec2 uSize; varying vec2 vUv;
${BILLBOARD}
void main() {
  vUv = position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(uPos + camRight() * position.x * uSize.x + camUp() * position.y * uSize.y, 1.0);
}`;
const FLARE_FS = /* glsl */`
uniform float uGain; varying vec2 vUv;
${NOISE}
void main() {
  vec2 p = vUv * 2.0;                                           // -1..1
  float r = length(p);
  float coreG = exp(-r * r * 30.0), halo = exp(-r * r * 5.0) * 0.32;
  float hS = exp(-abs(p.y) * 52.0) * exp(-abs(p.x) * 2.4);
  float vS = exp(-abs(p.x) * 150.0) * exp(-abs(p.y) * 3.2) * 0.75;
  vec2 q = rot2(p, 0.7853982);
  float dS = (exp(-abs(q.y) * 120.0) * exp(-abs(q.x) * 6.0) + exp(-abs(q.x) * 120.0) * exp(-abs(q.y) * 6.0)) * 0.4;
  float edge = 1.0 - smoothstep(0.80, 1.0, max(abs(p.x), abs(p.y)));
  gl_FragColor = vec4((vec3(4.2, 3.6, 2.6) * coreG + vec3(2.6, 1.05, 0.22) * halo + vec3(3.4, 2.3, 1.1) * (hS + vS + dS)) * (uGain * edge), 1.0);
}`;

// ---- the ring of fire across the sky: a band whose leading edge is at uR, its flames torn into holes behind
const SKYRING_VS = /* glsl */`
attribute vec2 aBT; uniform vec3 uCenter; uniform float uR, uW, uT;
varying float vB; varying float vTh; varying float vRad;
void main() {
  float r = max(0.6, uR - uW * (1.0 - aBT.x));
  vec3 p = uCenter + vec3(cos(aBT.y) * r, sin(aBT.y * 5.0 + uT * 0.8) * 0.7 - (1.0 - aBT.x) * 1.6, sin(aBT.y) * r);
  vB = aBT.x; vTh = aBT.y; vRad = r;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const SKYRING_FS = /* glsl */`
uniform float uT, uGain; varying float vB; varying float vTh; varying float vRad;
${NOISE}
void main() {
  float b = vB;
  vec2 q = vec2(cos(vTh), sin(vTh)) * vRad * 0.11;              // the same grain however far it has run
  float n1 = fbm(q + vec2(0.0, -uT * 0.9) + b * 1.4);
  float n2 = fbm(q * 2.6 + vec2(uT * 1.3, 4.0) - b * 2.2);
  float front = smoothstep(0.78, 0.97, b) * (1.0 - smoothstep(0.975, 1.0, b));
  float body = smoothstep(0.0, 0.30, b) * (1.0 - smoothstep(0.94, 1.0, b));
  float flames = smoothstep(0.34 + (1.0 - b) * 0.36, 0.78 + (1.0 - b) * 0.20, n1 * 0.66 + n2 * 0.46);
  float temp = flames * (0.40 + 0.62 * b) + front * (0.55 + 0.6 * n2);
  gl_FragColor = vec4(fireRamp(temp) * (body * uGain * (flames * 0.9 + front)), 1.0);
}`;

// ---- the clouds: the kit's pyro flipbook, each puff lit from the sun's side by its six baked lights
const CLOUD_VS = /* glsl */`
attribute vec3 iPos; attribute vec4 iInfo;       // iInfo: its size, a die, how far out (0 at the hole .. 1), its roll
uniform vec3 uSun, uHole; uniform float uT, uFront, uBlast, uCond;
varying vec2 vUv; varying vec3 vL; varying float vAgeU; varying float vNear; varying float vReveal; varying float vDie; varying float vAtt;
${BILLBOARD}
void main() {
  vec3 right = camRight(), up = camUp(), back = camBack();
  float roll = iInfo.w + uT * 0.035 * (iInfo.y - 0.5);
  float c = cos(roll), s = sin(roll);
  vec2 q = position.xy, qr = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  vec3 center = iPos;
  vec2 radial = center.xz - uHole.xz;
  float rl = max(length(radial), 0.001);
  float angSw = uCond * 0.16;
  float cs = cos(angSw), sn = sin(angSw);
  vec2 rTw = vec2(radial.x * cs - radial.y * sn, radial.x * sn + radial.y * cs);
  center.xz = uHole.xz + rTw - (rTw / max(length(rTw), 0.001)) * uCond * (3.6 + 3.2 * iInfo.z);
  center.y -= uCond * (1.2 + 1.6 * (1.0 - iInfo.z));
  center.xz += radial / rl * uBlast * (16.0 + 30.0 * iInfo.y);       // the burst below blows them outward
  center.y += uBlast * 7.0 * (iInfo.y - 0.3);
  vec3 wp = center + (right * qr.x + up * qr.y) * iInfo.x * (1.0 + uBlast * 0.35);
  vUv = q + 0.5;
  vec3 Lw = normalize(uSun - center);
  vec3 Lb = vec3(dot(Lw, right), dot(Lw, up), dot(Lw, back));
  vL = vec3(Lb.x * c + Lb.y * s, -Lb.x * s + Lb.y * c, Lb.z * 0.35);   // (in the puff's own picture, whichever way it is rolled; less from the front: its shape shows)
  float sd = length(uSun - center);
  vAtt = 1.0 / (1.0 + sd * sd / 420.0);
  vAgeU = 0.34 + 0.32 * (0.5 + 0.5 * sin(uT * 0.24 + iInfo.y * 6.2831853));
  vNear = 1.0 - iInfo.z;
  vReveal = 1.0 - smoothstep(uFront - 9.0, uFront, rl);
  vDie = iInfo.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const CLOUD_FS = /* glsl */`
uniform float uSunGlow, uDissolve, uFlash;
varying vec2 vUv; varying vec3 vL; varying float vAgeU; varying float vNear; varying float vReveal; varying float vDie; varying float vAtt;
${PYRO_FLIPBOOK_GLSL}
void main() {
  float a = 0.0, lit = 0.5, detail = 0.5;
  if (uHasPyro > 0.5) {
    PyroSample s = samplePyroFlipbook(vUv, vAgeU);
    a = s.pos.a; detail = s.detail;
    // a puff's picture reaches its square's edge (and the sampler holds the last pixel there: streaks): thinned to
    // nothing before it, by a little more or less with its own detail, so the puff ends in its own shape
    float rad = length(vUv - 0.5) * 2.0;
    a *= 1.0 - smoothstep(0.46 + 0.14 * detail, 0.86 + 0.10 * detail, rad);
    lit = evalPyro6Way(s.pos, s.neg, normalize(vL + vec3(0.0, 0.0, 1e-4)));
  } else {
    float d = length(vUv - 0.5) * 2.0;
    a = 1.0 - smoothstep(0.35, 0.95, d);
  }
  // it comes as the fire passes and goes by being eaten away, never by fading as a ghost
  float th = uDissolve * 1.6 + (1.0 - vReveal) * 1.5 - 0.05;
  float cover = smoothstep(th, th + 0.20, a * (0.72 + 0.56 * detail) + vDie * 0.10);
  float alpha = a * cover;
  lit = min(lit, 1.0);
  float sunK = min(uSunGlow, 1.25) * vAtt;
  float l2 = lit * lit;
  vec3 col = vec3(0.040, 0.026, 0.044) * (0.5 + 0.8 * lit)
           + vec3(0.62, 0.13, 0.035) * lit * (0.05 + 1.5 * sunK)
           + vec3(1.6, 0.62, 0.13) * l2 * l2 * sunK * sunK * 1.5
           + vec3(1.1, 0.55, 0.18) * uFlash * (0.04 + 1.1 * l2);
  // the edge being eaten glows like paper burning
  float burn = (1.0 - smoothstep(0.0, 0.10, a * (0.72 + 0.56 * detail) + vDie * 0.10 - th)) * step(0.02, uDissolve + (1.0 - vReveal));
  col += vec3(1.9, 0.62, 0.10) * burn * 0.8;
  gl_FragColor = vec4(col * alpha, alpha);
}`;

// ---- the sun: a ball of crusted fire, its cracks white-hot, brightest at its limb
const SUN_VS = /* glsl */`
varying vec3 vLocal; varying vec3 vN; varying vec3 vW;
void main() {
  vLocal = position;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const SUN_FS = /* glsl */`
uniform float uT, uHeat; varying vec3 vLocal; varying vec3 vN; varying vec3 vW;
${NOISE}
${NOISE3}
void main() {
  vec3 p = normalize(vLocal) * 2.3;
  float flow = uT * 0.22;
  float cells = fbm3(p + vec3(flow, -flow * 0.7, flow * 0.4));
  float fine = fbm3(p * 2.6 - vec3(flow * 1.4, flow, 0.0));
  float cr = 1.0 - abs(cells * 2.0 - 1.0);
  float cracks = cr * cr * cr * cr;
  float ndv = clamp(abs(dot(normalize(vN), normalize(cameraPosition - vW))), 0.0, 1.0);
  float limb = (1.0 - ndv) * (1.0 - ndv);
  float temp = 0.10 + 0.30 * cells + 0.58 * cracks + 0.20 * (fine - 0.5) + limb * 0.30 + uHeat;
  vec3 col = fireRamp(clamp(temp, 0.0, 1.15)) + vec3(1.2, 0.50, 0.10) * limb * limb * (0.5 + uHeat);
  gl_FragColor = vec4(col, 1.0);
}`;
const CORONA_VS = /* glsl */`
uniform float uSize; varying vec2 vUv;
${BILLBOARD}
void main() {
  vUv = position.xy * 2.0;
  vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(c + (camRight() * position.x + camUp() * position.y) * uSize, 1.0);
}`;
const CORONA_FS = /* glsl */`
uniform float uT, uGain, uR0; varying vec2 vUv;
${NOISE}
void main() {
  float r = length(vUv), th = atan(vUv.y, vUv.x);
  vec2 unit = vUv / max(r, 1e-4);
  float d = max(0.0, r - uR0);
  float n = fbm(unit * 2.6 + vec2(r * 3.5 - uT * 0.9, 9.0));
  float n2 = fbm(unit * 5.2 + vec2(r * 7.0 - uT * 1.6, -4.0));
  float glow = exp(-d * 5.2) * (0.55 + 0.9 * n) + exp(-d * 15.0) * 1.3;
  float ray = sin(th * 9.0 + n * 5.0 + uT * 0.3);
  float rays = max(0.0, ray); rays = rays * rays * rays * exp(-d * 3.4) * 0.45 * (0.5 + n2);
  float edge = 1.0 - smoothstep(0.78, 1.0, r);
  float inside = smoothstep(uR0 * 0.86, uR0, r);
  gl_FragColor = vec4((vec3(1.1, 0.38, 0.06) * glow + vec3(1.4, 0.8, 0.25) * rays) * (uGain * edge * inside), 1.0);
}`;
const SWIRL_VS = /* glsl */`
varying vec2 vUv;
void main() { vUv = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SWIRL_FS = /* glsl */`
uniform float uT, uGain, uIn, uSpin; varying vec2 vUv;
${NOISE}
void main() {
  float r = length(vUv);
  vec2 sp = rot2(vUv, log(max(r, 0.05)) * 2.8 - uSpin);
  float bands = fbm(sp * 3.8 + vec2(0.0, -uT * 0.7)) * 0.7 + fbm(sp * 7.8 + vec2(3.1, -uT * 1.3)) * 0.4;
  float win = smoothstep(uIn, uIn + 0.10, r) * (1.0 - smoothstep(0.62, 0.98, r));
  float f = smoothstep(0.40, 0.86, bands) * win;
  gl_FragColor = vec4(fireRamp(f * 0.80) * (f * uGain), 1.0);
}`;
const CONE_VS = /* glsl */`
attribute vec2 aVT; uniform vec3 uApex, uBase, uB1, uB2; uniform float uR0, uR1;
varying vec2 vVT; varying float vFace;
void main() {
  float v = aVT.x;
  vec3 c = mix(uApex, uBase, v);
  vec3 rd = uB1 * cos(aVT.y) + uB2 * sin(aVT.y);
  vec3 wp = c + rd * mix(uR0, uR1, v);
  vVT = aVT;
  float f = abs(dot(rd, normalize(cameraPosition - wp)));
  vFace = f * sqrt(f);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const CONE_FS = /* glsl */`
uniform float uT, uGain; varying vec2 vVT; varying float vFace;
${NOISE}
void main() {
  float v = vVT.x;
  float streak = 0.45 + 0.9 * fbm(vec2(vVT.y * 3.4, v * 1.2 - uT * 0.35));
  float fall = (1.0 - v * 0.72) * smoothstep(0.0, 0.07, v) * (1.0 - smoothstep(0.90, 1.0, v));
  gl_FragColor = vec4(vec3(1.0, 0.46, 0.17) * (streak * fall * vFace * uGain), 1.0);
}`;

// ---- the meteors: streaks from the hole's edge to the ground
const METEOR_VS = /* glsl */`
attribute vec3 iFrom; attribute vec3 iTo; attribute vec4 iInfo;     // iInfo: its start, its flight, its width, a die
uniform float uT; varying vec2 vUv; varying float vOn;
void main() {
  float u = (uT - iInfo.x) / iInfo.y;
  float uu = clamp(u, 0.0, 1.0);
  float e = uu * (0.55 + 0.45 * uu);
  vec3 d = iTo - iFrom;
  float dist = length(d);
  vec3 dir = d / max(dist, 0.001);
  float headD = dist * e;
  float len = min(headD, 11.0) * (1.0 - smoothstep(1.0, 1.22, u));
  vec3 P = iFrom + dir * (headD - len * (1.0 - position.y));
  vec3 side = normalize(cross(dir, cameraPosition - P) + vec3(1e-5, 0.0, 0.0));
  vUv = vec2(position.x + 0.5, position.y);
  vOn = step(0.0, u) * (1.0 - step(1.22, u));
  gl_Position = projectionMatrix * viewMatrix * vec4(P + side * position.x * iInfo.z * vOn, 1.0);
}`;
const METEOR_FS = /* glsl */`
uniform float uT; varying vec2 vUv; varying float vOn;
${NOISE}
void main() {
  float x = abs(vUv.x * 2.0 - 1.0), v = vUv.y;
  // a teardrop: widest a little behind its nose (v 0.88), rounded off ahead of that, so the strip never ends on
  // anything: where its head ran to the strip's end it was a flat end, a picture cut off
  float k = v / 0.88, c = clamp((v - 0.88) / 0.12, 0.0, 1.0);
  float w = mix(k * k, sqrt(max(0.0, 1.0 - c * c)), step(0.88, v));
  float n = vn(vec2(v * 7.0 + uT * 11.0, x * 3.0));
  float shape = 1.0 - smoothstep(w * 0.45, w + 0.002, x + (n - 0.5) * 0.3 * (1.0 - v));
  float core = 1.0 - smoothstep(0.0, 0.26 * (w + 0.03), x);
  float hx = (0.88 - v) * 6.0;
  float head = exp(-hx * hx) * exp(-x * x * 5.0);
  float ends = (1.0 - smoothstep(0.78, 1.0, x)) * (1.0 - smoothstep(0.94, 1.0, v));
  gl_FragColor = vec4((vec3(1.7, 0.46, 0.06) * shape * v + vec3(2.4, 1.9, 1.05) * (core * v * v + head)) * (vOn * ends), 1.0);
}`;

// ---- the burst's petals: streaks of flame thrown out from where it lands
const PETAL_VS = /* glsl */`
attribute vec3 iDir; attribute vec4 iInfo;       // iInfo: its reach, its width, its start, a die
uniform vec3 uOrigin; uniform float uAge;
varying vec2 vUv; varying float vK; varying float vSeed;
void main() {
  float t = clamp((uAge - iInfo.z) / (0.30 + 0.16 * iInfo.w), 0.0, 1.0);
  float grow = 1.0 - (1.0 - t) * (1.0 - t) * (1.0 - t);
  float tail = t * t * 0.86;
  float d = iInfo.x * mix(tail, grow, position.y);
  vec3 P = uOrigin + iDir * d;
  vec3 side = normalize(cross(iDir, cameraPosition - P) + vec3(1e-5, 0.0, 0.0));
  vUv = vec2(position.x + 0.5, position.y);
  vK = (1.0 - t) * step(0.0001, t);
  vSeed = iInfo.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(P + side * position.x * iInfo.y * (0.5 + 0.7 * t), 1.0);
}`;
const PETAL_FS = /* glsl */`
uniform float uAge; varying vec2 vUv; varying float vK; varying float vSeed;
${NOISE}
void main() {
  float x = abs(vUv.x * 2.0 - 1.0), v = vUv.y;
  float w = sin(v * 3.14159);
  float n = fbm(vec2(v * 5.0 - uAge * 9.0, x * 2.0 + vSeed * 30.0));
  float shape = 1.0 - smoothstep(w * 0.35, w + 0.002, x + (n - 0.5) * 0.5);
  float core = 1.0 - smoothstep(0.0, 0.3 * (w + 0.02), x);
  float temp = (0.26 + 0.36 * core) * (0.35 + 0.65 * sqrt(vK)) + 0.14 * v;
  gl_FragColor = vec4(fireRamp(temp) * (shape * sqrt(vK) * 0.9 * (1.0 - smoothstep(0.78, 1.0, x))), 1.0);      // (never a straight cut at the strip's edge)
}`;

// ---- the embers left over the ground: they blink and lift a little
const EMBER_VS = /* glsl */`
attribute vec3 iPos; attribute vec4 iInfo;       // iInfo: a die, its size, its life, its start
uniform float uAge; varying vec2 vUv; varying float vK;
${BILLBOARD}
void main() {
  float t = (uAge - iInfo.w) / iInfo.z;
  float on = step(0.0, t) * (1.0 - step(1.0, t));
  float tw = 0.55 + 0.45 * sin(uAge * (9.0 + 14.0 * iInfo.x) + iInfo.x * 40.0);
  vK = on * tw * (1.0 - t * t) * smoothstep(0.0, 0.06, t);
  vec3 c = iPos + vec3(sin(uAge * 1.3 + iInfo.x * 20.0) * 0.25 * t, t * (0.25 + 1.5 * iInfo.x * iInfo.x), cos(uAge * 1.1 + iInfo.x * 31.0) * 0.25 * t);
  vUv = position.xy * 2.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(c + (camRight() * position.x + camUp() * position.y) * iInfo.y * on, 1.0);
}`;
const EMBER_FS = /* glsl */`
varying vec2 vUv; varying float vK;
void main() {
  float r = length(vUv);
  float g = exp(-r * r * 9.0);
  gl_FragColor = vec4((vec3(2.8, 1.05, 0.16) * g + vec3(1.6, 1.4, 1.0) * exp(-r * r * 60.0)) * vK, 1.0);
}`;

// a square mesh laid on the ground: its points' places are set when the skill is cast (layDisc)
function makeDisc(n) {
  const count = (n + 1) * (n + 1);
  const ap = new Float32Array(count * 2), idx = [];
  for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++, k++) { ap[k * 2] = (i / n) * 2 - 1; ap[k * 2 + 1] = (j / n) * 2 - 1; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  pos.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pos);
  geo.setAttribute('aP', new THREE.BufferAttribute(ap, 2));
  geo.setIndex(idx);
  return geo;
}
// a strip along y (0..1), `rows` pieces long, x from -0.5 to 0.5
function makeStrip(rows) {
  const pos = [], idx = [];
  for (let j = 0; j <= rows; j++) pos.push(-0.5, j / rows, 0, 0.5, j / rows, 0);
  for (let j = 0; j < rows; j++) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return { pos: new Float32Array(pos), idx };
}
function instanced(base, attrs, count) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(base.pos, 3));
  if (base.nor) geo.setAttribute('normal', new THREE.BufferAttribute(base.nor, 3));
  if (base.cap) geo.setAttribute('aCap', new THREE.BufferAttribute(base.cap, 2));
  if (base.idx) geo.setIndex(base.idx);
  const out = { geo };
  for (const [name, size] of Object.entries(attrs)) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, a);
    out[name] = a;
  }
  geo.instanceCount = count;
  return out;
}
const QUAD = { pos: new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0]), idx: [0, 1, 2, 1, 3, 2] };

// ---- 1. Volcanic pyro-lightning: capsule-jointed multi-branch bolts with 42 Hz GPU crackle & beaded plasma breakup
function buildArcCapsuleGeo() {
  const ROWS = 7;
  const sVals = [0, 0, 0.25, 0.5, 0.75, 1, 1];
  const cVals = [-1, 0, 0, 0, 0, 0, 1];
  const pos = [], cap = [], idx = [];
  for (let r = 0; r < ROWS; r++) {
    pos.push(-0.5, sVals[r], 0, 0.5, sVals[r], 0);
    cap.push(-1, cVals[r], 1, cVals[r]);
    if (r < ROWS - 1) { const b = r * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  }
  return { pos: new Float32Array(pos), cap: new Float32Array(cap), idx };
}
const VOLC_ARC_VS = /* glsl */`
attribute vec2 aCap;
attribute vec4 iA, iB, iTime, iStyle; // iTime: tStart, dur, s0, s1; iStyle: gain, jitterAmp, seed, tone
uniform float uT;
varying vec2 vCap;
varying float vS, vReveal, vDiss, vGain, vSeed, vTone;
void main() {
  float dur = max(iTime.y, 1e-4);
  float lt = (uT - iTime.x) / dur;
  if (iStyle.x <= 0.002 || lt < 0.0 || lt > 1.0) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    vCap = vec2(0.0); vS = 0.0; vReveal = 0.0; vDiss = 1.0; vGain = 0.0; vSeed = 0.0; vTone = 0.0;
    return;
  }
  float reveal = clamp(lt / 0.16, 0.0, 1.05);
  float s = position.y;
  vS = mix(iTime.z, iTime.w, s);
  if (vS > reveal + 0.04) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    vCap = vec2(0.0); vReveal = 0.0; vDiss = 1.0; vGain = 0.0; vSeed = 0.0; vTone = 0.0;
    return;
  }
  vec4 va = viewMatrix * vec4(iA.xyz, 1.0);
  vec4 vb = viewMatrix * vec4(iB.xyz, 1.0);
  if (va.z > -0.12 && vb.z > -0.12) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    vCap = vec2(0.0); vReveal = 0.0; vDiss = 1.0; vGain = 0.0; vSeed = 0.0; vTone = 0.0;
    return;
  }
  va.z = min(va.z, -0.12);
  vb.z = min(vb.z, -0.12);
  vec4 p = mix(va, vb, s);
  vec2 d = vb.xy - va.xy;
  float len = length(d);
  vec2 tang = len > 1e-4 ? d / len : vec2(0.0, 1.0);
  vec2 norm = vec2(-tang.y, tang.x);
  float pin = sin(s * 3.14159265);
  float snapT = floor(uT * 42.0) * 1.93 + iStyle.z * 17.3;
  float jag = sin(s * 18.5 + snapT) * 0.58 + sin(s * 43.0 - snapT * 1.63) * 0.29 + cos(s * 79.0 + snapT * 2.3) * 0.13;
  p.xy += norm * (pin * iStyle.y * jag);
  float hw = mix(iA.w, iB.w, s);
  p.xy += norm * (aCap.x * hw) + tang * (aCap.y * hw);
  float p1 = (lt - 0.14) / 0.06, p2 = (lt - 0.34) / 0.07;
  float restrike = 0.78 + 0.55 * exp(-p1 * p1) + 0.45 * exp(-p2 * p2);
  vCap = aCap;
  vReveal = reveal;
  vDiss = smoothstep(0.40, 1.0, lt);
  vGain = iStyle.x * restrike * (1.0 - smoothstep(0.75, 1.0, lt));
  vSeed = iStyle.z;
  vTone = iStyle.w;
  gl_Position = projectionMatrix * p;
}`;
const VOLC_ARC_FS = /* glsl */`
uniform float uT;
varying vec2 vCap;
varying float vS, vReveal, vDiss, vGain, vSeed, vTone;
${NOISE}
void main() {
  if (vGain <= 0.002 || vS > vReveal) discard;
  float r = length(vCap);
  if (r >= 0.999) discard;
  float omr = max(1e-4, 1.0 - r);
  float beadNoise = vn(vec2(vS * 26.0 + vSeed * 11.0, floor(uT * 30.0) * 0.37 + vSeed * 5.0));
  float beadMask = smoothstep(vDiss * 1.08 - 0.12, vDiss * 1.08 + 0.16, beadNoise + omr * 0.28);
  if (beadMask < 0.01) discard;
  float tipBoost = 1.0 + 1.5 * exp(-max(0.0, vReveal - vS) * 24.0) * step(vReveal, 0.99);
  float core = pow(omr, 5.4), mid = pow(omr, 2.2), halo = pow(omr, 1.15);
  vec3 coreC = vec3(2.85, 2.48, 1.78);
  vec3 midC  = mix(vec3(2.05, 1.02, 0.18), vec3(2.38, 1.48, 0.34), vTone);
  vec3 edgeC = mix(vec3(1.25, 0.28, 0.03), vec3(1.55, 0.52, 0.08), vTone);
  vec3 col = edgeC * (halo * 0.72) + midC * (mid * 1.15) + coreC * (core * 2.15 * tipBoost);
  gl_FragColor = vec4(col * (beadMask * vGain), 1.0);
}`;

// ---- 2. Swirling glowing phoenix fire feathers: 3D fluttering plumes that burn from tip to quill
const FEATHER_VS = /* glsl */`
attribute vec4 iOrigin, iMotion, iSeed; // iOrigin: xyz,size; iMotion: tStart,dur,radDrift,swirlFreq; iSeed: d1,d2,d3,yaw0
uniform float uT;
varying vec2 vUv;
varying float vAge, vSeed;
${BILLBOARD}
void main() {
  float dur = max(iMotion.y, 1e-4);
  float lt = (uT - iMotion.x) / dur;
  if (lt < 0.0 || lt > 1.0) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    vUv = vec2(0.0); vAge = 1.0; vSeed = 0.0;
    return;
  }
  float sw = iSeed.w + uT * iMotion.w + sin(lt * 6.283185 + iSeed.x * 10.0) * 0.55;
  float outR = iMotion.z * (0.35 * lt + 0.65 * sqrt(lt));
  vec3 center = iOrigin.xyz + vec3(cos(sw) * outR, sin(lt * 3.14159 + iSeed.y * 3.0) * 1.4 - lt * lt * 2.8, sin(sw) * outR);
  vec3 right = camRight(), up = camUp(), back = camBack();
  float roll = iSeed.z * 6.283185 + uT * (1.7 + 1.4 * iSeed.x);
  float flt = sin(uT * 4.2 + iSeed.y * 19.0) * 0.65;
  float cr = cos(roll), sr = sin(roll), cf = cos(flt), sf = sin(flt);
  vec3 bx = right * cr + up * sr;
  vec3 by = (-right * sr + up * cr) * cf + back * sf;
  vec3 wp = center + (bx * position.x + by * position.y) * iOrigin.w;
  vUv = position.xy;
  vAge = lt;
  vSeed = iSeed.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const FEATHER_FS = /* glsl */`
varying vec2 vUv;
varying float vAge, vSeed;
${NOISE}
void main() {
  vec2 p = vUv * 2.0;
  float x = p.x - 0.14 * (1.0 - p.y * p.y);
  float tip = 1.0 - 0.50 * smoothstep(-0.15, 1.0, p.y);
  float halfW = 0.34 * pow(max(1e-4, 1.0 - min(0.999, p.y * p.y)), 0.58) * tip;
  float barbs = 0.84 + 0.16 * sin((p.y * 14.0 - abs(x) * 9.0) * 1.4 + vSeed * 20.0);
  float shape = (1.0 - smoothstep(halfW * 0.50, halfW + 0.03, abs(x))) * step(abs(p.y), 0.96) * barbs;
  float rachis = exp(-x * x * 240.0) * (1.0 - smoothstep(0.60, 0.94, abs(p.y)));
  float burnAt = smoothstep(0.58, 0.98, vAge) * 1.25 - 0.05;
  float field = (0.5 - p.y * 0.5) * 0.72 + vn(vec2(p.y * 6.0 + vSeed * 19.0, p.x * 5.0)) * 0.28;
  float alive = smoothstep(burnAt - 0.10, burnAt + 0.02, field);
  float seam = (1.0 - smoothstep(0.0, 0.10, max(0.0, field - burnAt))) * alive * step(0.01, burnAt);
  float edge = (1.0 - smoothstep(0.76, 0.98, abs(p.x))) * (1.0 - smoothstep(0.76, 0.98, abs(p.y)));
  float vis = smoothstep(0.0, 0.12, vAge) * (1.0 - smoothstep(0.88, 1.0, vAge));
  float inFill = max(0.0, 1.0 - abs(x) / max(0.05, halfW));
  vec3 vane = mix(vec3(0.95, 0.14, 0.01), vec3(1.85, 0.62, 0.08), smoothstep(0.0, 0.72, inFill));
  vec3 col = (vane * shape + vec3(2.2, 1.35, 0.42) * rachis + vec3(2.4, 0.98, 0.18) * seam) * (alive * vis * edge * 0.86);
  gl_FragColor = vec4(col, 1.0);
}`;

// ---- 2B. Billowing 3D S-curving phoenix wingtip & tail flame streamers (replaces stiff static ribbons)
const PHOENIX_STREAM_VS = /* glsl */`
attribute vec4 iAnchor, iFlow, iStyle; // iAnchor: root xyz, len; iFlow: dir xyz, baseWidth; iStyle: seed, liftBias, phase, active
uniform float uT;
varying vec2 vUv;
varying float vSeed, vActive;
vec3 phStreamPos(float v, vec3 root, float len, vec3 flow, vec3 lat, vec3 upV, float seed, float liftBias, float phase) {
  float env = v * v;
  float swLat = sin(v * 5.6 - uT * 6.2 + seed * 6.283185) * 0.14 * len * env;
  float swUp = cos(v * 3.8 - uT * 4.4 + phase * 6.283185) * 0.10 * len * env;
  float thermal = liftBias * env * len * 0.18;
  return root + flow * (v * len) + lat * swLat + upV * swUp + vec3(0.0, thermal, 0.0);
}
void main() {
  if (iAnchor.w <= 0.001 || iStyle.w <= 0.001) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    vUv = vec2(0.0); vSeed = 0.0; vActive = 0.0;
    return;
  }
  float v = position.y;
  vec3 flow = normalize(iFlow.xyz + vec3(1e-5, 0.0, 0.0));
  vec3 refUp = abs(flow.y) > 0.92 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  vec3 lat = normalize(cross(flow, refUp));
  vec3 upV = normalize(cross(lat, flow));
  vec3 p = phStreamPos(v, iAnchor.xyz, iAnchor.w, flow, lat, upV, iStyle.x, iStyle.y, iStyle.z);
  vec3 pPrev = phStreamPos(max(0.0, v - 0.03), iAnchor.xyz, iAnchor.w, flow, lat, upV, iStyle.x, iStyle.y, iStyle.z);
  vec3 pNext = phStreamPos(min(1.0, v + 0.03), iAnchor.xyz, iAnchor.w, flow, lat, upV, iStyle.x, iStyle.y, iStyle.z);
  vec3 tang = normalize(pNext - pPrev + vec3(1e-5, 0.0, 0.0));
  vec3 side = normalize(cross(tang, cameraPosition - p) + vec3(1e-5, 0.0, 0.0));
  float taper = (0.45 + 0.55 * smoothstep(0.0, 0.10, v)) * pow(max(1e-4, 1.0 - v), 1.15);
  vec3 wp = p + side * (position.x * iFlow.w * taper);
  vUv = vec2(position.x + 0.5, v);
  vSeed = iStyle.x;
  vActive = iStyle.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const PHOENIX_STREAM_FS = /* glsl */`
uniform float uT, uPhU, uGain;
varying vec2 vUv;
varying float vSeed, vActive;
${NOISE}
void main() {
  if (uGain <= 0.002 || vActive <= 0.002) discard;
  float x = abs(vUv.x * 2.0 - 1.0), v = vUv.y;
  float n = fbm(vec2(v * 6.5 - uT * 4.8, x * 2.8 + vSeed * 19.0));
  float n2 = fbm(vec2(v * 12.0 - uT * 7.2 + vSeed * 7.0, x * 4.2));
  float body = exp(-x * x * 2.2) * (0.55 + 0.68 * n);
  float core = exp(-x * x * 9.5) * (1.0 - smoothstep(0.15, 0.88, v)) * (0.60 + 0.50 * n2);
  float burnAt = smoothstep(0.62, 0.90, uPhU) * 1.25 - 0.05;
  float field = (1.0 - v) * 0.74 + n * 0.26;
  float alive = smoothstep(burnAt - 0.10, burnAt + 0.02, field);
  float seam = (1.0 - smoothstep(0.0, 0.10, max(0.0, field - burnAt))) * alive * step(0.01, burnAt);
  float edge = (1.0 - smoothstep(0.66, 0.98, x)) * smoothstep(0.0, 0.035, v) * (1.0 - smoothstep(0.70, 1.0, v));
  float heat = clamp(0.34 + 0.44 * body + 0.34 * core - 0.26 * v, 0.0, 0.96);
  vec3 col = fireRamp(heat) * (body * 0.96) + vec3(2.3, 0.94, 0.18) * (seam * 0.70);
  gl_FragColor = vec4(col * (alive * edge * uGain * vActive), 1.0);
}`;

// ---- 3. Anti-gravity levitating basalt debris around the caster (1.45..4.6 m clear of Vivi)
function makeRockGeo() {
  const V = [
    [0.0, 0.72, 0.08], [0.58, 0.16, 0.34], [0.22, 0.22, -0.58], [-0.54, 0.26, -0.32], [-0.46, 0.12, 0.48],
    [0.08, -0.62, -0.04],
  ];
  const F = [
    [0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1],
    [5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4],
  ];
  const pos = [], nor = [];
  for (const [ia, ib, ic] of F) {
    const a = V[ia], b = V[ib], c = V[ic];
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
    const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor) };
}
const DEBRIS_VS = /* glsl */`
attribute vec4 iBase, iInfo; // iBase: wx,gy,wz,scale; iInfo: peakLift,seed,spinSpd,scatterAngle
uniform float uT;
varying vec3 vWorldNorm, vWorldPos;
varying float vLocalY, vSeed, vBurn;
void main() {
  if (uT < 1.08 || uT > 7.22 || iBase.w <= 0.001) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    vWorldNorm = vec3(0.0, 1.0, 0.0); vWorldPos = vec3(0.0); vLocalY = 0.0; vSeed = 0.0; vBurn = 1.0;
    return;
  }
  float pop = smoothstep(1.08, 1.24, uT);
  float floatU = smoothstep(1.42, 4.95, uT);
  float fallU = clamp((uT - 5.75) / 0.26, 0.0, 1.0);
  float drop = fallU * fallU;
  float bU = clamp((uT - 6.01) / 0.44, 0.0, 1.0);
  float bounce = sin(bU * 3.14159265) * 0.42 * (1.0 - 0.35 * iInfo.y) * step(6.01, uT);
  float sc = smoothstep(6.01, 6.55, uT) * (0.45 + 1.15 * iInfo.y);
  float shiv = smoothstep(5.25, 5.45, uT) * (1.0 - smoothstep(5.72, 5.80, uT));
  float bob = sin(uT * 1.45 + iInfo.y * 28.0) * 0.14 * floatU * (1.0 - drop);
  float liftH = (0.32 * pop + iInfo.x * floatU) * (1.0 - drop) + bob + bounce;

  vec3 ax = normalize(vec3(sin(iInfo.y * 19.0), 0.72 + cos(iInfo.y * 11.0), cos(iInfo.y * 23.0)) + vec3(1e-5, 0.0, 0.0));
  float ang = iInfo.y * 6.283185 + (uT - 1.08) * iInfo.z * (1.0 - 0.78 * smoothstep(6.01, 6.45, uT));
  float ca = cos(ang), sa = sin(ang);
  vec3 p0 = position * iBase.w;
  vec3 rp = p0 * ca + cross(ax, p0) * sa + ax * dot(ax, p0) * (1.0 - ca);
  vec3 rn = normal * ca + cross(ax, normal) * sa + ax * dot(ax, normal) * (1.0 - ca);

  vec3 c = iBase.xyz + vec3(
    cos(iInfo.w) * sc + sin(uT * 52.0 + iInfo.y * 30.0) * 0.045 * shiv,
    liftH + 0.06 * pop,
    sin(iInfo.w) * sc + cos(uT * 49.0 + iInfo.y * 19.0) * 0.045 * shiv
  );
  vec3 wp = c + rp;
  vWorldPos = wp;
  vWorldNorm = normalize(rn + vec3(1e-5, 0.0, 0.0));
  vLocalY = position.y;
  vSeed = iInfo.y;
  vBurn = smoothstep(6.48, 7.18, uT);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const DEBRIS_FS = /* glsl */`
uniform vec3 uSun;
uniform float uWarmGlow;
varying vec3 vWorldNorm, vWorldPos;
varying float vLocalY, vSeed, vBurn;
${NOISE}
void main() {
  float n = vn(vec2(vLocalY * 4.5 + vSeed * 21.0, (vWorldPos.x + vWorldPos.z) * 2.2));
  float margin = (0.55 + n * 0.45 + vLocalY * 0.25) - vBurn * 1.25;
  if (vBurn > 0.001 && margin < 0.0) discard;
  vec3 N = normalize(vWorldNorm);
  float top = clamp(dot(N, normalize(uSun)) * 0.5 + 0.5, 0.0, 1.0);
  float under = pow(clamp(-N.y * 0.78 + 0.14, 0.0, 1.0), 2.1);
  vec3 basalt = mix(vec3(0.075, 0.080, 0.092), vec3(0.26, 0.24, 0.25), top);
  vec3 fireGlow = vec3(1.55, 0.46, 0.06) * (under * min(uWarmGlow, 1.4) * 0.78);
  float seam = (1.0 - smoothstep(0.0, 0.14, margin)) * step(0.005, vBurn);
  vec3 col = basalt + fireGlow + vec3(2.4, 0.92, 0.16) * seam;
  gl_FragColor = vec4(col, 1.0);
}`;

// ---- 4A. Volumetric god rays fanning down through the cloud hole
const GODRAY_VS = /* glsl */`
attribute vec4 iPos, iSeed; // iPos: angle, radOffset, width, length; iSeed: phase, slant, unused, unused
uniform vec3 uHole, uTarget;
uniform float uT;
varying vec2 vUv;
varying float vFace, vPhase;
void main() {
  if (iPos.w <= 0.001) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    vUv = vec2(0.0); vFace = 0.0; vPhase = 0.0;
    return;
  }
  float a = iPos.x + uT * 0.055;
  vec3 top = uHole + vec3(cos(a) * iPos.y, 1.2, sin(a) * iPos.y);
  vec3 aim = mix(uTarget, uHole, 0.15) + vec3(cos(a + iSeed.y) * (iPos.y * 2.1), -2.0, sin(a + iSeed.y) * (iPos.y * 2.1));
  vec3 dir = normalize(aim - top + vec3(1e-5, 0.0, 0.0));
  float v = position.y;
  vec3 wp = top + dir * (iPos.w * v);
  vec3 side = normalize(cross(dir, cameraPosition - wp) + vec3(1e-5, 0.0, 0.0));
  float w = iPos.z * (0.45 + 0.95 * v);
  wp += side * position.x * w;
  vUv = vec2(position.x + 0.5, v);
  vFace = abs(dot(cross(dir, side), normalize(cameraPosition - wp)));
  vPhase = iSeed.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const GODRAY_FS = /* glsl */`
uniform float uT, uGain;
varying vec2 vUv;
varying float vFace, vPhase;
${NOISE}
void main() {
  float x = abs(vUv.x * 2.0 - 1.0), v = vUv.y;
  float across = exp(-x * x * 5.2) * (1.0 - smoothstep(0.72, 0.98, x));
  float along = smoothstep(0.0, 0.14, v) * (1.0 - smoothstep(0.42, 0.96, v));
  float shimmer = 0.55 + 0.45 * fbm(vec2(vUv.x * 3.5 + vPhase * 9.0, v * 2.2 - uT * 0.35));
  float a = across * along * shimmer * clamp(vFace * 1.4, 0.0, 1.0) * uGain;
  gl_FragColor = vec4(vec3(1.18, 0.58, 0.15) * a, 1.0);
}`;

// ---- 4B. 3D Solar Prominence plasma loops anchored on the hanging sun
const PROM_VS = /* glsl */`
attribute vec4 iDir, iInfo; // iDir: theta, phi, tilt, archH; iInfo: span, width, speed, seed
uniform vec3 uSunPos;
uniform float uSunSc, uCond, uT;
varying vec2 vUv;
varying float vSpeed, vSeed;
vec3 sph(float th, float ph) {
  float cp = cos(ph);
  return vec3(cp * cos(th), sin(ph), cp * sin(th));
}
vec3 archPt(float u, vec4 d, vec4 info, float rBase, float hMax) {
  float ang = (u - 0.5) * info.x;
  vec3 n0 = sph(d.x, d.y);
  vec3 ax = normalize(cross(n0, vec3(cos(d.z), 0.35, sin(d.z))) + vec3(1e-5, 0.0, 0.0));
  vec3 tang = normalize(cross(ax, n0));
  vec3 dir = normalize(n0 * cos(ang) + tang * sin(ang));
  float lift = sin(u * 3.14159265) * hMax;
  return uSunPos + dir * (rBase + lift);
}
void main() {
  if (iInfo.y <= 0.001) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    vUv = vec2(0.0); vSpeed = 1.0; vSeed = 0.0;
    return;
  }
  float u = position.y;
  float rBase = uSunSc * 0.92;
  float hMax = uSunSc * iDir.w * (1.0 - 0.58 * uCond);
  vec3 p = archPt(u, iDir, iInfo, rBase, hMax);
  vec3 p2 = archPt(min(1.0, u + 0.025), iDir, iInfo, rBase, hMax);
  vec3 tang = normalize(p2 - p + vec3(1e-5, 0.0, 0.0));
  vec3 side = normalize(cross(tang, cameraPosition - p) + vec3(1e-5, 0.0, 0.0));
  float w = iInfo.y * uSunSc * (0.35 + 0.65 * sin(u * 3.14159265));
  vec3 wp = p + side * position.x * w;
  vUv = vec2(position.x + 0.5, u);
  vSpeed = iInfo.z;
  vSeed = iInfo.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const PROM_FS = /* glsl */`
uniform float uT, uGain;
varying vec2 vUv;
varying float vSpeed, vSeed;
${NOISE}
void main() {
  float x = abs(vUv.x * 2.0 - 1.0), u = vUv.y;
  float flow = fbm(vec2(u * 6.0 - uT * vSpeed, x * 2.5 + vSeed * 17.0));
  float arch = sin(u * 3.14159265);
  float across = exp(-x * x * 4.5) * (1.0 - smoothstep(0.68, 0.98, x));
  float along = smoothstep(0.0, 0.14, u) * (1.0 - smoothstep(0.86, 1.0, u));
  float core = exp(-x * x * 16.0) * (0.4 + 0.8 * flow);
  vec3 col = mix(vec3(1.75, 0.36, 0.03), vec3(2.15, 0.98, 0.16), clamp(core, 0.0, 1.0));
  float a = across * along * (0.35 + 0.85 * flow) * (0.65 + 0.35 * arch) * uGain;
  gl_FragColor = vec4(col * a, 1.0);
}`;

// ---- 4C. Condense sky-wide vacuum suction filaments streaking into the sun
const SUCTION_VS = /* glsl */`
attribute vec4 iFrom, iInfo; // iFrom: world start xyz, w=width; iInfo: tStart, dur, lenScale, seed
uniform vec3 uSunPos;
uniform float uT;
varying vec2 vUv;
varying float vAlpha, vSeed;
void main() {
  float dur = max(iInfo.y, 1e-4);
  float u = (uT - iInfo.x) / dur;
  if (iInfo.z <= 0.001 || u < 0.0 || u > 1.0) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    vUv = vec2(0.0); vAlpha = 0.0; vSeed = 0.0;
    return;
  }
  float e = u * u * (0.35 + 0.65 * u);
  vec3 toSun = uSunPos - iFrom.xyz;
  float dist = length(toSun);
  vec3 dir = toSun / max(dist, 0.001);
  float headD = dist * e;
  float tailD = max(0.0, headD - dist * iInfo.z * (1.0 - 0.5 * u));
  vec3 P = iFrom.xyz + dir * mix(tailD, headD, position.y);
  vec3 side = normalize(cross(dir, cameraPosition - P) + vec3(1e-5, 0.0, 0.0));
  float w = iFrom.w * (0.25 + 0.75 * sin(position.y * 3.14159265)) * (1.0 - 0.45 * u);
  vUv = vec2(position.x + 0.5, position.y);
  vAlpha = sin(u * 3.14159265) * (1.0 - smoothstep(0.75, 1.0, u));
  vSeed = iInfo.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(P + side * position.x * w, 1.0);
}`;
const SUCTION_FS = /* glsl */`
varying vec2 vUv;
varying float vAlpha, vSeed;
void main() {
  float x = abs(vUv.x * 2.0 - 1.0), v = vUv.y;
  float across = exp(-x * x * 4.5) * (1.0 - smoothstep(0.66, 0.98, x));
  float along = smoothstep(0.0, 0.28, v) * (1.0 - smoothstep(0.70, 0.98, v));
  vec3 col = mix(vec3(1.95, 0.76, 0.16), vec3(2.45, 1.72, 0.65), v * across);
  gl_FragColor = vec4(col * (across * along * vAlpha * 0.85), 1.0);
}`;

// ---- 5A. Soft Wilson condensation rings around the mushroom stem and cap neck
function makeWilsonGeo(segU = 44, segV = 10) {
  const aRing = [], idx = [], pos = [];
  for (let rId = 0; rId < 2; rId++) {
    const base = rId * (segU + 1) * (segV + 1);
    for (let j = 0; j <= segV; j++) for (let i = 0; i <= segU; i++) {
      aRing.push((i / segU) * TAU, (j / segV) * TAU, rId);
      pos.push(0, 0, 0);
    }
    for (let j = 0; j < segV; j++) for (let i = 0; i < segU; i++) {
      const a = base + j * (segU + 1) + i, b = a + 1, c = a + segU + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aRing', new THREE.Float32BufferAttribute(aRing, 3));
  g.setIndex(idx);
  return g;
}
const WILSON_VS = /* glsl */`
attribute vec3 aRing; // theta, phi, ringId (0 lower, 1 upper)
uniform vec3 uCenter;
uniform float uPost;
varying vec3 vN, vW, vRing;
varying float vFade;
void main() {
  float id = aRing.z;
  float t0 = mix(0.22, 0.48, id);
  float dur = mix(2.50, 2.75, id);
  float lt = clamp((uPost - t0) / dur, 0.0, 1.0);
  if (lt <= 0.001 || lt >= 0.999) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    vN = vec3(0.0, 1.0, 0.0); vW = vec3(0.0); vRing = aRing; vFade = 0.0;
    return;
  }
  float e = 1.0 - (1.0 - lt) * (1.0 - lt);
  float R = mix(mix(4.6, 10.6, e), mix(5.8, 12.8, e), id);
  float H = mix(mix(3.9, 7.6, e), mix(7.2, 11.4, e), id);
  float rTube = mix(mix(0.95, 1.65, e), mix(1.15, 1.95, e), id);
  float th = aRing.x + id * 0.6, ph = aRing.y;
  vec3 rad = vec3(cos(th), 0.0, sin(th));
  vec3 off = rad * (rTube * cos(ph)) + vec3(0.0, rTube * 0.68 * sin(ph), 0.0);
  vec3 wp = uCenter + rad * R + vec3(0.0, H, 0.0) + off;
  vW = wp;
  vN = normalize(rad * cos(ph) + vec3(0.0, sin(ph), 0.0));
  vRing = vec3(th, ph, id);
  vFade = smoothstep(0.0, 0.16, lt) * (1.0 - smoothstep(0.55, 1.0, lt));
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const WILSON_FS = /* glsl */`
uniform float uT;
varying vec3 vN, vW, vRing;
varying float vFade;
${NOISE}
void main() {
  if (vFade <= 0.002) discard;
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float soft = pow(max(1e-4, ndv), 1.55);
  vec2 q = vec2(cos(vRing.x) * 2.2 + vRing.z * 5.0, sin(vRing.x) * 2.2 + sin(vRing.y) * 0.8 + cos(vRing.y) * 0.6);
  float n = fbm(q * 2.2 + vec2(uT * 0.25, -uT * 0.35));
  float mist = smoothstep(0.24, 0.78, n) * soft * vFade;
  float alpha = clamp(mist * 0.46, 0.0, 0.56);
  if (alpha <= 0.005) discard;
  float under = clamp(-N.y * 0.75 + 0.25, 0.0, 1.0);
  vec3 col = mix(vec3(0.76, 0.78, 0.82), vec3(0.95, 0.94, 0.92), clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
  col += vec3(1.15, 0.42, 0.08) * (under * 0.65);
  gl_FragColor = vec4(col * alpha, alpha);
}`;

// ---- 5B. Secondary ground fire-sweep skimming outward across the crater terrain
const SWEEP_FS = /* glsl */`
uniform float uT, uSweep, uGroundY;
varying vec2 vP;
varying vec3 vW;
${NOISE}
void main() {
  if (uSweep <= 0.001 || uSweep >= 0.999) discard;
  float r = length(vP);
  vec2 unit = vP / max(r, 1e-4);
  float front = 0.12 + 0.82 * (1.0 - (1.0 - uSweep) * (1.0 - uSweep));
  float n = fbm(unit * 4.2 + vec2(r * 6.0 - uT * 2.8, 3.1));
  float sd = (r - front + (n - 0.5) * 0.08) / 0.09;
  float band = exp(-sd * sd);
  float fade = smoothstep(0.0, 0.10, uSweep) * (1.0 - smoothstep(0.55, 1.0, uSweep));
  float cliff = 1.0 - smoothstep(1.3, 2.6, abs(vW.y - uGroundY));
  float rim = 1.0 - smoothstep(0.78, 0.99, r);
  float k = band * (0.45 + 0.9 * n) * fade * cliff * rim;
  gl_FragColor = vec4(fireRamp(0.28 + 0.65 * k) * (k * 0.55), 1.0);
}`;

// ---- 5C. Arcing molten lava ejecta on true parabolic ballistic trajectories
const EJECTA_VS = /* glsl */`
attribute vec4 iDir, iInfo; // iDir: vx,vy,vz,lenScale; iInfo: tDelay,dur,width,seed
uniform vec3 uOrigin;
uniform float uPost;
varying vec2 vUv;
varying float vLt, vOn;
void main() {
  float dur = max(iInfo.y, 1e-4);
  float lt = (uPost - iInfo.x) / dur;
  if (iInfo.z <= 0.001 || lt < 0.0 || lt > 1.0) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    vUv = vec2(0.0); vLt = 1.0; vOn = 0.0;
    return;
  }
  float tSec = lt * dur;
  vec3 v0 = iDir.xyz;
  vec3 head = uOrigin + v0 * tSec + vec3(0.0, -0.5 * 17.0 * tSec * tSec, 0.0);
  if (head.y < uOrigin.y - 0.45) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    vUv = vec2(0.0); vLt = 1.0; vOn = 0.0;
    return;
  }
  vec3 vel = v0 + vec3(0.0, -17.0 * tSec, 0.0);
  float spd = length(vel);
  vec3 tang = vel / max(spd, 0.01);
  float streak = clamp(spd * 0.10, 0.6, 3.8) * iDir.w;
  vec3 P = head - tang * (streak * (1.0 - position.y));
  vec3 side = normalize(cross(tang, cameraPosition - P) + vec3(1e-5, 0.0, 0.0));
  float w = iInfo.z * (1.0 - 0.35 * lt);
  vUv = vec2(position.x + 0.5, position.y);
  vLt = lt;
  vOn = 1.0 - smoothstep(0.75, 1.0, lt);
  gl_Position = projectionMatrix * viewMatrix * vec4(P + side * position.x * w, 1.0);
}`;
const EJECTA_FS = /* glsl */`
varying vec2 vUv;
varying float vLt, vOn;
void main() {
  float x = abs(vUv.x * 2.0 - 1.0), v = vUv.y;
  float k = v / 0.86, c = clamp((v - 0.86) / 0.14, 0.0, 1.0);
  float w = mix(k * k, sqrt(max(0.0, 1.0 - c * c)), step(0.86, v));
  float shape = 1.0 - smoothstep(w * 0.35, w + 0.02, x);
  float hx = (0.86 - v) * 6.5;
  float head = exp(-hx * hx) * exp(-x * x * 5.0);
  float ends = (1.0 - smoothstep(0.72, 0.98, x)) * (1.0 - smoothstep(0.92, 1.0, v)) * smoothstep(0.0, 0.12, v);
  vec3 hot = mix(vec3(2.8, 1.8, 0.65), vec3(1.75, 0.36, 0.04), smoothstep(0.15, 0.95, vLt));
  gl_FragColor = vec4((hot * (shape * v * 0.65 + head * 1.15)) * (vOn * ends), 1.0);
}`;

// Matching mushroom cloud size curve from tools/make-vat-assets.mjs for lightning arc anchoring
function nukeCapAt(u) {
  const ball = 1 - Math.pow(1 - clamp01(u / 0.055), 3);
  const rise = 1 - Math.pow(1 - clamp01((u - 0.07) / 0.60), 2.4);
  const lt = clamp01((u - 0.45) / 0.55), late = lt * lt * (3 - 2 * lt);
  return {
    Rc: 1.2 + 4.3 * ball + 2.9 * rise + 1.1 * late,
    H: 0.5 + 0.9 * ball + 9.6 * rise + 1.3 * late,
  };
}

// Exact phoenix wingtip / tail plume tip trajectories matching bakePhoenixVat() in tools/make-vat-assets.mjs
const PH_FOLD = [[0.50, 5.6, 0.0], [1.25, 4.7, -0.7], [1.45, 3.0, -0.8], [0.90, 1.6, -0.5]];
const PH_OPEN = [[0.50, 5.6, 0.0], [2.30, 8.7, -0.35], [4.70, 10.3, -0.2], [5.60, 11.5, 0.45]];
const phEaseOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const phEaseOutBack = (x) => { const xx = clamp01(x), c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(xx - 1, 3) + c1 * Math.pow(xx - 1, 2); };
const phSmooth = (a, b, x) => ease(seg(x, a, b));
function phoenixLocalPoint(u, kind, side, out) {
  const rise = -3.4 * (1 - phEaseOut(u / 0.16)) + 2.2 * phSmooth(0.10, 0.50, u) + 1.9 * phSmooth(0.58, 1.0, u);
  if (kind === 'wing') {
    let sp = phEaseOutBack((u - 0.06) / 0.30);
    sp += 0.075 * Math.sin((u - 0.36) * TAU * 1.7) * phSmooth(0.36, 0.44, u) * (1 - phSmooth(0.60, 0.70, u));
    sp += 0.15 * phSmooth(0.64, 1.0, u);
    const rx = side * (PH_FOLD[3][0] + (PH_OPEN[3][0] - PH_FOLD[3][0]) * sp);
    const ry = PH_FOLD[3][1] + (PH_OPEN[3][1] - PH_FOLD[3][1]) * sp + rise;
    const rz = PH_FOLD[3][2] + (PH_OPEN[3][2] - PH_FOLD[3][2]) * sp + 0.35;
    const phiFold = 8 * Math.PI / 180, phiOpen = 150 * Math.PI / 180;
    const phi = phiFold + (phiOpen - phiFold) * clamp01(sp);
    const dx = side * Math.sin(phi), dy = -Math.cos(phi), dz = 0.06;
    const dl = Math.hypot(dx, dy, dz) || 1;
    const ext = phEaseOutBack((u - 0.17) / 0.24);
    const sBurn = 1 - (u - 0.54 - 0.35 * 0.12) / 0.18;
    const len = 3.5 * (0.30 + 0.70 * ext), s = Math.max(0.12, Math.min(0.86, sBurn - 0.06));
    out[0] = rx + (dx / dl) * len * s + side * 0.25 * len * 0.22 * s * s;
    out[1] = ry + (dy / dl) * len * s + 0.75 * len * 0.22 * s * s;
    out[2] = rz + (dz / dl) * len * s + 0.15 * len * 0.22 * s * s;
  } else {
    const km = side * 2;
    const rootY = 3.182 + rise, rootZ = -0.1488;
    const sBurn = 1 - (u - 0.50 - 0.35 * 0.12) / 0.28;
    const drop = Math.max(0.3, rootY - 0.45), s = Math.max(0.12, Math.min(0.78, sBurn - 0.06)) * phEaseOut(u / 0.22), s2 = s * s;
    out[0] = Math.sin(km * 0.5) * (1.7 * s + 4.4 * s2);
    out[1] = Math.max(0.22, rootY - drop * (1 - Math.pow(1 - s, 1.6)) + (1.5 - Math.abs(km) * 0.25) * s2 * s2);
    out[2] = rootZ - 0.05 + (0.9 - Math.abs(km) * 0.15) * s;
  }
}

export function createVfxSunfall({ heightAt = () => 0, seed = 20261305, ribbons = null, onBeat = null } = {}) {
  const object = new THREE.Group();
  object.name = 'vfx-sunfall';
  const rng = mulberry32(seed);
  const pyro = loadPyroFlipbook();
  const made = [];
  const add = (mesh, order) => { mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = order; object.add(mesh); made.push(mesh); return mesh; };
  const mat = (vs, fs, uniforms, o) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, side: THREE.DoubleSide, ...o });
  const uT = { value: 0 };

  // the eclipse (opaque pass, after the world: see the header)
  const veilU = { uK: { value: 0 }, uGlow: { value: 0 }, uAspect: { value: 1 }, uGlowPos: { value: new THREE.Vector3() } };
  const veilGeo = new THREE.BufferGeometry();
  veilGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const veil = add(new THREE.Mesh(veilGeo, mat(VEIL_VS, VEIL_FS, veilU, {
    transparent: false, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  })), 2);

  // on the ground
  const poolU = { uT, uGain: { value: 0 }, uCol: { value: new THREE.Vector3(1.0, 0.40, 0.11) }, uExt: { value: 1 } };
  const poolGeo = makeDisc(32);
  const pool = add(new THREE.Mesh(poolGeo, mat(DISC_VS, POOL_FS, poolU, { ...ADD, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })), -6);
  const sigilU = { uT, uReveal: { value: 0 }, uEnergy: { value: 1 }, uBurn: { value: 0 }, uR: { value: 6 }, uGroundY: { value: 0 }, uExt: { value: SIGIL_EXT } };
  const sigilGeo = makeDisc(56);
  const sigil = add(new THREE.Mesh(sigilGeo, mat(DISC_VS, SIGIL_FS, sigilU, { ...OVER, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })), -5);

  const RIM_SEG = 128;
  const rimGeo = new THREE.BufferGeometry();
  {
    const uv = new Float32Array((RIM_SEG + 1) * 4), idx = [];
    for (let i = 0; i <= RIM_SEG; i++) { uv[i * 4] = i / RIM_SEG; uv[i * 4 + 1] = 0; uv[i * 4 + 2] = i / RIM_SEG; uv[i * 4 + 3] = 1; }
    for (let i = 0; i < RIM_SEG; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const p = new THREE.BufferAttribute(new Float32Array((RIM_SEG + 1) * 6), 3);
    p.setUsage(THREE.DynamicDrawUsage);
    rimGeo.setAttribute('position', p);
    rimGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    rimGeo.setIndex(idx);
  }
  const rimU = { uT, uCenter: { value: new THREE.Vector3() }, uH: { value: 3.4 }, uIgnite: { value: 0 }, uFlare: { value: 0.4 }, uGain: { value: 1 } };
  const rim = add(new THREE.Mesh(rimGeo, mat(RIM_VS, RIM_FS, rimU, ADD)), 4);

  const lanceI = instanced(makeStrip(3), { iBase: 3, iInfo: 4 }, LANCES);
  const lanceU = { uT, uAim: { value: new THREE.Vector3() } };
  const lances = add(new THREE.Mesh(lanceI.geo, mat(LANCE_VS, LANCE_FS, lanceU, ADD)), 7);

  const BEAM_SEG = 20;
  const beamGeo = new THREE.BufferGeometry();
  {
    const uv = [], idx = [], p = [];
    for (let j = 0; j <= BEAM_SEG; j++) { uv.push(-1, j / BEAM_SEG, 1, j / BEAM_SEG); p.push(0, 0, 0, 0, 0, 0); }
    for (let j = 0; j < BEAM_SEG; j++) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    beamGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
    beamGeo.setAttribute('aUV', new THREE.BufferAttribute(new Float32Array(uv), 2));
    beamGeo.setIndex(idx);
  }
  const beamU = { uT, uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3(0, 1, 0) }, uW: { value: 1 }, uHead: { value: 1 }, uTail: { value: 0 }, uGain: { value: 0 }, uLen: { value: 40 } };
  const beam = add(new THREE.Mesh(beamGeo, mat(BEAM_VS, BEAM_FS, beamU, ADD)), 8);

  const flareU = { uPos: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector2(30, 12) }, uGain: { value: 0 } };
  const flareGeo = new THREE.BufferGeometry();
  flareGeo.setAttribute('position', new THREE.BufferAttribute(QUAD.pos, 3));
  flareGeo.setIndex(QUAD.idx);
  const flare = add(new THREE.Mesh(flareGeo, mat(FLARE_VS, FLARE_FS, flareU, { ...ADD, depthTest: false })), 23);

  // in the sky
  const RING_SEG = 160, RING_ROWS = 6;
  const skyGeo = new THREE.BufferGeometry();
  {
    const bt = [], idx = [], p = [];
    for (let j = 0; j <= RING_ROWS; j++) for (let i = 0; i <= RING_SEG; i++) { bt.push(j / RING_ROWS, (i / RING_SEG) * TAU); p.push(0, 0, 0); }
    for (let j = 0; j < RING_ROWS; j++) for (let i = 0; i < RING_SEG; i++) {
      const a = j * (RING_SEG + 1) + i, b = a + 1, c = a + RING_SEG + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    skyGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
    skyGeo.setAttribute('aBT', new THREE.BufferAttribute(new Float32Array(bt), 2));
    skyGeo.setIndex(idx);
  }
  const skyU = { uT, uCenter: { value: new THREE.Vector3() }, uR: { value: 1 }, uW: { value: 6 }, uGain: { value: 0 } };
  const skyRing = add(new THREE.Mesh(skyGeo, mat(SKYRING_VS, SKYRING_FS, skyU, ADD)), -0.5);      // (after the clouds, -1: it runs under them, and they come right behind its front)

  const sunU = { uT, uHeat: { value: 0 } };
  const sun = add(new THREE.Mesh(new THREE.SphereGeometry(1, 36, 24), mat(SUN_VS, SUN_FS, sunU, { transparent: true, depthWrite: true, side: THREE.FrontSide })), -3);
  const coronaU = { uT, uGain: { value: 0 }, uSize: { value: SUN_R * 5 }, uR0: { value: 0.4 } };
  const corona = add(new THREE.Mesh(flareGeo, mat(CORONA_VS, CORONA_FS, coronaU, ADD)), -2);
  const swirlU = { uT, uGain: { value: 0 }, uIn: { value: 0.30 }, uSpin: { value: 0 } };
  const swirl = add(new THREE.Mesh(flareGeo, mat(SWIRL_VS, SWIRL_FS, swirlU, ADD)), -2);

  const cloudI = instanced(QUAD, { iPos: 3, iInfo: 4 }, CLOUDS);
  const cloudU = pyro.bind({
    uT, uSun: { value: new THREE.Vector3() }, uHole: { value: new THREE.Vector3() }, uFront: { value: 0 }, uBlast: { value: 0 },
    uCond: { value: 0 }, uSunGlow: { value: 0 }, uDissolve: { value: 0 }, uFlash: { value: 0 },
  });
  const clouds = add(new THREE.Mesh(cloudI.geo, mat(CLOUD_VS, CLOUD_FS, cloudU, OVER)), -1);

  const CONE_SEG = 28, CONE_ROWS = 8;
  const coneGeo = new THREE.BufferGeometry();
  {
    const vt = [], idx = [], p = [];
    for (let j = 0; j <= CONE_ROWS; j++) for (let i = 0; i <= CONE_SEG; i++) { vt.push(j / CONE_ROWS, (i / CONE_SEG) * TAU); p.push(0, 0, 0); }
    for (let j = 0; j < CONE_ROWS; j++) for (let i = 0; i < CONE_SEG; i++) {
      const a = j * (CONE_SEG + 1) + i, b = a + 1, c = a + CONE_SEG + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    coneGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
    coneGeo.setAttribute('aVT', new THREE.BufferAttribute(new Float32Array(vt), 2));
    coneGeo.setIndex(idx);
  }
  const coneU = { uT, uApex: { value: new THREE.Vector3() }, uBase: { value: new THREE.Vector3() }, uB1: { value: new THREE.Vector3(1, 0, 0) }, uB2: { value: new THREE.Vector3(0, 0, 1) }, uR0: { value: 4 }, uR1: { value: 7 }, uGain: { value: 0 } };
  const cone = add(new THREE.Mesh(coneGeo, mat(CONE_VS, CONE_FS, coneU, ADD)), 1);

  // sky drama: god rays, 3D solar prominences, condense vacuum suction
  const godRayI = instanced(makeStrip(1), { iPos: 4, iSeed: 4 }, GOD_RAYS);
  const godRayU = { uT, uHole: { value: new THREE.Vector3() }, uTarget: { value: new THREE.Vector3() }, uGain: { value: 0 } };
  const godRays = add(new THREE.Mesh(godRayI.geo, mat(GODRAY_VS, GODRAY_FS, godRayU, ADD)), 0.5);

  const promI = instanced(makeStrip(14), { iDir: 4, iInfo: 4 }, PROMS);
  const promU = { uT, uSunPos: { value: new THREE.Vector3() }, uSunSc: { value: SUN_R }, uCond: { value: 0 }, uGain: { value: 0 } };
  const proms = add(new THREE.Mesh(promI.geo, mat(PROM_VS, PROM_FS, promU, ADD)), -1.5);

  const suctionI = instanced(makeStrip(2), { iFrom: 4, iInfo: 4 }, SUCTION);
  const suctionU = { uT, uSunPos: { value: new THREE.Vector3() } };
  const suction = add(new THREE.Mesh(suctionI.geo, mat(SUCTION_VS, SUCTION_FS, suctionU, ADD)), 1.5);

  // anti-gravity levitating basalt debris around the caster
  const debrisI = instanced(makeRockGeo(), { iBase: 4, iInfo: 4 }, DEBRIS);
  const debrisU = { uT, uSun: { value: new THREE.Vector3(0.42, 0.80, 0.44).normalize() }, uWarmGlow: { value: 0 } };
  const debris = add(new THREE.Mesh(debrisI.geo, mat(DEBRIS_VS, DEBRIS_FS, debrisU, { transparent: false, depthWrite: true, side: THREE.FrontSide })), 4);

  // falling and landing + mushroom atmospheric polish
  const sweepGeo = makeDisc(40);
  const sweepU = { uT, uSweep: { value: 0 }, uGroundY: { value: 0 }, uExt: { value: 1 } };
  const sweep = add(new THREE.Mesh(sweepGeo, mat(DISC_VS, SWEEP_FS, sweepU, { ...ADD, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })), 5);

  const wilsonU = { uT, uCenter: { value: new THREE.Vector3() }, uPost: { value: 0 } };
  const wilson = add(new THREE.Mesh(makeWilsonGeo(44, 10), mat(WILSON_VS, WILSON_FS, wilsonU, OVER)), 6.5);

  const meteorI = instanced(makeStrip(1), { iFrom: 3, iTo: 3, iInfo: 4 }, METEORS);
  const meteors = add(new THREE.Mesh(meteorI.geo, mat(METEOR_VS, METEOR_FS, { uT }, ADD)), 8);

  const ejectaI = instanced(makeStrip(2), { iDir: 4, iInfo: 4 }, EJECTA);
  const ejectaU = { uOrigin: { value: new THREE.Vector3() }, uPost: { value: 0 } };
  const ejecta = add(new THREE.Mesh(ejectaI.geo, mat(EJECTA_VS, EJECTA_FS, ejectaU, ADD)), 8.5);

  const petalI = instanced(makeStrip(4), { iDir: 3, iInfo: 4 }, PETALS);
  const petalU = { uOrigin: { value: new THREE.Vector3() }, uAge: { value: 0 } };
  const petals = add(new THREE.Mesh(petalI.geo, mat(PETAL_VS, PETAL_FS, petalU, ADD)), 9);

  const emberI = instanced(QUAD, { iPos: 3, iInfo: 4 }, EMBERS);
  const emberU = { uAge: { value: 0 } };
  const embers = add(new THREE.Mesh(emberI.geo, mat(EMBER_VS, EMBER_FS, emberU, ADD)), 9);

  // volcanic pyro-lightning + swirling phoenix fire feathers
  const boltI = instanced(buildArcCapsuleGeo(), { iA: 4, iB: 4, iTime: 4, iStyle: 4 }, MAX_ARC_SEGS);
  const bolts = add(new THREE.Mesh(boltI.geo, mat(VOLC_ARC_VS, VOLC_ARC_FS, { uT }, ADD)), 9.5);

  const featherI = instanced(QUAD, { iOrigin: 4, iMotion: 4, iSeed: 4 }, FEATHERS);
  const feathers = add(new THREE.Mesh(featherI.geo, mat(FEATHER_VS, FEATHER_FS, { uT }, ADD)), 10);

  const phoenixStreamI = instanced(makeStrip(22), { iAnchor: 4, iFlow: 4, iStyle: 4 }, PHOENIX_STREAMS);
  const phoenixStreamU = { uT, uPhU: { value: 0 }, uGain: { value: 0 } };
  const phoenixStreams = add(new THREE.Mesh(phoenixStreamI.geo, mat(PHOENIX_STREAM_VS, PHOENIX_STREAM_FS, phoenixStreamU, ADD)), 8.8);

  let run = null;                    // the cast going on
  let eclipse = 0, warmth = 0;
  const S = new THREE.Vector3(), T = new THREE.Vector3(), F = new THREE.Vector3(), R = new THREE.Vector3(), C = new THREE.Vector3();
  const sunNow = new THREE.Vector3(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);
  const beat = (name, data) => { if (onBeat) onBeat(name, data || {}); };
  const phPt = [0, 0, 0];

  function layDisc(geo, cx, cz, rad, lift) {
    const pos = geo.attributes.position, ap = geo.attributes.aP.array;
    for (let i = 0; i < pos.count; i++) {
      const x = cx + ap[i * 2] * rad, z = cz + ap[i * 2 + 1] * rad;
      pos.setXYZ(i, x, heightAt(x, z) + lift, z);
    }
    pos.needsUpdate = true;
  }

  function cast(caster, target, { radius = 6.2, bounds = null } = {}) {
    clear();
    const gy = heightAt(target[0], target[2]);
    T.set(target[0], gy, target[2]);
    C.set(caster[0], heightAt(caster[0], caster[2]), caster[2]);
    F.set(T.x - C.x, 0, T.z - C.z);
    if (F.lengthSq() < 1e-4) F.set(0, 0, -1);
    F.normalize();
    R.set(-F.z, 0, F.x);
    S.copy(T).addScaledVector(F, SUN_FWD).addScaledVector(Y, SUN_UP);
    run = { t: 0, radius, fired: new Set(), bursts: 0, meteors: [], phoenixYaw: Math.atan2(-(C.x - T.x), C.z - T.z) };

    layDisc(sigilGeo, T.x, T.z, radius * SIGIL_EXT, 0.05);
    layDisc(poolGeo, T.x, T.z, POOL_R, 0.07);
    layDisc(sweepGeo, T.x, T.z, SWEEP_R, 0.08);
    sigilU.uR.value = radius;
    sigilU.uGroundY.value = gy;
    sweepU.uGroundY.value = gy;
    wilsonU.uCenter.value.copy(T);
    rimU.uCenter.value.copy(T);
    const rp = rimGeo.attributes.position;
    for (let i = 0; i <= RIM_SEG; i++) {
      const a = (i / RIM_SEG) * TAU, x = T.x + Math.cos(a) * radius, z = T.z + Math.sin(a) * radius, y = heightAt(x, z) + 0.04;
      rp.setXYZ(i * 2, x, y, z); rp.setXYZ(i * 2 + 1, x, y, z);
    }
    rp.needsUpdate = true;

    // the lances: three rings, each catching round from the near side
    const rings = [[0.93, 36], [0.63, 24], [0.34, 16]];
    let k = 0;
    for (let ri = 0; ri < rings.length; ri++) {
      const [rr, n] = rings[ri];
      for (let i = 0; i < n && k < LANCES; i++, k++) {
        const a = (i / n) * TAU + ri * 0.4, x = T.x + Math.cos(a) * radius * rr, z = T.z + Math.sin(a) * radius * rr;
        const round = Math.abs(((i / n + 0.5) % 1) - 0.5) * 2;                 // 0 at one side .. 1 opposite
        lanceI.iBase.setXYZ(k, x, heightAt(x, z), z);
        lanceI.iInfo.setXYZW(k, TL.lances + ri * 0.10 + round * 0.30 + rng() * 0.05, rng(), 2.1 + rng() * 1.5 - ri * 0.25, 0.34 + (2 - ri) * 0.12 + rng() * 0.16);
      }
    }
    lanceI.iBase.needsUpdate = lanceI.iInfo.needsUpdate = true;
    lanceU.uAim.value.copy(S);

    // the sky: clouds on rings round the hole, above where the sun will hang (it lights them from under), thickest
    // round the hole; drawn from the highest down
    const puffs = [];
    for (let i = 0; i < CLOUDS; i++) {
      const u = (i + 0.5) / CLOUDS, rad = CLOUD_IN + (CLOUD_OUT - CLOUD_IN) * Math.pow(u, 1.45) + (rng() - 0.5) * 3;
      const a = i * 2.39996 + rng() * 0.5;
      puffs.push({
        x: S.x + Math.cos(a) * rad, z: S.z + Math.sin(a) * rad,
        y: S.y + 5.5 + 5.0 * u + (rng() - 0.5) * 3.0,
        size: 15 + rng() * 8 + u * 14, die: rng(), out: u, roll: rng() * TAU,
      });
    }
    puffs.sort((p, q) => q.y - p.y);
    puffs.forEach((p, i) => { cloudI.iPos.setXYZ(i, p.x, p.y, p.z); cloudI.iInfo.setXYZW(i, p.size, p.die, p.out, p.roll); });
    cloudI.iPos.needsUpdate = cloudI.iInfo.needsUpdate = true;
    cloudU.uHole.value.copy(S);
    skyU.uCenter.value.set(S.x, S.y + 4.5, S.z);
    godRayU.uHole.value.copy(S);
    godRayU.uTarget.value.copy(T);

    // volumetric god rays fanning down through the sky opening
    for (let i = 0; i < GOD_RAYS; i++) {
      const a = (i / GOD_RAYS) * TAU + (rng() - 0.5) * 0.35;
      godRayI.iPos.setXYZW(i, a, 3.8 + rng() * 6.8, 4.2 + rng() * 2.8, 27 + rng() * 9);
      godRayI.iSeed.setXYZW(i, rng(), (rng() - 0.5) * 0.55, 0, 0);
    }
    godRayI.iPos.needsUpdate = godRayI.iSeed.needsUpdate = true;

    // 3D solar prominence loops around the hanging sun
    for (let i = 0; i < PROMS; i++) {
      const th = (i / PROMS) * TAU + rng() * 0.45;
      const ph = (rng() - 0.42) * 0.95;
      promI.iDir.setXYZW(i, th, ph, rng() * TAU, 0.38 + rng() * 0.34);
      promI.iInfo.setXYZW(i, 0.58 + rng() * 0.42, 0.22 + rng() * 0.16, (rng() < 0.5 ? -1 : 1) * (1.2 + rng() * 1.1), rng());
    }
    promI.iDir.needsUpdate = promI.iInfo.needsUpdate = true;

    // condense sky-wide vacuum suction filaments streaking into the sun
    for (let i = 0; i < SUCTION; i++) {
      const a = rng() * TAU, rd = 13 + rng() * 16;
      const sy = S.y - 4.5 + rng() * 15.0;
      suctionI.iFrom.setXYZW(i, S.x + Math.cos(a) * rd, sy, S.z + Math.sin(a) * rd, 0.22 + rng() * 0.22);
      suctionI.iInfo.setXYZW(i, TL.condense - 0.04 + rng() * 0.32, 0.24 + rng() * 0.14, 0.28 + rng() * 0.18, rng());
    }
    suctionI.iFrom.needsUpdate = suctionI.iInfo.needsUpdate = true;

    // anti-gravity levitating basalt debris in front of Vivi (1.65..4.75 m, >= 0.70 m ahead so never clipping camera)
    for (let i = 0; i < DEBRIS; i++) {
      const a = (rng() - 0.5) * 2.25;
      const rd = 1.65 + rng() * 3.10;
      const wx = C.x + (F.x * Math.cos(a) + R.x * Math.sin(a)) * rd;
      const wz = C.z + (F.z * Math.cos(a) + R.z * Math.sin(a)) * rd;
      const liftH = 0.95 + 2.85 * clamp01((rd - 1.5) / 3.2) * (0.65 + 0.55 * rng());
      debrisI.iBase.setXYZW(i, wx, heightAt(wx, wz), wz, 0.08 + rng() * 0.14);
      debrisI.iInfo.setXYZW(i, liftH, rng(), (rng() < 0.5 ? -1 : 1) * (0.9 + rng() * 1.4), Math.atan2(wz - C.z, wx - C.x));
    }
    debrisI.iBase.needsUpdate = debrisI.iInfo.needsUpdate = true;

    // the meteors: out of the hole's edge, down round the circle (never on her)
    for (let i = 0; i < METEORS; i++) {
      const a = i * 2.39996 + rng() * 0.6, rad = radius * 0.75 + (2.0 + 8.5 * Math.sqrt(rng()));
      let x = T.x + Math.cos(a) * rad, z = T.z + Math.sin(a) * rad;
      const dx = x - C.x, dz = z - C.z;
      const ahead = dx * F.x + dz * F.z;                              // never on her, nor behind her (her camera is there)
      if (ahead < 3.0) { x += F.x * (3.0 - ahead); z += F.z * (3.0 - ahead); }
      if (bounds) { x = Math.max(bounds.minX, Math.min(bounds.maxX, x)); z = Math.max(bounds.minZ, Math.min(bounds.maxZ, z)); }
      const b = rng() * TAU;
      const from = [S.x + Math.cos(b) * 8.5, S.y - 2.5 + rng() * 3, S.z + Math.sin(b) * 8.5], to = [x, heightAt(x, z), z];
      const t0 = TL.rain + i * TL.rainStep;
      run.meteors.push({ t0, from, to, hero: i % 3 === 1, index: i, rib: 0, smoke: 0, landed: false });
      meteorI.iFrom.setXYZ(i, from[0], from[1], from[2]);
      meteorI.iTo.setXYZ(i, to[0], to[1], to[2]);
      meteorI.iInfo.setXYZW(i, t0, TL.rainFlight, i % 3 === 1 ? 0.95 : 0.6, rng());
    }
    meteorI.iFrom.needsUpdate = meteorI.iTo.needsUpdate = meteorI.iInfo.needsUpdate = true;

    // the burst: petals thrown out low and wide, a few steep + arcing molten lava ejecta
    petalU.uOrigin.value.set(T.x, T.y + 0.4, T.z);
    for (let i = 0; i < PETALS; i++) {
      const a = (i / PETALS) * TAU + rng() * 0.2, steep = i % 4 === 0;
      const el = steep ? 0.75 + rng() * 0.55 : 0.10 + rng() * 0.42;
      petalI.iDir.setXYZ(i, Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
      petalI.iInfo.setXYZW(i, (steep ? 8 : 10) + rng() * 6, 1.2 + rng() * 1.6, rng() * 0.07, rng());
    }
    petalI.iDir.needsUpdate = petalI.iInfo.needsUpdate = true;

    ejectaU.uOrigin.value.set(T.x, T.y + 0.5, T.z);
    for (let i = 0; i < EJECTA; i++) {
      const a = rng() * TAU, vr = 4.2 + rng() * 9.3, vy = 11.5 + rng() * 10.0;
      ejectaI.iDir.setXYZW(i, Math.cos(a) * vr, vy, Math.sin(a) * vr, 0.75 + rng() * 0.60);
      ejectaI.iInfo.setXYZW(i, 0.04 + rng() * 0.24, 1.15 + rng() * 0.80, 0.22 + rng() * 0.22, rng());
    }
    ejectaI.iDir.needsUpdate = ejectaI.iInfo.needsUpdate = true;

    for (let i = 0; i < EMBERS; i++) {
      const a = rng() * TAU, rad = 1.5 + 17 * Math.pow(rng(), 0.7), x = T.x + Math.cos(a) * rad, z = T.z + Math.sin(a) * rad;
      emberI.iPos.setXYZ(i, x, heightAt(x, z) + 0.06 + rng() * 0.25, z);
      emberI.iInfo.setXYZW(i, rng(), 0.10 + rng() * 0.16, 1.6 + rng() * 2.6, rad * 0.016 + rng() * 0.25);
    }
    emberI.iPos.needsUpdate = emberI.iInfo.needsUpdate = true;

    // volcanic pyro-lightning bolts (Wave 1: mushroom cloud dirty thunderstorm; Wave 2: phoenix breakthrough)
    let arcCount = 0;
    const pushArc = (ax, ay, az, hw0, bx, by, bz, hw1, tStart, dur, s0, s1, jitter, tone) => {
      if (arcCount >= MAX_ARC_SEGS) return;
      const i = arcCount++;
      boltI.iA.setXYZW(i, ax, ay, az, hw0);
      boltI.iB.setXYZW(i, bx, by, bz, hw1);
      boltI.iTime.setXYZW(i, tStart, dur, s0, s1);
      boltI.iStyle.setXYZW(i, 1.0, jitter, rng() * 10, tone);
    };
    const addSubBolt = (p0, p1, tStart, dur, hw, jitter, tone, sBase) => {
      let list = [{ a: p0, b: p1, s0: sBase, s1: Math.min(1, sBase + 0.35), hw0: hw, hw1: hw * 0.45 }];
      for (let d = 0; d < 2; d++) {
        const next = [], amp = jitter * (d === 0 ? 1 : 0.55);
        for (const it of list) {
          const mx = (it.a[0] + it.b[0]) * 0.5 + (rng() - 0.5) * 2 * amp;
          const my = (it.a[1] + it.b[1]) * 0.5 + (rng() - 0.5) * 1.4 * amp;
          const mz = (it.a[2] + it.b[2]) * 0.5 + (rng() - 0.5) * 2 * amp;
          const mid = [mx, my, mz], sm = (it.s0 + it.s1) * 0.5, hwm = (it.hw0 + it.hw1) * 0.5;
          next.push({ a: it.a, b: mid, s0: it.s0, s1: sm, hw0: it.hw0, hw1: hwm });
          next.push({ a: mid, b: it.b, s0: sm, s1: it.s1, hw0: hwm, hw1: it.hw1 });
        }
        list = next;
      }
      for (const sItem of list) {
        pushArc(sItem.a[0], sItem.a[1], sItem.a[2], sItem.hw0, sItem.b[0], sItem.b[1], sItem.b[2], sItem.hw1, tStart, dur, sItem.s0, sItem.s1, jitter * 0.12, tone);
      }
    };
    const addBolt = (p0, p1, tStart, dur, hw, jitter, tone, branchChance = 0.38) => {
      let list = [{ a: p0, b: p1, s0: 0, s1: 1, hw0: hw, hw1: hw * 0.65 }];
      for (let d = 0; d < 3; d++) {
        const next = [], amp = jitter * Math.pow(0.55, d);
        for (const it of list) {
          const mx = (it.a[0] + it.b[0]) * 0.5 + (rng() - 0.5) * 2 * amp;
          const my = (it.a[1] + it.b[1]) * 0.5 + (rng() - 0.5) * 1.4 * amp;
          const mz = (it.a[2] + it.b[2]) * 0.5 + (rng() - 0.5) * 2 * amp;
          const mid = [mx, my, mz], sm = (it.s0 + it.s1) * 0.5, hwm = (it.hw0 + it.hw1) * 0.5;
          next.push({ a: it.a, b: mid, s0: it.s0, s1: sm, hw0: it.hw0, hw1: hwm });
          next.push({ a: mid, b: it.b, s0: sm, s1: it.s1, hw0: hwm, hw1: it.hw1 });
          if (d === 1 && rng() < branchChance) {
            const dx = it.b[0] - it.a[0], dy = it.b[1] - it.a[1], dz = it.b[2] - it.a[2];
            const bEnd = [mx + dx * 0.65 + (rng() - 0.5) * amp * 2.5, my + dy * 0.65 + (rng() - 0.25) * amp * 2.0, mz + dz * 0.65 + (rng() - 0.5) * amp * 2.5];
            addSubBolt(mid, bEnd, tStart + dur * 0.08, dur * 0.86, hwm * 0.62, amp * 0.7, tone, sm);
          }
        }
        list = next;
      }
      for (const sItem of list) {
        pushArc(sItem.a[0], sItem.a[1], sItem.a[2], sItem.hw0, sItem.b[0], sItem.b[1], sItem.b[2], sItem.hw1, tStart, dur, sItem.s0, sItem.s1, jitter * 0.14, tone);
      }
    };

    const camA = Math.atan2(C.z - T.z, C.x - T.x);
    const wave1Times = [6.22, 6.45, 6.68, 6.92, 7.12, 7.28, 7.42, 7.62, 7.82, 8.04, 8.26];
    for (let i = 0; i < wave1Times.length; i++) {
      const ts = wave1Times[i], u = clamp01((ts - TL.impact) / TL.cloud);
      const { Rc, H } = nukeCapAt(u), kind = i % 3;
      const a0 = camA + (rng() - 0.5) * 2.50;
      const dur = 0.52 + rng() * 0.16;
      if (kind === 0) {
        const a1 = a0 + (rng() - 0.5) * 0.72;
        addBolt(
          [T.x + Math.cos(a0) * Rc * 0.36, T.y + 2.0 + rng() * 1.6, T.z + Math.sin(a0) * Rc * 0.36],
          [T.x + Math.cos(a1) * Rc * 1.08, T.y + H - 0.5 + rng() * 1.3, T.z + Math.sin(a1) * Rc * 1.08],
          ts, dur, 0.17, 1.45, rng(),
        );
      } else if (kind === 1) {
        const a1 = a0 + (rng() < 0.5 ? 1 : -1) * (0.65 + rng() * 0.70);
        addBolt(
          [T.x + Math.cos(a0) * Rc * 1.08, T.y + H - 0.4 + rng() * 2.2, T.z + Math.sin(a0) * Rc * 1.08],
          [T.x + Math.cos(a1) * Rc * 1.15, T.y + H + 0.6 + rng() * 1.8, T.z + Math.sin(a1) * Rc * 1.15],
          ts, dur, 0.19, 1.55, rng(),
        );
      } else {
        const a1 = a0 + (rng() - 0.5) * 0.75;
        addBolt(
          [T.x + Math.cos(a0) * Rc * 0.68, T.y + H + 1.6, T.z + Math.sin(a0) * Rc * 0.68],
          [T.x + Math.cos(a1) * Rc * 1.18, T.y + H + 6.5 + rng() * 3.0, T.z + Math.sin(a1) * Rc * 1.18],
          ts, dur, 0.18, 1.65, rng(),
        );
      }
    }
    const wave2Times = [8.48, 8.76, 9.05, 9.35, 9.68, 10.02, 10.34];
    const pCy = Math.cos(run.phoenixYaw), pSy = Math.sin(run.phoenixYaw);
    for (let i = 0; i < wave2Times.length; i++) {
      const ts = wave2Times[i], side = i % 2 === 0 ? 1 : -1;
      const lx0 = side * (1.2 + rng() * 2.2), ly0 = 11.5 + rng() * 4.5, lz0 = (rng() - 0.5) * 2.0;
      const lx1 = side * (5.2 + rng() * 5.0), ly1 = 15.5 + rng() * 8.5, lz1 = (rng() - 0.5) * 4.2;
      addBolt(
        [T.x + lx0 * pCy - lz0 * pSy, T.y + ly0, T.z + lx0 * pSy + lz0 * pCy],
        [T.x + lx1 * pCy - lz1 * pSy, T.y + ly1, T.z + lx1 * pSy + lz1 * pCy],
        ts, 0.48 + rng() * 0.18, 0.12, 1.55, rng(),
      );
    }
    boltI.iA.needsUpdate = boltI.iB.needsUpdate = boltI.iTime.needsUpdate = boltI.iStyle.needsUpdate = true;
    boltI.geo.instanceCount = arcCount;

    // 72 swirling glowing phoenix fire feathers around the wingspan
    for (let i = 0; i < FEATHERS; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const lx = side * (1.6 + rng() * 7.2), ly = 11.8 + rng() * 12.2, lz = (rng() - 0.5) * 4.0;
      featherI.iOrigin.setXYZW(i, T.x + lx * pCy - lz * pSy, T.y + ly, T.z + lx * pSy + lz * pCy, 0.44 + rng() * 0.38);
      featherI.iMotion.setXYZW(i, TL.phoenix + 0.28 + rng() * 1.95, 1.65 + rng() * 0.90, 1.8 + rng() * 2.8, (rng() < 0.5 ? -1 : 1) * (0.35 + rng() * 0.65));
      featherI.iSeed.setXYZW(i, rng(), rng(), rng(), rng() * TAU);
    }
    featherI.iOrigin.needsUpdate = featherI.iMotion.needsUpdate = featherI.iSeed.needsUpdate = true;

    uT.value = 0;
    beat('cast', { target: [T.x, T.y, T.z], radius });
  }

  const once = (name, at, data) => {
    if (run.t >= at && !run.fired.has(name)) { run.fired.add(name); beat(name, typeof data === 'function' ? data() : data); }
  };
  const arr = (v) => [v.x, v.y, v.z];

  function update(dt, camera) {
    if (!run) return;
    run.t += dt;
    const t = run.t, rad = run.radius;
    uT.value = t;
    const post = t - TL.impact;                    // since it landed (under 0: not yet)

    once('lances', TL.lances, () => ({ target: arr(T), radius: rad }));
    if (t >= TL.launch && t < TL.pillar + 0.2 && t >= TL.launch + run.bursts * 0.11) {
      run.bursts++;
      const a = rng() * TAU;
      beat('lanceBurst', { pos: [T.x + Math.cos(a) * rad * 0.9, T.y, T.z + Math.sin(a) * rad * 0.9] });
    }
    once('pillar', TL.pillar, () => ({ pos: arr(T) }));
    once('skyStar', TL.star, () => ({ pos: arr(S) }));
    once('skyRing', TL.ring, () => ({ pos: arr(S) }));
    once('sunRise', TL.sun, () => ({ pos: arr(S) }));
    once('condense', TL.condense, () => ({ pos: arr(S) }));
    once('fall', TL.fall, () => ({ from: arr(S), to: arr(T) }));
    once('impact', TL.impact, () => ({ pos: arr(T), radius: rad }));
    once('phoenix', TL.phoenix, () => ({ pos: arr(T), yaw: run.phoenixYaw }));

    // the eclipse and the sun's light
    let k = 0.55 * ease(seg(t, 0.8, 2.3)) + 0.45 * ease(seg(t, 2.6, 3.4));
    if (post > 0) k = (0.14 + 0.66 * ease(seg(post, 0.22, 1.6))) * (1 - ease(seg(t, TL.lift, TL.lift + 1.7)));       // (lit by the flash as it lands, then dark again under the cloud and the phoenix)
    eclipse = k;
    veilU.uK.value = k;
    veilU.uAspect.value = camera ? camera.aspect : 1;
    veil.visible = k > 0.002;
    const sunIn = ease(seg(t, TL.sun, TL.sunFull)), cond = seg(t, TL.condense, TL.fall), falling = seg(t, TL.fall, TL.impact);
    const sunGlow = post > 0 ? 0 : sunIn * (1 + 0.6 * cond);
    warmth = post > 0 ? 1.6 * Math.exp(-post * 1.1) : 0.25 * seg(t, 0.3, 1.2) * (1 - sunIn) + sunGlow;
    debrisU.uWarmGlow.value = warmth;
    debris.visible = t >= TL.lances - 0.02 && t < TL.impact + 1.25;
    poolU.uGain.value = post > 0 ? 1.2 * Math.exp(-post * 2.0) + 0.55 * Math.exp(-post * 0.55) : 0.18 * seg(t, 0.2, 1.0) + 0.34 * sunGlow;
    // the glow on the sky: the star as it lights, the sun while it hangs, the burst after
    veilU.uGlow.value = post > 0 ? 1.15 * Math.exp(-post * 0.85) : Math.max(sunGlow * 0.9, 0.7 * Math.sin(seg(t, TL.star, TL.sun + 0.5) * Math.PI));
    pool.visible = poolU.uGain.value > 0.004;

    // the circle and its flames
    sigilU.uReveal.value = 1.2 * easeOut(seg(t, 0, 0.95));
    sigilU.uEnergy.value = post > 0 ? 0.45 + 2.6 * Math.exp(-post * 2.2)
      : 1.0 + 0.9 * ease(seg(t, TL.lances, TL.launch)) * (1 - ease(seg(t, TL.pillar + 0.4, TL.ring + 0.4))) * 1.0 - 0.38 * ease(seg(t, TL.ring, TL.sun)) + 0.75 * cond;
    sigilU.uBurn.value = seg(post, 0.05, 1.9);
    sigil.visible = sigilU.uBurn.value < 0.999;
    rimU.uIgnite.value = seg(t, TL.rim, 1.05);
    rimU.uFlare.value = 0.40 + 0.42 * ease(seg(t, TL.lances, TL.launch)) * (1 - 0.7 * ease(seg(t, TL.pillar + 0.3, TL.ring + 0.5))) + 0.5 * cond;
    rimU.uGain.value = post > 0 ? 1 - seg(post, 0, 0.28) : 1;
    rim.visible = t > TL.rim && rimU.uGain.value > 0.001;

    // the lances, the pillar, the star
    lances.visible = t >= TL.lances && t < TL.ring + 0.5;
    flare.visible = false;
    beam.visible = false;
    if (t >= TL.pillar && t < TL.ring + 0.45) {
      beam.visible = true;
      beamU.uA.value.copy(T);
      beamU.uB.value.set(S.x, S.y + 6, S.z);
      beamU.uLen.value = SUN_UP + 6;
      beamU.uHead.value = 1.06 * easeOut(seg(t, TL.pillar, TL.pillar + 0.36));
      beamU.uTail.value = 1.02 * ease(seg(t, TL.ring - 0.1, TL.ring + 0.45));
      beamU.uW.value = 1.2 + 0.6 * Math.sin(t * 40) * 0.2 + 1.6 * seg(t, TL.pillar, TL.star);
      beamU.uGain.value = 1.0;
    }
    if (t >= TL.star && t < TL.star + 0.5) {
      const u = seg(t, TL.star, TL.star + 0.5);
      flare.visible = true;
      flareU.uPos.value.copy(S);
      flareU.uSize.value.set(48 * (0.35 + 0.65 * easeOut(u)), 19 * (0.35 + 0.65 * easeOut(u)));
      flareU.uGain.value = Math.sin(Math.min(1, u * 1.15) * Math.PI) * 0.95;
    }

    // the sky: the ring runs out, the clouds come behind it and pull inward during condense
    const ringU = seg(t, TL.ring, TL.ring + 1.55), ringR = SKY_REACH * (1 - (1 - ringU) * (1 - ringU) * (1 - ringU) * (1 - ringU));
    skyRing.visible = t >= TL.ring && t < TL.ring + 2.3;
    skyU.uR.value = ringR;
    skyU.uW.value = 5 + ringR * 0.30;
    skyU.uGain.value = 1.25 * (1 - ease(seg(t, TL.ring + 1.2, TL.ring + 2.3)));
    const cloudsOn = t >= TL.ring + 0.05 && post < 3.3;
    clouds.visible = cloudsOn;
    cloudU.uFront.value = ringR + 1;
    cloudU.uCond.value = t >= TL.condense && t < TL.impact + 0.35 ? (t < TL.fall ? ease(cond) : (post < 0 ? 1.0 : 1.0 - ease(seg(post, 0, 0.35)))) : 0;
    cloudU.uSunGlow.value = Math.max(sunGlow, post > 0 ? 1.2 * Math.exp(-post * 1.2) : 0);
    cloudU.uDissolve.value = post > 0 ? ease(seg(post, 0.35, 3.2)) : 0;
    cloudU.uBlast.value = post > 0 ? 1 - Math.exp(-post * 0.9) : 0;
    cloudU.uFlash.value = post > 0 ? Math.exp(-post * 5) : 0.22 * Math.max(0, Math.sin(seg(t, TL.ring, TL.ring + 0.9) * Math.PI));

    // the sun: down through the hole, hanging, drawing together, falling
    const sunOn = t >= TL.sun && post < 0;
    sun.visible = corona.visible = swirl.visible = proms.visible = sunOn;
    cone.visible = sunOn && falling <= 0;
    godRays.visible = t >= TL.sun && t < TL.fall + 0.18;
    godRayU.uGain.value = sunIn * (1 - 0.65 * ease(cond)) * (1 - falling) * 0.18;
    suction.visible = t >= TL.condense - 0.06 && t < TL.fall + 0.12;
    if (sunOn) {
      const fe = falling * falling;
      sunNow.copy(S).addScaledVector(Y, 15 * (1 - easeOut(seg(t, TL.sun, TL.sunFull))));
      sunNow.lerp(v0.copy(T).addScaledVector(Y, 1.2), fe);
      const sc = SUN_R * (0.30 + 0.70 * sunIn) * (1 - 0.46 * ease(cond)) * (1 - 0.35 * fe) * (1 + 0.03 * Math.sin(t * 9));
      sun.position.copy(sunNow);
      v0.copy(T).sub(S).normalize();
      sun.quaternion.setFromUnitVectors(Y, v0);
      sun.scale.set(sc, sc * (1 + 2.2 * fe), sc);
      sunU.uHeat.value = 0.04 * sunIn + 0.52 * cond * cond + 0.4 * falling;
      cloudU.uSun.value.copy(sunNow);
      veilU.uGlowPos.value.copy(sunNow);
      suctionU.uSunPos.value.copy(sunNow);
      promU.uSunPos.value.copy(sunNow);
      promU.uSunSc.value = sc;
      promU.uCond.value = ease(cond);
      promU.uGain.value = sunIn * (1 - falling) * (0.56 + 0.30 * cond);
      corona.position.copy(sunNow);
      coronaU.uSize.value = sc * 5.2;
      coronaU.uR0.value = 0.385;
      coronaU.uGain.value = (0.8 + 0.5 * cond) * sunIn;
      swirl.position.copy(sunNow);
      v1.copy(C).addScaledVector(Y, 1.4).sub(sunNow).normalize();
      swirl.quaternion.setFromUnitVectors(v0.set(0, 0, 1), v1);
      const sw = sc * (5.6 - 2.4 * ease(cond));
      swirl.scale.set(sw, sw, sw);
      swirlU.uGain.value = sunIn * (0.55 + 0.5 * cond) * (1 - falling);
      swirlU.uIn.value = Math.min(0.55, (sc * 1.06) / (sw * 0.5));       // (it begins at the ball's edge)
      swirlU.uSpin.value = t * 1.1 + cond * cond * 9;
      if (cone.visible) {
        coneU.uApex.value.copy(sunNow);
        coneU.uBase.value.set(T.x, T.y - 0.2, T.z);
        v0.copy(T).sub(sunNow).normalize();
        v1.crossVectors(v0, R).normalize();
        coneU.uB1.value.copy(v1);
        coneU.uB2.value.crossVectors(v0, v1).normalize();
        coneU.uR0.value = sc * 0.92;
        coneU.uR1.value = rad * (1.25 - 0.85 * ease(cond));
        coneU.uGain.value = sunIn * (0.26 + 0.5 * cond);
      }
      if (falling > 0) {
        beam.visible = true;
        beamU.uA.value.copy(S);
        beamU.uB.value.copy(T);
        beamU.uLen.value = S.distanceTo(T);
        beamU.uHead.value = fe;
        beamU.uTail.value = 0;
        beamU.uW.value = 2.6;
        beamU.uGain.value = 1.2;
      }
      if (t >= TL.fall - 0.10 && t < TL.fall + 0.24) {
        const u = seg(t, TL.fall - 0.10, TL.fall + 0.24);
        flare.visible = true;
        flareU.uPos.value.copy(S);
        flareU.uSize.value.set(84 * (0.4 + 0.6 * u), 32 * (0.4 + 0.6 * u));
        flareU.uGain.value = Math.sin(u * Math.PI) * 1.35;
      }
    } else {
      // (after it lands: the ball of fire, then the mushroom cloud's cap as it climbs)
      cloudU.uSun.value.copy(post > 0 ? v0.copy(T).addScaledVector(Y, 2.5 + 9.5 * (1 - Math.pow(1 - seg(post, 0.3, 2.95), 2.4))) : S);
      veilU.uGlowPos.value.copy(cloudU.uSun.value);
    }

    // the meteors
    meteors.visible = t >= TL.rain && t < TL.rain + METEORS * TL.rainStep + TL.rainFlight * 1.3;
    for (const m of run.meteors) {
      const u = (t - m.t0) / TL.rainFlight;
      if (u < 0 || m.landed) continue;
      const uu = Math.min(1, u), e = uu * (0.55 + 0.45 * uu);
      const hx = m.from[0] + (m.to[0] - m.from[0]) * e, hy = m.from[1] + (m.to[1] - m.from[1]) * e, hz = m.from[2] + (m.to[2] - m.from[2]) * e;
      if (ribbons) {
        if (!m.rib) {
          m.rib = ribbons.begin({ palette: 'fire', width: m.hero ? 0.44 : 0.28, life: 0.40 });
          // (no smoke ribbon behind the big ones: a meteor crosses the sky in half a second, and a trail of smoke that
          // stays 0.8 s was a brown pole standing from the clouds to the ground)
        }
        ribbons.push(m.rib, [hx, hy, hz]);
        if (m.smoke) ribbons.push(m.smoke, [hx, hy, hz]);
      }
      if (u >= 1) {
        m.landed = true;
        if (ribbons) { ribbons.end(m.rib); if (m.smoke) ribbons.end(m.smoke); }
        beat('meteorHit', { pos: m.to, hero: m.hero, index: m.index });
      }
    }

    // where it lands + mushroom cloud polish + lightning + phoenix ribbons & feathers
    if (post > 0) {
      petals.visible = post < 0.62;
      petalU.uAge.value = post;
      embers.visible = post < 5.0;
      emberU.uAge.value = post;
      sweepU.uSweep.value = seg(post, 0.08, 1.25);
      sweep.visible = post >= 0.06 && post < 1.30;
      wilsonU.uPost.value = post;
      wilson.visible = post >= 0.18 && post < 3.25;
      ejectaU.uPost.value = post;
      ejecta.visible = post >= 0.05 && post < 2.25;
      if (post < 0.42) {
        beam.visible = true;
        beamU.uA.value.copy(S);
        beamU.uB.value.copy(T);
        beamU.uLen.value = S.distanceTo(T);
        beamU.uHead.value = 1.05;
        beamU.uTail.value = 1.02 * ease(seg(post, 0.02, 0.42));
        beamU.uW.value = 2.2 + 2 * post;
        beamU.uGain.value = 0.8 * (1 - seg(post, 0.06, 0.42));
      }
    } else {
      petals.visible = embers.visible = sweep.visible = wilson.visible = ejecta.visible = false;
    }

    bolts.visible = boltI.geo.instanceCount > 0 && t >= TL.impact + 0.14 && t < TL.lift + 0.45;
    feathers.visible = t >= TL.phoenix + 0.25 && t < TL.end - 0.15;

    // 4 billowing 3D S-curving phoenix wingtip & tail flame streamers (matching VAT scale 1.15, lift 9.0, duration 3.6 s)
    if (t >= TL.phoenix + 0.34 && t < TL.phoenix + 3.45) {
      const phU = clamp01((t - TL.phoenix) / 3.6);
      const unfurl = easeOut(seg(phU, 0.14, 0.42));
      const wingAlive = 1 - ease(seg(phU, 0.66, 0.82));
      const tailAlive = 1 - ease(seg(phU, 0.64, 0.82));
      if (unfurl > 0.005 && (wingAlive > 0.005 || tailAlive > 0.005)) {
        phoenixStreams.visible = true;
        phoenixStreamU.uPhU.value = phU;
        phoenixStreamU.uGain.value = unfurl * (1 - ease(seg(phU, 0.86, 1.0)));
        const cy = Math.cos(run.phoenixYaw), sy = Math.sin(run.phoenixYaw);
        const specs = [
          ['wing', 1, 0.82, 0.44, -0.36, 7.4 * unfurl * (0.35 + 0.65 * wingAlive), 1.25, 0.85, 0.13, 0.11, wingAlive],
          ['wing', -1, -0.82, 0.44, -0.36, 7.4 * unfurl * (0.35 + 0.65 * wingAlive), 1.25, 0.85, 0.41, 0.53, wingAlive],
          ['tail', 1, 0.56, -0.52, -0.64, 5.4 * unfurl * (0.35 + 0.65 * tailAlive), 0.95, -0.25, 0.67, 0.29, tailAlive],
          ['tail', -1, -0.56, -0.52, -0.64, 5.4 * unfurl * (0.35 + 0.65 * tailAlive), 0.95, -0.25, 0.89, 0.79, tailAlive],
        ];
        for (let i = 0; i < PHOENIX_STREAMS; i++) {
          const [kind, side, dx, dy, dz, len, w, liftBias, sd, ph, active] = specs[i];
          phoenixLocalPoint(phU, kind, side, phPt);
          phoenixStreamI.iAnchor.setXYZW(
            i,
            T.x + (phPt[0] * cy - phPt[2] * sy) * 1.15,
            T.y + 9.0 + phPt[1] * 1.15,
            T.z + (phPt[0] * sy + phPt[2] * cy) * 1.15,
            len,
          );
          phoenixStreamI.iFlow.setXYZW(i, dx * cy - dz * sy, dy, dx * sy + dz * cy, w);
          phoenixStreamI.iStyle.setXYZW(i, sd, liftBias, ph, active);
        }
        phoenixStreamI.iAnchor.needsUpdate = phoenixStreamI.iFlow.needsUpdate = phoenixStreamI.iStyle.needsUpdate = true;
      } else {
        phoenixStreams.visible = false;
      }
    } else {
      phoenixStreams.visible = false;
    }

    if (t >= TL.end) { const done = run; clear(); if (done) beat('end', {}); }
  }

  // ---- its camera: dynamic 3/4 orbit, left flank sky sweep, dolly-zoom condense tension, whip down to explosion,
  // monumental pullback and low-angle phoenix majesty with gentle anime Dutch tilt (`roll`).
  const shots = (tall) => [
    //  t      back                   right                   up    look      fov  roll
    [0.00, -2.9,                   tall ? 1.35 : 2.30,     0.95, 'circle', -3,  0.045],
    [0.95, -2.9,                   tall ? 1.25 : 2.20,     0.90, 'circle', -3,  0.040],
    [1.50, -3.0,                   tall ? 1.05 : 1.95,     0.72, 'rise',   -2, -0.040],
    [2.35, -2.6,                   tall ? -0.78 : -1.55,   0.72, 'up',      5,  0.055],
    [3.15, -2.5,                   tall ? -0.60 : -1.15,   0.62, 'sky',     8,  0.038],
    [5.18, -2.4,                   tall ? -0.45 : -0.95,   0.62, 'sun',     8,  0.025],
    [5.72, -3.5,                   tall ? -0.25 : -0.50,   1.35, 'sun',    -6, -0.045],
    [5.98, tall ? -9.2 : -6.0,     tall ? 1.30 : 2.20,     1.95, 'land',    4,  0.000],
    [6.45, tall ? -11.0 : -6.9,    tall ? 1.10 : 1.75,     1.90, 'burst',   5,  0.015],
    [7.60, tall ? -23.0 : -10.6,   tall ? 0.90 : 1.50,     1.40, 'cloud',   9, -0.025],
    [8.40, tall ? -24.5 : -11.5,   tall ? 0.40 : 0.80,     1.35, 'cap',    10, -0.015],
    [9.20, tall ? -26.5 : -14.0,   tall ? -0.85 : -2.10,   1.25, 'bird',   12,  0.022],
    [12.2, tall ? -27.0 : -14.2,   tall ? -0.75 : -1.80,   1.35, 'bird',   11,  0.000],
  ];
  const lookAt = (name, out) => {
    if (name === 'circle') return out.copy(T).addScaledVector(Y, 0.8);
    if (name === 'rise') return out.copy(T).addScaledVector(Y, 2.4);
    if (name === 'up') return out.copy(T).lerp(S, 0.52);
    if (name === 'sky') return out.copy(T).lerp(S, 0.70);
    if (name === 'sun') return out.copy(T).lerp(S, 0.78);
    if (name === 'land') return out.copy(T).addScaledVector(Y, 2.6);
    if (name === 'burst') return out.copy(T).addScaledVector(Y, 3.4);
    if (name === 'cloud') return out.copy(T).addScaledVector(Y, 7.8);
    if (name === 'cap') return out.copy(T).addScaledVector(Y, 11.0);
    return out.copy(T).addScaledVector(Y, 14.4);
  };
  const cA = new THREE.Vector3(), cB = new THREE.Vector3(), lA = new THREE.Vector3(), lB = new THREE.Vector3();
  function cine(playerPos, tall, out) {
    out.w = 0; out.fov = 0;
    if ('roll' in out) out.roll = 0;
    if (!run) return out;
    const t = run.t;
    const w = ease(seg(t, 0.15, 0.9)) * (1 - ease(seg(t, TL.end - 1.2, TL.end - 0.2)));
    if (w <= 0.001) return out;
    const ks = shots(tall);
    let i = 0;
    while (i < ks.length - 2 && t > ks[i + 1][0]) i++;
    const a = ks[i], b = ks[i + 1], u = ease(seg(t, a[0], b[0]));
    const place = (kf, o) => o.copy(playerPos).addScaledVector(F, kf[1]).addScaledVector(R, kf[2]).addScaledVector(Y, kf[3]);
    place(a, cA); place(b, cB);
    out.pos.copy(cA).lerp(cB, u);
    out.pos.y = Math.max(out.pos.y, heightAt(out.pos.x, out.pos.z) + 0.40);
    lookAt(a[4], lA); lookAt(b[4], lB);
    out.look.copy(lA).lerp(lB, u);
    out.fov = (a[5] + (b[5] - a[5]) * u) * w;
    if ('roll' in out) out.roll = (a[6] + (b[6] - a[6]) * u) * w;
    out.w = w;
    return out;
  }

  function clear() {
    if (run && ribbons) {
      for (const m of run.meteors) { if (m.rib && !m.landed) ribbons.end(m.rib); if (m.smoke && !m.landed) ribbons.end(m.smoke); }
    }
    run = null;
    eclipse = 0; warmth = 0;
    for (const m of made) m.visible = false;
  }

  function warm(renderer) {
    // every shader made now, before the first cast (a phone freezes a moment for each it has to make in play)
    const cam = new THREE.PerspectiveCamera();
    for (const m of made) { m.visible = true; }
    renderer.compile(object, cam);
    for (const m of made) m.visible = false;
  }

  return {
    object, cast, update, cine, clear, warm,
    isActive: () => !!run,
    get eclipse() { return eclipse; },
    get warmth() { return warmth; },
    get time() { return run ? run.t : -1; },
  };
}
