"""tools/castle_crag.py: the castle's crag and the road up its face, the last thing made of the land.

The user, 10 Dec 2026, of the castle on its 54 m crag, measured to show from almost nowhere in the town (the terraced
houses near her stood higher in her view than the castle 300-400 m off; outside, the 25 m town wall hid it): "ยก
ปราสาทให้เห็น จาก ไกลๆ ดีไหม สัดส่วนจะเพี้ยนไหม". Of the ways offered she chose "ยก ~60 ม.": the crag's top at 114 m,
the castle itself unchanged in size; the town wall's walk going on round to it. Then, seeing it close: "งานมัน ดูไม่
เนียน อะ พวกผา ไร งี้" (fins of rock beside the road, the cliffs in steps like brickwork, a dark rock of another kind
under the castle's corners, the road's walls great plain slabs up to 42 m); asked rock or a fortress's walls for the
road, "ผสมทั้งสองได้ไหม": the rock natural between the road's tiers, a low wall of stone on the rock along every edge.

Called by tools/make-metropolis-heightmap.py twice: early with cliffs=False (its top and face only, so what is laid
after keeps off it) and last of all (town_ground.py included), over whatever the passes between did:

  THE PLATEAU (TOP m): the castle's ground, x -XB..XB and out to XP beside the castle, from the forecourt's edge to its
  far side (ZN), its north corners barely cut: every tower of the castle and its berm on it (so none of the castle's own
  rock is drawn: town-city-world.js draws that only where the castle stands past the land), a forecourt before its gate.

  THE CLIFFS round it: the land itself turned to rock (her rule), its strata the painted rock's (town-city-ground.js):
  falling from the whole rim at once (a cone off every level of it), each stretch at its own steepness (61°-80°, over
  tens of metres; the south end sheer), the rim pushed out in broad lobes (never in: the castle keeps its ground), slow
  ribs down the face. No small grain and no steps cut in it (10 Dec: they stood up in fins and read as brickwork). Beside
  the face the rock falls straight out from the face's own edge, each level only from its own (so no higher level's rock
  spills over a lower bend: the fins she saw); its south-west corner a slope of rock of its own from the forecourt down to
  the third tier. A scree where the rock meets the land.

  THE FACE: the crag's south side, from the citadel (CITADEL m, its edge at z -130) up to the forecourt, cut into four
  tiers across it, each three of the land's drawn pieces deep (6.1 m), between each and the next a rise of bare rock two
  pieces deep (4.1 m), so all drawn as she stands on it (town-city.html draws the land in 130 m chunks of 64 pieces; every
  edge on the pieces' own lines):
    T1  a ramp rising east, 37 -> 62 m
    T2  level at 62 m: the town wall's walk. The wall's two ends stand at its ends (their towers' doors onto it,
        town-city-world.js), so the walk round the town goes on along it
    T3  a ramp rising east, 62 -> 92.7 m
    T4  a ramp rising west, 92.7 -> 114 m, onto the forecourt at its west end
  level bends where they turn (x 52.8..63 east, -63..-52.8 west), the first tier's west end level with the citadel; west
  of T4's end the forecourt's edge is rock, down to T3. Each rise: a ledge from the road above out one piece, its outer
  edge DROP m under the road (more and less along it, as rock is), then the rock down to the road below; so beside the
  bends, at T4's west end and along the forecourt's edge.

  THE ROAD'S WALLS (bands): along every edge of the road with a drop beyond it, a low wall of stone standing on the rock:
  its face on the ledge's outer edge, from under the rock there (measured on the land as drawn) up to a parapet; its top
  paved back to the road (the ledge under it).

Returns the plan's `castle`: { top, citadel, step, promenade, y3, grades, tiers, x, plateau, deck, bands (polylines
[[x, z, top, bottom] ...]: the wall's face on the line, the road's height `top` there, its foot `bottom`; going along,
the drop on the left, the road on the right), towers (the town wall's two ends), roads (the tiers and bends as the
plan's paved roads: painted, on the maps; not carved) } for town-city-castle-road.js and town-city-world.js.
"""
import numpy as np

S = 130.0 / 64                      # one drawn piece of the land (town-city: 130 m chunks of 64)
XL, XB, XE = 26 * S, 31 * S, 10 * S  # the ramps' ends (+-52.8), the bends' outer edges (+-63.0), T4's west end (-20.3)
XP = 35 * S                          # the plateau's east side beside the castle (71.1): its east towers on it
def zl(k):                           # the drawn pieces' lines across the face: chunk z -260..-130
    return -260.0 + k * S
