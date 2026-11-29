# make-forest-paint.py  —  the forest floor's painted look: the ground under a grove, as the ways' brush would lay it in
#
# Writes a picture 768 x 768, seamless both ways, to be laid about 3.6 m to a repeat (213 px a metre) wherever trees stand
# close together (stylized-terrain.js, floor: hill-village-level.js asks for it with ?forest=...). Chosen on 26 Nov 2026:
# earth, dry leaves, moss in patches ("ดินเข้ม ใบไม้แห้ง มอสเป็นหย่อม"). Two sets of it, in LOOKS:
#   path   assets/ground/forest-path-paint.webp (the game's): the ways' own earth (make-path-paint.py's colours,
#          a step deeper, as earth is in a wood's shade), so a wood's floor and the ways read as one ground: asked for the
#          same day ("ชุดที่มันเข้ากับพื้นดินทางเดินของเรา"); its leaves mostly near the earth's own tone, so it is quiet as the ways
#          are; its moss a few dull patches, near the meadow's green
#   moss   assets/ground/cave-moss-paint.webp: a cave's floor (the dungeon's forest hall, cave-hall.js; 28 Nov 2026: "หญ้า
#          อาจจะให้ขึ้นเป็นมอส"): moss over nearly all of it, the dark earth between its cushions, a few leaves
#   damp   assets/ground/forest-damp-paint.webp (?forest=damp): the first set, dark damp earth and deep moss. Too dark for
#          the village's woods ("ดินเข้มเกินไป ดูเป็นโซนดิบชื้น"), and kept for a zone of its own: the ancient ruins, a
#          damp jungle's floor ("แต่ว่าสวย เก็บไว้ใช้ต่อได้ เผื่อทำโซนโบราณสถาน")
# Each is the floor in full light; the game lays the trees' shadows over it, and its edge to the meadow:
#   1. earth: broad drifts of tone and the brush's dabs over them, as the ways' earth is painted (make-path-paint.py);
#   2. moss in patches, its edge furred, lighter where it is lit, with pale specks in it;
#   3. dry leaves lying every which way, thick in drifts and thin elsewhere (few on the moss), larger than life (12 to 20
#      cm: so they read as leaves from where the camera is, as the world's own things are drawn): brown, rust and ochre with a
#      few still green; each a pointed oval folded along its middle, the half that faces the light (the upper left, as the
#      ways' pebbles are lit) a tone lighter, its midrib darker, a soft shadow under it where it lies on what is beneath;
#   4. a few twigs, dark with a lighter top;
#   5. a little grain of the paper.
#
#   turf   assets/ground/cave-turf-paint.webp: a cave's turf, the ground grass grows from where a cave has light enough
#          (the caves' kit: cave-ground.js lays it where tools/make-cave-room.py says): the moss set in the meadow's own
#          greens, a step deeper; no leaves, no twigs (no tree stands over it), a few patches of bare dark soil
#   rockmoss   assets/ground/cave-rockmoss-paint.webp: the caves' kit's moss: cushions of moss lying close, no leaves, no
#          twigs (the user, of the forest hall's moss laid in a cave with no trees: "อย่างมอสเนี้ย จะมีใบไม้ติดใส่ทำไม").
#          No bare stone between them since 29 Nov 2026: a tenth of it was the dark wet stone, and from her camera, a
#          slope of moss repeating every 3.6 m, those patches read as holes ("ทำไม texture ตรงนี้แปลกจัง": as the turf's
#          bare soil did over a meadow, the lawn's reason). The forest hall's own, with its litter, is `moss`, untouched
#   lawn   assets/ground/cave-lawn-paint.webp: a great hall's meadow (the caves' kit, 29 Nov 2026: a green hall after the
#          user's reference): the turf set with no bare soil in it at all (seen from a hill over a whole meadow, the
#          turf's dark patches read as holes), in a sunlit green; grass grows from it as from turf
#
#   python3 tools/make-forest-paint.py            (the path set; Termux: pip install numpy scipy pillow)
#   python3 tools/make-forest-paint.py damp
#   python3 tools/make-forest-paint.py moss
#   python3 tools/make-forest-paint.py turf
#   python3 tools/make-forest-paint.py rockmoss
#   python3 tools/make-forest-paint.py lawn
#
# To change the colours: EARTH, LEAVES, MOSS, TWIG (each look's own, in LOOKS). To change how much of each: MOSS_SHARE,
# LEAF_COUNT, TWIG_COUNT; how dark a leaf's shadow: SHADOW.
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

