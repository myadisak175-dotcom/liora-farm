/* ==========================================================================
   serpent-breath.js  —  the leaf serpent's breath as it is seen (2 Dec 2026; the user, of the model serpent in play: "อยาก
   ให้ลำตัวน้องมีอนิเมชั่นขยับได้ด้วยตอนเล่นอ่ะ ได้ไหม อยากให้ดูมีชีวิตจริงๆ ดูหายใจได้ ดูมีชีวิต"). One job: its breath's
   rhythm, and the mist out of its nostrils as it breathes out (leaf-serpent-model.js swells its body with it).

     const breath = createSerpentBreath({ fog })
     breath.object             the mist (one draw): add it to the scene with the serpent
     breath.tick(dt, heard)    its clock: `heard` s into her take as it is heard now (serpent-sounds.js: ss.breathTime),
                               or null (no sound yet, or none): its own clock then, going round the same
                               -> breath.t (s into the take), breath.full (0 out .. 1 in), breath.flow (how fast it
                               breathes out now: 0 .. about 1)
     breath.update(dt, head, k)   the mist: head (a Matrix4, its head's frame: snout at 0, along +z out of its snout, up +y,
                               leaf-serpent-model.js' head.matrix), k how much it breathes now (0 asleep .. 1 awake)
     breath.warm()             its shader made before the page's warm-up

   ITS RHYTHM is her take's own (assets/audio/serpent/breath.mp3, made from her ElevenLabs take "Slow heavy breathing of a
   giant reptile at rest, deep soft inhale and long exhale through the nostrils"): BREATH.full is how full it is every
   half second over the take, read off how loud the take is (the air through its nostrils summed: in from 0.5 to 5.1 s,
   out from 5.2 to 9.5 s, still to the loop's end, 11.17 s). Heard, the sound's own clock leads (its loop is started where
   this clock is: serpent-sounds.js), so what she sees is what she hears. If the take is made again, read its keys again
   (how loud it is, half a second at a time, summed) and change BREATH.
   ITS MIST: as it breathes out, soft puffs out of its two nostrils (the pits sculpted in her head's snout: BREATH.nose),
   forward, out to its sides and a little down, swelling and thinning as they drift, rising a little, gone in 2.6 s; as
   many as it breathes out hard (most as its breath first goes out), the room's haze over them as over everything.
   ========================================================================== */
import * as THREE from 'three';

export const BREATH = {
  loop: 11.17,                       // s: the take's loop (serpent-sounds.js plays it round and round)
  step: 0.5,                         // s between the keys
  full: [0.0, 0.01, 0.08, 0.16, 0.26, 0.36, 0.52, 0.67, 0.82, 0.95, 0.99, 0.92, 0.81, 0.75, 0.68, 0.56, 0.39, 0.23, 0.13, 0.01, 0.0, 0.0, 0.0],
  // its nostrils in its head's frame (m: across, up, along out of its snout; the way a puff leaves each, the right one)
  nose: { at: [0.6, 0.03, -0.62], dir: [0.55, -0.28, 0.79] },
  mist: { most: 32, rate: 9, life: 2.6, speed: 1.9, drag: 1.4, rise: 0.22, size: [0.25, 1.6], alpha: 0.15 },
};

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// how full its breath is t s into the take (0 out .. 1 in): its keys, eased between (round the loop's end)
export function breathFull(t) {
  const K = BREATH.full, n = K.length, L = BREATH.loop;
  t = ((t % L) + L) % L;
  const f = t / BREATH.step, i = Math.floor(f), u = f - i;
  const at = j => (j < 0 ? K[0] : j >= n ? 0 : K[j]);        // (past the last key: still, empty, to the loop's end)
  const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
  const v = 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
  return clamp(v, 0, 1);
}

const MIST_VS = /* glsl */`
attribute vec4 iAt;                   // where (world), how big
attribute vec2 iAge;                  // how far through its life (0..1), its own dice
uniform float uFogD;
varying vec2 vQ; varying float vAge, vDice, vHaze;
void main() {
  vec4 c = viewMatrix * vec4(iAt.xyz, 1.0);
  float a = iAge.y * 6.2832;
  vec2 r = vec2(cos(a), sin(a));
  vec2 q = vec2(position.x * r.x - position.y * r.y, position.x * r.y + position.y * r.x);    // (each turned its own way)
  c.xy += q * iAt.w;
  vQ = position.xy; vAge = iAge.x; vDice = iAge.y;
  vHaze = clamp(1.0 - exp(-length(c.xyz) * uFogD), 0.0, 0.88);
  gl_Position = projectionMatrix * c;
}`;
const MIST_FS = /* glsl */`
uniform vec3 uHaze, uTint; uniform float uAlpha, uTime;
varying vec2 vQ; varying float vAge, vDice, vHaze;
void main() {
  float d = length(vQ);
  // a soft puff, its edge torn a little (two slow ripples round it), thinning as it swells
  float a = atan(vQ.y, vQ.x);
  float edge = 0.82 + 0.1 * sin(a * 3.0 + vDice * 20.0 + uTime * 0.7) + 0.06 * sin(a * 5.0 - vDice * 11.0);
  float m = smoothstep(edge, edge * 0.25, d);
  float life = smoothstep(0.0, 0.12, vAge) * (1.0 - smoothstep(0.35, 1.0, vAge));
  float al = m * life * uAlpha;
  if (al < 0.004) discard;
  gl_FragColor = vec4(mix(uTint, uHaze, vHaze * 0.7), al);
}`;

