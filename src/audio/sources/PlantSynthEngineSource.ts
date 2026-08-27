import type { AudioSource } from '../../types/audio'
import { droneSource } from './DroneSource'
import { synthPlantSource } from './SynthPlantSource'

export type PlantSynthModule = 'sampler' | 'drone'

export interface PlantSynthEngineSnapshot {
  running: boolean
  synchronized: boolean
  activeSampler: boolean
  activeDrones: boolean
  samplerLevel: number
  droneLevel: number
  tempoBpm: number
  radarSync: boolean
  radarBpm: number
  latencyMs: number
  lastEvent: string
}

export interface PlantSynthMeterSnapshot {
  sampler: number
  drone: number
  master: number
  samplerClip: boolean
  droneClip: boolean
  masterClip: boolean
  limiterReduction: number
}

const clamp = (value: number, minimum = 0, maximum = 1) => Math.max(minimum, Math.min(maximum, value))

class PlantSynthEngineSource implements AudioSource {
  readonly id = 'plant-synth-engine'
  readonly type = 'plant-synth' as const
  get label() { return `Plant Synth Engine · ${this.snapshot.synchronized ? 'synchronized' : 'free running'}` }

  private context?: AudioContext
  private output?: GainNode
  private masterInput?: GainNode
  private limiter?: DynamicsCompressorNode
  private samplerGain?: GainNode
  private droneGain?: GainNode
  private samplerMeter?: AnalyserNode
  private droneMeter?: AnalyserNode
  private masterMeter?: AnalyserNode
  private samplerMeterData = new Float32Array(256)
  private droneMeterData = new Float32Array(256)
  private masterMeterData = new Float32Array(256)
  private clipUntil = { sampler: 0, drone: 0, master: 0 }
  private meterState: PlantSynthMeterSnapshot = { sampler: 0, drone: 0, master: 0, samplerClip: false, droneClip: false, masterClip: false, limiterReduction: 0 }
  private requestedModule: PlantSynthModule = 'sampler'
  private pendingRadarDelayMs?: number
  private syncOrigin = 0
  private listeners = new Set<() => void>()
  private snapshot: PlantSynthEngineSnapshot = {
    running: false,
    synchronized: true,
    activeSampler: false,
    activeDrones: false,
    samplerLevel: 0.82,
    droneLevel: 0.72,
    tempoBpm: 108,
    radarSync: false,
    radarBpm: 0,
    latencyMs: 0,
    lastEvent: 'ENGINE READY',
  }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot

  requestModule(module: PlantSynthModule) { this.requestedModule = module }
  setSynchronized(synchronized: boolean) { this.snapshot = { ...this.snapshot, synchronized, lastEvent: synchronized ? 'PHASE LOCK ARMED' : 'FREE RUNNING' }; this.publish() }
  setTempo(value: number) {
    const tempoBpm = Math.round(clamp(value, 40, 240))
    synthPlantSource.setExternalClock(false)
    synthPlantSource.setBpm(tempoBpm)
    droneSource.setTempo(tempoBpm)
    this.snapshot = { ...this.snapshot, tempoBpm, lastEvent: `INTERNAL TEMPO · ${tempoBpm} BPM` }
    this.publish()
  }
  setRadarSync(radarSync: boolean) {
    this.snapshot = { ...this.snapshot, radarSync, radarBpm: radarSync ? 0 : this.snapshot.radarBpm, lastEvent: radarSync ? 'RADAR SYNC ARMED' : 'RADAR SYNC RELEASED' }
    this.publish()
  }
  setLatencyMs(value: number) { this.snapshot = { ...this.snapshot, latencyMs: Math.round(clamp(value, -250, 1000)) }; this.publish() }
  setChannelLevel(module: PlantSynthModule, value: number) {
    const level = clamp(value, 0, 1.25)
    this.snapshot = module === 'sampler' ? { ...this.snapshot, samplerLevel: level } : { ...this.snapshot, droneLevel: level }
    const gain = module === 'sampler' ? this.samplerGain : this.droneGain
    if (gain && this.context) gain.gain.setTargetAtTime(level, this.context.currentTime, 0.018)
    this.publish()
  }
  receiveRadarTempo(value: number) {
    if (!this.snapshot.radarSync) return
    const bpm = Math.round(clamp(value, 40, 240))
    if (bpm === this.snapshot.radarBpm && bpm === this.snapshot.tempoBpm) return
    synthPlantSource.setExternalClock(false)
    synthPlantSource.setBpm(bpm)
    droneSource.setTempo(bpm)
    this.snapshot = { ...this.snapshot, tempoBpm: bpm, radarBpm: bpm, lastEvent: `RADAR FOLLOW · ${bpm} BPM` }
    this.publish()
  }
  alignToRadar(value: number, nextBeatDelayMs: number) {
    const bpm = Math.round(clamp(value, 40, 240))
    const delayMs = Math.max(20, nextBeatDelayMs + this.snapshot.latencyMs)
    this.pendingRadarDelayMs = delayMs
    synthPlantSource.alignToTempo(bpm, delayMs)
    droneSource.alignToTempo(bpm, delayMs)
    this.snapshot = { ...this.snapshot, radarSync: true, radarBpm: bpm, tempoBpm: bpm, lastEvent: `RADAR PHASE · ${bpm} BPM · ${delayMs} MS` }
    this.publish()
  }