N = 768
LOOKS = {
    'path': dict(                                                     # the ways' own earth, a step deeper in the shade
        out='forest-path-paint.webp', seed=31,
        EARTH=('#8f7548', '#a48650', '#b9995e', '#c9aa6c', '#d6b97c'),                     # a hollow's, damp earth, the earth itself, drier, the palest (the ways': #c4a360, #dcc07c)
        LEAVES=(('#94693f', 0.12), ('#b0744a', 0.12), ('#c49456', 0.24), ('#dbb675', 0.24),   # brown, rust, ochre, tan: most of them near the earth's own tone, so the floor is quiet
                ('#a8884f', 0.16), ('#7f5c3c', 0.03), ('#9ea85a', 0.06), ('#b4be6c', 0.03)),      # dull gold-brown, dark brown, olive, still green
        MOSS=('#5b7634', '#67863a', '#759342', '#85a24b', '#98b459'),                      # deep .. lit: dull, near the meadow's own green
        TWIG=('#6b5236', '#a08460'),                                                       # a twig, and its lit top
        MOSS_SHARE=0.07, LEAF_COUNT=560, TWIG_COUNT=16, SHADOW=0.22),
    'moss': dict(                                                     # a cave's floor: moss over nearly all of it (cave-hall.js)
        out='cave-moss-paint.webp', seed=57,
        EARTH=('#2f2a20', '#3a3326', '#463d2c', '#544833', '#62553c'),                     # damp dark earth where the moss leaves it
        LEAVES=(('#7a5a36', 0.3), ('#8f6a3e', 0.3), ('#6a4c30', 0.25), ('#7e8a48', 0.15)),
        MOSS=('#2f4a22', '#3d5c28', '#4c6f2e', '#5f8536', '#7a9e44'),                      # deep .. lit: a cushion's tones, its tops catching the light
        TWIG=('#3d2f22', '#6a5640'),
        MOSS_SHARE=0.84, LEAF_COUNT=40, TWIG_COUNT=4, SHADOW=0.3),
    'damp': dict(                                                     # dark damp earth: a jungle's floor (the ruins)
        out='forest-damp-paint.webp', seed=83,
        EARTH=('#3f2e22', '#4e3a2a', '#5d4632', '#6e5439', '#836545'),
        LEAVES=(('#7a5232', 0.22), ('#94592f', 0.18), ('#ad7a41', 0.2), ('#c79a5c', 0.14),
                ('#8a6a3a', 0.12), ('#6d4a30', 0.07), ('#86904a', 0.05), ('#9aa457', 0.02)),
        MOSS=('#36502a', '#435f2e', '#517034', '#62833c', '#789a48'),                      # deeper and duller than the meadow's (it lies in the shade)
        TWIG=('#4a3726', '#7d624a'),
        MOSS_SHARE=0.2, LEAF_COUNT=640, TWIG_COUNT=18, SHADOW=0.32),
    'turf': dict(                                                     # a cave's turf: the ground under grass (the caves' kit)
        out='cave-turf-paint.webp', seed=73,
        EARTH=('#33301f', '#403a26', '#4d452c', '#5c5234', '#6b5f3c'),                     # dark soil where the turf leaves it
        LEAVES=(('#8f6a3e', 0.4), ('#7a5a36', 0.3), ('#8e9a4c', 0.3)),
        MOSS=('#4f7430', '#5f8936', '#719d3e', '#86b148', '#a0c658'),                      # deep .. lit: the meadow's own greens (#7a9b3c .. #a5c04b), a step deeper
        TWIG=('#3d2f22', '#6a5640'),
        MOSS_SHARE=0.95, LEAF_COUNT=0, TWIG_COUNT=0, SHADOW=0.28),
    'lawn': dict(                                                     # a great hall's meadow: turf with no bare soil in it, in a sunlit green (the caves' kit)
        out='cave-lawn-paint.webp', seed=79,
        EARTH=('#3f4a22', '#4a5828', '#56662e', '#627534', '#6f843b'),
        LEAVES=(('#8e9a4c', 1.0),),
        MOSS=('#5c8a30', '#6c9e37', '#7fb23f', '#94c44a', '#abd65a'),                      # deep .. lit: the meadow's own greens
        TWIG=('#3d2f22', '#6a5640'),
        MOSS_SHARE=1.0, LEAF_COUNT=0, TWIG_COUNT=0, SHADOW=0.28),
    'rockmoss': dict(                                                 # the caves' kit's moss: cushions on rock, nothing fallen on them
        out='cave-rockmoss-paint.webp', seed=61,
        EARTH=('#24391d', '#2b4522', '#335025', '#3b5b29', '#43672c'),                     # under the cushions where they part: moss in shade, not stone
        LEAVES=(('#7a5a36', 1.0),),
        MOSS=('#2b4522', '#385728', '#476a2e', '#5a8036', '#759943'),                  # deep .. lit: a cushion's tones, a touch deeper than the forest hall's
        TWIG=('#3d2f22', '#6a5640'),
        MOSS_SHARE=1.0, LEAF_COUNT=0, TWIG_COUNT=0, SHADOW=0.3),
}
look = LOOKS[sys.argv[1] if len(sys.argv) > 1 else 'path']
OUT = Path(__file__).resolve().parent.parent / 'assets/ground' / look['out']
rng = np.random.default_rng(look['seed'])
hexrgb = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
EARTH = [hexrgb(c) for c in look['EARTH']]
LEAVES = [(hexrgb(c), w) for c, w in look['LEAVES']]
MOSS = [hexrgb(c) for c in look['MOSS']]
TWIG = tuple(hexrgb(c) for c in look['TWIG'])
MOSS_SHARE, LEAF_COUNT, TWIG_COUNT, SHADOW = look['MOSS_SHARE'], look['LEAF_COUNT'], look['TWIG_COUNT'], look['SHADOW']
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
LIGHT = np.array([-1.0, -1.0]) / np.sqrt(2)                                                 # light from the upper left


