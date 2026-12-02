/* ==========================================================================
   meadow-serpent.js  —  the leaf serpent of the green hall (โถงทุ่งดอกไม้), a trial: cave-room.html?room=meadow&serpent=1
   (1 Dec 2026; the user, with her sketch of a snake wound round the hall's upper arch, its head over the lower, and a
   picture of God of War's hydra: "จะเป็นไงนะถ้าเราเอาบอสงูที่ทำมาใส่ในฉาก แล้วทำมุมมองแบบ god of war", then "ทำแบบเล่นใหญ่
   อลังการกว่า god of war"; asked, she chose for this round its coming out and the boss's camera, "ไว้ก่อนดีกว่า ทดสอบกันก่อน"
   for the rest). One job: the serpent put in the hall, and its scene.

     const serpent = await createMeadowSerpent({ world, scene, camera, player, look })
                            look 'leaves' (its leaves, as it was made) or 'model' (since 1 Dec 2026, a trial beside it:
                            cave-room.html?room=meadow&serpent=model; her head's model, its body made in code:
                            leaf-serpent-model.js), the same coil under either (its perch, waking, neck and moves; the
                            model's is `solid`)
     serpent.update(dt)     every frame, after the player's (it takes the camera in its scene, and in the fight)
     serpent.warm()         before the page's warm-up: every piece of it shown once, so its shaders are made then
     serpent.replay()       its coming out again (she is put where she watches it from); serpent.replayBtn for the map's bar
     serpent.skip()         the scene cut short: awake at once, the fight's camera
     serpent.scene          null, or { t, shot } while its scene runs
     serpent.moveBtns       its moves from its sheet, for the map's bar (the model's trial): 〰 เลื้อย, 😮 อ้าปาก,
                            💥 พ่นพลัง (leaf-swarm-coil.js: COIL_MOVE); asleep, it is woken at once first
     serpent.breath         its breath's look (leaf-serpent-breath-fx.js), seen with either look
     serpent.rebirth        its second form (the model's trial, since 2 Dec 2026: serpent-rebirth.js): it bursts into
                            leaves round a core and comes together as the leaf giant; serpent.rebirthBtn (🍃 เปลี่ยนร่าง)
                            for the map's bar. While it runs, and once the giant stands, the serpent is its (its own
                            clock slowed as it strains, held still as it bursts, hidden once it has burst) and so is the
                            camera; 🐍 or a move brings it back. serpent.light(): every frame after the page has laid the
                            sprite's light (the scene lights the hall: the bolt, the blast, the core, the landing)
   sounds (optional): serpent-sounds.js' player, its coming out heard in time with it, and while it is awake its
                          breath and, as it opens its mouth, a low growl (since 2 Dec 2026);
                          serpent.sounds (for a test, or the console)

   WHERE IT LIES. The leaf swarm boss (leaf-swarm.js) in its coiled shape (leaf-swarm-coil.js) on the hall's arches:
   twice round the middle tier north-east of where the two cross, off its underside across onto the low tier, over its
   top and down its west side; its neck hangs from under it and its head turns after her. Asleep it is moss on the arch:
   a band of the swarm's own leaves (the game's greens, one in ten tipped red) lying flat where its coils will be. Awake
   (since 1 Dec 2026, her pictures of dark dragons glowing green) its leaves are a dragon's scales: dark, in rows, glowing
   green down its belly, a crest of spikes down its spine (the SWARM_SCALES 'spirit' tones), in the room's fog. Its head
   is not leaves (her first picture's, sculpted: serpent-head.js), with its face on it (serpent-face.js: its small
   glowing eyes, the glow in its mouth, its fangs); its mane (serpent-mane.js) and the green spirit fire on its body
   (serpent-spirit-fire.js): all in the swarm's object, shown, hidden and warmed with it. The model's look (look 'model')
   is none of these: her head's model and its body made in code (leaf-serpent-model.js), on the same coil, laid solid.

   ITS COMING OUT (once, as she first comes within 30 m of where its neck hangs; again with 🐍 in the map's bar): her
   hands are held (the stick let go, the screen's buttons and her keys not heard), black bars close in from above and
   below, and four shots, cut one to the next (COIL_WAKE: what the serpent does when):
     1  from behind her, low, looking up at the moss on the low arch before her: it stirs, and swells
     2  up beside the upper arch: the swelling runs back along it, the coils standing out of the moss one after another
     3  under the low arch: its neck pours down out of the rock, its head made at its end
     4  from behind her again, low, as the fight will be: its eyes open, it rears, and roars (the picture shakes); its
        name comes up
   then the bars go and the boss's camera has it (boss-camera.js), from that very shot. ข้าม ▸▸ cuts it short.
   THE FIGHT'S CAMERA: while it is awake and she is within 40 m of where its neck hangs (out at 48), the camera is the
   boss's: low behind her, looking up past her at its head; not while she holds the lance (its own camera).
   ========================================================================== */
