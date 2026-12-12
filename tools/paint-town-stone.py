#!/usr/bin/env python3
"""paint-town-stone.py: the town's stone, painted: the rubble of the houses' stone storeys.

    python3 tools/paint-town-stone.py [OUT_DIR] [SEED]
        OUT_DIR  default tools/textures/house-stone   (not in git: made again by this tool)
        then     python3 tools/make-town-texture.py house-stone    (into assets/town/house-stone/, as her sets are)

The user, 12 Dec 2026, going through the town a part at a time with her picture (an anime painting of a street: grey
rubble under dark timber, town-tone.js): "ทำ texture ที่ละส่วนดีไหม อันนี้ref"; asked who makes each part's, first that she
would, then: "วาด ให้เลย จ้า ขอ สวยๆๆๆ". So this one is painted here, after her picture's stone: coursed rubble, each
stone a block with a knocked corner here and there, laid in a painter's planes (a top catching the light, a face, a
side and an under side in shade), a few broad dabs, light from the upper left along the upper arris; dark joints,
deeper under the stone above. Of the first, tidy and smooth (even courses, eased arrises, plain faces): "ขอ หยาบเพิ่มค่ะ".
So it is rough, as her picture's rubble is: the courses and the stones' lengths less even, the outlines broken at three
sizes and more corners knocked off, most joints tight and a few gaping (the gaping ones deeper), each face hewn in
facets that lean their own ways (in the colour toward the light, and in the relief), a few pits, a dry brush's scuffs.
Still few tones, no moss, no stone that stands out when the picture repeats (no two warm or light stones side by side).

Out: colour.jpg, normal.jpg (OpenGL: green is up the picture), height.jpg (light = high), 2048 x 2048, seamless both
ways, the maps make-town-texture.py takes. The picture holds ROWS courses (12): at 0.26 m a course it is 3.1 m of wall.

To change it: PAL (her picture's stone as the tone trial has it, a lighter and a darker stone, a warm one, the joint)
and CLASSES (how many of each); lay() (the courses' heights, the stones' lengths, the flat pairs and broken long ones);
the stone loop (half a joint, the corners' jitter and knocks, how eased); the planes and dabs; the arris light. How
rough: edge_n (the outlines), NF and FACET (how many facets, how far they lean), PITS, the scuffs.
"""
import sys
import os
import numpy as np
import cv2
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tools', 'textures', 'house-stone')
SEED = int(sys.argv[2]) if len(sys.argv) > 2 else 7
os.makedirs(OUT, exist_ok=True)
S = 2048
ROWS = 12
PITS = 110
rng = np.random.default_rng(SEED)


def hexrgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255.0


# her picture's stone, as the tone trial has it (town-tone.js GREY.stone), a lighter and a darker stone, a warm one, the joint
PAL = dict(main=hexrgb('#9d9ea9'), light=hexrgb('#b2b3bf'), dark=hexrgb('#868793'), warm=hexrgb('#a7a29d'), joint=hexrgb('#686972'))
CLASSES = [('main', 0.50), ('light', 0.17), ('dark', 0.19), ('warm', 0.14)]


