"""Pack the town for the page: merge the .glb files of the scene's scripts into one, share identical meshes, drop the
normals (the page works out its own from the positions), fold copies of a mesh under one parent into one node with
EXT_mesh_gpu_instancing, keep only the buffer data in use, and wrap it as JSON (base64) with the viewer's config.

usage: python3 pack_model.py CONFIG.json OUT.json OUT.glb IN.glb [IN.glb ...]"""
import base64
import collections
import hashlib
import json
import struct
import sys

cfg, out_json, out_glb, ins = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]

def read_glb(path):
    data = open(path, "rb").read()
    clen, _ = struct.unpack_from("<II", data, 12)
    gj = json.loads(data[20:20 + clen])
    blen, _ = struct.unpack_from("<II", data, 20 + clen)
    return gj, data[28 + clen: 28 + clen + blen]

# ---------------------------------------------------------------- merge
M = {"asset": None, "materials": [], "meshes": [], "nodes": [], "accessors": [], "bufferViews": [], "extensionsUsed": set()}
blob, roots = bytearray(), []
for path in ins:
    gj, binc = read_glb(path)
    M["asset"] = M["asset"] or gj.get("asset")
    M["extensionsUsed"] |= set(gj.get("extensionsUsed", []))
    while len(blob) % 4: blob.append(0)
    boff = len(blob); blob += binc
    o_bv, o_acc, o_mat, o_mesh, o_node = (len(M[k]) for k in ("bufferViews", "accessors", "materials", "meshes", "nodes"))
    for bv in gj.get("bufferViews", []):
        bv = dict(bv); bv["byteOffset"] = bv.get("byteOffset", 0) + boff; bv["buffer"] = 0
        M["bufferViews"].append(bv)
    for a in gj.get("accessors", []):
        a = dict(a); a["bufferView"] += o_bv
        M["accessors"].append(a)
    M["materials"] += gj.get("materials", [])
    for m in gj.get("meshes", []):
        m = json.loads(json.dumps(m))
        for p in m["primitives"]:
            if "indices" in p: p["indices"] += o_acc
            p["attributes"] = {k: v + o_acc for k, v in p["attributes"].items()}
            if "material" in p: p["material"] += o_mat
        M["meshes"].append(m)
    for n in gj.get("nodes", []):
        n = dict(n)
        if "mesh" in n: n["mesh"] += o_mesh
        if "children" in n: n["children"] = [c + o_node for c in n["children"]]
        M["nodes"].append(n)
    roots += [r + o_node for r in gj["scenes"][gj.get("scene", 0)]["nodes"]]

def acc_bytes(i):
    a = M["accessors"][i]; bv = M["bufferViews"][a["bufferView"]]
    return bytes(blob[bv["byteOffset"] + a.get("byteOffset", 0): bv["byteOffset"] + bv["byteLength"]])

# ---------------------------------------------------------------- one copy of each mesh, no normals
for m in M["meshes"]:
    for p in m["primitives"]: p["attributes"].pop("NORMAL", None)
mkey, mmap, meshes = {}, {}, []
for i, m in enumerate(M["meshes"]):
    h = hashlib.sha1()
    for p in m["primitives"]:
        h.update(json.dumps(M["materials"][p.get("material", 0)], sort_keys=True).encode() if M["materials"] else b"")
        for k in sorted(p["attributes"]): h.update(k.encode()); h.update(acc_bytes(p["attributes"][k]))
        if "indices" in p: h.update(acc_bytes(p["indices"]))
    d = h.hexdigest()
    if d not in mkey: mkey[d] = len(meshes); meshes.append(m)
    mmap[i] = mkey[d]
for n in M["nodes"]:
    if "mesh" in n: n["mesh"] = mmap[n["mesh"]]
used_mat = sorted({p["material"] for m in meshes for p in m["primitives"] if "material" in p})
matmap = {o: k for k, o in enumerate(used_mat)}
for m in meshes:
    for p in m["primitives"]:
        if "material" in p: p["material"] = matmap[p["material"]]
materials = [M["materials"][i] for i in used_mat]

# ---------------------------------------------------------------- keep only the data in use
nb, views, accs, amap, vmap = bytearray(), [], [], {}, {}
used = sorted({p["indices"] for m in meshes for p in m["primitives"] if "indices" in p} |
              {a for m in meshes for p in m["primitives"] for a in p["attributes"].values()})
for old in used:
    a = dict(M["accessors"][old])
    if a["bufferView"] not in vmap:
        bv = M["bufferViews"][a["bufferView"]]
        while len(nb) % 4: nb.append(0)
        nv = {k: v for k, v in bv.items() if k not in ("byteOffset", "buffer")}
        nv.update(buffer=0, byteOffset=len(nb))
        nb += blob[bv["byteOffset"]: bv["byteOffset"] + bv["byteLength"]]
        vmap[a["bufferView"]] = len(views); views.append(nv)
    a["bufferView"] = vmap[a["bufferView"]]
    amap[old] = len(accs); accs.append(a)
