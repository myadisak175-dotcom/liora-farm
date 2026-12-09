"""Roof kit v2 (shape): curved (kicked) eaves, rounded tile ends along every eave, ridge caps as tiles,
hip caps, rounded barge rolls, rafter brackets under the eaves, scalloped spire eaves, smoother segments.
Writes roof_kit2.sculta (kit + the same three demo buildings). Python works out numbers; Sculta builds."""
import math
import os
import re

OUT = os.environ.get("TOWNKIT_OUT", os.path.join(os.path.dirname(os.path.abspath(__file__)), "out"))                         # what the kit writes (not in git)
os.makedirs(OUT, exist_ok=True)

f = lambda v: f"{v:.4f}"
PITCH = 52.0
TAN = math.tan(math.radians(PITCH))
W = float(os.environ.get('RK_W', '8.0'))   # span between the wall faces (RK_W=6 writes the small set)
SUF = os.environ.get('RK_SUF', '')           # name suffix for that set, e.g. _s6
LOD = int(os.environ.get('RK_LOD', '0'))     # 1, 2: middle / far versions (names + _l1 / _l2): plain rows of ridge tiles, no bevels
O = 0.6
HS = W / 2 + O
RISE = HS * TAN
T = 0.35
D = T / math.cos(math.radians(PITCH))
K, LK = 0.0, 1.3                        # eave kick off: straight slopes keep the hip/valley booleans robust
EZ = 6.0
C = W / 2
VERGE = 0.675                           # outer face of the verge's bargeboard: the tile rows stop flush with it

def kick(a):                            # a = |across|
    s = max(0.0, (a - (HS - LK)) / LK)
    return K * s * s
def ztop(a): return RISE - a * TAN + kick(a)
def zbot(a): return ztop(a) - D
def slope_deg(a):                       # local slope of the top surface
    s = max(0.0, (a - (HS - LK)) / LK)
    return math.degrees(math.atan(TAN - 2 * K * s / LK))

SEAT = zbot(C)                          # seat the roof so its underside meets the wall face exactly
EAVE_Z = ztop(HS)
FASCIA_B = EAVE_Z - T

def curve(a0, a1, n):                   # sample the top surface from |across| a0 to a1 (denser near the eave)
    return [a0 + (a1 - a0) * (i / n) ** 0.85 for i in range(n + 1)]

# outer cross-section: the fascia, then the curved top surface over the ridge
tops = curve(0, HS, 16)
OUTER = [(-HS, FASCIA_B), (HS, FASCIA_B), (HS, EAVE_Z)] + [(a, ztop(a)) for a in reversed(tops[1:-1])] + [(0, RISE)] \
        + [(-a, ztop(a)) for a in tops[1:-1]] + [(-HS, EAVE_Z)]
# inner: everything under the underside (down past the fascia's foot)
zb0 = FASCIA_B - 0.02
lo, hi = 0.0, HS
for _ in range(60):                     # where the underside drops to the fascia foot
    mid = (lo + hi) / 2
    if zbot(mid) > zb0: lo = mid
    else: hi = mid
YB = lo
unders = curve(0, YB, 16)
INNER = [(-YB - 0.3, zb0 - 1.0), (YB + 0.3, zb0 - 1.0), (YB + 0.3, zb0), (YB, zbot(YB))] + \
        [(a, zbot(a)) for a in reversed(unders[1:-1])] + [(0, zbot(0))] + [(-a, zbot(a)) for a in unders[1:-1]] + \
        [(-YB, zbot(YB)), (-YB - 0.3, zb0)]

lo, hi = 0.0, HS
for _ in range(60):                     # where the underside meets the foot of the eave face
    mid = (lo + hi) / 2
    if zbot(mid) > FASCIA_B: lo = mid
    else: hi = mid
YF = lo
_u = curve(0, YF, 16)
SLAB = [(-HS, FASCIA_B), (-YF, FASCIA_B)] + [(-a, zbot(a)) for a in reversed(_u[1:-1])] + [(0, zbot(0))] + [(a, zbot(a)) for a in _u[1:-1]] + \
       [(YF, FASCIA_B), (HS, FASCIA_B), (HS, EAVE_Z)] + [(a, ztop(a)) for a in reversed(tops[1:-1])] + [(0, RISE)] + [(-a, ztop(a)) for a in tops[1:-1]] + [(-HS, EAVE_Z)]

OUTER5 = [(-HS, -T), (HS, -T), (HS, 0), (0, RISE), (-HS, 0)]   # straight slopes: 5 points keep the hip booleans clean
Y1 = (RISE - D + T + 0.02) / TAN
INNER = [(-Y1, -T - 0.02), (Y1, -T - 0.02), (0, RISE - D)]

STONE = 'mat("stone", color=(0.91, 0.88, 0.82), roughness=0.9)'
TRIM = 'mat("trim", color=(0.80, 0.75, 0.66), roughness=0.9)'
WIN = 'mat("window", color=(0.16, 0.20, 0.32), roughness=0.6)'
GOLD = 'mat("gold", color=(0.93, 0.77, 0.36), metallic=0.8, roughness=0.35)'
WOOD = 'mat("wood", color=(0.47, 0.31, 0.20), roughness=0.8)'
ROOF = {'orange': '(0.94, 0.52, 0.24)', 'magenta': '(0.86, 0.33, 0.62)', 'purple': '(0.60, 0.36, 0.74)',
        'blue': '(0.30, 0.50, 0.82)', 'red': '(0.84, 0.30, 0.26)'}
roofm = lambda c: f'mat("roof_{c}", color={ROOF[c]}, roughness=0.6)'
roofedge = lambda c: f'mat("roof_{c}_trim", color={ROOF[c]}, roughness=0.6)'

def poly(pts): return "[" + ", ".join(f"({f(a)}, {f(b)})" for a, b in pts) + "]"
def px(pts, x0, x1): return f"extrude2d({poly(pts)}, {f(x0)}, {f(x1)}) | rot(90, 0, 0) | rot(0, 0, 90)"
def py(pts, y0, y1): return f"extrude2d({poly(pts)}, {f(-y1)}, {f(-y0)}) | rot(90, 0, 0)"
shift = lambda pts, dx: [(a + dx, b) for a, b in pts]
def plan(pts): return f"extrude2d({poly(pts)}, -1.5, {f(RISE + 2)})"

# ---- trims (tile ends, caps, rolls, brackets) for an eave/ridge running along x
TILE_R, TILE_H = 0.19, 0.12
def eave_tiles(x0, x1, side):           # a row of rounded tile ends along the eave on side -1 (-y) or +1 (+y)
    n = max(1, int(round((x1 - x0) / 0.333)))
    a = HS - 0.05
    ang = slope_deg(a)
    z = ztop(a) + 0.03
    pts = ", ".join(f"({f(x0 + (i + 0.5) * (x1 - x0) / n)}, {f(side * a)}, {f(z)})" for i in range(n))
    return f"cyl({TILE_R}, {TILE_H}, segs=14, at=[{pts}]) | rot(0, 0, 0)", ang
def eave_row(x0, x1, side):
    n = max(1, int(round((x1 - x0) / 0.333)))
    a = HS - 0.05
    ang = slope_deg(a)
    z = ztop(a) + 0.07
    parts = [f"cyl({TILE_R}, {TILE_H}, segs=14) | rot({f(ang * (-side))}, 0, 0) | move({f(x0 + (i + 0.5) * (x1 - x0) / n)}, {f(side * a)}, {f(z)})" for i in range(n)]
    return "union([" + ", ".join(parts) + "])"
def ridge_caps(x0, x1):
    n = max(1, int(round((x1 - x0) / 0.5)))
    rings = ", ".join(f"torus(0.31, 0.06, segs=20) | rot(0, 90, 0) | move({f(x0 + i * (x1 - x0) / n)}, 0, {f(RISE + 0.02)})" for i in range(n + 1))
    return f"cyl(0.3, {f(x1 - x0)}, segs=20, axis=x, at=({f((x0 + x1) / 2)}, 0, {f(RISE + 0.02)})) | add(union([{rings}]))"
def brackets(x0, x1, side, every=1.0):
    n = max(1, int(round((x1 - x0) / every)))
    am = (C + HS) / 2
    ang = slope_deg(am)
    parts = [f"box(0.16, 0.75, 0.2) | bevel(all, 0.035) | rot({f(-side * ang)}, 0, 0) | move({f(x0 + (i + 0.5) * (x1 - x0) / n)}, {f(side * am)}, {f(zbot(am) - 0.11)})" for i in range(n)]
    return "union([" + ", ".join(parts) + "])"
def barge_roll(x):                      # rounded edge along the gable at x (follows the top surface)
    pts = [(-HS, ztop(HS))] + [(-a, ztop(a)) for a in reversed(curve(0, HS, 10)[1:-1])] + [(0, RISE)] + [(a, ztop(a)) for a in curve(0, HS, 10)[1:-1]] + [(HS, ztop(HS))]
    return "tube([" + ", ".join(f"({f(x)}, {f(a)}, {f(z + 0.10)})" for a, z in pts) + "], r=0.2)"

out = []
P = out.append
P(f"# Roof kit v2 (shape): pitch {PITCH} deg with a curved eave, 8 m span + {O} m eaves, {T} m thick.\n"
  f"# Pieces sit with their base at z = 0: lift them to (wall top - {SEAT:.3f}). Runs go along x; turn 90 deg for y.")

P(f"""def roof_run() = {px(SLAB, -2, 2)}""")
P(f"""def roof_run_brackets() = {brackets(-2, 2, -1)} | add({brackets(-2, 2, 1)})""")

