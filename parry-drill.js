/* ==========================================================================
   parry-drill.js  —  what is thrown at her to parry in the gym (vfx-gym.html, 6 Dec 2026): circles of magic that
   open round her, gather, and each let go one straight bolt at her chest.
   ("เวท ยิง มา จาก ทุก ทิศ พอ เรา กด แพรี่ ทัน โล่ ก็ จะ กัน ให้ เป็น live parry".)

   One job: where the circles stand, when they let go, how their bolts fly and what becomes of each: taken by her
   parry (asked of hex-parry.js every frame), or striking her. It draws nothing itself (vfx-hex-parry.js draws its
   circles and bolts) and does nothing to her (the page, on its events).

   The volleys, in turn (PARRY_DRILL.volleys), a breath apart:
     one      a circle before her (where her camera looks: she sees it gather)
     two      one before her, one behind: both let go at once
     three    before her and to both sides, 0.05 s apart: one press, if it is the right moment
     ring     six all round her, two of them high: all at once, a shield for each
   Every volley has a circle she can see, so she can time the ones she cannot. A bolt flies straight at where her
   chest was as it was let go: walked aside, it misses. As it comes into her parry's window its head glints.
     taken           it glances off the shield, up and away, and fades
     taken perfect   it is thrown back, hers now, into the circle it came from, which breaks
     not taken       it strikes her

   A BARRAGE (drill.barrage; "เอา แบบ ยิง มา รัว แบบ ใน อนิเมะ เลย ค่ะ อยาก เห็น ความอลังการ เหมืุ เรา นั่งดู การ์ตูน", 6 Dec
   2026): in the volleys' place, six circles stand open all round her, two of them high, each for a few seconds
   (another opens as one goes), and bolt after bolt is let go from one or another of them, four to nine a second,
   longer and faster than a volley's. Every few seconds one circle gathers white and lets go a beam instead: it
   lands at once and lasts 0.9 s (told to the page: onBeam; the page draws it). A bolt thrown back breaks the
   circle it came from.

     const drill = createParryDrill({ fx, guard, heightAt, seed })
     drill.barrage = true / false                   (with drill.on) the barrage in the volleys' place
     drill.onBeam(from, point, dir, secs, taken, normal)   a beam from `from` lands at `point` now, for `secs`
     drill.on = true / false                       (off: everything of it gone at once)
     drill.bounds = { minX, maxX, minZ, maxZ }      where a circle may stand (the gym's walls), or null
     drill.update(dt, { chest, view })             every frame. chest: hers now (world); view: the way her camera
                                                    looks (radians about y: atan2(x, z))
     drill.coming(chest, within, radius)            the bolts that will come onto the sphere `radius` round `chest`
                                                    within `within` s, soonest first: [{ id, point, from, eta }]
     drill.fire(names)                              a volley now (a test's): 'one' | 'two' | 'three' | 'ring'
     drill.onGather(pos), onFire(pos, dir), onTake(point, dir, perfect, normal), onStruck(point, dir),
     onReturn(pos, dir)                             the page's: what goes with each from the gym's kit
     drill.stats ({ thrown, taken, perfect, struck, missed }), drill.busy, drill.clear()
   ========================================================================== */
import * as THREE from 'three';

export const PARRY_DRILL = {
  first: 1.2,            // s after it is turned on before the first circle opens
  gap: [1.35, 2.1],      // s from a volley's last bolt being over to the next circle
  charge: 0.95,          // s a circle gathers before it lets go
  dist: [8.6, 10.4],     // m from her a circle opens
  speed: 20,             // m/s a bolt flies (from 9.5 m: under half a second)
  back: 36,              // m/s thrown back
  radius: 0.13,          // m, a bolt's
  len: 2.4,              // m, its length
  body: 0.36,            // m round her chest it strikes her
  off: 0.6,              // s a bolt glanced off flies before it is gone
  circle: 0.78,          // m, a circle's radius
  volleys: ['one', 'one', 'two', 'three', 'one', 'ring', 'two', 'three', 'ring'],
  barrage: {
    posts: 6,              // circles open at once
    open: 0.22,            // s between one opening and the next
    life: [3.2, 5.0],      // s a circle stands
    ready: 0.55,           // s it gathers before its first bolt
    gap: [0.11, 0.25],     // s between bolts (from any of them)
    speed: 24, len: 4.2,   // a barrage's bolt: faster, and long as a beam
    beamEvery: [4.2, 5.6], // s between beams
    beamWarn: 0.5,         // s a circle gathers white before its beam
    beam: 0.9,             // s a beam lasts
  },
};
const D = PARRY_DRILL, B = PARRY_DRILL.barrage;
const RAD = Math.PI / 180;
// each: [the way round from where her camera looks (deg), how high (deg), s after the volley's first]
const SHAPES = {
  one: () => [[0, 6, 0]],
  two: () => [[0, 8, 0], [180, 10, 0]],
  three: () => [[0, 6, 0], [105, 12, 0.05], [-105, 12, 0.1]],
  ring: () => [[20, 5, 0], [100, 9, 0], [170, 5, 0], [-110, 9, 0], [-35, 48, 0], [150, 52, 0]],
};

