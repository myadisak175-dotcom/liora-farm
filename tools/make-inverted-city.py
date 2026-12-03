#!/usr/bin/env python3
"""
make-inverted-city.py  —  writes tools/cave-rooms/inverted.json and tools/cave-rooms/inverted-sky.json,
the dual 0° / 180° rooms of THE UPSIDE-DOWN ANCIENT CITY (นครโบราณกลับหัว), baked by tools/make-cave-room.py.

  python3 tools/make-inverted-city.py
  python3 tools/make-cave-room.py inverted
  python3 tools/make-cave-room.py inverted-sky

Both rooms live on the underground lattice (0.2, 0.0, 0.2) at cell = 0.4 m inside the same bounds
[-43.8, -18.0, -67.8, 44.2, 78.0, 68.2] and are exact rigid 3D 180° rotations of one another under:

  M(x, y, z) = (0.4 - x, 60.0 - y, z)      (det = +1: a true 180° rotation about the line x = 0.2, y = 30.0)

In `inverted` (นครโบราณกลับหัว · ชั้นล่าง):
  - City A (the Moon-Stone Lower Sanctuary, y = 6.2..13.4 m) stands upright over the glowing sapphire-silver
    Abyssal Moon-Sea (y = -12.9 m), while City B (the Astral Sky-Citadel) hangs upside-down from the ceiling
    vault (y = 46.6..53.8 m, its inverted spires and twin bell-towers reaching down to y = 33.8 m), framing
    the starry full-moon sky opening above the plaza.
In `inverted-sky` (นครโบราณกลับหัว · เมืองบนเพดาน):
  - After a 180° gravity flip in cave-upside-down.js, City B is now right-side up underfoot (y = 6.2..13.4 m)
    to walk and explore from end to end, while City A hangs upside-down on the ceiling overhead.
Between both cities at the fixed point (0.2, 30.0, -17.0) hangs the Great Astral Gyroscope Core (`atoms`).
Across the open chasms (z = +10 -> -8 and z = -26 -> -42), cave-upside-down.js lays live Doctor Strange /
Inception folding stone bridges whose segments hang tilted at 90° / 180° in mid-air and unfold into solid
walkable decks as Vivi approaches.
"""
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'cave-rooms')

XC = 0.2          # symmetry axis X (on the 0.2 underground lattice; 2*XC = 0.4)
YC = 30.0         # symmetry axis Y (on the 0.0 underground lattice; 2*YC = 60.0)
R1 = lambda v: round(float(v), 3)


def mx(x):
    return R1(2 * XC - x)


def my(y):
    return R1(2 * YC - y)


def flip_box(box):
    x0, y0, z0, x1, y1, z1 = box
    return [mx(x1), my(y1), R1(z0), mx(x0), my(y0), R1(z1)]


def invert_blocks_for_ceiling(pieces):
    """Turn upright stone blocks/pillars/roses of one city into ceiling-hung stone for the other."""
    out = []
    for p in pieces:
        if 'block' in p:
            b = p['block']
            out.append({'block': {
                'box': flip_box(b['box']),
                'built': True,
                'wall': True,
            }})
        elif 'pillar' in p:
            s = p['pillar']
            out.append({'pillar': {
                'at': [mx(s['at'][0]), R1(s['at'][1])],
                'r': s['r'],
                'from': my(s['to']),
                'to': my(s['from']),
                'built': True,
                'wall': True,
            }})
        elif 'rose' in p:
            s = p['rose']
            out.append({'rose': {
                'at': [mx(s['at'][0]), my(s['at'][1]), R1(s['at'][2])],
                'r': s['r'],
                'spokes': s.get('spokes', 8),
                'turn': (180 - s.get('turn', 0)) % 360,
                'thick': s.get('thick', 0.6),
                'fine': s.get('fine', 0.12),
                'seed': s.get('seed', 1),
                'built': True,
            }})
    return out


def stepped_spire_blocks(cx, cz, y_base, height, r0=2.0, tiers=4):
    """Clean monumental stepped pale-stone pinnacle/obelisk (solid from y_base, no internal air pockets)."""
    blocks = []
    dh = round((height / tiers) / 0.4) * 0.4
    for i in range(tiers):
        r = round((r0 * (1.0 - 0.21 * i)) / 0.4) * 0.4
        r = max(0.4, r)
        yb = R1(y_base + (i + 1) * dh)
        blocks.append({'block': {'box': [R1(cx - r), R1(y_base - 0.4), R1(cz - r), R1(cx + r), yb, R1(cz + r)], 'built': True, 'wall': True}})
    return blocks


def stepped_stair_silhouette_blocks(x0, x1, z_from, y_from, z_to, y_to, y_support, flights=6):
    """Solid stepped stone mass under a stair so when inverted onto the ceiling it reads as an upside-down grand stair with no air pockets."""
    blocks = []
    for i in range(flights):
        t0, t1 = i / flights, (i + 1) / flights
        za, zb = round((z_from + (z_to - z_from) * t0) / 0.4) * 0.4, round((z_from + (z_to - z_from) * t1) / 0.4) * 0.4
        z_lo, z_hi = min(za, zb), max(za, zb)
        ym = round(((y_from + (y_to - y_from) * (t0 + 0.5 / flights)) - 0.2) / 0.4) * 0.4 + 0.2
        blocks.append({'block': {'box': [R1(x0), R1(y_support), R1(z_lo), R1(x1), R1(ym - 0.4), R1(z_hi)], 'built': True, 'wall': True}})
    return blocks


def parapet_ring(x0, x1, z0, z1, y_deck, h=1.0, gap_north=None, gap_south=None, gap_west=None, gap_east=None):
    """1.0 m pale-stone safety parapets ('wall': True) around an island/plaza, leaving clean bridge/stair openings."""
    t = 0.8
    ya, yb = R1(y_deck - 0.4), R1(y_deck + h)
    out = []

    def segs(a, b, gap):
        if not gap:
            return [(a, b)]
        ga, gb = gap
        res = []
        if ga - a >= 0.8:
            res.append((a, ga))
        if b - gb >= 0.8:
            res.append((gb, b))
        return res

    for za, zb in segs(z0, z1, gap_west):
        out.append({'block': {'box': [R1(x0), ya, R1(za), R1(x0 + t), yb, R1(zb)], 'built': True, 'wall': True}})
    for za, zb in segs(z0, z1, gap_east):
        out.append({'block': {'box': [R1(x1 - t), ya, R1(za), R1(x1), yb, R1(zb)], 'built': True, 'wall': True}})
    for xa, xb in segs(x0, x1, gap_north):
        out.append({'block': {'box': [R1(xa), ya, R1(z0), R1(xb), yb, R1(z0 + t)], 'built': True, 'wall': True}})
    for xa, xb in segs(x0, x1, gap_south):
        out.append({'block': {'box': [R1(xa), ya, R1(z1 - t), R1(xb), yb, R1(z1)], 'built': True, 'wall': True}})
    return out


