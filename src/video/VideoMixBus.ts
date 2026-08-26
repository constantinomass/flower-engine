import type { VideoBlendMode, VideoLayerState } from '../types/video'
import { videoLayerEngine } from './VideoLayerEngine'

const MIX_WIDTH = 960
const MIX_HEIGHT = 540
const MIX_INTERVAL_MS = 1000 / 30

const blendOperation = (mode: VideoBlendMode): GlobalCompositeOperation => {
  if (mode === 'add') return 'lighter'
  if (mode === 'subtract') return 'difference'
  return mode === 'normal' ? 'source-over' : mode
}

const mediaReady = (media: HTMLVideoElement | HTMLImageElement) => media instanceof HTMLVideoElement
  ? media.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && media.videoWidth > 0
  : media.complete && media.naturalWidth > 0

function drawCover(context: CanvasRenderingContext2D, media: HTMLVideoElement | HTMLImageElement) {
  const sourceWidth = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth
  const sourceHeight = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight
  if (!sourceWidth || !sourceHeight) return
  const scale = Math.max(MIX_WIDTH / sourceWidth, MIX_HEIGHT / sourceHeight)
  const width = sourceWidth * scale
  const height = sourceHeight * scale
  context.drawImage(media, (MIX_WIDTH - width) * 0.5, (MIX_HEIGHT - height) * 0.5, width, height)
}

class VideoMixBus {
  private canvas?: HTMLCanvasElement
  private context?: CanvasRenderingContext2D
  private dirty = true
  private lastFrameAt = -Infinity
  private revision = 0

  constructor() { videoLayerEngine.subscribe(() => { this.dirty = true }) }

  getCanvas(): HTMLCanvasElement {
    if (!this.canvas) {
      this.canvas = document.createElement('canvas')
      this.canvas.width = MIX_WIDTH
      this.canvas.height = MIX_HEIGHT
      this.context = this.canvas.getContext('2d', { alpha: true, desynchronized: true }) ?? undefined
    }
    return this.canvas
  }

  getRevision(): number { return this.revision }

  getRoutedLayers(): VideoLayerState[] {
    const snapshot = videoLayerEngine.getSnapshot()
    return snapshot.layers.filter((layer) => layer.visible && layer.outputEnabled && (snapshot.compositeMode === 'merged' || layer.id === snapshot.activeLayerId))
  }

  render(now = performance.now(), audioEnergy = 0): boolean {
    const canvas = this.getCanvas()
    const context = this.context
    if (!context || now - this.lastFrameAt < MIX_INTERVAL_MS) return false
    const layers = this.getRoutedLayers()
    const moving = layers.some((layer) => layer.playing)
    if (!this.dirty && !moving) return false

    context.clearRect(0, 0, canvas.width, canvas.height)
    for (const layer of layers) {
      const media = videoLayerEngine.getMediaElement(layer.id)
      if (!media || !mediaReady(media)) continue
      context.globalCompositeOperation = blendOperation(layer.blendMode)
      context.globalAlpha = Math.max(0, Math.min(1, layer.opacity * (1 + audioEnergy * layer.reactivity * 0.12)))
      drawCover(context, media)
    }
    context.globalAlpha = 1
    context.globalCompositeOperation = 'source-over'
    this.lastFrameAt = now
    this.dirty = false
    this.revision += 1
    return true
  }
}

export const videoMixBus = new VideoMixBus()
