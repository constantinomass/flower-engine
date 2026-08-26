export type CvStatus = 'disconnected' | 'requesting' | 'connected' | 'unsupported' | 'error'

export interface AbletonCvSnapshot {
  status: CvStatus
  devices: Array<{ id: string; name: string }>
  selectedDeviceId?: string
  deviceName?: string
  channelA: number
  channelB: number
  bipolarA: number
  bipolarB: number
  gateA: boolean
  gateB: boolean
  inputGain: number
  smoothing: number
  gateThreshold: number
  lastEvent: string
}

export interface AbletonCvSignal {
  a: number
  b: number
  bipolarA: number
  bipolarB: number
  gateA: number
  gateB: number
  pulseA: number
  pulseB: number
}

const clamp = (value: number) => Math.max(0, Math.min(1, value))
const bipolar = (value: number) => Math.max(-1, Math.min(1, value))

class AbletonCvLink {
  private context?: AudioContext
  private stream?: MediaStream
  private source?: MediaStreamAudioSourceNode
  private splitter?: ChannelSplitterNode
  private analysers: AnalyserNode[] = []
  private waveforms: Float32Array<ArrayBuffer>[] = []
  private timer?: number
  private listeners = new Set<() => void>()
  private calibrationFrames = 0
  private offsets = [0, 0]
  private noiseFloors = [0.002, 0.002]
  private pulseAt = [0, 0]
  private snapshot: AbletonCvSnapshot = { status: 'disconnected', devices: [], channelA: 0, channelB: 0, bipolarA: 0, bipolarB: 0, gateA: false, gateB: false, inputGain: 3, smoothing: 0.24, gateThreshold: 0.38, lastEvent: 'CV DISCONNECTED' }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot

  async requestDevices() {
    if (!navigator.mediaDevices?.getUserMedia) { this.update({ ...this.snapshot, status: 'unsupported', lastEvent: 'MEDIA INPUT UNAVAILABLE' }); return }
    this.update({ ...this.snapshot, status: 'requesting', lastEvent: 'REQUESTING INTERFACE' })
    try {
      const permission = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
      permission.getTracks().forEach((track) => track.stop())
      const devices = (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === 'audioinput').map((device) => ({ id: device.deviceId, name: device.label || 'AUDIO INPUT' }))
      this.update({ ...this.snapshot, status: 'disconnected', devices, lastEvent: devices.length ? 'SELECT CV INTERFACE' : 'NO AUDIO INPUTS' })
    } catch { this.update({ ...this.snapshot, status: 'error', lastEvent: 'INPUT PERMISSION DENIED' }) }
  }

