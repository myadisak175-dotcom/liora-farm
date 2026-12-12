# Brief for Codex: the house's roof as real tiles, reduced

> สรุปสั้นๆ: เธอไม่ชอบหลังคาแผ่นเรียบของบ้าน Low Poly (`liora-modular-pbr/`) และอยากได้กระเบื้องจริงแบบบ้านรุ่นละเอียด
> แต่ลด poly ลงโดยไม่เสียรายละเอียด Claude ทำหน้าทดลองเทียบ 4 แบบให้เธอดูแล้ว (แยกจากโปรเจกต์ ไม่ได้แก้อะไรในชุดบ้าน)
> ไฟล์นี้คือสูตรและตัวเลขสำหรับทำของจริงในชุดบ้าน เธอยังไม่ได้เลือกระหว่าง "เบา" กับ "กลาง" (Claude แนะนำ "กลาง"):
> ถามเธอก่อนเริ่มถ้ายังไม่ชัด ส่วนท้ายไฟล์เป็นสิ่งที่พบตอนตรวจบ้าน ซึ่งยังไม่ใช่งานนี้

From Claude, 12 Dec 2026, after looking over #472 and #473. The house has moved since (#474 moss, #475 the new
chimney): what is marked *on main at #475* was measured again there; the rest is as it was at #473 and does not
depend on those two.

![The four roofs she was shown](previews/house-roof-compare.jpg)

## What she said

- Of the Low Poly house's roof: "เรา ไม่ ชอบ หลังคา เลย อะ ถ้า เอา หลัง คา แบบ ละเอียด มา ปรับ ลด poly ลง แต่ไม่เสียรายละเอียดละ"
  (she does not like the roof at all; take the detailed roof and bring its polygons down without losing detail).
- Then: "ลอง เทียบ กัน ดู แยก ออกมา ก่อนค่ะ" (compare them, kept apart first). Claude made a comparison page for her,
  private to her, outside the repo: the Low Poly house with four roofs to switch between (the picture above is from it).
- Then: "เขียน MD บอก codex ได้ไหม", and of this file: "ขึ้น เมน ค่ะ".
- **Not decided yet**: which reduced roof. Claude recommended the middle one (กลาง). If she has not named one when you
  start, ask her. Keep the work apart from the house as it is (its own flag or page) until she says it goes in.

## The four roofs she was shown

Triangles, counted from the built files. "Whole house" for the three real-tile roofs includes the ivy (1,424). The
page was built on the house as of #473 (10,675 triangles); on main at #475 the Low Poly house is 10,871, so add 196
to each whole-house figure.

| Roof | Roof triangles | Whole house | What it is |
|---|---|---|---|
| เรียบ (flat, as now) | 1,426 | 10,675 | painted sheets, real arches along the eaves only |
| เบา (light) | 10,384 | 21,057 | real tiles, 16 triangles each (eaves 24) |
| กลาง (middle) | 14,336 | 25,009 | real tiles, 22 each (eaves 34), the lip's outline kept round |
| ละเอียด (detailed) | 49,600 | 60,273 | the detailed house's tiles as they are, 80 each |

What Claude saw: from any whole-house view the three real-tile roofs cannot be told apart. From about 1 m, as when
she stands on a roof, the middle one still matches the detailed one; the light one's lips show as pointed arches.

## The detailed tiles, measured (`dist/Liora-House-Detail-PBR.glb`, the same on main at #475)

- 620 tiles: 270 south, 288 north, 31 + 31 on the dormer. Thirteen meshes: `South_Panel_1..6_tile`,
  `North_Panel_1..6_tile`, `Dormer_Tiles_tile`, all `Pantile_PBR`.
- Every tile is the same open shell: 54 vertices in a 6 × 9 grid, 80 triangles, one index pattern. Vertex
  `k = row * 9 + col`. Attributes: POSITION, NORMAL, COLOR_0, TEXCOORD_0 (no TANGENT). There is no underside.
- Rows, lowest first: 0 the lip's under-edge, 1 the lip's foot, 2 and 3 its rounded nose, 4 the body, 5 the tail that
  goes under the next course. Columns: nine points across one arch, 0.42 m wide, about 7.7 cm high.
- The grid is `roof.mjs`'s own: `W = .42`, `D = .34`, `H = .365`, 24 columns and 12 courses a slope.
- **319 of the 620 are inside-out** (winding and normals both point in). They only look right because every material
  is `doubleSided`. A reduced roof must come out the right way.

## The reduced tile

Keep some of the 54 vertices, with their own position, UV and COLOR_0. Never recompute normals: take the stored ones
at the kept vertices (negated for an inside-out tile), so the arch still shades round.

| | Field tile | Eaves tile (lowest course of each slope: 24 + 24 + 5 + 5 = 58) |
|---|---|---|
| กลาง | rows S, M with columns 0 1 3 4 5 7 8; row 5 with columns 0 2 4 6 8 → 12 + 10 = **22** | rows 0, 1, M with the seven columns; row 5 with five → 12 + 12 + 10 = **34** |
| เบา | rows S, M, 5, all with columns 0 2 4 6 8 → 8 + 8 = **16** | rows 0, 1, M, 5 with the five columns → **24** |

- **S** = row 1 moved 12 mm down its own face (along `row1 − row2`, normalised), into the tile below. Without the
  under-lip this closes the slit under each lip.
