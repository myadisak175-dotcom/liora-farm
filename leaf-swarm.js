/* ==========================================================================
   leaf-swarm.js  —  the leaf swarm boss: thousands of leaves that hold together round a seed of light and take one
   shape after another (leaf-swarm-forms.js: a giant, a serpent, a whirlwind). One job: the leaves themselves: where
   each is, how it flies from one shape to the next, and how it is drawn. One draw for all the leaves.

     createLeafSwarm({ count, seed, form, palette, heightAt, formOpts, fog, scales }) -> swarm
       formOpts                       what a shape needs of its own (the coil's perch: leaf-swarm-coil.js)
       scales                         the tones of a form's scales (SWARM_SCALES: 'spirit'); only a form that hands its
                                      leaves a kind (form.look) has any
       fog { colour, density }        a cave room's fog on its leaves, as the room's rock has it (cave-ground.js: colour
                                      raw [r, g, b] or a Vector3, density a metre); without it the game's haze
                                      (stylized-nature.js)
       swarm.object                   add it to the scene (the leaves, its eyes, its heart, its shadows on the ground)
       swarm.update(dt, look)         every frame; look (Vector3): her eyes (it turns after her, and strikes at her)
       swarm.change(name)             breaks up and comes together as another form ('giant' | 'serpent' | 'storm'), where
                                      it stood
       swarm.attack(move) -> bool     one of the form's blows ('blow' | 'combo' | 'delay' | 'rush' | 'sweep'; false while
                                      it is busy or changing)
       swarm.form                     the form it has (or is becoming), swarm.state: 'formed' | 'changing'
       swarm.place, swarm.body        where it stands in the world {x, z}; what she cannot walk through {x, z, r} (r 0: none)
       swarm.beat                     what it is doing, in Thai, for the page
       swarm.setPalette(name)         'green' (the game's leaf tones, some tipped red as the plant boss's skirt) | 'dry'
       swarm.setSun(vec3)             the way toward the sun
       swarm.onEvent(e)               set by whoever listens: its blows ({ type: 'hit' | 'bite' | 'swing' | 'trail' |
                                      'volley', at, near, dust, radius, hurt, power, move }; ring: s a ring of blades takes
                                      to run out to radius), its footfalls ('step'), { type: 'burst', at } as it breaks up
       swarm.struck(at, power, dir)   struck by her (since 29 Nov 2026, the page made a fight): the leaves round `at` are
                                      knocked loose, away from her (`dir`) and up, and come back; its heart flashes; it
                                      trembles. The harder (power: a cast's, 1 to 8), the wider and the brighter
       swarm.fall()                   beaten: every leaf let go at once, flung out a little from its heart and falling;
                                      they settle on the ground and lie flat, and sink away one by one (each 1 to 3.4 s
                                      after it lies; none left 9 s on); its heart flares and goes out. swarm.dead: so it lies
       swarm.reset(name, where)       whole again at once as `name`, at `where` ({ x, z, yaw }; or where it stood), coming
                                      up as that shape does (a fight begun again)
       every frame also stylized-nature's update(dt): the leaves flutter on its time and wind

   How it changes shape (about 1.2 s, quick, never a slow drift: the animation standard)
     - 0 to 0.16 s: the shape draws in on its heart a little, its eyes go out (the breath before it)
     - 0.16 s: it bursts: every leaf flung out from the heart and round it, the heart shows, bright
     - the leaves whirl round in the air; then, from the lowest place of the new shape to the highest, each is caught by
       its place (the pull comes on over 0.2 s, so it swings in on a curve, runs a little past and settles)
     - the new shape is already moving as they arrive (it comes up as it is built), and its eyes open last
   Struck by its own blow, the leaves nearest where it lands are knocked loose for a moment and come back. A form may hold
   some leaves harder than the rest (a volley thrown, a sweeping arm: their grip).

   Each leaf is lit as the body it is part of (the way out of the body there), hardly at all as the leaf itself: the
   anime trees' way, so the mass reads as one soft shape and not as a thousand glints. A leaf is short, plump and round
   at its tip, its tip lifted a little off the body; it takes one of the game's flat tones, as a crown's leaves do, its
   root a tone deeper under the leaf that lies over it; no midrib, no strokes along it.

   A FORM'S OWN KIND OF LEAF (since 1 Dec 2026, for the coiled serpent: leaf-swarm-coil.js): a form may hand each leaf a
   kind, form.look (4 numbers a leaf; form.lookChanged when it has changed them), drawn as iKind: how much it glows; how
   much it is a scale (flat on the body, stiff, dark: the SWARM_SCALES tones, its root a tone deeper where the scale before
   it lies over it); a spike (slender, sharp, standing as it is laid; its tip glows as much as it glows); its length (m,
   before its size; 0: its own), and then none of it left as it shrinks away.
   A scale that glows is bright where it comes out from under the one before it and dark at its edge (its outline), as the
   plates of a dragon's belly; form.glowK how bright (1). A form that hands none: every leaf as above, exactly.
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32, uniforms as natureUniforms, NATURE_VCOMMON, NATURE_HAZEF } from './stylized-nature.js';
import { createSwarmForm, SWARM_FORM_NAMES } from './leaf-swarm-forms.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rgb = h => new THREE.Vector3(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

// the leaves' colours: five tones (deep -> lit), the tip's three and the band before it; how many leaves are tipped
export const SWARM_PALETTES = {
  green: { leaf: ['#2c4520', '#466533', '#728e3e', '#a6b822', '#dde43a'], tip: ['#9c3a34', '#d9553f', '#f2805a'], band: '#e2b23f', tipped: 0.1 },
  dry: { leaf: ['#3e2a1a', '#6a4a2c', '#9a6d3a', '#c49456', '#e6c587'], tip: ['#6b3324', '#9a4a2e', '#c4703f'], band: '#d6a95a', tipped: 0.16 },
};
// a form's scales (its leaves of the kind "scale", form.look): five tones, deep -> lit; their glow: deep, bright, its heart.
// spirit: dark green near black, glowing green (the user's pictures of dark dragons glowing green, 1 Dec 2026)
export const SWARM_SCALES = {
  spirit: { scale: ['#0e1c15', '#15291f', '#1f3a2b', '#2c513a', '#41734f'], glow: ['#13a35b', '#4cf39a', '#dcffeb'] },
};

// the changing of shape: when it bursts, when the first and last leaf are caught, how long the catch takes
const GATHER = 0.16, CATCH0 = 0.4, CATCH_SPAN = 0.48, CATCH = 0.2, CHANGE = CATCH0 + CATCH_SPAN + 0.06 + CATCH + 0.12;
const HOLD = 24, DAMP = 0.6;                                        // a leaf held in its place: how fast it is pulled back, how much it runs past
const HOLD_MAX = 80;                                                // (held no harder than this: its spring stays steady at 60 steps a second)
const GATHER_CATCH = 0.45;                                          // (its second form coming, swarm.gather: how long each leaf takes to be caught)

// --------------------------------------------------------------------------
// one leaf: short and plump with a round tip, cupped a little along its midrib (26 triangles: its outline has to be
// round from as near as she fights it); the instance says where, which way, how big
// --------------------------------------------------------------------------
function bladeGeometry() {
  const rows = [[0, 0.22], [0.06, 0.55], [0.2, 0.88], [0.42, 1.0], [0.64, 0.93], [0.82, 0.72], [0.94, 0.42], [1.0, 0]];        // along it, half its width there
  const pos = [], uv = [], idx = [];
  rows.forEach(([a, w], r) => {
    if (r === rows.length - 1) { pos.push(0, a, 0); uv.push(0, a); return; }
    for (const x of [-1, 0, 1]) { pos.push(x * w, a, 0); uv.push(x, a); }
  });
  for (let r = 0; r < rows.length - 2; r++) {
    const o = r * 3, n = o + 3;
    idx.push(o, o + 1, n, o + 1, n + 1, n, o + 1, o + 2, n + 1, o + 2, n + 2, n + 1);
  }
  const o = (rows.length - 2) * 3, tip = o + 3;
  idx.push(o, o + 1, tip, o + 1, o + 2, tip);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const VS = /* glsl */`
${NATURE_VCOMMON}
#define CUP 0.26                     // how far its edges are bent back from its midrib (of its half width)
#define LIFT 0.2                     // how far its tip is lifted off the body (of its length)
uniform float uStir;                 // every leaf trembling (a blow has just landed)
uniform float uFogD;                 // (with SWARM_FOG: a cave room's fog, a metre)
attribute vec2 aUv;                  // across it -1..1, along it 0..1
attribute vec4 iPos;                 // its foot; w: how deep in the body's shade 0..1
attribute vec4 iDir;                 // the way it points; w: how loose it is (flying) 0..1
attribute vec4 iSide;                // the way across it; w: how big the form wants it (1)
attribute vec3 iVol;                 // the way out of the body there
attribute vec4 iLeaf;                // its length, its half width (metres), its own dice 0..1, 1 if its tip is red
attribute vec4 iKind;                // (a form's own, else 0) how much it glows; how much a scale; a spike; its length (m; 0: its own)
varying vec3 vVol;
varying vec2 vUv;
varying vec4 vLeaf;
varying vec4 vKind;
varying float vAo;
varying float vFly;
uniform vec4 uCoreL;                 // (since 2 Dec 2026: a light inside it, serpent-rebirth.js' core: where; w how bright, 0 none)
uniform float uCoreR;                // (how far its light reaches, m)
varying float vCoreK;
void main() {
  vec3 d = normalize(iDir.xyz);
  vec3 s = normalize(iSide.xyz - d * dot(iSide.xyz, d) + vec3(1e-5, 0.0, 0.0));
  vec3 n = cross(s, d);
  // (a scale: wider for its length, flat on the body, stiff; a spike: slender, standing as it is laid, its tip curving
  // back along its side; a leaf of neither: exactly as it always was)
  float sc = iKind.y, sp = iKind.z, stiff = max(sc, sp);
  float baseL = iKind.w > 0.0 ? iKind.w : iLeaf.x, baseW = iKind.w > 0.0 ? iKind.w * mix(0.27, 0.36, sc) : iLeaf.y;
  float L = baseL * iSide.w, W = baseW * mix(1.0, iSide.w, 0.5) * mix(1.0, 0.36, sp), dice = iLeaf.z, fly = iDir.w;
  if (iKind.w > 0.0) W *= min(1.0, iSide.w * 4.0);                  // (a form's own leaf: none of it left as it shrinks away)
  float x = position.x, a = position.y, a2 = a * a;
  float ph = dice * 6.2832;
  float pinch = mix(1.0, 1.45 * pow(max(1.0 - a, 0.0), 0.75), sp);   // (a spike widest at its root, sharp at its tip)
  // it droops a little (gravity across it), its tip lifts off the body (so the body's outline is tips, as a crown's is
  // leaves), and it flutters: a little held, a lot loose
  vec3 g = vec3(0.0, -1.0, 0.0) + d * d.y;
  vec3 out3 = normalize(iVol + vec3(0.0, 1e-4, 0.0));
  float fl = (0.035 + 0.025 * uWind) * (1.0 - fly) * mix(1.0, 0.25, stiff) + 0.26 * fly + uStir * 0.16;
  float wave = sin(uTime * (4.0 + dice * 3.5) + ph + a * 2.4);
  float sway = cos(uTime * (3.1 + dice * 2.6) + ph * 1.3);
  vec3 p = iPos.xyz + d * (a * L) + s * (x * W * pinch) - n * (abs(x) * W * pinch * CUP * (1.0 - 0.6 * sc) * (1.0 - sp))
         + (g * 0.12 * mix(1.0, 0.25, stiff) + out3 * LIFT * mix(1.0, 0.3, sc) * (1.0 - sp)) * (1.0 - fly) * L * a2
         + s * (sp * 0.16 * L * a2)
         + n * (wave * fl * L * a2) + s * (sway * fl * 0.5 * L * a2);
  vVol = iVol;
  vUv = aUv; vLeaf = iLeaf; vKind = iKind; vAo = iPos.w; vFly = fly;
  vCoreK = 0.0;
  if (uCoreL.w > 0.0) {
    // the light inside it: on the leaves near it, through them the more as it is behind them (a leaf glows lit from behind)
    vec3 tc = uCoreL.xyz - p;
    float dd = dot(tc, tc), back = max(0.0, dot(normalize(tc), normalize(p - cameraPosition)));
    vCoreK = uCoreL.w * exp(-dd / (uCoreR * uCoreR)) * (0.3 + 0.7 * back * back);
  }
  vec4 mv = viewMatrix * vec4(p, 1.0);
#ifdef SWARM_FOG
  vHaze = clamp(1.0 - exp(-length(mv.xyz) * uFogD), 0.0, 0.88);       // (a cave room's own fog: cave-ground.js)
#else
  vHaze = hazeAt(mv.xyz);
#endif
  gl_Position = projectionMatrix * mv;
}`;

