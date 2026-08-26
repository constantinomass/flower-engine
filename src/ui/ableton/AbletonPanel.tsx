import { useState } from 'react'
import { abletonMidiLink } from '../../integrations/ableton/AbletonMidiLink'
import { useAbletonMidi } from '../../integrations/ableton/useAbletonMidi'
import { abletonCvLink } from '../../integrations/ableton/AbletonCvLink'
import { useAbletonCv } from '../../integrations/ableton/useAbletonCv'
import { abletonSyncRouter } from '../../integrations/ableton/AbletonSyncRouter'
import { useAbletonSync } from '../../integrations/ableton/useAbletonSync'
import { MicrophoneSource } from '../../audio/sources/MicrophoneSource'
import { controller } from '../../app/AudioPlantController'

const mappings = [['CLOCK', 'TEMPO / PHASE'], ['NOTE VELOCITY', 'VC → SHOCK'], ['CC 1', 'ENERGY'], ['CC 2', 'BASS / BODY'], ['CC 3', 'TENSION'], ['CC 4', 'PARTICLES'], ['CC 5', 'BLOOM'], ['CC 6', 'WIND'], ['CC 7', 'SHOCK'], ['CV A', 'BLOOM / CORE'], ['CV B', 'WIND / SHOCK']] as const

export function AbletonPanel({ onClose, onMinimize }: { onClose: () => void; onMinimize: () => void }) {
  const midi = useAbletonMidi()
  const cv = useAbletonCv()
  const sync = useAbletonSync()
  const [audioRoute, setAudioRoute] = useState<'idle' | 'requesting' | 'active' | 'error'>('idle')
  const [audioInputs, setAudioInputs] = useState<Array<{ id: string; name: string }>>([])
  const [selectedAudioInput, setSelectedAudioInput] = useState('')
  const midiConnected = midi.status === 'connected'

  const discoverAudioInputs = async () => {
    setAudioRoute('requesting')
    try {
      const permission = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
      permission.getTracks().forEach((track) => track.stop())
      const inputs = (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === 'audioinput').map((device) => ({ id: device.deviceId, name: device.label || 'AUDIO INPUT' }))
      setAudioInputs(inputs)
      const preferred = inputs.find((input) => /blackhole|loopback|aggregate|ableton/i.test(input.name)) ?? inputs[0]
      if (preferred) setSelectedAudioInput(preferred.id)
      setAudioRoute('idle')
    } catch { setAudioRoute('error') }
  }

  const connectAbletonAudio = async () => {
    if (!selectedAudioInput) { await discoverAudioInputs(); return }
    setAudioRoute('requesting')
    const input = audioInputs.find((entry) => entry.id === selectedAudioInput)
    try {
      await controller.start(new MicrophoneSource(selectedAudioInput, `Ableton · ${input?.name ?? 'Audio input'}`))
      setAudioRoute(controller.getSnapshot().feeding ? 'active' : 'error')
    } catch { setAudioRoute('error') }
  }

  const connectCv = async () => {
    if (cv.status === 'connected') { await abletonCvLink.disconnect(); return }
    if (!cv.devices.length) { await abletonCvLink.requestDevices(); return }
    const deviceId = cv.selectedDeviceId ?? cv.devices[0]?.id
    if (deviceId) await abletonCvLink.connect(deviceId)
  }

  return <aside className="panel ableton-panel">
    <button className="panel-close" onClick={onClose} aria-label="Close">×</button>
    <button className="panel-minimize" onClick={onMinimize} aria-label="Minimize">—</button>
    <p className="eyebrow">ABLETON LIVE · MODULAR CONNECTIVITY</p>
    <h2>Signal and sync hub</h2>

    <div className="connection-overview">
      <article className={midiConnected ? 'connected' : ''}><i /><strong>MIDI</strong><span>{midiConnected ? midi.inputName : 'NOT CONNECTED'}</span></article>
      <article className={audioRoute === 'active' ? 'connected' : ''}><i /><strong>AUDIO</strong><span>{audioRoute === 'active' ? 'FEEDING PLANT' : 'SELECT ROUTE'}</span></article>
      <article className={cv.status === 'connected' ? 'connected' : ''}><i /><strong>CV</strong><span>{cv.status === 'connected' ? cv.deviceName : 'EXPERIMENTAL'}</span></article>
    </div>

    <section className="ableton-link-section">
      <p className="eyebrow">1 · MIDI / TRANSPORT</p>
      <div className={`ableton-status ${midi.status}`}><i /><strong>{midi.status.toUpperCase()}</strong><span>{midi.bpm ? `${midi.bpm.toFixed(1)} BPM` : '— BPM'}</span><small>{midi.running ? `TRANSPORT · JITTER ${midi.clockJitterMs.toFixed(2)} MS` : midi.lastEvent}</small></div>
      <button className="ableton-connect" onClick={() => midiConnected || midi.status === 'requesting' ? abletonMidiLink.disconnect() : void abletonMidiLink.connect()}>{midiConnected ? 'DISCONNECT MIDI' : midi.status === 'requesting' ? 'CANCEL REQUEST' : 'CONNECT WEB MIDI'}</button>
      {midi.inputs.length > 0 && <label className="midi-input"><span>MIDI INPUT</span><select value={midi.selectedInputId ?? ''} onChange={(event) => abletonMidiLink.selectInput(event.target.value)}>{midi.inputs.map((input) => <option key={input.id} value={input.id}>{input.name}</option>)}</select></label>}
      <label className="ableton-sync-toggle"><input type="checkbox" checked={sync.synthplantClock} onChange={(event) => abletonSyncRouter.setSynthplantClock(event.target.checked)} /><i /><span><strong>SYNC SYNTHPLANT TO LIVE</strong><small>{sync.lastSyncEvent} · requires Sync enabled on Live MIDI output</small></span></label>
    </section>

    <section className="ableton-link-section">
      <p className="eyebrow">2 · ABLETON AUDIO FEED</p>
      <div className={`ableton-audio-route ${audioRoute}`}><span><i />AUDIO INPUT</span><button disabled={audioRoute === 'requesting'} onClick={() => void (audioInputs.length ? connectAbletonAudio() : discoverAudioInputs())}>{audioRoute === 'active' ? 'ACTIVE' : audioRoute === 'requesting' ? 'REQUESTING…' : audioInputs.length ? 'CAPTURE SELECTED' : 'DISCOVER INPUTS'}</button><small>Use BlackHole, Loopback, an Aggregate Device, or a physical interface input.</small></div>
      {audioInputs.length > 0 && <label className="midi-input"><span>AUDIO INPUT</span><select value={selectedAudioInput} onChange={(event) => setSelectedAudioInput(event.target.value)}>{audioInputs.map((input) => <option key={input.id} value={input.id}>{input.name}</option>)}</select></label>}
    </section>

    <section className="ableton-link-section cv-link-section">
      <p className="eyebrow">3 · CV / MODULAR INPUT</p>
      <div className={`cv-status ${cv.status}`}><span><i />STEREO CV MONITOR</span><b>A {cv.channelA.toFixed(2)}</b><b>B {cv.channelB.toFixed(2)}</b><small>{cv.lastEvent}</small></div>
      <button className="ableton-connect" onClick={() => void connectCv()}>{cv.status === 'connected' ? 'DISCONNECT CV' : cv.status === 'requesting' ? 'CONNECTING…' : cv.devices.length ? 'CONNECT SELECTED CV INPUT' : 'DISCOVER CV INTERFACES'}</button>
      {cv.devices.length > 0 && <label className="midi-input"><span>CV INTERFACE</span><select value={cv.selectedDeviceId ?? cv.devices[0]?.id ?? ''} onChange={(event) => void abletonCvLink.connect(event.target.value)}>{cv.devices.map((device) => <option key={device.id} value={device.id}>{device.name}</option>)}</select></label>}
      <div className="ableton-controls cv-controls">
        <label><span>INPUT GAIN</span><input type="range" min="0.5" max="10" step="0.1" value={cv.inputGain} onChange={(event) => abletonCvLink.setInputGain(Number(event.target.value))} /><em>{cv.inputGain.toFixed(1)}</em></label>
        <label><span>SMOOTHING</span><input type="range" min="0.04" max="0.85" step="0.01" value={cv.smoothing} onChange={(event) => abletonCvLink.setSmoothing(Number(event.target.value))} /><em>{cv.smoothing.toFixed(2)}</em></label>
        <label><span>GATE LEVEL</span><input type="range" min="0.03" max="0.95" step="0.01" value={cv.gateThreshold} onChange={(event) => abletonCvLink.setGateThreshold(Number(event.target.value))} /><em>{cv.gateThreshold.toFixed(2)}</em></label>
      </div>
      <p className="cv-warning">Use an attenuator and a DC-coupled, CV-safe interface. Never connect Eurorack voltage directly to a normal audio input. Browser capture may remove true DC; CV A/B therefore use calibrated envelope, polarity and gate estimates.</p>
    </section>

    <div className="ableton-controls">
      <p className="eyebrow">VELOCITY → SHOCK</p>
      <label><span>VC CURVE</span><input type="range" min="0.3" max="3" step="0.05" value={midi.velocityCurve} onChange={(event) => abletonMidiLink.setVelocityCurve(Number(event.target.value))} /><em>{midi.velocityCurve.toFixed(2)}</em></label>
      <label><span>SHOCK GAIN</span><input type="range" min="0" max="3" step="0.05" value={midi.shockGain} onChange={(event) => abletonMidiLink.setShockGain(Number(event.target.value))} /><em>{midi.shockGain.toFixed(2)}</em></label>
    </div>
    <div className="ableton-map"><p className="eyebrow">CONTROL MAP</p>{mappings.map(([source, target]) => <div key={source}><span>{source}</span><i /><b>{target}</b></div>)}</div>
    <p className="ableton-note">Recommended modular route: modular → protected audio/CV interface → Ableton Live. Use Live CV Tools or envelope followers, then send CC through an IAC MIDI port for the most reliable browser control. Native Ableton Link is not available in the browser; MIDI Clock provides transport sync.</p>
  </aside>
}
