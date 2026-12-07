#!/usr/bin/env python3
"""
tools/pack-vfx-flipbook.py — Pack a black-background anime VFX sprite sheet
into a clean, zero-bleed RGBA WebP flipbook atlas for `vfx-flipbook.js`.

One job: slice a cols x rows sprite sheet (e.g. 3x3 = 9 frames), strip any
faint grid/border noise, extract crisp cel-shaded luminance (RGB) + solid
anti-aliased opacity (A) with a guaranteed empty safety margin inside every
tile, and write a compact WebP atlas ready for runtime tinting by all 6
`VFX_PALETTES`. Uses pure Pillow (zero external deps).

Usage:
  python3 tools/pack-vfx-flipbook.py INPUT.jpg assets/vfx/fb-impact.webp \
    --cols 3 --rows 3 --cell 320 [--pad 0.06] [--soft-base 0]
"""
import argparse
import os
from PIL import Image


def build_luts(black_floor=16, solid_luma=95):
    alpha_lut = []
    lum_lut = []
    span = max(1.0, float(solid_luma - black_floor))
    half_b = black_floor * 0.5
    l_span = max(1.0, 255.0 - half_b)
    for v in range(256):
        t = min(1.0, max(0.0, (v - black_floor) / span))
        a = t * t * (3.0 - 2.0 * t)
        alpha_lut.append(int(round(a * 255.0)))
        cl = ((v - half_b) / l_span) if a > 0.02 else 0.0
        cl = min(1.0, max(0.0, cl))
        lum_lut.append(int(round(cl * 255.0)))
    return lum_lut, alpha_lut


def pack_sheet(src_path, dst_path, cols=3, rows=3, cell=320, pad=0.06,
               trim=6, soft_base=0, black_floor=16, solid_luma=95):
    img = Image.open(src_path).convert('L')
    w, h = img.size
    cw, ch = w / cols, h / rows
    lum_lut, alpha_lut = build_luts(black_floor, solid_luma)

    out_w, out_h = cols * cell, rows * cell
    atlas = Image.new('RGBA', (out_w, out_h), (0, 0, 0, 0))
    inner = int(round(cell * (1.0 - pad * 2.0)))
    off = (cell - inner) // 2

    for r in range(rows):
        for c in range(cols):
            x0 = int(round(c * cw)) + trim
            y0 = int(round(r * ch)) + trim
            x1 = int(round((c + 1) * cw)) - trim
            y1 = int(round((r + 1) * ch)) - trim
            tile_l = img.crop((x0, y0, x1, y1))

            lum_ch = tile_l.point(lum_lut)
            alp_ch = tile_l.point(alpha_lut)

            if soft_base > 0:
                tw, th = alp_ch.size
                px = alp_ch.load()
                bot = -1
                for yy in range(th - 1, -1, -1):
                    row_max = 0
                    for xx in range(tw):
                        if px[xx, yy] > row_max:
                            row_max = px[xx, yy]
                            if row_max > 50:
                                break
                    if row_max > 50:
                        bot = yy
                        break
                if bot >= th - max(12, int(th * 0.08)):
                    start_y = max(0, bot - soft_base)
                    for yy in range(start_y, th):
                        t = min(1.0, max(0.0, (bot - yy) / float(soft_base)))
                        f = t * t * (3.0 - 2.0 * t)
                        for xx in range(tw):
                            px[xx, yy] = int(round(px[xx, yy] * f))

            rgba = Image.merge('RGBA', (lum_ch, lum_ch, lum_ch, alp_ch))
            rgba = rgba.resize((inner, inner), Image.Resampling.LANCZOS)
            atlas.paste(rgba, (c * cell + off, r * cell + off))

    os.makedirs(os.path.dirname(os.path.abspath(dst_path)), exist_ok=True)
    atlas.save(dst_path, format='WEBP', lossless=False, quality=92, exact=True, method=6)
    kb = os.path.getsize(dst_path) / 1024.0
    print(f'Packed {dst_path}: {out_w}x{out_h} ({cols}x{rows} @ {cell}px), {kb:.1f} KiB')


def main():
    p = argparse.ArgumentParser(description='Pack anime VFX flipbook sprite sheet to WebP atlas.')
    p.add_argument('src', help='Input sprite sheet image (black background)')
    p.add_argument('dst', help='Output .webp path')
    p.add_argument('--cols', type=int, default=3)
    p.add_argument('--rows', type=int, default=3)
    p.add_argument('--cell', type=int, default=320)
    p.add_argument('--pad', type=float, default=0.06)
    p.add_argument('--trim', type=int, default=6)
    p.add_argument('--soft-base', type=int, default=0)
    p.add_argument('--black-floor', type=int, default=16)
    p.add_argument('--solid-luma', type=int, default=95)
    a = p.parse_args()
    pack_sheet(
        a.src, a.dst, cols=a.cols, rows=a.rows, cell=a.cell, pad=a.pad,
        trim=a.trim, soft_base=a.soft_base, black_floor=a.black_floor, solid_luma=a.solid_luma,
    )


if __name__ == '__main__':
    main()
