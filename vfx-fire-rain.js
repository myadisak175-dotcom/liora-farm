/* ==========================================================================
   vfx-fire-rain.js  —  🔥 ฝนไฟ: the fire's charged skill (vfx-gym.html), after her clip of 8 Dec 2026
   ("ท่าชาร์จของไฟ ช่วยทำแนวๆ นี้ได้ไหม ตอนนี้คลังเอฟเฟกต์เรามีเยอะมาก น่าจะทำออกมาสวย"; asked where it goes, she
   chose it in the place of 🔱 หอกไฟ, the button held and let go; ☀️ เสาแสง, swiped up, stays as it was)

   Her clip (an Unreal portfolio's archer): fire gathers round the caster in darts of flame, swirls of fire sweeping
   round her feet; let go, the darts are shot up into the sky, a star flashing where each volley leaves, a ring of fire
   round the shot; a moment on they come down slanting on what she aimed at, one after another, each sticking in the
   ground and burning there, the ground lit under it; the fire dies down to embers and smoke.

   Here, as her charged skills are (docs/vfx-style.md, "Charged or held"): the darts are painted flames, a spearpoint
   with a white-hot heart in an orange body, a crimson edge and a dark ember rim, its flame tail wavering and forking,
   ending in a point at both ends, never a line of light. Held, they spread behind her shoulders as a fan of fire
   feathers, each pointing out from the fan's middle (beside her and over her, never in front of her face nor between
   her and her camera), two more and then more at each level of her charge; let go, each flies out along its feather
   and turns up into the sky, a volley at a time. Seen from behind her (the game's camera) the rain would come straight
   down: it slants across as well, all one way in a cast, as the clip's does. Stuck, a bolt is a slim stake, slanting
   as it fell, with the kit's hand-drawn flames about its foot; it cools, then falls to embers from its top down.

   One job: draw the rain's own fire (the darts: held, flying up, coming down, stuck and burning, crumbling to embers;
   and the hot ground under each one stuck) and tell the page each beat, on which it lays the shared kit: sounds, light,
   camera, sparks, flames, smoke, the bending air. The swirls at her feet are the kit's own crescents (`waves`), the
   shot's trails its ribbons (`ribbons`): both handed in. Two draws while anything of it is alive, none when idle; its
   two shaders made by warm() at load.

     const rain = createVfxFireRain({ heightAt, getDummies, getHand, fog, waves, ribbons, seed, ...beats })
     vfxRoot.add(rain.object);  rain.warm(renderer, camera, scene)
     rain.lance({ yaw, feet, size })               the button held: the fire gathers (named as the gym's other held kits'
                                                   are, so the page's held flow drives all four alike); feet: her live
                                                   position (read every frame); its levels come at FIRE_RAIN_TIERS.grows
     rain.aimLance(yaw)                            she turns while she holds (the left stick)
     rain.release({ centre, yaw, at })             let go: the darts leave `at` s from now (her throw's moment); it
                                                   rains round `centre` ([x, y, z]); gives back the level it was cast at
     rain.dropLance(why)                           given up, or swiped up into ☀️ เสาแสง: the held darts burn away
     rain.lanceLevel                               0..3 while held, -1 when not
     rain.update(dt, camera)   rain.isActive()   rain.clear()   rain.setFog({ colour, density })

   Its beats (each optional; positions are [x, y, z]):
     onCast(pos, dir, { kind: 'charge', level })        she takes hold: the fire begins to gather
     onCast(pos, dir, { kind: 'throw', level, leaves }) she lets go: the darts leave `leaves` s from now
     onChargeStep(pos, level)                           her charge reaches a level (1..3): new darts burst into being
     onDart(pos, { index, level })                      one dart bursts into being
     onLaunch(pos, dir, { group, of, level })           a volley leaves (pos: her hand then; dir: up into the sky)
     onLand(pos, { index, of, level, last, dir })       a bolt comes down and sticks (dir: the way it fell)
     onBurn(pos, { index })                             a stuck bolt burns on: now and then, while it burns
     onCrumble(pos, { index })                          a stuck bolt falls to embers (first stuck, first gone)
     onRainEnd(centre, { level, radius, seams })        the last has landed (seams: where the fire is, for the smoke
                                                        kit's seams, as vfx-ground-fracture.js gives its cracks)
   ========================================================================== */
import * as THREE from 'three';
import { VFX_PALETTES, VFX_NOISE_GLSL, VFX_DISSOLVE_GLSL, VFX_EDGE_GLSL, VFX_PREMUL_BLEND } from './vfx-shader-chunks.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const DEG = Math.PI / 180;

// How much of it there is at each level of her charge (held 0, 0.30, 0.75, 1.25 s: the gym's held kits' levels)
export const FIRE_RAIN_TIERS = Object.freeze({
  grows: [0.30, 0.75, 1.25],
  level: [
    { darts: 2,  bolts: 7,  radius: 1.7, span: 0.50, groups: 1 },
    { darts: 4,  bolts: 11, radius: 2.3, span: 0.70, groups: 1 },
    { darts: 8,  bolts: 17, radius: 2.9, span: 0.95, groups: 2 },
    { darts: 12, bolts: 26, radius: 3.6, span: 1.25, groups: 3 },
  ],
});

