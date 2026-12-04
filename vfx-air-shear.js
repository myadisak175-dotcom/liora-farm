/* ==========================================================================
   vfx-air-shear.js  —  Foundational 3D Clear Air-Shear & Prismatic Refraction Kit,
   built on 3 Dec 2026 from her screenshot of the slash air-refraction wave:
   "ท่านี้ มันมี effect คล้ายๆคลื่น เฉือนอากาศใสๆ แล้วแสงมันหักเห ชอบมาก
   อยากให้เป็นเอฟเฟคพื้นฐาน ต่อยอดเอฟเฟคอื่นๆ"

   One job: draw crystal-clear 3D compressed-air shear waves that physically
   bend and prismatically disperse background light from ANY 3D camera angle,
   superposing cleanly when multiple air-blades cross ("แสงหักเหซ้อนกันคมๆ"):
     1) airShear.blade(origin, opts)   — 3D Swept Crescent Air-Shear Blade
                                         (เสี้ยวใบมีดเฉือนอากาศใสหักเหแสง)
     2) airShear.cone(origin, opts)    — 3D Supersonic Mach Cone / Slipstream
                                         (กรวยแหวกกำแพงเสียงบิดแสง)
     3) airShear.dome(origin, opts)    — 3D Schlieren Shock-Pressure Dome
                                         (โดมคลื่นกระแทกบิดแสง + ขอบ Mach พื้น)
     4) airShear.threads(origin, opts) — Hair-thin aerodynamic wind-light threads
                                         behind the lens so dark stages still show
                                         vivid prismatic glass caustics!

   Architecture (UE5 Distortion-Buffer + 5-Tap Cauchy Spectral Refraction):
     - airShear.object goes in the main scene: draws only whisper-thin grazing
       Fresnel condensation rims + razor cutting-edge glints + slipstream light
       threads (zero opaque neon fill — the body stays 100% clear air!).
     - airShear.renderDistortion(renderer, camera) renders the exact same shared
       instanced 3D VBOs into an offscreen split-sign RGBA8 (posX, negX, posY,
       negY) buffer with pure One+One CustomBlending so crossing blades superpose
       signed pressure gradients cleanly across 100% of mobile & desktop GPUs!
     - Exported GLSL helper AIR_SHEAR_SAMPLE_GLSL (`sampleAirShear(...)`) decodes
       split-sign RGBA8 and performs a 5-tap smooth Cauchy prismatic spectrum
       in any post-processing pass, with 0 draw calls when idle.

   Usage:
     const airShear = createVfxAirShear({ heightAt, fog, seed })
     scene.add(airShear.object)
     airShear.setSize(innerWidth, innerHeight, dpr)
     airShear.blade([0, 2.4, -4], { radius: 5.2, roll: 0.5, vel: [0, 0, 18], ... })
     airShear.cone([0, 2.4, -6],  { length: 10, radius: 3.6, dir: [0, 0, 1], ... })
     airShear.dome([0, 0.2, 0],   { radius: 13, height: 7.2, echo: true, ... })
     airShear.threads([0, 2.4, 0], { count: 28, dir: [0, 0, 1], spread: 0.7, ... })
     airShear.update(dt, camera)
     airShear.renderDistortion(renderer, camera)   // call before composer.render()
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32, _internal as natureInternal } from './stylized-nature.js';

const { NOISE } = natureInternal;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const tmpColor = new THREE.Color();
function toRgb3(c, fallback = [1, 1, 1]) {
  if (!c) return [...fallback];
  if (Array.isArray(c)) return [c[0], c[1], c[2]];
  if (c.isVector3) return [c.x, c.y, c.z];
  if (c.isColor) return [c.r, c.g, c.b];
  tmpColor.set(c);
  return [tmpColor.r, tmpColor.g, tmpColor.b];
}

// ============================================================================
// Reusable 5-Tap Smooth Cauchy Prismatic Spectral Sampler for any Post Pass
// ============================================================================
export const AIR_SHEAR_SAMPLE_GLSL = /* glsl */`
vec3 sampleAirShear(sampler2D tScene, sampler2D tDistort, vec2 uv, float hasDistort, vec2 extraOff, float extraDisp) {
  // Split-sign RGBA8 decoding (MAX_DEFLECT = 0.085): 100% compatible with EVERY mobile GPU (Android/iOS/Desktop)!
  vec4 dField = hasDistort > 0.5 ? texture2D(tDistort, uv) : vec4(0.0);
  vec2 dOff = vec2(dField.r - dField.g, dField.b - dField.a) * 0.085;
  float dMag = length(dOff);

  // Clamp combined deflection so extreme triple-blade intersections bend cleanly without tearing screen edges
  vec2 off = dOff + extraOff;
  float mag = length(off);
  if (mag > 0.068) off *= 0.068 / mag;

  if (mag <= 0.00025) {
    return texture2D(tScene, uv).rgb;
  }

  // Chromatic dispersion factor (Cauchy n(lambda) = n0 + B/lambda^2) scaled smoothly by compression magnitude
  float dDisp = clamp(dMag * 16.0, 0.0, 0.78);
  float disp = clamp(dDisp + extraDisp, 0.14, 1.25);
  vec3 c0 = texture2D(tScene, clamp(uv + off * (1.0 + disp * 0.34), 0.001, 0.999)).rgb; // Red-Orange
  vec3 c1 = texture2D(tScene, clamp(uv + off * (1.0 + disp * 0.17), 0.001, 0.999)).rgb; // Amber-Gold
  vec3 c2 = texture2D(tScene, clamp(uv + off * 1.00,                0.001, 0.999)).rgb; // Emerald-Green
  vec3 c3 = texture2D(tScene, clamp(uv + off * (1.0 - disp * 0.17), 0.001, 0.999)).rgb; // Ice-Cyan
  vec3 c4 = texture2D(tScene, clamp(uv + off * (1.0 - disp * 0.34), 0.001, 0.999)).rgb; // Cobalt-Violet

  vec3 col = vec3(
    c0.r * 0.62 + c1.r * 0.38,
    c1.g * 0.25 + c2.g * 0.50 + c3.g * 0.25,
    c3.b * 0.38 + c4.b * 0.62
  );

  // Crisp Schlieren optical focusing along compressed shock ridges & cross-blade intersections!
  float caustic = smoothstep(0.008, 0.042, dMag);
  col *= (1.0 + caustic * 0.16);
  col += vec3(0.92, 0.98, 1.0) * (caustic * caustic * 0.032);
  return col;
}
`;

