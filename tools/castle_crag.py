"""tools/castle_crag.py: the castle's crag and the road up its face, the last thing made of the land.

The user, 10 Dec 2026, of the castle on its 54 m crag, measured to show from almost nowhere in the town (the terraced
houses near her stood higher in her view than the castle 300-400 m off; outside, the 25 m town wall hid it): "ยก
ปราสาทให้เห็น จาก ไกลๆ ดีไหม สัดส่วนจะเพี้ยนไหม". Of the ways offered she chose "ยก ~60 ม.": the crag's top at 114 m,
the castle itself unchanged in size; the town wall's walk going on round to it.

Called by tools/make-metropolis-heightmap.py twice: early with cliffs=False (its top and face only, so what is laid
after keeps off it) and last of all (town_ground.py included), over whatever the passes between did:

  THE PLATEAU (TOP m): the castle's ground, x -XB..XB, from the forecourt's edge (z(39), -180.8) to its far side (ZN),
  its north corners cut off. The castle stands on it (town-city-world.js: CITY.castle, its frame from `top`), a
  forecourt between its gate and the face.

  THE CLIFFS round it: the land itself turned to rock (her rule), falling from the rim in beds, steep, each spot at its
  own steepness; buttresses and gullies (the rim's edge pushed out in lobes, never in: the castle keeps its ground); a
  scree where they meet the land. On the face's two sides (beside the bends) the rim's top edge is kept straight for
  its parapets, the rock below it as ragged as the rest.

  THE FACE: the crag's south side, from the citadel (CITADEL m, its edge at z -130) up to the forecourt, cut into four
  tiers across it, each five of the land's drawn pieces deep (10.2 m):
    T1  a ramp rising east, 37 -> 62 m
    T2  level at 62 m: the town wall's walk. The wall's two ends stand at its ends (their towers' doors onto it,
        town-city-world.js), so the walk round the town goes on along it
    T3  a ramp rising east, 62 -> 92.7 m
    T4  a ramp rising west, 92.7 -> 114 m, onto the forecourt
  level bends where they turn (x 52.8..63 east, -63..-52.8 west), the first tier's west end level with the citadel.
  Between two tiers a rise exactly one drawn piece deep (2.03 m: town-city.html draws the land in 130 m chunks of 64
  pieces; every tier's edge on the pieces' own lines, so what is drawn is as flat as she stands on, to its edge). Each
  rise is the upper road's retaining wall (town-city-castle-road.js): its face of stone on the rise's foot, its top
  paved over the rise, a parapet along its face. West of T4's end the forecourt's edge is rock: a cliff down to T3.

Returns the plan's `castle`: { top, citadel, step, promenade, y3, grades, tiers, x, plateau, walls (polylines
[[x, z, top, foot] ...]: the face on the line, the road on its right going along), parapets ([[x, z, y] ...], the drop
on the left), towers (the town wall's two ends), roads (the tiers and bends as the plan's paved roads: painted, on the
maps; not carved) } for town-city-castle-road.js and town-city-world.js.
"""
import numpy as np

S = 130.0 / 64                      # one drawn piece of the land (town-city: 130 m chunks of 64)
XL, XB, XE = 26 * S, 31 * S, 10 * S  # the ramps' ends (+-52.8), the bends' outer edges (+-63.0), T4's west end (-20.3)
def zl(k):                           # the drawn pieces' lines across the face: chunk z -260..-130
    return -260.0 + k * S
Z = {'R0': (zl(63), zl(64)), 'T1': (zl(58), zl(63)), 'R1': (zl(57), zl(58)), 'T2': (zl(52), zl(57)),
     'R2': (zl(51), zl(52)), 'T3': (zl(46), zl(51)), 'R3': (zl(45), zl(46)), 'T4': (zl(40), zl(45)),
     'R4': (zl(39), zl(40))}           # (each (north, south): north is up the face)
ZN = -390.0 + 43 * S                 # the plateau's far (north) side, -302.7 (chunk z -390..-260)
CUT = 18.0                           # its north corners cut off, so far along each side
PROMENADE = 62.0                     # T2: the town wall's walk (its ground 37 m + 25)
TOWER_R = 6.0                        # the town wall's towers (town-city-world.js CITY.outer.tower.r)
ROCK = {'per': (1.8, 5.6), 'bed': 9.0, 'ledge': 0.3, 'lobe': 18.0, 'rib': 4.0, 'grain': 1.2, 'clean': 2.5, 'scree': 16.0,
        'sheer': (-215.0, -195.0), 'wall': 6.5}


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


