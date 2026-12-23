#!/usr/bin/env python3
"""Cuts every animal out of its photograph and measures the result.

    python3 scripts/cutouts.py mask [part parts]   photographs -> .cache/cutouts/<id>.png (slow, about 8 s each on 2 cores)
    python3 scripts/cutouts.py export              masks -> watercolor (see watercolor.py) -> web/public/media/cut/<id>-{160,440,1000}.webp and web/src/data/cutouts.json

`data/cutout-picks.json` says which photograph of an animal is used (default: the first), whether the animal is in
flight, whether only the largest piece is kept (`alone`, for a second animal in the picture), and holds the source and
credit of photographs fetched only for the cut-out. `mask` skips finished animals, so delete an animal's PNG to redo
it; `export` always rewrites everything. `mask` needs onnxruntime and BiRefNet_lite as an ONNX file (path in BIREFNET,
default .cache/birefnet_lite.onnx). Two parts at a time is the most that fits in 15 GB of memory.
"""
import glob, io, json, os, re, sys, urllib.request
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image
from scipy import ndimage as nd

from watercolor import paint

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PHOTOS, OUT = f"{ROOT}/web/public/media/photos", f"{ROOT}/web/public/media/cut"
CACHE, JSON = f"{ROOT}/.cache/cutouts", f"{ROOT}/web/src/data/cutouts.json"
PICKS = json.load(open(f"{ROOT}/data/cutout-picks.json", encoding="utf8"))
IDS = sorted(f[:-5] for f in os.listdir(f"{ROOT}/web/src/content/species") if f.endswith(".yaml"))
# Portrait pigments: the wash behind the animal, and the ink that goes with it on paper.
PAIRS = [("#e2937a", "#7a2f22"), ("#ecc96b", "#6b4a12"), ("#e6adbd", "#7d2c4c"), ("#7d9fd4", "#24407c"),
         ("#8fb27a", "#2f5a33"), ("#a5cbe3", "#1f4f74"), ("#a08bb8", "#4b2f68"), ("#a4d0b6", "#1f5a4c"),
         ("#c98a6b", "#6f3318"), ("#6f82a8", "#2a3866"), ("#c0b3de", "#4a3a80"), ("#7ab8b6", "#14545c")]


# These two take turns crossing the title of the home page, large and without a wash of their own.
LEADS = ("red-kite", "common-buzzard")


def photo(id):
    p = PICKS.get(id, {})
    if "url" in p:
        req = urllib.request.Request(p["url"], headers={"User-Agent": "cutouts/1.0"})
        return Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=60).read())).convert("RGB")
    files = glob.glob(f"{PHOTOS}/{id}-{p.get('photo', 1)}-*.webp")
    return Image.open(max(files, key=lambda f: int(re.search(r"-(\d+)\.webp$", f)[1]))).convert("RGB")


