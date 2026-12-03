/* ==========================================================================
   vfx-waves.js  —  reusable Unreal Engine 5-inspired Dynamic 3D Blast-Wave Kit,
   built on 3 Dec 2026 from her VFX showcase & 3D fluid references:
   "Unreal เวลาทำคลื่นระเบิดสวยมาก มีทั้งคลื่นแบบใส คลื่นควัน คลื่นหลากหลายมาก ดูมีไดนามิก
   เราควรสร้างชุดคลื่นของเรา แล้วเอามาใช้กับ VFX ทั้งหมดของเราให้เข้ากัน"

   One job: draw dynamic, layered 3D blast waves (never flat 2D neon floor rings!)
   that any skill or showcase preset can trigger in its own palette:
     1) waves.air(origin, opts)     — Glassy 3D Air-Pressure Dome / Mach Lip + Echo Shell
                                      (Fresnel condensation sheen + scrolling vapor wisps +
                                       automatic screen-space air refraction readout)
     2) waves.smoke(origin, opts)   — Rolling Toroidal Vortex Smoke & Vapor Wave
                                      (soft non-lumpy 2-stage domain-warped FBM clouds
                                       curling outward & over along the ground, lit from core)
     3) waves.energy(origin, opts)  — Sculpted 3D Eroded Energy Crown / Shear Wave +
                                      Shock-Pushed 3D Curl-Noise Fluid Droplet Splash

   Usage:
     const waves = createVfxWaves({ heightAt, fog, seed })
     scene.add(waves.object)
     waves.air(v3, { radius, height, life, echo, dir, tilt, core, mid, edge, refract })
     waves.smoke(v3, { radius, count, life, speed, heat, core, mid, darkBelly, darkTop, mist })
     waves.energy(v3, { radius, height, life, layers, splash, core, mid, edge, dark })
     waves.update(dt, camera)
     waves.setFog({ colour, density })
     waves.clear()
     waves.warm(renderer)
     waves.screen   -> { center: Vector3, refractR, refractW, refractAmp }

   GLSL / Half-Float Bloom safety:
     Every pow() base is clamped >= 1e-4, every atan/normalize is zero-guarded, and
     colours are stored as explicit RGB Vector3s (never Vector3.copy(Color)).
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

// Divergence-free 3D trigonometric curl velocity field (adapted from her 3D Fluid ref)
function sampleCurl3(x, y, z, t, out) {
  const s = 0.42;
  const px = x * s, py = y * s, pz = z * s;
  const t1 = t * 0.85, t2 = t * 0.62;
  const dx = Math.sin(py * 1.7 + t1) - Math.cos(pz * 1.5 - t2)
           + 0.48 * (Math.sin(py * 3.4 - t2 * 1.6) - Math.cos(pz * 3.1 + t1 * 1.3));
  const dy = Math.sin(pz * 1.6 + t2) - Math.cos(px * 1.8 + t1)
           + 0.48 * (Math.sin(pz * 3.3 + t1 * 1.4) - Math.cos(px * 3.5 - t2 * 1.5));
  const dz = Math.sin(px * 1.5 - t1) - Math.cos(py * 1.6 + t2)
           + 0.48 * (Math.sin(px * 3.2 + t2 * 1.5) - Math.cos(py * 3.3 - t1 * 1.4));
  out[0] = dx * 0.58;
  out[1] = dy * 0.58;
  out[2] = dz * 0.58;
  return out;
}

// Shared soft non-lumpy 2-stage domain-warped FBM cloud sheet (2x2 tiles, 384x384)
let sharedWaveCloudTex = null;
function getWaveCloudSheet() {
  if (sharedWaveCloudTex) return sharedWaveCloudTex;
  const S = 192;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S * 2;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(S * 2, S * 2);

  const makeGridNoise = (seedVal) => {
    const r = mulberry32(seedVal);
    const G = 24, g = new Float32Array(G * G);
    for (let i = 0; i < g.length; i++) g[i] = r();
    const at = (ix, iy) => g[((iy % G + G) % G) * G + ((ix % G + G) % G)];
    return (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y);
      const fx = x - ix, fy = y - iy;
      const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
      const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
      return (at(ix, iy) * (1 - ux) + at(ix + 1, iy) * ux) * (1 - uy)
           + (at(ix, iy + 1) * (1 - ux) + at(ix + 1, iy + 1) * ux) * uy;
    };
  };

  for (let tile = 0; tile < 4; tile++) {
    const nA = makeGridNoise(701 + tile * 41);
    const nB = makeGridNoise(829 + tile * 59);
    const fbm = (x, y) => nA(x, y) * 0.50 + nB(x * 2.07 + 3.1, y * 2.07 + 1.7) * 0.29
                        + nA(x * 4.23 + 7.4, y * 4.23 + 5.2) * 0.14 + nB(x * 8.5 + 2.9, y * 8.5 + 8.1) * 0.07;
    const ox = (tile % 2) * S, oy = Math.floor(tile / 2) * S;
    const dens = new Float32Array(S * S);

    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = ((x + 0.5) / S) * 2 - 1;
        const w = ((y + 0.5) / S) * 2 - 1;
        const radUnwarped = Math.hypot(u, w);
        if (radUnwarped >= 0.92) { dens[y * S + x] = 0; continue; }
        const px = (u + 1) * 1.58 + tile * 2.9;
        const py = (w + 1) * 2.02 + tile * 2.1;
        const wx = fbm(px, py) - 0.5;
        const wy = fbm(px + 5.2, py + 1.3) - 0.5;
        const f = fbm(px + wx * 2.5, py + wy * 2.5);
        const detail = fbm(px * 2.35 + wy * 1.9, py * 2.35 - wx * 1.9);
        const warpedEnv = Math.pow(clamp(1.0 - Math.hypot(u * 0.94 + wx * 0.46, w * 1.06 + wy * 0.44) / 0.98, 0, 1), 1.05);
        const outerFeather = 1.0 - smooth(0.42, 0.90, radUnwarped);
        const cloudFbm = clamp((f * 0.68 + detail * 0.32 - 0.08) / 0.66, 0, 1);
        dens[y * S + x] = clamp(warpedEnv * outerFeather * Math.pow(Math.max(1e-4, cloudFbm), 0.95) * 1.48, 0, 1);
      }
    }

    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const d = dens[y * S + x];
        const dUp = dens[Math.max(0, y - 4) * S + x];
        const dDn = dens[Math.min(S - 1, y + 4) * S + x];
        const dLf = dens[y * S + Math.max(0, x - 4)];
        const dRt = dens[y * S + Math.min(S - 1, x + 4)];
        const nx = clamp(0.5 + (dLf - dRt) * 1.15, 0, 1);
        const ny = clamp(0.5 + (dDn - dUp) * 1.15, 0, 1);
        const thick = clamp(Math.pow(Math.max(1e-4, d), 1.30), 0, 1);
        const k = ((oy + y) * S * 2 + ox + x) * 4;
        img.data[k]     = Math.round(nx * 255);
        img.data[k + 1] = Math.round(ny * 255);
        img.data[k + 2] = Math.round(thick * 255);
        img.data[k + 3] = Math.round(d * 255);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  sharedWaveCloudTex = tex;
  return tex;
}

// ============================================================================
// 1. Glassy 3D Air-Pressure Bell / Dome + Flared Mach Lip Geometry & Shader
//    Sculpted 3D curved dome whose lower skirt flares slightly outward like a
//    real supersonic Mach stem, with organic azimuthal ripple undulation so it
//    NEVER reads as a rigid sphere or flat circle.
// ============================================================================
function buildAirBellGeometry(segU = 40, segV = 14) {
  const pos = [], nrm = [], uv = [], idx = [];
  for (let j = 0; j <= segV; j++) {
    const v = j / segV; // 0 = ground skirt lip -> 1 = upper dome crown
    const elev = v * Math.PI * 0.48;
    const baseR = Math.cos(elev) + 0.14 * Math.exp(-v * 7.5); // Mach pressure lip near v=0!
    const y = Math.sin(elev) * 0.88;
    const drdv = -Math.sin(elev) * Math.PI * 0.48 - 1.05 * Math.exp(-v * 7.5);
    const dydv = Math.cos(elev) * Math.PI * 0.48 * 0.88;
    const nLen = Math.hypot(dydv, -drdv) || 1;
    const nr = dydv / nLen, ny = -drdv / nLen;

    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const a = u * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      // Subtle 3D asymmetric pressure undulation
      const wob = 1.0 + 0.045 * Math.sin(a * 3.0 + v * 2.2) + 0.028 * Math.cos(a * 5.0 - v * 3.1);
      pos.push(ca * baseR * wob, y, sa * baseR * wob);
      nrm.push(ca * nr, ny, sa * nr);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = j * (segU + 1) + i;
      const b = a + 1;
      const c = a + segU + 1;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const AIR_WAVE_VS = /* glsl */`
attribute vec4 iTrs;         // xyz: world center, w: XZ radius
attribute vec4 iShape;       // x: Y height, y: progress 0..1, z: opacity, w: yaw
attribute vec4 iTilt;        // xy: pitchX, rollZ, z: sectorArc (1 = 360 deg, <1 = directional cone), w: seed
attribute vec3 iColA;        // crisp rim highlight (white/ice/mint)
attribute vec3 iColB;        // subtle secondary tint (emerald/gold/cyan)
varying vec2 vUv;
varying vec3 vN, vV, vColA, vColB;
varying float vProg, vGain, vSector, vSeed, vDist;

mat3 rotYPR(float yaw, float pitch, float roll) {
  float cy = cos(yaw), sy = sin(yaw);
  float cp = cos(pitch), sp = sin(pitch);
  float cr = cos(roll), sr = sin(roll);
  return mat3(
    cy * cr + sy * sp * sr, cp * sr, -sy * cr + cy * sp * sr,
    -cy * sr + sy * sp * cr, cp * cr, sy * sr + cy * sp * cr,
    sy * cp, -sp, cy * cp
  );
}

void main() {
  if (iShape.z <= 0.003 || iTrs.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  mat3 R = rotYPR(iShape.w, iTilt.x, iTilt.y);
  vec3 scaled = vec3(position.x * iTrs.w, position.y * iShape.x, position.z * iTrs.w);
  vec3 wp = iTrs.xyz + R * scaled;
  vec3 wn = normalize(R * normalize(vec3(normal.x / max(0.2, iTrs.w), normal.y / max(0.2, iShape.x), normal.z / max(0.2, iTrs.w))));

  vUv = uv;
  vN = wn;
  vV = normalize(cameraPosition - wp);
  vColA = iColA;
  vColB = iColB;
  vProg = iShape.y;
  vGain = iShape.z;
  vSector = iTilt.z;
  vSeed = iTilt.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const AIR_WAVE_FS = /* glsl */`
