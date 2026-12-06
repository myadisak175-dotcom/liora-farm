/* ==========================================================================
   vfx-impact-burst.js  —  Sakuga Anime Wind-Burst & Piercing Shockwave VFX Kit
   (คลื่นลมกระแทกสไตล์อนิเมะ + ริ้วลมตวัด + หอกแสงทะลวง + ประกายส้มทอง).

   One job: render crisp hand-painted Sakuga wind-burst & piercing impact
   shockwaves oriented along any 3D impact normal:
     1) Ragged cel-painted inner shock ring + displaced outer wind halo ring
        (periodic angular FBM, zero polar seam, 3D saucer curvature).
     2) Sweeping 3D calligraphic white wind ribbons & whip-arcs with brush
        notches & whip-tail erosion.
     3) Central piercing white lance & contact starburst core flash.
     4) Ballistic warm amber-orange & gold sparks shooting along the axis.

   Zero idle draw calls (0 draws when no bursts active; max 4 draws active
   even when 6+ simultaneous bursts fire in a Ring Parry). Premultiplied
   alpha blending keeps cel whites sharp on bright floors & grass without
   additive whiteout.

   Public API:
     const impactBurst = createVfxImpactBurst({ heightAt, fog, seed });
     vfxRoot.add(impactBurst.object);
     impactBurst.burst(pos, normal, { heavy, scale, life, pierce });
     impactBurst.update(dt, camera);
     impactBurst.setFog({ colour, density });
     impactBurst.clear();
     impactBurst.isActive();
     impactBurst.warm(renderer);
   ========================================================================== */
import * as THREE from 'three';

const MAX_BURSTS = 10;
const RIBBONS_PER_BURST = 14;
const SPARKS_PER_BURST = 28;
const TAU = Math.PI * 2;

const SHARED_GLSL = /* glsl */`
vec3 turn(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float fbm2(vec2 p) {
  return noise2(p) * 0.56
       + noise2(p * 2.09 + vec2(7.3, -4.1)) * 0.29
       + noise2(p * 4.23 + vec2(-3.7, 9.2)) * 0.15;
}
`;

