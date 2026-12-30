# Munich startup map

"Munich, building" is a 3D map of startups in greater Munich. It shows 56 companies: 6 in Sendling have an animated scene and a full profile, 46 have a light and a short profile, and 4 defense companies are placed by district instead of address.

It publishes to https://tuchel.github.io/tuchel-general/munich/ when a change reaches `main`.

## Run it

```
cd web
npm ci
npm run dev
```

Add `?stress=1000` to the address in development to fill the map with 1,000 invented companies.

## Add or change a company

1. Write `data/companies/<id>.json`. An entry with `"depth": "light"` needs a name, sector, one sentence, address and source. Unknown facts stay out of the file, and the site shows them as not known.
2. Find its position with `python3 scripts/geocode.py "Flößergasse 2, 81369"`. Set `"approximate": true` when the match is more than two house numbers away. Defense companies get `district` instead of `address`.
3. Run `node scripts/check.mjs`. It rejects missing sources, signs longer than five words and overlapping scenes.
4. Run `python3 scripts/bake_city.py --tiles` if the company is outside the streets already drawn.

`"depth": "scene"` also needs an animated scene in `web/src/scenes.ts` and the full profile fields; `data/companies/filics.json` is an example.

The two Python scripts need `pyarrow`, `shapely` and `numpy`. Behind a proxy with its own certificate, set `SSL_CERT_FILE`.

## Code

- `web/src/data.ts` holds sectors, filters and search. `map.ts` draws the camera, lights and signs, `city.ts` the city, `scenes.ts` the company scenes, `light.ts` the sun over Munich and `ui.ts` everything that is not 3D.
- Without WebGL the site shows the list instead of the map.
- Notes, follows and visits stay in the visitor's browser.
- `notes/prior-art.md` compares similar maps.

Map data: © OpenStreetMap contributors, Overture Maps Foundation.
