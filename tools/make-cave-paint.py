# make-cave-paint.py  —  the caves' own ground, laid in with the game's brush: trodden earth, scree, sand
#
# The caves' kit (tools/make-cave-room.py, GROUNDS; drawn by cave-ground.js) had three kinds of ground that were not
# painted as the rest of the game is: its earth and sand were the old ways' pictures (path-dirt.webp, path-sand.webp: fine
# speckle), its gravel a thousand soft round dots. Beside the cliffs' brush-painted rock, the moss and the turf they
# read as noise (the user, of the test room, 29 Nov 2026: "ไม่ชอบ texture พื้นเลย ไม่เข้ากับสไตล์ของเรา ต้องทำ texture
# พื้นใหม่"). So here they are painted anew, the way the cliffs (make-cliff-paint.py), the ways (make-path-paint.py) and
# the moss (make-forest-paint.py) are: few tones, broad shapes with a brush's wavering edge, light from the upper left,
# nothing finer than a brush would leave. Each 768 x 768, seamless both ways:
#   earth    assets/ground/cave-earth-paint.webp   3.2 m a repeat. A cave's trodden earth: a damp brown, laid in
#            wet into wet in broad dabs, then a dry brush's flatter dabs over it, a tone lighter or darker, and its low
#            lumps a touch lighter toward the light; a few stones trodden into it and a little grit. Quiet: it is a
#            way to walk on
#   gravel   assets/ground/cave-gravel-paint.webp  3.2 m a repeat. Scree at the foot of a face: chunks broken from the
#            cave's own rock (the cliffs' colours, greyer), each a few flat planes (its top one tone, or two where a
#            ridge crosses it; its sides lighter toward the light and darker away from it; a line of light along the
#            top's lit edge), its shadow flat under it; a few big ones, small ones in the gaps between them, each its
#            own tone and a touch warmer or cooler, the dark damp earth showing between
#   sand     assets/ground/cave-sand-paint.webp    3.2 m a repeat. A cave water's bed and shore: pale buff sand laid
#            in as the earth is, quieter, a few small stones
# A stone here is 5 to 40 cm across: big enough to be read as a stone from where her camera is, on a phone (the old
# gravel's were 2 to 10 cm: a few pixels each, so a stretch of it shimmered).
#
#   python3 tools/make-cave-paint.py earth | gravel | sand | all      (Termux: pip install numpy scipy pillow)
#   then bake the rooms again (python3 tools/make-cave-room.py NAME): a room's json carries each picture's mean colour
#
# To change the colours: GROUND (dark to light) and STONE (a stone's deepest shade .. its brightest edge), each look's
# own, in LOOKS. To change how it is laid on: WASH, DABS, DRY, LUMPS (the ground), STONES, PEBBLES, SUNK, SHADOW (what
# lies on it).
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

