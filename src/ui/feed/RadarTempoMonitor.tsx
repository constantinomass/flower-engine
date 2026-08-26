import { useEffect, useMemo } from 'react'
import { micTempoMatcher, type MicTempoSnapshot } from '../../audio/tempo/MicTempoMatcher'
import { useMicTempo } from '../../audio/tempo/useMicTempo'
import { plantSynthEngineSource } from '../../audio/sources/PlantSynthEngineSource'
import { usePlantSynthEngine } from '../../audio/sources/usePlantSynthEngine'
import { abletonSyncRouter } from '../../integrations/ableton/AbletonSyncRouter'

function nextBeatDelay(snapshot: MicTempoSnapshot) {
  if (!snapshot.lastPulseAt || !snapshot.beatPeriodMs) return 40
  const elapsed = Math.max(0, performance.now() - snapshot.lastPulseAt)
  const remaining = snapshot.beatPeriodMs - (elapsed % snapshot.beatPeriodMs)
  return remaining < 20 ? remaining + snapshot.beatPeriodMs : remaining
}

export function RadarTempoMonitor() {
  const radar = useMicTempo()
  const engine = usePlantSynthEngine()
  const listening = radar.status === 'requesting' || radar.status === 'listening' || radar.status === 'locked'
  const locked = radar.status === 'locked' && radar.bpm >= 40
  const confidence = Math.round(radar.confidence * 100)
  const beatLabel = radar.beatPeriodMs ? `${Math.round(radar.beatPeriodMs)} MS / BEAT` : 'ACQUIRING PERIOD'
  const radarDots = useMemo(() => Array.from({ length: 7 }, (_, index) => ({ x: 17 + (index * 29) % 116, y: 18 + (index * index * 13) % 64 })), [])

  useEffect(() => {
    if (!engine.radarSync || !locked) return
    if (!engine.radarBpm) plantSynthEngineSource.alignToRadar(radar.bpm, nextBeatDelay(radar))
    else plantSynthEngineSource.receiveRadarTempo(radar.bpm)
  }, [engine.radarBpm, engine.radarSync, locked, radar.bpm, radar.lastPulseAt])

  const toggleRadar = () => void (listening ? micTempoMatcher.stop() : micTempoMatcher.start())
  const toggleSync = () => {
    if (engine.radarSync) { plantSynthEngineSource.setRadarSync(false); return }
    abletonSyncRouter.setSynthplantClock(false)
    plantSynthEngineSource.setRadarSync(true)
    if (locked) plantSynthEngineSource.alignToRadar(radar.bpm, nextBeatDelay(radar))
    else if (!listening) void micTempoMatcher.start()
  }
  const align = () => {
    if (!locked) return
    abletonSyncRouter.setSynthplantClock(false)
    plantSynthEngineSource.alignToRadar(radar.bpm, nextBeatDelay(radar))
  }
  const setManualTempo = (value: number) => {
    abletonSyncRouter.setSynthplantClock(false)
    plantSynthEngineSource.setRadarSync(false)
    plantSynthEngineSource.setTempo(value)
  }

  return <section className={`radar-tempo-module ${radar.status}${engine.radarSync ? ' synced' : ''}`}>
    <div className="radar-tempo-screen">
      <header><span><i />RADAR MIC · TRACK 01</span><b>{engine.radarSync ? 'ENGINE SYNC' : 'MONITOR'}</b></header>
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
    <div className="radar-tempo-controls">
      <button className={listening ? 'active' : ''} onClick={toggleRadar}>{listening ? '■ STOP RADAR MIC' : '● START RADAR MIC'}</button>
      <button className={engine.radarSync ? 'active' : ''} onClick={toggleSync}>{engine.radarSync ? '✓ MIC → ENGINE SYNCED' : 'SYNC MIC → ENGINE'}</button>
      <button disabled={!locked} onClick={align}>↻ ALIGN PHASE NOW</button>
      <label className="radar-bpm"><span>ENGINE BPM</span><input type="range" min="40" max="240" step="1" value={engine.tempoBpm} onChange={(event) => setManualTempo(Number(event.target.value))} /><input type="number" min="40" max="240" value={engine.tempoBpm} onChange={(event) => setManualTempo(Number(event.target.value))} /></label>
      <label className="radar-latency"><span>LATENCY OFFSET</span><input type="range" min="-250" max="1000" step="1" value={engine.latencyMs} onChange={(event) => plantSynthEngineSource.setLatencyMs(Number(event.target.value))} /><input type="number" min="-250" max="1000" step="1" value={engine.latencyMs} onChange={(event) => plantSynthEngineSource.setLatencyMs(Number(event.target.value))} /><em>MS</em></label>
      <label className="radar-mix"><span>STEP</span><input aria-label="Step sampler and drone bank mix" type="range" min="0" max="1" step="0.01" value={engine.mix} onChange={(event) => plantSynthEngineSource.setMix(Number(event.target.value))} /><span>DRONE</span><em>{Math.round((1 - engine.mix) * 100)} / {Math.round(engine.mix * 100)}</em></label>
    </div>
  </section>
}
