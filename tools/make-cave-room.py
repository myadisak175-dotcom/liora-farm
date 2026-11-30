#!/usr/bin/env python3
# make-cave-room.py  —  ANY cave room baked from its description (the caves' kit, since 28 Nov 2026)
#
#   python3 tools/make-cave-room.py NAME        (pip install numpy scipy scikit-image pillow)
#
# reads   tools/cave-rooms/NAME.json            the room's description (below), and the pictures it names, beside it
# writes  assets/caves/NAME.bin + NAME.json     what the game reads: cave-room.js draws it, cave-level.js is her level in it
#         assets/maps/cave-room-NAME-map.*      its map, painted from what was just baked (tools/make-cave-room-map.py), so
#                                               the map is always the room as it is
#
# As the hill village is written from one description (tools/make-hill-village-heightmap.py), so is a room: the user, of
# the caves' floors, pictures, water and surroundings, each room's own until then: "ตอนนี้ต้องวางระบบไว้ก่อน เหมือนที่เราวาง
# ระบบ heightmap hill village". A room is rock; its description takes air out of it, puts stone back, hangs lamps, and says
# where she begins. Nothing here knows any one room. (The three rooms made before the kit, tools/make-cave-hall.py,
# make-fang-hall.py, make-boss-hall.py, each with its own drawing code, are as they were: to be made anew on the kit.)
#
# ONE UNDERGROUND. Every room is described in the same frame (the game's own: metres, x east, z south, y up), so rooms lie
# beside and under one another as they are written, and the land's roll is the underground's, not a room's (WORLD_SEED:
# the same ground on both sides of a way between two rooms). Where a room is to meet the next it names a MOUTH: there
# its floor is level and its walls are as drawn, to the centimetre, so the next room, baked by itself, fits.
#
# THE DESCRIPTION (metres; x east, z south, y up; angles in degrees, 0 toward +x, turning toward +z):
#   "title": "..."                       its name, as the page shows it
#   "bounds": [x0, y0, z0, x1, y1, z1]   the block of rock the room is cut in        "cell": 0.4 (the grid)
#   "rough": 0.45, "seed": 7             how far natural rock wanders from its drawn lines (walls and roofs)
#   A GREAT HALL (a hundred metres long: since 29 Nov 2026, the room `meadow`) may also say:
#   "folds": { "deep": 6, "wide": 22 }   its walls and roof in broad folds running up the walls (m: how deep, how far apart)
#   "air_cell": 2                        the light in its air kept every 2 m (1 without)
#   "land": "rolling"                    THE LAND BY RULE: how every natural floor of the room lies. A word from LANDS (below:
#                                         "flat", "rolling": the caves' own, "rough"), or { "kind": "rolling", "relief": 0.2 }
#                                         "meadow": a great hall's: broad low HILLS BY RULE ("hills": how high, m; "hills_wide":
#                                         from one to the next), by the place in the underground; level wherever a waterway
#                                         is drawn (a stream winds between them; a pool's "flat": how far round it), the
#                                         ground climbing far up into the walls' feet
#                                         to change one figure: relief (m: how far the floor rolls up and down), skirt (m: how
#                                         far it rises into the walls' feet), skirt_wide (m: from how far out). Any air piece
#                                         may carry its own "land". Held level along ways of stone and at mouths, flatter
#                                         along painted ways
#   "ground": "cave"                     THE GROUND BY RULE: what lies on every natural floor of the room, said by a word from
#                                         RULES (below: "bare": nothing; "cave": the caves' own: moss where a lamp's light
#                                         falls and on a water's banks, bare rock at the feet of faces and on scree; "grove":
#                                         a cave where things grow: turf in the light, moss nearly everywhere else;
#                                         "ruins": old paving, broken, bare stone where it is gone and at the walls' feet, moss
#                                         right under a lamp; "meadow": a great hall's: lawn (turf with no bare soil)
#                                         wherever the ground is not steep, down to the water, moss under it, on the steep
#                                         and on a water's bed). No rule lays fallen leaves: no trees stand in a room yet.
#                                         Any air piece may carry its own "ground" (a chamber that is a grove in a room of
#                                         bare caves)
#   "grass": "green"                     THE GRASS: it grows by itself from the ground that grows it (GROUNDS' "grows": turf,
#                                         thick; so paint turf where grass is wanted, and a way of earth through it is a way
#                                         through the grass), never in water, on steep ground or on laid stone. The word is its
#                                         kind, from cave-grass.js' GRASSES ("green", "pale", "glow"); "none": no grass in this
#                                         room; or { "kind": "green", "thick": 1.0, "tall": 1.0 } to change how thick it stands
#                                         and how tall
#   "mouths": [ { "name": "...", "at": [x, y, z], "toward": angle, "wide": w, "high": h } ]   where the next room joins
#                                         (toward: the way out of this room, degrees from +x round to +z). With
#                                         "to": "ROOM" the mouth is OPEN: she walks through it into that room (cave-world.js
#                                         puts the two together). An open mouth's promises, which the tool holds it to:
#                                         it faces along an axis (0, 90, 180, 270) and its plane, across that, is one of
#                                         the lattice's; the room's bounds run 2 m (MARGIN) past it (there the two rooms'
#                                         floors and light overlap); the room beyond, if it is described yet, has the
#                                         same mouth facing back ("to": this room; same "at", "wide", "high"). Round an
#                                         open mouth the rock is the underground's own, not the room's: a straight throat
#                                         of the mouth's width and height from 0.8 m inside the plane on, eased into the
#                                         room's own rock over the 1.6 m before it, and past the plane nothing else; the
#                                         light fades to the same dim (MOUTH_LIGHT) and the floor to bare rock there. So
#                                         two rooms baked apart meet point for point, with nothing to tell where. Lead
#                                         a tunnel of about the mouth's own size up to it; no water, no laid stone, no
#                                         lamp within a few metres of it. Two rooms that meet may LOOK OTHERWISE (their
#                                         "look": since 30 Nov 2026, the blue moon fountain hall off the green temple's
#                                         court): the room beyond's look goes with the mouth (NAME.json's mouths: "look"),
#                                         and cave-ground.js eases each room's rock and fog into the other's over the 6 m
#                                         before the plane, half and half on it: give the throat that much tunnel each side
#   "air": [ ... ]                       taken out of the rock, in order:
#     { "hall":   { "at": [x, z], "r": [rx, rz], "turn": 0, "floor": y, "roof": y, "walls": h } }    a round or long hall under a dome
#     { "tunnel": { "path": [[x, y, z], ...], "wide": w, "high": h } }                     a passage along a line, its floor through the points
#     { "shaft":  { "at": [x, z], "r": r, "floor": y, "roof": y } }                        a round well
#                                         "wander": 0.3 (how much of the rock's wander its walls and its top take: an opening
#                                         cut in a roof, smooth; left out: all of it, as any rock). "sky": true: OPEN TO THE
#                                         SKY (since 30 Nov 2026, the moon fountain hall): cave-sky.js draws a night sky in
#                                         it, a disc just under the rock that closes it at the room's top, as wide as it is
#                                         there (NAME.json's "openings"), lit as the room's first sky. Run it from inside a
#                                         hall's dome up to within 2 m of the room's bounds: the hole in the roof the
#                                         hall's moonlight comes through (lay that sky's "from" and its "shafts" so).
#                                         "moon": 9: A GREAT MOON in that sky (since 30 Nov 2026, the stair of the moon: "ยอดเปิด
#                                         ฟ้า พระจันทร์ใหญ่"), full, 9 degrees from its middle to its rim, the way the room's first
#                                         sky's light comes from (its "from"): far off, so it stays where it is in the sky as
#                                         she moves and is seen only where that way runs up through the opening. Its light on
#                                         the room is that sky's, baked
#     { "picture": { "plan": "NAME-plan.png", "at": [x, z], "size": [w, d], "floor": y | "file.png", "roof": y | "file.png",
#                    "low": y, "high": y } }                                               DRAWN BY HAND: the plan's white is air (its
#                                         left edge at x, its top at z, w by d metres); a floor or a roof that is a picture is
#                                         grey for height: black "low", white "high"
#   "stone": [ ... ]                     put back, in order ("built": true: laid stone, blocks and slabs; else natural rock):
#     { "way":    { "path": [[x, y, z], ...]  or  "helix": { "at": [x, z], "r": r, "from": [angle, y], "to": [angle, y] },
#                   "wide": w, "thick": t, "room": h, "built": true, "steps": 0.16 } }     a way of stone: a slab t thick under the
#                                         line, the air over it cleared h high. Over air it is a bridge; a helix of more than a
#                                         turn is a stair winding over itself. Keep it wider than 2.4 m (her camera goes
#                                         through thinner rock) and its flights 3 m apart or more. "steps": where the line
#                                         slopes, real steps of that rise are laid on it (level where it is level: a landing);
#                                         she walks the slope under them (her feet within half a rise of a step's top)
#                                         "rails": { "side": "left" | "right" | "both", "high": 1.1, "thick": 0.8, "gaps": [[a, b], ...] }:
#                                         A WAY'S RAILS (since 30 Nov 2026, the stair of the moon): a low wall of the way's own
#                                         stone along its edge, inside its width, on her left or her right as she walks it from
#                                         its first point toward its last (or both), its top "high" m over the way's line as the
#                                         line rises and falls, "thick" m through. To her a wall (nowhere on it to stand: she is
#                                         held at it walking and jumping). "gaps": stretches with none, in metres along the line
#                                         from its first point (where another way leaves it, a bridge from a landing). A stair
#                                         winding up a wall or round a tower over a drop: rails on its open side
#     { "pillar": { "at": [x, z], "r": r, "from": y, "to": y, "built": true } }
#                                         "inner": r2: A RING, hollow inside r2 (since 30 Nov 2026, the moon fountain: a
#                                         basin's rim, a kerb, a round step: rings side by side, each a step higher, are a
#                                         round flight; the ground or what is laid inside a ring is its floor)
#     { "block":  { "box": [x0, y0, z0, x1, y1, z1], "built": true } }
#     { "round":  { "at": [x, z], "from": y, "rings": [[r, top, inner], ...], "built": true, "seed": n } }
#                                         A ROUND FLIGHT, A KERB, A BASIN (since 30 Nov 2026, the moon fountain): rings round
#                                         one middle, each from "from" up to its "top", between "inner" (0 or left out: a
#                                         disc) and r; together one piece. Rings side by side, each a step higher, are a
#                                         round flight of steps; a disc with a ring on its rim is a basin. LAID CRISP, as a
#                                         way's steps are (round_faces: real treads and risers, each ring its own worn
#                                         stone; a riser with nothing beside it runs down to "from": sink that under the
#                                         floor round it): steps under the room's cells (0.3 m) stay steps, not a lumpy
#                                         slope. In the field it stands as drawn (she walks up and down it); the room's
#                                         own mesh is made without it (FM, since 30 Nov 2026: it was cut away round it,
#                                         and a dark ring of the void showed at its foot), the floor running on under it
#     { "arcade": { "box": [x0, y0, z0, x1, y1, z1], "along": "x" | "z", "bays": [ ... ], "every": { ... }, "built": true } }
#                                         A WALL WITH ARCHED OPENINGS (since 29 Nov 2026, the guardians' gate): the box is
#                                         the wall, running "along" x or z; each bay is an opening through it:
#                                         { "at": where along the wall its middle is, "wide": w, "sill": y (its foot; left
#                                         out: open to the wall's foot), "spring": y (where its arch begins), "arch": "round"
#                                         (a half circle, the default) | "pointed" (two arcs meeting, 0.87 w high) | "flat"
#                                         | "circle" (A ROUND WINDOW, since 30 Nov 2026, the temple's court: no shaft and no
#                                         sill, a whole circle "wide" across, its middle at "spring"),
#                                         "deep": [a, b] (only between a and b ACROSS the wall: a niche, not a way through) };
#                                         "every": { "from": u, "step": d, "count": n, ...a bay's words }: a row of them.
#                                         So one piece is a gate in a great wall, a row of windows, niches for statues, or
#                                         (bays with no sill, the box narrow) a bridge's piers and arches: lay the bridge's
#                                         deck on it as a way. Stone is put back in order: cut the air a gate leads into
#                                         with an air piece a little larger than the bay, and the wall lines it
#     { "breach": { "at": [x, y, z], "r": r | [rx, ry, rz], "lumpy": 0.45, "seed": n } }
#                                         A BITE OUT OF THE STONE (ruins: a deck's edge fallen away, a parapet gone, a
#                                         cornice broken): whatever stone is there, laid or natural, is taken away inside
#                                         a lump about that size, its face rough and broken. Put breaches after the
#                                         pieces they bite; keep them off a way's middle (she walks there). A bite's own
#                                         face is nowhere to stand: she is stopped at its rim, as at a wall
#     { "statue": { "at": [x, z], "floor": y, "high": 19, "turn": deg, "seed": n, "fine": 0.2, "built": true } }
#                                         A GIANT HOODED GUARDIAN (the user's reference, 29 Nov 2026): standing, its head
#                                         bowed in its hood, both hands on the pommel of a sword planted before it; "turn":
#                                         the way it faces (0 toward +x, turning toward +z). CARVED FINER THAN THE ROOM'S
#                                         CELLS: its own mesh at "fine" m (statue_sd, FINE below), laid on the room's; in
#                                         the room's own rock it stands a little thinner, unseen inside that, so the floor
#                                         map, her camera and the light's shadows know it. To her it is a wall (no face to
#                                         climb: its hands and hood overhang). Stand it on a block; its back may be in a wall
#     { "maiden": { "at": [x, z], "floor": y, "high": 26, "turn": deg, "seed": n, "fine": 0.2, "built": true } }
#                                         A GIANT MOON MAIDEN (since 30 Nov 2026, the moon cathedral; the user: four giant moon
#                                         statues, "แบบใหม่ ไม่ซ้ำผู้พิทักษ์คลุมผ้าเดิม"): a tall woman robed to the ground, her
#                                         gown in long folds trailing behind her, a sash at her waist, a veil over her head and
#                                         down her back, her face lifted; both arms raised over her head, the wide sleeves
#                                         falling back, her hands holding up a crescent moon by its sides, its horns up (the
#                                         moon's boat). The moon itself is light: hang a lamp with its orb in the crescent's
#                                         cradle (maiden_moon gives the spot: high 26, turn t at x, z, floor y: the cradle is
#                                         25.4 m up, 0.9 m out in front of her, scaled with "high"). Carved finer than the
#                                         room's cells as a statue is (maiden_sd, FINE below); to her a wall, as a statue is.
#                                         On a low round foot of her own (3.7 m round her middle, 0.45 over her floor)
#     { "warrior": { "at": [x, z], "floor": y, "high": 19, "turn": deg, "seed": n, "fine": 0.2, "built": true } }
#                                         A GIANT WARRIOR KING OF THE DWARVES (since 30 Nov 2026, the walk down to the crypt;
#                                         the user's reference: giant dwarves in armour; of a first, squat one: "ดูเตี้ยไป
#                                         ไม่อลังการ"): heroic in build, standing guard, its great double axe planted head down
#                                         before it, both fists on the haft under the pommel; its great round shield on its
#                                         back behind its shoulders and head; a cloak to its foot; a horned helm with a crown
#                                         of points, a great beard in three braids, great shoulder plates, a skirt of plates,
#                                         a tabard. "high" is to its horns' tips; it is 10 m across at "high" 19 (its foot
#                                         9.6 wide, from 3.3 m behind "at" to 3.9 m before it; its shield 2.2 m behind its
#                                         back). Carved finer than the room's cells, as a statue is, and a wall to her; in the
#                                         room's own rock it stands INSETS["warrior"] thinner (its armour meets itself in sharp
#                                         creases: the coarse rock kept further in, or it shows through them). Its own mesh
#                                         is wound as skimage winds it (a face in a crease, by its own corner, can be
#                                         wrong: a hole). warrior_sd says all. At "high" 28 give "fine" 0.25 (a third fewer
#                                         triangles than 0.2, its edges still clean); under 14, a finer "fine"
#     { "rose":   { "at": [x, y, z], "r": 3.7, "turn": deg, "spokes": 8, "thick": 0.5, "fine": 0.1, "seed": n, "built": true } }
#                                         A ROUND WINDOW'S TRACERY (since 30 Nov 2026, the temple's court; her reference's round
#                                         window): a ring, a hub, spokes between them and a small ring between each two
#                                         spokes, one stone thick, standing upright at "at" (its middle), "r" to the ring's
#                                         outside, facing "turn". CARVED FINER THAN THE ROOM'S CELLS, as a statue is (its
#                                         bars are a quarter of a metre: FINE below). Stand it in the mouth of an arcade's
#                                         "circle" bay a little smaller than itself, a lamp in the niche behind it
#     { "spire":  { "at": [x, z], "from": y, "high": 10, "r": 0.9, "sides": 8, "shaft": 0.4, "fine": 0.2, "built": true } }
#                                         A PINNACLE (since 30 Nov 2026, the stair of the moon; the user's reference: gothic
#                                         spires rising into a light from above): a foot, an upright shaft of "sides" faces (8:
#                                         octagonal, 4: square) "r" m from its middle to a face, "shaft" of its height, a band
#                                         round its top, then a spire tapering to a point at "from" + "high". Carved finer than
#                                         the room's cells, as a statue is (spire_sd, FINE below), and a wall to her. Stand it on
#                                         a buttress, a parapet's corner, a gable
#     { "figure": { "name": "moon-goddess", "at": [x, z], "floor": y, "high": 27, "turn": deg, "built": true } }
#                                         A STATUE MODELLED ELSEWHERE (since 30 Nov 2026, the moon cathedral; the user's own
#                                         model of the moon goddess: "ทำให้เบาลง ... เอาแทนโมเดลในโถงจันทร์ทั้งหมด"): the mesh
#                                         in tools/cave-rooms/figures/NAME.bin + .json, made from her file by
#                                         tools/make-cave-figure.mjs (fewer triangles; 1 high, its foot's middle at x = z = 0,
#                                         facing +z), stood at "at" on "floor", "high" m to its top, facing "turn" (0 toward
#                                         +x, turning toward +z). ITS OWN TRIANGLES are laid on the room's mesh as they are
#                                         (crisp, as many as the tool left: not carved again at "fine"), carved stone as a
#                                         statue is; in the room's rock it stands INSET thinner by its own distance (worked
#                                         out from its mesh at bake, on a grid of 1/256 of its height: figure_of), so the
#                                         floor map, her camera and the shadows know it; to her it is a wall. It brings its
#                                         own foot: stand it on the floor, not on a block. Its json's "cradle" is the middle
#                                         of what it holds up (the moon goddess: her crescent's): the bake says where that is
#                                         in the room, for the lamp of the moon. "hollows": 0.6 (since 30 Nov 2026, her
#                                         guardian at the guardians' gate: "ทำ texture แบบเก่าๆ เหมือนกัน มีตะไคร่เกาะ"): ITS
#                                         OWN DARK, its hood's hollow and its deep creases dark as old stone is there (the
#                                         room's light never knows them: figure_shade); wholly shut in, it loses that share
#                                         of its light. Left out: none (the moon goddesses). In an overgrown room it takes the
#                                         room's moss as laid stone does (its moss looks for its tops a finger's depth inside
#                                         its faces, FIG_DEEP: its folds are thin). A model that is a skin with air inside it
#                                         (her guardian, open at its hood's face) is stone all through to her: figure_of
#                                         fills a hollow its own stone walls in (FIG_WALLED). Its own faces are kept wherever
#                                         the room without its fine pieces has air (its cloak's inside, its legs behind its
#                                         boots): it may stand open to the floor (her warrior king's slot between its boots)
#   EVERY FINE PIECE (a statue, a moon maiden, a warrior, a rose, a pinnacle, a figure) IS SEEN BY ITS OWN FACES ALONE (since
#                                         1 Dec 2026, the user: "มีหลายจุดเลยที่เป็นแบบนี้ จะแก้ต้นเหตุยังไง"): the room's own mesh
#                                         is made without it (FM), so the floor, a plinth's top, a wall behind it run on whole
#                                         under and behind it, and nothing of the room's mesh is cut away round it. (It was cut
#                                         away to the piece's distance, a triangle of the room's cells at a time, a figure's to
#                                         its filled shape: holes into the void, black, in teeth round every foot, a rose's rim.)
#                                         "own": true, the word her warrior kings said first for this, is read as nothing now
#     { "rib":    { "path": [[x, y, z], ...], "r": r | [r at each point], "lumpy": 0.5 } }     natural rock along a line
#                                         through the air, round and lumpy: an arch from the roof to a wall's foot, a root of
#                                         the cave (walked under). Also a piece of "terrain" (then it is laid before the
#                                         water's beds are dug: a stream may run along its top in a bed of its own: a shelf
#                                         a fall pours off). Round, it reads as a pipe or a sausage; so a rib may be
#                                         "shape": "ledge": LAYERED ROCK, flat on top ("path": the line of its top; "r": how
#                                         far it reaches either side; "thick": how deep its rock goes, m, thick at a wall and
#                                         thin at a lip), in layers about "layer" m thick ("vary": no two alike) lying along
#                                         its top, the face leaning back "step" m a layer going down, each layer's edge
#                                         broken on its own ("broken", m; "grain": how far apart its bends) and some a little
#                                         out or back ("jut", m); its ends cut square, where drawn (end a shelf's line at the
#                                         lip its fall pours off); its underside steps up a layer at a time where it thins
#                                         ("steps": false: smoothly: an arch's, else the risers are the rungs of a ladder seen
#                                         from under it). Its faces keep their edges (SHARP). "seed": a number of its own
#                                         (two ledges with the same have the same layers and edges: give each its own). A
#                                         ledge as a low arch from hill to hill, its ends in the ground, its top a little over
#                                         theirs: a bridge she walks over (the green hall's). ledge_sd says all
#     any piece of stone but a way may say "wall": true: TO HER IT IS A WALL (nowhere on it to stand, no face of it to
#                                         climb): a bridge's parapet, a fire's stand. Without it a block's top is a floor
#                                         and its face a face she climbs or vaults (a low one), as any ledge's
#   "terrain": [ ... ]                   THE LAND BY HAND: pieces laid, in order, on a storey's ground as it is by then (after
#                                         the air, before the stone: a way cuts through them). "floor": the height of the
#                                         storey each lies on (the piece finds the real ground near it, rolls and all):
#     { "mound":   { "at": [x, z], "r": r | [rx, rz], "high": h, "floor": y } }            a rise she walks over
#     { "hollow":  { "at": [x, z], "r": r | [rx, rz], "deep": d, "floor": y } }            a dip (a pool's bed, later)
#     { "slope":   { "path": [[x, y, z], ...], "wide": w, "fall": 1.3, "floor": y } }      a ramp of rock up along a line, its
#                                         sides falling away as scree (fall: how steeply)
#     { "ledge":   { "outline": [[x, z], ...] | "plan": "file.png" + "at" + "size", "floor": y, "top": y, "broken": 0.5,
#                    "lean": 0.12, "wander": 0.6 } }     a shelf of rock with a face she climbs, its edge broken (m), its face leaning back
#                                         (m a metre of height); one on another: tiers. Keep a pillar or a boulder 1.5 m or
#                                         more from an edge she is to climb or step off (a face that near rock is a wall to her).
#                                         "wander": how much of the walls' own wander its edge takes (0.6 left out; 0 with
#                                         "broken": 0 and "lean": 0: its edge exactly as drawn, a terrace to stand behind a
#                                         retaining wall of laid stone, in a room whose "folds" would move it by metres)
#     { "boulder": { "at": [x, z], "r": r | [rx, ry, rz], "floor": y, "sunk": 0.3, "lumpy": 0.35 } }   a great stone, part in the ground
#     { "heights": { "picture": "file.png", "at": [x, z], "size": [w, d], "floor": y, "low": 0, "high": h } }
#                                         DRAWN BY HAND: a grey picture laid on the ground, black "low", white "high" (m over
#                                         the ground as it is; under 0 it digs)
#     { "standing": { "at": [x, z], "r": 0.45 | [rx, rz], "high": 2.2, "floor": y, "lean": [dx, dz], "taper": 0.3, "turn": deg } }
#                                         a standing stone: tall, thinner toward its round top, leaning (m a metre of
#                                         height), its foot in the ground wherever the ground is there (she climbs it)
#     on hills a piece's ground may lie far over its storey's drawn floor: "reach": [down, up] says how far it looks for it
#     (mound, hollow, boulder: 1.2 each way without it; a standing stone: "up", 7)
#   "water": "clear"                     THE WATER'S KIND: a word from cave-water.js' WATERS ("clear", "dark", "glow", "calm", "brook",
#                                         "lava": molten rock, since 30 Nov 2026, the throne hall of fire: its light is the
#                                         room's lamps', so hang warm lamps low over it, "orb": false; keep it under 1.7 m
#                                         deep, or its cracks of fire sink out of sight; she swims in it as in any water)
#   "waterways": [ ... ]                 THE WATER, laid where the land can hold it (their beds are dug after the terrain and
#                                         before the stone; the water itself is laid once all the rock is as it will be):
#     { "pool":   { "at": [x, z], "level": y } }                                           still water at a height: it fills
#                                         the ground lower than its level round the spot, as far as the land holds it (so it
#                                         takes a hollow's own shape). The tool stops if the spot is dry or the water would
#                                         run off an edge
#     { "stream": { "path": [[x, y, z], ...], "wide": w, "deep": 0.25, "bank": 0.7 } }     running water along a line, y its
#                                         surface: a bed is dug under it (deep in its middle, level with the water at its
#                                         sides, banks eased into the ground over `bank`), it flows down the line, faster
#                                         where steeper. A stretch falling steeper than 1 in 1 is a FALL: water through the
#                                         air from the stretch's first point (the lip) to its last (the foot, which must be
#                                         on water). End a stream in a pool at the pool's own level and the two are one
#                                         water: no bank is raised in the pool's water, so draw its line on past the pool's
#                                         shore, into water deeper than its bed (stopped at the shore, the round end of its
#                                         bed stays a sill only a few cm under the water there). A stream ending at a mouth is
#                                         handed on with it (the next room's begins there)
#                                         "foot": 0.3: the foam where its falls land spreads only that share as far round
#                                         (left out: 1; many falls side by side, a fountain's curtain: each foot's foam small)
#                                         "curtain": [x, z]: its fall is one of a CURTAIN (since 30 Nov 2026, the moon
#                                         cathedral: a basin brimming over all round, drawn as falls side by side, showed a
#                                         dark seam between every two, each fall's own ragged sides): no ragged sides and
#                                         no pale band down them, its pattern read round the middle it falls round, so the
#                                         falls of one round join as one sheet (a seam only where the round's way round
#                                         begins again, toward -x). Make each a little wider than the way round between them
#                                         Under 1.05 m she wades, over it she swims. A way of stone across a stream dams it
#                                         unless it is a bridge (its underside over the water); a painted way fords it
#     WORN BY ITS WATER (since 29 Nov 2026, the guardians' gate; the user, of its round pool and its ruled stream: "แอ่งน้ำ
#                                         เล็กๆ กลมๆ ทางน้ำตรงๆ ไม่มีทราย ดูเป็นแม่น้ำที่ปลอมมาก"): a pool or a stream may say
#                                         "worn": true (or { ... } to change a figure). It is then made as water makes a
#                                         bed (the world above's own tools/water_shape.py), not pressed in to a rule. A
#                                         room that says it nowhere bakes byte for byte as before.
#       a worn STREAM                     its drawn line is a guide: its corners are rounded and it wanders up to
#                                         "wander" m either side (not within r of a "hold": [[x, z, r], ...]: a bridge's
#                                         arch it runs under; there it keeps the width drawn too). "wide" may be one
#                                         width for each point of its line. It is wide and shallow on a riffle, narrow
#                                         and deep in a pool ("deep": its pools, m), the pools at its bends, the deepest
#                                         against the outer bank, cut steep; the inner side goes up slowly over the BAR
#                                         it left there ("bar": how broad, m). Where its line SLOPES it is a RAPID: a
#                                         narrow shallow chute, the water fast and white (cave-water.js: a stream that
#                                         runs fast), foam where it lands, a scoured hole under it, stones beside and in
#                                         it ("rule_stones": false: none by rule; "stones": [[x, z, r], ...]: more, by
#                                         hand: laid after the bed is dug, so they stand in it). No stretch of it may be
#                                         a fall: end it at the lip and begin another at the foot. Left out:
#                                         { "wander": 0.8, "bar": 2.4, "seed": 1, "corners": 2, "shallow": 0.12 }
#       a worn POOL                       digs its own basin (no hollow under it): "worn": { "r": [rx, rz], "deep": 1.1,
#                                         "turn": deg, "mid": [x, z] (its basin's middle; left out: its spot), "lumpy":
#                                         0.3 (how far its shore goes in and out of the oval: bays and points), "beach":
#                                         deg (the side its beach lies on, an angle from its middle; left out: none),
#                                         "shelf": 2.0 (m: how broad its shallows on that side), "deepest": [x, z],
#                                         "seed": 1, "stones": [[x, z, r], ...] }. Its water is its own basin's only: it
#                                         does not run on down a stream that leaves it over a rapid
#       its ground is its own             whatever the room's rule: sand on its bars, its beach and the bed of its slow
#                                         water and its riffles; bare rock, washed pale, under a rapid and on its banks;
#                                         its stones bare, lighter than the room's rock, moss on their tops; what is wet
#                                         (under the water and a hand over it) is darker. Nothing painted by hand lies
#                                         over these. (No shingle: the kind gravel is gone from the game, GROUNDS below)
#   "lights": [ { "lamp": { "at": [x, y, z], "colour": "blue" | "warm" | "teal" | "white" | [r, g, b], "reach": 8, "power": 1 } } ]
#               a lamp may say "fire": size (m): A FIRE burns there (cave-fire.js draws its flame, at the lamp's own spot:
#               set it a little over what it burns on, a block for a stand; its light is the lamp's, baked)
#               "orb": false: no soft light is drawn where it hangs (cave-room.js), only its light on the rock: light that
#               comes off something else (the glow of a fountain's water, a seal's); "orb": 4.5: its soft light that many metres across
#               (1.5 left out: a lamp; larger: a moon held up in a crescent, a seal's light, since 30 Nov 2026)
#               { "sky":  { "from": [dx, dy, dz], "colour": ..., "power": 1, "reach": 16, "shade": 1 } }  THE LIGHT OF A SKY
#                                         the cave does not have: it falls everywhere from one side (from: the way to it),
#                                         shadowed only by what stands within `reach` metres toward it (a stone, a hill's far
#                                         side, an arch, a wall's foot: not the roof far overhead). A second, faint, from the
#                                         other side fills the shade. "shade": how much of its light a shadow takes away (1,
#                                         or left out: all of it; 0.55: a shadow keeps nearly half of it: lighter shadows, the
#                                         lit ground as it was). A room lit by a sky is BRIGHT, and a bright wall shows what
#                                         a dark one hides, so in such a room the rock's normals are read from the field
#                                         eased over a cell and the light baked on the rock is eased over each point's
#                                         neighbours (SMOOTH, below: why)
#   "smooth": true                       the same easing of the rock's normals and baked light in a room lit by lamps alone
#                                         (a hall lit hard by fire, from below and from the side, shows the comb a sky
#                                         shows: SMOOTH, below). Left out: a room without a sky as it was, to the byte
#   "ambient": [r, g, b]                 the dark's own light
#   "look": { "built": [r, g, b], "fog": "#0a1420", ... }      the room's own colours (cave-ground.js, GROUND_LOOK: any of them;
#                                         "rockTile": [along, up]: metres a repeat of the rock's picture, larger in a great hall;
#                                         a kind of ground's own tint by its name: "lawn": [r, g, b])
#   "flowers": "white"                   FLOWERS: drifts of them over the ground that grows grass (never in water, on steep
#                                         ground or on laid stone). The word is their kind, from cave-flowers.js' FLOWERS; or
#                                         { "kind": "white", "share": 0.5, "thick": 1.0, "drift": 9 } (share: how much of the
#                                         growing ground the drifts cover; drift: how broad one is, m). Left out: none
#   "haze": { "patches": 16, "size": [3, 6], "low": 3, "high": 30, "rise": 1.4, "thick": 1, "colour": "#d6ece2" }
#                                         MIST IN THE ROCK'S CLEFTS (since 29 Nov 2026, the green hall: "หมอกเป็นจุดๆ คล้าย
#                                         หมอกตามซอกผา"): patches of mist laid by rule where the walls fold in round the air
#                                         (a cleft, an arch's root, under a shelf), `low`..`high` m over the floor beside
#                                         them, as many as "patches" (fewer where the room has fewer clefts), each "size" m
#                                         across (a range), "rise" times as tall as wide; "thick": how thick at its middle;
#                                         "at": [[x, y, z, r], ...] lays more by hand. cave-haze.js draws them in the rock's
#                                         own shader (the rock seen through a patch: no card cut against the rock). Baked
#                                         to NAME.json's "haze". Left out: none
#   "shafts": [ { "to": [x, y, z], "wide": 3, "long": 34, "power": 1 } ]
#                                         SHAFTS OF LIGHT in the air (since 30 Nov 2026, the temple's court; a room lit by a
#                                         sky only): each a beam "wide" m across that lands at "to", coming "long" m down the
#                                         way the room's first sky shines (so it ends in ground that sky lights: land them
#                                         where the bake is sunlit, clear of what stands toward the sky), "power": how bright.
#                                         Baked to NAME.json's "shafts" (from, to, wide, power; the sky's colour);
#                                         cave-shafts.js draws them. Left out: none
#   "glyphs": [ { "at": [x, y, z], "r": 11, "colour": [r, g, b], "spin": 0.4, "runes": 28, "seed": n, "power": 1,
#                 "beams": [[x, y, z], ...], "orb": [x, y, z] } ]
#                                         MAGIC CIRCLES GLOWING ON A FLOOR (since 30 Nov 2026, the crypt amid the falls of
#                                         fire): each at "at" (its middle, on the floor), "r" m to its outer ring: rings, a
#                                         band of runes ("runes": how many; "seed": which), a star, a ring of dots, its rune
#                                         band turning "spin" turns a minute and its star the other way, a pulse running out
#                                         from its middle; "beams": from each of those points a beam to "orb" (left out: 2.5 m
#                                         over its middle), where an ember glows. Handed on as they are to NAME.json's
#                                         "glyphs" (cave-glyph.js draws them); the light they throw on the stone is a lamp
#                                         of the room's own: give it one at each circle's middle, its colour. Left out: none
#   "runes": [ { "at": [x, y, z], "turn": deg, "high": 20, "wide": 0.7, "colour": [r, g, b], "seed": n, "power": 1, "rise": 0.5 } ]
#                                         BANDS OF RUNES GLOWING UP A FACE OF STONE (since 30 Nov 2026, the stair of the moon; the
#                                         user's reference: tall piers written all over with glowing green runes): each a band
#                                         "wide" m across standing upright on a flat face, its foot's middle at "at" (on the
#                                         face), facing "turn" (0 toward +x, turning toward +z: the way out of the face), "high"
#                                         m tall: a column of runes between two lines, light running up it ("rise": how fast).
#                                         Handed on as they are to NAME.json's "runes" (cave-runes.js draws them); the light they
#                                         throw on the stone is a lamp of the room's own (its colour, "orb": false). Lay them
#                                         on laid stone's flat faces (a buttress, a facade); a way passing over one hides it
#                                         where its stone is. Left out: none
#   "atoms": [ { "at": [x, y, z], "r": 2.6, "ring": 8.4, "rings": 3, "turn": 3, "colour": [r, g, b], "spin": 1, "seed": n,
#                "power": 1 } ]
#                                         AN ORB OF MAGIC POWER HANGING IN THE AIR, ITS CIRCLES TURNING ROUND IT ON AXLES LIKE
#                                         A MACHINE'S (since 30 Nov 2026, the stair of the moon, in place of its great moon;
#                                         the user: "ลูกบอลเวทมนตร์พลังงาน ที่มีวงเวทหมุนไขว้เหมือนนิวเคลียร์อะตอม", then "หมุนไขว้
#                                         กันไปมา เหมือนเครื่องจักร"): the orb "r" m round at "at", white-hot at its heart;
#                                         "rings" magic circles round it (1 to 4), one inside another as a gyroscope's
#                                         gimbals, the outermost "ring" m to its outer edge turning on the upright, each
#                                         inside it on an axle across the one round it, faster, the next the other way
#                                         ("turn": turns a minute of the outermost), crossing as they go; each a band of
#                                         runes between lines ("spin": turns a minute of its runes round it; a spark runs
#                                         round twenty times as fast). Handed on as they are to NAME.json's "atoms"
#                                         (cave-atom.js draws them); the light it throws on the stone is a lamp of the room's
#                                         own at its middle ("orb": false). Hang it in the air, clear of the rock and
#                                         anything under it by more than "ring" (its outermost circle stands upright: it
#                                         reaches "ring" straight down). Left out: none
#   "overgrown": { "amount": 1, "hang": 2.4, "colour": [r, g, b] }
#                                         MOSS ON LAID STONE (since 29 Nov 2026, the guardians' gate: old stone gone green):
#                                         on the tops of walls, blocks and a statue's shoulders, hanging down their faces
#                                         from every top edge as far as "hang" m (each stretch its own length), thin where
#                                         she treads along a way's middle; "amount": how much of it. Baked at the mesh's
#                                         points (grow, below); cave-ground.js lays the moss's own picture there, its edge
#                                         ragged, tinted "colour". Left out: none, and the room bakes as before
#   "paint": [ ... ]                     THE GROUND BY HAND: a kind from GROUNDS (below: "paving", "leaves", "moss",
#                                         "turf", "earth", "sand"; or "stone": nothing, the bare floor) laid, in order, over
#                                         what the rule gave. Each says where in one of four ways:
#     { "earth":  { "path": [[x, y, z], ...], "wide": w } }                                along a line (a trodden way: the land
#                                         is flatter along it too)
#     { "turf":   { "at": [x, z], "r": r | [rx, rz], "floor": y } }                        a round or long patch
#     { "leaves": { "outline": [[x, z], ...], "floor": y } }                               inside a drawn outline
#     { "moss":   { "picture": "file.png", "at": [x, z], "size": [w, d], "floor": y } }    DRAWN BY HAND: a grey picture laid on
#                                         the floor (its left edge at x, its top at z), white: all of it, black: none
#                                         "floor": the height of the storey it lies on (it takes the ground within 1.5 m of
#                                         that; "reach" to change). A water's bed and shore stay the water's own
#   "spawn": { "x", "y", "z", "yaw" }, "places": [ { "name", "x", "y", "z", "heading", "icon" } ]   ("icon": an emoji for
#                                         the place's pin on the room's map, tools/make-cave-room-map.py; left out: 📍)
#   "dig": [ ... ]                       WATER DUG AND GROUND PAINTED BY HAND (🌊 ขุดน้ำ and 🖌 ทาทาง in the game:
#                                         cave-dig-brush.js; since 30 Nov 2026): the strokes she sends (📋 คัดลอกส่งให้ Claude
#                                         gives the room's whole "dig"), pasted here AS THEY ARE. Not baked: handed on in
#                                         NAME.json, and every phone digs them into the room as it comes up by the very rule
#                                         she dug them with (cave-dig.js, cave-dig-field.js), so what everyone gets is what she
#                                         saw. A stroke: { "id", "k": "stream" | "pool" | "fill" | "stone" | "paint", "r", ... }
#                                         (cave-dig.js' header; a "paint" one says "on": what it lays). Change the room's land,
#                                         water or kinds of ground under them and they dig into what is there now: look again
#   "blocks": "moon" | "fire" | "ruin" | "rubble"   WHAT ITS LAID STONE IS MADE OF (since 30 Nov 2026: the user, of the one
#                                         picture on every room's laid stone: "ดู ซ้ำ กัน ไหม"): a set of blocks painted by
#                                         tools/make-cave-blocks.py (its header says each), handed on as it is; cave-ground.js
#                                         lays it on and gives every block of every repeat a tone of its own. moon: the moon
#                                         zone's pale large blocks; fire: the fire zone's dark burnt ones; ruin: old worn
#                                         blocks for the ruins; rubble: rough stones, for small rooms and secret ways. Rooms
#                                         joined at a mouth may wear different sets (keep laid stone off a mouth, as ever).
#                                         Left out: the boss hall's blocks, as before
#
# WHAT IS BAKED (NAME.json's "bin" says where each lies in NAME.bin):
#   mesh     the rock, one mesh (marching cubes of the field, then the steps' faces, then what is carved finer: statues):
#            position, normal, the light baked on it (rgb: the lamps, with their shadows, and the dark's own light, less in
#            corners; a: a step's or a carved thing's own tone, 128 none; on other laid stone in an overgrown room: how
#            much moss, from 128, none, to 255),
#            info (r: laid stone or rock: a ramp across the laid stone's edge, 128 at the edge itself, 255 well inside the
#            stone, 0 from 0.4 m outside it; g: how open to the room; b: on a step, from its back, 0, to its edge, 255; on
#            a carved thing: how much moss; a: 255 a step, 128 carved stone (worn, no joints), 0 the rest)
#   floor    the floor map with SPANS (cave-level.js' header): every column's stretches of air a metre high or more, their
#            floors and roofs, "layers" of them; and, in a room with water, the water's surface over each span ("water":
#            cm; -32768: none): what she wades and swims in. What lies on each span: "kinds" lists the kinds of ground
#            this room has (name, picture, tile: metres a repeat, tint, ragged, grows, mean: its picture's own mean
#            colour, and "at": which byte holds how much of it lies there: 0..2 "paint"'s r, g, b; 3..6 "paint2"'s r, g,
#            b, a, written only when a room has more than three kinds); "paint"'s a is 150 on laid stone; "step" (a byte a span, into "steps") is what is underfoot
#            there, for her steps
#   water    the water as one mesh (cave-water.js draws it): its surface (every water that meets at one height is one
#            sheet, cut to its shore per pixel by its depth), then the falls, then the foam at their feet ("parts"):
#            position, info (the surface: depth under it in m, under 0 past the shore; the flow's x and z in m/s; its
#            bed's slope, m per m, for the foam along the shore: eased to a beach's where the water is narrow, so a
#            brook's foam stays a thin lip. A fall: how wide it is there (under 0: one of a curtain), the way it runs, its
#            whole length. A foot: 1, its middle's x and z, how far out it reaches), uv (a fall: across, 0..1, or in a
#            curtain metres round its middle; metres fallen; a foot: angle, how far out), the light baked on it
#   grass    the grass as tufts (cave-grass.js draws them): each one's foot on the rock (root), its own dice (rnd: turn,
#            how tall / 2, phase, tint), how the ground slopes there in x and in z (lie), the light baked on it (light).
#            Its colour and how tall it stands at its patch's edge are NOT baked: cave-grass.js reads the ground itself at
#            every tuft's foot (the very paint and pictures cave-ground.js draws), as the meadow's grass reads its ground
#   volume   the light in the air, 1 m cells (cave-light.js: on her and on plants)
# and NAME.json says the room's "land", its "water" and its "mouths" (each with the "stream" that ends in it, if one does),
# and its "falls" (lip, foot, width: for what is heard and thrown up there, later).
#
# TO ADD TO THE LAND: a new word for a room's land is a line in LANDS; a new piece is a function in TERRAIN (it reads the
# ground with ground_at and lays or takes rock with put_rock / take_rock), a line in this header, and what it promises in
# tools/check-cave-level.mjs (PIECES). TO ADD TO THE WATER: a new kind of water is a line in cave-water.js' WATERS; a new
# waterway is a function in BEDS (if it digs) and in WATERWAYS (it lays its surface with lay), and its promise in PIECES.
# TO ADD TO THE GROUND: a new kind is a line in GROUNDS and its picture in assets/ground/ (painted by tools/make-cave-paint.py
# or tools/make-forest-paint.py: a new look there); a new word for a room's ground is a function in RULES (it reads a
# span's FACTS: the light on it, its tilt, how near a face's foot, how near water). cave-ground.js draws whatever kinds a
# room has: nothing to add there. TO ADD TO WHAT GROWS: a ground that grows grass says so in GROUNDS ("grows": how thick);
# a new look of grass is a line in cave-grass.js' GRASSES; anything else scattered over the floors by rule (ferns, stones,
# mushrooms: the kit's next pieces) is laid with scatter(), as the grass is.

