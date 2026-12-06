/* ==========================================================================
   vfx-ice-combo.js  —  the needles of ice of her ice combo (vfx-gym.html, ❄️ น้ำแข็ง, คอมโบ)
   (6 Dec 2026: "เรา น่าจะต้องทำ คอมโบพื้นฐาน ของ ท่า น้ำแข็ง เหมือน กับ ของท่า น้ำ แล้วละ แบบ ครั้งที่สี่ ปัด น้ำแข็งเป็น
   วงครึ่งเสี้ยว"; she chose needles of ice for the first three beats, one, then two, then three, and on the fourth a
   sweep that raises thorns of ice in an arc before her.)

   One job: the needles. Slim cut crystals that leave her fingertips one a moment after another, fly fast at what
   she casts at (a beat's two or three fan a little apart and close on it again, so that from behind her each is
   seen), and break small where they land: a few splinters and a breath of frost, nothing more (docs/world-rules.md:
   *A skill's effect is as big as the skill is strong*: this is the ice's smallest). Each trails a hair of light
   (the kit's ribbons, if given).

   What else goes with a beat is the page's, made from the kit on what this file tells it (onCast, onFly, onImpact):
   the sound, the light, the bending air, the glints. The fourth beat's thorns are not here either: they are the
   ice eruption kit's crescent (vfx-ice-eruption.js), raised by the page on her move's own beat.

     const iceCombo = createVfxIceCombo({ fog, sunDir, seed, ribbons, onCast, onFly, onImpact })
     vfxRoot.add(iceCombo.object)
     iceCombo.warm(renderer)
     iceCombo.needles(count, from, target, { beat })   count needles (1..3) leave `from` (her fingertips, [x, y, z])
                                                        now, ICE_COMBO.gap s apart, for `target`
     iceCombo.update(dt)
     iceCombo.setFog({ colour, density })     iceCombo.clear()     iceCombo.isActive()     iceCombo.stats

     onCast(pos, dir, { beat, count })                         the first of a beat's needles leaves
     onFly(pos, dir, { beat, index, count, launching, left })  the first one, each frame it flies (left: s to its landing)
     onImpact(pos, { beat, index, count, last, dir })          one lands (last: the beat's last; dir: the way it came in)

   Nothing is drawn while nothing flies (0 draws); flying: 3 draws (the crystals, their splinters, the frost).
   ========================================================================== */
import * as THREE from 'three';

export const ICE_COMBO = {
  speed: 32,          // m/s a needle flies
  gap: 0.032,         // s from one needle of a beat leaving to the next
  length: 0.86,       // m long
  thick: 0.046,       // m: half its width at its widest
  grow: 0.05,         // s it takes to come to its size as it leaves her fingers
  spread: 0.16,       // m a beat's needles land apart
  bow: 0.55,          // m a beat's outer needles swing out from the straight line at the middle of their way
  bowFull: 7,         // m of flight from which they swing out that far (nearer: less, by as much)
};
const MAX_NEEDLES = 12, MAX_SPLINTERS = 96, MAX_FROST = 32;
const TAU = Math.PI * 2;

// a slim cut crystal along +z, one long, one wide at its widest: a long point ahead, a short one behind
function buildNeedleGeo() {
  const rings = [
    { z: 0.50, r: 0.0 }, { z: 0.16, r: 1.0 }, { z: -0.22, r: 0.72 }, { z: -0.50, r: 0.0 },
  ];
  const seg = 6, pos = [], nor = [], along = [];
  const pt = (ri, si) => {
    const { z, r } = rings[ri];
    const a = (si / seg) * TAU + ri * 0.22, lobe = si % 2 === 0 ? 1.12 : 0.88;
    return [Math.cos(a) * r * lobe, Math.sin(a) * r * lobe, z];
  };
  const tri = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    if (Math.hypot(n[0], n[1], n[2]) < 1e-9) return;
    for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); along.push(p[2] + 0.5); }
  };
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < seg; s++) {
      const s1 = (s + 1) % seg;
      tri(pt(r, s), pt(r + 1, s), pt(r, s1));
      tri(pt(r, s1), pt(r + 1, s), pt(r + 1, s1));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));      // (not unit: one long is widest: the shader squares it up)
  g.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1));    // 0 its tail .. 1 its point
  return g;
}