// ---------------------------------------------------------------------------
// 1. Shockwave Rings (Inner Ragged Cel Ring + Outer Displaced Wind Halo Ring)
// ---------------------------------------------------------------------------
const RING_VS = /* glsl */`
#define MAX_B ${MAX_BURSTS}
attribute float aBurst;
attribute float aKind;     // 0 = inner ragged cel ring, 1 = outer displaced wind halo

uniform vec4 uOrigin[MAX_B]; // xyz: pos, w: scale
uniform vec4 uQuat[MAX_B];   // quaternion rotating +Z -> impact normal
uniform vec4 uState[MAX_B];  // x: age (<0 inactive), y: life, z: heavy (0/1), w: seed
uniform vec4 uExtra[MAX_B];  // x: pierce (0/1)

varying vec2 vLocal;         // normalized disc coords (r in 0.14..1.0)
varying vec4 vInfo;          // x: age01, y: heavy, z: kind, w: seed
varying vec3 vWorldPos;
varying float vGroundY;

${SHARED_GLSL}

void main() {
  int bi = int(aBurst + 0.5);
  vec4 st = uState[bi];
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (st.x < 0.0 || st.y <= 1e-4) return;
  float k = clamp(st.x / st.y, 0.0, 1.0);
  if (k >= 1.0) return;

  vec4 org = uOrigin[bi];
  float sc = max(0.05, org.w);
  float heavy = st.z;
  float isOuter = aKind;

  // Immediate punch at t=0 (38% open) so hit-stop freeze frames read boldly
  float ease = 1.0 - pow(max(1e-4, 1.0 - k), isOuter > 0.5 ? 3.1 : 3.7);
  float baseMaxR = heavy > 0.5 ? 1.88 : 1.36;
  float maxR = baseMaxR * sc * (isOuter > 0.5 ? 1.52 : 1.0);
  float radScale = maxR * mix(isOuter > 0.5 ? 0.44 : 0.38, 1.0, ease);

  // Saucer cup curvature + outer halo forward displacement along +Z
  float r = position.z; // stored in z: 0.14..1.00
  float v = clamp((r - 0.14) / 0.86, 0.0, 1.0);
  float zCup = -0.14 * sc * (isOuter > 0.5 ? 0.60 : 1.0) * sin(3.14159265 * v);
  float zPush = isOuter > 0.5
    ? mix(0.28, heavy > 0.5 ? 1.18 : 0.52, ease) * sc
    : mix(0.06, heavy > 0.5 ? 0.22 : 0.10, ease) * sc;

  vec2 unitXY = position.xy;
  vec3 lp = vec3(unitXY * (r * radScale), zCup + zPush);
  vec3 wp = org.xyz + turn(uQuat[bi], lp);

  vLocal = unitXY * r;
  vInfo = vec4(k, heavy, isOuter, st.w);
  vWorldPos = wp;
  vGroundY = uExtra[bi].y;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const RING_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD;

varying vec2 vLocal;
varying vec4 vInfo;
varying vec3 vWorldPos;
varying float vGroundY;

${SHARED_GLSL}

void main() {
  float r = length(vLocal);
  if (r <= 0.14 || r >= 0.995) discard;

  float k = vInfo.x;
  float heavy = vInfo.y;
  float isOuter = vInfo.z;
  float seed = vInfo.w;

  vec2 uDir = r > 1e-4 ? vLocal / r : vec2(1.0, 0.0);
  float ang = atan(uDir.y, uDir.x);

  // Strict outer & inner geometry safety fade (zero hard quad/mesh cuts)
  float outerSafe = 1.0 - smoothstep(0.88, 0.99, r);
  float innerSafe = smoothstep(0.14, 0.22, r);

  // Periodic asymmetric harmonics (integer frequencies -> zero seam at +/-PI)
  float lobes = 0.095 * sin(ang * 3.0 + seed * 6.283)
              + 0.062 * cos(ang * 5.0 - seed * 11.41)
              + 0.048 * sin(ang * 2.0 + seed * 4.17);

  vec3 col = vec3(1.0);
  float alpha = 0.0;

  if (isOuter < 0.5) {
    // ---- Inner Ragged Painted Sakuga Burst Ring ----
    float billow = fbm2(uDir * 3.5 + vec2(seed * 13.7, k * 0.45));
    float spikes = fbm2(uDir * 8.8 + vec2(seed * 27.1, -k * 1.15));
    float notches = fbm2(uDir * 15.5 + vec2(seed * 7.3, r * 3.4));
    float sliceField = fbm2(uDir * 6.6 + vec2(seed * 19.3, 2.7));

    float rMax = clamp(0.75 + lobes + (billow - 0.5) * 0.28 + (notches - 0.5) * 0.08, 0.50, 0.93);
    float holeGrow = mix(0.35, 0.78, smoothstep(0.0, 0.90, k));
    float rMin = holeGrow + lobes * 0.55 + (spikes - 0.5) * 0.27 - (notches - 0.5) * 0.06;

    float outerMask = 1.0 - smoothstep(rMax - 0.016, rMax + 0.012, r);
    float innerMask = smoothstep(rMin - 0.014, rMin + 0.014, r);

    // Wind-slit gaps slicing cleanly through the ring like in the anime reference
    float slits = smoothstep(0.28, 0.44, sliceField + (1.0 - k) * 0.09);

    // Late-life wind-shred erosion (never a flat linear ghost fade)
    float shred = fbm2(uDir * 5.8 + vec2(r * 2.6 - k * 1.3, seed * 31.1));
    float erodeTh = smoothstep(0.32, 0.98, k) * 0.85;
    float erodeMask = smoothstep(erodeTh - 0.18, erodeTh + 0.06, shred);

    float lifeFade = 1.0 - smoothstep(0.72, 1.0, k);
    alpha = outerMask * innerMask * slits * erodeMask * lifeFade * outerSafe * innerSafe;
    alpha *= mix(0.90, 0.96, heavy);

    // Cel shading: crisp white face + sky-slate cel shadow & edge for Light Studio contrast
    float rimZone = smoothstep(max(0.0, rMax - 0.11), rMax, r);
    float innerRim = 1.0 - smoothstep(rMin, rMin + 0.08, r);
    float celShadow = clamp(rimZone * 0.58 + innerRim * 0.36 + (1.0 - billow) * 0.24, 0.0, 1.0);
    vec3 pureWhite = vec3(1.00, 1.01, 1.05);
    vec3 skySlate  = vec3(0.70, 0.81, 0.95);
    vec3 edgeInk   = vec3(0.44, 0.58, 0.78);
    col = mix(pureWhite, skySlate, smoothstep(0.36, 0.68, celShadow) * 0.66);
    col = mix(col, edgeInk, max(rimZone * 0.42, innerRim * 0.26));
  } else {
    // ---- Outer Displaced Hazy Wind Halo Ring ----
    float billow = fbm2(uDir * 4.4 + vec2(seed * 17.9 + k * 0.5, r * 2.1));
    float wisp = fbm2(uDir * 8.2 + vec2(r * 3.0 - k * 1.2, seed * 23.5));

    float rMax = clamp(0.87 + lobes * 0.45 + (billow - 0.5) * 0.12, 0.70, 0.95);
    float holeGrow = mix(0.60, 0.83, smoothstep(0.03, 0.95, k));
    float rMin = holeGrow + lobes * 0.32 + (wisp - 0.5) * 0.10;

    float band = smoothstep(rMin - 0.042, rMin + 0.030, r) * (1.0 - smoothstep(rMax - 0.042, rMax + 0.030, r));
    float shred = smoothstep(smoothstep(0.30, 0.96, k) * 0.78 - 0.18, smoothstep(0.30, 0.96, k) * 0.78 + 0.08, wisp);
    float lifeFade = (1.0 - smoothstep(0.55, 1.0, k)) * smoothstep(0.0, 0.05, k + 0.04);

    alpha = band * shred * lifeFade * outerSafe * innerSafe * (heavy > 0.5 ? 0.72 : 0.56);

    vec3 haloWhite = vec3(0.96, 0.99, 1.04);
    vec3 haloSlate = vec3(0.58, 0.71, 0.88);
    col = mix(haloSlate, haloWhite, clamp(band + 0.25, 0.0, 1.0));
  }

  alpha *= smoothstep(0.04, 0.42, vWorldPos.y - vGroundY);
  if (alpha <= 0.008) discard;

  float dist = length(cameraPosition - vWorldPos);
  float fogF = 1.0 - exp(-uFogD * uFogD * dist * dist);
  col = mix(col, uFog, clamp(fogF * 0.55, 0.0, 0.78));

  gl_FragColor = vec4(col * alpha, alpha);
}`;

