import { defaultPlantScreens, defaultVideoProcesses, type PlantScreenSettings, type VideoCompositeMode, type VideoEngineSnapshot, type VideoLayerState, type VideoProcessSettings } from '../types/video'

const MAX_VIDEO_LAYERS = 4
const SYNC_INTERVAL_MS = 500
const isGifFile = (file: File) => file.type === 'image/gif' || /\.gif$/i.test(file.name)
const isVideoFile = (file: File) => isGifFile(file) || file.type.startsWith('video/') || (!file.type.startsWith('audio/') && /\.(mp4|m4v|mov|webm|ogv)$/i.test(file.name))
const isImageFile = (file: File) => file.type.startsWith('image/') || /\.(png|jpe?g|webp|avif)$/i.test(file.name)

interface NativeVideoRuntime {
  kind: 'video'
  element: HTMLVideoElement
  url: string
}

interface GifRuntime {
  kind: 'gif'
  element: HTMLImageElement
  url: string
}

type VideoRuntime = NativeVideoRuntime | GifRuntime

class VideoLayerEngine {
  private runtimes = new Map<string, VideoRuntime>()
  private desiredPlaying = new Set<string>()
  private listeners = new Set<() => void>()
  private syncTimer?: number
  private snapshot: VideoEngineSnapshot = { layers: [], compositeMode: 'merged', synchronized: true, loop: true, autoPreview: true, setEnabled: false, setOpacity: 0.86, processes: { ...defaultVideoProcesses }, screenImages: [], plantScreens: { ...defaultPlantScreens } }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot
  getMediaElement(id: string) { return this.runtimes.get(id)?.element }

  addFiles(files: File[]): number {
    const available = Math.max(0, MAX_VIDEO_LAYERS - this.snapshot.layers.length)
    const accepted = files.filter(isVideoFile).slice(0, available)
    if (!accepted.length) {
      if (files.some(isVideoFile) && !available) this.setError(`Visual layer limit is ${MAX_VIDEO_LAYERS}`)
      return 0
    }
    const created = accepted.map((file, index) => this.createLayer(file, this.snapshot.layers.length + index))
    this.snapshot = { ...this.snapshot, layers: [...this.snapshot.layers, ...created], activeLayerId: this.snapshot.activeLayerId ?? created[0].id, error: undefined }
    this.publish()
    if (this.snapshot.autoPreview) void Promise.allSettled(created.map((layer) => this.playLayer(layer.id)))
    return created.length
  }

  addScreenImages(files: File[]): number {
    const accepted = files.filter(isImageFile).slice(0, Math.max(0, 4 - this.snapshot.screenImages.length))
    if (!accepted.length) return 0
    const created = accepted.map((file) => ({ id: crypto.randomUUID(), name: file.name.replace(/\.[^.]+$/, ''), src: URL.createObjectURL(file) }))
    const screenImages = [...this.snapshot.screenImages, ...created]
    this.snapshot = { ...this.snapshot, screenImages, plantScreens: { ...this.snapshot.plantScreens, imageId: this.snapshot.plantScreens.imageId ?? created[0].id } }
    this.publish()
    return created.length
  }

  async playLayer(id: string): Promise<void> {
    const runtime = this.runtimes.get(id)
    const layer = this.snapshot.layers.find((entry) => entry.id === id)
    if (!runtime || !layer) return
    this.desiredPlaying.add(id)
    if (runtime.kind === 'gif') { this.patchLayer(id, { playing: true }); return }
    runtime.element.loop = this.snapshot.loop
    runtime.element.playbackRate = layer.playbackRate
    if (this.snapshot.synchronized) this.alignElement(runtime.element, id)
    try {
      await this.waitUntilPlayable(runtime.element)
      if (!this.desiredPlaying.has(id)) return
      await runtime.element.play()
      if (!this.desiredPlaying.has(id)) { runtime.element.pause(); return }
      this.patchLayer(id, { playing: true })
      this.runSyncClock()
    } catch (error) { this.setError(error instanceof Error ? error.message : 'Video playback could not start') }
  }

  pauseLayer(id: string): void {
    this.desiredPlaying.delete(id)
    const runtime = this.runtimes.get(id)
    if (runtime?.kind === 'video') runtime.element.pause()
    this.patchLayer(id, { playing: false })
    this.runSyncClock()
  }

