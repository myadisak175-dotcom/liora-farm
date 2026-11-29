/* ==========================================================================
   player-hurt.js  —  her body when a blow gets through (29 Nov 2026, the leaf swarm boss's page made a fight: "ข. วีวี่มี
   เลือด โดนแล้วกระเด็นล้ม เลือดหมดก็เริ่มใหม่"). One job: what she does from the blow until she is hers again. What it
   costs her is the page's (leaf-swarm-fight.js), and so is whether a blow reached her at all.

     const hurt = createHurt({ character })
       her clips (hurt-anim.js, baked from the animation library: tools/bake-character-anim.py): 'hurt' a flinch (her
       parry's, Parry_Hurt), 'knock' thrown back down on her back (Hit_Knockback), 'getup' up again (LayToIdle)
     hurt.take(from, { heavy, last })   a blow got through, from `from` (Vector3: where it came from). Light: she flinches
                                        back from it, a step. Heavy: thrown back down on her back, and up again. Last:
                                        thrown down, and she stays down (until hurt.stop()). Taken in the air, nothing more
                                        is done to her, but the last waits for her feet
     given to createPlayer as its guard, the slot her parry takes on parry.html: player-moves.js hands her body to it the
     same way, on her feet only (it plays her clips, it turns her and moves her, and the caller keeps her out of things and
     on ground she may stand on). A page with the parry as well would need both slots: not yet.
       hurt.step(dt, me, world) -> true while it has her (me: { pos, vel, heading }; world: { grounded, stick: { amount } })
       hurt.after(dt, me), hurt.held, hurt.hot (true: the blink may not cut it), hurt.stop(), hurt.setCharacter(next)
     hurt.state ('off' | 'flinch' | 'thrown' | 'down' | 'up' | 'out'), hurt.active, hurt.safe (no blow is to reach her:
     thrown, down, getting up, and HURT.grace s after), hurt.onUp (the page's: she is on her feet again)

   How it goes (HURT):
     - a flinch: she turns to the blow as she is knocked back from it a hand's breadth or two (her run gone at once), her
       chest first, her head after it, her arms flung out, and back into how she stands; the stick walks her out of it
       from `free` s, the blink cuts it from `hot` s
     - thrown: turned to the blow at once, she is knocked off her feet and slides back along the ground on her back,
       fast at first and slowing (`push` m by how hard it was); she lies a moment, then gets up (the clip a little
       quicker than the library's); the blink may cut the getting up from `hot` of the way, the stick walk her out of it
       from `free`. While she is thrown, down and getting up, and `grace` s after, nothing more reaches her (hurt.safe)
     - the last: thrown, and she lies where she fell
   ========================================================================== */
import * as THREE from 'three';

export const HURT = {
  flinch: { push: 0.45, brake: 9, turn: 22, fade: 0.06, free: 0.28, hot: 0.2 },
  // push: m she slides by how hard the blow was ([power 0.75, power 1.2]); from: s into its clip she begins (past the
  // library clip's first crouch); lie: s into it she is lying; hold: s more she lies; up: how fast she gets up (×); hot,
  // free: of the getting up, from when the blink may cut it, the stick walk her out of it
  thrown: { push: [1.3, 2.2], brake: 6, turn: 40, fade: 0.07, from: 0.05, lie: 0.62, hold: 0.22, up: 1.35, upFade: 0.14, hot: 0.62, free: 0.82 },
  grace: 0.5,       // s after she is up again nothing reaches her
  air: 0.12,        // s a blow taken in the air waits for her feet (the last waits for ever)
};