// ---------------------------------------------------------------------------
// 2. Calligraphic Sweeping Wind Ribbons & Whip-Arcs
// ---------------------------------------------------------------------------
const RIBBON_VS = /* glsl */`
#define MAX_B ${MAX_BURSTS}
#define PER_R ${RIBBONS_PER_BURST}
attribute float aBurst;
attribute float aRid;      // 0..13 ribbon index inside burst

uniform vec4 uOrigin[MAX_B];
uniform vec4 uQuat[MAX_B];
uniform vec4 uState[MAX_B];
uniform vec4 uExtra[MAX_B];

varying vec2 vUv;          // x: u (0 tail -> 1 head), y: v (-1..1 across width)
varying vec4 vMeta;        // x: age01, y: heavy, z: ridSeed, w: heroFlag
varying vec3 vWorldPos;
varying float vGroundY;

${SHARED_GLSL}

vec3 ribbonSpine(float s, float baseAz, float curveAmp, float curveFreq, float curvePhase,
                 float forwardZ, float bowZ, float maxReach) {
  float rad = s * maxReach;
  float az = baseAz + curveAmp * sin(s * curveFreq + curvePhase) + curveAmp * 0.42 * s * s;
  float z = s * forwardZ + bowZ * sin(s * 3.14159265);
  return vec3(cos(az) * rad, sin(az) * rad, z);
}

void main() {
  int bi = int(aBurst + 0.5);
  vec4 st = uState[bi];
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (st.x < 0.0 || st.y <= 1e-4) return;
  float k = clamp(st.x / st.y, 0.0, 1.0);
  if (k >= 1.0) return;

  float heavy = st.z;
  if (heavy < 0.5 && aRid >= 5.5) return; // normal parry: 6 crisp ribbons; heavy: all 14

  vec4 org = uOrigin[bi];
  float sc = max(0.05, org.w);
  float ridSeed = hash11(st.w * 97.3 + aRid * 13.7 + 1.13);
  float isHero = aRid < 4.5 ? 1.0 : 0.0;

  // Spread ribbons evenly in azimuth with organic jitter (hero ribbons bold & diagonal)
  float slotCount = isHero > 0.5 ? 5.0 : 9.0;
  float slotIdx = isHero > 0.5 ? aRid : (aRid - 5.0);
  float baseAz = (slotIdx / slotCount) * 6.2831853 + st.w * 6.283 + (ridSeed - 0.5) * 0.65;

  float h1 = hash11(ridSeed * 31.7 + 0.1);
  float h2 = hash11(ridSeed * 53.3 + 0.7);
  float h3 = hash11(ridSeed * 71.9 + 1.3);

  float curveSign = h1 > 0.5 ? 1.0 : -1.0;
  float curveAmp = curveSign * mix(0.28, 0.78, h2) * (isHero > 0.5 ? 1.05 : 0.85);
  float curveFreq = mix(2.1, 3.6, h3);
  float curvePhase = h1 * 3.14159;

  float maxReach = sc * (heavy > 0.5 ? 1.0 : 0.72) * (isHero > 0.5 ? mix(2.55, 3.80, h2) : mix(1.85, 3.00, h1));
  float forwardZ = sc * mix(-0.18, 1.45, h3) * (heavy > 0.5 ? 1.0 : 0.62);
  float bowZ = sc * (h2 - 0.45) * 0.58;

  // Dynamic whip extension: head surges out immediately, tail chases & releases
  float ease = 1.0 - pow(max(1e-4, 1.0 - k), 3.2);
  float sHead = mix(0.34, 1.00, ease);
  float sTail = mix(0.05, 0.66, smoothstep(0.10, 0.96, k));
  float u = uv.x;
  float s = mix(sTail, sHead, u);
  float ds = 0.022;

  vec3 lp  = ribbonSpine(s, baseAz, curveAmp, curveFreq, curvePhase, forwardZ, bowZ, maxReach);
  vec3 lp1 = ribbonSpine(min(1.02, s + ds), baseAz, curveAmp, curveFreq, curvePhase, forwardZ, bowZ, maxReach);
  vec3 lp0 = ribbonSpine(max(0.0, s - ds), baseAz, curveAmp, curveFreq, curvePhase, forwardZ, bowZ, maxReach);

  vec4 q = uQuat[bi];
  vec3 wp  = org.xyz + turn(q, lp);
  vec3 tanW = turn(q, lp1 - lp0);
  float tl = length(tanW);
  tanW = tl > 1e-4 ? tanW / tl : vec3(0.0, 1.0, 0.0);

  vec3 toCam = cameraPosition - wp;
  float cl = length(toCam);
  toCam = cl > 1e-4 ? toCam / cl : vec3(0.0, 0.0, 1.0);
  vec3 side = cross(tanW, toCam);
  float sl = length(side);
  side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);

  // Strict calligraphy taper: exact 0 at both u=0 and u=1
  float baseW = sc * (heavy > 0.5 ? 1.0 : 0.78) * (isHero > 0.5 ? mix(0.088, 0.155, h1) : mix(0.032, 0.068, h2));
  float taper = pow(max(1e-4, sin(3.14159265 * u)), 0.76) * mix(0.50, 1.15, u);
  float lifeThin = 1.0 - smoothstep(0.42, 1.0, k) * 0.62;
  float halfW = baseW * taper * lifeThin;

  float v = position.y; // -1..1
  vec3 finalW = wp + side * (v * halfW);

  vUv = vec2(u, v);
  vMeta = vec4(k, heavy, ridSeed, isHero);
  vWorldPos = finalW;
  vGroundY = uExtra[bi].y;
  gl_Position = projectionMatrix * viewMatrix * vec4(finalW, 1.0);
}`;

