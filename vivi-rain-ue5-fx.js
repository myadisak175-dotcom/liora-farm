/* ==========================================================================
   vivi-rain-ue5-fx.js  —  UE5 VFX Remake of Vivi's Skyward Spear Rain (ปาหอกขึ้นฟ้า /
   ฝนหอก, spear-rain.js), built on 3 Dec 2026:
   "เอาท่าโจมตีคอมโบพื้นฐาน ท่าปาหอก กับปาหอกขึ้นฟ้า มาทำใหม่เป็น style ue5 ของเราค่ะ"

   One job: drop-in UE5 replacement for createSpearRainFx(), keeping her exact timings,
   66-spear full-charge rain, and first-in-first-out quivering Spear Graveyard (GRAVES)
   intact while upgrading every visual element to our UE5 VFX standard:
     - Skyward Overhand Hurl: supersonic 3D `airShear.cone` + `airShear.threads` +
       3D double-helix Soulercoaster ribbon spiraling up to the sky portal.
     - Grand UE5 Sky Seal: 3-layer counter-rotating HDR rune-star mandala with dark
       abyssal contrast backing, Fresnel-soft 3D volumetric god-ray cone, soft domain-
       warped cold cloud halo, and crackling dark-sleeved plasma bolts.
     - Raining Spears & Spear Graveyard: instanced ornate ice-silver spears
       (`assets/textures/lance-spear.webp`) + dark-backed HDR streaks + instanced 3D
       FBM-eroded aqua-ice splash crowns + Voronoi crystal-ember dissolution.
     - The Great Spear Climax: pre-impact `aftermath.fluid` suction, downward supersonic
       Mach cone, 3D FBM judgment pillar, `airShear.dome` + crossed `airShear.blade`s,
       `waves.energy` crown, physics-rolling `waves.smoke` frost-vapor vortex, and
       lingering `aftermath.fluid` + `aftermath.plasma` cold mist on the meadow!
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32, _internal as natureInternal } from './stylized-nature.js';
import { VIVI_UE5_PALETTE } from './vivi-combo-ue5-fx.js';

const { NOISE } = natureInternal;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const backOut = (t) => {
  const u = clamp(t, 0, 1) - 1;
  return 1 + 2.70158 * u * u * u + 1.70158 * u * u;
};

// Exact timings expected by spear-rain.js, spear-rain-sounds.js, and SKY_CAM!
export const SPEAR_RAIN = {
  rise: 0.46, open: 0.5, form: [0.8, 1.32], pop: 0.18, fall: 1.52,
  every: [0.045, 0.045, 0.045, 0.036], drop: 0.22,
  first: 1.0, hang: 0.5, linger: 0.25,
  great: { after: 0.26, form: 0.36, drop: 0.2 }, close: 0.6, end: 1.35,
  high: [6.6, 6.6, 6.6, 7.6], seal: [3.4, 3.8, 4.2, 6.0],
  radius: [2.6, 3.0, 3.4, 5.2], spears: [8, 11, 14, 66],
  grand: [1, 1, 1, 1.3],
};

export const GRAVES = {
  bury: 0.1, deeper: 0.07, lean: 0.26, quiver: 0.2, beats: 7, shock: 0.16,
  stand: 0.55, last: 1.6, gone: 0.45,
  sparks: 4, great: 14, mote: 0.1, cool: 0.16, hot: 0.18,
};

const T = SPEAR_RAIN;
const SPEAR_URL = new URL('./assets/textures/lance-spear.webp', import.meta.url).href;
const SPEAR_WIDE = 0.13;

// 3-Channel Procedural 1024x1024 Sky Seal Mandala (R: Outer Runes & Sub-Seals, G: 7-Star & Mid Runes, B: 12-Star Core)
function buildSealTexture(size = 1024) {
  const layers = [0, 1, 2].map(() => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return c;
  });
  const H = size / 2, U = H * 0.97, px = size / 1024;
  const pen = (i) => {
    const c = layers[i].getContext('2d');
    c.translate(H, H);
    c.strokeStyle = c.fillStyle = '#fff';
    c.lineJoin = 'round';
    c.lineCap = 'round';
    return c;
  };
  const ring = (c, r, w) => { c.lineWidth = w; c.beginPath(); c.arc(0, 0, r * U, 0, TAU); c.stroke(); };
  const star = (c, n, skip, r, w, turn = 0) => {
    c.lineWidth = w;
    c.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = turn + (i * skip * TAU) / n - Math.PI / 2;
      c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * U, Math.sin(a) * r * U);
    }
    c.stroke();
  };
  const rune = (c, r, w, h, n) => {
    const q = (i) => { const v = Math.sin(n * 127.1 + i * 311.7) * 43758.5453; return v - Math.floor(v); };
    const y0 = -r - h / 2, x0 = (q(1) - 0.5) * w * 0.4;
    c.beginPath();
    if (q(0) < 0.85) { c.moveTo(x0, y0); c.lineTo(x0, y0 + h); }
    const m = 1 + Math.floor(q(2) * 2.6);
    for (let j = 0; j < m; j++) {
      const ya = y0 + q(3 + j * 5) * h, sd = q(4 + j * 5) < 0.5 ? -1 : 1, reach = w * (0.28 + 0.24 * q(5 + j * 5));
      const yb = clamp(ya + (q(6 + j * 5) - 0.5) * h * 0.9, y0, y0 + h);
      c.moveTo(x0, ya); c.lineTo(x0 + sd * reach, yb);
      if (q(7 + j * 5) < 0.4) c.lineTo(x0, clamp(yb + (yb - ya), y0, y0 + h));
    }
    c.stroke();
  };
  const band = (c, r, tall, n, w, seed) => {
    c.lineWidth = w;
    for (let i = 0; i < n; i++) {
      c.save();
      c.rotate((i * TAU) / n);
      rune(c, r * U, ((TAU * r * U) / n) * 0.62, tall * U, seed + i);
      c.restore();
    }
  };

  let c = pen(0);
  ring(c, 0.992, 5.2 * px); ring(c, 0.955, 2.5 * px); ring(c, 0.842, 2.5 * px); ring(c, 0.815, 3.8 * px);
  band(c, 0.899, 0.07, 44, 2.8 * px, 11);
  for (let i = 0; i < 4; i++) {
    c.save();
    c.rotate((i * TAU) / 4 + 0.3);
    c.translate(0, -0.899 * U);
    c.globalCompositeOperation = 'destination-out';
    c.beginPath(); c.arc(0, 0, 0.078 * U, 0, TAU); c.fill();
    c.globalCompositeOperation = 'source-over';
    ring(c, 0.076, 3.4 * px); ring(c, 0.056, 2.2 * px); star(c, 6, 2, 0.052, 2.2 * px);
    c.restore();
  }

  c = pen(1);
  ring(c, 0.755, 3.4 * px); ring(c, 0.665, 2.4 * px);
  band(c, 0.71, 0.055, 34, 2.4 * px, 90);
  star(c, 7, 2, 0.66, 3.6 * px); star(c, 7, 3, 0.66, 2.4 * px, Math.PI / 7);
  ring(c, 0.455, 2.8 * px);

  c = pen(2);
  ring(c, 0.39, 2.8 * px); star(c, 12, 5, 0.388, 2.6 * px);
  ring(c, 0.225, 3.2 * px); ring(c, 0.145, 2.4 * px); star(c, 8, 3, 0.22, 2.2 * px);

  const out = document.createElement('canvas');
  out.width = out.height = size;
  const g = out.getContext('2d'), img = g.createImageData(size, size), d = img.data;
  const src = layers.map(l => l.getContext('2d').getImageData(0, 0, size, size).data);
  for (let i = 0; i < d.length; i += 4) {
    d[i] = src[0][i + 3]; d[i + 1] = src[1][i + 3]; d[i + 2] = src[2][i + 3]; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(out);
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// 3D Flared Splash Crown Geometry for Individual Spear Impacts (1 Instanced Draw!)
function buildSplashCrownGeometry(segU = 32, segV = 5) {
  const pos = [], uv = [], idx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 (ground base) -> 1 (flared crown lip)
    const r = 0.32 + 0.68 * Math.pow(v, 0.78);
    const y = Math.pow(v, 1.15);
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const a = u * TAU;
      const spike = 1.0 + 0.16 * v * Math.sin(a * 7.0);
      pos.push(Math.cos(a) * r, y * spike, Math.sin(a) * r);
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
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export function createViviRainUe5Fx({
  airShear = null,
  waves = null,
  aftermath = null,
  seed = 11,
} = {}) {
  const rng = mulberry32(seed);
  const object = new THREE.Group();
  object.name = 'vivi-rain-ue5-fx';
  object.renderOrder = 30;

  const uTime = { value: 0 };
  const uBoost = { value: 1.0 };
  const cCore  = new THREE.Color(VIVI_UE5_PALETTE.core);
  const cMid   = new THREE.Color(VIVI_UE5_PALETTE.mid);
  const cEdge  = new THREE.Color(VIVI_UE5_PALETTE.edge);
  const cAbyss = new THREE.Color(VIVI_UE5_PALETTE.abyss);
  const cGold  = new THREE.Color(VIVI_UE5_PALETTE.gold);

  const sharedU = {
    uT: uTime,
    uBoost,
    uCore:  { value: new THREE.Vector3(cCore.r, cCore.g, cCore.b) },
    uMid:   { value: new THREE.Vector3(cMid.r, cMid.g, cMid.b) },
    uEdge:  { value: new THREE.Vector3(cEdge.r, cEdge.g, cEdge.b) },
    uAbyss: { value: new THREE.Vector3(cAbyss.r, cAbyss.g, cAbyss.b) },
    uGold:  { value: new THREE.Vector3(cGold.r, cGold.g, cGold.b) },
  };

  const disposables = [];
  const mark = (x) => { disposables.push(x); return x; };

  function instanced(base, count, spec) {
    const geo = mark(new THREE.InstancedBufferGeometry());
    geo.index = base.index;
    for (const k of Object.keys(base.attributes)) geo.setAttribute(k, base.attributes[k]);
    const a = {};
    for (const [name, sz] of Object.entries(spec)) {
      a[name] = new THREE.InstancedBufferAttribute(new Float32Array(count * sz), sz).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a[name]);
    }
    geo.instanceCount = count;
    return {
      geo, a, count, next: 0,
      take() {
        const i = this.next;
        this.next = (i + 1) % count;
        for (const k in a) a[k].needsUpdate = true;
        return i;
      },
    };
  }

  // ==========================================================================
  // 1) Instanced Spears & Falling Dark-Backed HDR Streaks
  // ==========================================================================
  const spearLoaded = { value: 0 };
  const spearTex = mark(new THREE.TextureLoader().load(SPEAR_URL, () => { spearLoaded.value = 1; }));
  spearTex.premultiplyAlpha = true;
  spearTex.anisotropy = 4;

  const stripGeo = mark(new THREE.PlaneGeometry(1, 2).translate(0.5, 0, 0));
  const ALONG_VS = /* glsl */`
    attribute vec3 aTip, aDir;
    attribute vec4 aShape;
    attribute vec2 aGone;
    varying vec2 vUv;
    varying float vK, vHot;
    varying vec3 vGone;
    void main() {
      if (aShape.z <= 0.002 || aShape.x <= 0.005) {
        gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
        return;
      }
      vUv = position.xy;
      vGone = vec3(aGone, aShape.x);
      vec3 p = aTip - aDir * aShape.x * (1.0 - position.x);
      vec3 side = cross(aDir, cameraPosition - p);
      side *= inversesqrt(max(dot(side, side), 1e-8));
      p += side * position.y * aShape.y;
      vK = aShape.z;
      vHot = aShape.w;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`;

  const MAX_SPEARS = 84, MAX_STREAKS = 28;
  const spears = instanced(stripGeo, MAX_SPEARS, { aTip: 3, aDir: 3, aShape: 4, aGone: 2 });
  const spearMesh = new THREE.Mesh(
    spears.geo,
    mark(new THREE.ShaderMaterial({
      uniforms: { ...sharedU, uMap: { value: spearTex }, uHas: spearLoaded },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: ALONG_VS,
      fragmentShader: /* glsl */`
        ${NOISE}
        uniform sampler2D uMap;
        uniform float uT, uHas, uBoost;
        uniform vec3 uCore, uMid, uEdge, uAbyss, uGold;
        varying vec2 vUv;
        varying float vK, vHot;
        varying vec3 vGone;
        void main() {
          float x = vUv.x, y = abs(vUv.y);
          // Voronoi/FBM crystal-ember dissolution from tail (x=0) down to buried tip (x=1)!
          float cell = fract(sin(dot(floor(vec2(x, vUv.y * 0.14) * vGone.z * 14.0) + vGone.y * 61.0, vec2(127.1, 311.7))) * 43758.5453);
          float n = noise2(vec2(x * 8.0 + vGone.y * 7.0, vUv.y * 3.0 - uT * 5.0));
          float left = x + (cell * 0.65 + n * 0.35 - 0.5) * 0.36 - (vGone.x * 1.36 - 0.18);
          if (left < 0.0) discard;
          float emberEdge = (1.0 - smoothstep(0.0, 0.085, left)) * step(0.001, vGone.x);

          float shaft = (1.0 - smoothstep(0.04, 0.09, y)) * step(0.03, x) * step(x, 0.80);
          float head = (1.0 - smoothstep(-0.03, 0.035, y - 0.44 * (1.0 - (x - 0.73) / 0.27))) * step(0.73, x);
          float m = max(shaft, head);
          vec4 pic = mix(vec4(mix(uMid, uCore, 0.65) * m, m), texture2D(uMap, vec2(x, 0.5 + 0.5 * vUv.y)), uHas);

          float ends = smoothstep(0.0, 0.08, x) * smoothstep(0.0, 0.05, 1.0 - x);
          float flame = exp(-y * 4.5) * ends;
          float darkAura = exp(-y * 2.2) * ends * 0.42 * (1.0 - pic.a);

          vec3 spearCol = mix(pic.rgb * 1.22, uCore * pic.a * 2.05, 0.42 * vHot);
          spearCol += mix(uEdge, uMid, 0.65) * (flame * (0.25 + 0.85 * vHot) * 1.35) * (1.0 - pic.a);
          spearCol = mix(spearCol, mix(uGold, uCore, 0.55) * (pic.a * 2.4), emberEdge * 0.92);

          vec3 col = uAbyss * darkAura + spearCol * uBoost;
          float a = clamp((pic.a * 0.90 + darkAura) * vK, 0.0, 0.95);
          if (a <= 0.004 && length(col) <= 0.005) discard;
          gl_FragColor = vec4(col * vK, a);
        }`,
    })),
  );
  spearMesh.frustumCulled = false;
  spearMesh.visible = false;
  spearMesh.renderOrder = 35;
  object.add(spearMesh);

  const streaks = instanced(stripGeo, MAX_STREAKS, { aTip: 3, aDir: 3, aShape: 4, aGone: 2 });
  const streakMesh = new THREE.Mesh(
    streaks.geo,
    mark(new THREE.ShaderMaterial({
      uniforms: sharedU,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: ALONG_VS,
      fragmentShader: /* glsl */`
        uniform float uBoost;
        uniform vec3 uCore, uMid, uEdge, uAbyss;
        varying vec2 vUv;
        varying float vK;
        void main() {
          float x = vUv.x, y = abs(vUv.y);
          float w = 0.06 + 0.94 * x * x;
          float outer = (1.0 - smoothstep(w * 0.55, w, y)) * smoothstep(0.0, 0.35, x);
          float heart = (1.0 - smoothstep(0.0, w * 0.32, y)) * smoothstep(0.08, 0.55, x);
          if (outer <= 0.005) discard;
          vec3 hdr = mix(uEdge * 1.15, uMid * 1.55, x) * outer + uCore * (heart * 2.1 * uBoost);
          vec3 col = uAbyss * (outer * 0.45 * (1.0 - heart)) + hdr;
          gl_FragColor = vec4(col * vK, clamp(outer * 0.48 * (1.0 - heart * 0.65) * vK, 0.0, 0.75));
        }`,
    })),
  );
  streakMesh.frustumCulled = false;
  streakMesh.visible = false;
  streakMesh.renderOrder = 34;
  object.add(streakMesh);

  // ==========================================================================
  // 2) Grand UE5 Sky Seal + 3D Volumetric God-Ray Cone + Soft Cloud Halo + Bolts
  // ==========================================================================
  const sealMap = mark(buildSealTexture(1024));
  const sealPlaneGeo = mark(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2));
  const sealMat = mark(new THREE.ShaderMaterial({
    uniforms: { ...sharedU, uMap: { value: sealMap }, uWash: { value: 0 }, uFade: { value: 1 }, uFlash: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 vP; void main() { vP = (uv - 0.5) * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform sampler2D uMap;
      uniform vec3 uCore, uMid, uEdge, uAbyss, uGold;
      uniform float uT, uBoost, uWash, uFade, uFlash;
      varying vec2 vP;
      vec2 turned(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y) * 0.5 + 0.5; }
      void main() {
        float r = length(vP);
        if (r > 1.22) discard;
        float ang = atan(vP.y, abs(vP.x) < 1e-6 ? 1e-6 : vP.x);
        float within = 1.0 - smoothstep(0.975, 1.0, r);

        // Soft domain-warped cold cloud halo under & around the sky seal!
        float cw1 = noise2(vP * 2.6 + vec2(uT * 0.25, -uT * 0.18));
        float cw2 = noise2(vP * 5.2 - vec2(cw1 * 1.4, uT * 0.35));
        float cloud = smoothstep(0.28, 0.85, cw1 * 0.6 + cw2 * 0.4) * (1.0 - smoothstep(0.65, 1.20, r)) * uFade;

        vec2 q1 = turned(vP, uT * 0.11), q2 = turned(vP, -uT * 0.19), q3 = turned(vP, uT * 0.45);
        vec3 smp = texture2D(uMap, q1).rgb * vec3(1.0, 0.0, 0.0)
                 + texture2D(uMap, q2).rgb * vec3(0.0, 1.0, 0.0)
                 + texture2D(uMap, q3).rgb * vec3(0.0, 0.0, 1.0);
        float lines = clamp(smp.r + smp.g + smp.b, 0.0, 1.0);
        float goldPart = clamp(smp.b * 0.85 + smp.g * 0.25, 0.0, 1.0);

        float erode = smoothstep(0.0, 0.22, noise2(vec2(ang * 3.5, r * 6.5 - uT * 0.9)) - (1.0 - uFade) * 1.2 + 0.2 * uFade);
        lines *= within * erode;
        float rimGlow = (exp(-abs(r - 0.96) * 12.0) + exp(-abs(r - 0.68) * 14.0) * 0.6 + exp(-r * 3.8) * 0.55) * within * erode;

        float rays = 0.5 + 0.5 * sin(ang * 24.0 + 2.0 * sin(ang * 6.0 + uT * 0.8));
        float wash = within * uWash * (0.45 + 0.55 * rays) * erode;
        float abyss = (cloud * 0.52 + within * 0.38 * erode) * uFade;

        vec3 runeTint = mix(uMid * 1.45, uGold * 1.65, goldPart);
        vec3 hdr = mix(runeTint, uCore * 2.15, 0.55 + 0.45 * uFlash) * lines
                 + mix(uEdge, uMid, 0.6) * (rimGlow * (1.05 + 0.7 * uFlash))
                 + uCore * (wash * 1.55);
        vec3 col = mix(uAbyss, uEdge * 0.35, cw2 * 0.4) * abyss + hdr * uBoost;
        float a = clamp(abyss + lines * 0.45 + wash * 0.4, 0.0, 0.88);
        if (a <= 0.004 && length(col) <= 0.005) discard;
        gl_FragColor = vec4(col, a);
      }`,
  }));
  const sealMesh = new THREE.Mesh(sealPlaneGeo, sealMat);
  sealMesh.frustumCulled = false;
  sealMesh.visible = false;
  sealMesh.renderOrder = 31;
  object.add(sealMesh);

  // Volumetric 3D God-Ray Funnel Cone hanging beneath the Sky Seal + Great Spear Judgment Pillar!
  const coneGeo = mark(new THREE.CylinderGeometry(1.0, 1.28, 1.0, 36, 1, true));
  coneGeo.translate(0, -0.5, 0); // top at y=0 (seal), flaring gently down to y=-1!
  const godRayMat = mark(new THREE.ShaderMaterial({
    uniforms: { ...sharedU, uK: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vN, vV;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vUv = uv;
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform float uT, uK, uBoost;
      uniform vec3 uCore, uMid, uEdge, uGold;
      varying vec2 vUv;
      varying vec3 vN, vV;
      void main() {
        // vUv.y: 1 at seal top -> 0 at bottom fade
        float fres = pow(max(1e-4, abs(dot(normalize(vN), normalize(vV)))), 1.35);
        float ang = vUv.x * 6.2831853;
        float shaft1 = 0.5 + 0.5 * sin(ang * 11.0 + uT * 1.6);
        float shaft2 = noise2(vec2(vUv.x * 14.0 - uT * 0.4, vUv.y * 3.5 + uT * 2.2));
        float rays = pow(shaft1 * 0.55 + shaft2 * 0.45, 2.2);
        float vert = smoothstep(0.0, 0.55, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
        float val = fres * rays * vert * uK * 0.34;
        if (val <= 0.003) discard;
        vec3 col = mix(uEdge, mix(uMid, uGold, 0.22), rays) * 1.25 + uCore * (rays * 0.45);
        gl_FragColor = vec4(col * val * uBoost, clamp(val, 0.0, 1.0));
      }`,
  }));
  const godRayMesh = new THREE.Mesh(coneGeo, godRayMat);
  godRayMesh.frustumCulled = false;
  godRayMesh.visible = false;
  godRayMesh.renderOrder = 30;
  object.add(godRayMesh);

  // Great Spear 3D Impact Pillar (brief blazing vertical column on climax touchdown!)
  const pillarGeo = mark(new THREE.CylinderGeometry(0.45, 0.95, 1.0, 28, 1, true));
  pillarGeo.translate(0, 0.5, 0);
  const pillarMat = mark(new THREE.ShaderMaterial({
    uniforms: { ...sharedU, uK: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vN, vV;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vUv = uv;
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      ${NOISE}
      uniform float uT, uK, uBoost;
      uniform vec3 uCore, uMid, uGold;
      varying vec2 vUv;
      varying vec3 vN, vV;
      void main() {
        float fres = pow(max(1e-4, abs(dot(normalize(vN), normalize(vV)))), 1.6);
        float n = noise2(vec2(vUv.x * 9.0, vUv.y * 4.5 - uT * 16.0));
        float vert = (1.0 - smoothstep(0.35, 1.0, vUv.y)) * smoothstep(0.0, 0.06, vUv.y);
        float val = fres * (0.45 + 0.75 * n) * vert * uK;
        if (val <= 0.004) discard;
        vec3 col = mix(uMid * 1.4, uCore * 2.2, smoothstep(0.35, 0.85, n)) + uGold * (0.35 * vert);
        gl_FragColor = vec4(col * val * uBoost, clamp(val, 0.0, 1.0));
      }`,
  }));
  const pillarMesh = new THREE.Mesh(pillarGeo, pillarMat);
  pillarMesh.frustumCulled = false;
  pillarMesh.visible = false;
  pillarMesh.renderOrder = 36;
  object.add(pillarMesh);
  let pillarAge = 99, pillarLife = 0.42;

  // ==========================================================================
  // 3) Skyward Launch Double-Helix Ribbons & Seal Crackling Lightning Arcs
  // ==========================================================================
  function makeDynamicStrip(pts, isBolt = false, isGold = false) {
    const g = mark(new THREE.BufferGeometry());
    const p = new Float32Array(pts * 6);
    const u = new Float32Array(pts * 4);
    const ix = [];
    for (let i = 0; i < pts; i++) { u[i * 4] = u[i * 4 + 2] = i / (pts - 1); u[i * 4 + 1] = -1; u[i * 4 + 3] = 1; }
    for (let i = 0; i < pts - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
    g.setIndex(ix);
    const mt = mark(new THREE.ShaderMaterial({
      uniforms: { ...sharedU, uK: { value: 1 }, uBolt: { value: isBolt ? 1 : 0 }, uGoldTint: { value: isGold ? 1 : 0 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        ${NOISE}
        uniform float uT, uK, uBoost, uBolt, uGoldTint;
        uniform vec3 uCore, uMid, uEdge, uAbyss, uGold;
        varying vec2 vUv;
        void main() {
          float y = abs(vUv.y);
          float ends = smoothstep(0.0, 0.08, vUv.x) * smoothstep(0.0, 0.22, 1.0 - vUv.x);
          float n = uBolt > 0.5 ? 0.85 : noise2(vec2(vUv.x * 10.0 - uT * 16.0, vUv.y * 3.0));
          float outer = (1.0 - smoothstep(0.45, 0.98, y)) * ends * uK;
          float spine = (uBolt > 0.5 ? (1.0 - smoothstep(0.0, 0.36, y)) : exp(-y * 4.2) * (0.7 + 0.4 * n)) * ends * uK;
          if (outer <= 0.005) discard;
          vec3 tint = uGoldTint > 0.5 ? uGold : uMid;
          vec3 hdr = mix(uEdge * 1.15, tint * 1.55, 0.65) * outer + uCore * (spine * 2.2 * uBoost);
          vec3 col = uAbyss * (outer * 0.48 * (1.0 - spine)) + hdr;
          gl_FragColor = vec4(col, clamp(outer * 0.48 * (1.0 - spine * 0.65), 0.0, 0.78));
        }`,
    }));
    const m = new THREE.Mesh(g, mt);
    m.frustumCulled = false;
    m.visible = false;
    m.renderOrder = isBolt ? 33 : 32;
    object.add(m);
    return { mesh: m, geo: g, mat: mt };
  }

  const HELIX_PTS = 56;
  const helixStrands = [
    { ...makeDynamicStrip(HELIX_PTS, false, false), phase: 0, r: 0.48, w: 0.22 },
    { ...makeDynamicStrip(HELIX_PTS, false, true),  phase: Math.PI, r: 0.36, w: 0.13 },
  ];
  const TWIRL_PTS = 24;
  const twirlStrip = makeDynamicStrip(TWIRL_PTS, false, false);
  const twirlPts = [];

  const BOLT_N = 6, BOLT_PTS = 15;
  const bolts = Array.from({ length: BOLT_N }, (_, idx) => ({
    ...makeDynamicStrip(BOLT_PTS, true, idx % 3 === 0),
    pts: new Float32Array(BOLT_PTS * 3),
    age: 1, life: 0.18, wide: 0.06,
    from: new THREE.Vector3(), to: new THREE.Vector3(), bent: false,
  }));

  // ==========================================================================
  // 4) Instanced 3D FBM Aqua-Ice Splash Crowns (Spear Landings, 1 Draw!)
  // ==========================================================================
  const MAX_CROWNS = 36;
  const baseCrownGeo = mark(buildSplashCrownGeometry(32, 5));
  const crowns = instanced(baseCrownGeo, MAX_CROWNS, { aTrs: 4, aLife: 4 }); // aTrs: xyz, radius; aLife: u, height, spin, seed
  const crownMesh = new THREE.Mesh(
    crowns.geo,
    mark(new THREE.ShaderMaterial({
      uniforms: sharedU,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */`
        attribute vec4 aTrs, aLife;
        varying vec2 vUv;
        varying float vU, vSeed;
        void main() {
          if (aTrs.w <= 0.005 || aLife.x >= 1.0) {
            gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
            return;
          }
          float ca = cos(aLife.z), sa = sin(aLife.z);
          vec3 lp = vec3(
            (position.x * ca - position.z * sa) * aTrs.w,
            position.y * aLife.y,
            (position.x * sa + position.z * ca) * aTrs.w
          );
          vUv = uv;
          vU = aLife.x;
          vSeed = aLife.w;
          gl_Position = projectionMatrix * viewMatrix * vec4(aTrs.xyz + lp, 1.0);
        }`,
      fragmentShader: /* glsl */`
        ${NOISE}
        uniform float uT, uBoost;
        uniform vec3 uCore, uMid, uEdge, uAbyss;
        varying vec2 vUv;
        varying float vU, vSeed;
        void main() {
          float n1 = noise2(vec2(vUv.x * 9.0 + vSeed * 5.0, vUv.y * 4.5 - uT * 10.0));
          float n2 = noise2(vec2(vUv.x * 18.0 - vSeed * 3.0, vUv.y * 9.0 - uT * 15.0));
          float f = n1 * 0.62 + n2 * 0.38;
          float jagged = 0.42 + 0.52 * f;
          float mask = (1.0 - smoothstep(jagged - 0.12, jagged + 0.08, vUv.y)) * smoothstep(0.0, 0.12, vUv.y);
          float erode = smoothstep(vU * 0.72, vU * 0.72 + 0.25, f + (1.0 - vUv.y) * 0.35);
          float outer = mask * erode * (1.0 - vU * vU);
          if (outer <= 0.008) discard;
          float lip = smoothstep(jagged - 0.22, jagged, vUv.y) * outer;
          vec3 hdr = mix(uEdge * 1.15, uMid * 1.55, vUv.y) * outer + uCore * (lip * 2.0 * uBoost);
          vec3 col = uAbyss * (outer * 0.45 * (1.0 - lip)) + hdr;
          gl_FragColor = vec4(col, clamp(outer * 0.48 * (1.0 - lip * 0.6), 0.0, 0.75));
        }`,
    })),
  );
  crownMesh.frustumCulled = false;
  crownMesh.visible = false;
  crownMesh.renderOrder = 33;
  object.add(crownMesh);
  const crownPool = [];
  function spawnSplashCrown(at, radius, height, life = 0.38) {
    if (crownPool.length >= MAX_CROWNS) crownPool.shift();
    crownPool.push({ x: at.x, y: at.y + 0.03, z: at.z, r0: radius * 0.28, r1: radius, h: height, t: 0, life, spin: rng() * TAU, spinVel: (rng() < 0.5 ? -1 : 1) * 3.2, seed: rng() });
  }

  // ==========================================================================
  // 5) Instanced Sparks, Droplets & Starburst Flares
  // ==========================================================================
  const quadGeo = mark(new THREE.PlaneGeometry(2, 2));
  const bits = instanced(quadGeo, 420, { aAt: 3, aVel: 3, aData: 4, aKind: 1 });
  for (let i = 0; i < bits.count; i++) bits.a.aData.setXYZW(i, -1000, 1, 0, 0);
  const bitMesh = new THREE.Mesh(
    bits.geo,
    mark(new THREE.ShaderMaterial({
      uniforms: sharedU,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute vec3 aAt, aVel;
        attribute vec4 aData;
        attribute float aKind;
        uniform float uT;
        varying vec2 vP;
        varying float vKind;
        void main() {
          float age = uT - aData.x, u = age / max(1e-3, aData.y);
          if (age < 0.0 || u >= 1.0 || aData.z <= 0.001) {
            gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
            return;
          }
          float drop = 1.0 - step(0.5, aKind);
          float slow = (1.0 - exp(-2.6 * age)) / 2.6;
          vec3 p = aAt + aVel * mix(slow, age, drop) - vec3(0.0, (4.9 * drop + 0.22 * (1.0 - drop)) * age * age, 0.0);
          float twinkle = mix(1.0, 0.65 + 0.35 * sin(uT * 19.0 + aData.w * 60.0), step(0.5, aKind));
          float s = aData.z * smoothstep(0.0, 0.09, u) * pow(max(1e-4, 1.0 - u), mix(0.65, 0.38, drop)) * twinkle;
          vP = position.xy;
          vKind = aKind;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          mv.xy += position.xy * s;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform float uBoost;
        uniform vec3 uCore, uMid, uEdge, uGold;
        varying vec2 vP;
        varying float vKind;
        void main() {
          float r = length(vP);
          if (r > 1.05) discard;
          vec3 col;
          float val;
          if (vKind < 0.5) {
            // 0 = Glossy Aqua-Ice Droplet
            float body = 1.0 - smoothstep(0.55, 0.92, r);
            float glint = 1.0 - smoothstep(0.0, 0.28, length(vP - vec2(-0.22, 0.26)));
            val = body;
            col = mix(uEdge * 1.15, uMid * 1.5, body) + uCore * (glint * 1.8);
          } else if (vKind < 1.5) {
            // 1 = 4-Pointed Aqua-Ice Star Sparkle
            vec2 q = abs(vP);
            float star = max(0.0, 1.0 - (q.x * q.y * 32.0 + (q.x + q.y) * 0.94));
            float heart = 1.0 - smoothstep(0.0, 0.22, r);
            val = clamp(star + heart, 0.0, 1.0);
            col = mix(uMid * 1.35, uCore * 2.0, clamp(heart + star * 0.65, 0.0, 1.0));
          } else {
            // 2 = Celestial Gold Star Sparkle
            vec2 q = abs(vP);
            float star = max(0.0, 1.0 - (q.x * q.y * 30.0 + (q.x + q.y) * 0.92));
            float heart = 1.0 - smoothstep(0.0, 0.22, r);
            val = clamp(star + heart, 0.0, 1.0);
            col = mix(uGold * 1.45, uCore * 2.0, heart * 0.8);
          }
          if (val <= 0.008) discard;
          gl_FragColor = vec4(col * val * uBoost, clamp(val, 0.0, 1.0));
        }`,
    })),
  );
  bitMesh.frustumCulled = false;
  bitMesh.renderOrder = 36;
  object.add(bitMesh);

  const flares = instanced(quadGeo, 32, { aAt: 3, aData: 4, aKind: 1 });
  for (let i = 0; i < flares.count; i++) flares.a.aData.setXYZW(i, -1000, 1, 0, 0);
  const flareMesh = new THREE.Mesh(
    flares.geo,
    mark(new THREE.ShaderMaterial({
      uniforms: sharedU,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute vec3 aAt;
        attribute vec4 aData;
        attribute float aKind;
        uniform float uT;
        varying vec2 vP;
        varying float vU, vKind, vSeed;
        void main() {
          float age = uT - aData.x, u = age / max(1e-3, aData.y);
          if (age < 0.0 || u >= 1.0) {
            gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
            return;
          }
          vP = position.xy;
          vU = clamp(u, 0.0, 1.0);
          vKind = aKind;
          vSeed = aData.w;
          vec4 mv = viewMatrix * vec4(aAt, 1.0);
          mv.xy += position.xy * aData.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform float uBoost;
        uniform vec3 uCore, uMid, uGold;
        varying vec2 vP;
        varying float vU, vKind, vSeed;
        float hash1(float n) { return fract(sin(n * 78.233 + 4.7) * 43758.5453); }
        void main() {
          float r = length(vP);
          if (r > 1.05) discard;
          float ang = atan(vP.y, abs(vP.x) < 1e-6 ? 1e-6 : vP.x);
          float go = 1.0 - pow(1.0 - vU, 3.0), left = 1.0 - vU;
          vec3 col;
          float val;
          if (vKind < 0.5) {
            vec2 q = abs(vP);
            float beat = sin(3.14159 * sqrt(vU));
            float star = max(0.0, 1.0 - (q.x * q.y * 65.0 + (q.x + q.y) * 0.95) / max(0.08, beat));
            float heart = 1.0 - smoothstep(0.0, 0.16 * beat + 0.01, r);
            float halo = pow(max(1e-4, 1.0 - r / 0.5), 2.2) * beat * 0.35;
            val = clamp(star + heart + halo, 0.0, 1.0);
            col = mix(mix(uMid, uGold, 0.35) * 1.4, uCore * 2.1, clamp(heart + star * 0.65, 0.0, 1.0));
          } else {
            // 16-needle anime/UE5 starburst on Great Spear touchdown!
            float n = 16.0, f = ang / 6.2831853 * n + vSeed, id = floor(f), x = fract(f) - 0.5;
            float len = (0.36 + 0.64 * hash1(id + vSeed * 3.0)) * (0.3 + 0.7 * go);
            float wide = (0.014 + 0.032 * hash1(id * 2.7 + vSeed)) * left;
            float across = abs(x) * 6.2831853 / n * r;
            float needle = (1.0 - smoothstep(0.72, 1.0, across / max(wide * max(0.02, 1.0 - r / max(0.05, len)), 1e-4))) * step(r, len) * step(0.05, r);
            float heart = 1.0 - smoothstep(0.0, 0.12 * left + 0.01, r);
            val = clamp(needle + heart, 0.0, 1.0);
            col = mix(uGold * 1.4, uCore * 2.3, 0.75);
          }
          if (val <= 0.005) discard;
          gl_FragColor = vec4(col * val * uBoost, clamp(val, 0.0, 1.0));
        }`,
    })),
  );
  flareMesh.frustumCulled = false;
  flareMesh.renderOrder = 37;
  object.add(flareMesh);

  function emitBit(at, vx, vy, vz, life, size, kind) {
    const i = bits.take();
    bits.a.aAt.setXYZ(i, at.x, at.y, at.z);
    bits.a.aVel.setXYZ(i, vx, vy, vz);
    bits.a.aData.setXYZW(i, uTime.value, life, size, rng());
    bits.a.aKind.setX(i, kind);
  }
  function emitFlare(at, size, life, kind) {
    const i = flares.take();
    flares.a.aAt.setXYZ(i, at.x, at.y, at.z);
    flares.a.aData.setXYZW(i, uTime.value, life, size, rng());
    flares.a.aKind.setX(i, kind);
  }
  function scatterBits(at, n, speed, size, kind) {
    for (let j = 0; j < n; j++) {
      const a = rng() * TAU, out = 0.35 + 0.65 * rng(), rise = kind ? (rng() - 0.3) * 0.8 : 0.7 + 0.9 * rng();
      const k = kind === -1 ? (j % 3 === 0 ? 2 : (j % 2 === 0 ? 1 : 0)) : kind;
      emitBit(at, Math.cos(a) * out * speed, rise * speed, Math.sin(a) * out * speed, k ? 0.5 + 0.55 * rng() : 0.42 + 0.38 * rng(), size * (0.65 + 0.75 * rng()), k);
    }
  }

  // ==========================================================================
  // State & Trajectory Helpers
  // ==========================================================================
  const v = new THREE.Vector3(), w = new THREE.Vector3(), tan = new THREE.Vector3(), toCam = new THREE.Vector3(), side = new THREE.Vector3();
  const cast = {
    t: -1, k: 1, level: 0, R: 1, sealR: 1,
    from: new THREE.Vector3(), mid: new THREE.Vector3(), portal: new THREE.Vector3(), centre: new THREE.Vector3(),
    right: new THREE.Vector3(1, 0, 0), long: 1, heading: 0,
    strikes: [], great: null, all: [], last: 0, close: 0, end: 0,
    bolt: 0, dust: 0, glow: 0, flash: 0, shed: 0, ground: null,
    suctionDone: false, greatConeDone: false, lastShearRain: -1,
  };
  const held = { on: false, tip: new THREE.Vector3(), dir: new THREE.Vector3(), long: 1, there: 1 };
  const stuck = [];
  let mote = 0, nSpear = 0, nStreak = 0;

  function wayAt(u, out) {
    const a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
    return out.set(
      cast.from.x * a + cast.mid.x * b + cast.portal.x * c,
      cast.from.y * a + cast.mid.y * b + cast.portal.y * c,
      cast.from.z * a + cast.mid.z * b + cast.portal.z * c,
    );
  }
  function wayDir(u, out) {
    return out.set(
      (cast.mid.x - cast.from.x) * (1 - u) + (cast.portal.x - cast.mid.x) * u,
      (cast.mid.y - cast.from.y) * (1 - u) + (cast.portal.y - cast.mid.y) * u,
      (cast.mid.z - cast.from.z) * (1 - u) + (cast.portal.z - cast.mid.z) * u,
    ).normalize();
  }
  const RISE_EASE = 1.5;
  const upAt = (t) => 1 - Math.pow(1 - clamp(t / T.rise, 0, 1), RISE_EASE);

  function spearAt(tip, dir, long, there, hot, gone = 0, own = 0) {
    if (nSpear >= MAX_SPEARS || there <= 0.001) return;
    spears.a.aTip.setXYZ(nSpear, tip.x, tip.y, tip.z);
    spears.a.aDir.setXYZ(nSpear, dir.x, dir.y, dir.z);
    spears.a.aShape.setXYZW(nSpear, long, long * SPEAR_WIDE, there, hot);
    spears.a.aGone.setXY(nSpear, gone, own);
    nSpear++;
  }
  function streakAt(tip, dir, long, wide, there) {
    if (nStreak >= MAX_STREAKS || there <= 0.001 || long <= 0.001) return;
    streaks.a.aTip.setXYZ(nStreak, tip.x, tip.y, tip.z);
    streaks.a.aDir.setXYZ(nStreak, dir.x, dir.y, dir.z);
    streaks.a.aShape.setXYZW(nStreak, long, wide, there, 1);
    nStreak++;
  }

  function standSpear(s, until) {
    if (stuck.length >= 52) stuck.shift();
    const g = {
      land: s.land.clone(), fell: s.dir.clone(), rest: new THREE.Vector3(), out: new THREE.Vector3(),
      long: s.long, great: s.great, age: 0, until, shed: 0, own: rng(),
      bury: s.great ? 0.18 : GRAVES.bury + GRAVES.deeper * rng(), shook: -1, shock: 0,
    };
    const lean = s.great ? 0 : GRAVES.lean * Math.sqrt(rng()), a = rng() * TAU;
    g.rest.set(s.dir.x + Math.cos(a) * Math.tan(lean), s.dir.y, s.dir.z + Math.sin(a) * Math.tan(lean)).normalize();
    g.out.set(s.land.x - cast.centre.x, 0, s.land.z - cast.centre.z);
    g.far = g.out.length();
    if (g.far > 1e-3) g.out.multiplyScalar(1 / g.far);
    stuck.push(g);
  }
  function shakeGraveyard(reach) {
    for (const g of stuck) {
      if (!g.great) {
        g.shook = 0;
        g.shock = GRAVES.shock * Math.max(0.25, 1 - g.far / Math.max(reach, 1e-3));
      }
    }
  }

  function boltNew(b, big) {
    const k = cast.k, a = rng() * TAU, far = cast.sealR * (0.52 + 0.85 * rng()) * (big ? 1.2 : 1);
    b.from.copy(cast.portal); b.from.y -= 0.08 * k;
    b.to.set(cast.portal.x + Math.cos(a) * far, cast.portal.y - (0.25 + 1.6 * rng()) * k, cast.portal.z + Math.sin(a) * far);
    b.age = 0; b.life = 0.17 * (0.8 + 0.6 * rng()); b.wide = (0.04 + 0.035 * rng()) * k * (big ? 1.55 : 1); b.bent = false;
    boltBend(b);
  }
  function boltBend(b) {
    const len = b.from.distanceTo(b.to);
    let ox = 0, oy = 0, oz = 0;
    for (let i = 0; i < BOLT_PTS; i++) {
      const u = i / (BOLT_PTS - 1), sway = Math.sin(Math.PI * u) * len * 0.12;
      ox += (rng() - 0.5) * sway; oy += (rng() - 0.5) * sway * 0.7; oz += (rng() - 0.5) * sway;
      const hold = Math.sin(Math.PI * u);
      b.pts[i * 3] = b.from.x + (b.to.x - b.from.x) * u + ox * hold;
      b.pts[i * 3 + 1] = b.from.y + (b.to.y - b.from.y) * u + oy * hold;
      b.pts[i * 3 + 2] = b.from.z + (b.to.z - b.from.z) * u + oz * hold;
    }
  }

  function layCameraStrip(geo, count, ptAt, widthAt, camera) {
    const pos = geo.attributes.position;
    for (let i = 0; i < count; i++) {
      ptAt(i, v);
      ptAt(Math.max(0, i - 1), w);
      ptAt(Math.min(count - 1, i + 1), tan);
      tan.sub(w);
      if (tan.lengthSq() < 1e-8) tan.set(0, 1, 0);
      toCam.subVectors(camera.position, v);
      side.crossVectors(tan, toCam);
      const sl = side.length();
      const hw = sl > 1e-6 ? widthAt(i) / sl : 0;
      pos.setXYZ(i * 2, v.x - side.x * hw, v.y - side.y * hw, v.z - side.z * hw);
      pos.setXYZ(i * 2 + 1, v.x + side.x * hw, v.y + side.y * hw, v.z + side.z * hw);
    }
    pos.needsUpdate = true;
  }

  // Spear Impact Handler: UE5 3D Splash Crowns, Air-Shear Domes, Waves & Lingering Aftermath!
  function landed(s) {
    const k = cast.k, z = s.size * k, at = s.land;
    if (s.great) {
      const grand = s.size > 1.05;
      // 1) Blazing 3D Judgment Pillar + 16-Needle Starburst Glint!
      pillarAge = 0;
      pillarLife = grand ? 0.52 : 0.40;
      pillarMesh.position.copy(at);
      pillarMesh.scale.set((grand ? 1.55 : 1.15) * k, (grand ? 7.8 : 6.2) * k, (grand ? 1.55 : 1.15) * k);
      pillarMesh.visible = true;

      v.copy(at).y += 0.95 * k;
      emitFlare(v, 6.2 * k * (grand ? 1.15 : 1), 0.38, 1);
      scatterBits(v, grand ? 52 : 34, 6.2 * k * (grand ? 1.2 : 1), 0.095 * k, -1);

      // 2) Nested 3D FBM Splash Crowns!
      spawnSplashCrown(at, cast.R * 1.18, 1.85 * k * (grand ? 1.25 : 1), 0.62);
      spawnSplashCrown(at, cast.R * 0.62, 2.45 * k * (grand ? 1.2 : 1), 0.48);

      // 3) Foundational 3D Clear Air-Shear Dome + Twin X-Crossed Air-Blades!
      if (airShear) {
        airShear.threads([at.x, at.y + 1.1 * k, at.z], {
          count: grand ? 48 : 34, radial: true, speed: 18.5, length: 3.4 * k, life: 0.72,
          core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid,
        });
        airShear.dome([at.x, at.y + 0.2 * k, at.z], {
          radius: cast.R * 1.75, height: cast.R * 1.05, life: 0.88, echo: true,
          refract: 0.044, dispersion: 1.20, rimGain: 0.86,
          core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid,
        });
        airShear.blade([at.x, at.y + 1.3 * k, at.z], {
          r0: cast.R * 0.55, r1: cast.R * 1.45, camber: 1.3 * k, vel: [0, 0.5, 0], roll: 0.35, life: 0.65,
          refract: 0.036, dispersion: 1.15, rimGain: 0.78, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid,
        });
        airShear.blade([at.x, at.y + 1.3 * k, at.z], {
          r0: cast.R * 0.55, r1: cast.R * 1.45, camber: 1.3 * k, vel: [0, 0.5, 0], roll: -0.35, life: 0.65,
          refract: 0.036, dispersion: 1.15, rimGain: 0.78, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.gold,
        });
      }

      // 4) Dynamic UE5 Energy Crown + Physics-Driven Toroidal Vortex-Ring Rolling Frost Mist!
      if (waves) {
        waves.energy([at.x, at.y + 0.06, at.z], {
          radius: cast.R * 1.38, height: 2.35 * k * (grand ? 1.2 : 1), life: 0.78, splash: grand ? 46 : 32,
          core: VIVI_UE5_PALETTE.core, mid: VIVI_UE5_PALETTE.mid, edge: VIVI_UE5_PALETTE.edge, spray: VIVI_UE5_PALETTE.core,
        });
        waves.smoke([at.x, at.y + 0.16, at.z], {
          radius: cast.R * 1.62, count: grand ? 24 : 18, size: 2.2 * k, life: 1.85, heat: 0.55, alpha: 0.26,
          core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid, smoke: VIVI_UE5_PALETTE.vaporD,
        });
      }

      // 5) Lingering Ground Aftermath: Swirling Curl-Noise Aqua Mana Pool + Cold Ionized Vapor!
      if (aftermath) {
        aftermath.fluid([at.x, at.y + 0.03, at.z], {
          radius: cast.R * 0.92, duration: 3.4, count: grand ? 42 : 28, speed: 7.2,
          core: VIVI_UE5_PALETTE.abyss, rim: VIVI_UE5_PALETTE.mid, drop: VIVI_UE5_PALETTE.core,
        });
        aftermath.plasma([at.x, at.y + 0.04, at.z], {
          radius: cast.R * 0.85, duration: 2.8, pockets: grand ? 7 : 5, arcRate: 22,
          core: VIVI_UE5_PALETTE.core, mid: VIVI_UE5_PALETTE.mid, edge: VIVI_UE5_PALETTE.edge, scorch: VIVI_UE5_PALETTE.abyss,
        });
      }

      shakeGraveyard(cast.R);
      standSpear(s, GRAVES.stand * GRAVES.last);
    } else {
      // Individual Rain Spear Touchdown: 3D FBM Splash Crown + Droplets + Throttled Air-Shear Ripple!
      spawnSplashCrown(at, 1.18 * z, 0.85 * z, 0.36);
      v.copy(at).y += 0.22 * k;
      scatterBits(v, 5, 3.6 * k, 0.068 * k, -1);

      if (airShear && cast.t - cast.lastShearRain > 0.14) {
        cast.lastShearRain = cast.t;
        airShear.dome([at.x, at.y + 0.12 * k, at.z], {
          radius: 2.1 * z, height: 1.35 * z, life: 0.34, echo: false,
          refract: 0.022, dispersion: 1.02, rimGain: 0.52,
          core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid,
        });
      }
      standSpear(s, GRAVES.stand);
    }

    if (rain.onStrike) {
      rain.onStrike({ at, radius: s.great ? cast.R : 1.15 * z, great: s.great, index: s.index });
    }
  }

  // ==========================================================================
  // Public Drop-In API for spear-rain.js & player-spells.js
  // ==========================================================================
  const rain = {
    object,
    onStrike: null,
    onBeat: null,
    get time() { return cast.t; },
    get busy() { return cast.t >= 0; },
    get portal() { return cast.portal; },
    get radius() { return cast.R; },
    get standing() { return stuck.length; },

    hold(tip, dir, long, there = 1) {
      held.on = true;
      held.tip.copy(tip);
      held.dir.copy(dir);
      held.long = long;
      held.there = there;
    },

    twirl(at, dir, half) {
      const p = twirlPts[0];
      if (p && p.age < 0.008) { p.at.copy(at); p.dir.copy(dir); p.half = half; return; }
      twirlPts.unshift({ at: at.clone(), dir: dir.clone(), half, age: 0 });
      if (twirlPts.length > TWIRL_PTS) twirlPts.length = TWIRL_PTS;
      if (rng() < 0.35) {
        emitBit(v.copy(at).addScaledVector(dir, half), dir.x * 1.6 + (rng() - 0.5), 0.7 + rng(), dir.z * 1.6 + (rng() - 0.5), 0.45, 0.075, rng() < 0.4 ? 2 : 0);
      }
    },

    launch({ from, centre, ground, k = 1, level = 0, heading = 0, long = 0, keep = null }) {
      const c = cast, g = clamp(Math.round(level), 0, 3), n = T.spears[g];
      c.t = 0; c.k = k; c.level = g; c.R = T.radius[g] * k; c.sealR = T.seal[g] * k;
      c.heading = heading; c.long = (long || (1.1 + 0.25 * g) * k) * 1.25;
      c.from.copy(from); c.ground = ground;
      c.centre.set(centre.x, ground(centre.x, centre.z), centre.z);
      c.right.set(Math.cos(heading), 0, -Math.sin(heading));
      c.suctionDone = false; c.greatConeDone = false; c.lastShearRain = -1;

      const upOf = (x, z, out) => {
        const e = 0.35 * k;
        return out.set(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)).normalize();
      };
      let top = Math.max(c.centre.y, from.y - 1.4 * k);
      c.strikes.length = 0;
      const turn0 = rng() * TAU, order = Array.from({ length: n }, (_, i) => i);
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      for (let i = 0; i < n; i++) {
        const a = turn0 + i * 2.39996 + (rng() - 0.5) * 0.4;
        const far = c.R * Math.sqrt(0.17 + 0.83 * (i + 0.5) / n) * (0.94 + 0.12 * rng());
        let x = c.centre.x + Math.cos(a) * far, z = c.centre.z + Math.sin(a) * far;
        if (keep) {
          const dx = x - keep.x, dz = z - keep.z, d = Math.hypot(dx, dz);
          if (d < keep.r) {
            const b = d > 1e-3 ? Math.atan2(dz, dx) : a;
            x = keep.x + Math.cos(b) * keep.r;
            z = keep.z + Math.sin(b) * keep.r;
          }
        }
        const y = ground(x, z);
        top = Math.max(top, y);
        c.strikes.push({
          index: i, great: false, done: false, popped: false, size: 0.85 + 0.35 * rng(),
          a, far, land: new THREE.Vector3(x, y, z), up: upOf(x, z, new THREE.Vector3()),
          hang: new THREE.Vector3(), dir: new THREE.Vector3(), form: 0, go: T.fall + order[i] * T.every[g], hit: 0,
        });
      }
      c.portal.set(c.centre.x, top + T.high[g] * k, c.centre.z);

      const about = c.strikes.slice().sort((p, q) => ((p.a - turn0) % TAU + TAU) % TAU - ((q.a - turn0) % TAU + TAU) % TAU);
      const early = about.filter(s => s.go < T.fall + T.first);
      early.forEach((s, i) => { s.form = T.form[0] + (T.form[1] - T.form[0]) * i / Math.max(1, early.length - 1); });
      for (const s of about) if (s.go >= T.fall + T.first) s.form = s.go - T.hang - T.linger * rng();
      for (const s of c.strikes) {
        const in_ = (s.far / c.R) * c.sealR * 0.78;
        s.long = (2.0 + 0.5 * rng()) * s.size * k;
        s.hang.set(c.portal.x + Math.cos(s.a) * in_, c.portal.y - (0.35 + 0.4 * rng()) * k - s.long, c.portal.z + Math.sin(s.a) * in_);
        s.dir.subVectors(s.land, s.hang).normalize();
        s.hit = s.go + T.drop;
      }

      c.last = T.fall + (n - 1) * T.every[g] + T.drop;
      const gf = c.last + T.great.after;
      c.great = {
        index: n, great: true, done: false, popped: false, size: T.grand[g], long: 3.8 * k * T.grand[g],
        land: c.centre.clone(), up: upOf(c.centre.x, c.centre.z, new THREE.Vector3()),
        hang: new THREE.Vector3(c.portal.x, c.portal.y - 3.2 * k * T.grand[g], c.portal.z),
        dir: new THREE.Vector3(0, -1, 0), form: gf, go: gf + T.great.form, hit: gf + T.great.form + T.great.drop,
      };
      c.all = [...c.strikes, c.great];
      c.close = c.great.hit + 0.12;
      c.end = c.great.hit + T.end;

      c.mid.copy(from).lerp(c.portal, 0.18);
      c.mid.y = from.y + (c.portal.y - from.y) * 0.72;
      c.bolt = 0; c.dust = 0; c.glow = 0; c.flash = 0; c.shed = 0;
      for (const b of bolts) { b.age = 1; b.mesh.visible = false; }

      // Skyward Hurl Blast: Upward Supersonic 3D Mach Cone + Slipstream Threads!
      wayDir(0.05, w);
      emitFlare(from, 1.6 * k, 0.26, 0);
      scatterBits(from, 16, 4.2 * k, 0.085 * k, -1);
      if (airShear) {
        airShear.threads(from, {
          count: 26, dir: w, roll: 0, span: 1.5 * k, spread: 0.55, speed: 20, length: 3.2 * k, life: 0.52,
          core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid,
        });
        airShear.cone(from, {
          radius: 2.2 * k, length: 7.5 * k, dir: w, speed: 21, life: 0.56,
          refract: 0.036, dispersion: 1.15, rimGain: 0.75, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid,
        });
      }

      return {
        portal: c.portal, radius: c.R, lands: c.strikes.map(s => s.land), end: c.end,
        when: { open: T.rise, fall: T.fall, first: T.fall + T.drop, last: c.last, great: c.great.hit },
      };
    },

    stop() {
      cast.t = -1; twirlPts.length = 0; crownPool.length = 0; held.on = false; stuck.length = 0;
      sealMesh.visible = godRayMesh.visible = pillarMesh.visible = twirlStrip.mesh.visible = false;
      for (const h of helixStrands) h.mesh.visible = false;
      for (const b of bolts) { b.age = 1; b.mesh.visible = false; }
      for (const set of [bits, flares]) {
        for (let i = 0; i < set.count; i++) set.a.aData.setXYZW(i, -1000, 1, 0, 0);
        set.a.aData.needsUpdate = true;
      }
      spearMesh.visible = streakMesh.visible = crownMesh.visible = false;
    },

    setNight(on) { uBoost.value = on ? 1.22 : 1.0; },

    warm(renderer, camera) {
      if (!renderer || !camera) return;
      sealMesh.visible = godRayMesh.visible = pillarMesh.visible = crownMesh.visible = true;
      crowns.geo.instanceCount = 1;
      renderer.compile(object, camera);
      crowns.geo.instanceCount = 0;
      sealMesh.visible = godRayMesh.visible = pillarMesh.visible = crownMesh.visible = false;
    },

    update(dt, camera) {
      uTime.value += dt;
      nSpear = nStreak = 0;

      // 1) Spear held in hand during overhand wind-up + twirl ribbon
      if (held.on) {
        spearAt(held.tip, held.dir, held.long, held.there, 0.35);
        held.on = false;
      }
      for (const p of twirlPts) p.age += dt;
      while (twirlPts.length && twirlPts[twirlPts.length - 1].age > 0.28) twirlPts.pop();
      if (twirlPts.length >= 2 && camera) {
        layCameraStrip(
          twirlStrip.geo, TWIRL_PTS,
          (i, out) => out.copy(twirlPts[Math.min(i, twirlPts.length - 1)].at),
          (i) => {
            if (i >= twirlPts.length) return 0;
            const u = clamp(twirlPts[i].age / 0.28, 0, 1);
            return twirlPts[i].half * (1 - 0.65 * u);
          },
          camera,
        );
        twirlStrip.mat.uniforms.uK.value = 1;
        twirlStrip.mesh.visible = true;
      } else {
        twirlStrip.mesh.visible = false;
      }

      // 2) Active Skyward Spear Rain Sequence
      const c = cast;
      if (c.t >= 0) {
        const was = c.t, k = c.k;
        c.t += dt;
        const t = c.t;
        const u = upAt(t);

        // Ascending spear + double-helix Soulercoaster wake!
        if (t < T.rise + 0.06) {
          wayAt(u, v); wayDir(u, w);
          const there = 1 - smooth(T.rise - 0.05, T.rise + 0.06, t);
          spearAt(v, w, c.long * (0.55 + 0.45 * there), there, 1);
          wayAt(Math.max(0, u - 0.05), tan);
          streakAt(tan, w, Math.min(2.6 * k, tan.distanceTo(c.from)), 0.18 * k, there * 0.95);
          c.shed -= dt;
          if (c.shed <= 0) {
            c.shed = 0.025;
            const a = rng() * TAU;
            emitBit(tan, Math.cos(a) * 1.4 * k, (0.5 + rng()) * k, Math.sin(a) * 1.4 * k, 0.5, 0.075 * k, rng() < 0.35 ? 2 : 1);
          }
        }

        if (t < T.rise + 0.58 && camera) {
          const hk = 1 - smooth(T.rise, T.rise + 0.58, t);
          for (const hs of helixStrands) {
            layCameraStrip(
              hs.geo, HELIX_PTS,
              (i, out) => {
                const s = u * (i / (HELIX_PTS - 1));
                wayAt(s, out);
                wayDir(s, tan);
                side.crossVectors(tan, c.right).normalize();
                const ang = hs.phase + s * 11.5 - uTime.value * 9.5;
                const env = Math.sin((i / (HELIX_PTS - 1)) * Math.PI);
                const rad = hs.r * k * env * (1 + (1 - hk) * 0.55);
                out.addScaledVector(side, Math.cos(ang) * rad).addScaledVector(c.right, Math.sin(ang) * rad);
              },
              (i) => hs.w * k * Math.sin((i / (HELIX_PTS - 1)) * Math.PI) * hk,
              camera,
            );
            hs.mat.uniforms.uK.value = hk;
            hs.mesh.visible = hk > 0.01;
          }
        } else {
          for (const hs of helixStrands) hs.mesh.visible = false;
        }

        // Sky Seal Opening Beat!
        if (was < T.rise && t >= T.rise) {
          emitFlare(c.portal, 0.65 * c.sealR, 0.42, 0);
          scatterBits(c.portal, 22, 4.5 * k, 0.11 * k, -1);
          if (airShear) {
            airShear.dome(c.portal, {
              radius: c.sealR * 1.35, height: c.sealR * 0.72, life: 0.62, echo: true,
              refract: 0.032, dispersion: 1.12, rimGain: 0.75, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid,
            });
          }
          if (rain.onBeat) rain.onBeat('open');
        }

        const open = (t - T.rise) / T.open;
        const left = 1 - clamp((t - c.close) / T.close, 0, 1);
        if (open > 0 && left > 0) {
          const scSeal = c.sealR * (0.05 + 0.95 * backOut(open));
          sealMesh.visible = true;
          sealMesh.position.copy(c.portal);
          sealMesh.rotation.y = c.heading;
          sealMesh.scale.setScalar(scSeal);
          sealMat.uniforms.uWash.value = 0.95 * (1 - smooth(0.25, 1.9, open));
          sealMat.uniforms.uFade.value = left;
          c.flash = Math.max(0, c.flash - dt / 0.12);
          sealMat.uniforms.uFlash.value = c.flash;

          // Volumetric 3D God-Ray Cone beneath the sky seal!
          godRayMesh.visible = true;
          godRayMesh.position.copy(c.portal);
          godRayMesh.scale.set(scSeal * 0.88, (c.portal.y - c.centre.y) * 0.98, scSeal * 0.88);
          godRayMat.uniforms.uK.value = smooth(0.15, 0.85, open) * left * (0.85 + 0.35 * c.flash);

          const standing = t < c.great.go;
          c.bolt -= dt;
          if (open > 0.45 && standing && c.bolt <= 0) {
            const b = bolts.find(o => o.age >= 1) || bolts[0];
            const big = t > c.great.form;
            boltNew(b, big);
            c.bolt = big ? 0.045 + 0.045 * rng() : 0.085 + 0.16 * rng();
            c.flash = 1;
          }
          c.dust -= dt;
          if (open > 0.4 && left > 0.5 && c.dust <= 0) {
            c.dust = 0.045;
            const a = rng() * TAU, far = c.sealR * Math.sqrt(rng());
            v.set(c.portal.x + Math.cos(a) * far, c.portal.y - (0.2 + 2.8 * rng()) * k, c.portal.z + Math.sin(a) * far);
            emitBit(v, (rng() - 0.5) * 0.45, -(0.35 + 0.85 * rng()) * k, (rng() - 0.5) * 0.45, 0.75 + 0.65 * rng(), (0.07 + 0.08 * rng()) * k, rng() < 0.3 ? 2 : 1);
          }
          c.glow -= dt;
          if (standing && open > 0.6 && c.glow <= 0) {
            c.glow = 0.24;
            emitFlare(c.portal, (0.9 + 0.4 * rng()) * k * (t > c.great.form ? 2.2 : 1), 0.48, 0);
          }
        } else {
          sealMesh.visible = false;
          godRayMesh.visible = false;
        }

        // Pre-Impact Suction on Ground as Great Spear Gathers!
        if (!c.suctionDone && t >= c.great.form && aftermath) {
          c.suctionDone = true;
          aftermath.fluid([c.centre.x, c.centre.y + 0.03, c.centre.z], {
            radius: c.R * 0.95, duration: 0.75, count: 24, speed: 7.5, suction: true,
            core: VIVI_UE5_PALETTE.abyss, rim: VIVI_UE5_PALETTE.mid, drop: VIVI_UE5_PALETTE.gold,
          });
        }

        // Downward Supersonic Mach Cone as Great Spear Plunges!
        if (!c.greatConeDone && t >= c.great.go) {
          c.greatConeDone = true;
          if (airShear) {
            airShear.cone([c.portal.x, c.portal.y - 1.2 * k, c.portal.z], {
              radius: 2.8 * k * c.great.size, length: 8.5 * k * c.great.size,
              dir: [0, -1, 0], speed: 24, life: 0.42,
              refract: 0.042, dispersion: 1.18, rimGain: 0.78,
              core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid,
            });
          }
        }

        // Update Seal Lightning Bolts
        for (const b of bolts) {
          if (b.age >= 1) { b.mesh.visible = false; continue; }
          b.age += dt / b.life;
          if (!b.bent && b.age > 0.45) { b.bent = true; boltBend(b); }
          if (b.age >= 1 || !camera) { b.mesh.visible = false; continue; }
          layCameraStrip(
            b.geo, BOLT_PTS,
            (i, out) => out.set(b.pts[i * 3], b.pts[i * 3 + 1], b.pts[i * 3 + 2]),
            (i) => b.wide * (1 - 0.55 * (i / (BOLT_PTS - 1))),
            camera,
          );
          b.mat.uniforms.uK.value = 1 - smooth(0.45, 1, b.age);
          b.mesh.visible = true;
        }

        // Update Raining Spears + Great Spear
        for (const s of c.all) {
          const far = (s.great ? 6.8 : 4.8) * k, wide = (s.great ? 0.65 : 0.26) * k * s.size;
          if (s.done) {
            const since = t - s.hit;
            if (since < 0.17) streakAt(s.land, s.dir, far * (1 - since / 0.17), wide, 1 - since / 0.17);
            continue;
          }
          if (t < s.form) continue;
          const pop = (t - s.form) / (s.great ? T.great.form : T.pop);
          if (!s.popped) {
            s.popped = true;
            v.copy(s.hang).addScaledVector(s.dir, -s.long);
            emitFlare(v, (s.great ? 2.6 : 0.55) * k * s.size, s.great ? 0.38 : 0.22, 0);
            scatterBits(v, s.great ? 10 : 1, 1.8 * k, 0.09 * k, s.great ? 2 : 1);
          }
          if (t < s.go) {
            const grown = backOut(pop), bob = Math.sin(t * 5 + s.index * 1.7) * 0.03 * k;
            v.copy(s.hang).addScaledVector(s.dir, -s.long * (1 - grown));
            v.y += bob;
            spearAt(v, s.dir, s.long * Math.max(0.02, grown), Math.min(1, pop * 3), 1 - 0.75 * smooth(0.5, 1.6, pop));
            continue;
          }
          const fall = (t - s.go) / (s.hit - s.go);
          if (s.great && was < s.go && rain.onBeat) rain.onBeat('great');
          if (fall >= 1) {
            s.done = true;
            landed(s);
            streakAt(s.land, s.dir, far, wide, 1);
            continue;
          }
          v.copy(s.hang).lerp(s.land, fall * fall * (0.55 + 0.45 * fall));
          spearAt(v, s.dir, s.long, 1, 0.82);
          w.copy(v).addScaledVector(s.dir, -0.72 * s.long);
          streakAt(w, s.dir, Math.min(far, w.distanceTo(s.hang) + 0.6 * s.long), wide, Math.min(1, fall * 5));
        }

        if (was < T.fall && t >= T.fall && rain.onBeat) rain.onBeat('fall');
        if (t >= c.end) {
          c.t = -1;
          sealMesh.visible = godRayMesh.visible = false;
          for (const b of bolts) b.mesh.visible = false;
          for (const hs of helixStrands) hs.mesh.visible = false;
        }
      }

      // 3) Update Great Spear Judgment Pillar
      if (pillarAge < pillarLife) {
        pillarAge += dt;
        const u = clamp(pillarAge / pillarLife, 0, 1);
        pillarMat.uniforms.uK.value = Math.pow(1 - u, 1.75);
        pillarMesh.rotation.y += dt * 4.5;
        pillarMesh.visible = u < 1;
      } else {
        pillarMesh.visible = false;
      }

      // 4) Update Standing Spear Graveyard (GRAVES: First-In-First-Out Quiver & Crystal Dissolution!)
      {
        const G = GRAVES, k = cast.k;
        let alive = 0;
        for (let i = 0; i < stuck.length; i++) {
          const g = stuck[i];
          g.age += dt;
          const gone = (g.age - g.until) / G.gone;
          if (gone >= 1) continue;
          stuck[alive++] = g;

          const q = Math.exp(-g.age / G.quiver) * Math.cos(TAU * G.beats * g.age);
          w.copy(g.rest).addScaledVector(g.fell, q).addScaledVector(g.rest, -q);
          if (g.shook >= 0) {
            g.shook += dt;
            const sh = g.shock * Math.exp(-g.shook / 0.28) * Math.sin(TAU * 5.5 * g.shook);
            w.addScaledVector(g.out, sh);
            if (g.shook > 1.5) g.shook = -1;
          }
          w.normalize();
          const going = Math.max(0, gone);
          const hot = G.hot + (0.78 - G.hot) * Math.exp(-g.age / G.cool) + 0.55 * going;
          spearAt(v.copy(g.land).addScaledVector(w, g.bury * g.long), w, g.long, 1, Math.min(1, hot), going, g.own);

          if (going > 0) {
            const n = g.great ? G.great : G.sparks;
            while (g.shed < n && going >= (g.shed + 0.5) / n) {
              const x = clamp(going * 1.1, 0, 1 - g.bury);
              tan.copy(g.land).addScaledVector(w, -g.long * (1 - g.bury - x));
              emitBit(tan, (rng() - 0.5) * 0.55 * k, (0.55 + 0.95 * rng()) * k, (rng() - 0.5) * 0.55 * k, 0.5 + 0.5 * rng(), (g.great ? 0.11 : 0.075) * (0.7 + 0.6 * rng()) * k, g.shed % 3 === 0 ? 2 : 1);
              g.shed++;
            }
          }
        }
        stuck.length = alive;

        mote -= dt;
        if (alive && mote <= 0) {
          mote = G.mote * (0.6 + 0.8 * rng()) * Math.max(1, 12 / alive);
          const g = stuck[Math.floor(rng() * alive)];
          if (g.age < g.until) {
            tan.copy(g.land).addScaledVector(g.rest, -g.long * (0.15 + 0.8 * rng()));
            emitBit(tan, (rng() - 0.5) * 0.22 * k, (0.28 + 0.42 * rng()) * k, (rng() - 0.5) * 0.22 * k, 0.6 + 0.5 * rng(), (0.048 + 0.04 * rng()) * k, rng() < 0.3 ? 2 : 1);
          }
        }
      }

      spears.geo.instanceCount = nSpear;
      streaks.geo.instanceCount = nStreak;
      spearMesh.visible = nSpear > 0;
      streakMesh.visible = nStreak > 0;
      if (nSpear) for (const k in spears.a) spears.a[k].needsUpdate = true;
      if (nStreak) for (const k in streaks.a) streaks.a[k].needsUpdate = true;

      // 5) Update Instanced 3D Splash Crowns
      let cc = 0;
      for (let i = 0; i < crownPool.length; i++) {
        const cr = crownPool[i];
        cr.t += dt / cr.life;
        if (cr.t >= 1) continue;
        cr.spin += cr.spinVel * dt;
        const rNow = cr.r0 + (cr.r1 - cr.r0) * (1 - Math.pow(1 - cr.t, 2.5));
        crowns.a.aTrs.setXYZW(cc, cr.x, cr.y, cr.z, rNow);
        crowns.a.aLife.setXYZW(cc, cr.t, cr.h * (0.45 + 0.65 * Math.sin(Math.min(1, cr.t * 1.4) * Math.PI * 0.65)), cr.spin, cr.seed);
        crownPool[cc++] = cr;
      }
      crownPool.length = cc;
      crowns.geo.instanceCount = cc;
      crownMesh.visible = cc > 0;
      if (cc > 0) for (const k in crowns.a) crowns.a[k].needsUpdate = true;
    },

    dispose() {
      for (const d of disposables) d.dispose();
    },
  };

  return rain;
}
