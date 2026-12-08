/* ==========================================================================
   vfx-ice-sigil.js — Aimed Arcane Ice-Sigil Lance Salvo & Sky Sigil Barrage
   (ธาตุน้ำแข็ง: กดค้าง 💠 หอกรูน = เปิดวงเวทรูนยิงหอกน้ำแข็งตรงตามทิศที่เล็ง
    · ปัดขึ้น ^ ฝนรูน = เปิดวงเวทรูนบนฟ้าถล่มห่าหอกน้ำแข็งลงมา)

   One job: choreograph Ice's held-charge & swipe-up skills while obeying
   both *Her ice is one ice* (`vfx-ice-eruption.js`: `ice.crystal`, `ice.puff`)
   and the shared magic circle kit (`vfx-magic-circle.js`: `circles.draw`):
     - Zero custom ice meshes, zero duplicate magic-circle canvases/shaders!
     - Renders ONLY its feathered supersonic starlight emergence shafts
       (`0.5x` Soft Particles via `vfx-shader-chunks.js`) while delegating
       all rune circles to the shared `circles` instance (`style: 'frost'`).
     - Zero idle draw calls (0 draws / 0 tris when no shafts active).

   Her arch (8 Dec 2026: "อยากให้วงเวทปรากฏทีละวงแบบเท่ๆ กว่านี้", their places "ยังดูไม่ค่อยดี", and a camera
   angle; she chose each circle swinging open and flashing, an arch behind her, a low camera over her shoulder): the
   held lance's seven circles stand on an upright half-ellipse round her back, the great one at its top. They open one
   at a time, the top first and then down its two sides in turn (OPEN_AT: the seventh at 1.22 s, the full charge as
   before); each swings round from edge on to face where she aims in FLIP s, a little past and back, and locks with a
   flash, a breath of frost and its sound (onSigilOpen(pos, index, { level, count, of, locks }) tells the page as it
   begins to open and in how long it locks; onSigilLock(pos, index, { lifts, of }) as it locks). The third, fifth and seventh bring the next level (3, 5, 7 lances): its accent (onChargeStep) and the great
   crystal grown to it come as that circle locks. Let go, they fire from the bottom of the arch up, the great one last.
   The sky rain's crystals (8 Dec 2026, their sound: "ไล่เก็บ พวก เสียง เล็กๆ … เสียง พุ่งน้ำแข็ง"): onSkyLance(pos, { index,
   of, grand, final, leaves }) tells the page as each freezes into being in the sky, and in how long (s) it leaves for
   the ground.
     applyChargeCam(dt, camera, heroPos, heading, size)   the camera while she holds it (the page's 🎬, after the sky
                                                         cameras): low, behind her and a little to her right, the whole
                                                         arch, her and where she aims in view, upright and on its side;
                                                         pushed in a little while she holds; held a moment after she
                                                         lets go (not if she moves on); eased back to hers. It never
                                                         swings round her: chargeCamOn, chargeCamYaw (CHARGE_CAM)
   ========================================================================== */
import * as THREE from 'three';
import { VFX_EDGE_GLSL } from './vfx-shader-chunks.js';
import { createVfxMagicCircle } from './vfx-magic-circle.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ICE_SIGIL_TIERS = {
  salvo: [
    { count: 1, heroLen: 1.85, heroRad: 0.96, wingLen: 0,    wingRad: 0,    sigilR: 0.66, wingR: 0,    speed: 38, range: 18, hitPower: 0.85, stagger: 0.000, heavy: false },
    { count: 3, heroLen: 2.08, heroRad: 1.04, wingLen: 1.56, wingRad: 0.78, sigilR: 0.74, wingR: 0.50, speed: 41, range: 21, hitPower: 1.05, stagger: 0.050, heavy: false },
    { count: 5, heroLen: 2.30, heroRad: 1.12, wingLen: 1.70, wingRad: 0.84, sigilR: 0.80, wingR: 0.52, speed: 44, range: 24, hitPower: 1.35, stagger: 0.045, heavy: true  },
    { count: 7, heroLen: 2.52, heroRad: 1.20, wingLen: 1.84, wingRad: 0.88, sigilR: 0.84, wingR: 0.54, speed: 48, range: 27, hitPower: 1.70, stagger: 0.042, heavy: true  },
  ],
  sky: [
    { sigils: 3, lances: 5,  grand: false, zoneR: 2.1, heightMin: 4.5, heightMax: 5.5, sigilR: 0.92, lanceLen: 2.15, lanceRad: 1.06, grandR: 0,    grandLen: 0,    grandRad: 0,    cadence: 0.115, speed: 36, skyDur: 1.55 },
    { sigils: 5, lances: 9,  grand: false, zoneR: 3.1, heightMin: 4.6, heightMax: 5.9, sigilR: 0.96, lanceLen: 2.35, lanceRad: 1.14, grandR: 0,    grandLen: 0,    grandRad: 0,    cadence: 0.100, speed: 38, skyDur: 1.95 },
    { sigils: 7, lances: 14, grand: true,  zoneR: 4.1, heightMin: 4.7, heightMax: 6.2, sigilR: 1.00, lanceLen: 2.50, lanceRad: 1.20, grandR: 1.80, grandLen: 3.65, grandRad: 1.65, cadence: 0.090, speed: 41, skyDur: 2.45 },
    { sigils: 9, lances: 20, grand: true,  zoneR: 4.9, heightMin: 4.8, heightMax: 6.5, sigilR: 1.04, lanceLen: 2.65, lanceRad: 1.24, grandR: 2.15, grandLen: 4.25, grandRad: 1.85, cadence: 0.082, speed: 44, skyDur: 2.95 },
  ],
};

// Her arch: an upright half-ellipse round her back (cy its middle's height, rx ry its half width and height; back how
// far behind her its top stands, wrap how much further forward its feet come, round her), each circle at an angle on
// it, in the order they open: the great one at the top (slot 0), then down its two sides in turn. Hero-local [right,
// up, ahead] × her size: the lowest pair at her hips, the top 3.2 m up; the whole of it on a phone's screen upright
// and on its side, with the camera below (worked out with a pinhole model before it was drawn)
const ARCH = { cy: 1.55, rx: 1.05, ry: 1.62, back: -0.46, wrap: 0.30 };
const ARCH_DEG = [90, 128, 52, 166, 14, 204, -24];
const HOLD_SLOTS = ARCH_DEG.map((d) => {
  const a = d * Math.PI / 180, s = Math.sin(a);
  return [ARCH.rx * Math.cos(a), ARCH.cy + ARCH.ry * s, ARCH.back + ARCH.wrap * (1 - s)];
});
// s after she begins to hold that each opens; the level each brings her to (1, 3, 5, 7 lances: ICE_SIGIL_TIERS.salvo)
const OPEN_AT = [0.0, 0.20, 0.38, 0.60, 0.78, 1.04, 1.22];
const levelOf = (n) => (n >= 7 ? 3 : n >= 5 ? 2 : n >= 3 ? 1 : 0);
// so much of the tiers' sizes in the arch (its circles are closer together than the fan's were): the circles, the ice
const ARCH_RING = 0.72, ARCH_ICE = 0.8;
// s a circle takes to swing round from edge on to face where she aims (past it a little, and back)
const FLIP = 0.2;
const swing = (u) => { const c = 1.9, v = u - 1; return 1 + (c + 1) * v * v * v + c * v * v; };

