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
