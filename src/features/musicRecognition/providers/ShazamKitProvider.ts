import type { RecognitionAudioTap, RecognitionProvider } from '../RecognitionProvider'
import type { RecognitionResult } from '../RecognitionResult'

export interface ShazamKitNativeMatch {
  id?: string
  title?: string
  artist?: string
  album?: string
  genre?: string
  shazamId?: string
  artworkUrl?: string
  externalUrl?: string
  matchedOffsetSeconds?: number
  confidence?: number
  metadata?: unknown
}

/** Implemented by a future signed macOS/iOS wrapper or native companion. */
export interface ShazamKitNativeBridge {
  recognise(input: { sourceId: string; sourceType: string; label: string }): Promise<ShazamKitNativeMatch | null>
  cancel(): Promise<void>
}

/**
 * ShazamKit is an Apple-native framework, not a browser JavaScript SDK.
 * This adapter deliberately fails when no injected native bridge exists;
 * credentials and developer-token signing must never live in frontend code.
 */
export class ShazamKitProvider implements RecognitionProvider {
  readonly id = 'shazam' as const

  constructor(private readonly bridge?: ShazamKitNativeBridge) {}

  async startRecognition(input: RecognitionAudioTap): Promise<RecognitionResult | null> {
    if (!this.bridge) throw new Error('SHAZAMKIT REQUIRES THE AUDIO PLANT NATIVE BRIDGE')
    const match = await this.bridge.recognise({ sourceId: input.sourceId, sourceType: input.sourceType, label: input.label })
    if (!match) return null
    return {
      id: match.id ?? crypto.randomUUID(),
      provider: 'shazam',
      title: match.title,
      artist: match.artist,
      album: match.album,
      genre: match.genre,
      shazamId: match.shazamId,
      artworkUrl: match.artworkUrl,
      externalUrl: match.externalUrl,
      matchedOffsetSeconds: match.matchedOffsetSeconds,
      confidence: match.confidence,
      recognisedAt: Date.now(),
      rawMetadata: match.metadata,
    }
  }

  async cancelRecognition(): Promise<void> { await this.bridge?.cancel() }
}
