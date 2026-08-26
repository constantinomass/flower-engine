export interface VideoOutputSnapshot {
  canvasReady: boolean
  programOpen: boolean
  error?: string
}

class VideoOutputRouter {
  private sourceCanvas?: HTMLCanvasElement
  private programWindow?: Window
  private stream?: MediaStream
  private listeners = new Set<() => void>()
  private snapshot: VideoOutputSnapshot = { canvasReady: false, programOpen: false }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot
  getCanvas = () => this.sourceCanvas

  bindCanvas(canvas: HTMLCanvasElement): void {
    this.sourceCanvas = canvas
    this.snapshot = { ...this.snapshot, canvasReady: true, error: undefined }
    this.publish()
  }

  async openProgram(): Promise<void> {
    if (!this.sourceCanvas) { this.setError('Audio Plant renderer is not ready'); return }
    if (!('captureStream' in this.sourceCanvas)) { this.setError('This browser cannot create a live Program output'); return }
    if (this.programWindow && !this.programWindow.closed) { this.programWindow.focus(); return }
    const output = window.open('', 'audio-plant-program', 'popup=yes,width=1280,height=720,resizable=yes')
    if (!output) { this.setError('Program output was blocked by the browser'); return }
    const document = output.document
    document.title = 'Audio Plant · Program Output'
    document.documentElement.style.cssText = 'width:100%;height:100%;margin:0;background:#000;overflow:hidden'
    document.body.style.cssText = 'width:100%;height:100%;margin:0;background:#000;overflow:hidden;cursor:none'
    document.body.replaceChildren()
    const video = document.createElement('video')
    video.autoplay = true
    video.muted = true
    video.playsInline = true
    video.style.cssText = 'display:block;width:100%;height:100%;object-fit:contain;background:#000'
    const badge = document.createElement('button')
    badge.textContent = 'PROGRAM · CLEAN DISPLAY OUTPUT · CLICK FOR FULLSCREEN'
    badge.style.cssText = 'position:fixed;z-index:2;left:50%;top:18px;transform:translateX(-50%);padding:9px 13px;border:1px solid rgba(190,255,120,.35);background:rgba(0,0,0,.66);color:white;font:9px monospace;letter-spacing:.12em;cursor:pointer'
    const fullscreen = () => { void document.documentElement.requestFullscreen?.(); badge.style.display = 'none' }
    badge.addEventListener('click', fullscreen)
    video.addEventListener('dblclick', fullscreen)
    document.body.append(video, badge)
    this.stream = this.sourceCanvas.captureStream(60)
    video.srcObject = this.stream
    try { await video.play() } catch { /* muted autoplay normally succeeds */ }
    this.programWindow = output
    output.addEventListener('beforeunload', () => this.closeProgram(false), { once: true })
    this.snapshot = { ...this.snapshot, programOpen: true, error: undefined }
    this.publish()
    window.setTimeout(() => { if (badge.isConnected) badge.style.opacity = '.28' }, 3200)
  }

  closeProgram(closeWindow = true): void {
    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = undefined
    const output = this.programWindow
    this.programWindow = undefined
    if (closeWindow && output && !output.closed) output.close()
    if (this.snapshot.programOpen) { this.snapshot = { ...this.snapshot, programOpen: false }; this.publish() }
  }

  dispose(): void { this.closeProgram(); this.sourceCanvas = undefined; this.snapshot = { canvasReady: false, programOpen: false } }
  private setError(error: string) { this.snapshot = { ...this.snapshot, error }; this.publish() }
  private publish() { this.listeners.forEach((listener) => listener()) }
}

export const videoOutputRouter = new VideoOutputRouter()
