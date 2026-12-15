# Reitweg 25 | Concealed cooling coordination P01

The viewer now opens on [Fitted cooling P02](fitted-cooling.md). The figures and routes below describe the original comparison layout only.

## How to read the study

Open **More → Cooling → Compare → Installation → Original pipe study**. Choose a room and switch between the installed face, the front coil section, air paths and the space needed to withdraw the filters. Under **Distribution**, follow the branch, the complete circuit or all insulated lines. **Details** gives dimensions, coil and valve duties and every upstream section. Thermal and summer layers still show the net room demand. They do not represent a capacity test.

This is a proposed custom hydronic design for engineering review. No manufacturer has selected the equipment. Dimensions come from the registered digital house, with no measured services survey. Hold fabrication, purchasing, drilling, wet-area and structural decisions pending site verification by the TGA engineer and relevant trades. The numbers below describe the closed, shaded reference study at 70°F by night and 75°F by day.

| Layout | Groups | Net room peak | Gross coil peak | Simultaneous flow | Index estimate |
|---|---:|---:|---:|---:|---:|
| Existing | 21 | 16.8 kW | 19.0 kW | 3.27 m³/h | 60.2 kPa |
| Oak Corner | 22 | 18.9 kW | 21.4 kW | 3.67 m³/h | 59.7 kPa |

The index is the largest sum of section design losses, a trial wet coil and a valve allowance. Section maxima may occur at different hours. The wellness room sets both of these indices. Add the actual heat exchanger, strainer, terminal fittings, balancers and other plant losses before selecting a pump. A change in sizes can reduce the index even if total flow increases. The original budgets and seasonal energy estimates need repricing and recalculation for the new scope.

## Decision points

1. **Survey the constraints first.** Register a point cloud to the stairs, exterior corners and chimney. Locate slabs, buried services, beams, concealed wall heating, doors, electrical zones, plant unions and waste inverts. Capture cut sections through the stair, both bathrooms, north kitchen opening and garage. The original 12 m / 434 px registration represents about 28 mm per source pixel. The basement and upper drawings use offsets of −20 and −52 pixels. The CAD precision serves alignment only. Some trial gaps are smaller than a source pixel.
2. **Prove drainage before ordering joinery.** The main collectors approach Z −490 mm, about 1.78 m clear above a −2.30 m floor before hangers. Final tails are lower. Keep them out of circulation, prove a higher local connection, or split collection into monitored lifts. Confirm pan static pressure, traps, vents, cleaning, air gaps, safe overflow and leak shutdown. Hobby and laundry have low outlets only. The former needs minimum leaving air near 7.3°C with 6°C water and substantial reheat. Test an independent drying stage if that approach cannot be delivered. Avoid pumps in sleeping spaces.
3. **Protect the architecture.** For Oak Corner, recess the dining riser into a rebuilt bench back. Pass the entry drain behind the shoe bench and storage ends. The glass alternative also intersects kitchen cabinetry. Align the winter garden drop to the side of the new inner post with an oak return. Do not drill the post or lintel. Confirm support and headroom beneath overhead units and soffits. Recheck the guest shower cabinet against the sloping lining, vanity and opening panels. Review the west drop at the kitchen cabinet end and the offset above the wellness partition. Check the pocket doors, rail tracks, load paths, removable boxing ends, fire breaks and service access with a carpenter.
4. **Mock up the west bedroom.** Test a 970 × 690 × 380 mm bay, 236 m³/h overnight, three fan positions and two parallel water circuits. Test the whole assembly in the room, with dirty filters, vibration isolation and control modulation. The limit of 25 dB(A) at the pillow needs measured octave data at the night operating point. Check short-circuiting, drafts at the bed, carry-over, tray fall and filter extraction. Repeat for the 2.50 m winter garden header at about 1,178 m³/h. Do not extrapolate one acoustic test to every room.
5. **Resolve the shared systems.** The two-pipe network starts at proposed indoor cooling unions, with a 53.6 m supply route to the guest junction including the buried diversion. Confirm watertight pre-insulated carriers, expansion, foundation crossings, frost and trench depth. The ground source and ground plus radiant concepts share full air capacity during dew-point lockout. No credit for unverified wall loops. Boreholes, exchanger, heated surfaces, existing boiler, domestic hot water, pool and ventilation are separate design scopes. Some support rooms share thermal zones. Confirm transfer paths and loads with interior doors shut. Verify winter reserve and groundwater permissions before making a gas decision.

## Calculation and detailing

