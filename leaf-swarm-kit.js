/* ==========================================================================
   leaf-swarm-kit.js  —  what the leaf swarm boss's shapes share (leaf-swarm-giant.js, leaf-swarm-serpent.js,
   leaf-swarm-storm.js): one job, the small tools they are built with. Nothing here is drawn.

     Spring                 a number carried to where it is sent, running a little past and settling (the animation standard)
     Heading                the way a shape faces, turned toward what it looks at no faster than its bulk allows (a boss
                            in a souls game turns after you heavily: you can get round it, it cannot spin on the spot)
     euler, mul3, frameTurn 3 x 3 turns, row by row (a bone's turn; the turn from one frame to another)
     cross, dot, sub, add, scale, len, norm     on [x, y, z]
     order                  a shape's leaf places put in order of height (a little shuffled): leaf i is the i-th lowest
                            place of every shape, so the top of one goes to the top of the next
     hangDir, acrossDir     a leaf's rest way off a body (hanging, as a ghillie's), and the way across it (its face out)
     keyAt                  the key pose of a timeline at a time
     place / local          from a shape's own frame (its middle on the ground, facing +z) to the world, and back
   ========================================================================== */
export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
export const bump = (x, c, w) => Math.exp(-((x - c) / w) * ((x - c) / w));
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const SUB = 1 / 120;                                            // springs are stepped at most this long at a time

// a number carried to where it is sent by a spring: w how fast (radians a second), z how much it runs past (1: not at all)
export class Spring {
  constructor(v = 0, w = 12, z = 0.62) { this.v = v; this.u = 0; this.to = v; this.w = w; this.z = z; this.k = 1; }
  step(dt) {
    const w = this.w * this.k;
    this.u += (w * w * (this.to - this.v) - 2 * this.z * w * this.u) * dt;
    this.v += this.u * dt;
  }
  set(v) { this.v = this.to = v; this.u = 0; }
}

// the way a shape faces (0: +z), turned toward a wanted way at no more than rate rad/s, gathering and losing its turn at
// accel rad/s² (a heavy body: it leans into a turn and comes out of it)
export class Heading {
  constructor(yaw = 0, rate = 1.1, accel = 5) { this.yaw = yaw; this.w = 0; this.rate = rate; this.accel = accel; }
  toward(want, dt, k = 1) {
    const d = wrap(want - this.yaw);
    const goal = clamp(d * 3.2, -this.rate * k, this.rate * k);
    const dw = clamp(goal - this.w, -this.accel * dt * Math.max(1, k), this.accel * dt * Math.max(1, k));
    this.w += dw;
    this.yaw = wrap(this.yaw + this.w * dt);
    return d;
  }
  hold(dt) { this.w *= Math.max(0, 1 - dt * 8); this.yaw = wrap(this.yaw + this.w * dt); }
  set(yaw) { this.yaw = yaw; this.w = 0; }
}

// from a shape's own frame (x across, z ahead) to the world, at (px, pz) facing yaw, and back
export function place(out, x, y, z, px, pz, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  out[0] = px + x * c + z * s; out[1] = y; out[2] = pz - x * s + z * c;
  return out;
}
export function local(out, wx, wy, wz, px, pz, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw), dx = wx - px, dz = wz - pz;
  out[0] = dx * c - dz * s; out[1] = wy; out[2] = dx * s + dz * c;
  return out;
}

// --------------------------------------------------------------------------
// 3 x 3 turns, row by row
// --------------------------------------------------------------------------
// R = Ry(y) Rx(x) Rz(z): z rolls it, x pitches it (an upright thing leans to +z, its front), y turns it
export function euler(o, x, y, z, oi = 0) {
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  const a01 = sy * sx, a02 = sy * cx, a21 = cy * sx, a22 = cy * cx;
  o[oi] = cy * cz + a01 * sz; o[oi + 1] = -cy * sz + a01 * cz; o[oi + 2] = a02;
  o[oi + 3] = cx * sz;        o[oi + 4] = cx * cz;             o[oi + 5] = -sx;
  o[oi + 6] = -sy * cz + a21 * sz; o[oi + 7] = sy * sz + a21 * cz; o[oi + 8] = a22;
  return o;
}
export function mul3(o, a, b, oi = 0, ai = 0, bi = 0) {
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++)
    o[oi + r * 3 + c] = a[ai + r * 3] * b[bi + c] + a[ai + r * 3 + 1] * b[bi + 3 + c] + a[ai + r * 3 + 2] * b[bi + 6 + c];
  return o;
}
// the turn that takes the frame (a, b, a x b) at rest to the frame (c, d, c x d) now: R = F_now F_rest^T
export function frameTurn(o, oi, a, b, c, d) {
  const ra = [a, b, cross(a, b)], rc = [c, d, cross(c, d)];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++)
    o[oi + r * 3 + k] = rc[0][r] * ra[0][k] + rc[1][r] * ra[1][k] + rc[2][r] * ra[2][k];
}
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// --------------------------------------------------------------------------
// leaves on a body
// --------------------------------------------------------------------------
// the places come in any order; they are put in order of height (each a little shuffled), so leaf i is the i-th lowest
export function order(keys, rnd) {
  const idx = Array.from(keys, (k, i) => i);
  const jit = keys.map(k => k + (rnd() - 0.5) * 0.08);
  idx.sort((a, b) => jit[a] - jit[b]);
  return idx;
}
// a leaf's rest direction off a body: hanging off it and down, as leaves on a ghillie hang (on top of the body they lie
// down its slope; underneath they hang straight); n: the way out of the body there
export function hangDir(n, rnd, out = 0.45, down = 0.85, wild = 0.32) {
  let t = [n[0] * n[1], -1 + n[1] * n[1], n[2] * n[1]];                // down, along the body's face there
  if (len(t) < 0.2) { const a = rnd() * TAU; t = [Math.cos(a), -0.3, Math.sin(a)]; }
  t = norm(t);
  const j = norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]);
  return norm([t[0] * down + n[0] * out + j[0] * wild, t[1] * down + n[1] * out + j[1] * wild, t[2] * down + n[2] * out + j[2] * wild]);
}
// the way across a leaf: square to it, its face toward the outside of the body, turned a little at random about it
export function acrossDir(d, n, rnd, roll = 0.7) {
  let s = cross(d, n);
  if (len(s) < 0.15) s = cross(d, norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]));
  s = norm(s);
  if (dot(cross(s, d), n) < 0) s = scale(s, -1);                     // (its face, s x d, looks out of the body)
  const a = (rnd() - 0.5) * 2 * roll, c = Math.cos(a), si = Math.sin(a), w = cross(d, s);
  return norm([s[0] * c + w[0] * si, s[1] * c + w[1] * si, s[2] * c + w[2] * si]);
}
export const eggArea = r => 4 * Math.PI * Math.pow(((r[0] * r[1]) ** 1.6 + (r[0] * r[2]) ** 1.6 + (r[1] * r[2]) ** 1.6) / 3, 1 / 1.6);

// a timeline of key poses: each from its time on (the springs carry the body from one to the next)
export function keyAt(keys, t) { let k = keys[0]; for (const e of keys) if (t >= e.at) k = e; return k; }
// the next key's time after t (the end of this key's span)
export function keyEnd(keys, t) { for (const e of keys) if (e.at > t) return e.at; return t; }