// ============================================================================
// Shared 3D Geometry Builders (Unit-Normalized, Driven by Instanced Attributes)
//   kind = 0: Swept 3D Crescent Air-Shear Blade (+Z nose, X wingspan, Y camber)
//   kind = 1: Flared 3D Supersonic Mach Cone (+Z nose apex -> -Z open skirt)
//   kind = 2: Curved 3D Schlieren Shock Dome + Ground Mach Lip (+Y apex)
// ============================================================================
function buildShearBladeGeometry(segU = 48, segV = 12) {
  // u: 0 (left horn) -> 0.5 (+Z nose) -> 1 (right horn)
  // v: 0 (feathered inner wake) -> 1 (razor-sharp compressed outer cutting edge)
  const arc = Math.PI * 1.22;
  const pos = [], nrm = [], outDir = [], uv = [], idx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const ang = (u - 0.5) * arc;
      const sa = Math.sin(ang), ca = Math.cos(ang);
      const hornTaper = Math.pow(Math.max(0, Math.sin(u * Math.PI)), 0.58);
      const chord = 0.48 * hornTaper;
      const r = (1.0 - chord) + v * chord;
      // Subtle 3D airfoil camber along Y so even dead edge-on angles have curved lens volume!
      const camber = Math.sin(v * Math.PI) * 0.085 * hornTaper;
      pos.push(sa * r, camber, ca * r);

      // Blend sheet normal (+Y) with outward shock-edge radial normal (sa, 0, ca) near v -> 1
      const edgeMix = smooth(0.45, 1.0, v);
      const nx = sa * edgeMix;
      const ny = 1.0 - 0.55 * edgeMix;
      const nz = ca * edgeMix;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nrm.push(nx / nl, ny / nl, nz / nl);
      outDir.push(sa, 0, ca);
      uv.push(u, v);
    }
  }
  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu, b = a + 1, c = a + stride, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aOut', new THREE.Float32BufferAttribute(outDir, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function buildMachConeGeometry(segU = 44, segV = 14) {
  // u: 0..1 around 360 deg cone; v: 0 (trailing open skirt at z=-0.5) -> 1 (compressed nose apex at z=+0.5)
  const pos = [], nrm = [], outDir = [], uv = [], idx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const omv = Math.max(1e-4, 1.0 - v);
    const r = Math.pow(omv, 0.70); // parabolic Prandtl-Glauert transonic cone!
    const z = v - 0.5;
    const drdv = -0.70 * Math.pow(omv, -0.30);
    const nLen = Math.hypot(1.0, -drdv) || 1;
    const nr = 1.0 / nLen, nz = -drdv / nLen;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const a = u * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      const wob = 1.0 + 0.035 * Math.sin(a * 3.0 + v * 4.0);
      pos.push(ca * r * wob, sa * r * wob, z);
      nrm.push(ca * nr, sa * nr, nz);
      outDir.push(ca, sa, 0.35);
      uv.push(u, v);
    }
  }
  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu, b = a + 1, c = a + stride, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aOut', new THREE.Float32BufferAttribute(outDir, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function buildShockDomeGeometry(segU = 48, segV = 15) {
  // u: 0..1 around 360 deg; v: 0 (flared Mach ground stem) -> 1 (upper dome crown)
  const pos = [], nrm = [], outDir = [], uv = [], idx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const elev = v * Math.PI * 0.485;
    const r = Math.cos(elev) + 0.15 * Math.exp(-v * 7.2);
    const y = Math.sin(elev) * 0.90;
    const drdv = -Math.sin(elev) * Math.PI * 0.485 - 1.08 * Math.exp(-v * 7.2);
    const dydv = Math.cos(elev) * Math.PI * 0.485 * 0.90;
    const nLen = Math.hypot(dydv, -drdv) || 1;
    const nr = dydv / nLen, ny = -drdv / nLen;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const a = u * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      const wob = 1.0 + 0.032 * Math.sin(a * 4.0 + v * 2.5);
      pos.push(ca * r * wob, y, sa * r * wob);
      nrm.push(ca * nr, ny, sa * nr);
      outDir.push(ca * nr, ny, sa * nr);
      uv.push(u, v);
    }
  }
  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu, b = a + 1, c = a + stride, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aOut', new THREE.Float32BufferAttribute(outDir, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// ============================================================================
// Shared Vertex Shader + Dual Fragment Shaders:
//   1) SHEAR_SCENE_FS   -> Whisper-thin glassy Fresnel condensation rim + cutting glint
//   2) SHEAR_DISTORT_FS -> True 3D view-space refractive deflection + Cauchy dispersion!
// ============================================================================
const SHEAR_VS = /* glsl */`
attribute vec3 aOut;
attribute vec4 iTrs;         // xyz: world pos, w: primary scale (radius)
attribute vec4 iScale;       // x: secondary scale (height / length), y: widthScale, z: progress 0..1, w: power
attribute vec4 iRot;         // xyz: yaw, pitch, roll, w: sector (1 = full, <1 = arc)
attribute vec4 iOptic;       // x: refractAmp, y: dispersion, z: rimGain, w: seed
attribute vec3 iColA;        // crisp specular highlight color
attribute vec3 iColB;        // subtle secondary tint
varying vec2 vUv, vOutView, vNormView;
varying vec3 vN, vV, vColA, vColB;
varying float vProg, vPow, vSector, vRefract, vDisp, vRimGain, vSeed, vDist;

mat3 rotYPR(float yaw, float pitch, float roll) {
  float cy = cos(yaw), sy = sin(yaw);
  float cp = cos(pitch), sp = sin(pitch);
  float cr = cos(roll), sr = sin(roll);
  // Extrinsic R_y(yaw) * R_x(pitch) * R_z(roll): roll tilts blade in XY before aiming via pitch & yaw!
  mat3 Ry = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
  mat3 Rx = mat3(1.0, 0.0, 0.0, 0.0, cp, sp, 0.0, -sp, cp);
  mat3 Rz = mat3(cr, sr, 0.0, -sr, cr, 0.0, 0.0, 0.0, 1.0);
  return Ry * Rx * Rz;
}

uniform float uKind; // 0 = blade, 1 = cone, 2 = dome

void main() {
  if (iScale.w <= 0.003 || iTrs.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  mat3 R = rotYPR(iRot.x, iRot.y, iRot.z);
  vec3 sc;
  if (uKind < 0.5) {
    // Blade: XZ scaled by radius iTrs.w, Y camber scaled by iScale.x, chord thinned slightly over life
    sc = vec3(position.x * iTrs.w * iScale.y, position.y * iScale.x, position.z * iTrs.w);
  } else if (uKind < 1.5) {
    // Cone: XY radius iTrs.w, Z length iScale.x
    sc = vec3(position.x * iTrs.w, position.y * iTrs.w, position.z * iScale.x);
  } else {
    // Dome: XZ radius iTrs.w, Y height iScale.x
    sc = vec3(position.x * iTrs.w, position.y * iScale.x, position.z * iTrs.w);
  }

  vec3 wp = iTrs.xyz + R * sc;
  vec3 wn = normalize(R * normal);
  vec3 wo = normalize(R * aOut);

  vec3 nv = (viewMatrix * vec4(wn, 0.0)).xyz;
  vec3 ov = (viewMatrix * vec4(wo, 0.0)).xyz;
  float nvLen = length(nv.xy);
  float ovLen = length(ov.xy);

  vUv = uv;
  vN = wn;
  vV = normalize(cameraPosition - wp);
  vNormView = nvLen > 1e-4 ? nv.xy / nvLen : vec2(0.0, 1.0);
  vOutView  = ovLen > 1e-4 ? ov.xy / ovLen : vNormView;
  vColA = iColA;
  vColB = iColB;
  vProg = iScale.z;
  vPow = iScale.w;
  vSector = iRot.w;
  vRefract = iOptic.x;
  vDisp = iOptic.y;
  vRimGain = iOptic.z;
  vSeed = iOptic.w;

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

// Scene Pass: Crystal-clear interior + whisper-thin grazing Fresnel Mach-vapor rim & razor cutting glint!
const SHEAR_SCENE_FS = /* glsl */`
${NOISE}
uniform float uT, uKind, uFogD;
varying vec2 vUv, vOutView, vNormView;
varying vec3 vN, vV, vColA, vColB;
varying float vProg, vPow, vSector, vRefract, vDisp, vRimGain, vSeed, vDist;

