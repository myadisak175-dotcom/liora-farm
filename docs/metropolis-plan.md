# Liora Metropolis — Master Geography & Heightmap Blueprint

> กฎและผังภูมิศาสตร์หลักของ **มหานครหลวง (Liora Metropolis)** — วางกฎความสูง ระดับน้ำ ถนน ทางลาด แม่น้ำ กำแพงเมือง 2 ชั้น (อิงมาตรฐานกำแพงเมือง `#426`: สูง 25 ม. หอคอย 33 ม. ประตู 6×9 ม. เดินโล่งปีนโดดได้ตลอดแนว) และจุดวางแลนด์มาร์กทั้ง 14 ย่านให้เป๊ะก่อนสร้างบ้าน/กำแพง/ปราสาทจริง (`docs/world-rules.md`, `docs/town-kit.md`)

## 1. Archetype & World Coordinates

- **Archetype**: **River-Bend Hill City (เมืองเนินอัฒจันทร์ริมแม่น้ำ)** — stepped amphitheatre terraces descending southward from a soaring northern castle crag (`+114 m` since 10 Dec 2026; `+54 m` before) to a central lower-city market plaza (`+7 m`), wrapped on the East and South by a wide curving river (`0.0 m`) and fronted on the West by an open sloping battleground (`+3.0..+3.8 m`) for monster-stampede defense from the 25 m wall-top cannons.
- **Coordinate System** (matching `hill-village-level.js` & `town-wall-world.js`):
  - `+x` = East (`-x` = West)
  - `+z` = South (`-z` = North, towards the Royal Castle & mountain backdrop)
  - `+y` = Up (metres above River Surface `0.0 m`)
- **Heightmap Grid (`assets/heightmaps/metropolis.bin` + `metropolis.json`)**:
  - Total coverage: `1040 m × 1040 m` (`x: -520..+520`, `z: -520..+520`)
  - Resolution: `cell = 0.8 m`, `nx = 1301`, `nz = 1301` (~3.23 MiB raw 16-bit LE)
  - Height encoding: `BASE = -12.0 m`, `RANGE = 200.0 m` (`0 → -12.0 m`, `65535 → +188.0 m`; ~`3.05 mm` vertical precision)
  - Walkable `play` area: `[-380, +380, -380, +380]` (`760 m × 760 m`). Beyond `|x| > 380` or `|z| > 380`, rolling foothills and the Northern Mountain Range (`+72..+145 m`) enclose the horizon naturally.

## 2. Water Level & Hydrography (`Y = 0.0 m`)

- **River Surface**: fixed at **`Y = 0.0 m`**.
- **Single Grand River** (`water_shape.py` meandering asymmetric channel with `shallow = 1.7 m`):
  - Enters from an out-of-sight NE mountain gorge `(+540, -370)`, sweeps south along the East city flank `(x ≈ +272..+308, half-width 21..26 m)`, curves smoothly west across the South city front `(z ≈ +242..+262, half-width 25..30 m)`, and exits SW out of sight `(-545, +418)`.
  - **Bed depth**: `-1.7 m` on riffles down to `-4.6 m` in bend pools; outer cutbanks steeper, inner bars gently sloping sandy beaches (`bankAt` transition, no gravel).
  - **Clearance rule**: strictly outside the Outer City Wall (`>= 25–50 m` clearance everywhere) and well below the South Harbour Quay (`+2.5 m`) and Grand Stone Bridge (`+7.8 m` crown). No river cuts cliffs (`world-rules.md`).

## 3. Six Elevation Tiers & 14 Locked Landmarks / Districts

Because the Outer City Wall stands **25 m** high (`walk = +31.5 m`, `bastions = +39.5 m`), the 4-Anchor Skyline rises far above the walls so every major district reads from miles away: **60 m Grand Bell/Clocktower** (`+67.5 m` ASL), **Arcane Spire** (`~+91 m` ASL), **Grand Cathedral Twin Spires** (`+95.5 m` ASL), and **Royal Castle** on its crag (its church spire `+180 m` ASL since the crag was raised 60 m, 10 Dec 2026).

