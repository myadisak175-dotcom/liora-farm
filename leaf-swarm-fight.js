/* ==========================================================================
   leaf-swarm-fight.js  —  the leaf swarm boss's page made a fight (29 Nov 2026, of leaf-swarm.html: "เล่นดูแล้วไม่เห็นจะ
   สนุก เป็นเพราะอะไร"; told it was half a fight, the boss striking and she able to do nothing back nor to lose anything,
   she chose both halves together: "เริ่มเลย"): ก her spells strike it, it has HP, it takes its next shape as its HP goes
   (the giant, the serpent, the whirlwind), and it can be beaten; ข she has HP, a blow of its costs her by how hard it is,
   and when hers is gone the fight is lost. One job: those rules. Nothing is drawn here (the page draws the bars), nothing
   here moves her (player-hurt.js) or its leaves (leaf-swarm.js: struck, fall, reset).

     const fight = createSwarmFight({ swarm, brain, heightAt })   (brain: leaf-swarm-brain.js, rested as it starts over)
     fight.targets()          what her spells may strike now (magic-combo.js' targets: [{ pos, radius, height, hit }]): its
                              body as a column, or nothing while it changes shape or is down
     fight.update(dt)         every frame, after the swarm's (the column goes where its body is)
     fight.struck(power)      a blow of its reached her (the page judged that): { cost, hp, heavy, last }, or null (over)
     fight.restart(where)     both whole again; the giant comes up again at `where` ({ x, z, yaw })
     fight.toPhase(name)      (the page's 🛠 shape buttons) its HP set to the top of that shape's share, and that shape
     fight.boss: { hp, max, form, phase (0..2) }, fight.her: { hp, max }, fight.state: 'fight' | 'won' | 'lost'
     fight.onStrike(at, power, dir, kind)   a cast of hers struck it (at, dir: Vector3; the page knocks its leaves loose,
                              stops the world a moment, shakes the camera)
     fight.onPhase(form)      its HP has called up its next shape;  fight.onEnd(state)   'won' or 'lost'

   The numbers (FIGHT): its HP 90, a third to each shape, taken by a cast's power (an orb 1, the turning cast's wave 2,
   the finisher 4, the lance 2 to 8, a spear of the rain 0.6 to 1.3, the great spear 3 to 7; the leap off a run 1.5 and
   its ring 2). A shape's share used up, it takes its next shape as soon as its blow is over, and takes nothing until it
   has (so a third is never skipped). Her HP 100; a blow costs her 10 + 15 × its power (its blows 0.55 to 1.2: 18 to
   28, so four or five of them), and one of 0.75 or more throws her down (player-hurt.js).
   ========================================================================== */
import * as THREE from 'three';

export const FIGHT = {
  boss: 90, her: 100, shapes: ['giant', 'serpent', 'storm'],
  cost: [10, 15],        // a blow costs her cost[0] + cost[1] × its power
  heavy: 0.75,           // a blow this hard or harder throws her down
  // what her spells strike: a column round its body; r: how wide (m); at: how high she aims at it (m over its foot; a cast
  // aims at 0.62 of the column's height): the giant's chest, the serpent's coil, the whirlwind's middle
  aim: { giant: { r: 1.5, at: 3.6 }, serpent: { r: 1.9, at: 1.7 }, storm: { r: 1.7, at: 2.4 } },
};