function buildSplinterGeo() {
  const g = new THREE.OctahedronGeometry(1, 0).toNonIndexed();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 0.34, p.getY(i) * 1.0, p.getZ(i) * 0.26);
  g.computeVertexNormals();
  return g;
}

// ---- the crystal: the ice kit's own colours (vfx-ice-bolt.js' arrow), cut in flat faces
const NEEDLE_VS = /* glsl */`
attribute float aAlong;
attribute vec4 iPos;    // xyz: its middle, w: how long (m)
attribute vec4 iDir;    // xyz: the way it points, w: half its width (m)
attribute vec2 iMeta;   // x: how far grown (0..1), y: its turn about itself (rad)
varying vec3 vN, vV;
varying float vAlong, vDist;
void main() {
  if (iMeta.x <= 0.003) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
  vec3 fwd = normalize(iDir.xyz + vec3(0.0, 0.0, 1e-5));
  vec3 ref = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 side = normalize(cross(ref, fwd)), up = cross(fwd, side);
  float c = cos(iMeta.y), s = sin(iMeta.y);
  vec2 p = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
  vec2 n = vec2(normal.x * c - normal.y * s, normal.x * s + normal.y * c);
  float wide = iDir.w * iMeta.x, len = iPos.w * iMeta.x;
  vec3 wp = iPos.xyz + (side * p.x + up * p.y) * wide + fwd * (position.z * len);
  // (a face's normal, the crystal being long and thin: across it counts for more than along it)
  vN = normalize(side * (n.x / max(wide, 1e-4)) + up * (n.y / max(wide, 1e-4)) + fwd * (normal.z / max(len, 1e-4)));
  vV = normalize(cameraPosition - wp);
  vAlong = aAlong;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const NEEDLE_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uFogD;
varying vec3 vN, vV;
varying float vAlong, vDist;
void main() {
  vec3 N = normalize(vN), V = normalize(vV), L = normalize(uSun);
  float fres = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.2);
  float diff = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
  float spec = pow(clamp(dot(reflect(-L, N), V), 0.0, 1.0), 26.0);
  float point = smoothstep(0.35, 1.0, vAlong);
  vec3 deepIce = vec3(0.08, 0.26, 0.56), mid = vec3(0.26, 0.72, 1.04), bright = vec3(0.76, 0.98, 1.32), rim = vec3(1.38, 1.48, 1.56);
  vec3 col = mix(deepIce, mid, clamp(0.30 + diff * 0.62 + point * 0.25, 0.0, 1.0));
  col = mix(col, bright, clamp(point * 0.55 + diff * 0.20, 0.0, 1.0));
  col = mix(col, rim, clamp(fres * 0.80 + spec * 0.95, 0.0, 1.0));
  col += vec3(0.95, 1.75, 2.45) * pow(clamp(fres * 0.70 + spec, 0.0, 1.0), 2.2) * 0.7;      // (a glint the bloom takes)
  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.55), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.35), 1.0);
}`;

// ---- its splinters
const SPLINTER_VS = /* glsl */`
attribute vec4 iPos;    // xyz, w: size (m)
attribute vec4 iRot;    // xyz: its turns, w: how much of it is left (1..0: it shrinks away)
varying vec3 vN, vV;
varying float vDist;
mat3 rotEuler(vec3 r) {
  float cx = cos(r.x), sx = sin(r.x), cy = cos(r.y), sy = sin(r.y), cz = cos(r.z), sz = sin(r.z);
  return mat3(cy * cz, -cy * sz, sy, cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy, sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy);
}
void main() {
  if (iRot.w <= 0.004) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
  mat3 R = rotEuler(iRot.xyz);
  vec3 wp = iPos.xyz + (R * position) * iPos.w * iRot.w;
  vN = normalize(R * normal);
  vV = normalize(cameraPosition - wp);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const SPLINTER_FS = /* glsl */`