# ==============================================================================
# CITY A: LOWER MOON-STONE SANCTUARY (upright in `inverted`, ceiling in `inverted-sky`)
# ==============================================================================
def build_city_a():
    Y_FOUND = -15.4       # anchored deep below the -12.6 sea bed (inverts to +75.4, above the 72.6 vault roof!)
    stone_walkable = []   # ways, walkable arcades, maidens (only in upright `inverted`)
    stone_dual = []       # architectural blocks, piers, obelisks, rose windows (also inverted onto `inverted-sky`'s ceiling!)

    # 1. South Entry Balcony (z = 44.0..55.6, y = 11.0) & Undercroft below it (y = 6.2)
    # Side piers & back wall of Entry Balcony leaving a vaulted Undercroft (x = -10.0..10.4, y = 6.2..9.8, z = 44.0..53.2)
    stone_dual += [
        # Undercroft floor at y = 6.2
        {'block': {'box': [-14.0, Y_FOUND, 44.0, 14.4, 6.2, 56.0], 'built': True}},
        # West & East solid wings supporting balcony up to 11.0
        {'block': {'box': [-14.0, 6.2, 44.0, -10.0, 11.0, 56.0], 'built': True}},
        {'block': {'box': [10.4, 6.2, 44.0, 14.4, 11.0, 56.0], 'built': True}},
        # South back wall closing undercroft
        {'block': {'box': [-10.0, 6.2, 53.2, 10.4, 11.0, 56.0], 'built': True}},
        # Entry Balcony deck slab (y = 9.8..11.0, 3.6 m clear headroom in undercroft below!)
        {'block': {'box': [-14.0, 9.8, 44.0, 14.4, 11.0, 56.0], 'built': True}},
        # Grand South Entry Arch Portal on the balcony back (z = 55.2..57.6)
        {'block': {'box': [-14.0, 11.0, 55.6, -4.4, 23.0, 58.0], 'built': True, 'wall': True}},
        {'block': {'box': [4.8, 11.0, 55.6, 14.4, 23.0, 58.0], 'built': True, 'wall': True}},
        {'block': {'box': [-14.0, 19.8, 55.6, 14.4, 24.6, 58.0], 'built': True, 'wall': True}},
        {'block': {'box': [-4.4, 11.0, 56.4, 4.8, 19.8, 58.0], 'built': True, 'wall': True}},
    ]
    stone_dual += stepped_spire_blocks(-12.0, 54.0, 11.0, 11.2, r0=1.6, tiers=4)
    stone_dual += stepped_spire_blocks(12.4, 54.0, 11.0, 11.2, r0=1.6, tiers=4)
    # Balcony safety parapets (open at x = -4.0..4.4 on z = 44.0 for the Grand Stair!)
    stone_dual += parapet_ring(-14.0, 14.4, 44.0, 55.6, 11.0, h=1.0, gap_north=(-4.0, 4.4), gap_south=(-14.0, 14.4))

    # 2. Grand Stepped White Stair (z = 44.0 -> 34.4, y = 11.0 -> 6.2)
    stone_walkable.append({
        'way': {
            'path': [[0.2, 11.0, 44.4], [0.2, 6.2, 34.0]],
            'wide': 8.0, 'thick': 1.2, 'room': 16.0, 'built': True, 'steps': 0.16,
        }
    })
    # Stair cheek balustrades & stepped silhouette blocks (so ceiling version shows inverted grand stair!)
    stone_dual += [
        {'block': {'box': [-4.8, 5.8, 34.4, -3.8, 11.8, 39.6], 'built': True, 'wall': True}},
        {'block': {'box': [-4.8, 5.8, 39.6, -3.8, 12.2, 44.4], 'built': True, 'wall': True}},
        {'block': {'box': [4.2, 5.8, 34.4, 5.2, 11.8, 39.6], 'built': True, 'wall': True}},
        {'block': {'box': [4.2, 5.8, 39.6, 5.2, 12.2, 44.4], 'built': True, 'wall': True}},
        # Support piers under the stair
        {'block': {'box': [-4.8, Y_FOUND, 34.4, 5.2, 5.8, 44.0], 'built': True}},
    ]
    stair_ceiling_silhouette = stepped_stair_silhouette_blocks(-3.8, 4.2, 44.0, 11.0, 34.4, 6.2, y_support=5.8, flights=6)

    # 3. Main Moon-Mirror Plaza (z = 10.0..34.4, x = -14.0..14.4, y = 6.2) with Recessed Glowing Basin (z = 17.2..26.8, x = -4.4..4.8)
    stone_dual += [
        {'block': {'box': [-14.0, Y_FOUND, 10.0, 14.4, 6.2, 17.2], 'built': True}},   # North plaza around basin
        {'block': {'box': [-14.0, Y_FOUND, 26.8, 14.4, 6.2, 34.4], 'built': True}},   # South plaza around basin
        {'block': {'box': [-14.0, Y_FOUND, 17.2, -4.4, 6.2, 26.8], 'built': True}},   # West walk (9.6 m wide)
        {'block': {'box': [4.8, Y_FOUND, 17.2, 14.4, 6.2, 26.8], 'built': True}},     # East walk (9.6 m wide)
        {'block': {'box': [-4.4, Y_FOUND, 17.2, 4.8, 5.6, 26.8], 'built': True}},     # Recessed pool floor at y = 5.6
    ]
    # North chasm parapet on Main Plaza (z = 10.0), leaving 5.6 m central opening (-2.6..3.0) for Doctor Strange Folding Bridge #1!
    stone_dual += [
        {'block': {'box': [-14.0, 5.8, 10.0, -2.6, 7.2, 10.8], 'built': True, 'wall': True}},
        {'block': {'box': [3.0, 5.8, 10.0, 14.4, 7.2, 10.8], 'built': True, 'wall': True}},
    ]
    # Bridgehead pylons framing Folding Bridge #1
    stone_dual += stepped_spire_blocks(-4.0, 11.2, 6.2, 8.8, r0=1.2, tiers=3)
    stone_dual += stepped_spire_blocks(4.4, 11.2, 6.2, 8.8, r0=1.2, tiers=3)

    # 4. West & East Cloisters + Pointed Colonnades (x = -26.0..-14.0 & x = 14.4..26.4, z = 12.0..48.0, y = 6.2)
    stone_dual += [
        {'block': {'box': [-26.0, Y_FOUND, 12.0, -14.0, 6.2, 50.0], 'built': True}},
        {'block': {'box': [14.4, Y_FOUND, 12.0, 26.4, 6.2, 50.0], 'built': True}},
        # Connecting Undercroft portals from West & East Cloisters at z = 46.0..49.6 into Undercroft (x = -14.0..-10.0 & 10.4..14.4 opened)
    ]
    # Carve walk-through arcades between Main Plaza and West/East Cloisters (4 pointed bays each!)
    bays_cloister = [
        {'at': 15.2, 'wide': 3.6, 'sill': 6.2, 'spring': 10.6, 'arch': 'pointed'},
        {'at': 20.4, 'wide': 3.6, 'sill': 6.2, 'spring': 10.6, 'arch': 'pointed'},
        {'at': 25.6, 'wide': 3.6, 'sill': 6.2, 'spring': 10.6, 'arch': 'pointed'},
        {'at': 30.8, 'wide': 3.6, 'sill': 6.2, 'spring': 10.6, 'arch': 'pointed'},
    ]
    stone_walkable += [
        {'arcade': {'box': [-15.6, 5.8, 12.0, -14.0, 15.4, 34.0], 'along': 'z', 'built': True, 'bays': bays_cloister}},
        {'arcade': {'box': [14.4, 5.8, 12.0, 16.0, 15.4, 34.0], 'along': 'z', 'built': True, 'bays': bays_cloister}},
    ]
    # Dual pier-and-lintel blocks matching the colonnade silhouette when inverted on the ceiling of `inverted-sky`!
    colonnade_ceiling_silhouette = [
        {'block': {'box': [-15.6, 12.6, 12.0, -14.0, 15.4, 34.0], 'built': True}},
        {'block': {'box': [14.4, 12.6, 12.0, 16.0, 15.4, 34.0], 'built': True}},
    ]
    for pz in (12.6, 17.8, 23.0, 28.2, 33.4):
        colonnade_ceiling_silhouette += [
            {'block': {'box': [-15.6, 6.2, R1(pz - 0.6), -14.0, 12.6, R1(pz + 0.6)], 'built': True}},
            {'block': {'box': [14.4, 6.2, R1(pz - 0.6), 16.0, 12.6, R1(pz + 0.6)], 'built': True}},
        ]

    # West Cloister Parapets & Secret Moon-Maiden Shrine (at [-20.8, 16.8], floor 6.2)
    stone_dual += parapet_ring(-26.0, -14.0, 12.0, 50.0, 6.2, h=1.0, gap_east=(12.8, 43.6))
    stone_walkable.append({'maiden': {'at': [-20.8, 16.8], 'floor': 6.2, 'high': 13.0, 'turn': 90, 'seed': 11, 'fine': 0.16}})
    # Open passage into Undercroft from West & East Cloisters around z = 40.0 (north of the 44.0 balcony wing!)
    stone_dual += [
        {'block': {'box': [-14.0, Y_FOUND, 34.4, -4.8, 6.2, 44.0], 'built': True}},
        {'block': {'box': [5.2, Y_FOUND, 34.4, 14.4, 6.2, 44.0], 'built': True}},
    ]

    # East Cloister High Overlook Terrace (x = 18.8..26.4, z = 12.0..28.8, y = 13.4) + Stepped Stair up from z = 44.0 -> 28.8
    stone_dual += [
        {'block': {'box': [18.8, 6.2, 12.0, 26.4, 13.4, 28.8], 'built': True}},
        {'block': {'box': [20.4, 6.2, 28.8, 25.2, 8.6, 36.4], 'built': True}},
    ]
    stone_walkable.append({
        'way': {
            'path': [[22.8, 6.2, 43.6], [22.8, 13.4, 28.4]],
            'wide': 4.0, 'thick': 1.0, 'room': 14.0, 'built': True, 'steps': 0.16,
        }
    })
    stone_dual += parapet_ring(14.4, 26.4, 12.0, 50.0, 6.2, h=1.0, gap_west=(12.8, 43.6))
    stone_dual += parapet_ring(18.8, 26.4, 12.0, 28.8, 13.4, h=1.0, gap_south=(20.4, 25.2))
    stair_ceiling_silhouette += stepped_stair_silhouette_blocks(20.8, 24.8, 43.2, 6.2, 28.8, 13.4, y_support=6.2, flights=5)

    # 5. Central Inversion Sanctuary Island (z = -26.0..-8.0, x = -11.6..12.0, y = 6.2)
    stone_dual += [
        {'block': {'box': [-11.6, Y_FOUND, -26.0, 12.0, 6.2, -8.0], 'built': True}},
    ]
    stone_dual += parapet_ring(
        -11.6, 12.0, -26.0, -8.0, 6.2, h=1.0,
        gap_south=(-2.6, 3.0),   # Folding Bridge #1 from Main Plaza (z = +10 -> -8)
        gap_north=(-2.6, 3.0),   # Folding Bridge #2 to North Bastion (z = -26 -> -42)
    )
    for cx, cz in ((-9.6, -24.0), (10.0, -24.0), (-9.6, -10.0), (10.0, -10.0)):
        stone_dual += stepped_spire_blocks(cx, cz, 6.2, 9.6, r0=1.2, tiers=4)

    # 6. North Rose-Window Bastion (z = -57.6..-42.0, x = -14.8..15.2, y = 9.4)
    stone_dual += [
        {'block': {'box': [-14.8, Y_FOUND, -57.6, 15.2, 9.4, -42.0], 'built': True}},
    ]
    stone_dual += parapet_ring(-14.8, 15.2, -57.6, -42.0, 9.4, h=1.0, gap_south=(-2.6, 3.0), gap_north=(-14.8, 15.2))
    # Towering North Gothic Front with Rose Window (at z = -58.0, y = 21.0)
    stone_walkable.append({
        'arcade': {
            'box': [-15.6, 9.0, -60.0, 16.0, 30.2, -56.8], 'along': 'x', 'built': True,
            'bays': [
                {'at': 0.2, 'wide': 5.6, 'sill': 9.4, 'spring': 15.0, 'arch': 'pointed', 'deep': [-58.0, -56.4]},
                {'at': 0.2, 'wide': 9.2, 'spring': 21.8, 'arch': 'circle'},
                {'at': -9.6, 'wide': 3.6, 'sill': 10.2, 'spring': 16.6, 'arch': 'pointed', 'deep': [-58.0, -56.4]},
                {'at': 10.0, 'wide': 3.6, 'sill': 10.2, 'spring': 16.6, 'arch': 'pointed', 'deep': [-58.0, -56.4]},
            ],
        }
    })
    north_front_dual = [
        {'block': {'box': [-15.6, 9.4, -60.0, -4.8, 29.8, -56.8], 'built': True}},
        {'block': {'box': [5.2, 9.4, -60.0, 16.0, 29.8, -56.8], 'built': True}},
        {'block': {'box': [-4.8, 9.4, -60.0, 5.2, 16.6, -56.8], 'built': True}},
        {'block': {'box': [-4.8, 26.6, -60.0, 5.2, 30.2, -56.8], 'built': True}},
        {'rose': {'at': [0.2, 21.8, -58.4], 'r': 4.6, 'spokes': 10, 'turn': 90, 'thick': 0.6, 'fine': 0.12, 'seed': 3, 'built': True}},
    ]
    stone_dual += stepped_spire_blocks(-13.2, -56.8, 29.8, 7.2, r0=1.2, tiers=3)
    stone_dual += stepped_spire_blocks(13.6, -56.8, 29.8, 7.2, r0=1.2, tiers=3)

    # Upright room gets stone_dual + stone_walkable + the rose; Ceiling version gets stone_dual + stair_ceiling_silhouette + colonnade_ceiling_silhouette + north_front_dual
    upright_stone = stone_dual + stone_walkable + [north_front_dual[-1]]
    ceiling_source = stone_dual + stair_ceiling_silhouette + colonnade_ceiling_silhouette + north_front_dual
    return upright_stone, ceiling_source


