# make-cave-rock-floor.py  —  the caves' ways of worn rock: the texture the user sent, as it is, made small
#
# The ways underfoot in the caves' kit rooms (the ground kind "paving", tools/make-cave-room.py GROUNDS, and the tops of
# laid stone, cave-ground.js) were square slabs; the user, of the gate and the green hall (29 Nov 2026): "Texture อิฐอะ
# อยู่บนสิ่งปลูกสร้างคือสวย พออยู่บนทางเดินไม่สวย". Of three painted in the game's brush and of one painted after
# her texture: "ไม่สวย เอาแบบ original ดูดีกว่า ทำให้ไฟล์เล็ก". So it is hers, unchanged: its base colour only (its
# relief is painted in it already; the game's floors take no normal map), seamless as it came, made small.
#
#   python3 tools/make-cave-rock-floor.py  SOURCE        (SOURCE: the zip she sent, cliff_rocks_07_2k.zip, or its folder)
#   → assets/ground/cave-rock-floor.webp (1024 x 1024; ~26 KB, from a 2048 PNG of 3 MB and 30 MB of maps in all)
#
# It prints the picture's mean light (by the shaders' LUM, 0.3 / 0.59 / 0.11): GROUNDS' "norm" for "paving" in
# tools/make-cave-room.py and WALK.norm in cave-ground.js are that figure (the picture is read in colour, divided by it,
# so a room's look "built" says how light it lies). After making it again: set both, bake every kit room again
# (python3 tools/make-cave-room.py NAME: a room's json carries each picture's mean colour) and raise cave-ground.js' ?v.
# The source is not kept in the repository; where it is from and its licence: README, Asset credits.
import io
import sys
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image

SIZE, QUALITY = 1024, 80
OUT = Path(__file__).resolve().parent.parent / 'assets/ground/cave-rock-floor.webp'
LUM = np.array([0.3, 0.59, 0.11])


def base_colour(src):
    src = Path(src)
    if src.suffix == '.zip':
        with zipfile.ZipFile(src) as z:
            name = next(n for n in z.namelist() if '_basecolor' in n and not n.endswith('/'))
            return Image.open(io.BytesIO(z.read(name))).convert('RGB')
    return Image.open(next(src.rglob('*_basecolor*'))).convert('RGB')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('python3 tools/make-cave-rock-floor.py SOURCE   (the zip, or the folder it unpacks to)')
    img = base_colour(sys.argv[1]).resize((SIZE, SIZE), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, 'WEBP', quality=QUALITY, method=6)
    OUT.write_bytes(buf.getvalue())
    a = np.asarray(Image.open(io.BytesIO(buf.getvalue())).convert('RGB'), np.float32) / 255
    print(f'{OUT.name}: {len(buf.getvalue()) // 1024} KB; mean light (norm) {float((a @ LUM).mean()):.4f}')