import json, math, os, sys
import numpy as np
from scipy import ndimage as ndi, sparse
from skimage import measure
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
NAME = sys.argv[1] if len(sys.argv) > 1 else 'test'
SRC = os.path.join(HERE, 'cave-rooms')
D = json.load(open(os.path.join(SRC, NAME + '.json'), encoding='utf-8'))

CELL = float(D.get('cell', 0.4))
X0, Y0, Z0, X1, Y1, Z1 = D['bounds']
NX, NY, NZ = (int(round((b - a) / CELL)) + 1 for a, b in ((X0, X1), (Y0, Y1), (Z0, Z1)))
GX = (X0 + np.arange(NX) * CELL).astype(np.float32)[:, None, None]
GY = (Y0 + np.arange(NY) * CELL).astype(np.float32)[None, :, None]
GZ = (Z0 + np.arange(NZ) * CELL).astype(np.float32)[None, None, :]
ROUGH = float(D.get('rough', 0.45))
SEED = int(D.get('seed', 7))
# ONE LATTICE for the whole underground: every room's grid lies on it, so two rooms that meet at a mouth have their
# points of rock at the very same places there (it passes through LATTICE; the first room's bounds began at -1, -13.6, -1)
LATTICE = (0.2, 0.0, 0.2)
for _n, _v, _a in (('x', X0, LATTICE[0]), ('y', Y0, LATTICE[1]), ('z', Z0, LATTICE[2])):
    _k = (_v - _a) / CELL
    if abs(_k - round(_k)) > 1e-4:
        raise SystemExit(f"the room's bounds begin at {_n} = {_v}, off the underground's lattice (rooms meet point for point only on one lattice): begin at {_a + math.floor(_k) * CELL:.1f} or {_a + math.ceil(_k) * CELL:.1f}")
MARGIN = 2.0                  # m past an open mouth's plane that a room's floor map and light run (the next room's side)
THROAT = 0.8                  # m inside the plane from which the rock is the mouth's own straight throat
MOUTH_LIGHT = np.array([0.06, 0.078, 0.105], np.float32)      # the light on the rock at every open mouth, whichever rooms meet there
LIGHT_SCALE = 4.0
MIN_AIR = 1.0                 # m: a span lower than this is not baked
COLOURS = {'blue': [0.42, 0.74, 1.0], 'warm': [1.0, 0.78, 0.5], 'teal': [0.32, 0.95, 0.84], 'white': [0.85, 0.95, 1.0]}


def log(*a):
    print(*a, flush=True)


# ---------------------------------------------------------------- noise: the same value for the same spot
def fbm(px, py, pz, seed, period, octaves=3):
    out, amp, tot = 0.0, 1.0, 0.0
    for o in range(octaves):
        lat = np.random.default_rng(seed + 101 * o).random((24, 24, 24)).astype(np.float32)
        c = np.stack(np.broadcast_arrays(px / period, py / period, pz / period)).astype(np.float32)
        out = out + amp * (ndi.map_coordinates(lat, c, order=1, mode='grid-wrap') - 0.5) * 2.0
        tot += amp; amp *= 0.5; period *= 0.5
    return (out / tot).astype(np.float32)


def fbm_smooth(px, py, pz, seed, period, octaves=3):
    # the same noise blended smoothly (cubic, not straight lines between its points): no creases on its lattice's planes,
    # which on a ledge's sharp faces (SHARP) read as rungs. fbm itself is left as it was: every room bakes as before
    out, amp, tot = 0.0, 1.0, 0.0
    for o in range(octaves):
        lat = np.random.default_rng(seed + 101 * o).random((24, 24, 24)).astype(np.float32)
        c = np.stack(np.broadcast_arrays(px / period, py / period, pz / period)).astype(np.float32)
        out = out + amp * (ndi.map_coordinates(lat, c, order=3, mode='grid-wrap') - 0.5) * 2.0
        tot += amp; amp *= 0.5; period *= 0.5
    return (out / tot).astype(np.float32)


WOB = ROUGH * fbm(GX, GY, GZ, SEED, 3.2)             # a wall's wander (m)
WOB2 = ROUGH * 0.8 * fbm(GX, GY, GZ, SEED + 50, 2.6)  # a roof's
if D.get('folds'):            # a great hall's walls and roof: broad folds over that, running up the walls (m: how deep; how wide)
    FOLDS = float(D['folds'].get('deep', 4.0)) * fbm(GX, GY * 0.35, GZ, SEED + 90, float(D['folds'].get('wide', 18.0)), 3)
    WOB = WOB + FOLDS; WOB2 = WOB2 + FOLDS            # (the same on both: where wall meets roof they move together)
# the mouths: where the next room joins. Round each the rock is as drawn (no wander), so two rooms baked apart meet
MOUTHS = D.get('mouths', [])
OPEN = []                     # the mouths she walks through into another room ("to")
for m in MOUTHS:
    if not m.get('to'):
        continue
    way = {0: (0, 1), 90: (2, 1), 180: (0, -1), 270: (2, -1)}.get(float(m['toward']) % 360)
    if way is None:
        raise SystemExit(f"the open mouth \"{m['name']}\" faces {m['toward']}: an open mouth faces along an axis (0, 90, 180 or 270)")
    ax, sg = way; lo, hi = (X0, X1) if ax == 0 else (Z0, Z1); here = m['at'][ax]; k = (here - lo) / CELL
    if abs(k - round(k)) > 1e-4:
        raise SystemExit(f"the open mouth \"{m['name']}\": its plane at {'x  z'[ax]} = {here} is between the lattice's: move it to {lo + math.floor(k) * CELL:.1f} or {lo + math.ceil(k) * CELL:.1f}")
    if ((hi - here) if sg > 0 else (here - lo)) < MARGIN - 1e-4:
        raise SystemExit(f"the open mouth \"{m['name']}\": the room's bounds must run {MARGIN} m past it (to {'x  z'[ax]} = {here + sg * MARGIN:.1f} or further): the two rooms' floors and light overlap there")
    beyond = os.path.join(SRC, m['to'] + '.json')
    if os.path.exists(beyond):
        O = json.load(open(beyond, encoding='utf-8'))
        back = [o for o in O.get('mouths', []) if o.get('to') == NAME and max(abs(a - b) for a, b in zip(o['at'], m['at'])) < 1e-4
                and abs(o.get('wide', 3.2) - m.get('wide', 3.2)) < 1e-6 and abs(o.get('high', 3.2) - m.get('high', 3.2)) < 1e-6
                and (float(o['toward']) - float(m['toward'])) % 360 == 180]
        if not back:
            raise SystemExit(f"the mouth \"{m['name']}\" opens to {m['to']}, whose description has no mouth back to {NAME} at the same spot, of the same width and height, facing the other way")
        if float(O.get('cell', 0.4)) != CELL:
            raise SystemExit(f"the mouth \"{m['name']}\" opens to {m['to']}, whose cells are {O.get('cell', 0.4)} m and not {CELL}: two rooms that meet have the same")
        if O.get('look', {}) != D.get('look', {}):        # (it looks otherwise: cave-ground.js eases each room's look into the other's at the mouth)
            m['look'] = O.get('look', {})
    else:
        log(f"  (the mouth \"{m['name']}\" opens to {m['to']}, which is not described yet: nothing to hold it against)")
    m['open'] = True; m['axis'] = ax; m['sign'] = sg
    OPEN.append(m)


def mouth_near(m, X, Y, Z, own, wide, soft):
    # how much a spot is an open mouth's (0..1): 1 from THROAT inside its plane and all past it; inside that, falling to 0
    # `own` m inside the plane, and only round the mouth itself (within `wide` m of its opening, eased out over `soft`)
    past = m['sign'] * ((X if m['axis'] == 0 else Z) - m['at'][m['axis']])
    k = np.clip((past + own) / (own - THROAT), 0, 1); k = k * k * (3 - 2 * k)
    across = np.abs((Z - m['at'][2]) if m['axis'] == 0 else (X - m['at'][0])) - m.get('wide', 3.2) / 2
    updown = np.abs(Y - (m['at'][1] + m.get('high', 3.2) / 2)) - m.get('high', 3.2) / 2
    r = np.clip(1 - (np.maximum(np.maximum(across, updown), 0) - wide) / soft, 0, 1); r = r * r * (3 - 2 * r)
    return np.where(past >= 0, 1.0, k * r).astype(np.float32)


def at_mouth(P, own):
    # the same at points (n, 3): how much each is at an open mouth's threshold, from `own` m inside it
    k = np.zeros(len(P), np.float32)
    for m in OPEN:
        k = np.maximum(k, mouth_near(m, P[:, 0], P[:, 1], P[:, 2], own, 1.0, 2.5))
    return k


for m in MOUTHS:
    mx, my, mz = m['at']; w, h = m.get('wide', 3.2), m.get('high', 3.2)
    t = np.clip((np.sqrt((GX - mx) ** 2 + (GY - (my + h / 2)) ** 2 + (GZ - mz) ** 2) - max(w, h) / 2 - 0.4) / 2.2, 0, 1)
    t = (t * t * (3 - 2 * t)).astype(np.float32)
    WOB *= t; WOB2 *= t
# the underground's own land: its roll at every column, the same whichever room is baked (two rooms meet on one ground)
WORLD_SEED = 1128
X2, Z2 = GX[:, 0, :], GZ[:, 0, :]                                             # the columns, seen from above: (NX, 1), (1, NZ)
RELN = np.clip(1.6 * fbm(GX, GY[:, :1, :] * 0, GZ, WORLD_SEED, 6.0), -1, 1)   # the roll, -1..1: (NX, 1, NZ)
EDGE = np.clip(1.7 * fbm(GX, GY[:, :1, :] * 0, GZ, WORLD_SEED + 7, 2.6), -1, 1)[:, 0, :]      # how a ledge's edge breaks: (NX, NZ)
LANDS = {                     # a room's land by a word (add one here and every room may ask for it)
    'flat':    {'relief': 0.0,  'skirt': 0.0,  'skirt_wide': 1.0},
    'rolling': {'relief': 0.14, 'skirt': 0.45, 'skirt_wide': 2.4},           # the caves' own: floors that roll a little and rise into the walls' feet
    'rough':   {'relief': 0.30, 'skirt': 0.80, 'skirt_wide': 3.0},
    'meadow':  {'relief': 0.10, 'skirt': 3.2,  'skirt_wide': 10.0, 'hills': 2.6, 'hills_wide': 24.0},      # a great hall's: broad low hills (hills: how high, m; hills_wide: how far from one to the next), level by its water, the ground climbing far up into the walls' feet
}
HILLS = {}


def hills_of(wide):
    # broad hills over the columns, 0 (the drawn floor) .. 1 (a hill's top), by the place in the underground; level
    # wherever a waterway is drawn (a stream winds between them, a pool lies in a flat), rising again a way off
    if wide not in HILLS:
        h = np.clip(0.5 + 1.25 * fbm(GX, GY[:, :1, :] * 0, GZ, WORLD_SEED + 21, wide, 2), 0, 1)
        h = h * h * (3 - 2 * h)
        for piece in D.get('waterways', []):
            (kind, w), = piece.items()
            if 'path' in w:
                d = np.minimum.reduce([np.where(own, dd, BIG) for a, b, dd, f, own in way_parts(w['path'], GX, GZ)]) - float(np.max(w.get('wide', 1.6))) / 2
            else:
                d = np.hypot(GX - w['at'][0], GZ - w['at'][1]) - w.get('flat', 5.0)
            t = np.clip((d - 0.8) / (0.42 * wide), 0, 1)
            h = h * (t * t * (3 - 2 * t))
        HILLS[wide] = h.astype(np.float32)
    return HILLS[wide]
GROUNDS = {                   # what may lie on a natural floor, in the order it is laid (a later one lies over an earlier). Add one
    # here, with its picture, and every room may ask for it. picture: in assets/ground/; tile: metres a repeat; tint: its
    # colour under the cave's light (a word: the room's look of that name); grey: the picture is read for its light and
    # dark only (divided by this, its mean); norm: read in its own colour, divided by this (its mean light), so its tint
    # alone says how light it lies; ragged: how far its edge follows the stone under it; step: what her steps sound like
    # on it (step-sounds.js' grounds); grows: how thick grass stands on it (0..1; left out: none); clumps: painted by hand,
    # this share of it is left in clumps to what lay there before (a meadow's grass coming up in a way, as the hill
    # village's ways have it)
    # (no gravel: the kind and its picture, cave-gravel-paint.webp, were taken out of the game on 29 Nov 2026. The user, of
    # the picture: "ไม่เข้ากับ Design ... เอาออกจากเกมส์ไปเลย ไม่สวยไม่ใช้แล้ว". Where a rule laid it the rock is bare now. Don't
    # bring it back unasked)
    'paving': dict(picture='cave-walk-paint.webp',   tile=4.0,  tint='built', norm=0.4004, ragged=0.35, step='earth', clumps=0.12),      # (the ways: the hill village's ways' plain earth in the colours of the rock the user sent, tools/make-path-paint.py cave; its edge broken by the grass beside it as theirs is, clumps of it coming up in it. cave-ground.js' WALK, the tops of laid stone, the same: keep the two alike)
    'leaves': dict(picture='forest-damp-paint.webp', tile=3.6,  tint=[1.0, 1.0, 1.0],      ragged=0.35, step='grass'),      # (fallen leaves: only where trees stand; no rule lays them yet, paint them by hand)
    'moss':   dict(picture='cave-rockmoss-paint.webp', tile=3.6, tint=[1.0, 1.0, 1.0],     ragged=0.35, step='grass'),      # (moss on rock: no leaves on it)
    'turf':   dict(picture='cave-turf-paint.webp',   tile=3.6,  tint=[0.86, 0.9, 0.86],    ragged=0.35, step='grass', grows=1.0),
    'lawn':   dict(picture='cave-lawn-paint.webp',   tile=4.2,  tint=[1.0, 1.0, 1.0],      ragged=0.35, step='grass', grows=1.0),      # (a great hall's meadow: turf with no bare soil; grass grows from it)
    'earth':  dict(picture='cave-earth-paint.webp',  tile=3.2,  tint=[1.0, 1.0, 1.0],      ragged=0.3,  step='earth'),
    'sand':   dict(picture='cave-sand-paint.webp',   tile=3.2,  tint=[0.94, 0.95, 1.0],    ragged=0.2,  step='sand'),
}
BIG = 1e3


# ---------------------------------------------------------------- the pieces: each a distance, < 0 inside it
def way_parts(path, X, Z, round_ends=True):
    # a line's stretches, seen from above, at spots (X, Z): for each stretch (a, b, d, f, own): how far off the spot is, the
    # line's height there, and whether the spot is that stretch's own (no nearer the stretch before or after: so where a
    # level stretch meets a slope neither lies over the other, and a line may wind over itself). round_ends: the line's two
    # ends reach half its width on (a tunnel's); without it they are cut square (a way of stone's)
    segs = []
    for a, b in zip(path[:-1], path[1:]):
        dx, dz = b[0] - a[0], b[2] - a[2]
        raw = ((X - a[0]) * dx + (Z - a[2]) * dz) / max(dx * dx + dz * dz, 1e-6)
        t = np.clip(raw, 0, 1)
        segs.append((a, b, np.hypot(X - (a[0] + t * dx), Z - (a[2] + t * dz)), a[1] + t * (b[1] - a[1]), raw))
    out = []
    for i, (a, b, d, f, raw) in enumerate(segs):
        own = np.ones(np.shape(d), bool)
        if i > 0:
            own &= d <= segs[i - 1][2] + 1e-4
        elif not round_ends:
            own &= raw >= 0
        if i + 1 < len(segs):
            own &= d <= segs[i + 1][2] + 1e-4
        elif not round_ends:
            own &= raw <= 1
        out.append((a, b, d, f, own))
    return out


def sloped(a, b):
    return abs(b[1] - a[1]) > 0.04 * math.hypot(b[0] - a[0], b[2] - a[2])


def helix_path(h):
    cx, cz = h['at']; r = h['r']; (a0, ya), (a1, yb) = h['from'], h['to']
    n = max(2, int(abs(a1 - a0) / 6) + 1)
    return [[cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / (n - 1))), ya + (yb - ya) * i / (n - 1),
             cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / (n - 1)))] for i in range(n)]


# ---------------------------------------------------------------- the land by rule: every natural floor's own lie
def held(path, wide, soft=1.6, round_ends=True):
    # 0 on a line's own floor (within half its width, at about its height), 1 away from it: the land is held level there
    out = np.ones((NX, NY, NZ), np.float32)
    for a, b, d, f, own in way_parts(path, GX, GZ, round_ends):
        t = np.clip((np.where(own, d, BIG) - wide / 2 - 0.2) / soft, 0, 1)
        v = np.clip((np.abs(GY - f) - 1.5) / 1.5, 0, 1)                   # (only the storey it is on)
        out = np.minimum(out, np.maximum(t * t * (3 - 2 * t), v))
    return out


EASE = np.ones((NX, NY, NZ), np.float32)
for piece in D.get('stone', []):
    (kind, s), = piece.items()
    if kind == 'way':
        EASE = np.minimum(EASE, held(s['path'] if 'path' in s else helix_path(s['helix']), s['wide'], round_ends=False))
for piece in D.get('paint', []):
    (kind, s), = piece.items()
    if 'path' in s:
        EASE = np.minimum(EASE, 0.35 + 0.65 * held(s['path'], s['wide']))  # (a trodden way: flatter, not flat)
for m in MOUTHS:
    t = np.clip((np.hypot(GX - m['at'][0], GZ - m['at'][2]) - m.get('wide', 3.2) / 2) / 2.5, 0, 1)
    EASE = np.minimum(EASE, np.maximum(t * t * (3 - 2 * t), np.clip((np.abs(GY - m['at'][1]) - 1.5) / 1.5, 0, 1)))


def land_of(s):
    v = s.get('land', D.get('land', 'rolling'))
    v = {'kind': v} if isinstance(v, str) else dict(v)
    kind = v.pop('kind', 'rolling')
    if kind not in LANDS:
        raise SystemExit(f'no such land: {kind} (LANDS has: {", ".join(LANDS)})')
    return {**LANDS[kind], **v}


def ground(s, inside, wide=None):
    # how far over its drawn floor a piece's ground lies: the land's roll, and its rise toward the walls (inside: how far
    # from them a column is), held level where the land is held
    L = land_of(s)
    w = L['skirt_wide'] if wide is None else min(L['skirt_wide'], wide)
    g = (L['relief'] * RELN + L['skirt'] * np.clip(1 - inside / max(w, 1e-3), 0, 1) ** 2) * EASE
    if L.get('hills'):
        g = g + L['hills'] * hills_of(float(L.get('hills_wide', 24.0))) * EASE
    return g


def hall_sd(s):
    cx, cz = s['at']; rx, rz = s['r']; t = math.radians(s.get('turn', 0))
    dx, dz = GX - cx, GZ - cz
    u, v = dx * math.cos(t) + dz * math.sin(t), -dx * math.sin(t) + dz * math.cos(t)
    e = np.sqrt((u / rx) ** 2 + (v / rz) ** 2)
    fl, top = s['floor'], s['roof']; walls = s.get('walls', 0.4 * (top - fl))
    roof = fl + walls + (top - fl - walls) * np.sqrt(np.clip(1 - e * e, 0, 1))
    wall, over = (e - 1) * min(rx, rz) + WOB, GY - roof + WOB2
    if D.get('folds'):
        # (a great hall: its wall eased into its roof over a couple of metres. A dome stands upright where it meets the
        # wall, so the two faces lie along one another there, each with its own wander: taken sharply, whichever was
        # outermost changed from cell to cell and the rock stood in a row of fins along the join, seen on a bright
        # green wall: the user's phone, 29 Nov 2026: "ทำไมเป็นรอยแบบนี้". Other rooms: as they were, to the byte)
        both = 0.5 * (wall + over + np.sqrt((wall - over) ** 2 + 2.4 ** 2))
    else:
        both = np.maximum(wall, over)
    return np.maximum(both, fl + ground(s, (1 - e) * min(rx, rz)) - GY)


def tunnel_sd(s):
    out = None
    for a, b, d, f, own in way_parts(s['path'], GX, GZ):
        d = np.where(own, d, 1e3)
        roof = f + s['high'] * (1 - 0.3 * np.clip(d / (s['wide'] / 2), 0, 1) ** 2)
        sd = np.maximum(np.maximum(d - s['wide'] / 2 + WOB * 0.6, f + ground(s, s['wide'] / 2 - d, s['wide'] * 0.3) - GY), GY - roof + WOB2 * 0.5)
        out = sd if out is None else np.minimum(out, sd)
    return out


def shaft_sd(s):
    cx, cz = s['at']; d = np.hypot(GX - cx, GZ - cz)
    if 'wander' in s:                                 # (how much of the rock's wander its walls and its top take: an opening cut in a roof, smooth)
        k = float(s['wander'])
        return np.maximum(np.maximum(d - s['r'] + WOB * k, s['floor'] + ground(s, s['r'] - d) - GY), GY - s['roof'] + WOB2 * k)
    return np.maximum(np.maximum(d - s['r'] + WOB, s['floor'] + ground(s, s['r'] - d) - GY), GY - s['roof'] + WOB2)


def picture_on_grid(file, at, size):
    # a drawn picture laid on the room's columns (0..1; outside it: 0)
    im = np.asarray(Image.open(os.path.join(SRC, file)).convert('L'), np.float32) / 255.0
    u = (GX[:, 0, 0] - at[0]) / size[0] * im.shape[1] - 0.5
    v = (GZ[0, 0, :] - at[1]) / size[1] * im.shape[0] - 0.5
    uu, vv = np.meshgrid(u, v, indexing='ij')
    return ndi.map_coordinates(im, [vv, uu], order=1, mode='constant', cval=0.0)


def picture_sd(s):
    at, size = s['at'], s['size']
    plan = picture_on_grid(s['plan'], at, size) > 0.5
    lat = (ndi.distance_transform_edt(~plan) - ndi.distance_transform_edt(plan)).astype(np.float32) * CELL
    lo, hi = s.get('low', 0.0), s.get('high', 1.0)
    height = lambda v: (np.float32(v) if not isinstance(v, str) else lo + (hi - lo) * picture_on_grid(v, at, size))
    fl, roof = height(s['floor']), height(s['roof'])
    fl = fl[:, None, :] if isinstance(fl, np.ndarray) and fl.ndim == 2 else fl + ground(s, -lat[:, None, :])       # (a drawn floor lies as drawn)
    roof = roof[:, None, :] if isinstance(roof, np.ndarray) and roof.ndim == 2 else roof
    return np.maximum(np.maximum(lat[:, None, :] + WOB * 0.5, fl - GY), GY - roof + WOB2 * 0.5)


AIR = {'hall': hall_sd, 'tunnel': tunnel_sd, 'shaft': shaft_sd, 'picture': picture_sd}

# ---------------------------------------------------------------- the rock, everywhere (> 0 in rock), and where it is built
log(f'{NAME}: {NX} x {NY} x {NZ} cells of {CELL} m')
F = np.full((NX, NY, NZ), 50.0, np.float32)
OWNER = np.full((NX, NY, NZ), -1, np.int16)          # which air piece a cell is deepest in (-1: none's): a piece's own "ground" goes by it
for n, piece in enumerate(D['air']):
    (kind, s), = piece.items()
    sd = AIR[kind](s)
    OWNER[sd < np.minimum(F, 0)] = n
    F = np.minimum(F, sd)


