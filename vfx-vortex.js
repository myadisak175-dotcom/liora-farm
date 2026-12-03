/* ==========================================================================
   vfx-vortex.js  —  UE5 Stylized Elemental Tornado & Vortex VFX Kit (3 Dec 2026)
   Inspired by Seamus Flanagan's S-curved stylized fire tornado & UE5 stylized
   orbital/crimson-coil vortices (`Screenshot_20261204_032719_Pinterest.jpg`):

   One job: render colossal, painted, kinetic 3D elemental vortices with dark
   soot-contrast silhouettes, S-curved flaring wing-crowns, sweeping 3D orbital
   ribbons, crisp ground-suction wind spirals, and helical updraft embers:
     1) Layered Dual-Pass 3D Eroded Funnel Core (`NormalBlending` dark soot/coil
        backing behind HDR `AdditiveBlending` stepped Planckian/elemental fire)
     2) Swept 3D Helical Flame Ribbons + Crown Wing-Plumes + Wide Orbital Rings
        (`InstancedBufferGeometry` deformed along the live S-curved spine)
     3) Crisp Ground-Suction Logarithmic Spiral Wind-Ribbons (`InstancedBufferGeometry`
        ivory-white translucent aerodynamic wind-arms whipping inward into the eye)
     4) Helical Updraft Embers & Dark Soot/Ash Flecks (velocity-stretched 3D
        billboard quads — never `THREE.Points`)

   Usage:
     const vortex = createVfxVortex({ heightAt, fog, seed });
     scene.add(vortex.object);
     const h = vortex.spawn([0, 0, 0], { height: 15.5, style: 'colossus', ... });
     vortex.suctionBurst([0, 0, 0], { radius: 11.5, life: 1.6 });
     vortex.setPalette('solar' | 'aqua' | 'emerald' | 'astral');
     vortex.update(dt, camera);
     vortex.warm(renderer);

   GLSL / Half-Float MSAA UnrealBloomPass safety:
     - Every pow() base clamped >= 1e-4, every length()/normalize()/atan() guarded.
     - Explicit RGB arrays / setRGB — never Vector3.copy(Color).
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32 } from './stylized-nature.js';

const TAU = Math.PI * 2;
const MAX_SLOTS = 3;
const RIBBONS_PER_SLOT = 36; // 20 funnel coils + 8 crown wing-plumes + 8 orbital rings
const WIND_ARMS = 40;
const SPARK_COUNT = 220;
const SOOT_COUNT = 120;

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const tmpC = new THREE.Color();
function toRgb3(c, fallback = [1, 1, 1]) {
  if (!c) return [...fallback];
  if (Array.isArray(c)) return [c[0], c[1], c[2]];
  if (c.isVector3) return [c.x, c.y, c.z];
  if (c.isColor) return [c.r, c.g, c.b];
  tmpC.set(c);
  return [tmpC.r, tmpC.g, tmpC.b];
}

export const VORTEX_PALETTES = {
  solar: {
    id: 'solar',
    label: '🔥 เพลิงสุริยะ',
    soot:     [0.06, 0.02,  0.015],
    coilDark: [0.24, 0.035, 0.012],
    edge:     [0.96, 0.20,  0.02],
    mid:      [1.02, 0.58,  0.04],
    core:     [1.36, 1.08,  0.42],
    wind:     [0.96, 0.94,  0.88],
    light:    [1.00, 0.64,  0.18],
    tintMix:  0.05,
    afterKind: 'flames',
  },
  aqua: {
    id: 'aqua',
    label: '❄️ วารี-น้ำแข็งวีวี่',
    soot:     [0.02, 0.06,  0.14],
    coilDark: [0.04, 0.16,  0.34],
    edge:     [0.05, 0.44,  0.92],
    mid:      [0.14, 0.80,  1.00],
    core:     [1.26, 1.34,  1.38],
    wind:     [0.90, 0.97,  1.00],
    light:    [0.24, 0.84,  1.00],
    tintMix:  0.95,
    afterKind: 'fluid',
  },
  emerald: {
    id: 'emerald',
    label: '🌿 มรกตวิญญาณ',
    soot:     [0.02, 0.08,  0.05],
    coilDark: [0.04, 0.19,  0.10],
    edge:     [0.05, 0.62,  0.32],
    mid:      [0.28, 0.92,  0.46],
    core:     [1.24, 1.32,  0.76],
    wind:     [0.90, 0.99,  0.93],
    light:    [0.32, 0.92,  0.56],
    tintMix:  0.92,
    afterKind: 'flames',
  },
  astral: {
    id: 'astral',
    label: '⚡ สายฟ้าดาราจักร',
    soot:     [0.05, 0.02,  0.13],
    coilDark: [0.14, 0.05,  0.34],
    edge:     [0.38, 0.14,  0.96],
    mid:      [0.32, 0.72,  1.02],
    core:     [1.26, 1.24,  1.38],
    wind:     [0.92, 0.94,  1.00],
    light:    [0.48, 0.66,  1.00],
    tintMix:  0.95,
    afterKind: 'plasma',
  },
};

function resolvePalette(p) {
  if (typeof p === 'string') return VORTEX_PALETTES[p] || VORTEX_PALETTES.solar;
  if (p && p.core) return p;
  return VORTEX_PALETTES.solar;
}

// ============================================================================
// Shared GLSL Noise + Curved S-Spine Mathematics
// ============================================================================
const VORTEX_COMMON_GLSL = /* glsl */`
#define PI 3.14159265359
#define TAU 6.28318530718

float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float n2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(h21(i),                h21(i + vec2(1.0, 0.0)), u.x),
    mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

// Integer-periodic noise along X (wraps cleanly at 'per' so helical seam is 0!)
float n2p(vec2 p, float per) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float ix0 = mod(mod(i.x, per) + per, per);
  float ix1 = mod(ix0 + 1.0, per);
  return mix(
    mix(h21(vec2(ix0, i.y)),       h21(vec2(ix1, i.y)),       u.x),
    mix(h21(vec2(ix0, i.y + 1.0)), h21(vec2(ix1, i.y + 1.0)), u.x),
    u.y
  );
}

float fbm2(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) {
    s += a * n2(p);
    p = p * 2.04 + vec2(7.3, 13.1);
    a *= 0.5;
  }
  return s;
}

float vortexFbmP(vec2 uv, float per, float t, float rise) {
  vec2 q = uv + vec2(0.0, -t * rise);
  float w1 = n2p(q + vec2(0.0, -t * 0.55), per);
  float w2 = n2p(q * 2.0 + vec2(w1 * 0.85, t * 0.42), per * 2.0);
  vec2 warped = q + vec2((w1 - 0.5) * 0.65, (w2 - 0.5) * 0.55);
  float f = n2p(warped, per) * 0.54
          + n2p(warped * 2.0 + vec2(3.1, -t * 0.95), per * 2.0) * 0.30
          + n2p(warped * 4.0 + vec2(1.7, -t * 1.65), per * 4.0) * 0.16;
  return f;
}

// Parametric 3D S-Curved Leaning Spine matching the Spellcasters tornado silhouette:
//   p0: (x, y, z, height)
//   p1: (r0, r1, crownFlare, bend)
//   p2: (leanAngle, asym, twist, sway)
vec3 vortexSpineCenter(float s, float age, vec4 p0, vec4 p1, vec4 p2) {
  float H = p0.w;
  float bend = p1.w;
  float leanA = p2.x;
  float sway = p2.w;
  vec2 dir = vec2(cos(leanA), sin(leanA));
  vec2 perp = vec2(-dir.y, dir.x);
  // Pronounced S-bend: counter-curve leftward in lower third, sweeping up-right into crown
  float sCurv = -0.46 * bend * sin(s * PI * 1.12) + bend * pow(max(s, 1e-4), 1.82);
  float whip = sin(s * 5.1 - age * 4.4) * sway * smoothstep(0.08, 0.92, s);
  float crossWhip = cos(s * 4.3 - age * 3.7) * sway * 0.62 * smoothstep(0.12, 0.95, s);
  float yDrop = 0.04 * bend * pow(max(s, 1e-4), 2.2);
  return vec3(
    p0.x + dir.x * (sCurv + whip) + perp.x * crossWhip,
    p0.y + s * H - yDrop,
    p0.z + dir.y * (sCurv + whip) + perp.y * crossWhip
  );
}

float vortexRadiusAt(float s, float theta, vec4 p1, vec4 p2) {
  float r0 = p1.x;
  float r1 = p1.y;
  float flare = p1.z;
  float leanA = p2.x;
  float asym = p2.y;
  float funnel = mix(r0, r1, pow(max(s, 1e-4), 1.48));
  float crownBand = pow(max(s - 0.52, 0.0) / 0.48, 1.85);
  float lobe = 1.0 + asym * max(0.0, cos(theta - leanA));
  float crownBack = 0.48 * asym * max(0.0, -cos(theta - leanA)) * smoothstep(0.68, 1.0, s);
  return funnel + flare * crownBand * (lobe + crownBack);
}
`;

