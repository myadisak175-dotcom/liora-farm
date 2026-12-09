/* ==========================================================================
   rift-sounds.js  —  the door torn in the air heard (rift-teleport.js, ?rift=1; she chose it on 9 Dec 2026: "เสียง:
   อากาศแตกร้าว ฉีกเปิด เสียงฮัมตอนเปิดค้าง เสียงวูบตอนเดินผ่าน")

   One job: play the door's sounds as its beats come (vfx-rift-door.js: onBeat), each from where that door is (louder
   near her camera, to its left or right), and its hum while one stands open near her.

   The pieces (assets/audio/rift/*.mp3, made by tools/make-rift-sounds.py: what each is made of is told there):
     crack   the line of light appears ('crack'), and climbs to the moment it parts
     split   it parts, and the air round it breaks ('split')
     take    she walks into it ('take'): rushing up to the moment she is through (0.36 s on)
     out     she is through ('through')
     shut    it closes ('shut')
     hum     while a door stands open, from the moment it parts (a loop of LOOP s, played from 1 s into its file)

     const heard = createRiftSounds({ context: () => sounds.context, volume })   the AudioContext her steps woke
                                     (step-sounds.js; none before the first touch: until then nothing is heard)
     heard.beat(name, door)          a door's beat: its sound, from where the door is
     heard.update(dt, camera, doors) every frame: the hum (the nearest open door's), heard from her camera
     heard.volume = 1                heard.stats (for a test, or the console)

   The files are fetched at once and decoded when there is an AudioContext. They go through a gain and a limiter of
   their own.
   ========================================================================== */

const PIECES = { crack: 'rift-crack.mp3', split: 'rift-split.mp3', take: 'rift-take.mp3', out: 'rift-out.mp3', shut: 'rift-shut.mp3', hum: 'rift-hum.mp3' };
const BEATS = { crack: 'crack', split: 'split', take: 'take', through: 'out', shut: 'shut' };      // a beat -> its piece
const AT = new URL('./assets/audio/rift/', import.meta.url).href;
const MASTER = 1.0;           // the whole of it, at volume 1
const NEAR = 5;               // m: as loud as it is, this near the door (further off: by the distance, NEAR / d)
const FAR = 40;               // m: none of it heard further off
const PAN = 0.7;              // how far to one side a door beside her camera is heard
const LOOP = 4.0;             // s: the hum's loop (tools/make-rift-sounds.py: LOOP; its file is three of them)
const HUM = { near: 4, gain: 1.0, ease: 0.25 };      // the hum: as loud as it is this near (m); its level; s it eases in and out over
const MIDDLE = 1.8;           // m over its foot: where a door is heard from

