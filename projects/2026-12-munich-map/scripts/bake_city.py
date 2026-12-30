"""Bake greater Munich from Overture Maps (which includes OpenStreetMap data).

    pip install pyarrow shapely numpy
    python3 scripts/bake_city.py            # region map and street tiles
    python3 scripts/bake_city.py --tiles    # only the street tiles, after adding companies

Writes web/public/city/region.json, the whole region at low detail, and street tiles of
1 km x 1 km for the inner city and around every company. Coordinates are meters east and north of ORIGIN.
Tile coordinates are whole decimeters from the tile's southwest corner, each point stored
as the step from the one before it, because small numbers compress well.
"""
import json, math, os, random, sys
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
ORIGIN = (11.5755, 48.1374)  # Marienplatz
KX = 111320 * math.cos(math.radians(ORIGIN[1]))
KY = 111200
REGION = (10.95, 47.80, 11.95, 48.42)
TILE = 1000
CORE = 5600  # all streets within this distance of Marienplatz are baked, in meters
REACH = 420  # street detail reaches at least this far from every company, in meters
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "web" / "public" / "city"

ROAD_WIDTH = {"motorway": 16, "trunk": 14, "primary": 13, "secondary": 11, "tertiary": 9,
              "residential": 6.5, "unclassified": 6, "living_street": 5, "motorway_link": 8}
MAJOR = {"motorway", "trunk", "primary", "secondary"}


def meters(lon, lat):
    return (lon - ORIGIN[0]) * KX, (lat - ORIGIN[1]) * KY


def degrees(x, y):
    return ORIGIN[0] + x / KX, ORIGIN[1] + y / KY


def s3():
    kw = dict(anonymous=True, region="us-west-2")
    proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    if proxy:
        kw["proxy_options"] = proxy
    if os.environ.get("SSL_CERT_FILE"):
        kw["tls_ca_file_path"] = os.environ["SSL_CERT_FILE"]
    return pafs.S3FileSystem(**kw)


def fetch_table(fs, theme, kind, columns, bbox, keep=None):
    """Every feature of one Overture type that touches bbox, as a table in degrees."""
    x0, y0, x1, y1 = bbox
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
        mask = pc.and_(pc.and_(pc.less_equal(b.field("xmin"), x1), pc.greater_equal(b.field("xmax"), x0)),
                       pc.and_(pc.less_equal(b.field("ymin"), y1), pc.greater_equal(b.field("ymax"), y0)))
        table = table.filter(mask)
        return keep(table) if keep else table

    with ThreadPoolExecutor(24) as pool:
        parts = [t for t in pool.map(scan, files) if t is not None and t.num_rows]
    return pa.concat_tables(parts).drop(["bbox"])


def fetch(*args, **kw):
    """The same features as a list, projected to meters."""
    kind = args[2]
    rows = fetch_table(*args, **kw).to_pylist()
    for r in rows:
        r["g"] = shapely.transform(shapely.from_wkb(r["geometry"]), lambda a: np.column_stack(
            [(a[:, 0] - ORIGIN[0]) * KX, (a[:, 1] - ORIGIN[1]) * KY]))
    print(f"{kind}: {len(rows)}")
    # File order can change between runs; ids keep the output stable.
    return sorted(rows, key=lambda r: r["id"])


def is_in(column, values):
    return lambda t: t.filter(pc.is_in(t[column], pa.array(values)))


def polygons(g):
    if g.geom_type == "Polygon":
        return [g]
    return [q for part in getattr(g, "geoms", []) for q in polygons(part)]


def merged(geoms):
    return unary_union([g.buffer(0) for g in geoms if polygons(g)])


def steps(ring, x0=0, y0=0, scale=1):
    pts = [(round((x - x0) * scale), round((y - y0) * scale)) for x, y in list(ring.coords)[:-1]]
    out, px, py = [], 0, 0
    for i, (x, y) in enumerate(pts):
        if i and (x, y) == (px, py):
            continue
        out += [x - px, y - py]
        px, py = x, y
    return out


def flat(g, x0=0, y0=0, scale=1, least=6, hole=60):
    return [[steps(p.exterior, x0, y0, scale)] + [steps(i, x0, y0, scale) for i in p.interiors if shapely.Polygon(i).area > hole]
            for p in polygons(g) if p.area > least]


