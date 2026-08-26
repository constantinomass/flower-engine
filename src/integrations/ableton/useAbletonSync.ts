import { useSyncExternalStore } from 'react'
import { abletonSyncRouter } from './AbletonSyncRouter'

export const useAbletonSync = () => useSyncExternalStore(abletonSyncRouter.subscribe, abletonSyncRouter.getSnapshot)
