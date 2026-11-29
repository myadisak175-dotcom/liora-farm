# make-cave-room-map.py  —  the map of a room of the caves' kit, as a game shows one (game-map.js): the room seen from
# straight above, painted the way the hill village's map is (tools/make-hill-village-map.py), as the forest hall's is
# (tools/make-cave-map.py), in the room's own tones
#
# Asked for on 29 Nov 2026, in the green hall: "ขอโหมดเต็มจอ พร้อมกับทำแผนที่ค่ะ". Reads only what tools/make-cave-room.py
# baked (assets/caves/NAME.bin + .json) and paints the map from it, so the map is the room as it is: that tool paints it
# again each time it bakes a room. Writes assets/maps/cave-room-NAME-map.webp (north, the game's -z, at the top) and its
# .json (the part of the world the picture covers). cave-room.html shows it with game-map.js, as the hill village shows its
# own: a small round map at the top that follows her; a tap on it opens the whole room, a pin on each of its places (the
# place's "icon" in the room's description, else 📍).
#
#   python3 tools/make-cave-room-map.py NAME [NAME ...]       python3 tools/make-cave-room-map.py all   (every room baked)
#   (Termux: pip install numpy scipy pillow)
#
# How it is painted. A room's floors may lie over one another (cave-level.js: a column's spans); each storey is painted on
# its own and laid over the ones under it, from the lowest up:
#   1. the rock round the room, dark, in the room's rock's tone;
#   2. a floor: what lies on it (the bake's paint: each kind of ground in its map colour, MAPCOL, laid in the room's own order
#      as the ground's shader lays them, cave-ground.js; bare stone where none lies; laid stone pale), lit from the
#      north-west so its hills and edges show, paler the higher it stands; its faces in the room's rock, lit or in shade;
#      its water by depth, a dark line at its edge; where flowers grow thick, paler, a few of them a speck each;
#   3. a floor over another. One that runs on level with the floor round it (the hall's floor over a tunnel under it) is
#      painted as that floor is, the tunnel hidden. One RAISED over what is round it (a bridge, an arch, a ledge, a stair's
#      upper turn): its shadow on what is under it first, then the floor itself, flatter and more of the rock's tone the
#      higher it stands, the fainter the higher it is over what is under it (an arch high over a meadow lets the meadow be
#      seen; a stair's turn over the one below hides it), a dark line round it;
#   4. the falls: a pale streak from the lip, foam where each lands.
# A bit of floor too small to matter (SPECK: an overhang's top a hand or two across, along the walls) is left out.
#
# To change its look: PPM (pixels to a metre), MARGIN (rock shown round the room), MAPCOL (a kind of ground's colour on the
# map: a kind not listed takes its picture's own colour, the bake's `mean`, lightened), COL.
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'assets/caves', ROOT / 'assets/maps'
PPM, MARGIN, SS = 10, 3.0, 2                       # pixels to a metre; metres of rock round the room; drawn this much larger, then made small
SPECK = 3.0                                        # m2: a bit of a storey smaller than this is left out
NONE = -32768                                      # (the floor map's: no span here)
MAPCOL = {                                         # a kind of ground on the map (the village map's own colours where it has the thing)
    'lawn': '#93cf55', 'turf': '#86c450', 'moss': '#5f9b4b', 'leaves': '#a07a45',
    'earth': '#b88d58', 'sand': '#e4d29a', 'gravel': '#aaa18f', 'paving': '#d2c6a8',
}
COL = {
    'edge': '#18232a', 'laid': '#dad0b8', 'pale': '#f6f3df',
    'water_shallow': '#8fdaf2', 'water_deep': '#3b98cf', 'water_edge': '#2a7fb0',
    'flowers': '#eef3d6', 'flower': (255, 255, 250), 'foam': '#ffffff', 'foam_ring': '#bfe8f6',
    'shadow': 0.36,                                # how dark a floor over another makes what is under it
    'high': 0.55,                                  # how much of a floor raised high (an arch) hides what is under it
}
HIGH = 9.0                                         # m over what is under it: an arch, drawn as one faint band of rock (a ledge lower than this: as itself)
rgb = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def paint_room(name):
    J = json.loads((SRC / f'{name}.json').read_text(encoding='utf-8'))
    if not J.get('kit'):
        raise SystemExit(f'{name}: not a room of the kit (tools/make-cave-map.py paints the older rooms)')
    B = (SRC / f'{name}.bin').read_bytes()
    F = J['bin']['floor']
    nx, nz, cell, fx0, fz0, K = F['nx'], F['nz'], F['cell'], F['x0'], F['z0'], F.get('layers', 1)
    n = nx * nz
    span = lambda key, dt, c=1: np.frombuffer(B, dt, n * K * c, F[key]).reshape((K, nx, nz) + ((c,) if c > 1 else ()))
    fl = span('floor', '<i2').astype(float)
    paint = span('paint', np.uint8, 4).astype(float) / 255
    paint2 = span('paint2', np.uint8, 4).astype(float) / 255 if 'paint2' in F else None
    water = span('water', '<i2').astype(float) if 'water' in F else None
    has = fl != NONE
    # a bit of a storey too small to matter, left out
    for s in range(K):
        lab, count = ndi.label(has[s], structure=np.ones((3, 3)))
        if count:
            size = ndi.sum(np.ones(lab.shape), lab, index=np.arange(1, count + 1))
            has[s] &= ~np.isin(lab, np.flatnonzero(size * cell * cell < SPECK) + 1)
    H = np.where(has, fl / 100, np.nan)
    if not has.any():
        raise SystemExit(f'{name}: no floor')

    # a storey over another: RAISED over what is round it (a bridge, an arch, a ledge, a stair's upper turn), or running on
    # level with the floor round it (a hall's floor over a tunnel). Judged at each column of it, from a ring round it 1.6 to
    # 2 m out: at each point of the ring past its edge (where this storey goes on, at any height, it is not: an arch's top
    # steps), the highest floor there that is not over this one (rock does not count); this one is raised if it stands 0.8 m
    # or more over most of them. A column whose ring meets only itself (the middle of a wide arch) takes its nearest judged
    # column's word
    raised = np.zeros((K, nx, nz), bool)
    ring = [(int(round(r * np.cos(a))), int(round(r * np.sin(a)))) for r in (4, 5) for a in np.linspace(0, 2 * np.pi, 16, endpoint=False)]
    pad = 6
    Hp = np.pad(H, ((0, 0), (pad, pad), (pad, pad)), constant_values=np.nan)
    for s in range(1, K):
        if not has[s].any():
            continue
        ups = []
        for di, dk in ring:
            there = Hp[:, pad + di:pad + di + nx, pad + dk:pad + dk + nz]                  # every storey's floor at the ring's point
            same = ~np.isnan(there[s])                                                 # this storey going on: not counted
            under = np.where(there <= H[s][None] + 0.8, there, np.nan)                 # floors there not over this one
            best = np.where(np.isnan(under).all(0), np.nan, np.nanmax(np.where(np.isnan(under), -1e9, under), 0))
            ups.append(np.where(same | ~has[s], np.nan, H[s] - best))
        ups = np.array(ups)
        seen = ~np.isnan(ups).all(0)
        with np.errstate(all='ignore'):
            judged = np.nanmedian(np.where(seen[None], ups, 0.0), 0) >= 0.8
        if seen.any() and (has[s] & ~seen).any():
            near = ndi.distance_transform_edt(~(seen & has[s]), return_distances=False, return_indices=True)
            judged = np.where(seen, judged, judged[tuple(near)])
        raised[s] = has[s] & judged

    # the picture's frame: every floor of the room and some rock round it
    ii, kk = np.where(has.any(0))
    X0, X1 = fx0 + ii.min() * cell - MARGIN, fx0 + ii.max() * cell + MARGIN
    Z0, Z1 = fz0 + kk.min() * cell - MARGIN, fz0 + kk.max() * cell + MARGIN
    W, Hh = int(round((X1 - X0) * PPM)), int(round((Z1 - Z0) * PPM))
    X1, Z1 = X0 + W / PPM, Z0 + Hh / PPM
    KP = PPM * SS                                                             # (pixels to a metre while it is drawn)
    PX, PZ = np.meshgrid(X0 + (np.arange(W * SS) + 0.5) / KP, Z0 + (np.arange(Hh * SS) + 0.5) / KP)      # (rows: z, north at the top)
    gi, gk = (PX - fx0) / cell, (PZ - fz0) / cell
    lin = lambda A: ndi.map_coordinates(A, [gi, gk], order=1, mode='nearest')
    soft = lambda M, sig=1.2: ndi.gaussian_filter(lin(M.astype(float)), sig * SS)    # a mask with smooth edges, not the grid's steps

    def fill(A):                                                              # (no value: the nearest one's, so an edge reads no false cliff)
        gone = np.isnan(A)
        if gone.all():
            return np.zeros_like(A)
        return A[tuple(ndi.distance_transform_edt(gone, return_distances=False, return_indices=True))]

    look = J.get('look', {})
    rock_t = np.array(look.get('rock', [0.8, 0.85, 0.95]), float)
    floor_t = np.array(look.get('floor', [0.62, 0.66, 0.74]), float)
    bare = 55 + floor_t * 150                                                 # bare stone underfoot
    face_lit = 70 + rock_t * 125; face_dark = face_lit * 0.5                  # the rock's faces, lit or in shade
    rock_out = rgb('#26323a') * 0.82 + rock_t * 26; rock_out2 = rock_out * 1.22
    kinds = F.get('kinds', [])
    mapcol = lambda k: rgb(MAPCOL[k['name']]) if k['name'] in MAPCOL else np.clip(np.array(k.get('mean', [0.5, 0.5, 0.5])) * 255 * 1.25, 0, 255)
    mid = float(np.nanmedian(H[0]))                                           # (the room's own floor: paler over it, darker under it)
    rng = np.random.default_rng(7)
    drift = ndi.zoom(rng.random((Hh * SS // 40 + 3, W * SS // 40 + 3)), 40, order=3)[:Hh * SS, :W * SS]

    # the flowers, each given to the storey it grows on: how thick they grow (per column), and a few to draw one by one
    thick = np.zeros((K, nx, nz)); dots = [np.zeros((0, 2)) for _ in range(K)]
    if 'flowers' in J['bin']:
        Fb = J['bin']['flowers']
        root = np.frombuffer(B, '<f4', Fb['count'] * 3, Fb['root']).reshape(-1, 3)
        ci = np.clip(np.round((root[:, 0] - fx0) / cell).astype(int), 0, nx - 1); ck = np.clip(np.round((root[:, 2] - fz0) / cell).astype(int), 0, nz - 1)
        for s in range(K):
            on = has[s, ci, ck] & (np.abs(H[s, ci, ck] - root[:, 1]) < 0.8)
            np.add.at(thick[s], (ci[on], ck[on]), 1.0 / (cell * cell))          # (flowers a square metre)
            dots[s] = root[on][::7][:, [0, 2]]

    def storey(s):
        """storey s painted on its own: its colours, and its height at every point"""
        h = lin(fill(H[s]))
        dz, dx = np.gradient(ndi.gaussian_filter(h, 1.4 if s == 0 else 3.0), 1 / KP)
        light = np.clip(1.0 + (dx + dz) * 0.31, 0.55, 1.35)                    # lit from the north-west
        img = np.broadcast_to(bare, h.shape + (3,)).copy()
        img *= (0.92 + 0.12 * drift)[..., None]
        # what lies there, each kind laid over the ones before it (cave-ground.js lays them so)
        for k in kinds:
            at = k['at']
            byte = paint[s][..., at] if at < 3 else (paint2[s][..., at - 3] if paint2 is not None else None)
            if byte is None:
                continue
            a = sm(0.32, 0.62, lin(byte))[..., None]
            img = img * (1 - a) + mapcol(k) * (0.95 + 0.1 * drift[..., None]) * a
        laid = sm(0.35, 0.65, lin(((paint[s][..., 3] >= 0.5) & (paint[s][..., 3] < 0.78)).astype(float)))[..., None]
        img = img * (1 - laid) + rgb(COL['laid']) * laid
        # where flowers grow thick, paler
        if thick[s].any():
            bloom = (sm(2.0, 14.0, ndi.gaussian_filter(lin(thick[s]), 1.6 * SS)) * 0.62)[..., None]
            img = img * (1 - bloom) + rgb(COL['flowers']) * bloom
        # paler the higher it stands, darker the deeper
        high = sm(mid - 2.0, mid + 12.0, h)[..., None] * 0.34
        img = img * (1 - high) + rgb(COL['pale']) * high
        # its faces: the rock
        face = sm(0.6, 1.1, np.hypot(dx, dz))[..., None]
        img = img * (1 - face) + (face_dark + (face_lit - face_dark) * sm(0.6, 1.3, light)[..., None]) * face
        img *= (0.84 + 0.16 * np.clip(light, 0.6, 1.2) / 1.2)[..., None]
        # its water, by depth, a dark line at its edge
        if water is not None:
            wl = water[s]
            wet_c = has[s] & (wl != NONE)
            if J.get('worn'):                               # (a worn water's surface is laid out past its bars: only where it is over the ground is water)
                wet_c &= wl > fl[s] + 1
            if wet_c.any():
                depth = lin(fill(np.where(wet_c, (wl - fl[s]) / 100, np.nan)))
                wet = soft(wet_c) > 0.5
                colour = rgb(COL['water_shallow']) + (rgb(COL['water_deep']) - rgb(COL['water_shallow'])) * sm(0.05, 1.1, depth)[..., None]
                colour *= (0.97 + 0.06 * drift[..., None])
                img[wet] = colour[wet]
                rim = ndi.binary_dilation(wet, iterations=SS) & ~wet
                img[rim] = img[rim] * 0.25 + rgb(COL['water_edge']) * 0.75
        # a few of its flowers, a speck each
        if len(dots[s]):
            pic = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(pic)
            r = 0.13 * KP
            for x, z in dots[s]:
                cx, cy = (x - X0) * KP, (z - Z0) * KP
                d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=COL['flower'])
            img = np.asarray(pic).astype(float)
        return img, h

    # ---- 1. the rock round the room
    canvas = rock_out * (1 - drift[..., None]) + rock_out2 * drift[..., None]
    top = np.full(PX.shape, np.nan)                                           # the height of the highest floor laid so far at each point

    def lay(up, img, h, alpha):
        """a raised floor laid on the picture: its shadow on what is under it, itself, its edge where it stands over what is past it"""
        nonlocal canvas, top
        shade = ndi.gaussian_filter(ndi.shift(up.astype(float), (0.8 * KP, 0.8 * KP), order=0), 1.5 * SS) * COL['shadow']
        canvas *= (1 - shade * (1 - up))[..., None]
        a = (up * alpha)[..., None]
        canvas = canvas * (1 - a) + img * a
        ring = ndi.binary_dilation(up, iterations=SS) & ~up
        low = ring & ~(np.abs(np.nan_to_num(top, nan=-1e9) - ndi.grey_dilation(np.where(up, h, -1e9), size=2 * SS + 1)) < 0.8)
        canvas[low] = canvas[low] * 0.5 + rgb(COL['edge']) * 0.5
        top = np.where(up, h, top)

    # ---- 2, 3. each storey, from the lowest up; what is raised high, last, all together
    high_cols = np.zeros((nx, nz), bool); high_h = np.full((nx, nz), np.nan)
    for s in range(K):
        if not has[s].any():
            continue
        img, h = storey(s)
        if s == 0:
            where = soft(has[0]) > 0.5
            canvas[where] = img[where]
            ring = ndi.binary_dilation(where, iterations=2 * SS) & ~where
            canvas[ring] = canvas[ring] * 0.55 + rgb(COL['edge']) * 0.45
            top = np.where(where, h, top)
            continue
        under = np.nanmax(np.where(np.arange(K)[:, None, None] < s, H, -1e9), 0)          # the highest floor under it
        high = raised[s] & (H[s] - under >= HIGH)
        high_cols |= high; high_h = np.where(high, np.fmax(high_h, H[s]), high_h)
        # on level with the floor round it: as that floor
        level = soft(has[s] & ~raised[s]) > 0.5
        canvas[level] = img[level]
        top = np.where(level, h, top)
        # raised a little (a bridge, a ledge, a stair's turn): in its own colours
        up = soft(raised[s] & ~high, 1.8) > 0.5
        if up.any():
            lay(up, img, h, 1.0)
    # raised high: one band of the rock's tone, faint, its edge drawn, nothing inside it
    if high_cols.any():
        up = soft(high_cols, 3.0) > 0.5
        h = lin(fill(high_h))
        img = face_lit * (0.95 + 0.1 * drift[..., None]) * np.ones(h.shape + (1,))
        lay(up, img, h, COL['high'])

    # ---- 4. the falls: a pale streak from the lip, foam where it lands
    pic = Image.fromarray(np.clip(canvas, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(pic)
    Pt = lambda x, z: ((x - X0) * KP, (z - Z0) * KP)
    for f in J.get('falls', []):
        (lx, _, lz), (tx, _, tz), wide = f['lip'], f['foot'], f.get('wide', 1.5)
        d.line([Pt(lx, lz), Pt(tx, tz)], fill=COL['foam'], width=max(2, int(0.5 * wide * KP)))
        cx, cy = Pt(tx, tz)
        for r, c in ((0.85 * wide * KP, COL['foam_ring']), (0.55 * wide * KP, COL['foam'])):
            d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=c)

    OUT.mkdir(parents=True, exist_ok=True)
    stem = f'cave-room-{name}-map'
    pic.resize((W, Hh), Image.LANCZOS).save(OUT / f'{stem}.webp', quality=88, method=6)
    (OUT / f'{stem}.json').write_text(json.dumps({'file': f'{stem}.webp', 'x0': round(X0, 3), 'z0': round(Z0, 3), 'x1': round(X1, 3), 'z1': round(Z1, 3),
                                                  'width': W, 'height': Hh}))
    print(f'{stem}.webp: {W} x {Hh} px, {X1 - X0:.0f} x {Z1 - Z0:.0f} m ({PPM} px to a metre), {(OUT / f"{stem}.webp").stat().st_size // 1024} kB, '
          f'storeys over another: {int((has[1:] & raised[1:]).sum() * cell * cell)} m2 raised, {int((has[1:] & ~raised[1:]).sum() * cell * cell)} m2 on level')


if __name__ == '__main__':
    names = sys.argv[1:]
    if names == ['all']:
        names = sorted(p.stem for p in (ROOT / 'tools/cave-rooms').glob('*.json') if (SRC / f'{p.stem}.bin').exists())
    if not names:
        raise SystemExit('python3 tools/make-cave-room-map.py NAME [NAME ...]   (or: all)')
    for name in names:
        paint_room(name)
