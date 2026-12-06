/* ==========================================================================
   vfx-ice-combo.js  —  the thrown crystals of her ice combo (vfx-gym.html, ❄️ น้ำแข็ง, คอมโบ: beats 1 to 3)
   (6 Dec 2026: "เรา น่าจะต้องทำ คอมโบพื้นฐาน ของ ท่า น้ำแข็ง เหมือน กับ ของท่า น้ำ แล้วละ"; one crystal, then two, then
   three, and on the fourth beat a sweep that raises thorns of ice in an arc before her.)

   Redone the same day ("น้ำแข็งที่ ปา ออกไปไม่สวย เลย ทำไม่ ไม่ เอา น้ำแข็ง ของเรา มา ใช้ แล้วทำให้สวย"): what she throws
   was a thin pale needle of this file's own making, beside the fourth beat's thorns it looked like nothing of hers.
   Now it IS her ice: the ice eruption kit's own crystals (vfx-ice-eruption.js: the thorns' cut faces, their deep
   blue, the cracks inside them, their frost-white points, the way they shatter), held in the air by this file. It
   draws nothing of its own.

   One job: the throw. A beat's crystals form at her fingertips one a moment after another, fly at what she casts
   at (two or three fan a little apart and close on it again, so that from behind her each is seen), turning as they
   go, and each
     - trails a veil of frost with a hair of light in it (the kit's ribbons, if given), and sheds frost dust and
       wisps of cold that hang where it passed (the eruption kit's flecks and vapour);
     - stands a moment where it lands, breaking, while small crystals of the same ice come out of what it hit, round
       the face it landed on, and shatter in their turn (docs/world-rules.md: *A skill's effect is as big as the
       skill is strong*: this is the ice's smallest, so they are small and soon gone; the beat's last has the most).

   What else goes with a beat is the page's, made from the kit on what this file tells it (onCast, onFly, onImpact):
   the sound, the light, the bending air, the glints. The fourth beat's thorns are not here either: they are the
   eruption kit's crescent, raised by the page on her move's own beat.

     const iceCombo = createVfxIceCombo({ ice, ribbons, seed, onCast, onFly, onImpact })
         ice       the page's ice eruption kit (createVfxIceEruption): its crystal() and puff() are all this file draws with
     iceCombo.crystals(count, from, target, { beat, normal })
         count crystals (1..3) leave `from` (her fingertips, [x, y, z]) now, ICE_COMBO.gap s apart, for `target` (the
         place on what they hit). normal: the way that face looks ([x, y, z]; not given: back the way they came; the
         ground: [0, 1, 0]): they land spread over that face, and the small crystals come out round it
     iceCombo.update(dt)        before the eruption kit's own update (it carries the crystals the kit then draws)
     iceCombo.clear()     iceCombo.isActive()     iceCombo.stats

     onCast(pos, dir, { beat, count })                         the first of a beat's crystals leaves
     onFly(pos, dir, { beat, index, count, launching, left })  the first one, each frame it flies (left: s to its landing)
     onImpact(pos, { beat, index, count, last, dir, normal })  one lands (last: the beat's last; dir: the way it came in)
   ========================================================================== */

