# Experimental architecture

## Six-system boundary

```text
Audio input → Audio perception → Plant brain
                                  ├─ Morphology
                                  ├─ Materials
                                  └─ Behaviour
                                         ↓
                                  Three.js / GPU
```

Audio perception emits normalized observations. The Plant Brain owns memory, energy, maturity and genetic adaptation. Morphology, Materials and Behaviour consume typed brain state; none reads an `AudioNode`.

## Causal mappings

Permanent morphology never follows a one-band visual shortcut. Candidate pressures combine semantic history:

- spectral centroid → accumulated surface sharpness;
- spectral flux → mutation pressure;
- transient density → branching activity;
- persistent bass energy → structural mass;
- harmonic stability → symmetry pressure;
- chromagram distribution → chromatic genome;
- tempo stability → growth regularity;
- dynamic range → elasticity;
- silence duration → dormancy;
- listening duration → maturity;
- long-term timbre distribution → phenotype adaptation.

Immediate frames may animate the current phenotype but cannot mutate the genome. Permanent adaptation requires accumulated exposure and a discrete seeded growth event.

## Biological clocks

| Clock | Typical interval | Owns |
| --- | --- | --- |
| MICRO | milliseconds | vibration, shimmer, membrane displacement, particle impulse |
| MESO | seconds | breathing, opening, rotation, tension, branch posture |
| MACRO | minutes–hours | growth nodes, pigmentation, structural adaptation |
| LIFETIME | days–months | maturity, memories, mutations, persistent phenotype |

## Runtime model

The Plant is composed conceptually from Morphology, AudioResponse, Genetics, Energy, Memory, Material and Growth components. Its behavioural state machine is `idle → listening → excited/stressed → growing/flowering → dormant`. Components remain serialisable; the renderer is a projection, never the authority.

## LAB safety

LAB ROOM uses an isolated configuration history over the same persistent renderer. Undo/redo and saved LAB presets never modify Hybrid state. `APPLY LAB → HYBRID` is the only UI transition that promotes experimental attributes.
