"""Check defs as plain parts (strict watertight/manifold), in batches so one failure does not hide the rest.
usage: python3 checkdefs.py OUT_PREFIX DEFS_FILE[,DEFS_FILE...] NAME [NAME ...]
A NAME ending in * matches every def that starts with it. Prints one line per part; failures are marked."""
import json, os, re, subprocess, sys, time

prefix, files, pats = sys.argv[1], sys.argv[2].split(','), sys.argv[3:]
text = "\n\n".join(open(p).read() for p in files)
alldefs = re.findall(r'^def (\w+)\(', text, re.M)
names = []
for p in pats:
    hit = [d for d in alldefs if (d.startswith(p[:-1]) if p.endswith('*') else d == p)]
    if not hit: print("no def for", p)
    names += [h for h in hit if h not in names]
bad = 0
for b in range(0, len(names), 12):
    batch = names[b:b + 12]
    src = text + "\n" + "\n".join(f"t_{n} = {n}() | move({(i % 4) * 14}, {(i // 4) * 14}, 0)" for i, n in enumerate(batch)) + "\n"
    fn = f"{prefix}_{b // 12}.sculta"
    open(fn, "w").write(src)
    t0 = time.time()
    r = subprocess.run(["node", os.environ["SCULTA"], "eval", "--scene", "--json", "--out", fn[:-7] + ".glb", fn],
                       capture_output=True, text=True)
    try:
        j = json.loads(r.stdout)
    except Exception:
        print("batch", b // 12, "no json:", (r.stdout + r.stderr)[-1500:]); bad += 1; continue
    if not j.get("ok"):
        print("batch", b // 12, "error:", json.dumps(j)[:1500]); bad += 1; continue
    for n in batch:
        q = j["parts"].get("t_" + n)
        if q is None:
            print(f"  MISSING {n}"); bad += 1; continue
        okp = q["watertight"] and q["non_manifold_edges"] == 0 and q["boundary_edges"] == 0 and q["consistent_winding"]
        bad += not okp
        print(f"  {'ok ' if okp else 'BAD'} {n:34s} tris={q['tris']:7d} comp={q['components']:3d} WT={q['watertight']} NM={q['non_manifold_edges']} "
              f"B={q['boundary_edges']} vol={q['volume']:.4f} bbox={[round(v, 2) for v in q['bbox_min']]}..{[round(v, 2) for v in q['bbox_max']]}")
    print(f"batch {b // 12}: {len(batch)} parts in {time.time() - t0:.1f}s")
print("FAILED" if bad else "ALL OK", bad)
