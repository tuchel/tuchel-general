#!/bin/sh
# Builds the distant land (alpine-terrain.ts) and the country around the garden (open-country.ts) from open data. Run from
# the project root; needs Python with rasterio, scipy, numpy and pillow, about 4 GB in tmp/dem/ and five minutes.
set -e
for step in scripts/panorama/*.py; do echo "$step"; python3 "$step"; done