Z = {'R0': (zl(62), zl(64)), 'T1': (zl(59), zl(62)), 'R1': (zl(57), zl(59)), 'T2': (zl(54), zl(57)),
     'R2': (zl(52), zl(54)), 'T3': (zl(49), zl(52)), 'R3': (zl(47), zl(49)), 'T4': (zl(44), zl(47)),
     'R4': (zl(42), zl(44))}           # (each (north, south): north is up the face)
RISES = ('R0', 'R1', 'R2', 'R3', 'R4')
ZN = -390.0 + 41 * S                 # the plateau's far (north) side, -306.7 (chunk z -390..-260)
CUT = 4.0                            # its north corners cut off, so far along each side
EAST_Z = -180.0                      # its east side out to XP from here north (over 8 m): the castle's south-east tower
PROMENADE = 62.0                     # T2: the town wall's walk (its ground 37 m + 25)
TOWER_R = 6.0                        # the town wall's towers (town-city-world.js CITY.outer.tower.r)
DECK = S                             # the road's walls: their face so far out from the road's edge (a ledge's width)
DROP = (1.4, 3.6)                    # the ledge's outer edge so far under the road (the walls' stone below the road)
SINK = 0.3                           # the walls' foot so far under the rock as drawn
EXT = 0.8                            # each ledge a heightmap cell past its drawn edge (so its drawn edge is the ledge's own)
ARRIVE = 9.5                         # T4's arrival on the forecourt: so wide from its west end, no wall
ROCK = {'per': (1.8, 5.6), 'lobe': 18.0, 'rib': 2.2, 'scree': 16.0, 'sheer': (-215.0, -195.0), 'wall': 6.5,
        'flank': 5.6, 'sw': 3.6}
DRAWN = -520.0                       # the drawn pieces' lines: DRAWN + k * S, both ways (the land's chunks from -520)


def heights(top, citadel):
    """the tiers' heights along x (numpy-friendly), with the bends"""
    g1 = (PROMENADE - citadel) / (2 * XL)
    g = (top - PROMENADE) / (2 * XL + XL + XE)
    y3 = PROMENADE + 2 * XL * g
    t1 = lambda x: np.where(x < -XL, citadel, np.where(x > XL, PROMENADE, citadel + (x + XL) * g1))
    t2 = lambda x: np.full_like(np.asarray(x, dtype=float), PROMENADE)
    t3 = lambda x: np.where(x < -XL, PROMENADE, np.where(x > XL, y3, PROMENADE + (x + XL) * g))
    t4 = lambda x: np.where(x < -XE, top, np.where(x > XL, y3, y3 + (XL - x) * g))
    return {'T1': t1, 'T2': t2, 'T3': t3, 'T4': t4}, y3, g1, g


def drop_at(t, k):
    """how far under the road a ledge's outer edge lies, `t` m along it (more and less, as rock is); k: which ledge"""
    n = 0.5 + 0.25 * np.sin(0.61 * t + 1.3 * k) + 0.25 * np.sin(0.23 * t + 2.1 * k + 0.7)
    return DROP[0] + (DROP[1] - DROP[0]) * n


def face_profile(x, z, top, citadel, T):
    """the face's land at (x, z) (any x: each tier's height at x), the tiers flat across; each rise a ledge out one
    piece from the road above, then the rock down to the road below"""
    out = np.full(np.shape(x), top, dtype=float)
    tiers = {k: T[k](x) for k in ('T1', 'T2', 'T3', 'T4')}
    rises = {'R0': (citadel + 0 * x, tiers['T1']), 'R1': (tiers['T1'], tiers['T2']), 'R2': (tiers['T2'], tiers['T3']),
             'R3': (tiers['T3'], tiers['T4']), 'R4': (tiers['T4'], top + 0 * x)}
    for name, (zn, zs) in Z.items():
        m = (z >= zn) & (z <= zs)
        if name in tiers:
            out[m] = tiers[name][m]
            continue
        lo, hi = rises[name]                                      # (lower south, at zs; higher north, at zn)
        mid = hi - np.minimum(drop_at(x, RISES.index(name)), (hi - lo) / 2)
        ext = hi + (mid - hi) * (S + EXT) / S                     # (the ledge's own slope a cell past its drawn edge,
        up = m & (z <= zn + S + EXT)                              # the road below a cell past its own: each drawn line
        out[up] = (hi + (mid - hi) * (z - zn) / S)[up]           # of the rise as it is cut, the rock between them one
        dn = m & (z > zn + S + EXT) & (z < zs - EXT)              # drawn piece from the ledge down to the road)
        out[dn] = (ext + (lo - ext) * (z - zn - S - EXT) / (S - 2 * EXT))[dn]
        low = m & (z >= zs - EXT)
        out[low] = lo[low]
    return out


