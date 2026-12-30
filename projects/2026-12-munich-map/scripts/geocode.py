"""Look up coordinates for a street address from Overture places.

    python3 scripts/geocode.py "Flößergasse 2, 81369" "Bunsenstraße 5, 82152"

Prints longitude, latitude and how the match was made. German house coordinates are not
in Overture's address data, so this uses businesses mapped at the same or the closest number. The first run downloads those businesses, about 25 MB, and keeps them in $PLACES.
"""
import os, re, sys
from collections import defaultdict
from pathlib import Path

import pyarrow.parquet as pq
import shapely

sys.path.insert(0, str(Path(__file__).parent))
from bake_city import REGION, fetch_table, s3

CACHE = Path(os.environ.get("PLACES", "/tmp/munich-places.parquet"))


def norm(street):
    s = street.lower().replace("ß", "ss").replace("ä", "ae").replace("ö", "oe").replace("ü", "ue")
    s = re.sub(r"str\.?(?=\s|$)|strasse", "str", s)
    return re.sub(r"[^a-z]", "", s)


def split(address):
    m = re.match(r"\s*(.+?)\s+(\d+)\s*[a-zA-Z]?\b.*?(?:\b(\d{5})\b.*)?$", address)
    return (norm(m[1]), int(m[2]), m[3]) if m else None


def index():
    if not CACHE.exists():
        pq.write_table(fetch_table(s3(), "places", "place", ["id", "geometry", "addresses", "confidence"], REGION), CACHE)
    table = defaultdict(list)
    for r in pq.read_table(CACHE, columns=["geometry", "addresses", "confidence"]).to_pylist():
        for a in r["addresses"] or []:
            hit = split(a.get("freeform") or "")
            if hit:
                g = shapely.from_wkb(r["geometry"])
                table[hit[0]].append((hit[1], a.get("postcode"), g.x, g.y))
    return table


def locate(table, address):
    street, number, code = split(address)
    rows = [r for r in table.get(street, []) if not code or r[1] == code]
    if not rows:
        return None
    gap = min(abs(r[0] - number) for r in rows)
    near = [r for r in rows if abs(r[0] - number) == gap]
    xs, ys = sorted(r[2] for r in near), sorted(r[3] for r in near)
    return round(xs[len(xs) // 2], 5), round(ys[len(ys) // 2], 5), "same number" if gap == 0 else f"{gap} numbers away"


if __name__ == "__main__":
    t = index()
    for a in sys.argv[1:]:
        print(a, "->", locate(t, a))
