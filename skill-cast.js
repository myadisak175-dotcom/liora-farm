/* ==========================================================================
   skill-cast.js  —  when she may cast, and what her body does through a cast (vfx-gym.html)
   (5 Dec 2026: "พวก แอนิเมชั่นเหมือน ไม่มี คูล ดาว ไม่มีจังหวะ cancel บัก เยอะ แก้ได้ไหม"; she chose cooldowns as in
   a real game, and a cast that can be cut once the skill has left her hand)

   Before it the page cast whatever was pressed, the moment it was pressed: skills on top of each other without end
   (a second ultimate inside the first), the same move pressed twice not played again, the stick sliding her about in
   her charging pose while the cast's clock stood still, and every skill leaving a good while before or after her
   hand did.

   A cast has two parts:
     the wind-up    from the press to `release`, the moment the skill leaves her: she is held (no walking, no other
                    skill)
     the recovery   from `release` to `end`: what is left of her move. Walking, or another skill, cuts it at once
   A skill pressed too early (in a wind-up, or a moment before its cooldown is over) is remembered for BUFFER seconds
   and cast the moment it may be: a press a few frames early is not lost. The cooldown runs from the press.

   A HELD skill (6 Dec 2026: the water's stream, "ชาร์จ แล้วฉีด แบบ บังคับทิศได้", the button held is the spraying):
   its skill() has `hold: { from, least, most, after, cues }` and no `release` or `end`. It is in its wind-up (she
   is held) from the press until it is let go: when its button is lifted (`cast.lift(kind, tag)`), but never before
   `from + least` s (a tap: the charge and a short burst), and by itself `most` s after `from`. Then
   `onLet(kind, tag)`, which may return `{ wind, after, cues, cooldown }` to choose how it ends dynamically (used
   when a held spear charge either throws piercing forward or hurls skyward into Spear Rain), and its recovery
   runs from there. Its cooldown runs from the letting go.

   It draws nothing and knows no skill: the page gives each skill's numbers and does the casting.

     const cast = createSkillCast({
       skill(kind),              // -> { cooldown, release, end, cues: [{ at, clip, fade, from, rate, beat }] }, or null
                                 //    (no such skill now). cues, in order of `at` (s from the press): a clip to play
                                 //    from `from` s into it, and/or the pace of the clip playing (a held pose: slow),
                                 //    and/or a beat of her move (`beat`: a name, told to onBeat: her feet leave the
                                 //    ground, she lands; what goes with it is the page's)
       onCast(kind),             // it is cast now: aim her, start its VFX
       play(clip, fade, from),   // her clip
       setRate(rate),
       onBeat(kind, name),       // (optional) a beat of her move has come; a cast cut before it never tells it
       onLet(kind, tag),         // (optional) a held skill is let go; may return { wind, after, cues, cooldown }
       onEnd(),                  // the cast's move is over, or cut: her clip is the page's again
     })
     cast.press(kind, { force })   a button. true: cast, or remembered. force: now, whatever she is doing (a demo loop,
                                   a test): no cooldown asked or begun
     cast.lift(kind, tag)          a held skill's button is lifted or flicked with optional tag
     cast.update(dt)
     cast.held()                   in a wind-up: she may not walk
     cast.busy()                   a cast's move is playing: her clip is the cast's
     cast.cut()                    she walks: the recovery is cut (nothing happens in a wind-up). true if it was
     cast.left(kind), cast.total(kind)   its cooldown: seconds left, and of how many
     cast.state()                  { kind, phase: '' | 'windup' | 'recovery', t, release, wish, hold }
     cast.reset({ cooldowns })     nothing being cast, nothing remembered (and, asked, every cooldown over)
   ========================================================================== */

export const BUFFER = 0.35;      // s a press too early is remembered

