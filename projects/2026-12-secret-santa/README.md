# Family Secret Santa 2026

A one-page reveal site for six people: James, Bianca, Chas, Laurie, Andrew and Kristina. Each person gets a private link. Opening it greets them by name, they tap a wrapped present three times, the lid flies off and their giftee's name rises out with confetti and a jingle. The page also has a $50 rules popup, a gift-idea spinner and a countdown to Christmas.

Live at `https://tuchel.github.io/tuchel-general/secret-santa/` (only useful with a personal `#token` link).

## How the secrecy works

- `scripts/draw.mjs` draws a random derangement (nobody gets themselves) and gives each person a random 96-bit token.
- Each assignment is encrypted with AES-GCM under a key derived from that person's token. The page stores only `{id: ciphertext}`; no names and no tokens.
- The token sits after the `#`, so it never reaches the server or a link preview.
- The script writes the six links to a file outside the repo and never prints who drew whom.

Anyone holding a link can open it, so whoever hands out the links could peek. Send each link only to its owner.

## Redraw

```sh
node scripts/draw.mjs https://tuchel.github.io/tuchel-general/secret-santa/ /path/outside/repo/links.txt
```

This rewrites `web/index.html` from `web/template.html` and invalidates every old link.
