# Bernried Field Journal

An illustrated, bilingual guide to the wildlife around Bernried am Starnberger See and across Bavaria: birds, mammals, amphibians and reptiles, fish, butterflies and dragonflies.

Live at <https://tuchel.github.io/tuchel-general/bernried/>.

## Purpose

A place-first portal for curious locals and visitors, with enough depth for keen birders. The visitor starts on an illustrated lakeshore plate and wanders in by habitat. Every species page gives the English, German and scientific names (with the literal meaning and pronunciation of the German name), photographs, a historical plate where one exists, a recording with a sonogram that fills as it plays, a year wheel, the local places to look, a Bavaria distribution map, and the nearest relatives.

Birds are the first product: 103 regular species around Bernried, each with the full page, and 89 rarer and passing species with a shorter entry. The list comes from GBIF records within 12 km of Bernried since 2000 (`notes/species-list.md`). The content schema and navigation already accommodate mammals, amphibians, reptiles, fish, insects, plants and fungi.

## Status

Version 3: 345 species (193 full pages, 152 brief entries), 5 habitats, 12 local places. By group: 192 birds, 27 mammals, 9 amphibians, 5 reptiles, 22 fish, 52 butterflies, 38 dragonflies and damselflies.

| Part | State |
| --- | --- |
| Lakeshore plate (animated SVG, GSAP) with habitat hotspots | Done. The drawn birds respond to a press (movement, call, name card). Sky follows the Europe/Berlin clock (dawn, day, dusk, night); winter ducks show October to March, meadow flowers April to September. `?time=night&month=6` previews other states |
| Habitat chapters | Done (lake, reed bed, park and old trees, forest, meadow and farmland) |
| Animals scroll (`species/`) | One page with all 345 animals, one spread each: photographs, text, recording where there is one, year ribbon, drawn Bavaria map, commonness band and Bavarian Red List badge. Filter by group (`?group=fish`). Orders: season, common to rare, group, habitat, family, size, name. Overview grid, listen-as-you-scroll (off until switched on), link per animal (`species/#<id>`) |
| Species pages | 193 full pages; the 103 birds have each with 3 photographs and, for 101 of them, a recording; 14 also carry a plate from Naumann's *Naturgeschichte der Vögel Mitteleuropas* |
| Brief entries | 152 rarer and passing species: names, a field note, one photograph, year wheel, Bavaria map and relatives. Listed separately on the calendar and habitat pages |
| Year wheel and month calendar | Done; the calendar opens on the visitor's current month |
| Local map | Hand-styled SVG; shorelines, reserve outlines and coordinates from OpenStreetMap |
| Bavaria map | Comparison page: MapLibre with bundled geometry and GBIF occurrence grids; no tiles, no runtime API calls. Per-bird maps: SVG outline with dots drawn on a canvas from the same grids |
| Family tree | Radial D3 tree from class to species with zoom and pan, plus the same tree as a list |
| Navigation | Four chapters: Animals, Places, Search, More (This month, Bavaria compared, Family tree, Credits) |
| Search | Dialog on every page; English, German and scientific names; index fetched from `search.json` on first use |
| Credits | Generated from the media manifest |
| Habitat soundscapes | Left out: no cleanly licensed recording per habitat was sourced |
| Commissioned plates | Slot exists in the schema and on the species page; empty |

## Layout

```
data/        media choices pinned by hand (media-hints.json) and verified places (places.json)
notes/       plan and prior-art search
scripts/     re-runnable snapshot and check scripts
web/         Astro site
  src/content/species/   one YAML file per species
  src/data/              generated manifests (media.json, occurrence-summary.json, geo.json) and habitat texts
  public/media/          photographs, plates, audio clips and sonograms
  public/plates/         habitat details rendered from the lakeshore plate
```

## Run and build

```
cd web
npm ci
npm run dev      # local development
npm run build    # content check, then static build into web/dist
```

The site is served under `/tuchel-general/bernried/` (`base` in `web/astro.config.mjs`). `.github/workflows/deploy-pages.yml` builds it and copies `web/dist` into the Pages artifact.

`npm run build` first runs `scripts/validate.mjs`. The build fails if a species lacks names in both languages, taxonomy, habitats, phenology, text, local spots, two sources, an image or an occurrence snapshot, or if any photograph, plate or recording lacks an author, an open license or a source link.

## Refreshing the data

All outside data is fetched ahead of time by scripts and committed; the built site makes no API calls. Each script is incremental and can be re-run. They need `ffmpeg` on the path (audio) and use the dependencies in `web/node_modules`.

