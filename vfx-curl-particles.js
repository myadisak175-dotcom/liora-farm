/* ==========================================================================
   vfx-curl-particles.js  —  Houdini POPs / Unreal Niagara 3D Curl-Noise
   & Ballistic Droplet Particle System (🔥 Embers+Charred Ash, ❄️ Diamond
   Snow+Frost Flakes, 💧 Ocean-Periwinkle Hydro-Mist/Glints, Glossy 3D
   Pinching Droplets, Niagara Chunk Ribbons & Ground Micro-Ripples).

   One job: advect lightweight micro-particles through a real divergence-free
   3D Curl Noise turbulence field plus ballistic water droplets/globules that
   pinch & break up under surface tension, pull optional Niagara fluid trails,
   and emit ground-collision ripples + rebound splashes on terrain impact
   (1 InstancedMesh draw call per active layer, 0 draws when idle).

   Public API:
     const curlFx = createVfxCurlParticles({ heightAt, fog, seed, ribbons });
     vfxRoot.add(curlFx.object);
     curlFx.emitFireDissolve(pos, { radius, height, count, scale, strength, ash });
     curlFx.emitIceDissolve(pos, { radius, height, count, scale, strength });
     curlFx.emitWaterDissolve(pos, { radius, height, yBase, count, scale, strength, dir, spread, speed });
     curlFx.emitWaterChunks(pos, opts);   hero ballistic water globules pulling 'waterFluid' ribbons
     curlFx.emitBeads(pos, opts);         thrown droplets/shards with water ground-collision bounce & ripples
     curlFx.emitRipple(pos, opts);        ground water micro-splash concentric ripple ring
     curlFx.setDepth(tex, near, far, w, h);  Soft Particles (DepthFade) for Water Curl mist & glints
     curlFx.update(dt, camera);
     curlFx.setFog({ colour, density });
     curlFx.clear();
     curlFx.warm(renderer);
     curlFx.isActive();
     curlFx.isWaterSoftActive();
   ========================================================================== */
import * as THREE from 'three';

const TAU = Math.PI * 2;
const MAX_FIRE = 420;
const MAX_ICE = 420;
const MAX_WATER = 560;
const MAX_BEADS = 640;
const MAX_RIPPLES = 144;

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

// ---- Shared Billboard + Velocity-Stretch Vertex Shader (handles Sparks/Ash, Diamond Snow & Hydro-Mist/Glints!)
const CURL_VS = /* glsl */`
attribute vec4 iPos;  // xyz = world pos, w = size
attribute vec4 iVel;  // xyz = velocity, w = roll angle (radians)
attribute vec4 iMeta; // x = ageU (0..1), y = kind, z = seed, w = stretchGain

varying vec2 vUv;
varying float vAge;
varying float vKind;
varying float vSeed;
varying float vSpeed;
varying float vCamDist;
varying float vViewZ;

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

  // Velocity-aligned stretch when stretchGain > 0; otherwise camera-facing billboard spin!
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
    // Slight angular aspect ratio for kind 1 clouds/flakes; 1:1 symmetric for kind 0 glints
    float k1 = step(0.5, vKind) * (1.0 - step(1.5, vKind));
    sx = sz * (1.0 + 0.28 * k1);
    sy = sz * (1.0 - 0.18 * k1);
  }

  vec3 corner = wp + axisX * (position.x * sx) + axisY * (position.y * sy);
  vec4 mvCorner = viewMatrix * vec4(corner, 1.0);
  vCamDist = length(cameraPosition - corner);
  vViewZ = -mvCorner.z;
  gl_Position = projectionMatrix * mvCorner;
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

// ---- 💧 Water Niagara Dissolve Fragment Shader: Atomized 3D Curl Hydro-Spray + Sunlit 4-Point Hydro-Glints + DepthFade
const WATER_CURL_FS = /* glsl */`
uniform float uT;
uniform vec3 uFog;
uniform float uFogD;
uniform sampler2D uDepthTex;
uniform float uHasDepth;
uniform float uCamNear;
uniform float uCamFar;
uniform vec2 uRes;

varying vec2 vUv;
varying float vAge;
varying float vKind;
varying float vSeed;
varying float vSpeed;
varying float vCamDist;
varying float vViewZ;

float wHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x),
    mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float wFbm2(vec2 p) {
  return wNoise(p) * 0.65 + wNoise(p * 2.13 + vec2(3.7, -2.4)) * 0.35;
}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 0.96) discard;
  float fadeIn  = smoothstep(0.0, 0.10, vAge);
  float fadeOut = 1.0 - smoothstep(0.55, 1.0, vAge);
  float life = fadeIn * fadeOut;
  if (life <= 0.005) discard;

  // Unreal Soft Particles (DepthFade)
  float soft = 1.0;
  if (uHasDepth > 0.5) {
    float rawD = texture2D(uDepthTex, gl_FragCoord.xy / max(uRes, vec2(1.0))).r;
    if (rawD < 0.9999) {
      float zNdc = rawD * 2.0 - 1.0;
      float sceneZ = (2.0 * uCamNear * uCamFar) / max(1e-4, uCamFar + uCamNear - zNdc * (uCamFar - uCamNear));
      soft = smoothstep(0.0, 0.45, sceneZ - vViewZ);
    }
  }

  vec3 cAzure = vec3(0.28, 0.66, 1.16);
  vec3 cPeri  = vec3(0.62, 0.58, 1.32);
  vec3 cSun   = vec3(1.44, 1.52, 1.70);

  vec3 col;
  float alpha;

  if (vKind < 0.5) {
    // Kind 0: Crisp sunlit 4-point diamond/star hydro-glint w/ inner rhombus core (no hollow bubble rings!)
    vec2 ap = abs(p);
    float rayH = exp(-ap.y * 8.2) * (1.0 - smoothstep(0.06, 0.94, ap.x));
    float rayV = exp(-ap.x * 8.2) * (1.0 - smoothstep(0.06, 0.94, ap.y));
    float crossGlint = max(rayH, rayV);
    float rhomb = 1.0 - smoothstep(0.18, 0.44, ap.x + ap.y);
    float core = exp(-r * r * 10.5);
    float halo = (1.0 - smoothstep(0.10, 0.72, r)) * 0.28;
    float shape = max(crossGlint * 0.94, max(rhomb * 0.92, max(core, halo)));
    if (shape < 0.015) discard;

    float glint = pow(max(1e-4, 0.5 + 0.5 * sin(uT * 17.0 + vSeed * 43.0 + vAge * 10.0)), 3.0);
    vec3 prism = mix(cAzure, cPeri, 0.5 + 0.5 * sin(vSeed * 19.0 + p.x * 2.5));
    col = mix(prism, cSun, clamp(core * 0.92 + rhomb * 0.65 + crossGlint * 0.62, 0.0, 1.0)) * (0.54 + 0.66 * glint);
    alpha = clamp(shape * life * mix(0.50, 1.0, soft), 0.0, 0.96);
  } else if (vKind < 1.5) {
    // Kind 1: Luminous Multi-Octave Curl-Noise Hydro-Spray Wisps (crisp sunlit mist wisps, never soft cotton spheres)
    vec2 q = vec2(p.x, p.y * 1.32);
    vec2 nUv = q * 3.15 + vec2(vSeed * 17.3 + uT * 0.85, vSeed * 9.1 - uT * 0.55);
    float n1 = wFbm2(nUv);
    float n2 = wFbm2(nUv * 2.15 - vec2(uT * 0.42, -uT * 0.30));
    float streak = n1 * 0.62 + n2 * 0.38;
    float quadMask = 1.0 - smoothstep(0.28, 0.82, length(q));
    float erodeLo = clamp(0.24 + vAge * 0.60, 0.0, 0.84);
    float erode = smoothstep(erodeLo, erodeLo + 0.22, streak * 0.86 + (1.0 - r) * 0.32);
    float fadeOutM = 1.0 - smoothstep(0.36, 0.90, vAge);
    float lifeM = fadeIn * fadeOutM;
    float wisp = quadMask * erode;
    if (wisp < 0.025) discard;

    float litTop = smoothstep(-0.35, 0.65, p.y * 0.65 - p.x * 0.40 + (n2 - 0.5) * 0.68);
    vec3 sprayBase = mix(vec3(0.34, 0.72, 1.18), vec3(0.62, 0.58, 1.32), 0.38 + 0.38 * sin(vSeed * 13.0 + n1 * 5.0));
    col = mix(sprayBase, vec3(1.18, 1.28, 1.46), clamp(litTop * 0.56 + n2 * 0.24, 0.0, 0.88));
    alpha = clamp(wisp * lifeM * soft * 0.34, 0.0, 0.34);
  } else {
    // Kind 2: Velocity-stretched glossy fine micro-spray needle along curl vector field
    float rMicro = length(vec2(p.x * (1.0 + 0.45 * (1.0 - p.y)), p.y));
    float body = 1.0 - smoothstep(0.56, 0.88, rMicro);
    if (body < 0.015) discard;
    vec2 specP = p - vec2(-0.22, 0.26);
    float spec = exp(-dot(specP, specP) * 15.0);
    col = mix(cAzure, cPeri, smoothstep(0.30, 0.76, rMicro) * 0.65) + cSun * spec * 1.05;
    alpha = clamp(body * life * soft * 0.92, 0.0, 0.94);
  }

  if (alpha < 0.015) discard;
  float fogF = 1.0 - exp(-uFogD * uFogD * vCamDist * vCamDist);
  col = mix(col, uFog, clamp(fogF * 0.50, 0.0, 0.65));
  gl_FragColor = vec4(col, alpha);
}
`;

// ---- THROWN BEADS (8 Dec 2026: the VFX standard, docs/vfx-style.md section 0, point 3: "force is carried by
// particles"). Glossy 3D ocean-periwinkle water droplets with surface-tension necking pinch, trailing satellite
// breakup & crisp sunlight specular (BEAD_LOOKS.water), plus crystal frost shards (BEAD_LOOKS.frost).
// One draw, premultiplied (what a bead covers it hides, its rim's glow only adds).
export const BEAD_LOOKS = Object.freeze({
  water: Object.freeze({ id: 0, heart: [0.96, 0.99, 1.0], rim: [0.28, 0.62, 1.04], glow: [0.54, 0.50, 1.14] }),
  frost: Object.freeze({ id: 1, heart: [0.94, 0.99, 1.0], rim: [0.34, 0.84, 1.0], glow: [0.22, 0.46, 0.95] }),
});
const beadVec3 = (c) => `vec3(${c.map((v) => v.toFixed(4)).join(', ')})`;
const BEAD_LOOK_GLSL = Object.values(BEAD_LOOKS).map((L, i, all) => {
  const body = `{ heart = ${beadVec3(L.heart)}; rim = ${beadVec3(L.rim)}; glow = ${beadVec3(L.glow)}; }`;
  return i === all.length - 1 ? (i === 0 ? body : `else ${body}`) : `${i === 0 ? '' : 'else '}if (vLook < ${L.id}.5) ${body}`;
}).join('\n  ');

const BEAD_VS = /* glsl */`
attribute vec4 iPos;  // xyz = world pos, w = size (m; 0: not thrown yet)
attribute vec4 iVel;  // xyz = velocity
attribute vec4 iMeta; // x = ageU (0..1), y = look (BEAD_LOOKS id), z = seed

varying vec2 vP;
varying float vK;
varying float vLook;
varying float vStretch;
varying float vSeed;

void main() {
  float u = clamp(iMeta.x, 0.0, 1.0);
  vec4 mv = viewMatrix * vec4(iPos.xyz, 1.0);
  vec3 way = (viewMatrix * vec4(iVel.xyz, 0.0)).xyz;
  float sp = length(way.xy);
  vec2 d = sp > 0.001 ? way.xy / sp : vec2(0.0, 1.0);
  float size = iPos.w * (1.0 - 0.52 * u);
  float longer = 1.0 + min(sp * 0.17, 3.4);
  vec2 q = position.xy * 2.0;
  mv.xy += (d * q.y * longer + vec2(-d.y, d.x) * q.x) * size;
  vP = q;
  vK = step(0.0001, iPos.w) * (1.0 - smoothstep(0.62, 1.0, u));
  vLook = iMeta.y;
  vStretch = clamp((longer - 1.0) / 3.4, 0.0, 1.0);
  vSeed = iMeta.z;
  gl_Position = projectionMatrix * mv;
}
`;
const BEAD_FS = /* glsl */`
varying vec2 vP;
varying float vK;
varying float vLook;
varying float vStretch;
varying float vSeed;

