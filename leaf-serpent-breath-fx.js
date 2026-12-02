/* ==========================================================================
   leaf-serpent-breath-fx.js  —  the light the leaf serpent breathes (1 Dec 2026, its sheet's "เปิดปาก / เตรียมโจมตี" and
   "โจมตี / ปล่อยพลัง": a beam of green-white light out of its jaws with leaves whirling along it). One job: how its
   charge and its breath look. Nothing here hurts anyone: a fight is not made yet.

     const fx = createBreathFx({ heightAt })        heightAt(x, z): the floor under the beam (where it strikes)
     scene.add(fx.object)
     fx.update(dt, form)    every frame after the serpent: form.charge (0..1, motes and leaves drawn into its mouth),
                            form.beam (0..1: its light, from form.mouth along form.aim to where it meets the floor, at
                            most REACH m), form.mouth, form.aim
     fx.strikeAt            where its light meets the floor now (Vector3), or null

   Kept clean (the animation standard): one beam, one ring where it strikes, leaves and motes few and quick.
   ========================================================================== */
import * as THREE from 'three';

const REACH = 48;                    // m: as far as its light reaches
const LEAVES = 90, MOTES = 70;       // leaves whirling along the beam; motes and leaves drawn into its mouth as it charges
const TAU = Math.PI * 2;

const BEAM_VS = /* glsl */`
uniform vec3 uFrom, uTo; uniform float uR0, uR1, uOn;
varying vec2 vQ; varying float vAlong;
void main() {
  // a tube from its mouth to where it strikes: position.y 0..1 along, position.xz round (unit)
  vec3 ax = uTo - uFrom; float L = length(ax); vec3 d = ax / max(L, 1e-4);
  vec3 s = normalize(cross(d, abs(d.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), t = cross(d, s);
  float a = position.y, r = mix(uR0, uR1, a) * (0.25 + 0.75 * uOn) * (1.0 + 0.12 * sin(a * 40.0 - uOn * 3.0));
  vec3 p = uFrom + d * (a * L) + (s * position.x + t * position.z) * r;
  vQ = vec2(atan(position.z, position.x), a * L); vAlong = a;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const BEAM_FS = /* glsl */`
uniform float uTime, uOn;
varying vec2 vQ; varying float vAlong;
void main() {
  // bright down its middle seen from any side (the edge of the tube fades), streaming toward where it strikes
  float stream = 0.6 + 0.4 * sin(vQ.y * 0.9 - uTime * 26.0 + sin(vQ.x * 3.0) * 1.5);
  float twist = 0.5 + 0.5 * sin(vQ.x * 3.0 + vQ.y * 0.45 - uTime * 14.0);
  vec3 col = mix(vec3(0.30, 0.78, 0.30), vec3(0.86, 1.0, 0.66), 0.3 + 0.4 * twist) * stream;
  float a = uOn * smoothstep(0.0, 0.03, vAlong) * (1.0 - smoothstep(0.92, 1.0, vAlong) * 0.5);
  gl_FragColor = vec4(col * a * 0.55, 1.0);
}`;
const GLOW_VS = /* glsl */`
attribute vec4 iAt;                  // where; w: how big (m)
attribute vec4 iCol;                 // colour; w: how bright
varying vec2 vQ; varying vec4 vCol;
void main() {
  vec4 c = viewMatrix * vec4(iAt.xyz, 1.0);
  c.xy += position.xy * iAt.w;
  vQ = position.xy; vCol = iCol;
  gl_Position = projectionMatrix * c;
}`;
const GLOW_FS = /* glsl */`
varying vec2 vQ; varying vec4 vCol;
void main() {
  float d = length(vQ);
  float a = exp(-d * d * 4.0) * (1.0 - smoothstep(0.8, 1.0, d));
  gl_FragColor = vec4(vCol.rgb * a * vCol.w, 1.0);
}`;
const LEAF_VS = /* glsl */`
attribute vec4 iAt;                  // where; w: how big
attribute vec4 iDir;                 // the way it points; w: how see-through 0..1
uniform float uNear;                 // 1 while it charges: a leaf drawn in fades out as it comes so near the camera that it
                                     // would fill much of the picture (a flat leaf that near is a flat pale blot: in the
                                     // close shot of its eye they flew across its face); its breath's leaves (0) as they were