def face_profile(x, z, top, citadel, T):
    """the face's land at (x, z) inside x -XB..XB, z ZN..-130 (z north of R4: the plateau)"""
    out = np.full(x.shape, top, dtype=float)
    t1, t2, t3, t4 = T['T1'](x), T['T2'](x), T['T3'](x), T['T4'](x)
    tiers = {'T1': t1, 'T2': t2, 'T3': t3, 'T4': t4}
    rises = {'R0': (citadel + 0 * x, t1), 'R1': (t1, t2), 'R2': (t2, t3), 'R3': (t3, t4), 'R4': (t4, top + 0 * x)}
    for name, (zn, zs) in Z.items():
        m = (z >= zn) & (z <= zs)
        if name in tiers:
            out[m] = tiers[name][m]
        else:
            lo, hi = rises[name]                                  # (lower south, at zs; higher north, at zn)
            out[m] = (hi + (lo - hi) * (z - zn) / (zs - zn))[m]
    return out


def sw_rock(x, z):
    """the forecourt's south-west corner, west of T4's end: rock down to T3 and the west bend, not road"""
    return (x < -XE) & (z > Z['R4'][0]) & (z < Z['T3'][0])


def in_plateau(x, z):
    """the crag's top and face (the face: x -XB..XB from the forecourt to the citadel's edge), less the south-west rock"""
    inside = (np.abs(x) <= XB + 1e-6) & (z >= ZN - 1e-6) & (z <= Z['R0'][1] + 1e-6)
    corner = (z - ZN) + (XB - np.abs(x)) >= CUT
    return inside & (corner | (z > ZN + CUT)) & ~sw_rock(x, z)


