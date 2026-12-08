/* ==========================================================================
   vfx-anticipation.js  —  AAA Anime × Unreal 5 Anticipation & Impact Singularity
   (จังหวะดูดพลังก่อนยิง/ก่อนระเบิด + ดาวแฟลชจุดปะทะแบบ Sakuga).

   One job: render batched 3D anticipation & contact-singularity geometry
   (1 draw call when active, 0 draws idle) with HDR emissive peaks tuned for
   Selective HDR Bloom + Filmic ACES:
     - kind 0 (Inward Suction Streamer): tapered elemental energy rays accelerating
       radially inward toward a charging core or impact singularity
     - kind 1 (Contracting Vacuum Ring): crisp inward-collapsing aura ring that
       compresses air right before launch or heavy detonation
     - kind 2 (Anamorphic Sakuga Star Flash): razor-clean 4-point + diagonal
       impact cross flare popping right at contact/launch

   Usage:
     const ant = createVfxAnticipation({ maxItems: 96 });
     scene.add(ant.object);
     ant.chargeGather(pos, { element: 'fire', radius: 2.6, duration: 0.72, ring: true });
     ant.implode(pos, { element: 'ice', scale: 1.4, heavy: true });
     ant.launchSnap(pos, { element: 'fire', scale: 1.1 });
     ant.update(dt, camera);
   ========================================================================== */
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ANT_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world pos, w: primary size (radius or length)
attribute vec4 iDir;   // xyz: ray axis (for kind 0) or camera-plane angle; w: secondary width / aspect
attribute vec4 iCol;   // rgb: HDR peak color, w: alpha
attribute vec4 iMeta;  // x: kind (0=suction ray, 1=vacuum ring, 2=star flash), y: ageU (0..1), z: seed, w: element (0=fire, 1=ice)

varying vec2 vUv;
varying vec3 vCol;
varying float vAlpha;
varying float vKind;
varying float vAgeU;
varying float vSeed;
varying float vElem;
varying float vFog;

uniform float uFogD;

void main() {
  if (iCol.w <= 0.003 || iPos.w <= 0.005) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    vAlpha = 0.0;
    return;
  }

  float kind = iMeta.x;
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 camFwd   = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);

  vec3 wp;
  if (kind < 0.5) {
    // Kind 0: 3D velocity-aligned inward suction streamer (stretched along iDir.xyz!)
    vec3 ax = iDir.xyz;
    float axLen = length(ax);
    ax = axLen > 1e-4 ? ax / axLen : camUp;
    vec3 toCam = normalize(cameraPosition - iPos.xyz);
    vec3 side = cross(toCam, ax);
    float sLen = length(side);
    side = sLen > 1e-4 ? side / sLen : camRight;
    wp = iPos.xyz + ax * (position.x * iPos.w) + side * (position.y * iDir.w);
  } else {
    // Kind 1 (vacuum ring) & Kind 2 (anamorphic star flash): camera-facing billboard w/ roll angle
    float ang = iDir.x;
    float cs = cos(ang), sn = sin(ang);
    vec3 rAxis = camRight * cs + camUp * sn;
    vec3 uAxis = -camRight * sn + camUp * cs;
    float sx = iPos.w * (kind > 1.5 ? iDir.w : 1.0);
    float sy = iPos.w;
    // Pull slightly toward camera so impact star & vacuum ring pop crisply over core
    wp = iPos.xyz + rAxis * (position.x * sx) + uAxis * (position.y * sy) - camFwd * 0.28;
  }

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;

  vUv = uv * 2.0 - 1.0;
  vCol = iCol.rgb;
  vAlpha = iCol.w;
  vKind = kind;
  vAgeU = iMeta.y;
  vSeed = iMeta.z;
  vElem = iMeta.w;
  float dist = length(mv.xyz);
  vFog = 1.0 - exp(-uFogD * uFogD * dist * dist);
}`;

const ANT_FS = /* glsl */`
varying vec2 vUv;
varying vec3 vCol;
varying float vAlpha;
varying float vKind;
varying float vAgeU;
varying float vSeed;
varying float vElem;
varying float vFog;