| Script | What it writes | Source |
| --- | --- | --- |
| `scripts/fetch-geo.mjs` | `web/src/data/geo.json`, `data/places.json` | Bavaria and neighboring outlines (BKG via deutschlandGeoJSON), Natural Earth rivers and lakes, Nominatim (OpenStreetMap) for every named place |
| `scripts/fetch-occurrences.mjs` | `web/src/data/occurrence-summary.json`, `web/public/data/occ/<id>.json` | GBIF: density grid over Bavaria, records per month for Bavaria and within 12 km of Bernried, 2000 onward. Set `REFRESH=1` to refetch existing species, `LOCAL_ONLY=1` to refresh only the local counts |
| `scripts/find-candidates.mjs` | `.cache/candidates.json` (not committed) | Lists candidate plates and recordings on Wikimedia Commons for review |
| `scripts/fetch-media.mjs [photos\|plates\|audio\|all] [speciesId]` | `web/public/media/`, `web/src/data/media.json` | Photographs from iNaturalist; plates and recordings from Wikimedia Commons as pinned in `data/media-hints.json`; iNaturalist sounds where Commons has none |
| `scripts/render-plates.mjs` | `web/public/plates/` | Habitat details of the lakeshore plate, rendered from a fresh build with Playwright |
| `scripts/make-texture.mjs` | `web/public/tex/grain.webp`, `web/public/tex/paper.webp` | Paper: a 200 px grain tile and a 1024 px tile of mottling and fibres |
| `scripts/fetch-media.mjs sono` | `web/public/media/sono/` | Redraws every sonogram from the stored clips; no download |
| `scripts/fetch-standing.mjs` | `data/standing.json` | Bavarian Red Lists (LfU 2016 to 2021 xlsx): category and Bavaria-wide abundance per species |
| `scripts/local-species.mjs [minRecords]` | nothing; prints a table | Every bird species with GBIF records within 12 km of Bernried since 2000, and its tier in the journal |
| `scripts/validate.mjs` | nothing; exits non-zero on a problem | |

Recordings: when the environment variable `XENO_CANTO_KEY` holds a xeno-canto API v3 key, `fetch-media.mjs` asks xeno-canto first (quality A, recorded in Germany, CC BY, BY-SA, BY-NC or BY-NC-SA) and falls back to Commons and iNaturalist. Without the key it uses Commons and iNaturalist only; that is how the current 40 recordings were chosen. Never commit the key.

Licenses accepted: CC0, public domain, CC BY, CC BY-SA, CC BY-NC, CC BY-NC-SA. No NoDerivatives works, because photographs are resized and recordings are trimmed.

## Adding a species

1. Add `web/src/content/species/<id>.yaml` following an existing file. `tier: full` (the default) needs the three texts (`recognise`, `find`, `fact`) and at least one local spot; `tier: brief` needs only `text.note`, gets one photograph and no recording. The schema is in `web/src/content.config.ts`. `group` takes `bird`, `mammal`, `amphibian`, `reptile`, `fish`, `butterfly`, `dragonfly`, `insect`, `plant` or `fungus`. `origin: introduced` marks an introduced species; `commonness` (1 everywhere to 5 rare) overrides the computed band where local records under-report an animal; for plants, `phenology.labels` renames the wheel's rings (for example flowering and fruiting).
2. Run `node scripts/fetch-occurrences.mjs <id>` and `node scripts/fetch-media.mjs all <id>`.
3. Look at the photographs. Exclude a poor one by adding its iNaturalist photo id to `skipPhotos` in `data/media-hints.json`, pin a plate or recording there by Commons file name, and re-run the media script.
4. `npm run build`.

A commissioned or photo-derived illustrated plate goes in the species file under `media.commissioned` (`src`, `author`, `licence`, optional `caption`, optional `sourcePhoto` with the author, license and link of the photograph it was drawn from). It is shown ahead of the historical plate and listed on the credits page.

## Media budget

About 70 MB committed under `web/public`: photographs in WebP at 1400, 700 and 350 px; plates at 1200 and 600 px; mono MP3 clips of up to 18 seconds at 72 kbit/s, under 170 KB each.

## Open questions

- Local claims rest on GBIF records within 12 km of Bernried, the Starnberger See Important Bird Area account and general references listed on each species page. A review by someone who birds this shore would catch errors those sources cannot.
- The Commons recordings are mostly from elsewhere in Europe. With a xeno-canto key, recordings made in Bavaria can replace them.
- 26 species have no historical plate yet. Naumann plates exist for most of them, but often on sheets shared with other species, which need cropping and a check of which figure is which.
- German is present as names, meanings and pronunciation; the prose is English only.
- Commonness bands: each animal's local GBIF records are ranked within its own group and averaged with the Red List's Bavaria-wide abundance; brief entries are at least band 4. Records under-report bats, small mammals and fish, so a few bands are set by hand in the species files.
- Most non-bird animals have no recording. Amphibians, red fox, roe deer and edible dormouse do.
- Next groups: grasshoppers and crickets, then plants. Moths are left out: about 800 species are recorded locally.
