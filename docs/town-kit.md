# The town kit (half-timbered town, built with Sculta)

> สรุปสั้นๆ สำหรับ agent ที่มาทำต่อ: ชุดชิ้นส่วนบ้านโครงไม้แบบเมืองยุโรปกลาง ค.ศ. 1450–1700 กับตัวสร้างเมืองจากกฎ
> สร้างด้วย Sculta (โค้ด Python เขียนสคริปต์ Sculta แล้ว build เป็น .glb) ยังไม่ได้ใส่ในเกม เธอดูผลงานในหน้า artifact
> ส่วนตัว (ลิงก์ด้านล่าง) อ่านไฟล์นี้ให้จบก่อนแตะงานนี้ และถามเธอก่อนเริ่มชิ้นใหม่

A modular kit of half-timbered town houses after Central European towns of about 1450–1700, a town generator that
lays them out by rules, and a viewer page. Made by Claude on 9–10 Dec 2026 with Sculta, the modelling tool she gave
it on 9 Dec (it began as a kit of roofs, spires included, and grew; the session's own story is not in git: this brief
is what carries over; the short story: `README.md`, *The half-timbered town*). **Not in the game**: nothing in
`index.html` or any level uses it yet. The last state she saw is her private page
https://claude.ai/artifact/7EWM2ke1oUrdKKRNjeziDk (the same model as `assets/town/town.glb`, seed 12).

## What she asked, what she decided

- The houses and their details follow the real period ("อิง ตามประวัติศาสตร์ การทำ บ้านยุค นั้น ด้วยนะคะ จัด วาง
  ตำแหน่ง ประตูหน้าต่าง ชั้นหิน ของ ตกแต่งให้ make sense หน่อยค่ะ"): stone ground floors, timber frames above, roofs
  of 52°, gables or half-hips, doors to the street, windows in axes over the openings below, flower boxes at the living
  room's windows, lanterns and signs only where someone would need them.
- Calm, structural detail; no frills. Heart cut-outs, scalloped boards and pendants were turned down.
- No knife-edge roofs: "ขอบ หลังคา เส้นคม มาก เหมือนจะ บาด แถม มี ภาพ กระพริบด้วย", then of the verge seen from high
  up "มัน ดู คม เหมือน ใช้กรรไกรตัด ควร ให้ คานไม้ นูน มา อีกนิดไหม": the verge board stands 9 cm above the slab
  (`BOARD_UP` in `roof_kit2.py`), the tile rows end flush with it.
- Nothing may flicker on her phone ("หน้าต่างภาพกระพริบ"): see *Z-fighting* below.
- Growing it into a big town, she took the order proposed ("ทำ ตามที่เทอแนะนำเลย"): row houses with shared fire walls
  and three-storey houses, then levels of detail and instancing, then the generator. Then (10 Dec 2026): "เอา ขึ้น
  GitHub แล้ว ฝากบอก agent อื่นต่อเลย".
- Her picture of the town (9 Dec 2026): a castle on a hilltop, colourful half-timbered houses stepping down the slope
  to a market square, very big, alleys and lanes to explore ("ใหญ่มาก ซอก ตรอก เดิน สำรวจได้หลากหลาย"); a second
  picture, a walled city's plan (castle on a rocky hill inside an inner wall, winding streets round the market, an
  outer wall with round towers and a gate). The city's rules are set before it is built, so nothing has to be put right
  later ("เราต้องมาวางกฎดีๆ ไปเลย จะได้ไม่ต้องไล่แก้"). The generator here is a first step toward it, not the city.
- The wall comes next (10 Dec 2026). Asked what modular work should follow ("ต่อไป งานmodular อะไร ดี เมือง ต้องออกมา
  ยิ่งใหญ่อลังการ"), she was offered the fortifications first (wall, round towers, gate; then the castle from them, the
  market square, the slopes), and answered with what the wall must be: "กำแพง อยาก ให้ ปีน ได้ กระโดด ลง จากกำแพงได้
  ทีป้อม อาวุธอย่างปืน ใหญ่ เผื่อไว้เล่นเกมส์ ป้องกัน เมือง จาก มอน สแตมบีด ไว้ เดิน ชม บรรยากาศเมืองได้": climbed,
  walked along over the town, jumped down from; towers with cannons; ready for a game of defending the town from a
  monster stampede one day. Its sizes were tried in plain blocks first, then made in stone as she chose (*The wall's
  trial*, below): 25 m high, the walk open all along, no stairs, iron cannons.

## Files

| | |
|---|---|
| `tools/town-kit/roof_kit2.py` | Roof modules (Sculta defs): runs (4 m, 2 m), gable end, hip, half-hip (Krüppelwalm), cross gable (Zwerchhaus), L corner, T, dormer, chimney, spires; real tile rows (0.40 m courses), ridge/hip/valley tiles with mortar beds, caps, bargeboards, brackets. Env: `RK_W=6 RK_SUF=_s6` the 6 m span, `RK_LOD=1/2` the lower levels. |
| `tools/town-kit/facade_kit.py` | Wall pieces on a 2 m × 3 m grid (half-timber, stone ground floor, windows, shutters, flower boxes, doors, gates, shop openings, oriel, jetty joists and corbels, gables plain / half-hip / cross / merchant's with loading door and hoist, signs, lantern, foundation, fences, garden walls and beds, well); `Scene` (placement as instances, levels of detail, scripts split under the statement limit); `wall_run`, `gable`, `roof_mod` …; `build_classic`: the five hand-placed houses. Env `FK_LOD=1/2`. |
| `tools/town-kit/rowkit.py` | Houses from a spec (`build_house`), rows (`place_row`, `row_layout`): gable-front houses with eaves-drip lanes, eaves-front runs sharing fire walls (`firewall_profile`: one profile, the union of both neighbours' storeys and roofs, cut into plastered masonry, dressed stone and coping). Viewer facts (`viewer_config`). |
| `tools/town-kit/town.py` | The back-street row of the old core (`back_street()`: g1, g2, e1–e4). |
| `tools/town-kit/towngen.py` | The town generator (`python3 towngen.py SEED`). |
| `tools/town-kit/build.sh` | Everything, in order: `SCULTA=…/bin/sculta.mjs tools/town-kit/build.sh [SEED]`. |
| `tools/town-kit/pack_model.py` | Merges the built parts into one .glb: identical meshes shared, normals dropped, copies folded into `EXT_mesh_gpu_instancing`; also the page's JSON (base64 + config). |
| `tools/town-kit/preview.html` | Headless renderer of the model (for `views.py`, `shoot.py`): the viewer's shaders, materials, eave upturn, levels of detail. |
| `tools/town-kit/make_page.py` | The viewer page (orbit, presets, loader) from `preview.html`'s core. |
| `tools/town-kit/checkdefs.py`, `coplanar.py`, `views.py`, `shoot.py`, `shoot_page.py` | Checks: every def watertight and manifold; surfaces in one plane (z-fighting); rendered views and page screenshots (Playwright + SwiftShader, files routed from the repo). |
| `tools/town-kit/measure_page.py` | What the page costs a phone, upright and on its side: draws and triangles a frame (the picture, and with the shadows), shader programs, memory on the GPU and in JavaScript (*iOS*). |
| `assets/town/town.glb` | The town (seed 12): 29 houses, three levels each, 119 k unique triangles, 4.2 MB. |
| `assets/town/town_config.json` | The viewer's facts per house: footprint (`BUILDINGS`, for the eave upturn and levels of detail) and tile settings (`ROOFS`). |
| `assets/town/town_layout.json` | The layout for the game: streets, frontages, every house's full spec and frame, the fire walls (its header fields say the axes, frames and module codes). |
| `town-wall.html`, `town-wall-world.js` | The wall's trial (*The wall's trial*): the page, and its world: one plan read as her level and as the wall kit's stones. |
| `town-wall-kit.js` | The wall kit: walls, round towers, the gate, cannons, made in code to a plan; the stone drawn in the shader until her textures come. |
| `town-backdrop.js` | The town for another page to show: one level of detail merged by material (one draw each), plain colours, the houses' footprints. |
| `castle.html`, `castle-world.js` | The castle's trial (*The castle's trial*): the page, and its world: the castle's plan, its stand-in rock and road, her level. |
| `castle-kit.js` | The castle's pieces on the wall kit: square towers (the keep, the inner gate), houses of stone and timber framing (the palace, barracks, stables), the church with its inside, a ramp, the well, turrets. |
| `town-alleys.html`, `town-alleys-world.js` | The hill quarter's trial (*The hill quarter's trial*): the page, and its world: the slope's plan, her level. |
| `town-alleys-kit.js` | The hill quarter's pieces: houses built into the slope, stairs, retaining walls, rooms bridging alleys; on the wall and castle kits. |
| `town-river.html`, `town-river-world.js` | The river's trial (*The river's trial*): the page, and its world: the river's plan, its land and bed, the game's water on it, her level with the water in it. |
| `town-river-kit.js` | The river's pieces: a bridge of many arches, a quay's face with rings and bollards, water stairs, timber piers, mooring lines, boats (rowboat, barge); on the wall and castle kits. |
| `town-plaza.html`, `town-plaza-world.js` | The market plaza & bell tower's trial (*The market plaza & bell tower's trial*): the page, and its 92 × 64 m square plan, north stair link, animated bell & fountain jets, her multi-floor level. |
| `town-plaza-kit.js` | The plaza's pieces: 62+ m 4-way open-arch bell/clocktower, tiered fountain, 5-bay walkable guild arcade, merchant shop houses, market stalls, benches, street lamps, heraldic banners; on the wall, castle, and alley kits. |
| `town-guild.html`, `town-guild-world.js` | The districts' buildings' trial (*The district buildings*): the page, and its world: the guild, the inn, and the smithy on their square, the square's houses, her level (her camera kept on her side of a house's wall), the lamps (`16`). |
| `district-kit.js` | The districts' own buildings: the adventurers' guild (its stone hall and timber storeys, oriels, gables, belfry; inside: the hall, gallery, stair, counter, shelves, quest board, hearth, tables, chandeliers); on the wall and castle kits; lends its pieces to the district's other buildings. |
| `district-inn.js` | The inn: its front range (stone storey, carriage way, jettied timber storeys, wall dormer, tankard sign), the taproom inside, the yard behind (the guests' wing and its gallery, the open room, the stable, the yard wall, trough, cart); `dormerRoof`, a roof with wall dormers; on the wall, castle and guild kits. |
| `district-smithy.js` | The smithy: open-front forge porch (14.2 m chimney, hearth, bellows, anvil, quench trough, grindstone, anvil sign), walk-in weapon & armor shop, 20-step exterior stair, covered gallery & Master Smith's Room (+3.80 m) under a single-jetty half-timbered upper storey, and paved rear coal & cart yard; on the wall, castle and guild kits. |
| `town-arcane.html`, `town-arcane-world.js` | The arcane spire & academy's trial (*The arcane spire & academy's trial*): the page, and its spur courtyard plan, rotating golden armillary rings, mana crystal, interior orrery & `LAMPS`, her multi-floor level. |
| `town-arcane-kit.js` | The arcane spire & academy's pieces: 65+ m octagonal spire (walk-in rotunda hall, octagonal library mezzanine & staircase, 3 climbable tiers, brass telescope, open 8-column celestial sanctum), twin 7-bay cloistered academy wings with corner turrets, ceremonial bridge with crystal pylons, north overlook wall, crystal lamps, benches, banners; on the wall, castle, and alley kits. |
| `town-houses.html`, `town-houses-world.js` | The house system's trial (*The house system*): the page, and its world: a street with ten houses standing free on one side and a row of houses on the other, her level. |
| `town-houses-kit.js` | The house system: a house's parts chosen by rules (`recipe`: no two neighbours alike) and the house built from them (`house`): a stone storey, jettied timber storeys in four framing patterns, gables framed in tiers, roofs with half-hips, dormers, cross gables, chimneys; outside stairs, lean-tos; on the wall and castle kits. |
| `town-city.html`, `town-city-world.js` | The whole town on one land (*The whole town on the metropolis land*): the page (the metropolis page's sky view, map and places), and its world: every set at its place on the metropolis's heightmap, the metropolis's blocks where no set exists yet. |
| `town-city-level.js` | A level for a whole town: open land with the kits' solids on it, baked as floor maps a tile at a time round her (each read by `cave-level.js`), so 760 m of town fits a phone. |
| `town-city-rows.js` | A town's streets built up: houses of the house system wall to wall along both sides of a way, each frontage filled exactly between whatever crosses it; ways, kept places, the gaps where alleys open (for rooms bridging them). |
| `town-cathedral.html`, `town-cathedral-world.js` | The grand cathedral's trial (*The grand cathedral's trial*): the page, and its 74 × 102 m sunlit forecourt citadel plan, animated swinging belfry bells, warm `LAMPS` flicker, her multi-floor level (`level.farDrop = 62`). |
| `town-cathedral-kit.js` | The cathedral's pieces: 61.8 m Twin-Spire Cruciform Gothic Cathedral (walk-in Grand Nave, glowing radial Rose Window, High Altar & 5-sided stained-glass Apse, flying buttresses & Transepts, interior 28-step staircase to `+6.20 m` Golden Pipe Organ Loft, flush-climbable bell towers to `+34.03 m` 4-arch Belfries & Elevated Skybridge), terrace parapets, lamps, benches, banners; on the wall and castle kits. |

