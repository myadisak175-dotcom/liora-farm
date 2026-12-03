/* ==========================================================================
   vivi-combo-ue5-fx.js  —  UE5 VFX Remake of Vivi's Basic Magic Combo & Piercing
   Lance Throw ("เอาท่าโจมตีคอมโบพื้นฐาน ท่าปาหอก กับปาหอกขึ้นฟ้า มาทำใหม่เป็น style ue5
   ของเราค่ะ": Aqua-Ice + White-Ice HDR core + Deep Abyssal Navy contrast backing +
   Celestial Gold star accents + 3D Clear Air-Shear Prismatic Refraction + 3D Curl-Fluid).

   One job: drop-in UE5 replacement for createMagicComboFx(), driven by magic-combo.js
   with zero changes to Vivi's animations, timings, homing, or sounds:
     - Casts 1..4 + Rising Cast: 3D sculpted Soulercoaster aqua-ice slash arcs (dual
       NormalBlending abyssal shadow wake + AdditiveBlending FBM-eroded HDR core)
       paired with 3D clear air-shear blades/cones (`vfx-air-shear.js`) that bend
       and prismatically disperse background light!
     - Homing Bolts ('orb') & Finisher Sphere ('big'): 3D hydro-spindle & inverted-
       Fresnel vortex sphere with orbiting 3D gyro-rings, curling fluid droplets, and
       finisher explosion (`airShear.dome` + `waves.energy` + physics `waves.smoke`
       frost-vapor vortex + lingering `aftermath.fluid` & `aftermath.plasma`).
     - Piercing Lance ('lance') & 3-Layer Counter-Rotating Gate (`fx.gate`): keeps her
       3-layer counter-rotating rune-diamond-star circle that closes together across
       ★ → ★★ → ★★★ and her ornate spear (`assets/textures/lance-spear.webp`), upgraded
       with supersonic 3D Mach Cones (`airShear.cone`), HDR dark-sleeved rail-beam
       spine, 4-strand 3D double-helix Soulercoaster wake, and shock-slice air-blades!
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32, _internal as natureInternal } from './stylized-nature.js';

const { NOISE } = natureInternal;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// Vivi's Signature UE5 Aqua-Ice + Deep Abyssal Navy + Celestial Gold Palette
export const VIVI_UE5_PALETTE = {
  core:   '#f4ffff',   // white-ice heart (multiplied to >1.0 HDR in shaders)
  mid:    '#38e8ff',   // luminous aqua-cyan
  edge:   '#0c7be6',   // deep glacier sapphire
  abyss:  '#031026',   // Riot/UE5 NormalBlending dark contrast backing
  gold:   '#ffe07d',   // celestial gold stars & rune accents
  vapor:  '#dff8ff',   // cold condensation mist top
  vaporD: '#15426e',   // cold condensation mist shadow
  light:  [0.25, 0.88, 1.0],
};

const SPEAR_URL = new URL('./assets/textures/lance-spear.webp', import.meta.url).href;

// ----------------------------------------------------------------------------
// 3D Curved Soulercoaster Slash / Wave Geometry
// u: 0 (tail) -> 1 (leading nose), v: -1 (inner wake) -> +1 (outer cutting lip)
// ----------------------------------------------------------------------------
function buildSoulerSlashGeometry(segU = 40, segV = 8, arc = Math.PI * 1.18) {
  const pos = [], uv = [], idx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0..1
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const ang = (u - 0.5) * arc;
      const sa = Math.sin(ang), ca = Math.cos(ang);
      const taper = Math.pow(Math.max(1e-4, Math.sin(u * Math.PI)), 0.55);
      const chord = 0.52 * taper;
      const r = (1.0 - chord) + v * chord;
      const camber = Math.sin(v * Math.PI) * 0.075 * taper;
      pos.push(sa * r, camber, ca * r);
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
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const SLASH_VS = /* glsl */`
attribute vec4 iTrs;     // xyz: world pos, w: radius
attribute vec4 iRot;     // x: yaw, y: pitch, z: roll, w: widthScale
attribute vec4 iLife;    // x: progress 0..1, y: power, z: seed, w: goldMix
varying vec2 vUv;
varying float vProg, vPow, vSeed, vGold;

mat3 rotYPR(float yaw, float pitch, float roll) {
  float cy = cos(yaw), sy = sin(yaw);
  float cp = cos(pitch), sp = sin(pitch);
  float cr = cos(roll), sr = sin(roll);
  mat3 Ry = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
  mat3 Rx = mat3(1.0, 0.0, 0.0, 0.0, cp, sp, 0.0, -sp, cp);
  mat3 Rz = mat3(cr, sr, 0.0, -sr, cr, 0.0, 0.0, 0.0, 1.0);
  return Ry * Rx * Rz;
}

void main() {
  if (iLife.y <= 0.003 || iTrs.w <= 0.01) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  mat3 R = rotYPR(iRot.x, iRot.y, iRot.z);
  vec3 sc = vec3(position.x * iTrs.w * iRot.w, position.y * iTrs.w * 0.35, position.z * iTrs.w);
  vec3 wp = iTrs.xyz + R * sc;
  vUv = uv;
  vProg = iLife.x;
  vPow = iLife.y;
  vSeed = iLife.z;
  vGold = iLife.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

// Pass A: NormalBlending Abyssal Navy Shadow Backing (makes casts pop in bright daylight!)
const SLASH_SHADOW_FS = /* glsl */`
${NOISE}
uniform float uT;
uniform vec3 uAbyss, uEdge;
varying vec2 vUv;
varying float vProg, vPow, vSeed, vGold;

void main() {
  float n1 = noise2(vec2(vUv.x * 7.5 - uT * 11.0 + vSeed * 5.3, vUv.y * 5.0));
  float n2 = noise2(vec2(vUv.x * 15.0 - uT * 16.0, vUv.y * 9.0 + 1.9));
  float flow = n1 * 0.65 + n2 * 0.35;

  // Sweep reveal along u + step erosion over vProg
  float sweep = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
  float chordMask = smoothstep(0.06, 0.42, vUv.y) * (1.0 - smoothstep(0.94, 1.0, vUv.y));
  float erode = smoothstep(vProg * 0.68, vProg * 0.68 + 0.28, flow + vUv.y * 0.45);
  float a = sweep * chordMask * erode * vPow * 0.68;
  if (a <= 0.008) discard;

  vec3 col = mix(uAbyss, uEdge * 0.42, smoothstep(0.55, 0.95, vUv.y));
  gl_FragColor = vec4(col, clamp(a, 0.0, 0.82));
}`;

// Pass B: AdditiveBlending HDR White-Ice + Aqua-Cyan + Gold-Glint Soulercoaster Crest!
const SLASH_HDR_FS = /* glsl */`
${NOISE}
uniform float uT, uBoost;
uniform vec3 uCore, uMid, uEdge, uGold;
varying vec2 vUv;
varying float vProg, vPow, vSeed, vGold;