# ---------------------------------------------------------------- the land by hand: pieces laid on a storey's ground as it is
def ground_at(floor, down=1.2, up=1.2):
    # the ground of the storey drawn at `floor`: at every column the height where rock meets the air over it (the highest
    # within reach of the drawn floor; nan: none there)
    lo = max(0, int(math.floor((floor - down - Y0) / CELL))); hi = min(NY - 2, int(math.ceil((floor + up - Y0) / CELL)))
    G = np.full((NX, NZ), np.nan, np.float32)
    for l in range(lo, hi + 1):
        a, b = F[:, l, :], F[:, l + 1, :]
        G = np.where((a > 0) & (b <= 0), Y0 + (l + a / np.maximum(a - b, 1e-6)) * CELL, G)
    return G


def put_rock(h, floor, side=None, under=2.0):
    # rock laid up to the heights h (over the columns; -BIG: none) on the storey at `floor`, and `under` below it (so it
    # stands on what is there); side: how far inside the piece's own edge every point is (m), for a piece with a face
    global F
    body = np.minimum(h[:, None, :] - GY, GY - (floor - under))
    F = np.maximum(F, body if side is None else np.minimum(body, side))


def take_rock(h, floor, where):
    # the ground dug down to the heights h where `where` (the storey's own ground only)
    global F
    F = np.minimum(F, np.where(where[:, None, :] & (GY < floor + 1.0), h[:, None, :] - GY, BIG))


def bell(s):
    # a round or long patch seen from above: 1 at its middle, 0 at its rim, level at both
    cx, cz = s['at']; r = s['r']; rx, rz = r if isinstance(r, list) else (r, r)
    e = np.hypot((X2 - cx) / rx, (Z2 - cz) / rz)
    return np.cos(np.clip(e, 0, 1) * math.pi) * 0.5 + 0.5, e < 1


def reach_of(s):
    # how far under and over a storey's drawn floor a piece looks for its ground ("reach": [down, up]; on hills: further up)
    return s.get('reach', [1.2, 1.2])


def mound(s):
    G = ground_at(s['floor'], *reach_of(s)); b, on = bell(s); on &= ~np.isnan(G)
    put_rock(np.where(on, G + s['high'] * b, -BIG), s['floor'])


def hollow(s):
    G = ground_at(s['floor'], *reach_of(s)); b, on = bell(s); on &= ~np.isnan(G)
    take_rock(np.where(on, G - s['deep'] * b, BIG), s['floor'], on)


def slope(s):
    G = ground_at(s['floor'], up=max(p[1] for p in s['path']) - s['floor'] + 0.8)
    h = np.full((NX, NZ), -BIG, np.float32)
    for a, b, d, f, own in way_parts(s['path'], X2, Z2):
        h = np.maximum(h, np.where(own, f - s.get('fall', 1.3) * np.maximum(0, d - s['wide'] / 2), -BIG))
    put_rock(np.where(~np.isnan(G) & (h > G + 0.02), h, -BIG), s['floor'])


def inside_of(s):
    # how far inside a drawn edge every column is (m; under 0: outside): an "outline" of points, or a "plan" picture (white inside)
    if 'outline' in s:
        ss = 4
        im = Image.new('L', (NX * ss, NZ * ss), 0)
        ImageDraw.Draw(im).polygon([(((x - X0) / CELL + 0.5) * ss, ((z - Z0) / CELL + 0.5) * ss) for x, z in s['outline']], fill=255)
        m = np.asarray(im).T > 127
        d = (ndi.distance_transform_edt(m) - ndi.distance_transform_edt(~m)) / ss * CELL
        return d[ss // 2::ss, ss // 2::ss].astype(np.float32)
    m = picture_on_grid(s['plan'], s['at'], s['size']) > 0.5
    return ((ndi.distance_transform_edt(m) - ndi.distance_transform_edt(~m)) * CELL).astype(np.float32)


def ledge(s):
    top = s['top'] + 0.5 * land_of(s)['relief'] * RELN[:, 0, :]
    # its face: the drawn edge broken along itself, wandering as the walls do, leaning back a little toward its top
    side = (inside_of(s) + s.get('broken', 0.5) * EDGE)[:, None, :] + s.get('wander', 0.6) * WOB - s.get('lean', 0.12) * np.maximum(GY - s['floor'], 0)
    put_rock(top, s['floor'], side=side, under=s.get('under', 2.0))


LUMP = []


def boulder(s):
    global F
    if not LUMP:
        LUMP.append(fbm(GX, GY, GZ, WORLD_SEED + 3, 1.9))
    cx, cz = s['at']; r = s['r']; rx, ry, rz = r if isinstance(r, list) else (r, r, r)
    G = ground_at(s['floor'], *reach_of(s))
    g = G[int(round((cx - X0) / CELL)), int(round((cz - Z0) / CELL))]
    cy = (s['floor'] if np.isnan(g) else float(g)) + ry * (1 - 2 * s.get('sunk', 0.3))
    e = np.sqrt(((GX - cx) / rx) ** 2 + ((GY - cy) / ry) ** 2 + ((GZ - cz) / rz) ** 2)
    F = np.maximum(F, -((e - 1) + s.get('lumpy', 0.35) * LUMP[0]) * min(rx, ry, rz))


def standing(s):
    # a standing stone: tall, a little thinner toward its top, leaning as it likes, its top round; its foot in the ground
    global F
    if not LUMP:
        LUMP.append(fbm(GX, GY, GZ, WORLD_SEED + 3, 1.9))
    cx, cz = s['at']; r = s.get('r', 0.45); rx, rz = r if isinstance(r, list) else (r * 1.3, r)
    high = float(s.get('high', 2.2)); lx, lz = s.get('lean', [0, 0]); taper = float(s.get('taper', 0.3)); tn = math.radians(s.get('turn', 0))
    G = ground_at(s['floor'], 1.5, float(s.get('up', 7.0)))
    g = G[int(round((cx - X0) / CELL)), int(round((cz - Z0) / CELL))]
    base = (s['floor'] if np.isnan(g) else float(g)) - 0.6; H = high + 0.6
    m = max(rx, rz) + abs(lx) * H + abs(lz) * H + 1.0                     # (only the grid round it is touched)
    i0, i1 = max(0, int((cx - m - X0) / CELL)), min(NX, int((cx + m - X0) / CELL) + 2)
    j0, j1 = max(0, int((cz - m - Z0) / CELL)), min(NZ, int((cz + m - Z0) / CELL) + 2)
    l0, l1 = max(0, int((base - 0.5 - Y0) / CELL)), min(NY, int((base + H + 1.0 - Y0) / CELL) + 2)
    y = GY[:, l0:l1, :] - base
    dx = GX[i0:i1] - (cx + lx * y); dz = GZ[:, :, j0:j1] - (cz + lz * y)
    u, v = dx * math.cos(tn) + dz * math.sin(tn), -dx * math.sin(tn) + dz * math.cos(tn)
    k = 1 - taper * np.clip(y / H, 0, 1); small = min(rx, rz)
    cap = np.clip((y - (H - small)) / small, 0, None)                     # (its top: half a ball's rise)
    e = np.sqrt((u / (rx * k)) ** 2 + (v / (rz * k)) ** 2 + cap ** 2)
    sd = np.maximum((e - 1) * small * k + s.get('lumpy', 0.22) * LUMP[0][i0:i1, l0:l1, j0:j1] * small, -y)
    F[i0:i1, l0:l1, j0:j1] = np.maximum(F[i0:i1, l0:l1, j0:j1], -sd)


def ledge_sd(s, X, Y, Z):
    # A RIB AS A LEDGE OF LAYERED ROCK ("shape": "ledge"; since 29 Nov 2026). The round rib reads as a pipe, a sausage, a
    # pillow (the user, of the green hall's shelf, its stream pouring out of the tube's end: "รูปทรงหินที่ยื่นออกมาดูตลกมาก";
    # of the ways offered she chose rock in layers, flat on top, its underside stepping back into the wall it comes out of,
    # thick there and thin at its lip). "path": the line of its TOP, flat across (a stream may run along it in a bed of its
    # own; grass grows on it as on any floor); "r": how far it reaches either side of that line (its two ends cut square,
    # their corners rounded, not round as a pipe's); "thick": how far down its rock goes there (m: thick where it leaves a
    # wall, thin at a lip). Its rock lies in layers about "layer" m thick along its top, no two alike ("vary": by how much;
    # level under a level shelf, dipping with an arch: level layers on a slope were a staircase in the air), the face leaning back "step" m a layer
    # going down, each layer's edge broken along itself on its own ("broken", m; "grain": how far apart its bends, m: so
    # from below it is slabs stacked, not rings), some a little out or back of the rest ("jut", m); a layer's lower edge is eased back into the one under it.
    # Its underside lies on a layer's plane, so where it thins along its line it steps up a layer at a time ("steps": false:
    # smoothly, as "thick" says). "lumpy": the face's own small roughness. On it the mesh keeps its own normals, the layers' edges sharp (SHARP, below).
    # -> how far outside it spots are (m)
    path = np.array(s['path'], np.float32); n = len(path)
    per = lambda v: np.array(v if isinstance(v, list) else [v] * n, np.float32)
    rr = per(s['r']); th = per(s.get('thick', [2.0 * float(v) for v in rr]))
    t = np.arange(n, dtype=np.float32); fine = np.linspace(0, n - 1, (n - 1) * 4 + 1)
    ends = path[[0, -1]].copy()
    path = np.stack([np.interp(fine, t, ndi.gaussian_filter1d(path[:, a], 0.6, mode='nearest')) for a in range(3)], 1)      # (its corners eased,
    path[[0, -1]] = ends                                                                                                     # its ends where drawn: a lip a fall pours off)
    rr, th = np.interp(fine, t, rr), np.interp(fine, t, th)
    LH, VARY, STEP = float(s.get('layer', 1.4)), float(s.get('vary', 0.35)), float(s.get('step', 0.7))
    BROKEN, GRAIN, JUT, LUMPY = float(s.get('broken', 0.6)), float(s.get('grain', 3.6)), float(s.get('jut', 0.35)), 0.25 * float(s.get('lumpy', 0.4))
    salt = int(s.get('seed', 0)) + 7 * n
    dice = lambda i: (np.sin(np.asarray(i, np.float64) * 12.9898 + salt * 0.731) * 43758.5453) % 1.0
    # the layers: how deep under its top each one's upper plane lies (the same all along it), each layer its own thickness
    depths, k = [0.0], 0
    while depths[-1] < float(th.max()) + 2 * LH:
        depths.append(depths[-1] + LH * (1 + VARY * (2 * float(dice(k)) - 1))); k += 1
    depths = np.array(depths, np.float64)
    low = float((path[:, 1] - th).min()) - 2 * LH
    grid = X is GX
    if grid:                                          # (only the grid round it is worked out)
        m = float(rr.max()) + BROKEN + JUT + 2.0
        i0, i1 = max(0, int((path[:, 0].min() - m - X0) / CELL)), min(NX, int((path[:, 0].max() + m - X0) / CELL) + 2)
        j0, j1 = max(0, int((path[:, 2].min() - m - Z0) / CELL)), min(NZ, int((path[:, 2].max() + m - Z0) / CELL) + 2)
        l0, l1 = max(0, int((low - Y0) / CELL)), min(NY, int((path[:, 1].max() + 2.0 - Y0) / CELL) + 2)
        X, Y, Z = GX[i0:i1], GY[:, l0:l1], GZ[:, :, j0:j1]
    # seen from above: how far outside its reach each column is, and its top and depth there (the nearest stretch's)
    side = top = deep = None
    last = len(path) - 2
    for k in range(last + 1):
        a, b = path[k], path[k + 1]; dx, dz = float(b[0] - a[0]), float(b[2] - a[2]); L = max(math.hypot(dx, dz), 1e-3)
        raw = ((X - a[0]) * dx + (Z - a[2]) * dz) / (L * L); u = np.clip(raw, 0, 1)
        r = rr[k] + u * (rr[k + 1] - rr[k])
        d = np.hypot(X - (a[0] + u * dx), Z - (a[2] + u * dz)) - r
        over = np.maximum(-raw * L if k == 0 else -BIG, (raw - 1) * L if k == last else -BIG)
        if k == 0 or k == last:                       # (an end cut square, its corners rounded)
            lat = np.abs((X - a[0]) * dz - (Z - a[2]) * dx) / L
            rc = np.minimum(0.9, 0.3 * r)
            q1, q2 = lat - r + rc, over + rc
            d = np.where(over > 0, np.hypot(np.maximum(q1, 0), np.maximum(q2, 0)) + np.minimum(np.maximum(q1, q2), 0) - rc, d)
        tp, dp = a[1] + u * (b[1] - a[1]), th[k] + u * (th[k + 1] - th[k])
        if side is None:
            side, top, deep = d, tp, dp
        else:
            near = d < side
            side, top, deep = np.where(near, d, side), np.where(near, tp, top), np.where(near, dp, deep)
    # its layers lie along its top (a ledge's level, an arch's dipping with it: no stairs down a slope): over each spot the
    # plane above it, eased at its layer's foot (a soft ceiling), so a layer's lower edge slopes back to the face of the
    # one under it; each layer's own dice for its jut, its own broken edge
    def layer_of(dp):
        i = np.clip(np.searchsorted(depths, dp, side='right') - 1, 0, len(depths) - 2)      # depths[i] <= dp < depths[i + 1]
        hi, lo = depths[i], depths[i + 1]
        return i, hi, lo, np.clip((lo - dp) / (lo - hi), 0, 1)                             # (1 at its top, 0 at its foot)
    i, hi, lo, f = layer_of(np.asarray(top - Y, np.float64))
    e = np.clip(f / 0.22, 0, 1); e = e * e * (3 - 2 * e)
    above = (lo + (hi - lo) * e).astype(np.float32)                                         # (how deep the plane over it lies)
    own = lambda v: (v(i + 1) + (v(i) - v(i + 1)) * e).astype(np.float32)                  # (a layer's value, eased into the one under it)
    jut = JUT * (2 * own(dice) - 1)
    edge = BROKEN * fbm_smooth(X, own(lambda j: np.asarray(j, np.float64) * 7.3 + 0.37 * salt), Z, WORLD_SEED + 61 + salt, GRAIN, 3)
    back = side + STEP * np.maximum(above, 0) / LH + jut - edge
    # its underside on a layer's plane: stepping up a layer at a time where it thins along its line ("steps": false: as
    # "thick" says, smoothly: an arch, whose risers seen from under it are the rungs of a ladder)
    if s.get('steps', True):
        i2, hi2, lo2, f2 = layer_of(np.asarray(deep, np.float64))
        w = np.clip((1 - f2 - 0.3) / 0.4, 0, 1); w = w * w * (3 - 2 * w)
        under = (top - (hi2 + (lo2 - hi2) * w)).astype(np.float32)
    else:
        under = (top - deep).astype(np.float32)
    out = np.maximum(np.maximum(back, Y - top), under - Y)
    out = out + LUMPY * fbm_smooth(X, Y, Z, WORLD_SEED + 67 + salt, 1.1, 2)
    if grid:
        full = np.full((NX, NY, NZ), BIG, np.float32)
        full[i0:i1, l0:l1, j0:j1] = out
        return full
    return out.astype(np.float32)


def rib_sd(s, X, Y, Z):
    # rock along a line through the air (an arch, a shelf, a root of the cave): round, as thick at each of the line's
    # points as "r" says there, lumpy -> how far outside it spots are (m). "shape": "ledge": in layers instead (ledge_sd)
    if s.get('shape') == 'ledge':
        return ledge_sd(s, X, Y, Z)
    path = np.array(s['path'], np.float32); r = s['r']; rr = np.array(r if isinstance(r, list) else [r] * len(path), np.float32)
    t = np.arange(len(path), dtype=np.float32); fine = np.linspace(0, len(path) - 1, (len(path) - 1) * 4 + 1)
    path = np.stack([np.interp(fine, t, ndi.gaussian_filter1d(path[:, a], 0.6, mode='nearest')) for a in range(3)], 1); rr = np.interp(fine, t, rr)      # (its corners eased)
    out = None
    for a, b, ra, rb in zip(path[:-1], path[1:], rr[:-1], rr[1:]):
        ab = b - a
        k = np.clip(((X - a[0]) * ab[0] + (Y - a[1]) * ab[1] + (Z - a[2]) * ab[2]) / max(float(ab @ ab), 1e-6), 0, 1)
        d = np.sqrt((X - a[0] - k * ab[0]) ** 2 + (Y - a[1] - k * ab[1]) ** 2 + (Z - a[2] - k * ab[2]) ** 2) - (ra + (rb - ra) * k)
        out = d if out is None else np.minimum(out, d)
    if X is GX:
        if not LUMP:
            LUMP.append(fbm(GX, GY, GZ, WORLD_SEED + 3, 1.9))
        out = out + s.get('lumpy', 0.5) * LUMP[0] + 0.9 * s.get('lumpy', 0.5) * fbm(GX, GY, GZ, WORLD_SEED + 5, 7.0, 2)
    return out


def rib(s):
    # (laid with the land, before the water's beds are dug: a stream may run along its top, in a bed of its own)
    global F
    F = np.maximum(F, -np.broadcast_to(rib_sd(s, GX, GY, GZ), F.shape))


def heights(s):
    at, size = s['at'], s['size']
    off = s.get('low', 0.0) + (s.get('high', 1.0) - s.get('low', 0.0)) * ndi.gaussian_filter(picture_on_grid(s['picture'], at, size), 0.7)
    G = ground_at(s['floor'])
    on = (X2 >= at[0]) & (X2 <= at[0] + size[0]) & (Z2 >= at[1]) & (Z2 <= at[1] + size[1]) & ~np.isnan(G)
    put_rock(np.where(on & (off > 0.02), G + off, -BIG), s['floor'])
    take_rock(np.where(on & (off < -0.02), G + off, BIG), s['floor'], on & (off < -0.02))


TERRAIN = {'mound': mound, 'hollow': hollow, 'slope': slope, 'ledge': ledge, 'boulder': boulder, 'heights': heights, 'standing': standing, 'rib': rib}
for piece in D.get('terrain', []):
    (kind, s), = piece.items()
    if kind not in TERRAIN:
        raise SystemExit(f'no such terrain: {kind} (TERRAIN has: {", ".join(TERRAIN)})')
    TERRAIN[kind](s)



# ---------------------------------------------------------------- the waterways: their beds (dug now; the water is laid later)
def ground_under(W, reach=4.0):
    # under a water's surface W (over the columns; nan: none): the ground it lies on (the highest within reach under it, or
    # just over it: a bank), and whether a column without such ground is rock at the water's height (a wall it runs into;
    # else it is air: an edge it would run off)
    G = np.full((NX, NZ), np.nan, np.float32)
    for l in range(NY - 1):
        a, b = F[:, l, :], F[:, l + 1, :]
        y = Y0 + (l + a / np.maximum(a - b, 1e-6)) * CELL
        G = np.where((a > 0) & (b <= 0) & (y <= W + 0.5) & (y >= W - reach), y, G)
    li = np.clip(np.round((np.nan_to_num(W, nan=Y0) - Y0) / CELL), 0, NY - 1).astype(int)
    return G, np.take_along_axis(F, li[:, None, :], axis=1)[:, 0, :] > 0


STEEP = 1.0                   # a stream's stretch falling steeper than this (1 in 1) is a fall


def falling(a, b):
    return a[1] - b[1] > max(0.5, STEEP * math.hypot(b[0] - a[0], b[2] - a[2]))


# ---- WORN BY ITS WATER (the header's words). A pool that digs its own basin, a stream whose bed is made as water makes
# one: tools/water_shape.py, the world above's (the hill village's streams, the west fringe's dry beds), laid on this
# room's columns. What a worn water leaves for the rest of the bake: where its sand, its shingle and its stones lie, and
# how high its water stands beside every column (what is wet is darker); the foam at the foot of each rapid
WORN = [s for piece in D.get('waterways', []) for s in piece.values() if s.get('worn')]
for _n, piece in enumerate(D.get('waterways', [])):
    for s in piece.values():
        if s.get('worn'):
            s['_n'] = _n                                  # (its place in "waterways")
SAND = np.zeros((NX, NZ), np.float32)                 # a worn water's sand at each column, 0..1 (its bars, its beach, its slow water's bed)
BARE = np.zeros((NX, NZ), np.float32)                 # its bare rock (a rapid's bed and banks: washed, nothing lies on it)
STONES = np.zeros((NX, NZ), np.float32)               # its stones (bare)
WETLINE = np.full((NX, NZ), np.nan, np.float32)       # how high a worn water stands beside each column (nan: none near)
CHURNS = []                                           # a rapid's foot: (x, y, z, how far its foam reaches)
MADE = {}                                             # each worn stream's line as it was made, by its place in "waterways" (for the checker)
OVER = 0.12                                           # m: a worn stream's water stands this far over its riffles' crests
BAR_RISE = 0.085                                      # a bar's own slope (m a m): a beach's
WET_DARK = 0.3                                        # how much darker wet ground is
STONE_LIGHT = np.array([1.5, 1.08, 1.3], np.float32)  # a worn water's stones, their sides: the room's rock, lighter and greyer (washed; their tops keep the room's light, under their moss)
if WORN:
    sys.path.insert(0, HERE)
    import water_shape as WS
    XX = np.broadcast_to(X2, (NX, NZ)).astype(np.float64); ZZ = np.broadcast_to(Z2, (NX, NZ)).astype(np.float64)
    WLAND = WS.Land(XX, ZZ, CELL)


def worn_of(s):
    return s['worn'] if isinstance(s['worn'], dict) else {}


def river_stone(x, z, r, level):
    # a stone of a worn water: squat, part in the bed (laid after the bed is dug: it stands in it), and bare
    rx, ry, rz = r if isinstance(r, (list, tuple)) else (r * 1.15, r * 0.78, r)
    boulder({'at': [x, z], 'r': [rx, ry, rz], 'floor': level - 0.15, 'reach': [1.7, 1.3], 'sunk': 0.36, 'lumpy': 0.42})
    STONES[:] = np.maximum(STONES, np.clip((1.18 - np.hypot((XX - x) / rx, (ZZ - z) / rz)) / 0.3, 0, 1))


def pool_shape(s):
    # a worn pool's basin at every column: how far inside its shore (m; under 0: outside it), how much that side is its
    # beach (0..1), how deep its water (m). Its shore is an oval gone in and out by the underground's own noise (bays and
    # points); shallows all round, broad on its beach's side, narrow elsewhere; its deep where "deepest" says
    v = worn_of(s); cx, cz = v.get('mid', s['at'])
    r = v.get('r', 4.0); rx, rz = r if isinstance(r, list) else (r, r); rmin = min(rx, rz)
    tn = math.radians(v.get('turn', 0)); seed = int(v.get('seed', 1))
    dx, dz = XX - cx, ZZ - cz
    a, b = dx * math.cos(tn) + dz * math.sin(tn), -dx * math.sin(tn) + dz * math.cos(tn)
    n = fbm_smooth(XX.astype(np.float32), XX.astype(np.float32) * 0, ZZ.astype(np.float32), WORLD_SEED + 131 * seed, 0.85 * max(rx, rz), 2).astype(np.float64)
    e = np.hypot(a / rx, b / rz) / np.clip(1 + float(v.get('lumpy', 0.3)) * 1.5 * n, 0.55, 1.6)
    inside = (1 - e) * rmin
    if 'beach' in v:
        n2 = fbm_smooth(XX.astype(np.float32), XX.astype(np.float32) * 0, ZZ.astype(np.float32), WORLD_SEED + 137 * seed, 3.0, 2).astype(np.float64)
        beach = np.clip(-0.1 + 1.15 * np.cos(np.arctan2(dz, dx) - math.radians(v['beach'])) + 0.3 * n2, 0, 1)
    else:
        beach = np.zeros((NX, NZ))
    shelf = float(v.get('shelf', 2.0)) * (0.2 + 0.8 * beach)
    deep = float(v.get('deep', 1.1)); px, pz = v.get('deepest', [cx, cz])
    bowl = WS.sm(1.0, 0.2, np.hypot((XX - px) / (0.72 * rx), (ZZ - pz) / (0.72 * rz)))
    dep = 0.2 * WS.sm(0, shelf, inside) + (deep - 0.2) * bowl * WS.sm(0.5 * shelf, 0.5 * shelf + 0.9, inside)
    return inside, beach, dep


def worn_pool(s):
    level = float(s['level']); v = worn_of(s)
    inside, beach, dep = pool_shape(s)
    G = ground_at(level, 1.8, 2.2)
    slope = 0.5 - 0.37 * beach                            # its bank: a beach's on that side, a cut bank's elsewhere
    out = np.maximum(-inside, 0)
    C = np.where(inside >= 0, level - dep, level + 0.03 + slope * out + 0.03 * out * out).astype(np.float32)
    on = ~np.isnan(G) & (inside > -6.0)
    cut = on & (C < G - 0.01) & (G < level + 2.2)
    take_rock(np.where(cut, C, BIG), level + 1.4, cut)
    low = on & (inside < 0) & (inside > -1.6) & (C > G + 0.01)             # (land lower than its water beside it: a low bank holds it)
    put_rock(np.where(low, C, -BIG), level)
    for x, z, r in v.get('stones', []):
        river_stone(x, z, r, level)
    # its own ground: sand on its beach and under its shallows (the rest of its shore is the room's own, down to the water)
    bk = WS.sm(0.3, 0.6, beach); high = slope * out
    sand = np.where(inside >= 0, WS.sm(1.0, 0.45, dep), bk * WS.sm(0.37, 0.2, high))
    near = inside > -5.0
    SAND[:] = np.maximum(SAND, np.where(near, sand, 0))
    WETLINE[:] = np.where(near, np.fmax(WETLINE, level), WETLINE)
    s['_inside'] = inside


for piece in D.get('waterways', []):
    (kind, s), = piece.items()
    if kind == 'pool' and s.get('worn'):
        worn_pool(s)


def worn_line(s):
    # a worn stream's line and what its water has made of it, kept on the piece (its bed is dug from it, its water laid on
    # it): the drawn line rounded and wandering (WS.bed_line), riffles and pools along it (WS.profile), and the cave's
    # own: the width drawn kept at a hold; a RAPID wherever the drawn line slopes
    if '_made' in s:
        return s['_made']
    v = worn_of(s); path = s['path']
    for a, b in zip(path[:-1], path[1:]):
        if falling(a, b):
            raise SystemExit(f'a worn stream may not fall ({a} to {b} is steeper than 1 in 1): end it at the lip and begin another stream at the foot')
    rng = np.random.default_rng(7919 + int(v.get('seed', 1)))
    P0 = np.array([[q[0], q[2]] for q in path], float)
    s0 = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P0, axis=0), axis=1))]
    wide = s['wide']; wide = np.array(wide if isinstance(wide, list) else [wide] * len(path), float)
    if len(wide) != len(path):
        raise SystemExit(f'a worn stream\'s "wide" is one width, or one for each of its {len(path)} points (it has {len(wide)})')
    hold = [tuple(h) for h in v.get('hold', [])]
    Q, sq = WS.bed_line(rng, P0, float(v.get('wander', 0.8)), hold, corners=int(v.get('corners', 2)))
    # where along the drawn line each of its points lies (the nearest spot of it): its water's height and its width there
    u = np.zeros(len(Q)); best = np.full(len(Q), 1e9)
    for k in range(len(P0) - 1):
        a, ab = P0[k], P0[k + 1] - P0[k]; L2 = max(float(ab @ ab), 1e-9)
        t = np.clip(((Q - a) @ ab) / L2, 0, 1); d = np.linalg.norm(Q - (a + t[:, None] * ab), axis=1)
        nearer = d < best; best = np.where(nearer, d, best); u = np.where(nearer, s0[k] + t * math.sqrt(L2), u)
    u = np.maximum.accumulate(u)
    top = ndi.gaussian_filter1d(np.interp(u, s0, [q[1] for q in path]), 0.45 / WS.DS, mode='nearest')     # its water's surface along it (a rapid's head and foot rounded)
    half = ndi.gaussian_filter1d(np.interp(u, s0, wide / 2), 1.0 / WS.DS, mode='nearest')
    fall = np.clip(-np.gradient(top, sq), 0, None)                                                        # how steeply it runs down (m a m)
    rapid = WS.sm(0.05, 0.13, ndi.gaussian_filter1d(fall, 0.3 / WS.DS, mode='nearest'))
    pr = WS.profile(rng, Q, sq, half, float(s.get('deep', 0.55)), shallow=float(v.get('shallow', 0.12)))
    held = np.zeros(len(Q))
    for x, z, r in hold:
        held = np.maximum(held, WS.sm(r * 1.6, r * 0.6, np.hypot(Q[:, 0] - x, Q[:, 1] - z)))
    w = pr['w'] * (1 - held) + np.minimum(pr['w'], half) * held
    w = w * (1 - 0.2 * rapid); dep = pr['dep'] * (1 - rapid) + 0.13 * rapid        # a rapid: a narrower, shallow chute
    on = np.r_[0, (rapid > 0.5).astype(int), 0]; edges = np.flatnonzero(np.diff(on))
    rapids = [(int(a_), int(b_) - 1) for a_, b_ in zip(edges[0::2], edges[1::2])]
    for a_, b_ in rapids:                                                          # and under it the hole it scoured: deeper, a little wider
        dep = dep + 0.3 * np.exp(-((sq - sq[b_] - 1.5) / 1.2) ** 2) * WS.sm(sq[b_] - 0.6, sq[b_] + 0.4, sq)
        w = w * (1 + 0.26 * np.exp(-((sq - sq[b_] - 1.8) / 1.7) ** 2))
    kn = pr['kn'] * (1 - rapid) * (1 - held)
    pr.update(w=w, dep=dep, kn=kn, off=-kn * 0.42 * w)
    s['_made'] = dict(P=pr, Q=Q, s=sq, top=top, half=half, fall=fall, rapid=rapid, rapids=rapids, held=held, bar=float(v.get('bar', 2.4)), rng=rng)
    return s['_made']


def worn_bed(s):
    M = worn_line(s); pr, Q, sq = M['P'], M['Q'], M['s']
    v = worn_of(s); N_, kn, w, off = pr['N'], pr['kn'], pr['w'], pr['off']
    reach = float(w.max()) + M['bar'] + 3.0
    m, Dm, Im = WLAND.near_line(Q, reach)
    px, pz, d0, i = XX[m], ZZ[m], Dm[m], Im[m]
    lev = M['top'] - OVER                                 # its riffles' crests
    C, q, _ = WS.section(pr, px, pz, d0, i, lev)
    # the bar: on a bend's inner side the ground goes up from the bed's edge as a beach does, as far as the bar is broad
    # (broadest in the bend's middle, none to speak of at a rapid or a hold), then up the bank
    side = np.where((px - Q[i, 0]) * N_[i, 0] + (pz - Q[i, 1]) * N_[i, 1] >= 0, 1.0, -1.0)
    u_ = side * d0 - off[i]; su = np.where(u_ >= 0, 1.0, -1.0); g = -kn[i] * su
    ws = np.maximum(w[i] - su * off[i], 0.3); out = np.clip(np.abs(u_) - ws, 0, None)
    inner = np.clip(-g * 1.6, 0, 1)
    rapx = ndi.maximum_filter1d(M['rapid'], int(2.6 / WS.DS), mode='nearest')      # a rapid, and a little above and below it
    bw = M['bar'] * (0.2 + 0.8 * inner) * (0.3 + 0.7 * (1 - rapx[i])) * (1 - 0.75 * M['held'][i])
    Cbar = lev[i] + BAR_RISE * np.minimum(out, bw) + 0.55 * np.clip(out - bw, 0, None)
    C = np.where((q > 1) & (g <= 0), np.minimum(C, Cbar), C)
    hi, lo = float(M['top'].max()), float(M['top'].min())
    G = ground_at((hi + lo) / 2, 1.7 + (hi - lo) / 2, 1.9 + (hi - lo) / 2)
    Cg = np.full((NX, NZ), BIG, np.float32); Cg[m] = C
    Lv = np.full((NX, NZ), np.nan, np.float32); Lv[m] = M['top'][i]
    Og = np.full((NX, NZ), BIG, np.float32); Og[m] = np.where(q > 1, out, 0)
    on = m & ~np.isnan(G)
    cut = on & (Cg < G - 0.01) & (G < Lv + 1.6)
    take_rock(np.where(cut, Cg, BIG), hi + 0.6, cut)
    pooled = np.zeros((NX, NZ), bool)                     # (in a pool at its own height: no bank raised, it runs on into the pool)
    for level, body in POOLED:
        pooled |= body & (np.abs(Lv - level) < 0.15)
    # land lower than its water beside it, as far out as its water is laid (stream_water): a low bank holds it. (Beside a
    # rapid the land may step down a little above or below where the water does: without this a film of water lay on the
    # grass there)
    h = np.minimum(Cg, Lv + 0.06)
    low = on & (Og > 0) & (Og < M['bar'] + 1.6) & (h > G + 0.01) & ~pooled
    put_rock(np.where(low, h, -BIG), (hi + lo) / 2)
    # its stones: by rule at each rapid (one either side of its head, one small in the chute, one in the hole under it),
    # and whatever was set by hand
    stones = [tuple(st) for st in v.get('stones', [])]
    if v.get('rule_stones', True):
        rng = M['rng']
        for a_, b_ in M['rapids']:
            sd = 1.0 if rng.random() < 0.5 else -1.0; mid = (a_ + b_) // 2; lowr = min(b_ + int(1.3 / WS.DS), len(Q) - 1)
            at = lambda k, s_, away, r: (float(Q[k, 0] + N_[k, 0] * s_ * away), float(Q[k, 1] + N_[k, 1] * s_ * away), r)
            r1, r2, r3, r4 = rng.uniform(0.8, 1.05), rng.uniform(0.62, 0.9), rng.uniform(0.38, 0.46), rng.uniform(0.5, 0.68)
            stones += [at(a_, sd, w[a_] + 0.6 * r1, r1), at(min(a_ + int(0.7 / WS.DS), b_), -sd, w[a_] + 0.55 * r2, r2),
                       at(mid, -sd, 0.6 * w[mid], r3), at(lowr, sd, 0.85 * w[lowr], r4)]
    for x, z, r in stones:
        k = int(np.argmin(np.hypot(Q[:, 0] - x, Q[:, 1] - z)))
        river_stone(x, z, r, float(M['top'][k]))
    # its own ground: sand in its water and on its bars; bare rock under a rapid and on its banks
    inbed = WS.sm(1.12, 0.92, q)
    bar = WS.sm(0.1, 0.4, inner) * WS.sm(bw + 0.9, bw - 0.3, out) * (q > 1) * (1 - rapx[i])
    rock = np.maximum(inbed, (q > 1) * WS.sm(1.7, 0.22, out)) * rapx[i]              # a rapid's bed and its banks: bare rock
    sand = np.maximum(inbed, bar) * (1 - rock)
    SAND[m] = np.maximum(SAND[m], sand); BARE[m] = np.maximum(BARE[m], rock)
    WETLINE[m] = np.fmax(WETLINE[m], M['top'][i])
