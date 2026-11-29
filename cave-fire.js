/* ==========================================================================
   cave-fire.js  —  the fires that burn in a room of the caves' kit (since 29 Nov 2026, the guardians' gate)

     const fire = createCaveFire({ lamps })
       lamps    the room's json "lamps" (tools/make-cave-room.py): those that say "fire": size (m) burn; each one's
                "at" is where its flame stands (a little over what it burns on), "colour" its light's
     fire is null when no lamp of the room is a fire
     room.group.add(fire.object);  every frame: fire.update(dt)

   One job: a flame where the bake hung a lamp that is a fire (its light on the rock is the lamp's own, baked: nothing is
   lit here). The boss hall's fires (boss-hall.js) are where its look comes from, warm here, by the lamp's own colour:
   each flame one upright square turned toward the eye, its shape drawn in the shader (a tongue that leans and tears as
   it rises, a paler heart); a soft halo round it; a few sparks going up. Three draws for all of a room's fires. Their
   light is their own (noCave).
   ========================================================================== */
import * as THREE from 'three';

const SPARKS = 7;                  // sparks a fire

const NOISE = /* glsl */`
float fhash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fhash(i), fhash(i + vec2(1.0, 0.0)), f.x), mix(fhash(i + vec2(0.0, 1.0)), fhash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;
const FLAME_VS = /* glsl */`
attribute vec4 aFire;            // where (the flame's foot), how big
attribute vec3 aCol;
attribute float aSeed;
uniform float uTime;
varying vec2 vUv;
varying vec3 vCol;
varying float vSeed;
void main() {
  float s = aFire.w * (0.93 + 0.07 * sin(uTime * 11.0 + aSeed * 40.0));
  vec3 c = aFire.xyz;
  vec3 toCam = normalize(vec3(cameraPosition.x - c.x, 0.0, cameraPosition.z - c.z) + vec3(1e-4));
  vec3 right = vec3(toCam.z, 0.0, -toCam.x);
  vec3 wp = c + right * position.x * s * 1.5 + vec3(0.0, (position.y + 0.5) * s * 1.75 - s * 0.1, 0.0);
  vUv = vec2(position.x * 2.0, position.y + 0.5); vSeed = aSeed; vCol = aCol;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const FLAME_FS = NOISE + /* glsl */`
uniform float uTime;
varying vec2 vUv;
varying vec3 vCol;
varying float vSeed;
void main() {
  vec2 p = vUv;
  float n1 = fnoise(vec2(p.x * 2.6 + vSeed * 7.0, p.y * 3.5 - uTime * 4.6));
  float n2 = fnoise(vec2(p.x * 5.5 - vSeed * 3.0, p.y * 7.5 - uTime * 7.8));
  float x = p.x + (n1 - 0.5) * 0.6 * p.y + (n2 - 0.5) * 0.22 * p.y;
  float w = 0.78 * pow(max(1.0 - p.y, 0.0), 0.7) * (0.6 + 0.4 * sin(p.y * 3.1416));
  float body = smoothstep(w, w * 0.25, abs(x)) * smoothstep(0.0, 0.1, p.y);
  float tip = smoothstep(1.0, 0.5 + (n2 - 0.5) * 0.35, p.y);
  float core = smoothstep(w * 0.5, 0.0, abs(x)) * smoothstep(0.62, 0.1, p.y) * smoothstep(0.0, 0.14, p.y);
  vec3 col = vCol * 1.05 * body * tip + mix(vec3(1.0, 0.88, 0.55), vCol, 0.45) * core * 0.7;
  gl_FragColor = vec4(col, 1.0);
}`;
const HALO_VS = /* glsl */`
attribute vec4 aHalo;            // where, how big
attribute vec3 aCol;
uniform float uTime;
varying vec2 vUv;
varying vec3 vCol;
varying float vA;
void main() {
  vUv = position.xy * 2.0; vCol = aCol;
  vec4 mv = viewMatrix * vec4(aHalo.xyz, 1.0);
  mv.xy += position.xy * aHalo.w * 2.0;
  mv.xyz += normalize(-mv.xyz) * min(aHalo.w * 0.6, 0.8);         // toward the eye: not cut by what it burns on
  float dist = length(mv.xyz);
  vA = (0.9 + 0.1 * sin(uTime * 7.0 + aHalo.x * 3.0 + aHalo.z)) * (1.0 - smoothstep(70.0, 110.0, dist)) * smoothstep(0.8, 3.0, dist);
  gl_Position = projectionMatrix * mv;
}`;
const HALO_FS = /* glsl */`
varying vec2 vUv;
varying vec3 vCol;
varying float vA;
void main() {
  float r = length(vUv);
  float a = exp(-r * r * 4.5) * (1.0 - smoothstep(0.8, 1.0, r));
  gl_FragColor = vec4(vCol * 0.26 * a * vA, 1.0);
}`;
const SPARK_VS = /* glsl */`
attribute vec4 aFire;
attribute vec3 aCol;
attribute float aSeed;
uniform float uTime, uPx;
varying vec3 vCol;
varying float vA;
void main() {
  float life = fract(uTime * (0.28 + 0.22 * fract(aSeed * 7.13)) + aSeed * 13.7);
  vec3 p = aFire.xyz + vec3(sin(aSeed * 40.0 + uTime * 1.3) * 0.3 * life, (0.3 + life * 3.0) * aFire.w, cos(aSeed * 23.0 + uTime * 1.1) * 0.3 * life);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_PointSize = (0.05 + 0.07 * (1.0 - life)) * uPx / max(-mv.z, 0.5);
  vA = (1.0 - life) * smoothstep(0.0, 0.08, life); vCol = aCol;
  gl_Position = projectionMatrix * mv;
}`;
const SPARK_FS = /* glsl */`
varying vec3 vCol;
varying float vA;
void main() {
  float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
  gl_FragColor = vec4(mix(vCol, vec3(1.0), 0.45) * a * vA * 1.4, 1.0);
}`;

export function createCaveFire({ lamps = [] } = {}) {
  const fires = lamps.filter((l) => l.fire > 0);
  if (!fires.length) return null;
  const n = fires.length, time = { value: 0 }, px = { value: 800 };
  const group = new THREE.Group();
  group.name = 'cave-fires';
  const plane = new THREE.PlaneGeometry(1, 1);
  const inst = (attrs, count) => {
    const g = new THREE.InstancedBufferGeometry();
    g.index = plane.index; g.setAttribute('position', plane.getAttribute('position'));
    for (const [name, arr, size] of attrs) g.setAttribute(name, new THREE.InstancedBufferAttribute(arr, size));
    g.instanceCount = count;
    return g;
  };
  const mat = (vs, fs, uniforms) => {
    const m = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    m.userData.noCave = true;
    return m;
  };
  const col = (l) => { const c = l.colour, m = Math.max(c[0], c[1], c[2], 1e-3); return [c[0] / m, c[1] / m, c[2] / m]; };
  // the flames
  const aFire = new Float32Array(n * 4), aCol = new Float32Array(n * 3), aSeed = new Float32Array(n);
  fires.forEach((l, i) => { aFire.set([l.at[0], l.at[1] - 0.45 * l.fire, l.at[2], l.fire * 0.6], i * 4); aCol.set(col(l), i * 3); aSeed[i] = (i * 0.618 + 0.21) % 1; });
  const flames = new THREE.Mesh(inst([['aFire', aFire, 4], ['aCol', aCol, 3], ['aSeed', aSeed, 1]], n), mat(FLAME_VS, FLAME_FS, { uTime: time }));
  flames.name = 'cave-flames';
  // a halo round each
  const aHalo = new Float32Array(n * 4);
  fires.forEach((l, i) => aHalo.set([l.at[0], l.at[1] - 0.1 * l.fire, l.at[2], l.fire * 1.15], i * 4));
  const halos = new THREE.Mesh(inst([['aHalo', aHalo, 4], ['aCol', aCol, 3]], n), mat(HALO_VS, HALO_FS, { uTime: time }));
  halos.name = 'cave-fire-halos';
  // sparks going up
  const m = n * SPARKS, sFire = new Float32Array(m * 4), sCol = new Float32Array(m * 3), sSeed = new Float32Array(m);
  fires.forEach((l, i) => { for (let k = 0; k < SPARKS; k++) { const q = i * SPARKS + k; sFire.set([l.at[0], l.at[1] - 0.2 * l.fire, l.at[2], l.fire * 0.6], q * 4); sCol.set(col(l), q * 3); sSeed[q] = (q * 0.754877 + 0.37) % 1; } });
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m * 3), 3));
  sg.setAttribute('aFire', new THREE.BufferAttribute(sFire, 4)); sg.setAttribute('aCol', new THREE.BufferAttribute(sCol, 3)); sg.setAttribute('aSeed', new THREE.BufferAttribute(sSeed, 1));
  const sparks = new THREE.Points(sg, mat(SPARK_VS, SPARK_FS, { uTime: time, uPx: px }));
  sparks.name = 'cave-fire-sparks';
  for (const o of [halos, flames, sparks]) { o.frustumCulled = false; o.renderOrder = 5; group.add(o); }
  return {
    object: group, stats: { fires: n },
    update(dt, camera) {
      time.value += dt;
      if (camera && camera.isPerspectiveCamera) px.value = (typeof innerHeight === 'number' ? innerHeight : 800) / (2 * Math.tan(camera.fov * Math.PI / 360));
    },
    dispose() { for (const o of [halos, flames, sparks]) { o.geometry.dispose(); o.material.dispose(); } plane.dispose(); },
  };
}
