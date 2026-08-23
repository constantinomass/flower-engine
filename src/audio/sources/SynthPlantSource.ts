import type { AudioSource } from '../../types/audio'
import { hashString, mulberry32 } from '../../utils/random'

const STEP_COUNT = 64
const MAX_SAMPLES = 6

export interface SynthPlantTrack {
  id: string
  slot: number
  name: string
  gain: number
  rate: number
  pan: number
  delay: number
  reverb: number
  grain: number
  enabled: boolean
  steps: boolean[]
}

export interface SynthPlantSnapshot {
  running: boolean
  paused: boolean
  currentStep: number
  sequenceLength: number
  bpm: number
  tracks: SynthPlantTrack[]
  master: number
  speed: number
  density: number
  mutation: number
  noise: number
}

interface TrackRuntime {
  buffer: AudioBuffer
  source: AudioBufferSourceNode
  gate: GainNode
  panner: StereoPannerNode
  delay: DelayNode
  delayWet: GainNode
  feedback: GainNode
  reverbWet: GainNode
}

export class SynthPlantSource implements AudioSource {
  readonly id = 'synthplant'
  readonly type = 'synthplant' as const
  get label() { return `Synthplant · ${this.snapshot.tracks.length} samples` }
  private files = new Map<number, File>()
  private output?: GainNode
  private context?: AudioContext
  private runtimes = new Map<string, TrackRuntime>()
  private noiseSource?: AudioBufferSourceNode
  private noiseGain?: GainNode
  private timer?: number
  private random = mulberry32(1)
  private listeners = new Set<() => void>()
  private snapshot: SynthPlantSnapshot = { running: false, paused: false, currentStep: -1, sequenceLength: 16, bpm: 108, tracks: [], master: 0.72, speed: 1, density: 0.86, mutation: 0.24, noise: 0.06 }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot

  load(files: File[]) {
    const accepted = files.filter((file) => this.isAudioFile(file)).slice(0, MAX_SAMPLES)
    this.files = new Map(accepted.map((file, slot) => [slot, file]))
    const random = mulberry32(hashString(accepted.map((file) => `${file.name}:${file.size}`).join('|')))
    this.random = random
    this.snapshot = { ...this.snapshot, currentStep: -1, tracks: accepted.map((file, slot) => this.createTrack(file, slot, random)) }
    this.publish()
  }

  loadSlot(file: File, slot: number) {
    if (!this.isAudioFile(file) || slot < 0 || slot >= MAX_SAMPLES) return false
    this.files.set(slot, file)
    const random = mulberry32(hashString(`${slot}:${file.name}:${file.size}`))
    this.random = random
    const replacement = this.createTrack(file, slot, random)
    const tracks = this.snapshot.tracks.filter((track) => track.slot !== slot)
    tracks.push(replacement)
    tracks.sort((a, b) => a.slot - b.slot)
    this.snapshot = { ...this.snapshot, currentStep: -1, tracks }
    this.publish()
    return true
  }

  async start(context: AudioContext): Promise<void> {
    if (!this.files.size) throw new Error('Synthplant needs at least one audio sample')
    await this.stop()
    this.context = context
    this.output = context.createGain()
    this.output.gain.value = this.snapshot.master
    const buffers = new Map<number, AudioBuffer>()
    await Promise.all(this.snapshot.tracks.map(async (track) => {
      const file = this.files.get(track.slot)
      if (file) buffers.set(track.slot, await context.decodeAudioData(await file.arrayBuffer()))
    }))
    const reverbImpulse = this.createReverbImpulse(context)
    this.snapshot.tracks.forEach((track, index) => {
      const buffer = buffers.get(track.slot)
      if (!buffer) return
      const source = context.createBufferSource()
      const gate = context.createGain()
      const panner = context.createStereoPanner()
      const dry = context.createGain()
      const delay = context.createDelay(1.5)
      const delayWet = context.createGain()
      const feedback = context.createGain()
      const convolver = context.createConvolver()
      const reverbWet = context.createGain()
      source.buffer = buffer
      source.loop = true
      source.playbackRate.value = track.rate
      gate.gain.value = 0
      panner.pan.value = track.pan
      dry.gain.value = 0.78
      delay.delayTime.value = 0.16 + track.delay * 0.42
      delayWet.gain.value = track.delay * 0.68
      feedback.gain.value = 0.12 + track.delay * 0.58
      convolver.buffer = reverbImpulse
      reverbWet.gain.value = track.reverb * 0.75
      source.connect(gate).connect(panner)
      panner.connect(dry).connect(this.output!)
      panner.connect(delay).connect(delayWet).connect(this.output!)
      delay.connect(feedback).connect(delay)
      panner.connect(convolver).connect(reverbWet).connect(this.output!)
      source.start(context.currentTime, buffer.duration ? this.random() * buffer.duration : 0)
      this.runtimes.set(track.id, { buffer, source, gate, panner, delay, delayWet, feedback, reverbWet })
    })
    this.createNoise(context)
    this.snapshot = { ...this.snapshot, running: true, paused: false, currentStep: -1 }
    this.scheduleNext()
    this.publish()
  }

