#!/usr/bin/env python3
"""make-town-texture.py: her textures for the town made ready: light, and still beautiful.

    python3 tools/make-town-texture.py SET [SRC_DIR] [OUT_DIR]
        SET      roof-clay | wall-stone | dressed-stone | door-planks | stable-boards   (SETS below)
        SRC_DIR  default tools/textures/SET   (her maps as she sent them, 2048 x 2048)
        OUT_DIR  default assets/town/SET

Her maps, each set: colour.jpg; normal.jpg (OpenGL: green is up the picture); height.jpg (light = high); and a grey
"roughness.jpg", kept but not used (her roof's was the colour in grey, correlation 0.98; the town is lit without shine).

Sizes (11 Dec 2026: "ไม่ต้อง 4K ก็ได้ … เอา เบาๆ แต่ ยังดู สวย พอ"), by how near and how big each is seen: the roofs and the
wall's stone, seen close and over much of the view, keep her colour at 2048 and their relief at 1024; dressed stone, doors
and the stable's boards, small pieces, their colour at 1024 and relief at 512; each piece's own colour 512. RT_COLOUR=N / RT_RELIEF=N for others (larger
than hers: a Lanczos upscale, lightly sharpened).

Out (OUT_DIR):
  colour-2k.jpg / colour-1k.jpg   the colour, sRGB
  nh-1k.jpg / nh-512.jpg          the relief in one picture: red = the normal's x, green = its y (128 = flat), blue = the
                                  height; a JPEG with no chroma subsampling (4:4:4: red, green and blue each kept sharp)
  tiles-512.png                   (sets with pieces) each piece's own average colour (sRGB): the shader's "piece to
                                  piece" slider evens them out with it, or makes them differ more
  SET.json                        for the shader: the average colour (linear), where a roof's eave starts, the files
  (RT_PREVIEW=DIR: pictures to check by eye there; RT_BLOCK=short: move the shorter run of rows instead)

Steps:
  1. The bond (sets laid in a running bond: her roof's tiles, the dressed stone). Each row should sit half a piece over
     the next, but in her pictures two places had a row straight over the one below it (seams on a wall or a roof where
     the picture repeats). The rows from one such place to the other are moved half a piece sideways (the picture wraps
     sideways seamlessly), cut out along the gaps' darkest line by a minimum-error cut (the same for every map). After
     it every row sits half a piece over the next, all the way round, both ways.
  2. Sizes. Each map to its size, wrapped first so the edges stay seamless (smaller: averaged; the normal renormalised).
  3. The pieces (sets with tiles): a watershed of the height map (the dark gaps are its ridges), seeded over every
     piece's middle (a bonded grid) or from each stone's core (the wall's rubble); each piece's average colour.
"""
import json
import os
import sys

import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# each set: rows down her picture and pieces across a row (a bonded set: put right, pieces found on its grid); pieces:
# 'grid' | 'blobs' | None (no piece colours); the sizes it is made at; eave: a roof (its eave starts on an outline)
SETS = {
    'roof-clay':     dict(rows=12, cols=12, bond=True,  pieces='grid',  colour=2048, relief=1024, eave=True),
    'wall-stone':    dict(rows=20, cols=None, bond=False, pieces='blobs', colour=2048, relief=1024, eave=False),
    'dressed-stone': dict(rows=12, cols=6,  bond=True,  pieces=None,    colour=1024, relief=512,  eave=False),
    'door-planks':   dict(rows=None, cols=16, bond=False, pieces=None,  colour=1024, relief=512,  eave=False),
    'stable-boards': dict(rows=None, cols=12, bond=False, pieces=None,  colour=1024, relief=512,  eave=False),
}
if len(sys.argv) < 2 or sys.argv[1] not in SETS:
    sys.exit('which set? ' + ' | '.join(SETS))
NAME = sys.argv[1]
CFG = SETS[NAME]
SRC = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'tools', 'textures', NAME)
OUT = sys.argv[3] if len(sys.argv) > 3 else os.path.join(ROOT, 'assets', 'town', NAME)
SIZE_COL = int(os.environ.get('RT_COLOUR', CFG['colour']))
SIZE_REL = int(os.environ.get('RT_RELIEF', CFG['relief']))
SIZE_TILES = 512
ROWS = CFG['rows'] or 12                     # rows down the picture
COLS = CFG['cols'] or 12                     # pieces across a row
BLOCK = os.environ.get('RT_BLOCK', 'long')   # which rows are moved: the longer run between the two breaks, or the shorter


