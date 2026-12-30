# Munich startup map

The data behind a 3D map of startups in greater Munich. This folder holds the city model for the Sendling neighborhood, the first six company files and the check that guards them. The map itself is not built yet.

- `data/companies/` has one file per company. Every fact points to a source in the same file, and `checked` is the date it was last confirmed.
- `scripts/check.mjs` rejects a company with missing sources, a sign longer than five words or a location outside the city model. Run `node scripts/check.mjs`.
- `scripts/bake_city.py` writes `web/public/city.json` from Overture Maps. It needs `pyarrow`, `shapely` and `numpy`.

Map data: © OpenStreetMap contributors, Overture Maps Foundation.