def apply(H, WX, WZ, CELL, X0, Z0, top, citadel, fbm, ndi, cliffs=True, walls=()):
    """the crag and its face into H (in place); returns the plan's `castle`. walls: the town wall's lines near the
    crag ([(x, z, y), (x, z, y)] each: its ground), kept clear of its rock"""
    T, y3, g1, g = heights(top, citadel)
    box = (WX > -XB - 150) & (WX < XB + 150) & (WZ > ZN - 130) & (WZ < Z['R0'][1] + 30)
    iz, ix = np.nonzero(box)
    i0, i1, j0, j1 = iz.min(), iz.max() + 1, ix.min(), ix.max() + 1
    x, z, h = WX[i0:i1, j0:j1], WZ[i0:i1, j0:j1], H[i0:i1, j0:j1].copy()
    inside = in_plateau(x, z)
    crag = face_profile(x, z, top, citadel, T)
    if not cliffs:
        h[inside] = crag[inside]
        H[i0:i1, j0:j1] = h
        return plan_of(T, y3, g1, g, top, citadel)
    # under the south-west rock: the level it falls to (T3, the west bend), as if they went on north under it
    sw = sw_rock(x, z)
    h[sw] = np.where(x[sw] < -XL, PROMENADE, T['T3'](x[sw]))
    # the cliffs: the rock round the crag falls from all of its rim at once (the highest fall at each spot: a cone off
    # every level of the rim), at each spot its own steepness, the rim's edge pushed out in lobes, ribbed; its beds lie
    # level all round (strata at the same heights), a scree where it meets the land; nothing of it on the citadel's side
    dist = ndi.distance_transform_edt(~inside, sampling=CELL)
    n = lambda sc, oc, so: fbm(sc, oc, seed_off=so)[i0:i1, j0:j1] - 0.5
    lobe = n(26, 2, 81) * 2 * ROCK['lobe']                                    # buttresses and bays, tens of metres
    rib = n(7, 2, 82) * 2 * ROCK['rib'] + n(2.6, 2, 83) * 2 * ROCK['grain']   # ribs and gullies down the face, its grain
    face_side = z > Z['R4'][0] - 2.0                                          # (beside the face: its rim kept straight)
    w = np.where(face_side, np.clip((dist - ROCK['clean']) / 4.0, 0.0, 1.0), np.clip(dist / 3.0, 0.0, 1.0) ** 0.5)
    disp = (np.minimum(lobe, 0.0) + rib) * w                                  # (lobes only outward: the castle keeps its ground)
    per = ROCK['per'][0] + (ROCK['per'][1] - ROCK['per'][0]) * np.clip(n(46, 2, 84) * 2.2 + 0.5, 0.0, 1.0)
    south = np.clip((z - ROCK['sheer'][0]) / (ROCK['sheer'][1] - ROCK['sheer'][0]), 0.0, 1.0)  # (its south end sheer: the citadel, the wall)
    per = per + (ROCK['per'][1] - per) * south
    cone = np.full(x.shape, -1e9)
    for L in np.arange(citadel, top + 0.75, 1.5):
        reach = inside & (crag >= L - 1e-6)
        if not reach.any():
            continue
        dk = ndi.distance_transform_edt(~reach, sampling=CELL)
        cone = np.maximum(cone, L - per * np.maximum(0.0, dk + disp))
    cone = np.where(z < Z['R0'][1] - 1e-6, cone, -1e9)                     # (the citadel's side: the face's own wall)
    bed = ROCK['bed'] * (1.0 + 0.3 * n(23, 2, 85))
    q = cone / bed
    f = q - np.floor(q)
    ledged = (np.floor(q) + np.clip((f - ROCK['ledge']) / (1 - ROCK['ledge']), 0.0, 1.0) ** 0.7) * bed
    cone = np.where(dist > ROCK['clean'], ledged, cone)                       # (its top edge as the rim is)
    k = ROCK['scree']                                                         # (a scree where the rock meets the land)
    gap = cone - h
    land = np.where(gap > k, cone, np.where(gap < -k, h, np.maximum(cone, h) + (k - np.abs(gap)) ** 2 / (4 * k)))
    land = np.where(inside, crag, land)
    # the town wall where it comes up to the crag: its ground as it was laid (its bench), the rock kept off it
    for (ax, az, ay), (bx, bz, by) in walls:
        vx, vz = bx - ax, bz - az
        t = np.clip(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0.0, 1.0)
        m = (np.hypot(x - ax - vx * t, z - az - vz * t) < ROCK['wall']) & ~inside
        land[m] = np.minimum(land[m], (ay + (by - ay) * t)[m])
    # the town wall's two end towers stand at the promenade's ends against the face: under them the citadel's level
    tz = (Z['T2'][0] + Z['T2'][1]) / 2
    for sx in (-1.0, 1.0):
        tx = sx * (XB + TOWER_R - 0.3)
        m = ((x - tx) ** 2 + (z - tz) ** 2 < (TOWER_R - 0.2) ** 2) & (np.abs(x) > XB + 0.05)
        land[m] = np.minimum(land[m], citadel)
    H[i0:i1, j0:j1] = land
    return plan_of(T, y3, g1, g, top, citadel)