for m in meshes:
    for p in m["primitives"]:
        if "indices" in p: p["indices"] = amap[p["indices"]]
        p["attributes"] = {k: amap[v] for k, v in p["attributes"].items()}
def rnd(v): return [round(x, 5) for x in v]
for n in M["nodes"]:                                   # 5 decimals is 10 micrometres: plenty, and a smaller file
    for k in ("translation", "rotation", "scale"):
        if k in n: n[k] = rnd(n[k])
for a in accs:
    for k in ("min", "max"):
        if k in a and a.get("componentType") == 5126: a[k] = rnd(a[k])

# ---------------------------------------------------------------- GPU instancing
N = M["nodes"]
parent = {c: i for i, n in enumerate(N) for c in n.get("children", [])}
same = collections.defaultdict(list)
for i, n in enumerate(N):
    if "mesh" in n and not n.get("children") and "matrix" not in n and not n.get("extensions"):
        same[(parent.get(i, -1), n["mesh"])].append(i)
def add_acc(vals, typ):
    while len(nb) % 4: nb.append(0)
    raw = struct.pack(f"<{len(vals) * len(vals[0])}f", *[c for v in vals for c in v])
    views.append({"buffer": 0, "byteOffset": len(nb), "byteLength": len(raw)})
    nb.extend(raw)
    accs.append({"bufferView": len(views) - 1, "componentType": 5126, "count": len(vals), "type": typ})
    return len(accs) - 1
gone, made = set(), {}
for (par, mesh), idx in same.items():
    if len(idx) < 2: continue
    at = {"TRANSLATION": add_acc([N[i].get("translation", [0.0, 0.0, 0.0]) for i in idx], "VEC3"),
          "ROTATION": add_acc([N[i].get("rotation", [0.0, 0.0, 0.0, 1.0]) for i in idx], "VEC4")}
    sc = [N[i].get("scale", [1.0, 1.0, 1.0]) for i in idx]
    if any(v != [1.0, 1.0, 1.0] for v in sc): at["SCALE"] = add_acc(sc, "VEC3")
    N.append({"name": N[idx[0]].get("name", "inst"), "mesh": mesh, "extensions": {"EXT_mesh_gpu_instancing": {"attributes": at}}})
    made[idx[0]] = len(N) - 1
    gone.update(idx)
def kids(lst): return [made[c] if c in made else c for c in lst if c not in gone or c in made]
for n in N:
    if "children" in n: n["children"] = kids(n["children"])
roots = kids(roots)
keep = [i for i in range(len(N)) if i not in gone]
remap = {o: k for k, o in enumerate(keep)}
nodes = [N[i] for i in keep]
for n in nodes:
    if "children" in n: n["children"] = [remap[c] for c in n["children"]]
roots = [remap[c] for c in roots]
ext = set(M["extensionsUsed"]) | ({"EXT_mesh_gpu_instancing"} if made else set())

# ---------------------------------------------------------------- write
while len(nb) % 4: nb.append(0)
gj = {"asset": M["asset"], "scene": 0, "scenes": [{"nodes": roots}], "nodes": nodes, "meshes": meshes, "materials": materials,
      "accessors": accs, "bufferViews": views, "buffers": [{"byteLength": len(nb)}]}
if ext: gj["extensionsUsed"] = sorted(ext)
if made: gj["extensionsRequired"] = ["EXT_mesh_gpu_instancing"]
js = json.dumps(gj, separators=(",", ":")).encode()
while len(js) % 4: js += b" "
glb = struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(nb)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(nb), 0x004E4942) + bytes(nb)
open(out_glb, "wb").write(glb)
doc = {"format": "glb", "encoding": "base64", "bytes": len(glb),
       "source": "Sculta export of the facade + roof kit town, three levels of detail per house; normals left to the page",
       "config": json.load(open(cfg)), "data": base64.b64encode(glb).decode()}
open(out_json, "w").write(json.dumps(doc, separators=(",", ":")))
tris = sum(accs[p["indices"]]["count"] // 3 for m in meshes for p in m["primitives"] if "indices" in p)
print(f"{len(ins)} files, {len(M['meshes'])} meshes -> {len(meshes)} unique ({tris} triangles), nodes {len(N) - len(made)} -> {len(nodes)} "
      f"({len(made)} instanced); glb {len(glb)} bytes (json {len(js)}), page json {len(json.dumps(doc, separators=(',', ':')))} bytes")
