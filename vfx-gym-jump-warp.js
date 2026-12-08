/* ==========================================================================
   vfx-gym-jump-warp.js  —  her magic jump (กระโดดหลายชั้น) and her blink (วาร์ป) in the VFX gym (vfx-gym.html), as the game
   has them. Asked for on 8 Dec 2026: "เอา กระโดด หลายชั้น กับ วารป ลง สนาม Vfx ให้หน่อย". She chose them looking just as they
   do in the game ("เหมือนในเกมเป๊ะ": the four circles with their domes and runes, the cyan blink with its afterimages; each
   to be fixed later in the gym, one piece at a time), and no skill begun while she is in the air ("ยังกดไม่ได้": the skill
   buttons dimmed until she is down again, as the game has it: player-spells.js, parry.js).

   One job: drive the game's own pieces for the gym's walker, which has none of them. Nothing here draws, sounds or
   decides anything of its own. The jump is magic-jump.js (its rules, and her body in the air) with its circles
   (magic-circle-fx.js) and its sounds (step-sounds.js: the circle opening, her push, each kick, the landing, the wind past
   her); the blink is blink.js (where she goes) with blink-fx.js (what is seen), blink-sounds.js (what is heard) and her
   stop after it (blink-stop-anim.js). Each is made and played as the game makes and plays it (index.html, player-moves.js:
   its numbers below are that file's; keep them the same). On the ground the gym walks her; while the jump or the blink
   has her, this does.

     const moves = createGymJumpWarp({ player, heightAt, confine, onLeave })
         player     the page's { pos (her feet: a Vector3), heading }: moved here while the jump or the blink has her
         heightAt   the ground's height at (x, z)
         confine(p) keeps p ({ x, z }) on the gym's floor, changed in place
         onLeave()  she leaves the ground, or blinks: the page lets go of whatever her last cast's move still had of her
     vfxRoot.add(moves.object)          the circles and the blink's light, drawn as the gym's other effects are
     moves.attach(hero)                 her, once loaded (stylized-character.js's: her clips with the jump's mocap and flow,
                                        magic-jump-mocap-anim.js and magic-jump-flow-anim.js, and her stop's,
                                        blink-stop-anim.js, merged in). Her meshes are read for the afterimages now, not as
                                        she first blinks
     moves.warm(renderer, camera)       every shader of theirs made and every shape sent now, into the target bound (the
                                        gym's boot binds the composer's: three.js makes a shader for where it draws)
     moves.jump()                       the jump button: on the ground the first jump, in the air the next (a press that
                                        cannot be taken yet is kept JUMP_BUFFER s, as the game keeps it)
     moves.warp()                       the blink button (kept as long): the way the stick points, or the way she faces
     every frame, before the page walks her:
       moves.step(dt, stick, { free, speed })  -> true while the jump or the blink has her (the page does not walk her)
                                        stick: { x, z, amount }: the way the stick points over the ground (unit) and how far
                                        it is pushed (0: let go). free: no cast holds her (in a wind-up nothing begins).
                                        speed: how fast she goes on the ground now (m/s)
     every frame, after hero.update(dt), once she is placed (her root at her feet, turned to her heading):
       moves.pose(dt)                   her body in a flight and easing out of one (magic-jump.js), her hair and skirt held
                                        as the game holds them in the air
     moves.update(dt, camera)           the circles and the blink's light
     moves.has                          the jump or the blink has her (in the air, gone, or coming to a stop after it)
     moves.aloft                        in the air or gone in a blink: no skill may begin, their buttons dimmed
     moves.landing                      her landing still plays: the page leaves her clip alone until it is over
     moves.aimY                         the height the camera looks at (the game's: in a flight, most of the way up)
     moves.flying                       in the air (the camera follows her at once then, as the game's does)
     moves.ready                        the blink is not cooling down (its button is not dimmed)
     moves.setNight(on)                 the dark stage: their light shines more, as by night in the game
     moves.setSound(on)                 the gym's 🔊
     moves.setPace(p)                   the gym's time (×½: 0.5): the blink's sound goes with it
     moves.reset()                      she is put somewhere (a stage, a test): whatever had her is over, and she is seen
     moves.air, moves.blink, moves.circles, moves.fx, moves.sounds, moves.mode   (for a test, or the console)
   ========================================================================== */
