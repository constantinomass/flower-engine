import { useSyncExternalStore } from 'react'
import { synthPlantSource } from './SynthPlantSource'

export const useSynthPlant = () => useSyncExternalStore(synthPlantSource.subscribe, synthPlantSource.getSnapshot)
