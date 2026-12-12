# Inspection overlay

The existing inspection checklist covers a different visit. It filters photographs but has no 3D coordinates. Keep it separate. The [drone guide](../../2026-09-drone-guide/web/src/main.ts) already projects labels using the active camera. Reuse that approach with the house viewer's render loop.

* [Three.js CSS2DRenderer](https://github.com/mrdoob/three.js/blob/dev/examples/jsm/renderers/CSS2DRenderer.js) positions DOM elements. An extra scene traversal is unnecessary for a handful of points.
* [Drei Html](https://github.com/pmndrs/drei/blob/master/src/web/Html.tsx) anchors React content but depends on React Three Fiber.
* [model-viewer hotspots](https://github.com/google/model-viewer/blob/master/packages/model-viewer/src/features/annotation.ts) bind points to a separate model viewer without this house's cutaways or camera rig.

Use the existing viewer, native filters and a photo dialog. Keep report handling independent of the renderer.
