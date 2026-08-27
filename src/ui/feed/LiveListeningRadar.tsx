import { useMemo } from 'react'
import { micTempoMatcher } from '../../audio/tempo/MicTempoMatcher'
import { useMicTempo } from '../../audio/tempo/useMicTempo'

export function LiveListeningRadar({ feeding, onStart, onStop, onStartRadar, controls = true }: {
  feeding: boolean
  onStart: () => Promise<void>
  onStop: () => Promise<void>
  onStartRadar: () => Promise<void>
  controls?: boolean
}) {
  const radar = useMicTempo()
  const listening = radar.status === 'requesting' || radar.status === 'listening' || radar.status === 'locked'
  const locked = radar.status === 'locked' && radar.bpm >= 40
  const confidence = Math.round(radar.confidence * 100)
  const beatLabel = radar.beatPeriodMs ? `${Math.round(radar.beatPeriodMs)} MS / BEAT` : 'ACQUIRING PERIOD'
  const radarDots = useMemo(() => Array.from({ length: 7 }, (_, index) => ({ x: 17 + (index * 29) % 116, y: 18 + (index * index * 13) % 64 })), [])

  return <section className={`radar-tempo-module live-listening-radar ${radar.status}${feeding ? ' feeding' : ''}${controls ? '' : ' compact'}`}>
    <div className="radar-tempo-screen">
      <header><span><i />MIC RADAR · LIVE LISTENING</span><b>{feeding ? 'ORGANISM FEED' : 'MONITOR'}</b></header>
      <div className="radar-display">
        <svg viewBox="0 0 150 94" aria-hidden="true">
          <circle cx="75" cy="47" r="38" /><circle cx="75" cy="47" r="25" /><circle cx="75" cy="47" r="12" />
          <path d="M75 7V87M35 47H115" />
          <g className="radar-sweep"><path d="M75 47L75 8A39 39 0 0 1 108 27Z" /></g>
          {radarDots.map((dot, index) => <circle className="radar-dot" key={index} cx={dot.x} cy={dot.y} r="1.4" />)}
          {radar.lastPulseAt > 0 && <circle key={radar.pulseCount} className="radar-onset" cx="75" cy="47" r="5" />}
        </svg>
        <div className="radar-readout"><small>{locked ? 'TEMPO LOCKED' : listening ? 'SCANNING INCOMING MUSIC' : 'RADAR STANDBY'}</small><strong>{radar.bpm || '—'}<em>BPM</em></strong><span>{confidence}% CONFIDENCE</span><span>{beatLabel}</span></div>
      </div>
      <footer><span>{radar.message}</span><b>{radar.pulseCount} ONSETS</b></footer>
    </div>
    {controls && <div className="radar-tempo-controls live-radar-controls">
      <button className={feeding ? 'active' : ''} onClick={() => void (feeding ? onStop() : onStart())}>{feeding ? '■ END LIVE SESSION' : '● START LISTENING + RADAR'}</button>
      <button disabled={!feeding} className={listening ? 'active' : ''} onClick={() => void (listening ? micTempoMatcher.stop() : onStartRadar())}>{listening ? '■ STOP TEMPO RADAR' : '◎ SCAN TEMPO'}</button>
      <div className="live-radar-status"><span>AUDIO PATH</span><b>{feeding ? 'MIC → PERCEPTION → PLANT' : 'ARMED · LOCAL ONLY'}</b><small>The radar shares the live microphone stream. No second capture and no raw audio upload.</small></div>
    </div>}
  </section>
}