const RIBBON_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD;

varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vWorldPos;
varying float vGroundY;

${SHARED_GLSL}

void main() {
  float u = vUv.x;
  float v = vUv.y;
  float k = vMeta.x;
  float ridSeed = vMeta.z;
  float isHero = vMeta.w;

  // Strict 4-edge fade (never cut flat at ends or sides)
  float uSafe = smoothstep(0.0, 0.07, u) * (1.0 - smoothstep(0.91, 1.0, u));
  float av = abs(v);

  // Brush-notched edge + wispy dissolution over life
  float brushN = fbm2(vec2(u * 7.8 + ridSeed * 19.0, v * 1.4 - k * 0.8));
  float halfClip = clamp(0.86 - (1.0 - brushN) * 0.44 - smoothstep(0.42, 1.0, k) * 0.36, 0.14, 0.96);
  float vSafe = 1.0 - smoothstep(halfClip - 0.065, halfClip, av);

  float tailWipe = smoothstep(smoothstep(0.28, 0.98, k) * 0.82 - 0.14, smoothstep(0.28, 0.98, k) * 0.82 + 0.04, u * 0.7 + brushN * 0.5);
  float lifeFade = 1.0 - smoothstep(0.72, 1.0, k);

  float alpha = uSafe * vSafe * tailWipe * lifeFade * (isHero > 0.5 ? 0.94 : 0.84);
  alpha *= smoothstep(0.04, 0.42, vWorldPos.y - vGroundY);
  if (alpha <= 0.008) discard;

  vec3 pureWhite = vec3(1.00, 1.01, 1.06);
  vec3 slateEdge = vec3(0.54, 0.68, 0.86);
  float rimBand = smoothstep(halfClip * 0.44, halfClip, av);
  vec3 col = mix(pureWhite, slateEdge, rimBand * 0.64);

  float dist = length(cameraPosition - vWorldPos);
  float fogF = 1.0 - exp(-uFogD * uFogD * dist * dist);
  col = mix(col, uFog, clamp(fogF * 0.55, 0.0, 0.78));

  gl_FragColor = vec4(col * alpha, alpha);
}`;

// ---------------------------------------------------------------------------
// 3. Central Piercing White Lance + Contact Starburst Flash
// ---------------------------------------------------------------------------
const LANCE_VS = /* glsl */`
#define MAX_B ${MAX_BURSTS}
attribute float aBurst;
attribute float aKind;     // 0 = piercing lance, 1 = starburst flash

uniform vec4 uOrigin[MAX_B];
uniform vec4 uQuat[MAX_B];
uniform vec4 uState[MAX_B];
uniform vec4 uExtra[MAX_B];

varying vec2 vUv;
varying vec4 vInfo;        // x: age01, y: heavy, z: kind, w: viewSquareOn
varying vec3 vWorldPos;
varying float vGroundY;

${SHARED_GLSL}

