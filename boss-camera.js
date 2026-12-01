/* ==========================================================================
   boss-camera.js  —  the camera of a fight with a great boss, as God of War's (1 Dec 2026; the user, of the green hall's
   leaf serpent, with a picture of God of War's hydra: "ทำมุมมองแบบ god of war"). One job: where the camera is while she
   fights something far bigger than her: low behind her and well back, looking up past her at it, so it towers over the
   picture and she is small at its foot; on a rail round the boss as she goes round it (slower than she does: it swings
   after her heavily); further out when the boss is higher or nearer than the picture holds; over a stone in its way
   rather than in front of it; turned a little by her finger, and back again when she lets go (in the rest of the game
   she turns the camera herself: player-camera.js; here it is held only while the fight is on).

     const cam = createBossCamera({ camera, player, level })
     cam.update(dt, { focus, anchor, on })   every frame, after the player's (it moved the follow camera: this eases from
                                             there). focus (Vector3): the boss's head; anchor ({ x, z }): the middle of the
                                             boss on the ground, what the rail goes round; on: the fight is on (the camera
                                             is the boss's, eased in and out over a second). Her stick goes the way this
                                             camera looks (the follow camera is turned to match it)
     cam.weight                              0..1: how much the camera is the boss's now
     cam.frame(focus, anchor, out)           where the boss's camera would stand this moment (out.position, out.target),
                                             with no easing: for a cut scene to end on, so the fight's camera takes up from it
     cam.start(position, target)             the boss's camera from there at once (after a cut scene)
   ========================================================================== */
import * as THREE from 'three';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const BOSS_CAMERA = {
  back: 8.5,              // m behind her, at the least
  side: 0.32,             // rad off the line from the boss through her (over her shoulder): the boss seen turned a little, not face on
  backMax: 26,            // m: no further out than this
  low: 1.45,              // m over her feet: below her eyes, looking up
  chest: 1.25,            // m: her chest, where the line to the camera starts
  feet: 0.13,             // of the picture's height: her feet this far over its bottom edge
  top: 0.07,              // and the boss's head this far under its top, at the least (else further out)
  headroom: 2.4,          // m over the boss's head counted into the picture
  swing: 2.0,             // rad/s: how quickly the rail swings round after her
  ease: 3.6, easeLook: 4.6,   // how quickly the camera and where it looks follow (rad/s)
  lift: [1.5, 3, 4.5],    // m: lifted over what stands in its way, before it is brought in
  turn: 0.5, tilt: 0.3,   // rad: how far her finger turns it and tilts it
  back2: 0.45,            // s: how quickly it goes back once her finger has let go (0.8 s after)
  blend: 1.0,             // s: eased in or out
};

