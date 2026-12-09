"""Facade kit v1 (shape) for Liora Farm towns: half-timber upper floors, plastered ground floors with
stone dressings, window inserts (frame, shutters with a heart, flower box), arched door, quoins,
jetty joists, half-timber gable, wall lantern.

Grid: 2 m modules, 3 m storeys. A wall piece's local frame: x along the wall (-1..1), z up (0..3),
outer face on y = 0 facing -y, wall body toward +y. Corner pieces: the corner at the origin, one wall
along +x (face y = 0) and one along +y (face x = 0). Pieces fit roof kit v2 (span 8 m, wall top z = 6).

Writes facade_kit_defs.sculta (pieces), facade_sheet.sculta (pieces in a row) and
facade_houses.sculta (two houses, roofs from roof_kit2_defs.sculta). Python works out numbers;
Sculta builds."""
import math
import os
import random
import re

OUT = os.environ.get("TOWNKIT_OUT", os.path.join(os.path.dirname(os.path.abspath(__file__)), "out"))   # what the kit writes (not in git)
os.makedirs(OUT, exist_ok=True)
ROOF_DEFS = os.path.join(OUT, "roof_kit2_defs.sculta")             # written by roof_kit2.py
ROOF_DEFS_S6 = os.path.join(OUT, "roof_kit2_s6_defs.sculta")   # the 6 m span set (names end in _s6)

f = lambda v: f"{v:.4f}"
LOD = int(os.environ.get("FK_LOD", "0"))    # 1, 2: write the middle / far versions of the pieces (names + _l1 / _l2)
def P3(x, y, z): return f"({f(x)}, {f(y)}, {f(z)})"

# ---------------------------------------------------------------- grid and sizes
MW, SH, WT = 2.0, 3.0, 0.30
TF, TB = -0.06, 0.10            # timber front face / back (embedded in the plaster)
BEV = 0.025
SILL_H = HEAD_H = 0.22
RAIL, STUD = 0.14, 0.12
WIN_W, WIN_H = 0.90, 1.25
W2 = WIN_W / 2
HT_SILL, GF_SILL = 1.00, 0.95
PLINTH = 0.55
JETTY = 0.30
IX0, IX1, IZ0, IZ1 = -0.9, 0.9, SILL_H, SH - HEAD_H
EPS = 0.001                     # members stand 1 mm apart: each stays its own piece (own grain)
PITCH = 52.0
TAN = math.tan(math.radians(PITCH))
SEAT = 0.6 * TAN - 0.35 / math.cos(math.radians(PITCH))   # roof kit v2 seat
GT = 4.0 * TAN - 0.03                                     # gable apex under the roof's underside
ZC = 2.30                                                 # gable collar
GSILL = ZC - WIN_H
DR, DZS = 0.55, 1.85                                      # door arch radius, spring height

# ---------------------------------------------------------------- materials
def M(name, rgb, rough=0.85, extra=""):
    return f'mat("{name}", color=({rgb[0]:.3f}, {rgb[1]:.3f}, {rgb[2]:.3f}), roughness={rough}{extra})'
TIMBER = [M("timber_a", (0.40, 0.25, 0.16)), M("timber_b", (0.33, 0.20, 0.13)), M("timber_c", (0.47, 0.31, 0.20))]
STONE = M("dressing", (0.80, 0.76, 0.70), 0.9)
FRAME = M("frame", (0.95, 0.93, 0.87), 0.6)
GLASS = M("glass", (0.20, 0.28, 0.42), 0.2)
WOOD = M("boxwood", (0.56, 0.37, 0.22), 0.8)
DOOR = M("door", (0.50, 0.31, 0.19), 0.8)
IRON = M("iron", (0.17, 0.16, 0.17), 0.5, ", metallic=0.6")
LEAF = M("leaf", (0.36, 0.62, 0.30))
LAMP = M("lamp", (1.0, 0.86, 0.56), 0.5, ", emissive=(1.0, 0.78, 0.45), emissive_strength=2.0")
FLOWER = {"pink": (0.96, 0.52, 0.66), "red": (0.90, 0.30, 0.32), "white": (0.97, 0.95, 0.90),
          "yellow": (0.98, 0.82, 0.32), "lilac": (0.72, 0.58, 0.90)}
PLASTER = {"cream": (0.96, 0.93, 0.85), "peach": (0.95, 0.85, 0.75), "butter": (0.97, 0.91, 0.72),
           "mint": (0.84, 0.91, 0.84), "lime": (0.86, 0.81, 0.72)}
SHUTTER = {"green": (0.42, 0.62, 0.48), "blue": (0.40, 0.58, 0.78), "red": (0.80, 0.36, 0.32),
           "yellow": (0.90, 0.72, 0.36)}

# ---------------------------------------------------------------- geometry helpers
def bx(x0, x1, y0, y1, z0, z1):
    return f"box({f(x1 - x0)}, {f(y1 - y0)}, {f(z1 - z0)}, at={P3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)})"
def bev(e, w=BEV): return f"{e} | bevel(all, {w}, segs=1)"
def ccw(pts):
    a = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
    return pts if a > 0 else list(reversed(pts))
def poly(pts): return "[" + ", ".join(f"({f(a)}, {f(b)})" for a, b in ccw(pts)) + "]"
def py(pts, y0, y1, holes=None):        # profile (x, z) through y0..y1
    h = f", holes=[{', '.join(poly(q) for q in holes)}]" if holes else ""
    return f"extrude2d({poly(pts)}, {f(-y1)}, {f(-y0)}{h}) | rot(90, 0, 0)"
def px(pts, x0, x1):                    # profile (y, z) along x0..x1
    return f"extrude2d({poly(pts)}, {f(x0)}, {f(x1)}) | rot(90, 0, 0) | rot(0, 0, 90)"
def beam(p0, p1, w, y0=TF, y1=TB, ext=0.0, b=BEV):
    (x0, z0), (x1, z1) = p0, p1
    L = math.hypot(x1 - x0, z1 - z0) + 2 * ext
    a = math.degrees(math.atan2(z1 - z0, x1 - x0))
    return (f"box({f(L)}, {f(y1 - y0)}, {f(w)}) | bevel(all, {b}, segs=1) | rot(0, {f(-a)}, 0)"
            f" | move{P3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)}")
def yz_beam(p0, p1, w, x0, x1):         # a bar in the (y, z) plane
    (ya, za), (yb, zb) = p0, p1
    L = math.hypot(yb - ya, zb - za)
    a = math.degrees(math.atan2(zb - za, yb - ya))
    return f"box({f(x1 - x0)}, {f(L)}, {f(w)}) | rot({f(a)}, 0, 0) | move{P3((x0 + x1) / 2, (ya + yb) / 2, (za + zb) / 2)}"
def U(items): return items[0] if len(items) == 1 else "union([" + ", ".join(items) + "])"
def clip(x0, x1, z0, z1): return bx(x0 + EPS, x1 - EPS, -1, 1, z0 + EPS, z1 - EPS)
def prism(p0, p1, w, ext=0.6):          # a member's footprint (+1 mm) through the wall, to cut what it crosses
    (x0, z0), (x1, z1) = p0, p1
    L = math.hypot(x1 - x0, z1 - z0) + 2 * ext
    a = math.degrees(math.atan2(z1 - z0, x1 - x0))
    return f"box({f(L)}, 2.0, {f(w + 2 * EPS)}) | rot(0, {f(-a)}, 0) | move{P3((x0 + x1) / 2, 0, (z0 + z1) / 2)}"
def arch(r, zs, z0, n=None):
    n = n or (24 if LOD == 0 else 8)
    return [(-r, z0), (r, z0)] + [(r * math.cos(math.pi * i / n), zs + r * math.sin(math.pi * i / n)) for i in range(n + 1)]
def heart(cx, cz, s, n=14):
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((cx + x * s / 32, cz + (y + 2) * s / 32))
    return pts

# ---------------------------------------------------------------- pieces
DEFS = []
def DEF(name, expr): DEFS.append(f"def {name}() = {expr}")

def ht_timber(kind, seed):
    """Members never overlap: a rail that a brace crosses is cut in two, crossing braces are cut by the other one."""
    rng = random.Random(seed)
    T = lambda: rng.choice(TIMBER)
    j = lambda s: rng.uniform(-s, s)
    cin = clip(IX0, IX1, IZ0, IZ1)
    rail = lambda z0, z1: bev(bx(IX0 + EPS, IX1 - EPS, TF, TB, z0, z1))
    it = [f"{bev(bx(-1, 1, TF, TB, 0, SILL_H))} | {T()}",
          f"{bev(bx(-1, 1, TF, TB, SH - HEAD_H, SH))} | {T()}"]
    if kind == "plain":
        zr = 1.0 + j(0.025)
        it.append(f"{rail(zr - RAIL, zr)} | {T()}")
    if kind == "brace":
        zr = 1.0 + j(0.025)
        p0, p1 = (IX0 + 0.06 + j(0.04), IZ0), (IX1 - 0.06 + j(0.04), IZ1)
        it.append(f"{beam(p0, p1, 0.17, ext=0.4)} | intersect({cin}) | {T()}")
        it.append(f"{rail(zr - RAIL, zr)} | cut({prism(p0, p1, 0.17)}) | {T()}")
    if kind == "cross":
        a, b = j(0.04), j(0.04)
        pa, pb = ((IX0, IZ0 + a), (IX1, IZ1 - a)), ((IX1, IZ0 + b), (IX0, IZ1 - b))
        it.append(f"{beam(*pa, 0.16, ext=0.4)} | intersect({cin}) | {T()}")
        it.append(f"{beam(*pb, 0.16, ext=0.4)} | intersect({cin}) | cut({prism(*pa, 0.16)}) | {T()}")
    if kind == "window":
        zs, zh = HT_SILL, HT_SILL + WIN_H
        it.append(f"{rail(zs - RAIL, zs)} | {T()}")
        it.append(f"{rail(zh, zh + RAIL)} | {T()}")
        it.append(f"{bev(bx(-W2 - STUD, -W2, TF, TB, zs + EPS, zh - EPS))} | {T()}")
        it.append(f"{bev(bx(W2, W2 + STUD, TF, TB, zs + EPS, zh - EPS))} | {T()}")
        clo = clip(IX0, IX1, IZ0, zs - RAIL)
        c = j(0.05)
        pl, pr = ((c, zs - RAIL), (IX0, IZ0)), ((c, zs - RAIL), (IX1, IZ0))
        it.append(f"{beam(*pl, 0.14, ext=0.3)} | intersect({clo}) | {T()}")
        it.append(f"{beam(*pr, 0.14, ext=0.3)} | intersect({clo}) | cut({prism(*pl, 0.14)}) | {T()}")
    return U(it)

def ht_wall(kind):
    s = bx(-1, 1, 0, WT, 0.11, SH - 0.11)
    if kind == "window":
        s += f" | cut({bx(-W2 - 0.02, W2 + 0.02, -0.5, WT + 0.5, HT_SILL - 0.02, HT_SILL + WIN_H + 0.02)})"
    return s

for kind in ("plain", "brace", "cross", "window"):
    DEF(f"ht_{kind}_wall", ht_wall(kind))
    for v in (1, 2):
        DEF(f"ht_{kind}_timber_{v}", ht_timber(kind, sum(map(ord, kind)) * 10 + v))
DEF("ht_post", f"{bev(bx(-0.1, 0.1, TF, TB, SILL_H, SH - HEAD_H))} | {TIMBER[0]}")
DEF("ht_corner_post", f"{bev(bx(-0.10, 0.18, -0.10, 0.18, 0, SH), 0.03)} | {TIMBER[1]}")
# inside corner (an L): a post standing in the corner, 12 cm out of both walls, the rest buried in them
DEF("ht_inner_post", f"{bev(bx(-0.06, 0.12, -0.12, 0.06, 0, SH), 0.03)} | {TIMBER[1]}")
# jetty: joists under an upper floor that oversails a ground floor set back by JETTY (upper-floor frame, z = floor)
DEF("jetty_joists", U([f"{bx(x - 0.07, x + 0.07, -0.10, JETTY + 0.05, -0.20, 0.0)} | bevel(all, 0.035, segs=2)"
                       for x in (-0.75, -0.25, 0.25, 0.75)]) + f" | {TIMBER[2]}")

# ground floor: plaster wall + stone plinth / window dressing / arched door
GR, GZS = 0.78, 1.62                                      # cart gate: arch radius, spring height
SH_X, SH_Z0, SH_Z1 = 0.78, 0.80, 2.12                     # shop opening: half width, sill (counter height), head
def voussoirs(r, zs, n, w=0.2, wk=0.27):
    it = []
    for i in range(n):
        a0, a1 = math.pi * i / n, math.pi * (i + 1) / n
        key = i == n // 2
        ro = r + (wk if key else w)
        q = [(r * math.cos(a0), zs + r * math.sin(a0)), (ro * math.cos(a0), zs + ro * math.sin(a0)),
             (ro * math.cos(a1), zs + ro * math.sin(a1)), (r * math.cos(a1), zs + r * math.sin(a1))]
        it.append(f"{py(q, -0.09 if key else -0.06, 0.05)} | bevel(all, 0.02, segs=1)")
    return it
