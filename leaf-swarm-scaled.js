/* ==========================================================================
   leaf-swarm-scaled.js  —  a shape of the leaf swarm boss drawn bigger (2 Dec 2026, for the leaf serpent's second form:
   serpent-rebirth.js; the leaf giant, 6 m on the swarm's own page, stands some 11 m in the green hall, where the serpent
   it comes out of was 100 m long). One job: the shape as it is made (leaf-swarm-giant.js and the rest, not changed),
   laid in the world bigger about where it stands.

     createSwarmForm(name, count, seed, { heightAt, scale })   (leaf-swarm-forms.js hands it here when `scale` is not 1)
       -> the same form, its every place, size, reach and step `scale` times as big

   HOW: the shape lives in a world of its own, `scale` times smaller about a point (where it stands as it comes up: its
   `enter`); everything it hands out is laid back into the real world about that point (its leaves' places and sizes,
   its heart, its eyes, its shadows' spots, its body, what its blows reach), and what it is handed is laid into its own
   (where she is, the ground under it: the real ground's height there, as small). So its feet stay planted on the real
   ground and stride as far as its legs are long, its leaves are as big as it is, it walks at her from `scale` times
   as far. Nothing of the shape's own numbers changes: at scale 1 nothing of this is used.
   ========================================================================== */
import * as THREE from 'three';

export function scaledForm(make, count, seed, opts) {
  const k = opts.scale, world = opts.heightAt || (() => 0);
  const pv = { x: 0, y: 0, z: 0 };                                     // (the point it is laid bigger about)
  const toW = (a, b) => pv[b] + (a - pv[b]) * k, toF = (a, b) => pv[b] + (a - pv[b]) / k;
  // the ground under it, in its own world: the real ground's height there, as small
  const heightAt = (x, z) => toF(world(toW(x, 'x'), toW(z, 'z')), 'y');
  const inner = make(count, seed, { ...opts, heightAt, scale: 1 });
  const lookF = new THREE.Vector3();
  // what it hands out, in the real world (made once, filled as they are asked for)
  const core = new THREE.Vector3(), focus = new THREE.Vector3(), place = { x: 0, z: 0 }, body = { x: 0, z: 0, r: 0 };
  const eyes = inner.eyes.map(() => ({ at: new THREE.Vector3(), size: 0 }));
  const contacts = (inner.contacts || []).map(() => ({ x: 0, z: 0, r: 0, k: 0 }));
  const v3 = (out, v) => out.set(toW(v.x, 'x'), toW(v.y, 'y'), toW(v.z, 'z'));
  const pt = (p) => [toW(p[0], 'x'), toW(p[1], 'y'), toW(p[2], 'z')];
  const mapEvent = (e) => {
    const o = { ...e };
    if (e.at) o.at = v3(new THREE.Vector3(), e.at);
    if (e.near) o.near = e.near.map(pt);
    if (e.dust) o.dust = e.dust.map(pt);
    for (const key of ['radius', 'hurt']) if (typeof e[key] === 'number') o[key] = e[key] * k;
    return o;
  };
  let listener = null;
  inner.onEvent = (e) => listener?.(mapEvent(e));
  const own = {
    scale: k, inner, pivot: pv,
    get place() { place.x = toW(inner.place.x, 'x'); place.z = toW(inner.place.z, 'z'); return place; },
    get core() { return v3(core, inner.core); },
    get focus() { return inner.focus ? v3(focus, inner.focus) : focus; },
    get eyes() { inner.eyes.forEach((e, i) => { v3(eyes[i].at, e.at); eyes[i].size = e.size * k; }); return eyes; },
    get contacts() { (inner.contacts || []).forEach((c, i) => { const o = contacts[i]; o.x = toW(c.x, 'x'); o.z = toW(c.z, 'z'); o.r = c.r * k; o.k = c.k; }); return contacts; },
    get body() { const b = inner.body; body.x = toW(b.x, 'x'); body.z = toW(b.z, 'z'); body.r = b.r * k; return body; },
    get height() { return inner.height * k; },
    get onEvent() { return listener; },
    set onEvent(f) { listener = f; },
    // where it comes up: there it is laid bigger about (the ground there); its own world meets the real one at that point
    enter(where = null, ...how) {
      if (where) { pv.x = where.x; pv.z = where.z; pv.y = world(where.x, where.z); }
      return inner.enter(where, ...how);
    },
    update(dt, look) {
      if (look) lookF.set(toF(look.x, 'x'), toF(look.y, 'y'), toF(look.z, 'z'));
      return inner.update(dt, look ? lookF : null);
    },
    write(P, D, S, V, A, Z, G) {
      inner.write(P, D, S, V, A, Z, G);
      for (let i = 0, n = Z.length; i < n; i++) {
        const i3 = i * 3;
        P[i3] = pv.x + (P[i3] - pv.x) * k; P[i3 + 1] = pv.y + (P[i3 + 1] - pv.y) * k; P[i3 + 2] = pv.z + (P[i3 + 2] - pv.z) * k;
        Z[i] *= k;
      }
    },
  };
  // anything else is the shape's own (its state, its heading, its blows, its look, ...)
  return new Proxy(inner, {
    get: (t, key) => (key in own ? own[key] : Reflect.get(t, key)),
    set: (t, key, v) => {
      if (key === 'onEvent') { listener = v; return true; }
      t[key] = v; return true;
    },
    has: (t, key) => key in own || key in t,
  });
}
