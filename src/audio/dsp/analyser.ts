import type { AudioFrame } from '../../types/audio'
import { AudioFeatureEngine } from '../features/AudioFeatureEngine'

export class DspAnalyser {
  private frequency: Uint8Array<ArrayBuffer>
  private waveform: Uint8Array<ArrayBuffer>
  private features: AudioFeatureEngine

  constructor(private analyser: AnalyserNode, private sampleRate: number, microphoneCalibration = false) {
    this.frequency = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount))
    this.waveform = new Uint8Array(new ArrayBuffer(analyser.fftSize))
    this.features = new AudioFeatureEngine(sampleRate, analyser.fftSize, { microphoneCalibration, logBandCount: 48 })
  }

  read(timestamp: number): AudioFrame {
    this.analyser.getByteFrequencyData(this.frequency)
    this.analyser.getByteTimeDomainData(this.waveform)
    const featureResult = this.features.process(this.frequency, this.waveform)
    const { rms, peak } = featureResult
    const hzPerBin = this.sampleRate / this.analyser.fftSize
    let weighted = 0
    let magnitude = 0
    let logSum = 0
    for (let i = 1; i < this.frequency.length; i += 1) {
      const value = this.frequency[i] / 255
      weighted += i * value
      magnitude += value
      logSum += Math.log(Math.max(value, 0.0001))
    }
    const arithmetic = magnitude / Math.max(1, this.frequency.length - 1)
    const geometric = Math.exp(logSum / Math.max(1, this.frequency.length - 1))
    const spectrum = featureResult.logSpectrum
    const chroma = Array(12).fill(0) as number[]
    for (let i = 2; i < this.frequency.length; i += 1) {
      const frequency = i * hzPerBin
      if (frequency < 55 || frequency > 5000) continue
      const magnitudeAtBin = this.frequency[i] / 255
      const midi = Math.round(69 + 12 * Math.log2(frequency / 440))
      chroma[((midi % 12) + 12) % 12] += magnitudeAtBin * (1 / Math.sqrt(frequency / 55))
    }
    const chromaTotal = chroma.reduce((sum, value) => sum + value, 0)
    if (chromaTotal > 0) for (let i = 0; i < chroma.length; i += 1) chroma[i] /= chromaTotal
    const dominantPitchClass = chroma.indexOf(Math.max(...chroma))
    const tonalConfidence = Math.max(0, Math.min(1, (Math.max(...chroma) - 1 / 12) / (1 - 1 / 12) * 4))
    return {
      timestamp, spectrum, chroma, dominantPitchClass, tonalConfidence, rms, peak,
      bass: featureResult.semantic.bassEnergy,
      lowMid: featureResult.semantic.lowMidEnergy,
      mid: featureResult.semantic.midEnergy,
      highMid: featureResult.semantic.highMidEnergy,
      high: featureResult.semantic.trebleEnergy,
      centroid: magnitude > 0 ? (weighted / magnitude) / this.frequency.length : 0,
      flatness: arithmetic > 0 ? Math.min(1, geometric / arithmetic) : 0,
      transient: featureResult.semantic.transientStrength,
      beatProbability: Math.min(1, featureResult.semantic.transientStrength * 1.25 + featureResult.semantic.bassEnergy * 0.35),
      semantic: featureResult.semantic,
    }
  }
}
