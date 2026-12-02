/* ==========================================================================
   serpent-rebirth.js  —  the leaf serpent's second form, as a titan comes in Attack on Titan (2 Dec 2026; the user, of
   her clip of the model serpent in the green hall, cave-room.html?room=meadow&serpent=model: "บอสเราเปลี่ยนร่างได้ ถ้าทำ
   เฟสเปลี่ยนร่างให้ทุกคนดูน่าจะอึ้งกว่านี้"; its second form "บอสใบไม้ร่างคน แต่จะมีแกนกลาง ... เอามาใส่ทีหลังได้". Then, of
   the first try (13 s, cut every second or two): "อนิเมชั่นไม่สวยเลย มันเร็วไป ไม่สมูท มุมก็ดูไม่ cinematic จังหวะเปลี่ยนร่าง
   ก็ไม่สมูท อยากให้เปลี่ยนร่างแล้วโดดลงมา ... เอาแบบ attack on titan ยิ่งดี อลังการงานสร้างไปเลย"). One job: its second form's
   scene, and the giant it leaves standing.

     const rebirth = createSerpentRebirth({ model, form, bossCam, world, scene, camera, player, heightAt, fog, sun, sounds })
                     model: leaf-serpent-model.js' serpent (its look as one body: the model trial only), form: its coil
     rebirth.play()        her put on her mark (REBIRTH.mark), the serpent woken if it sleeps, and the scene
     rebirth.update(dt, up) every frame, after the serpent's: true while it has the camera (its scene, then the giant's
                           fight); up: the green hall is up (else nothing of it is shown or moved)
     rebirth.light()       every frame AFTER the page has put the sprite's light where it is: while the scene lights the
                           hall (the bolt, the blast, the core, the landing) its light is laid over the sprite's
     rebirth.reset()       the serpent as it was, the giant gone (🐍 or a move of the serpent's asks for it)
     rebirth.skip()        the scene cut short: the giant there at once, where it lands
     rebirth.btn           🍃 เปลี่ยนร่าง, for the map's bar
     rebirth.serpentShown, rebirth.serpentRate, rebirth.headGone   for the serpent's own update (meadow-serpent.js):
                           shown or not; how fast its own clock runs (slowed as it strains, 0 once it has burst)
     rebirth.active        its scene runs; rebirth.done: the giant stands there; rebirth.giant: the leaf swarm it is
     rebirth.core          its heart (boss-core.js: a stand-in, until her own); rebirth.fx: its effects (rebirth-fx.js)
     rebirth.warm()        every piece shown once (its shaders made before the page's warm-up)

   THE SCENE (REBIRTH.t, on its own clock, which is the game's slowed where the scene says: REBIRTH.ramp, a hit-stop and
   slow motion at the bolt and as it lands, none in its leap; the same in play and in a recording; black bars, her hands
   held, ข้าม ▸▸; about 25 s). Seven shots, each one long, smooth move of the camera (its own lens, eased within it),
   cut only on a beat:
     1  OMEN     low behind her, pushing in and rising: it rears up over her, light breaking out of it along seams from
                 its throat back to its tail; the picture darkening at its edges; its own clock slowing as it strains
     2  EYE      close on its head from below, turned a little (Dutch), pushing in: the light pouring out of it
     3  STRIKE   wide and low across the hall: a bolt of golden lightning out of the dome onto it (the picture white, the
                 hall lit gold, the world all but stopped); it bursts: its body into leaves from its throat back to its
                 tail, a blast of light, mist and sparks, in slow motion; its core left in the air, crackling
     4  COMET    low on the meadow south of it, turning to follow: its core flies up onto the low arch's top as a comet,
                 its leaves drawn after it in a river and wound round it there in a whirlwind, mist gathering
     5  FORMING  in the air west of the arch, under the upper arch's leg, looking up, going round a little and rising: the
                 leaves caught by their places in the giant from its feet up round the core, which sinks into its chest;
                 lightning crawling over it; mist wound round it; then the mist torn off it (a flash): it stands on the
                 arch, its head bowed
     6  ROAR     in the air before it, well below its head: a long lens on its face as its head comes up and its eyes take
                 fire (flares), creeping in; snapped wide as it gathers itself (its mist blasted off, the picture
                 shaking), and a breath after it roars, its arms flung out to the picture's edges
     7  IMPACT   low behind her, one shot: a long lens on it up on the arch as it crouches; a little wider as it leaps;
                 then one lens as it falls toward her, the camera a little ahead of it, so it grows in the picture
                 faster and faster (its leap one movement: nothing slowed in the air, its body never held still: the
                 user, 2 Dec 2026: "ตอนโดดลงตรงนี้ เหมือนจะมีจังหวะที่ไม่ต่อเนื่องอยู่นิด เหมือนโมเมนตัมหาย"); it lands
                 before her on its fist as the picture goes white an instant and the world stops (its flash, hit-stop,
                 dust, sparks, shake and sounds on the very moment it meets the ground), the lens easing wide in the
                 slow motion after to take her in with it; it rises slowly to its full height, mist rising off it,
                 looking down at her; its name comes up; then the fight's camera (boss-camera.js) eases from that
                 very shot
   THE GIANT then stands where it landed (REBIRTH.land), turning after her, its chest glowing; no fight yet.
   NO RINGS of light anywhere in it (the user, of the clip: "ไม่ชอบวงแสงแบบนี้เลย เอาออกได้ไหม ทั้งหมดเลย เดี๋ยวเราหาเรฟแบบ
   ใหม่มาให้"): don't bring them back unasked; what comes in their place comes from her own reference.
   ========================================================================== */
import * as THREE from 'three';
import { createLeafSwarm } from './leaf-swarm.js';
import { createBossCore } from './boss-core.js';
import { createRebirthFx, REBIRTH_FX } from './rebirth-fx.js';

