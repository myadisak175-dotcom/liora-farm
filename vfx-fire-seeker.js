/* ==========================================================================
   vfx-fire-seeker.js  —  🎯 ไฟตามเป้า: the fire's held charge (vfx-gym.html)
   (8 Dec 2026: her reference clip, a circle of magic opened before the caster that lets go bolts which curve round
   onto three targets at once: "ชอบ ท่า นี้ มาก อยากใส่ คอมโบไฟ ชาจ กับ ปัดขึ้น"; she chose this half of the clip for
   the charge held and let go, the fire's own colours, not the clip's purple.)

   One job: the charge and its letting go. While her button is held, circles of the shared kit open before her chest,
   one layer more at each level, turning against each other, with a small circle on the rim for every ball of fire
   that will be let go (1, 2, 3, and 3 bigger ones at the full charge). Let go: the circles flare and burn away, and
   from each small circle a fireball leaves, bows out wide and comes round onto a target of its own.

   It draws nothing of its own (0 draws, 0 shaders): the circles are vfx-magic-circle.js' ('solar'), the fireballs
   vfx-fireball.js' (launch: arcSide, arcBias, sigil false), so they are the fire's own fireballs, with their
   trails, their smoke and their small burst. What goes with them (light, sound, air, the camera) is the page's:
   the callbacks below, and the fireball kit's own onCast / onFly / onImpact with info.kind 'seeker'.

     const seeker = createVfxFireSeeker({ heightAt, getDummies, circles, fireball, onCast, onChargeTick,
                                          onChargeStep, onChargeEnd, onRelease })
     seeker.lance({ pos, target, yaw, feet, size, hold, fullCharge, throwHit })   she takes the charge (as the other
                                                                                 held kits: vfx-fire-crescent.js)
     seeker.aimLance(yaw, target)        she turns while she holds it
     seeker.releaseLance({ throwHit, yaw, target })   let go: the fireballs leave throwHit s from now. -> its level
     seeker.dropLance(reason)            given up (or taken by the swipe up: 'erupt')
     seeker.lanceLevel                   0..3 while held, -1 when not
     seeker.update(dt)                   before circles.update and fireball.update
   ========================================================================== */
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

export const FIRE_SEEKER = Object.freeze({
  chargeGrows: [0.30, 0.75, 1.25],      // s held (of a full charge of 1.25 s) at which it goes up a level
  // each level: how many fireballs, the main circle's radius (m, for a girl 1.75 m tall), a fireball's radius,
  // how hard it bursts (the fireball kit's blastScale: 1 is her quick shot's)
  tiers: [
    { shots: 1, radius: 0.52, orb: 0.28, blast: 0.92 },
    { shots: 2, radius: 0.64, orb: 0.30, blast: 0.98 },
    { shots: 3, radius: 0.76, orb: 0.32, blast: 1.04 },
    { shots: 3, radius: 0.90, orb: 0.38, blast: 1.20 },
  ],
  at: { ahead: 0.98, up: 1.20 },        // where the main circle stands: before her, above her feet (m, for 1.75 m)
  inner: { from: 1, k: 0.48, ahead: 0.30, spin: 1.65 },      // the small one before it, from level 1
  outer: { from: 2, k: 1.44, ahead: -0.22, spin: -0.52 },    // the wide one behind it, from level 2
  spin: 0.82,                           // the main circle's turning, rad/s
  moon: 0.285,                          // a rim circle's radius, of the main one's
  moonAhead: 0.08,                      // forward offset (m) so each moon + orb sits proud of the main circle
  // where on the main circle's rim each fireball's small circle sits, by how many there are: degrees from her
  // right, up over the top
  moons: { 1: [90], 2: [152, 28], 3: [90, 205, -25] },
  speed: 14.4,                          // m/s over the straight way to its target (its bowed way is longer)
  // how it bows: out to its side (m, and more by so much of the way's length), up (m; the top one more), where along
  // its way it is widest, plus a subtle alternating sweep on the center orb so it curves smoothly instead of vertical-popping
  bow: { side: 1.22, far: 0.055, lift: 1.25, top: 0.70, bias: 0.54, midCurve: 0.55 },
  smoke: 0.48,                          // restrained trail smoke over the carved flame ribbon
  trail: 0.48,                          // s its carved ribbon of fire lasts behind the orb
  gap: 0.065,                           // s from one fireball's leaving to the next
  reach: 10.5, fan: 2.1,                // no dummy before her: where they land, m ahead, m apart
  close: 0.34,                          // s the circles take to burn away once let go
});

