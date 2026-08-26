import type { AudioSource } from '../../types/audio'
import { hashString, mulberry32 } from '../../utils/random'

const MAX_DRONES = 10

export interface DroneChannel { id: string; slot: number; name: string; gain: number; rate: number; enabled: boolean; sendToEffects: boolean; duration: number; waveform: number[]; playing: boolean }
export interface DroneSnapshot { loaded: boolean; running: boolean; channels: DroneChannel[]; speed: number; loop: boolean; autoPlay: boolean; tempoBpm: number; filter: number; saturation: number; delay: number; reverb: number; error?: string }
interface DroneRuntime { buffer: AudioBuffer; source: AudioBufferSourceNode; gain: GainNode; startAt: number; offsetAtStart: number; rateAtStart: number }

const clamp = (value: number) => Math.max(0, Math.min(1, value))
const isAudioFile = (file: File) => file.type.startsWith('audio/') || /\.(wav|wave|mp3|m4a|aac|aif|aiff|ogg|flac|webm)$/i.test(file.name)

class DroneSource implements AudioSource {
  readonly id = 'plant-synth-drone-bank'
  readonly type = 'drone' as const
  get label() { return `Plant Synth · Drone bank · ${this.snapshot.channels.length} samples` }

  private files = new Map<number, File>()
  private buffers = new Map<number, AudioBuffer>()
  private context?: AudioContext
  private output?: DynamicsCompressorNode
  private filterNode?: BiquadFilterNode
  private delayWet?: GainNode
  private delayNode?: DelayNode
  private delayFeedback?: GainNode
  private reverbWet?: GainNode
  private saturationNode?: WaveShaperNode
  private bypassInput?: GainNode
  private runtimes = new Map<string, DroneRuntime>()
  private armedStartAt?: number
  private armedSoloChannelId?: string
  private listeners = new Set<() => void>()
  private snapshot: DroneSnapshot = { loaded: false, running: false, channels: [], speed: 0.5, loop: true, autoPlay: true, tempoBpm: 108, filter: 0.42, saturation: 0.12, delay: 0.28, reverb: 0.5 }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot

  load(files: File[]): boolean {
    const accepted = files.filter(isAudioFile).slice(0, MAX_DRONES)
    if (!accepted.length) return false
    this.files = new Map(accepted.map((file, slot) => [slot, file]))
    this.buffers.clear()
    this.snapshot = { ...this.snapshot, loaded: true, error: undefined, channels: accepted.map((file, slot) => this.createChannel(file, slot)) }
    this.publish()
    return true
  }

  loadSlot(file: File, slot: number): boolean {
    if (!isAudioFile(file) || slot < 0 || slot >= MAX_DRONES) return false
    this.files.set(slot, file)
    this.buffers.delete(slot)
    const channels = this.snapshot.channels.filter((channel) => channel.slot !== slot)
    channels.push(this.createChannel(file, slot))
    channels.sort((a, b) => a.slot - b.slot)
    this.snapshot = { ...this.snapshot, loaded: true, error: undefined, channels }
    this.publish()
    return true
  }

  async prepare(): Promise<void> {
    const decoder = new OfflineAudioContext(1, 1, 44100)
    let failures = 0
    await Promise.all([...this.files].map(async ([slot, file]) => {
      if (this.buffers.has(slot)) return
      try { this.buffers.set(slot, await decoder.decodeAudioData(await file.arrayBuffer())) } catch { failures += 1 }
    }))
    this.snapshot = { ...this.snapshot, error: failures ? `${failures} channel${failures === 1 ? '' : 's'} could not be decoded` : undefined, channels: this.snapshot.channels.map((channel) => {
      const buffer = this.buffers.get(channel.slot)
      return buffer ? { ...channel, duration: buffer.duration, waveform: this.summariseWaveform(buffer) } : channel
    }) }
    this.publish()
  }

  armStart(time: number) { this.armedStartAt = time }