export function createHurt({ character: first }) {
  let character = first;
  let state = 'off', t = 0, want = null, face = 0, graceT = 0, last = false;
  const away = new THREE.Vector3();
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const clip = name => character.actions[name];
  function play(name, fade, rate = 1, at = 0) {
    const a = clip(name);
    if (!a) return;
    if (character.state === name) a.reset();                     // (the same clip again: from its start)
    character.play(name, fade, false);
    character.setRate(rate);
    if (at > 0) a.time = at;
  }

  function begin(w, me) {
    last = !!w.last;
    // turned to the blow, knocked away from it
    away.set(me.pos.x - w.from.x, 0, me.pos.z - w.from.z);
    if (away.lengthSq() < 1e-4) away.set(-Math.sin(me.heading), 0, -Math.cos(me.heading));
    away.normalize();
    face = Math.atan2(-away.x, -away.z);
    const heavy = w.heavy || last;
    const H = heavy ? HURT.thrown : HURT.flinch;
    const push = heavy ? THREE.MathUtils.lerp(H.push[0], H.push[1], THREE.MathUtils.clamp(((w.power ?? 0.9) - 0.75) / 0.45, 0, 1)) : H.push;
    me.vel.copy(away).multiplyScalar(push * H.brake);              // (slowing by brake: it goes push m in all)
    state = heavy ? 'thrown' : 'flinch'; t = 0;
    if (heavy) play('knock', H.fade, 1, H.from); else play('hurt', H.fade);
  }

  function step(dt, me, world) {
    graceT = Math.max(0, graceT - dt);
    if (want) {
      if (world.grounded) { const w = want; want = null; begin(w, me); }
      else if (!want.last && (want.t += dt) > HURT.air) want = null;
    }
    if (state === 'off') return false;
    if (!world.grounded && state !== 'out') { stop(); return false; }
    t += dt;
    const H = state === 'flinch' ? HURT.flinch : HURT.thrown;
    // turned to the blow; slid back from it, slowing (how far in this frame worked out whole, so it goes as far at any
    // frame rate)
    me.heading += wrap(face - me.heading) * Math.min(1, dt * H.turn);
    const k = Math.exp(-H.brake * dt), g = (1 - k) / H.brake;
    me.pos.x += me.vel.x * g; me.pos.z += me.vel.z * g;
    me.vel.multiplyScalar(k);
    const walk = world.stick && world.stick.amount > 0.3;
    if (state === 'flinch') {
      const a = clip('hurt'), len = a ? a.getClip().duration : 0.45;
      if (t >= len - 0.02 || (walk && t >= H.free)) { state = 'off'; return false; }
    } else if (state === 'thrown') {
      if (t >= H.lie - H.from) { state = last ? 'out' : 'down'; t = 0; }
    } else if (state === 'down') {
      if (t >= H.hold) { state = 'up'; t = 0; play('getup', H.upFade, H.up); }
    } else if (state === 'up') {
      const a = clip('getup'), len = (a ? a.getClip().duration : 1.5) / H.up, u = t / len;
      if (u >= 1 - 0.02 / len || (walk && u >= H.free)) { state = 'off'; graceT = HURT.grace; if (api.onUp) api.onUp(); return false; }
    }
    return true;
  }
  function stop() { state = 'off'; t = 0; want = null; }
  function getupDone() { const a = clip('getup'); return a ? t / (a.getClip().duration / HURT.thrown.up) : 1; }

  const api = {
    take(from, { heavy = false, last: isLast = false, power } = {}) { want = { from: from.clone ? from.clone() : new THREE.Vector3(from.x, 0, from.z), heavy, last: isLast, power, t: 0 }; },
    step, stop,
    after() {},
    setCharacter(next) { character = next; stop(); },
    get held() { return 0; },
    get hot() { return state === 'flinch' ? t < HURT.flinch.hot : state === 'up' ? getupDone() < HURT.thrown.hot : state !== 'off'; },
    get active() { return state !== 'off'; },
    get state() { return state; },
    get safe() { return state === 'thrown' || state === 'down' || state === 'up' || state === 'out' || graceT > 0 || !!(want && (want.heavy || want.last)); },
    onUp: null,
  };
  return api;
}
