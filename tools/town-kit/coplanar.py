"""Find surfaces from different pieces that lie in one plane and overlap (z-fighting on low-precision GPUs).
usage: python3 coplanar.py SCENE.glb [min_area_cm2]
Same-facing overlaps are the classic z-fight; back-to-back ones only show where both faces are exposed (DoubleSide)."""
import sys, collections
import numpy as np
import trimesh
from shapely.geometry import Polygon
from shapely.ops import unary_union

path = sys.argv[1]
min_area = (float(sys.argv[2]) if len(sys.argv) > 2 else 2.0) * 1e-4
scene = trimesh.load(path, force="scene")
pieces = []                                   # (label, world triangles (n,3,3))
for node in scene.graph.nodes_geometry:
    T, gname = scene.graph[node]
    g = scene.geometry[gname]
    if not hasattr(g, "faces") or len(g.faces) == 0:
        continue
    v = trimesh.transform_points(g.vertices, T)
    mat = getattr(getattr(g.visual, "material", None), "name", "") or ""
    pieces.append((f"{node} [{mat}]", v[g.faces]))
print("pieces", len(pieces), "triangles", sum(len(t) for _, t in pieces))

buckets = collections.defaultdict(list)       # plane key -> [(piece index, tri index, sign)]
planes = []
for pi, (_, tri) in enumerate(pieces):
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    a = np.linalg.norm(n, axis=1)
    ok = a > 2e-6
    n = n[ok] / a[ok, None]
    idx = np.nonzero(ok)[0]
    d = (n * tri[ok, 0]).sum(1)
    for k, (nn, dd, ti) in enumerate(zip(n, d, idx)):
        s = 1
        if (nn[0], nn[1], nn[2]) < (0, 0, 0):            # one key for both facings; remember the facing
            nn, dd, s = -nn, -dd, -1
        key = (int(round(nn[0] * 300)), int(round(nn[1] * 300)), int(round(nn[2] * 300)), int(round(dd * 400)))
        buckets[key].append((pi, ti, s))

def basis(nrm):
    a = np.array([1.0, 0, 0]) if abs(nrm[0]) < 0.9 else np.array([0, 1.0, 0])
    u = np.cross(nrm, a); u /= np.linalg.norm(u)
    return u, np.cross(nrm, u)

hits = collections.defaultdict(float)
where = {}
probe = {}
for key, items in buckets.items():
    ps = {p for p, _, _ in items}
    if len(ps) < 2:
        continue
    nrm = np.array(key[:3], float); nrm /= np.linalg.norm(nrm)
    u, w = basis(nrm)
    polys = collections.defaultdict(list)
    for p, t, s in items:
        tri = pieces[p][1][t]
        q = Polygon([(float(np.dot(x, u)), float(np.dot(x, w))) for x in tri])
        if q.is_valid and q.area > 1e-8:
            polys[(p, s)].append(q)
    merged = {k: unary_union(v) for k, v in polys.items()}
    ks = list(merged)
    for i in range(len(ks)):
        for j in range(i + 1, len(ks)):
            (p1, s1), (p2, s2) = ks[i], ks[j]
            if p1 == p2:
                continue
            ar = merged[ks[i]].intersection(merged[ks[j]]).area
            m1, m2 = pieces[p1][0].split("[")[-1], pieces[p2][0].split("[")[-1]
            if ar > min_area and m1 != m2:            # same material: both faces draw the same colour, nothing to see
                kind = "same-facing" if s1 == s2 else "back-to-back"
                pair = (kind, pieces[min(p1, p2)][0], pieces[max(p1, p2)][0])
                hits[pair] += ar
                c = merged[ks[i]].intersection(merged[ks[j]]).representative_point()
                p3 = c.x * u + c.y * w + nrm * (key[3] / 400)
                where[pair] = tuple(round(float(x), 2) for x in p3)
                probe.setdefault(pair, (p3 + nrm * s1 * 0.004, p1, p2))
meshes = [trimesh.Trimesh(vertices=t.reshape(-1, 3), faces=np.arange(len(t) * 3).reshape(-1, 3), process=True) for _, t in pieces]
bounds = np.array([m.bounds for m in meshes])
def covered(pt, skip):
    inb = np.nonzero(np.all(bounds[:, 0] <= pt, 1) & np.all(bounds[:, 1] >= pt, 1))[0]
    for k in inb:
        if k in skip: continue
        try:
            if meshes[k].contains([pt])[0]: return True
        except Exception:
            pass
    return False
exposed = {p for p in hits if p[0] == "same-facing" and probe[p][0][1] > 0.0 and not covered(probe[p][0], {probe[p][1], probe[p][2]})}   # below ground: unseen
print("same-facing pairs with open air in front:", len(exposed))
for a_, p in sorted(((hits[p], p) for p in exposed), reverse=True)[:60]:
    print(f"  EXPOSED {a_ * 1e4:8.1f} cm2  {p[1]}  <->  {p[2]}  near {where[p]}")
for kind in ():
    rows = sorted(((a, p) for p, a in hits.items() if p[0] == kind), reverse=True)
    print(f"\n{kind}: {len(rows)} pairs")
    for a, p in rows[:40]:
        print(f"  {a * 1e4:8.1f} cm2  {p[1]}  <->  {p[2]}  near {where[p]}")
