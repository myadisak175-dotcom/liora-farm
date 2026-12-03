/* ==========================================================================
   cave-upside-down.js  —  THE UPSIDE-DOWN ANCIENT CITY (นครโบราณกลับหัว),
   Doctor Strange / Inception living folding stone bridges, floating monoliths,
   anti-gravity moon-streams, and true 180° world-flip gravity portals
   for cave-room.html?room=inverted (and ?room=inverted-sky).

     const upsideDown = await createUpsideDownCity({ world, scene, camera, renderer, onStep, onRoomSwap })
     upsideDown.bindPlayer({ player, hero, sounds })
     every frame: upsideDown.update(dt); upsideDown.setSprite(spritePos, lampOn)
     before play: await upsideDown.warm(renderer, camera)

   How the 180° Gravity Flip works with zero shader seams and 100% real physics:
     `inverted.json` (Lower Moon-Stone Sanctuary, 0°) and `inverted-sky.json`
     (Astral Ceiling Sky-Citadel, 180°) are baked by tools/make-cave-room.py as
     exact rigid 3D 180° rotations of one another about the line (x = 0.2, y = 30.0):
       M(x, y, z) = (0.4 - x, 60.0 - y, z)      (det = +1)
     Stepping into a Gravity-Flip Magic Circle (วงเวทสลับแรงโน้มถ่วง) or tapping
     🌀 พลิกโลก 180° lifts Vivi weightlessly into a 3D Air-Shear & Silver-Sapphire
     Gimbal Seal while rolling the camera smoothly from 0° to 180°, then hands off
     at the exact 180° mark to the pre-warmed counterpart room so she walks and
     explores the Upside-Down Ceiling City underfoot while the Lower City hangs
     upside-down overhead.
   ========================================================================== */
import * as THREE from 'three';
import { createCaveRoom } from './cave-room.js';
import { createCaveLevel } from './cave-level.js';
import { caveDigOf } from './cave-dig.js';

const XC = 0.2;
const YC = 30.0;
const flipX = (x) => 2 * XC - x;
const flipY = (y) => 2 * YC - y;

// ---- Bridge definitions in each gravity state (matching tools/make-inverted-city.py's 5.6 m gaps at x = -2.6..3.0)
const BRIDGES_BY_STATE = [
  // State 0 (`inverted`: Lower Moon-Stone Sanctuary)
  [
    { id: 'a-mid', z0: 10.0, y0: 6.2, z1: -8.0, y1: 6.2, wide: 5.4, segs: 6, seed: 11 },
    { id: 'a-north', z0: -26.0, y0: 6.2, z1: -42.0, y1: 9.4, wide: 5.4, segs: 6, seed: 23 },
  ],
  // State 1 (`inverted-sky`: Ceiling Astral Sky-Citadel, now right-side up underfoot!)
  [
    { id: 'b-south', z0: -8.0, y0: 7.8, z1: 10.0, y1: 7.8, wide: 5.4, segs: 6, seed: 37 },
    { id: 'b-north', z0: -26.0, y0: 7.8, z1: -42.0, y1: 11.0, wide: 5.4, segs: 6, seed: 53 },
  ],
];

// ---- Gravity-Flip Magic Circles in each state + safe dual landing spots
const PORTALS_BY_STATE = [
  // State 0 (`inverted`) -> lands in State 1 (`inverted-sky`)
  [
    { x: 0.2, y: 6.2, z: -17.0, r: 2.5, toX: 0.2, toY: 7.8, toZ: -17.0 },
    { x: 0.2, y: 9.4, z: -49.6, r: 2.4, toX: 0.2, toY: 11.0, toZ: -50.0 },
  ],
  // State 1 (`inverted-sky`) -> lands in State 0 (`inverted`)
  [
    { x: 0.2, y: 7.8, z: -17.0, r: 2.5, toX: 0.2, toY: 6.2, toZ: -17.0 },
    { x: 0.2, y: 11.0, z: -50.0, r: 2.5, toX: 0.2, toY: 9.4, toZ: -49.6 },
  ],
];

// ---- Pale Moon-Stone Instanced Shader (matches cave-ground.js' "moon" blocks + WALK deck + sapphire rune seams)
const STONE_VS = /* glsl */`
attribute float aGlow;
varying vec3 vW, vN, vLocPos, vLocNrm;
varying float vD, vGlow;
void main() {
  vLocPos = position;
  vLocNrm = normal;
  vGlow = aGlow;
  vec4 iw = instanceMatrix * vec4(position, 1.0);
  vec4 w = modelMatrix * iw;
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vec4 mv = viewMatrix * w;
  vD = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const STONE_FS = /* glsl */`
