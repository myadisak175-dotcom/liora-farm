#!/usr/bin/env python3
"""The leaf serpent's head (assets/models/leaf-serpent-head.bin, .json, .webp) from the model the user sent.

The user (1 Dec 2026) sent an .fbx of its head (50,000 triangles; no UVs, no picture, no bones; sculpted after her creature
sheet: a dragon-like head of creased leaf plates with two curved horns, a bust's neck hanging under it) with her sheets
(grey sculpt views, the colour sheet: leaves and moss, white flowers, vines, branch horns, burning leaf tips, a cream
jaw), asking whether it could make the snake boss ("เอาโมเดลนี้ทำบอสงูได้ไหม"): the green hall's leaf serpent, tried as a
model ("อยากลองตัวโมเดลดู ว่าจะดูดีกว่าเดิมไหม"). Asked, she chose the sculpt's own shape with the sheet's detail ("ทรงตาม
โมเดล + รายละเอียด"), and wanted its mouth to open ("อยากให้อ้าปาก"). What is done, in the model's own units (it is 0.87
long, its snout +z, up +y):

  1. Its bust's neck cut off under its throat (TRIM: a plane, the cut closed), and fewer triangles (TRIS, quadric).
  2. Its mouth: a cavity taken out of it (manifold3d): a slit along its mouth's line (MOUTH, from its snout to its corners
     at Z_CORNER; GAP each side), deepening inside into a palate (DOME) and a floor (BOWL) LIP in from its sides; the
     jaw's weight of each point (1 under the line in front of its corners, eased out behind them under its throat), its
     HINGE across. Teeth (cones along both jaws, a fang a side) and a tongue on its floor, made here.
  3. What the full sculpt says at each point: how thick it is there (rays in), its AO (rays out), its curvature; its
     horns (grown from their tips while the sculpt stays a round tube, gaps filled); how far out along a plate each
     point is from its thick core.
  4. Normals split where it creases (50 degrees: the lips, the cut); an atlas (xatlas, TEX px).
  5. Its picture: the game's leaf tones (as the leaves' swarm) on its plates and skin, tips light, folds dark, a little
     olive on its thick skin; cream under its jaw and throat with plates across; an orange lip along its mouth's line;
     wood on its horns; amber eyes with slit pupils (EYE), dark nostrils (NOSTRIL); the tips of its big leaves behind its
     head and at its sides burning (เปลวพลัง); inside its mouth dark red, ridged above, darker toward its throat; white
     teeth, a pink tongue. Its alpha is 1 - how much it glows (WebP keeps colour only under what is opaque).
  6. The game's files, in metres (HEAD_M from the back of its skull to its snout, the coil's HEAD), its snout at 0, along -z:
     positions, normals, uv, the jaw's weight, what each point is (skin, inside its mouth, tooth, tongue), triangles; and
     where its hinge, eyes, throat and flame tips are (the .json).

Usage (from the repo folder):
  pip install numpy scipy pillow trimesh embreex manifold3d fast-simplification xatlas
  python3 tools/make-leaf-serpent-head.py [tools/models/leaf-serpent-head.fbx] [assets/models]
Takes some seconds. leaf-serpent-model.js reads what it writes.
"""
import json, os, struct, sys, time, zlib
import numpy as np
import scipy.sparse as sp, scipy.sparse.csgraph as csg
from scipy import ndimage
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree
from PIL import Image
import trimesh, manifold3d as m3d, fast_simplification, xatlas

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'models', 'leaf-serpent-head.fbx')
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(REPO, 'assets', 'models')
T0 = time.time()
def log(*a): print('[%5.1fs]' % (time.time() - T0), *a, flush=True)

# ============================================================================ numbers (the model's own units: it is 0.87 long)
TRIM = (0.18, 0.15, 0.15)          # its bust cut off under the plane through (z 0.15, y 0.18), rising 0.15 a unit toward the back
TRIS = 16000                       # triangles kept
MOUTH = [(0.70, 0.285), (0.47, 0.285), (0.43, 0.282), (0.38, 0.282), (0.32, 0.284), (0.26, 0.289), (0.21, 0.297), (0.16, 0.309)]
Z_CORNER = 0.16                    # its mouth's corners (the slit runs from here to its snout)
GAP, DOME, BOWL, LIP = 0.0012, 0.040, 0.016, 0.016
HINGE = (0.297, 0.135)             # (y, z) of its jaw's hinge, across
AXIS_Y, Z_SNOUT, Z_BACK = 0.30, 0.475, -0.12     # its head's axis (its neck runs on through it), its snout, the back of its skull
HEAD_M = 6.2                       # metres from the back of its skull to its snout (leaf-swarm-coil.js: HEAD)
EYE = dict(z=0.283, y=0.391, a=0.052, b=0.0245, tilt=-0.21, iz=0.288, iy=0.390, ir=0.0185)
NOSTRIL = dict(z=0.426, y=0.3055, a=0.0135, b=0.0036, tilt=-0.38)
TEX = 1024

def mouth_y(z):
    zs = np.array([p[0] for p in MOUTH])[::-1]; ys = np.array([p[1] for p in MOUTH])[::-1]
    return PchipInterpolator(zs, ys)(np.clip(z, zs[0], zs[-1]))
def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def to_m(V, F):
    return m3d.Manifold(m3d.Mesh(vert_properties=np.ascontiguousarray(V, np.float32), tri_verts=np.ascontiguousarray(F, np.uint32)))

