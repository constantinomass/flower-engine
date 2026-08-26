import { useSyncExternalStore } from 'react'
import { abletonCvLink } from './AbletonCvLink'

export const useAbletonCv = () => useSyncExternalStore(abletonCvLink.subscribe, abletonCvLink.getSnapshot)
