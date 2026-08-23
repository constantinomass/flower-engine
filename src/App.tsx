import { lazy, Suspense, useEffect, useState } from 'react'
import { controller } from './app/AudioPlantController'
import { useAudioPlant } from './app/useAudioPlant'
import { FeedPanel } from './ui/feed/FeedPanel'
import { BiologyPanel } from './ui/biology/BiologyPanel'
import { MemoryPanel } from './ui/memory/MemoryPanel'
import { DebugLab } from './ui/debug/DebugLab'
import { ReactiveWave } from './ui/habitat/ReactiveWave'
import { AbletonIcon, BiologyIcon, FeedIcon, GenealogyIcon, MemoryIcon, MotionIcon, SetIcon } from './ui/icons/NavIcons'
import { defaultVisualSettings, type VisualSettings } from './types/visual'
import { HabitatScene } from './rendering/environment/HabitatScene'
import { SceneErrorBoundary } from './rendering/environment/SceneErrorBoundary'
import { SetPanel } from './ui/set/SetPanel'
import { defaultEnvironmentSettings, type EnvironmentSettings } from './types/environment'
import { AbletonPanel } from './ui/ableton/AbletonPanel'
import { defaultLabAppearance, type LabAppearanceSettings } from './types/lab'
import { LabPanel } from './ui/lab/LabPanel'
import { useFloatingPanels } from './ui/floating/useFloatingPanels'

type Panel = 'feed' | 'biology' | 'memory' | 'motion' | 'set' | 'ableton' | 'lab' | undefined

const MotionPanel = lazy(() => import('./ui/motion/MotionPanel').then((module) => ({ default: module.MotionPanel })))

const formatHours = (seconds: number) => seconds < 3600 ? `${Math.floor(seconds / 60)} MIN` : `${(seconds / 3600).toFixed(seconds < 36000 ? 1 : 0)} AUDIO HOURS`