void main() {
  vec3 heart, rim, glow;
  ${BEAD_LOOK_GLSL}
  if (vLook < 0.5) {
    // Houdini FLIP / Niagara Water: surface-tension waist pinch + trailing satellite droplet + 3D wet specular!
    float pyPinch = (vP.y + 0.24) * 2.8;
    float pinch = 1.0 + vStretch * 0.78 * exp(-pyPinch * pyPinch);
    float rHead = length(vec2(vP.x * (1.0 + 0.48 * (1.0 - vP.y)) * pinch, (vP.y - 0.10) * 1.08));
    float bodyHead = 1.0 - smoothstep(0.54, 0.72, rHead);

    float satMask = smoothstep(0.22, 0.62, vStretch);
    vec2 satUv = vec2(vP.x * 2.35 + sin(vSeed * 19.0) * 0.12, (vP.y + 0.62) * 3.10);
    float rSat = length(satUv);
    float satGuard = 1.0 - smoothstep(0.84, 0.96, max(abs(vP.x), abs(vP.y)));
    float bodySat = (1.0 - smoothstep(0.54, 0.80, rSat)) * satMask * satGuard;

    float body = max(bodyHead, bodySat * 0.92);
    float rEff = bodySat > bodyHead ? rSat : rHead;
    float glowHalo = (1.0 - smoothstep(0.54, 0.92, rHead)) * (1.0 - bodyHead) * 0.34;
    if (body <= 0.006 && glowHalo <= 0.004) discard;

    vec2 nxy = clamp(vec2(vP.x * 1.22, (vP.y - 0.14) * 1.22), -0.92, 0.92);
    float nz = sqrt(max(0.05, 1.0 - dot(nxy, nxy)));
    vec3 N = normalize(vec3(nxy, nz));
    vec3 H = normalize(normalize(vec3(-0.42, 0.68, 0.60)) + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(1e-4, dot(N, H)), 24.0);
    float fresnel = pow(max(1e-4, clamp(1.0 - nz, 0.0, 1.0)), 2.2);
    vec2 scatP = vP - vec2(0.18, -0.22);
    float caustic = exp(-dot(scatP, scatP) * 4.8) * 0.58;

    vec3 deepBlue = vec3(0.048, 0.26, 0.68);
    vec3 col = mix(heart * 0.96, rim, smoothstep(0.10, 0.44, rEff));
    col = mix(col, deepBlue, smoothstep(0.46, 0.80, rEff) * 0.36);
    col += mix(rim, glow, 0.50) * caustic * bodyHead;
    col = mix(col, glow * 1.18, clamp(fresnel * 0.76, 0.0, 0.82));
    col += vec3(1.42, 1.50, 1.68) * spec * (0.95 + 0.42 * bodyHead);

    vec4 c = vec4(min(col * body + glow * glowHalo, vec3(1.50)), body);
    gl_FragColor = c * vK;
    return;
  }
  float rFrost = abs(vP.x) * (1.28 + 0.52 * (1.0 - vP.y)) * 0.92 + abs(vP.y) * 0.72;
  float body = 1.0 - smoothstep(0.62, 0.78, rFrost);
  vec3 col = mix(heart, rim, smoothstep(0.2, 0.7, rFrost));
  float past = clamp((rFrost - 0.7) / 0.3, 0.0, 1.0);
  vec4 c = vec4(col * body, body);
  c.rgb += glow * (1.0 - body) * (1.0 - past) * 0.38;
  gl_FragColor = clamp(c, 0.0, 1.0) * vK;
}
`;

// ---- Niagara Ground-Collision Concentric Splash Micro-Ripples (0 draws idle, 1 draw active, premultiplied)
const RIPPLE_VS = /* glsl */`
attribute vec4 iPos;  // xyz = ground pos, w = r0 (m)
attribute vec4 iVel;  // x = r1 (m), y = alpha, z = seed
attribute vec4 iMeta; // x = ageU (0..1)

varying vec2 vP;
varying float vAge;
varying float vAlpha;
varying float vSeed;