import * as THREE from 'three';
import { createMagicJump } from './magic-jump.js';
import { createMagicCircles } from './magic-circle-fx.js';
import { createBlink } from './blink.js';
import { createBlinkFx } from './blink-fx.js';
import { createBlinkSounds } from './blink-sounds.js';
import { BLINK_STOP } from './blink-stop-anim.js';
import { createStepSounds } from './step-sounds.js';

// player-moves.js' own numbers (given for Vivi as modelled, 1.412 m: x 1.24 at the gym's 1.75 m). Keep them as that file has them
const TUNED_HEIGHT = 1.412;
const RUN0 = 3.39, SPRINT0 = 4.7;      // m/s: her run, her sprint (at 1.75 m: 4.2, 5.8)
const JUMP_BUFFER = 0.15;              // s a press just before it may be taken (she lands, a cast lets her go) still counts
const BLINK_STRIDE = 0.39;             // a blink from standing: her run begun this far into its clip, mid-stride (her afterimages run)
const STOP_HOLD = 0.12;                // s the stick is pushed, once her stop after a blink has begun to brake, before she runs on
const SPARK_TAIL = 1.2;                // s the circles' sparks may still fly after the last circle is gone (magic-circle-fx.js: up to 1.05 s)

export function createGymJumpWarp({ player, heightAt, confine, onLeave = null }) {
  const object = new THREE.Group();
  object.name = 'gym-jump-warp';
  // the game's own, made as index.html makes them: the jump's circles, the blink's light, their sounds (the blink's heard on
  // the AudioContext the jump's woke, as in the game)
  const circles = createMagicCircles({ seed: 2 });
  const fx = createBlinkFx();
  object.add(circles.object, fx.object);
  const sounds = createStepSounds({ volume: 1 });
  const heard = createBlinkSounds({ context: () => sounds.context, volume: 1 });
  const blink = createBlink({ fx, heard, stop: BLINK_STOP });

  let hero = null, air = null;
  const pos = player.pos;
  const me = { pos, vel: new THREE.Vector3(), heading: player.heading }, airStick = { x: 0, z: 1, amount: 0 };
  const tmp = new THREE.Vector3(), blinkFrom = new THREE.Vector3(), blinkTo = new THREE.Vector3();
  let mode = 'ground';                                   // 'ground' | 'air' | 'blink' (gone, or coming to a stop after it)
  let jumpWanted = 0, blinkWanted = 0;                   // s a press is still kept
  let airBase = 0, peakY = 0, vy = 0, lifting = false, circled = false, caught = false;
  let landT = -1, landClip = '', landRate = 1, landHold = 0;
  let blinkOut = -1, outPush = 0;                        // s into her stop after a blink (-1: not stopping); s the stick has been pushed in it
  let springsHeld = false, soundOn = true;
  let clock = 0, seen = -Infinity;                       // s: the page's time here; when a circle was last up (its sparks: update)
  circles.object.visible = false;
  const size = () => (hero.height || 1.75) / TUNED_HEIGHT;          // (player-moves.js' k)
  const scale = () => (hero.height || 1.75) / 1.75;                 // (the blink's size)

  // ---- off the ground: the button's first jump (player-moves.js, leave and walkStep)
  function leave(k, speed) {
    mode = 'air'; peakY = airBase = pos.y; landT = -1; jumpWanted = 0;
    const s = Math.min(speed, SPRINT0 * k * 1.15);
    me.heading = player.heading;
    me.vel.set(Math.sin(me.heading) * s, 0, Math.cos(me.heading) * s);
    if (onLeave) onLeave();
    air.takeOff(me);
    lifting = true; circled = false; caught = false;
    vy = air.vy;
    sounds.circle(pos.x, pos.z, pos.y, { n: 1 });                   // (heard: the circle opening under her; her push as her feet leave the ground, below)
  }

  // ---- in the air: the flight's way across, kept on the gym's floor; up and down, the flight's (magic-jump.js)
  function across(dt) {
    const v = Math.hypot(me.vel.x, me.vel.z);
    if (v <= 0.02 || dt <= 0) return;
    tmp.set(pos.x + me.vel.x * dt, 0, pos.z + me.vel.z * dt);
    confine(tmp);
    const went = Math.hypot(tmp.x - pos.x, tmp.z - pos.z) / dt;
    pos.x = tmp.x; pos.z = tmp.z;
    if (went < v * 0.9) me.vel.multiplyScalar(went / v);             // stopped by the gym's edge: her flight across is too
  }
  function flight(dt, k) {
    const ground = heightAt(pos.x, pos.z), was = air.vy, jumps = air.tier;
    me.heading = player.heading;
    const down = air.step(dt, me, airStick, ground, true);
    // heard (player-moves.js): her feet leaving the ground (the take-off's crouch over); a kick off a circle in the air (the
    // flight's next jump); a circle opening under her in the air; a long fall caught by a circle on the ground
    if (lifting && !air.crouching) { lifting = false; sounds.leap(pos.x, pos.z, pos.y, { n: 1, depth: 0 }); }
    else if (air.tier > jumps) sounds.leap(pos.x, pos.z, pos.y, { n: air.tier });
    if (air.onCircle && !circled) sounds.circle(pos.x, pos.z, pos.y, { n: air.tier + 1 });
    circled = air.onCircle;
    if (air.caught && !caught) sounds.caught(pos.x, pos.z, pos.y, { height: Math.max(0, peakY - ground) / k });
    caught = air.caught;
    player.heading = me.heading; vy = down === 'landed' ? was : air.vy;
    if (pos.y > peakY) peakY = pos.y;
    if (pos.y <= ground) {                                           // (rising past ground higher than she left: carried up with it)
      pos.y = ground;
      if (down === 'landed') touchDown(k);
    }
  }
  // down on her feet: the flight's landing (the mocap's touch-down), heard as hard as she came down and from as high
  function touchDown(k) {
    mode = 'ground';
    const hit = air.impact;
    sounds.land(pos.x, pos.z, pos.y, { hit, depth: 0, height: Math.max(0, peakY - pos.y) / k });
    vy = 0; landT = 0;
    ({ clip: landClip, rate: landRate, hold: landHold } = air.landing);
    hero.play(landClip, 0.06, false);
  }
  // her landing plays on: standing, to its end; with the stick pushed, she is off out of it after its hold
  function landing(dt, pushing) {
    landT += dt;
    const a = hero.actions[landClip];
    if ((pushing && landT > landHold) || hero.state !== landClip || (a && a.time >= a.getClip().duration - 0.02)) landT = -1;
    else hero.setRate(landRate);
  }

  // ---- the blink (blink.js; player-moves.js, startBlink, blinkStep, stopStep): she presses on the ground; it says where
  // she comes down, the way the stick points (let go: the way she faces). Nowhere to go (the gym's edge at once): nothing
  function startBlink(k, pushing, want, speed) {
    blinkWanted = 0;
    const dir = pushing ? want : player.heading, s = scale();
    const to = blink.plan({ x: pos.x, y: pos.y, z: pos.z, dir, size: s, standAt: heightAt, confine: p => confine(p) });
    if (!to) return;
    blinkFrom.copy(pos); blinkTo.set(to.x, to.y, to.z);
    mode = 'blink'; player.heading = me.heading = dir; landT = -1; blinkOut = -1; vy = 0;
    if (onLeave) onLeave();
    // her afterimages are of her bursting off: standing or walking, her run is begun at once, mid-stride
    if (speed < RUN0 * k * 0.6 && hero.actions.run) {
      hero.play('run', 0.04, false);
      const a = hero.actions.run;
      a.time = BLINK_STRIDE * a.getClip().duration; a.timeScale = 1;
    }
    blink.begin(blinkFrom, blinkTo, s, hero);
  }
  // while it has her: unseen once she is gone, carried along her way (the camera comes after her); there, her hair and
  // dress let go of where they were, and she comes to a stop
  function blinkStep(dt, k, pushing) {
    if (blinkOut >= 0) { stopStep(dt, k, pushing); return; }
    const s = blink.step(dt);
    hero.object.visible = !s.gone;
    if (s.done) {
      pos.copy(blinkTo);
      hero.resetSprings();
      if (blink.stop && hero.actions.blink_stop) {
        blinkOut = 0; outPush = 0;
        hero.play('blink_stop', 0.06, false);
        stopStep(0, k, pushing);
        return;
      }
      mode = 'ground';
      return;
    }
    if (s.gone) pos.lerpVectors(blinkFrom, blinkTo, s.u);
  }
  // her stop (Mixamo's Run To Stop, posed for her): the clip at its own pace, carried along its way (where its hips go),
  // kept on the floor. The stick pushed, she runs on out of it: at once while she is still running in it, after STOP_HOLD
  // once she has begun to brake. A jump or another blink cuts it short, as a cast does (its clip takes her)
  function stopStep(dt, k, pushing) {
    const S = blink.stop, a = hero.actions.blink_stop;
    blink.step(dt);                                                   // (cooling down)
    outPush = pushing ? outPush + dt : 0;
    const out = pushing && (blinkOut < S.brake || outPush >= STOP_HOLD);
    if (out || jumpWanted > 0 || (blinkWanted > 0 && blink.ready) || !a || hero.state !== 'blink_stop') { blinkOut = -1; mode = 'ground'; return; }
    const t0 = blinkOut, t1 = Math.min(S.duration, blinkOut + dt);
    blinkOut = t1;
    a.time = Math.max(0, t1 - dt);                                    // (the clip at the stop's own time: hero.update adds dt)
    const hh = (hero.hipsHeight || 1) * (hero.size || 1), P = S.path;
    const at = (t, j) => { const n = P.length / 2, f = Math.min(n - 1, Math.max(0, t * S.fps)), i = Math.min(n - 2, Math.floor(f)), u = f - i; return P[i * 2 + j] + (P[(i + 1) * 2 + j] - P[i * 2 + j]) * u; };
    const dx = (at(t1, 0) - at(t0, 0)) * hh, dz = (at(t1, 1) - at(t0, 1)) * hh, sh = Math.sin(player.heading), ch = Math.cos(player.heading);
    tmp.set(pos.x + ch * dx + sh * dz, 0, pos.z - sh * dx + ch * dz);
    confine(tmp);
    const went = dt > 0 ? Math.hypot(tmp.x - pos.x, tmp.z - pos.z) / dt : 0;
    pos.x = tmp.x; pos.z = tmp.z;
    const ground = heightAt(pos.x, pos.z), dy = ground - pos.y;
    pos.y = Math.abs(dy) <= went * dt * 1.5 + 0.004 ? ground : pos.y + dy * Math.min(1, dt * 18);
    if (blinkOut >= S.duration) { blinkOut = -1; mode = 'ground'; }    // (in her standing pose: the page's idle goes on from it)
  }

  return {
    object, circles, fx, blink, sounds,
    get air() { return air; },
    get mode() { return mode; },
    get has() { return mode !== 'ground'; },
    get aloft() { return mode === 'air' || (mode === 'blink' && blinkOut < 0); },
    get landing() { return mode === 'ground' && landT >= 0; },
    get flying() { return mode === 'air'; },
    get ready() { return blink.ready; },
    get aimY() { return mode === 'air' ? pos.y - 0.3 * Math.max(0, pos.y - Math.max(airBase, heightAt(pos.x, pos.z))) : pos.y; },

    attach(h) {
      hero = h;
      // the game's own jump (player-moves.js): the mocap's take-off and landing, the user's four moves ('flow'), each kick
      // turning her part of the way to the stick, Step 3 her Mixamo "Jump", her pace building with each kick
      air = createMagicJump({ character: hero, circles, mocap: true, step: 'flow', momentum: true, step3: 'jump', carry: false, build: true });
      fx.prepare(hero);
    },

    jump() { if (air) jumpWanted = JUMP_BUFFER; },
    warp() { if (air) blinkWanted = JUMP_BUFFER; },

    step(dt, stick, { free = true, speed = 0 } = {}) {
      if (!air) return false;
      jumpWanted = Math.max(0, jumpWanted - dt); blinkWanted = Math.max(0, blinkWanted - dt);
      const k = size(), pushing = stick.amount > 0.12;
      const want = pushing ? Math.atan2(stick.x, stick.z) : player.heading;
      airStick.amount = pushing ? Math.min(1, stick.amount) : 0; airStick.x = Math.sin(want); airStick.z = Math.cos(want);
      // ---- the blink first (as in the game: on the ground it goes before a jump pressed with it)
      if (mode === 'blink') blinkStep(dt, k, pushing);
      else {
        blink.step(dt);                                               // (cooling down)
        if (blinkWanted > 0 && mode === 'ground' && free && blink.ready) startBlink(k, pushing, want, speed);
      }
      // ---- the jump: off the ground at once; in the air, the next jump of the flight
      if (mode === 'air') {
        across(dt);
        if (jumpWanted > 0 && air.press(me, airStick)) jumpWanted = 0;
      } else if (mode === 'ground' && jumpWanted > 0 && free) leave(k, speed);
      if (mode === 'air') flight(dt, k);
      if (mode === 'ground' && landT >= 0) landing(dt, pushing);
      // heard: the wind past her as she flies, as fast as she goes through the air (step-sounds.js; at 1.75 m)
      sounds.rush(mode === 'air' ? Math.hypot(me.vel.x, me.vel.z, vy) / scale() : 0, mode === 'air');
      return mode !== 'ground';
    },

    pose(dt) {
      if (!air) return;
      me.heading = player.heading;
      air.pose(dt, me);
      // her hair and skirt: held harder in the air (a long fall would blow her skirt up) and harder still through a flip or a
      // turn, and not pulled down by their weight while she is upside down; let go once she is out of it
      if (air.active || air.held > 0.002 || air.upside > 0.002) { hero.holdSprings(1 + 4 * air.held, 1 - air.upside); springsHeld = true; }
      else if (springsHeld) { hero.holdSprings(1, 1); springsHeld = false; }
    },

    update(dt, camera) {
      circles.update(dt, camera);
      fx.update(dt, camera);
      // the circles' sparks are one cloud of points the game draws all the time, its dead ones unseen; here it is shown only
      // while a circle (or its flash) is up and SPARK_TAIL s after, as long as its sparks live: the gym at rest draws no
      // effect, and draws exactly what it drew before these were put in it
      clock += dt;
      if (circles.object.children.some(c => !c.isPoints && c.visible)) seen = clock;
      circles.object.visible = clock - seen < SPARK_TAIL;
    },

    // every shader made and every shape sent now, as the game's warm-up does it for its skills' effects (index.html):
    // everything of theirs shown for a moment (one instance, a few points of each shape, nothing culled), drawn once
    // into the target bound, then put back as it was
    warm(renderer, camera) {
      const saved = [], geos = new Map();
      object.traverse((o) => {
        saved.push([o, o.visible, o.frustumCulled, o.isInstancedMesh ? o.count : -1]);
        o.visible = true;
        if ('frustumCulled' in o) o.frustumCulled = false;
        if (o.isInstancedMesh) o.count = Math.min(1, o.instanceMatrix ? o.instanceMatrix.count : o.count);
        const g = o.geometry;
        if (g && !geos.has(g)) {
          geos.set(g, [g.drawRange.start, g.drawRange.count, g.isInstancedBufferGeometry ? g.instanceCount : -1]);
          g.drawRange.start = 0;
          g.drawRange.count = Math.min(g.drawRange.count, 3);
          if (g.isInstancedBufferGeometry && g.instanceCount > 1) g.instanceCount = 1;
        }
      });
      try { renderer.render(object, camera); }
      finally {
        for (const [o, vis, cull, cnt] of saved) { o.visible = vis; o.frustumCulled = cull; if (cnt >= 0) o.count = cnt; }
        for (const [g, [st, dc, ic]] of geos) { g.drawRange.start = st; g.drawRange.count = dc; if (ic >= 0) g.instanceCount = ic; }
      }
    },

    setNight(on) { circles.setNight(!!on); fx.setNight(!!on); },
    setSound(on) { soundOn = !!on; sounds.volume = soundOn ? 1 : 0; heard.volume = soundOn ? 1 : 0; },
    setPace(p) { blink.pace = p; },

    reset() {
      const had = mode !== 'ground' || landT >= 0;                     // (only what was ours is let go: a cast's own pace is left alone)
      if (air) air.end();
      blink.cancel();
      mode = 'ground'; landT = -1; blinkOut = -1; jumpWanted = 0; blinkWanted = 0; vy = 0; me.vel.set(0, 0, 0);
      if (hero) {
        hero.object.visible = true;
        if (had) hero.setRate(1);
        if (springsHeld) { hero.holdSprings(1, 1); springsHeld = false; }
      }
    },
  };
}