  async connect(deviceId: string) {
    await this.disconnect()
    this.update({ ...this.snapshot, status: 'requesting', selectedDeviceId: deviceId, lastEvent: 'OPENING CV CHANNELS' })
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: deviceId }, channelCount: { ideal: 2 }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
      this.context = new AudioContext({ latencyHint: 'interactive' })
      await this.context.resume()
      this.source = this.context.createMediaStreamSource(this.stream)
      this.splitter = this.context.createChannelSplitter(2)
      this.source.connect(this.splitter)
      this.analysers = [0, 1].map((channel) => {
        const analyser = this.context!.createAnalyser()
        analyser.fftSize = 256
        analyser.smoothingTimeConstant = 0
        this.splitter!.connect(analyser, channel, 0)
        return analyser
      })
      this.waveforms = this.analysers.map((analyser) => new Float32Array(new ArrayBuffer(analyser.fftSize * 4)))
      this.calibrationFrames = 0
      this.offsets = [0, 0]
      this.noiseFloors = [0.002, 0.002]
      const name = this.snapshot.devices.find((device) => device.id === deviceId)?.name ?? 'CV AUDIO INPUT'
      this.update({ ...this.snapshot, status: 'connected', deviceName: name, lastEvent: 'CALIBRATING CV' })
      this.tick()
    } catch { await this.disconnect(); this.update({ ...this.snapshot, status: 'error', lastEvent: 'CV INPUT FAILED' }) }
  }

  async disconnect() {
    if (this.timer) window.clearTimeout(this.timer)
    this.timer = undefined
    this.analysers.forEach((analyser) => analyser.disconnect())
    this.splitter?.disconnect()
    this.source?.disconnect()
    this.stream?.getTracks().forEach((track) => track.stop())
    await this.context?.close()
    this.context = undefined
    this.stream = undefined
    this.source = undefined
    this.splitter = undefined
    this.analysers = []
    this.waveforms = []
    if (this.snapshot.status === 'connected' || this.snapshot.status === 'requesting') this.update({ ...this.snapshot, status: 'disconnected', channelA: 0, channelB: 0, bipolarA: 0, bipolarB: 0, gateA: false, gateB: false, lastEvent: 'CV DISCONNECTED' })
  }

  setInputGain(value: number) { this.update({ ...this.snapshot, inputGain: Math.max(0.5, Math.min(10, value)) }) }
  setSmoothing(value: number) { this.update({ ...this.snapshot, smoothing: Math.max(0.04, Math.min(0.85, value)) }) }
  setGateThreshold(value: number) { this.update({ ...this.snapshot, gateThreshold: Math.max(0.03, Math.min(0.95, value)) }) }

  getSignal(): AbletonCvSignal {
    const now = performance.now()
    return { a: this.snapshot.channelA, b: this.snapshot.channelB, bipolarA: this.snapshot.bipolarA, bipolarB: this.snapshot.bipolarB, gateA: this.snapshot.gateA ? 1 : 0, gateB: this.snapshot.gateB ? 1 : 0, pulseA: Math.exp(-(now - this.pulseAt[0]) / 130), pulseB: Math.exp(-(now - this.pulseAt[1]) / 130) }
  }

  private tick = () => {
    if (this.snapshot.status !== 'connected' || this.analysers.length < 2) return
    const values = this.analysers.map((analyser, channel) => {
      const waveform = this.waveforms[channel]
      analyser.getFloatTimeDomainData(waveform)
      let mean = 0
      let squared = 0
      for (const sample of waveform) { mean += sample; squared += sample * sample }
      mean /= waveform.length
      const rms = Math.sqrt(squared / waveform.length)
      if (this.calibrationFrames < 90) {
        this.offsets[channel] += (mean - this.offsets[channel]) * 0.06
        this.noiseFloors[channel] += (rms - this.noiseFloors[channel]) * 0.04
      }
      return { envelope: clamp((rms - this.noiseFloors[channel] * 1.15) * this.snapshot.inputGain * 5), polarity: bipolar((mean - this.offsets[channel]) * this.snapshot.inputGain * 8) }
    })
    this.calibrationFrames += 1
    const factor = this.snapshot.smoothing
    const channelA = this.snapshot.channelA + (values[0].envelope - this.snapshot.channelA) * factor
    const channelB = this.snapshot.channelB + (values[1].envelope - this.snapshot.channelB) * factor
    const bipolarA = this.snapshot.bipolarA + (values[0].polarity - this.snapshot.bipolarA) * factor
    const bipolarB = this.snapshot.bipolarB + (values[1].polarity - this.snapshot.bipolarB) * factor
    const gateA = channelA >= this.snapshot.gateThreshold
    const gateB = channelB >= this.snapshot.gateThreshold
    const now = performance.now()
    if (gateA && !this.snapshot.gateA) this.pulseAt[0] = now
    if (gateB && !this.snapshot.gateB) this.pulseAt[1] = now
    this.update({ ...this.snapshot, channelA, channelB, bipolarA, bipolarB, gateA, gateB, lastEvent: this.calibrationFrames < 90 ? 'CALIBRATING CV' : gateA || gateB ? 'CV GATE' : 'CV STREAM' })
    this.timer = window.setTimeout(this.tick, 1000 / 30)
  }

  private update(snapshot: AbletonCvSnapshot) { this.snapshot = snapshot; this.listeners.forEach((listener) => listener()) }
}

export const abletonCvLink = new AbletonCvLink()
