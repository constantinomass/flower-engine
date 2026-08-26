# Rare-element foundation

The former procedural root mesh is replaced by a deterministic geological foundation. It uses a 23k-triangle photogrammetry mesh with 1K PBR maps from Poly Haven's CC0 **Rock 09** asset, shared through three instanced draw calls. A small binary geometry reader consumes the known glTF buffer layout without shipping a general-purpose glTF loader. This keeps scanned surface detail while avoiding repeated geometry, texture memory, and loader bundle weight.

- Refractive-index midpoint drives the physical material IOR.
- Mohs hardness influences surface roughness.
- Specific gravity influences optical thickness.
- Gem identity applies only restrained mineral tint and optical response, preserving the scanned stone surface instead of returning to geometric crystal primitives.
- Permanent placement uses the plant's seeded morphology path; live audio adds only restrained pulse and rotation.

Current reference specimens are alexandrite, emerald, and benitoite. The source links are stored alongside each data record in `src/data/gems.ts` and displayed in SET controls.

Mesh provenance and its CC0 license are stored with the asset at `public/assets/polyhaven/rock_09/LICENSE.txt`.
