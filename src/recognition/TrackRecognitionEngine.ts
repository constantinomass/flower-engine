import { controller } from '../app/AudioPlantController'
import { FileSource } from '../audio/sources/FileSource'
import { MicrophoneSource } from '../audio/sources/MicrophoneSource'

export interface TrackIdentity {
  artist: string
  title: string
  album?: string
  genre?: string
  releaseDate?: string
  confidence?: number
  provider: string
  confirmed: boolean
}

export interface TrackRecognitionSnapshot {
  status: 'idle' | 'signing' | 'capturing' | 'searching' | 'matched' | 'local' | 'unmatched' | 'error'
  identity?: TrackIdentity
  signature?: string
  message: string
  endpoint: string
  catalogueEnabled: boolean
  revision: number
}

const ENDPOINT_KEY = 'audio-plant-recognition-endpoint'
const ENABLED_KEY = 'audio-plant-recognition-enabled'

const stored = (key: string) => { try { return localStorage.getItem(key) ?? '' } catch { return '' } }

function signatureFromCurrentFrame() {
  const frame = controller.getAudioFrame()
  const values = frame ? [...frame.spectrum.slice(0, 24), ...frame.chroma, frame.centroid, frame.flatness, frame.transient] : [0]
  let hash = 2166136261
  values.forEach((value, index) => {
    hash ^= Math.round(value * 997) + index * 31
    hash = Math.imul(hash, 16777619)
  })
  return `AP-${(hash >>> 0).toString(16).padStart(8, '0').toUpperCase()}`
}

function identityFromFilename(file: File): TrackIdentity {
  const base = file.name.replace(/\.[^.]+$/, '').replace(/^\s*\d{1,3}[\s._-]+/, '').trim()
  const parts = base.split(/\s+(?:-|–|—)\s+/)
  const artist = parts.length > 1 ? parts.shift()!.trim() : 'Unconfirmed artist'
  const title = parts.length ? parts.join(' – ').trim() : base
  return { artist, title: title || 'Untitled audio', provider: 'file metadata', confirmed: false }
}

function normalizeResponse(payload: unknown): TrackIdentity | undefined {
  if (!payload || typeof payload !== 'object') return undefined
  const root = payload as Record<string, unknown>
  const candidate = (root.result && typeof root.result === 'object' ? root.result : root) as Record<string, unknown>
  const artist = typeof candidate.artist === 'string' ? candidate.artist : undefined
  const title = typeof candidate.title === 'string' ? candidate.title : typeof candidate.track === 'string' ? candidate.track : undefined
  if (!artist || !title) return undefined
  const apple = candidate.apple_music && typeof candidate.apple_music === 'object' ? candidate.apple_music as Record<string, unknown> : undefined
  const genres = apple?.genreNames
  return {
    artist,
    title,
    album: typeof candidate.album === 'string' ? candidate.album : undefined,
    genre: typeof candidate.genre === 'string' ? candidate.genre : Array.isArray(genres) && typeof genres[0] === 'string' ? genres[0] : undefined,
    releaseDate: typeof candidate.release_date === 'string' ? candidate.release_date : undefined,
    confidence: typeof candidate.confidence === 'number' ? candidate.confidence : undefined,
    provider: typeof root.provider === 'string' ? root.provider : 'catalogue match',
    confirmed: true,
  }
}

class TrackRecognitionEngine {
  private listeners = new Set<() => void>()
  private operation = 0
  private snapshot: TrackRecognitionSnapshot = {
    status: 'idle', message: 'SIGNATURE ENGINE READY', endpoint: stored(ENDPOINT_KEY) || import.meta.env.VITE_TRACK_RECOGNITION_ENDPOINT || '',
    catalogueEnabled: stored(ENABLED_KEY) === 'true', revision: 0,
  }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot

  setEndpoint(endpoint: string) {
    const normalized = endpoint.trim()
    try { localStorage.setItem(ENDPOINT_KEY, normalized) } catch { /* storage unavailable */ }
    this.update({ endpoint: normalized, message: normalized ? 'PRIVATE CATALOGUE ENDPOINT READY' : 'LOCAL SIGNATURE MODE' })
  }

  setCatalogueEnabled(enabled: boolean) {
    try { localStorage.setItem(ENABLED_KEY, String(enabled)) } catch { /* storage unavailable */ }
    this.update({ catalogueEnabled: enabled, message: enabled ? 'CATALOGUE LOOKUP ENABLED' : 'LOCAL SIGNATURE MODE' })
  }

