/* ==========================================================================
   serpent-sounds.js  —  the leaf serpent heard (meadow-serpent.js, cave-room.html?serpent=…): its coming out, and while
   it is awake its breath and, as it opens its mouth, a low growl
   (2 Dec 2026; the user, of the model serpent's scene: "หาเสียงอะไรมาใส่ให้มันดูเข้ากันดี"; asked, she chose its
   coming out for that round, its voice a snake's hiss and a dragon's low roar both, the takes made with ElevenLabs. Then:
   "ขณะเล่นเกมอยากให้มีเสียงงูหายใจ ตอนเปิดปากก็ขู่เบา"; having heard the soft hiss: "เอาเสียงขู่ออกดีกว่า เปลี่ยนเป็นเสียง
   คำรามต่ำๆ เวลาอ้าปาก"). One job: its takes, played as it does what they are for.

     const ss = createSerpentSounds({ context: () => sounds.context, volume })   // the page's AudioContext (step-sounds.js')
     ss.tick()       every frame: once there is an AudioContext (her first touch), its takes are fetched and made ready
     ss.start(cues)  its scene begins (t = 0): nothing of it played yet. cues: SERPENT_CUES (its coming out), or another
                     scene's of these same takes (since 2 Dec 2026, its second form: serpent-rebirth.js' REBIRTH_CUES;
                     a cue may say `rate`, how fast its take is played: under 1 lower and slower)
     ss.at(t)        every frame of its scene, t its waking's own clock (form.waking): each take whose time has come
     ss.stop(fade)   its scene cut short (ข้าม ▸▸, a move pressed): what still plays dies away over `fade` s
     ss.live(dt, form, ear, camera, here)   every frame: its breath and its low growl while it is awake (SERPENT_LIVE);
                     ear: her feet (Vector3), here: its hall is up (false: silent)
     ss.breathTime        s into her breath's take as it is heard now (its loop round and round), or null before it plays:
                     the serpent's breath as it is seen goes by it (serpent-breath.js), and its loop is started where
                     that breath is (form.breathT), so what she hears is what she sees
     ss.volume = 0.8      ss.stats (for a test, or the console: what is loaded, what has played, its breath and growls)

   ITS TAKES (assets/audio/serpent/, made by tools/make-serpent-sounds.py: each sound her two ElevenLabs takes laid
   together, "ชอบหมดเลย เอามาเลเยอร์กันน่าจะดี"; each starts where it is first heard, so its time below is when it is
   heard; the tool prints how long each takes to rise to its full, what these times are set by):
     rumble   the cavern trembling, low, from the first moment (the moss stirs) to past the roar
     leaves   its leaves and scales rustling as its coils peel off the arches (COIL_WAKE.peel0 .. peel1)
     grind    stone cracking and scraping as its neck pours down out of the rock (pour0 .. eyes)
     hiss     its hiss: begun low as its head is made, swelling (2 s to its full) as its eyes open, full as it rears,
              gone under the roar
     roar     its roar, a dragon's, low: full (0.25 s in) as the picture shakes (roar) and its name comes up
     growl    a low breath in its throat once the roar has spent itself, as its name goes (end)
   Each is heard as from the whole hall, not from a place: the scene cuts its camera four times, and a sound that jumped
   from ear to ear at each cut would be worse than one that stays. Of the stone she chose its first take alone ("เอาเสียง
   หินตอนเปิดตัว อันนี้ดีกว่า"); the others are her two takes laid together.

   WHILE IT IS AWAKE (not asleep, not in its scene, its hall up): heard from its head, as a place is in the caves
   (cave-room-air.js' own rule): at its loudest within `near` m of her, falling off as the square of the way out to `far`,
   a little to her left or right as the camera sees it.
     breath      its breath, round and round (a loop of her take): eased in as its scene ends, out as it sleeps
     growl-low   a low growl as its jaws open past `open` (form.jaw: as it spreads its hood every 5 to 9 s, as it opens its
                 mouth to charge 😮 or to breathe 💥); not again until they have shut under `shut`. Her two takes of the
                 growl that ends its scene, each cut to 2.8 s (a growl every 5 to 9 s at full length would be one long
                 growl), the one then the other, played a little lower (`rate`), each a little higher or lower than that
                 (`pitch`). (The soft hiss it had first is gone: she heard it and asked for this.)
   ========================================================================== */
import { COIL_WAKE as W } from './leaf-swarm-coil.js';