def load(name, gray=False):
    a = cv2.imread(os.path.join(SRC, name), cv2.IMREAD_GRAYSCALE if gray else cv2.IMREAD_COLOR)
    if a is None:
        sys.exit(f'missing {name} in {SRC}')
    return a


def srgb_to_linear(c):
    c = c / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055) * 255.0


# ---- 1. the rows -------------------------------------------------------------------------------------------------
def gap_rows(height):
    """y of each horizontal gap (the darkest line between two rows), one per row, in order (wrapping)."""
    prof = height.astype(np.float32).mean(1)
    n, pitch = len(prof), len(prof) / ROWS
    found = []
    # the first gap: the darkest row of the profile's first pitch; then the darkest near each pitch after it
    y0 = int(np.argmin(prof[:int(pitch)]))
    for k in range(ROWS):
        c = y0 + k * pitch
        lo, hi = int(c - pitch * 0.25), int(c + pitch * 0.25)
        ys = np.arange(lo, hi)
        y = int(ys[np.argmin(prof[ys % n])])
        found.append(y)
    return found


def row_phases(height, gaps):
    """each row's vertical gaps, as a phase in px (0 .. a tile): where its tiles' joints fall across the picture."""
    n = height.shape[0]
    w = height.shape[1]
    pitch = w / COLS
    h2 = np.vstack([height, height]).astype(np.float32)
    out = []
    for i in range(ROWS):
        y0 = gaps[i]
        y1 = gaps[(i + 1) % ROWS] + (n if i == ROWS - 1 else 0)
        band = h2[y0 + 30: y1 - 30].mean(0)          # the row's middle, away from the gaps above and below it
        # the joints: the darkest columns, one a piece
        ph = []
        for k in range(COLS):
            lo = int(k * pitch)
            seg = np.arange(lo, lo + int(pitch))
            ph.append(seg[np.argmin(band[seg % w])] - k * pitch)
        ph = np.array(ph)
        # a circular mean of the joints' phase within a tile
        ang = ph / pitch * 2 * np.pi
        m = np.arctan2(np.sin(ang).mean(), np.cos(ang).mean()) / (2 * np.pi) * pitch
        out.append(m % pitch)
    return out


def min_error_cut(err):
    """err: (band rows, columns). The path y(x) of least summed error, |dy| <= 1 a column, closing on itself across
    the picture's wrap (y at the last column next to y at the first)."""
    H, W = err.shape
    best, best_path = None, None
    for start in range(H):
        cost = np.full(H, np.inf)
        cost[start] = err[start, 0]
        back = np.zeros((W, H), np.int8)
        for x in range(1, W):
            up = np.concatenate([[np.inf], cost[:-1]])
            dn = np.concatenate([cost[1:], [np.inf]])
            stack = np.stack([up, cost, dn])             # from y-1, y, y+1
            k = np.argmin(stack, 0)
            cost = stack[k, np.arange(H)] + err[:, x]
            back[x] = k - 1
        # close the loop: the last column's y within one of the first's
        ends = [e for e in (start - 1, start, start + 1) if 0 <= e < H]
        e = min(ends, key=lambda e: cost[e])
        if best is None or cost[e] < best:
            path = np.zeros(W, int)
            y = e
            for x in range(W - 1, -1, -1):
                path[x] = y
                if x:
                    y = y + back[x][y]                   # (back: where it came from, -1 the row above, 0 the same, +1 below)
            if path[0] == start:
                best, best_path = cost[e], path
    return best_path