  async recognizeCurrent() {
    const source = controller.audio.activeSource
    if (source instanceof FileSource) return this.recognizeFile(source.getFile())
    if (source instanceof MicrophoneSource) {
      const stream = source.getMediaStream()
      if (stream) return this.recognizeMicrophone(stream)
    }
    this.update({ status: 'unmatched', signature: signatureFromCurrentFrame(), message: 'START MIC OR AUDIO FILE FIRST' })
  }

  async recognizeFile(file: File) {
    const operation = ++this.operation
    const localIdentity = identityFromFilename(file)
    const signature = signatureFromCurrentFrame()
    this.update({ status: 'signing', identity: localIdentity, signature, message: 'BUILDING LOCAL FRAME SIGNATURE' })
    if (!this.canSearchCatalogue()) {
      this.update({ status: 'local', identity: localIdentity, signature, message: 'LOCAL FILE ID · CATALOGUE OFF' })
      return
    }
    await this.search(file, file.name, signature, localIdentity, operation)
  }

  async recognizeMicrophone(stream: MediaStream) {
    const operation = ++this.operation
    const signature = signatureFromCurrentFrame()
    if (!this.canSearchCatalogue()) {
      this.update({ status: 'unmatched', identity: undefined, signature, message: 'LOCAL SIGNATURE · ENABLE CATALOGUE FOR ARTIST / TRACK' })
      return
    }
    if (typeof MediaRecorder === 'undefined') {
      this.update({ status: 'error', signature, message: 'LIVE CLIP CAPTURE UNSUPPORTED' })
      return
    }
    this.update({ status: 'capturing', identity: undefined, signature, message: 'CAPTURING 5 SECOND CATALOGUE QUERY' })
    try {
      const clip = await this.capture(stream, 5000)
      if (operation !== this.operation) return
      await this.search(clip, 'audio-plant-live-query.webm', signature, undefined, operation)
    } catch {
      if (operation === this.operation) this.update({ status: 'error', message: 'QUERY CAPTURE FAILED' })
    }
  }

  private canSearchCatalogue() { return this.snapshot.catalogueEnabled && Boolean(this.snapshot.endpoint) }

  private async search(file: Blob, filename: string, signature: string, fallback: TrackIdentity | undefined, operation: number) {
    this.update({ status: 'searching', signature, message: 'SEARCHING CONNECTED MUSIC CATALOGUE' })
    const form = new FormData()
    form.append('file', file, filename)
    form.append('signature', signature)
    try {
      const response = await fetch(this.snapshot.endpoint, { method: 'POST', body: form })
      if (!response.ok) throw new Error(`Recognition endpoint returned ${response.status}`)
      const identity = normalizeResponse(await response.json())
      if (operation !== this.operation) return
      if (identity) this.update({ status: 'matched', identity, signature, message: 'CATALOGUE MATCH CONFIRMED' })
      else this.update({ status: fallback ? 'local' : 'unmatched', identity: fallback, signature, message: fallback ? 'NO CATALOGUE MATCH · LOCAL FILE ID' : 'NO CATALOGUE MATCH' })
    } catch (error) {
      if (operation !== this.operation) return
      this.update({ status: fallback ? 'local' : 'error', identity: fallback, signature, message: error instanceof Error ? error.message.toUpperCase() : 'RECOGNITION LOOKUP FAILED' })
    }
  }

  private capture(stream: MediaStream, milliseconds: number): Promise<Blob> {
    const mimeCandidates = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm']
    const mimeType = mimeCandidates.find((candidate) => MediaRecorder.isTypeSupported(candidate))
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 96000 } : undefined)
    const chunks: BlobPart[] = []
    return new Promise((resolve, reject) => {
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data) }
      recorder.onerror = () => reject(new Error('MediaRecorder failed'))
      recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }))
      recorder.start(250)
      window.setTimeout(() => { if (recorder.state !== 'inactive') recorder.stop() }, milliseconds)
    })
  }

  private update(patch: Partial<TrackRecognitionSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch, revision: this.snapshot.revision + 1 }
    this.listeners.forEach((listener) => listener())
  }
}

export const trackRecognitionEngine = new TrackRecognitionEngine()
