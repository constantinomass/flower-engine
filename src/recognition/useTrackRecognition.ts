import { useSyncExternalStore } from 'react'
import { trackRecognitionEngine } from './TrackRecognitionEngine'

export const useTrackRecognition = () => useSyncExternalStore(trackRecognitionEngine.subscribe, trackRecognitionEngine.getSnapshot)
