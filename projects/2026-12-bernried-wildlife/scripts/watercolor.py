"""Turns a cut-out photograph into a page of a wildlife journal: the middle of the animal stays a photograph and its
edges run out into watercolor. Used by `cutouts.py export`; `paint(image, seed, halo)` is the whole interface.
"""
import numpy as np
from PIL import Image
from scipy import ndimage as nd

GRAY = np.array([0.3, 0.59, 0.11], np.float32)


def noise(shape, scale, seed, octaves=4):
    """Layered smooth noise between 0 and 1."""
    r, out, amp, total = np.random.default_rng(seed), np.zeros(shape, np.float32), 1.0, 0.0
    for o in range(octaves):
        s = max(2.0, scale / 2**o)
        g = r.random((int(shape[0] / s) + 4, int(shape[1] / s) + 4)).astype(np.float32)
        big = Image.fromarray(g).resize((round(g.shape[1] * s), round(g.shape[0] * s)), Image.BICUBIC)
        out += amp * np.asarray(big)[: shape[0], : shape[1]]
        total += amp
        amp *= 0.5
    return np.clip((out / total - 0.5) * 1.9 + 0.5, 0, 1)


def paper(n, seed=1):
    """The tooth of cold-pressed paper; repeats seamlessly."""
    g = np.random.default_rng(seed).standard_normal((n, n)).astype(np.float32)
    x = sum(nd.gaussian_filter(np.roll(g, k * 97, k % 2), s, mode="wrap") * w for k, (s, w) in enumerate(((1.3, 2.2), (3, 3), (7, 4))))
    return np.clip(0.5 + (x - x.mean()) / x.std() * 0.17, 0, 1)


GRAIN = np.tile(paper(1024), (2, 2))


def flatten(im, r):
    """Kuwahara filter: every spot takes the calmest of its four neighborhoods, which turns fur into brush marks."""
    k, h = r + 1, r // 2
    box = lambda x: nd.uniform_filter(x, k, mode="nearest")
    gray = im @ GRAY
    mean, var = np.dstack([box(im[..., c]) for c in range(3)]), box(gray * gray) - box(gray) ** 2
    out, best = np.zeros_like(im), np.full(gray.shape, 1e9, np.float32)
    P = np.pad(np.dstack([mean, var]), ((h, h), (h, h), (0, 0)), mode="edge")
    H, W = gray.shape
    for y in (0, 2 * h):
        for x in (0, 2 * h):
            q = P[y : y + H, x : x + W]
            t = q[..., 3] < best
            best = np.where(t, q[..., 3], best)
            out[t] = q[t][:, :3]
    return out


