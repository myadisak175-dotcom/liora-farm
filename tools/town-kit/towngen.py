"""Liora Farm town generator.

The town grows from its old core (the five hand-placed houses on the high street and the row of the back street,
town.py) along the two streets to its edges. Each stretch of street front (a frontage) is filled with houses by
rules drawn from the planned towns of the 12th-15th centuries:
  * lots are narrow and deep, at right angles to the street; a house takes the street end of its lot, the yard and
    garden lie behind it;
  * a house stands either gable to the street, free on its lot with an eaves-drip lane (about 1.4 m) beside it, or
    eaves to the street in a run of houses that share stone fire walls;
  * the taller and richer houses (three storeys, merchant's gables with a loading door and hoist, cross gables over
    the street, shops) stand toward the middle of the town; toward its edges the houses get lower, down to
    one-storey cottages with half-hipped roofs;
  * every house has its door on the street, windows in axes over the openings below, a stone ground floor and
    timber-framed floors above, jettied toward the street; flower boxes at the living room (Stube) windows;
  * neighbours differ in roof, shutter and plaster colours.

usage: python3 towngen.py [SEED]
Writes into out/ (not in git): town_part*.sculta (the scene, three levels of detail, in scripts under Sculta's
4,096-statement limit), town_config.json (viewer facts) and town_layout.json (the layout: streets, frontages, every
house's full spec and frame, the fire walls); build.sh builds them and copies the last two to assets/town/."""
import copy
import json
import math
import os
import random
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import facade_kit as fk
import rowkit as rk
import town as core

OUT = fk.OUT
SEED = int(sys.argv[1]) if len(sys.argv) > 1 else 7

GF_PLASTER = ["peach", "butter", "cream", "mint"]
UP_PLASTER = ["cream", "butter", "cream", "peach"]
SHUTTERS = ["green", "blue", "red", "yellow"]
ROOF_SETS = [("roof_tiles_09", "red"), ("roof_tiles_09", "terracotta"), ("roof_tiles_07", "terracotta"), ("roof_tiles_07", "green"),
             ("wooden_roof_tiles_05", "brown"), ("wooden_roof_tiles_05", "ochre"), ("roof_tiles_09", "orange"), ("roof_tiles_07", "red")]

# the street fronts around the old core: (name, X, Y, R, length, lot depth, kind). (X, Y): where the frontage meets
# the street line at its left end as seen from the street; R: its direction; houses face the street, lots run back.
FRONTAGES = [
    ("high-north-west", -45.0, -6.0, 0.0, 27.4, 16.0, "main"),       # west of the bakery (A)
    ("high-north-east", 29.6, -6.0, 0.0, 15.4, 16.0, "main"),        # east of the L-house (C)
    ("high-south-west", -16.6, -12.5, 180.0, 28.4, 17.0, "main"),    # west of the cottage's garden (D)
    ("high-south-east", 45.0, -12.5, 180.0, 19.4, 17.0, "main"),     # east of the inn (E)
    ("back-north-west", -45.0, 15.0, 0.0, 23.4, 16.0, "back"),       # west of the merchant house (g1)
    ("back-north-east", 24.1, 15.0, 0.0, 20.9, 16.0, "back"),        # east of the open fire wall (e4)
]
STREETS = [("high street", (-48.0, -11.4, 48.0, -7.0)), ("back street", (-48.0, 10.65, 48.0, 15.65)),
           ("west lane", (-48.0, -11.4, -45.6, 15.65)), ("east lane", (45.6, -11.4, 48.0, 15.65))]

# ---------------------------------------------------------------- facades by rule
def gf_front(rng, n, role, party_l, party_r):
    """street front of the ground floor: one door (not at an end if it can help it), a cart gate or a shop for some,
    windows elsewhere; a lantern beside some doors, on a side with room"""
    m = ["gwindow"] * n
    inner = list(range(1, n - 1)) or list(range(n))
    door = rng.choice(inner)
    m[door] = "gdoor"
    free = [i for i in range(n) if i != door]
    shop = None
    if role == "merchant" and n >= 4 and rng.random() < 0.45:
        g = rng.choice([i for i in free if 0 < i < n - 1] or free)
        m[g] = "ggate"; free.remove(g)
    if role in ("merchant", "burgher") and free and rng.random() < (0.35 if role == "merchant" else 0.15):
        shop = rng.choice(free)
        m[shop] = "gshop"; free.remove(shop)
    if rng.random() < 0.35:
        if door + 1 < n: m[door] += "+L"
        elif door - 1 >= 0: m[door] += "+M"
    return m, shop