export const ICE_COMBO = {
  speed: 24,          // m/s a crystal flies (the ice's arrows: 19; the first needles: 32, too fast to be seen)
  gap: 0.045,         // s from one crystal of a beat leaving to the next
  length: 0.92,       // m long, its tail's point to its point
  rad: 1.0,           // of the kit's thrown crystal's own breadth: 0.32 m across (the first needles: 0.09)
  grow: 0.08,         // s it takes to come to its size as it leaves her fingers
  turn: [4.5, 7.5],   // rad/s it turns about itself (its broad faces flash)
  spread: 0.20,       // m a beat's crystals land apart
  leave: 0.13,        // m apart they leave her fingers
  bow: 0.55,          // m a beat's outer crystals swing out from the straight line at the middle of their way
  bowFull: 7,         // m of flight from which they swing out that far (nearer: less, by as much)
  sink: 0.18,         // m its point goes into what it hits
  stick: 0.17,        // s it stands there, breaking
  dust: 0.26,         // m of flight for each fleck of frost dust it sheds
  wisp: 1.15,         // m of flight for each wisp of cold
  // the small crystals out of what it hit: how many, how tall (m), for one that is not the beat's last, and the last;
  // how far they lean from straight out of the face (its tangent) where that face looks back at her (seen face on,
  // from behind her: they open round it like a star) and where it is given (the ground: they stand out of it)
  bloom: { few: 3, most: 5, small: [0.26, 0.38], big: [0.36, 0.54], heart: 0.62, hold: [0.20, 0.32], shatter: 0.34, star: [1.7, 3.4], stand: [0.5, 1.15] },
};
const MAX_FLYING = 12;
const TAU = Math.PI * 2;

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function createVfxIceCombo({
  ice,
  ribbons = null,
  seed = 20261206,
  onCast = null,
  onFly = null,
  onImpact = null,
} = {}) {
  if (!ice || !ice.crystal || !ice.puff) throw new Error('vfx-ice-combo: needs the ice eruption kit (ice: createVfxIceEruption(...))');
  const rng = makeRng(seed);
  const rand = (a, b) => a + (b - a) * rng();
  const C = ICE_COMBO;
  const flying = [];

  function endRibbons(n) {
    if (ribbons) for (const id of n.ribbons) ribbons.end(id);
    n.ribbons.length = 0;
  }

  // the small crystals that come out of what it hit: the kit's thorns, small, leaning out round the face it landed on
  function bloom(p, normal, most, star) {
    const B = C.bloom;
    // two ways across that face
    const ref = Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = unit(cross(ref, normal)), v = cross(normal, u);
    const count = most ? B.most : B.few, a0 = rng() * TAU;
    for (let i = 0; i < count; i++) {
      const heart = most && !star && i === 0;      // (out of the ground, the last's first stands nearly straight, the tallest)
      const a = a0 + (i / count) * TAU + rand(-0.28, 0.28);
      const lean = heart ? 0.22 : star ? rand(B.star[0], B.star[1]) : rand(B.stand[0], B.stand[1]);
      const ca = Math.cos(a) * lean, sa = Math.sin(a) * lean;
      const tall = heart ? B.heart : most ? rand(B.big[0], B.big[1]) : rand(B.small[0], B.small[1]);
      ice.crystal(p, {
        dir: [normal[0] + u[0] * ca + v[0] * sa, normal[1] + u[1] * ca + v[1] * sa, normal[2] + u[2] * ca + v[2] * sa],
        height: tall,
        rad: tall * rand(0.62, 0.78),
        roll: rng() * TAU,
        shape: heart ? 0 : [1, 2, 0, 1, 2][i % 5],      // (blade; pillar, needles, blade ...: the thorns' own shapes)
        grow: 0.09,
        delay: heart ? 0 : rand(0.0, 0.04),
        hold: rand(B.hold[0], B.hold[1]) + (heart ? 0.06 : 0),
        shatter: B.shatter,
        quiet: true, shed: false, shards: heart ? 2 : 1, flecks: 2, bits: 0.5,
      });
    }
  }

  function land(n) {
    const d = n.way;
    endRibbons(n);
    // it stands with its point in what it hit, breaking
    const tip = [n.to[0] + d[0] * C.sink, n.to[1] + d[1] * C.sink, n.to[2] + d[2] * C.sink];
    n.h.move([tip[0] - d[0] * C.length, tip[1] - d[1] * C.length, tip[2] - d[2] * C.length], d);
    n.h.shatter(C.stick);
    const last = n.index === n.count - 1;
    bloom(n.to, n.normal, last, n.star);
    // its chips thrown back off that face and aside, frost dust, a breath of cold
    ice.puff(n.to, {
      shards: last ? 5 : 3, flecks: last ? 11 : 6, vapor: last ? 2 : 1,
      dir: n.normal, speed: [1.2, 3.4], spread: 2.0, lift: 0.9, radius: 0.08, size: 0.62, life: 0.8,
    });
    if (onImpact) onImpact(n.to, { beat: n.beat, index: n.index, count: n.count, last, dir: d, normal: n.normal });
  }

  function crystals(count, from, target, { beat = 0, normal = null } = {}) {
    count = Math.max(1, Math.min(3, count | 0));
    const dx = target[0] - from[0], dy = target[1] - from[1], dz = target[2] - from[2];
    const far = Math.hypot(dx, dy, dz) || 1;
    const dir = [dx / far, dy / far, dz / far];
    // across her aim (level), and the face they land on: across it, and the other way over it (up it, if it faces
    // her; along her aim, if it is the ground)
    let sx = dir[2], sz = -dir[0];
    const sl = Math.hypot(sx, sz) || 1;
    sx /= sl; sz /= sl;
    const side = [sx, 0, sz];
    const face = normal ? unit(normal) : [-dir[0], -dir[1], -dir[2]];
    const over = unit(cross(side, face));
    // where each of a beat's crystals leaves from, swings out to and lands, across and up: one; two side by side;
    // three, the middle one over the top
    const lay = count === 1 ? [[0, 0]] : count === 2 ? [[-1, 0.2], [1, -0.2]] : [[0, 0.8], [-1, -0.25], [1, -0.25]];
    const bow = C.bow * Math.min(1, far / C.bowFull);
    for (let i = 0; i < count; i++) {
      if (flying.length >= MAX_FLYING) { const old = flying.shift(); endRibbons(old); if (old.h) old.h.shatter(0.1); }
      const [a, b] = lay[i];
      const f = [from[0] + side[0] * a * C.leave, from[1] + b * C.leave * 0.7, from[2] + side[2] * a * C.leave];
      const to = [
        target[0] + (side[0] * a + over[0] * b) * C.spread,
        target[1] + (side[1] * a + over[1] * b) * C.spread,
        target[2] + (side[2] * a + over[2] * b) * C.spread,
      ];
      const ex = to[0] - f[0], ey = to[1] - f[1], ez = to[2] - f[2], el = Math.hypot(ex, ey, ez) || 1;
      flying.push({
        beat, index: i, count, from: f, to, dir: [ex / el, ey / el, ez / el], way: [ex / el, ey / el, ez / el], far: el,
        normal: face, star: !normal, bow: [side[0] * a * bow, b * bow * 0.6, side[2] * a * bow],
        wait: i * C.gap, t: 0, spin: rng() * TAU, turn: rand(C.turn[0], C.turn[1]) * (rng() < 0.5 ? -1 : 1),
        h: null, ribbons: [], flown: false, tail: [f[0], f[1], f[2]], dust: rand(0, C.dust), wisp: rand(0.3, C.wisp),
      });
    }
  }

  function update(dt) {
    if (!dt || dt <= 0) return;
    for (let i = 0; i < flying.length; i++) {
      const n = flying[i];
      if (n.wait > 0) { n.wait -= dt; if (n.wait > 0) continue; n.t = -n.wait; }
      else n.t += dt;
      const launching = !n.flown;
      if (launching) {
        n.flown = true;
        n.h = ice.crystal(n.from, {
          dir: n.dir, height: C.length, rad: C.rad, roll: n.spin, shape: 4, grow: C.grow,
          quiet: true, shed: false, shards: 0, flecks: 0,
        });
        // a breath of cold and a few glints where it forms
        ice.puff(n.from, { flecks: 4, vapor: 1, dir: n.dir, speed: [0.6, 2.6], spread: 0.9, radius: 0.05, size: 0.7, life: 0.55 });
        if (ribbons) {
          n.ribbons.push(ribbons.begin({ palette: 'iceMist', width: 0.27, life: 0.30 }), ribbons.begin({ palette: 'ice', width: 0.11, life: 0.07 }));
        }
        if (n.index === 0 && onCast) onCast(n.from, n.dir, { beat: n.beat, count: n.count });
      }
      // (the kit was cleared under it, or had to drop it: it is gone, with nothing where it would have landed)
      if (!n.h.alive) { endRibbons(n); flying.splice(i--, 1); continue; }
      // how far its tail has got; its point is its length ahead of that, and it lands as its point gets there
      const gone = n.t * C.speed, head = gone + C.length;
      if (head >= n.far + C.sink) { land(n); flying.splice(i--, 1); continue; }
      // its tail and its point on its way (the straight line, swung out by its bow at the middle), and it lies along them
      const ka = Math.sin(Math.PI * Math.min(1, gone / n.far)), kb = Math.sin(Math.PI * Math.min(1, head / n.far));
      const ax = n.from[0] + n.dir[0] * gone + n.bow[0] * ka, ay = n.from[1] + n.dir[1] * gone + n.bow[1] * ka, az = n.from[2] + n.dir[2] * gone + n.bow[2] * ka;
      const bx = n.from[0] + n.dir[0] * head + n.bow[0] * kb, by = n.from[1] + n.dir[1] * head + n.bow[1] * kb, bz = n.from[2] + n.dir[2] * head + n.bow[2] * kb;
      const lx = bx - ax, ly = by - ay, lz = bz - az, ll = Math.hypot(lx, ly, lz) || 1;
      n.way = [lx / ll, ly / ll, lz / ll];
      n.h.move([ax, ay, az], n.way, n.spin + n.turn * n.t);
      for (const id of n.ribbons) ribbons.push(id, [ax, ay, az]);
      // what it sheds over the way its tail came this frame: frost dust (a diamond now and then), and wisps of cold
      const px = n.tail[0], py = n.tail[1], pz = n.tail[2];
      const step = Math.hypot(ax - px, ay - py, az - pz);
      n.dust -= step;
      while (n.dust <= 0) {
        n.dust += C.dust;
        const k = rng();
        ice.puff([px + (ax - px) * k, py + (ay - py) * k, pz + (az - pz) * k], {
          flecks: 1, kind: rng() < 0.3 ? 0 : 2, speed: [0.05, 0.45], radius: 0.07, size: 0.8, life: 0.42,
        });
      }
      n.wisp -= step;
      if (n.wisp <= 0) {
        n.wisp += C.wisp;
        ice.puff([ax, ay, az], { vapor: 1, speed: [0.0, 0.3], radius: 0.04, size: 0.62, life: 0.62 });
      }
      n.tail[0] = ax; n.tail[1] = ay; n.tail[2] = az;
      if (n.index === 0 && onFly) {
        onFly([(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2], n.way, {
          beat: n.beat, index: 0, count: n.count, launching, left: Math.max(0, n.far + C.sink - head) / C.speed,
        });
      }
    }
  }

  // (what has landed is the eruption kit's to clear: the page clears it too)
  function clear() {
    for (const n of flying) { endRibbons(n); if (n.h) n.h.shatter(0.05); }
    flying.length = 0;
  }

  return {
    crystals,
    update,
    clear,
    isActive: () => flying.length > 0,
    get stats() { return { crystals: flying.length }; },
  };
}
