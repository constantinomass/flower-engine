import { useAudioPlant } from '../../app/useAudioPlant'
import { inferAesthetic } from '../../perception/aestheticModel'
import type { AestheticVector } from '../../types/plant'
import type { MusicCategory } from '../../types/audio'

const categoryLabels: Record<MusicCategory, string> = {
  ambient: 'Ambient / spatial',
  'rhythmic-electronic': 'Rhythmic electronic',
  'organic-acoustic': 'Organic acoustic',
  'noise-industrial': 'Noise industrial',
  'melodic-tonal': 'Melodic tonal',
}

const axes: Array<[keyof AestheticVector, string, string, string]> = [
  ['organicSynthetic', 'Material', 'Organic', 'Synthetic'],
  ['warmCold', 'Temperature', 'Warm', 'Cold'],
  ['smoothAbrasive', 'Surface', 'Smooth', 'Abrasive'],
  ['minimalDense', 'Density', 'Minimal', 'Dense'],
  ['stableChaotic', 'Order', 'Stable', 'Chaotic'],
  ['drySpacious', 'Space', 'Dry', 'Spacious'],
  ['darkBright', 'Spectrum', 'Dark', 'Bright'],
  ['melodicTextural', 'Language', 'Melodic', 'Textural'],
]

export function AestheticInPanel({ active, sourceLabel, onStartMic, onStop, onOpenFile }: {
  active: boolean
  sourceLabel?: string
  onStartMic: () => Promise<void>
  onStop: () => Promise<void>
  onOpenFile: () => void
}) {
  const state = useAudioPlant()
  const classification = state.classification
  const aesthetic = state.lastFrame ? inferAesthetic(state.lastFrame) : undefined
  const records = [...state.plant.listeningHistory].reverse().filter((session) => session.classification).slice(0, 8)
  return <div className="aesthetic-in-console">
    <header className="aesthetic-in-header">
      <div><span><i className={active ? 'live' : ''} />AESTHETIC IN</span><strong>{active ? sourceLabel : 'AWAITING NUTRITION'}</strong></div>
      <b>{classification ? `${Math.round(classification.confidence * 100)}% CLASSIFIED` : 'LOCAL PERCEPTION'}</b>
    </header>
    <div className="aesthetic-in-layout">
      <section className="aesthetic-inputs">
        <p className="eyebrow">INPUT / RECORD</p>
        <button className={active && state.sourceLabel?.includes('RADAR MIC') ? 'active' : ''} onClick={() => void onStartMic()}>● START MIC IN</button>
        <button onClick={onOpenFile}>◇ OPEN / ADD AUDIO FILE</button>
        <button disabled={!active} onClick={() => void onStop()}>■ STOP + RECORD ANALYSIS</button>
        <small>Every session longer than one second becomes an Aesthetic IN record. Audio stays local; only descriptors and session metadata enter plant memory.</small>
      </section>
      <section className="aesthetic-classifier">
        <p className="eyebrow">GENRE-AFFILIATED FIELD</p>
        <div className="aesthetic-primary"><span>PRIMARY REGION</span><strong>{classification?.category.replaceAll('-', ' ').toUpperCase() ?? 'LISTENING…'}</strong></div>
        <div className="affinity-bars">
          {(Object.entries(categoryLabels) as Array<[MusicCategory, string]>).map(([category, label]) => {
            const value = classification?.affinities?.[category] ?? 0
            return <div key={category}><span>{label}</span><i><b style={{ transform: `scaleX(${value})` }} /></i><em>{Math.round(value * 100)}</em></div>
          })}
        </div>
        <div className="aesthetic-tags">{classification?.tags.map((tag) => <span key={tag}>{tag}</span>) ?? <span>NO SIGNAL</span>}</div>
      </section>
      <section className="aesthetic-vector">
        <p className="eyebrow">AESTHETIC VECTOR</p>
        {axes.map(([key, label, negative, positive]) => {
          const value = aesthetic?.[key] ?? 0
          return <div key={key}><header><span>{negative}</span><b>{label}</b><span>{positive}</span></header><i><b style={{ left: `${(value + 1) * 50}%` }} /></i></div>
        })}
      </section>
    </div>
    <section className="aesthetic-records">
      <header><span>AESTHETIC IN MEMORY</span><b>{records.length} RECENT RECORDS</b></header>
      {records.length ? <div>{records.map((record) => <article key={record.id}><time>{new Date(record.startedAt).toLocaleDateString()}</time><strong title={record.sourceLabel}>{record.sourceLabel}</strong><span>{record.classification?.category.replaceAll('-', ' ')}</span><em>{Math.round(record.durationSeconds)} SEC</em></article>)}</div> : <p>Completed microphone and file sessions will form the organism’s private aesthetic archive.</p>}
    </section>
  </div>
}