def gf_wall(kind):
    s = bx(-1, 1, 0, WT, 0, SH)
    if kind == "window":
        s += f" | cut({bx(-W2 - 0.02, W2 + 0.02, -0.5, WT + 0.5, GF_SILL - 0.02, GF_SILL + WIN_H + 0.02)})"
    if kind == "door":
        s += f" | cut({py(arch(DR + 0.02, DZS, -0.1), -0.5, WT + 0.5)})"
    if kind == "gate":
        s += f" | cut({py(arch(GR + 0.02, GZS, -0.1), -0.5, WT + 0.5)})"
    if kind == "shop":
        s += f" | cut({bx(-SH_X, SH_X, -0.5, WT + 0.5, SH_Z0, SH_Z1)})"
    return s
def gf_stone(kind):
    it = []
    if kind == "door":
        it += [bev(bx(-1, -DR - 0.17, -0.05, 0.05, 0, PLINTH), 0.03), bev(bx(DR + 0.17, 1, -0.05, 0.05, 0, PLINTH), 0.03)]
        it += [bev(bx(-DR - 0.17, -DR, -0.06, 0.05, 0, DZS), 0.025), bev(bx(DR, DR + 0.17, -0.06, 0.05, 0, DZS), 0.025)]
        it += voussoirs(DR, DZS, 9)
        it.append(bev(bx(-DR - 0.32, DR + 0.32, -0.48, 0.05, 0, 0.16), 0.03))
    elif kind == "gate":                                  # jambs fill the module either side; a threshold slab
        it += [bev(bx(-1, -GR, -0.06, 0.05, 0, GZS), 0.025), bev(bx(GR, 1, -0.06, 0.05, 0, GZS), 0.025)]
        it += voussoirs(GR, GZS, 11, 0.19, 0.25)
        it.append(bev(bx(-GR - 0.1, GR + 0.1, -0.30, 0.05, 0, 0.10), 0.03))
    else:
        it.append(bev(bx(-1, 1, -0.05, 0.05, 0, PLINTH), 0.03))
    if kind == "shop":                                    # jambs, lintel and a sill stone round the shop opening
        it += [bev(bx(-SH_X - 0.16, -SH_X + 0.02, -0.06, 0.05, PLINTH, SH_Z1), 0.02), bev(bx(SH_X - 0.02, SH_X + 0.16, -0.06, 0.05, PLINTH, SH_Z1), 0.02),
               bev(bx(-SH_X - 0.16, SH_X + 0.16, -0.07, 0.05, SH_Z1 - 0.02, SH_Z1 + 0.24), 0.025),
               bev(bx(-SH_X, SH_X, -0.05, 0.05, SH_Z0 - 0.10, SH_Z0 + 0.01), 0.015)]
    if kind == "window":
        z0, z1 = GF_SILL, GF_SILL + WIN_H
        it += [bev(bx(-W2 - 0.15, -W2, -0.05, 0.05, z0, z1), 0.02), bev(bx(W2, W2 + 0.15, -0.05, 0.05, z0, z1), 0.02),
               bev(bx(-W2 - 0.15, W2 + 0.15, -0.05, 0.05, z1, z1 + 0.17), 0.02),
               f"{py([(-0.09, z1 - 0.04), (0.09, z1 - 0.04), (0.12, z1 + 0.22), (-0.12, z1 + 0.22)], -0.08, 0.05)} | bevel(all, 0.02, segs=1)",
               bev(bx(-W2 - 0.22, W2 + 0.22, -0.12, 0.05, z0 - 0.12, z0), 0.025)]
    return U(it) + f" | {STONE}"
for kind in ("plain", "window", "door", "gate", "shop"):
    DEF(f"gf_{kind}_wall", gf_wall(kind))
    DEF(f"gf_{kind}_stone", gf_stone(kind))
# cart gate leaves: two planked leaves under the arch, long strap hinges from the outer edges, a ring on each
_gl = py(arch(GR, GZS, 0.0), 0.10, 0.17) + " | cut(" + U([bx(-0.006, 0.006, 0.0, 0.3, -0.1, 3.0)] + [bx(g - 0.007, g + 0.007, 0.09, 0.112, -0.1, 3.0) for g in (-0.52, -0.26, 0.26, 0.52)]) + ")"
_gi = [bev(bx(min(sx * 0.10, sx * (GR - 0.03)), max(sx * 0.10, sx * (GR - 0.03)), 0.084, 0.101, z - 0.035, z + 0.035), 0.008) for sx in (-1, 1) for z in (0.45, 1.45)]
_gi += [f"torus(0.05, 0.011, segs=14) | rot(90, 0, 0) | move{P3(sx * 0.12, 0.078, 1.02)}" for sx in (-1, 1)]
_gi += [f"cyl(0.028, 0.014, segs=10, axis=y, at={P3(sx * 0.12, 0.093, 1.08)})" for sx in (-1, 1)]
DEF("gf_gate_leaf", f"({_gl}) | {DOOR} | add({U(_gi)} | {IRON})")
leaf = py(arch(DR, DZS, 0.0), 0.10, 0.17) + " | cut(" + U([bx(g - 0.007, g + 0.007, 0.09, 0.112, -0.1, 2.6) for g in (-0.33, -0.11, 0.11, 0.33)]) + ")"
iron = [bev(bx(-0.50, 0.36, 0.084, 0.10, z - 0.035, z + 0.035), 0.008) for z in (0.42, 1.48)]
iron += [f"cyl(0.055, 0.016, segs=12, axis=y, at={P3(0.36, 0.092, z)})" for z in (0.42, 1.48)]
iron += [f"cyl(0.032, 0.014, segs=12, axis=y, at={P3(0.32, 0.093, 1.09)})", f"torus(0.055, 0.012, segs=16) | rot(90, 0, 0) | move{P3(0.32, 0.075, 1.03)}"]
DEF("gf_door_leaf", f"({leaf}) | {DOOR} | add({U(iron)} | {IRON})")

def quoins():
    it = [bev(bx(-0.05, 0.12, -0.05, 0.12, 0, PLINTH), 0.03)]
    n = 7
    h = (SH - PLINTH) / n
    for i in range(n):
        z0 = PLINTH + i * h
        lx, ly = (0.38, 0.24) if i % 2 == 0 else (0.24, 0.38)
        it.append(bev(bx(-0.04, lx, -0.04, ly, z0, z0 + h), 0.03))
    return U(it) + f" | {STONE}"
DEF("gf_quoins", quoins())

# ---------------------------------------------------------------- foundation, for ground that is not flat
# Coursed stone under the ground floor, FOUND_D deep: set the floor above the highest ground under the house and the
# rest stays buried. Stones stand 1.6 cm apart in front of a recessed mortar bed; every 2 m module ends on a joint so
# modules line up; corner blocks bond the courses round outside corners; steps lead up to a raised door.
FOUND_D, F_ROWS, F_JOINT = 1.6, 5, 0.016
FSTONE = M("stone_found", (0.72, 0.69, 0.64), 0.9)
FMORTAR = M("dressing_mortar", (0.60, 0.57, 0.53), 0.95)
def found_module(seed):
    rg = random.Random(seed)
    h = FOUND_D / F_ROWS
    st = []
    for r in range(F_ROWS):
        z1 = -r * h; z0 = z1 - h
        xs, x = [-1.0], -1.0 + (rg.uniform(0.25, 0.45) if r % 2 else rg.uniform(0.5, 0.75))
        while x < 0.7:
            xs.append(x); x += rg.uniform(0.45, 0.75)
        xs.append(1.0)
        for xa, xb in zip(xs, xs[1:]):
            yf = -0.115 + rg.uniform(-0.015, 0.015)
            dz = rg.uniform(-0.012, 0.012)
            st.append(bev(bx(xa + F_JOINT / 2, xb - F_JOINT / 2, yf, -0.05 - EPS, z0 + F_JOINT / 2 + max(dz, 0), z1 - F_JOINT / 2 + min(dz, 0)), 0.02))
    return f"{U(st)} | {FSTONE} | add({bx(-1, 1, -0.05, WT, -FOUND_D, 0.0)} | {FMORTAR})"
def found_corner():
    h = FOUND_D / F_ROWS
    st = []
    for r in range(F_ROWS):
        z1 = -r * h; z0 = z1 - h
        lx, ly = (0.46, 0.13) if r % 2 == 0 else (0.13, 0.46)
        st.append(bev(bx(-0.14, lx, -0.14, ly, z0 + F_JOINT / 2, z1 - F_JOINT / 2), 0.025))
    return f"{U(st)} | {FSTONE}"
def steps(rise=0.6, n=4):
    r = rise / n
    w = DR + 0.3
    blocks = [bev(bx(-w, w, -0.48 + EPS, -0.12, -rise - 0.15, -EPS), 0.02)]          # under the threshold slab
    for j in range(1, n + 1):
        blocks.append(bev(bx(-w, w, -0.48 - 0.28 * j, -0.48 - 0.28 * (j - 1) - EPS, -rise - 0.15, -(j - 1) * r), 0.025))
    return f"{U(blocks)} | {FSTONE}"
DEF("gf_found_1", found_module(101))
DEF("gf_found_2", found_module(202))
DEF("gf_found_corner", found_corner())
DEF("gf_steps", steps())

# gable (half-timber triangle) for the roof kit's gable end: base on the wall top, apex under the roof
def tri(h): return [(-h, 0), (h, 0), (0, h * TAN - 0.03)]
TRI = tri(4.0)
DEF("gable_wall_ht", py(TRI, 0, WT) + f" | cut({bx(-W2 - 0.02, W2 + 0.02, -0.5, WT + 0.5, GSILL - 0.02, ZC + 0.02)})")
def gable_timber(seed, h=4.0):
    """the gable's frame for a span of 2h: sill, collar, king post, rafters, window posts, braces (the strut over the
    collar only on the 8 m gable; the 6 m one has no room for it)"""
    rng = random.Random(seed)
    T = lambda: rng.choice(TIMBER)
    gt = h * TAN - 0.03
    cT = py(tri(h), -1, 1)
    rafR, rafL = ((h + 0.3, -0.38), (-0.3, gt + 0.38)), ((-h - 0.3, -0.38), (0.3, gt + 0.38))
    cutRaf = f"cut({prism(*rafR, 0.42, 0.0)}) | cut({prism(*rafL, 0.42, 0.0)})"
    sym = [f"{bev(bx(-h, h, TF, TB, 0, 0.2))} | intersect({cT}) | {cutRaf} | {T()}",
           f"{bev(bx(-h, h, TF, TB, ZC, ZC + 0.18))} | intersect({cT}) | {cutRaf} | {T()}",
           f"{bev(bx(-0.1, 0.1, TF, TB, ZC + 0.18 + EPS, gt + 0.5))} | intersect({cT}) | {cutRaf} | {T()}",
           f"{bev(bx(-W2 + EPS, W2 - EPS, TF, TB, GSILL - RAIL, GSILL))} | {T()}"]
    xa, xb = W2 + STUD, min(1.6, 0.4 * h)
    xa_ = ((xa, 0.2), (xb, ZC))
    half = [f"{beam(*rafR, 0.42)} | intersect({cT}) | intersect({bx(EPS, h + 1, -1, 1, -1, gt + 1)}) | {T()}",
            f"{bev(bx(W2, W2 + STUD, TF, TB, 0.2 + EPS, ZC - EPS))} | {T()}",
            f"{bev(bx(xb, xb + 0.16, TF, TB, 0.2 + EPS, ZC - EPS))} | intersect({cT}) | {cutRaf} | {T()}",
            f"{beam(*xa_, 0.13, ext=0.3)} | intersect({clip(xa, xb, 0.2, ZC)}) | intersect({cT}) | {T()}",
            f"{beam((xb, 0.2), (xa, ZC), 0.13, ext=0.3)} | intersect({clip(xa, xb, 0.2, ZC)}) | intersect({cT}) | cut({prism(*xa_, 0.13)}) | {T()}"]
    if h >= 4.0:
        half.append(f"{beam((0.1, ZC + 1.35), (1.3, ZC + 0.18), 0.14, ext=0.3)} | intersect({clip(0.1, 4, ZC + 0.18, gt)}) | intersect({cT}) | {T()}")
    return U(sym + [f"({U(half)}) | mirror(x)"])
DEF("gable_timber_ht", gable_timber(7))
DEF("gable_wall_ht6", py(tri(3.0), 0, WT) + f" | cut({bx(-W2 - 0.02, W2 + 0.02, -0.5, WT + 0.5, GSILL - 0.02, ZC + 0.02)})")
DEF("gable_timber_ht6", gable_timber(7, 3.0))

