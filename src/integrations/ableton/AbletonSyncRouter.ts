import { synthPlantSource } from '../../audio/sources/SynthPlantSource'
import { abletonMidiLink, type AbletonTransportEvent } from './AbletonMidiLink'

export interface AbletonSyncSnapshot {
  synthplantClock: boolean
  lastSyncEvent: string
}

class AbletonSyncRouter {
  private listeners = new Set<() => void>()
  private snapshot: AbletonSyncSnapshot = { synthplantClock: false, lastSyncEvent: 'INTERNAL CLOCK' }

  constructor() { abletonMidiLink.subscribeTransport((event) => this.receive(event)) }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot

  setSynthplantClock(enabled: boolean) {
    synthPlantSource.setExternalClock(enabled)
    this.snapshot = { synthplantClock: enabled, lastSyncEvent: enabled ? 'AWAITING ABLETON CLOCK' : 'INTERNAL CLOCK' }
    this.publish()
  }

  private receive(event: AbletonTransportEvent) {
    if (!this.snapshot.synthplantClock) return
    if (event.type === 'clock') synthPlantSource.receiveExternalClock(event.tick, event.bpm)
    else if (event.type === 'position') synthPlantSource.receiveExternalTransport('continue', event.tick)
    else synthPlantSource.receiveExternalTransport(event.type)
    if (event.type !== 'clock' || event.tick % 24 === 0) {
      this.snapshot = { ...this.snapshot, lastSyncEvent: event.type === 'clock' ? `BAR CLOCK · ${event.bpm.toFixed(1)} BPM` : event.type.toUpperCase() }
      this.publish()
    }
  }

  private publish() { this.listeners.forEach((listener) => listener()) }
}

export const abletonSyncRouter = new AbletonSyncRouter()
