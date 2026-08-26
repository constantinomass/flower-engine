import { droneSource, type DroneChannel } from '../../audio/sources/DroneSource'
import { controller } from '../../app/AudioPlantController'
import { DroneWaveform } from './DroneWaveform'

function DroneChannelStrip({ channel, slot, onLoad }: { channel: DroneChannel; slot: number; onLoad: () => void }) {
  const play = async () => {
    if (droneSource.playChannel(channel.id)) return
    await controller.addAudioLayer(droneSource)
  }
  return <article className={`drone-channel${channel.enabled ? '' : ' muted'}`}>
    <div className="drone-channel-id">
      <button onClick={() => droneSource.updateChannel(channel.id, { enabled: !channel.enabled })}>{channel.enabled ? '●' : '○'}</button>
      <b>{String(slot + 1).padStart(2, '0')}</b><span title={channel.name}>{channel.name}</span><small>{channel.duration ? `${channel.duration.toFixed(1)}s` : 'DECODING'}</small><button onClick={onLoad}>↥</button>
    </div>
    <div className="drone-channel-transport" aria-label={`${channel.name} playback`}>
      <button className={channel.playing ? 'active' : ''} disabled={channel.playing} onClick={() => void play()} aria-label={`Play ${channel.name}`} title="Play this drone channel">▶</button>
      <button disabled={!channel.playing} onClick={() => droneSource.stopChannel(channel.id)} aria-label={`Stop ${channel.name}`} title="Stop this drone channel">■</button>
      <button className={`fx-send${channel.sendToEffects ? ' active' : ''}`} onClick={() => droneSource.updateChannel(channel.id, { sendToEffects: !channel.sendToEffects })} aria-pressed={channel.sendToEffects} title={channel.sendToEffects ? 'Bypass shared drone effects' : 'Send this channel to shared effects'}>{channel.sendToEffects ? 'FX SENT' : 'SEND FX'}</button>
    </div>
    <DroneWaveform channel={channel} />
    <div className="drone-channel-controls">
      <label><span>LEVEL</span><input type="range" min="0" max="1" step="0.01" value={channel.gain} onChange={(event) => droneSource.updateChannel(channel.id, { gain: Number(event.target.value) })} /><em>{channel.gain.toFixed(2)}</em></label>
      <label><span>RATE</span><input type="range" min="0.25" max="2" step="0.01" value={channel.rate} onChange={(event) => droneSource.updateChannel(channel.id, { rate: Number(event.target.value) })} /><em>{channel.rate.toFixed(2)}×</em></label>
    </div>
  </article>
}

export function DroneChannelRack({ channels, onLoad }: { channels: DroneChannel[]; onLoad: (slot: number) => void }) {
  return <section className="drone-channel-rack" aria-label="Ten drone sample channels">
    {Array.from({ length: 10 }, (_, slot) => {
      const channel = channels.find((entry) => entry.slot === slot)
      if (channel) return <DroneChannelStrip channel={channel} slot={slot} onLoad={() => onLoad(slot)} key={channel.id} />
      return <article className="drone-channel empty" key={`drone-empty-${slot}`}><div className="drone-channel-id"><b>{String(slot + 1).padStart(2, '0')}</b><span>EMPTY DRONE CHANNEL</span><button onClick={() => onLoad(slot)}>LOAD</button></div><div className="drone-waveform empty"><i /></div></article>
    })}
  </section>
}
