/* ==========================================================================
   vfx-flipbook.js  —  One Shared Hand-Drawn Anime Flipbook VFX Kit
   (7 Dec 2026: reusable instanced sprite-sheet anime VFX kit — crisp frame-
    by-frame cel-shaded playback, 0 idle draws, 1 draw call per active clip,
    recolorable across all 6 VFX_PALETTES, Bloom OFF & ON safe.)

   One job: load & draw hand-drawn anime flipbook atlases (`assets/vfx/fb-*.webp`,
   packed by `tools/pack-vfx-flipbook.py`) with 3-tone cel tinting (`cDeep` SDR
   ink contour -> `cSec`/`cPri` painted cel body -> `cCore` luminous core),
   stepped whole-frame anime playback (zero blurry frame-blending ghosts), and
   4 orientation modes (`billboard`, `upright`, `ground`, `plane`).

   Usage:
     import { createVfxFlipbook, FLIPBOOK_CLIPS } from './vfx-flipbook.js';
     const fb = createVfxFlipbook({ fog: { colour: 0x09132c, density: 0.008 } });
     scene.add(fb.object);
     await fb.ready;
     fb.warm(renderer);
     // Spawn any clip in any shared palette:
     fb.play('impact', [x, y, z], { palette: 'solar', size: 2.2, life: 0.42 });
     fb.play('flame',  [x, y, z], { palette: 'water', size: 2.0, orient: 'upright' });
     fb.play('slash',  [x, y, z], { palette: 'arcane', size: 3.0, orient: 'plane', dir: [0.2, 0.9, 0.3] });
     // Each frame:
     fb.update(dt);
   ========================================================================== */
import * as THREE from 'three';
import {
  VFX_PALETTES,
  VFX_PREMUL_BLEND,
  VFX_EDGE_GLSL,
  VFX_BASIS_GLSL,
} from './vfx-shader-chunks.js';

/** Registered hand-drawn anime flipbook clips (add new sheets here or via register()). */
export const FLIPBOOK_CLIPS = Object.freeze({
  impact: Object.freeze({
    url: './assets/vfx/fb-impact.webp',
    cols: 3,
    rows: 3,
    frames: 9,
    defaultLife: 0.44,
    defaultSize: 2.2,
    defaultOrient: 'billboard',
    anchorY: 0.0,
    label: '⚡ แฟลชปะทะอนิเมะ',
  }),
  flame: Object.freeze({
    url: './assets/vfx/fb-flame.webp',
    cols: 3,
    rows: 3,
    frames: 9,
    defaultLife: 0.62,
    defaultSize: 2.4,
    defaultOrient: 'upright',
    anchorY: -0.34,
    label: '🔥 เปลวพลังวาดมือ',
  }),
  slash: Object.freeze({
    url: './assets/vfx/fb-slash.webp',
    cols: 3,
    rows: 3,
    frames: 9,
    defaultLife: 0.42,
    defaultSize: 3.0,
    defaultOrient: 'plane',
    anchorY: 0.0,
    label: '🌙 คลื่นฟันวาดมือ',
  }),
});

const ORIENT_ID = { billboard: 0, upright: 1, ground: 2, plane: 3 };
const PAL_ID = { solar: 0, frost: 1, water: 2, arcane: 3, wind: 4, parry: 5 };

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);

function toVec3(v) {
  if (!v) return [0, 0, 0];
  if (Array.isArray(v)) return [v[0] || 0, v[1] || 0, v[2] || 0];
  return [v.x || 0, v.y || 0, v.z || 0];
}

function normVec3(v) {
  const [x, y, z] = toVec3(v);
  const l = Math.hypot(x, y, z);
  return l > 1e-5 ? [x / l, y / l, z / l] : [0, 1, 0];
}

