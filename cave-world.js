/* ==========================================================================
   cave-world.js  —  several rooms of the caves' kit as ONE underground, walked through with no loading (since 29 Nov 2026)

     const world = await createCaveWorld({ start: 'test', renderer, camera, onStep, onRoom, onRooms })
     scene.add(world.group)
     const level = world.level            her level: createPlayer({ level, ... }), as a room's own (cave-level.js)
     world.light.apply(scene)             the cave's light on her and on what goes with her (cave-light.js): one light, which
                                          reads the room she is in
     every frame: world.update(dt, camera, walker); world.setSprite(position, on)
     world.see(camera)                    what is drawn, worked out again for a camera set by hand (update does it for hers)
     world.room                           the room she is in (cave-room.js'); world.rooms: every room that is up, by name
     world.settled()                      a promise: nothing is being fetched or built any more
     onRoom(room)                         she has walked into another room; onRooms(): a room came up or went
     dress(room, name)                    (optional) the page's own changes to a room as it comes up, before her level is
                                          read off it (water dug by hand: cave-dig.js); what it gives back is called when the
                                          room is let go
     world.relevel(name, box)             a room's floor map changed while it is up (over the columns box: [i0, i1, j0, j1]):
                                          her level in it read off it again

   One job: to put rooms together. A room of the kit is baked alone, in the underground's one frame, and says where the
   next room joins: a mouth with "to" (tools/make-cave-room.py: an OPEN mouth. Both rooms' rock is the same straight
   throat there, their meshes end on the mouth's plane on the very same points, their light is the same dim and their
   floors bare, and each one's floor map and light run 2 m past the plane, so nothing here has to mend a seam). So:
     which rooms are up   the one she is in and the ones beyond its open mouths. Those are fetched and built while she
                          plays (a stage a frame), their shaders made before they are shown; until one is shown its
                          mouth is closed by the dark and she cannot go through. A room two mouths away is let go.
     whose a spot is      every room's own part of the underground is its bounds as far as its open mouths' planes. What
                          is asked about a spot (the floor, a wall, water, a roof) is answered by the room whose part it
                          is in; both rooms know the 2 m either side of a plane, so her steps across it find the same
                          ground from either
     her camera           goes on through an open mouth: where its line leaves a room by one, the next room takes it up
     her light            the one light patched onto her reads the room she is in; at a mouth both rooms' are the same
     what is drawn        a room beyond a mouth is seen only THROUGH that mouth (since 29 Nov 2026, the green hall and
                          the guardians' gate: two great rooms, each in the other's view from end to end). So each
                          frame: where no mouth to it is in the camera's view, nothing of it is drawn; and from further
                          off than SMALL m from the mouth, not its grass and flowers (through a door that far away they
                          are a few pixels of the room's own far colour). Nothing she can see changes; the room she is
                          in is always drawn whole
   Each room keeps its own ground, water, grass and look (cave-room.js builds it as it always did).
   Not here yet: water through a mouth; a room's things seen thinner from afar; rooms that differ in look meet with a
   visible change of fog and tint at the mouth (give two joined rooms one look, or a long dark throat).
   ========================================================================== */
import * as THREE from 'three';
import { createCaveRoom } from './cave-room.js';
import { createCaveLevel } from './cave-level.js';
import { createCaveLight } from './cave-light.js';

const AX = ['x', 'y', 'z'];
const SMALL = 70;             // m from a mouth: from further off, the room beyond is drawn without its grass and flowers