const FS = /* glsl */`
${NATURE_HAZEF}
uniform vec3 uSun;
uniform vec3 uL0, uL1, uL2, uL3, uL4, uR0, uR1, uR2, uRB;
uniform vec3 uD0, uD1, uD2, uD3, uD4, uG0, uG1, uG2;   // (a form's scales: SWARM_SCALES)
uniform float uGlow;
uniform vec3 uCoreC;                 // (the light inside it: its colour)
varying vec3 vVol;
varying vec2 vUv;
varying vec4 vLeaf;
varying vec4 vKind;
varying float vAo;
varying float vFly;
varying float vCoreK;
float edge(float e, float v) { return smoothstep(e - 0.012, e + 0.012, v); }
vec3 leafTone(float v) {
  vec3 c = mix(uL0, uL1, edge(0.26, v));
  c = mix(c, uL2, edge(0.43, v));
  c = mix(c, uL3, edge(0.61, v));
  return mix(c, uL4, edge(0.83, v));
}
vec3 scaleTone(float v) {
  vec3 c = mix(uD0, uD1, edge(0.26, v));
  c = mix(c, uD2, edge(0.43, v));
  c = mix(c, uD3, edge(0.61, v));
  return mix(c, uD4, edge(0.83, v));
}
void main() {
  bool back = !gl_FrontFacing;
  vec3 vol = normalize(vVol + vec3(0.0, 1e-4, 0.0));
  // one tone to a leaf, as a crown's leaves have, lit as the body is there and not as the leaf itself lies; its root
  // eased into the tone below where the round tip of the leaf over it shades it (soft, as the grass's blades are)
  float lam = dot(vol, uSun) * 0.5 + 0.5, sky = vol.y * 0.5 + 0.5;
  float u = vUv.x, s = vUv.y, dice = vLeaf.z;
  float v = lam * 0.6 + sky * 0.16 - vAo * 0.3 + (dice - 0.5) * 0.09 + vFly * 0.07 + 0.03;
  v = max(v, 0.3 + (dice - 0.5) * 0.05);                              // (deep in the shade a leaf still shows: only its root goes to the deepest tone)
  if (back) v -= 0.1;
  vec3 col = mix(leafTone(v - 0.17), leafTone(v), smoothstep(0.02, 0.62, s + u * u * 0.25));
  float sc = vKind.y, lit = 0.0;
  if (vLeaf.w > 0.5 && sc < 1.0) {
    // (a blush on its round tip, eased in through gold)
    float t = s - u * u * 0.1;
    col = mix(col, uRB * (back ? 0.78 : 1.0), smoothstep(0.48, 0.7, t) * 0.75 * (1.0 - sc));
    vec3 red = mix(uR0, uR1, edge(0.36, v));
    red = mix(red, uR2, edge(0.62, v));
    col = mix(col, red, smoothstep(0.64, 0.9, t) * (1.0 - sc));
  }
  if (sc > 0.0) {
    // a scale: dark, its root a tone deeper where the scale before it lies over it (so each shows its edge)
    col = mix(col, mix(scaleTone(v - 0.2), scaleTone(v), smoothstep(0.3, 0.62, s + u * u * 0.3)), sc);
    float sp = vKind.z * sc, gw = sp > 0.0 ? 0.0 : vKind.x * sc * uGlow;
    if (gw > 0.0) {
      // glowing: bright where it comes out from under the scale before it, its heart toward its root; dark at its edge
      float e = min(1.0 - abs(u), (1.0 - s) * 2.6), ae = fwidth(e) + 1e-4;
      float h = (1.0 - s) * 0.8 + (1.0 - abs(u)) * 0.45, ah = fwidth(h) + 1e-4;
      vec3 g = mix(uG0, uG1, smoothstep(0.62 - ah, 0.62 + ah, h));
      g = mix(g, uG2, smoothstep(0.98 - ah, 0.98 + ah, h) * 0.75);
      lit = gw * smoothstep(0.13 - ae, 0.13 + ae, e);
      col = mix(col, g, lit);
    }
    if (sp > 0.0 && vKind.x > 0.0) {
      // a spike's tip glowing (as much as it glows)
      vec3 g = mix(uG0, uG1, edge(0.84, s));
      float k = edge(0.66, s) * vKind.x * sc * min(uGlow, 1.3);
      col = mix(col, g, k);
      lit = max(lit, k);
    }
  }
  if (vCoreK > 0.0) { col += uCoreC * vCoreK * (0.45 + 0.55 * s); lit = max(lit, min(1.0, vCoreK)); }
  gl_FragColor = vec4(mix(col, uHaze, vHaze * (1.0 - 0.55 * lit)), 1.0);
}`;