P(f"""def roof_gable_end() = {px(SLAB, 0, 0.62)}""")

L_H = C + O                             # the hip module covers the last C metres of walls
OUT_END = shift(OUTER5, L_H - HS)
IN_END = shift(INNER, L_H - HS)
E = 0.02
P(f"""def roof_hip_end() = ({px(OUTER5, -0.05, L_H + 0.2)} | intersect({py(OUT_END, -HS - 1, HS + 1)}))
  | cut({px(INNER, -0.3, L_H + 0.4)} | intersect({py(IN_END, -HS - 1.3, HS + 1.3)}))
  | intersect(box({f(L_H + 0.3)}, {f(2 * HS + 2)}, {f(RISE + 3)}, at=({f((L_H + 0.3) / 2)}, 0, {f(RISE / 2)})))""")
hip_pts = lambda sgn: "tube([" + ", ".join(f"({f(s)}, {f(sgn * s)}, {f(ztop(s) + 0.14)})" for s in [HS * (i / 14) for i in range(15)]) + "], r=0.21)"
# the hip module's eaves: tile ends along both sides (shortening toward the corners) and across the end
side_rows = eave_row(0, L_H - 0.3, -1) + " | add(" + eave_row(0, L_H - 0.3, 1) + ")"
end_row = eave_row(-HS + 0.3, HS - 0.3, 1).replace("union([", "union([", 1)
P(f"""def roof_hip_brackets() = {brackets(0, 3.0, -1)} | add({brackets(0, 3.0, 1)}) | add({brackets(-2.5, 2.5, 1)} | rot(0, 0, -90) | move({f(L_H - HS)}, 0, 0))""")

def vbox(x0, x1, y0, y1): return f"box({f(x1 - x0)}, {f(y1 - y0)}, {f(RISE + 4)}, at=({f((x0 + x1) / 2)}, {f((y0 + y1) / 2)}, {f(RISE / 2)}))"
# at an inside corner each roof's eave strip used to end exactly in the other wing's wall plane (roof and plaster in one
# plane: they flickered on phones); the strips stop 2 cm inside the wall instead
P(f"""def roof_corner() = ({px(OUTER5, -C, C + 0.62)} | add({py(OUTER5, -C - 0.62, C)}))
  | cut({px(INNER, -C - 0.2, C + 0.8)} | add({py(INNER, -C - 0.8, C + 0.2)}))
  | cut({vbox(-C - 0.3, -C + 0.02, C - 0.001, HS + 0.3)}) | cut({vbox(-HS - 0.3, -C + 0.001, C - 0.02, C + 0.3)})""")
P(f"""def roof_corner_brackets() = {brackets(-C, C, -1)} | add({brackets(-C, C, -1)} | rot(0, 0, 90))""")

# dormer (front slope), smoother: rounded little roof edge
yf = -3.1
zs = ztop(abs(yf))
DH, DW, DR = 2.0, 1.8, 0.95
DO = DW / 2 + 0.25
DANG = math.atan2(DR, DO)
DV = 0.10 / math.cos(DANG)
dout = [(-DO, 0), (0, DR), (DO, 0), (DO, -DV), (0, DR - DV), (-DO, -DV)]
zin = lambda x_: DR - DV - abs(x_) * DR / DO
dgable = [(-DW / 2, -0.02), (DW / 2, -0.02), (DW / 2, zin(DW / 2) - 0.005), (0, zin(0) - 0.005), (-DW / 2, zin(DW / 2) - 0.005)]
if not SUF: P(f"""def dormer() = box({f(DW)}, 2.6, {f(DH + 1.2)}, at=(0, {f(yf + 1.3)}, {f(zs - 1.2 + (DH + 1.2) / 2)})) | bevel(vertical, 0.06) | {STONE}
  | add({py(dgable, yf, yf + 2.6)} | move(0, 0, {f(zs + DH)}) | {STONE})
  | cut(box(0.8, 0.6, 1.0, at=(0, {f(yf)}, {f(zs + 1.05)})) | add(cyl(0.4, 0.6, segs=20, axis=y, at=(0, {f(yf)}, {f(zs + 1.55)}))) | {WIN})""")
if not SUF: P(f"""def dormer_roof() = {py(dout, yf - 0.35, yf + 2.6)} | move(0, 0, {f(zs + DH)})""")
# chimney + a lead flashing collar where it comes through the roof. The chimney stands with its base 0.6 below the roof
# surface at its middle and the roof falling toward +y (turn it to suit): the collar lies on that slope, from just
# inside the slab to a little above the tile rows, 15 cm round the stack, so the rows run into it instead of the stone.
LEAD = 'mat("lead", color=(0.36, 0.38, 0.43), roughness=0.55)'
_zr = lambda y_: 0.6 - y_ * TAN
_fl = [(-0.6, _zr(-0.6) - 0.04), (0.6, _zr(0.6) - 0.04), (0.6, _zr(0.6) + 0.12), (-0.6, _zr(-0.6) + 0.12)]
if not SUF: P(f"""def chimney(h=3.4) = box(0.9, 0.9, h, z0=0) | bevel(vertical, 0.08) | {STONE} | add(box(1.2, 1.2, 0.3, z0=h) | bevel(all, 0.06) | {TRIM})
  | add({px(_fl, -0.6, 0.6)} | bevel(all, 0.02, segs=1) | {LEAD})""")

GH = zbot(0) - SEAT
P(f"""def gable_wall() = {px([(-C, 0), (C, 0), (0, GH - 0.03)], -0.6, 0)} | {STONE}
  | cut(cyl(0.7, 0.6, segs=32, axis=x, at=(0, 0, {f(GH * 0.45)})) | {WIN})""")

# ---- spires (64 sides), a scalloped eave of tile ends for the round one; the faceted ones get V tiles down every
# corner (written further down, with the other V tiles)
def spire_prof(rw, k=3.6, over=0.55):
    R = rw + over
    H = k * R
    def rad(t):
        s = 1 - t
        return R * (0.30 * s + 0.70 * s * s) + 0.38 * max(0.0, 1 - t / 0.14) ** 2
    pts = [(0, -0.05), (rw - 0.05, -0.05), (rad(0) + 0.06, -0.03), (rad(0) + 0.1, 0.32)]
    for i in range(1, 30):
        t = i / 30
        pts.append((rad(t), 0.32 + (H - 0.32) * t))
    pts[-1] = (0, H)
    return pts, H, rad
SH = {}
SPIRE_EDGES = {}
for size, rw in ([] if SUF else [('s', 1.0), ('m', 2.2), ('l', 3.0)]):
    pts, H, rad = spire_prof(rw)
    SH[f'round_{size}'] = H
    r0 = rad(0) + 0.02
    n = int(2 * math.pi * r0 / 0.36)
    P(f"def spire_round_{size}() = revolve({poly(pts)}, segs=64)")
    P(f"def spire_round_{size}_trim() = cyl({TILE_R + 0.02}, {TILE_H}, segs=14) | rot(0, 22, 0) | move({f(r0)}, 0, 0.36) | radial({n}, r=0)")
    # octagonal: the same profile with 8 sides, rounded caps along its 8 edges
    pts8, H8, rad8 = spire_prof(rw / math.cos(math.radians(22.5)), k=3.4)
    SH[f'octa_{size}'] = H8
    P(f"def spire_octa_{size}() = revolve({poly(pts8)}, segs=8) | rot(0, 0, 22.5)")
    SPIRE_EDGES[f'octa_{size}'] = ([q for q in pts8[3:-1]], 8, 22.5)     # the corner line: eave corner up to the top
# square spire from stacked square frustums, with rounded caps on its 4 corners
def spire_square(half, k=3.0, over=0.55, n=10):
    R = half + over
    H = k * R
    def rad(t):
        s_ = 1 - t
        return R * (0.30 * s_ + 0.70 * s_ * s_) + 0.38 * max(0.0, 1 - t / 0.14) ** 2
    q = math.sqrt(2)
    parts = [f"cone({f((rad(0) + 0.1) * q)}, {f((rad(0) + 0.06) * q)}, 0.37, segs=4, z0=-0.05)"]
    zz = [0.32 + (H - 0.32) * (i / n) for i in range(n + 1)]
    for i in range(n):
        r1 = rad((i + 1) / n) * q if i < n - 1 else 0.02
        parts.append(f"cone({f(rad(i / n) * q)}, {f(r1)}, {f(zz[i + 1] - zz[i] + 0.01)}, segs=4, z0={f(zz[i])})")
    corner = [(rad(i / n) * q, zz[i]) for i in range(n)]
    return "union([" + ", ".join(parts) + "]) | rot(0, 0, 45)", corner, H
for size, half in ([] if SUF else [('s', 1.0), ('m', 2.2), ('l', 3.0)]):
    body, corner, H = spire_square(half)
    SH[f'square_{size}'] = H
    P(f"def spire_square_{size}() = {body}")
    SPIRE_EDGES[f'square_{size}'] = (corner, 4, 45.0)
if not SUF: P(f"def finial(h) = cyl(0.05, 1.4, segs=10, z0=h - 0.2) | add(sphere(0.2, segs=14, rings=10) | move(0, 0, h)) | {GOLD}")

# ---- tile courses: every row of tiles is a real step on the slope (a sawtooth layer lying on the slab), so the
# roof reads as tiles from any angle and each row throws a real shadow line. Rows are E_C apart along the slope,
# each butt stands T_C proud; the texture is laid so its rows land exactly on these steps.
E_C, T_C, TMIN, EAVE_O = 0.40, 0.035, 0.006, 0.06
_th = math.radians(PITCH)
S_LEN = HS / math.cos(_th)
def _cp(s_, h_, sgn):
    return (sgn * (HS - s_ * math.cos(_th) + h_ * math.sin(_th)), ztop(HS) + s_ * math.sin(_th) + h_ * math.cos(_th))
