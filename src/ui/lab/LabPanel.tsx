import { useEffect, useState } from 'react'
import { defaultEnvironmentSettings, lightingPresets, type EnvironmentSettings, type LightingPreset } from '../../types/environment'
import { defaultLabAppearance, type LabAppearanceSettings, type LabConfiguration } from '../../types/lab'
import { defaultVisualSettings, lineMovementFromControl, lineMovementToControl, type VisualSettings } from '../../types/visual'

const phenotypePresets: Record<string, Partial<LabAppearanceSettings>> = {
  tendril: { wingCount: 0.72, tierDensity: 1.35, branchSpread: 1.42, lengthVariance: 0.88, curvature: 1.75, asymmetry: 0.42, wingWidth: 0.62, rootSpread: 1.4, budElongation: 1.55 },
  reef: { wingCount: 1.55, tierDensity: 0.82, branchSpread: 0.84, lengthVariance: 0.32, curvature: 0.72, asymmetry: 0.24, wingWidth: 1.52, surfaceRoughness: 0.62, iridescence: 0.7, rootCount: 12 },
  spectral: { wingCount: 1.12, branchSpread: 1.22, asymmetry: 0.62, wingWidth: 0.82, membraneOpacity: 0.18, transmission: 0.72, iridescence: 1, cageScale: 1.5, cageOpacity: 0.14, budElongation: 1.8 },
}

const PRESET_STORAGE_KEY = 'audio-plant:phenotype-presets:v1'

interface SavedPhenotypePreset {
  id: string
  name: string
  createdAt: string
  appearance: LabAppearanceSettings
  visual: VisualSettings
  environment: EnvironmentSettings
}

function readSavedPresets(): SavedPhenotypePreset[] {
  try {
    const value = JSON.parse(localStorage.getItem(PRESET_STORAGE_KEY) ?? '[]')
    return Array.isArray(value) ? value : []
  } catch { return [] }
}

interface LabPanelProps {
  appearance: LabAppearanceSettings
  visual: VisualSettings
  environment: EnvironmentSettings
  onAppearance: (settings: LabAppearanceSettings) => void
  onVisual: (settings: VisualSettings) => void
  onEnvironment: (settings: EnvironmentSettings) => void
  onConfiguration: (settings: LabConfiguration) => void
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onApplyToHybrid: () => void
  onLoadHybrid: () => void
  onClose: () => void
  onMinimize: () => void
}

