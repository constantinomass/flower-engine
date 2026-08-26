import { useEffect, useRef } from 'react'
import { droneSource, type DroneChannel } from '../../audio/sources/DroneSource'

export function DroneWaveform({ channel }: { channel: DroneChannel }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const playhead = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = canvas.current
    if (!element) return
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    const width = Math.max(1, element.clientWidth)
    const height = Math.max(1, element.clientHeight)
    element.width = width * ratio
    element.height = height * ratio
    const context = element.getContext('2d')
    if (!context) return
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    context.clearRect(0, 0, width, height)
    context.strokeStyle = 'rgba(193, 239, 113, .76)'
    context.fillStyle = 'rgba(184, 138, 213, .12)'
    context.lineWidth = 1
    context.beginPath()
    context.moveTo(0, height / 2)
    if (!channel.waveform.length) {
      context.lineTo(width, height / 2)
    } else channel.waveform.forEach((peak, index) => {
      const x = index / Math.max(1, channel.waveform.length - 1) * width
      const amplitude = Math.pow(peak, 0.72) * (height * 0.43)
      context.lineTo(x, height / 2 - amplitude)
    })
    for (let index = channel.waveform.length - 1; index >= 0; index -= 1) {
      const peak = channel.waveform[index]
      const x = index / Math.max(1, channel.waveform.length - 1) * width
      context.lineTo(x, height / 2 + Math.pow(peak, 0.72) * (height * 0.43))
    }
    context.closePath(); context.fill(); context.stroke()
  }, [channel.waveform])

  useEffect(() => {
    let frame = 0
    const move = () => {
      if (playhead.current) {
        const position = channel.playing ? droneSource.getPosition(channel.id) : 0
        playhead.current.style.left = `${position * 100}%`
        playhead.current.style.opacity = channel.playing ? '1' : '.28'
      }
      frame = requestAnimationFrame(move)
    }
    move()
    return () => cancelAnimationFrame(frame)
  }, [channel.id, channel.playing])

  return <div className="drone-waveform"><canvas ref={canvas} /><div ref={playhead} className="drone-playhead"><i /></div></div>
}
