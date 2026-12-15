# Reitweg 25 | Fitted cooling P02

Open **More → Cooling → Finished**. Pick a room, then use **Details** for the current sizes and duties. Use **Compare → House → Oak Corner** for the breakfast bar. The earlier full pipe network remains under **Compare → Installation → Original pipe study**. Its pressure index, pump selection assumptions and cabinet positions apply only to P01.

## Design decisions

- **Children’s rooms.** Match the two 1,600 × 450 × 540 mm cases at the eaves. Both valve compartments are at the south ends. The fitted views omit the loose desks and chairs. Leave 750 mm of clear floor in front for withdrawal and keep roof window handles within reach.
- **Gallery.** Two 1,600 mm sections sit together west of the stair under the book ledge. Relocate the loose stacks here. All dressing wardrobes remain intact. The closed, shaded reference needs 543 m³/h. Test discharge toward the two ends and measure temperature on the wardrobe side. Air spilling into the stairwell is the main uncertainty.
- **South suite.** Fit a 1,720 mm console at the east slope. The last 75 mm of its lid follows the pitch to clear the modeled rafters. Check the long drain to the eastern WC. Opposite, a 390 mm deep bathroom bay starts 270 mm beyond the end of the tub. This is plan separation only. Require wet-area approval, splash protection, electrical separation and a trapped waste. Keep maintenance out of the tub zone.
- **Guest wing.** Use the existing daybed, a high kitchenette cabinet and a bedroom bench against the shower partition. The upper shower receives 70 m³/h from the kitchenette in the reference case. A separate extract and a make-up air path are essential. Confirm the pressure relationship with the door shut. There is no local fan coil, return, drain or independent shower setpoint. Check the 300 × 65 mm supply crossover with 13 mm wrap. Only about 24 mm remains above and below in the modeled 139 mm gap. This is smaller than the source plan registration uncertainty. Measure the lintel and tie beam. If needed, lower the lobby head without cutting timber.
- **Ground and basement.** Use the high shelf over the pantry door for a front-serviced kitchen unit. The shallow pantry leaves too little withdrawal space behind the door. Rework the hall sideboard, library, entry storage and wardrobe head. The garden bathroom, dining alcove, spa lounge and hobby room have separate air faces and remote machines. Verify every wall and floor penetration. In the study, some proposed faces occupy the volume of existing fronts to be replaced. The underlying furniture remains in the base house.
- **Oak Corner.** Two local water-fed sections fit the garden side of the fixed bar. This avoids running large air ducts across the old opening. About 330 mm remains on the stool side. With sliders closed the reference wet duty is 3.93 kW, with 1,178 m³/h through a 270 mm deep cabinet. Prototype airflow, fan noise, wash-down protection, counter supports, stool clearance, access and drainage at the fixed coffee end. The glass-roof scheme has a separate kitchen return position.

## Engineering basis and limits

The sizes are design targets for site and supplier review. The survey model resolves approximately 28 mm per source plan pixel. No equipment has been selected or certified. Check heat transfer, fin pack, fan curves at dirty-filter resistance, actual throw, reheat, condensation, structure, watertightness, isolation, leak shutoff and 25 dB(A) at the pillow before procurement. Test 70°F night and 75°F day with doors shut, screens down and radiant cooling unavailable.

- The existing hourly model retains every zone. The kitchenette reserves both peak air volumes. Water uses the maximum hourly sum, so the shower is counted once. Its local extract creates a make-up air obligation that requires an air-balance calculation. Thermal and Summer day markers show room demand.
- Both cabinets in a pair share the water duty equally. The modeled pack uses four parallel rows per section with six passes per row. Tube pressure uses the existing Darcy friction model, 9.52 × 0.7 mm copper and five return bends at trial K = 1.5 each. Header, valve and plant losses remain open. The grilles allow 60% nominal free area. Blade geometry and moving arrows illustrate the intended flow. A 2 m/s screen at the grille cannot establish quiet operation.
- **Distribution** ends at proposed local connections. Route lines are coordination envelopes. The study uses a 12 mm/m minimum slope on horizontal drain runs. Drops, waste inverts, fitting radii, accessible traps, insulation, simultaneous routing, supports, slab heating, fire separation and plant connections require field coordination. No new pump head is claimed.

## Reproduction

Run from the project directory with dependencies installed.

```sh
node scripts/check-house-climate.mjs
node scripts/check-house-services.mjs
node scripts/scan-house-services.mjs
node scripts/check-house-joinery.mjs
python scripts/export-house-joinery.py oak
```

The first three checks include the P01 baseline. The joinery check generates four fitted schedules and tests the geometry in each view. It checks upper boards and the wrapped shower crossover against modeled timber. It does not prove construction clearance. The optional Python export needs CadQuery. Choose `base`, `glass`, `oak` or `expanded`. Find the per-room STEP files and two CSVs in `tmp/services/<layout>-joinery/`. Coordinates are millimetres east, north and up. The route schedule contains points in installation order, with water and drain insulation included, round air ducts at clear size and the flat shower branch at wrapped size. The STEP solids show component envelopes. The shader’s dark recesses are omitted so the openings remain clear.
