import { useRef, useState } from 'react'
import { MicrophoneSource } from '../../audio/sources/MicrophoneSource'
import { FileSource } from '../../audio/sources/FileSource'
import { controller } from '../../app/AudioPlantController'
import { synthPlantSource, type SynthPlantTrack } from '../../audio/sources/SynthPlantSource'
import { useSynthPlant } from '../../audio/sources/useSynthPlant'
import { droneSource } from '../../audio/sources/DroneSource'
import { useDroneSource } from '../../audio/sources/useDroneSource'
import { abletonMidiLink } from '../../integrations/ableton/AbletonMidiLink'
import { abletonSyncRouter } from '../../integrations/ableton/AbletonSyncRouter'

const VOICE_COUNT = 6
const STEP_COUNT = 64
const BANK_SIZE = 16

function VoiceSlider({ label, value, min = 0, max = 1, onChange }: { label: string; value: number; min?: number; max?: number; onChange: (value: number) => void }) {
  return <label><span>{label}</span><input aria-label={label} type="range" min={min} max={max} step="0.01" value={value} onChange={(event) => onChange(Number(event.target.value))} /><em>{value.toFixed(2)}</em></label>
}

function SampleUnit({ track, index, onLoad }: { track?: SynthPlantTrack; index: number; onLoad: () => void }) {
  if (!track) return <article className="sample-unit empty">
    <div className="sample-title"><b>{String(index + 1).padStart(2, '0')}</b><span>EMPTY VOICE</span><button onClick={onLoad}>LOAD</button></div>
  </article>
  const update = (patch: Partial<SynthPlantTrack>) => synthPlantSource.updateTrack(track.id, patch)
  return <article className={`sample-unit${track.enabled ? '' : ' muted'}`}>
    <div className="sample-title">
      <button className="voice-power" onClick={() => update({ enabled: !track.enabled })} aria-label={`${track.enabled ? 'Mute' : 'Enable'} ${track.name}`}>{track.enabled ? '●' : '○'}</button>
      <b>{String(index + 1).padStart(2, '0')}</b><span title={track.name}>{track.name}</span><button className="replace-sample" onClick={onLoad}>↥</button>
    </div>
    <div className="sample-controls">
      <VoiceSlider label="LEVEL" value={track.gain} onChange={(gain) => update({ gain })} />
      <VoiceSlider label="TIME" value={track.rate} min={0.5} max={2} onChange={(rate) => update({ rate })} />
      <VoiceSlider label="PAN" value={track.pan} min={-1} onChange={(pan) => update({ pan })} />
      <VoiceSlider label="DELAY" value={track.delay} onChange={(delay) => update({ delay })} />
      <VoiceSlider label="REVERB" value={track.reverb} onChange={(reverb) => update({ reverb })} />
      <VoiceSlider label="GRAIN" value={track.grain} onChange={(grain) => update({ grain })} />
    </div>
  </article>
}