# window inserts: they fit a 0.9 x 1.25 opening; origin = bottom middle of the opening on the wall face
def win_frame(board):
    fw = 0.07
    zt = WIN_H * 0.62
    outer = [(-W2, 0), (W2, 0), (W2, WIN_H - 0.004), (-W2, WIN_H - 0.004)]
    hole = [(-W2 + fw, fw), (W2 - fw, fw), (W2 - fw, WIN_H - fw), (-W2 + fw, WIN_H - fw)]
    it = [f"{py(outer, 0.05, 0.12, holes=[hole])} | bevel(all, 0.012, segs=1) | {FRAME}",
          f"{bx(-0.022, 0.022, 0.065, 0.105, fw - 0.01, WIN_H - fw + 0.01)} | {FRAME}",
          f"{bx(-W2 + fw - 0.01, W2 - fw + 0.01, 0.065, 0.105, zt - 0.022, zt + 0.022)} | {FRAME}",
          f"{bx(-W2 + fw - 0.01, W2 - fw + 0.01, 0.09, 0.10, fw - 0.01, WIN_H - fw + 0.01)} | {GLASS}"]
    if board:
        it.append(f"{bev(bx(-W2 - 0.08, W2 + 0.08, -0.11, 0.12, -0.045, 0.012), 0.015)} | {FRAME}")
    return U(it)
DEF("win_frame", win_frame(True))
DEF("win_frame_bare", win_frame(False))

def shutters(angle):
    lw, lt = 0.45, 0.045
    body = (f"{bx(0, lw, -lt, 0, 0.01, WIN_H - 0.01)} | bevel(all, 0.01, segs=1)"
            f" | cut({U([bx(g - 0.006, g + 0.006, -lt - 0.05, -lt + 0.012, -0.5, 2.0) for g in (lw / 3, 2 * lw / 3)])})")
    # plain boards held by two rails, the same distance from each end (no cut-out)
    bat = [f"{bx(0.03, lw - 0.03, -lt - 0.029, -lt - EPS, z, z + 0.085)} | bevel(all, 0.008, segs=1)" for z in (0.14, WIN_H - 0.14 - 0.085)]
    return f"({U([body] + bat)}) | rot(0, 0, {f(-angle)}) | move({f(W2)}, 0, 0) | mirror(x)"
DEF("win_shutters_1", shutters(12))
DEF("win_shutters_2", shutters(19))

def flowerbox(seed, cols):
    rng = random.Random(seed)
    wood = [f"{bx(-0.5, 0.5, -0.30, -0.075, -0.27, -0.07)} | bevel(all, 0.015, segs=1)"]
    wood += [px([(-0.075 - EPS, -0.27 - EPS), (-0.075 - EPS, -0.45), (-0.25, -0.27 - EPS)], sx - 0.02, sx + 0.02) for sx in (-0.36, 0.36)]
    leaves = []
    for i in range(5):
        x = -0.40 + i * 0.20 + rng.uniform(-0.03, 0.03)
        leaves.append(f"sphere({f(rng.uniform(0.11, 0.13))}, segs=8, rings=4) | scale(1.0, 0.75, 0.5)"
                      f" | move{P3(x, rng.uniform(-0.22, -0.15), rng.uniform(-0.075, -0.055))}")
    for i in range(3):
        leaves.append(f"sphere(0.06, segs=6, rings=3) | scale(1.0, 0.7, 1.4)"
                      f" | move{P3(-0.3 + i * 0.3 + rng.uniform(-0.06, 0.06), -0.305, rng.uniform(-0.2, -0.13))}")
    fl = {c: [] for c in cols}
    for i in range(9):
        x = -0.42 + i * 0.84 / 8 + rng.uniform(-0.03, 0.03)
        fl[rng.choice(cols)].append(f"sphere({f(rng.uniform(0.048, 0.064))}, segs=6, rings=4)"
                                    f" | move{P3(x, rng.uniform(-0.26, -0.13), rng.uniform(0.0, 0.08))}")
    it = [f"{U(wood)} | {WOOD}", f"{U(leaves)} | {LEAF}"]
    it += [f"{U(v)} | {M('flower_' + c, FLOWER[c])}" for c, v in fl.items() if v]
    return U(it)
DEF("win_box_1", flowerbox(11, ["pink", "white"]))
DEF("win_box_2", flowerbox(23, ["red", "yellow"]))
DEF("win_box_3", flowerbox(37, ["lilac", "white", "pink"]))

def lantern():
    iron = [bev(bx(-0.06, 0.06, -0.025, 0.0, -0.12, 0.12), 0.01),
            bx(-0.018, 0.018, -0.46, -0.02, 0.03, 0.066),
            yz_beam((-0.02, -0.10), (-0.30, 0.035), 0.03, -0.014, 0.014),
            f"cyl(0.012, 0.08, segs=8, at={P3(0, -0.42, 0.0)})",
            f"cone(0.15, 0.02, 0.11, segs=4, z0=0) | rot(0, 0, 45) | move{P3(0, -0.42, -0.09)}",
            bev(bx(-0.085, 0.085, -0.505, -0.335, -0.37, -0.34), 0.008)]
    iron += [bx(cx - 0.012, cx + 0.012, cy - 0.012, cy + 0.012, -0.34, -0.09)
             for cx in (-0.075, 0.075) for cy in (-0.495, -0.345)]
    return f"{U(iron)} | {IRON} | add({bx(-0.068, 0.068, -0.488, -0.352, -0.34, -0.09)} | {LAMP})"
DEF("lantern", lantern())

# ================================================================ period pieces (Central European towns, c. 1450-1700)
SLATE = M("slate", (0.34, 0.37, 0.43), 0.55)
ROPE = M("rope", (0.80, 0.70, 0.52), 0.95)
BREAD = M("bread", (0.80, 0.55, 0.28), 0.8)
INTERIOR = M("interior", (0.16, 0.11, 0.08), 0.95)
SIGNP = M("sign_green", (0.22, 0.38, 0.32), 0.6)
WATER = M("water", (0.12, 0.22, 0.26), 0.15)
SOIL = M("soil", (0.36, 0.26, 0.18), 1.0)
SACK = M("sack", (0.82, 0.74, 0.58), 0.95)
def tim(e, k=0): return f"{e} | {TIMBER[k]}"

# ---- half-hip (Krüppelwalm) gable: the gable wall stops where the small hip's underside meets it (roof kit v2: the
# hip's eave sits on row 10 of the 8 m roof, row 8 of the 6 m one)
_s52 = math.sin(math.radians(PITCH))
def kw_hk(span): return (10 if span >= 8 else 8) * 0.40 * _s52 + 0.02 * TAN
def ktri(h, zt):
    xt = h * (1 - zt / (h * TAN - 0.03))
    return [(-h, 0), (h, 0), (xt, zt), (-xt, zt)]
def kgable_timber(seed, h, zt):
    """sill, a top plate under the small hip, rafters up the sloped edges, window posts and the side posts with braces
    as on the full gable; a collar over the window and a king post only where there is room above it"""
    rng = random.Random(seed)
    T = lambda: rng.choice(TIMBER)
    gt = h * TAN - 0.03
    cT = py(ktri(h, zt), -1, 1)
    rafR, rafL = ((h + 0.3, -0.38), (-0.3, gt + 0.38)), ((-h - 0.3, -0.38), (0.3, gt + 0.38))
    cutRaf = f"cut({prism(*rafR, 0.42, 0.0)}) | cut({prism(*rafL, 0.42, 0.0)})"
    zp = zt - 0.2
    collar = zp - (ZC + 0.18) > 0.25
    sym = [f"{bev(bx(-h, h, TF, TB, 0, 0.2))} | intersect({cT}) | {cutRaf} | {T()}",
           f"{bev(bx(-h, h, TF, TB, zp, zt))} | intersect({cT}) | {cutRaf} | {T()}",
           f"{bev(bx(-W2 + EPS, W2 - EPS, TF, TB, GSILL - RAIL, GSILL))} | {T()}"]
    if collar:
        sym += [f"{bev(bx(-h, h, TF, TB, ZC, ZC + 0.18))} | intersect({cT}) | {cutRaf} | {T()}",
                f"{bev(bx(-0.1, 0.1, TF, TB, ZC + 0.18 + EPS, zp - EPS))} | {T()}"]
    zh = ZC if collar else zp
    xa, xb = W2 + STUD, min(1.6, 0.4 * h)
    xa_ = ((xa, 0.2), (xb, zh))
    half = [f"{beam(*rafR, 0.42)} | intersect({cT}) | intersect({bx(EPS, h + 1, -1, 1, -1, zt + 1)}) | {T()}",
            f"{bev(bx(W2, W2 + STUD, TF, TB, 0.2 + EPS, zh - EPS))} | {T()}",
            f"{bev(bx(xb, xb + 0.16, TF, TB, 0.2 + EPS, zh - EPS))} | intersect({cT}) | {cutRaf} | {T()}",
            f"{beam(*xa_, 0.13, ext=0.3)} | intersect({clip(xa, xb, 0.2, zh)}) | intersect({cT}) | {T()}",
            f"{beam((xb, 0.2), (xa, zh), 0.13, ext=0.3)} | intersect({clip(xa, xb, 0.2, zh)}) | intersect({cT}) | cut({prism(*xa_, 0.13)}) | {T()}"]
    return U(sym + [f"({U(half)}) | mirror(x)"])
for _span, _sz in ((8, ""), (6, "6")):
    _zt = kw_hk(_span) - 0.03
    DEF(f"kgable_wall_ht{_sz}", py(ktri(_span / 2, _zt), 0, WT) + f" | cut({bx(-W2 - 0.02, W2 + 0.02, -0.5, WT + 0.5, GSILL - 0.02, ZC + 0.02)})")
    DEF(f"kgable_timber_ht{_sz}", kgable_timber(7, _span / 2, _zt))

# ---- cross gable (Zwerchhaus, 4 m): its gable rises from the eaves wall's top; a loading door for the attic store and
# a hoist beam under the apex, with a pulley, the rope and a sack on its hook (origin: the gable's base on the wall face)
ZG_H = 2.0
LD_W, LD_Z0, LD_Z1 = 0.80, 0.20, 1.45                       # loading door: width, sill, head
HB_ZC = 1.96                                                # hoist beam centre: as high as the rafters leave room for
DEF("zgable_wall", py(tri(ZG_H), 0, WT) + f" | cut({bx(-LD_W / 2 - 0.02, LD_W / 2 + 0.02, -0.5, WT + 0.5, LD_Z0 - 0.02, LD_Z1 + 0.02)})")
def zgable_timber(seed):
    rng = random.Random(seed)
    T = lambda: rng.choice(TIMBER)
    h, gt = ZG_H, ZG_H * TAN - 0.03
    cT = py(tri(h), -1, 1)
    rafR, rafL = ((h + 0.3, -0.38), (-0.3, gt + 0.38)), ((-h - 0.3, -0.38), (0.3, gt + 0.38))
    cutRaf = f"cut({prism(*rafR, 0.42, 0.0)}) | cut({prism(*rafL, 0.42, 0.0)})"
    a = LD_W / 2
    sym = [f"{bev(bx(-h, h, TF, TB, 0, LD_Z0))} | intersect({cT}) | {cutRaf} | {T()}",
           f"{bev(bx(-a - 0.11, a + 0.11, TF, TB, LD_Z1, LD_Z1 + 0.13))} | intersect({cT}) | {cutRaf} | {T()}",
           f"{bev(bx(-0.08, 0.08, TF, TB, LD_Z1 + 0.13 + EPS, HB_ZC - 0.09 - EPS))} | {T()}"]
    half = [f"{beam(*rafR, 0.42)} | intersect({cT}) | intersect({bx(EPS, h + 1, -1, 1, -1, gt + 1)}) | {T()}",
            f"{bev(bx(a, a + 0.11, TF, TB, LD_Z0 + EPS, LD_Z1 - EPS))} | {T()}"]
    return U(sym + [f"({U(half)}) | mirror(x)"])
DEF("zgable_timber", zgable_timber(17))
def loading_door():
    a = LD_W / 2
    leaves = U([bx(-a + 0.005, -0.005, 0.03, 0.08, LD_Z0 + 0.005, LD_Z1 - 0.005), bx(0.005, a - 0.005, 0.03, 0.08, LD_Z0 + 0.005, LD_Z1 - 0.005)])
    grooves = U([bx(g - 0.006, g + 0.006, 0.02, 0.04, LD_Z0 - 0.1, LD_Z1 + 0.1) for g in (-0.27, -0.135, 0.135, 0.27)])
    iron = [bev(bx(-a + 0.01, -a + 0.30, 0.012, 0.031, z - 0.025, z + 0.025), 0.006) for z in (LD_Z0 + 0.25, LD_Z1 - 0.25)]
    iron += [bev(bx(a - 0.30, a - 0.01, 0.012, 0.031, z - 0.025, z + 0.025), 0.006) for z in (LD_Z0 + 0.25, LD_Z1 - 0.25)]
    return f"({leaves} | cut({grooves})) | {DOOR} | add({U(iron)} | {IRON})"
