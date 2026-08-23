import type { PlantGenome } from '../../types/plant'
import { hashString, mulberry32 } from '../../utils/random'

export function createGenome(seed: string = crypto.randomUUID()): PlantGenome {
  const random = mulberry32(hashString(seed))
  return {
    seed,
    branchingBias: 0.35 + random() * 0.45,
    symmetryPreference: 0.25 + random() * 0.65,
    growthAngle: 0.38 + random() * 0.55,
    mutationSensitivity: 0.08 + random() * 0.28,
    curvatureTendency: 0.2 + random() * 0.65,
    maximalComplexity: 0.55 + random() * 0.45,
    rootBias: 0.2 + random() * 0.5,
    colourResponsiveness: 0.25 + random() * 0.7,
    rhythmSensitivity: 0.3 + random() * 0.65,
    textureSensitivity: 0.3 + random() * 0.65,
    baseHue: 62 + random() * 72,
  }
}