// when each is heard (s into its waking), how loud, for how long at most before it dies away, and over how long
export const SERPENT_CUES = [
  { name: 'rumble', at: 0.0,            gain: 0.5,  hold: W.end - 1.0,              fade: 2.0 },
  { name: 'leaves', at: W.peel0,        gain: 0.65, hold: W.peel1 - W.peel0,        fade: 1.2 },
  { name: 'grind',  at: W.pour0 - 0.2,  gain: 0.85, hold: W.eyes - W.pour0 + 0.2,   fade: 1.0 },
  { name: 'hiss',   at: W.rear - 2.0,   gain: 0.7,  hold: W.roar - W.rear + 2.0,    fade: 0.4 },
  { name: 'roar',   at: W.roar - 0.15,  gain: 1.0,  hold: 6.0,                      fade: 1.2 },
  { name: 'growl',  at: W.end - 0.6,    gain: 0.65, hold: 5.0,                      fade: 0.5 },
];
// while it is awake (above): how near it is at its loudest and how far it is heard (m, from its head to her ears), how loud
export const SERPENT_LIVE = {
  breath: { near: 8, far: 40, loud: 0.55, ease: 1.2 },
  growl: { near: 8, far: 45, loud: 0.75, open: 0.48, shut: 0.38, rate: 0.94, pitch: 0.04 },
  side: 0.7, sideFrom: 4,                 // how far to one side it can be heard; within so many m of it, less and less to a side
};
export const MADE = 2;                    // (tools/make-serpent-sounds.py: raise it when the takes are made again, so phones fetch them anew)
const LIVE_TAKES = ['breath', 'growl-low-1', 'growl-low-2'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createSerpentSounds({ context, volume = 1, base = './assets/audio/serpent/' } = {}) {
  let ctx = null, out = null, loading = null, vol = volume, t0 = -1;
  const takes = new Map();                // name -> AudioBuffer
  const playing = [];                     // { src, gain } still sounding
  let next = 0;                           // the next cue not yet played
  let cues = SERPENT_CUES;                // (the scene's: its coming out, or its second form's)
  // while it is awake: its breath (a loop, always running, its gain eased), its soft hiss, both through one panner
  let pan = null, breath = null, breathK = 0, armed = false, growls = 0, heard = 0, sideNow = 0;

  function ready() {
    if (loading) return;
    const c = typeof context === 'function' ? context() : context;
    if (!c) return;
    ctx = c;
    // all of it through one gain and a limiter: the roar over the cave's air never clips
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -6; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.25;
    out = ctx.createGain(); out.gain.value = vol;
    out.connect(lim); lim.connect(ctx.destination);
    pan = ctx.createStereoPanner(); pan.connect(out);
    loading = Promise.all([...SERPENT_CUES.map(c => c.name), ...LIVE_TAKES].map(async (name) => {
      try {
        const r = await fetch(`${base}${name}.mp3?v=${MADE}`);
        if (!r.ok) return;
        takes.set(name, await ctx.decodeAudioData(await r.arrayBuffer()));
      } catch (_) { /* (a take that is not there is not heard) */ }
    }));
  }

  // where a take sounds, from its first sound to its last (an mp3 may have silence at its ends: a loop skips it)
  function edges(b) {
    const d = b.getChannelData(0), n = d.length;
    let a = 0, z = n - 1;
    while (a < n - 1 && Math.abs(d[a]) < 1e-4) a++;
    while (z > a && Math.abs(d[z]) < 1e-4) z--;
    return [a / b.sampleRate, (z + 1) / b.sampleRate];
  }
  function startBreath(form) {
    const buf = takes.get('breath');
    if (!buf || breath) return;
    const [a, z] = edges(buf), src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; src.loop = true; src.loopStart = a; src.loopEnd = z;
    g.gain.value = 0; src.connect(g); g.connect(pan);
    // from where its breath is seen now (form.breathT: serpent-breath.js' clock, s into the take); none: from anywhere
    const lead = 0.02, L = z - a, at = form && Number.isFinite(form.breathT) ? form.breathT + lead : a + Math.random() * L;
    const off = a + (((at - a) % L) + L) % L;
    src.start(ctx.currentTime + lead, off);
    breath = { src, gain: g, t0: ctx.currentTime + lead, off, a, L };
  }
  function growlLow(k) {
    const buf = takes.get(`growl-low-${1 + (growls % 2)}`);                         // (the one take, then the other)
    if (!buf) return;
    const L = SERPENT_LIVE.growl, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; src.playbackRate.value = L.rate * (1 + (Math.random() * 2 - 1) * L.pitch);
    g.gain.value = L.loud * k; src.connect(g); g.connect(pan);
    src.start(ctx.currentTime + 0.01);
    growls++;
  }
  // how much of a place is heard d m from it, as cave-room-air.js has it: all within near, none past far, the square between
  const reach = (d, near, far) => { const k = 1 - clamp((d - near) / (far - near), 0, 1); return k * k; };

  function play(cue, late) {
    const buf = takes.get(cue.name);
    if (!buf || !ctx) return;
    const now = ctx.currentTime, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; src.connect(g); g.connect(out);
    if (cue.rate) src.playbackRate.value = cue.rate;
    const off = Math.min(Math.max(0, late), buf.duration - 0.05);                   // (begun late: from where it would be now)
    const left = Math.min(buf.duration - off, Math.max(0.05, cue.hold - off) + cue.fade);
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(cue.gain, now + 0.03);
    const fadeAt = now + Math.max(0.04, left - cue.fade);
    g.gain.setValueAtTime(cue.gain, fadeAt);
    g.gain.linearRampToValueAtTime(0, now + left);
    src.start(now, off, left + 0.05);
    const p = { src, gain: g };
    playing.push(p);
    src.onended = () => { const i = playing.indexOf(p); if (i >= 0) playing.splice(i, 1); };
  }

  return {
    tick() { if (!loading) ready(); },
    start(list = SERPENT_CUES) { this.stop(0.3); ready(); cues = list; next = 0; t0 = 0; },      // (what still plays of a scene before dies away)
    at(t) {
      if (t0 < 0) return;
      if (!loading) ready();
      while (next < cues.length && t >= cues[next].at) {
        const cue = cues[next++];
        if (t - cue.at < cue.hold) play(cue, t - cue.at);                            // (a cue long past by now: not heard at all)
      }
    },
    stop(fade = 0.5) {
      t0 = -1; next = cues.length;
      if (!ctx) return;
      const now = ctx.currentTime;
      for (const p of playing) {
        p.gain.gain.cancelScheduledValues(now);
        p.gain.gain.setValueAtTime(p.gain.gain.value, now);
        p.gain.gain.linearRampToValueAtTime(0, now + fade);
        try { p.src.stop(now + fade + 0.05); } catch (_) {}
      }
    },
    live(dt, form, ear, camera, here = true) {
      if (!loading) ready();
      if (!ctx || !pan) return;
      if (!breath && ctx.state === 'running') startBreath(form);         // (once it runs: started where its breath is seen)
      const L = SERPENT_LIVE, awake = here && !form.asleep && form.waking < 0;
      // how far its head is from her ears (her feet + 1.5 m), and to which side as the camera sees it
      const dx = form.head.x - ear.x, dy = form.head.y - (ear.y + 1.5), dz = form.head.z - ear.z;
      const d = Math.hypot(dx, dy, dz), dh = Math.hypot(dx, dz) || 1;
      let side = 0;
      if (camera) {
        const e = camera.matrixWorld.elements;                                        // (the camera's right: its first column)
        const rx = e[0], rz = e[2], rl = Math.hypot(rx, rz) || 1;
        side = (dx * rx + dz * rz) / (dh * rl) * L.side * clamp(d / L.sideFrom, 0, 1);
      }
      const now = ctx.currentTime;
      sideNow = clamp(side, -1, 1);
      pan.pan.setTargetAtTime(sideNow, now, 0.1);
      // its breath, eased in and out
      breathK = clamp(breathK + (awake ? 1 : -1) * dt / L.breath.ease, 0, 1);
      heard = L.breath.loud * reach(d, L.breath.near, L.breath.far) * breathK;
      if (breath) breath.gain.gain.setTargetAtTime(heard, now, 0.08);
      // a low growl as its jaws open (not again until they have shut)
      if (!awake) armed = false;
      else if (armed && form.jaw > L.growl.open) { armed = false; growlLow(reach(d, L.growl.near, L.growl.far)); }
      if (awake && form.jaw < L.growl.shut) armed = true;
    },
    get breathTime() {
      if (!breath || !ctx || ctx.state !== 'running') return null;
      const e = ctx.currentTime - breath.t0;
      return e < 0 ? breath.off : breath.a + ((breath.off - breath.a + e) % breath.L);
    },
    get volume() { return vol; },
    set volume(v) { vol = v; if (out) out.gain.value = v; },
    get stats() { return { loaded: [...takes.keys()], playing: playing.length, next, context: !!ctx, breath: +heard.toFixed(3), side: +sideNow.toFixed(3), growls }; },
  };
}
