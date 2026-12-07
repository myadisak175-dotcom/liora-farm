# VFX style sheet: how her magic looks (7 Dec 2026)

Read this before you draw or build any effect, after `AGENTS.md`. One page on purpose: what an effect looks like, which piece of the shared kit draws it, how it moves, how big it may be. Every rule here is hers (her words in quotes; the whole story in `docs/world-rules.md`, *Thorns, magic, effects*, and `README.md`). The technique list is the eight she sent on 7 Dec 2026 ("อยากให้คำนึงถึง เรื่องพวกนี้ ด้วย"). The tech standard (the six techniques, budgets, shader traps) stays in `AGENTS.md` and `docs/agent-notes.md`: this page is the look. Where it and an older note disagree, ask her.

## 1. The heart

- **Painted, not light.** Her spells look like the basic combo's water (23 Nov, `README.md`: *The look of her magic*): flat anime shapes, hard edges, a white crest along an edge, lighter streaks inside, drops as round beads. No soft orb of light, no glow at her hand, no ribbon of light behind a hand, no thin ring of light.
- **Ghibli painted, built like UE5.** A dark backing (the palette's `deep`, `NormalBlending` or premultiplied) behind a small white-hot core. Bloom held back: everything under 0.85 untouched, only thin cores and seams over 2, wide things under about 1.3.
- **Light, brief, plain** ("เราชอบเรียบๆ ไม่ชอบลายเยอะ"): few pieces, placed well; nothing that clutters her.
- **It flows** (6 Dec): no thin blades or lines sticking out of a blast; a thing grows, rolls and thins away, never swells and then stands; fire goes to smoke a little at a time, never a white flash all over and then gone.
- **Nothing cut off, nothing hanging apart.** A strip ends in a point or a round head; a flipbook picture stays inside its square; a trail never outlives its flight; a ring, cloud or glow that goes with something stays close to it, lit by it.

## 2. Colour and shape per element

Every colour comes from the kit: `VFX_PALETTES` in `vfx-shader-chunks.js` (four slots: `core`, `primary`, `secondary`, `deep`) and `CIRCLE_STYLES` in `vfx-magic-circle.js`. No hue picked by hand.

| Element | Colours | Shape | Her rule |
|---|---|---|---|
| 🔥 Fire | `solar`: cream-white heart, orange, red, ember-brown deep; smoke dark charcoal | rolls and swells; explodes only on slams; lances and pillars sleek, white-gold with crimson-ink edges | "ไม่เอา พายุ ไฟ มัน ต้องระเบิดสิ" for the charged blast; "เอา แบบ เรียบ แต่ ดูทรง พลังได้ไหม" for lances |
| ❄️ Ice | `frost`; the crystal is `vfx-ice-eruption.js`'s: deep blue, cracks inside, frost-white at the point | cut crystal, sharp, shatters | one ice for everything ("ทำไม่ ไม่ เอา น้ำแข็ง ของเรา มา ใช้") |
| 💧 Water | the game's water: heart `#effffe`, body `#5fe6e8`, deep `#169fb0` (`WATER_LOOK`); `water` in the kit | fluid silhouettes, a crest and beads, never smoke; the gym's spells follow the water rule (`docs/world-rules.md`) | no gold sparks; its stream in the game's colours, not a reference's |
| `arcane`, `wind`, `parry` | in the kit (`parry` is her shield's) | | no element of hers yet: ask before using one |

A reference's own colours only when she says so (the lance: "แบบในคลิปเลย"). A new element gets a new entry in `VFX_PALETTES` and a new circle style, its colours asked of her first.

## 3. The eight techniques: which kit piece draws each

Never a new kit: add to the one that has its kind (`AGENTS.md`: *One shared VFX kit*).

| Technique | Draw it with | Her limits |
|---|---|---|
| Mesh VFX | `vfx-anime-waves.js` (`ring`, `curtain`, `beam`, `dome`, `crescent`, `spiral`) on `createVfxMasterMaterial`; baked sims `vfx-vat.js`; ice `vfx-ice-eruption.js` | a new shape is a function in the kit of its kind |
| UV scrolling | `vfxMasterSurfaceDual` (`flowSpeed`, `flowSpeed2`, `noiseScale2`) | |
| Dissolve, erosion | `VFX_DISSOLVE_GLSL` (`erosionMode`: edge, tail, head, radial); VAT directional erosion | never a whole-mesh alpha fade |
| Flipbook | `vfx-flipbook.js` (hand-drawn cel); `vfx-pyro-flipbook.js`, `vfx-pyro3d-flipbook.js` (fire, smoke); the game's water casts (`magic-combo-fx.js`) | one whole frame at a time, never cross-faded |
| Trail, ribbon | `vfx-ribbon-trail.js` (`begin({ palette, style: 'anime' })` takes the six palettes) | on what flies or sweeps; never trailing her hand, never wound round her legs on a jump |
| Particles | `vfx-curl-particles.js` (`emitFireDissolve`, `emitIceDissolve`); ice shards `iceErupt.puff` | instanced quads, not `THREE.Points`; tails on a few big pieces only |
| Distortion | `vfx-air-shear.js` (`blade`, `cone`, `dome`) | never bends her (`keepClear`); none over 1 px lightning |
| Impact frame | `juice.impactFrame(pos, { element, heavy })` (`vfx-camera-juice.js`); the wind-up `vfx-anticipation.js` | heavy hits only; its focus lines are the only speed lines |

Also from the kit: circles `vfx-magic-circle.js` (painted: brush strokes and washes, no thin line art, no busy runes), blast waves `vfx-waves.js`, ground marks `vfx-parallax-decal.js`, `vfx-ground-fracture.js`, `vfx-smoke-aftermath.js`, `vfx-aftermath.js`, lightning `serpent-lightning-fx.js`. A gym skill is cast through `skill-cast.js` and heard through `vfx-gym-sounds.js`.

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
| Shockwave | an air-shear dome, or the anime waves' thick misty front | never a flat glowing ring (rings of light are turned down) |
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
