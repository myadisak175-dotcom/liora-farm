#!/usr/bin/env python3
"""make-metropolis-heightmap.py  —  the Liora Metropolis heightmap and master plan

Generates the 760 m x 760 m walkable River-Bend Hill City (1040 m x 1040 m total with mountain
backdrop) at 0.8 m grid resolution from one master specification (docs/metropolis-plan.md).
Synced with #426 wall proportions (25 m outer walk, 33 m bastions, 6.8x9 m gates, 54 m castle crag).

Outputs in assets/heightmaps/:
  metropolis.bin   1301 x 1301 raw little-endian uint16 (BASE=-12.0 m, RANGE=180.0 m)
  metropolis.png   650 x 650 16-bit grayscale height preview
  metropolis.json  complete geography plan (land, waterLevel, river, terraces, districts,
                   walls, gates, bridges, roads, houseBlocks, spawn, places)

Automatically invokes tools/make-metropolis-map.py at the end.
"""
import json
import math
import runpy
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import water_shape as WS

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets/heightmaps'

CELL = 0.8
HALF = 520.0
NX = NZ = int(round((2.0 * HALF) / CELL)) + 1   # 1301
X0 = Z0 = -HALF
X1 = Z1 = HALF
PLAY = [-380.0, 380.0, -380.0, 380.0]

BASE = -12.0
RANGE = 200.0
WATER_LEVEL = 0.0

rng = np.random.default_rng(42)

# Grid coordinates (x east, z south)
gx = np.linspace(X0, X1, NX)
gz = np.linspace(Z0, Z1, NZ)
WX, WZ = np.meshgrid(gx, gz)
LAND = WS.Land(WX, WZ, CELL)


