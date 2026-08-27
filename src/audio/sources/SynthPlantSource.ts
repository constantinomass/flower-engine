import type { AudioSource } from '../../types/audio'
import { hashString, mulberry32 } from '../../utils/random'
import { decodeAudioFile, isSupportedAudioFile } from '../decoding/AudioFileDecoder'

const STEP_COUNT = 64
const MAX_SAMPLES = 6
const SCHEDULER_INTERVAL_MS = 25
const SCHEDULE_AHEAD_SECONDS = 0.12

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
  clockSource: 'internal' | 'ableton-midi'
  previewingSlots: number[]
  librarySize: number
}

interface TrackRuntime {
  buffer: AudioBuffer
  panner: StereoPannerNode
  delay: DelayNode
  delayWet: GainNode
  feedback: GainNode
  reverbSend: GainNode
}

export class SynthPlantSource implements AudioSource {
  readonly id = 'synthplant'
  readonly type = 'synthplant' as const
  get label() { return `Plant Synth · Step sampler · ${this.snapshot.tracks.length} samples` }

  private files = new Map<number, File>()
  private preparedBuffers = new Map<number, AudioBuffer>()
  private armedStartAt?: number
  private library: File[] = []
  private previews = new Map<number, { context: AudioContext; source: AudioBufferSourceNode; gain: GainNode }>()
  private output?: GainNode
  private limiter?: DynamicsCompressorNode
  private reverbInput?: GainNode
  private context?: AudioContext
  private runtimes = new Map<string, TrackRuntime>()
  private activeSources = new Set<AudioBufferSourceNode>()
  private activeTrackSources = new Map<string, AudioBufferSourceNode>()
  private noiseSource?: AudioBufferSourceNode
  private noiseGain?: GainNode
  private schedulerTimer?: number
  private visualTimers = new Set<number>()
  private nextStepTime = 0
  private schedulerStep = 0
  private random = mulberry32(1)
  private externalClock = false
  private listeners = new Set<() => void>()
  private snapshot: SynthPlantSnapshot = { running: false, paused: false, currentStep: -1, sequenceLength: 16, bpm: 108, tracks: [], master: 0.72, speed: 1, density: 0.86, mutation: 0.24, noise: 0.06, clockSource: 'internal', previewingSlots: [], librarySize: 0 }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot

  load(files: File[]) {
    this.stopPreviews()
    this.library = files.filter((file) => this.isAudioFile(file))
    this.preparedBuffers.clear()
    const accepted = this.library.slice(0, MAX_SAMPLES)
    this.files = new Map(accepted.map((file, slot) => [slot, file]))
    const random = mulberry32(hashString(accepted.map((file) => `${file.name}:${file.size}`).join('|')))
    this.random = random
    this.snapshot = { ...this.snapshot, currentStep: -1, librarySize: this.library.length, tracks: accepted.map((file, slot) => this.createTrack(file, slot, random)) }
    this.publish()
  }

  loadSlot(file: File, slot: number) {
    if (!this.isAudioFile(file) || slot < 0 || slot >= MAX_SAMPLES) return false
    this.stopPreview(slot)
    if (!this.library.some((entry) => this.sameFile(entry, file))) this.library.push(file)
    this.files.set(slot, file)
    this.preparedBuffers.delete(slot)
    const random = mulberry32(hashString(`${slot}:${file.name}:${file.size}`))
    this.random = random
    const tracks = this.snapshot.tracks.filter((track) => track.slot !== slot)
    const previous = this.snapshot.tracks.find((track) => track.slot === slot)
    const created = this.createTrack(file, slot, random)
    tracks.push(previous ? { ...created, gain: previous.gain, rate: previous.rate, pan: previous.pan, delay: previous.delay, reverb: previous.reverb, grain: previous.grain, enabled: previous.enabled, steps: previous.steps } : created)
    tracks.sort((a, b) => a.slot - b.slot)
    this.snapshot = { ...this.snapshot, currentStep: -1, librarySize: this.library.length, tracks }
    this.publish()
    return true
  }

