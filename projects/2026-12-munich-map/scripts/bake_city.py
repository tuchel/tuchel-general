"""Bake the Sendling city model from Overture Maps (which includes OpenStreetMap data).

    pip install pyarrow shapely numpy
    python3 scripts/bake_city.py            # writes web/public/city.json

Coordinates in the output are meters east and north of ORIGIN. Takes under a minute.
Set OVERTURE_RELEASE to use a newer release.
"""
import json, math, os, random
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.fs as pafs
import pyarrow.parquet as pq
import shapely
from shapely.geometry import box
from shapely.ops import unary_union

RELEASE = os.environ.get("OVERTURE_RELEASE", "2026-12-16.0")
ORIGIN = (11.5365, 48.1008)
RADIUS = 2000
KX = 111320 * math.cos(math.radians(ORIGIN[1]))
KY = 111200
PAD = 100
BBOX = (ORIGIN[0] - (RADIUS + PAD) / KX, ORIGIN[1] - (RADIUS + PAD) / KY,
        ORIGIN[0] + (RADIUS + PAD) / KX, ORIGIN[1] + (RADIUS + PAD) / KY)
OUT = Path(__file__).resolve().parents[1] / "web" / "public" / "city.json"
CLIP = box(-RADIUS, -RADIUS, RADIUS, RADIUS)

ROAD_WIDTH = {"motorway": 16, "trunk": 14, "primary": 13, "secondary": 11, "tertiary": 9,
              "residential": 6.5, "unclassified": 6, "living_street": 5, "motorway_link": 8}
MAJOR = {"motorway", "trunk", "primary", "secondary"}


def s3():
    kw = dict(anonymous=True, region="us-west-2")
    proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    if proxy:
        kw["proxy_options"] = proxy
    ca = os.environ.get("SSL_CERT_FILE")
    if ca:
        kw["tls_ca_file_path"] = ca
    return pafs.S3FileSystem(**kw)


def fetch(fs, theme, kind, columns):
    """Every feature of one Overture type that touches BBOX."""
    x0, y0, x1, y1 = BBOX
    base = f"overturemaps-us-west-2/release/{RELEASE}/theme={theme}/type={kind}"
    files = [f.path for f in fs.get_file_info(pafs.FileSelector(base)) if f.size]

    def scan(path):
        pf = pq.ParquetFile(fs.open_input_file(path))
        md = pf.metadata
        names = [md.row_group(0).column(i).path_in_schema for i in range(md.num_columns)]
        at = {n: names.index("bbox." + n) for n in ("xmin", "xmax", "ymin", "ymax")}
        hits = []
        for g in range(md.num_row_groups):
            st = {n: md.row_group(g).column(i).statistics for n, i in at.items()}
            if st["xmin"].min <= x1 and st["xmax"].max >= x0 and st["ymin"].min <= y1 and st["ymax"].max >= y0:
                hits.append(g)
        if not hits:
            return None
        table = pf.read_row_groups(hits, columns=columns + ["bbox"])
        b = table["bbox"].combine_chunks()
        keep = pc.and_(pc.and_(pc.less_equal(b.field("xmin"), x1), pc.greater_equal(b.field("xmax"), x0)),
                       pc.and_(pc.less_equal(b.field("ymin"), y1), pc.greater_equal(b.field("ymax"), y0)))
        return table.filter(keep)

    with ThreadPoolExecutor(24) as pool:
        parts = [t for t in pool.map(scan, files) if t is not None and t.num_rows]
    rows = pa.concat_tables(parts).to_pylist()
    for r in rows:
        r["g"] = shapely.transform(
            shapely.from_wkb(r["geometry"]),
            lambda a: np.column_stack([(a[:, 0] - ORIGIN[0]) * KX, (a[:, 1] - ORIGIN[1]) * KY]))
    # File order can change between runs; ids keep the output stable.
    return sorted((r for r in rows if r["g"].intersects(CLIP)), key=lambda r: r["id"])