  async start(context: AudioContext): Promise<void> {
    await this.stop()
    if (!this.hasMaterial(this.requestedModule)) throw new Error(`${this.requestedModule === 'sampler' ? 'Step sampler' : 'Drone bank'} needs audio`)
    this.context = context
    this.createMixer(context)
    synthPlantSource.setBpm(this.snapshot.tempoBpm)
    droneSource.setTempo(this.snapshot.tempoBpm)
    const startAt = this.synchronizedStartTime()
    this.syncOrigin = startAt
    try {
      await this.startModuleSource(this.requestedModule, startAt)
    } catch (error) {
      await this.stop()
      this.snapshot = { ...this.snapshot, lastEvent: 'MODULE START FAILED' }
      this.publish()
      throw error
    }
    this.snapshot = {
      ...this.snapshot,
      running: true,
      activeSampler: this.requestedModule === 'sampler',
      activeDrones: this.requestedModule === 'drone',
      lastEvent: `${this.requestedModule === 'sampler' ? 'STEP SAMPLER' : 'DRONE BANK'} PLAYING`,
    }
    this.publish()
  }

  async playModule(module: PlantSynthModule): Promise<boolean> {
    if (!this.context || !this.output || !this.hasMaterial(module)) return false
    if (module === 'sampler' ? this.snapshot.activeSampler : this.snapshot.activeDrones) return true
    try {
      await this.startModuleSource(module, this.synchronizedStartTime(true))
      this.snapshot = {
        ...this.snapshot,
        running: true,
        activeSampler: module === 'sampler' ? true : this.snapshot.activeSampler,
        activeDrones: module === 'drone' ? true : this.snapshot.activeDrones,
        lastEvent: `${module === 'sampler' ? 'STEP SAMPLER' : 'DRONE BANK'} ADDED TO MIX`,
      }
      this.publish()
      return true
    } catch {
      this.snapshot = { ...this.snapshot, lastEvent: 'MODULE START FAILED' }
      this.publish()
      return false
    }
  }

  async stopModule(module: PlantSynthModule): Promise<void> {
    if (module === 'sampler') await synthPlantSource.stop()
    else await droneSource.stop()
    this.snapshot = {
      ...this.snapshot,
      running: module === 'sampler' ? this.snapshot.activeDrones : this.snapshot.activeSampler,
      activeSampler: module === 'sampler' ? false : this.snapshot.activeSampler,
      activeDrones: module === 'drone' ? false : this.snapshot.activeDrones,
      lastEvent: `${module === 'sampler' ? 'STEP SAMPLER' : 'DRONE BANK'} STOPPED`,
    }
    this.publish()
  }

  async stop(): Promise<void> {
    await Promise.all([synthPlantSource.stop(), droneSource.stop()])
    this.samplerGain?.disconnect()
    this.droneGain?.disconnect()
    this.samplerMeter?.disconnect()
    this.droneMeter?.disconnect()
    this.masterMeter?.disconnect()
    this.masterInput?.disconnect()
    this.limiter?.disconnect()
    this.output?.disconnect()
    this.samplerGain = undefined
    this.droneGain = undefined
    this.samplerMeter = undefined
    this.droneMeter = undefined
    this.masterMeter = undefined
    this.masterInput = undefined
    this.limiter = undefined
    this.output = undefined
    this.context = undefined
    this.syncOrigin = 0
    this.clipUntil = { sampler: 0, drone: 0, master: 0 }
    this.meterState = { sampler: 0, drone: 0, master: 0, samplerClip: false, droneClip: false, masterClip: false, limiterReduction: 0 }
    if (this.snapshot.running || this.snapshot.activeSampler || this.snapshot.activeDrones) {
      this.snapshot = { ...this.snapshot, running: false, activeSampler: false, activeDrones: false, lastEvent: 'ENGINE STOPPED' }
      this.publish()
    }
  }

  getAudioNode(): AudioNode { if (!this.output) throw new Error('Plant Synth Engine is not active'); return this.output }

