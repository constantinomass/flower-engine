export interface AbletonVisualSignal {
  energy: number
  bass: number
  tension: number
  particles: number
  bloom: number
  wind: number
  shock: number
  pulse: number
  beatPhase: number
  bpm: number
  running: boolean
}

export type AbletonStatus = 'disconnected' | 'requesting' | 'connected' | 'unsupported' | 'error'

export interface AbletonSnapshot {
  status: AbletonStatus
  inputs: Array<{ id: string; name: string }>
  selectedInputId?: string
  inputName?: string
  bpm: number
  running: boolean
  lastEvent: string
  velocityCurve: number
  shockGain: number
  clockJitterMs: number
}

export type AbletonTransportEvent =
  | { type: 'clock'; tick: number; timestamp: number; bpm: number }
  | { type: 'start' | 'continue' | 'stop'; timestamp: number }
  | { type: 'position'; tick: number; timestamp: number }

const clamp = (value: number) => Math.max(0, Math.min(1, value))

class AbletonMidiLink {
  private access?: MIDIAccess
  private input?: MIDIInput
  private listeners = new Set<() => void>()
  private transportListeners = new Set<(event: AbletonTransportEvent) => void>()
  private clockCount = 0
  private lastClockAt = 0
  private smoothedTickMs = 0
  private clockJitterMs = 0
  private shock = 0
  private shockAt = 0
  private pulse = 0
  private pulseAt = 0
  private controls = { energy: 0, bass: 0, tension: 0, particles: 0, bloom: 0, wind: 0 }
  private snapshot: AbletonSnapshot = { status: 'disconnected', inputs: [], bpm: 0, running: false, lastEvent: 'AWAITING MIDI', velocityCurve: 1.65, shockGain: 1.4, clockJitterMs: 0 }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  subscribeTransport = (listener: (event: AbletonTransportEvent) => void) => { this.transportListeners.add(listener); return () => this.transportListeners.delete(listener) }
  getSnapshot = () => this.snapshot

