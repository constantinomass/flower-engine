import { AudioEngine } from '../audio/audioEngine'
import type { AudioFrame, AudioSource, MusicCategory, MusicClassification, ReactiveVisualState } from '../types/audio'
import { dormantReactiveState } from '../types/audio'
import type { AppEvents } from '../types/events'
import type { AestheticVector, ListeningSession, PlantMind } from '../types/plant'
import { inferAesthetic, neutralAesthetic } from '../perception/aestheticModel'
import { classifyMusic } from '../perception/musicClassifier'
import { runGrowthCycle } from '../plant/growth/growthEngine'
import { metabolise } from '../plant/metabolism/metabolism'
import { createPlantMind } from '../plant/plantMind'
import { simulateListeningHistory, type SimulationRequest } from '../plant/simulation/simulateListeningHistory'
import { PlantRepository } from '../storage/indexedDb/plantDatabase'
import { TypedEventBus } from '../utils/eventBus'
import { BiologicalClockScheduler } from '../plant/runtime/biologicalClocks'
import { resolvePlantBehaviourState, type PlantBehaviourState } from '../plant/runtime/plantStateMachine'
import type { RecognitionResult } from '../features/musicRecognition/RecognitionResult'

const musicCategories: MusicCategory[] = ['ambient', 'rhythmic-electronic', 'organic-acoustic', 'noise-industrial', 'melodic-tonal']
const emptyAffinities = (): Record<MusicCategory, number> => ({ ambient: 0, 'rhythmic-electronic': 0, 'organic-acoustic': 0, 'noise-industrial': 0, 'melodic-tonal': 0 })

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
  behaviourState: PlantBehaviourState
  revision: number
}