uniform vec3 uSun, uFog;
uniform float uFogD;
varying vec3 vN, vV;
varying float vDist;
void main() {
  vec3 N = normalize(vN), V = normalize(vV), L = normalize(uSun);
  float diff = dot(N, L) * 0.5 + 0.5;
  float fres = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.0);
  float spec = pow(clamp(dot(reflect(-L, N), V), 0.0, 1.0), 22.0);
  vec3 col = mix(vec3(0.20, 0.58, 1.02), vec3(0.86, 0.98, 1.32), clamp(diff * 0.65 + fres * 0.55, 0.0, 1.0));
  col += vec3(0.65, 0.88, 1.0) * spec;
  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.55), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.35), 1.0);
}`;

// ---- a breath of frost: a soft round puff facing the camera, down to nothing well inside its square
const FROST_VS = /* glsl */`
attribute vec4 iPos;    // xyz, w: how wide (m)
attribute vec3 iMeta;   // x: how much of it shows (0..1), y: its own number, z: its age (0..1)
varying vec2 vUv;
varying vec3 vMeta;
varying float vDist;
void main() {
  if (iMeta.x <= 0.003) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
  vec4 mv = viewMatrix * vec4(iPos.xyz, 1.0);
  mv.xy += position.xy * iPos.w;
  vUv = position.xy * 2.0;
  vMeta = iMeta;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const FROST_FS = /* glsl */`
uniform vec3 uFog;
uniform float uFogD;
varying vec2 vUv;
varying vec3 vMeta;
varying float vDist;
float h21(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float r = length(vUv);
  float wisp = n2(vUv * 2.6 + vMeta.y * 17.0) * 0.6 + n2(vUv * 5.3 - vMeta.y * 9.0) * 0.4;
  // (thinning from its rim in as it ages; nothing of it at the square's edge: r under 0.9 always)
  float edge = mix(0.86, 0.52, vMeta.z) - wisp * 0.26;
  float body = 1.0 - smoothstep(edge - 0.34, edge, r);
  float a = body * vMeta.x;
  if (a < 0.004) discard;
  vec3 col = mix(vec3(0.60, 0.86, 1.06), vec3(0.96, 1.02, 1.06), clamp(body * 0.8 + wisp * 0.25, 0.0, 1.0));
  float fg = clamp(1.0 - exp(-vDist * uFogD * 0.55), 0.0, 1.0);
  gl_FragColor = vec4(mix(col, uFog, fg * 0.35), a * 0.62);
}`;

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createVfxIceCombo({
  fog = null,
  sunDir = new THREE.Vector3(0.4, 0.8, 0.45),
  seed = 20261206,
  ribbons = null,
  onCast = null,
  onFly = null,
  onImpact = null,
} = {}) {
  const rng = makeRng(seed);
  const rand = (a, b) => a + (b - a) * rng();
  const object = new THREE.Group();
  object.name = 'vfx-ice-combo';
  const U = {
    uSun: { value: sunDir.clone().normalize() },
    uFog: { value: fog && fog.colour ? fog.colour.clone() : new THREE.Color(0.8, 0.86, 0.92) },
    uFogD: { value: fog ? fog.density : 0.012 },
  };

  function instanced(base, attrs, max, vs, fs, opts = {}) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    for (const k in base.attributes) geo.setAttribute(k, base.attributes[k]);
    const arr = {};
    for (const [name, size] of attrs) {
      arr[name] = new Float32Array(max * size);
      const a = new THREE.InstancedBufferAttribute(arr[name], size);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
    }
    geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: fs, ...opts });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    object.add(mesh);
    return { geo, mesh, arr };
  }
  const needleL = instanced(buildNeedleGeo(), [['iPos', 4], ['iDir', 4], ['iMeta', 2]], MAX_NEEDLES, NEEDLE_VS, NEEDLE_FS);
  const splinterL = instanced(buildSplinterGeo(), [['iPos', 4], ['iRot', 4]], MAX_SPLINTERS, SPLINTER_VS, SPLINTER_FS);
  const frostL = instanced(new THREE.PlaneGeometry(1, 1), [['iPos', 4], ['iMeta', 3]], MAX_FROST, FROST_VS, FROST_FS,
    { transparent: true, depthWrite: false });
  needleL.mesh.renderOrder = 3;
  splinterL.mesh.renderOrder = 3;
  frostL.mesh.renderOrder = 6;

  const needles = [], splinters = [], frosts = [];

  function frost(x, y, z, r0, r1, life, alpha) {
    if (frosts.length >= MAX_FROST) frosts.shift();
    frosts.push({ x, y, z, r0, r1, life, alpha, t: 0, seed: rng(), vy: rand(0.05, 0.25) });
  }

  function land(n) {
    const [x, y, z] = n.to;
    const d = n.way || n.dir;
    if (n.ribbon !== null && ribbons) ribbons.end(n.ribbon);
    // a few splinters thrown back off it and aside, and a breath of frost
    const k = 5 + Math.floor(rng() * 3);
    for (let i = 0; i < k; i++) {
      if (splinters.length >= MAX_SPLINTERS) splinters.shift();
      const back = rand(1.2, 3.6), out = rand(0.8, 2.8), a = rng() * TAU;
      const sx = Math.cos(a), sy = Math.sin(a);
      splinters.push({
        x, y, z,
        vx: -d[0] * back + (n.side[0] * sx + n.up[0] * sy) * out,
        vy: -d[1] * back + (n.side[1] * sx + n.up[1] * sy) * out + rand(0.6, 1.8),
        vz: -d[2] * back + (n.side[2] * sx + n.up[2] * sy) * out,
        rx: rng() * TAU, ry: rng() * TAU, rz: rng() * TAU, wx: rand(-14, 14), wy: rand(-14, 14), wz: rand(-14, 14),
        size: rand(0.055, 0.105), life: rand(0.36, 0.60), t: 0,
      });
    }
    frost(x, y, z, 0.22, 0.78, 0.34, 0.9);
    if (onImpact) onImpact([x, y, z], { beat: n.beat, index: n.index, count: n.count, last: n.index === n.count - 1, dir: d });
  }

  function cast(count, from, target, { beat = 0 } = {}) {
    count = Math.max(1, Math.min(3, count | 0));
    const dx = target[0] - from[0], dy = target[1] - from[1], dz = target[2] - from[2];
    const far = Math.hypot(dx, dy, dz) || 1;
    const dir = [dx / far, dy / far, dz / far];
    // across her aim (level) and up it
    let sx = dir[2], sz = -dir[0];
    const sl = Math.hypot(sx, sz) || 1;
    sx /= sl; sz /= sl;
    const side = [sx, 0, sz];
    // where each of a beat's needles leaves from, swings out to and lands, across her aim and up: one; two side by
    // side; three, the middle one over the top
    const lay = count === 1 ? [[0, 0]] : count === 2 ? [[-1, 0.2], [1, -0.2]] : [[0, 0.8], [-1, -0.25], [1, -0.25]];
    const bow = ICE_COMBO.bow * Math.min(1, far / ICE_COMBO.bowFull);
    for (let i = 0; i < count; i++) {
      if (needles.length >= MAX_NEEDLES) { const old = needles.shift(); if (old.ribbon !== null && ribbons) ribbons.end(old.ribbon); }
      const [a, b] = lay[i];
      const f = [from[0] + side[0] * a * 0.07, from[1] + b * 0.05, from[2] + side[2] * a * 0.07];
      const to = [target[0] + side[0] * a * ICE_COMBO.spread, target[1] + b * ICE_COMBO.spread, target[2] + side[2] * a * ICE_COMBO.spread];
      const ex = to[0] - f[0], ey = to[1] - f[1], ez = to[2] - f[2], el = Math.hypot(ex, ey, ez) || 1;
      needles.push({
        beat, index: i, count, from: f, to, dir: [ex / el, ey / el, ez / el], side, up: [0, 1, 0], far: el,
        bow: [side[0] * a * bow, b * bow * 0.6, side[2] * a * bow],
        wait: i * ICE_COMBO.gap, t: 0, spin: rng() * TAU, turn: rand(9, 16) * (rng() < 0.5 ? -1 : 1), ribbon: null, flown: false,
      });
    }
  }

  function update(dt) {
    if (!dt || dt <= 0) return;
    // ---- the needles
    let nn = 0;
    const P = needleL.arr.iPos, D = needleL.arr.iDir, Mt = needleL.arr.iMeta;
    for (let i = 0; i < needles.length; i++) {
      const n = needles[i];
      if (n.wait > 0) { n.wait -= dt; if (n.wait > 0) continue; n.t = -n.wait; }
      else n.t += dt;
      const launching = !n.flown;
      if (launching) {
        n.flown = true;
        frost(n.from[0], n.from[1], n.from[2], 0.07, 0.22, 0.18, 0.7);
        if (ribbons) n.ribbon = ribbons.begin({ palette: 'ice', width: 0.075, life: 0.17 });
        if (n.index === 0 && onCast) onCast(n.from, n.dir, { beat: n.beat, count: n.count });
      }
      // how far its tail has got; it grows out of her fingers ahead of that, and lands as its point gets there
      const gone = n.t * ICE_COMBO.speed;
      const grow = Math.min(1, n.t / ICE_COMBO.grow), g = grow * grow * (3 - 2 * grow);
      const head = gone + ICE_COMBO.length * g;
      if (head >= n.far) { land(n); needles.splice(i--, 1); continue; }
      // its tail and its point on its way (the straight line, swung out by its bow at the middle), and it lies along them
      const ka = Math.sin(Math.PI * gone / n.far), kb = Math.sin(Math.PI * head / n.far);
      const ax = n.from[0] + n.dir[0] * gone + n.bow[0] * ka, ay = n.from[1] + n.dir[1] * gone + n.bow[1] * ka, az = n.from[2] + n.dir[2] * gone + n.bow[2] * ka;
      const bx = n.from[0] + n.dir[0] * head + n.bow[0] * kb, by = n.from[1] + n.dir[1] * head + n.bow[1] * kb, bz = n.from[2] + n.dir[2] * head + n.bow[2] * kb;
      const lx = bx - ax, ly = by - ay, lz = bz - az, ll = Math.hypot(lx, ly, lz) || 1;
      const x = (ax + bx) / 2, y = (ay + by) / 2, z = (az + bz) / 2;
      n.way = [lx / ll, ly / ll, lz / ll];
      P[nn * 4] = x; P[nn * 4 + 1] = y; P[nn * 4 + 2] = z; P[nn * 4 + 3] = ICE_COMBO.length;
      D[nn * 4] = n.way[0]; D[nn * 4 + 1] = n.way[1]; D[nn * 4 + 2] = n.way[2]; D[nn * 4 + 3] = ICE_COMBO.thick;
      Mt[nn * 2] = g; Mt[nn * 2 + 1] = n.spin + n.turn * n.t;
      nn++;
      if (n.ribbon !== null && ribbons) ribbons.push(n.ribbon, [ax, ay, az]);
      if (n.index === 0 && onFly) onFly([x, y, z], n.way, { beat: n.beat, index: 0, count: n.count, launching, left: Math.max(0, n.far - ICE_COMBO.length - gone) / ICE_COMBO.speed });
    }
    needleL.geo.instanceCount = nn;
    needleL.mesh.visible = nn > 0;
    if (nn) for (const k of ['iPos', 'iDir', 'iMeta']) needleL.geo.attributes[k].needsUpdate = true;

    // ---- their splinters: thrown, pulled down, shrinking away
    let ns = 0;
    const SP = splinterL.arr.iPos, SR = splinterL.arr.iRot;
    for (let i = 0; i < splinters.length; i++) {
      const s = splinters[i];
      s.t += dt;
      if (s.t >= s.life) { splinters.splice(i--, 1); continue; }
      s.vy -= 12.0 * dt;
      const drag = Math.exp(-1.6 * dt);
      s.vx *= drag; s.vz *= drag;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      s.rx += s.wx * dt; s.ry += s.wy * dt; s.rz += s.wz * dt;
      const u = s.t / s.life, left = 1 - u * u * u;
      SP[ns * 4] = s.x; SP[ns * 4 + 1] = s.y; SP[ns * 4 + 2] = s.z; SP[ns * 4 + 3] = s.size;
      SR[ns * 4] = s.rx; SR[ns * 4 + 1] = s.ry; SR[ns * 4 + 2] = s.rz; SR[ns * 4 + 3] = left;
      ns++;
    }
    splinterL.geo.instanceCount = ns;
    splinterL.mesh.visible = ns > 0;
    if (ns) { splinterL.geo.attributes.iPos.needsUpdate = true; splinterL.geo.attributes.iRot.needsUpdate = true; }

    // ---- the frost
    let nf = 0;
    const FP = frostL.arr.iPos, FM = frostL.arr.iMeta;
    for (let i = 0; i < frosts.length; i++) {
      const f = frosts[i];
      f.t += dt;
      if (f.t >= f.life) { frosts.splice(i--, 1); continue; }
      const u = f.t / f.life, e = 1 - (1 - u) * (1 - u);
      f.y += f.vy * dt;
      FP[nf * 4] = f.x; FP[nf * 4 + 1] = f.y; FP[nf * 4 + 2] = f.z; FP[nf * 4 + 3] = f.r0 + (f.r1 - f.r0) * e;
      FM[nf * 3] = f.alpha * Math.min(1, u / 0.12) * (1 - u) * (1 - u * 0.4); FM[nf * 3 + 1] = f.seed; FM[nf * 3 + 2] = u;
      nf++;
    }
    frostL.geo.instanceCount = nf;
    frostL.mesh.visible = nf > 0;
    if (nf) { frostL.geo.attributes.iPos.needsUpdate = true; frostL.geo.attributes.iMeta.needsUpdate = true; }
  }

  function clear() {
    for (const n of needles) if (n.ribbon !== null && ribbons) ribbons.end(n.ribbon);
    needles.length = 0; splinters.length = 0; frosts.length = 0;
    for (const L of [needleL, splinterL, frostL]) { L.geo.instanceCount = 0; L.mesh.visible = false; }
  }

  function setFog({ colour, density } = {}) {
    if (colour) U.uFog.value.copy(colour);
    if (density !== undefined) U.uFogD.value = density;
  }

  // its shaders made before the first cast (a phone freezes a moment for each made in play)
  function warm(renderer) {
    const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    const was = [needleL, splinterL, frostL].map((L) => [L.mesh.visible, L.geo.instanceCount]);
    for (const L of [needleL, splinterL, frostL]) { L.mesh.visible = true; L.geo.instanceCount = 1; }
    renderer.compile(object, cam);
    [needleL, splinterL, frostL].forEach((L, i) => { L.mesh.visible = was[i][0]; L.geo.instanceCount = was[i][1]; });
  }

  return {
    object,
    needles: cast,
    update,
    clear,
    setFog,
    warm,
    isActive: () => needles.length > 0 || splinters.length > 0 || frosts.length > 0,
    get stats() { return { needles: needles.length, splinters: splinters.length, frost: frosts.length }; },
  };
}
