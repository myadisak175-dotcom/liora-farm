/* ==========================================================================
   serpent-rebirth.js  —  the leaf serpent's second form (2 Dec 2026; the user, of her clip of the model serpent in the
   green hall, cave-room.html?room=meadow&serpent=model: "บอสเราเปลี่ยนร่างได้ ถ้าทำเฟสเปลี่ยนร่างให้ทุกคนดูน่าจะอึ้งกว่านี้";
   its second form, her words: "ร่างสองก็เป็นบอสใบไม้ร่างคนแหละ แต่จะมีแกนกลาง อาจะเป็นหินเวท หรือ อะไร ก็ แล้วแต่เรา เอา มา
   ใส่ทีหลังได้"; told four steps, "ทำตามนี้เลยค่ะ"). One job: its second form's scene, and the giant it leaves standing.

     const rebirth = createSerpentRebirth({ model, form, bossCam, world, scene, camera, player, heightAt, fog, sun, sounds })
                     model: leaf-serpent-model.js' serpent (its look as one body: the model trial only), form: its coil
     rebirth.play()        her put on her mark (REBIRTH.mark), the serpent woken if it sleeps, and the scene
     rebirth.update(dt, up) every frame, after the serpent's: true while it has the camera (its scene, then the giant's
                           fight); up: the green hall is up (else nothing of it is shown or moved)
     rebirth.reset()       the serpent as it was, the giant gone (🐍 or a move of the serpent's asks for it)
     rebirth.skip()        the scene cut short: the giant there at once
     rebirth.btn           🍃 เปลี่ยนร่าง, for the map's bar
     rebirth.serpentShown, rebirth.frozen, rebirth.headGone   for the serpent's own update (meadow-serpent.js)
     rebirth.active        its scene runs; rebirth.done: the giant stands there; rebirth.giant: the leaf swarm it is
     rebirth.core          its heart (boss-core.js: a stand-in, until her own)
     rebirth.warm()        every piece shown once (its shaders made before the page's warm-up)

   THE SCENE (REBIRTH: when; its own clock, the game's, so a recording is as play; black bars, her hands held, ข้าม ▸▸):
     1  it gathers itself (0 .. burst): it rears back, its jaws wide, the light in its throat gathering (its own 😮,
        leaf-swarm-coil.js' charge), straining; light breaks out of it along seams, running back from its throat to its
        tail; the picture trembles more and more; a breath of silence
     2  it bursts (burst): a flash; its head goes into its throat and leaves burst out of where it was; the core is left
        in the air there; the burst runs back along it to its tail (BURST m/s), its body gone into leaves where it has
        reached (leaf-serpent-model.js: its skin, its burst); the camera close, then wide over the hall as it runs along
        its coils
     3  the storm (storm): the leaves drawn round the core into a whirlwind, the core coming down to where the giant will
        stand, its light streaming out between them (only through the gaps: its beams are drawn behind the leaves)
     4  the giant (gather): the leaves caught by their places in the leaf giant (the leaf swarm's own, `scale` times as
        big) from its feet up, crouched round the core, which goes into its chest; its eyes open last
     5  it rises (rise): up all at once, its arms flung wide, and roars (the picture shakes; its light bursts out of its
        chest); its name comes up; then the bars go and the boss's camera has it, from that very shot
   THE GIANT then stands where it came together (REBIRTH.at), turning after her, its chest glowing; it does not walk at
   her yet, nor strike (no fight in this trial).
   ========================================================================== */
import * as THREE from 'three';
import { createLeafSwarm } from './leaf-swarm.js';
import { createBossCore } from './boss-core.js';