def pnoise(wavelength, seed, size=S):
    """Smooth noise that repeats over the picture, about -1..1, features about `wavelength` px across."""
    r = np.random.default_rng(seed)
    k = max(1, int(wavelength // 12))                    # made small and blown up: the same picture, much sooner
    n = max(8, size // k)
    a = ndi.gaussian_filter(r.standard_normal((n, n)).astype(np.float32), wavelength / k / 2.6, mode='wrap')
    a = (a - a.mean()) / (a.std() + 1e-9)
    if n != size:
        pad = 4
        a = np.pad(a, pad, mode='wrap')
        a = cv2.resize(a, (size + 2 * pad * k, size + 2 * pad * k), interpolation=cv2.INTER_CUBIC)
        a = a[pad * k:pad * k + size, pad * k:pad * k + size]
    return np.clip(a / 2.2, -1.5, 1.5).astype(np.float32)


def anoise(theta, along, across, seed, n=1024):
    """Noise drawn out one way (theta), repeating over the picture: a dry brush's streaks, about `along` x `across` px
    at n, made at n and blown up."""
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.standard_normal((n, n)))
    ky, kx = np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n), indexing='ij')
    c, s_ = np.cos(theta), np.sin(theta)
    ka, kb = kx * c + ky * s_, -kx * s_ + ky * c
    f *= np.exp(-0.5 * ((ka * along * 2 * np.pi) ** 2 + (kb * across * 2 * np.pi) ** 2))
    a = np.fft.ifft2(f).real.astype(np.float32)
    a = (a - a.mean()) / (a.std() + 1e-9)
    k, pad = S // n, 4
    a = cv2.resize(np.pad(a, pad, mode='wrap'), (S + 2 * pad * k, S + 2 * pad * k), interpolation=cv2.INTER_CUBIC)
    return a[pad * k:pad * k + S, pad * k:pad * k + S]


# ---- the courses and their stones (everything wraps: the picture repeats both ways)
def lay():
    hs = rng.uniform(0.66, 1.42, ROWS)
    hs = hs / hs.sum() * S
    tops = np.concatenate([[0], np.cumsum(hs)[:-1]])
    rows = []
    for r in range(ROWS):
        h = hs[r]
        for attempt in range(200):
            ws = []
            while sum(ws) < S:
                ws.append(h * rng.uniform(0.95, 2.9))
            ws = np.array(ws)
            if len(ws) > 3 and ws[-1] < h * 1.1:
                ws = ws[:-1]
            ws = ws / ws.sum() * S
            x0 = rng.uniform(0, S)
            xs = (x0 + np.concatenate([[0], np.cumsum(ws)[:-1]])) % S
            ok = True
            for other in ([rows[r - 1]] if r > 0 else []) + ([rows[0]] if r == ROWS - 1 else []):
                oxs = other[0]
                dd = np.abs((xs[:, None] - oxs[None, :] + S / 2) % S - S / 2)
                if dd.min() < 0.42 * min(h, other[2]):
                    ok = False
                    break
            if ok:
                break
        rows.append((xs, ws, h, tops[r]))
    stones = []
    for xs, ws, h, top in rows:
        for x, w in zip(xs, ws):
            if w < 1.7 * h and rng.random() < 0.18:          # two flat stones, one on the other
                f = rng.uniform(0.42, 0.58)
                stones.append((x, top, w, h * f))
                stones.append((x, top + h * f, w, h * (1 - f)))
            elif w > 2.1 * h and rng.random() < 0.42:        # a long one broken in two unequal
                f = rng.uniform(0.36, 0.64)
                stones.append((x, top, w * f, h))
                stones.append((x + w * f, top, w * (1 - f), h))
            else:
                stones.append((x, top, w, h))
    return stones


def polygon(px, py, pts, k):
    """Distance to a convex polygon (negative inside), its corners eased by about k px."""
    acc = np.zeros(px.shape, np.float32)
    n = len(pts)
    for i in range(n):
        ax, ay = pts[i]
        bx, by = pts[(i + 1) % n]
        ex, ey = bx - ax, by - ay
        L = np.hypot(ex, ey) + 1e-6
        nx, ny = ey / L, -ex / L                                  # outward, for points going round clockwise on screen
        acc += np.exp(np.clip(((px - ax) * nx + (py - ay) * ny) / k, -60, 60))
    return k * np.log(acc + 1e-30)


stones = lay()

# the hand's waver: every edge moved a little, broadly and finely
warp_x = pnoise(420, 11) * 16 + pnoise(140, 12) * 6.5
warp_y = pnoise(520, 13) * 16 + pnoise(160, 14) * 6.5 + pnoise(72, 17) * 2.5
edge_n = pnoise(110, 15) * 5.2 + pnoise(40, 16) * 3.0 + pnoise(15, 18) * 1.3      # rough: edges broken at three sizes

