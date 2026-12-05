/* ==========================================================================
   vfx-gym-stage.js  —  Unreal Engine 5-style VFX Training Gym Stage & Real
   Hill-Village Terrain Switcher (for `vfx-gym.html`).

   One job: build and manage the 3D calibration arena where all UE5 VFX kits
   are inspected:
     - Mode 'light' (🏗️ Unreal สว่าง): bright UE5 prototype metric grid floor
       (1m/5m fwidth-AA grid, 3m/6m/10m/15m range rings) + stepped calibration
       backdrop wall & flanking metric columns (crisp vertical/horizontal lines
       that make Air Distortion lensing unmistakable!) + studio daylight sky.
     - Mode 'dark' (🌑 Unreal มืด): sleek charcoal UE5 dark VFX showcase grid &
       walls for maximum contrast on HDR glow, lightning, plasma, and fire.
     - Mode 'hill' (⛰️ พื้นเกมจริง): real Hill Village terrain slice
       (`assets/heightmaps/hill-village.bin`, flat terrace `(18.0, 5.6)`) with
       instanced grass tufts & Ghibli daylight sky.
     - 5 interactive UE5-style training dummies (`dummies`) with spring-damped
       hit recoil & target-ring pads, compatible with `createMagicCombo` and
       `createSpearRain` target arrays.

   Usage:
     const stage = createVfxGymStage({ scene, sunDir });
     await stage.loadHillTerrain();
     stage.setMode('light' | 'dark' | 'hill');
     stage.setDummiesVisible(true);
     stage.pulseImpact([x, z], radius, strength);
     stage.lamp.at.set(x, y, z, reach);     // a spell's lamp over the ground (a fire's light): where, how far it reaches (m)
     stage.lamp.colour.set(r, g, b, k);     // its colour as it shows on screen, how strong (0: none, as it starts; 1: a blast's)
                                            // the floor, the walls, the hill and its grass take its light; while one is lit,
                                            // pulseImpact's wash on the ground is of its colour (blue with none)
     stage.update(dt, time);
   ========================================================================== */
import * as THREE from 'three';

const HILL_SPOT = { wx: 18.0, wz: 5.6 };
const HILL_HALF = 26;
const HILL_SEGS = 96;

export const GYM_MODES = {
  light: {
    id: 'light',
    label: '🏗️ Unreal สว่าง',
    theme: '#c7d2de',
    skyTop: [0.46, 0.66, 0.88],
    skyMid: [0.76, 0.85, 0.94],
    fog:    [0.83, 0.86, 0.90],
    fogD: 0.011,
    floorBase: [0.58, 0.61, 0.65],
    floorAlt:  [0.52, 0.55, 0.59],
    gridMinor: [0.42, 0.46, 0.51],
    gridMajor: [0.24, 0.28, 0.34],
    ringCol:   [0.20, 0.56, 0.84],
    wallBase:  [0.64, 0.67, 0.71],
    wallAlt:   [0.57, 0.60, 0.64],
    wallLine:  [0.36, 0.40, 0.46],
    wallTrim:  [0.24, 0.54, 0.78],
    hemiTop: 0xeef5ff,
    hemiBot: 0x768292,
    hemiInt: 0.92,
    dirColor: 0xfff8eb,
    dirInt: 1.05,
    bloomThreshold: 1.18,
    bloomStrength: 0.35,
    bloomRadius: 0.46,
    isDark: false,
  },
  dark: {
    id: 'dark',
    label: '🌑 Unreal มืด',
    theme: '#0d121b',
    skyTop: [0.028, 0.042, 0.078],
    skyMid: [0.055, 0.078, 0.125],
    fog:    [0.068, 0.088, 0.130],
    fogD: 0.015,
    floorBase: [0.115, 0.132, 0.165],
    floorAlt:  [0.095, 0.110, 0.140],
    gridMinor: [0.18, 0.22, 0.28],
    gridMajor: [0.30, 0.38, 0.50],
    ringCol:   [0.28, 0.66, 0.98],
    wallBase:  [0.135, 0.155, 0.195],
    wallAlt:   [0.112, 0.130, 0.165],
    wallLine:  [0.24, 0.29, 0.38],
    wallTrim:  [0.28, 0.64, 0.96],
    hemiTop: 0x5274a8,
    hemiBot: 0x161c28,
    hemiInt: 0.62,
    dirColor: 0xc8deff,
    dirInt: 0.68,
    bloomThreshold: 1.10,
    bloomStrength: 0.40,
    bloomRadius: 0.48,
    isDark: true,
  },
  hill: {
    id: 'hill',
    label: '⛰️ พื้นเกมจริง',
    theme: '#9fd0ec',
    skyTop: [0.29, 0.57, 0.85],
    skyMid: [0.64, 0.84, 0.96],
    fog:    [0.77, 0.89, 0.95],
    fogD: 0.0085,
    hemiTop: 0xdff2ff,
    hemiBot: 0x5c7c3e,
    hemiInt: 0.96,
    dirColor: 0xfff3d8,
    dirInt: 1.12,
    bloomThreshold: 1.16,
    bloomStrength: 0.34,
    bloomRadius: 0.44,
    isDark: false,
  },
};