def course_profile():
    right = [_cp(-EAVE_O, -0.012, 1), _cp(-EAVE_O, TMIN + T_C, 1)]
    k = 1
    while k * E_C - EAVE_O < S_LEN - 0.05:
        right += [_cp(k * E_C - EAVE_O, TMIN, 1), _cp(k * E_C - EAVE_O, TMIN + T_C, 1)]
        k += 1
    h_r = TMIN + T_C * (1 - (S_LEN - ((k - 1) * E_C - EAVE_O)) / E_C)
    left = [(-y, z) for y, z in right]
    return right + [(0, ztop(0) + h_r / math.cos(_th))] + list(reversed(left)) + [(0, ztop(0) - 0.012 / math.cos(_th))]
CP = course_profile()
P(f"def roof_run_courses() = {px(CP, -2, 2)}")
P(f"def roof_gable_courses() = {px(CP, 0, VERGE)}")
_hb = f"intersect(box({f(L_H + 0.3)}, {f(2 * HS + 2)}, {f(RISE + 3)}, at=({f((L_H + 0.3) / 2)}, 0, {f(RISE / 2)})))"
_xa = L_H - HS
P(f"def roof_hip_courses_side() = {px(CP, -0.05, L_H + 0.2)} | intersect({plan([(-10, -10), (10 + _xa, -10), (_xa, 0), (10 + _xa, 10), (-10, 10)])}) | {_hb}")
P(f"def roof_hip_courses_end() = {py(shift(CP, _xa), -HS - 0.3, HS + 0.3)} | intersect({plan([(_xa, 0), (_xa + 10, -10), (_xa + 10, 10)])}) | {_hb}")

# ---- ridge and hip tiles (instead of the old rolls and caps): V-shaped tiles lying on the courses, each a little
# wider at one end, so every joint reads as one tile lapping over the next
RT_L, RT_W, RT_T, RT_TAPER = 0.40, 0.27, 0.035, 1.08
H0R = TMIN + T_C
def _meet(n1, n2, c):
    det = n1[0] * n2[1] - n1[1] * n2[0]
    return ((c * n2[1] - c * n1[1]) / det, (n1[0] * c - n2[0] * c) / det)
def _end(a, d_, k): return (a[0] + d_[0] * k, a[1] + d_[1] * k)
def _bis(nR, nL):
    u = (nR[0] + nL[0], nR[1] + nL[1]); ul = math.hypot(*u)
    return (u[0] / ul, u[1] / ul)
def lam(dR, dL, nR, nL, h0, th=RT_T, wing=RT_W, crest=0.03, bead=0.05):
    ai, ao = _meet(nR, nL, h0), _meet(nR, nL, h0 + th)
    ie_r, ie_l = _end(ai, dR, wing), _end(ai, dL, wing)
    oe_r, oe_l = _end(ie_r, nR, th), _end(ie_l, nL, th)
    if crest <= 0: return [ai, ie_r, oe_r, ao, oe_l, ie_l]
    return [ai, ie_r, oe_r, _end(ao, dR, bead), _end(ao, _bis(nR, nL), crest), _end(ao, dL, bead), oe_l, ie_l]
# the bed under a V tile (the mortar bed of a real roof): from just inside the slab up into the tile's underside,
# stopping SETBACK short of the tile's edges so its face sits back in the tile's shadow. It fills the steps of the
# courses under the wings and closes the hollow you would otherwise see at the open end of a row.
SETBACK, BED_LOW, BED_IN = 0.015, -0.012, 0.006
def bed(dR, dL, nR, nL, top, wing, low=BED_LOW):
    a_t, a_b = _meet(nR, nL, top), _meet(nR, nL, low)
    r_t, l_t = _end(a_t, dR, wing), _end(a_t, dL, wing)
    r_b, l_b = _end(r_t, nR, low - top), _end(l_t, nL, low - top)
    return [a_b, r_b, r_t, a_t, l_t, l_b]
def bead_prof(dR, dL, nR, nL, h, bw, bh):
    ao, a2 = _meet(nR, nL, h), _meet(nR, nL, h - 0.003)     # foot just under the surface it sits on
    return [_end(a2, dR, bw), _end(ao, _bis(nR, nL), bh), _end(a2, dL, bw)]
def lift(pts, l): return [(y + l[0], z + l[1]) for y, z in pts]
def scale_about(pts, c, k): return [(c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k) for x, y in pts]
def tile_row(prof, x0, x1, lift_=(0, 0)):
    """V tiles along x from x0 to x1 (narrow end first); prof is in (y, z) about the line, lifted by `lift_`."""
    pn = lift(prof, lift_)
    if LOD: return f"extrude2d({poly(pn)}, {f(x0)}, {f(x1)}) | rot(90, 0, 0) | rot(0, 0, 90)"     # one plain V the whole length
    n = max(1, int(round((x1 - x0) / RT_L)))
    L = (x1 - x0) / n
    pw = scale_about(pn, pn[0], RT_TAPER)
    tiles = [f"loft([({f(x0 + i * L)}, {poly(pn)}), ({f(x0 + (i + 1) * L - 0.002)}, {poly(pw)})])" for i in range(n)]
    return "union([" + ", ".join(tiles) + "]) | rot(90, 0, 0) | rot(0, 0, 90)"
_c, _s = math.cos(_th), math.sin(_th)
_RID = ((_c, -_s), (-_c, -_s), (_s, _c), (-_s, _c))
RIDGE_PROF = lam(*_RID, H0R)
RIDGE_BED = bed(*_RID, H0R + BED_IN, RT_W - SETBACK)
ridge_tiles = lambda x0, x1: tile_row(RIDGE_PROF, x0, x1, (0, RISE))
def ridge_bed(x0, x1, open0=False, open1=False):
    """the bed under a run of ridge tiles; at an open end (gable) it stops a little inside the last tile.
    Beds are pieces of their own (same material as the tiles): they overlap the tiles without sharing a face."""
    b0, b1 = x0 + (0.012 if open0 else 0.0), x1 - (0.012 if open1 else 0.0)
    return px(lift(RIDGE_BED, (0, RISE)), b0, b1)
P(f"def roof_run_trim() = {ridge_tiles(-2, 2)}")
P(f"def roof_run_bed() = {ridge_bed(-2, 2)}")
P(f"def roof_gable_trim() = {ridge_tiles(0, VERGE)}")
P(f"def roof_gable_bed() = {ridge_bed(0, VERGE, open1=True)}")
# the two crossing rows are two pieces (no boolean where their tiles cross: the four-way cap covers that spot)
P(f"def roof_corner_trim() = {ridge_tiles(-C, C + VERGE)}")
P(f"def roof_corner_trim_y() = {ridge_tiles(-C - VERGE, C)} | rot(0, 0, 90)")
P(f"def roof_corner_bed() = {ridge_bed(-C, C + VERGE, open1=True)} | add({ridge_bed(-C - VERGE, C, open0=True)} | rot(0, 0, 90))")
# hips: the same kind of tile laid down each hip line (frame: x' along the hip, y' level across it, z' up from it)
_beta = math.atan(TAN / math.sqrt(2))
HIP_W = 0.24
def hip_wings(sgn):
    g = math.radians(45 * sgn)
    d = (math.cos(_beta) * math.cos(g), math.cos(_beta) * math.sin(g), -math.sin(_beta))
    e1 = (-math.sin(g), math.cos(g), 0.0)
    e2 = (math.sin(_beta) * math.cos(g), math.sin(_beta) * math.sin(g), math.cos(_beta))
    dot = lambda a, b: a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    wings = []
    for nrm in ((TAN, 0.0, 1.0), (0.0, sgn * TAN, 1.0)):
        l = math.sqrt(dot(nrm, nrm)); nrm = (nrm[0] / l, nrm[1] / l, nrm[2] / l)
        assert abs(dot(nrm, d)) < 1e-6
        n2 = (dot(nrm, e1), dot(nrm, e2))
        w2 = (n2[1], -n2[0]) if n2[1] > 0 else (-n2[1], n2[0])
        if w2[1] > 0: w2 = (-w2[0], -w2[1])          # wings run down from the hip line
        wings.append((w2, n2))
    (dA, nA), (dB, nB) = wings
    if dA[0] < dB[0]: (dA, nA), (dB, nB) = (dB, nB), (dA, nA)
    return dA, dB, nA, nB
def hip_place(sgn): return f"rot(0, {f(math.degrees(_beta))}, 0) | rot(0, 0, {45 * sgn}) | move({f(L_H - HS)}, 0, {f(RISE)})"
HIP_LEN = HS * math.sqrt(2) / math.cos(_beta)
def hip_row(sgn):
    return f"{tile_row(lam(*hip_wings(sgn), H0R, wing=HIP_W), 0.12, HIP_LEN)} | {hip_place(sgn)}"
def hip_bed(sgn):
    return f"{px(bed(*hip_wings(sgn), H0R + BED_IN, HIP_W - SETBACK), 0.12, HIP_LEN - 0.012)} | {hip_place(sgn)}"
