/* ==========================================================================
   serpent-sounds.js  —  the leaf serpent's coming out, heard (meadow-serpent.js' scene, cave-room.html?serpent=…)
   (2 Dec 2026; the user, of the model serpent's scene: "หาเสียงอะไรมาใส่ให้มันดูเข้ากันดี"; asked, she chose its
   coming out for this round, its voice a snake's hiss and a dragon's low roar both, the takes made with ElevenLabs).
   One job: its takes, played in time with its waking.

     const ss = createSerpentSounds({ context: () => sounds.context, volume })   // the page's AudioContext (step-sounds.js')
     ss.tick()       every frame: once there is an AudioContext (her first touch), its takes are fetched and made ready
     ss.start()      its scene begins (t = 0): nothing of it played yet
     ss.at(t)        every frame of its scene, t its waking's own clock (form.waking): each take whose time has come
     ss.stop(fade)   its scene cut short (ข้าม ▸▸, a move pressed): what still plays dies away over `fade` s
     ss.volume = 0.8      ss.stats (for a test, or the console: what is loaded, what has played)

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
   from ear to ear at each cut would be worse than one that stays.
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
export const MADE = 1;                    // (tools/make-serpent-sounds.py: raise it when the takes are made again, so phones fetch them anew)

export function createSerpentSounds({ context, volume = 1, base = './assets/audio/serpent/' } = {}) {
  let ctx = null, out = null, loading = null, vol = volume, t0 = -1;
  const takes = new Map();                // name -> AudioBuffer
  const playing = [];                     // { src, gain } still sounding
  let next = 0;                           // the next cue not yet played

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
    loading = Promise.all(SERPENT_CUES.map(async ({ name }) => {
      try {
        const r = await fetch(`${base}${name}.mp3?v=${MADE}`);
        if (!r.ok) return;
        takes.set(name, await ctx.decodeAudioData(await r.arrayBuffer()));
      } catch (_) { /* (a take that is not there is not heard) */ }
    }));
  }

  function play(cue, late) {
    const buf = takes.get(cue.name);
    if (!buf || !ctx) return;
    const now = ctx.currentTime, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; src.connect(g); g.connect(out);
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
    start() { this.stop(0.3); ready(); next = 0; t0 = 0; },      // (what still plays of a scene before dies away)
    at(t) {
      if (t0 < 0) return;
      if (!loading) ready();
      while (next < SERPENT_CUES.length && t >= SERPENT_CUES[next].at) {
        const cue = SERPENT_CUES[next++];
        if (t - cue.at < cue.hold) play(cue, t - cue.at);                            // (a cue long past by now: not heard at all)
      }
    },
    stop(fade = 0.5) {
      t0 = -1; next = SERPENT_CUES.length;
      if (!ctx) return;
      const now = ctx.currentTime;
      for (const p of playing) {
        p.gain.gain.cancelScheduledValues(now);
        p.gain.gain.setValueAtTime(p.gain.gain.value, now);
        p.gain.gain.linearRampToValueAtTime(0, now + fade);
        try { p.src.stop(now + fade + 0.05); } catch (_) {}
      }
    },
    get volume() { return vol; },
    set volume(v) { vol = v; if (out) out.gain.value = v; },
    get stats() { return { loaded: [...takes.keys()], playing: playing.length, next, context: !!ctx }; },
  };
}