DEF("loading_door", loading_door())
def hoist():
    z0b = HB_ZC - 0.09
    yw, zw, rw = -1.08, z0b - 0.17, 0.10                    # pulley: across the beam's end, hung in an iron stirrup
    yr = yw - rw                                            # the rope leaves the pulley's outer edge
    zh = -1.45                                              # hook (the sack hangs a little over the street door)
    beam_ = tim(bev(bx(-0.09, 0.09, -1.25, 0.32, z0b, HB_ZC + 0.09), 0.02), 1)
    iron = [bx(sx * 0.045 - 0.006, sx * 0.045 + 0.006, yw - 0.035, yw + 0.035, zw - 0.05, z0b + 0.004) for sx in (-1, 1)]
    iron += [f"cyl(0.016, 0.11, segs=10, axis=x, at={P3(0, yw, zw)})", f"cyl({f(rw)}, 0.05, segs=20, axis=x, at={P3(0, yw, zw)})",
             bx(-0.012, 0.012, yr - 0.012, yr + 0.012, zh - 0.16, zh + 0.02)]
    rope = f"cyl(0.014, {f(zw - zh)}, segs=8, at={P3(0, yr, (zw + zh) / 2)})"
    sack = (f"sphere(0.2, segs=14, rings=10) | scale(0.85, 0.65, 1.25) | move{P3(0, yr, zh - 0.36)}"
            f" | add(cyl(0.06, 0.08, segs=10, at={P3(0, yr, zh - 0.12)}))")
    return f"{beam_} | add({U(iron)} | {IRON}) | add({rope} | {ROPE}) | add({sack} | {SACK})"
DEF("hoist", hoist())

# ---- merchant's gable (the gable on the street): a loading door at the attic floor in the gable's axis, the hoist
# beam through the king post high under the apex; goods went from the street straight up into the attic store.
# Frame as gable_wall_ht: base on the wall top, outer face y = 0. 8 m (h = 4) and 6 m (h = 3) spans.
LG_Z1 = 1.85                                                # the loading door's head (its sill on the gable sill, 0.20)
def lg_beam_z(h): return 4.0 if h >= 4 else 2.85            # hoist beam centre: where the rafters leave it room
def loading_door_h(z0, z1):
    a = LD_W / 2
    leaves = U([bx(-a + 0.005, -0.005, 0.03, 0.08, z0 + 0.005, z1 - 0.005), bx(0.005, a - 0.005, 0.03, 0.08, z0 + 0.005, z1 - 0.005)])
    grooves = U([bx(g - 0.006, g + 0.006, 0.02, 0.04, z0 - 0.1, z1 + 0.1) for g in (-0.27, -0.135, 0.135, 0.27)])
    iron = [bev(bx(-a + 0.01, -a + 0.30, 0.012, 0.031, z - 0.025, z + 0.025), 0.006) for z in (z0 + 0.25, z1 - 0.25)]
    iron += [bev(bx(a - 0.30, a - 0.01, 0.012, 0.031, z - 0.025, z + 0.025), 0.006) for z in (z0 + 0.25, z1 - 0.25)]
    return f"({leaves} | cut({grooves})) | {DOOR} | add({U(iron)} | {IRON})"
DEF("loading_door_tall", loading_door_h(0.20, LG_Z1))
def gable_load_timber(seed, h):
    """sill, collar, door posts from sill to collar with a lintel over the door, king post in two lengths (under and
    over the hoist beam), rafters, side posts with braces as on the plain gable, the strut over the collar on 8 m"""
    rng = random.Random(seed)
    T = lambda: rng.choice(TIMBER)
    gt = h * TAN - 0.03
    zb = lg_beam_z(h)
    cT = py(tri(h), -1, 1)
    rafR, rafL = ((h + 0.3, -0.38), (-0.3, gt + 0.38)), ((-h - 0.3, -0.38), (0.3, gt + 0.38))
    cutRaf = f"cut({prism(*rafR, 0.42, 0.0)}) | cut({prism(*rafL, 0.42, 0.0)})"
    a = LD_W / 2
    sym = [f"{bev(bx(-h, h, TF, TB, 0, 0.2))} | intersect({cT}) | {cutRaf} | {T()}",
           f"{bev(bx(-h, h, TF, TB, ZC, ZC + 0.18))} | intersect({cT}) | {cutRaf} | {T()}",
           f"{bev(bx(-a + EPS, a - EPS, TF, TB, LG_Z1, LG_Z1 + 0.13))} | {T()}",
           f"{bev(bx(-0.09, 0.09, TF, TB, ZC + 0.18 + EPS, zb - 0.09 - EPS))} | {T()}",
           f"{bev(bx(-0.09, 0.09, TF, TB, zb + 0.09 + EPS, gt + 0.5))} | intersect({cT}) | {cutRaf} | {T()}"]
    xa, xb = a + 0.11, min(1.6, 0.4 * h)
    xa_ = ((xa, 0.2), (xb, ZC))
    half = [f"{beam(*rafR, 0.42)} | intersect({cT}) | intersect({bx(EPS, h + 1, -1, 1, -1, gt + 1)}) | {T()}",
            f"{bev(bx(a, a + 0.11, TF, TB, 0.2 + EPS, ZC - EPS))} | {T()}",
            f"{bev(bx(xb, xb + 0.16, TF, TB, 0.2 + EPS, ZC - EPS))} | intersect({cT}) | {cutRaf} | {T()}",
            f"{beam(*xa_, 0.13, ext=0.3)} | intersect({clip(xa, xb, 0.2, ZC)}) | intersect({cT}) | {T()}",
            f"{beam((xb, 0.2), (xa, ZC), 0.13, ext=0.3)} | intersect({clip(xa, xb, 0.2, ZC)}) | intersect({cT}) | cut({prism(*xa_, 0.13)}) | {T()}"]
    if h >= 4.0:
        half.append(f"{beam((0.1, ZC + 1.35), (1.3, ZC + 0.18), 0.14, ext=0.3)} | intersect({clip(0.1, 4, ZC + 0.18, gt)}) | intersect({cT}) | {T()}")
    return U(sym + [f"({U(half)}) | mirror(x)"])
def hoist_h(zc, zh):
    """the hoist beam at height zc (centre) through the gable, its pulley and rope down to a hook at zh"""
    z0b = zc - 0.09
    yw, zw, rw = -1.08, z0b - 0.17, 0.10
    yr = yw - rw
    beam_ = tim(bev(bx(-0.09, 0.09, -1.25, 0.32, z0b, zc + 0.09), 0.02), 1)
    iron = [bx(sx * 0.045 - 0.006, sx * 0.045 + 0.006, yw - 0.035, yw + 0.035, zw - 0.05, z0b + 0.004) for sx in (-1, 1)]
    iron += [f"cyl(0.016, 0.11, segs=10, axis=x, at={P3(0, yw, zw)})", f"cyl({f(rw)}, 0.05, segs=20, axis=x, at={P3(0, yw, zw)})",
             bx(-0.012, 0.012, yr - 0.012, yr + 0.012, zh - 0.16, zh + 0.02)]
    rope = f"cyl(0.014, {f(zw - zh)}, segs=8, at={P3(0, yr, (zw + zh) / 2)})"
    sack = (f"sphere(0.2, segs=14, rings=10) | scale(0.85, 0.65, 1.25) | move{P3(0, yr, zh - 0.36)}"
            f" | add(cyl(0.06, 0.08, segs=10, at={P3(0, yr, zh - 0.12)}))")
    return f"{beam_} | add({U(iron)} | {IRON}) | add({rope} | {ROPE}) | add({sack} | {SACK})"
for _h, _sz in ((4.0, ""), (3.0, "6")):
    DEF(f"gable_load_wall{_sz}", py(tri(_h), 0, WT) + f" | cut({bx(-LD_W / 2 - 0.02, LD_W / 2 + 0.02, -0.5, WT + 0.5, 0.18, LG_Z1 + 0.02)})")
    DEF(f"gable_load_timber{_sz}", gable_load_timber(27, _h))
    DEF(f"hoist_gable{_sz}", hoist_h(lg_beam_z(_h), -1.6))

# ---- shop opening (Laden): the lower shutter let down as the counter on two struts, the upper one swung up as an
# awning on iron stays; a dark room behind with shelves, loaves on the counter. Boards take the house's shutter colour.
_aw = math.radians(20)
_awy, _awz = -0.08, SH_Z1 + 0.06                            # awning hinge, just in front of the lintel
_awe = (_awy - 0.72 * math.cos(_aw), _awz + 0.72 * math.sin(_aw))
DEF("shop_boards", U([bev(bx(-SH_X + 0.03, SH_X - 0.03, -0.60, -0.055, SH_Z0 + 0.015, SH_Z0 + 0.06), 0.012),
                      yz_beam((_awy, _awz), _awe, 0.045, -SH_X + 0.03, SH_X - 0.03) + " | bevel(all, 0.012, segs=1)"]))
def shop_fittings():
    wood = [yz_beam((-0.03, 0.22), (-0.50, SH_Z0 + 0.02), 0.05, x - 0.025, x + 0.025) for x in (-0.55, 0.55)]
    wood += [bx(-SH_X + 0.005, SH_X - 0.005, 0.08, 0.245, z, z + 0.04) for z in (1.42, 1.80)]
    iron = [yz_beam((-0.075, SH_Z1 + 0.58), (_awe[0] + 0.04, _awe[1] + 0.03), 0.016, x - 0.008, x + 0.008) for x in (-0.6, 0.6)]
    zc = SH_Z0 + 0.06
    loaves = [f"sphere(0.085, segs=12, rings=8) | scale(1.6, 1.0, 0.6) | rot(0, 0, {a}) | move{P3(x, y, zc + 0.045)}"
              for x, y, a in ((-0.52, -0.33, 12), (-0.26, -0.22, -8), (0.04, -0.36, 4), (0.50, -0.24, -15))]
    loaves += [f"sphere(0.045, segs=10, rings=6) | move{P3(0.28 + dx, -0.40 + dy, zc + 0.07)}" for dx, dy in ((-0.04, 0.02), (0.04, 0.03), (0.0, -0.04))]
    basket = f"cyl(0.135, 0.03, segs=16, z0={f(zc)}, at={P3(0.28, -0.40, 0)}) | add(pipe(0.14, 0.12, 0.10, z0={f(zc + 0.005)}, at={P3(0.28, -0.40, 0)}))"
    jars = [f"cyl(0.05, 0.13, segs=12, z0=1.455, at={P3(x, 0.16, 0)})" for x in (-0.5, -0.32, 0.36)]
    return (f"{U(wood)} | {WOOD} | add({U(iron)} | {IRON}) | add({bx(-SH_X - 0.01, SH_X + 0.01, 0.24, 0.29, SH_Z0 - 0.01, SH_Z1 + 0.01)} | {INTERIOR})"
            f" | add({U(loaves)} | {BREAD}) | add({basket} | {WOOD}) | add({U(jars)} | {FRAME})")
DEF("shop_fittings", shop_fittings())

# ---- hanging sign: a plain wrought-iron arm square to the wall, the board hung from it on two straps (origin: the
# arm's root on the wall face); the emblem stands out on both faces
def sign(emblem):
    iron = [bev(bx(-0.03, 0.03, -0.02, 0.005, -0.40, 0.10), 0.008), bx(-0.016, 0.016, -0.95, -0.01, -0.016, 0.016),
            yz_beam((-0.01, -0.30), (-0.30, -0.012), 0.028, -0.012, 0.012),
            bx(-0.01, 0.01, -0.85, -0.83, -0.125, -0.01), bx(-0.01, 0.01, -0.41, -0.39, -0.125, -0.01)]
    board = bev(bx(-0.022, 0.022, -0.90, -0.34, -0.58, -0.12), 0.012)
    if emblem == "bread":
        em = f"sphere(0.15, segs=16, rings=10) | scale(0.28, 1.25, 0.75) | move{P3(0, -0.62, -0.35)} | {BREAD}"
    else:   # a barrel (inn): staves and two hoops
        em = (f"cyl(0.12, 0.28, segs=20, at={P3(0, -0.62, -0.35)}) | scale(0.3, 1, 1) | {WOOD}"
              f" | add({U([f'cyl(0.124, 0.025, segs=20, at={P3(0, -0.62, z)})' for z in (-0.44, -0.26)])} | scale(0.32, 1, 1) | {IRON})")
    return f"{U(iron)} | {IRON} | add({board} | {SIGNP}) | add({em})"
DEF("sign_bread", sign("bread"))
DEF("sign_barrel", sign("barrel"))

# ---- oriel (Erker): one room's bay on the upper floor, timber-framed with a window band, carried on a stepped stone
# corbel, under a small slate roof (origin: the storey's floor on the wall face; the body takes the house's plaster)
OR_W, OR_D, OR_H = 0.95, 0.60, 2.55
_ofw = [(-0.72, -0.10), (0.10, 0.72)]                       # front windows (x ranges)
_osw = (-0.46, -0.18)                                       # side windows (y range)
_oz = (0.95, 2.15)
DEF("oriel_wall", bx(-OR_W + 0.02, OR_W - 0.02, -OR_D, -0.01, 0.0, OR_H)
    + " | cut(" + U([bx(x0, x1, -OR_D - 0.1, -OR_D + 0.10, *_oz) for x0, x1 in _ofw]
                    + [bx(sx * OR_W - 0.12, sx * OR_W + 0.12, *_osw, *_oz) for sx in (-1, 1)]) + ")")
