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
  speed: 24,          // m/s a crystal flies (beats 1–3)
  finisherSpeed: 19.5,// m/s the beat 4 giant glacial crystal core flies (weighty & readable like Water beat 4!)
  gap: 0.045,         // s from one crystal of a beat leaving to the next
  length: 1.04,       // m long, its tail's point to its point
  rad: 1.12,          // of the kit's thrown crystal's own breadth
  grow: 0.08,         // s it takes to come to its size as it leaves her fingers
  turn: [4.8, 7.8],   // rad/s it turns about itself (its broad faces flash)
  spread: 0.22,       // m a beat's crystals land apart
  leave: 0.14,        // m apart they leave her fingers
  bow: 0.58,          // m a beat's outer crystals swing out from the straight line at the middle of their way
  bowFull: 7,         // m of flight from which they swing out that far (nearer: less, by as much)
  sink: 0.18,         // m its point goes into what it hits
  stick: 0.18,        // s it stands there, breaking
  dust: 0.22,         // m of flight for each fleck of frost dust it sheds
  wisp: 0.95,         // m of flight for each wisp of cold
  // the small crystals out of what it hit: how many, how tall (m), for one that is not the beat's last, and the last
  bloom: { few: 4, most: 6, small: [0.30, 0.44], big: [0.42, 0.64], heart: 0.72, hold: [0.22, 0.36], shatter: 0.36, star: [1.7, 3.4], stand: [0.5, 1.15] },
};
const MAX_FLYING = 14;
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
    if (ribbons) for (const id of n.ribbons) if (id >= 0) ribbons.end(id);
    n.ribbons.length = 0;
  }

  function shatterAll(n, dur = 0.12) {
    if (n.h) n.h.shatter(dur);
    if (n.orbiters) for (const o of n.orbiters) if (o.h) o.h.shatter(dur);
  }

  // the small crystals that come out of what it hit: the kit's thorns, small, leaning out round the face it landed on
  function bloom(p, normal, most, star) {
    const B = C.bloom;
    const ref = Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = unit(cross(ref, normal)), v = cross(normal, u);
    const count = most ? B.most : B.few, a0 = rng() * TAU;
    for (let i = 0; i < count; i++) {
      const heart = most && !star && i === 0;
      const a = a0 + (i / count) * TAU + rand(-0.26, 0.26);
      const lean = heart ? 0.22 : star ? rand(B.star[0], B.star[1]) : rand(B.stand[0], B.stand[1]);
      const ca = Math.cos(a) * lean, sa = Math.sin(a) * lean;
      const tall = heart ? B.heart : most ? rand(B.big[0], B.big[1]) : rand(B.small[0], B.small[1]);
      ice.crystal(p, {
        dir: [normal[0] + u[0] * ca + v[0] * sa, normal[1] + u[1] * ca + v[1] * sa, normal[2] + u[2] * ca + v[2] * sa],
        height: tall,
        rad: tall * rand(0.62, 0.78),
        roll: rng() * TAU,
        shape: heart ? 0 : [1, 2, 0, 1, 2][i % 5],
        grow: 0.085,
        delay: heart ? 0 : rand(0.0, 0.035),
        hold: rand(B.hold[0], B.hold[1]) + (heart ? 0.06 : 0),
        shatter: B.shatter,
        quiet: true, shed: false, shards: heart ? 2 : 1, flecks: 3, bits: 0.56,
      });
    }
  }

  function land(n) {
    const d = n.way;
    endRibbons(n);
    const len = n.length;
    const tip = [n.to[0] + d[0] * C.sink, n.to[1] + d[1] * C.sink, n.to[2] + d[2] * C.sink];
    n.h.move([tip[0] - d[0] * len, tip[1] - d[1] * len, tip[2] - d[2] * len], d);
    shatterAll(n, n.finisher ? 0.22 : C.stick);
    const last = n.index === n.count - 1;
    if (n.finisher) {
      // Beat 4 Giant Glacial Core detonation debris (the page layers the crystalline dome, 360° spires & surge!)
      ice.puff(n.to, {
        shards: 14, flecks: 26, vapor: 4,
        dir: [0, 1, 0], speed: [2.8, 7.2], spread: 4.5, lift: 2.2, radius: 0.25, size: 0.92, life: 0.95,
      });
    } else {
      bloom(n.to, n.normal, last, n.star);
      ice.puff(n.to, {
        shards: last ? 8 : 4, flecks: last ? 15 : 8, vapor: last ? 3 : 1,
        dir: n.normal, speed: [1.6, 4.4], spread: 2.4, lift: 1.0, radius: 0.10, size: 0.70, life: 0.82,
      });
    }
    if (onImpact) {
      onImpact(n.to, {
        beat: n.beat, index: n.index, count: n.count, last,
        wave: !!n.wave, finisher: !!n.finisher, heavy: !!n.finisher,
        dir: d, normal: n.normal,
      });
    }
  }

  function crystals(count, from, target, { beat = 0, normal = null, wide = false } = {}) {
    count = Math.max(1, Math.min(3, count | 0));
    const dx = target[0] - from[0], dy = target[1] - from[1], dz = target[2] - from[2];
    const far = Math.hypot(dx, dy, dz) || 1;
    const dir = [dx / far, dy / far, dz / far];
    let sx = dir[2], sz = -dir[0];
    const sl = Math.hypot(sx, sz) || 1;
    sx /= sl; sz /= sl;
    const side = [sx, 0, sz];
    const face = normal ? unit(normal) : [-dir[0], -dir[1], -dir[2]];
    const over = unit(cross(side, face));
    const lay = count === 1
      ? [[0, 0]]
      : count === 2
        ? [[-1, 0.22], [1, -0.22]]
        : (wide ? [[0, 0.55], [-1.35, -0.15], [1.35, -0.15]] : [[0, 0.8], [-1, -0.25], [1, -0.25]]);
    const bowAmt = (wide ? 1.05 : C.bow) * Math.min(1, far / C.bowFull);
    const spreadAmt = wide ? 0.42 : C.spread;
    for (let i = 0; i < count; i++) {
      if (flying.length >= MAX_FLYING) { const old = flying.shift(); endRibbons(old); shatterAll(old, 0.08); }
      const [a, b] = lay[i];
      const f = [from[0] + side[0] * a * C.leave, from[1] + b * C.leave * 0.7, from[2] + side[2] * a * C.leave];
      const to = [
        target[0] + (side[0] * a + over[0] * b) * spreadAmt,
        target[1] + (side[1] * a + over[1] * b) * spreadAmt,
        target[2] + (side[2] * a + over[2] * b) * spreadAmt,
      ];
      const ex = to[0] - f[0], ey = to[1] - f[1], ez = to[2] - f[2], el = Math.hypot(ex, ey, ez) || 1;
      flying.push({
        beat, index: i, count, from: f, to, dir: [ex / el, ey / el, ez / el], way: [ex / el, ey / el, ez / el], far: el,
        normal: face, star: !normal, bow: [side[0] * a * bowAmt, b * bowAmt * 0.55, side[2] * a * bowAmt],
        side, over,
        speed: C.speed, length: C.length * (wide ? 1.10 : 1.0), rad: C.rad * (wide ? 1.06 : 1.0),
        wave: wide, finisher: false, orbiters: null,
        wait: i * (wide ? 0.032 : C.gap), t: 0, spin: rng() * TAU, turn: rand(C.turn[0], C.turn[1]) * (rng() < 0.5 ? -1 : 1),
        h: null, ribbons: [], flown: false, tail: [f[0], f[1], f[2]], dust: rand(0, C.dust), wisp: rand(0.25, C.wisp),
      });
    }
  }

  /** Beat 4 Finisher: Giant Spinning Faceted Glacial Crystal Core + 2 Orbiting Shard Wings + Twin Frost Erosion Ribbons! */
  function finisher(from, target, { beat = 3, normal = null } = {}) {
    if (flying.length >= MAX_FLYING) { const old = flying.shift(); endRibbons(old); shatterAll(old, 0.08); }
    const dx = target[0] - from[0], dy = target[1] - from[1], dz = target[2] - from[2];
    const far = Math.hypot(dx, dy, dz) || 1;
    const dir = [dx / far, dy / far, dz / far];
    let sx = dir[2], sz = -dir[0];
    const sl = Math.hypot(sx, sz) || 1;
    sx /= sl; sz /= sl;
    const side = [sx, 0, sz];
    const upV = unit(cross(dir, side));
    const face = normal ? unit(normal) : [-dir[0], -dir[1], -dir[2]];
    flying.push({
      beat, index: 0, count: 1, from: [...from], to: [...target], dir, way: [...dir], far,
      normal: face, star: !normal, bow: [0, 0.22, 0],
      side, over: upV,
      speed: C.finisherSpeed, length: 1.85, rad: 1.82,
      wave: false, finisher: true,
      orbiters: [
        { phase: 0, rad: 0.44, h: null },
        { phase: Math.PI, rad: 0.44, h: null },
      ],
      wait: 0, t: 0, spin: rng() * TAU, turn: 8.5,
      h: null, ribbons: [], flown: false, tail: [...from], dust: 0, wisp: 0.2,
    });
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
          dir: n.dir, height: n.length, rad: n.rad, roll: n.spin, shape: 4, grow: n.finisher ? 0.10 : C.grow,
          quiet: true, shed: false, shards: 0, flecks: 0, hero: n.finisher,
        });
        if (n.orbiters) {
          for (const o of n.orbiters) {
            o.h = ice.crystal(n.from, {
              dir: n.dir, height: 0.92, rad: 0.86, roll: n.spin + o.phase, shape: 4, grow: 0.10,
              quiet: true, shed: false, shards: 0, flecks: 0,
            });
          }
        }
        ice.puff(n.from, {
          shards: n.finisher ? 5 : 2, flecks: n.finisher ? 14 : 7, vapor: n.finisher ? 3 : 1,
          dir: n.dir, speed: [0.9, n.finisher ? 4.2 : 2.8], spread: n.finisher ? 1.5 : 0.95, radius: 0.06, size: n.finisher ? 0.85 : 0.72, life: 0.58,
        });
        if (ribbons) {
          if (n.finisher) {
            // Twin helical cel-carved Frost-Smoke ribbons trailing the giant glacial core!
            n.ribbons.push(
              ribbons.begin({ palette: 'frostSmoke', style: 'anime', width: 0.72, life: 0.48, minStep: 0.08, expand: 1.25 }),
              ribbons.begin({ palette: 'frostSmoke', style: 'anime', width: 0.54, life: 0.44, minStep: 0.08, expand: 1.10 }),
            );
          } else {
            // Cel-carved Frost-Smoke ribbon trailing each thrown crystal!
            n.ribbons.push(
              ribbons.begin({ palette: 'frostSmoke', style: 'anime', width: n.wave ? 0.56 : 0.46, life: 0.38, minStep: 0.08, expand: 1.10 }),
            );
          }
        }
        if (n.index === 0 && onCast) {
          onCast(n.from, n.dir, { beat: n.beat, count: n.count, wave: !!n.wave, finisher: !!n.finisher });
        }
      }
      if (!n.h.alive) { endRibbons(n); shatterAll(n, 0.06); flying.splice(i--, 1); continue; }

      const gone = n.t * n.speed, head = gone + n.length;
      if (head >= n.far + C.sink) { land(n); flying.splice(i--, 1); continue; }

      const ka = Math.sin(Math.PI * Math.min(1, gone / n.far)), kb = Math.sin(Math.PI * Math.min(1, head / n.far));
      const ax = n.from[0] + n.dir[0] * gone + n.bow[0] * ka, ay = n.from[1] + n.dir[1] * gone + n.bow[1] * ka, az = n.from[2] + n.dir[2] * gone + n.bow[2] * ka;
      const bx = n.from[0] + n.dir[0] * head + n.bow[0] * kb, by = n.from[1] + n.dir[1] * head + n.bow[1] * kb, bz = n.from[2] + n.dir[2] * head + n.bow[2] * kb;
      const lx = bx - ax, ly = by - ay, lz = bz - az, ll = Math.hypot(lx, ly, lz) || 1;
      n.way = [lx / ll, ly / ll, lz / ll];
      n.h.move([ax, ay, az], n.way, n.spin + n.turn * n.t);

      if (n.finisher && n.orbiters) {
        const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5, mz = (az + bz) * 0.5;
        for (let oi = 0; oi < n.orbiters.length; oi++) {
          const o = n.orbiters[oi];
          const ang = o.phase + n.t * 15.0;
          const ca = Math.cos(ang) * o.rad, sa = Math.sin(ang) * o.rad;
          const ox = n.side[0] * ca + n.over[0] * sa;
          const oy = n.side[1] * ca + n.over[1] * sa;
          const oz = n.side[2] * ca + n.over[2] * sa;
          if (o.h && o.h.alive) o.h.move([ax + ox, ay + oy, az + oz], n.way, -n.spin - n.turn * n.t * 1.4);
          if (n.ribbons[oi] >= 0) ribbons.push(n.ribbons[oi], [mx + ox * 0.85, my + oy * 0.85, mz + oz * 0.85]);
        }
      } else {
        for (const id of n.ribbons) if (id >= 0) ribbons.push(id, [ax, ay, az]);
      }

      const px = n.tail[0], py = n.tail[1], pz = n.tail[2];
      const step = Math.hypot(ax - px, ay - py, az - pz);
      n.dust -= step * (n.finisher ? 1.8 : 1.0);
      while (n.dust <= 0) {
        n.dust += C.dust;
        const k = rng();
        ice.puff([px + (ax - px) * k, py + (ay - py) * k, pz + (az - pz) * k], {
          flecks: 1, kind: rng() < 0.35 ? 0 : 2, speed: [0.08, 0.55], radius: n.finisher ? 0.24 : 0.08, size: n.finisher ? 1.0 : 0.82, life: 0.44,
        });
      }
      n.wisp -= step * (n.finisher ? 1.7 : 1.0);
      if (n.wisp <= 0) {
        n.wisp += C.wisp;
        ice.puff([ax, ay, az], { vapor: 1, speed: [0.0, 0.35], radius: n.finisher ? 0.16 : 0.05, size: n.finisher ? 0.88 : 0.65, life: 0.62 });
      }
      n.tail[0] = ax; n.tail[1] = ay; n.tail[2] = az;
      if (n.index === 0 && onFly) {
        onFly([(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2], n.way, {
          beat: n.beat, index: 0, count: n.count, launching, finisher: !!n.finisher,
          left: Math.max(0, n.far + C.sink - head) / n.speed,
        });
      }
    }
  }

  function clear() {
    for (const n of flying) { endRibbons(n); shatterAll(n, 0.05); }
    flying.length = 0;
  }

  return {
    crystals,
    finisher,
    update,
    clear,
    isActive: () => flying.length > 0,
    get stats() { return { crystals: flying.length }; },
  };
}