best = np.full((S, S), 1e9, np.float32)
sid = np.zeros((S, S), np.int32)
M = 66
info = []
for i, (x, y, w, h) in enumerate(stones):
    x0, x1, y0, y1 = int(np.floor(x - M)), int(np.ceil(x + w + M)), int(np.floor(y - M)), int(np.ceil(y + h + M))
    ix, iy = np.arange(x0, x1) % S, np.arange(y0, y1) % S
    gx, gy = np.meshgrid(np.arange(x0, x1, dtype=np.float32), np.arange(y0, y1, dtype=np.float32))
    win = np.ix_(iy, ix)
    px, py = gx + warp_x[win], gy + warp_y[win]
    j = 1.8 + 3.4 * rng.random() ** 2                        # half a joint: most tight, a few gaping
    m = min(w, h)
    L, R, T, B = x + j, x + w - j, y + j, y + h - j
    jit = lambda: rng.uniform(0, 5) if rng.random() > 0.16 else rng.uniform(6, 0.12 * m + 6)
    corners = [(L + jit(), T + jit()), (R - jit(), T + jit()), (R - jit(), B - jit()), (L + jit(), B - jit())]   # clockwise on screen
    pts = []
    for c in range(4):
        cx_, cy_ = corners[c]
        if rng.random() < 0.4:                                # a corner knocked off: two points in its place
            px_, py_ = corners[(c - 1) % 4]
            nx_, ny_ = corners[(c + 1) % 4]
            f1, f2 = rng.uniform(0.1, 0.3) * m, rng.uniform(0.1, 0.3) * m
            d1, d2 = np.hypot(px_ - cx_, py_ - cy_), np.hypot(nx_ - cx_, ny_ - cy_)
            pts.append((cx_ + (px_ - cx_) * f1 / d1, cy_ + (py_ - cy_) * f1 / d1))
            pts.append((cx_ + (nx_ - cx_) * f2 / d2, cy_ + (ny_ - cy_) * f2 / d2))
        else:
            pts.append((cx_, cy_))
    d = polygon(px, py, pts, rng.uniform(2.5, 7.0)) + edge_n[win]
    cur = best[win]
    take = d < cur
    cur[take] = d[take]
    best[win] = cur
    s = sid[win]
    s[take] = i
    sid[win] = s
    info.append((x0, x1, y0, y1))

P = 96
solid = np.pad((best < 0).astype(np.uint8), P, mode='wrap')
inside = cv2.distanceTransform(solid, cv2.DIST_L2, 5)[P:-P, P:-P]   # px into a stone from the nearest joint
mask = np.clip(-best / 2.2 + 0.5, 0, 1)
mask = mask * mask * (3 - 2 * mask)

# ---- the relief: each stone a block with eased arrises, some standing prouder, each leaning its own way; joints sunk
n_st = len(stones)
level = rng.uniform(0.80, 1.0, n_st).astype(np.float32)
tilt = rng.uniform(-0.10, 0.10, (n_st, 2)).astype(np.float32)
bev_w = rng.uniform(6.0, 13.0, n_st).astype(np.float32)
bq = np.clip(inside / (bev_w[sid] * (1 + 0.45 * pnoise(60, 24))), 0, 1)
bevel = 1 - (1 - bq) ** 2
lump = pnoise(120, 21) * 0.05 + pnoise(300, 22) * 0.04
ys, xs_ = np.mgrid[0:S, 0:S].astype(np.float32)
cx = np.array([s[0] + s[2] / 2 for s in stones], np.float32)
cy = np.array([s[1] + s[3] / 2 for s in stones], np.float32)
sw = np.array([s[2] for s in stones], np.float32)
sh = np.array([s[3] for s in stones], np.float32)
rx = ((xs_ - cx[sid] + S / 2) % S - S / 2) / sw[sid]        # -0.5..0.5 across its stone
ry = ((ys - cy[sid] + S / 2) % S - S / 2) / sh[sid]