  cycleSlot(slot: number, direction: -1 | 1): boolean {
    if (!this.library.length) return false
    const current = this.files.get(slot)
    const currentIndex = current ? this.library.findIndex((file) => this.sameFile(file, current)) : -1
    const nextIndex = (currentIndex + direction + this.library.length) % this.library.length
    return this.loadSlot(this.library[nextIndex], slot)
  }

  async playPreview(slot: number): Promise<void> {
    if (this.previews.has(slot)) return
    const file = this.files.get(slot)
    if (!file) return
    const context = new AudioContext({ latencyHint: 'interactive' })
    try {
      const buffer = this.preparedBuffers.get(slot) ?? await decodeAudioFile(context, file)
      this.preparedBuffers.set(slot, buffer)
      const source = context.createBufferSource()
      const gain = context.createGain()
      source.buffer = buffer
      gain.gain.value = 0.78
      source.connect(gain).connect(context.destination)
      source.onended = () => this.stopPreview(slot)
      this.previews.set(slot, { context, source, gain })
      this.snapshot = { ...this.snapshot, previewingSlots: [...this.previews.keys()] }
      this.publish()
      await context.resume()
      source.start()
    } catch {
      await context.close()
      this.stopPreview(slot)
    }
  }

  async togglePreview(slot: number): Promise<void> { if (this.previews.has(slot)) this.stopPreview(slot); else await this.playPreview(slot) }

  async prepare(context: AudioContext): Promise<void> {
    await Promise.all(this.snapshot.tracks.map(async (track) => {
      if (this.preparedBuffers.has(track.slot)) return
      const file = this.files.get(track.slot)
      if (file) this.preparedBuffers.set(track.slot, await decodeAudioFile(context, file))
    }))
  }

  armStart(time: number) { this.armedStartAt = time }

  async start(context: AudioContext): Promise<void> {
    if (!this.files.size) throw new Error('Synthplant needs at least one audio sample')
    this.stopPreviews()
    await this.stop()
    this.context = context
    this.output = context.createGain()
    this.output.gain.value = this.snapshot.master
    this.limiter = context.createDynamicsCompressor()
    this.limiter.threshold.value = -4
    this.limiter.knee.value = 8
    this.limiter.ratio.value = 12
    this.limiter.attack.value = 0.003
    this.limiter.release.value = 0.12
    this.output.connect(this.limiter)
    const reverbInput = context.createGain()
    const convolver = context.createConvolver()
    const reverbReturn = context.createGain()
    convolver.buffer = this.createReverbImpulse(context)
    reverbReturn.gain.value = 0.72
    reverbInput.connect(convolver).connect(reverbReturn).connect(this.output)
    this.reverbInput = reverbInput

    await this.prepare(context)
    const buffers = this.preparedBuffers
    this.snapshot.tracks.forEach((track) => {
      const buffer = buffers.get(track.slot)
      if (!buffer) return
      const panner = context.createStereoPanner()
      const dry = context.createGain()
      const delay = context.createDelay(2)
      const delayWet = context.createGain()
      const feedback = context.createGain()
      const reverbSend = context.createGain()
      panner.pan.value = track.pan
      dry.gain.value = 0.88
      delay.delayTime.value = this.syncedDelayTime(track.delay)
      delayWet.gain.value = track.delay * 0.56
      feedback.gain.value = 0.08 + track.delay * 0.48
      reverbSend.gain.value = track.reverb * 0.62
      panner.connect(dry).connect(this.output!)
      panner.connect(delay).connect(delayWet).connect(this.output!)
      delay.connect(feedback).connect(delay)
      panner.connect(reverbSend).connect(reverbInput)
      this.runtimes.set(track.id, { buffer, panner, delay, delayWet, feedback, reverbSend })
    })
    if (!this.runtimes.size) throw new Error('The selected samples could not be decoded by this browser')
    await context.resume()
    this.createNoise(context)
    this.snapshot = { ...this.snapshot, running: true, paused: false, currentStep: -1 }
    this.schedulerStep = 0
    // Leave enough time for AudioEngine to attach the analyser and destination
    // after decoding before the first scheduled sample begins.
    this.nextStepTime = Math.max(context.currentTime + 0.04, this.armedStartAt ?? context.currentTime + 0.12)
    this.armedStartAt = undefined
    if (!this.externalClock) this.runScheduler()
    this.publish()
  }

