#!/usr/bin/env python3
# make-cave-blocks.py  —  the caves' laid stone in sets, one to a zone, painted in the game's hand
#
# Until 30 Nov 2026 every kit room's laid stone wore one picture, the boss hall's blocks (make-boss-paint.py), and it came
# round every 3.3 m: on a great wall a grid of the very same blocks (the user: "Texture อิฐ ตอนนี้ มี ลาย เดียว ทั้ง โลก ดู
# ซ้ำ กัน ไหม"; asked, she chose sets of their own for the zones AND the repeat broken; of the sets, all four offered, "ตาม
# สมควร ช่วย ดู สไตล์เกมส์ เรา ด้วย"). Her style, kept here: plain, not busy ("เราชอบเรียบๆ ไม่ชอบลายเยอะ แค่สิ่งก่อสร้างก็
# ตาลายแล้ว"), a dungeon not too clean ("ไม่ต้องสะอาดคลีนมาก"). So: few tones a block, broad soft planes, light from above,
# joints quiet; no speckle, nothing finer than a brush would leave.
#
# A SET (each seamless both ways; grey: cave-ground.js reads its light only, the room's look gives the stone its colour):
#   moon     the moon zone (the cathedral, the stair of the moon): pale limestone in large dressed blocks, thin joints,
#            the blocks hardly a tone apart, a rare chip
#   fire     the fire zone (the throne hall, the walk, the crypt): dark stone in heavy blocks, wide dark joints, its edges
#            burnt (dark rings round each block, soot in patches), cracks, chipped corners
#   ruin     the ruins (the guardians' gate, the temple's court, the green hall's doorway): old blocks of uneven courses,
#            their corners worn round, the joints wandering, bites out of them, damp at their feet (the moss is the
#            room's own: "overgrown")
#   rubble   rough stones piled in rough rows, rounded, the gaps between them dark: for small rooms and secret ways
#
# WHAT IS WRITTEN, for each set NAME:
#   assets/ground/cave-blocks-NAME-paint.webp   the picture (its tile: "size" m a side)
#   assets/ground/cave-blocks-NAME-map.png      which block each spot is in, at half the picture's size, read without
#                                               blending (cave-ground.js): r the block's number (1..; 0 a joint), g and b
#                                               which repeat of the picture the block's own copy lies in, across and up,
#                                               from this spot's (0, 100, 200: one before, this one, one after). A block
#                                               that runs over the picture's edge is so one block, not two
#   assets/ground/cave-blocks.json              every set: its two files, size, norm (its picture's mean light), and how
#                                               cave-ground.js lays it on (LOOK below)
# The map is what breaks the repeat: cave-ground.js gives every block of every repeat a tone of its own (by its number
# and its repeat: "vary"), so a great wall shows the same shapes but never the same blocks light and dark again. So the
# picture's own blocks are kept near one tone ("tone"'s spread small): a block's light is the shader's to give; what the
# picture gives every repeat alike comes round with it.
#
#   python3 tools/make-cave-blocks.py [moon fire ruin rubble]      (numpy, scipy, pillow; all four when none named)
#   a room says which it wears in its description: "blocks": "moon" (tools/make-cave-room.py hands it on; bake it again)
#
# To change a set: its line in SETS (how it is painted) and in LOOK (how it is laid on: value, how light it is against the
# room's own stone colour; vary, how far one block's tone strays from the next; stain, soft dark patches metres across;
# streak, upright stains run down a wall; under, how light what faces down is against the faces (an arch's soffit, a
# bridge's or a balcony's underside: the set seen from below, cave-ground.js); soot, more of the soft dark patches there:
# smoke and damp gather under stone). Then run this, and look (no room needs baking again for that).
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

OUT = Path(__file__).resolve().parent.parent / 'assets/ground'

