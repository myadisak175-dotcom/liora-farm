/* ==========================================================================
   vfx-camera-juice.js  —  Unreal Impact Feel: Directional Camera Shake,
   Elastic FOV Punch & Terrain-Conforming Elemental Ground Bounce-Light Flash.

   One job: give Fire & Ice casts and detonations visceral AAA impact weight
   without fighting `player-camera.js`:
     - Multi-frequency trauma shake (decays smoothly, gentle on quick hits,
       weighty & punchy on charged meteor / grand glacial spear impacts)
     - Elastic FOV recoil punch (+2..4.5 deg spring snap on launch & detonation)
     - Instanced additive ground bounce-light pool lighting up the Unreal grid
       floor or Hill Village grass in molten amber or glacial cyan (1 draw call,
       0 draws idle!).

   Usage:
     const juice = createVfxCameraJuice({ heightAt });
     scene.add(juice.object);
     juice.impulse([x, y, z], { strength: 0.75, fovPunch: 3.8, color: [1.0, 0.45, 0.12], radius: 7.5, duration: 0.65 });
     juice.update(dt, camera, baseFov);
   ========================================================================== */
import * as THREE from 'three';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const BOUNCE_VS = /* glsl */`
attribute vec4 iPos;   // xyz: world center, w: radius
attribute vec4 iCol;   // rgb: light color, w: intensity (0..1)
varying vec2 vUv;
varying vec3 vCol;
varying float vInt;

void main() {
  if (iCol.w <= 0.004 || iPos.w <= 0.05) {
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  vec3 wp = iPos.xyz + vec3(position.x * iPos.w, 0.06, position.z * iPos.w);
  vUv = uv * 2.0 - 1.0;
  vCol = iCol.rgb;
  vInt = iCol.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const BOUNCE_FS = /* glsl */`
varying vec2 vUv;
varying vec3 vCol;
varying float vInt;

