# AUDIO PLANT ROOM — Active Reference

Use this document as the initial context for a green ChatGPT Project named **Audio Plant Room**.

## Active application

- Local repository: `/Users/mss/audio-plant`
- Live development preview: `http://127.0.0.1:5174/`
- Stack: React 19, TypeScript, React Three Fiber, Three.js, Web Audio API and IndexedDB
- Stable branch: `main` at `84bf7b7`
- Active experiment: `experiment/audio-genome` at `3f81c9e`
- Run: `cd /Users/mss/audio-plant && npm run dev -- --host 127.0.0.1`
- Verify: `npm run typecheck && npm run build`

## Product definition

Audio Plant is a persistent generative audiovisual organism. Music is nutrition—not displayed content. Immediate sound creates transient movement, light and particle reactions. Accumulated listening creates slow metabolic, morphological and genetic adaptation. Silence causes dormancy, never punishment or death.

Two timescales must remain separate:

- Fast: milliseconds to seconds; vibration, pulse, membrane motion, particles, luminosity and bloom response.
- Slow: minutes to months; topology, growth, pigmentation, mutations, maturity, memory and persistent phenotype.

## Six-system architecture

```text
Audio input → Audio perception → Plant brain
                                  ├─ Morphology
                                  ├─ Materials
                                  └─ Behaviour
                                         ↓
                                  Three.js / GPU
```

Rules:

1. Rendering never reads raw audio nodes.
2. DSP never mutates geometry.
3. Free-text AI never controls visuals directly.
4. Permanent morphology is serialisable and uses seeded randomness.
5. High-frequency animation stays outside React reconciliation.
6. Raw audio remains local unless the owner explicitly opts in.

## Active feature engine

`src/audio/features/AudioFeatureEngine.ts` outputs smoothed values from 0–1:

- `bassEnergy`
- `lowMidEnergy`
- `midEnergy`
- `highMidEnergy`
- `trebleEnergy`
- `spectralFlux`
- `transientStrength`
- `overallEnergy`

It implements logarithmic FFT mapping, microphone noise-floor calibration, perceptual response curves and asymmetric attack/release smoothing.

## LAB safety

LAB ROOM is an isolated phenotype workspace over the persistent renderer. LAB history, casual phenotypes and saved presets do not alter the living Hybrid. Only **APPLY LAB → HYBRID** promotes the current LAB configuration. `LOAD HYBRID`, undo and redo support safe iteration.

Disposable research belongs in:

```text
labs/audio-analysis
labs/shader-lab
labs/growth-lab
labs/particle-lab
labs/morphology-lab
labs/mutation-lab
```

Do not import production code from `/labs`. Extract concepts and algorithms, reimplement the smallest mechanism behind typed boundaries, profile it, then keep, modify or revert it on an `experiment/*` branch.

## Current default phenotype

```json
{
  "appearance": {
    "hueShift": 0,
    "saturation": 1,
    "lineDensity": 20,
    "lineOpacity": 0.68,
    "membraneOpacity": 0.36,
    "branchSpread": 1,
    "spineThickness": 1,
    "flowerScale": 1,
    "lightResponse": 1,
    "wingCount": 1,
    "tierDensity": 1,
    "lengthVariance": 0.45,
    "curvature": 1,
    "asymmetry": 0.12,
    "wingWidth": 1,
    "surfaceRoughness": 0.3,
    "iridescence": 0.48,
    "transmission": 0.18,
    "coreScale": 1,
    "corePulse": 1,
    "rootCount": 7,
    "rootSpread": 1,
    "rootThickness": 1,
    "cageScale": 1,
    "cageOpacity": 0.075,
    "budElongation": 1
  },
  "visual": {
    "motion": 1.65,
    "reactivity": 1.55,
    "glow": 1.3,
    "particles": 1.25,
    "wind": 1.15,
    "flowerParticles": 1.4,
    "particleSize": 1,
    "spectrumSpread": 1.2,
    "electricShock": 0.9
  },
  "environment": {
    "scenario": "black",
    "lighting": { "preset": "dramatic", "key": 4.2, "fill": 0.28, "rim": 3.4 }
  }
}
```

## Synthplant

Synthplant is a six-voice local sampler with separately imported files, per-voice playback rate, pan, delay, shared convolution reverb and granular effects. Its 1–64-step sequencer uses an AudioContext look-ahead clock: 25 ms scheduler polling with a 120 ms horizon. Sample attacks are scheduled on exact sixteenth-note boundaries. Each lane is monophonic, master output is limited, and delay timing follows effective BPM.

## Biological model

- State machine: idle, listening, excited, stressed, growing, flowering and dormant.
- MICRO clock: vibration, shimmer, membrane and particle impulses.
- MESO clock: breathing, opening, rotation, tension and posture.
- MACRO clock: growth nodes, pigmentation and structural adaptation.
- LIFETIME clock: maturity, memories, mutations and permanent phenotype.

Audio now may animate phenotype immediately, but it must modify genome or permanent morphology only through accumulated exposure and discrete deterministic growth events.

## Instructions for ChatGPT Work

Act as principal software architect, creative technologist, DSP engineer and generative artist for Audio Plant.

Before changing code:

1. Open `/Users/mss/audio-plant` and inspect the active Git branch and working tree.
2. Preserve `main`; experiments belong on `experiment/*` branches.
3. Read `docs/ARCHITECTURE.md`, `docs/EXPERIMENTAL_ARCHITECTURE.md` and the relevant `/labs` README.
4. Keep audio, perception, brain, morphology, materials and behaviour modular.
5. Measure performance and preserve a seamless 60 FPS target.
6. Never replace the existing stack or visual language with copied third-party design.
7. Run typecheck and production build before committing.

When studying an external repository: record its source and license, extract only the architectural principle or algorithm, reimplement the minimum mechanism cleanly inside Audio Plant, test it in LAB ROOM, and keep/modify/revert based on evidence.
