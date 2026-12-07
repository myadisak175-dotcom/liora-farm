/* ==========================================================================
   vfx-curl-particles.js  —  Houdini POPs / Unreal Niagara 3D Curl-Noise
   Vector-Field Dissolve Particle System (🔥 Embers+Charred Ash & ❄️ Diamond
   Snow+Frost Flakes).

   One job: advect lightweight micro-particles through a real divergence-free
   3D Curl Noise turbulence field (plus thermal buoyancy for fire / gentle
   swirling wind drift for ice) in 1 InstancedMesh draw call per element
   (0 draws when idle), designed to receive continuous emission directly from
   eroding 3D VAT surfaces (`vfx-vat.js`) or impact aftermath zones.

   Public API:
     const curlFx = createVfxCurlParticles({ heightAt, fog, seed });
     vfxRoot.add(curlFx.object);
     curlFx.emitFireDissolve(pos, { radius, height, count, scale, strength, ash });   (ash: 0..1, of them ash flakes)
     curlFx.emitIceDissolve(pos, { radius, height, count, scale, strength });
     curlFx.emitBeads(pos, opts);     thrown beads: the VFX standard's particles (THROWN BEADS, below)
     curlFx.emitPuffs(pos, opts);     cel puffs of smoke: flat, in three greys, rising and thinning away (CEL PUFFS)
     curlFx.update(dt, camera);
     curlFx.setFog({ colour, density });
     curlFx.clear();
     curlFx.warm(renderer);
     curlFx.isActive();
   ========================================================================== */
import * as THREE from 'three';

const TAU = Math.PI * 2;
const MAX_FIRE = 420;
const MAX_ICE = 420;
const MAX_WATER = 420;
const MAX_BEADS = 480;
const MAX_PUFFS = 48;

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fast analytic 3D divergence-free Curl Noise (∇ × ψ) — zero GC allocation, silky vortex eddies!
function evalCurl3(x, y, z, t, out) {
  // Multi-octave trigonometric vector potential ψ = (ψx, ψy, ψz): exact analytic derivatives!
  const k1 = 0.82, k2 = 1.78;
  const x1 = x * k1 + t * 0.55, y1 = y * k1 - t * 0.72, z1 = z * k1 + t * 0.43;
  const x2 = x * k2 - t * 0.91, y2 = y * k2 + t * 0.64, z2 = z * k2 - t * 0.85;

  // dψz/dy - dψy/dz
  const dPz_dy = k1 * Math.cos(y1 + 1.7) * Math.cos(x1 - 0.8) + 0.48 * k2 * Math.cos(y2 - 2.3) * Math.sin(z2 + 1.1);
  const dPy_dz = k1 * Math.cos(z1 - 1.2) * Math.sin(x1 + 2.1) + 0.48 * k2 * Math.cos(z2 + 0.7) * Math.cos(y2 - 1.5);
  // dψx/dz - dψz/dx
  const dPx_dz = k1 * Math.cos(z1 + 2.4) * Math.cos(y1 + 0.5) + 0.48 * k2 * Math.cos(z2 - 1.9) * Math.sin(x2 + 2.6);
  const dPz_dx = -k1 * Math.sin(y1 + 1.7) * Math.sin(x1 - 0.8) + 0.48 * k2 * Math.cos(x2 + 1.4) * Math.cos(y2 - 2.3);
  // dψy/dx - dψx/dy
  const dPy_dx = k1 * Math.sin(z1 - 1.2) * Math.cos(x1 + 2.1) - 0.48 * k2 * Math.sin(x2 - 0.6) * Math.sin(z2 + 0.7);
  const dPx_dy = -k1 * Math.sin(z1 + 2.4) * Math.sin(y1 + 0.5) + 0.48 * k2 * Math.cos(y2 + 2.2) * Math.cos(z2 - 1.9);

  out[0] = dPz_dy - dPy_dz;
  out[1] = dPx_dz - dPz_dx;
  out[2] = dPy_dx - dPx_dy;
}

// ---- Shared Billboard + Velocity-Stretch Vertex Shader (handles both Sparks/Ash & Diamond Snow!)
const CURL_VS = /* glsl */`
attribute vec4 iPos;  // xyz = world pos, w = size
attribute vec4 iVel;  // xyz = velocity, w = roll angle (radians)
attribute vec4 iMeta; // x = ageU (0..1), y = kind (0=spark/diamond, 1=ash/snow), z = seed, w = stretchGain

varying vec2 vUv;
varying float vAge;
varying float vKind;
varying float vSeed;
varying float vSpeed;
varying float vCamDist;

void main() {
  vUv = uv;
  vAge = clamp(iMeta.x, 0.0, 1.0);
  vKind = iMeta.y;
  vSeed = iMeta.z;

  vec3 wp = iPos.xyz;
  float sz = iPos.w;
  vec3 vel = iVel.xyz;
  float spd = length(vel);
  vSpeed = spd;

  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 camF = normalize(cameraPosition - wp);

  // Kind 0 (Ember Spark) stretches cleanly along screen-projected 3D curl velocity when stretchGain > 0;
  // Kind 1 (Ash Flake / Diamond Snowflake) spins smoothly around camera normal!
  vec3 axisX = camR;
  vec3 axisY = camU;
  float sx = sz;
  float sy = sz;

  if (iMeta.w > 0.01 && spd > 0.25) {
    vec3 projV = vel - camF * dot(vel, camF);
    float pl = length(projV);
    if (pl > 0.05) {
      axisY = projV / pl;
      axisX = normalize(cross(axisY, camF));
      float shortEmber = step(iMeta.w, 0.25);
      float sMax = mix(4.2, 1.85, shortEmber);
      float stretch = clamp(1.0 + spd * iMeta.w, 1.0, sMax);
      sx = sz * mix(0.56, 0.74, shortEmber);
      sy = sz * stretch;
    }
  } else {
    float c = cos(iVel.w);
    float s = sin(iVel.w);
    axisX = camR * c - camU * s;
    axisY = camR * s + camU * c;
    // Slight angular aspect ratio for organic tumbling ash flakes
    sx = sz * (1.0 + 0.28 * vKind);
    sy = sz * (1.0 - 0.18 * vKind);
  }

  vec3 corner = wp + axisX * (position.x * sx) + axisY * (position.y * sy);
  vCamDist = length(cameraPosition - corner);
  gl_Position = projectionMatrix * viewMatrix * vec4(corner, 1.0);
}
`;

