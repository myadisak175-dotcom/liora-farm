/* ==========================================================================
   vfx-anime-smoke.js  —  3D Japanese Sakuga Cel-Shaded Anime Smoke VFX Kit (3 Dec 2026)
   Inspired by Moimoimoi Studio (`SCN005 - LMNT005`:
   `Screenshot_20261204_042809_Pinterest.jpg` & `Screenshot_20261204_042812_Pinterest.jpg`):

   One job: render chunky, liquid-inked 3D cel-shaded anime smoke billows with
   fused single-silhouette hand-drawn outlines, internal depth-step overlap fold
   creases, velocity squash-and-stretch tendrils, pinch-off droplets, circular
   sakuga hole-dissolve, and sharp radial flash spikes — usable standalone or
   composited cleanly into any EffectComposer pipeline in Liora Farm.

   How the 3D Sakuga Pipeline works:
     1) Offscreen Nearest-Filtered Half-Float Signed-Depth G-Buffer (`smokeRT`):
          R = +viewZ (smoke surface) | -viewZ (depth-tag occluder) | 0 (sky)
          G = stepped cel shade factor (light + smooth-max lobe crevice + cluster AO)
          B = inner core flash heat (0..1)
          A = validity + hole-dissolve ink rim boost
     2) Main-scene instanced 3D radial flash spikes + core flash polygon (`object`)
        piercing out from behind inked smoke billows.
     3) Screen-space `ANIME_SMOKE_COMPOSITE_GLSL` (`compositeAnimeSmoke(...)`):
        - 3-band flat graphic cel shading (`uShadow -> uMidShadow -> uLit -> uRim`)
        - Sub-pixel AA outer ink silhouette (never bleeding over foreground occluders!)
        - Internal overlap crease ink lines wherever a foreground billow crosses over
          a deeper billow (`dz > max(0.32, viewZ * 0.020)`)
        - 0 draws/passes when no smoke particles are active.

   Usage:
     const smoke = createVfxAnimeSmoke({ heightAt, seed });
     scene.add(smoke.object);
     smoke.setOccluder('sphere', sphereProxyMesh);
     smoke.crestBurst([-1.2, 0.2, 0.4], { radius: 2.65, scale: 1.0 });
     smoke.explosion([0, 0.8, 0], { scale: 1.0 });
     smoke.groundWave([0, 0, 0], { radius: 6.5 });
     smoke.puff([0, 0.5, 0], { ... });
     // Every frame before EffectComposer:
     const hasSmoke = smoke.renderMask(renderer, camera);
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32 } from './stylized-nature.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// Palette RGB triplets calibrated for LinearSRGBColorSpace EffectComposer display output
export const ANIME_SMOKE_PALETTES = {
  ink: {
    id: 'ink',
    label: '🖤 หมึกดำอนิเมะ',
    lit:       [0.235, 0.238, 0.262],
    midShadow: [0.105, 0.108, 0.122],
    shadow:    [0.038, 0.039, 0.048],
    rim:       [0.315, 0.320, 0.350],
    ink:       [0.018, 0.018, 0.024],
    glow:      [0.98,  0.98,  1.00],
    glowMix:   0.0,
    spike:     [0.97,  0.97,  0.99],
  },
  white: {
    id: 'white',
    label: '☁️ ขาวฟุ้งอนิเมะ',
    lit:       [0.92, 0.93, 0.95],
    midShadow: [0.54, 0.59, 0.67],
    shadow:    [0.25, 0.29, 0.36],
    rim:       [1.00, 1.00, 1.00],
    ink:       [0.06, 0.07, 0.10],
    glow:      [1.00, 1.00, 1.00],
    glowMix:   0.0,
    spike:     [1.00, 1.00, 1.00],
  },
  ember: {
    id: 'ember',
    label: '🔥 ควันไฟเขม่า',
    lit:       [0.29, 0.19, 0.16],
    midShadow: [0.14, 0.08, 0.065],
    shadow:    [0.05, 0.03, 0.032],
    rim:       [0.44, 0.26, 0.18],
    ink:       [0.02, 0.012, 0.014],
    glow:      [1.36, 0.72, 0.14], // selective HDR (> 1.02 bloom)
    glowMix:   0.96,
    spike:     [1.28, 0.86, 0.28],
  },
  aqua: {
    id: 'aqua',
    label: '❄️ ควันเวทฟ้าวีวี่',
    lit:       [0.42, 0.80, 0.96],
    midShadow: [0.13, 0.36, 0.62],
    shadow:    [0.045, 0.10, 0.24],
    rim:       [0.74, 0.95, 1.00],
    ink:       [0.02, 0.04, 0.10],
    glow:      [1.04, 1.34, 1.40], // selective HDR ice glow
    glowMix:   0.95,
    spike:     [1.06, 1.32, 1.38],
  },
};

function resolvePalette(p) {
  if (typeof p === 'string') return ANIME_SMOKE_PALETTES[p] || ANIME_SMOKE_PALETTES.ink;
  if (p && p.lit) return p;
  return ANIME_SMOKE_PALETTES.ink;
}

// Reusable GLSL helper for ShaderPass compositing
export const ANIME_SMOKE_COMPOSITE_GLSL = /* glsl */`
vec3 compositeAnimeSmoke(
  vec3 sceneCol,
  sampler2D tSmoke,
  vec2 uv,
  vec2 invRes,
  float inkWidth,
  vec3 uLit,
  vec3 uMidShadow,
  vec3 uShadow,
  vec3 uRim,
  vec3 uInk,
  vec3 uGlow,
  float uGlowMix
) {
  vec4 d = texture2D(tSmoke, uv);
  bool isSmoke = d.r > 0.001;
  bool isOcc   = d.r < -0.001;
  float myZ    = abs(d.r);

  // Subtle distance-scaled ink weight so foreground close puffs carry bolder sakuga brush lines
  float distScale = isSmoke ? clamp(9.5 / max(myZ, 3.0), 0.75, 1.32) : 1.0;
  vec2 rStep = invRes * inkWidth * distScale;

  // 8-tap ring directions
  vec2 dirs[8];
  dirs[0] = vec2( 1.0,  0.0);
  dirs[1] = vec2(-1.0,  0.0);
  dirs[2] = vec2( 0.0,  1.0);
  dirs[3] = vec2( 0.0, -1.0);
  dirs[4] = vec2( 0.7071,  0.7071);
  dirs[5] = vec2(-0.7071,  0.7071);
  dirs[6] = vec2( 0.7071, -0.7071);
  dirs[7] = vec2(-0.7071, -0.7071);

  if (isSmoke) {
    float outerHits = 0.0;
    float crease = 0.0;
    float occContact = 0.0;

    for (int i = 0; i < 8; i++) {
      vec2 suv = clamp(uv + dirs[i] * rStep, 0.0005, 0.9995);
      vec4 dn = texture2D(tSmoke, suv);
      if (abs(dn.r) <= 0.001) {
        outerHits += 1.0;
      } else if (dn.r < -0.001) {
        float occZ = -dn.r;
        if (occZ > myZ + 0.025) outerHits += 1.0;
        else occContact = 1.0;
      } else {
        float dz = dn.r - myZ;
        float thresh = max(0.28, myZ * 0.019);
        crease = max(crease, smoothstep(thresh, thresh * 1.68, dz));
      }
    }

    float holeInk = smoothstep(0.68, 0.94, d.a);
    float edgeInk = smoothstep(0.0, 1.25, outerHits) * 0.96;
    float contactInk = occContact * 0.90;
    float inkMask = clamp(max(max(edgeInk, contactInk), max(crease * 0.94, holeInk)), 0.0, 1.0);

    // 3-step graphic cel ramp + crisp shadow terminator
    float s = d.g;
    vec3 body = mix(uShadow, uMidShadow, smoothstep(0.32, 0.36, s));
    body = mix(body, uLit, smoothstep(0.49, 0.53, s));
    body = mix(body, uRim, smoothstep(0.83, 0.87, s) * 0.65);

    if (d.b > 0.05) {
      float coreK = smoothstep(0.38, 0.60, d.b) * uGlowMix;
      body = mix(body, uGlow, coreK);
    }

    return mix(body, uInk, inkMask);
  }

  // Non-smoke pixel (sky or background occluder): draw smooth outer anti-aliased ink fringe
  float bgZ = isOcc ? myZ : 1e5;
  float frontSmoke = 0.0;
  for (int i = 0; i < 8; i++) {
    vec2 suv = clamp(uv + dirs[i] * rStep * 0.88, 0.0005, 0.9995);
    vec4 dn = texture2D(tSmoke, suv);
    if (dn.r > 0.001 && dn.r < bgZ - 0.015) {
      frontSmoke += 1.0;
    }
  }
  float aaInk = smoothstep(0.08, 0.56, frontSmoke / 8.0);
  return mix(sceneCol, uInk, aaInk);
}
`;