  pauseTransport() {
    if (!this.snapshot.running || this.snapshot.paused || !this.context || !this.output) return
    this.clearScheduler()
    this.stopActiveSources()
    this.output.gain.setTargetAtTime(0, this.context.currentTime, 0.015)
    this.snapshot = { ...this.snapshot, paused: true }
    this.publish()
  }

  resumeTransport() {
    if (!this.snapshot.running || !this.snapshot.paused || !this.context || !this.output) return
    this.output.gain.setTargetAtTime(this.snapshot.master, this.context.currentTime, 0.015)
    this.schedulerStep = (this.snapshot.currentStep + 1 + this.snapshot.sequenceLength) % this.snapshot.sequenceLength
    this.nextStepTime = this.context.currentTime + 0.06
    this.snapshot = { ...this.snapshot, paused: false }
    if (!this.externalClock) this.runScheduler()
    this.publish()
  }

  setExternalClock(enabled: boolean) {
    this.externalClock = enabled
    this.snapshot = { ...this.snapshot, clockSource: enabled ? 'ableton-midi' : 'internal' }
    if (this.snapshot.running && !this.snapshot.paused) {
      this.clearScheduler()
      if (!enabled) this.resyncClock()
    }
    this.publish()
  }

  receiveExternalClock(tick: number, bpm: number) {
    if (!this.externalClock || !this.context || !this.snapshot.running || this.snapshot.paused) return
    if (bpm > 20 && bpm < 400) this.snapshot = { ...this.snapshot, bpm }
    if ((tick - 1) % 6 !== 0) return
    const step = Math.floor(Math.max(0, tick - 1) / 6) % this.snapshot.sequenceLength
    this.scheduleStep(step, this.context.currentTime + 0.006)
  }

  receiveExternalTransport(type: 'start' | 'continue' | 'stop', tick = 0) {
    if (!this.externalClock || !this.snapshot.running) return
    if (type === 'stop') { this.pauseTransport(); return }
    if (this.snapshot.paused) this.resumeTransport()
    if (type === 'start') this.snapshot = { ...this.snapshot, currentStep: -1 }
    if (type === 'continue') this.snapshot = { ...this.snapshot, currentStep: Math.floor(tick / 6) % this.snapshot.sequenceLength }
    this.publish()
  }

  async stop(): Promise<void> {
    this.clearScheduler()
    this.stopActiveSources()
    try { this.noiseSource?.stop() } catch { /* already stopped */ }
    this.noiseSource = undefined
    this.noiseGain = undefined
    this.runtimes.clear()
    this.reverbInput?.disconnect()
    this.output?.disconnect()
    this.reverbInput = undefined
    this.output = undefined
    this.limiter?.disconnect()
    this.limiter = undefined
    this.context = undefined
    if (this.snapshot.running || this.snapshot.paused) {
      this.snapshot = { ...this.snapshot, running: false, paused: false, currentStep: -1 }
      this.publish()
    }
  }

  stopPreview(slot: number) {
    const preview = this.previews.get(slot)
    if (!preview) return
    preview.source.onended = null
    try { preview.source.stop() } catch { /* already stopped */ }
    preview.source.disconnect()
    preview.gain.disconnect()
    void preview.context.close()
    this.previews.delete(slot)
    this.snapshot = { ...this.snapshot, previewingSlots: [...this.previews.keys()] }
    this.publish()
  }

  private stopPreviews() { [...this.previews.keys()].forEach((slot) => this.stopPreview(slot)) }

  getAudioNode(): AudioNode {
    if (!this.limiter) throw new Error('Synthplant is not active')
    return this.limiter
  }