# the pools as they lie before any bed is dug (the ground under each one's level, joined to its spot, and a little past its
# shore): a stream's banks are raised nowhere in a pool's water at the stream's own height. A bank raised there stood 4 cm
# out of the water all round a stream's end, a sill between the stream and the pool it was ended in (two waters, each with
# its shore drawn); without it the stream runs on into the pool: one water
POOLED = []
for piece in D.get('waterways', []):
    (kind, s), = piece.items()
    if kind == 'pool':
        level = float(s['level'])
        G, _ = ground_under(np.full((NX, NZ), level, np.float32))
        wet = G < level - 0.005
        i, j = int(round((s['at'][0] - X0) / CELL)), int(round((s['at'][1] - Z0) / CELL))
        if 0 <= i < NX and 0 <= j < NZ and wet[i, j]:
            lab, _ = ndi.label(wet)
            POOLED.append((level, ndi.binary_dilation(lab == lab[i, j], iterations=2)))


def stream_bed(s):
    if s.get('worn'):
        return worn_bed(s)
    w, deep, bank = s['wide'], s.get('deep', 0.25), s.get('bank', 0.7)
    for a, b, d, f, own in way_parts(s['path'], X2, Z2):
        if falling(a, b):
            continue
        mid = (a[1] + b[1]) / 2
        G = ground_at(mid, down=1.6, up=1.6)
        on = own & (d < w / 2 + bank) & ~np.isnan(G)
        t = np.clip((d - w / 2) / bank, 0, 1); t = t * t * (3 - 2 * t)
        # its bed: deepest in the middle, level with the water at its sides; then its banks, eased into the ground as it is
        bed = np.where(d < w / 2, f - deep * (np.cos(np.clip(d / (w / 2), 0, 1) * math.pi) * 0.5 + 0.5), f + 0.04 + (G - f - 0.04) * t)
        pooled = np.zeros((NX, NZ), bool)                 # (in a pool at its own height: no bank raised, it runs on into the pool)
        for level, body in POOLED:
            pooled |= body & (np.abs(f - level) < 0.15)
        put_rock(np.where(on & (bed > G + 0.01) & ~pooled, bed, -BIG), mid)
        take_rock(np.where(on & (bed < G - 0.01), bed, BIG), mid, on & (bed < G - 0.01))


BEDS = {'stream': stream_bed}
for piece in D.get('waterways', []):
    (kind, s), = piece.items()
    if kind in BEDS:
        BEDS[kind](s)

UNDER = 0.1                   # m: under its steps a slope's own stone lies this much lower (the steps cover it)
STEPPED = []                  # the ways with steps: (path, wide, rise)
ROUNDS = []                   # the round flights, kerbs and basins ("round"): laid crisp, as a way's steps are
LAID = []                     # the pieces of laid stone ("built"): (kind, its description)
SHUT = []                     # the pieces that are walls to her ("wall": true; and what is carved finer: a statue)


def bays_of(s):
    # an arcade's openings, one by one: its "bays", and a row of them from "every"
    out = [dict(b) for b in s.get('bays', [])]
    e = s.get('every')
    if e:
        out += [{**{k: v for k, v in e.items() if k not in ('from', 'step', 'count')}, 'at': e['from'] + e['step'] * n} for n in range(int(e['count']))]
    return out


def arcade_sd(s, X, Y, Z):
    # A WALL WITH ARCHED OPENINGS (the header's "arcade"): the box, less every bay. A bay is its shaft (as wide as it says,
    # from its sill up to where its arch springs) and its head over that: a half circle, two arcs meeting in a point, or
    # none ("flat": the shaft ends square at its spring) -> how far outside the wall spots are (m)
    bx0, by0, bz0, bx1, by1, bz1 = s['box']
    U, T = (X, Z) if s.get('along', 'x') == 'x' else (Z, X)             # along the wall; across it
    out = np.maximum(np.maximum(np.abs(X - (bx0 + bx1) / 2) - (bx1 - bx0) / 2, np.abs(Y - (by0 + by1) / 2) - (by1 - by0) / 2), np.abs(Z - (bz0 + bz1) / 2) - (bz1 - bz0) / 2)
    for b in bays_of(s):
        w, spring, sill = float(b['wide']), float(b['spring']), float(b.get('sill', by0 - 9.0))
        du = np.abs(U - b['at'])
        arch = b.get('arch', 'round')
        lap = 0.0 if arch == 'flat' else 0.1                            # (shaft and head run into one another: no seam where the arch springs)
        hole = np.maximum(np.maximum(du - w / 2, sill - Y), Y - spring - lap)
        if arch == 'round':
            hole = np.minimum(hole, np.maximum(np.hypot(du, Y - spring) - w / 2, spring - lap - Y))
        elif arch == 'pointed':
            hole = np.minimum(hole, np.maximum(np.hypot(du + w / 2, Y - spring) - w, spring - lap - Y))
        elif arch == 'circle':                                          # (a round window: no shaft; its middle at "spring")
            hole = np.hypot(du, Y - spring) - w / 2
        elif arch != 'flat':
            raise SystemExit(f'no such arch: {arch} (round, pointed, circle, flat)')
        if 'deep' in b:                                                 # (a niche: only so far across the wall)
            hole = np.maximum(hole, np.maximum(b['deep'][0] - T, T - b['deep'][1]))
        out = np.maximum(out, -hole)
    return out


# FINE: what is carved finer than the room's cells. A statue 19 m high is 48 cells: its hood a lump, its sword gone. So
# such a thing has its own mesh, marching cubes of its own distance at "fine" m (0.2), laid on the room's mesh as the
# steps are, its normals its own shape's slope; and in the room's field it stands INSET thinner, inside that mesh, for
# everything that reads the field: the floor map (to her it is a wall), her camera, the shadows it throws, the light on it.
# The room's own mesh is made without it (FM): the floor and the walls run on whole under and behind it
FINE = []                     # (kind, its description)
FINE_KINDS = ('statue', 'warrior', 'rose', 'maiden', 'spire', 'figure')      # (each seen by its own faces alone: FM, below)
INSET = 0.15
INSETS = {'warrior': 0.3, 'figure': 0.3}      # (a warrior's armour meets itself in sharp creases, a figure's distance is read off a grid: the room's coarse rock kept further in)


def _ball(u, v, w, c, r):
    # an egg: how far outside it (m, near enough)
    q = np.sqrt(((u - c[0]) / r[0]) ** 2 + ((v - c[1]) / r[1]) ** 2 + ((w - c[2]) / r[2]) ** 2)
    return (q - 1) * min(r)


def _limb(u, v, w, a, b, ra, rb):
    # a round limb from a to b, as thick as ra there and rb here
    ab = [b[i] - a[i] for i in range(3)]
    t = np.clip(((u - a[0]) * ab[0] + (v - a[1]) * ab[1] + (w - a[2]) * ab[2]) / max(sum(c * c for c in ab), 1e-6), 0, 1)
    return np.sqrt((u - a[0] - t * ab[0]) ** 2 + (v - a[1] - t * ab[1]) ** 2 + (w - a[2] - t * ab[2]) ** 2) - (ra + (rb - ra) * t)


def _slab(u, v, w, c, h, r=0.0):
    # a box, its edges rounded r
    qu, qv, qw = np.abs(u - c[0]) - (h[0] - r), np.abs(v - c[1]) - (h[1] - r), np.abs(w - c[2]) - (h[2] - r)
    return np.sqrt(np.maximum(qu, 0) ** 2 + np.maximum(qv, 0) ** 2 + np.maximum(qw, 0) ** 2) + np.minimum(np.maximum(qu, np.maximum(qv, qw)), 0) - r


def _join(a, b, k):
    # two shapes run into one another over k m (no crease where they meet)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def statue_sd(s, X, Y, Z):
    # A GIANT HOODED GUARDIAN (the header's "statue"), drawn 19 m high and scaled to "high": a robe falling in folds from
    # broad shoulders under a mantle, a deep hood bowed forward with a hollow where a face would be, both arms down to
    # the hands laid one on the other over the pommel of a sword planted point down before it, on a low foot of its own.
    # u: across it, v: up from its floor, w: the way it faces -> how far outside it spots are (m)
    k = float(s.get('high', 19.0)) / 19.0; t = math.radians(s.get('turn', 0)); cx, cz = s['at']
    dx, dz = (X - cx) / k, (Z - cz) / k
    u, w, v = -dx * math.sin(t) + dz * math.cos(t), dx * math.cos(t) + dz * math.sin(t), (Y - s['floor']) / k
    au = np.abs(u)
    # the robe: wider at its hem and at the shoulders than at the waist, squarish, its folds running down it
    vv = [-1.0, 0.0, 4.0, 9.0, 12.2, 13.6]
    hu = np.interp(v, vv, [3.45, 3.4, 3.05, 2.95, 3.7, 3.9]); hw = np.interp(v, vv, [2.6, 2.55, 2.3, 2.15, 2.3, 2.35])
    ang = np.arctan2(w, u)
    fold = (0.13 * np.cos(ang * 9 + 0.6) + 0.05 * np.cos(ang * 17 + 2.1)) * np.clip((11.0 - v) / 7.0, 0, 1)
    q = (np.abs(u / hu) ** 3 + np.abs(w / hw) ** 3) ** (1 / 3.0)
    d = np.maximum((q - 1) * np.minimum(hu, hw) - fold, np.maximum(v - 13.6, -1.0 - v))
    # the mantle over the shoulders; the cowl falling onto it; the hood, bowed
    d = _join(d, _ball(u, v, w, (0, 13.25, 0.1), (4.55, 1.75, 2.65)), 0.7)
    d = _join(d, _limb(u, v, w, (0, 13.6, -0.25), (0, 16.0, 0.45), 2.95, 1.95), 0.8)
    d = _join(d, _ball(u, v, w, (0, 16.15, 0.8), (1.95, 2.55, 2.15)), 0.6)
    # its arms, down and forward to the hands; the hands, one on the other
    for a, b, ra, rb in (((3.7, 12.7, 0.3), (3.95, 10.0, 0.85), 1.1, 0.95), ((3.95, 10.0, 0.85), (0.55, 7.35, 2.95), 0.9, 0.72)):
        d = _join(d, _limb(au, v, w, a, b, ra, rb), 0.45)
    d = _join(d, _ball(u, v, w, (0, 7.4, 3.05), (1.12, 0.78, 0.82)), 0.3)
    # the sword: its pommel over the hands, the guard under them, the blade down to its point on the foot
    d = np.minimum(d, _ball(u, v, w, (0, 8.5, 3.1), (0.52, 0.52, 0.52)))
    d = np.minimum(d, _slab(u, v, w, (0, 6.4, 3.1), (2.15, 0.33, 0.42), 0.1))
    half = 0.2 + 0.44 * np.clip((v - 0.3) / 1.6, 0, 1)                   # (the blade's point)
    d = np.minimum(d, np.maximum(np.maximum(au - half, np.abs(w - 3.1) - (0.3 - 0.12 * np.clip(au / 0.64, 0, 1))), np.maximum(v - 6.4, 0.2 - v)))
    # its own foot
    d = np.minimum(d, _slab(u, v, w, (0, -0.25, 0.45), (3.95, 0.65, 3.5), 0.15))
    # the hollow of the hood (where a face would be: nothing)
    d = np.maximum(d, -_ball(u, v, w, (0, 15.7, 2.75), (1.08, 1.5, 1.35)))
    # worn by a long time: its own roughness, by the place and its own dice
    salt = int(s.get('seed', 0))
    d = d + (0.075 * fbm_smooth(X, Y, Z, WORLD_SEED + 71 + salt, 1.5 * k, 2) + 0.03 * fbm_smooth(X, Y, Z, WORLD_SEED + 73 + salt, 0.45 * k, 2)) / k
    return (d * k).astype(np.float32)


def statue_shade(s, P):
    # how much of its light a point of a statue keeps (1: all): the hollow of its hood is dark, as a hood's is
    k = float(s.get('high', 19.0)) / 19.0; t = math.radians(s.get('turn', 0)); cx, cz = s['at']
    dx, dz = (P[:, 0] - cx) / k, (P[:, 2] - cz) / k
    u, w, v = -dx * math.sin(t) + dz * math.cos(t), dx * math.cos(t) + dz * math.sin(t), (P[:, 1] - s['floor']) / k
    inside = np.clip(-_ball(u, v, w, (0, 15.7, 2.6), (1.2, 1.62, 1.5)) / 0.45 + 0.35, 0, 1)
    return (1 - 0.8 * inside).astype(np.float32)


MAIDEN_TILT = math.radians(22.0)          # how far her face is lifted toward the moon she holds up


def maiden_frame(s, X, Y, Z):
    # a moon maiden's own frame, drawn 26 m high: u across her (to her left), v up from her floor, w the way she faces
    k = float(s.get('high', 26.0)) / 26.0; t = math.radians(s.get('turn', 0)); cx, cz = s['at']
    dx, dz = (X - cx) / k, (Z - cz) / k
    return k, -dx * math.sin(t) + dz * math.cos(t), dx * math.cos(t) + dz * math.sin(t), (Y - s['floor']) / k


def maiden_moon(s):
    # the spot in a moon maiden's crescent's cradle where its lamp (the moon itself) hangs: [x, y, z]
    k = float(s.get('high', 26.0)) / 26.0; t = math.radians(s.get('turn', 0)); cx, cz = s['at']
    u, v, w = 0.0, 25.4, 0.9
    return [cx + k * (w * math.cos(t) - u * math.sin(t)), s['floor'] + k * v, cz + k * (w * math.sin(t) + u * math.cos(t))]


def maiden_sd(s, X, Y, Z):
    # A GIANT MOON MAIDEN (the header's "maiden"), drawn 26 m high and scaled to "high": her gown, wide at its hem and
    # trailing behind her, narrow at the waist under a sash, its folds running down and turning a little as they fall;
    # her shoulders; her neck and her head lifted toward the moon, a veil over it falling down her back (her face bare: a
    # smooth face, a nose, no more: she is seen from far below); her arms raised, wide sleeves fallen back from them and
    # hanging from her elbows; her hands holding the crescent by its sides: two circles, the inner one higher, make it, its
    # horns up; her own round foot. -> how far outside her spots are (m)
    k, u, w, v = maiden_frame(s, X, Y, Z)
    au = np.abs(u)
    # the gown: half widths across and front to back by height; its train behind her on the floor
    vv = [-0.2, 1.0, 4.5, 8.5, 10.6, 12.6, 14.4, 15.9, 16.9]
    hu = np.interp(v, vv, [3.4, 3.1, 2.6, 2.2, 2.05, 1.32, 1.58, 1.85, 1.05])
    hw = np.interp(v, vv, [2.8, 2.55, 2.05, 1.7, 1.55, 1.02, 1.32, 1.12, 0.8])
    hw = hw + np.where(w < 0, 1.7 * np.clip((2.8 - v) / 2.8, 0, 1) ** 1.6, 0.0)
    ang = np.arctan2(w, u)
    fold = (0.18 * np.cos(ang * 11 + 0.5 + 0.06 * v) + 0.07 * np.cos(ang * 23 + 1.7 - 0.05 * v)) * np.clip((11.6 - v) / 7.5, 0, 1) \
        + 0.05 * np.cos(ang * 15 + 0.9) * np.clip((v - 12.9) / 1.0, 0, 1) * np.clip((16.3 - v) / 1.4, 0, 1)
    q = (np.abs(u / hu) ** 2.6 + np.abs(w / hw) ** 2.6) ** (1 / 2.6)
    gown = (q - 1) * np.minimum(hu, hw)
    d = np.maximum(gown - fold, np.maximum(v - 16.9, -0.2 - v))
    # the sash at her waist, its knot and two ends hanging in front
    d = np.minimum(d, np.maximum(np.abs(v - 12.6) - 0.28, gown - 0.18))
    d = _join(d, _ball(u, v, w, (0.3, 12.55, 1.16), (0.38, 0.34, 0.26)), 0.15)
    for x0, x1 in ((0.15, 0.05), (0.55, 0.85)):
        d = _join(d, _limb(u, v, w, (x0 + 0.15, 12.35, 1.2), (x1 + 0.15, 8.4, 1.66 + 0.25 * x1), 0.19, 0.12), 0.12)
    # her shoulders, her neck
    d = _join(d, _ball(u, v, w, (0, 16.2, 0.0), (1.95, 0.85, 1.12)), 0.55)
    d = _join(d, _limb(u, v, w, (0, 16.6, 0.05), (0, 17.95, 0.3), 0.55, 0.47), 0.3)
    # her head, lifted: its own frame turned back about her ear's line
    dv, dw = v - 18.95, w - 0.35
    hv, hw2 = dv * math.cos(MAIDEN_TILT) - dw * math.sin(MAIDEN_TILT), dv * math.sin(MAIDEN_TILT) + dw * math.cos(MAIDEN_TILT)
    head = _ball(u, hv, hw2, (0, 0, 0), (0.86, 1.16, 0.98))
    head = _join(head, _ball(u, hv, hw2, (0, -0.1, 0.95), (0.12, 0.3, 0.16)), 0.08)              # (her nose)
    veil = np.maximum(_ball(u, hv, hw2, (0, 0.14, -0.14), (1.1, 1.38, 1.22)), hw2 - 0.4 - 0.1 * np.clip(-hv, 0, 1))
    d = _join(d, np.minimum(head, veil), 0.3)
    # the veil down her back, wider as it falls, its lower edge curving up at its sides
    hvw = 1.0 + 0.14 * np.clip(18.6 - v, 0, 9.0)
    wv = -0.95 - 0.05 * np.clip(18.6 - v, 0, 9.0)
    sheet = np.maximum(np.maximum(np.abs(w - wv) - 0.3, au - hvw), np.maximum(9.4 + 0.4 * (au / np.maximum(hvw, 0.1)) ** 2 - v, v - 18.6))
    d = _join(d, sheet, 0.5)
    # her arms, raised: upper arm in its sleeve, forearm, hand; the sleeve hanging from the elbow
    for a, b, ra, rb, kk in (((1.72, 16.3, 0.0), (2.55, 19.4, 0.5), 0.68, 0.56, 0.4),
                              ((2.55, 19.4, 0.5), (1.75, 22.25, 0.85), 0.44, 0.36, 0.28),
                              ((2.72, 19.5, 0.3), (2.98, 16.5, -0.25), 0.55, 0.24, 0.3)):
        d = _join(d, _limb(au, v, w, a, b, ra, rb), kk)
    d = _join(d, _ball(au, v, w, (1.62, 22.55, 0.9), (0.42, 0.56, 0.36)), 0.18)
    # the crescent she holds up: inside the outer circle, outside the inner (higher) one; a stone so thick, its edges eased
    c2 = np.maximum(np.hypot(u, v - 24.9) - 2.85, 2.5 - np.hypot(u, v - 25.45))
    th = np.abs(w - 0.9) - 0.36
    moon = np.hypot(np.maximum(c2 + 0.1, 0), np.maximum(th + 0.1, 0)) + np.minimum(np.maximum(c2 + 0.1, th + 0.1), 0) - 0.1
    d = np.minimum(d, moon)
    # her own round foot
    d = np.minimum(d, np.maximum(np.hypot(u, w + 0.3) - 3.7, np.maximum(v - 0.45, -0.9 - v)))
    # worn by a long time: its own roughness, by the place and its own dice
    salt = int(s.get('seed', 0))
    d = d + (0.06 * fbm_smooth(X, Y, Z, WORLD_SEED + 77 + salt, 1.5 * k, 2) + 0.025 * fbm_smooth(X, Y, Z, WORLD_SEED + 79 + salt, 0.45 * k, 2)) / k
    return (d * k).astype(np.float32)


def _warrior_frame(s, X, Y, Z):
    # a warrior's own frame: its scale k (it is drawn 19 high), and u across it (toward its right hand; "mirror": its
    # left), v up from its floor, w the way it faces
    k = float(s.get('high', 19.0)) / 19.0; t = math.radians(s.get('turn', 0)); cx, cz = s['at']
    dx, dz = (X - cx) / k, (Z - cz) / k
    u, w, v = -dx * math.sin(t) + dz * math.cos(t), dx * math.cos(t) + dz * math.sin(t), (Y - s['floor']) / k
    return k, (-u if s.get('mirror') else u), v, w


def warrior_sd(s, X, Y, Z):
    # A GIANT WARRIOR KING OF THE DWARVES (the header's "warrior"; the user's reference, 30 Nov 2026: a walk between giant
    # dwarves in armour; of a first, squat one: "ดูเตี้ยไป ไม่อลังการ"), drawn 19 m high to its horns' tips and scaled to
    # "high". Heroic in build and standing guard: its great axe planted head down before it, both fists on the haft
    # under the pommel, elbows out; its great round shield on its back behind its shoulders and head; a cloak from its
    # shoulders to its foot, in folds. A horned helm (a brow band, a nasal, cheek guards, a ridge over it); a heavy brow,
    # deep eyes, a great nose; a great beard down its chest in three braids, a moustache falling into it; a breastplate
    # (a line round the chest); great shoulder plates (a dome, a rolled rim, a comb by the neck, a lame under it); a belt,
    # its buckle a plate between two bosses; a skirt of plates in two rows, open at the front; knee cops with a fan;
    # greaves with a keel; pointed sabatons. The axe's head is double (two crescent blades, a boss at its eye), its
    # blades' tips on its foot. On a low foot of its own.
    # u: across it, v: up from its floor, w: the way it faces -> how far outside it spots are (m)
    k, u, v, w = _warrior_frame(s, X, Y, Z)
    au = np.abs(u)
    # its sabatons, pointed; its greaves, a keel down each shin; its knee cops, a fan on the outer side; its thighs
    d = _join(_slab(au, v, w, (1.3, 0.85, 0.42), (0.7, 0.46, 1.28), 0.34), _limb(au, v, w, (1.3, 0.74, 0.9), (1.32, 0.6, 2.12), 0.52, 0.28), 0.2)
    shin = _join(_limb(au, v, w, (1.3, 1.0, 0.25), (1.25, 4.9, 0.15), 0.7, 0.88), _ball(au, v, w, (1.25, 3.5, -0.1), (0.82, 1.45, 0.86)), 0.3)
    shin = shin - 0.1 * np.clip(1 - np.abs(au - 1.27) / 0.18, 0, 1) * np.clip(w * 2.0, 0, 1)
    d = _join(d, shin, 0.15)
    d = _join(d, _ball(au, v, w, (1.27, 5.18, 0.5), (0.8, 0.72, 0.64)), 0.1)
    d = np.minimum(d, _slab(au, v, w, (1.95, 5.18, 0.3), (0.14, 0.56, 0.52), 0.08))
    d = _join(d, _limb(au, v, w, (1.26, 5.4, 0.12), (1.2, 8.7, 0.0), 0.98, 1.14), 0.12)
    # a skirt of plates in two rows (the upper over the lower), ten round it, open at the front between the legs
    ang = np.arctan2(w, u); rad = np.hypot(u, w)
    vs = [6.6, 8.0, 8.1, 9.4]
    hu = np.interp(v, vs, [2.58, 2.28, 2.42, 2.0]); hw = np.interp(v, vs, [1.9, 1.66, 1.76, 1.52])
    q = (np.abs(u / hu) ** 2.6 + np.abs(w / hw) ** 2.6) ** (1 / 2.6)
    seam = np.clip(1 - np.abs((ang + math.pi / 10) % (math.pi / 5) - math.pi / 10) * rad / 0.1, 0, 1)
    skirt = np.maximum((q - 1) * np.minimum(hu, hw) + 0.07 * seam, np.maximum(v - 9.5, 6.6 - v))
    skirt = np.maximum(skirt, -np.maximum(au - (0.34 - 0.03 * (v - 6.6)), np.maximum(-w, v - 7.8)))
    d = _join(d, skirt, 0.1)
    # the belt, its buckle a plate between two bosses; the waist; the breastplate (a line round its chest), the gorget
    q = (np.abs(u / 1.86) ** 2.6 + np.abs(w / 1.5) ** 2.6) ** (1 / 2.6)
    d = _join(d, np.maximum((q - 1) * 1.5, np.abs(v - 9.52) - 0.34), 0.06)
    d = _join(d, _slab(u, v, w, (0, 9.52, 1.5), (0.95, 0.42, 0.16), 0.1), 0.04)
    d = np.minimum(d, _ball(au, v, w, (0.95, 9.52, 1.62), (0.26, 0.26, 0.2)))
    for a_ in (0.62, 0.95, 1.25):                                         # (studs round the belt)
        d = np.minimum(d, _ball(au, v, w, (1.86 * math.cos(a_), 9.52, 1.5 * math.sin(a_) + 0.05), (0.16, 0.16, 0.16)))
    tab = np.maximum(np.abs(w - (1.42 + 0.05 * np.cos(u * 4.0))) - 0.12, np.maximum(au - (0.78 - 0.04 * (9.2 - v)), np.maximum(v - 9.2, (4.9 + 0.55 * au) - v)))
    d = _join(d, tab, 0.08)
    vt = [9.7, 10.6, 11.5, 12.5, 13.3, 13.9]
    hu = np.interp(v, vt, [1.78, 1.74, 2.02, 2.28, 2.2, 1.6]); hw = np.interp(v, vt, [1.4, 1.38, 1.56, 1.74, 1.62, 1.2])
    q = (np.abs(u / hu) ** 2.5 + np.abs(w / hw) ** 2.5) ** (1 / 2.5)
    line = np.clip(1 - np.abs(v - (11.75 + 0.18 * u * u)) / 0.07, 0, 1) * (au > 0.8)
    d = _join(d, np.maximum((q - 1) * np.minimum(hu, hw) + 0.05 * line, np.maximum(v - 13.9, 9.7 - v)), 0.15)
    d = _join(d, _limb(u, v, w, (0, 13.5, 0.0), (0, 14.4, 0.1), 1.08, 0.98), 0.12)
    # great shoulder plates: a dome over each shoulder, a rolled rim round its edge, a comb standing up by the neck, a
    # lame under it
    rr = np.hypot(au - 2.85, w / 1.04)
    dome = np.maximum(_ball(au, v, w, (2.85, 12.55, 0.0), (1.92, 1.05, 1.98)), 12.05 - v)
    dome = np.minimum(dome, np.hypot(rr - 1.66, v - 12.07) - 0.15)
    dome = np.minimum(dome, np.maximum(rr - np.interp(v, [11.45, 11.48, 11.98], [1.72, 1.74, 1.5]), np.maximum(11.45 - v, v - 11.98)))
    dome = np.minimum(dome, np.maximum(rr - np.interp(v, [10.9, 10.93, 11.43], [1.6, 1.62, 1.4]), np.maximum(10.9 - v, v - 11.43)))
    dome = dome - 0.1 * np.clip(1 - np.abs(w) / 0.16, 0, 1) * np.clip((v - 12.3) / 0.35, 0, 1)
    d = _join(d, dome, 0.08)
    d = np.minimum(d, np.maximum(_slab(au, v, w, (1.92, 14.05, 0.0), (0.14, 0.55, 1.1), 0.1), _ball(au, v, w, (2.4, 13.3, 0.0), (1.25, 1.35, 1.2))))
    # its arms: out at the elbow, forward and in to its fists on the axe's haft; elbow cops, the gauntlets' flared cuffs
    for a, b, ra, rb in (((2.75, 12.85, 0.0), (3.0, 10.55, 0.95), 0.76, 0.66), ((3.0, 10.55, 0.95), (0.86, 11.15, 2.05), 0.6, 0.53)):
        d = _join(d, _limb(au, v, w, a, b, ra, rb), 0.12)
    d = _join(d, _ball(au, v, w, (3.1, 10.5, 0.82), (0.64, 0.6, 0.64)), 0.06)
    d = np.minimum(d, _limb(au, v, w, (3.42, 10.45, 0.7), (3.7, 10.3, 0.55), 0.4, 0.08))
    d = _join(d, _limb(au, v, w, (1.18, 11.06, 1.88), (0.98, 11.12, 1.98), 0.68, 0.7), 0.05)
    d = _join(d, _slab(au, v, w, (0.46, 11.24, 2.22), (0.44, 0.52, 0.52), 0.2), 0.06)
    # its head: a heavy brow drawn down to the middle, cheekbones, a great nose, deep eyes
    d = _join(d, _ball(u, v, w, (0, 15.3, 0.25), (0.9, 1.06, 0.96)), 0.15)
    d = _join(d, _limb(au, v, w, (0.0, 15.62, 1.06), (0.72, 15.8, 0.86), 0.2, 0.16), 0.1)
    d = _join(d, _ball(au, v, w, (0.46, 15.18, 0.92), (0.32, 0.22, 0.26)), 0.1)
    d = _join(d, _limb(u, v, w, (0, 15.56, 1.08), (0, 15.0, 1.35), 0.16, 0.27), 0.08)
    d = np.minimum(d, _ball(u, v, w, (0, 14.96, 1.3), (0.32, 0.25, 0.25)))
    d = np.maximum(d, -_ball(au, v, w, (0.36, 15.42, 1.06), (0.2, 0.13, 0.12)))
    # the helm: a dome, open at the face, down its nape; its brow band, a ridge over it, its nasal, its cheek guards; great
    # horns sweeping out and up from its sides, ringed at their roots
    helm = _ball(u, v, w, (0, 15.95, 0.2), (1.07, 1.28, 1.14))
    helm = np.maximum(helm, (15.66 - 1.0 * np.clip((0.35 - w) / 1.2, 0, 1)) - v)
    helm = helm - 0.09 * np.clip(1 - au / 0.13, 0, 1) * (v > 16.3)
    helm = np.minimum(helm, np.maximum(np.maximum(_ball(u, v, w, (0, 15.95, 0.2), (1.16, 1.36, 1.23)), np.abs(v - 15.78) - 0.15), -0.45 - w))
    helm = np.minimum(helm, _limb(u, v, w, (0, 15.86, 1.15), (0, 15.1, 1.4), 0.12, 0.1))
    for a_ in (-1.0, -0.5, 0.0, 0.5, 1.0):                                # (a crown of points on its band, before)
        cu, cw = 1.2 * math.sin(a_), 0.2 + 1.27 * math.cos(a_)
        helm = np.minimum(helm, _limb(u, v, w, (cu, 15.85, cw), (cu * 1.02, 16.5, cw * 0.98 + 0.02), 0.17, 0.03))
    helm = np.minimum(helm, _slab(au, v, w, (0.95, 15.12, 0.52), (0.13, 0.55, 0.42), 0.07))
    horn = None
    for a, b, ra, rb in (((1.0, 16.3, 0.15), (1.78, 16.55, 0.35), 0.4, 0.32), ((1.78, 16.55, 0.35), (2.38, 17.2, 0.4), 0.32, 0.25),
                         ((2.38, 17.2, 0.4), (2.6, 18.08, 0.26), 0.25, 0.16), ((2.6, 18.08, 0.26), (2.5, 18.9, 0.04), 0.16, 0.05)):
        h = _limb(au, v, w, a, b, ra, rb)
        horn = h if horn is None else _join(horn, h, 0.08)
    horn = np.minimum(horn, _limb(au, v, w, (1.02, 16.3, 0.15), (1.25, 16.37, 0.2), 0.46, 0.46))
    d = _join(d, np.minimum(helm, horn), 0.06)
    # the great beard: from the cheeks down its chest between its arms (strands down it), in three braids ringed at their
    # ends; a moustache falling into it
    beard = _join(_ball(u, v, w, (0, 14.45, 0.98), (0.98, 0.7, 0.62)), _ball(au, v, w, (0.84, 15.0, 0.55), (0.3, 0.62, 0.42)), 0.25)
    beard = _join(beard, _ball(u, v, w, (0, 13.4, 1.42), (1.2, 1.0, 0.56)), 0.45)
    beard = _join(beard, _ball(u, v, w, (0, 12.25, 1.76), (1.18, 1.05, 0.44)), 0.45)
    beard = _join(beard, _ball(u, v, w, (0, 11.3, 1.8), (0.95, 0.75, 0.38)), 0.4)
    for x0, top in ((0.0, 10.95), (0.62, 11.05)):
        for i in range(3):
            beard = _join(beard, _ball(au, v, w, (x0 + (0.04 if i % 2 else -0.03), top - 0.42 * i, 1.86 - 0.03 * i), (0.27 - 0.02 * i, 0.27, 0.23)), 0.12)
    beard = beard - 0.035 * np.cos(u * 16.0 + 0.6 * v + 0.8 * np.sin(v * 1.7))
    for x0, top in ((0.0, 9.78), (0.62, 9.88)):
        beard = np.minimum(beard, _limb(au, v, w, (x0, top, 1.8), (x0, top - 0.3, 1.8), 0.26, 0.26))
        beard = np.minimum(beard, np.maximum(_limb(au, v, w, (x0, top - 0.32, 1.8), (x0, top - 0.85, 1.8), 0.15, 0.24), (top - 0.78) - v))
    beard = np.minimum(beard, _limb(au, v, w, (0.1, 14.86, 1.26), (0.72, 14.42, 1.12), 0.17, 0.12))
    beard = np.minimum(beard, _limb(au, v, w, (0.72, 14.42, 1.12), (0.88, 13.82, 1.04), 0.12, 0.08))
    d = _join(d, beard, 0.12)
    # its cloak: from the shoulders behind it down to its foot, flaring as it falls, its sides wrapping forward, in folds
    hwc = 2.1 + 0.11 * np.clip(13.4 - v, 0, 13)
    ws = -1.3 - 0.05 * np.clip(13.4 - v, 0, 13) + 0.6 * np.clip(au / hwc, 0, 1) ** 2 + 0.18 * np.cos(u * 2.4 + 0.3) * np.clip((12.5 - v) / 8.0, 0, 1)
    d = _join(d, np.maximum(np.abs(w - ws) - 0.24, np.maximum(au - hwc, np.maximum(v - 13.5, 0.42 - v))), 0.12)
    # worn by a long time (its armour keeps its edges; its axe and shield less still)
    salt = int(s.get('seed', 0))
    n2 = fbm_smooth(X, Y, Z, WORLD_SEED + 79 + salt, 0.45 * k, 2)
    d = d + (0.025 * fbm_smooth(X, Y, Z, WORLD_SEED + 77 + salt, 1.5 * k, 2) + 0.012 * n2) / k
    # the great axe planted head down before it: the haft from its foot to the pommel over its fists, bands on it; the
    # double head, two crescent blades out either side, their tips on its foot, a boss at its eye
    hz = 2.24
    r = np.hypot(u, w - hz)
    axe = np.maximum(r - 0.26, np.maximum(v - 11.75, 0.45 - v))
    axe = np.minimum(axe, _ball(u, v, w, (0, 12.02, hz), (0.4, 0.36, 0.4)))
    axe = np.minimum(axe, np.maximum(r - 0.33, np.abs(v - 11.72) - 0.1))
    for vb in (5.6, 8.4):
        axe = np.minimum(axe, np.maximum(r - 0.32, np.abs(v - vb) - 0.13))
    axe = np.minimum(axe, np.maximum(r - 0.4, np.abs(v - 2.65) - 1.0))
    b, c = v - 2.65, w - hz
    blade = np.maximum(np.maximum(au - (3.2 - 0.1 * b * b), 0.3 - au), np.abs(b) - (0.5 + 0.1 * au + 0.13 * au * au))
    blade = np.maximum(blade, np.abs(c) - (0.32 - 0.04 * au))
    blade = blade - 0.05 * np.clip(1 - np.abs(np.hypot(au - 0.3, b) - 1.35) / 0.08, 0, 1) * (np.abs(c) > 0.1)
    axe = np.minimum(axe, blade)
    axe = np.minimum(axe, _ball(u, v, w, (0, 2.65, hz), (0.5, 0.5, 0.52)))
    # the great round shield on its back, its face out behind it: domed, its rim, two rings, its boss
    sc, R = 11.2, 4.3
    ax = -(w + 1.78)                                                       # (out of its face, behind it)
    rs = np.hypot(u, v - sc)
    dome = 0.5 * (1 - (rs / R) ** 2)
    shield = np.maximum(np.maximum(ax - (0.24 + dome), (dome - 0.24) - ax), rs - R)
    shield = np.minimum(shield, np.hypot(rs - (R - 0.22), ax - 0.26) - 0.28)
    shield = np.minimum(shield, 0.6 * (np.sqrt((rs / 1.0) ** 2 + ((ax - 0.72) / 0.6) ** 2) - 1))
    shield = shield - 0.08 * (np.clip(1 - np.abs(rs - 2.8) / 0.11, 0, 1) + np.clip(1 - np.abs(rs - 1.65) / 0.09, 0, 1)) * (ax > 0)
    d = np.minimum(d, np.minimum(axe, shield) + 0.012 * n2 / k)
    # its own foot
    d = np.minimum(d, _slab(u, v, w, (0, -0.25, 0.3), (4.8, 0.65, 3.6), 0.15))
    return (d * k).astype(np.float32)


