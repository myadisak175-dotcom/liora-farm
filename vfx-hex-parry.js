/* ==========================================================================
   vfx-hex-parry.js  —  her live parry, seen (vfx-gym.html, 6 Dec 2026): shields of hexagons that open just where a
   blow is about to land, the bolts of magic thrown at her, and the circles they are thrown from.
   ("จะ เอา มา ทำ เป็น ท่า แพรี่ แบบ ใน เรื่อง ฟรีเรน"; "เวท ยิง มา จาก ทุก ทิศ พอ เรา กด แพรี่ ทัน โล่ ก็ จะ กัน ให้
   เป็น live parry"; of the shield she chose: only where the blow lands, "ขึ้นเฉพาะจุดที่โดน".)

   One job: draw those three. It knows no rule: hex-parry.js says when a shield opens and what becomes of it,
   parry-drill.js where the circles stand and how the bolts fly. What goes with a blow from the gym's kit (the glints,
   the push of air, the camera, the impact frame) is the page's, on those two files' events.

   A shield: 37 hexagons on a shallow cap, its middle toward the blow. It opens from where the blow will land, a ring
   of cells at a time, each a little past its size and back. The blow: a wave of light runs out over the cells from
   where it landed, pushing each in and letting it spring back. Then, by how it was taken:
     taken      the cells about the blow crack, break off and tumble away; the rest let go from the rim in
     perfect    nothing breaks: it turns gold, opens wide and is gone
     nothing    (no blow came) it lets go from the rim in
   Plain, as she likes things: one bright line round each cell, a darker band inside it so it reads on a bright
   stage too, and a clear middle. No runes.

     const fx = createVfxHexParry()
     vfxRoot.add(fx.object)                         three draws while anything of it shows, none otherwise
     const s = fx.shield(point, normal, { size })   a shield opens there, facing `normal` (unit: toward what comes)
     fx.hit(s, point, { perfect, strength, hold })  the blow lands on it there (hold: s it stands after, a beam's length)
     fx.release(s)                                  nothing came: it lets go
     const b = fx.bolt()                            a bolt of magic: b.set(head, dir, { len, radius, hers, alpha, hot })
                                                    every frame it flies (hers 0: thrown at her, dark with a violet
                                                    rim; 1: thrown back, her cyan; hot 0..1: it has come into her
                                                    parry's window, its head glints), b.end()
     fx.pop(pos, { size, hers, life, star })        a flash where something ends (star: a four-pointed glint)
     const c = fx.circle(pos, facing, { radius })   a circle of magic there, facing `facing` (unit): c.charge(0..1)
                                                    as it gathers, c.fire() as it lets go (it flares and closes),
                                                    c.pulse() (it lets go and stays open: a barrage's),
                                                    c.end() (broken: it closes at once)
     fx.update(dt, camera), fx.clear(), fx.isActive(), fx.warm(renderer)
   ========================================================================== */
import * as THREE from 'three';

export const HEX_PARRY_FX = {
  shields: 12,         // at once (a volley from all round is six; a barrage keeps eight or so up)
  rings: 3,            // rings of cells round the middle one: 37 cells
  cell: 0.128,         // m, a cell's middle to its corner (a shield: about 0.72 m to its rim)
  curve: 1.5,          // m, the radius of the cap the cells lie on
  hold: 0.085,         // s a shield stands after the blow before it breaks or goes
  bolts: 16,
  pops: 14,
  circles: 12,
};
const F = HEX_PARRY_FX;
const SQ3 = Math.sqrt(3);