// ---- 🔥 Fire Dissolve Fragment Shader: Blazing Curl Ember Sparks + Glowing-Rim Charred Ash Flakes
const FIRE_CURL_FS = /* glsl */`
uniform float uT;
uniform vec3 uFog;
uniform float uFogD;

varying vec2 vUv;
varying float vAge;
varying float vKind;
varying float vSeed;
varying float vSpeed;
varying float vCamDist;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float fadeIn  = smoothstep(0.0, 0.08, vAge);
  float fadeOut = 1.0 - smoothstep(0.62, 1.0, vAge);
  float life = fadeIn * fadeOut;

  vec3 col;
  float alpha;

  if (vKind < 0.5) {
    // Kind 0: Velocity-stretched incandescent curl ember spark!
    float core = exp(-r * r * 5.2);
    float halo = smoothstep(1.0, 0.12, r);
    float twinkle = 0.72 + 0.45 * pow(0.5 + 0.5 * sin(uT * 22.0 + vSeed * 37.0 + vAge * 14.0), 3.0);
    float heat = clamp(1.05 - vAge * 0.78, 0.08, 1.0);
    vec3 hotCore = mix(vec3(1.6, 0.25, 0.03), vec3(3.4, 2.2, 0.72), heat);
    vec3 rimCol  = vec3(1.9, 0.52, 0.06);
    col = mix(rimCol, hotCore, core) * twinkle;
    alpha = clamp((halo * 0.78 + core * 0.45) * life, 0.0, 1.0);
  } else {
    // Kind 1: Jagged tumbling charred volcanic ash flake with sizzling orange ember rim!
    float ang = atan(p.y, p.x);
    float jag = 0.78
              + 0.14 * sin(ang * 3.0 + vSeed * 9.1)
              + 0.10 * cos(ang * 5.0 - vSeed * 13.7);
    float edgeDist = jag - r;
    float shape = smoothstep(0.0, 0.14, edgeDist);
    if (shape < 0.01) discard;

    // Hot glowing ember edge that gradually cools into dark smoky cinder as it drifts upward
    float cool = smoothstep(0.10, 0.85, vAge);
    float rimBand = smoothstep(0.28, 0.02, edgeDist) * (1.0 - cool * 0.88);
    float emberSpot = smoothstep(0.42, 0.88, sin(ang * 2.0 + vSeed * 6.3 + uT * 4.0) * 0.5 + 0.5);
    vec3 ashDark = vec3(0.048, 0.040, 0.044);
    vec3 emberRim = mix(vec3(1.85, 0.38, 0.04), vec3(2.95, 1.45, 0.28), emberSpot * (1.0 - cool));
    col = mix(ashDark, emberRim, clamp(rimBand * (0.65 + 0.55 * emberSpot), 0.0, 1.0));
    alpha = shape * life * 0.92;
  }

  if (alpha < 0.015) discard;
  float fogF = 1.0 - exp(-uFogD * uFogD * vCamDist * vCamDist);
  col = mix(col, uFog, clamp(fogF * 0.55, 0.0, 0.70));
  gl_FragColor = vec4(col, alpha);
}
`;

// ---- ❄️ Ice Dissolve Fragment Shader: Sparkling 6-Point Diamond Snowflakes + Shimmering Frost Powder
const ICE_CURL_FS = /* glsl */`
uniform float uT;
uniform vec3 uFog;
uniform float uFogD;

varying vec2 vUv;
varying float vAge;
varying float vKind;
varying float vSeed;
varying float vSpeed;
varying float vCamDist;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float fadeIn  = smoothstep(0.0, 0.10, vAge);
  float fadeOut = 1.0 - smoothstep(0.60, 1.0, vAge);
  float life = fadeIn * fadeOut;

  vec3 col;
  float alpha;

  if (vKind < 0.5) {
    // Kind 0: Delicate AAA 4-point diamond star glint + sharp cut-crystal fleck!
    vec2 ap = abs(p);
    // Razor-thin 4-point specular cross sparkle (hyperbolic diamond star!)
    float rayH = exp(-ap.y * 9.5) * smoothstep(1.0, 0.05, ap.x);
    float rayV = exp(-ap.x * 9.5) * smoothstep(1.0, 0.05, ap.y);
    float crossGlint = max(rayH, rayV);
    // Tiny crisp cut-diamond rhombus facet at center
    float rhomb = smoothstep(0.46, 0.24, ap.x * 1.35 + ap.y * 0.95);
    float core = exp(-r * r * 11.0);
    float shape = max(crossGlint * 0.85, max(rhomb * 0.88, core));
    if (shape < 0.015) discard;

    float glint = pow(0.5 + 0.5 * sin(uT * 16.0 + vSeed * 43.0 + vAge * 11.0), 4.0);
    vec3 iceBase = mix(vec3(0.42, 0.88, 1.12), vec3(1.25, 1.48, 1.65), clamp(core + rhomb * 0.45, 0.0, 1.0));
    col = iceBase + vec3(1.85, 2.25, 2.65) * glint * (0.45 + 0.75 * max(core, crossGlint));
    alpha = clamp(shape * life, 0.0, 1.0);
  } else {
    // Kind 1: Delicate shimmering icy frost-powder stardust mote!
    float soft = smoothstep(0.95, 0.06, r);
    float dotCore = exp(-r * r * 6.5);
    float shimmer = 0.78 + 0.42 * sin(uT * 11.0 + vSeed * 27.0);
    col = mix(vec3(0.52, 0.90, 1.12), vec3(1.25, 1.42, 1.55), dotCore) * shimmer;
    alpha = clamp((soft * 0.52 + dotCore * 0.45) * life, 0.0, 1.0);
  }

  if (alpha < 0.015) discard;
  float fogF = 1.0 - exp(-uFogD * uFogD * vCamDist * vCamDist);
  col = mix(col, uFog, clamp(fogF * 0.55, 0.0, 0.70));
  gl_FragColor = vec4(col, alpha);
}
`;