def periodic(cells, octaves=3):
    """smooth noise 0..1 that repeats at the picture's edges"""
    out = np.zeros((N, N)); amp = 1.0; tot = 0.0
    for o in range(octaves):
        g = rng.random((cells * 2 ** o, cells * 2 ** o))
        out += amp * ndi.zoom(g, N / g.shape[0], order=3, mode='grid-wrap', grid_mode=True); tot += amp; amp *= 0.5
    out /= tot
    return (out - out.min()) / (out.max() - out.min())


def ramp(cols, t):
    """a tone 0 (darkest) .. 1 (palest) -> a colour of the ramp"""
    t = np.clip(t, 0, 1) * (len(cols) - 1); i = np.minimum(t.astype(int), len(cols) - 2); f = (t - i)[..., None]
    c = np.array(cols)
    return c[i] * (1 - f) + c[i + 1] * f


yy, xx = np.mgrid[0:N, 0:N].astype(float)
wrap = lambda d: (d + N / 2) % N - N / 2


def window(cx, cy, r):
    """the pixels within r of (cx, cy), round the picture's edges: (index, dx, dy) of each from the point"""
    x0, y0, n = int(np.floor(cx - r)), int(np.floor(cy - r)), int(np.ceil(2 * r)) + 2
    xs, ys = np.arange(x0, x0 + n), np.arange(y0, y0 + n)
    return np.ix_(ys % N, xs % N), xs[None, :] + 0.5 - cx, ys[:, None] + 0.5 - cy