# ---- the three-way cap where the ridge meets the two hips (the hips used to stop short of the apex and leave it
# open). Its wings lie in the very planes of the tile wings, so the arms can join without a seam: each arm is a plain
# V run a little past the apex, and their union is trimmed by the roof surface lifted by the cap's thickness. Above
# that surface nothing survives, so the crests come out sharp and all three meet in one point. The crest beads go
# on after the trim, each kept to its own side of the apex. The cap is a size up from the tiles (thicker, wider
# wings), so it laps over the last tile of each run the way the next tile would; the same trick on the bed closes
# the cap's underside.
CAP_T, CAP_W, CAP_LR, CAP_LH, CAP_BACK = 0.043, 0.31, 0.41, 0.36, 0.15
def envelope(h):
    """everything under the roof surface lifted by h (measured square to each slope), near the hip apex"""
    zt = RISE + h / _c
    tri = [(-1.5, zt - 1.5 * TAN), (1.5, zt - 1.5 * TAN), (0, zt)]
    endp = [(_xa - 1.5, zt + 1.5 * TAN), (_xa - 1.5, RISE - 2.5), (_xa + 1.5, RISE - 2.5), (_xa + 1.5, zt - 1.5 * TAN)]
    return f"{px(tri, _xa - 1.5, _xa + 1.5)} | intersect({py(endp, -1.5, 1.5)})"
def sector(a0, a1, R=1.0):
    am, k = math.radians((a0 + a1) / 2), R / math.cos(math.radians((a1 - a0) / 2))
    pts = [(0, 0), (R * math.cos(math.radians(a0)), R * math.sin(math.radians(a0))), (k * math.cos(am), k * math.sin(am)),
           (R * math.cos(math.radians(a1)), R * math.sin(math.radians(a1)))]
    return plan([(_xa + x, y) for x, y in pts])
def cap_arms(profile_ridge, profile_hip, r0, r1, h0_, h1_):
    """the same section run down the ridge (x from r0 to r1, apex at x = 0) and down both hips (h0_ to h1_)"""
    arms = [f"{px(lift(profile_ridge, (0, RISE)), r0, r1)} | move({f(_xa)}, 0, 0)"]
    for sgn in (1, -1):
        arms.append(f"{px(profile_hip(sgn), h0_, h1_)} | {hip_place(sgn)}")
    return "union([" + ", ".join(arms) + "])"
def hip_cap():
    """returns (cap, bed). The arms are plates in the same planes, so each gets its underside a couple of mm apart
    (a boolean with exactly coplanar faces can tear); the tops all reach past the trim, which cuts one exact surface."""
    HT = H0R + CAP_T
    off = {0: 0.0, 1: 0.002, -1: 0.004}                     # ridge, hip +y, hip -y
    shell = cap_arms(lam(*_RID, H0R, th=CAP_T + 0.010, wing=CAP_W, crest=0),
                     lambda s_: lam(*hip_wings(s_), H0R - off[s_], th=CAP_T + 0.010 + 2 * off[s_], wing=CAP_W, crest=0),
                     -CAP_LR, 0.06, -CAP_BACK, CAP_LH) + f" | intersect({envelope(HT)})"
    under = cap_arms(bed(*_RID, H0R + BED_IN + 0.010, CAP_W - SETBACK),
                     lambda s_: bed(*hip_wings(s_), H0R + BED_IN + 0.010 + off[s_], CAP_W - SETBACK, low=BED_LOW - off[s_]),
                     -CAP_LR + 0.015, 0.06, -CAP_BACK, CAP_LH - 0.015) + f" | intersect({envelope(H0R + BED_IN)})"
    BW, BH = 0.06, 0.036
    beads = [f"{px(lift(bead_prof(*_RID, HT, BW, BH), (0, RISE)), -CAP_LR, 0)} | move({f(_xa)}, 0, 0) | intersect({sector(112.5, 247.5)})"]
    xp = -math.sin(_beta) * HT / _c                    # where the lifted apex sits along each hip
    for sgn, (a0, a1) in ((1, (0, 112.5)), (-1, (-112.5, 0))):
        beads.append(f"{px(bead_prof(*hip_wings(sgn), HT, BW, BH), xp, CAP_LH)} | {hip_place(sgn)} | intersect({sector(a0, a1)})")
    return shell + " | " + " | ".join(f"add({b_})" for b_ in beads), under
_cap, _cap_bed = hip_cap()
P(f"def roof_hip_trim() = {hip_row(1)} | add({hip_row(-1)})")
P(f"def roof_hip_bed() = {hip_bed(1)} | add({hip_bed(-1)})")
P(f"def roof_hip_cap() = {_cap}")
P(f"def roof_hip_cap_bed() = {_cap_bed}")
# ---- the L-corner (two roofs crossing, four valleys). Each roof's tile rows stop at the valley lines; a row of valley
# tiles runs down every valley (the hip tile turned the other way up: the same two planes meet along the same line,
# but here each slope rises away from it), on its own bed; and a four-way cap covers the crossing of the ridges (its
# two arms cross the way the roofs do, so their tops meet in the valley lines). Local frame of roof_corner: the x roof
# runs on to -x, the y roof on to +y, gables at +x and -y.
def pair_wings(qx, qy):
    """the two slopes meeting along the line from the crossing toward (qx, qy) in plan, in that line's frame
    (x' down the line, y' level across, z' up from it): downward wing directions and normals, as hip_wings gives"""
    g = math.atan2(qy, qx)
    d = (math.cos(_beta) * math.cos(g), math.cos(_beta) * math.sin(g), -math.sin(_beta))
    e1 = (-math.sin(g), math.cos(g), 0.0)
    e2 = (math.sin(_beta) * math.cos(g), math.sin(_beta) * math.sin(g), math.cos(_beta))
    dot = lambda a, b: a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    wings = []
    for nrm in ((qx * TAN, 0.0, 1.0), (0.0, qy * TAN, 1.0)):
        l = math.sqrt(dot(nrm, nrm)); nrm = (nrm[0] / l, nrm[1] / l, nrm[2] / l)
        assert abs(dot(nrm, d)) < 1e-6
        n2 = (dot(nrm, e1), dot(nrm, e2))
        w2 = (n2[1], -n2[0]) if n2[1] > 0 else (-n2[1], n2[0])
        if w2[1] > 0: w2 = (-w2[0], -w2[1])
        wings.append((w2, n2))
    (dA, nA), (dB, nB) = wings
    if dA[0] < dB[0]: (dA, nA), (dB, nB) = (dB, nB), (dA, nA)
    return dA, dB, nA, nB, math.degrees(g)
VAL_W, VAL_T0 = 0.20, 0.30
VAL_END = HIP_LEN + 0.07                 # past the eave corner, over the tips of the rows that overhang it
def valley_parts(qx, qy):
    dA, dB, nA, nB, gd = pair_wings(qx, qy)
    up = ((-dB[0], -dB[1]), (-dA[0], -dA[1]), nB, nA)              # wings run up the slopes, away from the valley
    place = f"rot(0, {f(math.degrees(_beta))}, 0) | rot(0, 0, {f(gd)}) | move(0, 0, {f(RISE)})"
    tiles = f"{tile_row(lam(*up, H0R, wing=VAL_W, crest=0), VAL_T0, VAL_END)} | {place}"
    bedp = f"{px(bed(*up, H0R + BED_IN, VAL_W - SETBACK), VAL_T0, VAL_END - 0.012)} | {place}"
    return tiles, bedp
QUADS = ((1, 1), (1, -1), (-1, 1), (-1, -1))
_vals = [valley_parts(*q) for q in QUADS]
P("def roof_corner_valleys() = union([" + ", ".join(t for t, _ in _vals) + "])")
P("def roof_corner_valley_bed() = union([" + ", ".join(b_ for _, b_ in _vals) + "])")
# tile rows: each roof keeps the wedges (in plan) where it is the upper one; the four parts stand 2 mm apart at the
# valley lines (under the valley tiles), so they never share a face
_g = 0.002
def wedge(ax, ay):
    """plan wedge around the axis (ax, ay) bounded by the two diagonals, pulled back _g from them"""
    bx_, by_ = -ay, ax
    tip = (ax * _g * 1.415, ay * _g * 1.415)
    return plan([tip, (8 * ax + 8 * bx_, 8 * ay + 8 * by_), (8 * ax - 8 * bx_, 8 * ay - 8 * by_)])
P(f"def roof_corner_courses() = union([{px(CP, 0, C + VERGE)} | intersect({wedge(1, 0)}), {px(CP, -C, 0)} | intersect({wedge(-1, 0)}), "
  f"{py(CP, -C - VERGE, 0)} | intersect({wedge(0, -1)}), {py(CP, 0, C)} | intersect({wedge(0, 1)})])")
# the four-way cap: the hip cap's section (a size up from the ridge tiles, with its bead) run both ways
_xarm = lift(lam(*_RID, H0R, th=CAP_T, wing=CAP_W, crest=0.036, bead=0.06), (0, RISE))
_xbed = lift(bed(*_RID, H0R + BED_IN, CAP_W - SETBACK), (0, RISE))
P(f"def roof_corner_cap() = {px(_xarm, -CAP_LR, CAP_LR)} | add({px(_xarm, -CAP_LR, CAP_LR)} | rot(0, 0, 90))")
P(f"def roof_corner_cap_bed() = {px(_xbed, -CAP_LR + 0.015, CAP_LR - 0.015)} | add({px(_xbed, -CAP_LR + 0.015, CAP_LR - 0.015)} | rot(0, 0, 90))")
# a run that ends against the corner piece (its +x end): both eave strips cut along the valley lines, so where two
# wings meet (the inside corner, and beside each gable of the corner) the eaves join on the valley instead of overlapping
def vcut(K, both=True, at_minus=False):
    """what a run whose end (+x, or -x with at_minus) meets a corner/tee keeps: |y| <= K - x (both eave strips), or
    only y <= K - x (the +y strip, for a run beside a tee). Returned as the cut-away part: ' | cut(...)'"""
    K += 0.039                           # past the valley line (under the valley tiles), >2 cm clear of every profile corner (both spans)
    up = [(-3, K + 3), (3, K - 3), (3, 12), (-3, 12)]
    parts = [up] + ([[(x, -y) for x, y in reversed(up)]] if both else [])   # a mirror flips the winding: reverse back
    if at_minus: parts = [[(-x, y) for x, y in reversed(q)] for q in parts]
    return "".join(f" | cut({plan(q)})" for q in parts)