  async playAll(): Promise<void> { await Promise.all(this.snapshot.layers.map((layer) => this.playLayer(layer.id))) }
  pauseAll(): void { this.snapshot.layers.forEach((layer) => this.pauseLayer(layer.id)) }
  async playOutput(): Promise<void> { await Promise.all(this.getOutputLayers().map((layer) => this.playLayer(layer.id))) }
  pauseOutput(): void { this.getOutputLayers().forEach((layer) => this.pauseLayer(layer.id)) }

  removeLayer(id: string): void {
    const runtime = this.runtimes.get(id)
    if (runtime) { this.desiredPlaying.delete(id); this.releaseRuntime(runtime); this.runtimes.delete(id) }
    const layers = this.snapshot.layers.filter((layer) => layer.id !== id)
    const activeLayerId = this.snapshot.activeLayerId === id ? layers[0]?.id : this.snapshot.activeLayerId
    const setEnabled = this.snapshot.setEnabled && this.hasMix(layers, this.snapshot.compositeMode, activeLayerId)
    this.snapshot = { ...this.snapshot, layers, activeLayerId, setEnabled }
    this.publish()
    this.runSyncClock()
  }

  clear(): void { [...this.runtimes.keys()].forEach((id) => this.removeLayer(id)); this.stopSyncClock() }
  dispose(): void {
    this.stopSyncClock()
    this.runtimes.forEach((runtime) => this.releaseRuntime(runtime))
    this.runtimes.clear()
    this.desiredPlaying.clear()
    this.snapshot.screenImages.forEach((image) => URL.revokeObjectURL(image.src))
    this.snapshot = { layers: [], compositeMode: 'merged', synchronized: true, loop: true, autoPreview: true, setEnabled: false, setOpacity: 0.86, processes: { ...defaultVideoProcesses }, screenImages: [], plantScreens: { ...defaultPlantScreens } }
  }

  setCompositeMode(compositeMode: VideoCompositeMode): void { this.snapshot = { ...this.snapshot, compositeMode, setEnabled: this.snapshot.setEnabled && this.hasMix(this.snapshot.layers, compositeMode, this.snapshot.activeLayerId) }; this.publish() }
  setActiveLayer(activeLayerId: string): void { if (this.runtimes.has(activeLayerId)) { this.snapshot = { ...this.snapshot, activeLayerId, setEnabled: this.snapshot.setEnabled && this.hasMix(this.snapshot.layers, this.snapshot.compositeMode, activeLayerId) }; this.publish() } }
  setSynchronized(synchronized: boolean): void { this.snapshot = { ...this.snapshot, synchronized }; if (synchronized) this.alignAll(); this.publish(); this.runSyncClock() }
  setLoop(loop: boolean): void { this.runtimes.forEach((runtime) => { if (runtime.kind === 'video') runtime.element.loop = loop }); this.snapshot = { ...this.snapshot, loop }; this.publish() }
  setAutoPreview(autoPreview: boolean): void { this.snapshot = { ...this.snapshot, autoPreview }; this.publish() }
  setSetEnabled(setEnabled: boolean): void { this.snapshot = { ...this.snapshot, setEnabled: setEnabled && this.getOutputLayers().length > 0 }; this.publish() }
  setSetOpacity(setOpacity: number): void { this.snapshot = { ...this.snapshot, setOpacity: Math.max(0, Math.min(1, setOpacity)) }; this.publish() }
  setProcesses(processes: Partial<VideoProcessSettings>): void { this.snapshot = { ...this.snapshot, processes: { ...this.snapshot.processes, ...processes } }; this.publish() }
  setPlantScreens(patch: Partial<PlantScreenSettings>): void {
    this.snapshot = { ...this.snapshot, plantScreens: { ...this.snapshot.plantScreens, ...patch, count: patch.count === undefined ? this.snapshot.plantScreens.count : Math.max(1, Math.min(8, Math.round(patch.count))), reactivity: patch.reactivity === undefined ? this.snapshot.plantScreens.reactivity : Math.max(0, Math.min(2, patch.reactivity)) } }
    this.publish()
  }