export function createSerpentBreath({ fog = null } = {}) {
  const M = BREATH.mist, N = M.most;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const iAt = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), iAge = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2);
  iAt.setUsage(THREE.DynamicDrawUsage); iAge.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iAt', iAt); g.setAttribute('iAge', iAge); g.instanceCount = 0;
  const haze = fog ? (fog.colour.isVector3 ? fog.colour.clone() : new THREE.Vector3(...fog.colour)) : new THREE.Vector3(0.6, 0.7, 0.75);
  const U = { uHaze: { value: haze }, uFogD: { value: fog ? fog.density : 0 }, uTint: { value: new THREE.Vector3(0.93, 0.97, 0.94) }, uAlpha: { value: M.alpha }, uTime: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: MIST_VS, fragmentShader: MIST_FS, transparent: true, depthWrite: false });
  const object = new THREE.Mesh(g, mat);
  object.frustumCulled = false; object.renderOrder = 4;

  // its puffs: where, which way, how old (s), how long they last, their dice
  const P = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), age: 1e9, life: M.life, dice: 0 }));
  let clock = Math.random() * BREATH.loop, owed = 0, nose = 0, time = 0;
  const vN = new THREE.Vector3(), vD = new THREE.Vector3(), rnd = () => Math.random();
  const breath = {
    object, t: clock, full: breathFull(clock), flow: 0,
    tick(dt, heard) {
      const before = breath.full, L = BREATH.loop;
      clock = (clock + dt) % L;
      if (heard != null && Number.isFinite(heard)) {
        // heard: its clock is the sound's (started where this one was: one and the same); should they ever part (the
        // sound put to sleep and woken, the page's frames slower than the sound), this one is brought back to it gently
        const d = ((heard - clock) % L + 1.5 * L) % L - 0.5 * L;
        clock = Math.abs(d) < 0.25 ? heard : (clock + clamp(d, -0.5 * dt, 0.5 * dt) + L) % L;
      }
      breath.t = clock;
      breath.full = breathFull(clock);
      // how fast it breathes out (its keys fall at most some 0.28 a second: 1 at that)
      breath.flow = dt > 0 ? clamp((before - breath.full) / dt / 0.28, 0, 1.4) : 0;
      return breath;
    },
    update(dt, head, k = 1) {
      time += dt; U.uTime.value = time;
      // new puffs as it breathes out, from each nostril in turn
      owed += M.rate * breath.flow * k * dt;
      while (owed >= 1 && head) {
        owed -= 1;
        const q = P.reduce((a, b) => (b.age / b.life > a.age / a.life ? b : a));     // (the oldest: none past N at once)
        const s = nose++ % 2 ? -1 : 1, d = 0.12;
        vN.set(BREATH.nose.at[0] * s, BREATH.nose.at[1], BREATH.nose.at[2]).applyMatrix4(head);
        vD.set(BREATH.nose.dir[0] * s + (rnd() - 0.5) * d, BREATH.nose.dir[1] + (rnd() - 0.5) * d, BREATH.nose.dir[2]).transformDirection(head);
        q.p.copy(vN); q.v.copy(vD).multiplyScalar(M.speed * (0.7 + 0.5 * breath.flow) * (0.85 + 0.3 * rnd()));
        q.age = 0; q.life = M.life * (0.8 + 0.4 * rnd()); q.dice = rnd();
      }
      if (!head) owed = 0;
      // each drifts on, slowing, rising a little, swelling
      let n = 0;
      for (const q of P) {
        if (q.age >= q.life) continue;
        q.age += dt;
        q.v.multiplyScalar(Math.exp(-M.drag * dt)); q.v.y += M.rise * dt;
        q.p.addScaledVector(q.v, dt);
        const u = Math.min(1, q.age / q.life);
        iAt.array[n * 4] = q.p.x; iAt.array[n * 4 + 1] = q.p.y; iAt.array[n * 4 + 2] = q.p.z;
        iAt.array[n * 4 + 3] = M.size[0] + (M.size[1] - M.size[0]) * Math.sqrt(u);
        iAge.array[n * 2] = u; iAge.array[n * 2 + 1] = q.dice;
        n++;
      }
      g.instanceCount = n;
      if (n) { iAt.needsUpdate = iAge.needsUpdate = true; }
      object.visible = n > 0;
    },
    warm() {
      // one puff far below the floor, so its shader is made with the rest
      iAt.array.set([0, -1e4, 0, 0.01], 0); iAge.array.set([0.5, 0], 0); g.instanceCount = 1;
      iAt.needsUpdate = iAge.needsUpdate = true; object.visible = true;
    },
  };
  return breath;
}