def dump(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, separators=(",", ":")))
    return path.stat().st_size


def wanted_tiles():
    span = range(-CORE // TILE, CORE // TILE + 1)
    tiles = {(i, j) for i in span for j in span if math.hypot(i + 0.5, j + 0.5) * TILE < CORE}
    for f in (ROOT / "data" / "companies").glob("*.json"):
        c = json.loads(f.read_text())
        if not c.get("at") or c.get("district"):
            continue
        x, y = meters(*c["at"])
        dx, dy = c.get("offset", [0, 0])
        for px, py in ((x, y), (x + dx, y + dy)):
            for ox in (-REACH, 0, REACH):
                for oy in (-REACH, 0, REACH):
                    tiles.add((math.floor((px + ox) / TILE), math.floor((py + oy) / TILE)))
    return sorted(tiles)


def bake_region(fs):
    frame = box(*meters(*REGION[:2]), *meters(*REGION[2:]))
    road = fetch(fs, "transportation", "segment", ["id", "geometry", "subtype", "class"], REGION,
                 is_in("class", ["motorway", "trunk", "primary"]))
    rail = fetch(fs, "transportation", "segment", ["id", "geometry", "subtype", "class"], REGION,
                 is_in("subtype", ["rail"]))
    water = fetch(fs, "base", "water", ["id", "geometry"], REGION)
    land = fetch(fs, "base", "land", ["id", "geometry", "subtype"], REGION, is_in("subtype", ["forest"]))
    use = fetch(fs, "base", "land_use", ["id", "geometry", "subtype"], REGION, is_in("subtype", ["park", "residential", "developed"]))

    def area(geoms, close, tolerance, least):
        g = merged([g for g in geoms if g.area > 1500]).buffer(close).buffer(-close)
        return flat(g.simplify(tolerance).intersection(frame), least=least, hole=least)

    lines = lambda rows, w: unary_union([r["g"].buffer(w, quad_segs=1) for r in rows])
    size = dump(OUT / "region.json", {
        "origin": ORIGIN, "release": RELEASE, "tile": TILE,
        "town": area([r["g"] for r in use if r["subtype"] != "park"], 60, 25, 60000),
        "green": area([r["g"] for r in use if r["subtype"] == "park"] + [r["g"] for r in land], 25, 25, 60000),
        "water": area([r["g"] for r in water], 0, 12, 12000),
        "road": flat(lines([r for r in road if r["subtype"] == "road"], 14).simplify(8).intersection(frame), hole=3000),
        "rail": flat(lines([r for r in rail if r["class"] == "standard_gauge"], 7).simplify(7).intersection(frame), least=3000, hole=9000),
    })
    print(f"region: {size / 1e6:.2f} MB")


def bake_tiles(fs):
    tiles = wanted_tiles()
    cells = {t: box(t[0] * TILE, t[1] * TILE, (t[0] + 1) * TILE, (t[1] + 1) * TILE) for t in tiles}
    xs, ys = [t[0] for t in tiles], [t[1] for t in tiles]
    bbox = (*degrees(min(xs) * TILE, min(ys) * TILE), *degrees((max(xs) + 1) * TILE, (max(ys) + 1) * TILE))
    lookup = pa.array([t[0] * 4096 + t[1] for t in tiles])

    def near(table):
        """Drop features whose box corners all miss the wanted tiles, before the slow geometry work."""
        b = table["bbox"].combine_chunks()
        col = lambda n: b.field(n).to_numpy(zero_copy_only=False)
        x0, x1 = (np.floor((col(n) - ORIGIN[0]) * KX / TILE).astype(int) for n in ("xmin", "xmax"))
        y0, y1 = (np.floor((col(n) - ORIGIN[1]) * KY / TILE).astype(int) for n in ("ymin", "ymax"))
        want = np.array(lookup)
        mask = (x1 - x0 > 1) | (y1 - y0 > 1)  # large shapes can span a tile without a corner in it
        for x in (x0, x1):
            for y in (y0, y1):
                mask |= np.isin(x * 4096 + y, want)
        return table.filter(pa.array(mask))

    building = fetch(fs, "buildings", "building", ["id", "geometry", "height", "num_floors"], bbox, near)
    segment = fetch(fs, "transportation", "segment", ["id", "geometry", "subtype", "class"], bbox, near)
    water = fetch(fs, "base", "water", ["id", "geometry"], bbox, near)
    use = fetch(fs, "base", "land_use", ["id", "geometry", "subtype", "class"], bbox, near)
    land = fetch(fs, "base", "land", ["id", "geometry", "subtype", "class"], bbox, near)

    def index(rows):
        rows = list(rows)
        return rows, shapely.STRtree([r["g"] for r in rows])

    parks = index(r for r in use if r["subtype"] in ("park", "recreation", "cemetery", "horticulture", "golf")
                  or r["class"] in ("grass", "allotments", "playground"))
    woods = index(r for r in land if r["subtype"] == "forest" and polygons(r["g"]))
    single = index(r for r in land if r["class"] == "tree" and r["g"].geom_type == "Point")
    streets = index(r for r in segment if r["subtype"] == "road" and r["class"] in ROAD_WIDTH)
    tracks = index(r for r in segment if r["subtype"] == "rail" and r["class"] != "subway")
    houses, waters = index(building), index(water)

    for old in OUT.glob("t_*.json"):
        old.unlink()
    total = 0
    for t, cell in cells.items():
        x0, y0 = t[0] * TILE, t[1] * TILE
        inside = lambda ix: [ix[0][i] for i in sorted(ix[1].query(cell, "intersects"))]
        rnd = random.Random(f"{t}")

        blocks, prints = [], []
        for r in inside(houses):
            for p in polygons(r["g"].simplify(0.7)):
                c = p.centroid
                if p.area < 20 or not (x0 <= c.x < x0 + TILE and y0 <= c.y < y0 + TILE):
                    continue
                h = r["height"] or (r["num_floors"] or 0) * 3.2 or (4 if p.area < 70 else 11 if p.area < 700 else 9)
                blocks.append([round(min(h, 180) * 10)] + steps(p.exterior, x0, y0, 10))
                prints.append(p)
        taken = shapely.STRtree(prints)

        def lines(rows):
            return unary_union([r["g"].buffer(ROAD_WIDTH[r["class"]] * 0.62, quad_segs=2) for r in rows]).simplify(0.7).intersection(cell)

        roads = inside(streets)
        green = merged([r["g"] for r in inside(parks)]).intersection(cell)
        wood = merged([r["g"] for r in inside(woods)]).intersection(cell)
        trees = [(r["g"].x, r["g"].y) for r in inside(single)]

        def scatter(g, per_m2):
            """Woods and parks are mapped as areas; fill them with evenly random trees."""
            for p in polygons(g):
                a, b, c, d = p.bounds
                shapely.prepare(p)
                for _ in range(int((c - a) * (d - b) * per_m2)):
                    q = shapely.Point(rnd.uniform(a, c), rnd.uniform(b, d))
                    if p.contains(q) and not len(taken.query(q, "intersects")):
                        trees.append((q.x, q.y))

        scatter(wood, 1 / 260)
        scatter(green, 1 / 1100)
        put = lambda g: flat(g, x0, y0, 10)
        total += dump(OUT / f"t_{t[0]}_{t[1]}.json", {
            "b": blocks,
            "road": put(lines([r for r in roads if r["class"] not in MAJOR])),
            "major": put(lines([r for r in roads if r["class"] in MAJOR])),
            "rail": put(unary_union([r["g"].buffer(1.6, quad_segs=1, cap_style="flat") for r in inside(tracks)]).simplify(0.4).intersection(cell)),
            "water": put(merged([r["g"] for r in inside(waters)]).simplify(1).intersection(cell)),
            "green": put(unary_union([green, wood]).simplify(1.2)),
            "trees": [v for x, y in trees for v in (round(x - x0), round(y - y0))],
        })
    dump(OUT / "tiles.json", [list(t) for t in tiles])
    print(f"{len(tiles)} tiles, {total / 1e6:.1f} MB")


if __name__ == "__main__":
    s3fs = s3()
    if "--tiles" not in sys.argv:
        bake_region(s3fs)
    bake_tiles(s3fs)
