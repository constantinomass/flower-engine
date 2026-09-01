import type { RecognitionResult } from './RecognitionResult'

export interface RecognitionAudioFeatures {
  rms?: number
  spectralCentroid?: number
  bassEnergy?: number
  midEnergy?: number
  highEnergy?: number
  bpmEstimate?: number
}

export interface PlantListeningEvent {
  id: string
  timestamp: number
  recognition: RecognitionResult
  audioFeatures?: RecognitionAudioFeatures
  plantState?: unknown
  environmentState?: unknown
  sessionId?: string
}

export interface RecognitionContext {
  audioFeatures?: RecognitionAudioFeatures
  plantState?: unknown
  environmentState?: unknown
  sessionId?: string
}
