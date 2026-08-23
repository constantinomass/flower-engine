import { useState } from 'react'
import { abletonMidiLink } from '../../integrations/ableton/AbletonMidiLink'
import { useAbletonMidi } from '../../integrations/ableton/useAbletonMidi'
import { MicrophoneSource } from '../../audio/sources/MicrophoneSource'
import { controller } from '../../app/AudioPlantController'

const mappings = [['CLOCK', 'TEMPO / PHASE'], ['NOTE VELOCITY', 'VC → SHOCK'], ['CC 1', 'ENERGY'], ['CC 2', 'BASS / BODY'], ['CC 3', 'TENSION'], ['CC 4', 'PARTICLES'], ['CC 5', 'BLOOM'], ['CC 6', 'WIND'], ['CC 7', 'SHOCK']] as const

export function AbletonPanel({ onClose }: { onClose: () => void }) {
  const state = useAbletonMidi()
  const [audioRoute, setAudioRoute] = useState<'idle' | 'requesting' | 'active' | 'missing' | 'error'>('idle')
  const connected = state.status === 'connected'
  const connectAbletonAudio = async () => {
    setAudioRoute('requesting')
    try {
      const permission = await navigator.mediaDevices.getUserMedia({ audio: true })
      permission.getTracks().forEach((track) => track.stop())
      const devices = await navigator.mediaDevices.enumerateDevices()
      const blackHole = devices.find((device) => device.kind === 'audioinput' && /blackhole/i.test(device.label))
      if (!blackHole) { setAudioRoute('missing'); return }
      await controller.start(new MicrophoneSource(blackHole.deviceId, `Ableton · ${blackHole.label}`))
      setAudioRoute(controller.getSnapshot().feeding ? 'active' : 'error')
    } catch { setAudioRoute('error') }
  }
  return <aside className="panel ableton-panel">
    <button className="panel-close" onClick={onClose} aria-label="Close">×</button>
    <p className="eyebrow">ABLETON LIVE · MIDI CLOCK</p>
    <h2>Sync organism</h2>
    <div className={`ableton-status ${state.status}`}><i /><strong>{state.status.toUpperCase()}</strong><span>{state.bpm ? `${state.bpm.toFixed(1)} BPM` : '— BPM'}</span><small>{state.running ? 'TRANSPORT RUNNING' : state.lastEvent}</small></div>
    <button className="ableton-connect" onClick={() => connected || state.status === 'requesting' ? abletonMidiLink.disconnect() : void abletonMidiLink.connect()}>{connected ? 'DISCONNECT ABLETON' : state.status === 'requesting' ? 'CANCEL REQUEST' : 'CONNECT MIDI'}</button>
    {state.inputs.length > 0 && <label className="midi-input"><span>MIDI INPUT</span><select value={state.selectedInputId ?? ''} onChange={(event) => abletonMidiLink.selectInput(event.target.value)}>{state.inputs.map((input) => <option key={input.id} value={input.id}>{input.name}</option>)}</select></label>}
    <div className={`ableton-audio-route ${audioRoute}`}><span><i />ABLETON AUDIO</span><button disabled={audioRoute === 'requesting'} onClick={() => void connectAbletonAudio()}>{audioRoute === 'active' ? 'BLACKHOLE ACTIVE' : audioRoute === 'requesting' ? 'REQUESTING…' : 'CAPTURE BLACKHOLE 2CH'}</button><small>{audioRoute === 'missing' ? 'BlackHole input was not exposed by the browser.' : audioRoute === 'error' ? 'Could not start the Ableton audio route.' : 'Route Ableton Master Out to BlackHole 2ch.'}</small></div>
    <div className="ableton-controls">
      <p className="eyebrow">VELOCITY CURVE → SHOCK</p>
      <label><span>VC CURVE</span><input type="range" min="0.3" max="3" step="0.05" value={state.velocityCurve} onChange={(event) => abletonMidiLink.setVelocityCurve(Number(event.target.value))} /><em>{state.velocityCurve.toFixed(2)}</em></label>
      <label><span>SHOCK GAIN</span><input type="range" min="0" max="3" step="0.05" value={state.shockGain} onChange={(event) => abletonMidiLink.setShockGain(Number(event.target.value))} /><em>{state.shockGain.toFixed(2)}</em></label>
      <small>Soft velocities remain subtle; high velocities discharge through the whole organism.</small>
    </div>
    <div className="ableton-map"><p className="eyebrow">AUDIO TRIGGER MAP</p>{mappings.map(([source, target]) => <div key={source}><span>{source}</span><i /><b>{target}</b></div>)}</div>
    <p className="ableton-note">Enable an Ableton MIDI output such as the macOS IAC Driver. Send MIDI Clock and CC envelopes from Ableton to that port.</p>
  </aside>
}