// ---- 💧 Water Dissolve Fragment Shader: Translucent Iridescent Bubbles + Sparkling Turquoise Droplets
const WATER_CURL_FS = /* glsl */`
uniform float uT;
uniform vec3 uFog;
uniform float uFogD;

varying vec2 vUv;
varying float vAge;
varying float vKind;
varying float vSeed;
varying float vSpeed;
varying float vCamDist;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float fadeIn  = smoothstep(0.0, 0.09, vAge);
  float fadeOut = 1.0 - smoothstep(0.62, 1.0, vAge);
  float life = fadeIn * fadeOut;

  vec3 col;
  float alpha;

  if (vKind < 0.5) {
    // Kind 0: Translucent glossy Studio Ghibli water bubble (crisp aqua rim + top-left specular pearl!)
    float rim = smoothstep(0.45, 0.88, r) * (1.0 - smoothstep(0.88, 1.0, r));
    float body = (1.0 - smoothstep(0.65, 0.98, r)) * 0.24;
    vec2 specP = p - vec2(-0.32, 0.34);
    float specDot = exp(-dot(specP, specP) * 28.0);
    vec2 specP2 = p - vec2(0.28, -0.32);
    float specRefl = exp(-dot(specP2, specP2) * 18.0) * 0.45;
    float irid = 0.5 + 0.5 * sin(vSeed * 19.0 + uT * 5.0 + p.x * 3.0);
    vec3 rimCol = mix(vec3(0.24, 0.96, 1.02), vec3(0.75, 1.08, 1.15), irid);
    col = rimCol * (0.65 + 0.55 * rim) + vec3(1.65, 1.95, 2.05) * specDot + vec3(0.32, 0.98, 0.96) * specRefl;
    alpha = clamp((rim * 0.88 + body + specDot * 0.95) * life, 0.0, 0.96);
  } else {
    // Kind 1: Sparkling sunlit hydro droplet & seafoam star-glint!
    float core = exp(-r * r * 6.5);
    float halo = 1.0 - smoothstep(0.14, 0.95, r);
    float twinkle = 0.78 + 0.45 * pow(0.5 + 0.5 * sin(uT * 18.0 + vSeed * 31.0), 3.0);
    vec3 aqua = mix(vec3(0.14, 0.76, 0.86), vec3(1.35, 1.65, 1.72), core);
    col = aqua * twinkle;
    alpha = clamp((halo * 0.65 + core * 0.55) * life, 0.0, 0.96);
  }

  if (alpha < 0.015) discard;
  float fogF = 1.0 - exp(-uFogD * uFogD * vCamDist * vCamDist);
  col = mix(col, uFog, clamp(fogF * 0.55, 0.0, 0.70));
  gl_FragColor = vec4(col, alpha);
}
`;

// ---- THROWN BEADS (8 Dec 2026: the VFX standard, docs/vfx-style.md section 0, point 3: "force is carried by
// particles"). The water beam's drops (vfx-water-stream.js), for any skill to throw: hard-edged beads with a white
// heart and their element's rim, round at the head and drawn out along their way when fast, thrown and falling,
// shrinking away. No curl noise carries them: they are thrown, and fall. One draw, premultiplied (what a bead covers
// it hides, its rim's glow only adds), as the beam's.
// A look is three colours (heart, rim, the glow round it): the water's are the game's water ramp (assets/water-casts,
// its three lightest steps but one). A new element's beads are a new entry here, its colours asked of her first.
// They are written into the shader as constants: her phone gives a shader's arrays of colours only their red
// (vfx-magic-circle.js found it).
export const BEAD_LOOKS = Object.freeze({
  water: Object.freeze({ id: 0, heart: [0.976, 1.0, 1.0], rim: [0.718, 0.996, 0.996], glow: [0.431, 0.898, 0.922] }),
  // (the fire's: sparks as beads. The cel fire's cream heart, its yellow-orange, its crimson: vfx-fireball.js' celFire)
  fire: Object.freeze({ id: 1, heart: [1.16, 1.08, 0.84], rim: [1.06, 0.62, 0.16], glow: [0.90, 0.24, 0.07] }),
});
const beadVec3 = (c) => `vec3(${c.map((v) => v.toFixed(4)).join(', ')})`;
const BEAD_LOOK_GLSL = Object.values(BEAD_LOOKS).map((L, i, all) => {
  const body = `{ heart = ${beadVec3(L.heart)}; rim = ${beadVec3(L.rim)}; glow = ${beadVec3(L.glow)}; }`;
  return i === all.length - 1 ? (i === 0 ? body : `else ${body}`) : `${i === 0 ? '' : 'else '}if (vLook < ${L.id}.5) ${body}`;
}).join('\n  ');