export const REBIRTH = {
  name: 'ยักษ์ใบไม้', title: 'ร่างแท้ของผู้เฝ้าโถงทุ่งดอกไม้',
  mark: [131.8, -6.3],      // where she is put to watch it (no stone between her and it, nor between her and where it lands)
  arch: [152.2, -15],       // where the giant is built: the low arch's top, south of where the two arches cross (open above it)
  land: [146.5, -13.8],     // where it lands: before her, clear of the stones and the stream
  scale: 1.8,               // the leaf giant (6.2 m on its own page) this many times as big: about 11 m
  count: 5000,              // its leaves
  burst: 70,                // m/s: how fast the burst runs back along it
  free: 0.9,                // s: each leaf flies as it was flung for so long after it bursts out, before the storm has it
  // s on the scene's own clock
  t: {
    rear: 0.35, slow: [1.6, 2.3], eye: 2.4, wide: 3.4, strike: 3.55, pull: [4.35, 5.25], comet: [5.35, 7.15], cometShot: 5.6,
    enter: 3.55, gather: [7.8, 2.6], formShot: 7.9, reveal: 10.9, faceShot: 12.0, look: 11.9, ignite: 12.35, roar: 12.9,
    // (its crouch, its leap, where it lands, its rising and standing: the giant's own, and the scene's leap and landing (the
    // dust as it goes, the flash, the hit-stop, the sounds) with them)
    leapShot: 14.75, crouch: 15.23, jump: 15.73, land: 17.93, rise: 19.23, stand: 20.63, name: [19.3, 21.7],
    end: 22.0,
    // (the giant stirs, lifts its head and roars this long after the scene's own beats for them: the mist torn off it,
    // the long lens on its face, the lens snapped wide with the shake. As she first saw and liked the scene (2 Dec 2026),
    // where it came of its events being run out of order; its leap and landing then came this long after the scene's
    // own too, its landing's flash and hit-stop with it still up in the air: those now with it)
    lag: 0.33,
  },
  near: [40, 48],           // m from it: the boss's camera within the first, let go past the second
};
const T0 = REBIRTH.t;
const AIM = 9, LEAD = 2 / AIM;       // (the leap's shot: how hard its aim follows (eased in fine steps: it trails by 2/AIM s at any frame
                                     //  rate), and so how far ahead of the giant along its way it aims while it flies: LEAD s)
const UP_LENS = 30, FALL_LENS = 38; // (the lenses, degrees, of the shot it leaps and falls in, from behind her: a long one on it up on
                                     //  the arch as it crouches; eased a little wider as it goes up; then one lens all the way down,
                                     //  wide enough to hold the whole of it, its legs reaching down, as it lands)
// how fast the scene's clock runs against the game's: [its own time, rate], straight between
REBIRTH.ramp = [
  [0, 1], [T0.strike - 0.005, 1], [T0.strike, 0.12], [T0.strike + 0.07, 0.12], [T0.strike + 0.12, 0.4], [T0.strike + 0.75, 0.4], [T0.strike + 1.4, 1],
  [T0.land - 0.005, 1], [T0.land, 0.12], [T0.land + 0.035, 0.12], [T0.land + 0.08, 0.45], [T0.land + 0.5, 0.45], [T0.land + 0.95, 1],
];
// its sounds: her ElevenLabs takes of the serpent's coming out (serpent-sounds.js), on this scene's clock (in time order)
export const REBIRTH_CUES = [
  { name: 'rumble', at: 0.0, gain: 0.5, hold: T0.strike - 0.35, fade: 0.3 },
  { name: 'hiss', at: 0.5, gain: 0.55, hold: T0.strike - 0.9, fade: 0.25, rate: 0.9 },
  { name: 'grind', at: T0.strike, gain: 0.95, hold: 1.8, fade: 1.0, rate: 0.6 },
  { name: 'rumble', at: T0.strike + 0.01, gain: 1.0, hold: 3.0, fade: 1.5, rate: 0.7 },
  { name: 'leaves', at: T0.strike + 0.15, gain: 0.95, hold: 5.0, fade: 1.5 },
  { name: 'leaves', at: T0.gather[0] - 0.8, gain: 0.6, hold: 3.4, fade: 1.0, rate: 0.85 },
  { name: 'rumble', at: T0.gather[0] - 0.5, gain: 0.45, hold: T0.reveal - T0.gather[0] + 0.5, fade: 0.8 },
  { name: 'roar', at: T0.roar - 0.15, gain: 1.0, hold: 2.4, fade: 1.0, rate: 0.8 },
  { name: 'leaves', at: T0.jump - 0.05, gain: 0.7, hold: 1.5, fade: 0.6, rate: 1.1 },
  { name: 'grind', at: T0.land, gain: 1.0, hold: 1.2, fade: 0.8, rate: 0.55 },
  { name: 'rumble', at: T0.land + 0.01, gain: 0.9, hold: 2.0, fade: 1.2, rate: 0.6 },
  { name: 'growl', at: T0.rise + 0.7, gain: 0.65, hold: 3.0, fade: 0.8, rate: 0.85 },
];

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const smoother = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
const mix = (a, b, t) => a + (b - a) * t;
const rateAt = (t) => {
  const R = REBIRTH.ramp;
  if (t <= R[0][0]) return R[0][1];
  for (let i = 1; i < R.length; i++) if (t < R[i][0]) { const [a, ra] = R[i - 1], [b, rb] = R[i]; return mix(ra, rb, (t - a) / (b - a)); }
  return R[R.length - 1][1];
};
const STYLE = `
  #rebirth { position: fixed; inset: 0; pointer-events: none; z-index: 21; display: none; }
  #rebirth .vig { position: absolute; inset: 0; opacity: 0; background: radial-gradient(ellipse at 50% 50%, #0000 52%, #000a 100%); }
  #rebirth .bar { position: absolute; left: 0; right: 0; height: 0; background: #000; }
  #rebirth .bar.top { top: 0; } #rebirth .bar.bot { bottom: 0; }
  #rebirth .flash { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 45%, #fffef6 0%, #fff3c8 55%, #ffd98a 100%); opacity: 0; }
  #rebirth .title { position: absolute; left: calc(6vw + env(safe-area-inset-left)); bottom: calc(11vh + 4vh); text-align: left; color: #fff7e4; opacity: 0;
    text-shadow: 0 0 26px #ffb43acc, 0 2px 14px #000d, 0 0 2px #000; font-family: system-ui, sans-serif; white-space: nowrap; }
  #rebirth .title b { display: block; font: 800 clamp(36px, 9vmin, 76px) system-ui, sans-serif; letter-spacing: .08em; }
  #rebirth .title small { display: inline-block; margin-top: 6px; padding-top: 7px; border-top: 1px solid #ffe2a8cc; font: 500 clamp(13px, 2.7vmin, 19px) system-ui, sans-serif; letter-spacing: .2em; opacity: .92; }
  #rebirth .skip { position: absolute; right: calc(14px + env(safe-area-inset-right)); bottom: calc(11vh + 10px); pointer-events: auto; opacity: 0;
    border: 1px solid #ffffff55; border-radius: 999px; padding: 7px 14px; background: #0008; color: #fff; font: 600 13px system-ui, sans-serif; }
`;

