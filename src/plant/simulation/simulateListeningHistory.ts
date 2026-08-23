import type { AestheticVector, PlantMind } from '../../types/plant'
import { runGrowthCycle } from '../growth/growthEngine'

export interface SimulationRequest { days: number; minutesPerDay: number; aestheticProfile: AestheticVector; energy?: number }

export function simulateListeningHistory(plant: PlantMind, request: SimulationRequest): PlantMind {
  const totalMinutes = request.days * request.minutesPerDay
  const cycles = Math.max(1, Math.floor(totalMinutes / 25))
  for (let i = 0; i < cycles; i += 1) {
    plant.metabolism.growthEnergy += 1.05
    plant.metabolism.hydration = Math.min(1, plant.metabolism.hydration + 0.002)
    plant.metabolism.vitality = Math.min(1, plant.metabolism.vitality + 0.001)
    plant.metabolism.diversity = Math.min(1, plant.metabolism.diversity + Math.abs(request.aestheticProfile.predictableSurprising) * 0.0008)
    plant.metabolism.novelty = Math.min(1, 0.25 + Math.abs(request.aestheticProfile.stableChaotic) * 0.5)
    plant.metabolism.entropy = Math.min(1, 0.16 + Math.max(0, request.aestheticProfile.stableChaotic) * 0.65)
    runGrowthCycle(plant, { aesthetic: request.aestheticProfile, energy: request.energy ?? 0.55, durationSeconds: 1500 })
  }
  plant.audioSeconds += totalMinutes * 60
  plant.ageSeconds += request.days * 86400
  plant.updatedAt = new Date().toISOString()
  return plant
}
