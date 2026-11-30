/* ==========================================================================
   cave-water.js  —  the water of a room of the caves' kit: its pools, its streams, its falls

     const water = await createCaveWater({ bin, mesh, scale, sprite, kind, fog, fogDensity, haze })
       bin, mesh   the room's baked file and where its water lies in it (bin.water of the room's json: tools/make-cave-room.py)
       scale       what the baked light was divided by (bin.lightScale)
       sprite      { uSprPos, uSprCol }: the one light that moves (cave-light.js' uniforms, shared)
       kind        the water's kind by a word (WATERS, below: "clear", "dark", "glow", "calm", "brook", "lava"), or its own
                   colours; a kind may also set how much of the game's net of light (net), shore foam (foamy), churn under a
                   fall (churn: how far round its foot), white on its fast water (rush), restless shimmer (shimmer), pace
                   (pace: how fast everything on it moves) and give-back at a low angle (mirror) it has, each 1 for the game's own
       cells       the anime cell picture, if the caller has one already (anime-cells.js); else one is made, once for all rooms
       haze        the room's mist in its clefts (cave-haze.js; null: none): the water's own colour and what it adds veiled by
                   it as the ground is (what shows through it is the ground's, veiled already)
     group.add(water.object);      every frame: water.update(dt)
     water.ripple(x, y, z, strength, radius, mode)      something touches the water at that height (her step, a splash)

   One job: to draw whatever water the bake laid (it decides where water lies: a pool fills its hollow, a stream runs in
   its bed, a fall hangs from a lip to a foot), AS THE GAME'S OWN WATER LOOKS (stylized-water.js, stylized-waterfall.js).
   That module cannot be a cave's as it is: it reads its depth from the open land's one picture of heights, takes its
   light and its mirror from the sky and the sun, and makes its waves on one level square. So its LOOK is here, fed by
   what a cave has instead: the depth, the flow and the bed's slope the bake laid on the water's own mesh, and the light
   baked on it (the lamps, with their shadows) with the sprite's. What is the game's, by the game's own lines and numbers:
     the surface   the colours by depth (pale green at the very edge, turquoise, blue, deep blue), their bands broken a
                   little; clear at the shore (the bed and her legs show), the bed lost a hand's depth further in; the net
                   of light on the shallows, carried down a stream at the water's own pace; the fine restless shimmer of
                   the surface; foam along the shore (an uneven lip that comes and goes, a wash behind it, a second line
                   further out that slides in and out), as wide on a steep bank as on a beach; white streaks only where a
                   stream runs fast; winking sparks; a splash's ring of foam that opens and tears, a step's soft ring
     a fall        clear turquoise at its sides, bluer in its middle, a pale band down each side, long pale cells and
                   white streaks sliding down it, whiter toward its foot, ragged sides that wander. ONE OF A CURTAIN (its
                   width baked under 0: falls side by side round a brimming basin, since 30 Nov 2026): no sides and no
                   bands, all of it its middle, and its pattern laid by its uv.x, metres round the middle it falls round,
                   so the falls of one round join as one sheet
     its foot      a sheet of white foam carried outwards, its gaps widening until it tears into threads
   What is the cave's own: its light (nothing is brighter than what falls on it: the baked light, and the sprite's, of
   which the water itself takes half, its colours being bright ones made for daylight; "glow" water gives a little of its
   own), what the surface gives back at a low angle (the dark and the lamps' light, not a sky), the sprite's spark on it;
   and a brook's foam: where the water is narrow the bake eases the slope it hands on, so the foam stays a thin lip, and
   running water has no second line sliding in and out (a metre of brook under a river's foam was all foam).
   ONE SET OF NUMBERS: the colours of the "clear" kind are the game's (WATER_LOOK), the amounts are the game's own
   uniforms (WATER_TUNE, FALL_TUNE: the very objects, so the game's water tuner moves this water too), the painted foam
   is the game's one picture. A change to the game's water's LINES is not followed by itself: bring it here by hand.
   ITS FALLS HIDE WHAT IS FAR BEHIND THEM (since 30 Nov 2026; the user, at the moon cathedral's fountain: "เหมือนจะมีบัก
   ภาพทะลุนะ"): the water is drawn see-through and writes no depth, all of a room's in one mesh in the order the bake laid
   it, so a fall far behind (the terraced falls by the south stair, 30 to 50 m behind the fountain) was drawn OVER a
   nearer fall laid before it, and the mist and the lamps' glow (drawn after the water) over every fall: through the
   fountain's curtain the far falls showed as pale boxes. So the falls are drawn once more before anything, into depth
   alone (FALL_DEPTH_VS, FALL_DEPTH_FS), where a fall is at least two thirds of itself by the very fades its colour has
   (the sides of a fall that is no curtain, its lip, its foot), and that depth lies FALL_BEHIND metres further from the
   eye than the fall, at the same place on the screen: what is further behind it than that is not drawn there; a fall's
   own spray, smoke and foam round its foot, within a few metres of it, and a curtain's falls over one another, show
   as they did. Each fall's own colour, and the water's own shader, as it was.
   Not here: the game's "anime" water (WATER_TUNE.anime), its picture of what is under and its mirror (two more drawings
   of the room), waves that travel, the foam trail of wading, drops, spray and mist (the air and things: another piece).
   Mobile-safe: no uniform arrays, no loops; two pictures (the painted foam, the anime cells).
   ========================================================================== */
