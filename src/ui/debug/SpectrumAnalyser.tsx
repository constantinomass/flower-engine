import { useEffect, useRef } from 'react'
import { controller } from '../../app/AudioPlantController'

export function SpectrumAnalyser({ minimized }: { minimized: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let animation = 0
    let smoothed = Array(48).fill(0)
    const draw = () => {
      const element = canvas.current
      if (!element) return
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      const width = Math.max(1, element.clientWidth)
      const height = Math.max(1, element.clientHeight)
      if (element.width !== width * ratio || element.height !== height * ratio) {
        element.width = width * ratio
        element.height = height * ratio
      }
      const context = element.getContext('2d')
      if (!context) return
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.clearRect(0, 0, width, height)
      const spectrum = controller.getAudioFrame()?.spectrum ?? Array(48).fill(0)
      smoothed = smoothed.map((value, index) => value + ((spectrum[index] ?? 0) - value) * ((spectrum[index] ?? 0) > value ? 0.42 : 0.09))

      const gradient = context.createLinearGradient(0, height, width, 0)
      gradient.addColorStop(0, 'rgba(190, 255, 87, .96)')
      gradient.addColorStop(.48, 'rgba(151, 231, 108, .94)')
      gradient.addColorStop(.76, 'rgba(194, 160, 255, .96)')
      gradient.addColorStop(1, 'rgba(229, 196, 255, .98)')
      context.strokeStyle = gradient
      context.fillStyle = gradient
      context.lineWidth = 1.25
      context.beginPath()
      context.moveTo(0, height)
      smoothed.forEach((value, index) => {
        const x = (index / (smoothed.length - 1)) * width
        const shaped = Math.pow(Math.min(1, value * 1.75), 0.72)
        const y = height - 3 - shaped * (height - 8)
        if (index === 0) context.lineTo(x, y)
        else {
          const previousX = ((index - 1) / (smoothed.length - 1)) * width
          const previousValue = Math.pow(Math.min(1, smoothed[index - 1] * 1.75), 0.72)
          const previousY = height - 3 - previousValue * (height - 8)
          context.bezierCurveTo((previousX + x) / 2, previousY, (previousX + x) / 2, y, x, y)
        }
      })
      context.lineTo(width, height)
      context.closePath()
      context.globalAlpha = 0.16
      context.fill()
      context.globalAlpha = 1
      context.stroke()

      context.strokeStyle = 'rgba(220,228,212,.1)'
      context.lineWidth = 0.5
      for (let x = 0; x <= width; x += width / 12) {
        context.beginPath(); context.moveTo(x, 0); context.lineTo(x, height); context.stroke()
      }
      animation = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(animation)
  }, [minimized])

  return <canvas className="spectrum-analyser" ref={canvas} aria-label="Live audio frequency spectrum" />
}