# ============================================================================ mesh helpers
def vertex_normals(V, F):
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    fn = np.cross(b - a, c - a); N = np.zeros_like(V, dtype=np.float64)
    for k in range(3): np.add.at(N, F[:, k], fn)
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)
def edges_of(F):
    E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), axis=1); return np.unique(E, axis=0)
def adjacency(nv, F):
    E = edges_of(F)
    return sp.coo_matrix((np.ones(len(E) * 2), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(nv, nv)).tocsr()
def smooth_scalar(A, x, it=3):
    deg = np.asarray(A.sum(1)).ravel()
    for _ in range(it): x = 0.5 * x + 0.5 * (A @ x) / deg
    return x
class ml:                          # (as the steps below name them)
    vertex_normals = staticmethod(vertex_normals); edges_of = staticmethod(edges_of)
    adjacency = staticmethod(adjacency); smooth_scalar = staticmethod(smooth_scalar)

# ============================================================================ the FBX: a binary one's node tree (7.x)

class Node:
    __slots__ = ("name", "props", "children")
    def __init__(self, name, props, children):
        self.name, self.props, self.children = name, props, children
    def find(self, name):
        for c in self.children:
            if c.name == name:
                return c
        return None
    def findall(self, name):
        return [c for c in self.children if c.name == name]

def _read_prop(d, o):
    t = chr(d[o]); o += 1
    if t == 'Y': return struct.unpack_from('<h', d, o)[0], o + 2
    if t == 'C': return bool(d[o]), o + 1
    if t == 'I': return struct.unpack_from('<i', d, o)[0], o + 4
    if t == 'F': return struct.unpack_from('<f', d, o)[0], o + 4
    if t == 'D': return struct.unpack_from('<d', d, o)[0], o + 8
    if t == 'L': return struct.unpack_from('<q', d, o)[0], o + 8
    if t in 'SR':
        n = struct.unpack_from('<I', d, o)[0]; o += 4
        raw = d[o:o + n]; o += n
        if t == 'S':
            try: return raw.decode('utf-8'), o
            except UnicodeDecodeError: return raw, o
        return raw, o
    if t in 'fdlib':
        n, enc, clen = struct.unpack_from('<III', d, o); o += 12
        raw = d[o:o + clen]; o += clen
        if enc == 1: raw = zlib.decompress(raw)
        dt = {'f': '<f4', 'd': '<f8', 'l': '<i8', 'i': '<i4', 'b': 'u1'}[t]
        return np.frombuffer(raw, dtype=dt, count=n).copy(), o
    raise ValueError('bad prop type %r at %d' % (t, o - 1))

def _read_node(d, o, v):
    if v >= 7500:
        end, nprops, plen = struct.unpack_from('<QQQ', d, o); o += 24
    else:
        end, nprops, plen = struct.unpack_from('<III', d, o); o += 12
    nlen = d[o]; o += 1
    if end == 0:
        return None, o
    name = d[o:o + nlen].decode('ascii', 'replace'); o += nlen
    props = []
    for _ in range(nprops):
        p, o = _read_prop(d, o)
        props.append(p)
    children = []
    sentinel = 25 if v >= 7500 else 13
    while o < end:
        if end - o == sentinel:
            o = end
            break
        c, o = _read_node(d, o, v)
        if c is None:
            break
        children.append(c)
    return Node(name, props, children), end

def load(path):
    d = open(path, 'rb').read()
    assert d[:20] == b'Kaydara FBX Binary  '
    v = struct.unpack_from('<I', d, 23)[0]
    o = 27
    top = []
    while o < len(d):
        n, o2 = _read_node(d, o, v)
        if n is None:
            break
        top.append(n)
        o = o2
    return Node('ROOT', [], top), v


# ============================================================================ 1. read, trim, fewer triangles
root, _ = load(SRC)
geo = root.find('Objects').find('Geometry')
V0 = geo.find('Vertices').props[0].reshape(-1, 3).astype(np.float64)
pvi = geo.find('PolygonVertexIndex').props[0].astype(np.int64)
ends = np.where(pvi < 0)[0]; pvi[ends] = ~pvi[ends]
assert np.all(np.diff(np.r_[-1, ends]) == 3), 'only triangles'
F0 = pvi.reshape(-1, 3)
log('read', len(V0), 'points', len(F0), 'triangles')
ty, tz, rise = TRIM
n = np.array([0.0, 1.0, rise]); c = ty + rise * tz; nl = np.linalg.norm(n)
kept = to_m(V0, F0).trim_by_plane(normal=tuple((n / nl).tolist()), origin_offset=float(c / nl))
me = kept.to_mesh(); VH = np.asarray(me.vert_properties[:, :3], np.float64); FH = np.asarray(me.tri_verts, np.int64)
VL, FL = fast_simplification.simplify(VH.astype(np.float32), FH.astype(np.int32), target_reduction=1 - TRIS / len(FH), agg=5)
VL = VL.astype(np.float64); FL = FL.astype(np.int64)
log('trimmed', len(FH), '-> fewer', len(FL))

# ---------------------------------------------------------------- 2. the mouth: a cavity taken out of it
def half_width(V, F, zq):
    out = []
    for z in zq:
        y0 = float(mouth_y(z)); s = V[:, 2] - z; sv = s[F]
        msk = ~((sv > 0).all(1) | (sv < 0).all(1)); best = 0.0
        for f, svf in zip(F[msk], sv[msk]):
            pts = [V[f[a]] + (V[f[b]] - V[f[a]]) * (svf[a] / (svf[a] - svf[b])) for a, b in ((0, 1), (1, 2), (2, 0)) if (svf[a] > 0) != (svf[b] > 0)]
            if len(pts) == 2 and (pts[0][1] - y0) * (pts[1][1] - y0) <= 0 and abs(pts[1][1] - pts[0][1]) > 1e-9:
                x = pts[0][0] + (pts[1][0] - pts[0][0]) * (y0 - pts[0][1]) / (pts[1][1] - pts[0][1])
                if abs(x) < 0.2: best = max(best, abs(x))
        out.append(best)
    return np.array(out)
zq = np.linspace(Z_CORNER, 0.49, 34); hw = half_width(VL, FL, zq)
X, Z_END, NX, NZ = 0.30, 0.62, 40, 46
xs = np.linspace(-X, X, NX); zs = np.linspace(Z_CORNER, Z_END, NZ); W = np.interp(zs, zq, hw, right=0.0)
XX, ZZ = np.meshgrid(xs, zs, indexing='ij')
inner = np.maximum(W[None, :] - LIP, 0.0)
P = np.where(inner > 1e-4, np.clip(1 - (XX / np.maximum(inner, 1e-4)) ** 2, 0, 1), 0.0) ** 0.7
ramp = np.clip((ZZ - Z_CORNER) / 0.025, 0, 1) ** 0.5
ym = mouth_y(ZZ); Ytop = ym + GAP + DOME * P * ramp; Ybot = ym - GAP - BOWL * P * ramp
cv = np.zeros((NX * NZ * 2, 3)); vid = lambda i, j, top: (i * NZ + j) * 2 + (0 if top else 1)
for i in range(NX):
    for j in range(NZ):
        cv[vid(i, j, 1)] = (xs[i], Ytop[i, j], zs[j]); cv[vid(i, j, 0)] = (xs[i], Ybot[i, j], zs[j])
cf = []
for i in range(NX - 1):
    for j in range(NZ - 1):
        a, b, c_, e = vid(i, j, 1), vid(i + 1, j, 1), vid(i + 1, j + 1, 1), vid(i, j + 1, 1); cf += [(a, e, c_), (a, c_, b)]
        a, b, c_, e = vid(i, j, 0), vid(i + 1, j, 0), vid(i + 1, j + 1, 0), vid(i, j + 1, 0); cf += [(a, b, c_), (a, c_, e)]
for j in range(NZ - 1):
    for i, s in ((0, -1), (NX - 1, 1)):
        a, b, c_, e = vid(i, j, 1), vid(i, j + 1, 1), vid(i, j + 1, 0), vid(i, j, 0)
        cf += [(a, b, c_), (a, c_, e)] if s > 0 else [(a, c_, b), (a, e, c_)]
for i in range(NX - 1):
    for j, s in ((0, -1), (NZ - 1, 1)):
        a, b, c_, e = vid(i, j, 1), vid(i + 1, j, 1), vid(i + 1, j, 0), vid(i, j, 0)
        cf += [(a, b, c_), (a, c_, e)] if s < 0 else [(a, c_, b), (a, e, c_)]
cav = to_m(cv, np.array(cf)).as_original(); head = to_m(VL, FL).as_original()
res = head - cav
me = res.to_mesh(); V = np.asarray(me.vert_properties[:, :3], np.float64); F = np.asarray(me.tri_verts, np.int64)
ri, ro = np.asarray(me.run_index), np.asarray(me.run_original_id)
inmouth = np.zeros(len(F), bool)
for k, oid in enumerate(ro):
    if oid == cav.original_id(): inmouth[ri[k] // 3: ri[k + 1] // 3] = True
log('mouth cut:', len(F), 'triangles,', inmouth.sum(), 'inside it')

# ---------------------------------------------------------------- 3. its jaw's weights (1: turns with the jaw)
yc = float(mouth_y(Z_CORNER))
def jaw_weight(P):
    z, y = P[:, 2], P[:, 1]
    w = np.where((z >= Z_CORNER) & (y < mouth_y(z)), 1.0, 0.0)
    return np.where(z < Z_CORNER, smooth(Z_CORNER - 0.11, Z_CORNER, z) * smooth(yc, yc - 0.05, y), w)

# ---------------------------------------------------------------- 4. what the high mesh says at each point: thickness, AO, curvature, horns, plates
hm = trimesh.Trimesh(VH, FH, process=False); NH = ml.vertex_normals(VH, FH)
rng = np.random.default_rng(3)
a_ = np.cross(NH, [0, 0, 1.0]); bad = np.linalg.norm(a_, axis=1) < 1e-6; a_[bad] = np.cross(NH[bad], [1.0, 0, 0])
a_ /= np.linalg.norm(a_, axis=1, keepdims=True); b_ = np.cross(NH, a_)
D = np.full((len(VH), 9), np.nan)
for k in range(9):
    th = rng.uniform(0, 2 * np.pi, len(VH)); r = (np.tan(np.radians(25)) * np.sqrt(rng.uniform(0, 1, len(VH)))) if k else 0
    dirs = -NH + (a_ * np.cos(th)[:, None] + b_ * np.sin(th)[:, None]) * np.asarray(r)[..., None] if k else -NH
    dirs /= np.linalg.norm(dirs, axis=1, keepdims=True); o = VH + dirs * 2e-4
    loc, ir, _ = hm.ray.intersects_location(o, dirs, multiple_hits=False); D[ir, k] = np.linalg.norm(loc - o[ir], axis=1)
with np.errstate(all='ignore'): sdf = np.nanmedian(D, axis=1)
sdf[np.isnan(sdf)] = 0.5
occ = np.zeros(len(VH))
for k in range(64):
    u1, u2 = rng.uniform(0, 1, len(VH)), rng.uniform(0, 1, len(VH)); rr, ph = np.sqrt(u1), 2 * np.pi * u2
    dirs = NH * np.sqrt(1 - u1)[:, None] + a_ * (rr * np.cos(ph))[:, None] + b_ * (rr * np.sin(ph))[:, None]
    o = VH + NH * 3e-4; loc, ir, _ = hm.ray.intersects_location(o, dirs, multiple_hits=False)
    dist = np.linalg.norm(loc - o[ir], axis=1); hit = np.zeros(len(VH)); hit[ir] = np.clip(1 - dist / 0.12, 0, 1) ** 0.5
    occ += hit
ao = 1 - occ / 64
i0, i1, i2 = FH[:, 0], FH[:, 1], FH[:, 2]; v0, v1, v2 = VH[i0], VH[i1], VH[i2]
cot = lambda a, b: (a * b).sum(1) / np.linalg.norm(np.cross(a, b), axis=1).clip(1e-12)
c0, c1, c2 = cot(v1 - v0, v2 - v0), cot(v2 - v1, v0 - v1), cot(v0 - v2, v1 - v2)
Lc = sp.coo_matrix((np.r_[c0, c0, c1, c1, c2, c2] * 0.5, (np.r_[i1, i2, i2, i0, i0, i1], np.r_[i2, i1, i0, i2, i1, i0])), shape=(len(VH),) * 2).tocsr()
Lc = Lc - sp.diags(np.asarray(Lc.sum(1)).ravel())
area = np.zeros(len(VH)); fa = 0.5 * np.linalg.norm(np.cross(v1 - v0, v2 - v0), axis=1)
for k in range(3): np.add.at(area, FH[:, k], fa / 3)
Adj = ml.adjacency(len(VH), FH)
H = ml.smooth_scalar(Adj, ((Lc @ VH) / (2 * area[:, None]) * NH).sum(1), 2)
sdf = np.exp(ml.smooth_scalar(Adj, np.log(sdf), 2)); Hs = ml.smooth_scalar(Adj, H, 4)
E = ml.edges_of(FH); el = np.linalg.norm(VH[E[:, 0]] - VH[E[:, 1]], axis=1)
G = sp.coo_matrix((np.r_[el, el], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(VH),) * 2).tocsr()
horn = np.zeros(len(VH), bool); hornd = np.zeros(len(VH))
for sx in (1, -1):
    ok = (sdf > 0.015) & (sdf < 0.12) & (VH[:, 0] * sx > 0.03) & (Hs < -8)
    idx = np.where(ok)[0]; pos = -np.ones(len(VH), int); pos[idx] = np.arange(len(idx))
    tip = idx[np.argmax(VH[idx, 1])]
    dd = csg.dijkstra(G[idx][:, idx], indices=[pos[tip]])[0]; sel = np.isfinite(dd) & (dd < 0.8)
    horn[idx[sel]] = True; hornd[idx[sel]] = dd[sel]
# (closed: the inside of a bend, less round, filled; three rings out and back)
hf = horn.astype(float)
for _ in range(3): hf = np.maximum(hf, (Adj @ hf > 0).astype(float))
for _ in range(3): hf = np.minimum(hf, ((Adj @ (1 - hf)) == 0).astype(float))
horn = hf > 0.5
# (and what is left of a bend's inside, or a knob at a tip, filled: small patches ringed by horn)
near = (VH[:, 1] > 0.45) & (np.abs(VH[:, 0]) > 0.03) & ~horn
sub = np.where(near)[0]
if len(sub):
    ncomp, lab = csg.connected_components(Adj[sub][:, sub], directed=False)
    for k in range(ncomp):
        mem = sub[lab == k]
        if len(mem) > 400: continue
        rim = np.unique(Adj[mem].indices); rim = rim[~np.isin(rim, mem)]
        if len(rim) and horn[rim].mean() > 0.8: horn[mem] = True
for sx in (1, -1):                                              # (each horn's tip, whatever its shape)
    sel = np.where(np.sign(VH[:, 0]) == sx)[0]; t_ = sel[np.argmax(VH[sel, 1])]
    horn |= np.linalg.norm(VH - VH[t_], axis=1) < 0.045
core = sdf > 0.06
out_d = csg.dijkstra(G, indices=np.where(core)[0], min_only=True)            # how far out along a plate from the core
log('fields: horns', horn.sum(), 'of', len(VH))

# ---------------------------------------------------------------- 5. teeth and a tongue (their own little meshes)
def cone(base, up, r, h, seg=7):
    up = up / np.linalg.norm(up); a = np.cross(up, [1, 0, 0]); a /= np.linalg.norm(a); b = np.cross(up, a)
    pts = [base + (a * np.cos(t) + b * np.sin(t)) * r for t in np.linspace(0, 2 * np.pi, seg, endpoint=False)]
    pts = np.array(pts + [base + up * h]); tri = [(i, (i + 1) % seg, seg) for i in range(seg)]
    return pts, np.array(tri)
extras = []                                                    # (points, triangles, kind 2 tooth / 3 tongue, jaw weight)
for side in (1, -1):
    for k, z in enumerate(np.linspace(0.205, 0.455, 10)):
        w = float(np.interp(z, zq, hw)); x = side * max(0.0, w - 0.011 - 0.02 * (z > 0.43))
        y = float(mouth_y(z)); fang = k == 8
        hgt = 0.026 if fang else 0.012 + 0.004 * np.sin(k * 1.7) ** 2; r = 0.0062 if fang else 0.0042
        p, t = cone(np.array([x, y + GAP + 0.004, z]), np.array([side * -0.15, -1, 0.1]), r, hgt); extras.append((p, t, 2, 0.0))
        if k % 2 == 0 or k == 9:
            p, t = cone(np.array([x * 0.97, y - GAP - 0.004, z - 0.006]), np.array([side * -0.2, 1, 0.05]), r * 0.85, hgt * 0.8); extras.append((p, t, 2, 1.0))
# the tongue: a flattened, rounded body on the floor of the mouth, its tip forked a little
tu, tv = np.meshgrid(np.linspace(0, 1, 22), np.linspace(0, 2 * np.pi, 14), indexing='ij')
L0, L1 = 0.19, 0.41
tz = L0 + (L1 - L0) * tu; half = 0.028 * np.sin(np.pi * np.clip(tu * 0.92 + 0.08, 0, 1)) ** 0.6 + 0.002
tx = half * np.cos(tv) * (1 + 0.25 * np.clip((tu - 0.85) / 0.15, 0, 1) * np.sign(np.cos(tv)))
ty = np.array([[float(mouth_y(z)) for z in row] for row in tz]) - GAP - BOWL * 0.55 + 0.010 * np.sin(tv) * (1 - 0.6 * tu)
tp = np.stack([tx, ty, tz], -1).reshape(-1, 3); ttri = []
nu, nv = tu.shape
for i in range(nu - 1):
    for j in range(nv):
        a, b, c_, d_ = i * nv + j, i * nv + (j + 1) % nv, (i + 1) * nv + (j + 1) % nv, (i + 1) * nv + j
        ttri += [(a, b, c_), (a, c_, d_)]
extras.append((tp, np.array(ttri), 3, 1.0))
log('teeth and tongue:', len(extras) - 1, 'teeth')

# ---------------------------------------------------------------- 6. normals (split where it creases), the atlas
def split_normals(V, F, crease_deg=50):
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); fa = np.linalg.norm(fn, axis=1, keepdims=True); fn = fn / fa.clip(1e-15)
    cosc = np.cos(np.radians(crease_deg))
    # for each corner, the faces round its vertex within the crease
    vf = [[] for _ in range(len(V))]
    for fi, f in enumerate(F):
        for k in range(3): vf[f[k]].append(fi)
    newV, newN, remap = [], [], {}
    Fo = np.zeros_like(F)
    for fi, f in enumerate(F):
        for k in range(3):
            v = f[k]; group = [g for g in vf[v] if fn[g] @ fn[fi] > cosc]
            nrm = (fn[group] * fa[group]).sum(0); nrm /= np.linalg.norm(nrm) + 1e-15
            key = (v, tuple(np.round(nrm, 3)))
            if key not in remap: remap[key] = len(newV); newV.append(v); newN.append(nrm)
            Fo[fi, k] = remap[key]
    return np.array(newV), np.array(newN), Fo
src, NN, FF = split_normals(V, F)
VV = V[src]
log('normals: points', len(V), '->', len(VV))
# the extras appended (their own normals, smooth)
kinds = np.where(inmouth[np.arange(len(FF))], 1, 0)                 # per face: 0 skin, 1 inside its mouth
allV, allN, allF, allK, jw_extra = [VV], [NN], [FF], [kinds], [np.full(len(VV), np.nan)]
base = len(VV)
for p, t, kind, jw in extras:
    nrm = ml.vertex_normals(p, t); allV.append(p); allN.append(nrm); allF.append(t + base); allK.append(np.full(len(t), kind)); jw_extra.append(np.full(len(p), jw)); base += len(p)
VV = np.concatenate(allV); NN = np.concatenate(allN); FF = np.concatenate(allF); KF = np.concatenate(allK); JWx = np.concatenate(jw_extra)
JW = np.where(np.isnan(JWx), jaw_weight(VV), JWx)
atlas = xatlas.Atlas(); atlas.add_mesh(VV.astype(np.float32), FF.astype(np.uint32), NN.astype(np.float32))
co = xatlas.ChartOptions(); co.max_iterations = 2
po = xatlas.PackOptions(); po.resolution = TEX; po.padding = 3; po.bilinear = True; po.bruteForce = False
atlas.generate(co, po)
vmap, FA, UV = atlas[0]
VA, NA, JA = VV[vmap], NN[vmap], JW[vmap]
log('atlas:', len(VA), 'points', len(FA), 'triangles, utilisation', round(float(atlas.utilization), 3))

# ============================================================================ 5. the picture
def hexc(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
def mix(a, b, t): t = np.asarray(t, float)[..., None] if np.ndim(t) else t; return a + (b - a) * t
R = TEX
fid = -np.ones((R, R), np.int32); bary = np.zeros((R, R, 3), np.float32)
UVp = UV * R - 0.5
for f, (a, b, c) in enumerate(FA):
    pa, pb, pc = UVp[a], UVp[b], UVp[c]
    x0, x1 = int(np.floor(min(pa[0], pb[0], pc[0]))) - 1, int(np.ceil(max(pa[0], pb[0], pc[0]))) + 1
    y0, y1 = int(np.floor(min(pa[1], pb[1], pc[1]))) - 1, int(np.ceil(max(pa[1], pb[1], pc[1]))) + 1
    x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, R - 1), min(y1, R - 1)
    if x1 < x0 or y1 < y0: continue
    gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
    d = (pb[1] - pc[1]) * (pa[0] - pc[0]) + (pc[0] - pb[0]) * (pa[1] - pc[1])
    if abs(d) < 1e-12: continue
    l0 = ((pb[1] - pc[1]) * (gx - pc[0]) + (pc[0] - pb[0]) * (gy - pc[1])) / d
    l1 = ((pc[1] - pa[1]) * (gx - pc[0]) + (pa[0] - pc[0]) * (gy - pc[1])) / d
    l2 = 1 - l0 - l1
    ins = (l0 >= -0.02) & (l1 >= -0.02) & (l2 >= -0.02)
    yy, xx = gy[ins], gx[ins]
    fid[yy, xx] = f; bary[yy, xx] = np.stack([l0[ins], l1[ins], l2[ins]], 1)
cov = fid >= 0
ty, tx = np.nonzero(cov); f = fid[ty, tx]; bw = np.clip(bary[ty, tx], 0, 1); bw /= bw.sum(1, keepdims=True)
P = (VA[FA[f]] * bw[..., None]).sum(1); Nn = (NA[FA[f]] * bw[..., None]).sum(1); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True) + 1e-9
kind = KF[f]
log('texels', cov.sum())

