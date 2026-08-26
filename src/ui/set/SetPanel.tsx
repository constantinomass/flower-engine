import { lightingPresets, type EnvironmentSettings, type LightingPreset, type SetScenario } from '../../types/environment'
import { rareElementGems } from '../../data/gems'

const scenarios: Array<[SetScenario, string, string]> = [
  ['black', 'BLACK SET', 'Gloss-black stage with spatial rings'],
  ['hacker', 'HACKER MODE', 'Green-black terminal architecture and matrix telemetry'],
  ['alien', 'ALIEN MODE', 'Grand-gothic spacecraft chamber and nonhuman technology'],
  ['luxury', 'SUPER LUXURY', 'White stone, gold structure and fluid miniature forms'],
]

const presets: Array<[LightingPreset, string]> = [['balanced', 'BALANCED'], ['dramatic', 'DRAMATIC'], ['nocturne', 'NOCTURNE']]

export function SetPanel({ settings, onSettings, onClose, onMinimize }: { settings: EnvironmentSettings; onSettings: (settings: EnvironmentSettings) => void; onClose: () => void; onMinimize: () => void }) {
  const selectPreset = (preset: LightingPreset) => onSettings({ ...settings, lighting: { preset, ...lightingPresets[preset] } })
  const setLight = (key: 'key' | 'fill' | 'rim', value: number) => onSettings({ ...settings, lighting: { ...settings.lighting, preset: settings.lighting.preset, [key]: value } })
  return <aside className="panel set-panel">
    <button className="panel-close" onClick={onClose} aria-label="Close">×</button>
    <button className="panel-minimize" onClick={onMinimize} aria-label="Minimize">—</button>
    <p className="eyebrow">THREE-DIMENSIONAL ENVIRONMENT</p>
    <h2>Set</h2>
    <div className="set-scenarios">
      {scenarios.map(([id, label, description]) => <button key={id} className={settings.scenario === id ? 'active' : ''} onClick={() => onSettings({ ...settings, scenario: id })}>
        <i /><span><strong>{label}</strong><small>{description}</small></span>
      </button>)}
    </div>
    <section className="gem-foundation-data"><p className="eyebrow">RARE-ELEMENT FOUNDATION · GIA DATA</p>{rareElementGems.map((gem) => <a key={gem.id} href={gem.source} target="_blank" rel="noreferrer"><strong>{gem.name}</strong><span>{gem.chemistry}</span><small>MOHS {gem.mohs[0]}–{gem.mohs[1]} · RI {gem.refractiveIndex[0]}–{gem.refractiveIndex[1]} · SG {gem.specificGravity}</small></a>)}</section>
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