def sm(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def fbm(cells, octaves=4, gain=0.5, seed_off=0):
    r = np.random.default_rng(100 + seed_off)
    out = np.zeros((NZ, NX), dtype=np.float64)
    amp = 1.0
    tot = 0.0
    for o in range(octaves):
        c = max(3, int(cells * (2 ** o)))
        z = ndi.zoom(r.random((c + 3, c + 3)), NX / c, order=3)[:NZ, :NX]
        out += amp * z
        tot += amp
        amp *= gain
    out /= tot
    lo, hi = out.min(), out.max()
    return (out - lo) / (hi - lo + 1e-12)


def sample_bilinear(arr, x, z):
    xa = np.atleast_1d(np.asarray(x, float))
    za = np.atleast_1d(np.asarray(z, float))
    fx = np.clip((xa - X0) / CELL, 0.0, NX - 1.001)
    fz = np.clip((za - Z0) / CELL, 0.0, NZ - 1.001)
    return ndi.map_coordinates(arr, [fz, fx], order=1, mode='nearest')


def catmull(pts, step=1.5):
    pts = [tuple(p) for p in pts]
    out = []
    g = lambda i: pts[min(len(pts) - 1, max(0, i))]
    dim = len(pts[0])
    for i in range(len(pts) - 1):
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        n = max(2, int(math.ceil(math.hypot(c[0] - b[0], c[1] - b[1]) / step)))
        for k in range(n):
            t = k / n
            row = []
            for j in range(dim):
                v = 0.5 * (
                    2.0 * b[j]
                    + (-a[j] + c[j]) * t
                    + (2.0 * a[j] - 5.0 * b[j] + 4.0 * c[j] - d[j]) * t * t
                    + (-a[j] + 3.0 * b[j] - 3.0 * c[j] + d[j]) * (t ** 3)
                )
                row.append(v)
            out.append(tuple(row))
    out.append(tuple(pts[-1]))
    return out


def poly_sdf(poly):
    """Positive inside polygon, negative outside (in world metres)."""
    img = Image.new('L', (NX, NZ), 0)
    d = ImageDraw.Draw(img)
    pts = [((p[0] - X0) / CELL, (p[1] - Z0) / CELL) for p in poly]
    d.polygon(pts, fill=255)
    mask = np.array(img) > 127
    dist_in = ndi.distance_transform_edt(mask) * CELL
    dist_out = ndi.distance_transform_edt(~mask) * CELL
    return np.where(mask, dist_in, -dist_out)


# ------------------------------------------------------------------ 1. Geometry definitions
# The Royal Castle Crag's top (the castle's outer ward). 54 m until 10 Dec 2026, when it was raised 60 m so the castle
# is seen over the terraces, from the market and from outside the walls (the user: "ยก ~60 ม."; at 54 m it showed from
# almost nowhere: the terraced houses near her stood higher in her view than the castle 300-400 m off).
CASTLE_Y = 114.0
# Outer City Wall polygon (clockwise from NW castle tie-in)
OUTER_WALL_VERTS = [
    (-68.67, -147.27, 37.0),  # 0: NW end: its tower against the Castle Crag's face, its door onto the castle road's level tier (tools/castle_crag.py)
    (-148.0, -172.0, 37.0),  # 1: NW Citadel shoulder
    (-196.0, -104.0, 30.0),  # 2: NW upper bastion
    (-205.0, -32.0, 26.0),   # 3: W upper-mid bastion
    (-205.0, +35.0, 16.0),   # 4: W lower-mid bastion (ramp starts down to stampede front)
    (-205.0, +82.0, 6.5),    # 5: W Stampede north bastion
    (-205.0, +162.0, 6.5),   # 6: W Stampede south bastion (West Main Gate at z=+122)
    (-196.0, +188.0, 6.5),   # 7: SW bastion
    (-124.0, +194.0, 6.5),   # 8: S-harbour west corner
    (-22.0, +194.0, 6.5),    # 9: S-harbour east corner (Harbour Water Gate at x=-68, z=194)
    (+48.0, +190.0, 6.5),    # 10: S-bridge flank (South Bridge Gate at x=+15, z=192)
    (+138.0, +185.0, 6.5),   # 11: SE corner
    (+192.0, +166.0, 6.5),   # 12: SE bastion
    (+208.0, +82.0, 6.5),    # 13: E valley flank (East Valley Gate at x=+203, z=105)
    (+212.0, +12.0, 16.0),   # 14: E arena flank
    (+196.0, -78.0, 27.0),   # 15: E cathedral flank
    (+152.0, -162.0, 37.0),  # 16: NE Citadel shoulder
    (+68.67, -147.27, 37.0),  # 17: NE end: likewise
]

INNER_WALL_VERTS = [
    (-162.0, -138.0, 37.0),  # ties into Outer Wall NW shoulder
    (-150.0, -56.0, 37.0),   # SW inner corner (above Arcane Spire spur)
    (-68.0, -50.0, 37.0),    # W flank of Inner Triumphal Gate
    (+68.0, -50.0, 37.0),    # E flank of Inner Triumphal Gate (gate at 0, -48)
    (+154.0, -56.0, 37.0),   # SE inner corner
    (+166.0, -132.0, 37.0),  # ties into Outer Wall NE shoulder
]

GATES = [
    {'id': 'west_gate', 'name': 'West Stampede Gate', 'x': -205.0, 'z': 122.0, 'yaw': math.pi / 2, 'width': 6.8, 'height': 9.0, 'baseY': 6.5, 'wall': 'outer'},
    {'id': 'harbour_gate', 'name': 'Harbour Water Gate', 'x': -68.0, 'z': 194.0, 'yaw': 0.0, 'width': 6.0, 'height': 8.5, 'baseY': 6.5, 'wall': 'outer'},
    {'id': 'south_gate', 'name': 'South Bridge Gate', 'x': 21.0, 'z': 191.5, 'yaw': -0.05, 'width': 6.8, 'height': 9.0, 'baseY': 6.5, 'wall': 'outer'},
    {'id': 'east_gate', 'name': 'East Valley Gate', 'x': 203.0, 'z': 105.0, 'yaw': -math.pi / 2 + 0.2, 'width': 6.4, 'height': 9.0, 'baseY': 6.5, 'wall': 'outer'},
    {'id': 'inner_gate', 'name': 'Inner Triumphal Gate', 'x': 0.0, 'z': -48.0, 'yaw': 0.0, 'width': 7.4, 'height': 9.5, 'baseY': 37.0, 'wall': 'inner'},
]

# River centerline (NE mountain pass -> East flank -> South front -> SW valley exit)
RIVER_CTRL = [
    (540.0, -370.0),
    (435.0, -300.0),
    (355.0, -215.0),
    (308.0, -115.0),
    (294.0, -15.0),
    (288.0, 80.0),
    (272.0, 168.0),
    (226.0, 226.0),
    (155.0, 248.0),
    (82.0, 245.0),
    (20.0, 242.0),     # Grand Stone Bridge crosses here
    (-42.0, 250.0),
    (-75.0, 253.0),    # Harbour waterfront
    (-125.0, 258.0),
    (-195.0, 276.0),
    (-280.0, 305.0),
    (-375.0, 342.0),
    (-465.0, 380.0),
    (-545.0, 418.0),
]

# Districts & Landmarks (all 14 + sub-zones)
DISTRICTS = [
    {
        'id': 'stampede_field', 'num': 1, 'tier': 1, 'emoji': '⚔️',
        'name': 'ทุ่งรับมอนสแตมบีด', 'en': 'Stampede Field',
        'x': -300.0, 'z': 95.0, 'w': 150.0, 'd': 230.0, 'y': 3.2, 'flat': False,
    },
    {
        'id': 'harbour', 'num': 2, 'tier': 1, 'emoji': '⚓',
        'name': 'ท่าเรือการค้า', 'en': 'Trade Harbour',
        'x': -75.0, 'z': 218.0, 'w': 94.0, 'd': 10.0, 'y': 2.5, 'flat': True,
        'extra_pads': [(-42.0, 208.0, 24.0, 10.0, 2.5)],
    },
    {
        'id': 'grand_bridge', 'num': 3, 'tier': 1, 'emoji': '🌉',
        'name': 'สะพานหินหลวง', 'en': 'Grand Stone Bridge',
        'x': 21.0, 'z': 242.0, 'w': 14.0, 'd': 96.0, 'y': 7.8, 'flat': False,
    },
    {
        'id': 'suburbs', 'num': 4, 'tier': 1, 'emoji': '🌾',
        'name': 'ชานเมืองและลานคาราวาน', 'en': 'Caravan Suburbs',
        'x': 48.0, 'z': 318.0, 'w': 86.0, 'd': 60.0, 'y': 4.0, 'flat': True,
        'extra_pads': [(-248.0, 205.0, 56.0, 44.0, 4.0)],
    },
    {
        'id': 'market_plaza', 'num': 5, 'tier': 2, 'emoji': '🏛️',
        'name': 'จัตุรัสกลาง & หอระฆังยักษ์', 'en': 'Grand Market Plaza',
        'x': 0.0, 'z': 128.0, 'w': 92.0, 'd': 64.0, 'y': 7.0, 'flat': True,
    },
    {
        'id': 'guild_quarter', 'num': 6, 'tier': 2, 'emoji': '🍺',
        'name': 'ย่านกิลด์นักผจญภัย', 'en': 'Guild & Tavern Quarter',
        'x': -108.0, 'z': 122.0, 'w': 78.0, 'd': 62.0, 'y': 7.0, 'flat': True,
    },
    {
        'id': 'artisan_ward', 'num': 7, 'tier': 2, 'emoji': '🔨',
        'name': 'ย่านช่างตีเหล็กและโรงหลอม', 'en': 'Artisan & Forge Ward',
        'x': 110.0, 'z': 132.0, 'w': 76.0, 'd': 58.0, 'y': 6.5, 'flat': True,
    },
    {
        'id': 'terraced_alleys_low', 'num': 8, 'tier': 3, 'emoji': '🏘️',
        'name': 'ย่านบ้านลดหลั่น (ล่าง)', 'en': 'Terraced Quarter (Low)',
        'x': -24.0, 'z': 54.0, 'w': 152.0, 'd': 46.0, 'y': 16.0, 'flat': True,
    },
    {
        'id': 'arena', 'num': 9, 'tier': 3, 'emoji': '🏟️',
        'name': 'ลานประลองยุทธ์', 'en': 'Grand Arena',
        'x': 135.0, 'z': 30.0, 'w': 74.0, 'd': 74.0, 'y': 16.5, 'flat': True, 'circle': True,
    },
    {
        'id': 'terraced_alleys_high', 'num': 8, 'tier': 3, 'emoji': '🏘️',
        'name': 'ย่านบ้านลดหลั่น (บน)', 'en': 'Terraced Quarter (High)',
        'x': -12.0, 'z': -10.0, 'w': 156.0, 'd': 46.0, 'y': 26.0, 'flat': True,
    },
    {
        'id': 'arcane_spire', 'num': 10, 'tier': 3, 'emoji': '🔮',
        'name': 'ย่านหอคอยเวทมนตร์', 'en': 'Arcane Spire Quarter',
        'x': -146.0, 'z': -18.0, 'w': 60.0, 'd': 54.0, 'y': 27.0, 'flat': True,
    },
    {
        'id': 'cathedral', 'num': 11, 'tier': 4, 'emoji': '⛪',
        'name': 'มหาวิหารหลวง', 'en': 'Grand Cathedral',
        'x': 106.0, 'z': -96.0, 'w': 74.0, 'd': 66.0, 'y': 38.0, 'flat': True,
    },
    {
        'id': 'noble_quarter', 'num': 12, 'tier': 4, 'emoji': '🌳',
        'name': 'ย่านขุนนางและสวนลอยฟ้า', 'en': 'Noble Quarter & Gardens',
        'x': -90.0, 'z': -96.0, 'w': 76.0, 'd': 66.0, 'y': 36.5, 'flat': True,
    },
    {
        'id': 'royal_library', 'num': 13, 'tier': 4, 'emoji': '📚',
        'name': 'หอสมุดหลวงและสภา', 'en': 'Royal Library Plaza',
        'x': 0.0, 'z': -100.0, 'w': 68.0, 'd': 56.0, 'y': 37.0, 'flat': True,
    },
    {
        'id': 'royal_castle', 'num': 14, 'tier': 5, 'emoji': '🏰',
        'name': 'ปราสาทหลวงบนผาหิน', 'en': 'Royal Castle Crag',
        'x': 0.0, 'z': -228.0, 'w': 114.0, 'd': 88.0, 'y': CASTLE_Y, 'flat': True,
    },
]

# Smooth walkable road network: (points [(x, z, y)], half_width, paved)
ROADS = [
    # 1. West Royal Road (Stampede Field -> West Gate -> Guild -> Market)
    {
        'id': 'west_royal_road', 'half': 5.8, 'paved': True,
        'pts': [(-385.0, 122.0, 3.0), (-260.0, 122.0, 3.3), (-212.0, 122.0, 6.2), (-196.0, 122.0, 6.6), (-145.0, 122.0, 7.0), (-36.0, 126.0, 7.0), (0.0, 128.0, 7.0)],
    },
    # 2. South Bridge Road (Market -> South Gate) + (South Bank -> Suburbs)
    {
        'id': 'south_bridge_city', 'half': 5.2, 'paved': True,
        'pts': [(0.0, 152.0, 7.0), (14.0, 174.0, 6.7), (21.0, 191.5, 6.5), (21.0, 200.0, 6.5)],
    },
    {
        'id': 'south_bridge_bank', 'half': 5.4, 'paved': False,
        'pts': [(21.0, 278.0, 4.0), (30.0, 294.0, 4.0), (48.0, 318.0, 4.0), (72.0, 375.0, 4.8), (110.0, 450.0, 7.5)],
    },
    # 3. Harbour Quay Ramp (South inside wall -> Harbour Water Gate -> curving WSW down to western quay apron)
    {
        'id': 'harbour_ramp', 'half': 4.4, 'paved': True,
        'pts': [
            (-28.0, 152.0, 7.0), (-56.0, 178.0, 6.7), (-68.0, 194.0, 6.5),
            (-68.0, 202.0, 6.0), (-94.0, 206.0, 4.4), (-122.0, 211.0, 2.9),
            (-134.0, 217.0, 2.5),
        ],
    },
    # 4. East Valley Road (Market -> Artisan -> East Gate -> Valley path)
    {
        'id': 'east_valley_road', 'half': 4.8, 'paved': True,
        'pts': [(34.0, 128.0, 7.0), (110.0, 132.0, 6.5), (170.0, 118.0, 6.5), (206.0, 105.0, 6.5), (234.0, 96.0, 4.0), (248.0, 70.0, 3.0)],
    },
    # 5. West Stampede Perimeter Lane (behind wall to Suburbs / Windmill -> Harbour Quay)
    {
        'id': 'sw_suburb_lane', 'half': 3.8, 'paved': False,
        'pts': [(-248.0, 124.0, 3.8), (-252.0, 168.0, 4.0), (-248.0, 205.0, 4.0), (-195.0, 224.0, 3.6), (-134.0, 217.0, 2.5)],
    },
    # 6. Grand Switchback Avenue (Market +7m -> Lower-Mid +16m -> Upper-Mid +26m -> Inner Gate +37m)
    {
        'id': 'switchback_leg_a', 'half': 4.6, 'paved': True,
        'pts': [(14.0, 102.0, 7.0), (38.0, 92.0, 10.6), (64.0, 81.0, 14.2), (78.0, 68.0, 16.0), (60.0, 54.0, 16.0), (0.0, 52.0, 16.0), (-64.0, 46.0, 16.0)],
    },
    {
        'id': 'arena_branch', 'half': 4.4, 'paved': True,
        'pts': [(74.0, 66.0, 16.0), (105.0, 48.0, 16.3), (135.0, 30.0, 16.5)],
    },
    {
        'id': 'switchback_leg_b', 'half': 4.6, 'paved': True,
        'pts': [(-64.0, 46.0, 16.0), (-96.0, 32.0, 19.8), (-106.0, 14.0, 23.6), (-84.0, -4.0, 26.0), (-48.0, -10.0, 26.0)],
    },
    {
        'id': 'arcane_branch', 'half': 4.0, 'paved': True,
        'pts': [(-92.0, 2.0, 26.0), (-122.0, -8.0, 26.5), (-146.0, -18.0, 27.0)],
    },
    {
        'id': 'switchback_leg_c', 'half': 4.8, 'paved': True,
        'pts': [(-48.0, -10.0, 26.0), (-12.0, -10.0, 26.0), (18.0, -12.0, 26.0), (56.0, -24.0, 30.8), (34.0, -37.0, 34.4), (0.0, -46.0, 37.0), (0.0, -78.0, 37.0)],
    },
    # 7. Upper Citadel Fan (Royal Library -> Noble Quarter / Cathedral / Castle Bridge abutment)
    {
        'id': 'citadel_west', 'half': 4.4, 'paved': True,
        'pts': [(-28.0, -98.0, 37.0), (-62.0, -96.0, 36.7), (-90.0, -96.0, 36.5)],
    },
    {
        'id': 'citadel_east', 'half': 4.4, 'paved': True,
        'pts': [(28.0, -98.0, 37.0), (68.0, -96.0, 37.5), (106.0, -96.0, 38.0)],
    },
    {
        'id': 'castle_approach_south', 'half': 5.2, 'paved': True,
        'pts': [(0.0, -112.0, 37.0), (0.0, -127.0, 37.0)],
    },
    {
        'id': 'castle_approach_west', 'half': 4.4, 'paved': True,
        'pts': [(0.0, -126.0, 37.0), (-30.0, -126.0, 37.0), (-57.9, -128.0, 37.0), (-57.9, -137.1, 37.0)],
    },
    {
        'id': 'castle_approach_north', 'half': 5.2, 'paved': True,
        'pts': [(0.0, -188.0, CASTLE_Y), (0.0, -214.0, CASTLE_Y)],
    },
    # 8. Pedestrian Alley Shortcuts / Stair Corridors (walkable slopes between tiers)
    {
        'id': 'market_north_steps', 'half': 3.2, 'paved': True,
        'pts': [(0.0, 99.0, 7.0), (0.0, 72.0, 16.0)],
    },
    {
        'id': 'west_alley_steps', 'half': 2.8, 'paved': True,
        'pts': [(-112.0, 96.0, 7.0), (-112.0, 62.0, 16.0)],
    },
    {
        'id': 'mid_central_steps', 'half': 3.0, 'paved': True,
        'pts': [(14.0, 34.0, 16.0), (14.0, 6.0, 26.0)],
    },
    {
        'id': 'east_alley_steps', 'half': 2.8, 'paved': True,
        'pts': [(74.0, 32.0, 16.0), (74.0, 2.0, 26.0)],
    },
]

# ------------------------------------------------------------------ 2. Base Exterior Terrain & Mountains
print('[metropolis] building base terrain and mountains...')
H = np.full((NZ, NX), 3.4, dtype=np.float64)

# Open western stampede plain slopes gently from +3.8 m near wall foot down to +3.0 m further west
stampede_slope = 3.0 + 0.85 * sm(-310.0, -205.0, WX)
H = np.where(WX < -190.0, stampede_slope, H)

# Subtle Ghibli meadow roll outside city core
n_broad = fbm(8, 3, seed_off=1) - 0.5
n_med = fbm(24, 3, seed_off=2) - 0.5
H += n_broad * 2.2 + n_med * 0.7

# Keep western battlefield readable (gentle 0.35 m roll only)
battle_flat = sm(-200.0, -240.0, WX) * sm(-80.0, -30.0, WZ) * sm(200.0, 150.0, WZ)
H = H * (1.0 - 0.7 * battle_flat) + (stampede_slope + n_broad * 0.45) * (0.7 * battle_flat)

# South bank gentle rise toward southern hills
south_rise = sm(280.0, 480.0, WZ) * (2.5 + 16.0 * sm(355.0, 505.0, WZ) * (0.55 + 0.7 * fbm(10, 3, seed_off=4)))
H += south_rise

# Northern Mountain Range behind Castle Crag (z < -250) + NE/NW framing peaks (+72..+145 m)
ridge_n = sm(-230.0, -365.0, WZ) * (42.0 + 68.0 * np.abs(fbm(10, 4, seed_off=5) - 0.12))
ridge_nw = sm(-220.0, -390.0, WX) * sm(-60.0, -250.0, WZ) * (24.0 + 48.0 * fbm(9, 3, seed_off=6))
ridge_ne = sm(240.0, 430.0, WX) * sm(-50.0, -290.0, WZ) * (24.0 + 54.0 * fbm(9, 3, seed_off=7))
rim_e = sm(365.0, 500.0, WX) * (16.0 + 36.0 * fbm(11, 3, seed_off=8))
rim_w = sm(-385.0, -505.0, WX) * (1.0 - 0.85 * sm(20.0, 80.0, WZ) * sm(210.0, 150.0, WZ)) * (14.0 + 28.0 * fbm(10, 3, seed_off=9))

# Carve natural river valley gaps through NE and SW rim mountains so river enters/exits cleanly
river_pts_dense = catmull(RIVER_CTRL, step=4.0)
_, d_riv_raw, _ = LAND.near_line(np.array(river_pts_dense), 125.0)
riv_pass = sm(46.0, 115.0, d_riv_raw)
west_pass = 1.0 - 0.9 * (1.0 - sm(18.0, 70.0, np.abs(WZ - 122.0))) * (WX < -320.0)

mtn_rim = np.maximum.reduce([ridge_n, ridge_nw, ridge_ne, rim_e, rim_w * west_pass])
H += mtn_rim * riv_pass

# ------------------------------------------------------------------ 3. Terraced City Amphitheatre
print('[metropolis] sculpting 6-tier city amphitheatre...')
city_poly_2d = [(x, z) for x, z, _ in OUTER_WALL_VERTS]
city_sdf = poly_sdf(city_poly_2d)

wx_warp = (fbm(14, 3, seed_off=11) - 0.5) * 14.0 + (fbm(40, 2, seed_off=12) - 0.5) * 4.5
wz_warp = (fbm(14, 3, seed_off=13) - 0.5) * 14.0 + (fbm(40, 2, seed_off=14) - 0.5) * 4.5
wz_city = WZ + wz_warp * 0.55
wx_city = WX + wx_warp * 0.55

in_city_wall = sm(-4.5, 4.5, city_sdf + 6.0)

# Tier 2 (+6.8 m base inside outer wall)
H = H * (1.0 - in_city_wall) + 6.8 * in_city_wall

# Tier 3a (+16.0 m lower-mid terrace: z < 84 inside city)
t3a_mask = sm(-5.5, 5.5, city_sdf - 2.0) * sm(86.0 + 5.0 * np.cos(wx_city / 48.0), 77.0 + 5.0 * np.cos(wx_city / 48.0), wz_city)
H = np.maximum(H, 6.8 + (16.0 - 6.8) * t3a_mask)

# Tier 3b (+26.0 m upper-mid terrace: z < 20 inside city)
t3b_mask = sm(-5.5, 5.5, city_sdf - 3.0) * sm(24.0 + 4.5 * np.sin(wx_city / 52.0), 15.0 + 4.5 * np.sin(wx_city / 52.0), wz_city)
H = np.maximum(H, 16.0 * t3a_mask + (26.0 - 16.0) * t3b_mask)

# Tier 4 (+37.0 m Upper Citadel inside Inner Citadel Wall)
inner_poly_2d = [(x, z) for x, z, _ in INNER_WALL_VERTS] + [(68.67, -147.27), (-68.67, -147.27)]      # (to the outer wall's ends)
inner_sdf = poly_sdf(inner_poly_2d)
t4_mask = sm(-5.0, 5.0, inner_sdf + 2.0)
H = np.maximum(H, t4_mask * 37.0)

# Tier 5: the Royal Castle Crag, its plateau at CASTLE_Y and the road cut into its south face up from the citadel
# (tools/castle_crag.py; 10 Dec 2026 in place of the chasm and the bridge over it: the crag raised 60 m). Made here so
# what is laid next keeps off it, and again last of all, over whatever the passes between did to its edges
import castle_crag as CC
CC.apply(H, WX, WZ, CELL, X0, Z0, CASTLE_Y, 37.0, fbm, ndi, cliffs=False)

# ------------------------------------------------------------------ 4. Wall Footing Benches
print('[metropolis] grading city wall footing benches...')
def blend_wall_bench(verts, width=5.5, feather=8.5):
    global H
    seg_pts = []
    for a, b in zip(verts, verts[1:]):
        L_seg = math.hypot(b[0] - a[0], b[1] - a[1])
        n = max(2, int(math.ceil(L_seg / 1.5)))
        for k in range(n):
            t = k / n
            seg_pts.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t))
    seg_pts.append(verts[-1])
    arr = np.array(seg_pts)
    m, D, I = LAND.near_line(arr[:, :2], width + feather)
    w = 1.0 - sm(width, width + feather, D[m])
    target_y = arr[I[m], 2]
    H[m] = H[m] * (1.0 - w) + target_y * w