void main() {
  int bi = int(aBurst + 0.5);
  vec4 st = uState[bi];
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (st.x < 0.0 || st.y <= 1e-4) return;
  float k = clamp(st.x / st.y, 0.0, 1.0);

  vec4 org = uOrigin[bi];
  float sc = max(0.05, org.w);
  float heavy = st.z;
  float pierce = uExtra[bi].x;
  vGroundY = uExtra[bi].y;

  vec3 axis = normalize(turn(uQuat[bi], vec3(0.0, 0.0, 1.0)));

  if (aKind < 0.5) {
    // Piercing lance lives for first 60% of burst
    float lk = clamp(k / 0.62, 0.0, 1.0);
    if (lk >= 1.0) return;

    float stretch = 1.0 - pow(max(1e-4, 1.0 - lk), 4.2);
    float maxLen = sc * (heavy > 0.5 ? 3.85 : 2.40) * (pierce > 0.5 ? 1.25 : 1.0);
    float curLen = maxLen * mix(0.48, 1.0, stretch);

    float backLen  = curLen * (pierce > 0.5 ? 0.58 : 0.08);
    float frontLen = curLen * (pierce > 0.5 ? 0.90 : 1.04);
    float along = position.y * 0.5 + 0.5; // 0 = back tip .. 1 = front tip
    vec3 spinePos = org.xyz + axis * mix(-backLen, frontLen, along);

    vec3 toCam = cameraPosition - spinePos;
    float cl = length(toCam);
    toCam = cl > 1e-4 ? toCam / cl : vec3(0.0, 0.0, 1.0);
    vec3 side = cross(axis, toCam);
    float sl = length(side);
    side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);

    float rad = sc * (heavy > 0.5 ? 0.19 : 0.12) * (1.0 - smoothstep(0.35, 1.0, lk) * 0.70);
    vec3 wp = spinePos + side * (position.x * rad);

    vUv = vec2(position.x, along);
    vInfo = vec4(lk, heavy, 0.0, smoothstep(0.06, 0.28, sl));
    vWorldPos = wp;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  } else {
    // Contact starburst flash (tight center glint, first 30% of burst)
    float fk = clamp(k / 0.30, 0.0, 1.0);
    if (fk >= 1.0) return;

    vec3 center = org.xyz + axis * (0.10 * sc);
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float fRad = sc * (heavy > 0.5 ? 0.84 : 0.58) * mix(0.65, 1.15, fk);
    vec3 wp = center + (right * position.x + up * position.y) * fRad;

    vUv = position.xy;
    vInfo = vec4(fk, heavy, 1.0, st.w);
    vWorldPos = wp;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }
}`;

const LANCE_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD;

varying vec2 vUv;
varying vec4 vInfo;
varying vec3 vWorldPos;
varying float vGroundY;

void main() {
  float k = vInfo.x;
  float heavy = vInfo.y;
  float kind = vInfo.z;

  vec3 col = vec3(1.0);
  float alpha = 0.0;

  if (kind < 0.5) {
    // Piercing needle lance: sharp at both back & front tips, strictly zero at edges
    float along = vUv.y;
    float tipPivot = 0.18;
    float profile = along < tipPivot
      ? smoothstep(0.0, tipPivot, along)
      : pow(max(1e-4, 1.0 - (along - tipPivot) / (1.0 - tipPivot)), 0.70);
    if (profile <= 0.01) discard;

    float x = abs(vUv.x) / max(0.02, profile);
    float core = 1.0 - smoothstep(0.0, 0.52, x);
    float glow = 1.0 - smoothstep(0.25, 0.98, x);
    float endFade = smoothstep(0.0, 0.06, along) * (1.0 - smoothstep(0.92, 1.0, along));
    float lifeFade = 1.0 - smoothstep(0.45, 1.0, k);

    alpha = glow * endFade * lifeFade * vInfo.w * 0.96;
    vec3 slateRim = vec3(0.62, 0.78, 0.96);
    vec3 hotWhite = mix(vec3(1.06, 1.08, 1.14), vec3(1.22, 1.25, 1.30), heavy);
    col = mix(slateRim, hotWhite, core);
  } else {
    // Contact starburst flash
    float r = length(vUv);
    if (r >= 0.98) discard;
    float safeR = 1.0 - smoothstep(0.68, 0.98, r);
    vec2 a = abs(vUv);
    vec2 diag = abs(vec2(vUv.x + vUv.y, vUv.x - vUv.y)) * 0.7071;

    float starMain = exp(-a.x * 13.0 - a.y * 2.8) + exp(-a.y * 13.0 - a.x * 2.8);
    float starDiag = (exp(-diag.x * 18.0 - diag.y * 4.5) + exp(-diag.y * 18.0 - diag.x * 4.5)) * 0.55;
    float coreGlow = exp(-r * r * 11.0);

    float fade = (1.0 - smoothstep(0.20, 1.0, k));
    float val = clamp((coreGlow + (starMain + starDiag) * 0.72) * safeR * fade, 0.0, 1.0);
    alpha = val * (heavy > 0.5 ? 0.92 : 0.78);
    col = mix(vec3(0.86, 0.94, 1.04), vec3(1.24, 1.22, 1.18), coreGlow);
  }

  alpha *= smoothstep(0.02, 0.22, vWorldPos.y - vGroundY);
  if (alpha <= 0.008) discard;

  float dist = length(cameraPosition - vWorldPos);
  float fogF = 1.0 - exp(-uFogD * uFogD * dist * dist);
  col = mix(col, uFog, clamp(fogF * 0.45, 0.0, 0.70));

  gl_FragColor = vec4(col * alpha, alpha);
}`;