${NOISE}
uniform float uT, uFogD;
varying vec2 vUv;
varying vec3 vN, vV, vColA, vColB;
varying float vProg, vGain, vSector, vSeed, vDist;
void main() {
  // Optional directional arc mask (for forward slashes & railstrikes; vUv.x = 0.5 faces +Z after yaw)
  float angDist = abs(vUv.x - 0.5) * 2.0;
  float arcMask = vSector >= 0.99 ? 1.0 : (1.0 - smoothstep(vSector * 0.68, vSector, angDist));
  if (arcMask <= 0.004) discard;

  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  float ndv = abs(dot(N, V));
  float omN = max(1e-4, 1.0 - ndv);

  // 1. Crisp 3D Fresnel glassy air-pressure shell (grazing silhouette catches light like compressed air!)
  float fresnel = pow(omN, 3.35);
  float razorRim = pow(omN, 7.5);

  // 2. Fast-scrolling 2-octave vapor condensation streaks breaking up the shell dynamically
  float ang = vUv.x * 6.2831853;
  vec2 np = vec2(cos(ang) * 2.6 + sin(ang * 2.0) * 0.8 + vSeed * 5.1, vUv.y * 5.2 - uT * 6.8 - vProg * 3.5);
  float streak = noise2(np) * 0.62 + noise2(np * 2.35 + vec2(3.1, -uT * 4.2)) * 0.38;

  // 3. Thinning Mach-stem lip near ground + soft upper dome fade (NEVER a flat floor ring!)
  float bandThin = mix(0.32, 0.08, vProg);
  float lipWave = exp(-pow(max(1e-4, abs(vUv.y - 0.09) / bandThin), 1.8)) * smoothstep(0.0, 0.035, vUv.y);
  float crownFade = 1.0 - smoothstep(0.58, 0.98, vUv.y);

  // Erode vapor wisps as wave expands outward so it breaks apart airily instead of vanishing uniformly
  float vaporMask = smoothstep(vProg * 0.58, vProg * 0.58 + 0.34, streak + fresnel * 0.42);
  float shell = (fresnel * 0.82 * crownFade + razorRim * 1.15 * crownFade + lipWave * 0.48 * streak) * vaporMask * arcMask;

  float atten = exp(-vDist * uFogD * 0.45);
  float val = shell * vGain * atten;
  if (val <= 0.003) discard;

  vec3 col = mix(vColB * 0.95, vColA * 1.65, clamp(razorRim * 1.2 + streak * 0.45, 0.0, 1.0));
  gl_FragColor = vec4(col * val, clamp(val, 0.0, 1.0));
}`;

// ============================================================================
// 2. Sculpted 3D Eroded Energy Crown & Tilted Shear Ribbon Geometry & Shader
//    Directly inspired by createSlashRibbonGeometry + slashFragmentShader from
//    her Unreal VFX Showcase ref: 3D flared conical wave crown with undulating
//    crest peaks, dark shadow wake pass (NormalBlending), and HDR scrolling
//    FBM-eroded energy crest pass (AdditiveBlending).
// ============================================================================
function buildEnergyCrownGeometry(segU = 44, segV = 7) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= segV; j++) {
    const v = j / segV; // 0 = trailing inner wake -> 1 = sharp leading outer crest!
    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const a = u * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      // Asymmetric 3D flame/wave peaks around the crown so from EVERY angle it is dynamic 3D sculpture!
      const crest = 0.62 + 0.24 * Math.sin(a * 5.0 + 0.7) + 0.14 * Math.cos(a * 8.0 - 1.3);
      const r = mix(0.56, 1.0 + 0.06 * Math.sin(a * 5.0), Math.pow(Math.max(1e-4, v), 0.78));
      // Curves dynamically UPWARD and OUTWARD along v, lifted off the ground even at v=0
      const y = 0.08 + Math.pow(Math.max(1e-4, v), 1.35) * crest + Math.sin(v * Math.PI) * 0.14;
      pos.push(ca * r, y, sa * r);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = j * (segU + 1) + i;
      const b = a + 1;
      const c = a + segU + 1;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const CROWN_VS = /* glsl */`
attribute vec4 iTrs;         // xyz: world pos, w: outer radius
attribute vec4 iShape;       // x: crest height, y: progress 0..1, z: gain, w: yaw
attribute vec4 iTilt;        // xy: pitchX, rollZ, z: sectorArc (1 = full crown, <1 = crescent arc), w: seed
attribute vec3 iCore;
attribute vec3 iMid;
attribute vec3 iEdge;
varying vec2 vUv;
varying vec3 vCore, vMid, vEdge;
varying float vProg, vGain, vSector, vSeed, vDist;