export function createSerpentRebirth({ model, form, bossCam, world, scene, camera, player, heightAt, fog, sun, sounds = null }) {
  const R = REBIRTH, t = R.t;
  // ---- where things are: her mark, the arch's top where the giant is built, where it lands
  const level = world.level;
  const mark = new THREE.Vector3(R.mark[0], level.standAt(R.mark[0], R.mark[1], 2), R.mark[1]);
  const archY0 = level.standAt(R.arch[0], R.arch[1], 25);
  // the arch's top round where the giant stands, read off the room's own floor once (every 0.5 m), for its feet and its
  // leaves; everywhere else the meadow's floor
  const AG = { x0: R.arch[0] - 6, z0: R.arch[1] - 9, n: 25, m: 37, d: 0.5 };
  const archH = new Float32Array(AG.n * AG.m);
  for (let i = 0; i < AG.n; i++) for (let j = 0; j < AG.m; j++) {
    const y = level.standAt(AG.x0 + i * AG.d, AG.z0 + j * AG.d, archY0 + 3);
    archH[i * AG.m + j] = y > archY0 - 2.5 ? y : NaN;
  }
  const groundAt = (x, z) => {
    const fx = (x - AG.x0) / AG.d, fz = (z - AG.z0) / AG.d, i = Math.floor(fx), j = Math.floor(fz);
    if (i >= 0 && j >= 0 && i < AG.n - 1 && j < AG.m - 1) {
      const a = archH[i * AG.m + j], b = archH[(i + 1) * AG.m + j], c = archH[i * AG.m + j + 1], d = archH[(i + 1) * AG.m + j + 1];
      if (a === a && b === b && c === c && d === d) { const u = fx - i, v = fz - j; return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v; }
    }
    return heightAt(x, z);
  };
  const A = new THREE.Vector3(R.arch[0], groundAt(R.arch[0], R.arch[1]), R.arch[1]);          // (its feet)
  const L = new THREE.Vector3(R.land[0], heightAt(R.land[0], R.land[1]), R.land[1]);
  const yawTo = (from, x, z) => Math.atan2(x - from.x, z - from.z);
  const spotA = { x: A.x, z: A.z, yaw: yawTo(A, mark.x, mark.z) }, spotL = { x: L.x, z: L.z, yaw: yawTo(L, mark.x, mark.z) };
  const chestY = 3.85 * R.scale, headY = 5.24 * R.scale;                                    // (its heart and eyes over its feet)
  const Ac = A.clone(); Ac.y += chestY;

  // ---- the giant: the leaf swarm's own, bigger, on the arch's top and then the meadow; hidden until its leaves burst
  // out of the serpent
  const giant = createLeafSwarm({ count: R.count, seed: 11, form: 'giant', palette: 'green', heightAt: groundAt, formOpts: { scale: R.scale }, fog });
  giant.setSun(sun);
  giant.heart(false);                                               // (its heart is the core: boss-core.js)
  giant.object.traverse((o) => { for (const m of [].concat(o.material || [])) { m.userData = m.userData || {}; m.userData.noCave = true; } });
  giant.object.visible = false;
  scene.add(giant.object);
  giant.form.enter(spotL);
  const core = createBossCore();
  scene.add(core.object);
  core.object.visible = false;
  const fx = createRebirthFx({ fog: fog ? { colour: fog.colour, density: fog.density } : null });
  scene.add(fx.object);

  // ---- the hall's own light while the scene lights it (rebirth.light): the sprite's one moving light laid at the bolt,
  // the blast, the core, the landing; and all the hall's baked light lifted a moment as the bolt strikes and it lands
  const lights = [world.light, ...[...world.rooms.values()].map((r) => r.room.light)].filter(Boolean);
  const sprCol0 = lights.map((l) => l.uniforms.uSprCol.value.clone());
  const room = world.rooms.get('meadow').room;
  const scaleU = [room.rock && room.rock.material.uniforms.uScale, room.water && room.water.uniforms.uScale, room.grass && room.grass.uniforms.uScale,
    room.flowers && room.flowers.uniforms.uScale, room.light.uniforms.uCaveScale, world.light && world.light.uniforms.uCaveScale].filter(Boolean);
  const scale0 = scaleU.map((u) => u.value);
  const hall = { at: new THREE.Vector3(), reach: 0, power: 0, col: new THREE.Vector3(1.0, 0.74, 0.34), lift: 1, was: false };

  // ---- the screen: a darkening at its edges, bars, a flash, its name, ข้าม
  if (!document.getElementById('rebirthStyle')) { const st = document.createElement('style'); st.id = 'rebirthStyle'; st.textContent = STYLE; document.head.append(st); }
  const el = document.createElement('div'); el.id = 'rebirth';
  el.innerHTML = `<div class="vig"></div><div class="flash"></div><div class="bar top"></div><div class="bar bot"></div><div class="title"><b></b><small></small></div><button class="skip" type="button">ข้าม ▸▸</button>`;
  document.body.append(el);
  const bars = el.querySelectorAll('.bar'), flashEl = el.querySelector('.flash'), vigEl = el.querySelector('.vig'), titleEl = el.querySelector('.title'), skipEl = el.querySelector('.skip');
  titleEl.querySelector('b').textContent = R.name; titleEl.querySelector('small').textContent = R.title;
  skipEl.addEventListener('click', (e) => { e.stopPropagation(); api.skip(); });
  // her hands held while it runs (the stick let go, her keys not heard)
  const swallow = (e) => { if (sc) e.stopImmediatePropagation(); };
  addEventListener('keydown', swallow, true); addEventListener('keyup', swallow, true);

  // ---- state
  let sc = null;                    // its scene: { T, ... }
  let done = false;                 // the giant stands there
  let barK = 0, nameK = 0, flash = 0, vig = 0, trauma = 0, shakeT = 0, fight = false, fov0 = camera.fov;
  const from = form.dims.L0 - 4.1;  // m from its tail: its throat, where its heart is and where it bursts from
  const eyes = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), X = new THREE.Vector3(), ctrl = new THREE.Vector3();
  const right = new THREE.Vector3(), upV = new THREE.Vector3();
  const storm = { eye: new THREE.Vector3(), radius: 5.5, flare: 0.7, height: 7, spin: 12, pull: 0, after: R.free, bands: 3, phase: 0, omega: 2, twist: 2.4, spread: 0.5 };
  const flags = { serpentShown: true, serpentRate: 1, headGone: false };
  const ventAt = [[1.6, 4.5, 0.2], [-1.5, 4.6, 0.1], [0.4, 4.9, -0.6], [-0.6, 3.6, -0.7], [2.1, 2.9, 0.3], [-2.0, 3.0, 0.4]];   // (its own measure: where mist rises off it)

  // where a point of its own measure is in the world now (about its middle, turned as it faces): for its mist
  const onGiant = (p, out) => {
    const f = giant.form, yaw = f.heading, s = R.scale, c = Math.cos(yaw), si = Math.sin(yaw), pl = f.place;
    const base = f.core.y - chestY;
    return out.set(pl.x + (p[0] * c + p[2] * si) * s, base + p[1] * s, pl.z + (-p[0] * si + p[2] * c) * s);
  };
  const giantHead = (out) => { const E = giant.form.eyes; return out.copy(E[0].at).add(E[1].at).multiplyScalar(0.5); };

  // ---- the camera: shot by shot, each a smooth move of its own (where it stands, where it looks, its lens, how far it
  // is turned), cut between; eased a little within a shot (what it follows does not jitter it); the picture shaken
  // (trauma: shaken by its square, smooth noise, a little turned) and breathing a little, as a camera held by hand
  const cam = { p: new THREE.Vector3(), t: new THREE.Vector3(), fov: 50, roll: 0 };
  const pS = new THREE.Vector3(), tS = new THREE.Vector3(), vP = new THREE.Vector3(), vT = new THREE.Vector3();
  const gPrev = new THREE.Vector3(), gVel = new THREE.Vector3();    // (its heart's way, m a second of the scene's: the camera leads it in the air)
  let shotNow = '';
  const ease = (p, to, a, dt, v) => { v.addScaledVector(tmp2.subVectors(to, p), a * a * dt).multiplyScalar(Math.max(0, 1 - 2 * a * dt)); p.addScaledVector(v, dt); };
  // (the same in steps of 1/240 s: it then trails what it follows by 2/a s at any frame rate; in one step a frame it trails
  // by much more, and by more the fewer frames a second: 0.56 s at 30 for a of 9, 0.32 at 60)
  const easeFine = (p, to, a, dt, v) => { const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n; for (let i = 0; i < n; i++) ease(p, to, a, h, v); };
  const flatDir = (ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
  const tall = () => camera.aspect < 1;                             // (the phone upright: a wider lens, a little further back)
  const SHOTS = [['omen', 0], ['eye', t.eye], ['strike', t.wide], ['comet', t.cometShot], ['forming', t.formShot], ['roar', t.faceShot], ['impact', t.leapShot]];
  const shotOf = (T) => { let s = SHOTS[0]; for (const x of SHOTS) if (T >= x[1]) s = x; return s; };
  function shotAt(name, T, o) {
    const back = tall() ? 1.18 : 1;
    o.roll = 0;
    if (name === 'omen') {
      // 1: low behind her, pushing in and rising, the serpent rearing over her
      const u = smoother(0, t.eye, T), H = form.head, [dx, dz] = flatDir(mark.x, mark.z, sc.head0.x, sc.head0.z), sx = -dz, sz = dx;
      const d = mix(8.2, 5.6, u) * back, side = -mix(2.0, 1.4, u);
      o.p.set(mark.x - dx * d + sx * side, mark.y + mix(0.7, 1.35, u), mark.z - dz * d + sz * side);
      o.t.set(mix(mark.x, H.x, 0.75), mix(mark.y + 1.4, H.y, 0.8) + 2.6, mix(mark.z, H.z, 0.75));
      o.fov = mix(54, 47, u);
    } else if (name === 'eye') {
      // 2: close on its head from below its jaw, turned a little, pushing in
      const u = smoother(t.eye, t.wide, T), H = form.head, [dx, dz] = flatDir(H.x, H.z, mark.x, mark.z);
      const a = 0.62, cx = dx * Math.cos(a) - dz * Math.sin(a), cz = dx * Math.sin(a) + dz * Math.cos(a), d = mix(10.5, 8.6, u);
      o.p.set(H.x + cx * d, H.y - mix(2.6, 2.1, u), H.z + cz * d);
      o.t.set(H.x, H.y + 0.35, H.z);
      o.fov = mix(31, 28, u); o.roll = 0.09;
    } else if (name === 'strike') {
      // 3: wide and low across the hall from its west, the dome over it; a slow push
      const u = smoother(t.wide, t.cometShot, T);
      o.p.set(mix(101, 103.5, u), 4.2, mix(-13.5, -12.8, u));
      o.t.set(X.x - 2, mix(19, 18, u), X.z - 3);
      o.fov = 60;
    } else if (name === 'comet') {
      // 4: low on the meadow south of it, turning to follow its core up onto the arch
      const u = smoother(t.cometShot, t.formShot, T);
      o.p.set(mix(133.5, 135.5, u), mix(2.3, 3.0, u), mix(-31, -30, u));
      o.t.copy(core.at); o.t.y += 1.0;
      o.fov = 55;
    } else if (name === 'forming') {
      // 5: in the air west of the arch, under the upper arch's leg, a little below its feet, looking up at it as it is
      // built (the arch's edge across the foot of the picture), going round it a little and in
      const u = smoother(t.formShot, t.faceShot, T);
      o.p.set(mix(A.x - 17.2, A.x - 15.0, u), mix(A.y - 4.8, A.y - 2.2, u), mix(A.z - 4.0, A.z - 1.6, u));
      o.t.set(A.x - 1, A.y + mix(6.0, 8.2, u), A.z + 0.2);
      o.fov = mix(50, 47, u);
    } else if (name === 'roar') {
      // 6: in the air before it, well below its head (the upper arch's edge across a corner of the picture): a long
      // lens on its face as its eyes take fire, creeping in; snapped wide as it roars, its arms flung out to the
      // picture's edges
      const w = smoother(t.faceShot, t.leapShot, T), wide = smoother(t.roar - 0.06, t.roar + 0.22, T);
      o.p.set(mix(A.x - 11.0, A.x - 11.8, w), mix(A.y - 5.8, A.y - 5.2, w), mix(A.z + 8.7, A.z + 9.0, w));
      giantHead(o.t); o.t.y -= mix(0.45, 1.3, wide);
      o.fov = mix(mix(21, 18, smoother(t.faceShot, t.roar, T)), 50, wide) * (tall() ? 1.25 : 1);
      o.roll = -0.05 * smooth(t.roar - 0.05, t.roar + 0.4, T);
    } else {
      // 8: low behind her, one shot: it crouches far up on the arch, leaps, falls toward her and lands before her; it
      // rises; the camera eased into the fight's. It looks between her and the giant, following it as it falls (eased:
      // the giant drops a little ahead of it), up at its head as it rises
      const [dx, dz] = flatDir(mark.x, mark.z, L.x, L.z), sx = -dz, sz = dx;
      const w = smoother(t.leapShot, t.end, T), d = mix(6.0, 8.0, w) * back;
      o.p.set(mark.x - dx * d - sx * 1.3, mark.y + mix(0.85, 1.25, w), mark.z - dz * d - sz * 1.3);
      const g = giant.form.core, after = smoother(t.land + 0.1, t.land + 1.4, T), up = smooth(t.land + 0.6, t.stand, T);
      // (on it while it is up there and in the air, a little ahead of it along its way while it flies: eased as the
      // camera is, it would trail it, and it fell out of the foot of the picture as it came down faster and faster;
      // then between her and it, its head rising)
      const air = LEAD * smooth(t.jump, t.jump + 0.15, T) * (1 - smooth(t.land - 0.1, t.land, T));
      tmp2.copy(g).addScaledVector(gVel, air);
      const mid = mix(0.5, -0.5, smooth(t.jump, t.jump + 0.5, T));    // (on the arch its head and shoulders; in the air the middle of it)
      o.t.set(mix(tmp2.x, mix(mark.x, L.x, 0.78), after), mix(tmp2.y + mid, mix(mark.y + 1.2, g.y, 0.62) + 2.4 * up, after), mix(tmp2.z, mix(mark.z, L.z, 0.78), after));
      // (a long lens on it up there; a little wider as it goes up; then one lens all the way down, so it comes at her,
      // growing in the picture faster and faster as it falls: a lens widened as it fell held it the same size, and it hung
      // there; it slams down still big in the picture, and only then, as its dust spreads in the slow motion after it, the
      // lens eases wide to take her in with it)
      o.fov = mix(mix(UP_LENS, FALL_LENS, smoother(t.jump - 0.05, t.jump + 0.6, T)), 50, smoother(t.land + 0.05, t.land + 1.3, T));
    }
    // (the phone upright: its lens wider, as the game's own is: 70 against 55)
    if (tall() && name !== 'roar') o.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(o.fov) / 2) * 1.32));
  }

  // ---- what happens when (on the scene's own clock), each once
  const ev = (at, fn) => ({ at, fn });
  let events = [], nextEv = 0, skin = null, burstPuffs = [];
  function plan() {
    events = [
      ev(t.rear, () => { if (form.busy) form.stop(); form.attack('charge'); }),
      ev(t.strike, strike),
      ev(t.strike + 0.06, () => { const top = tmp.set(X.x - 4, ceilAt(X) - 1, X.z + 3); fx.bolt(top, X, { life: 0.4, width: 1.2, branches: 3 }); }),
      ev(t.strike + 0.32, () => { fx.cloud(tmp.set(X.x, heightAt(X.x, X.z) + 0.8, X.z), { count: 16, flat: 0.92, up: 0.03, speed: 20, size: 5, colour: REBIRTH_FX.dust, alpha: 0.45, life: 3.6, drag: 1.7, rise: 0.25 }); }),
      ev(t.enter, () => { giant.form.enter(spotA, 'rebirth', giantTimes()); }),     // (its frame laid on the arch as it bursts, waiting for its leaves)
      ev(t.gather[0], () => { giant.gather(t.gather[1]); fx.crackle(() => core.at, { radius: 4.8, life: 3.2, rate: 9, width: 0.12 }); }),
      ev(t.reveal, reveal),
      ev(t.ignite, ignite),
      ev(t.roar, roar),
      ev(t.jump, () => { fx.cloud(tmp.set(A.x, A.y + 0.8, A.z), { count: 10, flat: 0.85, up: 0.06, speed: 11, size: 4, alpha: 0.5, life: 2.6, drag: 1.6, rise: 0.3 }); trauma = Math.max(trauma, 0.35); }),
      ev(t.leapShot, () => { player.teleport(mark.x, mark.z, Math.atan2(L.x - mark.x, L.z - mark.z), mark.y); }),
      ev(t.land, land),
    ];
    // (in time order: they are run in this order as the clock passes each, so one listed out of order waits for the one
    // before it: the giant entered at the bolt's +0.32 s, not with the bolt, and its own clock behind the scene's by that
    // much all the way, so it landed a third of a second after its landing's flash and hit-stop, still up in the air;
    // what she liked of that is said in t.lag now)
    events.sort((a, b) => a.at - b.at);
    nextEv = 0;
  }
  const giantTimes = () => ({
    reveal: t.reveal + t.lag - t.enter, look: t.look + t.lag - t.enter, roar: t.roar + t.lag - t.enter, crouch: t.crouch - t.enter, jump: t.jump - t.enter,
    land: t.land - t.enter, rise: t.rise - t.enter, stand: t.stand - t.enter,
    // where it lands, in its own world (the scaled giant lives `scale` times smaller about where it comes up)
    at: [A.x + (L.x - A.x) / R.scale, A.z + (L.z - A.z) / R.scale],
  });
  const ceilAt = (p) => (level.ceilAt ? Math.min(p.y + 40, level.ceilAt(p.x, p.z, p.y + 2)) : p.y + 30);

  // 3: the bolt, and it bursts
  function strike() {
    model.rebirth.throat(X);
    const top = tmp.set(X.x + 2.5, ceilAt(X) - 0.5, X.z - 1.5);
    fx.bolt(top, X, { life: 0.55, width: 2.4, branches: 7 });
    fx.glow(top, { size: 12, life: 0.45, grow: 0.3, power: 1.1 });
    fx.glow(X, { size: 36, life: 1.5, grow: 0.5, power: 1.5 });
    fx.glint(X, { size: 7, life: 0.7, stretch: 10, power: 1.3 });
    fx.cloud(X, { count: 28, speed: 20, size: 7.5, life: 5.5, glow: 1.3, glowFade: 1.6, alpha: 0.6, drag: 1.7, rise: 0.6, grow: 1.8 });
    fx.cloud(X, { count: 10, speed: 6, size: 9, life: 6, glow: 1.6, glowFade: 2.2, alpha: 0.5, drag: 1.2, rise: 0.9, grow: 1.4 });
    fx.sparks(X, { count: 90, speed: 24, life: 1.7, size: 0.22, gravity: 6, drag: 1.4 });
    fx.crackle(() => core.at, { radius: 3.2, life: 2.4, rate: 24, width: 0.14 });
    flash = 1; trauma = 1; hall.lift = 3.2;
    hall.at.copy(X); hall.reach = 48; hall.power = 3.2;
    // its body gone into leaves as the burst runs back along it, each flung out of its skin (and out from its throat,
    // its head's)
    skin = model.rebirth.skin(R.count, Math.random);
    const N = R.count, at = new Float32Array(N), V = new Float32Array(N * 3);
    burstPuffs = [];
    for (let i = 0; i < N; i++) {
      const i3 = i * 3, d = Math.abs(skin.X[i] - from);
      at[i] = d / R.burst + Math.random() * 0.05;
      const nx = skin.N[i3], ny = skin.N[i3 + 1], nz = skin.N[i3 + 2], head = skin.X[i] > form.dims.L0 - 6.4;
      const out = head ? 10 + 8 * Math.random() : 6 + 7 * Math.random();
      let rx = 0, ry = 0, rz = 0;
      if (head) { rx = skin.P[i3] - X.x; ry = skin.P[i3 + 1] - X.y; rz = skin.P[i3 + 2] - X.z; const l = Math.hypot(rx, ry, rz) || 1; rx /= l; ry /= l; rz /= l; }
      V[i3] = nx * out + rx * 5 + (Math.random() - 0.5) * 3;
      V[i3 + 1] = ny * out + ry * 5 + 2 + Math.random() * 3;
      V[i3 + 2] = nz * out + rz * 5 + (Math.random() - 0.5) * 3;
      if (i % 120 === 7) burstPuffs.push({ at: at[i], p: new THREE.Vector3(skin.P[i3], skin.P[i3 + 1], skin.P[i3 + 2]), v: new THREE.Vector3(V[i3], V[i3 + 1], V[i3 + 2]).multiplyScalar(0.3) });
    }
    burstPuffs.sort((a, b) => a.at - b.at);
    sc.burstAt = 0;
    giant.object.visible = true;
    giant.scatter(skin.P, V, at);
    giant.storm(storm);
    storm.eye.copy(X); storm.pull = 0;
    core.at.copy(X); core.show = 0.001; core.glow = 3.4; core.shafts = 0;
    flags.serpentRate = 0;
    // (the comet's arc: up out of the burst, over, and down onto the arch)
    ctrl.copy(X).add(Ac).multiplyScalar(0.5); ctrl.y = Math.max(X.y, Ac.y) + 7;
  }
  // 6: the mist torn off it
  function reveal() {
    fx.blow(A, { radius: 9, speed: 11, up: 2.5, life: 1.1 });
    fx.glow(core.at, { size: 12, life: 0.8, power: 1.0 });
    trauma = Math.max(trauma, 0.25);
  }
  // its eyes take fire
  function ignite() {
    const E = giant.form.eyes;
    for (let i = 0; i < 2; i++) fx.glint(E[i].at, { size: 1.5, life: 0.8, stretch: 6, power: 1.0, follow: () => giant.form.eyes[i].at });
    sc.ignite = 0;
  }
  // 7: the roar
  function roar() {
    trauma = Math.max(trauma, 0.9);
    fx.cloud(giant.form.core, { count: 12, speed: 9, size: 4.2, glow: 0.5, life: 2.6, alpha: 0.5, drag: 1.6, rise: 0.8 });
    hall.at.copy(giant.form.core); hall.reach = 26; hall.power = 1.6;
  }
  // 9: it lands
  function land() {
    flash = Math.max(flash, 0.65); trauma = 1; hall.lift = 1.6;
    const g = tmp.set(L.x, L.y, L.z);
    hall.at.set(L.x, L.y + 3, L.z); hall.reach = 30; hall.power = 2.4;
    fx.glow(tmp2.set(L.x, L.y + 1.6, L.z), { size: 16, life: 0.8, power: 1.2 });
    fx.cloud(tmp2.set(L.x, L.y + 0.6, L.z), { count: 30, flat: 0.93, up: 0.04, speed: 22, size: 5.5, colour: REBIRTH_FX.dust, alpha: 0.7, life: 4, drag: 2.0, rise: 0.25 });
    fx.cloud(tmp2.set(L.x, L.y + 1.5, L.z), { count: 12, speed: 6, up: 0.7, size: 7, colour: [0.66, 0.72, 0.6], alpha: 0.55, life: 4.5, drag: 1.0, rise: 0.6, glow: 0.15 });
    fx.sparks(g, { count: 60, speed: 14, up: 0.9, life: 1.4, size: 0.16, gravity: 9 });
  }

  // ---- begin, end
  function begin() {
    done = false;
    reset(false);
    sc = { T: 0, head0: form.head.clone(), ignite: -1, burstAt: 0, ventT: 0, steamT: 0, trailT: 0 };
    skin = null; burstPuffs = [];
    shotNow = ''; plan(); fov0 = camera.fov;
    if (form.asleep || form.state !== 'idle') form.skip();
    if (form.busy) form.stop();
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
    camera.fov = fov0; camera.updateProjectionMatrix();
    bossCam.start(camera.position.clone(), tmp.copy(camera.position).add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(20)));
    fight = true;
  }
  // the serpent as it was (whole, awake), the giant gone; or (all false) only what the scene changes undone
  function reset(all = true) {
    model.rebirth.whole();
    flags.serpentShown = true; flags.serpentRate = 1; flags.headGone = false;
    giant.object.visible = false; giant.eyeGain = 1; core.show = 0; core.shafts = 0; core.halo = 0; core.object.visible = false; giant.coreLight(null);
    fx.clear(); hall.power = 0; hall.lift = 1;
    if (all) { done = false; fight = false; if (form.busy) form.stop(); }        // (its charge, held as it burst, let go)
  }
  // the giant there at once, where it lands (the scene cut short)
  function stand() {
    flags.serpentShown = false; flags.serpentRate = 1; flags.headGone = true;
    model.rebirth.burst(1e3, from, 1);
    giant.object.visible = true; giant.eyeGain = 1.2;
    giant.reset('giant', spotL);
    core.show = 1; core.glow = 0.9; core.shafts = 0; core.halo = 0.35;
    fx.clear(); hall.power = 0; hall.lift = 1;
    done = true;
  }

  // ---- the scene, frame by frame (dt: the game's; s: the scene's own, slowed)
  function step(dt) {
    const rate = rateAt(sc.T), s = dt * rate;
    sc.T += s;
    const T = sc.T;
    if (sounds) sounds.at(T);
    while (nextEv < events.length && T >= events[nextEv].at) events[nextEv++].fn();
    // 1: it rears and strains, light breaking out of it along seams from its throat back to its tail; its own clock
    // slowing as it strains
    if (T < t.strike) {
      model.rebirth.throat(X);                                     // (where the bolt will strike: its throat, as it rears)
      const k = smooth(0.5, t.strike - 0.25, T), reach = (form.dims.L0 + 8) * smooth(0.7, t.strike - 0.4, T);
      model.rebirth.crack(k, from, reach);
      flags.serpentRate = mix(1, 0.3, smooth(t.slow[0], t.slow[1], T));
      trauma = Math.max(trauma, 0.28 * smooth(1.2, t.strike, T));
      vig = Math.max(vig, 0.6 * smooth(0.4, 2.5, T));
    }
    if (T >= t.strike && skin) {
      const tb = T - t.strike;
      // its body gone into leaves as the burst runs back along it; its head into its throat at once; mist out of it
      // where the burst is
      model.rebirth.burst(tb * R.burst + 0.01, from, smooth(0, 0.14, tb));
      flags.headGone = tb > 0.05;
      if (tb * R.burst > from + 3) flags.serpentShown = false;
      while (sc.burstAt < burstPuffs.length && tb >= burstPuffs[sc.burstAt].at) {
        const q = burstPuffs[sc.burstAt++];
        fx.puff(q.p, q.v, { size: 3.2 + Math.random() * 2, life: 3 + Math.random() * 1.5, glow: 0.9, glowFade: 1.0, alpha: 0.5, drag: 1.5, rise: 0.5 });
      }
      // its core: out of a point, flaring, then on up onto the arch as a comet, then into the giant's chest
      core.show = Math.min(1, core.show + s / 0.3);
      const fly = smoother(t.comet[0], t.comet[1], T), q = 1 - fly;
      const chest = giant.form.core, into = smooth(t.gather[0] + 0.3, t.gather[0] + t.gather[1] + 0.2, T);
      tmp.set(q * q * X.x + 2 * q * fly * ctrl.x + fly * fly * Ac.x, q * q * X.y + 2 * q * fly * ctrl.y + fly * fly * Ac.y, q * q * X.z + 2 * q * fly * ctrl.z + fly * fly * Ac.z);
      if (T >= t.enter) tmp.lerp(chest, into);
      core.at.copy(tmp);
      core.glow = (mix(3.4, 1.35, smooth(0, 1.1, tb)) + 0.15 * Math.sin(T * 7)) * (1 + 0.6 * Math.sin(Math.PI * fly));
      storm.eye.copy(tmp);
      if (fly > 0 && fly < 1) {
        sc.trailT -= s;
        while (sc.trailT <= 0) { sc.trailT += 1 / 9; fx.puff(core.at, tmp2.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2), { size: 2.4 + Math.random(), life: 1.4, glow: 1.0, glowFade: 0.6, alpha: 0.28, grow: 2.4, drag: 2, rise: 0.4 }); fx.sparks(core.at, { count: 5, speed: 4, life: 0.9, size: 0.14, gravity: 2 }); }
      }
      // the storm round it: flung out freely at first, then drawn in, tightening and quickening on the arch
      storm.pull = smooth(t.pull[0], t.pull[1], T);
      storm.radius = mix(5.5, 3.8, smooth(t.comet[0], t.comet[1] + 0.3, T)) * mix(1, 0.85, smooth(t.gather[0], t.gather[0] + t.gather[1], T));
      storm.height = mix(7.5, 6.8, smooth(t.comet[0], t.comet[1], T)) * mix(1, 0.8, smooth(t.gather[0], t.gather[0] + t.gather[1], T));
      storm.spin = mix(11, 17, smooth(t.comet[1] - 0.5, t.gather[0], T));
      storm.omega = storm.spin / (storm.radius * (1 + storm.flare * 0.5) * 0.8);
      storm.phase += s * storm.omega;
      core.shafts = smooth(t.strike + 0.3, t.comet[0], T) * (1 - 0.75 * smooth(t.gather[0] + 0.6, t.reveal, T));
      core.halo = smooth(t.strike + 0.4, t.comet[0], T) * (1 - 0.65 * smooth(t.gather[0] + 0.6, t.reveal, T));
      giant.coreLight(core.at, mix(1.0, 0.85, into), mix(5.5, 4.2, into));
      // the hall lit by it: the blast fading, then its core wherever it goes
      if (T < t.roar) { hall.at.copy(core.at); hall.reach = mix(hall.reach, 16 + 4 * Math.sin(Math.PI * fly), Math.min(1, s * 2)); hall.power = mix(hall.power, 1.0 + 0.5 * Math.sin(Math.PI * fly), Math.min(1, s * 1.5)); }
    }
    // 5: mist wound round it as it is built on the arch
    if (T >= t.comet[1] - 0.4 && T < t.reveal) {
      sc.steamT -= s;
      while (sc.steamT <= 0) {
        sc.steamT += 1 / 10;
        const a = Math.random() * Math.PI * 2, r = 2.5 + Math.random() * 3.5, y = 0.4 + Math.random() * 11;
        tmp.set(A.x + Math.cos(a) * r, A.y + y, A.z + Math.sin(a) * r);
        tmp2.set(-Math.sin(a) * 2.2, 0.4, Math.cos(a) * 2.2);
        const near = 1 - Math.min(1, Math.abs(y - chestY) / 6);
        fx.puff(tmp, tmp2, { size: 4 + Math.random() * 3, life: 3.4, glow: 0.35 + 0.6 * near, glowFade: 3, alpha: 0.42, drag: 0.8, rise: 0.25, grow: 0.7, swirl: { at: A, spin: 2.0, pull: 0.35 } });
      }
    }
    // its eyes: dark until they take fire, flaring, then burning
    if (T >= t.strike) giant.eyeGain = sc.ignite < 0 ? 0 : (sc.ignite += s, mix(2.1, 1.25, smooth(0.1, 0.9, sc.ignite)) * smooth(0, 0.06, sc.ignite));
    // mist rising off it once it stands, more as it moves
    if (T >= t.reveal) {
      sc.ventT -= s * (T > t.jump - 0.1 && T < t.land + 0.6 ? 0 : 1);
      while (sc.ventT <= 0) {
        sc.ventT += 1 / 4;
        const p = ventAt[Math.floor(Math.random() * ventAt.length)];
        onGiant(p, tmp);
        fx.puff(tmp, tmp2.set((Math.random() - 0.5) * 0.8, 1.2, (Math.random() - 0.5) * 0.8), { size: 2.0 + Math.random() * 1.4, life: 2.0, glow: 0.2, glowFade: 1, alpha: 0.22, drag: 1, rise: 0.8, grow: 2.2 });
      }
      // (once it has landed: its light on the hall fading to its chest's)
      if (T >= t.land) { hall.power = mix(hall.power, 0.6, Math.min(1, s * 1.2)); hall.reach = mix(hall.reach, 12, Math.min(1, s * 1.2)); hall.at.copy(giant.form.core); }
    }
    hall.lift = mix(hall.lift, 1, Math.min(1, s * 3.5));
    vig = T < t.strike ? vig : Math.max(0.35 * smooth(t.formShot, t.reveal, T) * (1 - smooth(t.faceShot, t.roar + 0.3, T)), vig - dt * 1.5);
    // the camera
    const [name] = shotOf(T);
    shotAt(name, T, cam);
    if (name !== shotNow) { pS.copy(cam.p); tS.copy(cam.t); vP.set(0, 0, 0); vT.set(0, 0, 0); shotNow = name; }      // (a cut)
    else { ease(pS, cam.p, 7, dt, vP); if (name === 'impact') easeFine(tS, cam.t, AIM, dt, vT); else ease(tS, cam.t, name === 'comet' ? 4.2 : 7, dt, vT); }
    camera.position.copy(pS);
    camera.up.set(0, 1, 0);
    camera.lookAt(tS);
    // shaken (its square: a small shake hardly shows, a great one does) and breathing
    shakeT += dt;
    const k = trauma * trauma, c = shakeT;
    tmp.set(0.32 * k * (Math.sin(c * 31) + 0.6 * Math.sin(c * 57 + 1.3)) + 0.025 * Math.sin(c * 1.1), 0.32 * k * (Math.sin(c * 37 + 2) + 0.6 * Math.sin(c * 71 + 0.4)) + 0.02 * Math.sin(c * 0.8 + 1), 0);
    right.set(1, 0, 0).applyQuaternion(camera.quaternion); upV.set(0, 1, 0).applyQuaternion(camera.quaternion);
    camera.position.addScaledVector(right, tmp.x).addScaledVector(upV, tmp.y);
    camera.rotateZ(cam.roll + 0.035 * k * Math.sin(c * 23 + 0.7));
    camera.fov = cam.fov; camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    trauma = Math.max(0, trauma - dt * 1.1);
    if (T >= t.end) { done = true; finish(false); }
  }
  // the bars, the flash, the darkening, its name, eased on the game's own clock
  function screen(dt) {
    barK = clamp(barK + (sc ? dt : -dt) / 0.8, 0, 1);
    const T = sc ? sc.T : 0, nameOn = sc && T >= t.name[0] && T < t.name[1];
    nameK = clamp(nameK + (nameOn ? dt / 0.8 : -dt / 0.6), 0, 1);
    flash = Math.max(0, flash - dt / 0.55);
    if (!sc) vig = Math.max(0, vig - dt);
    const b = smooth(0, 1, barK) * 11;
    bars.forEach((x) => { x.style.height = b.toFixed(2) + 'vh'; });
    flashEl.style.opacity = (0.95 * flash * flash).toFixed(3);
    vigEl.style.opacity = clamp(vig, 0, 1).toFixed(3);
    skipEl.style.opacity = (smooth(0, 1, barK) * 0.85 * (sc ? 1 : 0)).toFixed(2);
    const n = smooth(0, 1, nameK);
    titleEl.style.opacity = n.toFixed(3);
    titleEl.style.transform = `translateY(${(10 * (1 - n)).toFixed(1)}px)`;
    titleEl.querySelector('b').style.letterSpacing = `${(0.08 + 0.12 * (1 - n)).toFixed(3)}em`;
    el.style.display = barK > 0 || nameK > 0 || flash > 0 || vig > 0 ? 'block' : 'none';
  }

  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'serpentMove'; btn.id = 'rebirthBtn'; btn.textContent = '🍃 เปลี่ยนร่าง';
  btn.setAttribute('aria-label', 'งูใบไม้เปลี่ยนร่างเป็นยักษ์ใบไม้');
  let playAt = -1;

  const api = {
    giant, core, fx, btn,
    get serpentShown() { return flags.serpentShown; }, get serpentRate() { return flags.serpentRate; }, get headGone() { return flags.headGone; },
    get frozen() { return flags.serpentRate === 0; },
    get active() { return !!sc; }, get done() { return done; }, get scene() { return sc; },
    play() {
      if (sc) return;
      reset(true);
      if (form.asleep || form.state !== 'idle') form.skip();
      player.teleport(mark.x, mark.z, Math.atan2(form.head.x - mark.x, form.head.z - mark.z), mark.y);
      playAt = 0.5;                                                // (a moment for her to be still and it to look at her)
    },
    reset() { if (sc) { if (sounds) sounds.stop(0.3); sc = null; document.body.classList.remove('cine'); camera.fov = fov0; camera.updateProjectionMatrix(); } playAt = -1; reset(true); },
    skip() { if (!sc) return; stand(); finish(true); },
    update(dt, up) {
      if (playAt >= 0) { playAt -= dt; if (playAt < 0) begin(); }
      if (!up) { giant.object.visible = false; core.object.visible = false; fx.object.visible = false; return false; }
      fx.object.visible = true;
      const s = sc ? dt * rateAt(sc.T) : dt;
      if (sc) step(dt);
      screen(dt);
      giant.object.visible = !!(sc && skin && sc.T >= t.strike) || done;
      if (giant.object.visible) {
        // the giant looks at her; on the ground, as from no further than it stands (so it does not walk at her yet)
        eyes.copy(player.position); eyes.y += 1.5;
        if (!sc || sc.T > t.land) {
          const f = giant.form.place, dx = eyes.x - f.x, dz = eyes.z - f.z, d = Math.hypot(dx, dz), far = 14;
          if (d > far) { eyes.x = f.x + dx / d * far; eyes.z = f.z + dz / d * far; }
        }
        giant.update(s, eyes);
        if (s > 1e-5) gVel.copy(giant.form.core).sub(gPrev).divideScalar(s);
        gPrev.copy(giant.form.core);
        if (done && !sc) {
          core.at.copy(giant.form.core);
          core.glow = 0.85 + 0.15 * Math.sin(performance.now() / 1000 * 2.2);
          core.halo = 0.35;
          giant.coreLight(core.at, 0.55 + 0.12 * Math.sin(performance.now() / 1000 * 2.2), 3.8);
        } else if (sc && sc.T >= t.land) { core.at.copy(giant.form.core); core.glow = mix(core.glow, 1.0, Math.min(1, s * 2)); }
      }
      core.update(s);
      fx.update(s, camera);
      if (sc) return true;
      if (!done) return false;
      // (the serpent gone: the camera is the giant's fight's, or her own)
      // the fight's camera on the giant (as the serpent's: within 40 m, let go past 48)
      const dh = Math.hypot(player.position.x - spotL.x, player.position.z - spotL.z);
      fight = dh < (fight ? R.near[1] : R.near[0]);
      bossCam.update(dt, { focus: giantHead(tmp), anchor: spotL, on: fight && !(player.spells && player.spells.aiming) });
      return true;
    },
    // the hall lit by the scene (after the page has laid the sprite's light): its moving light laid at the bolt, the
    // blast, the core, the landing; the hall's baked light lifted a moment
    light() {
      const on = !!sc && hall.power > 0.01;
      if (on) {
        lights.forEach((l) => { l.uniforms.uSprPos.value.set(hall.at.x, hall.at.y, hall.at.z, hall.reach); l.uniforms.uSprCol.value.copy(hall.col).multiplyScalar(hall.power); });
      } else if (hall.was) lights.forEach((l, i) => l.uniforms.uSprCol.value.copy(sprCol0[i]));
      const lift = sc ? hall.lift : 1;
      scaleU.forEach((u, i) => { u.value = scale0[i] * lift; });
      hall.was = on;
    },
    warm() { giant.object.visible = true; core.warm(); fx.warm(); },
    unwarm() { giant.object.visible = false; core.object.visible = false; },
  };
  return api;
}