import * as THREE from 'three';
import { _internal } from './stylized-nature.js';
import { WATER_LOOK, WATER_TUNE, loadFoamTexture } from './stylized-water.js';
import { FALL_TUNE } from './stylized-waterfall.js';
import { createAnimeCells } from './anime-cells.js';
import { HAZE_VS, HAZE_FS } from './cave-haze.js';

const { NOISE, rgb } = _internal;

// a room's water by a word (a room's description: "water"); add a kind here and every room may ask for it
//   edge .. abyss   the colours by depth        foam, cell   its white, and the light net's colour
//   clear           1: as clear as the game's (the bed shows at the shore); toward 0: less and less of the bed
//   glow            light of its own (0: none)
//   mist, mistThick what rises where its falls land (cave-mist.js), if not white spray: its colour, how thick (lava: smoke)
//   embers          how many embers rise off it at once (cave-embers.js; lava's), in its foam's colour
export const WATERS = {
  clear: { edge: '#66db9e', ...WATER_LOOK, clear: 1.0, glow: 0.0 },                                                                              // the game's own colours
  dark: { edge: '#2e6b62', shallow: '#2a6672', mid: '#143f54', deep: '#081d2e', abyss: '#050f1a', foam: '#d2e8ee', cell: '#86c6c4', clear: 0.4, glow: 0.0 },     // still and deep: little of the bed shows
  glow: { edge: '#a5f7d5', shallow: '#86f2e2', mid: '#3ccadb', deep: '#1d83b4', abyss: '#17689a', foam: '#f6fffb', cell: '#d6fff5', clear: 1.0, glow: 0.2 },     // faintly its own light
  // one even green from its shore to its deep, as the stream in her picture of a green hall (29 Nov 2026: "น้ำดูไม่เป็นผืน
  // เดียวกันเลย"): a pool and the stream out of it the same water; little of the bed shows; the net of light faint, the
  // foam along the shore a thin lip, the churn under a fall close round its foot
  calm: { edge: '#4b8f80', shallow: '#348478', mid: '#2d7a72', deep: '#28706c', abyss: '#246868', foam: '#dff2ea', cell: '#8fd6c4', clear: 0.45, glow: 0.0, net: 0.35, foamy: 0.45, churn: 0.6 },
  // clear in its shallows, dark in its deeps: a brook over sand and shingle (the guardians' gate, 29 Nov 2026: the user, of
  // "calm" there: one flat green, no shallow and no deep to it; she chose "ใสตรงตื้น เข้มตรงลึก"). As clear as the game's own
  // at the shore, the bed and her legs seen through it; its colours the game's ladder turned toward the caves' green; its
  // rapids whiter (rush)
  brook: { edge: '#8fe0bd', shallow: '#56c4ab', mid: '#2b9590', deep: '#1a6672', abyss: '#124a5c', foam: '#f2fbf6', cell: '#c2f3e2', clear: 1.0, glow: 0.0, net: 0.8, foamy: 0.8, churn: 0.85, rush: 1.3 },
  // molten rock (the throne hall of fire, 30 Nov 2026: "ขอแบบจัดหนักจัดเต็มอลัง เล่นใหญ่เห็นแล้วต้องร้อง wow"): a dark crust
  // over fire, the net of light its glowing cracks, carried at a crawl; its lip a bright molten rim; its falls a curtain of
  // fire; its own light strong; nothing of its bed seen; thick: little shimmer, slow, giving back nothing of the dark
  lava: { edge: '#ffd36a', shallow: '#ff6a1a', mid: '#c2360f', deep: '#7a1a08', abyss: '#3a0c04', foam: '#ffc23a', cell: '#ffb040', clear: 0.0, glow: 1.0, net: 2.4, foamy: 1.3, churn: 0.7, rush: 0.8, shimmer: 0.25, pace: 0.35, mirror: 0.15, mist: '#5a2a16', mistThick: 0.28, embers: 320 },
};

let sharedCells = null;       // (one for every room: 256 x 256, made in a moment)
const RINGS = 6;
const ringNames = (l) => Array.from({ length: RINGS }, (_, i) => 'uRing' + l + i).join(', ');

