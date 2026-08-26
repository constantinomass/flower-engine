import { useSyncExternalStore } from 'react'
import { videoLayerEngine } from './VideoLayerEngine'

export const useVideoLayers = () => useSyncExternalStore(videoLayerEngine.subscribe, videoLayerEngine.getSnapshot)