def mask(part, parts):
    import onnxruntime as ort
    o = ort.SessionOptions()
    o.intra_op_num_threads, o.enable_cpu_mem_arena = 2, False
    net = ort.InferenceSession(os.environ.get("BIREFNET", f"{ROOT}/.cache/birefnet_lite.onnx"), o, providers=["CPUExecutionProvider"])
    os.makedirs(CACHE, exist_ok=True)
    for id in [i for i in IDS if not os.path.exists(f"{CACHE}/{i}.png")][part::parts]:
        im = photo(id)
        im.thumbnail((1400, 1400), Image.LANCZOS)
        a = (np.asarray(im.resize((1024, 1024), Image.BILINEAR), np.float32) / 255 - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
        m = np.squeeze(net.run(None, {net.get_inputs()[0].name: a.transpose(2, 0, 1)[None].astype(np.float32)})[0])
        if m.min() < 0 or m.max() > 1:
            m = 1 / (1 + np.exp(-m))
        m = np.asarray(Image.fromarray((m * 255).astype("uint8")).resize(im.size, Image.BICUBIC), np.float32) / 255
        m = np.clip((m - 0.06) / 0.86, 0, 1)
        # Pull the animal's own color out to the soft edge, so no rim of the old background stays behind.
        rgb = np.asarray(im, np.float32)
        solid = (m > 0.95).astype(np.float32)
        near = nd.gaussian_filter(solid, 4)[..., None]
        spread = np.stack([nd.gaussian_filter(rgb[..., k] * solid, 4) for k in range(3)], -1)
        inner = np.where(near > 0.02, spread / np.maximum(near, 0.02), rgb)
        t = np.clip((0.98 - m) / 0.5, 0, 1)[..., None]
        Image.fromarray(np.dstack([np.clip(rgb * (1 - t) + inner * t, 0, 255), m * 255]).astype("uint8"), "RGBA").save(f"{CACHE}/{id}.png", compress_level=1)
        print(id, flush=True)


def clean(im, alone):
    """Drop specks that are not attached to the animal, or everything but the largest piece, then trim."""
    a = np.asarray(im.convert("RGBA")).copy()
    label, n = nd.label(a[..., 3] > 48)
    if n > 1:
        size = np.bincount(label.ravel())
        size[0] = 0
        a[~nd.binary_dilation((size >= size.max() * (1 if alone else 0.03))[label], iterations=3), 3] = 0
    ys, xs = np.where(a[..., 3] > 24)
    return Image.fromarray(a[ys.min():ys.max() + 1, xs.min():xs.max() + 1])


def lab(rgb):
    c = np.asarray(rgb, float) / 255
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    x = c @ np.array([[0.4124, 0.2126, 0.0193], [0.3576, 0.7152, 0.1192], [0.1805, 0.0722, 0.9505]]) / [0.95047, 1, 1.08883]
    f = np.where(x > 0.008856, np.cbrt(x), 7.787 * x + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def measure(id):
    """Web sizes, plus the main hue, how much of the coat is colorful, its lightness, and how well each field color sets it off."""
    im = clean(Image.open(f"{CACHE}/{id}.png"), PICKS.get(id, {}).get("alone", False))
    w, h = im.size
    big = max(w, h)
    for size, halo in ((1000, True), (440, False)):
        k = min(size, big) / big
        p = paint(im.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS), sum(map(ord, id)) * 7, halo)
        p.save(f"{OUT}/{id}-{size}.webp", quality=80, alpha_quality=85, method=4)
        if not halo:
            p.thumbnail((166, 166), Image.LANCZOS)
            p.save(f"{OUT}/{id}-160.webp", quality=80, alpha_quality=85, method=4)
    if id in LEADS:
        paint(im.resize((round(w * 1000 / big), round(h * 1000 / big)), Image.LANCZOS), sum(map(ord, id)) * 7, False).save(f"{OUT}/{id}-lead.webp", quality=80, alpha_quality=85, method=4)
    a = np.asarray(im.resize((max(1, round(w * 96 / big)), max(1, round(h * 96 / big))), Image.BOX), float)
    px = a[a[..., 3] > 200][:, :3]
    if len(px) < 20:
        px = a[a[..., 3] > 60][:, :3]
    L = lab(px)
    C = np.hypot(L[:, 1], L[:, 2])
    weight, hue = np.clip(C - 14, 0, None) ** 1.5, 0.0
    if weight.sum() > 0:
        hist, edge = np.histogram(np.arctan2(L[:, 2], L[:, 1]), 36, (-np.pi, np.pi), weights=weight)
        hist = hist + np.roll(hist, 1) + np.roll(hist, -1)
        hue = float((edge[hist.argmax()] + np.pi / 36) % (2 * np.pi))
    score = []
    for bg, _ in PAIRS:
        d = np.linalg.norm(L - lab([int(bg[i:i + 2], 16) for i in (1, 3, 5)]), axis=1)
        score.append(float(np.percentile(d, 12) + 0.35 * d.mean()))
    return dict(w=w, h=h, hue=round(hue, 3), chroma=round(float((C > 26).mean()), 3), light=round(float(L[:, 0].mean()), 1)), score


def export():
    os.makedirs(OUT, exist_ok=True)
    ids = [i for i in IDS if os.path.exists(f"{CACHE}/{i}.png")]
    with ProcessPoolExecutor(4) as pool:
        done = dict(zip(ids, pool.map(measure, ids)))
    # Each animal gets the field color it stands out from best, while no color takes over the set.
    cap, used, out = len(ids) / len(PAIRS) * 1.5 + 1, [0] * len(PAIRS), {}
    margin = lambda i: (lambda s: s[-1] - s[-2])(sorted(done[i][1]))
    for id in sorted(ids, key=lambda i: -margin(i)):
        data, score = done[id]
        order = sorted(range(len(PAIRS)), key=lambda k: -score[k] + used[k] * 180 / len(ids))
        k = next(k for k in order if used[k] < cap)
        used[k] += 1
        p = PICKS.get(id, {})
        out[id] = dict(data, bg=PAIRS[k][0], ink=PAIRS[k][1], air=p.get("air", False), photo=p.get("photo", 1))
        if "url" in p:
            out[id]["credit"] = dict(author=p["author"], licence=p["licence"], licenceUrl=p["licenceUrl"], source=f"https://www.inaturalist.org/photos/{p['inaturalist']}", sourceName="iNaturalist")
    json.dump({k: out[k] for k in sorted(out)}, open(JSON, "w", encoding="utf8"), indent=0, ensure_ascii=False)
    print(f"{len(out)} of {len(IDS)} cut-outs")


if __name__ == "__main__":
    if sys.argv[1:2] == ["mask"]:
        mask(*(int(x) for x in sys.argv[2:4] or (0, 1)))
    elif sys.argv[1:] == ["export"]:
        export()
    else:
        sys.exit(__doc__)
