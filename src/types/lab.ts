import type { EnvironmentSettings } from './environment'
import type { VisualSettings } from './visual'

export interface LabAppearanceSettings {
  hueShift: number
  saturation: number
  lineDensity: number
  lineOpacity: number
  membraneOpacity: number
  branchSpread: number
  spineThickness: number
  flowerScale: number
  lightResponse: number
  wingCount: number
  tierDensity: number
  lengthVariance: number
  curvature: number
  asymmetry: number
  wingWidth: number
  surfaceRoughness: number
  iridescence: number
  transmission: number
  coreScale: number
  corePulse: number
  rootCount: number
  rootSpread: number
  rootThickness: number
  cageScale: number
  cageOpacity: number
  budElongation: number
}

export interface LabConfiguration {
  appearance: LabAppearanceSettings
  visual: VisualSettings
  environment: EnvironmentSettings
}

export function cloneLabConfiguration(configuration: LabConfiguration): LabConfiguration {
  return {
    appearance: { ...configuration.appearance },
    visual: { ...configuration.visual },
    environment: { ...configuration.environment, lighting: { ...configuration.environment.lighting } },
  }
}

export const defaultLabAppearance: LabAppearanceSettings = {
  hueShift: 0,
  saturation: 1,
  lineDensity: 20,
  lineOpacity: 0.68,
  membraneOpacity: 0.36,
  branchSpread: 1,
  spineThickness: 1,
  flowerScale: 1,
  lightResponse: 1,
  wingCount: 1,
  tierDensity: 1,
  lengthVariance: 0.45,
  curvature: 1,
  asymmetry: 0.12,
  wingWidth: 1,
  surfaceRoughness: 0.3,
  iridescence: 0.48,
  transmission: 0.18,
  coreScale: 1,
  corePulse: 1,
  rootCount: 7,
  rootSpread: 1,
  rootThickness: 1,
  cageScale: 1,
  cageOpacity: 0.075,
  budElongation: 1,
}