void main() {
  if (vAlpha <= 0.003) discard;

  vec3 col = vCol;
  float a = 0.0;

  if (vKind < 0.5) {
    // ---- Kind 0: Tapered Inward Suction Streamer (+X = head pulling into core, -X = wispy tail) ----
    float x = vUv.x; // -1 (tail) .. +1 (head)
    float y = abs(vUv.y);
    // Ascending smoothstep edges ONLY (never invert edge0 > edge1 in WebGL2!)
    float taper = smoothstep(-1.0, 0.45, x) * (1.0 - smoothstep(0.52, 1.0, x));
    float coreW = mix(0.06, 0.44, taper);
    float across = exp(-pow(max(0.0, y / max(0.03, coreW)), 2.1));
    float headHot = smoothstep(-0.15, 0.72, x) * exp(-y * y * 9.5);
    a = across * taper * vAlpha;
    vec3 hotWhite = vElem < 0.5 ? vec3(1.95, 1.65, 1.15) : (vElem < 1.5 ? vec3(1.65, 2.0, 2.35) : vec3(1.85, 1.98, 2.45));
    col = mix(vCol, hotWhite, clamp(headHot * 0.82, 0.0, 1.0));
  } else if (vKind < 1.5) {
    // ---- Kind 1: Contracting Vacuum Singularity Ring (crisp hollow implosion halo!) ----
    float r = length(vUv);
    if (r > 1.0) discard;
    float ang = atan(vUv.y, vUv.x);
    float ripple = 0.026 * sin(ang * 7.0 + vSeed * 6.283 + vAgeU * 10.0)
                 + 0.014 * cos(ang * 13.0 - vAgeU * 14.0);
    float ringR = 0.76 + ripple;
    float d = abs(r - ringR);
    // Razor thin bright outer compression edge + delicate inner suction whisper
    float edge = exp(-d * d * 340.0);
    float innerTail = smoothstep(ringR - 0.24, ringR, r) * step(r, ringR) * 0.20;
    float pinch = exp(-r * r * mix(22.0, 58.0, vAgeU)) * smoothstep(0.45, 0.96, vAgeU) * 0.65;
    a = clamp((edge * 0.92 + innerTail + pinch) * vAlpha, 0.0, 1.0);
    vec3 edgeHot = vElem < 0.5 ? vec3(1.95, 1.55, 0.95) : (vElem < 1.5 ? vec3(1.55, 2.05, 2.45) : vec3(1.75, 1.88, 2.42));
    col = mix(vCol * 0.75, edgeHot, clamp(edge + pinch, 0.0, 1.0));
  } else {
    // ---- Kind 2: Anamorphic Sakuga Impact Star Flash (4-pt cross + diagonal rays + hot pin) ----
    float r = length(vUv);
    if (r > 1.0) discard;
    float ax = abs(vUv.x);
    float ay = abs(vUv.y);
    // Crisp anamorphic horizontal flare + razor vertical spike (tight core so bloom stays sleek!)
    float horiz = exp(-ay * 34.0) * pow(max(0.0, 1.0 - ax), 1.85);
    float vert  = exp(-ax * 28.0) * pow(max(0.0, 1.0 - ay * 1.18), 2.0);
    vec2 dUv = vec2(vUv.x + vUv.y, vUv.x - vUv.y) * 0.70710678;
    float diag1 = exp(-abs(dUv.y) * 38.0) * pow(max(0.0, 1.0 - abs(dUv.x) * 1.5), 2.1) * 0.45;
    float diag2 = exp(-abs(dUv.x) * 38.0) * pow(max(0.0, 1.0 - abs(dUv.y) * 1.5), 2.1) * 0.45;
    float core = exp(-r * r * 42.0);
    float halo = exp(-r * r * 9.5) * 0.22;
    float shape = core * 1.15 + horiz * 1.05 + vert * 0.90 + diag1 + diag2 + halo;
    a = clamp(shape * vAlpha, 0.0, 1.0);
    vec3 whiteHot = vElem < 0.5 ? vec3(2.2, 1.85, 1.32) : (vElem < 1.5 ? vec3(1.80, 2.20, 2.55) : vec3(1.98, 2.08, 2.52));
    col = mix(vCol, whiteHot, clamp(core + (horiz + vert) * 0.40, 0.0, 1.0));
  }

  float fogFade = 1.0 - clamp(vFog, 0.0, 0.9);
  a *= fogFade;
  if (a <= 0.004) discard;
  gl_FragColor = vec4(col * a, a);
}`;

export function createVfxAnticipation({
  maxItems = 128,
  fog = { density: 0.006 },
  seed = 20261231,
} = {}) {
  const rng = mulberry32(seed);
  const object = new THREE.Group();
  object.name = 'vfx-anticipation-root';

  const baseGeo = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = baseGeo.index;
  geo.setAttribute('position', baseGeo.attributes.position);
  geo.setAttribute('uv', baseGeo.attributes.uv);

  const posArr = new Float32Array(maxItems * 4);
  const dirArr = new Float32Array(maxItems * 4);
  const colArr = new Float32Array(maxItems * 4);
  const metaArr = new Float32Array(maxItems * 4);
  const posBuf = new THREE.InstancedBufferAttribute(posArr, 4).setUsage(THREE.DynamicDrawUsage);
  const dirBuf = new THREE.InstancedBufferAttribute(dirArr, 4).setUsage(THREE.DynamicDrawUsage);
  const colBuf = new THREE.InstancedBufferAttribute(colArr, 4).setUsage(THREE.DynamicDrawUsage);
  const metaBuf = new THREE.InstancedBufferAttribute(metaArr, 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iPos', posBuf);
  geo.setAttribute('iDir', dirBuf);
  geo.setAttribute('iCol', colBuf);
  geo.setAttribute('iMeta', metaBuf);
  geo.instanceCount = 0;

  const uFogD = { value: fog.density ?? 0.006 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { uFogD },
    vertexShader: ANT_VS,
    fragmentShader: ANT_FS,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 22;
  mesh.visible = false;
  object.add(mesh);

  const items = [];
  const emitters = [];

  function elemId(element) {
    return element === 'water' ? 2 : element === 'ice' ? 1 : 0;
  }

  function elemColor(element) {
    if (element === 'water') return [0.42, 0.88, 1.88];
    return element === 'ice' ? [0.36, 1.15, 1.95] : [1.85, 0.88, 0.24];
  }

  function pushItem(it) {
    if (items.length >= maxItems) items.shift();
    items.push(it);
  }

  /** Spawn an inward suction streamer pulling into (cx, cy, cz). */
  function spawnSuctionRay(cx, cy, cz, radius, element, {
    life = 0.26,
    length = 0.65,
    width = 0.062,
    gain = 0.85,
  } = {}) {
    const theta = rng() * TAU;
    const u = rng() * 2 - 1;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    const dx = Math.cos(theta) * s;
    const dy = u * 0.72;
    const dz = Math.sin(theta) * s;
    const dl = Math.hypot(dx, dy, dz) || 1;
    const nx = dx / dl, ny = dy / dl, nz = dz / dl;
    const r0 = radius * (0.72 + rng() * 0.50);
    const col = elemColor(element);
    pushItem({
      kind: 0,
      cx, cy, cz,
      nx, ny, nz,
      r0,
      r1: Math.max(0.10, radius * 0.08),
      len: length * (0.75 + rng() * 0.50),
      wid: width * (0.78 + rng() * 0.42),
      r: col[0] * gain, g: col[1] * gain, b: col[2] * gain,
      age: 0, life: life * (0.82 + rng() * 0.35),
      seed: rng(),
      elem: elemId(element),
    });
  }

  /** Continuous inward charge-gather emitter (for Charged Meteor / Grand Glacial Spear). ring: false, the streamers
   *  alone (no contracting ring at 62%: a gathering made again and again, as into her hand, would ring each time). */
  function chargeGather(pos, {
    element = 'fire',
    radius = 2.4,
    duration = 0.78,
    rate = 32,
    ring = true,
  } = {}) {
    const [cx, cy, cz] = pos;
    emitters.push({
      cx, cy, cz,
      element,
      radius,
      age: 0,
      duration,
      rate,
      acc: 0,
      ringSent: !ring,
    });
    for (let i = 0; i < 6; i++) {
      spawnSuctionRay(cx, cy, cz, radius, element, { life: 0.28, length: 0.74, width: 0.055, gain: 0.82 });
    }
  }

  /** Crisp launch-release singularity snap at palm when projectile fires! */
  function launchSnap(pos, { element = 'fire', scale = 1.0, heavy = false } = {}) {
    const [cx, cy, cz] = pos;
    const col = elemColor(element);
    pushItem({
      kind: 2,
      cx, cy, cz,
      ang: (rng() - 0.5) * 0.25,
      aspect: heavy ? 2.15 : 1.75,
      s0: (heavy ? 1.55 : 0.88) * scale,
      s1: (heavy ? 2.55 : 1.38) * scale,
      r: col[0] * 0.95, g: col[1] * 0.95, b: col[2] * 0.95,
      age: 0, life: heavy ? 0.13 : 0.085,
      seed: rng(),
      elem: elemId(element),
    });
  }

  /** Pre-detonation vacuum implosion + Anamorphic Sakuga Impact Star Flash! */
  function implode(pos, {
    element = 'fire',
    scale = 1.0,
    heavy = false,
  } = {}) {
    const [cx, cy, cz] = pos;
    const col = elemColor(element);
    const elem = elemId(element);

    // 1) Anamorphic Sakuga Impact Star Flash right at impact singularity
    pushItem({
      kind: 2,
      cx, cy: cy + (heavy ? 0.85 : 0.45), cz,
      ang: (rng() - 0.5) * 0.18,
      aspect: heavy ? 2.75 : 2.0,
      s0: (heavy ? 2.1 : 1.15) * scale,
      s1: (heavy ? 3.8 : 1.95) * scale,
      r: col[0] * (heavy ? 1.05 : 0.85),
      g: col[1] * (heavy ? 1.05 : 0.85),
      b: col[2] * (heavy ? 1.05 : 0.85),
      age: 0,
      life: heavy ? 0.17 : 0.10,
      seed: rng(),
      elem,
    });

    // 2) Rapid inward-collapsing Vacuum Singularity Ring (strongest on heavy!)
    if (heavy) {
      pushItem({
        kind: 1,
        cx, cy: cy + 0.85, cz,
        ang: rng() * TAU,
        s0: 3.6 * scale,
        s1: 0.36 * scale,
        r: col[0] * 0.92, g: col[1] * 0.92, b: col[2] * 0.92,
        age: 0, life: 0.15,
        seed: rng(),
        elem,
      });
    }

    // 3) Burst of razor-fast inward implosion needles sucking into the blast center
    const count = heavy ? 14 : 6;
    const rad = (heavy ? 4.0 : 2.0) * scale;
    for (let i = 0; i < count; i++) {
      spawnSuctionRay(cx, cy + (heavy ? 0.75 : 0.35), cz, rad, element, {
        life: heavy ? 0.16 : 0.10,
        length: (heavy ? 1.18 : 0.62) * scale,
        width: (heavy ? 0.082 : 0.052) * scale,
        gain: heavy ? 0.98 : 0.80,
      });
    }
  }

  function update(dt) {
    // 1) Step active charge-gather emitters
    for (let i = emitters.length - 1; i >= 0; i--) {
      const e = emitters[i];
      e.age += dt;
      const u = clamp(e.age / Math.max(0.01, e.duration), 0, 1);
      e.acc += dt * e.rate * (0.65 + 1.10 * u * u);
      while (e.acc >= 1) {
        e.acc -= 1;
        spawnSuctionRay(e.cx, e.cy, e.cz, e.radius * (1.05 - 0.32 * u), e.element, {
          life: 0.24 - 0.07 * u,
          length: 0.58 + 0.48 * u,
          width: 0.048 + 0.026 * u,
          gain: 0.72 + 0.42 * u,
        });
      }
      // Contracting vacuum ring right before release (at 62% of charge!)
      if (!e.ringSent && u >= 0.62) {
        e.ringSent = true;
        const col = elemColor(e.element);
        pushItem({
          kind: 1,
          cx: e.cx, cy: e.cy, cz: e.cz,
          ang: rng() * TAU,
          s0: e.radius * 0.72,
          s1: 0.16,
          r: col[0] * 0.82, g: col[1] * 0.82, b: col[2] * 0.82,
          age: 0, life: Math.max(0.14, e.duration * 0.36),
          seed: rng(),
          elem: elemId(e.element),
        });
      }
      if (e.age >= e.duration) emitters.splice(i, 1);
    }

    // 2) Step active visual items
    for (let i = items.length - 1; i >= 0; i--) {
      items[i].age += dt;
      if (items[i].age >= items[i].life) items.splice(i, 1);
    }

    const n = items.length;
    geo.instanceCount = n;
    mesh.visible = n > 0;
    if (n === 0) return;

    for (let i = 0; i < n; i++) {
      const it = items[i];
      const u = clamp(it.age / it.life, 0, 1);
      const j = i * 4;
      if (it.kind === 0) {
        // Accelerating inward suction (easeInQuad -> pulls harder as it hits core!)
        const pull = u * u;
        const curR = it.r0 + (it.r1 - it.r0) * pull;
        const px = it.cx + it.nx * curR;
        const py = it.cy + it.ny * curR;
        const pz = it.cz + it.nz * curR;
        const curLen = it.len * (0.55 + 0.85 * Math.sin(u * Math.PI));
        const alpha = Math.sin(u * Math.PI) * (1.0 - 0.15 * u);
        posArr[j] = px; posArr[j + 1] = py; posArr[j + 2] = pz; posArr[j + 3] = curLen;
        // Point +X head inward toward core!
        dirArr[j] = -it.nx; dirArr[j + 1] = -it.ny; dirArr[j + 2] = -it.nz; dirArr[j + 3] = it.wid;
        colArr[j] = it.r; colArr[j + 1] = it.g; colArr[j + 2] = it.b; colArr[j + 3] = alpha;
        metaArr[j] = 0; metaArr[j + 1] = u; metaArr[j + 2] = it.seed; metaArr[j + 3] = it.elem;
      } else if (it.kind === 1) {
        // Contracting Vacuum Singularity Ring (collapses smoothly inward, snaps out at end)
        const shrink = 1.0 - Math.pow(1.0 - u, 2.2);
        const curS = it.s0 + (it.s1 - it.s0) * shrink;
        const alpha = Math.min(1, u * 5.0) * Math.pow(1.0 - u, 0.55);
        posArr[j] = it.cx; posArr[j + 1] = it.cy; posArr[j + 2] = it.cz; posArr[j + 3] = curS;
        dirArr[j] = it.ang + u * 0.9; dirArr[j + 1] = 0; dirArr[j + 2] = 0; dirArr[j + 3] = 1.0;
        colArr[j] = it.r; colArr[j + 1] = it.g; colArr[j + 2] = it.b; colArr[j + 3] = alpha;
        metaArr[j] = 1; metaArr[j + 1] = u; metaArr[j + 2] = it.seed; metaArr[j + 3] = it.elem;
      } else {
        // Anamorphic Sakuga Impact Star Flash: explosive snap-in, razor fast crisp fade!
        const pop = Math.pow(u, 0.35);
        const curS = it.s0 + (it.s1 - it.s0) * pop;
        const alpha = Math.pow(1.0 - u, 1.85);
        posArr[j] = it.cx; posArr[j + 1] = it.cy; posArr[j + 2] = it.cz; posArr[j + 3] = curS;
        dirArr[j] = it.ang; dirArr[j + 1] = 0; dirArr[j + 2] = 0; dirArr[j + 3] = it.aspect;
        colArr[j] = it.r; colArr[j + 1] = it.g; colArr[j + 2] = it.b; colArr[j + 3] = alpha;
        metaArr[j] = 2; metaArr[j + 1] = u; metaArr[j + 2] = it.seed; metaArr[j + 3] = it.elem;
      }
    }
    posBuf.needsUpdate = dirBuf.needsUpdate = colBuf.needsUpdate = metaBuf.needsUpdate = true;
  }

  function setFog(f) {
    if (f && f.density !== undefined) uFogD.value = f.density;
  }

  function clear() {
    items.length = 0;
    emitters.length = 0;
    geo.instanceCount = 0;
    mesh.visible = false;
  }

  function isActive() {
    return items.length > 0 || emitters.length > 0;
  }

  function warm(renderer) {
    if (!renderer) return;
    const tmpScene = new THREE.Scene();
    const tmpCam = new THREE.PerspectiveCamera(45, 1, 0.1, 20);
    tmpCam.position.set(0, 2, 4);
    const prevVis = mesh.visible;
    mesh.visible = true;
    tmpScene.add(mesh);
    renderer.compile(tmpScene, tmpCam);
    mesh.visible = prevVis;
    object.add(mesh);
  }

  return { object, chargeGather, launchSnap, implode, update, setFog, clear, isActive, warm };
}