// When things happen, s
const T = {
  ignite: 0.16,          // a dart bursting into being
  dartGap: 0.05,         // between the darts a level brings
  swirlEvery: 0.30,      // between the swirls of fire at her feet while she holds
  groupGap: 0.13,        // between one volley and the next
  inGroup: 0.03,         // between the darts of one volley
  riseFor: 0.52,         // a dart is seen flying up (out of sight long before)
  wait: 0.62,            // from the last volley to the first landing
  fall: 0.42,            // a bolt coming down (from out of sight)
  stick: 0.09,           // its streak sinking into the stuck bolt
  burn: [2.2, 2.9],      // a stuck bolt burning
  crumble: 0.62,         // falling to embers
  burnEvery: [0.36, 0.50],
  glow: 5.6,             // the hot ground under it: hot, cooling, scorched, gone
  drop: 0.26,            // held darts burning away when she gives it up
};
// How big, m (as she is: `size`)
const S = {
  held: { len: 1.0, width: 0.20 },
  rise: { len: 1.0, width: 0.21, stretch: 0.040 },       // length: len + speed * stretch
  fall: { len: 1.2, width: 0.34, stretch: 0.046 },
  stake: { len: 0.86, width: 0.20, sunk: 0.16 },
  glow: [0.46, 0.66],
};
const RISE = { up: 66 * DEG, v0: 11, acc: 120, turn: 0.20 };  // the darts' way up: out along the fan at first, turning
                                                               // within `turn` s to the sky ahead of her, steep
const FAN = { y: 1.22, back: 0.34, r: 0.88, step: 0.07, from: 14, by: 15, lean: 0.30 };   // the fan (m, degrees; lean:
                                                               // how much its feathers point forward as well as out)
const FALL = { lean: 0.36, side: 0.34, speed: 44 };           // coming down: slanting ahead, and across (as in her clip,
                                                               // a slant seen from behind her too), all one way in a rain
const MAX_BOLTS = 96, MAX_GLOWS = 64;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SOLAR = VFX_PALETTES.solar;
const v3 = (a) => `vec3(${a.map((x) => x.toFixed(3)).join(', ')})`;

// ---- the darts: a strip that faces the camera round its own line (head at its v = 0), its shape painted in
const BOLT_VS = /* glsl */`
attribute vec4 iHead;    // xyz: its point, w: its length (m)
attribute vec4 iAxis;    // xyz: the way its point faces, w: its width (m)
attribute vec4 iState;   // x: heat (1 white-gold, 0 an ember), y: how far it has crumbled (0..1), z: a die, w: alpha
attribute vec4 iMore;    // x: a flash (0..1), y: the ground's height (where it is stuck; -1e4: none), z: stuck (0 | 1), w: how fast its flame runs
varying vec2 vUv;        // x: across (-1..1), y: along (0 its point .. 1 its tail)
varying vec2 vMet;       // the same in metres
varying vec4 vState;
varying vec4 vMore;
varying float vHead;     // the part of it that is its point
varying float vWorldY;
varying float vDist;
void main() {
  if (iState.w <= 0.002 || iHead.w <= 0.002) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
  float L = iHead.w, W = iAxis.w;
  vec3 A = normalize(iAxis.xyz + vec3(0.0, 1e-6, 0.0));
  float along = position.y;
  float across = position.x * 2.0;
  vec3 P = iHead.xyz - A * (along * L);
  vec3 side = cross(A, cameraPosition - P);
  float sl = length(side);
  side = sl > 1e-5 ? side / sl : vec3(1.0, 0.0, 0.0);
  float halfW = W * 0.5 * 1.4;       // (room for its flame's flicker)
  P += side * (across * halfW);
  vUv = vec2(across, along);
  vMet = vec2(across * halfW, along * L);
  vState = iState;
  vMore = iMore;
  vHead = clamp(W * 1.25 / L, 0.05, 0.5);
  vWorldY = P.y;
  vec4 mv = viewMatrix * vec4(P, 1.0);
  vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const BOLT_FS = /* glsl */`