# ---------------------------------------------------------------- the high mesh's fields at each texel (4 nearest, by distance)
tree = cKDTree(VH); dd, ii = tree.query(P, k=4); wgt = 1 / (dd + 1e-4); wgt /= wgt.sum(1, keepdims=True)
fld = lambda a: (a[ii] * wgt).sum(1)
f_sdf, f_ao, f_H, f_horn, f_out = fld(sdf), fld(ao), fld(H), fld(horn.astype(float)), fld(np.minimum(out_d, 0.3))
x, y, z = P[:, 0], P[:, 1], P[:, 2]
rng = np.random.default_rng(5)
def noise3(P, freq, n=6, seed=0):
    r = np.random.default_rng(seed); acc = np.zeros(len(P))
    for _ in range(n):
        d = r.normal(size=3); d /= np.linalg.norm(d); acc += np.sin(P @ d * freq * r.uniform(0.7, 1.4) + r.uniform(0, 6.3))
    return acc / np.sqrt(n)
nz1, nz2 = noise3(P, 60, seed=1), noise3(P, 190, seed=2)

# ---------------------------------------------------------------- colours
LEAF = [hexc(h) for h in ('#2c4520', '#466533', '#728e3e', '#a6b822', '#dde43a')]
def ramp(cols, v):
    v = np.clip(v, 0, 1) * (len(cols) - 1); i = np.clip(np.floor(v).astype(int), 0, len(cols) - 2); t = (v - i)[:, None]
    C = np.array(cols); return C[i] + (C[i + 1] - C[i]) * t