Not in git: `tools/town-kit/out/` (everything `build.sh` writes) and `tools/town-kit/tex/` (textures, below).

## Building it

1. **Sculta**: her own copy (`sculta-main.zip`, which she gave Claude on 9 Dec 2026; GPL-3.0, so not in this repo). Its
   CLI is `node bin/sculta.mjs eval --scene --json --out X.glb X.sculta`. Set `SCULTA` to that `bin/sculta.mjs`.
2. `python3 -m pip install shapely` (the fire walls' profiles).
3. `SCULTA=… tools/town-kit/build.sh 12` (about 7 s). It writes `assets/town/*` and a page to try in
   `tools/town-kit/out/page/`. Seed 12 is the town she saw; another seed is another town on the same streets.
4. **Textures are hers** (10 Dec 2026: "Texture เดี๋ยว เรา ทำเอง ก็ได้ น่าจะสวยกว่าด้วย"): she paints the town's
   own, and no other set is brought in for it meanwhile. What hers need to fit the kit: square and seamless both ways;
   1024 × 1024 is enough for a phone (*iOS*); a colour picture is all she has to send (the normal, AO, height and
   roughness are made from it where she sends none); a roof's picture holds a whole number of tile rows (the stand-ins
   hold 6, or 7, over the picture: `rep` in `ROOFS`, 0.40 m a row), so the painted rows lie on the modelled ones. The
   sets: two clay roof tiles, wooden shingles, lime plaster, timber, cobbles; dressed stone (ground floors, fire walls)
   has none yet. Until hers come, FreeStylized's stand in (free to use, but their licence forbids handing the files on
   through another site, so not in git): put these 1024² WebP files in `tools/town-kit/tex/`: `roof_tiles_07_*`,
   `roof_tiles_09_*`, `wooden_roof_tiles_05_*` (`col nor ao h r`), `plaster_wall_02_*` (`col nor r`), `wood_01_*`,
   `cobblestone_01_*` (`col nor ao h r`): from freestylized.com, the same names, each made a 1024² WebP; the lawn and
   path paints are the game's own (`assets/ground/`). So on Pages `tools/town-kit/preview.html` and a page built from
   it have no textures: to show her the town as it looks, use a page private to her (as her artifact); never put the
   stand-ins in git.
5. Look: `THREE_DIR=…/three python3 tools/town-kit/views.py OUT.png 2 900 600 'label|tx=0&ty=0&tz=0&dist=90&dx=-0.6&dy=0.9&dz=1'`
   (query in `preview.html`'s header; Playwright, Chrome, and trimesh, numpy, Pillow for the checks); the page:
   `python3 tools/town-kit/shoot_page.py OUT.png 412 860 town`.

## How the kit is made (rules to keep)

- **Frames.** Sculta / layout: x east, y north, z up; three.js: (x, z, −y). A wall piece: x along the wall (−1..1),
  z up (0..3), outer face on y = 0 facing −y. Roof pieces sit at the wall top minus `SEAT` (0.1995): a run along x,
  turned for y. Spans 8 m and 6 m (`_s6`), eaves 0.6 m, slab 0.35 m, pitch 52°.
- **A house** (`build_house`): its frame's origin at its front-left corner on the street line of its top storey; x
  along the street, y into the lot. Each storey below steps back one jetty (0.3 m) between side walls that run to the
  street line (stone corbels under the jetty at the inner posts). Modules per storey, ground floor first: `gplain
  gwindow gdoor ggate gshop` (stone) / `plain brace brace_m cross window` (timber); `+1..3` a flower box, `+L/+M` a
  lantern right / left of a door.
- **Fire walls** 0.44 m thick on the lot line; each house's walls and roof run 2 cm into it. Its profile is the union of
  both houses' storeys (pier 8 cm before the outer facade, two corbel courses where a pier steps forward), their roof
  outlines 0.40 m higher, heads 8 cm past the eaves on three corbel courses, and a chimney stack over the higher ridge
  where wanted (the flue rose in the fire wall); dressed stone 0.33 m from each end and a 0.55 m plinth, a stone
  coping 4 cm over each face. Neighbours of any heights and depths fit.
- **Levels of detail.** Three sets of every piece (`_l1`, `_l2` names): level 1 without bevels, plain shutters and
  boxes (about 1/3 of the triangles), level 2 without tile rows, brackets, beds, small fittings (about 1/5:
  `DROP` in `facade_kit.py`). A building's pieces go in groups `<id>_facade`, `<id>_roof`/`_tiles`/`_trim`/`_brackets`,
  and the lower levels under `lod1/…`, `lod2/…`. The viewer merges each building and level by material into a
  `THREE.LOD` (switching at 38 m and 85 m) and draws the sun's shadows again when a level changes. Chimneys, fire
  walls and props outside the houses are the same at every distance.
- **Sculta's limits and traps.** A script holds at most 4,096 statements: `Scene.scripts` splits the scene (one or more
  scripts per level), `pack_model.py` merges the built files. Two `inst()` of one piece in different groups share a
  default name and the later replaces the earlier: every `inst` gets its own `name=`. Booleans tear on faces in one
  plane: members stand 1 mm apart (`EPS`), and a cutter runs well past both faces of what it opens (an opening's cut
  goes 0.5 m through the wall either side), never ending in one of them. three's GLTFLoader numbers
  repeated names (`e_roof`, `e_roof_1`): the viewer's patterns strip the number.
- **Z-fighting** (what flickered on her phone): two surfaces of different materials in one plane, facing the same way,
  where they can be seen. Faces back to back are hidden; the same material in one plane draws the same (the viewer
  shades from world position). Check with `coplanar.py SCENE.glb 1.0` on a level-0 part (`out/town_part0.glb`): the
  pairs it always lists are hidden ones (gable bases and tops under the roof, a roof's tile rows and beds inside the
  slab, floor-level tops inside the houses).