SETS = {
    #           size m, px: its tile; rows: a course's height (m, low..high); lens: a block's length (m);
    #           joint: m wide, jtone: its light; tone: the blocks' mean light and how far one strays; planes: the dabs
    #           inside a block (how many, how long, how far their tones stray); steps: how few tones (a painter's);
    #           top/under/ends: lit top edge, shadow under, darker ends (amount, m); round: corners worn (m); wob: the
    #           joints wander (m); chips: (share of blocks, smallest, largest m); cracks; soot (fire: amount, m in from the
    #           edge); scorch (fire: patches); damp (ruin: darker toward a block's foot); washes (how many, length px,
    #           height px, strength); grain; soft (px)
    'moon': dict(size=5.6, px=1280, rows=(0.78, 0.98), lens=(1.4, 2.8), joint=0.028, jtone=0.38, tone=(0.64, 0.025),
                 planes=(300, 2.6, 0.015), steps=16, top=(0.09, 0.06), under=(0.13, 0.08), ends=(0.05, 0.07),
                 round=0.02, wob=0.0, chips=(0.16, 0.04, 0.09), cracks=2, washes=(26, (260, 700), (70, 180), (0.04, 0.08)),
                 grain=0.03, soft=2.0),
    'fire': dict(size=5.0, px=1280, rows=(0.66, 0.96), lens=(1.0, 2.2), joint=0.05, jtone=0.14, tone=(0.5, 0.04),
                 planes=(460, 2.0, 0.035), steps=9, top=(0.14, 0.06), under=(0.28, 0.1), ends=(0.12, 0.08),
                 round=0.03, wob=0.0, chips=(0.45, 0.06, 0.14), cracks=8, soot=(0.32, 0.13), scorch=7,
                 washes=(40, (200, 520), (50, 140), (0.06, 0.13)), grain=0.05, soft=1.6),
    'ruin': dict(size=5.0, px=1280, rows=(0.5, 0.86), lens=(0.7, 1.8), joint=0.042, jtone=0.22, tone=(0.56, 0.04),
                 planes=(520, 1.9, 0.03), steps=10, top=(0.12, 0.05), under=(0.22, 0.09), ends=(0.09, 0.07),
                 round=0.09, wob=0.035, chips=(0.55, 0.08, 0.2), cracks=5, damp=0.16,
                 washes=(50, (180, 480), (50, 140), (0.06, 0.14)), grain=0.05, soft=1.7),
    'rubble': dict(size=4.0, px=1024, stone=(0.62, 0.38), gap=0.034, jtone=0.14, tone=(0.52, 0.045),
                   planes=(420, 1.6, 0.03), steps=9, round=0.14, top=(0.14, 0.07), under=(0.3, 0.1),
                   washes=(34, (160, 420), (50, 140), (0.06, 0.12)), grain=0.05, soft=1.6),
}
LOOK = {                       # how cave-ground.js lays each on (see the header)
    'moon':   {'value': 1.18, 'vary': 0.16, 'stain': 0.10, 'streak': 0.0,  'under': 0.86, 'soot': 0.08},
    'fire':   {'value': 0.6,  'vary': 0.24, 'stain': 0.26, 'streak': 0.14, 'under': 0.66, 'soot': 0.34},
    'ruin':   {'value': 0.92, 'vary': 0.2, 'stain': 0.22, 'streak': 0.16, 'under': 0.76, 'soot': 0.26},
    'rubble': {'value': 0.92, 'vary': 0.22, 'stain': 0.16, 'streak': 0.08, 'under': 0.8, 'soot': 0.18},
}
LUM = np.array([0.2126, 0.7152, 0.0722])