blend_wall_bench(OUTER_WALL_VERTS, width=5.0, feather=9.0)
blend_wall_bench(INNER_WALL_VERTS, width=4.8, feather=8.0)

outer_ramp_west = sm(-205.0, -235.0, WX) * sm(30.0, 65.0, WZ) * sm(195.0, 175.0, WZ)
H = H * (1.0 - outer_ramp_west * 0.45) + (3.2 + 3.3 * sm(-232.0, -205.0, WX)) * (outer_ramp_west * 0.45)

# ------------------------------------------------------------------ 5. Smooth Walkable Roads & Ramps (Pass A)
print('[metropolis] carving walkable road ramps...')
road_records = []
for r in ROADS:
    dense = np.array(catmull(r['pts'], step=1.0))
    hw = r['half']
    shoulder = hw + 11.5
    m, D, I = LAND.near_line(dense[:, :2], shoulder)
    idx = I[m]
    ip = np.minimum(len(dense) - 2, np.maximum(0, idx))
    ax, az, ay = dense[ip, 0], dense[ip, 1], dense[ip, 2]
    bx, bz, by = dense[ip + 1, 0], dense[ip + 1, 1], dense[ip + 1, 2]
    vx, vz = bx - ax, bz - az
    len2 = np.maximum(vx * vx + vz * vz, 1e-6)
    t = np.clip(((WX[m] - ax) * vx + (WZ[m] - az) * vz) / len2, 0.0, 1.0)
    road_y = ay + (by - ay) * t
    w = 1.0 - sm(hw, shoulder, D[m])
    H[m] = H[m] * (1.0 - w) + road_y * w
    road_records.append({'id': r['id'], 'half': hw, 'paved': r['paved'], 'pts': [[round(p[0], 2), round(p[1], 2), round(p[2], 2)] for p in dense[::3]]})

