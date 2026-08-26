# Video layer architecture

Video is a transient visual input, not plant nutrition and not permanent morphology. It follows the same separation principles as the audio path:

```text
File drop / file picker
        ↓
VideoLayerEngine
native decoding · transport · loop · phase sync
        ↓
typed VideoEngineSnapshot
        ↓
VideoLayerCompositor
VideoTexture · shader processes · blend
        ↓
Three.js scene behind the organism
```

## Performance contract

- Native `HTMLVideoElement` performs hardware-supported browser decoding.
- A maximum of four layers bounds decoder and GPU texture pressure.
- Video frame time never enters React state.
- Three `VideoTexture` parameters are updated by the browser/Three.js path.
- Audio-reactive uniforms are mutated inside `useFrame`, outside reconciliation.
- Phase drift is checked at 500 ms, not per render frame.
- Paused or hidden layers remain user-controlled; only visible layers create render surfaces.
- Object URLs and GPU materials/textures are explicitly released.

## Synchronization and composition

Synchronized mode aligns playing layers to the first playing layer using duration-wrapped media time. Free mode leaves each transport independent. `MERGED LAYERS` renders every visible layer using Normal, Screen, or Add blending. `SINGLE LAYER` renders only the selected layer without deleting the others.

## Audio reactivity

Video does not analyse or mutate audio. The compositor reads the validated `ReactiveVisualState` already produced by the Audio Feature Engine. Per-layer reactivity controls opacity and restrained surface expansion; shader processes use the same energy and pulse values for distortion and chromatic movement.

Imported files remain local. Raw video is neither persisted nor uploaded.
