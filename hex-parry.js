/* ==========================================================================
   hex-parry.js  —  her live parry: the rules (vfx-gym.html, 6 Dec 2026).
   ("เวท ยิง มา จาก ทุก ทิศ พอ เรา กด แพรี่ ทัน โล่ ก็ จะ กัน ให้ เป็น live parry": as in the anime she named,
   magic comes at her from every side, and pressed in time a shield stands wherever each blow lands.)

   One job: say when her parry is hot, which blows it takes, and where a shield stands for each. It draws nothing
   (vfx-hex-parry.js), throws nothing (parry-drill.js) and moves no bone of hers (the page's cast, skill-cast.js).

   Its numbers are the plant boss's parry's (parry.js' PARRY, settled with her on 26 Nov 2026: hot for about a
   quarter of a second from the press, wide enough for a phone; taken at the last moment, a perfect parry). What is
   different: that one is a circle at her palm, facing one way. This one guards all round her: every blow that
   reaches her while it is hot is taken, each on a shield of its own, opened as she presses just where that blow is
   about to land.

     const guard = createHexParry({ fx })           fx: vfx-hex-parry.js'
     guard.raise(chest, coming, heading)            she pressed (the cast began). chest: its middle (world, kept: she
                                                    is held while it is hot). coming: the blows that will reach her
                                                    within guard.window, [{ id, point, from }] (point: where it will
                                                    come onto the guard's sphere; from: unit, toward where it comes
                                                    from): a shield opens for each at once. None coming: one shield
                                                    before her, the way she faces
     guard.update(dt)                               every frame. Hot and over with nothing taken: the shields let go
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
  again: PARRY.again,        // s after a press before another is taken (the page's cooldown)
  radius: 1.12,              // m, the sphere round her chest the shields stand on (at 1.75 m)
  chest: 1.12,               // m, her chest over her feet (parry.js')
  body: 0.36,                // m round her chest a blow strikes her
  idle: 0.82,                // m before her chest the one shield stands when nothing is coming
};

export function createHexParry({ fx }) {
  let clock = 0, hotUntil = -1, pressedAt = -9, took = false, size = 1;
  const chest = new THREE.Vector3(), tmp = new THREE.Vector3(), d = new THREE.Vector3(), f = new THREE.Vector3(), on = new THREE.Vector3();
  const up = new Map();             // a blow's id -> its shield
  let idle = null;                  // the one shield raised when nothing was coming
  const stats = { presses: 0, takes: 0, perfects: 0, whiffs: 0 };
  const hot = () => clock < hotUntil;

  function letGo() {
    for (const s of up.values()) fx.release(s);
    up.clear();
    if (idle) { fx.release(idle); idle = null; }
  }

  function raise(at, coming = [], heading = 0, scale = 1) {
    letGo();
    size = scale;
    chest.copy(at);
    hotUntil = clock + HEX_PARRY.window;
    pressedAt = clock;
    took = false;
    stats.presses++;
    for (const c of coming) up.set(c.id, fx.shield(c.point, c.from, { size }));
    if (!coming.length) {
      tmp.set(Math.sin(heading), 0, Math.cos(heading));
      idle = fx.shield(on.copy(chest).addScaledVector(tmp, HEX_PARRY.idle * size), tmp, { size: size * 0.8 });
    }
  }

  function update(dt) {
    const was = hot();
    clock += dt;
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

  function take(id, point, dir) {
    if (!hot()) return null;
    let s = up.get(id);
    if (!s) s = fx.shield(point, tmp.copy(dir).negate(), { size });       // (not foreseen at the press: it opens now)
    up.delete(id);
    if (idle) { fx.release(idle); idle = null; }
    const perfect = clock - pressedAt <= HEX_PARRY.perfect;
    fx.hit(s, point, { perfect, strength: perfect ? 1.25 : 1 });
    took = true;
    stats.takes++;
    if (perfect) stats.perfects++;
    return { perfect };
  }

  return {
    raise, update, meet, take,
    clear() { letGo(); hotUntil = -1; },
    get hot() { return hot(); },
    get window() { return HEX_PARRY.window; },
    get radius() { return HEX_PARRY.radius * size; },
    get chest() { return chest; },
    stats,
  };
}