- **Historical rules the generator follows** (from the session's reading on the history of German towns):
  lots narrow and deep at right angles to the street; small burgher houses 4–7 m wide; stone fire walls with
  timber-framed upper floors (Freiburg, 13th–14th c.), eaves-fronted houses sharing their side walls; gable fronts
  jettied storey over storey; eaves-drip lanes about 1–1.6 m (Aachen); bare fire walls at the ends of rows were seen
  as ugly by the 19th century, so they are used sparingly.

## The generator (`towngen.py`)

The old core (houses A–E, the back street's row) stays where it is; six frontages along the two streets reach out to
x = ±45 m (`FRONTAGES`, with `STREETS` and lanes at the ends). Each frontage is filled 48 ways and the fill that uses
it best, with both kinds of house where there is room, is kept: a free gable-front house, a run of 2–4 eaves-front
houses sharing fire walls (now and then ending in an open fire wall), or toward the edges a one-storey half-hipped
cottage. Taller, richer houses (three storeys, shops, signs, merchant's gables with loading door and hoist, cross
gables) toward the middle; neighbours differ in roof, shutter and plaster colours; garden beds and some wattle fences
behind. Everything comes from the seed.

## The wall's trial (`town-wall.html`), now in stone

https://myadisak175-dotcom.github.io/liora-farm/town-wall.html (10 Dec 2026; nothing of the game is touched but the
player's one new allowance, below). A stretch of the town's wall on the town's west side, the town behind it, the field
falling away before it, and Vivi playing as in the game (`player-moves.js`); 📍 ไปที่… puts her at each place.

- **Tried first in plain blocks** (#425: a walk 9 m up, roofed north of the gate and open south of it, stairs up from
  the town). She liked it ("ชอบ") and chose: the walk **open all along** ("เปิดโล่งตลอดแนว"); **no stairs**, she climbs
  ("อา บรรได ออก ก็ ได้ นะ มัน ปีนได้แล้ว"); the wall **25 m high** ("อยาก ให้กำแพง สูง กว่านี้ สัก 25 เมตร"); the real stone
  wall next ("กำแพงหินของจริง"); cannons of **iron on wooden carriages**.
- **One plan, read twice** (`town-wall-world.js`, `PLAN`): as her level, a floor map read by `cave-level.js`, the caves'
  own reader (several floors over one spot: the gate's passage under the walk; the open sky a roof 300 m up), so
  climbing, hopping off an edge, falling and vaulting a low thing are the game's own; and as the wall kit's stones
  (`town-wall-kit.js`, one draw a material). The houses (`town-backdrop.js`, level 1) are solid to her and not to be
  stood on (their spans painted 255: walls); colliders for the cannons. The floor map's columns sit at the middles of
  the plan's 0.4 m cells, so a face of the plan falls between two of them.
- **Its sizes now**: the walk 25 m up and 4 m wide, the wall 5 m thick with its parapet, its base battered 1.6 m out
  over its lowest 6 m with a cordon where the batter ends; an open parapet 1 m thick on the field side only, merlons
  1.8 m over the walk and 1.6 m long (a slit through each), embrasures 1.0 m and 0.8 m; nothing on the town side. The
  gate a round arch 6 m wide and 9 m high, the walk over it, the batter cut back 1 m either side of it. Round towers
  33 m high (12 m across at the ends, 9.2 m either side of the gate), battered and corded as the wall, a platform at the
  top inside a ring of merlons turned so an embrasure faces the field; cannons on every tower (three on each end tower)
  and five along the walk. The field falls 3 m over 19 m from the batter's foot.
- **The wall kit** (`town-wall-kit.js`): its pieces made in code to any such plan (`wall`, `tower`, the gate's slab with
  its voussoirs and jamb quoins, `cannon`: an iron barrel with its rings, breech and trunnions on two cheeks and four
  trucks). The stone's pattern is drawn in the shader from each surface's own metres (its uv): courses, stones each a
  flat patch of its own shade, soft joints that fade before they are thinner than a pixel; it stands in until her
  textures come. No two faces of different stones in one plane where they show (`coplanar.py` on it, exported: none).
- **A drop taller than the game's**: `player-moves.js` keeps her from any drop over 20 m (she stops at its brink, or
  climbs down) and fetches her back from a fall of over 27. A level may now allow more, `level.farDrop` (m at the
  player's own height); this one says 28 (35 m at Vivi's), so she may walk or jump off the walk into the town or off
  an embrasure into the field. Without it (every other level) nothing changes; the game was loaded and walked in after.
- **What she can do** (checked headless, her own moves stepped by `wallTrial.run`): climb the outer face in about 15 s
  and come over a merlon onto the walk; walk the whole walk at 25 m, over the gate, to an end tower and climb it (8 m)
  onto its cannon platform; walk or jump off into the town (a 25 m fall); jump from an embrasure into the field; walk
  through the gate from the field into the town; climb the inner face from the town.
- **What it costs a phone**: the heaviest of its seven places 77 draws and 0.52 M triangles a frame, the sun's shadows
  included, upright and on its side.
- **Not yet**: her textures for the stone; the town's own ground and streets in front of it; a stampede to defend
  against, one day. (The castle came from the same kit: *The castle's trial*.)

## The castle's trial (`castle.html`)

https://myadisak175-dotcom.github.io/liora-farm/castle.html (10 Dec 2026; a page of its own: nothing of the game is
touched). She asked: "ปราสาท ขอ แบบ ยิ่งใหญ่ เลย นะ โซนปราสาท ก็ สำรวจได้ มี โบสถ์ มี อะไรก็ว่าไป", after three looks
were shown her; the one recommended was built: a fortress on its rock (Hohensalzburg) with Burg Eltz's warmth (a
stone base, timber-framed storeys, pointed turrets).

- **The plan** (`castle-world.js`, `PLAN`; its header has it whole): a rock east of the town, its top (the outer ward)
  30 m up, the inner ward's platform 38 m. A road up its west face in three legs from the high street's end, each a
  shelf 7 m wide with a parapet on its open side. The outer walls (walk 14 m over the ward, 4 m thick) round x 96..204,
  z -52..52; on the town's side the gate between two towers and five round towers for cannons (eleven cannons); round
  towers on the other sides with their merlons round a drum under a cone of slate. The church in the ward's north-west
  (its tower 11 m square, a walk round its spire at 64 m, the spire's cross at 96 m: the castle's tallest; a nave of five
  bays and an apse, to walk into: the tower's hall, pews, the altar up a step, tall windows of stained glass, a pointed
  barrel of boards over it all). Barracks and stables along the south wall, the well in the middle. A ramp up the inner
  platform's west side to the inner gate (a square tower, its passage under a round arch); the inner ward's walls
  (walk 50 m) and its two towers; the palace along its south side, its face down to the outer ward (a stone base with
  windows, two storeys of timber framing, turrets at its outer corners, chimneys); the keep (16 m square, 40 m high,
  battered, a turret at each corner of its top).
- **One plan, read twice**, as the wall's: her level (a floor map of 525 × 360 columns 0.4 m apart, two floors where
  there are two: under the church's roof, through the gates) and what is seen. Every piece of the kits says where it is
  solid as it is made (`kit.solid`, in the piece's own frame: `kit.at`, `kit.run`); the land is a function of its own
  (`groundAt`), the same for both. `level.farDrop` 34 (42 m at Vivi's): she may jump off the keep into its courtyard.
- **The kits** (`town-wall-kit.js` `?v=2`, `castle-kit.js` `?v=1`): every piece stands in a frame (moved, turned) and
  says where it is solid; the new materials (dressed ashlar for the church, slates, plaster, timber, glass; the stones
  inside the church in their own dimness; stained glass drawn in its shader, unlit, so it glows in the dim nave: deep
  blue with a band of ruby and gold every 1.7 m, calm by her rule); a face with openings (`face`: reveals, panes,
  mullions, louvres) and their dressed surrounds; timber framing (posts, rails, braces, windows in every other panel);
  slate roofs (gables, verges, ridges, eaves' undersides); cones in bands. The town wall's stones are made byte for
  byte as before (checked).
- **A top she can stand on**: her climb holds only to a face that leads to one (`player-moves.js`, `caveClimbable`).
  A cone's tip is none, so every tower with a pointed roof has its merlons round a drum and the cone on the drum (she
  climbs onto the merlons and walks round it), the inner gate tower is open at the top, and the church tower's parapet
  is 0.9 m thick (at 0.45 she could not get over it).
- **The land is a stand-in**: Gemini is making the world's heightmaps (her word, 10 Dec 2026: "ตอนนี้ Gemini กำลัง ทำ
  hightmap อยู่นะ"). The castle needs from any land: its two levels flat under it (30 m over x 93..211, z -61..61 with
  bulges round the towers and the gate's terrace at x 78..96, z -32..-2; 38 m over x 151.6..192.4, z -30.4..28.2,
  whose faces are the revetment's masonry) and a way up to the gate. To set it on another land, give `groundAt` that
  land and keep those levels; the hill's own mesh (`buildHill`) is then the land's.
- **What she can do** (checked headless, her moves stepped by `castleTrial.run`): walk from the town's high street up
  all three legs and both bends (about 50 s), through the gate, into the church to the altar and out, to the well, up
  the ramp, through the inner gate to the palace's door; climb the keep from its courtyard (23 s to 78 m) and jump off
  it into the courtyard; climb the curtain from the ward (8 s), the rock and the wall from the meadow, the church's
  tower to the walk round its spire, every kind of tower, the church's, palace's, barracks' and apse's roofs; drop off
  the gate's terrace to the road below. No page errors. No two faces of different stuff in one plane where they show
  (`coplanar.py`: one pair left, inside a tower's closed body; one sliver where a window's surround meets its reveal).
- **What it costs a phone**: the heaviest of its twelve places and three views from afar 92 draws and 0.73 M triangles a
  frame, the sun's shadows included (its 2048² map, 180 m across, follows her a texel at a time), upright and on its
  side. Its level is made in about 1.4 s on a desktop (189 k columns).
- **Not yet**: her textures; the land from the world's heightmap; inside the keep and the palace; a flag on the keep;
  the town's other half in her level (she walks only its east end).

## The hill quarter's trial (`town-alleys.html`)

https://myadisak175-dotcom.github.io/liora-farm/town-alleys.html (10 Dec 2026; a page of its own: nothing of the game is
touched). Offered the next sets of pieces for her town (terraced alleys; a stone bridge and harbour; the districts' own
buildings; things in the street), she chose **"ซอกตรอกขั้นบันได"**: retaining walls, stairs, arches over the alleys,
houses stepping down the slope, many ways through (her town: "ใหญ่มาก ซอก ตรอก เดิน สำรวจได้หลากหลาย"). The market
square, its fountain and the great landmarks are Gemini's (#429): not here.

- **The plan** (`town-alleys-world.js`, `PLAN`): a slope facing south in five levels 6 m apart (y 0 to 24), each held by
  a retaining wall along x; on each level a row of houses 12 m deep facing south onto a lane 6 m wide; the rows' backs
  on the walls' lines. The grand stair (6 m wide) up through every row; two alleys of steps (3 m) in each row, one under
  a room that bridges it; at the rows' ends, steps along the retaining wall's face (east and west by turns); a paved
  square with the well at the foot; round the quarter the levels go on as terraced gardens. 52 houses from a seed.
- **The kit's rules** (so the town's slopes are built alike; `town-alleys-kit.js`): a step 0.18 m high and 0.34 m deep;
  a flight of 6 m has a landing of 2 m half way. A house built into the slope: a stone storey of 3.2 m on the lane below
  (its door, a window beside it), two timber-framed storeys of 2.8 m, so the top storey's floor is level with the lane
  above (6.0 m) and a back door opens onto it; its ends are fire walls of stone up to that lane, timber over them where
  an end shows (an alley, a row's end); its ridge along the lane or its gable to it; plaster in the town's colours (cream,
  butter, peach, mint), clay tile roofs (red, orange, ochre, brown) or slate, shutters (red, blue, green, yellow) on
  some, a chimney on half. A room bridging an alley stands over the alley's foot (2.6 m deep, where the steps are low),
  its floor level with the houses' top storey, on a round arch springing at 3.9 m with a ring of voussoirs; it is set
  6 cm back from the houses' fronts. Retaining walls battered 0.25 m with a coping; a parapet 1 m high where the lane
  above has open air before it.
- **On the kits**: `town-wall-kit.js` `?v=3` gains the town's colours (plasters, tiles, shutters); `castle-kit.js` `?v=2`:
  a timber storey may take a door, shutters and a plaster colour, a roof its tiles, and a roof that meets a wall has no
  verge boards. The castle and the town wall are made byte for byte as before (compared).
- **What she can do** (checked headless): walk up the grand stair from the square to the top (about 15 s), down an open
  alley and along the lanes, through the alley under a bridging room, up the steps along a wall onto the lane above;
  climb a house's front and its roof to the ridge (9 s), jump from roof to roof across an alley, jump off a roof to the
  lane, climb a retaining wall and its parapet. No page errors; no faces of different stuff in one plane (`coplanar.py`).
- **What it costs a phone**: the heaviest of its seven places and two views from afar 40 draws and 0.18 M triangles a
  frame, the sun's shadows included, upright and on its side. Its level is made in about 0.5 s (96 k columns).
- **Not yet**: her textures; the quarter on Gemini's metropolis terraces (Tier 3a / 3b) when she wants it; inside the
  houses; flower boxes, lanterns and signs where someone would have put them.

## The river's trial (`town-river.html`)

https://myadisak175-dotcom.github.io/liora-farm/town-river.html (10 Dec 2026; a page of its own: nothing of the game is
touched). Asked for the next set ("ทำ ชุด ต่อไปค่ะ"), she chose **"สะพานหินกับท่าเรือ"**: a stone bridge of several arches
across the river, a stone quay, timber piers, boats moored, to fit the river of Gemini's metropolis (#428, #429,
`docs/metropolis-plan.md`). Its heights are Gemini's, so the pieces go straight onto that river: the water at 0 m, the
quay at +2.5 m, the town's bank at +6.5 m, the bridge's crown at +7.8 m, the far bank at +4 m.

- **The plan** (`town-river-world.js`, `PLAN`): the river 54 m wide from west to east, bending north past the quay and
  away south at either end, out of sight (her rule: *Water*). On the outside of the bend the bed is deep right up to the
  quay's face (4.5 m); across it, on the inside, a long bar of sand, a beach going up to grass and the meadow; at the
  bridge a straight reach, deepest in its middle. The quay (+2.5 m) along the north bank from its wing wall to the
  bridge, 10 to 18 m deep, paved; behind it the wall of the town's terrace (+6.5 m) with a ramp and a flight of steps
  up it; on the terrace a lane and a row of the hill quarter's houses facing the river. The bridge (x 30) runs south
  from the terrace in four arches (12, 12.5, 12.5, 11.2 m) on piers 3.4 m thick, its gate tower on the abutment over the
  quay, its deck rising to +7.8 m and coming down to a causeway onto the meadow. Four timber piers and two flights of
  water stairs off the quay; two barges and four rowboats moored, one rowboat drawn up on the beach.
- **The kit's rules** (`town-river-kit.js`): stone the river wets is `wetStone` up to 0.3 m over the water (the same
  courses as `stone`, so they run on across the line). A bridge is drawn from a deck profile and its openings: each arch
  a segment of a circle springing at +1.0 m up to 1.25 m under the deck (a ring of voussoirs 0.7 m, standing out 6 cm;
  never more than a half circle: the piers go up instead); a cutwater either side of each pier (2.1 m), capped 1.4 m
  over the springing by a slope of dressed stone against the face; a parapet 1.05 m with its coping, a string course
  under it. A quay's face follows a line (corners mitred), its coping flush with the top and 8 cm out over the water,
  rings on the face every 9 m, stone bollards behind the coping every 14 m. Water stairs stand out from the face along
  it (a landing 0.35 m over the water, steps on down into it, a dressed edge stepping with the flight on the open side).
  A pier: boards across it on three joists, caps on pairs of piles 2.6 m apart, two bollards at its end, its deck level
  with the quay. Boats are flat-bottomed: a rowboat 4.4 × 1.36 m with two thwarts, a barge 12.5 × 2.7 m with a long
  rising bow and a hut of boards at the stern; moored against their fenders (12 cm off), never with a slot of water
  beside them to fall into.
- **The water is the game's** (`stylized-water.js`, as the game's maps lay it): a ribbon down the river carrying the flow,
  over a picture of the bed (`createHeightField`: the quay's own bed under the quay, so no foam lines its face); the
  wave simulation round her, the picture through the water (the bed, the wet stone, the piles, the boats, her) and the
  mirror on it every other frame; drops and a ring for a splash, no crown (her rule). Each boat rides the swell a little
  in a group of its own, a lid in its depth alone keeping the river out of it. The light is put on the water's layer too
  (three.js lights only what is on a pass's layers: without it the bed through the shallows was black), and the sun's
  shadows are drawn once a frame, not for each of the water's pictures. The air is the game's by day
  (`ambience-places.js`: the wind, the birds, the river along its bank).
- **On the kits**: `town-wall-kit.js` `?v=4` gains the river's materials (`wetStone`, `planks`, `hull`, `boatWood`,
  `rope`); `castle-kit.js` `?v=3`: a roof's overhang may differ at its two ends; `town-alleys-kit.js` `?v=2`: a house's
  roof has no overhang at an end against a neighbour (two roofs in one plane flickered where they met). The castle and
  the town wall are made byte for byte as before (compared); the hill quarter's roofs now meet their neighbours flush.
- **What she can do** (checked headless): swim to the quay and climb its face, then the terrace's wall into the town;
  walk down the water stairs into the river; along a pier and off its end; over the bridge from the gate tower to the
  meadow (her run, about 20 s); jump off the parapet into the river; wade in from the beach until she swims; swim onto a
  barge, and from it up the quay. No page errors; no faces of different stuff in one plane (`coplanar.py`).
- **What it costs a phone**: every pass of a frame counted (the shadows, the picture through the water, the mirror, the
  screen): the heaviest of its seven places and four views from afar 186 draws and 0.78 M triangles upright, 192 and
  0.78 M on its side. Its level is made in about 1 s (246 k columns).
- **Not yet**: her textures; the pieces on Gemini's river itself when she wants it (the bridge at its South Bridge Gate,
  the quay and piers at its harbour); cargo on the quay; a jetty on the natural bank.
## The district buildings: the adventurers' guild (`town-guild.html`)

