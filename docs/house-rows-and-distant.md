# Brief for Codex: houses in rows, and a distant level

> สรุปสั้นๆ: เธอให้ตรวจว่าชุดบ้าน V2 (`liora-modular-pbr/`, 123 ชิ้น) พอประกอบเมืองใหม่หรือยัง Claude ลองต่อถนนจริง 15 หลัง:
> สวย และทั้งถนนวาดแค่ 10 ครั้ง แต่ (1) บ้านยังต่อชิดกันเป็นแถวไม่ได้ หลังคาทะลุกัน (2) หนักเกินสำหรับมองทั้งเมือง
> เธอสั่ง: "ทำ ชุดบ้านแถว กับ รุ่นไกลมากค่ะ" ไฟล์นี้คือสองงานนั้น ทำแยกในชุดบ้านเหมือนเดิม ไม่แตะเกม ไม่แตะเมือง (`town-*.js`)
> Claude เป็นคนจัดวางเมืองจากชุดนี้เอง ท้ายไฟล์คือสิ่งที่พบแต่ยังไม่ใช่งานนี้

From Claude, 13 Dec 2026. Every number here was measured on main at #484 (`7bc5cf5`): triangles from the kit's own
code in Node, pictures in headless Chrome (SwiftShader). Nothing was tried on a phone.

![The trial street, as the kit lays houses out today](previews/house-rows-trial-street.jpg)
![The same houses with their plans touching: roofs through roofs](previews/house-rows-trial-joined.jpg)

## What she said

- Of this kit, 12 Dec: "ชิ้นส่วน chat gpt สร้างตอนนี้เยอะมาก น่าจะ ประกอบ เมืองใหม่ได้แล้ว เช็ค ดู". Shown what the
  check found, she chose: **"ทำ ชุดบ้านแถว กับ รุ่นไกลมากค่ะ"** (the row-house set, and the very-far level).
- Her town, in her words (the rule: `docs/world-rules.md`, *A medieval town is dense*): "Medieval town มัน ต้อง แน่น
  ไหม อันนี้ dead air เต็มไป หมดเลย", "มัน ติดกัน เป็น ซอก ตรอก ลัดไป นู้นนี่นั้นได้หมด", "ขอ จุดนำสายตา เด่นๆด้วยนะคะ",
  "เมือง ต้องออกมา ยิ่งใหญ่อลังการ". Houses wall to wall along both sides of every street, alleys cut through the rows,
  and the whole town looked over from its 25 m wall.
- "อย่าลืม ios". Her targets are in `AGENTS.md`: the iPhone at 60 fps, no frame over 4.8 M triangles and 780 draws.
- Who does what (12 Dec: "เดี๋ยว ทำ modular ใหม่ ทั้งหมด เลย ให้ เทอ เอา มา จัดวาง"): you make the pieces and the
  functions that put one house together; the town's layout, its levels by distance and what she meets are Claude's.

## What the check found

The trial (not in the repo): two rows facing, fronts 6.5 m apart, the six houses of `layout()` as they come, plus one
`town` with its upper storey's pieces placed again 3.34 m higher. North `town, merchant, town, cottage, 3-storey town,
hip, town, manor`; south `merchant, town, inn, town, cottage, town, merchant`. All of it through one `assemble()`.

| | |
|---|---|
| 15 houses, near | 302,919 triangles in 10 meshes, so 10 draws: the one set of materials is the kit's great strength |
| the same with `far = true` | 201,539: only the pans go flat. `wood` is the same at both levels (1,566 in the cottage, 6,928 to 11,952 in the others) |
| 470 houses (`town-city.html` has 446 + 24 today) | about 9.5 M near, 6.3 M far: over the ceiling before anything else is drawn |
| a third storey | works from the pieces as they are: 20,626 triangles, 13.5 m to the ridge |

| House (`plans`) | Near | Far | Its two end walls | Reach beyond its plan, each side |
|---|---|---|---|---|
| `cottage` 3 × 2 | 10,094 | 4,572 | 1,578 | 0.63 m |
| `town` 2 × 3 | 16,340 | 11,176 | 4,712 | 0.62 m |
| `merchant` 4 × 2 | 24,741 | 18,225 | 4,054 | 0.63 m |
| `hip` 4 × 3 | 27,354 | 15,692 | 4,712 | 0.87 m |
| `manor` 5 × 4 | 28,282 | 17,206 | | 0.75 m |
| `inn` 6 × 4 | 30,558 | 18,656 | | 0.63 m |

Why they cannot stand in a row today:

- Every roof is a free-standing house's: 0.52 m of eave or verge on every side (`over`, `kit-roofs.js`). With their
  plans touching, the roofs pass through each other (the second picture).
- The stone storey stands 0.32 m inside the plan on every side (`inset`, `layout()`): two plans touching leave a slot
  0.64 m wide between the stone storeys.
- With room left for the roofs (plans 1.3 m apart) every pair of houses has 1.9 m of empty ground between: the dead
  air she turned down.
- Every side gets a full wall. The `town`'s two ends are 4,712 of its 16,340 triangles; against a neighbour nobody
  can see one of them.
- `layout()` knows six plans, and `roofRun` spans 4.52 m only.

## Job 1: houses in rows

**Done is**: the kit's page has a tab **บ้านแถว** that shows a street, two rows facing; every house stands against
its neighbours with no gap and nothing of one in another; no two neighbours are alike; an alley cuts through each row,
a room bridging one of them; a seed in the address (`?row=7`) gives another street. And a caller can ask for one house
in a lot of any width and depth.

### The interface

The town's rows are laid today by `town-city-rows.js` with the old house system (`town-houses-kit.js`; read its
header and `docs/town-kit.md`, *The house system*: the same rules, your pieces). Keep close to that shape, so the
layout can call either:

```js
recipe(rng, { L, D, prev, ends, shop, tall })   // a house chosen, as plain data. rng() gives 0..1; L, D: the lot in
                                                // metres; prev: the neighbour's spec; ends: [left, right], each
                                                // 'shown' or 'party'; tall: its eave at least so high (m)
