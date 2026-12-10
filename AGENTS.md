# Notes for agents working on this repo

> บันทึกส่งต่องานระหว่าง agent (Claude, Codex, Antigravity หรือตัวไหนก็ตาม): อ่านไฟล์นี้ก่อนเริ่มงาน ดู log ล่าสุดใน `docs/agent-log.md` และเขียน log ของตัวเองไว้บนสุดของไฟล์นั้นทุกครั้งที่ทำงานเสร็จ

Whoever works here, Claude, Codex, Antigravity or anyone else: read this whole file first, then the newest entries of the log, `docs/agent-log.md`. When you finish a piece of work, add your entry **at the top** of that log: what you changed, on which branch, what is left. The long story of every part of the game is in `README.md`.

**Keep this file under 12,000 characters** (Antigravity reads no more of a rules file than that; Codex stops at 32 KiB). Never put a log entry or a long story here: the log goes in `docs/agent-log.md`, detail in `docs/agent-notes.md`, the world's look in `docs/world-rules.md`. Check with `python3 -c "print(len(open('AGENTS.md', encoding='utf-8').read()))"`.

## Who leads

Several agents work here at once. Claude is the lead (the user, 3 Dec 2026: "เทอจะต้องเป็นพี่ใหญ่ ช่วยน้องๆ"): it keeps these notes, writes briefs for work handed to the others, and looks over what lands. Follow these notes as a rule; when they do not say, ask the user rather than guess.

## Branches and how work lands

- `main` is what GitHub Pages serves: the game she plays on her phone, https://myadisak175-dotcom.github.io/liora-farm/ (each trial behind its own `?flag`).
- Each piece of work on a branch of its own, named for it (no slash), merged into `main` through a pull request as soon as it is done (the user: "แยกดีกว่าคะ จะได้แก้ง่ายๆ", "เข้า main ก็ได้"). One pull request a piece, so a piece that goes wrong is undone alone (Revert on its pull request).
- `backup/main-2026-11-26-farm` is `main` as it stood on 26 Nov 2026. Put `main` back to it only when she says so (it throws away everything after).
- After merging, check Pages built it: `gh api 'repos/myadisak175-dotcom/liora-farm/actions/runs?per_page=3'`. If the newest run's sha is not `main`'s, land any small commit on `main` (its own pull request) to build again.
- Old branches with work not in `main`: `docs/agent-notes.md`.

## Not stepping on each other

- When you start, look at the open pull requests (`gh api repos/myadisak175-dotcom/liora-farm/pulls`): they are what is being worked on now. If another agent is in your files, tell the user before going on. Then open yours at once as a draft, its title saying what you are doing.
- Before you start and again before you merge: `git merge origin/main` into your branch, and try the game.
- A conflict: keep both sides. Never take one side of `index.html`, `hill-village-level.js`, `README.md` or `docs/agent-log.md` whole: they hold everyone's work. In an import map, give the file a number higher than either side had.
- The map's files (`assets/heightmaps/*`, `assets/maps/*`) come from `tools/make-hill-village-heightmap.py` and `tools/make-hill-village-map.py`: if both sides changed the tools or the map, run them again after the merge.
- **A branch from before 3 Dec 2026** that adds its log line to this file: on merging `main`, move that line to the top of `docs/agent-log.md` and keep this file as `main` has it.

## Working with the user

- Thai, short and plain. She reads the game, not the code: say what she will see and where to tap, and give the link.
- Before building something new, ask what she wants (a quick question with a few choices works well). "เบรกก่อนนะ" means stop and lay out the tradeoffs before going on.
- Nothing she did not ask for: no extra tools or features. One job per file.
- Character animation holds to the magic jump's standard (`README.md`: "The animation standard"): not slow or floaty, poses flowing into each other, nothing cluttered.

## The world's look

**Before you draw anything for the world, read `docs/world-rules.md`**: every rule she has decided about the look, in her words. The heart of it:

- Cozy fantasy isekai, Studio Ghibli feel, made "like an AAA studio": painted, not real; brush strokes and flat patches of colour. Beautiful first.
- Plain over busy ("เราชอบเรียบๆ ไม่ชอบลายเยอะ"): fewer things, placed well. The game's own colours: a reference or a model brought in is made to fit them.
- Land from heightmaps; caves from the caves' kit. No gravel anywhere. Plants in groups that follow the land, never scattered.
- Many things were tried and turned down (cliff looks, rock pieces, stones on paths, flowering bushes, rings of light …): the list is in `docs/world-rules.md`. Never bring one back unasked.
- **The VFX standard (8 Dec 2026: "ให้เป็นมาตรฐาน VFX ทั้งเกมส์เลยได้ไหม ตอนนี้ VFX เราไปคนละทิศทางเลย")**: every effect in the game looks like **💦 บีมน้ำ** (`vfx-gym.html`, drawn by `vfx-water-stream.js`): **real in how it is, anime in its texture** (her word the same day, of a fireball redrawn flat and put back: "แบบเดิมสวยกว่า เราชอบความเป็น unreal คือ สมจริง แต่ texture เป็น anime"): volume, light, glow and real motion stay; what is drawn is the pattern on it. Shapes whose pattern races the way they go, force carried by thrown particles, the physics of what it is first, plain. **Never flatten an effect into flat cartoon bands; redraw a skill only when she names it.** **Read `docs/vfx-style.md` section 0 first** (its eight points and pictures). The 4 Dec kit ("เริ่ดมาก ต่อจากนี้ agents ทุกตว ต้อง ยืด สกิลนี้": VAT and erosion `vfx-vat.js`, `vfx-curl-particles.js`, flipbooks, `vfx-ribbon-trail.js`, bloom, decals `vfx-parallax-decal.js`, impact frame `vfx-camera-juice.js`, `vfx-air-shear.js` with `airShear.keepClear`, `serpent-lightning-fx.js`) is the toolbox: every piece drawn in this look. What she has called finished keeps its look until she says. A gym skill is cast through `skill-cast.js` and heard through `vfx-gym-sounds.js`, and nothing of an effect may look cut off: `docs/agent-notes.md`.
- **One shared VFX kit** (7 Dec 2026): circles `vfx-magic-circle.js` (`magic-circle-fx.js` moves later); refraction `vfx-air-shear.js`; ring/curtain/beam/dome/crescent/spiral in 6 palettes `vfx-anime-waves.js`; trails `vfx-ribbon-trail.js`; flipbooks `vfx-flipbook.js`; Master Shader & chunks `vfx-shader-chunks.js`: no new shape kit (`docs/agent-notes.md`). **Before any effect, read `docs/vfx-style.md`**: her look in one page, the kit piece for each technique, layers, tiers, how a new drawn set must match.
- Houses, her town (wall, castle, quarter, river, guild, inn, houses; all on one land: `town-city.html`): kits, not in the game yet, iPhone first: `docs/town-kit.md`.
- When she settles a new rule about the look, add its line to `docs/world-rules.md`.

## How the game is put together

- No build step. `index.html` loads three.js r170 from jsDelivr through its import map, and every module of the game through the same map with `?v=N`: **when you change a file, raise its `N` in every page that maps it** (phones keep the old one otherwise). A page of its own (`soil.html`, `parry.html` …) has its own map. `python3 tools/check-versions.py --bump FILE.js` raises it in every page at once; **run `python3 tools/check-versions.py` before you push**: it must say 0 errors.
- Each file does one job; its header comment says what, and how to call it. New things are tried first on a page of their own or behind a `?flag` in the game, and go in for good when she says so.
- The map the game opens on is the hill village: `hill-village-level.js` lays it out from `assets/heightmaps/hill-village.json` (made by `tools/make-hill-village-heightmap.py`); `index.html` wires the game; `player-moves.js` her moves; `player-input.js` the touch screen (left 45 %: the stick; right: the camera; a quick touch that does not drag: a tap).
- Three traps:
  - The ground map (`stylized-grassfield.js`, `createGroundMap`: 1280 × 1280, its alpha is how much grass grows) is sent to the GPU whole every time it changes: change it once per change, not every frame. When the sun moves, the level draws its shadows again (`map.beginCast` / `stepCast`) and swaps the whole picture back as it was when that began: anything stamped into it since must be stamped again (`liveOps` for painted ways, `farm.soil.restamp()`).
  - `index.html` gives every material in the scene the clouds' shade and the hour's light once, at `shadows.apply(scene)`. Anything put in the scene after that stays at noon's light all night: add it before, or call `shadows.apply(obj)`.
  - At the end of loading `index.html` makes every shader and sends every picture in the scene (the warm-up, for the iPhone: Safari freezes a moment for each it has to make in play). Something added later still costs that freeze: build it hidden-but-in-the-scene before the warm-up, or warm it yourself (`renderer.compile`, `renderer.initTexture`).
