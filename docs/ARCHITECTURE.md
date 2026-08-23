# Architecture

## Causal pipeline

```text
AudioSource → AudioEngine → AudioFeatureEngine → typed events → perception
                                      ├→ mutable ReactiveVisualState → renderer (fast time)
                                      └→ PlantMind/metabolism → growth proposals → morphology (slow time)
                                                                       └→ IndexedDB
```

Fast and slow time never share control logic. `ReactiveVisualState` is ephemeral, mutable, and read inside the R3F render loop without React reconciliation. `PlantMind` is serialisable and published to React only at instrumentation frequency. DSP cannot mutate geometry; rendering cannot see raw audio nodes.

## Module boundaries

1. `audio/` owns browser sources, context lifecycle, microphone calibration, logarithmic FFT mapping and deterministic semantic signal measurements.
2. `perception/` converts observations to validated, bounded aesthetic axes. The heuristic provider is replaceable.
3. `plant/` owns genome, phenotype, metabolism, memories, growth proposals, deterministic acceptance, and simulation.
4. `rendering/` consumes only phenotype, metrics, and reactive values. Custom GLSL mixes inputs nonlinearly.
5. `storage/` owns the persistence boundary. Today it is IndexedDB; the repository API can be backed by SQLite or a remote database later.
6. `app/` orchestrates typed events and session lifecycle without moving subsystem policy into React.

## Decisions

### Permanent morphology is a graph

Every organ is a serialisable `GrowthNode` with an optional `GrowthProvenance`. Rendering derives meshes from this graph; no fixed plant asset is authoritative.

### Randomness is replayable

The genome owns a persistent seed and the mind owns a random cursor. Growth derives random streams from both plus proposal type. The same stored state and observation order produce the same morphology.

### Local-first privacy

Raw audio remains in Web Audio nodes and is neither persisted nor uploaded. The database contains plant state, aggregate sessions, and later can contain embeddings/features under separate repositories. Complete memory deletion is exposed through `PlantRepository.clear()` and will become a public settings action after the first-birth UX is stable.

### Performance frequencies

- browser analyser sampling: 45 Hz;
- Synthplant clock: Web Audio look-ahead scheduler, 25 ms poll / 120 ms scheduled horizon;
- renderer reaction: display refresh via `useFrame`;
- React/instrumentation snapshots: ≤ 1.34 Hz;
- growth evaluation: gated by both metabolic threshold and time;
- persistence: event-driven after growth/session boundaries.

`AudioFeatureEngine` produces bounded semantic bands, spectral flux, transient strength and overall energy. It contains no renderer or biology policy, so the same engine can move behind an AudioWorklet/WASM boundary without changing consumers. Rich rhythmic, harmonic and embedding work remains a later provider behind this typed boundary.

## Next production increments

1. AudioWorklet ring buffer and feature worker, including onset/BPM/contrast/MFCC.
2. Growth animation state and selectable genealogy organs.
3. `.apseed` schema validation, import/export, and feature summarisation.
4. IndexedDB schema migration into separate session, observation, seed, memory and daily-metric repositories.
5. Swappable local embedding provider and private taste-space clustering.