house(spec, { left, right })                    // its pieces, in layouts.json's record ({ id, x, y, z, turn, sx, sy,
                                                // sz, paint … }), and { eave, ridge, front }. left, right: the
                                                // neighbours' specs, null where the end is shown
assemble(parts, level)                          // as now; level 0 near, 1 today's far, 2 distant (Job 2)
```

The house's own frame: x from 0 to L along the street from its left end as seen from the street, +Z out to the
street as everywhere in the kit, z 0 the stone storey's face, y 0 the street. A jetty stands out over the street
(`front` says how far). If another shape suits the code better, use it, but keep these three things: a lot in
metres, each end shown or party, and the neighbours known when a house is built.

### What a row house is

- **Its lot, to the centimetre.** The layout fills a frontage exactly between two crossings, so L is any length from
  about 4.5 to 14 m, D from 4.5 to 9 m. Choose the bays (2.26 m, half bays 1.13 m) and stretch them evenly, no bay by
  more than 10 % (the stone storey already does this: `scale = width / 1.68`).
- **One to three storeys**: the stone storey, then none, one or two timber storeys (a narrow house more often tall).
- **Its roof one of two ways**: eaves to the street (ridge along it) or gable to the street. Its span follows D or L,
  so the roof pieces must come in the spans the lots give, not 4.52 m only.
- **A party end** (a neighbour there): nothing of the house beyond the lot's line, at any height. No end wall where
  the neighbour hides it; no eave, verge, planter or shutter over the line; the stone storey runs out to the line
  (no inset there, no corner stones).
- **A shown end** (an alley, a row's end): a whole end wall, plainer than a front (fewer windows, no balcony), with
  its verge or eave. Two shown ends face each other across an alley 1.2 to 4.2 m wide (the town's are 2.4 m): they
  must not touch, and she must be able to walk between them.
- **Its back**: plain. A back door, a few windows, nothing hung on it. At most half its front's triangles.
- **No two neighbours alike** (as the old `recipe`): the next house differs from `prev` in its height or its roof's
  way, and in its door, its windows and their paint. Use what the kit has: the 8 doors, 8 windows, 5 finishes, the
  rails, a cross gable (`ridgeT` and the valleys) or a dormer on a roof with its eaves to the street, a chimney on
  about half. A sign and an awning only on a shop (`shop: true`); flower boxes on a few. Calm: she likes plain
  ("เราชอบเรียบๆ ไม่ชอบลายเยอะ").

### Where two houses meet

| The two neighbours | What is seen there | What to build |
|---|---|---|
| eaves to the street both, the same eave and ridge | one roof | the pans run through (as `roofRun` butts at the bay line), one ridge |
| eaves to the street both, one higher (a storey more, or deeper) | the higher house's end above the lower roof | a plain end gable from the lower roof up (plaster and a few timbers), a flashing where the lower roof meets it; the lower roof ends at the wall with no verge board |
| gables to the street both | a valley between the two slopes, on the line | both roofs stop at the line; one metal gutter in the valley (the channel of `kit-joints.js`), drawn once, by the left house |
| a gable to the street beside eaves to the street | the end gable of the house whose ridge runs along the street, above the other's slope | that plain end gable, the gutter at its foot |
| a shown end | the whole end | as above |

### The room bridging an alley

She gets from any street to the next through the rows ("ลัดไป นู้นนี่นั้นได้หมด"), and an arch over an alley's mouth
is one of the things that lead her eye. Over a gap of 1.2 to 4.2 m between two houses: a room one storey high, its
floor level with the neighbours' first timber storey (3.15 m), on a stone arch at the street and at the back (the
kit's `arcade` is already 2.26 m wide with its top at 3.15 m; `cityArch` for a wide gap), set 6 cm back from the
fronts, its own small roof joined to the neighbours as in the table. At least 2.6 m clear under it; the floor's
underside is seen (joists and boards). Build it from pieces the kit has wherever they fit.

### Checks to add to `kit-test.mjs`

- 200 seeded rows: every house within its lot at each party end (no vertex past the line by more than 1 mm); L and D
  met to 1 cm; no two neighbours alike by the rule above; every id in `labels`.
- No triangle of a hidden end: a house with two party ends has nothing facing along the street below its
  neighbours' roofs.
- No two faces of different materials in one plane (her phone shows it as flicker: `docs/town-kit.md`, *Z-fighting*).
- For the log: the tab's street, near and far, beside the trial's 302,919 and 201,539.

## Job 2: the distant level

**Done is**: `assemble(parts, 2)` gives the same houses for far away: the same outline and colours, at most 400
triangles for any house and 150 for a row house of two or three bays, in at most 2 meshes however many houses are
in `parts`. The page's level control gains **ไกลมาก**, and a fourth choice **ตามระยะ** that changes level by the
camera's distance, so she can pinch out and say whether she sees the change.

Why: the middle level (today's far) still carries every timber. From the wall she sees the whole town; with a
distant level it comes to roughly 8 near × 20 k + 40 middle × 13 k + 470 distant × 150, about 0.75 M (an estimate).

- **What it must keep**: where level 1 has a wall, an eave, a ridge, a verge, a jetty, a chimney or a dormer, level
  2 has it within 3 cm, so nothing jumps at the change. The timber pattern, the windows and doors with their
  finishes are still read as hers, as a picture on the wall. Small things may go (a planter, a lantern, a sign, a
  bracket); a balcony stays as its mass.
- **The way that fits these numbers**: one flat face for each wall bay of each storey, its picture taken from the
  near piece itself, all the pictures in one atlas. If you find another way that meets the look and the numbers, use
  it and say so in your log.
- **The atlas**: one picture, 2048 × 2048 at most, about 32 texels a metre on a wall (her view: 55° upright on
  412 × 892; from 40 m a metre is about 21 css pixels). Colour only: no sun and no cast shadow in it (the game lights
  it; a soft shade under a jetty or an eave is fine). Made by a script in `src/` from the pieces themselves, never
  painted by hand, so a new piece or finish gets its cell by running it again. Every cell padded with its own edge
  colours so no line shows between cells at any mip: look at a row from 300 m.
- **Roofs**: level 1's flat slopes as they are, on the same UV grid, so the tiles do not move at the change. The
  ridge as a strip, the chimney as a box.
- **Night**: the page's กลางคืน lights the glass. Keep a mask of the glass (the atlas's alpha, or a second small
  picture) and wire it the same way, so the far town's windows glow too.
- **No blending and no cut-out**, no two faces overlapping in one plane (a door or window laid on a wall face is cut
  into it, not floated over it), nothing drawn that cannot be seen (party ends, faces against the ground).
- **Every id answers level 2**, with nothing if it has nothing to show there, so `assemble(list, 2)` never throws.
  `false` and `true` keep meaning levels 0 and 1. Keep `COLOR_0` on this level too.
- **Level 1 stays as it is.** The distances are Claude's to set in the layout; first guesses are near to 30 m, middle
  to 70 m, distant beyond. Make level 2 hold from 40 m.

Checks to add: every id at level 2; the caps above for the six houses of `layout()` and for 200 seeded row houses;
level 2's walls and roof within 3 cm of level 1's; the tab's street at level 2 under 1 % of its near count.

## How to hand it over

- Two pull requests, the rows first (the distant level needs their pieces), each on its own branch, as `AGENTS.md`
  says. The kit stays apart: nothing in the game imports it, no `town-*.js` changes, and the 123 pieces' GLBs stay
  byte for byte as they are.
- Counts in the log, upright (412 × 892) and on its side (892 × 412), every pass: the tab's street at each level.
- Pictures for her in `dist/`: the street from the pavement, from 25 m up as from the wall, and the three levels
  side by side from 40, 80 and 160 m. `KIT-TH.md`: the new pieces, where each is set, how to open the tab.
- Her link in the log entry. Say plainly what was not tried on a phone: hers is the test that counts.
- Nothing here needs her answer before you start. If something does on the way, ask her, a quick question with a
  few choices.

---

## Found in the same check: not part of these jobs unless she says

1. **Every house is the same colours**: one plaster, one timber, one roof (only the new doors and windows take the
   five finishes). A row will read as one long house until each can have its own. Not started; keep `COLOR_0` on
   every level and the atlas script able to run again, so it can come later.
2. **Slopes**: her town steps down a hill. The kit has no high plinth, no stone steps, no retaining wall. The rows
   of this brief stand on level ground, as the town's terraces are.
3. **The rest of a town in this look**: the wall and its gate, the castle, a square with its fountain, a church,
   paving. They exist only as the older kits (`docs/town-kit.md`).
4. **Timbers nobody sees**: `beam()` (`kit-mesh.js`) makes each beam a closed box of 12 triangles; its back against
   the wall and usually its two ends cannot be seen, up to half of `wood`, which is a third to two fifths of a
   two-storey house at level 0 and over half at level 1. Leaving them out would not change the picture, but it
   changes the old GLBs.
5. From the earlier look-over (`docs/house-roof-tiles.md`, its last section): pieces inside-out behind `doubleSided`,
   the 2048² cut stone, the modules' copied maps.