mat3 rotYPR(float yaw, float pitch, float roll) {
  float cy = cos(yaw), sy = sin(yaw);
  float cp = cos(pitch), sp = sin(pitch);
  float cr = cos(roll), sr = sin(roll);
  return mat3(
    cy * cr + sy * sp * sr, cp * sr, -sy * cr + cy * sp * sr,
    -cy * sr + sy * sp * cr, cp * cr, sy * sr + cy * sp * cr,
    sy * cp, -sp, cy * cp
  );
}

void main() {
  if (iShape.z <= 0.003 || iTrs.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  mat3 R = rotYPR(iShape.w, iTilt.x, iTilt.y);
  // Thin the radial trail width dynamically as the wave expands (Niagara wave-thinning curve)
  float thin = mix(1.0, 0.42, iShape.y);
  float baseR = length(position.xz);
  float dirLen = max(1e-4, baseR);
  vec2 dirXZ = position.xz / dirLen;
  float remappedR = mix(1.0, baseR, thin) * iTrs.w;
  vec3 localP = vec3(dirXZ.x * remappedR, position.y * iShape.x * mix(1.05, 0.48, iShape.y), dirXZ.y * remappedR);
  vec3 wp = iTrs.xyz + R * localP;

  vUv = uv;
  vCore = iCore;
  vMid = iMid;
  vEdge = iEdge;
  vProg = iShape.y;
  vGain = iShape.z;
  vSector = iTilt.z;
  vSeed = iTilt.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const CROWN_FS = /* glsl */`
${NOISE}
uniform float uT, uDarkPass, uFogD;
uniform vec3 uAbyss;
varying vec2 vUv;
varying vec3 vCore, vMid, vEdge;
varying float vProg, vGain, vSector, vSeed, vDist;
void main() {
  // Sector taper (sin(u * PI)-style smooth horn taper when vSector < 1, seamless 360 wrap when vSector >= 0.99)
  float angDist = abs(vUv.x - 0.5) * 2.0;
  float taper = vSector >= 0.99
    ? 1.0
    : pow(max(0.0, 1.0 - clamp(angDist / max(0.05, vSector), 0.0, 1.0)), 0.65);
  if (taper <= 0.004) discard;

  // Seamless periodic U noise coordinates so 360-degree crowns have ZERO UV seam!
  float ang = vUv.x * 6.2831853 + vSeed * 6.0;
  vec2 ringP = vec2(cos(ang) * 3.4 + sin(ang * 2.0) * 1.1, sin(ang) * 3.4 - cos(ang * 2.0) * 1.1);
  float n1 = noise2(ringP + vec2(uT * 5.2, -vUv.y * 5.5 + uT * 7.8));
  float n2 = noise2(ringP * 2.3 - vec2(uT * 8.4, vUv.y * 9.2 - uT * 10.5));
  float fbm = n1 * 0.62 + n2 * 0.38;

  // Sharp leading outer crest (vUv.y -> 1) + tattered scrolling FBM-eroded inner wake (vUv.y -> 0)
  float outerLip = 1.0 - smoothstep(0.86, 1.0, vUv.y);
  float innerWake = smoothstep(0.02, 0.62, vUv.y + (fbm - 0.45) * 0.58);
  float shape = outerLip * innerWake * taper;

  // Progressive FBM erosion as the blast wave expands & dissipates
  float erode = mix(0.08, 0.92, pow(max(1e-4, vProg), 0.88));
  float field = shape * (0.48 + 0.68 * fbm);

  if (uDarkPass > 0.5) {
    float a = smoothstep(erode, erode + 0.14, field);
    if (a <= 0.01) discard;
    float rim = a * (1.0 - smoothstep(erode + 0.06, erode + 0.24, field));
    vec3 col = uAbyss + vEdge * (rim * 1.25 * vGain);
    gl_FragColor = vec4(col, clamp(a * 0.78 * min(1.0, vGain), 0.0, 0.82));
    return;
  }

  float hotCrest = exp(-pow(max(1e-4, abs(vUv.y - 0.80) / 0.14), 2.0)) * taper;
  float cut = smoothstep(erode, erode + 0.16, field + hotCrest * 0.32);
  if (cut <= 0.005) discard;

  vec3 col = mix(vEdge, vMid * 1.38, smoothstep(0.32, 0.78, vUv.y + fbm * 0.24));
  col = mix(col, vCore * 2.15, clamp(hotCrest * (0.65 + 0.45 * fbm), 0.0, 1.0));
  float atten = exp(-vDist * uFogD * 0.45);
  gl_FragColor = vec4(col * cut * vGain * atten, clamp(cut * vGain, 0.0, 1.0));
}`;

// ============================================================================
// 3. Rolling Toroidal Vortex Smoke Wave Shader (Natural non-lumpy cloud banks)
// ============================================================================
const SMOKE_WAVE_VS = /* glsl */`
attribute vec4 iPos;         // xyz: world pos, w: size (m)
attribute vec4 iState;       // x: lifeU 0..1, y: coreHeat, z: spin rad, w: alpha
attribute vec4 iShape;       // x: tile 0..3, y: stretch, z: viewTilt, w: mistMix
attribute vec3 iFireA;       // inner core scatter color
attribute vec3 iFireB;       // outer scatter color
attribute vec3 iSmokeCol;    // smoke/mist body tint
varying vec2 vUv, vLocal, vSpinCS;
varying vec3 vW, vFireA, vFireB, vSmokeCol;
varying vec4 vSt, vSh;
varying float vDist;
void main() {
  vSt = iState; vSh = iShape;
  vFireA = iFireA; vFireB = iFireB; vSmokeCol = iSmokeCol;
  if (iState.w <= 0.003 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec4 vc = viewMatrix * vec4(iPos.xyz, 1.0);
  vDist = length(vc.xyz);
  float ma = iShape.z, cm = cos(ma), sm = sin(ma);
  vec2 st = vec2(position.x * iShape.y, position.y);
  vec2 off = vec2(st.x * cm - st.y * sm, st.x * sm + st.y * cm) * iPos.w;
  vc.xy += off;

  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vW = iPos.xyz + camRight * off.x + camUp * off.y;

  float sp = iState.z, cs = cos(sp), ss = sin(sp);
  vSpinCS = vec2(cs, ss);
  vec2 rUv = vec2(position.x * cs - position.y * ss, position.x * ss + position.y * cs) * 1.32;
  vLocal = position.xy * 2.0;
  float k = iShape.x;
  vec2 tileUv = clamp(rUv + 0.5, 0.025, 0.975);
  vUv = tileUv * 0.5 + vec2(mod(k, 2.0), 1.0 - floor(k / 2.0)) * 0.5;
  gl_Position = projectionMatrix * vc;
}`;

const SMOKE_WAVE_FS = /* glsl */`
${NOISE}
uniform sampler2D uCloudMap;
uniform float uT, uFogD;
uniform vec3 uFog;
varying vec2 vUv, vLocal, vSpinCS;
varying vec3 vW, vFireA, vFireB, vSmokeCol;
varying vec4 vSt, vSh;
varying float vDist;
void main() {
  vec2 drift = vec2(
    noise2(vLocal * 1.65 + vec2(uT * 0.32, vSh.x * 3.1)) - 0.5,
    noise2(vLocal * 1.65 + vec2(-vSh.x * 2.4, uT * 0.28)) - 0.5
  ) * 0.018;
  vec4 tex = texture2D(uCloudMap, vUv + drift);

  // Soft feathery dissipation from outer tendrils inward (NEVER lumpy outlined balls!)
  float wispy = tex.a * mix(1.0, smoothstep(0.0, 0.84, tex.a), vSt.x * 0.76);
  float a = wispy * vSt.w * smoothstep(0.7, 3.2, vDist);
  if (a <= 0.003) discard;

  vec2 nTex = tex.rg * 2.0 - 1.0;
  vec2 nView = vec2(nTex.x * vSpinCS.x + nTex.y * vSpinCS.y, -nTex.x * vSpinCS.y + nTex.y * vSpinCS.x);
  float zenith = clamp((vW.y - 0.25) / 4.2, 0.0, 1.0);
  float skyLit = clamp(0.38 + 0.34 * zenith + 0.30 * nView.y + 0.10 * nView.x, 0.0, 1.0);

  vec3 darkBase = vSmokeCol * (0.42 + 0.78 * skyLit);
  vec3 airyMist = mix(vSmokeCol, vec3(0.72, 0.84, 0.80), 0.42) * (0.62 + 0.48 * skyLit);
  vec3 col = mix(darkBase, airyMist, vSh.w);

  // Continuous internal energy/fire scattering through the inner vortex belly
  float thick = tex.b;
  float scatter = vSt.y * (0.40 + 0.75 * thick) * (1.0 - 0.35 * zenith);
  vec3 fireTint = mix(vFireB, vFireA * 1.45, clamp(thick * 0.72 + 0.25, 0.0, 1.0));
  col += fireTint * scatter;

  float fogAmt = clamp(1.0 - exp(-vDist * uFogD), 0.0, 0.88);
  col = mix(col, uFog, fogAmt * (1.0 - 0.35 * min(scatter, 1.0)));
  gl_FragColor = vec4(col, clamp(a, 0.0, 0.74));
}`;

// ============================================================================
// 4. Shock-Pushed 3D Curl-Noise Fluid Splash Droplets (from Fluid Showcase ref)
//    3-stop core -> mid -> spray colour ramp + off-center droplet specular
//    highlight + velocity-stretched silhouette in 1 instanced draw call!
// ============================================================================
const SPLASH_DROP_VS = /* glsl */`
attribute vec4 iPos;         // xyz: world pos, w: radius (m)
attribute vec4 iVel;         // xyz: world vel, w: alpha
attribute vec4 iLook;        // x: density 0(spray)..1(core), y: heat/glow, z: ageNorm, w: -
attribute vec3 iColCore;
attribute vec3 iColMid;
attribute vec3 iColSpray;
varying vec2 vQ;
varying vec3 vColCore, vColMid, vColSpray;
varying float vAlpha, vDens, vGlow, vDist;
void main() {
  if (iVel.w <= 0.004 || iPos.w <= 0.003) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec4 vc = viewMatrix * vec4(iPos.xyz, 1.0);
  vDist = length(vc.xyz);
  vec3 vv = (viewMatrix * vec4(iVel.xyz, 0.0)).xyz;
  float sp = length(vv.xy);
  vec2 dir = sp > 0.04 ? vv.xy / sp : vec2(0.0, 1.0);
  vec2 perp = vec2(-dir.y, dir.x);
  float stretch = clamp(1.0 + sp * 0.11, 1.0, 3.8);
  vec2 q = position.xy * 2.0;
  vc.xy += (dir * q.y * stretch + perp * q.x) * iPos.w;

  vQ = q;
  vAlpha = iVel.w;
  vDens = iLook.x;
  vGlow = iLook.y;
  vColCore = iColCore;
  vColMid = iColMid;
  vColSpray = iColSpray;
  gl_Position = projectionMatrix * vc;
}`;

const SPLASH_DROP_FS = /* glsl */`
uniform float uFogD;
varying vec2 vQ;
varying vec3 vColCore, vColMid, vColSpray;
varying float vAlpha, vDens, vGlow, vDist;
void main() {
  float r = length(vQ);
  if (r >= 0.999) discard;
  float soft = pow(max(1e-4, 1.0 - r), 1.55);
  // Off-center wet fluid droplet specular highlight (from her 3D Fluid ref!)
  float spec = pow(max(1e-4, 1.0 - length(vQ - vec2(-0.24, 0.26))), 4.5);

  vec3 base = mix(vColSpray, vColMid, smoothstep(0.18, 0.65, vDens));
  base = mix(base, vColCore, smoothstep(0.60, 0.96, vDens));
  vec3 col = base * (0.95 + vGlow * 0.85) + (vColSpray * 0.65 + vec3(0.45)) * (spec * (0.55 + 0.55 * vGlow));

  float atten = exp(-vDist * uFogD * 0.45);
  float a = clamp(soft * vAlpha * mix(0.62, 0.94, vDens), 0.0, 0.95);
  // Premultiplied output so dense droplets have rich liquid body AND hot glowing crests bloom!
  gl_FragColor = vec4(col * a * atten, a * (1.0 - 0.55 * clamp(vGlow, 0.0, 1.0)));
}`;

// ============================================================================
// Factory: createVfxWaves
// ============================================================================
export function createVfxWaves({
  heightAt = () => 0,
  fog = { colour: [0.07, 0.12, 0.11], density: 0.008 },
  seed = 20261205,
} = {}) {
  const rng = mulberry32(seed);
  const object = new THREE.Group();
  object.name = 'vfx-waves';

  const fogVec = fog.colour
    ? (fog.colour.isVector3 ? fog.colour.clone() : new THREE.Vector3(fog.colour[0], fog.colour[1], fog.colour[2]))
    : new THREE.Vector3(0.07, 0.12, 0.11);
  const fogD = { value: fog.density ?? 0.008 };
  const uTime = { value: 0 };

  // ---- 1. Glassy Air-Pressure Shells (max 10 concurrent shells in 1 draw call)
  const MAX_AIR = 10;
  const airBase = buildAirBellGeometry(40, 13);
  const airGeo = new THREE.InstancedBufferGeometry();
  airGeo.index = airBase.index;
  airGeo.setAttribute('position', airBase.attributes.position);
  airGeo.setAttribute('normal', airBase.attributes.normal);
  airGeo.setAttribute('uv', airBase.attributes.uv);

  const airTrsArr   = new Float32Array(MAX_AIR * 4);
  const airShapeArr = new Float32Array(MAX_AIR * 4);
  const airTiltArr  = new Float32Array(MAX_AIR * 4);
  const airColAArr  = new Float32Array(MAX_AIR * 3);
  const airColBArr  = new Float32Array(MAX_AIR * 3);
  airGeo.setAttribute('iTrs',   new THREE.InstancedBufferAttribute(airTrsArr, 4).setUsage(THREE.DynamicDrawUsage));
  airGeo.setAttribute('iShape', new THREE.InstancedBufferAttribute(airShapeArr, 4).setUsage(THREE.DynamicDrawUsage));
  airGeo.setAttribute('iTilt',  new THREE.InstancedBufferAttribute(airTiltArr, 4).setUsage(THREE.DynamicDrawUsage));
  airGeo.setAttribute('iColA',  new THREE.InstancedBufferAttribute(airColAArr, 3).setUsage(THREE.DynamicDrawUsage));
  airGeo.setAttribute('iColB',  new THREE.InstancedBufferAttribute(airColBArr, 3).setUsage(THREE.DynamicDrawUsage));
  airGeo.instanceCount = 0;

  const airMesh = new THREE.Mesh(
    airGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT: uTime, uFogD: fogD },
      vertexShader: AIR_WAVE_VS,
      fragmentShader: AIR_WAVE_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  airMesh.frustumCulled = false;
  airMesh.renderOrder = 9;
  airMesh.visible = false;
  object.add(airMesh);

  // ---- 2. Sculpted 3D Eroded Energy Crowns (dark shadow pass + HDR bright pass)
  const MAX_CROWNS = 10;
  const crownBase = buildEnergyCrownGeometry(44, 7);
  const crownGeo = new THREE.InstancedBufferGeometry();
  crownGeo.index = crownBase.index;
  crownGeo.setAttribute('position', crownBase.attributes.position);
  crownGeo.setAttribute('uv', crownBase.attributes.uv);

  const crTrsArr   = new Float32Array(MAX_CROWNS * 4);
  const crShapeArr = new Float32Array(MAX_CROWNS * 4);
  const crTiltArr  = new Float32Array(MAX_CROWNS * 4);
  const crCoreArr  = new Float32Array(MAX_CROWNS * 3);
  const crMidArr   = new Float32Array(MAX_CROWNS * 3);
  const crEdgeArr  = new Float32Array(MAX_CROWNS * 3);
  crownGeo.setAttribute('iTrs',   new THREE.InstancedBufferAttribute(crTrsArr, 4).setUsage(THREE.DynamicDrawUsage));
  crownGeo.setAttribute('iShape', new THREE.InstancedBufferAttribute(crShapeArr, 4).setUsage(THREE.DynamicDrawUsage));
  crownGeo.setAttribute('iTilt',  new THREE.InstancedBufferAttribute(crTiltArr, 4).setUsage(THREE.DynamicDrawUsage));
  crownGeo.setAttribute('iCore',  new THREE.InstancedBufferAttribute(crCoreArr, 3).setUsage(THREE.DynamicDrawUsage));
  crownGeo.setAttribute('iMid',   new THREE.InstancedBufferAttribute(crMidArr, 3).setUsage(THREE.DynamicDrawUsage));
  crownGeo.setAttribute('iEdge',  new THREE.InstancedBufferAttribute(crEdgeArr, 3).setUsage(THREE.DynamicDrawUsage));
  crownGeo.instanceCount = 0;

  const crownAbyss = new THREE.Vector3(0.025, 0.055, 0.045);
  const crownDarkMesh = new THREE.Mesh(
    crownGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT: uTime, uDarkPass: { value: 1 }, uFogD: fogD, uAbyss: { value: crownAbyss } },
      vertexShader: CROWN_VS,
      fragmentShader: CROWN_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
    }),
  );
  crownDarkMesh.frustumCulled = false;
  crownDarkMesh.renderOrder = 6;
  crownDarkMesh.visible = false;

  const crownBrightMesh = new THREE.Mesh(
    crownGeo,
    new THREE.ShaderMaterial({
      uniforms: { uT: uTime, uDarkPass: { value: 0 }, uFogD: fogD, uAbyss: { value: crownAbyss } },
      vertexShader: CROWN_VS,
      fragmentShader: CROWN_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  crownBrightMesh.frustumCulled = false;
  crownBrightMesh.renderOrder = 7;
  crownBrightMesh.visible = false;
  object.add(crownDarkMesh, crownBrightMesh);

  // ---- 3. Rolling Toroidal Smoke & Vapor Wave Banks (depth-sorted)
  const MAX_SMOKE = 72;
  const cloudTex = getWaveCloudSheet();
  const smQuad = new THREE.PlaneGeometry(1, 1);
  const smGeo = new THREE.InstancedBufferGeometry();
  smGeo.index = smQuad.index;
  smGeo.setAttribute('position', smQuad.attributes.position);

  const smPosArr   = new Float32Array(MAX_SMOKE * 4);
  const smStArr    = new Float32Array(MAX_SMOKE * 4);
  const smShArr    = new Float32Array(MAX_SMOKE * 4);
  const smFireAArr = new Float32Array(MAX_SMOKE * 3);
  const smFireBArr = new Float32Array(MAX_SMOKE * 3);
  const smColArr   = new Float32Array(MAX_SMOKE * 3);
  smGeo.setAttribute('iPos',      new THREE.InstancedBufferAttribute(smPosArr, 4).setUsage(THREE.DynamicDrawUsage));
  smGeo.setAttribute('iState',    new THREE.InstancedBufferAttribute(smStArr, 4).setUsage(THREE.DynamicDrawUsage));
  smGeo.setAttribute('iShape',    new THREE.InstancedBufferAttribute(smShArr, 4).setUsage(THREE.DynamicDrawUsage));
  smGeo.setAttribute('iFireA',    new THREE.InstancedBufferAttribute(smFireAArr, 3).setUsage(THREE.DynamicDrawUsage));
  smGeo.setAttribute('iFireB',    new THREE.InstancedBufferAttribute(smFireBArr, 3).setUsage(THREE.DynamicDrawUsage));
  smGeo.setAttribute('iSmokeCol', new THREE.InstancedBufferAttribute(smColArr, 3).setUsage(THREE.DynamicDrawUsage));
  smGeo.instanceCount = 0;

  const smokeMesh = new THREE.Mesh(
    smGeo,
    new THREE.ShaderMaterial({
      uniforms: { uCloudMap: { value: cloudTex }, uT: uTime, uFog: { value: fogVec }, uFogD: fogD },
      vertexShader: SMOKE_WAVE_VS,
      fragmentShader: SMOKE_WAVE_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    }),
  );
  smokeMesh.frustumCulled = false;
  smokeMesh.renderOrder = 5;
  smokeMesh.visible = false;
  object.add(smokeMesh);

  // ---- 4. Shock-Pushed 3D Curl-Noise Fluid Splash Droplets (premultiplied hybrid blend)
  const MAX_DROPS = 300;
  const drQuad = new THREE.PlaneGeometry(1, 1);
  const drGeo = new THREE.InstancedBufferGeometry();
  drGeo.index = drQuad.index;
  drGeo.setAttribute('position', drQuad.attributes.position);

  const drPosArr   = new Float32Array(MAX_DROPS * 4);
  const drVelArr   = new Float32Array(MAX_DROPS * 4);
  const drLookArr  = new Float32Array(MAX_DROPS * 4);
  const drCoreArr  = new Float32Array(MAX_DROPS * 3);
  const drMidArr   = new Float32Array(MAX_DROPS * 3);
  const drSprayArr = new Float32Array(MAX_DROPS * 3);
  drGeo.setAttribute('iPos',      new THREE.InstancedBufferAttribute(drPosArr, 4).setUsage(THREE.DynamicDrawUsage));
  drGeo.setAttribute('iVel',      new THREE.InstancedBufferAttribute(drVelArr, 4).setUsage(THREE.DynamicDrawUsage));
  drGeo.setAttribute('iLook',     new THREE.InstancedBufferAttribute(drLookArr, 4).setUsage(THREE.DynamicDrawUsage));
  drGeo.setAttribute('iColCore',  new THREE.InstancedBufferAttribute(drCoreArr, 3).setUsage(THREE.DynamicDrawUsage));
  drGeo.setAttribute('iColMid',   new THREE.InstancedBufferAttribute(drMidArr, 3).setUsage(THREE.DynamicDrawUsage));
  drGeo.setAttribute('iColSpray', new THREE.InstancedBufferAttribute(drSprayArr, 3).setUsage(THREE.DynamicDrawUsage));
  drGeo.instanceCount = 0;

  const splashMesh = new THREE.Mesh(
    drGeo,
    new THREE.ShaderMaterial({
      uniforms: { uFogD: fogD },
      vertexShader: SPLASH_DROP_VS,
      fragmentShader: SPLASH_DROP_FS,
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  splashMesh.frustumCulled = false;
  splashMesh.renderOrder = 8;
  splashMesh.visible = false;
  object.add(splashMesh);

  // ---- Active Simulation Pools
  const airWaves = [];
  const crowns = [];
  const smokeBanks = [];
  const drops = [];
  const screen = { center: new THREE.Vector3(0, 2, 0), refractR: 0, refractW: 0.09, refractAmp: 0 };
  const curlTmp = [0, 0, 0];

  function extractOrigin(origin) {
    if (!origin) return [0, 0, 0];
    if (Array.isArray(origin)) return [origin[0], origin[1], origin[2]];
    return [origin.x || 0, origin.y || 0, origin.z || 0];
  }

  // 1) Trigger Glassy 3D Air-Pressure Wave (+ automatic trailing inner echo wave!)
  function air(origin, opts = {}) {
    const [ox, oy, oz] = extractOrigin(origin);
    const radius = opts.radius ?? 11.5;
    const height = opts.height ?? radius * 0.56;
    const life = opts.life ?? 0.72;
    const colA = toRgb3(opts.core ?? '#eafff5');
    const colB = toRgb3(opts.edge ?? '#4af2a8');
    const yaw = opts.yaw ?? 0;
    const pitch = opts.pitch ?? 0;
    const roll = opts.roll ?? 0;
    const sector = opts.sector ?? 1.0;
    const gain = opts.gain ?? 1.05;
    const refract = opts.refract ?? 0.026;

    const pushShell = (rMax, hMax, dur, delay, gScale, refAmp) => {
      if (airWaves.length >= MAX_AIR) airWaves.shift();
      airWaves.push({
        x: ox, y: Math.max(0.02, oy), z: oz,
        r0: opts.r0 ?? Math.max(0.45, rMax * 0.08),
        r1: rMax,
        h0: Math.max(0.35, hMax * 0.14),
        h1: hMax,
        life: dur,
        delay,
        t: -delay,
        yaw, pitch, roll, sector,
        gain: gScale,
        refract: refAmp,
        colA, colB,
        seed: rng(),
      });
    };

    pushShell(radius, height, life, opts.delay ?? 0, gain, refract);
    if (opts.echo !== false) {
      pushShell(radius * 0.70, height * 0.76, life * 0.86, (opts.delay ?? 0) + 0.085, gain * 0.68, refract * 0.45);
    }
  }

  // 2) Trigger Rolling Toroidal Smoke & Vapor Vortex Wave
  function smoke(origin, opts = {}) {
    const [ox, oy, oz] = extractOrigin(origin);
    const count = opts.count ?? 18;
    const radius = opts.radius ?? 10.5;
    const lifeBase = opts.life ?? 2.35;
    const fireA = toRgb3(opts.core ?? '#ffd862');
    const fireB = toRgb3(opts.edge ?? '#18d878');
    const smokeCol = toRgb3(opts.smoke ?? [0.16, 0.24, 0.21]);
    const heat = opts.heat ?? 0.95;
    const alpha = opts.alpha ?? 0.34;
    const sector = opts.sector ?? 1.0; // <1 for directional cone/corridor!
    const yaw = opts.yaw ?? 0;

    for (let i = 0; i < count; i++) {
      if (smokeBanks.length >= MAX_SMOKE) smokeBanks.shift();
      const uFrac = (i + (rng() - 0.5) * 0.55) / count;
      const a = sector >= 0.99
        ? uFrac * TAU
        : (yaw + (uFrac - 0.5) * TAU * sector);
      const ca = Math.cos(a), sa = Math.sin(a);
      const layer = i % 3; // multi-scale overlapping cloud banks so NEVER uniform balls!
      const startR = (opts.r0 ?? 0.85) + rng() * 0.85;
      const targetR = radius * (0.72 + 0.36 * rng()) * (layer === 0 ? 1.05 : layer === 1 ? 0.88 : 0.72);
      smokeBanks.push({
        ox, oy: Math.max(0.28, oy), oz,
        ca, sa,
        r0: startR,
        r1: targetR,
        x: ox + ca * startR,
        y: Math.max(0.35, oy + 0.25 + layer * 0.28),
        z: oz + sa * startR,
        size0: (opts.size ?? 3.4) * (0.82 + 0.42 * rng()),
        size1: (opts.size ?? 3.4) * (1.95 + 0.75 * rng()),
        life: lifeBase * (0.82 + 0.36 * rng()),
        t: 0,
        heat: heat * (layer === 2 ? 1.15 : 0.85),
        alpha: alpha * (0.85 + 0.3 * rng()),
        rollSpeed: (opts.roll ?? 2.6) * (0.8 + 0.45 * rng()),
        spin: rng() * TAU,
        tile: Math.floor(rng() * 4),
        stretch: 1.42 + rng() * 0.38,
        mist: opts.mist ?? (layer === 0 ? 0.38 : 0.14),
        seed: rng() * 10,
        fireA, fireB, smokeCol,
        d2: 0,
      });
    }
  }

  // 3) Trigger Sculpted 3D Eroded Energy Crown + Shock-Pushed Curl-Fluid Splash Wave
  function energy(origin, opts = {}) {
    const [ox, oy, oz] = extractOrigin(origin);
    const radius = opts.radius ?? 10.5;
    const height = opts.height ?? 2.35;
    const life = opts.life ?? 0.78;
    const colCore = toRgb3(opts.core ?? '#fffef2');
    const colMid  = toRgb3(opts.mid  ?? '#ffd24a');
    const colEdge = toRgb3(opts.edge ?? '#18d878');
    const colSpray = toRgb3(opts.spray ?? opts.mid ?? '#7ff7be');
    const yaw = opts.yaw ?? 0;
    const sector = opts.sector ?? 1.0;
    const gain = opts.gain ?? 1.35;

    const addCrown = (rMax, hMax, dur, delay, g, pitch, roll, yawOff) => {
      if (crowns.length >= MAX_CROWNS) crowns.shift();
      crowns.push({
        x: ox, y: Math.max(0.04, oy), z: oz,
        r0: opts.r0 ?? Math.max(0.55, rMax * 0.10),
        r1: rMax,
        h: hMax,
        life: dur,
        t: -delay,
        gain: g,
        yaw: yaw + yawOff,
        pitch,
        roll,
        sector,
        core: colCore, mid: colMid, edge: colEdge,
        seed: rng(),
      });
    };

    // Primary ground-skimming flared wave crown
    addCrown(radius, height, life, opts.delay ?? 0, gain, opts.pitch ?? 0, opts.roll ?? 0, 0);

    // Optional tilted 3D aerial cross-wave echo (like Unreal's angled energy rings!)
    const layers = opts.layers ?? 2;
    if (layers >= 2) {
      addCrown(
        radius * 0.74, height * 0.82, life * 0.88, (opts.delay ?? 0) + 0.065,
        gain * 0.82, (opts.pitch ?? 0) + 0.16, (opts.roll ?? 0) - 0.14, 0.55,
      );
    }
    if (layers >= 3) {
      addCrown(
        radius * 0.56, height * 1.10, life * 0.78, (opts.delay ?? 0) + 0.11,
        gain * 0.68, (opts.pitch ?? 0) - 0.22, (opts.roll ?? 0) + 0.18, -0.75,
      );
    }

    // Shock-pushed 3D curl-noise fluid splash droplets!
    const splashCount = opts.splash ?? 68;
    const baseSpeed = opts.splashSpeed ?? (radius * 1.55);
    for (let i = 0; i < splashCount; i++) {
      if (drops.length >= MAX_DROPS) drops.shift();
      const a = sector >= 0.99
        ? rng() * TAU
        : (yaw + (rng() - 0.5) * TAU * sector);
      const isCore = rng() < 0.42;
      const sp = baseSpeed * (0.48 + 0.82 * rng()) * (isCore ? 0.78 : 1.12);
      const up = (1.6 + rng() * 5.2) * (opts.splashUp ?? 1.0);
      const startR = 0.35 + rng() * 0.75;
      drops.push({
        x: ox + Math.cos(a) * startR,
        y: Math.max(0.12, oy + 0.2 + rng() * 0.6),
        z: oz + Math.sin(a) * startR,
        vx: Math.cos(a) * sp,
        vy: up,
        vz: Math.sin(a) * sp,
        size: (isCore ? 0.20 : 0.12) * (0.75 + 0.55 * rng()) * (opts.dropScale ?? 1.0),
        dens: isCore ? (0.68 + rng() * 0.32) : (0.12 + rng() * 0.42),
        glow: (opts.splashGlow ?? 0.95) * (isCore ? 1.15 : 0.75),
        life: (0.75 + rng() * 0.85) * (opts.splashLife ?? 1.0),
        t: 0,
        curlAmt: 3.4 + rng() * 2.6,
        core: colCore, mid: colMid, spray: colSpray,
      });
    }
  }

  function update(dt, camera) {
    uTime.value += dt;
    screen.refractAmp = 0;

    // 1. Update Glassy Air-Pressure Shells
    let ac = 0;
    let bestRefract = 0;
    for (let i = airWaves.length - 1; i >= 0; i--) {
      const w = airWaves[i];
      w.t += dt;
      if (w.t >= w.life) { airWaves.splice(i, 1); continue; }
      if (w.t < 0) continue;
      const u = clamp(w.t / w.life, 0, 1);
      // Fast explosive Unreal expansion curve: pow(u, 0.50)
      const expand = Math.pow(Math.max(1e-4, u), 0.50);
      const curR = mix(w.r0, w.r1, expand);
      const curH = mix(w.h0, w.h1, Math.pow(Math.max(1e-4, u), 0.56));
      const gain = w.gain * smooth(0, 0.06, u) * Math.pow(Math.max(0, 1 - u), 1.35);

      const o4 = ac * 4, o3 = ac * 3;
      airTrsArr[o4]     = w.x; airTrsArr[o4 + 1] = w.y; airTrsArr[o4 + 2] = w.z; airTrsArr[o4 + 3] = curR;
      airShapeArr[o4]   = curH; airShapeArr[o4 + 1] = u; airShapeArr[o4 + 2] = gain; airShapeArr[o4 + 3] = w.yaw;
      airTiltArr[o4]    = w.pitch; airTiltArr[o4 + 1] = w.roll; airTiltArr[o4 + 2] = w.sector; airTiltArr[o4 + 3] = w.seed;
      airColAArr[o3]    = w.colA[0]; airColAArr[o3 + 1] = w.colA[1]; airColAArr[o3 + 2] = w.colA[2];
      airColBArr[o3]    = w.colB[0]; airColBArr[o3 + 1] = w.colB[1]; airColBArr[o3 + 2] = w.colB[2];
      ac++;

      const ref = w.refract * (1 - u);
      if (Math.abs(ref) > Math.abs(bestRefract)) {
        bestRefract = ref;
        screen.center.set(w.x, w.y + curH * 0.32, w.z);
        screen.refractR = clamp(0.05 + 0.68 * expand * (w.r1 / 12.5), 0.04, 0.88);
        screen.refractW = 0.088;
        screen.refractAmp = ref;
      }
    }
    airGeo.instanceCount = ac;
    airMesh.visible = ac > 0;
    if (ac > 0) {
      airGeo.attributes.iTrs.needsUpdate = true;
      airGeo.attributes.iShape.needsUpdate = true;
      airGeo.attributes.iTilt.needsUpdate = true;
      airGeo.attributes.iColA.needsUpdate = true;
      airGeo.attributes.iColB.needsUpdate = true;
    }

    // 2. Update Sculpted 3D Eroded Energy Crowns
    let cc = 0;
    for (let i = crowns.length - 1; i >= 0; i--) {
      const c = crowns[i];
      c.t += dt;
      if (c.t >= c.life) { crowns.splice(i, 1); continue; }
      if (c.t < 0) continue;
      const u = clamp(c.t / c.life, 0, 1);
      const expand = Math.pow(Math.max(1e-4, u), 0.54);
      const curR = mix(c.r0, c.r1, expand);
      const gain = c.gain * smooth(0, 0.05, u) * (1 - smooth(0.68, 1.0, u));

      const o4 = cc * 4, o3 = cc * 3;
      crTrsArr[o4]     = c.x; crTrsArr[o4 + 1] = c.y; crTrsArr[o4 + 2] = c.z; crTrsArr[o4 + 3] = curR;
      crShapeArr[o4]   = c.h; crShapeArr[o4 + 1] = u; crShapeArr[o4 + 2] = gain; crShapeArr[o4 + 3] = c.yaw + u * 0.32;
      crTiltArr[o4]    = c.pitch; crTiltArr[o4 + 1] = c.roll; crTiltArr[o4 + 2] = c.sector; crTiltArr[o4 + 3] = c.seed;
      crCoreArr[o3]    = c.core[0]; crCoreArr[o3 + 1] = c.core[1]; crCoreArr[o3 + 2] = c.core[2];
      crMidArr[o3]     = c.mid[0];  crMidArr[o3 + 1]  = c.mid[1];  crMidArr[o3 + 2]  = c.mid[2];
      crEdgeArr[o3]    = c.edge[0]; crEdgeArr[o3 + 1] = c.edge[1]; crEdgeArr[o3 + 2] = c.edge[2];
      cc++;
    }
    crownGeo.instanceCount = cc;
    crownDarkMesh.visible = cc > 0;
    crownBrightMesh.visible = cc > 0;
    if (cc > 0) {
      crownGeo.attributes.iTrs.needsUpdate = true;
      crownGeo.attributes.iShape.needsUpdate = true;
      crownGeo.attributes.iTilt.needsUpdate = true;
      crownGeo.attributes.iCore.needsUpdate = true;
      crownGeo.attributes.iMid.needsUpdate = true;
      crownGeo.attributes.iEdge.needsUpdate = true;
    }

    // 3. Update Rolling Toroidal Vortex Smoke Wave (depth-sorted!)
    const cx = camera ? camera.position.x : 0;
    const cy = camera ? camera.position.y : 7;
    const cz = camera ? camera.position.z : 22;
    const vm = camera ? camera.matrixWorldInverse.elements : null;

    for (let i = smokeBanks.length - 1; i >= 0; i--) {
      const s = smokeBanks[i];
      s.t += dt;
      if (s.t >= s.life) { smokeBanks.splice(i, 1); continue; }
      const u = s.t / s.life;
      // Radial wave-front expansion + toroidal vortex roll (rises on inside, curls over & outward!)
      const radEase = 1 - Math.pow(1 - u, 2.25);
      const curR = mix(s.r0, s.r1, radEase);
      const vortexPhase = u * 3.6 + s.seed * 0.4;
      const rollR = 0.35 + 0.55 * u;
      const curlSwirl = Math.sin(uTime.value * 1.2 + s.seed) * 0.45 * u;
      const rx = s.ca * (curR + Math.cos(vortexPhase) * rollR * 0.45) - s.sa * curlSwirl;
      const rz = s.sa * (curR + Math.cos(vortexPhase) * rollR * 0.45) + s.ca * curlSwirl;
      const gy = heightAt(s.ox + rx, s.oz + rz);
      s.x = s.ox + rx;
      s.z = s.oz + rz;
      s.y = Math.max(gy + 0.36, s.oy + 0.45 + Math.max(0, Math.sin(vortexPhase)) * rollR + u * 1.15);
      s.spin += s.rollSpeed * (1 - 0.55 * u) * dt;
      s.d2 = (s.x - cx) ** 2 + (s.y - cy) ** 2 + (s.z - cz) ** 2;
    }
    if (smokeBanks.length > 1) smokeBanks.sort((a, b) => b.d2 - a.d2);

    for (let i = 0; i < smokeBanks.length; i++) {
      const s = smokeBanks[i];
      const u = s.t / s.life;
      const sz = mix(s.size0, s.size1, 1 - Math.pow(1 - u, 1.8));
      const a = s.alpha * smooth(0, 0.08, u) * Math.pow(Math.max(0, 1 - smooth(0.38, 1.0, u)), 1.15);
      const heat = s.heat * Math.pow(Math.max(0, 1 - u * 1.25), 1.45);

      let tilt = 0;
      if (vm) {
        const vxV = vm[0] * s.ca + vm[8] * s.sa;
        const vyV = vm[1] * s.ca + vm[9] * s.sa;
        if (vxV * vxV + vyV * vyV > 0.02) tilt = Math.atan2(vyV, vxV) * 0.35;
      }

      const o4 = i * 4, o3 = i * 3;
      smPosArr[o4]   = s.x; smPosArr[o4 + 1] = s.y; smPosArr[o4 + 2] = s.z; smPosArr[o4 + 3] = sz;
      smStArr[o4]    = u; smStArr[o4 + 1] = heat; smStArr[o4 + 2] = s.spin; smStArr[o4 + 3] = a;
      smShArr[o4]    = s.tile; smShArr[o4 + 1] = s.stretch; smShArr[o4 + 2] = tilt; smShArr[o4 + 3] = s.mist;
      smFireAArr[o3] = s.fireA[0]; smFireAArr[o3 + 1] = s.fireA[1]; smFireAArr[o3 + 2] = s.fireA[2];
      smFireBArr[o3] = s.fireB[0]; smFireBArr[o3 + 1] = s.fireB[1]; smFireBArr[o3 + 2] = s.fireB[2];
      smColArr[o3]   = s.smokeCol[0]; smColArr[o3 + 1] = s.smokeCol[1]; smColArr[o3 + 2] = s.smokeCol[2];
    }
    smGeo.instanceCount = smokeBanks.length;
    smokeMesh.visible = smokeBanks.length > 0;
    if (smokeBanks.length > 0) {
      smGeo.attributes.iPos.needsUpdate = true;
      smGeo.attributes.iState.needsUpdate = true;
      smGeo.attributes.iShape.needsUpdate = true;
      smGeo.attributes.iFireA.needsUpdate = true;
      smGeo.attributes.iFireB.needsUpdate = true;
      smGeo.attributes.iSmokeCol.needsUpdate = true;
    }

    // 4. Update Shock-Pushed 3D Curl-Noise Fluid Splash Droplets
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.t += dt;
      if (d.t >= d.life) { drops.splice(i, 1); continue; }
      const u = d.t / d.life;
      sampleCurl3(d.x, d.y, d.z, uTime.value, curlTmp);
      const drag = Math.exp(-2.15 * dt);
      d.vx = d.vx * drag + curlTmp[0] * d.curlAmt * dt;
      d.vy = d.vy * drag + curlTmp[1] * (d.curlAmt * 0.55) * dt - 11.5 * dt;
      d.vz = d.vz * drag + curlTmp[2] * d.curlAmt * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      const gy = heightAt(d.x, d.z) + 0.06;
      if (d.y < gy) {
        d.y = gy;
        d.vy = Math.abs(d.vy) * 0.28;
        d.vx *= 0.82;
        d.vz *= 0.82;
      }

      const grow = smooth(0, 0.08, u);
      const shrink = mix(1.0, 0.32, Math.pow(Math.max(1e-4, u), 0.85));
      const alpha = smooth(0, 0.06, u) * (1 - smooth(0.62, 1.0, u));
      const o4 = i * 4, o3 = i * 3;
      drPosArr[o4]   = d.x; drPosArr[o4 + 1] = d.y; drPosArr[o4 + 2] = d.z; drPosArr[o4 + 3] = d.size * grow * shrink;
      drVelArr[o4]   = d.vx; drVelArr[o4 + 1] = d.vy; drVelArr[o4 + 2] = d.vz; drVelArr[o4 + 3] = alpha;
      drLookArr[o4]  = d.dens; drLookArr[o4 + 1] = d.glow * (1 - u * 0.55); drLookArr[o4 + 2] = u; drLookArr[o4 + 3] = 0;
      drCoreArr[o3]  = d.core[0];  drCoreArr[o3 + 1]  = d.core[1];  drCoreArr[o3 + 2]  = d.core[2];
      drMidArr[o3]   = d.mid[0];   drMidArr[o3 + 1]   = d.mid[1];   drMidArr[o3 + 2]   = d.mid[2];
      drSprayArr[o3] = d.spray[0]; drSprayArr[o3 + 1] = d.spray[1]; drSprayArr[o3 + 2] = d.spray[2];
    }
    drGeo.instanceCount = drops.length;
    splashMesh.visible = drops.length > 0;
    if (drops.length > 0) {
      drGeo.attributes.iPos.needsUpdate = true;
      drGeo.attributes.iVel.needsUpdate = true;
      drGeo.attributes.iLook.needsUpdate = true;
      drGeo.attributes.iColCore.needsUpdate = true;
      drGeo.attributes.iColMid.needsUpdate = true;
      drGeo.attributes.iColSpray.needsUpdate = true;
    }
  }

  function clear() {
    airWaves.length = 0;
    crowns.length = 0;
    smokeBanks.length = 0;
    drops.length = 0;
    airGeo.instanceCount = 0;
    crownGeo.instanceCount = 0;
    smGeo.instanceCount = 0;
    drGeo.instanceCount = 0;
    airMesh.visible = false;
    crownDarkMesh.visible = false;
    crownBrightMesh.visible = false;
    smokeMesh.visible = false;
    splashMesh.visible = false;
    screen.refractAmp = 0;
  }

  function setFog({ colour, density } = {}) {
    if (colour) {
      if (colour.isVector3) fogVec.copy(colour);
      else fogVec.set(colour[0], colour[1], colour[2]);
    }
    if (density !== undefined) fogD.value = density;
  }

  function warm(renderer) {
    if (!renderer) return;
    renderer.initTexture(cloudTex);
    const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 300);
    cam.position.set(0, 6, 20);
    cam.lookAt(0, 2, 0);
    const vis = [airMesh.visible, crownDarkMesh.visible, crownBrightMesh.visible, smokeMesh.visible, splashMesh.visible];
    airMesh.visible = crownDarkMesh.visible = crownBrightMesh.visible = smokeMesh.visible = splashMesh.visible = true;
    renderer.compile(object, cam);
    [airMesh.visible, crownDarkMesh.visible, crownBrightMesh.visible, smokeMesh.visible, splashMesh.visible] = vis;
  }

  function recolor(pal = {}) {
    const cCore = pal.core ? toRgb3(pal.core) : null;
    const cMid  = pal.mid  ? toRgb3(pal.mid)  : null;
    const cEdge = pal.edge ? toRgb3(pal.edge) : null;
    const cSpray = pal.spray ? toRgb3(pal.spray) : cMid;
    const cSmoke = pal.smoke ? toRgb3(pal.smoke) : null;

    for (let i = 0; i < airWaves.length; i++) {
      if (cCore) airWaves[i].colA = cCore;
      if (cEdge) airWaves[i].colB = cEdge;
    }
    for (let i = 0; i < crowns.length; i++) {
      if (cCore) crowns[i].core = cCore;
      if (cMid)  crowns[i].mid = cMid;
      if (cEdge) crowns[i].edge = cEdge;
    }
    for (let i = 0; i < smokeBanks.length; i++) {
      if (cMid)  smokeBanks[i].fireA = cMid;
      if (cEdge) smokeBanks[i].fireB = cEdge;
      if (cSmoke) smokeBanks[i].smokeCol = cSmoke;
    }
    for (let i = 0; i < drops.length; i++) {
      if (cCore) drops[i].core = cCore;
      if (cMid)  drops[i].mid = cMid;
      if (cSpray) drops[i].spray = cSpray;
    }
    update(0, null);
  }

  return {
    object,
    air,
    smoke,
    energy,
    recolor,
    update,
    clear,
    setFog,
    warm,
    screen,
    _cloudSheet: cloudTex,
  };
}