def lay(img, idx, colour, a):
    """paint colour over the picture with coverage a (0..1) in a window"""
    a = np.clip(a, 0, 1)[..., None]
    img[idx] = img[idx] * (1 - a) + colour * a


# ---- 1. the earth: drifts of tone and the brush's dabs, wet into wet (as make-path-paint.py)
t = 0.5 + (periodic(3, 3) - .5) * 0.22
waver = (periodic(24, 2) - .5) * 0.5
for _ in range(240):
    a, b = rng.uniform(30, 120) / 2, rng.uniform(14, 40) / 2
    cx, cy, ang = rng.uniform(0, N), rng.uniform(0, N), rng.uniform(0, np.pi)
    dx, dy = wrap(xx - cx), wrap(yy - cy); c, s = np.cos(ang), np.sin(ang)
    r = np.hypot((dx * c + dy * s) / a, (-dx * s + dy * c) / b) + waver
    t += rng.choice([-1, 1]) * rng.uniform(0.08, 0.2) * (1 - sm(0.45, 1.0, r))
t = ndi.gaussian_filter(t, 1.7, mode='wrap')
img = ramp(EARTH, np.clip(t, 0.12, 0.86))

# ---- 2. moss in patches: furred at the edge, its own dabs of tone, lit toward the light, pale specks
mfield = periodic(5, 3) * 0.8 + periodic(56, 2) * 0.2                                       # (the fine part furs its edge)
cut = np.quantile(mfield, 1 - MOSS_SHARE)
moss = ndi.gaussian_filter(sm(cut - 0.02, cut + 0.03, mfield), 1.0, mode='wrap')
mt = 0.45 + (periodic(10, 3) - .5) * 0.4
gy, gx = np.gradient(ndi.gaussian_filter(mfield, 6, mode='wrap'))                           # (which way a patch's edge faces: a mound's lit side)
mt += np.clip(-(gx * LIGHT[0] + gy * LIGHT[1]) * 90, -0.2, 0.2)
for _ in range(900):                                                                         # specks: the moss's tiny heads catching the light
    cx, cy, r = rng.uniform(0, N), rng.uniform(0, N), rng.uniform(0.8, 1.8)
    idx, dx, dy = window(cx, cy, r + 1.5)
    mt[idx] += 0.28 * (1 - sm(0.4, 1.0, np.hypot(dx, dy) / r))
img = img * (1 - moss[..., None]) + ramp(MOSS, mt) * moss[..., None]