N = 768
ROOT = Path(__file__).resolve().parent.parent / 'assets/ground'
LOOKS = {
    'earth': dict(
        out='cave-earth-paint.webp', seed=29,
        GROUND=('#4b3827', '#614a33', '#775c3f', '#8d6f4c', '#a3845c'),      # a hollow's, damp, the earth itself, drier, the palest
        STONE=('#4c4640', '#6a6259', '#8a8174', '#a69c8b', '#c0b6a2'),       # the cave's rock, a step deeper (it lies in earth)
        WASH=0.22, DABS=(150, (60, 170), (30, 80), (0.06, 0.15)),            # the drifts; the wet dabs: how many, how long, how wide (px), how much lighter or darker
        DRY=(64, (40, 120), (20, 52), (0.045, 0.08)),                        # the dry brush over them: the same four
        KEEP=(0.14, 0.9),                                                    # between which tones the ground is kept
        STONES=(6, (7, 15), 0.0), PEBBLES=(30, (2.0, 3.6)),                  # stones: how many, how big (px across / 2), how much they keep to drifts; pebbles: how many, how big
        LUMPS=0.035, SUNK=0.75, SHADOW=0.3),                                 # LUMPS: how much lighter a low rise's lit side; SUNK: how far its stones are trodden in (their colour brought toward the ground's); SHADOW: how dark a stone's shadow
    'gravel': dict(
        out='cave-gravel-paint.webp', seed=47,
        GROUND=('#2b2622', '#372f29', '#443a31', '#52463a', '#605243'),      # the dark damp earth between the stones
        STONE=('#57504a', '#766d62', '#978c7d', '#b5aa97', '#d2c7b1'),       # a stone's deepest shade .. its brightest edge: the cliffs' own rock (#75675a .. #d9c5a3), greyer
        WASH=0.2, DABS=(150, (60, 170), (30, 80), (0.06, 0.15)),
        DRY=(30, (50, 130), (24, 60), (0.05, 0.09)),
        KEEP=(0.1, 0.8),
        STONES=(300, (7, 50), 0.8), PEBBLES=(170, (2.2, 4.6)),
        LUMPS=0.06, SUNK=0.0, SHADOW=0.5),
    'sand': dict(
        out='cave-sand-paint.webp', seed=53,
        GROUND=('#8f7f5e', '#a5936f', '#b9a67f', '#c9b790', '#d9c9a4'),      # wet in a hollow .. the palest, dry
        STONE=('#5e5850', '#7c7468', '#9a9182', '#b6ac9a', '#cfc5b0'),
        WASH=0.18, DABS=(150, (60, 180), (30, 84), (0.05, 0.12)),
        DRY=(40, (50, 140), (24, 60), (0.03, 0.06)),
        KEEP=(0.2, 0.88),
        STONES=(6, (6, 13), 0.0), PEBBLES=(50, (1.8, 3.4)),
        LUMPS=0.04, SUNK=0.5, SHADOW=0.24),
}
LIGHT = np.array([-1.0, -1.0]) / np.sqrt(2)                              # light from the upper left (as the ways' pebbles are lit)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
hexrgb = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
yy, xx = np.mgrid[0:N, 0:N].astype(float)
wrap = lambda d: (d + N / 2) % N - N / 2                                 # a distance across the picture's edge