export function createSwarmFight({ swarm, brain, heightAt = () => 0 }) {
  const boss = { hp: FIGHT.boss, max: FIGHT.boss, form: swarm.form.name, phase: 0 };
  const her = { hp: FIGHT.her, max: FIGHT.her };
  const target = { pos: new THREE.Vector3(), radius: 1.5, height: 5.8, hit: h => hit(h) };
  const live = [target], none = [];
  const at = new THREE.Vector3(), dir = new THREE.Vector3();
  let want = 0;                                                    // the shape its HP calls for (0..2)
  const share = FIGHT.boss / FIGHT.shapes.length;
  const floorOf = i => FIGHT.boss - share * (i + 1);               // the least HP shape i keeps until it has changed

  const fight = { boss, her, state: 'fight', onStrike: null, onPhase: null, onEnd: null };
  // may it be struck now: formed (not changing), not down, and the shape its HP calls for
  const open = () => fight.state === 'fight' && swarm.state === 'formed' && !swarm.dead && swarm.form.name === FIGHT.shapes[want];

  function place() {
    const f = swarm.form, b = swarm.body, a = FIGHT.aim[f.name] || FIGHT.aim.giant;
    const g = heightAt(b.x, b.z);
    let foot = g;
    if (f.name === 'giant') foot = g + Math.max(0, f.focus.y - g - 3.1);                 // (its leap: the column goes up with it)
    else if (f.name === 'storm') foot = Math.max(g, f.core.y - 2.0);                     // (hung up in the air: with it)
    target.pos.set(b.x, foot, b.z); target.radius = a.r; target.height = a.at / 0.62;
  }
  fight.targets = () => (open() ? live : none);

  // a cast of hers lands on it
  function hit(h) {
    if (!open()) return;                                           // (changing, down: nothing; a cast still flying bursts on it)
    const power = h.power || 1, a = FIGHT.aim[swarm.form.name] || FIGHT.aim.giant;
    const last = want === FIGHT.shapes.length - 1;
    boss.hp = Math.max(last ? 0 : floorOf(want), boss.hp - power);
    // where it struck: from above for the rain, else on the side of the column she cast from, at the height she aims at
    const c = target.pos;
    if (h.kind === 'rain' || h.kind === 'great') {
      const u = Math.random() * Math.PI * 2, r = Math.random() * a.r * 0.6;
      at.set(c.x + Math.cos(u) * r, c.y + target.height * 0.85, c.z + Math.sin(u) * r);
      dir.set(0, -1, 0);
    } else {
      dir.set(h.x || 0, 0, h.z || 0);
      if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
      dir.normalize();
      at.set(c.x - dir.x * a.r * 0.8, c.y + a.at, c.z - dir.z * a.r * 0.8);
    }
    if (fight.onStrike) fight.onStrike(at, power, dir, h.kind || '');
    if (boss.hp <= 0) end('won');
    else if (!last && boss.hp <= floorOf(want) + 1e-6) {
      want++;
      boss.phase = want;
      swarm.change(FIGHT.shapes[want]);                            // (in the middle of a blow: as soon as it is over)
      if (fight.onPhase) fight.onPhase(FIGHT.shapes[want]);
    }
  }

  function end(state) {
    if (fight.state !== 'fight') return;
    fight.state = state;
    if (state === 'won') swarm.fall();
    if (fight.onEnd) fight.onEnd(state);
  }

  fight.struck = power => {
    if (fight.state !== 'fight') return null;
    const p = power ?? 0.6;
    const cost = Math.round(FIGHT.cost[0] + FIGHT.cost[1] * p);
    her.hp = Math.max(0, her.hp - cost);
    const last = her.hp <= 0;
    const r = { cost, hp: her.hp, heavy: last || p >= FIGHT.heavy, last };
    if (last) end('lost');
    return r;
  };

  fight.update = () => {
    place();
    boss.form = swarm.form.name;
  };

  fight.restart = (where = null) => {
    boss.hp = boss.max; her.hp = her.max; want = 0; boss.phase = 0;
    fight.state = 'fight';
    swarm.reset(FIGHT.shapes[0], where);
    brain.rest(2.5);                                               // (whether it fights by itself again is the page's)
  };

  fight.toPhase = name => {
    const i = FIGHT.shapes.indexOf(name);
    if (i < 0 || fight.state !== 'fight') return;
    want = i; boss.phase = i;
    boss.hp = FIGHT.boss - share * i;
    swarm.change(name);
  };

  place();
  return fight;
}
