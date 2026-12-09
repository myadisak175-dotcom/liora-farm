/* ==========================================================================
   vfx-fire-maelstrom.js  —  🌀 วังวนเพลิง: the fire's swipe up (vfx-gym.html)
   (8 Dec 2026: her reference clip's second half, a ball of power thrown up that comes down as a whirl drawing
   everything in, falls in on itself and bursts: "ชอบ ท่า นี้ มาก อยากใส่ คอมโบไฟ ชาจ กับ ปัดขึ้น"; she chose this half
   for the swipe up, the fire's own colours, and a burst smaller than ☀️ ตะวันถล่ม.)

   One job: the whirl, and when each part of the skill happens.
     thrown up   a fireball leaves her hand as she hurls it at the sky, goes up and over and comes down into the
                 middle of the place aimed at (vfx-fireball.js: launch, burst 'none')
     the whirl   where it comes down it hangs and grows, a boiling ball of fire (the fireball kit's own, charging:
                 its embers drawn in from all round), and round it a whirl of fire turns: broad arms wound into the
                 ball, their pattern racing in along them, a white crest on each arm's leading edge, standing up in
                 ridges that are lit from the ball (this file's one mesh, drawn twice: a wide whirl and a smaller,
                 faster one over it); ribbons of fire come down round it into the ball (vfx-ribbon-trail.js)
     falls in    the whirl is drawn into the ball in a moment and the ball drops
     bursts      the fireball kit's own explosion, the size its level says (burst 'dome': the page stands the fire's
                 dome over it, as for her charged fireball)
   Real in how it is, anime in its texture (docs/vfx-style.md, section 0): the ball, its smoke, its light and the
   burst are the fire's own; the whirl has ridges, light on them and flames that go the way the fire goes, drawn in
   the fireball's own colours and cut as its flames are.

   Idle: 0 draws. One shader, made at load: with the page's own renderer.compile when its object is in the scene by
   then (vfx-gym.html), or by warm(renderer) for a page that adds it later.

     const mael = createVfxFireMaelstrom({ heightAt, fog, fireball, ribbons, onBegin, onPull, onPullTick, onCollapse })
     vfxRoot.add(mael.object)
     mael.erupt({ centre, from, level, size })    -> the level used (0..3). from: where it leaves her hand
     mael.eruptBusy                               one is on its way (from the throw to the burst)
     mael.update(dt, camera)                      before ribbons.update and fireball.update
     mael.setFog({ colour, density }), mael.clear(), mael.warm(renderer)
   The fireball kit's callbacks tell the page of its two fireballs: info.kind 'maelLob' (thrown up; its landing has
   info.burst 'none') and 'maelCore' (the ball in the whirl, and its burst).
   ========================================================================== */
import * as THREE from 'three';
import { VFX_NOISE_GLSL, VFX_PREMUL_BLEND } from './vfx-shader-chunks.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

export const FIRE_MAELSTROM = Object.freeze({
  // each level of her charge: the whirl's radius (m, for a girl 1.75 m tall), the ball's radius, how hard it bursts
  // (the fireball kit's blastScale: her charged fireball's is 1.65; 1.25 and over breaks the ground and throws
  // rocks), how long it draws in (s)
  tiers: [
    { radius: 2.7, core: 0.60, blast: 0.88, pull: 0.85 },
    { radius: 3.1, core: 0.68, blast: 1.00, pull: 0.92 },
    { radius: 3.6, core: 0.78, blast: 1.14, pull: 1.00 },
    { radius: 4.2, core: 0.90, blast: 1.32, pull: 1.10 },
  ],
  // thrown up: s from the swipe until it is made over her hand, s it gathers there (it leaves as her hand does:
  // spear-rain-anim.js' SKY_THROW.let, 0.30 s), its radius, how high over the straight way it goes (framed cleanly), s in the air
  lob: { wait: 0.14, charge: 0.16, radius: 0.30, lift: 3.4, time: 0.54, trail: 0.26 },
  hover: 1.30,              // m over the ground the ball hangs
  tilt: 24,                 // degrees the whirl is tipped up toward where she threw it from, its far side high: seen
                            // from behind her as a whirl, not as a line (her camera is low: a level one is edge-on)
  drop: 0.20,               // s from the whirl's falling in to the burst (the ball's drop: the fireball kit's shortest flight)
  // the whirl: its two layers [the wide one, the small one over it]
  layers: [
    { k: 1.00, up: 0.00, arms: 3, twist: 2.8, lift: 0.16, ridge: 0.13, rate: 1.00, race: 2.6 },
    { k: 0.60, up: 0.28, arms: 2, twist: 3.5, lift: 0.19, ridge: 0.14, rate: 1.65, race: 3.5 },
  ],
  turn: [2.4, 6.8, 11.4],   // rad/s the whirl turns: as it opens, as it is about to fall in, falling in
  // trails of fire coming down round it into the ball (carved multi-strand fireFlame ribbons hugging the whirl bowl)
  ribbons: { waves: [0.0, 0.24, 0.48, 0.72], each: 3, life: 0.52, sweep: 1.85 * Math.PI, high: [0.35, 1.05], width: 0.56, tail: 0.44 },
  tick: 0.16,               // s between the page's ticks while it draws in (the camera's rumble, the dummies drawn to it)
});