// ---------------------------------------------------------------------------
// 4. Warm Amber-Orange & Gold Ballistic Sparks
// ---------------------------------------------------------------------------
const SPARK_VS = /* glsl */`
#define MAX_B ${MAX_BURSTS}
#define PER_S ${SPARKS_PER_BURST}
attribute float aBurst;
attribute float aSid;

uniform vec4 uOrigin[MAX_B];
uniform vec4 uQuat[MAX_B];
uniform vec4 uState[MAX_B];
uniform vec4 uExtra[MAX_B];

varying vec2 vUv;
varying vec4 vMeta;        // x: age01, y: heatSeed, z: heavy, w: 0
varying vec3 vWorldPos;

${SHARED_GLSL}

void main() {
  int bi = int(aBurst + 0.5);
  vec4 st = uState[bi];
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (st.x < 0.0 || st.y <= 1e-4) return;
  float k = clamp(st.x / st.y, 0.0, 1.0);
  if (k >= 1.0) return;

  float heavy = st.z;
  if (heavy < 0.5 && aSid >= 9.5) return; // normal parry: 10 crisp sparks; heavy: 28 sparks

  vec4 org = uOrigin[bi];
  float sc = max(0.05, org.w);
  float sSeed = hash11(st.w * 131.9 + aSid * 17.3 + 0.47);
  float h1 = hash11(sSeed * 19.7 + 0.3);
  float h2 = hash11(sSeed * 41.3 + 0.9);
  float h3 = hash11(sSeed * 67.1 + 1.7);

  // Cone direction forward along +Z (flies right through the outer wind halo!)
  float spSlots = heavy > 0.5 ? ${SPARKS_PER_BURST}.0 : 10.0;
  float az = (aSid / spSlots) * 6.2831853 + st.w * 6.283 + (h1 - 0.5) * 0.7;
  float tilt = mix(0.20, 0.94, pow(max(1e-4, h2), 0.72));
  vec3 dirL = vec3(cos(az) * sin(tilt), sin(az) * sin(tilt), cos(tilt));

  float t = st.x;
  float speed0 = sc * (heavy > 0.5 ? 1.15 : 0.82) * mix(9.5, 22.0, h3);
  float drag = mix(3.4, 5.8, h1);
  float disp = speed0 * (1.0 - exp(-drag * t)) / drag;
  float speedNow = speed0 * exp(-drag * t);

  vec4 q = uQuat[bi];
  vec3 posW = org.xyz + turn(q, dirL * (0.14 * sc + disp));
  posW.y -= 2.2 * t * t;
  vec3 velW = turn(q, dirL * speedNow) + vec3(0.0, -4.4 * t, 0.0);

  float vl = length(velW);
  vec3 fwd = vl > 1e-4 ? velW / vl : vec3(0.0, 1.0, 0.0);
  vec3 toCam = cameraPosition - posW;
  float cl = length(toCam);
  toCam = cl > 1e-4 ? toCam / cl : vec3(0.0, 0.0, 1.0);
  vec3 side = cross(fwd, toCam);
  float sl = length(side);
  side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);

  float fadeW = 1.0 - smoothstep(0.55, 1.0, k);
  float halfW = sc * mix(0.034, 0.080, h2) * fadeW;
  float halfL = clamp(speedNow * 0.032, halfW * 1.4, sc * 0.42) * fadeW;

  vec3 wp = posW + fwd * (position.y * halfL) + side * (position.x * halfW);
  vUv = position.xy;
  vMeta = vec4(k, h3, heavy, 0.0);
  vWorldPos = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const SPARK_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD;

varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vWorldPos;

void main() {
  // Crisp diamond-needle fleck (0 at edges, bright orange-gold heart)
  float ax = abs(vUv.x);
  float ay = abs(vUv.y);
  float d = ax * 1.05 + ay * 0.92;
  if (d >= 0.98) discard;

  float k = vMeta.x;
  float hotness = vMeta.y;
  float lifeFade = 1.0 - smoothstep(0.62, 1.0, k);

  float body = 1.0 - smoothstep(0.45, 0.96, d);
  float core = 1.0 - smoothstep(0.08, 0.44, d);

  // Rich ember-orange outline/body so sparks read on Light Studio + golden HDR heart
  vec3 deepEmber  = vec3(0.84, 0.24, 0.04);
  vec3 animeAmber = vec3(1.26, 0.56, 0.14);
  vec3 whiteGold  = vec3(1.42, 1.22, 0.78);
  vec3 col = mix(deepEmber, animeAmber, smoothstep(0.15, 0.65, body));
  col = mix(col, whiteGold, core * (0.45 + 0.45 * hotness) * (1.0 - k * 0.65));

  float alpha = body * lifeFade;
  if (alpha <= 0.008) discard;

  float dist = length(cameraPosition - vWorldPos);
  float fogF = 1.0 - exp(-uFogD * uFogD * dist * dist);
  col = mix(col, uFog, clamp(fogF * 0.35, 0.0, 0.60));

  gl_FragColor = vec4(col * alpha, alpha);
}`;

// ---------------------------------------------------------------------------
// Geometry Builders & Shared Blending
// ---------------------------------------------------------------------------
const PREMUL_BLEND = {
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};