def paint(im, seed, halo):
    """`im` is a trimmed RGBA cut-out. Returns the painted RGBA image with a margin
    on every side: 16 % of the longer side with the wash around the animal (`halo`), 2 % without."""
    big = max(im.size)
    u, pad = big / 1000, round(big * (0.16 if halo else 0.02))
    a = np.pad(np.asarray(im, np.float32) / 255, ((pad, pad), (pad, pad), (0, 0)))
    al, rgb, sh = a[..., 3], a[..., :3], a.shape[:2]
    din, dout = nd.distance_transform_edt(al > 0.5), nd.distance_transform_edt(al <= 0.5)
    d = (din - dout).astype(np.float32)

    # The coat's own color, carried outward from well inside the outline so that no old background comes along.
    deep = d > 7 * u
    src = deep | ((al > 0.9) & ~(nd.distance_transform_edt(~deep) < 16 * u if deep.any() else False))
    iy, ix = nd.distance_transform_edt(~src, return_distances=False, return_indices=True)
    ext = rgb[iy, ix]
    ext = np.where(src[..., None], rgb, np.dstack([nd.gaussian_filter(ext[..., c], 4 * u) for c in range(3)]))

    n1, n2, n3 = noise(sh, 170 * u, seed), noise(sh, 60 * u, seed + 1), noise(sh, 14 * u, seed + 2, 2)
    flat = flatten(flatten(ext, max(2, int(10 * u))), max(2, int(18 * u)))
    flat = np.dstack([nd.gaussian_filter(flat[..., c], 1.6 * u) for c in range(3)])
    g = flat @ GRAY
    borders = nd.gaussian_filter(np.hypot(nd.sobel(g, 0), nd.sobel(g, 1)), 1.2 * u)

    # The outline: smoothed where the animal is broad, faithful where it is thin, then the slow wobble of a hand.
    thin = np.clip(1 - nd.maximum_filter(din, max(3, int(40 * u))) / (22 * u), 0, 1)
    line = d * thin + nd.gaussian_filter(d, 5 * u) * (1 - thin) + (n2 - 0.5) * 13 * u + (n3 - 0.5) * 3 * u + 3.5 * u
    pooled = np.exp(-(((line - 2.2 * u) / (2.4 * u)) ** 2)) + 0.35 * np.exp(-np.clip(line, 0, None) / (12 * u))
    density = 1 + 0.5 * (n2 - 0.5) + 0.9 * (n1 - 0.5) + np.clip(borders * 0.9, 0, 0.45) + 0.55 * pooled

    P = np.clip(flat, 0.02, 0.99)
    m = P.mean(-1, keepdims=True)
    P = (1 - (1 - np.clip(m + (P - m) * 1.35, 0.03, 0.985)) * 0.86) ** 0.82
    P = np.clip(P - (P - P * P) * (density[..., None] - 1) * 0.95, 0, 1) * 0.93 + np.array([0.045, 0.04, 0.06], np.float32)
    # A little pencil under the paint.
    G = ext @ GRAY
    pencil = np.clip((0.002 - nd.gaussian_filter(G, 2 * u) + 0.98 * nd.gaussian_filter(G, 3.6 * u)) * 40, 0, 1) * np.clip(n3 * 2.4 - 0.5, 0, 1)
    P *= 1 - 0.34 * pencil[..., None]

    # How much is still photograph: all of the middle, less and less toward the edges and the feet.
    down = np.linspace(0, 1, sh[0])[:, None]
    # Heads, wings and tails are narrow, so the painted border narrows with them and the eye stays a photograph.
    room = np.clip(nd.gaussian_filter(nd.maximum_filter(din, max(3, int(26 * u))), 6 * u) / (80 * u), 0.08, 1) * (1 if halo else 0.8)
    k = np.clip((d - room * ((8 + 46 * n1) * (0.3 + 1.1 * down) - (n2 - 0.5) * 40) * u) / (26 * u * room), 0, 1)
    k = (k * k * (3 - 2 * k)).astype(np.float32)
    photo = rgb * 0.94 + np.array([0.065, 0.06, 0.08], np.float32) * (1 - rgb)
    C = P * (1 - k[..., None]) + photo * k[..., None]
    dry = np.clip((n1 - 0.55) * 3, 0, 1) * np.clip((down - 0.4) * 2.2, 0, 1) * (1 - k)
    A = np.maximum(np.clip(line / (1.8 * u) + 0.5, 0, 1) * (1 - (0.55 if halo else 0.3) * dry), nd.gaussian_filter(al, 0.6) * k)

    if halo:  # the wash the animal was painted into, and what dripped off the brush
        r = np.random.default_rng(seed)
        Y, X = np.mgrid[: sh[0], : sh[1]].astype(np.float32)
        H = nd.gaussian_filter(d, 14 * u) + (noise(sh, 240 * u, seed + 7) - 0.42) * 190 * u + (n2 - 0.5) * 30 * u + (n3 - 0.5) * 5 * u
        for _ in range(26):
            cy, cx, R, e = r.integers(0, sh[0]), r.integers(0, sh[1]), (1.5 + r.random() ** 4 * 13) * u, 1 + 0.3 * r.random()
            if -150 * u < d[cy, cx] < -8 * u:
                H = np.maximum(H, R - np.hypot(X - cx, (Y - cy) * e) + (n3 - 0.5) * 3 * u)
        frame = np.minimum(np.minimum(X, sh[1] - 1 - X), np.minimum(Y, sh[0] - 1 - Y))
        H = np.minimum(H, frame * 0.8 - 4 * u + (n2 - 0.5) * 20 * u)
        rim = 0.5 * np.exp(-(((H - 2.5 * u) / (2.6 * u)) ** 2)) + 0.5 * np.exp(-np.clip(H, 0, None) / (16 * u))
        W = np.dstack([np.asarray(Image.fromarray(nd.gaussian_filter(ext[::4, ::4, c], 26 * u / 4)).resize(sh[::-1], Image.BILINEAR)) for c in range(3)])
        m = W.mean(-1, keepdims=True)
        W = np.clip(m + (W - m) * 1.7, 0, 1)
        hA = np.clip(H / (2 * u) + 0.5, 0, 1) * np.clip(0.13 + 0.3 * (n1 - 0.3) + 0.22 * rim + 0.12 * (n2 - 0.5), 0.03, 0.6) * (1 - A)
        C = (C * A[..., None] + W * hA[..., None]) / np.maximum(A + hA, 1e-4)[..., None]
        A = A + hA
    C = C * (1 + (GRAIN[: sh[0], : sh[1], None] - 0.5) * (0.05 + 0.2 * (1 - k[..., None])))
    return Image.fromarray((np.dstack([np.clip(C, 0, 1), np.clip(A, 0, 1)]) * 255 + 0.5).astype("uint8"))
