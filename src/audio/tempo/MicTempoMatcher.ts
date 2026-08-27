export interface MicTempoSnapshot {
  status: 'idle' | 'requesting' | 'listening' | 'locked' | 'unsupported' | 'error'
  bpm: number
  confidence: number
  pulseCount: number
  lastPulseAt: number
  beatPeriodMs: number
  message: string
}

class MicTempoMatcher {
  private context?: AudioContext
  private stream?: MediaStream
  private ownsStream = false
  private source?: MediaStreamAudioSourceNode
  private analyser?: AnalyserNode
  private waveform = new Float32Array(1024)
  private timer?: number
  private floor = 0.008
  private previousRms = 0
  private lastOnsetAt = 0
  private intervals: number[] = []
  private listeners = new Set<() => void>()
  private snapshot: MicTempoSnapshot = { status: 'idle', bpm: 0, confidence: 0, pulseCount: 0, lastPulseAt: 0, beatPeriodMs: 0, message: 'MIC TEMPO IDLE' }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot

  async start(sharedStream?: MediaStream) {
    if (!sharedStream && !navigator.mediaDevices?.getUserMedia) { this.update({ ...this.snapshot, status: 'unsupported', message: 'MICROPHONE UNAVAILABLE' }); return }
    await this.stop()
    const initialBpm = this.snapshot.bpm || 120
    this.update({ ...this.snapshot, status: 'requesting', bpm: initialBpm, confidence: 0, pulseCount: 0, lastPulseAt: 0, beatPeriodMs: 60000 / initialBpm, message: 'REQUESTING BUILT-IN MIC' })
    try {
      this.stream = sharedStream ?? await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
      this.ownsStream = !sharedStream
      this.context = new AudioContext({ latencyHint: 'interactive' })
      await this.context.resume()
      this.source = this.context.createMediaStreamSource(this.stream)
      this.analyser = this.context.createAnalyser()
      this.analyser.fftSize = 1024
      this.analyser.smoothingTimeConstant = 0
      this.source.connect(this.analyser)
      this.floor = 0.008
      this.previousRms = 0
      this.lastOnsetAt = 0
      this.intervals = []
      this.update({ status: 'listening', bpm: initialBpm, confidence: 0, pulseCount: 0, lastPulseAt: 0, beatPeriodMs: 60000 / initialBpm, message: 'CALIBRATING TEMPO · LIVE ESTIMATE' })
      this.tick()
    } catch { await this.stop(); this.update({ status: 'error', bpm: 0, confidence: 0, pulseCount: 0, lastPulseAt: 0, beatPeriodMs: 0, message: 'MIC PERMISSION DENIED' }) }
  }

  async stop() {
    if (this.timer) window.clearTimeout(this.timer)
    this.timer = undefined
    this.source?.disconnect()
    if (this.ownsStream) this.stream?.getTracks().forEach((track) => track.stop())
    await this.context?.close()
    this.context = undefined
    this.stream = undefined
    this.ownsStream = false
    this.source = undefined
    this.analyser = undefined
    if (this.snapshot.status !== 'idle') this.update({ ...this.snapshot, status: 'idle', message: this.snapshot.bpm ? `LAST MATCH ${this.snapshot.bpm} BPM` : 'MIC TEMPO IDLE' })
  }

  private tick = () => {
    if (!this.analyser) return
    this.analyser.getFloatTimeDomainData(this.waveform)
    let squared = 0
    for (const sample of this.waveform) squared += sample * sample
    const rms = Math.sqrt(squared / this.waveform.length)
    const rise = rms - this.previousRms
    this.previousRms += (rms - this.previousRms) * 0.42
    this.floor += (rms - this.floor) * (rms < this.floor ? 0.08 : 0.006)
    const now = performance.now()
    const onset = rms > Math.max(0.012, this.floor * 1.16) && rise > Math.max(0.0012, this.floor * 0.1) && now - this.lastOnsetAt > 250
    if (!onset && this.lastOnsetAt && now - this.lastOnsetAt > 2400 && this.snapshot.status === 'locked') {
      this.lastOnsetAt = 0
      this.intervals = this.intervals.slice(-4)
      this.update({ ...this.snapshot, status: 'listening', confidence: Math.min(this.snapshot.confidence, 0.18), message: `HOLDING ${this.snapshot.bpm} BPM · SCANNING` })
    }
    if (onset) {
      if (this.lastOnsetAt) {
        const interval = now - this.lastOnsetAt
        if (interval >= 250 && interval <= 1500) this.intervals.push(interval)
        if (this.intervals.length > 14) this.intervals.shift()
      }
      this.lastOnsetAt = now
      const tempos = this.intervals.map((interval) => {
        let bpm = 60000 / interval
        while (bpm < 70) bpm *= 2
        while (bpm > 190) bpm /= 2
        return bpm
      }).sort((a, b) => a - b)
      const bpm = tempos.length ? Math.round(tempos[Math.floor(tempos.length / 2)]) : 0
      const deviation = tempos.length && bpm ? tempos.reduce((sum, tempo) => sum + Math.abs(tempo - bpm), 0) / tempos.length : 100
      const confidence = Math.min(1, tempos.length / 8) * Math.max(0, 1 - deviation / 28)
      const status = confidence >= 0.38 ? 'locked' as const : 'listening' as const
      this.update({ status, bpm, confidence, pulseCount: this.snapshot.pulseCount + 1, lastPulseAt: now, beatPeriodMs: bpm ? 60000 / bpm : 0, message: status === 'locked' ? 'MIC BPM LOCKED' : 'ANALYSING PULSE TRAIN' })
    }
    this.timer = window.setTimeout(this.tick, 1000 / 30)
  }

  private update(snapshot: MicTempoSnapshot) { this.snapshot = snapshot; this.listeners.forEach((listener) => listener()) }
}

export const micTempoMatcher = new MicTempoMatcher()
