import type { AudioFrame } from '../../types/audio'
import type { PlantMetrics } from '../../types/plant'
import { clamp01, lerp } from '../../utils/random'

export function metabolise(metrics: PlantMetrics, frame: AudioFrame, deltaSeconds: number): PlantMetrics {
  const exposure = clamp01(frame.rms * 3.2 + frame.peak * 0.25)
  const alive = exposure > 0.025
  return {
    ...metrics,
    hydration: clamp01(metrics.hydration + (alive ? 0.008 : -0.00008) * deltaSeconds),
    vitality: clamp01(metrics.vitality + (alive ? 0.00065 : -0.000008) * deltaSeconds),
    growthEnergy: Math.max(0, metrics.growthEnergy + exposure * 0.038 * deltaSeconds),
    resonance: lerp(metrics.resonance, 0.45 + (1 - frame.flatness) * 0.35, 0.002 * deltaSeconds),
    novelty: lerp(metrics.novelty, clamp01(frame.transient * 0.5 + frame.flatness * 0.6), 0.003 * deltaSeconds),
    diversity: clamp01(metrics.diversity + frame.flatness * 0.00008 * deltaSeconds),
    stability: clamp01(metrics.stability + (1 - frame.transient) * 0.000025 * deltaSeconds),
    entropy: lerp(metrics.entropy, clamp01(frame.flatness * 0.7 + frame.transient * 0.5), 0.0015 * deltaSeconds),
  }
}

export function dormantMetabolism(metrics: PlantMetrics, elapsedSeconds: number): PlantMetrics {
  return {
    ...metrics,
    hydration: Math.max(0.025, metrics.hydration - elapsedSeconds * 0.0000025),
    vitality: Math.max(0.18, metrics.vitality - elapsedSeconds * 0.00000004),
  }
}
