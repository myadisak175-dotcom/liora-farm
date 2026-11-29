/* ==========================================================================
   leaf-swarm-brain.js  —  the leaf swarm boss fighting by itself: which of its blows, and when. One job: that; nothing
   here is drawn and nothing moves but through swarm.attack and swarm.change.

     createSwarmBrain({ swarm, seed }) -> brain
       brain.update(dt, her)     every frame; her: where she stands (Vector3)
       brain.on                  fighting by itself, or not (the page's button)
       brain.every               after how many blows it takes the next shape (0: it keeps its shape)
       brain.rest()              a breath before its next blow (after a button has made it strike, or changed it)

   How it chooses (a souls game's boss: what it does depends on how far she is, and it never does the same thing twice
   running): near her, its blows that strike close and all round; a little off, its slow, held blows and its strikes;
   far off, it comes at her (or keeps closing on her itself). Between two blows a breath of 1.4 to 2.2 s: her moment.
   ========================================================================== */
import { mulberry32 } from './stylized-nature.js';
import { SWARM_FORMS } from './leaf-swarm-forms.js';

// for each shape: how near is near and how far is far (m from its place to her), and what it does there (weights;
// what is left over to 100: nothing this time, it keeps coming)
const CHOICE = {
  giant: { near: 6, far: 11,
    close: { combo: 35, sweep: 30, blow: 20, delay: 15 }, mid: { rush: 30, delay: 25, blow: 25, combo: 20 }, away: { rush: 70 } },
  serpent: { near: 5, far: 11,
    close: { sweep: 40, combo: 30, blow: 30 }, mid: { blow: 30, combo: 30, delay: 25, sweep: 15 }, away: { rush: 70 } },
  storm: { near: 7, far: 12,
    close: { blow: 35, sweep: 35, delay: 15, combo: 15 }, mid: { combo: 40, delay: 30, rush: 30 }, away: { rush: 70 } },
};
const BREATH = [1.4, 2.2], FIRST = 1.6, AGAIN = 0.5;

export function createSwarmBrain({ swarm, seed = 5 } = {}) {
  const rnd = mulberry32(seed * 3301 + 17);
  let wait = FIRST, last = null, blows = 0, busy = false;
  const brain = { on: true, every: 4 };
  brain.rest = (s = FIRST) => { wait = Math.max(wait, s); };
  function pick(table) {
    let sum = 0;
    for (const [m, w] of Object.entries(table)) if (m !== last) sum += w;
    const left = Math.max(0, 100 - Object.values(table).reduce((a, b) => a + b, 0));
    let r = rnd() * (sum + left);
    for (const [m, w] of Object.entries(table)) { if (m === last) continue; if ((r -= w) < 0) return m; }
    return null;
  }
  brain.update = (dt, her) => {
    const f = swarm.form;
    // (a blow just over: its breath begins)
    if (busy && (f.state !== 'attack' || swarm.state !== 'formed')) { busy = false; wait = BREATH[0] + rnd() * (BREATH[1] - BREATH[0]); }
    if (!brain.on || swarm.state !== 'formed' || f.state !== 'idle') return;
    if ((wait -= dt) > 0) return;
    // its turn to take the next shape
    if (brain.every && blows >= brain.every) {
      blows = 0; last = null;
      swarm.change(SWARM_FORMS[(SWARM_FORMS.indexOf(f.name) + 1) % SWARM_FORMS.length]);
      wait = FIRST;
      return;
    }
    const c = CHOICE[f.name], d = Math.hypot(her.x - swarm.place.x, her.z - swarm.place.z);
    // (far off, it comes at her; just after coming at her, it strikes from where it is)
    const m = pick(d <= c.near ? c.close : d <= c.far || last === 'rush' ? c.mid : c.away);
    if (!m || !swarm.attack(m)) { wait = AGAIN; return; }
    last = m; blows++; busy = true;
  };
  return brain;
}