function makeRingBaseGeometry(radialSegs = 48, ringSegs = 5) {
  const pos = [];
  const idx = [];
  for (let j = 0; j <= ringSegs; j++) {
    const v = j / ringSegs;
    const r = 0.14 + 0.86 * v;
    for (let i = 0; i <= radialSegs; i++) {
      const ang = (i / radialSegs) * TAU;
      pos.push(Math.cos(ang), Math.sin(ang), r);
    }
  }
  const stride = radialSegs + 1;
  for (let j = 0; j < ringSegs; j++) {
    for (let i = 0; i < radialSegs; i++) {
      const a = j * stride + i;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  return geo;
}

function makeRibbonBaseGeometry(uSegs = 18) {
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let i = 0; i <= uSegs; i++) {
    const u = i / uSegs;
    pos.push(u, -1, 0, u, 1, 0);
    uvs.push(u, 0, u, 1);
  }
  for (let i = 0; i < uSegs; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  return geo;
}

function toVec3(v, target, fallback = [0, 0, 1]) {
  if (!v) return target.set(fallback[0], fallback[1], fallback[2]);
  if (v.isVector3) return target.copy(v);
  if (Array.isArray(v)) return target.set(v[0] ?? fallback[0], v[1] ?? fallback[1], v[2] ?? fallback[2]);
  return target.set(v.x ?? fallback[0], v.y ?? fallback[1], v.z ?? fallback[2]);
}

const Z_AXIS = new THREE.Vector3(0, 0, 1);

export function createVfxImpactBurst({
  heightAt = () => 0,
  fog = { colour: [0.83, 0.86, 0.90], density: 0.011 },
  seed = 20261206,
} = {}) {
  const object = new THREE.Group();
  object.name = 'vfx-impact-burst-root';

  let rngS = (seed >>> 0) || 1;
  const rnd = () => {
    rngS = (rngS * 1664525 + 1013904223) >>> 0;
    return rngS / 4294967296;
  };

  const fogCol = fog.colour?.isColor
    ? fog.colour.clone()
    : new THREE.Color(...(fog.colour || [0.83, 0.86, 0.90]));
  const sharedFog = {
    uFog: { value: fogCol },
    uFogD: { value: fog.density ?? 0.011 },
  };

  const makeVec4Arr = (n, x = 0, y = 0, z = 0, w = 0) =>
    Array.from({ length: n }, () => new THREE.Vector4(x, y, z, w));

  const sharedUniforms = {
    uOrigin: { value: makeVec4Arr(MAX_BURSTS, 0, 0, 0, 1) },
    uQuat:   { value: makeVec4Arr(MAX_BURSTS, 0, 0, 0, 1) },
    uState:  { value: makeVec4Arr(MAX_BURSTS, -1, 0.5, 0, 0) },
    uExtra:  { value: makeVec4Arr(MAX_BURSTS, 0, 0, 0, 0) },
    ...sharedFog,
  };

  // ---- 1) Ring Mesh (MAX_BURSTS * 2) ----
  const ringBase = makeRingBaseGeometry(48, 5);
  const ringGeo = new THREE.InstancedBufferGeometry();
  ringGeo.index = ringBase.index;
  ringGeo.setAttribute('position', ringBase.attributes.position);
  const ringBurst = new Float32Array(MAX_BURSTS * 2);
  const ringKind  = new Float32Array(MAX_BURSTS * 2);
  for (let b = 0; b < MAX_BURSTS; b++) {
    ringBurst[b * 2] = b;     ringKind[b * 2] = 0;
    ringBurst[b * 2 + 1] = b; ringKind[b * 2 + 1] = 1;
  }
  ringGeo.setAttribute('aBurst', new THREE.InstancedBufferAttribute(ringBurst, 1));
  ringGeo.setAttribute('aKind',  new THREE.InstancedBufferAttribute(ringKind, 1));
  ringGeo.instanceCount = MAX_BURSTS * 2;
  const ringMesh = new THREE.Mesh(
    ringGeo,
    new THREE.ShaderMaterial({ vertexShader: RING_VS, fragmentShader: RING_FS, uniforms: sharedUniforms, ...PREMUL_BLEND })
  );
  ringMesh.frustumCulled = false;
  ringMesh.visible = false;
  ringMesh.renderOrder = 8;
  object.add(ringMesh);

  // ---- 2) Ribbon Mesh (MAX_BURSTS * 14) ----
  const ribBase = makeRibbonBaseGeometry(18);
  const ribGeo = new THREE.InstancedBufferGeometry();
  ribGeo.index = ribBase.index;
  ribGeo.setAttribute('position', ribBase.attributes.position);
  ribGeo.setAttribute('uv', ribBase.attributes.uv);
  const ribCount = MAX_BURSTS * RIBBONS_PER_BURST;
  const ribBurst = new Float32Array(ribCount);
  const ribId    = new Float32Array(ribCount);
  for (let b = 0; b < MAX_BURSTS; b++) {
    for (let r = 0; r < RIBBONS_PER_BURST; r++) {
      const k = b * RIBBONS_PER_BURST + r;
      ribBurst[k] = b;
      ribId[k] = r;
    }
  }
  ribGeo.setAttribute('aBurst', new THREE.InstancedBufferAttribute(ribBurst, 1));
  ribGeo.setAttribute('aRid',   new THREE.InstancedBufferAttribute(ribId, 1));
  ribGeo.instanceCount = ribCount;
  const ribbonMesh = new THREE.Mesh(
    ribGeo,
    new THREE.ShaderMaterial({ vertexShader: RIBBON_VS, fragmentShader: RIBBON_FS, uniforms: sharedUniforms, ...PREMUL_BLEND })
  );
  ribbonMesh.frustumCulled = false;
  ribbonMesh.visible = false;
  ribbonMesh.renderOrder = 9;
  object.add(ribbonMesh);

  // ---- 3) Lance + Contact Starburst Flash Mesh (MAX_BURSTS * 2) ----
  const quad = new THREE.PlaneGeometry(2, 2);
  const lanceGeo = new THREE.InstancedBufferGeometry();
  lanceGeo.index = quad.index;
  lanceGeo.setAttribute('position', quad.attributes.position);
  lanceGeo.setAttribute('aBurst', new THREE.InstancedBufferAttribute(ringBurst, 1));
  lanceGeo.setAttribute('aKind',  new THREE.InstancedBufferAttribute(ringKind, 1));
  lanceGeo.instanceCount = MAX_BURSTS * 2;
  const lanceMesh = new THREE.Mesh(
    lanceGeo,
    new THREE.ShaderMaterial({ vertexShader: LANCE_VS, fragmentShader: LANCE_FS, uniforms: sharedUniforms, ...PREMUL_BLEND })
  );
  lanceMesh.frustumCulled = false;
  lanceMesh.visible = false;
  lanceMesh.renderOrder = 9;
  object.add(lanceMesh);

  // ---- 4) Warm Ballistic Sparks Mesh (MAX_BURSTS * 28) ----
  const sparkGeo = new THREE.InstancedBufferGeometry();
  sparkGeo.index = quad.index;
  sparkGeo.setAttribute('position', quad.attributes.position);
  const sparkCount = MAX_BURSTS * SPARKS_PER_BURST;
  const spBurst = new Float32Array(sparkCount);
  const spId    = new Float32Array(sparkCount);
  for (let b = 0; b < MAX_BURSTS; b++) {
    for (let s = 0; s < SPARKS_PER_BURST; s++) {
      const k = b * SPARKS_PER_BURST + s;
      spBurst[k] = b;
      spId[k] = s;
    }
  }
  sparkGeo.setAttribute('aBurst', new THREE.InstancedBufferAttribute(spBurst, 1));
  sparkGeo.setAttribute('aSid',   new THREE.InstancedBufferAttribute(spId, 1));
  sparkGeo.instanceCount = sparkCount;
  const sparkMesh = new THREE.Mesh(
    sparkGeo,
    new THREE.ShaderMaterial({ vertexShader: SPARK_VS, fragmentShader: SPARK_FS, uniforms: sharedUniforms, ...PREMUL_BLEND })
  );
  sparkMesh.frustumCulled = false;
  sparkMesh.visible = false;
  sparkMesh.renderOrder = 10;
  object.add(sparkMesh);

  // ---- Slot State ----
  const slots = Array.from({ length: MAX_BURSTS }, (_, i) => ({
    i, active: false, age: -1, life: 0.5,
  }));
  const tmpPos = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();

  function burst(pos, normal, {
    heavy = true,
    scale = 1.0,
    life = heavy ? 0.50 : 0.30,
    pierce = false,
  } = {}) {
    let slot = slots.find((s) => !s.active);
    if (!slot) {
      slot = slots.reduce((oldest, cur) => (cur.age / cur.life > oldest.age / oldest.life ? cur : oldest));
    }

    toVec3(pos, tmpPos, [0, 1.1, 0]);
    toVec3(normal, tmpDir, [0, 0, 1]);
    if (tmpDir.lengthSq() < 1e-6) tmpDir.set(0, 0, 1);
    else tmpDir.normalize();

    tmpQuat.setFromUnitVectors(Z_AXIS, tmpDir);

    slot.active = true;
    slot.age = 0;
    slot.life = Math.max(0.08, life);

    const groundY = heightAt(tmpPos.x, tmpPos.z);
    sharedUniforms.uOrigin.value[slot.i].set(tmpPos.x, tmpPos.y, tmpPos.z, scale);
    sharedUniforms.uQuat.value[slot.i].set(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    sharedUniforms.uState.value[slot.i].set(0, slot.life, heavy ? 1 : 0, rnd());
    sharedUniforms.uExtra.value[slot.i].set(pierce ? 1 : 0, groundY, 0, 0);

    ringMesh.visible = ribbonMesh.visible = lanceMesh.visible = sparkMesh.visible = true;
  }

  function update(dt) {
    if (!dt || dt <= 0) return;
    let any = false;
    for (const s of slots) {
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        s.age = -1;
        sharedUniforms.uState.value[s.i].x = -1;
        continue;
      }
      sharedUniforms.uState.value[s.i].x = s.age;
      any = true;
    }
    ringMesh.visible = ribbonMesh.visible = lanceMesh.visible = sparkMesh.visible = any;
  }

  function setFog({ colour, density } = {}) {
    if (colour) {
      if (colour.isColor) sharedFog.uFog.value.copy(colour);
      else if (Array.isArray(colour)) sharedFog.uFog.value.setRGB(colour[0], colour[1], colour[2]);
    }
    if (density !== undefined) sharedFog.uFogD.value = density;
  }

  function clear() {
    for (const s of slots) {
      s.active = false;
      s.age = -1;
      sharedUniforms.uState.value[s.i].set(-1, 0.5, 0, 0);
    }
    ringMesh.visible = ribbonMesh.visible = lanceMesh.visible = sparkMesh.visible = false;
  }

  function warm(renderer) {
    const was = [ringMesh.visible, ribbonMesh.visible, lanceMesh.visible, sparkMesh.visible];
    ringMesh.visible = ribbonMesh.visible = lanceMesh.visible = sparkMesh.visible = true;
    const cam = new THREE.PerspectiveCamera();
    renderer.compile(object, cam);
    [ringMesh.visible, ribbonMesh.visible, lanceMesh.visible, sparkMesh.visible] = was;
  }

  return {
    object,
    burst,
    update,
    setFog,
    clear,
    isActive: () => ringMesh.visible,
    warm,
  };
}
