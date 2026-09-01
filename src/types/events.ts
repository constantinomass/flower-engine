import type { AudioFrame, ReactiveVisualState } from './audio'
import type { GrowthNode, GrowthProposal, ListeningSession, PlantMetrics, PlantMind } from './plant'
import type { RecognitionResult } from '../features/musicRecognition/RecognitionResult'

export interface AppEvents {
  AUDIO_FRAME: AudioFrame
  REACTIVE_STATE: ReactiveVisualState
  SESSION_STARTED: ListeningSession
  SESSION_ENDED: ListeningSession
  METABOLISM_UPDATED: PlantMetrics
  GROWTH_TRIGGERED: GrowthProposal
  GROWTH_COMPLETED: GrowthNode
  PLANT_SAVED: PlantMind
  'music:recognised': RecognitionResult
}
