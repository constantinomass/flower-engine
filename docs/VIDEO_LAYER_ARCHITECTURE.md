# Video layer architecture

Video is a transient visual input, not plant nutrition and not permanent morphology. It follows the same separation principles as the audio path:

```text
Video/GIF drop / file picker
        ↓
VideoLayerEngine
native decoding · transport · loop · phase sync
        ↓
typed VideoEngineSnapshot
        ↓
VideoMixBus
live 30 Hz module blend · one shared 960×540 canvas
        ↓
VideoLayerCompositor
one CanvasTexture · shader processes
        ↓
Three.js scene behind the organism
        ↓
VideoOutputRouter
admin preview · clean producer window
```

## Performance contract

- Native `HTMLVideoElement` performs hardware-supported browser decoding.
- Animated GIF layers use the browser image decoder and a single refreshable GPU texture, not a video decoder.
- A maximum of four layers bounds decoder and GPU texture pressure.
- Video frame time never enters React state.
- All routed native decoders feed one bounded 960×540 mix surface at 30 Hz.
- The LAB mix monitor and plant background share that surface; no decoder is duplicated.
- Audio-reactive uniforms are mutated inside `useFrame`, outside reconciliation.
- Phase drift is checked at 500 ms, not per render frame.
- Paused or hidden layers remain user-controlled; only visible layers create render surfaces.
- Object URLs and GPU materials/textures are explicitly released.
- Source thumbnails and the admin Program monitor reuse existing decoded media and refresh at 10 FPS.
- Producer output is created only on request with `canvas.captureStream(60)`; it does not create a second Three.js renderer.

## Synchronization and composition

Synchronized mode aligns playing layers to the first playing layer using duration-wrapped media time. Free mode leaves each transport independent. `MERGED LAYERS` renders every visible layer using its selected GPU blend mode. `SINGLE LAYER` renders only the selected layer without deleting the others.

The LAB layer stack follows image-editor ordering: the visually highest layer appears at the top of the list, arrow controls change stacking order, and an eye control changes visibility without stopping or deleting media. Supported GPU blend modes are Normal, Multiply, Screen, Linear Dodge/Add, Subtract, Darken, Lighten, and Exclusion.

Output routing is explicit. Every layer owns an `outputEnabled` send independent of source selection and transport. `SEND ACTIVE → MAIN + PRODUCER`, `SEND VISIBLE → MAIN + PRODUCER`, and `CLEAR MAIN + PRODUCER` provide fast switching; the per-layer `SEND/OUT` button provides individual routing. The live Mix monitor consumes the shared mix canvas. The plant background, embedded Main preview, and external Producer window then consume the same final Three.js canvas, so a routed layer reaches every output without duplicate decoding.

The master `PLAY MAIN MIX` and `PAUSE MAIN MIX` transport targets only the currently routed mix layers (and only the active layer in Single mode). Source-module transport remains independently controllable. Native `play`, `pause`, and `ended` events are reflected back into typed layer state so the Mix and Producer status indicators describe actual decoder playback rather than an optimistic UI command.

`AUTO PREVIEW` controls only whether newly imported media starts automatically. Manual Play always waits for the first decoded frame and starts the native element even when auto-preview is disabled. Every moving decoded frame is redrawn into the mix bus; paused modules contribute their held frame.

Each layer row hosts its existing native video/image element, so its media box runs at source cadence without creating a second decoder. The selected-source and admin Program monitors mirror at 24 and 20 FPS respectively; the external producer output remains a 60 FPS capture of the final Three canvas. Video surfaces are camera-following background planes, so orbiting or zooming the plant cannot leave Program playback outside the camera view.

## Audio reactivity

Video does not analyse or mutate audio. The compositor reads the validated `ReactiveVisualState` already produced by the Audio Feature Engine. Per-layer reactivity controls opacity and restrained surface expansion; shader processes use the same energy and pulse values for distortion and chromatic movement.

Imported files remain local. Raw video is neither persisted nor uploaded.

## Output routing

The LAB is the admin pre/mix console. It shows a small preview for every source, a larger active-source monitor, and a preview of the final Program canvas. The producer output opens as a clean resizable window containing only the final Audio Plant render. It can be moved to an HDMI-connected display or a USB capture-device display and switched to fullscreen. Browser security does not permit selecting physical display hardware directly, so routing to that display remains an operating-system action.

`MERGED LAYERS` and `SINGLE LAYER` select what reaches both the final scene and Program output. The admin source monitors remain separate so an operator can inspect material before taking it to the final composition.

GIFs share the same visibility, blend, opacity, audio-reactivity, shader-process and output-routing controls as video. Play/stop freezes GPU and preview refresh; GIF frame rate itself remains the timing encoded in the file.

## Plant mini-screens

Mini-screens are an optional transient phenotype overlay, disabled by default. Between one and eight wing tips can display one designated video layer, a local still image, an audio signal trace, or compact plant-state data. They do not mutate the genome or remove the particle flowers. All active mini-screens share one instanced mesh/material batch, and video screens reuse the selected layer's existing `HTMLVideoElement` decoder.