# ------------------------------------------------------------------ 6. Level District Pads (Pass B)
print('[metropolis] flattening 14 district pads...')
def flatten_pad(cx, cz, w, d, y_target, feather=8.0, circle=False):
    global H
    if circle:
        rad = w * 0.5
        dist = np.hypot(WX - cx, WZ - cz) - rad
    else:
        dx = np.abs(WX - cx) - w * 0.5
        dz = np.abs(WZ - cz) - d * 0.5
        outside = np.hypot(np.maximum(dx, 0.0), np.maximum(dz, 0.0))
        inside = np.minimum(np.maximum(dx, dz), 0.0)
        dist = outside + inside
    m = dist < feather
    wt = 1.0 - sm(0.0, feather, dist[m])
    H[m] = H[m] * (1.0 - wt) + y_target * wt

for dist_info in DISTRICTS:
    if dist_info.get('flat'):
        flatten_pad(dist_info['x'], dist_info['z'], dist_info['w'], dist_info['d'], dist_info['y'],
                    feather=8.0, circle=dist_info.get('circle', False))
    for ep in dist_info.get('extra_pads', []):
        flatten_pad(ep[0], ep[1], ep[2], ep[3], ep[4], feather=8.0)

H_soft = ndi.gaussian_filter(H, 0.9)
H = 0.65 * H + 0.35 * H_soft

