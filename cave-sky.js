/* ==========================================================================
   cave-sky.js  —  the sky seen up a shaft of a room of the caves' kit that is open to it (since 30 Nov 2026, the moon
   fountain hall)

     const sky = createCaveSky({ openings, fog })
       openings  the room's json "openings" (tools/make-cave-room.py: a shaft that says "sky": true): [{ at: [x, y, z] (the
                 middle of the disc, just under the rock that closes the shaft), r (m), colour (the room's first sky's),
                 from (the way to that sky's light: the moon's side), moon (a shaft that says "moon": degrees from a great
                 full moon's middle to its rim; left out: none) }]
       fog       the room's fog colour (cave-ground.js' fogColor): a little of it over the sky
     sky is null when the room has none
     room.group.add(sky.object);  every frame: sky.update(dt)

   One job: the night sky seen through a hole in a hall's roof (the user's reference for the hall: a gothic hall open to
   a cloudy night sky, its moonlight falling on a fountain). A disc facing down just under the rock that closes the
   shaft at the room's top: from anywhere below, the shaft's walls hide its edge, and it hides the rock over it. On it a
   deep blue sky, clouds drifting slowly, lit from the side the moon is on (the room's first sky: the bake's moonlight
   comes from there, and so do its beams, cave-shafts.js), a few faint stars between them. It is far off, beyond the
   hall's air: only a little of the room's fog over it. Nothing is lit here; its light is its own (noCave).
   A GREAT MOON (since 30 Nov 2026, the stair of the moon: the top of a tower open to the sky, "พระจันทร์ใหญ่"): where the
   opening says "moon", a full moon hangs the way the sky's light comes from, far beyond the disc: each point of the disc
   shows what lies that way from the eye (so the moon keeps its place in the sky as she moves, and is seen only where
   that way runs up through the opening), its face pale with soft grey seas and a few rings of old craters, darker to its
   rim, a glow round it in the sky and on the clouds near it; the clouds drift in front of it, thinner over it.
   ========================================================================== */
import * as THREE from 'three';

