import { useSyncExternalStore } from 'react'
import { droneSource } from './DroneSource'

export const useDroneSource = () => useSyncExternalStore(droneSource.subscribe, droneSource.getSnapshot)