export function createVfxAnimeSmoke({
  heightAt = () => 0,
  seed = 20261204,
  maxPuffs = 180,
  maxSpikes = 40,
} = {}) {
  const rng = mulberry32(seed);
  const rand = (a, b) => a + (b - a) * rng();

  let currentPal = ANIME_SMOKE_PALETTES.ink;
  const lightDir = new THREE.Vector3(0.60, 0.72, 0.36).normalize();

  // ---- Offscreen Signed-Depth Smoke G-Buffer ----
  let rtW = 640;
  let rtH = 480;
  const smokeRT = new THREE.WebGLRenderTarget(rtW, rtH, {
    type: THREE.HalfFloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: true,
    stencilBuffer: false,
  });

  const smokeScene = new THREE.Scene();
  const clearColor = new THREE.Color(0x000000);

  // Depth-Tag Occluder Material (writes -viewZ in Red channel)
  const occMat = new THREE.ShaderMaterial({
    vertexShader: /* glsl */`
      varying float vViewZ;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewZ = max(0.01, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying float vViewZ;
      void main() {
        gl_FragColor = vec4(-vViewZ, 0.0, 0.0, 0.0);
      }`,
    depthTest: true,
    depthWrite: true,
    blending: THREE.NoBlending,
    side: THREE.FrontSide,
  });

  const occluders = new Map();
  function syncOccluderTransform(entry) {
    const src = entry.source;
    const dst = entry.proxy;
    src.updateWorldMatrix(true, false);
    dst.matrix.copy(src.matrixWorld);
    dst.matrixAutoUpdate = false;
    dst.visible = src.visible;
  }

  function setOccluder(id, srcMesh) {
    removeOccluder(id);
    if (!srcMesh || !srcMesh.geometry) return;
    const proxy = new THREE.Mesh(srcMesh.geometry, occMat);
    proxy.frustumCulled = false;
    proxy.matrixAutoUpdate = false;
    smokeScene.add(proxy);
    const entry = { source: srcMesh, proxy };
    syncOccluderTransform(entry);
    occluders.set(id, entry);
  }

  function removeOccluder(id) {
    const prev = occluders.get(id);
    if (!prev) return;
    smokeScene.remove(prev.proxy);
    occluders.delete(id);
  }

  // ---- 1. Instanced 3D Cauliflower Billows (`IcosahedronGeometry(1, 4)`) ----
  const baseIco = new THREE.IcosahedronGeometry(1, 4);
  const puffGeo = new THREE.InstancedBufferGeometry();
  puffGeo.index = baseIco.index;
  puffGeo.attributes.position = baseIco.attributes.position;
  puffGeo.attributes.normal = baseIco.attributes.normal;

  const aPosScale = new Float32Array(maxPuffs * 4); // x, y, z, radius
  const aVelSpin  = new Float32Array(maxPuffs * 4); // vx, vy, vz, spinPhase
  const aLifeMeta = new Float32Array(maxPuffs * 4); // ageNorm, dissolve, heat, kind (0 tendril, 1 billow, 2 chip)
  const aSeedAO   = new Float32Array(maxPuffs * 4); // seed, clusterAO, stretchGain, creaseScale

  const attrPosScale = new THREE.InstancedBufferAttribute(aPosScale, 4).setUsage(THREE.DynamicDrawUsage);
  const attrVelSpin  = new THREE.InstancedBufferAttribute(aVelSpin, 4).setUsage(THREE.DynamicDrawUsage);
  const attrLifeMeta = new THREE.InstancedBufferAttribute(aLifeMeta, 4).setUsage(THREE.DynamicDrawUsage);
  const attrSeedAO   = new THREE.InstancedBufferAttribute(aSeedAO, 4).setUsage(THREE.DynamicDrawUsage);

  puffGeo.setAttribute('aPosScale', attrPosScale);
  puffGeo.setAttribute('aVelSpin', attrVelSpin);
  puffGeo.setAttribute('aLifeMeta', attrLifeMeta);
  puffGeo.setAttribute('aSeedAO', attrSeedAO);
  puffGeo.instanceCount = 0;

  const puffMat = new THREE.ShaderMaterial({
    uniforms: {
      uLightDir: { value: lightDir },
    },
    vertexShader: /* glsl */`
      attribute vec4 aPosScale, aVelSpin, aLifeMeta, aSeedAO;
      varying vec3 vWorldN, vLocalPos;
      varying float vViewZ, vCrevice, vAO, vDissolve, vHeat, vSeed, vKind;

      float smax(float a, float b, float k) {
        float h = clamp(0.5 + 0.5 * (b - a) / max(k, 1e-4), 0.0, 1.0);
        return mix(a, b, h) + k * h * (1.0 - h);
      }

      // Rotates unit sphere dir slightly per seed/spin so no two clouds share lobe axes
      vec3 rotDir(vec3 d, float seed, float spin) {
        float c1 = cos(seed * 2.13 + spin), s1 = sin(seed * 2.13 + spin);
        float c2 = cos(seed * 1.37 - spin * 0.4), s2 = sin(seed * 1.37 - spin * 0.4);
        vec3 p = vec3(d.x * c1 - d.z * s1, d.y, d.x * s1 + d.z * c1);
        return vec3(p.x, p.y * c2 - p.z * s2, p.y * s2 + p.z * c2);
      }

      // Smooth-max 5-lobe cauliflower puff with real convex caps & sharp concave valleys!
      vec2 evalBillow(vec3 dir, float seed, float spin, float kind, float creaseScale) {
        if (kind > 1.5) {
          // Liquid pinch-off droplet / ink chip
          float drop = 1.0 + 0.12 * sin(dir.y * 3.1 + seed) + 0.08 * cos(dir.x * 2.7 - seed);
          return vec2(drop, 0.0);
        }
        vec3 q = rotDir(dir, seed, spin);
        vec3 l0 = normalize(vec3( 0.82,  0.52,  0.22));
        vec3 l1 = normalize(vec3(-0.75,  0.48,  0.44));
        vec3 l2 = normalize(vec3( 0.14,  0.76, -0.63));
        vec3 l3 = normalize(vec3(-0.34, -0.58, -0.74));
        vec3 l4 = normalize(vec3( 0.48, -0.46,  0.74));

        float d0 = max(0.0, dot(q, l0) * 0.5 + 0.5);
        float d1 = max(0.0, dot(q, l1) * 0.5 + 0.5);
        float d2 = max(0.0, dot(q, l2) * 0.5 + 0.5);
        float d3 = max(0.0, dot(q, l3) * 0.5 + 0.5);
        float d4 = max(0.0, dot(q, l4) * 0.5 + 0.5);

        float smoothness = kind < 0.5 ? 0.22 : 0.14;
        float mx = smax(d0, d1, smoothness);
        mx = smax(mx, d2, smoothness);
        mx = smax(mx, d3, smoothness);
        mx = smax(mx, d4, smoothness);

        // Crevice valley measure: drops toward 1 in tucked saddle seams between spherical lobes
        float rawMax = max(max(d0, d1), max(d2, max(d3, d4)));
        float second = 0.0;
        if (d0 < rawMax - 1e-4) second = max(second, d0);
        if (d1 < rawMax - 1e-4) second = max(second, d1);
        if (d2 < rawMax - 1e-4) second = max(second, d2);
        if (d3 < rawMax - 1e-4) second = max(second, d3);
        if (d4 < rawMax - 1e-4) second = max(second, d4);
        float valley = smoothstep(0.18, 0.0, abs(rawMax - second)) * creaseScale;

        float amp = kind < 0.5 ? 0.24 : 0.34;
        float disp = 0.78 + amp * pow(max(mx, 1e-4), 1.35);
        return vec2(disp, valley);
      }

      vec3 applyStretch(vec3 p, vec3 velDir, float stretch, float kind) {
        float par = dot(p, velDir);
        vec3 perp = p - velDir * par;
        // Squash radially slightly while stretching boldly along motion trajectory (+ asymmetric teardrop bias)
        float squash = 1.0 / sqrt(max(1.0 + stretch * 0.42, 1.0));
        float tipPull = kind < 0.5 && par < 0.0 ? 0.65 : 1.0;
        return velDir * (par * (1.0 + stretch) * tipPull) + perp * squash;
      }

      void main() {
        vec3 pos = aPosScale.xyz;
        float rad = max(0.01, aPosScale.w);
        vec3 vel = aVelSpin.xyz;
        float spin = aVelSpin.w;
        float ageN = aLifeMeta.x;
        float dissolve = aLifeMeta.y;
        float heat = aLifeMeta.z;
        float kind = aLifeMeta.w;
        float seed = aSeedAO.x;
        float clusterAO = aSeedAO.y;
        float stretchGain = aSeedAO.z;
        float creaseScale = aSeedAO.w;

        vec3 dir = normalize(position);
        float vLen = length(vel);
        vec3 vDir = vLen > 1e-3 ? vel / vLen : vec3(0.0, 1.0, 0.0);
        float stretch = clamp(vLen * stretchGain * (1.0 - smoothstep(0.15, 0.92, ageN) * 0.45), 0.0, 1.65);

        vec2 ev = evalBillow(dir, seed, spin, kind, creaseScale);
        vec3 p0 = applyStretch(dir * ev.x * rad, vDir, stretch, kind);

        // Tangent finite differences for authentic displaced cel normals!
        vec3 upRef = abs(dir.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
        vec3 t1 = normalize(cross(upRef, dir));
        vec3 t2 = normalize(cross(dir, t1));
        vec3 d1 = normalize(dir + t1 * 0.045);
        vec3 d2 = normalize(dir + t2 * 0.045);
        vec3 p1 = applyStretch(d1 * evalBillow(d1, seed, spin, kind, creaseScale).x * rad, vDir, stretch, kind);
        vec3 p2 = applyStretch(d2 * evalBillow(d2, seed, spin, kind, creaseScale).x * rad, vDir, stretch, kind);
        vec3 locN = cross(p1 - p0, p2 - p0);
        float nl = length(locN);
        vec3 dispN = nl > 1e-4 ? locN / nl : dir;

        vec3 wPos = pos + p0;
        vec4 mv = viewMatrix * modelMatrix * vec4(wPos, 1.0);
        vViewZ = max(0.01, -mv.z);
        vWorldN = normalize(mat3(modelMatrix) * dispN);
        vLocalPos = dir * ev.x;
        vCrevice = ev.y;
        vAO = clusterAO;
        vDissolve = dissolve;
        vHeat = heat;
        vSeed = seed;
        vKind = kind;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uLightDir;
      varying vec3 vWorldN, vLocalPos;
      varying float vViewZ, vCrevice, vAO, vDissolve, vHeat, vSeed, vKind;

      // Fast 3D circular pocket dissolve field (zero loops, phone-safe)
      float holeErode3D(vec3 p) {
        vec3 q = p * 2.05 + vec3(vSeed * 3.1, -vSeed * 2.4, vSeed * 1.7);
        vec3 w = sin(q.yzx * 1.45 + cos(q * 1.15)) * 0.42;
        vec3 c = q + w;
        float b1 = (sin(c.x * 2.1) * cos(c.y * 2.1) + cos(c.z * 2.1)) * 0.25 + 0.5;
        float b2 = (cos(c.x * 4.2 + 1.3) * sin(c.y * 4.2 - 0.7) * cos(c.z * 4.2)) * 0.28 + 0.5;
        return clamp(b1 * 0.62 + b2 * 0.38, 0.0, 1.0);
      }

      void main() {
        float holeRim = 0.0;
        if (vDissolve > 0.015) {
          float er = holeErode3D(vLocalPos);
          if (er < vDissolve) discard;
          holeRim = smoothstep(vDissolve + 0.14, vDissolve + 0.005, er);
        }

        vec3 N = normalize(vWorldN);
        float ndotl = dot(N, normalize(uLightDir)) * 0.5 + 0.5;
        // Organic painted brush irregularity near terminator only (clean flat fills inside zones)
        float brushBias = (sin(vLocalPos.x * 3.7 + vSeed * 2.1) * cos(vLocalPos.y * 3.1 - vSeed)) * 0.055;
        float shade = ndotl * (1.0 - vCrevice * 0.36) * vAO + brushBias;
        if (vKind > 1.5) shade *= 0.62; // keep tiny pinch-off droplets crisp dark ink like 042809!

        gl_FragColor = vec4(
          vViewZ,
          clamp(shade, 0.02, 1.0),
          clamp(vHeat, 0.0, 1.0),
          clamp(0.50 + 0.50 * holeRim, 0.50, 1.0)
        );
      }`,
    depthTest: true,
    depthWrite: true,
    blending: THREE.NoBlending,
    side: THREE.FrontSide,
  });

  const smokeMesh = new THREE.Mesh(puffGeo, puffMat);
  smokeMesh.frustumCulled = false;
  smokeScene.add(smokeMesh);

  // ---- 2. Main-Scene Sharp 3D Anime Flash Spikes & Core Starburst (`object`) ----
  const root = new THREE.Group();
  root.name = 'vfx-anime-smoke';

  // Camera-facing tapered 3D spike diamond geometry along +Y axis [0..1]
  const spPos = new Float32Array([
    0.0, 0.0,  0.0,
   -0.5, 0.24, 0.0,
    0.5, 0.24, 0.0,
    0.0, 1.0,  0.0,
    0.0, 0.24,-0.32,
    0.0, 0.24, 0.32,
  ]);
  const spIdx = [
    0, 2, 1,  1, 2, 3,
    0, 4, 3,  0, 3, 5,
    1, 4, 3,  2, 3, 5,
  ];
  const spBaseGeo = new THREE.BufferGeometry();
  spBaseGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  spBaseGeo.setIndex(spIdx);

  const spikeGeo = new THREE.InstancedBufferGeometry();
  spikeGeo.index = spBaseGeo.index;
  spikeGeo.attributes.position = spBaseGeo.attributes.position;

  const sOrigin = new Float32Array(maxSpikes * 4); // x, y, z, width
  const sDirLen = new Float32Array(maxSpikes * 4); // dx, dy, dz, len
  const sLife   = new Float32Array(maxSpikes * 4); // env, seed, isCore, 0
  const attrSOrigin = new THREE.InstancedBufferAttribute(sOrigin, 4).setUsage(THREE.DynamicDrawUsage);
  const attrSDirLen = new THREE.InstancedBufferAttribute(sDirLen, 4).setUsage(THREE.DynamicDrawUsage);
  const attrSLife   = new THREE.InstancedBufferAttribute(sLife, 4).setUsage(THREE.DynamicDrawUsage);
  spikeGeo.setAttribute('aOrigin', attrSOrigin);
  spikeGeo.setAttribute('aDirLen', attrSDirLen);
  spikeGeo.setAttribute('aLife', attrSLife);
  spikeGeo.instanceCount = 0;

  const spikeMat = new THREE.ShaderMaterial({
    uniforms: {
      uSpike: { value: new THREE.Vector3(...currentPal.spike) },
      uInk:   { value: new THREE.Vector3(...currentPal.ink) },
    },
    vertexShader: /* glsl */`
      attribute vec4 aOrigin, aDirLen, aLife;
      varying vec2 vLoc;
      varying float vEnv;
      void main() {
        vec3 org = aOrigin.xyz;
        float w = aOrigin.w * aLife.x;
        vec3 dir = normalize(aDirLen.xyz);
        float len = aDirLen.w * aLife.x;
        vec3 toCam = normalize(cameraPosition - org);
        vec3 sideAxis = cross(toCam, dir);
        float sl = length(sideAxis);
        vec3 right = sl > 1e-4 ? sideAxis / sl : normalize(cross(vec3(0.0, 1.0, 0.0), dir));
        vec3 fwd = normalize(cross(dir, right));

        vec3 wp = org + dir * (position.y * len) + right * (position.x * w) + fwd * (position.z * w);
        vLoc = position.xy;
        vEnv = aLife.x;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSpike, uInk;
      varying vec2 vLoc;
      varying float vEnv;
      void main() {
        if (vEnv <= 0.02) discard;
        // Subtle crisp dark edge on wide spike shoulders, gleaming sharp tip
        float shoulder = abs(vLoc.x) > 0.34 && vLoc.y < 0.32 ? 1.0 : 0.0;
        vec3 col = mix(uSpike, uInk, shoulder * 0.25);
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: false,
    depthWrite: true,
    side: THREE.DoubleSide,
  });

  const spikeMesh = new THREE.Mesh(spikeGeo, spikeMat);
  spikeMesh.frustumCulled = false;
  spikeMesh.renderOrder = 1;
  spikeMesh.visible = false;
  root.add(spikeMesh);

  // Camera-facing jagged Starburst Flash Core (`coreMesh`) inside explosions
  const coreQuad = new THREE.PlaneGeometry(2, 2);
  const coreGeo = new THREE.InstancedBufferGeometry();
  coreGeo.index = coreQuad.index;
  coreGeo.attributes.position = coreQuad.attributes.position;
  coreGeo.attributes.uv = coreQuad.attributes.uv;

  const MAX_CORES = 8;
  const cOrigin = new Float32Array(MAX_CORES * 4); // x, y, z, radius
  const cMeta   = new Float32Array(MAX_CORES * 4); // env, spin, ageN, 0
  const attrCOrigin = new THREE.InstancedBufferAttribute(cOrigin, 4).setUsage(THREE.DynamicDrawUsage);
  const attrCMeta   = new THREE.InstancedBufferAttribute(cMeta, 4).setUsage(THREE.DynamicDrawUsage);
  coreGeo.setAttribute('aOrigin', attrCOrigin);
  coreGeo.setAttribute('aMeta', attrCMeta);
  coreGeo.instanceCount = 0;

  const coreMat = new THREE.ShaderMaterial({
    uniforms: {
      uSpike: { value: new THREE.Vector3(...currentPal.spike) },
    },
    vertexShader: /* glsl */`
      attribute vec4 aOrigin, aMeta;
      varying vec2 vQ;
      varying float vEnv, vSpin, vAgeN;
      void main() {
        vec3 org = aOrigin.xyz;
        float rad = aOrigin.w;
        vec3 fwd = normalize(cameraPosition - org);
        vec3 upRef = abs(fwd.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
        vec3 right = normalize(cross(upRef, fwd));
        vec3 up = normalize(cross(fwd, right));
        vec3 wp = org + right * (position.x * rad) + up * (position.y * rad);
        vQ = position.xy;
        vEnv = aMeta.x;
        vSpin = aMeta.y;
        vAgeN = aMeta.z;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSpike;
      varying vec2 vQ;
      varying float vEnv, vSpin, vAgeN;
      void main() {
        if (vEnv <= 0.02) discard;
        float r = length(vQ);
        float ang = (abs(vQ.x) + abs(vQ.y) > 1e-4 ? atan(vQ.y, vQ.x) : 0.0) + vSpin;
        float rays1 = pow(max(1e-4, abs(cos(ang * 4.5))), 2.6);
        float rays2 = pow(max(1e-4, abs(sin(ang * 7.0 + 0.6))), 3.4);
        float starR = (0.28 + 0.56 * max(rays1, rays2 * 0.85)) * vEnv;
        if (r > starR) discard;
        gl_FragColor = vec4(uSpike, 1.0);
      }`,
    transparent: false,
    depthWrite: true,
    side: THREE.DoubleSide,
  });

  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.frustumCulled = false;
  coreMesh.renderOrder = 2;
  coreMesh.visible = false;
  root.add(coreMesh);

  // ---- Simulation Pools ----
  const puffs = Array.from({ length: maxPuffs }, () => ({
    active: false,
    x: 0, y: 0, z: 0,
    vx: 0, vy: 0, vz: 0,
    ax: 0, ay: 0, az: 0,
    drag: 2.2,
    swirlSpeed: 0,
    swirlX: 0, swirlZ: 0,
    r0: 0.4, rPeak: 1.4, rEnd: 1.1,
    spin: 0, spinRate: 0.5,
    age: 0, life: 1.4,
    dissolveStart: 0.62,
    heat0: 0, heatDecay: 2.5,
    kind: 1, // 0 tendril, 1 billow, 2 chip
    ao: 1.0,
    stretch: 0.25,
    crease: 1.0,
    seed: 0,
    clampGround: false,
    pinchAt: 99,
    pinchCount: 0,
    pinched: false,
  }));
  let puffCursor = 0;

  const spikes = Array.from({ length: maxSpikes }, () => ({
    active: false,
    x: 0, y: 0, z: 0,
    dx: 0, dy: 1, dz: 0,
    width: 0.45, len: 3.0,
    age: 0, life: 0.35,
    seed: 0,
  }));
  let spikeCursor = 0;

  const cores = Array.from({ length: MAX_CORES }, () => ({
    active: false,
    x: 0, y: 0, z: 0,
    radius: 2.2,
    spin: 0,
    age: 0, life: 0.32,
  }));
  let coreCursor = 0;

  function allocPuff(opts) {
    const p = puffs[puffCursor];
    puffCursor = (puffCursor + 1) % maxPuffs;
    p.active = true;
    p.x = opts.x ?? 0; p.y = opts.y ?? 0; p.z = opts.z ?? 0;
    p.vx = opts.vx ?? 0; p.vy = opts.vy ?? 0; p.vz = opts.vz ?? 0;
    p.ax = opts.ax ?? 0; p.ay = opts.ay ?? 0.35; p.az = opts.az ?? 0;
    p.drag = opts.drag ?? 2.2;
    p.swirlSpeed = opts.swirlSpeed ?? 0;
    p.swirlX = opts.swirlX ?? p.x;
    p.swirlZ = opts.swirlZ ?? p.z;
    p.r0 = opts.r0 ?? 0.38;
    p.rPeak = opts.rPeak ?? 1.45;
    p.rEnd = opts.rEnd ?? 1.15;
    p.spin = opts.spin ?? rand(0, TAU);
    p.spinRate = opts.spinRate ?? rand(-0.6, 0.6);
    p.age = -(opts.delay ?? 0);
    p.life = opts.life ?? 1.5;
    p.dissolveStart = opts.dissolveStart ?? 0.62;
    p.heat0 = opts.heat ?? 0;
    p.heatDecay = opts.heatDecay ?? 2.4;
    p.kind = opts.kind ?? 1;
    p.ao = opts.ao ?? 1.0;
    p.stretch = opts.stretch ?? 0.25;
    p.crease = opts.crease ?? 1.0;
    p.seed = opts.seed ?? rand(0.1, 9.8);
    p.clampGround = !!opts.clampGround;
    p.pinchAt = opts.pinchAt ?? 99;
    p.pinchCount = opts.pinchCount ?? 0;
    p.pinched = false;
    return p;
  }

  function allocSpike(opts) {
    const s = spikes[spikeCursor];
    spikeCursor = (spikeCursor + 1) % maxSpikes;
    s.active = true;
    s.x = opts.x; s.y = opts.y; s.z = opts.z;
    const d = Math.hypot(opts.dx, opts.dy, opts.dz) || 1;
    s.dx = opts.dx / d; s.dy = opts.dy / d; s.dz = opts.dz / d;
    s.width = opts.width ?? 0.45;
    s.len = opts.len ?? 3.4;
    s.age = -(opts.delay ?? 0);
    s.life = opts.life ?? 0.34;
    s.seed = rand(0, 10);
    return s;
  }

  function allocCore(opts) {
    const c = cores[coreCursor];
    coreCursor = (coreCursor + 1) % MAX_CORES;
    c.active = true;
    c.x = opts.x; c.y = opts.y; c.z = opts.z;
    c.radius = opts.radius ?? 2.4;
    c.spin = opts.spin ?? rand(0, TAU);
    c.age = 0;
    c.life = opts.life ?? 0.34;
    return c;
  }

  // ---- High-Level Emitters ----

  /**
   * 1) `crestBurst`: Reproduces Moimoimoi Studio SCN005-LMNT005!
   * Fluid dark-inked smoke erupting from behind an object's curved upper-right rim,
   * forming overlapping charcoal cauliflower crowns, curving liquid S-tendril arm,
   * dark inner concave shadows, and pinched-off ink chips.
   */
  function crestBurst(origin, opts = {}) {
    const o = Array.isArray(origin) ? origin : [origin.x, origin.y, origin.z];
    const sc = opts.scale ?? 1.0;
    const ox = o[0], oy = o[1], oz = o[2];

    // Inner dark ink valley cluster right along the sphere's upper-right flank (AO = 0.28..0.44 -> jet black!)
    const basePts = [
      [-0.55,  1.92, -0.32, 0.92, 0.28],
      [ 0.32,  1.65, -0.18, 1.05, 0.32],
      [ 1.05,  0.92, -0.10, 0.96, 0.34],
      [ 1.52,  0.12, -0.22, 0.88, 0.26],
      [-0.08,  1.32,  0.22, 0.78, 0.42],
      [ 0.72,  0.65,  0.18, 0.84, 0.38],
    ];
    for (const [bx, by, bz, r, ao] of basePts) {
      allocPuff({
        x: ox + bx * sc, y: oy + by * sc, z: oz + bz * sc,
        vx: (bx * 0.8 + 0.5) * sc, vy: (by * 0.65 + 0.7) * sc, vz: bz * 0.6 * sc,
        ax: 0.25 * sc, ay: 0.75 * sc, az: 0.0,
        drag: 2.8,
        r0: r * 0.45 * sc, rPeak: r * 1.18 * sc, rEnd: r * 0.95 * sc,
        life: 1.95, dissolveStart: 0.64,
        kind: 1, ao, stretch: 0.14, crease: 1.15,
      });
    }

    // Hero Left-Crown Cauliflower Cluster (lit top lobes cascading down-left behind dark base!)
    const leftCrown = [
      [-0.42, 2.38, -0.12, 0.25, 1.55, 0.04, 1.18, 1.24],
      [-1.12, 2.48,  0.06, -0.45, 1.75, 0.12, 0.96, 1.18],
      [-0.85, 2.95, -0.25, -0.22, 2.15, -0.10, 0.86, 1.28],
      [ 0.15, 2.68, -0.05,  0.35, 1.85, 0.08, 1.02, 1.22],
    ];
    for (const [bx, by, bz, vx, vy, vz, r, ao] of leftCrown) {
      allocPuff({
        x: ox + bx * sc, y: oy + by * sc, z: oz + bz * sc,
        vx: vx * sc, vy: vy * sc, vz: vz * sc,
        ax: -0.2 * sc, ay: 0.85 * sc, az: 0.0,
        drag: 2.3,
        delay: 0.03,
        r0: r * 0.35 * sc, rPeak: r * 1.24 * sc, rEnd: r * 1.02 * sc,
        life: 2.05, dissolveStart: 0.62,
        kind: 1, ao, stretch: 0.12, crease: 1.25, pinchAt: 0.48, pinchCount: 1,
      });
    }

    // Sweeping Upper-Right Curved Tendril (Frame 1 stretched ink curve -> Frame 2 pinched cauliflower head!)
    const tendrilChain = [
      [1.12, 1.38,  0.15, 1.75, 0.92,  0.08, 0.56, 0.82, 0.00, 0],
      [1.62, 1.18,  0.22, 2.65, 0.45,  0.14, 0.58, 0.98, 0.02, 0],
      [2.04, 1.08,  0.28, 3.15, 0.88,  0.12, 0.66, 1.18, 0.04, 0],
      [2.16, 1.48,  0.26, 2.25, 2.85,  0.04, 0.84, 1.26, 0.05, 1],
      [2.05, 1.88,  0.14, 1.15, 3.65, -0.06, 0.68, 1.28, 0.07, 1],
    ];
    for (const [bx, by, bz, vx, vy, vz, r, ao, dly, kind] of tendrilChain) {
      allocPuff({
        x: ox + bx * sc, y: oy + by * sc, z: oz + bz * sc,
        vx: vx * sc, vy: vy * sc, vz: vz * sc,
        ax: -0.65 * sc, ay: 1.45 * sc, az: 0.0,
        drag: 2.5,
        delay: dly,
        r0: r * 0.38 * sc, rPeak: r * 1.15 * sc, rEnd: r * 0.92 * sc,
        life: 1.90, dissolveStart: 0.56,
        kind, ao, stretch: kind === 0 ? 0.28 : 0.16, crease: 1.2, pinchAt: 0.44, pinchCount: 1,
      });
    }

    // Lower-Right Cauliflower Plume Folding Downward Around Sphere Rim
    const rightFlank = [
      [1.72, 0.38, 0.18, 2.15, 0.35, 0.10, 0.86, 1.16],
      [1.92, -0.22, 0.12, 1.95, -0.45, 0.05, 0.94, 1.08],
      [1.46, 0.02, -0.15, 1.45, 0.18, -0.1, 0.72, 0.48],
    ];
    for (const [bx, by, bz, vx, vy, vz, r, ao] of rightFlank) {
      allocPuff({
        x: ox + bx * sc, y: oy + by * sc, z: oz + bz * sc,
        vx: vx * sc, vy: vy * sc, vz: vz * sc,
        ax: -0.25 * sc, ay: 0.55 * sc, az: 0.0,
        drag: 2.4,
        delay: 0.06,
        r0: r * 0.36 * sc, rPeak: r * 1.18 * sc, rEnd: r * 0.98 * sc,
        life: 2.0, dissolveStart: 0.64,
        kind: 1, ao, stretch: 0.14, crease: 1.25,
      });
    }

    // Immediate Erupting Ink Droplets / Chips shooting upward in the center gap (exact 042809 top!)
    for (let k = 0; k < 5; k++) {
      allocPuff({
        x: ox + rand(0.15, 0.95) * sc,
        y: oy + rand(2.3, 3.2) * sc,
        z: oz + rand(-0.2, 0.25) * sc,
        vx: rand(-0.4, 0.9) * sc,
        vy: rand(3.2, 4.9) * sc,
        vz: rand(-0.3, 0.3) * sc,
        ax: 0, ay: 0.4 * sc, az: 0,
        drag: 1.4,
        delay: 0.02 + k * 0.03,
        r0: rand(0.11, 0.18) * sc, rPeak: rand(0.14, 0.22) * sc, rEnd: 0.04 * sc,
        life: rand(0.95, 1.35), dissolveStart: 0.78,
        kind: 2, ao: 0.35, stretch: 0.24, crease: 0.3,
      });
    }
  }

  /**
   * 2) `explosion`: Bottom-right ref thumbnail of 042809!
   * Sharp radial star spikes + center jagged flash + billowing ring of dark inked clouds.
   */
  function explosion(origin, opts = {}) {
    const o = Array.isArray(origin) ? origin : [origin.x, origin.y, origin.z];
    const sc = opts.scale ?? 1.0;
    const ox = o[0], oy = o[1], oz = o[2];

    // Inner starburst flash core
    allocCore({ x: ox, y: oy, z: oz, radius: 3.1 * sc, life: opts.flashLife ?? 0.44 });

    // Sharp radial spikes piercing cleanly out beyond smoke rim
    const spikeN = opts.spikes ?? 14;
    for (let i = 0; i < spikeN; i++) {
      const a = (i / spikeN) * TAU + rand(-0.18, 0.18);
      const yTilt = i % 2 === 0 ? rand(-0.22, 0.48) : rand(0.28, 0.88);
      const horiz = Math.sqrt(Math.max(0.1, 1 - yTilt * yTilt));
      allocSpike({
        x: ox, y: oy, z: oz,
        dx: Math.cos(a) * horiz, dy: yTilt, dz: Math.sin(a) * horiz,
        width: rand(0.46, 0.86) * sc,
        len: rand(4.6, 6.8) * sc,
        life: rand(0.32, 0.48),
      });
    }

    // Ring & staggered shell of inked cauliflower billows leaving center pocket for starburst
    const count = opts.count ?? 24;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rand(-0.20, 0.20);
      const layer = i % 3;
      const elev = layer === 0 ? rand(-0.18, 0.34) : layer === 1 ? rand(0.28, 0.85) : rand(-0.42, 0.14);
      const rOff = (layer === 0 ? 1.55 : layer === 1 ? 1.30 : 1.08) * sc;
      const dx = Math.cos(a) * Math.cos(elev);
      const dy = Math.sin(elev);
      const dz = Math.sin(a) * Math.cos(elev);
      const spd = rand(3.8, 6.4) * sc;

      allocPuff({
        x: ox + dx * rOff, y: oy + Math.max(-0.2, dy * rOff), z: oz + dz * rOff,
        vx: dx * spd, vy: dy * spd + 0.8 * sc, vz: dz * spd,
        ax: 0, ay: 0.9 * sc, az: 0,
        drag: 2.55,
        delay: 0.03 + layer * 0.025,
        r0: rand(0.34, 0.52) * sc,
        rPeak: rand(1.18, 1.72) * sc,
        rEnd: rand(0.82, 1.24) * sc,
        life: rand(1.40, 1.90),
        dissolveStart: rand(0.55, 0.68),
        heat: opts.heat ?? 0.95,
        heatDecay: 2.6,
        kind: 1,
        ao: layer === 2 ? 0.58 : (i % 2 === 0 ? rand(0.72, 0.92) : rand(1.02, 1.26)),
        stretch: 0.16,
        crease: 1.22,
        pinchAt: 0.42,
        pinchCount: i % 3 === 0 ? 1 : 0,
      });
    }
  }

  /**
   * 3) `groundWave`: 360-degree rolling impact cloud ring skimming the ground.
   */
  function groundWave(origin, opts = {}) {
    const o = Array.isArray(origin) ? origin : [origin.x, origin.y, origin.z];
    const gy = Number.isFinite(o[1]) ? o[1] : heightAt(o[0], o[2]);
    const sc = opts.scale ?? 1.0;
    const count = opts.count ?? 24;
    const rad = opts.radius ?? 5.8;

    allocCore({ x: o[0], y: gy + 0.6 * sc, z: o[2], radius: 2.2 * sc, life: 0.28 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + rand(-0.2, 0.2);
      allocSpike({
        x: o[0], y: gy + 0.35 * sc, z: o[2],
        dx: Math.cos(a) * 0.92, dy: rand(0.18, 0.45), dz: Math.sin(a) * 0.92,
        width: 0.42 * sc, len: rand(3.2, 4.6) * sc, life: 0.32,
      });
    }

    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rand(-0.14, 0.14);
      const isLead = i % 2 === 0;
      const spd = (isLead ? rand(6.8, 9.2) : rand(4.2, 6.2)) * (rad / 5.8);
      const dx = Math.cos(a), dz = Math.sin(a);
      allocPuff({
        x: o[0] + dx * 0.65 * sc,
        y: gy + (isLead ? 0.45 : 0.72) * sc,
        z: o[2] + dz * 0.65 * sc,
        vx: dx * spd, vy: (isLead ? 0.9 : 2.1) * sc, vz: dz * spd,
        ax: -dx * 0.6, ay: 1.25 * sc, az: -dz * 0.6,
        drag: 2.4,
        delay: isLead ? 0 : 0.04,
        r0: rand(0.45, 0.65) * sc,
        rPeak: rand(1.15, 1.55) * sc,
        rEnd: rand(0.82, 1.15) * sc,
        life: rand(1.45, 1.95),
        dissolveStart: 0.60,
        heat: 0.65,
        heatDecay: 3.2,
        kind: 1,
        ao: isLead ? 1.15 : 0.85,
        stretch: 0.16,
        crease: 1.2,
        clampGround: true,
        pinchAt: 0.45,
        pinchCount: i % 5 === 0 ? 1 : 0,
      });
    }
  }

  /**
   * 4) `puff`: General emitter for rising plumes, dashes, and impacts.
   */
  function puff(origin, opts = {}) {
    const o = Array.isArray(origin) ? origin : [origin.x, origin.y, origin.z];
    return allocPuff({
      x: o[0], y: o[1], z: o[2],
      vx: opts.vx ?? 0, vy: opts.vy ?? 2.5, vz: opts.vz ?? 0,
      ax: opts.ax ?? 0, ay: opts.ay ?? 0.65, az: opts.az ?? 0,
      drag: opts.drag ?? 1.6,
      swirlSpeed: opts.swirlSpeed ?? 0,
      swirlX: opts.swirlX ?? o[0],
      swirlZ: opts.swirlZ ?? o[2],
      r0: opts.r0 ?? 0.42,
      rPeak: opts.rPeak ?? 1.45,
      rEnd: opts.rEnd ?? 1.10,
      life: opts.life ?? 1.65,
      dissolveStart: opts.dissolveStart ?? 0.58,
      heat: opts.heat ?? 0,
      kind: opts.kind ?? 1,
      ao: opts.ao ?? 1.10,
      stretch: opts.stretch ?? 0.18,
      crease: opts.crease ?? 1.2,
      pinchAt: opts.pinchAt ?? 0.48,
      pinchCount: opts.pinchCount ?? 0,
    });
  }

  function update(dt) {
    let activePuffCount = 0;
    let activeSpikeCount = 0;
    let activeCoreCount = 0;

    for (let i = 0; i < maxPuffs; i++) {
      const p = puffs[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age < 0) continue; // delayed spawn
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }

      const ageN = clamp(p.age / p.life, 0, 1);

      // Exponential velocity drag + buoyant acceleration + optional helical swirl
      const dFactor = Math.exp(-p.drag * dt);
      p.vx = p.vx * dFactor + p.ax * dt;
      p.vy = p.vy * dFactor + p.ay * dt;
      p.vz = p.vz * dFactor + p.az * dt;

      if (Math.abs(p.swirlSpeed) > 0.01) {
        const dx = p.x - p.swirlX;
        const dz = p.z - p.swirlZ;
        const rr = Math.hypot(dx, dz);
        if (rr > 0.05) {
          const tx = -dz / rr;
          const tz = dx / rr;
          p.vx += tx * p.swirlSpeed * dt;
          p.vz += tz * p.swirlSpeed * dt;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.spin += p.spinRate * dt;

      // Radius envelope: snappy sakuga pop-in -> full billowing hold -> subtle taper
      const pop = smooth(0.0, 0.14, ageN);
      const shrink = smooth(0.55, 1.0, ageN);
      const rad = mix(p.r0, p.rPeak, pop) * mix(1.0, p.rEnd / Math.max(p.rPeak, 0.05), shrink);

      if (p.clampGround) {
        const gy = heightAt(p.x, p.z);
        if (p.y < gy + rad * 0.42) {
          p.y = gy + rad * 0.42;
          if (p.vy < 0) p.vy *= -0.15;
        }
      }

      // Pinch off satellite liquid ink chips near peak expansion!
      if (!p.pinched && p.pinchCount > 0 && ageN >= p.pinchAt) {
        p.pinched = true;
        for (let c = 0; c < p.pinchCount; c++) {
          allocPuff({
            x: p.x + rand(-0.25, 0.25) * rad,
            y: p.y + rand(0.2, 0.65) * rad,
            z: p.z + rand(-0.25, 0.25) * rad,
            vx: p.vx * 1.15 + rand(-0.9, 0.9),
            vy: p.vy * 1.15 + rand(1.4, 2.6),
            vz: p.vz * 1.15 + rand(-0.9, 0.9),
            ax: 0, ay: 0.4, az: 0,
            drag: 1.5,
            r0: Math.max(0.08, rad * 0.18), rPeak: Math.max(0.11, rad * 0.22), rEnd: 0.04,
            life: rand(0.65, 1.05), dissolveStart: 0.72,
            kind: 2, ao: 0.42, stretch: 0.22, crease: 0.2,
          });
        }
      }

      const dissolve = ageN > p.dissolveStart
        ? smooth(p.dissolveStart, 0.98, ageN) * 0.96
        : 0.0;
      const heat = p.heat0 * Math.exp(-p.age * p.heatDecay);

      const j = activePuffCount++;
      aPosScale[j * 4 + 0] = p.x;
      aPosScale[j * 4 + 1] = p.y;
      aPosScale[j * 4 + 2] = p.z;
      aPosScale[j * 4 + 3] = rad;
      aVelSpin[j * 4 + 0]  = p.vx;
      aVelSpin[j * 4 + 1]  = p.vy;
      aVelSpin[j * 4 + 2]  = p.vz;
      aVelSpin[j * 4 + 3]  = p.spin;
      aLifeMeta[j * 4 + 0] = ageN;
      aLifeMeta[j * 4 + 1] = dissolve;
      aLifeMeta[j * 4 + 2] = heat;
      aLifeMeta[j * 4 + 3] = p.kind;
      aSeedAO[j * 4 + 0]   = p.seed;
      aSeedAO[j * 4 + 1]   = p.ao;
      aSeedAO[j * 4 + 2]   = p.stretch;
      aSeedAO[j * 4 + 3]   = p.crease;
    }

    puffGeo.instanceCount = activePuffCount;
    smokeMesh.visible = activePuffCount > 0;
    if (activePuffCount > 0) {
      attrPosScale.needsUpdate = true;
      attrVelSpin.needsUpdate = true;
      attrLifeMeta.needsUpdate = true;
      attrSeedAO.needsUpdate = true;
    }

    for (let i = 0; i < maxSpikes; i++) {
      const s = spikes[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age < 0) continue;
      if (s.age >= s.life) {
        s.active = false;
        continue;
      }
      const u = s.age / s.life;
      const env = smooth(0.0, 0.14, u) * (1.0 - smooth(0.45, 1.0, u));
      if (env <= 0.01) continue;
      const j = activeSpikeCount++;
      sOrigin[j * 4 + 0] = s.x;
      sOrigin[j * 4 + 1] = s.y;
      sOrigin[j * 4 + 2] = s.z;
      sOrigin[j * 4 + 3] = s.width;
      sDirLen[j * 4 + 0] = s.dx;
      sDirLen[j * 4 + 1] = s.dy;
      sDirLen[j * 4 + 2] = s.dz;
      sDirLen[j * 4 + 3] = s.len;
      sLife[j * 4 + 0]   = env;
      sLife[j * 4 + 1]   = s.seed;
      sLife[j * 4 + 2]   = 0;
      sLife[j * 4 + 3]   = 1;
    }
    spikeGeo.instanceCount = activeSpikeCount;
    spikeMesh.visible = activeSpikeCount > 0;
    if (activeSpikeCount > 0) {
      attrSOrigin.needsUpdate = true;
      attrSDirLen.needsUpdate = true;
      attrSLife.needsUpdate = true;
    }

    for (let i = 0; i < MAX_CORES; i++) {
      const c = cores[i];
      if (!c.active) continue;
      c.age += dt;
      if (c.age >= c.life) {
        c.active = false;
        continue;
      }
      const u = c.age / c.life;
      const env = smooth(0.0, 0.12, u) * (1.0 - smooth(0.42, 1.0, u));
      if (env <= 0.01) continue;
      const j = activeCoreCount++;
      cOrigin[j * 4 + 0] = c.x;
      cOrigin[j * 4 + 1] = c.y;
      cOrigin[j * 4 + 2] = c.z;
      cOrigin[j * 4 + 3] = c.radius;
      cMeta[j * 4 + 0]   = env;
      cMeta[j * 4 + 1]   = c.spin + c.age * 1.4;
      cMeta[j * 4 + 2]   = u;
      cMeta[j * 4 + 3]   = 1;
    }
    coreGeo.instanceCount = activeCoreCount;
    coreMesh.visible = activeCoreCount > 0;
    if (activeCoreCount > 0) {
      attrCOrigin.needsUpdate = true;
      attrCMeta.needsUpdate = true;
    }
  }

  function renderMask(renderer, camera) {
    if (puffGeo.instanceCount <= 0 && spikeGeo.instanceCount <= 0 && coreGeo.instanceCount <= 0) {
      return false;
    }
    if (puffGeo.instanceCount <= 0) return false;

    for (const entry of occluders.values()) syncOccluderTransform(entry);

    const prevRT = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    renderer.getClearColor(clearColor);
    const prevClearAlpha = renderer.getClearAlpha();

    renderer.setRenderTarget(smokeRT);
    renderer.autoClear = true;
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, false);
    renderer.render(smokeScene, camera);

    renderer.setRenderTarget(prevRT);
    renderer.setClearColor(clearColor, prevClearAlpha);
    renderer.autoClear = prevAutoClear;
    return true;
  }

  function setSize(w, h, dpr = 1) {
    const nw = Math.max(2, Math.floor(w * dpr));
    const nh = Math.max(2, Math.floor(h * dpr));
    if (nw !== rtW || nh !== rtH) {
      rtW = nw;
      rtH = nh;
      smokeRT.setSize(rtW, rtH);
    }
  }

  function setPalette(p) {
    currentPal = resolvePalette(p);
    spikeMat.uniforms.uSpike.value.set(...currentPal.spike);
    spikeMat.uniforms.uInk.value.set(...currentPal.ink);
    coreMat.uniforms.uSpike.value.set(...currentPal.spike);
    return currentPal;
  }

  function setLightDir(v3) {
    if (Array.isArray(v3)) lightDir.set(v3[0], v3[1], v3[2]).normalize();
    else lightDir.copy(v3).normalize();
  }

  function clear() {
    for (const p of puffs) p.active = false;
    for (const s of spikes) s.active = false;
    for (const c of cores) c.active = false;
    puffGeo.instanceCount = 0; smokeMesh.visible = false;
    spikeGeo.instanceCount = 0; spikeMesh.visible = false;
    coreGeo.instanceCount = 0; coreMesh.visible = false;
  }

  function warm(renderer) {
    if (!renderer) return;
    const prevP = [puffGeo.instanceCount, smokeMesh.visible];
    const prevS = [spikeGeo.instanceCount, spikeMesh.visible];
    const prevC = [coreGeo.instanceCount, coreMesh.visible];
    puffGeo.instanceCount = 1; smokeMesh.visible = true;
    spikeGeo.instanceCount = 1; spikeMesh.visible = true;
    coreGeo.instanceCount = 1; coreMesh.visible = true;
    const dummyCam = new THREE.PerspectiveCamera();
    renderer.compile(smokeScene, dummyCam);
    renderer.compile(root, dummyCam);
    puffGeo.instanceCount = prevP[0]; smokeMesh.visible = prevP[1];
    spikeGeo.instanceCount = prevS[0]; spikeMesh.visible = prevS[1];
    coreGeo.instanceCount = prevC[0]; coreMesh.visible = prevC[1];
  }

  return {
    object: root,
    get maskTexture() { return smokeRT.texture; },
    get hasActiveSmoke() { return puffGeo.instanceCount > 0; },
    get size() { return { width: rtW, height: rtH }; },
    crestBurst,
    explosion,
    groundWave,
    puff,
    setOccluder,
    removeOccluder,
    setPalette,
    getPalette: () => currentPal,
    setLightDir,
    setSize,
    renderMask,
    update,
    clear,
    warm,
    dispose() {
      smokeRT.dispose();
      baseIco.dispose();
      puffGeo.dispose();
      puffMat.dispose();
      occMat.dispose();
      spBaseGeo.dispose();
      spikeGeo.dispose();
      spikeMat.dispose();
      coreQuad.dispose();
      coreGeo.dispose();
      coreMat.dispose();
    },
  };
}
