/* ==========================================================================
   vfx-ribbon-trail.js  —  Reusable Unreal Niagara-Style 3D Ribbon Trail Kit
   (แถบพลังงาน 3 มิติไหลตามวิถีโค้งจริง พร้อม Soft Particles DepthFade).

   One job: render silky, camera-facing, curved 3D triangle-strip ribbons that
   follow ANY moving projectile, blade arc, or spell orbital in world space:
     - 1 single batched draw call for up to 16 simultaneous ribbons (0 draws idle!)
     - Smooth Catmull/interpolated width taper + scroll curl-noise edge erosion
     - High-contrast anime/UE5 shading (dark/deep outer trim + luminous HDR core)
       for both 'fire' (charred-crimson -> amber -> white-gold) and
       'ice' (sapphire -> electric cyan -> crystal diamond white)
     - Optional Unreal-style DepthFade (Soft Particles) against opaque world depth!

   Usage:
     const ribbons = createVfxRibbonTrail({ fog });
     scene.add(ribbons.object);
     const id = ribbons.begin({ palette: 'fire' | 'ice', width: 0.45, life: 0.42 });
     ribbons.push(id, [x, y, z]);   // each frame while moving
     ribbons.end(id);               // detaches cleanly; tail fades smoothly out
     ribbons.update(dt, camera);
   ========================================================================== */
import * as THREE from 'three';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const RIBBON_VS = /* glsl */`
attribute vec3 aPrev;
attribute vec3 aNext;
attribute vec4 aMeta; // x: u (0 head .. 1 tail), y: side (-1 or +1), z: halfWidth, w: alpha
attribute vec2 aStyle; // x: palette (0 fire, 1 ice), y: seed

varying vec2 vUv;
varying float vAlpha, vPal, vSeed, vDist, vViewZ;

void main() {
  vec3 tang = aNext - aPrev;
  float tl = length(tang);
  tang = tl > 1e-4 ? tang / tl : vec3(0.0, 0.0, 1.0);

  vec3 toCam = normalize(cameraPosition - position);
  vec3 sideDir = cross(toCam, tang);
  float sl = length(sideDir);
  sideDir = sl > 1e-4 ? sideDir / sl : vec3(1.0, 0.0, 0.0);

  vec3 wp = position + sideDir * (aMeta.y * aMeta.z);
  vec4 mv = viewMatrix * vec4(wp, 1.0);

  vUv = vec2(aMeta.x, aMeta.y * 0.5 + 0.5); // x: 0 head..1 tail, y: 0..1 across width
  vAlpha = aMeta.w;
  vPal = aStyle.x;
  vSeed = aStyle.y;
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
varying float vAlpha, vPal, vSeed, vDist, vViewZ;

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
  return n2(p) * 0.56 + n2(p * 2.09 + vec2(3.7, -2.1)) * 0.29 + n2(p * 4.23 - vec2(1.5, 4.2)) * 0.15;
}
float linearizeDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uCamNear * uCamFar) / max(1e-4, uCamFar + uCamNear - z * (uCamFar - uCamNear));
}

void main() {
  float u = vUv.x;                 // 0 = projectile head, 1 = fading tail
  float across = abs(vUv.y - 0.5) * 2.0; // 0 = center spine, 1 = outer edge

  // Scrolling 2-stage curl-fluid wind/flame ribbon erosion (Niagara Ribbon style!)
  vec2 uv1 = vec2(u * 3.8 - uT * 5.2, vUv.y * 2.2 + vSeed * 17.0);
  float w = fbm3(uv1);
  float n = fbm3(uv1 * 1.65 + vec2(w * 1.25, -w * 0.95));

  // Head-to-tail smooth envelope + wispy torn tail breakup
  float headFade = smoothstep(0.0, 0.08, u);
  float tailFade = pow(max(0.0, 1.0 - u), 1.35);
  float edgeMask = 1.0 - smoothstep(0.28 + (1.0 - u) * 0.36, 0.98, across + (n - 0.45) * 0.52);
  float dissolve = smoothstep(0.14 + u * 0.52, 0.70 + u * 0.22, n * 0.72 + (1.0 - across) * 0.48);

  // Crisp inner luminous core spine running down the ribbon center!
  float coreSpine = exp(-pow(across * 3.2, 2.0)) * (0.65 + 0.35 * n) * (1.0 - smoothstep(0.55, 1.0, u));

  // Unreal-style DepthFade (Soft Particles) so ribbon never cuts sharply into floor or dummies!
  float soft = 1.0;
  if (uHasDepth > 0.5) {
    float rawD = texture2D(uDepthTex, gl_FragCoord.xy / max(uRes, vec2(1.0))).r;
    if (rawD < 0.9999) {
      float sceneZ = linearizeDepth(rawD);
      soft = smoothstep(0.0, 0.65, sceneZ - vViewZ);
    }
  }

  float alpha = clamp((edgeMask * dissolve * 0.76 + coreSpine * 0.42) * headFade * tailFade * vAlpha * soft, 0.0, 0.88);
  if (alpha <= 0.015) discard;

  vec3 col;
  if (vPal < 0.5) {
    // Fire Ribbon: dark crimson-soot trim -> molten orange -> sunlit cream-gold core!
    vec3 cEdge = vec3(0.46, 0.10, 0.04);
    vec3 cMid  = vec3(1.18, 0.48, 0.09);
    vec3 cCore = vec3(1.48, 1.34, 0.92);
    float h = clamp((1.0 - across) * 0.78 + n * 0.34 - u * 0.32, 0.0, 1.0);
    col = mix(cEdge, cMid, smoothstep(0.18, 0.58, h));
    col = mix(col, cCore, smoothstep(0.56, 0.92, h + coreSpine * 0.45));
  } else {
    // Ice Ribbon: deep glacial sapphire trim -> electric frost-cyan -> diamond-white spine!
    vec3 cEdge = vec3(0.09, 0.28, 0.68);
    vec3 cMid  = vec3(0.38, 0.86, 1.24);
    vec3 cCore = vec3(1.36, 1.48, 1.56);
    float h = clamp((1.0 - across) * 0.78 + n * 0.34 - u * 0.28, 0.0, 1.0);
    col = mix(cEdge, cMid, smoothstep(0.18, 0.58, h));
    col = mix(col, cCore, smoothstep(0.56, 0.92, h + coreSpine * 0.45));
  }

  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.52), 0.0, 1.0);
  gl_FragColor = vec4(mix(min(col, vec3(1.52)), uFog, fg * 0.42), alpha);
}`;

