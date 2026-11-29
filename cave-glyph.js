/* ==========================================================================
   cave-glyph.js  —  glowing magic circles on a floor of the caves' kit, and the beams that feed them (since 30 Nov 2026,
   the crypt amid the falls of fire; the user's reference: a square platform in a sea of lava, a magic circle glowing on
   it, hooded statues round it with red beams)

     const glyphs = createCaveGlyphs({ glyphs, fogDensity })
       glyphs   the room's json "glyphs" (tools/make-cave-room.py hands its description's on as they are): [ { at: [x, y, z]
                (the circle's middle, on the floor), r (m, to its outer ring), colour: [r, g, b], spin (turns a minute of
                its rune band; its star turns the other way), runes (how many), seed, power (1: full),
                beams: [[x, y, z], ...] (each beam from there to "orb"), orb: [x, y, z] (where the beams meet: a glowing
                ember hangs there; left out: over the circle's middle, 2.5 m up) } ]
     glyphs is null when the room has none
     room.group.add(glyphs.object);  every frame: glyphs.update(dt)

   One job: what glows of a magic circle. Nothing is lit here: the light it throws on the floor and the stone round it is
   the bake's (give the room a lamp at its middle, its colour). Drawn, each circle on its floor: two rings round its edge,
   a band of runes between them and a third (each rune a few strokes, the circle's own dice), an eight-pointed star
   inside them, a ring of dots, two rings round its middle; the rune band turning slowly one way, the star the other, a
   pulse running out from the middle; every line with a soft glow round it, as light in smoke has. Each beam a ribbon from
   where it starts to the orb, turned about its own line to face the eye, light running along it toward the orb. All of
   it added to what is behind it, written to no depth (the rock in front of it hides it), faint far off in the room's fog.
   Three draws for all of a room's circles: the circles, the beams, the orbs. Their light is their own (noCave).
   ========================================================================== */
import * as THREE from 'three';

// ---- the circle: one square on the floor per circle; the drawing is worked out where it is seen
const DISC_VS = /* glsl */`
attribute vec4 aAt;              // its middle, its radius (m)
attribute vec4 aLook;            // spin (turns a minute), its dice, how bright, how many runes
attribute vec3 aCol;
varying vec2 vP;                 // where on it (in radii: -1..1)
varying vec4 vLook;
varying vec3 vCol;
varying float vD;
void main() {
  vP = position.xy * 2.0;
  vec3 wp = aAt.xyz + vec3(position.x * 2.0 * aAt.w, 0.0, -position.y * 2.0 * aAt.w);
  vLook = aLook; vCol = aCol;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const DISC_FS = /* glsl */`
