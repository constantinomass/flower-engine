import { lightingPresets, type EnvironmentSettings, type LightingPreset, type SetScenario } from '../../types/environment'

const scenarios: Array<[SetScenario, string, string]> = [
  ['black', 'BLACK SET', 'Gloss-black stage with spatial rings'],
  ['cyclorama', 'CYC', 'Diffuse architectural cyclorama'],
  ['chamber', 'CHAMBER', 'Vertical biological containment field'],
  ['deep-space', 'DEEP SPACE', 'Sparse suspended stellar field'],
]

const presets: Array<[LightingPreset, string]> = [['balanced', 'BALANCED'], ['dramatic', 'DRAMATIC'], ['nocturne', 'NOCTURNE']]

export function SetPanel({ settings, onSettings, onClose }: { settings: EnvironmentSettings; onSettings: (settings: EnvironmentSettings) => void; onClose: () => void }) {
  const selectPreset = (preset: LightingPreset) => onSettings({ ...settings, lighting: { preset, ...lightingPresets[preset] } })
  const setLight = (key: 'key' | 'fill' | 'rim', value: number) => onSettings({ ...settings, lighting: { ...settings.lighting, preset: settings.lighting.preset, [key]: value } })
  return <aside className="panel set-panel">
    <button className="panel-close" onClick={onClose} aria-label="Close">×</button>
    <p className="eyebrow">THREE-DIMENSIONAL ENVIRONMENT</p>
    <h2>Set</h2>
    <div className="set-scenarios">
      {scenarios.map(([id, label, description]) => <button key={id} className={settings.scenario === id ? 'active' : ''} onClick={() => onSettings({ ...settings, scenario: id })}>
        <i /><span><strong>{label}</strong><small>{description}</small></span>
      </button>)}
    </div>
    <div className="lighting-config">
      <p className="eyebrow">LIGHTING · THREE POINT</p>
      <div className="lighting-presets">{presets.map(([id, label]) => <button key={id} className={settings.lighting.preset === id ? 'active' : ''} onClick={() => selectPreset(id)}>{label}</button>)}</div>
      {(['key', 'fill', 'rim'] as const).map((light) => <label key={light}>
        <span>{light.toUpperCase()}</span><input type="range" min="0" max="6" step="0.05" value={settings.lighting[light]} onChange={(event) => setLight(light, Number(event.target.value))} /><em>{settings.lighting[light].toFixed(2)}</em>
      </label>)}
      <div className="light-diagram"><i className="key" /><i className="fill" /><i className="rim" /><b>ORGANISM</b></div>
    </div>
  </aside>
}