uniform float uTime;
uniform vec3 uFog;
uniform float uFogD;
varying vec2 vUv;
varying vec2 vMet;
varying vec4 vState;
varying vec4 vMore;
varying float vHead;
varying float vWorldY;
varying float vDist;
${VFX_NOISE_GLSL}
${VFX_DISSOLVE_GLSL}
${VFX_EDGE_GLSL}
void main() {
  float u = vUv.y, x = vUv.x;
  float seed = vState.z;
  float heat = clamp(vState.x, 0.0, 1.4);
  float flash = clamp(vMore.x, 0.0, 1.0);
  float stuck = vMore.z;
  float flow = vMore.w;

  // its width along it: a spearpoint (nothing at its tip, widest a little back, narrowing to a neck), then a flame
  // that swells a little and tapers to a point, its end split into tongues
  float hf = vHead;
  float hw = 0.62 * hf;
  float headW = u < hw ? sqrt(clamp(u / hw, 0.0, 1.0)) : mix(1.0, 0.46, smoothstep(hw, hf, u));
  float tailT = clamp((u - hf) / max(0.001, 1.0 - hf), 0.0, 1.0);
  float swell = 0.50 + 0.34 * smoothstep(0.0, 0.30, tailT);
  float tailW = swell * pow(max(0.0, 1.0 - tailT), 0.62);
  float w = (u < hf ? headW : tailW) / 1.4;
  // stuck in the ground it is a slim stake (as her clip's arrows): the same width all along, rounded off at its top
  float rodW = 0.40 * sqrt(max(0.0, 1.0 - smoothstep(0.80, 1.0, u))) / 1.4;
  w = mix(w, rodW, stuck);

  // the flame: its edges waver (more toward its tail), its tail splits into tongues; all of it runs toward the tail
  float n1 = vfxFbm3(vec2(vMet.y * 3.2 - uTime * flow, seed * 17.0 + x * 0.6));
  float n2 = vfxNoise2(vec2(vMet.y * 5.6 - uTime * flow * 1.5, x * 1.7 + seed * 9.0));
  float n3 = vfxNoise2(vec2(vMet.y * 8.5 - uTime * flow * 2.1, seed * 5.0 - x * 0.8));
  float wob = ((n1 - 0.5) * 0.85 + (n3 - 0.5) * 0.30) * smoothstep(hf, hf + 0.22, u);
  float tongues = 0.5 + 0.5 * sin(x * 6.0 + n1 * 6.0 + seed * 20.0 - vMet.y * 2.0 + uTime * flow * 0.8);
  float cut = smoothstep(0.42, 1.0, tailT) * (0.30 + 0.70 * tongues) * 0.62 * (1.0 - stuck);
  wob *= 1.0 - 0.85 * stuck;
  // its edge, antialiased across the strip (a width's own fwidth runs wild at the point, where the width goes to nothing:
  // a hairline across the strip's end)
  float q = abs(x);
  float halfShape = w * (1.0 + wob) * (1.0 - cut);
  float sd = q - halfShape + (n2 - 0.5) * 0.035 * smoothstep(hf, 1.0, u);
  // its tail forks into two tongues toward its end (a flame's, not a spike's)
  float fork = smoothstep(0.55, 1.0, tailT) * (0.55 + 0.45 * n3) * (1.0 - stuck);
  sd = max(sd, fork * halfShape * 0.55 - q);
  float aaX = max(fwidth(x), 1e-4) * 1.2;
  float shape = 1.0 - smoothstep(-aaX, aaX, sd);
  if (shape <= 0.004) discard;
  float edgeD = clamp(q / max(halfShape, 1e-3), 0.0, 1.5);

  // falling to embers: from its tail (the top of one stuck) down, a burning edge on what is left
  float crumble = clamp(vState.y, 0.0, 1.0);
  float nE = vfxNoise2(vec2(vMet.x * 9.0 + seed * 3.0, vMet.y * 7.0));
  float keep = vfxDirErode(shape, 1.0 - u, nE, crumble, 0.62, 0.8);
  float seam = vfxDirErodeSeam(shape, 1.0 - u, nE, crumble, 0.62, 0.8);
  if (keep <= 0.004) discard;

  // painted in bands, the palette's (a dark ember rim, crimson, orange, a white-hot heart), hottest near its point
  float hotAlong = mix(1.0 - smoothstep(hf * 0.3, hf + 0.28 * (1.0 - hf), u) * 0.9, 1.0 - smoothstep(0.0, 1.0, u) * 0.6, stuck);
  float hot = clamp(heat * hotAlong * (1.0 - 0.35 * stuck) + flash * 0.6, 0.0, 1.3);
  float d = edgeD;
  float streak = vfxNoise2(vec2(vMet.y * 3.1 - uTime * flow * 1.2, x * 3.3 + seed * 5.0));
  float coreW = (0.20 + 0.10 * (streak - 0.5)) * hot;
  float priW = 0.30 + 0.30 * clamp(hot, 0.0, 1.0);
  float secW = 0.78;
  float bandAA = clamp(fwidth(d) * 1.4, 0.03, 0.25);
  float inCore = 1.0 - smoothstep(coreW - bandAA, coreW + bandAA, d);
  float inPri = 1.0 - smoothstep(priW - bandAA, priW + bandAA, d);
  float inSec = 1.0 - smoothstep(secW - bandAA, secW + bandAA, d);
  vec3 deep = ${v3(SOLAR.deep)};
  vec3 sec = ${v3(SOLAR.secondary)};
  vec3 pri = ${v3(SOLAR.primary)};
  vec3 core = ${v3(SOLAR.core)};
  // cooled: orange gives way to crimson, crimson to the ember rim (what was white-hot stays a glowing seam)
  float cool = clamp(1.0 - heat, 0.0, 1.0);
  vec3 priC = mix(pri, sec * 0.95, cool * 0.85);
  vec3 secC = mix(sec, deep * 1.6, cool * 0.80);
  vec3 col = deep;
  col = mix(col, secC, inSec);
  col = mix(col, priC * (0.92 + 0.16 * streak), inPri);
  col = mix(col, core * (1.25 + 0.45 * hot), inCore);
  // (a stuck one's flash at its foot only: up its whole streak as it plunged in, it was a white pole)
  float flashHere = flash * (vMore.y > -1000.0 ? 1.0 - smoothstep(0.12, 0.45, u) : 1.0);
  col = mix(col, core * 1.7, flashHere * 0.75 * (1.0 - smoothstep(0.3, 1.0, d)));
  col += core * 1.4 * seam;
  float a = shape * keep * mix(0.80, 1.0, inSec) * vState.w;
  // stuck in the ground: it goes into the earth softly (no cut line where it meets the ground)
  if (vMore.y > -1000.0) a *= smoothstep(vMore.y - 0.02, vMore.y + 0.16, vWorldY);
  if (a <= 0.004) discard;
  vec3 pre = col * a;
  pre = vfxFogPremul(pre, a, uFog, uFogD, vDist);
  gl_FragColor = vec4(pre, a);
}`;

// ---- the ground under a stuck bolt: lit by it while it burns, then a scorch that fades (flat on the ground)
const GLOW_VS = /* glsl */`
attribute vec4 iPos;     // xyz: where (on the ground), w: its radius
attribute vec4 iNrm;     // xyz: the ground's normal there, w: a die
attribute vec4 iAge;     // x: s since it began, y: its life, z: stretched toward (angle, rad), w: alpha
varying vec2 vUv;
varying vec4 vAge;
varying float vSeed;
varying float vDist;
void main() {
  if (iAge.w <= 0.002 || iPos.w <= 0.01) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
  vec3 n = normalize(iNrm.xyz + vec3(0.0, 1e-5, 0.0));
  vec3 t = normalize(cross(abs(n.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), n));
  vec3 b = cross(n, t);
  float ca = cos(iAge.z), sa = sin(iAge.z);
  vec3 tt = t * ca + b * sa, bb = -t * sa + b * ca;
  vec2 q = position.xy * 2.0;
  vec3 P = iPos.xyz + n * 0.035 + (tt * q.x * 1.18 + bb * q.y) * iPos.w;
  vUv = q;
  vAge = iAge;
  vSeed = iNrm.w;
  vec4 mv = viewMatrix * vec4(P, 1.0);
  vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const GLOW_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD;
varying vec2 vUv;
varying vec4 vAge;
varying float vSeed;
varying float vDist;
${VFX_NOISE_GLSL}
${VFX_EDGE_GLSL}
void main() {
  float age = vAge.x, life = max(0.1, vAge.y);
  float r = length(vUv);
  if (r >= 1.0) discard;
  // (round its edge without an angle: atan's seam would show as a line)
  float n = vfxFbm3(vUv / max(r, 0.05) * 1.25 + vec2(vSeed * 11.0, vSeed * 7.0)) * 0.7 + vfxFbm3(vUv * 2.2 + vSeed * 5.0) * 0.3;
  // hot at first, cooling over its first 2.4 s; the scorch stays and fades over its last 2 s
  float heat = exp(-age * 1.05) * smoothstep(0.0, 0.05, age);
  float fade = 1.0 - smoothstep(life - 2.0, life, age);
  // the scorch: a ragged patch of charred earth, flat colour, a little darker at its heart
  float edge = 0.62 + 0.30 * (n - 0.5) * 2.0;
  float aa = max(fwidth(r) * 1.3, 0.02);
  float scorch = 1.0 - smoothstep(edge - aa, edge + aa, r);
  vec3 charC = ${v3(SOLAR.deep)} * 0.32;
  float charA = scorch * (0.24 + 0.10 * (1.0 - r)) * smoothstep(0.0, 0.35, age) * fade;
  // the fire's light on the ground while it burns: a hot heart and the glowing rim of the scorch (painted, not a haze)
  float heart = 1.0 - smoothstep(0.22 + 0.25 * heat - aa, 0.22 + 0.25 * heat + aa, r + (n - 0.5) * 0.22);
  float rim = scorch * smoothstep(edge - 0.16, edge - 0.02, r) * (0.55 + 0.45 * n);
  float embers = step(0.74, vfxNoise2(vUv * 7.5 + vSeed * 13.0)) * scorch * smoothstep(0.08, 0.5, heat + 0.12);
  vec3 hotC = mix(${v3(SOLAR.secondary)}, ${v3(SOLAR.primary)}, heat);
  vec3 glowCol = hotC * (heart * 0.95 + rim * 0.55) * heat + ${v3(SOLAR.primary)} * embers * 0.65 * (0.4 + heat);
  float lightA = clamp((heart * 0.5 + rim * 0.3) * heat, 0.0, 0.6);
  float soft = exp(-r * r * 3.2) * heat * 0.35;      // (the light a little beyond the scorch, kept faint)
  vec3 pre = charC * charA * (1.0 - heat * 0.6) + glowCol * fade + hotC * soft;
  float a = clamp(charA * (1.0 - heat * 0.5) + lightA * 0.5, 0.0, 0.85) * vAge.w;
  pre *= vAge.w;
  if (a <= 0.003 && max(pre.r, max(pre.g, pre.b)) <= 0.003) discard;
  pre = vfxFogPremul(pre, a, uFog, uFogD, vDist);
  gl_FragColor = vec4(pre, a);
}`;

function makeStrip() {
  const g = new THREE.InstancedBufferGeometry();
  // x -0.5..0.5 across, y 0 (its point) .. 1 (its tail): a few rows, so the long streaks stay even
  const rows = 6, pos = [], idx = [];
  for (let j = 0; j <= rows; j++) pos.push(-0.5, j / rows, 0, 0.5, j / rows, 0);
  for (let j = 0; j < rows; j++) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
function makeQuad() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], 3));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  return g;
}
function addInstanced(geo, name, size, count) {
  const a = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size);
  a.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute(name, a);
  return a;
}

export function createVfxFireRain({
  heightAt = () => 0,
  getDummies = () => [],
  getHand = null,          // (out: THREE.Vector3) -> her throwing hand, where a volley leaves
  fog = { colour: 0x09132c, density: 0.008 },
  waves = null,            // the shared anime waves kit (vfx-anime-waves.js): the swirls of fire at her feet
  ribbons = null,          // the shared ribbon kit (vfx-ribbon-trail.js): the shot's trails up into the sky
  seed = 20261208,
  onCast, onChargeStep, onDart, onLaunch, onLand, onBurn, onCrumble, onRainEnd,
} = {}) {
  const rng = mulberry32(seed);
  const rand = (a, b) => a + (b - a) * rng();
  const object = new THREE.Group();
  object.name = 'vfx-fire-rain';

  const fogCol = new THREE.Color(fog?.colour ?? 0x09132c);
  const uFog = { value: new THREE.Vector3(fogCol.r, fogCol.g, fogCol.b) };
  const uFogD = { value: fog?.density ?? 0.008 };
  const uTime = { value: 0 };

  // the darts
  const boltGeo = makeStrip();
  const aHead = addInstanced(boltGeo, 'iHead', 4, MAX_BOLTS);
  const aAxis = addInstanced(boltGeo, 'iAxis', 4, MAX_BOLTS);
  const aState = addInstanced(boltGeo, 'iState', 4, MAX_BOLTS);
  const aMore = addInstanced(boltGeo, 'iMore', 4, MAX_BOLTS);
  boltGeo.instanceCount = 0;
  const boltMesh = new THREE.Mesh(boltGeo, new THREE.ShaderMaterial({
    uniforms: { uTime, uFog, uFogD },
    vertexShader: BOLT_VS,
    fragmentShader: BOLT_FS,
    side: THREE.DoubleSide,
    ...VFX_PREMUL_BLEND,
  }));
  boltMesh.frustumCulled = false;
  boltMesh.renderOrder = 7;
  boltMesh.visible = false;

  // the hot ground under them
  const glowGeo = makeQuad();
  const gPos = addInstanced(glowGeo, 'iPos', 4, MAX_GLOWS);
  const gNrm = addInstanced(glowGeo, 'iNrm', 4, MAX_GLOWS);
  const gAge = addInstanced(glowGeo, 'iAge', 4, MAX_GLOWS);
  glowGeo.instanceCount = 0;
  const glowMesh = new THREE.Mesh(glowGeo, new THREE.ShaderMaterial({
    uniforms: { uFog, uFogD },
    vertexShader: GLOW_VS,
    fragmentShader: GLOW_FS,
    side: THREE.DoubleSide,
    ...VFX_PREMUL_BLEND,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }));
  glowMesh.frustumCulled = false;
  glowMesh.renderOrder = 3;
  glowMesh.visible = false;
  object.add(glowMesh, boltMesh);

  // ---- what is alive
  let time = 0;
  const bolts = [];        // { kind: 'held' | 'drop' | 'rise' | 'fall' | 'stake' | 'gone', ... }
  const glows = [];        // { x, y, z, n: [..], r, t0, life, ang, seed }
  const pending = [];      // what is to come: { beat: 'launch', at, group, of, level, dir } (a volley leaving) or
                           // { beat: 'fall', at, land, from, to, dir, speed, index, of, level, run, size } (a bolt)
  let held = null;         // { t, yaw, feet, size, level, swirlAt, darts: [] }: while the button is held
  const runs = new Set();  // each rain cast: { centre, level, radius, left, seams }
  const hand = new THREE.Vector3();
  const lastHit = new Map();

  const herFrame = (yaw) => {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    return { f: [fx, 0, fz], r: [fz, 0, -fx] };
  };
  // dart k held: a fan behind her shoulders, rows of two from beside her head out to her sides, each feather pointing
  // out from the fan's middle (and a little forward), its flame trailing in toward her back
  const fanAngle = (k) => (FAN.from + FAN.by * (k >> 1)) * DEG * (k % 2 === 0 ? -1 : 1);
  function slotOf(h, k, out) {
    const s = h.size, a = fanAngle(k), row = k >> 1;
    const rho = (FAN.r + FAN.step * row + 0.025 * Math.sin(time * 4.1 + k * 1.3)) * s;
    const lx = Math.sin(a) * rho, ly = FAN.y * s + Math.cos(a) * rho, lz = -FAN.back * s;
    const { f, r } = herFrame(h.yaw), p = h.feet;
    out[0] = p.x + r[0] * lx + f[0] * lz;
    out[1] = p.y + ly;
    out[2] = p.z + r[2] * lx + f[2] * lz;
    return out;
  }
  function heldDir(h, k, out) {
    const { f, r } = herFrame(h.yaw), a = fanAngle(k);
    const sway = 0.05 * Math.sin(time * 3.3 + k * 2.1);
    let x = r[0] * Math.sin(a + sway) + f[0] * FAN.lean, y = Math.cos(a + sway) + 0.12, z = r[2] * Math.sin(a + sway) + f[2] * FAN.lean;
    const l = Math.hypot(x, y, z) || 1;
    out[0] = x / l; out[1] = y / l; out[2] = z / l;
    return out;
  }
  const levelAt = (t) => { const g = FIRE_RAIN_TIERS.grows; return t >= g[2] ? 3 : t >= g[1] ? 2 : t >= g[0] ? 1 : 0; };
  // when dart k bursts into being: the first two at once, then as many again at each level as it comes
  function igniteTime(k) {
    const counts = FIRE_RAIN_TIERS.level.map((l) => l.darts), starts = [0, ...FIRE_RAIN_TIERS.grows];
    for (let lv = 0; lv < 4; lv++) {
      const from = lv ? counts[lv - 1] : 0;
      if (k < counts[lv]) return starts[lv] + (k - from) * T.dartGap;
    }
    return Infinity;
  }

  // ---- the button held: the fire gathers
  function lance({ yaw = 0, feet = null, size = 1 } = {}) {
    dropLance('restart');
    const f = feet || { x: 0, y: 0, z: 0 };
    held = { t: 0, yaw, feet: f, size, level: 0, swirlAt: 0, darts: [] };
    const p = [f.x, f.y + 1.2 * size, f.z];
    onCast?.(p, herFrame(yaw).f, { kind: 'charge', level: 0 });
  }
  function aimLance(yaw) { if (held) held.yaw = yaw; }

  function spawnSwirl() {
    if (!waves || !held) return;
    const h = held, lv = h.level, s = h.size, i = Math.round(h.t / T.swirlEvery);
    const a = rand(0, Math.PI * 2);
    waves.crescent([h.feet.x, h.feet.y + (0.22 + 0.14 * (i % 3)) * s, h.feet.z], [Math.sin(a), 0, Math.cos(a)], {
      palette: 'solar',
      radius: (0.82 + 0.10 * lv) * s,
      width: (0.34 + 0.05 * lv) * s,
      arc: 2.3 + 0.15 * lv,
      roll: (i % 2 ? 1 : -1) * rand(0.30, 0.48),
      spinRate: (i % 2 ? 1 : -1) * (3.0 + 0.45 * lv),
      distort: 0.30,
      glow: 0.9 + 0.1 * lv,
      alpha: 0.88,
      life: 0.50,
    });
  }

  function heldStep(dt) {
    const h = held;
    h.t += dt;
    const lv = levelAt(h.t);
    if (lv > h.level) { h.level = lv; onChargeStep?.([h.feet.x, h.feet.y + 1.4 * h.size, h.feet.z], lv); }
    // new darts as their time comes
    const want = FIRE_RAIN_TIERS.level[3].darts;
    while (h.darts.length < want && h.t >= igniteTime(h.darts.length)) {
      const k = h.darts.length;
      const b = { kind: 'held', k, born: time, seed: rng(), held: h };
      bolts.push(b);
      h.darts.push(b);
      const p = slotOf(h, k, [0, 0, 0]);
      onDart?.(p, { index: k, level: h.level });
    }
    if (h.t >= h.swirlAt) { spawnSwirl(); h.swirlAt += T.swirlEvery; }
  }

  // ---- let go: the darts are shot into the sky, and it rains round `centre`
  function release({ centre = null, yaw, at = 0.3 } = {}) {
    const h = held;
    if (!h) return -1;
    if (yaw !== undefined) h.yaw = yaw;
    const lv = h.level, tier = FIRE_RAIN_TIERS.level[lv], s = h.size;
    const { f, r } = herFrame(h.yaw);
    // the darts that are burning now (a tap's two have had no time to be: they come at once)
    const darts = h.darts.slice(0, tier.darts);
    while (darts.length < tier.darts) {
      const k = darts.length;
      const b = { kind: 'held', k, born: time - T.ignite * 0.5, seed: rng(), held: h };
      bolts.push(b);
      darts.push(b);
    }
    for (const b of h.darts) if (!darts.includes(b)) b.kind = 'gone';
    const G = tier.groups, per = Math.ceil(darts.length / G);
    const up = [f[0] * Math.cos(RISE.up), Math.sin(RISE.up), f[2] * Math.cos(RISE.up)];
    darts.forEach((b, i) => {
      const g = Math.floor(i / per);
      b.launchAt = time + at + g * T.groupGap + (i % per) * T.inGroup;
      b.group = g;
      // the sky it turns to: above what she aims at, each a little apart (the volley stays a bundle)
      const j = rand(-1, 1) * 0.05;
      b.up = [up[0] + r[0] * j, up[1] + rand(-1, 1) * 0.03, up[2] + r[2] * j];
      const l = Math.hypot(...b.up); b.up = b.up.map((x) => x / l);
      b.frozen = true;
    });
    for (let g = 0; g < G; g++) {
      const due = time + at + g * T.groupGap;
      pending.push({ beat: 'launch', at: due, group: g, of: G, level: lv, dir: up });
    }
    const lastLaunch = time + at + (G - 1) * T.groupGap + (per - 1) * T.inGroup;

    // where and when each comes down: spread over a disc (a sunflower's way, so none clump), longer along her aim,
    // in no order but evenly through the rain's span; none on her
    const c = centre || [h.feet.x + f[0] * 5, h.feet.y, h.feet.z + f[2] * 5];
    const n = tier.bolts, R = tier.radius * s, rot = rand(0, Math.PI * 2);
    const order = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const first = lastLaunch + T.wait;
    const across = rng() < 0.5 ? -FALL.side : FALL.side;
    const run = { centre: [c[0], heightAt(c[0], c[2]), c[2]], level: lv, radius: tier.radius * s, left: n, seams: [] };
    runs.add(run);
    for (let i = 0; i < n; i++) {
      const rr = R * Math.sqrt((i + 0.5) / n), th = i * 2.39996 + rot;
      let lx = Math.cos(th) * rr + rand(-0.16, 0.16), lz = Math.sin(th) * rr * 1.15 + rand(-0.16, 0.16);
      let x = c[0] + r[0] * lx + f[0] * lz, z = c[2] + r[2] * lx + f[2] * lz;
      const dx = x - h.feet.x, dz = z - h.feet.z, dd = Math.hypot(dx, dz);
      if (dd < 1.4) { x = h.feet.x + (dx / (dd || 1)) * 1.4; z = h.feet.z + (dz / (dd || 1)) * 1.4; }
      const y = heightAt(x, z);
      const k = order[i];
      const land = first + tier.span * ((k + rand(0.15, 0.85)) / n);
      const sj = across + rand(-1, 1) * 0.06;
      let dir = [f[0] * FALL.lean + r[0] * sj, -1, f[2] * FALL.lean + r[2] * sj];
      const dl = Math.hypot(...dir); dir = dir.map((v) => v / dl);
      const speed = FALL.speed * rand(0.92, 1.08);
      const reach = speed * T.fall;
      pending.push({
        beat: 'fall', at: land - T.fall, land, index: k, of: n, level: lv, speed, run,
        to: [x, y, z], from: [x - dir[0] * reach, y - dir[1] * reach, z - dir[2] * reach], dir, size: s,
      });
    }
    onCast?.([h.feet.x, h.feet.y + 1.5 * s, h.feet.z], up, { kind: 'throw', level: lv, leaves: at });
    held = null;
    return lv;
  }

  // ---- given up (or swiped up into ☀️ เสาแสง): the held darts burn away where they are
  function dropLance() {
    if (!held) return;
    for (const b of held.darts) {
      if (b.kind !== 'held') continue;
      b.kind = 'drop';
      b.dropAt = time;
      b.pos = slotOf(held, b.k, [0, 0, 0]);
      b.dir = heldDir(held, b.k, [0, 0, 0]);
      b.size = held.size;
    }
    held = null;
  }

  function addGlow(x, y, z, size, ang) {
    if (glows.length >= MAX_GLOWS) glows.shift();
    const e = 0.25;
    const hx = heightAt(x + e, z) - heightAt(x - e, z), hz = heightAt(x, z + e) - heightAt(x, z - e);
    const n = [-hx / (2 * e), 1, -hz / (2 * e)], nl = Math.hypot(...n);
    glows.push({ x, y, z, n: n.map((v) => v / nl), r: rand(S.glow[0], S.glow[1]) * size, t0: time, life: T.glow * rand(0.9, 1.1), ang, seed: rng() });
  }

  function hitDummies(p, level) {
    const ds = getDummies() || [];
    for (const d of ds) {
      if (!d || !d.pos || typeof d.hit !== 'function') continue;
      if (Math.hypot(d.pos.x - p[0], d.pos.z - p[2]) > 0.8 + (d.radius || 0.45)) continue;
      if (time - (lastHit.get(d) ?? -9) < 0.12) continue;
      lastHit.set(d, time);
      d.hit(p, 0.22 + 0.04 * level);
    }
  }

  function land(e) {
    const s = e.size;
    const b = {
      kind: 'stake', index: e.index, seed: rng(), size: s,
      tip: [e.to[0] + e.dir[0] * S.stake.sunk * s, e.to[1] + e.dir[1] * S.stake.sunk * s, e.to[2] + e.dir[2] * S.stake.sunk * s],
      dir: e.dir, base: e.to, stuckAt: time, streak: S.fall.len * s + e.speed * S.fall.stretch,
      burnEnd: time + rand(T.burn[0], T.burn[1]), nextBurn: time + rand(0.26, 0.4), crumbled: false,
    };
    bolts.push(b);
    addGlow(e.to[0], e.to[1], e.to[2], s, Math.atan2(e.dir[0], e.dir[2]));
    hitDummies(e.to, e.level);
    const run = e.run, last = --run.left === 0;
    run.seams.push({ ax: e.to[0] - e.dir[0] * 0.18, az: e.to[2] - e.dir[2] * 0.18, bx: e.to[0] + e.dir[0] * 0.18, bz: e.to[2] + e.dir[2] * 0.18,
      len: 0.36, heat: 0.9, nx: -e.dir[2], nz: e.dir[0] });
    onLand?.(e.to, { index: e.index, of: e.of, level: e.level, last, dir: e.dir });
    if (last) { runs.delete(run); onRainEnd?.(run.centre, { level: run.level, radius: run.radius, seams: run.seams }); }
  }

  // ---- each frame
  const tmpP = [0, 0, 0], tmpD = [0, 0, 0];
  function update(dt) {
    if (dt <= 0) return;
    time += dt;
    uTime.value = time;
    if (held) heldStep(dt);

    // beats and bolts whose time has come
    for (let i = pending.length - 1; i >= 0; i--) {
      const e = pending[i];
      if (time < e.at) continue;
      pending.splice(i, 1);
      if (e.beat === 'launch') {
        if (getHand) getHand(hand); else hand.set(0, 1.6, 0);
        onLaunch?.([hand.x, hand.y, hand.z], e.dir, { group: e.group, of: e.of, level: e.level });
      } else if (e.beat === 'fall') {
        bolts.push({ kind: 'fall', e, seed: rng() });
      }
    }

    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      if (b.kind === 'held' && b.frozen && time >= b.launchAt) {
        // a dart leaves: from where it was held, up into the sky
        const h = b.held;
        b.kind = 'rise';
        b.p = slotOf(h, b.k, [0, 0, 0]);
        b.d0 = heldDir(h, b.k, [0, 0, 0]);
        b.dir = b.d0.slice();
        b.t = 0;
        b.size = h.size;
        if (ribbons) {
          b.rib = ribbons.begin({ palette: 'solar', style: 'anime', width: 0.26 * h.size, life: 0.22, minStep: 0.2 });
          ribbons.push(b.rib, b.p);
        }
      }
      if (b.kind === 'rise') {
        // out along its feather first, turning to the sky, faster and faster
        b.t += dt;
        if (b.t >= T.riseFor) { if (b.rib) ribbons.end(b.rib); bolts.splice(i, 1); continue; }
        const k = clamp(b.t / RISE.turn, 0, 1), e = k * k * (3 - 2 * k);
        let dx = lerp(b.d0[0], b.up[0], e), dy = lerp(b.d0[1], b.up[1], e), dz = lerp(b.d0[2], b.up[2], e);
        const dl = Math.hypot(dx, dy, dz) || 1;
        b.dir[0] = dx / dl; b.dir[1] = dy / dl; b.dir[2] = dz / dl;
        b.v = RISE.v0 + RISE.acc * b.t;
        b.p[0] += b.dir[0] * b.v * dt; b.p[1] += b.dir[1] * b.v * dt; b.p[2] += b.dir[2] * b.v * dt;
        if (b.rib) ribbons.push(b.rib, b.p);
      } else if (b.kind === 'fall') {
        if (time >= b.e.land) { bolts.splice(i, 1); land(b.e); continue; }
      } else if (b.kind === 'stake') {
        if (!b.crumbled && time < b.burnEnd - 0.3 && time >= b.nextBurn) {
          b.nextBurn = time + rand(T.burnEvery[0], T.burnEvery[1]);
          onBurn?.(b.base, { index: b.index });
        }
        if (!b.crumbled && time >= b.burnEnd) { b.crumbled = true; onCrumble?.(b.base, { index: b.index }); }
        if (time >= b.burnEnd + T.crumble) { bolts.splice(i, 1); continue; }
      } else if (b.kind === 'drop') {
        if (time - b.dropAt >= T.drop) { bolts.splice(i, 1); continue; }
      } else if (b.kind === 'gone') {
        bolts.splice(i, 1);
        continue;
      }
    }
    for (let i = glows.length - 1; i >= 0; i--) if (time - glows[i].t0 >= glows[i].life) glows.splice(i, 1);
    write();
  }

  // ---- into the instances
  function putBolt(n, head, dir, len, width, heat, crumble, seedV, alpha, flash, groundY, stuck, flow) {
    const o = n * 4;
    aHead.array[o] = head[0]; aHead.array[o + 1] = head[1]; aHead.array[o + 2] = head[2]; aHead.array[o + 3] = len;
    aAxis.array[o] = dir[0]; aAxis.array[o + 1] = dir[1]; aAxis.array[o + 2] = dir[2]; aAxis.array[o + 3] = width;
    aState.array[o] = heat; aState.array[o + 1] = crumble; aState.array[o + 2] = seedV; aState.array[o + 3] = alpha;
    aMore.array[o] = flash; aMore.array[o + 1] = groundY; aMore.array[o + 2] = stuck; aMore.array[o + 3] = flow;
  }
  function write() {
    let n = 0;
    for (const b of bolts) {
      if (n >= MAX_BOLTS) break;
      if (b.kind === 'held' || b.kind === 'drop') {
        const s = b.kind === 'drop' ? b.size : b.held.size;
        const p = b.kind === 'drop' ? b.pos : slotOf(b.held, b.k, tmpP);
        const d = b.kind === 'drop' ? b.dir : heldDir(b.held, b.k, tmpD);
        const age = time - b.born;
        const grow = clamp(age / T.ignite, 0, 1);
        const k = grow < 1 ? 1 + 2.4 * Math.pow(grow - 1, 3) + 1.4 * Math.pow(grow - 1, 2) : 1;      // (out, past its size, back)
        const ready = b.frozen ? clamp((time - (b.launchAt - 0.2)) / 0.2, 0, 1) : 0;
        const len = S.held.len * s * k * (1 + 0.15 * ready), wid = S.held.width * s * Math.min(1, k * 1.2);
        const flick = 0.93 + 0.07 * Math.sin(time * 23 + b.seed * 40);
        const crumble = b.kind === 'drop' ? clamp((time - b.dropAt) / T.drop, 0, 1) : 0;
        const head = [p[0] + d[0] * len * 0.5, p[1] + d[1] * len * 0.5, p[2] + d[2] * len * 0.5];
        putBolt(n++, head, d, len, wid * flick, 0.80 + 0.25 * ready, crumble, b.seed, 1, Math.max(1 - age / 0.14, 0) * 0.9 + ready * 0.2, -1e4, 0, 3.6);
      } else if (b.kind === 'rise') {
        const t = b.t, v = b.v || RISE.v0, s = b.size;
        const len = S.rise.len * s + v * S.rise.stretch * clamp(t / 0.1, 0, 1);
        const half = S.held.len * s * 0.5;
        const head = [b.p[0] + b.dir[0] * half, b.p[1] + b.dir[1] * half, b.p[2] + b.dir[2] * half];
        const fade = 1 - clamp((t - (T.riseFor - 0.12)) / 0.12, 0, 1);
        putBolt(n++, head, b.dir, len, S.rise.width * s, 1.05, 0, b.seed, fade, Math.max(0, 1 - t / 0.08) * 0.8, -1e4, 0, 5.0);
      } else if (b.kind === 'fall') {
        const e = b.e, u = clamp((time - e.at) / T.fall, 0, 1), s = e.size;
        const head = [lerp(e.from[0], e.to[0], u), lerp(e.from[1], e.to[1], u), lerp(e.from[2], e.to[2], u)];
        const len = Math.min(S.fall.len * s + e.speed * S.fall.stretch, e.speed * T.fall * u + 0.01);
        const grow = clamp((time - e.at) / 0.06, 0, 1);
        putBolt(n++, head, e.dir, len, S.fall.width * s * grow, 1.15, 0, b.seed, 1, 0, -1e4, 0, 5.5);
      } else if (b.kind === 'stake') {
        const age = time - b.stuckAt, s = b.size;
        const sink = clamp(age / T.stick, 0, 1), sinkE = 1 - Math.pow(1 - sink, 3);
        const len = lerp(b.streak, S.stake.len * s, sinkE);      // (its streak plunging in: still a flame till it is in)
        const heat = 0.30 + 0.80 * Math.exp(-age * 1.1);
        const crumble = clamp((time - b.burnEnd) / T.crumble, 0, 1);
        const flash = Math.max(0, 1 - age / 0.12);
        const wid = S.stake.width * s * (1 + 0.35 * flash) * (0.92 + 0.08 * Math.sin(time * 17 + b.seed * 30));
        putBolt(n++, b.tip, b.dir, len, wid, heat, crumble, b.seed, 1, flash, b.base[1], sinkE, 3.4);
      }
    }
    boltGeo.instanceCount = n;
    boltMesh.visible = n > 0;
    if (n) { aHead.needsUpdate = aAxis.needsUpdate = aState.needsUpdate = aMore.needsUpdate = true; }

    let m = 0;
    for (const g of glows) {
      if (m >= MAX_GLOWS) break;
      const o = m * 4;
      gPos.array[o] = g.x; gPos.array[o + 1] = g.y; gPos.array[o + 2] = g.z; gPos.array[o + 3] = g.r;
      gNrm.array[o] = g.n[0]; gNrm.array[o + 1] = g.n[1]; gNrm.array[o + 2] = g.n[2]; gNrm.array[o + 3] = g.seed;
      gAge.array[o] = time - g.t0; gAge.array[o + 1] = g.life; gAge.array[o + 2] = g.ang; gAge.array[o + 3] = 1;
      m++;
    }
    glowGeo.instanceCount = m;
    glowMesh.visible = m > 0;
    if (m) { gPos.needsUpdate = gNrm.needsUpdate = gAge.needsUpdate = true; }
  }

  function clear() {
    for (const b of bolts) if (b.rib && ribbons) ribbons.end(b.rib);
    bolts.length = 0; glows.length = 0; pending.length = 0;
    held = null; runs.clear();
    write();
  }

  // its two shaders made now, with the page's target bound (as the gym warms every kit), for the scene it is drawn in
  // (made for itself alone, they were made again for the scene: two shaders more than it needs)
  function warm(renderer, camera = null, scene = null) {
    if (!renderer) return;
    const cam = camera || new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    putBolt(0, [0, -50, 0], [0, 1, 0], 0.5, 0.1, 1, 0, 0.5, 0.01, 0, -1e4, 0, 1);
    boltGeo.instanceCount = 1; boltMesh.visible = true;
    gPos.array.set([0, -50, 0, 0.5]); gNrm.array.set([0, 1, 0, 0.5]); gAge.array.set([0.5, 5, 0, 0.01]);
    glowGeo.instanceCount = 1; glowMesh.visible = true;
    aHead.needsUpdate = aAxis.needsUpdate = aState.needsUpdate = aMore.needsUpdate = true;
    gPos.needsUpdate = gNrm.needsUpdate = gAge.needsUpdate = true;
    renderer.compile(object, cam, scene || null);
    write();
  }

  return {
    object,
    lance,
    aimLance,
    release,
    dropLance,
    update,
    clear,
    warm,
    get lanceLevel() { return held ? held.level : -1; },
    get holding() { return !!held; },
    isActive: () => !!held || bolts.length > 0 || glows.length > 0 || pending.length > 0,
    setFog({ colour, density } = {}) {
      if (colour !== undefined) { const c = colour.isColor ? colour : new THREE.Color(colour); uFog.value.set(c.r, c.g, c.b); }
      if (density !== undefined) uFogD.value = density;
    },
  };
}
