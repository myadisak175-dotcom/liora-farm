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
     HINGE across. Teeth made here, cones on its gums in two rows (ZT: twelve a side above with a long fang second from
     the front, eleven a side below between them); each tooth's tip carries its length (a normal's fourth number, a share
     of TOOTH_MAX), so the game draws it back into its gum while its mouth is shut. A tongue on its floor, broad at its
     root, grooved down its middle, forked at its end.
  3. What the full sculpt says at each point: how thick it is there (rays in), its AO (rays out), its curvature; its
     horns (grown from their tips while the sculpt stays a round tube, gaps filled); how far out along a plate each
     point is from its thick core; ITS EYEBALLS (grown from the outermost point near EYE_SEED while the sculpt stays
     round, EYE_ROUND: the creases of its lids stop it; each one's frame, outline and dome measured); its nostrils (the
     pits sculpted in its snout near NOSTRIL, where the sculpt is shut in).
  4. Normals split where it creases (50 degrees: the lips, the cut); an atlas (xatlas, TEX px).
  5. Its picture: the game's leaf tones (as the leaves' swarm) on its plates and skin, tips light, folds dark, a little
     olive on its thick skin; cream under its jaw and throat with plates across; an orange lip along its mouth's line;
     wood on its horns; its eye sockets dark (the eyes themselves are not painted: the game draws them, in the frames
     this writes, so they are sharp from as near as the camera goes: the user, of a painted one, "texture ตรงตายังผิด");
     its nostrils dark; the tips of its big leaves behind its head and at its sides burning (เปลวพลัง); inside its mouth
     her sheet's warm orange (the user, of the first one's dark red: "texture ในปากก็ยังไม่สวย"), lighter on its gums,
     deeper and darker toward its throat, soft ridges across its palate; ivory teeth, yellower at their gums; a coral
     tongue, darker down its groove. Its alpha is 1 - how much it glows (WebP keeps colour only under what is opaque).
  6. The game's files, in metres (HEAD_M from the back of its skull to its snout, the coil's HEAD), its snout at 0, along -z:
     positions, normals (and a tooth's length), uv, the jaw's weight, what each point is (skin, inside its mouth, tooth,
     tongue), triangles; and where its hinge, eyes (frame, outline, dome), throat and flame tips are (the .json).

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
EYE_SEED = (0.39, 0.28)            # (y, z) near the middle of an eyeball: its outermost point there is where the eyeball is grown from
EYE_ROUND = 12                     # the sculpt's curvature under which a point is still the eyeball (its lids' creases are far over it)
NOSTRIL = (0.303, 0.418, 0.034)    # (y, z, reach) of the pit sculpted in its snout, each side
TOOTH_MAX = 1.0                    # m (the game's): a tooth's length is kept as a share of this (a normal's fourth number)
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
# its eyeballs: the round between its lids. Grown from its outermost point there over the sculpt while it stays round:
# the creases where its lids meet it stop it. Each one's own frame: its middle, the way out of it (n), along it toward
# its snout (u), up across it (v); its outline in that frame (its half length; its upper and lower edges, each
# sqrt(1 - s^2) (c0 + c1 s + c2 s^2) from its middle line, s -1 at its back corner .. 1 at its front); and how it domes
# out of that frame (so the game can tell the eyeball from a brow that hangs over it)
eyeball = np.zeros(len(VH), bool); EYES = []; eye_pts = []
tri_mid = VH[FH].mean(1)
for sx in (1, -1):
    sel = np.where((np.abs(VH[:, 2] - EYE_SEED[1]) < 0.01) & (np.abs(VH[:, 1] - EYE_SEED[0]) < 0.008) & (VH[:, 0] * sx > 0.05))[0]
    seed = sel[np.argmax(VH[sel, 0] * sx)]
    ok = (H < EYE_ROUND) & (np.linalg.norm(VH - VH[seed], axis=1) < 0.12) & (VH[:, 0] * sx > 0.03)
    m_ = ok[E[:, 0]] & ok[E[:, 1]]
    A_ = sp.coo_matrix((np.ones(m_.sum() * 2), (np.r_[E[m_, 0], E[m_, 1]], np.r_[E[m_, 1], E[m_, 0]])), shape=(len(VH),) * 2).tocsr()
    lab = csg.connected_components(A_, directed=False)[1]; comp = np.where(lab == lab[seed])[0]
    assert 30 < len(comp) < 400, 'the eyeball was not found (%d points)' % len(comp)
    eyeball[comp] = True
    w_ = area[comp]; c_e = (VH[comp] * w_[:, None]).sum(0) / w_.sum(); n_e = (NH[comp] * w_[:, None]).sum(0); n_e /= np.linalg.norm(n_e)
    Q = VH[comp] - c_e; Q = Q - np.outer(Q @ n_e, n_e)
    u_e = np.linalg.eigh((Q * w_[:, None]).T @ Q)[1][:, -1]; u_e *= np.sign(u_e[2]); v_e = np.cross(n_e, u_e); v_e *= np.sign(v_e[1])
    # points scattered over the sculpt's triangles there: those on the eyeball (a triangle across its edge: its nearer half)
    near_tri = np.where(np.linalg.norm(tri_mid - c_e, axis=1) < 0.14)[0]
    rb = np.random.default_rng(11).dirichlet((1, 1, 1), size=(len(near_tri), 60))
    pts = np.einsum('tsk,tkc->tsc', rb, VH[FH[near_tri]]).reshape(-1, 3)
    pts = pts[(np.einsum('tsk,tk->ts', rb, eyeball[FH[near_tri]].astype(float)) > 0.5).reshape(-1)]
    eye_pts.append(pts)
    q_ = pts - c_e; X_ = q_ @ u_e; e0 = (X_.min() + X_.max()) / 2; a_e = float((X_.max() - X_.min()) / 2); c_e = c_e + u_e * e0
    q_ = pts - c_e; X_, Y_, D_ = q_ @ u_e, q_ @ v_e, q_ @ n_e
    sb = np.linspace(-0.96, 0.96, 29); sm = (sb[:-1] + sb[1:]) / 2; top = np.zeros(len(sm)); bot = np.zeros(len(sm))
    for i_ in range(len(sm)):
        yy_ = Y_[(X_ / a_e >= sb[i_]) & (X_ / a_e < sb[i_ + 1])]; top[i_], bot[i_] = np.percentile(yy_, 98), np.percentile(yy_, 2)
    Bm = np.stack([np.ones_like(sm), sm, sm * sm], 1); rt = np.sqrt(1 - sm * sm)
    T_ = np.linalg.lstsq(Bm, top / rt, rcond=None)[0]; B_ = np.linalg.lstsq(Bm, -bot / rt, rcond=None)[0]
    dome = np.linalg.lstsq(np.stack([np.ones_like(X_), X_, X_ * X_, Y_ * Y_], 1), D_, rcond=None)[0]
    EYES.append(dict(at=c_e, n=n_e, u=u_e, v=v_e, a=a_e, top=T_, bot=B_, dome=dome, tall=float((top - bot).max() / 2)))
eye_pts = np.concatenate(eye_pts)
# its nostrils: the pits sculpted in its snout (where the sculpt is shut in, near where they are)
nostril = np.zeros(len(VH))
for sx in (1, -1):
    sel = np.where((np.abs(VH[:, 1] - NOSTRIL[0]) < NOSTRIL[2]) & (np.abs(VH[:, 2] - NOSTRIL[1]) < NOSTRIL[2]) & (VH[:, 0] * sx > 0.0) & (ao < 0.6))[0]
    c_n = VH[sel].mean(0)
    nostril = np.maximum(nostril, smooth(0.62, 0.3, ao) * smooth(NOSTRIL[2], NOSTRIL[2] * 0.6, np.linalg.norm(VH - c_n, axis=1)))
log('fields: horns', horn.sum(), 'of', len(VH), '; eyeballs', eyeball.sum(), 'points; half length and height', [(round(e_['a'], 4), round(e_['tall'], 4)) for e_ in EYES])

# ---------------------------------------------------------------- 5. teeth and a tongue (their own little meshes)
# a tooth: a cone on its gum. Its tip's normal is the way it points and its length goes with it (tw): the game draws the
# tip back into the gum while its mouth is shut (no tooth through a closed lip), and out as its jaws part
def tooth(base, up, r, h, seg=8):
    up = up / np.linalg.norm(up); a = np.cross(up, [1, 0, 0]); a /= np.linalg.norm(a); b = np.cross(up, a)
    ring = [base + (a * np.cos(t) + b * np.sin(t)) * r for t in np.linspace(0, 2 * np.pi, seg, endpoint=False)]
    pts = np.array(ring + [base + up * h]); tri = np.array([(i, (i + 1) % seg, seg) for i in range(seg)])
    nrm = ml.vertex_normals(pts, tri); nrm[seg] = up
    tw = np.zeros(seg + 1); tw[seg] = h
    return pts, tri, nrm, tw
extras = []                                                    # (points, triangles, kind 2 tooth / 3 tongue, jaw weight, normals or None, tooth length)
ZT = np.linspace(0.198, 0.460, 12); stepz = ZT[1] - ZT[0]
for side in (1, -1):
    # its upper teeth, pointing down and a little back, a long fang second from the front; its lower ones between them
    for k, z in enumerate(ZT):
        w = float(np.interp(z, zq, hw)); x = side * max(0.007, w - 0.0115); y = float(mouth_y(z)); fang = k == len(ZT) - 2
        hgt = 0.035 if fang else 0.021 + 0.006 * (k % 2) + 0.003 * np.sin(k * 2.3); r = 0.0090 if fang else 0.0074
        if k == len(ZT) - 1: hgt, r = 0.016, 0.0062
        pts_, tri_, nrm_, tw_ = tooth(np.array([x, y + GAP + 0.004, z]), np.array([side * -0.12, -1, -0.2]), r, hgt)
        extras.append((pts_, tri_, 2, 0.0, nrm_, tw_))
    for k, z in enumerate(ZT[:-1] + stepz / 2):
        w = float(np.interp(z, zq, hw)); x = side * max(0.007, w - 0.0135) * 0.985; y = float(mouth_y(z))
        hgt = 0.017 + 0.005 * ((k + 1) % 2) + 0.002 * np.sin(k * 1.9); r = 0.0066
        pts_, tri_, nrm_, tw_ = tooth(np.array([x, y - GAP - 0.004, z]), np.array([side * -0.15, 1, -0.15]), r, hgt)
        extras.append((pts_, tri_, 2, 1.0, nrm_, tw_))
n_teeth = len(extras)
# its tongue: broad and flat at its root, narrowing, a groove down it, lying on the floor of its mouth with its end
# lifted a little; then forked: two prongs
def tube(zz, cx, cy, hwid, hthk, seg=12, groove=0.0):
    rows = []
    for z_, x_, y_, w_, t_ in zip(zz, cx, cy, hwid, hthk):
        th = np.linspace(0, 2 * np.pi, seg, endpoint=False); ct, st = np.cos(th), np.sin(th)
        py = y_ + t_ * st - groove * t_ * np.exp(-(ct / 0.32) ** 2) * (st > 0)
        rows.append(np.stack([x_ + w_ * ct, py, np.full(seg, z_)], 1))
    tri = []
    for i in range(len(zz) - 1):
        for j in range(seg):
            a_, b_, c_, d_ = i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j
            tri += [(a_, b_, c_), (a_, c_, d_)]
    return np.concatenate(rows), np.array(tri)
floor_y = lambda z: mouth_y(z) - GAP - BOWL * np.clip((z - Z_CORNER) / 0.025, 0, 1) ** 0.5
TZ0, TZ1, TZ2 = 0.185, 0.385, 0.436
tu = np.linspace(0, 1, 17); tz = TZ0 + (TZ1 - TZ0) * tu
t_w = 0.030 * (1 - 0.55 * tu ** 1.6); t_t = 0.0075 * (1 - 0.5 * tu)
t_y = floor_y(tz) + t_t * 0.9 + 0.004 * tu ** 2
extras.append((*tube(tz, np.zeros_like(tz), t_y, t_w, t_t, 12, groove=0.55), 3, 1.0, None, None))
for side in (1, -1):
    pv = np.linspace(0, 1, 7); pz = TZ1 - 0.006 + (TZ2 - TZ1 + 0.006) * pv
    extras.append((*tube(pz, side * (0.0062 + 0.012 * pv ** 1.2), t_y[-1] + 0.003 * pv, 0.0070 * (1 - pv) ** 0.8 + 0.0006, 0.0036 * (1 - pv) + 0.0005, 8), 3, 1.0, None, None))
log('teeth and tongue:', n_teeth, 'teeth')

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
allV, allN, allF, allK, jw_extra, allT = [VV], [NN], [FF], [kinds], [np.full(len(VV), np.nan)], [np.zeros(len(VV))]
base = len(VV)
for p, t, kind, jw, nrm, tw in extras:
    if nrm is None: nrm = ml.vertex_normals(p, t)
    allV.append(p); allN.append(nrm); allF.append(t + base); allK.append(np.full(len(t), kind)); jw_extra.append(np.full(len(p), jw)); base += len(p)
    allT.append(np.zeros(len(p)) if tw is None else tw)
VV = np.concatenate(allV); NN = np.concatenate(allN); FF = np.concatenate(allF); KF = np.concatenate(allK); JWx = np.concatenate(jw_extra); TW = np.concatenate(allT)
JW = np.where(np.isnan(JWx), jaw_weight(VV), JWx)
atlas = xatlas.Atlas(); atlas.add_mesh(VV.astype(np.float32), FF.astype(np.uint32), NN.astype(np.float32))
co = xatlas.ChartOptions(); co.max_iterations = 2
po = xatlas.PackOptions(); po.resolution = TEX; po.padding = 3; po.bilinear = True; po.bruteForce = False
atlas.generate(co, po)
vmap, FA, UV = atlas[0]
VA, NA, JA, TA = VV[vmap], NN[vmap], JW[vmap], TW[vmap]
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
f_nos = fld(nostril)
x, y, z = P[:, 0], P[:, 1], P[:, 2]
# how near each texel is to an eyeball (the points scattered over the sculpt's): its socket is shaded by it
eye_d = cKDTree(eye_pts).query(P, distance_upper_bound=0.05)[0]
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

# eyes: the eyeball and the folds of its lids round it dark (its socket: the dark fading out over a finger's width, so
# no edge of it is ragged). Its burning eye is not painted: the game draws it on the eyeball (leaf-serpent-model.js: an
# amber almond with a slit pupil, in the eyeball's own frame from the .json, sharp however near she comes)
col = mix(col, hexc('#10150a'), smooth(0.0085, 0.0015, eye_d) * (kind == 0))
# nostrils: the pits sculpted in its snout, dark
col = mix(col, hexc('#1c190c'), np.clip(f_nos * 1.15, 0, 1) * (kind == 0))

# inside the mouth, after her sheet: warm orange, lighter on its gums along its lips, deeper and darker toward its throat
# (the game lights its throat as it gathers its breath); soft ridges across its palate; ivory teeth, yellower at their
# gums; a coral tongue with a groove down it
im = kind == 1
deep = smooth(0.36, 0.175, z)                                   # 0 behind its front teeth .. 1 at its throat
pal = im & (y > my)
wz = np.interp(z, zq, hw, right=0.0); gum = smooth(wz - LIP - 0.010, wz - LIP + 0.002, np.abs(x))
mc = mix(mix(hexc('#f39a3e'), hexc('#cf5a22'), deep ** 0.8), hexc('#5d1c10'), smooth(0.55, 1.0, deep) * 0.8)
mf = mix(mix(hexc('#ea8434'), hexc('#bd4a1e'), deep ** 0.8), hexc('#521709'), smooth(0.55, 1.0, deep) * 0.8)
mc = np.where(pal[:, None], mc, mf)
rid = 0.5 + 0.5 * np.cos(z * 2 * np.pi / 0.034)
mc = mc * (0.95 + 0.07 * rid * pal + 0.025 * nz1)[:, None] * (1 - 0.10 * np.exp(-(x / 0.007) ** 2) * pal)[:, None]
mc = mix(mc, hexc('#f7b27a'), gum * 0.75 * (1 - 0.6 * smooth(0.55, 1.0, deep)))
col[im] = mc[im]
tooth_t = np.clip(np.abs(y - my) / 0.026, 0, 1)
col[kind == 2] = mix(hexc('#e2c48c'), hexc('#fffaee'), smooth(0.05, 0.55, tooth_t))[kind == 2]
tg = kind == 3
tc = mix(hexc('#c9442f'), hexc('#f0825c'), smooth(-0.5, 1.0, Nn[:, 1]))
tc = mix(tc, hexc('#a8321f'), 0.55 * np.exp(-(x / 0.0055) ** 2) * (z < TZ1 - 0.01) * (Nn[:, 1] > 0.2))
tc = mix(tc, hexc('#7a2314'), smooth(0.24, 0.185, z) * 0.6)
col[tg] = tc[tg]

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
Nq4[:, 3] = np.clip(np.round(TA * S / TOOTH_MAX * 127), 0, 127)       # (a tooth's tip: its length, a share of TOOTH_MAX; its normal the way it points)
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
# (its eyes' frames: lengths in metres; an edge's numbers c0 + c1 s + c2 s^2 are metres; its dome: d0 + d1 X + d2 X^2 + d3 Y^2, X Y in metres)
eyes = [{'at': g(e_['at']).round(4).tolist(), 'out': e_['n'].round(4).tolist(), 'along': e_['u'].round(4).tolist(), 'up': e_['v'].round(4).tolist(),
         'half': round(e_['a'] * S, 4), 'tall': round(e_['tall'] * S, 4), 'top': (e_['top'] * S).round(4).tolist(), 'bottom': (e_['bot'] * S).round(4).tolist(),
         'dome': [round(float(e_['dome'][0] * S), 4), round(float(e_['dome'][1]), 4), round(float(e_['dome'][2] / S), 4), round(float(e_['dome'][3] / S), 4)]} for e_ in EYES]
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
             'kind uint8 (0 skin, 1 inside its mouth, 2 tooth, 3 tongue), then uint16 triangles. A normal\'s fourth number: at a tooth\'s tip, '
             'its length as a share of toothMax (its normal the way it points). eyes: each eyeball\'s frame (its middle, the way out of it, along it '
             'toward its snout, up across it), its half length, its upper and lower edges from its middle line (sqrt(1 - s^2) (c0 + c1 s + c2 s^2), s -1..1 along it) '
             'and how it domes out (d0 + d1 X + d2 X^2 + d3 Y^2): the picture is only dark there, the game draws the eye' % HEAD_M,
    'points': int(len(VA)), 'triangles': int(len(FA)), 'offsets': offs, 'bytes': len(b),
    'scale': round(S, 5), 'head': HEAD_M, 'hinge': hinge, 'eyes': eyes, 'toothMax': TOOTH_MAX, 'throat': throat,
    'flames': flames, 'bounds': [lo.round(3).tolist(), hi.round(3).tolist()],
    'mouthCorner': round((Z_CORNER - Z_SNOUT) * S, 3),
}
json.dump(meta, open(os.path.join(OUT, 'leaf-serpent-head.json'), 'w'), indent=1)
log('wrote', os.path.join(OUT, 'leaf-serpent-head.*'), ':', len(VA), 'points,', len(FA), 'triangles,', len(b) // 1024, 'KB;', len(flames), 'flames')
