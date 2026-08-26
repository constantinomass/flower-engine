import { useEffect, useRef } from 'react'
import { controller } from '../../app/AudioPlantController'

export function PlantSynthOutputVisualizer({ active }: { active: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let frame = 0
    let phase = 0
    let smooth = new Array<number>(56).fill(0)
    const draw = () => {
      const element = canvas.current
      if (!element) return
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      const width = Math.max(1, element.clientWidth)
      const height = Math.max(1, element.clientHeight)
      if (element.width !== width * ratio || element.height !== height * ratio) { element.width = width * ratio; element.height = height * ratio }
      const context = element.getContext('2d')
      if (!context) return
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.clearRect(0, 0, width, height)
      const audio = active ? controller.getAudioFrame() : undefined
      const spectrum = audio?.spectrum ?? smooth
      const energy = audio?.semantic.overallEnergy ?? 0
      const flux = audio?.semantic.spectralFlux ?? 0
      smooth = smooth.map((value, index) => value + ((spectrum[index] ?? 0) - value) * ((spectrum[index] ?? 0) > value ? .34 : .075))
      phase += .008 + energy * .026
      const gradient = context.createLinearGradient(0, 0, width, 0)
      gradient.addColorStop(0, 'rgba(188,246,96,.92)'); gradient.addColorStop(.55, 'rgba(154,222,116,.9)'); gradient.addColorStop(1, 'rgba(211,163,242,.95)')
      context.strokeStyle = gradient
      context.lineWidth = 1 + flux * 1.8
      for (let layer = 0; layer < 3; layer += 1) {
        context.globalAlpha = .92 - layer * .23
        context.beginPath()
        smooth.forEach((value, index) => {
          const x = index / Math.max(1, smooth.length - 1) * width
          const shaped = Math.pow(Math.min(1, value * 1.65), .72)
          const wave = Math.sin(index * .34 + phase * (1 + layer * .23)) * (3 + energy * 8)
          const y = height * (.56 + (layer - 1) * .13) - shaped * height * .38 + wave
          if (!index) context.moveTo(x, y); else context.lineTo(x, y)
        })
        context.stroke()
      }
      context.globalAlpha = 1
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [active])

  return <section className="plant-synth-output"><header><span>TOTAL OUTPUT · GENERATIVE ANALYSER</span><i className={active ? 'live' : ''} /></header><canvas ref={canvas} aria-label="Plant Synth total output visualizer" /></section>
}
