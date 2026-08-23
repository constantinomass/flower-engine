import { useSyncExternalStore } from 'react'
import { abletonMidiLink } from './AbletonMidiLink'

export const useAbletonMidi = () => useSyncExternalStore(abletonMidiLink.subscribe, abletonMidiLink.getSnapshot)
