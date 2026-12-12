// town-tone.js
// Her picture's tone on the town. The user, 12 Dec 2026, sending an anime painting of a street (half-timbered houses
// over grey stone, a road of trodden sand with flags along the houses, a stone arch across it, warm sun and deep
// shade): "อยากให้โทน ออก มา แบบ นี้ เทอว่าจะได้ไหม", then of a trial with her picture's grey and one a little warmer:
// "ทดลองดูค่ะ". On town-city.html?tone=1 (begins with ภาพ) or ?tone=2 (begins with อุ่น), its 🎨 button going round:
//   grey   ภาพ   her picture's: the sun warm and strong, the shade deep and lilac grey (on level ground about a quarter
//               of the sun's light, where her picture has a fifth and the town had nearly a half), the distance hazy;
//               grey stone, dark timber, the plaster between the timbers grey like the stone, the clay roofs and the
//               shutters' paint quietened; the ways trodden sand down their middle, flags along the houses' fronts
//   warm   อุ่น   the same light and sand; the stone and the plaster warmed a little
//   off    เดิม   the town as it was (to compare)
// Nothing drawn changes, and nothing is made again: the lights' colours, the sky's and the fog's, the town's one material's
// colours (town-merged.js, TOWN_COLORS) and the ground's (town-city-ground.js made with tone: its light, the ways' sand).
// The grass, the cliffs and the land's sand keep their look in the sun (the ground is given the new light: TOWN_LIT).
//
//   TONE.on = true (town-merged.js), before the town is built: the paving's shade warmed as the ground's
//   const tone = createTownTone({ scene, sun, sunDir, hemi, sky, ground })
//     sun, hemi    the page's DirectionalLight and HemisphereLight; sunDir the sun's direction (unit, toward it)
//     sky          { canvas, texture }: the background's gradient, painted again for a look (the page's put back for off)
//     ground       world.townGround, made with tone (its .tone)
//   tone.set(name)     'grey' | 'warm' | 'off'
//   tone.name, tone.label(name), tone.next()   (the button: ภาพ → อุ่น → เดิม → ภาพ)

import * as THREE from 'three';
import { TOWN_COLORS, INDEX, TONE } from './town-merged.js';
import { TEX } from './town-textures.js';

// the light of her picture (measured from it: the sunlit sand #c7b793, the same sand in the shade #5a4c3b, warm brown;
// her stone lavender grey, darkest in the shade; the far off paler and bluer)
const LIGHT = {
  sun: { color: 0xffecd2, intensity: 3.0 },                        // a warm white, stronger than the town's
  hemi: { sky: 0xe6e6f2, ground: 0xa08a74, intensity: 0.85 },       // the shade: a cool sky, warm off the sand below
  shade: [1.30, 1.06, 0.78],                                        // and warm on the ground (the sunlit sand round it)
  sky: [[0, '#4378c4'], [0.55, '#86b2e4'], [1, '#d2e1ee']],         // her sky: a clear blue, pale at the haze
  fog: { color: 0xd2e1ee, near: 120, far: 1500 },                   // the far houses a little paler (the town's: 310 to 1250 m)
};

// the town's materials (town-wall-kit.js: STONES, PLAIN), as each look has them (sRGB)
const GREY = {
  stone: 0x9d9ea9, dressing: 0xb8b8c1, ashlar: 0xb2b2bb, paving: 0x9b9792, wetStone: 0x6d6c66, slate: 0x5d636c,
  plaster: 0xc1bbb2, plasterWhite: 0xcdc9c6, plasterGrey: 0xaeacab, plasterOchre: 0xbaa98e, plasterButter: 0xc0b08c,
  plasterPeach: 0xbca596, plasterMint: 0xa6aea2,
  timber: 0x473629, timberRed: 0x523a31, timberGrey: 0x544a42, wood: 0x6c5644, doorWood: 0x55392a,
  tileRed: 0x9a5546, tileOrange: 0xa6603f, tileOchre: 0x9f6a49, tileBrown: 0x62463a, shingles: 0x6f6152,
  shutterRed: 0x6d3d35, shutterBlue: 0x3f4c64, shutterGreen: 0x40543f, shutterYellow: 0x8c6e45,
};
const WARM = {
  stone: 0xaea595, dressing: 0xc2b9a9, ashlar: 0xbdb4a4, paving: 0xa29a8e, wetStone: 0x716e60, slate: 0x5f6169,
  plaster: 0xd0c3a9, plasterWhite: 0xdcd3c3, plasterGrey: 0xbeb7aa, plasterOchre: 0xc8a97f, plasterButter: 0xceb380,
  plasterPeach: 0xc8a387, plasterMint: 0xabb19b,
  timber: 0x4a3324, timberRed: 0x5a3527, timberGrey: 0x5a4e44, wood: 0x765a40, doorWood: 0x5a3b27,
  tileRed: 0xa64f36, tileOrange: 0xb25f37, tileOchre: 0xa96741, tileBrown: 0x684333, shingles: 0x766450,
  shutterRed: 0x7b382b, shutterBlue: 0x3d4f73, shutterGreen: 0x3d5940, shutterYellow: 0xa1733d,
};
const LOOKS = {
  grey: { label: 'ภาพ', light: LIGHT, colors: GREY, sand: 0xc7b793, band: 1.5 },
  warm: { label: 'อุ่น', light: LIGHT, colors: WARM, sand: 0xcdb98f, band: 1.5 },
  off: { label: 'เดิม' },
};
const ORDER = ['grey', 'warm', 'off'];

