/* ==========================================================================
   vfx-water-stream.js  —  the water's beam (vfx-gym.html, 💦 บีมน้ำ)
   (8 Dec 2026: "สกิล ลำน้ำ ของเรา เอา สกิลยิงบีม มาใส่ แทนได้ไหม ตัวบีม ให้ เปลี่ยน น้ำ ทำ ให้ ดู ใหญ่ๆ อลังการ เหมือน
   ดราก่อนบอล": a ball of water at her hands, a big beam with water wound round it. Before it, from 6 Dec, this was
   💦 ลำน้ำ: a stream she held and turned, "แบบ เกนชิน ฉีด ตรง ๆ แต่เลื่อน ทิศได้"; the beam is that same water made big,
   held and turned the same way, so the stream is still here: spray() with no options.
   Its spray, the same day, having played the beam with a crown of water where it hit: "กรวยน้ำไม่ควรใส่เข้ามา เพราะมัน
   คือการยิง กรวยน้ำมันคือการตก ช่วยคำนึงหลักฟิสิกส์ด้วยนะคะ ควรใส่พวก particles มาดีกว่า ช่วยเสริมฤทธิ์ให้เอฟเฟกต์ดูมีความ
   รุนแรง": what is shot raises no crown; its force is shown by its spray, thrown as the water would be.)

   One job: the water itself. Gathered at her hands while she charges, then let out for as long as the page says,
   from where the page says, the way the page says; where it ends it splashes. It decides nothing: who holds the
   button, how long it pours and what it does to what it hits are the page's.

   It is straight, from her hands to the first thing on its way (the ground, one of the page's solids, a wall of
   its bounds), so far at most (WATER_STREAM.reach, or the page's). Turned, the whole of it turns with her. Only its
   two ends take time: opened, its front runs out to where it lands (WATER_STREAM.speed, or the page's: the beam's is
   slower, its front seen running out); let go, its back end leaves her hands and runs out after it, so nothing of it
   is cut off in the air. A thick one stops on what its side touches, not only its middle (WATER_STREAM.touch).

   What it is made of (all of it in the main game's water colours, the clip's: assets/water-casts' ramp; a
   reference is made to fit the game's own colours):
     - the heart: a round column, white-hot down its middle (bright enough for the page's bloom to catch), deepening
       to teal at its rim, streaks of light racing along it
     - the coil: two broad bands of water wound round the heart, turning as they race outward, hard-edged, their
       leading edge white
     - the foam: three thin threads wound the other way, further out, broken along their length
     - its running front: rounded off; the beam's, a round head on it, wider than the rest, that sinks into the flare
       when it lands (WATER_STREAM.head)
     - at her hands: a ball of water (drawn in on itself just before it is let out), and rings let go round the beam's
       foot one after another (a stream's size however big the beam: round her hands, never round her)
     - as a big one opens: a sheet of water thrown out round its foot across its way (her วงช็อกเวฟ, SHEET), opening
       fast, thinning to its white rim and torn away in about a third of a second, a second paler and wider after it,
       drops flung off its rim; left in the air where it was let go
     - where it lands: a flower of foam spread over what it hit, the clip's splash again and again
     - its spray (drops, each thrown and falling): off what it struck, spread over that surface from where it struck
       (all the way round head-on, a fan forward when it struck aslant), a little straight back, and much of it on
       past a standing thing; a burst of it at once each time it strikes a new thing, and as the last of it lands;
       torn off its side all along it, left behind and carried round with its coil; and, a big one, flung out round
       her hands as it opens and off its foot while it pours
   All three tubes are one shape (a tube along z, a metre long, a metre across) put, turned and drawn out by their
   shaders; their rings are drawn finer at its foot and its front (its middle is only water going on), and each is
   lit as the shape it has there (where it swells, its side leans and catches the rim).

     const stream = createVfxWaterStream({
       heightAt(x, z),            // the ground
       solids(),                  // (optional) -> [{ pos: {x, y, z}, radius, height }, ...] standing things it stops on
       onLand(point, normal, info)  // (optional) where it lands, WATER_STREAM.land.tell s apart while it does, and
                                  //   once more as the last of it lands: point, normal: [x, y, z]; info: { solid: the
                                  //   thing of solids() it is on (or null: the ground or a wall), from: [x, y, z] the
                                  //   way the water came (unit), first: the first of this spraying, fresh: it has
                                  //   just struck this thing (the first, or one it was swung onto: told at once),
                                  //   last: the last of it has come down (after its back end has run out) }
     })
     scene.add(stream.object)
     await stream.ready               (the splash's picture has come; until then it is not drawn)
     stream.gather(at, k, big)        every frame she charges: water gathered at `at` (a THREE.Vector3), k 0..1; big:
                                      so many times the stream's ball (1 if not said)
     stream.spray(at, dir, opts)      every frame it is let out: her hands' place and the way they point now (unit);
                                      opts (optional, read as it opens) { size, speed, head, reach, orb, spray }: so
                                      many times as thick (and all that goes with it: its foot, its ends, where it
                                      lands), its ends' speed (m/s), a round head on its running front (so much wider
                                      than the rest; 0, none), how far it goes (m), the ball at her hands' radius while
                                      it pours, so many times as much spray
     stream.stop()                    she lets go (not calling spray for a frame is the same)
     stream.bounds = { minX, maxX, minZ, maxZ } | null     walls it stops at
     stream.update(dt, camera)
     stream.landing                   { on, point: Vector3, normal: Vector3 }: where it is landing now
     stream.live                      some of it is in the air
     stream.isActive(), stream.clear(), stream.warm(renderer)

   What is drawn: 13 draws at most, about 10,100 triangles (its three tubes 7,680, its drops 1,440, its two sheets
   864 for their third of a second), nothing while it is idle. Light laid over the picture
   with one blend (what it covers it hides, its glow only adds), as magic-combo-fx.js. Phone-safe shaders: no loops,
   no arrays, every smoothstep ascending.
   ========================================================================== */
import * as THREE from 'three';
import { VFX_NOISE_GLSL, VFX_DISSOLVE_GLSL } from './vfx-shader-chunks.js';