col = np.zeros((len(P), 3)); glow = np.zeros(len(P))

# skin and plates: the leaves' tones by light-independent shape (tips light, folds dark)
ridge = np.clip(-f_H / 45, 0, 1); valley = np.clip(f_H / 45, 0, 1)
thin = f_sdf < 0.05
tip = smooth(0.0, 0.10, f_out)
v = 0.50 + 0.26 * tip + 0.16 * ridge - 0.22 * valley - 0.30 * (1 - f_ao) + 0.03 * nz1 + 0.02 * nz2
v = np.where(thin, v + 0.04, v - 0.05)
green = ramp(LEAF, v)
olive = ramp([hexc('#2f4a1e'), hexc('#4a6a2b'), hexc('#6f8f3a'), hexc('#97ad4a')], v)
col[:] = np.where(thin[:, None], green, mix(green, olive, 0.45))

# the lower jaw and the throat: cream, plates across the underside
my = mouth_y(z)
cream_line = np.where(z >= Z_CORNER, my, np.interp(z, [-0.4, -0.1, 0.05, 0.12, Z_CORNER], [0.25, 0.228, 0.236, 0.262, float(mouth_y(Z_CORNER))]))
cream_w = smooth(0.0, 0.010, cream_line - y) * (1 - smooth(0.02, 0.05, f_out * (1 - smooth(0.06, 0.03, f_sdf))))
under = smooth(-0.1, -0.5, Nn[:, 1])
cr = mix(hexc('#ecdcb4'), hexc('#f6ecd2'), 0.5 + 0.5 * np.clip(0.6 * nz1, -1, 1))
cr = cr * (0.78 + 0.22 * f_ao)[:, None]
ph = (z / 0.028) % 1.0; groove = smooth(0.14, 0.0, np.minimum(ph, 1 - ph)) * under
lip_e = smooth(0.35, 0.0, ph) * under * 0.5
cr = mix(cr, hexc('#c7a97b'), groove * 0.75); cr = mix(cr, hexc('#fbf3df'), lip_e * 0.6)
col = mix(col, cr, cream_w)