_vk = vcut(C + 2)                                        # 4 m run: the valleys cross its eaves near the end
P(f"def roof_run_v() = roof_run(){_vk}")
P(f"def roof_run_v_courses() = roof_run_courses(){_vk}")
P(f"def roof_run_v_brackets() = roof_run_brackets(){_vk}")
# 2 m run (house lengths in 2 m steps, like the walls), and its valley-cut versions
P(f"def roof_run_2() = {px(SLAB, -1, 1)}")
P(f"def roof_run_2_courses() = {px(CP, -1, 1)}")
P(f"def roof_run_2_trim() = {ridge_tiles(-1, 1)}")
P(f"def roof_run_2_bed() = {ridge_bed(-1, 1)}")
P(f"def roof_run_2_brackets() = {brackets(-1, 1, -1)} | add({brackets(-1, 1, 1)})")
for _nm, _K in (("run", C + 2), ("run_2", C + 1)):          # (own names: K is the eave kick)
    for tag, kw in (("vn", dict(both=False)), ("vnm", dict(both=False, at_minus=True))):
        if True:
            k_ = vcut(_K, **kw)
            P(f"def roof_{_nm}_{tag}() = roof_{_nm}(){k_}")
            P(f"def roof_{_nm}_{tag}_courses() = roof_{_nm}_courses(){k_}")
            P(f"def roof_{_nm}_{tag}_brackets() = roof_{_nm}_brackets(){k_}")
    if _nm == "run_2":
        k_ = vcut(_K)
        P(f"def roof_run_2_v() = roof_run_2(){k_}")
        P(f"def roof_run_2_v_courses() = roof_run_2_courses(){k_}")
        P(f"def roof_run_2_v_brackets() = roof_run_2_brackets(){k_}")
# ---- T junction: the main roof runs straight through (along x) and a wing of the same span joins it from +y, so
# there are two valleys (north-east, north-west). The main roof's rows are cut back 2 mm from the wing's wedge, the
# wing's rows kept inside it; valley tiles down both valleys; a three-way cap (the crossing cap without its -y arm).
# The runs beside it use the one-sided valley cuts (roof_run_vn / _vnm), the wing's run the two-sided one (roof_run_v).
def wedge_out(ax, ay):
    """the plan wedge around (ax, ay) grown by _g past the diagonals (to cut another roof's rows short of the valleys)"""
    bx_, by_ = -ay, ax
    tip = (-ax * _g * 1.415, -ay * _g * 1.415)
    return plan([tip, (8 * ax + 8 * bx_, 8 * ay + 8 * by_), (8 * ax - 8 * bx_, 8 * ay - 8 * by_)])
P(f"""def roof_tee() = ({px(OUTER5, -C, C)} | add({py(OUTER5, 0, C)}))
  | cut({px(INNER, -C - 0.2, C + 0.2)} | add({py(INNER, 0, C + 0.2)}))
  | cut({vbox(C - 0.02, C + 0.3, C - 0.001, HS + 0.3)}) | cut({vbox(-C - 0.3, -C + 0.02, C - 0.001, HS + 0.3)})
  | cut({vbox(C - 0.001, HS + 0.3, C - 0.02, C + 0.3)}) | cut({vbox(-HS - 0.3, -C + 0.001, C - 0.02, C + 0.3)})""")
P(f"def roof_tee_brackets() = {brackets(-C, C, -1)}")
P(f"def roof_tee_courses() = union([{px(CP, -C, C)} | cut({wedge_out(0, 1)}), {py(CP, 0, C)} | intersect({wedge(0, 1)})])")
_tv = [valley_parts(1, 1), valley_parts(-1, 1)]
P("def roof_tee_valleys() = union([" + ", ".join(t for t, _ in _tv) + "])")
P("def roof_tee_valley_bed() = union([" + ", ".join(b_ for _, b_ in _tv) + "])")
P(f"def roof_tee_trim() = {ridge_tiles(-C, C)}")
P(f"def roof_tee_trim_w() = {ridge_tiles(0, C)} | rot(0, 0, 90)")
P(f"def roof_tee_bed() = {ridge_bed(-C, C)} | add({ridge_bed(0, C)} | rot(0, 0, 90))")
P(f"def roof_tee_cap() = {px(_xarm, -CAP_LR, CAP_LR)} | add({px(_xarm, 0, CAP_LR)} | rot(0, 0, 90))")
P(f"def roof_tee_cap_bed() = {px(_xbed, -CAP_LR + 0.015, CAP_LR - 0.015)} | add({px(_xbed, 0, CAP_LR - 0.015)} | rot(0, 0, 90))")
# dormer ridge (its own pitch), along y from the front of the dormer back into the main roof
_dc, _ds = math.cos(DANG), math.sin(DANG)
_DOR = ((_dc, -_ds), (-_dc, -_ds), (_ds, _dc), (-_ds, _dc))
DORMER_PROF = lam(*_DOR, 0.008, wing=0.2)
_dl = (0, zs + DH + DR)
if not SUF: P(f"def dormer_trim() = {tile_row(DORMER_PROF, yf - 0.37, yf + 2.3, _dl)} | rot(0, 0, 90)")
if not SUF: P(f"def dormer_bed() = {px(lift(bed(*_DOR, 0.008 + BED_IN, 0.2 - SETBACK), _dl), yf - 0.37 + 0.012, yf + 2.3)} | rot(0, 0, 90)")

# ---- dormer tile rows and dormer valleys. The rows are the main roof's (same 0.40 m rows, butts T_C proud) on the
# dormer's own pitch; they run from the dormer's front back into the main roof, which buries their far end. Where each
# dormer slope runs into the main slope there is a valley: a short row of valley tiles on its own bed, like the corner's.
def course_prof(half, th_, z_e, top_z):
    """tile rows on a symmetric pitched slab: eave top corners at (+-half, z_e), apex at (0, top_z)"""
    c_, s_ = math.cos(th_), math.sin(th_)
    L = half / c_
    cp = lambda s1, h1, sg: (sg * (half - s1 * c_ + h1 * s_), z_e + s1 * s_ + h1 * c_)
    right = [cp(-EAVE_O, -0.012, 1), cp(-EAVE_O, TMIN + T_C, 1)]
    k = 1
    while k * E_C - EAVE_O < L - 0.05:
        right += [cp(k * E_C - EAVE_O, TMIN, 1), cp(k * E_C - EAVE_O, TMIN + T_C, 1)]
        k += 1
    h_r = TMIN + T_C * (1 - (L - ((k - 1) * E_C - EAVE_O)) / E_C)
    left = [(-y, z) for y, z in right]
    return right + [(0, top_z + h_r / c_)] + list(reversed(left)) + [(0, top_z - 0.012 / c_)]
assert max(abs(a[0] - b[0]) + abs(a[1] - b[1]) for a, b in zip(course_prof(HS, _th, ztop(HS), ztop(0)), CP)) < 1e-9
DZE = zs + DH                                                    # the dormer's eave top (local z)
if not SUF: P(f"def dormer_courses() = {py(course_prof(DO, DANG, 0.0, DR), yf - 0.39, yf + 2.6)} | move(0, 0, {f(DZE)})")
def valley_between(n_a, n_b, p_top, p_bot, wing, t0, t1_extra=0.0):
    """valley tiles (and their bed) down the line where two slopes meet, from p_top to p_bot; n_a, n_b: the slopes'
    upward normals. Wings run up each slope, away from the valley."""
    dv = [p_bot[i] - p_top[i] for i in range(3)]; L = math.sqrt(sum(v * v for v in dv)); d = [v / L for v in dv]
    beta, gam = math.asin(-d[2]), math.atan2(d[1], d[0])
    e1 = (-math.sin(gam), math.cos(gam), 0.0)
    e2 = (math.sin(beta) * math.cos(gam), math.sin(beta) * math.sin(gam), math.cos(beta))
    dot = lambda a, b: a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    ws = []
    for nrm in (n_a, n_b):
        l = math.sqrt(dot(nrm, nrm)); nrm = tuple(v / l for v in nrm)
        assert abs(dot(nrm, d)) < 1e-6, dot(nrm, d)
        n2 = (dot(nrm, e1), dot(nrm, e2))
        w2 = (n2[1], -n2[0])
        if w2[1] < 0: w2 = (-w2[0], -w2[1])                    # up the slope
        ws.append((w2, n2))
    (wR, nR), (wL, nL) = ws if ws[0][0][0] > ws[1][0][0] else (ws[1], ws[0])
    place = f"rot(0, {f(math.degrees(beta))}, 0) | rot(0, 0, {f(math.degrees(gam))}) | move({f(p_top[0])}, {f(p_top[1])}, {f(p_top[2])})"
    tiles = f"{tile_row(lam(wR, wL, nR, nL, H0R, wing=wing, crest=0), t0, L + t1_extra)} | {place}"
    bedp = f"{px(bed(wR, wL, nR, nL, H0R + BED_IN, wing - SETBACK), t0, L + t1_extra - 0.012)} | {place}"
    return tiles, bedp
