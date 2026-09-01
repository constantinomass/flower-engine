# Audio Plant music recognition

Music recognition is a sensory feature, not part of the DSP or Audio Genome.
Application code talks to `MusicRecognitionService`; provider-specific data is
normalized into `RecognitionResult` before it reaches storage, events, or UI.

## Runtime path

```text
existing AudioEngine source
  ├─ FFT / semantic features / reactive rendering (unchanged)
  └─ read-only RecognitionAudioTap
       → MusicRecognitionService state machine
       → RecognitionProvider
       → normalized RecognitionResult
       → existing Audio Plant IndexedDB
       → music:recognised event
       → linked plant memory + subtle temporary illumination
```

The recognition tap does not connect or disconnect AudioNodes. For microphone
input it references the MediaStream already owned by `MicrophoneSource`; it
never calls `getUserMedia` and never creates a competing microphone pipeline.

## Providers

- `MockRecognitionProvider` is the explicit development provider. Its simulated
  result validates UI, storage, events, sessions, and plant response locally.
- `ShazamKitProvider` is an adapter boundary for a signed native wrapper or
  companion process. ShazamKit is an Apple-native framework and is not treated
  as a browser JavaScript API. Without an injected native bridge the provider
  fails clearly instead of fabricating a match.
- A future private/KVT catalogue should implement `RecognitionProvider` and may
  consume the file or MediaStream exposed by `RecognitionAudioTap` without
  changing the service or UI.

## Native and security boundary

The native bridge is responsible for Shazam signature generation, Apple
entitlements, catalogue communication, and cancellation. Apple developer keys,
developer-token signing material, Shazam credentials, and private catalogue
credentials must remain in the signed native/backend environment. They must
never be added to Vite variables or frontend source.

Recognition answers **who/what is playing**. Stored acoustic features answer
**how it sounds**. Genre metadata is retained as context and does not replace
the Audio Genome classifier.