// ============================================================================
// Geometry Builders
// ============================================================================
function buildFunnelGeometry(segU = 60, segV = 48) {
  // Parametric unit tube (u = 0..1 circumference, v = 0..1 height s)
  const pos = [];
  const uv = [];
  const idx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const th = u * TAU;
      pos.push(Math.cos(th), v, Math.sin(th));
      uv.push(u, v);
    }
  }
  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

function buildStripGeometry(segU = 44, segV = 3) {
  // Unit strip: position.x = along u [0..1], position.y = across [-1..1]
  const pos = [];
  const uv = [];
  const idx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const across = v * 2 - 1;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      pos.push(u, across, 0);
      uv.push(u, v);
    }
  }
  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

function makeQuadBase() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.5, -0.5, 0,
     0.5, -0.5, 0,
     0.5,  0.5, 0,
    -0.5,  0.5, 0,
  ], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  return geo;
}

export function createVfxVortex({ heightAt = () => 0, fog = null, seed = 20261204 } = {}) {
  const root = new THREE.Group();
  root.name = 'vfx-vortex';

  const fogCol = new THREE.Vector3(...(fog?.colour || [0.06, 0.08, 0.10]));
  const fogDen = { value: fog?.density ?? 0.0055 };

  let currentPal = VORTEX_PALETTES.solar;
  let globalTime = 0;
  let rng = mulberry32(seed);
  const rand = (a, b) => a + (b - a) * rng();

  const uFogCol = { value: fogCol };
  const uTime = { value: 0 };

  // ==========================================================================
  // 1. Dual-Pass Eroded 3D Funnel Shells (MAX_SLOTS slots, zero draw when idle!)
  // ==========================================================================
  const funnelBaseGeo = buildFunnelGeometry(60, 48);

  const makeFunnelMaterial = (isShadow) => {
    const uP0 = { value: new THREE.Vector4(0, 0, 0, 15.5) };
    const uP1 = { value: new THREE.Vector4(0.75, 4.4, 5.2, 4.2) };
    const uP2 = { value: new THREE.Vector4(-0.2, 0.85, 11.0, 0.45) };
    const uAnim = { value: new THREE.Vector4(0, 1, 3.6, 5.2) }; // age, env, spin, rise
    const uStyle = { value: new THREE.Vector4(1.0, 1.0, 0.0, 0.0) }; // coreBoost, coilGain, darkCut, seed
    const uSoot = { value: new THREE.Vector3(...currentPal.soot) };
    const uCoilDark = { value: new THREE.Vector3(...currentPal.coilDark) };
    const uEdge = { value: new THREE.Vector3(...currentPal.edge) };
    const uMid = { value: new THREE.Vector3(...currentPal.mid) };
    const uCore = { value: new THREE.Vector3(...currentPal.core) };

    return new THREE.ShaderMaterial({
      uniforms: {
        uP0, uP1, uP2, uAnim, uStyle,
        uSoot, uCoilDark, uEdge, uMid, uCore,
        uFogCol, uFogD: fogDen,
      },
      vertexShader: /* glsl */`
        uniform vec4 uP0, uP1, uP2, uAnim, uStyle;
        varying vec2 vUv;
        varying vec3 vW, vN;
        varying float vS, vD, vTheta;
        ${VORTEX_COMMON_GLSL}

        vec3 evalSurface(float s, float theta) {
          float age = uAnim.x;
          float env = uAnim.y;
          float rScale = ${(isShadow ? 1.11 : 1.0).toFixed(3)} * mix(0.24, 1.0, smoothstep(0.0, 0.55, env));
          vec3 c = vortexSpineCenter(s, age, uP0, uP1, uP2);
          float rad = vortexRadiusAt(s, theta, uP1, uP2) * rScale;
          // Painterly radial breathing ripples climbing up the funnel
          float ripple = sin(theta * 3.0 + s * 10.5 - age * 5.2) * (0.09 + 0.18 * s) * uP1.y * 0.24;
          float rr = max(0.18, rad + ripple);
          // Crown wing sweep lifts crest slightly forward at the lean direction
          float wingLift = max(0.0, cos(theta - uP2.x)) * pow(max(s - 0.58, 0.0) / 0.42, 1.8) * 1.45 * (uP1.z / 5.0);
          return vec3(c.x + cos(theta) * rr, c.y + wingLift, c.z + sin(theta) * rr);
        }

        void main() {
          float s = uv.y;
          float theta = uv.x * TAU;
          vS = s;
          vTheta = theta;
          vUv = uv;

          // Finite differences along s & theta on the true curved spine for lighting/Fresnel
          vec3 p = evalSurface(s, theta);
          vec3 pT = evalSurface(s, theta + 0.04);
          vec3 pS = evalSurface(min(1.0, s + 0.015), theta);
          vec3 cr = cross(pS - p, pT - p);
          float cl = length(cr);
          vec3 nrm = cl > 1e-4 ? cr / cl : vec3(cos(theta), 0.15, sin(theta));

          vec4 w = modelMatrix * vec4(p, 1.0);
          vW = w.xyz;
          vN = normalize(mat3(modelMatrix) * nrm);
          vec4 mv = viewMatrix * w;
          vD = length(mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform vec4 uP2, uAnim, uStyle;
        uniform vec3 uSoot, uCoilDark, uEdge, uMid, uCore, uFogCol;
        uniform float uFogD;
        varying vec2 vUv;
        varying vec3 vW, vN;
        varying float vS, vD, vTheta;
        ${VORTEX_COMMON_GLSL}

        void main() {
          float age = uAnim.x;
          float env = uAnim.y;
          float spin = uAnim.z;
          float rise = uAnim.w;
          float darkCut = uStyle.z;
          float seed = uStyle.w;

          // Seamless integer-periodic helical turns around the curved column (0% seam, 1 direction)
          float helixAngle = vTheta + uP2.z * vS - age * spin;
          float hTurns = helixAngle / TAU;
          float f1 = vortexFbmP(vec2(hTurns * 5.0 + seed, vS * 3.8), 5.0, age, rise * 0.38);
          float f2 = vortexFbmP(vec2(hTurns * 10.0 - seed * 1.7 + f1 * 0.65, vS * 6.8), 10.0, age * 1.15, rise * 0.52);

          // Unidirectional helical flame ribbons climbing together (zero opposing X-crosshatch)
          float helixBand = 0.5 + 0.5 * sin(hTurns * TAU * 4.0 + (f1 - 0.5) * 3.2);
          float helixBand2 = 0.5 + 0.5 * sin(hTurns * TAU * 8.0 + (f2 - 0.5) * 3.6);
          float flameField = clamp(f1 * 0.50 + f2 * 0.24 + helixBand * 0.30 + helixBand2 * 0.14, 0.0, 1.32);

          // Deep V-notched ragged crown plumes favoring the upper-right sweep
          float wingBias = 0.14 * cos(vTheta - uP2.x);
          float footMask = smoothstep(0.0, 0.06, vS);
          float crownRag = 1.0 - smoothstep(0.68 + wingBias - 0.28 * f1 - 0.12 * helixBand, 0.995, vS);
          float cutLow = mix(0.24, 0.42, smoothstep(0.45, 0.98, vS)) + darkCut * 0.18;
          float bodyAlpha = smoothstep(cutLow, cutLow + 0.14, flameField) * footMask * crownRag * env;

          if (bodyAlpha <= 0.015) discard;

          vec3 V = normalize(cameraPosition - vW);
          vec3 N = normalize(vN);
          float ndv = abs(dot(N, V));
          float fres = pow(max(1.0 - ndv, 1e-4), 1.65);

          float fogK = clamp(1.0 - exp(-vD * uFogD * 0.55), 0.0, 0.82);
          ${isShadow ? /* glsl */`
            // Shadow/soot/crimson backing + dark upper funnel interior visible through eroded cutouts
            float darkBand = smoothstep(0.24, 0.58, helixBand) * (1.0 - smoothstep(0.55, 0.95, f2));
            vec3 col = mix(uSoot, uCoilDark, clamp(f1 * 0.8 + darkBand * 0.5, 0.0, 1.0));
            col = mix(col, uEdge * 0.55, smoothstep(0.72, 0.98, flameField) * (0.38 - darkCut * 0.25));
            col = mix(col, uFogCol, fogK);
            float op = bodyAlpha * mix(0.76, 0.96, darkCut) * mix(0.74, 1.0, darkBand);
            gl_FragColor = vec4(col, clamp(op, 0.0, 0.96));
          ` : /* glsl */`
            // Cel-stepped 4-band painterly elemental fire on FrontSide (crisp saturated pigment + selective HDR veins)
            float temp = clamp(
              flameField * (0.82 + 0.36 * (1.0 - vS * 0.48)) + fres * 0.16 + (1.0 - vS) * 0.14,
              0.0, 1.28
            );
            vec3 col = mix(uCoilDark, uEdge, smoothstep(0.18, 0.42, temp));
            col = mix(col, uMid, smoothstep(0.40, 0.62, temp));
            col = mix(col, mix(uMid, uCore, 0.58), smoothstep(0.74, 0.88, temp));
            // Selective HDR (> 1.0) ONLY on hot inner helical veins (~20% of surface) so bloom highlights ribs without washing color
            float hotVein = smoothstep(0.88, 1.05, temp);
            col += uCore * hotVein * 0.52 * uStyle.x;

            // Stark dark-soot helical carve-out bands for crimson_coil style
            if (darkCut > 0.2) {
              float sootMask = smoothstep(0.42, 0.62, 1.0 - helixBand) * clamp(darkCut, 0.0, 1.0);
              col = mix(col, mix(uSoot, uCoilDark, 0.45), sootMask * 0.72);
            }

            col = mix(col, uFogCol, fogK * 0.78);
            float alpha = clamp(bodyAlpha * 1.25, 0.0, 0.98);
            gl_FragColor = vec4(col, alpha);
          `}
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: isShadow ? THREE.DoubleSide : THREE.FrontSide,
    });
  };

  const slots = [];
  for (let i = 0; i < MAX_SLOTS; i++) {
    const shadowMesh = new THREE.Mesh(funnelBaseGeo, makeFunnelMaterial(true));
    const coreMesh = new THREE.Mesh(funnelBaseGeo, makeFunnelMaterial(false));
    shadowMesh.frustumCulled = false;
    coreMesh.frustumCulled = false;
    shadowMesh.renderOrder = 2;
    coreMesh.renderOrder = 4;
    shadowMesh.visible = false;
    coreMesh.visible = false;
    root.add(shadowMesh, coreMesh);
    slots.push({
      active: false,
      handle: null,
      shadowMesh,
      coreMesh,
      origin: new THREE.Vector3(),
      height: 15.5,
      r0: 0.75,
      r1: 4.3,
      crownFlare: 5.2,
      bend: 4.2,
      leanAngle: -0.22,
      asym: 0.88,
      twist: 11.5,
      spinSpeed: 3.8,
      riseSpeed: 5.2,
      sway: 0.46,
      age: 0,
      life: 6.5,
      sustain: false,
      growTime: 0.48,
      fadeTime: 0.85,
      coreBoost: 1.0,
      coilGain: 1.0,
      darkCut: 0.0,
      orbitalGain: 1.0,
      suctionGain: 1.0,
      seedVal: i * 1.37 + 0.4,
      ribbons: [],
    });
  }

  // ==========================================================================
  // 2. Instanced 3D Helical Flame Ribbons, Swept Crown Wings & Orbital Rings
  //    Uses 2 batches: Dark Contrast Ribbons (Normal) + Glowing HDR Ribbons (Add)
  // ==========================================================================
  const totalRibbons = MAX_SLOTS * RIBBONS_PER_SLOT;
  const stripBaseGeo = buildStripGeometry(44, 3);

  function createRibbonBatch(isDark) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = stripBaseGeo.index;
    geo.attributes.position = stripBaseGeo.attributes.position;
    geo.attributes.uv = stripBaseGeo.attributes.uv;

    // Per-instance packed attributes (slotIndex, kind, radiusMul, width, sStart, sEnd, turns, phase, speedMul, leanTilt)
    const aMeta = new Float32Array(totalRibbons * 4);  // slotIdx, kind (0=coil,1=wing,2=orbit), rMul, width
    const aPath = new Float32Array(totalRibbons * 4);  // s0, s1, turns, phase
    const aTilt = new Float32Array(totalRibbons * 4);  // speedMul, tiltX, tiltZ, seed
    const attrMeta = new THREE.InstancedBufferAttribute(aMeta, 4).setUsage(THREE.DynamicDrawUsage);
    const attrPath = new THREE.InstancedBufferAttribute(aPath, 4).setUsage(THREE.DynamicDrawUsage);
    const attrTilt = new THREE.InstancedBufferAttribute(aTilt, 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aMeta', attrMeta);
    geo.setAttribute('aPath', attrPath);
    geo.setAttribute('aTilt', attrTilt);
    geo.instanceCount = 0;

    // Mirror primary active slot-0 uniform arrays + up to MAX_SLOTS via uniform vec4 arrays
    const slotP0 = Array.from({ length: MAX_SLOTS }, () => new THREE.Vector4());
    const slotP1 = Array.from({ length: MAX_SLOTS }, () => new THREE.Vector4());
    const slotP2 = Array.from({ length: MAX_SLOTS }, () => new THREE.Vector4());
    const slotAn = Array.from({ length: MAX_SLOTS }, () => new THREE.Vector4());
    const slotSt = Array.from({ length: MAX_SLOTS }, () => new THREE.Vector4()); // coreBoost, orbitalGain, darkCut, 0

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uSlotP0: { value: slotP0 },
        uSlotP1: { value: slotP1 },
        uSlotP2: { value: slotP2 },
        uSlotAn: { value: slotAn },
        uSlotSt: { value: slotSt },
        uSoot: { value: new THREE.Vector3(...currentPal.soot) },
        uCoilDark: { value: new THREE.Vector3(...currentPal.coilDark) },
        uEdge: { value: new THREE.Vector3(...currentPal.edge) },
        uMid: { value: new THREE.Vector3(...currentPal.mid) },
        uCore: { value: new THREE.Vector3(...currentPal.core) },
        uFogCol, uFogD: fogDen,
      },
      vertexShader: /* glsl */`
        attribute vec4 aMeta, aPath, aTilt;
        uniform vec4 uSlotP0[${MAX_SLOTS}], uSlotP1[${MAX_SLOTS}], uSlotP2[${MAX_SLOTS}];
        uniform vec4 uSlotAn[${MAX_SLOTS}], uSlotSt[${MAX_SLOTS}];
        varying vec2 vUv;
        varying float vEnv, vKind, vD, vDarkCut, vOrbital, vPhase;
        ${VORTEX_COMMON_GLSL}

        void main() {
          int slotIdx = int(aMeta.x + 0.5);
          vec4 p0 = uSlotP0[0], p1 = uSlotP1[0], p2 = uSlotP2[0], an = uSlotAn[0], st = uSlotSt[0];
          if (slotIdx == 1) { p0 = uSlotP0[1]; p1 = uSlotP1[1]; p2 = uSlotP2[1]; an = uSlotAn[1]; st = uSlotSt[1]; }
          else if (slotIdx == 2) { p0 = uSlotP0[2]; p1 = uSlotP1[2]; p2 = uSlotP2[2]; an = uSlotAn[2]; st = uSlotSt[2]; }

          float age = an.x;
          float env = an.y;
          float kind = aMeta.y;
          float u = position.x;
          float across = position.y;
          float s = mix(aPath.x, aPath.y, u);
          float spinPhase = aPath.w + age * an.z * aTilt.x;
          float theta = aPath.z * u * TAU + spinPhase;

          vec3 center = vortexSpineCenter(s, age, p0, p1, p2);
          float rGrow = mix(0.24, 1.0, smoothstep(0.0, 0.55, env));
          float baseR = vortexRadiusAt(s, theta, p1, p2) * aMeta.z * rGrow;

          // Crown wing plumes flare boldly with a graceful sweeping bird-wing arc along leanAngle
          if (kind > 0.5 && kind < 1.5) {
            float flareOut = pow(max(u, 1e-4), 1.38) * (4.2 + p1.z * 0.82) * rGrow;
            baseR += flareOut;
            center.y += sin(u * PI * 0.78) * 2.4 - pow(max(u, 1e-4), 2.5) * 1.5;
            center.x += cos(p2.x) * pow(max(u, 1e-4), 1.55) * 2.6;
            center.z += sin(p2.x) * pow(max(u, 1e-4), 1.55) * 2.6;
          }

          // Razor-thin 3D orbital energy rings tilted steeply around the column
          float yOrb = 0.0;
          if (kind > 1.5) {
            baseR = (p1.y * aMeta.z + sin(u * PI) * 1.65) * rGrow;
            yOrb = sin(theta + aTilt.y) * aTilt.z * baseR * 0.65;
          }

          vec3 onCircle = vec3(cos(theta) * baseR, yOrb, sin(theta) * baseR);
          vec3 posW = center + onCircle;

          // Build clean local binormal so ribbon faces outward + slightly angled along flow
          vec3 rDir = normalize(vec3(cos(theta), 0.0, sin(theta)));
          vec3 upDir = normalize(vec3(rDir.x * 0.35, 1.0, rDir.z * 0.35));
          float taper = sin(pow(max(u, 1e-4), 0.78) * PI);
          float halfW = aMeta.w * taper * (kind > 0.5 && kind < 1.5 ? (0.85 + 0.85 * u) : 1.0);
          posW += upDir * (across * halfW);
          posW += rDir * (abs(across) * 0.14);

          vUv = uv;
          vEnv = env;
          vKind = kind;
          vDarkCut = st.z;
          vOrbital = st.y;
          vPhase = aTilt.w;

          vec4 mv = viewMatrix * modelMatrix * vec4(posW, 1.0);
          vD = length(mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uSoot, uCoilDark, uEdge, uMid, uCore, uFogCol;
        uniform float uFogD;
        varying vec2 vUv;
        varying float vEnv, vKind, vD, vDarkCut, vOrbital, vPhase;
        ${VORTEX_COMMON_GLSL}

        void main() {
          if (vEnv <= 0.01) discard;
          // Orbital ribbons fade in by slot orbital gain
          float vis = vKind > 1.5 ? clamp(vOrbital, 0.0, 1.35) : 1.0;
          if (vis <= 0.02) discard;

          float u = vUv.x;
          float v = vUv.y;
          float crossMask = smoothstep(0.0, 0.24, v) * smoothstep(1.0, 0.76, v);
          float lenMask = smoothstep(0.0, 0.14, u) * smoothstep(1.0, 0.80, u);
          float noise = fbm2(vec2(u * 5.2 + vPhase * 7.1, v * 3.1 + vPhase * 2.3));
          float cutout = smoothstep(0.32, 0.54, noise + crossMask * 0.44 - (1.0 - lenMask) * 0.55);
          float alpha = cutout * crossMask * lenMask * vEnv * min(vis, 1.0);
          if (alpha <= 0.02) discard;

          float fogK = clamp(1.0 - exp(-vD * uFogD * 0.55), 0.0, 0.82);
          ${isDark ? /* glsl */`
            vec3 col = mix(uSoot, uCoilDark, smoothstep(0.18, 0.68, noise));
            col = mix(col, uEdge * 0.72, smoothstep(0.62, 0.92, crossMask) * (1.0 - vDarkCut * 0.55));
            col = mix(col, uFogCol, fogK);
            float coilStyleK = smoothstep(0.15, 0.60, vDarkCut);
            float op = alpha * mix(0.48, 0.94, coilStyleK) * (vKind > 1.5 ? 0.52 : 0.92);
            gl_FragColor = vec4(col, clamp(op, 0.0, 0.95));
          ` : /* glsl */`
            float heat = clamp(crossMask * 0.72 + noise * 0.48 + (1.0 - u) * 0.18, 0.0, 1.25);
            vec3 col = mix(uEdge, uMid, smoothstep(0.22, 0.62, heat));
            col = mix(col, uCore, smoothstep(0.66, 1.02, heat));
            float boost = vKind > 1.5 ? 0.95 : (vKind > 0.5 ? 0.82 : 0.76);
            col *= alpha * boost * (1.0 - fogK * 0.75);
            gl_FragColor = vec4(col, 1.0);
          `}
        }`,
      transparent: true,
      depthWrite: false,
      blending: isDark ? THREE.NormalBlending : THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = isDark ? 6 : 5;
    mesh.visible = false;
    root.add(mesh);

    return {
      geo, mat, mesh,
      aMeta, aPath, aTilt, attrMeta, attrPath, attrTilt,
      slotP0, slotP1, slotP2, slotAn, slotSt,
    };
  }

  const darkRibbons = createRibbonBatch(true);
  const brightRibbons = createRibbonBatch(false);

  // ==========================================================================
  // 3. Crisp Ground-Suction Logarithmic Spiral Wind-Ribbons (Pinterest Ref Base!)
  // ==========================================================================
  const windGeo = new THREE.InstancedBufferGeometry();
  windGeo.index = stripBaseGeo.index;
  windGeo.attributes.position = stripBaseGeo.attributes.position;
  windGeo.attributes.uv = stripBaseGeo.attributes.uv;

  const wPos = new Float32Array(WIND_ARMS * 4);   // x, y, z, rOuter
  const wGeom = new Float32Array(WIND_ARMS * 4);  // rInner, width, riseH, turns
  const wAnim = new Float32Array(WIND_ARMS * 4);  // angle0, phase, speed, env
  const wTint = new Float32Array(WIND_ARMS * 4);  // fireBounce, seed, lifeNorm, active
  const attrWPos = new THREE.InstancedBufferAttribute(wPos, 4).setUsage(THREE.DynamicDrawUsage);
  const attrWGeom = new THREE.InstancedBufferAttribute(wGeom, 4).setUsage(THREE.DynamicDrawUsage);
  const attrWAnim = new THREE.InstancedBufferAttribute(wAnim, 4).setUsage(THREE.DynamicDrawUsage);
  const attrWTint = new THREE.InstancedBufferAttribute(wTint, 4).setUsage(THREE.DynamicDrawUsage);
  windGeo.setAttribute('aWPos', attrWPos);
  windGeo.setAttribute('aWGeom', attrWGeom);
  windGeo.setAttribute('aWAnim', attrWAnim);
  windGeo.setAttribute('aWTint', attrWTint);
  windGeo.instanceCount = 0;

  const windMat = new THREE.ShaderMaterial({
    uniforms: {
      uWind: { value: new THREE.Vector3(...currentPal.wind) },
      uMid: { value: new THREE.Vector3(...currentPal.mid) },
      uCore: { value: new THREE.Vector3(...currentPal.core) },
      uFogCol, uFogD: fogDen,
      uTime,
    },
    vertexShader: /* glsl */`
      attribute vec4 aWPos, aWGeom, aWAnim, aWTint;
      uniform float uTime;
      varying vec2 vUv;
      varying float vEnv, vInnerHeat, vSeed, vD, vPhase;
      #define PI 3.14159265359
      #define TAU 6.28318530718

      void main() {
        float u = position.x;       // 0: outer floor tip -> 1: inner suction throat
        float across = position.y;  // -1..1 across ribbon width
        vec3 org = aWPos.xyz;
        float rOuter = aWPos.w;
        float rInner = aWGeom.x;
        float width = aWGeom.y;
        float riseH = aWGeom.z;
        float turns = aWGeom.w;
        float angle0 = aWAnim.x;
        float phase = aWAnim.y;
        float speed = aWAnim.z;
        float env = aWAnim.w;

        // Exponentially tightening spiral rushing inward into the vortex eye
        float spiralR = mix(rOuter, rInner, pow(max(u, 1e-4), 0.72));
        float th = angle0 + turns * u * TAU + phase * 3.0 + uTime * speed;
        float liftY = 0.08 + riseH * pow(max(u, 1e-4), 2.8);

        // Local outward radial tangent for ribbon surface (skimming flat over floor outside, tilting up inside)
        vec3 rad = vec3(cos(th), 0.0, sin(th));
        vec3 tilt = normalize(vec3(rad.x, mix(0.28, 1.35, u * u), rad.z));
        float ribbonTaper = sin(pow(max(u, 1e-4), 0.72) * PI);
        vec3 pos = vec3(
          org.x + rad.x * spiralR,
          org.y + liftY,
          org.z + rad.z * spiralR
        ) + tilt * (across * width * 0.5 * ribbonTaper);

        vUv = uv;
        vEnv = env;
        vInnerHeat = smoothstep(0.72, 0.98, u) * aWTint.x;
        vSeed = aWTint.y;
        vPhase = phase;

        vec4 mv = viewMatrix * modelMatrix * vec4(pos, 1.0);
        vD = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uWind, uMid, uCore, uFogCol;
      uniform float uFogD, uTime;
      varying vec2 vUv;
      varying float vEnv, vInnerHeat, vSeed, vD, vPhase;
      ${VORTEX_COMMON_GLSL}

      void main() {
        if (vEnv <= 0.01) discard;
        float u = vUv.x;
        float v = vUv.y;

        // Sharp cel-painted ivory aerodynamic wind blades with clean negative space between arms
        float scrollU = u * 2.4 - uTime * 2.35 + vSeed * 5.3;
        float streak = n2(vec2(scrollU * 2.5, v * 5.2 + vSeed));
        float streakFine = n2(vec2(scrollU * 5.4 + 3.1, v * 9.5 - vSeed));
        float crossBand = smoothstep(0.02, 0.24, v) * smoothstep(0.98, 0.76, v);
        float tipEnds = smoothstep(0.0, 0.14, u) * smoothstep(1.0, 0.82, u);
        float alpha = smoothstep(0.46, 0.62, streak * 0.68 + streakFine * 0.32 + crossBand * 0.42)
                    * crossBand * tipEnds * vEnv * 0.90;
        if (alpha <= 0.02) discard;

        vec3 col = mix(uWind, mix(uMid, uCore, 0.50), vInnerHeat * 0.85);
        float fogK = clamp(1.0 - exp(-vD * uFogD * 0.55), 0.0, 0.82);
        col = mix(col, uFogCol, fogK);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.90));
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });

  const windMesh = new THREE.Mesh(windGeo, windMat);
  windMesh.frustumCulled = false;
  windMesh.renderOrder = 3;
  windMesh.visible = false;
  root.add(windMesh);

  // Active standalone wind-suction bursts (used for wind-up & suction_nova)
  const windBursts = [];

  // ==========================================================================
  // 4. Helical Updraft Embers & Dark Soot Flecks (View-Aligned Velocity Quads)
  // ==========================================================================
  const quadBase = makeQuadBase();
  function createParticleLayer(count, isSoot) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quadBase.index;
    geo.attributes.position = quadBase.attributes.position;
    geo.attributes.uv = quadBase.attributes.uv;

    const aPos = new Float32Array(count * 3);
    const aVel = new Float32Array(count * 3);
    const aMeta = new Float32Array(count * 4); // size, alpha, heat, lifeNorm
    const attrPos = new THREE.InstancedBufferAttribute(aPos, 3).setUsage(THREE.DynamicDrawUsage);
    const attrVel = new THREE.InstancedBufferAttribute(aVel, 3).setUsage(THREE.DynamicDrawUsage);
    const attrMeta = new THREE.InstancedBufferAttribute(aMeta, 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aPos', attrPos);
    geo.setAttribute('aVel', attrVel);
    geo.setAttribute('aMeta', attrMeta);
    geo.instanceCount = 0;

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uSoot: { value: new THREE.Vector3(...currentPal.soot) },
        uMid: { value: new THREE.Vector3(...currentPal.mid) },
        uCore: { value: new THREE.Vector3(...currentPal.core) },
        uFogCol, uFogD: fogDen,
      },
      vertexShader: /* glsl */`
        attribute vec3 aPos, aVel;
        attribute vec4 aMeta;
        varying vec2 vQ;
        varying float vAlpha, vHeat, vD;
        void main() {
          vQ = position.xy * 2.0;
          vAlpha = aMeta.y;
          vHeat = aMeta.z;
          vec3 wCenter = aPos;
          vec3 camFwd = normalize(cameraPosition - wCenter);
          float vLen = length(aVel);
          vec3 vDir = vLen > 1e-3 ? aVel / vLen : vec3(0.0, 1.0, 0.0);
          vec3 axisY = normalize(vDir - camFwd * dot(vDir, camFwd));
          if (length(axisY) < 1e-3) axisY = vec3(0.0, 1.0, 0.0);
          vec3 axisX = normalize(cross(camFwd, axisY));
          float sz = aMeta.x;
          float stretch = ${isSoot ? '1.35' : 'min(4.2, 1.25 + vLen * 0.14)'};
          vec3 wp = wCenter + axisX * (position.x * sz) + axisY * (position.y * sz * stretch);
          vec4 mv = viewMatrix * vec4(wp, 1.0);
          vD = length(mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uSoot, uMid, uCore, uFogCol;
        uniform float uFogD;
        varying vec2 vQ;
        varying float vAlpha, vHeat, vD;
        void main() {
          float r = length(vQ);
          if (r > 1.0 || vAlpha <= 0.01) discard;
          float fogK = clamp(1.0 - exp(-vD * uFogD * 0.55), 0.0, 0.82);
          ${isSoot ? /* glsl */`
            // Crisp dark painted ash/soot diamond flakes floating around the funnel silhouette
            float shape = abs(vQ.x) * 0.85 + abs(vQ.y) * 0.60;
            float flake = smoothstep(0.92, 0.52, shape);
            vec3 col = mix(uSoot * 0.7, uFogCol, fogK);
            gl_FragColor = vec4(col, clamp(flake * vAlpha * 1.15, 0.0, 0.92));
          ` : /* glsl */`
            float glow = exp(-r * r * 3.8);
            vec3 col = mix(uMid, uCore, clamp(vHeat + glow * 0.45, 0.0, 1.0)) * glow * vAlpha * 1.65;
            col *= (1.0 - fogK * 0.75);
            gl_FragColor = vec4(col, 1.0);
          `}
        }`,
      transparent: true,
      depthWrite: false,
      blending: isSoot ? THREE.NormalBlending : THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = isSoot ? 8 : 7;
    mesh.visible = false;
    root.add(mesh);

    const pool = Array.from({ length: count }, () => ({
      active: false,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      slotIdx: 0,
      s: 0,
      theta: 0,
      rMul: 1,
      size: 0.14,
      heat: 0.6,
      age: 0,
      life: 1.0,
    }));

    return { geo, mat, mesh, aPos, aVel, aMeta, attrPos, attrVel, attrMeta, pool };
  }

  const sparks = createParticleLayer(SPARK_COUNT, false);
  const soot = createParticleLayer(SOOT_COUNT, true);
  let sparkCursor = 0;
  let sootCursor = 0;

  function spawnParticle(layer, slot, sInit, isSoot) {
    const p = layer.pool[isSoot ? (sootCursor = (sootCursor + 1) % SOOT_COUNT) : (sparkCursor = (sparkCursor + 1) % SPARK_COUNT)];
    p.active = true;
    p.slotIdx = slots.indexOf(slot);
    p.s = sInit;
    p.theta = rand(0, TAU);
    p.rMul = isSoot ? rand(1.06, 1.52) : rand(0.90, 1.34);
    p.size = isSoot ? rand(0.16, 0.36) : rand(0.08, 0.20);
    p.heat = rand(0.35, 1.0);
    p.age = 0;
    p.life = isSoot ? rand(1.0, 1.8) : rand(0.75, 1.45);
  }

  function evalSlotSpineJS(slot, s, theta) {
    const H = slot.height;
    const bend = slot.bend;
    const leanA = slot.leanAngle;
    const sway = slot.sway;
    const dx = Math.cos(leanA), dz = Math.sin(leanA);
    const px = -dz, pz = dx;
    const sCurv = -0.46 * bend * Math.sin(s * Math.PI * 1.12) + bend * Math.pow(Math.max(s, 1e-4), 1.82);
    const whip = Math.sin(s * 5.1 - slot.age * 4.4) * sway * smooth(0.08, 0.92, s);
    const crossWhip = Math.cos(s * 4.3 - slot.age * 3.7) * sway * 0.62 * smooth(0.12, 0.95, s);
    const yDrop = 0.04 * bend * Math.pow(Math.max(s, 1e-4), 2.2);

    const cx = slot.origin.x + dx * (sCurv + whip) + px * crossWhip;
    const cy = slot.origin.y + s * H - yDrop;
    const cz = slot.origin.z + dz * (sCurv + whip) + pz * crossWhip;

    const funnel = mix(slot.r0, slot.r1, Math.pow(Math.max(s, 1e-4), 1.48));
    const crownBand = Math.pow(Math.max(s - 0.52, 0.0) / 0.48, 1.85);
    const lobe = 1.0 + slot.asym * Math.max(0.0, Math.cos(theta - leanA));
    const rad = funnel + slot.crownFlare * crownBand * lobe;
    return [cx + Math.cos(theta) * rad, cy, cz + Math.sin(theta) * rad];
  }

  function configureSlotRibbons(slot, opts) {
    slot.ribbons.length = 0;
    const style = opts.style || 'colossus';
    for (let i = 0; i < RIBBONS_PER_SLOT; i++) {
      if (i < 18) {
        // Slender Helical Funnel Whips hugging the S-curved column
        const dark = style === 'coil' ? i % 2 === 1 : i % 4 === 0;
        slot.ribbons.push({
          kind: 0,
          dark,
          rMul: mix(1.02, 1.18, (i % 5) / 4),
          width: style === 'coil' ? rand(0.42, 0.82) : rand(0.15, 0.34),
          s0: rand(0.02, 0.16),
          s1: rand(0.72, 0.96),
          turns: rand(1.15, 2.10),
          phase: (i / 18) * TAU + rand(-0.18, 0.18),
          speedMul: rand(0.84, 1.24),
          tiltY: 0,
          tiltZ: 0,
          seed: rand(0, 10),
        });
      } else if (i < 28) {
        // Crown Flaring Wing-Plumes (8 right-swept main wings + 2 upper-left horn wisps matching Pinterest ref)
        const k = i - 18;
        const dark = k % 5 === 4;
        const isCounterHorn = k >= 8;
        const phase = isCounterHorn
          ? slot.leanAngle + Math.PI + (k - 8.5) * 0.36
          : slot.leanAngle + (k - 3.5) * 0.22;
        slot.ribbons.push({
          kind: 1,
          dark,
          rMul: isCounterHorn ? rand(0.85, 1.02) : rand(0.95, 1.14),
          width: rand(0.55, 1.15),
          s0: rand(0.56, 0.78),
          s1: rand(0.92, 1.02),
          turns: rand(0.28, 0.56),
          phase,
          speedMul: rand(0.42, 0.78),
          tiltY: 0,
          tiltZ: 0,
          seed: rand(0, 10),
        });
      } else {
        // Razor-Thin Tilted 3D Orbital Energy Rings (star feature of 'orbital' preset)
        const k = i - 28;
        const dark = k % 4 === 3;
        const sign = k % 2 === 0 ? 1 : -1;
        slot.ribbons.push({
          kind: 2,
          dark,
          rMul: rand(1.45, 2.35),
          width: rand(0.08, 0.18),
          s0: rand(0.20, 0.78),
          s1: rand(0.26, 0.84),
          turns: rand(0.85, 1.35),
          phase: rand(0, TAU),
          speedMul: rand(1.18, 1.85),
          tiltY: rand(0, TAU),
          tiltZ: sign * rand(0.32, 0.78),
          seed: rand(0, 10),
        });
      }
    }
  }

  function applyPaletteToMaterials(pal) {
    currentPal = pal;
    for (const sl of slots) {
      for (const m of [sl.shadowMesh.material, sl.coreMesh.material]) {
        m.uniforms.uSoot.value.set(...pal.soot);
        m.uniforms.uCoilDark.value.set(...pal.coilDark);
        m.uniforms.uEdge.value.set(...pal.edge);
        m.uniforms.uMid.value.set(...pal.mid);
        m.uniforms.uCore.value.set(...pal.core);
      }
    }
    for (const batch of [darkRibbons, brightRibbons]) {
      batch.mat.uniforms.uSoot.value.set(...pal.soot);
      batch.mat.uniforms.uCoilDark.value.set(...pal.coilDark);
      batch.mat.uniforms.uEdge.value.set(...pal.edge);
      batch.mat.uniforms.uMid.value.set(...pal.mid);
      batch.mat.uniforms.uCore.value.set(...pal.core);
    }
    windMat.uniforms.uWind.value.set(...pal.wind);
    windMat.uniforms.uMid.value.set(...pal.mid);
    windMat.uniforms.uCore.value.set(...pal.core);
    soot.mat.uniforms.uSoot.value.set(...pal.soot);
    sparks.mat.uniforms.uMid.value.set(...pal.mid);
    sparks.mat.uniforms.uCore.value.set(...pal.core);
  }

  function spawn(origin, opts = {}) {
    const o = Array.isArray(origin) ? origin : [origin.x, origin.y, origin.z];
    const groundY = Number.isFinite(o[1]) ? o[1] : heightAt(o[0], o[2]);
    let slot = slots.find((s) => !s.active);
    if (!slot) {
      slot = slots.reduce((a, b) => (a.age > b.age ? a : b));
    }
    const pal = opts.palette ? resolvePalette(opts.palette) : currentPal;
    applyPaletteToMaterials(pal);

    const style = opts.style || 'colossus';
    slot.active = true;
    slot.origin.set(o[0], groundY, o[2]);
    slot.height = opts.height ?? 16.0;
    slot.r0 = opts.r0 ?? 0.50;
    slot.r1 = opts.r1 ?? 2.25;
    slot.crownFlare = opts.crownFlare ?? 6.2;
    slot.bend = opts.bend ?? 4.8;
    slot.leanAngle = opts.leanAngle ?? -0.18;
    slot.asym = opts.asym ?? 0.92;
    slot.twist = opts.twist ?? 11.4;
    slot.spinSpeed = opts.spinSpeed ?? 3.9;
    slot.riseSpeed = opts.riseSpeed ?? 5.2;
    slot.sway = opts.sway ?? 0.42;
    slot.age = 0;
    slot.life = opts.life ?? 6.2;
    slot.sustain = !!opts.sustain;
    slot.growTime = opts.growTime ?? 0.48;
    slot.fadeTime = opts.fadeTime ?? 0.85;
    slot.coreBoost = opts.coreBoost ?? (style === 'coil' ? 0.90 : 1.05);
    slot.coilGain = opts.coilGain ?? 1.0;
    slot.darkCut = opts.darkCut ?? (style === 'coil' ? 0.88 : 0.08);
    slot.orbitalGain = opts.orbital ?? (style === 'orbital' ? 1.30 : 0.0);
    slot.suctionGain = opts.suction ?? 1.0;
    slot.seedVal = rand(0.2, 6.4);

    configureSlotRibbons(slot, opts);

    // Pre-seed particles immediately along the column so eruption feels lush from frame 1
    for (let k = 0; k < 28; k++) {
      spawnParticle(sparks, slot, rand(0.04, 0.95), false);
      if (k % 2 === 0) spawnParticle(soot, slot, rand(0.06, 0.92), true);
    }

    const handle = {
      get age() { return slot.age; },
      get alive() { return slot.active && slot.handle === handle; },
      stop() {
        if (slot.handle !== handle) return;
        slot.sustain = false;
        slot.life = Math.min(slot.life, slot.age + slot.fadeTime);
      },
      detonate() {
        if (slot.handle !== handle) return;
        slot.sustain = false;
        slot.life = slot.age + 0.45;
      },
      setPalette(p) {
        applyPaletteToMaterials(resolvePalette(p));
      },
    };
    slot.handle = handle;
    return handle;
  }

  function suctionBurst(origin, opts = {}) {
    const o = Array.isArray(origin) ? origin : [origin.x, origin.y, origin.z];
    const groundY = Number.isFinite(o[1]) ? o[1] : heightAt(o[0], o[2]);
    windBursts.push({
      x: o[0], y: groundY, z: o[2],
      rOuter: opts.radius ?? 10.5,
      rInner: opts.rInner ?? 0.52,
      riseH: opts.rise ?? 2.0,
      turns: opts.turns ?? 1.05,
      speed: opts.speed ?? -3.2,
      count: Math.min(14, opts.count ?? 8),
      fireBounce: opts.fireBounce ?? 0.65,
      age: 0,
      life: opts.life ?? 1.4,
      seed: rand(0, 99),
    });
  }

  function update(dt) {
    globalTime += dt;
    uTime.value = globalTime;

    let anySlot = false;
    let darkCount = 0;
    let brightCount = 0;
    let windCount = 0;

    for (let si = 0; si < MAX_SLOTS; si++) {
      const sl = slots[si];
      if (!sl.active) {
        sl.shadowMesh.visible = false;
        sl.coreMesh.visible = false;
        continue;
      }
      sl.age += dt;
      if (!sl.sustain && sl.age >= sl.life) {
        sl.active = false;
        sl.shadowMesh.visible = false;
        sl.coreMesh.visible = false;
        continue;
      }
      anySlot = true;

      const grow = smooth(0, sl.growTime, sl.age);
      const fade = sl.sustain ? 1 : (1 - smooth(sl.life - sl.fadeTime, sl.life, sl.age));
      const env = grow * fade;

      for (const m of [sl.shadowMesh.material, sl.coreMesh.material]) {
        m.uniforms.uP0.value.set(sl.origin.x, sl.origin.y, sl.origin.z, sl.height);
        m.uniforms.uP1.value.set(sl.r0, sl.r1, sl.crownFlare, sl.bend);
        m.uniforms.uP2.value.set(sl.leanAngle, sl.asym, sl.twist, sl.sway);
        m.uniforms.uAnim.value.set(sl.age, env, sl.spinSpeed, sl.riseSpeed);
        m.uniforms.uStyle.value.set(sl.coreBoost, sl.coilGain, sl.darkCut, sl.seedVal);
      }
      sl.shadowMesh.visible = env > 0.01;
      sl.coreMesh.visible = env > 0.01;

      for (const b of [darkRibbons, brightRibbons]) {
        b.slotP0[si].set(sl.origin.x, sl.origin.y, sl.origin.z, sl.height);
        b.slotP1[si].set(sl.r0, sl.r1, sl.crownFlare, sl.bend);
        b.slotP2[si].set(sl.leanAngle, sl.asym, sl.twist, sl.sway);
        b.slotAn[si].set(sl.age, env, sl.spinSpeed, sl.riseSpeed);
        b.slotSt[si].set(sl.coreBoost, sl.orbitalGain, sl.darkCut, 0);
      }

      for (let i = 0; i < sl.ribbons.length; i++) {
        const rb = sl.ribbons[i];
        const b = rb.dark ? darkRibbons : brightRibbons;
        const c = rb.dark ? darkCount++ : brightCount++;
        b.aMeta[c * 4 + 0] = si;
        b.aMeta[c * 4 + 1] = rb.kind;
        b.aMeta[c * 4 + 2] = rb.rMul;
        b.aMeta[c * 4 + 3] = rb.width;
        b.aPath[c * 4 + 0] = rb.s0;
        b.aPath[c * 4 + 1] = rb.s1;
        b.aPath[c * 4 + 2] = rb.turns;
        b.aPath[c * 4 + 3] = rb.phase;
        b.aTilt[c * 4 + 0] = rb.speedMul;
        b.aTilt[c * 4 + 1] = rb.tiltY;
        b.aTilt[c * 4 + 2] = rb.tiltZ;
        b.aTilt[c * 4 + 3] = rb.seed;
      }

      // Ground-suction logarithmic spiral wind-arms at base of vortex (spaced cleanly for crisp graphic silhouette)
      if (sl.suctionGain > 0.02) {
        const armN = 6;
        for (let k = 0; k < armN && windCount < WIND_ARMS; k++) {
          const j = windCount++;
          const armFrac = k / armN;
          wPos[j * 4 + 0] = sl.origin.x;
          wPos[j * 4 + 1] = sl.origin.y;
          wPos[j * 4 + 2] = sl.origin.z;
          wPos[j * 4 + 3] = (8.6 + (k % 3) * 1.45) * sl.suctionGain;
          wGeom[j * 4 + 0] = sl.r0 * 1.05;
          wGeom[j * 4 + 1] = 0.36 + (k % 3) * 0.14;
          wGeom[j * 4 + 2] = 1.35 + (k % 3) * 0.45;
          wGeom[j * 4 + 3] = 0.92 + (k % 2) * 0.25;
          wAnim[j * 4 + 0] = armFrac * TAU + (k % 2) * 0.16;
          wAnim[j * 4 + 1] = sl.seedVal + k * 0.62;
          wAnim[j * 4 + 2] = -2.4 - (k % 3) * 0.42;
          wAnim[j * 4 + 3] = env * Math.min(1, sl.suctionGain);
          wTint[j * 4 + 0] = 0.85;
          wTint[j * 4 + 1] = k * 2.1 + sl.seedVal;
          wTint[j * 4 + 2] = 1;
          wTint[j * 4 + 3] = 1;
        }
      }

      // Emit new swirling embers & soot chunks along vortex
      if (env > 0.2) {
        const emitSparks = Math.max(1, Math.round(dt * 95));
        for (let k = 0; k < emitSparks; k++) spawnParticle(sparks, sl, rand(0.02, 0.32), false);
        const emitSoot = Math.max(1, Math.round(dt * 45));
        for (let k = 0; k < emitSoot; k++) spawnParticle(soot, sl, rand(0.06, 0.55), true);
      }
    }

    // Standalone suction bursts
    for (let i = windBursts.length - 1; i >= 0; i--) {
      const wb = windBursts[i];
      wb.age += dt;
      if (wb.age >= wb.life) {
        windBursts.splice(i, 1);
        continue;
      }
      const env = smooth(0, 0.16, wb.age) * (1 - smooth(wb.life * 0.65, wb.life, wb.age));
      for (let k = 0; k < wb.count && windCount < WIND_ARMS; k++) {
        const j = windCount++;
        wPos[j * 4 + 0] = wb.x;
        wPos[j * 4 + 1] = wb.y;
        wPos[j * 4 + 2] = wb.z;
        wPos[j * 4 + 3] = wb.rOuter * (0.86 + 0.14 * ((k % 3) / 2));
        wGeom[j * 4 + 0] = wb.rInner;
        wGeom[j * 4 + 1] = 0.38 + (k % 3) * 0.15;
        wGeom[j * 4 + 2] = wb.riseH;
        wGeom[j * 4 + 3] = wb.turns;
        wAnim[j * 4 + 0] = (k / wb.count) * TAU;
        wAnim[j * 4 + 1] = wb.seed + k * 0.45;
        wAnim[j * 4 + 2] = wb.speed;
        wAnim[j * 4 + 3] = env;
        wTint[j * 4 + 0] = wb.fireBounce;
        wTint[j * 4 + 1] = k * 2.1 + wb.seed;
        wTint[j * 4 + 2] = 1;
        wTint[j * 4 + 3] = 1;
      }
    }

    darkRibbons.geo.instanceCount = darkCount;
    darkRibbons.mesh.visible = anySlot && darkCount > 0;
    if (darkCount > 0) {
      darkRibbons.attrMeta.needsUpdate = true;
      darkRibbons.attrPath.needsUpdate = true;
      darkRibbons.attrTilt.needsUpdate = true;
    }

    brightRibbons.geo.instanceCount = brightCount;
    brightRibbons.mesh.visible = anySlot && brightCount > 0;
    if (brightCount > 0) {
      brightRibbons.attrMeta.needsUpdate = true;
      brightRibbons.attrPath.needsUpdate = true;
      brightRibbons.attrTilt.needsUpdate = true;
    }

    windGeo.instanceCount = windCount;
    windMesh.visible = windCount > 0;
    if (windCount > 0) {
      attrWPos.needsUpdate = true;
      attrWGeom.needsUpdate = true;
      attrWAnim.needsUpdate = true;
      attrWTint.needsUpdate = true;
    }

    // Advect embers & soot upward along each active vortex's S-curved spine
    for (const [layer, isSoot] of [[sparks, false], [soot, true]]) {
      let activeCount = 0;
      for (let i = 0; i < layer.pool.length; i++) {
        const p = layer.pool[i];
        if (!p.active) continue;
        p.age += dt;
        const sl = slots[p.slotIdx];
        if (p.age >= p.life || !sl || !sl.active) {
          p.active = false;
          continue;
        }
        const prev = evalSlotSpineJS(sl, p.s, p.theta);
        p.s = clamp(p.s + dt * (isSoot ? 0.56 : 0.78), 0, 1.06);
        p.theta += dt * (sl.spinSpeed * (1.28 - 0.52 * p.s) + 1.4);
        const cur = evalSlotSpineJS(sl, Math.min(p.s, 1.0), p.theta);
        // Fling slightly outward near the flaring crown
        const flairOut = Math.max(0, p.s - 0.65) * 4.5 * (p.rMul - 0.75);
        const cx = sl.origin.x;
        const cz = sl.origin.z;
        const invR = 1 / Math.max(0.5, Math.hypot(cur[0] - cx, cur[2] - cz));
        p.x = cur[0] + (cur[0] - cx) * invR * flairOut * 0.35;
        p.y = cur[1] + Math.max(0, p.s - 1.0) * 3.5;
        p.z = cur[2] + (cur[2] - cz) * invR * flairOut * 0.35;
        p.vx = (p.x - prev[0]) / Math.max(dt, 1e-4);
        p.vy = (p.y - prev[1]) / Math.max(dt, 1e-4);
        p.vz = (p.z - prev[2]) / Math.max(dt, 1e-4);

        const u = p.age / p.life;
        const aEnv = smooth(0, 0.12, u) * (1 - smooth(0.55, 1.0, u));
        layer.aPos[activeCount * 3 + 0] = p.x;
        layer.aPos[activeCount * 3 + 1] = p.y;
        layer.aPos[activeCount * 3 + 2] = p.z;
        layer.aVel[activeCount * 3 + 0] = p.vx;
        layer.aVel[activeCount * 3 + 1] = p.vy;
        layer.aVel[activeCount * 3 + 2] = p.vz;
        layer.aMeta[activeCount * 4 + 0] = p.size * (isSoot ? 1.0 : mix(1.0, 0.5, u));
        layer.aMeta[activeCount * 4 + 1] = aEnv * (isSoot ? 0.78 : 1.0);
        layer.aMeta[activeCount * 4 + 2] = p.heat;
        layer.aMeta[activeCount * 4 + 3] = u;
        activeCount++;
      }
      layer.geo.instanceCount = activeCount;
      layer.mesh.visible = activeCount > 0;
      if (activeCount > 0) {
        layer.attrPos.needsUpdate = true;
        layer.attrVel.needsUpdate = true;
        layer.attrMeta.needsUpdate = true;
      }
    }
  }

  function setFog(nextFog) {
    if (!nextFog) return;
    if (nextFog.colour) {
      const c = toRgb3(nextFog.colour, [0.06, 0.08, 0.10]);
      fogCol.set(c[0], c[1], c[2]);
    }
    if (typeof nextFog.density === 'number') fogDen.value = nextFog.density;
  }

  function clear() {
    for (const sl of slots) {
      sl.active = false;
      sl.handle = null;
      sl.shadowMesh.visible = false;
      sl.coreMesh.visible = false;
    }
    windBursts.length = 0;
    darkRibbons.geo.instanceCount = 0; darkRibbons.mesh.visible = false;
    brightRibbons.geo.instanceCount = 0; brightRibbons.mesh.visible = false;
    windGeo.instanceCount = 0; windMesh.visible = false;
    for (const layer of [sparks, soot]) {
      for (const p of layer.pool) p.active = false;
      layer.geo.instanceCount = 0;
      layer.mesh.visible = false;
    }
  }

  function warm(renderer) {
    if (!renderer) return;
    const prevSlots = slots.map((s) => [s.shadowMesh.visible, s.coreMesh.visible]);
    const prevR = [darkRibbons.mesh.visible, brightRibbons.mesh.visible, windMesh.visible, sparks.mesh.visible, soot.mesh.visible];
    const prevCount = [
      darkRibbons.geo.instanceCount, brightRibbons.geo.instanceCount, windGeo.instanceCount,
      sparks.geo.instanceCount, soot.geo.instanceCount,
    ];
    for (const s of slots) {
      s.shadowMesh.visible = true;
      s.coreMesh.visible = true;
    }
    darkRibbons.geo.instanceCount = 1; darkRibbons.mesh.visible = true;
    brightRibbons.geo.instanceCount = 1; brightRibbons.mesh.visible = true;
    windGeo.instanceCount = 1; windMesh.visible = true;
    sparks.geo.instanceCount = 1; sparks.mesh.visible = true;
    soot.geo.instanceCount = 1; soot.mesh.visible = true;
    renderer.compile(root, new THREE.PerspectiveCamera());
    slots.forEach((s, i) => {
      s.shadowMesh.visible = prevSlots[i][0];
      s.coreMesh.visible = prevSlots[i][1];
    });
    darkRibbons.geo.instanceCount = prevCount[0]; darkRibbons.mesh.visible = prevR[0];
    brightRibbons.geo.instanceCount = prevCount[1]; brightRibbons.mesh.visible = prevR[1];
    windGeo.instanceCount = prevCount[2]; windMesh.visible = prevR[2];
    sparks.geo.instanceCount = prevCount[3]; sparks.mesh.visible = prevR[3];
    soot.geo.instanceCount = prevCount[4]; soot.mesh.visible = prevR[4];
  }

  return {
    object: root,
    spawn,
    suctionBurst,
    setPalette: (p) => applyPaletteToMaterials(resolvePalette(p)),
    getPalette: () => currentPal,
    setFog,
    update,
    clear,
    warm,
    dispose() {
      funnelBaseGeo.dispose();
      stripBaseGeo.dispose();
      quadBase.dispose();
      for (const s of slots) {
        s.shadowMesh.material.dispose();
        s.coreMesh.material.dispose();
      }
      darkRibbons.geo.dispose(); darkRibbons.mat.dispose();
      brightRibbons.geo.dispose(); brightRibbons.mat.dispose();
      windGeo.dispose(); windMat.dispose();
      sparks.geo.dispose(); sparks.mat.dispose();
      soot.geo.dispose(); soot.mat.dispose();
    },
  };
}
