# Assets and local models

## Plant surface reference

The organism remains procedurally generated. Two 1K maps from Poly Haven's `forest_leaves_02` material are used only as microscopic roughness reference inside the tissue shader:

- `public/assets/polyhaven/forest_leaves_02_rough_1k.jpg`
- `public/assets/polyhaven/forest_leaves_02_nor_gl_1k.jpg`

Poly Haven assets are CC0. Source: https://polyhaven.com/a/forest_leaves_02

No downloaded whole-plant mesh is used because a fixed model would break Audio Plant's topology, growth provenance, and deterministic genealogy.

## Pose model

Kinetic pollination uses MediaPipe Pose Landmarker Lite and the MediaPipe Vision WASM module, served locally from `public/models/`. Camera frames are processed in-browser and are not persisted or uploaded. Only a bounded movement score and accepted bloom event enter plant state.

The normal application and pose runtime are separate lazy-loaded bundles. The motion model is fetched only when the owner enables the camera monitor.

## Procedural vegetation reference

The retained files under `vendor/seedthree-reference/` come from the MIT-licensed SeedThree project by SkyeShark. They were reviewed for per-organ wind weighting and broadleaf translucency architecture. See `docs/MONSTERA_MODEL.md` for the exact commit and how those ideas informed MassTera.
