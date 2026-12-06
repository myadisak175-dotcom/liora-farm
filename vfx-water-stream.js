/* ==========================================================================
   vfx-water-stream.js  —  a stream of water she holds and turns, as from a hose (vfx-gym.html, 💦 ลำน้ำ)
   (6 Dec 2026: "ท่า ลำน้ำ ที่ Gemini ทำ ให้ น่าเกลียดมาก ทิศทาง เพี้ยนหมด ควร ให้มัน ชาร์จ แล้วฉีด แบบ บังคับทิศได้"; she
   chose: the button held is the spraying, the left stick turns it.)

   One job: the water itself. Gathered at her hands while she charges, then let out for as long as the page says,
   from where the page says, the way the page says; where it lands it splashes. It decides nothing: who holds the
   button, how fast she turns and what it does to what it hits are the page's.

   It is water that has left her, not a beam fixed to her hands: every moment a little more is let out the way she
   points then, and from there it goes its own way (WATER_STREAM.speed, falling a little as it goes). So when she
   turns, what is already in the air keeps going where it was sent and the stream bends behind her aim as a hose's
   does, and its end comes round a moment after her hands. Let go, what is in the air flies on and lands. It stops
   on the ground, on the page's solids (its dummies) and at its bounds (a wall); what is past a thing it has just
   begun to hit flies on, cut off from it.

   Its look is the main game's painted water (the clip's, assets/water-casts: "ใร เกมส์ หลักเรามีสกิลธาตุน้ำ อยู่ แล้ว นะ
   เอา อันนั้น สา แทน"): the band of water is drawn in the blade's own colours with the blade's picture laid along it,
   carried with the water; where it lands, the clip's splash. No refraction, no second pass.

     const stream = createVfxWaterStream({
       heightAt(x, z),            // the ground
       solids(),                  // (optional) -> [{ pos: {x, y, z}, radius, height }, ...] standing things it stops on
       onLand(point, normal, info)  // (optional) where its end lands, WATER_STREAM.land.tell s apart while it does:
                                  //   point, normal: [x, y, z]; info: { solid: the thing of solids() it is on (or
                                  //   null: the ground or a wall), from: [x, y, z] the way the water came (unit),
                                  //   first: the first of this spraying }
     })
     scene.add(stream.object)
     await stream.ready               (its two pictures have come; until then nothing of them is drawn)
     stream.gather(at, k)             every frame she charges: water gathered at `at` (a THREE.Vector3), k 0..1
     stream.spray(at, dir)            every frame it is let out: the nozzle's place and the way it points now (unit)
     stream.stop()                    she lets go (not calling spray for a frame is the same)
     stream.bounds = { minX, maxX, minZ, maxZ } | null     walls it stops at
     stream.update(dt, camera)
     stream.landing                   { on, point: Vector3, normal: Vector3 }: where its end is landing now
     stream.isActive(), stream.clear(), stream.warm(renderer)

   What is drawn: 7 draws at most, about 800 triangles, nothing while it is idle. The band: one strip through up to
   WATER_STREAM.places places, turned to the camera, laid out anew each frame (a few dozen places: nothing). The
   water at her hands: one square. Its drops: one instanced square, moved by its shader. The splashes: 4 squares of
   the clip's picture. Light laid over the picture with one blend (what it covers it hides, its glow only adds), as
   magic-combo-fx.js. Phone-safe shaders: no loops, no arrays, every smoothstep ascending.
   ========================================================================== */
import * as THREE from 'three';
import { WATER_SHEETS } from './assets/water-casts/water-casts.js?v=6';

