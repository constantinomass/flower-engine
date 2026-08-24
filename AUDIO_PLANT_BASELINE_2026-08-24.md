# Audio Plant — Saved Baseline (2026-08-24)

This record identifies the authoritative green **Audio Plant** application. It is not the Mixing Console.

## Source identity

- Local source when captured: `/Users/mss/audio-plant`
- Live development URL when captured: `http://127.0.0.1:5174/`
- Active branch: `experiment/audio-genome`
- Captured HEAD: `8fe23bfce490cd2e80aa0df31446c8da2db79972`
- Stable baseline: `84bf7b706d1bab5e0229994eb61528eeb71a09ec`
- Stack: React 19, TypeScript, React Three Fiber, Three.js, Web Audio API, IndexedDB

## Commit history

1. `84bf7b7` — chore: establish Audio Plant main baseline
2. `72e4bcc` — feat: isolate lab and add semantic audio genome foundations
3. `3f81c9e` — perf: streamline renderer and lock sampler to audio clock
4. `8fe23bf` — docs: add ChatGPT Audio Plant Room reference

## Product/UI baseline

Audio Plant is a persistent generative audiovisual organism. Sound is nutrition: immediate sound drives transient motion, light, particles and bloom; accumulated listening drives slow metabolic, morphological and genetic adaptation. Silence causes dormancy, never death.

The captured interface contains:

- `AUDIO PLANT α` identity with green typography and a black habitat.
- Persistent **HYBRID** renderer and isolated **LAB ROOM** phenotype workspace.
- Dormant/listening lifecycle, growth action, organism age, organ count and plant zoom/rotation controls.
- Listening-age preview controls with return to the living plant.
- Feed, Memory, Biology, Motion, Set and Ableton panels.
- Local microphone/line input and user-selected audio files.
- IndexedDB persistence and an explicit local-only raw-audio boundary.
- Six-voice Synthplant sampler with per-voice playback rate, pan, delay, shared convolution reverb and granular effects.
- A 1–64-step sampler sequencer using an AudioContext clock (25 ms polling, 120 ms horizon) with exact sixteenth-note scheduling.

## Captured phenotype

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

## Verification and recovery

Normal verification:

```bash
npm install
npm run typecheck
npm run build
npm run dev -- --host 127.0.0.1 --port 5174
```

The companion `.bundle` is a complete Git repository backup with history. Restore it with:

```bash
git clone AudioPlant-2026-08-24.bundle audio-plant
cd audio-plant
git switch experiment/audio-genome
```

The companion `.zip` is the captured source tree at commit `8fe23bf` for quick inspection.
