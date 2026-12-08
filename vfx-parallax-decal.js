/* ==========================================================================
   vfx-parallax-decal.js  —  Unreal Material-Graph 5-Layer Parallax Depth
   Ground Decals & Radial Cooling / Sublimation Mask (🔥 Molten Magma Chasm
   & ❄️ Deep Translucent Glacier Ice).

   One job: render terrain-conforming ground impact decals with real
   view-dependent 5-layer Steep Parallax Depth Interior Mapping so walking or
   orbiting around the blast reveals deep glowing magma caverns beneath black
   volcanic crust (🔥, cooling organically from outer rim inward over time)
   and deep layered translucent glacier cracks & trapped frost bubbles beneath
   a glossy reflective ice surface (❄️, sublimating organically inward).

   Zero idle draw calls (0 draws when no decals active; max 6 concurrent
   terrain-conforming decals).

   Public API:
     const decals = createVfxParallaxDecal({ heightAt, fog, sunDir });
     vfxRoot.add(decals.object);
     decals.lavaCrater(pos, { radius, duration, heavy });
     decals.iceLake(pos, { radius, duration, heavy });
     decals.update(dt);
     decals.setFog({ colour, density });
     decals.clear();
     decals.warm(renderer);
     decals.isActive();
   ========================================================================== */
import * as THREE from 'three';

const MAX_SLOTS = 6;      // (4 until 5 Dec 2026: the fire's quick shots leave a small scorch each, 2.2 s of it, two a second)
const GRID_SEG = 20;

const DECAL_VS = /* glsl */`
varying vec2 vLocal;    // -1..1 across decal disc
varying vec3 vWorldPos;
varying vec3 vWorldNorm;

void main() {
  vLocal = uv * 2.0 - 1.0;
  vWorldPos = position;
  vWorldNorm = normalize(normal);
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

const DECAL_FS = /* glsl */`
uniform float uT;
uniform float uAge;      // 0..1 normalized decal lifetime
uniform float uRadius;
uniform float uHeavy;
uniform float uMode;     // 0 = 🔥 Molten Parallax Magma + Cooling Mask, 1 = ❄️ Parallax Glacier Ice
uniform float uSeed;
uniform vec3 uSun;
uniform vec3 uFog;
uniform float uFogD;

varying vec2 vLocal;
varying vec3 vWorldPos;
varying vec3 vWorldNorm;

float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x),
    mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float fbm(vec2 p) {
  return vnoise(p) * 0.54
       + vnoise(p * 2.07 + vec2(11.3, -7.1)) * 0.30
       + vnoise(p * 4.19 + vec2(-5.2, 13.7)) * 0.16;
}

// Sharp cellular crack distance (returns 0 along razor cracks, 1 inside plate centers)
float crackPattern(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = vec2(h21(i + g + 1.3), h21(i + g + 7.9));
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; }
      else if (d < d2) { d2 = d; }
    }
  }
  return sqrt(d2) - sqrt(d1); // 0 right on sharp Voronoi crack edges!
}

// True Planckian Blackbody HDR Fire Ramp (>1.1 feeds Selective HDR Bloom without white-out!)
vec3 blackbodyMagma(float temp) {
  vec3 basalt  = vec3(0.032, 0.028, 0.032);
  vec3 dullRed = vec3(0.38,  0.035, 0.006);
  vec3 crimson = vec3(1.05,  0.14,  0.012);
  vec3 orange  = vec3(1.85,  0.48,  0.04);
  vec3 gold    = vec3(2.45,  1.38,  0.28);
  vec3 white   = vec3(2.95,  2.28,  1.25);
  vec3 c = mix(basalt, dullRed, smoothstep(0.08, 0.28, temp));
  c = mix(c, crimson, smoothstep(0.28, 0.50, temp));
  c = mix(c, orange,  smoothstep(0.50, 0.72, temp));
  c = mix(c, gold,    smoothstep(0.72, 0.90, temp));
  c = mix(c, white,   smoothstep(0.90, 1.08, temp));
  return c;
}