def paint(name):
    look = LOOKS[name]
    rng = np.random.default_rng(look['seed'])
    GROUND = [hexrgb(c) for c in look['GROUND']]; STONE = [hexrgb(c) for c in look['STONE']]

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

    def window(cx, cy, r):
        """the pixels within r of (cx, cy), round the picture's edges: (index, dx, dy) of each from the point"""
        x0, y0, n = int(np.floor(cx - r)), int(np.floor(cy - r)), int(np.ceil(2 * r)) + 2
        xs, ys = np.arange(x0, x0 + n), np.arange(y0, y0 + n)
        return np.ix_(ys % N, xs % N), xs[None, :] + 0.5 - cx, ys[:, None] + 0.5 - cy

    def dab(cx, cy, a, b, ang, wob):
        """how far inside a long dab each point is: 0 at its middle .. 1 at its outline (which wavers by wob)"""
        dx, dy = wrap(xx - cx), wrap(yy - cy); c, s = np.cos(ang), np.sin(ang)
        return np.hypot((dx * c + dy * s) / a, (-dx * s + dy * c) / b) + wob

    # ---- 1. the ground: drifts of tone, as a wash dries unevenly; dabs of the brush wet into wet
    t = 0.5 + (periodic(3, 3) - .5) * look['WASH']
    waver = (periodic(24, 2) - .5) * 0.5                                 # (one wavering for every dab's outline: a brush's ragged edge)
    n, length, width, tone = look['DABS']
    for _ in range(n):
        r = dab(rng.uniform(0, N), rng.uniform(0, N), rng.uniform(*length) / 2, rng.uniform(*width) / 2, rng.uniform(0, np.pi), waver)
        t += rng.choice([-1, 1]) * rng.uniform(*tone) * (1 - sm(0.45, 1.0, r))
    t = ndi.gaussian_filter(t, 1.7, mode='wrap')
    # ---- 2. the dry brush over it: flat dabs of one tone, their edges a brush's (they lie mostly one way, as a hand lays them)
    n, length, width, tone = look['DRY']
    lie = rng.uniform(0, np.pi); fine = (periodic(48, 2) - .5) * 0.7
    for _ in range(n):
        r = dab(rng.uniform(0, N), rng.uniform(0, N), rng.uniform(*length) / 2, rng.uniform(*width) / 2, lie + rng.normal(0, 0.5), waver * 1.5 + fine * 0.35)
        t += rng.choice([-1, 1], p=[0.45, 0.55]) * rng.uniform(*tone) * (1 - sm(0.9, 1.0, r))
    # ---- (and its lumps: trodden earth is not flat. Each low rise a tone lighter toward the light, a tone darker away
    # from it, as the moss's cushions are painted: make-forest-paint.py)
    if look.get('LUMPS'):
        gy, gx = np.gradient(ndi.gaussian_filter(periodic(11, 2), 5, mode='wrap'))
        t += np.clip(-(gx * LIGHT[0] + gy * LIGHT[1]) * 60, -1, 1) * look['LUMPS']
    t = np.clip(t, *look['KEEP'])
    img = ramp(GROUND, t)

    # ---- 3. stones: chunks of the cave's rock seen from above, each the meeting of a few flat planes
    edge = (periodic(40, 2) - .5) * 2.4                                  # (their outlines waver a little, px)
    sunk = look.get('SUNK', 0.0); ground_mean = img.reshape(-1, 3).mean(0)
    grain = periodic(30, 2)
    taken = np.zeros((N, N))                                             # where a stone lies already (so the next keeps mostly clear of it)
    drift = periodic(4, 3)

    def stone(cx, cy, r, high):
        k = int(rng.integers(5, 8)) if r > 9 else int(rng.integers(4, 6))
        ang = (np.arange(k) + rng.uniform(-0.3, 0.3, k)) * 2 * np.pi / k + rng.uniform(0, 2 * np.pi)
        far = rng.uniform(0.74, 1.0, k) * r                                                 # each plane's distance from the middle
        turn, long = rng.uniform(0, np.pi), rng.uniform(1.0, 1.5)
        nx, ny = np.cos(ang), np.sin(ang)
        beta = max(0.3, 7.0 / r)                                                            # (corners a little round, as a brush turns them)
        reach = r * long + 0.35 * r + 6

        def inside(dx, dy):
            """under 0 inside the stone, px; and which of its planes each point is nearest"""
            c, s = np.cos(turn), np.sin(turn)
            u, v = (dx * c + dy * s) / long, -dx * s + dy * c
            d = nx[:, None, None] * u[None] + ny[:, None, None] * v[None] - far[:, None, None]
            m = d.max(0)
            return m + np.log(np.exp(beta * (d - m[None])).sum(0)) / beta, d.argmax(0)

        base = rng.uniform(0.26, 0.54) - (0.1 if rng.random() < 0.15 else 0.0)              # this stone's own tone (now and then a dark wet one)
        cast = 1 + rng.normal(0, 0.018) * np.array([1.0, 0.25, -1.0])                       # and its own cast, a touch warmer or cooler
        # its shadow, flat, down and right of it, on whatever lies there
        off = -LIGHT * r * 0.3 * high
        idx, dx, dy = window(cx + off[0], cy + off[1], reach)
        sd, _ = inside(dx, dy)
        img[idx] *= (1 - look['SHADOW'] * (1 - sm(-1.5, 2.0, sd + edge[idx] * 0.5)))[..., None]
        # the stone: its sides, lighter toward the light, darker away from it
        idx, dx, dy = window(cx, cy, reach)
        sd, face = inside(dx, dy)
        sd = sd + edge[idx]
        body = 1 - sm(-0.8, 0.8, sd)
        c, s = np.cos(turn), np.sin(turn)
        fx, fy = nx * c - ny * s, nx * s + ny * c                                           # the planes' outward ways in the picture
        lit = (fx * LIGHT[0] + fy * LIGHT[1])[face]
        tone = base + np.where(lit > 0, 0.14, 0.2) * lit
        # its top: the same outline drawn in, and a little toward the light: one flat tone, a second where a ridge crosses it
        inset = r * 0.2 * high + 1.2; shift = LIGHT * r * 0.12 * high
        tsd, _ = inside(dx - shift[0], dy - shift[1])
        tsd = tsd + inset + edge[idx] * 0.6
        top = 1 - sm(-0.8, 0.8, tsd)
        ridge = rng.uniform(0, 2 * np.pi); rd = np.cos(ridge) * dx + np.sin(ridge) * dy - rng.uniform(-0.3, 0.3) * r
        tt = base + 0.3 + np.where(rd > 0, 0.0, -0.11 if r > 11 else 0.0)
        tone = tone * (1 - top) + tt * top
        # a line of light along the top's lit edge (a dry brush's)
        if r > 9:
            lsd, _ = inside(dx - shift[0] - LIGHT[0] * 2.6, dy - shift[1] - LIGHT[1] * 2.6)
            line = top * sm(-0.6, 0.8, lsd + inset + edge[idx] * 0.6)
            tone = tone + 0.2 * line
        tone = tone + (grain[idx] - .5) * 0.06
        a = body[..., None]
        col = ramp(STONE, tone) * cast
        if sunk: col = col * (1 - sunk * 0.5) + ground_mean * sunk * 0.5                     # (trodden in: nearer the ground's own colour)
        img[idx] = img[idx] * (1 - a) + col * a
        taken[idx] = np.maximum(taken[idx], 1 - sm(-2.0, r * 0.25, sd))

    n, size, keep = look['STONES']
    radii = np.sort(size[0] + (size[1] - size[0]) * rng.random(n) ** 2.6)[::-1]            # (few big, many small; the big ones first)
    for r in radii:
        for _ in range(60):
            cx, cy = rng.uniform(0, N), rng.uniform(0, N)
            if rng.random() > (1 - keep) + keep * sm(0.3, 0.62, drift[int(cy), int(cx)]): continue      # (in drifts)
            if taken[int(cy), int(cx)] > 0.05: continue
            ring = rng.uniform(0, 2 * np.pi) + np.arange(8) * np.pi / 4                      # (it may lean on a neighbour, not lie on it: most of its outline clear)
            if (taken[(cy + 0.8 * r * np.sin(ring)).astype(int) % N, (cx + 0.8 * r * np.cos(ring)).astype(int) % N] > 0.5).sum() > 2: continue
            stone(cx, cy, r, rng.uniform(0.7, 1.0) if r > 9 else rng.uniform(0.5, 0.8)); break

    # ---- 4. pebbles and grit: a dark dot with a light side (the ways' own), few
    n, size = look['PEBBLES']
    for _ in range(n):
        cx, cy, a = rng.uniform(0, N), rng.uniform(0, N), rng.uniform(*size)
        if taken[int(cy), int(cx)] > 0.3: continue
        idx, dx, dy = window(cx, cy, a * 2 + 3)
        img[idx] *= (1 - 0.6 * look['SHADOW'] * (1 - sm(0.5, 1.2, np.hypot(dx - a * 0.5, dy - a * 0.6) / a)))[..., None]
        body = (1 - sm(0.7, 1.05, np.hypot(dx, dy) / a))[..., None]
        lit = (1 - sm(0.3, 0.9, np.hypot(dx + a * 0.3, dy + a * 0.3) / (a * 0.75)))
        col = ramp(STONE, rng.uniform(0.22, 0.4) + 0.32 * lit)
        if sunk: col = col * (1 - sunk * 0.5) + ground_mean * sunk * 0.5
        img[idx] = img[idx] * (1 - body) + col * body

    # ---- 5. the paper's grain, and nothing sharper than the brush
    img *= (1 + (rng.random((N, N)) - .5) * 0.03)[..., None]
    img = ndi.gaussian_filter(img, (0.45, 0.45, 0), mode='wrap')
    out = (np.clip(img, 0, 1) * 255).astype(np.uint8)
    OUT = ROOT / look['out']
    Image.fromarray(out).save(OUT, quality=90, method=6)
    mean = out.reshape(-1, 3).mean(0)
    print(f'{OUT.name}: {N} x {N}, stones over {100 * (taken > 0.5).mean():.0f} %, mean colour #{int(mean[0]):02x}{int(mean[1]):02x}{int(mean[2]):02x}, {OUT.stat().st_size // 1024} kB')


which = sys.argv[1] if len(sys.argv) > 1 else 'all'
for name in (LOOKS if which == 'all' else [which]):
    paint(name)
