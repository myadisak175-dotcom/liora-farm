/* ==========================================================================
   vfx-ribbon-trail.js  —  Silky Unreal Niagara-Style 3D Catmull-Rom Dual
   Ribbon Trail Kit (หางพลังงาน + หางควัน/ไอเย็น 3 มิติโค้ง Catmull-Rom
   เนียนกริบไร้ก้อนปุ่ม พร้อม World-Space Arc-Length UV + Soft Particles).

   One job: render ultra-smooth, camera-facing, cubic-spline 3D triangle-strip
   ribbons that flow seamlessly off any moving fireball, ice arrow, or blade:
     - 1 single batched draw call for up to 24 live ribbons (0 draws idle!)
     - 48-segment Catmull-Rom cubic spline resampling with analytic tangents
       -> zero polygon kinks even on curved volleys or 30fps phones!
     - World-space arc-length UV (meters) -> silk curls never stretch or jump!
     - Continuous fractional tail erosion -> zero tail-popping stutter!
     - 4 silky Niagara palettes:
         'fire'      (0): luminous molten white-gold -> amber comet core ribbon
         'ice'       (1): luminous diamond-white -> electric cyan comet core ribbon
         'fireSmoke' (2): widening dark volcanic charcoal-black silk smoke veil
         'iceMist'   (3): widening sheer glacial frost-vapor silk veil
       rendered with back-to-front ordering (veil first, luminous core on top!)
       and Unreal Soft Particles (DepthFade).

   Usage:
     const ribbons = createVfxRibbonTrail({ fog });
     scene.add(ribbons.object);
     const id = ribbons.begin({ palette: 'fire'|'ice'|'fireSmoke'|'iceMist', width, life });
     ribbons.push(id, [x, y, z]);
     ribbons.end(id);
     ribbons.update(dt);
   ========================================================================== */
import * as THREE from 'three';
import { VFX_NOISE_GLSL, VFX_DISSOLVE_GLSL } from './vfx-shader-chunks.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function catmullPos(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}
function catmullTan(p0, p1, p2, p3, t) {
  const t2 = t * t;
  return 0.5 * (
    (-p0 + p2) +
    2 * (2 * p0 - 5 * p1 + 4 * p2 - p3) * t +
    3 * (-p0 + 3 * p1 - 3 * p2 + p3) * t2
  );
}

// 0..5: legacy gym palettes (100% pixel-identical); 6..11: Anime Cel-Cut Directional Erosion + Dual-UV palettes!
const PAL_ID = {
  fire: 0.0, ice: 1.0, fireSmoke: 2.0, iceMist: 3.0, water: 4.0, waterMist: 5.0,
  solar: 6.0, frost: 7.0, waterAnime: 8.0, arcane: 9.0, wind: 10.0, parry: 11.0,
  frostSmoke: 12.0, waterCrack: 13.0,
};
const ANIME_PAL_MAP = {
  fire: 6.0, solar: 6.0,
  ice: 7.0, frost: 7.0,
  water: 8.0, waterAnime: 8.0,
  arcane: 9.0, wind: 10.0, parry: 11.0,
  frostSmoke: 12.0, waterCrack: 13.0,
};

const RIBBON_VS = /* glsl */`
attribute vec3 aTang;  // analytic unit tangent along cubic Catmull-Rom spline
attribute vec4 aMeta;  // x: u (0 head .. 1 tail), y: side (-1 or +1), z: halfWidth, w: alpha
attribute vec3 aStyle; // x: palette (0..13), y: seed, z: world arcLen (meters)

varying vec2 vUv;
varying float vAlpha, vPal, vSeed, vArc, vDist, vViewZ;

void main() {
  vec3 tang = aTang;
  float tl = length(tang);
  tang = tl > 1e-4 ? tang / tl : vec3(0.0, 0.0, 1.0);

  vec3 toCam = normalize(cameraPosition - position);
  vec3 sideDir = cross(toCam, tang);
  float sl = length(sideDir);
  sideDir = sl > 1e-4 ? sideDir / sl : vec3(1.0, 0.0, 0.0);

  vec3 wp = position + sideDir * (aMeta.y * aMeta.z);
  vec4 mv = viewMatrix * vec4(wp, 1.0);

  vUv = vec2(aMeta.x, aMeta.y * 0.5 + 0.5);
  vAlpha = aMeta.w;
  vPal = aStyle.x;
  vSeed = aStyle.y;
  vArc = aStyle.z;
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const RIBBON_FS = /* glsl */`
uniform sampler2D uDepthTex;
uniform float uHasDepth, uCamNear, uCamFar;
uniform vec2 uRes;
uniform vec3 uFog;
uniform float uT, uFogD;

varying vec2 vUv;
varying float vAlpha, vPal, vSeed, vArc, vDist, vViewZ;
${VFX_NOISE_GLSL}
${VFX_DISSOLVE_GLSL}

float h21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
    mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm3(vec2 p) {
  return n2(p) * 0.56 + n2(p * 2.05 + vec2(3.7, -2.1)) * 0.29 + n2(p * 4.15 - vec2(1.5, 4.2)) * 0.15;
}
float linearizeDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uCamNear * uCamFar) / max(1e-4, uCamFar + uCamNear - z * (uCamFar - uCamNear));
}

void animeRibbonPal(float id, out vec3 cCore, out vec3 cPri, out vec3 cSec, out vec3 cDeep) {
  if (id < 6.5) {
    // 6: solar
    cCore = vec3(1.40, 1.30, 1.00); cPri = vec3(1.26, 0.58, 0.14); cSec = vec3(1.06, 0.20, 0.10); cDeep = vec3(0.24, 0.045, 0.032);
  } else if (id < 7.5) {
    // 7: frost
    cCore = vec3(1.32, 1.44, 1.54); cPri = vec3(0.28, 0.84, 1.34); cSec = vec3(0.38, 0.48, 1.24); cDeep = vec3(0.05, 0.13, 0.36);
  } else if (id < 8.5) {
    // 8: waterAnime (Emerald-Teal Unreal x Houdini Stylized Water)
    cCore = vec3(1.20, 1.38, 1.36); cPri = vec3(0.04, 0.78, 0.76); cSec = vec3(0.018, 0.42, 0.50); cDeep = vec3(0.008, 0.14, 0.20);
  } else if (id < 9.5) {
    // 9: arcane
    cCore = vec3(1.38, 1.26, 1.50); cPri = vec3(0.78, 0.34, 1.34); cSec = vec3(1.00, 0.24, 0.82); cDeep = vec3(0.17, 0.04, 0.30);
  } else if (id < 10.5) {
    // 10: wind
    cCore = vec3(1.30, 1.48, 1.36); cPri = vec3(0.22, 0.96, 0.68); cSec = vec3(0.10, 0.62, 0.54); cDeep = vec3(0.03, 0.21, 0.19);
  } else {
    // 11: parry
    cCore = vec3(1.36, 1.44, 1.52); cPri = vec3(0.34, 0.88, 1.22); cSec = vec3(0.68, 0.48, 1.26); cDeep = vec3(0.06, 0.16, 0.36);
  }
}