export function createSkillCast({ skill, onCast, play, setRate, onBeat, onLet, onEnd }) {
  const cooling = new Map();     // kind -> { left, total }
  let cur = null;                // { kind, def, t, cue }: the cast being made
  let wish = null;               // { kind, age }: a press remembered

  const left = (kind) => cooling.get(kind)?.left ?? 0;
  const total = (kind) => cooling.get(kind)?.total ?? 0;
  const held = () => !!cur && cur.t < cur.release;
  const busy = () => !!cur;
  const may = (kind) => !held() && left(kind) <= 0 && !!skill(kind);

  function runCues() {
    const cues = cur.cues;
    while (cur.cue < cues.length && cues[cur.cue].at <= cur.t + 1e-6) {
      const c = cues[cur.cue++];
      if (c.clip) play(c.clip, c.fade ?? 0.1, c.from ?? 0);
      if (c.rate !== undefined) setRate(c.rate);
      if (c.beat && onBeat) onBeat(cur.kind, c.beat);
    }
  }

  function begin(kind, force) {
    const def = skill(kind);
    if (!def) return false;
    const hold = def.hold || null;
    cur = { kind, def, t: 0, cue: 0, cues: def.cues, release: hold ? Infinity : def.release, end: hold ? Infinity : def.end,
      hold, lifted: false, letDone: false, tag: null, force };      // (a recovery it cuts just stops: this cast's first clip takes her over)
    wish = null;
    if (!force && !hold) cooling.set(kind, { left: def.cooldown, total: def.cooldown });
    onCast(kind);
    runCues();
    return true;
  }

  function press(kind, { force = false } = {}) {
    if (force) return begin(kind, true);
    if (!skill(kind)) return false;
    if (may(kind)) return begin(kind, false);
    wish = { kind, age: 0 };
    return true;
  }

  // a held skill's button is lifted (or flicked with an optional tag): it is let go as soon as it may be (update)
  function lift(kind, tag) {
    if (cur && cur.kind === kind && cur.hold && !cur.letDone) {
      cur.lifted = true;
      if (tag !== undefined) cur.tag = tag;
    }
  }

  function update(dt) {
    for (const c of cooling.values()) c.left = Math.max(0, c.left - dt);
    if (cur) {
      cur.t += dt;
      const h = cur.hold;
      if (h && !cur.letDone && (cur.t >= h.from + h.most || (cur.lifted && cur.t >= h.from + (h.least || 0)))) {
        runCues();
        cur.letDone = true;
        const ov = (onLet ? onLet(cur.kind, cur.tag) : null) || null;
        const wind = (ov && ov.wind) || 0;
        const after = ov && ov.after !== undefined ? ov.after : h.after;
        const nextCues = ov && ov.cues !== undefined ? ov.cues : (h.cues || []);
        const cd = ov && ov.cooldown !== undefined ? ov.cooldown : cur.def.cooldown;
        cur.release = cur.t + wind;
        cur.end = cur.t + after;
        cur.cues = nextCues.map((c) => ({ ...c, at: c.at + cur.t }));
        cur.cue = 0;
        if (!cur.force) cooling.set(cur.kind, { left: cd, total: cd });
      }
      runCues();
      if (cur.t >= cur.end) { cur = null; onEnd(); }
    }
    if (wish) {
      if (may(wish.kind)) begin(wish.kind, false);
      else { wish.age += dt; if (wish.age > BUFFER) wish = null; }
    }
  }

  function cut() {
    if (!cur || held()) return false;
    cur = null;
    onEnd();
    return true;
  }

  function reset({ cooldowns = false } = {}) {
    const was = !!cur;
    cur = null; wish = null;
    if (cooldowns) cooling.clear();
    if (was) onEnd();
  }

  return {
    press, lift, update, held, busy, cut, left, total, reset,
    state: () => ({ kind: cur ? cur.kind : '', phase: !cur ? '' : held() ? 'windup' : 'recovery', t: cur ? cur.t : 0,
      release: cur ? cur.release : 0, wish: wish ? wish.kind : '', hold: !!(cur && cur.hold && !cur.letDone) }),
  };
}