const vertexFor = (haze) => /* glsl */`
attribute vec4 aInfo;
attribute vec4 aLight;
uniform float uScale;
varying vec3 vW, vL;
varying vec4 vI;
varying vec2 vUv;
varying float vD;${haze ? HAZE_VS : ''}
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vI = aInfo; vUv = uv; vL = aLight.rgb * uScale;
  vec4 mv = viewMatrix * w;
  vD = length(mv.xyz);${haze ? `
  vHaze = hazeAlong(cameraPosition, (w.xyz - cameraPosition) / max(vD, 1e-3), vD);      // (the mist in the room's clefts)` : ''}
  gl_Position = projectionMatrix * mv;
}`;
const fragmentFor = (haze) => /* glsl */`
${NOISE}
uniform sampler2D uFoamMap, uCells;
uniform float uTime, uGlow, uSee, uClearK, uFogD, uFoamMapOn;
uniform float uCaustic, uCausticScale, uShimmer, uSpeed, uReflect, uClear, uFoamAmt, uGlint, uShore, uBrushScale, uStepRing, uRim, uCellAmt;      // the game's own (WATER_TUNE, FALL_TUNE)
uniform float uNetK, uFoamK, uChurnK, uRushK;               // the kind's own share of them (net, foamy, churn, rush: 1 the game's)
uniform float uShimK, uPaceK, uMirK;                        // (shimmer, pace, mirror: 1 the game's)
uniform vec3 uEdge, uShallow, uMid, uDeep, uAbyss, uFoam, uCell, uFogCol;
uniform vec4 uSprPos;
uniform vec3 uSprCol;
uniform vec4 ${ringNames('A')};      // where (x, y, z), born (s)
uniform vec4 ${ringNames('B')};      // how far its soft ring goes, how long it lives, how far its foam reaches (0: none)
varying vec3 vW, vL;
varying vec4 vI;
varying vec2 vUv;
varying float vD;${haze ? HAZE_FS : ''}
// the painted foam, sampled without a seam (the game's: stylized-water.js)
float paintedFoam(vec2 uv) {
  vec2 a = fract(uv), b = fract(uv + vec2(0.47, 0.53));
  vec2 ea = smoothstep(vec2(0.0), vec2(0.08), min(a, 1.0 - a));
  vec2 eb = smoothstep(vec2(0.0), vec2(0.08), min(b, 1.0 - b));
  return max(texture2D(uFoamMap, a).r * ea.x * ea.y, texture2D(uFoamMap, b).r * eb.x * eb.y * 0.55);
}
#if PART == 0
vec2 hash22(vec2 p) { return vec2(hash2(p), hash2(p + 37.31)); }
// a bright wandering line wherever the noise crosses its middle: two of these, crossed, are the net of light on a shallow bed
float ridge(vec2 p) { return 1.0 - abs(noise2(p) * 2.0 - 1.0); }
float lightNet(vec2 cp, float t) { return ridge(cp * 0.9) * ridge(cp * 1.5 + vec2(4.7, -t * 0.1)); }
// something touched the water. x: white foam, y: paler water. A splash throws out the game's ring of foam (a pale disc
// with thick foam round it, that spreads, opens in its middle, thins to a lace and breaks into flecks); every touch a
// soft ring that widens and dies. Only on the water at that height (a room has waters over one another)
vec2 ring(vec4 a, vec4 b) {
  float age = uTime - a.w;
  if (b.x <= 0.0 || age < 0.0 || age > b.y || abs(vW.y - a.y) > 0.35) return vec2(0.0);
  float k = age / b.y;
  vec2 d = vW.xz - a.xz;
  float far = length(d), dd = far - b.x * (0.25 + 1.4 * k);
  vec2 res = vec2(0.0, exp(-dd * dd / 0.012) * (1.0 - k) * (1.0 - k) * 0.7);
  float q = far / max(b.z * (0.4 + 0.6 * (1.0 - (1.0 - k) * (1.0 - k))), 0.001);          // (fast at first, then slowing)
  if (b.z > 0.0 && q < 1.1) {
    float ang = atan(d.y, d.x) / 6.2831853 + 0.5;
    vec2 c = texture2D(uCells, vec2(ang * 3.0 + fract(a.x * 0.37), q * 0.45 + fract(a.z * 0.37))).rg;
    float gap = 0.08 + 0.36 * smoothstep(0.15, 1.0, q) + 0.34 * k * k;
    float lace = max(smoothstep(gap - 0.03, gap + 0.03, c.r), 1.0 - smoothstep(0.2, 0.3, q));
    float hole = 0.75 * smoothstep(0.25, 1.0, k);                                      // the middle clears first
    lace *= smoothstep(hole - 0.12, hole + 0.04, q + (c.g - 0.3) * 0.2);
    lace *= 1.0 - smoothstep(0.85, 1.0, q + (c.g - 0.3) * 0.3);                         // a ragged rim
    lace *= 1.0 - smoothstep(0.82, 1.0, k);
    res = vec2(lace, max(res.y, (1.0 - smoothstep(0.3, 0.5, q)) * (1.0 - smoothstep(0.2, 0.7, k)))) ;
  }
  return res;
}
#elif PART == 2
float churnCells(vec2 q) { return min(texture2D(uCells, q * 0.085).r, texture2D(uCells, q * 0.17 + vec2(0.37, 0.11)).r * 1.25); }
#endif
void main() {
  vec3 L = vL;
  vec3 sd = uSprPos.xyz - vW; float sk = length(sd) / max(uSprPos.w, 1e-3);
  vec3 spr = uSprCol * (uSprPos.w > 0.0 ? (1.0 - smoothstep(0.0, 1.0, sk)) / (1.0 + 9.0 * sk * sk) : 0.0);
  vec3 lit = L + spr * 0.5 + uGlow, col, add = vec3(0.0);      // (water takes half a near light: the rest goes on into it. Its colours are bright ones, made for daylight)
  L += spr;                                                    // (foam and falling water take it whole)
  float alpha;
#if PART == 0
  // ---- the surface
  float d = vI.x;
  if (d < -0.02) discard;
  vec2 xz = vW.xz, flow = vI.yz;
  float speed = length(flow), t = uTime * uSpeed * uPaceK;
  vec3 V = normalize(cameraPosition - vW);
  float open = smoothstep(0.02, 0.3, d);

  // which way the surface faces: a fine restless shimmer, and small waves crossing one another (sines, not noise: no lattice)
  vec2 shimmer = (vec2(noise2(xz * 2.6 + vec2(1.0, -t * 0.12)), noise2(xz * 2.6 + vec2(5.0, t * 0.1))) - 0.5) * 1.6 * uShimmer * uShimK * open;
  vec2 pw = xz + vec2(noise2(xz * 0.7 + t * 0.05), noise2(xz * 0.7 + 9.0 - t * 0.05)) * 0.35;
  float a0 = dot(pw, vec2(0.97, 0.26)) * 19.0 + t * 1.9, a1 = dot(pw, vec2(-0.50, 0.87)) * 23.0 - t * 2.3;
  float a2 = dot(pw, vec2(0.20, -0.98)) * 29.0 + t * 2.9, a3 = dot(pw, vec2(-0.88, -0.47)) * 17.0 - t * 1.7;
  float a4 = dot(pw, vec2(0.65, -0.76)) * 33.0 + t * 3.1, a5 = dot(pw, vec2(-0.12, 0.99)) * 27.0 - t * 2.6;
  vec2 rip = vec2(0.97, 0.26) * cos(a0) + vec2(-0.50, 0.87) * cos(a1) + vec2(0.20, -0.98) * cos(a2)
           + vec2(-0.88, -0.47) * cos(a3) + vec2(0.65, -0.76) * cos(a4) + vec2(-0.12, 0.99) * cos(a5);
  shimmer += rip * 0.075 * uShimmer * uShimK * (1.0 - smoothstep(22.0, 55.0, vD)) * open;
  vec3 N = normalize(vec3(-shimmer.x, 1.0, -shimmer.y));

  // the net of light on the bed. Still water: it wanders slowly. A stream: carried at the water's own pace, two takes of
  // it half a cycle apart faded over one another (each runs a moment and begins again unseen), so it travels without end
  // and is never pulled out of shape, though the water runs faster in its middle than at its banks
  float ph0 = fract(uTime * 0.4 * uPaceK), ph1 = fract(uTime * 0.4 * uPaceK + 0.5), w0 = 1.0 - abs(2.0 * ph0 - 1.0);
  vec2 bent = (vec2(noise2(xz * 0.5 + 2.0), noise2(xz * 0.5 + 9.0)) - 0.5) * 1.6 + N.xz * 0.5 - vec2(0.6, 0.8) * t * 0.035 * uCausticScale;
  float net = mix(lightNet((xz - flow * (ph1 - 0.5) * 2.5) * uCausticScale + bent, t), lightNet((xz - flow * (ph0 - 0.5) * 2.5) * uCausticScale + bent, t), w0);
  net = 0.3 + (net - 0.3) * mix(1.0, 1.0 / sqrt(w0 * w0 + (1.0 - w0) * (1.0 - w0)), clamp(speed * 3.0, 0.0, 1.0));      // (a blend is blander than either)
  float caustic = smoothstep(0.45, 1.0, net) * smoothstep(0.05, 0.3, d) * (1.0 - smoothstep(0.9, 1.7, d)) * uNetK;

  // the water's own colour, thicker with depth (soft painted bands): the depth ladder
  float dn = d + (noise2(xz * 0.55) - 0.5) * 0.22 + (noise2(xz * 1.9) - 0.5) * 0.07;
  vec3 body = mix(uEdge, uShallow, smoothstep(0.0, 0.3, dn));
  body = mix(body, uMid, smoothstep(0.1, 0.9, dn));
  body = mix(body, uDeep, smoothstep(0.5, 1.7, dn));
  body = mix(body, uAbyss, smoothstep(1.2, 3.0, dn));
  body += uCell * caustic * uCaustic * 0.3;
  body += uEdge * (1.0 - smoothstep(0.05, 0.85, dn)) * 0.09 * smoothstep(0.0, 0.05, d);      // light through the thin water at the edge
  float cover = mix(uSee, 0.95, smoothstep(0.0, uClear * uClearK, d));
  col = body * lit;
  alpha = cover;
  add = uCell * lit * caustic * uCaustic * 0.55 * (1.0 - 0.6 * cover);                        // the net's light on the bed, seen through the water

  // what the surface gives back at a low angle: the dark overhead and the light that falls here (no sky to mirror)
  float fres = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 3.0);
  float mir = clamp(fres * uReflect * 2.4, 0.0, 0.6) * smoothstep(0.0, 0.15, d) * uMirK;
  col = mix(col, uFogCol * 0.8 + lit * 0.34, mir);
  alpha = mix(alpha, 1.0, mir * 0.75);
  // the sprite's light caught on the small waves
  float spark = pow(max(dot(N, normalize(sd / max(length(sd), 1e-3) + V)), 0.0), 120.0);
  add += spr * spark * (0.25 + 3.0 * uGlint) * smoothstep(0.1, 0.35, d);

  float white = 0.0;
  // foam along the shore. Its bands are laid out in metres of DEPTH; on a steep bank those are a few centimetres of
  // ground, a hairline, so the depth is measured as if the bed sloped no steeper than a beach (the bed's slope: baked)
  float shoreDepth = d * clamp(0.12 / max(vI.w, 0.001), 0.22, 1.0);
  float shoreMask = (1.0 - smoothstep(0.22, 0.42, shoreDepth)) * smoothstep(-0.012, 0.022, d);
  if (shoreMask > 0.001) {
    vec2 fw = xz - vec2(0.6, 0.8) * t * 0.045;
    float broad = noise2(fw * 1.7 + vec2(t * 0.04, 2.0));
    float detail = noise2(fw * 6.0 + vec2(7.0, -t * 0.055));
    float broken = smoothstep(0.24, 0.47, broad * 0.72 + detail * 0.28);
    float surge = 0.5 + 0.5 * sin(t * 1.3 + noise2(xz * 0.25) * 2.0);
    float edgeDepth = shoreDepth + (broad - 0.5) * 0.024 + (detail - 0.5) * 0.008;
    float aa = max(fwidth(edgeDepth), 0.0015);
    // the tip is a soft, uneven lip: its width changes along the shore and it breaks into pieces
    // (running water has no swell: its lip is thinner and fainter than a pool's, and nothing slides in and out)
    float run = smoothstep(0.1, 0.5, speed);
    float lipW = (0.016 + 0.022 * broad + 0.010 * surge) * (1.0 - 0.45 * run);
    float contact = 1.0 - smoothstep(0.0, lipW + aa * 1.5, abs(edgeDepth - (0.028 + 0.012 * surge)));
    contact *= smoothstep(0.34, 0.62, broad * 0.6 + detail * 0.4 + 0.12 * surge) * (1.0 - 0.3 * run);
    // a faint wet wash behind the tip, so the edge dissolves; and a second line further out, in and out with the swell
    float wash = (1.0 - smoothstep(0.02, 0.11, edgeDepth)) * smoothstep(-0.004, 0.012, edgeDepth) * (1.0 - 0.5 * run);
    float pulse = 1.0 - smoothstep(0.016, 0.055 + aa, abs(edgeDepth - (0.04 + 0.13 * (1.0 - surge))));
    pulse *= smoothstep(0.2, 0.6, surge) * uShore * (1.0 - run);
    vec2 shoreUV = xz * uBrushScale + vec2(0.0, edgeDepth * 2.8 - t * 0.038) + vec2(broad, detail) * 0.035;
    float shoreBrush = mix(broken, smoothstep(0.08, 0.65, paintedFoam(shoreUV)), uFoamMapOn);
    float foam = contact * (0.45 + 0.55 * shoreBrush) * (0.5 + 0.5 * broken) + pulse * shoreBrush * 0.25 + wash * (0.06 + 0.10 * broken) * (0.4 + 0.6 * surge);
    white = max(white, min(0.9, foam * shoreMask * uFoamAmt * uFoamK));
  }
  // white streaks where a stream runs fast (a steep stretch), carried as the net is
  float fast = smoothstep(0.6, 1.5, speed) * open;
  if (fast > 0.001) {
    float s0 = paintedFoam((xz - flow * (ph0 - 0.5) * 2.5) * uBrushScale), s1 = paintedFoam((xz - flow * (ph1 - 0.5) * 2.5) * uBrushScale + 0.37);
    white = max(white, min(0.95, smoothstep(0.25, 0.7, mix(s1, s0, w0)) * fast * 0.75 * uRushK));
  }
  // rounded winking sparks
  vec2 gp = (xz + (vec2(noise2(xz * 0.65 + 2.0), noise2(xz * 0.65 + 8.0)) - 0.5) * 0.9) * 3.2;
  vec2 gi = floor(gp), gf = fract(gp) - 0.5;
  float gh = hash2(gi);
  vec2 go = gf - (hash22(gi + 5.0) - 0.5) * 0.6;
  white = max(white, exp(-dot(go * vec2(14.0, 24.0), go * vec2(14.0, 24.0))) * pow(max(0.0, sin(uTime * 1.3 + gh * 60.0)), 8.0) * step(0.82, gh) * smoothstep(0.15, 0.4, d) * uGlint);
  // what touched it
  vec2 rings = ${Array.from({ length: RINGS }, (_, i) => `ring(uRingA${i}, uRingB${i})`).reduce((a, b) => `max(${a}, ${b})`)};
  rings *= min(uStepRing, 1.5) * smoothstep(0.0, 0.04, d);
  col = mix(col, uCell * lit, clamp(rings.y * 0.55, 0.0, 0.8));
  white = max(white, rings.x * 0.95);

  col = mix(col, uFoam * (L + uGlow + 0.04), clamp(white, 0.0, 1.0));
  float shore = smoothstep(-0.02, 0.008, d);
  alpha = max(alpha, white * 0.94) * shore;
  add *= shore;
