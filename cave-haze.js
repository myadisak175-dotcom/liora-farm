/* ==========================================================================
   cave-haze.js  —  mist in the rock's clefts, in a room of the caves' kit (since 29 Nov 2026)

     const haze = createCaveHaze({ haze })      // the room's json "haze" (tools/make-cave-room.py bakes it):
                                                //   { colour, thick, patches: [[x, y, z, r, rise], ...] }
                                                // null when the room has none
     createCaveGround({ ..., haze })            // the rock is drawn seen through the mist (HAZE_VS, HAZE_FS, below)
     every frame: haze.update(dt, camera)       // which patches are in view (HAZE_MAX at most), each drifting a little

   One job. The user, of the green hall's air (29 Nov 2026; her picture of it Made in Abyss, "สวยแต่ไม่น่าไว้ใจ"): not
   a fog over everything but mist in patches, "คล้ายหมอกตามซอกผา", as it hangs in a cliff's clefts. The tool lays the
   patches by rule where the walls fold in round the air; this draws them.

   A patch is a soft ball of mist, thick at its middle and nothing at its edge, `rise` times as tall as wide. It is NOT a
   card: a card standing in a cleft is cut where it meets the rock, in a hard line. Instead the rock's own shader works
   out, for each point of the rock, how much mist lies between the eye and that point (a ball's thickness along a line
   is a sum in closed form), and veils the point by it. So the rock behind a patch is seen through it, nothing is cut
   where mist meets rock, the mist is thickest where the eye looks through most of it, and an eye inside a patch is in
   mist. It is worked out at the rock's points (0.4 m apart, finer than any patch: HAZE_VS), and over that, at every
   pixel, a slow picture of wisps creeping upward, so a patch is not a smooth ball (HAZE_FS). Mist in shade is a little
   darker than mist in the light.

   THE GRASS, THE FLOWERS AND THE WATER ARE SEEN THROUGH IT TOO (since 29 Nov 2026): each works out the same sum at its
   own points (a blade's, a flower's, the water's and the falls') and veils itself by the same wisps
   (createCaveGrass / createCaveFlowers / createCaveWater({ ..., haze }): the same uniforms, so one update moves all).
   Before, only the rock was: the green hall's patches hang on its walls, over no grass; but the gate's gorge has mist
   over its lawn, and where a patch sank to the floor the ground went grey under bright green blades, moss with no grass
   on it grey all over, as if in a shadow (the user, her phone by its south pool: "อันนี้เป็นปัญหาเงาเหรอ"). The water's
   own colour and what it adds (foam, sparks) are veiled; what shows through it is the rock's, veiled already.
   What is not seen through it: the things in the room and her (near the eye, where it veils little).
   Its cost: HAZE_MAX patches at most each frame, the nearest of those in view (a patch out of view can veil nothing
   seen; one far off fades out before it is dropped, so none goes out at once), each a few dozen sums at each point of
   the rock, the grass, the flowers and the water, or a few compares where it lies wholly outside the box round the line
   from the eye to the point (most do, for a blade near the eye: passed over, the sum the same); one picture read twice
   at each pixel the mist lies on (none where it does not).
   ========================================================================== */
import * as THREE from 'three';

export const HAZE_MAX = 20;