# the lips: orange, warm, along the mouth's line, outside
dup, ddn = y - my, my - y
front = z >= Z_CORNER - 0.005
lipu = smooth(0.016, 0.004, dup) * (dup > -0.0005) * front * smooth(Z_CORNER, Z_CORNER + 0.03, z)
lipd = smooth(0.012, 0.003, ddn) * (ddn > -0.0005) * front * smooth(Z_CORNER, Z_CORNER + 0.03, z)
orange = mix(hexc('#d8702c'), hexc('#f3a64a'), 0.5 + 0.4 * nz1)
col = mix(col, orange, np.clip(lipu + lipd, 0, 1) * (kind == 0))

# horns: wood, streaked along, lighter toward their tips
hw_ = smooth(0.35, 0.65, f_horn)
wood_v = 0.45 + 0.18 * np.sin(z * 140 + x * 60 + 3 * nz1) * 0.5 + 0.25 * (1 - smooth(0.0, 0.25, np.abs(y - 0.77) + np.abs(z + 0.37))) - 0.3 * (1 - f_ao)
wood = ramp([hexc('#3b2618'), hexc('#5a3c25'), hexc('#7d5838'), hexc('#a5805a'), hexc('#cdb08a')], wood_v)
col = mix(col, wood, hw_)

# flames at the tips of the big plates at the back and at the sides (เปลวพลัง)
zone = np.maximum(smooth(-0.16, -0.26, z), smooth(0.20, 0.27, np.abs(x)) * smooth(0.12, 0.02, z))
flame_t = smooth(0.035, 0.12, f_out) * zone * thin * (1 - hw_)
fl = np.where((flame_t > 0.6)[:, None], mix(hexc('#ffd54a'), hexc('#ff8a2a'), smooth(0.6, 1.0, flame_t)), mix(col, hexc('#ffd54a'), smooth(0.0, 0.6, flame_t)))
col = mix(col, fl, smooth(0.0, 0.25, flame_t))
glow = np.maximum(glow, smooth(0.25, 1.0, flame_t) ** 1.3)