const FB_PAL_GLSL = /* glsl */`
void fbPalette(float id, out vec3 cCore, out vec3 cPri, out vec3 cSec, out vec3 cDeep) {
  if (id < 0.5) {
    // 0: solar (fire/gold/crimson)
    cCore = vec3(1.36, 1.26, 1.00);
    cPri  = vec3(1.24, 0.58, 0.14);
    cSec  = vec3(1.06, 0.22, 0.10);
    cDeep = vec3(0.24, 0.045, 0.032);
  } else if (id < 1.5) {
    // 1: frost (glacier/ice)
    cCore = vec3(1.28, 1.40, 1.50);
    cPri  = vec3(0.28, 0.82, 1.32);
    cSec  = vec3(0.38, 0.48, 1.24);
    cDeep = vec3(0.05, 0.13, 0.36);
  } else if (id < 2.5) {
    // 2: water (Luminous Ocean-Periwinkle Unreal Stylized Water)
    cCore = vec3(1.22, 1.30, 1.50);
    cPri  = vec3(0.24, 0.58, 1.06);
    cSec  = vec3(0.068, 0.34, 0.64);
    cDeep = vec3(0.024, 0.115, 0.30);
  } else if (id < 3.5) {
    // 3: arcane (violet/magenta)
    cCore = vec3(1.34, 1.24, 1.46);
    cPri  = vec3(0.78, 0.34, 1.32);
    cSec  = vec3(1.00, 0.24, 0.80);
    cDeep = vec3(0.17, 0.04, 0.30);
  } else if (id < 4.5) {
    // 4: wind (emerald/mint)
    cCore = vec3(1.26, 1.44, 1.32);
    cPri  = vec3(0.22, 0.94, 0.68);
    cSec  = vec3(0.10, 0.62, 0.54);
    cDeep = vec3(0.03, 0.21, 0.19);
  } else {
    // 5: parry (sky-cyan/lavender)
    cCore = vec3(1.32, 1.40, 1.48);
    cPri  = vec3(0.34, 0.88, 1.20);
    cSec  = vec3(0.68, 0.48, 1.24);
    cDeep = vec3(0.06, 0.16, 0.36);
  }
}
`;

const FLIPBOOK_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: size (m)
attribute vec4 iAxis;  // xyz: plane normal (for plane mode), w: rot (rad)
attribute vec4 iState; // x: alpha, y: ageU (0..1), z: palId (0..5), w: orientMode (0..3)
attribute vec4 iMeta;  // x: flipX (-1 or +1), y: glowGain, z: rimInk, w: anchorY

uniform vec2 uGrid;    // cols, rows
uniform float uFrames; // total frame count

varying vec2 vCellUv;
varying float vAlpha, vPal, vGlow, vRimInk, vDist, vViewZ;
${VFX_BASIS_GLSL}