// THE VERTEX SHADER'S PART: put before main(); in main(), with the point in the world `w` and its distance from the eye
// `d`:  vHaze = hazeAlong(cameraPosition, (w.xyz - cameraPosition) / d, d);
export const HAZE_VS = /* glsl */`
uniform vec4 uHazeA[${HAZE_MAX}];          // a patch's middle (xyz) and how wide (w: m, half across)
uniform vec4 uHazeB[${HAZE_MAX}];          // x: how many times as tall as wide; y: how thick
uniform int uHazeN;
varying float vHaze;
// how much of what lies far along the line from ro (rd: a step of a metre) is hidden by the patches: 0 none .. 1 all
float hazeAlong(vec3 ro, vec3 rd, float far) {
  float tau = 0.0;
  vec3 e = ro + rd * far, lo = min(ro, e), hi = max(ro, e);      // (the box round the line from the eye to the point)
  for (int i = 0; i < ${HAZE_MAX}; i++) {
    if (i >= uHazeN) break;
    vec4 a = uHazeA[i]; vec4 b = uHazeB[i];
    vec3 R = vec3(a.w, a.w * b.x, a.w);
    // a patch wholly outside that box lies on no part of the line: passed at once (what it gave was nothing already: the
    // same sum, less work; most patches are, for a blade of grass or a point of rock near the eye)
    if (any(greaterThan(a.xyz - R, hi)) || any(lessThan(a.xyz + R, lo))) continue;
    vec3 o = (ro - a.xyz) / R, d = rd / R;                // (in the patch's own measure: its edge at 1)
    float A = dot(d, d), t0 = -dot(o, d) / A;            // t0: how far along the line it passes nearest the middle
    vec3 p = o + d * t0;
    float m = dot(p, p) - 1.0;                           // below 0: the line goes through the patch
    if (m >= 0.0) continue;
    float s = sqrt(-m / A);                              // half its way through, in metres along the line
    float u1 = max(-s, -t0), u2 = min(s, far - t0);      // from the eye (or where it goes in) to the rock (or out)
    if (u2 <= u1) continue;
    // the mist's thickness (1 - |p + d u|^2)^2 = (A u^2 + m)^2 (soft to its edge), summed from u1 to u2, as a part of
    // a line straight through its middle. Summed about the line's nearest point to the middle, so every number stays
    // small: summed from the eye, a patch 50 m off made numbers in the millions whose difference was the mist, and a
    // phone's single precision turned that into noise that flickered as the patch drifted (29 Nov 2026)
    float k4 = A * A / 5.0, k2 = 2.0 * A * m / 3.0, k0 = m * m;
    float i2 = u2 * (k0 + u2 * u2 * (k2 + u2 * u2 * k4));
    float i1 = u1 * (k0 + u1 * u1 * (k2 + u1 * u1 * k4));
    tau += (i2 - i1) * b.y * 0.9375 / a.w;
  }
  return 1.0 - exp(-1.6 * tau);
}`;

// THE FRAGMENT SHADER'S PART: put before main(); at its end, the light on the point in L:  col = hazeOver(col, vW, L);
// (or, where light is added over what shows through, as the water's: k = hazeK(vW); col = mix(col, hazeMist(L), k); add *= 1.0 - k;)
export const HAZE_FS = /* glsl */`
uniform vec3 uHazeCol;
uniform float uHazeT;
uniform sampler2D uHazeWisp;
varying float vHaze;
// how much of the point at w the mist hides (0 .. 0.85): vHaze, torn into wisps (the mist torn, not a ball)
float hazeK(vec3 w) {
  if (vHaze < 0.002) return 0.0;
  vec2 q = vec2(w.x + w.z, w.y);
  float a = texture2D(uHazeWisp, q * 0.035 + vec2(0.0, -uHazeT * 0.008)).r;
  float b = texture2D(uHazeWisp, q * 0.08 + vec2(0.37, -uHazeT * 0.019)).r;
  return clamp(vHaze * 1.7 * smoothstep(0.08, 0.88, 0.7 * a + 0.3 * b), 0.0, 0.85);
}
// the mist's own colour where the light on it is L (a little darker in shade)
vec3 hazeMist(vec3 L) { return uHazeCol * mix(0.8, 1.06, clamp(dot(L, vec3(0.3333)) * 0.9, 0.0, 1.0)); }
vec3 hazeOver(vec3 col, vec3 w, vec3 L) {
  float k = hazeK(w);
  return k > 0.0 ? mix(col, hazeMist(L), k) : col;
}`;

const hex3 = (h) => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); };
const FADE = [120, 170];                  // m: a patch this far off fades to nothing (the room's own haze has it by then)