# ---- rough (her "ขอ หยาบเพิ่มค่ะ"): each face hewn in facets, a broken stone's planes, each leaning its own way; a few pits
NF = 520
fp = rng.uniform(0, S, (NF, 2))
qx = np.clip((xs_.astype(np.float64) + pnoise(90, 71) * 11) % S, 0, S - 1e-6)       # (their edges no ruled lines)
qy = np.clip((ys.astype(np.float64) + pnoise(90, 72) * 11) % S, 0, S - 1e-6)
fid = cKDTree(fp, boxsize=S).query(np.stack([qx.ravel(), qy.ravel()], 1), workers=2)[1].reshape(S, S)
fg = rng.uniform(-1, 1, (NF, 2)).astype(np.float32)             # each facet's lean, each way
fo = rng.uniform(-1, 1, NF).astype(np.float32)
fdx = ((qx - fp[fid, 0] + S / 2) % S - S / 2).astype(np.float32)
fdy = ((qy - fp[fid, 1] + S / 2) % S - S / 2).astype(np.float32)
facet_h = fo[fid] * 0.01 + (fg[fid, 0] * fdx + fg[fid, 1] * fdy) * 0.0018
facet_gx = ndi.gaussian_filter(fg[fid, 0], 2.4, mode='wrap')
facet_gy = ndi.gaussian_filter(fg[fid, 1], 2.4, mode='wrap')
facet_lit = 0.5 * facet_gx + 0.86 * facet_gy                    # how far it faces the light (upper left)
pit = np.zeros((S, S), np.float32)
for (px_, py_), pr in zip(rng.uniform(0, S, (PITS, 2)), rng.uniform(2.2, 5.5, PITS)):
    x0, x1, y0, y1 = int(px_ - 3 * pr), int(px_ + 3 * pr) + 1, int(py_ - 3 * pr), int(py_ + 3 * pr) + 1
    win = np.ix_(np.arange(y0, y1) % S, np.arange(x0, x1) % S)
    gx, gy = np.meshgrid(np.arange(x0, x1, dtype=np.float32), np.arange(y0, y1, dtype=np.float32))
    pit[win] = np.maximum(pit[win], np.exp(-((gx - px_) ** 2 + 1.7 * (gy - py_) ** 2) / pr ** 2))
pit *= np.clip((inside - 7) / 6, 0, 1)                          # (in a face, never on an arris or in a joint)

# ---- the colour: each stone its own, laid in planes (a top catching the light, a face, a side in shade), a few dabs
cls_names = [c for c, _ in CLASSES]
cls_p = np.array([p for _, p in CLASSES])
cls = rng.choice(len(CLASSES), n_st, p=cls_p / cls_p.sum())
for i in range(n_st):                                        # no two warm stones, nor two light ones, side by side
    if cls[i] in (1, 3) and cls[i - 1] == cls[i]:
        cls[i] = 0
base = np.stack([PAL[cls_names[c]] for c in cls]).astype(np.float32)
base *= rng.uniform(0.96, 1.04, (n_st, 1)).astype(np.float32)
t = rng.uniform(-0.016, 0.016, n_st).astype(np.float32)       # a touch warmer or cooler
base[:, 0] += t
base[:, 2] -= t
col = base[sid]                                               # every pixel its stone's colour

WARM = np.array([1.022, 1.0, 0.962], np.float32)                # light goes warm, shade goes cool: a painter's
COOL = np.array([0.97, 0.985, 1.04], np.float32)


def tone(c, amount):
    """Lighter (amount > 0) and warmer, or darker and cooler."""
    a = amount[..., None]
    return c * (1 + a) * np.where(a > 0, 1 + (WARM - 1) * np.minimum(a * 7, 1), 1 + (COOL - 1) * np.minimum(-a * 7, 1))


