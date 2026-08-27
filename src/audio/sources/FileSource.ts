import type { AudioSource } from '../../types/audio'

export class FileSource implements AudioSource {
  readonly id = crypto.randomUUID()
  readonly type = 'file' as const
  readonly label: string
  private node?: MediaElementAudioSourceNode
  private element = new Audio()
  private url: string

  constructor(private file: File) {
    this.label = file.name.replace(/\.[^.]+$/, '')
    this.url = URL.createObjectURL(file)
    this.element.src = this.url
    this.element.loop = false
  }

  async start(context: AudioContext): Promise<void> {
    this.node ??= context.createMediaElementSource(this.element)
    await this.element.play()
  }

  async stop(): Promise<void> {
    this.element.pause()
    this.element.currentTime = 0
    this.node?.disconnect()
  }

  getAudioNode(): AudioNode {
    if (!this.node) throw new Error('Audio file is not active')
    return this.node
  }

  getFile(): File {
    return this.file
  }

  dispose(): void {
    URL.revokeObjectURL(this.url)
  }
}
