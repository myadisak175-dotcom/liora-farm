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

function makeLayer(maxCount, fragShader, sharedUniforms, renderOrder) {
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
    vertexShader: CURL_VS,
    fragmentShader: fragShader,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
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
  object.add(fireLayer.mesh, iceLayer.mesh, waterLayer.mesh);

  const fireList = [];
  const iceList = [];
  const waterList = [];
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
    fireLayer.mesh.visible = false;  fireLayer.geo.instanceCount = 0;
    iceLayer.mesh.visible = false;   iceLayer.geo.instanceCount = 0;
    waterLayer.mesh.visible = false; waterLayer.geo.instanceCount = 0;
  }

  function warm(renderer) {
    if (!renderer) return;
    const tmpScene = new THREE.Scene();
    const tmpCam = new THREE.PerspectiveCamera(45, 1, 0.1, 20);
    tmpCam.position.set(0, 1, 4);
    const meshes = [fireLayer.mesh, iceLayer.mesh, waterLayer.mesh];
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
    update,
    setFog,
    clear,
    warm,
    isActive: () => fireList.length > 0 || iceList.length > 0 || waterList.length > 0,
  };
}