https://myadisak175-dotcom.github.io/liora-farm/town-guild.html (10 Dec 2026; a page of its own: nothing of the game is
touched). Of the sets left for her town she chose **"อาคารประจำย่าน"** (the districts' own buildings: the adventurers'
guild, the inn, the smithy, a noble's house, one at a time), the guild first, and that she can walk into it ("เข้าได้").
(Not the guild of 24–25 Nov on the old branches `guild-hall` and `guild-in-village`: that one was the village kit's.)

- **After the guild halls of the time**: Hildesheim's butchers' guild hall (1529: its gable 26 m to the market, storeys
  jettied one over another), Michelstadt's town hall (1484: oriels at its corners under pointed roofs), the Diele of a
  merchant's house (Lübeck, Lüneburg: a hall two storeys high inside the street door, a wooden gallery along it reached
  by a stair standing free in it, a high window wall). The adventurers' guild of an isekai town is such a hall: its
  counter, its quest board, its tables.
- **Its sizes** (`district-kit.js`, `GUILD`; its own frame: x 0..16 along its front, z 0..17 into its lot, its front at
  z 0): a stone ground floor 6.4 m high, walls 0.8 m thick (the portal a round arch 3.2 m wide springing at 3.2; cross
  windows of dressed stone with mullion and transom; quoins long and short by turns; a plinth 0.5 m; stone benches along
  the front); the hall's floor 0.18 m up (one step); two timber storeys of 2.8 and 3.0 m, the first jettied 0.4 m on the
  front and sides, the second 0.75 m on the front (joists' heads, a filling board, a soffit, a bracket under each post);
  eaves at 12.4 m; a roof of slates at 55 degrees, its ridge at 24.4 m from the great gable to the back. The oriels:
  eight-sided, 1.05 m to a face, corbelled out of the front corners from 4.85 m, timber-framed to 13.3 m (a window in
  each face on each storey), slate spires 6.3 m. The gables in tiers (12.4, 15.3, 18.2, 20.9 m, then the point), a
  moulded beam between them; the great one with the loading door in its third tier and the hoist over it. The belfry a
  third of the way back: an eight-sided base hung with slates, its floor 1.35 m over the ridge, posts and a rail, the
  bell, a spire 5.6 m and a vane.
- **Inside** (the hall: x 0.8..15.2, z 0.8..16.2): flagstones, oak panelling to 1.2 m (board and batten, a rail, a
  skirting; not across a door nor behind the hearth); a ceiling of boards on joists, a great beam across on two oak
  posts on stone feet with braces; the gallery along the back (its floor at 3.4 m, from z 12.6) on a beam and two posts,
  a balustrade of flat balusters with the guild's arms on it; the stair (18 risers of 0.18 m, open treads on two strings,
  a rail on its open side) along the wall on her left as she comes in, from z 7.2 up to the gallery; the counter under
  the gallery (6.6 m, panelled, an open ledger and two lanterns on it), shelves of ledgers behind it either side of the
  back door; the quest board by the door on her left (notices pinned, a little roof, a lantern); the hearth on her right
  (jambs, a mantel beam, a hood to the ceiling, its fire); four trestle tables with benches; two chandeliers of eight
  candles over the aisle; a chest and a bench on the gallery; the portal's doors standing open against the walls.
- **The inside's light** (`town-wall-kit.js` `?v=5`, `LAMPS`): what is inside has its own materials (`hallPlaster`,
  `hallPaving`, `hallStone`, `hallTimber`, `hallWood`, `parchment`, `leather`), lit by up to eight lamps the page hangs
  in the world (warm, gone within 7 m; a candle's, a lantern's, the hearth's flickering) and by a quarter of the sky's
  light; the sun comes in through the windows with its shadows as everywhere. Nothing outside uses them, so nothing
  outside is lit through a wall. Flames (`flame`) and glowing panes (`glow`) are unlit; a window seen from inside is
  `roundels` (bull's-eye panes in lead, pale green, unlit: the day behind them).
- **What she can do** (checked headless, her own moves stepped): walk in through the portal to the counter; up the stair
  onto the gallery and along it; climb either side wall over the jetty, up the roof to the ridge and into the belfry;
  jump or slide off the roof into a lane (`level.farDrop` 26). A gable end leads to no top she can stand on (the roof's
  edge at 55 degrees), so she does not climb the front or the back: as the castle's walls, she stands at their foot.
  No page errors; no faces of different stuff in one plane (`coplanar.py` on the whole scene exported from the page).
- **What it costs a phone**: every pass of a frame counted, the heaviest of its eight places 96 draws and 0.23 M
  triangles, upright and on its side. The castle, the town wall, the hill quarter, the river and the plaza are made byte for
  byte as before (the wall kit's new makers are empty on their pages).
- **Not yet**: her textures; the smithy and a noble's house (ask her which next; the inn: below); the guild on Gemini's
  guild quarter (#428: its pad inside the West Stampede Gate) when she wants it; its upper floors inside; people in it.

## The district buildings: the inn (`town-guild.html`, on the guild's square)

https://myadisak175-dotcom.github.io/liora-farm/town-guild.html (10 Dec 2026; the guild's page: nothing of the game is
touched). Of the districts' buildings left (the inn, the smithy, a noble's house) she chose the inn next, on the same
square as the guild ("จัตุรัสเดียวกับกิลด์": Gemini's metropolis plan has them in one quarter, `6. guild_quarter`,
"ย่านกิลด์นักผจญภัย & โรงเตี๊ยม"), walked into as the guild is.

- **After the coaching inns of the time**: a Gasthof on a market, its long front to the square under a roof with a wall
  dormer, a carriage way through its ground floor into a yard behind; the stable and the guests' rooms round the yard,
  the rooms reached by an open timber gallery (old inns of Regensburg, Nuremberg's courtyards, England's galleried inns).
- **Where** (`town-guild-world.js`, `PLAN.inn`): the square's east side, its front on the houses' line (x 24) from z 19.6
  north to z 1.6; lanes 1.6 m wide either side going east past its lot (to x 50: the stable at its back, on the meadow);
  the east row of houses split either side of it.
- **Its sizes** (`district-inn.js`, `INN`; its own frame: x 0..18 along its front, z 0..26 into its lot): the front range
  18 x 11 m. A stone ground floor 4 m high (walls 0.6 m, quoins at the front corners, a plinth): the taproom's double
  door (1.7 m, a round arch) between two cross windows, the carriage way's round arch (3.2 m, springing at 2 m, a
  keystone, guard stones at its feet), the same arch to the yard. Two timber storeys (2.8, 2.6 m) jettied 0.4 m over
  the square, shutters; eaves at 9.4 m. A wall dormer 5.4 m wide over the door: a storey over the eaves, its gable to
  the square. Tiles at 55 degrees, the ridge at 17.5 m; the hearth's chimney by it. The sign: a gilded tankard hung from
  an iron bracket 1.9 m out, its foot at 3.5 m. Lanterns by the door, benches.
- **The taproom** (x 0.6..13.2, z 0.6..10.4): floorboards; a ceiling of joists on a great beam and two oak posts with
  braces; panelling as the guild's. The hearth on the end wall (a hood to the ceiling, the fire, a cauldron on its
  crane). The bar along the back (panelled, a darker top, tankards, a lantern at each end), four casks on a cradle
  behind it with their taps, two shelves of tankards and jugs. Four round tables and their stools (tankards, candles);
  two lanterns hung from the great beam. Its lamps: the hearth's (it flickers), the bar's two, the two hung, a candle
  upstairs: the page has 16 lamps now (`town-wall-kit.js` `?v=6`; the floor's boards are a maker of their own,
  `hallBoards`; the stable's `boards` and `hay` too).
- **Behind it, the yard** (paved): the guests' wing along its south side (x 0..4.4, z 11..20): the kitchen's and a
  store's doors in stone below; the rooms above in timber, along an open gallery 1.4 m deep on posts under the wing's
  roof (a balustrade of flat balusters); the stair up to it along the front range's back (22 risers, 1.4 m wide, open
  treads, a rail); one room open (6 x 4 m: two beds, a chest, a wardrobe, a little table under the window with its
  candle, its door standing open), the other's door shut. The stable across the back (x 6..18, z 20..26): boarded over a
  stone plinth; a tack room, its door shut; three stalls open to the yard (partitions, mangers with hay, racks over
  them, straw); the hayloft behind a wall dormer, hay in its door, the hoist over it. The yard wall on the north, its
  coping; a trough with its pump; a cart; barrels.
- **What she can do** (checked headless, her own moves stepped): in at the door to the bar and the hearth; through the
  carriage way into the yard and into the stalls; out of the taproom's back door under the gallery; up the stair onto
  the gallery and into the open room; climb the front (over the jetty, up the dormer or the roof to the ridge), the
  back, the wing, the stable, the yard wall from the lane. No page errors; no faces of different stuff in one plane on
  the whole scene (`coplanar.py`).