  async connect() {
    if (!('requestMIDIAccess' in navigator)) {
      this.update({ ...this.snapshot, status: 'unsupported', lastEvent: 'WEB MIDI UNAVAILABLE' })
      return
    }
    this.update({ ...this.snapshot, status: 'requesting', lastEvent: 'REQUESTING MIDI' })
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false })
      this.access.onstatechange = () => this.refreshInputs()
      this.refreshInputs()
      const preferred = this.snapshot.inputs.find((entry) => /iac|ableton|audio.?plant/i.test(entry.name)) ?? this.snapshot.inputs[0]
      if (preferred) this.selectInput(preferred.id)
      else this.update({ ...this.snapshot, status: 'connected', lastEvent: 'NO MIDI INPUT FOUND' })
    } catch {
      this.update({ ...this.snapshot, status: 'error', lastEvent: 'MIDI PERMISSION DENIED' })
    }
  }

  disconnect() {
    if (this.input) this.input.onmidimessage = null
    if (this.access) this.access.onstatechange = null
    this.input = undefined
    this.access = undefined
    this.controls = { energy: 0, bass: 0, tension: 0, particles: 0, bloom: 0, wind: 0 }
    this.update({ ...this.snapshot, status: 'disconnected', running: false, lastEvent: 'DISCONNECTED' })
  }

  selectInput(id: string) {
    if (!this.access) return
    if (this.input) this.input.onmidimessage = null
    const input = this.access.inputs.get(id)
    if (!input) return
    this.input = input
    input.onmidimessage = (event) => this.receive(event)
    this.update({ ...this.snapshot, status: 'connected', selectedInputId: id, inputName: input.name ?? 'MIDI INPUT', lastEvent: 'LINK READY' })
  }

  setVelocityCurve(value: number) { this.update({ ...this.snapshot, velocityCurve: Math.max(0.3, Math.min(3, value)) }) }
  setShockGain(value: number) { this.update({ ...this.snapshot, shockGain: Math.max(0, Math.min(3, value)) }) }

  getSignal(): AbletonVisualSignal {
    const now = performance.now()
    return {
      ...this.controls,
      shock: this.shock * Math.exp(-(now - this.shockAt) / 190),
      pulse: this.pulse * Math.exp(-(now - this.pulseAt) / 115),
      beatPhase: (this.clockCount % 24) / 24,
      bpm: this.snapshot.bpm,
      running: this.snapshot.running,
    }
  }

  private receive(event: MIDIMessageEvent) {
    const data = event.data
    if (!data?.length) return
    const status = data[0]
    // Web MIDI implementations do not agree on a receivedTime extension. The
    // standard Event timestamp is monotonic and therefore suitable for clock
    // interval and jitter measurement.
    const now = event.timeStamp || performance.now()
    if (status === 0xf8) {
      if (this.lastClockAt) {
        const tickMs = now - this.lastClockAt
        if (tickMs > 2 && tickMs < 250) {
          this.smoothedTickMs = this.smoothedTickMs ? this.smoothedTickMs * 0.9 + tickMs * 0.1 : tickMs
          this.clockJitterMs = this.clockJitterMs * 0.88 + Math.abs(tickMs - this.smoothedTickMs) * 0.12
        }
      }
      this.lastClockAt = now
      this.clockCount += 1
      if (this.clockCount % 6 === 0) { this.pulse = this.clockCount % 24 === 0 ? 1 : 0.38; this.pulseAt = now }
      if (this.clockCount % 6 === 0 && this.smoothedTickMs) {
        const bpm = Math.round(60000 / (this.smoothedTickMs * 24) * 10) / 10
        this.update({ ...this.snapshot, bpm, clockJitterMs: this.clockJitterMs, lastEvent: 'CLOCK' })
      }
      this.emitTransport({ type: 'clock', tick: this.clockCount, timestamp: now, bpm: this.snapshot.bpm })
      return
    }
    if (status === 0xfa || status === 0xfb) {
      if (status === 0xfa) this.clockCount = 0
      this.update({ ...this.snapshot, running: true, lastEvent: status === 0xfa ? 'PLAY' : 'CONTINUE' })
      this.emitTransport({ type: status === 0xfa ? 'start' : 'continue', timestamp: now })
      return
    }
    if (status === 0xfc) { this.update({ ...this.snapshot, running: false, lastEvent: 'STOP' }); this.emitTransport({ type: 'stop', timestamp: now }); return }
    if (status === 0xf2 && data.length >= 3) {
      this.clockCount = ((data[1] ?? 0) | ((data[2] ?? 0) << 7)) * 6
      this.update({ ...this.snapshot, lastEvent: `POSITION ${Math.floor(this.clockCount / 6)}` })
      this.emitTransport({ type: 'position', tick: this.clockCount, timestamp: now })
      return
    }
    const command = status & 0xf0
    if (command === 0x90 && (data[2] ?? 0) > 0) {
      const velocity = clamp((data[2] ?? 0) / 127)
      this.shock = clamp(Math.pow(velocity, this.snapshot.velocityCurve) * this.snapshot.shockGain)
      this.shockAt = now
      this.pulse = velocity
      this.pulseAt = now
      this.update({ ...this.snapshot, lastEvent: `NOTE ${data[1]} · V${data[2]}` })
      return
    }
    if (command === 0xb0) {
      const value = clamp((data[2] ?? 0) / 127)
      const control = data[1]
      const keys = { 1: 'energy', 2: 'bass', 3: 'tension', 4: 'particles', 5: 'bloom', 6: 'wind' } as const
      const key = keys[control as keyof typeof keys]
      if (key) this.controls[key] = value
      if (control === 7) { this.shock = value * this.snapshot.shockGain; this.shockAt = now }
      this.update({ ...this.snapshot, lastEvent: `CC${control} · ${data[2]}` })
    }
  }

  private refreshInputs() {
    const inputs = this.access ? Array.from(this.access.inputs.values()).map((input) => ({ id: input.id, name: input.name ?? input.manufacturer ?? 'MIDI INPUT' })) : []
    this.update({ ...this.snapshot, status: this.access ? 'connected' : this.snapshot.status, inputs })
  }

  private update(snapshot: AbletonSnapshot) {
    this.snapshot = snapshot
    this.listeners.forEach((listener) => listener())
  }

  private emitTransport(event: AbletonTransportEvent) { this.transportListeners.forEach((listener) => listener(event)) }
}

export const abletonMidiLink = new AbletonMidiLink()
