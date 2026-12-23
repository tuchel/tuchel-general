#!/usr/bin/env python3
"""Makes the paint and paper textures that the pages use as CSS masks: python3 scripts/paper.py

Every file is an alpha channel only, so CSS decides the pigment. Opacity is pigment density: it pools at the rim and
in the hollows of the paper. Written to web/public/media/paint/.
"""
import os

import numpy as np
from PIL import Image
from scipy import ndimage as nd

from watercolor import noise, paper

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web/public/media/paint")


def save(name, alpha, quality=60):
    a = (np.clip(alpha, 0, 1) * 255).astype("uint8")
    Image.fromarray(np.dstack([np.zeros((*a.shape, 3), "uint8"), a])).save(f"{OUT}/{name}.webp", quality=10, alpha_quality=quality, method=6)
    print(name, a.shape, os.path.getsize(f"{OUT}/{name}.webp") // 1024, "kB")


def wrapped(n, sigma, seed):
    x = nd.gaussian_filter(np.random.default_rng(seed).standard_normal((n, n)).astype(np.float32), sigma, mode="wrap")
    return (x - x.mean()) / x.std()


def density(H, sh, seed, u=1.0):
    """Pigment for a shape given as distance inside its outline (pixels)."""
    big, mid = noise(sh, 260 * u, seed), noise(sh, 70 * u, seed + 1)
    rim = 0.55 * np.exp(-(((H - 2.2 * u) / (2.2 * u)) ** 2)) + 0.45 * np.exp(-np.clip(H, 0, None) / (14 * u))
    run = noise(sh, 300 * u, seed + 5)
    back = np.where(run > 0.5, np.exp(-(run - 0.5) / 0.035), 0) * 0.16
    g = np.tile(paper(512), (sh[0] // 512 + 1, sh[1] // 512 + 1))[: sh[0], : sh[1]]
    return np.clip(H / 1.6 + 0.5, 0, 1) * np.clip(0.60 + 0.34 * (big - 0.5) + 0.2 * (mid - 0.5) + 0.3 * rim + back + (g - 0.5) * 0.28, 0.12, 1)


def blob(name, w, h, seed, rough=1.0, inset=0.085, drops=14):
    """A loose patch of wash filling a w x h box."""
    Y, X = np.mgrid[:h, :w].astype(np.float32)
    edge = np.minimum(np.minimum(X, w - 1 - X), np.minimum(Y, h - 1 - Y))
    m = min(w, h)
    H = nd.gaussian_filter(edge, m * 0.03) - m * inset + ((noise((h, w), m * 0.5, seed) - 0.5) * m * 0.16 + (noise((h, w), m * 0.12, seed + 3) - 0.5) * m * 0.05) * rough + (noise((h, w), 12, seed + 4, 2) - 0.5) * 4
    r = np.random.default_rng(seed)
    for _ in range(drops):
        s, R = r.random(4), 1.5 + r.random() ** 3 * m * 0.02
        H = np.maximum(H, R - np.hypot(X - s[0] * w, Y - s[1] * h))
    save(name, density(np.minimum(H, edge * 0.7), (h, w), seed))


def main():
    os.makedirs(OUT, exist_ok=True)
    # endless wash, for large fields and for lettering
    n = 512
    d = 0.80 + 0.075 * wrapped(n, 46, 1) + 0.05 * wrapped(n, 14, 2) + (paper(n) - 0.5) * 0.34
    save("wash", d, 45)
    # tooth of the paper itself, very faint
    save("grain", np.clip(0.022 + wrapped(256, 0.9, 5) * 0.010 + wrapped(256, 2.2, 6) * 0.005, 0, 1), 80)
    # loose patches: wide, square, tall, and the strokes behind buttons
    blob("patch-wide", 1200, 700, 11)
    blob("patch-square", 800, 800, 21)
    blob("patch-tall", 700, 1000, 31)
    blob("stroke-1", 520, 150, 41, 0.8, 0.10, 5)
    blob("stroke-2", 520, 150, 52, 0.8, 0.10, 5)
    n = 200
    Y, X = np.mgrid[:n, :n].astype(np.float32) - n / 2 + 0.5
    save("dot", density(n * 0.43 - np.hypot(X, Y) + (noise((n, n), 90, 61) - 0.5) * 20 + (noise((n, n), 24, 62) - 0.5) * 5, (n, n), 61))
    # a torn slip of paper to write on
    for name, w, h in (("slip", 900, 340), ("slip-tall", 640, 860)):
        Y, X = np.mgrid[:h, :w].astype(np.float32)
        edge = np.minimum(np.minimum(X, w - 1 - X), np.minimum(Y, h - 1 - Y))
        save(name, np.clip((edge - 9 + (noise((h, w), 60, 71) - 0.5) * 12 + (noise((h, w), 9, 72, 2) - 0.5) * 6) / 1.5 + 0.5, 0, 1), 85)
    # a window with dry-brushed sides, for whole photographs
    w, h = 1200, 860
    Y, X = np.mgrid[:h, :w].astype(np.float32)
    dx, dy = np.minimum(X, w - 1 - X), np.minimum(Y, h - 1 - Y)
    wob = (noise((h, w), 220, 81) - 0.5) * 46
    hair = nd.gaussian_filter(np.random.default_rng(8).standard_normal((h, w)).astype(np.float32), (0.8, 34)) * 90, nd.gaussian_filter(np.random.default_rng(9).standard_normal((h, w)).astype(np.float32), (34, 0.8)) * 90
    H = np.minimum(dx - 34 + wob + hair[0], dy - 26 + wob * 0.8 + hair[1] * 0.6)
    save("window", np.clip(H / 7 + 0.5 + (np.tile(paper(512), (2, 3))[:h, :w] - 0.5) * 2.2 * np.exp(-np.clip(H, 0, None) / 22), 0, 1), 60)
    # deckled edges, repeating sideways and downward: solid paper with a torn border
    w, h = 1024, 26
    t = np.arange(w) / w * 2 * np.pi
    r = np.random.default_rng(3)
    line = sum(np.sin(t * k + r.random() * 7) * a for k, a in ((3, 1.6), (7, 1.3), (17, 1.0), (41, 0.8), (97, 0.7), (211, 0.5)))
    Y = np.arange(h)[:, None]
    save("deckle", np.clip((Y - 11 - line) / 1.4 + 0.5, 0, 1), 90)
    w, h = 90, 1400
    t = np.arange(h) / h * 2 * np.pi
    line = sum(np.sin(t * k + r.random() * 7) * a for k, a in ((2, 5), (5, 4), (11, 3), (23, 2), (61, 1.4), (150, 1.0), (330, 0.8)))
    save("margin", np.clip((58 + line[:, None] - np.arange(w)[None]) / 1.6 + 0.5, 0, 1), 85)


if __name__ == "__main__":
    main()
