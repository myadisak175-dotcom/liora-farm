/* ==========================================================================
   leaf-swarm-fx.js  —  what the leaf swarm boss's blows throw up off the ground: a ring of wind and dust running out
   from where a blow lands, and a few soft puffs of dust that spread and fade (as the falls' foot foam does: small
   puffs, not mounds). Light and brief, nothing that clutters it (the animation standard). One job: that.

     createSwarmFx({ heightAt }) -> fx
       fx.object                 add it to the scene
       fx.event(e)               the swarm's events: { type: 'hit', at, radius, power, near } (a ring and puffs) |
                                 { type: 'trail', dust } (a puff where what sweeps the ground touches it) |
                                 { type: 'step', at, power } (a puff at a footfall, the ground jolts a little) |
                                 { type: 'burst', at } (a faint gust); the rest throw nothing up
       fx.update(dt, camera)     every frame
       fx.shake                  how hard the ground jolts now (0..1), for the camera
   ========================================================================== */
import * as THREE from 'three';
import { mulberry32 } from './stylized-nature.js';

const RINGS = 4, PUFFS = 48;
const rgb = h => new THREE.Vector3(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

const RING_VS = /* glsl */`
attribute vec4 iRing;                // where it starts; w: how far it runs out
attribute vec3 iAge;                 // x: 0..1 how far through it is, y: how strong, z: 1 a blow, 0 a gust
varying vec2 vQ;
varying vec3 vAge;
void main() {
  vQ = position.xy;
  vAge = iAge;
  vec3 p = iRing.xyz + vec3(position.x, 0.0, position.y) * iRing.w * 1.08;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const RING_FS = /* glsl */`
uniform vec3 uDust;
varying vec2 vQ;
varying vec3 vAge;
void main() {
  float t = vAge.x, d = length(vQ) * 1.08;
  float r = 1.0 - pow(1.0 - t, 2.6);                                  // (out fast, slowing)
  float band = 0.07 + 0.16 * t;
  float ring = smoothstep(r - band, r - band * 0.3, d) * (1.0 - smoothstep(r - band * 0.3, r + 0.012, d));
  float inner = (1.0 - smoothstep(0.0, r, d)) * 0.18 * (1.0 - t);     // (a faint wash behind its front)
  float a = (ring * 0.55 + inner) * (1.0 - smoothstep(0.55, 1.0, t)) * vAge.y;
  if (a < 0.003) discard;
  gl_FragColor = vec4(uDust, a);
}`;
const PUFF_VS = /* glsl */`
attribute vec4 iPuff;                // where; w: how big
attribute vec2 iLife;                // x: 0..1 how far through it is, y: its own dice
varying vec2 vQ;
varying vec2 vLife;
void main() {
  vec4 c = viewMatrix * vec4(iPuff.xyz, 1.0);
  float grow = 0.45 + 0.75 * (1.0 - pow(1.0 - iLife.x, 2.0));
  c.xy += position.xy * iPuff.w * grow;
  vQ = position.xy * 2.0;
  vLife = iLife;
  gl_Position = projectionMatrix * c;
}`;
const PUFF_FS = /* glsl */`
uniform vec3 uDust, uShade;
varying vec2 vQ;
varying vec2 vLife;
void main() {
  float d = length(vQ);
  float body = 1.0 - smoothstep(0.2, 1.0, d);
  if (body < 0.01) discard;
  float lit = smoothstep(-0.8, 0.8, vQ.y + vQ.x * 0.3);                // (lit from above)
  vec3 col = mix(uShade, uDust, lit);
  float a = body * body * (1.0 - smoothstep(0.2, 1.0, vLife.x)) * 0.5;
  gl_FragColor = vec4(col, a);
}`;

export function createSwarmFx({ heightAt = () => 0 } = {}) {
  const rnd = mulberry32(911);
  const dyn = (n, c) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(c * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const plane = new THREE.PlaneGeometry(2, 2), quad = new THREE.PlaneGeometry(1, 1);
  // the rings
  const rGeo = new THREE.InstancedBufferGeometry();
  rGeo.index = plane.index; rGeo.setAttribute('position', plane.getAttribute('position'));
  const rAt = dyn(4, RINGS), rAge = dyn(3, RINGS);
  rGeo.setAttribute('iRing', rAt); rGeo.setAttribute('iAge', rAge); rGeo.instanceCount = RINGS;
  const rings = new THREE.Mesh(rGeo, new THREE.ShaderMaterial({ uniforms: { uDust: { value: rgb('#f3ead0') } }, vertexShader: RING_VS, fragmentShader: RING_FS,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  rings.frustumCulled = false; rings.renderOrder = 1;
  // the puffs
  const pGeo = new THREE.InstancedBufferGeometry();
  pGeo.index = quad.index; pGeo.setAttribute('position', quad.getAttribute('position'));
  const pAt = dyn(4, PUFFS), pLife = dyn(2, PUFFS);
  pGeo.setAttribute('iPuff', pAt); pGeo.setAttribute('iLife', pLife); pGeo.instanceCount = PUFFS;
  const puffs = new THREE.Mesh(pGeo, new THREE.ShaderMaterial({ uniforms: { uDust: { value: rgb('#efe2bf') }, uShade: { value: rgb('#c9b78e') } },
    vertexShader: PUFF_VS, fragmentShader: PUFF_FS, transparent: true, depthWrite: false }));
  puffs.frustumCulled = false; puffs.renderOrder = 3;
  const object = new THREE.Group();
  object.add(rings, puffs);

  const R = Array.from({ length: RINGS }, () => ({ t: 1, life: 1, x: 0, y: 0, z: 0, r: 1, k: 0, blow: 1 }));
  const P = Array.from({ length: PUFFS }, () => ({ t: 1, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, dice: 0 }));
  let nr = 0, np = 0;
  const fx = { object, shake: 0 };
  function ring(x, z, radius, k, life, blow) {
    const r = R[nr++ % RINGS];
    Object.assign(r, { t: 0, life, x, y: heightAt(x, z) + 0.06, z, r: radius, k, blow });
  }
  function puff(x, z, size, out, life) {
    const p = P[np++ % PUFFS], a = rnd() * Math.PI * 2;
    const y = heightAt(x, z) + 0.2;
    Object.assign(p, { t: 0, life, x, y, z, vx: Math.cos(a) * out, vy: 0.6 + rnd() * 0.8, vz: Math.sin(a) * out, s: size * (0.75 + 0.5 * rnd()), dice: rnd() });
  }
  fx.event = e => {
    if (e.type === 'hit') {
      ring(e.at.x, e.at.z, e.radius, Math.min(1, 0.55 + 0.45 * e.power), e.radius > 8 ? 0.75 : 0.6, 1);
      const where = e.near && e.near.length ? e.near : [[e.at.x, 0, e.at.z]];
      const n = e.radius > 8 ? 12 : 7;
      for (const q of where) for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2, d = e.radius > 8 ? 2 + rnd() * (e.radius - 2) : rnd() * 0.9;
        puff(q[0] + Math.cos(a) * d, q[2] + Math.sin(a) * d, e.radius > 8 ? 1.1 : 1.3, e.radius > 8 ? 2.5 : 1.6, 0.9 + rnd() * 0.4);
      }
      fx.shake = Math.max(fx.shake, 0.55 * e.power + 0.15);
    } else if (e.type === 'burst') {
      ring(e.at.x, e.at.z, 5.5, 0.35, 0.5, 0);
    } else if (e.type === 'trail') {
      for (const q of e.dust || []) puff(q[0] + (rnd() - 0.5) * 0.6, q[2] + (rnd() - 0.5) * 0.6, 0.9, 1.1, 0.55 + rnd() * 0.25);
    } else if (e.type === 'step') {
      for (let i = 0; i < 3; i++) puff(e.at.x + (rnd() - 0.5) * 0.9, e.at.z + (rnd() - 0.5) * 0.9, 0.75, 1.3, 0.5 + rnd() * 0.25);
      fx.shake = Math.max(fx.shake, 0.18 * (e.power ?? 0.3));
    }
  };
  fx.update = dt => {
    for (let i = 0; i < RINGS; i++) {
      const r = R[i];
      r.t = Math.min(1, r.t + dt / r.life);
      rAt.array.set([r.x, r.y, r.z, r.r], i * 4);
      rAge.array.set([r.t, r.t < 1 ? r.k : 0, r.blow], i * 3);
    }
    rAt.needsUpdate = rAge.needsUpdate = true;
    for (let i = 0; i < PUFFS; i++) {
      const p = P[i];
      if (p.t < 1) {
        p.t = Math.min(1, p.t + dt / p.life);
        const drag = Math.exp(-dt * 2.6);
        p.vx *= drag; p.vz *= drag; p.vy *= drag;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      }
      pAt.array.set([p.x, p.y, p.z, p.t < 1 ? p.s : 0], i * 4);
      pLife.array.set([p.t, p.dice], i * 2);
    }
    pAt.needsUpdate = pLife.needsUpdate = true;
    fx.shake = Math.max(0, fx.shake - dt * 2.8);
  };
  return fx;
}
