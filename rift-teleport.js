/* ==========================================================================
   rift-teleport.js  —  📍 ไปที่… through a door torn in the air (index.html ?rift=1; 9 Dec 2026)

   She sent a clip of a hole torn in space and walked through ("ทำ teleport แนวๆ นี้ได้ไหม") and chose for it to be the
   game's 📍 ไปที่…: a place picked there no longer takes her at once; a door tears open in the air before her
   (vfx-rift-door.js), through it is the place, seen as its view frames it, and she walks into it and comes out there,
   facing the way the place is seen. Tried behind ?rift=1 first.

     const rt = createRiftTeleport({ level, player, camera, renderer, scene, sprite });   the door is put in the scene here
                                                          (sprite: the one that goes with her, carried with her; may be null)
     createTeleportMenu({ …, onPick: v => rt.go(v) })    true: a door is opening (or one is taking her); false: no room
                                                          for one before her (a wall, a drop, deep water): the menu takes
                                                          her at once, as before
     every frame, right after player.update(dt): rt.update(dt)
     right before the frame is drawn: rt.draw()           (the place, drawn into the door's window; its picture follows
                                                          the screen's size and resolution by itself)
     right after it is drawn: rt.drawn()                  (while the window fills the whole screen, nothing but it is
                                                          drawn in the frame: rt.draw hides the rest, rt.drawn shows it)
     rt.warm()                                            in the page's warm-up
     rt.rift                                              the door (vfx-rift-door.js): its phase, for tests

   One job: where the door opens and where it leads, and her and her camera carried across when she is through.
   ========================================================================== */
import * as THREE from 'three';
import { createVfxRiftDoor } from './vfx-rift-door.js';

const DOOR = {
  ahead: [2.4, 1.8],    // m before her, the way her camera looks, that it opens (the nearer one where the first has no room)
  half: 1.1,            // m: its foot's half width (nothing solid within this of its middle line)
  step: 1.0,            // m: her ground and its foot may differ by no more than this (no door over a drop, none on a wall)
  rough: 0.9,           // m: nor its foot be steeper than this across its width
  deep: 0.6,            // m of water at its foot: too deep for her to walk into it
  out: 1.1,             // m before the place's own point that its far side stands: she walks out of it and is there
};