def oriel():
    rng = random.Random(41)
    T = lambda: rng.choice(TIMBER)
    yf0, yf1 = -OR_D - 0.05, -OR_D + 0.06                   # front timbers (proud of the plaster)
    xs0, xs1 = OR_W - 0.06, OR_W + 0.05                     # side timbers
    tm = [f"{bev(bx(-OR_W - 0.03, OR_W + 0.03, yf0, yf1, 0.002, 0.18))} | {T()}", f"{bev(bx(-OR_W - 0.03, OR_W + 0.03, yf0, yf1, OR_H - 0.18, OR_H))} | {T()}",
          f"{bev(bx(-0.09, 0.09, yf0, yf1, 0.18 + EPS, OR_H - 0.18 - EPS))} | {T()}"]
    for sx in (-1, 1):
        lo, hi = sorted((sx * (OR_W - 0.13), sx * (OR_W + 0.03)))
        tm.append(f"{bev(bx(lo, hi, yf0, yf1, 0.18 + EPS, OR_H - 0.18 - EPS))} | {T()}")             # front corner posts
        lo, hi = sorted((sx * (OR_W - 0.13 - EPS), sx * (0.09 + EPS)))
        for z0, z1 in ((_oz[0] - 0.12, _oz[0] + 0.012), (_oz[1] - 0.012, _oz[1] + 0.12)):
            tm.append(f"{bev(bx(lo, hi, yf0, yf1, z0, z1))} | {T()}")                                  # rails, cut at the middle post
        lo, hi = sorted((sx * xs0, sx * xs1))
        for z0, z1 in ((0.002, 0.18), (OR_H - 0.18, OR_H), (_oz[0] - 0.12, _oz[0] + 0.012), (_oz[1] - 0.012, _oz[1] + 0.12)):
            tm.append(f"{bev(bx(lo, hi, yf1 + EPS, -0.005, z0, z1))} | {T()}")                         # side sill, head, rails
    glaze = []
    fr = []
    for x0, x1 in _ofw:
        glaze.append(bx(x0 + 0.01, x1 - 0.01, -OR_D + 0.085, -OR_D + 0.095, _oz[0] + 0.01, _oz[1] - 0.01))
        fr += [bx(x0, x1, -OR_D + 0.06, -OR_D + 0.085, _oz[0], _oz[0] + 0.05), bx(x0, x1, -OR_D + 0.06, -OR_D + 0.085, _oz[1] - 0.05, _oz[1]),
               bx((x0 + x1) / 2 - 0.02, (x0 + x1) / 2 + 0.02, -OR_D + 0.06, -OR_D + 0.085, _oz[0] + 0.05, _oz[1] - 0.05),
               bx(x0 + EPS, (x0 + x1) / 2 - 0.02 - EPS, -OR_D + 0.06, -OR_D + 0.085, 1.70, 1.74), bx((x0 + x1) / 2 + 0.02 + EPS, x1 - EPS, -OR_D + 0.06, -OR_D + 0.085, 1.70, 1.74)]
    for sx in (-1, 1):
        lo, hi = sorted((sx * (OR_W - 0.095), sx * (OR_W - 0.085)))
        glaze.append(bx(lo, hi, _osw[0] + 0.01, _osw[1] - 0.01, _oz[0] + 0.01, _oz[1] - 0.01))
        lo, hi = sorted((sx * (OR_W - 0.085), sx * (OR_W - 0.06)))
        fr += [bx(lo, hi, _osw[0], _osw[1], _oz[0], _oz[0] + 0.05), bx(lo, hi, _osw[0], _osw[1], _oz[1] - 0.05, _oz[1])]
    steps_ = [bev(bx(-OR_W - 0.06, OR_W + 0.06, -OR_D - 0.08, 0.03, -0.20, 0.0), 0.02)]
    for i, (dw, dd, z0, z1) in enumerate(((0.16, 0.16, -0.42, -0.19), (0.36, 0.32, -0.62, -0.41), (0.56, 0.46, -0.80, -0.61))):
        steps_.append(bev(bx(-OR_W + dw, OR_W - dw, -OR_D + dd, 0.03, z0, z1), 0.02))
    t30 = math.tan(math.radians(30))
    ry0, rxh = -(OR_D + 0.10), OR_W + 0.10
    front = [(ry0, 0.0), (-0.005, 0.0), (-0.005, (-0.005 - ry0) * t30)]
    side = [(-rxh - 0.01 / t30, -0.01), (rxh + 0.01 / t30, -0.01), (0.0, rxh * t30)]
    roof = f"{px(front, -rxh - 0.2, rxh + 0.2)} | intersect({py(side, ry0 - 0.2, 0.2)}) | move(0, 0, {f(OR_H + 0.002)})"
    return (f"{U(tm)} | add({U(steps_)} | {STONE}) | add({roof} | {SLATE}) | add({U(fr)} | {FRAME}) | add({U(glaze)} | {GLASS})")
DEF("oriel", oriel())

# ---- stone corbel under a jetty (Kragstein), between the joists at a post (upper-floor frame: y = 0 upper face,
# ground floor face at y = JETTY)
DEF("jetty_console", px([(JETTY + 0.04, -0.21), (-0.03, -0.21), (-0.03, -0.33), (JETTY - 0.10, -0.60), (JETTY + 0.04, -0.60)], -0.14, 0.14)
    + f" | bevel(all, 0.02, segs=1) | {STONE}")

# ---- yard and garden: wattle fence (2 m, rods woven round four stakes), dry-stone wall (2 m), kitchen-garden bed,
# a draw well with a windlass under a little board roof (origins on the ground)
def fence_wattle(seed):
    rng = random.Random(seed)
    xs = (-0.75, -0.25, 0.25, 0.75)
    stakes = [f"cyl(0.035, 1.05, segs=8) | rot(0, {f(rng.uniform(-2, 2))}, 0) | move{P3(x, 0, 0.42)}" for x in xs]
    rods = []
    for i in range(8):
        z = 0.14 + i * 0.1
        ph = 1 if i % 2 else -1
        pts = [(-1.0, 0.0, z)] + [(x, ph * (0.045 if j % 2 == 0 else -0.045), z + rng.uniform(-0.012, 0.012)) for j, x in enumerate(xs)] + [(1.0, 0.0, z)]
        rods.append(f"tube([{', '.join(P3(*p) for p in pts)}], r=0.021)")
    return f"{U(stakes)} | {TIMBER[1]} | add({U(rods)} | {WOOD})"
DEF("fence_wattle_1", fence_wattle(3))
DEF("fence_wattle_2", fence_wattle(8))
def garden_wall(seed):
    rg = random.Random(seed)
    st = []
    for side in (-1, 1):
        for r in range(3):
            z0, z1 = r * 0.22, r * 0.22 + 0.22
            xs, x = [-1.0], -1.0 + (rg.uniform(0.2, 0.4) if r % 2 else rg.uniform(0.45, 0.7))
            while x < 0.72:
                xs.append(x); x += rg.uniform(0.38, 0.62)
            xs.append(1.0)
            for xa, xb in zip(xs, xs[1:]):
                yf = side * (0.215 + rg.uniform(-0.012, 0.012))
                lo, hi = sorted((yf, side * 0.10))
                dz = rg.uniform(-0.012, 0.012)
                st.append(bev(bx(xa + 0.008, xb - 0.008, lo, hi, z0 + 0.008 + max(dz, 0), z1 - 0.008 + min(dz, 0)), 0.03))
    xs, x = [-1.0], -1.0 + rg.uniform(0.3, 0.5)
    while x < 0.7:
        xs.append(x); x += rg.uniform(0.3, 0.5)
    xs.append(1.0)
    cap = [bev(bx(xa + 0.008, xb - 0.008, -0.245, 0.245, 0.665, 0.665 + rg.uniform(0.08, 0.11)), 0.03) for xa, xb in zip(xs, xs[1:])]
    return f"{U(st + cap)} | {FSTONE} | add({bx(-1, 1, -0.13, 0.13, 0.0, 0.67)} | {FMORTAR})"
DEF("garden_wall_1", garden_wall(5))
DEF("garden_wall_2", garden_wall(6))
def garden_bed(seed):
    rng = random.Random(seed)
    edge = [bx(-1.0, 1.0, -0.47, -0.43, 0, 0.16), bx(-1.0, 1.0, 0.43, 0.47, 0, 0.16), bx(-1.0, -0.96, -0.43 + EPS, 0.43 - EPS, 0, 0.16), bx(0.96, 1.0, -0.43 + EPS, 0.43 - EPS, 0, 0.16)]
    plants = [f"sphere({f(rng.uniform(0.11, 0.14))}, segs=10, rings=6) | scale(1.0, 1.0, 0.7) | move{P3(-0.72 + i * 0.36 + rng.uniform(-0.03, 0.03), y, 0.19)}"
              for y in (-0.2, 0.2) for i in range(5)]
    return f"{U(edge)} | {WOOD} | add({bx(-0.96 + EPS, 0.96 - EPS, -0.43 + EPS, 0.43 - EPS, 0, 0.12)} | {SOIL}) | add({U(plants)} | {LEAF})"
DEF("garden_bed", garden_bed(12))
def well():
    roof = [(-0.74, 2.60), (0.0, 3.13), (0.74, 2.60), (0.74, 2.53), (0.0, 3.06), (-0.74, 2.53)]
    stone = f"pipe(0.78, 0.56, 0.85, z0=0) | {FSTONE} | add(pipe(0.84, 0.54, 0.11, z0=0.84) | bevel(all, 0.025, segs=1) | {STONE})"
    timber = [bev(bx(sx * 0.92 - 0.07, sx * 0.92 + 0.07, -0.07, 0.07, 0, 2.94), 0.02) for sx in (-1, 1)]
    timber.append(bev(bx(-1.06, 1.06, -0.06, 0.06, 2.94 + EPS, 3.07), 0.02))
    iron = [f"cyl(0.025, 2.22, segs=10, axis=x, at=(0, 0, 1.5))", bx(1.04, 1.08, -0.02, 0.02, 1.16, 1.52), f"cyl(0.02, 0.2, segs=10, axis=x, at=(1.16, 0, 1.18))",
            f"cone(0.125, 0.135, 0.025, segs=16, z0=0.90, at=(0.1, 0, 0))", f"cone(0.145, 0.155, 0.025, segs=16, z0=1.06, at=(0.1, 0, 0))",
            bx(-0.05, 0.25, -0.01, 0.01, 1.13, 1.15)]
    wood = [f"cyl(0.085, 1.72, segs=16, axis=x, at=(0, 0, 1.5))", f"cone(0.12, 0.15, 0.26, segs=16, z0=0.86, at=(0.1, 0, 0))",
            px(roof, -1.15, 1.15)]
    return (f"{stone} | add(cyl(0.555, 0.04, segs=32, z0=0.30) | {WATER}) | add({U(timber)} | {TIMBER[0]}) | add({U(wood)} | {WOOD})"
            f" | add({U(iron)} | {IRON}) | add(cyl(0.012, 0.31, segs=8, at=(0.1, 0, 1.27)) | {ROPE})")
DEF("well", well())

# ================================================================ levels of detail
# FK_LOD=1 / 2 writes facade_kit_defs_l1 / _l2.sculta: the same pieces (names + _l1 / _l2) for middle and far views.
# Every bevel goes, curves get fewer segments, and the busiest pieces are drawn plain: shutters as two flat leaves,
# flower boxes as a box and a mound, door leaves without boards or iron, foundations and dry-stone walls as blocks.
# Pieces too small to read from far away are not placed at all at the far level (Scene.text: DROP).
def redef(name, expr):
    for i, d in enumerate(DEFS):
        if d.startswith(f"def {name}() = "):
            DEFS[i] = f"def {name}() = {expr}"
            return
    raise KeyError(name)
