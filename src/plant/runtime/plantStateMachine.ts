export type PlantBehaviourState = 'idle' | 'listening' | 'excited' | 'stressed' | 'growing' | 'flowering' | 'dormant'

export interface PlantStateSignals {
  receivingAudio: boolean
  silenceSeconds: number
  energy: number
  transientStrength: number
  growthReady: boolean
  bloomReady: boolean
  stress: number
}

export function resolvePlantBehaviourState(signals: PlantStateSignals): PlantBehaviourState {
  if (signals.bloomReady) return 'flowering'
  if (signals.growthReady) return 'growing'
  if (!signals.receivingAudio && signals.silenceSeconds > 300) return 'dormant'
  if (!signals.receivingAudio) return 'idle'
  if (signals.stress > 0.72) return 'stressed'
  if (signals.energy > 0.68 || signals.transientStrength > 0.75) return 'excited'
  return 'listening'
}