  pauseTransport() {
    if (!this.snapshot.running || this.snapshot.paused || !this.context || !this.output) return
    if (this.timer) window.clearTimeout(this.timer)
    this.timer = undefined
    this.output.gain.setTargetAtTime(0, this.context.currentTime, 0.025)
    this.snapshot = { ...this.snapshot, paused: true }
    this.publish()
  }

  resumeTransport() {
    if (!this.snapshot.running || !this.snapshot.paused || !this.context || !this.output) return
    this.output.gain.setTargetAtTime(this.snapshot.master, this.context.currentTime, 0.025)
    this.snapshot = { ...this.snapshot, paused: false }
    this.scheduleNext()
    this.publish()
  }

  async stop(): Promise<void> {
    if (this.timer) window.clearTimeout(this.timer)
    this.timer = undefined
    this.runtimes.forEach(({ source }) => { try { source.stop() } catch { /* already stopped */ } })
    this.runtimes.clear()
    try { this.noiseSource?.stop() } catch { /* already stopped */ }
    this.noiseSource = undefined
    this.noiseGain = undefined
    this.output?.disconnect()
    this.output = undefined
    this.context = undefined
    if (this.snapshot.running || this.snapshot.paused) {
      this.snapshot = { ...this.snapshot, running: false, paused: false, currentStep: -1 }
      this.publish()
    }
  }

  getAudioNode(): AudioNode {
    if (!this.output) throw new Error('Synthplant is not active')
    return this.output
  }

  setParameter(key: 'master' | 'speed' | 'density' | 'mutation' | 'noise', value: number) {
    const maximum = key === 'master' ? 1.25 : key === 'speed' ? 2 : 1
    const minimum = key === 'speed' ? 0.5 : 0
    value = Math.max(minimum, Math.min(maximum, value))
    this.snapshot = { ...this.snapshot, [key]: value }
    if (key === 'master' && this.output && this.context && !this.snapshot.paused) this.output.gain.setTargetAtTime(value, this.context.currentTime, 0.03)
    if (key === 'noise' && this.noiseGain && this.context) this.noiseGain.gain.setTargetAtTime(value * 0.24, this.context.currentTime, 0.06)
    this.publish()
  }

  setBpm(value: number) {
    this.snapshot = { ...this.snapshot, bpm: Math.round(Math.max(40, Math.min(240, value))) }
    this.publish()
  }

  setSequenceLength(value: number) {
    const sequenceLength = Math.round(Math.max(1, Math.min(STEP_COUNT, value)))
    this.snapshot = { ...this.snapshot, sequenceLength, currentStep: Math.min(this.snapshot.currentStep, sequenceLength - 1) }
    this.publish()
  }

  generateIndividualSettings() {
    const variationSeed = hashString(`${Date.now()}:${this.snapshot.tracks.map((track) => track.id).join('|')}`)
    const random = mulberry32(variationSeed)
    this.random = random
    this.snapshot = { ...this.snapshot, currentStep: -1, tracks: this.snapshot.tracks.map((track, voice) => {
      const spacing = 2 + Math.floor(random() * 7)
      const phase = Math.floor(random() * spacing)
      return {
        ...track,
        gain: 0.42 + random() * 0.48,
        rate: 0.5 + random() * 1.5,
        pan: random() * 1.8 - 0.9,
        delay: random() * 0.7,
        reverb: random() * 0.72,
        grain: random() > 0.48 ? random() * 0.82 : 0,
        steps: Array.from({ length: STEP_COUNT }, (_, step) => step < this.snapshot.sequenceLength && (step + phase + voice) % spacing === 0 || step < this.snapshot.sequenceLength && random() < 0.055 + this.snapshot.mutation * 0.08),
      }
    }) }
    this.publish()
  }

  updateTrack(id: string, patch: Partial<Pick<SynthPlantTrack, 'gain' | 'rate' | 'pan' | 'delay' | 'reverb' | 'grain' | 'enabled'>>) {
    this.snapshot = { ...this.snapshot, tracks: this.snapshot.tracks.map((track) => track.id === id ? { ...track, ...patch } : track) }
    const track = this.snapshot.tracks.find((entry) => entry.id === id)
    const runtime = this.runtimes.get(id)
    if (track && runtime && this.context) {
      runtime.source.playbackRate.setTargetAtTime(track.rate, this.context.currentTime, 0.05)
      runtime.panner.pan.setTargetAtTime(track.pan, this.context.currentTime, 0.05)
      runtime.delay.delayTime.setTargetAtTime(0.16 + track.delay * 0.42, this.context.currentTime, 0.06)
      runtime.delayWet.gain.setTargetAtTime(track.delay * 0.68, this.context.currentTime, 0.06)
      runtime.feedback.gain.setTargetAtTime(0.12 + track.delay * 0.58, this.context.currentTime, 0.06)
      runtime.reverbWet.gain.setTargetAtTime(track.reverb * 0.75, this.context.currentTime, 0.06)
      if (!track.enabled) runtime.gate.gain.setTargetAtTime(0, this.context.currentTime, 0.015)
    }
    this.publish()
  }

