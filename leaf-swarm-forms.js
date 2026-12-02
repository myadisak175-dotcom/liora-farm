/* ==========================================================================
   leaf-swarm-forms.js  —  the shapes the leaf swarm boss takes, and the blows each has: one job, to hand leaf-swarm.js
   the shape it asks for. Each shape is a file of its own:
     leaf-swarm-giant.js     a hunched giant of leaves 6 m high, fists like boulders
     leaf-swarm-serpent.js   a great snake of leaves, its front raised like a cobra's, a hood that spreads
     leaf-swarm-storm.js     a whirlwind of leaves 8.5 m high
   (leaf-swarm-kit.js: what they are built with.) And one shape that is not in the fight's turn of three, a place's own:
     leaf-swarm-coil.js      a great snake of leaves coiled round arches of rock, its neck hanging, its head over the ground
                             (it needs its perch: createSwarmForm('coil', count, seed, { heightAt, perch }))

     createSwarmForm(name, count, seed, { heightAt, scale, ...a shape's own }) -> form
       scale                                 (since 2 Dec 2026) the shape drawn this many times as big, its every place,
                                             leaf, step and reach (leaf-swarm-scaled.js); left out or 1: as it is made
       form.place {x, z}, form.heading       where it stands in the world, the way it faces (it turns after her)
       form.enter(where)                     comes up (where: { x, z, yaw }: in the place of the shape it was)
       form.attack(move) -> bool             one of SWARM_MOVES (false while it is busy)
       form.update(dt, look)                 every frame; look (Vector3): her eyes
       form.write(P, D, S, V, A, Z, G)       each leaf's place, way, way across, way out of the body, shade, size, grip
       form.state 'idle' | 'enter' | 'attack', form.move, form.beat (what it is doing, in Thai), form.body { x, z, r }
       form.onEvent(e)                       set by the swarm: { type: 'hit' | 'bite' | 'swing' | 'trail' | 'volley' |
                                             'step', at, near (where it strikes), dust, radius, hurt (how far from there
                                             it reaches), power, move, ring (s its ring of blades takes to run out) }

   Every shape has the same five blows, each its own way (a souls game's boss: read by its wind-up, tracking her while it
   winds up, committed once it goes):
     blow    its great blow                      combo   blows in a row, the last after a breath
     delay   a wind-up held longer than she expects   rush    at her from afar
     sweep   all round it
   ========================================================================== */
import { createGiant, GIANT_MOVES } from './leaf-swarm-giant.js';
import { createSerpent, SERPENT_MOVES } from './leaf-swarm-serpent.js';
import { createStorm, STORM_MOVES } from './leaf-swarm-storm.js';
import { createCoil, COIL_MOVES } from './leaf-swarm-coil.js';
import { scaledForm } from './leaf-swarm-scaled.js';

export const SWARM_FORMS = ['giant', 'serpent', 'storm'];
export const SWARM_FORM_NAMES = { giant: 'ยักษ์', serpent: 'งู', storm: 'พายุ', coil: 'งูรัดซุ้ม' };
export const SWARM_MOVES = ['blow', 'combo', 'delay', 'rush', 'sweep'];
export const SWARM_MOVE_NAMES = { blow: 'โจมตี', combo: 'คอมโบ', delay: 'หน่วงจังหวะ', rush: 'พุ่งเข้าหา', sweep: 'กวาดรอบตัว' };
export const FORM_MOVES = { giant: GIANT_MOVES, serpent: SERPENT_MOVES, storm: STORM_MOVES, coil: COIL_MOVES };

export function createSwarmForm(name, count, seed = 1, opts = {}) {
  if (opts.scale && opts.scale !== 1) return scaledForm((n, s, o) => createSwarmForm(name, n, s, o), count, seed, opts);
  if (name === 'giant') return createGiant(count, seed, opts);
  if (name === 'serpent') return createSerpent(count, seed, opts);
  if (name === 'storm') return createStorm(count, seed, opts);
  if (name === 'coil') return createCoil(count, seed, opts);
  throw new Error('no such form: ' + name);
}
