import { useSyncExternalStore } from 'react'
import { musicRecognitionService } from './musicRecognition'

export const useMusicRecognition = () => useSyncExternalStore(musicRecognitionService.subscribe, musicRecognitionService.getSnapshot)