export function createTownTone({ scene, sun, sunDir, hemi, sky, ground }) {
  const G = ground && ground.tone;
  // the page's own, to put back for off
  const was = {
    sun: [sun.color.clone(), sun.intensity], hemi: [hemi.color.clone(), hemi.groundColor.clone(), hemi.intensity],
    fog: scene.fog ? [scene.fog.color.clone(), scene.fog.near, scene.fog.far] : null,
    sky: sky ? sky.canvas.getContext('2d').getImageData(0, 0, sky.canvas.width, sky.canvas.height) : null,
    colors: TOWN_COLORS.map((c) => c.clone()),
    ground: G ? { pave: G.pave.clone(), kerb: G.kerb.clone() } : null,
  };
  // what the sun and the sky's fill give level ground (linear; on paving with the shade's warmth, t): the ground's
  // colours are as she sees them in the sun
  const levelLight = (t = [1, 1, 1]) => {
    const s = sun.color, h = hemi.color, k = sun.intensity * Math.max(sunDir.y, 0) / Math.PI, f = hemi.intensity / Math.PI;
    return [s.r * k + h.r * f * t[0], s.g * k + h.g * f * t[1], s.b * k + h.b * f * t[2]];
  };
  const paintSky = (stops) => {
    const c = sky.canvas, g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, c.height);
    for (const [o, col] of stops) gr.addColorStop(o, col);
    g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
    sky.texture.needsUpdate = true;
  };
  const tone = {
    name: 'off',
    label: (n) => LOOKS[n].label,
    next() { return ORDER[(ORDER.indexOf(tone.name) + 1) % ORDER.length]; },
    set(name) {
      const L = LOOKS[name] || LOOKS.off;
      tone.name = LOOKS[name] ? name : 'off';
      if (L.light) {
        const l = L.light;
        sun.color.setHex(l.sun.color); sun.intensity = l.sun.intensity;
        hemi.color.setHex(l.hemi.sky); hemi.groundColor.setHex(l.hemi.ground); hemi.intensity = l.hemi.intensity;
        if (scene.fog) { scene.fog.color.setHex(l.fog.color); scene.fog.near = l.fog.near; scene.fog.far = l.fog.far; }
        if (sky) paintSky(l.sky);
      } else {
        sun.color.copy(was.sun[0]); sun.intensity = was.sun[1];
        hemi.color.copy(was.hemi[0]); hemi.groundColor.copy(was.hemi[1]); hemi.intensity = was.hemi[2];
        if (scene.fog && was.fog) { scene.fog.color.copy(was.fog[0]); scene.fog.near = was.fog[1]; scene.fog.far = was.fog[2]; }
        if (sky && was.sky) { sky.canvas.getContext('2d').putImageData(was.sky, 0, 0); sky.texture.needsUpdate = true; }
      }
      TOWN_COLORS.forEach((c, i) => c.copy(was.colors[i]));
      if (L.colors) for (const [n, hex] of Object.entries(L.colors)) if (n in INDEX) TOWN_COLORS[INDEX[n]].setHex(hex);
      if ('wallStone' in INDEX) TOWN_COLORS[INDEX.wallStone].copy(TOWN_COLORS[INDEX.stone]);     // (the walls' stone is `stone`, drawn apart)
      if (TEX.on) TEX.apply();                                  // (a textured stone takes the town's colour: town-textures.js)
      const shade = L.light ? L.light.shade : [1, 1, 1];
      TONE.shade.value.set(...shade);
      if (G) {
        G.shade.set(...shade);
        G.lit.set(...levelLight());
        G.litPaved.set(...levelLight(shade));
        G.ways.value = L.sand ? 1 : 0;
        if (L.sand) { G.sand.setHex(L.sand, THREE.NoColorSpace); G.band.value = L.band; }
        G.pave.copy(L.colors ? TOWN_COLORS[INDEX.paving] : was.ground.pave);
        G.kerb.copy(L.colors ? TOWN_COLORS[INDEX.dressing] : was.ground.kerb);
      }
      return tone.name;
    },
  };
  return tone;
}