// How the whirl is drawn: with the fireball's own fire. The colours are the fireball kit's flame ramp (vfx-fireball.js:
// fireRamp; soot, vermilion, amber, white-gold), and the flames are cut as its flame mantle's are + Voronoi flame-bite pockets:
// crisp along an arm's leading crest, thinned to jagged licking tongues toward its trailing edge, dark soot at tips.
const ARM_GLSL = /* glsl */`
// across the whirl's arms: the whole number is which arm, the fraction how far across it (0 its trailing edge, 1 its
// leading crest). It turns the way the angle grows, its inner parts ahead: wound in. q: the disc's own -1..1
float maelArms(vec2 q, float r, float twist, float arms, float turn) {
  return (atan(q.y, q.x) + log(max(r, 0.02)) * twist - turn) * arms / 6.2831853;
}
`;

const DISC_VS = /* glsl */`
uniform vec3 uCentre, uAcross, uAway, uUp;      // its middle; its plane's two ways (across her view, away from her) and its own up
uniform float uRadius, uLift, uRidge, uTwist, uArms, uTurn;
varying vec2 vQ;
varying vec3 vW, vN;
varying float vH;
${ARM_GLSL}
// its ridges: each arm swells up toward its crest and rolls over before it (no wall: a wave leaning the way it goes),
// highest half way out
float maelRidge(vec2 q) {
  float r = length(q);
  float u = fract(maelArms(q, r, uTwist, uArms, uTurn));
  // (none near the middle: wound that tight, the arms are finer than the mesh, and stood up they were a row of teeth)
  return sin(3.14159265 * pow(clamp(r, 1e-4, 1.0), 0.72)) * smoothstep(0.14, 0.44, r) * sin(3.14159265 * pow(max(u, 1e-4), 3.4));
}
// how high over its own plane, in radii
float maelHeight(vec2 q) {
  return uLift * pow(max(length(q), 1e-4), 1.45) + uRidge * maelRidge(q);
}
void main() {
  vec2 q = position.xz;
  vQ = q;
  vH = maelRidge(q);
  float e = 0.012;
  float hx = (maelHeight(q + vec2(e, 0.0)) - maelHeight(q - vec2(e, 0.0))) / (2.0 * e);
  float hz = (maelHeight(q + vec2(0.0, e)) - maelHeight(q - vec2(0.0, e))) / (2.0 * e);
  hx = clamp(hx, -3.0, 3.0); hz = clamp(hz, -3.0, 3.0);      // (across an arm's edge the fraction jumps: no spike there)
  vN = normalize(uUp - uAcross * hx - uAway * hz);
  vec3 p = uCentre + (uAcross * q.x + uAway * q.y) * uRadius + uUp * (maelHeight(q) * uRadius);
  vW = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const DISC_FS = /* glsl */`