# eyes: amber almonds, a slit pupil (seen from the side)
side = np.sign(x)
sx = (np.abs(x) > 0.05) & (Nn[:, 0] * side > 0.2) & (kind == 0)
def local(cz, cy, tilt):
    dz, dy = z - cz, y - cy; c, s = np.cos(tilt), np.sin(tilt); return dz * c - dy * s, dz * s + dy * c
eu, ev = local(EYE['z'], EYE['y'], EYE['tilt'])
alm = (np.abs(ev) < EYE['b'] * np.clip(1 - (eu / EYE['a']) ** 2, 0, 1) ** 0.75) & sx
rim = (np.abs(ev) < (EYE['b'] + 0.004) * np.clip(1 - (eu / (EYE['a'] + 0.006)) ** 2, 0, 1) ** 0.75) & sx & ~alm
ri = np.hypot(z - EYE['iz'], (y - EYE['iy']) * 0.9)
eyec = mix(hexc('#ffe48a'), hexc('#ff9a26'), smooth(0.004, EYE['ir'], ri))
eyec = mix(eyec, hexc('#c94a17'), smooth(EYE['ir'] * 0.9, EYE['ir'] * 1.5, ri))
pup = (np.abs(z - EYE['iz']) < 0.0034 * np.clip(1 - ((y - EYE['iy']) / 0.021) ** 2, 0, 1) ** 0.5) & alm
eyec[pup] = hexc('#2a1006')
col[alm] = eyec[alm]; col[rim] = hexc('#1f2f15')
glow[alm & ~pup] = 1.0
# nostrils
nu, nv = local(NOSTRIL['z'], NOSTRIL['y'], NOSTRIL['tilt'])
nos = ((nu / NOSTRIL['a']) ** 2 + (nv / NOSTRIL['b']) ** 2 < 1) & (np.abs(x) > 0.02) & (kind == 0)
col[nos] = hexc('#1b2412')

