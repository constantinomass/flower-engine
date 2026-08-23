import type { GrowthProposal, ListeningEnvironment, PlantMind } from '../../types/plant'

export function evaluateGrowth(plant: PlantMind, environment: ListeningEnvironment): GrowthProposal[] {
  const { metabolism: m, genome: g, phenotype } = plant
  const branches = phenotype.nodes.filter((node) => node.organType === 'branch').length
  const leaves = phenotype.nodes.filter((node) => node.organType === 'leaf').length
  const cause = [
    environment.aesthetic.stableChaotic < 0 ? 'rhythmic stability' : 'rhythmic variation',
    environment.aesthetic.darkBright > 0 ? 'spectral brightness' : 'spectral shadow',
  ]
  return [
    { type: branches < 2 ? 'branch' : 'leaf', probability: 0.58 + m.resonance * 0.25, energyCost: branches < 2 ? 0.9 : 0.48, phenotypeParameters: { openness: (environment.aesthetic.drySpacious + 1) / 2, symmetry: g.symmetryPreference }, musicalCause: cause },
    { type: 'root', probability: 0.16 + g.rootBias * environment.energy * 0.22, energyCost: 0.72, phenotypeParameters: { weight: environment.energy }, musicalCause: ['sustained low-frequency mass'] },
    { type: 'thicken', probability: 0.25 + m.stability * 0.3, energyCost: 0.38, phenotypeParameters: { amount: 0.012 }, musicalCause: ['repetition and consolidation'] },
    { type: 'mutation', probability: g.mutationSensitivity * m.novelty * m.entropy * 0.5, energyCost: 1.7, phenotypeParameters: { irregularity: m.entropy }, musicalCause: ['high novelty', 'aesthetic distance'] },
    { type: 'flower', probability: leaves > 5 ? m.vitality * m.diversity * m.resonance * 0.08 : 0, energyCost: 2.4, phenotypeParameters: { luminosity: m.resonance }, musicalCause: ['vitality', 'diversity', 'resonance'] },
  ]
}