if LOD:
    _lw, _lt = 0.45, 0.045
    for _nm, _ang in (("win_shutters_1", 12), ("win_shutters_2", 19)):
        redef(_nm, f"({bx(0, _lw, -_lt, 0, 0.01, WIN_H - 0.01)}) | rot(0, 0, {f(-_ang)}) | move({f(W2)}, 0, 0) | mirror(x)")
    for _nm, _cols in (("win_box_1", ["pink", "white"]), ("win_box_2", ["red", "yellow"]), ("win_box_3", ["lilac", "white", "pink"])):
        _fl = {}
        for _i, _x in enumerate((-0.3, 0.0, 0.3)):
            _fl.setdefault(_cols[_i % len(_cols)], []).append(f"sphere(0.07, segs=5, rings=3) | move{P3(_x, -0.2, 0.03)}")
        redef(_nm, f"{bx(-0.5, 0.5, -0.30, -0.075, -0.27, -0.07)} | {WOOD}"
                   f" | add(sphere(0.2, segs=6, rings=3) | scale(2.3, 0.55, 0.4) | move{P3(0, -0.19, -0.07)} | {LEAF})"
                   + "".join(f" | add({U(v)} | {M('flower_' + c, FLOWER[c])})" for c, v in _fl.items()))
    for _nm in ("gf_found_1", "gf_found_2"):
        redef(_nm, f"{bx(-1, 1, -0.115, WT, -FOUND_D, 0.0)} | {FSTONE}")
    redef("gf_found_corner", f"{bx(-0.14, 0.30, -0.14, 0.30, -FOUND_D, 0.0)} | {FSTONE}")
    for _nm in ("garden_wall_1", "garden_wall_2"):
        redef(_nm, px([(-0.215, 0.0), (0.215, 0.0), (0.215, 0.665), (0.245, 0.665), (0.245, 0.76), (-0.245, 0.76), (-0.245, 0.665), (-0.215, 0.665)], -1, 1) + f" | {FSTONE}")
    for _nm in ("fence_wattle_1", "fence_wattle_2"):
        redef(_nm, f"{U([bx(_x - 0.035, _x + 0.035, -0.035, 0.035, -0.05, 0.95) for _x in (-0.75, -0.25, 0.25, 0.75)])} | {TIMBER[1]}"
                   f" | add({bx(-1, 1, -0.02, 0.02, 0.10, 0.88)} | {WOOD})")
    redef("gf_door_leaf", f"{py(arch(DR, DZS, 0.0), 0.10, 0.17)} | {DOOR}")
    redef("gf_gate_leaf", f"{py(arch(GR, GZS, 0.0), 0.10, 0.17)} | {DOOR}")
    redef("lantern", f"{bx(-0.018, 0.018, -0.46, -0.02, 0.03, 0.066)} | {IRON} | add({bx(-0.068, 0.068, -0.488, -0.352, -0.34, -0.09)} | {LAMP})")
    redef("shop_fittings", f"{bx(-SH_X - 0.01, SH_X + 0.01, 0.24, 0.29, SH_Z0 - 0.01, SH_Z1 + 0.01)} | {INTERIOR}")
    for _nm in ("sign_bread", "sign_barrel"):
        redef(_nm, f"{bx(-0.016, 0.016, -0.95, -0.01, -0.016, 0.016)} | {IRON} | add({bx(-0.022, 0.022, -0.90, -0.34, -0.58, -0.12)} | {SIGNP})")
    def _hoist_l(zc, zh):
        z0b, yr = zc - 0.09, -1.18
        zw = z0b - 0.17
        return (f"{bx(-0.09, 0.09, -1.25, 0.32, z0b, zc + 0.09)} | {TIMBER[1]}"
                f" | add(cyl(0.014, {f(zw - zh + 0.15)}, segs=4, at={P3(0, yr, (zw + zh - 0.15) / 2)}) | {ROPE})"
                f" | add(sphere(0.2, segs=6, rings=4) | scale(0.85, 0.65, 1.25) | move{P3(0, yr, zh - 0.36)} | {SACK})")
    redef("hoist", _hoist_l(HB_ZC, -1.45))
    redef("hoist_gable", _hoist_l(lg_beam_z(4.0), -1.6))
    redef("hoist_gable6", _hoist_l(lg_beam_z(3.0), -1.6))
    _a = LD_W / 2
    for _nm, _z0, _z1 in (("loading_door", LD_Z0, LD_Z1), ("loading_door_tall", 0.20, LG_Z1)):
        redef(_nm, f"{U([bx(-_a + 0.005, -0.005, 0.03, 0.08, _z0 + 0.005, _z1 - 0.005), bx(0.005, _a - 0.005, 0.03, 0.08, _z0 + 0.005, _z1 - 0.005)])} | {DOOR}")
    if LOD >= 2:
        _fw = 0.07                                  # the white frame stays (it is what reads from afar), without the cross bars
        _fr = py([(-W2, 0), (W2, 0), (W2, WIN_H - 0.004), (-W2, WIN_H - 0.004)], 0.05, 0.12,
                 holes=[[(-W2 + _fw, _fw), (W2 - _fw, _fw), (W2 - _fw, WIN_H - _fw), (-W2 + _fw, WIN_H - _fw)]]) + f" | {FRAME}"
        _gl = f"{bx(-W2 + _fw + 0.002, W2 - _fw - 0.002, 0.09, 0.10, _fw + 0.002, WIN_H - _fw - 0.002)} | {GLASS}"
        redef("win_frame", f"{_fr} | add({_gl}) | add({bx(-W2 - 0.08, W2 + 0.08, -0.11, 0.12, -0.045, 0.012)} | {FRAME})")
        redef("win_frame_bare", f"{_fr} | add({_gl})")
    redef("garden_bed", f"{bx(-1.0, 1.0, -0.47, 0.47, 0, 0.12)} | {SOIL}"
                        f" | add({U([f'sphere(0.14, segs=6, rings=3) | scale(6.0, 1.3, 0.7) | move{P3(0, _y, 0.16)}' for _y in (-0.2, 0.2)])} | {LEAF})")
    def _plain(e):
        e = re.sub(r"\s*\|\s*bevel\([^()]*\)", "", e)
        e = re.sub(r"segs=(\d+)", lambda m: f"segs={max(4, int(m.group(1)) // (2 if LOD == 1 else 3))}", e)
        return re.sub(r"rings=(\d+)", lambda m: f"rings={max(3, int(m.group(1)) // 2)}", e)
    DEFS[:] = [_plain(d) for d in DEFS]
    _names = sorted({m for d in DEFS for m in re.findall(r"^def (\w+)\(", d, re.M)}, key=len, reverse=True)
    _pat = re.compile(r"\b(" + "|".join(_names) + r")\(")
    DEFS[:] = [_pat.sub(lambda m_: m_.group(1) + f"_l{LOD}(", d) for d in DEFS]
    open(f"{OUT}/facade_kit_defs_l{LOD}.sculta", "w").write(f"# Facade kit, level of detail {LOD}.\n\n" + "\n\n".join(DEFS) + "\n")
    raise SystemExit
open(f"{OUT}/facade_kit_defs.sculta", "w").write(
    "# Facade kit v1 (shape). Grid 2 m x 3 m storeys; outer face on y = 0 facing -y.\n\n" + "\n\n".join(DEFS) + "\n")

# ================================================================ placement
# pieces not placed at a level of detail: hidden under others, or too small to read from that far
DROP = {1: re.compile(r"^roof_.*_bed(_|$)|^dormer_bed|^dormer_valley_bed"),
        2: re.compile(r"^roof_.*_bed(_|$)|^dormer_bed|^dormer_valley_bed|^roof_.*(courses|brackets)|^dormer_courses"
                      r"|^win_box_|^lantern$|^sign_|^hoist|^shop_fittings$|^jetty_(joists|console)$|^gf_steps$")}
class Scene:
    def __init__(self):
        self.locals, self.inst, self.parts, self.meta = {}, {}, [], {}
        self.zoff = 0.0                     # floor height of the house being placed (raised on a foundation)
        self.rdz = 0.0                      # roof height offset: -SH for a one-storey house
        self.bid = None                     # the building being placed: its pieces go in group <bid>_facade, with lower levels
    def loc(self, piece, mat=None, mirror=False):
        name = "_" + piece + ("_" + mat[0] if mat else "") + ("_m" if mirror else "")
        if name not in self.locals:
            e = f"{piece}()"
            if mirror: e += " | scale(-1, 1, 1)"
            if mat: e += f" | {mat[1]}"
            self.locals[name] = e
            self.meta[name] = (piece, mat, mirror)
        return name
    def put(self, local, x, y, z, rz=0.0, ry=0.0, group=None):
        if group is None and self.bid: group = f"{self.bid}_facade"
        self.inst.setdefault((local, group), []).append((P3(x, y, z + self.zoff), P3(0, ry, rz)))
    def text(self, lods=()):
        """the scene: prototypes, then their placements; with lods=(1, 2) every building's pieces are placed again from
        the simplified sets, in groups lod1/<group> and lod2/<group> (props outside the buildings keep one level)"""
        out = [f"{k} = {v}" for k, v in self.locals.items()]
        lines = []
        for i, ((loc, grp), v) in enumerate(self.inst.items()):
            # one inst() per piece and group; each gets its own name (copies of one piece in two groups would share a name
            # and the later call would replace the earlier one)
            g = f', group="{grp}", name="p{i}"' if grp else ""
            lines.append(f"i{i}{loc} = inst({loc}, at=[{', '.join(a for a, _ in v)}], rot=[{', '.join(r for _, r in v)}]{g})")
        for lv in lods:
            done = set()
            for i, ((loc, grp), v) in enumerate(self.inst.items()):
                piece, mat, mirror = self.meta[loc]
                if not grp or DROP[lv].search(piece): continue
                l2 = f"{loc}_l{lv}"
                if l2 not in done:
                    done.add(l2)
                    out.append(f"{l2} = {piece}_l{lv}()" + (" | scale(-1, 1, 1)" if mirror else "") + (f" | {mat[1]}" if mat else ""))
                lines.append(f"j{lv}_{i}{loc} = inst({l2}, at=[{', '.join(a for a, _ in v)}], rot=[{', '.join(r for _, r in v)}], "
                             f"group=\"lod{lv}/{grp}\", name=\"q{lv}_{i}\")")
        return "\n".join(out + lines + self.parts) + "\n"
    def scripts(self, lods, defs, limit=3800):
        """the scene as several scripts, each under Sculta's statement limit: one or more per level of detail, each with
        that level's definitions, the prototypes it places and its placements (the shared parts go with level 0).
        defs: {level: text of the definitions}. Build each and merge the files (pack_model.py)."""
        texts = []
        for lv in (0,) + tuple(lods):
            dtext = defs[lv]
            budget = limit - dtext.count("\ndef ") - 2
            entries = []
            for i, ((loc, grp), v) in enumerate(self.inst.items()):
                at = f"at=[{', '.join(a for a, _ in v)}], rot=[{', '.join(r for _, r in v)}]"
                if lv == 0:
                    g = f', group="{grp}", name="p{i}"' if grp else ""
                    entries.append((loc, self.locals[loc], f"i{i}{loc} = inst({loc}, {at}{g})"))
                else:
                    piece, mat, mirror = self.meta[loc]
                    if not grp or DROP[lv].search(piece): continue
                    l2 = f"{loc}_l{lv}"
                    expr = f"{piece}_l{lv}()" + (" | scale(-1, 1, 1)" if mirror else "") + (f" | {mat[1]}" if mat else "")
                    entries.append((l2, expr, f"j{lv}_{i}{loc} = inst({l2}, {at}, group=\"lod{lv}/{grp}\", name=\"q{lv}_{i}\")"))
            parts = list(self.parts) if lv == 0 else []
            chunk, locs, used = [], {}, len(parts)
            def flush():
                texts.append(dtext + "\n" + "\n".join(f"{k} = {v}" for k, v in locs.items()) + "\n" + "\n".join(chunk) + "\n"
                             + ("\n".join(parts) + "\n" if parts else ""))
            for name, expr, line in entries:
                need = 1 + (name not in locs)
                if used + need > budget and chunk:
                    flush(); chunk, locs, used, parts = [], {}, 0, []
                if name not in locs: locs[name] = expr
                chunk.append(line); used += need
            if chunk or parts: flush()
        return texts

def rotv(lx, ly, rz):
    c, s = math.cos(math.radians(rz)), math.sin(math.radians(rz))
    return lx * c - ly * s, lx * s + ly * c

def plaster(c): return (c, M("plaster_" + c, PLASTER[c], 0.95))
def shutter(c): return (c, M("shutter_" + c, SHUTTER[c], 0.7))

def put_window(S, rng, x, y, z, rz, gf, shut, box):
    S.put(S.loc("win_frame_bare" if gf else "win_frame"), x, y, z, rz)
    if shut:
        dx, dy = rotv(0, -0.055 if gf else -0.065, rz)
        S.put(S.loc(f"win_shutters_{rng.choice((1, 2))}", shutter(shut)), x + dx, y + dy, z, rz)
    if box:
        dx, dy = rotv(0, -0.05 if gf else 0.0, rz)
        S.put(S.loc(f"win_box_{box}"), x + dx, y + dy, z - (0.08 if gf else 0.0), rz)