- **Her camera keeps her side of a house's wall** (`town-guild-world.js`, `wallReach`): the level's own camera
  (`cave-level.js`) takes rock thinner than 2.4 m out of its way (a cave's columns and fangs); a house's walls are thinner
  and its rooms smaller, so on this page the floor map is also read along the camera's line, and the first solid thing
  stops it 0.35 m short. In the guild too.
- **Learned for the next buildings** (her floor map's cells are 0.4 m): a door needs three cells (1.2 m), or her footing
  reads the walls beside it as a slope ("cliff") and she stops in it; a timber wall thinner than a cell must still fill
  one (the open room's air is kept a cell inside its walls); two jetties stacked make a face she cannot climb, one is
  fine (the inn has one; the guild's front has two).
- **What it costs a phone**: every pass of a frame counted, the heaviest of the page's fourteen places and eight views:
  103 draws and 0.27 M triangles upright, 104 and 0.27 M on its side (the guild alone: 96 and 0.23 M). The castle, the
  town wall, the hill quarter, the river and the plaza are made byte for byte as before.
- **Not yet**: her textures; the front range's rooms (its storeys are not entered); people (an innkeeper, guests); the
  smithy and a noble's house (ask her which next); the guild and the inn on Gemini's guild quarter (#428) when she wants.

## The district buildings: the smithy (`town-guild.html`, on the guild's square)

https://myadisak175-dotcom.github.io/liora-farm/town-guild.html (10 Dec 2026; after the inn she chose **"โรงตีเหล็ก"**,
placed opposite the inn on the guild's square while keeping `district-inn.js`'s API so it slots cleanly into
`town-city.html`).

- **Where** (`town-guild-world.js?v=3`, `PLAN.smithy`): west side of the guild's square at `(x = -24, z = 2.0)` facing east
  (`yaw = -PI/2`), occupying `16 × 24 m` (`u: 0..16, v: 0..24`), flanked by `1.6 m` paved side lanes (`smN = 0.4`,
  `smS = 19.6`), with the west row of half-timbered houses split north and south of it.
- **Zone 1 — Open-front forge porch** (`u: 0..7.4, v: 0..10.5`, floor `+0.12 m`): dressed timber posts on stone plinths and
  eave braces supporting a steep `tileBrown` lean-to roof pierced by a `14.2 m` ashlar chimney stack. Blazing stone hearth
  with `glow` coal bed, forged bar, animated `flame`s, splayed iron hood, and `LAMPS` (#1); double leather bellows with
  tuyere nozzle & rocking overhead lever; master anvil + hammer on an iron-banded oak stump; `water` quench trough; treadle
  grindstone wheel; tool rack & steel ingot stack; wrought-iron hanging anvil sign; and a `2.2 m` arched passage (`v = 5.8`)
  into the shop.
- **Zone 2 — Walk-in weapon & armor shop** (`u: 7.4..16.0, v: 0..10.5`, floor `+0.18 m`): masonry front with open double
  oak doors (`1.8 m` round-arched portal at `u = 11.7` flanked by lanterns) and cross windows; interior `hallBoards` floor,
  oak panelling, hanging beam lantern (`LAMPS` #2), counter with broadsword & open ledger, weapon racks, two knight armor
  stands with shields, wall arms, and a `1.4 m` rear door opening through the gallery bay into the yard.
- **Zone 3 — Walkable upper master's room & storage loft** (`+3.80 m`): 20-step exterior oak staircase (`u: 1.8..7.6`)
  using a continuous walkable slope in `floorMap` rises onto a covered timber gallery (balustrade + `LAMPS` #3, twin outer
  posts framing the doorways at `u = 9.45` and `13.25`), through an open `1.45 m` door into the single-jetty `plasterOchre`
  half-timbered upper storey (`jetty` lowered to `G - 0.20` so joists stay flush below floorboards): bed, desk with
  flickering candle & blueprints, chest, and billet/leather/crate shelves under `roundels` windows and a `tileBrown` gable roof.
- **Zone 4 — Paved rear coal & cart yard** (`v: 10.5..24.0`): stone perimeter walls (`2.50 m`) with open `2.8 m` rear gate,
  covered charcoal & ore shed (coal heaps, stacked firewood, barrels), spoked iron-rimmed delivery cart, wheelbarrow, and
  spare iron wheel rims. Five new viewpoints added to `📍 ไปที่…` (`places[14..18]`); `LAMPS` strictly within the `16` cap
  (`7 guild + 6 inn + 3 smithy = 16`).
- **What she can do & phone cost**: checked headless across all 8 walks/climbs (forge porch, `2.2 m` stone arch, front →
  rear door → yard, stair → gallery → upper master room, rear gate, South wall climb over single jetty onto `+10.76 m` roof,
  guild & inn regression walks); `0` coplanar pairs (`37` meshes, `92,798` tris); heaviest frames `54 → 57` draws /
  `170,792 → 183,766` tris (`0.18 M`) upright and `55 → 56` draws / `171,209 → 183,386` tris (`0.18 M`) on its side (`26`
  progs); `town-wall`, `castle`, and `town-city` regressions and WebKit `412 × 892 DPR 2` all `0` err.
- **Not yet**: her textures; placing into `town-city.html`'s artisan ward; the noble's house; phone check.

## The market plaza & bell tower's trial (`town-plaza.html`)

https://myadisak175-dotcom.github.io/liora-farm/town-plaza.html (10 Dec 2026; a page of its own: nothing of the game is
touched). Continued from Claude's modular kit chain (`town-wall-kit.js` → `castle-kit.js` → `town-alleys-kit.js`),
building **"ชุดจัตุรัสกลางเมือง & หอระฆังยักษ์แบบละเอียด"** at the 92 × 64 m Plaza dimensions of Gemini's metropolis
(`docs/metropolis-plan.md`, `5. market_plaza` `(0, +128)` at `+7 m`).

- **The plan** (`town-plaza-world.js?v=1`, `PLAN`): inlaid square `92 × 64 m` (`x: -46..+46`, `z: -32..+32`) crossed by the
  20 m South Royal Avenue (`z: 32..52`) and 10 m East Market Avenue (`x: 46..64`); at `(0, -20)` the **62+ m Bell &
  Clocktower** (`baseHalf = 8.9 m`); at `(0, +6)` the **Grand Tiered Fountain** (`rStep1 = 7.6 m`); along `x = -46` the
  28 × 14 m **West Civic Guild Hall** facade facing east into the square; flanking **`shopHouse`** wings with 1.0 m
  medieval eaves-drip lanes (`ends: [true, true]`); a +6 m north retaining wall (`z = -32`) with centered 6 m
  `alleys.stairs` ascending to a North Terrace promenade (`zFront = -36.5`) and hill-quarter houses; 8 market stalls, 8
  stone benches, 12 street lamps, and 6 heraldic banners. Eight viewpoints in `📍 ไปที่…`.
- **The kit's rules** (`town-plaza-kit.js?v=1`): plaza-only materials (`pavingDark` with procedural masonry shader,
  `gold`, `clockDial`, `fountainWater`, `clothRed`, `clothBlue`, `clothGreen`, `clothCream`) live inside
  `town-plaza-kit.js` synced to `M.stone.f` so `town-wall-kit.js?v=4`, `castle-kit.js?v=3`, and
  `town-alleys-kit.js?v=2` stay untouched. Every exterior Bell Tower tier & `1.15 m` parapet is aligned to 3 cells
  (`0.4 m` grid) for clean walkability: Lower Gallery `12.5 m` (`baseHalf = 8.9 m`), Clock Shaft (`shaftHalf = 6.3 m`)
  with 4 gold-rimmed dials up to Sky Gallery `39.0 m`, Open Belfry (`belfryHalf = 3.9 m`, 4 × 5.5 m round arches, animated
  swaying Golden Bell), and Spire Walk `46.5 m` + corner pinnacles & slate spire; `level.farDrop = 52`. The Civic Guild Hall
  provides an open walkable 5-bay stone arcade facade here; the walk-in adventurers' guild interior kit is its own
  companion work (`#434`).
- **What she can do** (checked headless): walk N–S and E–W through the Bell Tower crossing arches; climb the outer pier in
  two stages Plaza → Lower Gallery (`12.5 m`) → Sky Gallery (`39 m`), stroll round the exterior Sky Gallery and under the
  swinging Golden Bell, and drop/leap across the tiers down to the Plaza (`46.5 → 40.18 → 0.03 m`); walk through the
  5-bay Guild Hall arcade; climb the +6 m North Grand Stairs; auto-vault the Fountain coping (`1.38 m`) into the `0.65 m`
  basin and climb the central carved fountain pedestal (`3.18 m`). Zero coplanar overlap pairs (`coplanar`); `town-wall`,
  `castle`, and `town-alleys` draw unchanged; WebKit `412 × 892` DPR 2 boots cleanly with `0` errors.
- **What it costs a phone**: heaviest frame **62 draws / 185,870 triangles (`0.19 M`)** upright (`412 × 892`) and **61 draws /
  185,868 triangles (`0.19 M`)** on its side (`892 × 412`), `23` shader programs (`🏛 ลานจัตุรัส มองหอระฆัง`).
- **Not yet**: her textures; placing the plaza onto Gemini's `+7 m` pad `(0, +128)` and linking `#434`'s walk-in guild
  interior when she is ready; phone check.

## The arcane spire & academy's trial (`town-arcane.html`)

https://myadisak175-dotcom.github.io/liora-farm/town-arcane.html (10 Dec 2026; a page of its own: nothing of the game is
touched). Built on the modular town chain (`town-wall-kit.js` `?v=5` → `castle-kit.js` `?v=3` → `town-alleys-kit.js` `?v=2`)
matching the Arcane Spire landmark in `docs/metropolis-plan.md` (`10. arcane_spire` at `(-146, -18)`, `+27.0 m`, `~+91 m ASL`).

- **The plan** (`town-arcane-world.js?v=1`, `PLAN`): cliff-spur academy courtyard (`x: -26..+26`, `z: -28.9..+26`) entered
  across a **24 m Ceremonial Entrance Bridge** (`z: 26..50`) with Twin Crystal Gate Pylons; at `(0, -6)` the **65+ m
  octagonal Arcane Spire** (`R0 = 11.4 m`); along `x = ±26` twin 30 × 12 m **7-Bay Cloistered Academy Wings**; along
  `z = -30` a **North Cliff Overlook Wall**; crystal lamps, stone benches, and blue/gold banners. Eight places in `📍 ไปที่…`.
- **The kit's rules** (`town-arcane-kit.js?v=1`): arcane/gilding/crystal materials (`pavingDark`, `gold`, `velvetBlue`,
  `crystalShell`, `starSlate`) live inside `town-arcane-kit.js` synced to `M.stone.f` (`town-wall-kit.js?v=5`, `castle-kit.js?v=3`,
  and `town-alleys-kit.js?v=2` stay untouched).
  - **Walk-in Rotunda Hall** (`Rin = 10.05`, `hallCeil = 10.60`, open South Gothic Portal): lit by 6 warm `LAMPS` (`5` flame
    braziers + hanging astrolabe chandelier), central stepped dais + spinning brass/cyan Orrery, recessed oak bookshelves,
    lecterns, and a 26-step interior stone/oak staircase (`u = -8.4..-6.4`) onto a crisp octagonal **Library Mezzanine**
    (`+5.20 m`) with inner timber balustrades.
  - **Climbable exterior tiers**: 4 ordinal diagonal buttresses cap at `y = 10.45 m` so all 4 cardinal ashlar faces stay
    flush vertical climbable through three `3`-cell walkable decks (`parT = 1.20`): **Lower Observatory Terrace (`+11 m`)**,
    **Star Observatory Deck (`+31 m` with Brass Astral Telescope)**, and **Open 8-Column Celestial Sanctum (`+45.03 m`, golden
    star compass ring inlay)** under an open crown (`+54.4 m`), two counter-rotating **Golden Armillary Rings** (`R = 9 m` / `6 m`),
    and a bobbing cyan crystal (`y = 59.5 m`, apex `~66 m`). `level.farDrop = 58`.
- **What she can do** (checked headless): walk across the South Bridge and in through the Rotunda portal; climb the 26-step
  interior staircase onto the `+5.20 m` Mezzanine; climb the flush West face across all 3 tiers (`0 → 11 → 31 → 45 m`) to the
  Sanctum center; stroll the Observatory Deck and drop across tiers down to the Courtyard (`46.18 → 11.0 → 0.03 m`); walk both
  West and East 7-bay Cloister arcades. Zero coplanar overlap pairs (`0` pairs `>= 2 cm²`); `town-wall`, `castle`,
  `town-plaza`, and `town-guild` boot unchanged (`0` errors); WebKit `412 × 892` DPR 2 boots cleanly with `0` errors.
- **What it costs a phone**: heaviest frame **62 draws / 118,702 triangles (`0.12 M`)** upright (`412 × 892`) and **54 draws /
  118,644 triangles (`0.12 M`)** on its side (`892 × 412`), `27` shader programs (`🔮 ลานสถาบัน มองหอคอยเวท`).
- **Not yet**: her textures; placing onto Gemini's `10. arcane_spire` pad `(-146, -18)` at `+27 m`; phone check.

## The house system (`town-houses.html`)

https://myadisak175-dotcom.github.io/liora-farm/town-houses.html (10 Dec 2026; a page of its own: nothing of the game is
touched). Shown the trials' houses, each the same box (one height, one gable roof, one pattern of timbers), with three
pictures of old half-timbered streets ("ปัญหาเรื่องแพทเทิร์นสิ่งปลูกสร้างทำไงดี"), she chose of the fixes offered
**"ระบบประกอบบ้านไม่ซ้ำ"**: every house assembled from parts by rules, no two neighbours alike; first a page of the new
houses side by side, as in her second picture. Offered too and not chosen yet: weathered surfaces, the street's things
(signs, barrels, flower boxes), a few great houses to a street. **The trials' houses stay as they are until she says.**

- **The recipe** (`town-houses-kit.js`, `recipe(rng, { L, D, detached, prev, ends, shop })`): one to three timber storeys
  over a stone one (a narrow house more often tall), its eaves or its gable to the street (a narrow house more often its
  gable); each storey jettied 0.3–0.52 m over the one below, now and then not; the framing in one of the period's four
  patterns (`FRAMES`: plain; alemannic, wide panels and long braces; franconian, curved braces in pairs and St Andrew's
  crosses under the windows, often red; saxon, close posts, two rails, short braces at the corners); timber brown, red
  or grey; plaster mostly white or cream, now and then ochre, grey, butter or peach; roofs 49–62°, mostly clay (brown,
  ochre, a red now and then), slate, a few wooden shingles; a half-hip at a gable now and then; a ridge sagging a little
  with age; shutters on about a quarter (no red on red timbers, no yellow on warm plaster). A house with its eaves to the
  street may have a cross gable rising a storey from its front, or one or two dormers; chimneys. A house standing free
  may have an outside stair up one end to its first storey (a landing with a pent roof, its door) and a lean-to of boards
  at the other.
- **No two neighbours alike**: the next house differs from the one before in its height or its roof's way, and in its
  framing, its plaster, its roof's stuff and its shutters; a cross gable never stands next to a cross gable.
- **The parts' rules** (the period's, `docs/world-rules.md`, *Houses and the town*): windows in axes over the openings
  below; the door's arch and a shop's on the street. A gable is framed in tiers as the storeys are: a rail at each attic
  floor (2.2 m), posts on it beside its windows and between to its pattern's widths, braces by the pattern, a rail under
  its windows; its windows over the axes below that fit under the rakes (clear of the rafters), fewer and
  smaller up the gable, one in the middle where none fits; the rafters 3 cm under the roof (never in its plane). Under
  every overhang its soffit (the eaves, the verges, a half-hip, the dormers', the cross gables'), so nothing is seen
  through from below. In a row, a house keeps to its own lot: its end walls at a neighbour 5 cm in (their timbers flush
  with the line), no sill course there, its verge 1.2 cm out of the wall's plane; a gable-front house's eave stands 12 cm
  over a neighbour, 45 cm where it is shown.
- **The page** (`town-houses-world.js`, `PLAN`): a paved street along x; on its north side ten houses standing free with
  gaps between (each its own recipe: half-hips, outside stairs, lean-tos where it chose them); on its south side a row of
  houses side by side over 128 m, its two ends shown. `?seed=N` builds another (`PLAN.seed` 23).
- **What she can do** (checked headless): walk the street end to end and between the free houses to their yards; up an
  outside stair to its landing (its end rail she vaults); climb a house's back, its ends, a front with no jetty, over
  the ridge and down its front to the street; along its roofs. A front jettied over the street she does not climb: the
  jetty stands out over her (as the guild hall's). No page errors; no faces of different stuff in one plane
  (`coplanar.py`, the whole scene).
- **What it costs a phone**: the heaviest of its five places and three views from afar 86 draws and 0.33 M triangles,
  upright and on its side alike (every pass: the shadows and the picture). Made in about 1 s.
- **On the kits**: `town-wall-kit.js` `?v=6` in every page that maps it gains the houses' materials (`timberRed`,
  `timberGrey`, `plasterWhite`, `plasterOchre`, `plasterGrey`, `shingles`, `doorWood`): empty, and so not drawn, elsewhere.
