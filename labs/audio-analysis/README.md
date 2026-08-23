# Audio Analysis Lab

Current experiment: semantic feature normalization.

Techniques under evaluation:

- logarithmic FFT aggregation;
- automatic microphone noise-floor calibration;
- asymmetric attack/release amplitude smoothing;
- perceptual response curves;
- positive spectral-flux onset estimation.

Production candidate: `src/audio/features/AudioFeatureEngine.ts`.

Acceptance: every semantic output is finite, normalized to 0–1, stable under silence, responsive to onset, and independent of rendering or plant growth policy.