- **M** = row 2's position with row 3's normal: the rounded nose as one edge, the body shading flat as before.
- Two rows with different column counts are joined as a zipper: step along whichever row's next column comes first
  (the lower row on a tie), one triangle a step. 7 against 5 gives 10 triangles.
- Emit each triangle so its face normal agrees with the vertex normals. Then the tile material can be single-sided.
- Check: 562 × 22 + 58 × 34 = 14,336 and 562 × 16 + 58 × 24 = 10,384.
- Why seven columns on the lip: with five (0 2 4 6 8) the middle vertex makes each lip a pointed arch at close range.
  0 1 3 4 5 7 8 spreads the bend evenly. The tail may stay at five: only its last tenth shows, under the next lip.
- Material: the same Tile-PBR maps, with the detailed house's values for real tiles: normal scale 0.42, parallax 0.006
  (the flat roof uses 0.87 and 0.022 because its relief is only painted).

## What has to change around the tiles on the Low Poly house

- **Take out the flat roof's own pieces** when the real tiles are in: the `tile` mesh (the sheets and the eaves'
  arches, 616 triangles), and in `solid` what `eaves()` adds through `face()` (the lips and dark infill: 60 arches on
  the main slopes, 10 on the dormer, 11 triangles each) and the `Valley_Flashing` group (32). Left in, they show as
  orange teeth under the bottom course and as spikes along the dormer's valley. By the source that is 802 triangles;
  the comparison page cut them out of the built file by where they lie and took 810, so its flat roof reads 1,426
  (616 + 810). Leave them out in `roof.mjs` rather than by selection.
- **The dormer's valleys**: whole tiles of both roofs meet there with nothing shaped to fit. The detailed house hides
  it under `Valley_Moss_plain` (the ivy, 1,424 triangles); the comparison page shows that ivy with the real tiles.
  Either keep the ivy or make a real valley; ask her which.
- **The chimney**: remade in #475. On main at #475 its new flashing lies over the detailed tiles cleanly (the old
  one, which the comparison page still has, let tile tips through). The reduced tiles stand where the detailed ones
  do, so it should hold; look at it once from above all the same.
- The Low Poly house's ridge caps, verge tiles and dark decking fit the real tiles as they are.

## For the town later

- A house far away should fall back to the flat roof. As painted now the two will not match: the flat roof is 30
  columns × 14 courses of 0.336 m tiles, the real one 24 × 12 of 0.42 m. Lay the flat roof's UVs on the same 24 × 12
  grid before using it as the far level, or the roof will jump when it swaps.
- Tiles are one shape repeated 620 times with different UV offsets and tints: a candidate for instancing.

## How to hand it over

- Counts before and after, upright (412 × 892) and on its side (892 × 412), as `AGENTS.md` asks. On main at #475 one
  Low Poly frame with its shadow pass is 22,886 triangles; with the middle roof and the ivy expect about 51,600
  (about 48,700 without the ivy).
- Add to `test.mjs`: the tile count, triangles per tile, every tile the right way out, the roof's total.
- Pictures for her: whole house, standing on the roof, from the street under the eaves, and one from about 1 m.
- Claude checked the comparison page only in headless Chrome with SwiftShader, not on a phone. Hers is the real test.

---

## Found in the same look-over: not part of this job unless she says

She said of these: "เดี๋ยว เรา ทำให้ เสร็จ แล้วเอา เอา มา แก้ ต่อ" (she will finish the house first, then bring it
back to be put right). They are here so you know them, not as work to start. Numbers are on main at #475.

1. **Inside-out pieces behind `doubleSided`.** `src/build.mjs` sets `doubleSided: true` on every material (line 77).
   In the Low Poly house 6,433 of 10,871 triangles point inward: Timber 5,208 of 5,296, Door 96 of 96, Lime 168 of
   177, the ridge (`roof`) 348 of 348, `solid` 613 of 1,414. The new chimney is the right way out; the detailed house
   is otherwise the same. What she sees of it today: three.js moves a shadow sample along the vertex normal, which
   here points into the wall, so the plaster is striped and grey instead of cream. Turning the pieces in the build
   (winding, normals, tangents) clears it, and then only true sheets (glass, ivy) need both sides. The house will look
   brighter after: show her before and after, and expect any colours she tuned meanwhile to need another pass.
2. **Texture weight.** One house holds 22 images, about 132 MiB on the GPU uncompressed with mips. The three 2048²
   `CutStone_PBR` maps are 64 MiB of that, for the trim and now the chimney (2,684 triangles). Her word on sizes:
   "ไม่ต้อง 4K … เอา เบาๆ แต่ ยังดู สวย พอ". 1024, or colour 2048 with relief 1024 as for her roof, would do.
3. **The 18 modules each carry their own copies of the maps.** 25.7 MB of files; loaded one at a time that is about
   680 MiB of GPU textures, against about 132 MiB if identical images are shared. Ship the maps once before the game
   loads modules.
4. **Not a town kit yet.** One footprint (9.04 × 6.62 m), `roof.glb` is one whole roof (3,295 triangles), no far
   levels, and fixed pieces where `town-houses-kit.js` builds a house of any length and depth.

What passed at #473: the page opened with no errors both ways in both models, `node test.mjs` passed, all five
downloads gave valid files, and no flicker showed from 14 to 42 m around the house.