  setParameter(key: 'master' | 'speed' | 'density' | 'mutation' | 'noise', value: number) {
    const maximum = key === 'master' ? 1.25 : key === 'speed' ? 2 : 1
    const minimum = key === 'speed' ? 0.5 : 0
    value = Math.max(minimum, Math.min(maximum, value))
    this.snapshot = { ...this.snapshot, [key]: value }
    if (key === 'master' && this.output && this.context && !this.snapshot.paused) this.output.gain.setTargetAtTime(value, this.context.currentTime, 0.02)
    if (key === 'noise' && this.noiseGain && this.context) this.noiseGain.gain.setTargetAtTime(value * 0.18, this.context.currentTime, 0.04)
    if (key === 'speed') this.resyncClock()
    this.publish()
  }

  setBpm(value: number) {
    this.snapshot = { ...this.snapshot, bpm: Math.round(Math.max(40, Math.min(240, value))) }
    this.runtimes.forEach((runtime, id) => {
      const track = this.snapshot.tracks.find((entry) => entry.id === id)
      if (track) runtime.delay.delayTime.value = this.syncedDelayTime(track.delay)
    })
    this.resyncClock()
    this.publish()
  }

  alignToTempo(value: number, delayMs: number) {
    this.externalClock = false
    this.snapshot = { ...this.snapshot, clockSource: 'internal' }
    this.setBpm(value)
    if (!this.context || !this.snapshot.running || this.snapshot.paused) return
    this.clearScheduler()
    this.stopActiveSources()
    this.schedulerStep = 0
    this.nextStepTime = this.context.currentTime + Math.max(0.02, delayMs / 1000)
    this.snapshot = { ...this.snapshot, currentStep: -1 }
    this.runScheduler()
    this.publish()
  }

  setSequenceLength(value: number) {
    const sequenceLength = Math.round(Math.max(1, Math.min(STEP_COUNT, value)))
    this.schedulerStep %= sequenceLength
    this.snapshot = { ...this.snapshot, sequenceLength, currentStep: Math.min(this.snapshot.currentStep, sequenceLength - 1) }
    this.publish()
  }

  generateIndividualSettings() {
    const random = mulberry32(hashString(`${Date.now()}:${this.snapshot.tracks.map((track) => track.id).join('|')}`))
    this.random = random
    this.snapshot = { ...this.snapshot, currentStep: -1, tracks: this.snapshot.tracks.map((track, voice) => {
      const spacing = 2 + Math.floor(random() * 7)
      const phase = Math.floor(random() * spacing)
      return { ...track, gain: 0.42 + random() * 0.48, rate: 0.5 + random() * 1.5, pan: random() * 1.8 - 0.9, delay: random() * 0.7, reverb: random() * 0.72, grain: random() > 0.55 ? random() * 0.65 : 0,
        steps: Array.from({ length: STEP_COUNT }, (_, step) => step < this.snapshot.sequenceLength && ((step + phase + voice) % spacing === 0 || random() < 0.045 + this.snapshot.mutation * 0.06)) }
    }) }
    this.publish()
  }

  updateTrack(id: string, patch: Partial<Pick<SynthPlantTrack, 'gain' | 'rate' | 'pan' | 'delay' | 'reverb' | 'grain' | 'enabled'>>) {
    this.snapshot = { ...this.snapshot, tracks: this.snapshot.tracks.map((track) => track.id === id ? { ...track, ...patch } : track) }
    const track = this.snapshot.tracks.find((entry) => entry.id === id)
    const runtime = this.runtimes.get(id)
    if (track && runtime && this.context) {
      runtime.panner.pan.setTargetAtTime(track.pan, this.context.currentTime, 0.035)
      runtime.delay.delayTime.setTargetAtTime(this.syncedDelayTime(track.delay), this.context.currentTime, 0.04)
      runtime.delayWet.gain.setTargetAtTime(track.delay * 0.56, this.context.currentTime, 0.04)
      runtime.feedback.gain.setTargetAtTime(0.08 + track.delay * 0.48, this.context.currentTime, 0.04)
      runtime.reverbSend.gain.setTargetAtTime(track.reverb * 0.62, this.context.currentTime, 0.04)
    }
    this.publish()
  }

