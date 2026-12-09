/* ==========================================================================
   rift-teleport.js  —  📍 ไปที่… through a door torn in the air (index.html ?rift=1; 9 Dec 2026)

   She sent a clip of a hole torn in space and walked through ("ทำ teleport แนวๆ นี้ได้ไหม") and chose for it to be the
   game's 📍 ไปที่… (and the map's ไปที่นี่, which is how she goes places: #414): a place picked there no longer takes
   her at once; a door tears open in the air before her (vfx-rift-door.js), through it is the place, seen as its view
   frames it, and she walks into it and comes out there, facing the way the place is seen. Tried behind ?rift=1 first.

   Both ways (the same day: "เดิน เข้าเดิน ออก ได้ดี ไหม", and she chose a door both ways that closes once she walks
   away): as she walks into it, a second door is there at the far side, facing back, and she steps out of it. Turned
   round, she sees through it where she came from, live, and may walk back into it, and come out of the first; and so
   on, back and forth. Once she walks further than PAIR.far from the door on her side (or picks another place), both
   close. A door never walked into closes by itself, as before.
   As it parts, the air round it breaks (vfx-rift-door.js) and her camera shakes a little (vfx-camera-juice.js: the
   kit's shake, nothing else of it); and it is heard (rift-sounds.js).

     const rt = createRiftTeleport({ level, player, camera, renderer, scene, sprite, sounds });   the doors are put in
                                                          the scene here (sprite: the one that goes with her, carried
                                                          with her; sounds: the game's step-sounds.js, for its
                                                          AudioContext and how loud; both may be null)
     createTeleportMenu({ …, onPick: v => rt.go(v) })    true: a door is opening (or one is taking her); false: no room
     createGameMap({ …, onPick: v => rt.go(v) })         for one before her (a wall, a drop, deep water): the menu (or the
                                                          map) takes her at once, as before
     every frame, right after player.update(dt): rt.update(dt)
     right before the frame is drawn: rt.draw()           (the place, drawn into the door's window; its picture follows
                                                          the screen's size and resolution by itself; her camera shaken)
     right after it is drawn: rt.drawn()                  (while the window fills the whole screen, nothing but it is
                                                          drawn in the frame: rt.draw hides the rest, rt.drawn shows it)
     rt.warm()                                            in the page's warm-up
     rt.objects                                           the two doors' objects (for the page's warm-up)
     rt.doors, rt.rift                                    the two doors (vfx-rift-door.js); the one that matters now, for tests
     rt.heard                                             its sounds (rift-sounds.js; null without the game's sounds)

   One job: where the doors open and where they lead, which window is drawn, and her and her camera carried across when
   she is through.
   ========================================================================== */
import * as THREE from 'three';
import { createVfxRiftDoor } from './vfx-rift-door.js';
import { createVfxCameraJuice } from './vfx-camera-juice.js';
import { createRiftSounds } from './rift-sounds.js';

const DOOR = {
  ahead: [2.4, 1.8],    // m before her, the way her camera looks, that it opens (the nearer one where the first has no room)
  half: 1.1,            // m: its foot's half width (nothing solid within this of its middle line)
  step: 1.0,            // m: her ground and its foot may differ by no more than this (no door over a drop, none on a wall)
  rough: 0.9,           // m: nor its foot be steeper than this across its width
  deep: 0.6,            // m of water at its foot: too deep for her to walk into it
  out: 1.1,             // m before the place's own point that its far side stands: she walks out of it and is there
};
const PAIR = { far: 14 };                     // m from the door on her side that she walks, and both close
const SHAKE = { split: 0.42 };                // how hard her camera shakes as it parts (the kit's trauma: a light one)
const LIGHTER = { far: 200, small: 40 };      // the window's picture: no grove further off than this, no flowers, ferns or tufts (m)
const EDGES = { far: 90, small: 25 };         // the world at the screen's edges while the window all but fills it (the sweep's end)