export const REBIRTH = {
  name: 'ยักษ์ใบไม้', title: 'ร่างแท้ของผู้เฝ้าโถงทุ่งดอกไม้',
  at: [146, -3],            // where the giant comes together (the green hall: under the low arch's west side, clear of the stones)
  mark: [130, -4.5],        // where she is put to watch it (no stone between her and it)
  scale: 1.8,               // the leaf giant (6.2 m on its own page) this many times as big: about 11 m
  count: 5000,              // its leaves
  burst: 2.0,               // s: it bursts
  speed: 34,                // m/s: how fast the burst runs back along it
  shots: [2.0, 2.75, 5.0, 7.0, 9.6],   // s: the cuts (it gathers itself; it bursts, close; along its coils, wide; the storm; the giant; it rises)
  storm: 5.0,               // s: the giant's frame laid where it will stand (crouched, waiting for its leaves)
  gather: 7.0, span: 2.0,   // s: its leaves begin to be caught; over how long (feet first)
  rise: 9.6, roar: 9.95,    // s: up (a quick crouch the half second before), and its roar
  name0: 10.4, name1: 12.7, // s: its name on the screen
  end: 13.1,
  free: 0.6,                // s: each leaf flies as it was flung for so long after it bursts out, before the storm has it
  near: [40, 48],           // m from it: the boss's camera within the first, let go past the second
};
// its sounds: her ElevenLabs takes of the serpent's coming out (serpent-sounds.js), on this scene's clock (in time order)
export const REBIRTH_CUES = [
  { name: 'rumble', at: 0.0, gain: 0.55, hold: REBIRTH.burst - 0.45, fade: 0.25 },
  { name: 'hiss', at: 0.15, gain: 0.6, hold: REBIRTH.burst - 0.75, fade: 0.2 },
  { name: 'leaves', at: REBIRTH.burst, gain: 0.95, hold: 4.6, fade: 1.6 },
  { name: 'grind', at: REBIRTH.burst + 0.05, gain: 0.55, hold: 1.6, fade: 0.8 },
  { name: 'rumble', at: REBIRTH.gather - 0.2, gain: 0.5, hold: REBIRTH.rise - REBIRTH.gather, fade: 1.0 },
  { name: 'roar', at: REBIRTH.roar - 0.25, gain: 1.0, hold: 5.0, fade: 1.2, rate: 0.82 },
  { name: 'growl', at: REBIRTH.end - 0.5, gain: 0.6, hold: 4.0, fade: 0.6, rate: 0.85 },
];

const WIDE = [126, 17, -21];    // where the wide shot stands (the hall's south-west, high: its coils lie on the arches' tops)
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const STYLE = `
  #rebirth { position: fixed; inset: 0; pointer-events: none; z-index: 21; display: none; }
  #rebirth .bar { position: absolute; left: 0; right: 0; height: 0; background: #000; }
  #rebirth .bar.top { top: 0; } #rebirth .bar.bot { bottom: 0; }
  #rebirth .flash { position: absolute; inset: 0; background: #fff8e2; opacity: 0; }
  #rebirth .title { position: absolute; left: calc(6vw + env(safe-area-inset-left)); bottom: calc(11vh + 4vh); text-align: left; color: #fff7e4; opacity: 0;
    text-shadow: 0 0 22px #ffb43aaa, 0 2px 14px #000d, 0 0 2px #000; font-family: system-ui, sans-serif; white-space: nowrap; }
  #rebirth .title b { display: block; font: 800 clamp(32px, 7.6vmin, 64px) system-ui, sans-serif; letter-spacing: .06em; }
  #rebirth .title small { display: inline-block; margin-top: 6px; padding-top: 6px; border-top: 1px solid #ffe2a8aa; font: 500 clamp(13px, 2.6vmin, 18px) system-ui, sans-serif; letter-spacing: .18em; opacity: .92; }
  #rebirth .skip { position: absolute; right: calc(14px + env(safe-area-inset-right)); bottom: calc(11vh + 10px); pointer-events: auto; opacity: 0;
    border: 1px solid #ffffff55; border-radius: 999px; padding: 7px 14px; background: #0008; color: #fff; font: 600 13px system-ui, sans-serif; }
`;