// The camera while she holds it, hero-local [right, up, ahead] × her size: where it stands and what it looks at, on a
// tall screen and a wide one (the pinhole model, and the page's own camera read back: the arch within 85 % of the
// screen's half, her feet and the target in view); `back` × (1 + push) when she begins, × 1 by `pushed` s; eased in and out at these rates; held `after` s
// after she lets go (the lances leaving are seen from it); never less than `floor` m over the ground under it
// It looks the way it looked when she began (8 Dec 2026: it had stood behind her, turned with her, and as she walked
// on after the charge and turned it swung round her: "มุมกล้องบัก เวียนหัวมาก เวลาชาร์จเสร็จแล้วเดินต่อ"): while she
// holds, that way is brought round behind where she aims as a spring (`turn`: its rate, 1/s; never faster than
// `turnMax` rad/s); let go, it no longer turns at all, and the walker's camera is kept turned with it (chargeCamYaw), so
// that going back is only a crane up, nothing swinging round. Moving on after she lets go takes it back at once
// (`moved` m from where she stood)
const CHARGE_CAM = {
  tall: { cam: [0.85, 1.05, -6.8], look: [-0.28, 1.85, 2.5] },
  wide: { cam: [1.25, 0.9, -5.8], look: [-0.35, 2.1, 2.5] },
  push: 0.045, pushed: 2.2, inRate: 3.2, outRate: 2.2, after: 0.35, floor: 0.55,
  turn: 5.0, turnMax: 1.6, moved: 0.06,
};
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const MAX_SIGILS = 32;
const MAX_SHAFTS = 32;

const SKY_CAM = {
  inRate: 5.5,
  outRate: 3.4,
  back: 2.45,
  backSide: 1.65,
  under: 2.4,
  underSide: 2.0,
  fov: 4.6,
};

// ============================================================================
// 1. Shader — Feathered Supersonic Starlight Emergence Shafts (0.5x DepthFade)
// ============================================================================
const SHAFT_VS = /* glsl */`
attribute vec4 iHead; // xyz: head pos, w: length (m)
attribute vec4 iDir;  // xyz: unit forward dir, w: halfWidth (m)
attribute vec4 iMeta; // x: alpha, y: coreBoost, z: seed, w: unused
varying vec2 vUv;
varying float vAlpha, vBoost, vDist;

void main() {
  if (iMeta.x <= 0.004 || iHead.w <= 0.02) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 dir = normalize(iDir.xyz);
  float s = position.y + 0.5;
  float side = position.x * 2.0;
  vec3 center = iHead.xyz - dir * ((1.0 - s) * iHead.w);
  vec3 toCam = length(cameraPosition - center) > 1e-4 ? normalize(cameraPosition - center) : vec3(0.0, 0.0, 1.0);
  vec3 right = cross(toCam, dir);
  float rl = length(right);
  right = rl > 1e-4 ? right / rl : vec3(1.0, 0.0, 0.0);

  float taper = smoothstep(0.0, 0.24, s) * (1.0 - smoothstep(0.84, 1.0, s));
  vec3 wp = center + right * (side * iDir.w * mix(0.22, 1.0, taper));

  vUv = vec2(side, s);
  vAlpha = iMeta.x;
  vBoost = iMeta.y;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SHAFT_FS = /* glsl */`
uniform float uFogD, uUseDepth, uNear, uFar;
uniform sampler2D uDepth;
uniform vec2 uRes;
varying vec2 vUv;
varying float vAlpha, vBoost, vDist;
${VFX_EDGE_GLSL}