- **Not yet**: the new houses in the trials (the hill quarter, the river, the castle, the guild's square) and on Gemini's
  metropolis, when she says; the other fixes offered; her textures; inside the houses.

## The whole town on the metropolis land (`town-city.html`)

https://myadisak175-dotcom.github.io/liora-farm/town-city.html (10 Dec 2026; a page of its own: nothing of the game or
of the trials' pages is touched). Asked whether the trials' houses should change to the new ones, she said first:
**"รวมงานที่ทำเข้าด้วยกันก่อนค่ะ จะได้เห็นภาพรวม"**. So every set made so far stands at its place on Gemini's metropolis
(`docs/metropolis-plan.md`: its heightmap, river, walls' lines, gates, lots, districts; `metropolis-world.js` is read,
never changed), and where no real set exists yet the metropolis's own blocks stay, so what is left to make is seen.

- **What stands where** (`town-city-world.js`, `CITY`):

  | set | where | how it was fitted |
  |---|---|---|
  | the stone wall (`town-wall-kit.js`) | along the plan's outer line (1.4 km, 18 towers) and the citadel's (6 towers) | as the trial: 25 m to its walk, towers 33 m (the citadel's 14 m and 20 m); level runs stepping with the land (a step where the land rises 2.4 m), their ends closed; the four outer gates and the citadel's as the plan has them, two towers out either side of each outer gate; cannons along the west (the stampede field's side) |
  | the new houses (`town-houses-kit.js`) | the quarters' rows (below); the plan's lots on the citadel and outside the walls (24) | a lot's house: one of the recipe, its front to the nearest road; an outside stair or a lean-to only where no lot is beside it |
  | the plaza, bell tower, fountain (`town-plaza-kit.js`) | the market pad, the tower and fountain where the plan has them | `buildPlaza` with `north`, `flanks`, `roads` false: the land's own roads and lots frame the square (the trial's shop rows stood across the west and harbour roads; its west hall across the west road; its north terrace is 6 m, the land's 9 m and further back) |
  | the guild (`district-kit.js`) | north of the west road, its front to it | moved 12 m east of the plan's block: the alley's steps up to the terrace begin behind it |
  | the inn (`district-inn.js`) | on the same road, west of those steps | as made: its front to the road, its carriage way through to the yard and stable behind; the steps go up between it and the guild |
  | the smithy (`district-smithy.js`) | north of the east road in the artisan ward, its porch at Alley 124 | as made on `+6.5 m` flat ground (`town-city-world.js?v=7`): open-front forge porch, walk-in shop, upper loft via stair & gallery, rear coal yard; `NE1` split (`NE1w`, `NE1e`) round it with a short rear-gate cart alley north into `NE0`; sealed before house rows so its raw kit arrays free immediately |
  | the cathedral (`town-cathedral-kit.js`) | the citadel's east pad, its front to the south | the cathedral as made; its forecourt paved to the pad's edge (the trial's ran 26 m further, with a terrace's parapets round it: this pad is level land) |
  | the arcane spire and academy (`town-arcane-kit.js`) | the spur | the spire as made, its portal turned east (the road comes from there); the two wings along the spur's north and west edges; no entrance bridge or overlook wall (the trial was entered from the south over a chasm, wings east and west, 76 m across: the spur is 60 x 54 m, entered from the east, drops south, a cliff north) |
  | the stone bridge, the quay, piers, boats (`town-river-kit.js`) | the plan's bridge line from the south gate; the harbour pad's edge | the bridge's four arches over the metropolis's river (its water at 0 m, as the kit was made for); the quay's face along the pad's edge, a strip of paving out to its coping; the river and its water are the metropolis's (flat: the boats lie still) |
  | the castle (`castle-kit.js`, `buildCastle`) | the crag, its gate to the south | the castle is 108 x 104 m, the crag's top 115 x 82 m: its north third stands past the crag on rock of its own (`castleLand`, drawn as the trial's rock), as does its inner ward; a stone bridge of two tall arches (the river kit's) climbs from the citadel road's end to before its gate |

- **Built up: the lower town, from the west gate to the plaza** (`CITY.lower`, `town-city-rows.js`; 10 Dec 2026, her
  word on seeing the town with a house on each lot: "Medieval town มัน ต้อง แน่น ไหม อันนี้ dead air เต็มไป หมดเลย", her
  picture of a street of joined houses, "มัน ติดกัน เป็น ซอก ตรอก ลัดไป นู้นนี่นั้นได้หมด", "ขอ จุดนำสายตา เด่นๆด้วยนะคะ";
  the rule is in `docs/world-rules.md`). In place of that quarter's 20 lots, 110 houses in rows: along both sides of
  the west road, the harbour road and the south road; along two lanes of its own south of the west road (S1, S2) and
  one at the bank's foot (N1), their rows back to back with the next street's (the depths are set for it); round the
  plaza's west, south and east sides. Five alleys cross them all, 2.4 m wide, every thirty metres or so, so there is a
  short way from any street to the next; the lanes and alleys are paved to the houses' fronts. What leads the eye: the
  west road runs to the bell tower; rooms on round arches bridge five of the alleys' mouths (the hill quarter's
  `bridgeRoom`); a small square with the well where S1 meets an alley; the two stairways up the bank are stone steps now
  (the hill quarter's `stairs`: behind the bell tower's arch, and between the inn and the guild with the arcane spire
  over them). A row is laid by `rows.row(way, …)`: its frontage filled exactly between the ways and kept places that
  cross it, each house against its neighbours, no two alike side by side.
- **Built up: the whole town below the citadel** (the same day: "ใช่ๆๆ ชอบแบบแน่น แบบนี้", "ต่อค่ะแน่นๆ"). Four quarters
  (`CITY.quarters`, `buildQuarters`), each on its own level of the land (`level`: a house only where all its ground is
  on it, never on a bank) and in its own box: **lower-west** (above), **lower-east** (the artisans' ward: the east road;
  NE1 (`NE1w`, `NE1e` round the smithy) and SE1 25.5 m either side of it, each running into the plaza through its side's
  row, NE1 at the bell tower; `NE0` along the lower bank's foot linked to the smithy's rear coal gate via a short cart
  alley; SE2 along the wall; alleys every 26 m; the forge's square with a well), **terrace-low** (+16: the switchback's level
  leg and TW0 west of it; TL1 under the bank above, in three pieces between the stairways; TL2 along the edge, houses
  on its south side only, their backs over the town below, the market and west alley steps arriving in it; TL3 to the
  east steps; TE east of the arena; the viewpoint's square), **terrace-high** (+26: the switchbacks' level legs, the
  spire at the street's west end; TH1 under the citadel's cliff; TH3 and TH4 east of the climbing road; the square
  where the middle steps arrive). A lane is drawn (`pts`) or a main street's line moved to its side (`line`, `off`,
  `x`: `offset`, `clipX` in `town-city-rows.js`); its depths are set so the rows of two streets meet back to back
  (a row needs its whole depth free: its last sample at `depth[1] + 0.3`); `again: true` lays a lane's side once more,
  shallower, for what is left (against the wall). Every quarter's ways are laid before any rows, so a quarter's rows
  see the next one's lanes. Houses stand against the town wall's inner face (1 m from it; 2.2 m round its corner
  towers). Left free: the arena's ring, the academy, the plaza, the guild, the inn, the gates. 412 houses in rows, 24
  on lots; 34 alleys; 4 squares; the four stairways between the levels stone steps. To see what is laid, and why a
  spot is empty: `world.rows.why(x, z)` ('quarter', 'level', 'way', 'kept N', 'house').
- **The banks as stone walls** (`CITY.banks`, `town-city-banks.js`; the same day: of the long grass banks between the
  levels seen from the town wall, "ช่องว่างเหล่านี้จัดการยังไงดี"; of the ways offered she chose "กำแพงหินซ้อนชั้น").
  Since her "ต้น เหตุ คือพื้น ใช่ไหม" (*The town's own ground*, below) nothing of a bank is found from the land: the
  plan's `town` (`metropolis.json`, written by `tools/town_ground.py`, which made the land to it) gives each bank's
  line (going east, the lower side on its right) and its runs (the stretches between stairways, ramps and the arena),
  and the land already steps there. Built (`banks.build`): the hill quarter's `retaining` along the face in pieces of
  4 m at most (each its foot from the land 1.2 m before the face, its top the terrace's plane: about 7 to 10 m), a
  parapet on it; the walk behind it on the terrace's plane (`banks.fillAt`: from 0.1 m behind the face to 7.5 m back;
  the town's ground is the higher of the land and the walk, so the level, the rows and the paving all see it); its two
  ends walled along x0 and x1, 10 m deep, capped with dressed stone as the wall's coping.
  Flights along the face (`stairs: [{ x, dir }]`: two flights of the hill quarter's steps with a landing between, against
  the wall, a parapet on the open side; a landing at the top with the parapet open behind it onto the walk; paving
  before it; nothing built there or within 2.2 m of its ends); what she meets of a flight reaches over the wall's face
  (no slot between the treads, the landing and the walk). By the town wall (`wallLane.x`) a flight up each bank
  (`banks.flight`), both sides faced. Around them: a lane at each wall's foot 10.5 m out (`line: 'upper' | 'lower', off:
  10.5`), its houses on the wall's side `fit` to the face and `tall` (their eaves 1.6 m under the walk: the roofs reach
  it); where a lane of the plan already runs close (N1, NE1; the plaza's north edge, `edgesFit`), that one. On top, a
  lane along the walk (`off: -2.5`, half 2, not paved: the fill is), its houses on the far side facing it (the view).
- **The lane along the town wall** (her "ซอยเลียบกำแพง มีบ้าน"): inside the west wall (x −197.5..−189) the land lies on
  each level, the lower town's and the two terraces' planes (`town_ground.py`'s `LANE`; it was a ramp from 6.5 m up to
  26 m); the lane runs along it (`WL0`, `WL1`, `WL2` at x −192.5: `any`, its houses at any height), the two flights by
  the town wall between its parts. Its houses on the
  wall's side stand over the ramp: a row's houses sit at the street's height before them, their stone storey taken down
  to the land's lowest under them (`spec.base`, the rows: `town-city-rows.js`); on the town's side their row is `fit`
  to the houses behind. The lanes of the levels start east of it (x −182).
- **Near and far** (`town-city-quarters.js`). A house of the system is 4 to 6 thousand triangles and takes some 3 to 6
  ms to make; 436 of them whole would be 2.2 M triangles and 200 MB. So every house is laid once, at load, LIGHT
  (`createHouseKit(kit, castle, { mode: 'light' })`: the same recipe and the same calls, but a beam its front face only,
  a curved brace straight, a window, a door or a shop a dark pane on the wall (no reveals, bars, glass in a recess,
  straps), a surround a flat band, the joists' ends one band, a roof's slopes whole, an outside stair one slope, an end
  against a neighbour plaster only; about 740 triangles, 1.3 ms) into one kit whose solids are her level's (exactly
  the whole house's: the same `solid` calls). The light houses are one mesh for the town (`farMesh`), each vertex
  marked with its 40 m square (`aCell`). Each frame (`quarters.update(eye)`): the squares within 62 m of the eye (and
  of its height over them: the sky view is all light) are built whole, nearest first, in a kit of their own, a house a
  step, and merged in pieces of 12 thousand vertices (`merger`), steps while a house's time is left of 4 ms; done, its
  mesh shows and its square is hidden in the light mesh (a texel a square, `hideTexture`; the shadow map too:
  `customDepthMaterial`). Past 92 m a square's whole houses are let go (their arrays were let go once on the GPU:
  `release`). `quarters.settle(eye)` builds what is near at once (the first frame; pictures). The light houses'
  vertices are packed as they are laid (typed arrays a chunk at a time: a plain list holds a number in 8 bytes, and a
  phone's memory at load is short; with #445's sealing of each set, the page's heap after load is about 62 MB). Walking the town headless:
  0.3 ms a frame on average, 2.8 at the 95th, 11.5 at most.
- **One material for a set** (`town-merged.js`). A kit drew a mesh a material, some twenty-five for a house; every set
  is now `mergeKit(kit)`: one mesh of everything that throws a shadow and one of what does not (paving, glass, doors,
  shutters, iron), drawn by one material that reads each vertex's material (`aMat`) and takes that material's colour
  and pattern from the kit's own tables (`STONES`, `PLAIN`; the masonry is the kit's `masonryAt`, shared). What it
  cannot draw (the lamps' insides, stained glass, glow, flame) stays the kit's own mesh. The pictures are the same to
  the pixel (the wall kit's pages compared before and after).
- **Not placed: the hill quarter's houses** (`town-alleys-kit.js`; its stairs, bridging rooms and retaining walls are in the town now: the banks' walls below). It is built for a slope in steps of 6 m with a lane on each
  (a house's top storey level with the lane above); the metropolis's terraces are 9 to 11 m apart, wide and flat, with
  steep banks between and stair-ramps painted on them. Its houses, stairs and retaining walls want either steps of
  their own height made for this land, or the land's banks cut as walls. Hers to choose; the terraces carry the new
  houses meanwhile.
- **Still the metropolis's blocks**: the library, the arena, the noble quarter's villas, the windmill and caravan yard,
  the trees. 🧱 in the sky view hides them.
- **How a set stands here** (for whoever adds the next): each set is built into a kit of its
  own (`newSet(name)`: one mesh a material, so a set out of view is not drawn) inside a frame at its place
  (`kit.at({ x, y, z, yaw }, () => build…(kit, …))`: export the set's build function from its world file; flags for
  what the land already has). Its ground goes into `discs` or `bands`: the metropolis's massing is cut away there (its
  triangles left out; its moving parts hidden), and so are the massing's colliders. Its solids and colliders reach her
  level by themselves; lamps inside go in `set.lamps` (the page has one set of `LAMPS`: those of the inside she is
  nearest); what moves, in `set.update`. The land is not changed: a set that needs land of its own brings it as a
  height function (the castle's) and the town's ground is the higher of the two.
- **Her level** (`town-city-level.js`): the land's height at every spot with the kits' solids on it, baked as floor maps
  a tile at a time (32 m squares with a 10 m margin, 0.4 m columns; about 20 thousandths of a second each on a desk,
  made ahead of her as she nears a tile's edge, twenty held), each read by `cave-level.js` as a room is: she walks
  through the gates, into the guild, the bell tower and the spire, climbs walls and roofs, wades and swims the river.
  Baked whole it would be five million spans.
- **The sun's shadows on the land**: the metropolis's land is drawn by a shader of its own that takes no shadows, so
  the town's part of it is drawn once more as shadows alone (`ShadowMaterial`). What is flat on a wall or the ground,
  thin, or inside throws no shadow (a draw less each). With the ground as one surface (below) the land's own material
  takes them; only `?ground=0` draws it twice.
- **The ground as one surface** (`town-city-ground.js`; her "พื้นผืนเดียว", 10 Dec 2026, of a slit across a bank's walk,
  grass up through a lane, the plaza's paving meeting the land's cream road at a toothed edge): the page's own since her
  pick of its edge the same day, the kerb ("ชอบ อันที่ สอง"); `?ground=0` the ground as it was, `&edge=grass|earth` the
  other two. Measured before: the banks' walks were boxes along each piece of the wall's face (26 wedges where
  it turns, up to metres wide at the far side); the lanes' and alleys' paving flat boxes a stretch (8 m) at a time at the
  highest of the land under the middle (117 steps between stretches, 58 with the land up through them, gaps at 31
  bends; some lanes, offset from a jagged bank face, fold back on themselves); the plan's roads the land's own paint (a
  metre a texel). Now:
  - **The map** (`createTownGround`): over the town (x −236..244, z −300..240) a texel every 0.5 m, R the signed
    distance to the edge of what is paved (±4 m), G the distance to a wall's foot (0..2.5 m); made from shapes, exact
    near the edges: the plan's paved roads (not its four stairways: their own `sloped` border instead, below) out to the
    houses' fronts (half + 0.8), every quarter's lanes (half + 0.8) and alleys (1.55), squares, the flights' courts (from
    `banks.build`), the plaza (±46.6 × ±32.6), the quay's pad; each quarter throughout on its own level (`areas`:
    its box, the land's height within its `level` ± 0.3; a distance transform of that mask); the houses' feet (`box`:
    the frame's corner, L, D) and the walls' (the town's to the foot of the batter, open at the gates; the banks' faces)
    with an apron of 0.8 m paved round them (no grass edge in the slips between houses); never where the land's own
    slope (from its heights, not its triangles) passes 0.47 (`GROUND.steep`), but for the `sloped` shapes: the four
    stairways' borders, 1.5 m either side, and round their head and foot a flare (out to 4.5 m beside the steps, 2 m
    beyond their end, back to 1.5 m 7 m along them), paved however steep (their way's own paving had followed the
    land's ragged slope; grass came up to a stairway's head). About 0.17 s to make (desk, headless).
  - **The material** (put on every piece of the land; Lambert, so it is lit, shadowed and fogged as every kit's stone):
    paving is the kit's (`STONES.paving`, `masonryAt`) held to the world (`m = (x, −z)`) with a slow drift of tone
    (`PAVE_DRIFT`, shared); the edge from the map (`grass`: a stone whose middle lies within 1.3 m of the edge goes
    missing more often toward it, grass in the joints; `kerb`: dressed stones 0.34 m, a gutter, their run in steps of 5°;
    `earth`: stones go missing over trodden earth, the earth running ragged ~1 m into the grass); grime within 0.85 m of
    a wall's foot; grass the game's flat tones in long dabs (`stylized-grassfield.js`'s look, ported: its colours as seen
    in the sun, `townAlbedo`); outside the town the land as it was (its sand, cliffs, earth roads; its paved roads the
    same paving, plain).
  - **The kit's paving held to the world** (`town-merged.js`, `PAVE.world.value = 1`): a vertex of `paving` facing up
    takes its pattern from where it lies, so pieces laid side by side and the painted ground meet as one.
  - **The banks' walks** (`town-city-banks.js`, `strip`): one strip a run on the terrace's plane, from end wall to end
    wall; the courts before the flights painted, not boxed. The lanes', alleys' and squares' boxes are not laid (the
    wells stay). Closed all round (her "บางจุด ปิด ไม่ สนิท"): the strip from 0.1 m behind the wall's face (the coping
    reaches 0.35 m back and its back is open, the parapet 0.5 m: at 0.5 m a slit showed where the parapet opens for a
    flight) to 7.5 m back, where the terrace's land meets it; from its far edge a face of stone down to half a metre
    under the land; its end walls along x0 and x1 capped with dressed stone as the wall's coping (their tops were open:
    a 0.3 m slit).
  - **The flights by the town wall** (the plan's `town.flights`; `banks.flight` builds each): each was laid on a bank
    steeper than itself (its top 5 m of treads up to 1.1 m under the land, grass over them: "บันได มันไม่พอดี"); then
    the page dug the land under it (#450); now the land is made with it (`town_ground.py`): its top 0.4 m behind the
    walk's far edge, where the lane north of it lies level; the land 0.3 m under the line of its treads' front edges
    (0.9 m flat either side, then grass back up at 0.8 a metre: her "ให้หญ้าขึ้น"), widened east to stand against the
    walk's end wall; a 2.4 m landing of stone at its top. The treads stand 0.12 m over the land at least; up each flight
    she walks onto the landing and on along the lane. Where the dug ground lies before a house (by the landings) its
    stone storey goes on down (every house's does, 5 m).
  - With #448 her level was not changed (her walks the same to the centimetre; but up the two flights by the town wall);
    `kindAt` is `'stone'` on the paving. Heaviest frame, every pass: 311 → 287 draws, 2.94 → 2.80 M triangles on its
    side; 275 → 253, 2.57 → 2.47 M upright (the land's second drawing for its shadows gone; the boxes gone); with the
    walks closed, the flights' landings and the end walls' copings 287 / 2.81 M and 253 / 2.47 M.
  - **Her textures for it**: one cobbles picture (square, seamless both ways, 1024², colour only) would take the place
    of `masonryAt` in both shaders; the edges, grime and grass stay the map's and the shader's.
- **The town's own ground** (`tools/town_ground.py`, the last step of `tools/make-metropolis-heightmap.py`; her "มัว แต่
  ละ แก้ แบบ นี้ ก็ไม่ จบ ต้น เหตุ คือพื้น ใช่ไหม", 10 Dec 2026, then her picks "ปั้นพื้นใหม่จากผัง" and "ลาดเอียงนิดๆ").
  Before, the land was shaped first (wavy, noisy terrace edges) and every wall, flight and walk was fitted to it a spot
  at a time, and the drawn land (pieces 2 m a side) lay up to half a metre off the heights she stands on along the
  banks. Now the land inside the walls is made from the town's plan, and the page builds from the same plan
  (`metropolis.json` → `plan.town`):
  - each terrace a plane, gently sloping (1.5 cm a metre down toward the bank below, 0.5 cm a metre across): the low
    one 16.0 m at (78, 68), the high one 26.0 m at (−84, −4); the land between the tiers (6.8, 16, 26, 37 m) moved with
    them; the arena's and the spire's pads flat again at their new heights;
  - each bank a step along its wall's line (`BANKS`: lines drawn from the walls she had, within a metre or so of them,
    straighter where one kinked): the level below up to 2.5 m behind the line, the terrace from 5 m behind it, the step
    reaching 6 m before the line and 11.5 m behind it at most; between runs (the stairways, ramps) a plain slope 10 m
    wide; the step kept out of the arena's ring (8 m round it);
  - the plan's ramps graded again where they cross a bank, the four stairways to a straight line, the lane by the town
    wall on the levels, the two flights by it dug into the land (above);
  - what it made goes into the plan (`town`: tiers, planes, profile, the banks' lines and runs, the flights), and the
    districts', blocks' and places' heights are read again from the land.
  After changing it: `python3 tools/make-metropolis-heightmap.py` (about a minute; its checks must pass), then
  `node tools/make-town-city-map.mjs` (the town's map; it draws the flights from `plan.town.flights`). The rows are
  laid on the new ground: 452 houses (was 464), 24 on lots. Heaviest frame, every pass: 287 draws, 2.81 → 2.76 M
  triangles on its side; 253, 2.47 → 2.42 M upright.
- **The castle on its high crag** (`tools/castle_crag.py`, `town-city-castle-road.js`; her "เรื่องเส้นนำ สายตา เทอ ว่า
  ไง ยก ปราสาทให้เห็น จาก ไกลๆ ดีไหม สัดส่วนจะเพี้ยนไหม", 10 Dec 2026). Measured from 21 spots, the castle on its 54 m
  crag showed from almost nowhere: the terraced houses near her stood higher in her view than the castle 300–400 m off,
  and outside the 25 m wall hid it. Lifting it 20 m changed little, 40 m showed a tenth from the plaza, 60 m a quarter
  to a third from the plaza, the stair heads and across the river. Of the ways offered she chose "ยก ~60 ม." (the
  castle's own size unchanged: lifting its rock does not change its proportions; enlarging it would, doors and stairs
  too big for her) and "จุดเปิดวิว"; with #454 in first.
  - **The crag** (the land tool's last step): its top at 114 m (`CASTLE_Y`; the castle's frame from `plan.castle.top`,
    `CITY.castle.top`), widened under the whole castle (its east side out to 71 m beside it): every tower and berm on
    the land, so none of the castle's own darker rock is drawn (`castleLand(false)` while the plan has a crag: no skirt).
    Its cliffs are the land turned to rock (her rule): falling from the whole rim at once (a cone off every level of
    it), each stretch its own steepness (61°–80°, varying over tens of metres), the rim pushed out in broad lobes (never
    in), slow ribs, a scree at the foot. No small grain, no steps cut in it (they stood up in fins and read as courses
    of brick). Beside the face each level falls only from its own edge, so no higher level's rock spills over a lower
    bend (the fins); its south-west corner a rounded slope of rock from the forecourt down to T3. The land shaders'
    alpine tint (over 74 m) is kept off it (`town-city-ground.js`, `metropolis-world.js`, the map baker).
  - **The road** (in place of the bridge over the chasm, gone): the crag's south face cut into four tiers, each three
    of the land's drawn pieces deep (6.1 m) on the pieces' own lines (town-city draws the land in 130 m chunks of 64:
    so a tier is drawn as flat as she stands on it, to its edge): T1 a ramp east from the citadel, 37 → 62 m (24%); T2
    level at 62 m; T3 a ramp east to 92.7 m; T4 a ramp west onto the forecourt at 114 m (29%), its last 9.5 m open onto
    it; level bends where they turn. Between two tiers a rise of bare rock two pieces deep: a ledge out one piece from
    the road above, its outer edge 1.4–3.6 m under the road (more and less along it, as rock is), then the rock down to
    the road below (each drawn line of it as cut: the heightmap holds each a cell past it). So too beside the bends, at
    T4's west end and along the forecourt's edge. West of T4's end the forecourt's edge is rock, down to T3.
  - **The road's walls** (`town-city-castle-road.js`, the plan's `bands`; her "ผสมทั้งสองได้ไหม", 10 Dec 2026, of the
    first walls: great plain slabs of stone up to 42 m from each road down to the next, "ไม่เนียน"): along every edge of
    the road with a drop beyond it, a low wall of stone standing on the rock: its face on the ledge's outer edge, from
    under the rock as drawn (`bands_on` measures it on the land's drawn triangles) up to a parapet with a dressed
    coping; its top paved back to the road (`PAVE.world`: it meets the painted road as one); mitred where it turns. About
    3 m of stone under the road, 5 m at the corners. The tiers and bends are among the plan's paved roads (painted; on
    the maps). She walks it from the foot (a warp: `set_castle_road`) to the castle's gate; pushing at a parapet she
    vaults it, as anywhere.
  - **The town wall's two ends** (#454's walk round the town): moved from the crag's cliffs at (±58, −206) to the foot
    of its face, (±68.7, −147.3): their towers' doors open at the walk (62 m) onto the road's level tier T2 at its bends
    (a stone threshold over the gap; the rock beside the face lies under the walk there, nothing cut under them), so the walk round the town goes on along T2. #454's two bridges to the castle's
    walls (at 68 m) and the castle's parapet openings for them are gone; the wall's warp on the castle's walk is at its
    new height (128 m).
  - **Seen from** (the share of the castle she sees, turned toward it): the wall walks over the four gates 39–47%; the
    plaza (her spot) 22%; the market and middle stair heads 15–19%; the east bank walks 20–32%; the arena 21%; the far
    bank and the stampede field 13–15%. Not from inside the gates, the west stair heads or walks, the lanes: the houses
    there stand higher in her view (a few at each, 2–30 m off).
  - Heaviest frame, every pass: 290 draws, 2.84 → 2.83 M triangles on its side; 256, 2.55 → 2.49 M upright (the rock
    and the low walls since: 290 / 2.83 M, 256 / 2.48 M).
- **What she can do** (checked headless): from the plaza through the south gate over the bridge to the far bank; out
  through the west gate; into the guild to its counter; up the castle's road, through its gate into the ward, the
  inner ward; through the bell tower's arch, onto its gallery; from the harbour gate along the quay and out on a pier;
  into the spire's rotunda and onto its top; into the cathedral up its nave; over the west wall (up its inner face,
  across the walk, down to the field); every one of the 26 places (the plan's 16, ten in the sets) puts her where it
  says. No page errors.
- **What it costs a phone** (every pass of a frame; the whole town built up, the banks walled, the near squares whole):
  the heaviest view 303 draws (the sky's) and 2.89 M triangles (in the guild) on its side, 278 and 2.55 M upright; on
  foot at most 272 draws (with the banks still grass: 300 / 2.70 M on its side, 275 / 2.37 M upright; before that,
  with the lower town only built up and every house whole, 616 / 3.36 M on its side, 589 / 3.24 M upright). The light
  houses are 0.34 M triangles for the whole town (486 houses); some 10 to 19 squares are whole round her. Made in
  about 5 s headless.
- **2D map & HUD (`town-city-map-ui`)**: `tools/make-town-city-map.mjs` reads the live `town-city-world.js` layout
  (all 464 row + 24 lot houses, 20 bridge rooms, lanes/squares, river/harbour/piers/boats, walls/gates, Guild, Inn,
  Smithy, Plaza, Spire, Cathedral, Library, Arena, Royal Castle) and bakes `assets/maps/town-city-map.webp` (1680x1680),
  `assets/maps/town-city-map.json`, and `assets/maps/town-city-blueprint.webp` (1800x1800) so the minimap, full map, and
  blueprint match the 3D town. `town-city.html` moves `#gmMini` to the top-right (action pills below in portrait,
  2x2 to its left in landscape) and removes the top-left `#hudBadge` while keeping all 28 warp spots.
- **360° Walkable wall loop & 2-way Rift Portals (`town-city-wall-loop-portal`)**: `town-wall-kit.js?v=9` adds hollow arched
  tower chambers (`doors`, flat or stepped interior stairs, spandrels/voussoirs/quoins) and `wall` parapet `openings`/`caps`;
  `castle-world.js?v=3` adds `{ towerDoors, sideOpenings }` through all outer cannon/cone towers; `town-city-world.js?v=12`
  & `town-city-level.js?v=2` connect all outer & Castle walls plus Inner Citadel (`InnerW`/`InnerE` orthogonal L-viaducts
  & elbow bastions), add an indoor thin-wall `cameraReach` guard, update `35` warps (+7 wall points), and rebake
  `town-city-map.webp?v=3`. `town-city.html` & `rift-teleport.js?v=3` open 2-way Rift Portals from `📍 วาร์ป (35)` & map
  `ไปที่นี่` (pre-warmed across screen + offscreen RT, `Δprog = 0`, instant fallback in `🦅 มุมสูง` / `?rift=0`). Frames:
  idle `121 / 1.56 M` upright, `77 / 1.23 M` side; live portal `128 / 1.94 M` upright, `141 / 2.00 M` side.
- **Not yet**: the hill quarter (above); the citadel's quarter built up (its lots still a house each); props before
  the houses (flower boxes, barrels, pots, vines) and curved lanes, as in her picture; the sets still to come onto it
  (a noble's house, the library, the arena); the trials' own houses changed to the new ones (when she
  says); her textures; her phone's own measure (its memory with the whole squares near her).
## The grand cathedral's trial (`town-cathedral.html`)

https://myadisak175-dotcom.github.io/liora-farm/town-cathedral.html (10 Dec 2026; a page of its own: nothing of the game is
touched). Asked what landmark to build next ("มหาวิหารต่อค่ะ"), built the **Grand Twin-Spire Cathedral** (`11. cathedral` in
`docs/metropolis-plan.md`, monolithic Gothic cream ashlar with blue-slate spires and warm gilded trim).

- **What is there**: a `74 × 102 m` sunlit paved citadel forecourt (`plaza: x -37..+37, z -38..+64`) terraced with ashlar
  parapets along the North, East, and West perimeter, street lamps, stone benches, and heraldic processional banners;
  anchored at `(0, 0)` by the South-facing **61.8 m Twin-Spire Cruciform Cathedral**. Eight curated viewpoints in `📍 ไปที่…`.
- **The kit's rules** (`town-cathedral-kit.js?v=1`): cathedral-only materials (`pavingDark`, `gold`, `organBrass`, `carpetRed`,
  `roseGlass` radial 12-petal stained-glass shader) live inside `town-cathedral-kit.js` synced to `M.stone.f`; shared kits
  (`town-wall-kit.js?v=7`, `castle-kit.js?v=3`) stay untouched.
  - **Walk-in Grand Nave, Transepts & High Altar** (`baseY = 0.54`, vault crown `21.0 m`, crossing flèche spire `48.5 m`): enter
    through three ceremonial steps and three open pointed Gothic portals into a warm `LAMPS`-lit Nave (`8` flickering `LAMPS`:
    4 hanging Nave chandeliers, 2 Sanctuary candelabra, 2 Organ Loft lanterns), oak pews, crimson carpet runner, flanking flying
    buttresses, cruciform East/West Transepts (`x = ±21.5 m`), and a 5-sided stained-glass Apse with a 3-step High Altar dais
    (`y = 1.08 m`) and Golden Sunburst Cross.
  - **Walkable `+6.20 m` Organ Loft & Golden Pipe Organ**: climb the interior **28-step West Aisle staircase** (`x = -11.4..-9.4`)
    up onto the West Tower Landing (`+6.20 m`) and cross through the inner archway onto the Organ Loft (open carved oak
    balustrade overlooking the Nave, console & bench, 3 golden pipe organ towers framing the luminous **Rose Window** center
    `y = 17.55 m`, `R = 4.0 m`).
  - **Climbable Twin 61.8 m Bell Towers & Elevated Skybridge**: flush vertical outer ashlar walls let Vivi climb `0 → +35.21 m`
    into the **Open 4-Arch Belfry Lanterns (`+34.03 m`, swaying golden bells)** linked by the walkable **Elevated Stone
    Skybridge**, under 59 m octagonal slate spires and 61.8 m golden finial crosses (`level.farDrop = 62`).
- **What she can do** (checked headless): enter via the Forecourt steps & Main Portal into the Nave; climb the Sanctuary steps
  to the High Altar and walk into West & East Transepts; climb the 28-step staircase onto the `+6.20 m` West Landing & Organ
  Loft; climb the flush outer West Bell Tower face (`0 → +35.21 m` in `21 s`); cross the `+34.03 m` Skybridge into the East
  Belfry; leap off the West Belfry parapet (`34 m → 0.03 m` Plaza); walk East Tower South Portal through East Aisle into East
  Transept. Zero coplanar overlap pairs (`0` pairs `>= 2 cm²`); `town-wall`, `castle`, `town-plaza`, `town-guild`,
  `town-arcane`, and `town-houses` regressions boot cleanly (`0` errors); WebKit `412 × 892` DPR 2 boots cleanly (`0` errors).
- **What it costs a phone**: heaviest frame **49 draws / 116,193 triangles (`0.12 M`)** upright (`412 × 892`) and **48 draws /
  116,191 triangles (`0.12 M`)** on its side (`892 × 412`), `28` shader programs (`⛪ จัตุรัสแสงตะวัน มองมหาวิหารคู่`).
- **Not yet**: her textures; placing onto Gemini's `11. cathedral` pad `(+106, -96)` at `+38.0 m`; phone check.

## iOS: her iPhone first

"อย่าลืม ios" (10 Dec 2026). She plays on an iPhone 17 Pro, an iPad and a Samsung; the target is the iPhone at 60 fps
with the picture at สวย (`AGENTS.md`, *What a frame may cost*). Whatever of the town goes into the game is made to fit
what Safari on iOS allows, and tried on her iPhone before it lands.

What the town's page costs as it stands (10 Dec 2026, seed 12; `measure_page.py`: WebGL's own calls counted, headless):

