/* ==========================================================================
   vfx-water-main.js  —  Main-Game Water Skill Kit for vfx-gym.html
   Wraps Vivi's authentic painted-anime water kit (`magic-combo-fx.js` +
   `spear-rain-fx.js`) without modifying them or `index.html`, and exposes
   gym lifecycle hooks so `vfx-gym.html` layers Unreal x Houdini effects
   (3D FLIP Liquid Crown VAT, Wet Mirror Lagoon decals, Curl-Noise droplets,
   RGBA8 air shear, camera juice, Sakuga impact frame, main-game audio) on top.

   Skills:
     - combo(beat, opts)      4-beat Water Combo (`water-jet`, `water-sweep`,
                              `water-orbit` + `water-blade` wave, `water-vortex`
                              + big bolt + ring finisher)
     - lance(opts)            Charged Lance through 3-layer closing magic gate
                              with double-helix `water-blade` wake & piercing hit
                              (supports `hold: true` + `aimLance`, `releaseLance`)
     - spearRain(opts)        Level-scaled (0..3: 8/11/14/66 spears) Spear Rain
                              with twirl, rising lance, sky seal, lightning,
                              stuck spear graveyard & Great Spear climax
                              (directly or via `skywardLance` from held lance)

   Usage:
     const waterMain = createVfxWaterMain({
       heightAt, getDummies,
       onCast, onChargeStep, onFly, onImpact,
       onRainBegin, onRainLaunch, onRainBeat, onRainStrike,
     });
     vfxRoot.add(waterMain.object);
     await waterMain.ready;
     waterMain.warm(renderer);
     waterMain.setNight(false);
     waterMain.update(dt, camera);
     waterMain.applySkyCam(dt, camera, heroPos, heading, size);
     waterMain.clear();
   ========================================================================== */
import * as THREE from 'three';
import { createMagicComboFx } from './magic-combo-fx.js';
import { createSpearRainFx, SPEAR_RAIN } from './spear-rain-fx.js';

const CHARGE_GROWS = [0.30, 0.75, 1.25];
const CHARGE_TILT = 0.7;
const CHARGE_GRIP = 0.6;
const LANCE_LONG = [0.75, 1.05, 1.40, 1.80];
const GATE_CFG = { hand: [0.68, 1.47, -0.05], ahead: 0.42, radius: [0.36, 0.44, 0.54, 0.64] };
const LANCE_TIER = [
  { radius: 0.42, burst: 1.00, impactRad: 2.8, impactScale: 0.74, heavy: false, ring: 2.2, hitPower: 1.05 },
  { radius: 0.50, burst: 1.20, impactRad: 3.4, impactScale: 0.88, heavy: false, ring: 2.8, hitPower: 1.25 },
  { radius: 0.58, burst: 1.45, impactRad: 4.2, impactScale: 1.02, heavy: true,  ring: 3.6, hitPower: 1.45 },
  { radius: 0.65, burst: 1.65, impactRad: 4.8, impactScale: 1.18, heavy: true,  ring: 4.2, hitPower: 1.65 },
];

const COMBO_SHOTS = [
  { shot: 'orb',  speed: 24, rush: 2.6, radius: 0.34, range: 14.0, steer: 9, burst: 0.90, through: false, height: 0 },
  { shot: 'orb',  speed: 24, rush: 2.6, radius: 0.34, range: 14.0, steer: 9, burst: 0.95, through: false, height: 0 },
  { shot: 'wave', speed: 19, rush: 1.6, radius: 1.40, range: 12.0, steer: 0, burst: 1.05, through: true,  height: 0.95 },
  { shot: 'big',  speed: 17, rush: 1.2, radius: 0.72, range: 15.5, steer: 4, burst: 1.75, through: false, height: 0, ring: 3.1, finisher: true },
];

const LANCE_SHOT = { speed: 36, radius: 0.65, range: 22, passPast: 3.2, burst: 1.65 };

const SKY_CAM = { back: 2.5, backSide: 3.2, under: 2.6, underSide: 2.35, upHold: 0.68, rainHold: 0.52, rainHoldSide: 0.58, inRate: 5.0, outRate: 2.6 };

const texLoaded = (tex) => !!(tex && tex.image && (tex.image.width || tex.image.naturalWidth || tex.image.videoWidth) > 0);
const arrOf = (v) => [v.x, v.y, v.z];

const OCEAN_RAMP = [
  [0.055, 0.210, 0.490],
  [0.105, 0.340, 0.720],
  [0.185, 0.490, 0.940],
  [0.310, 0.575, 1.000],
  [0.480, 0.590, 1.000],
  [0.650, 0.720, 1.000],
  [0.835, 0.890, 1.000],
  [0.960, 0.980, 1.000],
];
const OCEAN_LANCE = { core: [0.949, 0.965, 1.0], main: [0.322, 0.643, 1.0], deep: [0.227, 0.306, 0.839], sea: [0.408, 0.573, 1.0] };
const OCEAN_DROP  = { core: [0.949, 0.965, 1.0], main: [0.290, 0.627, 1.0], deep: [0.086, 0.243, 0.588] };