export function createSerpentRebirth({ model, form, bossCam, world, scene, camera, player, heightAt, fog, sun, sounds = null }) {
  const R = REBIRTH;
  // ---- the giant: the leaf swarm's own, bigger, hidden until its leaves burst out of the serpent
  const giant = createLeafSwarm({ count: R.count, seed: 11, form: 'giant', palette: 'green', heightAt, formOpts: { scale: R.scale }, fog });
  giant.setSun(sun);
  giant.heart(false);                                               // (its heart is the core: boss-core.js)
  giant.object.traverse((o) => { for (const m of [].concat(o.material || [])) { m.userData = m.userData || {}; m.userData.noCave = true; } });
  giant.object.visible = false;
  scene.add(giant.object);
  const spot = { x: R.at[0], z: R.at[1], yaw: Math.atan2(R.mark[0] - R.at[0], R.mark[1] - R.at[1]) };
  giant.form.enter(spot);
  const core = createBossCore();
  scene.add(core.object);
  core.object.visible = false;

  // ---- the screen: bars, a flash, its name, ข้าม
  if (!document.getElementById('rebirthStyle')) { const st = document.createElement('style'); st.id = 'rebirthStyle'; st.textContent = STYLE; document.head.append(st); }
  const el = document.createElement('div'); el.id = 'rebirth';
  el.innerHTML = `<div class="flash"></div><div class="bar top"></div><div class="bar bot"></div><div class="title"><b></b><small></small></div><button class="skip" type="button">ข้าม ▸▸</button>`;
  document.body.append(el);
  const bars = el.querySelectorAll('.bar'), flashEl = el.querySelector('.flash'), titleEl = el.querySelector('.title'), skipEl = el.querySelector('.skip');
  titleEl.querySelector('b').textContent = R.name; titleEl.querySelector('small').textContent = R.title;
  skipEl.addEventListener('click', (e) => { e.stopPropagation(); api.skip(); });
  // her hands held while it runs (the stick let go, her keys not heard)
  const swallow = (e) => { if (sc) e.stopImmediatePropagation(); };
  addEventListener('keydown', swallow, true); addEventListener('keyup', swallow, true);

  // ---- state
  let sc = null;                    // its scene: { t, shot, ... }
  let done = false;                 // the giant stands there
  let barK = 0, nameK = 0, flash = 0, shake = 0, shakeT = 0, fight = false;
  const from = form.dims.L0 - 4.1;  // m from its tail: its throat, where its heart is and where it bursts from
  const eyeNow = new THREE.Vector3(), chest = new THREE.Vector3(), eyes = new THREE.Vector3(), tmp = new THREE.Vector3(), front = new THREE.Vector3();
  const storm = { eye: new THREE.Vector3(), radius: 3.4, flare: 0.8, height: 8, spin: 12, pull: 0, after: R.free, bands: 3, phase: 0, omega: 2, twist: 2.4, spread: 0.45 };
  const flags = { serpentShown: true, frozen: false, headGone: false };

  // ---- its camera, shot by shot: where it stands and where it looks, eased within a shot, cut between shots
  const cp = new THREE.Vector3(), ct = new THREE.Vector3(), pS = new THREE.Vector3(), tS = new THREE.Vector3(), vP = new THREE.Vector3(), vT = new THREE.Vector3();
  let shotNow = -1;
  const ease = (p, t, a, dt, v) => { v.addScaledVector(tmp.subVectors(t, p), a * a * dt).multiplyScalar(Math.max(0, 1 - 2 * a * dt)); p.addScaledVector(v, dt); };
  const flat = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
  const giantHead = (out) => { const E = giant.form.eyes; return out.copy(E[0].at).add(E[1].at).multiplyScalar(0.5); };
  const shotOf = (t) => { let k = 0; while (k < R.shots.length && t >= R.shots[k]) k++; return k; };
  function shotAt(sh, t, outP, outT) {
    const V = sc.her, G = spot;
    if (sh === 0) {
      // 1: low over her shoulder, looking up at its head as it rears and strains, pushing in
      const H = form.head, [bx, bz] = flat(V.x - H.x, V.z - H.z), push = 1.6 * smooth(0, R.burst, t);
      outP.set(V.x + bx * (6.5 - push) - bz * 1.7, V.y + 1.0, V.z + bz * (6.5 - push) + bx * 1.7);
      outT.set(V.x + (H.x - V.x) * 0.8, V.y + 1.6 + (H.y - V.y - 1.6) * 0.8, V.z + (H.z - V.z) * 0.8);
    } else if (sh === 1) {
      // 2: close on where its head was, from her side, a little under it: it bursts, the core left in the air
      const [ax, az] = flat(V.x - sc.throat.x, V.z - sc.throat.z);
      const push = 1.4 * smooth(R.shots[0], R.shots[1], t);
      outP.set(sc.throat.x + ax * (14 - push) - az * 4, sc.throat.y - 2.6, sc.throat.z + az * (14 - push) + ax * 4);
      outT.copy(sc.throat); outT.y += 0.4;
    } else if (sh === 2) {
      // 3: wide and low across the hall, following the burst back up its neck and round its coils
      const s = clamp(1 - (4.1 + (t - R.burst) * R.speed) / form.dims.L0, 0, 1), f = form.at(s, front);
      outP.set(WIDE[0], WIDE[1], WIDE[2]);
      outT.lerpVectors(sc.throat, f, 0.62); outT.y += 1;
    } else if (sh === 3) {
      // 4: round the storm on her side, low, looking up into it
      const a = sc.orbit0 + 0.6 * smooth(R.shots[2], R.shots[3], t), d = 21;
      const x = storm.eye.x + Math.sin(a) * d, z = storm.eye.z + Math.cos(a) * d;
      outP.set(x, heightAt(x, z) + 1.8, z);
      outT.copy(storm.eye); outT.y += 1.5;
    } else if (sh === 4) {
      // 5: low, off its left before it, looking up at it as it comes together, pushing in
      const a = G.yaw - 0.42, d = 21 - 2.5 * smooth(R.shots[3], R.shots[4], t), x = G.x + Math.sin(a) * d, z = G.z + Math.cos(a) * d;
      outP.set(x, heightAt(x, z) + 1.8, z);
      outT.set(G.x, heightAt(G.x, G.z) + 4.0 + 2.6 * smooth(R.gather + 0.3, R.gather + R.span + 0.3, t) - 1.0 * smooth(R.rise - 0.45, R.rise, t), G.z);
    } else {
      // 6: from behind her as the fight will be, pushing in as it roars, tilted up a little as it throws its head back
      bossCam.frame(giantHead(tmp), G, { position: outP, target: outT });
      const push = 1.6 * smooth(R.shots[4], R.end, t);
      outP.addScaledVector(vP.set(outT.x - outP.x, outT.y - outP.y, outT.z - outP.z).normalize(), push);
      if (camera.aspect < 1) {
        // (the phone upright: further back over the ground, so its arms flung wide are in the picture)
        const [hx, hz] = flat(outP.x - outT.x, outP.z - outT.z);
        outP.x += hx * 9; outP.z += hz * 9; outP.y = Math.max(outP.y, heightAt(outP.x, outP.z) + 1.5);
      }
      outT.y += 1.6 * smooth(R.rise, R.roar + 0.3, t) * (1 - smooth(R.roar + 1.2, R.roar + 2.4, t));
    }
  }

  // ---- begin, end
  function begin() {
    done = false;
    reset(false);
    sc = { t: 0, shot: -1, her: player.position.clone(), anchor: { x: form.attach.x, z: form.attach.z }, throat: new THREE.Vector3(), burst: false, entered: false, gathered: false, risen: false, roared: false, orbit0: 0 };
    shotNow = -1;
    if (form.asleep || form.state !== 'idle') form.skip();
    if (form.busy) form.stop();
    form.attack('charge');                                         // (it rears, its jaws wide, the light in its throat gathering)
    if (sounds) sounds.start(REBIRTH_CUES);
    dispatchEvent(new Event('blur'));                              // (the stick and the keys let go: player-input.js)
    document.body.classList.add('cine');
    const p = player.position;
    player.teleport(p.x, p.z, player.heading, p.y);                // (stopped where she is)
  }
  function finish(cut) {
    if (!sc) return;
    if (cut && sounds) sounds.stop(0.5);
    sc = null;
    document.body.classList.remove('cine');
    bossCam.start(camera.position.clone(), tmp.copy(camera.position).add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(20)));
    fight = true;
  }
  // the serpent as it was (whole, awake), the giant gone; or (giantToo false) only what the scene changes undone
  function reset(all = true) {
    model.rebirth.whole();
    flags.serpentShown = true; flags.frozen = false; flags.headGone = false;
    giant.object.visible = false; core.show = 0; core.shafts = 0; core.halo = 0; core.object.visible = false; giant.coreLight(null);
    if (all) { done = false; fight = false; if (form.busy) form.stop(); }        // (its charge, held as it burst, let go)
  }
  // the giant there at once (the scene cut short, or run to its end)
  function stand() {
    flags.serpentShown = false; flags.frozen = false; flags.headGone = true;
    model.rebirth.burst(1e3, from, 1);
    giant.object.visible = true;
    giant.reset('giant', spot);
    core.show = 1; core.glow = 0.9; core.shafts = 0; core.halo = 0.35;
    done = true;
  }

  // ---- the scene, frame by frame
  function step(dt) {
    sc.t += dt;
    const t = sc.t;
    if (sounds) sounds.at(t);
    // 1: it gathers itself: light breaking out along it from its throat, spreading to its tail; straining
    if (!sc.burst) {
      const k = smooth(0.25, R.burst - 0.2, t), reach = (form.dims.L0 + 8) * smooth(0.35, R.burst - 0.25, t);
      model.rebirth.crack(k, from, reach);
      shake = Math.max(shake, 0.45 * smooth(0.6, R.burst, t));
      model.rebirth.throat(sc.throat);
    }
    // 2: it bursts
    if (!sc.burst && t >= R.burst) {
      sc.burst = true;
      flags.frozen = true;                                         // (held as it is while the burst runs along it)
      const skin = model.rebirth.skin(R.count, Math.random);
      // each leaf let go as the burst reaches it, flung out of its skin (and out from its throat, its head's), spinning on
      // along it a little the way the burst runs
      const at = new Float32Array(R.count), V = new Float32Array(R.count * 3);
      for (let i = 0; i < R.count; i++) {
        const i3 = i * 3, d = Math.abs(skin.X[i] - from);
        at[i] = d / R.speed + Math.random() * 0.05;
        const nx = skin.N[i3], ny = skin.N[i3 + 1], nz = skin.N[i3 + 2];
        const head = skin.X[i] > form.dims.L0 - 6.4;
        const out = head ? 7 + 7 * Math.random() : 4 + 6 * Math.random();
        let rx = 0, ry = 0, rz = 0;
        if (head) { rx = skin.P[i3] - sc.throat.x; ry = skin.P[i3 + 1] - sc.throat.y; rz = skin.P[i3 + 2] - sc.throat.z; const l = Math.hypot(rx, ry, rz) || 1; rx /= l; ry /= l; rz /= l; }
        V[i3] = nx * out + rx * 4 + (Math.random() - 0.5) * 2.5;
        V[i3 + 1] = ny * out + ry * 4 + 1.5 + Math.random() * 2.5;
        V[i3 + 2] = nz * out + rz * 4 + (Math.random() - 0.5) * 2.5;
      }
      giant.object.visible = true;
      giant.scatter(skin.P, V, at);
      giant.storm(storm);
      storm.eye.copy(sc.throat); storm.pull = 0;
      core.at.copy(sc.throat); core.show = 0.001; core.glow = 3.2; core.shafts = 0;
      flash = 1; shake = Math.max(shake, 0.9);
      model.rebirth.crack(1, from, form.dims.L0 + 8);
      sc.orbit0 = Math.atan2(sc.her.x - spot.x, sc.her.z - spot.z) - 0.45;
    }
    if (sc.burst) {
      const tb = t - R.burst;
      // its body gone into leaves as the burst runs back along it; its head into its throat at once; the light in what
      // is left of it brighter as the burst nears
      model.rebirth.burst(tb * R.speed + 0.01, from, smooth(0, 0.14, tb));
      flags.headGone = tb > 0.05;
      if (tb * R.speed > from + 3) { flags.serpentShown = false; flags.frozen = false; }
      // the core: out of a point, flaring, then down to where the giant will stand, at its heart's height
      core.show = Math.min(1, core.show + dt / 0.3);
      core.glow = mix(3.2, 1.25, smooth(0, 1.1, tb)) + 0.15 * Math.sin(t * 7);
      chest.copy(giant.form.core);
      const down = smooth(R.burst + 0.6, R.gather - 0.2, t);
      eyeNow.lerpVectors(sc.throat, chest, down);
      eyeNow.y += 1.2 * Math.sin(Math.PI * down);                  // (an arc down, not a straight drop)
      storm.eye.copy(eyeNow);
      // 3: the storm round it: flung out freely at first, then drawn in, tightening and quickening
      storm.pull = 1;
      storm.radius = mix(4.2, 3.0, smooth(R.burst + 1, R.gather, t)) * mix(1, 0.85, smooth(R.gather, R.gather + R.span, t));
      storm.height = mix(8, 7.2, smooth(R.burst + 1, R.gather, t)) * mix(1, 0.8, smooth(R.gather, R.gather + R.span, t));
      storm.spin = mix(12, 17, smooth(R.burst + 1, R.gather, t));
      storm.omega = storm.spin / (storm.radius * (1 + storm.flare * 0.5) * 0.8);
      storm.phase += dt * storm.omega;                             // (its ribbons turned with it)
      core.shafts = smooth(R.shots[1] - 0.3, R.shots[2], t) * (1 - 0.7 * smooth(R.gather + 0.6, R.rise, t));
      core.halo = smooth(R.burst + 0.6, R.shots[2], t) * (1 - 0.6 * smooth(R.gather + 0.6, R.rise, t));
      // the core into its chest as its leaves come together
      const into = smooth(R.gather + 0.3, R.gather + R.span + 0.2, t);
      core.at.lerpVectors(eyeNow, chest, into);
      giant.coreLight(core.at, mix(1.0, 0.85, into), mix(5.5, 4.2, into));
    }
    // 4: the giant's frame laid where it will stand, crouched, waiting for its leaves; then they are caught
    if (!sc.entered && t >= R.storm) { sc.entered = true; giant.form.enter(spot, 'rise', R.rise - R.storm); }
    if (!sc.gathered && t >= R.gather) { sc.gathered = true; giant.gather(R.span); }
    // 5: it rises and roars; its light bursts out of its chest
    if (!sc.roared && t >= R.roar) { sc.roared = true; shake = 1; core.glow = 2.6; core.shafts = 1; }
    if (sc.roared) {
      const tr = t - R.roar;
      core.glow = mix(2.6, 0.9, smooth(0, 1.6, tr));
      core.shafts = 1 - smooth(0.2, 1.6, tr);
      core.halo = mix(1, 0.35, smooth(0, 1.6, tr));
      giant.coreLight(core.at, mix(1.6, 0.6, smooth(0, 1.6, tr)), 4.2);
    }
    // the camera
    const sh = shotOf(t);
    sc.shot = sh;
    shotAt(sh, t, cp, ct);
    if (sh !== shotNow) { pS.copy(cp); tS.copy(ct); vP.set(0, 0, 0); vT.set(0, 0, 0); shotNow = sh; }      // (a cut)
    else { ease(pS, cp, 2.8, dt, vP); ease(tS, ct, 2.6, dt, vT); }
    camera.position.copy(pS);
    if (shake > 0) {
      const a = 0.24 * shake, c = t;
      camera.position.x += a * (Math.sin(c * 37) + 0.5 * Math.sin(c * 71)); camera.position.y += a * (Math.sin(c * 43 + 1) + 0.5 * Math.sin(c * 83)); camera.position.z += a * Math.sin(c * 29 + 2);
    }
    camera.lookAt(tS);
    camera.updateMatrixWorld();
    if (t >= R.end) { done = true; finish(false); }
  }
  // the bars, the flash and its name, eased on the game's own clock
  function screen(dt) {
    barK = clamp(barK + (sc ? dt : -dt) / 0.7, 0, 1);
    const t = sc ? sc.t : 0, nameOn = sc && t >= R.name0 && t < R.name1;
    nameK = clamp(nameK + (nameOn ? dt / 0.6 : -dt / 0.5), 0, 1);
    flash = Math.max(0, flash - dt / 0.35);
    const b = smooth(0, 1, barK) * 11;
    bars.forEach((x) => { x.style.height = b.toFixed(2) + 'vh'; });
    flashEl.style.opacity = (0.85 * flash * flash).toFixed(3);
    skipEl.style.opacity = (smooth(0, 1, barK) * 0.85 * (sc ? 1 : 0)).toFixed(2);
    titleEl.style.opacity = smooth(0, 1, nameK).toFixed(3);
    titleEl.style.transform = `translateY(${(8 * (1 - smooth(0, 1, nameK))).toFixed(1)}px)`;
    el.style.display = barK > 0 || nameK > 0 || flash > 0 ? 'block' : 'none';
  }

  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'serpentMove'; btn.id = 'rebirthBtn'; btn.textContent = '🍃 เปลี่ยนร่าง';
  btn.setAttribute('aria-label', 'งูใบไม้เปลี่ยนร่างเป็นยักษ์ใบไม้');
  let playAt = -1;

  const api = {
    giant, core, btn,
    get serpentShown() { return flags.serpentShown; }, get frozen() { return flags.frozen; }, get headGone() { return flags.headGone; },
    get active() { return !!sc; }, get done() { return done; }, get scene() { return sc; },
    play() {
      if (sc) return;
      const [x, z] = R.mark, y = world.level.standAt(x, z, 2);
      reset(true);
      if (form.asleep || form.state !== 'idle') form.skip();
      player.teleport(x, z, Math.atan2(form.head.x - x, form.head.z - z), y);
      playAt = 0.5;                                                // (a moment for her to be still and it to look at her)
    },
    reset() { if (sc) { if (sounds) sounds.stop(0.3); sc = null; document.body.classList.remove('cine'); } playAt = -1; reset(true); },
    skip() { if (!sc) return; stand(); finish(true); },
    update(dt, up) {
      if (playAt >= 0) { playAt -= dt; if (playAt < 0) begin(); }
      if (!up) { giant.object.visible = false; core.object.visible = false; return false; }
      shake = Math.max(0, shake - dt * 0.75);
      if (sc) step(dt);
      screen(dt);
      giant.object.visible = !!(sc && sc.burst) || done;            // (seen from its burst on; not before: not even after the warm-up)
      if (giant.object.visible) {
        // the giant turns after her; it does not walk at her yet (no fight): she is looked at as from no further than it stands
        eyes.copy(player.position); eyes.y += 1.5;
        const dx = eyes.x - spot.x, dz = eyes.z - spot.z, d = Math.hypot(dx, dz), far = 14;
        if (d > far) { eyes.x = spot.x + dx / d * far; eyes.z = spot.z + dz / d * far; }
        giant.update(dt, eyes);
        if (done && !sc) {
          core.at.copy(giant.form.core);
          core.glow = 0.85 + 0.15 * Math.sin(performance.now() / 1000 * 2.2);
          core.halo = 0.35;
          giant.coreLight(core.at, 0.55 + 0.12 * Math.sin(performance.now() / 1000 * 2.2), 3.8);
        }
      }
      core.update(dt);
      if (sc) return true;
      if (!done) return false;
      // (the serpent gone: the camera is the giant's fight's, or her own)
      // the fight's camera on the giant (as the serpent's: within 40 m, let go past 48)
      const dh = Math.hypot(player.position.x - spot.x, player.position.z - spot.z);
      fight = dh < (fight ? R.near[1] : R.near[0]);
      bossCam.update(dt, { focus: giantHead(tmp), anchor: spot, on: fight && !(player.spells && player.spells.aiming) });
      if (shake > 0.01 && bossCam.weight > 0.5) {
        shakeT += dt; const a = 0.16 * shake;
        camera.position.x += a * (Math.sin(shakeT * 37) + 0.5 * Math.sin(shakeT * 71)); camera.position.y += a * (Math.sin(shakeT * 43 + 1) + 0.5 * Math.sin(shakeT * 83));
        camera.updateMatrixWorld();
      }
      return true;
    },
    warm() { giant.object.visible = true; core.warm(); },
    unwarm() { giant.object.visible = false; core.object.visible = false; },
  };
  return api;
}