def sw_rock(x, z):
    """the forecourt's south-west corner, west of T4's end: rock down to T3 and the west bend, not road (the face's
    width only: until 10 Dec 2026 it ran on west, a shelf at the promenade's height outside the town wall)"""
    return (x >= -XB - 1e-6) & (x < -XE) & (z > Z['R4'][0]) & (z < Z['T3'][0])


def in_plateau(x, z):
    """the crag's top and face (the face: x -XB..XB from the forecourt to the citadel's edge), less the south-west rock"""
    face = (np.abs(x) <= XB + 1e-6) & (z >= Z['R4'][0] - 1e-6) & (z <= Z['R0'][1] + 1e-6)
    east = XB + (XP - XB) * np.clip((EAST_Z - z) / 8.0, 0.0, 1.0)            # (out to XP beside the castle only)
    top = (x >= -XB - 1e-6) & (x <= east + 1e-6) & (z >= ZN - 1e-6) & (z <= Z['R4'][0] + 1e-6)
    corner = np.minimum((z - ZN) + (XB + x), (z - ZN) + (XP - x)) >= CUT
    return (face | (top & corner)) & ~sw_rock(x, z)


def crag_height(x, z, top, citadel, T):
    """inside the crag: the face as cut, the plateau level"""
    return np.where(z <= Z['R4'][0], top, face_profile(x, z, top, citadel, T))


