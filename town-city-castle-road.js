// town-city-castle-road.js
// The road up the castle's crag: the low walls along its edges. The user, 10 Dec 2026, of the castle that showed from
// almost nowhere in the town: "ยก ปราสาทให้เห็น จาก ไกลๆ ดีไหม"; she chose "ยก ~60 ม." (the crag's top at 114 m, the
// castle unchanged), the town wall's walk going on round to it. tools/castle_crag.py cut the crag's south face into four
// tiers (T1 a ramp up from the citadel, T2 level at the wall's walk: the town wall's two end towers open onto its ends,
// T3 and T4 ramps up to the forecourt before the castle's gate), level bends where they turn, each tier flat across and
// drawn so (its edges on the land's drawn lines); between two tiers a rise of bare rock. Then, of the first walls (great
// plain slabs of stone up to 42 m, from each road down to the next), "งานมัน ดูไม่เนียน" and, asked rock or a fortress's
// walls, "ผสมทั้งสองได้ไหม": the rock natural between the tiers, and built here along every edge of the road with a drop
// beyond it (the tiers, the bends' outer sides, T4's west end and the forecourt's edge):
//   - a low wall of stone standing on the rock, its face a metre out from the road's edge, from under the rock as drawn
//     (the plan's foot) up to a parapet with a dressed coping; its top paved back to the road (the kit's paving, held to
//     the world: it meets the painted road as one); mitred where it turns, solid to her
//   - at each of the town wall's two end towers, a threshold of stone from the bend into its door
//
//   const road = buildCastleRoad({ castle, newSet })     castle: the plan's `castle` (metropolis.json); newSet(name)
//                                                          (town-city-world.js: a set of its own, one kit)
//   road.set       the set (its kit's pieces)
//   road.foot      [x, y, z]: where the road begins at the citadel (a place to warp to)
// The plan's bands: polylines of [x, z, top, bottom] (top: the road's height there; bottom: the wall's foot); going
// along each, the drop on the left: the wall's face on the line, the road on the right.

const H = 1.0, T = 0.5, CAP = 0.1, OVER = 0.04, DOWN = 0.3, TOWER_R = 6.0;      // (TOWER_R: the town wall's towers, CITY.outer.tower.r)

