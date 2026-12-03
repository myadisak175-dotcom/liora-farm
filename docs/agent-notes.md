# Agent notes in full

The full text of `AGENTS.md`'s longer sections as they stood on 3 Dec 2026, moved here so `AGENTS.md` stays under 12,000 characters (Antigravity reads no more of a rules file than that). `AGENTS.md` keeps the rules in short; this keeps the detail: the old branches, a known conflict, the frame table and how to measure, the underground's sounds, her farm, and how the game is put together as it was written. When a rule changes, change it in `AGENTS.md`; add detail here.

## Branches

- `main` is what GitHub Pages serves: the game the user plays, on a phone, at https://myadisak175-dotcom.github.io/liora-farm/ (each trial behind its own `?flag`).
- `backup/main-2026-11-26-farm` is `main` exactly as it stood once the farm went in (`ba64ad6`), kept in case anything goes wrong after it (the user asked for it: "เก็บเมนแยกไว้ก่อน"). To put `main` back as it was there: `git push --force origin backup/main-2026-11-26-farm:main` (only when the user says so: it throws away whatever came after).
- **How work lands** (the user, 26 Nov 2026: "แยกดีกว่าคะ จะได้แก้ง่ายๆ", then "เข้า main ก็ได้"): each piece of work on a branch of its own, named for it (no slash), merged into `main` through a pull request as soon as it is done, so it is in the game's link at once. One pull request for each piece, so a piece that goes wrong is undone by itself (Revert on its pull request), the rest left standing. Note the branch in the log below.
- **A merge not on the link**: GitHub Pages builds `main` on every push (`pages build and deployment`). Once (#230, 1 Dec 2026) it did not run at all, and her phone kept the old game. After merging, look: `gh api 'repos/myadisak175-dotcom/liora-farm/actions/runs?per_page=3'`; if the newest run's sha is not `main`'s, land any commit on `main` (a pull request of its own) to build it again (`pages/builds` is not reachable through this proxy).
- Branches with work not in `main`, as of 26 Nov 2026: `guild-in-village` and `guild-hall` (25 Nov: the guild where the keep stood, its receptionist NPC; behind `main` now, so it needs `main` merged in first). The `agent/*` branches, the dated ones and the older `backup/*` ones, from Aug–Sep 2026, belong to an older version of the game.

## Not stepping on each other

Two agents can work at once. Git does not let one undo the other by itself (GitHub will not merge a pull request with a conflict), but a conflict settled carelessly can throw away a whole feature. So:

- When you start, open your pull request at once, as a draft, its title saying what you are doing: the open pull requests are what is being worked on now (`gh api repos/myadisak175-dotcom/liora-farm/pulls`). Look at them first: if another agent is in the same files right now, tell the user before you go on. Its line in the log below goes in with it.
- Before you start, and again before you merge: bring `main` into your branch (`git merge origin/main`) and try the game.
- A conflict: keep both sides. Never take one side of `index.html`, `hill-village-level.js` or `README.md` whole: they hold everyone's work. In the import map give the file a number higher than either side had (the same number on both sides with different files behind it, and phones keep the old one).
- The map's files (`assets/heightmaps/*`, `assets/maps/*`) are made by `tools/make-hill-village-heightmap.py` and `tools/make-hill-village-map.py`: when both sides changed the tools or the map, run the tools again after the merge.
- Known now (26 Nov 2026): `guild-in-village` against `main` meets at 7 places, 4 in `index.html` and 3 in `hill-village-level.js`, every one both sides adding lines at the same spot (the import map; the ground's paint, where the farm's cut grass and the guild's trodden earth go; the level's list of what it hands the game; `setSun`; the frame loop). Keep both everywhere (the level's list of what it hands the game now ends with `forestFloor: floor` too); `hill-village-level.js` then a number higher than both sides' (`main` has had 77 since `night-shadows-lite`, 28 Nov: so 78), `village-kit.js` `?v=bridge3guild3`; then run the map tools (`main`'s tools lay paving as a way, the guild's map files were made without that). Nothing of the guild touches taps or the left of the screen, and it stands in the village, away from the farm.

## What a frame may cost (the user, 29 Nov 2026)

Her targets: the iPhone at 60 with the picture at สวย, the Samsung at 30 at สวย; 60 on the Samsung only with ลื่น, her own choice in ⚙️ ตั้งค่า. Asked after another AI's list for big maps (frustum culling, LOD, …) whether we keep to it on every map, and what it would do to the picture ("แล้วมันจะสวยไหม"), she said "Ok" to this:

- **Count every piece that changes what is drawn**, before and after, at the same views: a whole frame's draws and triangles, every pass. Both go in its log line.
  - The game: `index.html?hour=12&time=stop`; the views `start`, `vl-bridge`, `vl-plaza`, `vl-eastwood`, `vl-fallfoot`, `ea-shore` of `level.views` (`player.teleport(v.x, v.z, v.yaw)`); a phone upright (412 × 892) and on its side (892 × 412). The game resets `renderer.info` once a frame (`autoReset` is off): wrap that reset to keep what it held, `const i = __game.renderer.info, r = i.reset.bind(i); i.reset = () => { window.__last = [i.render.calls, i.render.triangles]; r(); }`. Let 4 frames pass after a move, then take the heaviest of the next 10: some passes run every other frame, and the heavy frame is the one she feels.
  - A kit cave room: `cave-room.html?room=NAME`, at each of its places (`caveTrial.place(i)`), both ways; `caveTrial.info()`.
- **The ceiling: no frame heavier than the heaviest today**, 4.8 M triangles and 780 draws (the fall's foot, the phone on its side). A piece that takes any view over it is made lighter before it lands. Today's, the heavy frame (headless, 29 Nov 2026):

  | view | upright | on its side |
  |---|---|---|
  | `start` | 145 draws, 2.0 M | 207, 2.3 M |
  | `vl-bridge` | 304, 3.0 M | 493, 3.8 M |
  | `vl-plaza` | 337, 3.0 M | 551, 3.8 M |
  | `vl-eastwood` | 306, 3.4 M | 508, 4.0 M |
  | `vl-fallfoot` | 464, 3.4 M | 777, 4.8 M |
  | `ea-shore` | 185, 2.3 M | 269, 3.1 M |

  The green hall (`cave-room.html?room=meadow`) from its way in: 110 draws, 1.0 M. Her Samsung was measured upright (27 Nov, `?measure=1`) at 2.1–3.5 M triangles and 200–590 draws: 42.7 fps on average. The views on its side are heavier and have not been tried on it: when she can, the heaviest of them with `?dev=1`; if it does not hold 30 there, the ceiling comes down to what does.
- **Lighter never means less beautiful.** First what does not change the picture at all: nothing drawn that is out of view (things in pieces small enough to be skipped), far things coarser where it cannot be seen. Every saving is checked with pictures from the same views before and after; if a difference can be seen, it is not taken (as `far-detail-lite`'s thinner far grass, which showed past the bridge, and the green hall's coarser far rock, whose join never looked clean). What she would see go (thinner grass, fewer far trees) goes only into ลื่น (`picture-settings.js`), never into สวย, and only on her word.
- Not done yet (29 Nov 2026): a kit room's rock is one mesh, so none of it is skipped out of view (from her places in the green hall 7–19 % of it is in view; cut into pieces of 24 m it would draw 22–37 %, up to some 45 draws more); no far rock coarser in the caves; the east lake's far cliffs are the land's full mesh.

## The underground's sounds: one set (the user, 30 Nov 2026)

Once the kit rooms had her own sounds (#210), she said: "หลังจากนี้งานใต้ดินทั้งหมดใช้ชุดเสียงเดียวกันนะคะ". So every new piece of work underground (a room, a page, a passage, a happening in one) is heard with the kit rooms' set, and brings no set of its own:

- **Her steps**: the game's own step on earth, as the world above's ways (30 Nov 2026, her takes tried first: "เอาเสียงเดินบนดินของโลกข้างบนมาใช้แทนดีกว่า"), on stone and on the trodden ways (stone told to `createStepSounds` as earth, as `cave-room.html` does); on grass, sand and in water the game's own too.
- **The air**: the `cave`, `cavewater` and `torch` layers of `assets/audio/ambience.json` (made by `tools/make-cave-sounds.py` from her ElevenLabs takes) and the game's own `fall`, played by `cave-room-air.js`: the cave's air everywhere, water only near water, fire only near a fire; lava is not water.
- **One set**: to change how the underground sounds, change the set (the numbers at the top of `cave-room-air.js` and of the tool), so every room changes with it; never a room's own copy. A sound only one room's happening has (a door opening, a statue waking) may be its own.
- **Not yet, her choice** (asked whether the three older rooms switch now: "ใช้กับงานต่อจากนี้ก่อน"): they keep theirs until she says: the cave behind the falls in the game (`dungeon-in-game.js`: `fang-hall-sounds.js`, the boss hall's steps on rock), the forest hall (`cave-hall.html`: the game's own steps), the boss hall (`boss-hall.html`: `boss-hall-sounds.js`, its own steps on stone; its scenes' sounds would stay its own).

## Her farm (in the game for good, in the hero's old farm, since 28 Nov 2026: `?oldfarm=0` none, `?oldfarm=0&farm=1` hers alone; `?farm=new` or `?oldfarm=new`: from the start)

- Where: south of the road in (she starts by the last seed in its middle, `old-farm.js`): 22 × 14 squares of a metre, x −73 to −51, z 78 to 92 (`FARM` in `hill-village-level.js`; not yet in the map's plan, nor on the minimap).
- Files: `farm-soil.js` the ground (each square tilled, wet, magic or cursed; painted furrows that stand up); `farm-debris.js` what lies on it before it is dug (weeds, rocks, branches, stumps; drawn together, about 20 draws for 180 things); `farm-tools.js` what she does (the tool bar, taps, the farm as it begins, kept in `localStorage` as `liora.oldfarm.v1`, or `liora.farm.v1` for hers alone); `hill-village-level.js` lays the ground and the things (`level.farm`); `index.html` wires the tools in (a tap goes to the farm first, then the water). `soil.html` is the trial page for the soil and the debris, every state on show.
- Tools: 🪄 clear (water splash; a stone takes 2 casts, a boulder or a stump 3), ⛏ dig, 💧 water, 🌧 rain (a 1.8 m patch), ✨ magic, 🌱 lift the curse. A tool is used on a square within 7 m of her. The farm begins overgrown, the corner by the road clear, a cursed patch with thorns toward the far corner. A watered square dries in a day of the game (12 minutes).
- Cost: at the farm 379 draws against 350 for the same view without it.
- Not done yet: crops; anything got for what is cleared; her own move when she casts (she does not turn or raise a hand: only the magic shows where it lands; to be made to the magic jump's standard); the farm in the plan and on the minimap; a try on a real phone.

## How the game is put together

- No build step. `index.html` loads three.js r170 from jsDelivr through its import map, and every module of the game through the same map with `?v=N`: when you change a file, raise its `N` (phones keep the old one otherwise). A page of its own (`soil.html`, `parry.html` …) has its own map.
- Each file does one job; its header comment says what, and how to call it. New things are tried first on a page of their own or behind a `?flag` in the game, and go in for good when the user says so.
- The map the game opens on is the hill village: `hill-village-level.js` lays it out from `assets/heightmaps/hill-village.json` (made by `tools/make-hill-village-heightmap.py`); `index.html` wires the game; `player-moves.js` her moves; `player-input.js` the touch screen (left 45 %: the stick; right: the camera; a quick touch that does not drag, on either side: a tap).
- Three traps:
  - The ground map (`stylized-grassfield.js`, `createGroundMap`: 1280 × 1280, its alpha is how much grass grows) is sent to the GPU whole every time it changes: change it once per change, not every frame. When the sun moves, the level draws its shadows again (`map.beginCast` / `stepCast`) and swaps the whole picture back as it was when that began: anything stamped into it since must be stamped again (`liveOps` for painted ways, `farm.soil.restamp()`).
  - `index.html` gives every material in the scene the clouds' shade and the hour's light once, at `shadows.apply(scene)`. Anything put in the scene after that stays at noon's light all night: add it before, or call `shadows.apply(obj)`.
  - At the end of loading `index.html` makes every shader and sends every picture of what is in the scene then (the warm-up, for the iPhone: Safari freezes a moment for each it has to make in play). Something added later, or made only when first used, still costs that freeze: build it hidden-but-in-the-scene before the warm-up, or warm it yourself (`renderer.compile`, `renderer.initTexture`).
- Testing without a phone: serve the folder (`python3 -m http.server`) and use Playwright with Chrome and SwiftShader (route `cdn.jsdelivr.net` to a local `three@0.170.0`). The game hands itself to tests as `window.__game` (`level`, `player`, `camera`, `renderer`, `farmTools`, `pathBrush` …); `player.teleport(x, z, yaw)` puts her somewhere; `pathBrush.open()` and its `_state().cam` give a camera from above. A SwiftShader frame takes seconds, so the game's own tap (finger down and up within 320 ms) never counts there: call `farmTools.tap(origin, dir)` with a ray from the camera instead.

## The VFX standard: UE5 ultimates & UE5 lightning (the user, 3 Dec 2026)

Having tried all eight effects on her phone (`serpent-vfx.html`), she settled them as the reference for every agent from here on ("สวยมาก ชอบหมดเลย ทั้งไม้ตาย ue5 สายฟ้า ue5 หลังจากนี้ช่วยบอกให้ agents ทุกตัวใช้ VFX จากชุดนี้เป็น ref ในการทำงานนะคะ"):

- **Where to study and reuse**:
  - `serpent-riot-fx.js` (**🔥 ไม้ตาย UE5**: `slash`, `implosion`, `shatter`, `meteor`): dark-contrast value hierarchy (`NormalBlending` abyssal obsidian backing behind `AdditiveBlending` HDR cores), 3D curved Soulercoaster crescent/gyro meshes, Voronoi `f2 - f1` crystal fracture, screen-space air shock refraction (on smooth bursts, never over 1 px lightning lines), and brief 2–3 frame black-white-gold sakuga **Impact Frames** + hit-stop.
  - `serpent-lightning-fx.js` (**⚡ สายฟ้า UE5**: `thunderbolt`, `tesla`, `groundweb`, `railstrike`; palettes `emerald`, `gold`, `electric`): semicircle-capped subdivided arc strips (`buildArcCapsuleGeometry` — zero miter spikes or corner gaps at sharp bends), live 42 Hz GPU micro-crackle pinned to `0` at segment joints, 3-tier hair-thin fractal branches, stepped-leader propagation + return-stroke restrikes + beaded FBM plasma breakup on decay, and procedural 512×512 **Lichtenberg** dendritic root ground-burn decals (`NormalBlending` scorch + `AdditiveBlending` cooling veins).
  - `vfx-waves.js` (`?v=1`) & `vfx-aftermath.js` (`?v=1`) (**🌊 คลื่น & พื้น UE5** on `serpent-vfx.html`, 3 Dec 2026): reusable 3D blast-wave kit (`waves.air` glassy 3D Fresnel dome + inner echo shell + screen refraction readout; `waves.smoke` toroidal vortex rolling cloud wave lit from core; `waves.energy` dual-pass `NormalBlending` + `AdditiveBlending` sculpted 3D FBM-eroded energy crown + tilted aerial echo wave + 3D curl-noise splash droplets) and lingering ground aftermath kit (`aftermath.flames` 256×1 Planckian Blackbody LUT `500–10,000 K` + spirit-tint blend over organic/corridor ember beds; `aftermath.fluid` domain-warped wet Fresnel puddle + divergence-free 3D curl-noise droplets with `suction` / `impulse` and off-center specular highlights; `aftermath.plasma` simmering ionized pockets + 42 Hz capsule micro-arcs + rising vapor wisps; live `recolor(pal)`). **Restraint on rock slabs**: only heavy earth-slam moves (`meteor`, `cataclysm`) spawn heaved rock plates or loose stones; all other skills use waves + flames/fluids/plasma.
  - `serpent-vfx.html`: Half-Float MSAA `EffectComposer` + `UnrealBloomPass` + filmic highlight shoulder above 0.80 so white-hot cores keep saturated emerald/gold/electric coronas instead of clipping flat white.
- **Natural smoke & clouds** (#248, "ถ้าไม่ทำเป็นก้อนๆ จะดีมาก อยากให้กลุ่มก้อนควัน หรือกลุ่มเมฆมันดูธรรมชาติ"): 2-stage domain-warped multi-octave FBM cloud sheet (`makeNaturalCloudSheet` / `makeStormCloudSheet`) with unwarped outer feather strictly `0` before tile borders, world-consistent top-lit billow normals + continuous 3D core/trench/sheet-lightning scattering, wide overlapping multi-scale sizes, and back-to-front camera depth sorting every frame. Never per-puff rim outlines, hard step cutouts, or geometric ring placement.
- **Shader & GPU traps with Half-Float `UnrealBloomPass`**:
  - A single `NaN` pixel in the scene poisons all 5 bloom mipmaps and turns the whole screen black: always guard `pow(max(1e-4, x), y)` and `r > 1e-4 ? atan(y, x) : 0.0` in GLSL, and never call `Vector3.copy(Color)` (`THREE.Color` has `.r,.g,.b`, not `.x,.y,.z`, which uploads `NaN` uniforms).
  - Do not run RGB chromatic screen refraction over 1 px lightning filaments (pass `refract: 0` on `waves.air` for lightning moves so thin white arcs do not split into rainbow fringes).
  - Use instanced view-aligned quads (`InstancedBufferGeometry`) rather than `THREE.Points` for flames and 3D fluid droplets (`gl_PointSize` hits 63–128 px hardware caps on mobile GPUs and SwiftShader).