export type TimelineProjectionProfile = 'established' | 'exploratory' | 'specialized'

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
  private sessionAffinitySums = emptyAffinities()
  private sessionClassificationSamples = 0
  private sessionTagCounts = new Map<string, number>()
  private clocks = new BiologicalClockScheduler()
  private recognitionFlashAt = 0

  constructor() {
    this.snapshot = { plant: createPlantMind(), feeding: false, debug: false, previewHours: 0, behaviourState: 'dormant', revision: 0 }
    this.bus.on('AUDIO_FRAME', this.onAudioFrame)
    this.bus.on('REACTIVE_STATE', (state) => { this.reactive = state })
    this.bus.on('GROWTH_TRIGGERED', (proposal) => { this.snapshot.currentProposal = proposal.type })
    this.bus.on('music:recognised', this.onMusicRecognised)
  }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot
  getReactive = () => {
    const elapsed = performance.now() - this.recognitionFlashAt
    if (elapsed < 0 || elapsed >= 1600) return this.reactive
    const recognitionPulse = Math.pow(1 - elapsed / 1600, 1.7)
    return {
      ...this.reactive,
      pulse: Math.min(1, this.reactive.pulse + recognitionPulse * 0.28),
      luminosity: Math.min(1, this.reactive.luminosity + recognitionPulse * 0.42),
      bloom: Math.min(1, this.reactive.bloom + recognitionPulse * 0.18),
    }
  }
  getAudioFrame = () => this.snapshot.lastFrame
  getCurrentSessionId = () => this.currentSession?.id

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
      if (this.currentSession) {
        this.finaliseCurrentSession()
        await this.save()
      }
      await this.audio.start(source)
      const now = new Date().toISOString()
      this.currentSession = { id: crypto.randomUUID(), sourceType: source.type, sourceLabel: source.label, startedAt: now, durationSeconds: 0, observationCount: 0, meanEnergy: 0 }
      this.sessionEnergy = 0
      this.sessionAffinitySums = emptyAffinities()
      this.sessionClassificationSamples = 0
      this.sessionTagCounts.clear()
      this.snapshot.feeding = true
      this.snapshot.behaviourState = 'listening'
      this.snapshot.sourceLabel = source.label
      this.snapshot.lastFrame = undefined
      this.snapshot.classification = undefined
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
    this.finaliseCurrentSession()
    this.snapshot.feeding = false
    this.snapshot.behaviourState = 'idle'
    this.snapshot.sourceLabel = undefined
    await this.save()
    this.publish()
  }

  private finaliseCurrentSession(): void {
    if (!this.currentSession) return
    this.currentSession.endedAt = new Date().toISOString()
    this.currentSession.meanEnergy = this.currentSession.observationCount ? this.sessionEnergy / this.currentSession.observationCount : 0
    this.currentSession.classification = this.aggregateSessionClassification() ?? this.snapshot.classification
    if (this.currentSession.classification) this.snapshot.classification = this.currentSession.classification
    if (this.snapshot.lastFrame) this.currentSession.aesthetic = inferAesthetic(this.snapshot.lastFrame)
    if (this.currentSession.durationSeconds > 1) (this.previewBase ?? this.snapshot.plant).listeningHistory.push(this.currentSession)
    this.bus.emit('SESSION_ENDED', this.currentSession)
    this.currentSession = undefined
  }

  private aggregateSessionClassification(): MusicClassification | undefined {
    if (!this.sessionClassificationSamples) return undefined
    const affinities = emptyAffinities()
    musicCategories.forEach((category) => { affinities[category] = this.sessionAffinitySums[category] / this.sessionClassificationSamples })
    const ranked = [...musicCategories].sort((a, b) => affinities[b] - affinities[a])
    const separation = affinities[ranked[0]] - affinities[ranked[1]]
    const category = separation < 0.08 ? 'hybrid' as const : ranked[0]
    const tags = [...this.sessionTagCounts].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([tag]) => tag)
    return { category, confidence: Math.min(1, 0.38 + separation * 1.8), tags, affinities }
  }

  setDebug(debug: boolean): void { this.snapshot.debug = debug; this.publish() }

  simulate(request: SimulationRequest): void {
    if (this.previewBase) this.exitPreview()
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

  previewTimeline(hoursFromNow: number, profile: TimelineProjectionProfile = 'established'): void {
    const hours = Math.round(Math.max(-720, Math.min(720, hoursFromNow)))
    if (!hours) { this.exitPreview(); return }
    this.previewBase ??= structuredClone(this.snapshot.plant)
    const preview = structuredClone(this.previewBase)
    if (hours < 0) this.reconstructPastFormation(preview, Math.abs(hours))
    else this.projectFutureFormation(preview, hours, profile)
    this.snapshot.plant = preview
    this.snapshot.previewHours = hours
    this.snapshot.currentProposal = hours < 0 ? `historical formation · ${Math.abs(hours)}h ago` : `${profile} projection · +${hours}h`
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

  private reconstructPastFormation(plant: PlantMind, hours: number): void {
    const reference = Number.isFinite(Date.parse(plant.updatedAt)) ? Date.parse(plant.updatedAt) : Date.now()
    const cutoff = reference - hours * 3600_000
    let kept = plant.phenotype.nodes.filter((node) => !node.provenance || Date.parse(node.provenance.createdAt) <= cutoff)
    let ids = new Set(kept.map((node) => node.id))
    // A child cannot survive earlier than its parent. This also protects older
    // save files whose provenance may be incomplete.
    while (kept.some((node) => node.parentId && !ids.has(node.parentId))) {
      kept = kept.filter((node) => !node.parentId || ids.has(node.parentId))
      ids = new Set(kept.map((node) => node.id))
    }
    const removed = plant.phenotype.nodes.length - kept.length
    plant.phenotype.nodes = kept.map((node) => ({ ...node, children: node.children.filter((id) => ids.has(id)) }))
    plant.phenotype.revision += 1
    plant.memories = plant.memories.filter((memory) => Date.parse(memory.createdAt) <= cutoff)
    plant.listeningHistory = plant.listeningHistory.filter((session) => Date.parse(session.startedAt) <= cutoff)
    plant.ageSeconds = Math.max(0, plant.ageSeconds - hours * 3600)
    plant.audioSeconds = Math.max(0, plant.audioSeconds - hours * 300)
    plant.metabolism.complexity = Math.max(0.04, plant.metabolism.complexity - removed * 0.012)
    plant.metabolism.memoryDepth = Math.max(0, plant.metabolism.memoryDepth - removed * 0.004)
    plant.updatedAt = new Date(cutoff).toISOString()
  }

  private projectFutureFormation(plant: PlantMind, hours: number, profile: TimelineProjectionProfile): void {
    const reference = Number.isFinite(Date.parse(plant.updatedAt)) ? Date.parse(plant.updatedAt) : Date.now()
    const memoryStart = plant.memories.length
    const nodeStart = plant.phenotype.nodes.length
    const aesthetic = this.projectionAesthetic(plant, profile)
    const minutesPerDay = profile === 'exploratory' ? 150 : profile === 'specialized' ? 105 : 120
    const energy = profile === 'exploratory' ? 0.64 : profile === 'specialized' ? 0.54 : 0.59
    simulateListeningHistory(plant, { days: hours / 24, minutesPerDay, aestheticProfile: aesthetic, energy })
    const futureAt = reference + hours * 3600_000
    const projectedMemories = plant.memories.slice(memoryStart)
    projectedMemories.forEach((memory, index) => {
      memory.createdAt = new Date(reference + (futureAt - reference) * ((index + 1) / Math.max(1, projectedMemories.length))).toISOString()
      memory.description = `Projected: ${memory.description}`
    })
    const projectedNodes = plant.phenotype.nodes.slice(nodeStart)
    projectedNodes.forEach((node, index) => {
      if (node.provenance) node.provenance.createdAt = new Date(reference + (futureAt - reference) * ((index + 1) / Math.max(1, projectedNodes.length))).toISOString()
    })
    plant.updatedAt = new Date(futureAt).toISOString()
  }

  private projectionAesthetic(plant: PlantMind, profile: TimelineProjectionProfile): AestheticVector {
    const aesthetic = neutralAesthetic()
    const dominant = plant.tasteProfile.dominantAesthetic
    ;(Object.keys(dominant) as (keyof AestheticVector)[]).forEach((key) => {
      const value = dominant[key]
      if (typeof value === 'number') aesthetic[key] = value
    })
    if (profile === 'exploratory') {
      aesthetic.stableChaotic = 0.72
      aesthetic.predictableSurprising = 0.84
      aesthetic.staticEvolving = 0.78
      aesthetic.minimalDense = 0.46
      aesthetic.smoothAbrasive = 0.34
    }
    if (profile === 'specialized') {
      aesthetic.stableChaotic = -0.78
      aesthetic.predictableSurprising = -0.82
      aesthetic.hypnoticNarrative = -0.72
      aesthetic.staticEvolving = -0.42
      aesthetic.minimalDense = -0.28
    }
    return aesthetic
  }

  exitPreview(): void {
    if (this.previewBase) this.snapshot.plant = this.previewBase
    this.previewBase = undefined
    this.snapshot.previewHours = 0
    this.snapshot.currentProposal = undefined
    this.publish()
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
    // A Time Machine formation is a read-only visual projection. If listening
    // continues while it is open, nutrition must update the live baseline and
    // never mutate or persist the projected organism.
    const plant = this.previewBase ?? this.snapshot.plant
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
      const classification = classifyMusic(frame)
      this.snapshot.classification = classification
      musicCategories.forEach((category) => { this.sessionAffinitySums[category] += classification.affinities[category] })
      classification.tags.forEach((tag) => this.sessionTagCounts.set(tag, (this.sessionTagCounts.get(tag) ?? 0) + 1))
      this.sessionClassificationSamples += 1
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

  private onMusicRecognised = (result: RecognitionResult): void => {
    const plant = this.previewBase ?? this.snapshot.plant
    const recognitionEventId = `recognition:${result.id}`
    if (!plant.memories.some((memory) => memory.recognitionEventId === recognitionEventId)) {
      const identity = [result.artist, result.title].filter(Boolean).join(' — ') || 'Unknown recording'
      plant.memories.push({
        id: crypto.randomUUID(),
        kind: 'event',
        createdAt: new Date(result.recognisedAt).toISOString(),
        significance: 0.58,
        description: `Recognised: ${identity}`,
        sessionIds: this.currentSession ? [this.currentSession.id] : [],
        recognitionEventId,
      })
      plant.metabolism.memoryDepth = Math.min(1, plant.metabolism.memoryDepth + 0.004)
    }
    this.recognitionFlashAt = performance.now()
    this.scheduleSave()
    this.publish()
  }

  private scheduleSave(): void {
    if (this.saveTimer) window.clearTimeout(this.saveTimer)
    this.saveTimer = window.setTimeout(() => void this.save(), 500)
  }

  private async save(): Promise<void> {
    const livePlant = this.previewBase ?? this.snapshot.plant
    await this.repository.save(livePlant)
    this.bus.emit('PLANT_SAVED', livePlant)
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