import * as THREE from 'three';
import { createLeafSwarm } from './leaf-swarm.js';
import { COIL_WAKE, createCoil } from './leaf-swarm-coil.js';
import { createSerpentModel } from './leaf-serpent-model.js';
import { createBreathFx } from './leaf-serpent-breath-fx.js';
import { createBossCamera } from './boss-camera.js';
import { createSerpentRebirth } from './serpent-rebirth.js';
import { createSerpentHead } from './serpent-head.js';
import { createSerpentFace } from './serpent-face.js';
import { createSerpentMane } from './serpent-mane.js';
import { createSpiritFire } from './serpent-spirit-fire.js';
import { update as natureUpdate } from './stylized-nature.js';

// the green hall's arches, as tools/cave-rooms/meadow.json lays them ("stone": the middle tier, then the low tier): a
// "rib" of "shape": "ledge" (path: the line of its top; r: how far it reaches either side; thick: how deep). CHANGE THEM
// THERE, CHANGE THEM HERE
export const MEADOW_ARCHES = [
  { path: [[119, 18, -39], [124, 22, -33.2], [131, 26, -25.1], [139, 28.5, -15.8], [147, 29.5, -6.6], [155, 29.5, 2.7], [163, 28, 12], [171, 25, 21.2], [178, 22, 29.3], [184, 18.5, 36.4]],
    r: [5.8, 4.8, 4.0, 3.7, 3.6, 3.6, 3.7, 4.0, 4.8, 5.8], thick: [8.0, 6.4, 5.2, 4.7, 4.5, 4.5, 4.7, 5.2, 6.4, 8.0] },
  { path: [[154.7, 12.5, -42.5], [154.1, 14.5, -35], [153.3, 16.5, -26], [152.6, 18, -17], [151.8, 18.8, -8], [151.1, 19, 1], [150.4, 18.8, 10], [149.6, 18, 19], [148.9, 16.5, 28], [148.3, 14.5, 35.5], [147.7, 12.5, 42]],
    r: [5.0, 4.2, 3.6, 3.3, 3.2, 3.2, 3.2, 3.3, 3.6, 4.2, 5.0], thick: [6.0, 5.0, 4.3, 3.9, 3.7, 3.6, 3.7, 3.9, 4.3, 5.0, 6.0] },
];
// where it lies (leaf-swarm-coil.js): its tail north-east on the middle tier, twice round it toward where the tiers cross,
// off its underside across onto the low tier's top, down its west side, its neck from under it
export const MEADOW_PERCH = {
  arches: MEADOW_ARCHES,
  wraps: [
    { arch: 0, from: 0.74, to: 0.58, turns: 2, end: -Math.PI / 2, sense: 1 },
    { arch: 1, from: 0.533, to: 0.578, turns: 0.5, end: -Math.PI / 2, sense: -1, sag: 0.6 },
  ],
};
export const MEADOW_SERPENT = {
  count: 4900,            // its leaves: as many as lay its scales at the size she liked (6 800 while its head was leaves too)
  name: 'งูใบไม้', title: 'ผู้เฝ้าโถงทุ่งดอกไม้',      // (its name on the screen as it roars)
  near: 30,               // m from where its neck hangs: it wakes as she first comes this near
  fight: [40, 48],        // m: the boss's camera within the first, let go past the second (the hall's ends: 55 and 58 m)
  stage: [134, 4.5],      // where she is put to watch it again (🐍)
  shots: [2.4, 5.8, 8.8], // s into its waking: the cuts from one shot to the next
};

