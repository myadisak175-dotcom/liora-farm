#!/bin/sh
set -eu
# GLBs can be rebuilt from the source kit with Node. Compress only its gallery
# previews to keep the kit portable. All PBR and source assets stay byte-exact.
base="$PWD"
kit="$(mktemp -d)"
trap 'rm -rf "$kit"' EXIT
mkdir -p "$kit/dist"
if command -v convert >/dev/null 2>&1; then
 for f in dist/*.jpg; do case "$f" in dist/LimeFresh.jpg|dist/LimeAbandoned.jpg|dist/StoneMoss.jpg|dist/CutStoneMoss.jpg) cp "$f" "$kit/$f";continue;; esac; convert "$f" -strip -sampling-factor 4:2:0 -quality 82 "$kit/$f"; done
else
 cp dist/*.jpg "$kit/dist/"
fi
zip -q -r "$kit/source.zip" index.html README.md README-TH.txt KIT-TH.md package.json test.mjs kit-test.mjs src dist/lib dist/index.html dist/kit.html dist/kit.css dist/style.css dist/*.js export.sh -x 'src/work/quilt.png' 'src/work/m0.jpg' 'src/work/src0.jpg' 'src/work/ORM.jpg'
(cd "$kit" && zip -q source.zip dist/*.jpg)
mv "$kit/source.zip" "$base/dist/liora-source.zip"
(cd dist && zip -q -r "$kit/modules.zip" Modules && zip -q -j "$kit/modules.zip" ../README-TH.txt)
mv "$kit/modules.zip" "$base/dist/liora-modules.zip"
if test -e dist/CutStone-PBR/BaseColor.png; then
 (cd dist && zip -q -r "$kit/stone.zip" CutStone-PBR && zip -q -j "$kit/stone.zip" ../README-TH.txt)
 mv "$kit/stone.zip" "$base/dist/CutStone-2K.zip"
fi
if test -e dist/Lime-PBR/BaseColor.png; then
 (cd dist && zip -q -r "$kit/lime.zip" Lime-PBR && zip -q -j "$kit/lime.zip" ../README-TH.txt)
 mv "$kit/lime.zip" "$base/dist/Lime-Plaster.zip"
fi
