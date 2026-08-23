import type { AudioFrame } from '../../types/audio'

const meanBand = (data: Uint8Array<ArrayBuffer>, from: number, to: number) => {
  let sum = 0
  const end = Math.max(from + 1, Math.min(to, data.length))
  for (let i = from; i < end; i += 1) sum += data[i]
  return sum / (end - from) / 255
}

export class DspAnalyser {
  private frequency: Uint8Array<ArrayBuffer>
  private waveform: Uint8Array<ArrayBuffer>
  private previousRms = 0

  constructor(private analyser: AnalyserNode, private sampleRate: number) {
    this.frequency = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount))
    this.waveform = new Uint8Array(new ArrayBuffer(analyser.fftSize))
  }

  read(timestamp: number): AudioFrame {
    this.analyser.getByteFrequencyData(this.frequency)
    this.analyser.getByteTimeDomainData(this.waveform)
    let squared = 0
    let peak = 0
    for (const byte of this.waveform) {
      const sample = (byte - 128) / 128
      squared += sample * sample
      peak = Math.max(peak, Math.abs(sample))
    }
    const rms = Math.sqrt(squared / this.waveform.length)
    const hzPerBin = this.sampleRate / this.analyser.fftSize
    const bin = (hz: number) => Math.max(0, Math.floor(hz / hzPerBin))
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
    const transient = Math.max(0, rms - this.previousRms) * 8
    this.previousRms += (rms - this.previousRms) * 0.35
    const spectrum = Array.from({ length: 48 }, (_, index) => {
      const normalized = index / 47
      const curved = Math.pow(normalized, 2.15)
      const start = Math.floor(curved * (this.frequency.length - 1))
      const next = Math.pow((index + 1) / 48, 2.15)
      const end = Math.max(start + 1, Math.floor(next * this.frequency.length))
      return meanBand(this.frequency, start, end)
    })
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
      bass: meanBand(this.frequency, bin(35), bin(180)),
      lowMid: meanBand(this.frequency, bin(180), bin(500)),
      mid: meanBand(this.frequency, bin(500), bin(2000)),
      highMid: meanBand(this.frequency, bin(2000), bin(6000)),
      high: meanBand(this.frequency, bin(6000), bin(16000)),
      centroid: magnitude > 0 ? (weighted / magnitude) / this.frequency.length : 0,
      flatness: arithmetic > 0 ? Math.min(1, geometric / arithmetic) : 0,
      transient: Math.min(1, transient),
      beatProbability: Math.min(1, transient * 1.5 + meanBand(this.frequency, bin(45), bin(160)) * 0.4),
    }
  }
}
