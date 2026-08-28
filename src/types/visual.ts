export interface VisualSettings {
  motion: number
  lineDistortion: number
  reactivity: number
  glow: number
  particles: number
  wind: number
  flowerParticles: number
  particleSize: number
  spectrumSpread: number
  electricShock: number
}

export const defaultVisualSettings: VisualSettings = {
  motion: 0.02,
  lineDistortion: 0.65,
  reactivity: 1.55,
  glow: 1.3,
  particles: 1.25,
  wind: 1.15,
  flowerParticles: 1.4,
  particleSize: 1,
  spectrumSpread: 1.2,
  electricShock: 0.9,
}

export const LINE_MOVEMENT_MAX = 4

// The control devotes most of its physical travel to slow motion. The stored
// value stays in the renderer's 0–4 domain, so presets and render code remain
// independent from the presentation curve.
export function lineMovementToControl(value: number): number {
  const normalized = Math.min(1, Math.max(0, value / LINE_MOVEMENT_MAX))
  return Math.pow(normalized, 1 / 2.35) * 100
}

export function lineMovementFromControl(value: number): number {
  const normalized = Math.min(1, Math.max(0, value / 100))
  return Math.pow(normalized, 2.35) * LINE_MOVEMENT_MAX
}