// one straight piece in a run's frame (x across: 0 on the face, the road toward +x; z along, 0..L). Its face from the
// foot fA / fB up to the parapet's top (the road there yA / yB, plus H); the parapet T thick; the top paved from the
// parapet back to `deck`. mA / mB: its mitres where the wall turns (at x in from the face, the piece begins at z x·mA and
// ends at L - x·mB); its two ends drawn where asked
function piece(kit, L, yA, yB, fA, fB, deck, mA, mB, endA, endB) {
  const S = kit.M.stone, D = kit.M.dressing, P = kit.M.paving;
  const y = (z) => yA + (yB - yA) * z / L, s = (x) => x * mA, e = (x) => L - x * mB;
  const ta = yA + H, tb = yB + H;
  // the face (x 0, facing -x: out over the drop)
  S.tri([0, fA, 0], [0, fB, L], [0, tb, L], [0, fA], [L, fB], [L, tb]);
  S.tri([0, fA, 0], [0, tb, L], [0, ta, 0], [0, fA], [L, tb], [0, ta]);
  // the parapet's inner face (x T, facing the road)
  const p0 = s(T), p1 = e(T);
  S.tri([T, y(p1) - DOWN, p1], [T, y(p0) - DOWN, p0], [T, y(p0) + H, p0], [p1, y(p1) - DOWN], [p0, y(p0) - DOWN], [p0, y(p0) + H]);
  S.tri([T, y(p1) - DOWN, p1], [T, y(p0) + H, p0], [T, y(p1) + H, p1], [p1, y(p1) - DOWN], [p0, y(p0) + H], [p1, y(p1) + H]);
  // the coping: its top, its two edges (each triangle counter-clockwise seen from outside)
  const x0 = -OVER, x1 = T + OVER, c = (z) => y(z) + H + CAP, t = (z) => y(z) + H;
  const a0 = s(x0), b0 = e(x0), a1 = s(x1), b1 = e(x1);
  D.tri([x0, c(a0), a0], [x1, c(b1), b1], [x1, c(a1), a1], [x0, a0], [x1, b1], [x1, a1]);
  D.tri([x0, c(a0), a0], [x0, c(b0), b0], [x1, c(b1), b1], [x0, a0], [x0, b0], [x1, b1]);
  D.tri([x0, t(a0), a0], [x0, t(b0), b0], [x0, c(b0), b0], [a0, t(a0)], [b0, t(b0)], [b0, c(b0)]);
  D.tri([x0, t(a0), a0], [x0, c(b0), b0], [x0, c(a0), a0], [a0, t(a0)], [b0, c(b0)], [a0, c(a0)]);
  D.tri([x1, t(b1), b1], [x1, c(a1), a1], [x1, c(b1), b1], [b1, t(b1)], [a1, c(a1)], [b1, c(b1)]);
  D.tri([x1, t(b1), b1], [x1, t(a1), a1], [x1, c(a1), a1], [b1, t(b1)], [a1, t(a1)], [a1, c(a1)]);
  // the wall's top, paved, from the parapet back to the road's edge (facing up)
  if (deck > T) {
    const d0 = s(deck), d1 = e(deck);
    P.tri([T, y(p0), p0], [deck, y(d1), d1], [deck, y(d0), d0], [T, p0], [deck, d1], [deck, d0]);
    P.tri([T, y(p0), p0], [T, y(p1), p1], [deck, y(d1), d1], [T, p0], [T, p1], [deck, d1]);
  }
  // its ends (where the wall stops: no mitre there): the wall's and the parapet's end, stone, and the coping's
  const back = Math.max(T, deck);
  const end = (z, yr, f, sgn) => {
    const top = yr + H, cap = top + CAP, low = deck > T ? yr : f;
    const q = sgn > 0 ? [[0, f, z], [back, f, z], [back, yr, z], [0, yr, z]] : [[back, f, z], [0, f, z], [0, yr, z], [back, yr, z]];
    if (deck > T) { S.tri(q[0], q[1], q[2], [0, f], [back, f], [back, yr]); S.tri(q[0], q[2], q[3], [0, f], [back, yr], [0, yr]); }
    const p = sgn > 0 ? [[0, low, z], [T, low, z], [T, top, z], [0, top, z]] : [[T, low, z], [0, low, z], [0, top, z], [T, top, z]];
    S.tri(p[0], p[1], p[2], [0, low], [T, low], [T, top]); S.tri(p[0], p[2], p[3], [0, low], [T, top], [0, top]);
    const r = sgn > 0 ? [[x0, top, z], [x1, top, z], [x1, cap, z], [x0, cap, z]] : [[x1, top, z], [x0, top, z], [x0, cap, z], [x1, cap, z]];
    D.tri(r[0], r[1], r[2], [0, 0], [1, 0], [1, 1]);
    D.tri(r[0], r[2], r[3], [0, 0], [1, 1], [0, 1]);
  };
  if (endA) end(0, yA, fA, -1);
  if (endB) end(L, yB, fB, 1);
  // what she meets: the parapet to its coping; the paved top at the road's height
  kit.solid(-OVER, T + OVER, 0, L, (u, v, out) => { out.push([kit.SOLID_DEEP, yA + (yB - yA) * v / L + H + CAP, 'stone']); });
  if (deck > T) kit.solid(T + OVER, deck, 0, L, (u, v, out) => { out.push([kit.SOLID_DEEP, yA + (yB - yA) * v / L, 'paving']); });
}

// a polyline, piece by piece, mitred where it turns; ends drawn at its two ends only. Going along, the road on the
// right: in the kit's frame the road is +x, which for a run (dx, dz) is (dz, -dx) in the world
function along(kit, pts, deck) {
  const P = pts.map(([x, z, y, f]) => ({ x, z, y, f })), n = P.length;
  const dir = (i) => { const L = Math.hypot(P[i + 1].x - P[i].x, P[i + 1].z - P[i].z); return [(P[i + 1].x - P[i].x) / L, (P[i + 1].z - P[i].z) / L, L]; };
  const mitre = (a, b) => {                        // at the joint from run a to run b: tan of half the turn, toward +x
    const na = [a[1], -a[0]], c = a[0] * b[0] + a[1] * b[1];
    return c > -0.95 ? (b[0] * na[0] + b[1] * na[1]) / (1 + c) : 0;
  };
  for (let i = 0; i + 1 < n; i++) {
    const d = dir(i);
    if (d[2] < 0.05) continue;
    const mA = i > 0 ? mitre(dir(i - 1), d) : 0, mB = i + 2 < n ? mitre(d, dir(i + 1)) : 0, a = P[i], b = P[i + 1];
    kit.run([a.x, a.z], [b.x, b.z], 0, () => piece(kit, d[2], a.y, b.y, a.f, b.f, deck, mA, mB, i === 0, i + 2 === n));
  }
}

export function buildCastleRoad({ castle, newSet }) {
  const set = newSet('castle-road'), kit = set.kit;
  for (const b of castle.bands) along(kit, b, castle.deck);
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