void main() {
  float u = clamp(iMeta.x, 0.0, 1.0);
  float on = step(0.0, iMeta.x) * step(u, 1.0);
  float ease = 1.0 - pow(max(1e-4, 1.0 - u), 2.4);
  float rad = mix(iPos.w, iVel.x, ease) * on;
  vec3 wp = iPos.xyz + vec3(position.x * (rad * 2.0), 0.0, position.z * (rad * 2.0));
  vP = position.xz * 2.0;
  vAge = u;
  vAlpha = iVel.y * on;
  vSeed = iVel.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
const RIPPLE_FS = /* glsl */`
varying vec2 vP;
varying float vAge;
varying float vAlpha;
varying float vSeed;

void main() {
  float r = length(vP);
  if (r > 0.96 || vAlpha <= 0.005) discard;
  float ang = atan(vP.y, vP.x);
  float waveR = r + 0.028 * sin(ang * 5.0 + vSeed * 23.0 + vAge * 4.5);

  float centerPop = exp(-r * r * 18.0) * (1.0 - smoothstep(0.05, 0.22, vAge)) * 0.72;
  float thin = mix(11.5, 19.0, vAge);
  float d1 = (waveR - 0.80) * thin;
  float ring1 = exp(-d1 * d1);
  float d2 = (waveR - 0.46) * (thin * 1.12);
  float ring2 = exp(-d2 * d2) * (1.0 - smoothstep(0.16, 0.84, vAge)) * 0.44;

  float breakup = smoothstep(
    0.28 + vAge * 0.34,
    0.72 + vAge * 0.24,
    0.50 + 0.34 * sin(ang * 3.0 + vSeed * 19.0) + 0.24 * cos(ang * 5.0 - vSeed * 13.0)
  );
  float arcMod = 0.14 + 0.86 * breakup;
  float quadGuard = 1.0 - smoothstep(0.84, 0.96, r);
  float fade = smoothstep(0.0, 0.06, vAge) * (1.0 - smoothstep(0.36, 1.0, vAge));

  float ringMask = max(centerPop, max(ring1, ring2) * arcMod) * quadGuard;
  float al = clamp(ringMask * fade * vAlpha * 0.78, 0.0, 0.68);
  if (al <= 0.008) discard;

  float specArc = pow(max(1e-4, 0.5 + 0.5 * cos(ang - 2.2 + vSeed * 0.6)), 7.5);
  vec3 cDeep  = vec3(0.05, 0.24, 0.62);
  vec3 cAzure = vec3(0.24, 0.62, 1.16);
  vec3 cPeri  = vec3(0.58, 0.54, 1.28);
  vec3 cCrest = vec3(1.18, 1.32, 1.54);

  vec3 col = mix(cDeep, cAzure, smoothstep(0.18, 0.68, ring1 + ring2 * 0.6 + centerPop));
  col = mix(col, cPeri, 0.36 + 0.32 * sin(ang * 2.0 + vSeed * 11.0));
  col = mix(col, cCrest, clamp(ring1 * (0.20 + 0.76 * specArc) + centerPop * 0.70, 0.0, 0.86));
  gl_FragColor = vec4(min(col * al, vec3(1.18)), al);
}
`;

function makeLayer(maxCount, fragShader, sharedUniforms, renderOrder, { vertexShader = CURL_VS, premultiplied = false, horizontal = false } = {}) {
  const base = new THREE.PlaneGeometry(1, 1);
  if (horizontal) base.rotateX(-Math.PI / 2);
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
  ribbons = null,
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
  const waterUniforms = {
    ...sharedUniforms,
    uDepthTex: { value: null },
    uHasDepth: { value: 0 },
    uCamNear: { value: 0.15 },
    uCamFar: { value: 260 },
    uRes: { value: new THREE.Vector2(1, 1) },
  };

  const fireLayer   = makeLayer(MAX_FIRE,    FIRE_CURL_FS,  sharedUniforms, 7);
  const iceLayer    = makeLayer(MAX_ICE,     ICE_CURL_FS,   sharedUniforms, 7);
  const waterLayer  = makeLayer(MAX_WATER,   WATER_CURL_FS, waterUniforms,  7);
  const rippleLayer = makeLayer(MAX_RIPPLES, RIPPLE_FS,     {},             6, { vertexShader: RIPPLE_VS, premultiplied: true, horizontal: true });
  const beadLayer   = makeLayer(MAX_BEADS,   BEAD_FS,       {},             8, { vertexShader: BEAD_VS,   premultiplied: true });
  rippleLayer.mesh.userData.noGrade = true;
  beadLayer.mesh.userData.noGrade = true;
  object.add(fireLayer.mesh, iceLayer.mesh, waterLayer.mesh, rippleLayer.mesh, beadLayer.mesh);

  const fireList = [];
  const iceList = [];
  const waterList = [];
  const beadList = [];
  const rippleList = [];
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
    toward = null,       // optional [x, y, z] suction target (for maelstrom / charge vortex pull)
    pull = 0,            // inward acceleration magnitude toward `toward`
    swirlDir = 0,        // optional coherent swirl sign (+1 or -1; 0 = random per particle)
  } = {}) {
    const cx = pos[0], cy = pos[1], cz = pos[2];
    const hasPull = !!(toward && pull > 0);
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
      const sSign = swirlDir || (rng() < 0.5 ? 1 : -1);
      const swirl = sSign * (0.4 + rng() * 0.9);
      const tx = -Math.sin(a), tz = Math.cos(a);

      const sGain = isAsh ? 0.0 : (stretchGain !== null ? stretchGain : 0.46);
      const buoy = buoyancy !== null ? buoyancy : (isAsh ? 1.55 : 2.45) * strength;
      const pLife = life !== null ? life * (0.75 + rng() * 0.50) : (isAsh ? (1.25 + rng() * 0.95) : (0.85 + rng() * 0.80));
      const vyBase = buoyancy !== null
        ? (0.45 + rng() * 0.85) * strength
        : (isAsh ? 1.15 + rng() * 1.65 : 1.75 + rng() * 2.55) * strength;

      let vx0 = Math.cos(a) * radOut + tx * swirl;
      let vy0 = vyBase;
      let vz0 = Math.sin(a) * radOut + tz * swirl;
      if (hasPull) {
        const ix = toward[0] - px, iy = toward[1] - py, iz = toward[2] - pz;
        const id = Math.hypot(ix, iy, iz) || 1;
        const radSpd = (0.35 + rng() * 0.65) * Math.min(2.6, pull * 0.25);
        const swSpd = sSign * (1.1 + rng() * 1.35) * strength;
        vx0 = (ix / id) * radSpd + tx * swSpd;
        vy0 = (iy / id) * radSpd + (0.15 + rng() * 0.40) * strength;
        vz0 = (iz / id) * radSpd + tz * swSpd;
      }

      fireList.push({
        x: px, y: py, z: pz,
        vx: vx0,
        vy: vy0,
        vz: vz0,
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
        drag: hasPull ? 1.35 : (isAsh ? 1.35 : (buoyancy !== null ? 1.75 : 1.05)),
        cx, cz,
        tx: hasPull ? toward[0] : 0,
        ty: hasPull ? toward[1] : 0,
        tz: hasPull ? toward[2] : 0,
        pull: hasPull ? pull : 0,
        swirlSign: sSign,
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

  function pushBeadSafe(item) {
    if (beadList.length >= MAX_BEADS) {
      const ev = beadList.shift();
      if (ev && ev.ribbonId >= 0 && ribbons) ribbons.end(ev.ribbonId);
    }
    beadList.push(item);
  }

  // Emit ground water concentric splash micro-ripple ring at terrain height
  function emitRipple(pos, { r0 = 0.08, r1 = 0.48, life = 0.38, alpha = 0.78, delay = 0 } = {}) {
    if (rippleList.length >= MAX_RIPPLES) rippleList.shift();
    const x = pos[0], z = pos[2];
    const gy = heightAt(x, z) + 0.035;
    rippleList.push({ x, y: gy, z, r0, r1, alpha, seed: rng(), age: -delay, life });
  }

  // Emit 3D Curl-Noise atomized hydro-spray mist (kind 1), sunlit 4-pt hydro-glints (kind 0), & velocity-stretched fine micro-spray (kind 2)
  function emitWaterDissolve(pos, {
    radius = 2.0,
    height = 1.8,
    yBase = 0.16,
    count = 16,
    scale = 1.0,
    strength = 1.0,
    dir = null,
    spread = 0.72,
    speed = null,
    mist = 0.34,
    glints = 0.36,
    life = null,
    delay = 0,
  } = {}) {
    const cx = pos[0], cy = pos[1], cz = pos[2];
    const szK = Math.min(1.42, 0.80 + scale * 0.30);
    let dx0 = 0, dy0 = 0, dz0 = 1, dux = 1, duy = 0, duz = 0, dvx = 0, dvy = 1, dvz = 0;
    if (dir) {
      dx0 = dir[0]; dy0 = dir[1]; dz0 = dir[2];
      const dl = Math.hypot(dx0, dy0, dz0) || 1; dx0 /= dl; dy0 /= dl; dz0 /= dl;
      dux = Math.abs(dy0) < 0.94 ? -dz0 : 1; duy = 0; duz = Math.abs(dy0) < 0.94 ? dx0 : 0;
      const dul = Math.hypot(dux, duy, duz) || 1; dux /= dul; duy /= dul; duz /= dul;
      dvx = dy0 * duz - dz0 * duy; dvy = dz0 * dux - dx0 * duz; dvz = dx0 * duy - dy0 * dux;
    }

    for (let i = 0; i < count; i++) {
      if (waterList.length >= MAX_WATER) waterList.shift();
      const a = rng() * TAU;
      const rPick = rng();
      const kind = rPick < glints ? 0 : (rPick < glints + mist ? 1 : 2);

      let px, py, pz, vx, vy, vz;
      if (dir) {
        const ca = Math.cos(a), sa = Math.sin(a);
        const coneAng = spread * (0.18 + 0.82 * Math.sqrt(rng()));
        const cang = Math.cos(coneAng), sang = Math.sin(coneAng);
        const rx = dux * ca + dvx * sa, ry = duy * ca + dvy * sa, rz = duz * ca + dvz * sa;
        const jR = radius * (0.20 + 0.72 * Math.sqrt(rng()));
        px = cx + rx * jR;
        py = cy + yBase + rng() * Math.max(0.15, height * 0.45) + ry * jR * 0.45;
        pz = cz + rz * jR;
        const spRange = speed || [2.8, 7.2];
        const sp = (spRange[0] + (spRange[1] - spRange[0]) * rng()) * (kind === 1 ? 0.65 : 1.0) * strength;
        vx = (dx0 * cang + rx * sang) * sp;
        vy = (dy0 * cang + ry * sang + (kind === 2 ? 0.16 : 0.08)) * sp;
        vz = (dz0 * cang + rz * sang) * sp;
      } else {
        const shellR = radius * (0.28 + 0.72 * Math.sqrt(rng()));
        const hFrac = Math.pow(rng(), 0.82);
        px = cx + Math.cos(a) * shellR;
        py = cy + yBase + hFrac * height;
        pz = cz + Math.sin(a) * shellR;
        const radOut = (kind === 2 ? (1.6 + rng() * 2.4) : (kind === 1 ? (0.75 + rng() * 1.45) : (0.95 + rng() * 1.75))) * strength;
        const swirl = (rng() < 0.5 ? 1 : -1) * (0.45 + rng() * 0.90);
        const tx = -Math.sin(a), tz = Math.cos(a);
        vx = Math.cos(a) * radOut + tx * swirl;
        vy = (kind === 2 ? (1.25 + rng() * 2.25) : (kind === 1 ? (0.25 + rng() * 0.85) : (0.35 + rng() * 1.05))) * strength;
        vz = Math.sin(a) * radOut + tz * swirl;
      }

      const pSize = kind === 0
        ? (0.14 + rng() * 0.12) * szK
        : (kind === 1 ? (0.22 + rng() * 0.16) * szK : (0.068 + rng() * 0.048) * szK);
      const pLife = life !== null
        ? life * (kind === 1 ? 0.52 : 1.0) * (0.75 + rng() * 0.50)
        : (kind === 0 ? (0.85 + rng() * 0.60) : (kind === 1 ? (0.42 + rng() * 0.30) : (0.48 + rng() * 0.40)));

      waterList.push({
        x: px, y: py, z: pz, vx, vy, vz,
        size: pSize,
        rot: rng() * TAU,
        rotV: (rng() - 0.5) * (kind === 1 ? 1.8 : 2.6),
        age: -delay,
        life: pLife,
        kind,
        seed: rng(),
        stretchGain: kind === 2 ? 0.34 : 0.0,
        curlGain: (kind === 0 ? 2.35 : (kind === 1 ? 2.10 : 1.80)) * strength,
        buoyancy: kind === 2 ? -4.2 : (kind === 1 ? -(0.12 + rng() * 0.20) : -(0.38 + rng() * 0.42)),
        drag: kind === 1 ? 2.15 : (kind === 0 ? 1.55 : 0.85),
        cx, cz,
      });
    }
  }

  // Emit hero ballistic FLIP water chunks that arc high, shed falling droplets mid-air, pull 'waterFluid' Niagara whips, and burst on landing
  function emitWaterChunks(pos, {
    count = 7,
    elev = [0.64, 1.06],
    speed = [8.4, 11.6],
    size = [0.11, 0.17],
    life = [0.85, 1.25],
    gravity = 15.5,
    drag = 0.24,
    ribbonWidth = [0.34, 0.50],
    ribbonLife = 0.44,
    scale = 1.0,
    delay = 0,
    dir = null,
    cone = 0.68,
    shell = 0.32,
    shed = true,
    shedRate = 0.072,
  } = {}) {
    const lerp = (r) => r[0] + (r[1] - r[0]) * rng();
    let dx0 = 0, dy0 = 1, dz0 = 0, ux = 1, uy = 0, uz = 0, vx = 0, vy = 0, vz = 1;
    if (dir) {
      dx0 = dir[0]; dy0 = dir[1]; dz0 = dir[2];
      const dl = Math.hypot(dx0, dy0, dz0) || 1; dx0 /= dl; dy0 /= dl; dz0 /= dl;
      ux = Math.abs(dy0) < 0.94 ? -dz0 : 1; uy = 0; uz = Math.abs(dy0) < 0.94 ? dx0 : 0;
      const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
      vx = dy0 * uz - dz0 * uy; vy = dz0 * ux - dx0 * uz; vz = dx0 * uy - dy0 * ux;
    }

    for (let i = 0; i < count; i++) {
      let dx, dy, dz;
      const az = (i / Math.max(1, count)) * TAU + (rng() - 0.5) * 0.42;
      const ca = Math.cos(az), sa = Math.sin(az);
      // Stagger elevations across arcs so silhouette reads in depth (tall high whips + mid sweeping arcs)
      const stagT = count > 1 ? ((i % 3) / 2) * 0.45 + rng() * 0.55 : rng();
      if (dir) {
        const ang = cone * (0.28 + 0.72 * Math.sqrt(rng())), cang = Math.cos(ang), sang = Math.sin(ang);
        const rx = ux * ca + vx * sa, ry = uy * ca + vy * sa, rz = uz * ca + vz * sa;
        let wx = dx0 * cang + rx * sang, wy = dy0 * cang + ry * sang + 0.16 + 0.12 * rng(), wz = dz0 * cang + rz * sang;
        const wl = Math.hypot(wx, wy, wz) || 1;
        dx = wx / wl; dy = wy / wl; dz = wz / wl;
      } else {
        const el = elev[0] + (elev[1] - elev[0]) * stagT, ce = Math.cos(el), se = Math.sin(el);
        dx = ca * ce; dy = se; dz = sa * ce;
      }
      const sp = (speed[0] + (speed[1] - speed[0]) * (0.25 + 0.75 * stagT)) * scale;
      const from = shell * scale;
      pushBeadSafe({
        x: pos[0] + dx * from, y: pos[1] + dy * from + 0.10, z: pos[2] + dz * from,
        vx: dx * sp, vy: dy * sp, vz: dz * sp,
        size: lerp(size) * Math.sqrt(scale),
        age: -delay,
        life: lerp(life),
        look: 0,
        gravity,
        drag,
        seed: rng(),
        isChunk: true,
        rebound: false,
        landed: false,
        shed,
        shedRate,
        shedTimer: 0.05 + rng() * 0.04,
        ribbonId: -1,
        ribbonStarted: false,
        ribbonW: lerp(ribbonWidth) * Math.sqrt(scale),
        ribbonLife,
      });
    }
  }

  // Thrown beads (THROWN BEADS, above), `count` of them, thrown out all round from `pos` about `normal`:
  //   look     a BEAD_LOOKS name ('water' or 'frost')
  //   elev     [from, to] rad above that surface each is thrown
  //   speed    [from, to] m/s
  //   shell    m from `pos` they start
  //   size     [from, to] m (a bead's half width); chunks: fraction of big slow beads
  //   life     [from, to] s
  //   gravity  m/s² they fall
  //   delay    s from now they are thrown
  //   scale    all of it (speed, size, shell) so many times as big
  function emitBeads(pos, {
    look = 'water', count = 24, normal = [0, 1, 0], elev = [0.15, 1.3], speed = [5, 12], shell = 0,
    size = [0.035, 0.09], life = [0.32, 0.7], chunks = 0.12, gravity = 12, delay = 0, scale = 1,
    drag = 0, dir = null, cone = 0.65, lift = 0.16, ringRad = 0, ripples = true,
  } = {}) {
    const L = BEAD_LOOKS[look] || BEAD_LOOKS.water;
    const lerp = (r) => r[0] + (r[1] - r[0]) * rng();
    if (dir) {
      let dx0 = dir[0], dy0 = dir[1], dz0 = dir[2];
      const dl = Math.hypot(dx0, dy0, dz0) || 1; dx0 /= dl; dy0 /= dl; dz0 /= dl;
      let dux = Math.abs(dy0) < 0.94 ? -dz0 : 1, duy = 0, duz = Math.abs(dy0) < 0.94 ? dx0 : 0;
      const dul = Math.hypot(dux, duy, duz) || 1; dux /= dul; duy /= dul; duz /= dul;
      const dvx = dy0 * duz - dz0 * duy, dvy = dz0 * dux - dx0 * duz, dvz = dx0 * duy - dy0 * dux;
      for (let i = 0; i < count; i++) {
        const az = rng() * TAU, ca = Math.cos(az), sa = Math.sin(az);
        const ang = cone * (0.20 + 0.80 * Math.sqrt(rng())), cang = Math.cos(ang), sang = Math.sin(ang);
        const rx = dux * ca + dvx * sa, ry = duy * ca + dvy * sa, rz = duz * ca + dvz * sa;
        let vx0 = dx0 * cang + rx * sang, vy0 = dy0 * cang + ry * sang + lift * rng(), vz0 = dz0 * cang + rz * sang;
        const vl = Math.hypot(vx0, vy0, vz0) || 1;
        const dx = vx0 / vl, dy = vy0 / vl, dz = vz0 / vl;
        const chunk = rng() < chunks, sp = lerp(speed) * (chunk ? 0.55 : 1) * scale;
        const from = shell * scale, rOff = ringRad * scale * (0.35 + 0.65 * Math.sqrt(rng()));
        pushBeadSafe({
          x: pos[0] + rx * rOff + dx * from, y: pos[1] + ry * rOff + dy * from, z: pos[2] + rz * rOff + dz * from,
          vx: dx * sp, vy: dy * sp, vz: dz * sp,
          size: (chunk ? size[1] * (1.05 + 0.7 * rng()) : lerp(size)) * Math.sqrt(scale),
          age: -delay, life: lerp(life) + (chunk ? 0.14 : 0), look: L.id, gravity, drag,
          seed: rng(), isChunk: false, rebound: false, landed: false, ripples, ribbonId: -1, ribbonStarted: false,
        });
      }
      return;
    }
    let nx = normal[0], ny = normal[1], nz = normal[2];
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    // two ways along the surface
    let ux = Math.abs(ny) < 0.94 ? -nz : 1, uy = 0, uz = Math.abs(ny) < 0.94 ? nx : 0;
    const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    for (let i = 0; i < count; i++) {
      const az = rng() * TAU, el = lerp(elev), ce = Math.cos(el), se = Math.sin(el), ca = Math.cos(az), sa = Math.sin(az);
      const dx = (ux * ca + vx * sa) * ce + nx * se, dy = (uy * ca + vy * sa) * ce + ny * se, dz = (uz * ca + vz * sa) * ce + nz * se;
      const chunk = rng() < chunks, sp = lerp(speed) * (chunk ? 0.55 : 1) * scale, from = shell * scale;
      pushBeadSafe({
        x: pos[0] + dx * from + nx * 0.05, y: pos[1] + dy * from + ny * 0.05, z: pos[2] + dz * from + nz * 0.05,
        vx: dx * sp, vy: dy * sp, vz: dz * sp,
        size: (chunk ? size[1] * (1.05 + 0.7 * rng()) : lerp(size)) * Math.sqrt(scale),
        age: -delay, life: lerp(life) + (chunk ? 0.14 : 0), look: L.id, gravity, drag,
        seed: rng(), isChunk: false, rebound: false, landed: false, ripples, ribbonId: -1, ribbonStarted: false,
      });
    }
  }

  function stepBeads(dt) {
    let ripplesThisStep = 0;
    const MAX_RIPPLES_PER_STEP = 3;
    const rebounds = [];

    for (let i = beadList.length - 1; i >= 0; i--) {
      const p = beadList[i];
      p.age += dt;
      if (p.age < 0) continue; // not thrown yet
      if (p.age >= p.life) {
        if (p.ribbonId >= 0 && ribbons) { ribbons.end(p.ribbonId); p.ribbonId = -1; }
        beadList.splice(i, 1);
        continue;
      }
      if (p.drag > 0) {
        const damp = Math.exp(-p.drag * dt);
        p.vx *= damp; p.vy *= damp; p.vz *= damp;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;

      if (p.isChunk && !p.landed) {
        if (!p.ribbonStarted && ribbons) {
          p.ribbonId = ribbons.begin({ palette: 'waterFluid', style: 'anime', width: p.ribbonW, life: p.ribbonLife, minStep: 0.065 });
          p.ribbonStarted = true;
        }
        if (p.ribbonId >= 0 && ribbons) ribbons.push(p.ribbonId, [p.x, p.y, p.z]);
        if (p.shed && p.age > 0.06) {
          p.shedTimer -= dt;
          if (p.shedTimer <= 0 && beadList.length + rebounds.length < MAX_BEADS - 40) {
            p.shedTimer = p.shedRate * (0.75 + rng() * 0.50);
            const dropCount = rng() < 0.45 ? 2 : 1;
            for (let s = 0; s < dropCount; s++) {
              rebounds.push({
                x: p.x + (rng() - 0.5) * 0.08, y: p.y + (rng() - 0.5) * 0.08, z: p.z + (rng() - 0.5) * 0.08,
                vx: p.vx * (0.68 + 0.18 * rng()) + (rng() - 0.5) * 1.2,
                vy: p.vy * (0.62 + 0.18 * rng()) + (rng() - 0.5) * 0.9,
                vz: p.vz * (0.68 + 0.18 * rng()) + (rng() - 0.5) * 1.2,
                size: 0.032 + rng() * 0.024, age: 0, life: 0.55 + rng() * 0.45,
                look: 0, gravity: 13.8, drag: 0.22, seed: rng(),
                isChunk: false, rebound: false, landed: false, ripples: true, ribbonId: -1, ribbonStarted: false,
              });
            }
          }
        }
      }

      const gy = heightAt(p.x, p.z);
      if (p.look === 0) {
        if (p.vy < 0 && p.y <= gy + 0.03) {
          p.y = gy + 0.02;
          if (!p.landed) {
            p.landed = true;
            p.life = Math.min(p.life, p.age + 0.03);
            if (p.isChunk) {
              if (p.ribbonId >= 0 && ribbons) { ribbons.end(p.ribbonId); p.ribbonId = -1; }
              emitRipple([p.x, gy, p.z], { r0: 0.10, r1: 0.56 + rng() * 0.26, life: 0.42 + rng() * 0.14, alpha: 0.76 });
              if (beadList.length + rebounds.length < MAX_BEADS - 10) {
                const rc = 6 + (rng() < 0.65 ? (rng() < 0.5 ? 2 : 1) : 0);
                for (let k = 0; k < rc; k++) {
                  const az = rng() * TAU, el = 0.32 + rng() * 0.68, sp = 2.2 + rng() * 2.2;
                  const ce = Math.cos(el), se = Math.sin(el);
                  rebounds.push({
                    x: p.x, y: gy + 0.05, z: p.z,
                    vx: Math.cos(az) * ce * sp, vy: se * sp, vz: Math.sin(az) * ce * sp,
                    size: 0.030 + rng() * 0.024, age: 0, life: 0.28 + rng() * 0.18,
                    look: 0, gravity: 14.5, drag: 0.2, seed: rng(),
                    isChunk: false, rebound: true, landed: false, ripples: false, ribbonId: -1, ribbonStarted: false,
                  });
                }
              }
              emitWaterDissolve([p.x, gy, p.z], { radius: 0.38, height: 0.48, yBase: 0.05, count: 5, scale: 0.68, strength: 0.82, glints: 0.62, mist: 0.16 });
            } else if (!p.rebound && p.ripples !== false && p.size >= 0.044) {
              if (ripplesThisStep < MAX_RIPPLES_PER_STEP) {
                ripplesThisStep++;
                emitRipple([p.x, gy, p.z], { r0: 0.05, r1: 0.26 + rng() * 0.22, life: 0.34 + rng() * 0.16, alpha: 0.70 });
              }
              if (beadList.length + rebounds.length < MAX_BEADS - 24 && rng() < 0.55) {
                const rc = rng() < 0.45 ? 3 : 2;
                for (let k = 0; k < rc; k++) {
                  const az = rng() * TAU, el = 0.35 + rng() * 0.62, sp = 1.4 + rng() * 1.8;
                  const ce = Math.cos(el), se = Math.sin(el);
                  rebounds.push({
                    x: p.x, y: gy + 0.04, z: p.z,
                    vx: Math.cos(az) * ce * sp, vy: se * sp, vz: Math.sin(az) * ce * sp,
                    size: 0.022 + rng() * 0.018, age: 0, life: 0.22 + rng() * 0.14,
                    look: 0, gravity: 13.5, drag: 0, seed: rng(),
                    isChunk: false, rebound: true, landed: false, ripples: false, ribbonId: -1, ribbonStarted: false,
                  });
                }
              }
              if (p.size >= 0.056 && rng() < 0.36) {
                emitWaterDissolve([p.x, gy, p.z], { radius: 0.16, height: 0.22, yBase: 0.06, count: 1, scale: 0.62, strength: 0.55, glints: 1.0, mist: 0.0 });
              }
            }
          }
        }
      } else if (p.vy < 0 && p.y < gy + 0.02) {
        p.life = Math.min(p.life, p.age + 0.05); // frost shard hit ground
      }
    }

    for (let i = 0; i < rebounds.length; i++) pushBeadSafe(rebounds[i]);

    const n = beadList.length, L = beadLayer;
    let out = 0;
    for (let i = 0; i < n; i++) {
      const p = beadList[i];
      if (p.age < 0) continue;
      const o = out * 4;
      L.posBuf[o] = p.x; L.posBuf[o + 1] = p.y; L.posBuf[o + 2] = p.z; L.posBuf[o + 3] = p.size;
      L.velBuf[o] = p.vx; L.velBuf[o + 1] = p.vy; L.velBuf[o + 2] = p.vz; L.velBuf[o + 3] = 0;
      L.metaBuf[o] = p.age / p.life; L.metaBuf[o + 1] = p.look; L.metaBuf[o + 2] = p.seed || 0; L.metaBuf[o + 3] = 0;
      out++;
    }
    L.mesh.visible = out > 0;
    L.geo.instanceCount = out;
    if (out === 0) return;
    L.posAttr.needsUpdate = true; L.velAttr.needsUpdate = true; L.metaAttr.needsUpdate = true;
  }

  function stepRipples(dt) {
    for (let i = rippleList.length - 1; i >= 0; i--) {
      const r = rippleList[i];
      r.age += dt;
      if (r.age >= r.life) rippleList.splice(i, 1);
    }
    const n = rippleList.length, L = rippleLayer;
    L.mesh.visible = n > 0;
    L.geo.instanceCount = n;
    if (n === 0) return;
    for (let i = 0; i < n; i++) {
      const r = rippleList[i], o = i * 4;
      L.posBuf[o] = r.x; L.posBuf[o + 1] = r.y; L.posBuf[o + 2] = r.z; L.posBuf[o + 3] = r.r0;
      L.velBuf[o] = r.r1; L.velBuf[o + 1] = r.alpha; L.velBuf[o + 2] = r.seed; L.velBuf[o + 3] = 0;
      L.metaBuf[o] = r.age < 0 ? -1 : r.age / r.life; L.metaBuf[o + 1] = 0; L.metaBuf[o + 2] = 0; L.metaBuf[o + 3] = 0;
    }
    L.posAttr.needsUpdate = true; L.velAttr.needsUpdate = true; L.metaAttr.needsUpdate = true;
  }

  // mode: 0 = fire, 1 = ice, 2 = water
  function stepList(list, layer, dt, t, mode) {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.age += dt;
      if (p.age < 0) continue;
      if (p.age >= p.life) {
        list.splice(i, 1);
        continue;
      }

      // Evaluate true 3D divergence-free Curl Noise at particle position!
      evalCurl3(p.x, p.y, p.z, t, curlTmp);

      // Add gentle convective spiral around the impact column center (or coherent inward suction if pull > 0)
      const dx = p.x - p.cx, dz = p.z - p.cz;
      const d = Math.hypot(dx, dz) + 0.35;
      const hasPull = mode === 0 && p.pull > 0;
      const swirlF = mode === 0 ? (hasPull ? p.swirlSign * (0.85 + p.pull * 0.42) : 0.85) : (mode === 2 ? 0.72 : 0.65);
      const sx = (-dz / d) * swirlF;
      const sz = (dx / d) * swirlF;
      const windX = mode === 1 ? 0.45 : 0.0;

      const damp = Math.exp(-p.drag * dt);
      p.vx = p.vx * damp + (curlTmp[0] * p.curlGain + sx + windX) * dt;
      p.vy = p.vy * damp + (curlTmp[1] * p.curlGain * 0.75 + p.buoyancy) * dt;
      p.vz = p.vz * damp + (curlTmp[2] * p.curlGain + sz) * dt;
      if (hasPull) {
        const ix = p.tx - p.x, iy = p.ty - p.y, iz = p.tz - p.z;
        const td = Math.hypot(ix, iy, iz) + 0.22;
        p.vx += (ix / td) * p.pull * dt;
        p.vy += (iy / td) * p.pull * dt;
        p.vz += (iz / td) * p.pull * dt;
        if (td < 0.34) p.age = Math.max(p.age, p.life * 0.88);
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rot += p.rotV * dt;

      const gy = heightAt(p.x, p.z) + 0.04;
      if (p.y < gy) {
        p.y = gy;
        if (mode === 2) {
          // Hydro mist/glints skim gently along the ground (zero bouncing bubbles!)
          p.vy = Math.abs(p.vy) * 0.10;
          p.vx *= 0.72;
          p.vz *= 0.72;
        } else {
          p.vy = Math.abs(p.vy) * 0.35 + 0.25;
        }
      }
    }

    const n = list.length;
    let out = 0;
    for (let i = 0; i < n; i++) {
      const p = list[i];
      if (p.age < 0) continue;
      const o = out * 4;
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
      out++;
    }
    layer.mesh.visible = out > 0;
    layer.geo.instanceCount = out;
    if (out === 0) return;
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
    stepRipples(dt);
  }

  function setDepth(tex, near, far, w, h) {
    waterUniforms.uDepthTex.value = tex || null;
    waterUniforms.uHasDepth.value = tex ? 1.0 : 0.0;
    if (near !== undefined) waterUniforms.uCamNear.value = near;
    if (far !== undefined) waterUniforms.uCamFar.value = far;
    if (w !== undefined && h !== undefined) waterUniforms.uRes.value.set(w, h);
  }

  function setFog({ colour, density } = {}) {
    if (colour) {
      if (colour.isColor) fogCol.copy(colour);
      else fogCol.setRGB(colour[0], colour[1], colour[2]);
    }
    if (density !== undefined) sharedUniforms.uFogD.value = density;
  }

  function clear() {
    if (ribbons) {
      for (let i = 0; i < beadList.length; i++) {
        if (beadList[i].ribbonId >= 0) ribbons.end(beadList[i].ribbonId);
      }
    }
    fireList.length = 0;
    iceList.length = 0;
    waterList.length = 0;
    beadList.length = 0;
    rippleList.length = 0;
    beadLayer.mesh.visible = false;   beadLayer.geo.instanceCount = 0;
    rippleLayer.mesh.visible = false; rippleLayer.geo.instanceCount = 0;
    fireLayer.mesh.visible = false;   fireLayer.geo.instanceCount = 0;
    iceLayer.mesh.visible = false;    iceLayer.geo.instanceCount = 0;
    waterLayer.mesh.visible = false;  waterLayer.geo.instanceCount = 0;
  }

  function warm(renderer) {
    if (!renderer) return;
    const tmpScene = new THREE.Scene();
    const tmpCam = new THREE.PerspectiveCamera(45, 1, 0.1, 20);
    tmpCam.position.set(0, 1, 4);
    const meshes = [fireLayer.mesh, iceLayer.mesh, waterLayer.mesh, rippleLayer.mesh, beadLayer.mesh];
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
    emitWaterChunks,
    emitBeads,
    emitRipple,
    setDepth,
    update,
    setFog,
    clear,
    warm,
    isActive: () => fireList.length > 0 || iceList.length > 0 || waterList.length > 0 || beadList.length > 0 || rippleList.length > 0,
    isWaterSoftActive: () => waterList.length > 0,
  };
}