def apply(H, WX, WZ, CELL, X0, Z0, top, citadel, fbm, ndi, cliffs=True, walls=()):
    """the crag and its face into H (in place); returns the plan's `castle`. walls: the town wall's lines near the
    crag ([(x, z, y), (x, z, y)] each: its ground, the second end at its end tower), kept clear of its rock"""
    T, y3, g1, g = heights(top, citadel)
    box = (WX > -XB - 150) & (WX < XP + 150) & (WZ > ZN - 130) & (WZ < Z['R0'][1] + 30)
    iz, ix = np.nonzero(box)
    i0, i1, j0, j1 = iz.min(), iz.max() + 1, ix.min(), ix.max() + 1
    x, z, h = WX[i0:i1, j0:j1], WZ[i0:i1, j0:j1], H[i0:i1, j0:j1].copy()
    inside = in_plateau(x, z)
    crag = crag_height(x, z, top, citadel, T)
    if not cliffs:
        h[inside] = crag[inside]
        H[i0:i1, j0:j1] = h
        return plan_of(T, y3, g1, g, top, citadel)
    # under the south-west rock: the level it falls to (T3, the west bend), as if they went on north under it
    sw = sw_rock(x, z)
    h[sw] = np.where(x[sw] < -XL, PROMENADE, T['T3'](x[sw]))
    # the cliffs: the rock round the crag falls from all of its rim at once (the highest fall at each spot: a cone off
    # every level of the rim), each stretch at its own steepness, the rim's edge pushed out in broad lobes, slow ribs
    # down the face; nothing of it on the citadel's side
    dist = ndi.distance_transform_edt(~inside, sampling=CELL)
    n = lambda sc, oc, so: fbm(sc, oc, seed_off=so)[i0:i1, j0:j1] - 0.5
    lobe = n(26, 2, 81) * 2 * ROCK['lobe']                                    # buttresses and bays, tens of metres
    rib = n(14, 2, 82) * 2 * ROCK['rib']                                      # slow ribs and gullies down the face
    face_z = (z > Z['R4'][0] - 2.0) & (z < Z['R0'][1])                       # (beside the face)
    w = np.where(face_z, 0.0, np.clip(dist / 3.0, 0.0, 1.0) ** 0.5)
    disp = (np.minimum(lobe, 0.0) + rib) * w                                  # (lobes only outward: the castle keeps its ground)
    per = ROCK['per'][0] + (ROCK['per'][1] - ROCK['per'][0]) * np.clip(n(16, 2, 84) * 1.2 + 0.5, 0.0, 1.0)
    south = np.clip((z - ROCK['sheer'][0]) / (ROCK['sheer'][1] - ROCK['sheer'][0]), 0.0, 1.0)  # (its south end sheer)
    per = per + (ROCK['per'][1] - per) * south
    swz = np.clip((x + XB + 6.0) / 3.0, 0.0, 1.0) * np.clip((-XE + 1.0 - x) / 2.0, 0.0, 1.0) \
        * np.clip((z - Z['R4'][0] + 3.0) / 3.0, 0.0, 1.0) * np.clip((Z['T3'][0] + 1.0 - z) / 2.0, 0.0, 1.0)
    per = per + (ROCK['sw'] - per) * swz                                      # (the south-west corner: a slope of rock)
    cone = np.full(x.shape, -1e9)
    for L in np.arange(citadel, top + 0.75, 1.5):
        reach = inside & (crag >= L - 1e-6)
        if not reach.any():
            continue
        dk = ndi.distance_transform_edt(~reach, sampling=CELL)
        cone = np.maximum(cone, L - per * np.maximum(0.0, dk + disp))
    cone = np.where(z < Z['R0'][1] - 1e-6, cone, -1e9)                     # (the citadel's side: the road's own rock)
    # (the south-west corner's rock rounded: the cones off the forecourt and off T4's end met in a sharp gully there)
    c0 = np.where(cone > -1e8, cone, h)
    cone = np.where(cone > -1e8, cone + (ndi.gaussian_filter(c0, 3.0 / CELL) - cone) * swz, cone)
    # beside the face each level falls only from its own edge (no higher level's rock over a lower bend): from the face's
    # edge as cut there a ledge out one piece, then straight out at the flank's steepness
    side = (z > Z['R4'][0]) & (z < Z['R0'][1]) & (np.abs(x) > XB) & ~(sw | ((x < 0) & (z < Z['T3'][0])))
    edge = face_profile(np.sign(x) * XB, z, top, citadel, T)
    d = np.abs(x) - XB
    b = np.clip((z - Z['R4'][0]) / S, 0.0, 1.0)                              # (no ledge where the plateau's own rock begins)
    dz = drop_at(z, 6 + (x > 0)) * b
    near = np.minimum(d, S + EXT)
    flank = edge - dz * near / S - ROCK['flank'] * (np.maximum(0.0, d - S - EXT) + (1 - b) * near)
    cone = np.where(side, np.minimum(cone, flank), cone)
    k = ROCK['scree']                                                         # (a scree where the rock meets the land)
    gap = cone - h
    land = np.where(gap > k, cone, np.where(gap < -k, h, np.maximum(cone, h) + (k - np.abs(gap)) ** 2 / (4 * k)))
    land = np.where(side & (d <= S + EXT), flank, land)                      # (the ledge itself, as cut)
    # the south-west corner's ledges: along T4's west end, and along the forecourt's edge west of it
    fz = Z['R4'][0]
    t4end = (x > -XE - S - EXT - 1e-6) & (x < -XE) & (z > fz) & (z < Z['T4'][1] + S + EXT + 1e-6)
    ledge4 = face_profile(-XE + 0 * x, z, top, citadel, T) - drop_at(z, 8) * (-XE - x) / S
    fore = (x > -XB - S - EXT - 1e-6) & (x < -XE) & (z > fz) & (z < fz + S + EXT + 1e-6)
    ledgef = top - drop_at(x, 9) * (z - fz) / S
    land = np.where(t4end & fore, np.minimum(ledge4, ledgef), np.where(t4end, ledge4, np.where(fore, ledgef, land)))
    land = np.where(sw & (z > Z['T3'][0] - EXT), h, land)                  # (its foot a cell short of T3's drawn edge)
    land = np.where(inside, crag, land)
    # the town wall where it comes up to the crag: its ground as it was laid (its bench), the rock kept off it (up to its
    # end tower's face: not round the tower, solid up to its door, where the rock beside the face is under it already)
    for (ax, az, ay), (bx, bz, by) in walls:
        L = float(np.hypot(bx - ax, bz - az))
        bx, bz = bx - (bx - ax) * (TOWER_R - 0.5) / L, bz - (bz - az) * (TOWER_R - 0.5) / L
        vx, vz = bx - ax, bz - az
        t = np.clip(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0.0, 1.0)
        m = (np.hypot(x - ax - vx * t, z - az - vz * t) < ROCK['wall']) & ~inside
        land[m] = np.minimum(land[m], (ay + (by - ay) * t)[m])
    H[i0:i1, j0:j1] = land
    plan = plan_of(T, y3, g1, g, top, citadel)
    plan['bands'] = bands_on(H, X0, Z0, CELL, band_lines(T, y3, top))
    return plan