# ---- 3. dry leaves: thick in drifts, thin on the moss
drift = periodic(4, 3)
colours = np.array([c for c, w in LEAVES]); weights = np.array([w for c, w in LEAVES]); weights /= weights.sum()
laid = 0
while laid < LEAF_COUNT:
    cx, cy = rng.uniform(0, N), rng.uniform(0, N)
    here = drift[int(cy) % N, int(cx) % N] * (1 - 0.8 * moss[int(cy) % N, int(cx) % N])
    if rng.random() > 0.06 + 0.94 * sm(0.38, 0.78, here): continue                         # (in drifts: the earth shows between them)
    laid += 1
    L = rng.uniform(26, 44) * (1.3 if rng.random() < 0.12 else 1.0)                          # a leaf's length (px: 12 to 20 cm, a painted world's leaves), now and then a big one
    W = L * rng.uniform(0.5, 0.68); ang = rng.uniform(0, np.pi)
    col = colours[rng.choice(len(colours), p=weights)] * rng.uniform(0.9, 1.08)
    c, s = np.cos(ang), np.sin(ang)
    # its shadow first, where it lies on what is beneath (a little down and right of it, soft)
    idx, dx, dy = window(cx + 2.4, cy + 3.0, L / 2 + 4)
    u = (dx * c + dy * s) / (L / 2); v = (-dx * s + dy * c) / (W / 2)
    shape = np.abs(v) / np.maximum(np.clip(1 - u * u, 0, 1) ** 0.8, 1e-3)
    sh = (1 - sm(0.7, 1.6, shape)) * (1 - sm(0.9, 1.25, np.abs(u)))
    img[idx] *= (1 - SHADOW * sh)[..., None]
    # the leaf: a pointed oval folded along its middle, the half facing the light lighter, its midrib darker
    idx, dx, dy = window(cx, cy, L / 2 + 2)
    u = (dx * c + dy * s) / (L / 2); v = (-dx * s + dy * c) / (W / 2)
    lim = np.clip(1 - u * u, 0, 1) ** 0.8
    shape = np.abs(v) / np.maximum(lim, 1e-3)
    soft = 1.4 / (W / 2)                                                                    # (a pixel of soft edge)
    body = (1 - sm(1 - soft, 1 + soft * 0.4, shape)) * (1 - sm(1 - 1.2 / (L / 2), 1.0, np.abs(u)))
    lit = 1 if (-s * LIGHT[0] + c * LIGHT[1]) > 0 else -1                                    # which half faces the light
    tone = np.where(v * lit > 0, 1.1, 0.84)
    tone = np.where((np.abs(v) < 0.16) & (np.abs(u) < 0.86), 0.72, tone)                      # the midrib
    edge = sm(0.72, 0.98, shape) * 0.14                                                     # (its rim a touch darker: dry, curling)
    lay(img, idx, col[None, None, :] * (tone - edge)[..., None], body)
    if rng.random() < 0.35:                                                                  # a stalk
        idx, dx, dy = window(cx + c * L * 0.55, cy + s * L * 0.55, 4)
        su = dx * c + dy * s; sv = -dx * s + dy * c
        lay(img, idx, col * 0.6, (1 - sm(0.5, 1.1, np.abs(sv))) * (1 - sm(2.2, 3.4, np.abs(su))))

# ---- 4. twigs: thin, dark, a lighter top
for _ in range(TWIG_COUNT):
    cx, cy, L = rng.uniform(0, N), rng.uniform(0, N), rng.uniform(50, 120)
    ang, bend, wd = rng.uniform(0, np.pi), rng.uniform(-0.25, 0.25), rng.uniform(2.4, 3.8)
    idx, dx, dy = window(cx, cy, L / 2 + 4)
    c, s = np.cos(ang), np.sin(ang)
    u = dx * c + dy * s; v = -dx * s + dy * c - bend * (u * u) / (L / 2)                     # (bent a little)
    along = 1 - sm(L / 2 - 2, L / 2, np.abs(u))
    w = wd * (1 - 0.4 * (u / (L / 2) + 1) / 2)                                               # (thinner toward one end)
    body = (1 - sm(w * 0.6, w, np.abs(v))) * along
    lay(img, idx, TWIG[0], body)
    lay(img, idx, TWIG[1], (1 - sm(0.0, w * 0.5, np.abs(v + w * 0.35))) * along * 0.8)

# ---- 5. the paper's grain, and nothing sharper than the brush
img *= (1 + (rng.random((N, N)) - .5) * 0.04)[..., None]
img = ndi.gaussian_filter(img, (0.45, 0.45, 0), mode='wrap')
out = (np.clip(img, 0, 1) * 255).astype(np.uint8)
Image.fromarray(out).save(OUT, quality=90, method=6)
mean = out.reshape(-1, 3).mean(0)
print(f'{OUT.name}: {N} x {N}, moss over {100 * (moss > 0.5).mean():.0f} %, {LEAF_COUNT} leaves, mean colour #{int(mean[0]):02x}{int(mean[1]):02x}{int(mean[2]):02x}, {OUT.stat().st_size // 1024} kB')
