import { useSyncExternalStore } from 'react'
import { micTempoMatcher } from './MicTempoMatcher'

export const useMicTempo = () => useSyncExternalStore(micTempoMatcher.subscribe, micTempoMatcher.getSnapshot)
