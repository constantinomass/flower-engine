# Audio sample format contract

Step-sampler and drone-bank imports share `AudioFileDecoder`. File filtering and decoding therefore use one capability boundary instead of separate extension lists.

## Guaranteed local fallback

PCM AIFF/AIFF-C is parsed locally when native `decodeAudioData()` support is absent. Supported encodings are `NONE`, `twos`, `sowt`, 8/16/24/32-bit integer PCM, and 32/64-bit float AIFC. The decoder reads the AIFF 80-bit sample rate and converts interleaved samples directly into an `AudioBuffer`.

## Browser-native formats

WAV/WAVE, MP3, M4A/MP4A, AAC, OGG/OGA, Opus, FLAC, CAF, WebM and WebA are accepted. Actual decoding of these formats follows the browser and operating-system codec set; an unsupported codec fails without affecting other loaded drone channels.

Sampler preview uses the same decoded `AudioBuffer` path as sequenced playback, so AIFF preview does not depend on `<audio>` element support. Every sample box exposes separate Play and Stop controls.