#elif PART == 1
  // ---- a fall: the game's falling sheet (stylized-waterfall.js), on a sheet the bake hung from the lip to the foot
  bool curtain = vI.x < 0.0;                                                      // (one of a curtain: no sides, its uv.x metres round)
  float x = curtain ? 0.5 : vUv.x, y = clamp(vUv.y / (vI.w > 0.0 ? vI.w : 3.0), 0.0, 1.0), t = uTime * uPaceK;
  float edge = abs(x - 0.5) * 2.0;
  // ragged sides that wander as the water falls
  float wob = (noise2(vec2(y * 4.0 - t * 1.6, 1.0)) - 0.5) * 0.22 + (noise2(vec2(y * 13.0 - t * 3.0, 0.0)) - 0.5) * 0.08;
  float side = 1.0 - smoothstep(0.8 + wob, 0.97 + wob, edge);
  if (side < 0.01) discard;
  float fallP = y + y * y * 1.4;                                                  // (it speeds up: all is stretched toward the foot)
  vec2 fp = vec2(curtain ? vUv.x : x * vI.x, fallP * 14.0);                      // (across in metres; down, as on the game's own fall)
  float s1 = noise2(vec2(fp.x * 1.7, fp.y * 0.22 - t * 2.4));
  float s2 = noise2(vec2(fp.x * 4.3 + 7.0, fp.y * 0.45 - t * 3.8));
  // clear turquoise where it is thin (lip, sides), deeper blue where it is thick
  float thick = (1.0 - edge * edge) * (0.55 + 0.45 * smoothstep(0.0, 0.5, y));
  vec3 body = mix(uShallow, uMid, thick);
  body = mix(body, uDeep, smoothstep(0.55, 0.9, thick) * (1.0 - smoothstep(0.3, 0.85, y)) * 0.6);
  vec3 litF = L * 1.2 + 0.1 + uGlow;                                              // (falling water catches what light there is)
  col = body;
  // long pale cells sliding down inside it, and a band of light down each side
  vec2 cs = texture2D(uCells, vec2(fp.x * (curtain ? 0.33 : 0.11), fp.y * 0.012 - t * 0.14)).rg;      // (a curtain is short: its cells drawn thinner, so they are long)
  float cell = 1.0 - smoothstep(0.24, 0.29, cs.r + (s2 - 0.5) * 0.06);
  col = mix(col, mix(col, uShallow * 1.12, 0.6) + 0.05, cell * uCellAmt * smoothstep(0.02, 0.2, y));
  float band = smoothstep(0.6, 0.66, edge - wob * 0.7 + (s1 - 0.5) * 0.14);
  col = mix(col, mix(uShallow * 1.1, uFoam, 0.5), band * uRim * 0.8);
  // white streaks: the painted foam pulled out lengthways, whiter toward the foot
  float brush = paintedFoam(vec2(fp.x * 0.55 + (s1 - 0.5) * 0.08, fp.y * 0.016 - t * 0.16));
  brush = max(brush, paintedFoam(vec2(fp.x * 0.9 + 0.23, fp.y * 0.024 - t * 0.27)) * 0.8);
  brush = mix(smoothstep(0.55, 0.85, s1 * 0.6 + s2 * 0.4), smoothstep(0.12, 0.65, brush), uFoamMapOn);
  float whiteness = clamp(brush * (0.35 + smoothstep(0.15, 1.0, y) * 0.75) + smoothstep(0.55, 1.0, y) * 0.35, 0.0, 0.95);
  col = mix(col, uFoam, whiteness);
  col = mix(col, uFoam, (1.0 - smoothstep(0.0, 0.06, y)) * 0.5 * (1.0 - edge));      // the glassy roll over the lip
  col *= litF;
  alpha = side * smoothstep(0.0, 0.03, y) * (1.0 - smoothstep(0.95, 1.0, y)) * mix(mix(0.75, 1.0, thick), 1.0, whiteness);
