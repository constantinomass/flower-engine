import { AudioEngine } from '../audio/audioEngine'
import type { AudioFrame, AudioSource, ReactiveVisualState } from '../types/audio'
import type { MusicClassification } from '../types/audio'
import { dormantReactiveState } from '../types/audio'
import type { AppEvents } from '../types/events'
import type { ListeningSession, PlantMind } from '../types/plant'
import { inferAesthetic, neutralAesthetic } from '../perception/aestheticModel'
import { classifyMusic } from '../perception/musicClassifier'
import { runGrowthCycle } from '../plant/growth/growthEngine'
import { metabolise } from '../plant/metabolism/metabolism'
import { createPlantMind } from '../plant/plantMind'
import { applyGrowth } from '../plant/morphology/applyGrowth'
import { simulateListeningHistory, type SimulationRequest } from '../plant/simulation/simulateListeningHistory'
import { PlantRepository } from '../storage/indexedDb/plantDatabase'
import { TypedEventBus } from '../utils/eventBus'
import { BiologicalClockScheduler } from '../plant/runtime/biologicalClocks'
import { resolvePlantBehaviourState, type PlantBehaviourState } from '../plant/runtime/plantStateMachine'

export interface AppSnapshot {
  plant: PlantMind
  feeding: boolean
  sourceLabel?: string
  error?: string
  debug: boolean
  lastFrame?: AudioFrame
  currentProposal?: string
  classification?: MusicClassification
  previewHours: number
  danceEnergy: number
  behaviourState: PlantBehaviourState
  revision: number
}

export class AudioPlantController {
  readonly bus = new TypedEventBus<AppEvents>()
  readonly audio = new AudioEngine(this.bus)
  private repository = new PlantRepository()
  private reactive: ReactiveVisualState = { ...dormantReactiveState }
  private listeners = new Set<() => void>()
  private snapshot: AppSnapshot
  private currentSession?: ListeningSession
  private sessionEnergy = 0
  private lastFrameAt = 0
  private lastNotifyAt = 0
  private lastGrowthAt = 0
  private saveTimer?: number
  private previewBase?: PlantMind
  private lastClassificationAt = 0
  private clocks = new BiologicalClockScheduler()

  constructor() {
    this.snapshot = { plant: createPlantMind(), feeding: false, debug: false, previewHours: 0, danceEnergy: 0, behaviourState: 'dormant', revision: 0 }
    this.bus.on('AUDIO_FRAME', this.onAudioFrame)
    this.bus.on('REACTIVE_STATE', (state) => { this.reactive = state })
    this.bus.on('GROWTH_TRIGGERED', (proposal) => { this.snapshot.currentProposal = proposal.type })
  }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot
  getReactive = () => this.reactive
  getAudioFrame = () => this.snapshot.lastFrame

  async initialise(): Promise<void> {
    try {
      const stored = await this.repository.load()
      if (stored) this.snapshot.plant = stored
      this.publish()
    } catch (error) {
      this.setError(error)
    }
  }

  async start(source: AudioSource): Promise<void> {
    try {
      if (this.previewBase) this.exitPreview()
      await this.audio.start(source)
      const now = new Date().toISOString()
      this.currentSession = { id: crypto.randomUUID(), sourceType: source.type, sourceLabel: source.label, startedAt: now, durationSeconds: 0, observationCount: 0, meanEnergy: 0 }
      this.sessionEnergy = 0
      this.snapshot.feeding = true
      this.snapshot.behaviourState = 'listening'
      this.snapshot.sourceLabel = source.label
      this.snapshot.error = undefined
      this.bus.emit('SESSION_STARTED', this.currentSession)
      this.publish()
    } catch (error) { this.setError(error) }
  }