for dist_info in DISTRICTS:
    if dist_info.get('flat'):
        flatten_pad(dist_info['x'], dist_info['z'], dist_info['w'] * 0.92, dist_info['d'] * 0.92, dist_info['y'],
                    feather=4.5, circle=dist_info.get('circle', False))
    for ep in dist_info.get('extra_pads', []):
        flatten_pad(ep[0], ep[1], ep[2] * 0.92, ep[3] * 0.92, ep[4], feather=4.5)

for r in ROADS:
    dense = np.array(catmull(r['pts'], step=1.0))
    hw = r['half']
    m, D, I = LAND.near_line(dense[:, :2], hw + 4.8)
    idx = I[m]
    ip = np.minimum(len(dense) - 2, np.maximum(0, idx))
    ax, az, ay = dense[ip, 0], dense[ip, 1], dense[ip, 2]
    bx, bz, by = dense[ip + 1, 0], dense[ip + 1, 1], dense[ip + 1, 2]
    vx, vz = bx - ax, bz - az
    len2 = np.maximum(vx * vx + vz * vz, 1e-6)
    t = np.clip(((WX[m] - ax) * vx + (WZ[m] - az) * vz) / len2, 0.0, 1.0)
    road_y = ay + (by - ay) * t
    w = 1.0 - sm(hw * 0.85, hw + 4.8, D[m])
    H[m] = H[m] * (1.0 - w) + road_y * w

# ------------------------------------------------------------------ 7. Grand River Channel (water_shape.py w/ deep river riffles)
print('[metropolis] carving Grand River channel with water_shape.py...')
Q_riv, s_riv = WS.bed_line(
    rng, RIVER_CTRL, wander_m=6.5,
    hold=[(21.0, 242.0, 28.0), (-75.0, 253.0, 28.0)],
    corners=3,
)
t_s = s_riv / max(s_riv[-1], 1.0)
half_riv = 21.0 + 10.5 * np.clip(t_s, 0.0, 1.0) + 2.5 * np.sin(t_s * math.pi * 2.5)
deep_riv = 2.8 + 1.8 * sm(0.15, 0.85, t_s)
rise_smooth = ndi.gaussian_filter(H, 6.0)

P_riv = WS.profile(rng, Q_riv, s_riv, half_riv, deep_riv, shallow=1.75)
m_riv, D_riv, I_riv = LAND.near_line(Q_riv, 48.0)
C_riv_vals, _, _ = WS.section(P_riv, WX[m_riv], WZ[m_riv], D_riv[m_riv], I_riv[m_riv],
                              np.full_like(s_riv, WATER_LEVEL), rise_smooth[m_riv])
C_riv = np.full(WX.shape, 1e6)
C_riv[m_riv] = C_riv_vals
w_riv, dep_riv = P_riv['w'], P_riv['dep']

# Protect Harbour Quay stone ledge (north of z=225 at x in [-126..-24]) and inside city wall
harbour_quay_protect = (WX > -126.0) & (WX < -24.0) & (WZ < 225.0)
city_protect = city_sdf > -2.0
allow_riv = m_riv & (~harbour_quay_protect) & (~city_protect)