function mergeGeometries(list) {
  let vCount = 0;
  let iCount = 0;
  for (const g of list) {
    vCount += g.attributes.position.count;
    iCount += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(vCount * 3);
  const nor = new Float32Array(vCount * 3);
  const idx = new Uint32Array(iCount);
  let vOff = 0;
  let iOff = 0;
  for (const g of list) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    pos.set(p, vOff * 3);
    nor.set(n, vOff * 3);
    if (g.index) {
      const ia = g.index.array;
      for (let k = 0; k < ia.length; k++) idx[iOff + k] = ia[k] + vOff;
      iOff += ia.length;
    } else {
      const cnt = g.attributes.position.count;
      for (let k = 0; k < cnt; k++) idx[iOff + k] = vOff + k;
      iOff += cnt;
    }
    vOff += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

function makeBox(w, h, d, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

// A spell's lamp on the stage's own surfaces (one, for all of them): a wide source like a ball of fire, so soft where a
// surface turns from it, and gone at its reach. Colours here are as they show on screen.
const LAMP_GLSL = /* glsl */`
  uniform vec4 uLamp;        // where the lamp is (world), how far its light reaches (m)
  uniform vec4 uLampCol;     // its colour, how strong (0: none)
  float lampOn(vec3 p, vec3 n) {
    vec3 d = uLamp.xyz - p;
    float r2 = dot(d, d);
    float w = 1.0 - min(1.0, r2 / (uLamp.w * uLamp.w));
    float facing = 0.55 + 0.45 * max(0.0, dot(n, d * inversesqrt(max(r2, 1e-4))));
    return uLampCol.w * facing * w * w * (0.85 / (1.0 + r2 * 0.05) + 0.15 / (1.0 + r2 * 0.006));      // (a pool under it, and a faint wide wash)
  }
  // a surface's colour with the lamp's light on it: brighter by it (a dark floor too), and taken toward its colour (a
  // bright floor would only go white under it) as far as toward says (the grey stage: 0.6; the hill's grass, which goes
  // the colour of dry grass if it is taken far: 0.25)
  vec3 lampLit(vec3 col, vec3 p, vec3 n, float toward) {
    if (uLampCol.w <= 0.001) return col;
    float k = lampOn(p, n);
    vec3 lit = col + (col * 0.90 + 0.16) * uLampCol.rgb * k;
    return mix(lit, uLampCol.rgb * (0.25 + dot(lit, vec3(0.3, 0.59, 0.11))), min(toward, k * toward * 1.5));
  }
  // the colour of an impact's wash on the ground: the lamp's while one is lit
  vec3 washColour(vec3 plain) { return mix(plain, uLampCol.rgb, clamp(uLampCol.w * 3.0, 0.0, 1.0)); }
`;

export function createVfxGymStage({
  scene,
  sunDir = new THREE.Vector3(0.42, 0.80, 0.44).normalize(),
} = {}) {
  const stageGroup = new THREE.Group();
  stageGroup.name = 'vfx-gym-stage';
  scene.add(stageGroup);

  const gymGroup = new THREE.Group();
  gymGroup.name = 'unreal-gym-arena';
  stageGroup.add(gymGroup);

  const hillGroup = new THREE.Group();
  hillGroup.name = 'real-hill-arena';
  hillGroup.visible = false;
  stageGroup.add(hillGroup);

  const dummyGroup = new THREE.Group();
  dummyGroup.name = 'gym-training-dummies';
  stageGroup.add(dummyGroup);

  // a spell's lamp (stage.lamp): one pair of uniforms in every surface's shader
  const lampU = { at: { value: new THREE.Vector4(0, -100, 0, 1) }, colour: { value: new THREE.Vector4(1, 1, 1, 0) } };

  // ---- 1. Studio / Daylight Sky Dome
  const skyU = {
    uTop: { value: new THREE.Color(...GYM_MODES.light.skyTop) },
    uMid: { value: new THREE.Color(...GYM_MODES.light.skyMid) },
    uBot: { value: new THREE.Color(...GYM_MODES.light.fog) },
  };
  const skyMesh = new THREE.Mesh(
    new THREE.SphereGeometry(140, 28, 18),
    new THREE.ShaderMaterial({
      uniforms: skyU,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform vec3 uTop, uMid, uBot;
        varying vec3 vD;
        void main() {
          float y = clamp(vD.y, 0.0, 1.0);
          vec3 col = mix(uBot, uMid, smoothstep(0.0, 0.24, y));
          col = mix(col, uTop, smoothstep(0.18, 0.82, y));
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  skyMesh.renderOrder = -10;
  stageGroup.add(skyMesh);

  // ---- 2. Unreal Engine 5 Metric Grid Floor (fwidth anti-aliased, 1m/5m grid + range rings)
  const floorU = {
    uBase:   { value: new THREE.Color(...GYM_MODES.light.floorBase) },
    uAlt:    { value: new THREE.Color(...GYM_MODES.light.floorAlt) },
    uMinor:  { value: new THREE.Color(...GYM_MODES.light.gridMinor) },
    uMajor:  { value: new THREE.Color(...GYM_MODES.light.gridMajor) },
    uRing:   { value: new THREE.Color(...GYM_MODES.light.ringCol) },
    uFog:    { value: new THREE.Color(...GYM_MODES.light.fog) },
    uFogD:   { value: GYM_MODES.light.fogD },
    uImpact: { value: new THREE.Vector4(0, 0, 0.01, 0) }, // xy: xz pos, z: radius, w: strength
    uLamp: lampU.at, uLampCol: lampU.colour,
  };
  const floorGeo = new THREE.PlaneGeometry(140, 140);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMesh = new THREE.Mesh(
    floorGeo,
    new THREE.ShaderMaterial({
      uniforms: floorU,
      vertexShader: /* glsl */`
        varying vec3 vW;
        varying float vDist;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vW = wp.xyz;
          vec4 mv = viewMatrix * wp;
          vDist = length(mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uBase, uAlt, uMinor, uMajor, uRing, uFog;
        uniform float uFogD;
        uniform vec4 uImpact;
        varying vec3 vW;
        varying float vDist;
        ${LAMP_GLSL}

        float gridLine(vec2 coord, float stepSize, float widthPx) {
          vec2 g = coord / stepSize;
          vec2 d = abs(fract(g - 0.5) - 0.5) / max(fwidth(g), vec2(1e-4));
          return 1.0 - min(min(d.x, d.y), 1.0) / max(widthPx, 0.5);
        }

        void main() {
          vec2 p = vW.xz;
          // Subtle 1m UE5 prototype checkerboard tiles
          vec2 cell = floor(p);
          float chk = mod(cell.x + cell.y, 2.0);
          vec3 col = mix(uBase, uAlt, chk);

          // Anti-aliased 1m minor & 5m major grid lines
          float g1 = clamp(gridLine(p, 1.0, 1.15), 0.0, 1.0);
          float g5 = clamp(gridLine(p, 5.0, 1.65), 0.0, 1.0);
          float distFade = 1.0 - smoothstep(22.0, 56.0, length(p));
          col = mix(col, uMinor, g1 * 0.42 * distFade);
          col = mix(col, uMajor, g5 * 0.68 * distFade);

          // Subtle X / Z origin axes (UE5 coral-red X, steel-blue Z)
          float axX = 1.0 - smoothstep(0.0, max(0.035, fwidth(p.y) * 1.6), abs(p.y));
          float axZ = 1.0 - smoothstep(0.0, max(0.035, fwidth(p.x) * 1.6), abs(p.x));
          col = mix(col, vec3(0.76, 0.34, 0.34), axX * 0.36 * distFade);
          col = mix(col, vec3(0.32, 0.52, 0.80), axZ * 0.36 * distFade);

          // Metric range calibration rings at 3m, 6m, 10m, 15m
          float r = length(p);
          float dr = max(0.02, fwidth(r) * 1.45);
          float rings = 0.0;
          rings = max(rings, 1.0 - smoothstep(0.02, 0.02 + dr, abs(r - 3.0)));
          rings = max(rings, 1.0 - smoothstep(0.025, 0.025 + dr, abs(r - 6.0)));
          rings = max(rings, 1.0 - smoothstep(0.03, 0.03 + dr, abs(r - 10.0)));
          rings = max(rings, 1.0 - smoothstep(0.03, 0.03 + dr, abs(r - 15.0)));
          col = mix(col, uRing, rings * 0.48 * distFade);

          // Soft ambient occlusion near backdrop wall (z = -11.5) & side columns
          float wallAO = smoothstep(0.0, 1.6, abs(p.y + 11.5)) * 0.16 + 0.84;
          col *= mix(wallAO, 1.0, smoothstep(12.0, 15.0, abs(p.x)));

          // Subtle spell impact bounce glow on floor
          if (uImpact.w > 0.01) {
            float id = length(p - uImpact.xy) / max(0.2, uImpact.z);
            float wash = (1.0 - smoothstep(0.15, 1.35, id)) * uImpact.w;
            col += washColour(vec3(0.28, 0.62, 0.96)) * wash * 0.24;
          }
          col = lampLit(col, vW, vec3(0.0, 1.0, 0.0), 0.6);

          float fg = clamp(1.0 - exp(-vDist * uFogD * 0.92), 0.0, 1.0);
          float edge = smoothstep(32.0, 62.0, r);
          col = mix(col, uFog, clamp(max(fg, edge), 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  floorMesh.renderOrder = -2;
  gymGroup.add(floorMesh);

  // ---- 3. Unreal Calibration Architecture (Backdrop Wall + Metric Columns + Step Blocks)
  // Merged into ONE draw call so architectural distortion calibration costs almost nothing!
  const archBoxes = [
    // Main back calibration wall (z = -11.5m, 16m wide × 7.5m tall recessed bay)
    makeBox(16.0, 7.5, 0.9, 0.0, 3.75, -11.95),
    // Stepped side wall wings flanking the bay
    makeBox(6.5, 5.2, 1.3, -11.2, 2.6, -11.55),
    makeBox(6.5, 5.2, 1.3,  11.2, 2.6, -11.55),
    // Overhead architectural framing lintel above the calibration bay
    makeBox(16.4, 0.65, 1.35, 0.0, 7.65, -11.65),
    // Vertical buttress pilasters along the back wall (every 4m for crisp Air-Distortion lines!)
    makeBox(0.55, 7.5, 0.45, -8.0, 3.75, -11.32),
    makeBox(0.55, 7.5, 0.45, -4.0, 3.75, -11.32),
    makeBox(0.55, 7.5, 0.45,  0.0, 3.75, -11.32),
    makeBox(0.55, 7.5, 0.45,  4.0, 3.75, -11.32),
    makeBox(0.55, 7.5, 0.45,  8.0, 3.75, -11.32),
    // Flanking metric columns left & right (for side & 360° orbit calibration)
    makeBox(1.2, 5.6, 1.2, -10.4, 2.8, -5.0),
    makeBox(1.2, 5.6, 1.2,  10.4, 2.8, -5.0),
    makeBox(1.2, 4.4, 1.2, -10.4, 2.2,  1.5),
    makeBox(1.2, 4.4, 1.2,  10.4, 2.2,  1.5),
    // Low 1m / 2m / 3m scale-reference steps on the far right side
    makeBox(2.0, 1.0, 2.0,  11.8, 0.5, -8.2),
    makeBox(2.0, 2.0, 2.0,  11.8, 1.0, -10.2),
    // Low curb plinth along back wall base
    makeBox(29.0, 0.36, 1.8, 0.0, 0.18, -11.5),
  ];
  const archGeo = mergeGeometries(archBoxes);
  const wallU = {
    uBase:  { value: new THREE.Color(...GYM_MODES.light.wallBase) },
    uAlt:   { value: new THREE.Color(...GYM_MODES.light.wallAlt) },
    uLine:  { value: new THREE.Color(...GYM_MODES.light.wallLine) },
    uTrim:  { value: new THREE.Color(...GYM_MODES.light.wallTrim) },
    uFog:   { value: new THREE.Color(...GYM_MODES.light.fog) },
    uFogD:  { value: GYM_MODES.light.fogD },
    uSun:   { value: sunDir.clone() },
    uDark:  { value: 0 },
    uLamp: lampU.at, uLampCol: lampU.colour,
  };
  const archMesh = new THREE.Mesh(
    archGeo,
    new THREE.ShaderMaterial({
      uniforms: wallU,
      vertexShader: /* glsl */`
        varying vec3 vW, vN;
        varying float vDist;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vW = wp.xyz;
          vN = normalize(mat3(modelMatrix) * normal);
          vec4 mv = viewMatrix * wp;
          vDist = length(mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uBase, uAlt, uLine, uTrim, uFog, uSun;
        uniform float uFogD, uDark;
        varying vec3 vW, vN;
        varying float vDist;
        ${LAMP_GLSL}

        float aaGrid(vec2 uv, float stepS, float px) {
          vec2 g = uv / stepS;
          vec2 d = abs(fract(g - 0.5) - 0.5) / max(fwidth(g), vec2(1e-4));
          return 1.0 - min(min(d.x, d.y), 1.0) / max(px, 0.5);
        }

        void main() {
          vec3 N = normalize(vN);
          // Triplanar projection for seamless crisp 1m prototype grid on every wall & column face!
          vec2 uv = abs(N.y) > 0.5 ? vW.xz : (abs(N.x) > 0.5 ? vW.zy : vW.xy);
          vec2 cell = floor(uv);
          float chk = mod(cell.x + cell.y, 2.0);
          vec3 surf = mix(uBase, uAlt, chk);

          float g1 = clamp(aaGrid(uv, 1.0, 1.15), 0.0, 1.0);
          float g2 = clamp(aaGrid(uv, 2.0, 1.45), 0.0, 1.0);
          surf = mix(surf, uLine, g1 * 0.45);
          surf = mix(surf, uLine * 0.72, g2 * 0.35);

          // Crisp horizontal metric accent trim at y = 2.0m & y = 4.0m & y = 6.0m (UE5 studio look!)
          if (abs(N.y) < 0.5) {
            float dy = max(0.015, fwidth(vW.y) * 1.4);
            float trim = 0.0;
            trim = max(trim, 1.0 - smoothstep(0.03, 0.03 + dy, abs(vW.y - 2.0)));
            trim = max(trim, 1.0 - smoothstep(0.03, 0.03 + dy, abs(vW.y - 4.0)));
            trim = max(trim, 1.0 - smoothstep(0.03, 0.03 + dy, abs(vW.y - 6.0)));
            surf = mix(surf, uTrim, trim * 0.62);
          }

          // Ground contact ambient occlusion + clean studio shading
          float ao = mix(0.76, 1.0, smoothstep(0.0, 1.1, vW.y));
          float ndl = dot(N, normalize(uSun));
          float shade = mix(0.68, 1.08, ndl * 0.5 + 0.5);
          // Top faces slightly brighter for clean architectural readability
          shade += max(0.0, N.y) * (uDark > 0.5 ? 0.08 : 0.10);
          vec3 col = lampLit(surf * shade * ao, vW, N, 0.6);

          float fg = clamp(1.0 - exp(-vDist * uFogD * 0.92), 0.0, 1.0);
          col = mix(col, uFog, fg);
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  archMesh.renderOrder = -1;
  gymGroup.add(archMesh);

  // ---- 4. 5 Interactive UE5 Training Dummies (หุ่นซ้อม)
  const dummyBodyMat = new THREE.MeshStandardMaterial({ color: 0xc2b8a3, roughness: 0.78, metalness: 0.08 });
  const dummyAccentMat = new THREE.MeshStandardMaterial({ color: 0x3b82c4, roughness: 0.55, metalness: 0.15 });
  const dummyPostMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.7, metalness: 0.25 });
  const dummyPadMat = new THREE.MeshBasicMaterial({ color: 0x3898e0, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });

  const DUMMY_LAYOUT = [
    [ 0.0, -3.4],
    [-2.5, -2.8],
    [ 2.5, -2.8],
    [-4.8, -1.8],
    [ 4.8, -1.8],
  ];
  const dummies = [];
  const headGeo = new THREE.SphereGeometry(0.21, 14, 12);
  const torsoGeo = new THREE.CylinderGeometry(0.22, 0.17, 0.78, 14);
  const bandGeo = new THREE.CylinderGeometry(0.232, 0.215, 0.14, 14);
  const armGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.96, 8);
  armGeo.rotateZ(Math.PI / 2);
  const postGeo = new THREE.CylinderGeometry(0.06, 0.085, 0.72, 10);
  const padGeo = new THREE.RingGeometry(0.42, 0.52, 24);
  padGeo.rotateX(-Math.PI / 2);

  for (const [dx, dz] of DUMMY_LAYOUT) {
    const root = new THREE.Group();
    root.position.set(dx, 0, dz);

    const pivot = new THREE.Group();
    const post = new THREE.Mesh(postGeo, dummyPostMat);
    post.position.y = 0.36;
    const torso = new THREE.Mesh(torsoGeo, dummyBodyMat);
    torso.position.y = 1.05;
    const band = new THREE.Mesh(bandGeo, dummyAccentMat);
    band.position.y = 1.12;
    const arms = new THREE.Mesh(armGeo, dummyPostMat);
    arms.position.y = 1.24;
    const head = new THREE.Mesh(headGeo, dummyBodyMat);
    head.position.y = 1.62;
    pivot.add(post, torso, band, arms, head);

    const pad = new THREE.Mesh(padGeo, dummyPadMat);
    pad.position.y = 0.018;
    root.add(pivot, pad);
    dummyGroup.add(root);

    const d = {
      root,
      pivot,
      pos: new THREE.Vector3(dx, 0, dz),
      radius: 0.45,
      height: 1.85,
      tiltX: 0,
      tiltZ: 0,
      velX: 0,
      velZ: 0,
      hit(from, strength = 1.0) {
        let kx = 0, kz = -1;
        if (from) {
          const fx = Array.isArray(from) ? from[0] : from.x;
          const fz = Array.isArray(from) ? from[2] : from.z;
          const vx = d.pos.x - fx;
          const vz = d.pos.z - fz;
          const l = Math.hypot(vx, vz) || 1;
          kx = vx / l;
          kz = vz / l;
        }
        d.velX += kz * 6.5 * strength;
        d.velZ += -kx * 6.5 * strength;
      },
    };
    dummies.push(d);
  }

  // ---- 5. Real Hill Village Terrain Slice (loaded async for 'hill' mode!)
  let hillReady = false;
  let hillMeta = null;
  let hillGrid = null;
  let hillBaseY = 0;
  let nearbyPaths = [];

  function sampleHillWorld(wx, wz) {
    if (!hillGrid || !hillMeta?.land) return 0;
    const { x0, z0, cell, nx, nz, base, range } = hillMeta.land;
    const px = (i, j) => {
      const ci = Math.min(nx - 1, Math.max(0, i));
      const cj = Math.min(nz - 1, Math.max(0, j));
      return base + (hillGrid[cj * nx + ci] / 65535) * range;
    };
    const fx = (wx - x0) / cell;
    const fz = (wz - z0) / cell;
    const i = Math.floor(fx), j = Math.floor(fz);
    const u = fx - i, v = fz - j;
    return (px(i, j) * (1 - u) + px(i + 1, j) * u) * (1 - v)
         + (px(i, j + 1) * (1 - u) + px(i + 1, j + 1) * u) * v;
  }

  function hillHeightAt(x, z) {
    if (!hillReady) return 0;
    return sampleHillWorld(HILL_SPOT.wx + x, HILL_SPOT.wz + z) - hillBaseY;
  }

  function hillPathDist(wx, wz) {
    if (!nearbyPaths.length) return 999;
    let best = 999;
    for (const p of nearbyPaths) {
      const pts = p.points;
      const halfW = p.half ?? ((p.width || 2.8) * 0.5);
      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i][0], az = pts[i][1];
        const bx = pts[i + 1][0], bz = pts[i + 1][1];
        const abx = bx - ax, abz = bz - az;
        const t = Math.max(0, Math.min(1, ((wx - ax) * abx + (wz - az) * abz) / (abx * abx + abz * abz || 1)));
        const d = Math.hypot(wx - (ax + abx * t), wz - (az + abz * t)) - halfW;
        if (d < best) best = d;
      }
    }
    return best;
  }

  function hillSurfaceColorAt(x, z, out) {
    if (!hillReady) return false;
    const wx = HILL_SPOT.wx + x, wz = HILL_SPOT.wz + z;
    const pd = hillPathDist(wx, wz);
    const eps = 0.5;
    const gx = (hillHeightAt(x + eps, z) - hillHeightAt(x - eps, z)) / (2 * eps);
    const gz = (hillHeightAt(x, z + eps) - hillHeightAt(x, z - eps)) / (2 * eps);
    const slope = Math.hypot(gx, gz);
    let r = 0.34, g = 0.48, b = 0.11;
    if (pd < 0.7) {
      const t = Math.max(0, Math.min(1, 1 - pd / 0.7));
      r = r * (1 - t) + 0.54 * t;
      g = g * (1 - t) + 0.44 * t;
      b = b * (1 - t) + 0.24 * t;
    }
    if (slope > 0.48) {
      const t = Math.min(1, (slope - 0.48) / 0.4);
      r = r * (1 - t) + 0.42 * t;
      g = g * (1 - t) + 0.38 * t;
      b = b * (1 - t) + 0.32 * t;
    }
    out[0] = r;
    out[1] = g;
    out[2] = b;
    return true;
  }

  const terrainU = {
    uSun:  { value: sunDir.clone() },
    uFog:  { value: new THREE.Color(...GYM_MODES.hill.fog) },
    uFogD: { value: GYM_MODES.hill.fogD },
    uImpact: { value: new THREE.Vector4(0, 0, 0.01, 0) },
    uLamp: lampU.at, uLampCol: lampU.colour,
  };
  const grassU = {
    uTime: { value: 0 },
    uFog:  { value: new THREE.Color(...GYM_MODES.hill.fog) },
    uFogD: { value: GYM_MODES.hill.fogD },
    uImpact: { value: new THREE.Vector4(0, 0, 0.01, 0) },
    uLamp: lampU.at, uLampCol: lampU.colour,
  };

  async function loadHillTerrain() {
    try {
      const [metaRes, binRes] = await Promise.all([
        fetch('assets/heightmaps/hill-village.json'),
        fetch('assets/heightmaps/hill-village.bin'),
      ]);
      if (!metaRes.ok || !binRes.ok) return false;
      hillMeta = await metaRes.json();
      hillGrid = new Uint16Array(await binRes.arrayBuffer());
      nearbyPaths = (hillMeta.paths || []).filter((p) =>
        p.points.some(([x, z]) => Math.hypot(x - HILL_SPOT.wx, z - HILL_SPOT.wz) < 34),
      );
      hillBaseY = sampleHillWorld(HILL_SPOT.wx, HILL_SPOT.wz);
      hillReady = true;

      const g = new THREE.PlaneGeometry(HILL_HALF * 2, HILL_HALF * 2, HILL_SEGS, HILL_SEGS);
      g.rotateX(-Math.PI / 2);
      const pos = g.attributes.position;
      const pathAttr = new Float32Array(pos.count);
      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i), lz = pos.getZ(i);
        pos.setY(i, hillHeightAt(lx, lz));
        const d = hillPathDist(HILL_SPOT.wx + lx, HILL_SPOT.wz + lz);
        pathAttr[i] = Math.max(0, Math.min(1, 1 - (d + 0.15) / 1.15));
      }
      g.setAttribute('aPath', new THREE.BufferAttribute(pathAttr, 1));
      g.computeVertexNormals();

      const hillMesh = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          uniforms: terrainU,
          vertexShader: /* glsl */`
            attribute float aPath;
            varying vec3 vW, vN;
            varying float vPath, vDist;
            void main() {
              vW = (modelMatrix * vec4(position, 1.0)).xyz;
              vN = normalize(mat3(modelMatrix) * normal);
              vPath = aPath;
              vec4 mv = viewMatrix * vec4(vW, 1.0);
              vDist = length(mv.xyz);
              gl_Position = projectionMatrix * mv;
            }`,
          fragmentShader: /* glsl */`
            uniform vec3 uSun, uFog;
            uniform float uFogD;
            uniform vec4 uImpact;
            varying vec3 vW, vN;
            varying float vPath, vDist;
            ${LAMP_GLSL}
            float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
            float vn(vec2 p){
              vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
              return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);
            }
            void main() {
              vec3 N = normalize(vN);
              float n1 = vn(vW.xz * 0.22);
              float n2 = vn(vW.xz * 0.65);
              vec3 grass = mix(vec3(0.24, 0.37, 0.08), vec3(0.39, 0.51, 0.12), smoothstep(0.25, 0.78, n1 * 0.7 + n2 * 0.3));
              vec3 path = mix(vec3(0.54, 0.43, 0.24), vec3(0.64, 0.53, 0.31), n2);
              vec3 rock = mix(vec3(0.36, 0.33, 0.28), vec3(0.49, 0.44, 0.36), vn(vec2(vW.x * 0.3, vW.y * 1.4)));
              float cliff = smoothstep(0.42, 0.68, 1.0 - clamp(N.y, 0.0, 1.0));
              vec3 surf = mix(grass, path, smoothstep(0.25, 0.82, vPath));
              surf = mix(surf, rock, cliff);
              float ndl = dot(N, normalize(uSun));
              float lit = ndl > 0.65 ? 1.10 : (ndl > 0.32 ? 0.96 : 0.76);
              vec3 col = surf * (0.48 + 0.52 * lit);
              if (uImpact.w > 0.01) {
                float gd = length(vW.xz - uImpact.xy) / max(0.2, uImpact.z);
                col += washColour(vec3(0.18, 0.56, 0.98)) * (1.0 - smoothstep(0.15, 1.35, gd)) * uImpact.w * 0.28;
              }
              col = lampLit(col, vW, N, 0.25);
              float fg = clamp(1.0 - exp(-vDist * uFogD * 0.92), 0.0, 1.0);
              float edge = smoothstep(19.0, 26.0, length(vW.xz));
              gl_FragColor = vec4(mix(col, uFog, clamp(max(fg, edge), 0.0, 1.0)), 1.0);
            }`,
        }),
      );
      hillMesh.renderOrder = -2;
      hillGroup.add(hillMesh);

      // Instanced Ghibli grass tufts (420 tufts, 1 draw call!)
      const tp = [], tu = [], ti = [];
      for (let b = 0; b < 4; b++) {
        const ang = (b / 4) * Math.PI + (b % 2) * 0.25;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const lean = (b - 1.5) * 0.05;
        const w0 = 0.095, h = 0.30 + (b % 2) * 0.07;
        const base = tp.length / 3;
        tp.push(-ca * w0, 0, -sa * w0, ca * w0, 0, sa * w0, lean * sa, h, -lean * ca);
        tu.push(0, 0, 1, 0, 0.5, 1);
        ti.push(base, base + 1, base + 2);
      }
      const tuftGeo = new THREE.InstancedBufferGeometry();
      tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3));
      tuftGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tu, 2));
      tuftGeo.setIndex(ti);

      const MAX_TUFTS = 420;
      const tPos = new Float32Array(MAX_TUFTS * 4);
      const tMeta = new Float32Array(MAX_TUFTS * 4);
      let cnt = 0, rngS = 918273;
      const rnd = () => { rngS = (rngS * 1664525 + 1013904223) >>> 0; return rngS / 4294967296; };
      for (let tries = 0; tries < 2200 && cnt < MAX_TUFTS; tries++) {
        const ang = rnd() * Math.PI * 2;
        const r = Math.sqrt(rnd()) * 14.5;
        const gx = Math.cos(ang) * r, gz = Math.sin(ang) * r;
        if (hillPathDist(HILL_SPOT.wx + gx, HILL_SPOT.wz + gz) < 0.35) continue;
        const sl = Math.hypot((hillHeightAt(gx + 0.4, gz) - hillHeightAt(gx - 0.4, gz)) / 0.8, (hillHeightAt(gx, gz + 0.4) - hillHeightAt(gx, gz - 0.4)) / 0.8);
        if (sl > 0.42) continue;
        const j = cnt * 4;
        tPos[j] = gx; tPos[j + 1] = hillHeightAt(gx, gz) - 0.02; tPos[j + 2] = gz; tPos[j + 3] = 0.82 + rnd() * 0.48;
        tMeta[j] = rnd() * Math.PI * 2; tMeta[j + 1] = rnd();
        cnt++;
      }
      tuftGeo.setAttribute('iPos', new THREE.InstancedBufferAttribute(tPos, 4));
      tuftGeo.setAttribute('iMeta', new THREE.InstancedBufferAttribute(tMeta, 4));
      tuftGeo.instanceCount = cnt;

      const grassMesh = new THREE.Mesh(
        tuftGeo,
        new THREE.ShaderMaterial({
          uniforms: grassU,
          side: THREE.DoubleSide,
          vertexShader: /* glsl */`
            attribute vec4 iPos, iMeta;
            uniform float uTime;
            uniform vec4 uImpact;
            varying float vH, vSeed, vDist, vPart;
            varying vec3 vW;
            void main() {
              float h = uv.y, yaw = iMeta.x;
              float cs = cos(yaw), sn = sin(yaw);
              vec3 lp = position * iPos.w;
              vec3 rp = vec3(lp.x * cs - lp.z * sn, lp.y, lp.x * sn + lp.z * cs);
              rp.x += sin(uTime * 2.1 + iPos.x * 0.45 + iPos.z * 0.35 + iMeta.y * 6.28) * 0.075 * h * h;
              vec2 fromImp = iPos.xz - uImpact.xy;
              float impD = length(fromImp);
              float part = (1.0 - smoothstep(uImpact.z * 0.55, uImpact.z * 1.18, impD)) * uImpact.w;
              if (part > 0.005) {
                vec2 outDir = impD > 1e-3 ? fromImp / impD : vec2(1.0, 0.0);
                rp.xz += outDir * (0.34 * part * h);
                rp.y *= (1.0 - 0.88 * part);
              }
              vec3 wp = iPos.xyz + rp;
              vH = h; vSeed = iMeta.y; vPart = part; vW = wp;
              vec4 mv = viewMatrix * vec4(wp, 1.0);
              vDist = length(mv.xyz);
              gl_Position = projectionMatrix * mv;
            }`,
          fragmentShader: /* glsl */`
            uniform vec3 uFog;
            uniform float uFogD;
            varying float vH, vSeed, vDist, vPart;
            varying vec3 vW;
            ${LAMP_GLSL}
            void main() {
              if (vPart > 0.88) discard;
              vec3 col = mix(vec3(0.20, 0.30, 0.05), mix(vec3(0.32, 0.45, 0.08), vec3(0.42, 0.53, 0.10), vSeed), smoothstep(0.15, 0.85, vH));
              col = lampLit(col, vW, vec3(0.0, 1.0, 0.0), 0.25);      // (lit as the ground under it is: a tuft has no side of its own)
              col = mix(col, uFog, clamp(1.0 - exp(-vDist * uFogD * 0.92), 0.0, 1.0));
              gl_FragColor = vec4(col, 1.0);
            }`,
        }),
      );
      grassMesh.frustumCulled = false;
      hillGroup.add(grassMesh);
      return true;
    } catch (err) {
      console.warn('Gym hill terrain load fallback:', err);
      return false;
    }
  }

  let curMode = 'light';
  let impactStr = 0;
  let impactX = 0, impactZ = 0, impactR = 4.5;

  function heightAt(x, z) {
    return curMode === 'hill' && hillReady ? hillHeightAt(x, z) : 0;
  }

  function surfaceColorAt(x, z, out) {
    if (curMode === 'hill' && hillReady) return hillSurfaceColorAt(x, z, out);
    const M = GYM_MODES[curMode] || GYM_MODES.light;
    out[0] = M.floorBase[0];
    out[1] = M.floorBase[1];
    out[2] = M.floorBase[2];
    return true;
  }

  function seatDummies() {
    for (const d of dummies) {
      const y = heightAt(d.pos.x, d.pos.z);
      d.pos.y = y;
      d.root.position.set(d.pos.x, y, d.pos.z);
    }
  }

  function setMode(modeId) {
    const M = GYM_MODES[modeId] || GYM_MODES.light;
    curMode = M.id;
    const isHill = curMode === 'hill' && hillReady;
    gymGroup.visible = !isHill;
    hillGroup.visible = isHill;

    skyU.uTop.value.set(...M.skyTop);
    skyU.uMid.value.set(...M.skyMid);
    skyU.uBot.value.set(...M.fog);

    if (!isHill) {
      floorU.uBase.value.set(...M.floorBase);
      floorU.uAlt.value.set(...M.floorAlt);
      floorU.uMinor.value.set(...M.gridMinor);
      floorU.uMajor.value.set(...M.gridMajor);
      floorU.uRing.value.set(...M.ringCol);
      floorU.uFog.value.set(...M.fog);
      floorU.uFogD.value = M.fogD;

      wallU.uBase.value.set(...M.wallBase);
      wallU.uAlt.value.set(...M.wallAlt);
      wallU.uLine.value.set(...M.wallLine);
      wallU.uTrim.value.set(...M.wallTrim);
      wallU.uFog.value.set(...M.fog);
      wallU.uFogD.value = M.fogD;
      wallU.uDark.value = M.isDark ? 1 : 0;
    }

    dummyBodyMat.color.setHex(M.isDark ? 0x6f7c8e : 0xc8bfa9);
    dummyAccentMat.color.setHex(M.isDark ? 0x4ca6ff : 0x2e78c2);
    dummyPadMat.opacity = M.isDark ? 0.52 : 0.36;
    seatDummies();
    return M;
  }

  function pulseImpact(pos, radius = 5.0, strength = 1.0) {
    impactX = Array.isArray(pos) ? pos[0] : pos.x;
    impactZ = Array.isArray(pos) ? pos[2] : pos.z;
    impactR = radius;
    impactStr = Math.max(impactStr, strength);
    for (const d of dummies) {
      const dist = Math.hypot(d.pos.x - impactX, d.pos.z - impactZ);
      if (dist < radius + 1.5) {
        const k = Math.max(0.25, 1 - dist / (radius + 2.0));
        d.hit([impactX, 0, impactZ], strength * k);
      }
    }
  }

  function update(dt, time) {
    grassU.uTime.value = time;
    if (impactStr > 0.001) {
      impactStr = Math.max(0, impactStr - dt * 1.15);
      floorU.uImpact.value.set(impactX, impactZ, impactR, impactStr);
      terrainU.uImpact.value.set(impactX, impactZ, impactR, impactStr);
      grassU.uImpact.value.set(impactX, impactZ, impactR, impactStr);
    } else {
      floorU.uImpact.value.w = 0;
      terrainU.uImpact.value.w = 0;
      grassU.uImpact.value.w = 0;
    }
    // Spring-damped hit recoil on training dummies
    for (const d of dummies) {
      const ax = -42 * d.tiltX - 6.5 * d.velX;
      const az = -42 * d.tiltZ - 6.5 * d.velZ;
      d.velX += ax * dt;
      d.velZ += az * dt;
      d.tiltX = Math.max(-0.55, Math.min(0.55, d.tiltX + d.velX * dt));
      d.tiltZ = Math.max(-0.55, Math.min(0.55, d.tiltZ + d.velZ * dt));
      d.pivot.rotation.set(d.tiltX, 0, d.tiltZ);
    }
  }

  function setDummiesVisible(v) {
    dummyGroup.visible = !!v;
  }

  return {
    object: stageGroup,
    dummies,
    hillOffset: [HILL_SPOT.wx, HILL_SPOT.wz],
    isHillReady: () => hillReady,
    getMode: () => curMode,
    heightAt,
    surfaceColorAt,
    loadHillTerrain,
    setMode,
    setDummiesVisible,
    pulseImpact,
    lamp: { at: lampU.at.value, colour: lampU.colour.value },
    update,
  };
}