void main() {
  float angDist = abs(vUv.x - 0.5) * 2.0;
  float arcMask = vSector >= 0.99 ? 1.0 : (1.0 - smoothstep(vSector * 0.68, vSector, angDist));
  if (arcMask <= 0.004) discard;

  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  float ndv = abs(dot(N, V));
  float omN = max(1e-4, 1.0 - ndv);

  float rim = 0.0;
  float razor = 0.0;
  float streak = 0.5;

  if (uKind < 0.5) {
    // 0) Crescent Air-Shear Blade: completely clear belly, razor-sharp Mach vapor line at cutting lip (v -> 1)!
    float hornTaper = pow(max(1e-4, sin(vUv.x * 3.14159265)), 0.55);
    float symU = 1.0 - abs(vUv.x * 2.0 - 1.0);
    float n1 = noise2(vec2(symU * 4.5 + uT * 9.5 + vSeed * 5.0, vUv.y * 6.0));
    float n2 = noise2(vec2(symU * 9.5 + uT * 14.0, vUv.y * 11.0 - 2.3));
    streak = n1 * 0.62 + n2 * 0.38;

    // Hair-thin compressed shock line right on the outer cutting edge + subtle trailing wingtip vortex threads!
    float cutLine = exp(-pow(max(1e-4, (1.0 - vUv.y) / 0.055), 2.0)) * hornTaper;
    float subLine = exp(-pow(max(1e-4, abs(vUv.y - 0.76) / 0.045), 2.0)) * hornTaper * smoothstep(0.38, 0.82, streak);
    float tipVortex = exp(-pow(max(1e-4, min(vUv.x, 1.0 - vUv.x) / 0.065), 2.0)) * smoothstep(0.35, 1.0, vUv.y);
    float fresSheen = pow(omN, 3.2) * smoothstep(0.35, 0.98, vUv.y) * hornTaper * 0.42;

    float erode = smoothstep(vProg * 0.52, vProg * 0.52 + 0.36, streak + cutLine * 0.65);
    razor = cutLine * (0.72 + 0.45 * streak);
    rim = (razor * 0.95 + subLine * 0.42 + tipVortex * 0.38 + fresSheen) * erode;
  } else if (uKind < 1.5) {
    // 1) Supersonic Mach Cone: crystal-clear interior + crisp grazing Mach wall & Shock-Diamond rings!
    float ang = vUv.x * 6.2831853;
    vec2 cp = vec2(cos(ang) * 2.4 + vSeed * 4.1, vUv.y * 6.5 + uT * 11.5);
    streak = noise2(cp) * 0.62 + noise2(cp * 2.2 - vec2(1.7, -uT * 7.0)) * 0.38;
    float tailFade = smoothstep(0.03, 0.38, vUv.y);
    float shockDiamonds = pow(0.5 + 0.5 * sin(vUv.y * 24.0 - uT * 18.0 + streak * 1.8), 3.2);
    float noseApex = exp(-pow(max(1e-4, (vUv.y - 0.90) / 0.075), 2.0)) * pow(omN, 2.0);
    razor = pow(omN, 5.8) * tailFade * (0.72 + 0.28 * shockDiamonds) + shockDiamonds * pow(omN, 2.2) * 0.34 * tailFade + noseApex * 0.38;
    float erode = smoothstep(vProg * 0.52, vProg * 0.52 + 0.36, streak + pow(omN, 2.6) * 0.52);
    rim = (pow(omN, 3.6) * 0.42 * tailFade + razor * 0.96) * erode;
  } else {
    // 2) Schlieren 3D Shock Dome: crystal-clear interior + whisper-thin grazing Fresnel shell & Mach lip!
    float ang = vUv.x * 6.2831853;
    vec2 dp = vec2(cos(ang) * 2.8 + sin(ang * 2.0) * 0.8 + vSeed * 5.3, vUv.y * 5.5 - uT * 7.2);
    streak = noise2(dp) * 0.62 + noise2(dp * 2.3 + vec2(3.1, -uT * 4.5)) * 0.38;
    float crownFade = 1.0 - smoothstep(0.62, 0.99, vUv.y);
    float machLip = exp(-pow(max(1e-4, abs(vUv.y - 0.08) / mix(0.22, 0.065, vProg)), 1.8)) * smoothstep(0.0, 0.03, vUv.y);
    razor = pow(omN, 7.6) * crownFade;
    float erode = smoothstep(vProg * 0.55, vProg * 0.55 + 0.35, streak + pow(omN, 3.2) * 0.48);
    rim = (pow(omN, 4.2) * 0.40 * crownFade + razor * 0.98 + machLip * 0.32 * streak) * erode;
  }

  float atten = exp(-vDist * uFogD * 0.45);
  float val = rim * vPow * vRimGain * arcMask * atten;
  if (val <= 0.003) discard;

  vec3 col = mix(vColB * 0.92, vColA * 1.48, clamp(razor * 1.25 + streak * 0.38, 0.0, 1.0));
  gl_FragColor = vec4(col * val, clamp(val, 0.0, 1.0));
}`;

// Distortion Pass: Accumulates physical 3D S-wave air-density gradient (RG), dispersion (B), & caustic focus (A)!
const SHEAR_DISTORT_FS = /* glsl */`
${NOISE}
uniform float uT, uKind;
varying vec2 vUv, vOutView, vNormView;
varying vec3 vN, vV, vColA, vColB;
varying float vProg, vPow, vSector, vRefract, vDisp, vRimGain, vSeed, vDist;