def warrior_shade(s, P):
    # how much of its light a point of a warrior keeps (1: all): its eyes, deep under its brow, are dark
    k, u, v, w = _warrior_frame(s, P[:, 0], P[:, 1], P[:, 2])
    inside = np.clip(-_ball(np.abs(u), v, w, (0.36, 15.44, 1.0), (0.26, 0.18, 0.2)) / 0.15 + 0.2, 0, 1)
    return (1 - 0.55 * inside).astype(np.float32)


def rose_sd(s, X, Y, Z):
    # A ROUND WINDOW'S TRACERY (the header's "rose"): a ring, a hub (a ring and its boss), spokes from the hub to the ring
    # and a small ring between each two spokes, all one stone thick, upright. u: across it, v: up from its middle,
    # w: the way it faces -> how far outside it spots are (m)
    cx, cy, cz = s['at']; r = float(s.get('r', 3.7)); n = int(s.get('spokes', 8)); t = math.radians(s.get('turn', 0))
    dx, dz = X - cx, Z - cz
    u, w, v = -dx * math.sin(t) + dz * math.cos(t), dx * math.cos(t) + dz * math.sin(t), Y - cy
    rho = np.hypot(u, v); ang = np.arctan2(v, u)
    bar = float(s.get('bar', 0.13)) * r / 3.7                               # (half a bar's width)
    d = np.abs(rho - (r - 2.2 * bar)) - 2.2 * bar                           # the ring
    d = np.minimum(d, np.abs(rho - 0.22 * r) - bar)                         # the hub
    d = np.minimum(d, rho - 0.07 * r)                                       # its boss
    step = 2 * math.pi / n
    a = (ang + step / 2) % step - step / 2                                  # (the angle from the nearest spoke)
    d = np.minimum(d, np.maximum(np.maximum(rho * np.abs(np.sin(a)) - bar, 0.22 * r - rho), rho - (r - 2.2 * bar)))
    b = ang % step - step / 2                                               # (from the middle between two spokes)
    d = np.minimum(d, np.abs(np.hypot(rho * np.cos(b) - 0.66 * r, rho * np.sin(b)) - 0.2 * r) - 0.8 * bar)
    d = np.maximum(d, np.abs(w) - float(s.get('thick', 0.5)) / 2)
    return (d + 0.03 * fbm_smooth(X, Y, Z, WORLD_SEED + 75 + int(s.get('seed', 0)), 0.6, 2)).astype(np.float32)


def fine_box(kind, s, pad=0.0):
    # the block of the room a fine piece is in: x0, y0, z0, x1, y1, z1
    if kind == 'statue':
        k = float(s.get('high', 19.0)) / 19.0; r = 5.6 * k + pad
        return s['at'][0] - r, s['floor'] - 1.2 * k - pad, s['at'][1] - r, s['at'][0] + r, s['floor'] + 19.4 * k + pad, s['at'][1] + r
    if kind == 'warrior':
        k = float(s.get('high', 19.0)) / 19.0; r = 6.6 * k + pad
        return s['at'][0] - r, s['floor'] - 1.2 * k - pad, s['at'][1] - r, s['at'][0] + r, s['floor'] + 19.2 * k + pad, s['at'][1] + r
    if kind == 'rose':
        r = float(s.get('r', 3.7)) + 0.3 + pad
        return s['at'][0] - r, s['at'][1] - r, s['at'][2] - r, s['at'][0] + r, s['at'][1] + r, s['at'][2] + r
    if kind == 'maiden':
        k = float(s.get('high', 26.0)) / 26.0; r = 4.9 * k + pad
        return s['at'][0] - r, s['floor'] - 1.0 * k - pad, s['at'][1] - r, s['at'][0] + r, s['floor'] + 27.4 * k + pad, s['at'][1] + r
    if kind == 'spire':
        r = float(s.get('r', 0.9)) * 1.42 + 0.5 + pad
        return s['at'][0] - r, s['from'] - 0.4 - pad, s['at'][1] - r, s['at'][0] + r, s['from'] + float(s.get('high', 10.0)) + 0.4 + pad, s['at'][1] + r
    if kind == 'figure':
        H = float(s.get('high', 24.0)); r = figure_of(s['name'])['J']['reach'] * H + 0.3 + pad
        return s['at'][0] - r, s['floor'] - 0.3 - pad, s['at'][1] - r, s['at'][0] + r, s['floor'] + H + 0.3 + pad, s['at'][1] + r
    raise SystemExit(f'no such fine piece: {kind}')


def fine_sd(P, closed=False):
    # how far outside the room's fine pieces points are (m; 9: none near). closed=True: only those shut all round by their
    # own faces (carved from their own distance: not a figure, whose faces may leave its filled shape open, a cloak's hem)
    out = np.full(len(P), 9.0, np.float32)
    for kind, s in FINE:
        if closed and kind == 'figure':
            continue
        x0, y0, z0, x1, y1, z1 = fine_box(kind, s, 0.6)
        near = (P[:, 0] > x0) & (P[:, 0] < x1) & (P[:, 1] > y0) & (P[:, 1] < y1) & (P[:, 2] > z0) & (P[:, 2] < z1)
        if near.any():
            out[near] = np.minimum(out[near], stone_sd(kind, s, P[near, 0], P[near, 1], P[near, 2]))
    return out


BREACHES = []                 # the bites out of the stone ("breach")


def breach_sd(s, X, Y, Z):
    # a bite out of the stone: a lump, its face rough and broken -> how far outside the bite spots are (m)
    r = s['r']; rx, ry, rz = r if isinstance(r, list) else (r, r, r); cx, cy, cz = s['at']; salt = int(s.get('seed', 0))
    q = np.sqrt(((X - cx) / rx) ** 2 + ((Y - cy) / ry) ** 2 + ((Z - cz) / rz) ** 2)
    lump = fbm(X, Y, Z, WORLD_SEED + 91 + salt, 1.5, 2) + 0.5 * fbm(X, Y, Z, WORLD_SEED + 93 + salt, 0.6, 2)
    return ((q - 1) * min(rx, ry, rz) + float(s.get('lumpy', 0.45)) * lump).astype(np.float32)


def rails_sd(s, X, Y, Z):
    # A WAY'S RAILS (the header's way "rails"): along each stretch of its line, a band "thick" m wide inside the way's edge,
    # on her left or right as she walks it from its first point (her right is (-dz, dx) of the stretch's way), from down in
    # the way's own stone up to "high" m over the line; none in its "gaps" (metres along the line) -> how far outside it (m)
    R = s['rails']; high = float(R.get('high', 1.1)); thick = float(R.get('thick', 0.8)); gaps = R.get('gaps', [])
    side = R.get('side', 'both'); sides = (-1.0, 1.0) if side == 'both' else ((1.0,) if side == 'right' else (-1.0,))
    if side not in ('left', 'right', 'both'):
        raise SystemExit(f'a way\'s rails are on its "left", its "right" or "both", not "{side}"')
    path = s['path'] if 'path' in s else helix_path(s['helix'])
    hw, rise, under = s['wide'] / 2, float(s.get('steps', 0)), s.get('thick', 0.8)
    out, run = None, 0.0
    for a, b, d, f, own in way_parts(path, X, Z, round_ends=False):
        dx, dz = b[0] - a[0], b[2] - a[2]; L = max(math.hypot(dx, dz), 1e-6)
        lat = ((X - a[0]) * (-dz) + (Z - a[2]) * dx) / L                # how far to her right of the stretch's line
        d = np.where(own, d, 1e3)
        lo = f - (UNDER if rise > 0 and sloped(a, b) else 0.0) - under
        base = np.maximum(np.maximum(d - hw, (hw - thick) - d), np.maximum(Y - (f + high), lo - Y))
        if gaps:
            along = run + np.clip(((X - a[0]) * dx + (Z - a[2]) * dz) / (L * L), 0, 1) * L
            for g0, g1 in gaps:
                base = np.maximum(base, np.minimum(along - g0, g1 - along))
        for sg in sides:
            sd = np.maximum(base, -sg * lat)
            out = sd if out is None else np.minimum(out, sd)
        run += L
    return out


def spire_sd(s, X, Y, Z):
    # A PINNACLE (the header's "spire"): its foot, an upright shaft of "sides" faces, a band round the shaft's top, a spire
    # tapering from there to a point -> how far outside it spots are (m)
    cx, cz = s['at']; lo = float(s['from']); high = float(s.get('high', 10.0)); r = float(s.get('r', 0.9))
    hs = high * float(s.get('shaft', 0.4))
    u, w, v = np.abs(X - cx), np.abs(Z - cz), Y - lo
    q = np.maximum(u, w)
    if int(s.get('sides', 8)) != 4:
        q = np.maximum(q, (u + w) * 0.70710678)
    foot = np.maximum(q - (r + 0.22), np.maximum(-v, v - 0.5))
    shaft = np.maximum(q - r, np.maximum(-v, v - hs))
    band = np.maximum(q - (r + 0.16), np.maximum((hs - 0.42) - v, v - (hs - 0.06)))
    k = (high - hs) / math.hypot(high - hs, r)                          # (the taper's slope: a distance across it)
    taper = np.maximum((q - r * (high - v) / (high - hs)) * k, np.maximum((hs - 0.06) - v, v - high))
    return np.minimum(np.minimum(foot, shaft), np.minimum(band, taper)).astype(np.float32)


FIGURES = {}                  # a figure's mesh and its distance, by name (the header's "figure")
FIG_CELL = 1 / 192            # (its distance's grid, in its own frame: 1 high; at 27 m, 14 cm)
FIG_PAD = 0.1                 # (how far round its box the grid runs, in its own frame)
FIG_BAND = 3                  # (within this many of the grid's cells of its faces its distance is the nearest strewn point's)
FIG_UNDER = 1.0               # (m: how far its foot runs on under its floor, unseen: figure_sd)
FIG_WALLED = 0.05             # (a hollow walled in inside it is made stone when it is this share of its own stone or more)
FIG_DEEP = 0.08               # (m: in an overgrown room, how far inside a figure's face its moss looks for where its stone
                              # ends over it. A wall's is a hand's depth, 0.3 m; a figure's pleats and a cloak's hem are
                              # thinner than that, so every fold "ended" just over itself and moss ran down the whole
                              # length of every fold, in stripes: the guardians' gate, her guardian, 30 Nov 2026)


def figure_of(name):
    # a figure (tools/cave-rooms/figures/NAME.bin + .json, made by tools/make-cave-figure.mjs): its points, normals and
    # triangles in its own frame (1 high, its foot's middle at x = z = 0, facing +z), and HOW FAR OUTSIDE IT every spot
    # of a grid round it is. Inside: where a line through the spot crosses its faces an odd number of times, along x, y
    # and z (two of the three say so: a crease where faces meet badly fools one line, not all); and what of the outside
    # its foot shuts in, standing on the floor (a hollow under its foot, as a model made to be printed has: the moon
    # goddess's): its own, and the faces of the hollow left out (never seen). How far: near its faces, from the nearest of
    # points strewn over them (FIG_CELL / 3 apart: within 3 cm at 27 m); further, the grid's own distance to there
    # (ndimage's, within a cell: nothing out there needs more)
    if name in FIGURES:
        return FIGURES[name]
    from scipy.spatial import cKDTree
    base = os.path.join(SRC, 'figures', name)
    if not os.path.exists(base + '.json'):
        raise SystemExit(f'no figure "{name}": make it with node tools/make-cave-figure.mjs {name} (its file in tools/cave-rooms/figures/)')
    J = json.load(open(base + '.json', encoding='utf-8')); b = np.fromfile(base + '.bin', np.uint8)
    n, m = J['vertices'], J['triangles']
    P = np.frombuffer(b, np.float32, n * 3, 0).reshape(n, 3).copy()
    N = np.frombuffer(b, np.float32, n * 3, n * 12).reshape(n, 3).copy()
    T = np.frombuffer(b, np.uint32, m * 3, n * 24).reshape(m, 3).astype(np.int64)
    lo = np.array(J['box'][:3], np.float64) - FIG_PAD; hi = np.array(J['box'][3:], np.float64) + FIG_PAD
    g = [lo[a] + np.arange(int(math.ceil((hi[a] - lo[a]) / FIG_CELL)) + 1) * FIG_CELL for a in range(3)]
    shape = tuple(len(q) for q in g)
    A, B, C = P[T[:, 0]].astype(np.float64), P[T[:, 1]].astype(np.float64), P[T[:, 2]].astype(np.float64)
    # inside or out: lines along each axis through the grid's spots (a hair off them, so none runs along an edge)
    votes = np.zeros(shape, np.int8)
    for a in range(3):
        b_, c_ = [q for q in range(3) if q != a]
        gb, gc = g[b_] + 1.37e-7, g[c_] + 2.91e-7
        tb = np.stack([A[:, b_], B[:, b_], C[:, b_]], 1); tc = np.stack([A[:, c_], B[:, c_], C[:, c_]], 1); ta = np.stack([A[:, a], B[:, a], C[:, a]], 1)
        i0 = np.clip(np.searchsorted(gb, tb.min(1)), 0, len(gb)); i1 = np.clip(np.searchsorted(gb, tb.max(1), 'right'), 0, len(gb))
        k0 = np.clip(np.searchsorted(gc, tc.min(1)), 0, len(gc)); k1 = np.clip(np.searchsorted(gc, tc.max(1), 'right'), 0, len(gc))
        cnt = np.maximum(i1 - i0, 0) * np.maximum(k1 - k0, 0)
        tri = np.repeat(np.arange(m), cnt); off = np.arange(cnt.sum()) - np.repeat(np.cumsum(cnt) - cnt, cnt)
        wi = (i1 - i0)[tri]; ii = i0[tri] + off % wi; kc = k0[tri] + off // wi
        pb, pc = gb[ii], gc[kc]
        b0, b1, b2 = tb[tri].T; c0, c1, c2 = tc[tri].T
        den = (b1 - b0) * (c2 - c0) - (b2 - b0) * (c1 - c0)
        good = np.abs(den) > 1e-14; den = np.where(good, den, 1.0)
        w1 = ((pb - b0) * (c2 - c0) - (b2 - b0) * (pc - c0)) / den
        w2 = ((b1 - b0) * (pc - c0) - (pb - b0) * (c1 - c0)) / den
        hit = good & (w1 >= 0) & (w2 >= 0) & (w1 + w2 <= 1)
        at = (ta[tri, 0] * (1 - w1 - w2) + ta[tri, 1] * w1 + ta[tri, 2] * w2)[hit]
        ev = np.zeros((len(gb), len(g[a]) + 1, len(gc)), np.int32)
        np.add.at(ev, (ii[hit], np.searchsorted(g[a], at), kc[hit]), 1)
        odd = (np.cumsum(ev, 1)[:, :-1] % 2).astype(np.int8)                 # (crossings before each spot along the line)
        votes += np.moveaxis(odd, (0, 1, 2), (b_, a, c_))
    inside = votes >= 2
    # what of the outside it shuts in on the floor (under the floor counts as shut): air not reached from the grid's sides or top
    shut = inside.copy(); shut[:, :np.searchsorted(g[1], 0.0), :] = True
    lab, _ = ndi.label(~shut)
    reached = np.unique(np.concatenate([lab[0].ravel(), lab[-1].ravel(), lab[:, -1].ravel(), lab[:, :, 0].ravel(), lab[:, :, -1].ravel()]))
    hollow = (lab > 0) & ~np.isin(lab, reached)
    # the hollow's faces: a cell over them (on the side they face) is in it
    fn = np.cross(B - A, C - A); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
    q = ((A + B + C) / 3 + fn * FIG_CELL - lo) / FIG_CELL
    seen = ndi.map_coordinates(hollow.astype(np.float32), q.T, order=1, mode='nearest') < 0.5
    A, B, C = A[seen], B[seen], C[seen]
    # points strewn over its faces, each face as finely as its longest edge needs
    k = np.maximum(1, np.ceil(np.max([np.linalg.norm(B - A, axis=1), np.linalg.norm(C - B, axis=1), np.linalg.norm(A - C, axis=1)], 0) / (FIG_CELL / 3))).astype(np.int64)
    pts = []
    for kk in np.unique(k):
        i, j = np.meshgrid(np.arange(kk + 1), np.arange(kk + 1), indexing='ij'); ok = i + j <= kk
        wa, wb = (i[ok] / kk)[None, :, None], (j[ok] / kk)[None, :, None]
        sel = k == kk
        pts.append((A[sel][:, None] * (1 - wa - wb) + B[sel][:, None] * wa + C[sel][:, None] * wb).reshape(-1, 3))
    tree = cKDTree(np.concatenate(pts))
    G = np.stack(np.meshgrid(*g, indexing='ij'), -1).reshape(-1, 3)
    dist, _ = tree.query(G, distance_upper_bound=FIG_BAND * FIG_CELL, workers=-1)
    del G
    dist = dist.reshape(shape); far = ~np.isfinite(dist)
    dist[far] = ((FIG_BAND - 0.5) * FIG_CELL + ndi.distance_transform_edt(far, sampling=FIG_CELL))[far]
    # A HOLLOW INSIDE IT, OPEN TO THE AIR AT ONE PLACE (since 30 Nov 2026, her guardian: a closed skin with nothing but air
    # inside, reached through its hood's face; the bake read it as air, and she walked into its robe): to her, her camera
    # and the light a statue is stone all through. Air with its stone along all six ways out of it (along x, y and z, both
    # ways; under it, the floor) is stone, where it is a hollow of FIG_WALLED of its own stone or more (small pockets, as
    # between the moon goddess's arms, stay as they were); what sees out along any of them stays air (its hood's face, a
    # fold). Its faces are all kept (a few may be seen). In that stone and near it, how far inside a spot is comes from the
    # grid (how far to the air) where its nearest face is much nearer than that: the hollow's own wall, inside the stone now
    solid = inside | hollow
    walled = (np.arange(shape[1]) >= np.searchsorted(g[1], 0.0))[None, :, None] & ~solid
    for a in range(3):
        c = np.cumsum(solid, axis=a, dtype=np.int32)
        walled &= (np.take(c, [-1], axis=a) - c) > 0                         # (its stone further along)
        if a != 1:
            walled &= (c - solid) > 0                                       # (and back along: under it, the floor)
    lab, nlab = ndi.label(walled)
    big = np.nonzero(np.bincount(lab.ravel())[1:] >= FIG_WALLED * solid.sum())[0] + 1
    walled = np.isin(lab, big) if len(big) else np.zeros_like(walled)
    del lab
    if walled.any():
        solid = solid | walled
        deep = (ndi.distance_transform_edt(solid) - 0.5) * FIG_CELL
        near = ndi.binary_dilation(walled, iterations=FIG_BAND + 2) & solid
        dist = np.where(near & (deep > dist + FIG_CELL), deep, dist)
    sd = np.where(solid, -dist, dist).astype(np.float32)
    FIGURES[name] = {'P': P, 'N': N, 'T': T[seen], 'J': J, 'sd': sd, 'lo': lo.astype(np.float32)}
    log(f'figure {name}: {int(seen.sum())} triangles ({m - int(seen.sum())} of a hollow under its foot left out); its distance on a grid of '
        f'{" x ".join(str(v) for v in shape)} ({int(((votes == 1) | (votes == 2)).sum())} spots where one line of three disagreed; {int(hollow.sum())} in the hollow'
        f'{f"; {int(walled.sum())} of air walled in inside it made stone" if walled.any() else ""})')
    return FIGURES[name]


def figure_frame(s):
    # a figure's place: its height, and the way its own +x (across it: its left) and +z (the way it faces) lie in the room
    t = math.radians(s.get('turn', 0))
    return float(s.get('high', 24.0)), (math.sin(t), -math.cos(t)), (math.cos(t), math.sin(t))


def figure_at(s, p):
    # a point of a figure's own frame (1 high) -> where it is in the room, [x, y, z]
    H, ex, ez = figure_frame(s)
    return [s['at'][0] + H * (p[0] * ex[0] + p[2] * ez[0]), s['floor'] + H * p[1], s['at'][1] + H * (p[0] * ex[1] + p[2] * ez[1])]


def figure_sd(s, X, Y, Z):
    # A STATUE MODELLED ELSEWHERE (the header's "figure"): how far outside it spots are (m), read off its own grid (past
    # the grid: the grid's edge and how far past it). Its foot runs on under its floor, unseen, FIG_UNDER m (as a statue's
    # foot is drawn down into its floor): just over its floor and under it, its foot's own cross-section there. What is a
    # wall to her is read a little under the floor (the floor map's spans, 0.3 m down): without that, the floor between
    # the room's rock (INSET in) and its own face was a floor, and she walked into its foot (on the stair of the moon's
    # summit, where its foot is low)
    G = figure_of(s['name']); H, ex, ez = figure_frame(s)
    X, Y, Z = np.broadcast_arrays(X, Y, Z); shape = X.shape
    dx, dz = (X.ravel() - s['at'][0]) / H, (Z.ravel() - s['at'][1]) / H
    v = (Y.ravel() - s['floor']) / H
    low = v < 2 * FIG_CELL
    q = np.stack([dx * ex[0] + dz * ex[1], np.where(low, 2 * FIG_CELL, v), dx * ez[0] + dz * ez[1]], 1).astype(np.float32)
    n = np.array(G['sd'].shape, np.float32)
    f = (q - G['lo']) / FIG_CELL
    fc = np.clip(f, 0, n - 1)
    d = ndi.map_coordinates(G['sd'], fc.T, order=1, mode='nearest') + np.linalg.norm(f - fc, axis=1) * FIG_CELL
    d = np.where(low, np.maximum(d, -v - FIG_UNDER / H), d)              # (past FIG_UNDER under it: no more of it)
    return (d * H).reshape(shape).astype(np.float32)


def figure_mesh(s):
    # a figure's own triangles stood in the room: its points, their normals, its triangles (wound to face the air)
    G = figure_of(s['name']); H, ex, ez = figure_frame(s)
    R = np.array([[ex[0], 0, ez[0]], [0, 1, 0], [ex[1], 0, ez[1]]], np.float64)      # (its x, y, z -> the room's: a turn, not a mirror)
    V = (G['P'].astype(np.float64) @ R.T * H + np.array([s['at'][0], s['floor'], s['at'][1]])).astype(np.float32)
    Nn = (G['N'].astype(np.float64) @ R.T).astype(np.float32)
    return V, Nn, G['T'].copy()


FIG_RAYS = 24                 # (a figure's hollows: rays from each of its points over the half of the sky its face looks into)
FIG_RAY = 3.0                 # (m, at 19 m high: how far a ray looks for its own stone)
FIG_SHUT = 1.6                # (how its light falls off with the share of its rays that meet it: figure_shade)


def figure_shade(s, P, Nn):
    # A FIGURE'S OWN DARK (its "hollows", the header's "figure"; since 30 Nov 2026, her guardian at the guardians' gate:
    # the hollow of its hood dark, as the kit's hooded statue's is, and old stone dark in its creases): how shut in each
    # point is by its own shape, which the room's rock never knows (carved at 0.4 m, the figure in it 0.3 m thinner: a
    # hood, a fold, the gap under an arm are gone there). FIG_RAYS rays from just off its face over the half of the sky the
    # face looks into (more of them near straight out, as light falls), each followed along its own distance a sphere at
    # a time, to FIG_RAY m; of the share that meets its stone, raised to FIG_SHUT (a face that sees a little of itself, as
    # a broad fold of a cloak does, keeps nearly all its light; the shut in, a hood's hollow, a deep crease, lose most of
    # it), "hollows" is the share of its light it loses (wholly shut in: "hollows" itself). Its own shape only: the floor
    # and the room's rock are the room's light's. Left out, 0: all of its light (the moon goddesses, as before)
    k = float(s.get('hollows', 0.0))
    if k <= 0:
        return np.ones(len(P), np.float32)
    sc = float(s.get('high', 24.0)) / 19.0
    reach, lift, near = FIG_RAY * sc, 0.08 * sc, 0.03 * sc      # (a ray starts `lift` off the face along its normal: a ray
    i = np.arange(FIG_RAYS) + 0.5                                # skimming its own flat face would meet it at once)
    r = np.sqrt(i / FIG_RAYS); a = i * math.pi * (3 - math.sqrt(5))                  # (a spiral over the half sky, by the cosine)
    local = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)
    n = Nn.astype(np.float64); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    t = np.where(np.abs(n[:, 1:2]) < 0.9, np.cross(n, [0.0, 1.0, 0.0]), np.cross(n, [1.0, 0.0, 0.0]))
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12
    b = np.cross(n, t)
    O = P.astype(np.float64) + n * lift
    met = np.zeros(len(P), np.float32)
    for lx, ly, lz in local:
        D = t * lx + b * ly + n * lz
        far = np.zeros(len(P)); hit = np.zeros(len(P), bool); go = np.ones(len(P), bool)
        for _ in range(24):
            if not go.any():
                break
            q = O[go] + D[go] * far[go, None]
            d = figure_sd(s, q[:, 0], q[:, 1], q[:, 2])
            idx = np.nonzero(go)[0]
            hit[idx[d < near]] = True
            far[idx] += np.maximum(d, near)
            go[idx] = (d >= near) & (far[idx] < reach)
        met += hit
    return (1.0 - k * (met / FIG_RAYS) ** FIG_SHUT).astype(np.float32)


def stone_sd(kind, s, X, Y, Z):
    # how far outside a piece of stone spots are (m; under 0: inside it): on the room's grid, or at any points
    if kind == 'arcade':
        return arcade_sd(s, X, Y, Z)
    if kind == 'statue':
        return statue_sd(s, X, Y, Z)
    if kind == 'maiden':
        return maiden_sd(s, X, Y, Z)
    if kind == 'warrior':
        return warrior_sd(s, X, Y, Z)
    if kind == 'rose':
        return rose_sd(s, X, Y, Z)
    if kind == 'spire':
        return spire_sd(s, X, Y, Z)
    if kind == 'figure':
        return figure_sd(s, X, Y, Z)
    if kind == 'rails':                               # (a way's rails alone: what of it is a wall to her)
        return rails_sd(s, X, Y, Z)
    if kind == 'way':
        out = None
        for a, b, d, f, own in way_parts(s['path'] if 'path' in s else helix_path(s['helix']), X, Z, round_ends=False):
            d = np.where(own, d, 1e3)
            if float(s.get('steps', 0)) > 0 and sloped(a, b):
                f = f - UNDER
            sl = np.maximum(np.maximum(d - s['wide'] / 2, Y - f), (f - s.get('thick', 0.8)) - Y)
            out = sl if out is None else np.minimum(out, sl)
        if s.get('rails'):
            out = np.minimum(out, rails_sd(s, X, Y, Z))
        return out
    if kind == 'pillar':
        cx, cz = s['at']
        out = np.maximum(np.maximum(np.hypot(X - cx, Z - cz) - s['r'], s['from'] - Y), Y - s['to'])
        if s.get('inner'):                            # (a ring: a basin's rim, a kerb, a round step)
            out = np.maximum(out, s['inner'] - np.hypot(X - cx, Z - cz))
        return out
    if kind == 'rib':
        return rib_sd(s, X, Y, Z)
    if kind == 'round':                               # (a round flight, a kerb, a basin: rings round one middle, one piece)
        cx, cz = s['at']; d = np.hypot(X - cx, Z - cz); out = None
        for q in s['rings']:
            ring = np.maximum(np.maximum(d - q[0], s['from'] - Y), Y - q[1])
            if len(q) > 2 and q[2] > 0:
                ring = np.maximum(ring, q[2] - d)
            out = ring if out is None else np.minimum(out, ring)
        return out
    if kind == 'block':
        bx0, by0, bz0, bx1, by1, bz1 = s['box']
        return np.maximum(np.maximum(np.abs(X - (bx0 + bx1) / 2) - (bx1 - bx0) / 2, np.abs(Y - (by0 + by1) / 2) - (by1 - by0) / 2), np.abs(Z - (bz0 + bz1) / 2) - (bz1 - bz0) / 2)
    raise SystemExit(f'no such stone: {kind}')


def shut_sd(P):
    # how far outside the pieces that are walls to her points are (m; 9: none). A fine piece stands INSET in the field, its
    # own mesh that much further out: counted to there
    out = np.full(len(P), 9.0, np.float32)
    for kind, s in SHUT:
        if (kind, s) not in FINE:
            out = np.minimum(out, stone_sd(kind, s, P[:, 0], P[:, 1], P[:, 2]))
    return np.minimum(out, fine_sd(P) - 0.25) if FINE else out


def laid_sd(P, rounds=True):
    # how far outside the room's laid stone points are (m; under 0: in it): each piece's own distance at the very
    # point, so its edge against the rock is where it was drawn, to the centimetre (not read off the grid). rounds=False:
    # the laid stone of the room's own mesh (FM): not counting the round pieces nor the fine ones (the room's mesh is
    # made without them: the floor at a stand's foot, under a statue, behind a round window's tracery is floor or wall)
    out = np.full(len(P), 9.0, np.float32)
    for kind, s in LAID:
        if not rounds and (kind == 'round' or kind in FINE_KINDS):
            continue
        out = np.minimum(out, stone_sd(kind, s, P[:, 0], P[:, 1], P[:, 2]))
    for s in BREACHES:                                # (a bite's own face is the laid stone's face there)
        out = np.maximum(out, -breach_sd(s, P[:, 0], P[:, 1], P[:, 2]))
    return out