void main() {
  float u = vUv.x;                       // 0 = projectile head, 1 = needle/wispy tail tip
  float across = abs(vUv.y - 0.5) * 2.0; // 0 = center spine, 1 = outer feathered edge

  // Unreal Soft Particles (DepthFade)
  float soft = 1.0;
  if (uHasDepth > 0.5) {
    float rawD = texture2D(uDepthTex, gl_FragCoord.xy / max(uRes, vec2(1.0))).r;
    if (rawD < 0.9999) {
      float sceneZ = linearizeDepth(rawD);
      soft = smoothstep(0.0, 0.65, sceneZ - vViewZ);
    }
  }

  // ---- JAGGED OUTLINED EMERALD WATER-LIGHTNING RIBBON + BUBBLE RINGS (vPal == 13: crisp ink stroke + seafoam-emerald core, zero noise speckles!)
  if (vPal >= 12.5 && vPal < 13.5) {
    float headIn = smoothstep(0.0, 0.03, u);
    float tailOut = 1.0 - smoothstep(0.84, 1.0, u);
    float quadGuard = 1.0 - smoothstep(0.86, 0.96, across);

    float sArc = vArc * 1.15 + uT * 3.8 + vSeed * 23.0;
    float i0 = floor(sArc);
    float f0 = smoothstep(0.10, 0.90, fract(sArc));
    float z0 = mix(h21(vec2(i0, vSeed * 19.0)), h21(vec2(i0 + 1.0, vSeed * 19.0)), f0) - 0.5;
    float i1 = floor(sArc * 2.2 + 3.1);
    float f1 = smoothstep(0.08, 0.92, fract(sArc * 2.2 + 3.1));
    float z1 = mix(h21(vec2(i1, vSeed * 37.0 + 4.0)), h21(vec2(i1 + 1.0, vSeed * 37.0 + 4.0)), f1) - 0.5;
    float zigAmp = smoothstep(0.02, 0.14, u);
    float centerY = 0.5 + clamp((z0 * 0.40 + z1 * 0.18) * zigAmp, -0.26, 0.26);

    float pinch = 0.72 + 0.42 * sin(vArc * 2.6 + vSeed * 19.0 + uT * 4.0);
    float lifeFade = sqrt(clamp(vAlpha, 0.0, 1.0));
    float halfW = (0.145 * (1.0 - 0.42 * u) * clamp(pinch, 0.62, 1.18)) * (0.45 + 0.55 * lifeFade);
    float dLine = abs(vUv.y - centerY);
    float aa = max(fwidth(dLine) * 1.15, 0.012);
    float inkOuter = 1.0 - smoothstep(halfW - aa, halfW + aa, dLine);
    float coreW = halfW * 0.52;
    float coreIn = 1.0 - smoothstep(coreW - aa, coreW + aa, dLine);

    // Clean 1D calligraphic break along arc ONLY on decaying tail (never speckled UV noise!)
    float arcWave = n2(vec2(vArc * 0.75 - uT * 1.6, vSeed * 17.0));
    float tailCut = smoothstep(0.0, 0.18, arcWave + 0.78 - smoothstep(0.55, 0.98, u) * 0.85 - (1.0 - lifeFade) * 0.55);

    // Tiny cel-outlined hollow circular bubble rings ('o') dancing beside the jagged whip
    float bCell = floor(vArc * 1.35 + vSeed * 13.0);
    float bx = fract(vArc * 1.35 + vSeed * 13.0) - 0.5;
    float bHas = step(0.62, h21(vec2(bCell, vSeed * 41.0)));
    float bSide = h21(vec2(bCell, vSeed * 53.0)) > 0.5 ? 1.0 : -1.0;
    float bOff = 0.15 + 0.14 * h21(vec2(bCell, vSeed * 67.0));
    float bY = clamp(centerY + bSide * bOff, 0.18, 0.82);
    float bRad = 0.036 + 0.026 * h21(vec2(bCell, vSeed * 79.0));
    float bDist = length(vec2(bx * 0.68, vUv.y - bY));
    float bOuter = (1.0 - smoothstep(bRad - 0.009, bRad + 0.009, bDist)) * bHas * (1.0 - smoothstep(0.75, 0.98, u));
    float bInkRim = smoothstep(bRad * 0.62, bRad * 0.80, bDist) * bOuter;
    float bWall = smoothstep(bRad * 0.34, bRad * 0.50, bDist) * (1.0 - smoothstep(bRad * 0.62, bRad * 0.80, bDist)) * bOuter;

    float strokeShape = inkOuter * tailCut;
    float shape = max(strokeShape, bOuter * 0.85) * headIn * tailOut * quadGuard;
    float alpha = clamp(shape * lifeFade * soft * 0.97, 0.0, 0.97);
    if (alpha <= 0.014) discard;

    vec3 cInk = vec3(0.004, 0.085, 0.135);
    vec3 cPri = vec3(0.04, 0.84, 0.80);
    vec3 cCore = vec3(1.22, 1.40, 1.38);
    vec3 strokeCol = mix(cInk, mix(cPri, cCore, smoothstep(0.35, 0.88, coreIn)), smoothstep(0.22, 0.72, coreIn));
    vec3 bubCol = mix(mix(cPri, cCore, 0.55), cInk, smoothstep(0.20, 0.70, bInkRim));
    vec3 col = mix(strokeCol, bubCol, step(strokeShape + 0.01, bWall + bInkRim));
    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.38), 0.0, 1.0);
    gl_FragColor = vec4(mix(min(col, vec3(1.48)), uFog, fg * 0.24), alpha);
    return;
  }

  // ---- CEL-CARVED CRYOGENIC FROST SMOKE RIBBON (vPal == 12: Crisp Anime Cel Cutouts + Deep Royal Cobalt Ink Rim + Ice-White/Glacier Billows)
  if (vPal >= 11.5) {
    float headIn = smoothstep(0.0, 0.045, u);
    float tailOut = 1.0 - smoothstep(0.84, 1.0, u);

    // Dual-layer scrolling billowing icy smoke + stretched Voronoi cel cutouts along world-space arc
    vec2 s1Uv = vec2(vArc * 0.72 + uT * 2.85, vUv.y * 2.35 + vSeed * 19.0);
    vec2 s2Uv = vec2(vArc * 1.12 + uT * 1.35, vUv.y * 3.85 - uT * 1.15 + vSeed * 11.0);
    vec2 sw = vec2(vfxFbm3(s1Uv) - 0.5, vfxFbm3(s1Uv + vec2(4.1, -2.9)) - 0.5);
    float billow1 = vfxFbm3(s1Uv * 1.18 + sw * 1.15);
    float billow2 = vfxFbm3(s2Uv * 1.28 - sw * 0.72);
    float whip = vfxFbm3(vec2(vArc * 0.58 + uT * 4.4, vUv.y * 6.0 + sw.y * 1.10 + vSeed * 7.0));
    float vorCut = vfxVoronoi(vec2(vArc * 1.45 + uT * 2.2, vUv.y * 2.8 - uT * 0.8 + vSeed * 11.0) + sw * 0.95);
    float cellBreak = smoothstep(0.16, 0.70, vorCut);

    // Billowing scalloped anime smoke silhouettes without flat quad-edge clipping
    float ramp = smoothstep(0.06, 0.34, u);
    float lobe = sin(vArc * 4.2 + uT * 5.0 + vSeed * 12.0 + billow1 * 4.5) * 0.14;
    float flankCurl = ((billow1 - 0.5) * 1.05 + (billow2 - 0.5) * 0.55 + lobe) * ramp;
    float carvedAcross = across + flankCurl;
    float meander = (billow1 - 0.5) * 0.28 * ramp;
    float coreDist = abs(vUv.y - 0.5 + meander) * 2.0;

    float edgeShape = (1.0 - smoothstep(0.16, 0.78, carvedAcross)) * (1.0 - smoothstep(0.86, 0.96, across));
    float mask = clamp(headIn * tailOut * edgeShape, 0.0, 1.0);
    if (mask <= 0.008) discard;

    // Crisp cel-carved Voronoi bite holes ("กัดขอบ") active from head wake onward
    float pocket = vorCut * 0.68 + billow2 * 0.32;
    float holeThr = mix(0.16, 0.34 + u * 0.28, smoothstep(0.08, 0.24, u));
    float holeCut = smoothstep(holeThr, holeThr + 0.07, pocket);
    float cutRim = smoothstep(holeThr - 0.03, holeThr + 0.05, pocket) * (1.0 - smoothstep(holeThr + 0.05, holeThr + 0.16, pocket));

    // Directional Voronoi tail & flank erosion
    float eNoise = clamp(billow1 * 0.30 + billow2 * 0.28 + whip * 0.12 + cellBreak * 0.38, 0.0, 1.0);
    float dirCoord = clamp((1.0 - u) * 0.58 + (1.0 - clamp(carvedAcross, 0.0, 1.0)) * 0.42, 0.0, 1.0);
    float dProg = clamp(smoothstep(0.08, 0.90, u) * 0.86 + (1.0 - clamp(vAlpha, 0.0, 1.0)) * 0.46, 0.0, 1.0);
    float dirErode = vfxDirErode(mask, dirCoord, eNoise, dProg, 0.48, 0.84);
    if (dirErode <= 0.008) discard;
    float dirSeam = vfxDirErodeSeam(mask, dirCoord, eNoise, dProg, 0.48, 0.84)
      * smoothstep(0.16, 0.44, dProg)
      * smoothstep(0.08, 0.28, mask);

    // Crisp cel-paint smoke silhouette
    float spine = exp(-pow(coreDist * 3.1, 2.0)) * (0.55 + 0.45 * whip) * (1.0 - smoothstep(0.08, 0.56, u));
    float bodyPaint = smoothstep(0.32, 0.43, mask * (0.52 + 0.56 * billow1 + 0.20 * whip) + spine * 0.28) * holeCut;
    float alpha = clamp(mix(bodyPaint, max(bodyPaint, 0.92), dirSeam * 0.82) * dirErode * sqrt(max(0.0, vAlpha)) * soft * 0.92, 0.0, 0.92);
    if (alpha <= 0.014) discard;

    // 4-tone cel shading matching ref: deep royal-cobalt ink rims -> clean glacier-blue -> crisp ice-white + cyan head whip
    vec3 cCobalt  = vec3(0.03, 0.12, 0.46);
    vec3 cGlacier = vec3(0.60, 0.78, 0.95);
    vec3 cWhite   = vec3(0.95, 0.99, 1.05);
    vec3 cCyan    = vec3(0.12, 0.86, 1.34);

    float puffTone = clamp(billow1 * 0.52 + (1.0 - clamp(carvedAcross, 0.0, 1.0)) * 0.34 + whip * 0.18, 0.0, 1.0);
    float glacierStep = smoothstep(0.24, 0.44, puffTone);
    float whiteStep = smoothstep(0.46, 0.66, puffTone + spine * 0.18);

    vec3 col = mix(cCobalt, cGlacier, glacierStep);
    col = mix(col, cWhite, whiteStep);

    // Crisp outer royal-cobalt stroke & cel-carved pocket rims (pops against bright sky/grass w/ Bloom OFF)
    float outerCobalt = (1.0 - smoothstep(0.20, 0.46, puffTone)) * smoothstep(0.04, 0.28, alpha);
    float curlInk = max(outerCobalt * 0.88, cutRim * 0.82 * smoothstep(0.12, 0.36, u));
    col = mix(col, cCobalt, clamp(curlInk, 0.0, 0.90));

    // Tapered electric-cyan head streak (u < 0.52) & eroding frontier Voronoi seam
    float headCyan = (1.0 - smoothstep(0.05, 0.52, u)) * smoothstep(0.18, 0.72, 1.0 - coreDist);
    float cyanRim = clamp(max(headCyan, dirSeam * 1.15) + spine * 0.62, 0.0, 1.0);
    col = mix(col, mix(cCyan, cWhite, smoothstep(0.55, 0.95, spine + headCyan * 0.42)), smoothstep(0.32, 0.78, cyanRim));

    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.38), 0.0, 1.0);
    gl_FragColor = vec4(mix(min(col, vec3(1.42)), uFog, fg * 0.24), alpha);
    return;
  }

  // ---- NEW SHARED ANIME CEL-CUT RIBBON (vPal 6..11: Dual-Layer UV Scrolling + Directional Erosion + Bloom-OFF SDR ink!)
  if (vPal >= 5.5) {
    float headIn = smoothstep(0.0, 0.035, u);
    float tailOut = 1.0 - smoothstep(0.86, 1.0, u);

    // Layer 1: fast longitudinal anime brushwork streaking head -> tail in world-space meters
    vec2 l1Uv = vec2(vArc * 0.95 + uT * 5.8, vUv.y * 2.8 + vSeed * 17.0);
    // Layer 2: slower oblique counter-shearing Voronoi cellular erosion pockets
    vec2 l2Uv = vec2(vArc * 1.18 + uT * 1.65, vUv.y * 4.2 - uT * 1.35 + vSeed * 11.0);
    vec2 w1 = vec2(vfxFbm3(l1Uv) - 0.5, vfxFbm3(l1Uv + vec2(3.7, -2.3)) - 0.5);
    float brush1 = vfxFbm3(l1Uv * 1.25 + w1 * 1.05);
    float brush2 = vfxFbm3(l2Uv * 1.20 - w1 * 0.62);
    // Fine longitudinal calligraphic brush-comb streaks (hand-painted energy/water/flame flow!)
    float comb = vfxFbm3(vec2(vArc * 0.62 + uT * 6.4, vUv.y * 7.2 + w1.y * 0.95 + vSeed * 5.0));
    float cellHole = 1.0 - smoothstep(0.14, 0.68, vfxVoronoi(l2Uv + w1 * 0.72));

    // Carve organic wavy flame/wave silhouettes along BOTH outer flanks (sleek katana tip -> wavy carved body, zero quad-edge clipping!)
    float waveRamp = smoothstep(0.08, 0.32, u);
    float flankWave = ((brush1 - 0.5) * 0.44 + (brush2 - 0.5) * 0.26 + (comb - 0.5) * 0.14) * waveRamp;
    float carvedAcross = across + flankWave;
    // Undulating calligraphic core meander so the ribbon dances instead of reading like a rigid tube
    float coreShift = (brush1 - 0.5) * 0.24 * waveRamp;
    float coreDist = abs(vUv.y - 0.5 + coreShift) * 2.0;

    // Generous inner margin (0.76) so wavy cel-cut edges stay 100% inside the quad (zero flat border clipping!)
    float edgeShape = 1.0 - smoothstep(0.24, 0.76, carvedAcross);
    float mask = clamp(headIn * tailOut * edgeShape, 0.0, 1.0);
    if (mask <= 0.008) discard;

    // Dual-layer erosion noise: cellular Voronoi cutouts + sweeping brushstroke fractures
    float eNoise = clamp(brush1 * 0.28 + brush2 * 0.26 + comb * 0.14 + (1.0 - cellHole) * 0.44, 0.0, 1.0);

    // Directional erosion: tail (u=1) & wavy outer flanks bite FIRST -> razor tip & dancing inner filament survive LAST!
    float dirCoord = clamp((1.0 - u) * 0.60 + (1.0 - clamp(carvedAcross, 0.0, 1.0)) * 0.40, 0.0, 1.0);
    float dProg = clamp(smoothstep(0.06, 0.92, u) * 0.88 + (1.0 - clamp(vAlpha, 0.0, 1.0)) * 0.46, 0.0, 1.0);
    float dirErode = vfxDirErode(mask, dirCoord, eNoise, dProg, 0.52, 0.86);
    if (dirErode <= 0.008) discard;
    // Restrict blazing frontier seam strictly to eroding holes & tail (never a jagged white outline on the fresh head!)
    float dirSeam = vfxDirErodeSeam(mask, dirCoord, eNoise, dProg, 0.52, 0.86)
      * smoothstep(0.16, 0.44, dProg)
      * smoothstep(0.08, 0.28, mask);

    vec3 cCore, cPri, cSec, cDeep;
    animeRibbonPal(vPal, cCore, cPri, cSec, cDeep);

    // Tapered undulating calligraphic filament core + crisp cel-cut brushstroke body
    float spine = exp(-pow(coreDist * 3.6, 2.0)) * (0.52 + 0.48 * comb) * (1.0 - smoothstep(0.10, 0.78, u));
    float paintVal = mask * (0.52 + 0.60 * brush1 + 0.26 * comb) + spine * 0.36;
    float bodyPaint = smoothstep(0.24, 0.54, paintVal);
    float alpha = clamp(mix(bodyPaint, max(bodyPaint, 0.94), dirSeam * 0.85) * dirErode * sqrt(max(0.0, vAlpha)) * soft * 0.96, 0.0, 0.96);
    if (alpha <= 0.014) discard;

    if (vPal >= 7.5 && vPal < 8.5) {
      // Unreal × Houdini Emerald-Teal Water Ribbon w/ crisp Voronoi bite holes ("กัดขอบ") & dark sea-jade ink contours
      float holeMask = (1.0 - cellHole) * 0.62 + brush1 * 0.38;
      float holeThr = 0.24 + smoothstep(0.18, 0.92, u) * 0.30;
      float holeCut = smoothstep(holeThr, holeThr + 0.06, holeMask);
      float holeInk = smoothstep(holeThr - 0.03, holeThr + 0.05, holeMask) * (1.0 - smoothstep(holeThr + 0.05, holeThr + 0.16, holeMask));
      float bodyAlpha = clamp(alpha * holeCut, 0.0, 0.96);
      if (bodyAlpha <= 0.014) discard;
      vec3 inkCol = cDeep * 0.52;
      float bodyFlow = clamp(brush1 * 0.56 + (1.0 - clamp(carvedAcross, 0.0, 1.0)) * 0.44, 0.0, 1.0);
      vec3 col = mix(cDeep * 1.15, mix(cSec, cPri, 0.48), bodyFlow);
      float outerRim = (1.0 - smoothstep(0.24, 0.56, bodyFlow)) * smoothstep(0.05, 0.34, bodyAlpha);
      float grooveInk = (1.0 - smoothstep(0.28, 0.54, comb)) * (1.0 - spine) * 0.48;
      col = mix(col, inkCol, clamp(max(max(outerRim * 0.90, holeInk * 0.90), grooveInk), 0.0, 0.92));
      float caustic = pow(clamp(1.0 - cellHole, 1e-4, 1.0), 2.1) * smoothstep(0.24, 0.78, brush1);
      col += mix(cPri, cCore, 0.52) * caustic * 0.62;
      float foamLace = smoothstep(0.56, 0.80, (1.0 - cellHole) * 0.56 + comb * 0.48) * smoothstep(0.18, 0.72, bodyPaint);
      float foamMask = clamp(max(spine * 1.12, max(dirSeam * 1.25, foamLace * 0.82)), 0.0, 1.0);
      float foamCel = smoothstep(0.36, 0.58, foamMask);
      col = mix(col, mix(cCore, vec3(1.12, 1.20, 1.18), 0.65), foamCel * 0.94);
      float wetSpec = pow(clamp(spine * 0.82 + comb * 0.36, 1e-4, 1.0), 5.0);
      col += mix(cCore, vec3(1.22, 1.42, 1.40), 0.65) * wetSpec * 0.82 * (1.0 - holeInk * 0.65);
      float fg = clamp(1.0 - exp(-vDist * uFogD * 0.38), 0.0, 1.0);
      gl_FragColor = vec4(mix(min(col, vec3(1.52)), uFog, fg * 0.24), bodyAlpha);
      return;
    }

    // 3-step anime cel colour banding + crisp SDR dark-ink edge & brushstroke grooves (pops with Bloom OFF!)
    float heat = clamp(spine * 0.82 + (1.0 - clamp(carvedAcross, 0.0, 1.0)) * 0.28 + comb * 0.28 + dirSeam * 0.95, 0.0, 1.0);
    float band1 = smoothstep(0.22, 0.48, heat);
    float band2 = smoothstep(0.50, 0.76, heat);
    vec3 col = mix(cSec, cPri, band1);
    col = mix(col, mix(cPri, cCore, 0.42), band2 * 0.55);

    float outerRim = (1.0 - smoothstep(0.22, 0.56, heat)) * smoothstep(0.05, 0.34, alpha);
    float grooveInk = (1.0 - smoothstep(0.30, 0.56, comb)) * (1.0 - spine) * 0.34;
    col = mix(col, cDeep, clamp(outerRim * 0.78 + grooveInk, 0.0, 0.80));

    // Blazing razor core filament & sizzling directional erosion frontier seam
    float hotT = clamp(smoothstep(0.56, 0.88, spine * 1.16 + dirSeam * 1.24), 0.0, 1.0);
    col = mix(col, cCore, hotT);

    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.38), 0.0, 1.0);
    gl_FragColor = vec4(mix(min(col, vec3(1.56)), uFog, fg * 0.24), alpha);
    return;
  }

  // World-space arc-length UV -> curl flow NEVER stretches or jumps as ribbon grows/shrinks!
  float turbRamp = smoothstep(0.04, 0.65, u);

  if ((vPal >= 1.5 && vPal < 3.5) || vPal >= 4.5) {
    // ---- OUTER SILKY SMOKE / FROST-VAPOR / SEA-SPRAY VEIL RIBBON (zero lumpy puffs!)
    float flowS = vArc * 0.48 + uT * 1.55;
    vec2 uv1 = vec2(flowS, vUv.y * 1.65 + vSeed * 23.0);
    float w1 = fbm3(uv1);
    float w2 = fbm3(uv1 * 1.65 + vec2(w1 * 1.15 * turbRamp, -w1 * 0.95 * turbRamp));
    float wisp = w1 * 0.54 + w2 * 0.46;

    // Lush continuous veil across 0..0.75, dissolving silkily into wisps 0.75..1.0 (no double-fade!)
    float headIn = smoothstep(0.0, 0.08, u);
    float tailOut = 1.0 - smoothstep(0.25, 1.0, u);
    float crossMask = 1.0 - smoothstep(0.24 + (1.0 - u) * 0.20, 0.99, across + (w2 - 0.5) * 0.40 * turbRamp);
    float dissolve = smoothstep(u * 0.36, u * 0.36 + 0.42, wisp * 0.80 + (1.0 - across) * 0.52);
    float alpha = clamp(crossMask * dissolve * headIn * tailOut * sqrt(max(0.0, vAlpha)) * soft * (vPal < 2.5 ? 0.86 : 0.64), 0.0, 0.88);
    if (alpha <= 0.012) discard;

    vec3 col;
    if (vPal < 2.5) {
      // 'fireSmoke': rich volcanic charcoal-black silk veil w/ blazing ember inner reflection!
      vec3 sDark = vec3(0.020, 0.018, 0.025);
      vec3 sMid  = vec3(0.095, 0.084, 0.092);
      col = mix(sDark, sMid, smoothstep(0.24, 0.80, wisp));
      float innerEmber = exp(-pow(across * 2.1, 2.0)) * (1.0 - smoothstep(0.04, 0.75, u)) * (0.55 + 0.45 * w1);
      col += vec3(1.12, 0.38, 0.07) * innerEmber * 0.78;
      float fg = clamp(1.0 - exp(-vDist * uFogD * 0.38), 0.0, 1.0);
      gl_FragColor = vec4(mix(col, uFog, fg * 0.20), alpha);
    } else if (vPal < 3.5) {
      // 'iceMist': sheer silky cryogenic vapor veil w/ sapphire-white shimmer!
      vec3 mDeep = vec3(0.16, 0.42, 0.82);
      vec3 mLit  = vec3(0.78, 0.95, 1.08);
      col = mix(mDeep, mLit, smoothstep(0.20, 0.78, wisp * 0.62 + (1.0 - across) * 0.48));
      float fg = clamp(1.0 - exp(-vDist * uFogD * 0.45), 0.0, 1.0);
      gl_FragColor = vec4(mix(col, uFog, fg * 0.30), alpha);
    } else {
      // 'waterMist': Hard-Cut Genshin/Riot outer translucent liquid splash whip (crisp droplet tears, ZERO foggy smoke!)
      float liqField = wisp * 0.72 + (1.0 - across) * 0.52 - u * 0.36;
      float cut = smoothstep(0.46, 0.54, liqField) * headIn * tailOut * soft;
      if (cut <= 0.02) discard;
      float rim = 1.0 - smoothstep(0.50, 0.62, liqField);
      vec3 cDeep = vec3(0.015, 0.24, 0.42);
      vec3 cAqua = vec3(0.06,  0.72, 0.84);
      vec3 cFoam = vec3(0.94,  0.99, 1.00);
      col = mix(cDeep, cAqua, smoothstep(0.48, 0.78, liqField));
      col = mix(col, cFoam, rim * 0.82);
      float fg = clamp(1.0 - exp(-vDist * uFogD * 0.42), 0.0, 1.0);
      gl_FragColor = vec4(mix(col, uFog, fg * 0.24), clamp(cut * 0.68 * sqrt(max(0.0, vAlpha)), 0.0, 0.74));
    }
    return;
  }

  // ---- INNER LUMINOUS LIQUID-FLAME / GLACIAL-LIGHT / HARD-CUT HYDRO WHIP CORE RIBBON!
  float flowS = vArc * 0.72 + uT * 3.0;
  vec2 uv1 = vec2(flowS, vUv.y * 1.85 + vSeed * 19.0);
  float w1 = fbm3(uv1);
  float w2 = fbm3(uv1 * 1.55 + vec2(w1 * 0.80 * turbRamp, -w1 * 0.60 * turbRamp));
  float silk = mix(0.74, w1 * 0.54 + w2 * 0.46, 0.25 + 0.75 * turbRamp);

  // Sleek aerodynamic longitudinal speed-lines streaming off the projectile!
  float streamLine = n2(vec2(flowS * 0.58, vUv.y * 5.6 + w1 * 0.50 + vSeed * 11.0));
  float streak = smoothstep(0.24, 0.80, streamLine) * (1.0 - across * 0.78);

  float headBlend = smoothstep(0.0, 0.03, u);
  float tailBlend = 1.0 - smoothstep(0.14, 1.0, u);
  float edgeFeather = 1.0 - smoothstep(0.22 + (1.0 - u) * 0.24, 0.99, across + (w2 - 0.5) * 0.28 * turbRamp);
  float tailErode = smoothstep(u * 0.38, u * 0.38 + 0.44, silk * 0.84 + (1.0 - across) * 0.50);
  float coreSpine = exp(-pow(across * 2.25, 2.0)) * (0.78 + 0.22 * w1) * (1.0 - smoothstep(0.08, 1.0, u));

  if (vPal > 3.5) {
    // 'water': razor-crisp Hard-Cut Genshin Hydro Liquid Stream w/ deep ocean-teal silhouette & crisp white cel specular!
    float liqField = (1.0 - across) * 0.78 + silk * 0.46 + streak * 0.16 - u * 0.42;
    float cut = smoothstep(0.46, 0.53, liqField) * headBlend * tailBlend * sqrt(max(0.0, vAlpha)) * soft;
    if (cut <= 0.02) discard;
    float darkEdge = 1.0 - smoothstep(0.48, 0.56, liqField);
    float specSpine = smoothstep(0.76, 0.88, liqField + coreSpine * 0.22);
    vec3 cDark = vec3(0.012, 0.20, 0.38);
    vec3 cMid  = vec3(0.05,  0.72, 0.84);
    vec3 cSpec = vec3(0.96,  1.00, 1.00);
    vec3 col = mix(cDark, cMid, smoothstep(0.50, 0.78, liqField));
    col = mix(col, cDark, darkEdge * 0.55);
    col = mix(col, cSpec, specSpine * 0.92);
    float fg = clamp(1.0 - exp(-vDist * uFogD * 0.40), 0.0, 1.0);
    gl_FragColor = vec4(mix(col, uFog, fg * 0.22), clamp(cut * 0.88, 0.0, 0.92));
    return;
  }

  float body = edgeFeather * tailErode * (0.76 + 0.28 * streak);
  float alpha = clamp((body * 0.84 + coreSpine * 0.62) * headBlend * tailBlend * sqrt(max(0.0, vAlpha)) * soft, 0.0, 0.94);
  if (alpha <= 0.012) discard;

  vec3 col;
  if (vPal < 0.5) {
    vec3 cOuter = vec3(0.46, 0.10, 0.03);
    vec3 cMid   = vec3(1.26, 0.52, 0.09);
    vec3 cCore  = vec3(1.52, 1.38, 0.96);
    float h = clamp((1.0 - across) * 0.76 + silk * 0.30 + streak * 0.18 - u * 0.32, 0.0, 1.0);
    col = mix(cOuter, cMid, smoothstep(0.10, 0.50, h));
    col = mix(col, cCore, smoothstep(0.48, 0.86, h + coreSpine * 0.46));
  } else {
    vec3 cOuter = vec3(0.12, 0.36, 0.82);
    vec3 cMid   = vec3(0.44, 0.92, 1.30);
    vec3 cCore  = vec3(1.40, 1.50, 1.56);
    float h = clamp((1.0 - across) * 0.78 + silk * 0.26 + streak * 0.18 - u * 0.24, 0.0, 1.0);
    col = mix(cOuter, cMid, smoothstep(0.10, 0.48, h));
    col = mix(col, cCore, smoothstep(0.48, 0.86, h + coreSpine * 0.48));
  }

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.42), 0.0, 1.0);
  gl_FragColor = vec4(mix(min(col, vec3(1.54)), uFog, fg * 0.28), alpha);
}`;

export function createVfxRibbonTrail({
  fog = { colour: [0.83, 0.86, 0.90], density: 0.011 },
  maxTrails = 32,
  curveSegments = 48,
} = {}) {
  const object = new THREE.Group();
  object.name = 'vfx-ribbon-trail-root';

  const fogCol = fog.colour?.isColor
    ? fog.colour.clone()
    : (Array.isArray(fog.colour) ? new THREE.Color(...fog.colour) : new THREE.Color(fog.colour ?? 0xd4dbe6));
  const uTime = { value: 0 };
  const uFog = { value: fogCol };
  const uFogD = { value: fog.density ?? 0.011 };
  const uDepthTex = { value: null };
  const uHasDepth = { value: 0 };
  const uCamNear = { value: 0.15 };
  const uCamFar = { value: 260 };
  const uRes = { value: new THREE.Vector2(1, 1) };

  const vertsPerTrail = curveSegments * 2;
  const trisPerTrail = (curveSegments - 1) * 2;
  const maxVerts = maxTrails * vertsPerTrail;
  const maxIdx = maxTrails * trisPerTrail * 3;

  const posArr = new Float32Array(maxVerts * 3);
  const tangArr = new Float32Array(maxVerts * 3);
  const metaArr = new Float32Array(maxVerts * 4);
  const styleArr = new Float32Array(maxVerts * 3);
  const idxArr = new Uint16Array(maxIdx);

  let ip = 0;
  for (let t = 0; t < maxTrails; t++) {
    const base = t * vertsPerTrail;
    for (let s = 0; s < curveSegments - 1; s++) {
      const a = base + s * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      idxArr[ip++] = a; idxArr[ip++] = c; idxArr[ip++] = b;
      idxArr[ip++] = b; idxArr[ip++] = c; idxArr[ip++] = d;
    }
  }

  const geo = new THREE.BufferGeometry();
  const posBuf = new THREE.BufferAttribute(posArr, 3).setUsage(THREE.DynamicDrawUsage);
  const tangBuf = new THREE.BufferAttribute(tangArr, 3).setUsage(THREE.DynamicDrawUsage);
  const metaBuf = new THREE.BufferAttribute(metaArr, 4).setUsage(THREE.DynamicDrawUsage);
  const styleBuf = new THREE.BufferAttribute(styleArr, 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posBuf);
  geo.setAttribute('aTang', tangBuf);
  geo.setAttribute('aMeta', metaBuf);
  geo.setAttribute('aStyle', styleBuf);
  geo.setIndex(new THREE.BufferAttribute(idxArr, 1));
  geo.setDrawRange(0, 0);

  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: uTime, uFog, uFogD, uDepthTex, uHasDepth, uCamNear, uCamFar, uRes },
    vertexShader: RIBBON_VS,
    fragmentShader: RIBBON_FS,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.visible = false;
  object.add(mesh);

  const trails = [];
  let nextId = 1;
  const MAX_CTRL = 36;

  function begin({ palette = 'fire', style = 'classic', width = 0.42, life = 0.46, minStep = 0.16, expand = 0 } = {}) {
    if (trails.length >= maxTrails) trails.shift();
    const id = nextId++;
    const pal = style === 'anime'
      ? (ANIME_PAL_MAP[palette] ?? PAL_ID[palette] ?? 6.0)
      : (PAL_ID[palette] ?? 0.0);
    const isVeil = (pal >= 1.5 && pal < 3.5) || (pal >= 4.5 && pal < 5.5) || (pal >= 11.5 && pal < 12.5);
    trails.push({
      id,
      pal,
      isVeil,
      width,
      expand: expand || (pal >= 11.5 && pal < 12.5 ? 1.15 : (isVeil ? 1.55 : 0.0)), // smoke/mist veils widen softly toward tail!
      life,
      minStep,
      seed: ((id * 0.6180339887) % 1),
      ended: false,
      totalArc: 0,
      pts: [],
    });
    return id;
  }

  function find(id) {
    for (let i = 0; i < trails.length; i++) if (trails[i].id === id) return trails[i];
    return null;
  }

  function push(id, pos, widthOverride) {
    const tr = find(id);
    if (!tr || tr.ended) return;
    const x = pos[0], y = pos[1], z = pos[2];
    const w = widthOverride !== undefined ? widthOverride : tr.width;
    if (tr.pts.length === 0) {
      tr.pts.unshift({ x, y, z, age: 0, w, arc: 0 });
      return;
    }
    const head = tr.pts[0];
    const d = Math.hypot(x - head.x, y - head.y, z - head.z);
    if (d < 1e-4) return;

    if (tr.pts.length === 1) {
      tr.totalArc += d;
      tr.pts.unshift({ x, y, z, age: 0, w, arc: tr.totalArc });
      return;
    }
    const prevKnot = tr.pts[1];
    const distFromKnot = Math.hypot(x - prevKnot.x, y - prevKnot.y, z - prevKnot.z);
    if (distFromKnot >= tr.minStep) {
      tr.totalArc = prevKnot.arc + distFromKnot;
      tr.pts.unshift({ x, y, z, age: 0, w, arc: tr.totalArc });
      if (tr.pts.length > MAX_CTRL) tr.pts.length = MAX_CTRL;
    } else {
      head.x = x; head.y = y; head.z = z; head.age = 0; head.w = w;
      head.arc = prevKnot.arc + distFromKnot;
      tr.totalArc = head.arc;
    }
  }

  function end(id) {
    const tr = find(id);
    if (tr) tr.ended = true;
  }

  function update(dt) {
    uTime.value += dt;
    for (let i = trails.length - 1; i >= 0; i--) {
      const tr = trails[i];
      for (let s = 0; s < tr.pts.length; s++) {
        tr.pts[s].age += dt;
        // Smoke rises, frost sinks gently, and sea-spray mist floats slightly!
        if (tr.isVeil && s > 0) {
          const drift = tr.pal < 2.5 ? 0.42 : (tr.pal >= 11.5 && tr.pal < 12.5 ? -0.16 : (tr.pal > 4.5 ? 0.14 : -0.14));
          tr.pts[s].y += drift * dt;
        }
      }
      while (tr.pts.length > 2 && tr.pts[tr.pts.length - 2].age >= tr.life) {
        tr.pts.pop();
      }
      if (tr.ended && (tr.pts.length < 2 || tr.pts[0].age >= tr.life)) {
        trails.splice(i, 1);
      }
    }

    // Draw outer smoke/mist veils FIRST, then luminous fire/ice core ribbons ON TOP!
    let activeCount = 0;
    for (let pass = 0; pass < 2; pass++) {
      const wantVeil = pass === 0;
      for (let t = 0; t < trails.length; t++) {
        const tr = trails[t];
        if (tr.isVeil !== wantVeil) continue;
        const pts = tr.pts;
        const n = pts.length;
        if (n < 2) continue;

        let maxSeg = n - 1;
        for (let k = 1; k < n; k++) {
          if (pts[k].age >= tr.life) {
            const prevA = pts[k - 1].age;
            const span = Math.max(1e-4, pts[k].age - prevA);
            const frac = clamp((tr.life - prevA) / span, 0, 1);
            maxSeg = (k - 1) + frac;
            break;
          }
        }
        if (maxSeg <= 0.02) continue;

        const baseV = activeCount * vertsPerTrail;
        for (let s = 0; s < curveSegments; s++) {
          const u = s / (curveSegments - 1);
          const segPos = u * maxSeg;
          const i1 = Math.min(n - 2, Math.floor(segPos));
          const localT = clamp(segPos - i1, 0, 1);
          const i0 = Math.max(0, i1 - 1);
          const i2 = Math.min(n - 1, i1 + 1);
          const i3 = Math.min(n - 1, i1 + 2);

          const p0 = pts[i0], p1 = pts[i1], p2 = pts[i2], p3 = pts[i3];
          const cx = catmullPos(p0.x, p1.x, p2.x, p3.x, localT);
          const cy = catmullPos(p0.y, p1.y, p2.y, p3.y, localT);
          const cz = catmullPos(p0.z, p1.z, p2.z, p3.z, localT);

          let tx = catmullTan(p0.x, p1.x, p2.x, p3.x, localT);
          let ty = catmullTan(p0.y, p1.y, p2.y, p3.y, localT);
          let tz = catmullTan(p0.z, p1.z, p2.z, p3.z, localT);
          const tLen = Math.hypot(tx, ty, tz);
          if (tLen > 1e-5) { tx /= tLen; ty /= tLen; tz /= tLen; }
          else { tx = 0; ty = 0; tz = 1; }

          const age = p1.age + (p2.age - p1.age) * localT;
          const arc = p1.arc + (p2.arc - p1.arc) * localT;
          const wHere = p1.w + (p2.w - p1.w) * localT;
          const lifeA = smoothstep(1.0, 0.0, clamp(age / tr.life, 0, 1));

          let hw;
          if (tr.isVeil) {
            // Smoke/frost veil widens smoothly as it trails & diffuses, tapering softly at head & tip!
            const veilSpread = 0.55 + Math.pow(u, 0.55) * tr.expand;
            const endPinch = smoothstep(0.0, 0.14, u) * smoothstep(1.0, 0.80, u);
            hw = wHere * 0.5 * veilSpread * (0.35 + 0.65 * endPinch);
          } else if (tr.pal >= 12.5) {
            // Jagged outlined waterCrack ribbon stays wide enough across belly & head so zig-zags & bubbles stay crisp
            const headPinch = 0.48 + 0.52 * smoothstep(0.0, 0.08, u);
            const tailTaper = Math.pow(Math.max(0, 1 - u), 0.25);
            hw = wHere * 0.5 * headPinch * tailTaper * (0.56 + 0.44 * lifeA);
          } else if (tr.pal >= 5.5) {
            // Shared Anime Cel-Cut Ribbon: razor comet/blade spearpoint head -> lush brushwork belly -> graceful tapering tail!
            const headPinch = 0.05 + 0.95 * smoothstep(0.0, 0.16, u);
            const tailTaper = Math.pow(Math.max(0, 1 - u), 0.42);
            hw = wHere * 0.5 * headPinch * tailTaper * (0.52 + 0.48 * lifeA);
          } else {
            // Luminous comet core hugs head smoothly and tapers gracefully into a silky needle!
            const headPinch = 0.86 + 0.14 * smoothstep(0.0, 0.10, u);
            const tailTaper = Math.pow(Math.max(0, 1 - u), 0.56);
            hw = wHere * 0.5 * headPinch * tailTaper * (0.45 + 0.55 * lifeA);
          }

          for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
            const vi = baseV + s * 2 + sideIdx;
            const v3 = vi * 3, v4 = vi * 4;
            posArr[v3] = cx; posArr[v3 + 1] = cy; posArr[v3 + 2] = cz;
            tangArr[v3] = tx; tangArr[v3 + 1] = ty; tangArr[v3 + 2] = tz;
            metaArr[v4] = u;
            metaArr[v4 + 1] = sideIdx === 0 ? -1 : 1;
            metaArr[v4 + 2] = hw;
            metaArr[v4 + 3] = lifeA;
            styleArr[v3] = tr.pal;
            styleArr[v3 + 1] = tr.seed;
            styleArr[v3 + 2] = arc;
          }
        }
        activeCount++;
      }
    }

    mesh.visible = activeCount > 0;
    geo.setDrawRange(0, activeCount * trisPerTrail * 3);
    if (activeCount > 0) {
      posBuf.needsUpdate = tangBuf.needsUpdate = metaBuf.needsUpdate = styleBuf.needsUpdate = true;
    }
  }

  function setDepth(tex, near, far, w, h) {
    uDepthTex.value = tex || null;
    uHasDepth.value = tex ? 1.0 : 0.0;
    if (near !== undefined) uCamNear.value = near;
    if (far !== undefined) uCamFar.value = far;
    if (w !== undefined && h !== undefined) uRes.value.set(w, h);
  }

  function setFog({ colour, density } = {}) {
    if (colour !== undefined && colour !== null) {
      if (colour.isColor) uFog.value.copy(colour);
      else if (Array.isArray(colour)) uFog.value.setRGB(colour[0], colour[1], colour[2]);
      else uFog.value.set(colour);
    }
    if (density !== undefined) uFogD.value = density;
  }

  function clear() {
    trails.length = 0;
    geo.setDrawRange(0, 0);
    mesh.visible = false;
  }

  function warm(renderer, targetScene = null, targetCam = null) {
    if (!renderer) return;
    const prevVis = mesh.visible;
    mesh.visible = true;
    if (targetScene && targetCam) {
      renderer.compile(targetScene, targetCam);
    } else {
      const tmpScene = new THREE.Scene();
      const tmpCam = new THREE.PerspectiveCamera(45, 1, 0.1, 20);
      tmpCam.position.set(0, 1, 4);
      tmpScene.add(mesh);
      renderer.compile(tmpScene, tmpCam);
      object.add(mesh);
    }
    mesh.visible = prevVis;
  }

  return {
    object,
    begin,
    push,
    end,
    update,
    setDepth,
    setFog,
    clear,
    warm,
    isActive: () => trails.length > 0,
  };
}