  async addAudioLayer(source: AudioSource): Promise<void> {
    try {
      if (!this.audio.activeSource) { await this.start(source); return }
      await this.audio.addLayer(source)
      const sourceLabel = [this.audio.activeSource, ...this.audio.activeLayers].map((entry) => entry.label).join(' + ')
      this.snapshot.feeding = true
      this.snapshot.behaviourState = 'listening'
      this.snapshot.sourceLabel = sourceLabel
      this.snapshot.error = undefined
      if (this.currentSession) this.currentSession.sourceLabel = sourceLabel
      this.publish()
    } catch (error) { this.setError(error) }
  }

  async stopAudioLayer(id: string): Promise<void> {
    await this.audio.removeLayer(id)
    const sourceLabel = [this.audio.activeSource, ...this.audio.activeLayers].filter(Boolean).map((entry) => entry!.label).join(' + ')
    this.snapshot.sourceLabel = sourceLabel || undefined
    this.publish()
  }

  hasAudioLayer(id: string): boolean { return this.audio.hasLayer(id) }

  async stop(): Promise<void> {
    await this.audio.stop()
    if (this.currentSession) {
      this.currentSession.endedAt = new Date().toISOString()
      this.currentSession.meanEnergy = this.currentSession.observationCount ? this.sessionEnergy / this.currentSession.observationCount : 0
      if (this.currentSession.durationSeconds > 1) this.snapshot.plant.listeningHistory.push(this.currentSession)
      this.bus.emit('SESSION_ENDED', this.currentSession)
    }
    this.currentSession = undefined
    this.snapshot.feeding = false
    this.snapshot.behaviourState = 'idle'
    this.snapshot.sourceLabel = undefined
    await this.save()
    this.publish()
  }

  setDebug(debug: boolean): void { this.snapshot.debug = debug; this.publish() }

  simulate(request: SimulationRequest): void {
    simulateListeningHistory(this.snapshot.plant, request)
    this.snapshot.currentProposal = 'simulation complete'
    void this.save()
    this.publish()
  }

  previewGrowth(deltaHours: number): void {
    this.previewBase ??= structuredClone(this.snapshot.plant)
    const hours = Math.max(-500, Math.min(500, this.snapshot.previewHours + deltaHours))
    const preview = structuredClone(this.previewBase)
    if (hours > 0) simulateListeningHistory(preview, { days: 1, minutesPerDay: hours * 60, aestheticProfile: neutralAesthetic(), energy: 0.56 })
    if (hours < 0) this.deAgePreview(preview, Math.abs(hours))
    this.snapshot.plant = preview
    this.snapshot.previewHours = hours
    this.snapshot.currentProposal = hours ? `preview ${hours > 0 ? '+' : '−'}${Math.abs(hours)}h` : 'preview baseline'
    this.publish()
  }

  private deAgePreview(plant: PlantMind, hours: number): void {
    const removable = Math.min(plant.phenotype.nodes.length - 2, Math.max(0, Math.ceil(hours / 8)))
    const keepCount = Math.max(2, plant.phenotype.nodes.length - removable)
    const kept = plant.phenotype.nodes.slice(0, keepCount)
    const ids = new Set(kept.map((node) => node.id))
    plant.phenotype.nodes = kept.map((node) => ({ ...node, children: node.children.filter((id) => ids.has(id)) }))
    plant.phenotype.revision += 1
    plant.audioSeconds = Math.max(0, plant.audioSeconds - hours * 3600)
    plant.ageSeconds = Math.max(0, plant.ageSeconds - hours * 3600)
    plant.metabolism.complexity = Math.max(0.04, plant.metabolism.complexity - removable * 0.012)
    plant.metabolism.memoryDepth = Math.max(0, plant.metabolism.memoryDepth - removable * 0.004)
    plant.updatedAt = new Date().toISOString()
  }

  exitPreview(): void {
    if (this.previewBase) this.snapshot.plant = this.previewBase
    this.previewBase = undefined
    this.snapshot.previewHours = 0
    this.snapshot.currentProposal = undefined
    this.publish()
  }