void main() {
  float n1 = noise2(vec2(vUv.x * 8.5 - uT * 13.0 + vSeed * 6.1, vUv.y * 6.5));
  float n2 = noise2(vec2(vUv.x * 18.0 - uT * 20.0, vUv.y * 13.0 - 2.4));
  float streak = n1 * 0.62 + n2 * 0.38;

  float horn = pow(max(1e-4, sin(vUv.x * 3.14159265)), 0.55);
  float lip = exp(-pow(max(1e-4, (0.93 - vUv.y) / 0.085), 2.0)) * horn;
  float subStream = exp(-pow(max(1e-4, abs(vUv.y - 0.66) / 0.11), 2.0)) * smoothstep(0.36, 0.85, streak) * horn;
  float body = smoothstep(0.18, 0.88, vUv.y) * (1.0 - smoothstep(0.95, 1.0, vUv.y)) * horn;
  float erode = smoothstep(vProg * 0.72, vProg * 0.72 + 0.25, streak + lip * 0.72);

  float val = (lip * 1.35 + subStream * 0.68 + body * 0.42 * streak) * erode * vPow;
  if (val <= 0.005) discard;

  vec3 aquaBody = mix(uEdge, uMid, clamp(vUv.y * 0.85 + streak * 0.35, 0.0, 1.0));
  vec3 crestCol = mix(uCore, uGold, vGold * smoothstep(0.62, 0.95, streak) * 0.45);
  vec3 col = mix(aquaBody * 1.15, crestCol * 1.85, clamp(lip * 1.15 + subStream * 0.45, 0.0, 1.0));
  gl_FragColor = vec4(col * val * uBoost, clamp(val, 0.0, 1.0));
}`;

export function createViviComboUe5Fx({
  airShear = null,
  waves = null,
  aftermath = null,
  heightAt = () => 0,
  seed = 20261208,
} = {}) {
  const rng = mulberry32(seed);
  const object = new THREE.Group();
  object.name = 'vivi-combo-ue5-fx';
  object.renderOrder = 20;

  const uTime = { value: 0 };
  const uBoost = { value: 1.0 }; // boosted slightly at night so bloom pops even richer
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

  function dirToYawPitch(dx, dy, dz) {
    const hl = Math.hypot(dx, dz);
    const yaw = hl > 1e-4 ? Math.atan2(dx, dz) : 0;
    const pitch = -Math.atan2(dy, Math.max(1e-4, hl));
    return [yaw, pitch];
  }

  // ==========================================================================
  // 1) Dual-Pass Instanced 3D Soulercoaster Slash Arcs & Flying Crescent Waves
  // ==========================================================================
  const MAX_SLASHES = 24;
  const baseSlashGeo = mark(buildSoulerSlashGeometry(40, 8));
  const slashGeo = mark(new THREE.InstancedBufferGeometry());
  slashGeo.index = baseSlashGeo.index;
  slashGeo.setAttribute('position', baseSlashGeo.attributes.position);
  slashGeo.setAttribute('uv', baseSlashGeo.attributes.uv);

  const slTrsArr  = new Float32Array(MAX_SLASHES * 4);
  const slRotArr  = new Float32Array(MAX_SLASHES * 4);
  const slLifeArr = new Float32Array(MAX_SLASHES * 4);
  const slAttrTrs  = new THREE.InstancedBufferAttribute(slTrsArr, 4).setUsage(THREE.DynamicDrawUsage);
  const slAttrRot  = new THREE.InstancedBufferAttribute(slRotArr, 4).setUsage(THREE.DynamicDrawUsage);
  const slAttrLife = new THREE.InstancedBufferAttribute(slLifeArr, 4).setUsage(THREE.DynamicDrawUsage);
  slashGeo.setAttribute('iTrs', slAttrTrs);
  slashGeo.setAttribute('iRot', slAttrRot);
  slashGeo.setAttribute('iLife', slAttrLife);
  slashGeo.instanceCount = 0;

  const slashShadowMesh = new THREE.Mesh(
    slashGeo,
    mark(new THREE.ShaderMaterial({
      uniforms: sharedU,
      vertexShader: SLASH_VS,
      fragmentShader: SLASH_SHADOW_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
    })),
  );
  slashShadowMesh.frustumCulled = false;
  slashShadowMesh.renderOrder = 21;
  slashShadowMesh.visible = false;
  object.add(slashShadowMesh);

  const slashHdrMesh = new THREE.Mesh(
    slashGeo,
    mark(new THREE.ShaderMaterial({
      uniforms: sharedU,
      vertexShader: SLASH_VS,
      fragmentShader: SLASH_HDR_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })),
  );
  slashHdrMesh.frustumCulled = false;
  slashHdrMesh.renderOrder = 22;
  slashHdrMesh.visible = false;
  object.add(slashHdrMesh);

  const slashPool = [];
  function spawnSlashArc(pos, opts = {}) {
    if (slashPool.length >= MAX_SLASHES) slashPool.shift();
    slashPool.push({
      x: pos.x, y: pos.y, z: pos.z,
      vx: opts.vx ?? 0, vy: opts.vy ?? 0, vz: opts.vz ?? 0,
      drag: opts.drag ?? 2.4,
      follow: opts.follow ?? null,
      offY: opts.offY ?? 0,
      r0: opts.r0 ?? 1.4,
      r1: opts.r1 ?? 2.4,
      yaw: opts.yaw ?? 0,
      pitch: opts.pitch ?? 0,
      roll: opts.roll ?? 0,
      spinYaw: opts.spinYaw ?? 0,
      spinRoll: opts.spinRoll ?? 0,
      widthScale: opts.widthScale ?? 1.0,
      goldMix: opts.goldMix ?? 0.35,
      t: -(opts.delay ?? 0),
      life: opts.life ?? 0.34,
      seed: rng(),
    });
  }

  // ==========================================================================
  // 2) Instanced Sparks, Crystalline Shards & Aqua Curl-Droplets (1 Draw Each)
  // ==========================================================================
  const quadGeo = mark(new THREE.PlaneGeometry(2, 2));
  const MAX_SPARKS = 320;
  const spGeo = mark(new THREE.InstancedBufferGeometry());
  spGeo.index = quadGeo.index;
  spGeo.setAttribute('position', quadGeo.attributes.position);
  const spAt   = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPARKS * 4), 4).setUsage(THREE.DynamicDrawUsage); // xyz, size
  const spVel  = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPARKS * 4), 4).setUsage(THREE.DynamicDrawUsage); // vx,vy,vz, drag
  const spTime = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPARKS * 4), 4).setUsage(THREE.DynamicDrawUsage); // born, life, kind (0=goldStar, 1=aquaStar, 2=aquaDrop, 3=iceShard), seed
  for (let i = 0; i < MAX_SPARKS; i++) spTime.setXYZW(i, -1000, 1, 0, 0);
  spGeo.setAttribute('aAt', spAt);
  spGeo.setAttribute('aVel', spVel);
  spGeo.setAttribute('aTime', spTime);
  spGeo.instanceCount = MAX_SPARKS;

  const sparkMesh = new THREE.Mesh(
    spGeo,
    mark(new THREE.ShaderMaterial({
      uniforms: sharedU,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute vec4 aAt, aVel, aTime;
        uniform float uT;
        varying vec2 vP;
        varying float vU, vKind, vSeed;
        void main() {
          float age = uT - aTime.x;
          float u = age / max(1e-3, aTime.y);
          if (age < 0.0 || u >= 1.0 || aAt.w <= 0.001) {
            gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
            return;
          }
          float drag = max(0.2, aVel.w);
          float travel = (1.0 - exp(-drag * age)) / drag;
          float grav = aTime.z > 1.5 && aTime.z < 2.5 ? 5.2 : (aTime.z > 2.5 ? 1.2 : 0.8);
          vec3 wp = aAt.xyz + aVel.xyz * travel - vec3(0.0, 0.5 * grav * age * age, 0.0);
          vec4 mv = viewMatrix * vec4(wp, 1.0);

          float tw = 0.78 + 0.22 * sin(uT * 24.0 + aTime.w * 43.0);
          float sz = aAt.w * smoothstep(0.0, 0.08, u) * pow(max(1e-4, 1.0 - u), 0.55) * tw;

          if (aTime.z > 2.5) {
            // Velocity-aligned razor ice shard!
            vec2 vd = (viewMatrix * vec4(aVel.xyz, 0.0)).xy;
            float vl = length(vd);
            vec2 dir = vl > 1e-4 ? vd / vl : vec2(1.0, 0.0);
            vec2 nrm = vec2(-dir.y, dir.x);
            mv.xy += (dir * position.x * 2.2 + nrm * position.y * 0.34) * sz;
          } else {
            float ang = aTime.w * 6.28318 + age * 2.5;
            float ca = cos(ang), sa = sin(ang);
            mv.xy += mat2(ca, -sa, sa, ca) * position.xy * sz;
          }
          vP = position.xy;
          vU = u;
          vKind = aTime.z;
          vSeed = aTime.w;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform float uBoost;
        uniform vec3 uCore, uMid, uEdge, uGold;
        varying vec2 vP;
        varying float vU, vKind, vSeed;
        void main() {
          float r = length(vP);
          if (r > 1.05) discard;
          vec2 q = abs(vP);
          float val = 0.0;
          vec3 col = uCore;

          if (vKind < 1.5) {
            // 0 = Celestial Gold 4-pt Star, 1 = Diamond Aqua-Ice 4-pt Star
            float star = max(0.0, 1.0 - (q.x * q.y * 28.0 + (q.x + q.y) * 0.92));
            float heart = 1.0 - smoothstep(0.0, 0.22, r);
            float halo = pow(max(1e-4, 1.0 - r), 2.4) * 0.45;
            val = clamp(star + heart + halo, 0.0, 1.0);
            vec3 tint = vKind < 0.5 ? uGold : uMid;
            col = mix(tint * 1.25, uCore * 1.95, clamp(heart + star * 0.55, 0.0, 1.0));
          } else if (vKind < 2.5) {
            // 2 = Glossy Aqua-Ice Fluid Bead
            float bead = 1.0 - smoothstep(0.28, 0.72, r);
            float spec = 1.0 - smoothstep(0.0, 0.24, length(vP - vec2(-0.18, 0.22)));
            val = bead;
            col = mix(uEdge * 1.1, uMid * 1.4, bead) + uCore * (spec * 1.6);
          } else {
            // 3 = Pointed Crystalline Ice Sliver
            float w = max(0.0, 1.0 - q.x);
            float body = 1.0 - smoothstep(w * 0.45, w + 0.04, q.y);
            float spine = 1.0 - smoothstep(0.0, 0.28, q.y);
            val = body;
            col = mix(uMid * 1.35, uCore * 2.0, spine * 0.85);
          }
          if (val <= 0.008) discard;
          gl_FragColor = vec4(col * val * uBoost, clamp(val, 0.0, 1.0));
        }`,
    })),
  );
  sparkMesh.frustumCulled = false;
  sparkMesh.renderOrder = 26;
  object.add(sparkMesh);

  let spCursor = 0;
  function emitSpark(pos, vx, vy, vz, size, life, kind = 0, drag = 2.8) {
    const i = spCursor;
    spCursor = (spCursor + 1) % MAX_SPARKS;
    spAt.setXYZW(i, pos.x, pos.y, pos.z, size);
    spVel.setXYZW(i, vx, vy, vz, drag);
    spTime.setXYZW(i, uTime.value, life, kind, rng());
    spAt.needsUpdate = spVel.needsUpdate = spTime.needsUpdate = true;
  }

  function burstParticles(at, count, speed, size, kind = 1) {
    for (let i = 0; i < count; i++) {
      const a = rng() * TAU;
      const z = rng() * 1.5 - 0.45;
      const r = Math.sqrt(Math.max(0, 1 - Math.min(1, z * z)));
      const sp = speed * (0.5 + 0.75 * rng());
      const k = kind === -1 ? (i % 4 === 0 ? 0 : (i % 3 === 0 ? 2 : 1)) : kind;
      emitSpark(
        at,
        Math.cos(a) * r * sp,
        z * sp + 0.8,
        Math.sin(a) * r * sp,
        size * (0.65 + 0.75 * rng()),
        0.38 + 0.42 * rng(),
        k,
        k === 3 ? 3.8 : 2.6,
      );
    }
  }

  // ==========================================================================
  // 3) Hand Glows & Starburst Flashes (Pooled Billboards)
  // ==========================================================================
  const glows = new Map();
  function makeGlowMesh(isBurst = false) {
    const mat = mark(new THREE.ShaderMaterial({
      uniforms: { ...sharedU, uSize: { value: 0.3 }, uK: { value: 0 }, uBurst: { value: isBurst ? 1 : 0 }, uSeed: { value: rng() } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        uniform float uSize;
        varying vec2 vP;
        void main() {
          vP = position.xy;
          vec4 mv = viewMatrix * modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          mv.xy += position.xy * uSize;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform float uT, uK, uBurst, uSeed, uBoost;
        uniform vec3 uCore, uMid, uEdge, uGold;
        varying vec2 vP;
        void main() {
          float r = length(vP);
          if (r > 1.05) discard;
          float ang = atan(vP.y, abs(vP.x) < 1e-6 ? 1e-6 : vP.x) + uT * (uBurst > 0.5 ? 1.5 : 4.2) + uSeed * 6.28;
          vec2 rq = abs(vec2(cos(ang), sin(ang)) * r);
          float star4 = max(0.0, 1.0 - (rq.x * rq.y * 36.0 + (rq.x + rq.y) * 0.92));
          float rays = uBurst > 0.5 ? pow(0.5 + 0.5 * cos(ang * 8.0), 6.0) * (1.0 - smoothstep(0.1, 0.95, r)) : 0.0;
          float core = exp(-r * 6.2);
          float halo = pow(max(1e-4, 1.0 - r), 2.4) * 0.52;
          float val = (core * 1.3 + star4 * 0.95 + rays * 0.85 + halo) * uK;
          if (val <= 0.005) discard;
          vec3 col = mix(uMid * 1.15, uCore * 1.95, clamp(core + star4 * 0.65, 0.0, 1.0));
          col = mix(col, uGold * 1.65, star4 * 0.28);
          gl_FragColor = vec4(col * val * uBoost, clamp(val, 0.0, 1.0));
        }`,
    }));
    const m = new THREE.Mesh(quadGeo, mat);
    m.frustumCulled = false;
    m.visible = false;
    m.renderOrder = 25;
    object.add(m);
    return m;
  }

  const burstFlashes = Array.from({ length: 8 }, () => ({ mesh: makeGlowMesh(true), t: 1, life: 0.28, size: 1 }));
  function triggerFlash(at, size = 1.2, life = 0.26) {
    const b = burstFlashes.find(o => o.t >= 1) || burstFlashes[0];
    b.t = 0; b.life = life; b.size = size;
    b.mesh.position.copy(at);
    b.mesh.visible = true;
  }

  // ==========================================================================
  // 4) Dual-Layer Camera-Facing Soulercoaster Ribbons (Hand Trails & Bolt Tails)
  // ==========================================================================
  const RIB_PTS = 22;
  function makeSoulerRibbon(width = 0.18, life = 0.22, goldTint = 0.0) {
    const geo = mark(new THREE.BufferGeometry());
    const pos = new Float32Array(RIB_PTS * 6);
    const uv  = new Float32Array(RIB_PTS * 4);
    const idx = [];
    for (let i = 0; i < RIB_PTS; i++) {
      uv[i * 4] = uv[i * 4 + 2] = i / (RIB_PTS - 1);
      uv[i * 4 + 1] = -1;
      uv[i * 4 + 3] = 1;
    }
    for (let i = 0; i < RIB_PTS - 1; i++) {
      idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);

    const mat = mark(new THREE.ShaderMaterial({
      uniforms: { ...sharedU, uGoldTint: { value: goldTint } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        ${NOISE}
        uniform float uT, uBoost, uGoldTint;
        uniform vec3 uCore, uMid, uEdge, uAbyss, uGold;
        varying vec2 vUv;
        void main() {
          float y = abs(vUv.y);
          float u = vUv.x; // 0 = newest head, 1 = oldest tail
          float n = noise2(vec2(u * 8.0 - uT * 14.0, vUv.y * 3.5));
          float taper = smoothstep(0.0, 0.06, u) * pow(max(1e-4, 1.0 - u), 1.15);
          float erode = smoothstep(u * 0.65, u * 0.65 + 0.35, n + (1.0 - y) * 0.55);

          // Dark abyssal outer backing + white-hot inner spine (premultiplied CustomBlending!)
          float outer = (1.0 - smoothstep(0.55, 1.0, y)) * taper * erode;
          float spine = exp(-y * 4.2) * taper * erode;
          if (outer <= 0.006) discard;

          vec3 tintMid = mix(uMid, uGold, uGoldTint);
          vec3 tintEdge = mix(uEdge, uGold * 0.65, uGoldTint);
          vec3 hdr = mix(tintEdge * 1.1, tintMid * 1.45, smoothstep(0.8, 0.2, y)) + uCore * (spine * 1.85 * uBoost);
          vec3 col = mix(uAbyss * outer * 0.55, hdr * outer, clamp(spine * 1.35 + 0.32, 0.0, 1.0));
          float alpha = clamp(outer * 0.52 * (1.0 - spine * 0.65), 0.0, 0.72);
          gl_FragColor = vec4(col, alpha);
        }`,
    }));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 23;
    object.add(mesh);
    return { mesh, geo, width, life, key: null, used: false, seen: false, pts: [] };
  }

  const ribbons = Array.from({ length: 12 }, (_, i) => makeSoulerRibbon(0.20, 0.24, i % 4 === 3 ? 0.65 : 0.0));
  function takeRibbon(width, life, key = null) {
    if (key !== null) {
      const found = ribbons.find(r => r.key === key);
      if (found) return found;
    }
    const r = ribbons.find(o => !o.used && o.pts.length === 0) || ribbons.find(o => !o.used) || ribbons[0];
    r.width = width; r.life = life; r.key = key; r.used = true; r.seen = true; r.pts.length = 0;
    return r;
  }
  function feedRibbon(r, at) {
    r.seen = true; r.used = true;
    const head = r.pts[0];
    if (head && head.age < 0.007) { head.at.copy(at); return; }
    r.pts.unshift({ at: at.clone(), age: 0 });
    if (r.pts.length > RIB_PTS) r.pts.length = RIB_PTS;
  }

  // ==========================================================================
  // 5) 3D Projectiles: Hydro-Ice Spindle Bolts ('orb') & Finisher Vortex ('big')
  // ==========================================================================
  const spindleGeo = mark(new THREE.OctahedronGeometry(1, 2));
  spindleGeo.scale(0.42, 0.42, 1.55); // sleek aerodynamic 3D bolt aligned along +Z!
  const sphereGeo = mark(new THREE.SphereGeometry(1, 22, 16));

  function makeOrbSlot(isBig = false) {
    const group = new THREE.Group();
    group.visible = false;
    object.add(group);

    const coreMat = mark(new THREE.ShaderMaterial({
      uniforms: { ...sharedU, uBig: { value: isBig ? 1 : 0 }, uK: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */`
        varying vec3 vN, vV;
        varying vec2 vUv;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vN = normalize(mat3(modelMatrix) * normal);
          vV = normalize(cameraPosition - wp.xyz);
          vUv = uv;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */`
        ${NOISE}
        uniform float uT, uBig, uK, uBoost;
        uniform vec3 uCore, uMid, uEdge, uAbyss, uGold;
        varying vec3 vN, vV;
        varying vec2 vUv;
        void main() {
          float ndv = abs(dot(normalize(vN), normalize(vV)));
          float fres = pow(max(1e-4, 1.0 - ndv), 2.1);
          float n = noise2(vec2(vUv.x * 6.0 + uT * 9.0, vUv.y * 6.0 - uT * 12.0));
          if (uBig > 0.5) {
            // Finisher Vortex Sphere: deep abyssal black-blue core rimmed by blazing HDR aqua-gold corona!
            float corona = smoothstep(0.32, 0.92, fres + n * 0.25);
            vec3 col = mix(uAbyss, mix(uEdge, uMid, corona) * 1.5 + uCore * (pow(fres, 3.5) * 2.1 * uBoost), corona);
            float a = clamp((0.78 * (1.0 - corona) + 0.35 * corona) * uK, 0.0, 0.88);
            gl_FragColor = vec4(col * uK, a);
          } else {
            // Sleek 3D Hydro-Spindle Bolt: white-hot nose & heart + luminous aqua sheath!
            float heart = smoothstep(0.28, 0.88, ndv);
            vec3 hdr = mix(uEdge * 1.15, uMid * 1.55, n) + uCore * (heart * 1.95 * uBoost);
            float a = clamp(0.45 * (1.0 - heart) * uK, 0.0, 0.65);
            gl_FragColor = vec4(hdr * uK, a);
          }
        }`,
    }));
    const mesh = new THREE.Mesh(isBig ? sphereGeo : spindleGeo, coreMat);
    mesh.renderOrder = 24;
    group.add(mesh);

    // Halo billboard for crisp glow even at distance
    const halo = makeGlowMesh(false);
    object.remove(halo);
    halo.visible = true;
    group.add(halo);

    return {
      group, mesh, coreMat, halo, isBig,
      live: false, k: 0, far: 0, lastFar: 0, gyroTimer: 0,
      dir: new THREE.Vector3(0, 0, 1),
      ribA: null, ribB: null,
    };
  }

  const smallOrbs = Array.from({ length: 8 }, () => makeOrbSlot(false));
  const bigOrbs   = Array.from({ length: 3 }, () => makeOrbSlot(true));

  // ==========================================================================
  // 6) 3-Layer Counter-Rotating Gate (`fx.gate`) + Supersonic Piercing Lance!
  // ==========================================================================
  const GATE_CFG = { open: 0.26, beat: 0.26, fire: 0.36, end: 0.20, reach: 1.45, spans: [0.68, 0.52], gap: 0.38, shut: 6, snap: 18, apart: 2.2 };

  function makeGateLayerMat(part, span) {
    return mark(new THREE.ShaderMaterial({
      uniforms: {
        ...sharedU,
        uOpen: { value: 0 }, uLevel: { value: 0 }, uBeat: { value: 0 },
        uFlash: { value: 0 }, uFade: { value: 0 }, uSpin: { value: 0 },
        uPart: { value: part }, uSpan: { value: span },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `
        uniform float uSpan;
        varying vec2 vP;
        void main() {
          vP = position.xy * ${GATE_CFG.reach.toFixed(2)} * uSpan;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        #define PI 3.14159265
        #define TAU 6.2831853
        uniform vec3 uCore, uMid, uEdge, uAbyss, uGold;
        uniform float uT, uBoost, uOpen, uLevel, uBeat, uFlash, uFade, uPart, uSpin;
        varying vec2 vP;

        float line(float d, float w) {
          float f = fwidth(d) * 1.25 + 0.0025;
          return 1.0 - smoothstep(w * 0.5, w * 0.5 + f, abs(d));
        }
        vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
        float hash1(float n) { return fract(sin(n * 78.233 + 4.7) * 43758.5453); }
        float drawn(float a, float at, float from) {
          float s = fract((a + PI) / TAU + from);
          return step(s, clamp((uOpen - at) * 2.6, 0.0, 1.0));
        }
        float runes(float r, float a, float r0, float r1, float n) {
          float v = (r - r0) / (r1 - r0);
          float s = (a / TAU + 0.5) * n, id = floor(s), u = fract(s);
          float h = hash1(id), h2 = hash1(id + 17.0);
          vec2 q = vec2((u - 0.5) * r * TAU / n / (r1 - r0), v - 0.5);
          float w = 0.13, g = line(q.x, w) * step(abs(q.y), 0.30);
          g = max(g, line(q.y - 0.2, w) * step(abs(q.x), 0.24) * step(0.45, h));
          g = max(g, line(length(q - vec2(0.0, -0.14)) - 0.12, w) * step(0.5, h2));
          g = max(g, line(q.y + q.x * 1.3, w) * step(abs(q.x), 0.2) * (1.0 - step(0.3, h)));
          return g * step(0.0, v) * step(v, 1.0);
        }
        float sq(vec2 p, float s) { vec2 q = abs(p); return max(q.x, q.y) - s; }
        float subSeal(vec2 p, float a0) {
          float d = length(p - vec2(cos(a0), sin(a0)) * 0.94);
          return max(max(line(d - 0.16, 0.020), line(d - 0.105, 0.013)), 1.0 - smoothstep(0.02, 0.045, d));
        }

        void main() {
          vec2 p = vP;
          float r = length(p);
          if (r > 1.44) discard;
          float a = atan(p.y, abs(p.x) < 1e-6 ? 1e-6 : p.x);
          float spinA = uSpin * 0.95, spinB = -uSpin * 1.35;

          float P1 = 1.0 - step(0.5, abs(uPart - 1.0));
          float P2 = 1.0 - step(0.5, abs(uPart - 2.0));
          float P3 = 1.0 - step(0.5, abs(uPart - 3.0));

          float L = 0.0;
          float goldMask = 0.0;

          // Layer 1: Outer twin rings + rotating rune band + 2 satellite seals (at ★★★) + orbiting comet!
          L = max(L, line(r - 1.0, 0.044) * drawn(a, 0.0, 0.0) * P1);
          L = max(L, line(r - 0.932, 0.017) * drawn(a, 0.06, 0.5) * P1);
          float rn = runes(r, a + spinA, 0.765, 0.905, 26.0) * step(0.28, uOpen) * P1;
          L = max(L, rn);

          float three = step(2.5, uLevel);
          float sats = max(subSeal(p, 2.5 - spinA), subSeal(p, 3.75 - spinA)) * three * P1;
          L = max(L, sats);
          goldMask = max(goldMask, sats);

          // Layer 2: Interlocking counter-rotating diamond & square!
          L = max(L, line(r - 0.73, 0.024) * drawn(a, 0.14, 0.25) * P2);
          vec2 q = rot(p, spinB * 0.55);
          float fig = min(abs(sq(rot(q, PI * 0.25), 0.516)), abs(sq(q, 0.47)));
          float came = smoothstep(0.12, 0.50, uOpen);
          L = max(L, line(fig, 0.024) * came * P2);
          goldMask = max(goldMask, line(abs(sq(rot(q, PI * 0.25), 0.516)), 0.022) * came * P2 * 0.65);

          // Layer 3: Inner octagram star + central launch aperture!
          L = max(L, line(r - 0.47, 0.018) * came * P3);
          L = max(L, line(r - 0.17, 0.022) * drawn(a, 0.25, 0.6) * P3);
          vec2 q2 = rot(p, -spinB * 1.15);
          float star8 = line(min(abs(sq(q2, 0.238)), abs(sq(rot(q2, PI * 0.25), 0.238))), 0.018) * came * P3;
          L = max(L, star8);
          goldMask = max(goldMask, star8 * 0.75);

          // Orbiting golden-ice comet around outer rim!
          float tail = clamp((fract((a - uT * 3.6) / TAU + 0.5) - 0.66) / 0.34, 0.0, 1.0);
          float comet = line(r - 1.09, 0.014 + 0.058 * tail) * tail * tail * max(max(1.0 - uOpen, uBeat), three * 0.85) * P1;
          L = max(L, comet);
          goldMask = max(goldMask, comet);

          // Release star flare!
          float starFlare = (exp(-abs(p.y) * 38.0) * exp(-abs(p.x) * 1.6) + exp(-abs(p.x) * 38.0) * exp(-abs(p.y) * 2.4) + exp(-r * 5.5)) * uFlash * P1;

          // Soft abyssal contrast disc + aqua-ice halo so every glyph pops against bright sky!
          float halo = (exp(-abs(r - 0.97) * 9.5) * 0.62 * P1 + exp(-abs(r - 0.73) * 14.0) * 0.32 * P2 + exp(-r * 4.8) * 0.40 * P3)
            * smoothstep(0.0, 0.22, uOpen) * (1.0 + 0.55 * uBeat + 0.75 * uFlash);
          float abyssDisc = (1.0 - smoothstep(0.0, 1.06, r)) * smoothstep(0.0, 0.25, uOpen) * (1.0 - uFade) * 0.42 * P1;

          // Voronoi-cell breakup on fade!
          float bit = hash1(floor((a / TAU + 0.5) * 40.0) + floor(r * 14.0) * 41.0);
          float keep = step(uFade * 1.25 - r * 0.25, bit * 0.9 + 0.08);
          L *= keep;
          halo *= (1.0 - uFade);

          vec3 glyphTint = mix(uMid * 1.35, uGold * 1.55, clamp(goldMask, 0.0, 1.0));
          vec3 lineHdr = mix(glyphTint, uCore * 2.05, clamp(0.42 + 0.45 * uBeat + uFlash, 0.0, 1.0)) * L;
          vec3 glowHdr = mix(uEdge, uMid, 0.55) * halo * 1.15 + uCore * (starFlare * 2.1);
          vec3 col = uAbyss * abyssDisc + (lineHdr + glowHdr) * uBoost;
          float alpha = clamp(abyssDisc + L * 0.55 + halo * 0.22, 0.0, 0.85);
          if (alpha <= 0.004 && length(col) <= 0.005) discard;
          gl_FragColor = vec4(col, alpha);
        }`,
    }));
  }

  const gates = Array.from({ length: 2 }, () => {
    const mats = [makeGateLayerMat(1, 1), makeGateLayerMat(2, GATE_CFG.spans[0]), makeGateLayerMat(3, GATE_CFG.spans[1])];
    const root = new THREE.Mesh(quadGeo, mats[0]);
    root.frustumCulled = false;
    root.visible = false;
    root.renderOrder = 24;
    object.add(root);
    const ahead = GATE_CFG.spans.map((span, i) => {
      const m = new THREE.Mesh(quadGeo, mats[i + 1]);
      m.frustumCulled = false;
      m.scale.set(span, span, 1);
      m.renderOrder = 24;
      root.add(m);
      return m;
    });
    return {
      mesh: root, mats, ahead,
      live: false, open: 0, level: 0, beat: 0, fired: -1, fade: 1,
      radius: 0.4, want: 0.4, fresh: true, dust: 0,
      shut: 0, toShut: 0, told: false, spin: 0,
      openFor: GATE_CFG.open, shutRate: GATE_CFG.shut,
      dir: new THREE.Vector3(0, 0, 1),
    };
  });

  // Ornate Spear Texture + 3D Rail-Beam & 4-Strand Helical Soulercoaster Wake!
  const spearLoaded = { value: 0 };
  const spearTex = mark(new THREE.TextureLoader().load(SPEAR_URL, () => { spearLoaded.value = 1; }));
  spearTex.premultiplyAlpha = true;
  spearTex.anisotropy = 4;

  const LANCE_LEN = [0.78, 1.08, 1.44, 1.86];
  const LANCE_PTS = 10;
  const WAKE_PTS  = 68;

  function makeLanceSlot() {
    // 1) Spear strip (camera-aligned around spear axis, HDR ice-silver + dark aura)
    const sGeo = mark(new THREE.BufferGeometry());
    const sPos = new Float32Array(LANCE_PTS * 6);
    const sUv  = new Float32Array(LANCE_PTS * 4);
    const sIdx = [];
    for (let i = 0; i < LANCE_PTS; i++) {
      sUv[i * 4] = sUv[i * 4 + 2] = i / (LANCE_PTS - 1);
      sUv[i * 4 + 1] = 0; sUv[i * 4 + 3] = 1;
    }
    for (let i = 0; i < LANCE_PTS - 1; i++) sIdx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3).setUsage(THREE.DynamicDrawUsage));
    sGeo.setAttribute('uv', new THREE.BufferAttribute(sUv, 2));
    sGeo.setIndex(sIdx);

    const sMat = mark(new THREE.ShaderMaterial({
      uniforms: { ...sharedU, uMap: { value: spearTex }, uHas: spearLoaded, uHot: { value: 0 }, uK: { value: 1 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        ${NOISE}
        uniform sampler2D uMap;
        uniform float uT, uHas, uHot, uK, uBoost;
        uniform vec3 uCore, uMid, uEdge, uAbyss, uGold;
        varying vec2 vUv;
        void main() {
          float x = vUv.x;
          float y = abs(vUv.y * 2.0 - 1.0);
          // Procedural fallback spear + ornate lance-spear.webp!
          float shaft = (1.0 - smoothstep(0.05, 0.11, y)) * step(0.04, x) * step(x, 0.80);
          float head = (1.0 - smoothstep(-0.03, 0.04, y - 0.46 * (1.0 - (x - 0.72) / 0.28))) * step(0.72, x);
          float m = max(shaft, head);
          vec4 pic = mix(vec4(mix(uMid, uCore, 0.65) * m, m), texture2D(uMap, vUv), uHas);

          float flameN = noise2(vec2(x * 9.0 - uT * 18.0, y * 4.0));
          float ends = smoothstep(0.0, 0.08, x) * smoothstep(0.0, 0.05, 1.0 - x);
          float aura = exp(-y * 3.4) * ends * (0.65 + 0.55 * flameN);
          float darkSheath = exp(-y * 1.9) * ends * 0.42 * (1.0 - pic.a);

          vec3 spearHdr = mix(pic.rgb * 1.25, uCore * pic.a * 2.1, 0.35 + 0.55 * uHot);
          vec3 auraHdr = mix(uEdge, uMid, flameN) * (aura * (0.45 + 0.85 * uHot) * 1.45);
          vec3 col = uAbyss * darkSheath + (spearHdr + auraHdr) * uBoost;
          float a = clamp((pic.a * 0.88 + darkSheath) * uK, 0.0, 0.95);
          if (a <= 0.004 && length(col) <= 0.005) discard;
          gl_FragColor = vec4(col * uK, a);
        }`,
    }));
    const mesh = new THREE.Mesh(sGeo, sMat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 25;
    object.add(mesh);

    // 2) Standing Rail-Beam Spine + 4-Strand Double-Helix Soulercoaster Wake on Throw!
    function makeWakeStrip(pts, isBeam = false, isGold = false) {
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
        uniforms: { ...sharedU, uK: { value: 0 }, uIsBeam: { value: isBeam ? 1 : 0 }, uIsGold: { value: isGold ? 1 : 0 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */`
          ${NOISE}
          uniform float uT, uK, uBoost, uIsBeam, uIsGold;
          uniform vec3 uCore, uMid, uEdge, uAbyss, uGold;
          varying vec2 vUv;
          void main() {
            float y = abs(vUv.y);
            float n = noise2(vec2(vUv.x * 12.0 - uT * 20.0, vUv.y * 3.0));
            float ends = smoothstep(0.0, 0.06, vUv.x) * smoothstep(0.0, 0.14, 1.0 - vUv.x);
            float outer = (1.0 - smoothstep(0.45, 1.0, y)) * ends * uK;
            float spine = exp(-y * (uIsBeam > 0.5 ? 5.2 : 4.0)) * ends * uK * (0.75 + 0.4 * n);
            if (outer <= 0.005) discard;
            vec3 bodyTint = uIsGold > 0.5 ? uGold : uMid;
            vec3 hdr = mix(uEdge * 1.1, bodyTint * 1.55, smoothstep(0.85, 0.15, y)) + uCore * (spine * 2.15 * uBoost);
            vec3 col = uAbyss * (outer * 0.48 * (1.0 - spine)) + hdr * outer;
            gl_FragColor = vec4(col, clamp(outer * 0.45 * (1.0 - spine * 0.6), 0.0, 0.72));
          }`,
      }));
      const wm = new THREE.Mesh(g, mt);
      wm.frustumCulled = false;
      wm.visible = false;
      wm.renderOrder = isBeam ? 24 : 23;
      object.add(wm);
      return { mesh: wm, geo: g, mat: mt };
    }

    const beam = makeWakeStrip(12, true, false);
    const strands = [
      { ...makeWakeStrip(WAKE_PTS, false, false), phase: 0, r: 0.34, w: 0.15 },
      { ...makeWakeStrip(WAKE_PTS, false, false), phase: Math.PI, r: 0.34, w: 0.15 },
      { ...makeWakeStrip(WAKE_PTS, false, true),  phase: 1.57, r: 0.44, w: 0.075 },
      { ...makeWakeStrip(WAKE_PTS, false, true),  phase: 1.57 + Math.PI, r: 0.44, w: 0.075 },
    ];

    return {
      mesh, sGeo, sMat, beam, strands,
      live: false, k: 0, level: 0, grown: 0, long: LANCE_LEN[0],
      hot: 0, far: 0, launched: false, origin: new THREE.Vector3(),
      head: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, 1),
      beamAge: 99, wakeAge: 99, nextShearAt: 0, crackleT: 0,
    };
  }

  const lances = Array.from({ length: 3 }, makeLanceSlot);

  // Temp vectors
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), side = new THREE.Vector3(), toCam = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  let currentLook = 'water';

  function across(d) {
    if (Math.abs(d.y) < 0.94) X.crossVectors(UP, d).normalize();
    else X.set(1, 0, 0).cross(d).normalize();
    Y.crossVectors(d, X).normalize();
  }

  function layStrip(geo, count, ptAt, widthAt, camera) {
    const pos = geo.attributes.position;
    for (let i = 0; i < count; i++) {
      ptAt(i, tmp);
      ptAt(Math.max(0, i - 1), X);
      ptAt(Math.min(count - 1, i + 1), Y);
      Z.subVectors(Y, X);
      if (Z.lengthSq() < 1e-8) Z.set(0, 0, 1);
      toCam.subVectors(camera.position, tmp);
      side.crossVectors(Z, toCam);
      const sl = side.length();
      const w = sl > 1e-6 ? widthAt(i) / sl : 0;
      pos.setXYZ(i * 2, tmp.x - side.x * w, tmp.y - side.y * w, tmp.z - side.z * w);
      pos.setXYZ(i * 2 + 1, tmp.x + side.x * w, tmp.y + side.y * w, tmp.z + side.z * w);
    }
    pos.needsUpdate = true;
  }

  // ==========================================================================
  // Public Drop-In API for magic-combo.js
  // ==========================================================================
  const fx = {
    object,
    look(name) { currentLook = name || 'water'; },
    get current() { return currentLook; },

    glow(key, at, size = 0.25) {
      let g = glows.get(key);
      if (!g) {
        g = { mesh: makeGlowMesh(false), k: 0, size: 0.25, seen: false };
        glows.set(key, g);
      }
      g.mesh.position.copy(at);
      g.size = size * 1.45;
      g.seen = true;
    },

    trail(key, at) {
      const r = takeRibbon(0.22, 0.22, key);
      feedRibbon(r, at);
    },

    // Her 4 tapped basic combo releases + Rising Cast (n = 0..4)!
    cast(n, { hand, dir, feet, heading = 0, size = 1 }) {
      const d = dir ? dir.clone().normalize() : new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
      const [yaw, pitch] = dirToYawPitch(d.x, d.y, d.z);
      const center = tmp.copy(feet || hand);
      center.y += 1.05 * size;

      if (n === 0) {
        // 1 · ปัด: Right-to-left diagonal 3D Soulercoaster slash + Clear Air-Shear Blade!
        const origin = tmp2.copy(hand).addScaledVector(d, 0.35 * size);
        triggerFlash(hand, 0.95 * size, 0.18);
        spawnSlashArc(origin, {
          vx: d.x * 8, vy: d.y * 8, vz: d.z * 8,
          r0: 1.25 * size, r1: 2.35 * size, yaw, pitch, roll: 0.54, life: 0.30, goldMix: 0.35,
        });
        if (airShear) {
          airShear.threads(origin, { count: 18, dir: d, roll: 0.54, span: 1.9 * size, spread: 0.65, speed: 15, length: 2.2 * size, life: 0.44, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid });
          airShear.blade(origin, { r0: 1.5 * size, r1: 3.3 * size, camber: 0.85 * size, vel: [d.x * 16.5, d.y * 16.5, d.z * 16.5], roll: 0.54, life: 0.48, refract: 0.036, dispersion: 1.12, rimGain: 0.82, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid });
        }
        burstParticles(hand, 10, 6.5 * size, 0.09 * size, -1);
      } else if (n === 1) {
        // 2 · ปัดกลับ (and Running Spin-Leap): Counter-diagonal 3D Soulercoaster slash + Crossing Air-Shear Blade!
        const origin = tmp2.copy(center).addScaledVector(d, 0.45 * size);
        triggerFlash(hand, 1.05 * size, 0.20);
        spawnSlashArc(origin, {
          vx: d.x * 9, vy: d.y * 9, vz: d.z * 9,
          r0: 1.45 * size, r1: 2.75 * size, yaw, pitch, roll: -0.58, life: 0.34, goldMix: 0.42,
        });
        if (airShear) {
          airShear.threads(origin, { count: 22, dir: d, roll: -0.58, span: 2.2 * size, spread: 0.72, speed: 16.5, length: 2.5 * size, life: 0.48, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid });
          airShear.blade(origin, { r0: 1.7 * size, r1: 3.7 * size, camber: 0.95 * size, vel: [d.x * 17.5, d.y * 17.5, d.z * 17.5], roll: -0.58, life: 0.52, refract: 0.038, dispersion: 1.15, rimGain: 0.85, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid });
        }
        burstParticles(hand, 12, 7.2 * size, 0.095 * size, -1);
      } else if (n === 2) {
        // 3 · หมุนฟัน: 360-degree Helical Gyro-Slash Vortex wrapping Vivi + Twin Air-Shear Blades!
        spawnSlashArc(center, {
          follow: feet || null, offY: 1.08 * size,
          r0: 1.65 * size, r1: 2.95 * size, yaw, pitch: 0.06, roll: 0.14, spinYaw: 11.0, life: 0.42, goldMix: 0.45,
        });
        spawnSlashArc(center, {
          follow: feet || null, offY: 0.92 * size,
          r0: 1.45 * size, r1: 2.65 * size, yaw: yaw + 2.4, pitch: -0.05, roll: -0.18, spinYaw: 12.5, life: 0.38, delay: 0.04, goldMix: 0.25,
        });
        if (airShear) {
          airShear.threads(center, { count: 28, radial: true, speed: 15, length: 2.4 * size, life: 0.50, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid });
          airShear.blade(center, { r0: 2.1 * size, r1: 4.3 * size, camber: 1.05 * size, vel: [d.x * 18.5, 0.15, d.z * 18.5], roll: 0.05, life: 0.56, refract: 0.040, dispersion: 1.16, rimGain: 0.86, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid });
        }
        if (waves && feet) {
          waves.smoke([feet.x, feet.y + 0.12, feet.z], {
            radius: 3.8 * size, count: 14, size: 1.4 * size, life: 1.15, heat: 0.55, alpha: 0.22,
            sector: 0.55, yaw, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid, smoke: VIVI_UE5_PALETTE.vaporD,
          });
        }
        burstParticles(center, 18, 8.2 * size, 0.10 * size, -1);
      } else if (n === 3) {
        // 4 · ปล่อยพลัง (Two-Handed Finisher Release): X-Crossed Air-Shear Blades + Supersonic Mach Cone + Energy Crown!
        const origin = tmp2.copy(hand).addScaledVector(d, 0.4 * size);
        triggerFlash(origin, 1.85 * size, 0.28);
        spawnSlashArc(origin, { vx: d.x * 11, vy: d.y * 11, vz: d.z * 11, r0: 1.6 * size, r1: 3.2 * size, yaw, pitch, roll: 0.66, life: 0.40, goldMix: 0.55 });
        spawnSlashArc(origin, { vx: d.x * 11, vy: d.y * 11, vz: d.z * 11, r0: 1.6 * size, r1: 3.2 * size, yaw, pitch, roll: -0.66, life: 0.40, goldMix: 0.35 });
        if (airShear) {
          airShear.threads(origin, { count: 36, dir: d, roll: 0.66, span: 2.6 * size, spread: 0.85, speed: 19, length: 3.0 * size, life: 0.58, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid });
          airShear.blade(origin, { r0: 2.1 * size, r1: 4.5 * size, camber: 1.2 * size, vel: [d.x * 18, d.y * 18, d.z * 18], roll: 0.66, life: 0.62, refract: 0.042, dispersion: 1.18, rimGain: 0.90, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid });
          airShear.blade(origin, { r0: 2.1 * size, r1: 4.5 * size, camber: 1.2 * size, vel: [d.x * 18, d.y * 18, d.z * 18], roll: -0.66, life: 0.62, refract: 0.042, dispersion: 1.18, rimGain: 0.90, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.edge });
          airShear.cone(origin, { radius: 2.2 * size, length: 6.8 * size, dir: d, speed: 17.5, life: 0.56, refract: 0.036, dispersion: 1.12, rimGain: 0.72, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid });
        }
        if (waves && feet) {
          waves.energy([feet.x, feet.y + 0.08, feet.z], {
            radius: 3.6 * size, height: 1.35 * size, life: 0.52, splash: 18, sector: 0.55, yaw,
            core: VIVI_UE5_PALETTE.core, mid: VIVI_UE5_PALETTE.mid, edge: VIVI_UE5_PALETTE.edge, spray: VIVI_UE5_PALETTE.gold,
          });
        }
        burstParticles(origin, 26, 10.5 * size, 0.11 * size, -1);
      } else if (n === 4) {
        // เสยขึ้น (Rising Cast out of Roll): Steep Vertical Uppercut Slash + Vertical Air-Shear Blade!
        const origin = tmp2.copy(center).addScaledVector(d, 0.4 * size);
        triggerFlash(origin, 1.25 * size, 0.22);
        spawnSlashArc(origin, { vx: d.x * 10, vy: 2.4, vz: d.z * 10, r0: 1.45 * size, r1: 2.85 * size, yaw, pitch: -0.18, roll: 1.54, life: 0.36, goldMix: 0.45 });
        if (airShear) {
          airShear.threads(origin, { count: 22, dir: [d.x, 0.25, d.z], roll: 1.54, span: 2.2 * size, spread: 0.65, speed: 16.5, length: 2.6 * size, life: 0.50, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid });
          airShear.blade(origin, { r0: 1.8 * size, r1: 3.8 * size, camber: 1.0 * size, vel: [d.x * 16.5, 2.8, d.z * 16.5], roll: 1.54, life: 0.55, refract: 0.038, dispersion: 1.15, rimGain: 0.85, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid });
        }
        burstParticles(origin, 16, 8.0 * size, 0.10 * size, -1);
      }
    },

    shot(kind) {
      const look = currentLook;
      if (kind === 'lance') {
        const l = lances.find(o => !o.live && !o.mesh.visible && o.wakeAge > 0.7) || lances.find(o => !o.live) || lances[0];
        l.live = true; l.k = 1; l.level = 0; l.grown = 0; l.long = LANCE_LEN[0];
        l.hot = 0; l.far = 0; l.launched = false; l.beamAge = 99; l.wakeAge = 99; l.nextShearAt = 3.2; l.crackleT = 0;
        l.mesh.visible = true;
        return {
          look,
          get long() { return l.long; },
          size(level) { l.level = clamp(level, 0, 3); },
          place(at, dir, far = 0) {
            l.head.copy(at);
            l.dir.copy(dir).normalize();
            if (far > 0 && !l.launched) {
              // THE MOMENT THE LANCE IS THROWN THROUGH THE GATE!
              l.launched = true;
              l.origin.copy(at).addScaledVector(l.dir, -far);
              l.beamAge = 0;
              l.wakeAge = 0;
              const big = 0.75 + 0.16 * l.level;
              if (airShear) {
                airShear.threads(l.origin, {
                  count: Math.round(34 * big), dir: l.dir, roll: 0, span: 1.8 * big, spread: 0.58,
                  speed: 24, length: 3.8 * big, life: 0.65, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid,
                });
                airShear.cone(l.origin, {
                  radius: 2.6 * big, length: 9.2 * big, dir: l.dir, speed: 24.5, life: 0.78,
                  refract: 0.042, dispersion: 1.18, rimGain: 0.78, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid,
                });
                airShear.cone(l.origin, {
                  radius: 1.55 * big, length: 6.0 * big, dir: l.dir, speed: 26.5, life: 0.68, spinRoll: -4.2,
                  refract: 0.030, dispersion: 1.05, rimGain: 0.58, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.gold,
                });
              }
            }
            l.far = far;
            if (far > l.nextShearAt) {
              l.nextShearAt += 4.6;
              if (airShear) {
                airShear.blade(at, {
                  r0: 1.2 + 0.25 * l.level, r1: 2.5 + 0.45 * l.level, camber: 0.7,
                  vel: [l.dir.x * 14, l.dir.y * 14, l.dir.z * 14], roll: (rng() - 0.5) * TAU, life: 0.36,
                  refract: 0.028, dispersion: 1.05, rimGain: 0.62, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid,
                });
              }
              burstParticles(at, 5, 4.5, 0.075, 1);
            }
          },
          end(hit) {
            l.live = false;
            if (hit) { l.k = 0; l.mesh.visible = false; }
          },
        };
      }

      if (kind === 'wave' || kind === 'rise') {
        // Flying 3D Curved Soulercoaster Wave + Paired Travelling Air-Shear Blade!
        const isRise = kind === 'rise';
        const roll = isRise ? Math.PI * 0.5 : -0.18;
        const arc = {
          live: true, age: 0, lastShear: 0,
          pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, 1),
        };
        return {
          look,
          place(at, dir, far = 0) {
            arc.pos.copy(at);
            arc.dir.copy(dir).normalize();
            const [yaw, pitch] = dirToYawPitch(arc.dir.x, arc.dir.y, arc.dir.z);
            if (far - arc.lastShear >= 1.65 || arc.lastShear === 0) {
              arc.lastShear = Math.max(0.01, far);
              const grow = 1 + Math.min(0.45, far * 0.04);
              spawnSlashArc(at, {
                vx: arc.dir.x * 14, vy: arc.dir.y * 14, vz: arc.dir.z * 14,
                r0: (isRise ? 1.35 : 1.75) * grow, r1: (isRise ? 2.15 : 2.65) * grow,
                yaw, pitch, roll, life: 0.22, goldMix: 0.3,
              });
              if (airShear) {
                airShear.blade(at, {
                  r0: (isRise ? 1.5 : 1.95) * grow, r1: (isRise ? 2.6 : 3.4) * grow, camber: 0.8,
                  vel: [arc.dir.x * 15, arc.dir.y * 15, arc.dir.z * 15], roll, life: 0.28,
                  refract: 0.030, dispersion: 1.08, rimGain: 0.68, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid,
                });
              }
            }
            if (rng() < 0.45) emitSpark(at, (rng() - 0.5) * 2.5, 0.8 + rng() * 1.5, (rng() - 0.5) * 2.5, 0.08, 0.34, rng() < 0.3 ? 0 : 2);
          },
          end() { arc.live = false; },
        };
      }

      // 'orb' (Homing Bolt) or 'big' (Finisher Vortex Sphere)
      const isBig = kind === 'big';
      const pool = isBig ? bigOrbs : smallOrbs;
      const o = pool.find(s => !s.live && !s.group.visible) || pool[0];
      o.live = true; o.k = 1; o.far = 0; o.lastFar = 0; o.gyroTimer = 0;
      o.group.visible = true;
      o.mesh.scale.setScalar(isBig ? 0.46 : 0.22);
      o.halo.material.uniforms.uSize.value = isBig ? 1.05 : 0.48;
      o. halo.material.uniforms.uK.value = 1;
      o.ribA = takeRibbon(isBig ? 0.34 : 0.17, isBig ? 0.28 : 0.20);
      o.ribB = isBig ? takeRibbon(0.18, 0.24) : null;

      return {
        look,
        place(at, dir, far = 0) {
          o.group.position.copy(at);
          o.dir.copy(dir).normalize();
          tmp.copy(at).add(o.dir);
          o.mesh.lookAt(tmp);
          feedRibbon(o.ribA, at);
          if (o.ribB) {
            across(o.dir);
            const a = far * 2.8 + uTime.value * 12;
            tmp2.copy(at).addScaledVector(X, Math.cos(a) * 0.32).addScaledVector(Y, Math.sin(a) * 0.32);
            feedRibbon(o.ribB, tmp2);
          }
          const df = far - o.lastFar;
          if (df > 0.32) {
            o.lastFar = far;
            emitSpark(at, (rng() - 0.5) * 2.2, 0.5 + rng() * 1.2, (rng() - 0.5) * 2.2, isBig ? 0.12 : 0.075, 0.38, rng() < 0.28 ? 0 : 2);
            if (isBig && far - o.gyroTimer > 1.8) {
              o.gyroTimer = far;
              const [yw, pt] = dirToYawPitch(o.dir.x, o.dir.y, o.dir.z);
              spawnSlashArc(at, { r0: 0.85, r1: 1.55, yaw: yw, pitch: pt, roll: rng() * TAU, life: 0.24, goldMix: 0.5 });
              if (airShear) {
                airShear.blade(at, { r0: 1.1, r1: 2.2, camber: 0.5, vel: [o.dir.x * 10, o.dir.y * 10, o.dir.z * 10], roll: rng() * TAU, life: 0.28, refract: 0.026, dispersion: 1.0, rimGain: 0.55, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid });
              }
            }
          }
          o.far = far;
        },
        end(hit) {
          o.live = false;
          if (o.ribA) o.ribA.used = false;
          if (o.ribB) o.ribB.used = false;
          if (hit) { o.k = 0; o.group.visible = false; }
        },
      };
    },

    gate({ open = GATE_CFG.open, shut = GATE_CFG.shut } = {}) {
      const g = gates.find(o => !o.mesh.visible) || gates[0];
      g.live = true; g.open = 0; g.level = 0; g.beat = 0; g.fired = -1; g.fade = 0;
      g.fresh = true; g.dust = 0; g.shut = 0; g.toShut = 0; g.told = false; g.spin = rng() * 10;
      g.openFor = open; g.shutRate = shut;

      return {
        place(at, dir, radius) {
          g.mesh.position.copy(at);
          g.dir.copy(dir).normalize();
          across(g.dir);
          basis.makeBasis(X, Y, g.dir);
          g.mesh.quaternion.setFromRotationMatrix(basis);
          g.want = radius;
          if (g.fresh) {
            g.fresh = false;
            g.radius = radius;
            g.mesh.scale.setScalar(1e-4);
            g.mesh.visible = true;
          }
        },
        size(level) {
          const to = clamp(level, 0, 3);
          if (to > g.level) {
            g.beat = 1;
            // Crisp mini Schlieren air-dome pulse each star growth!
            if (airShear && g.mesh.visible) {
              airShear.dome(g.mesh.position, {
                radius: (1.4 + 0.45 * to), height: (1.2 + 0.35 * to), life: 0.36, echo: false,
                refract: 0.024, dispersion: 1.05, rimGain: 0.65, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid,
              });
            }
          }
          g.level = to;
          if (!g.told) g.toShut = to / 3;
        },
        close(k) { g.told = true; g.toShut = clamp(k, 0, 1); },
        fire() {
          if (g.fired >= 0 || !g.mesh.visible) return;
          g.fired = 0; g.live = false;
          const big = 0.75 + 0.14 * g.level;
          const at = g.mesh.position;
          const d = g.dir;
          triggerFlash(at, 2.2 * big, 0.28);
          across(d);
          const nShards = Math.round(24 * big);
          for (let i = 0; i < nShards; i++) {
            const a = rng() * TAU, ca = Math.cos(a), sa = Math.sin(a);
            side.copy(X).multiplyScalar(ca).addScaledVector(Y, sa);
            const sp = 6.5 + 8.5 * rng(), fwd = 2.0 + 5.5 * rng();
            tmp.copy(at).addScaledVector(side, g.radius * (0.85 + 0.35 * rng()));
            emitSpark(tmp, side.x * sp + d.x * fwd, side.y * sp + d.y * fwd, side.z * sp + d.z * fwd, (0.11 + 0.09 * rng()) * big, 0.32 + 0.22 * rng(), i % 4 === 0 ? 0 : 3, 3.6);
          }
        },
        end() { g.live = false; },
      };
    },

    burst(at, size = 0.75, sea = false) {
      const gy = heightAt(at.x, at.z);
      const isHeavy = size >= 1.25;
      triggerFlash(at, (isHeavy ? 2.4 : 1.35) * Math.min(1.8, size), isHeavy ? 0.34 : 0.22);
      burstParticles(at, Math.round((isHeavy ? 34 : 14) * Math.min(1.8, size)), (isHeavy ? 11 : 7) * Math.min(1.5, size), 0.095, sea ? 3 : -1);

      if (airShear) {
        if (isHeavy) {
          airShear.threads(at, { count: 34, radial: true, speed: 16.5, length: 2.8, life: 0.62, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid });
          airShear.dome([at.x, Math.max(gy + 0.15, at.y * 0.4 + gy * 0.6), at.z], {
            radius: 6.4 * Math.min(1.5, size * 0.65), height: 4.0 * Math.min(1.5, size * 0.65), life: 0.72, echo: true,
            refract: 0.040, dispersion: 1.18, rimGain: 0.82, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid,
          });
        } else {
          airShear.dome(at, {
            radius: 2.4 * Math.max(0.6, size), height: 1.7 * Math.max(0.6, size), life: 0.38, echo: false,
            refract: 0.025, dispersion: 1.05, rimGain: 0.62, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid,
          });
        }
      }

      if (isHeavy) {
        if (waves) {
          waves.energy([at.x, gy + 0.06, at.z], {
            radius: 4.8, height: 1.85, life: 0.68, splash: 32,
            core: VIVI_UE5_PALETTE.core, mid: VIVI_UE5_PALETTE.mid, edge: VIVI_UE5_PALETTE.edge, spray: VIVI_UE5_PALETTE.core,
          });
          waves.smoke([at.x, gy + 0.14, at.z], {
            radius: 5.8, count: 18, size: 1.9, life: 1.55, heat: 0.52, alpha: 0.24,
            core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid, smoke: VIVI_UE5_PALETTE.vaporD,
          });
        }
        if (aftermath) {
          aftermath.fluid([at.x, gy + 0.03, at.z], {
            radius: 3.2, duration: 2.8, count: 30, speed: 6.4,
            core: VIVI_UE5_PALETTE.abyss, rim: VIVI_UE5_PALETTE.mid, drop: VIVI_UE5_PALETTE.core,
          });
          aftermath.plasma([at.x, gy + 0.04, at.z], {
            radius: 2.7, duration: 2.3, pockets: 5, arcRate: 18,
            core: VIVI_UE5_PALETTE.core, mid: VIVI_UE5_PALETTE.mid, edge: VIVI_UE5_PALETTE.edge, scorch: VIVI_UE5_PALETTE.abyss,
          });
        }
      }
    },

    // Running Spin-Leap / Plunge Landing: Zero flat rings — 3D Air-Shear Dome + 3D Energy Crown + Rolling Cold Vapor!
    ring(at, radius = 2.4) {
      const gy = heightAt(at.x, at.z);
      triggerFlash(at, radius * 0.72, 0.26);
      burstParticles(at, 24, 8.5, 0.10, -1);
      if (airShear) {
        airShear.threads([at.x, gy + 0.8, at.z], { count: 26, radial: true, speed: 15, length: 2.4, life: 0.52, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid });
        airShear.dome([at.x, gy + 0.15, at.z], {
          radius: radius * 1.55, height: radius * 0.92, life: 0.62, echo: true,
          refract: 0.036, dispersion: 1.15, rimGain: 0.78, core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid,
        });
      }
      if (waves) {
        waves.energy([at.x, gy + 0.06, at.z], {
          radius: radius * 1.25, height: radius * 0.52, life: 0.58, splash: 24,
          core: VIVI_UE5_PALETTE.core, mid: VIVI_UE5_PALETTE.mid, edge: VIVI_UE5_PALETTE.edge, spray: VIVI_UE5_PALETTE.core,
        });
        waves.smoke([at.x, gy + 0.14, at.z], {
          radius: radius * 1.45, count: 16, size: 1.5, life: 1.35, heat: 0.48, alpha: 0.22,
          core: VIVI_UE5_PALETTE.core, edge: VIVI_UE5_PALETTE.mid, smoke: VIVI_UE5_PALETTE.vaporD,
        });
      }
    },

    motes(at, n = 1, from = 0.65, sea = false) {
      for (let i = 0; i < n; i++) {
        const a = rng() * TAU, z = rng() * 1.4 - 0.4, r = Math.sqrt(Math.max(0, 1 - Math.min(1, z * z)));
        tmp.set(at.x + Math.cos(a) * r * from, at.y + z * from, at.z + Math.sin(a) * r * from);
        emitSpark(tmp, (at.x - tmp.x) * 3.1, (at.y - tmp.y) * 3.1 + 0.45, (at.z - tmp.z) * 3.1, 0.07 + 0.03 * rng(), 0.40, sea && i % 2 === 0 ? 1 : 0, 2.8);
      }
    },

    setNight(on) { uBoost.value = on ? 1.22 : 1.0; },

    warm(renderer, camera) {
      if (!renderer || !camera) return;
      slashShadowMesh.visible = slashHdrMesh.visible = true;
      slashGeo.instanceCount = 1;
      renderer.compile(object, camera);
      slashGeo.instanceCount = 0;
      slashShadowMesh.visible = slashHdrMesh.visible = false;
    },

    update(dt, camera) {
      uTime.value += dt;

      // 1) Update 3D Soulercoaster Slash Arcs
      let sc = 0;
      for (let i = slashPool.length - 1; i >= 0; i--) {
        const s = slashPool[i];
        s.t += dt;
        if (s.t >= s.life) { slashPool.splice(i, 1); continue; }
        if (s.t < 0) continue;

        if (s.follow) {
          s.x = s.follow.x; s.y = s.follow.y + s.offY; s.z = s.follow.z;
        } else if (dt > 0) {
          const damp = Math.exp(-s.drag * dt);
          s.vx *= damp; s.vy *= damp; s.vz *= damp;
          s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        }
        s.yaw += s.spinYaw * dt;
        s.roll += s.spinRoll * dt;

        const u = clamp(s.t / s.life, 0, 1);
        const r = s.r0 + (s.r1 - s.r0) * (1 - Math.pow(1 - u, 2.6));
        const pow = smooth(0, 0.08, u) * Math.pow(1 - u, 0.72);
        const i4 = sc * 4;
        slTrsArr[i4] = s.x; slTrsArr[i4 + 1] = s.y; slTrsArr[i4 + 2] = s.z; slTrsArr[i4 + 3] = r;
        slRotArr[i4] = s.yaw; slRotArr[i4 + 1] = s.pitch; slRotArr[i4 + 2] = s.roll; slRotArr[i4 + 3] = s.widthScale;
        slLifeArr[i4] = u; slLifeArr[i4 + 1] = pow; slLifeArr[i4 + 2] = s.seed; slLifeArr[i4 + 3] = s.goldMix;
        sc++;
      }
      slashGeo.instanceCount = sc;
      slashShadowMesh.visible = slashHdrMesh.visible = sc > 0;
      if (sc > 0) {
        slAttrTrs.needsUpdate = slAttrRot.needsUpdate = slAttrLife.needsUpdate = true;
      }

      // 2) Update Hand Glows & Burst Flashes
      for (const g of glows.values()) {
        g.k = clamp(g.k + (g.seen ? dt / 0.045 : -dt / 0.075), 0, 1);
        g.seen = false;
        g.mesh.visible = g.k > 0.004;
        if (g.mesh.visible) {
          g.mesh.material.uniforms.uK.value = g.k;
          g.mesh.material.uniforms.uSize.value = g.size * (0.92 + 0.08 * Math.sin(uTime.value * 28));
        }
      }
      for (const b of burstFlashes) {
        if (b.t >= 1) continue;
        b.t = Math.min(1, b.t + dt / b.life);
        b.mesh.visible = b.t < 1;
        if (b.mesh.visible) {
          b.mesh.material.uniforms.uK.value = Math.pow(1 - b.t, 1.8);
          b.mesh.material.uniforms.uSize.value = b.size * (0.45 + 0.65 * (1 - Math.pow(1 - b.t, 3)));
        }
      }

      // 3) Update 3D Projectiles ('orb' & 'big')
      for (const list of [smallOrbs, bigOrbs]) {
        for (const o of list) {
          if (!o.group.visible) continue;
          if (!o.live) {
            o.k -= dt / 0.12;
            if (o.k <= 0) { o.group.visible = false; continue; }
          }
          o.coreMat.uniforms.uK.value = Math.max(0, o.k);
          o.halo.material.uniforms.uK.value = Math.max(0, o.k) * 0.85;
          o.mesh.rotation.z += dt * (o.isBig ? 5.5 : 14.0);
        }
      }

      // 4) Update 3-Layer Counter-Rotating Gates
      for (const g of gates) {
        if (!g.mesh.visible) continue;
        g.open = Math.min(1, g.open + dt / Math.max(0.05, g.openFor));
        g.beat = Math.max(0, g.beat - dt / GATE_CFG.beat);
        g.radius += (g.want - g.radius) * Math.min(1, dt * 16);

        let flash = 0, grow = 1;
        if (g.fired >= 0) {
          g.fired += dt;
          const f = Math.min(1, g.fired / GATE_CFG.fire);
          flash = (1 - f) * (1 - f);
          grow = 1 + 0.18 * (1 - Math.pow(1 - f, 3));
          g.fade = clamp((f - 0.32) / 0.68, 0, 1);
        } else if (!g.live) {
          g.fade = Math.min(1, g.fade + dt / GATE_CFG.end);
        }
        if (g.fade >= 1) { g.mesh.visible = false; continue; }

        if (g.live && g.open > 0.4) {
          g.dust -= dt;
          if (g.dust <= 0) {
            g.dust = 0.055;
            const a = rng() * TAU;
            across(g.dir);
            side.copy(X).multiplyScalar(Math.cos(a)).addScaledVector(Y, Math.sin(a));
            tmp.copy(g.mesh.position).addScaledVector(side, g.radius * (0.65 + 0.55 * rng()));
            emitSpark(tmp, side.x * 0.45, side.y * 0.45 + 0.35, side.z * 0.45, 0.055, 0.55, rng() < 0.35 ? 0 : 1, 2.0);
          }
        }

        const opened = 0.5 + 0.5 * (1 - Math.pow(1 - g.open, 3));
        const scGate = Math.max(1e-4, g.radius * GATE_CFG.reach * opened * (1 + 0.14 * g.beat * g.beat) * grow);
        g.mesh.scale.setScalar(scGate);

        const going = g.fired >= 0 || !g.live;
        g.shut += ((going ? 1 : g.toShut) - g.shut) * Math.min(1, dt * (going ? GATE_CFG.snap : g.shutRate));
        g.spin += dt * (1 + GATE_CFG.apart * (1 - g.shut));
        const gap = GATE_CFG.gap * g.radius * (1 - g.shut) * opened / scGate;
        g.ahead.forEach((m, idx) => { m.position.z = gap * (idx + 1); });

        for (const mat of g.mats) {
          const u = mat.uniforms;
          u.uOpen.value = g.open; u.uLevel.value = g.level; u.uBeat.value = g.beat;
          u.uFlash.value = flash; u.uFade.value = g.fade; u.uSpin.value = g.spin;
        }
      }

      // 5) Update Piercing Lances, Rail-Beam Spine & 4-Strand Helical Soulercoaster Wake!
      for (const l of lances) {
        // Update standing rail-beam & helical wake even after spear hits!
        if (l.beamAge < 0.48 && camera) {
          l.beamAge += dt;
          const bk = Math.max(0, 1 - l.beamAge / 0.48);
          const span = Math.max(0.5, l.far);
          layStrip(
            l.beam.geo, 12,
            (i, out) => out.copy(l.origin).addScaledVector(l.dir, span * (i / 11)),
            () => (0.22 + 0.06 * l.level) * Math.pow(bk, 0.75),
            camera,
          );
          l.beam.mat.uniforms.uK.value = bk;
          l.beam.mesh.visible = bk > 0.01;
        } else {
          l.beam.mesh.visible = false;
        }

        if (l.wakeAge < 0.85 && camera) {
          l.wakeAge += dt;
          const wk = Math.max(0, 1 - l.wakeAge / 0.85);
          const span = Math.min(20, Math.max(0.8, l.far));
          across(l.dir);
          const axX = X.clone(), axY = Y.clone();
          for (const st of l.strands) {
            layStrip(
              st.geo, WAKE_PTS,
              (i, out) => {
                const u = i / (WAKE_PTS - 1);
                const dist = span * u;
                const ang = st.phase + dist * 2.25 - uTime.value * 12.5;
                const env = Math.sin(u * Math.PI) * (0.4 + 0.6 * (1 - wk * 0.25));
                const rad = st.r * (1.05 + 0.18 * l.level) * env * (1 + (1 - wk) * 0.55);
                out.copy(l.head).addScaledVector(l.dir, -span * (1 - u))
                  .addScaledVector(axX, Math.cos(ang) * rad)
                  .addScaledVector(axY, Math.sin(ang) * rad);
              },
              (i) => st.w * 1.45 * Math.sin((i / (WAKE_PTS - 1)) * Math.PI) * Math.pow(wk, 0.75),
              camera,
            );
            st.mat.uniforms.uK.value = wk;
            st.mesh.visible = wk > 0.01;
          }
        } else {
          for (const st of l.strands) st.mesh.visible = false;
        }

        if (!l.mesh.visible) continue;
        if (!l.live) {
          l.k -= dt / 0.10;
          if (l.k <= 0) { l.mesh.visible = false; continue; }
        }
        l.grown += (l.level - l.grown) * Math.min(1, dt * 14);
        const i0 = Math.min(2, Math.floor(l.grown)), f = l.grown - i0;
        l.long = LANCE_LEN[i0] + (LANCE_LEN[i0 + 1] - LANCE_LEN[i0]) * f;
        l.hot += ((l.far > 0 ? 1 : 0) - l.hot) * Math.min(1, dt * 28);

        if (l.live && l.far === 0 && l.level >= 2) {
          l.crackleT -= dt;
          if (l.crackleT <= 0) {
            l.crackleT = 0.07;
            tmp.copy(l.head).addScaledVector(l.dir, -l.long * (0.15 + 0.7 * rng()));
            emitSpark(tmp, (rng() - 0.5) * 1.4, 0.5 + rng() * 0.9, (rng() - 0.5) * 1.4, 0.065, 0.28, l.level === 3 && rng() < 0.45 ? 0 : 1, 2.5);
          }
        }

        if (camera) {
          const drawLen = l.long * (1 + 0.28 * l.hot);
          const halfW = l.long * 0.135;
          layStrip(
            l.sGeo, LANCE_PTS,
            (i, out) => out.copy(l.head).addScaledVector(l.dir, -drawLen * (1 - i / (LANCE_PTS - 1))),
            () => halfW,
            camera,
          );
        }
        l.sMat.uniforms.uK.value = Math.max(0, l.k);
        l.sMat.uniforms.uHot.value = l.hot;
      }

      // 6) Update Camera-Facing Soulercoaster Swing & Bolt Ribbons
      for (const r of ribbons) {
        if (r.key !== null && r.used && !r.seen) r.used = false;
        r.seen = false;
        for (const p of r.pts) p.age += dt;
        while (r.pts.length && r.pts[r.pts.length - 1].age > r.life) r.pts.pop();
        const n = r.pts.length;
        r.mesh.visible = n > 1;
        if (n < 2) { if (!r.used) r.key = null; continue; }
        if (camera) {
          const uv = r.geo.attributes.uv;
          layStrip(
            r.geo, RIB_PTS,
            (i, out) => out.copy(r.pts[Math.min(i, n - 1)].at),
            (i) => {
              if (i >= n) return 0;
              const u = clamp(r.pts[i].age / r.life, 0, 1);
              return r.width * (1 - 0.72 * u);
            },
            camera,
          );
          for (let i = 0; i < RIB_PTS; i++) {
            const u = clamp(r.pts[Math.min(i, n - 1)].age / r.life, 0, 1);
            uv.setX(i * 2, u); uv.setX(i * 2 + 1, u);
          }
          uv.needsUpdate = true;
        }
      }
    },

    dispose() {
      for (const d of disposables) d.dispose();
    },
  };

  return fx;
}
