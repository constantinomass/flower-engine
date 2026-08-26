import type { AudioSource } from '../../types/audio'
import { droneSource } from './DroneSource'
import { synthPlantSource } from './SynthPlantSource'

export interface PlantSynthEngineSnapshot {
  running: boolean
  synchronized: boolean
  activeSampler: boolean
  activeDrones: boolean
  lastEvent: string
}

class PlantSynthEngineSource implements AudioSource {
  readonly id = 'plant-synth-engine'
  readonly type = 'plant-synth' as const
  get label() { return `Plant Synth Engine · ${this.snapshot.synchronized ? 'synchronized' : 'free running'}` }

  private context?: AudioContext
  private output?: GainNode
  private listeners = new Set<() => void>()
  private snapshot: PlantSynthEngineSnapshot = { running: false, synchronized: true, activeSampler: false, activeDrones: false, lastEvent: 'ENGINE READY' }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot
  setSynchronized(synchronized: boolean) { this.snapshot = { ...this.snapshot, synchronized, lastEvent: synchronized ? 'PHASE LOCK ARMED' : 'FREE RUNNING' }; this.publish() }

  async start(context: AudioContext): Promise<void> {
    await this.stop()
    const activeSampler = synthPlantSource.getSnapshot().tracks.length > 0
    const activeDrones = droneSource.getSnapshot().channels.length > 0
    if (!activeSampler && !activeDrones) throw new Error('Plant Synth Engine needs sampler or drone audio')
    this.context = context
    await Promise.all([activeSampler ? synthPlantSource.prepare(context) : Promise.resolve(), activeDrones ? droneSource.prepare() : Promise.resolve()])
    if (this.snapshot.synchronized) {
      const startAt = context.currentTime + 0.55
      if (activeSampler) synthPlantSource.armStart(startAt)
      if (activeDrones) droneSource.armStart(startAt)
    }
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
    if (activeSampler) synthPlantSource.getAudioNode().connect(output)
    if (activeDrones) droneSource.getAudioNode().connect(output)
    this.output = output
    this.snapshot = { ...this.snapshot, running: true, activeSampler, activeDrones, lastEvent: this.snapshot.synchronized ? 'COMMON CLOCK START' : 'INDEPENDENT START' }
    this.publish()
  }

  async stop(): Promise<void> {
    this.output?.disconnect()
    this.output = undefined
    await Promise.all([synthPlantSource.stop(), droneSource.stop()])
    this.context = undefined
    if (this.snapshot.running) { this.snapshot = { ...this.snapshot, running: false, activeSampler: false, activeDrones: false, lastEvent: 'ENGINE STOPPED' }; this.publish() }
  }

  getAudioNode(): AudioNode { if (!this.output) throw new Error('Plant Synth Engine is not active'); return this.output }
  private publish() { this.listeners.forEach((listener) => listener()) }
}

export const plantSynthEngineSource = new PlantSynthEngineSource()