| Tier | Elevation (m) | ID | District / Landmark | Center `(x, z)` | Footprint / Notes |
|---|---|---|---|---|---|
| **Water** | `-4.6 .. 0.0` | `river` | 🌊 แม่น้ำใหญ่โอบเมือง | NE → E → S → SW | Width `42..60 m`, depth `1.7..4.6 m` |
| **Tier 1** | `+3.0 .. +3.8` | `1. stampede_field` | ⚔️ ทุ่งรับมอนสแตมบีด | `(-300, +95)` | West plain `x: -375..-205`, sloping below wall foot for 25 m cannon line |
| **Tier 1** | `+2.5` | `2. harbour` | ⚓ ท่าเรือการค้า & ตลาดริมน้ำ | `(-75, +218)` | Stone quay `94 × 10 m` (`+2.5 m`) + east customs apron + 4 timber piers over river `0.0 m` |
| **Tier 1** | `+7.8` deck / `+4.0` bank | `3. grand_bridge` | 🌉 สะพานหินหลวง | `(+21, +242)` | Multi-arch masonry bridge spanning `z: +192..+278`, toll towers |
| **Tier 1** | `+4.0` | `4. suburbs` | 🌾 ชานเมือง & ลานคาราวาน | `(+48, +318)` & `(-248, +205)` | South Bank caravan yard & SW suburbs windmill knoll |
| **Tier 2** | `+7.0` | `5. market_plaza` | 🏛️ จัตุรัสกลาง & หอระฆังยักษ์ | `(0, +128)` | Open paved square `92 × 64 m`, tiered fountain `(0, +134)` + `60 m` open-arch Bell/Clocktower `(0, +108)` (`+68 m` ASL) |
| **Tier 2** | `+7.0` | `6. guild_quarter` | 🍺 ย่านกิลด์นักผจญภัย & โรงเตี๊ยม | `(-108, +122)` | Flat pad `78 × 62 m` inside West Stampede Gate |
| **Tier 2** | `+6.5` | `7. artisan_ward` | 🔨 ย่านช่างตีเหล็ก & โรงหลอม | `(+110, +132)` | Flat pad `76 × 58 m` near East Gate & Harbour |
| **Tier 3a** | `+16.0` | `8a. terraced_alleys_low` | 🏘️ ย่านบ้านลดหลั่น (ชั้นล่าง) | `(-24, +54)` | Amphitheatre row houses, alleys & stairways (`z: +24..+84`) |
| **Tier 3a** | `+16.5` | `9. arena` | 🏟️ ลานประลองยุทธ์ | `(+135, +30)` | Octagonal/circular plaza `r = 37 m` on East mid-terrace |
| **Tier 3b** | `+26.0` | `8b. terraced_alleys_high` | 🏘️ ย่านบ้านลดหลั่น (ชั้นบน) | `(-12, -10)` | Upper stepped town blocks, hidden alleys & vista terraces (`z: -36..+16`) |
| **Tier 3b** | `+27.0` | `10. arcane_spire` | 🔮 ย่านหอคอยเวทมนตร์ & สถาบัน | `(-146, -18)` | West rocky spur `60 × 54 m`, observatory + orbiting gold rings & cyan crystal (`~+91 m` ASL) |
| **Tier 4** | `+38.0` | `11. cathedral` | ⛪ มหาวิหารหลวง & จัตุรัสแสงตะวัน | `(+106, -96)` | East citadel plaza `74 × 66 m`, rose window + twin spires (`+95.5 m` ASL) |
| **Tier 4** | `+36.5` | `12. noble_quarter` | 🌳 ย่านคฤหาสน์ขุนนาง & สวนลอยฟ้า | `(-90, -96)` | West citadel villa pads `76 × 66 m` & hanging-garden overlook |
| **Tier 4** | `+37.0` | `13. royal_library` | 📚 หอสมุดหลวง & หอประชุมสภา | `(0, -100)` | Central upper citadel plaza `68 × 56 m` before Castle Bridge |
| **Tier 5** | `+114.0` | `14. royal_castle` | 🏰 ปราสาทหลวงบนผาหิน | `(0, -228)` | Crag top `126 × 122 m` (`tools/castle_crag.py`), a road cut in tiers up its south face from the citadel; raised 60 m on 10 Dec 2026 (was `+54`) |

