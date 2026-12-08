# VFX style sheet: how her magic looks (7 Dec 2026; the standard on top since 8 Dec)

Read this before you draw or build any effect, after `AGENTS.md`. One page on purpose: what an effect looks like, which piece of the shared kit draws it, how it moves, how big it may be. Every rule here is hers (her words in quotes; the whole story in `docs/world-rules.md`, *Thorns, magic, effects*, and `README.md`). The technique list is the eight she sent on 7 Dec 2026 ("อยากให้คำนึงถึง เรื่องพวกนี้ ด้วย"). **Section 0 is the standard for every effect in the game**: where anything below it, or an older note anywhere, disagrees with it, section 0 holds (her word, 8 Dec). Budgets and shader traps: `AGENTS.md` and `docs/agent-notes.md`.

## 0. THE STANDARD: every effect looks like 💦 บีมน้ำ (8 Dec 2026)

> **Corrected the same day: real in how it is, anime in its texture. Not flat cartoon.** By this section the fire's fireball was redrawn as a flat-banded head with blades of flame (#383). She said: **"แบบเดิมสวยกว่า เราชอบความเป็น unreal คือ สมจริง แต่ texture เป็น anime"**, and it was put back (#384). What she likes is the look of an anime game made in Unreal Engine, the look of her 3 Dec references (`docs/world-rules.md`: 🔥 ไม้ตาย UE5, ⚡ สายฟ้า UE5): **real** in its volume, its light, glow and bloom, and the way it moves (fire boils and rises, smoke rolls, water is thrown and falls); **anime** in its texture: the pattern painted on it, drawn, not a photograph's. The beam is that (round tubes with light on them, real spray, a drawn coil), and so is the old fireball (a boiling ball of light with its smoke, its fire drawn). Points 1, 6 and 8 below were this page's reading of the beam, not her words: each is marked. **Never flatten an effect that has volume and light into flat bands. Redraw a skill only when she names it.**

Of the water's held beam, with its spray: "อันนี้สวยมาก แบบนี้เรียกสไตล์อะไรอะ", and then **"ให้เป็นมาตรฐาน VFX ทั้งเกมส์เลยได้ไหม ตอนนี้ VFX เราไปคนละทิศทางเลย"**. Its name, to say it in one word: **Anime VFX / Toon VFX** (stylized, cel-shaded; the nearest game is Genshin Impact, whose Neuvillette pours a held water beam swept left and right). See it: `vfx-gym.html` → 💧 น้ำ → 💦 บีมน้ำ held, and the pictures, `docs/previews/vfx-standard-water-beam.jpg`. It is drawn by `vfx-water-stream.js`: read its shaders (the heart, the coil, the foam, the drops) and its spray (`spatter`, `tear`) before you draw yours.

![The standard: 💦 บีมน้ำ from the side, from behind her, and swung over the dummies](previews/vfx-standard-water-beam.jpg)

What makes it, each with the beam's own example:

1. **Colour in hard cel bands, never a soft gradient.** Three or four steps of the element's palette: a thin near-white heart, the body, a deeper band, the deep rim; each edge crisp (antialiased over a pixel or two, never airbrushed). The beam: white-hot down its middle, teal, deep teal at its rim. *Corrected: this is for the pattern drawn on a shape (its texture). It never means a shape lit flat: a ball of fire keeps its roundness, its light and its glow.*
2. **Solid shapes that have a way they go.** Tubes, sheets, discs, beads: never a cloud or a blob of light. What moves shows it by its pattern racing along it (the beam's coil: broad bands with a white leading edge and a deep trailing one, scrolled along the way it flows), never by blinking or pulsing. A shape ends in a point or a round head (the beam's running head).
3. **Force is carried by particles.** Hard-edged beads with a white heart and the element's rim, round at the head and drawn out along their way when fast, thrown and falling under gravity, most of them small with a few big ones; they shrink away, never a slow fade. How many and how fast they are is how strong the blow is. More force is never a bigger shape added.
4. **The physics of what it is, first.** Before drawing, ask what the thing does (shot, thrown, falling, bursting, burning) and which way its force goes. A shot spreads over what it strikes and goes on the way it was going (a fan forward when it strikes aslant; much of it past a thin thing); a fall raises a crown; a burst throws out all round; fire and smoke rise and roll; water falls. Nothing its physics would not make: the beam's first day had a crown of water where it hit, and "กรวยน้ำมันคือการตก" took it out.
5. **Plain.** Few pieces, each doing one thing: the beam is three tubes, its drops, one splash flipbook, a flower of foam where it lands, one light.
6. **Bloom only on the heart.** Everything else stays under the bloom's threshold, so its shape reads: never a white blob, never her washed out white. *Corrected: fire and light glow, as the old fireball does, and she likes it; this point is no reason to take glow away.*
7. **The camera as it is.** A light shake; the impact frame only for the heaviest blows; a camera of its own only when she asks for one.
8. **The texture is anime; the thing itself is real.** *This point said "Nothing realistic: nothing photographic or volumetric, no lit gas, no billowing smoke", and was withdrawn the same day (the correction at the top): it was this page's reading, and it turned the fireball flat.* Volume, light and the way a thing really moves are what she likes; what is drawn is the pattern on it. Each element in its palette: fire a cream-white heart, orange, crimson, ember-brown; ice a white heart, ice blue, a deep blue rim.