void main() {
  float r = length(vUv);
  if (r >= 1.0) discard;
  // Soft physical inverse-square-like radial floor illumination pool (zero hard ring edge!)
  float falloff = pow(max(0.0, 1.0 - r), 2.35);
  float hotCore = exp(-r * r * 7.5) * 0.55;
  float val = (falloff * 0.72 + hotCore) * vInt;
  if (val <= 0.005) discard;
  gl_FragColor = vec4(vCol * val, clamp(val, 0.0, 1.0));
}`;

export function createVfxCameraJuice({
  heightAt = () => 0,
  maxFlashes = 10,
} = {}) {
  const object = new THREE.Group();
  object.name = 'vfx-camera-juice-root';

  const baseGeo = new THREE.PlaneGeometry(2, 2);
  baseGeo.rotateX(-Math.PI * 0.5);

  const geo = new THREE.InstancedBufferGeometry();
  geo.index = baseGeo.index;
  geo.setAttribute('position', baseGeo.attributes.position);
  geo.setAttribute('uv', baseGeo.attributes.uv);

  const posArr = new Float32Array(maxFlashes * 4);
  const colArr = new Float32Array(maxFlashes * 4);
  const posBuf = new THREE.InstancedBufferAttribute(posArr, 4).setUsage(THREE.DynamicDrawUsage);
  const colBuf = new THREE.InstancedBufferAttribute(colArr, 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iPos', posBuf);
  geo.setAttribute('iCol', colBuf);
  geo.instanceCount = 0;

  const mat = new THREE.ShaderMaterial({
    vertexShader: BOUNCE_VS,
    fragmentShader: BOUNCE_FS,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;
  object.add(mesh);

  const flashes = [];
  let trauma = 0;
  let fovKick = 0;
  let fovVel = 0;
  let clock = 0;

  // Anticipation tension (FOV pull-in + micro tremor during heavy charge)
  let chargeAge = 0;
  let chargeDur = 0;
  let chargePull = 0;
  let chargeTremor = 0;

  // Sakuga Impact Frame + Micro Hit-Stop state
  let impactEnabled = true;
  let hitStopRem = 0;
  let hitStopScale = 1.0;
  let impactAge = 99;
  let impactDur = 0.20;
  let impactInkDur = 0.044;
  let impactHeavy = false;
  let impactElem = 0; // 0 = fire, 1 = ice
  let impactStrength = 0;
  const impactWorldPos = new THREE.Vector3();
  const _proj = new THREE.Vector3();

  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3();
  const _shakeOff = new THREE.Vector3();
  const _appliedOff = new THREE.Vector3();
  let shakeActive = false;

  /** Begin anticipation charge tension: gently pulls FOV inward & adds rising tremor before launch! */
  function beginCharge(duration = 0.85, { fovPull = -3.6, tremor = 0.14 } = {}) {
    chargeAge = 0;
    chargeDur = Math.max(0.1, duration);
    chargePull = fovPull;
    chargeTremor = tremor;
  }

  /** Cancel charge tension cleanly (called automatically when launch impulse triggers). */
  function endCharge() {
    chargeDur = 0;
    chargeAge = 0;
    chargePull = 0;
    chargeTremor = 0;
  }

  /** Trigger Sakuga Impact Frame (high-contrast ink flash + radial anime focus lines + chromatic shock) + micro hit-stop! */
  function impactFrame(pos, {
    element = 'fire',
    heavy = true,
  } = {}) {
    if (!impactEnabled) return;
    if (pos) impactWorldPos.set(pos[0], pos[1] + (heavy ? 0.8 : 0.4), pos[2]);
    impactElem = element === 'water' ? 2 : element === 'ice' ? 1 : 0;
    impactHeavy = !!heavy;
    impactAge = 0;
    if (heavy) {
      impactInkDur = 0.044;  // ~2.6 crisp frames @ 60fps: unmistakable Sakuga ink-contrast beat!
      impactDur = 0.22;      // total impact window (ink beat + radial chromatic/zoom shock)
      impactStrength = 1.0;
      hitStopRem = 0.072;    // micro hit-stop freeze on apex of blast
      hitStopScale = 0.06;
    } else {
      impactInkDur = 0.0;    // quick shots skip full ink invert (never strobe on rapid fire!)
      impactDur = 0.11;      // crisp subtle radial chromatic pop only
      impactStrength = 0.42;
      hitStopRem = Math.max(hitStopRem, 0.020);
      hitStopScale = Math.min(hitStopScale, 0.28);
    }
  }

  function impulse(pos, {
    strength = 0.45,
    fovPunch = 2.0,
    color = null,
    radius = 6.0,
    duration = 0.55,
    flashGain = 0.62,
  } = {}) {
    // Releasing/impacting snaps out of charge pull cleanly!
    if (chargeDur > 0 && fovPunch > 0.5) endCharge();
    trauma = clamp(trauma + strength, 0, 1.0);
    fovKick = clamp(fovKick + fovPunch, -5.0, 7.0);
    if (color && pos) {
      if (flashes.length >= maxFlashes) flashes.shift();
      const gy = heightAt(pos[0], pos[2]);
      flashes.push({
        x: pos[0], y: gy, z: pos[2],
        r0: radius * 0.55, r1: radius,
        r: color[0], g: color[1], b: color[2],
        gain: flashGain, age: 0, life: duration,
      });
    }
  }

  /** Step real-time hit-stop & impact-frame timers (always advances at real dt so camera/FX stay 60fps smooth!). */
  function stepRealTime(realDt) {
    if (hitStopRem > 0) {
      hitStopRem = Math.max(0, hitStopRem - realDt);
      if (hitStopRem <= 0) hitStopScale = 1.0;
    }
    if (impactAge < impactDur) {
      impactAge += realDt;
    }
  }

  function getTimeScale() {
    return (impactEnabled && hitStopRem > 0) ? hitStopScale : 1.0;
  }

  function update(dt, camera, baseFov) {
    clock += dt;

    // 0) Anticipation charge tension (builds smoothly during final 70% of charge)
    let chargeFovOff = 0;
    let extraTremor = 0;
    if (chargeDur > 0) {
      chargeAge += dt;
      const u = clamp(chargeAge / chargeDur, 0, 1);
      // Ease-in anticipation zoom pull (deepens most dramatically right before release!)
      const tension = u * u * (3 - 2 * u);
      chargeFovOff = chargePull * tension;
      extraTremor = chargeTremor * u * u;
      if (chargeAge >= chargeDur) endCharge();
    }

    // 1) Trauma decay & crisp multi-frequency shake vector (applied reversibly around render!)
    const effTrauma = clamp(trauma + extraTremor, 0, 1.0);
    if (effTrauma > 0.001 && camera) {
      const sq = effTrauma * effTrauma;
      const sx = (Math.sin(clock * 47.3) * 0.65 + Math.cos(clock * 89.1) * 0.35) * sq * 0.24;
      const sy = (Math.cos(clock * 53.7) * 0.65 + Math.sin(clock * 97.3) * 0.35) * sq * 0.20;
      _right.setFromMatrixColumn(camera.matrixWorld, 0);
      _up.setFromMatrixColumn(camera.matrixWorld, 1);
      _shakeOff.copy(_right).multiplyScalar(sx).addScaledVector(_up, sy);
      shakeActive = true;
      trauma = Math.max(0, trauma - dt * 1.95);
    } else {
      _shakeOff.set(0, 0, 0);
      shakeActive = false;
    }

    // 2) Spring-damped elastic FOV punch + anticipation zoom pull
    if (camera && baseFov !== undefined) {
      const k = 120, damp = 15;
      fovVel += (-k * fovKick - damp * fovVel) * dt;
      fovKick += fovVel * dt;
      if (Math.abs(fovKick) < 0.01 && Math.abs(fovVel) < 0.05) { fovKick = 0; fovVel = 0; }
      const desiredFov = baseFov + fovKick + chargeFovOff;
      if (Math.abs(camera.fov - desiredFov) > 0.01) {
        camera.fov = desiredFov;
        camera.updateProjectionMatrix();
      }
    }

    // 3) Step ground bounce-light flashes
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      f.age += dt;
      if (f.age >= f.life) flashes.splice(i, 1);
    }

    const n = flashes.length;
    geo.instanceCount = n;
    mesh.visible = n > 0;
    if (n > 0) {
      for (let i = 0; i < n; i++) {
        const f = flashes[i], j = i * 4;
        const u = clamp(f.age / f.life, 0, 1);
        const rad = f.r0 + (f.r1 - f.r0) * Math.pow(u, 0.42);
        const inten = Math.pow(1 - u, 1.75) * Math.min(1, u * 18) * f.gain;
        posArr[j] = f.x; posArr[j + 1] = f.y; posArr[j + 2] = f.z; posArr[j + 3] = rad;
        colArr[j] = f.r; colArr[j + 1] = f.g; colArr[j + 2] = f.b; colArr[j + 3] = inten;
      }
      posBuf.needsUpdate = colBuf.needsUpdate = true;
    }
  }

  /** Returns projected screen UV + ink/chromatic intensities for `finalPass` Sakuga Impact Frame! */
  function getImpactState(camera) {
    if (!impactEnabled || impactAge >= impactDur) {
      return { active: false, ink: 0, shock: 0, uvX: 0.5, uvY: 0.5, elem: impactElem };
    }
    let uvX = 0.5, uvY = 0.5;
    if (camera) {
      _proj.copy(impactWorldPos).project(camera);
      if (_proj.z >= -1 && _proj.z <= 1) {
        uvX = clamp(_proj.x * 0.5 + 0.5, 0.1, 0.9);
        uvY = clamp(_proj.y * 0.5 + 0.5, 0.1, 0.9);
      }
    }
    let ink = 0;
    let shock = 0;
    if (impactHeavy && impactInkDur > 0 && impactAge < impactInkDur) {
      // Stage 0: razor-crisp Sakuga high-contrast ink & focus-line frame hitting at full punch on frame 1!
      const ku = clamp(impactAge / impactInkDur, 0, 1);
      ink = (0.96 - 0.32 * ku * ku) * impactStrength;
      shock = 1.0 * impactStrength;
    } else {
      // Stage 1: radial chromatic aberration + focus zoom shock decaying cleanly
      const su = clamp((impactAge - impactInkDur) / Math.max(0.01, impactDur - impactInkDur), 0, 1);
      shock = Math.pow(1.0 - su, 1.65) * impactStrength;
    }
    return { active: true, ink, shock, uvX, uvY, elem: impactElem };
  }

  function applyCamera(camera) {
    if (!shakeActive || !camera) return;
    _appliedOff.copy(_shakeOff);
    camera.position.add(_appliedOff);
    camera.updateMatrixWorld();
  }

  function restoreCamera(camera) {
    if (!shakeActive || !camera) return;
    camera.position.sub(_appliedOff);
    camera.updateMatrixWorld();
    _appliedOff.set(0, 0, 0);
  }

  function setImpactEnabled(v) {
    impactEnabled = !!v;
    if (!impactEnabled) {
      hitStopRem = 0;
      hitStopScale = 1.0;
      impactAge = 99;
    }
  }

  function clear() {
    flashes.length = 0;
    trauma = 0;
    fovKick = 0;
    fovVel = 0;
    endCharge();
    hitStopRem = 0;
    hitStopScale = 1.0;
    impactAge = 99;
    shakeActive = false;
    _shakeOff.set(0, 0, 0);
    geo.instanceCount = 0;
    mesh.visible = false;
  }

  function warm(renderer) {
    if (!renderer) return;
    const tmpScene = new THREE.Scene();
    const tmpCam = new THREE.PerspectiveCamera(45, 1, 0.1, 20);
    tmpCam.position.set(0, 2, 4);
    const prevVis = mesh.visible;
    mesh.visible = true;
    tmpScene.add(mesh);
    renderer.compile(tmpScene, tmpCam);
    mesh.visible = prevVis;
    object.add(mesh);
  }

  return {
    object,
    beginCharge,
    endCharge,
    impactFrame,
    impulse,
    stepRealTime,
    getTimeScale,
    getImpactState,
    setImpactEnabled,
    update,
    applyCamera,
    restoreCamera,
    clear,
    warm,
  };
}
