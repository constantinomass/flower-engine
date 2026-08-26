import { useEffect, useRef } from 'react'
import { videoLayerEngine } from '../../video/VideoLayerEngine'
import { videoMixBus } from '../../video/VideoMixBus'
import { videoOutputRouter } from '../../video/VideoOutputRouter'

const SOURCE_PREVIEW_INTERVAL = 1000 / 24
const PROGRAM_PREVIEW_INTERVAL = 1000 / 20

function drawCover(context: CanvasRenderingContext2D, source: CanvasImageSource, sourceWidth: number, sourceHeight: number, width: number, height: number) {
  if (!sourceWidth || !sourceHeight) return
  const scale = Math.max(width / sourceWidth, height / sourceHeight)
  const drawWidth = sourceWidth * scale
  const drawHeight = sourceHeight * scale
  context.drawImage(source, (width - drawWidth) * 0.5, (height - drawHeight) * 0.5, drawWidth, drawHeight)
}

export function SourceVideoPreview({ layerId, className = '' }: { layerId: string; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let timer = 0
    let active = true
    const draw = () => {
      const target = canvas.current
      const media = videoLayerEngine.getMediaElement(layerId)
      const layer = videoLayerEngine.getSnapshot().layers.find((entry) => entry.id === layerId)
      const ready = media instanceof HTMLVideoElement ? media.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA : Boolean(media?.complete && media.naturalWidth)
      if (target && media && ready && (layer?.mediaKind !== 'gif' || layer.playing)) {
        const context = target.getContext('2d', { alpha: false })
        const width = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth
        const height = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight
        if (context) { context.fillStyle = '#020303'; context.fillRect(0, 0, target.width, target.height); drawCover(context, media, width, height, target.width, target.height) }
      }
      if (active) timer = window.setTimeout(draw, SOURCE_PREVIEW_INTERVAL)
    }
    draw()
    return () => { active = false; window.clearTimeout(timer) }
  }, [layerId])
  return <canvas ref={canvas} className={className} width="240" height="135" />
}

export function LayerMediaBox({ layerId }: { layerId: string }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const target = host.current
    const media = videoLayerEngine.getMediaElement(layerId)
    if (!target || !media) return
    media.className = 'video-layer-native-media'
    media.setAttribute('aria-hidden', 'true')
    target.append(media)
    return () => { if (media.parentElement === target) target.removeChild(media) }
  }, [layerId])
  return <div ref={host} className="video-layer-media-box" />
}

export function VideoMixPreviewCanvas() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let timer = 0
    let active = true
    const draw = () => {
      const target = canvas.current
      videoMixBus.render(performance.now())
      const source = videoMixBus.getCanvas()
      if (target) {
        const context = target.getContext('2d', { alpha: false })
        if (context) { context.fillStyle = '#000'; context.fillRect(0, 0, target.width, target.height); context.drawImage(source, 0, 0, target.width, target.height) }
      }
      if (active) timer = window.setTimeout(draw, SOURCE_PREVIEW_INTERVAL)
    }
    draw()
    return () => { active = false; window.clearTimeout(timer) }
  }, [])
  return <canvas ref={canvas} width="320" height="180" />
}

export function ProgramPreviewCanvas() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let timer = 0
    let active = true
    const draw = () => {
      const target = canvas.current
      const source = videoOutputRouter.getCanvas()
      if (target && source) {
        const context = target.getContext('2d', { alpha: false })
        if (context) { context.fillStyle = '#000'; context.fillRect(0, 0, target.width, target.height); drawCover(context, source, source.width, source.height, target.width, target.height) }
      }
      if (active) timer = window.setTimeout(draw, PROGRAM_PREVIEW_INTERVAL)
    }
    draw()
    return () => { active = false; window.clearTimeout(timer) }
  }, [])
  return <canvas ref={canvas} width="480" height="270" />
}
