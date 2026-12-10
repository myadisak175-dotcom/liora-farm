"""town_ground.py  —  the town's own ground, made from its plan (tools/make-metropolis-heightmap.py calls apply() last)

The user, 10 Dec 2026, after a day of fitting the town's walls, flights and walks to the land one spot at a time: "มัว
แต่ ละ แก้ แบบ นี้ ก็ไม่ จบ ต้น เหตุ คือพื้น ใช่ไหม". It was: the land was shaped first (its terraces' edges wavy with noise,
feathered), and every piece of the town was then bent to it (each bank's wall found by scanning the land, a fill raised
behind it, the land dug under a flight, stone to stop a slit). Of the ways offered she chose "ปั้นพื้นใหม่จากผัง" (the
town's ground made from its plan, once) and, inside a terrace, "ลาดเอียงนิดๆ" (gently sloping, not dead flat).

What it does, to the land the rest of the tool made (so everything outside the town, and the lots it chose, stay as
they were):
  1. the two terraces become planes rising gently toward the hill (1.5 % to the north) and along the avenue that
     climbs through the town (0.5 %: the low terrace toward its west end, where the avenue climbs on, the high one
     toward its east): every height between the town's tiers (6.8, 16, 26, 37 m) moved with them in proportion, so
     the banks, the ramps and the citadel's cliff go with their terraces (remap);
  2. the arena and the spire's spur level again, each at its middle's new height; the lane along the west town wall
     on its terraces' planes (it lay across the slope down to the bench by the wall);
  3. each bank between two levels is made along its own line (BANKS: the line its wall's face stands on). Where a wall
     stands (a run) the land in front is the lower level, behind it the lower level still for 2.5 m, then up to the
     terrace in 2.5 m (all under the walk on the wall's top, WALK m deep), the terrace beyond; where no wall stands
     (a gap: the ramps, the stairways, the arena) a plain grass slope, GAP m wide (the arena's floor kept where the
     upper bank's line crosses it);
  4. the avenue's ramps graded again where they cross a bank (their own width, a short shoulder);
  5. the land kept under every stairway's treads and each flight by the town wall (and its landing), grass sloping
     back up beside them (the user's "ให้หญ้าขึ้น").
The plan goes into metropolis.json as `town` (the planes, each bank's line and runs, the profile, the two flights by
the town wall), and the town's pieces are made from it (town-city-world.js, town-city-banks.js): a wall stands on its
line, a flight where the plan put it, nothing found by scanning the land.
"""
import math
import numpy as np