| | the phone upright (412 × 892) | on its side (892 × 412) |
|---|---|---|
| a frame while she turns the view (the picture only) | 56–350 draws, 0.09–0.30 M triangles | 106–434 draws, 0.20–0.50 M triangles |
| the frame a house changes level (every shadow drawn again too) | up to 780 draws, 1.39 M triangles | up to 941 draws, 1.59 M triangles |

- **Memory is the first risk**: iOS Safari reloads a page that takes too much. The page holds about 245 MB of
  geometry on the GPU (every instanced copy expanded by the viewer, at all three levels), 150 MB of textures (the 28
  at 1024² with their mip levels, uncompressed), 128 MB for its 4096² shadow map (its picture and its depth: the page
  takes the big map wherever 8192-pixel textures are allowed, as on iPhones), and about 320 MB of JavaScript heap. In
  the game: keep the copies instanced, let the arrays go once they are on the GPU, textures compressed (KTX2: ASTC on
  the iPhone) or packed (AO, roughness and height in one) and smaller far off, and the game's own shadows, not a
  second big map.
- **Draws**: one per material per house per level, 434 for the whole town on its side. In the game, houses merged by
  material (a block of the town to a mesh, per level): tens of draws, not hundreds.
- **A level change draws every shadow again at once** (the table's second row: over the 780-draw ceiling for that
  frame, a hitch on a phone). In the game the shadows are the level's own (`map.beginCast` / `stepCast`, spread over
  frames): the town casts into that, from a level that does not change as she walks.