  async start(context: AudioContext): Promise<void> {
    if (!this.files.size) throw new Error('Plant Synth drone bank needs at least one audio file')
    await this.stopPlayback()
    this.context = context
    const decoded = new Map<number, AudioBuffer>()
    await Promise.all([...this.files].map(async ([slot, file]) => {
      try {
        const buffer = this.buffers.get(slot) ?? await context.decodeAudioData(await file.arrayBuffer())
        this.buffers.set(slot, buffer)
        decoded.set(slot, buffer)
      } catch { /* retain other decodable channels */ }
    }))
    if (!decoded.size) {
      this.snapshot = { ...this.snapshot, error: 'The selected audio files cannot be decoded by this browser' }
      this.publish()
      throw new Error(this.snapshot.error)
    }
    this.snapshot = { ...this.snapshot, channels: this.snapshot.channels.map((channel) => {
      const buffer = decoded.get(channel.slot)
      return buffer ? { ...channel, duration: buffer.duration, waveform: this.summariseWaveform(buffer) } : { ...channel, enabled: false, playing: false }
    }) }

    const saturation = context.createWaveShaper()
    const filter = context.createBiquadFilter()
    const dry = context.createGain()
    const delay = context.createDelay(4)
    const delayWet = context.createGain()
    const feedback = context.createGain()
    const convolver = context.createConvolver()
    const reverbWet = context.createGain()
    const bypass = context.createGain()
    const mix = context.createGain()
    const limiter = context.createDynamicsCompressor()
    saturation.oversample = '2x'
    filter.type = 'lowpass'
    dry.gain.value = 0.64
    delay.delayTime.value = 0.22 + this.snapshot.delay * 0.78
    convolver.buffer = this.createImpulse(context)
    bypass.gain.value = 0.64
    mix.gain.value = 0.74
    limiter.threshold.value = -7
    limiter.knee.value = 12
    limiter.ratio.value = 12
    limiter.attack.value = 0.004
    limiter.release.value = 0.2
    saturation.connect(filter)
    filter.connect(dry).connect(mix)
    filter.connect(delay).connect(delayWet).connect(mix)
    delay.connect(feedback).connect(delay)
    filter.connect(convolver).connect(reverbWet).connect(mix)
    bypass.connect(mix)
    mix.connect(limiter)
    this.output = limiter
    this.filterNode = filter
    this.delayWet = delayWet
    this.delayNode = delay
    this.delayFeedback = feedback
    this.reverbWet = reverbWet
    this.saturationNode = saturation
    this.bypassInput = bypass
    this.applyEffects()
    await context.resume()
    const startAt = Math.max(context.currentTime + 0.03, this.armedStartAt ?? context.currentTime + 0.1)
    this.armedStartAt = undefined
    const soloChannelId = this.armedSoloChannelId
    this.armedSoloChannelId = undefined
    this.snapshot.channels.forEach((channel) => {
      const buffer = decoded.get(channel.slot)
      if (buffer && channel.enabled && (!soloChannelId || channel.id === soloChannelId)) this.createRuntime(channel, buffer, startAt)
    })
    this.snapshot = { ...this.snapshot, running: this.runtimes.size > 0, error: decoded.size < this.files.size ? 'Some channels use an unsupported audio format' : undefined, channels: this.snapshot.channels.map((channel) => ({ ...channel, playing: this.runtimes.has(channel.id) })) }
    this.publish()
  }

  async stop(): Promise<void> { await this.stopPlayback() }
  getAudioNode(): AudioNode { if (!this.output) throw new Error('Plant Synth drone bank is not active'); return this.output }

  getPosition(channelId: string): number {
    const runtime = this.runtimes.get(channelId)
    if (!runtime || !this.context || runtime.buffer.duration <= 0) return 0
    return this.getPositionSeconds(runtime) / runtime.buffer.duration
  }

  setSpeed(value: number) {
    const speed = Math.max(0.1, Math.min(2, value))
    if (this.context) this.runtimes.forEach((runtime, id) => {
      const position = this.getPositionSeconds(runtime)
      const channel = this.snapshot.channels.find((entry) => entry.id === id)
      runtime.offsetAtStart = position
      runtime.startAt = this.context!.currentTime
      runtime.rateAtStart = speed * (channel?.rate ?? 1)
      runtime.source.playbackRate.setTargetAtTime(runtime.rateAtStart, this.context!.currentTime, 0.035)
    })
    this.snapshot = { ...this.snapshot, speed }
    this.publish()
  }

  setLoop(loop: boolean) { this.snapshot = { ...this.snapshot, loop }; this.runtimes.forEach((runtime) => { runtime.source.loop = loop }); this.publish() }
  setAutoPlay(autoPlay: boolean) { this.snapshot = { ...this.snapshot, autoPlay }; this.publish() }
  setTempo(value: number) {
    const tempoBpm = Math.round(Math.max(40, Math.min(240, value)))
    this.snapshot = { ...this.snapshot, tempoBpm }
    if (this.context && this.delayNode) this.delayNode.delayTime.setTargetAtTime(this.tempoDelayTime(), this.context.currentTime, 0.04)
    this.publish()
  }
  alignToTempo(value: number, delayMs: number) {
    this.setTempo(value)
    if (!this.context || !this.snapshot.running || !this.saturationNode || !this.bypassInput) return
    const playingIds = new Set(this.runtimes.keys())
    const previous = [...this.runtimes.values()]
    this.runtimes.clear()
    previous.forEach(({ source, gain }) => { source.onended = null; try { source.stop() } catch { /* already stopped */ }; source.disconnect(); gain.disconnect() })
    const startAt = this.context.currentTime + Math.max(0.02, delayMs / 1000)
    this.snapshot.channels.forEach((channel) => {
      const buffer = this.buffers.get(channel.slot)
      if (buffer && playingIds.has(channel.id) && channel.enabled) this.createRuntime(channel, buffer, startAt)
    })
    this.snapshot = { ...this.snapshot, channels: this.snapshot.channels.map((channel) => ({ ...channel, playing: this.runtimes.has(channel.id) })) }
    this.publish()
  }
  setEffect(effect: 'filter' | 'saturation' | 'delay' | 'reverb', value: number) { this.snapshot = { ...this.snapshot, [effect]: clamp(value) }; this.applyEffects(); this.publish() }