# the town's tiers as the rest of the tool makes them: lower city, low terrace, high terrace, citadel
TIERS = (6.8, 16.0, 26.0, 37.0)
# each terrace a plane: y = y0 + gx * x + gz * z (z south)
PLANES = {
    'low': {'y0': 17.41, 'gx': -0.005, 'gz': -0.015},     # 16.0 where the avenue comes up onto it, at (78, 68)
    'high': {'y0': 26.36, 'gx': 0.005, 'gz': -0.015},     # 26.0 where it comes up onto it, at (-84, -4)
}
# the land across a bank (m behind its line): level for LEVEL, up to the terrace by LEVEL + SLOPE; the walk on the wall
# covers WALK; a gap's grass slope GAP wide; what is made from a bank's line out to BAND in front and behind
PROFILE = {'level': 2.5, 'slope': 2.5, 'walk': 7.5, 'gap': 10.0, 'front': 6.0, 'back': 11.5, 'feather': 2.0}
# the banks: the line each wall's face stands on (going east; the walls' faces as they stood, smoothed, straight
# across the gaps), the runs where a wall stands (between them the gaps), the level below and the terrace above
BANKS = {
    'lower': {
        'below': 'city', 'above': 'low',
        'line': [[-204.0, 79.65], [-191.0, 79.63], [-185.0, 79.52], [-176.5, 79.24], [-158.5, 78.47], [-151.0, 78.27], [-144.0, 78.24], [-139.0, 78.4], [-136.0, 78.63], [-133.5, 78.92], [-131.5, 79.23], [-129.0, 79.71], [-124.5, 80.8], [-117.5, 82.86], [-114.0, 83.81], [-110.5, 84.57], [-108.0, 84.92], [-105.5, 85.05], [-103.0, 84.99], [-93.5, 84.2], [-90.0, 84.03], [-86.0, 84.01], [-83.5, 84.1], [-80.0, 84.34], [-76.5, 84.71], [-72.5, 85.26], [-64.0, 86.61], [-60.0, 87.18], [-54.0, 87.82], [-47.0, 88.26], [-30.5, 88.8], [-25.0, 89.05], [-19.0, 89.49], [-9.0, 90.53], [-6.0, 90.69], [-2.5, 90.58], [1.0, 90.25], [12.0, 89.2], [24.0, 87.8], [34.0, 86.2], [42.0, 84.2], [48.0, 82.2], [53.0, 80.2], [58.0, 78.0], [63.0, 75.5], [67.5, 72.7], [71.5, 69.8], [76.5, 77.5], [84.0, 81.27], [94.0, 80.51], [102.0, 80.09], [107.0, 80.0], [111.0, 80.02], [124.5, 80.37], [133.0, 80.51], [149.5, 80.36], [157.5, 80.41], [165.0, 80.68], [171.0, 81.06], [184.0, 82.06], [191.0, 82.41], [197.0, 82.53], [212.0, 82.54]],
        # (stairways at x -112 and x 0; [3.5, 69.5] runs along the switchback_leg_a curve holding the terrace up to the road hairpin; east end buried inside East Town Wall)
        'runs': [[-190.6, -115.1], [-108.9, -3.5], [3.5, 69.5], [85.0, 206.5]],
    },
    'upper': {
        'below': 'low', 'above': 'high',
        'line': [[-204.0, 26.09], [-191.0, 26.03], [-187.0, 25.84], [-183.5, 25.56], [-178.5, 25.0], [-175.5, 24.59], [-159.5, 21.95], [-152.0, 20.9], [-146.0, 20.21], [-140.5, 19.68], [-135.5, 19.34], [-132.0, 19.25], [-129.5, 19.28], [-126.0, 19.47], [-117.0, 20.42], [-113.5, 20.63], [-110.0, 20.6], [-96.0, 20.05], [-91.5, 19.95], [-86.0, 19.98], [-78.0, 20.17], [-70.5, 20.46], [-64.5, 20.81], [-59.5, 21.24], [-49.0, 22.36], [-45.5, 22.65], [-42.5, 22.82], [-36.5, 22.95], [-22.5, 22.84], [-15.5, 23.01], [-10.5, 23.34], [-5.5, 23.88], [-1.0, 24.54], [6.5, 25.8], [9.0, 26.13], [11.5, 26.35], [15.5, 26.53], [19.0, 26.48], [21.5, 26.27], [32.5, 24.76], [36.0, 24.35], [41.5, 23.85], [50.0, 23.36], [59.0, 23.1], [68.0, 23.1], [172.5, 23.96], [180.0, 23.89], [196.5, 23.34], [212.0, 23.3]],
        # (stairway at x 14 and at x 74 east_alley_steps; their end walls against the stairs' sides; east end inside East Wall;
        # its last run goes on from the arena's wall: `arena_edge`, joined at x 186)
        'runs': [[-190.6, -113.0], [-93.0, 10.7], [17.3, 70.7], [186.0, 210.5]],
        'joins': [186.0],
    },
    # East of the arena stairs the high terrace turns round the arena (Codex, #463: from the stairs to the arena's west
    # shoulder). Her "แก้" (10 Dec 2026), of the earth mound left before it and its end stopping beside the arena's earth
    # slope: the wall goes on round the arena's north, 42 m from its middle (8 m outside its stands, clear of the high
    # terrace's houses), and bends into the upper wall's line east of the arena, where it joins the upper wall's run (no
    # end walls at a join: `joins`). Before it the land is level out to `front` (m, by x): the arena's floor near the
    # arena, the low terrace beyond; the upper bank's grass slope no longer shapes the land along it (`extent`).
    'arena_edge': {
        'below': 'low', 'above': 'high',
        'line': [[77.05, 23.1], [81, 21], [85, 18], [89, 15], [93, 11.5], [96, 8],
                 [99, 5], [100.47, 3.24], [102.81, 1.24], [105.33, -0.49], [107.82, -2.13], [110.18, -3.88],
                 [112.61, -5.53], [115.14, -7.01], [117.77, -8.3], [120.48, -9.41], [123.27, -10.33], [126.11, -11.05],
                 [128.99, -11.57], [131.91, -11.89], [134.84, -12], [137.77, -11.91], [140.68, -11.61], [143.57, -11.12],
                 [146.42, -10.42], [149.21, -9.52], [151.93, -8.43], [154.57, -7.16], [157.12, -5.7], [159.56, -4.07],
                 [161.87, -2.28], [164.06, -0.33], [167.17, 3], [168.92, 5.44], [170.76, 8.52], [172.66, 11.96],
                 [174.59, 15.44], [176.52, 18.67], [178.42, 21.35], [180.26, 23.17], [182, 23.823], [188, 23.623]],
        'runs': [[77.05, 186.0]],
        'joins': [186.0],
        'extent': [77.05, 188.0],
        'front': [[77.0, 16.0], [178.0, 16.0], [184.0, 6.0]],
    },
}
# the banks are made from x WEST to EAST (outside it, by the town wall, the land the tool made: the bench along the wall)
WEST, EAST = -197.0, 212.0
# the lane along the inside of the west town wall (town-city-world.js: WL1 on the low terrace, WL2 on the high one, x
# -192.5): its terrace's plane under it and its houses' fronts, out to x LANE[0] (the land falls from there to the
# bench along the wall, under the houses between the lane and the wall); between the banks, z within each terrace
LANE = {'x': (-197.5, -189.0), 'fade': 2.0, 'high_north': -30.0}
# east wall terrace edge: level each terrace cleanly up to the inner face of the East Town Wall (preventing wall-bench
# trenches and grass spikes inside the city while keeping the outer wall face untouched)
EAST_WALL = [(-78.0, 196.0), (12.0, 212.0), (82.0, 208.0)]
EAST_LANE = {'x0': 186.0, 'fade': 3.0, 'high_north': -52.0}
# the two flights by the town wall (x; one up each bank): their top beyond the walk on the terrace above, a landing
# of stone beyond that; built by town-city-banks.js from what is written here
FLIGHTS = {'x': -192.5, 'w': 2.4, 'landing': 2.0, 'top': 2.4, 'step': (0.18, 0.34)}
# what is kept level: the arena's floor and the spire's spur (district ids), each at its middle's new height, made before
# the banks (so a bank's land behind its wall is the terrace's, not a pad's edge); the upper bank's line runs through
# the arena: there the arena's floor stands (its circle and its edge, ARENA_EDGE m beyond it)
PADS = ('arena', 'arcane_spire')
ARENA_EDGE = 8.0
# under a stairway's or a flight's treads the land stays this far down, and rises from its sides at this slope
UNDER = {'stair': 0.1, 'flight': 0.3, 'slope': 0.8, 'side': 0.9}