// its eyes: two slanted glowing slits, drawn over the leaves round them (pushed toward the eye a little)
const EYE_VS = /* glsl */`
attribute vec4 iEye;                 // where it is; w: how big
attribute vec2 iLook;                // x: how open 0..1+, y: which side (+1 / -1)
varying vec2 vQ;
varying float vOpen;
void main() {
  vec4 c = viewMatrix * vec4(iEye.xyz, 1.0);
  c.xyz += normalize(-c.xyz) * 0.5;                                  // (in front of the leaves that fringe it)
  float tilt = 0.32 * iLook.y;
  vec2 q = position.xy, r = vec2(q.x * cos(tilt) - q.y * sin(tilt), q.x * sin(tilt) + q.y * cos(tilt));
  c.xy += r * iEye.w * 2.0;
  vQ = q; vOpen = iLook.x;
  gl_Position = projectionMatrix * c;
}`;
const EYE_FS = /* glsl */`
uniform vec3 uEye0, uEye1, uEye2;
varying vec2 vQ;
varying float vOpen;
void main() {
  float open = clamp(vOpen, 0.0, 1.6);
  // an almond, pointed at both ends, its lower lid curved up a little
  float x = vQ.x / 0.4, hw = max(0.0, 1.0 - x * x) * 0.1 * open;
  float y = vQ.y + 0.035 * (1.0 - x * x);
  float d = abs(y) - hw;
  float core = (1.0 - smoothstep(-0.008, 0.012, d)) * step(abs(x), 1.0) * step(0.05, open);
  float hot = 1.0 - smoothstep(0.0, 0.55, abs(x));
  float glow = exp(-length(vQ * vec2(1.0, 2.4)) * 7.0) * min(open, 1.2);
  vec3 col = uEye0 * glow * 0.8 + mix(uEye1, uEye2, hot * (1.0 - smoothstep(0.0, hw + 0.001, abs(y)))) * core;
  gl_FragColor = vec4(col, 1.0);
}`;

// its heart: a seed of light, bright when the leaves are away from it
const CORE_VS = /* glsl */`
uniform vec4 uCore;                  // where; w: how big
varying vec2 vQ;
void main() {
  vec4 c = viewMatrix * vec4(uCore.xyz, 1.0);
  c.xy += position.xy * uCore.w;
  vQ = position.xy;
  gl_Position = projectionMatrix * c;
}`;
const CORE_FS = /* glsl */`
uniform vec3 uC0, uC1;
uniform float uShow;
varying vec2 vQ;
void main() {
  float d = length(vQ);
  float seed = 1.0 - smoothstep(0.1, 0.13, length(vQ * vec2(1.0, 0.78)));
  float glow = exp(-d * 5.0) * 0.9 + exp(-d * 14.0) * 0.6;
  vec3 col = uC0 * glow + uC1 * seed;
  gl_FragColor = vec4(col * uShow, 1.0);
}`;

// soft shadows where it touches the ground
const SHADOW_VS = /* glsl */`
attribute vec4 iSpot;                // x, y, z on the ground; w: how wide
attribute float iDark;
varying vec2 vQ;
varying float vDark;
void main() {
  vQ = position.xy;
  vDark = iDark;
  vec3 p = iSpot.xyz + vec3(position.x, 0.0, position.y) * iSpot.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const SHADOW_FS = /* glsl */`
