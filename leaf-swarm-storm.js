/* ==========================================================================
   leaf-swarm-storm.js  —  the leaf swarm boss as a whirlwind: leaves 8.5 m high, narrow at the ground and wide at the
   top, every leaf going round; its top leans and wanders, its heart in its eye. One job: where each of its leaves should
   be this frame, and how it moves (leaf-swarm-forms.js hands it to the swarm; leaf-swarm-kit.js is what it is built with).

   It stands in the world at (place) and drifts after her (further than 8 m, it comes at her; it keeps about 6 m off),
   leaning into the way it goes, its top ahead.

   Its blows (each read by its wind-up, aiming at her while it winds up, committed once it goes):
     blow    drawn in tight and spun up, then burst out flat along the ground as a ring of blades 9 m wide, drawn back in
     combo   three volleys of blades thrown at her out of its side, two quick and one after a breath, each a stream of
             leaves flying past where she was and curling back into it
     delay   drawn up off the ground over her, hung there trembling, longer than she expects; then down on her, the
             leaves thrown out along the ground
     rush    leaned back, then thrown at her across the ground, a gust where it stops
     sweep   two arms of leaves wound out along the ground 9 m, swept round it (low: she can jump them)
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32 } from './stylized-nature.js';
import { TAU, clamp, smooth, mix, SUB, Spring, keyAt, order } from './leaf-swarm-kit.js';

export const STORM_MOVES = ['blow', 'combo', 'delay', 'rush', 'sweep'];
const H = 8.5;
const MOVES = {
  blow: [{ at: 0, beat: 'ดูดเข้า…' }, { at: 0.95, beat: 'ระเบิดใบมีด!' }, { at: 1.35, beat: 'ใบไม้กวาดรอบ' }, { at: 1.85, beat: 'ดูดกลับ' }, { at: 2.7, end: true }],
  combo: [{ at: 0, beat: 'ระลอก 1…' }, { at: 0.5, beat: 'ยิง!' }, { at: 0.75, beat: 'ระลอก 2…' }, { at: 1.0, beat: 'ยิง!' }, { at: 1.25, beat: 'ระลอก 3…' }, { at: 1.8, beat: 'ยิง!' }, { at: 2.4, beat: 'ดูดกลับ' }, { at: 3.3, end: true }],
  delay: [{ at: 0, beat: 'ลอยขึ้น…' }, { at: 0.7, beat: 'ลอยค้าง…' }, { at: 2.1, beat: 'กดลง!' }, { at: 2.3, beat: 'ใบไม้กระจาย' }, { at: 3.0, beat: 'ดูดกลับ' }, { at: 3.7, end: true }],
  // (the rush's later keys are set when it goes: it takes as long as the way to her is)
  rush: [{ at: 0, beat: 'โน้มตัว…' }, { at: 0.42, beat: 'พุ่ง!' }, { at: 9, beat: 'ปะทะ!' }, { at: 9.25, beat: 'ตั้งตัว' }, { at: 9.9, end: true }],
  sweep: [{ at: 0, beat: 'คลายแขน…' }, { at: 0.55, beat: 'แขนพายุกวาด!' }, { at: 1.95, beat: 'หุบแขน' }, { at: 2.6, end: true }],
};
const VOLLEYS = [{ at: 0.5, aim: 0.18 }, { at: 1.0, aim: -0.18 }, { at: 1.8, aim: 0 }];
const VOLLEY_SPEED = 24, RUSH_SPEED = 15;
const FAR = 8, NEAR = 6, DRIFT = 2.2, LIFT = 5.2, LEAN = 2.2, ARM = 9.2, HANG = 3.5;
const RING_OUT = 0.32;                                               // (its ring of blades runs out in this long: what it strikes, as it passes)

export function createStorm(count, seed, { heightAt = () => 0 } = {}) {
  const rnd = mulberry32(seed * 4013 + 7);
  const radius = h => 0.55 + 3.0 * Math.pow(h, 1.5);
  // ---- its leaves' places: up the funnel (as much as it is wide there), a skirt of them round its foot
  const H0 = new Float32Array(count), PH = new Float32Array(count), RR = new Float32Array(count), SK = new Uint8Array(count), RING = new Float32Array(count * 2), AO = new Float32Array(count), TILT = new Float32Array(count);
  const RP = new Float32Array(count), CT = new Float32Array(2 * 33);
  const VOL = new Int8Array(count).fill(-1), SPREAD = new Float32Array(count * 4), ARMS = new Float32Array(count * 2).fill(-1);
  const raw = [];
  while (raw.length < count) {
    const skirt = rnd() < 0.09;
    let h, rr;
    if (skirt) { h = rnd() * 0.09; rr = 1.3 + 2.7 * Math.pow(rnd(), 0.8); }
    else { h = rnd(); if (rnd() * 3.85 > radius(h)) continue; rr = 0.72 + 0.36 * Math.pow(rnd(), 0.7); }
    raw.push({ h, rr, skirt, ph: rnd() * TAU, ring: [4.5 + 5 * Math.pow(rnd(), 0.6), 0.35 + 1.5 * rnd()], tilt: (rnd() - 0.5) * 0.5 });
  }
  const ord = order(raw.map(r => r.h + (r.skirt ? -0.1 : 0)), rnd);
  ord.forEach((ri, i) => {
    const r = raw[ri];
    H0[i] = r.h; PH[i] = r.ph; RR[i] = r.rr; SK[i] = r.skirt ? 1 : 0; TILT[i] = r.tilt; RING[i * 2] = r.ring[0]; RING[i * 2 + 1] = r.ring[1];
    AO[i] = r.skirt ? 0.25 : clamp((1 - smooth(0.72, 1.06, r.rr)) * 0.7 + (1 - smooth(0.0, 0.35, r.h)) * 0.25, 0, 1);
  });
  // (dice of their own after the shape's: the shape comes out as it always did)
  for (let i = 0; i < count; i++) {
    // which volley a leaf goes in (from the funnel's middle: one in eleven for each), and its place in the stream
    if (!SK[i] && H0[i] > 0.15 && H0[i] < 0.85 && i % 11 < 3) VOL[i] = i % 11;
    SPREAD.set([(rnd() - 0.5) * 1.4, (rnd() - 0.5) * 0.9, rnd(), (rnd() - 0.5) * 0.6], i * 4);
    // its place on a sweeping arm (two leaves in three: the third keep the funnel): which arm, how far out
    if (!SK[i] && i % 3) { ARMS[i * 2] = i % 3 - 1; ARMS[i * 2 + 1] = 0.8 + (ARM - 0.8) * Math.pow(rnd(), 0.8); }
  }
  const spin = new Spring(1, 5, 0.9), tight = new Spring(1, 7, 0.7), tall = new Spring(1, 6, 0.7), blades = new Spring(0, 9, 0.75);
  const up = new Spring(0, 6, 0.7), arms = new Spring(0, 7, 0.75);
  const at0 = { x: 0, z: 0 };
  let face = 0, vx = 0, vz = 0, leanX = 0, leanZ = 0, tremble = 0;
  const form = {
    name: 'storm', count, height: H, state: 'idle', time: 0, move: null, beat: '', grip: 1, puff: 0,
    place: at0, get heading() { return face; },
    core: new THREE.Vector3(), coreShow: 0.8, eyes: [], eyeOpen: 0,
    contacts: [{ x: 0, z: 0, r: 2.4, k: 0.65 }], focus: new THREE.Vector3(0, 4, 0), onEvent: null,
    body: { x: 0, z: 0, r: 1.0 },
  };
  let clock = rnd() * 10, theta = 0, move = null, keys = null, hit = false, bladeT = 0, ringTheta = 0, armTheta = 0, trailT = 0;
  let rush = null, shot = [null, null, null];
  const look = new THREE.Vector3(0, 1.5, 12);
  const emit = e => form.onEvent?.(e);
  form.enter = (where = null) => {
    if (where) { at0.x = where.x; at0.z = where.z; face = where.yaw ?? face; }
    move = 'enter'; keys = [{ at: 0, beat: '' }, { at: 1.6, end: true }];
    form.state = 'enter'; form.time = 0; form.move = null; rush = null; vx = vz = 0;
    tall.v = 0.3; tall.u = 0; spin.v = 0.4; up.set(0); arms.set(0); blades.set(0);
  };
  form.attack = (name = 'blow') => {
    if (form.state !== 'idle' || !MOVES[name]) return false;
    move = name; keys = MOVES[name].map(k => ({ ...k }));
    form.state = 'attack'; form.time = 0; form.move = name; hit = false; rush = null; shot = [null, null, null]; trailT = 0;
    return true;
  };
  // the line up its middle: its wander, its lean, its tremble (h: 0 its foot .. 1 its top)
  const centre = (h, out) => {
    const k = Math.pow(h, 1.2);
    out[0] = Math.sin(clock * 0.55) * 0.9 * k + Math.sin(clock * 1.7 + h * 4) * 0.22 * h + Math.sin(clock * 0.21) * 0.5 + leanX * k + Math.sin(clock * 41 + h * 7) * tremble;
    out[1] = Math.cos(clock * 0.43) * 0.7 * k + Math.cos(clock * 1.3 + h * 3) * 0.2 * h + Math.sin(clock * 0.17 + 1) * 0.4 + leanZ * k + Math.cos(clock * 37 + h * 5) * tremble;
  };
  const c2 = [0, 0];
  const armAt = (a, R, out, gy) => {                                  // (a point on an arm, R m out)
    const ang = armTheta + a * Math.PI - R * 0.24;
    out[0] = at0.x + Math.cos(ang) * R; out[1] = gy + 0.35 + 1.3 * (1 - R / ARM); out[2] = at0.z + Math.sin(ang) * R;
    return out;
  };

  form.update = (dt, lookAt) => {
    if (lookAt) look.copy(lookAt);
    clock += dt; form.time += dt;
    let spinTo = 1, tightTo = 1, tallTo = 1, bladeTo = 0, upTo = 0, armTo = 0, tremTo = 0;
    form.beat = 'พายุใบไม้ · หมุนวน';
    const toX = look.x - at0.x, toZ = look.z - at0.z, dist = Math.hypot(toX, toZ) || 1;
    const gy = heightAt(at0.x, at0.z);
    let wantV = 0, homing = false;
    if (keys) {
      const k = keyAt(keys, form.time);
      if (k.end) { keys = null; move = null; form.state = 'idle'; form.move = null; }
      else if (k.beat) form.beat = k.beat;
    }
    const t = form.time;
    if (!keys) {
      if (dist > FAR) wantV = DRIFT * smooth(FAR, FAR + 3, dist); else if (dist < NEAR - 1) wantV = -0.8;
      face = Math.atan2(toX, toZ);
    } else if (move === 'blow') {
      if (t < 0.95) { spinTo = 2.6; tightTo = t < 0.82 ? 0.58 : 0.38; tallTo = 1.12; }
      else if (t < 1.85) { spinTo = 2.2; tightTo = 0.5; tallTo = 0.9; bladeTo = 1; }
      else spinTo = 1.3;
      if (t >= 0.95 && !hit) { hit = true; ringOut(); emit({ type: 'hit', at: new THREE.Vector3(at0.x, gy, at0.z), radius: 9.5, ring: RING_OUT, power: 1, move }); }
    } else if (move === 'combo') {
      spinTo = 1.9; tightTo = 0.85;
      // each volley aimed while it gathers, thrown (committed) at its time: at where she was then
      VOLLEYS.forEach((v, i) => {
        if (shot[i] || t < v.at) return;
        const a = Math.atan2(toX, toZ) + v.aim;
        const ox = at0.x + Math.sin(a) * 1.7, oz = at0.z + Math.cos(a) * 1.7, oy = gy + 2.6;
        const tx = look.x - ox, ty = look.y - 0.4 - oy, tz = look.z - oz, l = Math.hypot(tx, ty, tz) || 1;
        shot[i] = { t0: v.at, ox, oy, oz, dx: tx / l, dy: ty / l, dz: tz / l, fly: Math.min(1.1, (l + 2.5) / VOLLEY_SPEED) };      // (a little past her, not on into the camera behind her)
        emit({ type: 'volley', at: new THREE.Vector3(ox, oy, oz), dir: new THREE.Vector3(tx / l, ty / l, tz / l), speed: VOLLEY_SPEED, fly: shot[i].fly, hurt: 1.1, power: 0.6, move });
      });
    } else if (move === 'delay') {
      // up off the ground and over her, hung there trembling; then down on her
      if (t < 2.1) { upTo = 1; tightTo = 0.5; tallTo = 0.72; spinTo = 2.2; homing = t < 1.9; tremTo = 0.07 * smooth(0.7, 1.6, t); }
      else if (t < 3.0) { tightTo = 0.45; tallTo = 0.55; spinTo = 2.4; bladeTo = t < 2.7 ? 1 : 0; }
      else spinTo = 1.3;
      if (t >= 2.22 && !hit) { hit = true; ringOut(); emit({ type: 'hit', at: new THREE.Vector3(at0.x, gy, at0.z), radius: 7, ring: RING_OUT, power: 1.1, move }); }
    } else if (move === 'rush') {
      if (t < 0.42) { tightTo = 0.7; spinTo = 2.2; tallTo = 0.85; leanBack(toX / dist, toZ / dist, dt); }
      else if (!hit) {
        tightTo = 0.75; spinTo = 2.4; tallTo = 0.9;
        if (!rush) {
          // the way to her and a little past, as fast as it can go; the keys after it set to when it gets there
          const d = clamp(dist + 2, 4, 16), span = clamp(d / RUSH_SPEED, 0.45, 1.0);
          rush = { x0: at0.x, z0: at0.z, x1: at0.x + toX / dist * d, z1: at0.z + toZ / dist * d, t0: t, t1: t + span };
          keys[2].at = rush.t1; keys[3].at = rush.t1 + 0.25; keys[4].at = rush.t1 + 0.9;
        }
      } else { tightTo = 1; spinTo = 1.4; }
    } else if (move === 'sweep') {
      if (t < 0.55) { tightTo = 0.7; spinTo = 1.8; armTo = t / 0.55 * 0.3; }
      else if (t < 1.95) { tightTo = 0.6; spinTo = 2.2; armTo = 1; }
      else spinTo = 1.3;
    }
    // ---- where it goes: its drift after her; up over her; thrown at her
    if (rush) {
      const s = clamp((t - rush.t0) / (rush.t1 - rush.t0), 0, 1), e = s < 0.5 ? 2 * s * s : 1 - 2 * (1 - s) * (1 - s);
      const nx = mix(rush.x0, rush.x1, e), nz = mix(rush.z0, rush.z1, e);
      if (dt > 0) { vx = (nx - at0.x) / dt; vz = (nz - at0.z) / dt; }
      at0.x = nx; at0.z = nz;
      trail(dt, gy);
      if (s >= 1) {
        rush = null; hit = true; vx *= 0.3; vz *= 0.3;
        emit({ type: 'hit', at: new THREE.Vector3(at0.x, gy, at0.z), near: [[at0.x, gy + 1, at0.z]], radius: 4.5, hurt: 2.8, power: 0.8, move });
      }
    } else {
      let wx = toX / dist * wantV, wz = toZ / dist * wantV;
      if (homing) {
        // over her, but a few metres off on its own side of her, where she can see it hang (it comes down there)
        const hx = look.x - toX / dist * HANG, hz = look.z - toZ / dist * HANG;
        wx = (hx - at0.x) * 2.2; wz = (hz - at0.z) * 2.2;
        const l = Math.hypot(wx, wz); if (l > 6) { wx *= 6 / l; wz *= 6 / l; }
      }
      vx += (wx - vx) * Math.min(1, dt * 2.5); vz += (wz - vz) * Math.min(1, dt * 2.5);
      at0.x += vx * dt; at0.z += vz * dt;
    }
    // (it leans into the way it goes: its top ahead)
    let lx = vx * 0.16, lz = vz * 0.16;
    const ll = Math.hypot(lx, lz); if (ll > LEAN) { lx *= LEAN / ll; lz *= LEAN / ll; }
    if (!(move === 'rush' && t < 0.42)) { leanX += (lx - leanX) * Math.min(1, dt * 4); leanZ += (lz - leanZ) * Math.min(1, dt * 4); }
    tremble += (tremTo - tremble) * Math.min(1, dt * 6);
    spin.to = spinTo; tight.to = tightTo; tall.to = tallTo; blades.to = bladeTo; up.to = upTo; arms.to = armTo;
    blades.k = bladeTo > blades.v ? 2.4 : 1; up.k = upTo < up.v ? 3.2 : 1; arms.k = armTo > arms.v ? 1.6 : 1;
    const n = Math.max(1, Math.ceil(dt / SUB)), h = dt / n;
    for (let i = 0; i < n; i++) { spin.step(h); tight.step(h); tall.step(h); blades.step(h); up.step(h); arms.step(h); }
    theta += dt * spin.v;
    bladeT += dt;
    ringTheta += dt * 2.4 * Math.min(1, blades.v);
    armTheta += dt * (move === 'sweep' && t > 0.55 && t < 1.95 ? 4.6 : 1.2) * Math.max(0.05, arms.v);
    // its arms along the ground, while they sweep: what they strike, and dust from their tips
    if (move === 'sweep' && t > 0.55 && t < 1.95) {
      trailT -= dt;
      if (trailT <= 0) {
        trailT = 0.05;
        const R = Math.min(1, arms.v), near = [];
        for (const a of [0, 1]) for (const r of [2, 4, 6, 8, ARM]) near.push(armAt(a, r * R, [0, 0, 0], gy));
        emit({ type: 'trail', at: new THREE.Vector3(near[4][0], gy, near[4][2]), near, dust: [near[4], near[9]], radius: 1.5, hurt: 1.4, power: 0.6, move });
      }
    }
    const lift = up.v * LIFT;
    centre(0, c2);
    form.core.set(at0.x + c2[0], gy + lift + 2.0 * tall.v, at0.z + c2[1]);
    form.coreShow = 0.75 + 0.25 * smooth(0.5, 1, blades.v);
    const C = form.contacts[0];
    C.x = at0.x; C.z = at0.z; C.r = 2.2 * tight.v + 1.2 * blades.v + 1.5 * up.v + 3 * Math.max(0, arms.v); C.k = 0.65 * (1 - 0.5 * up.v);
    form.focus.set(at0.x, gy + 4 + lift * 0.4, at0.z);
    form.grip = 1 + 0.8 * Math.max(blades.v, arms.v) + (move === 'combo' ? 0.3 : 0) + (rush ? 0.8 : 0);
    form.body.x = at0.x; form.body.z = at0.z; form.body.r = up.v > 0.35 ? 0 : 1.0;
    form.lift = lift;
  };
  // the ring of blades goes out from where each leaf is round the funnel
  function ringOut() {
    bladeT = 0; ringTheta = 0;
    for (let i = 0; i < count; i++) RP[i] = PH[i] + theta * (5.0 - 3.0 * H0[i]) * (SK[i] ? 1.35 : 1);
  }
  // before the rush it leans back from her (its top away)
  function leanBack(ux, uz, dt) {
    leanX += (-ux * 1.1 - leanX) * Math.min(1, dt * 6); leanZ += (-uz * 1.1 - leanZ) * Math.min(1, dt * 6);
  }
  // its foot through the ground as it is thrown: what it strikes on the way
  function trail(dt, gy) {
    trailT -= dt;
    if (trailT > 0) return;
    trailT = 0.05;
    const near = [[at0.x, gy + 0.8, at0.z], [at0.x + leanX * 0.4, gy + 2.8, at0.z + leanZ * 0.4]];
    emit({ type: 'trail', at: new THREE.Vector3(at0.x, gy, at0.z), near, dust: [near[0]], radius: 2, hurt: 2.0, power: 0.6, move: 'rush' });
  }

  form.write = (P, D, S, V, A, Z, G) => {
    const tg = tight.v, tl = tall.v, bl = clamp(blades.v, 0, 1.2), am = clamp(arms.v, 0, 1.1), sp = theta, gy = heightAt(at0.x, at0.z), lift = up.v * LIFT;
    const out = smooth(0, 0.32, bladeT);                              // (the ring goes out fast, and stays)
    for (let b = 0; b <= 32; b++) { centre(b / 32, c2); CT[b * 2] = c2[0]; CT[b * 2 + 1] = c2[1]; }      // (its line, worked out at 33 heights)
    const t = form.time, ap = [0, 0, 0], ar = Math.min(1, am);
    for (let i = 0; i < count; i++) {
      const i3 = i * 3, i4 = i * 4, hh = H0[i], sk = SK[i];
      const w = (5.0 - 3.0 * hh) * (sk ? 1.35 : 1);                     // (its foot goes round faster than its top)
      const ang = PH[i] + sp * w;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const hb = Math.min(31.999, hh * 32), b0 = hb | 0, bt = hb - b0;
      const cx = CT[b0 * 2] + (CT[b0 * 2 + 2] - CT[b0 * 2]) * bt, cz = CT[b0 * 2 + 1] + (CT[b0 * 2 + 3] - CT[b0 * 2 + 1]) * bt;
      const bob = Math.sin(clock * 0.9 + PH[i] * 3) * 0.22;
      // (its skirt; up off the ground, a rope of leaves hanging from its foot to the ground, as a twister's)
      const f = hh / 0.09, rope = up.v;
      const r = sk ? mix(RR[i] * (0.8 + 0.2 * tg), 0.3 + 0.6 * f, rope) : radius(hh) * RR[i] * tg;
      const y = sk ? mix(0.15 + hh * 6 + Math.sin(clock * 2.3 + PH[i]) * 0.18, (lift + 0.3) * (1 - f) + 0.4 * f, rope) : lift + hh * H * tl + bob;
      let px = at0.x + cx + ca * r, py = gy + y, pz = at0.z + cz + sa * r;
      // the way round, a little up; its face out
      let dx = -sa, dy = (sk ? 0.12 : 0.32 + 0.25 * (1 - tg)) + TILT[i], dz = ca;
      let sx = ca, sy = 0, sz = sa;
      let vx2 = ca, vy2 = 0.25, vz2 = sa;
      let g = 1;
      if (bl > 0.001) {
        // the ring of blades: out along the ground, flat, going round fast
        const R = RING[i * 2] * out, Y = RING[i * 2 + 1], ra = RP[i] + ringTheta, rc = Math.cos(ra), rs = Math.sin(ra);
        const qx = at0.x + rc * R, qz = at0.z + rs * R;
        px = mix(px, qx, bl); py = mix(py, gy + Y, bl); pz = mix(pz, qz, bl);
        dx = mix(dx, -rs, bl); dy = mix(dy, 0.02, bl); dz = mix(dz, rc, bl);
        sx = mix(sx, rc, bl); sy = mix(sy, 0.0, bl); sz = mix(sz, rs, bl);
        vx2 = mix(vx2, 0, bl); vy2 = mix(vy2, 1, bl); vz2 = mix(vz2, 0, bl);
      }
      const a = ARMS[i * 2];
      if (am > 0.001 && a >= 0) {
        // the arms: two spirals of leaves wound out along the ground (their tips behind), swept round the way it spins
        const R = ARMS[i * 2 + 1] * ar, an = armTheta + a * Math.PI - R * 0.24, c = Math.cos(an), s = Math.sin(an);
        armAt(a, R, ap, gy);
        const qy = ap[1] + Math.sin(PH[i] * 5) * 0.25 + SPREAD[i4 + 1] * 0.3;
        const k = ar * smooth(0, 0.3, ar * 1.2 - (ARMS[i * 2 + 1] / ARM) * 0.25);
        px = mix(px, ap[0] + c * SPREAD[i4 + 3], k); py = mix(py, qy, k); pz = mix(pz, ap[2] + s * SPREAD[i4 + 3], k);
        dx = mix(dx, -s, k); dy = mix(dy, 0.05, k); dz = mix(dz, c, k);
        sx = mix(sx, c, k); sy = mix(sy, 0, k); sz = mix(sz, s, k);
        vx2 = mix(vx2, 0, k); vy2 = mix(vy2, 1, k); vz2 = mix(vz2, 0, k);
        g = 1 + k;
      }
      const v = VOL[i];
      if (v >= 0 && move === 'combo') {
        // a volley: gathered at the side it is thrown from, thrown in a stream past where she was, and curled back
        const s = shot[v], gather = smooth(VOLLEYS[v].at - 0.3, VOLLEYS[v].at, t);
        if (!s && gather > 0) {
          const a2 = Math.atan2(look.x - at0.x, look.z - at0.z) + VOLLEYS[v].aim;
          const ox = at0.x + Math.sin(a2) * 1.7, oz = at0.z + Math.cos(a2) * 1.7, oy = gy + 2.6;
          px = mix(px, ox + SPREAD[i4] * 0.3, gather); py = mix(py, oy + SPREAD[i4 + 1] * 0.3, gather); pz = mix(pz, oz + SPREAD[i4 + 3] * 0.5, gather);
          g = 1 + gather;
        } else if (s) {
          const e = t - s.t0 - SPREAD[i4 + 2] * 0.12;
          if (e > 0 && e < s.fly + 0.8) {
            const ex = VOLLEY_SPEED * Math.min(e, s.fly) + 8 * Math.max(0, e - s.fly);
            const qx = s.ox + s.dx * ex - s.dz * SPREAD[i4] * 0.5, qy = s.oy + s.dy * ex + SPREAD[i4 + 1] * 0.5, qz = s.oz + s.dz * ex + s.dx * SPREAD[i4] * 0.5;
            const back = smooth(s.fly, s.fly + 0.8, e), k = 1 - back;
            px = mix(qx, px, back); py = Math.max(gy + 0.2, mix(qy, py, back)); pz = mix(qz, pz, back);
            dx = mix(dx, s.dx, k); dy = mix(dy, s.dy, k); dz = mix(dz, s.dz, k);
            sx = mix(sx, -s.dz, k); sy = mix(sy, 0, k); sz = mix(sz, s.dx, k);
            g = 3 - 2 * back;
          } else if (e <= 0) g = 2;
        }
      }
      P[i3] = px; P[i3 + 1] = py; P[i3 + 2] = pz;
      D[i3] = dx; D[i3 + 1] = dy; D[i3 + 2] = dz;
      S[i3] = sx; S[i3 + 1] = sy; S[i3 + 2] = sz;
      V[i3] = vx2; V[i3 + 1] = vy2; V[i3 + 2] = vz2;
      A[i] = AO[i] * (1 - 0.6 * Math.max(bl, am));
      if (Z) Z[i] = 0.9;
      if (G) G[i] = g;
    }
  };
  form.update(0);
  return form;
}