def plane(name, x, z):
    p = PLANES[name]
    return p['y0'] + p['gx'] * x + p['gz'] * z


def offsets(x, z):
    """how far each tier moves at (x, z): the low terrace, the high one (the city and the citadel stay)"""
    return plane('low', x, z) - TIERS[1], plane('high', x, z) - TIERS[2]


def remap(y, x, z):
    """a height between the tiers moved with its terraces in proportion; the city (6.8) and the citadel (37) stay"""
    y = np.asarray(y, float)
    a, b = offsets(np.asarray(x, float), np.asarray(z, float))
    s1 = np.clip((y - TIERS[0]) / (TIERS[1] - TIERS[0]), 0.0, 1.0)
    s2 = np.clip((y - TIERS[1]) / (TIERS[2] - TIERS[1]), 0.0, 1.0)
    s3 = np.clip((y - TIERS[2]) / (TIERS[3] - TIERS[2]), 0.0, 1.0)
    d = np.where(y < TIERS[1], a * s1, np.where(y < TIERS[2], a * (1.0 - s2) + b * s2, b * (1.0 - s3)))
    return y + d


def line_z(bank, x):
    ln = np.asarray(BANKS[bank]['line'], float)
    return np.interp(x, ln[:, 0], ln[:, 1])


def in_runs(bank, x):
    x = np.asarray(x, float)
    out = np.zeros(x.shape, bool)
    for x0, x1 in BANKS[bank]['runs']:
        out |= (x >= x0) & (x <= x1)
    return out