export function createRiftSounds({ context = null, volume = 1 } = {}) {
  let ctx = null, out = null, vol = volume, failed = null;
  const raw = {}, bufs = {}, voices = new Set();
  const stats = { beats: 0, played: 0, last: [] };
  const opened = new Set();               // doors that have parted (or are simply there): they hum while they stand
  let hum = null, humLevel = 0, humIdle = 0, humPan = 0;
  for (const [name, file] of Object.entries(PIECES)) {
    fetch(AT + file).then((r) => { if (!r.ok) throw new Error(file + ': HTTP ' + r.status); return r.arrayBuffer(); })
      .then((b) => { raw[name] = b; if (ctx) decode(name); })
      .catch((err) => { failed = failed || err; console.warn('[rift sounds]', err); });
  }
  function decode(name) {
    const b = raw[name];
    if (!b || bufs[name] || !ctx) return;
    delete raw[name];
    ctx.decodeAudioData(b, (buf) => { bufs[name] = buf; }, (err) => { failed = failed || err; console.warn('[rift sounds] not decoded:', name, err); });
  }
  // the AudioContext, once there is one: a gain and a limiter of its own
  function ready() {
    if (!ctx) {
      ctx = context ? context() : null;
      if (!ctx) return false;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -6; limiter.knee.value = 6; limiter.ratio.value = 12; limiter.attack.value = 0.003; limiter.release.value = 0.1;
      out = ctx.createGain(); out.gain.value = MASTER * vol;
      out.connect(limiter).connect(ctx.destination);
      for (const k of Object.keys(raw)) decode(k);
    }
    return ctx.state === 'running';
  }
  // read the files as soon as the sound is awake (a finger come up, a key), not as the first door wants them
  const WAKES = ['pointerup', 'touchend', 'click', 'keydown'];
  const warm = () => setTimeout(() => { ready(); if (ctx) for (const e of WAKES) removeEventListener(e, warm, true); }, 0);
  for (const e of WAKES) addEventListener(e, warm, true);

  // where a door is, heard from her camera: how loud (0..1), and to which side (-1 left .. 1 right)
  let cam = null;
  function heardFrom(door) {
    if (!cam || !door) return [1, 0];
    const e = cam.matrixWorld.elements;
    const dx = door.at.x - e[12], dy = door.at.y + MIDDLE - e[13], dz = door.at.z - e[14];
    const d = Math.hypot(dx, dy, dz);
    if (d > FAR) return [0, 0];
    const gain = Math.min(1, NEAR / Math.max(NEAR, d)) * (1 - Math.max(0, d - FAR * 0.75) / (FAR * 0.25));
    const side = d > 0.01 ? (dx * e[0] + dy * e[1] + dz * e[2]) / d : 0;     // (along her camera's right)
    return [gain, Math.max(-1, Math.min(1, side)) * PAN];
  }

  function play(name, gain, pan) {
    const buf = bufs[name];
    if (!buf || gain <= 0.01) return null;
    const src = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    src.buffer = buf;
    g.gain.value = gain;
    if (p) { p.pan.value = pan; src.connect(g).connect(p).connect(out); } else src.connect(g).connect(out);
    src.start();
    const voice = { src, g, p };
    voices.add(voice);
    src.onended = () => { voices.delete(voice); try { g.disconnect(); if (p) p.disconnect(); } catch (err) { /* (gone already) */ } };
    stats.played++;
    stats.last.push({ name, gain: +gain.toFixed(2), pan: +pan.toFixed(2) });
    if (stats.last.length > 6) stats.last.shift();
    return voice;
  }

  return {
    get volume() { return vol; },
    set volume(v) { vol = Math.min(2, Math.max(0, +v || 0)); if (out) out.gain.value = MASTER * vol; },
    get stats() { return { ...stats, state: ctx ? ctx.state : 'asleep', ready: Object.keys(bufs).length, of: Object.keys(PIECES).length, humming: +humLevel.toFixed(3), humPan: +humPan.toFixed(2), failed: failed ? String(failed) : null, sounding: voices.size }; },
    beat(name, door) {
      if (name === 'split' || (name === 'take' && door)) opened.add(door);
      if (name === 'shut' || name === 'gone') opened.delete(door);
      const piece = BEATS[name];
      if (!piece) return;
      stats.beats++;
      if (!ready()) return;                                     // (asleep still: this one goes unheard)
      // what happens to her (walking into it, coming out) is heard as hers: at her, in the middle
      const [gain, pan] = name === 'take' || name === 'through' ? [1, 0] : heardFrom(door);
      play(piece, gain, pan);
    },
    update(dt, camera, doors = []) {
      cam = camera;
      // the far door of a pair is simply there (no beat of its own): it hums as soon as it stands
      for (const d of doors) if (d.isActive() && (d.phase === 'open' || d.phase === 'sweep')) opened.add(d);
      for (const d of [...opened]) if (!d.isActive() || d.phase === 'shut') opened.delete(d);
      let want = 0, pan = 0;
      for (const d of opened) {
        const [g, p] = heardFrom(d);
        const near = Math.min(1, g * NEAR / HUM.near) * d.alpha;
        if (near > want) { want = near; pan = p; }
      }
      humLevel += (want - humLevel) * Math.min(1, dt / HUM.ease);
      humPan = pan;
      if (!ctx || ctx.state !== 'running' || !bufs.hum) return;
      if (humLevel > 0.005 && !hum) {
        const src = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        src.buffer = bufs.hum; src.loop = true; src.loopStart = 1.0; src.loopEnd = 1.0 + LOOP;
        g.gain.value = 0;
        if (p) src.connect(g).connect(p).connect(out); else src.connect(g).connect(out);
        src.start(0, 1.0);
        hum = { src, g, p };
      }
      if (hum) {
        const now = ctx.currentTime;
        hum.g.gain.setTargetAtTime(humLevel * HUM.gain, now, 0.05);
        if (hum.p) hum.p.pan.setTargetAtTime(pan, now, 0.1);
        humIdle = humLevel < 0.005 ? humIdle + dt : 0;
        if (humIdle > 2) {                                       // (quiet a while: let go of it)
          try { hum.src.stop(); hum.g.disconnect(); if (hum.p) hum.p.disconnect(); } catch (err) { /* (over already) */ }
          hum = null; humIdle = 0;
        }
      }
    },
  };
}