#else
  // ---- its foot: the game's churn (stylized-water.js), a sheet of white foam carried outwards from where the water
  // lands, with gaps of every size that widen as it travels until it tears into threads and flecks
  vec2 p = vW.xz - vI.yz;
  float R = max(vI.w * uChurnK, 0.001), r = length(p) / R;
  vec2 e = p * (5.0 / R), dir = p / max(length(p), 0.001);                        // (laid out as on a fall whose churn is five metres across)
  float sp = mix(1.6, 0.35, smoothstep(0.0, 1.0, r));
  float f1 = fract(uTime * 0.25), f2 = fract(uTime * 0.25 + 0.5), w1 = 1.0 - abs(2.0 * f1 - 1.0);
  vec2 warp = (vec2(noise2(e * 0.35 + uTime * 0.04), noise2(e * 0.35 + 7.0 - uTime * 0.04)) - 0.5) * 0.9;
  float c = mix(churnCells(e - dir * sp * (f2 - 0.5) * 4.0 + warp + 3.7), churnCells(e - dir * sp * (f1 - 0.5) * 4.0 + warp), w1);
  c = 0.3 + (c - 0.3) / sqrt(w1 * w1 + (1.0 - w1) * (1.0 - w1));                  // a blend is blander than either: put the contrast back
  float swell = sin(pow(r, 0.72) * 15.0 - uTime * 2.2) * (1.0 - r);               // slow swells of thicker foam rolling out
  float gap = 0.02 + 0.4 * smoothstep(0.25, 1.0, r) + (noise2(e * 0.22 + vec2(0.0, -uTime * 0.05)) - 0.5) * 0.14 - 0.04 * swell;
  float foam = smoothstep(gap - 0.05, gap + 0.05, c);
  foam = max(foam, 1.0 - smoothstep(0.16, 0.3, r + (noise2(e * 0.6 + 1.0) - 0.5) * 0.14));            // solid boil right under the fall
  foam *= 1.0 - smoothstep(0.75, 1.0, r + (noise2(e * 0.5 + 2.0 + uTime * 0.03) - 0.5) * 0.45);     // a ragged, wandering rim
  float pale = (1.0 - smoothstep(0.25, 0.75, r)) * 0.5;                           // paler water under it
  col = mix(mix(uShallow * 1.2, uFoam, 0.6), uFoam, foam) * (L * 1.2 + 0.1 + uGlow);
  alpha = max(foam * 0.96, pale);