  getMeters(): PlantSynthMeterSnapshot {
    if (!this.context) return this.meterState
    const release = (next: number, previous: number) => next >= previous ? next : previous * 0.86 + next * 0.14
    const sampler = release(this.readMeter(this.samplerMeter, this.samplerMeterData), this.meterState.sampler)
    const drone = release(this.readMeter(this.droneMeter, this.droneMeterData), this.meterState.drone)
    const master = release(this.readMeter(this.masterMeter, this.masterMeterData), this.meterState.master)
    const now = performance.now()
    if (sampler >= 0.985) this.clipUntil.sampler = now + 900
    if (drone >= 0.985) this.clipUntil.drone = now + 900
    if (master >= 0.985) this.clipUntil.master = now + 900
    this.meterState = {
      sampler,
      drone,
      master,
      samplerClip: now < this.clipUntil.sampler,
      droneClip: now < this.clipUntil.drone,
      masterClip: now < this.clipUntil.master,
      limiterReduction: Math.max(0, -(this.limiter?.reduction ?? 0)),
    }
    return this.meterState
  }

  private createMixer(context: AudioContext) {
    const samplerGain = context.createGain()
    const droneGain = context.createGain()
    const samplerMeter = context.createAnalyser()
    const droneMeter = context.createAnalyser()
    const masterInput = context.createGain()
    const masterMeter = context.createAnalyser()
    const limiter = context.createDynamicsCompressor()
    const output = context.createGain()
    samplerGain.gain.value = this.snapshot.samplerLevel
    droneGain.gain.value = this.snapshot.droneLevel
    samplerMeter.fftSize = 256
    droneMeter.fftSize = 256
    masterMeter.fftSize = 256
    ;[samplerMeter, droneMeter, masterMeter].forEach((meter) => { meter.smoothingTimeConstant = 0.45 })
    masterInput.gain.value = 0.9
    limiter.threshold.value = -3
    limiter.knee.value = 2
    limiter.ratio.value = 20
    limiter.attack.value = 0.002
    limiter.release.value = 0.14
    output.gain.value = 0.96
    samplerGain.connect(samplerMeter).connect(masterInput)
    droneGain.connect(droneMeter).connect(masterInput)
    masterInput.connect(masterMeter).connect(limiter).connect(output)
    this.samplerGain = samplerGain
    this.droneGain = droneGain
    this.samplerMeter = samplerMeter
    this.droneMeter = droneMeter
    this.masterInput = masterInput
    this.masterMeter = masterMeter
    this.limiter = limiter
    this.output = output
  }

  private async startModuleSource(module: PlantSynthModule, startAt: number) {
    if (!this.context) throw new Error('Mixer is not ready')
    if (module === 'sampler') {
      await synthPlantSource.prepare(this.context)
      synthPlantSource.armStart(startAt)
      await synthPlantSource.start(this.context)
      synthPlantSource.getAudioNode().connect(this.samplerGain!)
    } else {
      await droneSource.prepare()
      droneSource.armStart(startAt)
      await droneSource.start(this.context)
      droneSource.getAudioNode().connect(this.droneGain!)
    }
  }

  private synchronizedStartTime(addedModule = false) {
    if (!this.context) return 0
    if (!this.snapshot.synchronized) return this.context.currentTime + 0.04
    if (!addedModule || !this.syncOrigin) {
      const startAt = this.context.currentTime + Math.max(0.04, (this.pendingRadarDelayMs ?? 420) / 1000)
      this.pendingRadarDelayMs = undefined
      return startAt
    }
    const stepPeriod = 60 / this.snapshot.tempoBpm / 4
    const elapsed = Math.max(0, this.context.currentTime - this.syncOrigin)
    return this.syncOrigin + (Math.floor(elapsed / stepPeriod) + 2) * stepPeriod
  }

  private hasMaterial(module: PlantSynthModule) {
    return module === 'sampler' ? synthPlantSource.getSnapshot().tracks.length > 0 : droneSource.getSnapshot().channels.length > 0
  }

  private readMeter(analyser: AnalyserNode | undefined, data: Float32Array<ArrayBuffer>) {
    if (!analyser) return 0
    analyser.getFloatTimeDomainData(data)
    let peak = 0
    let squared = 0
    for (const sample of data) { const absolute = Math.abs(sample); peak = Math.max(peak, absolute); squared += sample * sample }
    const rms = Math.sqrt(squared / data.length)
    return clamp(Math.max(peak, rms * 2.25), 0, 1.2)
  }

  private publish() { this.listeners.forEach((listener) => listener()) }
}

export const plantSynthEngineSource = new PlantSynthEngineSource()
