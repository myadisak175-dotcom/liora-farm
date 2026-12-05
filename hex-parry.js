/* ==========================================================================
   hex-parry.js  —  her live parry: the rules (vfx-gym.html, 6 Dec 2026).
   ("เวท ยิง มา จาก ทุก ทิศ พอ เรา กด แพรี่ ทัน โล่ ก็ จะ กัน ให้ เป็น live parry": as in the anime she named,
   magic comes at her from every side, and pressed in time a shield stands wherever each blow lands.)

   One job: say when her parry is hot, which blows it takes, and where a shield stands for each. It draws nothing
   (vfx-hex-parry.js) and throws nothing (parry-drill.js). And she does nothing for it ("ไม่ ต้อง มี อนิเมชั้น ก็ ได้นะ
   ใน การตูน ก็ไม่มี", 6 Dec 2026): no move of hers, no turning, nothing holding her. She stands, walks or casts as she
   was, and the shields open about her. So it is not a cast (skill-cast.js is for what her body does): its press and
   its wait before the next are here.

   Its numbers are the plant boss's parry's (parry.js' PARRY, settled with her on 26 Nov 2026: hot for about a
   quarter of a second from the press, wide enough for a phone; taken at the last moment, a perfect parry). What is
   different: that one is a circle at her palm, facing one way. This one guards all round her: every blow that
   reaches her while it is hot is taken, each on a shield of its own, opened as she presses just where that blow is
   about to land.

     const guard = createHexParry({ fx })           fx: vfx-hex-parry.js'
     guard.press()                                  the button: kept HEX_PARRY.buffer s, so one a moment early counts
     guard.wanted                                   a press is kept and it may be raised now: the page raises it
     guard.raise(chest, coming, heading)            it is raised. chest: its middle now (world). coming: the blows
                                                    that will reach her within guard.window, [{ id, point, from }]
                                                    (point: where it will come onto the guard's sphere; from: unit,
                                                    toward where it comes from): a shield opens for each at once.
                                                    None coming: one shield before her, the way she faces
     guard.update(dt, chest)                        every frame. chest: hers now (the guard goes with her; a shield
                                                    stays where it opened). Hot and over with nothing taken: the
                                                    shields let go
     guard.left, guard.again                        s before another press is taken, and of how many (the button)
     guard.held = true / false                      held up without a press (a barrage watched: 🤖 with 🌠): hot all
                                                    the while. Then, every frame: guard.foresee(coming): a shield
                                                    opens for each blow in the list that has none yet, and one whose
                                                    blow is no longer in it lets go. A blow whose shield opened within
                                                    HEX_PARRY.perfect of its landing is a perfect parry (so the page
                                                    chooses which: it lists that blow late)
     guard.take(id, point, dir, { hold })           hold: s the shield stands after (a beam's length)
     guard.meet(p0, p1)                             where a blow going p0 -> p1 this frame comes onto the guard's
                                                    sphere while it is hot (a Vector3 of its own), or null
     guard.take(id, point, dir)                     that blow is taken there (dir: unit, the way it flew): its shield
                                                    takes it (one opened now, if none stood for it) -> { perfect }
     guard.hot, guard.window, guard.radius, guard.stats ({ presses, takes, perfects, whiffs }), guard.clear()
   ========================================================================== */
import * as THREE from 'three';
import { PARRY } from './parry.js';

export const HEX_PARRY = {
  window: PARRY.window,      // s it is hot from the press
  perfect: PARRY.perfect,    // a blow taken within this of the press is a perfect parry
  again: PARRY.again,        // s after a press before another is taken
  buffer: PARRY.buffer,      // s a press is kept (pressed a moment before it may be raised)
  radius: 1.12,              // m, the sphere round her chest the shields stand on (at 1.75 m)
  chest: 1.12,               // m, her chest over her feet (parry.js')
  body: 0.36,                // m round her chest a blow strikes her
  idle: 0.82,                // m before her chest the one shield stands when nothing is coming
};