def band_lines(T, y3, top):
    """the road's walls: key points [x, z, top] (the road's height straight between them), the wall's face on the line
    (each ledge's outer edge); going along, the drop on the left"""
    tz = (Z['T2'][0] + Z['T2'][1]) / 2
    E, W = XB + DECK, -(XB + DECK)
    brk = lambda a, b: sorted({a, b, *[v for v in (-XL, -XE, XL) if a < v < b]})
    across = lambda k, x0, x1: [[v, Z[k][1] + DECK, float(T[k](np.array(v)))] for v in brk(x0, x1)]
    fz = Z['R4'][0] + DECK                                                    # (the forecourt's edge: its face)
    return [
        across('T1', -XL + 2.0, E) + [[E, tz + 2.0, PROMENADE]],              # T1, E1's side, into the east tower
        [[-(XB + 3.5), Z['T2'][1] + DECK, PROMENADE]] + across('T2', -XB, XL - 2.0),   # from in the west tower, T2
        across('T3', -XL + 2.0, E) + [[E, Z['T4'][0] - 1.5, y3]],             # T3, E2's side, into the rock beyond
        [[W, Z['T3'][0] - 1.5, PROMENADE], [W, tz - 2.0, PROMENADE]],         # W1's side, from the rock into the tower
        [[W, fz, top], [-(XE + DECK), fz, top]] + across('T4', -XE - DECK, XL - 2.0),  # the forecourt's south-west edge,
        [[v, fz, top] for v in brk(-XE + ARRIVE, E)],                         # T4's west end, T4; the forecourt over T4
    ]


def bands_on(H, X0, Z0, CELL, lines, step=2.0, reach=1.0):
    """each wall's line every `step` m at most, its foot under the land as drawn along it (its drawn pieces' triangles,
    either way the pieces are split, within `reach` along its own run each side), less SINK"""
    nz, nx = H.shape
    def at(px, pz):
        fx, fz = np.clip((px - X0) / CELL, 0, nx - 1.001), np.clip((pz - Z0) / CELL, 0, nz - 1.001)
        j, i = int(fx), int(fz)
        u, v = fx - j, fz - i
        return float(H[i, j] * (1 - u) * (1 - v) + H[i, j + 1] * u * (1 - v) + H[i + 1, j] * (1 - u) * v + H[i + 1, j + 1] * u * v)
    def drawn(px, pz):
        a, b = np.floor((px - DRAWN) / S + 1e-6), np.floor((pz - DRAWN) / S + 1e-6)
        u, v = min(1.0, max(0.0, (px - DRAWN) / S - a)), min(1.0, max(0.0, (pz - DRAWN) / S - b))
        x0, z0 = DRAWN + a * S, DRAWN + b * S
        h00, h10, h01, h11 = at(x0, z0), at(x0 + S, z0), at(x0, z0 + S), at(x0 + S, z0 + S)
        one = h00 + (h10 - h00) * u + (h11 - h10) * v if u >= v else h00 + (h11 - h01) * u + (h01 - h00) * v
        two = h00 + (h10 - h00) * u + (h01 - h00) * v if u + v <= 1 else h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v)
        return min(one, two)
    def foot(ax, az, ux, uz, t0, L):
        return min(drawn(ax + ux * t, az + uz * t) for t in np.linspace(max(0.0, t0 - reach), min(L, t0 + reach), 9)) - SINK
    out = []
    for keys in lines:
        pts = []
        for (ax, az, ay), (bx, bz, by) in zip(keys, keys[1:]):
            L = float(np.hypot(bx - ax, bz - az))
            if L < 1e-6:
                continue
            m = max(1, int(np.ceil(L / step)))
            for q in range(m + (1 if (bx, bz) == tuple(keys[-1][:2]) else 0)):
                t = q / m
                px, pz, py = ax + (bx - ax) * t, az + (bz - az) * t, ay + (by - ay) * t
                if pts and abs(pts[-1][0] - px) < 1e-6 and abs(pts[-1][1] - pz) < 1e-6:
                    continue
                f = foot(ax, az, (bx - ax) / L, (bz - az) / L, t * L, L)
                pts.append([round(px, 3), round(pz, 3), round(py, 3), round(min(f, py - 0.5), 3)])
        out.append(pts)
    return out


