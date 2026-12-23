# People, second stage

Rebuilds the two figures' faces, hair and clothes and gives them captured movement. The first stage
(`../build-sims-people.py`) makes the bodies and the garments; its two files are the input here (they are
`public/assets/models/sims-*.glb` as of commit 228628e).

Setup: Blender as a Python module (`pip install bpy==4.5.*`) with the MPFB extension, `npm i @gltf-transform/core
@gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp`, and a checkout of the animations of
https://github.com/microsoft/Microsoft-Rocketbox with `ROCKETBOX` set to it.

In a work folder holding these Python files, `in/him.glb`, `in/her.glb`, an empty `out/`, and `gt/` with the two `.mjs`
files:

    (cd gt && node plain.mjs)                       # decompress the input for Blender
    python run.py retarget.py him                   # captured movement fitted to the figure: out/motion-him.*
    VC=1 python run.py build.py him                 # body, clothes, hair, movement: out/him-raw.glb
    (cd gt && node opt.mjs him ../out)              # compressed: out/sims-him.glb, to public/assets/models

and the same for `her`. `run.py` ends the process itself, because Blender's module can hang on exit.

- `retarget.py`: bones matched through their anatomical frames, the ankles then brought to the captured points. Turns and
  the travel of the hips are taken out of the clips and stored in the scene's extras, where `lib/house-model/sims.ts` reads them.
- `parts.py`: shared pieces (skin map, hair strands, garment fitting); it runs `skin.py`, then `him.py` or `her.py`,
  then `finish.py` (hidden skin removed, shade baked to vertex colors, parts joined by material).
- `her.py`: her skirt hangs on 12 chains of 3 joints, moved by `lib/house-model/sims-body.ts`.