#endif
  float fogK = clamp(1.0 - exp(-vD * uFogD), 0.0, 0.88);
  col = mix(col, uFogCol, fogK);${haze ? `
  float hazeV = hazeK(vW);      // (the mist: over the water's own colour and what it adds; what shows through is veiled already)
  col = mix(col, hazeMist(vL), hazeV); add *= 1.0 - hazeV;` : ''}
  gl_FragColor = vec4(col * alpha + add * (1.0 - fogK), alpha);      // (light added over what shows through: the blend takes colour already times alpha)
}`;

// ITS FALLS HIDE WHAT IS FAR BEHIND THEM (the header): into depth alone, FALL_BEHIND m further from the eye than the fall
// (each point moved along its own line from the eye: the same place on the screen; a point behind the eye left as it is),
// only where the fall hides what is behind it, by the very fades its colour has (its sides, if it is no curtain; its lip;
// its foot). Its alpha is that times at least 0.75 (thin water at its lip and sides): so at FALL_HIDES of it, it is at
// least half of what is seen there. FALL_BEHIND: past a fall's own spray and smoke (a tall fall's puffs drift out some
// 2 widths from its foot: cave-mist.js), short of what stands far behind it (the terraced falls, 30 m and more)
const FALL_HIDES = 0.67, FALL_BEHIND = 8.0;
const FALL_DEPTH_VS = /* glsl */`
attribute vec4 aInfo;
varying vec4 vI;
varying vec2 vUv;
void main() {
  vI = aInfo; vUv = uv;
  vec4 mv = viewMatrix * (modelMatrix * vec4(position, 1.0));
  if (mv.z < 0.0) mv.xyz *= 1.0 + ${FALL_BEHIND.toFixed(1)} / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FALL_DEPTH_FS = /* glsl */`
${NOISE}
uniform float uTime, uPaceK;
varying vec4 vI;
varying vec2 vUv;
void main() {
  bool curtain = vI.x < 0.0;
  float x = curtain ? 0.5 : vUv.x, y = clamp(vUv.y / (vI.w > 0.0 ? vI.w : 3.0), 0.0, 1.0), t = uTime * uPaceK;
  float edge = abs(x - 0.5) * 2.0;
  float wob = (noise2(vec2(y * 4.0 - t * 1.6, 1.0)) - 0.5) * 0.22 + (noise2(vec2(y * 13.0 - t * 3.0, 0.0)) - 0.5) * 0.08;
  float side = 1.0 - smoothstep(0.8 + wob, 0.97 + wob, edge);
  if (side * smoothstep(0.0, 0.03, y) * (1.0 - smoothstep(0.95, 1.0, y)) < ${FALL_HIDES.toFixed(2)}) discard;
  gl_FragColor = vec4(0.0);
}`;

export async function createCaveWater({ bin, mesh, scale = 4, sprite = null, kind = 'clear', fog = '#0a1420', fogDensity = 0.018, cells = null, haze = null } = {}) {
  const look = typeof kind === 'string' ? (WATERS[kind] || WATERS.clear) : { ...WATERS.clear, ...kind };
  const foamTex = await loadFoamTexture();                 // (the game's one painted foam: shared by every water, not this one's to throw away)
  const blank = foamTex ? null : new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  if (blank) blank.needsUpdate = true;
  const cellTex = cells || sharedCells || (sharedCells = createAnimeCells());
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, mesh.pos, mesh.vertices * 3), 3));
  g.setAttribute('aInfo', new THREE.BufferAttribute(new Float32Array(bin, mesh.info, mesh.vertices * 4), 4));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin, mesh.uv, mesh.vertices * 2), 2));
  g.setAttribute('aLight', new THREE.BufferAttribute(new Uint8Array(bin, mesh.light, mesh.vertices * 4), 4, true));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, mesh.idx, mesh.indices), 1));
  g.computeBoundingSphere();
  const hex3 = (h) => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); };
  const none = () => ({ value: new THREE.Vector4(0, -999, 0, -99) });
  const uniforms = {
    uFoamMap: { value: foamTex || blank }, uFoamMapOn: { value: foamTex ? 1 : 0 }, uCells: { value: cellTex }, uTime: { value: 0 }, uScale: { value: scale },
    // the kind's own: its colours as the game writes its water's (the hex as it is), how much of the bed shows, its own light
    uEdge: { value: rgb(look.edge) }, uShallow: { value: rgb(look.shallow) }, uMid: { value: rgb(look.mid) }, uDeep: { value: rgb(look.deep) }, uAbyss: { value: rgb(look.abyss) },
    uFoam: { value: rgb(look.foam) }, uCell: { value: rgb(look.cell) },
    uSee: { value: 0.6 - 0.44 * look.clear }, uClearK: { value: 0.35 + 0.65 * look.clear }, uGlow: { value: look.glow },
    uNetK: { value: look.net ?? 1 }, uFoamK: { value: look.foamy ?? 1 }, uChurnK: { value: look.churn ?? 1 }, uRushK: { value: look.rush ?? 1 },
    uShimK: { value: look.shimmer ?? 1 }, uPaceK: { value: look.pace ?? 1 }, uMirK: { value: look.mirror ?? 1 },
    // the game's own amounts, the very objects (its tuner moves this water too)
    uCaustic: WATER_TUNE.caustic, uCausticScale: WATER_TUNE.causticScale, uShimmer: WATER_TUNE.shimmer, uSpeed: WATER_TUNE.speed, uReflect: WATER_TUNE.reflect,
    uClear: WATER_TUNE.clear, uFoamAmt: WATER_TUNE.foam, uGlint: WATER_TUNE.glint, uShore: WATER_TUNE.shore, uBrushScale: WATER_TUNE.brushScale, uStepRing: WATER_TUNE.stepRing,
    uRim: FALL_TUNE.fallRim, uCellAmt: FALL_TUNE.fallCells,
    // the cave's
    uFogCol: { value: typeof fog === 'string' ? hex3(fog) : fog }, uFogD: { value: fogDensity },
    uSprPos: sprite ? sprite.uSprPos : { value: new THREE.Vector4(0, -999, 0, 0) }, uSprCol: sprite ? sprite.uSprCol : { value: new THREE.Vector3() },

    ...(haze ? haze.uniforms : {}),                        // (the room's mist: the same objects as the ground's)
  };
  for (let i = 0; i < RINGS; i++) { uniforms['uRingA' + i] = none(); uniforms['uRingB' + i] = { value: new THREE.Vector4() }; }
  const part = (n, side) => {
    const m = new THREE.ShaderMaterial({ vertexShader: vertexFor(haze), fragmentShader: fragmentFor(haze), uniforms, defines: { PART: n }, transparent: true, premultipliedAlpha: true, depthWrite: false, side });
    m.userData.noCave = true;                              // (its light is its own: baked, and the sprite's read here)
    return m;
  };
  const materials = [part(0, THREE.FrontSide), part(1, THREE.DoubleSide), part(2, THREE.FrontSide)];
  ['surface', 'falls', 'feet'].forEach((name, i) => { const [start, count] = mesh.parts[name] || [0, 0]; if (count) g.addGroup(start, count, i); });
  const object = new THREE.Mesh(g, materials);
  object.name = 'cave-water'; object.renderOrder = 3;
  // its falls drawn first into depth alone, behind themselves (the header): the same points and the bake's own index
  // (digging changes only what is drawn of the surface: cave-dig.js), before all that is solid
  let depth = null;
  const [f0, fn] = mesh.parts.falls || [0, 0];
  if (fn) {
    const dg = new THREE.BufferGeometry();
    for (const name of Object.keys(g.attributes)) dg.setAttribute(name, g.attributes[name]);
    dg.setIndex(g.index); dg.setDrawRange(f0, fn); dg.boundingSphere = g.boundingSphere;
    const dm = new THREE.ShaderMaterial({ vertexShader: FALL_DEPTH_VS, fragmentShader: FALL_DEPTH_FS, uniforms, side: THREE.DoubleSide, colorWrite: false });
    dm.userData.noCave = true;
    depth = new THREE.Mesh(dg, dm);
    depth.name = 'cave-water-falls-depth'; depth.renderOrder = -1;
    object.add(depth);
  }
  let next = 0;
  return {
    object, uniforms, look,
    update(dt) { uniforms.uTime.value += dt; },
    // something touches the water (player-moves.js' own call, through the level). As the game's water answers it: a splash
    // throws out a ring of foam, a step a small one, and every touch a soft ring that widens and dies away
    ripple(x, y, z, strength = 1, radius = 0.3, mode = null) {
      const splash = mode === 'splash' || (mode === null && strength >= 1.5), step = mode === 'step';
      const foam = splash ? Math.min(2, 0.7 * strength) : step ? Math.min(0.55, 0.42 * strength) : 0;
      uniforms['uRingA' + next].value.set(x, y, z, uniforms.uTime.value);
      uniforms['uRingB' + next].value.set(0.35 + 0.45 * Math.min(strength, 2.5) + radius, splash ? 0.9 + 0.8 * foam : step ? 0.9 : 1.2, foam, 0);
      next = (next + 1) % RINGS;
    },
    dispose() { g.dispose(); for (const m of materials) m.dispose(); if (depth) { depth.geometry.dispose(); depth.material.dispose(); } if (blank) blank.dispose(); },
  };
}
