# Wild Neighbors · Wilde Nachbarn

The 345 wild animals that live in, over and under one small village: Bernried am Starnberger See. English first, with the German name always beside it.

Live at <https://tuchel.github.io/tuchel-general/bernried/>.

## Concept

One village, seen from top to bottom. The home page is a single scroll that starts 1,200 meters above the lake with the Alps on the horizon, comes down through treetops, forest floor, meadow and reeds, breaks the surface of the water and ends on the lake floor at 127.8 meters. The month bar repaints the season and changes who is there. One month turns into the next in place: the old picture soaks into the new one, animals that stay keep their spot, and every animal has its name beside it.

It looks like a watercolor wildlife journal. Every animal is a real photograph whose edges run out into paint, set into scenery that is painted by code in the same pigments, on the same paper, with its name written beside it: English in blue ink, German in red.

| Page | What it does |
| --- | --- |
| `/` | The descent. Altitude, subtitles and a twelve-month bar in a fixed strip; opens on the current month (`?month=5` previews another) |
| `species/<id>/` | A portrait of each animal on a wash of its own color: its names, its call as a playable sonogram in ink, texts, its year, its size in pretzels (15 cm), where to look, photographs, relatives, next-door neighbors by arrow key or swipe |
| `species/` | The crowd. All 345 in one picture, lined up by color, size, who is home, rarity, kind, family or name, filtered by group (`?sort=month&group=fish`) |
| `chorus/` | A dawn in May to conduct (starting times after the NABU bird clock), then 109 recordings to layer. Every singer moves to its own loudness. Nothing plays until pressed |
| `map/` | The lake at true shoreline with twelve places; the camera follows the scroll and the animals to look for this month stand around each place (`map/#park`) |
| `credits/` | Every photographer, recordist and source |

Search is on every page. Addresses of the earlier site (`tree/`, `calendar/`, `bavaria/`, `habitats/…`, `species/#<id>`) redirect.

By group: 192 birds, 27 mammals, 9 amphibians, 5 reptiles, 22 fish, 52 butterflies, 38 dragonflies and damselflies. The list comes from records within 12 km of Bernried since 2000 (`notes/species-list.md`).

## Layout

```
data/        one-line introductions (lines.txt), cut-out choices (cutout-picks.json), media pinned by hand (media-hints.json), verified places, Red List
notes/       plan, prior-art search, species list
scripts/     re-runnable snapshot, cut-out and check scripts
web/         Astro site
  src/content/species/   one YAML file per animal
  src/data/              generated manifests (media, cutouts, occurrence summary, outlines) and the twelve places
  src/lib/neighbors.ts   joins an animal with its line, its cut-out and its place in the descent
  src/scripts/world/     the painted landscape: seasons, scenery, sky and water shader, layout; wash.ts turns flat shapes into watercolor, turn.ts one season into the next
  src/scripts/           crowd, chorus, map, portrait; fit.ts sizes the lettering
  public/media/          photographs, painted cut-outs, paper and paint textures, plates, recordings, sonograms
```

## Run and build

```
cd web
npm ci
npm run dev      # local development
npm run build    # content check, then static build into web/dist
```

The site is served under `/tuchel-general/bernried/` (`base` in `web/astro.config.mjs`). `.github/workflows/deploy-pages.yml` builds it and copies `web/dist` into the Pages artifact.

`npm run build` first runs `scripts/validate.mjs`. The build fails if a species lacks names in both languages, taxonomy, habitats, phenology, text, an introduction, a cut-out, local spots, two sources, an image or an occurrence snapshot, or if any photograph, plate or recording lacks an author, an open license or a source link.

The scenery is repainted in the browser by a WebGL shader, sheet by sheet, nearest first. A browser without a graphics chip gets the plain shapes instead; `?patient` makes it paint anyway, which is what automated screenshots need.

## Refreshing the data

All outside data is fetched ahead of time by scripts and committed; the built site makes no API calls. Each script is incremental and can be re-run. They need `ffmpeg` on the path (audio) and use the dependencies in `web/node_modules`.