const BEAD_VS = /* glsl */`
attribute vec4 iPos;  // xyz = world pos, w = size (m; 0: not thrown yet)
attribute vec4 iVel;  // xyz = velocity
attribute vec4 iMeta; // x = ageU (0..1), y = look (BEAD_LOOKS id)

varying vec2 vP;
varying float vK;
varying float vLook;

void main() {
  float u = clamp(iMeta.x, 0.0, 1.0);
  vec4 mv = viewMatrix * vec4(iPos.xyz, 1.0);
  vec3 way = (viewMatrix * vec4(iVel.xyz, 0.0)).xyz;
  float sp = length(way.xy);
  vec2 d = sp > 0.001 ? way.xy / sp : vec2(0.0, 1.0);
  float size = iPos.w * (1.0 - 0.55 * u);
  float longer = 1.0 + min(sp * 0.16, 3.2);                    // (drawn out along its way: a streak while it is fast)
  vec2 q = position.xy * 2.0;
  mv.xy += (d * q.y * longer + vec2(-d.y, d.x) * q.x) * size;
  vP = q;
  vK = step(0.0001, iPos.w) * (1.0 - smoothstep(0.6, 1.0, u));
  vLook = iMeta.y;
  gl_Position = projectionMatrix * mv;
}
`;
const BEAD_FS = /* glsl */`
varying vec2 vP;
varying float vK;
varying float vLook;

void main() {
  vec3 heart, rim, glow;
  ${BEAD_LOOK_GLSL}
  float r = length(vec2(vP.x * (1.0 + 0.5 * (1.0 - vP.y)), vP.y));     // (round at its head, thin behind)
  float body = 1.0 - smoothstep(0.62, 0.78, r);
  vec3 col = mix(heart, rim, smoothstep(0.2, 0.7, r));
  float past = clamp((r - 0.7) / 0.3, 0.0, 1.0);
  vec4 c = vec4(col * body, body);
  c.rgb += glow * (1.0 - body) * (1.0 - past) * 0.35;
  gl_FragColor = clamp(c, 0.0, 1.0) * vK;
}
`;

// ---- CEL PUFFS (8 Dec 2026, the VFX standard's smoke: "smoke flat cel puffs in two or three greys that roll and thin
// away"; of the fireball's burst she chose "ควันการ์ตูนน้อยๆ"). A puff is one square turned to the camera: a lumpy
// round cloud (a middle and four lobes round it, where its seed says), hard-edged, in three flat greys (lit from the
// upper left), that pops out, rises, and is eaten away by hard-cut holes while it shrinks. Never a lit, billowing,
// see-through smoke. A look is its three greys (light, middle, shade), as constants in the shader.
export const PUFF_LOOKS = Object.freeze({
  smoke: Object.freeze({ id: 0, light: [0.82, 0.78, 0.74], mid: [0.58, 0.54, 0.52], shade: [0.37, 0.33, 0.33] }),
});
const PUFF_LOOK_GLSL = Object.values(PUFF_LOOKS).map((L, i, all) => {
  const body = `{ cLight = ${beadVec3(L.light)}; cMid = ${beadVec3(L.mid)}; cShade = ${beadVec3(L.shade)}; }`;
  return i === all.length - 1 ? (i === 0 ? body : `else ${body}`) : `${i === 0 ? '' : 'else '}if (vLook < ${L.id}.5) ${body}`;
}).join('\n  ');
const PUFF_VS = /* glsl */`
attribute vec4 iPos;  // xyz = world pos, w = size (m, its half width; 0: not let out yet)
attribute vec4 iVel;  // (unused)
attribute vec4 iMeta; // x = ageU (0..1), y = look (PUFF_LOOKS id), z = seed

varying vec2 vP;
varying float vAge;
varying float vLook;
varying float vSeed;

void main() {
  float u = clamp(iMeta.x, 0.0, 1.0);
  // it pops out (full size in its first fifth), holds, and is a little smaller at its end
  float pop = 1.0 - (1.0 - min(1.0, u / 0.2)) * (1.0 - min(1.0, u / 0.2));
  float size = iPos.w * (0.45 + 0.55 * pop) * (1.0 - 0.22 * smoothstep(0.5, 1.0, u));
  vec4 mv = viewMatrix * vec4(iPos.xyz, 1.0);
  vec2 q = position.xy * 2.0;
  mv.xy += q * size;
  vP = q;
  vAge = u;
  vLook = iMeta.y;
  vSeed = iMeta.z;
  gl_Position = projectionMatrix * mv;
}
`;
const PUFF_FS = /* glsl */`
varying vec2 vP;
varying float vAge;
varying float vLook;
varying float vSeed;

float pHash(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
float pNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pHash(i), pHash(i + vec2(1.0, 0.0)), f.x), mix(pHash(i + vec2(0.0, 1.0)), pHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// how far inside a lobe a point is (over 0: inside): a lobe at angle a round the puff, r its radius
float lobe(vec2 p, float a, float r) { return r - length(p - vec2(cos(a), sin(a)) * 0.46); }

void main() {
  vec3 cLight, cMid, cShade;
  ${PUFF_LOOK_GLSL}
  float a0 = vSeed * 6.2831853;
  float inside = 0.56 - length(vP);
  inside = max(inside, lobe(vP, a0, 0.34 + 0.08 * fract(vSeed * 7.3)));
  inside = max(inside, lobe(vP, a0 + 1.45, 0.30 + 0.10 * fract(vSeed * 13.7)));
  inside = max(inside, lobe(vP, a0 + 3.05, 0.36 + 0.06 * fract(vSeed * 5.1)));
  inside = max(inside, lobe(vP, a0 + 4.60, 0.28 + 0.10 * fract(vSeed * 3.9)));
  // eaten away from its second half on: holes cut hard through it, growing
  float eat = smoothstep(0.42, 1.0, vAge);
  float keep = pNoise(vP * 2.6 + vSeed * 31.0) * 0.8 + inside * 0.9 - eat * 1.25;
  float aa = fwidth(inside) * 1.2 + 0.006;
  float body = smoothstep(0.0, aa, inside) * step(0.0, keep) * smoothstep(0.0, 0.04, vAge);
  if (body <= 0.01) discard;
  // three flat greys: lit from the upper left, its shade at its lower right and its very edge
  float lit = dot(vP, vec2(-0.50, 0.72)) + inside * 0.9;
  vec3 col = mix(cShade, cMid, smoothstep(0.02, 0.05, lit));
  col = mix(col, cLight, smoothstep(0.50, 0.53, lit));
  gl_FragColor = vec4(col, body);
}
`;