**The older standards** (the 3 Dec UE5 references, the 4 Dec 6-technique kit, the water's five techniques, the anime waves' rule: `docs/world-rules.md`) are the tools and the techniques: VAT, erosion, curl particles, flipbooks, trails, decals, air-shear, the impact frame. How a thing looks is this section. A tool is not thrown out for looking real: the lit pyro smoke, the ball of light and the bloom are the Unreal look she likes (the correction at the top). What she has turned down by her own word stays turned down (`docs/world-rules.md`): the crown where a shot strikes, rings of light, charge sticks, needle speed-lines. **An effect she has called finished keeps its look until she says** (☀️ ตะวันถล่ม: "อับติเมท สวยมากไม่ต้อง ปรับ แล้ว"): ask her before changing it.

**Before an effect lands**, put its pictures beside the beam's, from her camera, upright and on its side. If it looks drawn by another hand, it is not done. The skills already in the game, measured against this on 8 Dec: `README.md`, *The VFX standard: 💦 บีมน้ำ's look*.

## 1. The heart

- **Painted, not light.** Her spells look like the basic combo's water (23 Nov, `README.md`: *The look of her magic*; the beam of section 0 is that water made big): flat anime shapes, hard edges, a white crest along an edge, lighter streaks inside, drops as beads, round at the head and drawn out when fast. No soft orb of light, no glow at her hand, no ribbon of light behind a hand, no thin ring of light.
- **Ghibli painted, built like UE5.** A dark backing (the palette's `deep`, `NormalBlending` or premultiplied) behind a small white-hot core. Bloom held back: everything under 0.85 untouched, only thin cores and seams over 2, wide things under about 1.3.
- **Light, brief, plain** ("เราชอบเรียบๆ ไม่ชอบลายเยอะ"): few pieces, placed well; nothing that clutters her.
- **It flows** (6 Dec): no thin blades or lines sticking out of a blast; a thing grows, rolls and thins away, never swells and then stands; fire goes to smoke a little at a time, never a white flash all over and then gone.
- **Nothing cut off, nothing hanging apart.** A strip ends in a point or a round head; a flipbook picture stays inside its square; a trail never outlives its flight; a ring, cloud or glow that goes with something stays close to it, lit by it.

## 2. Colour and shape per element

Every colour comes from the kit: `VFX_PALETTES` in `vfx-shader-chunks.js` (four slots: `core`, `primary`, `secondary`, `deep`) and `CIRCLE_STYLES` in `vfx-magic-circle.js`. No hue picked by hand.

| Element | Colours | Shape | Her rule |
|---|---|---|---|
| 🔥 Fire | `solar`: cream-white heart, orange, red, ember-brown deep; smoke dark charcoal | rolls and swells; explodes only on slams; lances and pillars sleek, white-gold with crimson-ink edges; `🎯 ไฟตามเป้า` & `🌀 วังวนเพลิง` use carved multi-strand `fireFlame` ribbons (`vfx-ribbon-trail.js?v=13`), solar `mode: 4` foot-wind (`vfx-anime-waves.js?v=20`), live `stampOrb` charge orbs (`vfx-fireball.js?v=28`), inward-sucked curl embers (`vfx-curl-particles.js?v=15`), and Voronoi-carved 3D spiral vortex (`vfx-fire-maelstrom.js?v=2`) | "ไม่เอา พายุ ไฟ มัน ต้องระเบิดสิ" for the charged blast; "เอา แบบ เรียบ แต่ ดูทรง พลังได้ไหม" for lances |
| ❄️ Ice | `frost`; the crystal is `vfx-ice-eruption.js`'s: deep blue, cracks inside, frost-white at the point | cut crystal, sharp, shatters | one ice for everything ("ทำไม่ ไม่ เอา น้ำแข็ง ของเรา มา ใช้") |
| 💧 Water | Ocean-Periwinkle Luminous `water` in the kit (`VFX_PALETTES.water`): `#f2f6ff` pearlescent white-blue heart, `[0.24, 0.58, 1.06]` luminous azure (`#4aa0ff`), iridescent periwinkle-violet sheen `[0.58, 0.54, 1.24]`, `#0a2f66` marine-sapphire body (`CIRCLE_STYLES.water`); legacy game ramp kept on `index.html` until next pass | translucent swirling Unreal fluid `luminousWater` `slashStack`s (`vfx-anime-waves.js?v=19`) carved into braided water strands w/ periwinkle sheen & oval ring glints, dual-Voronoi carved multi-strand `waterFluid`/`waterAnime` whip-ribbons (`vfx-ribbon-trail.js?v=12`) & wind arcs (`vfx-stylized-explosion.js?v=5`) w/ sunlit meniscus rims, carved `💦 บีมน้ำ` coils (`vfx-water-stream.js?v=11`), seamless world-space Ocean-Periwinkle parallax underwater caustics wet-pool (`vfx-parallax-decal.js?v=7`, slope/elevation masked), 3D fluted hydro-bolts, unified Ocean-Periwinkle `🔱 ปาหอก`/`↑ ฝนหอก` & VAT geyser (`vfx-water-main.js?v=4` `palette:'ocean'`, `vfx-vat.js?v=17`, `vfx-anticipation.js?v=4`), clean brief backlit hydro-spray explosion mist & falling droplets/4-pt glints (zero murky haze or floating dots), swirling `orb` vortex & `SHEET` shockwave, glossy 3D water droplets & 2-stage in-pool raindown w/ thin broken crescent ripples; Beat 1–4 `mode: 4` foot-wind gusts; ZERO dark comic ink outlines, zig-zag lightning, or hollow `'o'` bubbles; the gym's spells follow the water rule (`docs/world-rules.md`) | no gold sparks; distinctly luminous/translucent ocean-periwinkle water vs Ice's sharp opaque crystals & matching Fire/Ice Unreal volume + anime texture |
| `arcane`, `wind`, `parry` | in the kit (`parry` is her shield's) | | no element of hers yet: ask before using one |

A reference's own colours only when she says so (the lance: "แบบในคลิปเลย"). A new element gets a new entry in `VFX_PALETTES` and a new circle style, its colours asked of her first.

## 3. The eight techniques: which kit piece draws each

Never a new kit: add to the one that has its kind (`AGENTS.md`: *One shared VFX kit*).

| Technique | Draw it with | Her limits |
|---|---|---|
| Mesh VFX | `vfx-anime-waves.js` (`?v=20`, `ring`, `curtain`, `beam`, `dome`, `crescent`, `spiral`, `groundRing` `mode: 4` frost/water/solar foot wind, `slashStack` `style:'luminousWater'` `waterMist`/`waterBody`/`waterSheen`/`waterRing`) on `createVfxMasterMaterial` + `VFX_WATER_SURFACE_GLSL` (`vfxUnrealWaterSurface`); water combo `vfx-water-combo.js`; multi-element & clean water-spray hydro-mist explosion `vfx-stylized-explosion.js` (`?v=5`); baked sims `vfx-vat.js` (`?v=17`); ice `vfx-ice-eruption.js`. **A burst of liquid: `waves.dome(pos, dir, { palette, mode: 2 })`**, the dome in UE5 liquid volume + cel Masked foam | a new shape is a function in the kit of its kind |
| UV scrolling | `vfxMasterSurfaceDual` (`flowSpeed`, `flowSpeed2`, `noiseScale2`) | |
| Dissolve, erosion | `VFX_DISSOLVE_GLSL` (`erosionMode`: edge, tail, head, radial); VAT directional erosion | never a whole-mesh alpha fade |
| Flipbook | `vfx-flipbook.js` (hand-drawn cel); the game's water casts (`magic-combo-fx.js`, `assets/water-casts/`); `vfx-pyro-flipbook.js`, `vfx-pyro3d-flipbook.js` (fire, smoke) only drawn as cel (their lit, volumetric look is not the standard: section 0) | one whole frame at a time, never cross-faded |
| Trail, ribbon | `vfx-ribbon-trail.js` (`?v=13`, `maxTrails=40`; `begin({ palette, style: 'anime' })` takes all palettes incl. carved multi-strand `fireFlame` & `waterFluid`/`waterAnime` whips w/ meniscus rims, & `frostSmoke` billows) | on what flies or sweeps; never trailing her hand, never wound round her legs on a jump |
| Particles | **thrown beads & Niagara water particles (`vfx-curl-particles.js` `?v=15`)**: `emitBeads` (glossy 3D surface-tension pinching water droplets w/ satellite breakup, caustics, opt-out `ripples` flag, & thin broken crescent ground ripples + rebounds; crystal frost shards), `emitWaterChunks` (6–8 in-frame hero ballistic globules pulling Voronoi-perforated `'waterFluid'` whip-ribbons & shedding droplets mid-air), `emitWaterDissolve` (multi-octave backlit curl hydro-spray wisps, crisp 4-pt diamond glints w/ rhombus core & micro-spray w/ `DepthFade` + `delay`), `emitRipple` (thin broken translucent Ocean-Periwinkle ground ripples); the beam's own (`vfx-water-stream.js` `?v=11`, matching pinching 3D drops, `spatter`, `tear`, carved coils); `emitFireDissolve` (embers, ash, opt-in inward `toward`/`pull`/`swirlDir` suction), `emitIceDissolve` (diamond snow); ice shards `iceErupt.puff` | instanced quads, not `THREE.Points`; thrown the way the force goes (section 0); no bubbles floating up after a hit, no dark smoke on water, no dry-ground rings under slashes |
| Distortion | `vfx-air-shear.js` (`blade`, `cone`, `dome`) | never bends her (`keepClear`); none over 1 px lightning |
| Impact frame | `juice.impactFrame(pos, { element, heavy })` (`vfx-camera-juice.js`); the wind-up `vfx-anticipation.js` (`?v=4`) | heavy hits only; its focus lines are the only speed lines |

Also from the kit: circles `vfx-magic-circle.js` (painted: brush strokes and washes, no thin line art, no busy runes), blast waves `vfx-waves.js`, ground marks `vfx-parallax-decal.js` (`?v=7`, seamless world-space slope-masked Ocean-Periwinkle caustics wet-pool), `vfx-ground-fracture.js`, `vfx-smoke-aftermath.js`, `vfx-aftermath.js`, lightning `serpent-lightning-fx.js`. A gym skill is cast through `skill-cast.js` and heard through `vfx-gym-sounds.js`.

## 4. Layers, and when each one lives

An effect is layers, as studios build it (her screenshots of 7 Dec: core, main shape, outer edge, ribbon, speed lines, distortion, spark, afterimage; a basic hit as multiply glow + additive glow + flash + shockwave). Here they are:

| Layer | Here | When |
|---|---|---|
| Dark backing (the "multiply glow") | the palette's `deep` behind the core | with the core: it is what reads by day |
| Core | a thin white-hot heart | peaks on the contact frame, short |
| Flash | the `impact` flipbook or a small star flash at the contact point | first and shortest: 2–4 frames |
| Main shape | a kit mesh or a flipbook | comes out small, full size within the first fifth of its life, holds, erodes away |
| Outer edge | the erosion seam, a white crest along an edge | rides the erosion front |
| Ribbon | `vfx-ribbon-trail.js` | only while it flies or sweeps |
| Spark | curl particles, ice glints | thrown at contact, curling and falling out |
| Shockwave | an air-shear dome, or the anime waves' thick misty front; as a shot is let go, a sheet of its own matter thrown out across its way (💦 บีมน้ำ's วงช็อกเวฟ, 8 Dec: `vfx-water-stream.js` `SHEET`, `docs/agent-notes.md`) | never a flat glowing ring (rings of light are turned down) |
| Afterimage | her own body copied (the blink's) | for moves of her body only |
| Ground mark | a decal, cracks, an aftermath | last: outlives the rest by 2–3 s, then cools |

- **Never all at once**: flash → core and shape → sparks and wave → smoke, afterglow and the ground mark last. The stagger is what makes it look drawn by a hand.
- **Fast in, slow out.** Nothing fades in a straight line. What is thrown leaves fast and gathers pace; anything thrown or swung ends in something.
- **The peak lands on her move's beat** (a cue's `beat` in `skill-cast.js`), never on a timer.
- **Speed lines**: only the impact frame's focus lines. Needle speed-lines, laser sticks while charging, `airShear.threads` piled on: turned down (6 Dec).

## 5. As big as the skill is strong (5 Dec 2026)

- **Ordinary shot, volley, combo beat**: small. Core, flash, a few sparks, a small scorch, a slight shake. No explosion dome, no broken ground, no white frame.
- **Charged or held**: a main shape from the kit, air-shear, a ground mark, a micro hit-stop. An explosion only for a slam; a lance or a pillar stays sleek (light-lines, refraction, motes; no dome, no rubble, no dark smoke).
- **Ultimate**: the biggest (impact frame, its own camera, the eclipse). Hers is finished ("อับติเมท สวยมากไม่ต้อง ปรับ แล้ว").
- Rock slabs heave only on earth slams (`meteor`, `cataclysm`). A blow on a shield stays plain: its flash and a glint.
- A new element's skills come in the same tiers.

## 6. Drawing a new set (7 Dec 2026: "ถ้าจะตัดสินใจวาดชุดใหม่ก็ ทำ ได้แต่ต้องให้สไตล์เข้ากัน")

Allowed when the kit has nothing that does the job. It must look drawn by the same hand as what there is: `assets/vfx/fb-impact.webp`, `fb-flame.webp`, `fb-slash.webp` and the game's water casts (`assets/water-casts/`). Look at them first.

- **Into the shared kit**: packed by `tools/pack-vfx-flipbook.py` to `assets/vfx/fb-NAME.webp` and added to `FLIPBOOK_CLIPS` (or `flipbook.register()`); never a kit of its own.
- **Greys on black, never colour**: the palette paints it (the packer keeps only how light each pixel is). Black is air; dark grey the inked edge; mid to light grey the body (`secondary` → `primary`); near-white the heart (`core`, the part that blooms). Keep near-white to a thin heart: a frame mostly white is a white blob. A piece keeps a reference's own colours only on her word: straight RGB, no halo, as `sakuga-*.webp`.
- **Painted cel**: flat shapes, hard edges, a few lighter streaks inside, ends tapering to points or round heads. No airbrushed glow, no thin line art, no busy texture, no outline round every bit.
- **3 × 3 = 9 frames, 320 px cells** (a 960 px atlas), the 6 % margin left empty: nothing touches its square.
- **Its motion within the frames**: full size within the first 2–3 frames, holds 2–3, breaks into flecks or wisps and is empty by the last (as the three starters do). One whole frame shown at a time, 12–24 a second.
- **Weight**: about 100–140 KiB of WebP, as the starters; one draw per clip.
- **Checked** in `anime-waves-vfx.html` (💥 ฟลิปบุ๊กอนิเมะ), beside the three starters: every palette, day and night, bloom on and off, at a device pixel ratio of 2, zoomed in. If it looks drawn by another hand, it is not done.
- **In 3D the same holds**: a new shape is a function in `vfx-anime-waves.js` (or a VAT bake in `tools/make-vat-assets.mjs`) on `createVfxMasterMaterial`; a new circle is a style in `CIRCLE_STYLES`.

## 7. The iPhone and the frame

- Idle costs nothing: 0 draws; instanced, one draw per kind. Built and warmed at load (`warm()`, `renderer.compile`): Safari freezes for every shader it has to make in play.
- Never add or remove a light in play: every lit material is made again, a freeze. Make it at load and change its intensity. The kit's "lights" are glowing quads (the juice's bounce light).
- Few big see-through layers on the screen at once.
- Measure before and after (`node tools/measure-frames.mjs`; the ceiling is 4.8 M triangles and 780 draws) and put both in the log.
- Shader traps (a NaN blacks out the bloom, `smoothstep` edges, `Points` size caps): `docs/agent-notes.md`.

## Not settled yet: ask her first

- A colour for the monsters' warning marks (proposed 7 Dec: one her magic never uses).
- Anything in `arcane` or `wind`, and any new element.