uniform sampler2D uBlocks, uWalk, uCliff;
uniform vec3 uBuilt, uFogCol, uRim, uSprCol;
uniform vec4 uSprPos;
uniform float uFogD, uTime;
varying vec3 vW, vN, vLocPos, vLocNrm;
varying float vD, vGlow;
const vec3 LUM = vec3(0.299, 0.587, 0.114);
void main() {
  vec3 ln = normalize(vLocNrm);
  vec3 wn = normalize(vN);
  vec3 pw3 = pow(abs(ln), vec3(4.0));
  pw3 /= max(pw3.x + pw3.y + pw3.z, 1e-4);
  vec2 ua = vec2(vLocPos.z, vLocPos.y) * 0.22;
  vec2 ub = vec2(vLocPos.x, vLocPos.y) * 0.22;
  vec2 uc = vLocPos.xz * 0.22;
  float blk = (
    dot(texture2D(uBlocks, ua).rgb, LUM) * pw3.x +
    dot(texture2D(uBlocks, uc).rgb, LUM) * pw3.y * 0.88 +
    dot(texture2D(uBlocks, ub).rgb, LUM) * pw3.z
  ) * 1.82;
  float fine = dot(texture2D(uCliff, vLocPos.xz * 0.42 + vLocPos.y * 0.19).rgb, LUM);
  blk *= 0.86 + 0.26 * fine;
  vec3 walk = texture2D(uWalk, vLocPos.xz * 0.25).rgb / 0.4004;
  float topDeck = smoothstep(0.55, 0.88, ln.y);
  float underFace = smoothstep(-0.35, -0.8, wn.y);
  vec3 alb = uBuilt * mix(vec3(blk * (1.0 - 0.16 * underFace)), walk, topDeck);

  // Baked-equivalent silver-sapphire moonlight + abyssal sea bounce + live Sprite lamp
  float skyUp = clamp(wn.y * 0.5 + 0.5, 0.0, 1.0);
  float sideWash = 0.5 + 0.5 * clamp(wn.x * 0.25 + wn.z * 0.35, -1.0, 1.0);
  vec3 L = mix(vec3(0.26, 0.40, 0.64), vec3(0.76, 0.86, 1.00), skyUp) * (0.86 + 0.20 * sideWash);
  vec3 sd = uSprPos.xyz - vW;
  float dist = length(sd);
  float sk = dist / max(uSprPos.w, 1e-3);
  float sAtt = uSprPos.w > 0.0 ? (1.0 - smoothstep(0.0, 1.0, sk)) / (1.0 + 9.0 * sk * sk) : 0.0;
  L += uSprCol * sAtt * clamp(dot(wn, sd / max(dist, 1e-3)) * 0.65 + 0.35, 0.0, 1.0);

  vec3 col = alb * L;
  // Carved silver-sapphire rune seam along block borders when waking/locked
  float edgeX = smoothstep(0.36, 0.495, abs(vLocPos.x));
  float edgeZ = smoothstep(0.40, 0.495, abs(vLocPos.z));
  float groove = max(edgeX, edgeZ) * smoothstep(0.1, 0.48, abs(vLocPos.y));
  float pulse = 0.78 + 0.22 * sin(uTime * 3.2 + vW.z * 0.35);
  col += vec3(0.42, 0.84, 1.0) * groove * vGlow * pulse * 1.15;

  vec3 vdir = normalize(cameraPosition - vW);
  col += uRim * pow(1.0 - max(dot(wn, vdir), 0.0), 3.0) * 0.52 * (1.0 - 0.7 * topDeck);
  col = mix(col, uFogCol, clamp(1.0 - exp(-vD * uFogD), 0.0, 0.88));
  gl_FragColor = vec4(col, 1.0);
}`;

// ---- Upside-down shimmering glowing water disc on the ceiling city's recessed basin
const CEIL_WATER_VS = /* glsl */`
varying vec3 vW;
varying vec2 vUv;
varying float vD;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vec4 mv = viewMatrix * w;
  vD = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const CEIL_WATER_FS = /* glsl */`
uniform float uTime, uFogD;
uniform vec3 uFogCol;
varying vec3 vW;
varying vec2 vUv;
varying float vD;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec2 q = vW.xz * 0.55;
  float c1 = n2(q + vec2(uTime * 0.18, -uTime * 0.12));
  float c2 = n2(q * 1.9 - vec2(uTime * 0.14, uTime * 0.21));
  float net = smoothstep(0.56, 0.86, c1 * 0.6 + c2 * 0.55);
  vec2 rim = abs(vUv - 0.5) * 2.0;
  float shore = smoothstep(0.78, 0.98, max(rim.x, rim.y));
  vec3 col = mix(vec3(0.18, 0.52, 0.82), vec3(0.62, 0.94, 1.0), net * 0.75 + shore * 0.55);
  col = mix(col, uFogCol, clamp(1.0 - exp(-vD * uFogD), 0.0, 0.88));
  gl_FragColor = vec4(col, 0.86);
}`;

// ---- Anti-gravity upward moon-droplets & astral streams (InstancedBufferGeometry quads, never THREE.Points)
const MOTE_VS = /* glsl */`
attribute vec4 aSeed;   // x, z, phase, speed
attribute vec2 aSpan;   // yBase, yTravel
uniform float uTime, uDir;
varying vec2 vQ;
varying float vFade, vD;
void main() {
  vQ = position.xy * 2.0;
  float t = fract(aSeed.z + uTime * aSeed.w);
  float dir = uDir;
  float y = aSpan.x + (dir > 0.0 ? t : (1.0 - t)) * aSpan.y;
  float swayX = sin(uTime * 0.7 + aSeed.z * 25.0) * 0.55;
  float swayZ = cos(uTime * 0.6 + aSeed.z * 19.0) * 0.55;
  vec3 center = vec3(aSeed.x + swayX, y, aSeed.y + swayZ);
  vec4 mv = viewMatrix * vec4(center, 1.0);
  float sz = mix(0.08, 0.22, fract(aSeed.z * 13.7));
  mv.xy += position.xy * vec2(sz, sz * 2.3);
  vD = -mv.z;
  vFade = sin(t * 3.14159265) * (0.65 + 0.35 * sin(uTime * 3.4 + aSeed.z * 40.0));
  gl_Position = projectionMatrix * mv;
}`;

const MOTE_FS = /* glsl */`
uniform float uFogD;
varying vec2 vQ;
varying float vFade, vD;
void main() {
  float r = length(vQ);
  if (r > 1.0) discard;
  float core = exp(-r * r * 4.2);
  float fog = exp(-max(vD, 0.0) * uFogD * 0.65);
  vec3 col = mix(vec3(0.38, 0.78, 1.0), vec3(0.92, 0.98, 1.0), core) * core * vFade * fog * 1.15;
  gl_FragColor = vec4(col, 1.0);
}`;

// ---- 3D Prismatic Air-Shear + Gimbal Ring around Vivi during Gravity Seal charge & 180° World Flip
const FLIP_RING_VS = /* glsl */`
varying vec2 vP;
varying vec3 vN, vV;
void main() {
  vP = uv * 2.0 - 1.0;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FLIP_RING_FS = /* glsl */`