export function createRiftTeleport({ level, player, camera, renderer, scene, sprite = null }) {
  const H = (x, z) => level.heightAt(x, z);
  // (its window's picture at the screen's own resolution: drawn only where the window is, and as she goes through, the
  // window's picture and the world's are the same, not a softer one giving way to a sharper)
  const rift = createVfxRiftDoor({ heightAt: H, viewScale: 1 });
  scene.add(rift.object);
  const grass = level.grass && level.grass.userData && level.grass.userData.follow ? level.grass.userData : null;
  const prev = new THREE.Vector3(), at = new THREE.Vector3(), to = new THREE.Vector3(), tmp = new THREE.Vector3(), look = new THREE.Vector3();
  let prevSet = false;
  const size = new THREE.Vector2(), sized = new THREE.Vector2();
  const covered = [];                // what draw() hid behind the window for the frame (drawn() shows it again)
  let grassWas = -1;                 // the grass's own thickness, while draw() has it thinner (drawn() puts it back)
  const showCovered = () => {
    for (const o of covered) o.visible = true;
    covered.length = 0;
    if (grassWas > 0 && grass) { grass.setDensity(grassWas); grassWas = -1; }
  };

  // Things wholly behind the window (sh: rift.shade): each drawn piece of the scene whose ball is past the window's plane
  // and whose picture on the screen falls wholly within its inside. Only what three would cull by its ball (frustumCulled)
  const ball = new THREE.Sphere(), vp = new THREE.Vector3(), pvM = new THREE.Matrix4();
  function inQuad(q, x, y) {
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const ax = q[i * 2], ay = q[i * 2 + 1], bx = q[((i + 1) % 4) * 2], by = q[((i + 1) % 4) * 2 + 1];
      const c = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
      if (c === 0) continue;
      if (sign === 0) sign = Math.sign(c); else if (Math.sign(c) !== sign) return false;
    }
    return true;
  }
  function hideBehind(sh) {
    const e = camera.projectionMatrix.elements, px = e[0], py = e[5];
    pvM.copy(camera.matrixWorldInverse);
    const walk = (o) => {
      if (!o.visible || o === rift.object || o.isLight) return;
      if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.frustumCulled) {
        let bs = null;
        if (o.boundingSphere !== undefined) { if (o.boundingSphere === null && o.computeBoundingSphere) o.computeBoundingSphere(); bs = o.boundingSphere; }
        else if (o.geometry) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); bs = o.geometry.boundingSphere; }
        if (bs && bs.radius > 0) {
          ball.copy(bs).applyMatrix4(o.matrixWorld);
          if (sh.plane.distanceToPoint(ball.center) > ball.radius) {
            vp.copy(ball.center).applyMatrix4(pvM);
            const z = -vp.z - ball.radius;                         // its nearest depth before her camera
            if (z > 0.2) {
              const x = (px * vp.x) / -vp.z, y = (py * vp.y) / -vp.z, rx = px * ball.radius / z, ry = py * ball.radius / z;
              if (inQuad(sh.quad, x - rx, y - ry) && inQuad(sh.quad, x + rx, y - ry) && inQuad(sh.quad, x + rx, y + ry) && inQuad(sh.quad, x - rx, y + ry)) {
                o.visible = false; covered.push(o); return;
              }
            }
          }
        }
      }
      const ch = o.children;
      for (let i = 0; i < ch.length; i++) walk(ch[i]);
    };
    const ch = scene.children;
    for (let i = 0; i < ch.length; i++) walk(ch[i]);
  }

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
    if (rift.phase === 'sweep') return true;                      // (one is taking her already)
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
    rift.clear();
    rift.open({ at, yaw, to, toYaw: v.yaw });
    prevSet = false;
    return true;
  }

  rift.onBeat = (name, data) => {
    if (name !== 'through') return;
    // she is through: she and her camera carried by the door's move in this very frame (the window was the whole
    // screen: the picture does not change), facing the way the place is seen, going on as she was (player-moves.js: carry)
    if (player.carry) player.carry(data.matrix, data.turn);
    else {                                                        // (the plain walker, ?move=0: put there, her camera after her)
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
    prevSet = false;
  };

  return {
    rift,
    go,
    update(dt) {
      if (covered.length) showCovered();                          // (shown again, should a frame have been cut short)
      if (!rift.isActive()) { prevSet = false; return; }
      // she goes through it on her feet (not in a jump, a blink, a climb or a swim)
      if (rift.passable && (player.mode === undefined || player.mode === 'ground')) rift.enter(player.position, prevSet ? prev : null, true);
      prev.copy(player.position); prevSet = true;
      rift.update(dt, camera);
    },
    draw() {
      if (!rift.needsView) return;
      renderer.getDrawingBufferSize(size);                        // (its picture: a share of the screen's, kept so)
      if (size.x !== sized.x || size.y !== sized.y) { sized.copy(size); rift.setSize(size.x, size.y, 1); }
      rift.renderView(renderer, scene, camera, {
        carry: [player.object, sprite && sprite.object, sprite && sprite.shadow],
        // the place is drawn as it is seen from there: the grass that grows round her grows round where she will be, and
        // the level chooses its groves, leaves and falls for that view (hill-village-level.js: lookFrom); put back after
        onView: (viewCam, map) => {
          if (grass) {
            map(player.position, tmp); viewCam.getWorldDirection(look); grass.follow(tmp, look);
            // its grass as thick as the share of the screen it is seen on calls for (the blades left are made wider so
            // the carpet stays closed: stylized-grassfield.js, setDensity); the world's own, round her, thinned as it
            // is hidden (drawn() puts it back)
            grassWas = grass.density;
            grass.setDensity(Math.max(0.25, Math.min(1, rift.share * 1.25)) * grassWas);
          }
          if (level.lookFrom) level.lookFrom(viewCam, true);
        },
        onDone: () => {
          if (grass) { grass.follow(player.position, player.lookDir); grass.setDensity(grassWas * (rift.phase === 'sweep' ? Math.max(0.25, Math.min(1, 1.15 - rift.share)) : 1)); }
          if (level.lookFrom) level.lookFrom(camera, false);
        },
      });
      // the window fills her screen (it is sweeping over her camera): the world behind it is not drawn this frame
      // (its lights stay: hidden, every shader in sight would be made again for the scene without them)
      if (rift.covers) { for (const o of scene.children) if (o !== rift.object && o.visible && !o.isLight) { o.visible = false; covered.push(o); } return; }
      // nor anything that stands wholly behind the window, where it surely hides it
      const sh = rift.shade(camera);
      if (sh) hideBehind(sh);
    },
    drawn: showCovered,
    warm() { renderer.getDrawingBufferSize(sized); rift.setSize(sized.x, sized.y, 1); rift.warm(renderer); },
  };
}
