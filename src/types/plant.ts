import type { MusicClassification } from './audio'

export type Vec3 = [number, number, number]
export type OrganType = 'root' | 'stem' | 'branch' | 'leaf' | 'flower' | 'mutation'

export interface AestheticVector {
  organicSynthetic: number; warmCold: number; smoothAbrasive: number
  minimalDense: number; stableChaotic: number; drySpacious: number
  darkBright: number; softAggressive: number; humanMechanical: number
  hypnoticNarrative: number; rawPolished: number; predictableSurprising: number
  intimateMonumental: number; earthlyCosmic: number; staticEvolving: number
  melodicTextural: number; tonalNoisy: number; acousticElectronic: number
}

export interface PlantGenome {
  seed: string
  branchingBias: number
  symmetryPreference: number
  growthAngle: number
  mutationSensitivity: number
  curvatureTendency: number
  maximalComplexity: number
  rootBias: number
  colourResponsiveness: number
  rhythmSensitivity: number
  textureSensitivity: number
  baseHue: number
}

export interface GrowthProvenance {
  createdAt: string
  sessionIds: string[]
  dominantAestheticVector: number[]
  seedIds?: string[]
  noveltyAtCreation: number
  resonanceAtCreation: number
}

export interface GrowthNode {
  id: string
  parentId?: string
  position: Vec3
  direction: Vec3
  radius: number
  age: number
  energy: number
  children: string[]
  organType: OrganType
  provenance?: GrowthProvenance
}

export interface PlantPhenotype {
  nodes: GrowthNode[]
  hue: number
  translucency: number
  surfaceRoughness: number
  haloRadius: number
  revision: number
}

export interface PlantMetrics {
  vitality: number; hydration: number; growthEnergy: number; resonance: number
  novelty: number; diversity: number; complexity: number; stability: number
  memoryDepth: number; entropy: number
}

export interface TasteProfile {
  centroid: number[]
  exposureCount: number
  dominantAesthetic: Partial<AestheticVector>
}

export interface ListeningSession {
  id: string
  sourceType: string
  sourceLabel: string
  startedAt: string
  endedAt?: string
  durationSeconds: number
  observationCount: number
  meanEnergy: number
  classification?: MusicClassification
  aesthetic?: AestheticVector
}

export interface PlantMemory {
  id: string
  kind: 'event' | 'aesthetic' | 'morphological' | 'milestone'
  createdAt: string
  significance: number
  description: string
  sessionIds: string[]
  recognitionEventId?: string
}

export interface PlantMind {
  id: string
  createdAt: string
  updatedAt: string
  genome: PlantGenome
  phenotype: PlantPhenotype
  metabolism: PlantMetrics
  tasteProfile: TasteProfile
  memories: PlantMemory[]
  listeningHistory: ListeningSession[]
  ageSeconds: number
  audioSeconds: number
  generation: number
  randomCursor: number
}

export interface ListeningEnvironment {
  sessionId?: string
  aesthetic: AestheticVector
  energy: number
  durationSeconds: number
  seedIds?: string[]
}

export interface GrowthProposal {
  type: Exclude<OrganType, 'stem'> | 'thicken'
  probability: number
  energyCost: number
  phenotypeParameters: Record<string, number>
  musicalCause: string[]
}