const smooth01 = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const STYLE = `
  #cine { position: fixed; inset: 0; pointer-events: none; z-index: 20; }
  #cine .bar { position: absolute; left: 0; right: 0; height: 0; background: #000; }
  #cine .bar.top { top: 0; } #cine .bar.bot { bottom: 0; }
  #cine .title { position: absolute; left: calc(6vw + env(safe-area-inset-left)); bottom: calc(11vh + 4vh); text-align: left; color: #f4fbf0; opacity: 0;
    text-shadow: 0 2px 14px #000d, 0 0 2px #000; font-family: system-ui, sans-serif; }
  #cine .title b { display: block; font: 800 clamp(30px, 7vmin, 58px) system-ui, sans-serif; letter-spacing: .06em; }
  #cine .title small { display: inline-block; margin-top: 6px; padding-top: 6px; border-top: 1px solid #e8f6dc99; font: 500 clamp(13px, 2.6vmin, 18px) system-ui, sans-serif; letter-spacing: .18em; opacity: .9; }
  #cine .skip { position: absolute; right: calc(14px + env(safe-area-inset-right)); bottom: calc(11vh + 10px); pointer-events: auto; opacity: 0;
    border: 1px solid #ffffff55; border-radius: 999px; padding: 7px 14px; background: #0008; color: #fff; font: 600 13px system-ui, sans-serif; }
  body.cine #bar, body.cine #gmMini, body.cine #name, body.cine #hint, body.cine #jumpBtn, body.cine #atkBtn, body.cine #blinkBtn, body.cine #rainBtn {
    opacity: 0 !important; pointer-events: none !important; transition: opacity .4s; }
  body.cine canvas { pointer-events: none; }
`;