uniform float uTime;
uniform float uFogD;
varying vec2 vP;
varying vec4 vLook;
varying vec3 vCol;
varying float vD;
#define PI 3.14159265
float hash(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
// a line w wide (in radii) at distance d from where it runs: its core sharp (by the pixel), a soft glow round it
float line(float d, float w, float px) { return smoothstep(w + px, w - px * 0.5, d) + 0.32 * exp(-d * d / (w * w * 14.0)); }
// one rune in its cell: up to six strokes of a set of eight, picked by its own dice (p: -1..1 across the cell's height)
float rune(vec2 p, float id, float w, float px) {
  float h = hash(id), d = 9.0;
  vec2 A = vec2(-0.42, -0.72), B = vec2(0.42, -0.72), C = vec2(0.42, 0.72), D = vec2(-0.42, 0.72), M = vec2(0.0, 0.0);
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
  float q = length(vP);
  if (q > 1.06) discard;
  float px = max(fwidth(q), 0.0015);
  float t = uTime, spin = vLook.x * 2.0 * PI / 60.0;
  float ang = atan(vP.y, vP.x);
  float a = 0.0;
  // the rings round its edge
  a += line(abs(q - 0.985), 0.008, px) + line(abs(q - 0.955), 0.004, px);
  // the band of runes, turning
  float n = vLook.w, th = ang + spin * t;
  float cell = th / (2.0 * PI) * n, id = mod(floor(cell), n) + vLook.y * 97.0;      // (mod: a rune keeps its strokes across atan's seam)
  float hh = 0.065;                                                     // (half the band's height, in radii)
  vec2 rp = vec2((fract(cell) - 0.5) * (2.0 * PI * 0.87 / n) / hh, (q - 0.87) / hh);
  if (abs(rp.y) < 1.2) a += 0.9 * rune(rp, id, 0.09, px / hh);
  a += line(abs(q - 0.78), 0.006, px) + line(abs(q - 0.755), 0.003, px);
  // the eight-pointed star, turning the other way
  float rs = -spin * 1.6 * t;
  float ds = 9.0;
  for (int k = 0; k < 8; k++) {
    float a0 = rs + float(k) * PI / 4.0, a1 = rs + float(k + 3) * PI / 4.0;
    ds = min(ds, seg(vP, 0.75 * vec2(cos(a0), sin(a0)), 0.75 * vec2(cos(a1), sin(a1))));
  }
  a += 0.85 * line(ds, 0.005, px);
  // a ring of dots, the rings round its middle, a second small band of runes
  float dn = 24.0, dc = (ang - spin * 0.7 * t) / (2.0 * PI) * dn;
  vec2 dp = vec2((fract(dc) - 0.5) * 2.0 * PI * 0.56 / dn, q - 0.56);
  a += 0.8 * line(length(dp), 0.012, px);
  float n2 = floor(n * 0.5), c2 = (ang + spin * 1.3 * t) / (2.0 * PI) * n2;
  vec2 rp2 = vec2((fract(c2) - 0.5) * (2.0 * PI * 0.405 / n2) / 0.04, (q - 0.405) / 0.04);
  if (abs(rp2.y) < 1.2) a += 0.7 * rune(rp2, mod(floor(c2), n2) + vLook.y * 53.0 + 400.0, 0.1, px / 0.04);
  a += line(abs(q - 0.46), 0.004, px) + line(abs(q - 0.35), 0.005, px) + line(abs(q - 0.14), 0.006, px);
  a += 0.55 * exp(-q * q / 0.012);                                       // (its middle glowing)
  // a pulse running out from its middle; the whole breathing
  float pulse = 0.68 + 0.32 * (0.5 + 0.5 * sin(q * 14.0 - t * 2.2));
  float breathe = 0.82 + 0.18 * sin(t * 1.3 + vLook.y * 6.0);
  a *= pulse * breathe * vLook.z * smoothstep(1.06, 1.0, q);
  a += 0.06 * vLook.z * smoothstep(1.0, 0.2, q);                         // (a faint wash over it all)
  a *= exp(-vD * uFogD * 0.6);
  vec3 col = mix(vCol, vec3(1.0, 0.86, 0.6), clamp(a - 0.9, 0.0, 1.0) * 0.6);
  gl_FragColor = vec4(col * a, 1.0);
}`;

// ---- a beam: one long square from its start to the orb, turned about its own line to face the eye
const BEAM_VS = /* glsl */`
attribute vec3 aFrom;
attribute vec3 aTo;
attribute vec4 aBeam;            // how wide (m), how bright, its own dice, how long (m)
attribute vec3 aCol;
varying vec2 vUv;
varying vec4 vBeam;
varying vec3 vCol;
varying float vD;
void main() {
  float t = 0.5 - position.y;
  vec3 axis = aTo - aFrom, dir = normalize(axis);
  vec3 c = aFrom + axis * t, toEye = cameraPosition - c;
  vec3 side = cross(dir, toEye);
  float sl = length(side);
  side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);
  vec3 wp = c + side * position.x * aBeam.x;
  vUv = vec2(position.x * 2.0, t); vBeam = aBeam; vCol = aCol;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const BEAM_FS = /* glsl */`
uniform float uTime;
uniform float uFogD;
varying vec2 vUv;
varying vec4 vBeam;
varying vec3 vCol;
varying float vD;
void main() {
  float x = vUv.x, t = vUv.y;
  float core = exp(-x * x * 18.0), soft = exp(-x * x * 3.0);
  float run = 0.62 + 0.38 * sin(t * vBeam.w * 1.6 - uTime * 7.0 + vBeam.z * 20.0);       // (light running toward the orb)
  float a = (1.25 * core + 0.42 * soft) * run * vBeam.y * smoothstep(0.0, 0.08, t) * (0.8 + 0.2 * t);
  a *= (0.86 + 0.14 * sin(uTime * 9.0 + vBeam.z * 40.0)) * exp(-vD * uFogD * 0.6);
  vec3 col = mix(vCol, vec3(1.0, 0.9, 0.7), core * 0.55);
  gl_FragColor = vec4(col * a, 1.0);
}`;

function softDot() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const cx = c.getContext('2d'), gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(255,240,215,0.95)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

export function createCaveGlyphs({ glyphs = null, fogDensity = 0.015 } = {}) {
  const list = Array.isArray(glyphs) ? glyphs.filter((g) => g && g.at && g.r > 0) : [];
  if (!list.length) return null;
  const group = new THREE.Group(); group.name = 'cave-glyphs';
  const time = { value: 0 }, fog = { value: fogDensity }, made = [];
  const colOf = (g) => g.colour || [1.0, 0.36, 0.1];

  // the circles
  const plane = new THREE.PlaneGeometry(1, 1);
  const dg = new THREE.InstancedBufferGeometry();
  dg.index = plane.index; dg.setAttribute('position', plane.getAttribute('position'));
  const at = new Float32Array(list.length * 4), look = new Float32Array(list.length * 4), col = new Float32Array(list.length * 3);
  list.forEach((g, i) => {
    at.set([g.at[0], g.at[1] + 0.05, g.at[2], g.r], i * 4);
    look.set([g.spin ?? 0.4, ((g.seed ?? i) * 0.618034 + 0.21) % 1, g.power ?? 1, Math.max(8, Math.round(g.runes ?? 28))], i * 4);
    col.set(colOf(g), i * 3);
  });
  dg.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
  dg.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 4));
  dg.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3));
  dg.instanceCount = list.length;
  const dm = new THREE.ShaderMaterial({
    vertexShader: DISC_VS, fragmentShader: DISC_FS, uniforms: { uTime: time, uFogD: fog },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
  dm.userData.noCave = true;
  const discs = new THREE.Mesh(dg, dm);
  discs.name = 'cave-glyph-circles'; discs.frustumCulled = false; discs.renderOrder = 3;
  group.add(discs); made.push(dg, dm);

  // the beams and the orbs where they meet
  const orbOf = (g) => g.orb || [g.at[0], g.at[1] + 2.5, g.at[2]];
  const beams = [];
  list.forEach((g, i) => (g.beams || []).forEach((b) => beams.push({ from: b, to: orbOf(g), col: colOf(g), power: g.power ?? 1, i })));
  let beamCount = 0;
  if (beams.length) {
    const bg = new THREE.InstancedBufferGeometry();
    bg.index = plane.index; bg.setAttribute('position', plane.getAttribute('position'));
    const from = new Float32Array(beams.length * 3), to = new Float32Array(beams.length * 3), bb = new Float32Array(beams.length * 4), bc = new Float32Array(beams.length * 3);
    beams.forEach((b, k) => {
      from.set(b.from, k * 3); to.set(b.to, k * 3); bc.set(b.col, k * 3);
      bb.set([0.55, b.power, (k * 0.618034 + 0.31) % 1, Math.hypot(b.to[0] - b.from[0], b.to[1] - b.from[1], b.to[2] - b.from[2])], k * 4);
    });
    bg.setAttribute('aFrom', new THREE.InstancedBufferAttribute(from, 3));
    bg.setAttribute('aTo', new THREE.InstancedBufferAttribute(to, 3));
    bg.setAttribute('aBeam', new THREE.InstancedBufferAttribute(bb, 4));
    bg.setAttribute('aCol', new THREE.InstancedBufferAttribute(bc, 3));
    bg.instanceCount = beams.length;
    const bm = new THREE.ShaderMaterial({
      vertexShader: BEAM_VS, fragmentShader: BEAM_FS, uniforms: { uTime: time, uFogD: fog },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    bm.userData.noCave = true;
    const mesh = new THREE.Mesh(bg, bm);
    mesh.name = 'cave-glyph-beams'; mesh.frustumCulled = false; mesh.renderOrder = 4;
    group.add(mesh); made.push(bg, bm); beamCount = beams.length;
  }
  const orbs = list.filter((g) => (g.beams || []).length || g.orb);
  let orbMat = null;
  if (orbs.length) {
    const pos = new Float32Array(orbs.length * 3), oc = new Float32Array(orbs.length * 3);
    orbs.forEach((g, i) => { pos.set(orbOf(g), i * 3); oc.set(colOf(g).map((v) => v * 0.7 + 0.3), i * 3); });
    const og = new THREE.BufferGeometry();
    og.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    og.setAttribute('color', new THREE.BufferAttribute(oc, 3));
    const tex = softDot();
    orbMat = new THREE.PointsMaterial({ map: tex, size: 2.6, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    orbMat.userData.noCave = true;
    const pts = new THREE.Points(og, orbMat);
    pts.name = 'cave-glyph-orbs'; pts.frustumCulled = false; pts.renderOrder = 5;
    group.add(pts); made.push(og, orbMat, tex);
  }

  return {
    object: group, stats: { circles: list.length, beams: beamCount },
    update(dt) {
      time.value += dt;
      if (orbMat) orbMat.size = 2.6 + 0.35 * Math.sin(time.value * 2.3) + 0.15 * Math.sin(time.value * 7.1);
    },
    dispose() { made.forEach((m) => m.dispose()); plane.dispose(); },
  };
}
