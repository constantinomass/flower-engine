import type { AppEvents } from '../types/events'
import type { AudioFrame, AudioSource, ReactiveVisualState } from '../types/audio'
import { dormantReactiveState } from '../types/audio'
import { TypedEventBus } from '../utils/eventBus'
import { lerp } from '../utils/random'
import { DspAnalyser } from './dsp/analyser'

export class AudioEngine {
  private context?: AudioContext
  private analyserNode?: AnalyserNode
  private analyser?: DspAnalyser
  private source?: AudioSource
  private layers = new Map<string, AudioSource>()
  private analyserMonitored = false
  private timer?: number
  private reactive = { ...dormantReactiveState }
  private responseGain = 1
  private analysisSmoothing = 0.62

  constructor(private bus: TypedEventBus<AppEvents>) {}

  async start(source: AudioSource): Promise<void> {
    await this.stop()
    this.context ??= new AudioContext({ latencyHint: 'interactive' })
    await this.context.resume()
    await source.start(this.context)
    const analyser = this.context.createAnalyser()
    analyser.fftSize = 2048
    analyser.smoothingTimeConstant = this.analysisSmoothing
    source.getAudioNode().connect(analyser)
    this.analyserMonitored = source.type === 'file' || source.type === 'synthplant' || source.type === 'drone' || source.type === 'plant-synth'
    if (this.analyserMonitored) analyser.connect(this.context.destination)
    // File decoding can outlive the original click gesture on stricter browser
    // implementations. Resume once more after the complete graph exists.
    await this.context.resume()
    this.analyserNode = analyser
    this.analyser = new DspAnalyser(analyser, this.context.sampleRate, source.type === 'microphone')
    this.source = source
    this.tick()
  }

  async addLayer(source: AudioSource): Promise<void> {
    if (!this.context || !this.analyserNode || !this.source) { await this.start(source); return }
    if (source.id === this.source.id || this.layers.has(source.id)) return
    try {
      await source.start(this.context)
      const output = source.getAudioNode()
      output.connect(this.analyserNode)
      // A microphone primary must never be monitored through the analyser. In
      // that case only the added generated-audio layer is routed to speakers.
      if (!this.analyserMonitored) output.connect(this.context.destination)
      this.layers.set(source.id, source)
      await this.context.resume()
    } catch (error) {
      await source.stop()
      throw error
    }
  }

  async removeLayer(id: string): Promise<void> {
    const layer = this.layers.get(id)
    if (!layer) return
    this.layers.delete(id)
    await layer.stop()
  }

  async stop(): Promise<void> {
    if (this.timer) window.clearTimeout(this.timer)
    this.timer = undefined
    const layers = [...this.layers.values()]
    this.layers.clear()
    await Promise.all([this.source?.stop(), ...layers.map((layer) => layer.stop())])
    this.analyserNode?.disconnect()
    this.source = undefined
    this.analyser = undefined
    this.analyserMonitored = false
    this.reactive = { ...dormantReactiveState }
    this.bus.emit('REACTIVE_STATE', this.reactive)
  }

  get activeSource(): AudioSource | undefined { return this.source }
  get activeLayers(): AudioSource[] { return [...this.layers.values()] }
  hasLayer(id: string): boolean { return this.layers.has(id) }

  /**
   * Exposes the already-running source as a passive recognition branch.
   * Consumers may read it but cannot alter the AudioNode graph or ownership.
   */
  getRecognitionTap() {
    if (!this.source) return undefined
    return {
      sourceId: this.source.id,
      sourceType: this.source.type,
      label: this.source.label,
      mediaStream: this.source.getMediaStream?.(),
      file: this.source.getFile?.(),
    }
  }

  setResponseGain(value: number): void {
    this.responseGain = Math.max(0.2, Math.min(3, value))
  }

  setAnalysisSmoothing(value: number): void {
    this.analysisSmoothing = Math.max(0, Math.min(0.98, value))
    if (this.analyserNode) this.analyserNode.smoothingTimeConstant = this.analysisSmoothing
  }

  private tick = (): void => {
    if (!this.analyser) return
    const frame = this.analyser.read(performance.now())
    this.bus.emit('AUDIO_FRAME', frame)
    this.reactive = this.toReactive(frame)
    this.bus.emit('REACTIVE_STATE', this.reactive)
    this.timer = window.setTimeout(this.tick, 1000 / 45)
  }

  private toReactive(frame: AudioFrame): ReactiveVisualState {
    const features = frame.semantic
    const respond = (value: number) => Math.min(1, value * this.responseGain)
    const transientStrength = respond(features.transientStrength)
    const overallEnergy = respond(features.overallEnergy)
    const bassEnergy = respond(features.bassEnergy)
    const highMidEnergy = respond(features.highMidEnergy)
    const trebleEnergy = respond(features.trebleEnergy)
    const spectralFlux = respond(features.spectralFlux)
    const attack = transientStrength > this.reactive.pulse ? 0.68 : 0.1
    return {
      pulse: lerp(this.reactive.pulse, transientStrength, attack),
      tension: lerp(this.reactive.tension, Math.min(1, highMidEnergy * 0.72 + spectralFlux * 0.42), 0.14),
      displacement: lerp(this.reactive.displacement, Math.min(1, overallEnergy * 0.72 + bassEnergy * 0.38), 0.18),
      luminosity: lerp(this.reactive.luminosity, Math.min(1, 0.08 + overallEnergy * 0.58 + trebleEnergy * 0.45), 0.1),
      particleExcitation: lerp(this.reactive.particleExcitation, Math.min(1, trebleEnergy * 0.68 + transientStrength * 0.52), 0.16),
      turbulence: lerp(this.reactive.turbulence, Math.min(1, frame.flatness * 0.5 + spectralFlux * 0.62), 0.07),
      bloom: lerp(this.reactive.bloom, Math.min(1, overallEnergy * 0.62 + frame.tonalConfidence * 0.28), 0.07),
      movementRate: lerp(this.reactive.movementRate, Math.min(1, 0.04 + overallEnergy * 0.62 + transientStrength * 0.36), 0.09),
    }
  }
}