# FM: the field the room's own mesh is made from, when it has round pieces (since 30 Nov 2026, the moon cathedral). A
# round piece's faces are its own (round_faces, laid crisp); in the room's mesh it was a lumpy thing of cells, so that was
# cut away round it (0.3 m), and the floor with it: a hole round the foot of every stand, kerb and pier, dark as the void
# under the floor (a jagged dark ring at each, close up). So the room's mesh is made from the field as it would be without
# them (the same field, every other piece laid in it as in F): the floor runs on under a round piece, hidden by its own
# faces. Everything else reads F, with them: where she walks, the water, the light and its shadows. A room without a
# round piece: no FM, as it was, to the byte.
# EVERY FINE PIECE TOO (a statue, a moon maiden, a warrior, a round window's tracery, a pinnacle, a figure: FINE_KINDS),
# since 1 Dec 2026. The room's mesh was made with each in it (INSET thinner) and then cut away, a triangle at a time,
# wherever a triangle's middle was inside the piece's distance; its own faces were to cover the cut. They never quite
# did: a triangle of the room's 0.4 m cells across the piece's edge went whole, its outer part with it, and a figure's
# distance is its filled shape (its walled air, its foot's cross-section run down to the floor), wider at the floor than
# its own faces. So round the foot of every one, holes into the void, black, in teeth: 540 m of the rock's edge open to
# the air in the six rooms that had them (the user, of her warrior kings' feet: "เห็นเป็นหลายจุดมากพื้นมันทะลุ"; then "มี
# หลายจุดเลยที่เป็นแบบนี้ จะแก้ต้นเหตุยังไง"). So none of them is in FM: the floor, a plinth's top, the wall behind a statue's
# back and round a window's tracery run on whole under and behind it, and nothing of the room's mesh is cut away round
# it; its own faces end a little inside the room's rock (below). To her, her camera, the water and the light it is in F
# as before (INSET thinner). tools/check-cave-level.mjs looks for any hole of the kind in every room of the kit
FM = None
for piece in D.get('stone', []):
    (kind, s), = piece.items()
    if (kind == 'round' or kind in FINE_KINDS) and FM is None:
        FM = F.copy()
    if kind == 'way':
        path = s['path'] if 'path' in s else helix_path(s['helix'])
        rise = float(s.get('steps', 0))
        if rise > 0:
            STEPPED.append((path, s['wide'], rise))
        head = None
        for a, b, d, f, own in way_parts(path, GX, GZ, round_ends=False):
            d = np.where(own, d, 1e3)
            if rise > 0 and sloped(a, b):
                f = f - UNDER
            h = np.maximum(np.maximum(d - (s['wide'] / 2 + 0.15), f - GY), GY - (f + s.get('room', 3.2)))
            head = h if head is None else np.minimum(head, h)
        F = np.minimum(F, head)                      # the air over the way
        if FM is not None:
            FM = np.minimum(FM, head)
    if kind == 'breach':                             # (a bite: taken out of whatever is there, only the block round it worked out)
        r = s['r']; rx, ry, rz = r if isinstance(r, list) else (r, r, r); cx, cy, cz = s['at']; m = 1.2
        i0, i1 = max(0, int((cx - rx - m - X0) / CELL)), min(NX, int((cx + rx + m - X0) / CELL) + 2)
        l0, l1 = max(0, int((cy - ry - m - Y0) / CELL)), min(NY, int((cy + ry + m - Y0) / CELL) + 2)
        j0, j1 = max(0, int((cz - rz - m - Z0) / CELL)), min(NZ, int((cz + rz + m - Z0) / CELL) + 2)
        F[i0:i1, l0:l1, j0:j1] = np.minimum(F[i0:i1, l0:l1, j0:j1], np.broadcast_to(breach_sd(s, GX[i0:i1], GY[:, l0:l1], GZ[:, :, j0:j1]), (i1 - i0, l1 - l0, j1 - j0)))
        if FM is not None:
            FM[i0:i1, l0:l1, j0:j1] = np.minimum(FM[i0:i1, l0:l1, j0:j1], np.broadcast_to(breach_sd(s, GX[i0:i1], GY[:, l0:l1], GZ[:, :, j0:j1]), (i1 - i0, l1 - l0, j1 - j0)))
        BREACHES.append(s)
        continue
    if kind in FINE_KINDS:                           # (a fine piece: in the field inset, only the block round it worked out; not in FM)
        bx0, by0, bz0, bx1, by1, bz1 = fine_box(kind, s, 0.4)
        i0, i1 = max(0, int((bx0 - X0) / CELL)), min(NX, int((bx1 - X0) / CELL) + 2)
        l0, l1 = max(0, int((by0 - Y0) / CELL)), min(NY, int((by1 - Y0) / CELL) + 2)
        j0, j1 = max(0, int((bz0 - Z0) / CELL)), min(NZ, int((bz1 - Z0) / CELL) + 2)
        sd = np.broadcast_to(stone_sd(kind, s, GX[i0:i1], GY[:, l0:l1], GZ[:, :, j0:j1]), (i1 - i0, l1 - l0, j1 - j0))
        F[i0:i1, l0:l1, j0:j1] = np.maximum(F[i0:i1, l0:l1, j0:j1], -(sd + INSETS.get(kind, INSET)))
        FINE.append((kind, s)); LAID.append((kind, s)); SHUT.append((kind, s))
        continue
    sd = np.broadcast_to(stone_sd(kind, s, GX, GY, GZ), F.shape)
    F = np.maximum(F, -sd)                           # the stone itself
    if FM is not None and kind != 'round':
        FM = np.maximum(FM, -sd)
    if s.get('built'):
        LAID.append((kind, s))
    if kind == 'round':
        ROUNDS.append(s)
    if s.get('wall') and kind != 'way':
        SHUT.append((kind, s))
    if kind == 'way' and s.get('rails'):             # (a way's rails: a wall to her, the way itself a floor)
        SHUT.append(('rails', s))
# round an open mouth the rock is the underground's own (the same from whichever room it is baked): a straight throat of
# the mouth's width and height, a tunnel's own section, eased into this room's rock before it; past the plane, nothing else
for m in OPEN:
    lat = np.abs((GZ - m['at'][2]) if m['axis'] == 0 else (GX - m['at'][0]))
    w, h = m.get('wide', 3.2), m.get('high', 3.2)
    roof = m['at'][1] + h * (1 - 0.3 * np.clip(lat / (w / 2), 0, 1) ** 2)
    throat = np.maximum(np.maximum(lat - w / 2, m['at'][1] - GY), GY - roof)
    near_ = mouth_near(m, GX, GY, GZ, THROAT + 1.6, 2.0, 2.0)
    F = (F + (throat - F) * near_).astype(np.float32)
    if FM is not None:
        FM = (FM + (throat - FM) * near_).astype(np.float32)
    del near_
# the block's own faces are rock: the mesh is closed
for ax in range(3):
    for side in (0, -1):
        sl = [slice(None)] * 3; sl[ax] = side
        F[tuple(sl)] = np.maximum(F[tuple(sl)], 0.5)
        if FM is not None:
            FM[tuple(sl)] = np.maximum(FM[tuple(sl)], 0.5)

ORG = np.array([X0, Y0, Z0], np.float32)


def at_field(A, P, order=1):
    # a grid's value at points (n, 3)
    return ndi.map_coordinates(A, ((P - ORG) / CELL).T, order=order, mode='nearest')


# ---------------------------------------------------------------- the light: the dark's own, and the lamps (with shadows)
AMBIENT = np.array(D.get('ambient', [0.085, 0.11, 0.15]), np.float32)
LAMPS = []
SKIES = []                    # the light of a sky the cave does not have: from one side everywhere, shadowed only by what stands near
for piece in D.get('lights', []):
    (kind, s), = piece.items()
    if kind == 'sky':
        v = np.array(s['from'], np.float32)
        col = s.get('colour', 'white')
        SKIES.append({'from': [float(c) for c in v / np.linalg.norm(v)], 'colour': COLOURS[col] if isinstance(col, str) else col, 'reach': float(s.get('reach', 16)), 'power': float(s.get('power', 1)),
                      **({'shade': float(s['shade'])} if 'shade' in s else {})})
        continue
    if kind != 'lamp':
        raise SystemExit(f'no such light: {kind}')
    col = s.get('colour', 'blue')
    LAMPS.append({'at': [float(v) for v in s['at']], 'colour': COLOURS[col] if isinstance(col, str) else col, 'reach': float(s.get('reach', 8)), 'power': float(s.get('power', 1)),
                  **({'fire': float(s['fire'])} if s.get('fire') else {}), **({'orb': False} if s.get('orb') is False else {}),
                  **({'orb': float(s['orb'])} if type(s.get('orb')) in (int, float) else {})})


def lamp_light(P, Nn=None):
    # the lamps' light at points: on a face (Nn: its normals) or in the air; each lamp's shadow walked through the rock
    out = np.zeros((len(P), 3), np.float32)
    for lamp in LAMPS:
        L = np.array(lamp['at'], np.float32) - P
        dist = np.linalg.norm(L, axis=1) + 1e-6
        k = dist / (lamp['reach'] * 2.0)
        s = np.clip(1 - np.clip(k, 0, 1) ** 2 * (3 - 2 * np.clip(k, 0, 1)), 0, 1) / (1 + 9 * k * k) * lamp['power']
        lit = s > 0.004
        if not lit.any():
            continue
        Pl, Ld, dl = P[lit], (L[lit] / dist[lit, None]), dist[lit]
        sh = np.ones(len(Pl), np.float32)
        start = Pl + (Nn[lit] * 0.3 if Nn is not None else 0)
        for i in range(1, 33):                       # 32 steps from the point to the lamp: how near the rock comes to the line
            t = dl * (i / 33.0)
            sh = np.minimum(sh, np.clip(0.35 + 6.0 * (-at_field(F, start + Ld * t[:, None])) / np.maximum(t, 0.4), 0, 1))
        face = np.clip((Nn[lit] * Ld).sum(1) * 0.8 + 0.2, 0, 1) if Nn is not None else 1.0
        out[lit] += np.array(lamp['colour'], np.float32)[None, :] * (s[lit] * sh * face)[:, None]
    for sky in SKIES:
        # from one side, everywhere; its shadow walked `reach` metres toward it (what stands near shades a spot: a stone, a
        # hill's far side, an arch, a wall's foot; the roof far overhead does not), fainter the further off the rock is
        S = np.array(sky['from'], np.float32); n = int(math.ceil(sky['reach'] / 0.45))
        start = P + (Nn * 0.3 if Nn is not None else 0)
        sh = np.ones(len(P), np.float32)
        for i in range(1, n + 1):
            t = sky['reach'] * i / n
            near = np.clip(0.35 + 5.0 * (-at_field(F, start + S[None, :] * t)) / max(t, 0.5), 0, 1)
            sh = np.minimum(sh, 1 - (1 - near) * (1 - max(0.0, (t / sky['reach'] - 0.6) / 0.4)))
        if 'shade' in sky:                           # (a shadow that keeps some of the light: lighter shadows)
            sh = 1 - np.float32(sky['shade']) * (1 - sh)
        face = np.clip((Nn * S[None, :]).sum(1) * 0.75 + 0.25, 0, 1) if Nn is not None else 1.0
        out += np.array(sky['colour'], np.float32)[None, :] * (sky['power'] * sh * face)[:, None]
    return out


# ---------------------------------------------------------------- the mesh
verts, faces, normals, _ = measure.marching_cubes(F if FM is None else FM, 0.0, spacing=(CELL, CELL, CELL))
verts = (verts + ORG).astype(np.float32)
# (faces wound so they face the air: against the field's rise)
fn = np.cross(verts[faces[:, 1]] - verts[faces[:, 0]], verts[faces[:, 2]] - verts[faces[:, 0]])
if (fn * normals[faces[:, 0]]).sum() < 0:
    faces = faces[:, ::-1]
normals = normals.astype(np.float32)
normals /= np.linalg.norm(normals, axis=1, keepdims=True) + 1e-9
# SMOOTH: a room lit by a sky. The user's phone, the green hall, 29 Nov 2026: rows of upright ripples on the lit walls
# and teeth along a shadow's edge ("ยังเหลือเป็นคลื่นอยู่เลย เราทำ SDF ไม่ละเอียดเหรอ"). She was right in part. (1) Where a
# hall's wall turns into its dome the field is far steeper and more curved than a cell can carry (hall_sd: the roof's
# height falls metres in the last cell before the rim), so marching cubes sets each point a few centimetres off, one way
# then the other, at every plane of the lattice the wall crosses: upright steps about a metre apart, the facing 5° either
# way. Too small to see as shape (lit flat, nothing shows), but a light from one side makes a comb of them, and the rim
# and the sprite's lamp read the same normals. (2) The light is kept at the mesh's points, 0.4 m apart: a shadow's edge
# falls between two, so along a wall it is a row of teeth. So here the normals are the field's own slope, the field eased
# over a cell first (the points stay where they are), and the baked light is eased over each point's neighbours
# (light_on, below). A room without a sky: as it was, to the byte. (The cure in the rock itself, not done: the dome
# written as a round field, one with the wall; it would move a hall's walls where its folds are deep.)
# A room lit by lamps alone may ask for it too ("smooth": true): a hall lit hard from below and from the side, by fire
# (the throne hall, 30 Nov 2026), shows the same comb near each strong light. Left out: as it was, to the byte.
SMOOTH = bool(SKIES) or bool(D.get('smooth'))
if SMOOTH:
    soft = ndi.gaussian_filter((F if FM is None else FM).astype(np.float32), 1.2)
    slope = np.stack([at_field(g, verts) for g in np.gradient(soft, CELL)], 1).astype(np.float32); del soft
    size = np.linalg.norm(slope, axis=1)
    eased = -slope / (size[:, None] + 1e-9)
    ok = (size > 1e-3) & ((eased * normals).sum(1) > 0.3)        # (a blade thinner than the easing: its own normal kept)
    # SHARP: a ledge of layered rock (ledge_sd) is edges meant to be seen, each layer's lit top and shaded face; eased,
    # they blur into one smooth lump. Nor may the mesh keep its own normals there: on a sloping face (an arch's) they
    # show the lattice's planes as rungs, the ripple SMOOTH cures. So on a ledge's face the normals are its own shape's
    # slope (ledge_sd read either side of each point: sharp, and no lattice in them), fading into the room's over
    # 0.15..0.5 m off its face (where it meets a wall or a roof). A room without a ledge: as it was, to the byte
    LEDGES = [s for piece in D.get('terrain', []) + D.get('stone', []) for kind, s in piece.items() if kind == 'rib' and s.get('shape') == 'ledge']
    if LEDGES:
        lsd = lambda P: np.min([ledge_sd(s, P[:, 0], P[:, 1], P[:, 2]) for s in LEDGES], axis=0)
        on = np.abs(lsd(verts)) < 0.5
        Pn = verts[on]; h = 0.12
        grad = np.stack([lsd(Pn + o) - lsd(Pn - o) for o in np.eye(3, dtype=np.float32) * h], 1)
        own = grad / (np.linalg.norm(grad, axis=1, keepdims=True) + 1e-9)
        k = np.zeros(len(verts), np.float32); k[on] = np.clip(1 - (np.abs(lsd(Pn)) - 0.15) / 0.35, 0, 1)
        k *= ok
        mixed = eased.copy(); mixed[on] = eased[on] + (own - eased[on]) * k[on, None]
        eased = mixed / (np.linalg.norm(mixed, axis=1, keepdims=True) + 1e-9); del mixed, grad, own
    normals = np.where(ok[:, None], eased, normals).astype(np.float32); del slope, eased
    # LAID STONE in a room lit by a sky (since 29 Nov 2026, the guardians' gate): a wall's face is flat and its corners are
    # corners. Eased, as the rock's are, a great wall is a pillow; left to the mesh, its faces show the lattice. So on laid
    # stone the normals are its own shape's slope (each piece's own distance read either side of the point: flat on a face,
    # turning at an edge, no lattice in them). A room without a sky, or without laid stone: as it was, to the byte
    if LAID:
        rr_ = FM is None
        d0 = laid_sd(verts, rr_); on = d0 < 0.2
        if on.any():
            Pn = verts[on]; h = 0.05
            grad = np.stack([laid_sd(Pn + o, rr_) - laid_sd(Pn - o, rr_) for o in np.eye(3, dtype=np.float32) * h], 1)
            size = np.linalg.norm(grad, axis=1, keepdims=True)
            k = (np.clip(1 - (d0[on] - 0.08) / 0.12, 0, 1) * (size[:, 0] > 1e-4))[:, None]
            mixed = normals[on] + (grad / (size + 1e-9) - normals[on]) * k
            normals[on] = (mixed / (np.linalg.norm(mixed, axis=1, keepdims=True) + 1e-9)).astype(np.float32)
            del grad, mixed
# (THE ROOM'S OWN MESH IS NEVER CUT, since 1 Dec 2026, but at an open mouth's plane, below: a closed skin between its air
# and its rock. What is laid on it, the steps, the round pieces' treads and risers, the fine pieces' own faces, only adds
# faces over it; what of it they hide stays, unseen, its light taken from its seen neighbours (fill_hidden). It was cut
# away round a round piece where a triangle's middle was 0.25 m inside it, and round a fine piece to its distance: a
# triangle across the piece's edge went whole, and where the piece's faces did not reach as far, one saw through into the
# rock's inside, black: round every statue's and figure's foot, a rose's rim, a pier's shaft where it stands on its base.
# Kept, what is hidden costs 1 % more of the cathedral's triangles, and a cut that knows a hidden triangle for sure is
# more than a cell can say. tools/check-cave-level.mjs looks for any hole in every room of the kit)
if OPEN:
    # at an open mouth the mesh ends on the plane (a cell's triangles never cross it: the plane is one of the lattice's);
    # the next room's begins there, on the very same points
    mid = verts[faces].mean(1); keep = np.ones(len(faces), bool)
    for m in OPEN:
        keep &= m['sign'] * (mid[:, m['axis']] - m['at'][m['axis']]) <= 1e-4
    faces = faces[keep]
    used = np.unique(faces); renum = np.full(len(verts), -1, np.int64); renum[used] = np.arange(len(used))
    verts, normals, faces = verts[used], normals[used], renum[faces]


# ---------------------------------------------------------------- the steps: real ones, laid on a way's slopes
def way_steps(path, wide, rise):
    # the faces of the steps along one way: points, normals, triangles, along (0 a step's back .. 1 its edge), tone (a step's own)
    P = np.array(path, np.float64)
    run = np.concatenate([[0.0], np.cumsum(np.hypot(np.diff(P[:, 0]), np.diff(P[:, 2])))])
    ss = np.arange(0.0, run[-1] + 1e-6, 0.05)
    x, y, z = (np.interp(ss, run, P[:, k]) for k in range(3))
    V, Nn, T, A, Tn = [], [], [], [], []
    rnd = np.random.default_rng(SEED + 31)
    half = wide / 2 + 0.06

    def quad(c, n, along, tone):
        # four corners in order round the face, wound to face n
        c = np.array(c, np.float64); n = np.array(n, np.float64)
        if np.dot(np.cross(c[1] - c[0], c[2] - c[0]), n) < 0:
            c = c[::-1]; along = along[::-1]
        i = len(V)
        V.extend(c.tolist()); Nn.extend([n.tolist()] * 4); A.extend(along); Tn.extend([tone] * 4)
        T.extend([[i, i + 1, i + 2], [i, i + 2, i + 3]])

    slope = np.gradient(y, ss)
    sloped = np.abs(slope) > 0.04
    i = 0
    while i < len(ss):
        if not sloped[i]:
            i += 1; continue
        j = i
        while j + 1 < len(ss) and sloped[j + 1] and (slope[j + 1] > 0) == (slope[i] > 0):
            j += 1
        # one flight, taken from its top down
        idx = np.arange(i, j + 1) if y[i] > y[j] else np.arange(j, i - 1, -1)
        fs, fy, fx, fz = np.abs(ss[idx] - ss[idx[0]]), y[idx], x[idx], z[idx]
        n = max(1, int(round((fy[0] - fy[-1]) / rise)))
        r = (fy[0] - fy[-1]) / n
        at = np.interp(fy[0] - r * np.arange(n + 1), fy[::-1], fs[::-1])        # where the line has come down k rises
        for k in range(n):
            ends = []
            for q in (at[k], at[k + 1]):
                cx, cz = np.interp(q, fs, fx), np.interp(q, fs, fz)
                tx, tz = np.interp(min(q + 0.1, fs[-1]), fs, fx) - np.interp(max(q - 0.1, 0), fs, fx), np.interp(min(q + 0.1, fs[-1]), fs, fz) - np.interp(max(q - 0.1, 0), fs, fz)
                tl = math.hypot(tx, tz) or 1.0; tx, tz = tx / tl, tz / tl
                ends.append(((cx - tz * half, cz + tx * half), (cx + tz * half, cz - tx * half), (tx, tz)))
            (l0, r0, _), (l1, r1, (tx, tz)) = ends
            top = fy[0] - r * k + 0.02
            tone = float(0.5 + 0.22 * (rnd.random() - 0.5))
            quad([[l0[0], top, l0[1]], [r0[0], top, r0[1]], [r1[0], top, r1[1]], [l1[0], top, l1[1]]], [0, 1, 0], [0.0, 0.0, 1.0, 1.0], tone)      # where she treads
            quad([[l1[0], top, l1[1]], [r1[0], top, r1[1]], [r1[0], top - r - 0.02, r1[1]], [l1[0], top - r - 0.02, l1[1]]], [tx, 0, tz], [1.0, 1.0, 0.0, 0.0], tone)   # its front
            for (p0, p1), sgn in (((l0, l1), -1.0), ((r0, r1), 1.0)):                # its two ends
                quad([[p0[0], top, p0[1]], [p1[0], top, p1[1]], [p1[0], top - r - 0.4, p1[1]], [p0[0], top - r - 0.4, p0[1]]], [sgn * tz, 0, -sgn * tx], [0.6, 0.6, 0.6, 0.6], tone)
        i = j + 1
    return V, Nn, T, A, Tn


def round_faces(s):
    # a round piece's faces, laid crisp as a way's steps are: its profile (how high its top is at every distance from its
    # middle: the highest of its rings there) revolved round its middle; every level stretch of it a tread (a flat ring, or
    # a disc in the middle), every rise between two a riser (an upright band, down to its "from" where nothing is beside
    # it) -> points, normals, triangles, along (on a tread 0 where a riser goes up from it, 1 at an edge it drops from; on a
    # riser 1 at its top, 0 at its foot), tone (each tread and the riser up to it a stone of its own)
    cx, cz = s['at']; lo = float(s['from']); R = [(float(q[0]), float(q[1]), float(q[2]) if len(q) > 2 else 0.0) for q in s['rings']]
    top = lambda r: max([q[1] for q in R if q[2] <= r <= q[0]], default=lo)
    brk = sorted({0.0} | {q[0] for q in R} | {q[2] for q in R})
    seg = max(48, int(math.ceil(2 * math.pi * max(q[0] for q in R) / 0.45)))
    an = np.linspace(0.0, 2 * math.pi, seg + 1); co, si = np.cos(an), np.sin(an)
    V, Nn, T, A, Tn = [], [], [], [], []
    rnd = np.random.default_rng(SEED + 37 + int(s.get('seed', 0)))

    def band(p0, p1, n, a0, a1, tone):
        i = len(V)
        for k in range(seg + 1):
            for (r, y), a in ((p0, a0), (p1, a1)):
                V.append([cx + r * co[k], y, cz + r * si[k]]); Nn.append([n[0] * co[k], n[1], n[0] * si[k]]); A.append(a); Tn.append(tone)
        for k in range(seg):
            q = i + 2 * k
            T.extend([[q, q + 1, q + 3], [q, q + 3, q + 2]])

    tones = {}
    for a, b in zip(brk[:-1], brk[1:]):                                  # the treads
        t = top((a + b) / 2)
        if t <= lo + 1e-6 or b - a < 1e-6:
            continue
        tones[(a, b)] = float(0.5 + 0.22 * (rnd.random() - 0.5))
        inner, outer = top(a - 1e-4) if a > 0 else t, top(b + 1e-4)
        band((a, t + 0.02), (b, t + 0.02), (0.0, 1.0), 0.0 if inner > t else 1.0, 0.0 if outer > t else 1.0, tones[(a, b)])
    for r in brk:                                                        # the risers
        if r <= 0:
            continue
        tl, tr = top(r - 1e-4), top(r + 1e-4)
        if abs(tl - tr) < 1e-6:
            continue
        hi_, lo_ = max(tl, tr), min(tl, tr)
        side = [k for k in tones if (k[1] == r if tl > tr else k[0] == r)]
        band((r, hi_ + 0.02), (r, lo_ + 0.02 if lo_ > lo else lo), (1.0 if tl > tr else -1.0, 0.0), 1.0, 0.0, tones[side[0]] if side else 0.5)
    V = np.array(V, np.float32); Nn = np.array(Nn, np.float32); T = np.array(T, np.int64)
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    T = np.where(((fn * Nn[T[:, 0]]).sum(1) < 0)[:, None], T[:, ::-1], T)      # (each face wound to face its way out)
    T = T[np.linalg.norm(fn, axis=1) > 1e-9]                            # (none of no size: a disc's middle)
    return V, Nn, T, np.array(A, np.float32), np.array(Tn, np.float32)


step_along = np.zeros(len(verts), np.float32); step_is = np.zeros(len(verts), np.float32); tone = np.full(len(verts), 0.5, np.float32)
nsteps = 0
rock_faces = faces                                   # (the rock's own, before the steps' faces: what SMOOTH eases the light over)
for path, wide, rise in STEPPED:
    V, Nn, T, A, Tn = way_steps(path, wide, rise)
    if not V:
        continue
    faces = np.concatenate([faces, np.array(T, faces.dtype) + len(verts)])
    verts = np.concatenate([verts, np.array(V, np.float32)]); normals = np.concatenate([normals, np.array(Nn, np.float32)])
    step_along = np.concatenate([step_along, np.array(A, np.float32)]); step_is = np.concatenate([step_is, np.ones(len(V), np.float32)])
    tone = np.concatenate([tone, np.array(Tn, np.float32)])
    nsteps += len(V) // 16
for s in ROUNDS:                                     # (a round piece's own faces, laid as steps are)
    V, Nn, T, A, Tn = round_faces(s)
    faces = np.concatenate([faces, T.astype(faces.dtype) + len(verts)])
    verts = np.concatenate([verts, V]); normals = np.concatenate([normals, Nn])
    step_along = np.concatenate([step_along, A]); step_is = np.concatenate([step_is, np.ones(len(V), np.float32)])
    tone = np.concatenate([tone, Tn])


# what is carved finer than the room's cells (FINE): each piece's own mesh, marching cubes of its own distance at its own
# "fine" m; its normals its shape's slope; what of it is inside other rock (a statue's foot in its block, its back in a
# wall) left out. Marked carved: cave-ground.js gives it worn stone with no joints
carved = np.zeros(len(verts), np.float32); shade = np.ones(len(verts), np.float32)
ncarved = 0
LIT_AT = []                                          # (a figure's points: where their light is taken, (from, to, points))
for kind, s in FINE:
    if kind == 'figure':                             # (a figure modelled elsewhere: its own triangles as they are)
        V, Nn, T = figure_mesh(s)
        log(f"figure {s['name']} at {s['at'][0]:.1f}, {s['at'][1]:.1f}: its cradle at " + ', '.join(f'{v:.2f}' for v in figure_at(s, figure_of(s['name'])['J']['cradle']['at'])))
    else:
        c = float(s.get('fine', 0.1 if kind == 'rose' else 0.2))
        bx0, by0, bz0, bx1, by1, bz1 = fine_box(kind, s)
        ax = [np.arange(a, b + c, c, dtype=np.float32) for a, b in ((bx0, bx1), (by0, by1), (bz0, bz1))]
        S = np.broadcast_to(stone_sd(kind, s, ax[0][:, None, None], ax[1][None, :, None], ax[2][None, None, :]), (len(ax[0]), len(ax[1]), len(ax[2])))
        V, T, _, _ = measure.marching_cubes(np.ascontiguousarray(-S), 0.0, spacing=(c, c, c))
        V = (V + np.array([bx0, by0, bz0], np.float32)).astype(np.float32)
        h = 0.04
        Nn = np.stack([stone_sd(kind, s, *(V + o).T) - stone_sd(kind, s, *(V - o).T) for o in np.eye(3, dtype=np.float32) * h], 1)
        Nn = (Nn / (np.linalg.norm(Nn, axis=1, keepdims=True) + 1e-9)).astype(np.float32)
        fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        flip = (fn * Nn[T[:, 0]]).sum(1) < 0                               # (each face wound to face the air)
        if kind == 'warrior':          # (skimage winds every face the same way: so the most of them say which; by its own corner a
            flip[:] = flip.mean() > 0.5   # face in a crease can be wrong, a hole in the stone; the older pieces bake as before)
        T = np.where(flip[:, None], T[:, ::-1], T)
    # (not what is inside other rock. A figure's read off the room without the fine pieces, FM: in F it is its own filled
    # shape, inset, and its faces inside that, its cloak's inside, its legs behind its boots, were taken away with it.
    # One carved from its own distance is read off F, as it was: its faces are that distance's own)
    T = T[at_field(FM if kind == 'figure' else F, V[T].mean(1)) < 0.12]
    used = np.unique(T); renum = np.full(len(V), -1, np.int64); renum[used] = np.arange(len(used))
    V, Nn, T = V[used], Nn[used], renum[T]
    if kind == 'figure':     # (its faces are large where it is plain: a point at its foot, on the floor, is dark, and was
        # the whole of a step's side with it. So each point's light is taken at the middle of its faces round it, by their size)
        ar = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1)[:, None] / 2
        S = np.zeros((len(V), 3), np.float64); W = np.zeros((len(V), 1), np.float64)
        for c_ in range(3):
            np.add.at(S, T[:, c_], ar * V[T].mean(1)); np.add.at(W, T[:, c_], ar)
        LIT_AT.append((len(verts), len(verts) + len(V), (S / np.maximum(W, 1e-12)).astype(np.float32)))
    faces = np.concatenate([faces, T.astype(faces.dtype) + len(verts)])
    verts = np.concatenate([verts, V]); normals = np.concatenate([normals, Nn])
    step_along = np.concatenate([step_along, np.zeros(len(V), np.float32)]); step_is = np.concatenate([step_is, np.zeros(len(V), np.float32)])
    tone = np.concatenate([tone, np.full(len(V), 0.5, np.float32)]); carved = np.concatenate([carved, np.ones(len(V), np.float32)])
    shade = np.concatenate([shade, statue_shade(s, V) if kind == 'statue' else warrior_shade(s, V) if kind == 'warrior' else figure_shade(s, V, Nn) if kind == 'figure' else np.ones(len(V), np.float32)])
    ncarved += len(T)


