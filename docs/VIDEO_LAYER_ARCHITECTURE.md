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

The signal path is explicit: `Source → Mix → Plant SET → Output`. Importing creates an isolated source module with `mixEnabled: false`. `ADD TO MIX`, `ALL → MIX`, `SOLO`, and `CLEAR MIX` determine the live composite. A separate `setEnabled` switch applies or removes that composite from the plant background, so experimenting in the LAB cannot silently change the visible SET. `setOpacity` controls the background presence without changing source levels.

The master `PLAY MIX` and `HOLD MIX` transport targets only current Mix modules (and only the selected module in Solo mode). Source-module transport remains independently controllable. Native `play`, `pause`, and `ended` events are reflected back into typed layer state so the Mix status describes actual decoder playback rather than an optimistic UI command.

`AUTO PREVIEW` controls only whether newly imported media starts automatically. Manual Play always waits for the first decoded frame and starts the native element even when auto-preview is disabled. Every moving decoded frame is redrawn into the mix bus; paused modules contribute their held frame.

Each source module hosts its existing native video/image element, so its media box runs at source cadence without creating a second decoder. Source Inspector, LAB Mix, and Plant SET monitors have distinct labels and responsibilities. The external Producer output remains a 60 FPS capture of the final Three canvas. The single mixed video surface follows the camera behind the plant, so orbiting or zooming cannot leave playback outside the view.

## Audio reactivity

Video does not analyse or mutate audio. The compositor reads the validated `ReactiveVisualState` already produced by the Audio Feature Engine. Per-module Audio Drive controls its contribution and restrained SET expansion. The Look Rack applies non-destructive Form, Signal, and Colour processors to the complete moving composite: flow, mirror, radial fold, pixel field, colour steps, signal lines, spectral split, contrast, saturation, and negative.

Imported files remain local. Raw video is neither persisted nor uploaded.

## Output routing

The LAB is the isolated visual-set workspace. Source Inspector previews the selected module, LAB Mix previews the moving composite before it affects Audio Plant, and Plant SET shows the final scene. The Producer output opens as a clean resizable window containing the final Audio Plant render. It can be moved to an HDMI-connected display or a USB capture-device display and switched to fullscreen. Browser security does not permit selecting physical display hardware directly, so routing to that display remains an operating-system action.

`MERGED LAYERS` and `SINGLE LAYER` select what reaches both the final scene and Program output. The admin source monitors remain separate so an operator can inspect material before taking it to the final composition.

GIFs share the same visibility, blend, opacity, audio-reactivity, shader-process and output-routing controls as video. Play/stop freezes GPU and preview refresh; GIF frame rate itself remains the timing encoded in the file.

## Plant mini-screens

Mini-screens are an optional transient phenotype overlay, disabled by default. Between one and eight wing tips can display one designated video layer, a local still image, an audio signal trace, or compact plant-state data. They do not mutate the genome or remove the particle flowers. All active mini-screens share one instanced mesh/material batch, and video screens reuse the selected layer's existing `HTMLVideoElement` decoder.
