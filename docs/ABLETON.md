# Ableton Live + modular connection

Audio Plant deliberately separates sound, transport, and control. They can be used independently or together. Open **Ableton** from the left dock to configure the routes.

## 1. Audio from Live

Route a Live output to BlackHole, Loopback, a macOS Aggregate Device, or a spare physical audio-interface loopback/input. Select it under **Ableton Audio Feed**. Analysis remains local and raw audio is not uploaded.

## 2. MIDI Clock, transport, notes, and CC

On macOS, enable an IAC Driver bus in **Audio MIDI Setup**. In Live's MIDI preferences, enable **Sync**, **Track**, and **Remote** for the IAC output. Then connect Web MIDI, select the IAC bus, and enable **Sync Synthplant to Live** when Live should own the sequencer clock.

The receiver understands 24 PPQN MIDI Clock, Start, Continue, Stop, and Song Position Pointer. Synthplant advances every six clocks, keeping its sixteenth-note sequence phase-locked to Live. Native Ableton Link is not exposed to ordinary browser applications; MIDI Clock is the browser-safe transport path.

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

## 3. Modular and CV

The recommended route is:

`modular → protected CV/audio interface → Ableton Live → envelope/CV conversion → MIDI CC → IAC → Audio Plant`

Live CV Tools, an envelope follower, or a Max for Live device can turn modular movement into the CC map above. This keeps calibration and voltage handling inside the modular/audio system while Audio Plant receives normalized MIDI.

An experimental direct stereo monitor is also available. Channel A drives bloom/core pressure; channel B drives wind and shock. It calculates calibrated envelope, polarity, and gate estimates.

- Use an attenuator and a DC-coupled, explicitly CV-safe interface.
- Never connect Eurorack voltage directly to a normal audio input.
- Browser/audio drivers may remove true DC, so slow or static voltages may not survive.

Direct CV changes immediate visual behaviour only. It does not mutate the permanent Hybrid genome.

Use MIDI clips or a Max for Live envelope-to-CC device to turn track, master, or modular envelopes into these CC values. Audio-derived FFT, bands, transients, and tonal colour continue to come from the selected audio feed.
