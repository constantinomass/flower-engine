import type { AudioFrame, ReactiveVisualState } from '../../types/audio'

export interface TouchDesignerSignal {
  bloom: number
  wind: number
  shock: number
  lineScale: number
}

export type TouchDesignerStatus = 'disconnected' | 'connecting' | 'connected' | 'error'

interface LinkSnapshot {
  status: TouchDesignerStatus
  endpoint: string
  signal: TouchDesignerSignal
}

const dormantSignal: TouchDesignerSignal = { bloom: 0, wind: 0, shock: 0, lineScale: 1 }
const clamp = (value: unknown, fallback: number, maximum = 3) => typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(maximum, value)) : fallback

class TouchDesignerLink {
  private socket?: WebSocket
  private listeners = new Set<() => void>()
  private lastPush = 0
  private snapshot: LinkSnapshot = { status: 'disconnected', endpoint: 'ws://127.0.0.1:9980', signal: dormantSignal }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot
  getSignal = () => this.snapshot.signal

  connect(endpoint = this.snapshot.endpoint) {
    this.disconnect(false)
    this.update({ ...this.snapshot, status: 'connecting', endpoint })
    try {
      const socket = new WebSocket(endpoint)
      this.socket = socket
      socket.addEventListener('open', () => {
        this.update({ ...this.snapshot, status: 'connected' })
        socket.send(JSON.stringify({ type: 'hello', client: 'audio-plant', version: 1 }))
      })
      socket.addEventListener('message', (event) => this.receive(event.data))
      socket.addEventListener('close', () => { if (this.socket === socket) this.update({ ...this.snapshot, status: 'disconnected', signal: dormantSignal }) })
      socket.addEventListener('error', () => { if (this.socket === socket) this.update({ ...this.snapshot, status: 'error' }) })
    } catch {
      this.update({ ...this.snapshot, status: 'error' })
    }
  }

  disconnect(publish = true) {
    const socket = this.socket
    this.socket = undefined
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close()
    if (publish) this.update({ ...this.snapshot, status: 'disconnected', signal: dormantSignal })
  }

  pushAudio(frame: AudioFrame | undefined, reactive: ReactiveVisualState) {
    const now = performance.now()
    if (!frame || !this.socket || this.socket.readyState !== WebSocket.OPEN || now - this.lastPush < 33) return
    this.lastPush = now
    this.socket.send(JSON.stringify({
      type: 'audio_frame',
      energy: frame.rms,
      bass: frame.bass,
      mid: frame.mid,
      high: frame.high,
      transient: frame.transient,
      beat: frame.beatProbability,
      pitch: frame.dominantPitchClass,
      bloom: reactive.bloom,
      spectrum: frame.spectrum.filter((_, index) => index % 4 === 0).slice(0, 32),
    }))
  }

  private receive(raw: unknown) {
    try {
      const value = JSON.parse(String(raw)) as Record<string, unknown>
      if (value.type !== 'flower_signal') return
      const current = this.snapshot.signal
      this.update({ ...this.snapshot, signal: {
        bloom: clamp(value.bloom, current.bloom),
        wind: clamp(value.wind, current.wind),
        shock: clamp(value.shock, current.shock),
        lineScale: clamp(value.lineScale, current.lineScale, 2.5),
      } })
    } catch { /* Ignore malformed local signal packets. */ }
  }

  private update(snapshot: LinkSnapshot) {
    this.snapshot = snapshot
    this.listeners.forEach((listener) => listener())
  }
}

export const touchDesignerLink = new TouchDesignerLink()