  playChannel(id: string): boolean {
    const channel = this.snapshot.channels.find((entry) => entry.id === id)
    if (!channel) return false
    if (this.runtimes.has(id)) return true
    const playable = channel.enabled ? channel : { ...channel, enabled: true }
    if (!channel.enabled) this.snapshot = { ...this.snapshot, channels: this.snapshot.channels.map((entry) => entry.id === id ? playable : entry) }
    const buffer = this.buffers.get(channel.slot)
    if (!this.context || !this.saturationNode || !this.bypassInput || !buffer) {
      this.armedSoloChannelId = id
      if (!channel.enabled) this.publish()
      return false
    }
    this.createRuntime(playable, buffer, this.context.currentTime + 0.025)
    this.snapshot = { ...this.snapshot, running: true, channels: this.snapshot.channels.map((entry) => entry.id === id ? { ...entry, enabled: true, playing: true } : entry) }
    this.publish()
    return true
  }

  stopChannel(id: string): void {
    const runtime = this.runtimes.get(id)
    if (!runtime) return
    this.runtimes.delete(id)
    runtime.source.onended = null
    try { runtime.source.stop() } catch { /* already stopped */ }
    runtime.source.disconnect()
    runtime.gain.disconnect()
    this.snapshot = { ...this.snapshot, running: this.runtimes.size > 0, channels: this.snapshot.channels.map((entry) => entry.id === id ? { ...entry, playing: false } : entry) }
    this.publish()
  }

  updateChannel(id: string, patch: Partial<Pick<DroneChannel, 'gain' | 'rate' | 'enabled' | 'sendToEffects'>>) {
    const previous = this.snapshot.channels.find((channel) => channel.id === id)
    if (!previous) return
    const channel = { ...previous, ...patch, gain: patch.gain === undefined ? previous.gain : clamp(patch.gain), rate: patch.rate === undefined ? previous.rate : Math.max(0.25, Math.min(2, patch.rate)) }
    this.snapshot = { ...this.snapshot, channels: this.snapshot.channels.map((entry) => entry.id === id ? channel : entry) }
    const runtime = this.runtimes.get(id)
    if (runtime && this.context) {
      runtime.gain.gain.setTargetAtTime(channel.enabled ? channel.gain : 0, this.context.currentTime, 0.025)
      if (patch.rate !== undefined) {
        const position = this.getPositionSeconds(runtime)
        runtime.offsetAtStart = position
        runtime.startAt = this.context.currentTime
        runtime.rateAtStart = this.snapshot.speed * channel.rate
        runtime.source.playbackRate.setTargetAtTime(runtime.rateAtStart, this.context.currentTime, 0.035)
      }
      if (patch.sendToEffects !== undefined) this.routeRuntime(runtime, channel)
    }
    if (!runtime && channel.enabled && this.snapshot.running && this.context && this.saturationNode && this.bypassInput) {
      const buffer = this.buffers.get(channel.slot)
      if (buffer) {
        this.createRuntime(channel, buffer, this.context.currentTime + 0.03)
        this.snapshot = { ...this.snapshot, channels: this.snapshot.channels.map((entry) => entry.id === id ? { ...entry, playing: true } : entry) }
      }
    }
    this.publish()
  }

  private createRuntime(channel: DroneChannel, buffer: AudioBuffer, startAt: number) {
    if (!this.context || !this.saturationNode || !this.bypassInput) return
    const source = this.context.createBufferSource()
    const gain = this.context.createGain()
    source.buffer = buffer
    source.loop = this.snapshot.loop
    source.playbackRate.value = this.snapshot.speed * channel.rate
    gain.gain.value = channel.gain
    source.connect(gain)
    const runtime: DroneRuntime = { buffer, source, gain, startAt, offsetAtStart: 0, rateAtStart: source.playbackRate.value }
    this.routeRuntime(runtime, channel)
    this.runtimes.set(channel.id, runtime)
    source.start(startAt)
    source.onended = () => {
      if (this.runtimes.get(channel.id)?.source !== source) return
      this.runtimes.delete(channel.id)
      this.snapshot = { ...this.snapshot, running: this.runtimes.size > 0, channels: this.snapshot.channels.map((entry) => entry.id === channel.id ? { ...entry, playing: false } : entry) }
      this.publish()
    }
  }