# ---------------------------------------------------------------- the brush (as tools/make-boss-paint.py's)
class Canvas:
    def __init__(self, px):
        self.S = px
        self.yy, self.xx = np.mgrid[0:px, 0:px].astype(float)

    def periodic(self, rng, g, octaves=3):
        S = self.S; out = np.zeros((S, S)); amp = 1.0; tot = 0.0
        for o in range(octaves):
            n = g * 2 ** o
            a = rng.random((n, n))
            out += amp * ndi.zoom(a, S / n, order=3, mode='grid-wrap', grid_mode=True); tot += amp; amp *= 0.5
        out /= tot
        return (out - out.min()) / (out.max() - out.min())

    def planes(self, rng, n, stretch, wob):
        """dabs: the nearest of a scatter of points owns each spot (squeezed sideways so they come out long); seamless"""
        S = self.S
        wx = (self.periodic(rng, 24, 2) - .5) * wob; wy = (self.periodic(rng, 24, 2) - .5) * wob * 0.6
        pts = np.stack([rng.random(n) * S, rng.random(n) * S], 1)
        tiles = np.concatenate([pts + [dx * S, dy * S] for dx in (-1, 0, 1) for dy in (-1, 0, 1)])
        q = np.stack([(self.xx + wx).ravel() / stretch, (self.yy + wy).ravel()], 1)
        d, i = cKDTree(tiles * [1 / stretch, 1]).query(q, k=2)
        return (i[:, 0] % n).reshape(S, S), (d[:, 1] - d[:, 0]).reshape(S, S)

    def wrapd(self, cx, cy):
        S = self.S
        return ((self.xx - cx + S / 2) % S) - S / 2, ((self.yy - cy + S / 2) % S) - S / 2

    def washes(self, rng, img, count, length, height, alpha, tone_of):
        S = self.S
        edge = self.periodic(rng, 40, 3)
        for _ in range(count):
            cx, cy = rng.random() * S, rng.random() * S
            a, b = rng.uniform(*length) / 2, rng.uniform(*height) / 2
            th = rng.normal(0, 0.15)
            R = int(max(a, b) * 1.25) + 6
            ys = np.arange(int(cy) - R, int(cy) + R + 1); xs = np.arange(int(cx) - R, int(cx) + R + 1)
            iy, ix = np.ix_(ys % S, xs % S)
            dy, dx = np.meshgrid(ys - cy, xs - cx, indexing='ij')
            u = (dx * np.cos(th) + dy * np.sin(th)) / a; v = (-dx * np.sin(th) + dy * np.cos(th)) / b
            d = (np.abs(u) ** 3 + np.abs(v) ** 3) ** (1 / 3) + (edge[iy, ix] - .5) * 0.5
            wet = np.clip((1.0 - d) / 0.2, 0, 1); wet = wet * wet * (3 - 2 * wet)
            al = wet * rng.uniform(*alpha)
            img[iy, ix] = img[iy, ix] * (1 - al) + (tone_of(cx, cy) + rng.normal(0, 0.05)) * al

    def crack(self, rng, mask, x, y, steps, ang):
        S = self.S
        for k in range(steps):
            ang += rng.normal(0, 0.13)
            x += np.cos(ang) * 2.5; y += np.sin(ang) * 2.5
            mask[int(y) % S, int(x) % S] = 1
            if k > 6 and rng.random() < 0.025:
                self.crack(rng, mask, x, y, int(steps * 0.3), ang + rng.choice([-1, 1]) * rng.uniform(0.5, 1.0))

    def soft(self, img, s):
        return ndi.gaussian_filter(img, s, mode='wrap')

    def grain(self, rng, img, amount):
        S = self.S
        g = ndi.zoom(rng.random((S // 2, S // 2)), 2, order=1, mode='grid-wrap', grid_mode=True)
        return img * (1 - amount / 2 + amount * g)


def fill(rng, total, lo, hi):
    """lengths between lo and hi that add up to total exactly"""
    while True:
        ls = []
        while sum(ls) < total - hi:
            ls.append(rng.uniform(lo, hi))
        last = total - sum(ls)
        if lo * 0.85 <= last <= hi * 1.1:
            ls.append(last); return ls


def inside(ex, ey, r):
    """how far in from a block's edge, its corners worn round by r (all px)"""
    d = np.minimum(ex, ey)
    if r <= 0:
        return d
    c = (ex < r) & (ey < r)
    return np.where(c, r - np.hypot(r - ex, r - ey), d)


# ---------------------------------------------------------------- blocks in courses (moon, fire, ruin)
def coursed(name, p, rng):
    C = Canvas(p['px']); S = C.S; M = S / p['size']
    # the joints may wander: the spot each pixel is read at, nudged (seamless)
    if p['wob'] > 0:
        wx = (C.periodic(rng, 10, 3) - .5) * 2 * p['wob'] * M; wy = (C.periodic(rng, 10, 3) - .5) * 2 * p['wob'] * M
    else:
        wx = wy = np.zeros((S, S))
    X, Y = C.xx + wx, C.yy + wy
    # the courses: heights that fill the tile exactly (it repeats upward)
    hs = np.array(fill(rng, p['size'], *p['rows'])) * M
    y0s = np.concatenate([[0], np.cumsum(hs)[:-1]])
    oy = np.floor(Y / S); Yw = Y - oy * S
    row = np.clip(np.searchsorted(np.cumsum(hs), Yw, side='right'), 0, len(hs) - 1)
    ly = Yw - y0s[row]; rh = hs[row]
    bid = np.zeros((S, S), int); lx = np.zeros((S, S)); bw = np.ones((S, S)); ox = np.zeros((S, S), int)
    nb = 0; blocks = []
    for r in range(len(hs)):
        ls = np.array(fill(rng, p['size'], *p['lens'])) * M
        off = rng.uniform(0, S)
        st = off + np.concatenate([[0], np.cumsum(ls)[:-1]])          # each block's left end (may run past S)
        m = row == r
        Xr = X[m]
        tx = np.floor(Xr / S); Xw = Xr - tx * S
        u = (Xw - off) % S                                             # along the course from its first block's end
        k = np.clip(np.searchsorted(np.cumsum(ls), u, side='right'), 0, len(ls) - 1)
        pnt = off + u                                                  # where it lies, unwrapped from the first block's end
        bid[m] = nb + k
        lx[m] = u - (st[k] - off)
        bw[m] = ls[k]
        # which repeat the block's own copy is in, from this pixel's: the pixel's own repeat (tx), and whether its block
        # began a picture before (it runs over the edge)
        ox[m] = (tx - np.floor(pnt / S) + np.floor(st[k] / S)).astype(int)
        for i, L in enumerate(ls):
            blocks.append((nb + i, r, st[i] % S, L))
        nb += len(ls)
    oyy = oy.astype(int)
    # how far in from each block's edge
    ex = np.minimum(lx, bw - lx); ey = np.minimum(ly, rh - ly)
    R = p['round'] * M
    din = inside(ex, ey, R)
    J = p['joint'] * M
    joint = np.clip(1 - (din - J * 0.45) / (J * 0.6), 0, 1)
    # each block a tone, the dabs inside it a little apart, a painter's few tones
    btone = np.clip(rng.normal(p['tone'][0], p['tone'][1], nb), 0.15, 0.92)
    cell, rim = C.planes(rng, p['planes'][0], p['planes'][1], 30)
    ptone = rng.normal(0, p['planes'][2], p['planes'][0])
    tone = btone[bid] + ptone[cell]
    steps = p['steps']
    tone = np.round(np.clip(tone, 0, 1) * steps) / steps
    img = tone * (1 - 0.03 * np.clip(1 - rim / 5.0, 0, 1))
    # lit along each block's top, a shadow under it, its ends a little darker
    top = np.clip(1 - (ly - J * 0.5) / (p['top'][1] * M), 0, 1) * (ly > J * 0.5)
    under = np.clip((ly - (rh - J * 0.5 - p['under'][1] * M)) / (p['under'][1] * M), 0, 1)
    ends = np.clip(1 - (ex - J * 0.5) / (p['ends'][1] * M), 0, 1)
    img = img * (1 + p['top'][0] * top) * (1 - p['under'][0] * under) * (1 - p['ends'][0] * ends)
    if 'soot' in p:                    # burnt: dark in from each block's edge
        a, w = p['soot']
        ring = np.clip(1 - (din - J * 0.5) / (w * M * (0.55 + 0.9 * C.periodic(rng, 14, 3))), 0, 1) ** 1.6     # (unevenly: fire licks)
        img = img * (1 - a * ring)
    if 'damp' in p:                    # damp: darker toward a block's foot
        img = img * (1 - p['damp'] * np.clip(ly / rh - 0.45, 0, 1) / 0.55)
    img = C.soft(img, p['soft'])
    # chipped corners and bites out of edges: in the joint's dark, a pale rim
    chip = np.zeros((S, S))
    for (b, r, x, L) in blocks:
        if rng.random() < p['chips'][0]:
            corner = rng.integers(4)
            cx = x + (0 if corner % 2 == 0 else L) + rng.normal(0, 0.05 * M)
            cy = y0s[r] + (0 if corner < 2 else hs[r])
            rr = rng.uniform(p['chips'][1], p['chips'][2]) * M
            dx, dy = C.wrapd(cx, cy)
            wob = 1 + 0.35 * np.sin(np.arctan2(dy, dx) * 5 + rng.random() * 6)
            chip = np.maximum(chip, (np.hypot(dx, dy) < rr * wob) & (bid == b))
    chip = ndi.gaussian_filter(chip.astype(float), 1.2, mode='wrap')
    img = img * (1 - 0.42 * chip) + 0.06 * np.clip(chip * (1 - chip) * 4, 0, 1)
    if p.get('scorch'):                # scorched: soft dark patches licking over a few blocks
        sc = np.zeros((S, S))
        for _ in range(p['scorch']):
            cx, cy = rng.random() * S, rng.random() * S
            dx, dy = C.wrapd(cx, cy)
            a, b = rng.uniform(0.35, 0.8) * M, rng.uniform(0.5, 1.1) * M
            sc = np.maximum(sc, np.clip(1 - np.hypot(dx / a, dy / b), 0, 1) ** 1.5 * rng.uniform(0.5, 1.0))
        img = img * (1 - 0.34 * C.soft(sc, 6))
    cm = np.zeros((S, S))
    for _ in range(p['cracks']):
        C.crack(rng, cm, rng.random() * S, rng.random() * S, int(rng.integers(30, 80)), rng.uniform(0, 6.28))
    cm = np.clip(ndi.gaussian_filter(cm, 0.7, mode='wrap') * 2.2, 0, 1) * (1 - joint)
    img = img * (1 - 0.38 * cm)
    # the joints
    img = img * (1 - joint) + p['jtone'] * joint
    C.washes(rng, img, p['washes'][0], p['washes'][1], p['washes'][2], p['washes'][3], lambda cx, cy: btone[bid[int(cy) % S, int(cx) % S]])
    img = C.grain(rng, img, p['grain'])
    ids = np.where(joint > 0.5, 0, bid + 1)
    return img, ids, ox, oyy, nb


# ---------------------------------------------------------------- rough stones (rubble)
def rubble(name, p, rng):
    C = Canvas(p['px']); S = C.S; M = S / p['size']
    w, h = p['stone']
    # seeds on rough rows (a stone a little wider than high), jittered; the picture repeats both ways
    rows = int(round(p['size'] / h)); hs = S / rows
    pts = []
    for r in range(rows):
        n = int(round(p['size'] / w)); ws = S / n; off = rng.uniform(0, ws)
        for k in range(n):
            pts.append([off + k * ws + rng.normal(0, ws * 0.16), (r + 0.5) * hs + rng.normal(0, hs * 0.12)])
    pts = np.array(pts) % S; n = len(pts)
    wx = (C.periodic(rng, 12, 3) - .5) * 0.08 * M; wy = (C.periodic(rng, 12, 3) - .5) * 0.08 * M
    sq = np.array([1.0, h / w])                                         # (rows: up and down count for more, so a stone spreads sideways)
    shifts = np.array([[dx, dy] for dx in (-1, 0, 1) for dy in (-1, 0, 1)])
    tiles = np.concatenate([pts + s * S for s in shifts])
    q = np.stack([(C.xx + wx).ravel(), (C.yy + wy).ravel()], 1)
    d, i = cKDTree(tiles / sq).query(q / sq, k=2)
    own = i[:, 0]
    bid = (own % n).reshape(S, S)
    sh = shifts[own // n]                                               # which copy: the stone's own repeat from here
    ox = sh[:, 0].reshape(S, S).astype(int); oy = sh[:, 1].reshape(S, S).astype(int)
    # how far in from the stone's edge (the half gap to the next seed, squeezed back), its edge rounded
    din = ((d[:, 1] - d[:, 0]) * 0.5).reshape(S, S)
    G = p['gap'] * M
    joint = np.clip(1 - (din - G * 0.45) / (G * 0.7), 0, 1)
    btone = np.clip(rng.normal(p['tone'][0], p['tone'][1], n), 0.15, 0.9)
    cell, rim = C.planes(rng, p['planes'][0], p['planes'][1], 26)
    tone = btone[bid] + rng.normal(0, p['planes'][2], p['planes'][0])[cell]
    tone = np.round(np.clip(tone, 0, 1) * p['steps']) / p['steps']
    img = tone * (1 - 0.03 * np.clip(1 - rim / 5.0, 0, 1))
    # each stone bulges: lit at its top, in shadow under it (the light from above), its rim rounded down into the gap
    ly = ((C.yy + wy) - pts[bid, 1] + S / 2) % S - S / 2               # (from the stone's middle, down the picture: up is negative)
    hgt = h * M / 2
    top = np.clip(-ly / hgt, 0, 1) ** 1.5; und = np.clip(ly / hgt, 0, 1) ** 1.5
    roundness = np.clip(din / (p['round'] * M), 0, 1)
    img = img * (1 + p['top'][0] * top) * (1 - p['under'][0] * und) * (0.72 + 0.28 * roundness)
    img = C.soft(img, p['soft'])
    img = img * (1 - joint) + p['jtone'] * joint
    C.washes(rng, img, p['washes'][0], p['washes'][1], p['washes'][2], p['washes'][3], lambda cx, cy: btone[bid[int(cy) % S, int(cx) % S]])
    img = C.grain(rng, img, p['grain'])
    ids = np.where(joint > 0.5, 0, bid + 1)
    return img, ids, ox, oy, n


# ---------------------------------------------------------------- write
def write(name, img, ids, ox, oy, nb):
    p = SETS[name]; S = p['px']
    assert nb < 255, f'{name}: {nb} blocks: the map holds 254'
    grey = (np.clip(img, 0, 1) * 255).round().astype(np.uint8)
    pic = OUT / f'cave-blocks-{name}-paint.webp'
    Image.fromarray(np.stack([grey] * 3, -1)).save(pic, 'WEBP', quality=88, method=6)
    # the map at half size, read without blending: a texel takes the spot at its corner
    h = S // 2
    # (the picture's rows run down, the wall's up: a copy one picture further down the picture is one lower on the wall)
    m = np.stack([ids[::2, ::2], (np.clip(ox[::2, ::2], -1, 1) + 1) * 100, (np.clip(-oy[::2, ::2], -1, 1) + 1) * 100], -1).astype(np.uint8)
    mp = OUT / f'cave-blocks-{name}-map.png'
    Image.fromarray(m, 'RGB').save(mp, optimize=True)
    norm = float((np.asarray(Image.open(pic).convert('RGB')).astype(float) / 255 @ LUM).mean())
    print(f'{name}: {S} x {S} for {p["size"]} m, {nb} blocks, light {norm:.4f}; {pic.name} {pic.stat().st_size / 1e3:.0f} kB, {mp.name} {h} x {h} {mp.stat().st_size / 1e3:.0f} kB')
    return {'picture': pic.name, 'map': mp.name, 'size': p['size'], 'norm': round(norm, 4), **LOOK[name]}


if __name__ == '__main__':
    names = sys.argv[1:] or list(SETS)
    for n in names:
        if n not in SETS:
            raise SystemExit(f'no such set: {n} (sets: {", ".join(SETS)})')
    js = OUT / 'cave-blocks.json'
    table = json.loads(js.read_text()) if js.exists() else {}
    for k, n in enumerate(SETS):
        if n not in names:
            continue
        rng = np.random.default_rng(11 + 7 * k)
        img, ids, ox, oy, nb = (rubble if n == 'rubble' else coursed)(n, SETS[n], rng)
        table[n] = write(n, img, ids, ox, oy, nb)
    js.write_text(json.dumps({k: table[k] for k in SETS if k in table}, ensure_ascii=False, indent=1) + '\n')
    print(f'{js.name}: {", ".join(k for k in SETS if k in table)}')
