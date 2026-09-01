import type { AppEvents } from '../../types/events'
import type { TypedEventBus } from '../../utils/eventBus'
import type { RecognitionAudioTap, RecognitionProvider } from './RecognitionProvider'
import type { RecognitionResult } from './RecognitionResult'
import type { RecognitionContext, PlantListeningEvent } from './recognitionEvents'
import type { RecognitionStore } from './RecognitionStore'

export type RecognitionStatus = 'idle' | 'listening' | 'matching' | 'matched' | 'no-match' | 'error'

export interface RecognitionState {
  status: RecognitionStatus
  currentResult?: RecognitionResult
  error?: string
  startedAt?: number
  completedAt?: number
}

export interface RecognitionSnapshot extends RecognitionState {
  providerId: RecognitionProvider['id']
  history: PlantListeningEvent[]
  revision: number
}

interface RecognitionServiceOptions {
  provider: RecognitionProvider
  store: RecognitionStore
  events: TypedEventBus<AppEvents>
  getAudioTap: () => RecognitionAudioTap | undefined
  getContext: () => RecognitionContext
}

const wait = (milliseconds: number) => new Promise((resolve) => window.setTimeout(resolve, milliseconds))
const allowedTransitions: Record<RecognitionStatus, RecognitionStatus[]> = {
  idle: ['listening', 'error'],
  listening: ['matching', 'idle', 'error'],
  matching: ['matched', 'no-match', 'idle', 'error'],
  matched: ['listening', 'idle', 'error'],
  'no-match': ['listening', 'idle', 'error'],
  error: ['listening', 'idle', 'error'],
}

export class MusicRecognitionService {
  private provider: RecognitionProvider
  private listeners = new Set<() => void>()
  private operation = 0
  private initialised = false
  private snapshot: RecognitionSnapshot

  constructor(private readonly options: RecognitionServiceOptions) {
    this.provider = options.provider
    this.snapshot = { status: 'idle', providerId: this.provider.id, history: [], revision: 0 }
  }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot

  async initialise(): Promise<void> {
    if (this.initialised) return
    this.initialised = true
    try {
      const history = await this.options.store.list()
      this.update({ history })
    } catch (error) {
      this.transition('error', { error: error instanceof Error ? error.message : 'RECOGNITION HISTORY UNAVAILABLE' })
    }
  }

  setProvider(provider: RecognitionProvider): void {
    void this.cancelRecognition()
    this.provider = provider
    this.update({ status: 'idle', providerId: provider.id, currentResult: undefined, error: undefined, startedAt: undefined, completedAt: undefined })
  }

  async startRecognition(): Promise<RecognitionResult | null> {
    if (this.snapshot.status === 'listening' || this.snapshot.status === 'matching') return null
    const input = this.options.getAudioTap()
    if (!input) {
      this.transition('error', { error: 'START MICROPHONE OR AUDIO FILE FIRST', completedAt: Date.now() })
      return null
    }
    const operation = ++this.operation
    const startedAt = Date.now()
    this.transition('listening', { currentResult: undefined, error: undefined, startedAt, completedAt: undefined })
    try {
      // The short sensory phase makes the state transition legible. Providers
      // still own their actual matching/capture window.
      await wait(520)
      if (operation !== this.operation) return null
      this.transition('matching')
      const providerResult = await this.provider.startRecognition(input)
      if (operation !== this.operation) return null
      if (!providerResult) {
        this.transition('no-match', { completedAt: Date.now() })
        return null
      }
      const result = this.normalize(providerResult)
      const event: PlantListeningEvent = {
        id: `recognition:${result.id}`,
        timestamp: result.recognisedAt,
        recognition: result,
        ...this.options.getContext(),
      }
      await this.options.store.append(event)
      if (operation !== this.operation) return null
      this.options.events.emit('music:recognised', result)
      this.transition('matched', { currentResult: result, completedAt: Date.now(), history: [event, ...this.snapshot.history.filter((item) => item.id !== event.id)] })
      return result
    } catch (error) {
      if (operation !== this.operation) return null
      this.transition('error', { error: error instanceof Error ? error.message : 'MUSIC RECOGNITION FAILED', completedAt: Date.now() })
      return null
    }
  }

  async cancelRecognition(): Promise<void> {
    this.operation += 1
    try { await this.provider.cancelRecognition() }
    finally { this.update({ status: 'idle', error: undefined, startedAt: undefined, completedAt: undefined }) }
  }

  private normalize(result: RecognitionResult): RecognitionResult {
    return {
      id: result.id || crypto.randomUUID(),
      provider: this.provider.id,
      title: result.title?.trim() || undefined,
      artist: result.artist?.trim() || undefined,
      album: result.album?.trim() || undefined,
      genre: result.genre?.trim() || undefined,
      shazamId: result.shazamId,
      artworkUrl: result.artworkUrl,
      externalUrl: result.externalUrl,
      matchedOffsetSeconds: Number.isFinite(result.matchedOffsetSeconds) ? result.matchedOffsetSeconds : undefined,
      recognisedAt: Number.isFinite(result.recognisedAt) ? result.recognisedAt : Date.now(),
      confidence: Number.isFinite(result.confidence) ? Math.max(0, Math.min(1, result.confidence!)) : undefined,
      rawMetadata: result.rawMetadata,
    }
  }

  private transition(status: RecognitionStatus, patch: Partial<RecognitionSnapshot> = {}): void {
    const current = this.snapshot.status
    if (current !== status && !allowedTransitions[current].includes(status)) throw new Error(`Invalid recognition transition: ${current} → ${status}`)
    this.update({ ...patch, status })
  }

  private update(patch: Partial<RecognitionSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch, revision: this.snapshot.revision + 1 }
    this.listeners.forEach((listener) => listener())
  }
}