dab = np.zeros((S, S), np.float32)
crease = np.zeros((S, S), np.float32)
wav = pnoise(80, 31) * 0.20 + pnoise(24, 32) * 0.06           # the brush's wavering edge
for i, (x, y, w, h) in enumerate(stones):
    x0, x1, y0, y1 = info[i]
    ix, iy = np.arange(x0, x1) % S, np.arange(y0, y1) % S
    win = np.ix_(iy, ix)
    gx, gy = np.meshgrid(np.arange(x0, x1, dtype=np.float32), np.arange(y0, y1, dtype=np.float32))
    mine = sid[win] == i
    acc = np.zeros(gx.shape, np.float32)
    cr = np.zeros(gx.shape, np.float32)
    if rng.random() < 0.72:                                   # its top plane, a tone lighter than its face
        yy = y + h * rng.uniform(0.26, 0.5)
        slope = rng.uniform(-0.16, 0.16)
        e = (gy - yy - slope * (gx - x - w / 2)) / h + wav[win] * 0.5
        soft = rng.uniform(0.02, 0.06)
        side = np.clip(e / soft * 0.5 + 0.5, 0, 1)
        k = rng.uniform(0.05, 0.085)
        acc += k * (1 - side) - k * 0.35 * side
        cr += 1 - side
    if rng.random() < 0.45:                                   # a side turned from the light
        right = rng.random() < 0.7
        xx = x + w * (rng.uniform(0.62, 0.86) if right else rng.uniform(0.14, 0.38))
        slope = rng.uniform(-0.25, 0.25)
        e = (gx - xx - slope * (gy - y - h / 2)) / w * (1 if right else -1) + wav[win] * 0.35
        soft = rng.uniform(0.02, 0.07)
        acc -= rng.uniform(0.03, 0.06) * np.clip(e / soft * 0.5 + 0.5, 0, 1)
    if rng.random() < 0.5:                                    # its under side, in shade
        yy = y + h * rng.uniform(0.7, 0.86)
        slope = rng.uniform(-0.12, 0.12)
        e = (gy - yy - slope * (gx - x - w / 2)) / h + wav[win] * 0.4
        soft = rng.uniform(0.02, 0.06)
        acc -= rng.uniform(0.03, 0.06) * np.clip(e / soft * 0.5 + 0.5, 0, 1)
    for _ in range(rng.integers(1, 4)):
        ex, ey = x + w * rng.uniform(0.15, 0.85), y + h * rng.uniform(0.15, 0.85)
        ra, rb = w * rng.uniform(0.16, 0.45), h * rng.uniform(0.14, 0.4)
        ang = rng.uniform(-0.5, 0.5)
        ca, sa = np.cos(ang), np.sin(ang)
        u, v = (gx - ex) * ca + (gy - ey) * sa, -(gx - ex) * sa + (gy - ey) * ca
        e = np.sqrt((u / ra) ** 2 + (v / rb) ** 2) + wav[win]
        soft = rng.uniform(0.08, 0.3)
        acc += rng.uniform(-0.032, 0.032) * (1 - np.clip((e - 1) / soft + 0.5, 0, 1))
    cur = dab[win]
    cur[mine] = acc[mine]
    dab[win] = cur
    cur = crease[win]
    cur[mine] = cr[mine]
    crease[win] = cur
col = tone(col, dab)
col = tone(col, facet_lit * 0.034 - 0.07 * pit)                  # the facets toward the light lighter; the pits dark
# a dry brush dragged over it: light scuffs one way, dark ones another, in patches
scuff = (np.clip(anoise(-0.18, 14, 1.5, SEED + 81) - 0.5, 0, 2) * np.clip(pnoise(170, 44) + 0.3, 0, 1) * 0.022
         - np.clip(anoise(0.4, 11, 1.4, SEED + 82) - 0.5, 0, 2) * np.clip(pnoise(170, 45) + 0.3, 0, 1) * 0.020)
col = tone(col, scuff + pnoise(34, 43) * 0.012)

face = level[sid] + tilt[sid, 0] * rx + tilt[sid, 1] * ry + lump - 0.05 * crease + facet_h - 0.08 * pit
hgt = np.clip(bevel * face, 0, 1.2)
joint_h = 0.06 + pnoise(60, 23) * 0.03
height = np.clip(joint_h * (1 - mask) + (0.2 + 0.8 * hgt / 1.2) * mask, 0, 1)