def polygons(g):
    if g.geom_type == "Polygon":
        return [g]
    return [q for part in getattr(g, "geoms", []) for q in polygons(part)]


def ring(r, digits):
    pts = [[round(x, digits), round(y, digits)] for x, y in list(r.coords)[:-1]]
    return [v for p in pts for v in p]


def layer(g, tolerance, digits=0):
    g = g.simplify(tolerance).intersection(CLIP)
    return [[ring(p.exterior, digits)] + [ring(i, digits) for i in p.interiors if i.length > 10]
            for p in polygons(g) if p.area > 6]


def main():
    fs = s3()
    building = fetch(fs, "buildings", "building", ["id", "geometry", "height", "num_floors"])
    segment = fetch(fs, "transportation", "segment", ["id", "geometry", "subtype", "class"])
    water = fetch(fs, "base", "water", ["id", "geometry"])
    use = fetch(fs, "base", "land_use", ["id", "geometry", "subtype", "class"])
    land = fetch(fs, "base", "land", ["id", "geometry", "subtype", "class"])

    houses = []
    for r in building:
        for p in polygons(r["g"].simplify(0.6)):
            if p.area < 18:
                continue
            h = r["height"] or (r["num_floors"] or 0) * 3.2 or (4 if p.area < 70 else 11 if p.area < 700 else 9)
            houses.append([round(h, 1), round(p.area), ring(p.exterior, 1)])

    roads, major, rail = [], [], []
    for r in segment:
        if r["subtype"] == "rail" and r["class"] != "subway":
            rail.append(r["g"].buffer(1.6, quad_segs=1, cap_style="flat"))
        elif r["subtype"] == "road" and r["class"] in ROAD_WIDTH:
            (major if r["class"] in MAJOR else roads).append(r["g"].buffer(ROAD_WIDTH[r["class"]] * 0.62, quad_segs=2))

    def area(rows, keep):
        return unary_union([r["g"].buffer(0) for r in rows if keep(r) and polygons(r["g"])])

    green = area(use, lambda r: r["subtype"] in ("park", "recreation", "cemetery", "horticulture", "golf")
                 or r["class"] in ("grass", "allotments", "playground"))
    wood = area(land, lambda r: r["subtype"] == "forest")

    trees = [[round(r["g"].x), round(r["g"].y)] for r in land
             if r["class"] == "tree" and r["g"].geom_type == "Point" and CLIP.contains(r["g"])]
    mapped = len(trees)
    footprints = shapely.STRtree([shapely.Polygon(list(zip(h[2][::2], h[2][1::2]))) for h in houses])
    rnd = random.Random(1972)

    def scatter(g, per_m2):
        """Woods and parks are mapped as areas; fill them with evenly random trees."""
        for p in polygons(g.intersection(CLIP)):
            x0, y0, x1, y1 = p.bounds
            shapely.prepare(p)
            for _ in range(int((x1 - x0) * (y1 - y0) * per_m2)):
                q = shapely.Point(rnd.uniform(x0, x1), rnd.uniform(y0, y1))
                if p.contains(q) and not len(footprints.query(q, "intersects")):
                    trees.append([round(q.x), round(q.y)])

    scatter(wood, 1 / 190)
    scatter(green, 1 / 900)

    city = {
        "origin": ORIGIN, "radius": RADIUS, "release": RELEASE,
        "buildings": houses,
        "road": layer(unary_union(roads), 0.7), "major": layer(unary_union(major), 0.7),
        "rail": layer(unary_union(rail), 0.4, 1),
        "water": layer(area(water, lambda r: True), 1), "green": layer(green, 1.2),
        "trees": [v for t in trees for v in t],
    }
    OUT.write_text(json.dumps(city, separators=(",", ":")))
    print(f"{len(houses)} buildings, {len(trees)} trees ({mapped} mapped), {OUT.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
