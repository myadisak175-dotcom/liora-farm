/* ==========================================================================
   vfx-gym-sounds.js  —  the gym's skills heard (vfx-gym.html): fire, ice and water, and ☀️ ตะวันถล่ม
   ("มา ทำเสียง ให้ สกิล เรา กัน ค่ะ ใช้ของ ที่เรามี howler.js earshot อะไรก็แล้วแต่ใส่มา ให้หมดเลยค่ะ ถ้าไม่พอ เอา
   eleven lab", 5 Dec 2026.) One job: each piece of sound begun so that its moment is heard as the thing it belongs
   to is seen.

   The pieces (assets/audio/gym/*.mp3) are made with earshot, the tool she sent, by tools/make-gym-sounds.py: what is
   in each is told there. No library plays them: the browser's own Web Audio, as the game's other skills use
   (spear-rain-sounds.js); the gym has no steps to wake the sound, so this file wakes its own at the first touch
   or key.

     shot      an orb is made in her hand and will leave it: the element's shot (a quick one, each of a volley's five)
               or its charged one (a roar that gathers and goes). Its moment: it leaves her hand
     hit       it lands: the element's small burst, or the charged one's great one
     ☀️ ตะวันถล่ม, by vfx-sunfall.js' beats:
       cast       ult-open     the circle drawn, its rim catching, the rise to the lances going up (1.50 s), the pillar
       skyStar    ult-sky      the star's crack, then the ring of fire tearing across the sky
       sunRise    ult-sun      the sun hanging and burning (it dies as the sun draws together), and ult-streak for
                               each of the twelve meteors, its moment the landing; a meteor's burst is fire-hit
       condense   ult-fall     it draws together and falls: a rise cut dead a moment before
       impact     ult-nuke     the crack, the boom, and the long roll under the mushroom cloud as it climbs
       phoenix    ult-phoenix  fire rushing up, the cry as its wings break out of the cloud, three beats of great
                               wings; ult-fade as it burns away

     const heard = createGymSounds({ sunfall: SUNFALL_TIME })
     heard.shot(element, info, leaves)     the kits' onCast: element 'fire' | 'ice' | 'water'; info.heavy: the charged
                                           one; info.kind 'volley': one of five; leaves: s from now it leaves her hand
     heard.hit(element, info)              the kits' onImpact (info.heavy)
     heard.ult(name, data)                 vfx-sunfall.js' onBeat
     heard.stop()                          what is heard dies away at once (the page is cleared)
     heard.on = false                      silent (the page's 🔊 chip)
     heard.pace = 0.5                      the page runs slow: what is timed ahead comes that much later
     heard.volume = 1      heard.stats (for a test, or the console)

   A sound told to begin before the sound is awake (the very first touch: a browser wakes it as the finger comes
   up) is looked for a while longer and then comes in from where it would have been.
   ========================================================================== */

export const MADE = 1;        // raise when the files are made again (they are fetched with ?v=MADE)

// name: top: s into it that its moment lies (tools/make-gym-sounds.py prints them); gain: of its level
export const PIECES = {
  'fire-shot':    { top: 0.220, gain: 0.80 },
  'fire-hit':     { top: 0.030, gain: 0.80 },
  'fire-meteor':  { top: 0.960, gain: 0.85 },
  'fire-blast':   { top: 0.040, gain: 0.72 },
  'ice-shot':     { top: 0.200, gain: 0.85 },
  'ice-hit':      { top: 0.030, gain: 0.80 },
  'ice-grand':    { top: 0.900, gain: 0.85 },
  'ice-shatter':  { top: 0.040, gain: 0.76 },
  'water-shot':   { top: 0.200, gain: 0.90 },
  'water-hit':    { top: 0.030, gain: 0.80 },
  'water-geyser': { top: 0.880, gain: 0.85 },
  'water-burst':  { top: 0.040, gain: 0.76 },
  'ult-open':     { top: 0.000, gain: 0.72 },      // (from her cast: the launch is 1.5 s into it, as it is into the skill)
  'ult-sky':      { top: 0.080, gain: 0.75 },
  'ult-sun':      { top: 0.000, gain: 0.85 },
  'ult-streak':   { top: 0.480, gain: 0.55 },
  'ult-fall':     { top: 0.000, gain: 0.70 },      // (from the sun drawing together: silent as it lands, 0.8 s on)
  'ult-nuke':     { top: 0.050, gain: 1.00 },      // (the loudest thing there is: everything else stands under it)
  'ult-phoenix':  { top: 0.000, gain: 0.62 },      // (from the phoenix's beat: its cry 0.88 s on, as its wings break out)
  'ult-fade':     { top: 0.000, gain: 0.90 },
};
const BIG = { fire: ['fire-meteor', 'fire-blast'], ice: ['ice-grand', 'ice-shatter'], water: ['water-geyser', 'water-burst'] };
const AT = new URL('./assets/audio/gym/', import.meta.url).href;
const MASTER = 1.0;           // the whole of it, at volume 1
const STOP = 0.12;            // s what is heard takes to die away when it is stopped
const WAIT = 8, EVERY = 80;   // a sound told before the sound is awake: looked for so many times, so many ms apart

