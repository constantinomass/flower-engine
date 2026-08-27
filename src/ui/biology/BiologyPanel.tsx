import type { PlantMind } from '../../types/plant'
import { defaultVisualSettings, lineMovementFromControl, lineMovementToControl, type VisualSettings } from '../../types/visual'
import { touchDesignerLink } from '../../integrations/touchdesigner/TouchDesignerLink'
import { useTouchDesigner } from '../../integrations/touchdesigner/useTouchDesigner'

const metricLabels: Array<[keyof PlantMind['metabolism'], string]> = [
  ['vitality', 'Vitality'], ['hydration', 'Hydration'], ['growthEnergy', 'Growth energy'],
  ['resonance', 'Resonance'], ['novelty', 'Novelty'], ['diversity', 'Diversity'],
  ['complexity', 'Complexity'], ['stability', 'Stability'], ['memoryDepth', 'Memory depth'], ['entropy', 'Entropy'],
]

export function BiologyPanel({ plant, visualSettings, plantScale, onVisualSettings, onPlantScale, onClose, onMinimize }: {
  plant: PlantMind
  visualSettings: VisualSettings
  plantScale: number
  onVisualSettings: (settings: VisualSettings) => void
  onPlantScale: (scale: number) => void
  onClose: () => void
  onMinimize: () => void
}) {
  const touchDesigner = useTouchDesigner()
  const visualControls: Array<[keyof VisualSettings, string, number, number]> = [
    ['lineDistortion', 'Line distortion', 0, 3], ['reactivity', 'Audio reaction', 0.4, 3],
    ['glow', 'Internal light', 0.2, 2.5], ['particles', 'Ambient spores', 0, 2.5],
    ['wind', 'Wind force', 0, 3], ['flowerParticles', 'Flower amount', 0, 3],
    ['particleSize', 'Flower size', 0.2, 3], ['spectrumSpread', 'Spectrum spread', 0, 3],
    ['electricShock', 'Electric shock', 0, 3],
  ]
  return (
    <aside className="panel biology-panel">
      <button className="panel-close" onClick={onClose} aria-label="Close">×</button>
      <button className="panel-minimize" onClick={onMinimize} aria-label="Minimize">—</button>
      <p className="eyebrow">BIOLOGICAL INSTRUMENTATION</p>
      <h2>Current state</h2>
      <div className="metric-list">
        {metricLabels.map(([key, label]) => {
          const value = Math.min(1, plant.metabolism[key])
          return <div className="metric" key={key}><span>{label}</span><i><b style={{ width: `${value * 100}%` }} /></i><em>{value.toFixed(2)}</em></div>
        })}
      </div>
      <div className="visual-config">
        <p className="eyebrow">VISUAL PHENOTYPE</p>
        <label>
          <span>Line movement</span><input aria-label="Line movement" type="range" min="0" max="100" step="0.25" value={lineMovementToControl(visualSettings.motion)} onChange={(event) => onVisualSettings({ ...visualSettings, motion: lineMovementFromControl(Number(event.target.value)) })} /><em>{visualSettings.motion.toFixed(2)}</em>
        </label>
        {visualControls.map(([key, label, min, max]) => <label key={key}>
          <span>{label}</span><input type="range" min={min} max={max} step="0.05" value={visualSettings[key]} onChange={(event) => onVisualSettings({ ...visualSettings, [key]: Number(event.target.value) })} /><em>{visualSettings[key].toFixed(2)}</em>
        </label>)}
        <label><span>Organism size</span><input type="range" min="0.2" max="3.5" step="0.05" value={plantScale} onChange={(event) => onPlantScale(Number(event.target.value))} /><em>{Math.round(plantScale * 100)}%</em></label>
        <div className={`touchdesigner-link ${touchDesigner.status}`}>
          <span><i />TOUCHDESIGNER {touchDesigner.status.toUpperCase()}</span>
          <button onClick={() => touchDesigner.status === 'connected' || touchDesigner.status === 'connecting' ? touchDesignerLink.disconnect() : touchDesignerLink.connect()}>{touchDesigner.status === 'connected' ? 'UNLINK' : touchDesigner.status === 'connecting' ? 'CANCEL' : 'CREATE LINK'}</button>
          <small>{touchDesigner.endpoint}</small>
        </div>
        <button onClick={() => { onVisualSettings(defaultVisualSettings); onPlantScale(1) }}>Reset visual state</button>
      </div>
      <p className="genome-code">GENOME {plant.genome.seed.slice(0, 8).toUpperCase()} · GENERATION {plant.generation}</p>
    </aside>
  )
}
