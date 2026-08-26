# Plant Synth clock contract

The Plant Synth Engine is a composite audio source. It mixes the step sampler and drone bank into one Web Audio output so both engines can feed the Audio Plant analysis path while sounding simultaneously.

## Synchronized mode

Before playback, both engines decode their assigned audio. The composite source then arms both engines against the same future `AudioContext.currentTime` boundary. The sampler grid and drone playback therefore begin from a shared phase origin instead of starting after separate asynchronous decode operations.

## Free-running mode

The shared start boundary is omitted. Either engine can be started, stopped, or previewed independently from its own controls. The composite PLAY BOTH control still starts all loaded engines, but it does not impose phase lock.

The synchronization mode is explicit UI state and does not alter stored samples, sequencing, effects, or permanent plant biology.