void main() {
  float rad = length(vLocal);
  if (rad > 1.0) discard;

  // Build clean tangent basis on terrain surface for true 3D view-angle Parallax!
  vec3 N = normalize(vWorldNorm);
  vec3 T = normalize(cross(vec3(0.0, 0.0, 1.0), N) + vec3(1e-4, 0.0, 0.0));
  vec3 B = normalize(cross(N, T));
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSun);

  // Tangent-space view ray slope (clamped gently at extreme grazing angles to avoid streak artifacts)
  float vDotN = max(0.28, abs(dot(V, N)));
  vec2 parDir = vec2(dot(V, T), dot(V, B)) / vDotN;
  parDir = parDir / max(1.0, length(parDir) * 0.42); // soft horizon limit

  // Organic jagged impact boundary (never a stiff geometric circle!)
  float ang = atan(vLocal.y, vLocal.x);
  vec2 seedOff = vec2(uSeed * 19.3, uSeed * 31.7);
  float edgeNoise = fbm(vLocal * 3.1 + seedOff) * 0.34 + sin(ang * 5.0 + uSeed * 9.0) * 0.04;
  float maskR = rad - edgeNoise * 0.42;
  float appear = smoothstep(0.0, 0.055, uAge);
  float endFade = 1.0 - smoothstep(0.82, 1.0, uAge);
  float rimAlpha = (1.0 - smoothstep(0.56, 0.88, maskR)) * appear * endFade;
  if (rimAlpha < 0.01) discard;

  vec2 baseUv = vLocal * (2.6 + 0.6 * uHeavy) + seedOff;
  vec3 col = vec3(0.0);
  float alpha = rimAlpha;

  if (uMode < 0.5) {
    // =========================================================================
    // 🔥 MODE 0: 5-LAYER PARALLAX DEEP MOLTEN MAGMA CHASM + RADIAL COOLING MASK
    // =========================================================================
    float topCrack = crackPattern(baseUv * 1.15 + fbm(baseUv * 1.4) * 0.45);
    // Sculpted basalt plates with wide glowing chasm cracks in center & branching veins to outer rim!
    float pitOpen = (1.0 - smoothstep(0.10, 0.54, maskR)) * (0.28 + 0.12 * uHeavy);
    float crackMask = 1.0 - smoothstep(0.02 + pitOpen * 0.08, 0.14 + pitOpen * 0.24, topCrack);
    float deepCavern = clamp(crackMask + (1.0 - smoothstep(0.03, 0.24, maskR)) * 0.55, 0.0, 1.0);

    // 5-Layer Steep Parallax Raymarch looking DOWN into the subterranean magma chasm!
    vec3 magmaAcc = vec3(0.0);
    float weightSum = 0.0;
    for (int layer = 1; layer <= 5; layer++) {
      float z = float(layer) * 0.20; // 0.20 .. 1.00 depth steps
      vec2 pUv = baseUv - parDir * (z * 0.52);
      // Convective subterranean magma flow + swirling slag islands
      float flowT = uT * (0.35 + 0.12 * z);
      vec2 flowUv = pUv * (1.25 + z * 0.35) + vec2(flowT * 0.32, -flowT * 0.24);
      float lavaF = fbm(flowUv + vec2(fbm(flowUv * 1.4), -fbm(flowUv * 1.3 + 4.1)) * 0.65);
      float wallCrack = crackPattern(pUv * (1.25 + z * 0.22));
      float wallMask = smoothstep(0.05, 0.24, wallCrack) * (1.0 - z * 0.28);
      float layerBright = smoothstep(0.28, 0.86, lavaF) * (1.06 - z * 0.36);

      // Animated Radial Cooling Mask: cools organically from outer rim inward into crusted black rock!
      float coolProgress = smoothstep(0.04, 0.94, uAge);
      float radialCool = coolProgress * (0.26 + rad * 1.15) + (1.0 - lavaF) * 0.28 * coolProgress;
      float ignFlash = exp(-uAge * 7.5) * 0.22;
      float layerTemp = clamp((0.58 + 0.50 * layerBright) - radialCool + ignFlash - z * 0.14, 0.0, 1.06);

      vec3 lCol = blackbodyMagma(layerTemp);
      float w = (1.0 - z * 0.45) * (0.55 + 0.65 * (1.0 - wallMask));
      magmaAcc += lCol * w;
      weightSum += w;
    }
    vec3 deepMagmaCol = magmaAcc / max(weightSum, 0.001);

    // Surface fractured volcanic obsidian/basalt crust around the open chasm
    float surfNoise = fbm(baseUv * 2.8);
    float ndl = clamp(dot(N, L) * 0.55 + 0.45, 0.0, 1.0);
    vec3 crustCol = vec3(0.042, 0.036, 0.040) * (0.55 + 0.85 * ndl) * (0.78 + 0.42 * surfNoise);
    float coolEdge = 1.0 - smoothstep(0.14, 0.86, uAge + rad * 0.34);
    float rimGlow = (1.0 - smoothstep(0.03, 0.20, topCrack)) * coolEdge;
    crustCol += blackbodyMagma(0.26 + rimGlow * 0.48) * rimGlow * 0.72;

    col = mix(crustCol, deepMagmaCol, deepCavern);
    float cliffAO = smoothstep(0.0, 0.28, deepCavern) * (1.0 - smoothstep(0.28, 0.72, deepCavern));
    col *= (1.0 - cliffAO * 0.42);

    alpha = rimAlpha * clamp(0.72 + deepCavern * 0.28, 0.0, 1.0);
  } else if (uMode < 1.5) {
    // =========================================================================
    // ❄️ MODE 1: 5-LAYER PARALLAX DEEP TRANSLUCENT GLACIER ICE + FROST SUBLIMATION
    // =========================================================================
    // Radial sublimation mask eats organically from jagged outer frost rim inward!
    float sublWave = smoothstep(0.56, 0.99, uAge);
    float sublNoise = fbm(baseUv * 2.2 + vec2(3.1, -5.4));
    float iceField = clamp((1.0 - maskR * 0.85) + sublNoise * 0.35, 0.0, 1.35);
    float iceRemain = smoothstep(sublWave * 1.25, sublWave * 1.25 + 0.18, iceField);
    alpha = rimAlpha * iceRemain;
    if (alpha < 0.015) discard;

    // 5-Layer Steep Parallax Interior Mapping looking DEEP into solid thick translucent ice!
    vec3 abyssCol = vec3(0.022, 0.115, 0.28);
    vec3 interiorAcc = abyssCol;
    float crackEnergy = 0.0;

    for (int layer = 1; layer <= 5; layer++) {
      float z = float(layer) * 0.20; // 0.20 .. 1.00 depth beneath glassy top!
      vec2 pUv = baseUv - parDir * (z * 0.65);

      // Sharp subsurface internal ice fracture planes suspended at depth z
      float subCrack = crackPattern(pUv * (1.15 + z * 0.45) + vec2(z * 4.7, -z * 3.1));
      float crackLine = 1.0 - smoothstep(0.010, 0.095, subCrack);

      // Suspended frozen air-bubble veils / frost wisps trapped inside the thick ice!
      float frostCloud = fbm(pUv * (2.2 + z * 0.9) + vec2(-z * 6.3, z * 5.1));
      float bubbles = pow(smoothstep(0.52, 0.88, frostCloud), 2.0);

      // Deeper layers attenuate into rich midnight glacier sapphire; shallower cracks shine bright aqua!
      vec3 depthTint = mix(vec3(0.55, 0.94, 1.18), vec3(0.06, 0.30, 0.62), z);
      float atten = exp(-z * 1.25);

      interiorAcc += depthTint * (crackLine * 0.92 + bubbles * 0.45) * atten;
      crackEnergy += crackLine * atten;
    }

    // Top glassy ice surface: sharp fracture scratches + crisp sunlight specular mirror glint!
    float topCrack = crackPattern(baseUv * 1.35);
    float topLine = 1.0 - smoothstep(0.008, 0.075, topCrack);
    float rimeNoise = fbm(baseUv * 3.6);
    float outerRime = smoothstep(0.32, 0.78, maskR) * smoothstep(0.36, 0.74, rimeNoise);

    // Subtle perturbed surface normal along surface frost scratches for realistic icy glints!
    float dC = crackPattern(baseUv * 1.35 + vec2(0.03, 0.0)) - topCrack;
    float dCy = crackPattern(baseUv * 1.35 + vec2(0.0, 0.03)) - topCrack;
    vec3 surfN = normalize(N + T * (dC * 2.2) + B * (dCy * 2.2));
    vec3 H = normalize(L + V);
    float ndv = clamp(abs(dot(surfN, V)), 0.0, 1.0);
    float fres = pow(1.0 - ndv, 2.8);
    float specSharp = pow(max(dot(surfN, H), 0.0), 88.0) * 2.15;
    float specBroad = pow(max(dot(surfN, H), 0.0), 18.0) * 0.34;

    // Combine deep parallax sapphire interior + glowing internal cracks + glassy top specular + outer rime frost
    col = interiorAcc;
    col = mix(col, vec3(0.78, 0.95, 1.05), outerRime * 0.55);
    float impactSurge = exp(-uAge * 5.5);
    float hdrCrack = topLine * (0.85 + 1.05 * impactSurge) + crackEnergy * (0.24 + 0.45 * impactSurge);
    col += vec3(0.45, 0.98, 1.38) * hdrCrack;
    col += vec3(0.62, 0.92, 1.18) * fres * 0.55;
    col += vec3(1.15, 1.35, 1.50) * specSharp + vec3(0.55, 0.85, 1.05) * specBroad;
    float sublRim = (1.0 - smoothstep(0.02, 0.24, iceRemain)) * smoothstep(0.52, 0.75, uAge);
    col += vec3(0.85, 1.45, 1.95) * sublRim;

    alpha *= clamp(0.88 + topLine * 0.12, 0.0, 1.0);
  } else {
    // =========================================================================
    // 💧 MODE 2: OCEAN-PERIWINKLE SHIMMERING CAUSTICS & GLOSSY MIRROR PUDDLE
    //    (Dual-layer domain-warped parallax caustics + capillary wave mirror!)
    // =========================================================================
    float dryWave = smoothstep(0.55, 0.99, uAge);
    float dryNoise = fbm(baseUv * 1.9 + vec2(-2.4, 4.7));
    float poolField = clamp((1.0 - maskR * 0.88) + dryNoise * 0.30, 0.0, 1.32);
    float wetHalo    = smoothstep(dryWave * 1.18, dryWave * 1.18 + 0.26, poolField);
    float puddleBody = smoothstep(dryWave * 1.24 + 0.10, dryWave * 1.24 + 0.24, poolField);
    alpha = rimAlpha * wetHalo;
    if (alpha < 0.015) discard;

    // 1) Concentric harmonic ripples + organic cross-capillary waves for living surface shimmer
    float ripWave1 = sin(rad * 22.0 - uT * 9.8 + fbm(baseUv * 2.2) * 1.4);
    float ripWave2 = sin(rad * 36.0 - uT * 13.5 + 1.7) * 0.45;
    float ripEnv = (1.0 - smoothstep(0.08, 0.94, rad)) * (0.28 + 0.72 * exp(-uAge * 1.85));
    float ripple = (ripWave1 + ripWave2) * ripEnv;
    vec2 radDir = rad > 1e-4 ? vLocal / rad : vec2(0.0);
    vec2 capUv = baseUv * 2.3 + vec2(uT * 0.42, -uT * 0.36);
    float capX = fbm(capUv) - 0.5;
    float capY = fbm(capUv + vec2(7.3, -4.1)) - 0.5;

    // 2) Perturbed glossy water normal for crisp Fresnel Sky Mirror Reflection & sun sparkles
    vec3 surfN = normalize(N + T * (radDir.x * ripple * 0.24 + capX * 0.14) + B * (radDir.y * ripple * 0.24 + capY * 0.14));
    vec3 H = normalize(L + V);
    float ndv = clamp(abs(dot(surfN, V)), 0.0, 1.0);
    float fres = pow(max(1e-4, 1.0 - ndv), 2.8);

    // Unified Ocean-Periwinkle sky reflection gradient across the wet mirror
    vec3 R = reflect(-V, surfN);
    float skyT = clamp(R.y * 0.65 + 0.35, 0.0, 1.0);
    vec3 skyRefl = mix(vec3(0.36, 0.62, 1.02), vec3(0.92, 0.96, 1.04), smoothstep(0.12, 0.85, skyT));

    // 3) Rich Marine-Sapphire to Luminous Azure pool base + soft Periwinkle iridescence
    vec3 deepPool    = vec3(0.028, 0.14, 0.38);
    vec3 shallowPool = vec3(0.14, 0.44, 0.90);
    vec3 periSheen   = vec3(0.48, 0.44, 1.12);
    float depthFrac = smoothstep(0.05, 0.75, puddleBody) * (1.0 - smoothstep(0.25, 0.90, rad) * 0.55);
    vec3 waterCol = mix(shallowPool, deepPool, depthFrac);
    float sheenMix = clamp(0.16 + fres * 0.34 + 0.16 * sin(ang * 2.0 + uSeed * 11.0 + uT * 0.8), 0.06, 0.52);
    waterCol = mix(waterCol, periSheen, sheenMix);

    // 4) Combine mirror sky reflection + damp outer earth rim FIRST so caustics read vividly over it!
    col = mix(waterCol, skyRefl, clamp(0.14 + fres * 0.66, 0.0, 0.78) * puddleBody);
    vec3 dampTint = vec3(0.025, 0.055, 0.13);
    col = mix(dampTint, col, puddleBody);

    // 5) Dual-Layer Domain-Warped Parallax Underwater Caustics Web (curved organic liquid light!)
    vec2 drift = radDir * (-uT * 0.24);
    vec2 cUv1 = baseUv * 0.92 - parDir * 0.16;
    vec2 wA = vec2(fbm(cUv1 * 1.15 + vec2(uT * 0.28, -uT * 0.21)), fbm(cUv1 * 1.15 + vec2(-uT * 0.24, uT * 0.31) + 4.7));
    float c1 = crackPattern(cUv1 * 1.55 + (wA - 0.5) * 1.55 + drift);
    float web1 = exp(-c1 * c1 * 56.0);

    vec2 cUv2 = baseUv * 1.18 - parDir * 0.36;
    vec2 wB = vec2(fbm(cUv2 * 1.22 + vec2(-uT * 0.22, uT * 0.26) + 9.2), fbm(cUv2 * 1.22 + vec2(uT * 0.29, uT * 0.18) - 3.4));
    float c2 = crackPattern(cUv2 * 1.85 + (wB - 0.5) * 1.45 - drift * 0.72);
    float web2 = exp(-c2 * c2 * 38.0);

    float causticNodes = pow(max(1e-4, clamp(web1 * web2 * 2.6, 0.0, 1.0)), 1.25);
    float causticFade = smoothstep(0.08, 0.50, puddleBody) * (1.0 - smoothstep(0.44, 0.95, rad) * 0.60);
    float surge = 0.84 + 0.40 * exp(-uAge * 2.2);
    vec3 caustCol = vec3(0.38, 0.76, 1.26) * web1 * 0.66
                  + vec3(0.58, 0.52, 1.26) * web2 * 0.52
                  + vec3(1.16, 1.24, 1.38) * causticNodes * 0.58;
    col += caustCol * causticFade * surge;

    // 6) Crisp Mirror Sun Specular + Dancing Wave Crest Glints + Delicate Shoreline Foam
    float specSharp = pow(max(dot(surfN, H), 0.0), 120.0) * 1.45 * puddleBody;
    float ripGlint  = smoothstep(0.66, 0.98, ripWave1) * ripEnv * (0.28 + 0.55 * fres) * puddleBody;
    col += vec3(1.18, 1.24, 1.36) * specSharp;
    col += vec3(0.86, 0.94, 1.18) * ripGlint * 0.58;

    float foamNoise = fbm(baseUv * 5.2 + vec2(uT * 0.22, -uT * 0.18));
    float shoreRing = smoothstep(0.02, 0.16, puddleBody) * (1.0 - smoothstep(0.16, 0.36, puddleBody));
    float shoreBubbles = shoreRing * smoothstep(0.48, 0.78, foamNoise);
    col = mix(col, vec3(0.95, 0.98, 1.00), shoreBubbles * 0.75);

    col = min(col, vec3(1.36));
    alpha *= mix(0.36, clamp(0.64 + fres * 0.22 + shoreBubbles * 0.18, 0.0, 0.88), puddleBody);
  }

  // Distance fog
  float dist = length(cameraPosition - vWorldPos);
  float fogF = 1.0 - exp(-uFogD * uFogD * dist * dist);
  col = mix(col, uFog, clamp(fogF * 0.52, 0.0, 0.72));

  gl_FragColor = vec4(col, alpha);
}
`;

function makeDecalSlot(sharedFog, sharedSun) {
  const vc = (GRID_SEG + 1) * (GRID_SEG + 1);
  const posArr = new Float32Array(vc * 3);
  const norArr = new Float32Array(vc * 3);
  const uvArr  = new Float32Array(vc * 2);
  const idx = [];
  const stride = GRID_SEG + 1;

  for (let j = 0; j <= GRID_SEG; j++) {
    for (let i = 0; i <= GRID_SEG; i++) {
      const k = j * stride + i;
      uvArr[k * 2]     = i / GRID_SEG;
      uvArr[k * 2 + 1] = j / GRID_SEG;
      norArr[k * 3 + 1] = 1;
    }
  }
  for (let j = 0; j < GRID_SEG; j++) {
    for (let i = 0; i < GRID_SEG; i++) {
      const a = j * stride + i;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(posArr, 3);
  const norAttr = new THREE.BufferAttribute(norArr, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  norAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('normal', norAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  geo.setIndex(idx);

  const uniforms = {
    uT: { value: 0 },
    uAge: { value: 0 },
    uRadius: { value: 3.4 },
    uHeavy: { value: 0 },
    uMode: { value: 0 },
    uSeed: { value: 0.37 },
    uSun: sharedSun,
    uFog: sharedFog.colour,
    uFogD: sharedFog.density,
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: DECAL_VS,
    fragmentShader: DECAL_FS,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -6,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 1;

  return {
    mesh, geo, mat, uniforms, posArr, norArr, posAttr, norAttr,
    active: false, age: 0, duration: 5.0,
  };
}

export function createVfxParallaxDecal({
  heightAt = () => 0,
  fog = { colour: [0.83, 0.86, 0.90], density: 0.011 },
  sunDir = new THREE.Vector3(0.42, 0.80, 0.44).normalize(),
} = {}) {
  const object = new THREE.Group();
  object.name = 'vfx-parallax-decal-root';

  const fogCol = fog.colour?.isColor ? fog.colour.clone() : new THREE.Color(...(fog.colour || [0.83, 0.86, 0.90]));
  const sharedFog = { colour: { value: fogCol }, density: { value: fog.density ?? 0.011 } };
  const sharedSun = { value: sunDir.clone().normalize() };

  const slots = [];
  for (let i = 0; i < MAX_SLOTS; i++) {
    const s = makeDecalSlot(sharedFog, sharedSun);
    slots.push(s);
    object.add(s.mesh);
  }

  let nextSlot = 0;
  let seedStep = 1;
  let time = 0;

  function conformSlot(slot, cx, cz, radius) {
    const stride = GRID_SEG + 1;
    const eps = 0.14;
    for (let j = 0; j <= GRID_SEG; j++) {
      const lz = (j / GRID_SEG) * 2 - 1;
      for (let i = 0; i <= GRID_SEG; i++) {
        const lx = (i / GRID_SEG) * 2 - 1;
        const wx = cx + lx * radius;
        const wz = cz + lz * radius;
        const wy = heightAt(wx, wz) + 0.032;

        const k = (j * stride + i) * 3;
        slot.posArr[k]     = wx;
        slot.posArr[k + 1] = wy;
        slot.posArr[k + 2] = wz;

        // Terrain normal via central difference for accurate Parallax tangent basis on hills!
        const hx = heightAt(wx + eps, wz) - heightAt(wx - eps, wz);
        const hz = heightAt(wx, wz + eps) - heightAt(wx, wz - eps);
        const nx = -hx, ny = 2 * eps, nz = -hz;
        const nl = Math.hypot(nx, ny, nz) || 1;
        slot.norArr[k]     = nx / nl;
        slot.norArr[k + 1] = ny / nl;
        slot.norArr[k + 2] = nz / nl;
      }
    }
    slot.posAttr.needsUpdate = true;
    slot.norAttr.needsUpdate = true;
  }

  function spawn(pos, mode, { radius = 3.2, duration = 5.4, heavy = false } = {}) {
    // Reuse an inactive slot first, else oldest slot
    let s = slots.find((sl) => !sl.active);
    if (!s) {
      s = slots[nextSlot % MAX_SLOTS];
      nextSlot++;
    }
    seedStep = (seedStep * 1664525 + 1013904223) >>> 0;
    s.active = true;
    s.age = 0;
    s.duration = duration;
    s.uniforms.uAge.value = 0;
    s.uniforms.uRadius.value = radius;
    s.uniforms.uHeavy.value = heavy ? 1.0 : 0.0;
    s.uniforms.uMode.value = mode;
    s.uniforms.uSeed.value = (seedStep / 4294967296);
    conformSlot(s, pos[0], pos[2], radius);
    s.mesh.visible = true;
  }

  function lavaCrater(pos, opts = {}) {
    const heavy = !!opts.heavy;
    spawn(pos, 0, {
      radius: opts.radius ?? (heavy ? 4.35 : 2.85),
      duration: opts.duration ?? (heavy ? 5.8 : 4.4),
      heavy,
    });
  }

  function iceLake(pos, opts = {}) {
    const heavy = !!opts.heavy;
    spawn(pos, 1, {
      radius: opts.radius ?? (heavy ? 4.45 : 2.95),
      duration: opts.duration ?? (heavy ? 5.8 : 4.4),
      heavy,
    });
  }

  function waterPool(pos, opts = {}) {
    const heavy = !!opts.heavy;
    spawn(pos, 2, {
      radius: opts.radius ?? (heavy ? 4.65 : 3.05),
      duration: opts.duration ?? (heavy ? 6.0 : 4.5),
      heavy,
    });
  }

  function update(dt) {
    time += dt;
    for (let i = 0; i < MAX_SLOTS; i++) {
      const s = slots[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.duration) {
        s.active = false;
        s.mesh.visible = false;
      } else {
        s.uniforms.uT.value = time;
        s.uniforms.uAge.value = s.age / s.duration;
      }
    }
  }

  function setFog({ colour, density } = {}) {
    if (colour) {
      if (colour.isColor) fogCol.copy(colour);
      else fogCol.setRGB(colour[0], colour[1], colour[2]);
    }
    if (density !== undefined) sharedFog.density.value = density;
  }

  function clear() {
    for (const s of slots) {
      s.active = false;
      s.mesh.visible = false;
    }
  }

  function warm(renderer) {
    if (!renderer) return;
    const tmpScene = new THREE.Scene();
    const tmpCam = new THREE.PerspectiveCamera(45, 1, 0.1, 20);
    tmpCam.position.set(0, 2, 4);
    const s = slots[0];
    const prevVis = s.mesh.visible;
    s.mesh.visible = true;
    tmpScene.add(s.mesh);
    renderer.compile(tmpScene, tmpCam);
    s.mesh.visible = prevVis;
    object.add(s.mesh);
  }

  return {
    object,
    lavaCrater,
    iceLake,
    waterPool,
    update,
    setFog,
    clear,
    warm,
    isWaterActive: () => slots.some((s) => s.active && s.uniforms.uMode.value > 1.5),
    isActive: () => slots.some((s) => s.active),
  };
}