varying vec2 vQ;
varying float vDark;
void main() {
  float d = length(vQ);
  float a = (1.0 - smoothstep(0.15, 1.0, d)) * vDark * 0.42;
  gl_FragColor = vec4(0.11, 0.13, 0.06, a);
}`;

export function createLeafSwarm({ count = 4200, seed = 1, form = 'giant', palette = 'green', heightAt = () => 0, formOpts = null, fog = null, scales = 'spirit' } = {}) {
  const N = count, rnd = mulberry32(seed * 977 + 3);
  const forms = {};
  const get = name => {
    if (!forms[name]) {
      const f = createSwarmForm(name, N, seed, { heightAt, ...(formOpts || {}) });
      // (a blow on the ground knocks loose the leaves where it lands; any blow makes all of it tremble)
      f.onEvent = e => { if (e.type === 'hit') swarm.onHit(e); else if (e.power && e.type !== 'step' && e.type !== 'trail') stir = Math.max(stir, e.power * 0.6); swarm.onEvent?.(e); };
      forms[name] = f;
    }
    return forms[name];
  };

  // ---- each leaf: its own size and dice, and how it flies when loose
  const LEAF = new Float32Array(N * 4), KICK = new Float32Array(N * 4), CATCHAT = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    LEAF[i * 4] = 0.36 + 0.22 * Math.pow(rnd(), 1.3);
    LEAF[i * 4 + 1] = 0.115 + 0.04 * rnd();
    LEAF[i * 4 + 2] = rnd();
    LEAF[i * 4 + 3] = 0;
    KICK.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    CATCHAT[i] = CATCH0 + CATCH_SPAN * (i / N) + (rnd() - 0.5) * 0.08;
  }
  const tipDice = Float32Array.from({ length: N }, () => rnd());

  // ---- where each leaf is, and where it is sent
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), grip = new Float32Array(N).fill(1), stun = new Float32Array(N), fdir = new Float32Array(N * 3);
  const rest = new Float32Array(N), lay = new Float32Array(N);    // (beaten: how much a leaf lies flat on the ground, 0..1; s it has lain there)
  const TP = new Float32Array(N * 3), TD = new Float32Array(N * 3), TS = new Float32Array(N * 3), TV = new Float32Array(N * 3), TA = new Float32Array(N), TZ = new Float32Array(N).fill(1), TG = new Float32Array(N).fill(1), size = new Float32Array(N).fill(1);

  // ---- drawn: one instanced mesh
  const blade = bladeGeometry();
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = blade.index;
  geo.setAttribute('position', blade.getAttribute('position'));
  geo.setAttribute('aUv', blade.getAttribute('aUv'));
  const dyn = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const aPos = dyn(4), aDir = dyn(4), aSide = dyn(4), aVol = dyn(3);
  const aLeaf = new THREE.InstancedBufferAttribute(LEAF, 4);
  const aKind = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);       // (a form's own kind of leaf: form.look; else none)
  geo.setAttribute('iPos', aPos); geo.setAttribute('iDir', aDir); geo.setAttribute('iSide', aSide); geo.setAttribute('iVol', aVol); geo.setAttribute('iLeaf', aLeaf);
  geo.setAttribute('iKind', aKind);
  geo.instanceCount = N;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 1), 22);
  const SUN = { value: new THREE.Vector3(-0.45, 0.78, 0.45).normalize() };
  const U = { ...natureUniforms, uSun: SUN, uStir: { value: 0 }, uFogD: { value: fog ? fog.density : 0 } };
  if (fog) { const c = fog.colour; U.uHaze = { value: c.isVector3 ? c.clone() : new THREE.Vector3(c[0], c[1], c[2]) }; }      // (its own: the game's haze stays as it is)
  for (const k of ['uL0', 'uL1', 'uL2', 'uL3', 'uL4', 'uR0', 'uR1', 'uR2', 'uRB']) U[k] = { value: new THREE.Vector3() };
  const SC = SWARM_SCALES[scales] || SWARM_SCALES.spirit;
  SC.scale.forEach((c, i) => { U['uD' + i] = { value: rgb(c) }; });
  SC.glow.forEach((c, i) => { U['uG' + i] = { value: rgb(c) }; });
  U.uGlow = { value: 1 };
  U.uCoreL = { value: new THREE.Vector4(0, 0, 0, 0) }; U.uCoreR = { value: 6 }; U.uCoreC = { value: new THREE.Vector3(1, 0.75, 0.3) };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide, defines: fog ? { SWARM_FOG: 1 } : {} });
  const leaves = new THREE.Mesh(geo, mat);
  leaves.frustumCulled = false;

  // ---- its eyes, its heart, its shadows
  const quad = new THREE.PlaneGeometry(1, 1);
  const eyeGeo = new THREE.InstancedBufferGeometry();
  eyeGeo.index = quad.index; eyeGeo.setAttribute('position', quad.getAttribute('position'));
  const eAt = dyn(4), eLook = dyn(2);
  eyeGeo.setAttribute('iEye', eAt); eyeGeo.setAttribute('iLook', eLook); eyeGeo.instanceCount = 2;
  const eyes = new THREE.Mesh(eyeGeo, new THREE.ShaderMaterial({
    uniforms: { uEye0: { value: rgb('#a8a22a') }, uEye1: { value: rgb('#ffe536') }, uEye2: { value: rgb('#fffbd0') } },
    vertexShader: EYE_VS, fragmentShader: EYE_FS, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  eyes.frustumCulled = false; eyes.renderOrder = 2;
  const coreU = { uCore: { value: new THREE.Vector4(0, 3, 0, 1.6) }, uC0: { value: rgb('#d8e45a') }, uC1: { value: rgb('#fffbe0') }, uShow: { value: 0 } };
  const core = new THREE.Mesh(quad.clone(), new THREE.ShaderMaterial({ uniforms: coreU, vertexShader: CORE_VS, fragmentShader: CORE_FS, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  core.frustumCulled = false; core.renderOrder = 2;
  const MAXS = 8, shGeo = new THREE.InstancedBufferGeometry();
  const disc = new THREE.PlaneGeometry(2, 2);
  shGeo.index = disc.index; shGeo.setAttribute('position', disc.getAttribute('position'));
  const sSpot = dyn(4), sDark = dyn(1);
  shGeo.setAttribute('iSpot', sSpot); shGeo.setAttribute('iDark', sDark); shGeo.instanceCount = MAXS;
  const shadows = new THREE.Mesh(shGeo, new THREE.ShaderMaterial({ vertexShader: SHADOW_VS, fragmentShader: SHADOW_FS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  shadows.frustumCulled = false; shadows.renderOrder = 1;

  const object = new THREE.Group();
  object.add(shadows, leaves, core, eyes);

  // ---- the swarm
  const swarm = {
    object, form: get(form), state: 'formed', beat: '', onEvent: null, leaves,
    count: N,
  };
  let change = null, pending = null;                                  // { t, from, burst }; a change asked for during a blow
  let fallen = null;                                                 // beaten: { t }
  let script = null;                                                 // (since 2 Dec 2026, its second form coming: swarm.scatter / storm / gather)
  let ownHeart = true;                                               // (its own heart's glow drawn: swarm.heart(false) when another is its heart)
  const corePos = new THREE.Vector3().copy(swarm.form.core), coreVel = new THREE.Vector3();
  let coreFlash = 0, eyeK = 1, stir = 0, clock = 0;
  const look = new THREE.Vector3(0, 1.5, 12);

  swarm.setPalette = name => {
    const p = SWARM_PALETTES[name] || SWARM_PALETTES.green;
    p.leaf.forEach((c, i) => U['uL' + i].value.copy(rgb(c)));
    p.tip.forEach((c, i) => U['uR' + i].value.copy(rgb(c)));
    U.uRB.value.copy(rgb(p.band));
    for (let i = 0; i < N; i++) LEAF[i * 4 + 3] = tipDice[i] < p.tipped ? 1 : 0;
    aLeaf.needsUpdate = true;
    swarm.palette = name;
  };
  swarm.setSun = v => { SUN.value.copy(v).normalize(); };
  swarm.setPalette(palette);

  // start in place, already formed
  swarm.form.write(TP, TD, TS, TV, TA, TZ, TG);
  pos.set(TP); fdir.set(TD); size.set(TZ);
  // a form's own kind of leaf (form.look: as the form hands them; none: every leaf as it always was)
  let kindOf = null;
  const kinds = () => {
    const f = swarm.form;
    if (f.look) {
      if (f.lookChanged || kindOf !== f) { aKind.array.set(f.look); aKind.needsUpdate = true; f.lookChanged = false; kindOf = f; }
    } else if (kindOf) { aKind.array.fill(0); aKind.needsUpdate = true; kindOf = null; }
    U.uGlow.value = f.glowK ?? 1;
  };
  kinds();

  // (asked for in the middle of a blow, it changes as soon as the blow is over)
  swarm.change = name => {
    if (fallen || change || script || (name === swarm.form.name && !pending)) return false;
    if (swarm.form.state === 'attack') { pending = name === swarm.form.name ? null : name; return true; }
    pending = null;
    change = { t: 0, from: swarm.form, to: get(name), burst: false };
    return true;
  };
  swarm.attack = (move = 'blow') => (fallen || change || pending || script ? false : swarm.form.attack(move));
  Object.defineProperty(swarm, 'dead', { get: () => !!fallen });
  // struck by her: the leaves round where it struck are knocked loose (away from her and up) and come back; its heart
  // flashes; all of it trembles. The harder, the wider and the brighter
  swarm.struck = (at, power = 1, dir = null) => {
    if (fallen) return;
    const p = Math.min(power, 8), R = 1.1 + 0.2 * p, k0 = Math.min(1, 0.5 + 0.13 * p);
    const ux = dir ? dir.x : 0, uy = dir ? dir.y : 0, uz = dir ? dir.z : 0;
    for (let i = 0; i < N; i++) {
      const i3 = i * 3, i4 = i * 4;
      const dx = pos[i3] - at.x, dy = pos[i3 + 1] - at.y, dz = pos[i3 + 2] - at.z, d = Math.hypot(dx, dy, dz);
      if (d > R) continue;
      const k = (1 - d / R) * k0, l = d || 1, out = 3 + 4 * KICK[i4], on = 2 + 3 * KICK[i4 + 1];
      vel[i3] += (dx / l * out + ux * on) * k; vel[i3 + 1] += (dy / l * out + uy * on + 1.5 + 2.5 * KICK[i4 + 2]) * k; vel[i3 + 2] += (dz / l * out + uz * on) * k;
      stun[i] = Math.max(stun[i], 1.6 * k + 0.1);                  // (over 1: let go wholly for a moment before it is drawn back)
    }
    coreFlash = Math.max(coreFlash, Math.min(0.9, 0.25 + 0.1 * p));
    stir = Math.max(stir, Math.min(1, 0.25 + 0.12 * p));
  };
  // beaten: every leaf let go, flung out a little from its heart, falling; its heart flares and goes out
  swarm.fall = () => {
    if (fallen) return;
    fallen = { t: 0 };
    change = null; pending = null;
    const c = swarm.form.core;
    for (let i = 0; i < N; i++) {
      const i3 = i * 3, k4 = i * 4;
      let rx = pos[i3] - c.x, ry = pos[i3 + 1] - c.y, rz = pos[i3 + 2] - c.z;
      const l = Math.hypot(rx, ry, rz) || 1;
      const out = 1.5 + 3 * KICK[k4];
      vel[i3] += rx / l * out; vel[i3 + 1] += ry / l * out * 0.5 + 0.5 + 2 * KICK[k4 + 1]; vel[i3 + 2] += rz / l * out;
      grip[i] = 0; stun[i] = 0; rest[i] = 0; lay[i] = 0;
    }
    coreFlash = 1.6;
    swarm.onEvent?.({ type: 'burst', at: c.clone() });
  };
  // whole again at once as `name`, coming up as that shape does
  swarm.reset = (name = 'giant', where = null) => {
    const w = where || { x: swarm.place.x, z: swarm.place.z, yaw: swarm.form.heading };
    fallen = null; change = null; pending = null; script = null;
    swarm.form = get(name);
    swarm.form.enter(w);
    swarm.form.update(0, look);
    TZ.fill(1); TG.fill(1);
    swarm.form.write(TP, TD, TS, TV, TA, TZ, TG);
    pos.set(TP); vel.fill(0); stun.fill(0); grip.fill(1); rest.fill(0); lay.fill(0); fdir.set(TD); size.set(TZ);
    corePos.copy(swarm.form.core); coreVel.set(0, 0, 0); coreFlash = 0; eyeK = 1; stir = 0;
  };
  // ---- ITS SECOND FORM COMING (2 Dec 2026, the leaf serpent bursting into this swarm: serpent-rebirth.js). Nothing here
  // runs unless called; without it every leaf moves and is drawn exactly as before.
  //   swarm.scatter(P, V, at)   every leaf put at P (n x 3) and let go at `at` s from now (n), flying off at V (n x 3); not
  //                             seen until then (it bursts out of what it was: the serpent's skin), drawn whole at once
  //   swarm.storm(s)            while they fly: whirled round an eye, s = { eye (Vector3), radius (m, at the eye's height),
  //                             flare (how much wider at its top than its foot), height (m, each way from the eye), spin
  //                             (m/s round it), pull (0..1: how hard it holds them; 0 as they burst out freely), after (s:
  //                             each leaf free as it was thrown that long after it is let go, then held), bands (so many
  //                             ribbons of leaves wound round it, the gaps between them open; 0: one even wall), phase
  //                             (rad: how far round they have turned, turned on by whoever whirls it, omega rad/s), twist (rad: how far
  //                             a ribbon winds round from its foot to its top), spread (rad: how wide a ribbon is) }; null: free
  //   swarm.gather(span, from)  `from` s from now, each leaf caught by its place in its form, from the lowest place to the
  //                             highest over `span` s (each over GATHER_CATCH s, still whirled as it is drawn in); the form
  //                             goes on as it is (it comes up as it is built); swarm.gathered 0..1
  //   swarm.coreLight(at, k, r) a light inside it on its leaves (k 0: none), reaching about r m
  //   swarm.eyeGain             how its eyes burn (1 as they are; 0 dark; more, flaring: the moment they take fire)
  //   swarm.heart(on)           its own heart's glow drawn or not (when another is its heart)
  swarm.scatter = (P, V, at) => {
    fallen = null; change = null; pending = null;
    const sc = script = { t: 0, rel: Float32Array.from(at), V: Float32Array.from(V), wait: new Uint8Array(N).fill(1), storm: null, gathering: false, gt: 0, span: 1, catchAt: new Float32Array(N), last: 1 };
    pos.set(P); vel.fill(0); stun.fill(0); grip.fill(0); size.fill(0);
    for (let i = 0; i < N; i++) {
      const i3 = i * 3, l = Math.hypot(V[i3], V[i3 + 1], V[i3 + 2]) || 1;
      fdir[i3] = V[i3] / l; fdir[i3 + 1] = V[i3 + 1] / l; fdir[i3 + 2] = V[i3 + 2] / l;
    }
    return sc;
  };
  swarm.storm = (st) => { if (script) script.storm = st; };
  swarm.gather = (span = 2, from = 0) => {
    if (!script) return;
    const sc = script;
    sc.gathering = true; sc.gt = -from; sc.span = span;
    for (let i = 0; i < N; i++) sc.catchAt[i] = span * (i / N) + (KICK[i * 4 + 2] - 0.5) * 0.12;
    sc.last = span + 0.06 + GATHER_CATCH;
  };
  Object.defineProperty(swarm, 'gathered', { get: () => (!script ? 1 : !script.gathering || script.gt < 0 ? 0 : clamp(script.gt / script.last, 0, 1)) });
  Object.defineProperty(swarm, 'scripted', { get: () => !!script });
  swarm.coreLight = (at, k = 1, r = 6) => { if (at) U.uCoreL.value.set(at.x, at.y, at.z, k); else U.uCoreL.value.w = 0; U.uCoreR.value = r; };
  swarm.heart = (on) => { ownHeart = on; };
  swarm.eyeGain = 1;
  Object.defineProperty(swarm, 'place', { get: () => swarm.form.place });
  Object.defineProperty(swarm, 'body', { get: () => swarm.form.body });
  swarm.next = () => pending || swarm.form.name;
  swarm.onHit = e => {
    // the leaves nearest where its blow lands are knocked loose and come back; all of it trembles
    stir = Math.max(stir, e.power);
    if (!e.near) return;
    for (let i = 0; i < N; i++) {
      const i3 = i * 3;
      for (const q of e.near) {
        const dx = pos[i3] - q[0], dy = pos[i3 + 1] - q[1], dz = pos[i3 + 2] - q[2], d = Math.hypot(dx, dy, dz);
        if (d > 1.6) continue;
        const k = (1 - d / 1.6) * e.power, r = KICK[i * 4];
        const l = d || 1;
        vel[i3] += dx / l * (3 + 5 * r) * k; vel[i3 + 1] += (2.5 + 4 * KICK[i * 4 + 1]) * k; vel[i3 + 2] += dz / l * (3 + 5 * r) * k;
        stun[i] = Math.max(stun[i], 0.85 * k + 0.15);
      }
    }
  };

  // where each leaf is sent this frame (the form's place; drawn in on its heart while it gathers itself to change)
  function targets() {
    const f = swarm.form;
    TZ.fill(1); TG.fill(1);
    f.write(TP, TD, TS, TV, TA, TZ, TG);
    if (change && !change.burst) {
      const k = 0.17 * smooth(0, GATHER, change.t), c = f.core;
      for (let i = 0; i < N; i++) {
        const i3 = i * 3;
        TP[i3] += (c.x - TP[i3]) * k; TP[i3 + 1] += (c.y - TP[i3 + 1]) * k; TP[i3 + 2] += (c.z - TP[i3 + 2]) * k;
      }
    }
  }

  function burst() {
    // every leaf flung out from the heart and round it
    const c = swarm.form.core;
    for (let i = 0; i < N; i++) {
      const i3 = i * 3, k4 = i * 4;
      const sp = Math.hypot(vel[i3], vel[i3 + 1], vel[i3 + 2]);
      if (sp > 6) { const k = 6 / sp; vel[i3] *= k; vel[i3 + 1] *= k; vel[i3 + 2] *= k; }      // (a leaf already flying fast keeps only some of it)
      let rx = pos[i3] - c.x, ry = pos[i3 + 1] - c.y, rz = pos[i3 + 2] - c.z;
      const l = Math.hypot(rx, ry, rz) || 1;
      rx /= l; ry /= l; rz /= l;
      const out = 6 + 7 * KICK[k4], round = 4 + 4 * KICK[k4 + 1], up = 1 + 2.5 * KICK[k4 + 2];
      const th = Math.hypot(rx, rz) || 1;
      vel[i3] += rx * out - rz / th * round;
      vel[i3 + 1] += ry * out * 0.6 + up;
      vel[i3 + 2] += rz * out + rx / th * round;
      grip[i] = 0;
    }
    coreFlash = 1;
    swarm.onEvent?.({ type: 'burst', at: c.clone() });
  }

  // ---- whirled round the eye of its storm (swarm.storm): each leaf round it at its own height and its own way out from
  // it (wider toward the top), sent round at the storm's speed, held to its ring as hard as the storm pulls (pull 0: as
  // it was thrown, dragged by the air, falling a little)
  const SA = [0, 0, 0];
  function stormPull(i, st, after) {
    const i3 = i * 3, i4 = i * 4, E = st.eye;
    const yk = KICK[i4 + 1] * 2 - 1, y = E.y + st.height * yk;
    const R = st.radius * (0.65 + 0.35 * KICK[i4 + 3]) * (1 + (st.flare || 0) * (yk * 0.5 + 0.5));
    const dx = pos[i3] - E.x, dz = pos[i3 + 2] - E.z, r = Math.hypot(dx, dz) || 1e-3, ux = dx / r, uz = dz / r;
    const vx = vel[i3], vy = vel[i3 + 1], vz = vel[i3 + 2], vr = vx * ux + vz * uz, vt = -vx * uz + vz * ux;
    // (in ribbons all go round together, at the ribbons' own turn, omega rad/s; else each at its own speed)
    const spin = st.bands ? (st.omega || 0) * Math.min(r, R * 1.5) : st.spin * (0.75 + 0.5 * KICK[i4]) * Math.min(1, r / Math.max(R, 0.5));
    const p = st.pull * after, cen = Math.min(vt * vt / Math.max(r, 0.8), 250);     // (cen: what keeps it going round, not out)
    let pull = 0;
    if (st.bands) {
      // (its ribbon: where round it the leaf should be at its height, as the ribbons turn; drawn there along its way round)
      const b = Math.floor(KICK[i4 + 2] * st.bands), want = TAU * b / st.bands + st.phase + (st.twist || 0) * (yk * 0.5 + 0.5) + (KICK[i4] - 0.5) * (st.spread || 0.6);
      let e = want - Math.atan2(dz, dx);
      e -= TAU * Math.round(e / TAU);
      pull = clamp(e * r, -4, 4) * 3.0;                              // (gently: a hard pull flings it round too fast, and out)
    }
    const ar = (-cen - 9.0 * (r - R) - 5.0 * vr) * p, at = (3.2 * (spin - vt) + pull) * p, ay = (-6.0 * (pos[i3 + 1] - y) - 3.5 * vy) * p;
    const q = 1 - p;
    SA[0] = ar * ux - at * uz - 1.1 * vx * q;
    SA[2] = ar * uz + at * ux - 1.1 * vz * q;
    SA[1] = ay - (1.1 * vy + 2.2) * q;
  }
  // the leaves move on: held to their places by springs, or flying loose
  const mid = new THREE.Vector3();
  function move(dt) {
    const f = swarm.form, w0 = HOLD * f.grip, loose = change && change.burst;
    const pullK = loose ? 0.5 + 2.2 * smooth(GATHER, CATCH0 + 0.2, change.t) : 0;      // (flung out freely at first, then drawn in)
    if (loose) mid.copy(change.from.core).add(f.core).multiplyScalar(0.5);
    const n = Math.max(1, Math.ceil(dt / (1 / 60))), h = dt / n;
    const sc = script, st = sc && sc.storm;
    for (let i = 0; i < N; i++) {
      const i3 = i * 3;
      if (sc && sc.wait[i]) {
        // (not let go yet: held where it is, unseen; let go, flying off as it was sent, whole at once)
        if (sc.t < sc.rel[i]) continue;
        sc.wait[i] = 0;
        vel[i3] = sc.V[i3]; vel[i3 + 1] = sc.V[i3 + 1]; vel[i3 + 2] = sc.V[i3 + 2];
        size[i] = TZ[i];
      }
      let g = grip[i];
      if (loose) g = grip[i] = smooth(CATCHAT[i], CATCHAT[i] + CATCH, change.t);
      else if (sc) g = grip[i] = !sc.gathering || sc.gt < 0 ? 0 : smooth(sc.catchAt[i], sc.catchAt[i] + GATHER_CATCH, sc.gt);
      const s = stun[i];
      const ge = g * (1 - Math.min(1, s));
      const w = Math.min(HOLD_MAX, w0 * TG[i]) * ge, kk = w * w, cc = 2 * DAMP * w;
      for (let k = 0; k < n; k++) {
        if (st && ge < 0.999) stormPull(i, st, st.after ? smooth(sc.rel[i] + 0.1, sc.rel[i] + st.after, sc.t) : 1);
        for (let c = 0; c < 3; c++) {
          let a = kk * (TP[i3 + c] - pos[i3 + c]) - cc * vel[i3 + c];
          if (ge < 0.999) {
            // loose: whirled round the middle, dragged by the air, drawn back toward it a little, falling a little
            const free = 1 - ge;
            let fa = -1.4 * vel[i3 + c];
            if (st) fa = SA[c];
            else if (loose) {
              const dx = pos[i3] - mid.x, dz = pos[i3 + 2] - mid.z, pk = pullK;
              if (c === 0) fa += -dz * 3.2 - dx * pk;
              else if (c === 2) fa += dx * 3.2 - dz * pk;
              else fa += (mid.y - pos[i3 + 1]) * pk * 0.8 - 1.5;
            } else if (c === 1) fa -= fallen ? 5 : 3;                       // (beaten: it falls a little faster)
            a += fa * free;
          }
          vel[i3 + c] += a * h;
        }
        pos[i3] += vel[i3] * h; pos[i3 + 1] += vel[i3 + 1] * h; pos[i3 + 2] += vel[i3 + 2] * h;
      }
      // held, it never trails its place by more than half a metre
      if (ge > 0.98) {
        const dx = pos[i3] - TP[i3], dy = pos[i3 + 1] - TP[i3 + 1], dz = pos[i3 + 2] - TP[i3 + 2], d = Math.hypot(dx, dy, dz);
        if (d > 0.55) { const k = 0.55 / d; pos[i3] = TP[i3] + dx * k; pos[i3 + 1] = TP[i3 + 1] + dy * k; pos[i3 + 2] = TP[i3 + 2] + dz * k; }
      }
      // (never under the ground)
      const gy = heightAt(pos[i3], pos[i3 + 2]) + 0.05;
      if (pos[i3 + 1] < gy) { pos[i3 + 1] = gy; if (vel[i3 + 1] < 0) vel[i3 + 1] *= -0.3; }
      // (beaten: on the ground it slides to a stop and lies down flat)
      if (fallen) {
        const on = pos[i3 + 1] <= gy + 0.03;
        if (on) { const fr = Math.exp(-7 * dt); vel[i3] *= fr; vel[i3 + 2] *= fr; }
        rest[i] = on && Math.hypot(vel[i3], vel[i3 + 2]) < 0.6 ? Math.min(1, rest[i] + dt * 3) : Math.max(0, rest[i] - dt * 2);
        lay[i] = rest[i] > 0.98 ? lay[i] + dt : 0;
      }
      if (s > 0) stun[i] = Math.max(0, s - dt * 2.4);
    }
  }

  // what is drawn: each leaf's way, between how it flies and how it lies in its place
  function draw(dt) {
    const P = aPos.array, D = aDir.array, S = aSide.array, V = aVol.array, c = corePos, t = clock, zk = Math.min(1, dt * (fallen ? 2.5 : 6));
    for (let i = 0; i < N; i++) {
      const i3 = i * 3, i4 = i * 4, ge = grip[i] * (1 - Math.min(1, stun[i])), fly = 1 - ge;
      P[i4] = pos[i3]; P[i4 + 1] = pos[i3 + 1]; P[i4 + 2] = pos[i3 + 2];
      let dx = TD[i3], dy = TD[i3 + 1], dz = TD[i3 + 2], sx = TS[i3], sy = TS[i3 + 1], sz = TS[i3 + 2];
      let vx = TV[i3], vy = TV[i3 + 1], vz = TV[i3 + 2], ao = TA[i];
      if (fly > 0.001) {
        // flying: it points along its way, tumbling
        const sp = Math.hypot(vel[i3], vel[i3 + 1], vel[i3 + 2]);
        if (sp > 0.6) { fdir[i3] = vel[i3] / sp; fdir[i3 + 1] = vel[i3 + 1] / sp; fdir[i3 + 2] = vel[i3 + 2] / sp; }
        const k = KICK[i4 + 3], a = t * (3 + 5 * k) + k * 40, b = t * (2.3 + 4 * KICK[i4]) + k * 17;
        let fx = fdir[i3] * 0.7 + Math.sin(a) * 0.7, fy = fdir[i3 + 1] * 0.7 + Math.cos(b) * 0.7, fz = fdir[i3 + 2] * 0.7 + Math.sin(a + b) * 0.7;
        const qx = Math.cos(b), qy = Math.sin(a), qz = Math.cos(a - b);
        let ex = fy * qz - fz * qy, ey = fz * qx - fx * qz, ez = fx * qy - fy * qx;
        dx += (fx - dx) * fly; dy += (fy - dy) * fly; dz += (fz - dz) * fly;
        sx += (ex - sx) * fly; sy += (ey - sy) * fly; sz += (ez - sz) * fly;
        const ox = pos[i3] - c.x, oy = pos[i3 + 1] - c.y, oz = pos[i3 + 2] - c.z, ol = Math.hypot(ox, oy, oz) || 1;
        vx += (ox / ol - vx) * fly; vy += (oy / ol - vy) * fly; vz += (oz / ol - vz) * fly;
        ao += (0.12 - ao) * fly;
        const sl = Math.hypot(sx, sy, sz);
        if (sl < 0.05) { sx = -dz; sy = 0.3; sz = dx; }
      }
      if (fallen && rest[i] > 0) {
        // lying on the ground: flat, along the way it last slid, lit as from above; it sinks away a while after it lies
        const r = rest[i];
        let hx = fdir[i3], hz = fdir[i3 + 2];
        const hl = Math.hypot(hx, hz);
        if (hl < 0.2) { const a = KICK[i4 + 3] * 40; hx = Math.cos(a); hz = Math.sin(a); } else { hx /= hl; hz /= hl; }
        dx += (hx - dx) * r; dy -= dy * r; dz += (hz - dz) * r;
        sx += (-hz - sx) * r; sy -= sy * r; sz += (hx - sz) * r;
        vx -= vx * r; vy += (1 - vy) * r; vz -= vz * r;
      }
      // (it lies 1 to 3.4 s once it has settled, then sinks away; none is left 9 s on)
      if (fallen) TZ[i] = lay[i] > 1 + 2.4 * KICK[i4 + 2] || fallen.t > 9 ? 0 : 1;
      P[i4 + 3] = ao;
      D[i4] = dx; D[i4 + 1] = dy; D[i4 + 2] = dz; D[i4 + 3] = fallen ? fly * (1 - rest[i]) : fly;      // (lying, it no longer flutters)
      size[i] += (TZ[i] - size[i]) * zk;
      if (script && script.wait[i]) size[i] = 0;                    // (not let go yet: unseen)
      S[i4] = sx; S[i4 + 1] = sy; S[i4 + 2] = sz; S[i4 + 3] = size[i];
      V[i3] = vx; V[i3 + 1] = vy; V[i3 + 2] = vz;
    }
    aPos.needsUpdate = aDir.needsUpdate = aSide.needsUpdate = aVol.needsUpdate = true;
  }

  swarm.update = (dt, lookAt) => {
    dt = Math.min(dt, 0.05);
    clock += dt;
    if (lookAt) look.copy(lookAt);
    // changing shape: the old one gathers itself; then the new one is called up and the leaves are flung loose
    if (fallen) fallen.t += dt;
    if (pending && !change && !fallen && swarm.form.state !== 'attack') swarm.change(pending);
    if (change) {
      change.t += dt;
      if (!change.burst && change.t >= GATHER) {
        burst();
        change.burst = true;
        swarm.form = change.to;
        const was = change.from;                                       // (it comes up where it stood, facing her as it faced)
        swarm.form.enter({ x: was.place.x, z: was.place.z, yaw: was.heading });
      }
      if (change.t >= CHANGE) { change = null; grip.fill(1); }
    }
    if (script) {
      script.t += dt;
      if (script.gathering) script.gt += dt;
      if (script.gathering && script.gt >= script.last) { script = null; grip.fill(1); }
    }
    swarm.state = change || script ? 'changing' : 'formed';
    if (!fallen) { swarm.form.update(dt, look); targets(); }      // (beaten: its shape is still; its leaves fall)
    kinds();
    move(dt);
    // its heart goes where the form keeps it, on a spring; it shows when the leaves are away from it
    // (formed, it is where the form keeps it; changing, it is carried on a spring from the old heart to the new)
    if (change) {
      const cw = 15;
      coreVel.addScaledVector(swarm.form.core.clone().sub(corePos), cw * cw * dt).multiplyScalar(Math.max(0, 1 - 2 * 0.7 * cw * dt));
      corePos.addScaledVector(coreVel, dt);
    } else { corePos.copy(swarm.form.core); coreVel.set(0, 0, 0); }
    if (script && script.storm && swarm.gathered < 0.5) corePos.copy(script.storm.eye);      // (whirled: lit as round the eye of its storm)
    let looseAll = 0;
    if (change) { const t = change.t; looseAll = t < GATHER ? 0.5 * t / GATHER : 1 - smooth(CATCH0 + CATCH_SPAN * 0.6, CHANGE, t); }
    coreFlash = Math.max(0, coreFlash - dt * 2.2);
    if (script) looseAll = 1 - swarm.gathered;
    const show = !ownHeart ? 0 : fallen ? Math.min(1, coreFlash) : Math.max(swarm.form.coreShow, looseAll, coreFlash);
    coreU.uCore.value.set(corePos.x, corePos.y, corePos.z, 1.3 * (swarm.form.coreSize || 1) + 1.4 * coreFlash);      // (a great shape's heart a bigger glow: form.coreSize)
    coreU.uShow.value = show;
    core.visible = show > 0.01;
    // its eyes: out while it changes, open last as it comes together
    const eyeTo = fallen ? 0 : script ? smooth(0.85, 1, swarm.gathered) : change ? (change.burst ? smooth(CHANGE - 0.3, CHANGE, change.t) : 0) : 1;
    eyeK += (eyeTo - eyeK) * Math.min(1, dt * (eyeTo > eyeK ? 10 : 24));
    const E = swarm.form.eyes;
    for (let i = 0; i < 2; i++) {
      const e = E[i];
      if (e) { eAt.array.set([e.at.x, e.at.y, e.at.z, e.size], i * 4); eLook.array.set([swarm.form.eyeOpen * eyeK * swarm.eyeGain, i === 0 ? 1 : -1], i * 2); }
      else eLook.array.set([0, 1], i * 2);
    }
    eAt.needsUpdate = eLook.needsUpdate = true;
    eyes.visible = E.length > 0 && eyeK > 0.02;
    // where it touches the ground
    const C = swarm.form.contacts, built = fallen ? 1 - smooth(0, 0.5, fallen.t) : script ? swarm.gathered : change ? smooth(CATCH0, CHANGE, change.t) * (change.burst ? 1 : 0) + (change.burst ? 0 : 1 - smooth(0, GATHER, change.t)) : 1;
    for (let i = 0; i < MAXS; i++) {
      const q = C[i];
      if (q) { sSpot.array.set([q.x, heightAt(q.x, q.z) + 0.03, q.z, q.r], i * 4); sDark.array[i] = q.k * built; }
      else sDark.array[i] = 0;
    }
    sSpot.needsUpdate = sDark.needsUpdate = true;
    stir = Math.max(0, stir - dt * 2.5);
    U.uStir.value = stir;
    draw(dt);
    swarm.beat = fallen ? '' : change ? (change.burst ? (change.t < CATCH0 + 0.12 ? 'แตกฝูง!' : 'รวมร่าง → ' + SWARM_FORM_NAMES[swarm.form.name]) : 'รวมพลัง…') : swarm.form.beat;
  };
  swarm.formName = () => swarm.form.name;
  swarm.triangles = () => N * (blade.index.count / 3);
  return swarm;
}
