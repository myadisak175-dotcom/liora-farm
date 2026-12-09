"""Row houses for Liora Farm towns (Central European towns, c. 1450-1700).

Two ways houses stood along a street:
  * eaves to the street (traufstaendig), side by side on narrow lots, each pair sharing a stone fire wall
    (Brandmauer): the timber-framed fronts sit between the walls, the walls rise above the roofs, carry their
    ends out over the eaves on stepped corbels, and the flues run up inside them;
  * gable to the street (giebelstaendig), each house free-standing, with a narrow eaves-drip lane (Traufgasse,
    about 1-1.6 m) between neighbours.
Houses have 1-3 storeys; each upper storey may oversail the one below on the street side (stacked jetties).

A house is built in its own frame: x along the street, y into the lot, the street front of its top storey on
y = 0 (lower storeys step back by a jetty each). The fire wall between two houses is one profile (the union of
both houses' storeys and roof outlines, plus a chimney stack), cut into plastered masonry, dressed-stone piers,
corbels and heads, and a stone coping, and extruded across the wall's thickness.

Uses facade_kit (wall pieces, placement) and the roof kit v2 modules (8 m and 6 m spans)."""
import math
import random
from shapely.geometry import Polygon, MultiPolygon, GeometryCollection, box as sbox
from shapely.ops import unary_union
from shapely.affinity import translate
import facade_kit as fk
from facade_kit import (wall_run, gable, kgable, lgable, zgable, roof_mod, put_window, SH, JETTY, TAN, SEAT, RZ, f, M, P3,
                        RUN, RUN2, GABLE, KWALM, HIP, ZWERCH, STONE, FSTONE, PLASTER)

J = JETTY
O_R, T_R = 0.6, 0.35                          # roof kit v2: eave overhang, slab thickness
FASCIA_B = -T_R                               # the fascia's foot (roof frame: z = 0 on the eave's top edge)
def roof_dims(span):
    C = span / 2
    HS = C + O_R
    return C, HS, HS * TAN
def ztop(a, span):
    return roof_dims(span)[2] - a * TAN

# ---------------------------------------------------------------- fire walls
FW_T = 0.44          # thickness (the houses' fronts, backs and roofs run 2 cm into it from each side)
FW_IN = 0.20         # from the lot line to a house's own wall line
FW_P = 0.08          # the pier's front stands this far before the outermost facade
FW_UP = 0.40         # parapet: this far over the roof slab's top (well clear of the tile rows and ridge tiles)
FW_EX = 0.08         # the head stands this far past the eave's fascia
FW_HB = 0.10         # and reaches this far below the fascia's foot
FW_CT = 0.15         # coping: depth of the band along the top
FW_CO = 0.04         # coping overhang on each face
FW_STONE = 0.33      # dressed stone this deep from each end (piers, heads)
FW_GROUND = -0.10    # the wall starts below ground: no face shared with the lawn or the paving
FW_STEP = 0.18       # corbel course height under the heads
LIME = ("lime", M("plaster_lime", PLASTER["lime"], 0.95))

def _polys(g):
    if g.is_empty: return []
    if isinstance(g, Polygon): return [g] if g.area > 1e-5 else []
    if isinstance(g, (MultiPolygon, GeometryCollection)):
        return [p for q in g.geoms for p in _polys(q)]
    return []
def _ring(coords):
    """rounded, without repeats or (near) collinear points"""
    pts = []
    for x, y in list(coords)[:-1]:
        p = (round(x, 5), round(y, 5))
        if not pts or abs(p[0] - pts[-1][0]) + abs(p[1] - pts[-1][1]) > 2e-5: pts.append(p)
    if len(pts) > 1 and abs(pts[0][0] - pts[-1][0]) + abs(pts[0][1] - pts[-1][1]) <= 2e-5: pts.pop()
    out, changed = list(pts), True
    while changed and len(out) > 3:
        changed = False
        for i in range(len(out)):
            a, b, c = out[i - 1], out[i], out[(i + 1) % len(out)]
            cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
            if abs(cr) < 1e-7:
                out.pop(i); changed = True; break
    return out
def _poly_txt(pts):
    a = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
    if a < 0: pts = list(reversed(pts))
    return "[" + ", ".join(f"({f(x)}, {f(y)})" for x, y in pts) + "]"