def over_mesh(times=2):
    # SMOOTH: a function easing values at the mesh's points over each point's neighbours along the rock's triangles (a
    # step's own points: left as they are), `times` over: about half a metre
    e = np.concatenate([rock_faces[:, [0, 1]], rock_faces[:, [1, 2]], rock_faces[:, [2, 0]]]).astype(np.int64)
    e = np.concatenate([e, e[:, ::-1]]); n = len(verts)
    A = sparse.coo_matrix((np.ones(len(e), np.float32), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    A.data[:] = 1.0                                   # (an edge two triangles share: once)
    A = A + sparse.identity(n, dtype=np.float32, format='csr')
    A = (sparse.diags((1.0 / np.asarray(A.sum(1)).ravel()).astype(np.float32)) @ A).astype(np.float32)

    def ease(v):
        for _ in range(times):
            v = A @ v
        return v.astype(np.float32)
    return ease


def fill_hidden(hidden, times=8):
    # FM: the room's mesh runs on under its round pieces. Its points hidden in one (the floor under a stand's foot, a wall
    # behind a pier) are in the rock (F) and dark, and that dark ran out over the floor round the foot, between the mesh's
    # points and in the easing: a dark diamond round every foot. So a hidden point takes its light from its seen
    # neighbours along the rock's triangles, filled in from the edge inward -> a function doing that to values
    e = np.concatenate([rock_faces[:, [0, 1]], rock_faces[:, [1, 2]], rock_faces[:, [2, 0]]]).astype(np.int64)
    e = np.concatenate([e, e[:, ::-1]]); n = len(verts)
    A = sparse.coo_matrix((np.ones(len(e), np.float32), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    A.data[:] = 1.0

    def fill(v):
        v = v.copy(); known = (~hidden).astype(np.float32)
        for _ in range(times):
            den = A @ known
            todo = (known == 0) & (den > 0)
            if not todo.any():
                break
            num = A @ (v * (known[:, None] if v.ndim == 2 else known))
            v[todo] = num[todo] / (den[todo, None] if v.ndim == 2 else den[todo])
            known[todo] = 1.0
        return v.astype(np.float32)
    return fill


def light_on(P, Nn, ease=None, fill=None):
    # the light on points of the rock's face (Nn: their normals): how open to the room each is (corners and cracks: less),
    # the dark's own light by that, and the lamps' -> (light, open). ease: the mesh's own points in a room lit by a sky;
    # fill: hidden points' light from their seen neighbours (fill_hidden), before it is eased
    op = np.ones(len(P), np.float32)
    for d, w in ((0.5, 0.5), (1.1, 0.3), (2.2, 0.2)):
        op -= w * np.clip((d + at_field(F, P + Nn * d)) / d, 0, 1)
    op = np.clip(op, 0.15, 1)
    lit = AMBIENT[None, :] * (0.35 + 0.65 * op)[:, None] + lamp_light(P, Nn) * (0.5 + 0.5 * op)[:, None]
    if fill is not None:
        lit, op = fill(lit), fill(op)
    if ease is not None:
        lit, op = ease(lit), ease(op)
    if OPEN:                                          # (at an open mouth: the underground's own dim, the same from either room)
        k = at_mouth(P, 4.4)
        lit = lit + (MOUTH_LIGHT[None, :] - lit) * k[:, None]; op = op + (0.6 - op) * k
    return lit.astype(np.float32), op.astype(np.float32)


HIDDEN = None
if FM is not None:                                   # (the rock's own points hidden in a round piece or a fine one shut all round: fill_hidden)
    _rsd = np.full(len(verts), 9.0, np.float32)
    for s_ in ROUNDS:
        _rsd = np.minimum(_rsd, stone_sd('round', s_, verts[:, 0], verts[:, 1], verts[:, 2]))
    if FINE:                                         # (not a figure's: under its cloak's hem the floor is seen, and its dark is its own)
        _rsd = np.minimum(_rsd, fine_sd(verts, closed=True))
    HIDDEN = (step_is == 0) & (carved == 0) & (_rsd < -0.02); del _rsd
_at = verts
if LIT_AT:
    _at = verts.copy()
    for i0_, i1_, S_ in LIT_AT:
        _at[i0_:i1_] = S_
light, open_to = light_on(_at, normals, over_mesh() if SMOOTH else None, fill_hidden(HIDDEN) if HIDDEN is not None and HIDDEN.any() else None)
del _at
if FINE:
    light = light * shade[:, None]                    # (a carved thing's own dark: the hollow of a hood)
if WORN:
    # (by a worn water: the rock under it and a hand over it is wet, and darker: its sand, its shingle, its stones' feet)
    _wl = WETLINE[np.clip(np.round((verts[:, 0] - X0) / CELL).astype(int), 0, NX - 1), np.clip(np.round((verts[:, 2] - Z0) / CELL).astype(int), 0, NZ - 1)]
    _ov = verts[:, 1] - _wl
    _st = ndi.map_coordinates(STONES, [(verts[:, 0] - X0) / CELL, (verts[:, 2] - Z0) / CELL], order=1, mode='nearest') * (np.abs(np.nan_to_num(_ov, nan=99.0)) < 2.2)
    _st = _st * (1 - np.clip((normals[:, 1] - 0.6) / 0.3, 0, 1))          # (their sides: their tops are the room's own, under their moss)
    _st = np.maximum(_st, ndi.map_coordinates(BARE, [(verts[:, 0] - X0) / CELL, (verts[:, 2] - Z0) / CELL], order=1, mode='nearest') * (np.abs(np.nan_to_num(_ov, nan=99.0)) < 1.2))      # (and a rapid's rock)
    light = light * (1 + _st[:, None] * (STONE_LIGHT[None, :] - 1))
    light = light * (1 - WET_DARK * np.where(np.isnan(_wl) | (_ov < -3.0), 0.0, np.clip(1 - (_ov - 0.03) / 0.17, 0, 1)))[:, None].astype(np.float32)
# laid stone or rock: how far outside the laid stone a point of the mesh is (taken a little inside the face: a piece's own
# face is in it), kept as a straight ramp over 0.8 m, half at its very edge: read between the mesh's points it is the
# edge as drawn, and cave-ground.js cuts it there, sharp
# (a round piece's own faces are steps; the room's mesh under and round it (FM) is the floor's, not laid stone)
built = np.maximum(np.maximum(np.clip(0.5 - laid_sd(verts - normals * 0.06, FM is None) / 0.8, 0, 1), step_is), carved)
# MOSS ON LAID STONE (a room with "overgrown"): how much at each of the mesh's points on laid stone. On what faces up: in
# drifts (the underground's own noise), all of it but where she treads, along a way's middle. Down a face: from every top
# edge over it (looked for straight up inside the face, a step at a time: the stone ends there), as far as "hang" m, each
# stretch of the wall its own length, so it hangs in tongues. None under an arch or a soffit. A statue the same: its
# shoulders, its hood, its arms, and down from them
grow = np.zeros(len(verts), np.float32)
OVERGROWN = D.get('overgrown')
if OVERGROWN and LAID:
    amount, hang = float(OVERGROWN.get('amount', 1.0)), float(OVERGROWN.get('hang', 2.4))
    on = np.nonzero((built > 0.5) & (step_is < 0.5))[0]
    Pg, Ng = verts[on], normals[on]
    drift = fbm(Pg[:, 0], Pg[:, 1] * 0.6, Pg[:, 2], WORLD_SEED + 81, 3.1, 2)
    fine = fbm(Pg[:, 0], Pg[:, 1], Pg[:, 2], WORLD_SEED + 83, 0.9, 2)
    top = np.clip((Ng[:, 1] - 0.3) / 0.5, 0, 1)
    worn = np.ones(len(Pg), np.float32)                   # (where she treads: thin along a way's middle)
    for kind, w in LAID:
        if kind != 'way':
            continue
        for a, b, d, f, own in way_parts(w['path'] if 'path' in w else helix_path(w['helix']), Pg[:, 0], Pg[:, 2], round_ends=False):
            near = own & (np.abs(Pg[:, 1] - f) < 0.6)
            worn = np.where(near, np.minimum(worn, np.clip((d - 0.24 * w['wide']) / (0.2 * w['wide']), 0.12, 1)), worn)
    side = np.clip(1 - (np.abs(Ng[:, 1]) - 0.15) / 0.4, 0, 1)
    hand = np.full(len(Pg), 0.3, np.float32)              # (a hand's depth inside the face; a figure's: FIG_DEEP)
    for i0_, i1_, _ in LIT_AT:
        hand[(on >= i0_) & (on < i1_)] = FIG_DEEP
    inside = Pg - Ng * hand[:, None]
    up_to = np.full(len(Pg), 99.0, np.float32)            # how far over the point its stone ends
    for d in np.arange(0.3, hang + 0.31, 0.3):
        q = inside.copy(); q[:, 1] += d
        up_to = np.where((up_to > 90) & (laid_sd(q) > 0.03), d, up_to)
    reach = hang * (0.12 + 0.88 * np.clip(0.5 + 1.1 * fbm(Pg[:, 0] * 1.0, Pg[:, 1] * 0.08, Pg[:, 2] * 1.0, WORLD_SEED + 85, 1.3, 2), 0, 1))
    hung = np.clip(1 - up_to / np.maximum(reach, 0.25), 0, 1)
    patch = np.clip((fbm(Pg[:, 0], Pg[:, 1] * 0.7, Pg[:, 2], WORLD_SEED + 87, 6.5, 2) - 0.16) / 0.3, 0, 1)      # (on a face: a patch here and there)
    g = np.maximum(top * np.clip(0.44 + 1.0 * drift + 0.3 * fine, 0, 1) * worn, side * np.maximum(hung * np.clip(0.85 + 0.5 * drift + 0.35 * fine, 0, 1), 0.62 * patch * (0.8 + 0.4 * fine)))
    grow[on] = np.clip(amount * g * np.clip(0.35 + 1.1 * open_to[on], 0, 1), 0, 1)
    log(f"overgrown: moss on {100 * (grow[on] > 0.5).mean():.0f} % of the laid stone's points")
log(f'mesh: {len(verts)} points, {len(faces)} triangles ({nsteps} steps{f", {ncarved} carved" if ncarved else ""}); light up to {light.max():.2f}')

# ---------------------------------------------------------------- the floor map: every column's spans
Yn = Y0 + np.arange(NY) * CELL
cols = []
K = 1
for i in range(NX):
    for j in range(NZ):
        v = F[i, :, j]; air = v < 0; spans = []
        l = 1
        while l < NY - 1:
            if air[l] and not air[l - 1]:
                m = l
                while m + 1 < NY and air[m + 1]:
                    m += 1
                fl = Yn[l - 1] + CELL * v[l - 1] / (v[l - 1] - v[l])
                ce = Yn[m] + CELL * (-v[m]) / (v[m + 1] - v[m]) if m + 1 < NY else Yn[m]
                if ce - fl >= MIN_AIR:
                    spans.append((fl, ce))
                l = m + 1
            else:
                l += 1
        cols.append(spans); K = max(K, len(spans))
N2 = NX * NZ
fl_map = np.full(K * N2, -32768, np.int16); ce_map = np.full(K * N2, -32768, np.int16)
pts, where = [], []
for k, spans in enumerate(cols):
    for s, (fl, ce) in enumerate(spans):
        fl_map[s * N2 + k] = int(round(fl * 100)); ce_map[s * N2 + k] = int(round(ce * 100))
        pts.append([X0 + (k // NZ) * CELL, fl, Z0 + (k % NZ) * CELL]); where.append(s * N2 + k)
pts = np.array(pts, np.float32); where = np.array(where)
# under steps she walks the slope through their middles (the stone itself lies UNDER lower, the steps up to a rise over it)
raised = np.zeros(len(pts), bool)
for path, wide, rise in STEPPED:
    for a, b, d, f, own in way_parts(path, pts[:, 0], pts[:, 2], round_ends=False):
        if not sloped(a, b):
            continue
        on = own & (d < wide / 2 + 0.1) & (np.abs(pts[:, 1] - (f - UNDER)) < 0.45) & ~raised
        pts[on, 1] += UNDER + rise / 2
        raised |= on
fl_map[where[raised]] = np.round(pts[raised, 1] * 100).astype(np.int16)


# ---------------------------------------------------------------- the water: laid where the rock, as it now is, holds it
def slope_of(D):
    # how steeply a field over the columns changes (per m), from the columns that have it (nan: none), eased over a cell
    # each way (read between the mesh's points, a slope that jumped from cell to cell would crease what is drawn by it)
    ok = ~np.isnan(D); Zf = np.nan_to_num(D)
    g2 = np.zeros(D.shape, np.float32)
    for ax in (0, 1):
        a, b = np.roll(Zf, 1, ax), np.roll(Zf, -1, ax)
        oa, ob = np.roll(ok, 1, ax), np.roll(ok, -1, ax)
        first = [slice(None)] * 2; first[ax] = 0; oa[tuple(first)] = False          # (what np.roll brought round is no neighbour)
        last = [slice(None)] * 2; last[ax] = -1; ob[tuple(last)] = False
        g = np.where(oa & ob, (b - a) / (2 * CELL), np.where(ob, (b - Zf) / CELL, np.where(oa, (Zf - a) / CELL, 0.0)))
        g2 += np.where(ok, g, 0.0) ** 2
    have = ndi.uniform_filter(ok.astype(np.float32), 3, mode='constant')
    return np.where(ok, ndi.uniform_filter(np.where(ok, np.sqrt(g2), 0.0).astype(np.float32), 3, mode='constant') / np.maximum(have, 1e-6), 0.0)


SHEETS = []                   # every water that meets at one height is one sheet: { W: its surface over the columns, flow }
FALLS = []                    # (lip, foot, width, the way it was running)
FEET = []                     # each fall's foam where it lands, how far round: a share of the usual (its stream's "foot": 1 left out)
CURTAINS = []                 # each fall's curtain: the middle it falls round ([x, z]), or None (its stream's "curtain")


def lay(W, flow=None):
    for S in SHEETS:
        both = ~np.isnan(S['W']) & ~np.isnan(W)
        if both.any() and np.abs(S['W'][both] - W[both]).min() < 0.15:
            S['W'] = np.fmax(S['W'], W)
            if flow is not None:
                S['flow'] += flow
            return
    SHEETS.append({'W': W, 'flow': np.zeros((NX, NZ, 2), np.float32) if flow is None else flow})


def pool_water(s):
    level = float(s['level'])
    G, wall = ground_under(np.full((NX, NZ), level, np.float32))
    wet = G < level - 0.005
    i, j = int(round((s['at'][0] - X0) / CELL)), int(round((s['at'][1] - Z0) / CELL))
    if not wet[i, j]:
        raise SystemExit(f"the pool at {s['at']} lies on dry ground (the ground there is at {G[i, j]:.2f}, its level {level}): dig a hollow there, or raise its level")
    lab, _ = ndi.label(wet)
    body = lab == lab[i, j]
    if s.get('worn'):
        body &= s['_inside'] > -1.2                       # (not on down the stream that leaves it over a rapid)
    off = ndi.binary_dilation(np.isnan(G) & ~wall) & body        # (beside air with no ground under it: an edge)
    if off.any():
        a, b = np.argwhere(off)[0]
        raise SystemExit(f"the pool at {s['at']} is not held: at its level ({level}) it runs off an edge at {X0 + a * CELL:.1f}, {Z0 + b * CELL:.1f}: lower its level, or raise the ground there")
    lay(np.where(ndi.binary_dilation(body, iterations=2), level, np.nan).astype(np.float32))
    log(f"  a pool at {s['at']}: {body.sum() * CELL * CELL:.0f} m2, up to {level - np.nanmin(np.where(body, G, np.nan)):.2f} m deep")


def stream_water(s):
    if s.get('worn'):
        # along its line as it was made: its surface as high as the line there, out past its bars (so the ground knows how
        # high it stands beside them); it runs along its line, faster where steeper; foam at each rapid's foot
        M = worn_line(s); pr, Q = M['P'], M['Q']
        m, Dm, Im = WLAND.near_line(Q, float(pr['w'].max()) + M['bar'] + 3.0)
        i, d0 = Im[m], Dm[m]
        W = np.full((NX, NZ), np.nan, np.float32); W[m] = np.where(d0 < pr['w'][i] + M['bar'] + 1.2, M['top'][i], np.nan)
        flow = np.zeros((NX, NZ, 2), np.float32)
        k = np.clip(1 - (d0 - pr['w'][i]) / 0.5, 0, 1) * (0.45 + 6.0 * M['fall'][i])
        flow[m, 0] = k * pr['T'][i, 0]; flow[m, 1] = k * pr['T'][i, 1]
        for a_, b_ in M['rapids']:
            f_ = min(b_ + int(0.3 / WS.DS), len(Q) - 1)
            CHURNS.append((float(Q[f_, 0]), float(M['top'][f_]), float(Q[f_, 1]), float(0.45 + 0.55 * pr['w'][f_])))
        for mth in MOUTHS:
            for end in (s['path'][0], s['path'][-1]):
                if math.hypot(end[0] - mth['at'][0], end[2] - mth['at'][2]) < 2.0 and abs(end[1] - mth['at'][1]) < 1.5:
                    raise SystemExit(f"a worn stream ends at the mouth \"{mth['name']}\": end it in a pool short of the mouth")
        step_ = max(1, int(1.0 / WS.DS)); pick = sorted(set(range(0, len(Q), step_)) | {len(Q) - 1})
        MADE[str(s['_n'])] = {
            'line': [[round(float(Q[k_, 0]), 2), round(float(M['top'][k_]), 3), round(float(Q[k_, 1]), 2)] for k_ in pick],
            'rapids': [[round(float(Q[(a_ + b_) // 2, 0]), 2), round(float(M['top'][(a_ + b_) // 2]), 2), round(float(Q[(a_ + b_) // 2, 1]), 2)] for a_, b_ in M['rapids']]}
        lay(W, flow)
        return
    w, bank = s['wide'], s.get('bank', 0.7)
    W = np.full((NX, NZ), np.nan, np.float32); flow = np.zeros((NX, NZ, 2), np.float32)
    was = None
    for a, b, d, f, own in way_parts(s['path'], X2, Z2):
        run = max(math.hypot(b[0] - a[0], b[2] - a[2]), 1e-6); ux, uz = (b[0] - a[0]) / run, (b[2] - a[2]) / run
        if falling(a, b):
            FALLS.append((a, b, w, (ux, uz) if run > 0.25 or was is None else was)); FEET.append(float(s.get('foot', 1.0)))
            cur = s.get('curtain')
            if cur is not None and not (isinstance(cur, list) and len(cur) == 2 and all(type(v) in (int, float) for v in cur)):
                raise SystemExit(f'a stream\'s "curtain" is the middle its falls fall round, [x, z]: not {cur}')
            CURTAINS.append(None if cur is None else (float(cur[0]), float(cur[1])))
            continue
        was = (ux, uz)
        on = own & (d < w / 2 + bank + 0.4)
        W = np.where(on, f, W)
        k = np.where(on, np.clip(1 - (d - w / 2) / 0.5, 0, 1), 0) * (0.45 + 4.0 * max((a[1] - b[1]) / run, 0))      # (m/s: faster where steeper)
        flow[..., 0] += k * ux; flow[..., 1] += k * uz
    for m in MOUTHS:                                      # (a stream ending at a mouth is the next room's too)
        for end in (s['path'][0], s['path'][-1]):
            if math.hypot(end[0] - m['at'][0], end[2] - m['at'][2]) < 2.0 and abs(end[1] - m['at'][1]) < 1.5:
                if m.get('open'):
                    raise SystemExit(f"a stream ends at the open mouth \"{m['name']}\": water is not yet joined through an open mouth (end it in a pool short of the mouth)")
                m['stream'] = {'level': end[1], 'wide': w}
    if not np.isnan(W).all():                         # (a stream that is all fall, a basin brimming over its rim: no water of its own to lay)
        lay(W, flow)


WATERWAYS = {'pool': pool_water, 'stream': stream_water}
for piece in D.get('waterways', []):
    (kind, s), = piece.items()
    if kind not in WATERWAYS:
        raise SystemExit(f'no such waterway: {kind} (WATERWAYS has: {", ".join(WATERWAYS)})')
    WATERWAYS[kind](s)

water_map = np.full(K * N2, -32768, np.int16)             # the water's surface over each span (cm), for her level
wet_by = np.full(len(pts), np.nan, np.float32)            # every span's floor under (+) or over (-) the water beside it (m)
WV, WI, WUV, WT = [], [], [], []                          # the water's mesh: points, info (depth, flow x, flow z, its bed's slope), uv, triangles
parts = {}
for S in SHEETS:
    W = S['W']; G, wall = ground_under(W)
    depth = np.where(np.isnan(G), np.where(wall & ~np.isnan(W), 0.6, np.nan), W - G)      # (into a wall: as if deep; off an edge: none)
    real = ~np.isnan(G) & (depth > 0)
    # the bed's slope, as the foam along the shore is to take it (cave-water.js lays its bands as wide on a steep bank as on
    # a beach, the game's way: right for a pool, far too wide for a brook a metre across). So where the water is narrow
    # the slope is eased to a beach's own, 0.12, and the foam there stays a thin lip at the very edge
    steep = slope_of(W - G)                               # (the bed's own: a wall the water runs into is none of it)
    rr = int(round(2.4 / CELL)); oy, ox = np.ogrid[-rr:rr + 1, -rr:rr + 1]
    half = ndi.maximum_filter(ndi.distance_transform_edt(real) * CELL, footprint=ox * ox + oy * oy <= rr * rr)      # how far from a shore its middle is, hereabouts
    wide = np.clip((half - 0.5) / 1.1, 0, 1); wide = wide * wide * (3 - 2 * wide)
    steep = 0.12 + (steep - 0.12) * wide
    for sp in range(K):                                   # the spans it lies over (or beside: its shore)
        flv = fl_map[sp * N2:(sp + 1) * N2].reshape(NX, NZ)
        on = ~np.isnan(G) & (flv != -32768) & (np.abs(flv / 100.0 - G) < 0.6)
        water_map[sp * N2:(sp + 1) * N2][on.reshape(-1)] = np.round(W[on] * 100).astype(np.int16)
    have = ~np.isnan(depth)
    quad = have[:-1, :-1] & have[1:, :-1] & have[:-1, 1:] & have[1:, 1:] & (real[:-1, :-1] | real[1:, :-1] | real[:-1, 1:] | real[1:, 1:])
    use = np.zeros((NX, NZ), bool)
    use[:-1, :-1] |= quad; use[1:, :-1] |= quad; use[:-1, 1:] |= quad; use[1:, 1:] |= quad
    ids = np.full((NX, NZ), -1, np.int64); ids[use] = len(WV) + np.arange(use.sum())
    ii, jj = np.nonzero(use)
    WV.extend(np.stack([X0 + ii * CELL, W[ii, jj], Z0 + jj * CELL], 1).tolist())
    WI.extend(np.stack([np.clip(depth[ii, jj], -0.6, 4.0), S['flow'][ii, jj, 0], S['flow'][ii, jj, 1], np.clip(steep[ii, jj], 0, 4.0)], 1).tolist())
    WUV.extend(np.stack([ii * CELL, jj * CELL], 1).tolist())
    qi, qj = np.nonzero(quad)
    a, b, c, d = ids[qi, qj], ids[qi + 1, qj], ids[qi, qj + 1], ids[qi + 1, qj + 1]
    WT.extend(np.stack([a, c, b], 1).tolist()); WT.extend(np.stack([b, c, d], 1).tolist())      # (wound to face up)
parts['surface'] = [0, len(WT) * 3]
# every span by a water: how far its floor is under or over it
wm = water_map[where]
wet_by = np.where(wm != -32768, wm / 100.0 - pts[:, 1], np.nan)
# the falls: water through the air from a lip to a foot, and the foam where it lands
n0 = len(WT)
for (lip, foot, w, (ux, uz)), cur in zip(FALLS, CURTAINS):
    hit = water_map.reshape(K, NX, NZ)[:, int(round((foot[0] - X0) / CELL)), int(round((foot[2] - Z0) / CELL))]
    if not ((hit != -32768) & (np.abs(hit / 100.0 - foot[1]) < 0.3)).any():
        raise SystemExit(f'the fall from {lip} lands at {foot}, where there is no water at that height: end it on a pool at the pool\'s level')
    px, pz = -uz, ux; n = 12; base = len(WV); fell = 0.0; prev = None
    hx, hz = foot[0] - lip[0], foot[2] - lip[2]
    if cur is not None:                               # (one of a curtain: across it, metres round its middle, at its lip's distance)
        a_mid = math.atan2(lip[2] - cur[1], lip[0] - cur[0]); r_mid = math.hypot(lip[0] - cur[0], lip[2] - cur[1])
    for k in range(n + 1):
        t = k / n
        c = np.array([lip[0] + hx * t, lip[1] - (lip[1] - foot[1]) * t * t, lip[2] + hz * t])       # (out at an even pace, down faster and faster)
        fell += 0.0 if prev is None else float(np.linalg.norm(c - prev)); prev = c
        half = w / 2 * (0.92 + 0.16 * t)
        for side in (-1, 1):
            p_ = [c[0] + px * half * side, c[1], c[2] + pz * half * side]
            if cur is None:
                WV.append(p_); WI.append([2 * half, ux, uz, 0.0]); WUV.append([(side + 1) / 2, fell])
            else:
                d_ = (math.atan2(p_[2] - cur[1], p_[0] - cur[0]) - a_mid + math.pi) % (2 * math.pi) - math.pi
                WV.append(p_); WI.append([-2 * half, ux, uz, 0.0]); WUV.append([(a_mid + d_) * r_mid, fell])
        if k:
            q = base + 2 * k
            WT.extend([[q - 2, q - 1, q], [q - 1, q + 1, q]])
    for q in range(base, len(WI)):
        WI[q][3] = fell                                   # (the whole fall's length, at every point of it)
parts['falls'] = [n0 * 3, (len(WT) - n0) * 3]
n1 = len(WT)
for (lip, foot, w, (ux, uz)), k_ in zip(FALLS, FEET):
    base = len(WV); R = max(0.9, w * 1.25) * k_; m = 18
    WV.append([foot[0], foot[1] + 0.025, foot[2]]); WI.append([1.0, foot[0], foot[2], R]); WUV.append([0.0, 0.0])
    for k in range(m + 1):
        an = 2 * math.pi * k / m
        WV.append([foot[0] + R * math.cos(an), foot[1] + 0.025, foot[2] + R * math.sin(an)]); WI.append([1.0, foot[0], foot[2], R]); WUV.append([k / m, 1.0])
        if k:
            WT.append([base, base + k + 1, base + k])
for x, y, z, R in CHURNS:                                 # (a rapid's foot: the same churn, as far as the rapid is wide)
    base = len(WV); m = 14
    WV.append([x, y + 0.025, z]); WI.append([1.0, x, z, R]); WUV.append([0.0, 0.0])
    for k in range(m + 1):
        an = 2 * math.pi * k / m
        WV.append([x + R * math.cos(an), y + 0.025, z + R * math.sin(an)]); WI.append([1.0, x, z, R]); WUV.append([k / m, 1.0])
        if k:
            WT.append([base, base + k + 1, base + k])
parts['feet'] = [n1 * 3, (len(WT) - n1) * 3]
if SHEETS:
    log(f'water: {len(SHEETS)} sheets, {len(FALLS)} falls; {len(WV)} points, {len(WT)} triangles')

# ---------------------------------------------------------------- the ground: what lies on the floors
# BY RULE. A rule reads every span's FACTS and says how much of each kind lies there (0..1; a kind it does not name: none):
#   lum    the lamps' light on it            tilt   how steep it is (degrees)     level  1 on level ground, 0 past 16 degrees
#   foot   1 at the foot of a face or a wall, 0 a metre and a half out            rag, patch   the underground's own noise, small and large
#   shore  1 on a water's bed and up its shore                                    damp   1 at a water's edge, 0 a metre over it
def bare_ground(f):
    return {}


def cave_ground(f):
    scree = np.clip(np.maximum(f['foot'] * (0.85 + 1.5 * f['patch']), (f['tilt'] - 20) / 14) + f['rag'] * 0.3, 0, 1)         # at the feet of faces, in stretches; on scree: bare rock (gravel lay there until 29 Nov 2026)
    return {
        'moss': np.clip((f['lum'] - 0.16) * 3.2 + f['rag'] * 0.25 + f['damp'] * 0.55, 0, 1) * (1 - 0.85 * scree),           # where a lamp's light falls, and on a water's banks; not on loose stones
        'turf': np.clip((f['lum'] - 0.44) * 4.0 + f['rag'] * 0.3, 0, 1) * f['level'] * (1 - scree),                         # right under a strong lamp (grass grows from it)
        'sand': f['shore'],
    }


def grove_ground(f):
    return {
        'moss': np.clip(0.62 + f['patch'] * 0.9 + f['lum'] * 1.6 + f['rag'] * 0.25 + f['damp'] * 0.55, 0, 1),                # nearly everywhere, thinner in the dim
        'turf': np.clip((f['lum'] - 0.2) * 4.0 + f['rag'] * 0.3, 0, 1) * f['level'],                                         # where the light is strong, on level ground
        'sand': f['shore'],
    }


def ruins_ground(f):
    return {
        'paving': np.clip(1.0 + f['patch'] * 2.2 + f['rag'] * 0.3, 0, 1) * np.clip((22 - f['tilt']) / 8, 0, 1) * (1 - np.clip(f['foot'] * 1.2 - 0.35, 0, 1)),      # the old way's trodden ground, in broken stretches
        'moss': np.clip((f['lum'] - 0.5) * 3.0 + f['rag'] * 0.25 + f['damp'] * 0.7, 0, 1),                                   # right under a lamp, and on a water's banks
        'sand': f['shore'],
    }


def meadow_ground(f):
    bed = np.clip(f['shore'] * 2.0 - 1.0, 0, 1)                                                                              # a water's bed (its shore over the water is the meadow's)
    return {
        'moss': np.clip(0.8 + f['patch'] * 0.5 + f['rag'] * 0.25 + f['damp'] * 0.5, 0, 1),                                   # everywhere under the turf: what a steep bank and a wall's foot show, and a water's bed
        'lawn': np.clip(0.95 + f['patch'] * 0.5 + f['rag'] * 0.3, 0, 1) * np.clip((36 - f['tilt']) / 10, 0, 1) * (1 - bed),  # wherever the ground is not steep (grass grows from it), down to the water
    }                                                                                                                         # (no sand: under the water moss, dark, so the water is one green as in her picture, 29 Nov 2026)


RULES = {'bare': bare_ground, 'cave': cave_ground, 'grove': grove_ground, 'ruins': ruins_ground, 'meadow': meadow_ground}


# BY HAND. How much of a painted thing lies on every span (0..1), from where its entry says
def lies_on(kind, s, rag):
    if 'path' in s:                                                       # along a line, on that way's own floor
        best = np.full(len(pts), 1e9, np.float32)
        for a, b in zip(s['path'][:-1], s['path'][1:]):
            ab = np.array([b[0] - a[0], b[2] - a[2]], np.float32)
            t = np.clip(((pts[:, 0] - a[0]) * ab[0] + (pts[:, 2] - a[2]) * ab[1]) / max(float(ab @ ab), 1e-6), 0, 1)
            d = np.hypot(pts[:, 0] - (a[0] + t * ab[0]), pts[:, 2] - (a[2] + t * ab[1]))
            best = np.minimum(best, np.where(np.abs(pts[:, 1] - (a[1] + t * (b[1] - a[1]))) < 1.5, d, 1e9))
        return np.clip(1.15 - (best + rag * 0.5) / (s['wide'] / 2), 0, 1)
    if 'floor' not in s:
        raise SystemExit(f'a painted {kind} that is not along a "path" says which storey it lies on: "floor": y')
    on = np.abs(pts[:, 1] - s['floor']) < s.get('reach', 1.5)
    ci, cj = (where % N2) // NZ, (where % N2) % NZ
    if 'picture' in s:                                                    # a drawn picture: its grey is how much
        return np.where(on, ndi.gaussian_filter(picture_on_grid(s['picture'], s['at'], s['size']), 0.6)[ci, cj], 0).astype(np.float32)
    if 'outline' in s:                                                    # inside a drawn outline
        inside = inside_of(s)[ci, cj]
    elif 'at' in s:                                                       # a round or long patch
        r = s['r']; rx, rz = r if isinstance(r, list) else (r, r)
        inside = (1 - np.hypot((pts[:, 0] - s['at'][0]) / rx, (pts[:, 2] - s['at'][1]) / rz)) * min(rx, rz)
    else:
        raise SystemExit(f'a painted {kind} says nowhere to lie: give it "path", "at", "outline" or "picture"')
    return np.where(on, np.clip(0.5 + (inside + rag * 0.4) / 0.6, 0, 1), 0).astype(np.float32)


def lying(amt):
    # how much of each kind is seen at each point, as cave-ground.js lays them (READ.layers, less the stone's ragged edge):
    # each over the ones before it by its own paint; where all fade at once (a seam), the stone's share given to the kinds
    # there by their paint, so what grows from one grows on into the seam
    seen, left, total = {}, np.ones(len(pts), np.float32), np.zeros(len(pts), np.float32)
    for name in reversed(list(GROUNDS)):
        t = np.clip((amt[name] - 0.32) / 0.3, 0, 1); t = t * t * (3 - 2 * t)
        seen[name] = t * left; left = left * (1 - t); total = total + amt[name]
    s = np.clip((total - 0.32) / 0.3, 0, 1); s = s * s * (3 - 2 * s)
    fill = left * s / np.maximum(total, 1e-3)
    return {name: seen[name] + amt[name] * fill for name in GROUNDS}


def clumps_of(share):
    # where a kind painted by hand leaves clumps of what lay there before: the underground's own noise (the same in every
    # room: a way across a mouth is broken alike on both sides), its highest `share` of it, each clump half a metre or so
    n = fbm_smooth(pts[:, 0], pts[:, 1] * 0, pts[:, 2], WORLD_SEED + 23, 0.9, 3)
    g = np.mgrid[0:96, 0:96].reshape(2, -1).astype(np.float32) * 0.37      # (where to cut it: the same sample of the noise for every room)
    cut = np.quantile(fbm_smooth(g[0], g[0] * 0, g[1], WORLD_SEED + 23, 0.9, 3), 1 - share)
    return np.clip((n - cut) / 0.04, 0, 1)


def rule_word(s=None):
    word = (s or {}).get('ground', D.get('ground', 'cave'))
    if word not in RULES:
        raise SystemExit(f'no such ground: {word} (RULES has: {", ".join(RULES)})')
    return word


paint = np.zeros((K * N2, 4), np.uint8); paint2 = np.zeros((K * N2, 4), np.uint8); step = np.zeros(K * N2, np.uint8)
STEPS = ['stone'] + sorted({g['step'] for g in GROUNDS.values()} - {'stone'})      # what "step"'s bytes name
KINDS = []                                                                # the kinds this room has, as the game reads them
if len(pts):
    up = np.array([0, 1, 0], np.float32)
    slab = laid_sd(pts - up * 0.3) < 0                                    # (a span on laid stone: under its steps too)
    bitten = np.zeros(len(pts), bool)                                     # (a span on a bite's own broken face: the stone's, nothing grows there)
    for b in BREACHES:
        bitten |= breach_sd(b, pts[:, 0], pts[:, 1], pts[:, 2]) < 0.3
    # ---- every span's facts
    rag = fbm(pts[:, 0], pts[:, 1] * 0, pts[:, 2], WORLD_SEED + 9, 1.7, 2)
    GRAD = np.gradient(ndi.gaussian_filter(F, 0.8), CELL)                 # which way the rock rises, smoothed (what grows reads it too)
    grad = np.stack([at_field(c, pts) for c in GRAD], 1)
    tilt = np.degrees(np.arccos(np.clip(-grad[:, 1] / (np.linalg.norm(grad, axis=1) + 1e-6), -1, 1)))
    clear = np.full(len(pts), 9.0, np.float32)                            # the air a metre up, 0.8 m out every way: how far from rock
    for an in np.arange(8) * math.pi / 4:
        clear = np.minimum(clear, -at_field(F, pts + np.array([0.8 * math.cos(an), 1.0, 0.8 * math.sin(an)], np.float32)))
    f = dict(
        lum=(lamp_light(pts + up * 0.3) * np.array([0.3, 0.59, 0.11], np.float32)).sum(1), rag=rag,
        patch=fbm(pts[:, 0], pts[:, 1] * 0, pts[:, 2], WORLD_SEED + 11, 5.5, 2),
        tilt=tilt, level=np.clip((16 - tilt) / 8, 0, 1), foot=np.clip(1 - (clear + 0.5) / 1.2, 0, 1),
        shore=np.nan_to_num(np.clip((wet_by + 0.22 + rag * 0.08) / 0.22, 0, 1), nan=0.0),
        damp=np.nan_to_num(np.clip(1 + wet_by / 1.0, 0, 1) * (wet_by < 0), nan=0.0))
    # ---- by rule: the room's word, or the word of the air piece a span is in (eased from one to the next over a metre)
    words = [rule_word(next(iter(piece.values()))) for piece in D['air']]
    said = sorted(set(words) | {rule_word()})
    if len(said) == 1:
        share = {said[0]: 1.0}
    else:
        near = ndi.distance_transform_edt(OWNER < 0, return_distances=False, return_indices=True)
        whose = np.array([said.index(w) for w in words])[OWNER[tuple(near)]]          # every cell: the rule of the air nearest it
        share = {w: at_field(ndi.gaussian_filter((whose == n).astype(np.float32), 1.5), pts + up * 0.4) for n, w in enumerate(said)}
        tot = sum(share.values()) + 1e-6
        share = {w: v / tot for w, v in share.items()}
    amt = {name: np.zeros(len(pts), np.float32) for name in GROUNDS}
    for w in said:
        for name, v in RULES[w](f).items():
            amt[name] += share[w] * v
    # ---- a worn water's own ground, over the rule's whatever the rule: sand on its bars, its beach and its slow water's
    # bed; bare rock under a rapid and on its banks; its stones bare (moss on their tops)
    own = np.zeros(len(pts), np.float32)
    if WORN:
        ci, cj = (where % N2) // NZ, (where % N2) % NZ
        by = np.abs(pts[:, 1] - np.nan_to_num(WETLINE[ci, cj], nan=1e6)) < 1.6          # (on its own storey: not a ledge or a bridge over it)
        stone = np.where(by, STONES[ci, cj], 0)
        w_sand, w_bare = (np.where(by, A[ci, cj], 0) * (1 - stone) for A in (SAND, BARE))
        sand = np.clip(w_sand * 1.35 - 0.18 + rag * 0.45 * np.clip(w_sand * 5, 0, 1), 0, 1)
        bare = np.clip(w_bare * 1.35 - 0.18 + rag * 0.3 * np.clip(w_bare * 5, 0, 1), 0, 1)
        own = np.maximum(np.clip(np.maximum(sand, bare) * 1.7, 0, 1), stone).astype(np.float32)
        for name in amt:
            if name != 'sand':
                amt[name] = (amt[name] * (1 - own)).astype(np.float32)
        cap = stone * np.clip((34 - f['tilt']) / 10, 0, 1) * np.nan_to_num(np.clip((-wet_by - 0.1) / 0.12, 0, 1), nan=1.0)      # (moss on a stone's top, out of the water)
        amt['moss'] = np.maximum(amt['moss'], cap).astype(np.float32)
        amt['sand'] = (np.maximum(amt['sand'], sand) * (1 - bare)).astype(np.float32)
    # ---- by hand, over the rule's: each entry over what lay there before it (a water's bed and shore stay the water's own)
    for piece in D.get('paint', []):
        (kind, s), = piece.items()
        if kind != 'stone' and kind not in GROUNDS:
            raise SystemExit(f'no such ground to paint: {kind} (GROUNDS has: {", ".join(GROUNDS)}; "stone": the bare floor)')
        a = lies_on(kind, s, rag) * (1 - f['shore']) * (1 - own)
        if GROUNDS.get(kind, {}).get('clumps'):                           # (a way: clumps of the grass that lay there before left in it;
            grass = np.clip(sum(amt[n] for n in GROUNDS if GROUNDS[n].get('grows')) / 0.5, 0, 1)      # none where nothing grew: bare stone would show)
            a = a * (1 - clumps_of(GROUNDS[kind]['clumps']) * grass)
        for name in amt:
            amt[name] = np.maximum(amt[name], a) if name == kind else amt[name] * (1 - a)
    if OPEN:                                          # (an open mouth's threshold is bare rock: the same from either room)
        bare = 1 - at_mouth(pts, 2.6)
        for name in amt:
            amt[name] = amt[name] * bare
    # ---- baked: each kind the room has takes a byte of every span; what is underfoot (the topmost kind there)
    used = [name for name in GROUNDS if (amt[name] * ~slab).max() > 0.3]
    if len(used) > 7:
        raise SystemExit(f'this room has {len(used)} kinds of ground ({", ".join(used)}): a floor\'s paint holds 7')
    top = np.zeros(len(pts), np.uint8); topk = np.full(len(pts), -1)
    for ch, name in enumerate(used):
        g = GROUNDS[name]
        (paint if ch < 3 else paint2)[where, ch if ch < 3 else ch - 3] = np.clip(amt[name], 0, 1) * 255      # (under laid stone too: not drawn there, but read smooth beside it the ground runs up to the stone's very edge)
        mean = np.asarray(Image.open(os.path.join(ROOT, 'assets', 'ground', g['picture'])).convert('RGB'), np.float32).reshape(-1, 3).mean(0) / 255
        KINDS.append({'name': name, 'picture': g['picture'], 'tile': g['tile'], 'tint': g['tint'], **({'grey': g['grey']} if 'grey' in g else {}), **({'norm': g['norm']} if 'norm' in g else {}),
                      'ragged': g['ragged'], 'step': g['step'], **({'grows': g['grows']} if g.get('grows') else {}),
                      'mean': [round(float(v), 4) for v in mean], 'at': ch})
        on = (amt[name] > 0.5) & ~slab
        top[on] = STEPS.index(g['step']); topk[on] = ch
    paint[where, 3] = np.where(slab, 150, 0)
    if SHUT:                                          # (a piece that is a wall to her: nowhere on it to stand)
        paint[where, 3] = np.where(shut_sd(pts - up * 0.3) < 0, 255, paint[where, 3])
    for b in BREACHES:                                # (a bite's own broken face: nowhere to stand; she is stopped at its rim)
        paint[where, 3] = np.where(breach_sd(b, pts[:, 0], pts[:, 1], pts[:, 2]) < 0.3, 255, paint[where, 3])
    step[where] = top
    nat = max(int((~slab).sum()), 1)
    log(f"ground ({', '.join(said)}): " + ', '.join([f"{k['name']} {100 * (topk == k['at']).sum() / nat:.0f} %" for k in KINDS] + [f"bare stone {100 * ((topk < 0) & ~slab).sum() / nat:.0f} %"]))
log(f'floor: {NX} x {NZ} columns, up to {K} spans a column ({len(pts)} spans)')

# ---------------------------------------------------------------- what grows on the floors: scattered by rule
def rand01(a, b, c, salt):
    # a number 0..1 for a spot (three whole numbers) and a purpose: the same wherever and whenever it is asked
    x = (a.astype(np.int64) * 73856093) ^ (b.astype(np.int64) * 19349663) ^ (c.astype(np.int64) * 83492791) ^ np.int64(salt * 2654435761)
    x = x.astype(np.uint64)
    x ^= x >> np.uint64(33); x *= np.uint64(0xff51afd7ed558ccd); x ^= x >> np.uint64(33); x *= np.uint64(0xc4ceb9fe1a85ec53); x ^= x >> np.uint64(33)
    return ((x >> np.uint64(11)).astype(np.float64) / float(1 << 53)).astype(np.float32)


def scatter(thick, per_m2, salt):
    # things scattered over the floors: on every span `thick` (0..1 and over) of `per_m2` a square metre, each at a spot of
    # its own in the span's cell, by the cell's place in the underground (so a room baked again grows them where they
    # were), dropped onto the rock as it is there (one that finds no floor of its span under it, at a ledge's edge, is left out).
    # -> their points (n, 3), each one's span (into pts), each one's own dice (n, 4; 0..1)
    gi, gj, gy = (np.round(pts[:, a] / u).astype(np.int64) for a, u in ((0, CELL / 2), (2, CELL / 2), (1, 1.4)))
    n = np.floor(thick * per_m2 * CELL * CELL + rand01(gi, gj, gy, salt)).astype(np.int64)
    span = np.repeat(np.arange(len(pts)), n)
    c = np.arange(len(span)) - np.repeat(np.cumsum(n) - n, n)             # (which of its span's each is)
    dice = np.stack([rand01(gi[span], gj[span], gy[span] * 64 + c, salt + 1 + d) for d in range(6)], 1)
    P = pts[span].copy()
    P[:, 0] += (dice[:, 0] - 0.5) * CELL; P[:, 2] += (dice[:, 1] - 0.5) * CELL
    e = np.array([0, 0.1, 0], np.float32)
    for _ in range(3):
        rise = (at_field(F, P - e) - at_field(F, P + e)) / 0.2
        P[:, 1] += np.clip(at_field(F, P) / np.maximum(rise, 0.3), -0.2, 0.2)
    ok = (np.abs(at_field(F, P)) < 0.02) & (np.abs(P[:, 1] - pts[span, 1]) < 0.25)     # (on rock, and on its own span's floor: not down a face beside it)
    return P[ok], span[ok], dice[ok, 2:]


GRASS = D.get('grass', 'green')
GRASS = {'kind': GRASS} if isinstance(GRASS, str) else dict(GRASS)
TUFTS = 40.0                  # tufts of grass a square metre where it stands thickest
grass = None
if len(pts) and GRASS.get('kind', 'green') != 'none':
    # WHERE its tufts stand: on every span where a ground that grows grass shows (how much of each kind shows: what the
    # kinds laid over it leave of it, as cave-ground.js lays a kind in: none under 0.32 of it, all of it past 0.62), not
    # in water (thin at its very edge), not on steep ground, not on laid stone. As thick as that ground grows it wherever
    # a third of the ground or more is such ground; thinner only toward the patch's very edge. How TALL each stands
    # there, and its colour, the drawing reads from the ground itself (cave-grass.js): nothing of that is decided here
    seen = lying(amt)
    grown = [name for name in GROUNDS if GROUNDS[name].get('grows')]
    thick = sum(GROUNDS[name]['grows'] * np.clip(seen[name] / 0.35, 0, 1) for name in grown) * GRASS.get('thick', 1.0)
    thick = thick * np.where(np.isnan(wet_by), 1.0, np.clip((-wet_by - 0.03) / 0.12, 0, 1)) * np.clip((38 - f['tilt']) / 10, 0, 1) * ~slab * ~bitten
    P, span, dice = scatter(thick, TUFTS, 31)
    if WORN and len(P):                                   # (a worn water's banks go down slowly: a tuft dropped just under its water is left out)
        _w = water_map[where[span]]; _dry = (_w == -32768) | (_w / 100.0 <= P[:, 1] + 0.02)
        P, span, dice = P[_dry], span[_dry], dice[_dry]
    if len(P):
        # each tuft's own height: taller in clumps
        clump = fbm(P[:, 0], P[:, 1] * 0, P[:, 2], WORLD_SEED + 13, 1.6, 2)
        tall = np.clip((0.66 + 0.9 * clump) * (0.8 + 0.4 * dice[:, 0]) * GRASS.get('tall', 1.0), 0.2, 2.0)
        # the rock's own face there: its light (as the rock under it is lit), and how it slopes (a tuft's blades stand a
        # hand apart)
        N = -np.stack([at_field(c, P) for c in GRAD], 1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-6
        lit, _ = light_on(P, N.astype(np.float32))
        lean = np.clip(-N[:, [0, 2]] / np.maximum(N[:, 1:2], 0.3), -1, 1)
        rnd8 = np.zeros((len(P), 4), np.uint8); lie8 = np.zeros((len(P), 4), np.uint8); lit8 = np.zeros((len(P), 4), np.uint8)
        rnd8[:, 0] = dice[:, 1] * 255; rnd8[:, 1] = tall / 2 * 255; rnd8[:, 2] = dice[:, 2] * 255; rnd8[:, 3] = dice[:, 3] * 255
        lie8[:, :2] = (lean * 0.5 + 0.5) * 255
        lit8[:, :3] = np.clip(lit / LIGHT_SCALE * 255, 0, 255); lit8[:, 3] = 255
        grass = (P.astype(np.float32), rnd8, lie8, lit8)
        log(f"grass ({GRASS.get('kind', 'green')}): {len(P)} tufts on {(thick > 0.5 * GRASS.get('thick', 1.0)).sum() * CELL * CELL:.0f} m2 ({', '.join(grown)})")

FLOWERS = D.get('flowers', 'none')
FLOWERS = {'kind': FLOWERS} if isinstance(FLOWERS, str) else dict(FLOWERS)
BLOOMS = 15.0                 # flowers a square metre in the middle of a drift of them
flowers = None
if len(pts) and FLOWERS.get('kind', 'none') != 'none':
    # WHERE they stand: on ground that grows grass (as the grass finds it), in drifts (the underground's own broad noise:
    # carpets of them with green between, "share" of the growing ground under them), not in water, not on steep ground, not
    # on laid stone. cave-flowers.js draws them: each a flower lying open on the grass, lit as the rock under it is
    seen = lying(amt)
    grows = sum(np.clip(seen[name] / 0.35, 0, 1) for name in GROUNDS if GROUNDS[name].get('grows'))
    drift = 0.5 + 0.9 * fbm(pts[:, 0], pts[:, 1] * 0, pts[:, 2], WORLD_SEED + 17, float(FLOWERS.get('drift', 9.0)), 2) + 0.25 * fbm(pts[:, 0], pts[:, 1] * 0, pts[:, 2], WORLD_SEED + 19, 2.2, 2)
    share = float(FLOWERS.get('share', 0.5))
    thick = np.clip((drift - (1 - share)) / 0.14, 0, 1) * np.clip(grows, 0, 1) * FLOWERS.get('thick', 1.0)
    thick = thick * np.where(np.isnan(wet_by), 1.0, np.clip((-wet_by - 0.05) / 0.12, 0, 1)) * np.clip((32 - f['tilt']) / 10, 0, 1) * ~slab * ~bitten
    P, span, dice = scatter(thick, BLOOMS, 47)
    if WORN and len(P):
        _w = water_map[where[span]]; _dry = (_w == -32768) | (_w / 100.0 <= P[:, 1] + 0.02)
        P, span, dice = P[_dry], span[_dry], dice[_dry]
    if len(P):
        N = -np.stack([at_field(c, P) for c in GRAD], 1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-6
        lit, _ = light_on(P, N.astype(np.float32))
        rnd8 = np.zeros((len(P), 4), np.uint8); lit8 = np.zeros((len(P), 4), np.uint8)
        rnd8[:, 0] = dice[:, 0] * 255; rnd8[:, 1] = dice[:, 1] * 255; rnd8[:, 2] = dice[:, 2] * 255; rnd8[:, 3] = dice[:, 3] * 255      # turn, size, phase, tint
        lit8[:, :3] = np.clip(lit / LIGHT_SCALE * 255, 0, 255); lit8[:, 3] = 255
        flowers = (P.astype(np.float32), rnd8, lit8)
        log(f"flowers ({FLOWERS.get('kind')}): {len(P)} on {(thick > 0.5).sum() * CELL * CELL:.0f} m2")

# ---------------------------------------------------------------- mist in the rock's clefts (a room with "haze")
# The user, of the green hall's air (29 Nov 2026: "สวยแต่ไม่น่าไว้ใจ" as in Made in Abyss): not a fog over everything but
# mist in patches, "คล้ายหมอกตามซอกผา", as it hangs in a cliff's clefts. So by rule: where the rock folds in round the air
# (a cleft, the root of an arch, under a shelf), between `low` and `high` m over the ground, a patch of mist, none nearer
# another than its size and the other's. A cleft is told by looking out level from a spot two metres off the wall: how
# many of a dozen ways the rock is met within 6 m (a flat wall: those back toward it, under half; a cleft: its sides
# too). Level, because a hall's wall turning into its roof is a hollow all round the hall: read up and down too, every
# patch went there. Each patch is looked for at a height of its own (spread from `low` to `high`), so the mist hangs at
# many heights, not in one band. The patches go to NAME.json's "haze"; cave-haze.js draws them inside the rock's own
# shader (the rock behind a patch, seen through it), so no card is cut against the rock.
HAZE = D.get('haze')
haze_out = None
if HAZE:
    HZ = HAZE if isinstance(HAZE, dict) else {}
    n_want = int(HZ.get('patches', 16)); size_lo, size_hi = (float(v) for v in HZ.get('size', [3.0, 6.0]))
    low, high, rise = float(HZ.get('low', 3.0)), float(HZ.get('high', 30.0)), float(HZ.get('rise', 1.4))
    cand = np.nonzero((step_is < 0.5) & (carved < 0.5) & (np.abs(normals[:, 1]) < 0.45))[0]
    flat_n = normals[cand].copy(); flat_n[:, 1] = 0
    flat_n /= np.linalg.norm(flat_n, axis=1, keepdims=True) + 1e-9
    Q = verts[cand] + flat_n * 2.0
    ok = at_field(F, Q) < -0.5                        # (two metres out is air)

    def over_ground(p):
        # how high a point in the air is over the floor of its span, and over the lowest floor of its column (nan, nan:
        # in the rock, or off the map). Over the lowest: mist on an arch's back, by the roof, is not seen
        i, j = int(round((p[0] - X0) / CELL)), int(round((p[2] - Z0) / CELL))
        if not (0 <= i < NX and 0 <= j < NZ) or not cols[i * NZ + j]:
            return np.nan, np.nan
        spans = cols[i * NZ + j]
        for fl, ce in spans:
            if fl - 0.2 <= p[1] <= ce + 0.2:
                return p[1] - fl, p[1] - spans[0][0]
        return np.nan, np.nan
    ways = [(math.cos(a), math.sin(a)) for a in np.linspace(0, 2 * math.pi, 12, endpoint=False)]
    met = np.zeros(len(Q), np.float32)
    for dx, dz in ways:
        hit = np.zeros(len(Q), bool)
        for d in (1.5, 3.0, 4.5, 6.0):
            hit |= at_field(F, Q + np.array([dx * d, 0, dz * d], np.float32)) > 0
        met += hit
    score = met / len(ways)
    heights = np.array([over_ground(q) for q in Q])
    rnd = np.random.default_rng(SEED + 73)
    want = np.sort(low + (high - low) * (np.arange(n_want) + rnd.random(n_want)) / n_want)
    rnd.shuffle(want)
    patches = []
    for target in want:
        near = ok & (np.abs(heights[:, 0] - target) < 2.0) & (heights[:, 0] >= low) & (heights[:, 1] <= high + 2.0)
        for o in np.nonzero(near)[0][np.argsort(-(score[near] + 0.08 * rnd.random(int(near.sum()))))]:
            if score[o] < 0.5:
                break
            r = size_lo + (size_hi - size_lo) * float(rnd.random())
            c = verts[cand[o]] + flat_n[o] * (0.55 * r)
            if at_field(F, c[None, :])[0] > -0.3:
                c = Q[o]
            if any(math.dist(c, p[:3]) < r + p[3] for p in patches):
                continue
            patches.append([round(float(c[0]), 2), round(float(c[1]), 2), round(float(c[2]), 2), round(r, 2), rise])
            break
    for p in HZ.get('at', []):                        # (and any laid by hand: [x, y, z, r] or [x, y, z, r, rise])
        patches.append([float(v) for v in p[:4]] + [float(p[4]) if len(p) > 4 else rise])
    colour = HZ.get('colour', '#d6ece2')
    haze_out = {'colour': colour, 'thick': float(HZ.get('thick', 1.0)), 'patches': patches}
    log(f'haze: {len(patches)} patches of mist in the clefts (asked {n_want}), {low:g}..{high:g} m over the ground')

# ---------------------------------------------------------------- the light in the air: 1 m cells
VC = float(D.get('air_cell', 1.0))      # (m: a great hall may say 2: its air's light changes slowly)
VNX, VNY, VNZ = (int(math.ceil((b - a) / VC)) + 1 for a, b in ((X0, X1), (Y0, Y1), (Z0, Z1)))
vx, vy, vz = np.meshgrid(X0 + np.arange(VNX) * VC, Y0 + np.arange(VNY) * VC, Z0 + np.arange(VNZ) * VC, indexing='ij')
VP = np.stack([vx, vy, vz], -1).reshape(-1, 3).astype(np.float32)
vol = AMBIENT[None, :] * 0.9 + lamp_light(VP)
if OPEN:
    vol = vol + (MOUTH_LIGHT[None, :] * 1.2 - vol) * at_mouth(VP, 4.4)[:, None]
vol8 = np.zeros((VNX, VNY, VNZ, 4), np.uint8)
vol8[..., :3] = np.clip(vol / LIGHT_SCALE * 255, 0, 255).reshape(VNX, VNY, VNZ, 3)
vol8[..., 3] = 255
vol8 = np.ascontiguousarray(vol8.transpose(2, 1, 0, 3))      # (as a 3D picture is laid out: z, then y, then x)

# ---------------------------------------------------------------- write
blob = bytearray()


def put(arr):
    while len(blob) % 4:
        blob.append(0)
    at = len(blob); blob.extend(np.ascontiguousarray(arr).tobytes()); return at


nrm8 = np.zeros((len(verts), 4), np.int8); nrm8[:, :3] = np.clip(np.round(normals * 127), -127, 127)
light8 = np.zeros((len(verts), 4), np.uint8); light8[:, :3] = np.clip(light / LIGHT_SCALE * 255, 0, 255); light8[:, 3] = np.clip(tone * 255, 0, 255)
info8 = np.zeros((len(verts), 4), np.uint8); info8[:, 0] = built * 255; info8[:, 1] = open_to * 255; info8[:, 2] = step_along * 255; info8[:, 3] = step_is * 255
if FINE or grow.any():
    # (carved stone: info's a 128, its moss in info's b; other laid stone's moss in the light's a, from 128, none, up)
    plain = (step_is < 0.5) & (carved < 0.5)
    light8[plain, 3] = np.clip(np.round(127.5 + 127.5 * grow[plain]), 0, 255)
    info8[carved > 0.5, 3] = 128; info8[carved > 0.5, 2] = np.clip(grow[carved > 0.5] * 255, 0, 255)
mesh = {'vertices': int(len(verts)), 'indices': int(faces.size), 'pos': put(verts), 'nrm': put(nrm8), 'light': put(light8), 'info': put(info8),
        'idx': put(faces.astype(np.uint32).reshape(-1))}
floor = {'nx': NX, 'nz': NZ, 'x0': X0, 'z0': Z0, 'cell': CELL, 'layers': K, 'floor': put(fl_map), 'ceil': put(ce_map), 'paint': put(paint),
         **({'paint2': put(paint2)} if len(KINDS) > 3 else {}), 'kinds': KINDS, 'step': put(step), 'steps': STEPS}
water = None
if WT:
    floor['water'] = put(water_map)
    wv = np.array(WV, np.float32)
    wl = AMBIENT[None, :] * 0.8 + lamp_light(wv + np.array([0, 0.05, 0], np.float32), np.tile(np.array([[0, 1, 0]], np.float32), (len(wv), 1)))
    wl8 = np.zeros((len(wv), 4), np.uint8); wl8[:, :3] = np.clip(wl / LIGHT_SCALE * 255, 0, 255); wl8[:, 3] = 255
    water = {'vertices': int(len(wv)), 'indices': int(len(WT) * 3), 'pos': put(wv), 'info': put(np.array(WI, np.float32)), 'uv': put(np.array(WUV, np.float32)),
             'light': put(wl8), 'idx': put(np.array(WT, np.uint32).reshape(-1)), 'parts': parts}
grown = None
if grass:
    grown = {'tufts': int(len(grass[0])), 'root': put(grass[0]), 'rnd': put(grass[1]), 'lie': put(grass[2]), 'light': put(grass[3])}
bloom = None
if flowers:
    bloom = {'count': int(len(flowers[0])), 'root': put(flowers[0]), 'rnd': put(flowers[1]), 'light': put(flowers[2])}
volume = {'nx': VNX, 'ny': VNY, 'nz': VNZ, 'x0': X0, 'y0': Y0, 'z0': Z0, 'cell': VC, 'data': put(vol8)}


def stand(p):
    return {**{k: v for k, v in p.items() if k not in ('y',)}, 'y': p['y']}


# SHAFTS OF LIGHT (a room with "shafts", lit by a sky): each beam along that sky, from "long" m up it to a little under
# where it lands
SHAFTS = None
if D.get('shafts'):
    if not SKIES:
        raise SystemExit('this room has "shafts" but no sky: a shaft of light comes down the way a sky shines')
    toward = np.array(SKIES[0]['from'], np.float64)
    SHAFTS = {'colour': SKIES[0]['colour'], 'beams': [
        [round(float(v), 2) for v in (*(np.array(b['to']) + toward * float(b.get('long', 34.0))), *(np.array(b['to']) - toward * 1.5))] + [float(b.get('wide', 3.0)), float(b.get('power', 1.0))]
        for b in D['shafts']]}
    log(f"shafts: {len(SHAFTS['beams'])} of light, down the sky's way")


# MAGIC CIRCLES (a room with "glyphs"): handed on as they are; cave-glyph.js draws them (their light on the stone: a lamp of
# the room's own at each one's middle)
GLYPHS = None
if D.get('glyphs'):
    GLYPHS = []
    for g in D['glyphs']:
        if not (isinstance(g.get('at'), list) and len(g['at']) == 3 and float(g.get('r', 0)) > 0):
            raise SystemExit('a glyph needs "at": [x, y, z] (its middle, on the floor) and "r" (m, to its outer ring)')
        for b in g.get('beams', []):
            if not (isinstance(b, list) and len(b) == 3):
                raise SystemExit("a glyph's beam is where it starts: [x, y, z] (it runs to the glyph's orb)")
        GLYPHS.append({k: g[k] for k in ('at', 'r', 'colour', 'spin', 'runes', 'seed', 'power', 'beams', 'orb') if k in g})
    log(f"glyphs: {len(GLYPHS)} magic circle{'s' if len(GLYPHS) != 1 else ''}, {sum(len(g.get('beams', [])) for g in GLYPHS)} beams")


# BANDS OF RUNES (a room with "runes"): handed on as they are; cave-runes.js draws them (their light on the stone: a lamp
# of the room's own beside them)
RUNES = None
if D.get('runes'):
    RUNES = []
    for g in D['runes']:
        if not (isinstance(g.get('at'), list) and len(g['at']) == 3 and float(g.get('high', 0)) > 0):
            raise SystemExit('a band of runes needs "at": [x, y, z] (its foot\'s middle, on the face) and "high" (m)')
        RUNES.append({k: g[k] for k in ('at', 'turn', 'high', 'wide', 'colour', 'seed', 'power', 'rise') if k in g})
    log(f"runes: {len(RUNES)} band{'s' if len(RUNES) != 1 else ''}, {sum(float(g['high']) for g in RUNES):.0f} m of them")


# ORBS OF MAGIC POWER (a room with "atoms"): handed on as they are; cave-atom.js draws them (their light on the stone: a
# lamp of the room's own at each one's middle)
ATOMS = None
if D.get('atoms'):
    ATOMS = []
    for g in D['atoms']:
        if not (isinstance(g.get('at'), list) and len(g['at']) == 3 and float(g.get('r', 0)) > 0):
            raise SystemExit('an orb of power ("atoms") needs "at": [x, y, z] (its middle, in the air) and "r" (m: the orb\'s own radius)')
        if float(g.get('ring', 3.2 * float(g['r']))) <= float(g['r']):
            raise SystemExit('an orb of power\'s "ring" (m: its circles\' radius) must be larger than its "r"')
        ATOMS.append({k: g[k] for k in ('at', 'r', 'ring', 'rings', 'turn', 'colour', 'spin', 'seed', 'power') if k in g})
    log(f"atoms: {len(ATOMS)} orb{'s' if len(ATOMS) != 1 else ''} of power, {sum(int(g.get('rings', 3)) for g in ATOMS)} circles round them")


# ---- water dug and ground painted by hand (its strokes handed on as they are: cave-dig.js digs them in every phone)
DIG = D.get('dig') or []
def _num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)
for _i, _s in enumerate(DIG):
    _ok = isinstance(_s, dict) and _s.get('k') in ('stream', 'pool', 'fill', 'stone', 'paint') and _num(_s.get('r')) and 0 < _s['r'] < 10 and isinstance(_s.get('id'), str)
    if _ok and _s['k'] == 'stone':
        _ok = isinstance(_s.get('at'), list) and len(_s['at']) == 3 and all(_num(v) for v in _s['at'])
    elif _ok:
        _ok = isinstance(_s.get('pts'), list) and 0 < len(_s['pts']) < 4000 and all(isinstance(p, list) and len(p) >= 3 and all(_num(v) for v in p) for p in _s['pts']) and (_s['k'] != 'pool' or _num(_s.get('w'))) \
            and (_s['k'] != 'paint' or (isinstance(_s.get('on'), str) and _s['on'].isascii() and _s['on'].isalpha() and _s['on'].islower()))
    if not _ok:
        raise SystemExit(f'"dig": stroke {_i} is not one the game digs ({json.dumps(_s)[:120]})')
if DIG:
    log(f"dig: {len(DIG)} strokes dug and painted by hand, handed on as they are ({', '.join(sorted(set(s['k'] for s in DIG)))})")

# ---- what its laid stone is made of (a set of blocks: tools/make-cave-blocks.py painted it; cave-ground.js lays it on)
BLOCKS = D.get('blocks')
if BLOCKS is not None:
    _sets = os.path.join(ROOT, 'assets', 'ground', 'cave-blocks.json')
    _known = json.load(open(_sets, encoding='utf-8')) if os.path.exists(_sets) else {}
    if not (isinstance(BLOCKS, str) and BLOCKS in _known):
        raise SystemExit(f'"blocks": no set of blocks called {BLOCKS!r} (tools/make-cave-blocks.py paints them: {", ".join(_known) or "none yet"})')
    log(f"blocks: {BLOCKS}, handed on")

# THE SKY OVER A SHAFT (a shaft that says "sky": true; since 30 Nov 2026, the moon fountain hall: the user's reference, a hall
# open to a cloudy night sky): what cave-sky.js draws there, a disc of sky just under the rock that closes the shaft at the
# room's top, as wide as the shaft is at that height (both found in the field as it is now: its walls and its top wander),
# coloured by the room's first sky
OPENINGS = []
for piece in D['air']:
    (kind, s), = piece.items()
    if kind != 'shaft' or not s.get('sky'):
        continue
    cx, cz = s['at']; ic, jc = int(round((cx - X0) / CELL)), int(round((cz - Z0) / CELL)); R = int(math.ceil((s['r'] + 6) / CELL))
    ia, ib, ja, jb = max(0, ic - R), min(NX, ic + R + 1), max(0, jc - R), min(NZ, jc + R + 1)
    gx, gz = np.meshgrid(X0 + np.arange(ia, ib) * CELL, Z0 + np.arange(ja, jb) * CELL, indexing='ij')
    mid = np.hypot(gx - cx, gz - cz) < s['r'] * 0.6                  # (its middle: the shaft itself)
    air = F[ia:ib, :, ja:jb] < 0                                     # (x, y, z)
    lo = int(round((s['floor'] - Y0) / CELL))
    top = np.where(air[:, lo:, :].any(1), air.shape[1] - 1 - np.argmax(air[:, ::-1, :], 1), -1)     # (each column's highest air)
    if not (top[mid] > lo).all():
        raise SystemExit(f"the shaft at {s['at']} says \"sky\", but its middle is not air up to a top of its own")
    l = int(top[mid].min()) - 1                                      # (the layer just under its lowest top)
    lab, _ = ndi.label(air[:, l, :])
    own = lab == lab[ic - ia, jc - ja]
    if not own[ic - ia, jc - ja]:
        raise SystemExit(f"the shaft at {s['at']} says \"sky\", but there is no air in its middle under its top")
    r = float(np.hypot(gx - cx, gz - cz)[own].max()) + 0.6
    OPENINGS.append({'at': [float(cx), round(float(Y0 + l * CELL), 2), float(cz)], 'r': round(r, 2), 'colour': (SKIES[0]['colour'] if SKIES else [0.75, 0.85, 1.0]),
                     'from': (SKIES[0]['from'] if SKIES else [0.0, 1.0, 0.0]), **({'moon': float(s['moon'])} if s.get('moon') else {})})
    log(f"  the sky over the shaft at {s['at']}: a disc of {r:.1f} m round at {Y0 + l * CELL:.1f}")


out = {
    'kit': 1, 'name': NAME, 'title': D.get('title', NAME), 'about': D.get('about', '') + ' (made by tools/make-cave-room.py from tools/cave-rooms/' + NAME + '.json; read by cave-room.js)',
    'bin': {'mesh': mesh, 'floor': floor, 'volume': volume, 'lightScale': LIGHT_SCALE, **({'water': water} if water else {}), **({'grass': grown} if grown else {}), **({'flowers': bloom} if bloom else {})},
    'bounds': [X0, Y0, Z0, X1, Y1, Z1], 'ambient': [float(v) for v in AMBIENT], 'lamps': LAMPS,
    'water': D.get('water', 'clear'), 'grass': GRASS.get('kind', 'green'),
    **({'grassSize': {'thick': float(GRASS.get('thick', 1.0)), 'tall': float(GRASS.get('tall', 1.0))}} if grass is not None and ('thick' in GRASS or 'tall' in GRASS) else {}),
    'falls': [{'lip': list(a), 'foot': list(b), 'wide': w} for a, b, w, _ in FALLS],
    **({'worn': MADE} if MADE else {}), 'look': D.get('look', {}), 'land': D.get('land', 'rolling'), 'ground': D.get('ground', 'cave'), 'mouths': MOUTHS, 'cell': CELL, 'margin': MARGIN,
    'spawn': stand(D['spawn']), 'places': [stand(p) for p in D.get('places', [])],
    **({'flowers': FLOWERS.get('kind')} if bloom else {}), **({'skies': SKIES} if SKIES else {}), **({'haze': haze_out} if haze_out else {}),
    **({'overgrown': {'colour': OVERGROWN.get('colour', [0.8, 1.0, 0.8])}} if OVERGROWN and grow.any() else {}),
    **({'shafts': SHAFTS} if SHAFTS else {}), **({'openings': OPENINGS} if OPENINGS else {}), **({'glyphs': GLYPHS} if GLYPHS else {}),
    **({'runes': RUNES} if RUNES else {}), **({'dig': DIG} if DIG else {}), **({'blocks': BLOCKS} if BLOCKS else {}),
    **({'atoms': ATOMS} if ATOMS else {}),
}
os.makedirs(os.path.join(ROOT, 'assets', 'caves'), exist_ok=True)
open(os.path.join(ROOT, 'assets', 'caves', NAME + '.bin'), 'wb').write(blob)
json.dump(out, open(os.path.join(ROOT, 'assets', 'caves', NAME + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
log(f'wrote assets/caves/{NAME}.bin ({len(blob) / 1e6:.2f} MB) + .json')
# its map (tools/make-cave-room-map.py), from what was just written
try:
    import importlib.util
    spec = importlib.util.spec_from_file_location('cave_room_map', os.path.join(ROOT, 'tools', 'make-cave-room-map.py'))
    room_map = importlib.util.module_from_spec(spec); spec.loader.exec_module(room_map)
    room_map.paint_room(NAME)
except (Exception, SystemExit) as e:
    log(f'its map was not painted ({e}): python3 tools/make-cave-room-map.py {NAME}')
