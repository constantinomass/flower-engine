import { lazy, Suspense, useEffect, useRef, useState } from 'react'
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
import { useLabWorkspace } from './ui/lab/useLabWorkspace'
import { videoLayerEngine } from './video/VideoLayerEngine'
import { videoOutputRouter } from './video/VideoOutputRouter'

type Panel = 'feed' | 'biology' | 'memory' | 'motion' | 'set' | 'ableton' | 'lab' | undefined
type ViewMode = 'hybrid' | 'lab'
const GENIE_DURATION = 280

const MotionPanel = lazy(() => import('./ui/motion/MotionPanel').then((module) => ({ default: module.MotionPanel })))

const formatHours = (seconds: number) => seconds < 3600 ? `${Math.floor(seconds / 60)} MIN` : `${(seconds / 3600).toFixed(seconds < 36000 ? 1 : 0)} AUDIO HOURS`

export default function App() {
  useFloatingPanels()
  const state = useAudioPlant()
  const [panel, setPanel] = useState<Panel>()
  const [panelMinimized, setPanelMinimized] = useState(false)
  const [panelMotion, setPanelMotion] = useState<'opening' | 'closing' | 'minimizing' | 'expanding'>()
  const panelTimer = useRef<number | undefined>(undefined)
  const [view, setView] = useState<ViewMode>('hybrid')
  const [plantScale, setPlantScale] = useState(1)
  const [autoRotate, setAutoRotate] = useState(true)
  const [sceneReady, setSceneReady] = useState(false)
  const [cameraResetToken, setCameraResetToken] = useState(0)
  const [visualSettings, setVisualSettings] = useState<VisualSettings>(defaultVisualSettings)
  const [environmentSettings, setEnvironmentSettings] = useState<EnvironmentSettings>(defaultEnvironmentSettings)
  const [appearance, setAppearance] = useState<LabAppearanceSettings>({ ...defaultLabAppearance })
  const lab = useLabWorkspace({ appearance: defaultLabAppearance, visual: defaultVisualSettings, environment: defaultEnvironmentSettings })
  useEffect(() => { void controller.initialise(); return () => { if (controller.getSnapshot().feeding) void controller.stop(); videoLayerEngine.dispose(); videoOutputRouter.dispose() } }, [])
  useEffect(() => () => { if (panelTimer.current) window.clearTimeout(panelTimer.current) }, [])
  const plant = state.plant
  const activeAppearance = view === 'lab' ? lab.configuration.appearance : appearance
  const activeVisual = view === 'lab' ? lab.configuration.visual : visualSettings
  const activeEnvironment = view === 'lab' ? lab.configuration.environment : environmentSettings
  const clearPanelTimer = () => { if (panelTimer.current) window.clearTimeout(panelTimer.current) }
  const closePanel = () => {
    if (!panel) return
    clearPanelTimer(); setPanelMotion('closing')
    panelTimer.current = window.setTimeout(() => { setPanel(undefined); setPanelMinimized(false); setPanelMotion(undefined) }, GENIE_DURATION)
  }
  const minimizePanel = () => {
    clearPanelTimer(); setPanelMotion('minimizing')
    panelTimer.current = window.setTimeout(() => { setPanelMinimized(true); setPanelMotion(undefined) }, GENIE_DURATION)
  }
  const restorePanel = () => {
    clearPanelTimer(); setPanelMinimized(false); setPanelMotion('expanding')
    panelTimer.current = window.setTimeout(() => setPanelMotion(undefined), GENIE_DURATION)
  }
  const openPanel = (next: Exclude<Panel, undefined>) => {
    if (panel === next) { if (panelMinimized) restorePanel(); else closePanel(); return }
    clearPanelTimer(); setPanel(next); setPanelMinimized(false); setPanelMotion('opening')
    panelTimer.current = window.setTimeout(() => setPanelMotion(undefined), GENIE_DURATION)
  }
  const applyLabToHybrid = () => {
    setAppearance({ ...lab.configuration.appearance })
    setVisualSettings({ ...lab.configuration.visual })
    setEnvironmentSettings({ ...lab.configuration.environment, lighting: { ...lab.configuration.environment.lighting } })
  }
  return (
    <main className={`app set-${activeEnvironment.scenario}${state.feeding ? ' feeding' : ''}${view === 'lab' ? ' lab-room' : ''}${activeEnvironment.scenario !== 'luxury' ? ' dark-environment' : ''}`}>
      <div className="grain" />
      {activeEnvironment.scenario !== 'black' && <div className="set-mode-overlay" aria-hidden="true"><span>{activeEnvironment.scenario === 'hacker' ? '01010011 · ROOT://GENOME · SIGNAL TRACE · 01100001' : activeEnvironment.scenario === 'alien' ? 'ÆTHER NAVIS · SIGNAL RELIC · NONHUMAN BIOSYSTEM' : 'AUREUM / FLUID STONE / PRIVATE SPECIMEN'}</span><i /><b>{activeEnvironment.scenario.toUpperCase()}</b></div>}
      <header className="topbar">
        <a className="wordmark" href="#" onClick={(event) => event.preventDefault()}><i />AUDIO PLANT<sup>α</sup></a>
        <div className="view-tabs" role="tablist" aria-label="Organism renderer">
          <button role="tab" aria-selected={view === 'hybrid'} className={view === 'hybrid' ? 'active' : ''} onClick={() => { setView('hybrid'); if (panel === 'lab') closePanel() }}>HYBRID</button>
          <button role="tab" aria-selected={view === 'lab'} className={view === 'lab' ? 'active' : ''} onClick={() => { setView('lab'); openPanel('lab'); controller.setDebug(false) }}>LAB ROOM</button>
        </div>
        <p>{state.behaviourState.toUpperCase()}<span className={state.feeding ? 'status live' : 'status'} /></p>
        <button className="lab-button" onClick={() => { closePanel(); controller.setDebug(!state.debug) }}>GROWTH</button>
      </header>

      <section className="habitat">
        <SceneErrorBoundary>
          <HabitatScene plant={plant} controller={controller} plantScale={plantScale} visualSettings={activeVisual} environmentSettings={activeEnvironment} appearance={activeAppearance} autoRotate={autoRotate} cameraResetToken={cameraResetToken} onReady={() => setSceneReady(true)} />
        </SceneErrorBoundary>
        <div className={sceneReady ? 'scene-init ready' : 'scene-init'}><i /><strong>INITIALISING AUDIO PLANT</strong><span>Persistent renderer · isolated phenotype workspaces</span></div>
        {view === 'lab' && <div className="lab-room-badge"><i />ISOLATED LAB STATE</div>}
        <div className="specimen-label left-label"><span>AGE</span><strong>{formatHours(plant.audioSeconds)}</strong></div>
        <div className="specimen-label right-label"><span>FORM</span><strong>{plant.phenotype.nodes.length} ORGANS</strong></div>
        {!state.feeding && plant.audioSeconds < 1 && <div className="birth-copy"><p>AWAITING THE FIRST SOUND</p><span>Music will germinate this organism.</span></div>}
        {state.error && <button className="error-toast" onClick={() => openPanel('feed')}>{state.error}</button>}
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
        <button className={panel === 'feed' ? 'active' : ''} onClick={() => { controller.setDebug(false); openPanel('feed') }}><FeedIcon /><span>Feed</span></button>
        <button className={panel === 'memory' ? 'active' : ''} onClick={() => { controller.setDebug(false); openPanel('memory') }}><MemoryIcon /><span>Memory</span></button>
        <button className={panel === 'biology' ? 'active' : ''} onClick={() => { controller.setDebug(false); openPanel('biology') }}><BiologyIcon /><span>Biology</span></button>
        <button className={panel === 'motion' ? 'active' : ''} onClick={() => { controller.setDebug(false); openPanel('motion') }}><MotionIcon /><span>Motion</span></button>
        <button className={panel === 'set' ? 'active' : ''} onClick={() => { controller.setDebug(false); openPanel('set') }}><SetIcon /><span>Set</span></button>
        <button className={panel === 'ableton' ? 'active' : ''} onClick={() => { controller.setDebug(false); openPanel('ableton') }}><AbletonIcon /><span>Ableton</span></button>
        <button disabled title="Genealogy inspection is part of the next morphology milestone"><GenealogyIcon /><span>Genealogy</span></button>
      </nav>

      {panel && <div className={`panel-stage${panelMinimized ? ' minimized' : ''}${panelMotion ? ` genie-${panelMotion}` : ''}`}>
        {panel === 'feed' && <FeedPanel active={state.feeding} sourceLabel={state.sourceLabel} onClose={closePanel} onMinimize={minimizePanel} />}
        {panel === 'biology' && <BiologyPanel plant={plant} visualSettings={activeVisual} plantScale={plantScale} onVisualSettings={view === 'lab' ? lab.setVisual : setVisualSettings} onPlantScale={setPlantScale} onClose={closePanel} onMinimize={minimizePanel} />}
        {panel === 'memory' && <MemoryPanel plant={plant} onClose={closePanel} onMinimize={minimizePanel} />}
        {panel === 'motion' && <Suspense fallback={<aside className="panel"><p className="eyebrow">LOADING LOCAL VISION</p></aside>}><MotionPanel onClose={closePanel} onMinimize={minimizePanel} /></Suspense>}
        {panel === 'set' && <SetPanel settings={activeEnvironment} onSettings={view === 'lab' ? lab.setEnvironment : setEnvironmentSettings} onClose={closePanel} onMinimize={minimizePanel} />}
        {panel === 'ableton' && <AbletonPanel onClose={closePanel} onMinimize={minimizePanel} />}
        {panel === 'lab' && <LabPanel appearance={lab.configuration.appearance} visual={lab.configuration.visual} environment={lab.configuration.environment} onAppearance={lab.setAppearance} onVisual={lab.setVisual} onEnvironment={lab.setEnvironment} onConfiguration={lab.commit} canUndo={lab.canUndo} canRedo={lab.canRedo} onUndo={lab.undo} onRedo={lab.redo} onApplyToHybrid={applyLabToHybrid} onLoadHybrid={() => lab.commit({ appearance, visual: visualSettings, environment: environmentSettings })} onClose={closePanel} onMinimize={minimizePanel} />}
      </div>}
      {panel && panelMinimized && <button className="panel-restore" onClick={restorePanel}><i />{panel.toUpperCase()} <span>RESTORE</span></button>}
      {state.debug && <DebugLab state={state} />}
    </main>
  )
}