H = np.where(allow_riv, WS.lower(H, C_riv, 0.35), H)

# Gently pull Harbour Quay wall drop at z = +223.5..+228.5 right into the river edge
quay_front = (WX >= -122.0) & (WX <= -28.0) & (WZ >= 222.0) & (WZ <= 232.0)
quay_t = sm(223.5, 228.5, WZ[quay_front])
H[quay_front] = 2.5 * (1.0 - quay_t) + np.minimum(H[quay_front], -1.8) * quay_t

# Re-flatten the Harbour Quay terrace pad cleanly at +2.5 m (z: 213..223) + East Customs Apron
flatten_pad(-75.0, 218.0, 94.0, 10.0, 2.5, feather=2.2)
flatten_pad(-42.0, 208.0, 24.0, 10.0, 2.5, feather=2.2)

# Add subtle cliff cragginess ONLY on steep cliff slopes
gy, gx_grad = np.gradient(H, CELL)
slope = np.hypot(gx_grad, gy)
cliff_tex = ndi.gaussian_filter(np.clip((slope - 0.55) / 0.9, 0.0, 1.0), 1.8)
H += (np.abs(fbm(48, 3, seed_off=21) - 0.5) * 2.0 - 0.5) * 1.1 * cliff_tex * (1.0 - in_city_wall * 0.25)

# Keep South Bridge roadhead (+24, 286) clear above water
flatten_pad(24.0, 286.0, 20.0, 20.0, 4.0, feather=4.0)

# Polish road surfaces after quay/cliff edits so walkability assertions stay crisp
for r in ROADS:
    dense = np.array(catmull(r['pts'], step=1.0))
    hw = r['half']
    m, D, I = LAND.near_line(dense[:, :2], hw + 3.5)
    idx = I[m]
    ip = np.minimum(len(dense) - 2, np.maximum(0, idx))
    ax, az, ay = dense[ip, 0], dense[ip, 1], dense[ip, 2]
    bx, bz, by = dense[ip + 1, 0], dense[ip + 1, 1], dense[ip + 1, 2]
    vx, vz = bx - ax, bz - az
    len2 = np.maximum(vx * vx + vz * vz, 1e-6)
    t = np.clip(((WX[m] - ax) * vx + (WZ[m] - az) * vz) / len2, 0.0, 1.0)
    road_y = ay + (by - ay) * t
    w = 1.0 - sm(hw * 0.85, hw + 3.5, D[m])
    H[m] = H[m] * (1.0 - w) + road_y * w

gy, gx_grad = np.gradient(H, CELL)
slope = np.hypot(gx_grad, gy)

# ------------------------------------------------------------------ 8. House Block Footprints
print('[metropolis] laying out stepped city block footprints...')
road_tree = cKDTree(np.vstack([np.array(catmull(r['pts'], step=2.0))[:, :2] for r in ROADS]))
wall_pts = np.vstack([
    np.array(catmull([(x, z) for x, z, _ in OUTER_WALL_VERTS], step=2.5)),
    np.array(catmull([(x, z) for x, z, _ in INNER_WALL_VERTS], step=2.5)),
])
wall_tree = cKDTree(wall_pts)

HERO_CLEAR = [
    (0.0, 128.0, 48.0),     # Grand Market Plaza & Fountain
    (0.0, 108.0, 16.0),     # 60 m Grand Bell/Clocktower
    (-108.0, 110.0, 23.0),  # Guild Hall
    (112.0, 132.0, 18.0),   # Artisan Smithy
    (135.0, 30.0, 43.0),    # Grand Arena ring
    (-146.0, -18.0, 34.0),  # Arcane Spire
    (0.0, -100.0, 36.0),    # Royal Library Rotunda
    (106.0, -96.0, 36.0),   # Grand Cathedral
    (0.0, -228.0, 62.0),    # Royal Castle Crag
]

def block_clear(x, z, w, l, yaw):
    c, s = math.cos(yaw), math.sin(yaw)
    hw, hl = w * 0.5, l * 0.5
    samples = []
    for a in (-1.0, 0.0, 1.0):
        for b in (-1.0, 0.0, 1.0):
            samples.append((x + a * hw * c + b * hl * s, z - a * hw * s + b * hl * c))
    pts_arr = np.array(samples)
    for hx, hz, hr in HERO_CLEAR:
        if np.hypot(pts_arr[:, 0] - hx, pts_arr[:, 1] - hz).min() < hr:
            return False
    hs = sample_bilinear(H, pts_arr[:, 0], pts_arr[:, 1])
    if hs.min() < 2.2:
        return False
    if hs.max() - hs.min() > 1.15:
        return False
    sl = sample_bilinear(slope, pts_arr[:, 0], pts_arr[:, 1])
    if sl.max() > 0.36:
        return False
    d_road, _ = road_tree.query(pts_arr)
    if d_road.min() < 3.6:
        return False
    d_wall, _ = wall_tree.query(pts_arr)
    if d_wall.min() < 7.5:
        return False
    return True

HOUSE_BLOCKS = []
block_rng = np.random.default_rng(77)

def add_block_grid(zone_id, x0, x1, z0, z1, step_x, step_z, yaw_base=0.0, floors_range=(2, 3), density=0.82, max_blocks=40):
    added = 0
    z = z0
    while z <= z1 and added < max_blocks:
        x = x0
        while x <= x1 and added < max_blocks:
            if block_rng.random() <= density:
                w = float(block_rng.choice([6.0, 8.0, 10.0]))
                l = float(block_rng.choice([8.0, 10.0, 12.0, 14.0]))
                jx = float(x + block_rng.uniform(-1.5, 1.5))
                jz = float(z + block_rng.uniform(-1.5, 1.5))
                yaw = float(yaw_base + block_rng.choice([0.0, math.pi / 2, math.pi, -math.pi / 2]) + block_rng.uniform(-0.08, 0.08))
                if block_clear(jx, jz, w, l, yaw):
                    rad = math.hypot(w, l) * 0.52
                    if all(math.hypot(jx - hb['x'], jz - hb['z']) > rad + math.hypot(hb['w'], hb['l']) * 0.45 for hb in HOUSE_BLOCKS):
                        fl = int(block_rng.integers(floors_range[0], floors_range[1] + 1))
                        y_base = float(sample_bilinear(H, jx, jz)[0])
                        HOUSE_BLOCKS.append({
                            'zone': zone_id,
                            'x': round(jx, 2), 'z': round(jz, 2), 'y': round(y_base, 2),
                            'w': w, 'l': l, 'yaw': round(yaw, 3), 'floors': fl,
                            'roof': int(block_rng.integers(0, 4)),
                        })
                        added += 1
            x += step_x
        z += step_z