const QUAT_GLSL = /* glsl */`
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;

// ---- the shields
const SHIELD_VS = /* glsl */`
#define N ${F.shields}
attribute vec4 aCell;      // xy: the cell's middle on the shield (m), z: its ring, w: a number of its own (0..1)
attribute float aShield;
uniform vec4 uC[N];        // xyz: the shield's middle, w: its size
uniform vec4 uQ[N];        // the way it faces
uniform vec4 uT[N];        // x: s since it opened (< 0: none), y: since the blow (< 0: not yet), z: since it let go (< 0: not yet), w: 0 taken, 1 perfect, 2 nothing came
uniform vec4 uH[N];        // xy: where on it the blow landed (m), z: how hard
uniform float uCell, uCurve, uTime;
varying vec2 vP;
varying vec4 vK;           // x: flash, y: how much of it is there, z: cracked, w: its own number
varying vec2 vG;           // x: gold, y: the shimmer's phase
${QUAT_GLSL}
void main() {
  int i = int(aShield + 0.5);
  vec4 T = uT[i], H = uH[i];
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (T.x < 0.0) return;
  vec2 c = aCell.xy;
  float seed = aCell.w;
  float d = length(c - H.xy);
  // it opens from where the blow will land, a ring at a time, each cell a little past its size and back
  float tb = T.x - d / (uCell * 1.732) * 0.017;
  if (tb <= 0.0) return;
  float pop = clamp(tb / 0.085, 0.0, 1.0) - 1.0;
  float sc = 1.0 + 2.70158 * pop * pop * pop + 1.70158 * pop * pop;
  float flash = exp(-tb * 15.0) * 0.55;
  float there = 1.0, crack = 0.0, gold = 0.0, fall = 0.0, spin = 0.0;
  vec3 off = vec3(0.0), axis = vec3(0.0, 0.0, 1.0);
  // the blow: a wave of light out over the cells from where it landed, each pushed in and springing back
  if (T.y >= 0.0) {
    float u = T.y - d / 6.0;
    float near = 1.0 / (1.0 + d * d * 10.0);
    if (u > 0.0) {
      flash += exp(-u * 10.0) * (0.3 + 1.0 * near) * H.z;
      off.z -= 0.075 * H.z * (0.3 + near) * exp(-u * 12.0) * sin(min(u * 30.0, 3.14159));
      if (T.w < 0.5) crack = 1.0 - smoothstep(0.14, 0.40, d);
      if (T.w > 0.5 && T.w < 1.5) gold = 1.0 - exp(-u * 30.0);
    }
  }
  // its end
  if (T.z >= 0.0) {
    if (T.w < 0.5) {
      if (d < 0.27) {
        // the cells about the blow break off: out from it and back the way it came, tumbling, and down
        float e = T.z - seed * 0.04;
        if (e > 0.0) {
          float an = seed * 6.2832;
          vec2 rd = d > 0.002 ? (c - H.xy) / d : vec2(cos(an), sin(an));
          off.xy += rd * (1.5 + 2.6 * fract(seed * 7.31)) * e;
          off.z += (0.9 + 1.7 * fract(seed * 3.17)) * e;
          fall = 3.6 * e * e;
          spin = e * (5.0 + 10.0 * fract(seed * 5.3));
          axis = normalize(vec3(rd.y, -rd.x, 0.4));
          float life = clamp(e / 0.52, 0.0, 1.0);
          there *= 1.0 - life * life;
          sc *= 1.0 - 0.5 * life;
        }
      } else {
        float life = clamp((T.z - 0.04 - (3.0 - aCell.z) * 0.034) / 0.17, 0.0, 1.0);
        sc *= 1.0 - life * life;
        there *= 1.0 - life;
      }
    } else if (T.w < 1.5) {
      float life = clamp(T.z / 0.36, 0.0, 1.0);
      float out1 = 1.0 - pow(1.0 - life, 3.0);
      off.xy += c * 0.42 * out1;
      off.z += 0.12 * out1;
      sc *= 1.0 + 0.12 * out1;
      there *= 1.0 - smoothstep(0.3, 1.0, life);
    } else {
      float life = clamp((T.z - (3.0 - aCell.z) * 0.03) / 0.15, 0.0, 1.0);
      sc *= 1.0 - life * life;
      there *= 1.0 - life;
    }
  }
  if (sc <= 0.003 || there <= 0.003) return;
  vec3 v = vec3(position.xy * uCell * sc, 0.0);
  if (spin != 0.0) v = v * cos(spin) + cross(axis, v) * sin(spin) + axis * dot(axis, v) * (1.0 - cos(spin));
  vec3 L = vec3(c, 0.0) + v;
  L.z -= dot(L.xy, L.xy) / (2.0 * uCurve);
  L += off;
  vec3 wp = uC[i].xyz + turn(uQ[i], L * uC[i].w);
  wp.y -= fall;
  vP = position.xy;
  vK = vec4(flash, there, crack, seed);
  vG = vec2(gold, dot(c, vec2(7.0, 4.0)) - uTime * 5.5);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const SHIELD_FS = /* glsl */`
varying vec2 vP;
varying vec4 vK;
varying vec2 vG;
void main() {
  vec2 a = abs(vP);
  float e = max(a.y, 0.8660254 * a.x + 0.5 * a.y) / (0.8660254 * 0.93);      // 0 its middle .. 1 its edge (a hair's gap between cells)
  float aa = fwidth(e) * 1.25 + 0.004;
  float inside = 1.0 - smoothstep(1.0 - aa, 1.0, e);
  if (inside <= 0.003) discard;
  float line = smoothstep(0.875 - aa, 0.875, e) * inside;                     // the bright line round it
  float band = smoothstep(0.42, 0.875, e) * (1.0 - line);                     // the darker band inside the line
  float gold = vG.x;
  vec3 deep = mix(vec3(0.03, 0.19, 0.66), vec3(0.66, 0.30, 0.03), gold);
  vec3 body = mix(vec3(0.30, 0.80, 1.00), vec3(1.00, 0.80, 0.34), gold);
  vec3 lineC = mix(vec3(0.84, 0.97, 1.00), vec3(1.00, 0.95, 0.76), gold);
  float shimmer = 0.82 + 0.18 * sin(vG.y);
  float fillA = (0.08 + (0.42 + 0.2 * gold) * band) * shimmer;
  vec3 col = mix(body, deep, band * 0.8) * fillA;
  float al = fillA;
  col += lineC * line * 1.3;
  al += line * 0.9;
  // cracked: two lines across it, each cell its own
  if (vK.z > 0.01) {
    float s = vK.w * 43.7;
    vec2 n1 = vec2(cos(s), sin(s)), n2 = vec2(cos(s * 1.7 + 1.3), sin(s * 1.7 + 1.3));
    float l1 = abs(dot(vP - 0.25 * vec2(sin(s * 2.1), cos(s * 3.3)), n1));
    float l2 = abs(dot(vP + 0.22 * vec2(cos(s * 1.3), sin(s * 2.9)), n2));
    float ck = (1.0 - smoothstep(0.0, 0.03 + aa * 0.4, min(l1, l2))) * vK.z * inside;
    col += lineC * ck * 1.15;
    al += ck * 0.8;
  }
  // the flash: the whole cell lit, its line most
  float fl = min(vK.x, 1.4);
  col += lineC * fl * (0.34 + 0.66 * line) * inside;
  al += fl * 0.34 * inside;
  gl_FragColor = vec4(col, clamp(al, 0.0, 1.0)) * vK.y;
}`;

// ---- the bolts, and the flashes where things end
const BOLT_VS = /* glsl */`
attribute vec4 iHead;      // xyz: its head (a flash: its middle), w: its length
attribute vec4 iDir;       // xyz: the way it flies, w: its radius (a flash: its size)
attribute vec4 iLook;      // x: hers (0 thrown at her .. 1 thrown back), y: how much of it is there, z: hot (a flash: a star), w: 0 a bolt, 1 a flash
varying vec2 vUv;
varying vec4 vLook;
varying vec2 vShape;       // x: its length in radii, y: how square on it is seen (0: end on)
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (iLook.y <= 0.003) return;
  vec3 wp;
  vLook = iLook;
  if (iLook.w > 0.5) {
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    wp = iHead.xyz + (right * position.x + up * position.y) * iDir.w;
    vUv = position.xy;
    vShape = vec2(0.0, 1.0);
  } else {
    vec3 toCam = normalize(cameraPosition - iHead.xyz);
    vec3 side = cross(iDir.xyz, toCam);
    float sl = length(side);
    side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);
    float along = position.y * 0.5 + 0.5;                 // 0 its nose .. 1 its tail's end
    float len = iHead.w + iDir.w;
    wp = iHead.xyz + iDir.xyz * (iDir.w - along * len) + side * position.x * iDir.w * 1.7;
    vUv = vec2(position.x, along);
    vShape = vec2(len / iDir.w, smoothstep(0.04, 0.3, sl));
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const BOLT_FS = /* glsl */`
varying vec2 vUv;
varying vec4 vLook;
varying vec2 vShape;
void main() {
  float hers = vLook.x;
  vec3 rimC = mix(vec3(1.00, 0.32, 0.95), vec3(0.34, 0.86, 1.00), hers);
  vec3 hotC = mix(vec3(1.00, 0.90, 1.00), vec3(0.92, 1.00, 1.00), hers);
  if (vLook.w > 0.5) {
    // a flash, facing the camera: a soft glow, and (asked) a four-pointed glint
    float r = length(vUv);
    float g = exp(-r * r * 5.0) * (1.0 - smoothstep(0.7, 1.0, r));
    vec2 a = abs(vUv);
    float star = (exp(-a.x * 16.0 - a.y * 2.6) + exp(-a.y * 16.0 - a.x * 2.6)) * (1.0 - smoothstep(0.6, 1.0, max(a.x, a.y))) * vLook.z;
    vec3 col = rimC * g * 0.7 + hotC * (g * g * 0.5 + star * 1.3);
    gl_FragColor = vec4(col, g * 0.22) * vLook.y;
    return;
  }
  float hy = vUv.y * vShape.x;                                   // radii back from its nose
  float tail = clamp((hy - 1.7) / max(0.01, vShape.x - 1.7), 0.0, 1.0);
  float w = hy < 1.7 ? sqrt(max(0.0, 1.0 - (1.0 - hy / 1.7) * (1.0 - hy / 1.7))) : pow(1.0 - tail, 0.85);   // a round nose, a tail drawn to a point
  float ax = abs(vUv.x) * 1.7;
  if (w <= 0.002) discard;
  float x = ax / w;                                              // 0 its middle .. 1 its skin .. 1.7 the end of its glow
  float fade = (1.0 - pow(tail, 1.4)) * vShape.y;
  float core = 1.0 - smoothstep(0.5, 0.72, x);                   // thrown at her: a dark heart
  float rim = (1.0 - smoothstep(0.72, 1.0, x)) * smoothstep(0.36, 0.72, x);
  float glow = (1.0 - smoothstep(0.7, 1.7, x));
  float nose = exp(-hy * 0.55);                                  // white-hot at its head
  vec3 col = rimC * (rim * 1.45 + glow * glow * 0.4) + hotC * rim * nose * 1.2;
  float al = rim * 0.75;
  vec3 dark = vec3(0.045, 0.02, 0.11);
  col = mix(col + dark * core * 0.9, col + hotC * core * (0.7 + 0.8 * nose), hers);
  al += core * mix(0.9, 0.6, hers);
  col += hotC * vLook.z * nose * (core + rim) * 1.3;             // come into her window: its head glints
  gl_FragColor = vec4(col, clamp(al, 0.0, 1.0)) * fade * vLook.y;
}`;

// ---- the circles the bolts are thrown from
const CIRCLE_VS = /* glsl */`
#define M ${F.circles}
attribute float aIdx;
uniform vec4 uP[M];        // xyz: its middle, w: its radius
uniform vec4 uF[M];        // the way it faces
uniform vec4 uS[M];        // x: gathered (0..1), y: s since it let go (< 0: not yet), z: s since it appeared (< 0: none), w: s since it last let go and stayed (< 0: never)
uniform float uTime;
varying vec2 vUv;
varying vec4 vS;
${QUAT_GLSL}
void main() {
  int i = int(aIdx + 0.5);
  vec4 S = uS[i];
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (S.z < 0.0) return;
  float pop = clamp(S.z / 0.16, 0.0, 1.0) - 1.0;
  float sc = 1.0 + 2.70158 * pop * pop * pop + 1.70158 * pop * pop;
  if (S.y >= 0.0) sc *= 1.0 + 0.16 * exp(-S.y * 22.0) - smoothstep(0.05, 0.26, S.y);
  if (S.w >= 0.0) sc *= 1.0 + 0.10 * exp(-S.w * 18.0);
  if (sc <= 0.003) return;
  vec3 wp = uP[i].xyz + turn(uF[i], vec3(position.xy * uP[i].w * sc, 0.0));
  vUv = position.xy;
  vS = S;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const CIRCLE_FS = /* glsl */`
uniform float uTime;
varying vec2 vUv;
varying vec4 vS;
float hexLine(vec2 p, float rad, float w, float aa) {
  vec2 a = abs(p);
  float e = max(a.y, 0.8660254 * a.x + 0.5 * a.y) / (0.8660254 * rad);
  return smoothstep(1.0 - w - aa, 1.0 - w, e) * (1.0 - smoothstep(1.0 - aa, 1.0, e));
}
vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
void main() {
  float r = length(vUv);
  if (r >= 1.0) discard;
  float aa = fwidth(r) * 1.3 + 0.003;
  float charge = vS.x;
  float ang = atan(vUv.y, vUv.x);
  // its rim is drawn round as it gathers; two hexagons turn against each other inside it
  float drawn = 1.0 - smoothstep(charge * 7.2 - 0.5, charge * 7.2, ang + 3.14159);
  float ring = smoothstep(0.90 - aa, 0.90, r) * (1.0 - smoothstep(0.95, 0.95 + aa, r)) * drawn;
  float ring2 = smoothstep(0.80 - aa, 0.80, r) * (1.0 - smoothstep(0.815, 0.815 + aa, r)) * smoothstep(0.25, 0.55, charge);
  float h1 = hexLine(rot(vUv, uTime * 0.9), 0.80, 0.06, aa * 1.6) * smoothstep(0.05, 0.4, charge);
  float h2 = hexLine(rot(vUv, -uTime * 1.3 + 0.52), 0.46, 0.09, aa * 2.4) * smoothstep(0.3, 0.7, charge);
  float lines = clamp(ring + ring2 + h1 + h2, 0.0, 1.0);
  float edge = 1.0 - smoothstep(0.86, 0.99, r);
  float disc = edge * (0.16 + 0.26 * charge);                                   // a dark ground under the lines
  float heart = exp(-r * r * (26.0 - 17.0 * charge)) * charge * charge;        // it gathers in the middle
  float ready = smoothstep(0.78, 1.0, charge);                                  // about to let go: white
  float gone = (vS.y >= 0.0 ? exp(-vS.y * 13.0) : 0.0) + (vS.w >= 0.0 ? 0.7 * exp(-vS.w * 12.0) : 0.0);
  vec3 rimC = vec3(1.00, 0.34, 0.95), hotC = vec3(1.00, 0.92, 1.00), dark = vec3(0.05, 0.02, 0.13);
  vec3 col = dark * disc + mix(rimC, hotC, 0.25 + 0.55 * ready) * lines * (0.9 + 0.5 * ready)
    + mix(rimC, hotC, ready) * heart * 1.25 * edge + hotC * gone * (lines + exp(-r * r * 5.0) * edge) * 1.2;
  float al = clamp(disc + lines * 0.85 + heart * 0.5, 0.0, 1.0);
  float out1 = vS.y >= 0.0 ? 1.0 - smoothstep(0.08, 0.26, vS.y) : 1.0;
  gl_FragColor = vec4(col, al) * out1 * clamp(vS.z / 0.08, 0.0, 1.0);
}`;

const blend = {
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};
const quad = () => new THREE.PlaneGeometry(2, 2);
const Z = new THREE.Vector3(0, 0, 1);

export function createVfxHexParry() {
  const object = new THREE.Group();
  object.name = 'vfx-hex-parry';
  let clock = 0;
  const v3 = new THREE.Vector3(), q = new THREE.Quaternion(), inv = new THREE.Quaternion();
  const vec4s = (n, w = 0) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, w));

  // ---- the shields: one mesh, every cell of every shield an instance; each shield's times are uniforms
  const cells = [];
  for (let a = -F.rings; a <= F.rings; a++) {
    for (let b = -F.rings; b <= F.rings; b++) {
      const ring = Math.max(Math.abs(a), Math.abs(b), Math.abs(a + b));
      if (ring <= F.rings) cells.push([F.cell * 1.5 * a, F.cell * SQ3 * (b + a / 2), ring]);
    }
  }
  const PER = cells.length;
  const sGeo = new THREE.InstancedBufferGeometry().copy(quad());
  const aCell = new Float32Array(F.shields * PER * 4), aShield = new Float32Array(F.shields * PER);
  let seed = 20261206;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let s = 0; s < F.shields; s++) {
    for (let k = 0; k < PER; k++) {
      const i = s * PER + k;
      aCell.set([cells[k][0], cells[k][1], cells[k][2], rnd()], i * 4);
      aShield[i] = s;
    }
  }
  sGeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(aCell, 4));
  sGeo.setAttribute('aShield', new THREE.InstancedBufferAttribute(aShield, 1));
  sGeo.instanceCount = F.shields * PER;
  const sU = {
    uC: { value: vec4s(F.shields, 1) }, uQ: { value: vec4s(F.shields, 1) }, uT: { value: vec4s(F.shields) }, uH: { value: vec4s(F.shields) },
    uCell: { value: F.cell }, uCurve: { value: F.curve }, uTime: { value: 0 },
  };
  const shieldMesh = new THREE.Mesh(sGeo, new THREE.ShaderMaterial({ vertexShader: SHIELD_VS, fragmentShader: SHIELD_FS, uniforms: sU, ...blend }));
  shieldMesh.frustumCulled = false; shieldMesh.visible = false; shieldMesh.renderOrder = 6;
  object.add(shieldMesh);
  // a shield's slot: born < 0: free
  const slots = Array.from({ length: F.shields }, (_, i) => ({ i, born: -1, hit: -1, gone: -1, kind: 2, hold: F.hold, quat: new THREE.Quaternion(), at: new THREE.Vector3() }));
  for (const s of slots) sU.uT.value[s.i].set(-1, -1, -1, 2);

  function shield(point, normal, { size = 1 } = {}) {
    let s = slots.find((x) => x.born < 0);
    if (!s) s = slots.reduce((a, b) => (a.born > b.born ? a : b));      // (all eight up: the oldest goes)
    s.born = 0; s.hit = -1; s.gone = -1; s.kind = 2;
    s.at.copy(point);
    s.quat.setFromUnitVectors(Z, v3.copy(normal).normalize());
    sU.uC.value[s.i].set(point.x, point.y, point.z, size);
    sU.uQ.value[s.i].set(s.quat.x, s.quat.y, s.quat.z, s.quat.w);
    sU.uH.value[s.i].set(0, 0, 1, 0);
    return s;
  }
  function hit(s, point, { perfect = false, strength = 1, hold = F.hold } = {}) {
    if (!s || s.born < 0 || s.hit >= 0) return;
    s.hit = 0; s.kind = perfect ? 1 : 0; s.hold = hold;
    // where on it the blow landed, in its own frame (kept on the shield)
    const size = sU.uC.value[s.i].w;
    v3.copy(point).sub(s.at).applyQuaternion(inv.copy(s.quat).invert()).divideScalar(size);
    const r = Math.hypot(v3.x, v3.y), lim = F.cell * SQ3 * (F.rings - 1);
    const k = r > lim ? lim / r : 1;
    sU.uH.value[s.i].set(v3.x * k, v3.y * k, strength, 0);
  }
  function release(s) {
    if (!s || s.born < 0 || s.gone >= 0) return;
    if (s.hit < 0) s.kind = 2;
    s.gone = 0;
  }

  // ---- the bolts (a strip and its head's glow each) and the flashes
  const NB = F.bolts * 2 + F.pops;
  const bGeo = new THREE.InstancedBufferGeometry().copy(quad());
  const iHead = new THREE.InstancedBufferAttribute(new Float32Array(NB * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const iDir = new THREE.InstancedBufferAttribute(new Float32Array(NB * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const iLook = new THREE.InstancedBufferAttribute(new Float32Array(NB * 4), 4).setUsage(THREE.DynamicDrawUsage);
  bGeo.setAttribute('iHead', iHead); bGeo.setAttribute('iDir', iDir); bGeo.setAttribute('iLook', iLook);
  bGeo.instanceCount = NB;
  const boltMesh = new THREE.Mesh(bGeo, new THREE.ShaderMaterial({ vertexShader: BOLT_VS, fragmentShader: BOLT_FS, ...blend }));
  boltMesh.frustumCulled = false; boltMesh.visible = false; boltMesh.renderOrder = 7;
  object.add(boltMesh);
  const put = (i, hx, hy, hz, len, dx, dy, dz, rad, hers, there, hot, kind) => {
    iHead.setXYZW(i, hx, hy, hz, len); iDir.setXYZW(i, dx, dy, dz, rad); iLook.setXYZW(i, hers, there, hot, kind);
  };
  const bolts = Array.from({ length: F.bolts }, (_, i) => ({ i, used: false }));
  const pops = Array.from({ length: F.pops }, (_, i) => ({ i: F.bolts * 2 + i, t: -1, life: 0.3, size: 1, hers: 0, star: 0, at: new THREE.Vector3() }));

  function bolt() {
    const b = bolts.find((x) => !x.used);
    if (!b) return { set() {}, end() {} };
    b.used = true;
    return {
      set(head, dir, { len = 2.2, radius = 0.13, hers = 0, alpha = 1, hot = 0 } = {}) {
        put(b.i * 2, head.x, head.y, head.z, len, dir.x, dir.y, dir.z, radius, hers, alpha, hot, 0);
        put(b.i * 2 + 1, head.x, head.y, head.z, 0, 0, 0, 1, radius * (2.0 + 1.1 * hot), hers, alpha * (0.7 + 0.3 * hot), hot, 1);
      },
      end() { b.used = false; put(b.i * 2, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0); put(b.i * 2 + 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); },
    };
  }
  function pop(pos, { size = 1, hers = 0, life = 0.3, star = 0 } = {}) {
    let p = pops.find((x) => x.t < 0);
    if (!p) p = pops.reduce((a, b) => (a.t > b.t ? a : b));
    p.t = 0; p.life = life; p.size = size; p.hers = hers; p.star = star; p.at.copy(pos);
  }

  // ---- the circles
  const cGeo = new THREE.InstancedBufferGeometry().copy(quad());
  cGeo.setAttribute('aIdx', new THREE.InstancedBufferAttribute(Float32Array.from({ length: F.circles }, (_, i) => i), 1));
  cGeo.instanceCount = F.circles;
  const cU = { uP: { value: vec4s(F.circles, 1) }, uF: { value: vec4s(F.circles, 1) }, uS: { value: vec4s(F.circles) }, uTime: sU.uTime };
  const circleMesh = new THREE.Mesh(cGeo, new THREE.ShaderMaterial({ vertexShader: CIRCLE_VS, fragmentShader: CIRCLE_FS, uniforms: cU, ...blend }));
  circleMesh.frustumCulled = false; circleMesh.visible = false; circleMesh.renderOrder = 5;
  object.add(circleMesh);
  const rings = Array.from({ length: F.circles }, (_, i) => ({ i, age: -1, fired: -1, charge: 0, pulse: -1 }));
  for (const c of rings) cU.uS.value[c.i].set(0, -1, -1, -1);

  function circle(pos, facing, { radius = 0.8 } = {}) {
    let c = rings.find((x) => x.age < 0);
    if (!c) c = rings.reduce((a, b) => (a.age > b.age ? a : b));
    c.age = 0; c.fired = -1; c.charge = 0; c.pulse = -1;
    q.setFromUnitVectors(Z, v3.copy(facing).normalize());
    cU.uP.value[c.i].set(pos.x, pos.y, pos.z, radius);
    cU.uF.value[c.i].set(q.x, q.y, q.z, q.w);
    const mine = () => c.age >= 0;
    return {
      charge(v) { if (mine() && c.fired < 0) c.charge = Math.max(0, Math.min(1, v)); },
      fire() { if (mine() && c.fired < 0) c.fired = 0; },
      pulse() { if (mine() && c.fired < 0) c.pulse = 0; },
      end() { if (mine() && c.fired < 0) c.fired = 0.06; },
    };
  }

  function update(dt) {
    clock += dt;
    sU.uTime.value = clock;
    let any = false;
    for (const s of slots) {
      if (s.born < 0) continue;
      s.born += dt;
      if (s.hit >= 0) { s.hit += dt; if (s.gone < 0 && s.hit >= s.hold) s.gone = 0; }
      if (s.gone >= 0) { s.gone += dt; if (s.gone > 0.72) { s.born = -1; sU.uT.value[s.i].set(-1, -1, -1, 2); continue; } }
      sU.uT.value[s.i].set(s.born, s.hit, s.gone, s.kind);
      any = true;
    }
    shieldMesh.visible = any;
    let anyB = bolts.some((b) => b.used);
    for (const p of pops) {
      if (p.t < 0) continue;
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) { p.t = -1; put(p.i, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); continue; }
      put(p.i, p.at.x, p.at.y, p.at.z, 0, 0, 0, 1, p.size * (0.45 + 0.55 * (1 - Math.pow(1 - k, 3))), p.hers, (1 - k) * (1 - k), p.star, 1);
      anyB = true;
    }
    boltMesh.visible = anyB;
    if (anyB || boltMesh.userData.was) { iHead.needsUpdate = true; iDir.needsUpdate = true; iLook.needsUpdate = true; }
    boltMesh.userData.was = anyB;
    let anyC = false;
    for (const c of rings) {
      if (c.age < 0) continue;
      c.age += dt;
      if (c.pulse >= 0) c.pulse += dt;
      if (c.fired >= 0) { c.fired += dt; if (c.fired > 0.3) { c.age = -1; cU.uS.value[c.i].set(0, -1, -1, -1); continue; } }
      cU.uS.value[c.i].set(c.charge, c.fired, c.age, c.pulse);
      anyC = true;
    }
    circleMesh.visible = anyC;
  }

  function clear() {
    for (const s of slots) { s.born = -1; sU.uT.value[s.i].set(-1, -1, -1, 2); }
    for (const b of bolts) { b.used = false; }
    for (const p of pops) p.t = -1;
    for (let i = 0; i < NB; i++) put(i, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, i >= F.bolts * 2 ? 1 : i % 2);
    iHead.needsUpdate = iDir.needsUpdate = iLook.needsUpdate = true;
    for (const c of rings) { c.age = -1; cU.uS.value[c.i].set(0, -1, -1, -1); }
    shieldMesh.visible = boltMesh.visible = circleMesh.visible = false;
  }
  clear();

  return {
    object, shield, hit, release, bolt, pop, circle, update, clear,
    isActive: () => shieldMesh.visible || boltMesh.visible || circleMesh.visible,
    // its three shaders made before the first parry (a phone freezes a moment for each made in play)
    warm(renderer) {
      const was = [shieldMesh.visible, boltMesh.visible, circleMesh.visible];
      shieldMesh.visible = boltMesh.visible = circleMesh.visible = true;
      const cam = new THREE.PerspectiveCamera();
      renderer.compile(object, cam);
      [shieldMesh.visible, boltMesh.visible, circleMesh.visible] = was;
    },
  };
}