def plan_of(T, y3, g1, g, top, citadel):
    """what the page builds on the land: the wall's towers, the roads (the road's walls: band_lines, bands_on)"""
    brk = lambda a, b: sorted({a, b, *[v for v in (-XL, -XE, XL) if a < v < b]})
    r = lambda v: round(float(v), 3)
    tz = (Z['T2'][0] + Z['T2'][1]) / 2                                        # (the wall's towers on the promenade's line)
    towers = [[r(-(XB + TOWER_R - 0.3)), r(tz)], [r(XB + TOWER_R - 0.3), r(tz)]]
    # the tiers and bends as paved roads (painted on the land, drawn on the maps)
    def road(rid, pts, half):
        return {'id': rid, 'half': round(half, 3), 'paved': True, 'pts': [[round(a, 2), round(b, 2), round(c, 2)] for a, b, c in pts]}
    half = 1.5 * S
    mid = lambda k: (Z[k][0] + Z[k][1]) / 2
    tier = lambda k, x0, x1: [(v, mid(k), float(T[k](np.array(v)))) for v in brk(x0, x1)]
    bx, bh = (XL + XB) / 2, (XB - XL) / 2
    roads = [
        road('castle_road_t1', tier('T1', -XB, XL), half),
        road('castle_road_t2', tier('T2', -XL, XL), half),
        road('castle_road_t3', tier('T3', -XL, XL), half),
        road('castle_road_t4', tier('T4', -XE, XL), half),
        road('castle_road_e1', [(bx, Z['T1'][1], PROMENADE), (bx, Z['T2'][0], PROMENADE)], bh),
        road('castle_road_w1', [(-bx, Z['T2'][1], PROMENADE), (-bx, Z['T3'][0], PROMENADE)], bh),
        road('castle_road_e2', [(bx, Z['T3'][1], y3), (bx, Z['T4'][0], y3)], bh),
        road('castle_forecourt', [(-XE + ARRIVE / 2, mid('T4'), top), (-12.0, Z['R4'][0] - 6.0, top), (-8.0, Z['R4'][0] - 14.0, top)], 3.5),
    ]
    return {
        'top': top, 'citadel': citadel, 'step': S, 'promenade': PROMENADE, 'y3': round(y3, 3),
        'grades': [round(g1, 4), 0.0, round(g, 4), round(g, 4)],
        'tiers': {k: [round(Z[k][0], 3), round(Z[k][1], 3)] for k in ('T1', 'T2', 'T3', 'T4')},
        'x': {'ramp': round(XL, 4), 'bend': round(XB, 4), 't4': round(-XE, 4)},
        'plateau': {'x': [round(-XB, 3), round(XP, 3)], 'z': [round(ZN, 3), round(Z['R4'][0], 3)], 'cut': CUT},
        'deck': round(DECK, 4), 'bands': [], 'towers': towers, 'roads': roads,
    }


def check(H, sample, plan):
    """the face as made: each tier flat across, the bends level; the plateau flat; every wall's foot under its top"""
    T, _, _, _ = heights(plan['top'], plan['citadel'])
    bad = []
    for k in ('T1', 'T2', 'T3', 'T4'):
        z0, z1 = plan['tiers'][k]
        for xv in np.linspace(-XL + 2, XL - 2, 9):
            if k == 'T4' and xv < -XE:
                continue
            want = float(T[k](np.array(xv)))
            for zv in np.linspace(z0 + 1.0, z1 - 1.0, 3):
                got = float(sample(H, xv, zv)[0])
                if abs(got - want) > 0.25:
                    bad.append((k, round(xv, 1), round(zv, 1), round(got, 2), round(want, 2)))
    assert not bad, f'castle face not as planned: {bad[:6]}'
    zs, xs = np.meshgrid(np.linspace(ZN + CUT + 2, Z['R4'][0] - 1.0, 24), np.linspace(-XB + 1.5, XP - 1.5, 24))
    keep = in_plateau(xs - 1.5, zs) & in_plateau(xs + 1.5, zs) & in_plateau(xs, zs - 1.5) & in_plateau(xs, zs + 1.5)
    for xv, zv in zip(xs[keep], zs[keep]):
        got = float(sample(H, xv, zv)[0])
        assert abs(got - plan['top']) < 0.25, f'castle plateau not flat at ({xv:.1f}, {zv:.1f}): {got:.2f}'
    assert plan['bands'] and all(len(b) > 1 and all(p[3] < p[2] for p in b) for b in plan['bands']), 'castle road walls'