void main() {
  float angDist = abs(vUv.x - 0.5) * 2.0;
  float arcMask = vSector >= 0.99 ? 1.0 : (1.0 - smoothstep(vSector * 0.68, vSector, angDist));
  if (arcMask <= 0.004) discard;

  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  float ndv = abs(dot(N, V));
  float omN = max(1e-4, 1.0 - ndv);

  vec2 deflDir = vOutView;
  float waveProfile = 0.0;
  float caustic = 0.0;
  float dispWeight = 0.0;

  if (uKind < 0.5) {
    // 0) Crescent Air-Shear Blade:
    //    True S-wave Schlieren bow-shock: strong outward compression at cutting lip (v=0.72..1.0),
    //    inward rarefaction trough behind it (v=0.30..0.72), + high-speed FBM shear ripples!
    float hornTaper = pow(max(1e-4, sin(vUv.x * 3.14159265)), 0.52);
    float symU = 1.0 - abs(vUv.x * 2.0 - 1.0);
    float rip1 = noise2(vec2(symU * 5.2 + uT * 10.5 + vSeed * 6.1, vUv.y * 7.5 - uT * 4.0)) - 0.5;
    float rip2 = noise2(vec2(symU * 11.0 + uT * 15.5, vUv.y * 14.0 + 2.7)) - 0.5;
    float ripple = rip1 * 0.65 + rip2 * 0.35;

    float leadShock = exp(-pow(max(1e-4, (vUv.y - 0.86) / 0.13), 2.0)) * (1.0 - smoothstep(0.97, 1.0, vUv.y));
    float rarefact  = -0.62 * exp(-pow(max(1e-4, (vUv.y - 0.54) / 0.22), 2.0));
    float wakeRip   = ripple * 0.55 * smoothstep(0.06, 0.55, vUv.y) * (1.0 - smoothstep(0.85, 1.0, vUv.y));

    waveProfile = (leadShock * 1.25 + rarefact + wakeRip) * hornTaper;
    // Blend outward cutting-edge deflection with 3D sheet-normal deflection so every viewing angle refracts!
    vec2 combDir = vOutView * 0.72 + vNormView * 0.42;
    float cl = length(combDir);
    deflDir = cl > 1e-4 ? combDir / cl : vOutView;
    caustic = leadShock * hornTaper * (0.75 + 0.5 * abs(ripple));
    dispWeight = clamp(abs(waveProfile) * 1.15, 0.0, 1.0);
  } else if (uKind < 1.5) {
    // 1) Supersonic Mach Cone: true S-wave bow-shock silhouette + periodic Shock-Diamond lenses!
    float ang = vUv.x * 6.2831853;
    float rip = noise2(vec2(cos(ang) * 2.6 + vSeed * 4.7, vUv.y * 7.5 + uT * 12.5)) - 0.5;
    float ringWave = sin(vUv.y * 24.0 - uT * 18.0 + rip * 2.0);
    float tailEnv = smoothstep(0.04, 0.38, vUv.y) * (1.0 - smoothstep(0.96, 1.0, vUv.y));
    float bowComp = exp(-pow(max(1e-4, ndv / 0.35), 2.0));
    float bowRare = -0.64 * exp(-pow(max(1e-4, (ndv - 0.48) / 0.24), 2.0));
    float shockRings = ringWave * 0.52 * smoothstep(0.12, 0.90, vUv.y);
    waveProfile = (bowComp * 1.25 + bowRare + shockRings + rip * 0.22) * tailEnv;
    deflDir = vNormView;
    caustic = (bowComp * 0.85 + max(0.0, ringWave) * 0.38 * pow(omN, 1.4)) * tailEnv;
    dispWeight = clamp((bowComp * 1.15 + abs(shockRings) * 0.90) * tailEnv, 0.0, 1.0);
  } else {
    // 2) Schlieren 3D Shock Dome: classic spherical N-wave (outer compression + inner rarefaction ring!)
    float ang = vUv.x * 6.2831853;
    float rip = noise2(vec2(cos(ang) * 3.0 + vSeed * 5.1, vUv.y * 6.0 - uT * 7.5)) - 0.5;
    float crownEnv = (1.0 - smoothstep(0.66, 0.99, vUv.y)) * smoothstep(0.0, 0.04, vUv.y);
    // ndv goes 0 at outer silhouette -> 1 at dome center: creates true 3D S-wave ring regardless of camera!
    float outerComp = exp(-pow(max(1e-4, ndv / 0.34), 2.0));
    float innerRare = -0.68 * exp(-pow(max(1e-4, (ndv - 0.46) / 0.24), 2.0));
    float machStem  = exp(-pow(max(1e-4, (vUv.y - 0.09) / 0.11), 2.0)) * 0.55;
    waveProfile = (outerComp * 1.24 + innerRare + machStem + rip * 0.25 * outerComp) * crownEnv;
    deflDir = vNormView;
    caustic = outerComp * crownEnv * 0.88;
    dispWeight = clamp((outerComp * 1.22 + abs(innerRare) * 0.75 + machStem * 0.55) * crownEnv, 0.0, 1.0);
  }

  // Distance perspective scaling so closer air-blades bend more screen space naturally
  float persp = clamp(14.0 / max(3.5, vDist), 0.35, 2.2);
  float amp = vRefract * vPow * arcMask * persp * 0.82;
  vec2 offset = deflDir * (waveProfile * amp);
  if (length(offset) <= 0.00015) discard;

  // Split-sign RGBA8 encoding (MAX_DEFLECT = 0.085): preserves both +compression and -rarefaction
  // with pure One+One additive accumulation across 100% of mobile & desktop GPUs!
  vec2 enc = clamp(offset / 0.085, -1.0, 1.0);
  gl_FragColor = vec4(max(0.0, enc.x), max(0.0, -enc.x), max(0.0, enc.y), max(0.0, -enc.y));
}`;

// ============================================================================
// 4) Hair-Thin Aerodynamic Light-Threads & Sonic Slipstream Filaments
//    (Rendered in the main 3D scene BEFORE distortion so the clear air-shear
//     lens bends & splits them into dazzling prismatic rainbow arcs!)
// ============================================================================
const THREAD_VS = /* glsl */`
attribute vec4 iPos;         // xyz: world center, w: halfWidth (m)
attribute vec4 iDir;         // xyz: unit direction * length, w: alpha
attribute vec3 iColA;
attribute vec3 iColB;
varying vec2 vUv;
varying vec3 vColA, vColB;
varying float vAlpha, vDist;

