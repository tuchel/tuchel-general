#!/bin/sh
# Builds the distant land (alpine-terrain.ts) and the country around the garden (open-country.ts) from open data. Run from
# the project root; needs Python with rasterio, scipy, numpy and pillow, about 4 GB in tmp/dem/ and five minutes.
set -e
for step in scripts/panorama/[1-6]*.py scripts/panorama/park-sources.py scripts/panorama/7-park.py scripts/panorama/8-banks.py scripts/panorama/9-far-shore.py scripts/panorama/10-bernried.py scripts/panorama/11-roads.py; do echo "$step"; python3 "$step"; done