_zr_d = DZE + DR                                                 # dormer ridge height
_yr, _ye = (_zr_d - RISE) / TAN, (DZE - RISE) / TAN               # where its ridge / eaves run into the main slope
_dv = [valley_between((0.0, -_s, _c), (sg * math.sin(DANG), 0.0, math.cos(DANG)), (0.0, _yr, _zr_d), (sg * DO, _ye, DZE), 0.16, 0.10, 0.05)
       for sg in (1, -1)]
if not SUF: P("def dormer_valleys() = union([" + ", ".join(t for t, _ in _dv) + "])")
if not SUF: P("def dormer_valley_bed() = union([" + ", ".join(b_ for _, b_ in _dv) + "])")

# ---- spire corners: V tiles down each corner of the faceted spires, one tile per ~0.4 m of each straight stretch of
# the (curved) corner line, its wings lying on the two facets; they shrink with the facets toward the top, where the
# finial takes over. One corner is built at plan angle 0 and copied round.
def spire_edge_tiles(edge, nsides, rot_deg, wmax=0.17, wk=0.32):
    a = 2 * math.pi / nsides
    dot = lambda u, v: u[0] * v[0] + u[1] * v[1] + u[2] * v[2]
    cross = lambda u, v: (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
    unit = lambda u: tuple(c / math.sqrt(dot(u, u)) for c in u)
    tiles = []
    for j in range(len(edge) - 1):
        (r0, z0), (r1, z1) = edge[j], edge[j + 1]
        if r1 < 0.08: break
        U, Lo = (r1, 0.0, z1), (r0, 0.0, z0)
        d = unit(tuple(Lo[i] - U[i] for i in range(3)))
        beta = math.asin(-d[2])
        e1, e2 = (0.0, 1.0, 0.0), (math.sin(beta), 0.0, math.cos(beta))
        ws = []
        for sg in (1, -1):                                           # the facets toward the next corners
            U2 = (r1 * math.cos(sg * a), r1 * math.sin(sg * a), z1)
            n = unit(cross(tuple(Lo[i] - U[i] for i in range(3)), tuple(U2[i] - U[i] for i in range(3))))
            mid = (math.cos(sg * a / 2), math.sin(sg * a / 2), 0.0)
            if dot(n, mid) < 0: n = tuple(-c for c in n)
            assert abs(dot(n, d)) < 1e-6
            n2 = (dot(n, e1), dot(n, e2))
            w2 = (n2[1], -n2[0])
            if w2[1] > 0: w2 = (-w2[0], -w2[1])                    # down the facet, away from the corner
            ws.append((w2, n2))
        (dR, nR), (dL, nL) = ws if ws[0][0][0] > ws[1][0][0] else (ws[1], ws[0])
        wing = min(wmax, wk * 2 * r1 * math.sin(a / 2))
        prof = lam(dR, dL, nR, nL, -0.002, th=0.028, wing=wing, crest=0.02, bead=0.03)
        Lseg = math.sqrt(sum((Lo[i] - U[i]) ** 2 for i in range(3)))
        tiles.append(f"{tile_row(prof, 0.0, Lseg)} | rot(0, {f(math.degrees(beta))}, 0) | move({f(r1)}, 0, {f(z1)})")
    return f"union([{', '.join(tiles)}]) | rot(0, 0, {rot_deg}) | radial({nsides}, r=0)"
for key, (edge, ns, rd) in SPIRE_EDGES.items():
    P(f"def spire_{key}_trim() = {spire_edge_tiles(list(reversed(edge)) if edge[0][1] > edge[-1][1] else edge, ns, rd)}")

# ---- the gable's woodwork: straight bargeboards meeting at the peak, purlin ends under the overhang.
# Every piece stands apart from the others (own grain in the preview). Material at placement (wood).
def py_(pts, y0, y1): return f"extrude2d({poly(pts)}, {f(-y1)}, {f(-y0)}) | rot(90, 0, 0)"
DROP, BX0, BX1 = 0.08, 0.62, VERGE + 0.05
BOARD_UP = 0.09                         # the verge board stands this far above the slab's top: proud of the tile rows, it frames the verge
def bargeboard(sgn):
    """a plain board along the verge: its top follows the roof, its lower edge runs parallel just under the slab"""
    zfoot = FASCIA_B - 0.12
    a_h = (RISE - D - DROP - zfoot) / TAN                     # the lower edge meets the foot here
    top = [(a, ztop(a) + BOARD_UP) for a in [0.004 + (HS - 0.004) * i / 12 for i in range(13)]]
    pts = top + [(HS, zfoot), (a_h, zfoot), (0.004, zbot(0.004) - DROP)]
    pts = [(sgn * y, z) for y, z in pts]
    return f"{px(pts, BX0, BX1)} | bevel(all, 0.025, segs=1)"
def purlin(yc, w=0.2, depth=0.22, x1=0.6, tip=0.50):
    y0, y1 = yc - w / 2, yc + w / 2
    if yc == 0:
        top = [(y1, zbot(y1) - 0.004), (0, zbot(0) - 0.004), (y0, zbot(y1) - 0.004)]
        zb = zbot(y1) - depth
    else:
        hi, lo_ = (y0, y1) if yc > 0 else (y1, y0)
        top = [(lo_, zbot(abs(lo_)) - 0.004), (hi, zbot(abs(hi)) - 0.004)]
        zb = zbot(max(abs(y0), abs(y1))) - depth
    sec = [(y0, zb), (y1, zb)] + sorted(top, key=lambda q: -q[0])
    zt = max(q[1] for q in top)
    beak = py_([(tip, zt + 0.3), (tip + 0.8, zt + 0.3), (tip + 0.8, zb - 0.3), (tip - 0.2, zb - 0.3)], -6, 6)
    return f"{px(sec, -0.3, x1)} | bevel(all, 0.02, segs=1) | cut({beak})"
P(f"def roof_gable_wood() = union([{bargeboard(1)}, {bargeboard(-1)}, "
  f"{purlin(0)}, {purlin(2.1, x1=1.05, tip=0.95)}, {purlin(-2.1, x1=1.05, tip=0.95)}])")

# ---- Krüppelwalm (half-hip): the gable wall stops part-way up and a small hip of the main pitch takes the top of the
# gable (weather side; the gable below still lights the attic). Its eave edge sits where a main row's butt falls (row
# KW_K from the eave), so the rows run round the small hip at the main rows' heights and one texture alignment serves
# both. Frame as roof_gable_end: gable wall face at x = 0, verge at x = 0.62; the piece also covers the last 2 m of the
# house (x = -2..0), so it replaces a 2 m run + the gable end.
def course_profile_from(k0):
    """CP with its first row at row k0: the same butts, the eave start moved up to row k0's butt"""
    s0 = k0 * E_C - EAVE_O
    right = [_cp(s0, -0.012, 1), _cp(s0, TMIN + T_C, 1)]
    k = k0 + 1
    while k * E_C - EAVE_O < S_LEN - 0.05:
        right += [_cp(k * E_C - EAVE_O, TMIN, 1), _cp(k * E_C - EAVE_O, TMIN + T_C, 1)]
        k += 1
    h_r = TMIN + T_C * (1 - (S_LEN - ((k - 1) * E_C - EAVE_O)) / E_C)
    left = [(-y, z) for y, z in right]
    return right + [(0, ztop(0) + h_r / math.cos(_th))] + list(reversed(left)) + [(0, ztop(0) - 0.012 / math.cos(_th))]
assert course_profile_from(0) == CP
KW_K = 10 if W >= 8 else 8
KW_XE = 0.62
KW_ZE = KW_K * E_C * _s                      # top surface at the small eave's edge
KW_YE = (RISE - KW_ZE) / TAN                 # half its length along the edge
KW_XR = KW_XE - KW_YE                        # its apex on the ridge
KW_ZU = KW_ZE + KW_XE * TAN - D              # its underside at the wall face: where the gable wall stops
_kw_fb = KW_ZE - T - 0.02                    # its fascia foot (T deep like the main eaves; the void 2 cm under it)
_kw_xf = KW_XE - (D - T - 0.02) / TAN
_ztu = RISE + 0.6
KW_OUT = [(-3.0, -T - 1.0), (KW_XE + 0.1, -T - 1.0), (KW_XE + 0.1, KW_ZE - 0.1 * TAN), (KW_XR - 0.6, RISE + 0.6 * TAN), (-3.0, RISE + 0.6 * TAN)]
KW_IN = [(-3.2, -T - 1.0), (KW_XE + 0.3, -T - 1.0), (KW_XE + 0.3, _kw_fb), (_kw_xf, _kw_fb),
         (KW_XE - (_ztu - KW_ZE + D) / TAN, _ztu), (-3.2, _ztu)]
P(f"""def roof_kwalm() = ({px(OUTER5, -2, KW_XE)} | intersect({py(KW_OUT, -HS - 1, HS + 1)}))
  | cut({px(INNER, -2.3, KW_XE + 0.4)} | intersect({py(KW_IN, -HS - 1.3, HS + 1.3)}))""")
CPK = course_profile_from(KW_K)
P(f"def roof_kwalm_courses_side() = {px(CP, -2, VERGE)} | intersect({plan([(-10, -10), (10 + KW_XR, -10), (KW_XR, 0), (10 + KW_XR, 10), (-10, 10)])})")
P(f"def roof_kwalm_courses_end() = {py(shift(CPK, KW_XR), -KW_YE - 0.4, KW_YE + 0.4)} | intersect({plan([(KW_XR, 0), (KW_XR + 10, -10), (KW_XR + 10, 10)])})")
KW_HLEN = KW_YE * math.sqrt(2) / math.cos(_beta)
_kwm = f"move({f(KW_XR)}, 0, 0)"
P(f"def roof_kwalm_trim() = {ridge_tiles(-2, KW_XR)}")
P(f"def roof_kwalm_bed() = {ridge_bed(-2, KW_XR)}")
P("def roof_kwalm_hips() = " + " | add(".join(f"{tile_row(lam(*hip_wings(s_), H0R, wing=HIP_W), 0.12, KW_HLEN)} | {hip_place(s_)} | {_kwm}" for s_ in (1, -1)) + ")")
P("def roof_kwalm_hip_bed() = " + " | add(".join(f"{px(bed(*hip_wings(s_), H0R + BED_IN, HIP_W - SETBACK), 0.12, KW_HLEN - 0.012)} | {hip_place(s_)} | {_kwm}" for s_ in (1, -1)) + ")")
P(f"def roof_kwalm_cap() = roof_hip_cap() | {_kwm}")
P(f"def roof_kwalm_cap_bed() = roof_hip_cap_bed() | {_kwm}")
_kam = KW_XE / 2
_kn = max(1, int(round((2 * KW_YE - 0.8) / 1.0)))
_kys = [-(KW_YE - 0.4) + (i + 0.5) * (2 * KW_YE - 0.8) / _kn for i in range(_kn)]
_kz = KW_ZE - D + (KW_XE - _kam) * TAN - 0.11
P(f"def roof_kwalm_brackets() = {brackets(-2, 0, -1)} | add({brackets(-2, 0, 1)}) | add(union(["
  + ", ".join(f"box(0.75, 0.16, 0.2) | bevel(all, 0.035) | rot(0, {f(PITCH)}, 0) | move({f(_kam)}, {f(y_)}, {f(_kz)})" for y_ in _kys) + "]))")
def kw_board(sgn):
    """bargeboard up the verge from the main eave to the small hip's corner"""
    zfoot = FASCIA_B - 0.12
    a_h = (RISE - D - DROP - zfoot) / TAN
    top = [(KW_YE + (HS - KW_YE) * i / 6, ztop(KW_YE + (HS - KW_YE) * i / 6) + BOARD_UP) for i in range(7)]
    pts = top + [(HS, zfoot), (a_h, zfoot), (KW_YE, zbot(KW_YE) - DROP)]
    pts = [(sgn * y, z) for y, z in pts]
    return f"{px(pts if sgn > 0 else list(reversed(pts)), BX0, BX1)} | bevel(all, 0.025, segs=1)"
P(f"def roof_kwalm_wood() = union([{kw_board(1)}, {kw_board(-1)}])")

# ---- Zwerchhaus (cross gable): a 4 m gable flush with the eaves wall, rising from the main eave line, its own roof (same
# pitch, so the rows line up) running back into the main roof with two valleys; the valleys start at the eave corners,
# so the cross gable needs no side walls. The module is 8 m of main roof (x = -4..4), the cross gable's walls at x = +-2,
# on the -y side, its verge 0.62 past the wall line y = -C. Its gable takes a loading door and a hoist beam (facade kit).
ZW_C = 2.0
ZW_HS = ZW_C + O
ZW_RISE = ZW_HS * TAN
ZW_YJ = HS - ZW_HS                         # its ridge runs into the main slope at y = -ZW_YJ
ZW_Y0 = -(C + 0.62)                         # its verge face
ZW_OUT = [(-ZW_HS, -T + 0.01), (ZW_HS, -T + 0.01), (ZW_HS, 0), (0, ZW_RISE), (-ZW_HS, 0)]   # foot 1 cm up: no shared face with the main slab's
_zy1 = (ZW_RISE - D + T + 0.03) / TAN
ZW_IN = [(-_zy1, -T - 0.03), (_zy1, -T - 0.03), (0, ZW_RISE - D)]
def wedge_at(cx, cy, ax, ay, g):
    """the plan wedge opening along (ax, ay) from (cx, cy) between the two 45-degree lines; g > 0 pulls it back
    from those lines, g < 0 grows it past them"""
    bx_, by_ = -ay, ax
    tx, ty = cx + ax * g * 1.415, cy + ay * g * 1.415
    return plan([(tx, ty), (tx + 8 * ax + 8 * bx_, ty + 8 * ay + 8 * by_), (tx + 8 * ax - 8 * bx_, ty + 8 * ay - 8 * by_)])
if not SUF:
    P(f"""def roof_zwerch() = ({px(OUTER5, -4, 4)} | add({py(ZW_OUT, ZW_Y0, -1.0)}))
  | cut({px(INNER, -4.3, 4.3)} | add({py(ZW_IN, ZW_Y0 - 0.3, -0.8)}))""")
    P(f"def roof_zwerch_courses() = {px(CP, -4, 4)} | cut({wedge_at(0, -ZW_YJ, 0, -1, -_g)})")
    P(f"def roof_zwerch_courses_w() = {py(course_prof(ZW_HS, _th, 0.0, ZW_RISE), -(C + VERGE), -1.0)} | intersect({wedge_at(0, -ZW_YJ, 0, -1, _g)})")
    _zv = [valley_between((0.0, -_s, _c), (sg * _s, 0.0, _c), (0.0, -ZW_YJ, ZW_RISE), (sg * ZW_HS, -HS, 0.0), VAL_W, 0.12, 0.07)
           for sg in (1, -1)]
    P("def roof_zwerch_valleys() = union([" + ", ".join(t for t, _ in _zv) + "])")
    P("def roof_zwerch_valley_bed() = union([" + ", ".join(b_ for _, b_ in _zv) + "])")
    P(f"def roof_zwerch_trim() = {ridge_tiles(-4, 4)}")
    P(f"def roof_zwerch_bed() = {ridge_bed(-4, 4)}")
    P(f"def roof_zwerch_trim_w() = {tile_row(RIDGE_PROF, -(C + VERGE), -ZW_YJ + 0.3, (0, ZW_RISE))} | rot(0, 0, 90)")
    P(f"def roof_zwerch_bed_w() = {px(lift(RIDGE_BED, (0, ZW_RISE)), -(C + VERGE) + 0.012, -ZW_YJ + 0.3)} | rot(0, 0, 90)")
    P(f"def roof_zwerch_brackets() = {brackets(-4, 4, 1)} | add({brackets(-4, -3, -1)}) | add({brackets(3, 4, -1)})")
    def zw_board(sgn):
        zt_ = lambda a: ZW_RISE - a * TAN
        zfoot = FASCIA_B - 0.12
        a_h = (ZW_RISE - D - DROP - zfoot) / TAN
        top = [(0.004 + (ZW_HS - 0.004) * i / 6, zt_(0.004 + (ZW_HS - 0.004) * i / 6) + BOARD_UP) for i in range(7)]
        pts = top + [(ZW_HS, zfoot), (a_h, zfoot), (0.004, zt_(0.004) - D - DROP)]
        pts = [(sgn * x_, z) for x_, z in pts]
        return f"{py(pts if sgn < 0 else list(reversed(pts)), -(C + BX1), -(C + BX0))} | bevel(all, 0.025, segs=1)"
    P(f"def roof_zwerch_wood() = union([{zw_board(1)}, {zw_board(-1)}])")
print(f"kwalm W={W}: row {KW_K}, eave top {KW_ZE:.4f}, apex x {KW_XR:.4f}, half-length {KW_YE:.4f}, wall stops {KW_ZU - SEAT:.4f} over the wall top")

LSUF = f"_l{LOD}" if LOD else ""
if LOD:                                   # no bevels, fewer segments
    out = [re.sub(r"\s*\|\s*bevel\([^()]*\)", "", o) for o in out]
    out = [re.sub(r"segs=(\d+)", lambda m: f"segs={max(4, int(m.group(1)) // (2 if LOD == 1 else 3))}", o) for o in out]
if SUF or LSUF:                           # every def (and every use of one) gets the set's suffix
    names = sorted({m for o in out for m in re.findall(r'^def (\w+)\(', o, re.M)}, key=len, reverse=True)
    pat = re.compile(r'\b(' + '|'.join(names) + r')\(')
    out = [pat.sub(lambda m_: m_.group(1) + SUF + LSUF + '(', o) for o in out]
open(os.path.join(OUT, f'roof_kit2{SUF}{LSUF}_defs.sculta'), 'w').write("\n\n".join(out) + "\n")
if SUF or LSUF: raise SystemExit

# ===================================================================== the three demo buildings
RZ = EZ - SEAT
def block(x0, x1, y0, y1, h=EZ):
    L, Wd = x1 - x0, y1 - y0
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    nx, ny = int(round(L / 4)), int(round(Wd / 4))
    wins = [(x0 + 2 + 4 * i, y0, 3.0) for i in range(nx)] + [(x0 + 2 + 4 * i, y1, 3.0) for i in range(nx)]
    wins_y = [(x0, y0 + 2 + 4 * j, 3.0) for j in range(ny)] + [(x1, y0 + 2 + 4 * j, 3.0) for j in range(ny)]
    s = (f"box({f(L)}, {f(Wd)}, {h}, z0=0, at=({f(cx)}, {f(cy)}, 0)) | bevel(vertical, 0.12) | {STONE}"
         f" | add(box({f(L + 0.4)}, {f(Wd + 0.4)}, 0.9, z0=0, at=({f(cx)}, {f(cy)}, 0)) | bevel(top_rim, 0.12) | {TRIM})"
         f" | add(box({f(L + 0.2)}, {f(Wd + 0.2)}, 0.3, z0={h - 0.55}, at=({f(cx)}, {f(cy)}, 0)) | {TRIM})")
    if wins:
        s += f" | cut(box(1.0, 0.8, 1.8, at=[{', '.join(f'({f(a)}, {f(b)}, {f(c)})' for a, b, c in wins)}]) | {WIN})"
    if wins_y:
        s += f" | cut(box(0.8, 1.0, 1.8, at=[{', '.join(f'({f(a)}, {f(b)}, {f(c)})' for a, b, c in wins_y)}]) | {WIN})"
    return s
def place(expr, x, y, z, rz=0): return f"({expr}) | rot(0, 0, {rz}) | move({f(x)}, {f(y)}, {f(z)})"

S = []
cnt = {}
EXTRAS = {"roof_run_trim": ["roof_run_bed"], "roof_gable_trim": ["roof_gable_bed"], "roof_corner_trim": ["roof_corner_trim_y", "roof_corner_bed", "roof_corner_cap", "roof_corner_cap_bed", "roof_corner_valleys", "roof_corner_valley_bed"],
          "roof_tee_trim": ["roof_tee_trim_w", "roof_tee_bed", "roof_tee_cap", "roof_tee_cap_bed", "roof_tee_valleys", "roof_tee_valley_bed"], "roof_run_2_trim": ["roof_run_2_bed"],
          "roof_hip_trim": ["roof_hip_bed", "roof_hip_cap", "roof_hip_cap_bed"], "dormer_trim": ["dormer_bed", "dormer_valleys", "dormer_valley_bed"]}
def part(group, expr):
    exprs = [expr]
    for k, extra in EXTRAS.items():                     # a row of ridge/hip tiles brings its bed (and the hip its cap)
        if f"'{k}()'" in expr or f"({k}()" in expr:
            exprs += [expr.replace(f"{k}()", f"{e}()") for e in extra]
    for e in exprs:
        cnt[group] = cnt.get(group, 0) + 1
        S.append(f"{group}_{cnt[group]} = {e} | group(\"{group}\")")
A = -22.0
S.append(f"a_walls = {block(A - 6, A + 6, -4, 4)}")
S.append(f"a_gable = {place('gable_wall()', A - 6, 0, EZ, 180)}")
RO, RE = roofm('orange'), roofedge('orange')
part('a_roof', f"{place('roof_gable_end()', A - 6, 0, RZ, 180)} | {RO}")
part('a_roof', f"{place('roof_run()', A - 4, 0, RZ)} | {RO}")
part('a_roof', f"{place('roof_run()', A, 0, RZ)} | {RO}")
part('a_roof', f"{place('roof_hip_end()', A + 2, 0, RZ)} | {RO}")
part('a_roof', f"{place('dormer_roof()', A - 4, 0, RZ)} | {RO}")
part('a_trim', f"{place('roof_gable_trim()', A - 6, 0, RZ, 180)} | {RE}")
part('a_trim', f"{place('roof_run_trim()', A - 4, 0, RZ)} | {RE}")
part('a_trim', f"{place('roof_run_trim()', A, 0, RZ)} | {RE}")
part('a_trim', f"{place('roof_hip_trim()', A + 2, 0, RZ)} | {RE}")
part('a_trim', f"{place('dormer_trim()', A - 4, 0, RZ)} | {RE}")
part('a_brackets', f"{place('roof_run_brackets()', A - 4, 0, RZ)} | {WOOD}")
part('a_brackets', f"{place('roof_gable_wood()', A - 6, 0, RZ, 180)} | {WOOD}")
part('a_brackets', f"{place('roof_run_brackets()', A, 0, RZ)} | {WOOD}")
part('a_brackets', f"{place('roof_hip_brackets()', A + 2, 0, RZ)} | {WOOD}")
S.append(f"a_dormer = {place('dormer()', A - 4, 0, RZ)}")
S.append(f"a_chimney = chimney() | move({f(A + 0.5)}, 1.9, {f(RZ + ztop(1.9) - 0.6)})")

B = 2.0
MO, ME = roofm('magenta'), roofedge('magenta')
S.append(f"b_walls = {block(B - 8, B + 4, -4, 4)} | add({block(B - 4, B + 4, 4, 8)})")
S.append(f"b_gables = {place('gable_wall()', B - 8, 0, EZ, 180)} | add({place('gable_wall()', B + 4, 0, EZ, 0)})"
         f" | add({place('gable_wall()', B, -4, EZ, -90)}) | add({place('gable_wall()', B, 8, EZ, 90)})")
part('b_roof', f"{place('roof_corner()', B, 0, RZ)} | {MO}")
part('b_roof', f"{place('roof_run()', B - 6, 0, RZ)} | {MO}")
part('b_roof', f"{place('roof_gable_end()', B - 8, 0, RZ, 180)} | {MO}")
part('b_roof', f"{place('roof_run()', B, 6, RZ, 90)} | {MO}")
part('b_roof', f"{place('roof_gable_end()', B, 8, RZ, 90)} | {MO}")
part('b_trim', f"{place('roof_corner_trim()', B, 0, RZ)} | {ME}")
part('b_trim', f"{place('roof_run_trim()', B - 6, 0, RZ)} | {ME}")
part('b_trim', f"{place('roof_gable_trim()', B - 8, 0, RZ, 180)} | {ME}")
part('b_trim', f"{place('roof_run_trim()', B, 6, RZ, 90)} | {ME}")
part('b_trim', f"{place('roof_gable_trim()', B, 8, RZ, 90)} | {ME}")
part('b_brackets', f"{place('roof_corner_brackets()', B, 0, RZ)} | {WOOD}")
part('b_brackets', f"{place('roof_run_brackets()', B - 6, 0, RZ)} | {WOOD}")
part('b_brackets', f"{place('roof_gable_wood()', B - 8, 0, RZ, 180)} | {WOOD}")
part('b_brackets', f"{place('roof_gable_wood()', B, 8, RZ, 90)} | {WOOD}")
part('b_brackets', f"{place('roof_run_brackets()', B, 6, RZ, 90)} | {WOOD}")

T0 = 22.0
def tower_round(x, y, r, h, spire, col):
    return (f"cyl({r}, {h}, segs=48, z0=0) | {STONE} | add(cone({r + 0.4}, {r}, 1.2, segs=48, z0=0) | {TRIM}) | add(cyl({r + 0.16}, 0.3, segs=48, z0={h * 0.55}) | {TRIM})"
            f" | cut(box(0.8, 0.7, 1.4, at=({r}, 0, {h * 0.33})) | add(cyl(0.35, 0.8, segs=16, axis=x, at=({r}, 0, {h * 0.33 + 0.7}))) | radial(4, r=0) | rot(0, 0, 45) | {WIN})"
            f" | cut(box(0.8, 0.7, 1.2, at=({r}, 0, {h * 0.75})) | add(cyl(0.35, 0.8, segs=16, axis=x, at=({r}, 0, {h * 0.75 + 0.6}))) | radial(4, r=0) | {WIN})"
            f" | move({f(x)}, {f(y)}, 0)")
S.append(f"t_round = {tower_round(T0 - 6, 0, 2.2, 12, 'm', 'magenta')}")
S.append(f"t_round_roof = spire_round_m() | move({f(T0 - 6)}, 0, 12) | {roofm('magenta')}")
S.append(f"t_round_trim = spire_round_m_trim() | move({f(T0 - 6)}, 0, 12) | {roofedge('magenta')}")
S.append(f"t_round_top = finial({f(SH['round_m'] + 12)}) | move({f(T0 - 6)}, 0, 0)")
S.append(f"t_square = box(4.4, 4.4, 10, z0=0) | bevel(vertical, 0.15) | {STONE} | add(box(5.0, 5.0, 1.0, z0=0) | bevel(top_rim, 0.12) | {TRIM}) | add(box(4.6, 4.6, 0.3, z0=6.0) | {TRIM})"
         f" | cut(box(0.8, 5.0, 1.4, at=(0, 0, 3.8)) | {WIN}) | cut(box(5.0, 0.8, 1.4, at=(0, 0, 8.0)) | {WIN}) | move({f(T0 + 1)}, 0, 0)")
S.append(f"t_square_roof = spire_square_m() | move({f(T0 + 1)}, 0, 10) | {roofm('blue')}")
S.append(f"t_square_trim = spire_square_m_trim() | move({f(T0 + 1)}, 0, 10) | {roofedge('blue')}")
S.append(f"t_square_top = finial({f(SH['square_m'] + 10)}) | move({f(T0 + 1)}, 0, 0)")
S.append(f"t_turret = cyl(1.0, 8, segs=36, z0=0) | {STONE} | add(cone(1.3, 1.0, 0.9, segs=36, z0=0) | {TRIM}) | cut(box(0.5, 0.5, 0.9, at=(1.0, 0, 5.0)) | radial(4, r=0) | {WIN}) | move({f(T0 + 7)}, -1, 0)")
S.append(f"t_turret_roof = spire_octa_s() | move({f(T0 + 7)}, -1, 8) | {roofm('purple')}")
S.append(f"t_turret_trim = spire_octa_s_trim() | move({f(T0 + 7)}, -1, 8) | {roofedge('purple')}")
S.append(f"t_turret_top = finial({f(SH['octa_s'] + 8)}) | move({f(T0 + 7)}, -1, 0)")
S.append('grass = box(66, 22, 1.0, z0=-1.0) | move(3, 1, 0) | mat("grass", color=(0.47, 0.70, 0.36), roughness=1.0)')

open(os.path.join(OUT, 'roof_kit2.sculta'), 'w').write(open(os.path.join(OUT, 'roof_kit2_defs.sculta')).read() + "\n" + "\n".join(S) + "\n")
print(f"seat {SEAT:.3f}  eave z {EAVE_Z:.2f}  YB {YB:.2f}  ridge {RZ + RISE:.2f}  eave slope {slope_deg(HS - 0.05):.1f} deg")
