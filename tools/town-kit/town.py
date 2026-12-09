"""Liora Farm town scene: the five hand-placed houses (A-E) and, behind them, a back street of row houses:
two gable-front merchant houses with an eaves-drip lane between them, then a run of four eaves-front houses that
share stone fire walls (2 and 3 storeys, 6 and 8 m deep, jettied fronts), ending in an open fire wall.

Run alone, writes out/town.sculta and the viewer's facts (out/town_config.json); towngen.py builds on it."""
import json
import os
import random
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import facade_kit as fk
import rowkit as rk

OUT = fk.OUT

def back_street():
    """west to east, fronts facing south onto the street (y = 15)"""
    g1 = dict(hid="g1", kind="gable", W=8, Dp=12, n=3, jetty=True, back_end="kwalm",
              plaster=["peach", "cream", "cream"], shutter="green", roof_col="red", tiles="roof_tiles_09",
              front=[["gwindow", "ggate", "gdoor", "gwindow"], ["window", "window+2", "window+2", "window"], ["window", "window", "window", "window"]],
              back=[["gplain", "gdoor", "gwindow", "gplain"], ["brace", "window", "window", "brace_m"], ["plain", "window", "window", "plain"]],
              side_r=[["gplain", "gwindow", "gplain", "gplain", "gwindow", "gplain"], ["brace", "window", "plain", "cross", "window", "brace_m"],
                      ["brace", "window", "plain", "plain", "window", "brace_m"]],
              side_l=[["gplain", "gwindow", "gplain", "gplain", "gwindow", "gplain"], ["brace", "window", "cross", "plain", "window", "brace_m"],
                      ["brace", "window", "plain", "plain", "window", "brace_m"]],
              chimney="slope", chimney_y=7.0, front_gable="load")
    g2 = dict(hid="g2", kind="gable", W=6, Dp=10, n=2, jetty=True, back_end="gable",
              plaster=["butter", "cream"], shutter="blue", roof_col="brown", tiles="wooden_roof_tiles_05",
              front=[["gwindow", "gdoor+L", "gwindow"], ["window+1", "window", "window+1"]],
              back=[["gplain", "gdoor", "gplain"], ["brace", "window", "brace_m"]],
              side_r=[["gplain", "gwindow", "gplain", "gwindow", "gplain"], ["brace", "window", "plain", "window", "brace_m"]],
              side_l=[["gplain", "gwindow", "gplain", "gwindow", "gplain"], ["brace", "window", "plain", "window", "brace_m"]],
              chimney="slope", chimney_y=5.5)
    e1 = dict(hid="e1", kind="eaves", W=6, Dp=8, n=2, jetty=True, left="free", right="party", ends={"left": "gable"},
              plaster=["peach", "cream"], shutter="red", roof_col="terracotta", tiles="roof_tiles_07", stack_r=True,
              front=[["gwindow", "gdoor", "gwindow"], ["window", "window+3", "window"]],
              back=[["gplain", "gdoor", "gwindow"], ["window", "brace", "window"]],
              side_l=[["gplain", "gwindow", "gwindow", "gplain"], ["brace", "window", "window", "brace_m"]])
    e2 = dict(hid="e2", kind="eaves", W=4, Dp=8, n=3, jetty=True, left="party", right="party",
              plaster=["mint", "butter", "butter"], shutter="yellow", roof_col="red", tiles="roof_tiles_09",
              front=[["gdoor", "gwindow"], ["window", "window"], ["window", "window"]],
              back=[["gwindow", "gplain"], ["window", "plain"], ["window", "brace_m"]])
    e3 = dict(hid="e3", kind="eaves", W=8, Dp=8, n=3, jetty=True, left="party", right="party",
              plaster=["butter", "cream", "cream"], shutter="green", roof_col="ochre", tiles="wooden_roof_tiles_05", stack_r=True, zwerch=True,
              front=[["gwindow", "gshop", "gdoor+L", "gwindow"], ["window", "window+1", "window+1", "window"], ["window", "window", "window", "window"]],
              back=[["gplain", "gwindow", "gdoor", "gplain"], ["brace", "window", "window", "brace_m"], ["plain", "window", "window", "plain"]])
    e4 = dict(hid="e4", kind="eaves", W=6, Dp=6, n=2, jetty=True, left="party", right="party",
              plaster=["cream", "peach"], shutter="blue", roof_col="green", tiles="roof_tiles_07",
              front=[["gwindow", "gdoor", "gwindow"], ["window", "window", "window"]],
              back=[["gplain", "gwindow", "gplain"], ["brace", "window", "brace_m"]])
    return [g1, g2, e1, e2, e3, e4]

if __name__ == "__main__":
    H = fk.Scene()
    fk.build_classic(H)
    houses = back_street()
    facts, L = rk.place_row(H, random.Random(21), houses, -20.0, 15.0, 0.0)
    print("row length", round(L, 2), [(q["hid"], round(q["x0"], 2)) for q in facts])
    B, Rf = rk.viewer_config(facts, houses)
    H.parts.append('grass = box(60, 64, 1.0, z0=-1.0) | move(4, -1, 0) | mat("grass", color=(0.47, 0.70, 0.36), roughness=1.0)')
    H.parts.append('street2 = box(56, 5.0, 0.06, z0=-0.03) | move(4, 13.15, 0) | mat("path", color=(0.78, 0.72, 0.62), roughness=1.0)')
    lods = (1, 2)
    defs = [fk.roof_defs_text(), open(f"{OUT}/facade_kit_defs.sculta").read()]
    for lv in lods:
        defs += [open(f"{OUT}/roof_kit2_l{lv}_defs.sculta").read(), open(f"{OUT}/roof_kit2_s6_l{lv}_defs.sculta").read(),
                 open(f"{OUT}/facade_kit_defs_l{lv}.sculta").read()]
    open(f"{OUT}/town.sculta", "w").write("\n".join(defs) + "\n" + H.text(lods))
    json.dump({"BUILDINGS": B, "ROOFS": Rf}, open(f"{OUT}/town_config.json", "w"), indent=1)
    print("locals", len(H.locals), "insts", sum(len(v) for v in H.inst.values()), "parts", len(H.parts))
