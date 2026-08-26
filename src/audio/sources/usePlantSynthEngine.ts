import { useSyncExternalStore } from 'react'
import { plantSynthEngineSource } from './PlantSynthEngineSource'

export const usePlantSynthEngine = () => useSyncExternalStore(plantSynthEngineSource.subscribe, plantSynthEngineSource.getSnapshot)
