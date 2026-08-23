import type { AppEvents } from '../../types/events'
import type { ListeningEnvironment, PlantMind } from '../../types/plant'
import { TypedEventBus } from '../../utils/eventBus'
import { applyGrowth } from '../morphology/applyGrowth'
import { evaluateGrowth } from './evaluateGrowth'

export function runGrowthCycle(plant: PlantMind, environment: ListeningEnvironment, bus?: TypedEventBus<AppEvents>): boolean {
  const proposals = evaluateGrowth(plant, environment).sort((a, b) => b.probability - a.probability)
  for (const proposal of proposals) {
    bus?.emit('GROWTH_TRIGGERED', proposal)
    const node = applyGrowth(plant, proposal, environment)
    if (node) {
      bus?.emit('GROWTH_COMPLETED', node)
      plant.memories.push({
        id: crypto.randomUUID(), kind: 'morphological', createdAt: new Date().toISOString(),
        significance: proposal.type === 'mutation' || proposal.type === 'flower' ? 0.92 : 0.45,
        description: `${proposal.type} formed through ${proposal.musicalCause.join(' + ')}`,
        sessionIds: environment.sessionId ? [environment.sessionId] : [],
      })
      return true
    }
  }
  return false
}