add_block_grid('guild_quarter', -172, -52, 92, 168, 16, 16, floors_range=(2, 3), density=0.85)
add_block_grid('market_rim', -48, 48, 158, 178, 15, 14, floors_range=(2, 3), density=0.88)
add_block_grid('artisan_ward', 58, 168, 92, 168, 16, 16, floors_range=(2, 3), density=0.85)
add_block_grid('terraced_alleys_low', -168, 65, 36, 78, 14, 15, floors_range=(2, 3), density=0.88, max_blocks=52)
add_block_grid('terraced_alleys_high', -105, 155, -36, 12, 14, 15, floors_range=(2, 3), density=0.88, max_blocks=52)
add_block_grid('noble_quarter', -138, -48, -134, -68, 18, 18, floors_range=(2, 3), density=0.75, max_blocks=18)
add_block_grid('cathedral_close', 52, 142, -138, -68, 18, 18, floors_range=(2, 3), density=0.60, max_blocks=12)
add_block_grid('harbour', -55, -32, 204, 212, 13, 10, floors_range=(1, 2), density=0.80, max_blocks=4)
add_block_grid('suburbs_sw', -280, -220, 180, 225, 18, 18, floors_range=(1, 2), density=0.75, max_blocks=10)
add_block_grid('suburbs_south', 18, 86, 292, 342, 18, 18, floors_range=(1, 2), density=0.78, max_blocks=12)

# ------------------------------------------------------------------ 8b. The town's own ground (tools/town_ground.py)
# (10 Dec 2026, the user, of the town's walls, flights and walks bent to the land a spot at a time: "ต้น เหตุ คือพื้น
# ใช่ไหม"; she chose "ปั้นพื้นใหม่จากผัง", inside a terrace "ลาดเอียงนิดๆ": the two terraces gently sloping planes, each
# bank made along the line its wall stands on, the land kept under the stairways and flights. Done last, so the land
# outside the town and the lots chosen above are as they were; the plan's roads, districts and lots moved with it)
print("[metropolis] making the town's own ground from its plan...")
import town_ground as TG
TOWN = TG.apply(H, WX, WZ, CELL, X0, Z0, sm(-2.0, 2.0, city_sdf), ROADS, DISTRICTS, catmull, flatten_pad, sample_bilinear)
road_records = [{'id': r['id'], 'half': r['half'], 'paved': r['paved'], 'pts': [[round(p[0], 2), round(p[1], 2), round(p[2], 2)] for p in np.array(catmull(r['pts'], step=1.0))[::3]]} for r in ROADS]
for hb in HOUSE_BLOCKS:
    hb['y'] = round(float(sample_bilinear(H, hb['x'], hb['z'])[0]), 2)

# ------------------------------------------------------------------ 8c. The castle's crag again (tools/castle_crag.py)
print("[metropolis] the castle's crag and its road, again over the passes since...")
CASTLE = CC.apply(H, WX, WZ, CELL, X0, Z0, CASTLE_Y, 37.0, fbm, ndi,
                  walls=[(OUTER_WALL_VERTS[1], OUTER_WALL_VERTS[0]), (OUTER_WALL_VERTS[-2], OUTER_WALL_VERTS[-1])])
CC.check(H, sample_bilinear, CASTLE)

# ------------------------------------------------------------------ 9. Automated Geometry Assertions
print('[metropolis] running geography & walkability checks...')
assert np.isfinite(H).all(), 'Heightmap contains NaN/Inf'
assert H.min() > BASE and H.max() < BASE + RANGE, (float(H.min()), float(H.max()))

for dist_info in DISTRICTS:
    if not dist_info.get('flat'):
        continue
    yc = float(sample_bilinear(H, dist_info['x'], dist_info['z'])[0])
    err = abs(yc - dist_info['y'])
    assert err <= 0.35, f"District {dist_info['id']} height {yc:.2f} != target {dist_info['y']:.2f}"
    if dist_info['id'] in ('terraced_alleys_low', 'terraced_alleys_high'):
        continue
    hw, hd = dist_info['w'] * 0.25, dist_info['d'] * 0.25
    hs = sample_bilinear(H, [dist_info['x'] - hw, dist_info['x'] + hw, dist_info['x'] - hw, dist_info['x'] + hw],
                         [dist_info['z'] - hd, dist_info['z'] - hd, dist_info['z'] + hd, dist_info['z'] + hd])
    assert hs.max() - hs.min() <= 0.40, f"District {dist_info['id']} not flat: {hs}"

in_riv = (np.abs(Q_riv[:, 0]) < HALF - 8) & (np.abs(Q_riv[:, 1]) < HALF - 8)
riv_h = sample_bilinear(H, Q_riv[in_riv, 0], Q_riv[in_riv, 1])
assert riv_h.max() < -1.0, f"River centerline too shallow/blocked: max={riv_h.max():.2f}"

gy, gx_grad = np.gradient(H, CELL)
slope_final = np.hypot(gx_grad, gy)
for r in ROADS:
    dense = np.array(catmull(r['pts'], step=1.0))
    inside = (np.abs(dense[:, 0]) < HALF - 5) & (np.abs(dense[:, 1]) < HALF - 5)
    pts_in = dense[inside]
    sl = sample_bilinear(slope_final, pts_in[:, 0], pts_in[:, 1])
    kmax = int(np.argmax(sl))
    assert sl.max() < 0.58, f"Road {r['id']} too steep: max slope={sl.max():.2f} at ({pts_in[kmax, 0]:.1f}, {pts_in[kmax, 1]:.1f})"

print(f"[metropolis] checks OK! land={H.min():.2f}..{H.max():.2f} m, riv_max={riv_h.max():.2f} m, blocks={len(HOUSE_BLOCKS)}, river={len(Q_riv)} pts")

# ------------------------------------------------------------------ 10. Export .bin, .png, .json
OUT.mkdir(parents=True, exist_ok=True)
norm = np.clip((H - BASE) / RANGE, 0.0, 1.0)
(norm * 65535.0).round().astype('<u2').tofile(OUT / 'metropolis.bin')

prev = Image.fromarray((norm.astype(np.float32)), 'F').resize((650, 650), Image.BILINEAR)
Image.fromarray((np.clip(np.array(prev), 0.0, 1.0) * 65535.0).round().astype(np.uint16)).save(OUT / 'metropolis.png')