void main() {
  float across = clamp(abs(vUv.x), 0.0, 1.0);
  float s = vUv.y;
  float lenFade = smoothstep(0.0, 0.18, s) * (1.0 - smoothstep(0.76, 1.0, s));
  float sideFade = pow(max(1e-4, 1.0 - across), 2.2);
  float coreFade = pow(max(1e-4, 1.0 - across), 6.0);
  float atten = exp(-vDist * uFogD * 0.45);

  float soft = uUseDepth > 0.5 ? vfxSoftDepth(uDepth, gl_FragCoord.xy, uRes, vDist, uNear, uFar, 1.4) : 1.0;

  float a = (sideFade * 0.42 + coreFade * 0.85) * lenFade * vAlpha * atten * soft;
  if (a <= 0.005) discard;
  vec3 col = mix(vec3(0.24, 0.78, 1.48), vec3(1.50, 1.84, 2.15), coreFade) * (0.75 + 0.45 * vBoost);
  gl_FragColor = vec4(col * a, clamp(a, 0.0, 1.0));
}`;

// ============================================================================
// 2. Factory: createVfxIceSigil
// ============================================================================
export function createVfxIceSigil({
  ice,
  ribbons = null,
  circles = null,
  heightAt = () => 0,
  getDummies = null,
  fog = { colour: 0x0b1630, density: 0.009 },
  sunDir = new THREE.Vector3(0.42, 0.80, 0.44).normalize(),
  seed = 20261209,
  onCast = null,
  onChargeStep = null,
  onSigilOpen = null,
  onSigilLock = null,
  onLaunch = null,
  onFly = null,
  onImpact = null,
  onSkyBegin = null,
  onSkyImpact = null,
  onSkyLance = null,
} = {}) {
  if (!ice || !ice.crystal || !ice.puff) {
    throw new Error('vfx-ice-sigil: requires ice: createVfxIceEruption(...) so all ice crystals share one look');
  }

  const rng = mulberry32(seed);
  const rand = (lo, hi) => lo + (hi - lo) * rng();

  const object = new THREE.Group();
  object.name = 'vfx-ice-sigil';

  const ownCircles = !circles;
  const circleKit = circles || createVfxMagicCircle({ fog, seed: seed + 3 });
  if (ownCircles) object.add(circleKit.object);

  const fogCol = new THREE.Color(fog?.colour ?? 0x0b1630);
  const uT = { value: 0 };
  const uFog = { value: new THREE.Vector3(fogCol.r, fogCol.g, fogCol.b) };
  const uFogD = { value: fog?.density ?? 0.009 };
  const uDepth = { value: null };
  const uUseDepth = { value: 0 };
  const uNear = { value: 0.15 };
  const uFar = { value: 260 };
  const uRes = { value: new THREE.Vector2(824, 1784) };

  // ---- 1 Instanced Mesh: Feathered Supersonic Emergence Shafts (0 draws when idle)
  const planeGeo = new THREE.PlaneGeometry(1, 1);

  const shaftGeo = new THREE.InstancedBufferGeometry();
  shaftGeo.index = planeGeo.index;
  shaftGeo.setAttribute('position', planeGeo.attributes.position);
  const shHeads = new Float32Array(MAX_SHAFTS * 4);
  const shDirs  = new Float32Array(MAX_SHAFTS * 4);
  const shMetas = new Float32Array(MAX_SHAFTS * 4);
  const aShH = new THREE.InstancedBufferAttribute(shHeads, 4).setUsage(THREE.DynamicDrawUsage);
  const aShD = new THREE.InstancedBufferAttribute(shDirs, 4).setUsage(THREE.DynamicDrawUsage);
  const aShM = new THREE.InstancedBufferAttribute(shMetas, 4).setUsage(THREE.DynamicDrawUsage);
  shaftGeo.setAttribute('iHead', aShH);
  shaftGeo.setAttribute('iDir', aShD);
  shaftGeo.setAttribute('iMeta', aShM);
  shaftGeo.instanceCount = 0;

  const shaftMat = new THREE.ShaderMaterial({
    uniforms: { uFogD, uUseDepth, uDepth, uNear, uFar, uRes },
    vertexShader: SHAFT_VS,
    fragmentShader: SHAFT_FS,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const shaftMesh = new THREE.Mesh(shaftGeo, shaftMat);
  shaftMesh.frustumCulled = false;
  shaftMesh.renderOrder = 5;
  shaftMesh.visible = false;
  object.add(shaftMesh);

  // ---- Runtime state
  let held = null;       // Held charge salvo state while button is held
  const sigils = [];     // Persistent fading/sky sigils: { x,y,z, dx,dy,dz, radius, spin, spinRate, t, fadeAt, dur, flare, flareDecay, popDur }
  const lances = [];     // Flying lances: { wait, t, x,y,z, dx,dy,dz, len, rad, speed, range, goneDist, power, hero, level, lead, spin, spinRate, c, ribbons, dustAcc, dummiesHit, heavy, sky, final, grand, toY }
  const shafts = [];     // Supersonic emergence light shafts: { x,y,z, dx,dy,dz, len, width, boost, t, dur }
  let skyOp = null;      // Active sky sigil barrage op

  let skyK = 0;
  let camK = 0, camLeft = 0, camT = 0;      // the charge camera: how far in, s it stays after she lets go, its push's clock
  let camWay = 0, camSpin = 0, camWasHeld = false;      // the way it looks (as a heading) and how fast that turns
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), camStood = new THREE.Vector3();
  const camAim = new THREE.Camera();
  let lastPortal = new THREE.Vector3(0, 5.5, 0);
  const skyFocus = new THREE.Vector3();
  const skyBackVec = new THREE.Vector3();

  // ---- Math helpers
  function unitDir(x, y, z) {
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  }

  function holdAnchorAndDir(slotIdx, h) {
    const sz = h.size || 1;
    const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
    const rx = -fz, rz = fx;
    const feet = h.feet || { x: h.origin[0], y: h.origin[1] - 1.2 * sz, z: h.origin[2] };
    const [ox, oy, oz] = HOLD_SLOTS[slotIdx];
    const sx = feet.x + rx * (ox * sz) + fx * (oz * sz);
    const sy = feet.y + oy * sz;
    const szW = feet.z + rz * (ox * sz) + fz * (oz * sz);

    let ax, ay, az;
    if (h.target) {
      [ax, ay, az] = h.target;
    } else {
      const aimDist = slotIdx === 0 ? 9.2 : 7.8;
      const gx = feet.x + fx * aimDist;
      const gz = feet.z + fz * aimDist;
      ax = gx;
      ay = heightAt(gx, gz) + (slotIdx === 0 ? 0.55 : 0.20);
      az = gz;
    }
    const dir = unitDir(ax - sx, ay - sy, az - szW);
    return { pos: [sx, sy, szW], dir, targetPos: [ax, ay, az] };
  }

  function ribbonCountFree() {
    if (!ribbons) return 0;
    let active = 0;
    for (const l of lances) active += l.ribbons.length;
    return Math.max(0, 14 - active);
  }

  function attachLanceRibbons(l, dual) {
    if (!ribbons) return;
    const free = ribbonCountFree();
    if (free >= (dual ? 2 : 1)) {
      l.ribbons.push(ribbons.begin({ palette: 'iceMist', width: dual ? 0.36 : 0.24, life: dual ? 0.28 : 0.22 }));
      if (dual) l.ribbons.push(ribbons.begin({ palette: 'ice', width: 0.10, life: 0.10 }));
    } else if (free >= 1) {
      l.ribbons.push(ribbons.begin({ palette: 'iceMist', width: 0.22, life: 0.20 }));
    }
  }

  function endLanceRibbons(l) {
    if (!ribbons) return;
    for (const id of l.ribbons) ribbons.end(id);
    l.ribbons.length = 0;
  }

  function spawnShaft(pos, dir, len, width, dur = 0.26, boost = 1.0) {
    if (shafts.length >= MAX_SHAFTS) shafts.shift();
    shafts.push({
      x: pos[0], y: pos[1], z: pos[2],
      dx: dir[0], dy: dir[1], dz: dir[2],
      len, width, boost, t: 0, dur,
    });
  }

  function spawnSigil(pos, dir, radius, fadeAt, dur, flare = 0.8) {
    if (sigils.length >= MAX_SIGILS) sigils.shift();
    sigils.push({
      x: pos[0], y: pos[1], z: pos[2],
      dx: dir[0], dy: dir[1], dz: dir[2],
      radius,
      spin: rand(0, TAU),
      spinRate: (rng() < 0.5 ? 1 : -1) * rand(0.45, 0.72),
      t: 0,
      fadeAt,
      dur,
      flare,
      flareDecay: 2.2,
      popDur: 0.16,
    });
  }

  function openHoldSlot(h, slotIdx, tier) {
    const isHero = slotIdx === 0;
    const len = (isHero ? tier.heroLen : tier.wingLen) * ARCH_ICE;
    const rad = (isHero ? tier.heroRad : tier.wingRad) * ARCH_ICE;
    const sigR = (isHero ? tier.sigilR : tier.wingR) * ARCH_RING;
    const { pos, dir } = holdAnchorAndDir(slotIdx, h);
    h.slots.push({
      idx: slotIdx,
      pos, dir, len, rad, sigR,
      spin: rand(0, TAU),
      spinRate: (slotIdx % 2 === 0 ? 1 : -1) * 1.4,
      t: 0,
      lifts: -1,
      c: null,      // (its crystal: made as it locks, thrust out of it: slotCrystal)
    });
  }

  // a slot's crystal, grown out of its circle in `grow` s
  function slotCrystal(s, grow = 0.18) {
    const { pos, dir } = s;
    const tail = [pos[0] - dir[0] * (s.len * 0.28), pos[1] - dir[1] * (s.len * 0.28), pos[2] - dir[2] * (s.len * 0.28)];
    s.c = ice.crystal(tail, {
      dir, height: s.len, rad: s.rad, roll: s.spin, shape: 4,
      grow, quiet: true, shed: false, shards: 0, flecks: 0,
    });
  }

  // the great crystal grown to a new level (as the circle that brought it locks)
  function growHero(h, lv) {
    const s0 = h.slots[0];
    if (!s0) return;
    const tier = ICE_SIGIL_TIERS.salvo[lv];
    if (s0.c && s0.c.alive) s0.c.shatter(0.05);
    const { pos: p0, dir: d0 } = holdAnchorAndDir(0, h);
    const len = tier.heroLen * ARCH_ICE;
    const tail0 = [p0[0] - d0[0] * (len * 0.14), p0[1] - d0[1] * (len * 0.14), p0[2] - d0[2] * (len * 0.14)];
    s0.c = ice.crystal(tail0, {
      dir: d0, height: len, rad: tier.heroRad * ARCH_ICE, roll: s0.spin, shape: 4,
      grow: 0.14, quiet: true, shed: false, shards: 0, flecks: 0,
    });
  }

  // ---- Held Aimed Lance Salvo API
  function lance({
    pos = [0, 1.3, 0],
    target = null,
    yaw = Math.PI,
    getHand = null,
    feet = null,
    size = 1,
    hold = true,
    fullCharge = 1.25,
  } = {}) {
    if (held) dropLance();
    const lv = hold ? 0 : 3;
    const tier = ICE_SIGIL_TIERS.salvo[lv];
    held = {
      origin: [...pos],
      target: target ? [...target] : null,
      yaw,
      getHand,
      feet,
      size,
      fullCharge,
      t: 0,
      camT: 0,
      level: lv,
      slots: [],
    };
    const needSlots = hold ? 1 : tier.count;
    for (let i = 0; i < needSlots; i++) openHoldSlot(held, i, tier);
    const a0 = holdAnchorAndDir(0, held);
    if (onCast) onCast(a0.pos, a0.dir, { kind: 'charge', level: lv, fullCharge });
    for (let i = 0; i < needSlots; i++) {
      if (onSigilOpen) onSigilOpen(holdAnchorAndDir(i, held).pos, i, { level: lv, count: i + 1, of: HOLD_SLOTS.length, locks: FLIP });
    }
    return lv;
  }

  function aimLance(yaw, target = undefined) {
    if (!held) return;
    held.yaw = yaw;
    if (target !== undefined) held.target = target ? [...target] : null;
  }

  function dropLance() {
    if (!held) return;
    for (const s of held.slots) {
      if (s.c && s.c.alive) s.c.shatter(0.06);
    }
    held = null;
    camLeft = 0;      // (given up: the camera goes back at once)
  }

  function releaseLance({ throwHit = 0.12, yaw = undefined, target = undefined } = {}) {
    if (!held) return 0;
    const h = held;
    held = null;
    camLeft = CHARGE_CAM.after;
    if (yaw !== undefined) h.yaw = yaw;
    if (target !== undefined) h.target = target ? [...target] : null;

    const lv = h.level;
    const tier = ICE_SIGIL_TIERS.salvo[lv];
    const count = h.slots.length;
    const order = [];
    for (let i = count - 1; i >= 0; i--) order.push(h.slots[i]); // outer wings fire first, hero slot last!

    const launchAtBase = Math.max(0.04, throwHit - 0.04);
    const aHero = holdAnchorAndDir(0, h);
    if (onCast) onCast(aHero.pos, aHero.dir, { kind: 'lanceThrow', level: lv, leaves: launchAtBase, count });

    for (let k = 0; k < order.length; k++) {
      const s = order[k];
      const isHero = s.idx === 0;
      const wing = ICE_SIGIL_TIERS.salvo[Math.max(1, lv)];
      const len = (isHero ? tier.heroLen : wing.wingLen) * ARCH_ICE;
      const rad = (isHero ? tier.heroRad : wing.wingRad) * ARCH_ICE;
      const sigR = (isHero ? tier.sigilR : wing.wingR) * ARCH_RING;
      const { pos, dir } = holdAnchorAndDir(s.idx, h);
      const wait = launchAtBase + k * tier.stagger;
      if (!s.c) { s.pos = pos; s.dir = dir; s.len = len; s.rad = rad; slotCrystal(s, 0.06); }

      // Keep this rune sigil alive through the lance launch + fade out with an emergence burst
      spawnSigil(pos, dir, sigR, wait + 0.14, wait + 0.44, 0.35);

      const tail = [
        pos[0] - dir[0] * (len * 0.11),
        pos[1] - dir[1] * (len * 0.11),
        pos[2] - dir[2] * (len * 0.11),
      ];
      if (s.c && s.c.alive) s.c.move(tail, dir, s.spin);
      lances.push({
        wait,
        launched: false,
        t: 0,
        x: tail[0], y: tail[1], z: tail[2],
        dx: dir[0], dy: dir[1], dz: dir[2],
        sigilPos: pos,
        len,
        rad,
        speed: tier.speed,
        range: tier.range,
        goneDist: 0,
        power: tier.hitPower * (isHero ? 1.15 : 0.72),
        hero: isHero,
        lead: k === order.length - 1,
        level: lv,
        heavy: tier.heavy && isHero,
        index: k,
        count,
        spin: s.spin,
        spinRate: (isHero ? 5.2 : 6.4) * (s.idx % 2 === 0 ? 1 : -1),
        c: s.c,
        ribbons: [],
        dustAcc: 0,
        dummiesHit: new Set(),
        sky: false,
        final: isHero,
        grand: false,
      });
    }
    return lv;
  }

  // ---- Held Swipe-Up Sky Sigil Barrage API
  function skyBarrageFromHeld({ centre = [0, 0, 0], yaw = Math.PI } = {}) {
    const usedLv = Math.max(0, held ? held.level : 0);
    if (held) {
      for (const s of held.slots) {
        const { pos, dir } = holdAnchorAndDir(s.idx, held);
        spawnSigil(pos, [dir[0] * 0.3, 0.92, dir[2] * 0.3], s.sigR * 0.85, 0.04, 0.28, 1.3);
        if (s.c && s.c.alive) s.c.shatter(0.14);
        ice.puff(pos, { flecks: 5, vapor: 1, dir: [0, 1, 0], speed: [0.8, 2.6], radius: 0.14, size: 0.75, life: 0.55 });
      }
      held = null;
      camLeft = 0;      // (the sky camera takes it from here)
    }

    const cfg = ICE_SIGIL_TIERS.sky[usedLv] || ICE_SIGIL_TIERS.sky[3];
    const [cx, , cz] = centre;
    const gy = heightAt(cx, cz);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = -fz, rz = fx;
    const totalCloseAt = 0.24 + cfg.lances * cfg.cadence + (cfg.grand ? 0.38 : 0.22);

    const skySigilSpecs = [];
    for (let i = 0; i < cfg.sigils; i++) {
      const frac = cfg.sigils === 1 ? 0 : (i / (cfg.sigils - 1)) * 2 - 1;
      const archX = frac * cfg.zoneR * 0.95;
      const odd = i % 2 === 1;
      const aheadZ = 1.55 + Math.abs(frac) * 0.85 + (odd ? 0.95 : 0.0);
      const sx = cx + rx * archX + fx * aheadZ;
      const sz = cz + rz * archX + fz * aheadZ;
      const archY = mix(cfg.heightMin, cfg.heightMax, 1.0 - frac * frac * 0.55) + (odd ? 0.48 : -0.16);
      const sy = gy + archY;
      // Target point inside landing circle biased near crescent zone
      const aG = (i * 2.39996 + 0.5) % TAU;
      const lr = cfg.zoneR * Math.sqrt(((i + 0.5) / cfg.sigils)) * 0.75;
      const lx = cx + Math.cos(aG) * lr;
      const lz = cz + Math.sin(aG) * lr;
      const aimD = unitDir(lx - sx, heightAt(lx, lz) - sy, lz - sz);
      skySigilSpecs.push({
        pos: [sx, sy, sz],
        dir: aimD,
        radius: cfg.sigilR * rand(0.92, 1.08),
        spawnAt: 0.22 + i * 0.032,
        spawned: false,
      });
    }

    let grandSpec = null;
    if (cfg.grand) {
      const gx = cx + fx * 2.25;
      const gz = cz + fz * 2.25;
      const apexY = gy + cfg.heightMax + 1.05;
      const gDir = unitDir(cx - gx, gy - apexY, cz - gz);
      grandSpec = {
        pos: [gx, apexY, gz],
        dir: gDir,
        radius: cfg.grandR,
        spawnAt: 0.24 + Math.max(0.25, cfg.lances * cfg.cadence * 0.52),
        spawned: false,
      };
    }

    const skyLances = [];
    for (let i = 0; i < cfg.lances; i++) {
      const sig = skySigilSpecs[i % skySigilSpecs.length];
      const aG = (i * 2.3999632 + rand(-0.2, 0.2)) % TAU;
      const rZone = cfg.zoneR * Math.sqrt((i + 0.45) / cfg.lances) * 0.95;
      const tx = cx + Math.cos(aG) * rZone;
      const tz = cz + Math.sin(aG) * rZone;
      const ty = heightAt(tx, tz);
      const dir = unitDir(tx - sig.pos[0], ty - sig.pos[1], tz - sig.pos[2]);
      const finalSingle = !cfg.grand && i === cfg.lances - 1;
      skyLances.push({
        fireAt: 0.34 + i * cfg.cadence,
        fired: false,
        pos: sig.pos,
        dir,
        len: cfg.lanceLen * rand(0.94, 1.08),
        rad: cfg.lanceRad * rand(0.94, 1.06),
        final: finalSingle,
        grand: false,
        bloomGround: i % 2 === 0,
        index: i,
      });
    }
    if (grandSpec) {
      skyLances.push({
        fireAt: Math.max(grandSpec.spawnAt + 0.36, 0.34 + cfg.lances * cfg.cadence + 0.08),
        fired: false,
        pos: grandSpec.pos,
        dir: grandSpec.dir,
        len: cfg.grandLen,
        rad: cfg.grandRad,
        final: true,
        grand: true,
        bloomGround: false,
        index: cfg.lances,
      });
    }

    lastPortal.set(cx + fx * 1.3, gy + cfg.heightMax * 0.88, cz + fz * 1.3);
    skyOp = {
      centre: [cx, gy, cz],
      yaw,
      level: usedLv,
      cfg,
      t: 0,
      closeAt: totalCloseAt,
      finDoneAt: totalCloseAt + 0.55,
      sigilSpecs: skySigilSpecs,
      grandSpec,
      pendingLances: skyLances,
      emergeWin: 0.14,
    };

    if (onSkyBegin) onSkyBegin([cx, gy, cz], usedLv, [lastPortal.x, lastPortal.y, lastPortal.z]);
    return usedLv;
  }

  function fireSkyLance(spec, op) {
    const [sx, sy, sz] = spec.pos;
    const d = spec.dir;
    const len = spec.len;
    const tail = [
      sx - d[0] * (len * 0.36),
      sy - d[1] * (len * 0.36),
      sz - d[2] * (len * 0.36),
    ];
    const c = ice.crystal(tail, {
      dir: d, height: len, rad: spec.rad, roll: rand(0, TAU), shape: 4,
      grow: 0.12, quiet: true, shed: false, shards: 0, flecks: 0,
    });
    const l = {
      wait: 0.08,
      launched: false,
      t: 0,
      x: tail[0], y: tail[1], z: tail[2],
      dx: d[0], dy: d[1], dz: d[2],
      sigilPos: spec.pos,
      len,
      rad: spec.rad,
      speed: spec.grand ? op.cfg.speed * 1.15 : op.cfg.speed,
      range: 24,
      goneDist: 0,
      power: spec.grand ? 1.85 : 0.72,
      hero: spec.grand || spec.final,
      lead: spec.grand || spec.final,
      level: op.level,
      heavy: spec.grand,
      index: spec.index,
      count: op.pendingLances.length,
      spin: rand(0, TAU),
      spinRate: (spec.index % 2 === 0 ? 1 : -1) * 5.6,
      c,
      ribbons: [],
      dustAcc: 0,
      dummiesHit: new Set(),
      sky: true,
      final: spec.final,
      grand: spec.grand,
      bloomGround: spec.bloomGround,
    };
    lances.push(l);
    if (onSkyLance) onSkyLance([sx, sy, sz], { index: spec.index, of: l.count, grand: !!spec.grand, final: !!spec.final, leaves: l.wait });
  }

  // ---- The camera while she holds it (CHARGE_CAM): blended over the walker's camera, after the sky cameras
  function applyChargeCam(dt, camera, heroPos, heading, size = 1) {
    if (held) {
      if (!camWasHeld && camK < 0.002) {      // it begins: looking the way the walker's camera looks at her
        camWay = Math.atan2(heroPos.x - camera.position.x, heroPos.z - camera.position.z);
        camSpin = 0;
      }
      camWasHeld = true;
      camLeft = CHARGE_CAM.after; camT = held.camT; camStood.copy(heroPos);
      // round behind where she aims, as a spring, no faster than turnMax
      const w0 = CHARGE_CAM.turn, step = Math.min(dt, 0.05);
      camSpin += (wrapAngle(heading - camWay) * w0 * w0 - 2 * w0 * camSpin) * step;
      camSpin = clamp(camSpin, -CHARGE_CAM.turnMax, CHARGE_CAM.turnMax);
      camWay = wrapAngle(camWay + camSpin * dt);
    } else {
      camWasHeld = false;
      camLeft = Math.max(0, camLeft - dt);
      if (heroPos.distanceToSquared(camStood) > CHARGE_CAM.moved * CHARGE_CAM.moved) camLeft = 0;
    }
    const want = held || camLeft > 0 ? 1 : 0;
    camK += (want - camK) * Math.min(1, dt * (want > camK ? CHARGE_CAM.inRate : CHARGE_CAM.outRate));
    if (camK < 0.002) { camK = 0; return 0; }
    const P = camera.aspect < 1 ? CHARGE_CAM.tall : CHARGE_CAM.wide;
    const k = size, fx = Math.sin(camWay), fz = Math.cos(camWay), rx = -fz, rz = fx;
    const back = P.cam[2] * (1 + CHARGE_CAM.push * (1 - smooth(0, CHARGE_CAM.pushed, camT)));
    camPos.set(heroPos.x + (rx * P.cam[0] + fx * back) * k, heroPos.y + P.cam[1] * k, heroPos.z + (rz * P.cam[0] + fz * back) * k);
    camPos.y = Math.max(camPos.y, heightAt(camPos.x, camPos.z) + CHARGE_CAM.floor * k);
    camLook.set(heroPos.x + (rx * P.look[0] + fx * P.look[2]) * k, heroPos.y + P.look[1] * k, heroPos.z + (rz * P.look[0] + fz * P.look[2]) * k);
    camAim.position.copy(camPos);
    camAim.lookAt(camLook);
    const w = smooth(0, 1, camK);
    camera.position.lerp(camPos, w);
    camera.quaternion.slerp(camAim.quaternion, w);
    camera.updateMatrixWorld();
    return 0;
  }

  function applySkyCam(dt, camera, heroPos, heading, size = 1) {
    const active = !!skyOp;
    let want = 0;
    if (active) {
      want = skyOp.t < skyOp.closeAt - 0.15 ? 1.0 : 0.42;
    }
    const rate = want > skyK ? SKY_CAM.inRate : SKY_CAM.outRate;
    skyK += (want - skyK) * Math.min(1, dt * rate);
    if (skyK < 0.002) { skyK = 0; return 0; }

    const k = size;
    const tall = camera.aspect < 1;
    const under = (tall ? SKY_CAM.under : SKY_CAM.underSide) * k;
    skyFocus.set(
      lastPortal.x * 0.70 + heroPos.x * 0.30,
      lastPortal.y - under,
      lastPortal.z * 0.70 + heroPos.z * 0.30,
    );
    skyBackVec.set(0, 0, 1).applyQuaternion(camera.quaternion);
    const back = (tall ? SKY_CAM.back : SKY_CAM.backSide) * k * skyK;
    camera.position.addScaledVector(skyBackVec, back);
    camera.position.y = Math.max(camera.position.y - 0.14 * k * skyK, heroPos.y + 0.65 * k);
    camera.lookAt(
      mix(heroPos.x + Math.sin(heading) * 3.8 * k, skyFocus.x, skyK * 0.62),
      mix(heroPos.y + 1.15 * k, skyFocus.y, skyK * 0.68),
      mix(heroPos.z + Math.cos(heading) * 3.8 * k, skyFocus.z, skyK * 0.62),
    );
    return SKY_CAM.fov * skyK;
  }

  function landLance(l, lx, ly, lz) {
    endLanceRibbons(l);
    const d = [l.dx, l.dy, l.dz];
    const gy = heightAt(lx, lz);
    const hitY = Math.max(ly, gy);
    const sink = l.grand ? 0.36 : 0.22;
    const tip = [lx + d[0] * sink, hitY + d[1] * sink, lz + d[2] * sink];
    if (l.c && l.c.alive) {
      l.c.move([tip[0] - d[0] * l.len, tip[1] - d[1] * l.len, tip[2] - d[2] * l.len], d, l.spin);
      l.c.shatter(l.grand ? 0.42 : 0.28);
    }

    const landPos = [lx, gy, lz];
    if (l.sky) {
      if (l.bloomGround && !l.final) {
        for (let k = 0; k < 2; k++) {
          const a = rand(0, TAU);
          const tall = rand(0.55, 0.85);
          ice.crystal(landPos, {
            dir: [Math.cos(a) * 0.55, 1.0, Math.sin(a) * 0.55],
            height: tall, rad: tall * 0.70, shape: k % 2 === 0 ? 0 : 2,
            grow: 0.08, hold: 0.24, shatter: 0.28, quiet: true, shed: false, shards: 1, flecks: 2,
          });
        }
      }
      ice.puff(landPos, {
        shards: l.grand ? 10 : 4,
        flecks: l.grand ? 18 : 7,
        vapor: l.grand ? 3 : 1,
        dir: [0, 1, 0],
        speed: l.grand ? [2.0, 5.2] : [1.4, 3.6],
        spread: l.grand ? 3.2 : 1.8,
        lift: 1.0,
        radius: 0.12,
        size: l.grand ? 1.15 : 0.72,
        life: 0.85,
      });
      if (getDummies) {
        const hitR = l.grand ? 3.4 : 1.35;
        for (const dm of getDummies()) {
          if (!dm || !dm.pos || typeof dm.hit !== 'function') continue;
          const dist = Math.hypot(dm.pos.x - lx, dm.pos.z - lz);
          if (dist <= hitR + (dm.radius || 0.45)) dm.hit(landPos, l.grand ? 1.7 : 0.65);
        }
      }
      if (onSkyImpact) {
        onSkyImpact(landPos, { level: l.level, final: !!l.final, grand: !!l.grand, index: l.index, dir: d });
      }
      return;
    }

    // Aimed Lance terminal impact
    const smallCount = l.hero ? 4 : 2;
    for (let k = 0; k < smallCount; k++) {
      const a = (k / smallCount) * TAU + rand(-0.2, 0.2);
      const tall = (l.hero ? rand(0.62, 0.95) : rand(0.38, 0.58)) * (0.85 + 0.1 * l.level);
      ice.crystal(landPos, {
        dir: [Math.cos(a) * 0.72, 1.0, Math.sin(a) * 0.72],
        height: tall, rad: tall * 0.68, shape: k % 3,
        grow: 0.08, hold: 0.26, shatter: 0.30, quiet: true, shed: false, shards: 1, flecks: 2,
      });
    }
    ice.puff(landPos, {
      shards: l.hero ? 8 : 3,
      flecks: l.hero ? 14 : 6,
      vapor: l.hero ? 2 : 1,
      dir: [0, 1, 0],
      speed: [1.5, 4.0],
      spread: 2.2,
      lift: 0.9,
      radius: 0.10,
      size: l.hero ? 0.92 : 0.65,
      life: 0.8,
    });
    if (onImpact) {
      onImpact(landPos, {
        level: l.level,
        hero: l.hero,
        heavy: l.heavy,
        scale: 0.78 + 0.14 * l.level,
        dir: d,
        pierceHit: false,
      });
    }
  }

  function pushSigilInstance(x, y, z, dx, dy, dz, radius, spin, alpha, pop, flare, dissolve = 0) {
    circleKit.draw({
      pos: [x, y, z],
      normal: [dx, dy, dz],
      radius,
      style: 'frost',
      spin,
      alpha,
      pop,
      flare,
      dissolve,
    });
  }

  function update(dt) {
    if (!dt || dt <= 0) return;
    uT.value += dt;

    // 1) Her arch while she holds: the next circle opens on its beat; each swings round to face where she aims and
    //    locks with a flash and frost; a circle that brings a level gives its accent, and grows the great crystal, as
    //    it locks
    if (held) {
      held.t += dt;
      held.camT += dt;
      while (held.slots.length < HOLD_SLOTS.length && held.t >= OPEN_AT[held.slots.length]) {
        const n = held.slots.length;
        const lv = levelOf(n + 1);
        openHoldSlot(held, n, ICE_SIGIL_TIERS.salvo[n ? Math.max(1, lv) : lv]);
        if (lv > held.level) { held.slots[n].lifts = lv; held.level = lv; }
        if (onSigilOpen) onSigilOpen(holdAnchorAndDir(n, held).pos, n, { level: held.level, count: n + 1, of: HOLD_SLOTS.length, locks: FLIP });
      }
      const tier = ICE_SIGIL_TIERS.salvo[held.level];
      const wing = ICE_SIGIL_TIERS.salvo[Math.max(1, held.level)];
      for (const s of held.slots) {
        const was = s.t;
        s.t += dt;
        s.spin += s.spinRate * dt;
        const isHero = s.idx === 0;
        const len = (isHero ? tier.heroLen : wing.wingLen) * ARCH_ICE;
        const rad = (isHero ? tier.heroRad : wing.wingRad) * ARCH_ICE;
        const sigR = (isHero ? tier.sigilR : wing.wingR) * ARCH_RING;
        const { pos, dir } = holdAnchorAndDir(s.idx, held);
        s.pos = pos; s.dir = dir; s.len = len; s.rad = rad; s.sigR = sigR;
        // its face: from edge on (its face up, as the world's up stands to where she aims) round to where she aims
        const fu = clamp(s.t / FLIP, 0, 1), ang = (1 - swing(fu)) * Math.PI * 0.5;
        let ux = -dir[0] * dir[1], uy = 1 - dir[1] * dir[1], uz = -dir[2] * dir[1];
        const ul = Math.hypot(ux, uy, uz) || 1;
        ux /= ul; uy /= ul; uz /= ul;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const face = unitDir(dir[0] * ca + ux * sa, dir[1] * ca + uy * sa, dir[2] * ca + uz * sa);
        if (was < FLIP && s.t >= FLIP) {
          if (!s.c) slotCrystal(s);
          ice.puff(pos, { flecks: 7, vapor: 1, dir, speed: [0.6, 2.2], radius: 0.2, size: 0.75, life: 0.45 });
          if (onSigilLock) onSigilLock(pos, s.idx, { lifts: Math.max(0, s.lifts), of: HOLD_SLOTS.length });
          if (s.lifts > 0) {
            growHero(held, s.lifts);
            if (onChargeStep) onChargeStep(pos, s.lifts);
          }
        }
        // its flash: rising as it swings, at its height as it locks, gone in a third of a second
        const flash = s.t < FLIP ? 0.45 * fu : 1.35 * Math.exp(-(s.t - FLIP) * 7);
        const popU = clamp(s.t / 0.16, 0, 1);
        const thump = s.t >= FLIP ? 0.12 * Math.exp(-(s.t - FLIP) * 16) : 0;      // (it swells a little as it locks)
        const pop = smooth(0, 1, popU) * (1.0 + 0.08 * Math.sin(popU * Math.PI) + thump);
        const emerge = smooth(FLIP + 0.02, FLIP + 0.28, s.t);
        const tail = [
          pos[0] - dir[0] * (len * mix(0.28, 0.11, emerge)),
          pos[1] - dir[1] * (len * mix(0.28, 0.11, emerge)),
          pos[2] - dir[2] * (len * mix(0.28, 0.11, emerge)),
        ];
        if (s.c && s.c.alive) s.c.move(tail, dir, s.spin);
        pushSigilInstance(pos[0], pos[1], pos[2], face[0], face[1], face[2], sigR, uT.value * 0.58 + s.idx * 0.7 + (1 - fu) * 2.4,
          clamp(popU * 1.4, 0, 1), pop, 0.10 + 0.16 * (held.level / 3) + flash, 0);
      }
    }

    // 2) Step sky sigil barrage choreography
    if (skyOp) {
      const op = skyOp;
      op.t += dt;
      for (const sp of op.sigilSpecs) {
        if (!sp.spawned && op.t >= sp.spawnAt) {
          sp.spawned = true;
          spawnSigil(sp.pos, sp.dir, sp.radius, op.closeAt - sp.spawnAt, op.finDoneAt - sp.spawnAt, 0.9);
          ice.puff(sp.pos, { flecks: 6, vapor: 1, dir: sp.dir, speed: [0.5, 2.0], radius: 0.22, size: 0.8, life: 0.5 });
        }
      }
      if (op.grandSpec && !op.grandSpec.spawned && op.t >= op.grandSpec.spawnAt) {
        op.grandSpec.spawned = true;
        const g = op.grandSpec;
        spawnSigil(g.pos, g.dir, g.radius, op.closeAt - g.spawnAt + 0.2, op.finDoneAt - g.spawnAt + 0.2, 1.5);
        ice.puff(g.pos, { flecks: 10, vapor: 2, dir: g.dir, speed: [0.8, 2.8], radius: 0.35, size: 1.05, life: 0.65 });
      }
      for (const lSpec of op.pendingLances) {
        if (!lSpec.fired && op.t >= lSpec.fireAt) {
          lSpec.fired = true;
          fireSkyLance(lSpec, op);
        }
      }
      if (op.t >= op.closeAt + 0.15 && lances.every((l) => !l.sky)) {
        skyOp = null;
      }
    }

    // 3) Step persistent / sky / fading sigils (w/ shared FBM noise-eroded closing!)
    for (let i = sigils.length - 1; i >= 0; i--) {
      const s = sigils[i];
      s.t += dt;
      if (s.t >= s.dur) { sigils.splice(i, 1); continue; }
      s.spin += s.spinRate * dt;
      s.flare = Math.max(0, s.flare - dt * s.flareDecay);
      const inA = smooth(0, s.popDur, s.t);
      const dissolve = smooth(s.fadeAt, s.dur, s.t);
      const outA = 1.0 - smooth(0.65, 1.0, dissolve);
      const pop = smooth(0, s.popDur, s.t) * (1.0 - dissolve * 0.14);
      pushSigilInstance(s.x, s.y, s.z, s.dx, s.dy, s.dz, s.radius, s.spin, inA * outA, pop, s.flare, dissolve);
    }

    // 4) Step flying crystal lances
    const dummies = getDummies ? getDummies() : [];
    for (let i = lances.length - 1; i >= 0; i--) {
      const l = lances[i];
      if (l.wait > 0) {
        l.wait -= dt;
        l.spin += l.spinRate * 0.3 * dt;
        if (l.c && l.c.alive) l.c.move([l.x, l.y, l.z], [l.dx, l.dy, l.dz], l.spin);
        if (l.wait > 0) continue;
        l.t = -l.wait;
      } else {
        l.t += dt;
      }

      const launching = !l.launched;
      if (launching) {
        l.launched = true;
        attachLanceRibbons(l, l.hero || l.grand);
        spawnShaft(
          [l.sigilPos[0] + l.dx * (l.len * 0.9), l.sigilPos[1] + l.dy * (l.len * 0.9), l.sigilPos[2] + l.dz * (l.len * 0.9)],
          [l.dx, l.dy, l.dz],
          l.grand ? 5.6 : (l.hero ? 4.0 : 2.8),
          l.grand ? 0.62 : (l.hero ? 0.36 : 0.24),
          l.grand ? 0.34 : 0.24,
          l.grand ? 1.5 : 1.0,
        );
        ice.puff(l.sigilPos, {
          flecks: l.hero ? 8 : 4,
          vapor: 1,
          dir: [l.dx, l.dy, l.dz],
          speed: [1.4, 4.2],
          spread: 1.0,
          radius: 0.10,
          size: 0.72,
          life: 0.55,
        });
        if (!l.sky && onLaunch) {
          onLaunch(l.sigilPos, [l.dx, l.dy, l.dz], {
            level: l.level, hero: l.hero, heavy: l.heavy, index: l.index, count: l.count,
          });
        }
      }

      if (!l.c || !l.c.alive) {
        endLanceRibbons(l);
        lances.splice(i, 1);
        continue;
      }

      const stepD = l.speed * dt;
      l.x += l.dx * stepD;
      l.y += l.dy * stepD;
      l.z += l.dz * stepD;
      l.goneDist += stepD;
      l.spin += l.spinRate * dt;

      const tipX = l.x + l.dx * l.len;
      const tipY = l.y + l.dy * l.len;
      const tipZ = l.z + l.dz * l.len;

      // Dummy piercing check along aimed flight
      if (!l.sky && dummies.length) {
        for (let di = 0; di < dummies.length; di++) {
          const dm = dummies[di];
          if (!dm || !dm.pos || typeof dm.hit !== 'function' || l.dummiesHit.has(di)) continue;
          const distXZ = Math.hypot(tipX - dm.pos.x, tipZ - dm.pos.z);
          const rHit = (dm.radius || 0.45) + 0.48;
          if (distXZ <= rHit && tipY >= dm.pos.y - 0.3 && tipY <= dm.pos.y + (dm.height || 1.85) + 0.5) {
            l.dummiesHit.add(di);
            dm.hit([tipX, tipY, tipZ], l.power);
            ice.puff([tipX, tipY, tipZ], {
              shards: l.hero ? 4 : 2, flecks: 6, dir: [-l.dx, 0.3, -l.dz],
              speed: [1.4, 3.6], spread: 1.8, radius: 0.08, size: 0.65, life: 0.6,
            });
            if (onImpact) {
              onImpact([tipX, tipY, tipZ], {
                level: l.level, hero: l.hero, heavy: false, scale: 0.72, dir: [l.dx, l.dy, l.dz], pierceHit: true,
              });
            }
          }
        }
      }

      const gy = heightAt(tipX, tipZ);
      if (tipY <= gy + 0.04 || l.goneDist >= l.range) {
        landLance(l, tipX, tipY, tipZ);
        lances.splice(i, 1);
        continue;
      }

      l.c.move([l.x, l.y, l.z], [l.dx, l.dy, l.dz], l.spin);
      for (const id of l.ribbons) ribbons.push(id, [l.x, l.y, l.z]);

      l.dustAcc -= stepD;
      if (l.dustAcc <= 0) {
        l.dustAcc = l.sky ? 0.95 : 0.45;
        ice.puff([l.x, l.y, l.z], {
          flecks: 1, kind: rng() < 0.35 ? 0 : 2, speed: [0.05, 0.4], radius: 0.08, size: 0.8, life: 0.4,
        });
      }

      if (!l.sky && l.lead && onFly) {
        const leftDist = Math.max(0, l.range - l.goneDist);
        const estGroundDist = l.dy < -0.02 ? Math.max(0, (tipY - gy) / -l.dy) : leftDist;
        const leftSec = Math.min(leftDist, estGroundDist) / Math.max(1, l.speed);
        onFly([tipX, tipY, tipZ], [l.dx, l.dy, l.dz], {
          level: l.level, hero: l.hero, heavy: l.heavy, launching, left: leftSec,
        });
      }
    }

    // 5) Step emergence light shafts
    let shCount = 0;
    for (let i = shafts.length - 1; i >= 0; i--) {
      const sh = shafts[i];
      sh.t += dt;
      if (sh.t >= sh.dur) { shafts.splice(i, 1); continue; }
      const u = sh.t / sh.dur;
      const a = smooth(0, 0.14, u) * (1.0 - smooth(0.35, 1.0, u));
      if (shCount < MAX_SHAFTS) {
        const j = shCount * 4;
        shHeads[j] = sh.x; shHeads[j + 1] = sh.y; shHeads[j + 2] = sh.z; shHeads[j + 3] = sh.len;
        shDirs[j] = sh.dx; shDirs[j + 1] = sh.dy; shDirs[j + 2] = sh.dz; shDirs[j + 3] = sh.width * (1.0 - u * 0.4);
        shMetas[j] = a; shMetas[j + 1] = sh.boost; shMetas[j + 2] = i * 0.37; shMetas[j + 3] = 0;
        shCount++;
      }
    }

    // 6) Upload instanced buffers
    shaftGeo.instanceCount = shCount;
    shaftMesh.visible = shCount > 0;
    if (shCount > 0) {
      aShH.needsUpdate = true; aShD.needsUpdate = true; aShM.needsUpdate = true;
    }
    if (ownCircles) circleKit.update(dt);
  }

  function clear() {
    dropLance();
    skyOp = null;
    skyK = 0;
    camK = 0; camLeft = 0; camWasHeld = false;
    sigils.length = 0;
    for (const l of lances) {
      endLanceRibbons(l);
      if (l.c && l.c.alive) l.c.shatter(0.05);
    }
    lances.length = 0;
    shafts.length = 0;
    shaftGeo.instanceCount = 0;
    shaftMesh.visible = false;
    if (ownCircles) circleKit.clear();
  }

  function setDepth(tex, near, far, rw, rh) {
    if (tex) {
      uDepth.value = tex;
      uUseDepth.value = 1;
      if (near !== undefined) uNear.value = near;
      if (far !== undefined) uFar.value = far;
      if (rw && rh) uRes.value.set(rw, rh);
    } else {
      uDepth.value = null;
      uUseDepth.value = 0;
    }
  }

  function setFog({ colour, density } = {}) {
    if (colour != null) {
      fogCol.set(colour);
      uFog.value.set(fogCol.r, fogCol.g, fogCol.b);
    }
    if (density != null) uFogD.value = density;
    if (ownCircles) circleKit.setFog({ colour, density });
  }

  function setSunDir() {
    // Ice crystal shading belongs to iceErupt; kept as interface parity.
  }

  function warm(renderer) {
    const dummyCam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    const saved = shaftMesh.visible;
    shaftMesh.visible = true; shaftGeo.instanceCount = 1; shMetas[0] = 0; aShM.needsUpdate = true;
    renderer.compile(object, dummyCam);
    shaftGeo.instanceCount = 0; shaftMesh.visible = saved;
    if (ownCircles) circleKit.warm(renderer);
  }

  return {
    object,
    ready: Promise.resolve(),
    isReady: () => true,
    isActive: () => !!held || !!skyOp || sigils.length > 0 || lances.length > 0 || shafts.length > 0,
    get lanceHolding() { return !!held; },
    get lanceLevel() { return held ? held.level : -1; },
    get skyBusy() { return !!skyOp; },
    // the charge camera on, and the walker's camera's yaw for the way it looks (keep that turned with it: CHARGE_CAM)
    get chargeCamOn() { return camK > 0; },
    get chargeCamYaw() { return camWay + Math.PI; },
    lance,
    aimLance,
    releaseLance,
    dropLance,
    skyBarrageFromHeld,
    applySkyCam,
    applyChargeCam,
    setDepth,
    setFog,
    setSunDir,
    update,
    clear,
    warm,
  };
}
