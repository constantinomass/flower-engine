import { useSyncExternalStore } from 'react'
import { videoOutputRouter } from './VideoOutputRouter'

export const useVideoOutput = () => useSyncExternalStore(videoOutputRouter.subscribe, videoOutputRouter.getSnapshot)