| Script | What it writes | Source |
| --- | --- | --- |
| `scripts/fetch-geo.mjs` | `web/src/data/geo.json`, `data/places.json` | Bavaria and neighboring outlines (BKG via deutschlandGeoJSON), Natural Earth rivers and lakes, Nominatim (OpenStreetMap) for every named place |
| `scripts/fetch-occurrences.mjs` | `web/src/data/occurrence-summary.json`, `web/public/data/occ/<id>.json` | GBIF: density grid over Bavaria, records per month for Bavaria and within 12 km of Bernried, 2000 onward. Set `REFRESH=1` to refetch existing species, `LOCAL_ONLY=1` to refresh only the local counts |
| `scripts/find-candidates.mjs` | `.cache/candidates.json` (not committed) | Lists candidate plates and recordings on Wikimedia Commons for review |
| `scripts/fetch-media.mjs [photos\|plates\|audio\|all] [speciesId]` | `web/public/media/`, `web/src/data/media.json` | Photographs from iNaturalist; plates and recordings from Wikimedia Commons as pinned in `data/media-hints.json`; iNaturalist sounds where Commons has none |
| `scripts/cutouts.py mask`, then `export` | `web/public/media/cut/`, `web/src/data/cutouts.json` | The photographs, separated from their background with BiRefNet_lite, then turned into watercolor toward the edges (`scripts/watercolor.py`); also picks each portrait's color. `export` takes about three minutes |
| `scripts/paper.py` | `web/public/media/paint/` | The masks for washes, torn paper and brushed edges that the pages color with CSS |
| `scripts/fetch-media.mjs sono` | `web/public/media/sono/` | Redraws every sonogram from the stored clips; no download |
| `scripts/fetch-standing.mjs` | `data/standing.json` | Bavarian Red Lists (LfU 2016 to 2021 xlsx): category and Bavaria-wide abundance per species |
| `scripts/local-species.mjs [minRecords]` | nothing; prints a table | Every bird species with GBIF records within 12 km of Bernried since 2000, and its tier |
| `scripts/validate.mjs` | nothing; exits non-zero on a problem | |

Recordings: when the environment variable `XENO_CANTO_KEY` holds a xeno-canto API v3 key, `fetch-media.mjs` asks xeno-canto first (quality A, recorded in Germany, CC BY, BY-SA, BY-NC or BY-NC-SA) and falls back to Commons and iNaturalist. Without the key it uses Commons and iNaturalist only; that is how the current 40 recordings were chosen. Never commit the key.

Licenses accepted: CC0, public domain, CC BY, CC BY-SA, CC BY-NC, CC BY-NC-SA. No NoDerivatives works, because photographs are resized and recordings are trimmed.

## Adding a species

1. Add `web/src/content/species/<id>.yaml` following an existing file. `tier: full` (the default) needs the three texts (`recognise`, `find`, `fact`) and at least one local spot; `tier: brief` needs only `text.note`, gets one photograph and no recording. The schema is in `web/src/content.config.ts`. `group` takes `bird`, `mammal`, `amphibian`, `reptile`, `fish`, `butterfly`, `dragonfly`, `insect`, `plant` or `fungus`. `origin: introduced` marks an introduced species; `commonness` (1 everywhere to 5 rare) overrides the computed band where local records under-report an animal; for plants, `phenology.labels` renames the wheel's rings (for example flowering and fruiting).
2. Run `node scripts/fetch-occurrences.mjs <id>` and `node scripts/fetch-media.mjs all <id>`.
3. Add its one-line introduction to `data/lines.txt`, then run `scripts/cutouts.py mask` and `export`. Set `photo` or `air` in `data/cutout-picks.json` if another photograph cuts out better or shows it flying. Its place in the descent follows from group and habitat; exceptions are listed in `web/src/lib/neighbors.ts`.
4. Look at the photographs. Exclude a poor one by adding its iNaturalist photo id to `skipPhotos` in `data/media-hints.json`, pin a plate or recording there by Commons file name, and re-run the media script.
5. `npm run build`.


## Media budget

About 140 MB committed under `web/public`: cut-outs in WebP at up to 1000, 440 and 160 px; photographs in WebP at 1400, 700 and 350 px; plates at 1200 and 600 px; mono MP3 clips of up to 18 seconds at 72 kbit/s, under 170 KB each.

## Open questions

- Local claims rest on GBIF records within 12 km of Bernried, the Starnberger See Important Bird Area account and general references listed on each species page. A review by someone who birds this shore would catch errors those sources cannot.
- The Commons recordings are mostly from elsewhere in Europe. With a xeno-canto key, recordings made in Bavaria can replace them.
- German is present as names, meanings and pronunciation; the prose is English only.
- Commonness bands: each animal's local GBIF records are ranked within its own group and averaged with the Red List's Bavaria-wide abundance; brief entries are at least band 4. Records under-report bats, small mammals and fish, so a few bands are set by hand in the species files.
- Most non-bird animals have no recording. Amphibians, red fox, roe deer and edible dormouse do.
- Next groups: grasshoppers and crickets, then plants. Moths are left out: about 800 species are recorded locally.