// a soft picture of wisps that repeats without a seam: value noise, three octaves, its contrast drawn up
function wispPicture(size = 128) {
  let s = 2463534242;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  const octaves = [[4, 1.0], [8, 0.5], [16, 0.25]].map(([n, amp]) => ({ n, amp, lat: Float32Array.from({ length: n * n }, rnd) }));
  const data = new Uint8Array(size * size);
  const ease = (t) => t * t * (3 - 2 * t);
  let lo = Infinity, hi = -Infinity;
  const raw = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0;
    for (const { n, amp, lat } of octaves) {
      const fx = (x / size) * n, fy = (y / size) * n, ix = Math.floor(fx), iy = Math.floor(fy);
      const tx = ease(fx - ix), ty = ease(fy - iy);
      const at = (i, j) => lat[((j % n) + n) % n * n + ((i % n) + n) % n];
      const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * tx, bot = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * tx;
      v += amp * (top + (bot - top) * ty);
    }
    raw[y * size + x] = v; lo = Math.min(lo, v); hi = Math.max(hi, v);
  }
  for (let i = 0; i < raw.length; i++) data[i] = Math.round(255 * ease((raw[i] - lo) / (hi - lo)));
  const t = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function createCaveHaze({ haze = null } = {}) {
  if (!haze || !haze.patches || !haze.patches.length) return null;
  const thick = haze.thick ?? 1.0;
  // each patch drifts on its own: a little up and down, a little along, its size breathing (slow: a minute or so round)
  const P = haze.patches.map((p, i) => ({ x: p[0], y: p[1], z: p[2], r: p[3], rise: p[4] || 1.4, ph: i * 2.399, sp: 0.7 + ((i * 0.618034) % 1) * 0.6 }));
  const A = Array.from({ length: HAZE_MAX }, () => new THREE.Vector4());
  const B = Array.from({ length: HAZE_MAX }, () => new THREE.Vector4());
  const wisp = wispPicture();
  const uniforms = {
    uHazeA: { value: A }, uHazeB: { value: B }, uHazeN: { value: 0 },
    uHazeCol: { value: Array.isArray(haze.colour) ? new THREE.Vector3(...haze.colour) : hex3(haze.colour || '#d6ece2') },
    uHazeT: { value: 0 }, uHazeWisp: { value: wisp },
  };
  const frustum = new THREE.Frustum(), m = new THREE.Matrix4(), ball = new THREE.Sphere();
  const near = [];
  let t = 0;
  return {
    uniforms, stats: { patches: P.length },
    get shown() { return uniforms.uHazeN.value; },
    update(dt, camera) {
      t += dt; uniforms.uHazeT.value = t;
      if (!camera) return;
      camera.updateMatrixWorld();                       // (the eye as moved this frame: three.js works it out only as it draws)
      m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(m);
      near.length = 0;
      for (const p of P) {
        const a = t * p.sp;
        const x = p.x + 0.12 * p.r * Math.cos(a * 0.07 + p.ph * 1.7);
        const y = p.y + 0.18 * p.r * Math.sin(a * 0.11 + p.ph);
        const z = p.z + 0.12 * p.r * Math.sin(a * 0.06 + p.ph * 0.9);
        const r = p.r * (1 + 0.07 * Math.sin(a * 0.17 + p.ph * 0.5));
        ball.center.set(x, y, z); ball.radius = 1.3 * r * Math.max(1, p.rise);      // (a little wider: the eye turns between frames)
        if (!frustum.intersectsSphere(ball)) continue;
        near.push({ x, y, z, r, rise: p.rise, d: camera.position.distanceToSquared(ball.center) });
      }
      near.sort((u, v) => u.d - v.d);
      const n = Math.min(HAZE_MAX, near.length);
      for (let i = 0; i < n; i++) {
        const q = near[i], far = Math.sqrt(q.d);
        const fade = 1 - Math.min(1, Math.max(0, (far - FADE[0]) / (FADE[1] - FADE[0])));      // (far off: faded before it is dropped)
        A[i].set(q.x, q.y, q.z, q.r); B[i].set(q.rise, thick * fade * fade * (3 - 2 * fade), 0, 0);
      }
      uniforms.uHazeN.value = n;
    },
    dispose() { wisp.dispose(); },
  };
}
