/* ==========================================================================
   cave-sky.js  —  the sky seen up a shaft of a room of the caves' kit that is open to it (since 30 Nov 2026, the moon
   fountain hall)

     const sky = createCaveSky({ openings, fog })
       openings  the room's json "openings" (tools/make-cave-room.py: a shaft that says "sky": true): [{ at: [x, y, z] (the
                 middle of the disc, just under the rock that closes the shaft), r (m), colour (the room's first sky's),
                 from (the way to that sky's light: the moon's side) }]
       fog       the room's fog colour (cave-ground.js' fogColor): a little of it over the sky
     sky is null when the room has none
     room.group.add(sky.object);  every frame: sky.update(dt)

   One job: the night sky seen through a hole in a hall's roof (the user's reference for the hall: a gothic hall open to
   a cloudy night sky, its moonlight falling on a fountain). A disc facing down just under the rock that closes the
   shaft at the room's top: from anywhere below, the shaft's walls hide its edge, and it hides the rock over it. On it a
   deep blue sky, clouds drifting slowly, lit from the side the moon is on (the room's first sky: the bake's moonlight
   comes from there, and so do its beams, cave-shafts.js), a few faint stars between them. It is far off, beyond the
   hall's air: only a little of the room's fog over it. Nothing is lit here; its light is its own (noCave).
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
uniform float uTime, uR;
uniform vec3 uMid, uCol, uFog;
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
  sky += vec3(0.75, 0.86, 1.0) * star * 0.75 * (1.0 - cl);
  float lit = clamp(0.2 + 0.8 * m + 0.6 * (c - 0.55), 0.0, 1.0);     // a cloud: lit on the moon's side, its own slope shading it
  vec3 cloud = mix(vec3(0.2, 0.28, 0.4), uCol * 1.15, lit);
  vec3 col = mix(sky, cloud, cl * 0.92);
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
      },
      side: THREE.DoubleSide,
    });
    material.userData.noCave = true;
    const mesh = new THREE.Mesh(g, material);
    mesh.name = 'cave-sky-disc';
    group.add(mesh); mats.push(material); geos.push(g);
  }
  return {
    object: group, stats: { openings: list.length },
    update(dt) { time.value += dt; },
    dispose() { for (const g of geos) g.dispose(); for (const m of mats) m.dispose(); },
  };
}