PLACES = [
    {'id': 'market_plaza', 'label': '🏛️ จัตุรัสกลาง & หอระฆังยักษ์ (+7 ม.)', 'x': 12.0, 'z': 158.0, 'yaw': math.pi + 0.29, 'y': 7.0},
    {'id': 'stampede_field', 'label': '⚔️ ทุ่งรับมอนสแตมบีด (+3 ม.)', 'x': -340.0, 'z': 146.0, 'yaw': math.pi / 2 + 0.62, 'y': float(sample_bilinear(H, -340.0, 146.0)[0])},
    {'id': 'west_wall', 'label': '💣 ป้อมปืนใหญ่กำแพงตะวันตก 25ม. (+31.5 ม.)', 'x': -204.6, 'z': 138.0, 'yaw': -math.pi / 2, 'y': 31.5},
    {'id': 'guild_quarter', 'label': '🍺 ย่านกิลด์นักผจญภัย (+7 ม.)', 'x': -108.0, 'z': 134.0, 'yaw': 0.0, 'y': 7.0},
    {'id': 'harbour', 'label': '⚓ ท่าเรือการค้า (+2.5 ม.)', 'x': -75.0, 'z': 217.5, 'yaw': 0.0, 'y': 2.5},
    {'id': 'grand_bridge', 'label': '🌉 สะพานหินหลวง (+7.8 ม.)', 'x': 21.0, 'z': 242.0, 'yaw': math.pi, 'y': 7.8},
    {'id': 'suburbs', 'label': '🌾 ชานเมืองฝั่งใต้ (วิวริมน้ำ)', 'x': -48.0, 'z': 302.0, 'yaw': math.pi - 0.18, 'y': float(sample_bilinear(H, -48.0, 302.0)[0])},
    {'id': 'artisan_ward', 'label': '🔨 ย่านช่างตีเหล็ก (+6.5 ม.)', 'x': 110.0, 'z': 132.0, 'yaw': -math.pi / 2, 'y': 6.5},
    {'id': 'terraced_alleys_low', 'label': '🏘️ ย่านบ้านลดหลั่นล่าง (+16 ม.)', 'x': -12.0, 'z': 54.0, 'yaw': math.pi, 'y': 16.0},
    {'id': 'arena', 'label': '🏟️ ลานประลองยุทธ์ (+16.5 ม.)', 'x': 135.0, 'z': 48.0, 'yaw': math.pi, 'y': 16.5},
    {'id': 'terraced_alleys_high', 'label': '🏘️ ย่านบ้านลดหลั่นบน (+26 ม.)', 'x': -12.0, 'z': -8.0, 'yaw': math.pi, 'y': 26.0},
    {'id': 'arcane_spire', 'label': '🔮 ย่านหอคอยเวทมนตร์ (+27 ม.)', 'x': -136.0, 'z': -6.0, 'yaw': math.pi * 0.75, 'y': 27.0},
    {'id': 'royal_library', 'label': '📚 หอสมุดหลวงและประตูชัย (+37 ม.)', 'x': 0.0, 'z': -80.0, 'yaw': math.pi, 'y': 37.0},
    {'id': 'noble_quarter', 'label': '🌳 ย่านขุนนางและสวนลอยฟ้า (+36.5 ม.)', 'x': -84.0, 'z': -82.0, 'yaw': math.pi * 0.85, 'y': 36.5},
    {'id': 'cathedral', 'label': '⛪ มหาวิหารหลวง (+38 ม.)', 'x': 100.0, 'z': -74.0, 'yaw': -math.pi * 0.85, 'y': 38.0},
    {'id': 'royal_castle', 'label': '🏰 ปราสาทหลวง (+%d / ยอด %d ม.)' % (CASTLE_Y, CASTLE_Y + 66), 'x': 0.0, 'z': -204.0, 'yaw': 0.0, 'y': CASTLE_Y},
]

for p in PLACES:                                            # (the places on the terraces: on their ground as it is now)
    if p['id'] in ('terraced_alleys_low', 'arena', 'terraced_alleys_high', 'arcane_spire'):
        p['y'] = round(float(sample_bilinear(H, p['x'], p['z'])[0]), 2)

riv_sparse = [
    [round(float(Q_riv[i, 0]), 2), round(float(Q_riv[i, 1]), 2), round(float(w_riv[i]), 2), round(float(dep_riv[i]), 2)]
    for i in range(0, len(Q_riv), 20)
]
if (len(Q_riv) - 1) % 20 != 0:
    riv_sparse.append([round(float(Q_riv[-1, 0]), 2), round(float(Q_riv[-1, 1]), 2), round(float(w_riv[-1]), 2), round(float(dep_riv[-1]), 2)])

plan = {
    'name': 'Liora Metropolis',
    'land': {
        'x0': X0, 'z0': Z0, 'cell': CELL, 'nx': NX, 'nz': NZ,
        'base': BASE, 'range': RANGE, 'play': PLAY,
    },
    'waterLevel': WATER_LEVEL,
    'river': riv_sparse,
    'terraces': [
        {'tier': 1, 'name': 'Outer Plain & Harbour', 'elev': [2.5, 4.5]},
        {'tier': 2, 'name': 'Lower City (Market / Guild / Artisan)', 'elev': [6.5, 7.5]},
        {'tier': 3, 'name': 'Mid Terraced City (Alleys / Arena / Arcane)', 'elev': [16.0, 27.0]},
        {'tier': 4, 'name': 'Upper Citadel (Library / Noble / Cathedral)', 'elev': [36.5, 38.0]},
        {'tier': 5, 'name': 'Royal Castle Crag', 'elev': [CASTLE_Y, CASTLE_Y]},
    ],
    'districts': DISTRICTS,
    'walls': {
        'outer': [list(v) for v in OUTER_WALL_VERTS],
        'inner': [list(v) for v in INNER_WALL_VERTS],
    },
    'gates': GATES,
    'bridges': [
        {'id': 'grand_bridge', 'x': 21.0, 'z0': 192.0, 'z1': 278.0, 'width': 10.0, 'y0': 6.5, 'y1': 4.0, 'crown': 7.8},
    ],                                                          # (the castle bridge: gone since the road up the crag's face, 10 Dec 2026)
    'roads': road_records + CASTLE['roads'],                    # (the castle road's tiers and bends: painted, on the maps; not carved)
    'houseBlocks': HOUSE_BLOCKS,
    'town': TOWN,
    'castle': {k: v for k, v in CASTLE.items() if k != 'roads'},
    'spawn': {'x': PLACES[0]['x'], 'z': PLACES[0]['z'], 'yaw': PLACES[0]['yaw'], 'y': PLACES[0]['y']},
    'places': PLACES,
}
(OUT / 'metropolis.json').write_text(json.dumps(plan, separators=(',', ':'), ensure_ascii=False))
print(f"[metropolis] wrote {OUT / 'metropolis.bin'} ({(OUT / 'metropolis.bin').stat().st_size // 1024} kB) and metropolis.json")

map_tool = Path(__file__).with_name('make-metropolis-map.py')
if map_tool.exists():
    runpy.run_path(str(map_tool), run_name='__main__')
