/* ==========================================================================
   cave-shafts.js  —  shafts of light in the air of a room of the caves' kit (since 30 Nov 2026, the temple's court)

     const shafts = createCaveShafts({ shafts, fogDensity })
       shafts   the room's json "shafts" (tools/make-cave-room.py): { colour: [r, g, b], beams: [[fx, fy, fz, tx, ty, tz,
                wide, power], ...] }: each beam from high in the air (f) down the way the room's sky shines to where it
                lands (t, a little under the ground), "wide" m across, "power" how bright (1: full)
     shafts is null when the room has none
     room.group.add(shafts.object);  every frame: shafts.update(dt)

   One job: the light of the room's sky seen in its air (the user's reference for the court: broad rays slanting down
   into a mossy ruin; of the gate before it: "no shafts of light"). Nothing is lit here: the light on the ground is the
   bake's, and the tool lays every beam along the very sky it baked, so a beam ends in sunlit ground.
   Each beam is ONE long square, turned about its own line to face the eye (never seen edge on); soft across, coming out
   of nothing at its top, finer rays inside it that drift slowly; faint from far off in the room's own fog, gone where
   the eye looks straight along it (a beam seen from its end is a disc, not a ray) and where the eye stands in it (the
   screen is not washed white). It is added to what is behind it and written to no depth: the rock cuts it where it
   stands in front, and where it meets the ground it simply ends, as light does. One draw for all of a room's beams.
   Its light is its own (noCave).
   ========================================================================== */
import * as THREE from 'three';

const VS = /* glsl */`
attribute vec3 aFrom;
attribute vec3 aTo;
attribute vec3 aBeam;            // how wide (m), how bright, its own dice
varying vec2 vUv;
varying float vA;
varying float vSeed;
varying float vD;
void main() {
  float t = 0.5 - position.y;                                    // 0 at its top, 1 where it lands
  vec3 axis = aTo - aFrom;
  vec3 dir = normalize(axis);
  vec3 c = aFrom + axis * t;
  vec3 toEye = cameraPosition - c;
  vec3 side = cross(dir, toEye);
  float sl = length(side);
  side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);
  vec3 wp = c + side * position.x * aBeam.x * (0.75 + 0.5 * t);  // (a little wider as it falls)
  float along = abs(dot(normalize(toEye), dir));
  vA = aBeam.y * (1.0 - smoothstep(0.8, 0.96, along));
  vUv = vec2(position.x * 2.0, t); vSeed = aBeam.z;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FS = /* glsl */`
uniform float uTime;
uniform float uFogD;
uniform vec3 uCol;
varying vec2 vUv;
varying float vA;
varying float vSeed;
varying float vD;
void main() {
  float x = vUv.x, t = vUv.y;
  float across = pow(max(1.0 - x * x, 0.0), 1.5);
  float rays = 0.5 + 0.5 * sin(x * 7.0 + vSeed * 40.0 + uTime * 0.11);
  rays *= 0.6 + 0.4 * sin(x * 19.0 - vSeed * 17.0 - uTime * 0.07);
  float a = across * (0.55 + 0.45 * rays) * smoothstep(0.0, 0.35, t) * (1.0 - 0.3 * t);
  a *= vA * exp(-vD * uFogD * 0.7) * smoothstep(1.5, 7.0, vD);
  gl_FragColor = vec4(uCol * a, 1.0);
}`;

export function createCaveShafts({ shafts = null, fogDensity = 0.015 } = {}) {
  const beams = shafts && shafts.beams ? shafts.beams : [];
  if (!beams.length) return null;
  const n = beams.length, plane = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = plane.index; g.setAttribute('position', plane.getAttribute('position'));
  const from = new Float32Array(n * 3), to = new Float32Array(n * 3), beam = new Float32Array(n * 3);
  beams.forEach((b, i) => { from.set(b.slice(0, 3), i * 3); to.set(b.slice(3, 6), i * 3); beam.set([b[6] ?? 3, b[7] ?? 1, (i * 0.618034 + 0.137) % 1], i * 3); });
  g.setAttribute('aFrom', new THREE.InstancedBufferAttribute(from, 3));
  g.setAttribute('aTo', new THREE.InstancedBufferAttribute(to, 3));
  g.setAttribute('aBeam', new THREE.InstancedBufferAttribute(beam, 3));
  g.instanceCount = n;
  const c = shafts.colour || [1, 0.97, 0.8], time = { value: 0 };
  const material = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS,
    uniforms: { uTime: time, uFogD: { value: fogDensity }, uCol: { value: new THREE.Vector3(c[0], c[1], c[2]).multiplyScalar(0.42) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  material.userData.noCave = true;
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'cave-shafts'; mesh.frustumCulled = false; mesh.renderOrder = 4;
  return {
    object: mesh, stats: { beams: n },
    update(dt) { time.value += dt; },
    dispose() { g.dispose(); material.dispose(); plane.dispose(); },
  };
}