- The hourly room balance uses the assumptions in climate.md. Seven hot days follow a seven-day warm-up. The outdoor profile spans 22–36°C with an 18°C dew point. Air mass flow is the larger of sensible demand at a 9 K drop and moisture removal at 2 g/kg. Use air density 1.12 kg/m³, specific heat 1,006 J/(kg K), latent heat 2.45 MJ/kg and 94 kPa site pressure.
- Solve the humidity ratio needed to maintain 55% RH. Invert the saturation relationship at an assumed 95% RH leaving condition. Account for draw-through fan heat at 0.15 W per m³/h. Use the colder of the moisture and sensible limits. Where the coil must overcool, include neutral trim heat. Where sensible duty dries beyond target, carry the additional condensate in the screen. The room simulation retains its original moisture balance, so this is a sizing envelope. Actual wet performance depends on bypass factor, fins, air distribution, valve turndown and water temperature.
- Lay out one 170 mm pitch fan bay per started 105 m³/h. Each has a 130 mm throat. Test at a trial 120 Pa total made up of 30 filter, 55 wet coil, 20 grilles and turns and 15 reserve. These are pressure allowances. Require certified fan curves, dirty-filter performance, coil selection and sound data. Return free area is face length × 0.30 m × 55%, supply is length × 0.15 m × 60%. Filter sections are at most 510 mm wide. The air arrows show direction only.
- Four rows of ten copper passes on 25.4 × 22 mm centers. Try 9.52, 12.7 and 15.88 mm OD with 0.70 mm wall and one, two or four parallel circuits. Select the smallest tube meeting 25 kPa and 1.1 m/s at peak. Each 180° return carries a trial K of 1.5 plus arc length. Final header, fin pack, distributor, valves, flexible tails, insulation, pan slope and drain socket, fan mounts, actuators, seals, trim, controls and electrical details require supplier design. Rotor and cut parts describe coordination geometry. The STEP file contains overlapping mating parts and idealized bend axes. It is unsuitable for machining or fabrication.
- Water demand in L/h equals gross W divided by 1.163 and a 5 K rise at 6/11°C. Size each shared leg for peak simultaneous downstream flow, using smooth drawn copper trial dimensions. Velocity ≤1.2 m/s and straight loss ≤200 Pa/m. Darcy–Weisbach with density 999.8 kg/m³, dynamic viscosity 0.00135 Pa·s, roughness 1.5 µm, 64/Re below 2,300 and Swamee–Jain otherwise. Verify transitional flow. Trial local resistance is 0.9 per elbow plus section entries and branches in Sections.csv. Valve Kv is design m³/h divided by the square root of 0.20 bar. Check valve authority with actual part losses.
- Chilled service wrap is 19 mm radial through Ø22 and 25 mm above. Drains are Ø32/28 and Ø40/36 with 9 mm wrap. Laterals aim for 12 mm/m, checked at 10 mm/m minimum. Confirm actual vapour protection at supports and joints, allowable spans, fittings, access, local discharge rules and trap depth. No vent or waste tie-in is presumed.

## Model checks and exchange files

The checker compares oriented cabinet bodies and 750 mm front service zones against static architectural and furniture bounds. It tests modeled pitched linings, roof framing, chases, insulated service sweeps and pipe-to-pipe clearances with a 5 mm screen away from shared ends. Covers use a 15 mm skin. Field-cut entries, closures and jogs at the top require detailing. The scan skips hidden services, instanced decorations, vehicles, some small parts, ceilings, door sweeps and roof openings. Overlap tests are approximate. Crossing centers include individual pipes through reference floor planes and modeled walls. They are neither grouped openings nor structural approvals. Review.csv lists affected objects by model center. Changes to shading, temperatures, leakage or layouts beyond the four cases require a new coordination run.

In the exchange package, **oak** and **base** contain room books and STEP assemblies. **glass** and **expanded** are alternate checks. All four have layered DXF context, 3D pipe centerlines, section parameters, CAD vertices, crossing records, enclosures, room and hourly flow schedules and local part lists. The DXF is an abstracted registration drawing. Use the same origin for the STEP assembly. CAD millimetres are viewer world metres multiplied by 1,000 with axes X, −Z, Y. The datum for each unit is below its valve bay. Angle is counterclockwise from X. Parts use local millimetres in the order across, up, forward. S and R axes are listed from plant to terminal. Return water flows in reverse. D axes start at pans.

## Reproduce

Run in the project with the JavaScript dependencies installed. Only the offline exchange and drawing commands need Python. Tested with CadQuery 2.7, ezdxf 1.4, ReportLab 4.4 and the Open Sans and Liberation Serif TrueType fonts under /usr/share/fonts/truetype. Generated assets stay outside the shipped application.

```sh
node scripts/check-house-climate.mjs
node scripts/check-house-services.mjs
node scripts/scan-house-services.mjs
python -B scripts/export-house-services.py tmp/services/exchange
python -B scripts/draw-house-services.py tmp/services/exchange
```