varying vec2 vQ; varying float vA, vNear;
void main() {
  vec3 d = normalize(iDir.xyz + vec3(1e-4, 0.0, 0.0));
  vec3 s = normalize(cross(d, vec3(0.0, 1.0, 0.0)) + vec3(0.0, 1e-4, 0.0));
  vec3 p = iAt.xyz + (d * position.y + s * position.x * 0.45) * iAt.w;
  vQ = position.xy; vA = iDir.w;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float big = iAt.w * projectionMatrix[1][1] / max(-(viewMatrix * vec4(iAt.xyz, 1.0)).z, 0.01);   // (its length, of the picture's height)
  vNear = 1.0 - uNear * smoothstep(0.1, 0.2, big);
  gl_Position = projectionMatrix * mv;
}`;
const LEAF_FS = /* glsl */`
varying vec2 vQ; varying float vA, vNear;
void main() {
  float y = vQ.y * 0.5 + 0.5, w = sin(3.1416 * y) * 0.95;
  if (abs(vQ.x) > w) discard;
  vec3 col = mix(vec3(0.38, 0.66, 0.2), vec3(0.86, 0.95, 0.42), y);
  gl_FragColor = vec4(col * vA * vNear, 1.0);
}`;

export function createBreathFx({ heightAt = () => 0 } = {}) {
  const object = new THREE.Group();
  const U = { uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3() }, uR0: { value: 0.5 }, uR1: { value: 1.25 }, uOn: { value: 0 }, uTime: { value: 0 } };
  const tube = new THREE.CylinderGeometry(1, 1, 1, 18, 24, true); tube.translate(0, 0.5, 0);
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
  const beam = new THREE.Mesh(tube, new THREE.ShaderMaterial({ uniforms: U, vertexShader: BEAM_VS, fragmentShader: BEAM_FS, ...add }));
  beam.frustumCulled = false; beam.renderOrder = 6;
  // glows: its mouth's, where it strikes, a ring there; and the charge's motes (one draw)
  const NG = 3 + MOTES, gg = new THREE.InstancedBufferGeometry();
  gg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); gg.setIndex([0, 1, 2, 0, 2, 3]);
  const gAt = new THREE.InstancedBufferAttribute(new Float32Array(NG * 4), 4), gCol = new THREE.InstancedBufferAttribute(new Float32Array(NG * 4), 4);
  gAt.setUsage(THREE.DynamicDrawUsage); gCol.setUsage(THREE.DynamicDrawUsage);
  gg.setAttribute('iAt', gAt); gg.setAttribute('iCol', gCol); gg.instanceCount = NG;
  const glows = new THREE.Mesh(gg, new THREE.ShaderMaterial({ vertexShader: GLOW_VS, fragmentShader: GLOW_FS, ...add }));
  glows.frustumCulled = false; glows.renderOrder = 7;
  // leaves: whirling along the beam, and drawn in as it charges (one draw)
  const NL = LEAVES, lg = new THREE.InstancedBufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); lg.setIndex([0, 1, 2, 0, 2, 3]);
  const lAt = new THREE.InstancedBufferAttribute(new Float32Array(NL * 4), 4), lDir = new THREE.InstancedBufferAttribute(new Float32Array(NL * 4), 4);
  lAt.setUsage(THREE.DynamicDrawUsage); lDir.setUsage(THREE.DynamicDrawUsage);
  lg.setAttribute('iAt', lAt); lg.setAttribute('iDir', lDir); lg.instanceCount = NL;
  const leafU = { uNear: { value: 1 } };
  const leaves = new THREE.Mesh(lg, new THREE.ShaderMaterial({ uniforms: leafU, vertexShader: LEAF_VS, fragmentShader: LEAF_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  leaves.frustumCulled = false; leaves.renderOrder = 7;
  object.add(beam, glows, leaves);
  const seeds = Array.from({ length: Math.max(NL, MOTES) }, (_, i) => [(i * 0.618034) % 1, (i * 0.414214 + 0.3) % 1, (i * 0.732051 + 0.7) % 1]);
  const to = new THREE.Vector3(), d = new THREE.Vector3(), s = new THREE.Vector3(), t = new THREE.Vector3(), p = new THREE.Vector3();
  let clock = 0, ring = 1, strike = null, wasOn = false;
  const fx = { object, get strikeAt() { return strike; } };
  fx.update = (dt, form) => {
    clock += dt; U.uTime.value = clock;
    const on = form.beam || 0, charge = Math.min(1, form.charge || 0), m = form.mouth, aim = form.aim;
    // where its light strikes: along its aim until the floor (or as far as it reaches)
    d.copy(aim).normalize();
    let L = REACH;
    if (d.y < -0.02) { for (let k = 1; k <= 48; k++) { const q = (k / 48) * REACH; p.copy(m).addScaledVector(d, q); if (p.y <= heightAt(p.x, p.z) + 0.2) { L = q; break; } } }
    to.copy(m).addScaledVector(d, L);
    strike = on > 0.05 && L < REACH ? to.clone() : null;
    if (on > 0.05 && !wasOn) ring = 0;                              // (a ring each time it begins)
    wasOn = on > 0.05;
    ring = Math.min(1, ring + dt / 0.55);
    U.uFrom.value.copy(m).addScaledVector(d, 0.6); U.uTo.value.copy(to); U.uOn.value = on;
    beam.visible = on > 0.01;
    s.crossVectors(d, Math.abs(d.y) < 0.95 ? t.set(0, 1, 0) : t.set(1, 0, 0)).normalize(); t.crossVectors(d, s);
    // ---- glows: its mouth (charging: gathering; breathing: blazing), where it strikes, the ring
    const gs = gAt.array, gc = gCol.array;
    gs.set([m.x, m.y, m.z, 1.4 + 2.0 * charge + 2.2 * on], 0); gc.set([0.6, 1.0, 0.5, 0.3 * charge + 0.55 * on], 0);
    gs.set([to.x, to.y + 0.3, to.z, 3.2 + 1.0 * Math.sin(clock * 30)], 4); gc.set([0.7, 1.0, 0.55, 0.6 * on], 4);
    gs.set([to.x, to.y + 0.15, to.z, 1 + 9 * ring], 8); gc.set([0.6, 0.95, 0.45, (1 - ring) * 0.9 * (strike ? 1 : 0)], 8);
    // ---- motes drawn into its mouth from all round as it charges (each on its own loop)
    for (let i = 0; i < MOTES; i++) {
      const [a, b, c] = seeds[i], ph = (clock * (0.9 + a * 0.6) + b) % 1, rr = (1 - ph) * (5 + 4 * c);
      const th = a * TAU + clock * 0.8, el = (b - 0.5) * 2.2;
      p.copy(m).addScaledVector(s, Math.cos(th) * Math.cos(el) * rr).addScaledVector(t, Math.sin(el) * rr).addScaledVector(d, Math.sin(th) * Math.cos(el) * rr * 0.6 + 1.2);
      gs.set([p.x, p.y, p.z, 0.22 + 0.25 * c], (3 + i) * 4);
      gc.set([0.75, 1.0, 0.55, charge * (1 - on) * Math.sin(Math.PI * ph) * 1.2], (3 + i) * 4);
    }
    gAt.needsUpdate = gCol.needsUpdate = true;
    // ---- leaves: whirling out along the beam while it breathes; drawn in while it charges (fading out very near the camera)
    const la = lAt.array, ld = lDir.array;
    leafU.uNear.value = on > 0.02 ? 0 : 1;
    for (let i = 0; i < NL; i++) {
      const [a, b, c] = seeds[i];
      if (on > 0.02) {
        const ph = (clock * (1.1 + a * 0.5) + b) % 1, along = ph * L, rr = 0.6 + 1.1 * ph + 0.4 * c, th = a * TAU + clock * 9 + along * 0.5;
        p.copy(m).addScaledVector(d, along).addScaledVector(s, Math.cos(th) * rr).addScaledVector(t, Math.sin(th) * rr);
        la.set([p.x, p.y, p.z, 0.45 + 0.35 * c], i * 4);
        ld.set([d.x + Math.cos(th) * 0.6, d.y + Math.sin(th) * 0.6, d.z, on * Math.min(1, ph * 8) * (1 - ph * 0.6)], i * 4);
      } else {
        const ph = (clock * (0.7 + a * 0.4) + b) % 1, rr = (1 - ph) * (7 + 4 * c), th = a * TAU + clock * 1.3 + c * 3;
        p.copy(m).addScaledVector(s, Math.cos(th) * rr).addScaledVector(t, Math.sin(th) * rr * 0.7 + (b - 0.5) * 3).addScaledVector(d, 1.5 + rr * 0.3);
        la.set([p.x, p.y, p.z, 0.3 + 0.22 * c], i * 4);
        ld.set([m.x - p.x, m.y - p.y, m.z - p.z, charge * Math.sin(Math.PI * ph) * (i % 3 === 0 ? 1 : 0)], i * 4);
      }
    }
    lAt.needsUpdate = lDir.needsUpdate = true;
    glows.visible = charge > 0.01 || on > 0.01 || ring < 1;
    leaves.visible = charge > 0.01 || on > 0.01;
  };
  fx.warm = () => { beam.visible = glows.visible = leaves.visible = true; };
  return fx;
}