- **Safari freezes the first time it draws a new shader**: the page links 12 programs, all behind its loader
  (`renderer.compileAsync`). In the game the town is built hidden but in the scene before the warm-up (`AGENTS.md`,
  *Three traps*), with as few materials of its own as it can.
- **Pixels**: the walls' and paving's height maps are marched up to 22 steps (parallax) at a pixel ratio up to 1.75,
  the dearest part of a pixel on a phone: fewer steps, or none in ลื่น (only on her word).
- **Flicker** shows on a phone first (that is where she saw it): *Z-fighting* above, and a near plane no closer than
  the page's 0.3 m.
- **The test that counts is her iPhone**: Safari, the trial link, and her word on how it runs (smooth, hot, reloaded).
  SwiftShader gives counts, not an iPhone's speed; Claude's sandbox has no WebKit (where an agent has Playwright's
  WebKit, a first look at an iPhone's size there catches what Safari's engine does not run).

## Not yet, and open questions (ask her before starting any)

- **Into the game**: a trial behind a `?flag` loading `assets/town/town.glb` with the viewer's merge and levels of
  detail (`preview.html`), made for the iPhone (*iOS* above) and counted by the repo's frame rules (`AGENTS.md`).
  What the model holds (instanced copies counted, shadows not, nothing culled): about 260 k triangles with every
  house at its far level, 400 k at its middle one, 1.2 M at its near one; 119 k unique.
- **Her city**: market square, cross streets and winding lanes, slopes with terraced lots, a town wall with towers and
  a gate (its trial first: *The wall's trial*), the castle hill (her two pictures; its trial: *The castle's trial*). The generator now knows only straight frontages along two streets.
- **At run time**: the generator is Python + Sculta, offline. For a big town built in the game: the pieces as one
  kit .glb (three levels), placed from a layout with `InstancedMesh`; fire walls from a precomputed set of profiles.
- **Heavier than it needs**: the page's model is 5.6 MB of base64 (the game loads the 4.2 MB `.glb` as it is), and
  the viewer expands thousands of instances as it loads (*iOS*); a whole city wants a coarser level still (blocks or
  impostors).
- **Looks**: an open fire wall in shade reads mauve (the viewer's cool shadow tint); the textures are hers to paint
  (*Building it*, 4), stone among them.
- **The hill village** turned down the house kit's stairs, door steps and stone bases (`docs/world-rules.md`): this
  kit's stone plinths and thresholds she has seen only on the town's page. Ask before taking these houses there.