  toggleStep(trackId: string, step: number) {
    const track = this.snapshot.tracks.find((entry) => entry.id === trackId)
    if (track && step >= 0 && step < STEP_COUNT) this.setStep(trackId, step, !track.steps[step])
  }

  setStep(trackId: string, step: number, active: boolean) {
    if (step < 0 || step >= STEP_COUNT) return
    const track = this.snapshot.tracks.find((entry) => entry.id === trackId)
    if (!track || track.steps[step] === active) return
    this.snapshot = { ...this.snapshot, tracks: this.snapshot.tracks.map((entry) => entry.id === trackId ? { ...entry, steps: entry.steps.map((current, index) => index === step ? active : current) } : entry) }
    this.publish()
  }

  private runScheduler = () => {
    if (!this.context || !this.snapshot.running || this.snapshot.paused) return
    while (this.nextStepTime < this.context.currentTime + SCHEDULE_AHEAD_SECONDS) {
      const step = this.schedulerStep
      this.scheduleStep(step, this.nextStepTime)
      this.schedulerStep = (step + 1) % this.snapshot.sequenceLength
      this.nextStepTime += this.stepDuration()
    }
    this.schedulerTimer = window.setTimeout(this.runScheduler, SCHEDULER_INTERVAL_MS)
  }

  private scheduleStep(step: number, time: number) {
    if (!this.context) return
    this.snapshot.tracks.forEach((track) => {
      const runtime = this.runtimes.get(track.id)
      if (!runtime || !track.enabled || !track.steps[step]) return
      this.triggerSample(runtime, track, time)
      if (track.grain > 0.02) this.emitGrains(runtime, track, time)
    })
    if (this.noiseGain) {
      const burst = step % 4 === 2 ? 0.55 + this.random() * 0.35 : 0.02
      this.noiseGain.gain.setValueAtTime(this.snapshot.noise * 0.16 * burst, time)
      this.noiseGain.gain.setTargetAtTime(0, time + this.stepDuration() * 0.45, 0.018)
    }
    const delay = Math.max(0, (time - this.context.currentTime) * 1000)
    const timer = window.setTimeout(() => {
      this.visualTimers.delete(timer)
      if (!this.snapshot.running || this.snapshot.paused) return
      this.snapshot = { ...this.snapshot, currentStep: step }
      this.publish()
    }, delay)
    this.visualTimers.add(timer)
  }