def extrude_yz(poly, x0, x1):
    """a (y, z) profile extruded across x0..x1 (frame of the lot line: x across the wall, y into the lot)"""
    ext = _ring(poly.exterior.coords)
    holes = [_ring(r.coords) for r in poly.interiors]
    h = f", holes=[{', '.join(_poly_txt(q) for q in holes if len(q) >= 3)}]" if any(len(q) >= 3 for q in holes) else ""
    return f"extrude2d({_poly_txt(ext)}, {f(x0)}, {f(x1)}{h}) | rot(90, 0, 0) | rot(0, 0, 90)"

def firewall_profile(nbrs, stack_on=None):
    """nbrs: the houses on either side, each {n, Dp, sb, z0} in the lot line's frame (y from the street line of the
    top storeys, into the lot). Returns (masonry, stone, coping) as shapely geometry in (y, z)."""
    polys, own = [], []
    nmax = max(h["n"] for h in nbrs)
    z0 = nbrs[0]["z0"]
    def front(k): return min(h["sb"][k] * J for h in nbrs if h["n"] > k) - FW_P     # the pier's front at storey k
    for h in nbrs:
        n, Dp, sb = h["n"], h["Dp"], h["sb"]
        mine = []
        for k in range(n):                                         # the storeys: pier front before the facade
            mine.append(sbox(sb[k] * J - FW_P, FW_GROUND + z0 if k == 0 else z0 + k * SH, Dp + FW_P, z0 + (k + 1) * SH))
        C, HS, RISE = roof_dims(Dp)
        Zr = z0 + n * SH - SEAT                                    # the roof pieces' base
        yc, ae, hb = Dp / 2, HS + FW_EX, Zr + FASCIA_B - FW_HB
        ztp = lambda a: Zr + ztop(a, Dp) + FW_UP
        mine.append(Polygon([(yc - ae, hb), (yc - ae, ztp(ae)), (yc, ztp(0)), (yc + ae, ztp(ae)), (yc + ae, hb),
                             (yc + C + FW_P, hb), (yc + C + FW_P, Zr + SEAT - 0.5), (yc - C - FW_P, Zr + SEAT - 0.5),
                             (yc - C - FW_P, hb)]))
        for j in range(3):                                         # three corbel courses under each head
            p = (ae - C - FW_P) * (3 - j) / 4
            zt_, zb_ = hb - j * FW_STEP, hb - (j + 1) * FW_STEP
            mine.append(sbox(yc - C - FW_P - p, zb_, yc - C - FW_P, zt_ + 1e-4))
            mine.append(sbox(yc + C + FW_P, zb_, yc + C + FW_P + p, zt_ + 1e-4))
        polys += mine
        own.append((h, unary_union(mine), Zr))
    # where the pier steps forward from one storey to the next (a jettied neighbour), two corbel courses carry it
    for k in range(1, nmax):
        d = front(k - 1) - front(k)
        if d > 1e-6:
            for j, p in enumerate((d * 2 / 3, d / 3)):
                zt_ = z0 + k * SH - j * 0.15
                polys.append(sbox(front(k - 1) - p, zt_ - 0.15, front(k - 1), zt_ + 1e-4))
    # dressed stone: the piers' first FW_STONE behind their fronts, every head and corbel; at the back the same,
    # except where a deeper neighbour's wall runs on past it
    zone = [sbox(-30, z0 + k * SH - (1.0 if k == 0 else 0.0), front(k) + FW_STONE, z0 + (k + 1) * SH) for k in range(nmax)]
    zone += [sbox(-30, Zr - 1.6, -FW_P + FW_STONE, Zr + 60) for _, _, Zr in own]
    zone.append(sbox(-30, z0 - 1.0, 60, z0 + fk.PLINTH))
    for h, g, _ in own:
        back = sbox(h["Dp"] + FW_P - FW_STONE, z0 - 1.0, h["Dp"] + 30, z0 + 60)
        deeper = [g2 for h2, g2, _ in own if h2["Dp"] > h["Dp"]]
        zone.append(back.difference(unary_union(deeper)) if deeper else back)
    if stack_on is not None:                                       # the flue rises in the wall: a stack over the ridge
        h = stack_on
        C, HS, RISE = roof_dims(h["Dp"])
        Zr = z0 + h["n"] * SH - SEAT
        polys.append(sbox(h["Dp"] / 2 - 0.45, Zr + RISE - 1.0, h["Dp"] / 2 + 0.45, Zr + RISE + 1.55))
    P = unary_union(polys).buffer(0)
    band = P.difference(translate(P, 0, -FW_CT)).buffer(0)
    rest = P.difference(band).buffer(0)
    Z = unary_union(zone)
    return rest.difference(Z).buffer(0), rest.intersection(Z).buffer(0), band