export function createRiftTeleport({ level, player, camera, renderer, scene, sprite = null, sounds = null }) {
  const H = (x, z) => level.heightAt(x, z);
  // (its window's picture at the screen's own resolution: drawn only where the window is, and as she goes through, the
  // window's picture and the world's are the same, not a softer one giving way to a sharper). The two share one picture:
  // only one window is drawn a frame
  const first = createVfxRiftDoor({ heightAt: H, viewScale: 1 });
  const second = createVfxRiftDoor({ heightAt: H, viewScale: 1, view: first.view });
  const doors = [first, second];
  for (const d of doors) scene.add(d.object);
  const other = (d) => (d === first ? second : first);
  const juice = createVfxCameraJuice({ heightAt: H });          // (its shake only: its object is not put in the scene)
  const heard = sounds ? createRiftSounds({ context: () => sounds.context, volume: sounds.volume }) : null;
  const grass = level.grass && level.grass.userData && level.grass.userData.follow ? level.grass.userData : null;
  const prev = new THREE.Vector3(), at = new THREE.Vector3(), to = new THREE.Vector3(), tmp = new THREE.Vector3(), look = new THREE.Vector3();
  let prevSet = false, held = false, paired = false, shaken = false;
  let shown = null;                  // the door whose window is drawn this frame
  const size = new THREE.Vector2(), sized = new THREE.Vector2();
  const covered = [];                // what draw() hid behind the window for the frame (drawn() shows it again)
  let grassWas = -1;                 // the grass's own thickness, while draw() has it thinner (drawn() puts it back)
  const showCovered = () => {
    for (const o of covered) o.visible = true;
    covered.length = 0;
    if (grassWas > 0 && grass) { grass.setDensity(grassWas); grassWas = -1; }
  };

  // is the ground at a door's foot fit for one? (x, z its middle; (rx, rz) its width's way)
  const solid = (x, z, r) => (level.colliders || []).some(([cx, cz, cr, lo, hi]) => {
    if (lo !== undefined && (player.position.y < lo - 0.5 || (hi !== undefined && player.position.y > hi + 0.5))) return false;
    return Math.hypot(x - cx, z - cz) < cr + r;
  });
  function room(x, z, rx, rz) {
    const y = H(x, z), p = player.position;
    if (Math.abs(y - p.y) > DOOR.step) return false;
    const yl = H(x - rx * DOOR.half, z - rz * DOOR.half), yr = H(x + rx * DOOR.half, z + rz * DOOR.half);
    if (Math.abs(yl - y) > DOOR.rough || Math.abs(yr - y) > DOOR.rough) return false;
    if (level.waterDepthAt && level.waterDepthAt(x, z, p.y) > DOOR.deep) return false;
    for (let k = -1; k <= 1; k++) if (solid(x + rx * DOOR.half * k, z + rz * DOOR.half * k, 0.35)) return false;
    // and nothing solid between her and it
    for (let f = 0.35; f < 1; f += 0.3) if (solid(p.x + (x - p.x) * f, p.z + (z - p.z) * f, 0.25)) return false;
    return true;
  }

  // A door to view v ({ x, z, yaw }): opened before her, leading to v. false: no room for one here
  function go(v) {
    if (doors.some((d) => d.phase === 'sweep')) return true;      // (one is taking her already)
    const yaw = player.camYaw + Math.PI;                          // the way her camera looks
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const p = player.position;
    let found = false;
    for (const d of DOOR.ahead) {
      const x = p.x + fx * d, z = p.z + fz * d;
      if (room(x, z, rx, rz)) { at.set(x, H(x, z), z); found = true; break; }
    }
    if (!found) return false;
    const tx = Math.sin(v.yaw), tz = Math.cos(v.yaw);
    const ox = v.x - tx * DOOR.out, oz = v.z - tz * DOOR.out;
    to.set(ox, H(ox, oz), oz);
    for (const d of doors) d.clear();                             // (a pair standing: both gone, the new one opens)
    paired = false;
    first.open({ at, yaw, to, toYaw: v.yaw });
    prevSet = false;
    return true;
  }

  function beat(d, name, data) {
    if (heard) heard.beat(name, d);
    if (name === 'split') juice.impulse(null, { strength: SHAKE.split, fovPunch: 0 });
    else if (name === 'take') {
      // she walks into it: the way out is there at the far side, facing back and leading here (fading in as the door
      // comes over her: by the time she is through it stands round her, seen from behind), and this one stays
      const o = other(d);
      if (o.phase !== 'open') {
        o.clear();
        o.open({ at: d.to, yaw: d.toYaw + Math.PI, to: d.at, toYaw: d.yaw + Math.PI, wide: true, hold: Infinity });
        o.alpha = 0;
      }
      o.keep = true; o.hold = Infinity;
      d.keep = true; d.hold = Infinity;
      paired = true;
    } else if (name === 'through') {
      // she is through: she and her camera carried by the door's move in this very frame (the window was the whole
      // screen: the picture does not change), facing the way the place is seen, going on as she was (player-moves.js: carry)
      if (player.carry) player.carry(data.matrix, data.turn);
      else {                                                      // (the plain walker, ?move=0: put there, her camera after her)
        const pos = data.map(player.position, tmp);
        const camYaw = player.camYaw + data.turn, pitch = player.camPitch, dist = player.camDist;
        player.teleport(pos.x, pos.z, player.heading + data.turn, pos.y);
        player.setView(camYaw, pitch, dist);
        camera.updateMatrixWorld();
        camera.matrixWorld.premultiply(data.matrix).decompose(camera.position, camera.quaternion, camera.scale);
        camera.updateMatrixWorld();
      }
      // the sprite with her, where it was beside her (it sees her warp and is glad: sprite-companion.js)
      if (sprite) for (const o of [sprite.object, sprite.shadow]) if (o) { o.position.applyMatrix4(data.matrix); o.rotation.y += data.turn; o.updateMatrixWorld(true); }
      other(d).alpha = 1;
      prevSet = false;
    }
  }
  for (const d of doors) d.onBeat = (name, data) => beat(d, name, data);

  const rift = () => shown || doors.find((d) => d.phase === 'sweep') || doors.find((d) => d.isActive()) || first;

  return {
    doors,
    heard,
    objects: doors.map((d) => d.object),
    get rift() { return rift(); },
    go,
    update(dt) {
      if (covered.length) showCovered();                          // (shown again, should a frame have been cut short)
      juice.update(dt, camera);                                   // (the shake: put on her camera round the frame's drawing)
      if (heard && heard.volume !== sounds.volume) heard.volume = sounds.volume;      // (as loud as her own sounds are set)
      shown = null;
      if (!doors.some((d) => d.isActive())) {
        prevSet = false; paired = false;
        if (held) { held = false; if (level.holdPictures) level.holdPictures(false); }
        if (heard) heard.update(dt, camera, doors);
        return;
      }
      // she goes through one on her feet (not in a jump, a blink, a climb or a swim), into its face. Not in the frame
      // after she came through one (where she was a frame ago is the other side of the world: walking on out of the far
      // door must not read as walking into it)
      if (prevSet && (player.mode === undefined || player.mode === 'ground')) {
        for (const d of doors) if (d.passable && d.enter(player.position, prev, true)) break;
      }
      prev.copy(player.position); prevSet = true;
      for (const d of doors) d.update(dt, camera);
      // the way out fades in as the door comes over her
      const sweeping = doors.find((d) => d.phase === 'sweep');
      if (sweeping) { const o = other(sweeping); o.alpha = Math.max(o.alpha, sweeping.sweepT); }
      // a pair closes once she has walked away from the door on her side (the nearer of the two)
      if (paired && !sweeping) {
        const p = player.position;
        const near = Math.min(...doors.filter((d) => d.isActive()).map((d) => Math.hypot(p.x - d.at.x, p.z - d.at.z)));
        if (!doors.every((d) => d.isActive())) paired = false;
        else if (near > PAIR.far) { for (const d of doors) { d.keep = false; d.shut(); } paired = false; }
      }
      // one window is drawn a frame: the one that takes the most of her screen (the other is its dark)
      for (const d of doors) if (d.needsView && (!shown || d.share > shown.share)) shown = d;
      for (const d of doors) if (d !== shown) d.dim();
      // while a picture of the world is drawn for a door, the water's mirror is held (hill-village-level.js:
      // holdPictures; what it last showed stays on the water: the world drawn a third time is more than a frame may cost,
      // by the falls), and as one sweeps over her camera the picture under the water too (the world round the window is
      // all but hidden by then)
      const hold = sweeping ? 'all' : (shown || doors.some((d) => d.needsSnap)) ? 'mirror' : false;
      if (hold !== held && level.holdPictures) { held = hold; level.holdPictures(hold); }
      if (heard) heard.update(dt, camera, doors);
    },
    draw() {
      juice.applyCamera(camera); shaken = true;                   // (the shake; drawn() takes it off)
      // what lies behind the air round a door as it breaks (before its window has a picture of its own): drawn lighter,
      // as a window's picture is (it is seen only through the broken air, shifted, at half the screen's resolution)
      for (const d of doors) if (d.needsSnap) d.renderSnap(renderer, scene, camera, {
        hide: doors.filter((o) => o !== d).map((o) => o.object),
        onView: (snapCam, share) => {
          if (grass) { grassWas = grass.density; grass.setDensity(Math.max(0.25, Math.min(1, share * 0.85)) * grassWas); }
          // (her own camera, narrowed: the water as she sees it, its groves and small things as a window's are)
          if (level.lookFrom) level.lookFrom(snapCam, false, LIGHTER);
        },
        onDone: () => {
          if (grass && grassWas > 0) { grass.setDensity(grassWas); grassWas = -1; }
          if (level.lookFrom) level.lookFrom(camera, false, null);
        },
      });
      const rf = shown;
      if (!rf || !rf.needsView) return;
      renderer.getDrawingBufferSize(size);                        // (its picture: a share of the screen's, kept so)
      if (size.x !== sized.x || size.y !== sized.y) { sized.copy(size); for (const d of doors) d.setSize(size.x, size.y, 1); }
      // the other door: in this window only as this one rushes over her camera (she comes out of it then: its back is
      // seen round her, as it will be once she is through); never its window (its picture is this one's)
      const o = other(rf);
      o.blind(true);
      rf.renderView(renderer, scene, camera, {
        carry: [player.object, sprite && sprite.object, sprite && sprite.shadow],
        hide: rf.rushing ? [] : [o.object],
        // the place is drawn as it is seen from there: the grass that grows round her grows round where she will be, and
        // the level chooses its groves, leaves and falls for that view (hill-village-level.js: lookFrom); put back after
        onView: (viewCam, map) => {
          if (grass) {
            map(player.position, tmp); viewCam.getWorldDirection(look); grass.follow(tmp, look);
            // its grass as thick as the share of the screen it is seen on calls for (the blades left are made wider so
            // the carpet stays closed: stylized-grassfield.js, setDensity); the world's own put back by drawn()
            grassWas = grass.density;
            grass.setDensity((rf.covers ? 1 : Math.max(0.25, Math.min(1, rf.share * 0.85))) * grassWas);
          }
          // as the water's mirror is drawn: lighter far off, where a window this size cannot show it (no grove further
          // off than 200 m, no flowers, ferns or tufts further off than 40 m)
          if (level.lookFrom) level.lookFrom(viewCam, true, LIGHTER);
        },
        onDone: () => {
          // (the world round the window as it rushes over her camera, drawn over everything: what is left of it at the
          // screen's edges, for the few frames before the window fills the screen, with its grass thin, and once the
          // window all but fills the screen, without its far groves and small things)
          if (grass) { grass.follow(player.position, player.lookDir); grass.setDensity(grassWas * (rf.rushing ? 0.25 : 1)); }
          if (level.lookFrom) level.lookFrom(camera, false, rf.rushing && rf.share > 0.9 ? EDGES : null);
        },
      });
      o.blind(false);
      // the window fills her screen (it is sweeping over her camera): the world behind it is not drawn this frame
      // (its lights stay: hidden, every shader in sight would be made again for the scene without them)
      if (rf.covers) for (const c of scene.children) if (c !== rf.object && c.visible && !c.isLight) { c.visible = false; covered.push(c); }
    },
    drawn() {
      showCovered();
      if (shaken) { juice.restoreCamera(camera); shaken = false; }
    },
    warm() {
      renderer.getDrawingBufferSize(sized);
      for (const d of doors) { d.setSize(sized.x, sized.y, 1); d.warm(renderer); }
    },
  };
}