  moveLayer(id: string, direction: 'up' | 'down'): void {
    const index = this.snapshot.layers.findIndex((layer) => layer.id === id)
    const target = direction === 'up' ? index + 1 : index - 1
    if (index < 0 || target < 0 || target >= this.snapshot.layers.length) return
    const layers = [...this.snapshot.layers]
    ;[layers[index], layers[target]] = [layers[target], layers[index]]
    this.snapshot = { ...this.snapshot, layers }
    this.publish()
  }

  soloActiveInMix(): void {
    if (!this.snapshot.activeLayerId) return
    this.snapshot = { ...this.snapshot, compositeMode: 'single', layers: this.snapshot.layers.map((layer) => ({ ...layer, mixEnabled: layer.id === this.snapshot.activeLayerId })) }
    this.publish()
  }
  setLayerInMix(id: string, mixEnabled: boolean): void {
    if (!this.runtimes.has(id)) return
    const activeLayerId = mixEnabled && this.snapshot.compositeMode === 'single' ? id : this.snapshot.activeLayerId
    const layers = this.snapshot.layers.map((layer) => layer.id === id ? { ...layer, mixEnabled } : layer)
    this.snapshot = { ...this.snapshot, activeLayerId, layers, setEnabled: this.snapshot.setEnabled && this.hasMix(layers, this.snapshot.compositeMode, activeLayerId) }
    this.publish()
  }
  addAllToMix(): void { this.snapshot = { ...this.snapshot, compositeMode: 'merged', layers: this.snapshot.layers.map((layer) => ({ ...layer, mixEnabled: true })) }; this.publish() }
  clearMix(): void { this.snapshot = { ...this.snapshot, layers: this.snapshot.layers.map((layer) => ({ ...layer, mixEnabled: false })), setEnabled: false }; this.publish() }

  updateLayer(id: string, patch: Partial<Pick<VideoLayerState, 'mixEnabled' | 'opacity' | 'reactivity' | 'playbackRate' | 'blendMode'>>): void {
    const previous = this.snapshot.layers.find((layer) => layer.id === id)
    if (!previous) return
    const next = {
      ...patch,
      opacity: patch.opacity === undefined ? previous.opacity : Math.max(0, Math.min(1, patch.opacity)),
      reactivity: patch.reactivity === undefined ? previous.reactivity : Math.max(0, Math.min(2, patch.reactivity)),
      playbackRate: patch.playbackRate === undefined ? previous.playbackRate : Math.max(0.25, Math.min(2, patch.playbackRate)),
    }
    const runtime = this.runtimes.get(id)
    if (runtime?.kind === 'video' && patch.playbackRate !== undefined) runtime.element.playbackRate = next.playbackRate
    this.patchLayer(id, next)
  }

  private createLayer(file: File, index: number): VideoLayerState {
    const id = `${crypto.randomUUID()}:${file.name}`
    const url = URL.createObjectURL(file)
    if (isGifFile(file)) {
      const element = new Image()
      element.decoding = 'async'
      element.addEventListener('load', () => this.patchLayer(id, { playing: this.desiredPlaying.has(id) }))
      element.addEventListener('error', () => this.setError(`${file.name} cannot be decoded as GIF`))
      this.runtimes.set(id, { kind: 'gif', element, url })
      element.src = url
      return { id, name: file.name.replace(/\.[^.]+$/, ''), src: url, mediaKind: 'gif', duration: 0, playing: this.snapshot.autoPreview, mixEnabled: false, opacity: index ? 0.58 : 0.82, reactivity: 0.55, playbackRate: 1, blendMode: index ? 'screen' : 'normal' }
    }
    const element = document.createElement('video')
    element.src = url
    element.preload = 'auto'
    element.autoplay = this.snapshot.autoPreview
    element.muted = true
    element.defaultMuted = true
    element.volume = 0
    element.playsInline = true
    element.loop = this.snapshot.loop
    element.setAttribute('muted', '')
    element.setAttribute('playsinline', '')
    element.setAttribute('webkit-playsinline', '')
    element.addEventListener('loadedmetadata', () => this.patchLayer(id, { duration: Number.isFinite(element.duration) ? element.duration : 0 }))
    element.addEventListener('play', () => {
      if (this.desiredPlaying.has(id)) this.patchLayer(id, { playing: true })
      else element.pause()
    })
    element.addEventListener('pause', () => this.patchLayer(id, { playing: false }))
    element.addEventListener('ended', () => { this.desiredPlaying.delete(id); this.patchLayer(id, { playing: false }); this.runSyncClock() })
    element.addEventListener('error', () => this.setError(`${file.name} cannot be decoded by this browser`))
    this.runtimes.set(id, { kind: 'video', element, url })
    element.load()
    return { id, name: file.name.replace(/\.[^.]+$/, ''), src: url, mediaKind: 'video', duration: 0, playing: false, mixEnabled: false, opacity: index ? 0.58 : 0.82, reactivity: 0.55, playbackRate: 1, blendMode: index ? 'screen' : 'normal' }
  }

