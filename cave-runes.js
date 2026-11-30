/* ==========================================================================
   cave-runes.js  —  bands of runes glowing up the faces of stone in a room of the caves' kit (since 30 Nov 2026, the stair
   of the moon; the user's reference: a gothic city under the earth, tall piers written all over with glowing green runes)

     const runes = createCaveRunes({ runes, fogDensity })
       runes        the room's json "runes" (tools/make-cave-room.py hands its description's on as they are): [ { at: [x, y, z]
                    (its foot's middle, on the face), turn (degrees: the way out of the face, 0 toward +x, turning toward
                    +z), high (m), wide (m; 0.7), colour: [r, g, b], seed, power (1: full), rise (how fast light runs up
                    it; 0.5) } ]
       fogDensity   the room's fog (its look's): far off a band is faint in it
     runes is null when the room has none
     room.group.add(runes.object);  every frame: runes.update(dt)

   One job: what glows of writing on a wall. Nothing is lit here: the light the runes throw on the stone is the bake's (a
   lamp of the room's own beside them, their colour, "orb": false). Each band is one upright square standing 3 cm off its
   face: two thin lines down its sides and a column of runes between them, each rune a few strokes picked by its own dice
   (as the magic circles' are, cave-glyph.js), now and then one brighter for a while, light running slowly up the band,
   every line with a soft glow round it. Added to what is behind it and written to no depth: the stone in front of it
   hides it (and a way's stone where it is laid across a band), faint far off in the room's fog. One draw for all of a
   room's bands. Its light is its own (noCave).
   ========================================================================== */
import * as THREE from 'three';

const VS = /* glsl */`
attribute vec4 aAt;              // its foot's middle (on the face), how high (m)
attribute vec4 aFace;            // the way out of the face (x, z), how wide (m), its dice
attribute vec4 aLook;            // how bright, how fast light runs up it
attribute vec3 aCol;
varying vec2 vUv;                // across (-1..1), up (m)
varying vec4 vFace;
varying vec4 vLook;
varying vec3 vCol;
varying float vH;
varying float vD;
void main() {
  vec3 n = vec3(aFace.x, 0.0, aFace.y), side = vec3(-aFace.y, 0.0, aFace.x);
  float up = (position.y + 0.5) * aAt.w;
  vec3 wp = aAt.xyz + n * 0.03 + side * position.x * aFace.z + vec3(0.0, up, 0.0);
  vUv = vec2(position.x * 2.0, up); vFace = aFace; vLook = aLook; vCol = aCol; vH = aAt.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FS = /* glsl */`
