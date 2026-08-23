import type { SemanticAudioFeatures } from '../../types/audio'

export interface AudioFeatureEngineOptions {
  microphoneCalibration?: boolean
  logBandCount?: number
}

export interface AudioFeatureResult {
  semantic: SemanticAudioFeatures
  logSpectrum: number[]
  rms: number
  peak: number
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))

/**
 * Converts analyser data into perceptually shaped, calibrated semantic values.
 * It contains no rendering or plant policy and can move into an AudioWorklet unchanged.
 */
export class AudioFeatureEngine {
  private previousSpectrum: Float32Array
  private smoothed: SemanticAudioFeatures = { bassEnergy: 0, lowMidEnergy: 0, midEnergy: 0, highMidEnergy: 0, trebleEnergy: 0, spectralFlux: 0, transientStrength: 0, overallEnergy: 0 }
  private previousEnergy = 0
  private amplitudeFloor = 0.006
  private bandFloors = [0.012, 0.012, 0.012, 0.012, 0.012]
  private calibrationFrames = 0
  private readonly logBandCount: number

  constructor(private sampleRate: number, private fftSize: number, private options: AudioFeatureEngineOptions = {}) {
    this.previousSpectrum = new Float32Array(fftSize / 2)
    this.logBandCount = Math.max(24, Math.min(128, options.logBandCount ?? 64))
  }

  process(frequency: Uint8Array<ArrayBuffer>, waveform: Uint8Array<ArrayBuffer>): AudioFeatureResult {
    let squared = 0
    let peak = 0
    for (const byte of waveform) {
      const sample = (byte - 128) / 128
      squared += sample * sample
      peak = Math.max(peak, Math.abs(sample))
    }
    const rms = Math.sqrt(squared / Math.max(1, waveform.length))
    this.calibrate(rms, frequency)

    const rawBands = [this.meanHz(frequency, 30, 160), this.meanHz(frequency, 160, 500), this.meanHz(frequency, 500, 2000), this.meanHz(frequency, 2000, 6000), this.meanHz(frequency, 6000, 16000)]
    const shaped = rawBands.map((value, index) => this.perceptual(value, this.bandFloors[index], index < 2 ? 0.56 : 0.66))
    let positiveDifference = 0
    for (let index = 1; index < frequency.length; index += 1) {
      const magnitude = frequency[index] / 255
      positiveDifference += Math.max(0, magnitude - this.previousSpectrum[index])
      this.previousSpectrum[index] = magnitude
    }
    const flux = clamp01(Math.pow(positiveDifference / Math.max(1, frequency.length - 1) * 7.5, 0.72))
    const overall = this.perceptual(rms, this.amplitudeFloor, 0.58)
    const energyRise = Math.max(0, overall - this.previousEnergy)
    this.previousEnergy += (overall - this.previousEnergy) * 0.24
    const target: SemanticAudioFeatures = {
      bassEnergy: shaped[0], lowMidEnergy: shaped[1], midEnergy: shaped[2], highMidEnergy: shaped[3], trebleEnergy: shaped[4],
      spectralFlux: flux,
      transientStrength: clamp01(flux * 0.68 + energyRise * 2.3),
      overallEnergy: overall,
    }
    this.smoothed = this.smooth(target)
    return { semantic: { ...this.smoothed }, logSpectrum: this.logSpectrum(frequency), rms, peak }
  }

  private meanHz(data: Uint8Array<ArrayBuffer>, fromHz: number, toHz: number) {
    const hzPerBin = this.sampleRate / this.fftSize
    const from = Math.max(1, Math.floor(fromHz / hzPerBin))
    const to = Math.max(from + 1, Math.min(data.length, Math.ceil(toHz / hzPerBin)))
    let weighted = 0
    let weights = 0
    for (let index = from; index < to; index += 1) {
      const hz = index * hzPerBin
      const weight = 1 / Math.sqrt(Math.max(1, hz / fromHz))
      weighted += data[index] / 255 * weight
      weights += weight
    }
    return weighted / Math.max(1, weights)
  }

  private logSpectrum(data: Uint8Array<ArrayBuffer>) {
    const nyquist = this.sampleRate / 2
    return Array.from({ length: this.logBandCount }, (_, index) => {
      const from = 24 * Math.pow(nyquist / 24, index / this.logBandCount)
      const to = 24 * Math.pow(nyquist / 24, (index + 1) / this.logBandCount)
      return this.perceptual(this.meanHz(data, from, to), 0.008, 0.68)
    })
  }

  private perceptual(value: number, floor: number, exponent: number) {
    const normalized = clamp01((value - floor) / Math.max(0.001, 1 - floor))
    return clamp01(Math.pow(normalized, exponent) * 1.22)
  }

  private calibrate(rms: number, frequency: Uint8Array<ArrayBuffer>) {
    if (!this.options.microphoneCalibration || this.calibrationFrames >= 180) return
    this.calibrationFrames += 1
    if (rms < 0.16) this.amplitudeFloor += (Math.min(0.08, rms) - this.amplitudeFloor) * 0.025
    const bands = [this.meanHz(frequency, 30, 160), this.meanHz(frequency, 160, 500), this.meanHz(frequency, 500, 2000), this.meanHz(frequency, 2000, 6000), this.meanHz(frequency, 6000, 16000)]
    bands.forEach((value, index) => {
      if (value < 0.2) this.bandFloors[index] += (Math.min(0.12, value) - this.bandFloors[index]) * 0.018
    })
  }

  private smooth(target: SemanticAudioFeatures) {
    const next = { ...this.smoothed }
    for (const key of Object.keys(target) as Array<keyof SemanticAudioFeatures>) {
      const attack = key === 'transientStrength' ? 0.72 : key === 'spectralFlux' ? 0.48 : 0.34
      const release = key === 'transientStrength' ? 0.16 : key === 'spectralFlux' ? 0.12 : 0.09
      const factor = target[key] > this.smoothed[key] ? attack : release
      next[key] += (target[key] - next[key]) * factor
      next[key] = clamp01(next[key])
    }
    return next
  }
}