# its form: light from the upper left along each stone's upper arris, its under arris in shade
hb = ndi.gaussian_filter(height, 1.6, mode='wrap')
dx = (np.roll(hb, -1, 1) - np.roll(hb, 1, 1)) * 0.5
dy = (np.roll(hb, -1, 0) - np.roll(hb, 1, 0)) * 0.5
lit = np.tanh((0.5 * dx + 0.86 * dy) * 15.0)
col = tone(col, np.where(lit > 0, lit * 0.14, lit * 0.24) * mask)
# a soft dark toward the joint all round (the stone's outline, as a brush leaves it)
col = tone(col, -0.09 * np.exp(-np.maximum(inside, 0) / 7.0) * mask)
# broad drifts over many stones, barely seen: a wall weathers in patches
col = tone(col, pnoise(520, 41) * 0.02)

# the joints: dark, deeper under the stone above and to the left (its cast shade)
jc = PAL['joint'][None, None, :] * (1 + pnoise(80, 51)[..., None] * 0.06)
shadow = ndi.gaussian_filter(np.roll(np.roll(mask, 6, 0), 3, 1), 2.0, mode='wrap')
jc = jc * (1 - 0.30 * shadow[..., None]) * (1 - 0.2 * np.clip((best - 5) / 9, 0, 1))[..., None]      # (a gaping joint is deeper)
img = jc * (1 - mask[..., None]) + col * mask[..., None]
# the hand's last waver: every painted edge moved a little (colour and relief together)
wx = (pnoise(22, 61) * 0.9 + pnoise(64, 62) * 2.4).astype(np.float32)
wy = (pnoise(22, 63) * 0.9 + pnoise(64, 64) * 2.4).astype(np.float32)
mapx, mapy = (xs_ + wx) % S, (ys + wy) % S
PADW = 8
def waver(a):
    ap = np.pad(a, [(PADW, PADW), (PADW, PADW)] + [(0, 0)] * (a.ndim - 2), mode='wrap')
    return cv2.remap(ap, mapx + PADW, mapy + PADW, cv2.INTER_LINEAR)
img = waver(img.astype(np.float32))
height = waver(height.astype(np.float32))
facet_gx, facet_gy, mask_w = waver(facet_gx), waver(facet_gy), waver(mask)
img = cv2.GaussianBlur(np.pad(img, [(8, 8), (8, 8), (0, 0)], mode='wrap'), (0, 0), 0.6)[8:-8, 8:-8]
img = np.clip(img, 0, 1)

# ---- out
nx, ny = -(np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 0.5, -(np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 0.5
STR = 9.0
FACET = 0.15                                                   # how far a facet leans in the relief
n = np.stack([nx * STR - facet_gx * FACET * mask_w, -ny * STR + facet_gy * FACET * mask_w, np.ones_like(nx)], -1)     # OpenGL: green is up the picture
n /= np.linalg.norm(n, axis=-1, keepdims=True)
Q = [cv2.IMWRITE_JPEG_QUALITY, 96, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444]
cv2.imwrite(os.path.join(OUT, 'colour.jpg'), cv2.cvtColor((img * 255 + 0.5).astype(np.uint8), cv2.COLOR_RGB2BGR), Q)
cv2.imwrite(os.path.join(OUT, 'height.jpg'), (height * 255 + 0.5).astype(np.uint8), Q)
cv2.imwrite(os.path.join(OUT, 'normal.jpg'), cv2.cvtColor(((n * 0.5 + 0.5) * 255 + 0.5).astype(np.uint8), cv2.COLOR_RGB2BGR), Q)
mean = img.reshape(-1, 3).mean(0)
print(n_st, 'stones; mean #%02x%02x%02x; joints %.1f %% of the picture ->' % (*[int(v * 255 + 0.5) for v in mean], 100 * (1 - mask.mean())), OUT)