def emit_firewall(S, name, X, Y, R, nbrs, stack_on=None):
    """one fire wall on the lot line at (X, Y) (on the street line), turned R degrees like the houses"""
    body, stone, band = firewall_profile(nbrs, stack_on)
    place = f"rot(0, 0, {f(R)}) | move({f(X)}, {f(Y)}, 0)"
    h = FW_T / 2
    out = []
    for nm, geo, w, mat in ((f"{name}_wall", body, h, LIME[1]), (f"{name}_stone", stone, h, STONE),
                            (f"{name}_coping", band, h + FW_CO, FSTONE)):
        ps = _polys(geo)
        if not ps: continue
        e = extrude_yz(ps[0], -w, w) if len(ps) == 1 else "union([" + ", ".join(extrude_yz(p, -w, w) for p in ps) + "])"
        S.parts.append(f"{nm} = {e} | {place} | {mat}")
        out.append(nm)
    return out

# ---------------------------------------------------------------- houses
def setbacks(n, jetty):
    """front setback of each storey in jetties: the top storey on the street line, each one below a jetty further in"""
    return [(n - 1 - k) if (jetty and n > 1) else 0 for k in range(n)]

class Frame:
    def __init__(self, X, Y, R):
        self.X, self.Y, self.R = X, Y, R
        self.c, self.s = math.cos(math.radians(R)), math.sin(math.radians(R))
    def __call__(self, x, y): return (self.X + x * self.c - y * self.s, self.Y + x * self.s + y * self.c)