def fix_rows(maps, height):
    """maps: dict of float32 pictures (same size). Returns them with the rows' bond put right (and a report)."""
    n, w = height.shape
    pitch = w / COLS
    gaps = gap_rows(height)
    phases = row_phases(height, gaps)
    half = pitch / 2
    # each row: 0 or 1, which of the two places in the bond its joints are at
    kind = [0 if abs(((p - phases[0] + half) % pitch) - half) < pitch / 4 else 1 for p in phases]
    report = {'gaps': gaps, 'phases': [round(p, 1) for p in phases], 'kind': kind}
    # runs of rows that alternate; a break where a row is the same kind as the row above it (wrapping)
    breaks = [i for i in range(ROWS) if kind[i] == kind[i - 1]]
    report['breaks'] = breaks
    if not breaks:
        return maps, report
    if len(breaks) != 2:
        sys.exit(f'rows: {len(breaks)} breaks in the bond ({breaks}); this script puts right two. kinds: {kind}')
    # the block of rows from one break to the other (the shorter way round) is moved half a tile sideways
    a, b = breaks
    block = list(range(a, b)) if ((b - a) <= ROWS / 2) == (BLOCK == 'short') else list(range(b, a + ROWS))
    block = [r % ROWS for r in block]
    first, last = block[0], block[-1]
    # how far: so the block's joints land half a tile from those of the rows beside it
    others = [i for i in range(ROWS) if i not in block]
    target = np.array([phases[i] for i in others if kind[i] == kind[first]])      # rows the block's first kind should not match
    shift = (np.mean(target) + half) - phases[first]
    shift = int(round(((shift + pitch / 2) % pitch) - pitch / 2))
    if abs(abs(shift) - half) > pitch * 0.2:
        sys.exit(f'rows: odd shift {shift}')
    report['block'] = block
    report['shift'] = shift
    # the cuts: near the gap above the block's first row and the gap above the row after its last
    cuts = [gaps[first], gaps[(last + 1) % ROWS]]
    # work with the picture rolled so the block lies away from its top and bottom edges
    roll = n // 2 - (gaps[first] + ((gaps[(last + 1) % ROWS] - gaps[first]) % n) // 2)
    R = {k: np.roll(v, roll, 0) for k, v in maps.items()}
    S = {k: np.roll(v, shift, 1) for k, v in R.items()}                       # the block's rows, moved
    c0 = (cuts[0] + roll) % n
    c1 = (cuts[1] + roll) % n
    if c1 < c0:
        sys.exit('rows: cuts out of order')
    # the error where the original and the moved picture differ, every map weighed alike
    # (the cut runs at or just under the gap's darkest line, the upper row's outline: its lips and their outline stay
    # whole, with the rows above them; under the line is the shadow they throw, taken with the rows below)
    def err_band(c):
        ys = np.arange(c - 3, c + 9)
        e = np.zeros((len(ys), w), np.float32)
        for k in maps:
            d = R[k][ys] - S[k][ys]
            e += (d * d).reshape(len(ys), w, -1).sum(2) / (maps[k].reshape(n, w, -1).var() + 1e-6)
        return ys, e
    paths = []
    for c in (c0, c1):
        ys, e = err_band(c)
        paths.append(ys[min_error_cut(e)])
    top, bottom = paths
    # where the moved picture is taken: between the two cuts, blended over 2 px across each
    Y = np.arange(n, dtype=np.float32)[:, None]
    take = np.clip((Y - top[None, :] + 1) / 2, 0, 1) * np.clip((bottom[None, :] - Y + 1) / 2, 0, 1)
    report['cut_rows'] = [int(top.min()) - roll, int(top.max()) - roll, int(bottom.min()) - roll, int(bottom.max()) - roll]
    res = {}
    for k in maps:
        m = take if R[k].ndim == 2 else take[..., None]
        res[k] = np.roll(S[k] * m + R[k] * (1 - m), -roll, 0)
    return res, report


# ---- 2. 4K ---------------------------------------------------------------------------------------------------------
def resize(a, size, pad=16):
    """to size x size, wrapped: the picture repeats, so its edges are filled from the other side before scaling
    (larger: Lanczos; smaller: each pixel the average of those it covers)."""
    h, w = a.shape[:2]
    if size == w:
        return a.copy()
    p = cv2.copyMakeBorder(a, pad, pad, pad, pad, cv2.BORDER_WRAP)
    f = size / w
    big = cv2.resize(p, (int(round((w + 2 * pad) * f)), int(round((h + 2 * pad) * f))),
                     interpolation=cv2.INTER_LANCZOS4 if f > 1 else cv2.INTER_AREA)
    o = int(round(pad * f))
    return big[o:o + size, o:o + size]


def sharpen(a, amount=0.35, sigma=1.2):
    blur = cv2.GaussianBlur(cv2.copyMakeBorder(a, 8, 8, 8, 8, cv2.BORDER_WRAP), (0, 0), sigma)[8:-8, 8:-8]
    return a + amount * (a - blur)