export function FeedPanel({ active, sourceLabel, onClose }: { active: boolean; sourceLabel?: string; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const synthInput = useRef<HTMLInputElement>(null)
  const trackInput = useRef<HTMLInputElement>(null)
  const droneInput = useRef<HTMLInputElement>(null)
  const pendingSlot = useRef(0)
  const synth = useSynthPlant()
  const drone = useDroneSource()
  const [view, setView] = useState<'menu' | 'synth' | 'drone'>(() => sourceLabel?.startsWith('Synthplant') ? 'synth' : sourceLabel?.startsWith('Drone') ? 'drone' : 'menu')
  const ensureAudibleSynthClock = () => {
    // Loading and local PLAY must remain audible when a previously armed Live
    // clock is no longer transmitting. A running Live transport stays master.
    if (synthPlantSource.getSnapshot().clockSource === 'ableton-midi' && !abletonMidiLink.getSnapshot().running) abletonSyncRouter.setSynthplantClock(false)
  }
  const chooseFile = () => input.current?.click()
  const onFile = (file?: File) => { if (file) void controller.start(new FileSource(file)); onClose() }
  const onSynthFiles = async (files: FileList | null) => {
    const selected = Array.from(files ?? [])
    if (!selected.length) return
    if (controller.getSnapshot().feeding) await controller.stop()
    synthPlantSource.load(selected)
    ensureAudibleSynthClock()
    await controller.start(synthPlantSource)
    if (synthInput.current) synthInput.current.value = ''
  }
  const startSynth = async () => {
    setView('synth')
    if (!synth.tracks.length) return synthInput.current?.click()
    if (synth.running && synth.paused) return synthPlantSource.resumeTransport()
    if (synth.running) return
    ensureAudibleSynthClock()
    if (controller.getSnapshot().feeding) await controller.stop()
    await controller.start(synthPlantSource)
  }
  const chooseTrackFile = (slot: number) => {
    pendingSlot.current = slot
    trackInput.current?.click()
  }
  const onTrackFile = async (file?: File) => {
    if (!file) return
    if (controller.getSnapshot().feeding) await controller.stop()
    if (synthPlantSource.loadSlot(file, pendingSlot.current)) { ensureAudibleSynthClock(); await controller.start(synthPlantSource) }
    if (trackInput.current) trackInput.current.value = ''
  }
  const generateAndPlay = async () => {
    if (!synth.tracks.length) return synthInput.current?.click()
    if (controller.getSnapshot().feeding) await controller.stop()
    synthPlantSource.generateIndividualSettings()
    ensureAudibleSynthClock()
    await controller.start(synthPlantSource)
  }
  const onDroneFile = async (file?: File) => {
    if (!file || !droneSource.load(file)) return
    setView('drone')
    if (drone.autoPlay) {
      if (controller.getSnapshot().feeding) await controller.stop()
      await controller.start(droneSource)
    }
    if (droneInput.current) droneInput.current.value = ''
  }
  const startDrone = async () => {
    setView('drone')
    if (!drone.loaded) return droneInput.current?.click()
    if (drone.running) return
    if (controller.getSnapshot().feeding) await controller.stop()
    await controller.start(droneSource)
  }
  const stopDrone = async () => {
    if (active && sourceLabel?.startsWith('Drone')) await controller.stop()
    else await droneSource.stop()
  }
  const showSynth = view === 'synth'
  const showDrone = view === 'drone'
  const slots = Array.from({ length: VOICE_COUNT }, (_, index) => synth.tracks.find((track) => track.slot === index))
  return (
    <aside className={`panel feed-panel${showSynth ? ' synthplant-panel' : ''}${showDrone ? ' drone-panel' : ''}`}>
      <button className="panel-close" onClick={onClose} aria-label="Close">×</button>
      <p className="eyebrow">NUTRITION SOURCE</p>
      <h2>{showSynth ? 'Synthplant sampler' : showDrone ? 'Drone generator' : 'Feed the organism'}</h2>
      {showSynth ? (
        <div className="synthplant-console">
          <nav className="feed-subnav"><button onClick={() => setView('menu')}>← BACK TO FEED</button><button onClick={onClose}>EXIT ×</button></nav>
          <div className="synthplant-head"><span><i className={synth.running && !synth.paused ? 'live' : ''} />SIX-VOICE NUTRIENT SAMPLER</span><b>{synth.tracks.length}/6 SAMPLES</b></div>
          <div className="synthplant-transport">
            <button className={synth.running && !synth.paused ? 'active' : ''} onClick={() => void startSynth()}>▶ START</button>
            <button className={synth.paused ? 'active' : ''} disabled={!synth.running} onClick={() => synthPlantSource.pauseTransport()}>Ⅱ PAUSE</button>
            <button disabled={!synth.running} onClick={() => void controller.stop()}>■ STOP</button>
            <button className="synth-generate" onClick={() => void generateAndPlay()}>✦ SYNTH GENERATE + PLAY</button>
            <div className={`transport-clock${synth.running && !synth.paused ? ' live' : ''}`} title={synth.clockSource === 'ableton-midi' ? 'Sixteenth notes follow incoming Ableton MIDI Clock' : 'Sample onsets are scheduled against AudioContext.currentTime'}><i /><span>{synth.clockSource === 'ableton-midi' ? 'ABLETON CLOCK' : 'AUDIO CLOCK'}</span><b>{Math.round(synth.bpm * (synth.clockSource === 'internal' ? synth.speed : 1))} BPM</b></div>
            <div className="transport-position"><span>STEP</span><b>{synth.currentStep < 0 ? '--' : String(synth.currentStep + 1).padStart(2, '0')}</b></div>
          </div>
          <div className="synthplant-params">
            <label><span>BPM CLOCK</span><input type="range" min="40" max="240" step="1" value={synth.bpm} onChange={(event) => synthPlantSource.setBpm(Number(event.target.value))} /><em>{synth.bpm}</em></label>
            {([['master', 'MASTER', 0, 1.25], ['speed', 'CLOCK MULTIPLIER', 0.5, 2], ['density', 'DENSITY', 0, 1], ['mutation', 'MUTATION', 0, 1], ['noise', 'NOISE GROWTH', 0, 1]] as const).map(([key, label, min, max]) => <label key={key}><span>{label}</span><input type="range" min={min} max={max} step="0.01" value={synth[key]} onChange={(event) => synthPlantSource.setParameter(key, Number(event.target.value))} /><em>{key === 'speed' ? `${synth[key].toFixed(2)}×` : synth[key].toFixed(2)}</em></label>)}
          </div>
          <section className="sampler-bank" aria-label="Six sample voices">
            {slots.map((track, index) => <SampleUnit key={track?.id ?? `empty-${index}`} track={track} index={index} onLoad={() => chooseTrackFile(index)} />)}
          </section>
          <section className="synth-sequencer">
            <header><span>STEP MATRIX · 1–64</span><small>FOUR 16-STEP SUB-AREAS</small></header>
            <div className="sequence-length">
              <label><span>ACTIVE LENGTH</span><input type="number" min="1" max="64" value={synth.sequenceLength} onChange={(event) => synthPlantSource.setSequenceLength(Number(event.target.value))} /><b>{synth.sequenceLength} STEPS</b></label>
              <button onClick={() => synthPlantSource.setSequenceLength(synth.sequenceLength - 16)} disabled={synth.sequenceLength <= 16}>−16</button>
              <button onClick={() => synthPlantSource.setSequenceLength(synth.sequenceLength + 16)} disabled={synth.sequenceLength >= 64}>+16 EXTRA</button>
              <button onClick={() => synthPlantSource.setSequenceLength(16)}>NOMINAL 16</button>
            </div>
            <div className="sequence-banks">
              {Array.from({ length: STEP_COUNT / BANK_SIZE }, (_, bank) => <div className={`sequence-bank${bank * BANK_SIZE >= synth.sequenceLength ? ' inactive' : ''}`} key={bank}>
                <div className="bank-title"><b>AREA {String.fromCharCode(65 + bank)}</b><span>{bank * BANK_SIZE + 1}—{(bank + 1) * BANK_SIZE}</span></div>
                <div className="sequence-grid">
                  {slots.map((track, voice) => <div className={`sequence-row${track?.enabled ? '' : ' disabled'}`} key={track?.id ?? `sequence-${bank}-empty-${voice}`}>
                    <b title={track?.name}>{String(voice + 1).padStart(2, '0')} {track ? track.name : 'EMPTY'}</b>
                    {Array.from({ length: BANK_SIZE }, (_, localStep) => {
                      const step = bank * BANK_SIZE + localStep
                      const available = Boolean(track) && step < synth.sequenceLength
                      return <button
                        key={step}
                        disabled={!available}
                        aria-label={`Voice ${voice + 1}, step ${step + 1}`}
                        className={`${track?.steps[step] ? 'active ' : ''}${synth.currentStep === step ? 'current ' : ''}${localStep % 4 === 0 ? 'beat' : ''}`}
                        onClick={() => track && synthPlantSource.toggleStep(track.id, step)}
                      ><span>{step + 1}</span></button>
                    })}
                  </div>)}
                </div>
              </div>)}
            </div>
          </section>
          <div className="synthplant-actions"><button onClick={() => synthInput.current?.click()}>LOAD / REPLACE SAMPLE SET</button><span>Browser-decodable WAV, AIFF, MP3, AAC, OGG, FLAC or WebM · first six files</span></div>
          {synth.clockSource === 'ableton-midi' && !abletonMidiLink.getSnapshot().running && <p className="source-warning">Ableton Clock is armed but its transport is stopped. START automatically returns to the internal clock so the sampler remains audible.</p>}
        </div>
      ) : showDrone ? (
        <div className="drone-console">
          <nav className="feed-subnav"><button onClick={() => setView('menu')}>← BACK TO FEED</button><button onClick={onClose}>EXIT ×</button></nav>
          <header className="drone-head"><span><i className={drone.running ? 'live' : ''} />SAMPLE-FED DRONE PROCESSOR</span><b>{drone.fileName ?? 'NO AUDIO LOADED'}</b></header>
          <div className="drone-transport">
            <button className={drone.running ? 'active' : ''} onClick={() => void startDrone()}>▶ PLAY</button>
            <button disabled={!drone.running} onClick={() => void stopDrone()}>■ STOP</button>
            <button onClick={() => droneInput.current?.click()}>{drone.loaded ? '↥ REPLACE AUDIO' : '↥ LOAD AUDIO'}</button>
          </div>
          <div className="drone-playback">
            <label><span>SPEED</span><input type="range" min="0.1" max="2" step="0.01" value={drone.speed} onChange={(event) => droneSource.setSpeed(Number(event.target.value))} /><em>{drone.speed.toFixed(2)}×</em></label>
            <label className="drone-switch"><input type="checkbox" checked={drone.loop} onChange={(event) => droneSource.setLoop(event.target.checked)} /><i /><span>LOOP PLAYING</span></label>
            <label className="drone-switch"><input type="checkbox" checked={drone.autoPlay} onChange={(event) => droneSource.setAutoPlay(event.target.checked)} /><i /><span>AUTO PLAY ON IMPORT</span></label>
          </div>
          <section className="drone-effects">
            <p className="eyebrow">FOUR EFFECT UNITS</p>
            {([['filter', '01 · DARK FILTER'], ['saturation', '02 · SATURATION'], ['delay', '03 · DELAY FIELD'], ['reverb', '04 · REVERB SPACE']] as const).map(([effect, label]) => <label key={effect}><span>{label}</span><input type="range" min="0" max="1" step="0.01" value={drone[effect]} onChange={(event) => droneSource.setEffect(effect, Number(event.target.value))} /><em>{drone[effect].toFixed(2)}</em></label>)}
          </section>
          <p className="drone-note">Slow the imported sound, loop it, and reshape it into a continuous nutrient field. The processed output feeds the same local analysis and plant-reaction engine.</p>
          {drone.error && <p className="source-warning">{drone.error}</p>}
        </div>
      ) : (
        <>
        {active && <div className="active-feed-strip"><span><i />CURRENTLY ABSORBING</span><b>{sourceLabel}</b><button onClick={() => void controller.stop()}>END SESSION</button></div>}
        <div className="source-grid">
          <button onClick={() => { void controller.start(new MicrophoneSource()); onClose() }}>
            <span className="source-glyph">◌</span><strong>Live listening</strong><small>Microphone or line input</small>
          </button>
          <button onClick={chooseFile}>
            <span className="source-glyph">◇</span><strong>Audio file</strong><small>Processed on this device</small>
          </button>
          <button onClick={() => { setView('synth'); if (!synth.tracks.length) synthInput.current?.click() }}>
            <span className="source-glyph">⌁</span><strong>Synthplant</strong><small>{synth.tracks.length ? `Resume loaded ${synth.tracks.length}-sample set` : 'Load up to six samples and sequence their growth'}</small>
          </button>
          <button onClick={() => { setView('drone'); if (!drone.loaded) droneInput.current?.click() }}>
            <span className="source-glyph">≈</span><strong>Drone generator</strong><small>{drone.loaded ? `Process ${drone.fileName}` : 'Loop and process an imported audio file'}</small>
          </button>
          <button disabled>
            <span className="source-glyph">✣</span><strong>Audio Seed</strong><small>Arriving in the Seed phase</small>
          </button>
          <input ref={input} hidden type="file" accept="audio/*" onChange={(event) => onFile(event.target.files?.[0])} />
        </div>
        </>
      )}
      <input ref={synthInput} hidden multiple type="file" accept="audio/*,.wav,.wave,.mp3,.m4a,.aac,.aif,.aiff,.ogg,.flac,.webm" onChange={(event) => void onSynthFiles(event.target.files)} />
      <input ref={trackInput} hidden type="file" accept="audio/*,.wav,.wave,.mp3,.m4a,.aac,.aif,.aiff,.ogg,.flac,.webm" onChange={(event) => void onTrackFile(event.target.files?.[0])} />
      <input ref={droneInput} hidden type="file" accept="audio/*,.wav,.wave,.mp3,.m4a,.aac,.aif,.aiff,.ogg,.flac,.webm" onChange={(event) => void onDroneFile(event.target.files?.[0])} />
      <p className="privacy-note">Raw audio never leaves this device. Browser security requires an explicit choice before listening begins.</p>
    </aside>
  )
}