  private patchLayer(id: string, patch: Partial<VideoLayerState>): void {
    let changed = false
    const layers = this.snapshot.layers.map((layer) => {
      if (layer.id !== id) return layer
      changed = true
      return { ...layer, ...patch }
    })
    if (changed) { this.snapshot = { ...this.snapshot, layers }; this.publish() }
  }

  private getOutputLayers(): VideoLayerState[] {
    return this.snapshot.layers.filter((layer) => layer.mixEnabled && (this.snapshot.compositeMode === 'merged' || layer.id === this.snapshot.activeLayerId))
  }

  private hasMix(layers: VideoLayerState[], compositeMode: VideoCompositeMode, activeLayerId?: string): boolean {
    return layers.some((layer) => layer.mixEnabled && (compositeMode === 'merged' || layer.id === activeLayerId))
  }

  private alignElement(element: HTMLVideoElement, id: string) {
    const leader = this.getLeader(id)
    if (!leader || !Number.isFinite(element.duration) || element.duration <= 0) return
    const target = leader.currentTime % element.duration
    if (Math.abs(element.currentTime - target) > 0.06) element.currentTime = target
  }

  private alignAll() { this.snapshot.layers.forEach((layer) => { const runtime = this.runtimes.get(layer.id); if (runtime?.kind === 'video') this.alignElement(runtime.element, layer.id) }) }
  private getLeader(excludeId?: string) { const layer = this.snapshot.layers.find((entry) => entry.id !== excludeId && entry.playing && entry.mediaKind === 'video'); const runtime = layer ? this.runtimes.get(layer.id) : undefined; return runtime?.kind === 'video' ? runtime.element : undefined }

  private runSyncClock() {
    this.stopSyncClock()
    if (!this.snapshot.synchronized || this.snapshot.layers.filter((layer) => layer.playing && layer.mediaKind === 'video').length < 2) return
    this.syncTimer = window.setTimeout(() => { this.alignAll(); this.runSyncClock() }, SYNC_INTERVAL_MS)
  }
  private stopSyncClock() { if (this.syncTimer) window.clearTimeout(this.syncTimer); this.syncTimer = undefined }
  private waitUntilPlayable(element: HTMLVideoElement) {
    if (element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return Promise.resolve()
    return new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => finish(new Error('Video took too long to become playable')), 8000)
      const finish = (error?: Error) => {
        window.clearTimeout(timeout)
        element.removeEventListener('loadeddata', ready)
        element.removeEventListener('canplay', ready)
        element.removeEventListener('error', failed)
        if (error) reject(error); else resolve()
      }
      const ready = () => finish()
      const failed = () => finish(new Error('This video codec is not supported by the browser'))
      element.addEventListener('loadeddata', ready, { once: true })
      element.addEventListener('canplay', ready, { once: true })
      element.addEventListener('error', failed, { once: true })
      if (element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) finish()
    })
  }
  private releaseRuntime(runtime: VideoRuntime) {
    if (runtime.kind === 'video') { runtime.element.pause(); runtime.element.removeAttribute('src'); runtime.element.load() }
    else runtime.element.removeAttribute('src')
    URL.revokeObjectURL(runtime.url)
  }
  private setError(error: string) { this.snapshot = { ...this.snapshot, error }; this.publish() }
  private publish() { this.listeners.forEach((listener) => listener()) }
}

export const videoLayerEngine = new VideoLayerEngine()
export { isVideoFile }
