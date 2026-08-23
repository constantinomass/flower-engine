import type { GrowthNode, PlantMetrics, PlantMind } from '../types/plant'
import { createGenome } from './genome/createGenome'

const node = (id: string, parentId: string | undefined, position: [number, number, number], organType: GrowthNode['organType'], radius: number): GrowthNode => ({
  id, parentId, position, direction: [0, 1, 0], radius, age: 0, energy: 0, children: [], organType,
})

export const initialMetrics = (): PlantMetrics => ({
  vitality: 0.32, hydration: 0.08, growthEnergy: 0, resonance: 0.5, novelty: 0.5,
  diversity: 0, complexity: 0.04, stability: 0.08, memoryDepth: 0, entropy: 0.12,
})

export function createPlantMind(seed?: string): PlantMind {
  const genome = createGenome(seed)
  const root = node('root-0', undefined, [0, -0.18, 0], 'root', 0.14)
  const seedNode = node('stem-0', root.id, [0, 0.02, 0], 'stem', 0.12)
  root.children.push(seedNode.id)
  const now = new Date().toISOString()
  return {
    id: crypto.randomUUID(), createdAt: now, updatedAt: now, genome,
    phenotype: { nodes: [root, seedNode], hue: genome.baseHue, translucency: 0.22, surfaceRoughness: 0.68, haloRadius: 1, revision: 0 },
    metabolism: initialMetrics(),
    tasteProfile: { centroid: [], exposureCount: 0, dominantAesthetic: {} },
    memories: [{ id: crypto.randomUUID(), kind: 'milestone', createdAt: now, significance: 1, description: 'Dormant seed formed', sessionIds: [] }],
    listeningHistory: [], ageSeconds: 0, audioSeconds: 0, generation: 1, randomCursor: 0,
  }
}
