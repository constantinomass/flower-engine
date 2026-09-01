import { useEffect, useState } from 'react'
import { controller, type TimelineProjectionProfile } from '../../app/AudioPlantController'
import type { PlantMind } from '../../types/plant'
import { useMusicRecognition } from '../../features/musicRecognition/useMusicRecognition'

const formatDate = (value: string) => new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: '2-digit' }).format(new Date(value))
const formatTime = (value: string) => new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date(value))
const timelineLabel = (hours: number) => hours === 0 ? 'LIVING PRESENT' : hours < 0 ? `${Math.abs(hours)} HOURS AGO` : `+${hours} HOURS PROJECTED`

export function MemoryPanel({ plant, previewHours, onClose, onMinimize }: { plant: PlantMind; previewHours: number; onClose: () => void; onMinimize: () => void }) {
  const events = [...plant.memories].reverse().slice(0, 12)
  const recognition = useMusicRecognition()
  const [cursor, setCursor] = useState(previewHours)
  const [profile, setProfile] = useState<TimelineProjectionProfile>('established')
  useEffect(() => setCursor(previewHours), [previewHours])
  const preview = (hours = cursor, projection = profile) => {
    setCursor(hours)
    if (hours === 0) controller.exitPreview()
    else controller.previewTimeline(hours, projection)
  }
  const chooseProfile = (next: TimelineProjectionProfile) => {
    setProfile(next)
    if (cursor > 0) controller.previewTimeline(cursor, next)
  }
  return (
    <aside className="panel memory-panel">
      <button className="panel-close" onClick={onClose} aria-label="Close">×</button>
      <button className="panel-minimize" onClick={onMinimize} aria-label="Minimize">—</button>
      <p className="eyebrow">MORPHOLOGICAL MEMORY</p>
      <h2>{plant.memories.length} encoded events · {recognition.history.length} recognised tracks</h2>
      <section className={`memory-time-machine${previewHours ? ' active' : ''}`}>
        <header><span><i />TIME MACHINE</span><b>{timelineLabel(cursor)}</b><button disabled={!previewHours} onClick={() => preview(0)}>← BACK TO LIVE</button></header>
        <div className="time-machine-readout"><span>FORMATION DATE</span><strong>{formatDate(plant.updatedAt)} <em>{formatTime(plant.updatedAt)}</em></strong><small>{plant.phenotype.nodes.length} ORGANS · {(plant.audioSeconds / 3600).toFixed(1)} AUDIO HOURS</small></div>
        <label><span>PAST</span><input aria-label="Plant formation timeline" type="range" min="-720" max="720" step="6" value={cursor} onChange={(event) => setCursor(Number(event.target.value))} onPointerUp={(event) => preview(Number(event.currentTarget.value))} onKeyUp={(event) => preview(Number(event.currentTarget.value))} /><span>FUTURE</span></label>
        <div className="time-machine-presets"><button onClick={() => preview(-168)}>−7D</button><button onClick={() => preview(-24)}>−24H</button><button className={!previewHours ? 'active' : ''} onClick={() => preview(0)}>NOW</button><button onClick={() => preview(24)}>+24H</button><button onClick={() => preview(168)}>+7D</button><button onClick={() => preview(720)}>+30D</button></div>
        <div className="projection-profiles"><span>FUTURE RESEARCH PRESSURE</span>{(['established', 'exploratory', 'specialized'] as const).map((value) => <button key={value} className={profile === value ? 'active' : ''} onClick={() => chooseProfile(value)}>{value.toUpperCase()}</button>)}</div>
        <div className="time-machine-actions"><button onClick={() => preview()}>PREVIEW FORMATION</button><button disabled={!previewHours} onClick={() => preview(0)}>RETURN TO LIVING PLANT</button></div>
        <p>Past positions reconstruct recorded organ provenance. Future positions are deterministic research projections—not saved growth—and compare established taste, exploration and specialization pressures.</p>
      </section>
      <section className="recognition-history">
        <header><span>PLANT LISTENING HISTORY</span><b>{recognition.history.length} MATCHES</b></header>
        <div>
          {recognition.history.slice(0, 12).map((event) => <article id={event.id} key={event.id}>
            <time dateTime={new Date(event.timestamp).toISOString()}><b>{formatTime(new Date(event.timestamp).toISOString())}</b><small>{formatDate(new Date(event.timestamp).toISOString())}</small></time>
            <p><strong>{event.recognition.artist ?? 'Unknown artist'}</strong><span>{event.recognition.title ?? 'Unknown recording'}</span></p>
            <em>{event.recognition.genre ?? event.recognition.provider}</em>
          </article>)}
          {!recognition.history.length && <p className="recognition-history-empty">No recognised tracks yet. Open Feed → Live Listening and press IDENTIFY.</p>}
        </div>
      </section>
      <div className="memory-list">
        {events.map((memory) => <article key={memory.id}><time dateTime={memory.createdAt}><b>{formatDate(memory.createdAt)}</b><small>{formatTime(memory.createdAt)}</small></time><p>{memory.recognitionEventId ? <a href={`#${memory.recognitionEventId}`}>{memory.description}</a> : memory.description}</p><span>{memory.kind}</span></article>)}
      </div>
    </aside>
  )
}
