# Munich startup map

"Munich, building" is a 3D map of 696 startups in greater Munich. Every company has a short profile and an animated exhibit: 30 have a scene of their own, the others share 60 exhibits. 530 stand at their address or district. The other 166 are in the list with "Address not confirmed yet".

It publishes to https://tuchel.github.io/tuchel-general/munich/ when a change reaches `main`.

## Run it

```
cd web
npm ci
npm run dev
```

Add `?stress=1000` to the address in development to fill the map with 1,000 invented companies.

## Add or change a company

1. Write `data/companies/<id>.json`. An entry with `"depth": "light"` needs a name, sector, one sentence, and source. Unknown facts stay out of the file, and the site shows them as not known.
2. Find its position with `python3 scripts/geocode.py "Flößergasse 2, 81369"`. Set `"approximate": true` when the match is more than two house numbers away. Defense companies get `district` instead of `address`.
3. Pick an exhibit from `web/src/kits.ts` as `kit`, and rate the company: `ratings` holds technology, momentum, easy to picture and Munich roots, each 0 to 5. `score` is technology × 10 + momentum × 4 + picture × 4 + roots × 2.
4. Run `node scripts/check.mjs`. It rejects missing sources, signs longer than five words and overlapping scenes.
5. Run `python3 scripts/bake_city.py --tiles` if the company is outside the streets already drawn.

`"depth": "scene"` also needs an animated scene in `web/src/scenes.ts` and the full profile fields; `data/companies/filics.json` is an example.

The two Python scripts need `pyarrow`, `shapely` and `numpy`. Behind a proxy with its own certificate, set `SSL_CERT_FILE`.

## Ratings

The score decides who gets a larger place on the map and the next scene of its own. It never decides who is included. Ratings are our own judgment. Technology counts for half:

| Level | Technology |
|---|---|
| 5 | Could be a world first |
| 4 | A new approach or rare science |
| 3 | Strong technology of its own |
| 2 | A new mix of known technology |
| 1 | Standard technology, well used |
| 0 | None |

## Data

Amounts in dollars are converted at 0.92 euros. Team sizes marked "directory figure" come from startup directories. `stage` includes `Acquired` for companies that were bought, and `history` tells in one or two sentences about an insolvency or a new owner. Files with `"collected": true` were gathered in one pass in December 2026 and rest on fewer sources than the others.

The city's own startup directory, [Munich Startup](https://www.munich-startup.de/en/startups-and-ecosystem), has 1,544 entries. The map leaves out its coworking spaces, agencies, shops, consultants and support programs, and companies that have closed.

## Code

- `web/src/data.ts` holds sectors, filters and search. `map.ts` draws the camera, lights and signs, `city.ts` the city, `scenes.ts` the company scenes, `kits.ts` the 60 shared exhibits, `exhibits.ts` their places, `light.ts` the sun over Munich and `ui.ts` everything that is not 3D. On phones the map fills the screen and one floating button opens the rest; `screen.ts` and the last block of `style.css` hold that layout.
- Without WebGL the site shows the list instead of the map.
- Notes, follows and visits stay in the visitor's browser.
- `notes/prior-art.md` compares similar maps.

Map data: © OpenStreetMap contributors, Overture Maps Foundation.