void main() {
  if (iState.x <= 0.004 || iPos.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }

  vec3 right, up;
  float mode = iState.w;
  if (mode < 0.5) {
    // 0: full camera billboard
    vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float cs = cos(iAxis.w), sn = sin(iAxis.w);
    right = camR * cs + camU * sn;
    up    = -camR * sn + camU * cs;
  } else if (mode < 1.5) {
    // 1: upright cylindrical billboard (stands vertical on Y, never tips backward!)
    vec3 toCam = cameraPosition - iPos.xyz;
    toCam.y = 0.0;
    float hl = length(toCam);
    vec3 fwd = hl > 1e-4 ? (toCam / hl) : vec3(0.0, 0.0, 1.0);
    vec3 r0 = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
    vec3 u0 = vec3(0.0, 1.0, 0.0);
    float cs = cos(iAxis.w), sn = sin(iAxis.w);
    right = r0 * cs + u0 * sn;
    up    = -r0 * sn + u0 * cs;
  } else if (mode < 2.5) {
    // 2: horizontal ground plane
    float cs = cos(iAxis.w), sn = sin(iAxis.w);
    right = vec3(cs, 0.0, sn);
    up    = vec3(-sn, 0.0, cs);
  } else {
    // 3: arbitrary 3D plane oriented by normal iAxis.xyz + spin iAxis.w
    vec3 r0, u0;
    vfxBasisFromDir(iAxis.xyz, r0, u0);
    float cs = cos(iAxis.w), sn = sin(iAxis.w);
    right = r0 * cs + u0 * sn;
    up    = -r0 * sn + u0 * cs;
  }

  vec2 lp = vec2(position.x, position.y - iMeta.w) * iPos.w;
  vec3 wp = iPos.xyz + right * lp.x + up * lp.y;

  // Strict stepped frame index computed once per quad in vertex shader (0 scanline boundary tearing!)
  float idx = clamp(floor(iState.y * uFrames + 1e-4), 0.0, uFrames - 1.0);
  float col = mod(idx, uGrid.x);
  float row = floor(idx / uGrid.x);
  vec2 qUv = vec2(iMeta.x < 0.0 ? (1.0 - uv.x) : uv.x, uv.y);
  // WebGL flipY = true: row 0 is at the TOP of the texture (v near 1.0)
  vCellUv = vec2(
    (col + mix(0.002, 0.998, qUv.x)) / uGrid.x,
    1.0 - (row + 1.0 - mix(0.002, 0.998, qUv.y)) / uGrid.y
  );

  vAlpha = iState.x;
  vPal = iState.z;
  vGlow = iMeta.y;
  vRimInk = iMeta.z;

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FLIPBOOK_FS = /* glsl */`
uniform sampler2D uMap;
uniform vec3 uFog;
uniform float uFogD;
uniform sampler2D uDepthTex;
uniform float uHasDepth, uNear, uFar;
uniform vec2 uRes;

varying vec2 vCellUv;
varying float vAlpha, vPal, vGlow, vRimInk, vDist, vViewZ;
${FB_PAL_GLSL}
${VFX_EDGE_GLSL}

void main() {
  if (vAlpha <= 0.004) discard;

  vec4 tex = texture2D(uMap, vCellUv);
  float mask = tex.a;
  if (mask <= 0.015) discard;

  float lum = tex.r;
  vec3 cCore, cPri, cSec, cDeep;
  fbPalette(vPal, cCore, cPri, cSec, cDeep);

  // Authentic 3-tone hand-drawn anime cel shading:
  // dark ink rim -> painted cel body (cSec -> cPri) -> blazing white-tinted inner flash (cCore)
  float bodyT = smoothstep(0.48, 0.84, lum);
  vec3 celCol = mix(cSec, cPri, bodyT);
  // Crisp SDR dark-ink contour along outer anti-aliased strokes (reads vividly on daytime grass with Bloom OFF!)
  float inkT = (1.0 - smoothstep(0.18, 0.56, lum)) * vRimInk * 0.72;
  celCol = mix(celCol, cDeep, clamp(inkT, 0.0, 0.72));
  // Razor white-hot anime core flash (selectively blooms when Bloom is ON, crisp SDR white-gold/cyan when OFF)
  float coreT = smoothstep(0.84, 0.96, lum);
  celCol = mix(celCol, cCore * (0.98 + 0.34 * vGlow), coreT);

  float a = clamp(mask * vAlpha, 0.0, 0.98);
  if (uHasDepth > 0.5) {
    float df = vfxSoftDepth(uDepthTex, gl_FragCoord.xy, uRes, vViewZ, uNear, uFar, 1.4);
    a *= df;
    if (a <= 0.008) discard;
  }

  vec3 preCol = min(celCol * a * (0.98 + 0.20 * vGlow), vec3(1.66));
  preCol = vfxFogPremul(preCol, a, uFog, uFogD, vDist);
  gl_FragColor = vec4(preCol, a);
}`;

/**
 * Create the shared instanced hand-drawn anime Flipbook VFX kit.
 * Draws 0 draw calls when idle, 1 instanced draw call per active clip sheet.
 */
export function createVfxFlipbook({
  fog = { colour: 0x09132c, density: 0.008 },
  maxInstances = 64,
  clips = FLIPBOOK_CLIPS,
  renderOrder = 9,
} = {}) {
  const object = new THREE.Group();
  object.name = 'vfx-flipbook';

  const fogCol = new THREE.Color(fog?.colour ?? 0x09132c);
  const uFog = { value: new THREE.Vector3(fogCol.r, fogCol.g, fogCol.b) };
  const uFogD = { value: fog?.density ?? 0.008 };
  const uDepthTex = { value: null };
  const uHasDepth = { value: 0.0 };
  const uNear = { value: 0.15 };
  const uFar = { value: 260.0 };
  const uRes = { value: new THREE.Vector2(800, 600) };

  const baseQuad = new THREE.PlaneGeometry(1, 1);
  const loader = new THREE.TextureLoader();
  const layers = new Map();
  const loadPromises = [];

  function register(name, spec) {
    if (layers.has(name)) return layers.get(name);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = baseQuad.index;
    geo.setAttribute('position', baseQuad.attributes.position);
    geo.setAttribute('uv', baseQuad.attributes.uv);

    const posArr = new Float32Array(maxInstances * 4);
    const axisArr = new Float32Array(maxInstances * 4);
    const stArr = new Float32Array(maxInstances * 4);
    const metaArr = new Float32Array(maxInstances * 4);

    const attrPos = new THREE.InstancedBufferAttribute(posArr, 4).setUsage(THREE.DynamicDrawUsage);
    const attrAxis = new THREE.InstancedBufferAttribute(axisArr, 4).setUsage(THREE.DynamicDrawUsage);
    const attrSt = new THREE.InstancedBufferAttribute(stArr, 4).setUsage(THREE.DynamicDrawUsage);
    const attrMeta = new THREE.InstancedBufferAttribute(metaArr, 4).setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute('iPos', attrPos);
    geo.setAttribute('iAxis', attrAxis);
    geo.setAttribute('iState', attrSt);
    geo.setAttribute('iMeta', attrMeta);
    geo.instanceCount = 0;

    // 1x1 transparent placeholder until texture finishes decoding (never throws or draws garbage)
    const fallbackTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    fallbackTex.needsUpdate = true;

    const uMap = { value: fallbackTex };
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap,
        uGrid: { value: new THREE.Vector2(spec.cols || 3, spec.rows || 3) },
        uFrames: { value: spec.frames || ((spec.cols || 3) * (spec.rows || 3)) },
        uFog,
        uFogD,
        uDepthTex,
        uHasDepth,
        uNear,
        uFar,
        uRes,
      },
      vertexShader: FLIPBOOK_VS,
      fragmentShader: FLIPBOOK_FS,
      side: THREE.DoubleSide,
      ...VFX_PREMUL_BLEND,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `vfx-flipbook-${name}`;
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    mesh.visible = false;
    object.add(mesh);

    const layer = {
      name,
      spec,
      geo,
      mat,
      mesh,
      uMap,
      fallbackTex,
      tex: null,
      loaded: false,
      items: [],
      posArr, axisArr, stArr, metaArr,
      attrPos, attrAxis, attrSt, attrMeta,
    };
    layers.set(name, layer);

    const p = new Promise((resolve) => {
      loader.load(
        spec.url,
        (tex) => {
          tex.flipY = true;
          tex.wrapS = THREE.ClampToEdgeWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.generateMipmaps = false;
          tex.colorSpace = THREE.NoColorSpace;
          tex.needsUpdate = true;
          layer.tex = tex;
          layer.loaded = true;
          uMap.value = tex;
          fallbackTex.dispose();
          resolve(layer);
        },
        undefined,
        () => resolve(layer),
      );
    });
    loadPromises.push(p);
    return layer;
  }

  for (const [name, spec] of Object.entries(clips)) {
    register(name, spec);
  }
  const ready = Promise.all(loadPromises).then(() => true);

  /**
   * Spawn one hand-drawn anime flipbook instance.
   * @param {'impact'|'flame'|'slash'|string} clipName
   * @param {number[]|THREE.Vector3} pos
   * @param {object} [opts]
   */
  function play(clipName, pos, opts = {}) {
    const layer = layers.get(clipName);
    if (!layer) return;
    if (layer.items.length >= maxInstances) layer.items.shift();

    const [x, y, z] = toVec3(pos);
    const [ax, ay, az] = normVec3(opts.dir || [0, 1, 0]);
    const size0 = opts.size ?? layer.spec.defaultSize ?? 2.2;
    const size1 = opts.size1 ?? (size0 * (opts.grow ?? 1.12));
    const palId = typeof opts.palette === 'number'
      ? opts.palette
      : (PAL_ID[opts.palette] ?? PAL_ID.solar);
    const orientKey = opts.orient ?? layer.spec.defaultOrient ?? 'billboard';

    layer.items.push({
      x, y, z,
      ax, ay, az,
      size0,
      size1,
      rot: opts.rot ?? 0,
      spin: opts.spin ?? 0,
      flipX: opts.flipX ? -1 : 1,
      palId,
      orientId: ORIENT_ID[orientKey] ?? 0,
      alpha: opts.alpha ?? 1.0,
      glow: opts.glow ?? 1.0,
      rimInk: opts.rimInk ?? 0.58,
      anchorY: opts.anchorY ?? layer.spec.anchorY ?? 0.0,
      delay: opts.delay ?? 0,
      life: Math.max(0.05, opts.life ?? layer.spec.defaultLife ?? 0.44),
      t: 0,
    });
  }

  function update(dt) {
    if (!dt || dt <= 0) return;
    for (const layer of layers.values()) {
      const items = layer.items;
      let count = 0;
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.t += dt;
        const age = it.t - it.delay;
        if (age < 0) continue;
        if (age >= it.life) { items.splice(i, 1); continue; }

        const u = clamp(age / it.life, 0, 0.9999);
        const sz = mix(it.size0, it.size1, easeOutQuad(u));
        const rot = it.rot + it.spin * age;
        // Hold full crisp opacity through all anime frames, only gentle end fade on last 12%
        const a = it.alpha * (1.0 - clamp((u - 0.88) / 0.12, 0, 1));

        const j = count * 4;
        layer.posArr[j] = it.x;
        layer.posArr[j + 1] = it.y;
        layer.posArr[j + 2] = it.z;
        layer.posArr[j + 3] = sz;

        layer.axisArr[j] = it.ax;
        layer.axisArr[j + 1] = it.ay;
        layer.axisArr[j + 2] = it.az;
        layer.axisArr[j + 3] = rot;

        layer.stArr[j] = a;
        layer.stArr[j + 1] = u;
        layer.stArr[j + 2] = it.palId;
        layer.stArr[j + 3] = it.orientId;

        layer.metaArr[j] = it.flipX;
        layer.metaArr[j + 1] = it.glow;
        layer.metaArr[j + 2] = it.rimInk;
        layer.metaArr[j + 3] = it.anchorY;
        count++;
      }

      layer.geo.instanceCount = count;
      layer.mesh.visible = count > 0 && layer.loaded;
      if (count > 0) {
        layer.attrPos.needsUpdate = true;
        layer.attrAxis.needsUpdate = true;
        layer.attrSt.needsUpdate = true;
        layer.attrMeta.needsUpdate = true;
      }
    }
  }

  function clear() {
    for (const layer of layers.values()) {
      layer.items.length = 0;
      layer.geo.instanceCount = 0;
      layer.mesh.visible = false;
    }
  }

  function setFog({ colour, density } = {}) {
    if (colour != null) {
      fogCol.set(colour);
      uFog.value.set(fogCol.r, fogCol.g, fogCol.b);
    }
    if (density != null) uFogD.value = density;
  }

  function setDepth(tex, near = 0.15, far = 260, w = 800, h = 600) {
    uDepthTex.value = tex || null;
    uHasDepth.value = tex ? 1.0 : 0.0;
    uNear.value = near;
    uFar.value = far;
    uRes.value.set(w, h);
  }

  /** Pre-compile flipbook shader + upload decoded WebP atlases to GPU (0 stutter on first cast). */
  function warm(renderer, targetScene = null, targetCam = null) {
    if (!renderer) return;
    const cam = targetCam || new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    if (!targetCam) { cam.position.set(0, 0, 5); cam.lookAt(0, 0, 0); }
    const prevVis = [];
    for (const layer of layers.values()) {
      if (layer.tex) renderer.initTexture(layer.tex);
      prevVis.push([layer, layer.mesh.visible, layer.geo.instanceCount]);
      layer.geo.instanceCount = 1;
      layer.mesh.visible = true;
    }
    renderer.compile(targetScene || object, cam);
    for (const [layer, vis, cnt] of prevVis) {
      layer.geo.instanceCount = cnt;
      layer.mesh.visible = vis;
    }
  }

  function dispose() {
    clear();
    baseQuad.dispose();
    for (const layer of layers.values()) {
      layer.geo.dispose();
      layer.mat.dispose();
      if (layer.tex) layer.tex.dispose();
      else layer.fallbackTex.dispose();
    }
    layers.clear();
  }

  return {
    object,
    ready,
    clips: Object.keys(clips),
    register,
    play,
    update,
    clear,
    setFog,
    setDepth,
    warm,
    dispose,
  };
}