# inside the mouth: dark red, ridged above, darker toward the throat; teeth; tongue
im = kind == 1
back = smooth(Z_CORNER + 0.09, Z_CORNER + 0.005, z)
pal = im & (y > my)
rid = 0.5 + 0.5 * np.sin(z * 2 * np.pi / 0.017)
mc = np.where(pal[:, None], mix(hexc('#7d2a30'), hexc('#a8464c'), rid * smooth(0.2, 0.3, z)), mix(hexc('#a8434c'), hexc('#c45d62'), 0.5 + 0.3 * nz1))
mc = mix(mc, hexc('#2a0b0f'), back ** 1.2)
col[im] = mc[im]
col[kind == 2] = mix(hexc('#efe4c6'), hexc('#fbf5e4'), 0.5 + 0.4 * nz2)[kind == 2]
tg = kind == 3
col[tg] = mix(hexc('#c4546a'), hexc('#e98496'), smooth(-0.6, 1.0, Nn[:, 1]))[tg]
col[tg & (np.abs(x) < 0.0025)] = hexc('#9e3a4c')

# ---------------------------------------------------------------- the picture: padded out past every island's edge
img = np.zeros((R, R, 4), np.float32); img[..., 3] = 1
img[ty, tx, :3] = np.clip(col, 0, 1); img[ty, tx, 3] = 1 - np.clip(glow, 0, 1)        # (alpha: 1 - glow, so the picture is opaque where nothing glows: WebP keeps colour under it)
mask = cov.copy()
for _ in range(8):
    grown = ndimage.binary_dilation(mask)
    ring = grown & ~mask
    if not ring.any(): break
    acc = np.zeros((R, R, 4)); cnt = np.zeros((R, R))
    for dy_ in (-1, 0, 1):
        for dx_ in (-1, 0, 1):
            sh = np.roll(np.roll(img, dy_, 0), dx_, 1); m = np.roll(np.roll(mask, dy_, 0), dx_, 1)
            acc += sh * m[..., None]; cnt += m
    img[ring] = (acc[ring] / np.maximum(cnt[ring], 1)[:, None]); mask = grown