function makeLayer(maxCount, fragShader, sharedUniforms, renderOrder, { vertexShader = CURL_VS, premultiplied = false } = {}) {
  const base = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.attributes.position = base.attributes.position;
  geo.attributes.uv = base.attributes.uv;

  const posBuf = new Float32Array(maxCount * 4);
  const velBuf = new Float32Array(maxCount * 4);
  const metaBuf = new Float32Array(maxCount * 4);
  const posAttr = new THREE.InstancedBufferAttribute(posBuf, 4);
  const velAttr = new THREE.InstancedBufferAttribute(velBuf, 4);
  const metaAttr = new THREE.InstancedBufferAttribute(metaBuf, 4);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  velAttr.setUsage(THREE.DynamicDrawUsage);
  metaAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iPos', posAttr);
  geo.setAttribute('iVel', velAttr);
  geo.setAttribute('iMeta', metaAttr);
  geo.instanceCount = 0;

  const mat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    vertexShader,
    fragmentShader: fragShader,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    ...(premultiplied
      ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }
      : { blending: THREE.NormalBlending }),
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = renderOrder;
  return { mesh, geo, mat, posBuf, velBuf, metaBuf, posAttr, velAttr, metaAttr };
}

export function createVfxCurlParticles({
  heightAt = () => 0,
  fog = { colour: [0.83, 0.86, 0.90], density: 0.011 },
  seed = 20261285,
} = {}) {
  const rng = makeRng(seed);
  const object = new THREE.Group();
  object.name = 'vfx-curl-particles-root';

  const fogCol = fog.colour?.isColor ? fog.colour.clone() : new THREE.Color(...(fog.colour || [0.83, 0.86, 0.90]));
  const sharedUniforms = {
    uT: { value: 0 },
    uFog: { value: fogCol },
    uFogD: { value: fog.density ?? 0.011 },
  };

  const fireLayer  = makeLayer(MAX_FIRE,  FIRE_CURL_FS,  sharedUniforms, 7);
  const iceLayer   = makeLayer(MAX_ICE,   ICE_CURL_FS,   sharedUniforms, 7);
  const waterLayer = makeLayer(MAX_WATER, WATER_CURL_FS, sharedUniforms, 7);
  const beadLayer  = makeLayer(MAX_BEADS, BEAD_FS, {}, 8, { vertexShader: BEAD_VS, premultiplied: true });
  beadLayer.mesh.userData.noGrade = true;
  const puffLayer  = makeLayer(MAX_PUFFS, PUFF_FS, {}, 6, { vertexShader: PUFF_VS });
  puffLayer.mesh.userData.noGrade = true;
  object.add(fireLayer.mesh, iceLayer.mesh, waterLayer.mesh, puffLayer.mesh, beadLayer.mesh);

  const fireList = [];
  const iceList = [];
  const waterList = [];
  const beadList = [];
  const puffList = [];
  const curlTmp = [0, 0, 0];

  // Emit swirling volcanic embers (kind 0) + glowing-rim charred ash flakes (kind 1) rising from eroding Fire VAT!
  function emitFireDissolve(pos, {
    radius = 1.6,
    height = 2.6,
    yBase = 0.25,
    count = 16,
    scale = 1.0,
    strength = 1.0,
    ash = 0.44,          // how many of them are charred ash flakes (0: sparks alone: an aura about her, where ash flakes
                         // hung about her like scraps of black paper)
    stretchGain = null,  // optional override (<= 0.25 produces short forge embers with stretch <= ~2.5, never needles)
    buoyancy = null,     // optional upward buoyancy override so sparks stay near their source
    life = null,         // optional lifetime override (seconds)
  } = {}) {
    const cx = pos[0], cy = pos[1], cz = pos[2];
    for (let i = 0; i < count; i++) {
      if (fireList.length >= MAX_FIRE) fireList.shift();
      const a = rng() * TAU;
      // Distribute along outer eroding mushroom shell & upper crown!
      const shellR = radius * (0.45 + 0.65 * Math.sqrt(rng()));
      const hFrac = Math.pow(rng(), 0.72);
      const px = cx + Math.cos(a) * shellR;
      const py = cy + yBase + hFrac * height;
      const pz = cz + Math.sin(a) * shellR;

      const isAsh = rng() < ash ? 1 : 0; // (44% by default) charred glowing-rim ash flakes, the rest hot swirling ember sparks
      const radOut = (0.55 + rng() * 1.45) * strength;
      const swirl = (rng() < 0.5 ? 1 : -1) * (0.4 + rng() * 0.9);
      const tx = -Math.sin(a), tz = Math.cos(a);

      const sGain = isAsh ? 0.0 : (stretchGain !== null ? stretchGain : 0.46);
      const buoy = buoyancy !== null ? buoyancy : (isAsh ? 1.55 : 2.45) * strength;
      const pLife = life !== null ? life * (0.75 + rng() * 0.50) : (isAsh ? (1.25 + rng() * 0.95) : (0.85 + rng() * 0.80));
      const vyBase = buoyancy !== null
        ? (0.45 + rng() * 0.85) * strength
        : (isAsh ? 1.15 + rng() * 1.65 : 1.75 + rng() * 2.55) * strength;

      fireList.push({
        x: px, y: py, z: pz,
        vx: Math.cos(a) * radOut + tx * swirl,
        vy: vyBase,
        vz: Math.sin(a) * radOut + tz * swirl,
        size: (isAsh ? (0.095 + rng() * 0.115) : (0.055 + rng() * 0.068)) * Math.min(1.4, 0.8 + scale * 0.3),
        rot: rng() * TAU,
        rotV: (rng() - 0.5) * (isAsh ? 5.5 : 2.0),
        age: 0,
        life: pLife,
        kind: isAsh,
        seed: rng(),
        stretchGain: sGain,
        curlGain: (isAsh ? 2.65 : (buoyancy !== null ? 1.85 : 3.45)) * strength,
        buoyancy: buoy,
        drag: isAsh ? 1.35 : (buoyancy !== null ? 1.75 : 1.05),
        cx, cz,
      });
    }
  }

  // Emit sparkling diamond ice crystals (kind 0) + frosty snow motes (kind 1) carried on swirling 3D curl breeze!
  function emitIceDissolve(pos, {
    radius = 2.4,
    height = 1.8,
    yBase = 0.12,
    count = 16,
    scale = 1.0,
    strength = 1.0,
  } = {}) {
    const cx = pos[0], cy = pos[1], cz = pos[2];
    for (let i = 0; i < count; i++) {
      if (iceList.length >= MAX_ICE) iceList.shift();
      const a = rng() * TAU;
      const shellR = radius * Math.pow(rng(), 0.55);
      const px = cx + Math.cos(a) * shellR;
      const py = cy + yBase + Math.pow(rng(), 1.15) * height;
      const pz = cz + Math.sin(a) * shellR;

      const isSnow = rng() < 0.48 ? 1 : 0; // 52% sparkling 6-pt diamond crystals, 48% soft frost powder motes
      const radOut = (0.45 + rng() * 1.35) * strength;
      const tx = -Math.sin(a), tz = Math.cos(a);

      iceList.push({
        x: px, y: py, z: pz,
        vx: Math.cos(a) * radOut + tx * (0.45 + rng() * 0.75) + 0.55, // subtle cool breeze bias
        vy: (isSnow ? 0.35 + rng() * 0.95 : 0.55 + rng() * 1.35) * strength,
        vz: Math.sin(a) * radOut + tz * (0.45 + rng() * 0.75) - 0.25,
        size: (isSnow ? (0.075 + rng() * 0.085) : (0.095 + rng() * 0.095)) * Math.min(1.4, 0.8 + scale * 0.3),
        rot: rng() * TAU,
        rotV: (rng() - 0.5) * (isSnow ? 2.5 : 4.6),
        age: 0,
        life: isSnow ? (1.35 + rng() * 0.95) : (1.10 + rng() * 0.85),
        kind: isSnow,
        seed: rng(),
        stretchGain: 0.0,
        curlGain: (isSnow ? 2.45 : 2.95) * strength,
        buoyancy: (isSnow ? 0.28 : 0.42) * strength, // gentle airy snow lift before drifting on wind!
        drag: isSnow ? 1.55 : 1.25,
        cx, cz,
      });
    }
  }

  // Emit iridescent floating soap/sea bubbles (kind 0) + sunlit turquoise splash droplets (kind 1) from eroding Water VAT!
  function emitWaterDissolve(pos, {
    radius = 2.2,
    height = 2.4,
    yBase = 0.20,
    count = 16,
    scale = 1.0,
    strength = 1.0,
  } = {}) {
    const cx = pos[0], cy = pos[1], cz = pos[2];
    for (let i = 0; i < count; i++) {
      if (waterList.length >= MAX_WATER) waterList.shift();
      const a = rng() * TAU;
      const shellR = radius * (0.35 + 0.72 * Math.sqrt(rng()));
      const hFrac = Math.pow(rng(), 0.78);
      const px = cx + Math.cos(a) * shellR;
      const py = cy + yBase + hFrac * height;
      const pz = cz + Math.sin(a) * shellR;

      const isDroplet = rng() < 0.52 ? 1 : 0; // 48% floating iridescent bubbles, 52% sparkling arcing turquoise droplets
      const radOut = (isDroplet ? (1.15 + rng() * 2.15) : (0.45 + rng() * 1.10)) * strength;
      const swirl = (rng() < 0.5 ? 1 : -1) * (0.45 + rng() * 0.85);
      const tx = -Math.sin(a), tz = Math.cos(a);

      waterList.push({
        x: px, y: py, z: pz,
        vx: Math.cos(a) * radOut + tx * swirl,
        vy: (isDroplet ? (1.65 + rng() * 2.85) : (0.75 + rng() * 1.35)) * strength,
        vz: Math.sin(a) * radOut + tz * swirl,
        size: (isDroplet ? (0.055 + rng() * 0.068) : (0.085 + rng() * 0.115)) * Math.min(1.4, 0.82 + scale * 0.3),
        rot: rng() * TAU,
        rotV: (rng() - 0.5) * (isDroplet ? 2.4 : 1.6),
        age: 0,
        life: isDroplet ? (0.85 + rng() * 0.65) : (1.35 + rng() * 0.95),
        kind: isDroplet,
        seed: rng(),
        stretchGain: isDroplet ? 0.42 : 0.0,
        curlGain: (isDroplet ? 1.45 : 2.75) * strength,
        buoyancy: isDroplet ? -7.2 : (0.95 + rng() * 0.65) * strength, // droplets arc with gravity; bubbles float gently!
        drag: isDroplet ? 0.55 : 1.65,
        cx, cz,
      });
    }
  }

  // Thrown beads (THROWN BEADS, above), `count` of them, thrown out all round from `pos` about `normal` (the way the
  // surface they burst from faces: up, for the ground):
  //   look     a BEAD_LOOKS name ('water')
  //   elev     [from, to] rad above that surface each is thrown (0: along it; 1.57: straight off it)
  //   speed    [from, to] m/s
  //   shell    m from `pos` they start, each on its own way out (0: all from the one place; a dome's radius: off it)
  //   size     [from, to] m (a bead's half width); chunks: so much of them (0..1) big slow ones
  //   life     [from, to] s; one that comes down to the ground is gone there
  //   gravity  m/s² they fall
  //   delay    s from now they are thrown
  //   scale    all of it (speed, size, shell) so many times as big
  function emitBeads(pos, {
    look = 'water', count = 24, normal = [0, 1, 0], elev = [0.15, 1.3], speed = [5, 12], shell = 0,
    size = [0.035, 0.09], life = [0.32, 0.7], chunks = 0.12, gravity = 12, delay = 0, scale = 1,
  } = {}) {
    const L = BEAD_LOOKS[look] || BEAD_LOOKS.water;
    let nx = normal[0], ny = normal[1], nz = normal[2];
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    // two ways along the surface
    let ux = Math.abs(ny) < 0.94 ? -nz : 1, uy = 0, uz = Math.abs(ny) < 0.94 ? nx : 0;
    const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    const lerp = (r) => r[0] + (r[1] - r[0]) * rng();
    for (let i = 0; i < count; i++) {
      if (beadList.length >= MAX_BEADS) beadList.shift();
      const az = rng() * TAU, el = lerp(elev), ce = Math.cos(el), se = Math.sin(el), ca = Math.cos(az), sa = Math.sin(az);
      const dx = (ux * ca + vx * sa) * ce + nx * se, dy = (uy * ca + vy * sa) * ce + ny * se, dz = (uz * ca + vz * sa) * ce + nz * se;
      const chunk = rng() < chunks, sp = lerp(speed) * (chunk ? 0.55 : 1) * scale, from = shell * scale;
      beadList.push({
        x: pos[0] + dx * from + nx * 0.05, y: pos[1] + dy * from + ny * 0.05, z: pos[2] + dz * from + nz * 0.05,
        vx: dx * sp, vy: dy * sp, vz: dz * sp,
        size: (chunk ? size[1] * (1.05 + 0.7 * rng()) : lerp(size)) * Math.sqrt(scale),
        age: -delay, life: lerp(life) + (chunk ? 0.14 : 0), look: L.id, gravity,
      });
    }
  }
  // Cel puffs of smoke (CEL PUFFS, above), `count` of them, let out about `pos`:
  //   look     a PUFF_LOOKS name ('smoke')
  //   size     [from, to] m (a puff's half width)
  //   spread   m about `pos` they are let out within
  //   rise     [from, to] m/s they go up; drift: m/s they go outward at most
  //   life     [from, to] s
  //   delay    [from, to] s from now each is let out (smoke comes after the flame: never in its heart)
  function emitPuffs(pos, {
    look = 'smoke', count = 3, size = [0.3, 0.5], spread = 0.3, rise = [0.9, 1.7], drift = 0.6, life = [0.55, 0.9], delay = [0, 0.1],
  } = {}) {
    const L = PUFF_LOOKS[look] || PUFF_LOOKS.smoke;
    const lerp = (r) => r[0] + (r[1] - r[0]) * rng();
    for (let i = 0; i < count; i++) {
      if (puffList.length >= MAX_PUFFS) puffList.shift();
      const a = rng() * TAU, r = spread * Math.sqrt(rng()), d = drift * rng();
      puffList.push({
        x: pos[0] + Math.cos(a) * r, y: pos[1] + (rng() - 0.3) * spread * 0.6, z: pos[2] + Math.sin(a) * r,
        vx: Math.cos(a) * d, vy: lerp(rise), vz: Math.sin(a) * d,
        size: lerp(size), age: -lerp(delay), life: lerp(life), look: L.id, seed: rng(),
      });
    }
  }
  function stepPuffs(dt) {
    for (let i = puffList.length - 1; i >= 0; i--) {
      const p = puffList[i];
      p.age += dt;
      if (p.age < 0) continue;
      if (p.age >= p.life) { puffList.splice(i, 1); continue; }
      const damp = Math.exp(-1.4 * dt);
      p.vx *= damp; p.vz *= damp; p.vy *= Math.exp(-0.5 * dt);
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
    const n = puffList.length, L = puffLayer;
    L.mesh.visible = n > 0;
    L.geo.instanceCount = n;
    if (n === 0) return;
    for (let i = 0; i < n; i++) {
      const p = puffList[i], o = i * 4;
      L.posBuf[o] = p.x; L.posBuf[o + 1] = p.y; L.posBuf[o + 2] = p.z; L.posBuf[o + 3] = p.age < 0 ? 0 : p.size;
      L.velBuf[o] = 0; L.velBuf[o + 1] = 0; L.velBuf[o + 2] = 0; L.velBuf[o + 3] = 0;
      L.metaBuf[o] = Math.max(0, p.age) / p.life; L.metaBuf[o + 1] = p.look; L.metaBuf[o + 2] = p.seed; L.metaBuf[o + 3] = 0;
    }
    L.posAttr.needsUpdate = true; L.velAttr.needsUpdate = true; L.metaAttr.needsUpdate = true;
  }
  function stepBeads(dt) {
    for (let i = beadList.length - 1; i >= 0; i--) {
      const p = beadList[i];
      p.age += dt;
      if (p.age < 0) continue;                                   // (not thrown yet)
      if (p.age >= p.life) { beadList.splice(i, 1); continue; }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.vy < 0 && p.y < heightAt(p.x, p.z) + 0.02) p.life = Math.min(p.life, p.age + 0.05);      // (come down: gone there)
    }
    const n = beadList.length, L = beadLayer;
    L.mesh.visible = n > 0;
    L.geo.instanceCount = n;
    if (n === 0) return;
    for (let i = 0; i < n; i++) {
      const p = beadList[i], o = i * 4;
      L.posBuf[o] = p.x; L.posBuf[o + 1] = p.y; L.posBuf[o + 2] = p.z; L.posBuf[o + 3] = p.age < 0 ? 0 : p.size;
      L.velBuf[o] = p.vx; L.velBuf[o + 1] = p.vy; L.velBuf[o + 2] = p.vz; L.velBuf[o + 3] = 0;
      L.metaBuf[o] = Math.max(0, p.age) / p.life; L.metaBuf[o + 1] = p.look; L.metaBuf[o + 2] = 0; L.metaBuf[o + 3] = 0;
    }
    L.posAttr.needsUpdate = true; L.velAttr.needsUpdate = true; L.metaAttr.needsUpdate = true;
  }

  // mode: 0 = fire, 1 = ice, 2 = water
  function stepList(list, layer, dt, t, mode) {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.age += dt;
      if (p.age >= p.life) {
        list.splice(i, 1);
        continue;
      }

      // Evaluate true 3D divergence-free Curl Noise at particle position!
      evalCurl3(p.x, p.y, p.z, t, curlTmp);

      // Add gentle convective spiral around the impact column center
      const dx = p.x - p.cx, dz = p.z - p.cz;
      const d = Math.hypot(dx, dz) + 0.35;
      const swirlF = mode === 0 ? 0.85 : (mode === 2 ? 0.72 : 0.65);
      const sx = (-dz / d) * swirlF;
      const sz = (dx / d) * swirlF;
      const windX = mode === 1 ? 0.45 : 0.0;

      const damp = Math.exp(-p.drag * dt);
      p.vx = p.vx * damp + (curlTmp[0] * p.curlGain + sx + windX) * dt;
      p.vy = p.vy * damp + (curlTmp[1] * p.curlGain * 0.75 + p.buoyancy) * dt;
      p.vz = p.vz * damp + (curlTmp[2] * p.curlGain + sz) * dt;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rot += p.rotV * dt;

      const gy = heightAt(p.x, p.z) + 0.04;
      if (p.y < gy) {
        p.y = gy;
        if (mode === 2 && p.kind > 0.5) {
          // Droplets splash & skim lightly on landing!
          p.vy = Math.abs(p.vy) * 0.28 + 0.45;
          p.vx *= 0.65;
          p.vz *= 0.65;
        } else {
          p.vy = Math.abs(p.vy) * 0.35 + 0.25;
        }
      }
    }

    const n = list.length;
    layer.mesh.visible = n > 0;
    layer.geo.instanceCount = n;
    if (n === 0) return;

    for (let i = 0; i < n; i++) {
      const p = list[i];
      const o = i * 4;
      layer.posBuf[o]     = p.x;
      layer.posBuf[o + 1] = p.y;
      layer.posBuf[o + 2] = p.z;
      layer.posBuf[o + 3] = p.size;

      layer.velBuf[o]     = p.vx;
      layer.velBuf[o + 1] = p.vy;
      layer.velBuf[o + 2] = p.vz;
      layer.velBuf[o + 3] = p.rot;

      layer.metaBuf[o]     = p.age / p.life;
      layer.metaBuf[o + 1] = p.kind;
      layer.metaBuf[o + 2] = p.seed;
      layer.metaBuf[o + 3] = p.stretchGain;
    }
    layer.posAttr.needsUpdate = true;
    layer.velAttr.needsUpdate = true;
    layer.metaAttr.needsUpdate = true;
  }

  function update(dt) {
    const t = sharedUniforms.uT.value + dt;
    sharedUniforms.uT.value = t;
    stepList(fireList,  fireLayer,  dt, t, 0);
    stepList(iceList,   iceLayer,   dt, t, 1);
    stepList(waterList, waterLayer, dt, t, 2);
    stepBeads(dt);
    stepPuffs(dt);
  }

  function setFog({ colour, density } = {}) {
    if (colour) {
      if (colour.isColor) fogCol.copy(colour);
      else fogCol.setRGB(colour[0], colour[1], colour[2]);
    }
    if (density !== undefined) sharedUniforms.uFogD.value = density;
  }

  function clear() {
    fireList.length = 0;
    iceList.length = 0;
    waterList.length = 0;
    beadList.length = 0;
    beadLayer.mesh.visible = false;  beadLayer.geo.instanceCount = 0;
    puffList.length = 0;
    puffLayer.mesh.visible = false;  puffLayer.geo.instanceCount = 0;
    fireLayer.mesh.visible = false;  fireLayer.geo.instanceCount = 0;
    iceLayer.mesh.visible = false;   iceLayer.geo.instanceCount = 0;
    waterLayer.mesh.visible = false; waterLayer.geo.instanceCount = 0;
  }

  function warm(renderer) {
    if (!renderer) return;
    const tmpScene = new THREE.Scene();
    const tmpCam = new THREE.PerspectiveCamera(45, 1, 0.1, 20);
    tmpCam.position.set(0, 1, 4);
    const meshes = [fireLayer.mesh, iceLayer.mesh, waterLayer.mesh, beadLayer.mesh, puffLayer.mesh];
    const vis = meshes.map((m) => m.visible);
    for (const m of meshes) { m.visible = true; tmpScene.add(m); }
    renderer.compile(tmpScene, tmpCam);
    for (let i = 0; i < meshes.length; i++) {
      meshes[i].visible = vis[i];
      object.add(meshes[i]);
    }
  }

  return {
    object,
    emitFireDissolve,
    emitIceDissolve,
    emitWaterDissolve,
    emitBeads,
    emitPuffs,
    update,
    setFog,
    clear,
    warm,
    isActive: () => fireList.length > 0 || iceList.length > 0 || waterList.length > 0 || beadList.length > 0 || puffList.length > 0,
  };
}
