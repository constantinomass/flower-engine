import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { neutralAesthetic } from '../../perception/aestheticModel'
import { controller } from '../../app/AudioPlantController'
import type { AppSnapshot } from '../../app/AudioPlantController'
import { SpectrumAnalyser } from './SpectrumAnalyser'

const GENIE_DURATION = 280

export function DebugLab({ state }: { state: AppSnapshot }) {
  const [minimized, setMinimized] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [genie, setGenie] = useState<'minimizing' | 'expanding' | undefined>('expanding')
  const [bounds, setBounds] = useState(() => {
    const mobile = window.innerWidth < 700
    const width = Math.min(680, Math.max(260, window.innerWidth - (mobile ? 94 : 220)))
    return { x: mobile ? 80 : 104, y: mobile ? 80 : 100, width, height: Math.min(470, window.innerHeight - 100) }
  })
  const restoreBounds = useRef(bounds)
  const frame = state.lastFrame
  useEffect(() => { const timer = window.setTimeout(() => setGenie(undefined), GENIE_DURATION); return () => window.clearTimeout(timer) }, [])
  const closeLab = () => { setGenie('minimizing'); window.setTimeout(() => controller.setDebug(false), GENIE_DURATION) }
  const simulate = (days: number, chaotic = false) => {
    const profile = neutralAesthetic()
    if (chaotic) { profile.stableChaotic = 0.9; profile.smoothAbrasive = 0.8; profile.predictableSurprising = 0.86; profile.tonalNoisy = 0.75 }
    else { profile.stableChaotic = -0.8; profile.hypnoticNarrative = -0.75; profile.drySpacious = 0.8; profile.smoothAbrasive = -0.65 }
    controller.simulate({ days, minutesPerDay: 120, aestheticProfile: profile, energy: 0.58 })
  }
  const beginDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('button')) return
    const start = { x: event.clientX, y: event.clientY, left: bounds.x, top: bounds.y }
    const move = (pointer: PointerEvent) => setBounds((current) => ({
      ...current,
      x: Math.max(8, Math.min(window.innerWidth - (minimized ? 260 : current.width) - 8, start.left + pointer.clientX - start.x)),
      y: Math.max(76, Math.min(window.innerHeight - 48, start.top + pointer.clientY - start.y)),
    }))
    const finish = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', finish) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
  }
  const beginResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    const start = { x: event.clientX, y: event.clientY, width: bounds.width, height: bounds.height }
    const move = (pointer: PointerEvent) => setBounds((current) => ({
      ...current,
      width: Math.max(Math.min(360, window.innerWidth - current.x - 8), Math.min(window.innerWidth - current.x - 8, start.width + pointer.clientX - start.x)),
      height: Math.max(300, Math.min(window.innerHeight - current.y - 8, start.height + pointer.clientY - start.y)),
    }))
    const finish = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', finish) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
  }
  const toggleExpanded = () => {
    if (expanded) setBounds(restoreBounds.current)
    else {
      restoreBounds.current = bounds
      const mobile = window.innerWidth < 700
      setBounds({ x: mobile ? 80 : 104, y: mobile ? 76 : 86, width: Math.max(260, window.innerWidth - (mobile ? 94 : 124)), height: Math.max(300, window.innerHeight - (mobile ? 88 : 106)) })
    }
    setExpanded(!expanded)
    setMinimized(false)
    setGenie('expanding')
    window.setTimeout(() => setGenie(undefined), GENIE_DURATION)
  }
  const toggleMinimized = () => {
    if (minimized) {
      setMinimized(false)
      setGenie('expanding')
      window.setTimeout(() => setGenie(undefined), GENIE_DURATION)
    } else {
      setGenie('minimizing')
      window.setTimeout(() => { setMinimized(true); setGenie(undefined) }, GENIE_DURATION)
    }
  }
  return (
    <section
      className={`debug-lab${minimized ? ' minimized' : ''}${expanded ? ' expanded' : ''}${genie ? ` genie-${genie}` : ''}`}
      style={{ left: bounds.x, top: bounds.y, width: minimized ? 260 : bounds.width, height: minimized ? 'auto' : bounds.height }}
    >
      <header onPointerDown={beginDrag}>
        <strong><i />GROWTH LAB</strong>
        <div className="lab-window-actions">
          <button onClick={toggleMinimized} aria-label={minimized ? 'Restore Growth Lab' : 'Minimize Growth Lab'}>{minimized ? '□' : '—'}</button>
          <button onClick={toggleExpanded} aria-label={expanded ? 'Reduce Growth Lab' : 'Expand Growth Lab'}>{expanded ? '↙' : '↗'}</button>
          <button onClick={closeLab} aria-label="Close Growth Lab">×</button>
        </div>
      </header>
      {!minimized && <>
        <SpectrumAnalyser minimized={minimized} />
        <div className="spectrum-scale"><span>32 Hz</span><span>250</span><span>1k</span><span>4k</span><span>16 kHz</span></div>
        <div className="debug-content">
          <div className="debug-bars">
            {(['bass', 'lowMid', 'mid', 'highMid', 'high', 'rms', 'peak', 'transient'] as const).map((key) => {
              const value = Math.min(1, frame?.[key] ?? 0)
              return <label key={key}><span>{key}</span><div className="peak-track"><i style={{ width: `${value * 100}%` }} /><b style={{ left: `${value * 100}%` }} /></div><em>{Math.round(value * 100)}</em></label>
            })}
          </div>
          <div className="lab-data">
            <dl><dt>nodes</dt><dd>{state.plant.phenotype.nodes.length}</dd><dt>growth energy</dt><dd>{state.plant.metabolism.growthEnergy.toFixed(2)}</dd><dt>hydration</dt><dd>{state.plant.metabolism.hydration.toFixed(2)}</dd><dt>music</dt><dd>{state.classification?.category ?? 'listening…'}</dd><dt>confidence</dt><dd>{state.classification ? `${Math.round(state.classification.confidence * 100)}%` : '—'}</dd><dt>proposal</dt><dd>{state.currentProposal ?? 'dormant'}</dd></dl>
            {state.classification && <p className="classification-tags">{state.classification.tags.join(' · ')}</p>}
            <div className="time-preview">
              <span>GROWTH PREVIEW <b>{state.previewHours ? `${state.previewHours > 0 ? '+' : '−'}${Math.abs(state.previewHours)}H` : 'LIVE'}</b></span>
              <div><button onClick={() => controller.previewGrowth(-50)}>−50h</button><button onClick={() => controller.previewGrowth(-10)}>−10h</button><button onClick={() => controller.previewGrowth(10)}>+10h</button><button onClick={() => controller.previewGrowth(50)}>+50h</button></div>
              {state.previewHours !== 0 && <button className="return-live" onClick={() => controller.exitPreview()}>Return to living plant</button>}
            </div>
            <div className="sim-actions"><button onClick={() => simulate(7)}>+ 7d ambient</button><button onClick={() => simulate(30, true)}>+ 30d noise</button></div>
          </div>
        </div>
      </>}
      {!minimized && <button className="lab-resize-handle" onPointerDown={beginResize} aria-label="Resize Growth Lab" />}
    </section>
  )
}