im8 = (img * 255 + 0.5).astype(np.uint8)
im8 = im8[::-1]                                     # (row 0 at v = 1: a picture's top)
Image.fromarray(im8, 'RGBA').save(os.path.join(OUT, 'leaf-serpent-head.webp'), 'WEBP', quality=90, method=6, exact=True, alpha_quality=100)

# ============================================================================ 6. the game's files
S = HEAD_M / (Z_SNOUT - Z_BACK)
def g(p): p = np.asarray(p, float); return np.stack([p[..., 0], p[..., 1] - AXIS_Y, p[..., 2] - Z_SNOUT], -1) * S
P = g(VA).astype(np.float32)
Nq = np.clip(np.round(NA * 127), -127, 127).astype(np.int8)
Nq4 = np.zeros((len(NA), 4), np.int8); Nq4[:, :3] = Nq
UVq = np.clip(np.round(UV * 65535), 0, 65535).astype(np.uint16)
J8 = np.clip(np.round(JA * 255), 0, 255).astype(np.uint8)
kindv = np.zeros(len(VA), np.uint8)
for k in (1, 2, 3):
    kindv[np.unique(FA[KF == k])] = k
assert len(VA) < 65536
I16 = FA.astype(np.uint16)
blobs = [P.tobytes(), Nq4.tobytes(), UVq.tobytes(), J8.tobytes(), kindv.tobytes()]
offs, b = [], b''
for x in blobs:
    while len(b) % 4: b += b'\0'
    offs.append(len(b)); b += x
while len(b) % 4: b += b'\0'
offs.append(len(b)); b += I16.tobytes()
open(os.path.join(OUT, 'leaf-serpent-head.bin'), 'wb').write(b)

# where things are, for the game (game metres, the head's own frame)
def outer_x(yv, zv):
    sel = (np.abs(VH[:, 1] - yv) < 0.008) & (np.abs(VH[:, 2] - zv) < 0.008)
    return float(np.abs(VH[sel, 0]).max())
ex = outer_x(EYE['y'], EYE['iz'])
eyes = [g([s * ex, EYE['iy'], EYE['iz']]).round(4).tolist() for s in (1, -1)]
hinge = g([0, HINGE[0], HINGE[1]]).round(4).tolist()
throat = g([0, float(mouth_y(0.19)), 0.19]).round(4).tolist()
# flame tips: the plates' furthest points in the flame zones (one per plate: greedy, 0.07 apart)
zone = np.maximum(np.clip((-0.16 - VH[:, 2]) / 0.1, 0, 1), np.clip((np.abs(VH[:, 0]) - 0.2) / 0.07, 0, 1) * (VH[:, 2] < 0.12))
cand = np.where((zone > 0.5) & (out_d > 0.08) & (sdf < 0.05) & ~horn)[0]
cand = cand[np.argsort(-out_d[cand])]
tips = []
for i in cand:
    if all(np.linalg.norm(VH[i] - VH[j]) > 0.07 for j in tips): tips.append(i)
    if len(tips) >= 12: break
# (made even, side for side: each tip and its mirror, if the other side has none near it; and its rearmost plate's tip)
rear = np.where((sdf < 0.05) & ~horn & (np.abs(VH[:, 0]) < 0.06))[0]; rear = rear[np.argmin(VH[rear, 2])]
pts = [VH[i] for i in tips]
for p_ in list(pts):
    mp = p_ * np.array([-1, 1, 1])
    if all(np.linalg.norm(mp - q) > 0.06 for q in pts): pts.append(mp)
pts.append(VH[rear])
tree_h = __import__('scipy.spatial', fromlist=['cKDTree']).cKDTree(VH)
tips = [int(tree_h.query(p_)[1]) for p_ in pts]
flames = []
for i in tips:
    # its way out: from the core point nearest it toward the tip
    near_core = np.where(sdf > 0.06)[0]
    c = VH[near_core[np.argmin(np.linalg.norm(VH[near_core] - VH[i], axis=1))]]
    d = VH[i] - c; d /= np.linalg.norm(d) + 1e-9
    flames.append({'at': g(VH[i]).round(4).tolist(), 'dir': [round(float(d[0]), 4), round(float(d[1]), 4), round(float(d[2]), 4)], 'reach': round(float(out_d[i] * S), 3)})
lo, hi = P.min(0), P.max(0)
meta = {
    'about': 'the leaf serpent\'s head (tools/make-leaf-serpent-head.py): game metres, its snout at 0, along -z to the back of its skull at -%.1f, up +y; '
             'positions float32 xyz, normals int8 xyzw, uv uint16 (0..65535), jaw uint8 (0..255: how much a point turns with the jaw), '
             'kind uint8 (0 skin, 1 inside its mouth, 2 tooth, 3 tongue), then uint16 triangles' % HEAD_M,
    'points': int(len(VA)), 'triangles': int(len(FA)), 'offsets': offs, 'bytes': len(b),
    'scale': round(S, 5), 'head': HEAD_M, 'hinge': hinge, 'eyes': eyes, 'eyeSize': round(EYE['a'] * S, 3), 'throat': throat,
    'flames': flames, 'bounds': [lo.round(3).tolist(), hi.round(3).tolist()],
    'mouthCorner': round((Z_CORNER - Z_SNOUT) * S, 3),
}
json.dump(meta, open(os.path.join(OUT, 'leaf-serpent-head.json'), 'w'), indent=1)
log('wrote', os.path.join(OUT, 'leaf-serpent-head.*'), ':', len(VA), 'points,', len(FA), 'triangles,', len(b) // 1024, 'KB;', len(flames), 'flames')