void main() {
  if (iDir.w <= 0.004 || iPos.w <= 0.001) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 a = iPos.xyz - iDir.xyz * 0.5;
  vec3 b = iPos.xyz + iDir.xyz * 0.5;
  vec4 va = viewMatrix * vec4(a, 1.0);
  vec4 vb = viewMatrix * vec4(b, 1.0);
  if (va.z > -0.12 && vb.z > -0.12) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  va.z = min(va.z, -0.12);
  vb.z = min(vb.z, -0.12);

  float u = position.y + 0.5; // 0 .. 1 along thread
  float side = position.x * 2.0; // -1 .. +1 across thread
  vec4 p = mix(va, vb, u);
  vec2 d = vb.xy - va.xy;
  float l = length(d);
  vec2 tang = l > 1e-4 ? d / l : vec2(1.0, 0.0);
  vec2 norm = vec2(-tang.y, tang.x);

  // Needle-sharp tapered ends (sakuga / UE5 speed-filament profile!)
  float taper = sin(u * 3.14159265);
  p.xy += norm * (side * iPos.w * (0.25 + 0.75 * taper));

  vUv = vec2(side, u);
  vAlpha = iDir.w * taper;
  vColA = iColA;
  vColB = iColB;
  vDist = length(p.xyz);
  gl_Position = projectionMatrix * p;
}`;

const THREAD_FS = /* glsl */`
uniform float uFogD;
varying vec2 vUv;
varying vec3 vColA, vColB;
varying float vAlpha, vDist;