  triggerDanceBloom(score: number): boolean {
    const plant = this.snapshot.plant
    plant.metabolism.growthEnergy += 0.4
    const aesthetic = neutralAesthetic()
    aesthetic.humanMechanical = -1
    aesthetic.staticEvolving = 1
    const proposal = { type: 'flower' as const, probability: 1, energyCost: 0.35, phenotypeParameters: { luminosity: score }, musicalCause: ['human movement', 'dance energy'] }
    const node = applyGrowth(plant, proposal, { sessionId: this.currentSession?.id, aesthetic, energy: score, durationSeconds: 0 })
    this.snapshot.danceEnergy = score
    if (!node) { this.publish(); return false }
    plant.memories.push({ id: crypto.randomUUID(), kind: 'morphological', createdAt: new Date().toISOString(), significance: 0.9, description: 'Bloom formed in response to human dance', sessionIds: this.currentSession ? [this.currentSession.id] : [] })
    this.bus.emit('GROWTH_COMPLETED', node)
    this.scheduleSave()
    this.publish()
    return true
  }

  async reset(): Promise<void> {
    await this.stop()
    await this.repository.clear()
    this.snapshot.plant = createPlantMind()
    this.snapshot.currentProposal = undefined
    this.publish()
  }

  private onAudioFrame = (frame: AudioFrame): void => {
    const now = performance.now()
    const delta = this.lastFrameAt ? Math.min(0.1, (now - this.lastFrameAt) / 1000) : 1 / 45
    this.lastFrameAt = now
    const plant = this.snapshot.plant
    const clockTicks = this.clocks.advance(delta)
    plant.metabolism = metabolise(plant.metabolism, frame, delta)
    plant.audioSeconds += delta
    plant.ageSeconds += delta
    plant.updatedAt = new Date().toISOString()
    this.snapshot.lastFrame = frame
    if (clockTicks.some((tick) => tick.clock === 'meso')) this.snapshot.behaviourState = resolvePlantBehaviourState({
      receivingAudio: true,
      silenceSeconds: 0,
      energy: frame.semantic.overallEnergy,
      transientStrength: frame.semantic.transientStrength,
      growthReady: plant.metabolism.growthEnergy >= 0.48,
      bloomReady: this.snapshot.currentProposal === 'flower',
      stress: frame.semantic.spectralFlux * frame.flatness,
    })
    if (now - this.lastClassificationAt > 1200) {
      this.snapshot.classification = classifyMusic(frame)
      this.lastClassificationAt = now
    }
    if (this.currentSession) {
      this.currentSession.durationSeconds += delta
      this.currentSession.observationCount += 1
      this.sessionEnergy += frame.rms
    }
    if (plant.metabolism.growthEnergy >= 0.48 && now - this.lastGrowthAt > 8000) {
      const aesthetic = inferAesthetic(frame)
      if (runGrowthCycle(plant, { sessionId: this.currentSession?.id, aesthetic, energy: frame.rms, durationSeconds: this.currentSession?.durationSeconds ?? 0 }, this.bus)) {
        this.lastGrowthAt = now
        this.scheduleSave()
      }
    }
    if (now - this.lastNotifyAt > 750) { this.lastNotifyAt = now; this.publish() }
  }

  private scheduleSave(): void {
    if (this.saveTimer) window.clearTimeout(this.saveTimer)
    this.saveTimer = window.setTimeout(() => void this.save(), 500)
  }

  private async save(): Promise<void> {
    await this.repository.save(this.snapshot.plant)
    this.bus.emit('PLANT_SAVED', this.snapshot.plant)
  }

  private setError(error: unknown): void {
    this.snapshot.error = error instanceof Error ? error.message : String(error)
    this.snapshot.feeding = false
    this.publish()
  }

  private publish(): void {
    this.snapshot = { ...this.snapshot, revision: this.snapshot.revision + 1 }
    this.listeners.forEach((listener) => listener())
  }
}

export const controller = new AudioPlantController()
export const defaultSimulation = () => ({ days: 30, minutesPerDay: 90, aestheticProfile: neutralAesthetic(), energy: 0.55 })