# ---- 3. the tiles ------------------------------------------------------------------------------------------------
def tiles_mean(colour_lin, height):
    """each tile's average colour (linear), as a picture. The tiles: a watershed of the height map (the dark gaps are
    its ridges) from a seed over every tile's middle (the rows' gap lines and joints, found as in step 1), on the
    picture wrapped round so a tile over an edge is one tile. Every pixel belongs to a tile, the gaps included."""
    from skimage.segmentation import watershed
    n, w = height.shape
    pitch = w / COLS
    gaps = gap_rows(height)
    phases = row_phases(height, gaps)
    P = 220
    elev = cv2.copyMakeBorder(255 - cv2.GaussianBlur(height.astype(np.float32), (0, 0), 1.2), P, P, P, P, cv2.BORDER_WRAP)
    markers = np.zeros(elev.shape, np.int32)
    for r in range(ROWS):
        y = (gaps[r] + ((gaps[(r + 1) % ROWS] - gaps[r]) % n) / 2) % n
        for k in range(COLS):
            x = (phases[r] + (k + 0.5) * pitch) % w
            for dy in (-n, 0, n):
                for dx in (-w, 0, w):
                    cy, cx = int(round(y + dy + P)), int(round(x + dx + P))
                    if 0 <= cy < elev.shape[0] and 0 <= cx < elev.shape[1]:
                        hx, hy = round(pitch * 0.293), round(n / ROWS * 0.293)
                        cv2.rectangle(markers, (cx - hx, cy - hy), (cx + hx, cy + hy), r * COLS + k + 1, -1)     # (broad: a crack in a piece does not split it)
    lab = watershed(elev, markers)[P:-P, P:-P]
    # each tile's colour: the average of its inside, away from its outline (each tile's own region, eroded)
    m = ROWS * COLS + 1
    core = np.zeros_like(lab)
    for t in range(1, m):
        reg = (lab == t).astype(np.uint8)
        reg = cv2.erode(reg, np.ones((15, 15), np.uint8))
        core[reg > 0] = t
    L = core.ravel()
    cnt = np.bincount(L, minlength=m).astype(np.float64)
    means = np.zeros((m, 3))
    for ch in range(3):
        means[:, ch] = np.bincount(L, weights=colour_lin[..., ch].ravel(), minlength=m) / np.maximum(cnt, 1)
    found = int((cnt[1:] > 500).sum())
    return means[lab].astype(np.float32), found, lab