# ==============================================================================
# CITY B: ASTRAL SKY-CITADEL (ceiling in `inverted`, upright in `inverted-sky`)
# ==============================================================================
def build_city_b():
    Y_FOUND = -15.4
    stone_walkable = []
    stone_dual = []

    # 1. Central Astral Arrival Spire-Island (z = -26.0..-8.0, x = -12.4..12.8, y = 7.8 -> ceiling y = 52.2 in `inverted`!)
    stone_dual += [
        {'block': {'box': [-12.4, Y_FOUND, -26.0, 12.8, 7.8, -8.0], 'built': True}},
    ]
    stone_dual += parapet_ring(
        -12.4, 12.8, -26.0, -8.0, 7.8, h=1.0,
        gap_south=(-2.6, 3.0),   # Sky Folding Bridge #1 (z = -8 -> +10)
        gap_north=(-2.6, 3.0),   # Sky Folding Bridge #2 (z = -26 -> -42)
    )
    # 4 Dramatic 14.4 m Spires at the corners (in `inverted` they hang straight DOWN from y = 52.2 to y = 37.8 around the Astral Core!)
    for cx, cz in ((-10.4, -24.0), (10.8, -24.0), (-10.4, -10.0), (10.8, -10.0)):
        stone_dual += stepped_spire_blocks(cx, cz, 7.8, 14.4, r0=1.6, tiers=4)

    # 2. Twin Bell-Towers Court & Sky-Mirror Basin (z = 10.0..42.8, x = -21.2..21.6, y = 7.8)
    #Notice x = -12.4..12.8 at z = 10.0..34.4 is at y = 7.8 (so in `inverted`, ceiling is at y = 52.2;
    # wait — let's keep a clean open Moon-Skylight Aperture at x = -8.4..8.8, z = 44.0..56.0 or over the Moon shaft!)
    stone_dual += [
        {'block': {'box': [-21.2, Y_FOUND, 10.0, 21.6, 7.8, 17.2], 'built': True}},
        {'block': {'box': [-21.2, Y_FOUND, 26.8, 21.6, 7.8, 42.8], 'built': True}},
        {'block': {'box': [-21.2, Y_FOUND, 17.2, -4.4, 7.8, 26.8], 'built': True}},
        {'block': {'box': [4.8, Y_FOUND, 17.2, 21.6, 7.8, 26.8], 'built': True}},
        {'block': {'box': [-4.4, Y_FOUND, 17.2, 4.8, 7.2, 26.8], 'built': True}},     # Sky-Mirror Basin floor at y = 7.2
    ]
    stone_dual += parapet_ring(
        -21.2, 21.6, 10.0, 42.8, 7.8, h=1.0,
        gap_north=(-2.6, 3.0),   # Sky Folding Bridge #1 from Arrival Island
    )

    # Twin Hanging Bell-Towers (West x = -20.4..-12.4, East x = 12.8..20.8, z = 14.8..29.2, rising 18.4 m to y = 26.2!)
    # In `inverted`, M maps 7.8..26.2 -> 52.2..33.8: Twin 18.4 m Gothic Bell-Towers hanging down either side of the plaza!
    # West Bell-Tower houses the walkable Astral Scriptorium (x = -18.8..-14.0, z = 16.4..27.6, y = 7.8)
    west_tower_arcades = [
        {'arcade': {'box': [-14.0, 7.4, 14.8, -12.4, 20.6, 29.2], 'along': 'z', 'built': True, 'bays': [
            {'at': 18.8, 'wide': 3.6, 'sill': 7.8, 'spring': 12.2, 'arch': 'pointed'},
            {'at': 25.2, 'wide': 3.6, 'sill': 7.8, 'spring': 12.2, 'arch': 'pointed'},
        ]}},
        {'arcade': {'box': [12.8, 7.4, 14.8, 14.4, 20.6, 29.2], 'along': 'z', 'built': True, 'bays': [
            {'at': 18.8, 'wide': 3.6, 'sill': 7.8, 'spring': 12.2, 'arch': 'pointed'},
            {'at': 25.2, 'wide': 3.6, 'sill': 7.8, 'spring': 12.2, 'arch': 'pointed'},
        ]}},
    ]
    stone_walkable += west_tower_arcades
    # Outer walls, corner piers, & belfry crowns of Twin Bell-Towers (shared dual!)
    stone_dual += [
        # West Tower outer & end walls + high belfry cap (leaving 7.8..18.2 open inside!)
        {'block': {'box': [-20.4, 7.8, 14.8, -18.8, 20.6, 29.2], 'built': True, 'wall': True}},
        {'block': {'box': [-20.4, 7.8, 14.8, -12.4, 20.6, 16.4], 'built': True, 'wall': True}},
        {'block': {'box': [-20.4, 7.8, 27.6, -12.4, 20.6, 29.2], 'built': True, 'wall': True}},
        {'block': {'box': [-20.4, 18.2, 14.8, -12.4, 21.4, 29.2], 'built': True, 'wall': True}},
        # East Tower outer & end walls + high belfry cap
        {'block': {'box': [19.2, 7.8, 14.8, 20.8, 20.6, 29.2], 'built': True, 'wall': True}},
        {'block': {'box': [12.8, 7.8, 14.8, 20.8, 20.6, 16.4], 'built': True, 'wall': True}},
        {'block': {'box': [12.8, 7.8, 27.6, 20.8, 20.6, 29.2], 'built': True, 'wall': True}},
        {'block': {'box': [12.8, 18.2, 14.8, 20.8, 21.4, 29.2], 'built': True, 'wall': True}},
    ]
    stone_dual += stepped_spire_blocks(-16.4, 22.0, 21.4, 6.4, r0=2.4, tiers=4)
    stone_dual += stepped_spire_blocks(16.8, 22.0, 21.4, 6.4, r0=2.4, tiers=4)

    tower_ceiling_piers = [
        {'block': {'box': [-14.0, 14.2, 14.8, -12.4, 20.6, 29.2], 'built': True}},
        {'block': {'box': [-14.0, 7.8, 21.2, -12.4, 14.2, 22.8], 'built': True}},
        {'block': {'box': [12.8, 14.2, 14.8, 14.4, 20.6, 29.2], 'built': True}},
        {'block': {'box': [12.8, 7.8, 21.2, 14.4, 14.2, 22.8], 'built': True}},
    ]

    # High Sky-Overlook Terrace at south end of City B (z = 36.8..42.4, x = -10.8..11.2, y = 12.6)
    # Reached up a central stepped stair from z = 28.4 -> 36.8 (y = 7.8 -> 12.6, 4.8 m rise over 8.4 m!)
    stone_dual += [
        {'block': {'box': [-10.8, 7.8, 36.8, 11.2, 12.6, 42.4], 'built': True}},
        {'block': {'box': [-3.6, 7.8, 28.8, 4.0, 10.2, 36.8], 'built': True}},
    ]
    stone_walkable.append({
        'way': {
            'path': [[0.2, 7.8, 28.4], [0.2, 12.6, 37.2]],
            'wide': 6.4, 'thick': 1.0, 'room': 14.0, 'built': True, 'steps': 0.16,
        }
    })
    stone_dual += parapet_ring(-10.8, 11.2, 36.8, 42.4, 12.6, h=1.0, gap_north=(-3.2, 3.6))
    stone_dual += stepped_spire_blocks(-9.2, 40.8, 12.6, 8.8, r0=1.2, tiers=3)
    stone_dual += stepped_spire_blocks(9.6, 40.8, 12.6, 8.8, r0=1.2, tiers=3)

    # 3. North Astral Crown Sanctum (มหาวิหารมงกุฎดารา, z = -58.0..-42.0, x = -15.6..16.0, y = 11.0 -> ceiling y = 49.0 in `inverted`!)
    stone_dual += [
        {'block': {'box': [-15.6, Y_FOUND, -58.0, 16.0, 11.0, -42.0], 'built': True}},
    ]
    stone_dual += parapet_ring(-15.6, 16.0, -58.0, -42.0, 11.0, h=1.0, gap_south=(-2.6, 3.0), gap_north=(-15.6, 16.0))
    # Two 14.0 m Moon Maidens flanking the Crown Astral Seal (only in upright `inverted-sky`; on `inverted` ceiling, stepped crown spires!)
    stone_walkable += [
        {'maiden': {'at': [-9.6, -50.0], 'floor': 11.0, 'high': 14.0, 'turn': 0, 'seed': 21, 'fine': 0.16}},
        {'maiden': {'at': [10.0, -50.0], 'floor': 11.0, 'high': 14.0, 'turn': 180, 'seed': 22, 'fine': 0.16}},
    ]
    crown_ceiling_statue_spires = (
        stepped_spire_blocks(-9.6, -50.0, 11.0, 13.6, r0=1.6, tiers=4)
        + stepped_spire_blocks(10.0, -50.0, 11.0, 13.6, r0=1.6, tiers=4)
    )
    # Crown Sanctum North Rose Arch (z = -58.4, y = 22.6)
    stone_walkable.append({
        'arcade': {
            'box': [-15.6, 10.6, -60.0, 16.0, 30.2, -56.8], 'along': 'x', 'built': True,
            'bays': [
                {'at': 0.2, 'wide': 8.8, 'spring': 22.6, 'arch': 'circle'},
                {'at': -10.0, 'wide': 3.2, 'sill': 11.8, 'spring': 18.2, 'arch': 'pointed', 'deep': [-58.0, -56.4]},
                {'at': 10.4, 'wide': 3.2, 'sill': 11.8, 'spring': 18.2, 'arch': 'pointed', 'deep': [-58.0, -56.4]},
            ],
        }
    })
    crown_front_dual = [
        {'block': {'box': [-15.6, 11.0, -60.0, -4.4, 29.8, -56.8], 'built': True}},
        {'block': {'box': [4.8, 11.0, -60.0, 16.0, 29.8, -56.8], 'built': True}},
        {'block': {'box': [-4.4, 11.0, -60.0, 4.8, 18.0, -56.8], 'built': True}},
        {'block': {'box': [-4.4, 27.2, -60.0, 4.8, 30.2, -56.8], 'built': True}},
        {'rose': {'at': [0.2, 22.6, -58.4], 'r': 4.4, 'spokes': 12, 'turn': 90, 'thick': 0.6, 'fine': 0.12, 'seed': 7, 'built': True}},
    ]
    stone_dual += stepped_spire_blocks(-13.6, -44.0, 11.0, 12.8, r0=1.6, tiers=4)
    stone_dual += stepped_spire_blocks(14.0, -44.0, 11.0, 12.8, r0=1.6, tiers=4)

    upright_stone = stone_dual + stone_walkable + [crown_front_dual[-1]]
    ceiling_source = stone_dual + tower_ceiling_piers + crown_ceiling_statue_spires + crown_front_dual
    return upright_stone, ceiling_source


