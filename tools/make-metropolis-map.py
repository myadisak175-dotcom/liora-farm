#!/usr/bin/env python3
"""make-metropolis-map.py  —  2D painterly topographic map & annotated master blueprint

Reads assets/heightmaps/metropolis.bin + metropolis.json and paints:
  1. assets/maps/metropolis-map.webp + .json      (clean interactive map for game-map.js)
  2. assets/maps/metropolis-blueprint.webp         (1800x1800 annotated masterplan w/ contours,
                                                    all 14 numbered landmarks, elevations & legend)
"""
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets/heightmaps'
OUT = ROOT / 'assets/maps'

X0, X1, Z0, Z1 = -420.0, 420.0, -420.0, 420.0
W_FINAL, H_FINAL = 1680, 1680     # 2 px/m
SS = 1.5
W_WORK, H_WORK = int(W_FINAL * SS), int(H_FINAL * SS)

COL = {
    'grass_low': '#86bf4c',
    'grass_mid': '#a2cc5c',
    'grass_high': '#c0d97a',
    'alpine': '#dfe8eb',
    'rock_lit': '#d8c6a4',
    'rock_dark': '#8f775c',
    'beyond': '#dfe8d8',
    'water_edge': '#2b7ea6',
    'water_deep': '#2b82b4',
    'water_mid': '#4bb3dc',
    'water_shallow': '#78d4e8',
    'water_streak': '#b4ecf7',
    'sand': '#e7d6a5',
    'way': '#ecd9a0',
    'way_edge': '#b99c62',
    'pave': '#e1d7c0',
    'pave_edge': '#9e927c',
    'stone': '#d7ccb6',
    'stone_dark': '#8a7f6e',
    'plank': '#b07b45',
    'roofs': [
        ('#e06a3e', '#b44c2f'),
        ('#d47b45', '#a6582c'),
        ('#c9583e', '#993d29'),
        ('#6f8aa2', '#4c657d'),
    ],
    'roof_edge': '#5c2c20',
    'tree': ('#5fa63c', '#8fcb52'),
    'pine': ('#3d8a4b', '#5aa85a'),
}

rgb = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float)
sm = lambda a, b, x: (lambda t: t * t * (3.0 - 2.0 * t))(np.clip((x - a) / (b - a), 0.0, 1.0))