- Testing without a phone: serve the folder (`python3 -m http.server`) and use Playwright with Chrome and SwiftShader (route `cdn.jsdelivr.net` to a local `three@0.170.0`). The game hands itself to tests as `window.__game` (`level`, `player`, `camera`, `renderer`, `farmTools`, `pathBrush` …); `player.teleport(x, z, yaw)` puts her somewhere. A SwiftShader frame takes seconds, so the game's own tap never counts there: call `farmTools.tap(origin, dir)` with a ray from the camera instead.
- Check a module with `node --input-type=module --check < FILE` (plain `node --check` missed a stray bracket once).
- Mocap packs she sent (not CC0: their files never in git): baked whole in `rapa-mage-anim.js`, `mco-demo-anim.js`; read `docs/mocap-packs.md`.

## What a frame may cost (the user, 29 Nov 2026)

Her targets: the iPhone at 60 fps with the picture at สวย, the Samsung at 30 at สวย.

- **Count every piece that changes what is drawn**, before and after, at the same views: a whole frame's draws and triangles, every pass, the phone upright (412 × 892) and on its side (892 × 412). Both numbers go in its log entry. One command does it, with a picture of each view: `node tools/measure-frames.mjs --save before.json` before you change anything, `node tools/measure-frames.mjs --against before.json` after (a cave room: `--room NAME`; another page: `--page`; pictures only: `--shots-only`; header of the file for the rest). The whole game takes about 10 minutes headless: `--views` and `--ways up` for a quick look.
- **The ceiling: no frame heavier than 4.8 M triangles and 780 draws** (the fall's foot, on its side). A piece that takes any view over it is made lighter before it lands.
- **Lighter never means less beautiful.** First what does not change the picture (nothing drawn out of view, far things coarser where it cannot be seen), checked with pictures before and after. What she would see go goes only into ลื่น (`picture-settings.js`), never into สวย, and only on her word.

## Underground

- A kit cave room is built from its description: `tools/cave-rooms/NAME.json` → `python3 tools/make-cave-room.py NAME` → `cave-room.html?room=NAME`. After baking, run `node tools/check-cave-level.mjs`. The kit's manual is the tool's header and `README.md` (*The caves' kit*).
- **One set of sounds underground** ("หลังจากนี้งานใต้ดินทั้งหมดใช้ชุดเสียงเดียวกันนะคะ"): every new room, page or passage uses the kit rooms' set (`cave-room-air.js`, the game's step on earth); change the set, never a room's copy. A sound only one room's happening has may be its own. Detail: `docs/agent-notes.md`.

## Her farm

In the game for good (`farm-soil.js`, `farm-debris.js`, `farm-tools.js`; trial page `soil.html`). Where it is, its tools and flags: `docs/agent-notes.md`.

## Log

`docs/agent-log.md`, newest first. Add yours at the top when you finish, short, in this shape (one entry, under ~800 characters; the long story goes in `README.md`):

```
- **D Mon YYYY · WHO · `branch` → `main` (#PR)** — What she asked ("her words"). What changed: files and `?v`. Frames: heaviest before → after, upright / on its side (or "nothing drawn changes"). Checked: how. Not yet: what is left. Open work in the same files: #N, keep both.
```