export function createParryDrill({ fx, guard, heightAt = () => 0, seed = 20261206 }) {
  let on = false, wait = D.first, turn = 0, ids = 0, s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const span = (a, b) => a + (b - a) * rnd();
  const posts = [];               // a barrage's circles: { pos, facing, ring, t, life, beam }
  let openWait = 0, shotWait = 0, beamWait = 3, opened = 0;
  const casters = [], bolts = [], asked = [];      // (asked: volleys a test asked for, opened at the next step: where she is then)
  const stats = { thrown: 0, taken: 0, perfect: 0, struck: 0, missed: 0 };
  const p1 = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3();
  const chestNow = new THREE.Vector3();
  let viewNow = 0;

  function open(names) {
    const swing = span(-38, 38), dist = span(D.dist[0], D.dist[1]);      // (one distance a volley: its bolts arrive as it is shaped)
    for (const [az, el, delay] of SHAPES[names]()) {
      const a = viewNow + (az + swing + span(-9, 9)) * RAD, e = (el + span(-3, 3)) * RAD;
      const pos = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(dist).add(chestNow);
      const b = api.bounds;
      if (b) { pos.x = Math.max(b.minX, Math.min(b.maxX, pos.x)); pos.z = Math.max(b.minZ, Math.min(b.maxZ, pos.z)); }
      pos.y = Math.max(pos.y, heightAt(pos.x, pos.z) + D.circle + 0.25);
      const facing = v.copy(chestNow).sub(pos).normalize();
      casters.push({ pos, t: -delay, ring: null, facing: facing.clone(), fired: false });
    }
  }

  function end(b) { b.handle.end(); b.state = 'gone'; }

  // ---- a barrage
  function place(az, el, dist) {
    const a = viewNow + az * RAD, e = el * RAD;
    const pos = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(dist).add(chestNow);
    const b = api.bounds;
    if (b) { pos.x = Math.max(b.minX, Math.min(b.maxX, pos.x)); pos.z = Math.max(b.minZ, Math.min(b.maxZ, pos.z)); }
    pos.y = Math.max(pos.y, heightAt(pos.x, pos.z) + D.circle + 0.25);
    return pos;
  }
  function shoot(p) {
    const dir = v.copy(chestNow).sub(p.pos).normalize().clone();
    bolts.push({ id: ++ids, pos: p.pos.clone().addScaledVector(dir, 0.3), dir, speed: B.speed, len: B.len, state: 'in', age: 0, from: p.pos, ring: p.ring, post: p, handle: fx.bolt(), hot: 0 });
    p.ring.pulse();
    stats.thrown++;
    if (api.onFire) api.onFire(p.pos, dir);
  }
  function endPosts() { for (const p of posts) p.ring.end(); posts.length = 0; }
  function stepBarrage(dt) {
    openWait -= dt; shotWait -= dt; beamWait -= dt;
    if (posts.length < B.posts && openWait <= 0) {
      const k = opened++;
      const pos = place(k * (360 / B.posts) * 2.4 + span(-18, 18), k % 3 === 2 ? span(34, 54) : span(3, 16), span(D.dist[0], D.dist[1]));
      const facing = v.copy(chestNow).sub(pos).normalize().clone();
      posts.push({ pos, facing, ring: fx.circle(pos, facing, { radius: D.circle }), t: 0, life: span(B.life[0], B.life[1]), beam: null });
      if (api.onGather) api.onGather(pos);
      openWait = B.open;
    }
    for (let i = posts.length - 1; i >= 0; i--) {
      const p = posts[i];
      p.t += dt;
      if (p.beam) {
        const m0 = p.beam;
        m0.t += dt;
        p.ring.charge(1);
        if (!m0.lit && m0.t >= B.beamWarn) {
          m0.lit = true;
          const dir = v.copy(chestNow).sub(p.pos).normalize().clone();
          const m = guard.meet(p.pos, chestNow);
          const res = m ? guard.take('beam' + (++ids), m, dir, { hold: B.beam }) : null;
          const point = (m && res ? m : chestNow).clone();
          n.copy(point).sub(guard.chest).normalize();
          stats.thrown++;
          if (res) stats.taken++; else { stats.struck++; if (api.onStruck) api.onStruck(point, dir); }
          p.ring.pulse();
          if (api.onBeam) api.onBeam(p.pos, point, dir, B.beam, !!res, n);
        }
        if (m0.t >= B.beamWarn + B.beam) p.beam = null;
      } else {
        p.ring.charge(Math.min(1, p.t / B.ready) * 0.8);
        if (p.t > p.life) { p.ring.end(); posts.splice(i, 1); }
      }
    }
    const ready = posts.filter((p) => p.t >= B.ready && !p.beam && p.t < p.life - 0.2);
    if (shotWait <= 0) {
      if (ready.length) shoot(ready[Math.floor(rnd() * ready.length)]);
      shotWait = span(B.gap[0], B.gap[1]);
    }
    if (beamWait <= 0 && ready.length) {
      const p = ready[Math.floor(rnd() * ready.length)];
      p.beam = { t: 0, lit: false };
      p.life = Math.max(p.life, p.t + B.beamWarn + B.beam + 0.4);
      beamWait = span(B.beamEvery[0], B.beamEvery[1]);
    }
  }

  // where along its way (m) a bolt comes onto the sphere r round c, or -1
  function reach(b, c, r) {
    w.subVectors(b.pos, c);
    const bq = w.dot(b.dir), cq = w.dot(w) - r * r;
    if (cq <= 0) return 0;
    const disc = bq * bq - cq;
    if (disc < 0) return -1;
    const u = -bq - Math.sqrt(disc);
    return u >= 0 ? u : -1;
  }

  function update(dt, { chest, view = 0 }) {
    chestNow.copy(chest);
    viewNow = view;
    while (asked.length) open(asked.shift());
    if (on && api.barrage) stepBarrage(dt);
    else if (posts.length) endPosts();
    if (on && !api.barrage && !casters.length && !bolts.some((b) => b.state === 'in')) {
      wait -= dt;
      if (wait <= 0) {
        open(D.volleys[turn++ % D.volleys.length]);
        wait = span(D.gap[0], D.gap[1]);
      }
    }
    // the circles: opening, gathering, letting go
    for (let i = casters.length - 1; i >= 0; i--) {
      const c = casters[i];
      c.t += dt;
      if (c.t < 0) continue;
      if (!c.ring) { c.ring = fx.circle(c.pos, c.facing, { radius: D.circle }); if (api.onGather) api.onGather(c.pos); }
      c.ring.charge(c.t / D.charge);
      if (c.t >= D.charge) {
        c.ring.fire();
        const dir = v.copy(chestNow).sub(c.pos).normalize().clone();
        const b = { id: ++ids, pos: c.pos.clone().addScaledVector(dir, 0.3), dir, speed: D.speed, state: 'in', age: 0, from: c.pos, ring: c.ring, handle: fx.bolt(), hot: 0 };
        bolts.push(b);
        stats.thrown++;
        if (api.onFire) api.onFire(c.pos, dir);
        casters.splice(i, 1);
      }
    }
    // the bolts
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.age += dt;
      p1.copy(b.pos).addScaledVector(b.dir, b.speed * dt);
      let alpha = 1, hers = 0;
      if (b.state === 'in') {
        const m = guard.meet(b.pos, p1);
        const res = m ? guard.take(b.id, m, b.dir) : null;
        if (res) {
          n.copy(m).sub(guard.chest).normalize();
          stats.taken++;
          if (api.onTake) api.onTake(m, b.dir, res.perfect, n);
          b.pos.copy(m);
          if (res.perfect) {
            stats.perfect++;
            b.state = 'back'; b.speed = D.back; b.age = 0;
            b.dir.copy(b.from).sub(m).normalize();
          } else {
            // it glances off: back off the shield, thrown to one side and up
            t.set(rnd() - 0.5, rnd() * 0.5, rnd() - 0.5).cross(n);
            if (t.lengthSq() < 1e-4) t.set(n.z, 0, -n.x);
            t.normalize(); if (t.y < 0) t.negate();
            b.dir.reflect(n).multiplyScalar(0.5).addScaledVector(t, 0.8).addScaledVector(n, 0.25);
            b.dir.y = Math.max(b.dir.y, 0.22);
            b.dir.normalize();
            b.state = 'off'; b.age = 0; b.speed = D.speed * 0.9;
          }
          b.hot = 0;
          continue;
        }
        // not taken: does it strike her (where she is now)?
        v.subVectors(p1, b.pos);
        const L2 = v.lengthSq();
        const u = L2 > 1e-9 ? Math.max(0, Math.min(1, w.subVectors(chestNow, b.pos).dot(v) / L2)) : 0;
        w.copy(b.pos).addScaledVector(v, u);
        if (w.distanceTo(chestNow) <= D.body) {
          stats.struck++;
          fx.pop(w, { size: 1.5, hers: 0, life: 0.3, star: 1 });
          if (api.onStruck) api.onStruck(w, b.dir);
          end(b); bolts.splice(i, 1);
          continue;
        }
        if (b.age * b.speed > 26) { b.state = 'off'; b.age = D.off * 0.5; stats.missed++; }
        const eta = reach(b, chestNow, guard.radius);
        b.hot = eta >= 0 && eta / b.speed <= guard.window ? Math.min(1, b.hot + dt * 14) : Math.max(0, b.hot - dt * 8);
      } else if (b.state === 'off') {
        alpha = 1 - Math.pow(Math.min(1, b.age / D.off), 2);
        if (b.age >= D.off) { end(b); bolts.splice(i, 1); continue; }
      } else if (b.state === 'back') {
        hers = 1;
        if (v.subVectors(b.from, b.pos).dot(b.dir) <= b.speed * dt) {
          b.ring.end();
          if (b.post) { const k = posts.indexOf(b.post); if (k >= 0) posts.splice(k, 1); }      // (a barrage's circle: broken by its own bolt)
          fx.pop(b.from, { size: 2.4, hers: 1, life: 0.42, star: 1 });
          if (api.onReturn) api.onReturn(b.from, b.dir);
          end(b); bolts.splice(i, 1);
          continue;
        }
      }
      b.pos.copy(p1);
      if (b.pos.y < heightAt(b.pos.x, b.pos.z) + 0.06) {
        fx.pop(b.pos, { size: 0.9, hers: b.state === 'back' ? 1 : 0, life: 0.22 });
        if (b.state === 'in') stats.missed++;
        end(b); bolts.splice(i, 1);
        continue;
      }
      b.handle.set(b.pos, b.dir, { len: (b.len || D.len) * (b.state === 'back' ? 1.35 : 1), radius: D.radius, hers, alpha, hot: b.hot });
    }
  }

  function coming(chest, within, radius) {
    const out = [];
    for (const b of bolts) {
      if (b.state !== 'in') continue;
      const u = reach(b, chest, radius);
      if (u < 0 || u / b.speed > within) continue;
      out.push({ id: b.id, point: b.pos.clone().addScaledVector(b.dir, u), from: b.dir.clone().negate(), eta: u / b.speed });
    }
    return out.sort((a, b2) => a.eta - b2.eta);
  }

  function clear() {
    endPosts();
    openWait = 0; shotWait = 0.6; beamWait = 3;
    for (const c of casters) if (c.ring) c.ring.end();
    for (const b of bolts) b.handle.end();
    casters.length = 0; bolts.length = 0; asked.length = 0;
    wait = D.first;
  }

  const api = {
    update, coming, clear, stats,
    bounds: null,
    barrage: false,
    fire(names = 'one') { if (SHAPES[names]) asked.push(names); },
    get on() { return on; },
    set on(v2) { on = !!v2; if (!on) clear(); else wait = D.first; },
    get busy() { return casters.length > 0 || bolts.length > 0 || asked.length > 0 || posts.length > 0; },
    onGather: null, onFire: null, onTake: null, onStruck: null, onReturn: null, onBeam: null,
  };
  return api;
}
