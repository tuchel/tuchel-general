# Bernried, churches, villages and woods round the lake

`lib/house-model/far-shore.ts`, data from `scripts/panorama/9-far-shore.py`; Bernried within 900 m of the house: `lib/house-model/bernried.ts`, data from `scripts/panorama/10-bernried.py`; the roads and the railway: the last section.

**Surveyed:** the walls, roof planes and heights of 857 buildings in Bernried, and the ground under them (Bavarian survey, 3D-Gebäudemodelle LoD2, tiles 670_5302 and 670_5304, CC BY 4.0). The survey leaves out dormers, windows, balconies and chimneys.

**Seen on an aerial photograph** (Google Maps, 2026-12-22): the roof colors of 188 of those buildings, sorted into seven tones; the solar panels on three of them; the dormers of the villas at Am Postgarten (their number is a guess); the graveyard's outline, walks, hedges, clipped trees and the direction of its rows; the pool on Reitweg. The Grundweiher's outline is OpenStreetMap's.

**Guessed:** every other roof color, all wall colors, timber gables, windows, eaves (0.8 m) and chimneys; the graveyard's single stones; the water level of the pond.

**Mapped:** the places and outlines of the churches and of 3,883 houses beyond 900 m (Overture Maps 2026-12-16.0, from OpenStreetMap), the bell towers of Seeshaupt and Holzhausen, the trees (Meta and World Resources Institute canopy heights, about 0.8 m), and the land under them (Copernicus elevation model, 30 m).

**Read off photographs:** the shape, colors and proportions of the four towers, from Wikimedia Commons: St. Martin (category "St. Martin (Bernried am Starnberger See)"), "Bernried Hofmarkkirche-1.jpg", category "St. Michael (Seeshaupt)", and "D-1-73-137-44 St. Johann Baptist Holzhausen Münsing.jpg".

**Estimated:** the towers' heights, except St. Martin's, whose dome the survey puts at 46.6 m, and the shaft and belfry of Mariä Himmelfahrt, 19 m; its onion and both crosses are from photographs. Each other is the tower's height over its width in a photograph, times the width of its outline on the map:

| Tower | Width on the map | Height with cross |
| --- | --- | --- |
| St. Martin, Bernried | 8.5 m | 49 m |
| Mariä Himmelfahrt, Bernried | 3.7 m | 25 m |
| St. Michael, Seeshaupt | 7 m | 37 m |
| St. Johann Baptist und Georg, Holzhausen | 6.4 m | 32 m |

The photographs look up at the towers, so a height may be off by about a tenth. The ground at St. Michael is 595 m above sea level (Seeshaupt's monument survey); the others come from the elevation model, within about 3 m.

**Assumed:** the heights of the houses beyond 900 m where the map states none, their roof pitch, ridge direction (along the longer side) and colors, and the kinds of trees.

## Roads and railway

`lib/house-model/roads.ts`, data from `scripts/panorama/11-roads.py`.

**Mapped** (Overture Maps 2026-12-16.0, from OpenStreetMap): the course of 143 streets and tracks within 1,355 m of the house, of the Kochelseebahn (Tutzing to Kochel, single track, 620 m from the house at its nearest), of its platform at Bernried and of the bridge that takes Seeshaupter Straße over it; and the through roads and railways to 5 km. The Bavarian survey holds the same bridge as a low flat roof; the model draws the bridge in its place. Weilheimer Straße meets the railway without a bridge on the map, so the model crosses it on the level.

**Estimated:** heights, from the elevation model less the treetops it holds, with the railway no steeper than 1.2% and the roads no steeper than 6 to 12%. The road crosses 7.5 m over the rails.

**Assumed:** widths by class (6.5 m Seeshaupter and Tutzinger Straße, 6 m Weilheimer Straße, 5 m residential streets, 3.8 m service roads, 2.8 m tracks); the bridge's supports and railings; the masts of the overhead line, one every 60 m on one side, without their wires. Footpaths outside the park are left out.
