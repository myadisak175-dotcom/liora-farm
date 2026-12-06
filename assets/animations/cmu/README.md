# CMU ballet captures

Four stretches of a real dancer (subject 5, ballet) from the **CMU Graphics Lab Motion Capture Database**, made library clips (`.vrma` on the animation library's skeleton, 60 frames a second) by `tools/cmu-to-vrma.py`. Her ice combo's body is made from them (`tools/make-ice-casts-anim.py` → `ice-casts-anim.js`, the VFX gym's ❄️ คอมโบ).

| file | take | seconds | what it is |
|---|---|---|---|
| `Ballet_Pique_Arabesque.vrma` | `05_07` | 3.20 – 4.60 | a step up into an arabesque |
| `Ballet_Fan_Kick_Turn.vrma` | `05_08` | 0.45 – 2.25 | a whole turn with a leg swept high round (a fan kick) |
| `Ballet_Pirouette.vrma` | `05_11` | 0.80 – 3.20 | a plié, a double pirouette, and open, a hand thrown up |
| `Ballet_Tour_Jete.vrma` | `05_17` | 5.15 – 7.10 | a kick and a turning leap (a tour jeté), down in an arabesque |

## Where they come from, and what may be done with them

mocap.cs.cmu.edu: "This data is free for use in research and commercial projects worldwide." The BVH conversion used (Bruce Hahne's MotionBuilder-friendly release, 2010): "CMU places no restrictions on the use of the original dataset, and I place no additional restrictions on the use of this particular BVH conversion." So, unlike Mixamo's moves, these may be kept in the repo. CMU asks that work published with it say: "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217."

The BVH files are on GitHub (una-dinosauria/cmu-mocap), e.g. `https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/005/05_11.bvh`; the take index is `cmu-mocap-index-text.txt` there (subject 5: `05_01` to `05_20`, all ballet: pirouettes, jetés, arabesques, attitudes, glissades; subject 49 is modern dance and gymnastics).

## Made again

```
python3 tools/cmu-to-vrma.py assets/animations/cmu "05_07.bvh@3.20-4.60=Ballet_Pique_Arabesque" \
    "05_08.bvh@0.45-2.25=Ballet_Fan_Kick_Turn" "05_11.bvh@0.80-3.20=Ballet_Pirouette" "05_17.bvh@5.15-7.10=Ballet_Tour_Jete"
python3 tools/make-ice-casts-anim.py
```

A capture is not played as it is: its feet wander (a spinning dancer's toe markers do), its turns flip about a limb's own length now and then, its subject's knees read 25 degrees bent standing straight, and a foot it stands on is sometimes bent up. `tools/make-ice-casts-anim.py` (`Dance`) says how each is laid on her.