def build_house(S, rng, h, fr):
    """h: house spec (see demo_street for the keys); fr: Frame of the house (origin at its front-left corner on the
    street line of its top storey). Returns facts the row needs (footprint, roof height)."""
    n, W, Dp, kind = h["n"], h["W"], h["Dp"], h["kind"]
    sb = setbacks(n, h.get("jetty", True))
    pl, sh = h["plaster"], h.get("shutter")
    S.zoff = h.get("zoff", 0.0)
    S.bid = h["hid"]
    party_l = kind == "eaves" and h.get("left") == "party"
    party_r = kind == "eaves" and h.get("right") == "party"
    R = fr.R
    for k in range(n):
        jet = k >= 1 and sb[k] < sb[k - 1]
        wall_run(S, rng, fr(0, 0), fr(W, 0), k, h["front"][k], pl[k], sh, setback=sb[k] * J, jetty=jet,
                 found=S.zoff > 0 and k == 0)
        wall_run(S, rng, fr(W, Dp), fr(0, Dp), k, h["back"][k], pl[k], sh, found=S.zoff > 0 and k == 0)
        if not party_r: wall_run(S, rng, fr(W, 0), fr(W, Dp), k, h["side_r"][k], pl[k], sh, found=S.zoff > 0 and k == 0)
        if not party_l: wall_run(S, rng, fr(0, Dp), fr(0, 0), k, h["side_l"][k], pl[k], sh, found=S.zoff > 0 and k == 0)
        cp = "gf_quoins" if k == 0 else "ht_corner_post"
        if not party_l:
            S.put(S.loc(cp), *fr(0, 0), k * SH, R); S.put(S.loc(cp), *fr(0, Dp), k * SH, R + 270)
        if not party_r:
            S.put(S.loc(cp), *fr(W, 0), k * SH, R + 90); S.put(S.loc(cp), *fr(W, Dp), k * SH, R + 180)
        if jet:                                                    # stone corbels under the jetty at the inner posts
            for i in range(1, W // 2):
                S.put(S.loc("jetty_console"), *fr(2 * i, sb[k] * J), k * SH, R)
    for e in h.get("extras", []):                                  # signs: (x along the front, [y,] z, piece)
        x, y, z, pc = e if len(e) == 4 else (e[0], 0.0, e[1], e[2])
        S.put(S.loc(pc), *fr(x, y), z, R)
    for pc, x, y, rz in h.get("yard", []):                         # beds, fences behind the house (its frame)
        S.put(S.loc(pc), *fr(x, y), 0.0, R + rz)
    # gables and roof
    span = Dp if kind == "eaves" else W
    sfx = "" if span == 8 else "_s6"
    gpl = h.get("gable_plaster", pl[-1])
    S.rdz = (n - 2) * SH
    g, col = h["hid"], h["roof_col"]
    ztop_wall = n * SH
    if kind == "eaves":
        x0, x1 = 0, W
        ends = h.get("ends", {})
        for side, free in (("left", not party_l), ("right", not party_r)):
            if not free: continue
            e = ends.get(side, "gable")
            p0, p1 = (fr(0, Dp), fr(0, 0)) if side == "left" else (fr(W, 0), fr(W, Dp))
            at, rr = (fr(0, Dp / 2), R + 180) if side == "left" else (fr(W, Dp / 2), R)
            if e == "kwalm":
                kgable(S, rng, p0, p1, ztop_wall, gpl, span=Dp)
                roof_mod(S, g, *at, rr, col, KWALM, sfx)
                if side == "left": x0 = 2
                else: x1 = W - 2
            else:
                gable(S, rng, p0, p1, ztop_wall, gpl, None, None, span=Dp)
                roof_mod(S, g, *at, rr, col, GABLE, sfx)
        if h.get("zwerch"):                                        # a cross gable over the street front, its hoist (8 x 8 m)
            assert W == 8 and Dp == 8 and x0 == 0 and x1 == W
            zgable(S, *fr(4, 0), ztop_wall, R, gpl)
            roof_mod(S, g, *fr(4, Dp / 2), R, col, ZWERCH, sfx)
            x0 = x1
        x = x0
        while x < x1 - 1e-6:
            L = 4 if x1 - x >= 4 else 2
            roof_mod(S, g, *fr(x + L / 2, Dp / 2), R, col, RUN if L == 4 else RUN2, sfx)
            x += L
        if h.get("chimney") == "slope":                            # a free-standing house: a stack through the back slope
            cx = h.get("chimney_x", W / 2)
            C_, HS_, RISE_ = roof_dims(Dp)
            S.parts.append(f"{g}_chimney = chimney() | rot(0, 0, {f(R)}) | move({f(fr(cx, Dp / 2 + 1.9)[0])}, {f(fr(cx, Dp / 2 + 1.9)[1])}, "
                           f"{f(RZ + S.rdz + S.zoff + ztop(1.9, Dp) - 0.6)})")
    else:
        if h.get("front_gable", "plain") == "load": lgable(S, fr(0, 0), fr(W, 0), ztop_wall, gpl, span=W)
        else: gable(S, rng, fr(0, 0), fr(W, 0), ztop_wall, gpl, None, None, span=W)
        roof_mod(S, g, *fr(W / 2, 0), R - 90, col, GABLE, sfx)
        y0, y1 = 0, Dp
        be = h.get("back_end", "gable")
        if be == "kwalm":
            kgable(S, rng, fr(W, Dp), fr(0, Dp), ztop_wall, gpl, span=W)
            roof_mod(S, g, *fr(W / 2, Dp), R + 90, col, KWALM, sfx); y1 = Dp - 2
        elif be == "hip":
            assert W == 8 and (Dp - 4) % 2 == 0
            roof_mod(S, g, *fr(W / 2, Dp - 4), R + 90, col, HIP, sfx); y1 = Dp - 4
        else:
            gable(S, rng, fr(W, Dp), fr(0, Dp), ztop_wall, gpl, None, None, span=W)
            roof_mod(S, g, *fr(W / 2, Dp), R + 90, col, GABLE, sfx)
        y = y0
        while y < y1 - 1e-6:
            L = 4 if y1 - y >= 4 else 2
            roof_mod(S, g, *fr(W / 2, y + L / 2), R + 90, col, RUN if L == 4 else RUN2, sfx)
            y += L
        if h.get("chimney", "slope") == "slope":
            cy = h.get("chimney_y", Dp * 0.55)
            p = fr(W / 2 + 1.9, cy)
            S.parts.append(f"{g}_chimney = chimney() | rot(0, 0, {f(R - 90)}) | move({f(p[0])}, {f(p[1])}, "
                           f"{f(RZ + S.rdz + S.zoff + ztop(1.9, W) - 0.6)})")
    S.rdz, z = 0.0, S.zoff
    S.zoff, S.bid = 0.0, None
    return dict(n=n, Dp=Dp, sb=sb, z0=z, W=W)

def reach(h, side):
    """how far a house's side reaches past its lot boundary (its wall line; for a fire wall, the lot line)"""
    if h["kind"] == "gable": return 0.65                          # the eaves along the sides
    if h.get(side) == "party": return FW_T / 2 + FW_CO            # an open fire wall
    return 0.73                                                    # a gable end's verge and bargeboard
def ridge_z(q):
    return q["z0"] + q["n"] * SH - SEAT + roof_dims(q["Dp"])[2]

def row_layout(houses, lane=1.4):
    """where each house of a row starts (x of its own wall line from the row's start), the lot lines that carry a fire
    wall (with the houses on them), and the row's length"""
    x, starts, lots = 0.0, [], []
    for i, h in enumerate(houses):
        pl_ = h["kind"] == "eaves" and h.get("left") == "party"
        prev = houses[i - 1] if i > 0 else None
        shared = pl_ and prev is not None and prev["kind"] == "eaves" and prev.get("right") == "party"
        if prev is not None and not shared:
            x += max(lane, reach(prev, "right") + reach(h, "left") + 0.15)
        if pl_:
            if not shared: lots.append([x, [i]])                  # an open fire wall at this end of a run
            x += FW_IN
        starts.append(x)
        x += h["W"]
        if h["kind"] == "eaves" and h.get("right") == "party":
            x += FW_IN
            nxt = houses[i + 1] if i + 1 < len(houses) else None
            lots.append([x, [i, i + 1] if (nxt is not None and nxt["kind"] == "eaves" and nxt.get("left") == "party") else [i]])
    return starts, lots, x

def place_row(S, rng, houses, X, Y, R, lane=1.4):
    """houses along a street, left to right as seen from the street; (X, Y): where the first lot meets the street
    line, R: the street's direction (degrees). Eaves-front houses whose facing sides are both 'party' share a fire
    wall; other neighbours stand apart by an eaves-drip lane (about 1.4 m, wider where a verge overhangs it).
    Returns the facts of each house (for the viewer) and the row's length."""
    row = Frame(X, Y, R)
    starts, lots, x = row_layout(houses, lane)
    facts = []
    for h, x0 in zip(houses, starts):
        fr = Frame(*row(x0, 0), R)
        q = build_house(S, rng, h, fr)
        q.update(hid=h["hid"], x0=x0, frame=fr, kind=h["kind"])
        facts.append(q)
    for j, (xl, idx) in enumerate(lots):
        nb = [facts[i] for i in idx]
        want = any(houses[i].get("stack_r" if facts[i]["x0"] < xl else "stack_l") for i in idx)
        st = max(nb, key=ridge_z) if want else None
        p = row(xl, 0)
        if not hasattr(S, "walls"): S.walls = []
        S.walls.append(dict(id=f"fw_{houses[idx[0]]['hid']}_{j}", at=[round(p[0], 3), round(p[1], 3)], rot_deg=R,
                            houses=[houses[i]["hid"] for i in idx], stack_over=st["hid"] if st else None))
        emit_firewall(S, f"fw_{houses[idx[0]]['hid']}_{j}", p[0], p[1], R,
                      [dict(n=q["n"], Dp=q["Dp"], sb=q["sb"], z0=q["z0"]) for q in nb],
                      dict(n=st["n"], Dp=st["Dp"]) if st else None)
    return facts, x

# ---------------------------------------------------------------- viewer facts (eave upturn, tile alignment)
TILESETS = {"wooden_roof_tiles_05": (6 * 0.40, 0.1224, 0.1457), "roof_tiles_09": (7 * 0.40, 0.1384, 0.1384),
            "roof_tiles_07": (6 * 0.40, 0.1094, 0.1094)}
def viewer_config(facts, houses):
    """BUILDINGS (footprints in three.js x/z, eave height) and ROOFS (texture set and row alignment per house)"""
    B, Rf = {}, {}
    for q, h in zip(facts, houses):
        fr, W, Dp = q["frame"], q["W"], q["Dp"]
        pts = [fr(0, 0), fr(W, 0), fr(W, Dp), fr(0, Dp)]
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        top = q["z0"] + q["n"] * SH
        B[q["hid"]] = {"rects": [[round(min(xs), 4), round(max(xs), 4), round(-max(ys), 4), round(-min(ys), 4)]],
                       "eave": round(top - 0.2, 4), "sag": None}
        ts = h["tiles"]
        rep, ph_roof, ph_tiles = TILESETS[ts]
        ey = round(top - SEAT, 4)
        Rf[q["hid"] + "_roof"] = {"set": ts, "rep": rep, "phase": ph_roof, "align": True, "tint": 1, "eaveY": ey}
        Rf[q["hid"] + "_trim"] = {"set": ts, "mode": "edge", "tint": 1}
        Rf[q["hid"] + "_tiles"] = {"set": ts, "rep": rep, "phase": ph_tiles, "course": True, "depth": 0.0, "tint": 1, "eaveY": ey}
    return B, Rf
