import { useEffect, useRef } from 'react'
import { controller } from '../../app/AudioPlantController'

export function ReactiveWave({ active }: { active: boolean }) {
  const path = useRef<SVGPathElement>(null)

  useEffect(() => {
    let frame = 0
    let phase = 0
    const draw = () => {
      const reactive = controller.getReactive()
      phase += 0.025 + reactive.movementRate * 0.08
      const amplitude = active ? 2.5 + reactive.displacement * 9 + reactive.pulse * 5 : 1.1
      const turbulence = active ? reactive.turbulence * 2.5 : 0.15
      const points: string[] = []
      for (let x = 0; x <= 58; x += 2) {
        const envelope = Math.sin((x / 58) * Math.PI)
        const wave = Math.sin(x * 0.28 + phase) + Math.sin(x * 0.63 - phase * 1.7) * turbulence
        const y = 12 + wave * amplitude * envelope * 0.52
        points.push(`${x === 0 ? 'M' : 'L'}${x},${y.toFixed(2)}`)
      }
      path.current?.setAttribute('d', points.join(' '))
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [active])

  return (
    <div className={active ? 'reactive-wave live' : 'reactive-wave'} aria-label={active ? 'Live audio response' : 'Dormant audio response'}>
      <svg viewBox="0 0 58 24" role="img"><path ref={path} /></svg>
      <span>{active ? 'LIVE' : 'QUIET'}</span>
    </div>
  )
}
