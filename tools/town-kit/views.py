"""Render several views of the preview (tools/town-kit/preview.html) and lay them out in one labelled image.
A label must not contain '|'.
usage: python3 views.py OUT.png COLS W H 'label|query' ['label|query' ...]
       query: the preview's (glb=, tx= ty= tz= dist= dx= dy= dz=, lod1=, lod2=, ...), see preview.html's header"""
import os, sys, subprocess
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__))
out, cols, w, h = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
items = [a.split('|', 1) for a in sys.argv[5:]]
tiles = []
for i, (label, qs) in enumerate(items):
    p = f"/tmp/townkit_view_{i}.png"
    r = subprocess.run(["python3", os.path.join(HERE, "shoot.py"), f"http://127.0.0.1:8765/tools/town-kit/preview.html?w={w}&h={h}&{qs}",
                        p, str(w), str(h)], capture_output=True, text=True)
    err = [l for l in r.stdout.splitlines() if 'error' in l.lower() or 'timeout' in l.lower()]
    if err: print(label, err)
    tiles.append((label, Image.open(p).convert("RGB")))
rows = (len(tiles) + cols - 1) // cols
sheet = Image.new("RGB", (cols * w, rows * h), (255, 255, 255))
try: font = ImageFont.truetype("/usr/share/fonts/opentype/tlwg/Loma-Bold.otf", max(18, w // 26))   # a Thai-capable font
except Exception: font = ImageFont.load_default()
d = ImageDraw.Draw(sheet)
for i, (label, im) in enumerate(tiles):
    x, y = (i % cols) * w, (i // cols) * h
    sheet.paste(im.resize((w, h)), (x, y))
    tw = d.textlength(label, font=font)
    d.rectangle([x + 10, y + 10, x + 26 + tw, y + 16 + font.size + 6], fill=(255, 255, 255))
    d.text((x + 18, y + 13), label, fill=(30, 30, 30), font=font)
sheet.save(out)
print("saved", out, sheet.size)
