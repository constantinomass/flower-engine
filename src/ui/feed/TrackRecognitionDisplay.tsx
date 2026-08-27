import { useState } from 'react'
import { useAudioPlant } from '../../app/useAudioPlant'
import { useMicTempo } from '../../audio/tempo/useMicTempo'
import { trackRecognitionEngine } from '../../recognition/TrackRecognitionEngine'
import { useTrackRecognition } from '../../recognition/useTrackRecognition'

export function TrackRecognitionDisplay({ active }: { active: boolean }) {
  const recognition = useTrackRecognition()
  const state = useAudioPlant()
  const radar = useMicTempo()
  const [configuring, setConfiguring] = useState(false)
  const [endpoint, setEndpoint] = useState(recognition.endpoint)
  const identity = recognition.identity
  const genre = identity?.genre ?? state.classification?.category.replaceAll('-', ' ') ?? 'analysing'
  const bpm = radar.bpm || '—'
  const confidence = identity?.confirmed ? identity.confidence == null ? 'CONFIRMED' : `${Math.round(identity.confidence * 100)}%` : state.classification ? `${Math.round(state.classification.confidence * 100)}% AESTHETIC` : 'UNCONFIRMED'
  const rolling = `${identity?.artist ?? 'UNKNOWN ARTIST'} — ${identity?.title ?? 'AWAITING CATALOGUE MATCH'}${identity?.album ? ` · ${identity.album}` : ''} · ${String(genre).toUpperCase()} · ${bpm} BPM`

  return <section className={`track-recognition ${recognition.status}`}>
    <header><span><i />TRACK RECOGNITION</span><b>{recognition.catalogueEnabled && recognition.endpoint ? 'CATALOGUE ARMED' : 'LOCAL SIGNATURE'}</b></header>
    <div className="track-recognition-main">
      <div className="track-ticker"><p className={rolling.length > 62 ? 'rolling' : ''}>{rolling}</p></div>
      <button disabled={!active || recognition.status === 'capturing' || recognition.status === 'searching'} onClick={() => void trackRecognitionEngine.recognizeCurrent()}>{recognition.status === 'capturing' ? 'CAPTURING…' : recognition.status === 'searching' ? 'SEARCHING…' : '◎ RECOGNIZE'}</button>
      <button className={configuring ? 'active' : ''} onClick={() => setConfiguring((value) => !value)}>CATALOG</button>
    </div>
    <div className="track-data">
      <span>ARTIST <b>{identity?.artist ?? '—'}</b></span><span>TRACK <b>{identity?.title ?? '—'}</b></span><span>GENRE <b>{String(genre).toUpperCase()}</b></span><span>BPM <b>{radar.status === 'locked' ? bpm : `≈${bpm}`}</b></span><span>MATCH <b>{confidence}</b></span><span>SIGNATURE <b>{recognition.signature ?? '—'}</b></span>
    </div>
    <footer><span>{recognition.message}</span>{identity?.releaseDate && <b>{identity.releaseDate}</b>}</footer>
    {configuring && <div className="track-recognition-config">
      <label><span>PRIVATE RECOGNITION PROXY</span><input value={endpoint} placeholder="https://your-server.example/recognize" onChange={(event) => setEndpoint(event.target.value)} /><button onClick={() => trackRecognitionEngine.setEndpoint(endpoint)}>SAVE</button></label>
      <button className={recognition.catalogueEnabled ? 'active' : ''} disabled={!recognition.endpoint} onClick={() => trackRecognitionEngine.setCatalogueEnabled(!recognition.catalogueEnabled)}>{recognition.catalogueEnabled ? '✓ CATALOGUE LOOKUP ON' : 'CATALOGUE LOOKUP OFF'}</button>
      <small>When enabled, a five-second microphone query or selected audio file is sent to your configured proxy. Keep provider credentials on that server, never in this browser.</small>
    </div>}
  </section>
}