  private triggerSample(runtime: TrackRuntime, track: SynthPlantTrack, time: number) {
    if (!this.context) return
    const previous = this.activeTrackSources.get(track.id)
    if (previous) { try { previous.stop(time) } catch { /* already stopped */ } }
    const source = this.context.createBufferSource()
    const envelope = this.context.createGain()
    const velocity = track.gain * (0.58 + this.snapshot.density * 0.42) * (0.88 + this.random() * 0.12 * this.snapshot.mutation)
    const duration = runtime.buffer.duration / Math.max(0.01, track.rate)
    source.buffer = runtime.buffer
    source.playbackRate.value = track.rate
    envelope.gain.setValueAtTime(0.0001, time)
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, velocity), time + 0.003)
    if (duration > 0.025) envelope.gain.setTargetAtTime(0.0001, time + Math.max(0.01, duration - 0.02), 0.008)
    source.connect(envelope).connect(runtime.panner)
    source.start(time)
    source.stop(time + duration + 0.03)
    this.trackSource(source, envelope, track.id)
  }

  private emitGrains(runtime: TrackRuntime, track: SynthPlantTrack, time: number) {
    if (!this.context) return
    const count = 1 + Math.floor(track.grain * 3)
    for (let index = 0; index < count; index += 1) {
      const source = this.context.createBufferSource()
      const envelope = this.context.createGain()
      const duration = 0.035 + track.grain * 0.09
      const start = time + index * 0.018
      source.buffer = runtime.buffer
      source.playbackRate.value = track.rate * (0.86 + this.random() * 0.28)
      envelope.gain.setValueAtTime(0.0001, start)
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, track.gain * track.grain * 0.3), start + duration * 0.2)
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration)
      source.connect(envelope).connect(runtime.panner)
      const offset = this.random() * Math.max(0.001, runtime.buffer.duration - duration)
      source.start(start, offset, Math.min(duration, runtime.buffer.duration))
      source.stop(start + duration + 0.02)
      this.trackSource(source, envelope)
    }
  }

  private trackSource(source: AudioBufferSourceNode, envelope: GainNode, trackId?: string) {
    if (this.activeSources.size >= 48) {
      const oldest = this.activeSources.values().next().value
      if (oldest) { try { oldest.stop() } catch { /* already stopped */ } }
    }
    this.activeSources.add(source)
    if (trackId) this.activeTrackSources.set(trackId, source)
    source.onended = () => {
      this.activeSources.delete(source)
      if (trackId && this.activeTrackSources.get(trackId) === source) this.activeTrackSources.delete(trackId)
      source.disconnect(); envelope.disconnect()
    }
  }

  private stopActiveSources() {
    this.activeSources.forEach((source) => { try { source.stop() } catch { /* already stopped */ } })
    this.activeSources.clear()
    this.activeTrackSources.clear()
  }

  private clearScheduler() {
    if (this.schedulerTimer) window.clearTimeout(this.schedulerTimer)
    this.schedulerTimer = undefined
    this.visualTimers.forEach((timer) => window.clearTimeout(timer))
    this.visualTimers.clear()
  }

  private resyncClock() {
    if (!this.context || !this.snapshot.running || this.snapshot.paused) return
    this.clearScheduler()
    this.schedulerStep = (this.snapshot.currentStep + 1 + this.snapshot.sequenceLength) % this.snapshot.sequenceLength
    this.nextStepTime = this.context.currentTime + 0.04
    this.runScheduler()
  }

  private stepDuration() { return 60 / this.snapshot.bpm / 4 / this.snapshot.speed }
  private syncedDelayTime(amount: number) { return this.stepDuration() * Math.max(1, Math.round(1 + amount * 3)) }

  private createNoise(context: AudioContext) {
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate)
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
    gain.gain.value = 0
    source.connect(filter).connect(gain).connect(this.output!)
    source.start()
    this.noiseSource = source
    this.noiseGain = gain
  }

  private createReverbImpulse(context: AudioContext) {
    const duration = 1.35
    const impulse = context.createBuffer(2, Math.floor(context.sampleRate * duration), context.sampleRate)
    const random = mulberry32(hashString([...this.files.values()].map((file) => file.name).join('|')) ^ 0x9e3779b9)
    for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
      const data = impulse.getChannelData(channel)
      for (let index = 0; index < data.length; index += 1) data[index] = (random() * 2 - 1) * Math.pow(1 - index / data.length, 2.8)
    }
    return impulse
  }

  private publish() { this.listeners.forEach((listener) => listener()) }
  private isAudioFile(file: File) { return isSupportedAudioFile(file) }
  private sameFile(a: File, b: File) { return a.name === b.name && a.size === b.size && a.lastModified === b.lastModified }

  private createTrack(file: File, slot: number, random: () => number): SynthPlantTrack {
    return { id: `${slot}:${file.name}:${file.size}:${file.lastModified}`, slot, name: file.name.replace(/\.[^.]+$/, ''), gain: 0.58 + random() * 0.18, rate: 0.86 + random() * 0.28, pan: random() * 1.2 - 0.6, delay: slot % 3 === 1 ? 0.18 : 0.04, reverb: slot % 2 ? 0.2 : 0.1, grain: slot % 3 === 2 ? 0.22 : 0, enabled: true,
      steps: Array.from({ length: STEP_COUNT }, (_, step) => step < 16 && step % Math.max(2, 4 + (slot % 3) * 2) === slot % 2) }
  }
}

export const synthPlantSource = new SynthPlantSource()
