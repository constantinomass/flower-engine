# Audio Plant

Audio Plant is a local-first generative audiovisual organism. Sound is treated as nutrition: it causes immediate reactive motion while accumulated listening causes separate, persistent morphological change.

## Run

```bash
npm install
npm run dev
```

Open the local URL, choose **Feed**, and allow a microphone or choose an audio file. The first sound wakes the dormant seed. **Lab** exposes developer diagnostics and accelerated ageing profiles.

## First vertical slice

- microphone and local-file `AudioSource` implementations;
- 45 Hz FFT/time-domain analysis for energy, five spectral bands, centroid, flatness and transient probability;
- renderer-only mutable reactive state, smoothed at feature-specific rates;
- serialisable `PlantMind`, genome, phenotype, metabolism, memories, sessions and provenance;
- deterministic seeded growth proposals and permanent graph topology;
- procedural shader-rendered organs and audio-reactive spore field;
- local IndexedDB persistence and explicit raw-audio privacy boundary;
- accelerated ambient/noise history simulation in the developer Lab.
- reversible listening-hour growth previews, harmonic tone colour and live music categorisation;
- optional local pose-based dance detection that can cause cooldown-limited kinetic blooms.

## Current browser boundaries

The web prototype supports microphone/line input selected by the browser and user-selected files. System-wide capture is intentionally not impersonated: the `AudioSource` contract can accept a native desktop implementation later. Audio files are decoded/played by the browser and raw samples are not stored or uploaded by default.

Live Listening includes a local frame signature, filename identity fallback, aesthetic category and BPM estimate. Confirmed artist/title recognition requires a licensed music catalogue. Set `VITE_TRACK_RECOGNITION_ENDPOINT` to a private HTTPS proxy, or configure it from **Feed → Live Listening → Catalog**. The proxy receives multipart `file` and `signature` fields and may return `{ artist, title, album?, genre?, release_date?, confidence? }` or an AudD-compatible `{ result: ... }` response. Catalogue lookup remains off until the user explicitly enables it; provider credentials belong on the proxy, never in the browser bundle.

## Commands

- `npm run dev` — development server
- `npm run typecheck` — strict TypeScript validation
- `npm run build` — production build

See [Architecture](docs/ARCHITECTURE.md) for module boundaries and phase decisions.
Third-party CC0 assets and locally served vision models are documented in [Assets and models](docs/ASSETS_AND_MODELS.md).