  toggleStep(trackId: string, step: number) {
    this.snapshot = { ...this.snapshot, tracks: this.snapshot.tracks.map((track) => track.id === trackId ? { ...track, steps: track.steps.map((active, index) => index === step ? !active : active) } : track) }
    this.publish()
  }

  private scheduleNext = () => {
    if (!this.snapshot.running || this.snapshot.paused) return
    const intervalMs = (60_000 / this.snapshot.bpm / 4) / this.snapshot.speed
    this.patternStep(intervalMs / 1000)
    this.timer = window.setTimeout(this.scheduleNext, intervalMs)
  }

  private patternStep(stepDuration: number) {
    if (!this.context) return
    const now = this.context.currentTime
    const currentStep = (this.snapshot.currentStep + 1) % this.snapshot.sequenceLength
    this.snapshot = { ...this.snapshot, currentStep }
    this.snapshot.tracks.forEach((track) => {
      const runtime = this.runtimes.get(track.id)
      if (!runtime) return
      const active = track.enabled && track.steps[currentStep]
      const accent = 0.72 + this.random() * 0.28 * this.snapshot.mutation
      runtime.gate.gain.cancelScheduledValues(now)
      runtime.gate.gain.setTargetAtTime(active ? track.gain * accent * (0.55 + this.snapshot.density * 0.45) : 0, now, 0.006)
      runtime.gate.gain.setTargetAtTime(0, now + stepDuration * 0.68, 0.018)
      if (active && track.grain > 0.01) this.emitGrains(runtime, track, now, stepDuration)
    })
    if (this.noiseGain) {
      const burst = currentStep % 4 === 2 ? 0.65 + this.random() * 0.55 : 0.035
      this.noiseGain.gain.setTargetAtTime(this.snapshot.noise * 0.22 * burst, now, 0.022)
    }
    this.publish()
  }

  private emitGrains(runtime: TrackRuntime, track: SynthPlantTrack, now: number, stepDuration: number) {
    if (!this.context) return
    const count = 1 + Math.floor(track.grain * 5)
    for (let index = 0; index < count; index += 1) {
      const source = this.context.createBufferSource()
      const envelope = this.context.createGain()
      const duration = 0.035 + track.grain * 0.13
      const start = now + index * Math.min(0.022, stepDuration / Math.max(2, count))
      source.buffer = runtime.buffer
      source.playbackRate.value = track.rate * (0.76 + this.random() * 0.5)
      envelope.gain.setValueAtTime(0, start)
      envelope.gain.linearRampToValueAtTime(track.gain * track.grain * 0.48, start + duration * 0.25)
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration)
      source.connect(envelope).connect(runtime.panner)
      const offset = runtime.buffer.duration ? this.random() * Math.max(0.001, runtime.buffer.duration - duration) : 0
      source.start(start, offset, Math.min(duration, runtime.buffer.duration || duration))
      source.stop(start + duration + 0.02)
    }
  }

  private createNoise(context: AudioContext) {
    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
    const data = buffer.getChannelData(0)
    for (let index = 0; index < data.length; index += 1) data[index] = this.random() * 2 - 1
    const source = context.createBufferSource()
    const filter = context.createBiquadFilter()
    const gain = context.createGain()
    source.buffer = buffer
    source.loop = true
    filter.type = 'bandpass'
    filter.frequency.value = 900
    filter.Q.value = 0.7
    gain.gain.value = this.snapshot.noise * 0.22
    source.connect(filter).connect(gain).connect(this.output!)
    source.start()
    this.noiseSource = source
    this.noiseGain = gain
  }

  private createReverbImpulse(context: AudioContext) {
    const duration = 2.4
    const impulse = context.createBuffer(2, context.sampleRate * duration, context.sampleRate)
    const random = mulberry32(hashString([...this.files.values()].map((file) => file.name).join('|')) ^ 0x9e3779b9)
    for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
      const data = impulse.getChannelData(channel)
      for (let index = 0; index < data.length; index += 1) data[index] = (random() * 2 - 1) * Math.pow(1 - index / data.length, 2.4)
    }
    return impulse
  }

  private publish() { this.listeners.forEach((listener) => listener()) }

  private isAudioFile(file: File) { return file.type.startsWith('audio/') || /\.(wav|wave|mp3|m4a|aac|aif|aiff|ogg|flac|webm)$/i.test(file.name) }

  private createTrack(file: File, slot: number, random: () => number): SynthPlantTrack {
    return {
      id: `${slot}:${file.name}:${file.size}:${file.lastModified}`,
      slot,
      name: file.name.replace(/\.[^.]+$/, ''),
      gain: 0.58 + random() * 0.18,
      rate: 0.86 + random() * 0.28,
      pan: random() * 1.2 - 0.6,
      delay: slot % 3 === 1 ? 0.18 : 0.04,
      reverb: slot % 2 ? 0.2 : 0.1,
      grain: slot % 3 === 2 ? 0.22 : 0,
      enabled: true,
      steps: Array.from({ length: STEP_COUNT }, (_, step) => step < 16 && step % Math.max(2, 4 + (slot % 3) * 2) === slot % 2),
    }
  }
}

export const synthPlantSource = new SynthPlantSource()