def up_front(rng, n, storey, top, boxes):
    m = ["window"] * n
    if top and n >= 4 and rng.random() < 0.35:
        m[0], m[-1] = "brace", "brace_m"
    if storey == 1 and boxes:
        for i in rng.sample([i for i in range(n) if m[i] == "window"], min(n, rng.choice([1, 2]))):
            m[i] += f"+{rng.choice([1, 2, 3])}"
    return m
def gf_back(rng, n):
    m = [rng.choice(["gplain", "gwindow"]) for _ in range(n)]
    m[rng.randrange(n)] = "gdoor"
    return m
def up_back(rng, n):
    return [rng.choice(["window", "window", "plain", "brace" if i < n / 2 else "brace_m"]) for i in range(n)]
def side(rng, n, storey):
    if storey == 0:
        return ["gplain"] + ["gwindow" if (i % 2 == 1 or rng.random() < 0.3) else "gplain" for i in range(1, n - 1)] + ["gplain"] if n > 1 else ["gplain"]
    return ["brace"] + [rng.choice(["window", "plain", "window", "cross"]) for _ in range(n - 2)] + ["brace_m"] if n > 1 else ["window"]

class Palette:
    """colours for the next house: different from its neighbour's"""
    def __init__(self, rng): self.rng, self.prev = rng, {}
    def pick(self, key, options):
        o = [c for c in options if c != self.prev.get(key)] or options
        self.prev[key] = c = self.rng.choice(o)
        return c

def storeys_at(rng, x, kind):
    c = max(0.0, 1.0 - abs(x) / 46.0)                              # 1 in the middle of the town, 0 at its edges
    if kind == "edge" or (abs(x) > 36 and rng.random() < 0.45): return 1
    return 3 if rng.random() < 0.15 + 0.55 * c else 2