// reach: m it goes at most (nothing met: it thins out and ends in spray); speed: m/s its ends run out at; step: m
//   between the places its way is tried at
// heart, coil, foam: each tube's radius (m), and how far along it flows a second (m: its drawing races outward)
// foot: m over which it swells from her hands to its full width, and how thin it is there (of its width)
// cap: m over which its running front rounds off; tail: m over which its back end thins once she has let go;
//   flare: where it lands it widens so much (of its width) over so many m; fade: with nothing met, the last m it
//   thins out over
// glow: how bright the heart's middle is (over 1: the page's bloom catches it)
// orb: the water at her hands. charge: its radius, from and to, as she charges (m); held: while it sprays; gone: s
//   it takes to go; pinch: from so far through the gathering it draws in on itself, by so much of its size at the
//   end (then it is let out and swells at once: the wind-up before the blow, inside the gathering's own time)
// rings: the rings round its foot. radius: m they open to; ahead: m before her hands; every: s between them
// drops: of them at most; land: a second where it lands; shed: a second torn off its side; foot: a second flung off
//   its foot at her hands; burst: thrown at once as it first strikes a thing (a new thing: two thirds of it); open: at
//   once from her hands as it opens (a big one only); fall: m/s² they fall
// land: tell: s between the page being told where it lands; splash: s between the clip's splashes there; reach: m
//   one reaches; life: s it lasts; near: m it is drawn before where it is; bloom: the flower of foam's radius (m)
export const WATER_STREAM = {
  reach: 17, speed: 62, step: 0.5,
  heart: [0.17, 9.0], coil: [0.25, 13.0], foam: [0.36, 17.0],
  foot: [1.1, 0.42], cap: 0.6, tail: 2.2, flare: [0.55, 0.9], fade: 3.0,
  glow: 1.55,
  orb: { charge: [0.08, 0.27], held: 0.21, gone: 0.16, pinch: [0.8, 0.3] },
  rings: { radius: 0.52, ahead: 0.28, every: 0.34 },
  drops: { most: 720, land: 150, shed: 22, foot: 18, burst: 46, open: 26, fall: 12 },
  land: { tell: 0.12, splash: 0.14, reach: 1.15, life: 0.34, near: 0.35, bloom: 1.15 },
  // a running front's round head (the beam's): widest so many caps behind its front, so many caps long, and the s it
  // takes to sink once it has landed
  head: { at: 1.4, long: 1.05, sink: 0.16 },
  // a thick one stops on what its side touches, not only its middle: a solid's radius grown by so much of its own
  // (its foam's), the ground met so much of it under its middle
  touch: { solid: 0.8, ground: 0.45 },
  // the sheet thrown out round its foot as a big one opens (her วงช็อกเวฟ, 8 Dec 2026; SHEET below): ahead: m before
  // her hands (of its size); from: m its radius at once; to: at its widest (so many m of its size); life: s; on: m it
  // is carried on its way; sag: m it falls; inner: its trailing edge never comes inside so many times the radius of
  // the water at her hands; drops: thrown off its rim as it tears. echo: a second sheet, paler and wider, after so
  // many s
  sheet: { ahead: 0.15, from: 0.25, to: 0.68, life: 0.36, on: 0.5, sag: 0.16, inner: 1.15, drops: 30,
    echo: { after: 0.05, from: 0.35, to: 0.92, life: 0.42, on: 1.1, sag: 0.2 } },
};

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const NOISE = /* glsl */`
  float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float noise(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }`;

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

  // ---- the water's colours: Luminous Ocean-Periwinkle Unreal Stylized Water ramp (matches VFX_PALETTES.water & f000.png)
  const R = {
    uR0: { value: new THREE.Vector3(0.022, 0.105, 0.280) }, // deep translucent ocean-sapphire depth
    uR1: { value: new THREE.Vector3(0.042, 0.210, 0.480) }, // deep marine blue
    uR2: { value: new THREE.Vector3(0.072, 0.350, 0.660) }, // rich sea-cerulean body
    uR3: { value: new THREE.Vector3(0.145, 0.490, 0.880) }, // vibrant ocean azure
    uR4: { value: new THREE.Vector3(0.260, 0.600, 1.060) }, // luminous azure fluid swirl
    uR5: { value: new THREE.Vector3(0.560, 0.540, 1.240) }, // iridescent periwinkle-violet sheen (ref f000.png)
    uR6: { value: new THREE.Vector3(0.840, 0.900, 1.180) }, // soft pearlescent blue-lavender mist
    uR7: { value: new THREE.Vector3(1.220, 1.300, 1.480) }, // crisp pearlescent whitewater & wet specular glint
  };
  const ready = Promise.resolve(true);
  const uT = { value: 0 };

  // ---- the beam: three tubes of one shape (along z from 0 to 1, a metre across), drawn out by their shaders
  const tubeGeo = new THREE.CylinderGeometry(1, 1, 1, 20, 64, true);
  tubeGeo.rotateX(Math.PI / 2); tubeGeo.translate(0, 0, 0.5);
  // what all three share: uSpan: its back end and its front, m from her hands; uEnds: 1 if its front has landed,
  // 1 if its back end is still at her hands
  const beamU = {
    uSpan: { value: new THREE.Vector2() }, uEnds: { value: new THREE.Vector2() }, uK: { value: 1 },
    uFoot: { value: new THREE.Vector2(S.foot[0], S.foot[1]) }, uCap: { value: S.cap }, uTail: { value: S.tail },
    uFlare: { value: new THREE.Vector2(S.flare[0], S.flare[1]) }, uFade: { value: new THREE.Vector2(S.reach, S.fade) },
    uHead: { value: new THREE.Vector3(0, S.head.at, S.head.long) }, uWarp: { value: new THREE.Vector2(2, 3) },
  };
  const TUBE_VS = /* glsl */`
    uniform vec2 uSpan, uEnds, uFoot, uFlare, uFade, uWarp;
    uniform vec3 uHead;
    uniform float uT, uRadius, uCap, uTail, uWobble;
    varying vec3 vP;            // round it (0..1), m from her hands, how much of it is there
    varying vec3 vN, vV, vWorldN, vWorldV;
    // how wide it is d m from her hands (times its radius)
    float wideAt(float d) {
      float wide = mix(uFoot.y, 1.0, smoothstep(0.0, uFoot.x, d));
      // its ends: a running front rounds off, a landed one flares; its back end thins once it has left her hands
      float front = uSpan.y - d, back = d - uSpan.x;
      wide *= mix(sqrt(clamp(front / uCap, 0.0, 1.0)), 1.0 + uFlare.x * (1.0 - smoothstep(0.0, uFlare.y, front)), uEnds.x);
      wide *= mix(smoothstep(0.0, uTail, back), 1.0, uEnds.y);
      // the beam's round head on its running front (uHead.x: so much wider; .y, .z: where it is widest and how
      // long, in caps behind the front)
      float hd = (front - uCap * uHead.y) / (uCap * uHead.z);
      wide *= 1.0 + uHead.x * exp(-hd * hd);
      float there = 1.0 - smoothstep(uFade.x - uFade.y, uFade.x, d);        // (nothing met: it thins out to its reach)
      return wide * (0.35 + 0.65 * there);
    }
    void main() {
      // where along it this ring of the tube is: a fifth of them over its foot (uWarp.x m), two fifths over its
      // front (uWarp.y m: the head, the flare), the rest between (a long beam's middle is only water going on)
      float len = uSpan.y - uSpan.x;
      float F = min(uWarp.x, len * 0.3), H = min(uWarp.y, len * 0.5), M = max(0.0, len - F - H), z = position.z;
      float d = z < 0.2 ? uSpan.x + F * z / 0.2 : (z < 0.6 ? uSpan.x + F + M * (z - 0.2) / 0.4 : uSpan.y - H * (1.0 - (z - 0.6) / 0.4));
      float a = atan(position.y, position.x);
      float wide = wideAt(d);
      // (lit as the shape it has: where it swells or rounds off, its side leans and catches the rim)
      float slope = (wideAt(d + 0.03) - wideAt(d - 0.03)) / 0.06 * uRadius;
      wide *= 1.0 + uWobble * sin(d * 1.9 - uT * 17.0 + a * 2.0);
      vec3 p = vec3(position.xy * uRadius * wide, d);
      vP = vec3(a / 6.2831853 + 0.5, d, 1.0 - smoothstep(uFade.x - uFade.y, uFade.x, d));
      vec3 nLocal = normalize(vec3(position.xy, -slope));
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vN = normalize(normalMatrix * nLocal);
      vV = normalize(-mv.xyz);
      vWorldN = normalize(mat3(modelMatrix) * nLocal);
      vWorldV = normalize(cameraPosition - wp.xyz);
      gl_Position = projectionMatrix * mv;
    }`;
  // (the heart writes its depth: the coil's and the foam's far sides are hidden behind it, as they should be)
  const tube = (order, u, fragment, side) => put(tubeGeo, material({
    uniforms: { ...beamU, ...R, uT, ...u }, vertexShader: TUBE_VS, side, depthWrite: side === THREE.FrontSide,
    fragmentShader: NOISE + VFX_NOISE_GLSL + /* glsl */`
      uniform vec3 uR0, uR1, uR2, uR3, uR4, uR5, uR6, uR7;
      uniform float uT, uFlow, uK, uGlow;
      varying vec3 vP, vN, vV, vWorldN, vWorldV;
      void main() {
        float a = vP.x, d = vP.y, flow = d - uT * uFlow;
        float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));          // 0: its middle as seen, 1: its edge
        ${fragment}
        gl_FragColor = c * uK * vP.z;
      }`,
  }), order);
  // the heart: deep translucent marine-ocean liquid core with Voronoi caustics, flowing whitewater streaks, and periwinkle Fresnel sheen
  const heart = tube(6, { uRadius: { value: S.heart[0] }, uFlow: { value: S.heart[1] }, uWobble: { value: 0.03 }, uGlow: { value: S.glow } }, /* glsl */`
        vec2 cA = vec2(cos(a * 6.2831853), sin(a * 6.2831853));
        vec2 fUv = cA * 1.15 + vec2(flow * 0.72, 0.0);
        vec2 q = vec2(vfxFbm3(fUv) - 0.5, vfxFbm3(fUv + vec2(3.7, -2.3)) - 0.5);
        float vor = vfxVoronoi(cA * 1.85 + vec2(flow * 0.95, 0.0) + q * 1.25);
        float fl = vfxFbm3(fUv * 1.45 + q * 1.40);
        vec3 N = normalize(vWorldN + vec3(0.0, 1e-4, 0.0));
        vec3 V = normalize(vWorldV + vec3(0.0, 0.0, 1e-4));
        if (dot(N, V) < 0.0) N = -N;
        vec3 upR = abs(N.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 T = normalize(cross(upR, N));
        vec3 Nf = normalize(N + (T * q.x + cross(N, T) * q.y) * 0.46);
        vec3 L = normalize(vec3(0.42, 0.84, 0.36));
        vec3 H = normalize(L + V);
        float ndl = dot(Nf, L) * 0.5 + 0.5;
        float spec = pow(max(1e-4, dot(Nf, H)), 42.0);
        float fres = pow(max(1e-4, rim), 1.85);
        vec3 col = mix(uR7 * min(uGlow, 1.24), mix(uR5, uR4, 0.45), smoothstep(0.05, 0.40, rim));
        col = mix(col, uR3, smoothstep(0.36, 0.64, rim));
        col = mix(col, mix(uR1, uR2, 0.35 + 0.45 * ndl), smoothstep(0.58, 0.86, rim));
        col = mix(col, mix(uR0, uR1, 0.55), smoothstep(0.84, 1.0, rim));
        float caustic = pow(clamp(vor, 1e-4, 1.0), 2.3) * smoothstep(0.24, 0.74, fl);
        col += mix(uR4, uR5, 0.48) * caustic * 0.60;
        float s = noise(flow * 1.80 + floor(a * 9.0) * 5.3) * (0.58 + 0.42 * sin(a * 56.5));
        col = mix(col, uR7, smoothstep(0.56, 0.78, s + fl * 0.22) * smoothstep(0.28, 0.74, rim) * 0.78);
        col += mix(uR7, uR5, 0.42) * (spec * 0.92 + fres * 0.38);
        vec4 c = vec4(min(col, vec3(1.48)), 1.0);`, THREE.FrontSide);
  // the coil: two carved helical Ocean-Periwinkle liquid strands with Voronoi openings & sunlit meniscus rims
  const coil = tube(7, { uRadius: { value: S.coil[0] }, uFlow: { value: S.coil[1] }, uWobble: { value: 0.06 }, uGlow: { value: 1 } }, /* glsl */`
        float w = fract(a * 2.0 + flow * 0.52 + 0.10 * sin(flow * 0.9));
        vec2 cA = vec2(cos(a * 6.2831853), sin(a * 6.2831853));
        float qv = vfxVoronoi(cA * 3.4 + vec2(flow * 1.35, 0.0));
        float fl = vfxFbm3(cA * 1.8 + vec2(flow * 0.95, 1.9));
        float st = vfxFbm3(cA * 4.6 + vec2(flow * 1.45, -2.3));
        float edge = 0.30 + 0.10 * noise(flow * 1.1 + floor(a * 2.0 + flow * 0.52) * 3.1) + (fl - 0.5) * 0.08;
        float aa = fwidth(w) * 1.5 + 0.005;
        float band = smoothstep(0.0, aa, w) * (1.0 - smoothstep(edge - aa, edge, w));
        float u = w / max(edge, 0.01);
        float coilTear = qv * 0.50 + st * 0.30 + (1.0 - u) * 0.26;
        float cut = smoothstep(0.37, 0.43, coilTear);
        float cRim = smoothstep(0.35, 0.41, coilTear) * (1.0 - smoothstep(0.41, 0.49, coilTear));
        band *= cut;
        vec3 N = normalize(vWorldN + vec3(0.0, 1e-4, 0.0));
        vec3 V = normalize(vWorldV + vec3(0.0, 0.0, 1e-4));
        if (dot(N, V) < 0.0) N = -N;
        vec3 H = normalize(normalize(vec3(0.42, 0.84, 0.36)) + V);
        float spec = pow(max(1e-4, dot(N, H)), 48.0);
        float fres = pow(max(1e-4, rim), 1.85);
        vec3 col = mix(uR4, uR2, smoothstep(0.14, 0.78, u));
        col = mix(col, uR5, clamp(fl * 0.58 + fres * 0.36 + cRim * 0.45, 0.0, 0.80));
        col = mix(uR7, col, smoothstep(0.03, 0.20, u));
        col += uR7 * (spec * 0.85 + cRim * 0.78);
        float al = clamp((band * max(0.72, 1.0 - 0.28 * (1.0 - rim)) + cRim * band * 0.35), 0.0, 0.94);
        vec4 c = vec4(min(col, vec3(1.42)) * al, al);`, THREE.DoubleSide);
  // the foam: three carved counter-wound Ocean-Periwinkle liquid filaments
  const foam = tube(8, { uRadius: { value: S.foam[0] }, uFlow: { value: S.foam[1] }, uWobble: { value: 0.08 }, uGlow: { value: 1 } }, /* glsl */`
        float waveF = sin(flow * 0.82 + floor(a * 3.0) * 2.1 + uT * 1.4) * 0.09 + sin(flow * 1.45 - floor(a * 3.0) * 1.7) * 0.04;
        float w = fract(a * 3.0 - flow * 0.34 + waveF);
        float aa = min(fwidth(w) * 1.5, 0.04) + 0.005;
        float outer = smoothstep(0.0, aa, w) * (1.0 - smoothstep(0.090, 0.090 + aa, w));
        float inner = smoothstep(0.020, 0.020 + aa, w) * (1.0 - smoothstep(0.070, 0.070 + aa, w));
        float seg = smoothstep(0.28, 0.52, noise(flow * 0.52 + floor(a * 3.0 - flow * 0.34) * 7.7));
        float qvF = vfxVoronoi(vec2(cos(a * 6.2831853), sin(a * 6.2831853)) * 3.6 + vec2(flow * 1.15, 0.7));
        float fl = vfxFbm3(vec2(cos(a * 6.2831853), sin(a * 6.2831853)) * 3.0 + vec2(flow * 0.95, 0.0));
        seg *= smoothstep(0.30, 0.40, qvF * 0.56 + fl * 0.44);
        outer *= seg; inner *= seg;
        vec3 col = mix(mix(uR4, uR5, 0.60), mix(uR7, uR5, smoothstep(0.42, 0.92, rim) * 0.45), inner / max(outer, 0.01));
        float al = outer * 0.90;
        vec4 c = vec4(min(col, vec3(1.44)) * al, al);`, THREE.DoubleSide);
  // the aura wisps: soft silky swirling outer luminous water-mist veil around the beam (1 draw active, 0 idle)
  const spikeGeo = new THREE.CylinderGeometry(1, 1, 1, 18, 24, true);
  spikeGeo.rotateX(Math.PI / 2); spikeGeo.translate(0, 0, 0.5);
  const SPIKE_VS = /* glsl */`
    uniform vec2 uSpan, uEnds, uFoot, uFlare, uFade;
    uniform float uT, uRadius, uCap, uTail;
    varying vec3 vP, vN, vV;
    varying float vEdge;
    float wideAt(float d) {
      float wide = mix(uFoot.y * 0.85, 1.0, smoothstep(0.0, uFoot.x * 1.15, d));
      float mane = 1.0 + 0.26 * smoothstep(0.05, 0.55, d) * (1.0 - smoothstep(1.6, 6.2, d));
      float front = uSpan.y - d, back = d - uSpan.x;
      wide *= mane * mix(sqrt(clamp(front / uCap, 0.0, 1.0)), 1.0 + uFlare.x * 0.35 * (1.0 - smoothstep(0.0, uFlare.y, front)), uEnds.x);
      wide *= mix(smoothstep(0.0, uTail, back), 1.0, uEnds.y);
      float there = 1.0 - smoothstep(uFade.x - uFade.y, uFade.x, d);
      return wide * (0.35 + 0.65 * there);
    }
    void main() {
      float len = max(0.01, uSpan.y - uSpan.x);
      float d = uSpan.x + len * position.z;
      float a = atan(position.y, position.x);
      float wide = wideAt(d);
      vec3 p = vec3(position.xy * uRadius * wide, d);
      vP = vec3(a / 6.2831853 + 0.5, d, 1.0 - smoothstep(uFade.x - uFade.y, uFade.x, d));
      vEdge = smoothstep(0.04, 0.36, d - uSpan.x) * smoothstep(0.04, 0.42, uSpan.y - d);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vN = normalize(normalMatrix * normalize(vec3(position.xy, 0.0)));
      vV = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`;
  const spikes = put(spikeGeo, material({
    uniforms: { ...beamU, ...R, uT, uRadius: { value: S.foam[0] * 1.04 }, uFlow: { value: S.foam[1] * 1.15 }, uK: beamU.uK },
    vertexShader: SPIKE_VS,
    side: THREE.DoubleSide,
    depthWrite: false,
    fragmentShader: NOISE + VFX_NOISE_GLSL + /* glsl */`
      uniform vec3 uR3, uR5, uR7;
      uniform float uT, uFlow, uK;
      varying vec3 vP, vN, vV;
      varying float vEdge;
      void main() {
        float a = vP.x, d = vP.y, flow = d - uT * uFlow;
        float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        vec2 cA = vec2(cos(a * 6.2831853), sin(a * 6.2831853));
        vec2 wUv = cA * 2.4 + vec2(flow * 0.36, 0.0);
        vec2 q = vec2(vfxFbm3(wUv) - 0.5, vfxFbm3(wUv + vec2(3.4, -2.1)) - 0.5);
        float wisp = vfxFbm3(wUv * 1.45 + q * 1.35);
        float fine = vfxFbm3(cA * 4.8 + vec2(flow * 0.58, 1.9) - q * 0.95);
        float vor = vfxVoronoi(cA * 3.6 + vec2(flow * 0.54, 0.8) + q * 0.95);
        float vor2 = vfxVoronoi(cA * 5.8 + vec2(flow * 0.72, -1.7) - q * 0.75);
        float tear = vor * 0.48 + vor2 * 0.22 + fine * 0.30;
        float swirlBand = smoothstep(0.28, 0.68, wisp * 0.56 + fine * 0.44 + smoothstep(0.24, 0.86, rim) * 0.16);
        float fluidCut = smoothstep(0.31, 0.38, tear);
        float cRim = smoothstep(0.29, 0.36, tear) * (1.0 - smoothstep(0.36, 0.45, tear));
        float mistMask = swirlBand * fluidCut;
        float streamPhase = fract(a * 2.0 + d * 0.32 - uT * 1.15);
        float streamArc = smoothstep(0.06, 0.16, streamPhase) * (1.0 - smoothstep(0.24, 0.40, streamPhase))
          * smoothstep(0.28, 0.60, wisp) * (1.0 - smoothstep(2.8, 8.2, d)) * fluidCut;
        float comb = max(mistMask * 0.72 + cRim * swirlBand * 0.24, streamArc * 0.84);
        if (comb <= 0.015 || vEdge <= 0.01) discard;
        vec3 col = mix(uR3, uR5, smoothstep(0.28, 0.74, wisp * 0.55 + rim * 0.45 + cRim * 0.35));
        col = mix(col, uR7, clamp(streamArc * 0.72 + smoothstep(0.68, 0.94, fine) * 0.42 + cRim * 0.65, 0.0, 0.92));
        float al = clamp(comb * 0.74, 0.0, 0.78) * vEdge * vP.z * uK;
        gl_FragColor = vec4(min(col, vec3(1.36)) * al, al);
      }`,
  }), 8);
  const tubes = [heart, coil, foam, spikes];

  // ---- a disc for what lies flat: the rings round its foot (across the beam), the flower of foam where it lands
  const disc = new THREE.PlaneGeometry(2, 2);
  const ringsU = { ...R, uT, uK: { value: 0 }, uEvery: { value: S.rings.every } };
  const rings = put(disc, material({
    uniforms: ringsU,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform vec3 uR4, uR5, uR7;
      uniform float uT, uK, uEvery;
      varying vec2 vP;
      float ring(float r, float u) {                                       // one ring, u 0..1 of its life: it opens and thins
        float at = 0.22 + 0.74 * (1.0 - (1.0 - u) * (1.0 - u)), wide = 0.055 * (1.0 - u) + 0.008;
        return (1.0 - smoothstep(wide * 0.5, wide, abs(r - at))) * (1.0 - smoothstep(0.55, 1.0, u)) * smoothstep(0.0, 0.08, u);
      }
      void main() {
        float r = length(vP), t = uT / uEvery;
        float k = max(ring(r, fract(t)), ring(r, fract(t + 0.5)));
        vec3 col = mix(uR4, mix(uR5, uR7, smoothstep(0.24, 0.78, k)), smoothstep(0.06, 0.48, k));
        gl_FragColor = vec4(col * k, k) * uK;
      }`,
  }), 9);
  const bloomU = { ...R, uT, uK: { value: 0 } };
  const bloom = put(disc, material({
    uniforms: bloomU,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: NOISE + VFX_NOISE_GLSL + /* glsl */`
      uniform vec3 uR3, uR5, uR6, uR7;
      uniform float uT, uK;
      varying vec2 vP;
      void main() {
        float r = length(vP), a = atan(vP.y, vP.x);
        vec2 dir = vec2(cos(a), sin(a));
        vec2 fUv = dir * 2.6 - vec2(r * 2.4 - uT * 3.0, 0.0);
        float fl = vfxFbm3(fUv);
        float vor = vfxVoronoi(dir * 3.8 - vec2(r * 3.2 - uT * 3.2, 1.7));
        float spA = pow(max(1e-4, 0.5 + 0.5 * sin(a * 6.0 + uT * 2.2 + fl * 1.8)), 1.75);
        float spB = pow(max(1e-4, 0.5 + 0.5 * cos(a * 11.0 - uT * 1.8 + fl * 1.4)), 2.0);
        float reach = clamp(0.22 + 0.40 * spA + 0.22 * spB + (fl - 0.5) * 0.14, 0.16, 0.88);
        float tip = reach - r;
        if (tip <= 0.0) discard;
        float holeField = (1.0 - vor) * 0.54 + fl * 0.46 + (1.0 - smoothstep(0.14, 0.64, r)) * 0.48;
        float petal = smoothstep(0.0, 0.14, tip) * smoothstep(0.16, 0.38, holeField);
        vec3 col = mix(uR7, mix(uR6, uR5, 0.45), smoothstep(0.12, 0.46, r));
        col = mix(col, uR3, smoothstep(0.36, 0.80, r));
        col = mix(col, uR7, (1.0 - smoothstep(0.02, 0.14, tip)) * 0.75);
        float al = clamp(petal * 0.82 * (1.0 - smoothstep(0.72, 0.96, r)), 0.0, 0.88);
        gl_FragColor = vec4(min(col, vec3(1.40)) * al, al) * uK;
      }`,
  }), 5);

  // ---- the water at her hands: swirling f000.png luminous ocean-periwinkle fluid vortex orb
  const orbU = { ...R, uT, uSize: { value: 0 }, uK: { value: 0 }, uSpin: { value: 0 }, uGlow: { value: S.glow } };
  const orb = put(disc, material({
    uniforms: orbU,
    vertexShader: /* glsl */`
      uniform float uSize;
      varying vec2 vP;
      void main() {
        vP = position.xy;
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mv.xy += position.xy * uSize * 2.1;                                // (generous margin so outer fluid wisps never clip)
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: VFX_NOISE_GLSL + /* glsl */`
      uniform vec3 uR1, uR2, uR4, uR5, uR6, uR7;
      uniform float uT, uK, uSpin, uGlow;
      varying vec2 vP;
      void main() {
        vec2 p = vP * 2.1;
        float r = length(p), a = atan(p.y, p.x);
        float rim = 1.0 + 0.018 * sin(a * 5.0 + uSpin * 3.0) + 0.012 * sin(a * 8.0 - uSpin * 4.5);
        float aa = fwidth(r) * 1.2 + 0.012;
        float body = 1.0 - smoothstep(rim - aa * 2.0, rim + aa * 2.0, r);
        float rr = r / rim;
        vec2 cUv = vec2(cos(a - rr * 1.6 - uSpin * 1.5), sin(a - rr * 1.6 - uSpin * 1.5)) * (1.2 + rr * 1.5);
        float fl = vfxFbm3(cUv);
        float vor = vfxVoronoi(cUv * 1.45);
        float centerGlint = exp(-dot(p * vec2(1.1, 4.4), p * vec2(1.1, 4.4)) * 12.0) + exp(-r * r * 14.0) * 0.55;
        vec3 col = mix(uR2, uR1, smoothstep(0.18, 0.62, rr) * 0.65);
        col += uR4 * pow(clamp(vor, 1e-4, 1.0), 2.1) * 0.52 * (1.0 - smoothstep(0.75, 1.05, rr));
        float armA = 0.5 + 0.5 * sin(a * 3.0 + rr * 5.2 - uSpin * 7.0 + fl * 1.6);
        col = mix(col, uR4, smoothstep(0.35, 0.72, armA) * smoothstep(0.24, 0.85, rr) * 0.68);
        col = mix(col, uR5, smoothstep(0.55, 0.88, armA + fl * 0.24) * smoothstep(0.32, 0.96, rr) * 0.85);
        float ring = exp(-pow((rr - 0.88) * 24.0, 2.0));
        float ovalGlint = pow(max(1e-4, 0.5 + 0.5 * cos(a * 4.0 - uSpin * 2.8)), 10.0) * exp(-pow((rr - 0.88) * 16.0, 2.0));
        col = mix(col, uR7 * min(uGlow, 1.32), clamp(ring * 0.76 + ovalGlint * 0.92, 0.0, 1.0));
        col += uR7 * min(uGlow, 1.28) * centerGlint * 0.88;
        float bodyAl = mix(0.68, 0.90, clamp(rr * 0.65 + ring * 0.5, 0.0, 1.0)) * body;
        // Soft swirling outer azure-periwinkle fluid wisps matching f000.png
        float past = clamp((r - rim) / 1.05, 0.0, 1.0);
        float outerEnv = (1.0 - smoothstep(0.10, 0.98, past)) * smoothstep(0.28, 0.72, fl * 0.68 + armA * 0.36);
        float wispAl = (1.0 - body) * outerEnv * 0.62;
        vec3 outerCol = mix(uR4, uR5, smoothstep(0.25, 0.75, armA + fl * 0.25));
        outerCol = mix(outerCol, uR6, smoothstep(0.62, 0.92, fl) * 0.55);
        float totalAl = clamp(bodyAl + wispAl, 0.0, 0.96);
        vec3 pre = col * bodyAl + outerCol * wispAl;
        gl_FragColor = vec4(min(pre, vec3(1.42)), totalAl) * uK;
      }`,
  }), 10);

  // ---- SHEET: the water thrown out round its foot as a big one opens (8 Dec 2026, from her reference of a shock ring
  // round a thing let fly, "จังหวะเราปล่อยคลื่นน้ำ ควรมีเอฟเฟคแนวๆ นี้ไหม … สวยมาก", then "ทำค่ะ" to: a ring that opens
  // fast and is gone in about 0.3 s, thin enough to keep the target in view, a second wider and paler after it, drops
  // flung out sideways for the reference's speed lines; once as it opens, left in the air where it was let go, not
  // carried round as she turns it). What it is: the water let go all at once is pushed aside by the jet behind it and
  // thrown out round it as a sheet across the way it goes. Spreading, the sheet thins: its trailing edge goes out after
  // its rim, until there is only the rim, torn into pieces that end round; its rim is thicker (as a spreading sheet's
  // is) and catches the light: the white leading edge, the deep trailing one of the beam's coil. It leans a little on
  // its way, sinks a little, and is carried on with the beam. Drops are thrown off its rim as it tears.
  // One ring of a flat disc (a stream's colours, its ramp), bent on its way by its vertex shader; two draws while two
  // live. Never a ring of light: no glow round it, under the bloom; it goes by tearing, never by fading as a whole.
  const sheetGeo = new THREE.RingGeometry(0.3, 1, 72, 3);
  const SHEET_VS = /* glsl */`
    uniform float uLean;
    varying vec2 vP;            // how far out (of its radius), the way round it (rad)
    varying float vY, vUp;      // the world's height there; how much the way out from its middle points up
    varying vec3 vWorldN, vWorldV;
    void main() {
      float r = length(position.xy);
      vec4 w = modelMatrix * vec4(position.xy, uLean * r * r, 1.0);
      vP = vec2(r, atan(position.y, position.x));
      vY = w.y;
      vUp = normalize(mat3(modelMatrix) * vec3(position.xy, 0.0)).y;
      vWorldN = normalize(mat3(modelMatrix) * vec3(-position.xy * (uLean * 1.35), 1.0));
      vWorldV = normalize(cameraPosition - w.xyz);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const SHEET_FS = VFX_NOISE_GLSL + /* glsl */`
    uniform vec3 uR0, uR1, uR2, uR3, uR4, uR5, uR6, uR7;
    uniform float uK, uAge, uSeed, uGround, uInner, uPale;
    varying vec2 vP;
    varying float vY, vUp;
    varying vec3 vWorldN, vWorldV;
    void main() {
      float r = vP.x, a = vP.y, age = uAge;
      // round it: its rim and trailing edge wander a little (whole waves round it, so there is no seam)
      float wob = 0.030 * sin(a * 2.0 + uSeed * 6.3) + 0.018 * sin(a * 5.0 - uSeed * 3.1);
      float rim = 0.975 + wob * 0.5;
      // its trailing edge goes out after its rim as it spreads, never inside the water at her hands
      float back = max(uInner, mix(0.72 + 0.12 * uPale, rim, smoothstep(0.08, 1.0, age))) + wob;
      float aa = fwidth(r) * 1.4 + 0.003;
      float s = clamp((r - back) / max(rim - back, 0.004), 0.0, 1.0);        // 0: its trailing edge .. 1: its rim
      float on = smoothstep(back - aa, back + aa, r) * (1.0 - smoothstep(rim - aa, rim + aa, r));
      // torn round it as it thins: gaps open wider the older it is; each piece thins to its ends (round, not cut)
      float n = 0.5 + 0.22 * sin(a * 3.0 + uSeed * 9.7) + 0.16 * sin(a * 7.0 - uSeed * 4.3) + 0.12 * sin(a * 13.0 + uSeed * 2.9);
      float mid = s * 2.0 - 1.0;
      float tear = mix(-0.25, 1.05, smoothstep(0.30 - 0.15 * uPale, 1.0, age));
      float keep = n - 0.22 * mid * mid - tear;
      float ka = fwidth(keep) * 1.2 + 0.002;
      on *= smoothstep(-ka, ka, keep);
      // Houdini Masked liquid curl + Voronoi foam perforation on the trailing skirt
      vec2 dir = vec2(cos(a), sin(a));
      vec2 fUv = dir * 2.4 + vec2(r * 3.2 - age * 2.4, uSeed * 7.1);
      float fl = vfxFbm3(fUv);
      float vor = vfxVoronoi(dir * 3.5 + vec2(r * 3.8 - age * 2.8, uSeed * 4.3));
      float perfField = (1.0 - vor) * 0.54 + fl * 0.46 + smoothstep(0.35, 0.85, s) * 0.52;
      float perf = smoothstep(0.12, 0.36, perfField);
      on *= perf;
      // near the ground it thins away (thrown down, it would be on the ground: it does not stand in it)
      on *= smoothstep(uGround + 0.04, uGround + 0.40, vY);
      // Translucent marine-ocean body, luminous azure + periwinkle fluid curl, crisp pearlescent white rim + wet glint
      float sa = fwidth(s) * 1.2 + 0.01;
      float lit = 0.5 + 0.5 * vUp;
      vec3 N = normalize(vWorldN + vec3(0.0, 1e-4, 0.0));
      vec3 V = normalize(vWorldV + vec3(0.0, 0.0, 1e-4));
      if (dot(N, V) < 0.0) N = -N;
      vec3 H = normalize(normalize(vec3(0.42, 0.84, 0.36)) + V);
      float spec = pow(max(1e-4, dot(N, H)), 48.0);
      vec3 col = mix(uR1, uR2, smoothstep(0.06 - sa, 0.28 + sa, s));
      col = mix(col, uR4, smoothstep(0.32 - sa, 0.58 + sa, s));
      col = mix(col, uR5, smoothstep(0.34, 0.72, fl) * 0.48 * (1.0 - uPale * 0.4));
      col = mix(col, mix(uR6, min(uR7, vec3(1.06)), lit), smoothstep(0.66 - sa, 0.80 + sa, s) * (1.0 - 0.45 * uPale));
      col += mix(uR5, vec3(0.98, 1.00, 1.06), 0.55) * spec * (1.0 - 0.5 * uPale) * 0.56;
      col = min(col, vec3(1.18));
      float al = on * mix(0.62, 0.96, smoothstep(0.24, 0.72, s)) * mix(1.0, 0.58, uPale) * (1.0 - smoothstep(0.93, 1.0, age));
      gl_FragColor = vec4(col * al, al) * uK;
    }`;
  const sheets = [0, 1].map((pale) => {
    const u = { ...R, uK: { value: 1 }, uAge: { value: 0 }, uSeed: { value: 0 }, uGround: { value: -99 }, uInner: { value: 0.3 },
      uPale: { value: pale }, uLean: { value: 0.16 } };
    const mesh = put(sheetGeo, material({ uniforms: u, vertexShader: SHEET_VS, fragmentShader: SHEET_FS }), 9);
    return { mesh, u, age: 9, life: 0, after: 0, from: 0, to: 0, on: 0, sag: 0, x: 0, y: 0, z: 0, dir: new THREE.Vector3() };
  });
  let sheetDrops = 0;
  // let one go: `pale` 0 the sheet, 1 the second; `at` its middle, `way` the way the beam goes (unit)
  function sheetOut(pale, at, way) {
    const E = pale ? S.sheet.echo : S.sheet, sh = sheets[pale];
    sh.age = -(E.after || 0); sh.life = E.life;
    sh.from = E.from * Math.sqrt(size); sh.to = E.to * size; sh.on = E.on * Math.sqrt(size); sh.sag = E.sag;
    sh.x = at.x; sh.y = at.y; sh.z = at.z; sh.dir.copy(way);
    sh.u.uSeed.value = Math.random() * 10;
    sh.u.uGround.value = heightAt(at.x, at.z);
    sh.mesh.quaternion.setFromUnitVectors(_z, way);
    sh.mesh.visible = false;
  }
  // where it is now: its radius (m), and its rim's speed out (m/s)
  const sheetRadius = (sh, u) => sh.from + (sh.to - sh.from) * (1 - Math.pow(2, -10 * clamp(u, 0, 1)));
  function sheetsStep(dt) {
    for (const sh of sheets) {
      if (sh.age >= sh.life) continue;
      sh.age += dt;
      if (sh.age < 0) continue;
      if (sh.age >= sh.life) { sh.mesh.visible = false; continue; }
      const u = sh.age / sh.life, rad = sheetRadius(sh, u), go = sh.on * (1 - Math.pow(1 - u, 3));
      sh.mesh.visible = true;
      sh.mesh.position.set(sh.x + sh.dir.x * go, sh.y + sh.dir.y * go - sh.sag * u * u, sh.z + sh.dir.z * go);
      sh.mesh.scale.setScalar(rad);
      sh.u.uAge.value = u;
      sh.u.uInner.value = Math.min(0.9, S.sheet.inner * orbHeld / rad);
      sh.u.uK.value = 1;
      // drops thrown off its rim as it tears, out at its rim's speed and on with the beam a little (the first sheet's)
      if (sh === sheets[0] && u > 0.08 && u < 0.6) {
        sheetDrops += S.sheet.drops * Math.sqrt(fury) * dt / (0.52 * sh.life);
        const big = Math.sqrt(size), speedOut = (sheetRadius(sh, Math.min(1, u + 0.02)) - rad) / (0.02 * sh.life);
        _q.setFromUnitVectors(_z, sh.dir);
        while (sheetDrops >= 1) {
          sheetDrops -= 1;
          const ang = Math.random() * Math.PI * 2;
          _a.set(Math.cos(ang), Math.sin(ang), 0).applyQuaternion(_q);
          const rr = rad * (0.9 + 0.08 * Math.random()), out = speedOut * (0.75 + 0.5 * Math.random()) + 2.5 + 3 * Math.random();
          const onward = 0.5 + 2.5 * Math.random();
          drop(sh.mesh.position.x + _a.x * rr, sh.mesh.position.y + _a.y * rr, sh.mesh.position.z + _a.z * rr,
            _a.x * out + sh.dir.x * onward, _a.y * out + sh.dir.y * onward + 0.6, _a.z * out + sh.dir.z * onward,
            (0.03 + 0.045 * Math.random()) * big, 0.22 + 0.22 * Math.random());
        }
      }
    }
  }

  // ---- its drops: one instanced square, glossy translucent water droplets thrown and falling along their way
  const DM = S.drops.most;
  const dropGeo = new THREE.InstancedBufferGeometry();
  dropGeo.setAttribute('position', disc.getAttribute('position'));
  dropGeo.setIndex(disc.getIndex());
  const dA = new Float32Array(DM * 4), dB = new Float32Array(DM * 4);      // from (xyz), born (s); thrown (xyz), life (s)
  const dC = new Float32Array(DM);                                         // its size (m)
  for (let i = 0; i < DM; i++) dA[i * 4 + 3] = -99;
  const dAttrA = new THREE.InstancedBufferAttribute(dA, 4).setUsage(THREE.DynamicDrawUsage);
  const dAttrB = new THREE.InstancedBufferAttribute(dB, 4).setUsage(THREE.DynamicDrawUsage);
  const dAttrC = new THREE.InstancedBufferAttribute(dC, 1).setUsage(THREE.DynamicDrawUsage);
  dropGeo.setAttribute('iA', dAttrA); dropGeo.setAttribute('iB', dAttrB); dropGeo.setAttribute('iC', dAttrC);
  dropGeo.instanceCount = DM;
  const drops = put(dropGeo, material({
    uniforms: { uT, uFall: { value: S.drops.fall }, uR1: R.uR1, uR2: R.uR2, uR4: R.uR4, uR5: R.uR5, uR7: R.uR7 },
    vertexShader: /* glsl */`
      attribute vec4 iA, iB;
      attribute float iC;
      uniform float uT, uFall;
      varying vec2 vP;
      varying float vK;
      varying float vStretch;
      varying float vSeed;
      void main() {
        float t = uT - iA.w, u = t / max(iB.w, 0.001);
        float on = step(0.0, t) * step(u, 1.0);
        vec3 vel = iB.xyz + vec3(0.0, -uFall * t, 0.0);
        vec3 at = iA.xyz + iB.xyz * t + vec3(0.0, -0.5 * uFall * t * t, 0.0);
        vec4 mv = viewMatrix * vec4(at, 1.0);
        vec3 way = (viewMatrix * vec4(vel, 0.0)).xyz;
        float sp = length(way.xy);
        vec2 d = sp > 0.001 ? way.xy / sp : vec2(0.0, 1.0);
        float size = iC * (1.0 - 0.52 * u) * on;
        float longer = 1.0 + min(sp * 0.17, 3.4);
        mv.xy += (d * position.y * longer + vec2(-d.y, d.x) * position.x) * size;
        vP = position.xy;
        vK = on * (1.0 - smoothstep(0.62, 1.0, u));
        vStretch = clamp((longer - 1.0) / 3.4, 0.0, 1.0);
        vSeed = fract(iA.w * 7.31 + iC * 31.7);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uR1, uR2, uR4, uR5, uR7;
      varying vec2 vP;
      varying float vK;
      varying float vStretch;
      varying float vSeed;
      void main() {
        float pyPinch = (vP.y + 0.24) * 2.8;
        float pinch = 1.0 + vStretch * 0.78 * exp(-pyPinch * pyPinch);
        float rHead = length(vec2(vP.x * (1.0 + 0.48 * (1.0 - vP.y)) * pinch, (vP.y - 0.10) * 1.08));
        float bodyHead = 1.0 - smoothstep(0.58, 0.76, rHead);

        float satMask = smoothstep(0.22, 0.62, vStretch);
        vec2 satUv = vec2(vP.x * 2.35 + sin(vSeed * 19.0) * 0.12, (vP.y + 0.62) * 3.10);
        float rSat = length(satUv);
        float satGuard = 1.0 - smoothstep(0.84, 0.96, max(abs(vP.x), abs(vP.y)));
        float bodySat = (1.0 - smoothstep(0.54, 0.80, rSat)) * satMask * satGuard;

        float alpha = max(bodyHead, bodySat * 0.92);
        float rEff = bodySat > bodyHead ? rSat : rHead;
        float glowHalo = (1.0 - smoothstep(0.58, 0.94, rHead)) * (1.0 - bodyHead) * 0.34;
        if (alpha <= 0.006 && glowHalo <= 0.004) discard;

        vec2 nxy = clamp(vec2(vP.x * 1.22, (vP.y - 0.14) * 1.22), -0.92, 0.92);
        float nz = sqrt(max(0.05, 1.0 - dot(nxy, nxy)));
        vec3 N = normalize(vec3(nxy, nz));
        vec3 H = normalize(normalize(vec3(-0.42, 0.68, 0.60)) + vec3(0.0, 0.0, 1.0));
        float spec = pow(max(1e-4, dot(N, H)), 26.0);
        float fresnel = pow(max(1e-4, clamp(1.0 - nz, 0.0, 1.0)), 2.3);
        vec2 scatP = vP - vec2(0.18, -0.22);
        float caustic = exp(-dot(scatP, scatP) * 5.2) * 0.45;

        vec3 col = mix(uR7 * 0.82, uR4, smoothstep(0.10, 0.44, rEff));
        col = mix(col, mix(uR1, uR2, 0.5), smoothstep(0.46, 0.80, rEff) * 0.34);
        col += mix(uR4, uR5, 0.48) * caustic * bodyHead;
        col = mix(col, uR5 * 1.12, clamp(fresnel * 0.72, 0.0, 0.78));
        col += uR7 * (1.12 * spec * (0.78 + 0.38 * bodyHead));

        vec4 c = vec4(min(col * alpha + uR5 * glowHalo, vec3(1.42)), alpha);
        gl_FragColor = c * vK;
      }`,
  }), 11);
  let dropAt = 0, dropsUntil = -1;
  function drop(x, y, z, vx, vy, vz, size, life) {
    const i = dropAt; dropAt = (dropAt + 1) % DM;
    dA[i * 4] = x; dA[i * 4 + 1] = y; dA[i * 4 + 2] = z; dA[i * 4 + 3] = uT.value;
    dB[i * 4] = vx; dB[i * 4 + 1] = vy; dB[i * 4 + 2] = vz; dB[i * 4 + 3] = life;
    dC[i] = size;
    dAttrA.needsUpdate = dAttrB.needsUpdate = dAttrC.needsUpdate = true;
    dropsUntil = Math.max(dropsUntil, uT.value + life);
  }

  // ---- the splashes where it lands: smooth translucent marine-azure & periwinkle liquid impact splashes (billboard quads)
  const splashes = [];
  for (let i = 0; i < 4; i++) {
    const u = {
      ...R,
      uAge: { value: 0 }, uSeed: { value: 0 }, uScale: { value: 1 }, uMirror: { value: 1 }, uNear: { value: 0 }, uK: { value: 1 },
    };
    const mesh = put(disc, material({
      uniforms: u,
      vertexShader: /* glsl */`
        uniform float uAge, uScale, uMirror, uNear;
        varying vec2 vP;
        void main() {
          vP = position.xy;
          float grow = 0.52 + 0.56 * sqrt(clamp(uAge * 1.35, 0.0, 1.0));
          vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          mv.xy += vec2(position.x * uMirror, position.y) * (uScale * grow);
          mv.z += uNear;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: VFX_NOISE_GLSL + VFX_DISSOLVE_GLSL + /* glsl */`
        uniform vec3 uR1, uR2, uR4, uR5, uR7;
        uniform float uAge, uSeed, uK;
        varying vec2 vP;
        void main() {
          float r = length(vP);
          if (r >= 0.96) discard;
          float a = atan(vP.y, vP.x);
          vec2 dir = vec2(cos(a), sin(a));
          vec2 fUv = dir * 2.1 + vec2(r * 3.0 - uAge * 3.8, uSeed * 11.7);
          vec2 q = vec2(vfxFbm3(fUv) - 0.5, vfxFbm3(fUv + vec2(3.7, -2.3)) - 0.5);
          float fl = vfxFbm3(fUv * 1.35 + q * 1.3);
          float vor = vfxVoronoi(dir * 3.1 + vec2(r * 3.6 - uAge * 3.2, uSeed * 7.3) + q * 1.2);

          // Organic swirling fluid tongues outward from splash throat (zero quad-edge clipping)
          float finA = pow(max(1e-4, 0.5 + 0.5 * sin(a * 6.0 + uSeed * 19.3 + fl * 2.0)), 1.85);
          float finB = pow(max(1e-4, 0.5 + 0.5 * cos(a * 11.0 - uSeed * 13.7 + fl * 1.5)), 2.10);
          float reach = clamp(0.28 + 0.28 * finA + 0.18 * finB + (fl - 0.5) * 0.12, 0.18, 0.78);
          float tipDist = reach - r;
          if (tipDist <= 0.0) discard;

          float shapeMask = smoothstep(0.02, 0.16, r) * smoothstep(0.0, 0.16, tipDist) * (1.0 - smoothstep(0.72, 0.86, r));
          float dissolveU = smoothstep(0.18, 0.96, uAge);
          float eNoise = clamp(fl * 0.48 + (1.0 - vor) * 0.52, 0.0, 1.0);
          float eroded = vfxDirErode(shapeMask, clamp(r / reach, 0.0, 1.0), eNoise, dissolveU, 0.48, 0.86);
          float perf = (1.0 - vor) * 0.58 + fl * 0.42 - dissolveU * 0.68 + smoothstep(0.45, 0.88, shapeMask) * 0.48;
          float perfMask = smoothstep(0.06, 0.22, perf);
          if (eroded <= 0.008 || perfMask <= 0.008) discard;

          float tearRim = vfxDirErodeSeam(shapeMask, clamp(r / reach, 0.0, 1.0), eNoise, dissolveU, 0.48, 0.86);
          float tipFoam = (1.0 - smoothstep(0.01, 0.12, tipDist)) * smoothstep(0.20, 0.62, fl + 0.28);
          float foamMask = clamp(max(tipFoam, max(tearRim, (1.0 - smoothstep(0.08, 0.18, perf)) * 0.75)), 0.0, 1.0);
          float foamCel = smoothstep(0.28, 0.60, foamMask);

          vec3 col = mix(uR2, uR4, clamp(0.25 + fl * 0.55 + (1.0 - r) * 0.25, 0.0, 1.0));
          col += mix(uR4, uR5, 0.52) * pow(clamp(vor, 1e-4, 1.0), 2.3) * 0.62;
          col = mix(col, mix(uR5, uR7, 0.68), foamCel * 0.90);
          float spec = pow(max(1e-4, dot(normalize(vec2(q.x, q.y) * 0.6 + dir * 0.4), normalize(vec2(0.45, 0.85)))), 14.0);
          col += uR7 * spec * 0.58;

          float al = clamp(max(0.54, foamCel * 0.92) * shapeMask * eroded * perfMask, 0.0, 0.92) * uK;
          gl_FragColor = vec4(min(col * al, vec3(1.38)), al);
        }`,
    }), 12);
    splashes.push({ mesh, u, age: 9, life: 0 });
  }
  let splashAt = 0;
  function splash(p, reach) {
    const s = splashes[splashAt]; splashAt = (splashAt + 1) % splashes.length;
    s.mesh.position.copy(p); s.mesh.visible = true;
    s.age = 0; s.life = S.land.life;
    s.u.uAge.value = 0; s.u.uSeed.value = Math.random(); s.u.uK.value = 1;
    s.u.uScale.value = reach; s.u.uMirror.value = Math.random() < 0.5 ? -1 : 1; s.u.uNear.value = S.land.near;
  }

  // ---- the beam: where it is
  const noz = new THREE.Vector3(), aim = new THREE.Vector3(0, 0, 1);
  const landing = { on: false, point: new THREE.Vector3(), normal: new THREE.Vector3(0, 1, 0) };
  let spraying = false, asked = false, live = false;       // (live: some of it is in the air, held or let go)
  let front = 0, back = 0, far = 0, hit = null;            // m from her hands: its front, its back end, where its way ends; what is there
  let orbK = 0, orbSize = 0, orbAsked = false, tell = 0, splashIn = 0, shed = 0, landDrops = 0, first = true, ringK = 0, bloomK = 0;
  // this spraying's: so many times as thick, its ends' speed, its head (so much wider) and how much of it is left, how
  // far it goes, the water at her hands while it does
  let size = 1, speed = S.speed, headK = 0, headNow = 0, reachM = S.reach, orbHeld = S.orb.held;
  let fury = 1, struck, foot = 0;                          // so many times as much spray; what it is on; its foot's spray, owed
  const orbAt = new THREE.Vector3();
  const _a = new THREE.Vector3(), _n = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1), _q = new THREE.Quaternion();
  const _r = new THREE.Vector3(), _u = new THREE.Vector3();

  function gather(at, k, big = 1) {
    orbAt.copy(at); orbAsked = true;
    orbSize = (S.orb.charge[0] + (S.orb.charge[1] - S.orb.charge[0]) * smooth(0, 1, k)) * big * (1 - S.orb.pinch[1] * smooth(S.orb.pinch[0], 1, k));
  }
  function spray(at, dir, o = null) {
    noz.copy(at); aim.copy(dir).normalize();
    if (!spraying) {
      spraying = true; live = true; front = 0; back = 0; first = true; tell = 0; splashIn = 0;
      size = o?.size ?? 1; speed = o?.speed ?? S.speed; headK = headNow = o?.head ?? 0; reachM = o?.reach ?? S.reach;
      orbHeld = o?.orb ?? S.orb.held * size;
      fury = o?.spray ?? 1; struck = undefined; foot = 0;
      // a big one opening: spray flung out round her hands at once (the water let go pushes it aside)
      if (size > 1.2) {
        across();
        const n = Math.round(S.drops.open * Math.sqrt(size) * fury);
        for (let i = 0; i < n; i++) tear(0.15 * size, 3.5 + 5.5 * Math.random(), 3 + 7 * Math.random(), 0.035 + 0.05 * Math.random(), 0.26 + 0.24 * Math.random());
        // and the sheet thrown out round its foot, a second after it (SHEET), left in the air where it was let go
        _a.copy(noz).addScaledVector(aim, S.sheet.ahead * size);
        sheetOut(0, _a, aim); sheetOut(1, _a, aim);
      }
    }
    asked = true;
    orbAt.copy(at); orbAsked = true; orbSize = orbHeld;
  }
  function stop() { spraying = false; }

  // where the way from a to b first meets something: the ground, a solid, a wall. -> null, or { t, solid } with _n its normal
  function meets(ax, ay, az, bx, by, bz) {
    let best = null;
    const wide = S.foam[0] * size, lift = wide * S.touch.ground, grow = wide * S.touch.solid;
    const gb = heightAt(bx, bz) + lift;
    if (by <= gb) {
      const ga = heightAt(ax, az) + lift, da = ay - ga, db = by - gb;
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
      wall(ax, bx, B.minX + grow, -1, 1, 0); wall(ax, bx, B.maxX - grow, 1, -1, 0);
      wall(az, bz, B.minZ + grow, -1, 0, 1); wall(az, bz, B.maxZ - grow, 1, 0, -1);
    }
    for (const d of solids()) {
      // a standing post: where the way crosses its circle, as seen from above, under its top
      const px = ax - d.pos.x, pz = az - d.pos.z, dx = bx - ax, dz = bz - az;
      const r = d.radius + grow;
      const A = dx * dx + dz * dz, Bq = 2 * (px * dx + pz * dz), C = px * px + pz * pz - r * r;
      if (A < 1e-9) continue;
      const disc_ = Bq * Bq - 4 * A * C;
      if (disc_ < 0) continue;
      const t = C <= 0 ? 0 : (-Bq - Math.sqrt(disc_)) / (2 * A);
      if (t < 0 || t > 1) continue;
      const y = ay + (by - ay) * t;
      if (y < d.pos.y - grow || y > d.pos.y + d.height + grow) continue;
      if (!best || t < best.t) {
        best = { t, solid: d };
        _n.set(px + dx * t, 0, pz + dz * t);
        if (_n.lengthSq() < 1e-8) _n.set(-dx, 0, -dz);
        _n.normalize();
      }
    }
    return best;
  }
  // its way tried from her hands on, a step at a time: how far it goes, and what is there
  function reach() {
    let d = 0;
    while (d < reachM) {
      const e = Math.min(reachM, d + S.step);
      const m = meets(noz.x + aim.x * d, noz.y + aim.y * d, noz.z + aim.z * d, noz.x + aim.x * e, noz.y + aim.y * e, noz.z + aim.z * e);
      if (m) { far = d + (e - d) * m.t; hit = m; landing.normal.copy(_n); return; }
      d = e;
    }
    far = reachM; hit = null;
  }

  // ---- its spray, thrown as the water would be (8 Dec 2026: "มันคือการยิง กรวยน้ำมันคือการตก ช่วยคำนึงหลักฟิสิกส์":
  // water that is shot does not rise in a crown where it strikes: that is what falling water does).
  // Off what it struck: a jet on a surface spreads over that surface from where it struck: all the way round when it
  // struck head-on, a fan on the way it was going when it struck aslant; a little of it comes straight back; and off a
  // standing thing (thinner than a beam) much of it goes on past. count of them, `power` times as fast, so much of
  // them (`chunks`) big slow ones
  const _su = new THREE.Vector3(), _sv = new THREE.Vector3();
  function spatter(p, n, count, power, chunks) {
    const big = Math.sqrt(size), along = aim.dot(n);
    _su.copy(aim).addScaledVector(n, -along);                               // (the way it was going, along the surface)
    const slant = Math.min(1, _su.length());                                // (0: head-on, 1: grazing)
    if (slant < 1e-3) { _su.set(-n.z, 0, n.x); if (_su.lengthSq() < 1e-6) _su.set(1, 0, 0); }
    _su.normalize(); _sv.crossVectors(n, _su).normalize();
    const past = hit && hit.solid ? 1 : 0, wide = S.heart[0] * size;
    for (let i = 0; i < count; i++) {
      const th = (Math.random() * 2 - 1) * Math.PI * (1 - 0.72 * slant);
      const c = Math.cos(th), sn = Math.sin(th), chunk = Math.random() < chunks;
      const sp = (chunk ? 2.5 + 4.5 * Math.random() : 4 + 9 * Math.random()) * big * power;
      const back = (0.4 + 2.8 * Math.random()) * big;
      const on = past && Math.random() < 0.6 ? 4 + 8 * Math.random() : 0;
      const r = wide * Math.sqrt(Math.random()), ph = Math.random() * Math.PI * 2, rc = Math.cos(ph) * r, rs = Math.sin(ph) * r;
      drop(p.x + n.x * 0.06 + _su.x * rc + _sv.x * rs, p.y + n.y * 0.06 + _su.y * rc + _sv.y * rs, p.z + n.z * 0.06 + _su.z * rc + _sv.z * rs,
        (_su.x * c + _sv.x * sn) * sp + n.x * back + aim.x * on, (_su.y * c + _sv.y * sn) * sp + n.y * back + aim.y * on, (_su.z * c + _sv.z * sn) * sp + n.z * back + aim.z * on,
        (chunk ? 0.085 + 0.075 * Math.random() : 0.035 + 0.055 * Math.random()) * big, (chunk ? 0.46 : 0.30) + Math.random() * 0.38);
    }
  }
  // Off the beam itself, `d` m from her hands: torn off its side, flung on its way (slower than it: left behind),
  // outward, and round it with its coil. out: m/s outward
  function tear(d, out, on, sizeK, life) {
    const a = Math.random() * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), big = Math.sqrt(size);
    const ox = _r.x * ca + _u.x * sa, oy = _r.y * ca + _u.y * sa, oz = _r.z * ca + _u.z * sa;      // out from its middle
    const tx = _u.x * ca - _r.x * sa, ty = _u.y * ca - _r.y * sa, tz = _u.z * ca - _r.z * sa;      // round it
    const side = S.coil[0] * size * 0.95, round = 2.0 * big;
    drop(noz.x + aim.x * d + ox * side, noz.y + aim.y * d + oy * side, noz.z + aim.z * d + oz * side,
      aim.x * on + ox * out + tx * round, aim.y * on + oy * out + ty * round + 0.5 + Math.random() * 1.2, aim.z * on + oz * out + tz * round,
      sizeK * big, life);
  }
  // (the two ways across it: _r level, _u the other)
  function across() {
    _r.set(-aim.z, 0, aim.x); if (_r.lengthSq() < 1e-6) _r.set(1, 0, 0); _r.normalize();
    _u.crossVectors(_r, aim).normalize();
  }

  const GROUND = {};                                       // (what it is on when that is no solid of the page's)
  function lands(dt) {
    const p = landing.point, n = landing.normal, big = Math.sqrt(size);
    // on a thing it was not on a moment ago: a burst of spray at once
    const on = hit.solid || GROUND, fresh = on !== struck;
    if (fresh) {
      spatter(p, n, Math.round(S.drops.burst * big * fury * (struck === undefined ? 1 : 0.66)), 1.2, 0.22);
      struck = on; tell = 0; splashIn = 0;
    }
    // and while it pours on it
    landDrops += S.drops.land * big * fury * dt;
    const k = Math.floor(landDrops);
    if (k > 0) { landDrops -= k; spatter(p, n, k, 0.85, 0.06); }
    if (splashIn <= 0) {
      splashIn = S.land.splash;
      _a.set(p.x + n.x * 0.12 * size, p.y + n.y * 0.12 + (n.y > 0.5 ? 0.16 * size : 0), p.z + n.z * 0.12 * size);
      splash(_a, S.land.reach * size * (0.85 + Math.random() * 0.3));
    }
    if (tell <= 0 && onLand) {
      tell = S.land.tell;
      onLand([p.x, p.y, p.z], [n.x, n.y, n.z], { solid: hit.solid, from: [aim.x, aim.y, aim.z], first, fresh });
      first = false;
    }
  }

  function update(dt, camera) {
    uT.value += dt;
    if (!asked) spraying = false;
    asked = false;
    tell -= dt; splashIn -= dt;

    let landed = false, ended = false;
    if (live) {
      // its way from her hands (let go: the way it had), and its two ends
      if (spraying) reach();
      front = Math.min(far, front + speed * dt);
      if (!spraying) {
        back += speed * dt;
        if (back >= front) { live = false; ended = !!hit && front >= far - 1e-3; }      // (ended: the last of it has landed)
      }
      landed = live && !!hit && front >= far - 1e-3;
    }
    // its head: there while its front runs, sunk into the flare once it has landed (or come to its reach)
    headNow = front >= far - 1e-3 ? Math.max(0, headNow - headK * dt / S.head.sink) : headK;
    for (const m of tubes) m.visible = live;
    if (live) {
      _q.setFromUnitVectors(_z, aim);
      for (const m of tubes) { m.position.copy(noz); m.quaternion.copy(_q); }
      beamU.uSpan.value.set(back, Math.max(front, back + 0.01));
      beamU.uEnds.value.set(landed ? 1 : 0, spraying ? 1 : 0);
      // as big as it is: its three tubes, its foot, its ends, its head
      heart.material.uniforms.uRadius.value = S.heart[0] * size;
      coil.material.uniforms.uRadius.value = S.coil[0] * size;
      foam.material.uniforms.uRadius.value = S.foam[0] * size;
      spikes.material.uniforms.uRadius.value = S.foam[0] * 1.04 * size;
      beamU.uFoot.value.set(S.foot[0] * size, S.foot[1]);
      beamU.uCap.value = S.cap * size; beamU.uTail.value = S.tail * size;
      beamU.uFlare.value.set(S.flare[0], S.flare[1] * size);
      beamU.uFade.value.set(reachM, S.fade * Math.max(1, size * 0.8));
      beamU.uHead.value.x = headNow;
      beamU.uWarp.value.set(S.foot[0] * size * 1.6, S.cap * size * (S.head.at + 2.2 * S.head.long) + S.flare[1] * size);
      // drops torn off its side all along it, and flung off its foot at her hands while it pours
      const big = Math.sqrt(size);
      shed += S.drops.shed * big * fury * dt * Math.min(1, (front - back) / 6);
      if (spraying && size > 1.2) foot += S.drops.foot * big * fury * dt;
      if (shed >= 1 || foot >= 1) across();
      while (shed >= 1) {
        shed -= 1;
        tear(back + Math.random() * (front - back), 1.3 + 2.6 * Math.random(), 7 + 9 * Math.random(), 0.028 + 0.04 * Math.random(), 0.26 + 0.22 * Math.random());
      }
      while (foot >= 1) {
        foot -= 1;
        tear((0.1 + 0.5 * Math.random()) * size, 2.2 + 3.6 * Math.random(), 4 + 6 * Math.random(), 0.03 + 0.04 * Math.random(), 0.24 + 0.2 * Math.random());
      }
    }
    landing.on = landed;
    if (landed || ended) {
      landing.point.set(noz.x + aim.x * far, noz.y + aim.y * far, noz.z + aim.z * far);
      if (hit && !hit.solid && landing.normal.y > 0.5) landing.point.y = heightAt(landing.point.x, landing.point.z);      // (a thick one meets the ground by its side: what it lands on is under it)
    }
    if (landed) lands(dt);
    else if (live && struck) struck = null;                 // (swung off what it was on: on it again, it bursts again)
    if (ended) {
      const p = landing.point, n = landing.normal;
      spatter(p, n, Math.round(S.drops.burst * 0.5 * Math.sqrt(size) * fury), 0.9, 0.3);      // (the last of it, slapping on)
      if (onLand) onLand([p.x, p.y, p.z], [n.x, n.y, n.z], { solid: hit.solid, from: [aim.x, aim.y, aim.z], first: false, fresh: false, last: true });
    }
    // the flower of foam where it lands, laid on what it hit
    bloomK = landed ? Math.min(1, bloomK + dt / 0.07) : Math.max(0, bloomK - dt / 0.16);
    bloom.visible = bloomK > 0;
    if (bloom.visible) {
      if (landed) {
        const n = landing.normal;
        bloom.position.set(landing.point.x + n.x * 0.04, landing.point.y + n.y * 0.04, landing.point.z + n.z * 0.04);
        bloom.quaternion.setFromUnitVectors(_z, n);
      }
      bloom.scale.setScalar(S.land.bloom * size * 0.72 * (0.6 + 0.4 * bloomK));
      bloomU.uK.value = bloomK;
    }
    // the rings round its foot: let go one after another while she holds it
    ringK = spraying ? Math.min(1, ringK + dt / 0.12) : Math.max(0, ringK - dt / 0.2);
    rings.visible = ringK > 0;
    if (rings.visible) {
      const small = Math.min(size, 1);      // (a big one's are the stream's: round her hands, not round her)
      rings.position.set(noz.x + aim.x * S.rings.ahead * small, noz.y + aim.y * S.rings.ahead * small, noz.z + aim.z * S.rings.ahead * small);
      rings.quaternion.setFromUnitVectors(_z, aim);
      rings.scale.setScalar(S.rings.radius * small);
      ringsU.uK.value = ringK;
    }
    // the water at her hands: there while it is asked for, gone quickly after
    orbK = orbAsked ? Math.min(1, orbK + dt / 0.08) : Math.max(0, orbK - dt / S.orb.gone);
    orbAsked = false;
    orb.visible = orbK > 0;
    if (orb.visible) {
      orb.position.copy(orbAt);
      orbU.uSize.value = orbSize * (0.55 + 0.45 * orbK) * (1 + 0.05 * Math.sin(uT.value * 17));
      orbU.uK.value = orbK; orbU.uSpin.value = uT.value;
    }
    sheetsStep(dt);
    drops.visible = uT.value < dropsUntil;
    for (const s of splashes) {
      if (!s.mesh.visible) continue;
      s.age += dt;
      if (s.age >= s.life) { s.mesh.visible = false; continue; }
      const uAge = s.age / s.life;
      s.u.uAge.value = uAge;
      s.u.uK.value = 1 - smooth(0.68, 1.0, uAge);
    }
  }

  function clear() {
    spraying = false; asked = false; live = false; orbK = 0; orbAsked = false; ringK = 0; bloomK = 0; landing.on = false;
    front = back = 0; headNow = 0; shed = foot = landDrops = sheetDrops = 0; struck = undefined;
    for (const s of sheets) { s.age = 9; s.life = 0; }
    for (const m of object.children) m.visible = false;
    dropsUntil = -1;
    for (let i = 0; i < DM; i++) dA[i * 4 + 3] = -99;
    dAttrA.needsUpdate = true;
  }

  // its shaders made before she first casts it (a phone freezes a moment for each otherwise)
  function warm(renderer) {
    const shown = object.children.map((m) => m.visible);
    for (const m of object.children) m.visible = true;
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera();
    const parent = object.parent;
    scene.add(object);
    renderer.compile(scene, cam);
    if (parent) parent.add(object); else scene.remove(object);
    object.children.forEach((m, i) => { m.visible = shown[i]; });
  }

  const api = {
    object, ready, gather, spray, stop, update, clear, warm, landing, bounds: null,
    isActive: () => live || spraying || orbK > 0 || bloomK > 0 || ringK > 0 || uT.value < dropsUntil || splashes.some((s) => s.mesh.visible)
      || sheets.some((s) => s.age < s.life),
    get spraying() { return spraying; },
    get live() { return live; },                                        // (some of it is in the air)
    get places() { return live ? Math.round(front - back) : 0; },      // (a test's: m of it in the air)
    get span() {
      return {
        live, spraying, front, back, far, size,
        noz: [noz.x, noz.y, noz.z],
        aim: [aim.x, aim.y, aim.z],
      };
    },
  };
  return api;
}
