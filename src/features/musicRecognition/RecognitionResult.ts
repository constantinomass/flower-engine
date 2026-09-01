export type RecognitionProviderId = 'shazam' | 'custom' | 'mock'

/** Provider-neutral track identity used everywhere outside provider adapters. */
export interface RecognitionResult {
  id: string
  provider: RecognitionProviderId
  title?: string
  artist?: string
  album?: string
  genre?: string
  shazamId?: string
  artworkUrl?: string
  externalUrl?: string
  matchedOffsetSeconds?: number
  recognisedAt: number
  confidence?: number
  rawMetadata?: unknown
}