uniform float uTime;
uniform float uFogD;
varying vec2 vUv;
varying vec4 vFace;
varying vec4 vLook;
varying vec3 vCol;
varying float vH;
varying float vD;
float hash(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
// a line w wide at distance d from where it runs: its core sharp (by the pixel), a soft glow round it
float line(float d, float w, float px) { return smoothstep(w + px, w - px * 0.5, d) + 0.3 * exp(-d * d / (w * w * 14.0)); }
// one rune in its cell: up to six strokes of a set of eight, picked by its own dice (p: -1..1 up the cell)
float rune(vec2 p, float id, float w, float px) {
  float h = hash(id), d = 9.0;
  vec2 A = vec2(-0.42, -0.72), B = vec2(0.42, -0.72), C = vec2(0.42, 0.72), D = vec2(-0.42, 0.72);
  vec2 T = vec2(0.0, 0.72), U = vec2(0.0, -0.72);
  if (h < 0.5) d = min(d, seg(p, T, U));
  if (fract(h * 7.0) < 0.5) d = min(d, seg(p, A, D)); else d = min(d, seg(p, B, C));
  if (fract(h * 13.0) < 0.45) d = min(d, seg(p, D, C));
  if (fract(h * 17.0) < 0.45) d = min(d, seg(p, A, B));
  if (fract(h * 23.0) < 0.5) d = min(d, seg(p, D, B)); else if (fract(h * 29.0) < 0.6) d = min(d, seg(p, A, C));
  if (fract(h * 31.0) < 0.4) d = min(d, abs(length(p - vec2(0.0, 0.12)) - 0.3));
  if (fract(h * 37.0) < 0.35) d = min(d, seg(p, vec2(-0.42, 0.0), vec2(0.42, 0.0)));
  return line(d, w, px);
}
void main() {
  float wide = vFace.z, cellH = wide * 0.95;                         // (a rune a little less tall than the band is wide)
  float cell = vUv.y / cellH, id = floor(cell) + vFace.w * 131.0;
  vec2 p = vec2(vUv.x * wide * 0.5 / (cellH * 0.5), (fract(cell) - 0.5) * 2.0) / vec2(1.0, 1.25);
  float px = max(fwidth(p.y), 0.002);
  float a = 0.95 * rune(p, id, 0.085, px);
  // the lines down its sides
  float sx = abs(abs(vUv.x) - 0.86), spx = max(fwidth(vUv.x), 0.002);
  a += 0.7 * line(sx, 0.035, spx);
  // now and then a rune brighter for a while; light running slowly up the band; the whole breathing
  float t = uTime, flare = step(0.9, hash(id * 1.7 + floor(t * 0.25 + hash(id) * 4.0)));
  float run = 0.62 + 0.38 * sin(vUv.y * 0.5 - t * vLook.y * 3.0 + vFace.w * 20.0);
  float breathe = 0.85 + 0.15 * sin(t * 1.1 + vFace.w * 9.0);
  a *= run * breathe * (1.0 + 0.9 * flare * step(abs(vUv.x), 0.6));
  a *= vLook.x * smoothstep(0.0, 0.5, vUv.y) * smoothstep(vH, vH - 0.5, vUv.y);
  a += 0.05 * vLook.x * (1.0 - smoothstep(0.7, 1.0, abs(vUv.x)));      // (a faint wash over it)
  a *= exp(-vD * uFogD * 0.6);
  vec3 col = mix(vCol, vec3(0.92, 1.0, 0.95), clamp(a - 0.85, 0.0, 1.0) * 0.6);
  gl_FragColor = vec4(col * a, 1.0);
}`;

export function createCaveRunes({ runes = null, fogDensity = 0.015 } = {}) {
  const list = Array.isArray(runes) ? runes.filter((g) => g && g.at && g.high > 0) : [];
  if (!list.length) return null;
  const group = new THREE.Group(); group.name = 'cave-runes';
  const time = { value: 0 }, fog = { value: fogDensity };
  const plane = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = plane.index; g.setAttribute('position', plane.getAttribute('position'));
  const at = new Float32Array(list.length * 4), face = new Float32Array(list.length * 4), look = new Float32Array(list.length * 4), col = new Float32Array(list.length * 3);
  list.forEach((r, i) => {
    const t = (r.turn || 0) * Math.PI / 180;
    at.set([r.at[0], r.at[1], r.at[2], r.high], i * 4);
    face.set([Math.cos(t), Math.sin(t), r.wide || 0.7, ((r.seed ?? i) * 0.618034 + 0.17) % 1], i * 4);
    look.set([r.power ?? 1, r.rise ?? 0.5, 0, 0], i * 4);
    col.set(r.colour || [0.3, 1.0, 0.62], i * 3);
  });
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
  g.setAttribute('aFace', new THREE.InstancedBufferAttribute(face, 4));
  g.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 4));
  g.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3));
  g.instanceCount = list.length;
  const material = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS, uniforms: { uTime: time, uFogD: fog },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  material.userData.noCave = true;
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'cave-runes'; mesh.frustumCulled = false; mesh.renderOrder = 3;
  group.add(mesh);
  return {
    object: group, stats: { bands: list.length },
    update(dt) { time.value += dt; },
    dispose() { g.dispose(); plane.dispose(); material.dispose(); },
  };
}
