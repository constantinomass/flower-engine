import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { AudioPlantController } from '../../app/AudioPlantController'

export function SporeField({ controller, intensity = 1 }: { controller: AudioPlantController; intensity?: number }) {
  const points = useRef<THREE.Points>(null)
  const positions = useMemo(() => {
    const data = new Float32Array(144 * 3)
    for (let i = 0; i < 144; i += 1) {
      const angle = i * 2.39996
      const radius = 0.7 + ((i * 37) % 100) / 52
      data[i * 3] = Math.cos(angle) * radius
      data[i * 3 + 1] = ((i * 61) % 230) / 58 - 1.7
      data[i * 3 + 2] = Math.sin(angle) * radius
    }
    return data
  }, [])
  useFrame(({ clock }) => {
    if (!points.current) return
    if (intensity <= 0.01) { points.current.visible = false; return }
    points.current.visible = true
    const reactive = controller.getReactive()
    points.current.rotation.y = clock.elapsedTime * (0.015 + reactive.turbulence * 0.06)
    const material = points.current.material as THREE.PointsMaterial
    material.opacity = Math.min(0.8, (0.04 + reactive.particleExcitation * 0.48) * intensity)
    material.size = (0.008 + reactive.particleExcitation * 0.023) * (0.65 + intensity * 0.35)
  })
  return (
    <points ref={points}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
      <pointsMaterial color="#bdcba4" size={0.01} transparent opacity={0.08} depthWrite={false} />
    </points>
  )
}
