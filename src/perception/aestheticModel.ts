import type { AudioFrame } from '../types/audio'
import type { AestheticVector } from '../types/plant'
import { clamp01 } from '../utils/random'

const axis = (value: number) => clamp01(value) * 2 - 1

export function inferAesthetic(frame: AudioFrame): AestheticVector {
  const density = clamp01(frame.rms * 2.5 + frame.flatness * 0.4)
  const brightness = clamp01(frame.centroid * 0.8 + frame.high * 0.6)
  const abrasion = clamp01(frame.flatness * 0.65 + frame.highMid * 0.5 + frame.transient * 0.3)
  const stability = clamp01(1 - frame.transient * 0.7)
  return {
    organicSynthetic: axis(frame.flatness * 0.8), warmCold: axis(brightness),
    smoothAbrasive: axis(abrasion), minimalDense: axis(density), stableChaotic: axis(1 - stability),
    drySpacious: axis(frame.mid * 0.4 + (1 - frame.transient) * 0.5), darkBright: axis(brightness),
    softAggressive: axis(frame.peak * 0.7 + frame.transient * 0.5), humanMechanical: axis(stability),
    hypnoticNarrative: axis(frame.transient), rawPolished: axis(1 - frame.flatness),
    predictableSurprising: axis(frame.transient), intimateMonumental: axis(frame.bass * 0.7 + frame.rms * 0.5),
    earthlyCosmic: axis(brightness * 0.5 + frame.flatness * 0.4), staticEvolving: axis(frame.transient),
    melodicTextural: axis(frame.flatness), tonalNoisy: axis(frame.flatness),
    acousticElectronic: axis(frame.flatness * 0.5 + stability * 0.5),
  }
}

export const neutralAesthetic = (): AestheticVector => inferAesthetic({
  timestamp: 0, spectrum: Array(48).fill(0), chroma: Array(12).fill(1 / 12), dominantPitchClass: 0, tonalConfidence: 0,
  rms: 0.12, peak: 0.2, bass: 0.2, lowMid: 0.2, mid: 0.2,
  highMid: 0.15, high: 0.1, centroid: 0.35, flatness: 0.2, transient: 0.1, beatProbability: 0,
  semantic: { bassEnergy: 0.2, lowMidEnergy: 0.2, midEnergy: 0.2, highMidEnergy: 0.15, trebleEnergy: 0.1, spectralFlux: 0.08, transientStrength: 0.1, overallEnergy: 0.12 },
})
