# Plan: Bernried wildlife field journal

## Goal

A static, illustrated portal to the wildlife around Bernried am Starnberger See and, more broadly, Bavaria. Version 1 covers 40 bird species. The structure accommodates mammals, insects, amphibians and plants without a rewrite.

Audience: curious locals and visitors of all ages; enough depth that a keen birder still learns something. Core experience: wander and discover, by habitat first, with search and a full index behind it.

## Information architecture

| Path (under `/tuchel-general/bernried/`) | Page | Job |
| --- | --- | --- |
| `/` | The lakeshore plate | Illustrated Bernried scene. Each habitat is a hotspot. A strip shows what is around this month. |
| `/habitats/<id>/` | Habitat chapter | Detail of the plate, a short habitat text, the species that live there. Six habitats: lake, reed bed, park and old trees, forest, meadow and farmland, moor. |
| `/species/` | Index | All species, filter by habitat and month, sort by name or family. |
| `/species/<id>/` | Species page | Names (English, German with literal meaning and pronunciation, scientific), plate and photos, three short texts, sound with sonogram, year wheel, local spots, Bavaria distribution, relatives, sources. |
| `/calendar/` | This month | Month dial defaulting to today; species grouped by what they are doing (present, singing, breeding, on passage). |
| `/map/` | Local map | Hand-styled map of the western shore with verified places; pick a place to see its birds, or a bird to see its places. |
| `/bavaria/` | Bavaria map | MapLibre map in journal style; pick a species to see its occurrence density. |
| `/tree/` | Family tree | D3 taxonomy tree (class, order, family, genus, species) with zoom and pan. |
| `/credits/` | Credits | Every photo, plate, recording and dataset with author and license, generated from the data. |

Search opens from the header on every page (English, German and scientific names).

## Data model

One YAML file per species in `web/src/content/species/`, validated by a Zod schema in `web/src/content.config.ts` and again by `scripts/validate.mjs` (runs before every build).

- `names`: `en`, `de`, `deLiteral` (optional literal meaning), `dePronunciation`, `scientific`.
- `taxonomy`: `kingdom`, `class`, `order`, `family`, `familyCommon`, `genus`. Kingdom and class are free values, so `Plantae / Magnoliopsida` or `Animalia / Mammalia` fit.
- `group`: `bird | mammal | amphibian | reptile | fish | insect | plant | fungus` drives navigation later.
- `habitats`: ids from `src/data/habitats.ts`.
- `status`: `resident | summer | winter | passage` plus `phenology` month lists: `present`, `peak`, `breeding`, `voice`, `passage`. The same wheel reads as flowering and fruiting for plants later (`phenology.labels` can rename the rings).
- `text`: `recognise`, `find`, `fact` (original prose) and `size` facts.
- `spots`: ids of verified local places, each with a short note.
- `sources`: per-species list of the references behind the text.
- `media.commissioned`: empty slot for future commissioned plates; takes precedence over historical plates when filled.

Generated data (never hand-edited), written by the snapshot scripts:

- `web/src/data/media.json`: photos, plate and recording per species with author, license, source URL and file variants.
- `web/src/data/occurrence-summary.json` and `web/public/data/occ/<id>.json`: GBIF records by month and a density grid for Bavaria.
- `web/src/data/geo.json` and `data/places.json`: Bavaria outline, rivers, lakes and Nominatim-verified local coordinates and outlines.

## Art direction

A modern take on a naturalist's field journal.

- Palette: paper `#f4ecd9`, paper shade `#e9dec4`, ink `#2b241c`, soft ink `#5b4f41`, lake `#7fa3a6`, deep water `#48686e`, reed ochre `#b98f3e`, moss `#6f7d4a`, oak `#4f5b38`, rust `#a5502c` (accent, links), alpine blue-grey `#9aa9b4`. Color is a wash under line work, never flat UI color.
- Type: Cormorant Garamond for display and names (italic for scientific names and marginalia), EB Garamond for reading text, letterspaced small capitals for labels. Self-hosted.
- Line: sepia ink outlines with a slight hand wobble (SVG displacement filter), engraved hatching for shade, paper grain over everything.
- Plates: images sit in thin double-rule frames with a plate caption and credit line, like tipped-in plates.
- Motion principles: slow and quiet. Nothing loops fast, nothing moves without a reason found in nature (water drifts, reeds sway, a bird crosses). Entrances are ink being drawn (stroke reveal) or a wash fading in. Page changes are a leaf turning. Everything honors `prefers-reduced-motion` by rendering the final state.
- Sound: never autoplays. One recording per species with an ink sonogram that fills in step with playback.

## Data pipeline

All fetching happens in re-runnable Node scripts under `scripts/`; the built site makes no API calls.

1. `fetch-geo.mjs`: Bavaria and neighbor outlines, Natural Earth rivers and lakes, Nominatim lookups for every named place.
2. `fetch-occurrences.mjs`: GBIF density tiles (square bins, clipped to Bavaria) plus monthly record counts for Bavaria and for 8 km around Bernried.
3. `find-candidates.mjs`: lists candidate plates and recordings on Wikimedia Commons for manual review; choices are pinned in `data/media-hints.json`.
4. `fetch-media.mjs`: photos from iNaturalist (CC0, CC BY, CC BY-NC, CC BY-SA), plates and recordings from Wikimedia Commons (xeno-canto first when `XENO_CANTO_KEY` is set), resized to WebP, audio trimmed to mono MP3 clips, sonograms rendered from the clips.
5. `validate.mjs`: every species has text, names in both languages, phenology, habitats, taxonomy, spots, sources, at least one image; every media item has author and license.

## Deliberately left for later

- Mammals, amphibians, insects and plants (the schema and navigation are ready; no content yet).
- Commissioned plates (slot exists).
- Habitat soundscapes unless a clean CC recording exists for each habitat.
- German-language interface (German names are everywhere; the prose is English).
- Quiz mode, an about page and a personal sightings journal are out of scope by decision.
