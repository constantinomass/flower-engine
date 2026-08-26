import type { AudioSource } from '../../types/audio'
import { hashString, mulberry32 } from '../../utils/random'

export interface DroneSnapshot {
  loaded: boolean
  fileName?: string
  running: boolean
  speed: number
  loop: boolean
  autoPlay: boolean
  filter: number
  saturation: number
  delay: number
  reverb: number
  error?: string
}

const clamp = (value: number) => Math.max(0, Math.min(1, value))

class DroneSource implements AudioSource {
  readonly id = 'drone-generator'
  readonly type = 'drone' as const
  get label() { return `Drone · ${this.snapshot.fileName ?? 'audio file'}` }

  private file?: File
  private buffer?: AudioBuffer
  private context?: AudioContext
  private source?: AudioBufferSourceNode
  private output?: DynamicsCompressorNode
  private filterNode?: BiquadFilterNode
  private delayWet?: GainNode
  private delayFeedback?: GainNode
  private reverbWet?: GainNode
  private saturationNode?: WaveShaperNode
  private listeners = new Set<() => void>()
  private snapshot: DroneSnapshot = { loaded: false, running: false, speed: 0.5, loop: true, autoPlay: true, filter: 0.42, saturation: 0.12, delay: 0.28, reverb: 0.5 }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot

  load(file: File): boolean {
    if (!(file.type.startsWith('audio/') || /\.(wav|wave|mp3|m4a|aac|aif|aiff|ogg|flac|webm)$/i.test(file.name))) return false
    this.file = file
    this.buffer = undefined
    this.snapshot = { ...this.snapshot, loaded: true, fileName: file.name.replace(/\.[^.]+$/, ''), error: undefined }
    this.publish()
    return true
  }

  async start(context: AudioContext): Promise<void> {
    if (!this.file) throw new Error('Drone generator needs an audio file')
    await this.stopPlayback()
    this.context = context
    try {
      this.buffer ??= await context.decodeAudioData(await this.file.arrayBuffer())
    } catch {
      this.snapshot = { ...this.snapshot, error: 'This audio format cannot be decoded by the browser' }
      this.publish()
      throw new Error(this.snapshot.error)
    }

    const source = context.createBufferSource()
    const saturation = context.createWaveShaper()
    const filter = context.createBiquadFilter()
    const dry = context.createGain()
    const delay = context.createDelay(4)
    const delayWet = context.createGain()
    const feedback = context.createGain()
    const convolver = context.createConvolver()
    const reverbWet = context.createGain()
    const mix = context.createGain()
    const limiter = context.createDynamicsCompressor()

    source.buffer = this.buffer
    source.loop = this.snapshot.loop
    source.playbackRate.value = this.snapshot.speed
    saturation.oversample = '2x'
    filter.type = 'lowpass'
    dry.gain.value = 0.78
    delay.delayTime.value = 0.22 + this.snapshot.delay * 0.78
    convolver.buffer = this.createImpulse(context)
    mix.gain.value = 0.88
    limiter.threshold.value = -5
    limiter.knee.value = 10
    limiter.ratio.value = 10
    limiter.attack.value = 0.004
    limiter.release.value = 0.18

    source.connect(saturation).connect(filter)
    filter.connect(dry).connect(mix)
    filter.connect(delay).connect(delayWet).connect(mix)
    delay.connect(feedback).connect(delay)
    filter.connect(convolver).connect(reverbWet).connect(mix)
    mix.connect(limiter)

    this.source = source
    this.output = limiter
    this.filterNode = filter
    this.delayWet = delayWet
    this.delayFeedback = feedback
    this.reverbWet = reverbWet
    this.saturationNode = saturation
    this.applyEffects()
    await context.resume()
    source.start(context.currentTime + 0.08)
    source.onended = () => {
      if (this.source !== source) return
      this.snapshot = { ...this.snapshot, running: false }
      this.publish()
    }
    this.snapshot = { ...this.snapshot, running: true, error: undefined }
    this.publish()
  }

  async stop(): Promise<void> { await this.stopPlayback() }

  getAudioNode(): AudioNode {
    if (!this.output) throw new Error('Drone generator is not active')
    return this.output
  }

  setSpeed(value: number) {
    const speed = Math.max(0.1, Math.min(2, value))
    this.snapshot = { ...this.snapshot, speed }
    if (this.source && this.context) this.source.playbackRate.setTargetAtTime(speed, this.context.currentTime, 0.035)
    this.publish()
  }

  setLoop(loop: boolean) { this.snapshot = { ...this.snapshot, loop }; if (this.source) this.source.loop = loop; this.publish() }
  setAutoPlay(autoPlay: boolean) { this.snapshot = { ...this.snapshot, autoPlay }; this.publish() }
  setEffect(effect: 'filter' | 'saturation' | 'delay' | 'reverb', value: number) { this.snapshot = { ...this.snapshot, [effect]: clamp(value) }; this.applyEffects(); this.publish() }

  private applyEffects() {
    if (!this.context) return
    const now = this.context.currentTime
    this.filterNode?.frequency.setTargetAtTime(16000 * Math.pow(0.035, this.snapshot.filter), now, 0.04)
    if (this.saturationNode) this.saturationNode.curve = this.createSaturationCurve(this.snapshot.saturation)
    this.delayWet?.gain.setTargetAtTime(this.snapshot.delay * 0.58, now, 0.04)
    this.delayFeedback?.gain.setTargetAtTime(0.08 + this.snapshot.delay * 0.68, now, 0.04)
    this.reverbWet?.gain.setTargetAtTime(this.snapshot.reverb * 0.72, now, 0.04)
  }

  private async stopPlayback() {
    const source = this.source
    this.source = undefined
    if (source) { try { source.stop() } catch { /* already stopped */ }; source.disconnect() }
    this.output?.disconnect()
    this.output = undefined
    this.filterNode = undefined
    this.delayWet = undefined
    this.delayFeedback = undefined
    this.reverbWet = undefined
    this.saturationNode = undefined
    this.context = undefined
    if (this.snapshot.running) { this.snapshot = { ...this.snapshot, running: false }; this.publish() }
  }

  private createSaturationCurve(amount: number) {
    const curve = new Float32Array(1024)
    const drive = 1 + amount * 18
    const normalizer = Math.tanh(drive)
    for (let index = 0; index < curve.length; index += 1) {
      const x = index / (curve.length - 1) * 2 - 1
      curve[index] = Math.tanh(x * drive) / normalizer
    }
    return curve
  }

  private createImpulse(context: AudioContext) {
    const duration = 2.6
    const impulse = context.createBuffer(2, Math.floor(context.sampleRate * duration), context.sampleRate)
    const random = mulberry32(hashString(this.file?.name ?? 'drone'))
    for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
      const data = impulse.getChannelData(channel)
      for (let index = 0; index < data.length; index += 1) data[index] = (random() * 2 - 1) * Math.pow(1 - index / data.length, 2.1)
    }
    return impulse
  }

  private publish() { this.listeners.forEach((listener) => listener()) }
}

export const droneSource = new DroneSource()