def shared_look():
    return {
        'fog': '#0b182e',
        'fogDensity': 0.0082,
        'rim': '#74b9ff',
        'rock': [0.50, 0.60, 0.76],
        'floor': [0.54, 0.64, 0.80],
        'built': [0.76, 0.82, 0.93],
        'rockTile': [26, 14],
    }


def make_room_inverted(city_a_up, city_b_ceil_src):
    ceil_stone = invert_blocks_for_ceiling(city_b_ceil_src)
    return {
        'title': 'นครโบราณกลับหัว',
        'about': (
            'THE UPSIDE-DOWN ANCIENT CITY (นครโบราณกลับหัว, 3 Dec 2026: "สร้างแมพเมืองโบราณแบบ upside down ให้สำรวจได้ไหม '
            'ฟิลลิ่ง โลก doctor strange ไม่ก็ Inception"; asked, she chose pale white ancient stone against silver-sapphire '
            'moonlight, standalone dungeon room first, with both Doctor Strange folding stone bridges and 180° gravity-flip '
            'seals to walk the upside-down ceiling city for real). Lower Moon-Stone Sanctuary (y = 6.2..13.4 m) over the '
            'glowing Abyssal Moon-Sea (y = -12.9 m), with the Astral Sky-Citadel hanging inverted from the ceiling vault '
            '(y = 52.2 down to 33.8 m) and the Great Astral Gyroscope Core spinning between them at (0.2, 30.0, -17.0). '
            'Generated by tools/make-inverted-city.py; paired with inverted-sky.json under M(x,y,z) = (0.4-x, 60-y, z).'
        ),
        'cell': 0.4,
        'bounds': [-43.8, -18.0, -67.8, 44.2, 78.0, 68.2],
        'rough': 0.35,
        'seed': 91,
        'folds': {'deep': 2.0, 'wide': 20.0},
        'air_cell': 2.0,
        'land': 'flat',
        'ground': 'bare',
        'blocks': 'moon',
        'water': 'glow',
        'grass': 'none',
        'smooth': True,
        'ambient': [0.11, 0.16, 0.25],
        'look': shared_look(),
        'haze': {
            'patches': 8, 'size': [6, 12], 'low': 2, 'high': 34, 'rise': 1.25, 'thick': 0.45, 'colour': '#9bc4ec',
            'at': [
                [0.2, -7.0, 0.0, 12.0, 0.5],
                [-22.0, 18.0, -18.0, 9.5, 0.8],
                [22.4, 18.0, -18.0, 9.5, 0.8],
                [0.2, 36.0, -34.0, 10.0, 0.7],
            ],
        },
        'shafts': [
            {'to': [0.2, 6.05, 22.0], 'wide': 6.8, 'long': 64.0, 'power': 0.9},
            {'to': [-7.6, 6.2, 26.0], 'wide': 3.2, 'long': 62.0, 'power': 0.5},
            {'to': [8.0, 6.2, 18.0], 'wide': 3.2, 'long': 62.0, 'power': 0.5},
            {'to': [0.2, 6.2, -17.0], 'wide': 5.4, 'long': 56.0, 'power': 0.75},
        ],
        'air': [
            {'hall': {'at': [0.2, 0.0], 'r': [36.8, 59.6], 'floor': -12.6, 'roof': 72.6, 'walls': 76.0, 'land': 'flat', 'ground': 'bare'}},
            # Starry Moon-Skylight over the central chasm gap (z = 1.0, clear between z=-8 and z=+10 ceiling islands!)
            {'shaft': {'at': [0.2, 1.0], 'r': 8.2, 'floor': 38.0, 'roof': 75.6, 'wander': 0.25, 'sky': True, 'moon': 5.2}},
            # Second Starry Astral Opening over the north chasm gap (z = -34.0, clear between z=-42 and z=-26 ceiling islands!)
            {'shaft': {'at': [0.2, -34.0], 'r': 7.2, 'floor': 38.0, 'roof': 75.6, 'wander': 0.25, 'sky': True}},
        ],
        'terrain': [
            {'hollow': {'at': [0.2, -2.0], 'r': [29.0, 48.0], 'deep': 1.3, 'floor': -12.6}},
        ],
        'waterways': [
            {'pool': {'at': [0.2, 1.0], 'level': -12.9}},
            {'pool': {'at': [0.2, 22.0], 'level': 6.05}},
        ],
        'stone': city_a_up + ceil_stone,
        'glyphs': [
            # Gravity-Flip Seal #1 on Central Inversion Island
            {'at': [0.2, 6.24, -17.0], 'r': 6.2, 'colour': [0.48, 0.84, 1.0], 'spin': 0.55, 'runes': 28, 'seed': 14, 'power': 1.15},
            # Gravity-Flip Seal #2 on North Rose-Window Bastion
            {'at': [0.2, 9.44, -49.6], 'r': 5.4, 'colour': [0.62, 0.88, 1.0], 'spin': -0.5, 'runes': 24, 'seed': 19, 'power': 1.1},
            # Secret Undercroft Astral Seal
            {'at': [0.2, 6.24, 48.8], 'r': 3.6, 'colour': [0.40, 0.78, 1.0], 'spin': 0.35, 'runes': 18, 'seed': 5, 'power': 0.9},
        ],
        'runes': [
            # Upright piers & North Gothic Front
            {'at': [-4.8, 11.0, 55.55], 'turn': -90, 'high': 11.0, 'wide': 0.65, 'colour': [0.52, 0.86, 1.0], 'seed': 1, 'power': 1.0, 'rise': 0.45},
            {'at': [5.2, 11.0, 55.55], 'turn': -90, 'high': 11.0, 'wide': 0.65, 'colour': [0.52, 0.86, 1.0], 'seed': 2, 'power': 1.0, 'rise': 0.45},
            {'at': [-7.2, 9.4, -56.75], 'turn': 90, 'high': 16.0, 'wide': 0.75, 'colour': [0.58, 0.88, 1.0], 'seed': 3, 'power': 1.1, 'rise': 0.5},
            {'at': [7.6, 9.4, -56.75], 'turn': 90, 'high': 16.0, 'wide': 0.75, 'colour': [0.58, 0.88, 1.0], 'seed': 4, 'power': 1.1, 'rise': 0.5},
            # Upside-down Hanging Bell-Towers overhead (light streaming toward the ceiling!)
            {'at': [-12.35, 34.0, 22.0], 'turn': 0, 'high': 17.5, 'wide': 0.8, 'colour': [0.52, 0.86, 1.0], 'seed': 5, 'power': 1.15, 'rise': -0.5},
            {'at': [12.75, 34.0, 22.0], 'turn': 180, 'high': 17.5, 'wide': 0.8, 'colour': [0.52, 0.86, 1.0], 'seed': 6, 'power': 1.15, 'rise': -0.5},
        ],
        'atoms': [
            # THE GREAT ASTRAL GYROSCOPE CORE between the two cities (exact fixed point of 180° flip!)
            {'at': [0.2, 30.0, -17.0], 'r': 2.3, 'ring': 7.4, 'rings': 4, 'turn': 2.6, 'colour': [0.56, 0.86, 1.0], 'spin': 0.8, 'seed': 31, 'power': 1.25},
            # Hanging Crown Orb at the inverted North Crown Sanctum overhead
            {'at': [0.2, 43.4, -50.0], 'r': 1.1, 'ring': 3.2, 'rings': 3, 'turn': -3.4, 'colour': [0.68, 0.90, 1.0], 'spin': 1.0, 'seed': 32, 'power': 1.1},
        ],
        'lights': [
            {'sky': {'from': [0.18, 0.92, 0.34], 'colour': [0.76, 0.88, 1.0], 'power': 0.90, 'reach': 28, 'shade': 0.78}},
            {'sky': {'from': [-0.25, -0.85, -0.35], 'colour': [0.42, 0.68, 0.96], 'power': 0.52, 'reach': 16, 'shade': 0.5}},
            # Astral Core & Gravity Seals
            {'lamp': {'at': [0.2, 30.0, -17.0], 'colour': [0.62, 0.88, 1.0], 'reach': 30, 'power': 1.8, 'orb': False}},
            {'lamp': {'at': [0.2, 8.2, -17.0], 'colour': [0.52, 0.85, 1.0], 'reach': 16, 'power': 1.35, 'orb': False}},
            {'lamp': {'at': [0.2, 11.4, -49.6], 'colour': [0.60, 0.88, 1.0], 'reach': 15, 'power': 1.25, 'orb': False}},
            # North Rose Window backlight & inverted ceiling rose backlight
            {'lamp': {'at': [0.2, 21.8, -59.2], 'colour': [0.75, 0.92, 1.0], 'reach': 16, 'power': 2.2}},
            {'lamp': {'at': [0.2, 37.4, -59.2], 'colour': [0.70, 0.90, 1.0], 'reach': 18, 'power': 2.0}},
            # Moon-Mirror Pool, Maiden Crescent, Undercroft & Hanging Towers
            {'lamp': {'at': [0.2, 7.6, 22.0], 'colour': [0.58, 0.88, 1.0], 'reach': 15, 'power': 1.1, 'orb': False}},
            {'lamp': {'at': [-20.4, 18.9, 17.3], 'colour': [0.80, 0.94, 1.0], 'reach': 12, 'power': 1.6, 'orb': 2.2}},
            {'lamp': {'at': [0.2, 7.8, 48.8], 'colour': [0.46, 0.82, 1.0], 'reach': 10, 'power': 1.2, 'orb': False}},
            {'lamp': {'at': [-4.4, 7.6, 51.6], 'colour': [0.46, 0.78, 1.0], 'reach': 9, 'power': 0.7, 'fire': 1.3}},
            {'lamp': {'at': [4.8, 7.6, 51.6], 'colour': [0.46, 0.78, 1.0], 'reach': 9, 'power': 0.7, 'fire': 1.3}},
            # Illumination on the upside-down ceiling city so every hanging spire & arch gleams in silver-sapphire light!
            {'lamp': {'at': [0.2, 44.0, 22.0], 'colour': [0.62, 0.86, 1.0], 'reach': 26, 'power': 1.45, 'orb': False}},
            {'lamp': {'at': [-16.4, 38.0, 22.0], 'colour': [0.56, 0.84, 1.0], 'reach': 18, 'power': 1.2, 'orb': False}},
            {'lamp': {'at': [16.8, 38.0, 22.0], 'colour': [0.56, 0.84, 1.0], 'reach': 18, 'power': 1.2, 'orb': False}},
            {'lamp': {'at': [0.2, 43.4, -50.0], 'colour': [0.68, 0.90, 1.0], 'reach': 22, 'power': 1.5, 'orb': False}},
        ],
        'spawn': {'x': 0.2, 'y': 11.0, 'z': 50.8, 'yaw': round(math.pi, 4)},
        'places': [
            {'name': 'ระเบียงจันทราแรกพบ', 'icon': '🌙', 'x': 0.2, 'y': 11.0, 'z': 50.8, 'heading': round(math.pi, 4)},
            {'name': 'ลานสระเงาจันทร์', 'icon': '💧', 'x': 0.2, 'y': 6.2, 'z': 30.8, 'heading': round(math.pi, 4)},
            {'name': 'หัวสะพานพับมิติ', 'icon': '🌉', 'x': 0.2, 'y': 6.2, 'z': 12.8, 'heading': round(math.pi, 4)},
            {'name': 'วงเวทสลับแรงโน้มถ่วง · กลางหุบเหว', 'icon': '🌀', 'x': 0.2, 'y': 6.2, 'z': -12.8, 'heading': round(math.pi, 4)},
            {'name': 'วิหารหน้าต่างกุหลาบเหนือ', 'icon': '🏛️', 'x': 0.2, 'y': 9.4, 'z': -45.2, 'heading': round(math.pi, 4)},
            {'name': 'โถงลับเทพีจันทรา', 'icon': '🗽', 'x': -20.8, 'y': 6.2, 'z': 24.4, 'heading': round(math.pi, 4)},
            {'name': 'ห้องลับใต้ระเบียง', 'icon': '🔥', 'x': 0.2, 'y': 6.2, 'z': 48.8, 'heading': 0},
            {'name': 'ระเบียงสูงชมเมืองกลับหัว', 'icon': '👀', 'x': 22.4, 'y': 13.4, 'z': 20.4, 'heading': round(-math.pi / 2, 4)},
        ],
    }