export async function createCaveWorld({ start = 'test', base = './assets/caves/', renderer = null, camera = null, onStep = async () => {}, onRoom = () => {}, onRooms = () => {}, dress = null } = {}) {
  const group = new THREE.Group();
  group.name = 'cave-world';
  const rooms = new Map();             // name -> { name, room, level, part, here, shown, plugs }
  const pending = new Map();           // name -> the promise of it
  let current = null, here = Infinity, gone = false;
  // a frame between a background room's stages, so building one never holds a frame long
  const frame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));

  // ---- a room's own part of the underground: its bounds, as far as its open mouths' planes
  const partOf = (L) => {
    const b = L.bounds, p = { lo: [b[0], b[1], b[2]], hi: [b[3], b[4], b[5]] };
    for (const m of L.mouths || []) if (m.open) { if (m.sign > 0) p.hi[m.axis] = Math.min(p.hi[m.axis], m.at[m.axis]); else p.lo[m.axis] = Math.max(p.lo[m.axis], m.at[m.axis]); }
    return p;
  };
  const inPart = (R, x, y, z) => x >= R.part.lo[0] && x <= R.part.hi[0] && z >= R.part.lo[2] && z <= R.part.hi[2] && (y !== y || !isFinite(y) || (y >= R.part.lo[1] - 2 && y <= R.part.hi[1] + 2));
  const roomAt = (x, y, z) => {
    if (current && inPart(current, x, y, z)) return current;
    for (const R of rooms.values()) if (R.shown && inPart(R, x, y, z)) return R;
    return current;
  };
  const openMouths = (R) => (R.room.layout.mouths || []).filter((m) => m.open);
  const beyond = (m) => { const N = rooms.get(m.to); return N && N.shown ? N : null; };
  // past a mouth's plane, within its opening (m; under 0: this side of it)
  const past = (m, x, z) => m.sign * ((m.axis === 0 ? x : z) - m.at[m.axis]);
  const inOpening = (m, x, y, z, slack = 0.3) => Math.abs((m.axis === 0 ? z : x) - m.at[m.axis === 0 ? 2 : 0]) <= (m.wide || 3.2) / 2 + slack && y >= m.at[1] - slack && y <= m.at[1] + (m.high || 3.2) + slack;
  // a spot past a mouth whose room is not up yet: closed (the dark stands in it)
  const closedAt = (R, x, z) => { for (const m of openMouths(R)) if (!beyond(m) && past(m, x, z) > -0.35 && Math.abs((m.axis === 0 ? z : x) - m.at[m.axis === 0 ? 2 : 0]) <= (m.wide || 3.2) / 2 + 1) return true; return false; };

  // ---- one room up: fetched, built, its shaders made, then shown
  async function raise(name, step) {
    if (rooms.has(name)) return rooms.get(name);
    if (pending.has(name)) return pending.get(name);
    const job = (async () => {
      const room = await createCaveRoom({ name, base, onStep: step });
      if (gone) { room.dispose(); return null; }
      const undress = dress ? await dress(room, name) : null;          // (the page's own changes to it, before her level is read off it)
      const R = { name, room, level: createCaveLevel(room), part: partOf(room.layout), here: NaN, shown: false, plugs: [], undress };
      // the dark in each open mouth, until the room beyond is shown
      for (const m of openMouths(R)) {
        const w = (m.wide || 3.2) + 1.6, h = (m.high || 3.2) + 1.2;
        const plug = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(room.fogColor.x, room.fogColor.y, room.fogColor.z), side: THREE.DoubleSide }));
        plug.material.userData.noCave = true;
        plug.position.set(m.at[0], m.at[1] + (m.high || 3.2) / 2, m.at[2]); plug.position[AX[m.axis]] += m.sign * 0.05;
        if (m.axis === 0) plug.rotation.y = Math.PI / 2;
        plug.name = 'cave-mouth-dark'; plug.userData.mouth = m;
        room.group.add(plug); R.plugs.push(plug);
      }
      room.group.visible = false;
      group.add(room.group);
      if (renderer && camera) {                             // (its shaders made before it is seen: no freeze as she walks in)
        room.group.visible = true;
        try { await renderer.compileAsync(room.group, camera); } catch (e) { renderer.compile(room.group, camera); }
        room.group.visible = false;
      }
      if (gone) { group.remove(room.group); if (undress) undress(); room.dispose(); return null; }
      rooms.set(name, R);
      room.group.visible = true; R.shown = true;
      pending.delete(name);
      refresh();
      return R;
    })();
    pending.set(name, job);
    job.catch((e) => { pending.delete(name); console.warn('cave-world: the room "' + name + '" did not come up', e); });
    return job;
  }
  function lower(R) {
    rooms.delete(R.name);
    group.remove(R.room.group);
    for (const p of R.plugs) { p.geometry.dispose(); p.material.dispose(); }
    if (R.undress) R.undress();
    R.room.dispose();
  }
  // what the level hands on as lists: every room's that is up (the same lists, refilled: the player and the sprite keep them)
  const colliders = [], crowns = [], trunks = [], places = [];
  function refresh() {
    colliders.length = crowns.length = trunks.length = places.length = 0;
    const order = current ? [current, ...[...rooms.values()].filter((R) => R !== current)] : [...rooms.values()];
    for (const R of order) {
      if (!R.shown) continue;
      colliders.push(...R.level.colliders); crowns.push(...(R.level.crowns || [])); trunks.push(...(R.level.cameraTrunks || []));
      for (const p of R.level.places) places.push({ ...p, room: R.name, title: R.room.layout.title || R.name });
    }
    for (const R of rooms.values()) for (const p of R.plugs) p.visible = !beyond(p.userData.mouth);
    onRooms();
  }
  // the rooms beyond the one she is in: brought up; the ones further than that: let go
  function around() {
    const keep = new Set([current.name]);
    for (const m of openMouths(current)) { keep.add(m.to); raise(m.to, frame).catch(() => {}); }
    for (const R of [...rooms.values()]) if (!keep.has(R.name)) lower(R);
    refresh();
  }

  // ---- her light: one light on her, reading the room she is in
  const light = createCaveLight({ volume: { data: new Uint8Array([40, 40, 40, 255]), nx: 1, ny: 1, nz: 1, x0: 0, y0: 0, z0: 0, cell: 1 } });

  // ---- the first room, before anything is shown
  current = await raise(start, onStep);
  here = typeof current.room.layout.spawn.y === 'number' ? current.room.layout.spawn.y : Infinity;
  light.use(current.room.light);
  around();

  // ---- her level: every question answered by the room whose part of the underground the spot is in
  const at = (y) => (y === undefined || y !== y ? here : (here = y));
  const ask = (name, none) => (x, z, y) => {
    y = at(y);
    const R = roomAt(x, y, z);
    R.here = y;
    return R.level[name] ? R.level[name](x, z, y) : none;
  };
  const footingIn = ask('footing', 'out');
  const level = {
    heightAt: (x, z) => {
      const R = roomAt(x, here, z);
      if (R.here !== here) { R.level.standAt(x, z, here); R.here = here; }      // (a room answers at the height it was last asked at: hers)
      return R.level.heightAt(x, z);
    },
    standAt: ask('standAt', 60), ceilAt: ask('ceilAt', 60), waterDepthAt: ask('waterDepthAt', 0), surfaceAt: ask('surfaceAt', 'stone'), slope: ask('slope', 0),
    footing: (x, z, y) => { const f = footingIn(x, z, y); return f === 'ground' && closedAt(roomAt(x, here, z), x, z) ? 'wall' : f; },
    confine: (p, from = null) => {
      const y = at(from && typeof from.y === 'number' ? from.y : typeof p.y === 'number' ? p.y : undefined);
      const o = from || p, R = roomAt(o.x, y, o.z);
      R.here = y;
      R.level.confine(p, from);
      if (from && closedAt(R, p.x, p.z) && !closedAt(R, from.x, from.z)) { p.x = from.x; p.z = from.z; }
    },
    // her camera: as far as the room it starts in lets it; where its line leaves that room by an open mouth, the next goes on
    cameraReach: (ox, oy, oz, dx, dy, dz, far) => {
      let R = roomAt(ox, oy, oz), t0 = 0;
      for (let hop = 0; hop < 3; hop++) {
        const px = ox + dx * t0, py = oy + dy * t0, pz = oz + dz * t0;
        const r = R.level.cameraReach(px, py, pz, dx, dy, dz, far - t0);
        let out = null;
        for (const m of openMouths(R)) {
          const d = m.sign * (m.axis === 0 ? dx : dz);
          if (d < 1e-5) continue;
          const t = -past(m, px, pz) / d;
          if (t < 0 || t > far - t0 || !inOpening(m, px + dx * t, py + dy * t, pz + dz * t)) continue;
          const N = beyond(m);
          if (N && N !== R && (!out || t < out.t)) out = { t, room: N };
        }
        if (!out || r < out.t - 0.3) return Math.min(far, t0 + r);
        t0 += out.t + 0.02; R = out.room;
      }
      return Math.min(far, t0);
    },
    ripple: (x, z, size, life, kind) => {
      const R = roomAt(x, here, z);
      if (!R.level.ripple) return;
      if (R.here !== here) { R.level.standAt(x, z, here); R.here = here; }
      R.level.ripple(x, z, size, life, kind);
    },
    colliders, crowns, cameraTrunks: trunks, places,
    spawn: { ...current.level.spawn }, radius: 1e4,
    get layers() { let k = 1; for (const R of rooms.values()) k = Math.max(k, R.level.layers || 1); return k; },
  };

  // ---- what is drawn: the room she is in; a room beyond, only where a mouth to it is in the camera's view (its opening
  // and the throat round it: her camera may stand in it), or the camera itself has gone through into it
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), box = new THREE.Box3(), mid = new THREE.Vector3();
  const inAir = (fm, x, y, z) => {
    const ix = Math.round((x - fm.x0) / fm.cell), iz = Math.round((z - fm.z0) / fm.cell);
    if (ix < 0 || iz < 0 || ix >= fm.nx || iz >= fm.nz) return true;
    const spanStride = fm.nx * fm.nz, N = fm.layers * spanStride;
    for (let q = ix * fm.nz + iz; q < N; q += spanStride) {
      const f = fm.fl[q];
      if (f === -32768) break;
      if (y >= f * 0.01 - 0.18 && y <= fm.ce[q] * 0.01 + 0.18) return true;
    }
    return false;
  };
  const RAY_U = [-0.42, -0.21, 0, 0.21, 0.42], RAY_V = [0.18, 0.5, 0.82];
  function mouthSeen(fm, c, m) {
    if (!fm) return true;
    const w = m.wide || 3.2, h = m.high || 3.2, step = Math.max(fm.cell * 0.8, 0.4);
    for (let vi = 0; vi < 3; vi++) {
      const ty = m.at[1] + h * RAY_V[vi];
      for (let ui = 0; ui < 5; ui++) {
        const u = RAY_U[ui] * w;
        const tx = m.at[0] + (m.axis === 0 ? 0 : u), tz = m.at[2] + (m.axis === 0 ? u : 0);
        const dx = tx - c.x, dy = ty - c.y, dz = tz - c.z, dist = Math.hypot(dx, dy, dz);
        if (dist <= 5.5) return true;
        const end = Math.max(0.6, dist - 1.2);
        let clear = true;
        for (let t = 0.6; t < end; t += step) {
          const s = t / dist;
          if (!inAir(fm, c.x + dx * s, c.y + dy * s, c.z + dz * s)) { clear = false; break; }
        }
        if (clear) return true;
      }
    }
    return false;
  }
  function see(cam) {
    cam.updateMatrixWorld();
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const c = cam.position, fm = current.room.floorMap;
    for (const R of rooms.values()) {
      if (!R.shown) continue;
      let seen = R === current || inPart(R, c.x, c.y, c.z), near = seen;
      if (!seen) for (const m of openMouths(current)) {
        if (m.to !== R.name) continue;
        const w = (m.wide || 3.2) / 2 + 1.5, h = m.high || 3.2, along = 2.5;
        box.min.set(m.at[0] - (m.axis === 0 ? along : w), m.at[1] - 1.5, m.at[2] - (m.axis === 0 ? w : along));
        box.max.set(m.at[0] + (m.axis === 0 ? along : w), m.at[1] + h + 1.5, m.at[2] + (m.axis === 0 ? w : along));
        if (!frustum.intersectsBox(box)) continue;
        const d = c.distanceTo(mid.set(m.at[0], m.at[1] + h / 2, m.at[2]));
        if (d > 5.5 && !mouthSeen(fm, c, m)) continue;
        seen = true;
        if (d < SMALL) near = true;
      }
      R.room.group.visible = seen;
      if (R.room.grass) R.room.grass.object.visible = near;
      if (R.room.flowers) R.room.flowers.object.visible = near;
    }
  }

  return {
    group, level, light, rooms, see,
    get room() { return current.room; },
    get name() { return current.name; },
    settled: async () => { while (pending.size) await Promise.allSettled([...pending.values()]); },
    // a room's floor map changed by the page (water dug by hand: cave-dig.js): her level in it read off it again, over the
    // columns that changed ([i0, i1, j0, j1]) where it can (cave-level.js' dug), else made anew
    relevel(name, box = null) {
      const R = rooms.get(name);
      if (!R) return false;
      if (!(box && R.level.dug && R.level.dug(box[0], box[1], box[2], box[3]))) R.level = createCaveLevel(R.room);
      R.here = NaN;
      refresh();
      return true;
    },
    setSprite(p, on = true) { light.setSprite(p, on); for (const R of rooms.values()) R.room.light.setSprite(p, on); },
    update(dt, cam, walker) {
      if (walker) {
        const R = roomAt(walker.x, walker.y, walker.z);
        if (R && R !== current) { current = R; light.use(R.room.light); around(); onRoom(R.room); }
      }
      for (const R of rooms.values()) if (R.shown) R.room.update(dt, cam, walker);
      if (cam) see(cam);
    },
    dispose() { gone = true; for (const R of [...rooms.values()]) lower(R); light.dispose(); },
  };
}
