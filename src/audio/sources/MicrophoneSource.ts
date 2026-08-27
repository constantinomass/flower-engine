import type { AudioSource } from '../../types/audio'

export class MicrophoneSource implements AudioSource {
  readonly id: string
  readonly type = 'microphone' as const
  readonly label: string
  private stream?: MediaStream
  private node?: MediaStreamAudioSourceNode

  constructor(private readonly deviceId?: string, label = 'Microphone') {
    this.id = deviceId ? `microphone:${deviceId}` : 'microphone'
    this.label = label
  }

  async start(context: AudioContext): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { deviceId: this.deviceId ? { exact: this.deviceId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    })
    this.node = context.createMediaStreamSource(this.stream)
  }

  async stop(): Promise<void> {
    this.node?.disconnect()
    this.stream?.getTracks().forEach((track) => track.stop())
    this.node = undefined
    this.stream = undefined
  }

  getAudioNode(): AudioNode {
    if (!this.node) throw new Error('Microphone is not active')
    return this.node
  }

  getMediaStream(): MediaStream | undefined {
    return this.stream
  }
}