export function createVfxRibbonTrail({
  fog = { colour: [0.83, 0.86, 0.90], density: 0.011 },
  maxTrails = 16,
  samplesPerTrail = 20,
} = {}) {
  const object = new THREE.Group();
  object.name = 'vfx-ribbon-trail-root';

  const fogCol = fog.colour?.isColor ? fog.colour.clone() : new THREE.Color(...(fog.colour || [0.83, 0.86, 0.90]));
  const uTime = { value: 0 };
  const uFog = { value: fogCol };
  const uFogD = { value: fog.density ?? 0.011 };
  const uDepthTex = { value: null };
  const uHasDepth = { value: 0 };
  const uCamNear = { value: 0.15 };
  const uCamFar = { value: 260 };
  const uRes = { value: new THREE.Vector2(1, 1) };

  const vertsPerTrail = samplesPerTrail * 2;
  const trisPerTrail = (samplesPerTrail - 1) * 2;
  const maxVerts = maxTrails * vertsPerTrail;
  const maxIdx = maxTrails * trisPerTrail * 3;

  const posArr = new Float32Array(maxVerts * 3);
  const prevArr = new Float32Array(maxVerts * 3);
  const nextArr = new Float32Array(maxVerts * 3);
  const metaArr = new Float32Array(maxVerts * 4);
  const styleArr = new Float32Array(maxVerts * 2);
  const idxArr = new Uint16Array(maxIdx);

  let ip = 0;
  for (let t = 0; t < maxTrails; t++) {
    const base = t * vertsPerTrail;
    for (let s = 0; s < samplesPerTrail - 1; s++) {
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
  const prevBuf = new THREE.BufferAttribute(prevArr, 3).setUsage(THREE.DynamicDrawUsage);
  const nextBuf = new THREE.BufferAttribute(nextArr, 3).setUsage(THREE.DynamicDrawUsage);
  const metaBuf = new THREE.BufferAttribute(metaArr, 4).setUsage(THREE.DynamicDrawUsage);
  const styleBuf = new THREE.BufferAttribute(styleArr, 2).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posBuf);
  geo.setAttribute('aPrev', prevBuf);
  geo.setAttribute('aNext', nextBuf);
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

  function begin({ palette = 'fire', width = 0.42, life = 0.40, minStep = 0.14 } = {}) {
    if (trails.length >= maxTrails) trails.shift();
    const id = nextId++;
    trails.push({
      id,
      pal: palette === 'ice' ? 1.0 : 0.0,
      width,
      life,
      minStep,
      seed: ((id * 0.6180339887) % 1),
      ended: false,
      samples: [], // newest at index 0: { x, y, z, age, w }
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
    if (tr.samples.length === 0) {
      tr.samples.unshift({ x, y, z, age: 0, w });
      return;
    }
    const head = tr.samples[0];
    const d = Math.hypot(x - head.x, y - head.y, z - head.z);
    if (d >= tr.minStep) {
      tr.samples.unshift({ x, y, z, age: 0, w });
      if (tr.samples.length > samplesPerTrail) tr.samples.length = samplesPerTrail;
    } else {
      // Smoothly advance live head so ribbon always attaches seamlessly to moving projectile!
      head.x = x; head.y = y; head.z = z; head.age = 0; head.w = w;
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
      for (let s = tr.samples.length - 1; s >= 0; s--) {
        tr.samples[s].age += dt;
        if (tr.samples[s].age >= tr.life) {
          tr.samples.splice(s, 1);
        }
      }
      if (tr.ended && tr.samples.length < 2) {
        trails.splice(i, 1);
      }
    }

    let activeCount = 0;
    for (let t = 0; t < trails.length; t++) {
      const tr = trails[t];
      const n = tr.samples.length;
      if (n < 2) continue;
      const baseV = activeCount * vertsPerTrail;
      for (let s = 0; s < samplesPerTrail; s++) {
        const si = Math.min(s, n - 1);
        const cur = tr.samples[si];
        const prev = tr.samples[Math.max(0, si - 1)];
        const next = tr.samples[Math.min(n - 1, si + 1)];
        const u = n > 1 ? si / (n - 1) : 1;
        const lifeA = clamp(1 - cur.age / tr.life, 0, 1);
        const hw = s >= n ? 0 : cur.w * 0.5 * (1 - u * 0.58) * (0.4 + 0.6 * lifeA);
        const alpha = s >= n ? 0 : lifeA;

        for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
          const vi = baseV + s * 2 + sideIdx;
          const v3 = vi * 3, v4 = vi * 4, v2 = vi * 2;
          posArr[v3] = cur.x; posArr[v3 + 1] = cur.y; posArr[v3 + 2] = cur.z;
          prevArr[v3] = prev.x; prevArr[v3 + 1] = prev.y; prevArr[v3 + 2] = prev.z;
          nextArr[v3] = next.x; nextArr[v3 + 1] = next.y; nextArr[v3 + 2] = next.z;
          metaArr[v4] = u;
          metaArr[v4 + 1] = sideIdx === 0 ? -1 : 1;
          metaArr[v4 + 2] = hw;
          metaArr[v4 + 3] = alpha;
          styleArr[v2] = tr.pal;
          styleArr[v2 + 1] = tr.seed;
        }
      }
      activeCount++;
    }

    mesh.visible = activeCount > 0;
    geo.setDrawRange(0, activeCount * trisPerTrail * 3);
    if (activeCount > 0) {
      posBuf.needsUpdate = prevBuf.needsUpdate = nextBuf.needsUpdate = metaBuf.needsUpdate = styleBuf.needsUpdate = true;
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
    if (colour) uFog.value.copy(colour.isColor ? colour : new THREE.Color(...colour));
    if (density !== undefined) uFogD.value = density;
  }

  function clear() {
    trails.length = 0;
    geo.setDrawRange(0, 0);
    mesh.visible = false;
  }

  function warm(renderer) {
    if (!renderer) return;
    const tmpScene = new THREE.Scene();
    const tmpCam = new THREE.PerspectiveCamera(45, 1, 0.1, 20);
    tmpCam.position.set(0, 1, 4);
    const prevVis = mesh.visible;
    mesh.visible = true;
    tmpScene.add(mesh);
    renderer.compile(tmpScene, tmpCam);
    mesh.visible = prevVis;
    object.add(mesh);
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