  private routeRuntime(runtime: DroneRuntime, channel: DroneChannel) {
    runtime.gain.disconnect()
    const destination = channel.sendToEffects ? this.saturationNode : this.bypassInput
    if (destination) runtime.gain.connect(destination)
  }

  private getPositionSeconds(runtime: DroneRuntime) {
    if (!this.context) return runtime.offsetAtStart
    const raw = runtime.offsetAtStart + Math.max(0, this.context.currentTime - runtime.startAt) * runtime.rateAtStart
    return this.snapshot.loop ? raw % runtime.buffer.duration : Math.min(runtime.buffer.duration, raw)
  }

  private applyEffects() {
    if (!this.context) return
    const now = this.context.currentTime
    this.filterNode?.frequency.setTargetAtTime(16000 * Math.pow(0.035, this.snapshot.filter), now, 0.04)
    if (this.saturationNode) this.saturationNode.curve = this.createSaturationCurve(this.snapshot.saturation)
    this.delayWet?.gain.setTargetAtTime(this.snapshot.delay * 0.5, now, 0.04)
    this.delayNode?.delayTime.setTargetAtTime(this.tempoDelayTime(), now, 0.04)
    this.delayFeedback?.gain.setTargetAtTime(0.06 + this.snapshot.delay * 0.64, now, 0.04)
    this.reverbWet?.gain.setTargetAtTime(this.snapshot.reverb * 0.64, now, 0.04)
  }

  private async stopPlayback() {
    const runtimes = [...this.runtimes.values()]
    this.runtimes.clear()
    runtimes.forEach(({ source, gain }) => { try { source.stop() } catch { /* already stopped */ }; source.disconnect(); gain.disconnect() })
    this.output?.disconnect()
    this.bypassInput?.disconnect()
    this.output = undefined
    this.filterNode = undefined
    this.delayWet = undefined
    this.delayNode = undefined
    this.delayFeedback = undefined
    this.reverbWet = undefined
    this.saturationNode = undefined
    this.bypassInput = undefined
    this.context = undefined
    if (this.snapshot.running || this.snapshot.channels.some((channel) => channel.playing)) {
      this.snapshot = { ...this.snapshot, running: false, channels: this.snapshot.channels.map((channel) => ({ ...channel, playing: false })) }
      this.publish()
    }
  }

  private summariseWaveform(buffer: AudioBuffer) {
    const bins = 120
    const values = new Array<number>(bins).fill(0)
    for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
      const data = buffer.getChannelData(channel)
      const stride = Math.max(1, Math.floor(data.length / bins))
      for (let bin = 0; bin < bins; bin += 1) {
        let peak = 0
        const start = bin * stride
        const end = Math.min(data.length, start + stride)
        for (let index = start; index < end; index += Math.max(1, Math.floor(stride / 32))) peak = Math.max(peak, Math.abs(data[index]))
        values[bin] += peak / buffer.numberOfChannels
      }
    }
    return values
  }

  private createSaturationCurve(amount: number) {
    const curve = new Float32Array(1024)
    const drive = 1 + amount * 18
    const normalizer = Math.tanh(drive)
    for (let index = 0; index < curve.length; index += 1) { const x = index / (curve.length - 1) * 2 - 1; curve[index] = Math.tanh(x * drive) / normalizer }
    return curve
  }

  private createImpulse(context: AudioContext) {
    const duration = 2.4
    const impulse = context.createBuffer(2, Math.floor(context.sampleRate * duration), context.sampleRate)
    const random = mulberry32(hashString([...this.files.values()].map((file) => file.name).join('|')))
    for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
      const data = impulse.getChannelData(channel)
      for (let index = 0; index < data.length; index += 1) data[index] = (random() * 2 - 1) * Math.pow(1 - index / data.length, 2.1)
    }
    return impulse
  }

  private createChannel(file: File, slot: number): DroneChannel { return { id: `${slot}:${file.name}:${file.size}:${file.lastModified}`, slot, name: file.name.replace(/\.[^.]+$/, ''), gain: 0.5, rate: 1, enabled: true, sendToEffects: true, duration: 0, waveform: [], playing: false } }
  private tempoDelayTime() { return Math.min(3.8, 60 / this.snapshot.tempoBpm * (0.25 + this.snapshot.delay * 1.25)) }
  private publish() { this.listeners.forEach((listener) => listener()) }
}

export const droneSource = new DroneSource()
