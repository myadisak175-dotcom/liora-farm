/* ==========================================================================
   vfx-pyro-flipbook.js  —  Shared Houdini Pyro 6-Way Lit Fluid Flipbook &
   Optical-Flow Motion-Vector Blending Module (for Fire, Ice & Future Bosses).

   One job: load & cache the 3 baked Houdini-style 2.5D Navier-Stokes Pyro
   atlases (`assets/vfx/pyro-6way-pos.png`, `pyro-6way-neg.png`,
   `pyro-motion.png`) once across the whole page, and export the reusable GLSL
   snippet (`PYRO_FLIPBOOK_GLSL`) that evaluates:
     1. Optical-Flow Motion-Vector Frame Blending (silky 60fps even at x1/4 slow-mo!)
     2. True 6-Way Directional Volumetric Lighting (+X, -X, +Y, -Y, +Z, -Z)
        anchored in 3D world space even while billboards spin!
     3. Advected internal Pyro Temperature / Subsurface Emission mask.

   Usage:
     import { loadPyroFlipbook, PYRO_FLIPBOOK_GLSL } from './vfx-pyro-flipbook.js';
     const pyro = loadPyroFlipbook();
     // Bind uniforms { uPyroPos, uPyroNeg, uPyroMot, uHasPyro } and call
     // pyro.bind(uniforms) once (auto-flips uHasPyro -> 1 when PNGs finish loading).
   ========================================================================== */
import * as THREE from 'three';

export const PYRO_FLIPBOOK_GLSL = /* glsl */`
uniform sampler2D uPyroPos; // R=+Y Top, G=+X Right, B=-X Left, A=Alpha
uniform sampler2D uPyroNeg; // R=-Y Bot, G=+Z Front, B=-Z Back, A=Temp/Heat
uniform sampler2D uPyroMot; // R=VelX (0.5=0), G=VelY (0.5=0), B=CurlDetail
uniform float uHasPyro;

vec2 pyroTileUv(float idx, vec2 localUv) {
  float col = mod(idx, 8.0);
  float row = floor(idx / 8.0);
  vec2 pad = clamp(localUv, 0.014, 0.986);
  // WebGL flipY=true places row 0 at top (v = 0.75..1.0), row 3 at bottom (v = 0.0..0.25)
  return vec2((col + pad.x) * 0.125, (3.0 - row + pad.y) * 0.25);
}

struct PyroSample {
  vec4 pos;   // R=+Y, G=+X, B=-X, A=alpha
  vec4 neg;   // R=-Y, G=+Z, B=-Z, A=temp/heat
  float detail;
};

// Unreal-style Optical-Flow Motion-Vector Flipbook Sampler (8x4 = 32 frames)
PyroSample samplePyroFlipbook(vec2 localUv, float ageU) {
  float f = clamp(ageU, 0.0, 0.999) * 31.0;
  float i0 = floor(f);
  float i1 = min(31.0, i0 + 1.0);
  float blend = fract(f);

  vec3 mA = texture2D(uPyroMot, pyroTileUv(i0, localUv)).rgb;
  vec3 mB = texture2D(uPyroMot, pyroTileUv(i1, localUv)).rgb;
  // Flip V velocity sign from image-down (+y) to WebGL UV-up (+v)
  vec2 velA = (mA.rg * 2.0 - 1.0) * vec2(1.0, -1.0);
  vec2 velB = (mB.rg * 2.0 - 1.0) * vec2(1.0, -1.0);

  const float FLOW_STRENGTH = 0.044;
  vec2 uvA = clamp(localUv - velA * blend * FLOW_STRENGTH, 0.01, 0.99);
  vec2 uvB = clamp(localUv + velB * (1.0 - blend) * FLOW_STRENGTH, 0.01, 0.99);

  vec4 posA = texture2D(uPyroPos, pyroTileUv(i0, uvA));
  vec4 posB = texture2D(uPyroPos, pyroTileUv(i1, uvB));
  vec4 negA = texture2D(uPyroNeg, pyroTileUv(i0, uvA));
  vec4 negB = texture2D(uPyroNeg, pyroTileUv(i1, uvB));

  PyroSample outS;
  outS.pos = mix(posA, posB, blend);
  outS.neg = mix(negA, negB, blend);
  outS.detail = mix(mA.b, mB.b, blend);
  return outS;
}

// True Houdini 6-Point Directional Light Evaluator (light dir L in billboard local tangent space)
float evalPyro6Way(vec4 posMap, vec4 negMap, vec3 L) {
  float hx = L.x >= 0.0 ? posMap.g * L.x : posMap.b * (-L.x);
  float vy = L.y >= 0.0 ? posMap.r * L.y : negMap.r * (-L.y);
  float fz = L.z >= 0.0 ? negMap.g * L.z : negMap.b * (-L.z);
  return clamp(hx + vy + fz, 0.0, 1.35);
}
`;

let _cached = null;

function makeLinearTex(url, loader) {
  let resolveFn;
  const done = new Promise((r) => { resolveFn = r; });
  const tex = loader.load(
    url,
    () => resolveFn(true),
    undefined,
    (err) => { console.warn('Pyro flipbook load fallback:', url, err); resolveFn(false); },
  );
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.flipY = true;
  return { tex, done };
}

export function loadPyroFlipbook(basePath = 'assets/vfx/') {
  if (_cached) return _cached;
  const loader = new THREE.TextureLoader();
  const pPos = makeLinearTex(`${basePath}pyro-6way-pos.png?v=1`, loader);
  const pNeg = makeLinearTex(`${basePath}pyro-6way-neg.png?v=1`, loader);
  const pMot = makeLinearTex(`${basePath}pyro-motion.png?v=1`, loader);

  let loaded = false;
  let enabled = true;
  const boundUniforms = new Set();

  function syncAll() {
    const active = loaded && enabled ? 1.0 : 0.0;
    for (const u of boundUniforms) {
      if (u.uHasPyro) u.uHasPyro.value = active;
    }
  }

  const ready = Promise.all([pPos.done, pNeg.done, pMot.done]).then((flags) => {
    loaded = flags.every(Boolean);
    syncAll();
    return loaded;
  });

  function bind(uniforms) {
    uniforms.uPyroPos = { value: pPos.tex };
    uniforms.uPyroNeg = { value: pNeg.tex };
    uniforms.uPyroMot = { value: pMot.tex };
    uniforms.uHasPyro = { value: loaded && enabled ? 1.0 : 0.0 };
    boundUniforms.add(uniforms);
    return uniforms;
  }

  function setEnabled(v) {
    enabled = !!v;
    syncAll();
  }

  function warm(renderer) {
    if (!renderer || !loaded) return;
    renderer.initTexture(pPos.tex);
    renderer.initTexture(pNeg.tex);
    renderer.initTexture(pMot.tex);
  }

  _cached = {
    posTex: pPos.tex,
    negTex: pNeg.tex,
    motTex: pMot.tex,
    ready,
    isReady: () => loaded,
    isEnabled: () => enabled,
    setEnabled,
    bind,
    warm,
  };
  return _cached;
}