uniform vec3 uCentre, uUp, uFog;
uniform float uRadius, uTwist, uArms, uTurn, uRace, uStrength, uHot, uAlpha, uFogD, uSeed;
varying vec2 vQ;
varying vec3 vW, vN;
varying float vH;
${VFX_NOISE_GLSL}
${ARM_GLSL}
// the fireball kit's flame ramp (vfx-fireball.js: fireRamp)
vec3 maelRamp(float t) {
  vec3 soot   = vec3(0.08, 0.04, 0.045);
  vec3 red    = vec3(0.76, 0.13, 0.025);
  vec3 orange = vec3(1.14, 0.48, 0.06);
  vec3 gold   = vec3(1.36, 0.96, 0.36);
  vec3 core   = vec3(1.52, 1.38, 1.02);
  vec3 c = mix(soot, red, smoothstep(0.04, 0.28, t));
  c = mix(c, orange, smoothstep(0.24, 0.56, t));
  c = mix(c, gold, smoothstep(0.52, 0.80, t));
  return mix(c, core, smoothstep(0.78, 0.98, t));
}
// flame noise over an arm: u across it (the same at its two edges: no seam where one arm ends and the next begins)
float armFbm(float u, float k, float y) {
  return mix(vfxFbm3(vec2(u * k, y)), vfxFbm3(vec2((u - 1.0) * k, y)), u);
}
void main() {
  vec2 q = vQ;
  float r = length(q);
  if (r >= 1.0 || uAlpha <= 0.003) discard;
  // the arms' edges waver (a noise that turns with the whirl)
  float ct = cos(uTurn), st = sin(uTurn);
  vec2 qr = vec2(ct * q.x + st * q.y, -st * q.x + ct * q.y);
  float ang = maelArms(q, r, uTwist, uArms, uTurn) + (vfxNoise2(qr * 3.4 + uSeed * 7.0) - 0.5) * 0.24;
  float u = fract(ang);
  float arm = mod(floor(ang), uArms);
  float t = 1.0 - u;                                  // 0 at the arm's leading crest .. 1 at its trailing edge

  // flames streaked along the arm and racing in toward the ball, a finer set carried on the first
  float along = log(max(r, 0.02)) * 2.5 + uRace + arm * 3.7 + uSeed * 9.0;
  float w1 = armFbm(u, 2.0, along * 0.95);
  float w2 = armFbm(u, 4.0, along * 1.90 + w1 * 1.6 + 2.3);
  float flames = w1 * 0.54 + w2 * 0.46;

  // Voronoi cel flame-bite pockets along trailing skirts & outer arms so flames tear organically into sharp licks
  float vor = vfxVoronoi(vec2(u * 2.6 + (w1 - 0.5) * 0.35, along * 0.74 + uSeed * 5.0));
  float biteThr = 0.14 + t * 0.24 + smoothstep(0.42, 0.96, r) * 0.26;
  float biteField = vor * 0.62 + flames * 0.38;
  float pocket = smoothstep(biteThr, biteThr + 0.24, biteField);
  float vorRim = smoothstep(biteThr - 0.04, biteThr + 0.06, biteField)
               * (1.0 - smoothstep(biteThr + 0.06, biteThr + 0.20, biteField))
               * smoothstep(0.16, 0.40, r);

  // an arm ends in a carved point at the rim; a whirl still weak is only its crests
  float thin = t + smoothstep(0.46, 0.98, r) * 0.78 + (1.0 - uStrength) * 0.52;
  float cutLo = 0.15 + min(1.6, thin) * 0.34;
  float cut = smoothstep(cutLo, cutLo + 0.36, flames + (1.0 - min(1.0, thin)) * 0.32)
            * mix(1.0, pocket, smoothstep(0.22, 0.56, r));

  // the ridges lit from the ball: a face turned to it is hotter
  vec3 n = normalize(vN);
  float lit = clamp(dot(n, normalize(uCentre + uUp * (0.55 * uRadius) - vW)), 0.0, 1.0);

  // sharp Unreal x Anime contrast: razor cream-gold leading crest & eye vs deep soot trailing tips
  float crestRidge = (1.0 - smoothstep(0.0, 0.18, t)) * (1.0 - smoothstep(0.32, 0.92, r));
  float eyeHot = (1.0 - smoothstep(0.18, 0.52, r)) * (0.65 + 0.35 * flames);
  float near = 1.0 - smoothstep(0.16, 0.95, r);
  float heat = (1.0 - t * 0.84) * 0.70 + (flames - 0.34) * 0.58 + (lit - 0.5) * 0.24 + vH * 0.12;
  heat = clamp(heat * (0.48 + 0.62 * near) + crestRidge * 0.28 + eyeHot * 0.24 + vorRim * 0.22 + uHot * 0.42, 0.0, 1.0);
  float sootEdge = smoothstep(0.22, 0.54, thin) * (1.0 - smoothstep(0.24, 0.56, heat));
  vec3 col = mix(maelRamp(heat), vec3(0.055, 0.025, 0.028), clamp(sootEdge * 0.84, 0.0, 0.86));
  col = mix(col, vec3(1.56, 1.40, 0.96), clamp(crestRidge * 0.45 + vorRim * 0.32, 0.0, 0.72));

  float mask = cut * (1.0 - smoothstep(0.88, 1.0, r)) * smoothstep(0.09, 0.24, r) * uAlpha;      // (its middle open: the ball's place)
  if (mask <= 0.014) discard;
  float a = clamp(mask * 1.22, 0.0, 0.96);
  float d = length(vW - cameraPosition);
  col = mix(col, uFog, (1.0 - exp(-uFogD * uFogD * d * d)) * 0.6);
  gl_FragColor = vec4(col * a, a);
}
`;

function buildDiscGeo(rings = 36, segs = 144) {
  const pos = [], idx = [];
  for (let j = 0; j <= rings; j++) {
    const r = 0.05 + 0.95 * (j / rings);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * TAU;
      pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
    }
  }
  const row = segs + 1;
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < segs; i++) {
      const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export function createVfxFireMaelstrom({
  heightAt = () => 0,
  fog = { colour: 0xd4dbe6, density: 0.011 },
  fireball = null,
  ribbons = null,
  seed = 20261209,
  onBegin = null,
  onPull = null,
  onPullTick = null,
  onCollapse = null,
} = {}) {
  const M = FIRE_MAELSTROM;
  let s = seed >>> 0;
  const rng = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  const object = new THREE.Group();
  object.name = 'vfx-fire-maelstrom';
  const uFog = { value: new THREE.Color(fog.colour) }, uFogD = { value: fog.density };
  const geo = buildDiscGeo();
  const discs = M.layers.map((L, i) => {
    const uniforms = {
      uCentre: { value: new THREE.Vector3() }, uAcross: { value: new THREE.Vector3(1, 0, 0) }, uAway: { value: new THREE.Vector3(0, 0, 1) },
      uUp: { value: new THREE.Vector3(0, 1, 0) }, uRadius: { value: 1 }, uLift: { value: L.lift }, uRidge: { value: L.ridge },
      uTwist: { value: L.twist }, uArms: { value: L.arms }, uTurn: { value: 0 }, uRace: { value: 0 }, uStrength: { value: 0 },
      uHot: { value: 0 }, uAlpha: { value: 0 }, uSeed: { value: 0 }, uFog, uFogD,
    };
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: DISC_VS, fragmentShader: DISC_FS, side: THREE.DoubleSide, ...VFX_PREMUL_BLEND });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 3 + i;      // (under the fireball kit's ball: 5, 6)
    object.add(mesh);
    return { mesh, uniforms, L };
  });

  let cur = null;                  // the one on its way
  const sched = [];
  const hide = () => { for (const d of discs) d.mesh.visible = false; };
  function endRibbons(c) {
    if (ribbons) for (const r of c.ribbons) if (!r.done) ribbons.end(r.id);
    c.ribbons.length = 0;
  }

  function erupt({ centre = [0, 0, 0], from = null, level = 0, size = 1 } = {}) {
    if (cur) return -1;
    const lv = clamp(Math.round(level), 0, 3), tier = M.tiers[lv], k = size;
    const cx = centre[0], cz = centre[2], gy = heightAt(cx, cz);
    const ball = [cx, gy + M.hover * k, cz];
    const hand = from ? [from[0], from[1], from[2]] : [cx, gy + 2.0 * k, cz];
    // its plane: across her view, away from her (tipped up), and its own up (tipped toward her)
    let ax = cx - hand[0], az = cz - hand[2];
    const al = Math.hypot(ax, az);
    if (al > 0.2) { ax /= al; az /= al; } else { ax = 0; az = 1; }
    const tl = M.tilt * Math.PI / 180, ct = Math.cos(tl), st = Math.sin(tl);
    const plane = { across: [az, 0, -ax], away: [ax * ct, st, az * ct], up: [-ax * st, ct, -az * st] };
    const c = cur = {
      t: 0, phase: 'lob', level: lv, tier, k, cx, cz, gy, ball, plane,
      tShow: M.lob.wait + M.lob.charge, tLand: M.lob.wait + M.lob.charge + M.lob.time, tDrop: 0, tBlast: 0,
      turn: rng() * TAU, race: rng() * 7, seed: rng(), tick: 0, wave: 0, ribbons: [],
    };
    c.tDrop = c.tLand + tier.pull;
    c.tBlast = c.tDrop + M.drop;
    // the ball of fire she throws up: made over her hand as her arm comes up, gone from it as the throw lets go
    sched.push({ at: M.lob.wait, fn: () => {
      if (!fireball) return;
      const dist = Math.hypot(ball[0] - hand[0], ball[1] - hand[1], ball[2] - hand[2]);
      fireball.launch(hand, ball, {
        kind: 'maelLob', chargeTime: M.lob.charge, radius: M.lob.radius * k, speed: Math.max(4.5, dist / M.lob.time),
        arcLift: M.lob.lift * k, sigil: false, tier: 0, burst: 'none', trailLife: M.lob.trail, trailRate: 0.48,
        ribbonPalette: 'fireFlame', ribbonStyle: 'anime', ribbonWidth: M.lob.radius * k * 2.1, ribbonMinStep: 0.07, heat: 0.92,
      });
    } });
    onBegin?.(hand, { level: lv, size: k, centre: [cx, gy, cz], leaves: c.tShow, lands: c.tLand, bursts: c.tBlast });
    return lv;
  }

  // it has come down: the ball hangs there and grows, the whirl takes hold
  function beginPull(c) {
    c.phase = 'pull';
    if (fireball) {
      fireball.launch([c.ball[0], c.ball[1] + 0.42 * c.k, c.ball[2]], [c.cx, c.gy + 0.25, c.cz], {
        kind: 'maelCore', chargeTime: c.tier.pull, radius: c.tier.core * c.k, speed: 60, arcLift: 0,
        blastScale: c.tier.blast * c.k, sigil: false, tier: 1, burst: 'dome',
      });
    }
    onPull?.([...c.ball], { level: c.level, size: c.k, radius: c.tier.radius * c.k, pull: c.tier.pull, bursts: c.tBlast - c.t });
  }

  // a wave of ribbons of fire, each coming down round the whirl into the ball
  function ribbonWave(c) {
    if (!ribbons) return;
    const R = c.tier.radius * c.k, n = M.ribbons.each, th0 = rng() * TAU;
    for (let i = 0; i < n; i++) {
      c.ribbons.push({
        id: ribbons.begin({ palette: 'fireFlame', style: 'anime', width: M.ribbons.width * c.k, life: M.ribbons.tail, minStep: 0.06 }),
        s: 0, th: th0 + (i / n) * TAU + (rng() - 0.5) * 0.5, r0: R * (0.94 + rng() * 0.22),
        h0: lerp(M.ribbons.high[0], M.ribbons.high[1], rng()) * c.k, life: M.ribbons.life * (0.9 + rng() * 0.25), done: false,
      });
    }
  }

  function update(dt) {
    if (!cur) return;
    const c = cur, k = c.k;
    c.t += dt;
    for (let i = sched.length - 1; i >= 0; i--) if (c.t >= sched[i].at) sched.splice(i, 1)[0].fn();
    if (c.phase === 'lob' && c.t >= c.tLand) beginPull(c);
    if (c.phase === 'pull' && c.t >= c.tDrop) {
      c.phase = 'drop';
      endRibbons(c);
      onCollapse?.([...c.ball], { level: c.level, size: k, radius: c.tier.radius * k, bursts: c.tBlast - c.t });
    }
    if (c.phase === 'drop' && c.t >= c.tBlast) { hide(); endRibbons(c); cur = null; sched.length = 0; return; }

    // how far along each part is
    const show = smoothstep(c.tShow, c.tLand, c.t);
    const p = clamp((c.t - c.tLand) / c.tier.pull, 0, 1);                 // drawing in
    const d = clamp((c.t - c.tDrop) / M.drop, 0, 1);                      // falling in
    const pulling = c.phase !== 'lob';
    const strength = pulling ? 0.44 + 0.56 * smoothstep(0, 0.28, p) : 0.44 * show;
    const grown = pulling ? 0.84 + 0.16 * smoothstep(0, 0.4, p) : 0.52 + 0.32 * show;
    const fall = 1 - 0.94 * Math.pow(d, 1.7);
    const rate = d > 0 ? M.turn[2] : lerp(M.turn[0], M.turn[1], pulling ? Math.pow(p, 1.5) : 0);
    c.turn += rate * dt;
    c.race += dt * (0.65 + 1.1 * strength + 2.2 * d);
    const R = c.tier.radius * k * grown * fall;
    for (const disc of discs) {
      const u = disc.uniforms, L = disc.L;
      disc.mesh.visible = show > 0.001;
      const lift = L.up * k * fall, P = c.plane;
      u.uCentre.value.set(c.ball[0] + P.up[0] * lift, c.ball[1] + P.up[1] * lift, c.ball[2] + P.up[2] * lift);
      u.uAcross.value.set(P.across[0], P.across[1], P.across[2]);
      u.uAway.value.set(P.away[0], P.away[1], P.away[2]);
      u.uUp.value.set(P.up[0], P.up[1], P.up[2]);
      u.uRadius.value = R * L.k;
      u.uTwist.value = L.twist + d * 2.8;
      u.uTurn.value = c.turn * L.rate;
      u.uRace.value = c.race * L.race * Math.sign(L.rate);
      u.uStrength.value = strength;
      u.uHot.value = 0.14 * p + 0.78 * d;
      u.uAlpha.value = Math.min(1, show * 3) * (1 - smoothstep(0.80, 1.0, d));
      u.uSeed.value = c.seed + L.k;
    }

    if (c.phase === 'pull') {
      // ribbons of fire: a wave of them, then another
      while (c.wave < M.ribbons.waves.length && p >= M.ribbons.waves[c.wave]) { c.wave++; ribbonWave(c); }
      c.tick -= dt;
      if (c.tick <= 0) {
        c.tick = M.tick;
        onPullTick?.([c.cx, c.gy, c.cz], { level: c.level, size: k, radius: c.tier.radius * k, p });
      }
    }
    if (ribbons && c.ribbons.length) {
      const core = c.tier.core * k * 0.9, P = c.plane;
      const sub = Math.max(1, Math.min(4, Math.ceil(dt / 0.011)));
      const rDt = dt / sub;
      for (const r of c.ribbons) {
        if (r.done) continue;
        for (let sIdx = 0; sIdx < sub; sIdx++) {
          r.s += rDt / r.life;
          const e = Math.min(1, r.s), th = r.th + M.ribbons.sweep * (0.25 * e + 0.75 * e * e);
          const rad = lerp(r.r0, core, Math.pow(e, 0.8)), up = r.h0 * Math.pow(1 - e, 1.4);
          const qx = Math.cos(th) * rad, qz = Math.sin(th) * rad;
          const wRib = M.ribbons.width * k * smoothstep(0, 0.16, e) * (1 - 0.52 * e);
          ribbons.push(r.id, [
            c.ball[0] + P.across[0] * qx + P.away[0] * qz + P.up[0] * up,
            c.ball[1] + P.across[1] * qx + P.away[1] * qz + P.up[1] * up,
            c.ball[2] + P.across[2] * qx + P.away[2] * qz + P.up[2] * up,
          ], wRib);
          if (r.s >= 1) { ribbons.end(r.id); r.done = true; break; }
        }
      }
    }
  }

  function clear() {
    if (cur) endRibbons(cur);
    cur = null;
    sched.length = 0;
    hide();
  }

  function setFog({ colour, density } = {}) {
    if (colour !== undefined) uFog.value.set(colour);
    if (density !== undefined) uFogD.value = density;
  }

  // its shader made before her first cast (a phone freezes a moment for each it has to make in play)
  function warm(renderer) {
    if (!renderer) return;
    const was = discs.map((d) => [d.mesh.visible, d.uniforms.uAlpha.value]);
    for (const d of discs) { d.mesh.visible = true; d.uniforms.uAlpha.value = 1; d.uniforms.uCentre.value.set(0, -999, 0); }
    renderer.compile(object, new THREE.PerspectiveCamera());
    discs.forEach((d, i) => { d.mesh.visible = was[i][0]; d.uniforms.uAlpha.value = was[i][1]; });
  }

  return {
    object,
    ready: Promise.resolve(true),
    isReady: () => true,
    isActive: () => !!cur,
    get eruptBusy() { return !!cur; },
    erupt,
    update,
    clear,
    setFog,
    warm,
  };
}
