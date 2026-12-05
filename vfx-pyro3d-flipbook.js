/* ==========================================================================
   vfx-pyro3d-flipbook.js  —  the flipbook of a ball of fire going to smoke,
   simulated as a fluid in three dimensions (tools/make-pyro3d-flipbook.py).

   One job: load its three atlases once for the whole page, and give the GLSL
   that reads them. (The older, flat flipbook is vfx-pyro-flipbook.js: other
   skills still draw theirs with it.)

   A clip is 32 frames of one puff seen from the side: a lumpy ball of fire
   that swells, rolls over as a hot thing does, cools to smoke from its edges
   in and is eaten away into wisps. There are three clips, no two alike. What
   the atlases hold, for every frame:
     - how opaque the smoke is;
     - how much light reaches what is seen of it from each of six sides, so a
       card can be lit by the real sun whichever way it is turned;
     - how hot what is seen is (the fire, behind what smoke is in front of it);
     - how much the fire inside lights the smoke round it;
     - which way the smoke is moving, by which one frame is slid toward the
       next: 32 frames play smoothly however slowly.

   Usage:
     import { loadPyro3d, PYRO3D_GLSL } from './vfx-pyro3d-flipbook.js';
     const pyro3d = loadPyro3d();
     pyro3d.bind(uniforms);        // adds uPyro3Pos, uPyro3Neg, uPyro3Mot and uHasPyro3 (1 once they are loaded)
     await pyro3d.ready;
     pyro3d.warm(renderer);        // sent to the GPU now, not in the middle of the first cast

   In a fragment shader, after ${PYRO3D_GLSL}:
     Pyro3d s = samplePyro3d(uv, age, clip);    // uv: 0..1 over the card, v up; age 0..1; clip 0, 1 or 2
     s.alpha     how opaque
     s.heat      how hot what is seen is, 0..1 (fire from about 0.1)
     s.fireLit   how much the fire inside lights it, 0..1
     pyro3dLit(s, L)   how much of a light reaches it, 0..1: L its direction in the card's own space
                       (x to the card's right, y up it, z toward the camera), of length 1
   A card mirrored left to right (uv.x = 1 - uv.x) wants L.x turned round too.
   ========================================================================== */
import * as THREE from 'three';

// (as the tool wrote them: FRAMES, COLS, FLOW_MAX; the atlases are 10 x 10 tiles)
export const PYRO3D_CLIPS = 3;

export const PYRO3D_GLSL = /* glsl */`
uniform sampler2D uPyro3Pos; // R: lit from above, G: from the right, B: from the left, A: how opaque
uniform sampler2D uPyro3Neg; // R: from below, G: from the front, B: from behind, A: 1 - how hot
uniform sampler2D uPyro3Mot; // RG: which way it moves (0.5: still; G up), B: how much the fire inside lights it
uniform float uHasPyro3;

struct Pyro3d {
  vec4 pos;       // above, right, left, alpha
  vec3 neg;       // below, front, behind
  float alpha, heat, fireLit;
};

vec2 pyro3dTile(float idx, vec2 uv) {
  float col = mod(idx, 10.0), row = floor(idx / 10.0);
  vec2 p = clamp(uv, 0.004, 0.996);
  return vec2((col + p.x) * 0.1, 1.0 - (row + 1.0 - p.y) * 0.1);      // (tile 0 is the picture's top left: v = 1)
}

Pyro3d samplePyro3d(vec2 uv, float age, float clip) {
  float f = clamp(age, 0.0, 0.999) * 31.0;
  float i0 = floor(f), i1 = min(31.0, i0 + 1.0), b = f - i0;
  float base = clip * 32.0;
  vec3 mA = texture2D(uPyro3Mot, pyro3dTile(base + i0, uv)).rgb;
  vec3 mB = texture2D(uPyro3Mot, pyro3dTile(base + i1, uv)).rgb;
  // each frame slid along its own motion to where the smoke is at this moment between the two
  vec2 uvA = uv - (mA.rg * 2.0 - 1.0) * (0.08 * b);
  vec2 uvB = uv + (mB.rg * 2.0 - 1.0) * (0.08 * (1.0 - b));
  vec4 pos = mix(texture2D(uPyro3Pos, pyro3dTile(base + i0, uvA)), texture2D(uPyro3Pos, pyro3dTile(base + i1, uvB)), b);
  vec4 neg = mix(texture2D(uPyro3Neg, pyro3dTile(base + i0, uvA)), texture2D(uPyro3Neg, pyro3dTile(base + i1, uvB)), b);
  Pyro3d s;
  s.pos = pos;
  s.neg = neg.rgb;
  s.alpha = pos.a;
  s.heat = 1.0 - neg.a;
  s.fireLit = mix(mA.b, mB.b, b);
  return s;
}

float pyro3dLit(Pyro3d s, vec3 L) {
  vec3 w = L * L;      // (of a direction of length 1 these add to 1)
  return w.x * (L.x >= 0.0 ? s.pos.g : s.pos.b) + w.y * (L.y >= 0.0 ? s.pos.r : s.neg.r) + w.z * (L.z >= 0.0 ? s.neg.g : s.neg.b);
}
`;

let _cached = null;

function atlasTexture(url, loader) {
  let done;
  const loaded = new Promise((r) => { done = r; });
  const tex = loader.load(url, () => done(true), undefined, (err) => { console.warn('3D pyro flipbook not loaded:', url, err); done(false); });
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.flipY = true;
  tex.premultiplyAlpha = false;
  return { tex, loaded };
}

export function loadPyro3d(basePath = 'assets/vfx/') {
  if (_cached) return _cached;
  const loader = new THREE.TextureLoader();
  const pos = atlasTexture(`${basePath}pyro3d-pos.webp?v=1`, loader);
  const neg = atlasTexture(`${basePath}pyro3d-neg.webp?v=1`, loader);
  const mot = atlasTexture(`${basePath}pyro3d-mot.png?v=1`, loader);
  let loaded = false;
  const bound = new Set();
  const ready = Promise.all([pos.loaded, neg.loaded, mot.loaded]).then((ok) => {
    loaded = ok.every(Boolean);
    for (const u of bound) u.uHasPyro3.value = loaded ? 1 : 0;
    return loaded;
  });

  /** Adds the atlases' uniforms to a material's uniforms (uHasPyro3 turns to 1 when they have loaded). */
  function bind(uniforms) {
    uniforms.uPyro3Pos = { value: pos.tex };
    uniforms.uPyro3Neg = { value: neg.tex };
    uniforms.uPyro3Mot = { value: mot.tex };
    uniforms.uHasPyro3 = { value: loaded ? 1 : 0 };
    bound.add(uniforms);
    return uniforms;
  }

  /** Sends the atlases to the GPU (after ready): a phone stops a moment for each picture it is first sent in play. */
  function warm(renderer) {
    if (!renderer || !loaded) return;
    renderer.initTexture(pos.tex);
    renderer.initTexture(neg.tex);
    renderer.initTexture(mot.tex);
  }

  _cached = { ready, isReady: () => loaded, bind, warm };
  return _cached;
}