const VS = /* glsl */`
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FS = /* glsl */`
uniform float uTime, uR, uMoonR;
uniform vec3 uMid, uCol, uFog, uMoonDir;
uniform vec2 uMoon;
varying vec3 vW;
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int k = 0; k < 5; k++) { s += a * n2(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
void main() {
  vec2 q = (vW.xz - uMid.xz) / uR;                                  // across the disc: 1 at its edge
  vec2 p = q * 1.7 + vec2(uTime * 0.007, uTime * 0.0025);           // (the clouds drift)
  float c = fbm(p * 1.3 + 3.7), cl = smoothstep(0.44, 0.76, c);
  float m = exp(-dot(q - uMoon, q - uMoon) * 1.6);                  // toward the moon
  vec3 sky = mix(vec3(0.05, 0.09, 0.19), vec3(0.15, 0.26, 0.45), 0.35 + 0.65 * m) + uCol * 0.22 * m;
  vec2 g = floor(q * 55.0);
  float star = step(0.986, h1(g)) * (0.55 + 0.45 * sin(uTime * 1.3 + h1(g + 7.0) * 30.0)) * smoothstep(0.35, 0.0, length(fract(q * 55.0) - 0.5));
  // the great moon, far off the way the sky's light comes from: what lies that way from the eye through this point
  float disc = 0.0, halo = 0.0;
  if (uMoonR > 0.0) {
    vec3 ray = normalize(vW - cameraPosition);
    float ang = acos(clamp(dot(ray, uMoonDir), -1.0, 1.0));
    vec3 t1 = normalize(cross(uMoonDir, abs(uMoonDir.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 t2 = cross(uMoonDir, t1);
    vec2 f = vec2(dot(ray, t1), dot(ray, t2)) / sin(uMoonR);          // across its face: 1 at its rim
    float rr = length(f), aa = max(fwidth(rr), 0.002) * 1.2;
    disc = (1.0 - smoothstep(1.0 - aa, 1.0 + aa, rr)) * step(0.0, dot(ray, uMoonDir));
    float sea = smoothstep(0.5, 0.72, fbm(f * 1.35 + 11.7)) * 0.8 + smoothstep(0.55, 0.8, fbm(f * 3.1 + 4.2)) * 0.35;
    float pits = 0.0;
    for (int k = 0; k < 7; k++) {                                     // (old craters: a few faint rings)
      vec2 cc = vec2(h1(vec2(float(k), 3.1)), h1(vec2(float(k), 7.9))) * 1.5 - 0.75;
      float cr = 0.05 + 0.12 * h1(vec2(float(k), 1.7)), dd = length(f - cc);
      pits += smoothstep(cr, cr * 0.7, dd) * 0.18 - smoothstep(cr * 1.25, cr, dd) * smoothstep(cr * 0.9, cr * 1.1, dd) * 0.12;
    }
    float limb = sqrt(max(1.0 - rr * rr, 0.0));
    vec3 face = mix(vec3(0.97, 0.98, 1.0), vec3(0.62, 0.68, 0.8), clamp(sea + pits, 0.0, 1.0)) * (0.8 + 0.2 * limb);
    halo = exp(-max(ang - uMoonR, 0.0) / (uMoonR * 0.6)) * (1.0 - disc);
    sky = mix(sky, face, disc) + (uCol * 0.5 + 0.12) * halo * 0.6;
  }
  sky += vec3(0.75, 0.86, 1.0) * star * 0.75 * (1.0 - cl) * (1.0 - disc) * (1.0 - halo);
  float lit = clamp(0.2 + 0.8 * m + 0.6 * (c - 0.55) + 0.8 * halo + disc, 0.0, 1.0);     // a cloud: lit on the moon's side, its own slope shading it
  vec3 cloud = mix(vec3(0.2, 0.28, 0.4), uCol * 1.15, lit);
  vec3 col = mix(sky, cloud, cl * (0.92 - 0.5 * disc));
  gl_FragColor = vec4(mix(col, uFog, 0.12), 1.0);
}`;

export function createCaveSky({ openings = null, fog = null } = {}) {
  const list = openings || [];
  if (!list.length) return null;
  const group = new THREE.Group();
  group.name = 'cave-sky';
  const time = { value: 0 }, mats = [], geos = [];
  for (const o of list) {
    const g = new THREE.CircleGeometry(o.r, 56);
    g.rotateX(Math.PI / 2);                                         // (facing down)
    g.translate(o.at[0], o.at[1], o.at[2]);
    const f = o.from || [0, 1, 0], up = Math.max(f[1], 0.3), c = o.colour || [0.75, 0.85, 1.0];
    const material = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS,
      uniforms: {
        uTime: time, uR: { value: o.r }, uMid: { value: new THREE.Vector3(o.at[0], o.at[1], o.at[2]) },
        uCol: { value: new THREE.Vector3(c[0], c[1], c[2]) }, uFog: { value: fog ? fog.clone() : new THREE.Vector3(0.2, 0.3, 0.4) },
        uMoon: { value: new THREE.Vector2(f[0] / up * 2.4, f[2] / up * 2.4) },
        uMoonDir: { value: new THREE.Vector3(f[0], f[1], f[2]).normalize() }, uMoonR: { value: (o.moon || 0) * Math.PI / 180 },
      },
      side: THREE.DoubleSide,
    });
    material.userData.noCave = true;
    const mesh = new THREE.Mesh(g, material);
    mesh.name = 'cave-sky-disc';
    group.add(mesh); mats.push(material); geos.push(g);
  }
  return {
    object: group, stats: { openings: list.length, moons: list.filter((o) => o.moon > 0).length },
    update(dt) { time.value += dt; },
    dispose() { for (const g of geos) g.dispose(); for (const m of mats) m.dispose(); },
  };
}