uniform float uTime, uPower;
varying vec2 vP;
varying vec3 vN, vV;
void main() {
  float r = length(vP);
  if (r > 1.0 || uPower <= 0.001) discard;
  float ang = atan(vP.y, vP.x);
  float ring1 = exp(-pow((r - 0.88) / 0.035, 2.0));
  float ring2 = exp(-pow((r - 0.66) / 0.025, 2.0));
  float spokes = smoothstep(0.92, 0.995, cos(ang * 8.0 + uTime * 3.5)) * smoothstep(0.55, 0.66, r) * smoothstep(0.92, 0.86, r);
  float runes = smoothstep(0.35, 0.85, sin(ang * 24.0 - uTime * 4.2)) * exp(-pow((r - 0.77) / 0.04, 2.0));
  float pat = ring1 + ring2 * 0.85 + spokes * 0.7 + runes * 0.65;
  // Cauchy-inspired silver-cyan-indigo prismatic dispersion at outer shear rim
  vec3 prism = vec3(
    exp(-pow((r - 0.895) / 0.028, 2.0)) * 0.55,
    exp(-pow((r - 0.880) / 0.030, 2.0)) * 0.92,
    exp(-pow((r - 0.865) / 0.032, 2.0)) * 1.15
  );
  vec3 col = (vec3(0.52, 0.88, 1.0) * pat + prism * 0.85) * uPower;
  gl_FragColor = vec4(col, 1.0);
}`;

const FLIP_DOME_FS = /* glsl */`
uniform float uPower;
varying vec3 vN, vV;
void main() {
  if (uPower <= 0.001) discard;
  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.2);
  vec3 col = mix(vec3(0.38, 0.78, 1.0), vec3(0.92, 0.98, 1.0), fres) * fres * uPower * 0.95;
  gl_FragColor = vec4(col, 1.0);
}`;

const loadTex = (url) => new Promise((res) => {
  new THREE.TextureLoader().load(url, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    res(t);
  }, undefined, () => res(null));
});

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth5 = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);

// Soft procedural WebAudio cues for the two room-specific happenings (folding stone & 180° gravity inversion)
function playBridgeFoldChord(ctx, masterVol = 1) {
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.11 * masterVol, now + 0.12);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(520, now);
  lp.frequency.exponentialRampToValueAtTime(220, now + 1.0);
  lp.connect(gain);
  gain.connect(ctx.destination);
  for (const [f0, f1, type] of [[110, 146.8, 'triangle'], [220, 293.6, 'sine'], [330, 440, 'sine']]) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, now);
    o.frequency.exponentialRampToValueAtTime(f1, now + 0.55);
    o.connect(lp);
    o.start(now);
    o.stop(now + 1.08);
  }
}

function playGravityFlipChord(ctx, toSky, masterVol = 1) {
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.16 * masterVol, now + 0.28);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.75);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(680, now);
  lp.frequency.exponentialRampToValueAtTime(340, now + 1.7);
  lp.connect(gain);
  gain.connect(ctx.destination);
  const notes = toSky ? [146.83, 220.0, 293.66, 440.0] : [220.0, 164.81, 130.81, 261.63];
  notes.forEach((f, i) => {
    const o = ctx.createOscillator();
    o.type = i === 0 ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(f * 0.92, now);
    o.frequency.exponentialRampToValueAtTime(f * (toSky ? 1.12 : 0.88), now + 1.35);
    o.connect(lp);
    o.start(now + i * 0.04);
    o.stop(now + 1.78);
  });
}

export async function createUpsideDownCity({ world, scene, camera, renderer, base = './assets/caves/', onStep = async () => {}, onRoomSwap = () => {} }) {
  const startInSky = world.name === 'inverted-sky';
  const twinName = startInSky ? 'inverted' : 'inverted-sky';

  await onStep('สร้างเมืองกลับหัวอีกมิติ');
  const twinRoom = await createCaveRoom({ name: twinName, base, onStep });
  const twinDig = caveDigOf(twinRoom);
  if (twinDig.any) twinDig.apply();
  const twinLevel = createCaveLevel(twinRoom);
  twinRoom.group.visible = false;
  world.group.add(twinRoom.group);

  const firstRoom = world.room;
  const firstLevel = createCaveLevel(firstRoom);

  const states = startInSky
    ? [
        { name: 'inverted', room: twinRoom, level: twinLevel },
        { name: 'inverted-sky', room: firstRoom, level: firstLevel },
      ]
    : [
        { name: 'inverted', room: firstRoom, level: firstLevel },
        { name: 'inverted-sky', room: twinRoom, level: twinLevel },
      ];

  let stateIdx = startInSky ? 1 : 0;
  states[0].room.group.visible = stateIdx === 0;
  states[1].room.group.visible = stateIdx === 1;
  world.light.use(states[stateIdx].room.light);

  // ---- Shared visual resources for Doctor Strange Folding Bridges & Floating Inception Monoliths
  const [blocksTex, walkTex, cliffTex] = await Promise.all([
    loadTex('./assets/ground/cave-blocks-moon-paint.webp'),
    loadTex('./assets/ground/cave-walk-paint.webp'),
    loadTex('./assets/ground/cliff-paint.webp'),
  ]);

  const uTime = { value: 0 };
  const fogCol = states[0].room.fogColor.clone();
  const fogD = states[0].room.layout.look?.fogDensity ?? 0.0082;
  const rimCol = new THREE.Color(states[0].room.layout.look?.rim || '#74b9ff');
  const sprPos = new THREE.Vector4(0, -999, 0, 8.5);
  const sprCol = new THREE.Vector3(1.0, 0.89, 0.69);

  const stoneMat = new THREE.ShaderMaterial({
    vertexShader: STONE_VS,
    fragmentShader: STONE_FS,
    uniforms: {
      uBlocks: { value: blocksTex },
      uWalk: { value: walkTex },
      uCliff: { value: cliffTex },
      uBuilt: { value: new THREE.Vector3(0.76, 0.82, 0.93) },
      uFogCol: { value: fogCol },
      uFogD: { value: fogD },
      uRim: { value: new THREE.Vector3(rimCol.r, rimCol.g, rimCol.b) },
      uSprPos: { value: sprPos },
      uSprCol: { value: sprCol },
      uTime,
    },
  });
  stoneMat.userData.noCave = true;

  // Build runtime state for all bridges (active bridges + ceiling-inverted mirror bridges + floating monoliths)
  const makeBridgeRuntime = (cfg, stateOwner) => {
    const dz = (cfg.z1 - cfg.z0) / cfg.segs;
    const segLen = Math.abs(dz);
    const slopePitch = Math.atan2(cfg.y1 - cfg.y0, cfg.z1 - cfg.z0);   // Note: along +z/-z
    const dirSign = cfg.z1 >= cfg.z0 ? 1 : -1;
    const segments = [];
    for (let i = 0; i < cfg.segs; i++) {
      const f = (i + 0.5) / cfg.segs;
      const cz = cfg.z0 + (cfg.z1 - cfg.z0) * f;
      const deckTopY = cfg.y0 + (cfg.y1 - cfg.y0) * f;
      const h = 1.05;
      // Locked target pose: top surface sits flush along the ramp from (z0,y0) to (z1,y1)
      const lockPos = new THREE.Vector3(XC, deckTopY - h * 0.5, cz);
      const lockQuat = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(-dirSign * Math.atan2(cfg.y1 - cfg.y0, Math.abs(cfg.z1 - cfg.z0)), 0, 0, 'XYZ')
      );
      // Unfolded Doctor Strange / Inception pose: crisp 90° / 180° architectural folds in mid-air
      const side = i % 2 === 0 ? -1 : 1;
      const restPos = new THREE.Vector3(
        XC + side * (5.2 + (i % 3) * 1.6),
        deckTopY + (i % 2 === 0 ? 4.4 : -3.4) + Math.sin(i * 1.7 + cfg.seed) * 1.2,
        cz
      );
      const restQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(
        0,
        0,
        (i % 2 === 0 ? side * 0.5 : 1.0) * Math.PI,
        'XYZ'
      ));
      segments.push({
        i, cz, deckTopY, w: cfg.wide, h, len: segLen + 0.08,
        lockPos, lockQuat, restPos, restQuat,
        fold: 0, glow: 0.25,
      });
    }
    return {
      ...cfg,
      stateOwner,
      zLo: Math.min(cfg.z0, cfg.z1),
      zHi: Math.max(cfg.z0, cfg.z1),
      slopePitch,
      segments,
      awake: false,
      fromEnd: 0,
      locked: false,
    };
  };

  const bridges = [
    BRIDGES_BY_STATE[0].map((b) => makeBridgeRuntime(b, 0)),
    BRIDGES_BY_STATE[1].map((b) => makeBridgeRuntime(b, 1)),
  ];

  // 8 Clean monumental 90°-folding Inception wall-piers along the outer chasm flanks (plain over busy!)
  const monoliths = [];
  for (let i = 0; i < 8; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = -38 + Math.floor(i / 2) * 20.0;
    const baseX = XC + side * 29.0;
    const baseY = 23.0 + (i % 3) * 5.0;
    const scale = i % 2 === 0
      ? new THREE.Vector3(2.4, 9.6, 2.4)   // tall pale-stone obelisk pier
      : new THREE.Vector3(5.2, 1.4, 3.8);  // crisp 90° Inception balcony slab
    monoliths.push({
      basePos: new THREE.Vector3(baseX, baseY, z),
      scale,
      phase: i * 0.95,
      fold: 0,
      qA: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.5 * Math.PI * side)),
      qB: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0)),
    });
  }

  // Count total stone instances:
  // Each bridge segment = 3 boxes (1 deck + 2 side curbs), drawn for active state AND ceiling-mirrored twin!
  // 2 active bridges * 6 * 3 = 36 + 2 ceiling mirror bridges * 6 * 3 = 36 + 16 monoliths = 88 instances total!
  const activeSegBoxes = 2 * 6 * 3;
  const totalInstances = activeSegBoxes * 2 + monoliths.length;
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const glowAttr = new THREE.InstancedBufferAttribute(new Float32Array(totalInstances), 1);
  glowAttr.setUsage(THREE.DynamicDrawUsage);
  unitBox.setAttribute('aGlow', glowAttr);

  const stoneInst = new THREE.InstancedMesh(unitBox, stoneMat, totalInstances);
  stoneInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  stoneInst.frustumCulled = false;
  stoneInst.name = 'upside-down-folding-stones';

  const group = new THREE.Group();
  group.name = 'upside-down-live';
  group.add(stoneInst);

  // Upside-down shimmering glowing water disc on the ceiling city's recessed basin (x = 0.2, z = 22.0)
  const ceilWaterGeo = new THREE.PlaneGeometry(9.0, 9.4);
  ceilWaterGeo.rotateX(Math.PI / 2);
  const ceilWaterMat = new THREE.ShaderMaterial({
    vertexShader: CEIL_WATER_VS,
    fragmentShader: CEIL_WATER_FS,
    uniforms: { uTime, uFogCol: { value: fogCol }, uFogD: { value: fogD } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  ceilWaterMat.userData.noCave = true;
  const ceilWaterMesh = new THREE.Mesh(ceilWaterGeo, ceilWaterMat);
  ceilWaterMesh.position.set(0.2, stateIdx === 0 ? flipY(7.65) : flipY(6.05), 22.0);
  group.add(ceilWaterMesh);

  // Anti-gravity upward silver-sapphire moon-droplets rising between the two cities (1 draw call)
  const moteCount = 140;
  const moteGeo = new THREE.InstancedBufferGeometry();
  const qPos = new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]);
  moteGeo.setAttribute('position', new THREE.BufferAttribute(qPos, 3));
  const mSeeds = new Float32Array(moteCount * 4);
  const mSpans = new Float32Array(moteCount * 2);
  for (let i = 0; i < moteCount; i++) {
    const s1 = Math.sin(i * 12.9898 + 1.7) * 43758.5453;
    const s2 = Math.sin(i * 78.233 + 4.3) * 24634.6345;
    const r1 = s1 - Math.floor(s1), r2 = s2 - Math.floor(s2);
    const inPool = i < 36;
    mSeeds[i * 4 + 0] = inPool ? 0.2 + (r1 - 0.5) * 8.4 : 0.2 + (r1 - 0.5) * 46.0;
    mSeeds[i * 4 + 1] = inPool ? 22.0 + (r2 - 0.5) * 8.8 : -54.0 + r2 * 108.0;
    mSeeds[i * 4 + 2] = (i * 0.6180339) % 1;
    mSeeds[i * 4 + 3] = 0.032 + 0.035 * ((i * 0.37) % 1);
    mSpans[i * 2 + 0] = inPool ? 6.2 : -9.0;
    mSpans[i * 2 + 1] = inPool ? 46.0 : 58.0;
  }
  moteGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(mSeeds, 4));
  moteGeo.setAttribute('aSpan', new THREE.InstancedBufferAttribute(mSpans, 2));
  moteGeo.instanceCount = moteCount;
  const moteMat = new THREE.ShaderMaterial({
    vertexShader: MOTE_VS,
    fragmentShader: MOTE_FS,
    uniforms: { uTime, uDir: { value: 1.0 }, uFogD: { value: fogD } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  moteMat.userData.noCave = true;
  const moteMesh = new THREE.Mesh(moteGeo, moteMat);
  moteMesh.frustumCulled = false;
  group.add(moteMesh);

  // 3D Prismatic Air-Shear + Gimbal Seal around Vivi during Gravity-Flip charge & 180° roll
  const flipFxGroup = new THREE.Group();
  flipFxGroup.visible = false;
  const uFlipPower = { value: 0 };
  const flipRingGeo = new THREE.PlaneGeometry(5.6, 5.6);
  flipRingGeo.rotateX(-Math.PI / 2);
  const flipRingMat = new THREE.ShaderMaterial({
    vertexShader: FLIP_RING_VS,
    fragmentShader: FLIP_RING_FS,
    uniforms: { uTime, uPower: uFlipPower },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  flipRingMat.userData.noCave = true;
  const flipRingA = new THREE.Mesh(flipRingGeo, flipRingMat);
  const flipRingB = new THREE.Mesh(flipRingGeo, flipRingMat);
  flipRingB.scale.setScalar(0.78);
  const flipDomeGeo = new THREE.SphereGeometry(2.35, 28, 20);
  const flipDomeMat = new THREE.ShaderMaterial({
    vertexShader: FLIP_RING_VS,
    fragmentShader: FLIP_DOME_FS,
    uniforms: { uPower: uFlipPower },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  flipDomeMat.userData.noCave = true;
  const flipDome = new THREE.Mesh(flipDomeGeo, flipDomeMat);
  flipFxGroup.add(flipRingA, flipRingB, flipDome);
  group.add(flipFxGroup);

  scene.add(group);

  // ---- Patch `world.level` in place so player, sprite, shadow, sound, and map seamlessly follow active state + bridges!
  const L = world.level;
  let hereY = states[stateIdx].room.layout.spawn.y;
  const curState = () => states[stateIdx];

  const syncPlaces = () => {
    const S = curState();
    L.places.length = 0;
    for (const p of S.level.places) {
      L.places.push({ ...p, room: S.name, title: S.room.layout.title || S.name });
    }
    L.spawn = { ...S.level.spawn };
  };
  syncPlaces();

  // Query active Doctor Strange Folding Bridges at (x, z, y)
  const bridgeAt = (x, z, y) => {
    const list = bridges[stateIdx];
    for (let k = 0; k < list.length; k++) {
      const b = list[k];
      const pad = b.locked ? 1.35 : 0.35;   // weld 1.35 m onto both stone bridgehead decks once locked!
      if (z < b.zLo - pad || z > b.zHi + pad) continue;
      const lat = Math.abs(x - XC);
      const clearHalf = b.wide * 0.5 - 0.52;
      // On the stone plaza overlap [zLo - 1.35, zLo] & [zHi, zHi + 1.35], only claim the clear walkway, not the plaza's side parapets
      const inChasm = z >= b.zLo - 0.25 && z <= b.zHi + 0.25;
      if (!inChasm && lat > clearHalf) continue;
      if (lat > b.wide * 0.5 + 0.45) continue;
      const u = clamp01((z - b.z0) / (b.z1 - b.z0));
      const deckY = b.y0 + (b.y1 - b.y0) * u;
      if (y !== undefined && y === y && isFinite(y) && Math.abs(y - deckY) > 6.5) continue;
      return { b, deckY, lat, clearHalf };
    }
    return null;
  };

  const trackY = (y) => (y === undefined || y !== y ? hereY : (hereY = y));

  L.standAt = (x, z, y) => {
    const qy = trackY(y);
    const hit = bridgeAt(x, z, qy);
    if (hit && hit.b.locked && hit.lat <= hit.clearHalf + 0.35) return hit.deckY;
    return curState().level.standAt(x, z, qy);
  };
  L.heightAt = (x, z) => {
    const hit = bridgeAt(x, z, hereY);
    if (hit && hit.b.locked && hit.lat <= hit.clearHalf + 0.35) return hit.deckY;
    const S = curState();
    S.level.standAt(x, z, hereY);
    return S.level.heightAt(x, z);
  };
  L.ceilAt = (x, z, y) => {
    const qy = trackY(y);
    const hit = bridgeAt(x, z, qy);
    if (hit && hit.b.locked) return 52.0;
    return curState().level.ceilAt(x, z, qy);
  };
  L.waterDepthAt = (x, z, y) => {
    const qy = trackY(y);
    const hit = bridgeAt(x, z, qy);
    if (hit && hit.b.locked) return 0;
    return curState().level.waterDepthAt(x, z, qy);
  };
  L.surfaceAt = (x, z, y) => {
    const qy = trackY(y);
    const hit = bridgeAt(x, z, qy);
    if (hit && hit.b.locked) return 'stone';
    return curState().level.surfaceAt(x, z, qy);
  };
  L.slope = (x, z, y) => {
    const qy = trackY(y);
    const hit = bridgeAt(x, z, qy);
    if (hit && hit.b.locked) return Math.abs(hit.b.y1 - hit.b.y0) / Math.max(1e-3, hit.b.zHi - hit.b.zLo);
    return curState().level.slope(x, z, qy);
  };
  L.footing = (x, z, y) => {
    const qy = trackY(y);
    const hit = bridgeAt(x, z, qy);
    if (hit) {
      if (!hit.b.locked) return 'wall';
      return hit.lat <= hit.clearHalf ? 'ground' : 'wall';
    }
    return curState().level.footing(x, z, qy);
  };
  L.confine = (p, from = null) => {
    const qy = trackY(from && typeof from.y === 'number' ? from.y : typeof p.y === 'number' ? p.y : undefined);
    const hitP = bridgeAt(p.x, p.z, qy);
    const hitF = from ? bridgeAt(from.x, from.z, qy) : null;
    if (hitP || hitF) {
      if (hitP && hitP.b.locked && hitP.lat <= hitP.clearHalf) return;
      if (hitP && hitP.b.locked && hitP.lat > hitP.clearHalf) {
        p.x = XC + Math.sign(p.x - XC) * (hitP.clearHalf - 0.04);
        return;
      }
      if (from && L.footing(p.x, p.z, qy) !== 'ground') {
        p.x = from.x;
        p.z = from.z;
        return;
      }
    }
    curState().level.confine(p, from);
  };
  L.cameraReach = (ox, oy, oz, dx, dy, dz, far) => curState().level.cameraReach(ox, oy, oz, dx, dy, dz, far);
  L.ripple = (x, z, size, life, kind) => {
    const S = curState();
    if (!S.level.ripple) return;
    S.level.standAt(x, z, hereY);
    S.level.ripple(x, z, size, life, kind);
  };

  // ---- UI button in cave-room.html's top-right bar (under 💡 แสงสไปรต์)
  const flipBtn = document.createElement('button');
  flipBtn.type = 'button';
  flipBtn.id = 'flipGravityBtn';
  const syncBtn = (nearSeal = false) => {
    const inSky = stateIdx === 1;
    flipBtn.textContent = nearSeal
      ? '🌀 แตะพลิกโลก 180°!'
      : inSky ? '🌀 กลับเมืองชั้นล่าง' : '🌀 พลิกโลก 180°';
    flipBtn.classList.toggle('on', inSky || nearSeal);
    flipBtn.style.borderColor = nearSeal ? '#b8f4ff' : '';
    flipBtn.style.boxShadow = nearSeal ? '0 0 14px rgba(110, 215, 255, 0.75)' : '';
    flipBtn.setAttribute('aria-label', inSky ? 'พลิกแรงโน้มถ่วง 180 องศา กลับสู่เมืองชั้นล่าง' : 'พลิกแรงโน้มถ่วง 180 องศา ขึ้นไปเดินเมืองกลับหัวบนเพดาน');
  };
  syncBtn(false);

  // ---- Player binding & 180° World-Flip state machine
  let player = null, hero = null, sounds = null;
  let flipping = false, flipT = 0, swapped = false, cooldown = 1.0, sealCharge = 0, sealArmed = true;
  const FLIP_SWAP_T = 1.22;
  const FLIP_TOTAL_T = 1.68;
  const startPos = new THREE.Vector3();
  const destPos = new THREE.Vector3();
  let startYaw = Math.PI, destYaw = Math.PI;
  const camFrom = new THREE.Vector3(), lookFrom = new THREE.Vector3();

  const pickLanding = (px, pz, nextIdx) => {
    const nextLv = states[nextIdx].level;
    const rx = flipX(px), rz = pz;
    // Check if direct 180° counterpart (flipX(x), z) lands on walkable ground in the opposite city!
    for (const testY of [7.8, 11.0, 12.6, 6.2, 9.4, 13.4]) {
      if (nextLv.footing(rx, rz, testY) === 'ground') {
        const gy = nextLv.standAt(rx, rz, testY);
        if (Math.abs(gy - testY) < 1.0) return { x: rx, y: gy, z: rz };
      }
    }
    // Otherwise land cleanly on the nearest Gravity-Flip Seal in the opposite city!
    const portals = PORTALS_BY_STATE[stateIdx];
    let best = portals[0], bestD = Infinity;
    for (const pt of portals) {
      const d = Math.hypot(px - pt.x, pz - pt.z);
      if (d < bestD) { bestD = d; best = pt; }
    }
    const gy = nextLv.standAt(best.toX, best.toZ, best.toY);
    return { x: best.toX, y: isFinite(gy) && gy < 40 ? gy : best.toY, z: best.toZ };
  };

  function triggerFlip() {
    if (flipping || !player) return;
    const nextIdx = 1 - stateIdx;
    flipping = true;
    flipT = 0;
    swapped = false;
    sealCharge = 0;
    startPos.copy(player.position);
    startYaw = player.heading ?? Math.PI;
    const land = pickLanding(startPos.x, startPos.z, nextIdx);
    destPos.set(land.x, land.y, land.z);
    destYaw = -startYaw;
    camFrom.copy(camera.position);
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    lookFrom.copy(camera.position).addScaledVector(fwd, 5.0);
    if (hero && hero.play) hero.play('jump_air', 0.18);
    if (sounds && sounds.context) playGravityFlipChord(sounds.context, nextIdx === 1, sounds.volume ?? 1);
  }

  flipBtn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    triggerFlip();
  };

  // ---- Instance matrix assembly every frame
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  const tmpMat = new THREE.Matrix4();
  const curbOff = new THREE.Vector3();
  const rot180Z = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);

  function writeBridgeSegment(idx, pos, quat, w, h, len, glow) {
    // 1. Main pale-stone bridge deck slab
    tmpScale.set(w, h, len);
    tmpMat.compose(pos, quat, tmpScale);
    stoneInst.setMatrixAt(idx, tmpMat);
    glowAttr.array[idx] = glow;
    // 2 & 3. Left & right carved stone curb parapets (riding rigidly with the folding slab!)
    const curbW = 0.48, curbH = 0.72;
    for (let s = 0; s < 2; s++) {
      const sign = s === 0 ? -1 : 1;
      curbOff.set(sign * (w * 0.5 - curbW * 0.5), h * 0.5 + curbH * 0.5 - 0.05, 0).applyQuaternion(quat).add(pos);
      tmpScale.set(curbW, curbH, len * 0.96);
      tmpMat.compose(curbOff, quat, tmpScale);
      stoneInst.setMatrixAt(idx + 1 + s, tmpMat);
      glowAttr.array[idx + 1 + s] = glow * 1.15;
    }
    return idx + 3;
  }

  function updateInstances(dt, walkerPos) {
    let cursor = 0;
    const activeBridges = bridges[stateIdx];
    const ceilBridges = bridges[1 - stateIdx];

    // 1. Active gravity-state Doctor Strange Folding Bridges
    for (const b of activeBridges) {
      const d0 = walkerPos ? Math.hypot(walkerPos.x - XC, walkerPos.z - b.z0) : 99;
      const d1 = walkerPos ? Math.hypot(walkerPos.x - XC, walkerPos.z - b.z1) : 99;
      const onSpan = walkerPos && walkerPos.z >= b.zLo - 2.0 && walkerPos.z <= b.zHi + 2.0 && Math.abs(walkerPos.x - XC) < 7.0;
      const wantAwake = onSpan || Math.min(d0, d1) < 16.5;

      if (wantAwake && !b.awake) {
        b.awake = true;
        b.fromEnd = d0 <= d1 ? 0 : 1;
        if (sounds && sounds.context) playBridgeFoldChord(sounds.context, sounds.volume ?? 1);
      } else if (!wantAwake && b.awake && Math.min(d0, d1) > 23.5) {
        b.awake = false;
      }

      let minFold = 1;
      const n = b.segments.length;
      for (let i = 0; i < n; i++) {
        const seg = b.segments[i];
        const order = b.fromEnd === 0 ? i : (n - 1 - i);
        if (b.awake) {
          // Staggered wave: nearest slabs fold first so she can step right on!
          const rate = 2.5 - order * 0.16;
          seg.fold = Math.min(1, seg.fold + dt * rate);
        } else {
          seg.fold = Math.max(0, seg.fold - dt * (1.15 - order * 0.08));
        }
        minFold = Math.min(minFold, seg.fold);
        const e = easeOutCubic(seg.fold);
        const bob = (1 - e) * Math.sin(uTime.value * 1.35 + i * 1.1 + b.seed) * 0.42;
        tmpPos.lerpVectors(seg.restPos, seg.lockPos, e);
        tmpPos.y += bob;
        tmpQuat.slerpQuaternions(seg.restQuat, seg.lockQuat, e);
        const motionGlow = Math.sin(seg.fold * Math.PI);
        seg.glow = 0.22 + 0.78 * Math.max(motionGlow, e * 0.58);
        cursor = writeBridgeSegment(cursor, tmpPos, tmpQuat, seg.w, seg.h, seg.len, seg.glow);
      }
      b.locked = minFold >= 0.80;
    }

    // 2. Opposite city's bridges hanging upside-down overhead (transformed by M(x, y, z) = (0.4 - x, 60 - y, z))
    for (const b of ceilBridges) {
      for (let i = 0; i < b.segments.length; i++) {
        const seg = b.segments[i];
        // Slowly breathe between half-folded and floating Inception angles high overhead!
        const slow = 0.35 + 0.25 * Math.sin(uTime.value * 0.45 + i * 0.9 + b.seed);
        tmpPos.lerpVectors(seg.restPos, seg.lockPos, slow);
        tmpPos.set(flipX(tmpPos.x), flipY(tmpPos.y), tmpPos.z);
        tmpQuat.slerpQuaternions(seg.restQuat, seg.lockQuat, slow);
        tmpQuat.premultiply(rot180Z);
        cursor = writeBridgeSegment(cursor, tmpPos, tmpQuat, seg.w, seg.h, seg.len, 0.45);
      }
    }

    // 3. Floating Inception Monoliths along the outer chasm flanks (slowly folding 90° as Vivi passes their Z!)
    for (let i = 0; i < monoliths.length; i++) {
      const m = monoliths[i];
      const dz = walkerPos ? Math.abs(walkerPos.z - m.basePos.z) : 40;
      const target = dz < 22.0 ? 1 : 0;
      m.fold += (target - m.fold) * Math.min(1, dt * 1.4);
      const e = smooth5(clamp01(m.fold));
      tmpPos.copy(m.basePos);
      if (stateIdx === 1) tmpPos.set(flipX(tmpPos.x), flipY(tmpPos.y), tmpPos.z);
      tmpPos.y += Math.sin(uTime.value * 0.85 + m.phase) * 0.65;
      tmpQuat.slerpQuaternions(m.qA, m.qB, e);
      tmpMat.compose(tmpPos, tmpQuat, m.scale);
      stoneInst.setMatrixAt(cursor, tmpMat);
      glowAttr.array[cursor] = 0.2 + 0.55 * e;
      cursor++;
    }

    stoneInst.instanceMatrix.needsUpdate = true;
    glowAttr.needsUpdate = true;
  }

  // Initialize bridge poses right away
  updateInstances(0.016, states[stateIdx].room.layout.spawn);

  return {
    group,
    flipBtn,
    get flipping() { return flipping; },
    get stateIndex() { return stateIdx; },
    get name() { return curState().name; },
    get room() { return curState().room; },
    get bridges() { return bridges[stateIdx]; },
    triggerFlip,
    syncVisibility() {
      states[stateIdx].room.group.visible = true;
      states[1 - stateIdx].room.group.visible = false;
    },
    bindPlayer({ player: pl, hero: hr, sounds: snd }) {
      player = pl;
      hero = hr;
      sounds = snd;
    },
    setSprite(pos, on = true) {
      sprPos.set(pos.x, pos.y, pos.z, on ? 8.5 : 0);
      for (const S of states) S.room.light.setSprite(pos, on);
    },
    async warm(ren, cam) {
      const v0 = states[0].room.group.visible;
      const v1 = states[1].room.group.visible;
      const vf = flipFxGroup.visible;
      const prevPow = uFlipPower.value;
      states[0].room.group.visible = true;
      states[1].room.group.visible = true;
      flipFxGroup.visible = true;
      uFlipPower.value = 1;
      try { await ren.compileAsync(scene, cam); } catch (_) { ren.compile(scene, cam); }
      states[0].room.group.visible = v0;
      states[1].room.group.visible = v1;
      flipFxGroup.visible = vf;
      uFlipPower.value = prevPow;
    },
    update(dt) {
      uTime.value += dt;
      if (cooldown > 0) cooldown = Math.max(0, cooldown - dt);

      // Update active cave room shaders (water, haze, sky, glyphs, runes, atoms, fire)
      const S = curState();
      S.room.update(dt, camera, player ? player.position : null);
      S.room.group.visible = true;
      states[1 - stateIdx].room.group.visible = false;

      if (flipping && player) {
        flipT += dt;
        flipFxGroup.visible = true;
        flipRingA.rotation.y = uTime.value * 2.6;
        flipRingB.rotation.x = Math.sin(uTime.value * 3.1) * 0.55;
        flipRingB.rotation.z = Math.cos(uTime.value * 2.7) * 0.55;

        if (!swapped && flipT < FLIP_SWAP_T) {
          const u = clamp01(flipT / FLIP_SWAP_T);
          const e = smooth5(u);
          uFlipPower.value = Math.min(1, u * 3.0);
          // Float Vivi weightlessly upward toward the Astral Midplane while rolling the world 180°!
          const liftY = startPos.y + (24.0 - startPos.y) * e;
          const liftX = startPos.x + (XC - startPos.x) * (e * 0.35);
          player.object.position.set(liftX, liftY, startPos.z);
          player.position.set(liftX, liftY, startPos.z);
          flipFxGroup.position.set(liftX, liftY + 0.9, startPos.z);
          if (hero && hero.update) hero.update(dt);

          // Camera pulls back to frame both cities & rolls smoothly 0 -> 180°!
          const roll = Math.PI * e;
          camera.up.set(-Math.sin(roll), Math.cos(roll), 0);
          const back = 4.6 + 2.6 * Math.sin(u * Math.PI * 0.5);
          const cpX = liftX - Math.sin(startYaw) * back;
          const cpZ = startPos.z - Math.cos(startYaw) * back;
          const cpY = liftY + 1.5 - 2.2 * e;
          camera.position.lerpVectors(camFrom, tmpPos.set(cpX, cpY, cpZ), Math.min(1, u * 2.2));
          camera.lookAt(liftX, liftY + 0.95, startPos.z);
        } else {
          if (!swapped) {
            swapped = true;
            stateIdx = 1 - stateIdx;
            states[stateIdx].room.group.visible = true;
            states[1 - stateIdx].room.group.visible = false;
            ceilWaterMesh.position.y = stateIdx === 0 ? flipY(7.65) : flipY(6.05);
            moteMat.uniforms.uDir.value = stateIdx === 0 ? 1.0 : -1.0;
            world.light.use(states[stateIdx].room.light);
            syncPlaces();
            hereY = destPos.y;
            camera.up.set(0, 1, 0);
            player.teleport(destPos.x, destPos.z, destYaw, destPos.y);
            syncBtn(false);
            onRoomSwap(states[stateIdx].room);
          }
          const v = clamp01((flipT - FLIP_SWAP_T) / (FLIP_TOTAL_T - FLIP_SWAP_T));
          const ev = easeOutCubic(v);
          uFlipPower.value = 1 - ev;
          const floatDown = (1 - ev) * 3.4;
          const curY = destPos.y + floatDown;
          player.object.position.set(destPos.x, curY, destPos.z);
          player.position.set(destPos.x, curY, destPos.z);
          flipFxGroup.position.set(destPos.x, curY + 0.85 * (1 - ev) + 0.06, destPos.z);
          if (hero && hero.update) hero.update(dt);

          const back = 7.2 - 2.9 * ev;
          camera.up.set(0, 1, 0);
          camera.position.set(
            destPos.x - Math.sin(destYaw) * back,
            curY + 1.75 * 0.82 + 0.95,
            destPos.z - Math.cos(destYaw) * back
          );
          camera.lookAt(destPos.x, curY + 1.4, destPos.z);

          if (flipT >= FLIP_TOTAL_T) {
            flipping = false;
            flipFxGroup.visible = false;
            uFlipPower.value = 0;
            cooldown = 1.5;
            sealArmed = false;   // let her admire the view after landing; re-arms as soon as she steps out of the circle
            player.teleport(destPos.x, destPos.z, destYaw, destPos.y);
            if (hero && hero.play) hero.play('idle', 0.15);
          }
        }
        updateInstances(dt, player.position);
        return;
      }

      // Normal play: check proximity to Gravity-Flip Seals & update folding bridges
      let nearAnySeal = false;
      if (player) {
        const px = player.position.x, py = player.position.y, pz = player.position.z;
        const portals = PORTALS_BY_STATE[stateIdx];
        let activePortal = null;
        for (const pt of portals) {
          const d = Math.hypot(px - pt.x, pz - pt.z);
          if (d < pt.r && Math.abs(py - pt.y) < 2.2) {
            nearAnySeal = true;
            if (d < 1.85 && cooldown <= 0 && sealArmed) activePortal = pt;
          }
        }
        if (!nearAnySeal) sealArmed = true;
        if (activePortal) {
          sealCharge = Math.min(1, sealCharge + dt / 0.85);
          flipFxGroup.visible = true;
          flipFxGroup.position.set(activePortal.x, activePortal.y + 0.12 + sealCharge * 0.65, activePortal.z);
          flipRingA.rotation.y = uTime.value * (1.8 + sealCharge * 3.0);
          flipRingB.rotation.x = sealCharge * 0.45;
          uFlipPower.value = sealCharge * 0.85;
          if (sealCharge >= 1) {
            triggerFlip();
            return;
          }
        } else {
          sealCharge = Math.max(0, sealCharge - dt * 2.5);
          if (sealCharge <= 0.01) {
            flipFxGroup.visible = false;
            uFlipPower.value = 0;
          } else {
            uFlipPower.value = sealCharge * 0.7;
          }
        }
      }
      syncBtn(nearAnySeal);
      updateInstances(dt, player ? player.position : null);
    },
    dispose() {
      scene.remove(group);
      world.group.remove(twinRoom.group);
      if (twinDig.any) twinDig.drop();
      twinRoom.dispose();
      unitBox.dispose();
      stoneMat.dispose();
      ceilWaterGeo.dispose();
      ceilWaterMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      flipRingGeo.dispose();
      flipRingMat.dispose();
      flipDomeGeo.dispose();
      flipDomeMat.dispose();
    },
  };
}