def run_weight(bank, x):
    x = np.asarray(x, float)
    out = np.zeros(x.shape, float)
    joins = BANKS[bank].get('joins', [])
    for x0, x1 in BANKS[bank]['runs']:
        # (where another bank's run goes on from this one's end, its wall's step held a few metres past the end, over
        # where the two banks' lands fade into each other: `extent`)
        w0 = sm(x0 - 4.4, x0 - 3.0, x) if x0 in joins else sm(x0 - 1.4, x0 + 0.4, x)
        w1 = np.ones_like(x) if x1 >= 200.0 else (1.0 - sm(x1 + 3.0, x1 + 4.4, x)) if x1 in joins else (1.0 - sm(x1 - 0.4, x1 + 1.4, x))
        out = np.maximum(out, w0 * w1)
    return out


def extent(bank, x):
    """0..1: where along x a bank with its own `extent` makes the land (its ends faded over a metre or so)"""
    a, b = bank['extent']
    return sm(a - 1.0, a + 0.4, x) * (1.0 - sm(b - 0.4, b + 1.0, x))


def sm(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def stair_shape(rise, landing, step):
    """a flight's treads as town-alleys-kit.js lays them: (n, run, the line under every tread's front edge)"""
    srise, going = step
    n = max(1, round(rise / 2 / srise))
    run = 2 * n * going + landing
    fr, rs = rise / 2, rise / 2 / n

    def under(u):
        u = np.asarray(u, float)
        return np.where(u < n * going, rs * u / going,
                        np.where(u < n * going + landing, fr,
                                 np.where(u < run, fr + rs * (u - n * going - landing) / going, rise)))
    return n, run, under


def apply(H, WX, WZ, CELL, X0, Z0, inside, roads, districts, catmull, flatten_pad, sample):
    """the town's ground on H (changed in place and returned); `inside`: 0..1, the town within its outer wall; roads:
    the tool's ROADS (their heights moved with the land, in place); districts: DISTRICTS (the same). Returns the plan's
    `town` section."""
    P = PROFILE
    # ---- 1. the terraces' planes, every height between the tiers with them
    H[:] = H + (remap(H, WX, WZ) - H) * inside
    for r in roads:
        r['pts'] = [(p[0], p[1], float(remap(p[2], p[0], p[1]))) for p in r['pts']]
    for d in districts:
        d['y'] = round(float(remap(d['y'], d['x'], d['z'])), 2)

    # ---- 2. the arena's floor and the spire's spur level again, each at its middle's new height
    arena = None
    for d in districts:
        if d['id'] in PADS:
            d['y'] = round(float(sample(H, [d['x']], [d['z']])[0]), 2)
            flatten_pad(d['x'], d['z'], d['w'], d['d'], d['y'], feather=8.0, circle=d.get('circle', False))
            flatten_pad(d['x'], d['z'], d['w'] * 0.92, d['d'] * 0.92, d['y'], feather=4.5, circle=d.get('circle', False))
            if d.get('circle'):
                arena = (d['x'], d['z'], d['w'] / 2, d['y'])

    # ---- 3. the lane along the west town wall on its terraces' planes (it lay across the slope down to the bench: a
    # metre and more from its one side to the other)
    lx0, lx1 = LANE['x']
    i0l, i1l = int((lx0 - LANE['fade'] - 1 - X0) / CELL), int((lx1 + LANE['fade'] + 1 - X0) / CELL) + 1
    for terr, zlo, zhi in (('low', None, None), ('high', LANE['high_north'], None)):
        jz0, jz1 = int((-60 - Z0) / CELL), int((110 - Z0) / CELL)
        sub2 = (slice(jz0, jz1), slice(i0l, i1l))
        x, z, h = WX[sub2], WZ[sub2], H[sub2]
        if terr == 'low':
            za, zb = line_z('upper', x) + P['front'] - 3.0, line_z('lower', x) - P['walk']
        else:
            za, zb = np.full(x.shape, LANE['high_north']), line_z('upper', x) - P['walk']
        f = LANE['fade']
        w = sm(lx0 - f, lx0, x) * (1.0 - sm(lx1, lx1 + f, x)) * sm(za - f, za, z) * (1.0 - sm(zb, zb + f, z))
        h[:] = h * (1.0 - w) + plane(terr, x, z) * w
        H[sub2] = h

    # ---- 3b. level the terraces cleanly up to the inner face of the East Town Wall (so no wall-bench trench forms)
    ew_z = np.array([p[0] for p in EAST_WALL], float)
    ew_x = np.array([p[1] for p in EAST_WALL], float)
    ex0, ef = EAST_LANE['x0'], EAST_LANE['fade']
    i0e, i1e = int((ex0 - ef - 1 - X0) / CELL), int((218.0 - X0) / CELL) + 1
    jz0e, jz1e = int((-72 - Z0) / CELL), int((100 - Z0) / CELL)
    for terr in ('low', 'high'):
        sub_e = (slice(jz0e, jz1e), slice(i0e, i1e))
        x, z, h = WX[sub_e], WZ[sub_e], H[sub_e]
        xw = np.interp(z, ew_z, ew_x)
        if terr == 'low':
            za, zb = line_z('upper', x) + P['front'] - 3.0, line_z('lower', x) - P['walk']
            fz = 2.0
        else:
            za, zb = np.full(x.shape, EAST_LANE['high_north']), line_z('upper', x) - P['walk']
            fz = 4.0
        w = sm(ex0 - ef, ex0, x) * (1.0 - sm(xw - 0.2, xw + 1.8, x)) * sm(za - fz, za, z) * (1.0 - sm(zb, zb + 2.0, z))
        h[:] = h * (1.0 - w) + plane(terr, x, z) * w
        H[sub_e] = h

    # ---- 4. each bank along its line
    zmin = min(min(p[1] for p in b['line']) for b in BANKS.values()) - 14.0
    zmax = max(max(p[1] for p in b['line']) for b in BANKS.values()) + P['front'] + 2
    j0, j1 = int((zmin - Z0) / CELL), int((zmax - Z0) / CELL) + 1
    i0, i1 = int((WEST - 4 - X0) / CELL), int((218.0 - X0) / CELL) + 1
    sub = (slice(j0, j1), slice(i0, i1))
    x, z, h = WX[sub], WZ[sub], H[sub]
    xw_b = np.interp(z, ew_z, ew_x)
    levels = {}
    for name, bank in BANKS.items():
        zl = line_z(name, x)
        d = zl - z                                             # m behind the line (north of it)
        # (the level below: the city's land a few metres before the wall, as the tool made it; a terrace's plane)
        if bank['below'] == 'city':
            xs = np.arange(WEST - 4, EAST + 4.01, 1.0)
            ref = np.array([np.median(sample(H, np.full(7, xv), line_z(name, xv) + np.linspace(5.0, 8.0, 7))) for xv in xs])
            low = np.interp(x, xs, ref)
            levels[name] = {'below': [[float(a), round(float(b), 3)] for a, b in zip(xs[::4], ref[::4])]}
        else:
            low = plane(bank['below'], x, z)
            if arena and name == 'arena_edge':                 # (the arena's floor before its wall, as its pad lies: level
                #                                                to 37 m from its middle, the low terrace from 45 m)
                ra = np.hypot(x - arena[0], z - arena[1])
                low = low + (arena[3] - low) * (1.0 - sm(arena[2], arena[2] + 8.0, ra))
        up = plane(bank['above'], x, z)
        rw = run_weight(name, x)
        prof_run = np.where(d < P['level'], low, np.where(d < P['level'] + P['slope'], low + (up - low) * (d - P['level']) / P['slope'], up))
        prof_gap = low + (up - low) * np.clip(d / P['gap'], 0.0, 1.0)
        prof = prof_gap * (1.0 - rw) + prof_run * rw
        # (made from the line out to `front` before it and `back` behind it, fading gently into the terrace over the area
        # north of the walk so pad edges like the arena never steepen past GROUND.steep; east end held to the wall centreline)
        back_end = 13.5 if name == 'lower' else P['back']
        front = np.interp(x, *np.asarray(bank['front'], float).T) if 'front' in bank else P['front']
        w = sm(-front, -front + P['feather'], d) * (1.0 - sm(P['walk'] + 0.3, back_end, d))
        w *= sm(WEST - 3.0, WEST, x) * (1.0 - sm(212.0, 214.5, x)) * (1.0 - sm(xw_b - 0.2, xw_b + 1.8, x))
        if 'extent' in bank:
            w *= extent(bank, x)
        else:                                                  # (another bank's own stretch: not this one's land there)
            for other in BANKS.values():
                if other is not bank and 'extent' in other and other['above'] == bank['above'] and other['below'] == bank['below']:
                    w *= 1.0 - extent(other, x)
        if arena and name == 'upper':                          # (the arena's floor where the upper bank's line crosses it)
            w *= sm(arena[2] + ARENA_EDGE - 2.0, arena[2] + ARENA_EDGE + 2.0, np.hypot(x - arena[0], z - arena[1]))
        h[:] = h * (1.0 - w) + prof * w
    H[sub] = h

    # ---- 5. the ramps graded again where they cross a bank (their own width; a 3 m shoulder, 4.5 m along switchbacks)
    for r in roads:
        if 'steps' in r['id']:
            continue
        dense = np.array(catmull(r['pts'], step=1.0))
        near = np.zeros(len(dense), bool)
        for name in BANKS:
            dl = line_z(name, dense[:, 0]) - dense[:, 1]
            near |= (dl > -P['front']) & (dl < P['back']) & (dense[:, 0] > WEST) & (dense[:, 0] < EAST)
        shoulder = 4.5 if 'switchback' in r['id'] else 3.0
        # (each stretch of it near a bank on its own)
        k = 0
        while k < len(dense):
            if not near[k]:
                k += 1
                continue
            e = k
            while e + 1 < len(dense) and near[e + 1]:
                e += 1
            if e > k:
                grade_strip(H, WX, WZ, CELL, X0, Z0, dense[max(0, k - 2):e + 3], r['half'], shoulder)
            k = e + 1

    # ---- 6. the stairways on their own line (the land along it, filled where it stood lower, a 3 m shoulder; where
    # the land beside rises over it, grass back up at UNDER['slope']), the flights by the town wall over the land
    for r in roads:
        if 'steps' not in r['id']:
            continue
        a, b = r['pts'][0], r['pts'][-1]
        n = max(2, int(math.hypot(b[0] - a[0], b[1] - a[1])))
        grade_strip(H, WX, WZ, CELL, X0, Z0, np.array([[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] for t in np.linspace(0.0, 1.0, n + 1)]), r['half'] + 0.3, 3.0)
        # (town-city-world.js lays its treads from 0.1 m over its way's line: the land no higher than that line)
        keep_under(H, WX, WZ, CELL, X0, Z0, (a[0], a[1]), (b[0], b[1]), lambda u, L, a=a, b=b: a[2] + (b[2] - a[2]) * np.clip(u / L, 0.0, 1.0) + 0.1 - UNDER['stair'],
                   r['half'], 1.0, UNDER['slope'])
    flights = []
    for name in ('upper', 'lower'):
        fx = FLIGHTS['x']
        zl = float(line_z(name, fx))
        top = zl - P['walk'] - 0.4                             # (its top tread just past the walk on the wall: its treads
        #                                                        are under the terrace only beside the walk; its landing
        #                                                        ends where the bank's slope beside it is up)
        y0 = float(sample(H, [fx], [zl + 6.0])[0])             # (its foot on the level below)
        rise = float(plane(BANKS[name]['above'], fx, top)) - y0
        n, run, under = stair_shape(rise, FLIGHTS['landing'], FLIGHTS['step'])
        bottom = top + run
        end = run + FLIGHTS['top']
        wl = FLIGHTS['w']
        x0 = BANKS[name]['runs'][0][0]
        wide = max(wl, x0 - 0.28 - (fx - wl / 2))              # (widened east to the wall's end beside it)
        mid = fx - wl / 2 + wide / 2

        def line(u, under=under, run=run, end=end, rise=rise, y0=y0):
            # (a hand's breadth under its treads and its landing; none at its foot, a little at the landing's far end)
            m = np.minimum(UNDER['flight'] * np.clip(u / 1.5, 0.0, 1.0), 0.12 + (UNDER['flight'] - 0.12) * np.clip((end - u) / 1.5, 0.0, 1.0))
            return y0 + np.where(u <= end, under(np.minimum(u, run)) - m, rise - 0.12 + 0.5 * (u - end))
        # (east of the wall's end beside it only under the walk: the land's pieces are 2 m a side, and the treads by the
        # wall must have the land under them; past the walk the wall holds the terrace)
        keep_under(H, WX, WZ, CELL, X0, Z0, (mid, bottom), (mid, bottom - end - 8.0), lambda u, L, f=line: f(u),
                   wide / 2, UNDER['side'], UNDER['slope'], xmax=lambda zz, zl=zl, x0=x0: np.where(zl - zz < P['walk'], x0 + 0.85, x0 - 0.25))
        flights.append({'bank': name, 'x': fx, 'w': wide, 'top': round(top, 3), 'bottom': round(bottom, 3), 'base': round(y0, 3),
                        'rise': round(rise, 3), 'run': round(run, 3), 'n': n, 'landing': FLIGHTS['landing'], 'topLanding': FLIGHTS['top']})

    return {
        'tiers': list(TIERS), 'planes': PLANES, 'profile': PROFILE,
        'banks': {k: {'below': v['below'], 'above': v['above'], 'line': v['line'], 'runs': v['runs'], **({'joins': v['joins']} if 'joins' in v else {}), **levels.get(k, {})} for k, v in BANKS.items()},
        'west': WEST, 'east': EAST, 'flights': flights,
    }


def grade_strip(H, WX, WZ, CELL, X0, Z0, pts, half, shoulder):
    """a way's own surface along pts [(x, z, y) …]: its width at its height, a shoulder fading into the land (nothing
    past its two ends: the way goes on there as the land has it)"""
    xs, zs = pts[:, 0], pts[:, 1]
    reach = half + shoulder + 1.0
    i0, i1 = int((xs.min() - reach - X0) / CELL), int((xs.max() + reach - X0) / CELL) + 2
    j0, j1 = int((zs.min() - reach - Z0) / CELL), int((zs.max() + reach - Z0) / CELL) + 2
    sub = (slice(max(0, j0), j1), slice(max(0, i0), i1))
    x, z, h = WX[sub], WZ[sub], H[sub]
    best = np.full(x.shape, np.inf)
    yat = np.zeros(x.shape)
    past = np.zeros(x.shape, bool)
    last = len(pts) - 2
    for k in range(len(pts) - 1):
        ax, az, ay = pts[k]
        bx, bz, by = pts[k + 1]
        vx, vz = bx - ax, bz - az
        l2 = max(vx * vx + vz * vz, 1e-9)
        t0 = ((x - ax) * vx + (z - az) * vz) / l2
        t = np.clip(t0, 0.0, 1.0)
        dd = np.hypot(x - ax - vx * t, z - az - vz * t)
        m = dd < best
        best[m] = dd[m]
        yat[m] = (ay + (by - ay) * t)[m]
        past[m] = ((t0 < 0.0) & (k == 0) | (t0 > 1.0) & (k == last))[m]
    w = (1.0 - sm(half, half + shoulder, best)) * (~past)
    h[:] = h * (1.0 - w) + yat * w
    H[sub] = h


def keep_under(H, WX, WZ, CELL, X0, Z0, a, b, height, half, side, slope, xmax=None):
    """the land no higher than height(u, L) under a straight way from a to b (u: m along it), level with that for `side`
    beyond its edges, rising from there at `slope` (a stairway's, a flight's sides: grass back up to the land); nothing
    east of xmax(z)"""
    ax, az = a
    bx, bz = b
    L = math.hypot(bx - ax, bz - az)
    ux, uz = (bx - ax) / L, (bz - az) / L
    reach = half + side + 12.0
    i0, i1 = int((min(ax, bx) - reach - X0) / CELL), int((max(ax, bx) + reach - X0) / CELL) + 2
    j0, j1 = int((min(az, bz) - reach - Z0) / CELL), int((max(az, bz) + reach - Z0) / CELL) + 2
    sub = (slice(max(0, j0), j1), slice(max(0, i0), i1))
    x, z, h = WX[sub], WZ[sub], H[sub]
    u = (x - ax) * ux + (z - az) * uz
    v = np.abs(-(x - ax) * uz + (z - az) * ux)
    inside = (u >= -0.5) & (u <= L + 0.5) & (True if xmax is None else x < xmax(z))
    lim = height(np.clip(u, 0.0, L), L) + slope * np.maximum(0.0, v - half - side)
    m = inside & (lim < h)
    h[m] = lim[m]
    H[sub] = h
