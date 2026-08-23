import { useSyncExternalStore } from 'react'
import { touchDesignerLink } from './TouchDesignerLink'

export const useTouchDesigner = () => useSyncExternalStore(touchDesignerLink.subscribe, touchDesignerLink.getSnapshot)
