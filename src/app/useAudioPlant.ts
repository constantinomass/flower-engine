import { useSyncExternalStore } from 'react'
import { controller } from './AudioPlantController'

export const useAudioPlant = () => useSyncExternalStore(controller.subscribe, controller.getSnapshot)