def load_font(size, bold=True):
    paths = [
        '/usr/share/fonts/opentype/tlwg/Loma-Bold.otf' if bold else '/usr/share/fonts/opentype/tlwg/Loma.otf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    ]
    for p in paths:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def main():
    plan = json.loads((SRC / 'metropolis.json').read_text(encoding='utf-8'))
    L = plan['land']
    H = np.fromfile(SRC / 'metropolis.bin', '<u2').reshape(L['nz'], L['nx']) / 65535.0 * L['range'] + L['base']

    px = X0 + (np.arange(W_WORK) + 0.5) * (X1 - X0) / W_WORK
    pz = Z0 + (np.arange(H_WORK) + 0.5) * (Z1 - Z0) / H_WORK
    gi, gj = np.meshgrid((px - L['x0']) / L['cell'], (pz - L['z0']) / L['cell'])
    h = ndi.map_coordinates(H, [gj, gi], order=1, mode='nearest')

    mpp = (X1 - X0) / W_WORK
    dz, dx = np.gradient(ndi.gaussian_filter(h, 1.1), mpp)
    slope = np.hypot(dx, dz)
    light = np.clip(1.0 + (dx * 0.62 + dz * 0.62) * 0.52, 0.55, 1.32)

    rng = np.random.default_rng(19)
    drift = ndi.zoom(rng.random((45, 45)), W_WORK / 42.0, order=3)[:H_WORK, :W_WORK]

    # Elevation-based Ghibli meadow gradient
    t_mid = sm(2.0, 26.0, h)
    t_high = sm(26.0, 56.0, h)
    t_alp = sm(76.0, 118.0, h)
    img = rgb(COL['grass_low']) * (1.0 - t_mid[..., None]) + rgb(COL['grass_mid']) * t_mid[..., None]
    img = img * (1.0 - t_high[..., None]) + rgb(COL['grass_high']) * t_high[..., None]
    img = img * (1.0 - t_alp[..., None]) + rgb(COL['alpine']) * t_alp[..., None]
    img *= (0.94 + 0.11 * drift)[..., None]

    # Cliffs
    rock = sm(0.50, 0.95, slope)[..., None]
    rock_col = rgb(COL['rock_dark']) + (rgb(COL['rock_lit']) - rgb(COL['rock_dark'])) * sm(0.6, 1.3, light)[..., None]
    img = img * (1.0 - rock) + rock_col * rock
    img *= (0.88 + 0.12 * np.clip(light, 0.65, 1.25))[..., None]

    # Topographic contour lines every 5 m (minor) and 10 m (major) above water
    above = h > 0.25
    b5 = np.floor(h / 5.0)
    b10 = np.floor(h / 10.0)
    c5 = np.zeros_like(above)
    c10 = np.zeros_like(above)
    c5[:-1, :] |= above[:-1, :] & (b5[:-1, :] != b5[1:, :])
    c5[:, :-1] |= above[:, :-1] & (b5[:, :-1] != b5[:, 1:])
    c10[:-1, :] |= above[:-1, :] & (b10[:-1, :] != b10[1:, :])
    c10[:, :-1] |= above[:, :-1] & (b10[:, :-1] != b10[:, 1:])
    # Thicken major 10m contours slightly for readability
    c10 = ndi.binary_dilation(c10, iterations=1)
    img = np.where(c5[..., None], img * 0.84 + np.array([75, 65, 48]) * 0.16, img)
    img = np.where(c10[..., None], img * 0.72 + np.array([58, 50, 38]) * 0.28, img)

    # Sandy banks & real river basin (h <= 0.0)
    wl = plan.get('waterLevel', 0.0)
    water_mask = h <= wl
    # Sandy bank rim around river (0 < h < 1.35 within 12 m of river)
    dist_water = ndi.distance_transform_edt(~water_mask) * mpp
    sand_band = (~water_mask) & (dist_water < 8.0) & (h < 1.25)
    sand_w = (1.0 - sm(0.0, 1.25, h)) * (1.0 - sm(3.5, 8.0, dist_water))
    img = np.where(sand_band[..., None], img * (1.0 - sand_w[..., None] * 0.85) + rgb(COL['sand']) * (sand_w[..., None] * 0.85), img)

    # River water depth shading
    depth = np.maximum(0.0, wl - h)
    wcol = np.where(
        (depth > 2.2)[..., None], rgb(COL['water_deep']),
        np.where((depth > 0.75)[..., None], rgb(COL['water_mid']), rgb(COL['water_shallow'])),
    )
    shore_edge = (dist_water == 0) & (ndi.distance_transform_edt(water_mask) * mpp < 1.3)
    wcol = np.where(shore_edge[..., None], rgb(COL['water_edge']), wcol)
    img = np.where(water_mask[..., None], wcol, img)

    # Soft wash beyond playable bounds [-380..380]
    PX, PZ = np.meshgrid(px, pz)
    play = L['play']
    off = np.maximum.reduce([play[0] - PX, PX - play[1], play[2] - PZ, PZ - play[3]])
    wash = sm(-2.0, 22.0, off)[..., None] * 0.52
    img = img * (1.0 - wash) + rgb(COL['beyond']) * wash

    canvas = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).convert('RGBA')
    K = W_WORK / (X1 - X0)
    P = lambda x, z: ((x - X0) * K, (z - Z0) * K)
    d = ImageDraw.Draw(canvas)

    def stroke(draw, pts, width, fill):
        q = [P(*p[:2]) for p in pts]
        w = max(1, int(round(width * K)))
        draw.line(q, fill=fill, width=w, joint='curve')
        for x, y in (q[0], q[-1]):
            draw.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=fill)

    def box_pts(x, z, w, l, yaw, lx0=-0.5, lx1=0.5, lz0=-0.5, lz1=0.5):
        c, s = math.cos(yaw), math.sin(yaw)
        return [P(x + a * w * c + b * l * s, z - a * w * s + b * l * c)
                for a, b in [(lx0, lz0), (lx1, lz0), (lx1, lz1), (lx0, lz1)]]

    # River flow streaks
    riv_pts = [(r[0], r[1]) for r in plan['river']]
    stroke(d, riv_pts, 4.5, COL['water_streak'] + '90')

    # District stone plazas (paved)
    for dist_info in plan['districts']:
        if dist_info['id'] in ('market_plaza', 'harbour', 'royal_library', 'cathedral', 'royal_castle', 'arcane_spire', 'guild_quarter'):
            cx, cz, w, dp = dist_info['x'], dist_info['z'], dist_info['w'] * 0.88, dist_info['d'] * 0.88
            pts = box_pts(cx, cz, w, dp, 0.0)
            d.polygon(pts, fill=COL['pave'], outline=COL['pave_edge'], width=max(1, int(0.8 * K)))
        elif dist_info['id'] == 'arena':
            cx, cz = P(dist_info['x'], dist_info['z'])
            r = 36.0 * K
            d.ellipse([cx - r, cz - r, cx + r, cz + r], fill=COL['pave'], outline=COL['stone_dark'], width=max(1, int(2.2 * K)))
            d.ellipse([cx - r * 0.65, cz - r * 0.65, cx + r * 0.65, cz + r * 0.65], fill='#e3cda3', outline=COL['pave_edge'], width=max(1, int(1.0 * K)))

    # Roads
    for r in plan['roads']:
        edge_col = COL['pave_edge'] if r['paved'] else COL['way_edge']
        fill_col = COL['pave'] if r['paved'] else COL['way']
        stroke(d, r['pts'], r['half'] * 2.0 + 1.4, edge_col)
        stroke(d, r['pts'], r['half'] * 2.0, fill_col)

    # Bridges & Harbour Piers
    for p_off in (-30.0, -10.0, 10.0, 30.0):
        px_p = -75.0 + p_off
        d.polygon(box_pts(px_p, 232.0, 4.2, 20.0, 0.0), fill=COL['plank'], outline='#6b4928', width=max(1, int(0.4 * K)))

    for br in plan['bridges']:
        cz_mid = (br['z0'] + br['z1']) * 0.5
        length = abs(br['z1'] - br['z0'])
        d.polygon(box_pts(br['x'], cz_mid, br['width'] + 2.2, length, 0.0), fill=COL['stone_dark'])
        d.polygon(box_pts(br['x'], cz_mid, br['width'], length, 0.0), fill=COL['stone'])

    # Market Fountain & Clocktower
    fcx, fcz = P(0.0, 134.0)
    fr = 7.8 * K
    d.ellipse([fcx - fr, fcz - fr, fcx + fr, fcz + fr], fill=COL['stone'], outline=COL['stone_dark'], width=max(1, int(0.8 * K)))
    d.ellipse([fcx - fr * 0.72, fcz - fr * 0.72, fcx + fr * 0.72, fcz + fr * 0.72], fill=COL['water_mid'])

    # Shadows layer under buildings & walls & trees
    sh = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
    ds = ImageDraw.Draw(sh)
    for hb in plan['houseBlocks']:
        ds.polygon(box_pts(hb['x'] + 2.2, hb['z'] + 2.2, hb['w'] + 0.8, hb['l'] + 0.8, hb['yaw']), fill=(35, 52, 35, 75))
    canvas.alpha_composite(sh.filter(ImageFilter.GaussianBlur(K * 1.1)))
    d = ImageDraw.Draw(canvas)

    # House block roofs
    ew = max(1, int(0.4 * K))
    for hb in plan['houseBlocks']:
        lit, dark = COL['roofs'][hb['roof'] % len(COL['roofs'])]
        west_lit = math.cos(hb['yaw']) > math.sin(hb['yaw'])
        d.polygon(box_pts(hb['x'], hb['z'], hb['w'], hb['l'], hb['yaw'], -0.5, 0.0), fill=lit if west_lit else dark)
        d.polygon(box_pts(hb['x'], hb['z'], hb['w'], hb['l'], hb['yaw'], 0.0, 0.5), fill=dark if west_lit else lit)
        q = box_pts(hb['x'], hb['z'], hb['w'], hb['l'], hb['yaw'])
        d.line(q + q[:1], fill=COL['roof_edge'], width=ew, joint='curve')

    # Hero Landmark footprints (Castle, Cathedral, Arcane Spire, Library, Guild, Clocktower)
    # 14. Royal Castle
    d.polygon(box_pts(0.0, -230.0, 76.0, 58.0, 0.0), fill='#c4b9a6', outline='#6e6456', width=max(2, int(1.2 * K)))
    d.polygon(box_pts(0.0, -242.0, 34.0, 28.0, 0.0), fill='#4a6484', outline='#2f3f54', width=max(2, int(1.0 * K)))
    for tx, tz in ((-38, -201), (38, -201), (-38, -259), (38, -259), (-16, -242), (16, -242)):
        cx, cz = P(tx, tz)
        tr = 6.5 * K
        d.ellipse([cx - tr, cz - tr, cx + tr, cz + tr], fill='#4a6484', outline='#2f3f54', width=max(1, int(0.8 * K)))

    # 11. Grand Cathedral (east citadel)
    d.polygon(box_pts(106.0, -96.0, 28.0, 52.0, 0.0), fill='#5a7696', outline='#364a60', width=max(1, int(0.9 * K)))
    d.polygon(box_pts(106.0, -104.0, 46.0, 18.0, 0.0), fill='#6784a6', outline='#364a60', width=max(1, int(0.9 * K)))
    for tx in (94.0, 118.0):
        cx, cz = P(tx, -72.0)
        tr = 5.5 * K
        d.ellipse([cx - tr, cz - tr, cx + tr, cz + tr], fill='#7d9ab8', outline='#364a60', width=max(1, int(0.7 * K)))

    # 10. Arcane Spire (west spur)
    ax, az = P(-146.0, -18.0)
    ar = 14.0 * K
    d.ellipse([ax - ar, az - ar, ax + ar, az + ar], fill='#4b5c8a', outline='#2a3454', width=max(1, int(0.9 * K)))
    d.ellipse([ax - ar * 0.55, az - ar * 0.55, ax + ar * 0.55, az + ar * 0.55], fill='#7cc6f0', outline='#ffffff')

    # 13. Royal Library Rotunda
    lx, lz = P(0.0, -104.0)
    lr = 16.0 * K
    d.ellipse([lx - lr, lz - lr, lx + lr, lz + lr], fill='#c86d46', outline='#6b341e', width=max(1, int(0.9 * K)))

    # 6. Guild Hall + 5. Grand Market Bell/Clocktower
    d.polygon(box_pts(-108.0, 110.0, 32.0, 20.0, 0.0), fill='#d9683b', outline=COL['roof_edge'], width=max(1, int(0.8 * K)))
    d.polygon(box_pts(0.0, 108.0, 14.5, 14.5, 0.0), fill='#54708f', outline='#2f3f54', width=max(1, int(0.9 * K)))
    bx, bz = P(0.0, 108.0)
    br_dot = 3.2 * K
    d.ellipse([bx - br_dot, bz - br_dot, bx + br_dot, bz + br_dot], fill='#f4cc64', outline='#5c4514', width=max(1, int(0.6 * K)))

    # Two-Tier Walls & Bastion Towers (drawn crisp over terrain!)
    def draw_wall(verts, thick_m, tower_r):
        pts_2d = [(v[0], v[1]) for v in verts]
        stroke(d, pts_2d, thick_m + 1.6, '#5c5448')
        stroke(d, pts_2d, thick_m, '#dcd2bd')
        for vx, vz, _ in verts:
            cx, cz = P(vx, vz)
            r = tower_r * K
            d.ellipse([cx - r, cz - r, cx + r, cz + r], fill='#dcd2bd', outline='#5c5448', width=max(1, int(0.9 * K)))

    draw_wall(plan['walls']['outer'], 4.0, 5.2)
    draw_wall(plan['walls']['inner'], 3.4, 4.4)

    # Gate markers (openings carved visually on wall line)
    for g in plan['gates']:
        d.polygon(box_pts(g['x'], g['z'], g['width'] + 1.0, 6.5, g['yaw']), fill='#e5dac3', outline='#5c5448', width=max(1, int(0.6 * K)))

    # Natural Tree Clusters (wooded foothills, east bank, noble gardens, stampede road edges)
    tree_rng = np.random.default_rng(314)
    tree_centers = [
        # Noble Hanging Gardens
        (-112, -82, 4.0, 'tree'), (-118, -108, 4.2, 'tree'), (-68, -74, 3.8, 'tree'),
        # East riverbank groves
        (242, -55, 5.0, 'tree'), (250, -10, 5.5, 'pine'), (246, 35, 4.8, 'tree'),
        (242, 145, 5.0, 'tree'), (215, 196, 5.2, 'tree'),
        # South Bank & Foothills
        (-145, 315, 6.0, 'tree'), (-85, 330, 5.8, 'pine'), (-25, 345, 6.2, 'tree'),
        (135, 310, 5.5, 'tree'), (210, 290, 6.0, 'pine'), (315, 180, 6.5, 'pine'),
        # Northern Castle flanks & foothills
        (-130, -255, 6.5, 'pine'), (-95, -280, 7.0, 'pine'), (105, -270, 6.8, 'pine'),
        (145, -245, 6.5, 'pine'), (-275, -180, 7.0, 'pine'), (340, -160, 7.2, 'pine'),
        # West Stampede border groves (framing the open battleground, leaving field clear!)
        (-280, -35, 5.5, 'pine'), (-335, 15, 6.0, 'tree'), (-345, 225, 6.0, 'tree'),
    ]
    for cx0, cz0, rad, kind in tree_centers:
        for _ in range(7):
            tx = cx0 + tree_rng.uniform(-rad * 2.2, rad * 2.2)
            tz = cz0 + tree_rng.uniform(-rad * 2.2, rad * 2.2)
            if sample_bilinear_pt(H, L, tx, tz) < 0.8:
                continue
            r_m = tree_rng.uniform(2.8, 5.2)
            dark, lit = COL[kind]
            cx, cz = P(tx, tz)
            rp = r_m * K
            d.ellipse([cx - rp, cz - rp, cx + rp, cz + rp], fill=dark, outline='#386326', width=max(1, int(0.4 * K)))
            d.ellipse([cx - rp * 0.7, cz - rp * 0.7, cx + rp * 0.25, cz + rp * 0.25], fill=lit)

    # ---- Export 1: Clean interactive map (game-map.js)
    OUT.mkdir(parents=True, exist_ok=True)
    clean = canvas.convert('RGB').resize((W_FINAL, H_FINAL), Image.LANCZOS)
    clean.save(OUT / 'metropolis-map.webp', quality=88, method=6)
    (OUT / 'metropolis-map.json').write_text(json.dumps({
        'file': 'metropolis-map.webp',
        'x0': X0, 'z0': Z0, 'x1': X1, 'z1': Z1,
        'width': W_FINAL, 'height': H_FINAL,
        'play': L['play'],
    }) + '\n')

    # ---- Export 2: Annotated Topographic Blueprint (metropolis-blueprint.webp, 1800x1800)
    BW = 1800
    bp = clean.resize((BW, BW), Image.LANCZOS).convert('RGBA')
    db = ImageDraw.Draw(bp)
    BK = BW / (X1 - X0)
    BP = lambda x, z: ((x - X0) * BK, (z - Z0) * BK)

    # Walkable boundary dashed box [-380..380]
    p_tl, p_br = BP(-380, -380), BP(380, 380)
    db.rectangle([p_tl, p_br], outline=(255, 255, 255, 160), width=3)

    f_title = load_font(30, bold=True)
    f_sub = load_font(19, bold=False)
    f_lbl = load_font(19, bold=True)
    f_sm = load_font(16, bold=True)

    # Title banner (top left, auto-sized to measured Thai+Latin text width)
    title_txt = 'LIORA METROPOLIS · แผนผังภูมิศาสตร์และระดับความสูง (760 × 760 ม.)'
    sub_txt = 'เมืองเนินอัฒจันทร์ 6 ชั้น · แม่น้ำระดับ 0.0 ม. · กำแพง 2 ชั้น · 14 แลนด์มาร์กหลัก'
    tw_m = max(db.textbbox((0, 0), title_txt, font=f_title)[2], db.textbbox((0, 0), sub_txt, font=f_sub)[2])
    db.rounded_rectangle([24, 20, 68 + tw_m, 104], radius=16, fill=(18, 34, 46, 222), outline=(255, 245, 214, 180), width=2)
    db.text((44, 30), title_txt, font=f_title, fill='#fffdf2')
    db.text((44, 68), sub_txt, font=f_sub, fill='#cbe7f5')

    # Compass Rose (top right)
    cx_r, cy_r = BW - 76, 76
    db.ellipse([cx_r - 44, cy_r - 44, cx_r + 44, cy_r + 44], fill=(18, 34, 46, 220), outline=(255, 245, 214, 180), width=2)
    db.polygon([(cx_r, cy_r - 32), (cx_r - 12, cy_r + 6), (cx_r, cy_r - 2), (cx_r + 12, cy_r + 6)], fill='#e74c3c')
    db.text((cx_r - 8, cy_r + 10), 'N', font=f_lbl, fill='#fffdf2')

    # Scale bar (bottom left, tick-aligned labels)
    sx0, sy0 = 32, BW - 58
    bar_px = int(100.0 * BK)
    db.rounded_rectangle([sx0 - 14, sy0 - 30, sx0 + bar_px * 2 + 54, sy0 + 26], radius=12, fill=(18, 34, 46, 215))
    db.rectangle([sx0, sy0, sx0 + bar_px, sy0 + 10], fill='#fffdf2')
    db.rectangle([sx0 + bar_px, sy0, sx0 + bar_px * 2, sy0 + 10], fill='#56bfe6')
    db.text((sx0, sy0 - 22), '0', font=f_sm, fill='#fffdf2')
    db.text((sx0 + bar_px - 22, sy0 - 22), '100 ม.', font=f_sm, fill='#fffdf2')
    db.text((sx0 + bar_px * 2 - 22, sy0 - 22), '200 ม.', font=f_sm, fill='#fffdf2')

    # Elevation Key (bottom right)
    ex0, ey0 = BW - 395, BW - 235
    db.rounded_rectangle([ex0, ey0, BW - 22, BW - 22], radius=16, fill=(18, 34, 46, 224), outline=(255, 245, 214, 160), width=2)
    db.text((ex0 + 18, ey0 + 12), 'ระดับความสูง (Elevation Key)', font=f_lbl, fill='#ffe599')
    keys = [
        ('#3ba8d8', '0.0 ม.  แม่น้ำใหญ่โอบเมือง (ลึก -4.6 ม.)'),
        ('#86bf4c', '+2.5–4 ม. ท่าเรือ / ทุ่งรับมอน / ชานเมือง'),
        ('#a2cc5c', '+6.5–7 ม. เมืองล่าง (กำแพงนอกสูง 25 ม.)'),
        ('#b5d46c', '+16 / +26 ม. เนินบ้านลดหลั่น / เวทมนตร์'),
        ('#cedb7d', '+37.0 ม. กำแพงชั้นใน (วิหาร / ขุนนาง)'),
        ('#d8c6a4', '+54.0 ม. ผาปราสาทหลวง (ทิวเขา +145 ม.)'),
    ]
    for idx_k, (sw, txt) in enumerate(keys):
        yy = ey0 + 44 + idx_k * 27
        db.rounded_rectangle([ex0 + 18, yy + 3, ex0 + 36, yy + 21], radius=4, fill=sw, outline='#ffffff')
        db.text((ex0 + 46, yy), txt, font=f_sm, fill='#eef7fc')

    # Callout labels for all 14 districts + River + Walls (carefully offset to stay readable!)
    CALLOUTS = [
        ('14. ปราสาทหลวง (+54 / ยอด +120 ม.)', (0, -228), (0, -315)),
        ('13. หอสมุดหลวง (+37 ม.)', (0, -100), (0, -150)),
        ('12. ย่านขุนนาง (+36.5 ม.)', (-90, -96), (-185, -148)),
        ('11. มหาวิหารหลวง (ยอด +95 ม.)', (106, -96), (225, -148)),
        ('10. หอคอยเวทมนตร์ (ยอด +91 ม.)', (-146, -18), (-285, -45)),
        ('8. ย่านบ้านลดหลั่น (+16/+26 ม.)', (-20, 26), (-20, 14)),
        ('9. ลานประลองยุทธ์ (+16.5 ม.)', (135, 30), (265, 22)),
        ('1. ทุ่งรับมอนสแตมบีด (+3.2 ม.)', (-300, 95), (-300, 52)),
        ('6. ย่านกิลด์นักผจญภัย (+7 ม.)', (-108, 122), (-145, 165)),
        ('5. จัตุรัสกลาง & หอระฆัง (ยอด +67 ม.)', (0, 118), (0, 92)),
        ('7. ย่านช่างตีเหล็ก (+6.5 ม.)', (110, 132), (245, 152)),
        ('2. ท่าเรือการค้า (+2.5 ม.)', (-75, 218), (-165, 255)),
        ('3. สะพานหินหลวง (+7.8 ม.)', (21, 242), (145, 232)),
        ('4. ชานเมืองฝั่งใต้ (+4 ม.)', (48, 318), (65, 368)),
        ('แม่น้ำใหญ่โอบเมือง (0.0 ม.)', (290, -30), (315, -72)),
    ]

    for label, target, anchor in CALLOUTS:
        tx, ty = BP(*target)
        ax, ay = BP(*anchor)
        db.line([(tx, ty), (ax, ay)], fill='#fff5cc', width=2)
        db.ellipse([tx - 5, ty - 5, tx + 5, ty + 5], fill='#ffae42', outline='#12222e', width=2)
        bbox = db.textbbox((0, 0), label, font=f_sm)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        px0 = max(16, min(BW - tw - 32, ax - tw / 2 - 10))
        py0 = max(112, min(BW - 44, ay - th / 2 - 6))
        db.rounded_rectangle([px0, py0, px0 + tw + 20, py0 + th + 12], radius=10, fill=(18, 34, 46, 226), outline=(255, 230, 153, 190), width=2)
        db.text((px0 + 10, py0 + 5), label, font=f_sm, fill='#fffdf2')

    bp.convert('RGB').save(OUT / 'metropolis-blueprint.webp', quality=90, method=6)
    print(f"[metropolis-map] wrote metropolis-map.webp ({(OUT / 'metropolis-map.webp').stat().st_size // 1024} kB) and metropolis-blueprint.webp ({(OUT / 'metropolis-blueprint.webp').stat().st_size // 1024} kB)")


def sample_bilinear_pt(H, L, x, z):
    fx = (x - L['x0']) / L['cell']
    fz = (z - L['z0']) / L['cell']
    i = int(max(0, min(L['nx'] - 2, math.floor(fx))))
    j = int(max(0, min(L['nz'] - 2, math.floor(fz))))
    u, v = fx - i, fz - j
    return (H[j, i] * (1 - u) + H[j, i + 1] * u) * (1 - v) + (H[j + 1, i] * (1 - u) + H[j + 1, i + 1] * u) * v


if __name__ == '__main__':
    main()
