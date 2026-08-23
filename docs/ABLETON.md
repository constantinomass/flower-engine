# Ableton Live connection

Audio Plant separates audio analysis from transport/control sync:

- Ableton audio: route **Master Out → BlackHole 2ch**, then choose **Ableton → Capture BlackHole 2ch** in Audio Plant.
- Clock and control: in Live Preferences → Link/Tempo/MIDI, enable **Sync**, **Track**, and **Remote** for an IAC Driver output. In Audio Plant choose **Ableton → Connect MIDI** and select that IAC input.

## Control map

| Ableton output | Audio Plant pressure |
| --- | --- |
| MIDI Clock / Start / Stop | BPM, beat phase, transport state |
| Note velocity | Velocity Curve → SHOCK discharge |
| CC 1 | Energy |
| CC 2 | Bass/body displacement |
| CC 3 | Tension |
| CC 4 | Flower particles |
| CC 5 | Bloom |
| CC 6 | Wind |
| CC 7 | Continuous shock |

Use MIDI clips or a Max for Live envelope-to-CC device to turn track or master envelopes into these CC values. Audio-derived FFT, bands, transients and tonal colour continue to come from the BlackHole feed, locally in the browser.
