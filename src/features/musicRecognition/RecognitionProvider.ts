import type { AudioSourceType } from '../../types/audio'
import type { RecognitionProviderId, RecognitionResult } from './RecognitionResult'

/**
 * A read-only view of Audio Plant's already-running source. Providers may
 * inspect this branch, but must never reconnect, stop, or otherwise alter it.
 */
export interface RecognitionAudioTap {
  sourceId: string
  sourceType: AudioSourceType
  label: string
  mediaStream?: MediaStream
  file?: File
}

export interface RecognitionProvider {
  readonly id: RecognitionProviderId
  startRecognition(input: RecognitionAudioTap): Promise<RecognitionResult | null>
  cancelRecognition(): Promise<void>
}
