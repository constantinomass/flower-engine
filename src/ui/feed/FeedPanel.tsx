import { useEffect, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { MicrophoneSource } from '../../audio/sources/MicrophoneSource'
import { FileSource } from '../../audio/sources/FileSource'
import { controller } from '../../app/AudioPlantController'
import { synthPlantSource, type SynthPlantTrack } from '../../audio/sources/SynthPlantSource'
import { useSynthPlant } from '../../audio/sources/useSynthPlant'
import { droneSource } from '../../audio/sources/DroneSource'
import { useDroneSource } from '../../audio/sources/useDroneSource'
import { abletonMidiLink } from '../../integrations/ableton/AbletonMidiLink'
import { abletonSyncRouter } from '../../integrations/ableton/AbletonSyncRouter'
import { PlantSynthOutputVisualizer } from './PlantSynthOutputVisualizer'
import { DroneChannelRack } from './DroneChannelRack'
import { micTempoMatcher } from '../../audio/tempo/MicTempoMatcher'
import { plantSynthEngineSource, type PlantSynthModule } from '../../audio/sources/PlantSynthEngineSource'
import { usePlantSynthEngine } from '../../audio/sources/usePlantSynthEngine'
import { RadarTempoMonitor } from './RadarTempoMonitor'
import { LiveAudioWorkbench } from './LiveAudioWorkbench'
import { AestheticInPanel } from './AestheticInPanel'
import { AUDIO_FILE_ACCEPT, isSupportedAudioFile } from '../../audio/decoding/AudioFileDecoder'
import { trackRecognitionEngine } from '../../recognition/TrackRecognitionEngine'

const VOICE_COUNT = 6
const BANK_SIZE = 16
const isAudioMedia = isSupportedAudioFile

function VoiceSlider({ label, value, min = 0, max = 1, displayValue, onChange }: { label: string; value: number; min?: number; max?: number; displayValue?: string; onChange: (value: number) => void }) {
  return <label><span>{label}</span><input aria-label={label} type="range" min={min} max={max} step="0.01" value={value} onChange={(event) => onChange(Number(event.target.value))} /><em>{displayValue ?? value.toFixed(2)}</em></label>
}

function SampleUnit({ track, index, onLoad, onPlay, onStop, onPrevious, onNext, previewing, librarySize }: { track?: SynthPlantTrack; index: number; onLoad: () => void; onPlay: () => void; onStop: () => void; onPrevious: () => void; onNext: () => void; previewing: boolean; librarySize: number }) {
  if (!track) return <article className="sample-unit empty">
    <div className="sample-title"><b>{String(index + 1).padStart(2, '0')}</b><span>EMPTY VOICE</span><button onClick={onLoad}>LOAD</button></div>
  </article>
  const update = (patch: Partial<SynthPlantTrack>) => synthPlantSource.updateTrack(track.id, patch)
  return <article className={`sample-unit${track.enabled ? '' : ' muted'}`}>
    <div className="sample-title">
      <button className="voice-power" onClick={() => update({ enabled: !track.enabled })} aria-label={`${track.enabled ? 'Mute' : 'Enable'} ${track.name}`}>{track.enabled ? '●' : '○'}</button>
      <b>{String(index + 1).padStart(2, '0')}</b><span title={track.name}>{track.name}</span><div className="sample-nav"><button disabled={librarySize < 2} onClick={onPrevious} aria-label="Previous folder sample">‹</button><button className={previewing ? 'previewing' : ''} disabled={previewing} onClick={onPlay} aria-label="Play sample preview">▶</button><button className="sample-stop" disabled={!previewing} onClick={onStop} aria-label="Stop sample preview">■</button><button disabled={librarySize < 2} onClick={onNext} aria-label="Next folder sample">›</button><button onClick={onLoad} aria-label="Replace sample">↥</button></div>
    </div>
    <div className="sample-controls">
      <VoiceSlider label="LEVEL" value={track.gain} onChange={(gain) => update({ gain })} />
      <VoiceSlider label="TIME" value={track.rate} min={0.5} max={2} onChange={(rate) => update({ rate })} />
      <VoiceSlider label="PAN" value={track.pan} min={-1} onChange={(pan) => update({ pan })} />
      <VoiceSlider label="DELAY" value={track.delay} onChange={(delay) => update({ delay })} />
      <VoiceSlider label="REVERB" value={track.reverb} onChange={(reverb) => update({ reverb })} />
      <VoiceSlider label="LENGTH" value={track.length} min={0.02} displayValue={track.duration ? `${(track.duration * track.length / track.rate).toFixed(2)}s` : `${Math.round(track.length * 100)}%`} onChange={(length) => update({ length })} />
    </div>
  </article>
}

function PlantSynthTabs({ mode, onChange }: { mode: 'synth' | 'drone'; onChange: (mode: 'synth' | 'drone') => void }) {
  return <div className="plant-synth-tabs"><button className={mode === 'synth' ? 'active' : ''} onClick={() => onChange('synth')}>STEP SAMPLER</button><button className={mode === 'drone' ? 'active' : ''} onClick={() => onChange('drone')}>DRONE BANK · 10 CH</button></div>
}

async function playPlantSynthModule(module: PlantSynthModule) {
  const engine = plantSynthEngineSource.getSnapshot()
  if (controller.audio.activeSource?.id === plantSynthEngineSource.id && engine.running) {
    await plantSynthEngineSource.playModule(module)
    return
  }
  if (controller.getSnapshot().feeding) await controller.stop()
  plantSynthEngineSource.requestModule(module)
  await controller.start(plantSynthEngineSource)
}

async function stopPlantSynthModule(module: PlantSynthModule) {
  if (controller.audio.activeSource?.id !== plantSynthEngineSource.id) {
    if (controller.audio.activeSource?.id === (module === 'sampler' ? synthPlantSource.id : droneSource.id)) await controller.stop()
    return
  }
  await plantSynthEngineSource.stopModule(module)
  const engine = plantSynthEngineSource.getSnapshot()
  if (!engine.activeSampler && !engine.activeDrones) await controller.stop()
}

function PlantSynthMasterTransport({ mode }: { mode: PlantSynthModule }) {
  const engine = usePlantSynthEngine()
  const synth = useSynthPlant()
  const drone = useDroneSource()
  const samplerMeter = useRef<HTMLDivElement>(null)
  const droneMeter = useRef<HTMLDivElement>(null)
  const masterMeter = useRef<HTMLDivElement>(null)
  const reduction = useRef<HTMLElement>(null)
  const active = mode === 'sampler' ? engine.activeSampler : engine.activeDrones
  const available = mode === 'sampler' ? synth.tracks.length > 0 : drone.channels.length > 0

  useEffect(() => {
    let frame = 0
    const draw = () => {
      const meters = plantSynthEngineSource.getMeters()
      const apply = (element: HTMLDivElement | null, level: number, clipped: boolean) => {
        element?.style.setProperty('--meter', String(Math.min(1, level)))
        element?.classList.toggle('clipped', clipped)
      }
      apply(samplerMeter.current, meters.sampler, meters.samplerClip)
      apply(droneMeter.current, meters.drone, meters.droneClip)
      apply(masterMeter.current, meters.master, meters.masterClip)
      if (reduction.current) reduction.current.textContent = meters.limiterReduction > 0.1 ? `−${meters.limiterReduction.toFixed(1)} dB` : 'SAFE'
      if (engine.running) frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [engine.running])

  return <section className="plant-synth-master">
    <div className="plant-synth-status"><span><i className={engine.running ? 'live' : ''} />MASTER MIX</span><b>{engine.activeSampler ? 'STEP' : '—'} + {engine.activeDrones ? 'DRONES' : '—'}</b><small>{engine.lastEvent}</small></div>
    <div className="module-transport"><b>{mode === 'sampler' ? 'STEP SAMPLER' : 'DRONE BANK'}</b><button className={active ? 'active' : ''} disabled={!available || active} onClick={() => void playPlantSynthModule(mode)}>▶ PLAY MODULE</button><button disabled={!active} onClick={() => void stopPlantSynthModule(mode)}>■ STOP MODULE</button></div>
    <div className="plant-mini-mixer" aria-label="Step sampler and drone bank mixer">
      <label><span>STEP</span><div ref={samplerMeter} className="mixer-meter"><i /><b>CLIP</b></div><input aria-label="Step sampler level" type="range" min="0" max="1.25" step="0.01" value={engine.samplerLevel} onChange={(event) => plantSynthEngineSource.setChannelLevel('sampler', Number(event.target.value))} /><em>{engine.samplerLevel.toFixed(2)}</em></label>
      <label><span>DRONE</span><div ref={droneMeter} className="mixer-meter"><i /><b>CLIP</b></div><input aria-label="Drone bank level" type="range" min="0" max="1.25" step="0.01" value={engine.droneLevel} onChange={(event) => plantSynthEngineSource.setChannelLevel('drone', Number(event.target.value))} /><em>{engine.droneLevel.toFixed(2)}</em></label>
      <div className="mixer-master"><span>MASTER</span><div ref={masterMeter} className="mixer-meter"><i /><b>CLIP</b></div><strong>LIMITER</strong><em ref={reduction}>SAFE</em></div>
    </div>
    <label><input type="checkbox" checked={engine.synchronized} onChange={(event) => plantSynthEngineSource.setSynchronized(event.target.checked)} /><i /><span><strong>{engine.synchronized ? 'SYNCHRONIZED' : 'FREE RUNNING'}</strong><small>{engine.synchronized ? 'shared phase start' : 'independent start times'}</small></span></label>
  </section>
}

export function FeedPanel({ active, sourceLabel, onClose, onMinimize }: { active: boolean; sourceLabel?: string; onClose: () => void; onMinimize: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const synthInput = useRef<HTMLInputElement>(null)
  const trackInput = useRef<HTMLInputElement>(null)
  const droneInput = useRef<HTMLInputElement>(null)
  const droneSlotInput = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const pendingSlot = useRef(0)
  const pendingDroneSlot = useRef(0)
  const stepPaint = useRef<{ pointerId: number; trackId: string; active: boolean; visited: Set<number>; row: HTMLElement } | undefined>(undefined)
  const synth = useSynthPlant()
  const drone = useDroneSource()
  const [mediaDrag, setMediaDrag] = useState<'synth' | 'drone'>()
  const [view, setView] = useState<'menu' | 'live' | 'aesthetic' | 'synth' | 'drone'>(() => sourceLabel?.includes('Live listening') || sourceLabel === 'Microphone' ? 'live' : controller.audio.activeSource?.type === 'file' ? 'aesthetic' : sourceLabel?.includes('Step sampler') || sourceLabel?.startsWith('Plant Synth Engine') ? 'synth' : sourceLabel?.includes('Drone bank') ? 'drone' : 'menu')
  useEffect(() => {
    const finishPaint = (event: PointerEvent) => {
      const paint = stepPaint.current
      if (!paint || event.pointerId !== paint.pointerId) return
      paint.row.classList.remove('painting')
      stepPaint.current = undefined
    }
    window.addEventListener('pointerup', finishPaint)
    window.addEventListener('pointercancel', finishPaint)
    return () => {
      window.removeEventListener('pointerup', finishPaint)
      window.removeEventListener('pointercancel', finishPaint)
      stepPaint.current?.row.classList.remove('painting')
      void micTempoMatcher.stop()
    }
  }, [])
  const ensureAudibleSynthClock = () => {
    // Loading and local PLAY must remain audible when a previously armed Live
    // clock is no longer transmitting. A running Live transport stays master.
    if (synthPlantSource.getSnapshot().clockSource === 'ableton-midi' && !abletonMidiLink.getSnapshot().running) abletonSyncRouter.setSynthplantClock(false)
  }
  const chooseFile = () => input.current?.click()
  const onFile = async (file?: File) => {
    if (!file) return
    await micTempoMatcher.stop()
    await controller.start(new FileSource(file))
    void trackRecognitionEngine.recognizeFile(file)
    setView('aesthetic')
  }
  const liveFeeding = active && controller.audio.activeSource?.type === 'microphone'
  const liveAudioActive = active && (controller.audio.activeSource?.type === 'microphone' || controller.audio.activeSource?.type === 'file')
  const startLiveRadar = async () => {
    const source = controller.audio.activeSource
    const stream = source instanceof MicrophoneSource ? source.getMediaStream() : undefined
    await micTempoMatcher.start(stream)
  }
  const startLiveListening = async () => {
    await micTempoMatcher.stop()
    if (controller.getSnapshot().feeding) await controller.stop()
    const source = new MicrophoneSource(undefined, 'Live listening · RADAR MIC')
    await controller.start(source)
    if (controller.audio.activeSource === source) {
      const stream = source.getMediaStream()
      await micTempoMatcher.start(stream)
      if (stream) void trackRecognitionEngine.recognizeMicrophone(stream)
    }
  }
  const stopLiveListening = async () => {
    await micTempoMatcher.stop()
    if (controller.audio.activeSource?.type === 'microphone' || controller.audio.activeSource?.type === 'file') await controller.stop()
  }
  const onSynthFiles = async (files: FileList | File[] | null) => {
    const selected = Array.from(files ?? [])
    if (!selected.length) return
    if (plantSynthEngineSource.getSnapshot().activeSampler) await plantSynthEngineSource.stopModule('sampler')
    else if (controller.audio.activeSource?.id === synthPlantSource.id) await controller.stop()
    synthPlantSource.load(selected)
    ensureAudibleSynthClock()
    await playPlantSynthModule('sampler')
    if (synthInput.current) synthInput.current.value = ''
  }
  const startSynth = async () => {
    setView('synth')
    if (!synth.tracks.length) return synthInput.current?.click()
    if (synth.running && synth.paused) return synthPlantSource.resumeTransport()
    if (synth.running) return
    ensureAudibleSynthClock()
    await playPlantSynthModule('sampler')
  }
  const chooseTrackFile = (slot: number) => {
    pendingSlot.current = slot
    trackInput.current?.click()
  }
  const onTrackFile = async (file?: File) => {
    if (!file) return
    if (plantSynthEngineSource.getSnapshot().activeSampler) await plantSynthEngineSource.stopModule('sampler')
    else if (controller.audio.activeSource?.id === synthPlantSource.id) await controller.stop()
    if (synthPlantSource.loadSlot(file, pendingSlot.current)) { ensureAudibleSynthClock(); await playPlantSynthModule('sampler') }
    if (trackInput.current) trackInput.current.value = ''
  }
  const cycleTrack = async (slot: number, direction: -1 | 1) => {
    const restart = plantSynthEngineSource.getSnapshot().activeSampler || synthPlantSource.getSnapshot().running
    if (plantSynthEngineSource.getSnapshot().activeSampler) await plantSynthEngineSource.stopModule('sampler')
    else if (synthPlantSource.getSnapshot().running) await controller.stop()
    if (synthPlantSource.cycleSlot(slot, direction) && restart) { ensureAudibleSynthClock(); await playPlantSynthModule('sampler') }
  }
  const generateAndPlay = async () => {
    if (!synth.tracks.length) return synthInput.current?.click()
    synthPlantSource.generateIndividualSettings()
    ensureAudibleSynthClock()
    if (!plantSynthEngineSource.getSnapshot().activeSampler) await playPlantSynthModule('sampler')
  }
  const stopDroneAudio = async () => {
    if (plantSynthEngineSource.getSnapshot().activeDrones) await stopPlantSynthModule('drone')
    else if (controller.hasAudioLayer(droneSource.id)) await controller.stopAudioLayer(droneSource.id)
    else if (controller.audio.activeSource?.id === droneSource.id) await controller.stop()
    else await droneSource.stop()
  }
  const playDroneLayer = async () => {
    await playPlantSynthModule('drone')
  }
  const onDroneFiles = async (files: FileList | File[] | null) => {
    const selected = Array.from(files ?? [])
    if (!selected.length) return
    if (droneSource.getSnapshot().running || controller.hasAudioLayer(droneSource.id) || controller.audio.activeSource?.id === droneSource.id || plantSynthEngineSource.getSnapshot().activeDrones) await stopDroneAudio()
    if (!droneSource.load(selected)) return
    await droneSource.prepare()
    setView('drone')
    if (drone.autoPlay) {
      await playDroneLayer()
    }
    if (droneInput.current) droneInput.current.value = ''
  }
  const chooseDroneSlot = (slot: number) => { pendingDroneSlot.current = slot; droneSlotInput.current?.click() }
  const onDroneSlotFile = async (file?: File) => {
    if (!file) return
    const restartDrone = droneSource.getSnapshot().running || controller.hasAudioLayer(droneSource.id) || controller.audio.activeSource?.id === droneSource.id || plantSynthEngineSource.getSnapshot().activeDrones
    if (restartDrone) await stopDroneAudio()
    if (droneSource.loadSlot(file, pendingDroneSlot.current)) {
      await droneSource.prepare()
      if (drone.autoPlay || restartDrone) await playDroneLayer()
    }
    if (droneSlotInput.current) droneSlotInput.current.value = ''
  }
  const startDrone = async () => {
    setView('drone')
    if (!drone.loaded) return droneInput.current?.click()
    if (drone.running) return
    await playDroneLayer()
  }
  const stopDrone = async () => {
    await stopDroneAudio()
  }
  const handleAudioFiles = async (target: 'synth' | 'drone', files: FileList | File[]) => {
    const audio = Array.from(files).filter(isAudioMedia)
    if (audio.length) await (target === 'synth' ? onSynthFiles(audio) : onDroneFiles(audio))
  }
  const dropMedia = (target: 'synth' | 'drone', event: DragEvent<HTMLElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setMediaDrag(undefined)
    void handleAudioFiles(target, event.dataTransfer.files)
  }
  const dragMedia = (target: 'synth' | 'drone', event: DragEvent<HTMLElement>) => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; setMediaDrag(target) }
  const leaveMedia = (event: DragEvent<HTMLElement>) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setMediaDrag(undefined) }
  const beginStepPaint = (event: ReactPointerEvent<HTMLButtonElement>, track: SynthPlantTrack, step: number) => {
    if (event.button !== 0) return
    event.preventDefault()
    const row = event.currentTarget.closest<HTMLElement>('.sequence-row')
    if (!row) return
    const active = !track.steps[step]
    row.classList.add('painting')
    stepPaint.current = { pointerId: event.pointerId, trackId: track.id, active, visited: new Set([step]), row }
    synthPlantSource.setStep(track.id, step, active)
  }
  const continueStepPaint = (event: ReactPointerEvent<HTMLDivElement>) => {
    const paint = stepPaint.current
    if (!paint || event.pointerId !== paint.pointerId) return
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLButtonElement>('[data-sequence-step]')
    if (!target || target.dataset.trackId !== paint.trackId || target.disabled) return
    const step = Number(target.dataset.sequenceStep)
    if (!Number.isInteger(step) || paint.visited.has(step)) return
    paint.visited.add(step)
    synthPlantSource.setStep(paint.trackId, step, paint.active)
  }
  const showSynth = view === 'synth'
  const showDrone = view === 'drone'
  const showLive = view === 'live'
  const showAesthetic = view === 'aesthetic'
  const slots = Array.from({ length: VOICE_COUNT }, (_, index) => synth.tracks.find((track) => track.slot === index))
  return (
    <aside className={`panel feed-panel${showLive ? ' live-listening-panel' : ''}${showAesthetic ? ' aesthetic-in-panel' : ''}${showSynth ? ' synthplant-panel' : ''}${showDrone ? ' drone-panel' : ''}`}>
      <button className="panel-close" onClick={onClose} aria-label="Close">×</button>
      <button className="panel-minimize" onClick={onMinimize} aria-label="Minimize">—</button>
      <p className="eyebrow">NUTRITION SOURCE</p>
      <h2>{showAesthetic ? 'Aesthetic IN' : showLive ? 'Live listening' : showSynth || showDrone ? 'Plant Synth Engine' : 'Feed the organism'}</h2>
      {showAesthetic ? (
        <div className="aesthetic-in-view">
          <nav className="feed-subnav"><button onClick={() => setView('menu')}>← BACK TO FEED</button><button onClick={onClose}>EXIT ×</button></nav>
          <AestheticInPanel active={liveAudioActive} sourceLabel={sourceLabel} onStartMic={startLiveListening} onStop={stopLiveListening} onOpenFile={chooseFile} />
        </div>
      ) : showLive ? (
        <div className="live-listening-console">
          <nav className="feed-subnav"><button onClick={() => setView('menu')}>← BACK TO FEED</button><button onClick={onClose}>EXIT ×</button></nav>
          <LiveAudioWorkbench active={liveAudioActive} microphoneActive={liveFeeding} onStart={startLiveListening} onStop={stopLiveListening} onStartRadar={startLiveRadar} onChooseFile={chooseFile} />
          <p className="live-listening-note">Incoming audio is analysed locally for energy, spectrum and transients. MIC RADAR adds tempo detection without a second capture; microphone monitoring remains disabled to prevent feedback.</p>
        </div>
      ) : showSynth ? (
        <div className={`synthplant-console media-drop-target${mediaDrag === 'synth' ? ' dragging' : ''}`} onDragEnter={(event) => dragMedia('synth', event)} onDragOver={(event) => dragMedia('synth', event)} onDragLeave={leaveMedia} onDrop={(event) => dropMedia('synth', event)}>
          {mediaDrag === 'synth' && <div className="media-drop-overlay"><strong>DROP INTO STEP SAMPLER</strong><span>AUDIO FILES → SIX SAMPLE VOICES</span></div>}
          <nav className="feed-subnav"><button onClick={() => setView('menu')}>← BACK TO FEED</button><button onClick={onClose}>EXIT ×</button></nav>
          <PlantSynthTabs mode="synth" onChange={setView} />
          <PlantSynthMasterTransport mode="sampler" />
          <RadarTempoMonitor />
          <div className="synthplant-head"><span><i className={synth.running && !synth.paused ? 'live' : ''} />SIX-VOICE STEP SAMPLER</span><b>{synth.tracks.length}/6 SAMPLES</b></div>
          <div className="synthplant-transport">
            <button className={synth.running && !synth.paused ? 'active' : ''} onClick={() => void startSynth()}>▶ START</button>
            <button className={synth.paused ? 'active' : ''} disabled={!synth.running} onClick={() => synthPlantSource.pauseTransport()}>Ⅱ PAUSE</button>
            <button disabled={!synth.running} onClick={() => void stopPlantSynthModule('sampler')}>■ STOP</button>
            <button className="synth-generate" onClick={() => void generateAndPlay()}>✦ SYNTH GENERATE + PLAY</button>
            <div className={`transport-clock${synth.running && !synth.paused ? ' live' : ''}`} title={synth.clockSource === 'ableton-midi' ? 'Sixteenth notes follow incoming Ableton MIDI Clock' : 'Sample onsets are scheduled against AudioContext.currentTime'}><i /><span>{synth.clockSource === 'ableton-midi' ? 'ABLETON CLOCK' : 'AUDIO CLOCK'}</span><b>{Math.round(synth.bpm * (synth.clockSource === 'internal' ? synth.speed : 1))} BPM</b></div>
            <div className="transport-position"><span>STEP</span><b>{synth.currentStep < 0 ? '--' : String(synth.currentStep + 1).padStart(2, '0')}</b></div>
          </div>
          <div className="synthplant-params">
            {([['master', 'MASTER', 0, 1.25], ['speed', 'CLOCK MULTIPLIER', 0.5, 2], ['density', 'DENSITY', 0, 1], ['mutation', 'MUTATION', 0, 1], ['noise', 'NOISE GROWTH', 0, 1]] as const).map(([key, label, min, max]) => <label key={key}><span>{label}</span><input type="range" min={min} max={max} step="0.01" value={synth[key]} onChange={(event) => synthPlantSource.setParameter(key, Number(event.target.value))} /><em>{key === 'speed' ? `${synth[key].toFixed(2)}×` : synth[key].toFixed(2)}</em></label>)}
          </div>
          <section className="sampler-bank" aria-label="Six sample voices">
            {slots.map((track, index) => <SampleUnit key={track?.id ?? `empty-${index}`} track={track} index={index} onLoad={() => chooseTrackFile(index)} onPlay={() => void synthPlantSource.playPreview(index)} onStop={() => synthPlantSource.stopPreview(index)} onPrevious={() => void cycleTrack(index, -1)} onNext={() => void cycleTrack(index, 1)} previewing={synth.previewingSlots.includes(index)} librarySize={synth.librarySize} />)}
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
              {Array.from({ length: Math.max(1, Math.ceil(synth.sequenceLength / BANK_SIZE)) }, (_, bank) => <div className="sequence-bank" key={bank}>
                <div className="bank-title"><b>AREA {String.fromCharCode(65 + bank)}</b><span>{bank * BANK_SIZE + 1}—{(bank + 1) * BANK_SIZE}</span></div>
                <div className="sequence-grid" onPointerMove={continueStepPaint}>
                  {slots.map((track, voice) => <div className={`sequence-row${track?.enabled ? '' : ' disabled'}`} key={track?.id ?? `sequence-${bank}-empty-${voice}`}>
                    <b title={track?.name}>{String(voice + 1).padStart(2, '0')} {track ? track.name : 'EMPTY'}</b>
                    {Array.from({ length: BANK_SIZE }, (_, localStep) => {
                      const step = bank * BANK_SIZE + localStep
                      const available = Boolean(track) && step < synth.sequenceLength
                      return <button
                        key={step}
                        disabled={!available}
                        aria-label={`Voice ${voice + 1}, step ${step + 1}`}
                        data-track-id={track?.id}
                        data-sequence-step={step}
                        className={`${track?.steps[step] ? 'active ' : ''}${synth.currentStep === step ? 'current ' : ''}${localStep % 4 === 0 ? 'beat' : ''}`}
                        onPointerDown={(event) => track && beginStepPaint(event, track, step)}
                        onKeyDown={(event) => { if (track && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); synthPlantSource.toggleStep(track.id, step) } }}
                      ><span>{step + 1}</span></button>
                    })}
                  </div>)}
                </div>
              </div>)}
            </div>
          </section>
          <div className="synthplant-actions"><div><button onClick={() => synthInput.current?.click()}>LOAD / REPLACE SAMPLE SET</button><button onClick={() => folderInput.current?.click()}>LOAD SAMPLE FOLDER</button></div><span>{synth.librarySize || 0} FILES · AIFF / WAV / MP3 / M4A / AAC / OGG / OPUS / FLAC / CAF / WEBM</span></div>
          {synth.clockSource === 'ableton-midi' && !abletonMidiLink.getSnapshot().running && <p className="source-warning">Ableton Clock is armed but its transport is stopped. START automatically returns to the internal clock so the sampler remains audible.</p>}
        </div>
      ) : showDrone ? (
        <div className={`drone-console media-drop-target${mediaDrag === 'drone' ? ' dragging' : ''}`} onDragEnter={(event) => dragMedia('drone', event)} onDragOver={(event) => dragMedia('drone', event)} onDragLeave={leaveMedia} onDrop={(event) => dropMedia('drone', event)}>
          {mediaDrag === 'drone' && <div className="media-drop-overlay"><strong>DROP INTO DRONE BANK</strong><span>AUDIO FILES → TEN DRONE CHANNELS</span></div>}
          <nav className="feed-subnav"><button onClick={() => setView('menu')}>← BACK TO FEED</button><button onClick={onClose}>EXIT ×</button></nav>
          <PlantSynthTabs mode="drone" onChange={setView} />
          <PlantSynthMasterTransport mode="drone" />
          <RadarTempoMonitor />
          <header className="drone-head"><span><i className={drone.running ? 'live' : ''} />MULTI-DRONE PROCESSOR</span><b>{drone.channels.length}/10 CHANNELS</b></header>
          <PlantSynthOutputVisualizer active={drone.running} />
          <div className="drone-transport">
            <button className={drone.running ? 'active' : ''} onClick={() => void startDrone()}>▶ PLAY</button>
            <button disabled={!drone.running} onClick={() => void stopDrone()}>■ STOP</button>
            <button onClick={() => droneInput.current?.click()}>{drone.loaded ? '↥ REPLACE DRONE BANK' : '↥ LOAD UP TO 10 SAMPLES'}</button>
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
          <DroneChannelRack channels={drone.channels} onLoad={chooseDroneSlot} />
          <p className="drone-note">All ten channels share the four output effects and feed one total analysis bus. Individual rate and level remain independent; the global speed control moves the complete drone ecology.</p>
          {drone.error && <p className="source-warning">{drone.error}</p>}
        </div>
      ) : (
        <>
        {active && <div className="active-feed-strip"><span><i />CURRENTLY ABSORBING</span><b>{sourceLabel}</b><button onClick={() => void (controller.audio.activeSource?.type === 'microphone' ? stopLiveListening() : controller.stop())}>END SESSION</button></div>}
        <div className="source-grid">
          <button onClick={() => setView('live')}>
            <span className="source-glyph">◌</span><strong>Live listening</strong><small>Microphone or line input</small>
          </button>
          <button onClick={() => setView('aesthetic')}>
            <span className="source-glyph">◇</span><strong>Aesthetic IN</strong><small>Mic and audio-file classification archive</small>
          </button>
          <button onClick={() => setView(synth.tracks.length ? 'synth' : drone.loaded ? 'drone' : 'synth')}>
            <span className="source-glyph">⌁</span><strong>Plant Synth Engine</strong><small>Six-voice step sampler + ten-channel generative drone bank</small>
          </button>
          <button disabled>
            <span className="source-glyph">✣</span><strong>Audio Seed</strong><small>Arriving in the Seed phase</small>
          </button>
        </div>
        </>
      )}
      <input ref={input} hidden type="file" accept={AUDIO_FILE_ACCEPT} onChange={(event) => { void onFile(event.target.files?.[0]); event.currentTarget.value = '' }} />
      <input ref={synthInput} hidden multiple type="file" accept={AUDIO_FILE_ACCEPT} onChange={(event) => { if (event.target.files) void handleAudioFiles('synth', event.target.files); event.currentTarget.value = '' }} />
      <input ref={trackInput} hidden type="file" accept={AUDIO_FILE_ACCEPT} onChange={(event) => { void onTrackFile(event.target.files?.[0]); event.currentTarget.value = '' }} />
      <input ref={folderInput} hidden multiple {...{ webkitdirectory: '' }} type="file" accept={AUDIO_FILE_ACCEPT} onChange={(event) => { if (event.target.files) void handleAudioFiles('synth', event.target.files); event.currentTarget.value = '' }} />
      <input ref={droneInput} hidden multiple type="file" accept={AUDIO_FILE_ACCEPT} onChange={(event) => { if (event.target.files) void handleAudioFiles('drone', event.target.files); event.currentTarget.value = '' }} />
      <input ref={droneSlotInput} hidden type="file" accept={AUDIO_FILE_ACCEPT} onChange={(event) => { void onDroneSlotFile(event.target.files?.[0]); event.currentTarget.value = '' }} />
      <p className="privacy-note">Raw audio stays on this device unless catalogue recognition is explicitly enabled. Browser security requires an explicit choice before listening begins.</p>
    </aside>
  )
}
