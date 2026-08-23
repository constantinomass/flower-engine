export type SetScenario = 'black' | 'cyclorama' | 'chamber' | 'deep-space'
export type LightingPreset = 'balanced' | 'dramatic' | 'nocturne'

export interface LightingSettings {
  preset: LightingPreset
  key: number
  fill: number
  rim: number
}

export interface EnvironmentSettings {
  scenario: SetScenario
  lighting: LightingSettings
}

export const lightingPresets: Record<LightingPreset, Omit<LightingSettings, 'preset'>> = {
  balanced: { key: 2.6, fill: 1.1, rim: 1.8 },
  dramatic: { key: 4.2, fill: 0.28, rim: 3.4 },
  nocturne: { key: 1.45, fill: 0.42, rim: 4.6 },
}

export const defaultEnvironmentSettings: EnvironmentSettings = {
  scenario: 'black',
  lighting: { preset: 'dramatic', ...lightingPresets.dramatic },
}
