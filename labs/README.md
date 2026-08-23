# Audio Plant Labs

Disposable experiments live here. Production code must not import from `labs/`.

Each experiment records its hypothesis, source references, extracted architectural principle, local implementation notes, measurements, and a keep/modify/revert decision. External repositories belong in the ignored `vendor/` folder inside the relevant lab; their visual design and application stack are never copied.

Workflow:

1. Create an `experiment/*` branch.
2. Read the source repository README, demo and relevant implementation.
3. Record the concept and algorithm—not its appearance.
4. Reimplement the smallest typed mechanism against Audio Plant boundaries.
5. Profile and test it in LAB ROOM.
6. Keep, modify or revert before merging into `main`.

Current branch: `experiment/audio-genome`.
