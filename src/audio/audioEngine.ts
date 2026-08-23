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
  private timer?: number
  private reactive = { ...dormantReactiveState }

  constructor(private bus: TypedEventBus<AppEvents>) {}

  async start(source: AudioSource): Promise<void> {
    await this.stop()
    this.context ??= new AudioContext({ latencyHint: 'interactive' })
    await this.context.resume()
    await source.start(this.context)
    const analyser = this.context.createAnalyser()
    analyser.fftSize = 2048
    analyser.smoothingTimeConstant = 0.62
    source.getAudioNode().connect(analyser)
    if (source.type === 'file' || source.type === 'synthplant') analyser.connect(this.context.destination)
    this.analyserNode = analyser
    this.analyser = new DspAnalyser(analyser, this.context.sampleRate, source.type === 'microphone')
    this.source = source
    this.tick()
  }

  async stop(): Promise<void> {
    if (this.timer) window.clearTimeout(this.timer)
    this.timer = undefined
    await this.source?.stop()
    this.analyserNode?.disconnect()
    this.source = undefined
    this.analyser = undefined
    this.reactive = { ...dormantReactiveState }
    this.bus.emit('REACTIVE_STATE', this.reactive)
  }

  get activeSource(): AudioSource | undefined { return this.source }

  private tick = (): void => {
    if (!this.analyser) return
    const frame = this.analyser.read(performance.now())
    this.bus.emit('AUDIO_FRAME', frame)
    this.reactive = this.toReactive(frame)
    this.bus.emit('REACTIVE_STATE', this.reactive)
    this.timer = window.setTimeout(this.tick, 1000 / 45)
  }

  private toReactive(frame: AudioFrame): ReactiveVisualState {
    const attack = frame.transient > this.reactive.pulse ? 0.72 : 0.12
    return {
      pulse: lerp(this.reactive.pulse, Math.min(1, frame.beatProbability), attack),
      tension: lerp(this.reactive.tension, Math.min(1, frame.highMid + frame.transient * 0.4), 0.16),
      displacement: lerp(this.reactive.displacement, Math.min(1, frame.rms * 3 + frame.bass * 0.4), 0.2),
      luminosity: lerp(this.reactive.luminosity, Math.min(1, 0.15 + frame.rms * 2 + frame.high), 0.12),
      particleExcitation: lerp(this.reactive.particleExcitation, Math.min(1, frame.high + frame.transient), 0.18),
      turbulence: lerp(this.reactive.turbulence, Math.min(1, frame.flatness * 0.7 + frame.transient), 0.08),
      bloom: lerp(this.reactive.bloom, Math.min(1, frame.rms + frame.centroid), 0.08),
      movementRate: lerp(this.reactive.movementRate, Math.min(1, 0.08 + frame.rms * 2 + frame.transient), 0.1),
    }
  }
}
