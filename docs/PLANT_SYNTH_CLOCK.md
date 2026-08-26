# Plant Synth clock contract

The Plant Synth Engine is a composite audio source. It mixes the step sampler and drone bank into one Web Audio output so both engines can feed the Audio Plant analysis path while sounding simultaneously.

## Synchronized mode

Before playback, both engines decode their assigned audio. The composite source then arms both engines against the same future `AudioContext.currentTime` boundary. The sampler grid and drone playback therefore begin from a shared phase origin instead of starting after separate asynchronous decode operations.

## Free-running mode

The shared start boundary is omitted. Either engine can be started, stopped, or previewed independently from its own controls. The composite PLAY BOTH control still starts all loaded engines, but it does not impose phase lock.

The synchronization mode is explicit UI state and does not alter stored samples, sequencing, effects, or permanent plant biology.

## RADAR MIC tempo authority

RADAR MIC analyses microphone amplitude onsets locally and exposes BPM, confidence, beat period, and the latest pulse timestamp. Detection is observational until `SYNC MIC → ENGINE` is enabled. A lock then becomes the shared tempo authority for both engines:

- the step sampler schedules its sixteenth-note grid from the detected BPM;
- the drone bank receives the same BPM for tempo-derived delay timing;
- `ALIGN PHASE NOW` restarts their phase origins on the same future audio-clock boundary;
- a manual latency offset from -250 to +1000 ms is applied to that boundary.

The mic is analysis-only and is never routed to the speakers, avoiding acoustic feedback. Manual BPM control releases RADAR sync. Ableton MIDI Clock and RADAR MIC are mutually exclusive tempo authorities.

## Composite mix

The STEP/DRONE fader is an equal-power crossfade inside the composite Plant Synth source. It uses separate gain nodes before the shared output/analyser and does not restart either engine. When only one engine is loaded, it remains at unity gain regardless of fader position.

## Additive drone launch

Starting the drone bank from its own transport while the step sampler is already running uses `AudioEngine.addLayer()`. The existing sampler source, scheduler position, analyser, and listening session remain alive. The drone output joins the same analyser and speaker graph, so both engines are audible and their combined signal drives the plant. Stopping that drone layer removes only the drone bank.

Each drone channel also owns a `sendToEffects` route. Enabled channels enter the shared saturation, filter, delay, and reverb network; bypassed channels connect to the dry drone mix. Switching the route reconnects only that channel gain node and does not recreate its buffer source or reset its playhead.