// speed: m/s it leaves her at; fall: m/s² it falls (far less than a stone: it is thrown under pressure, and it should
//   reach); life: s a piece of it flies at most (over a cliff: it thins out and is gone); every: s between the places
//   the band goes through; places: of them at most
// wide: half the band's width at the nozzle, and from `swell` m on (m); cap: m over which its free front end rounds
//   off; tail: m over which its back end thins once she has let go; pulse: how much its width breathes, and how fast
// blade: m of the stream to one picture of the blade along it; body: how much of the band's half width is water
//   (the rest: its glow, and the blade's splashes past its edge)
// orb: the water at her hands. charge: its radius, from and to, as she charges (m); held: while it sprays; gone: s
//   it takes to go
// drops: of them at most; land: a second where it lands; shed: a second along the stream; fall: m/s² they fall
// land: tell: s between the page being told where it lands; splash: s between the clip's splashes there; reach: m
//   one reaches; life: s it lasts; near: m it is drawn before where it is (so what was hit does not cut it in two)
export const WATER_STREAM = {
  speed: 28, fall: 6.4, life: 0.9, every: 0.015, places: 62,
  wide: [0.085, 0.27], swell: 3.2, cap: 0.5, tail: 1.6, pulse: [0.06, 21],
  blade: 3.1, body: 0.56,
  orb: { charge: [0.08, 0.26], held: 0.19, gone: 0.16 },
  drops: { most: 180, land: 120, shed: 16, fall: 12 },
  land: { tell: 0.12, splash: 0.15, reach: 1.05, life: 0.36, near: 0.35 },
};

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// a frame's water at a place in it (counted in squares): its map says which tile; premultiplied (magic-combo-fx.js')
const TILED = /* glsl */`
  uniform sampler2D uAtlas;
  uniform vec2 uTexel, uGrid;
  uniform vec3 uR0, uR1, uR2, uR3, uR4, uR5, uR6, uR7;
  vec3 ramp(float l) {
    float t = (l - 0.44) / 0.08;
    vec3 c = uR0 * clamp(0.25 + 0.75 * l / 0.44, 0.0, 1.0);
    c += (uR1 - uR0) * clamp(t, 0.0, 1.0);
    c += (uR2 - uR1) * clamp(t - 1.0, 0.0, 1.0);
    c += (uR3 - uR2) * clamp(t - 2.0, 0.0, 1.0);
    c += (uR4 - uR3) * clamp(t - 3.0, 0.0, 1.0);
    c += (uR5 - uR4) * clamp(t - 4.0, 0.0, 1.0);
    c += (uR6 - uR5) * clamp(t - 5.0, 0.0, 1.0);
    c += (uR7 - uR6) * clamp(t - 6.0, 0.0, 1.0);
    return c;
  }
  vec4 frame(vec2 map, vec2 at) {
    vec2 cell = clamp(floor(at), vec2(0.0), uGrid), f = clamp(at - cell, 0.0, 1.0);
    vec2 slot = floor(texelFetch(uAtlas, ivec2(map + cell), 0).rg * 255.0 + 0.5);
    vec2 s = texture2D(uAtlas, (slot * 16.0 + 1.0 + f * 14.0) * uTexel).rg;
    return clamp(vec4(ramp(0.3 + 0.7 * s.r) * s.g, s.g), 0.0, 1.0);
  }`;