def plan_of(T, y3, g1, g, top, citadel):
    """what the page builds on the land: the walls on the rises, the parapets, the wall's towers, the roads"""
    brk = lambda a, b: sorted({a, b, *[v for v in (-XL, -XE, XL) if a < v < b]})
    def wall(zline, x0, x1, ftop, ffoot):                                     # (west to east: the drop south, on the left)
        return [[round(v, 3), round(zline, 3), round(float(ftop(np.array(v))), 3), round(float(ffoot(np.array(v))), 3)] for v in brk(x0, x1)]
    cit = lambda v: citadel + 0 * v
    walls = [
        wall(Z['R0'][1], -XL + 2.0, XB, T['T1'], cit),                        # T1 (and E1) over the citadel
        wall(Z['R1'][1], -XB, XL - 2.0, T['T2'], T['T1']),                    # T2 (and W1) over T1
        wall(Z['R2'][1], -XL + 2.0, XB, T['T3'], T['T2']),                    # T3 (and E2) over T2
        wall(Z['R3'][1], -XE, XL - 2.0, T['T4'], T['T3']),                    # T4 over T3
        wall(Z['R4'][1], -XE + 2.0, XB, lambda v: top + 0 * v, T['T4']),      # the forecourt over T4 (and E2)
    ]
    tz = (Z['T2'][0] + Z['T2'][1]) / 2                                        # (the wall's towers on the promenade's line)
    towers = [[round(-(XB + TOWER_R - 0.3), 3), round(tz, 3)], [round(XB + TOWER_R - 0.3, 3), round(tz, 3)]]
    tlo, thi = tz - TOWER_R, tz + TOWER_R
    r = lambda v: round(v, 3)
    parapets = [
        [[r(XB), r(Z['R0'][1]), PROMENADE], [r(XB), r(thi), PROMENADE]],                     # E1's east side, to the tower
        [[r(-XB), r(Z['T3'][0]), PROMENADE], [r(-XB), r(tlo), PROMENADE]],                   # W1's west side, from the tower
        [[r(XB), r(Z['R2'][1]), r(y3)], [r(XB), r(Z['R4'][1]), r(y3)]],                      # E2's east side
        [[r(-XE), r(Z['R4'][1]), top], [r(-XE), r(Z['T3'][0]), top]],                        # T4's west end, over the rock
    ]
    # the tiers and bends as paved roads (painted on the land, drawn on the maps)
    def road(rid, pts, half):
        return {'id': rid, 'half': round(half, 3), 'paved': True, 'pts': [[round(a, 2), round(b, 2), round(c, 2)] for a, b, c in pts]}
    half = 2.5 * S
    mid = lambda k: (Z[k][0] + Z[k][1]) / 2
    tier = lambda k, x0, x1: [(v, mid(k), float(T[k](np.array(v)))) for v in brk(x0, x1)]
    bx = (XL + XB) / 2
    roads = [
        road('castle_road_t1', tier('T1', -XB, XL), half),
        road('castle_road_t2', tier('T2', -XL, XL), half),
        road('castle_road_t3', tier('T3', -XL, XL), half),
        road('castle_road_t4', tier('T4', -XE, XL), half),
        road('castle_road_e1', [(bx, Z['T1'][1], PROMENADE), (bx, Z['T2'][0], PROMENADE)], half),
        road('castle_road_w1', [(-bx, Z['T2'][1], PROMENADE), (-bx, Z['T3'][0], PROMENADE)], half),
        road('castle_road_e2', [(bx, Z['T3'][1], y3), (bx, Z['T4'][0], y3)], half),
        road('castle_forecourt', [(-14.0, mid('T4'), top), (-10.0, Z['R4'][0] - 4.0, top), (-8.0, Z['R4'][0] - 9.0, top)], 4.0),
    ]
    return {
        'top': top, 'citadel': citadel, 'step': S, 'promenade': PROMENADE, 'y3': round(y3, 3),
        'grades': [round(g1, 4), 0.0, round(g, 4), round(g, 4)],
        'tiers': {k: [round(Z[k][0], 3), round(Z[k][1], 3)] for k in ('T1', 'T2', 'T3', 'T4')},
        'x': {'ramp': round(XL, 4), 'bend': round(XB, 4), 't4': round(-XE, 4)},
        'plateau': {'x': [round(-XB, 3), round(XB, 3)], 'z': [round(ZN, 3), round(Z['R4'][0], 3)], 'cut': CUT},
        'walls': walls, 'parapets': parapets, 'towers': towers, 'roads': roads,
    }


def check(H, sample, plan):
    """the face as made: each tier flat across, the bends level; the plateau flat"""
    T, _, _, _ = heights(plan['top'], plan['citadel'])
    bad = []
    for k in ('T1', 'T2', 'T3', 'T4'):
        z0, z1 = plan['tiers'][k]
        for xv in np.linspace(-XL + 2, XL - 2, 9):
            if k == 'T4' and xv < -XE:
                continue
            want = float(T[k](np.array(xv)))
            for zv in np.linspace(z0 + 1.0, z1 - 1.0, 4):
                got = float(sample(H, xv, zv)[0])
                if abs(got - want) > 0.25:
                    bad.append((k, round(xv, 1), round(zv, 1), round(got, 2), round(want, 2)))
    assert not bad, f'castle face not as planned: {bad[:6]}'
    for zv in np.linspace(plan['plateau']['z'][0] + CUT + 2, plan['plateau']['z'][1] - 1.0, 12):
        for xv in np.linspace(-XB + 1.5, XB - 1.5, 9):
            got = float(sample(H, xv, zv)[0])
            assert abs(got - plan['top']) < 0.25, f'castle plateau not flat at ({xv:.1f}, {zv:.1f}): {got:.2f}'
