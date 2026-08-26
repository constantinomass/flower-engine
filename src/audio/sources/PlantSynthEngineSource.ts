import type { AudioSource } from '../../types/audio'
import { droneSource } from './DroneSource'
import { synthPlantSource } from './SynthPlantSource'

export interface PlantSynthEngineSnapshot {
  running: boolean
  synchronized: boolean
  activeSampler: boolean
  activeDrones: boolean
  tempoBpm: number
  radarSync: boolean
  radarBpm: number
  latencyMs: number
  mix: number
  lastEvent: string
}

class PlantSynthEngineSource implements AudioSource {
  readonly id = 'plant-synth-engine'
  readonly type = 'plant-synth' as const
  get label() { return `Plant Synth Engine · ${this.snapshot.synchronized ? 'synchronized' : 'free running'}` }

  private context?: AudioContext
  private output?: GainNode
  private samplerGain?: GainNode
  private droneGain?: GainNode
  private pendingRadarDelayMs?: number
  private listeners = new Set<() => void>()
  private snapshot: PlantSynthEngineSnapshot = { running: false, synchronized: true, activeSampler: false, activeDrones: false, tempoBpm: 108, radarSync: false, radarBpm: 0, latencyMs: 0, mix: 0.5, lastEvent: 'ENGINE READY' }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot
  setSynchronized(synchronized: boolean) { this.snapshot = { ...this.snapshot, synchronized, lastEvent: synchronized ? 'PHASE LOCK ARMED' : 'FREE RUNNING' }; this.publish() }
  setTempo(value: number) {
    const tempoBpm = Math.round(Math.max(40, Math.min(240, value)))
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
  setLatencyMs(value: number) { this.snapshot = { ...this.snapshot, latencyMs: Math.round(Math.max(-250, Math.min(1000, value))) }; this.publish() }
  setMix(value: number) { this.snapshot = { ...this.snapshot, mix: Math.max(0, Math.min(1, value)) }; this.applyMix(); this.publish() }
  receiveRadarTempo(value: number) {
    if (!this.snapshot.radarSync) return
    const bpm = Math.round(Math.max(40, Math.min(240, value)))
    if (bpm === this.snapshot.radarBpm && bpm === this.snapshot.tempoBpm) return
    synthPlantSource.setExternalClock(false)
    synthPlantSource.setBpm(bpm)
    droneSource.setTempo(bpm)
    this.snapshot = { ...this.snapshot, tempoBpm: bpm, radarBpm: bpm, lastEvent: `RADAR FOLLOW · ${bpm} BPM` }
    this.publish()
  }
  alignToRadar(value: number, nextBeatDelayMs: number) {
    const bpm = Math.round(Math.max(40, Math.min(240, value)))
    const delayMs = Math.max(20, nextBeatDelayMs + this.snapshot.latencyMs)
    this.pendingRadarDelayMs = delayMs
    synthPlantSource.alignToTempo(bpm, delayMs)
    droneSource.alignToTempo(bpm, delayMs)
    this.snapshot = { ...this.snapshot, radarSync: true, radarBpm: bpm, tempoBpm: bpm, lastEvent: `RADAR PHASE · ${bpm} BPM · ${delayMs} MS` }
    this.publish()
  }

  async start(context: AudioContext): Promise<void> {
    await this.stop()
    const activeSampler = synthPlantSource.getSnapshot().tracks.length > 0
    const activeDrones = droneSource.getSnapshot().channels.length > 0
    if (!activeSampler && !activeDrones) throw new Error('Plant Synth Engine needs sampler or drone audio')
    this.context = context
    synthPlantSource.setBpm(this.snapshot.tempoBpm)
    droneSource.setTempo(this.snapshot.tempoBpm)
    await Promise.all([activeSampler ? synthPlantSource.prepare(context) : Promise.resolve(), activeDrones ? droneSource.prepare() : Promise.resolve()])
    if (this.snapshot.synchronized) {
      const startAt = context.currentTime + Math.max(0.04, (this.pendingRadarDelayMs ?? 550) / 1000)
      if (activeSampler) synthPlantSource.armStart(startAt)
      if (activeDrones) droneSource.armStart(startAt)
    }
    this.pendingRadarDelayMs = undefined
    try {
      await Promise.all([activeSampler ? synthPlantSource.start(context) : Promise.resolve(), activeDrones ? droneSource.start(context) : Promise.resolve()])
    } catch (error) {
      await Promise.allSettled([synthPlantSource.stop(), droneSource.stop()])
      this.context = undefined
      this.snapshot = { ...this.snapshot, running: false, activeSampler: false, activeDrones: false, lastEvent: 'START FAILED' }
      this.publish()
      throw error
    }
    const output = context.createGain()
    output.gain.value = activeSampler && activeDrones ? 0.78 : 0.92
    const samplerGain = context.createGain()
    const droneGain = context.createGain()
    samplerGain.connect(output)
    droneGain.connect(output)
    if (activeSampler) synthPlantSource.getAudioNode().connect(samplerGain)
    if (activeDrones) droneSource.getAudioNode().connect(droneGain)
    this.output = output
    this.samplerGain = samplerGain
    this.droneGain = droneGain
    this.snapshot = { ...this.snapshot, running: true, activeSampler, activeDrones, lastEvent: this.snapshot.synchronized ? 'COMMON CLOCK START' : 'INDEPENDENT START' }
    this.applyMix()
    this.publish()
  }

  async stop(): Promise<void> {
    this.output?.disconnect()
    this.samplerGain?.disconnect()
    this.droneGain?.disconnect()
    this.output = undefined
    this.samplerGain = undefined
    this.droneGain = undefined
    await Promise.all([synthPlantSource.stop(), droneSource.stop()])
    this.context = undefined
    if (this.snapshot.running) { this.snapshot = { ...this.snapshot, running: false, activeSampler: false, activeDrones: false, lastEvent: 'ENGINE STOPPED' }; this.publish() }
  }

  getAudioNode(): AudioNode { if (!this.output) throw new Error('Plant Synth Engine is not active'); return this.output }
  private applyMix() {
    if (!this.context) return
    const now = this.context.currentTime
    const samplerLevel = this.snapshot.activeDrones ? Math.cos(this.snapshot.mix * Math.PI * 0.5) : 1
    const droneLevel = this.snapshot.activeSampler ? Math.sin(this.snapshot.mix * Math.PI * 0.5) : 1
    this.samplerGain?.gain.setTargetAtTime(samplerLevel, now, 0.025)
    this.droneGain?.gain.setTargetAtTime(droneLevel, now, 0.025)
  }
  private publish() { this.listeners.forEach((listener) => listener()) }
}

export const plantSynthEngineSource = new PlantSynthEngineSource()