export function LabPanel({ appearance, visual, environment, onAppearance, onVisual, onEnvironment, onConfiguration, canUndo, canRedo, onUndo, onRedo, onApplyToHybrid, onLoadHybrid, onClose, onMinimize }: LabPanelProps) {
  const [savedPresets, setSavedPresets] = useState<SavedPhenotypePreset[]>(readSavedPresets)
  const [presetName, setPresetName] = useState('')
  useEffect(() => { localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify(savedPresets)) }, [savedPresets])
  const appearanceControls: Array<[keyof LabAppearanceSettings, string, number, number, number]> = [
    ['hueShift', 'Harmonic hue', -0.5, 0.5, 0.01], ['saturation', 'Colour density', 0, 2, 0.02],
    ['lineDensity', 'Egg line density', 4, 48, 1], ['lineOpacity', 'Line opacity', 0.05, 1, 0.01],
    ['membraneOpacity', 'Membrane', 0, 0.9, 0.01], ['branchSpread', 'Branch spread', 0.45, 1.9, 0.01],
    ['spineThickness', 'Spine mass', 0.35, 2.4, 0.02], ['flowerScale', 'Flower scale', 0.25, 3, 0.02],
    ['lightResponse', 'Light response', 0, 3, 0.02],
  ]
  const visualControls: Array<[keyof VisualSettings, string, number, number]> = [
    ['lineDistortion', 'Line distortion', 0, 3], ['reactivity', 'Audio deformation', 0, 4], ['glow', 'Internal glow', 0, 3],
    ['flowerParticles', 'Particle flowers', 0, 3], ['particleSize', 'Particle size', 0.1, 3],
    ['spectrumSpread', 'Spectrum radius', 0, 4], ['wind', 'Wind', 0, 4], ['electricShock', 'Shock', 0, 4],
  ]
  const formControls: Array<[keyof LabAppearanceSettings, string, number, number, number]> = [
    ['wingCount', 'Organ density', 0.45, 1.8, 0.01], ['tierDensity', 'Vertical tiers', 0.5, 1.8, 0.01],
    ['lengthVariance', 'Length variance', 0, 1.2, 0.01], ['curvature', 'Branch curvature', 0, 2, 0.01],
    ['asymmetry', 'Asymmetry', 0, 0.9, 0.01], ['wingWidth', 'Wing breadth', 0.4, 2, 0.01],
    ['coreScale', 'Core scale', 0.5, 2.2, 0.01], ['corePulse', 'Core pulse', 0, 3, 0.02],
    ['budElongation', 'Bloom elongation', 0.5, 2.2, 0.01],
  ]
  const materialControls: Array<[keyof LabAppearanceSettings, string, number, number, number]> = [
    ['surfaceRoughness', 'Surface roughness', 0.02, 1, 0.01], ['iridescence', 'Iridescence', 0, 1, 0.01],
    ['transmission', 'Light transmission', 0, 0.9, 0.01], ['cageScale', 'Aura cage scale', 0.5, 2, 0.01],
    ['cageOpacity', 'Aura visibility', 0, 0.3, 0.005],
  ]
  const rootControls: Array<[keyof LabAppearanceSettings, string, number, number, number]> = [
    ['rootCount', 'Formation count', 3, 18, 1], ['rootSpread', 'Foundation spread', 0.4, 2, 0.01], ['rootThickness', 'Formation scale', 0.4, 2.2, 0.01],
  ]
  const applyCasualPhenotype = () => onConfiguration({ visual, environment, appearance: { ...appearance,
    wingCount: 0.55 + Math.random() * 1.2, tierDensity: 0.55 + Math.random() * 1.2,
    lengthVariance: 0.15 + Math.random(), curvature: 0.25 + Math.random() * 1.7,
    asymmetry: Math.random() * 0.82, wingWidth: 0.5 + Math.random() * 1.35,
    coreScale: 0.7 + Math.random() * 1.2, budElongation: 0.65 + Math.random() * 1.4,
    rootCount: 3 + Math.floor(Math.random() * 16), rootSpread: 0.55 + Math.random() * 1.35,
    cageScale: 0.65 + Math.random() * 1.25,
  } })
  const setLightingPreset = (preset: LightingPreset) => onEnvironment({ ...environment, lighting: { preset, ...lightingPresets[preset] } })
  const setLight = (key: 'key' | 'fill' | 'rim', value: number) => onEnvironment({ ...environment, lighting: { ...environment.lighting, [key]: value } })
  const savePreset = () => {
    const name = presetName.trim() || `Phenotype ${savedPresets.length + 1}`
    setSavedPresets((current) => [...current, { id: crypto.randomUUID(), name, createdAt: new Date().toISOString(), appearance: { ...appearance }, visual: { ...visual }, environment: { ...environment, lighting: { ...environment.lighting } } }])
    setPresetName('')
  }
  const loadPreset = (preset: SavedPhenotypePreset) => {
    onConfiguration({
      appearance: { ...defaultLabAppearance, ...preset.appearance },
      visual: { ...defaultVisualSettings, ...preset.visual },
      environment: { ...defaultEnvironmentSettings, ...preset.environment, lighting: { ...defaultEnvironmentSettings.lighting, ...preset.environment.lighting } },
    })
  }
  return <aside className="panel lab-panel">
    <button className="panel-close" onClick={onClose} aria-label="Close">×</button>
    <button className="panel-minimize" onClick={onMinimize} aria-label="Minimize">—</button>
    <p className="eyebrow">ISOLATED EXPERIMENT WORKSPACE</p>
    <h2>Lab room</h2>
    <div className="lab-history-toolbar"><button onClick={onUndo} disabled={!canUndo} aria-label="Previous LAB settings">←</button><button onClick={onRedo} disabled={!canRedo} aria-label="Next LAB settings">→</button><button onClick={onLoadHybrid}>LOAD HYBRID</button><button className="apply-hybrid" onClick={onApplyToHybrid}>APPLY LAB → HYBRID</button></div>
    <p className="lab-isolation-note"><i />Changes remain inside LAB until explicitly applied to the living Hybrid.</p>
    <section className="lab-preset-library"><p className="eyebrow">SAVED PRESETS</p><div className="preset-save"><input value={presetName} maxLength={36} placeholder={`Phenotype ${savedPresets.length + 1}`} onChange={(event) => setPresetName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') savePreset() }} /><button onClick={savePreset}>SAVE CURRENT</button></div>{savedPresets.length ? <div className="saved-preset-list">{savedPresets.map((preset) => <article key={preset.id}><button onClick={() => loadPreset(preset)}><strong>{preset.name}</strong><small>{new Date(preset.createdAt).toLocaleDateString()}</small></button><button className="delete-preset" onClick={() => setSavedPresets((current) => current.filter((item) => item.id !== preset.id))} aria-label={`Delete ${preset.name}`}>×</button></article>)}</div> : <small className="empty-presets">No saved phenotypes yet. Settings stay on this device.</small>}</section>
    <section className="lab-section phenotype-presets"><p className="eyebrow">CASUAL PHENOTYPES</p><div><button onClick={applyCasualPhenotype}>✦ GENERATE CASUAL</button>{Object.entries(phenotypePresets).map(([name, preset]) => <button key={name} onClick={() => onConfiguration({ appearance: { ...appearance, ...preset }, visual, environment })}>{name.toUpperCase()}</button>)}</div><small>Produces an experimental character inside the isolated LAB room.</small></section>
    <section className="lab-section"><p className="eyebrow">FORM · ARCHITECTURE</p>{formControls.map(([key, label, min, max, step]) => <label key={key}><span>{label}</span><input type="range" min={min} max={max} step={step} value={appearance[key]} onChange={(event) => onAppearance({ ...appearance, [key]: Number(event.target.value) })} /><em>{appearance[key].toFixed(2)}</em></label>)}</section>
    <section className="lab-section"><p className="eyebrow">COLOUR · STRUCTURE</p>{appearanceControls.map(([key, label, min, max, step]) => <label key={key}><span>{label}</span><input type="range" min={min} max={max} step={step} value={appearance[key]} onChange={(event) => onAppearance({ ...appearance, [key]: Number(event.target.value) })} /><em>{key === 'lineDensity' ? appearance[key] : appearance[key].toFixed(2)}</em></label>)}</section>
    <section className="lab-section"><p className="eyebrow">MATERIAL · AURA</p>{materialControls.map(([key, label, min, max, step]) => <label key={key}><span>{label}</span><input type="range" min={min} max={max} step={step} value={appearance[key]} onChange={(event) => onAppearance({ ...appearance, [key]: Number(event.target.value) })} /><em>{appearance[key].toFixed(2)}</em></label>)}</section>
    <section className="lab-section"><p className="eyebrow">RARE-ELEMENT FOUNDATION</p>{rootControls.map(([key, label, min, max, step]) => <label key={key}><span>{label}</span><input type="range" min={min} max={max} step={step} value={appearance[key]} onChange={(event) => onAppearance({ ...appearance, [key]: Number(event.target.value) })} /><em>{key === 'rootCount' ? Math.round(appearance[key]) : appearance[key].toFixed(2)}</em></label>)}</section>
    <section className="lab-section"><p className="eyebrow">AUDIO · MOTION</p><label><span>Line movement</span><input aria-label="Line movement" type="range" min="0" max="100" step="0.25" value={lineMovementToControl(visual.motion)} onChange={(event) => onVisual({ ...visual, motion: lineMovementFromControl(Number(event.target.value)) })} /><em>{visual.motion.toFixed(2)}</em></label>{visualControls.map(([key, label, min, max]) => <label key={key}><span>{label}</span><input type="range" min={min} max={max} step="0.05" value={visual[key]} onChange={(event) => onVisual({ ...visual, [key]: Number(event.target.value) })} /><em>{visual[key].toFixed(2)}</em></label>)}</section>
    <section className="lab-section"><p className="eyebrow">LAB LIGHTING</p><div className="lighting-presets">{(['balanced', 'dramatic', 'nocturne'] as const).map((preset) => <button key={preset} className={environment.lighting.preset === preset ? 'active' : ''} onClick={() => setLightingPreset(preset)}>{preset.toUpperCase()}</button>)}</div>{(['key', 'fill', 'rim'] as const).map((light) => <label key={light}><span>{light.toUpperCase()}</span><input type="range" min="0" max="7" step="0.05" value={environment.lighting[light]} onChange={(event) => setLight(light, Number(event.target.value))} /><em>{environment.lighting[light].toFixed(2)}</em></label>)}</section>
    <button className="lab-reset" onClick={() => onConfiguration({ appearance: defaultLabAppearance, visual: defaultVisualSettings, environment: defaultEnvironmentSettings })}>RESET LAB EXPERIMENT</button>
  </aside>
}
