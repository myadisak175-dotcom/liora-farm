#!/bin/bash
# The town kit, from its generators to the model for the page and the game (docs/town-kit.md).
# usage: SCULTA=/path/to/sculta/bin/sculta.mjs tools/town-kit/build.sh [SEED]     (default 12: the town since 10 Dec 2026)
# Needs node (Sculta's CLI), python3 with shapely. Writes tools/town-kit/out/ (not in git) and assets/town/.
set -e
cd "$(dirname "$0")"
: "${SCULTA:?set SCULTA to the path of Sculta bin/sculta.mjs, see docs/town-kit.md}"
SEED=${1:-12}
mkdir -p out
# 1. the roof kit: 8 m and 6 m spans, three levels of detail each (level 0 also writes the kit's own demo scene)
for L in 0 1 2; do
  RK_LOD=$L python3 roof_kit2.py > /dev/null
  RK_W=6 RK_SUF=_s6 RK_LOD=$L python3 roof_kit2.py > /dev/null
done
# 2. the wall pieces, three levels (level 0 also writes the five classic houses on their own and a sheet of pieces)
FK_LOD=1 python3 facade_kit.py
FK_LOD=2 python3 facade_kit.py
python3 facade_kit.py
# 3. the town: the old core, then the generated streets, as scripts under Sculta's 4,096-statement limit, built side by side
python3 towngen.py "$SEED"
rm -f out/town_part*.glb out/town_part*.json
for f in out/town_part*.sculta; do
  node "$SCULTA" eval --scene --json --out "${f%.sculta}.glb" "$f" > "${f%.sculta}.json" &
done
wait
for j in out/town_part*.json; do
  python3 - "$j" <<'PY'
import json, sys
j = json.load(open(sys.argv[1]))
bad = [k for k, v in j.get("parts", {}).items() if not (v["watertight"] and v["non_manifold_edges"] == 0)]
print(sys.argv[1], "ok" if j["ok"] else "FAILED " + str(j.get("error"))[:300], "parts", len(j.get("parts", {})), "not clean", bad[:5])
sys.exit(0 if j["ok"] and not bad else 1)
PY
done
# 4. one model: merged, identical meshes shared, no normals (the viewer makes its own), GPU instancing
mkdir -p ../../assets/town
python3 pack_model.py out/town_config.json out/town.json ../../assets/town/town.glb out/town_part*.glb
cp out/town_config.json out/town_layout.json ../../assets/town/
# 5. the viewer page, to try locally (its textures: tools/town-kit/tex/, see docs/town-kit.md)
mkdir -p out/page
python3 make_page.py out/page/index.html cdn > /dev/null
cp out/town.json out/page/facade_houses.json
cp ../../assets/ground/cave-lawn-paint.webp ../../assets/ground/path-paint.webp out/page/
[ -e out/page/tex ] || ln -s ../../tex out/page/tex
echo "built: assets/town/town.glb, assets/town/town_config.json, assets/town/town_layout.json, tools/town-kit/out/page/"
