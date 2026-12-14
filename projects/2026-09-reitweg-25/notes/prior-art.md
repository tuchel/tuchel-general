# Inspection overlay

The existing inspection checklist covers a different visit. It filters photographs but has no 3D coordinates. Keep it separate. The [drone guide](../../2026-09-drone-guide/web/src/main.ts) already projects labels using the active camera. Reuse that approach with the house viewer's render loop.

* [Three.js CSS2DRenderer](https://github.com/mrdoob/three.js/blob/dev/examples/jsm/renderers/CSS2DRenderer.js) positions DOM elements. An extra scene traversal is unnecessary for a handful of points.
* [Drei Html](https://github.com/pmndrs/drei/blob/master/src/web/Html.tsx) anchors React content but depends on React Three Fiber.
* [model-viewer hotspots](https://github.com/google/model-viewer/blob/master/packages/model-viewer/src/features/annotation.ts) bind points to a separate model viewer without this house's cutaways or camera rig.

Use the existing viewer, native filters and a photo dialog. Keep report handling independent of the renderer.

# Seasons and live conditions

- [The whale map](../../2026-07-san-juan-whale-map/web/src/lib/live.ts) already reads public environmental data. Use a fixed location with opt-in refresh and explicit failure states here.
- [Open-Meteo](https://open-meteo.com/en/docs) provides current modeled conditions including snow depth. Credit the source in the panel. Depth and cloud cover need conversion to visual parameters.
- [D3-Celestial](https://github.com/ofrohn/d3-celestial) supplies bright star positions and constellation linework. Use its data with the existing 3D camera.
- [Astronomy Engine](https://github.com/cosinekitty/astronomy) computes sky rotation and topocentric planet positions. Load at night and keep the house's existing solar, lunar and lighting models.

# Cooling and heat conversion

The job is to compare whole-house comfort schedules and concealed services at actual room locations inside the renovation viewer.

- [Solar feasibility](../scripts/calculate-solar.py) uses hourly weather but infers heating from advances in the archived case. Reuse the location and tariff assumptions, calculate zone loads independently.
- [Inspection](../components/studio/model/inspection-overlay.tsx) projects points into this house. Reuse its live camera and restoration behavior, add temporary geometry for the mechanical systems.
- [EnergyPlus](https://github.com/NatLabRockies/EnergyPlus/blob/develop/doc/engineering-reference/src/integrated-solution-manager/basis-for-the-zone-and-air-system-integration.tex) solves coupled zone balances. Use the heat balance principle. A detailed model requires construction layers, leakage and site data that are still missing.
- [Buildings RC](https://github.com/lbl-srg/modelica-buildings/blob/master/Buildings/ThermalZones/ReducedOrder/RC/OneElement.mo) models orientation and storage but requires Modelica. Adopt a smaller lumped model for interactive changes in the browser.
- [OpenStudio](https://github.com/NREL/OpenStudio) authors energy models. It has no bindings to this viewer’s furnishings, cutaways or renovation options. Keep the bespoke integration and provide reproducible screening calculations for review before detailed engineering.