def wall_run(S, rng, p0, p1, storey, mods, plast, shut=None, setback=0.0, jetty=False, found=False):
    """mods: list of kinds per 2 m module: ht: plain/brace/brace_m/cross/window, gf: gplain/gwindow/gdoor.
    A window kind may end with '+N' to add flower box N; a door with '+L' adds a lantern on its right."""
    (x0, y0), (x1, y1) = p0, p1
    L = math.hypot(x1 - x0, y1 - y0)
    n = int(round(L / MW))
    assert len(mods) == n, (mods, n)
    dx, dy = (x1 - x0) / L, (y1 - y0) / L
    rz = math.degrees(math.atan2(dy, dx))
    ox, oy = dy, -dx
    z = storey * SH
    for i, m in enumerate(mods):
        kind, _, extra = m.partition("+")
        cx = x0 + dx * (1 + 2 * i) - ox * setback
        cy = y0 + dy * (1 + 2 * i) - oy * setback
        if kind.startswith("g"):
            k = kind[1:]
            S.put(S.loc(f"gf_{k}_wall", plaster(plast)), cx, cy, z, rz)
            S.put(S.loc(f"gf_{k}_stone"), cx, cy, z, rz)
            if found:
                S.put(S.loc(f"gf_found_{rng.choice((1, 2))}"), cx, cy, z, rz)
                if k == "door" and S.zoff >= 0.3:
                    S.put(S.loc("gf_steps"), cx, cy, z, rz)
            if k == "window":
                put_window(S, rng, cx, cy, z + GF_SILL, rz, True, shut, int(extra) if extra.isdigit() else None)
            if k == "shop":
                S.put(S.loc("shop_boards", shutter(shut)), cx, cy, z, rz)
                S.put(S.loc("shop_fittings"), cx, cy, z, rz)
            if k == "gate":
                S.put(S.loc("gf_gate_leaf"), cx, cy, z, rz)
            if k == "door":
                S.put(S.loc("gf_door_leaf"), cx, cy, z, rz)
                if extra in ("L", "M"):
                    lx, ly = rotv(0.95 if extra == "L" else -0.95, 0, rz)
                    S.put(S.loc("lantern"), cx + lx, cy + ly, z + 2.25, rz)
        else:
            mir = kind.endswith("_m")
            k = kind[:-2] if mir else kind
            S.put(S.loc(f"ht_{k}_wall", plaster(plast)), cx, cy, z, rz)
            S.put(S.loc(f"ht_{k}_timber_{rng.choice((1, 2))}", mirror=mir), cx, cy, z, rz)
            if k == "window":
                put_window(S, rng, cx, cy, z + HT_SILL, rz, False, shut, int(extra) if extra.isdigit() else None)
            if jetty:
                S.put(S.loc("jetty_joists"), cx, cy, z, rz)           # in this storey's own frame (its setback)
    if not kind.startswith("g"):
        for k in range(1, n):
            S.put(S.loc("ht_post"), x0 + dx * 2 * k - ox * setback, y0 + dy * 2 * k - oy * setback, z, rz, rng.uniform(-0.7, 0.7))

def corners(S, pts, storey, piece, inner=None):
    """corner pieces on a footprint given counter-clockwise: outside corners get `piece`, inside ones `inner`"""
    for k in range(len(pts)):
        (px_, py_), (ax, ay), (bx_, by_) = pts[k - 1], pts[k], pts[(k + 1) % len(pts)]
        turn = (ax - px_) * (by_ - ay) - (ay - py_) * (bx_ - ax)
        pc = piece if turn > 0 else inner
        if pc: S.put(S.loc(pc), ax, ay, storey * SH, math.degrees(math.atan2(by_ - ay, bx_ - ax)))

def gable(S, rng, p0, p1, z, plast, shut, box, span=8):
    mx, my = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
    rz = math.degrees(math.atan2(p1[1] - p0[1], p1[0] - p0[0]))
    sz = "" if span == 8 else "6"
    S.put(S.loc("gable_wall_ht" + sz, plaster(plast)), mx, my, z, rz)
    S.put(S.loc("gable_timber_ht" + sz), mx, my, z, rz)
    put_window(S, rng, mx, my, z + GSILL, rz, False, shut, box)

# ---------------------------------------------------------------- roof pieces (from roof kit v2)
RZ = 2 * SH - SEAT
ROOFC = {'orange': '(0.94, 0.52, 0.24)', 'blue': '(0.30, 0.50, 0.82)', 'green': '(0.42, 0.62, 0.45)', 'brown': '(0.60, 0.43, 0.30)',
         'terracotta': '(0.86, 0.48, 0.30)', 'red': '(0.80, 0.38, 0.30)', 'ochre': '(0.86, 0.62, 0.36)'}
WOODR = 'mat("wood", color=(0.47, 0.31, 0.20), roughness=0.8)'
EXTRAS = {"roof_run_trim": ["roof_run_bed"], "roof_gable_trim": ["roof_gable_bed"], "roof_corner_trim": ["roof_corner_trim_y", "roof_corner_bed", "roof_corner_cap", "roof_corner_cap_bed", "roof_corner_valleys", "roof_corner_valley_bed"],
          "roof_tee_trim": ["roof_tee_trim_w", "roof_tee_bed", "roof_tee_cap", "roof_tee_cap_bed", "roof_tee_valleys", "roof_tee_valley_bed"], "roof_run_2_trim": ["roof_run_2_bed"],
          "roof_hip_trim": ["roof_hip_bed", "roof_hip_cap", "roof_hip_cap_bed"], "dormer_trim": ["dormer_bed", "dormer_valleys", "dormer_valley_bed"],
          "roof_kwalm_trim": ["roof_kwalm_bed", "roof_kwalm_hips", "roof_kwalm_hip_bed", "roof_kwalm_cap", "roof_kwalm_cap_bed"],
          "roof_zwerch_trim": ["roof_zwerch_bed", "roof_zwerch_trim_w", "roof_zwerch_bed_w", "roof_zwerch_valleys", "roof_zwerch_valley_bed"]}
def roof_part(S, group, piece, x, y, rz, col, kind):
    """one roof-kit piece; a row of ridge/hip tiles also brings its bed (and the hip its apex cap), same material"""
    base, suf = (piece[:-3], "_s6") if piece.endswith("_s6") else (piece, "")
    mk = ("wood", WOODR) if kind == 'brackets' else ((f"{col}_trim" if kind == "trim" else col),
                                                     f'mat("roof_{col}{"_trim" if kind == "trim" else ""}", color={ROOFC[col]}, roughness=0.6)')
    for pc in [piece] + ([e + suf for e in EXTRAS.get(base, [])] if kind == 'trim' else []):
        S.put(S.loc(pc, mk), x, y, RZ + S.rdz, rz, group=group)
# roof modules: slab, tile rows, ridge/hip tiles (with their beds and caps), woodwork
RUN = ("roof_run", ["roof_run_courses"], "roof_run_trim", ["roof_run_brackets"])
RUN_V = ("roof_run_v", ["roof_run_v_courses"], "roof_run_trim", ["roof_run_v_brackets"])
RUN2 = ("roof_run_2", ["roof_run_2_courses"], "roof_run_2_trim", ["roof_run_2_brackets"])
RUN2_VN = ("roof_run_2_vn", ["roof_run_2_vn_courses"], "roof_run_2_trim", ["roof_run_2_vn_brackets"])
RUN2_VNM = ("roof_run_2_vnm", ["roof_run_2_vnm_courses"], "roof_run_2_trim", ["roof_run_2_vnm_brackets"])
GABLE = ("roof_gable_end", ["roof_gable_courses"], "roof_gable_trim", ["roof_gable_wood"])
HIP = ("roof_hip_end", ["roof_hip_courses_side", "roof_hip_courses_end"], "roof_hip_trim", ["roof_hip_brackets"])
KWALM = ("roof_kwalm", ["roof_kwalm_courses_side", "roof_kwalm_courses_end"], "roof_kwalm_trim", ["roof_kwalm_brackets", "roof_kwalm_wood"])
ZWERCH = ("roof_zwerch", ["roof_zwerch_courses", "roof_zwerch_courses_w"], "roof_zwerch_trim", ["roof_zwerch_brackets", "roof_zwerch_wood"])
TEE = ("roof_tee", ["roof_tee_courses"], "roof_tee_trim", ["roof_tee_brackets"])
CORNER = ("roof_corner", ["roof_corner_courses"], "roof_corner_trim", [])
def roof_mod(S, g, x, y, rz, col, mod, sfx=""):
    slab, courses, trim, wood = mod
    roof_part(S, g + "_roof", slab + sfx, x, y, rz, col, 'roof')
    for c in courses: roof_part(S, g + "_tiles", c + sfx, x, y, rz, col, 'roof')
    roof_part(S, g + "_trim", trim + sfx, x, y, rz, col, 'trim')
    for w in wood: roof_part(S, g + "_brackets", w + sfx, x, y, rz, col, 'brackets')
def kgable(S, rng, p0, p1, z, plast, span=8):
    """a half-hip's gable wall: stops under the small hip; its window (attic: no shutters) under the top plate"""
    mx, my = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
    rz = math.degrees(math.atan2(p1[1] - p0[1], p1[0] - p0[0]))
    sz = "" if span == 8 else "6"
    S.put(S.loc("kgable_wall_ht" + sz, plaster(plast)), mx, my, z, rz)
    S.put(S.loc("kgable_timber_ht" + sz), mx, my, z, rz)
    put_window(S, rng, mx, my, z + GSILL, rz, False, None, None)
def zgable(S, x, y, z, rz, plast):
    """the cross gable's wall over the eaves wall: loading door, hoist beam with pulley, rope and a sack"""
    S.put(S.loc("zgable_wall", plaster(plast)), x, y, z, rz)
    for pc in ("zgable_timber", "loading_door", "hoist"):
        S.put(S.loc(pc), x, y, z, rz)
def lgable(S, p0, p1, z, plast, span=8):
    """a merchant's gable on the street: loading door at the attic floor, hoist beam under the apex"""
    mx, my = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
    rz = math.degrees(math.atan2(p1[1] - p0[1], p1[0] - p0[0]))
    sz = "" if span == 8 else "6"
    S.put(S.loc("gable_load_wall" + sz, plaster(plast)), mx, my, z, rz)
    for pc in ("gable_load_timber" + sz, "loading_door_tall", "hoist_gable" + sz):
        S.put(S.loc(pc), mx, my, z, rz)
def oriel(S, x, y, z, rz, plast):
    S.put(S.loc("oriel_wall", plaster(plast)), x, y, z, rz)
    S.put(S.loc("oriel"), x, y, z, rz)
CHZ = RZ + 5.888 - 1.9 * TAN - 0.6                         # a chimney's foot, 1.9 m off the ridge of an 8 m roof