void main() {
  float d = abs(vUv.x);
  if (d >= 1.0) discard;
  float core = pow(max(1e-4, 1.0 - d), 4.2);
  float halo = pow(max(1e-4, 1.0 - d), 1.5);
  vec3 col = vColB * (halo * 0.95) + vColA * (core * 1.95);
  float atten = exp(-vDist * uFogD * 0.45);
  float val = vAlpha * atten;
  gl_FragColor = vec4(col * val, clamp((halo * 0.5 + core) * val, 0.0, 1.0));
}`;

// ============================================================================
// Factory: createVfxAirShear
// ============================================================================
export function createVfxAirShear({
  fog = { colour: [0.07, 0.12, 0.11], density: 0.008 },
  seed = 20261207,
} = {}) {
  const rng = mulberry32(seed);
  const object = new THREE.Group();
  object.name = 'vfx-air-shear-scene';

  const distortScene = new THREE.Scene();
  distortScene.name = 'vfx-air-shear-distort';

  const fogD = { value: fog.density ?? 0.008 };
  const uTime = { value: 0 };

  // Offscreen split-sign RGBA8 3D Distortion Accumulation Target (0.75x res, 100% mobile GPU compatible!)
  const distortRT = new THREE.WebGLRenderTarget(512, 512, {
    type: THREE.UnsignedByteType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  });

  // Pure additive One+One blending on BOTH RGB & Alpha so split-sign (posX,negX,posY,negY) accumulates cleanly!
  const DISTORT_BLEND = {
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
  };

  function makeDualShearLayer(baseGeo, kindId, maxCount) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = baseGeo.index;
    geo.setAttribute('position', baseGeo.attributes.position);
    geo.setAttribute('normal', baseGeo.attributes.normal);
    geo.setAttribute('aOut', baseGeo.attributes.aOut);
    geo.setAttribute('uv', baseGeo.attributes.uv);

    const trsArr   = new Float32Array(maxCount * 4);
    const scaleArr = new Float32Array(maxCount * 4);
    const rotArr   = new Float32Array(maxCount * 4);
    const opticArr = new Float32Array(maxCount * 4);
    const colAArr  = new Float32Array(maxCount * 3);
    const colBArr  = new Float32Array(maxCount * 3);

    const attrTrs   = new THREE.InstancedBufferAttribute(trsArr, 4).setUsage(THREE.DynamicDrawUsage);
    const attrScale = new THREE.InstancedBufferAttribute(scaleArr, 4).setUsage(THREE.DynamicDrawUsage);
    const attrRot   = new THREE.InstancedBufferAttribute(rotArr, 4).setUsage(THREE.DynamicDrawUsage);
    const attrOptic = new THREE.InstancedBufferAttribute(opticArr, 4).setUsage(THREE.DynamicDrawUsage);
    const attrColA  = new THREE.InstancedBufferAttribute(colAArr, 3).setUsage(THREE.DynamicDrawUsage);
    const attrColB  = new THREE.InstancedBufferAttribute(colBArr, 3).setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute('iTrs', attrTrs);
    geo.setAttribute('iScale', attrScale);
    geo.setAttribute('iRot', attrRot);
    geo.setAttribute('iOptic', attrOptic);
    geo.setAttribute('iColA', attrColA);
    geo.setAttribute('iColB', attrColB);
    geo.instanceCount = 0;

    const sceneMesh = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        uniforms: { uT: uTime, uKind: { value: kindId }, uFogD: fogD },
        vertexShader: SHEAR_VS,
        fragmentShader: SHEAR_SCENE_FS,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    sceneMesh.frustumCulled = false;
    sceneMesh.renderOrder = 10;
    sceneMesh.visible = false;
    object.add(sceneMesh);

    const distortMesh = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        uniforms: { uT: uTime, uKind: { value: kindId } },
        vertexShader: SHEAR_VS,
        fragmentShader: SHEAR_DISTORT_FS,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        ...DISTORT_BLEND,
        side: THREE.DoubleSide,
      }),
    );
    distortMesh.frustumCulled = false;
    distortMesh.visible = false;
    distortScene.add(distortMesh);

    return {
      maxCount, geo, sceneMesh, distortMesh,
      trsArr, scaleArr, rotArr, opticArr, colAArr, colBArr,
      attrTrs, attrScale, attrRot, attrOptic, attrColA, attrColB,
      pool: [],
    };
  }

  const bladeLayer = makeDualShearLayer(buildShearBladeGeometry(48, 12), 0, 18);
  const coneLayer  = makeDualShearLayer(buildMachConeGeometry(44, 14), 1, 10);
  const domeLayer  = makeDualShearLayer(buildShockDomeGeometry(48, 15), 2, 10);

  // ---- 4. Slipstream Light-Threads Pool (1 instanced draw call in main scene)
  const MAX_THREADS = 160;
  const thQuad = new THREE.PlaneGeometry(1, 1, 1, 4);
  const thGeo = new THREE.InstancedBufferGeometry();
  thGeo.index = thQuad.index;
  thGeo.setAttribute('position', thQuad.attributes.position);

  const thPosArr  = new Float32Array(MAX_THREADS * 4);
  const thDirArr  = new Float32Array(MAX_THREADS * 4);
  const thColAArr = new Float32Array(MAX_THREADS * 3);
  const thColBArr = new Float32Array(MAX_THREADS * 3);
  thGeo.setAttribute('iPos',  new THREE.InstancedBufferAttribute(thPosArr, 4).setUsage(THREE.DynamicDrawUsage));
  thGeo.setAttribute('iDir',  new THREE.InstancedBufferAttribute(thDirArr, 4).setUsage(THREE.DynamicDrawUsage));
  thGeo.setAttribute('iColA', new THREE.InstancedBufferAttribute(thColAArr, 3).setUsage(THREE.DynamicDrawUsage));
  thGeo.setAttribute('iColB', new THREE.InstancedBufferAttribute(thColBArr, 3).setUsage(THREE.DynamicDrawUsage));
  thGeo.instanceCount = 0;

  const threadMesh = new THREE.Mesh(
    thGeo,
    new THREE.ShaderMaterial({
      uniforms: { uFogD: fogD },
      vertexShader: THREAD_VS,
      fragmentShader: THREAD_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  threadMesh.frustumCulled = false;
  threadMesh.renderOrder = 6; // drawn behind air-shear rim & captured before post refraction!
  threadMesh.visible = false;
  object.add(threadMesh);

  const threadPool = [];

  function extractVec3(v, def = [0, 0, 0]) {
    if (!v) return [...def];
    if (Array.isArray(v)) return [v[0], v[1], v[2]];
    return [v.x ?? def[0], v.y ?? def[1], v.z ?? def[2]];
  }

  function dirToYawPitch(dx, dy, dz) {
    const hl = Math.hypot(dx, dz);
    const yaw = hl > 1e-4 ? Math.atan2(dx, dz) : 0;
    const pitch = -Math.atan2(dy, Math.max(1e-4, hl));
    return [yaw, pitch];
  }

  // --------------------------------------------------------------------------
  // 1) Spawn 3D Swept Crescent Air-Shear Blade ("เสี้ยวใบมีดเฉือนอากาศใสหักเหแสง")
  // --------------------------------------------------------------------------
  function blade(origin, opts = {}) {
    const [ox, oy, oz] = extractVec3(origin, [0, 2.2, 0]);
    const [vx, vy, vz] = extractVec3(opts.vel, [0, 0, 0]);
    const radius = opts.radius ?? 4.8;
    const r0 = opts.r0 ?? radius * 0.72;
    const r1 = opts.r1 ?? radius * 1.15;
    const camber = opts.camber ?? radius * 0.28;
    const widthScale = opts.widthScale ?? 1.0;

    let yaw = opts.yaw;
    let pitch = opts.pitch;
    if (yaw === undefined || pitch === undefined) {
      const sp = Math.hypot(vx, vy, vz);
      if (sp > 0.05) {
        const [yw, pt] = dirToYawPitch(vx, vy, vz);
        if (yaw === undefined) yaw = yw;
        if (pitch === undefined) pitch = pt;
      } else {
        yaw = yaw ?? 0;
        pitch = pitch ?? 0;
      }
    }
    const roll = opts.roll ?? 0;

    if (bladeLayer.pool.length >= bladeLayer.maxCount) bladeLayer.pool.shift();
    bladeLayer.pool.push({
      x: ox, y: oy, z: oz,
      vx, vy, vz,
      drag: opts.drag ?? 1.35,
      r0, r1,
      h0: camber * 0.85, h1: camber * 1.15,
      w0: widthScale, w1: widthScale * (opts.thinEnd ?? 0.68),
      yaw, pitch, roll,
      spinRoll: opts.spinRoll ?? 0,
      sector: opts.sector ?? 1.0,
      refract: opts.refract ?? 0.032,
      disp: opts.dispersion ?? 0.92,
      rimGain: opts.rimGain ?? 0.78,
      life: opts.life ?? 0.78,
      delay: opts.delay ?? 0,
      t: -(opts.delay ?? 0),
      colA: toRgb3(opts.core ?? '#f4fffb'),
      colB: toRgb3(opts.edge ?? '#68f7b8'),
      seed: rng(),
    });
  }

  // --------------------------------------------------------------------------
  // 2) Spawn 3D Supersonic Mach Cone ("กรวยแหวกกำแพงเสียงบิดแสง")
  // --------------------------------------------------------------------------
  function cone(origin, opts = {}) {
    const [ox, oy, oz] = extractVec3(origin, [0, 2.2, 0]);
    const [dx, dy, dz] = extractVec3(opts.dir, [0, 0, 1]);
    const dl = Math.hypot(dx, dy, dz) || 1;
    const ux = dx / dl, uy = dy / dl, uz = dz / dl;
    const [yawDef, pitchDef] = dirToYawPitch(ux, uy, uz);
    const speed = opts.speed ?? 16.0;
    const radius = opts.radius ?? 3.4;
    const length = opts.length ?? 9.5;

    if (coneLayer.pool.length >= coneLayer.maxCount) coneLayer.pool.shift();
    coneLayer.pool.push({
      x: ox, y: oy, z: oz,
      vx: ux * speed, vy: uy * speed, vz: uz * speed,
      drag: opts.drag ?? 1.85,
      r0: opts.r0 ?? radius * 0.45,
      r1: radius * 1.22,
      h0: length * 0.55,
      h1: length * 1.15,
      w0: 1, w1: 1,
      yaw: opts.yaw ?? yawDef,
      pitch: opts.pitch ?? pitchDef,
      roll: opts.roll ?? rng() * TAU,
      spinRoll: opts.spinRoll ?? 2.4,
      sector: 1.0,
      refract: opts.refract ?? 0.028,
      disp: opts.dispersion ?? 0.88,
      rimGain: opts.rimGain ?? 0.72,
      life: opts.life ?? 0.82,
      delay: opts.delay ?? 0,
      t: -(opts.delay ?? 0),
      colA: toRgb3(opts.core ?? '#f4fffb'),
      colB: toRgb3(opts.edge ?? '#68f7b8'),
      seed: rng(),
    });
  }

  // --------------------------------------------------------------------------
  // 3) Spawn 3D Schlieren Shockwave Pressure Dome ("โดมคลื่นกระแทกบิดแสง")
  // --------------------------------------------------------------------------
  function dome(origin, opts = {}) {
    const [ox, oy, oz] = extractVec3(origin, [0, 0.25, 0]);
    const radius = opts.radius ?? 13.0;
    const height = opts.height ?? radius * 0.56;
    const life = opts.life ?? 0.86;
    const colA = toRgb3(opts.core ?? '#f4fffb');
    const colB = toRgb3(opts.edge ?? '#68f7b8');

    const pushShell = (rMax, hMax, dur, delay, refAmp, rimScale) => {
      if (domeLayer.pool.length >= domeLayer.maxCount) domeLayer.pool.shift();
      domeLayer.pool.push({
        x: ox, y: Math.max(0.02, oy), z: oz,
        vx: 0, vy: 0, vz: 0, drag: 0,
        r0: opts.r0 ?? Math.max(0.55, rMax * 0.09),
        r1: rMax,
        h0: Math.max(0.40, hMax * 0.14),
        h1: hMax,
        w0: 1, w1: 1,
        yaw: opts.yaw ?? 0,
        pitch: opts.pitch ?? 0,
        roll: opts.roll ?? 0,
        spinRoll: 0,
        sector: opts.sector ?? 1.0,
        refract: refAmp,
        disp: opts.dispersion ?? 0.90,
        rimGain: rimScale,
        life: dur,
        delay,
        t: -delay,
        colA, colB,
        seed: rng(),
      });
    };

    pushShell(radius, height, life, opts.delay ?? 0, opts.refract ?? 0.030, opts.rimGain ?? 0.72);
    if (opts.echo !== false) {
      pushShell(
        radius * 0.68, height * 0.74, life * 0.84,
        (opts.delay ?? 0) + 0.09, (opts.refract ?? 0.030) * 0.58, (opts.rimGain ?? 0.72) * 0.62,
      );
    }
  }

  // --------------------------------------------------------------------------
  // 4) Spawn Hair-Thin Aerodynamic Light-Threads (for crisp Schlieren caustics!)
  // --------------------------------------------------------------------------
  function threads(origin, opts = {}) {
    const [ox, oy, oz] = extractVec3(origin, [0, 2.2, 0]);
    const count = opts.count ?? 26;
    const [dx, dy, dz] = extractVec3(opts.dir, [0, 0, 1]);
    const dl = Math.hypot(dx, dy, dz) || 1;
    const ux = dx / dl, uy = dy / dl, uz = dz / dl;
    const radial = opts.radial ?? false;
    const spread = opts.spread ?? 0.75;
    const span = opts.span ?? 3.6;
    const speed = opts.speed ?? 15.0;
    const lenBase = opts.length ?? 2.8;
    const widthBase = opts.width ?? 0.075;
    const colA = toRgb3(opts.core ?? '#ffffff');
    const colB = toRgb3(opts.edge ?? '#68f7b8');
    const roll = opts.roll ?? 0;
    const cr = Math.cos(roll), sr = Math.sin(roll);

    // Local orthonormal frame perpendicular to (ux, uy, uz)
    let rx = uz, ry = 0, rz = -ux;
    const rl = Math.hypot(rx, rz);
    if (rl > 1e-3) { rx /= rl; rz /= rl; } else { rx = 1; rz = 0; }
    const upx = uy * rz - uz * ry;
    const upy = uz * rx - ux * rz;
    const upz = ux * ry - uy * rx;
    // Rotate span axis by blade roll so threads fan right along the blade's cutting plane!
    const bx = rx * cr + upx * sr;
    const by = ry * cr + upy * sr;
    const bz = rz * cr + upz * sr;
    const nx = -rx * sr + upx * cr;
    const ny = -ry * sr + upy * cr;
    const nz = -rz * sr + upz * cr;

    for (let i = 0; i < count; i++) {
      if (threadPool.length >= MAX_THREADS) threadPool.shift();
      let tx, ty, tz, px, py, pz;
      if (radial) {
        const a = (i / count) * TAU + (rng() - 0.5) * 0.25;
        const elev = (rng() - 0.32) * 0.95;
        const ce = Math.cos(elev), se = Math.sin(elev);
        tx = Math.cos(a) * ce;
        ty = Math.max(0.05, se + 0.22);
        tz = Math.sin(a) * ce;
        const tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl; ty /= tl; tz /= tl;
        const rStart = 0.55 + rng() * 1.4;
        px = ox + tx * rStart;
        py = Math.max(0.18, oy + ty * rStart);
        pz = oz + tz * rStart;
      } else {
        const s = ((i + 0.5) / count - 0.5) * 2.0 + (rng() - 0.5) * 0.22;
        const offN = (rng() - 0.5) * spread * 1.3;
        const offZ = (rng() - 0.5) * 1.6;
        px = ox + bx * (s * span) + nx * offN + ux * offZ;
        py = Math.max(0.18, oy + by * (s * span) + ny * offN + uy * offZ);
        pz = oz + bz * (s * span) + nz * offN + uz * offZ;

        tx = ux + bx * (s * spread * 0.55) + nx * ((rng() - 0.5) * 0.28);
        ty = uy + by * (s * spread * 0.55) + ny * ((rng() - 0.5) * 0.28);
        tz = uz + bz * (s * spread * 0.55) + nz * ((rng() - 0.5) * 0.28);
        const tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl; ty /= tl; tz /= tl;
      }

      const sp = speed * (0.55 + 0.75 * rng());
      threadPool.push({
        x: px, y: py, z: pz,
        vx: tx * sp, vy: ty * sp, vz: tz * sp,
        ux: tx, uy: ty, uz: tz,
        drag: 2.3,
        len0: lenBase * (0.65 + 0.75 * rng()),
        w: widthBase * (0.68 + 0.65 * rng()),
        alpha: (opts.alpha ?? 0.88) * (0.7 + 0.45 * rng()),
        life: (opts.life ?? 0.52) * (0.72 + 0.55 * rng()),
        delay: (opts.delay ?? 0) + rng() * 0.045,
        t: -((opts.delay ?? 0) + rng() * 0.045),
        colA,
        colB: i % 3 === 0 ? colA : colB,
      });
    }
  }

  function stepLayer(layer, dt, expandPow) {
    let c = 0;
    const pool = layer.pool;
    for (let i = pool.length - 1; i >= 0; i--) {
      const it = pool[i];
      it.t += dt;
      if (it.t >= it.life) { pool.splice(i, 1); continue; }
      if (it.t < 0) continue;

      if (dt > 0) {
        const damp = Math.exp(-it.drag * dt);
        it.vx *= damp; it.vy *= damp; it.vz *= damp;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.z += it.vz * dt;
        it.roll += it.spinRoll * dt;
      }

      const u = clamp(it.t / it.life, 0, 1);
      const ease = Math.pow(Math.max(1e-4, u), expandPow);
      const curR = mix(it.r0, it.r1, ease);
      const curH = mix(it.h0, it.h1, ease);
      const curW = mix(it.w0, it.w1, u);
      const pow = smooth(0, 0.07, u) * Math.pow(Math.max(0, 1 - u), 1.18);

      const o4 = c * 4, o3 = c * 3;
      layer.trsArr[o4]     = it.x; layer.trsArr[o4 + 1]   = it.y; layer.trsArr[o4 + 2]   = it.z; layer.trsArr[o4 + 3]   = curR;
      layer.scaleArr[o4]   = curH; layer.scaleArr[o4 + 1] = curW; layer.scaleArr[o4 + 2] = u;    layer.scaleArr[o4 + 3] = pow;
      layer.rotArr[o4]     = it.yaw; layer.rotArr[o4 + 1] = it.pitch; layer.rotArr[o4 + 2] = it.roll; layer.rotArr[o4 + 3] = it.sector;
      layer.opticArr[o4]   = it.refract; layer.opticArr[o4 + 1] = it.disp; layer.opticArr[o4 + 2] = it.rimGain; layer.opticArr[o4 + 3] = it.seed;
      layer.colAArr[o3]    = it.colA[0]; layer.colAArr[o3 + 1]  = it.colA[1]; layer.colAArr[o3 + 2]  = it.colA[2];
      layer.colBArr[o3]    = it.colB[0]; layer.colBArr[o3 + 1]  = it.colB[1]; layer.colBArr[o3 + 2]  = it.colB[2];
      c++;
    }
    layer.geo.instanceCount = c;
    const vis = c > 0;
    layer.sceneMesh.visible = vis;
    layer.distortMesh.visible = vis;
    if (vis) {
      layer.attrTrs.needsUpdate = true;
      layer.attrScale.needsUpdate = true;
      layer.attrRot.needsUpdate = true;
      layer.attrOptic.needsUpdate = true;
      layer.attrColA.needsUpdate = true;
      layer.attrColB.needsUpdate = true;
    }
    return c;
  }

  let activeDistortCount = 0;

  function update(dt) {
    uTime.value += dt;
    const cB = stepLayer(bladeLayer, dt, 0.56);
    const cC = stepLayer(coneLayer, dt, 0.52);
    const cD = stepLayer(domeLayer, dt, 0.48);
    activeDistortCount = cB + cC + cD;

    // Step slipstream light-threads
    let tc = 0;
    for (let i = threadPool.length - 1; i >= 0; i--) {
      const th = threadPool[i];
      th.t += dt;
      if (th.t >= th.life) { threadPool.splice(i, 1); continue; }
      if (th.t < 0) continue;

      if (dt > 0) {
        const damp = Math.exp(-th.drag * dt);
        th.vx *= damp; th.vy *= damp; th.vz *= damp;
        th.x += th.vx * dt;
        th.y += th.vy * dt;
        th.z += th.vz * dt;
      }

      const u = clamp(th.t / th.life, 0, 1);
      const len = th.len0 * (0.45 + 0.75 * Math.sin(u * Math.PI));
      const alpha = th.alpha * smooth(0, 0.10, u) * Math.pow(Math.max(0, 1 - u), 1.25);

      const o4 = tc * 4, o3 = tc * 3;
      thPosArr[o4]   = th.x; thPosArr[o4 + 1] = th.y; thPosArr[o4 + 2] = th.z; thPosArr[o4 + 3] = th.w;
      thDirArr[o4]   = th.ux * len; thDirArr[o4 + 1] = th.uy * len; thDirArr[o4 + 2] = th.uz * len; thDirArr[o4 + 3] = alpha;
      thColAArr[o3]  = th.colA[0]; thColAArr[o3 + 1] = th.colA[1]; thColAArr[o3 + 2] = th.colA[2];
      thColBArr[o3]  = th.colB[0]; thColBArr[o3 + 1] = th.colB[1]; thColBArr[o3 + 2] = th.colB[2];
      tc++;
    }
    thGeo.instanceCount = tc;
    threadMesh.visible = tc > 0;
    if (tc > 0) {
      thGeo.attributes.iPos.needsUpdate = true;
      thGeo.attributes.iDir.needsUpdate = true;
      thGeo.attributes.iColA.needsUpdate = true;
      thGeo.attributes.iColB.needsUpdate = true;
    }
  }

  const prevClearColor = new THREE.Color();
  function renderDistortion(renderer, camera) {
    if (!renderer || !camera || activeDistortCount <= 0 || !object.visible) {
      return false;
    }
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    const prevClearAlpha = renderer.getClearAlpha();
    renderer.getClearColor(prevClearColor);

    renderer.setRenderTarget(distortRT);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    renderer.autoClear = false;
    renderer.render(distortScene, camera);

    renderer.autoClear = prevAutoClear;
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.setRenderTarget(prevTarget);
    return true;
  }

  function setSize(width, height, dpr = 1) {
    const scale = 0.75; // 0.75x resolution gives silky refraction with minimal mobile GPU fillrate!
    const w = Math.max(2, Math.floor(width * dpr * scale));
    const h = Math.max(2, Math.floor(height * dpr * scale));
    if (distortRT.width !== w || distortRT.height !== h) {
      distortRT.setSize(w, h);
    }
  }

  function clear() {
    for (const layer of [bladeLayer, coneLayer, domeLayer]) {
      layer.pool.length = 0;
      layer.geo.instanceCount = 0;
      layer.sceneMesh.visible = false;
      layer.distortMesh.visible = false;
    }
    threadPool.length = 0;
    thGeo.instanceCount = 0;
    threadMesh.visible = false;
    activeDistortCount = 0;
  }

  function setFog({ density } = {}) {
    if (density !== undefined) fogD.value = density;
  }

  function recolor(pal = {}) {
    const cCore = pal.core ? toRgb3(pal.core) : null;
    const cEdge = pal.edge ? toRgb3(pal.edge) : null;
    for (const layer of [bladeLayer, coneLayer, domeLayer]) {
      for (const it of layer.pool) {
        if (cCore) it.colA = cCore;
        if (cEdge) it.colB = cEdge;
      }
    }
    for (const th of threadPool) {
      if (cCore) th.colA = cCore;
      if (cEdge) th.colB = cEdge;
    }
    update(0);
  }

  function warm(renderer) {
    if (!renderer) return;
    const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 300);
    cam.position.set(0, 5, 18);
    cam.lookAt(0, 2, 0);
    const layers = [bladeLayer, coneLayer, domeLayer];
    const visS = layers.map((l) => l.sceneMesh.visible);
    const visD = layers.map((l) => l.distortMesh.visible);
    const visT = threadMesh.visible;
    layers.forEach((l) => { l.sceneMesh.visible = true; l.distortMesh.visible = true; });
    threadMesh.visible = true;
    renderer.compile(object, cam);
    renderer.compile(distortScene, cam);
    layers.forEach((l, i) => { l.sceneMesh.visible = visS[i]; l.distortMesh.visible = visD[i]; });
    threadMesh.visible = visT;
  }

  return {
    object,
    distortScene,
    distortTexture: distortRT.texture,
    hasActive: () => activeDistortCount > 0 && object.visible,
    blade,
    cone,
    dome,
    threads,
    update,
    renderDistortion,
    setSize,
    clear,
    setFog,
    recolor,
    warm,
  };
}