def gable_house(rng, pal, hid, W, Dp, n, role):
    nm = W // 2
    sb = rk.setbacks(n, True)
    gf, shop = gf_front(rng, nm, role, False, False)
    boxes = rng.random() < 0.55
    roof = pal.pick("roof", ROOF_SETS)
    h = dict(hid=hid, kind="gable", W=W, Dp=Dp, n=n, jetty=True,
             plaster=[pal.pick("gf", GF_PLASTER)] + [pal.pick("up", UP_PLASTER)] * (n - 1), shutter=pal.pick("sh", SHUTTERS),
             roof_col=roof[1], tiles=roof[0],
             front=[gf] + [up_front(rng, nm, k, k == n - 1, boxes) for k in range(1, n)],
             back=[gf_back(rng, nm)] + [up_back(rng, nm) for _ in range(1, n)],
             side_l=[side(rng, Dp // 2, k) for k in range(n)], side_r=[side(rng, Dp // 2, k) for k in range(n)],
             front_gable="load" if (role == "merchant" and n >= 2 and rng.random() < 0.5) else "plain",
             chimney="slope", chimney_y=round(Dp * rng.uniform(0.42, 0.62), 1))
    r = rng.random()
    h["back_end"] = "kwalm" if r < 0.35 else ("hip" if (r < 0.5 and W == 8 and Dp % 2 == 0) else "gable")
    if shop is not None and n >= 2 and rng.random() < 0.6:         # the shop's sign hangs at a post beside it
        xs = 2 * shop if shop > 0 else 2 * (shop + 1)
        h["extras"] = [(xs, sb[1] * rk.J, fk.SH + 0.62, rng.choice(["sign_bread", "sign_barrel"]))]
    return h

def eaves_house(rng, pal, hid, W, Dp, n, role, left, right, ends):
    nm = W // 2
    sb = rk.setbacks(n, n > 1)
    gf, shop = gf_front(rng, nm, role, left == "party", right == "party")
    boxes = rng.random() < 0.5
    roof = pal.pick("roof", ROOF_SETS)
    h = dict(hid=hid, kind="eaves", W=W, Dp=Dp, n=n, jetty=n > 1, left=left, right=right, ends=ends,
             plaster=[pal.pick("gf", GF_PLASTER)] + [pal.pick("up", UP_PLASTER)] * (n - 1), shutter=pal.pick("sh", SHUTTERS),
             roof_col=roof[1], tiles=roof[0],
             front=[gf] + [up_front(rng, nm, k, k == n - 1, boxes) for k in range(1, n)],
             back=[gf_back(rng, nm)] + [up_back(rng, nm) for _ in range(1, n)],
             side_l=[side(rng, Dp // 2, k) for k in range(n)], side_r=[side(rng, Dp // 2, k) for k in range(n)],
             stack_r=right == "party" and rng.random() < 0.55)
    if left == "free" and right == "free": h["chimney"] = "slope"
    if W == 8 and Dp == 8 and n >= 2 and left == right == "party" and role == "merchant" and rng.random() < 0.35:
        h["zwerch"] = True                                         # the attic store's cross gable, loading door and hoist
    if shop is not None and n >= 2 and rng.random() < 0.6:
        xs = 2 * shop if shop > 0 else 2 * (shop + 1)
        if 0 < xs < W: h["extras"] = [(xs, sb[1] * rk.J, fk.SH + 0.62, rng.choice(["sign_bread", "sign_barrel"]))]
    return h

def cottage(rng, pal, hid):
    """a one-storey cottage at the town's edge: half-hips at both ends, eaves to the street"""
    W = rng.choice([6, 8])
    roof = pal.pick("roof", [r for r in ROOF_SETS if r[0] == "wooden_roof_tiles_05"] + [("roof_tiles_07", "terracotta")])
    return dict(hid=hid, kind="eaves", W=W, Dp=6, n=1, jetty=False, left="free", right="free", ends={"left": "kwalm", "right": "kwalm"},
                plaster=[pal.pick("gf", GF_PLASTER)], shutter=pal.pick("sh", SHUTTERS), roof_col=roof[1], tiles=roof[0],
                front=[gf_front(rng, W // 2, "cottage", False, False)[0]], back=[gf_back(rng, W // 2)],
                side_l=[side(rng, 3, 0)], side_r=[side(rng, 3, 0)], chimney="slope", chimney_x=W / 2 + rng.choice([-1, 1]))

# ---------------------------------------------------------------- filling a frontage
def unit_options(rng, pal, mk_id, x_mid, kind):
    """the next unit for a frontage: a free gable-front house, a run of 2-4 eaves-front houses sharing fire walls, or
    (toward the edges) a cottage. Returns candidates, the preferred first."""
    role = "merchant" if (kind == "main" and abs(x_mid) < 34) else "burgher"
    opts = []
    n = storeys_at(rng, x_mid, kind)
    if n == 1:
        opts.append([cottage(rng, pal, mk_id())])
    # a gable-front house (wider and deeper the taller it is)
    W = 8 if (n == 3 or rng.random() < 0.5) else 6
    gh = [gable_house(rng, pal, mk_id(), W, 12 if n == 3 else rng.choice([10, 12]), max(2, n), role)]
    # a run of eaves-front houses
    k = rng.choice([2, 3, 3, 4])
    run, lend, rend = [], ("party" if rng.random() < 0.25 else "free"), ("party" if rng.random() < 0.25 else "free")
    for i in range(k):
        left = "party" if (i > 0 or lend == "party") else "free"
        right = "party" if (i < k - 1 or rend == "party") else "free"
        free_ends = {s: ("kwalm" if rng.random() < 0.3 else "gable") for s, v in (("left", left), ("right", right)) if v == "free"}
        Wi = rng.choice([4, 6, 6, 8])
        ni = max(2, n if rng.random() < 0.7 else (3 if n == 2 else 2))
        run.append(eaves_house(rng, pal, mk_id(), Wi, 8 if rng.random() < 0.7 else 6, ni, role, left, right, free_ends))
    if rng.random() < (0.45 if kind == "main" else 0.3): opts += [gh, run]
    else: opts += [run, gh]
    if len(run) > 2: opts.append(shorten(run, 2))                  # smaller fallbacks
    opts.append([gable_house(rng, pal, mk_id(), 6, 10, 2, role)])
    return opts

def shorten(run, k):
    """the first k houses of a run, the last one closed with a gable end (no open fire wall left by the cut)"""
    out = copy.deepcopy(run[:k])
    last = out[-1]
    if last.get("right") == "party":
        last["right"] = "free"
        last.setdefault("ends", {})["right"] = "gable"
        last["stack_r"] = False
        last.pop("zwerch", None)
    return out

def greedy(rng, pal, fr):
    """one way to fill a frontage: units one after another while they fit"""
    name, X, Y, R, L, depth, kind = fr
    flat = []
    row = rk.Frame(X, Y, R)
    tmp = lambda: "tmp"
    for _ in range(40):
        x_now = rk.row_layout(flat)[2] if flat else 0.0
        placed = False
        for cand in unit_options(rng, pal, tmp, row(x_now + 4.0, 0)[0], kind):
            if all(h["Dp"] <= depth - 1.0 for h in cand) and rk.row_layout(flat + cand)[2] <= L:
                flat += cand; placed = True
                break
        if not placed: break
    return flat

def fill_frontage(rng, pal, fr, mk_id, tries=48):
    """try many fills and keep the one that uses the frontage best, with both kinds of house where there is room"""
    L, kind = fr[4], fr[6]
    best = None
    for t in range(tries):
        r, p = random.Random(rng.random()), copy.deepcopy(pal)
        flat = greedy(r, p, fr)
        if not flat: continue
        spare = L - rk.row_layout(flat)[2]
        kinds = {h["kind"] for h in flat}
        score = spare + (2.5 if (L > 18 and len(kinds) < 2) else 0.0) + (1.5 if kind == "main" and "eaves" not in kinds else 0.0)
        if best is None or score < best[0]: best = (score, flat, p)
    if best is None: return [], fr[4] / 2
    _, flat, p = best
    pal.prev = p.prev
    for h in flat: h["hid"] = mk_id()
    return flat, (L - rk.row_layout(flat)[2]) / 2

def yard(rng, h, depth):
    """garden beds behind the house and, for some, a wattle fence across the back of the lot (the house's frame)"""
    items, y0, y1 = [], h["Dp"] + 1.1, depth - 0.6
    if y1 - y0 >= 1.2 and rng.random() < 0.7:
        nb = max(1, int(h["W"] // 2.6))
        for i in range(nb):
            items.append(("garden_bed", (i + 0.5) * h["W"] / nb, y0 + 0.5, 0.0))
    if rng.random() < 0.45 and y1 - y0 >= 0.5:
        for i in range(int(h["W"] // 2)):
            items.append((f"fence_wattle_{1 + i % 2}", 1.0 + 2.0 * i, y1, 0.0))
    return items

def main():
    rng = random.Random(SEED)
    pal = Palette(rng)
    H = fk.Scene()
    fk.build_classic(H)
    H.parts = [p for p in H.parts if not p.startswith("street =")]       # the high street is laid again, longer
    houses_all, facts_all, layout_houses, frontages = [], [], [], []
    core_houses = core.back_street()
    facts, _ = rk.place_row(H, random.Random(21), core_houses, -20.0, 15.0, 0.0)
    houses_all += core_houses; facts_all += facts
    for h, q in zip(core_houses, facts):
        layout_houses.append(dict(frontage="back-north-core", frame=dict(x=round(q["frame"].X, 3), y=round(q["frame"].Y, 3), rot_deg=q["frame"].R), **h))
    counter = [0]
    def mk_id():
        counter[0] += 1
        return f"t{counter[0]}"
    for fr in FRONTAGES:
        name, X, Y, R, L, depth, kind = fr
        flat, off = fill_frontage(rng, pal, fr, mk_id)
        if not flat: continue
        for h in flat: h["yard"] = yard(rng, h, depth)
        row = rk.Frame(X, Y, R)
        x0, y0 = row(off, 0)
        facts, length = rk.place_row(H, rng, flat, x0, y0, R)
        houses_all += flat; facts_all += facts
        frontages.append(dict(name=name, origin=[X, Y], dir_deg=R, length=L, lot_depth=depth, kind=kind, row_start=[round(x0, 3), round(y0, 3)],
                              row_length=round(length, 3), houses=[h["hid"] for h in flat]))
        for h, q in zip(flat, facts):
            layout_houses.append(dict(frontage=name, frame=dict(x=round(q["frame"].X, 3), y=round(q["frame"].Y, 3), rot_deg=R), **h))
        print(f"{name:18s} {len(flat):2d} houses, row {length:5.1f} of {L:5.1f} m:",
              " ".join(f"{h['hid']}:{h['kind'][0]}{h['W']}x{h['Dp']}/{h['n']}" for h in flat))
    B, Rf = rk.viewer_config(facts_all, houses_all)
    H.parts.append('grass = box(104, 70, 1.0, z0=-1.0) | move(0, 0.5, 0) | mat("grass", color=(0.47, 0.70, 0.36), roughness=1.0)')
    for i, (nm, (xa, ya, xb, yb)) in enumerate(STREETS):
        H.parts.append(f'road{i} = box({fk.f(xb - xa)}, {fk.f(yb - ya)}, 0.06, z0=-0.03) | move({fk.f((xa + xb) / 2)}, {fk.f((ya + yb) / 2)}, 0)'
                       f' | mat("path", color=(0.78, 0.72, 0.62), roughness=1.0)')
    lods = (1, 2)
    defs = {0: fk.roof_defs_text() + "\n" + open(f"{OUT}/facade_kit_defs.sculta").read()}
    for lv in lods:
        defs[lv] = "\n".join([open(f"{OUT}/roof_kit2_l{lv}_defs.sculta").read(), open(f"{OUT}/roof_kit2_s6_l{lv}_defs.sculta").read(),
                              open(f"{OUT}/facade_kit_defs_l{lv}.sculta").read()])
    import glob
    for old_ in glob.glob(f"{OUT}/town_part*.sculta"): os.remove(old_)
    scripts = H.scripts(lods, defs)
    for i, t in enumerate(scripts):
        open(f"{OUT}/town_part{i}.sculta", "w").write(t)
    print("scripts", len(scripts))
    json.dump({"BUILDINGS": B, "ROOFS": Rf}, open(f"{OUT}/town_config.json", "w"), indent=1)
    layout = dict(
        generator="Liora Farm towngen", seed=SEED, units="metres",
        axes="Sculta / layout: x east, y north, z up. three.js: (x, z, -y).",
        house_frame="origin at the house's front-left corner on the street line of its top storey; x along the street, y into the lot; "
                    "lower storeys step back one jetty (0.3 m) each when jetty is true",
        modules="front/back/side_l/side_r: one list per storey (ground floor first), one entry per 2 m module, left to right as seen "
                "from outside; g* = stone ground floor (gplain, gwindow, gdoor, ggate, gshop), else timber frame (plain, brace, "
                "brace_m, cross, window); +1..3 = flower box, +L/+M = lantern right/left of a door",
        streets=[dict(name=n, rect=list(r)) for n, r in STREETS], frontages=frontages,
        houses=[{k: (list(v) if isinstance(v, tuple) else v) for k, v in h.items()} for h in layout_houses],
        fire_walls=getattr(H, "walls", []),
        fire_wall_frame="at: where the wall's centre line meets the street line; it runs into the lots along the houses' y; "
                        "0.44 m thick, its profile the union of both houses' storeys and roofs (rowkit.firewall_profile)",
        classic=["a", "b", "c", "d", "e"])
    json.dump(layout, open(f"{OUT}/town_layout.json", "w"), indent=1)
    print("houses", len(houses_all) + 5, "locals", len(H.locals), "placements", sum(len(v) for v in H.inst.values()), "parts", len(H.parts))

if __name__ == "__main__":
    main()