export function createVfxWaterMain({
  heightAt = () => 0,
  getDummies = () => [],
  onCast = null,
  onChargeStep = null,
  onFly = null,
  onImpact = null,
  onRainBegin = null,
  onRainLaunch = null,
  onRainBeat = null,
  onRainStrike = null,
  palette = 'ocean',
  seed = 20261206,
} = {}) {
  const object = new THREE.Group();
  object.name = 'vfx-water-main';

  const comboFx = createMagicComboFx({ seed });
  comboFx.look('water');
  const rainFx = createSpearRainFx({ seed: seed + 19 });

  const oceanMats = [];
  const syncOceanUniforms = () => {
    if (palette !== 'ocean') return;
    for (let i = 0; i < oceanMats.length; i++) {
      const u = oceanMats[i].uniforms;
      if (!u) continue;
      if (u.uCore?.value?.isVector3) u.uCore.value.set(...OCEAN_LANCE.core);
      if (u.uMain?.value?.isVector3) u.uMain.value.set(...OCEAN_LANCE.main);
      if (u.uDeep?.value?.isVector3) u.uDeep.value.set(...OCEAN_LANCE.deep);
      if (u.uSea?.value?.isVector3) u.uSea.value.set(...OCEAN_LANCE.sea);
      if (u.uWCore?.value?.isVector3) u.uWCore.value.set(...OCEAN_DROP.core);
      if (u.uWMain?.value?.isVector3) u.uWMain.value.set(...OCEAN_DROP.main);
      if (u.uWDeep?.value?.isVector3) u.uWDeep.value.set(...OCEAN_DROP.deep);
      if (u.uWaterCore?.value?.isVector3) u.uWaterCore.value.set(...OCEAN_DROP.core);
      if (u.uWater?.value?.isVector3) u.uWater.value.set(...OCEAN_DROP.main);
    }
  };
  const applyOceanPalette = (root) => {
    if (palette !== 'ocean') return;
    const seen = new Set(oceanMats);
    root.traverse((node) => {
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if (!m || !m.uniforms) continue;
        const u = m.uniforms;
        for (let i = 0; i < 8; i++) {
          const ri = u[`uR${i}`];
          if (ri?.value?.isVector3) ri.value.set(...OCEAN_RAMP[i]);
        }
        let patchedShader = false;
        if (typeof m.fragmentShader === 'string') {
          if (u.uMap && m.fragmentShader.includes('vec4 pic = texture2D(uMap, vec2(x, 0.5 + 0.5 * vUv.y));')) {
            m.fragmentShader = m.fragmentShader.replace(
              'vec4 pic = texture2D(uMap, vec2(x, 0.5 + 0.5 * vUv.y));',
              'vec4 pic = texture2D(uMap, vec2(x, 0.5 + 0.5 * vUv.y)); pic.rgb = vec3(min(pic.a, pic.r * 0.96 + pic.b * 0.16), pic.g * 0.84 + pic.b * 0.06, min(pic.a, pic.b * 1.06 + pic.g * 0.08));'
            );
            patchedShader = true;
          }
          if (u.uMap && m.fragmentShader.includes('vec4 pic = mix(vec4(mix(uMain, uCore, 0.6) * m, m), texture2D(uMap, vec2(x, 0.5 + 0.5 * vUv.y)), uHas);')) {
            m.fragmentShader = m.fragmentShader.replace(
              'vec4 pic = mix(vec4(mix(uMain, uCore, 0.6) * m, m), texture2D(uMap, vec2(x, 0.5 + 0.5 * vUv.y)), uHas);',
              'vec4 rawPic = texture2D(uMap, vec2(x, 0.5 + 0.5 * vUv.y)); rawPic.rgb = vec3(min(rawPic.a, rawPic.r * 0.96 + rawPic.b * 0.16), rawPic.g * 0.84 + rawPic.b * 0.06, min(rawPic.a, rawPic.b * 1.06 + rawPic.g * 0.08)); vec4 pic = mix(vec4(mix(uMain, uCore, 0.6) * m, m), rawPic, uHas);'
            );
            patchedShader = true;
          }
          if (m.fragmentShader.includes('float ring = 1.0 - smoothstep(0.06, 0.12, abs(r - 0.72)), fill = 1.0 - smoothstep(0.66, 0.74, r);')) {
            m.fragmentShader = m.fragmentShader.replace(
              `          // a bead: clear, a white ring round it and a glint
          float ring = 1.0 - smoothstep(0.06, 0.12, abs(r - 0.72)), fill = 1.0 - smoothstep(0.66, 0.74, r);
          float glint = 1.0 - smoothstep(0.14, 0.2, length(vP - vec2(-0.25, 0.28)));
          a = clamp(ring * 0.9 + fill * 0.34 + glint, 0.0, 1.0);
          col = mix(mix(uWMain, uWCore, 0.5), uWCore, clamp(ring + glint, 0.0, 1.0)) * a;`,
              `          // a glossy Ocean-Periwinkle bead with crisp specular (ZERO hollow bubble 'o' rings!)
          float body = 1.0 - smoothstep(0.68, 0.86, r);
          float glint = 1.0 - smoothstep(0.16, 0.24, length(vP - vec2(-0.24, 0.28)));
          a = clamp(body * 0.88 + glint * 0.35, 0.0, 1.0);
          col = mix(mix(uWMain, uWDeep, 0.35), uWCore, clamp(glint + (1.0 - r) * 0.35, 0.0, 1.0)) * a;`
            );
            patchedShader = true;
          }
        }
        if (patchedShader) m.needsUpdate = true;
        if (!seen.has(m)) { seen.add(m); oceanMats.push(m); }
      }
    });
    syncOceanUniforms();
  };
  applyOceanPalette(comboFx.object);
  applyOceanPalette(rainFx.object);

  object.add(comboFx.object);
  object.add(rainFx.object);

  // Collect unique textures across both main-game sub-kits for readiness & warm-up
  const textures = new Set();
  const collectTex = (root) => {
    root.traverse((node) => {
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if (!m || !m.uniforms) continue;
        for (const u of Object.values(m.uniforms)) {
          if (u && u.value && u.value.isTexture) textures.add(u.value);
        }
      }
    });
  };
  collectTex(comboFx.object);
  collectTex(rainFx.object);

  // Kick off magic-combo-fx's sequential atlas fetcher right away and keep groups hidden until active
  const warmCam = new THREE.PerspectiveCamera(48, 1, 0.15, 200);
  warmCam.updateMatrixWorld();
  comboFx.update(0, warmCam);
  let lastCam = warmCam;

  let loaded = false;
  const allLoaded = () => {
    for (const t of textures) if (!texLoaded(t)) return false;
    return textures.size > 0;
  };
  const ready = new Promise((resolve) => {
    if (allLoaded()) { loaded = true; resolve(); return; }
    let elapsed = 0;
    const iv = setInterval(() => {
      elapsed += 40;
      if (allLoaded() || elapsed >= 12000) {
        clearInterval(iv);
        loaded = allLoaded();
        resolve();
      }
    }, 40);
  });

  // Hide groups completely when truly idle so 0 draws/tris are spent outside active Water skills
  let comboTail = 0;
  let rainTail = 0;
  comboFx.object.visible = false;
  rainFx.object.visible = false;

  // Active state
  const pending = []; // { kind: 'combo', ... }
  const shots = [];   // active flying projectiles
  let heldLance = null;
  let heldRain = null;
  let rainWhen = null;
  let activeRainLevel = 3;
  let rainCentre = new THREE.Vector3(0, 0, -3.4);
  let skyK = 0;

  // Reusable math temporaries
  const vHand = new THREE.Vector3();
  const vFeet = new THREE.Vector3();
  const vDir = new THREE.Vector3();
  const vAim = new THREE.Vector3();
  const vTarget = new THREE.Vector3();
  const vGate = new THREE.Vector3();
  const vGateDir = new THREE.Vector3();
  const vTip = new THREE.Vector3();
  const vTmp = new THREE.Vector3();
  const vGround = new THREE.Vector3();
  const skyFocus = new THREE.Vector3();
  const skyFrom = new THREE.Quaternion();
  const skyTo = new THREE.Quaternion();
  const skyBackVec = new THREE.Vector3();

  // Route spear-rain-fx callbacks cleanly into gym hooks
  rainFx.onBeat = (what) => {
    if (what === 'open' || what === 'fall' || what === 'great') {
      rainTail = Math.max(rainTail, 2.5);
    }
    onRainBeat?.(what, {
      portal: rainFx.portal,
      radius: rainFx.radius,
      centre: rainCentre,
    });
  };
  rainFx.onStrike = (s) => {
    rainTail = Math.max(rainTail, s.great ? 2.4 : 1.4);
    const dummies = getDummies() || [];
    for (const d of dummies) {
      if (!d || !d.pos || typeof d.hit !== 'function') continue;
      const dx = d.pos.x - s.at.x;
      const dz = d.pos.z - s.at.z;
      const dist = Math.hypot(dx, dz);
      const r = (s.great ? s.radius : 1.45) + (d.radius || 0.45);
      if (dist <= r) d.hit(s.at, s.great ? 1.6 : 0.45);
    }
    onRainStrike?.({ ...s, level: activeRainLevel });
  };

  function resolveHand(getHand, which, posArr, out) {
    if (typeof getHand === 'function') {
      const h = getHand(which, out);
      if (h) {
        if (Array.isArray(h)) out.set(h[0], h[1], h[2]);
        else out.copy(h);
        return out;
      }
    }
    return out.set(posArr[0], posArr[1], posArr[2]);
  }

  function resolveVec(src, out) {
    if (Array.isArray(src)) return out.set(src[0], src[1], src[2]);
    return out.copy(src);
  }

  function aimVector(from, targetVec, yaw, flat, out) {
    if (targetVec) {
      out.subVectors(targetVec, from);
      if (flat) out.y = 0;
      if (out.lengthSq() > 1e-6) return out.normalize();
    }
    return out.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
  }

  function touchComboTail(sec = 1.6) {
    comboTail = Math.max(comboTail, sec);
    comboFx.object.visible = true;
  }

  function touchRainTail(sec = 1.6) {
    rainTail = Math.max(rainTail, sec);
    rainFx.object.visible = true;
  }

  function cancelPending(kindFilter) {
    for (let i = pending.length - 1; i >= 0; i--) {
      if (!kindFilter || pending[i].kind === kindFilter) pending.splice(i, 1);
    }
  }

  function dropHeldLance() {
    if (!heldLance) return;
    if (heldLance.gate) { heldLance.gate.end(); heldLance.gate = null; }
    if (heldLance.draw) { heldLance.draw.end(false); heldLance.draw = null; }
    heldLance = null;
  }

  function dropHeldRain() {
    heldRain = null;
  }

  // ---- 1. 4-Beat Main-Game Water Combo ----
  function combo(beat, {
    pos = [0, 1.32, 0],
    target = null,
    yaw = 0,
    getHand = null,
    feet = null,
    size = 1,
    hitDelay = null,
  } = {}) {
    const b = Math.max(0, Math.min(COMBO_SHOTS.length - 1, beat | 0));
    const def = COMBO_SHOTS[b];
    const defaults = [0.18, 0.20, 0.44, 0.50];
    const delay = hitDelay ?? defaults[b];

    cancelPending('combo');
    dropHeldLance();
    dropHeldRain();
    touchComboTail(delay + 1.8);

    const fPos = feet ? resolveVec(feet, new THREE.Vector3()) : new THREE.Vector3(pos[0], heightAt(pos[0], pos[2]), pos[2]);
    const tVec = target ? new THREE.Vector3(target[0], target[1], target[2]) : null;
    const initFrom = new THREE.Vector3(pos[0], pos[1], pos[2]);
    const initDir = aimVector(initFrom, tVec, yaw, def.height > 0, new THREE.Vector3());

    onCast?.(pos, arrOf(initDir), { kind: 'combo', beat: b, leaves: delay });

    const fireBeat = () => {
      comboFx.look('water');
      touchComboTail(2.0);
      const handWhich = b === 3 ? 'B' : 'R';
      const handPos = resolveHand(getHand, handWhich, pos, new THREE.Vector3());
      const curFeet = feet ? resolveVec(feet, new THREE.Vector3()) : fPos.clone();
      const dir = aimVector(handPos, tVec, yaw, def.height > 0, new THREE.Vector3());
      const castOrigin = handPos.clone();
      if (def.height > 0) {
        castOrigin.set(curFeet.x + dir.x * 0.5 * size, heightAt(curFeet.x + dir.x * 0.5 * size, curFeet.z + dir.z * 0.5 * size) + def.height * size, curFeet.z + dir.z * 0.5 * size);
      }
      comboFx.cast(b, { hand: handPos.clone(), dir: dir.clone(), feet: curFeet, size });
      const draw = comboFx.shot(def.shot);
      draw.place(castOrigin, dir, 0);

      const targetDist = tVec ? castOrigin.distanceTo(tVec) : def.range * size;
      onFly?.(arrOf(castOrigin), arrOf(dir), { kind: 'combo', beat: b, launching: true });

      shots.push({
        kind: 'combo',
        beat: b,
        def,
        draw,
        pos: castOrigin,
        dir: dir.clone(),
        aim: dir.clone(),
        target: tVec,
        targetDist,
        far: 0,
        size,
        done: new Set(),
        hitAny: false,
      });
    };

    if (delay <= 0.001) fireBeat();
    else pending.push({ kind: 'combo', t: 0, at: delay, run: fireBeat });
  }

  // ---- 2. Charged Lance through 3-Layer Counter-Rotating Magic Gate ----
  function lance({
    pos = [0, 1.32, 0],
    target = null,
    yaw = 0,
    getHand = null,
    feet = null,
    size = 1,
    hold = false,
    fullCharge = 1.25,
    chargeDur = 0.92,
    throwHit = 0.11,
  } = {}) {
    cancelPending('combo');
    dropHeldLance();
    dropHeldRain();
    comboFx.look('sky');
    touchComboTail((hold ? fullCharge : chargeDur) + throwHit + 2.4);

    const draw = comboFx.shot('lance');
    const gate = comboFx.gate({ open: 0.26, shut: 8 });
    const fPos = feet ? resolveVec(feet, new THREE.Vector3()) : new THREE.Vector3(pos[0], heightAt(pos[0], pos[2]), pos[2]);
    const tVec = target ? new THREE.Vector3(target[0], target[1], target[2]) : null;
    const handPos = resolveHand(getHand, 'R', pos, new THREE.Vector3());
    const dir0 = aimVector(handPos, tVec, yaw, false, new THREE.Vector3());

    heldLance = {
      t: 0,
      holding: !!hold,
      releasing: false,
      throwT: 0,
      chargeDur,
      fullCharge,
      throwHit,
      throwSounded: false,
      level: 0,
      mote: 0,
      yaw,
      size,
      feet,
      feetFallback: fPos,
      posFallback: pos,
      getHand,
      hasTarget: !!tVec,
      targetVec: tVec ? tVec.clone() : new THREE.Vector3(),
      target: tVec,
      draw,
      gate,
      gatePos: new THREE.Vector3(),
      gateDir: dir0.clone(),
    };
    updateHeldLance(0);
    onCast?.(arrOf(handPos), arrOf(dir0), { kind: 'lance', heavy: true, leaves: (hold ? fullCharge : chargeDur) + throwHit });
  }

  function aimLance(yaw, target = null) {
    if (!heldLance || !heldLance.holding) return;
    heldLance.yaw = yaw;
    if (target) {
      if (Array.isArray(target)) heldLance.targetVec.set(target[0], target[1], target[2]);
      else heldLance.targetVec.copy(target);
      heldLance.hasTarget = true;
    } else {
      heldLance.hasTarget = false;
    }
  }

  function releaseLance({ throwHit = 0.11, yaw, target } = {}) {
    if (!heldLance) return -1;
    const h = heldLance;
    if (yaw !== undefined) h.yaw = yaw;
    if (target !== undefined) aimLance(h.yaw, target);
    if (h.releasing) return h.level;
    h.holding = false;
    h.releasing = true;
    h.throwT = 0;
    h.throwHit = throwHit;
    h.throwSounded = true;
    const handPos = resolveHand(h.getHand, 'R', h.posFallback, vHand);
    const tier = LANCE_TIER[h.level] || LANCE_TIER[3];
    onCast?.(arrOf(handPos), arrOf(h.gateDir), { kind: 'lanceThrow', level: h.level, heavy: tier.heavy, leaves: throwHit });
    return h.level;
  }

  function skywardLance({ centre = [0, 0, -3.4], yaw, throwWind = 0.19, throwLet = 0.30 } = {}) {
    const h = heldLance;
    const level = h ? h.level : 3;
    const pos = h ? h.posFallback : [0, 1.32, 0];
    const useYaw = yaw !== undefined ? yaw : (h ? h.yaw : 0);
    const getHand = h ? h.getHand : null;
    const feet = h ? h.feet : null;
    const size = h ? h.size : 1;
    dropHeldLance();
    spearRain({ pos, centre, yaw: useYaw, getHand, feet, size, level, chargeDur: 0, throwWind, throwLet });
    return level;
  }

  function updateHeldLance(dt) {
    if (!heldLance) return;
    const h = heldLance;
    const k = h.size;
    h.t += dt;
    if (h.releasing) h.throwT += dt;
    touchComboTail(1.8);

    const feetVec = h.feet ? resolveVec(h.feet, vFeet) : vFeet.copy(h.feetFallback);
    const handPos = resolveHand(h.getHand, 'R', h.posFallback, vHand);

    if (!h.releasing) {
      let level = 0;
      for (const g of CHARGE_GROWS) if (h.t >= g) level++;
      if (level > h.level) {
        h.level = level;
        h.draw.size(level);
        h.gate?.size(level);
        comboFx.burst(handPos, (0.32 + 0.10 * level) * k, true, 'sky');
        onChargeStep?.(arrOf(handPos), level);
      } else {
        h.draw.size(h.level);
        h.gate?.size(h.level);
      }
    } else {
      h.draw.size(h.level);
      h.gate?.size(h.level);
    }

    const sn = Math.sin(h.yaw);
    const cs = Math.cos(h.yaw);
    const [ahead, up, left] = GATE_CFG.hand;
    vGate.set(
      feetVec.x + (sn * ahead + cs * left) * k,
      feetVec.y + up * k,
      feetVec.z + (cs * ahead - sn * left) * k,
    );
    const aimTarget = h.hasTarget ? h.targetVec : null;
    aimVector(vGate, aimTarget, h.yaw, false, vGateDir);
    vGate.addScaledVector(vGateDir, GATE_CFG.ahead * k);
    h.gatePos.copy(vGate);
    h.gateDir.copy(vGateDir);

    const closeDur = h.holding || h.releasing ? h.fullCharge : h.chargeDur;
    if (h.gate) {
      h.gate.close(h.releasing ? 1 : Math.min(1, h.t / Math.max(0.05, closeDur)));
      h.gate.place(vGate, vGateDir, GATE_CFG.radius[h.level] * k);
    }

    // Hold lance tilted up over Vivi's right shoulder, then swing level as throw happens
    aimVector(handPos, aimTarget, h.yaw, false, vAim);
    let throwU = 0;
    if (h.releasing) throwU = Math.min(1, h.throwT / Math.max(0.02, h.throwHit));
    else if (!h.holding && h.t > h.chargeDur) throwU = Math.min(1, (h.t - h.chargeDur) / Math.max(0.02, h.throwHit));
    vAim.y += CHARGE_TILT * (1 - throwU);
    vAim.normalize();
    const lanceLen = h.draw.long || LANCE_LONG[h.level] || 1.8;
    vTip.copy(handPos).addScaledVector(vAim, lanceLen * CHARGE_GRIP * k);
    h.draw.place(vTip, vAim, 0);

    if (h.holding) {
      h.mote -= dt;
      if (h.mote <= 0) {
        h.mote = 0.10;
        comboFx.motes(handPos, 1, 0.72 * k, true);
      }
      return;
    }

    if (!h.releasing) {
      if (h.t < h.chargeDur) {
        h.mote -= dt;
        if (h.mote <= 0) {
          h.mote = 0.10;
          comboFx.motes(handPos, 1, 0.72 * k, true);
        }
      } else if (!h.throwSounded) {
        h.throwSounded = true;
        const tier = LANCE_TIER[h.level] || LANCE_TIER[3];
        onCast?.(arrOf(handPos), arrOf(vGateDir), { kind: 'lanceThrow', level: h.level, heavy: tier.heavy, leaves: h.throwHit });
      }
    }

    const doneThrow = h.releasing ? (h.throwT >= h.throwHit) : (h.t >= h.chargeDur + h.throwHit);
    if (doneThrow) {
      // Launch straight through the gate center!
      const from = h.gatePos.clone().addScaledVector(h.gateDir, Math.min(0, vTmp.copy(handPos).sub(h.gatePos).dot(h.gateDir)));
      const dir = h.gateDir.clone().normalize();
      if (h.gate) { h.gate.fire(); h.gate = null; }
      const draw = h.draw;
      const tier = LANCE_TIER[h.level] || LANCE_TIER[3];
      const launchTarget = h.hasTarget ? h.targetVec.clone() : null;
      const targetDist = launchTarget ? from.distanceTo(launchTarget) : 11.5 * k;
      const lvl = h.level;
      heldLance = null;

      draw.place(from, dir, 0.01);
      onFly?.(arrOf(from), arrOf(dir), { kind: 'lance', level: lvl, heavy: tier.heavy, launching: true });
      shots.push({
        kind: 'lance',
        def: LANCE_SHOT,
        level: lvl,
        tier,
        draw,
        pos: from,
        dir,
        target: launchTarget,
        targetDist,
        far: 0.01,
        maxRange: Math.max(LANCE_SHOT.range * k, targetDist + LANCE_SHOT.passPast * k),
        stopAt: Math.min(LANCE_SHOT.range * k, targetDist + LANCE_SHOT.passPast * k),
        size: k,
        done: new Set(),
        impactDone: false,
      });
    }
  }

  // ---- 3. Spear Rain (`ฝนหอก`, Level-scaled 0..3: 8/11/14/66 Spears) ----
  function spearRain({
    pos = [0, 1.32, 0],
    centre = [0, 0, -3.4],
    yaw = 0,
    getHand = null,
    feet = null,
    size = 1,
    level = 3,
    chargeDur = 0.56,
    throwWind = 0.19,
    throwLet = 0.30,
  } = {}) {
    cancelPending('combo');
    dropHeldLance();
    if (rainFx.busy) rainFx.stop();
    const lv = Math.max(0, Math.min(3, level | 0));
    touchRainTail(chargeDur + throwLet + 6.5);
    touchComboTail(chargeDur + 1.2);

    const fPos = feet ? resolveVec(feet, new THREE.Vector3()) : new THREE.Vector3(pos[0], heightAt(pos[0], pos[2]), pos[2]);
    const handPos = resolveHand(getHand, 'R', pos, new THREE.Vector3());
    rainCentre.set(centre[0], heightAt(centre[0], centre[2]), centre[2]);

    heldRain = {
      t: 0,
      level: lv,
      chargeDur,
      throwWind,
      throwLet,
      throwBegun: false,
      mote: 0,
      yaw,
      size,
      feet,
      feetFallback: fPos,
      posFallback: pos,
      getHand,
      centre: rainCentre.clone(),
      aimHoriz: new THREE.Vector3(rainCentre.x - fPos.x, 0, rainCentre.z - fPos.z),
    };
    if (heldRain.aimHoriz.lengthSq() > 1e-4) heldRain.aimHoriz.normalize();
    else heldRain.aimHoriz.set(Math.sin(yaw), 0, Math.cos(yaw));

    rainWhen = null;
    updateHeldRain(0);
    if (chargeDur > 0) {
      onCast?.(arrOf(handPos), arrOf(heldRain.aimHoriz), { kind: 'rainCharge', level: lv, heavy: lv >= 2 });
    }
  }

  function updateHeldRain(dt) {
    if (!heldRain) return;
    const r = heldRain;
    const k = r.size;
    const long = (LANCE_LONG[r.level] || 1.8) * k;
    r.t += dt;
    touchRainTail(6.5);

    const handPos = resolveHand(r.getHand, 'R', r.posFallback, vHand);
    const feetVec = r.feet ? resolveVec(r.feet, vFeet) : vFeet.copy(r.feetFallback);

    if (r.t < r.chargeDur) {
      vAim.set(r.aimHoriz.x, CHARGE_TILT, r.aimHoriz.z).normalize();
      vTip.copy(handPos).addScaledVector(vAim, long * CHARGE_GRIP);
      rainFx.hold(vTip, vAim, long, Math.min(1, r.t / 0.14));
      r.mote -= dt;
      if (r.mote <= 0) {
        r.mote = 0.10;
        touchComboTail(1.0);
        comboFx.motes(handPos, 1, 0.72 * k, true);
      }
      return;
    }

    if (!r.throwBegun) {
      r.throwBegun = true;
      onRainBegin?.(r.throwLet);
    }

    const throwT = r.t - r.chargeDur;
    const u = Math.min(1, throwT / Math.max(0.02, r.throwWind));
    const e = u * u * (3 - 2 * u);
    vAim.set(r.aimHoriz.x, CHARGE_TILT, r.aimHoriz.z).normalize();
    vTmp.set(r.aimHoriz.x * 0.24, 1, r.aimHoriz.z * 0.24).normalize();
    vAim.lerp(vTmp, e).normalize();
    vTip.copy(handPos).addScaledVector(vAim, long * CHARGE_GRIP);
    rainFx.hold(vTip, vAim, long, 1);
    rainFx.twirl(handPos, vAim, long * 0.35);

    if (throwT >= r.throwLet) {
      const tipCopy = vTip.clone();
      activeRainLevel = r.level;
      const info = rainFx.launch({
        from: tipCopy,
        centre: r.centre,
        ground: heightAt,
        k,
        level: r.level,
        heading: r.yaw,
        long,
        keep: { x: feetVec.x, z: feetVec.z, r: 0.9 * k },
      });
      rainWhen = info.when;
      heldRain = null;
      touchRainTail(info.end + 1.8);
      onRainLaunch?.(info, arrOf(tipCopy), activeRainLevel);
    }
  }

  function triggerLanceImpact(atVec, dirVec, k, level = 3) {
    const tier = LANCE_TIER[level] || LANCE_TIER[3];
    vGround.set(atVec.x, heightAt(atVec.x, atVec.z), atVec.z);
    comboFx.burst(atVec, tier.burst * k, true, 'sky');
    comboFx.ring(vGround.set(atVec.x, vGround.y + 0.14 * k, atVec.z), tier.ring * k, 'water');
    touchComboTail(1.8);
    onImpact?.(arrOf(atVec), { kind: 'lance', level, heavy: tier.heavy, radius: tier.impactRad * k, scale: tier.impactScale * k });
  }

  function stepShots(dt) {
    if (!shots.length) return;
    const dummies = getDummies() || [];
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      const k = s.size;
      touchComboTail(1.6);

      if (s.kind === 'lance') {
        const tier = s.tier || LANCE_TIER[s.level ?? 3] || LANCE_TIER[3];
        const stepLen = s.def.speed * k * dt;
        let left = stepLen;
        let over = false;
        while (left > 1e-6 && !over) {
          const seg = Math.min(left, 0.35 * k);
          left -= seg;
          s.pos.addScaledVector(s.dir, seg);
          s.far += seg;

          for (const d of dummies) {
            if (!d || !d.pos || s.done.has(d)) continue;
            const dist = Math.hypot(d.pos.x - s.pos.x, d.pos.z - s.pos.z);
            const r = (d.radius || 0.45) + tier.radius * k;
            if (dist <= r && s.pos.y >= d.pos.y - 0.35 * k && s.pos.y <= d.pos.y + (d.height || 1.85) + 0.65 * k) {
              s.done.add(d);
              if (typeof d.hit === 'function') d.hit(arrOf(s.pos), tier.hitPower);
              if (!s.impactDone) {
                s.impactDone = true;
                triggerLanceImpact(vTmp.set(d.pos.x, Math.min(s.pos.y, d.pos.y + (d.height || 1.85) * 0.72), d.pos.z), s.dir, k, s.level ?? 3);
              } else {
                comboFx.burst(s.pos, Math.min(0.9, tier.burst * 0.65) * k, true, 'sky');
              }
            }
          }

          if (!s.impactDone && s.target && s.far >= s.targetDist - 0.35 * k) {
            s.impactDone = true;
            triggerLanceImpact(s.pos, s.dir, k, s.level ?? 3);
          }

          const gy = heightAt(s.pos.x, s.pos.z);
          if (s.pos.y <= gy + 0.08 * k) {
            if (!s.impactDone) {
              s.impactDone = true;
              s.pos.y = gy + 0.14 * k;
              triggerLanceImpact(s.pos, s.dir, k, s.level ?? 3);
            }
            over = true;
            break;
          }
          if (s.far >= (s.stopAt || s.maxRange)) {
            if (!s.impactDone) {
              s.impactDone = true;
              triggerLanceImpact(s.pos, s.dir, k, s.level ?? 3);
            }
            over = true;
            break;
          }
        }
        s.draw.place(s.pos, s.dir, s.far);
        if (over) {
          s.draw.end(false);
          shots.splice(i, 1);
        }
        continue;
      }

      // Combo beat shot ('orb', 'wave', 'big')
      const def = s.def;
      let left = (def.speed + (def.rush || 0) * s.far / k) * k * dt;
      let over = false;
      while (left > 1e-6 && !over) {
        const seg = Math.min(left, 0.22 * k);
        left -= seg;

        if (def.steer && s.target) {
          vTmp.subVectors(s.target, s.pos).normalize();
          s.dir.addScaledVector(vTmp.sub(s.dir), Math.min(1, def.steer * seg / (def.speed * k))).normalize();
        }
        s.pos.addScaledVector(s.dir, seg);
        s.far += seg;
        if (def.height > 0) s.pos.y = heightAt(s.pos.x, s.pos.z) + def.height * k;

        for (const d of dummies) {
          if (!d || !d.pos || s.done.has(d)) continue;
          const dist = Math.hypot(d.pos.x - s.pos.x, d.pos.z - s.pos.z);
          const r = (d.radius || 0.45) + def.radius * k;
          if (dist <= r && s.pos.y >= d.pos.y - 0.35 * k && s.pos.y <= d.pos.y + (d.height || 1.85) + 0.65 * k) {
            s.done.add(d);
            s.hitAny = true;
            if (typeof d.hit === 'function') d.hit(arrOf(s.pos), def.finisher ? 1.35 : 0.75);
            const hitPos = vTmp.set(d.pos.x, Math.min(s.pos.y, d.pos.y + (d.height || 1.85) * 0.72), d.pos.z);
            comboFx.burst(hitPos, def.burst * k, false, 'water');
            if (def.ring) {
              vGround.set(hitPos.x, heightAt(hitPos.x, hitPos.z) + 0.14 * k, hitPos.z);
              comboFx.ring(vGround, def.ring * k, 'water');
            }
            onImpact?.(arrOf(hitPos), {
              kind: 'combo',
              beat: s.beat,
              heavy: false,
              finisher: !!def.finisher,
              pierceHit: !!def.through,
              radius: (def.finisher ? 3.6 : 2.1) * k,
              scale: (def.finisher ? 1.05 : 0.86) * k,
            });
            if (!def.through) {
              over = true;
              s.draw.place(s.pos, s.dir, s.far);
              s.draw.end(true);
              break;
            }
          }
        }

        if (!over && !def.through && s.target && s.far >= s.targetDist - 0.25 * k) {
          over = true;
          comboFx.burst(s.pos, def.burst * k, false, 'water');
          if (def.ring) {
            vGround.set(s.pos.x, heightAt(s.pos.x, s.pos.z) + 0.14 * k, s.pos.z);
            comboFx.ring(vGround, def.ring * k, 'water');
          }
          onImpact?.(arrOf(s.pos), {
            kind: 'combo',
            beat: s.beat,
            heavy: false,
            finisher: !!def.finisher,
            radius: (def.finisher ? 3.6 : 2.1) * k,
            scale: (def.finisher ? 1.05 : 0.86) * k,
          });
          s.draw.end(true);
          break;
        }

        const gy = heightAt(s.pos.x, s.pos.z);
        if (!over && (s.far >= def.range * k || (!def.height && s.pos.y <= gy + 0.06 * k))) {
          over = true;
          if (!s.hitAny) {
            comboFx.burst(s.pos, def.burst * k, false, 'water');
            if (def.ring) {
              vGround.set(s.pos.x, gy + 0.14 * k, s.pos.z);
              comboFx.ring(vGround, def.ring * k, 'water');
            }
            onImpact?.(arrOf(s.pos), {
              kind: 'combo',
              beat: s.beat,
              heavy: false,
              finisher: !!def.finisher,
              radius: (def.finisher ? 3.6 : 2.1) * k,
              scale: (def.finisher ? 1.05 : 0.86) * k,
            });
          }
          s.draw.end(true);
          break;
        }
      }
      if (over) shots.splice(i, 1);
      else s.draw.place(s.pos, s.dir, s.far);
    }
  }

  function update(dt, camera) {
    const cam = camera || lastCam;
    lastCam = cam;

    for (let i = pending.length - 1; i >= 0; i--) {
      const p = pending[i];
      p.t += dt;
      if (p.t >= p.at) {
        pending.splice(i, 1);
        p.run();
      }
    }

    updateHeldLance(dt);
    updateHeldRain(dt);
    stepShots(dt);

    if (pending.length || heldLance || heldRain || shots.length) {
      comboTail = Math.max(comboTail, 1.4);
    } else if (comboTail > 0) {
      comboTail = Math.max(0, comboTail - dt);
    }
    if (heldRain || rainFx.busy || rainFx.standing > 0) {
      rainTail = Math.max(rainTail, 1.4);
    } else if (rainTail > 0) {
      rainTail = Math.max(0, rainTail - dt);
    }

    syncOceanUniforms();
    comboFx.object.visible = comboTail > 0;
    rainFx.object.visible = rainTail > 0;

    if (comboFx.object.visible) comboFx.update(dt, cam);
    if (rainFx.object.visible) rainFx.update(dt, cam);
  }

  function applySkyCam(dt, camera, heroPos, heading, size = 1) {
    const rt = rainFx.time;
    const active = !!heldRain || rainFx.busy;
    let want = 0;
    if (active) {
      if (rt < 0) want = 0.28;
      else if (rt < (rainWhen ? rainWhen.fall : SPEAR_RAIN.fall)) want = 1.0;
      else if (rt < (rainWhen ? rainWhen.great + 0.45 : 5.4)) want = 0.56;
      else want = 0.24;
    }
    const rate = want > skyK ? SKY_CAM.inRate : SKY_CAM.outRate;
    skyK += (want - skyK) * Math.min(1, dt * rate);
    if (skyK < 0.002) { skyK = 0; return 0; }

    const k = size;
    const tall = camera.aspect < 1;
    if (rainFx.busy) {
      const p = rainFx.portal;
      const under = (tall ? SKY_CAM.under * 1.05 : SKY_CAM.underSide) * k;
      skyFocus.set(
        p.x * 0.78 + heroPos.x * 0.22,
        p.y - under,
        p.z * 0.78 + heroPos.z * 0.22,
      );
    } else {
      skyFocus.set(
        heroPos.x + Math.sin(heading) * 4.4 * k,
        heroPos.y + 4.4 * k,
        heroPos.z + Math.cos(heading) * 4.4 * k,
      );
    }

    skyBackVec.set(0, 0, 1).applyQuaternion(camera.quaternion);
    const back = (tall ? SKY_CAM.back * 1.18 : SKY_CAM.backSide) * k * skyK;
    camera.position.addScaledVector(skyBackVec, back);
    camera.position.y = Math.max(camera.position.y - 0.18 * k * skyK, heroPos.y + 0.65 * k);

    skyFrom.copy(camera.quaternion);
    camera.lookAt(skyFocus);
    skyTo.copy(camera.quaternion);
    const rising = rt >= 0 && rt < (rainWhen ? rainWhen.fall : SPEAR_RAIN.fall);
    const lookBlend = rising ? SKY_CAM.upHold : (tall ? SKY_CAM.rainHold : SKY_CAM.rainHoldSide);
    camera.quaternion.slerpQuaternions(skyFrom, skyTo, skyK * lookBlend);
    camera.updateMatrixWorld();
    return (tall ? 7.5 : 8.5) * skyK;
  }

  function warm(renderer) {
    const saved = [];
    const prep = (root) => {
      saved.push({ node: root, visible: root.visible });
      root.visible = true;
      root.traverse((node) => {
        if (!node.isMesh && !node.isPoints && !node.isLine) return;
        const entry = { node, visible: node.visible };
        if (node.geometry && node.geometry.isInstancedBufferGeometry) {
          entry.instanceCount = node.geometry.instanceCount;
          if (node.geometry.instanceCount <= 0) node.geometry.instanceCount = 1;
        }
        saved.push(entry);
        node.visible = true;
      });
    };
    const wasObjVis = object.visible;
    object.visible = true;
    prep(comboFx.object);
    prep(rainFx.object);

    renderer.compile(object, warmCam);
    for (const tex of textures) {
      if (texLoaded(tex)) renderer.initTexture(tex);
    }

    for (const entry of saved) {
      entry.node.visible = entry.visible;
      if (entry.instanceCount !== undefined && entry.node.geometry) {
        entry.node.geometry.instanceCount = entry.instanceCount;
      }
    }
    object.visible = wasObjVis;
  }

  function clear() {
    pending.length = 0;
    dropHeldLance();
    dropHeldRain();
    for (const s of shots) s.draw.end(true);
    shots.length = 0;
    rainFx.stop();
    skyK = 0;
    rainWhen = null;
    activeRainLevel = 3;
    // Advance internal clock past spark/shard/cast lifetimes so pooled meshes hide & discard
    comboFx.update(2.2, lastCam);
    comboFx.update(2.2, lastCam);
    comboTail = 0;
    rainTail = 0;
    comboFx.object.visible = false;
    rainFx.object.visible = false;
  }

  function isActive() {
    return !!(
      pending.length ||
      heldLance ||
      heldRain ||
      shots.length ||
      rainFx.busy ||
      rainFx.standing > 0 ||
      comboTail > 0 ||
      rainTail > 0
    );
  }

  return {
    object,
    ready,
    isReady: () => loaded,
    combo,
    lance,
    aimLance,
    releaseLance,
    skywardLance,
    dropLance: dropHeldLance,
    spearRain,
    applySkyCam,
    update,
    warm,
    clear,
    isActive,
    setNight(on) { comboFx.setNight(on); rainFx.setNight(on); },
    get lanceLevel() { return heldLance ? heldLance.level : -1; },
    get lanceHolding() { return !!(heldLance && heldLance.holding); },
    get rainBusy() { return !!(heldRain || rainFx.busy); },
    get rainTime() { return rainFx.time; },
    get standing() { return rainFx.standing; },
    dispose() {
      clear();
      comboFx.dispose();
      rainFx.dispose();
    },
  };
}
