// town-city-castle-road.js
// The road up the castle's crag: its walls and parapets. The user, 10 Dec 2026, of the castle that showed from almost
// nowhere in the town: "ยก ปราสาทให้เห็น จาก ไกลๆ ดีไหม"; she chose "ยก ~60 ม." (the crag's top at 114 m, the castle
// unchanged), the town wall's walk going on round to it. tools/castle_crag.py cut the crag's south face into four
// tiers (T1 a ramp up from the citadel, T2 level at the wall's walk: the town wall's two end towers open onto its ends,
// T3 and T4 ramps up to the forecourt before the castle's gate), level bends where they turn, each tier flat across and
// drawn so (its edges on the land's drawn lines); between two tiers a rise one drawn piece deep. Built here:
//   - on each rise, the upper road's retaining wall: its face of stone on the rise's foot (the lower road's inner
//     edge), as high as the upper road, its top paved over the rise (the kit's paving, held to the world: it meets the
//     painted road as one), a parapet along its face
//   - a parapet along every other edge with a drop beyond it (the bends' outer sides, T4's west end)
// sloped with the road, dressed stone on top, solid to her.
//
//   const road = buildCastleRoad({ castle, newSet })     castle: the plan's `castle` (metropolis.json); newSet(name)
//                                                          (town-city-world.js: a set of its own, one kit)
//   road.set       the set (its kit's pieces)
//   road.foot      [x, y, z]: where the road begins at the citadel (a place to warp to)
// The plan's walls: polylines of [x, z, top, foot] (top: the upper road's height there; foot: the lower's), its
// parapets [x, z, y]; going along each, the drop on the left: the wall's face (or the parapet's outer face) on the line,
// the road on the right.

const H = 1.0, T = 0.5, CAP = 0.1, OVER = 0.04, DOWN = 0.3, TOWER_R = 6.0;      // (TOWER_R: the town wall's towers, CITY.outer.tower.r)

