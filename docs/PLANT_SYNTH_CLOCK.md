# Plant Synth clock contract

The Plant Synth Engine is a composite audio source. It mixes the step sampler and drone bank into one Web Audio output so both engines can feed the Audio Plant analysis path while sounding simultaneously.

## Synchronized mode

Before playback, both engines decode their assigned audio. The composite source then arms both engines against the same future `AudioContext.currentTime` boundary. The sampler grid and drone playback therefore begin from a shared phase origin instead of starting after separate asynchronous decode operations.

## Free-running mode

The shared start boundary is omitted. Either engine can be started, stopped, or previewed independently from its own controls. The composite PLAY BOTH control still starts all loaded engines, but it does not impose phase lock.

The synchronization mode is explicit UI state and does not alter stored samples, sequencing, effects, or permanent plant biology.

## Additive drone launch

Starting the drone bank from its own transport while the step sampler is already running uses `AudioEngine.addLayer()`. The existing sampler source, scheduler position, analyser, and listening session remain alive. The drone output joins the same analyser and speaker graph, so both engines are audible and their combined signal drives the plant. Stopping that drone layer removes only the drone bank.

Each drone channel also owns a `sendToEffects` route. Enabled channels enter the shared saturation, filter, delay, and reverb network; bypassed channels connect to the dry drone mix. Switching the route reconnects only that channel gain node and does not recreate its buffer source or reset its playhead.