export function createVfxWaterStream({ heightAt = () => 0, solids = () => [], onLand = null } = {}) {
  const S = WATER_STREAM;
  const object = new THREE.Group();
  object.name = 'vfx-water-stream';

  const material = (o) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, ...o,
  });
  const put = (geo, mat, order) => {
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false; m.visible = false; m.renderOrder = order; m.userData.noGrade = true;
    object.add(m);
    return m;
  };

  // ---- its two pictures (the blade, the splash): as magic-combo-fx.js takes them, nothing made over
  const atlasOf = (name) => {
    const atlas = new THREE.Texture();
    atlas.format = THREE.RGFormat; atlas.colorSpace = THREE.NoColorSpace;
    atlas.minFilter = atlas.magFilter = THREE.LinearFilter;
    atlas.generateMipmaps = false; atlas.flipY = false; atlas.premultiplyAlpha = false;
    const url = new URL(`./assets/water-casts/water-${name}.webp?v=6`, import.meta.url).href;
    const came = new Promise((done) => {
      const got = (image) => { atlas.image = image; atlas.needsUpdate = true; done(true); };
      const plain = () => new THREE.ImageLoader().load(url, got, undefined, (err) => { console.warn('[water stream] a picture did not come:', name, err); done(false); });
      if (typeof createImageBitmap !== 'function' || typeof fetch !== 'function') { plain(); return; }
      fetch(url).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
        .then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' }))
        .then(got, plain);
    });
    return { atlas, came };
  };
  const tiled = (sheet, atlas) => {
    const u = {
      uAtlas: { value: atlas }, uTexel: { value: new THREE.Vector2(1 / sheet.size[0], 1 / sheet.size[1]) },
      uGrid: { value: new THREE.Vector2(sheet.grid[0] - 1, sheet.grid[1] - 1) },
    };
    sheet.ramp.forEach((c, i) => { u['uR' + i] = { value: new THREE.Vector3(c[0], c[1], c[2]) }; });
    return u;
  };
  const BLADE = WATER_SHEETS.blade, HIT = WATER_SHEETS.hit;
  const bladeTex = atlasOf('blade'), hitTex = atlasOf('hit');
  const ready = Promise.all([bladeTex.came, hitTex.came]);
  const uT = { value: 0 };

  // ---- the band: a strip through the places the water is at, turned to the camera
  const NODES = S.places + 1;                                    // (and the nozzle)
  const bandPos = new Float32Array(NODES * 2 * 3), bandUv = new Float32Array(NODES * 2 * 3), bandIdx = new Uint16Array((NODES - 1) * 6);
  const bandGeo = new THREE.BufferGeometry();
  bandGeo.setAttribute('position', new THREE.BufferAttribute(bandPos, 3).setUsage(THREE.DynamicDrawUsage));
  bandGeo.setAttribute('aUv', new THREE.BufferAttribute(bandUv, 3).setUsage(THREE.DynamicDrawUsage));      // along (m of water), across (-1..1, 1: up), how much of it is there
  bandGeo.setIndex(new THREE.BufferAttribute(bandIdx, 1).setUsage(THREE.DynamicDrawUsage));
  const bandU = {
    ...tiled(BLADE, bladeTex.atlas), uT,
    uMapA: { value: new THREE.Vector2(BLADE.frames[1][0], BLADE.frames[1][1]) },
    uMapB: { value: new THREE.Vector2(BLADE.frames[2][0], BLADE.frames[2][1]) },
    uEvery: { value: S.blade }, uBody: { value: S.body },
  };
  const band = put(bandGeo, material({
    uniforms: bandU,
    vertexShader: /* glsl */`
      attribute vec3 aUv;
      varying vec3 vUv;
      void main() { vUv = aUv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: TILED + /* glsl */`
      uniform vec2 uMapA, uMapB;
      uniform float uT, uEvery, uBody;
      varying vec3 vUv;
      float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
      float noise(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
      void main() {
        float u = vUv.x, v = vUv.y, k = vUv.z;
        // the water's own edge: uneven along it, as a brush leaves it (it travels with the water)
        float edge = uBody * (0.92 + 0.10 * sin(u * 3.7 + 1.4 * sin(u * 1.3)) + 0.07 * (noise(u * 6.0 + v * 1.5) - 0.5));
        float aa = fwidth(v) * 1.2 + 0.012;
        float body = 1.0 - smoothstep(edge - aa, edge + aa, abs(v));
        float t = v / edge;                                               // -1 (its underside) .. 1 (its top)
        // flat patches of the blade's colours: its underside deep, its body, its lit top
        vec3 col = mix(uR2, uR4, smoothstep(-0.75, 0.15, t));
        col = mix(uR1, col, smoothstep(-1.0, -0.52, t));
        // the lines the water is drawn with: thin, wavy, broken, running along it
        float wav = t * 2.6 + 0.55 * sin(u * 1.9) + 0.28 * sin(u * 4.7 + 1.7);
        float line = smoothstep(0.40, 0.47, abs(fract(wav) - 0.5));
        line *= smoothstep(0.38, 0.62, noise(u * 1.6 + floor(wav) * 7.3));
        col = mix(col, uR1, line * 0.55);
        // light on its top: a broken white band, and a thin one under it
        float lit = smoothstep(0.30, 0.42, t) * (1.0 - smoothstep(0.70, 0.84, t)) * smoothstep(0.30, 0.55, noise(u * 1.1 + 3.0));
        lit += smoothstep(-0.10, -0.04, t) * (1.0 - smoothstep(0.02, 0.08, t)) * smoothstep(0.55, 0.75, noise(u * 2.3 + 9.0)) * 0.7;
        col = mix(col, uR7, clamp(lit, 0.0, 1.0) * 0.92);
        // its rim: a bright line just inside the edge
        col = mix(col, uR6, smoothstep(edge - 0.11, edge - 0.03, abs(v)) * 0.75);
        vec4 c = vec4(col * body, body);
        // the blade's picture laid along it, a picture every uEvery m, one frame and the other in turn: its splashes
        // stand past the water's edge, its white crests lie on it
        float n = u / uEvery, odd = step(1.0, mod(floor(n), 2.0));
        vec2 at = vec2(fract(n), clamp(0.5 - 0.5 * v, 0.0, 0.9999)) * (uGrid + 1.0);
        vec4 b = mix(frame(uMapA, at), frame(uMapB, at), odd);
        b *= 0.55 + 0.45 * (1.0 - body);                                 // (on the water itself: thinner, so its own drawing shows)
        c = b + c * (1.0 - b.a);
        // its glow past the edge: only added
        float past = clamp((abs(v) - edge) / max(1.0 - edge, 0.001), 0.0, 1.0);
        c.rgb += uR4 * (1.0 - body) * (1.0 - past) * (1.0 - past) * 0.30;
        gl_FragColor = clamp(c, 0.0, 1.0) * k;
      }`,
  }), 6);

  // ---- the water at her hands: one square turned to the camera
  const square = new THREE.PlaneGeometry(2, 2);
  const orbU = { ...tiled(BLADE, null), uT, uSize: { value: 0 }, uK: { value: 0 }, uSpin: { value: 0 } };
  delete orbU.uAtlas; delete orbU.uTexel; delete orbU.uGrid;
  const orb = put(square, material({
    uniforms: orbU,
    vertexShader: /* glsl */`
      uniform float uSize;
      varying vec2 vP;
      void main() {
        vP = position.xy;
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mv.xy += position.xy * uSize * 1.9;                                // (the ball's radius is uSize: the rest is its glow)
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uR1, uR2, uR4, uR6, uR7;
      uniform float uT, uK, uSpin;
      varying vec2 vP;
      void main() {
        vec2 p = vP * 1.9;
        float r = length(p), a = atan(p.y, p.x);
        float rim = 1.0 + 0.022 * sin(a * 5.0 + uSpin * 3.0) + 0.015 * sin(a * 9.0 - uSpin * 5.0);
        float aa = fwidth(r) * 1.2 + 0.01;
        float body = 1.0 - smoothstep(rim - aa, rim + aa, r);
        float rr = r / rim;
        vec3 col = mix(uR4, uR2, smoothstep(0.35, 0.95, rr));
        // water wound round inside it
        float arm = sin(a * 3.0 + rr * 5.5 - uSpin * 6.0);
        col = mix(col, uR1, smoothstep(0.55, 0.85, arm) * smoothstep(0.25, 0.6, rr) * 0.5);
        col = mix(col, uR7, smoothstep(0.80, 0.97, sin(a * 3.0 + rr * 5.5 - uSpin * 6.0 + 2.2)) * 0.8 * (1.0 - smoothstep(0.75, 1.0, rr)));
        // its light: up and to one side, and its rim
        col = mix(col, uR7, 1.0 - smoothstep(0.0, 0.34, length(p - vec2(-0.30, 0.34))));
        col = mix(col, uR6, smoothstep(0.80, 0.95, rr) * 0.8);
        vec4 c = vec4(col * body, body);
        float past = clamp((r - rim) / 0.9, 0.0, 1.0);
        c.rgb += uR4 * (1.0 - body) * (1.0 - past) * (1.0 - past) * 0.45;
        gl_FragColor = clamp(c, 0.0, 1.0) * uK;
      }`,
  }), 8);

  // ---- its drops: one instanced square, each thrown and falling by the shader, drawn out along its way
  const DM = S.drops.most;
  const dropGeo = new THREE.InstancedBufferGeometry();
  dropGeo.setAttribute('position', square.getAttribute('position'));
  dropGeo.setIndex(square.getIndex());
  const dA = new Float32Array(DM * 4), dB = new Float32Array(DM * 4);      // from (xyz), born (s); thrown (xyz), life (s)
  const dC = new Float32Array(DM);                                         // its size (m)
  for (let i = 0; i < DM; i++) dA[i * 4 + 3] = -99;
  const dAttrA = new THREE.InstancedBufferAttribute(dA, 4).setUsage(THREE.DynamicDrawUsage);
  const dAttrB = new THREE.InstancedBufferAttribute(dB, 4).setUsage(THREE.DynamicDrawUsage);
  const dAttrC = new THREE.InstancedBufferAttribute(dC, 1).setUsage(THREE.DynamicDrawUsage);
  dropGeo.setAttribute('iA', dAttrA); dropGeo.setAttribute('iB', dAttrB); dropGeo.setAttribute('iC', dAttrC);
  dropGeo.instanceCount = DM;
  const dropU = { uT, uFall: { value: S.drops.fall }, uR4: bandU.uR4, uR6: bandU.uR6, uR7: bandU.uR7 };
  const drops = put(dropGeo, material({
    uniforms: dropU,
    vertexShader: /* glsl */`
      attribute vec4 iA, iB;
      attribute float iC;
      uniform float uT, uFall;
      varying vec2 vP;
      varying float vK;
      void main() {
        float t = uT - iA.w, u = t / max(iB.w, 0.001);
        float on = step(0.0, t) * step(u, 1.0);
        vec3 vel = iB.xyz + vec3(0.0, -uFall * t, 0.0);
        vec3 at = iA.xyz + iB.xyz * t + vec3(0.0, -0.5 * uFall * t * t, 0.0);
        vec4 mv = viewMatrix * vec4(at, 1.0);
        vec3 way = (viewMatrix * vec4(vel, 0.0)).xyz;
        float sp = length(way.xy);
        vec2 d = sp > 0.001 ? way.xy / sp : vec2(0.0, 1.0);
        float size = iC * (1.0 - 0.55 * u) * on;
        float longer = 1.0 + min(sp * 0.16, 3.2);                           // (drawn out along its way: a streak while it is fast)
        mv.xy += (d * position.y * longer + vec2(-d.y, d.x) * position.x) * size;
        vP = position.xy;
        vK = on * (1.0 - smoothstep(0.6, 1.0, u));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uR4, uR6, uR7;
      varying vec2 vP;
      varying float vK;
      void main() {
        float r = length(vec2(vP.x * (1.0 + 0.5 * (1.0 - vP.y)), vP.y));     // (a drop: round at its head, thin behind)
        float body = 1.0 - smoothstep(0.62, 0.78, r);
        vec3 col = mix(uR7, uR6, smoothstep(0.2, 0.7, r));
        float past = clamp((r - 0.7) / 0.3, 0.0, 1.0);
        vec4 c = vec4(col * body, body);
        c.rgb += uR4 * (1.0 - body) * (1.0 - past) * 0.35;
        gl_FragColor = clamp(c, 0.0, 1.0) * vK;
      }`,
  }), 7);
  let dropAt = 0, dropsUntil = -1;
  function drop(x, y, z, vx, vy, vz, size, life) {
    const i = dropAt; dropAt = (dropAt + 1) % DM;
    dA[i * 4] = x; dA[i * 4 + 1] = y; dA[i * 4 + 2] = z; dA[i * 4 + 3] = uT.value;
    dB[i * 4] = vx; dB[i * 4 + 1] = vy; dB[i * 4 + 2] = vz; dB[i * 4 + 3] = life;
    dC[i] = size;
    dAttrA.needsUpdate = dAttrB.needsUpdate = dAttrC.needsUpdate = true;
    dropsUntil = Math.max(dropsUntil, uT.value + life);
  }

  // ---- the splashes where it lands: the clip's picture on a square turned to the camera
  const splashes = [];
  for (let i = 0; i < 4; i++) {
    const u = {
      ...tiled(HIT, hitTex.atlas), uMap: { value: new THREE.Vector2() }, uBox: { value: new THREE.Vector4() },
      uOrigin: { value: new THREE.Vector2(HIT.origin[0], HIT.origin[1]) }, uCell: { value: HIT.cell },
      uScale: { value: 1 }, uMirror: { value: 1 }, uNear: { value: 0 }, uK: { value: 1 },
    };
    const mesh = put(square, material({
      uniforms: u,
      vertexShader: /* glsl */`
        uniform vec4 uBox;
        uniform vec2 uOrigin;
        uniform float uCell, uScale, uMirror, uNear;
        varying vec2 vCell;
        void main() {
          vec2 t = position.xy * 0.5 + 0.5;
          vCell = vec2(mix(uBox.x, uBox.z, t.x), mix(uBox.w, uBox.y, t.y));       // (squares are counted down the frame)
          vec2 m = uOrigin + vec2(vCell.x, -vCell.y) * uCell;
          vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          mv.xy += vec2(m.x * uMirror, m.y) * uScale;
          mv.z += uNear;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: TILED + /* glsl */`
        uniform vec2 uMap;
        uniform float uK;
        varying vec2 vCell;
        void main() { gl_FragColor = frame(uMap, vCell) * uK; }`,
    }), 9);
    splashes.push({ mesh, u, age: 9, life: 0 });
  }
  let splashAt = 0;
  function splash(p, reach) {
    const s = splashes[splashAt]; splashAt = (splashAt + 1) % splashes.length;
    s.mesh.position.copy(p); s.mesh.visible = true;
    s.age = 0; s.life = S.land.life;
    s.u.uScale.value = reach; s.u.uMirror.value = Math.random() < 0.5 ? -1 : 1; s.u.uNear.value = S.land.near;
  }

  // ---- the water: the places it is at, the first let out first
  const pts = [];                 // { x, y, z, vx, vy, vz, age, s, landed, cut }: cut: nothing joins it to the next (younger) one
  const noz = new THREE.Vector3(), aim = new THREE.Vector3(0, 0, 1);
  const landing = { on: false, point: new THREE.Vector3(), normal: new THREE.Vector3(0, 1, 0) };
  let spraying = false, asked = false, let_ = 0, sent = 0;       // (let_: s since a place was last let out; sent: m let out in all)
  let orbK = 0, orbSize = 0, orbAsked = false, tell = 0, splashIn = 0, shed = 0, landDrops = 0, first = true;
  const orbAt = new THREE.Vector3();
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _h = new THREE.Vector3(), _s = new THREE.Vector3();

  function gather(at, k) {
    orbAt.copy(at); orbAsked = true;
    orbSize = S.orb.charge[0] + (S.orb.charge[1] - S.orb.charge[0]) * smooth(0, 1, k);
  }
  function spray(at, dir) {
    noz.copy(at); aim.copy(dir).normalize();
    if (!spraying) { spraying = true; let_ = S.every; first = true; tell = 0; splashIn = 0; }
    asked = true;
    orbAt.copy(at); orbAsked = true; orbSize = S.orb.held;
  }
  function stop() { spraying = false; }

  // where the way from a to b first meets something: the ground, a solid, a wall. -> null, or { t, solid } with _n its normal
  function meets(ax, ay, az, bx, by, bz) {
    let best = null;
    const gb = heightAt(bx, bz);
    if (by <= gb) {
      const ga = heightAt(ax, az), da = ay - ga, db = by - gb;
      best = { t: da > 0 ? clamp(da / (da - db), 0, 1) : 0, solid: null };
      _n.set(0, 1, 0);
    }
    const B = api.bounds;
    if (B) {
      const wall = (a, b, lim, sign, nx, nz) => {
        if ((b - lim) * sign <= 0 || (a - lim) * sign > 0) return;
        const t = clamp((lim - a) / (b - a), 0, 1);
        if (!best || t < best.t) { best = { t, solid: null }; _n.set(nx, 0, nz); }
      };
      wall(ax, bx, B.minX, -1, 1, 0); wall(ax, bx, B.maxX, 1, -1, 0);
      wall(az, bz, B.minZ, -1, 0, 1); wall(az, bz, B.maxZ, 1, 0, -1);
    }
    for (const d of solids()) {
      // a standing post: where the way crosses its circle, as seen from above, under its top
      const px = ax - d.pos.x, pz = az - d.pos.z, dx = bx - ax, dz = bz - az;
      const A = dx * dx + dz * dz, Bq = 2 * (px * dx + pz * dz), C = px * px + pz * pz - d.radius * d.radius;
      if (A < 1e-9) continue;
      const disc = Bq * Bq - 4 * A * C;
      if (disc < 0) continue;
      const t = C <= 0 ? 0 : (-Bq - Math.sqrt(disc)) / (2 * A);
      if (t < 0 || t > 1) continue;
      const y = ay + (by - ay) * t;
      if (y < d.pos.y || y > d.pos.y + d.height) continue;
      if (!best || t < best.t) {
        best = { t, solid: d };
        _n.set(px + dx * t, 0, pz + dz * t);
        if (_n.lengthSq() < 1e-8) _n.set(-dx, 0, -dz);
        _n.normalize();
      }
    }
    return best;
  }

  function landed(p, hit) {
    landing.on = true; landing.point.set(p.x, p.y, p.z); landing.normal.copy(_n);
    const sp = Math.hypot(p.vx, p.vy, p.vz) || 1, fx = p.vx / sp, fy = p.vy / sp, fz = p.vz / sp;
    // its drops: thrown off what it hit, most of them on the way it was going
    landDrops += S.drops.land * S.every;
    while (landDrops >= 1) {
      landDrops -= 1;
      const a = Math.random() * Math.PI * 2, out = 1.2 + Math.random() * 3.4, up = 1.8 + Math.random() * 4.6;
      let vx = Math.cos(a) * out, vy = up, vz = Math.sin(a) * out;
      if (_n.y > 0.5) { vx += fx * (2.0 + Math.random() * 4.0); vz += fz * (2.0 + Math.random() * 4.0); }
      else { vx += _n.x * (1.5 + Math.random() * 3.5); vz += _n.z * (1.5 + Math.random() * 3.5); vy *= 0.75; }
      drop(p.x + _n.x * 0.05, p.y + _n.y * 0.05 + 0.03, p.z + _n.z * 0.05, vx, vy, vz, 0.035 + Math.random() * 0.05, 0.34 + Math.random() * 0.38);
    }
    if (splashIn <= 0) {
      splashIn = S.land.splash;
      _a.set(p.x + _n.x * 0.12, p.y + _n.y * 0.12 + (_n.y > 0.5 ? 0.16 : 0), p.z + _n.z * 0.12);
      splash(_a, S.land.reach * (0.85 + Math.random() * 0.3));
    }
    if (tell <= 0 && onLand) {
      tell = S.land.tell;
      onLand([p.x, p.y, p.z], [_n.x, _n.y, _n.z], { solid: hit.solid, from: [fx, fy, fz], first });
      first = false;
    }
  }

  function step(dt) {
    // what is in the air goes its way; a place that meets something stops there
    for (const p of pts) {
      if (p.landed) continue;
      p.age += dt;
      const ax = p.x, ay = p.y, az = p.z;
      p.vy -= S.fall * dt;
      const bx = ax + p.vx * dt, by = ay + p.vy * dt, bz = az + p.vz * dt;
      const hit = meets(ax, ay, az, bx, by, bz);
      if (hit) {
        p.x = ax + (bx - ax) * hit.t; p.y = ay + (by - ay) * hit.t; p.z = az + (bz - az) * hit.t;
        p.landed = true;
        landed(p, hit);
      } else { p.x = bx; p.y = by; p.z = bz; }
    }
    // more is let out, the way she points now (each piece put where it has got to since it left)
    if (spraying) {
      let_ += dt;
      while (let_ >= S.every && dt > 0) {
        let_ -= S.every;
        const tau = let_;
        sent += S.every * S.speed;
        const p = {
          x: noz.x, y: noz.y, z: noz.z, vx: aim.x * S.speed, vy: aim.y * S.speed, vz: aim.z * S.speed,
          age: tau, s: sent, landed: false, cut: false,
        };
        p.vy -= S.fall * tau;
        p.x += aim.x * S.speed * tau; p.y += aim.y * S.speed * tau - 0.5 * S.fall * tau * tau; p.z += aim.z * S.speed * tau;
        pts.push(p);
      }
    }
    // what is kept: what flies, and a landed place only as the end of water still coming to it (the water behind it
    // has not yet flown as long as it had when it landed: once it has, it has gone past, she has turned away)
    let w = 0, keptLanding = false;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], next = pts[i + 1];
      const keep = p.landed ? (!!next && !next.landed && !p.cut && next.age < p.age + S.every) : p.age < S.life;
      if (!keep) { if (w > 0 && !pts[w - 1].landed) pts[w - 1].cut = true; continue; }
      if (!p.landed && next && next.landed) p.cut = true;      // (it is past something the water behind it has begun to hit: it flies on by itself)
      if (p.landed) keptLanding = true;
      pts[w++] = p;
    }
    pts.length = w;
    while (pts.length > S.places) pts.shift();
    if (!keptLanding) landing.on = false;
  }

  // ---- the band laid out through the places, for this camera
  function lay(camera) {
    const cam = camera.position, n = pts.length + (spraying ? 1 : 0);
    let vi = 0, ii = 0;
    if (n < 2) { band.visible = false; return; }
    const at = (k, out) => {            // the k-th node, the nozzle last
      if (k < pts.length) { const p = pts[k]; return out.set(p.x, p.y, p.z); }
      return out.copy(noz);
    };
    const pulse = 1 + S.pulse[0] * Math.sin(uT.value * S.pulse[1]);
    let i0 = 0;
    while (i0 < n) {
      // a run of places joined to each other: from i0 (its front, the first let out) to i1 (its back)
      let i1 = i0;
      while (i1 < n - 1 && !(i1 < pts.length && pts[i1].cut)) i1++;
      if (i1 > i0) {
        const frontFree = !pts[i0].landed, backFree = !(spraying && i1 === n - 1);
        // lengths along it, from its front
        let total = 0; const len = [0];
        for (let k = i0; k < i1; k++) { total += at(k, _a).distanceTo(at(k + 1, _b)); len.push(total); }
        // which way is up for the whole run (its picture's top), from its middle
        const mid = (i0 + i1) >> 1;
        at(Math.max(i0, mid - 1), _a); at(Math.min(i1, mid + 1), _b);
        _c.copy(_a).sub(_b).cross(_s.copy(_a).sub(cam));
        const flip = _c.y < 0 ? -1 : 1;
        const base = vi / 3;
        for (let k = i0; k <= i1; k++) {
          const here = at(k, _h), p = k < pts.length ? pts[k] : null;
          at(Math.max(i0, k - 1), _b); at(Math.min(i1, k + 1), _c);
          const side = _b.sub(_c).cross(_s.copy(here).sub(cam));           // (back to front) × (the camera's way to it)
          const sl = side.length();
          if (sl > 1e-6) side.multiplyScalar(1 / sl); else side.set(0, 1, 0);
          const age = p ? p.age : 0, far = age * S.speed;
          let wide = (S.wide[0] + (S.wide[1] - S.wide[0]) * smooth(0, S.swell, far)) * pulse;
          const dF = len[k - i0], dB = total - dF;
          if (frontFree) wide *= Math.sqrt(clamp(dF / S.cap, 0, 1));
          if (backFree) wide *= smooth(0, S.tail, dB) * 0.92 + 0.08 * clamp(dB / 0.2, 0, 1);
          const k_ = 1 - smooth(S.life * 0.78, S.life, age);
          const s = p ? p.s : sent + let_ * S.speed;
          for (const sgn of [1, -1]) {
            bandPos[vi] = here.x + side.x * wide * sgn; bandPos[vi + 1] = here.y + side.y * wide * sgn; bandPos[vi + 2] = here.z + side.z * wide * sgn;
            bandUv[vi] = s; bandUv[vi + 1] = sgn * flip; bandUv[vi + 2] = k_;
            vi += 3;
          }
        }
        for (let k = 0; k < i1 - i0; k++) {
          const a = base + k * 2;
          bandIdx[ii++] = a; bandIdx[ii++] = a + 1; bandIdx[ii++] = a + 2;
          bandIdx[ii++] = a + 1; bandIdx[ii++] = a + 3; bandIdx[ii++] = a + 2;
        }
      }
      i0 = i1 + 1;
    }
    band.visible = ii > 0;
    if (!ii) return;
    bandGeo.attributes.position.needsUpdate = true; bandGeo.attributes.aUv.needsUpdate = true; bandGeo.index.needsUpdate = true;
    bandGeo.setDrawRange(0, ii);
  }

  function update(dt, camera) {
    uT.value += dt;
    if (!asked) spraying = false;
    asked = false;
    tell -= dt; splashIn -= dt;
    if (pts.length || spraying) step(dt);
    // drops shed along it now and then
    if (pts.length > 4) {
      shed += S.drops.shed * dt;
      while (shed >= 1) {
        shed -= 1;
        const p = pts[(Math.random() * pts.length) | 0];
        if (p.landed || p.age < 0.08) continue;
        const a = Math.random() * Math.PI * 2;
        drop(p.x, p.y, p.z, p.vx * 0.72 + Math.cos(a) * 0.9, p.vy * 0.72 + 0.6 + Math.random() * 1.4, p.vz * 0.72 + Math.sin(a) * 0.9, 0.025 + Math.random() * 0.03, 0.28 + Math.random() * 0.2);
      }
    }
    lay(camera);
    // the water at her hands: there while it is asked for, gone quickly after
    orbK = orbAsked ? Math.min(1, orbK + dt / 0.08) : Math.max(0, orbK - dt / S.orb.gone);
    orbAsked = false;
    orb.visible = orbK > 0;
    if (orb.visible) {
      orb.position.copy(orbAt);
      orbU.uSize.value = orbSize * (0.55 + 0.45 * orbK) * (1 + 0.05 * Math.sin(uT.value * 17));
      orbU.uK.value = orbK; orbU.uSpin.value = uT.value;
    }
    drops.visible = uT.value < dropsUntil;
    for (const s of splashes) {
      if (!s.mesh.visible) continue;
      s.age += dt;
      if (s.age >= s.life) { s.mesh.visible = false; continue; }
      const f = HIT.frames[Math.min(HIT.frames.length - 1, Math.floor(s.age / s.life * HIT.frames.length))];
      s.u.uMap.value.set(f[0], f[1]); s.u.uBox.value.set(f[2], f[3], f[4], f[5]);
      s.u.uK.value = 1 - smooth(0.7, 1.0, s.age / s.life);
    }
  }

  function clear() {
    pts.length = 0; spraying = false; asked = false; orbK = 0; orbAsked = false; landing.on = false;
    band.visible = orb.visible = drops.visible = false; dropsUntil = -1;
    for (let i = 0; i < DM; i++) dA[i * 4 + 3] = -99;
    dAttrA.needsUpdate = true;
    for (const s of splashes) s.mesh.visible = false;
  }

  // its shaders made and its pictures sent before she first casts it (a phone freezes a moment for each otherwise)
  function warm(renderer) {
    const shown = object.children.map((m) => m.visible);
    for (const m of object.children) m.visible = true;
    bandGeo.setDrawRange(0, 0);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera();
    const parent = object.parent;
    scene.add(object);
    renderer.compile(scene, cam);
    if (parent) parent.add(object); else scene.remove(object);
    object.children.forEach((m, i) => { m.visible = shown[i]; });
    for (const t of [bladeTex.atlas, hitTex.atlas]) if (t.image) renderer.initTexture(t);
  }

  const api = {
    object, ready, gather, spray, stop, update, clear, warm, landing, bounds: null,
    isActive: () => pts.length > 0 || spraying || orbK > 0 || uT.value < dropsUntil || splashes.some((s) => s.mesh.visible),
    get spraying() { return spraying; },
    get places() { return pts.length; },
  };
  return api;
}