// one straight piece in a run's frame (x across: 0 on the line, the road toward +x; z along, 0..L). Its face from
// fA / fB (the bottom at each end) up to the parapet's top (the road there yA / yB, plus H); the parapet T thick; the top
// paved from the parapet back to `deck` (0: none); its two ends drawn where asked
function piece(kit, L, yA, yB, fA, fB, deck, endA, endB) {
  const S = kit.M.stone, D = kit.M.dressing, P = kit.M.paving;
  const ta = yA + H, tb = yB + H;
  // the face (x 0, facing -x: out over the drop), the parapet's inner face (x T, facing the road)
  S.tri([0, fA, 0], [0, fB, L], [0, tb, L], [0, fA], [L, fB], [L, tb]);
  S.tri([0, fA, 0], [0, tb, L], [0, ta, 0], [0, fA], [L, tb], [0, ta]);
  S.tri([T, yB - DOWN, L], [T, yA - DOWN, 0], [T, ta, 0], [L, yB - DOWN], [0, yA - DOWN], [0, ta]);
  S.tri([T, yB - DOWN, L], [T, ta, 0], [T, tb, L], [L, yB - DOWN], [0, ta], [L, tb]);
  // the coping: its top, its two edges (each triangle counter-clockwise seen from outside)
  const x0 = -OVER, x1 = T + OVER, ca = ta + CAP, cb = tb + CAP;
  D.tri([x0, ca, 0], [x1, cb, L], [x1, ca, 0], [x0, 0], [x1, L], [x1, 0]);
  D.tri([x0, ca, 0], [x0, cb, L], [x1, cb, L], [x0, 0], [x0, L], [x1, L]);
  D.tri([x0, ta, 0], [x0, tb, L], [x0, cb, L], [0, ta], [L, tb], [L, cb]);
  D.tri([x0, ta, 0], [x0, cb, L], [x0, ca, 0], [0, ta], [L, cb], [0, ca]);
  D.tri([x1, tb, L], [x1, ca, 0], [x1, cb, L], [L, tb], [0, ca], [L, cb]);
  D.tri([x1, tb, L], [x1, ta, 0], [x1, ca, 0], [L, tb], [0, ta], [0, ca]);
  // the wall's top, paved, from the parapet back over the rise to the road beyond (facing up)
  if (deck > T) {
    P.tri([T, yA, 0], [deck, yB, L], [deck, yA, 0], [T, 0], [deck, L], [deck, 0]);
    P.tri([T, yA, 0], [T, yB, L], [deck, yB, L], [T, 0], [T, L], [deck, L]);
  }
  // its ends: the wall's (and the parapet's) end, stone, and the coping's
  const back = Math.max(T, deck);
  const end = (z, y, f, c, sgn) => {
    const yr = y - H, low = deck > T ? yr : f;
    const q = sgn > 0 ? [[0, f, z], [back, f, z], [back, yr, z], [0, yr, z]] : [[back, f, z], [0, f, z], [0, yr, z], [back, yr, z]];
    if (deck > T) { S.tri(q[0], q[1], q[2], [0, f], [back, f], [back, yr]); S.tri(q[0], q[2], q[3], [0, f], [back, yr], [0, yr]); }
    const p = sgn > 0 ? [[0, low, z], [T, low, z], [T, y, z], [0, y, z]] : [[T, low, z], [0, low, z], [0, y, z], [T, y, z]];
    S.tri(p[0], p[1], p[2], [0, low], [T, low], [T, y]); S.tri(p[0], p[2], p[3], [0, low], [T, y], [0, y]);
    const r = sgn > 0 ? [[x0, y, z], [x1, y, z], [x1, c, z], [x0, c, z]] : [[x1, y, z], [x0, y, z], [x0, c, z], [x1, c, z]];
    D.tri(r[0], r[1], r[2], [0, 0], [1, 0], [1, 1]);
    D.tri(r[0], r[2], r[3], [0, 0], [1, 1], [0, 1]);
  };
  if (endA) end(0, ta, fA, ca, -1);
  if (endB) end(L, tb, fB, cb, 1);
  // what she meets: the parapet to its coping; the paved top at the road's height
  kit.solid(-OVER, T + OVER, 0, L, (u, v, out) => { out.push([kit.SOLID_DEEP, yA + (yB - yA) * v / L + H + CAP, 'stone']); });
  if (deck > T) kit.solid(T + OVER, deck, 0, L, (u, v, out) => { out.push([kit.SOLID_DEEP, yA + (yB - yA) * v / L, 'paving']); });
}

// a polyline, piece by piece; ends drawn at its two ends only
function along(kit, pts, deck, of) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = of(pts[i]), b = of(pts[i + 1]), L = Math.hypot(b.x - a.x, b.z - a.z);
    if (L < 0.05) continue;
    kit.run([a.x, a.z], [b.x, b.z], 0, () => piece(kit, L, a.y, b.y, a.f, b.f, deck, i === 0, i + 2 === pts.length));
  }
}

export function buildCastleRoad({ castle, newSet }) {
  const set = newSet('castle-road'), kit = set.kit, step = castle.step;
  for (const w of castle.walls) along(kit, w, step, ([x, z, top, foot]) => ({ x, z, y: top, f: foot - DOWN }));
  for (const p of castle.parapets) along(kit, p, 0, ([x, z, y]) => ({ x, z, y, f: y - DOWN }));
  // at each of the town wall's two end towers, a threshold of stone from the bend into its door (the land between them
  // falls away: under the tower it is the citadel's level)
  for (const [tx, tz] of castle.towers) {
    const face = tx - Math.sign(tx) * TOWER_R, x0 = face - 0.75, x1 = face + 0.75, y = castle.promenade;
    kit.M.paving.box(x0, x1, y - 0.35, y, tz - 1.7, tz + 1.7, 'Yzz');
    kit.solid(x0, x1, tz - 1.7, tz + 1.7, (u, v, out) => { out.push([kit.SOLID_DEEP, y, 'paving']); });
  }
  const t1 = castle.tiers.T1, xr = castle.x;
  set.foot = [-(xr.ramp + xr.bend) / 2, castle.citadel, (t1[0] + t1[1]) / 2];
  return { set, foot: set.foot };
}