## 4. Two-Tier Defensive Fortifications (Standard `#426`)

- **Outer City Wall** (`~1,380 m` perimeter, its two ends at the foot of the Castle Crag's face, `(±68.7, -147.3)`, their towers opening onto the castle road's level tier at `+62 m` (the walk round the town goes on along it; until 10 Dec 2026 they tied into the crag's cliffs at `(±58, -206)`)):
  - **Standard dimensions (`#426`)**: `4.0 m` thick, **`25.0 m` open walk** (`+31.5 m` along lower front), **`33.0 m` round bastion towers** (`+39.5 m`), **`6.8 × 9.0 m` arched gates**, **no stairs** (warp onto the walk deck to inspect cannons/bastions and jump off safely with `level.farDrop`; wall-face climbing belongs to `town-wall.html`), iron cannons along the West Stampede Walk & Bastion Tops.
  - **North-West & East Curtain**: steps cleanly from bastion to bastion (`+6.5 → +16.0 → +26.0 → +37.0 m`) up the mountain shoulders to the Castle Crag's face.
  - **Four Outer Gates**: **West Stampede Gate** `(-205, +122)`, **Harbour Water Gate** `(-68, +194)`, **South Bridge Gate** `(+21, +191.5)`, **East Valley Gate** `(+203, +105)`.
- **Inner Citadel Wall** (enclosing Tier 4 along `z ≈ -48..-56`, tying into the Outer Wall shoulders at `(-162, -138)` and `(+166, -132)`):
  - Stands on the `11 m` cliff drop above Tier 3b (`+26.0 m` below, `+37.0 m` inside, **`14.0 m` wall walk** at `+51.0 m`, **`20.0 m` round towers** at `+57.0 m`).
  - **Inner Triumphal Gate** at `(0, -48)` opening directly onto the Royal Library & Upper Citadel axis.

## 5. Road Grades & Vertical Connectivity

Every tier connects continuously by walkable smoothed ramps (`slope < 0.58`, well below the `0.90` cliff threshold of `player-moves.js`):
1. **West Royal Road**: `(-385, +122)` `+3.0 m` → West Gate `(-205, +122)` `+6.5 m` → Market Plaza `(0, +128)` `+7.0 m`.
2. **Harbour Quay Ramp**: `(-68, +194)` `+6.5 m` → exits south to `(-68, +202)` → curves WSW down `(-122, +211)` → Quay `(-134, +217)` `+2.5 m`.
3. **South Bridge Road**: Market `(0, +128)` `+7.0 m` → South Gate `(+21, +191.5)` `+6.5 m` → Grand Stone Bridge (`+7.8 m` crown) → South Bank `(+21, +278)` `+4.0 m` → Suburbs `(+48, +318)`.
4. **East Valley Road**: Market → Artisan Ward `(+110, +132)` `+6.5 m` → East Gate `(+203, +105)` `+6.5 m` → river path `(+248, +70)` `+3.0 m`.
5. **Grand Switchback Avenue**:
   - **Leg A**: Market NE `(+14, +102)` (`+7.0 m`) → `(+78, +68)` (`+16.0 m`) → West across Tier 3a `(-64, +46)` (`+16.0 m`), branching East to Arena `(+135, +30)` (`+16.5 m`).
   - **Leg B**: `(-64, +46)` (`+16.0 m`) → sweeps NW around `(-106, +14)` → `(-84, -4)` (`+26.0 m`), branching west to Arcane Spire `(-146, -18)` (`+27.0 m`).
   - **Leg C**: `(-48, -10)` (`+26.0 m`) → `(+18, -12)` (`+26.0 m`) → climbs east-to-north `(+56, -24)` → `(+34, -37)` → Inner Triumphal Gate `(0, -46)` (`+37.0 m`) → Royal Library `(0, -100)` (`+37.0 m`), fanning to Noble Quarter `(-90, -96)` (`+36.5 m`) and Cathedral `(+106, -96)` (`+38.0 m`).
6. **Pedestrian Alley Shortcuts**: direct walkable stair-ramps linking Tier 2 ↔ Tier 3a (`x = 0` & `x = -112`) and Tier 3a ↔ Tier 3b (`x = +14` & `x = +74`).
7. **The Castle Road** (since 10 Dec 2026, in place of the bridge over the chasm): from the citadel's edge `(0, -130)` up the crag's south face in four tiers, each `6.1 m` deep: a ramp east `+37 → +62` (`24%`), a level tier at `+62` (the town wall's walk), a ramp east to `+92.7`, a ramp west onto the forecourt `+114` (`29%`); level bends where they turn; between the tiers bare rock, each edge of the road a low wall of stone on it with a parapet (`town-city-castle-road.js`).

### 5c. The castle's crag (`tools/castle_crag.py`, 10 Dec 2026)

Measured from 21 spots, the castle on its `+54 m` crag showed from almost nowhere (the terraced houses near her stood higher in her view than the castle 300-400 m off; outside, the 25 m wall hid it). Asked "ยก ปราสาทให้เห็น จาก ไกลๆ ดีไหม สัดส่วนจะเพี้ยนไหม", she chose "ยก ~60 ม.": the crag's top at `+114 m` (`CASTLE_Y`), the castle itself unchanged in size. Made last of the land (after §5b): the plateau under the castle and a forecourt, the road's four tiers on the land's drawn lines (130 m chunks of 64 pieces: what is drawn is as flat as she stands on), its cliffs the land turned to rock, falling from the whole rim, broad lobes and slow ribs, a scree at their foot (no small grain or cut strata: 10 Dec, of the fins and brick-like steps she saw, "ไม่เนียน"); beside the face each level falls from its own edge; between the tiers bare rock, a ledge under each road's low wall of stone ("ผสมทั้งสองได้ไหม"); the plateau under the whole castle; the town wall's two ends kept clear of its rock. What it made is in `metropolis.json` (`plan.castle`: tiers, bands (the road's walls: their lines, tops and feet), towers); its tiers and bends are among the plan's paved roads (painted, on the maps; not carved). Seen now from the wall walks over the four gates (about half of the castle), the plaza, two stair heads and the east walks (about a fifth); not from inside the gates or in the lanes.

### 5b. The town's own ground (`tools/town_ground.py`, 10 Dec 2026)

Inside the walls the land is made from the town's plan, last of all (her "ปั้นพื้นใหม่จากผัง", "ลาดเอียงนิดๆ"): Tier 3a and 3b are planes, gently sloping (1.5 cm a metre down to the south, 0.5 cm a metre across: `16.0 m` at `(78, 68)`, `26.0 m` at `(-84, -4)`), so the districts now read `terraced_alleys_low` `+16.7`, `arena` `+16.8`, `terraced_alleys_high` `+26.5`, `arcane_spire` `+26.9` at their centres; each bank between the tiers is a step along its stone wall's line; ramps, the four stairways, the lane inside the west wall and its two flights are graded into it. What it made is written into `metropolis.json` (`plan.town`), and `town-city.html` builds its walls, walks and flights from that. Detail and how to run it: `docs/town-kit.md`, *The town's own ground*.

## 6. Mobile / iOS Budget & Next Steps

- **Terrain**: `8 × 8` frustum-culled mesh chunks (`~160 k` tris visible), 1-draw `Y = 0.0 m` river water shader (no extra render target), merged architectural massing (`<= 12` draws), well below the `780 draws / 4.8 M tris` ceiling (`AGENTS.md`).
- **Artifacts**:
  - `tools/make-metropolis-heightmap.py` → `assets/heightmaps/metropolis.{bin,png,json}` (its last step `tools/town_ground.py`: the town's own ground, §5b)
  - `tools/make-metropolis-map.py` → `assets/maps/metropolis-map.{webp,json}` & `assets/maps/metropolis-blueprint.webp`
  - `metropolis-world.js` & `metropolis-map.html` (standalone trial; existing game untouched)