export default function App() {
  useFloatingPanels()
  const state = useAudioPlant()
  const [panel, setPanel] = useState<Panel>()
  const [plantScale, setPlantScale] = useState(1)
  const [autoRotate, setAutoRotate] = useState(true)
  const [sceneReady, setSceneReady] = useState(false)
  const [cameraResetToken, setCameraResetToken] = useState(0)
  const [visualSettings, setVisualSettings] = useState<VisualSettings>(defaultVisualSettings)
  const [environmentSettings, setEnvironmentSettings] = useState<EnvironmentSettings>(defaultEnvironmentSettings)
  const [appearance, setAppearance] = useState<LabAppearanceSettings>({ ...defaultLabAppearance })
  useEffect(() => { void controller.initialise(); return () => { if (controller.getSnapshot().feeding) void controller.stop() } }, [])
  const plant = state.plant
  return (
    <main className={`app${state.feeding ? ' feeding' : ''}${environmentSettings.scenario !== 'cyclorama' ? ' dark-environment' : ''}`}>
      <div className="grain" />
      <header className="topbar">
        <a className="wordmark" href="#" onClick={(event) => event.preventDefault()}><i />AUDIO PLANT<sup>α</sup></a>
        <div className="view-tabs" role="tablist" aria-label="Organism renderer">
          <button role="tab" aria-selected="true" className="active">HYBRID</button>
          <button role="tab" aria-selected={panel === 'lab'} className={panel === 'lab' ? 'active' : ''} onClick={() => { setPanel((current) => current === 'lab' ? undefined : 'lab'); controller.setDebug(false) }}>PHENOTYPE LAB</button>
        </div>
        <p>{state.feeding ? 'ABSORBING' : plant.audioSeconds > 0 ? 'RESTING' : 'DORMANT SEED'}<span className={state.feeding ? 'status live' : 'status'} /></p>
        <button className="lab-button" onClick={() => { setPanel(undefined); controller.setDebug(!state.debug) }}>GROWTH</button>
      </header>

      <section className="habitat">
        <SceneErrorBoundary>
          <HabitatScene plant={plant} controller={controller} plantScale={plantScale} visualSettings={visualSettings} environmentSettings={environmentSettings} appearance={appearance} autoRotate={autoRotate} cameraResetToken={cameraResetToken} onReady={() => setSceneReady(true)} />
        </SceneErrorBoundary>
        <div className={sceneReady ? 'scene-init ready' : 'scene-init'}><i /><strong>INITIALISING HYBRID</strong><span>Unified living organism and phenotype laboratory</span></div>
        <div className="specimen-label left-label"><span>AGE</span><strong>{formatHours(plant.audioSeconds)}</strong></div>
        <div className="specimen-label right-label"><span>FORM</span><strong>{plant.phenotype.nodes.length} ORGANS</strong></div>
        {!state.feeding && plant.audioSeconds < 1 && <div className="birth-copy"><p>AWAITING THE FIRST SOUND</p><span>Music will germinate this organism.</span></div>}
        {state.error && <button className="error-toast" onClick={() => setPanel('feed')}>{state.error}</button>}
        <div className="plant-zoom" aria-label="Plant zoom controls">
          <span>PLANT {Math.round(plantScale * 100)}%</span>
          <button className={autoRotate ? 'rotate-toggle active' : 'rotate-toggle'} onClick={() => setAutoRotate((value) => !value)} aria-label="Toggle automatic plant rotation">↻</button>
          <button onClick={() => setCameraResetToken((value) => value + 1)} aria-label="Reset point of view" title="Reset point of view">⌖</button>
          <button onClick={() => setPlantScale((value) => Math.max(0.2, +(value - 0.2).toFixed(2)))} aria-label="Zoom plant out">−</button>
          <button onClick={() => setPlantScale(1)} aria-label="Reset plant zoom">•</button>
          <button onClick={() => setPlantScale((value) => Math.min(3.5, +(value + 0.2).toFixed(2)))} aria-label="Zoom plant in">＋</button>
        </div>
        <div className={`age-preview${state.previewHours ? ' active' : ''}`} aria-label="Organism age preview controls">
          <span>{state.previewHours === 0 ? 'LIVING AGE' : state.previewHours < 0 ? `YOUNGER ${Math.abs(state.previewHours)}H` : `OLDER +${state.previewHours}H`}</span>
          <button onClick={() => controller.previewGrowth(-50)} aria-label="Preview fifty hours younger">−50</button>
          <button onClick={() => controller.previewGrowth(-10)} aria-label="Preview ten hours younger">−10</button>
          <button className="age-live" disabled={state.previewHours === 0} onClick={() => controller.exitPreview()} aria-label="Return to living plant">LIVE</button>
          <button onClick={() => controller.previewGrowth(10)} aria-label="Preview ten hours older">+10</button>
          <button onClick={() => controller.previewGrowth(50)} aria-label="Preview fifty hours older">+50</button>
        </div>
      </section>

      <nav className="dock" aria-label="Primary">
        <ReactiveWave active={state.feeding} />
        <div className="dock-divider" />
        <button className={panel === 'feed' ? 'active' : ''} onClick={() => { controller.setDebug(false); setPanel(panel === 'feed' ? undefined : 'feed') }}><FeedIcon /><span>Feed</span></button>
        <button className={panel === 'memory' ? 'active' : ''} onClick={() => { controller.setDebug(false); setPanel(panel === 'memory' ? undefined : 'memory') }}><MemoryIcon /><span>Memory</span></button>
        <button className={panel === 'biology' ? 'active' : ''} onClick={() => { controller.setDebug(false); setPanel(panel === 'biology' ? undefined : 'biology') }}><BiologyIcon /><span>Biology</span></button>
        <button className={panel === 'motion' ? 'active' : ''} onClick={() => { controller.setDebug(false); setPanel(panel === 'motion' ? undefined : 'motion') }}><MotionIcon /><span>Motion</span></button>
        <button className={panel === 'set' ? 'active' : ''} onClick={() => { controller.setDebug(false); setPanel(panel === 'set' ? undefined : 'set') }}><SetIcon /><span>Set</span></button>
        <button className={panel === 'ableton' ? 'active' : ''} onClick={() => { controller.setDebug(false); setPanel(panel === 'ableton' ? undefined : 'ableton') }}><AbletonIcon /><span>Ableton</span></button>
        <button disabled title="Genealogy inspection is part of the next morphology milestone"><GenealogyIcon /><span>Genealogy</span></button>
      </nav>

      {panel === 'feed' && <FeedPanel active={state.feeding} sourceLabel={state.sourceLabel} onClose={() => setPanel(undefined)} />}
      {panel === 'biology' && <BiologyPanel plant={plant} visualSettings={visualSettings} plantScale={plantScale} onVisualSettings={setVisualSettings} onPlantScale={setPlantScale} onClose={() => setPanel(undefined)} />}
      {panel === 'memory' && <MemoryPanel plant={plant} onClose={() => setPanel(undefined)} />}
      {panel === 'motion' && <Suspense fallback={<aside className="panel"><p className="eyebrow">LOADING LOCAL VISION</p></aside>}><MotionPanel onClose={() => setPanel(undefined)} /></Suspense>}
      {panel === 'set' && <SetPanel settings={environmentSettings} onSettings={setEnvironmentSettings} onClose={() => setPanel(undefined)} />}
      {panel === 'ableton' && <AbletonPanel onClose={() => setPanel(undefined)} />}
      {panel === 'lab' && <LabPanel appearance={appearance} visual={visualSettings} environment={environmentSettings} onAppearance={setAppearance} onVisual={setVisualSettings} onEnvironment={setEnvironmentSettings} onClose={() => setPanel(undefined)} />}
      {state.debug && <DebugLab state={state} />}
    </main>
  )
}