def blobs_mean(colour_lin, height):
    """each stone's average colour (linear), as a picture, for a set laid at random (the wall's rubble): a stone's core
    is where the height map stands well above its mortar, cores joined round the wrap; a watershed of the height map
    grows each core out to the mortar's middle (the picture wrapped round, the cores' numbers the same in the copies)."""
    from skimage.segmentation import watershed
    n, w = height.shape
    h = cv2.GaussianBlur(height.astype(np.float32), (0, 0), 1.5)
    thr, _ = cv2.threshold(np.clip(h, 0, 255).astype(np.uint8), 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    core = cv2.erode((h > thr).astype(np.uint8), np.ones((9, 9), np.uint8))
    count, lab = cv2.connectedComponents(core, connectivity=4)
    parent = np.arange(count)
    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    pairs = np.concatenate([np.stack([lab[:, 0], lab[:, -1]], 1), np.stack([lab[0], lab[-1]], 1)])
    pairs = np.unique(pairs[(pairs[:, 0] > 0) & (pairs[:, 1] > 0)], axis=0)
    for p, q in pairs:
        rp, rq = find(p), find(q)
        if rp != rq:
            parent[max(rp, rq)] = min(rp, rq)
    lab = np.array([find(i) for i in range(count)])[lab].astype(np.int32)
    ids, counts = np.unique(lab[lab > 0], return_counts=True)
    lab[np.isin(lab, ids[counts < 150])] = 0                   # (specks)
    P = 96
    elev = cv2.copyMakeBorder(255 - h, P, P, P, P, cv2.BORDER_WRAP)
    mk = cv2.copyMakeBorder(lab, P, P, P, P, cv2.BORDER_WRAP)
    full = watershed(elev, mk)[P:-P, P:-P]
    m = int(full.max()) + 1
    inner = np.zeros_like(full)
    for t in np.unique(full):
        reg = cv2.erode((full == t).astype(np.uint8), np.ones((7, 7), np.uint8))
        inner[reg > 0] = t
    L = inner.ravel()
    cnt = np.bincount(L, minlength=m).astype(np.float64)
    means = np.zeros((m, 3))
    for ch in range(3):
        means[:, ch] = np.bincount(L, weights=colour_lin[..., ch].ravel(), minlength=m) / np.maximum(cnt, 1)
    for t in np.unique(full):
        if cnt[t] < 50:
            means[t] = colour_lin[full == t].mean(0)
    return means[full].astype(np.float32), len(np.unique(full)), full


def main():
    os.makedirs(OUT, exist_ok=True)
    col = load('colour.jpg').astype(np.float32)[..., ::-1]          # RGB
    nor = load('normal.jpg').astype(np.float32)[..., ::-1]
    hgt = load('height.jpg', gray=True).astype(np.float32)
    if col.shape[:2] != hgt.shape or nor.shape[:2] != hgt.shape:
        sys.exit('the maps are not the same size')

    rep, gaps2 = None, None
    if CFG['bond']:
        fixed, rep = fix_rows({'col': col, 'nor': nor, 'hgt': hgt}, hgt)
        print('rows:', json.dumps(rep))
        col, nor, hgt = fixed['col'], fixed['nor'], fixed['hgt']
        gaps2 = gap_rows(hgt)
        rep2 = row_phases(hgt, gaps2)
        print('gaps after:', gaps2, 'phases after:', [round(float(p), 1) for p in rep2])

    # 2. sizes
    name = lambda what, n, ext: f'{what}-{n // 1024}k.{ext}' if n >= 1024 else f'{what}-{n}.{ext}'
    c = resize(col, SIZE_COL)
    if SIZE_COL > col.shape[1]:
        c = sharpen(c)
    n = (resize(nor, SIZE_REL) / 255.0) * 2 - 1
    n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-6)
    hh = np.clip(resize(hgt, SIZE_REL), 0, 255)
    nh = np.dstack([(n[..., 0] * 0.5 + 0.5) * 255, (n[..., 1] * 0.5 + 0.5) * 255, hh])
    f_col, f_rel = name('colour', SIZE_COL, 'jpg'), name('nh', SIZE_REL, 'jpg')
    cv2.imwrite(os.path.join(OUT, f_col), np.round(np.clip(c, 0, 255)[..., ::-1]).astype(np.uint8),
                [cv2.IMWRITE_JPEG_QUALITY, 87, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_420])
    cv2.imwrite(os.path.join(OUT, f_rel), np.round(np.clip(nh, 0, 255)[..., ::-1]).astype(np.uint8),
                [cv2.IMWRITE_JPEG_QUALITY, 92, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])

    # 3. the pieces (found at her size; written at 512)
    lin = srgb_to_linear(col)
    mean = lin.reshape(-1, 3).mean(0)
    meta = {
        'made_by': 'tools/make-town-texture.py ' + NAME,
        'rows': CFG['rows'], 'across': CFG['cols'],              # (null: not counted, the shader is told its own)
        'mean_linear': [round(float(v), 5) for v in mean],
        'colour': f_col, 'relief': f_rel,
        'sizes': {'colour': SIZE_COL, 'relief': SIZE_REL},
    }
    if CFG['pieces']:
        pic, count, labels = tiles_mean(lin, hgt) if CFG['pieces'] == 'grid' else blobs_mean(lin, hgt)
        print('pieces found:', count)
        f_til = name('tiles', SIZE_TILES, 'png')
        small = cv2.resize(pic, (SIZE_TILES, SIZE_TILES), interpolation=cv2.INTER_AREA)
        cv2.imwrite(os.path.join(OUT, f_til), np.round(linear_to_srgb(small)[..., ::-1]).astype(np.uint8))
        meta.update({'tile_means': f_til, 'pieces_found': count})
        meta['sizes']['tile_means'] = SIZE_TILES
    if rep:
        meta['bond'] = rep
        # (after the fix: each row's gap line, px of her picture from its top)
        meta['gaps_after'] = [int(g) for g in gaps2]
    # a roof's eave starts 3 px above the first gap line, on the outline under a row of lips
    meta['eave_v0'] = round((gaps2[0] - 3) / hgt.shape[0], 6) if CFG['eave'] else 0
    with open(os.path.join(OUT, NAME + '.json'), 'w') as f:
        json.dump(meta, f, indent=1)

    # pictures to check (RT_PREVIEW=DIR): the colour after the bond's fix, 2 x 2 of it round the wrap, the pieces
    pv = os.environ.get('RT_PREVIEW')
    if pv:
        os.makedirs(pv, exist_ok=True)
        cv2.imwrite(os.path.join(pv, NAME + '-fixed.png'), np.round(np.clip(col, 0, 255)[..., ::-1]).astype(np.uint8))
        t = np.tile(col, (2, 2, 1))
        k = col.shape[0]
        c = t[k - 600: k + 600, k - 600: k + 600]
        cv2.imwrite(os.path.join(pv, NAME + '-wrap.png'), np.round(c[..., ::-1]).astype(np.uint8))
        if CFG['pieces']:
            cv2.imwrite(os.path.join(pv, NAME + '-pieces.png'), np.round(linear_to_srgb(pic)[..., ::-1]).astype(np.uint8))
    print('done ->', OUT)


if __name__ == '__main__':
    main()