export function createHexParry({ fx }) {
  let clock = 0, hotUntil = -1, pressedAt = -9, took = false, size = 1, pressT = 0, held = false;
  const chest = new THREE.Vector3(), tmp = new THREE.Vector3(), d = new THREE.Vector3(), f = new THREE.Vector3(), on = new THREE.Vector3();
  const up = new Map();             // a blow's id -> its shield
  const upAt = new Map();           // a blow's id -> when its shield opened (a held guard's)
  let idle = null;                  // the one shield raised when nothing was coming
  const stats = { presses: 0, takes: 0, perfects: 0, whiffs: 0 };
  const hot = () => held || clock < hotUntil;

  function letGo() {
    for (const s of up.values()) fx.release(s);
    up.clear(); upAt.clear();
    if (idle) { fx.release(idle); idle = null; }
  }

  function raise(at, coming = [], heading = 0, scale = 1) {
    letGo();
    size = scale;
    chest.copy(at);
    hotUntil = clock + HEX_PARRY.window;
    pressedAt = clock;
    pressT = 0;
    took = false;
    stats.presses++;
    for (const c of coming) up.set(c.id, fx.shield(c.point, c.from, { size }));
    if (!coming.length) {
      tmp.set(Math.sin(heading), 0, Math.cos(heading));
      idle = fx.shield(on.copy(chest).addScaledVector(tmp, HEX_PARRY.idle * size), tmp, { size: size * 0.8 });
    }
  }

  function update(dt, at = null) {
    const was = hot();
    clock += dt;
    pressT = Math.max(0, pressT - dt);
    if (at) chest.copy(at);
    if (was && !hot()) {
      if (!took) stats.whiffs++;
      letGo();
    }
  }

  // where the way p0 -> p1 first comes within the guard's sphere (or p0, if it starts inside)
  function meet(p0, p1) {
    if (!hot()) return null;
    const r = HEX_PARRY.radius * size;
    d.subVectors(p1, p0); f.subVectors(p0, chest);
    const a = d.dot(d), b = 2 * f.dot(d), c = f.dot(f) - r * r;
    if (c <= 0) return on.copy(p0);
    if (a < 1e-9) return null;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    const u = (-b - Math.sqrt(disc)) / (2 * a);
    if (u < 0 || u > 1) return null;
    return on.copy(p0).addScaledVector(d, u);
  }

  // a held guard: a shield for each blow on its way that has none; one whose blow is gone lets go
  function foresee(coming) {
    if (!held) return;
    const seen = new Set();
    for (const c of coming) {
      seen.add(c.id);
      if (!up.has(c.id)) { up.set(c.id, fx.shield(c.point, c.from, { size })); upAt.set(c.id, clock); }
    }
    for (const [id, s] of up) if (!seen.has(id)) { fx.release(s); up.delete(id); upAt.delete(id); }
  }

  function take(id, point, dir, { hold } = {}) {
    if (!hot()) return null;
    let s = up.get(id);
    const perfect = held ? upAt.has(id) && clock - upAt.get(id) <= HEX_PARRY.perfect : clock - pressedAt <= HEX_PARRY.perfect;
    if (!s) s = fx.shield(point, tmp.copy(dir).negate(), { size });       // (not foreseen at the press: it opens now)
    up.delete(id); upAt.delete(id);
    if (idle) { fx.release(idle); idle = null; }
    fx.hit(s, point, { perfect, strength: perfect ? 1.25 : 1, hold });
    took = true;
    stats.takes++;
    if (perfect) stats.perfects++;
    return { perfect };
  }

  return {
    raise, update, meet, take, foresee,
    get held() { return held; },
    set held(v) { if (held && !v) letGo(); held = !!v; },
    press() { pressT = HEX_PARRY.buffer; },
    clear() { letGo(); hotUntil = -1; pressT = 0; },      // (a held guard stays held)
    get wanted() { return pressT > 0 && clock - pressedAt >= HEX_PARRY.again; },
    get left() { return Math.max(0, HEX_PARRY.again - (clock - pressedAt)); },
    get again() { return HEX_PARRY.again; },
    get hot() { return hot(); },
    get window() { return HEX_PARRY.window; },
    get radius() { return HEX_PARRY.radius * size; },
    get chest() { return chest; },
    stats,
  };
}
