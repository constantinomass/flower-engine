import { useEffect, useRef } from 'react'
import { videoLayerEngine } from '../../video/VideoLayerEngine'
import { videoOutputRouter } from '../../video/VideoOutputRouter'

const PREVIEW_INTERVAL = 1000 / 10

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
      const video = videoLayerEngine.getElement(layerId)
      if (target && video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        const context = target.getContext('2d', { alpha: false })
        if (context) { context.fillStyle = '#020303'; context.fillRect(0, 0, target.width, target.height); drawCover(context, video, video.videoWidth, video.videoHeight, target.width, target.height) }
      }
      if (active) timer = window.setTimeout(draw, PREVIEW_INTERVAL)
    }
    draw()
    return () => { active = false; window.clearTimeout(timer) }
  }, [layerId])
  return <canvas ref={canvas} className={className} width="240" height="135" />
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
      if (active) timer = window.setTimeout(draw, PREVIEW_INTERVAL)
    }
    draw()
    return () => { active = false; window.clearTimeout(timer) }
  }, [])
  return <canvas ref={canvas} width="480" height="270" />
}
