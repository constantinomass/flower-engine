import type { AestheticVector, GrowthNode, GrowthProposal, ListeningEnvironment, PlantMind, Vec3 } from '../../types/plant'
import { hashString, mulberry32 } from '../../utils/random'

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (v: Vec3, n: number): Vec3 => [v[0] * n, v[1] * n, v[2] * n]
const aestheticArray = (value: AestheticVector) => Object.values(value)

export function applyGrowth(plant: PlantMind, proposal: GrowthProposal, environment: ListeningEnvironment): GrowthNode | undefined {
  if (plant.metabolism.growthEnergy < proposal.energyCost) return
  const random = mulberry32(hashString(`${plant.genome.seed}:${plant.randomCursor}:${proposal.type}`))
  plant.randomCursor += 1
  if (random() > proposal.probability) return
  const candidates = plant.phenotype.nodes.filter((n) => n.organType === 'stem' || n.organType === 'branch')
  let parent = candidates[Math.floor(random() * candidates.length)]
  if (!parent) return
  if (proposal.type === 'thicken') {
    parent.radius = Math.min(0.28, parent.radius + (proposal.phenotypeParameters.amount ?? 0.01))
    plant.metabolism.growthEnergy -= proposal.energyCost
    plant.phenotype.revision += 1
    return parent
  }
  const id = `${proposal.type}-${plant.randomCursor}-${Math.floor(random() * 9999)}`
  const angle = random() * Math.PI * 2
  const openness = proposal.phenotypeParameters.openness ?? 0.5
  let direction: Vec3 = [Math.cos(angle) * (0.25 + openness * 0.4), 0.65 + random() * 0.45, Math.sin(angle) * (0.25 + openness * 0.4)]
  let length = proposal.type === 'leaf' ? 0.22 : 0.34 + random() * 0.28
  let organType = proposal.type as GrowthNode['organType']
  if (proposal.type === 'root') {
    const roots = plant.phenotype.nodes.filter((n) => n.organType === 'root')
    const rootParent = roots[Math.floor(random() * roots.length)] ?? plant.phenotype.nodes[0]
    direction = [Math.cos(angle) * 0.72, -0.36 - random() * 0.22, Math.sin(angle) * 0.72]
    length = 0.38 + random() * 0.35
    parent = rootParent
  }
  const created: GrowthNode = {
    id, parentId: parent.id, position: add(parent.position, scale(direction, length)), direction,
    radius: proposal.type === 'leaf' ? 0.045 : proposal.type === 'flower' ? 0.08 : 0.055 + random() * 0.045,
    age: 0, energy: 0, children: [], organType,
    provenance: {
      createdAt: new Date().toISOString(), sessionIds: environment.sessionId ? [environment.sessionId] : [],
      dominantAestheticVector: aestheticArray(environment.aesthetic), seedIds: environment.seedIds,
      noveltyAtCreation: plant.metabolism.novelty, resonanceAtCreation: plant.metabolism.resonance,
    },
  }
  parent.children.push(created.id)
  plant.phenotype.nodes.push(created)
  plant.metabolism.growthEnergy -= proposal.energyCost
  plant.metabolism.complexity = Math.min(1, plant.metabolism.complexity + 0.012)
  plant.metabolism.memoryDepth = Math.min(1, plant.metabolism.memoryDepth + 0.004)
  plant.phenotype.revision += 1
  return created
}