export function createGymSounds({ sunfall = null, volume = 1 } = {}) {
  let ctx = null, out = null, vol = volume, on = true, pace = 1, failed = null, seed = 20261205;
  const raw = {}, bufs = {}, voices = new Set();
  const stats = { played: 0, late: 0, dropped: 0, by: {}, last: [] };
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  // the files: fetched at once (no touch is needed for that), decoded when the sound is awake
  for (const name of Object.keys(PIECES)) {
    fetch(`${AT}${name}.mp3?v=${MADE}`).then((r) => { if (!r.ok) throw new Error(name + ': HTTP ' + r.status); return r.arrayBuffer(); })
      .then((b) => { raw[name] = b; if (ctx) decode(name); })
      .catch((err) => { failed = failed || err; console.warn('[gym sounds]', err); });
  }
  function decode(name) {
    const b = raw[name];
    if (!b || bufs[name] || !ctx) return;
    delete raw[name];
    ctx.decodeAudioData(b, (buf) => { bufs[name] = buf; }, (err) => { failed = failed || err; console.warn('[gym sounds] not decoded:', name, err); });
  }
  // the sound, woken by a touch or a key (a browser lets it begin nowhere else): a gain and a limiter of its own
  // (the ultimate has a dozen pieces sounding at once)
  function wake() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { ctx = new AC(); } catch (err) { failed = failed || err; return; }
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -5; limiter.knee.value = 6; limiter.ratio.value = 12; limiter.attack.value = 0.003; limiter.release.value = 0.14;
      out = ctx.createGain(); out.gain.value = on ? MASTER * vol : 0;
      out.connect(limiter).connect(ctx.destination);
      for (const name of Object.keys(PIECES)) decode(name);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => { /* (not yet: the next touch) */ });
  }
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, wake, true);
  const lag = () => Math.min(0.15, (ctx && (ctx.outputLatency || ctx.baseLatency)) || 0);

  // a piece, its moment `due` s from now (told `gone` s ago)
  function begin(name, due, gain, rate, gone) {
    const p = PIECES[name], buf = bufs[name];
    if (!buf) { stats.dropped++; return null; }
    const now = ctx.currentTime;
    // where it would begin for its moment to fall when it is due. In time for that: begun a little sooner still, by
    // what the phone takes to play it. Too late for that (a blow is told as it lands): begun now, from so far into
    // itself, but never past the 10 ms before its moment (a blow keeps its attack; it is heard the phone's delay late)
    const ideal = now + due - gone - p.top / rate;
    const start = Math.max(now, ideal - lag());
    let skip = ideal < now ? (now - ideal) * rate : 0;
    if (skip > p.top + 0.12) stats.late++;
    if (skip <= p.top + 0.02) skip = Math.max(0, skip - 0.010);
    if (skip >= buf.duration - 0.05) { stats.dropped++; return null; }      // (nothing of it left to hear)
    const src = ctx.createBufferSource(), g = ctx.createGain(), level = p.gain * gain;
    src.buffer = buf; src.playbackRate.value = rate;
    g.gain.value = level;
    if (skip > 0.004) { g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(level, start + 0.003); }      // (no click where it is cut into)
    src.connect(g).connect(out);
    src.start(start, skip);
    const voice = { src, g, name, level };
    voices.add(voice);
    src.onended = () => { voices.delete(voice); try { g.disconnect(); } catch (err) { /* (gone already) */ } };
    stats.played++; stats.by[name] = (stats.by[name] || 0) + 1;
    stats.last.push({ name, due: +due.toFixed(3), begins: +(start - now).toFixed(3), skip: +skip.toFixed(3) });
    if (stats.last.length > 12) stats.last.shift();
    return voice;
  }
  function play(name, { due = 0, gain = 1, rate = 1 } = {}) {
    if (!on || !PIECES[name]) return;
    wake();
    const told = performance.now(), d = due / Math.max(0.05, pace);
    const go = (left) => {
      if (ctx && ctx.state === 'running' && bufs[name]) begin(name, d, gain, rate, (performance.now() - told) / 1000);
      else if (left > 0 && !failed) setTimeout(go, EVERY, left - 1);
      else stats.dropped++;
    };
    go(WAIT);
  }
  // every voice of a piece dies away over `secs`
  function fade(name, secs = 0.4) {
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const v of voices) {
      if (name && v.name !== name) continue;
      try {
        v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(0, t + secs);
        v.src.stop(t + secs + 0.03);
      } catch (err) { /* (ended already) */ }
    }
  }
  const sway = (by) => 1 + (rnd() * 2 - 1) * by;      // a little higher or lower each time: never the same thing twice

  return {
    get volume() { return vol; },
    set volume(v) { vol = Math.min(2, Math.max(0, +v || 0)); if (out) out.gain.value = on ? MASTER * vol : 0; },
    get on() { return on; },
    set on(v) { on = !!v; if (out) out.gain.value = on ? MASTER * vol : 0; if (!on) fade(null, STOP); },
    get pace() { return pace; },
    set pace(v) { pace = Math.max(0.05, +v || 1); },
    get stats() { return { ...stats, by: { ...stats.by }, state: ctx ? ctx.state : 'asleep', ready: Object.keys(bufs).length, of: Object.keys(PIECES).length, failed: failed ? String(failed) : null, sounding: voices.size }; },

    shot(element, info = {}, leaves = 0.2) {
      if (!BIG[element]) return;
      if (info.heavy) play(BIG[element][0], { due: leaves });
      else if (info.kind === 'volley') play(`${element}-shot`, { due: leaves, gain: 0.82, rate: sway(0.07) });
      else play(`${element}-shot`, { due: leaves, rate: sway(0.035) });
    },
    hit(element, info = {}) {
      if (!BIG[element]) return;
      if (info.heavy) play(BIG[element][1]);
      else play(`${element}-hit`, { gain: info.kind === 'volley' ? 0.85 : 1, rate: sway(0.07) });
    },
    ult(name, d = {}) {
      const T = sunfall || {};
      if (name === 'cast') play('ult-open');
      else if (name === 'skyStar') play('ult-sky');
      else if (name === 'sunRise') {
        play('ult-sun');
        // the twelve meteors, each heard coming down so that it lands as it is seen to (their bursts: 'meteorHit')
        const first = (T.rain ?? 3.9) - (T.sun ?? 3.2) + (T.rainFlight ?? 0.48), n = T.rainCount ?? 12, step = T.rainStep ?? 0.115;
        for (let i = 0; i < n; i++) play('ult-streak', { due: first + i * step, gain: 0.8 + 0.4 * rnd(), rate: sway(0.14) });
      } else if (name === 'meteorHit') play('fire-hit', d.hero ? { gain: 0.95, rate: 0.84 + 0.06 * rnd() } : { gain: 0.5, rate: sway(0.12) });
      else if (name === 'condense') { fade('ult-sun', 0.45); play('ult-fall'); }
      else if (name === 'impact') { fade('ult-fall', 0.03); fade('ult-streak', 0.05); play('ult-nuke'); }
      else if (name === 'phoenix') { play('ult-phoenix'); play('ult-fade', { due: (T.lift ?? 10.8) - (T.phoenix ?? 8.4) }); }
    },
    stop() { fade(null, STOP); },
  };
}