export function createVfxFireSeeker({
  heightAt = () => 0,
  getDummies = () => [],
  circles = null,
  fireball = null,
  onCast = null,
  onChargeTick = null,
  onChargeStep = null,
  onChargeEnd = null,
  onRelease = null,
} = {}) {
  const S = FIRE_SEEKER;
  const object = new THREE.Group();
  object.name = 'vfx-fire-seeker';
  let held = null;
  let castParity = 1;
  const sched = [];
  const vFeet = new THREE.Vector3();
  const centre = [0, 0, 0], fwd = [0, 0, 1], right = [-1, 0, 0];

  function feetOf(h) {
    const f = h.feet;
    if (f) { if (Array.isArray(f)) vFeet.set(f[0], f[1], f[2]); else vFeet.copy(f); } else vFeet.set(h.posFallback[0], 0, h.posFallback[2]);
    vFeet.y = heightAt(vFeet.x, vFeet.z);
    return vFeet;
  }
  // where the main circle stands now, the way it faces, and her right
  function place(h) {
    const f = feetOf(h), k = h.size;
    fwd[0] = Math.sin(h.yaw); fwd[1] = 0; fwd[2] = Math.cos(h.yaw);
    right[0] = -Math.cos(h.yaw); right[1] = 0; right[2] = Math.sin(h.yaw);
    centre[0] = f.x + fwd[0] * S.at.ahead * k;
    centre[1] = f.y + S.at.up * k;
    centre[2] = f.z + fwd[2] * S.at.ahead * k;
  }
  const along = (d) => [centre[0] + fwd[0] * d, centre[1], centre[2] + fwd[2] * d];
  // a point on the main circle's rim, `deg` from her right up over the top (and `front` ahead along fwd)
  function rim(deg, r, front = 0) {
    const a = deg * Math.PI / 180, c = Math.cos(a) * r, s = Math.sin(a) * r;
    return [centre[0] + right[0] * c + fwd[0] * front, centre[1] + s, centre[2] + right[2] * c + fwd[2] * front];
  }

  function closeAll(h, dur) {
    for (const c of [h.main, h.inner, h.outer]) if (c) c.close(dur);
    h.main = h.inner = h.outer = null;
  }

  function lance({ pos = [0, 1.3, 0], target = null, yaw = 0, feet = null, size = 1, hold = true, fullCharge = 1.25, throwHit = 0.11 } = {}) {
    dropLance('restart');
    held = {
      t: 0, holding: !!hold, releasing: false, fired: false, throwT: 0, throwHit,
      fullCharge, level: hold ? 0 : 3, yaw, size, feet, posFallback: [...pos],
      target: target ? [target[0], target[1], target[2]] : null,
      radius: S.tiers[0].radius * size * 0.6,      // the main circle's, eased to its level's
      moonT: [0, 0, 0],                             // when each rim circle appeared (s of held.t)
      moonDeg: [0, 0, 0],                           // where on the rim each is now (degrees: eased to its place)
      main: null, inner: null, outer: null,
    };
    place(held);
    if (circles) {
      held.main = circles.open({ pos: centre, normal: fwd, radius: held.radius, style: 'solar', spinRate: S.spin, openDur: 0.24 });
    }
    onCast?.([...centre], [...fwd], { kind: 'charge', level: held.level, fullCharge, size, feet: [vFeet.x, vFeet.y, vFeet.z] });
    return held.level;
  }

  function aimLance(yaw, target = undefined) {
    if (!held || !held.holding) return;
    held.yaw = yaw;
    if (target !== undefined) held.target = target ? [target[0], target[1], target[2]] : null;
  }

  function dropLance(reason = 'drop') {
    if (!held) return;
    const h = held;
    held = null;
    closeAll(h, reason === 'erupt' ? 0.22 : 0.16);
    onChargeEnd?.({ reason, level: h.level });
  }

  function releaseLance({ throwHit = 0.11, yaw, target } = {}) {
    if (!held) return -1;
    const h = held;
    if (yaw !== undefined) h.yaw = yaw;
    if (target !== undefined) h.target = target ? [target[0], target[1], target[2]] : null;
    if (h.releasing) return h.level;
    h.holding = false;
    h.releasing = true;
    h.throwT = 0;
    h.throwHit = Math.max(0.03, throwHit);
    place(h);
    onChargeEnd?.({ reason: 'release', level: h.level });
    onCast?.([...centre], [...fwd], { kind: 'release', level: h.level, leaves: h.throwHit, size: h.size });
    return h.level;
  }

  // The targets, one for each fireball, from her left to her right: the dummies nearest her aim (the one she aims at
  // first), each taken once while there are enough; with none before her, a fan over the ground ahead
  function pickTargets(h, n) {
    const f = feetOf(h), fx = fwd[0], fz = fwd[2];
    const list = [];
    for (const d of getDummies() || []) {
      const dx = d.pos.x - f.x, dz = d.pos.z - f.z, dist = Math.hypot(dx, dz);
      if (dist < 1.5 || dist > 24) continue;
      const dot = (dx * fx + dz * fz) / dist;
      if (dot < 0.2) continue;
      const aimed = h.target && Math.hypot(d.pos.x - h.target[0], d.pos.z - h.target[2]) < 0.6;
      list.push({ at: [d.pos.x, d.pos.y + 1.0, d.pos.z], score: aimed ? -1 : dist * (1.35 - dot) });
    }
    list.sort((a, b) => a.score - b.score);
    const out = list.slice(0, n).map((t) => t.at);
    if (!out.length) {
      const offs = n === 1 ? [0] : n === 2 ? [-0.5, 0.5] : [-1, 0, 1];
      for (const o of offs) {
        const x = f.x + fx * S.reach + right[0] * o * S.fan, z = f.z + fz * S.reach + right[2] * o * S.fan;
        out.push([x, heightAt(x, z) + 0.95, z]);
      }
    }
    for (let i = 0; out.length < n; i++) out.push(out[i % out.length]);
    // from her left to her right
    const side = (p) => (p[0] - f.x) * right[0] + (p[2] - f.z) * right[2];
    return out.sort((a, b) => side(a) - side(b));
  }

  // They are let go: one fireball from each rim circle, to a target of its own, bowed out to its own side
  function fire(h) {
    h.fired = true;
    place(h);
    castParity *= -1;
    const tier = S.tiers[h.level], n = tier.shots, k = h.size;
    const targets = pickTargets(h, n);
    // the rim circles from her left to her right, as the targets are
    const order = S.moons[n].slice().sort((a, b) => Math.cos(a * Math.PI / 180) - Math.cos(b * Math.PI / 180));
    for (let j = 0; j < n; j++) {
      const deg = order[j], from = rim(deg, h.radius * 1.04, S.moonAhead * k), to = targets[j];
      const a = deg * Math.PI / 180, dist = Math.hypot(to[0] - from[0], to[2] - from[2]);
      const sideBow = Math.abs(Math.cos(a)) < 0.25
        ? castParity * S.bow.midCurve * k
        : Math.cos(a) * (S.bow.side + S.bow.far * dist) * k;
      const opts = {
        kind: 'seeker',
        chargeTime: 0.03,
        radius: tier.orb * k,
        speed: S.speed,
        arcSide: sideBow,
        arcLift: (S.bow.lift + S.bow.top * Math.max(0, Math.sin(a))) * k,
        arcBias: S.bow.bias,
        blastScale: tier.blast * k,
        sigil: false,
        tier: 0,
        burst: 'small',
        trailLife: S.trail,
        trailRate: S.smoke,
        ribbonPalette: 'fireFlame',
        ribbonStyle: 'anime',
        ribbonWidth: tier.orb * k * 2.15,
        ribbonMinStep: 0.07,
        heat: 0.90,
      };
      // (the middle one first, then out to the sides: n 3 -> its order 1, 0, 2)
      const turn = n === 3 ? [1, 0, 2][j] : j;
      sched.push({ delay: turn * S.gap, fn: () => fireball && fireball.launch(from, to, opts) });
    }
    if (h.main) h.main.pulse(1.4);
    closeAll(h, S.close);
    onRelease?.([...centre], [...fwd], { level: h.level, shots: n, size: k, radius: h.radius });
  }

  function update(dt) {
    for (let i = sched.length - 1; i >= 0; i--) {
      sched[i].delay -= dt;
      if (sched[i].delay <= 0) sched.splice(i, 1)[0].fn();
    }
    if (!held) return;
    const h = held, k = h.size;
    h.t += dt;
    place(h);
    if (h.holding) {
      const grows = S.chargeGrows, sc = h.fullCharge / grows[2];
      let lv = 0;
      for (let i = 0; i < grows.length; i++) if (h.t >= grows[i] * sc) lv = i + 1;
      while (h.level < lv) {
        h.level++;
        if (h.main) h.main.pulse(h.level === 3 ? 1.2 : 0.8);
        onChargeStep?.([...centre], h.level, { size: k, radius: S.tiers[h.level].radius * k });
      }
    } else if (h.releasing && !h.fired) {
      h.throwT += dt;
      if (h.throwT >= h.throwHit) { fire(h); held = null; return; }
    }

    // the circles: the main one eased to its level's size, a layer more at each level, each where it stands now
    const tier = S.tiers[h.level];
    h.radius += (tier.radius * k - h.radius) * Math.min(1, dt * 9);
    const n = tier.shots, degs = S.moons[n], moons = [];
    const relU = h.releasing ? clamp(h.throwT / Math.max(0.03, h.throwHit), 0, 1) : 0;
    const relPinch = h.releasing ? (1 - 0.18 * Math.sin(relU * Math.PI)) : 1;

    for (let i = 0; i < n; i++) {
      if (!h.moonT[i]) { h.moonT[i] = h.t; h.moonDeg[i] = degs[i]; }
      const turn = ((degs[i] - h.moonDeg[i] + 540) % 360) - 180;
      h.moonDeg[i] += turn * Math.min(1, dt * 8);
      const open = smoothstep(0, 0.2, h.t - h.moonT[i]);
      const mPos = rim(h.moonDeg[i], h.radius * 1.04, S.moonAhead * k);
      moons.push(mPos);
      if (circles) {
        circles.draw({
          pos: mPos, normal: fwd, radius: h.radius * S.moon * (0.62 + 0.38 * open), style: 'solar',
          spin: -h.t * 2.4 + i * 2.1, alpha: open, open, pop: 0.7 + 0.3 * open + relU * 0.14,
          flare: Math.max((1 - open) * 0.85, relU * 0.9), seed: 0.37 + i * 0.21,
        });
      }
      if (fireball) {
        const pulse = h.level >= 3 ? (1 + 0.065 * Math.sin(h.t * 14 + i * 2.1)) : 1;
        fireball.stampOrb(mPos, fwd, {
          radius: tier.orb * k * 0.66 * (0.22 + 0.78 * open) * pulse * relPinch,
          alpha: Math.min(1, open * 1.35),
          spin: h.t * 3.8 + i * 1.9,
          seed: 0.19 + i * 0.31,
          stretch: relU * 0.35,
          heat: clamp(0.86 + 0.04 * h.level + relU * 0.14, 0.8, 1.08),
          tailScale: 0.42 + relU * 0.28,
        });
      }
    }
    for (let i = n; i < 3; i++) h.moonT[i] = 0;

    if (h.holding) {
      onChargeTick?.([...centre], { level: h.level, dt, size: k, radius: h.radius, t: h.t, moons });
    }
    if (!circles) return;
    if (h.main) h.main.set({ pos: centre, normal: fwd, radius: h.radius });
    if (h.level >= S.inner.from && !h.inner) {
      h.inner = circles.open({ pos: along(S.inner.ahead * k), normal: fwd, radius: h.radius * S.inner.k, style: 'solar', spinRate: S.inner.spin, openDur: 0.2 });
    }
    if (h.level >= S.outer.from && !h.outer) {
      h.outer = circles.open({ pos: along(S.outer.ahead * k), normal: fwd, radius: h.radius * S.outer.k, style: 'solar', spinRate: S.outer.spin, openDur: 0.26 });
      h.outer.set({ alpha: 0.68 });
    }
    if (h.inner) h.inner.set({ pos: along(S.inner.ahead * k), normal: fwd, radius: h.radius * S.inner.k });
    if (h.outer) h.outer.set({ pos: along(S.outer.ahead * k), normal: fwd, radius: h.radius * S.outer.k });
  }

  function clear() {
    if (held) { closeAll(held, 0.05); held = null; }
    sched.length = 0;
  }

  return {
    object,
    ready: Promise.resolve(true),
    isReady: () => true,
    isActive: () => !!held || sched.length > 0,
    get lanceLevel() { return held ? held.level : -1; },
    lance,
    aimLance,
    releaseLance,
    dropLance,
    update,
    clear,
  };
}