# ================================================================ houses
# Central European town, c. 1450-1700: ground floors of stone (plastered, with dressed stone at corners, doors and
# windows), timber-framed floors above, roofs steep with the gable as the show front. Windows stand in vertical axes
# over the openings below; the living room (Stube) gets the window band on the street; attic gables get plain, small
# windows (unheated store rooms). Flower boxes and lanterns only where someone would tend or need them.
def build_classic(H):
    """the five hand-placed houses A-E (bakery, store house, L-house, cottage, inn) and the street between them"""
    rng = random.Random(5)
    H.bid = "a"
    # House A: a merchant's house with a bakery: gable to the street, the upper floor jettied over the street on stone
    # corbels. Street front: window, door, the shop opening (counter let down, awning up), window; the guild sign hangs
    # between the upper windows; the Stube's two middle windows have flower boxes. Back door to the yard.
    A = [(-16, -6), (-8, -6), (-8, 6), (-16, 6)]
    wall_run(H, rng, A[0], A[1], 0, ["gwindow", "gdoor", "gshop", "gwindow"], "peach", "green", setback=JETTY)
    wall_run(H, rng, A[1], A[2], 0, ["gplain", "gwindow", "gplain", "gplain", "gwindow", "gplain"], "peach", "green")
    wall_run(H, rng, A[2], A[3], 0, ["gplain", "gdoor", "gwindow", "gplain"], "peach", "green")
    wall_run(H, rng, A[3], A[0], 0, ["gplain", "gwindow", "gplain", "gplain", "gwindow", "gplain"], "peach", "green")
    wall_run(H, rng, A[0], A[1], 1, ["window", "window+1", "window+1", "window"], "cream", "green", jetty=True)
    wall_run(H, rng, A[1], A[2], 1, ["brace", "window", "plain", "cross", "window", "brace_m"], "cream", "green")
    wall_run(H, rng, A[2], A[3], 1, ["plain", "window", "window", "plain"], "cream", "green")
    wall_run(H, rng, A[3], A[0], 1, ["brace", "window", "cross", "plain", "window", "brace_m"], "cream", "green")
    corners(H, A, 0, "gf_quoins")
    corners(H, A, 1, "ht_corner_post")
    for x in (-14, -12, -10):                                   # corbels at the posts between the corner piers
        H.put(H.loc("jetty_console"), x, -6, SH, 0)
    H.put(H.loc("sign_bread"), -12, -6, SH + 0.62, 0)
    gable(H, rng, A[0], A[1], 2 * SH, "cream", None, None)
    gable(H, rng, A[2], A[3], 2 * SH, "cream", None, None)
    for y in (-4, 0, 4): roof_mod(H, "a", -12, y, 90, 'orange', RUN)
    for y, r in ((-6, -90), (6, 90)): roof_mod(H, "a", -12, y, r, 'orange', GABLE)
    H.parts.append(f"a_chimney = chimney() | rot(0, 0, 90) | move(-13.9, 3.0, {f(CHZ)})")

    H.bid = "b"
    # House B: a merchant's store house, eaves to the street; the attic is the store, so a cross gable (Zwerchhaus) on the
    # street side carries the loading door and the hoist beam; a cart gate below, the house door further along. Gable
    # west, hip east.
    B = [(0, -4), (12, -4), (12, 4), (0, 4)]
    wall_run(H, rng, B[0], B[1], 0, ["gwindow", "ggate", "gplain", "gplain", "gdoor", "gwindow"], "butter", "red")
    wall_run(H, rng, B[1], B[2], 0, ["gplain", "gwindow", "gwindow", "gplain"], "butter", "red")
    wall_run(H, rng, B[2], B[3], 0, ["gplain", "gwindow", "gdoor", "gplain", "gwindow", "gplain"], "butter", "red")
    wall_run(H, rng, B[3], B[0], 0, ["gplain", "gwindow", "gwindow", "gplain"], "butter", "red")
    wall_run(H, rng, B[0], B[1], 1, ["window", "window", "window", "brace", "window+2", "window"], "cream", "red")
    wall_run(H, rng, B[1], B[2], 1, ["brace", "window", "window", "brace_m"], "cream", "red")
    wall_run(H, rng, B[2], B[3], 1, ["plain", "window", "brace", "brace_m", "window", "plain"], "cream", "red")
    wall_run(H, rng, B[3], B[0], 1, ["brace", "window", "window", "brace_m"], "cream", "red")
    corners(H, B, 0, "gf_quoins")
    corners(H, B, 1, "ht_corner_post")
    gable(H, rng, B[3], B[0], 2 * SH, "cream", None, None)
    zgable(H, 4, -4, 2 * SH, 0, "cream")
    roof_mod(H, "b", 0, 0, 180, 'blue', GABLE)
    roof_mod(H, "b", 4, 0, 0, 'blue', ZWERCH)
    roof_mod(H, "b", 8, 0, 0, 'blue', HIP)
    H.parts.append(f"b_chimney = chimney() | move(6.5, 1.9, {f(CHZ)})")

    H.bid = "c"
    # House C: the L, a well-off household, raised on a stone base with steps to its doors. The street gable's upper
    # floor has an oriel (Erker) on a stepped stone corbel: the Stube's bay window looking up and down the street.
    CX, CY = 24.0, 2.0
    Cp = [(CX - 4, CY - 8), (CX + 4, CY - 8), (CX + 4, CY + 4), (CX - 8, CY + 4), (CX - 8, CY - 4), (CX - 4, CY - 4)]
    gf_c = [["gwindow", "gplain", "gplain", "gdoor"], ["gplain", "gwindow", "gplain", "gwindow", "gplain", "gwindow"],
            ["gplain", "gwindow", "gplain", "gplain", "gwindow", "gplain"], ["gplain", "gwindow", "gwindow", "gplain"],
            ["gwindow", "gplain"], ["gdoor", "gplain"]]
    ht_c = [["window", "plain", "plain", "window"], ["brace", "window", "plain", "window", "cross", "brace_m"],
            ["plain", "window", "brace_m", "brace", "window", "plain"], ["brace", "window", "window", "brace_m"],
            ["window", "brace_m"], ["window", "brace_m"]]
    H.zoff = 0.6
    for k in range(6):
        wall_run(H, rng, Cp[k], Cp[(k + 1) % 6], 0, gf_c[k], "cream", "blue", found=True)
        wall_run(H, rng, Cp[k], Cp[(k + 1) % 6], 1, ht_c[k], "peach", "blue")
    corners(H, Cp, 0, "gf_quoins")
    corners(H, Cp, 1, "ht_corner_post", "ht_inner_post")
    corners(H, Cp, 0, "gf_found_corner")
    oriel(H, CX, CY - 8, SH, 0, "peach")
    gable(H, rng, (CX - 4, CY - 8), (CX + 4, CY - 8), 2 * SH, "peach", None, None)       # south, on the street
    gable(H, rng, (CX + 4, CY - 4), (CX + 4, CY + 4), 2 * SH, "peach", None, None)       # east
    gable(H, rng, (CX + 4, CY + 4), (CX - 4, CY + 4), 2 * SH, "peach", None, None)       # north
    gable(H, rng, (CX - 8, CY + 4), (CX - 8, CY - 4), 2 * SH, "peach", None, None)       # west
    roof_mod(H, "c", CX, CY, 90, 'green', CORNER)
    for x, y, rz in ((CX, CY - 6, 90), (CX - 6, CY, 0)):        # one run on each wing, its +x end against the corner
        roof_mod(H, "c", x, y, rz, 'green', RUN_V)
    for x, y, rz in ((CX, CY - 8, -90), (CX - 8, CY, 180)):     # the wings' end gables
        roof_mod(H, "c", x, y, rz, 'green', GABLE)
    for x, y, rz in ((CX, CY + 4, 90), (CX + 4, CY, 0)):        # woodwork on the corner's own gables
        roof_part(H, "c_brackets", "roof_gable_wood", x, y, rz, 'green', 'brackets')
    H.parts.append(f"c_chimney = chimney() | move({f(CX - 6.4)}, {f(CY + 1.9)}, {f(CHZ + H.zoff)})")
    H.zoff = 0.0

    # ---- across the street (fronts face north, toward it)
    H.bid = "d"
    # House D: a one-storey cottage with half-hips (Krüppelwalm) at both ends: the small hips take the weather off the
    # gable tops, the gables below still light the attic. Door to the street, a side door into the kitchen garden.
    Dp = [(-9, -18.5), (-3, -18.5), (-3, -12.5), (-9, -12.5)]
    for k, mods in enumerate([["gwindow", "gplain", "gwindow"], ["gplain", "gwindow", "gplain"],
                              ["gwindow+1", "gdoor", "gwindow"], ["gplain", "gdoor", "gwindow"]]):
        wall_run(H, rng, Dp[k], Dp[(k + 1) % 4], 0, mods, "mint", "red")
    corners(H, Dp, 0, "gf_quoins")
    kgable(H, rng, (-3, -12.5), (-9, -12.5), SH, "mint", span=6)
    kgable(H, rng, (-9, -18.5), (-3, -18.5), SH, "mint", span=6)
    H.rdz = -SH
    roof_mod(H, "d", -6, -12.5, 90, 'brown', KWALM, "_s6")
    roof_mod(H, "d", -6, -15.5, 90, 'brown', RUN2, "_s6")
    roof_mod(H, "d", -6, -18.5, -90, 'brown', KWALM, "_s6")
    H.rdz = 0.0
    H.parts.append(f"d_chimney = chimney() | rot(0, 0, 90) | move(-7.4, -15.5, {f(RZ - SH + 3.6 * TAN - 1.4 * TAN - 0.6)})")
    H.bid = None                                              # garden, yard and well: props, one level
    # the kitchen garden west of the cottage: wattle fence round three sides (the street side open in the middle for a
    # gate), three beds, a path left clear in front of the side door
    for i, x in enumerate((-14, -10)):
        H.put(H.loc(f"fence_wattle_{1 + i % 2}"), x, -12.6, 0, 0)
    for i, y in enumerate((-13.5, -15.5, -17.5)):
        H.put(H.loc(f"fence_wattle_{1 + (i + 1) % 2}"), -15, y, 0, 90)
    for i, x in enumerate((-14, -12, -10)):
        H.put(H.loc(f"fence_wattle_{1 + i % 2}"), x, -18.4, 0, 0)
    for y in (-13.8, -15.5, -17.2):
        H.put(H.loc("garden_bed"), -12.8, y, 0, 0)
    # the courtyard between the cottage and the inn: a shared draw well, a dry-stone wall closing the back
    H.put(H.loc("well"), 2.5, -16.5, 0, 0)
    for i, x in enumerate((-1.5, 0.5, 2.5, 4.5, 6.5)):
        H.put(H.loc(f"garden_wall_{1 + i % 2}"), x, -21.5, 0, 0)

    H.bid = "e"
    # House E: the inn, a T. Main wing along the street side (gable west, half-hip east over the yard), a wing to the
    # street with the entrance in its gable: the inn's sign (a barrel) on an iron arm beside the door, a lantern on the
    # other side; guest rooms in the attic, so a dormer on the main roof's street slope.
    Ep = [(8, -24.5), (24, -24.5), (24, -16.5), (18, -16.5), (18, -12.5), (10, -12.5), (10, -16.5), (8, -16.5)]
    gf_e = [["gplain", "gwindow", "gplain", "gwindow", "gdoor", "gplain", "gwindow", "gplain"], ["gplain", "gwindow", "gwindow", "gplain"],
            ["gwindow", "gplain", "gwindow"], ["gwindow", "gplain"], ["gwindow", "gdoor+M", "gwindow", "gwindow"],
            ["gplain", "gwindow"], ["gwindow"], ["gplain", "gwindow", "gwindow", "gplain"]]
    ht_e = [["brace", "window", "plain", "window", "window", "plain", "window", "brace_m"], ["brace", "window", "window", "brace_m"],
            ["window", "cross", "window"], ["window", "brace_m"], ["window+2", "window", "window", "window+1"],
            ["brace", "window"], ["window"], ["brace", "window", "window", "brace_m"]]
    for k in range(8):
        wall_run(H, rng, Ep[k], Ep[(k + 1) % 8], 0, gf_e[k], "peach", "yellow")
        wall_run(H, rng, Ep[k], Ep[(k + 1) % 8], 1, ht_e[k], "butter", "yellow")
    corners(H, Ep, 0, "gf_quoins")
    corners(H, Ep, 1, "ht_corner_post", "ht_inner_post")
    gable(H, rng, (18, -12.5), (10, -12.5), 2 * SH, "butter", None, None)
    gable(H, rng, (8, -16.5), (8, -24.5), 2 * SH, "butter", None, None)
    kgable(H, rng, (24, -24.5), (24, -16.5), 2 * SH, "butter", span=8)
    H.put(H.loc("sign_barrel"), 14, -12.5, 2.62, 180)
    for (x, y, rz), mod in (((14, -20.5, 0), TEE), ((9, -20.5, 0), RUN2_VN), ((19, -20.5, 0), RUN2_VNM), ((21, -20.5, 0), RUN2),
                            ((24, -20.5, 0), KWALM), ((14, -14.5, -90), RUN_V), ((8, -20.5, 180), GABLE), ((14, -12.5, 90), GABLE)):
        roof_mod(H, "e", x, y, rz, 'terracotta', mod)
    roof_part(H, "e_roof", "dormer_roof", 21, -20.5, 180, 'terracotta', 'roof')
    roof_part(H, "e_trim", "dormer_trim", 21, -20.5, 180, 'terracotta', 'trim')
    roof_part(H, "e_dtiles", "dormer_courses", 21, -20.5, 180, 'terracotta', 'roof')
    H.parts.append(f"e_dormer = (dormer()) | rot(0, 0, 180) | move(21, -20.5, {f(RZ)})")
    H.parts.append(f"e_chimney = chimney() | rot(0, 0, 180) | move(11.5, -22.4, {f(CHZ)})")
    H.parts.append('street = box(52, 4.4, 0.06, z0=-0.03) | move(4, -9.2, 0) | mat("path", color=(0.78, 0.72, 0.62), roughness=1.0)')

def roof_defs_text(): return open(ROOF_DEFS).read() + "\n" + open(ROOF_DEFS_S6).read()

if __name__ == "__main__":
    H = Scene()
    build_classic(H)
    H.parts.append('grass = box(58, 46, 1.0, z0=-1.0) | move(4, -9, 0) | mat("grass", color=(0.47, 0.70, 0.36), roughness=1.0)')
    roof_defs = open(ROOF_DEFS).read() + "\n" + open(ROOF_DEFS_S6).read()
    open(f"{OUT}/facade_houses.sculta", "w").write(roof_defs + "\n" + open(f"{OUT}/facade_kit_defs.sculta").read() + "\n" + H.text())

    # ================================================================ kit sheet: the pieces side by side
    K = Scene()
    rng = random.Random(9)
    row = [["plain"], ["brace"], ["cross"], ["window+1"], ["gplain"], ["gwindow+2"], ["gdoor+L"]]
    for i, m in enumerate(row):
        x = i * 2.8
        wall_run(K, rng, (x - 1, 0), (x + 1, 0), 0, m, "cream" if not m[0].startswith("g") else "peach", "green")
        if not m[0].startswith("g"):
            for sx in (-1, 1):
                K.put(K.loc("ht_post"), x + sx, 0, 0, 0)
    K.put(K.loc("ht_corner_post"), 20.6, -0.2, 0, 0)
    K.put(K.loc("gf_quoins"), 22.0, -0.2, 0, 0)
    K.parts.append('grass = box(28, 6, 1.0, z0=-1.0) | move(9.5, 1.5, 0) | mat("grass", color=(0.47, 0.70, 0.36), roughness=1.0)')
    open(f"{OUT}/facade_sheet.sculta", "w").write(open(f"{OUT}/facade_kit_defs.sculta").read() + "\n" + K.text())
    print("defs", len(DEFS), "house locals", len(H.locals), "insts", sum(len(v) for v in H.inst.values()), "roof parts", len(H.parts))