export function createBossCamera({ camera, player, level, opts = {} }) {
  const K = { ...BOSS_CAMERA, ...opts };
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3(), vPos = new THREE.Vector3(), vTgt = new THREE.Vector3();
  const wantPos = new THREE.Vector3(), wantTgt = new THREE.Vector3(), chest = new THREE.Vector3(), C = new THREE.Vector3(), d = new THREE.Vector3();
  const followPos = new THREE.Vector3(), followQ = new THREE.Quaternion(), bossQ = new THREE.Quaternion(), m4 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
  let theta = 0, thetaV = 0, ready = false, w = 0, lastYaw = null, lastPitch = null, offYaw = 0, offPitch = 0, still = 9, lifted = 0;

  // where the boss's camera stands for her where she is, the boss's head at focus, its middle at anchor, the rail at angle th
  function place(th, focus, out, look) {
    const P = player.position, sx = Math.sin(th), sz = Math.cos(th);
    chest.set(P.x, P.y + K.chest, P.z);
    const fov = THREE.MathUtils.degToRad(camera.fov), lo = -fov / 2 + K.feet * fov, hi = fov / 2 - K.top * fov;
    let bk = K.back, feetA = 0, headA = 0;
    for (let i = 0; i < 8; i++) {
      C.set(P.x + sx * bk, P.y + K.low, P.z + sz * bk);
      feetA = Math.atan2(P.y - C.y, bk);
      headA = Math.atan2(focus.y + K.headroom - C.y, Math.max(1, Math.hypot(focus.x - C.x, focus.z - C.z)));
      if (headA - feetA <= hi - lo || bk >= K.backMax) break;
      bk = Math.min(K.backMax, bk * 1.22);
    }
    // what stands between her and the camera: lifted over it, else brought in
    const reach = (c) => { d.subVectors(c, chest); const L = d.length(); d.multiplyScalar(1 / L); return [level.cameraReach ? level.cameraReach(chest.x, chest.y, chest.z, d.x, d.y, d.z, L) : L, L]; };
    let [r, L] = reach(C), lift = 0;
    if (r < L - 0.3) {
      for (const l of K.lift) { C.y += l - lift; lift = l; [r, L] = reach(C); if (r >= L - 0.3) break; }
      if (r < L - 0.3) { reach(C); C.copy(chest).addScaledVector(d, Math.max(1.2, r - 0.2)); }
    }
    out.copy(C);
    // it looks between her and the boss across, her feet near the bottom of the picture
    const mx = (chest.x + focus.x) / 2, mz = (chest.z + focus.z) / 2, yaw = Math.atan2(mx - C.x, mz - C.z);
    const pitch = Math.atan2(P.y - C.y, Math.max(0.5, Math.hypot(P.x - C.x, P.z - C.z))) - lo;
    look.set(C.x + Math.sin(yaw) * Math.cos(pitch) * 20, C.y + Math.sin(pitch) * 20, C.z + Math.cos(yaw) * Math.cos(pitch) * 20);
    return lift;
  }

  const cam = {
    get weight() { return smooth(0, 1, w); },
    frame(focus, anchor, out) {
      const P = player.position, th = Math.atan2(P.x - anchor.x, P.z - anchor.z) + K.side;
      out.position = out.position || new THREE.Vector3(); out.target = out.target || new THREE.Vector3();
      place(th, focus, out.position, out.target);
      return out;
    },
    start(position, target) {
      const P = player.position;
      pos.copy(position); tgt.copy(target); vPos.set(0, 0, 0); vTgt.set(0, 0, 0);
      theta = Math.atan2(position.x - P.x, position.z - P.z) - K.side; thetaV = 0; ready = true; w = 1; offYaw = offPitch = 0;
      lastYaw = player.camYaw; lastPitch = player.camPitch; still = 9;
    },
    update(dt, { focus, anchor, on }) {
      followPos.copy(camera.position); followQ.copy(camera.quaternion);
      // her finger since the last frame: what moved the follow camera that was not this
      if (lastYaw !== null) {
        const dy = wrap(player.camYaw - lastYaw), dp = player.camPitch - lastPitch;
        if (Math.abs(dy) < 0.5 && Math.abs(dp) < 0.5) {
          if (Math.abs(dy) > 1e-5 || Math.abs(dp) > 1e-5) still = 0;
          offYaw = clamp(offYaw + dy, -K.turn, K.turn); offPitch = clamp(offPitch + dp, -K.tilt, K.tilt);
        }
      }
      still += dt;
      if (still > 0.8) { const k = Math.exp(-dt / K.back2); offYaw *= k; offPitch *= k; }
      w = clamp(w + (on ? dt : -dt) / K.blend, 0, 1);
      const e = smooth(0, 1, w);
      if (e <= 0) { ready = false; lastYaw = player.camYaw; lastPitch = player.camPitch; return; }
      // ---- the rail: round the boss after her (her right under it: as it was)
      const P = player.position, dh = Math.hypot(P.x - anchor.x, P.z - anchor.z);
      const ang = Math.atan2(P.x - anchor.x, P.z - anchor.z);
      if (!ready) { theta = ang; thetaV = 0; }
      if (dh > 4) { const s = K.swing; thetaV += (s * s * wrap(ang - theta) - 2 * s * thetaV) * dt; }
      else thetaV *= Math.max(0, 1 - dt * 4);
      theta = wrap(theta + thetaV * dt);
      lifted = place(theta + K.side + offYaw, focus, wantPos, wantTgt);
      if (offPitch) wantTgt.y -= Math.tan(offPitch) * 20;              // (her finger dragged down: it looks higher)
      if (!ready) { pos.copy(wantPos); tgt.copy(wantTgt); vPos.set(0, 0, 0); vTgt.set(0, 0, 0); ready = true; }
      // eased: critically damped
      const a = K.ease, b = K.easeLook;
      vPos.addScaledVector(d.subVectors(wantPos, pos), a * a * dt).multiplyScalar(Math.max(0, 1 - 2 * a * dt)); pos.addScaledVector(vPos, dt);
      vTgt.addScaledVector(d.subVectors(wantTgt, tgt), b * b * dt).multiplyScalar(Math.max(0, 1 - 2 * b * dt)); tgt.addScaledVector(vTgt, dt);
      m4.lookAt(pos, tgt, UP); bossQ.setFromRotationMatrix(m4);
      camera.position.lerpVectors(followPos, pos, e);
      camera.quaternion.slerpQuaternions(followQ, bossQ, e);
      camera.updateMatrixWorld();
      // her stick goes the way this camera looks: the follow camera turned to stand where it stands
      const yawHere = Math.atan2(camera.position.x - P.x, camera.position.z - P.z);
      player.turnView(wrap(yawHere - player.camYaw) * e, 0);
      lastYaw = player.camYaw; lastPitch = player.camPitch;
    },
  };
  return cam;
}