export async function createMeadowSerpent({ world, scene, camera, player, look = 'leaves', sounds = null }) {
  const S = MEADOW_SERPENT, W = COIL_WAKE;
  const R = world.rooms.get('meadow');
  const room = R.room, L = room.layout;
  // the floor under its leaves: the hall's lowest (its meadow), not an arch's top
  const fm = room.floorMap;
  const floor0 = (x, z) => {
    const fx = (x - fm.x0) / fm.cell, fz = (z - fm.z0) / fm.cell, i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= fm.nx - 1 || j >= fm.nz - 1) return 0;
    const u = fx - i, v = fz - j, k = i * fm.nz + j, at = (q) => { const h = fm.fl[q]; return h === -32768 ? 0 : h / 100; };
    return (at(k) * (1 - u) + at(k + fm.nz) * u) * (1 - v) + (at(k + 1) * (1 - u) + at(k + fm.nz + 1) * u) * v;
  };
  const fog = { colour: room.fogColor, density: (L.look && L.look.fogDensity) || 0.015 };
  const sky = (L.skies && L.skies[0]) ? L.skies[0].from : [0.3, 0.88, -0.37];
  const sun = new THREE.Vector3(sky[0], sky[1], sky[2]);
  let swarm, head = null, face = null, mane = null, spirit = null;
  if (look === 'model') {
    // (the same coil, drawn as one body: her head's model, its body made in code; laid solid: its neck smooth, nothing
    // shaking it)
    const coil = createCoil(1, 7, { heightAt: floor0, perch: MEADOW_PERCH, solid: true });
    const model = await createSerpentModel({ form: coil, fog });
    swarm = { object: model.object, form: coil, model, update: (dt, at) => model.update(dt, at), setSun: (v) => model.setSun(v),
      set onEvent(f) { model.onEvent = f; }, get onEvent() { return model.onEvent; } };
    swarm.setSun(sun);
    if (sounds) model.breathFrom = () => sounds.breathTime;              // (its breath seen in time with the breath she hears)
  } else {
    swarm = createLeafSwarm({ count: S.count, seed: 7, form: 'coil', palette: 'green', scales: 'spirit', heightAt: floor0, formOpts: { perch: MEADOW_PERCH }, fog });
    swarm.setSun(new THREE.Vector3(sky[0], sky[1], sky[2]));
    // its head, sculpted, and its face on it: its eyes, the glow in its mouth, its fangs (in the room's fog and light, as
    // its leaves); its mane; the spirit fire on its body
    head = createSerpentHead({ form: swarm.form, fog, sun });
    face = createSerpentFace({ form: swarm.form, fog, sun });
    mane = createSerpentMane({ form: swarm.form, fog });
    spirit = createSpiritFire({ form: swarm.form, fog });
    swarm.object.add(head.object, face.object, mane.object, spirit.object);
  }
  // its breath (either look)
  const breath = createBreathFx({ heightAt: floor0 });
  breath.object.traverse((o) => { for (const m of [].concat(o.material || [])) { m.userData = m.userData || {}; m.userData.noCave = true; } });
  scene.add(breath.object);
  swarm.object.traverse((o) => { for (const m of [].concat(o.material || [])) { m.userData = m.userData || {}; m.userData.noCave = true; } });
  scene.add(swarm.object);
  const form = swarm.form;
  const anchor = { x: form.attach.x, z: form.attach.z };
  const bossCam = createBossCamera({ camera, player, level: world.level });
  // its second form (the model's trial): it bursts into leaves and comes together as the leaf giant (serpent-rebirth.js)
  const rebirth = look === 'model' ? createSerpentRebirth({ model: swarm.model, form, bossCam, world, scene, camera, player, heightAt: floor0, fog, sun, sounds }) : null;

  // ---- the screen: black bars, its name, ข้าม
  if (!document.getElementById('cineStyle')) { const st = document.createElement('style'); st.id = 'cineStyle'; st.textContent = STYLE; document.head.append(st); }
  const cine = document.createElement('div'); cine.id = 'cine';
  cine.innerHTML = `<div class="bar top"></div><div class="bar bot"></div><div class="title"><b></b><small></small></div><button class="skip" type="button">ข้าม ▸▸</button>`;
  document.body.append(cine);
  const titleEl = cine.querySelector('.title'), bars = cine.querySelectorAll('.bar'), skipEl = cine.querySelector('.skip');
  // (the bars and its name eased on the game's own clock, not the page's: the same in play and in a recording)
  let barK = 0, nameK = 0;
  const showCine = (dt) => {
    barK = Math.min(1, Math.max(0, barK + (sc ? dt : -dt) / 0.7));
    const t = sc ? (form.waking >= 0 ? form.waking : sc.t) : 0, nameOn = sc && t >= W.roar + 0.3 && t < W.end - 0.35;
    nameK = Math.min(1, Math.max(0, nameK + (nameOn ? dt / 0.7 : -dt / 0.45)));
    const b = smooth01(barK) * 11;
    bars.forEach((el) => { el.style.height = b.toFixed(2) + 'vh'; });
    skipEl.style.opacity = (smooth01(barK) * 0.85 * (sc ? 1 : 0)).toFixed(2);
    titleEl.style.opacity = smooth01(nameK).toFixed(3);
    titleEl.style.transform = `translateY(${(8 * (1 - smooth01(nameK))).toFixed(1)}px)`;
    cine.style.display = barK > 0 || nameK > 0 ? '' : 'none';
  };
  titleEl.querySelector('b').textContent = S.name; titleEl.querySelector('small').textContent = S.title;
  // her hands held while it runs: the stick let go, the screen and her keys not heard
  const swallow = (e) => { if (sc) { e.stopImmediatePropagation(); } };
  addEventListener('keydown', swallow, true); addEventListener('keyup', swallow, true);

  // ---- its scene
  let sc = null, seen = false, fight = false, shake = 0, shakeT = 0;
  const eyes = new THREE.Vector3(), V = new THREE.Vector3(), tmp = new THREE.Vector3(), cp = new THREE.Vector3(), ct = new THREE.Vector3();
  const pS = new THREE.Vector3(), tS = new THREE.Vector3(), vP = new THREE.Vector3(), vT = new THREE.Vector3();
  let shotNow = -1;
  const ease = (p, t, a, dt, v) => { v.addScaledVector(tmp.subVectors(t, p), a * a * dt).multiplyScalar(Math.max(0, 1 - 2 * a * dt)); p.addScaledVector(v, dt); };
  const flat = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
  function begin() {
    sc = { t: 0, shot: 0 }; shotNow = -1; seen = true;
    if (sounds) sounds.start();                                          // (its sounds from the first: serpent-sounds.js)
    dispatchEvent(new Event('blur'));                                    // (the stick and the keys let go: player-input.js)
    document.body.classList.add('cine');
    const p = player.position;
    player.teleport(p.x, p.z, player.heading, p.y);                      // (stopped where she is: her run's way carried no further; the cut hides it)
    V.copy(player.position);
    if (form.asleep) form.wake();
  }
  function end() {
    if (!sc) return;
    sc = null;
    if (sounds && form.state !== 'idle') sounds.stop(0.5);              // (cut short: what still plays dies away; run to its end, its growl rings on)
    document.body.classList.remove('cine');
    if (form.state !== 'idle') form.skip();
    // the fight's camera takes up from the last shot as it is
    bossCam.start(camera.position.clone(), tmp.copy(camera.position).add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(20)));
    fight = true;
  }
  cine.querySelector('.skip').addEventListener('click', (e) => { e.stopPropagation(); end(); });

  // where each shot's camera is at t s into its waking (sh: which shot; first: its first frame)
  function shotAt(sh, t, outP, outT) {
    const coils = form.coils, A = form.attach;
    const [ax, az] = flat(V.x - coils.x, V.z - coils.z);                    // from the coils out toward her
    if (sh === 0) {
      // 1: from behind her, low, looking up at the moss on the low arch before her, pushing in a little
      const m = form.at(form.sA * 0.94, tmp), [mx, mz] = flat(V.x - m.x, V.z - m.z);
      const push = 1.2 * Math.min(1, t / S.shots[0]);
      outP.set(V.x + mx * (6.5 - push) - mz * 1.3, V.y + 1.3, V.z + mz * (6.5 - push) + mx * 1.3);
      outT.set(V.x + (m.x - V.x) * 0.2, V.y + 1.6 + (m.y - V.y - 1.6) * 0.2, V.z + (m.z - V.z) * 0.2);      // (she at the foot of the picture, the arch over her)
    } else if (sh === 1) {
      // 2: up beside the upper arch on its east side, along it with the swelling (from where the tiers cross out to its tail)
      const q = 1 - Math.min(1, form.peelAt(t) / form.sA), a = archMid(0, 0.57 + (0.74 - 0.57) * q);
      outP.set(a.x + SE[0] * 17, a.y - 1.0, a.z + SE[1] * 17);
      outT.set(a.x, a.y + 0.5, a.z);
    } else if (sh === 2) {
      // 3: beside the low arch, low: its neck pouring down out of the rock, its head made at its end, seen from the side
      const f = form.at(Math.min(form.pourAt(t), 0.985), tmp);
      const [hx, hz] = flat(V.x - A.x, V.z - A.z), gx = A.x + hz * 16 + hx * 5, gz = A.z - hx * 16 + hz * 5;
      outP.set(gx, floor0(gx, gz) + 2.4, gz);
      outT.copy(f);
    } else {
      // 4: from behind her as the fight will be, pushing in as it roars; tilted up a little as it throws its head up to
      // roar (its eyes and their fire kept in the picture)
      bossCam.frame(form.head, anchor, { position: outP, target: outT });
      const push = 1.4 * smooth01((t - S.shots[2]) / (W.end - S.shots[2]));
      outP.addScaledVector(tmp.subVectors(outT, outP).normalize(), push);
      outT.y += 2.2 * smooth01((t - W.roar + 0.15) / 0.6) * (1 - smooth01((t - W.settle) / 1.0));
    }
  }
  // the middle of arch k at u (0..1 along it), and the way across the middle tier on its east side (+x, -z)
  const archMid = (k, u) => {
    const A = MEADOW_ARCHES[k], n = A.path.length, f = Math.min(n - 1.001, Math.max(0, u * (n - 1))), i = Math.floor(f), t = f - i;
    const p = A.path[i], q = A.path[i + 1], th = (A.thick[i] + (A.thick[i + 1] - A.thick[i]) * t);
    return new THREE.Vector3(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - th / 2, p[2] + (q[2] - p[2]) * t);
  };
  const SE = (() => { const a = MEADOW_ARCHES[0].path[5], b = MEADOW_ARCHES[0].path[7], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz); return [dz / l, -dx / l]; })();

  function sceneStep(dt) {
    sc.t += dt;
    const t = form.waking >= 0 ? form.waking : sc.t;
    if (sounds) sounds.at(t);
    const sh = t < S.shots[0] ? 0 : t < S.shots[1] ? 1 : t < S.shots[2] ? 2 : 3;
    sc.shot = sh;
    shotAt(sh, t, cp, ct);
    if (sh !== shotNow) { pS.copy(cp); tS.copy(ct); vP.set(0, 0, 0); vT.set(0, 0, 0); shotNow = sh; }      // (a cut)
    else { ease(pS, cp, sh === 1 ? 2.2 : 3.2, dt, vP); ease(tS, ct, sh === 1 ? 1.6 : 2.6, dt, vT); }
    camera.position.copy(pS);
    // the roar shakes the picture
    if (shake > 0) {
      const a = 0.22 * shake, c = sc.t;
      camera.position.x += a * (Math.sin(c * 37) + 0.5 * Math.sin(c * 71)); camera.position.y += a * (Math.sin(c * 43 + 1) + 0.5 * Math.sin(c * 83)); camera.position.z += a * Math.sin(c * 29 + 2);
    }
    camera.lookAt(tS);
    camera.updateMatrixWorld();
    if (t >= W.end) end();
  }
  swarm.onEvent = (e) => { if (e.type === 'roar') shake = 1; else if (e.type === 'breath') shake = Math.max(shake, 0.7); };

  const replayBtn = document.createElement('button'); replayBtn.type = 'button'; replayBtn.id = 'serpentBtn'; replayBtn.textContent = '🐍 ฉากเปิดตัวบอส';
  replayBtn.setAttribute('aria-label', 'ดูฉากงูใบไม้ตื่นอีกครั้ง');
  let replayAt = -1;
  // its moves (the model's trial): asleep or in its scene, it is woken at once first
  const moveBtns = [['slither', '〰 เลื้อย', 'งูเลื้อยไปตามซุ้ม'], ['charge', '😮 อ้าปาก', 'งูอ้าปากง้าง'], ['breath', '💥 พ่นพลัง', 'งูพ่นพลัง']].map(([name, text, label]) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'serpentMove'; b.textContent = text; b.setAttribute('aria-label', label);
    b.onclick = (e) => { e.stopPropagation(); if (rebirth) rebirth.reset(); if (sc) end(); if (form.state !== 'idle') { form.skip(); seen = true; } form.attack(name); };
    return b;
  });
  if (rebirth) rebirth.btn.onclick = (e) => { e.stopPropagation(); if (sc) end(); seen = true; rebirth.play(); };
  const api = {
    swarm, form, head, face, mane, spirit, bossCam, replayBtn, moveBtns, breath, sounds, rebirth, rebirthBtn: rebirth ? rebirth.btn : null,
    get scene() { return sc; },
    get fighting() { return fight; },
    update(dt) {
      // (the green hall let go, two rooms away: nothing of it shown, nothing moved)
      const up = world.rooms.has('meadow');
      // (its second form: hidden once it has burst, held still as it bursts, its breath and growl not heard in that scene)
      const shown = !rebirth || rebirth.serpentShown, quiet = rebirth && (rebirth.active || !shown);
      if (sounds) sounds.live(dt, form, player.position, camera, up && !quiet);   // (its breath and low growl while it is awake; its takes fetched once there is sound)
      swarm.object.visible = up && shown; breath.object.visible = up && shown && !(rebirth && rebirth.headGone);
      if (!up && !sc) { if (rebirth) rebirth.update(dt, false); if (bossCam.weight > 0) bossCam.update(dt, { focus: form.head, anchor, on: false }); return; }
      natureUpdate(dt);                                                  // (the leaves flutter on the nature's clock)
      eyes.copy(player.position); eyes.y += 1.5;
      if (shown) swarm.update(rebirth ? dt * rebirth.serpentRate : dt, eyes);   // (its second form: slowed as it strains, still as it bursts)
      if (head) { head.update(dt); face.update(dt); mane.update(dt); spirit.update(dt); }
      if (shown) breath.update(dt, form);
      shake = Math.max(0, shake - dt * 0.75);
      if (rebirth && rebirth.update(dt, up)) { showCine(dt); return; }   // (its second form's scene, then the giant: it has the camera)
      const dh = Math.hypot(player.position.x - anchor.x, player.position.z - anchor.z);
      if (replayAt >= 0) { replayAt -= dt; if (replayAt < 0) begin(); }
      // it wakes as she first comes near (on her feet, not holding the lance)
      if (!sc && !seen && form.asleep && replayAt < 0 && dh < S.near && player.position.y < form.attach.y - 4 && player.mode === 'ground' && !(player.spells && player.spells.aiming)) begin();
      if (sc) { sceneStep(dt); showCine(dt); return; }
      showCine(dt);
      // the fight's camera
      if (form.state === 'idle') fight = dh < (fight ? S.fight[1] : S.fight[0]);
      else fight = false;
      bossCam.update(dt, { focus: form.head, anchor, on: fight && !(player.spells && player.spells.aiming) });
      // (its breath shakes the picture in the fight too)
      if (shake > 0.01 && bossCam.weight > 0.5) {
        shakeT += dt; const a = 0.16 * shake;
        camera.position.x += a * (Math.sin(shakeT * 37) + 0.5 * Math.sin(shakeT * 71)); camera.position.y += a * (Math.sin(shakeT * 43 + 1) + 0.5 * Math.sin(shakeT * 83));
        camera.updateMatrixWorld();
      }
    },
    warm() { swarm.object.traverse((o) => { o.visible = true; }); breath.warm(); if (rebirth) rebirth.warm(); },
    // (every frame after the page has laid the sprite's light: its second form's scene lights the hall over it)
    light() { if (rebirth) rebirth.light(); },
    replay() {
      if (sc) return;
      if (rebirth) rebirth.reset();
      const [x, z] = S.stage, y = world.level.standAt(x, z, 2);
      player.teleport(x, z, Math.atan2(anchor.x - x, anchor.z - z), y);
      form.sleep(); fight = false;
      replayAt = 0.9;                                                    // (a moment for the moss to lie still)
    },
    skip() { if (sc) end(); else form.skip(); },
    wake: () => begin(), sleep: () => { form.sleep(); seen = false; fight = false; },
  };
  return api;
}
