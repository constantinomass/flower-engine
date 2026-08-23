export interface VisualSettings {
  motion: number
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
  motion: 1.65,
  reactivity: 1.55,
  glow: 1.3,
  particles: 1.25,
  wind: 1.15,
  flowerParticles: 1.4,
  particleSize: 1,
  spectrumSpread: 1.2,
  electricShock: 0.9,
}