def make_room_inverted_sky(city_b_up, city_a_ceil_src):
    ceil_stone = invert_blocks_for_ceiling(city_a_ceil_src)
    return {
        'title': 'นครโบราณกลับหัว · เมืองบนเพดาน',
        'about': (
            'THE UPSIDE-DOWN ANCIENT CITY AFTER A 180° GRAVITY FLIP (นครโบราณกลับหัว · เมืองบนเพดาน): the exact 180° '
            'counterpart M(x,y,z) = (0.4-x, 60-y, z) of inverted.json. City B (the Astral Sky-Citadel: Arrival Spire-Island, '
            'Twin Bell-Towers, Astral Scriptorium, High Sky-Overlook, and the North Astral Crown Sanctum with two Moon Maidens) '
            'now stands upright underfoot (y = 7.8..12.6 m), while City A hangs upside-down from the ceiling vault overhead '
            '(y = 46.6..53.8 m). Generated by tools/make-inverted-city.py.'
        ),
        'cell': 0.4,
        'bounds': [-43.8, -18.0, -67.8, 44.2, 78.0, 68.2],
        'rough': 0.35,
        'seed': 92,
        'folds': {'deep': 2.0, 'wide': 20.0},
        'air_cell': 2.0,
        'land': 'flat',
        'ground': 'bare',
        'blocks': 'moon',
        'water': 'glow',
        'grass': 'none',
        'smooth': True,
        'ambient': [0.11, 0.16, 0.25],
        'look': shared_look(),
        'haze': {
            'patches': 8, 'size': [6, 12], 'low': 2, 'high': 34, 'rise': 1.25, 'thick': 0.45, 'colour': '#9bc4ec',
            'at': [
                [0.2, -7.0, 0.0, 12.0, 0.5],
                [-22.0, 18.0, -18.0, 9.5, 0.8],
                [22.4, 18.0, -18.0, 9.5, 0.8],
                [0.2, 36.0, 22.0, 10.0, 0.7],
            ],
        },
        'shafts': [
            {'to': [0.2, 7.65, 22.0], 'wide': 6.4, 'long': 60.0, 'power': 0.85},
            {'to': [0.2, 7.8, -17.0], 'wide': 5.8, 'long': 58.0, 'power': 0.8},
            {'to': [0.2, 11.0, -50.0], 'wide': 5.2, 'long': 54.0, 'power': 0.85},
        ],
        'air': [
            {'hall': {'at': [0.2, 0.0], 'r': [36.8, 59.6], 'floor': -12.6, 'roof': 72.6, 'walls': 76.0, 'land': 'flat', 'ground': 'bare'}},
            # Starry Moon-Skylight over the chasm gap (z = 1.0, clear of City A's ceiling islands!)
            {'shaft': {'at': [0.2, 1.0], 'r': 8.2, 'floor': 38.0, 'roof': 75.6, 'wander': 0.25, 'sky': True, 'moon': 5.2}},
            {'shaft': {'at': [0.2, -34.0], 'r': 7.2, 'floor': 38.0, 'roof': 75.6, 'wander': 0.25, 'sky': True}},
        ],
        'terrain': [
            {'hollow': {'at': [0.2, -2.0], 'r': [29.0, 48.0], 'deep': 1.3, 'floor': -12.6}},
        ],
        'waterways': [
            {'pool': {'at': [0.2, 1.0], 'level': -12.9}},
            {'pool': {'at': [0.2, 22.0], 'level': 7.65}},
        ],
        'stone': city_b_up + ceil_stone,
        'glyphs': [
            # Ceiling Gravity-Flip Seal #1 on Astral Arrival Spire-Island
            {'at': [0.2, 7.84, -17.0], 'r': 6.2, 'colour': [0.48, 0.84, 1.0], 'spin': -0.55, 'runes': 28, 'seed': 24, 'power': 1.15},
            # Crown Astral Seal + Moon Maiden Crescent Beams -> Crown Orb!
            {
                'at': [0.2, 11.04, -50.0], 'r': 6.4, 'colour': [0.64, 0.90, 1.0], 'spin': 0.65, 'runes': 32, 'seed': 29, 'power': 1.25,
                'orb': [0.2, 16.6, -50.0],
                'beams': [[-9.1, 24.65, -50.0], [9.5, 24.65, -50.0]],
            },
            # Secret West Bell-Tower Scriptorium Seal
            {'at': [-16.4, 7.84, 22.0], 'r': 3.2, 'colour': [0.50, 0.86, 1.0], 'spin': 0.45, 'runes': 18, 'seed': 8, 'power': 0.95},
        ],
        'runes': [
            {'at': [-12.35, 8.2, 22.0], 'turn': 0, 'high': 17.5, 'wide': 0.8, 'colour': [0.52, 0.86, 1.0], 'seed': 5, 'power': 1.15, 'rise': 0.5},
            {'at': [12.75, 8.2, 22.0], 'turn': 180, 'high': 17.5, 'wide': 0.8, 'colour': [0.52, 0.86, 1.0], 'seed': 6, 'power': 1.15, 'rise': 0.5},
            {'at': [-6.8, 11.0, -56.75], 'turn': 90, 'high': 16.5, 'wide': 0.75, 'colour': [0.62, 0.90, 1.0], 'seed': 7, 'power': 1.15, 'rise': 0.5},
            {'at': [7.2, 11.0, -56.75], 'turn': 90, 'high': 16.5, 'wide': 0.75, 'colour': [0.62, 0.90, 1.0], 'seed': 8, 'power': 1.15, 'rise': 0.5},
            # Upside-down piers of City A overhead
            {'at': [-7.2, 34.6, -56.75], 'turn': 90, 'high': 15.5, 'wide': 0.75, 'colour': [0.52, 0.86, 1.0], 'seed': 3, 'power': 1.05, 'rise': -0.45},
            {'at': [7.6, 34.6, -56.75], 'turn': 90, 'high': 15.5, 'wide': 0.75, 'colour': [0.52, 0.86, 1.0], 'seed': 4, 'power': 1.05, 'rise': -0.45},
        ],
        'atoms': [
            # Same Great Astral Gyroscope Core at the exact 180° fixed point!
            {'at': [0.2, 30.0, -17.0], 'r': 2.3, 'ring': 7.4, 'rings': 4, 'turn': -2.6, 'colour': [0.56, 0.86, 1.0], 'spin': 0.8, 'seed': 31, 'power': 1.25},
            # Crown Sanctum Orb fed by the two Moon Maidens!
            {'at': [0.2, 16.6, -50.0], 'r': 1.1, 'ring': 3.2, 'rings': 3, 'turn': 3.4, 'colour': [0.68, 0.90, 1.0], 'spin': 1.0, 'seed': 32, 'power': 1.2},
            # Secret West Bell-Tower Scriptorium Orb
            {'at': [-16.4, 12.2, 22.0], 'r': 0.8, 'ring': 2.3, 'rings': 3, 'turn': 4.0, 'colour': [0.54, 0.88, 1.0], 'spin': 1.1, 'seed': 33, 'power': 1.05},
        ],
        'lights': [
            {'sky': {'from': [-0.18, 0.92, 0.34], 'colour': [0.76, 0.88, 1.0], 'power': 0.90, 'reach': 28, 'shade': 0.78}},
            {'sky': {'from': [0.25, -0.85, -0.35], 'colour': [0.42, 0.68, 0.96], 'power': 0.52, 'reach': 16, 'shade': 0.5}},
            {'lamp': {'at': [0.2, 30.0, -17.0], 'colour': [0.62, 0.88, 1.0], 'reach': 30, 'power': 1.8, 'orb': False}},
            {'lamp': {'at': [0.2, 9.8, -17.0], 'colour': [0.52, 0.85, 1.0], 'reach': 16, 'power': 1.35, 'orb': False}},
            {'lamp': {'at': [0.2, 16.6, -50.0], 'colour': [0.68, 0.92, 1.0], 'reach': 20, 'power': 1.65, 'orb': False}},
            {'lamp': {'at': [-9.1, 24.65, -50.0], 'colour': [0.80, 0.94, 1.0], 'reach': 12, 'power': 1.5, 'orb': 2.2}},
            {'lamp': {'at': [9.5, 24.65, -50.0], 'colour': [0.80, 0.94, 1.0], 'reach': 12, 'power': 1.5, 'orb': 2.2}},
            {'lamp': {'at': [0.2, 22.6, -59.2], 'colour': [0.75, 0.92, 1.0], 'reach': 16, 'power': 2.2}},
            {'lamp': {'at': [0.2, 38.2, -59.2], 'colour': [0.70, 0.90, 1.0], 'reach': 18, 'power': 2.0}},
            {'lamp': {'at': [0.2, 9.2, 22.0], 'colour': [0.58, 0.88, 1.0], 'reach': 16, 'power': 1.15, 'orb': False}},
            {'lamp': {'at': [-16.4, 12.2, 22.0], 'colour': [0.56, 0.88, 1.0], 'reach': 12, 'power': 1.35, 'orb': False}},
            {'lamp': {'at': [16.8, 10.6, 22.0], 'colour': [0.48, 0.80, 1.0], 'reach': 10, 'power': 0.8, 'fire': 1.4}},
            # Illumination on City A hanging upside-down on the ceiling!
            {'lamp': {'at': [0.2, 44.0, 22.0], 'colour': [0.62, 0.86, 1.0], 'reach': 26, 'power': 1.45, 'orb': False}},
            {'lamp': {'at': [0.2, 43.0, 48.0], 'colour': [0.58, 0.84, 1.0], 'reach': 22, 'power': 1.3, 'orb': False}},
            {'lamp': {'at': [0.2, 45.0, -49.6], 'colour': [0.64, 0.88, 1.0], 'reach': 20, 'power': 1.35, 'orb': False}},
        ],
        'spawn': {'x': 0.2, 'y': 7.8, 'z': -12.8, 'yaw': 0},
        'places': [
            {'name': 'แท่นดาราจักรกลางฟ้า (สลับแรงโน้มถ่วง)', 'icon': '🌀', 'x': 0.2, 'y': 7.8, 'z': -12.8, 'heading': 0},
            {'name': 'ลานหอระฆังคู่กลับหัว', 'icon': '🔔', 'x': 0.2, 'y': 7.8, 'z': 14.0, 'heading': 0},
            {'name': 'หอสมุดดาราจักร (ห้องลับ)', 'icon': '✨', 'x': -16.4, 'y': 7.8, 'z': 22.0, 'heading': round(math.pi / 2, 4)},
            {'name': 'ระเบียงสูงเชื่อมฟ้า', 'icon': '🌌', 'x': 0.2, 'y': 12.6, 'z': 39.6, 'heading': round(math.pi, 4)},
            {'name': 'มหาวิหารมงกุฎดารา', 'icon': '👑', 'x': 0.2, 'y': 11.0, 'z': -44.8, 'heading': round(math.pi, 4)},
        ],
    }


def main():
    city_a_up, city_a_ceil_src = build_city_a()
    city_b_up, city_b_ceil_src = build_city_b()
    inv = make_room_inverted(city_a_up, city_b_ceil_src)
    sky = make_room_inverted_sky(city_b_up, city_a_ceil_src)

    for name, data in (('inverted', inv), ('inverted-sky', sky)):
        path = os.path.join(OUT, f'{name}.json')
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
            f.write('\n')
        print(f'wrote {path} ({len(data["stone"])} stone pieces, {len(data["places"])} places)')


if __name__ == '__main__':
    main()
