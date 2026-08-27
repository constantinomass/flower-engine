import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { AudioPlantController } from '../../app/AudioPlantController'
import type { MusicClassification } from '../../types/audio'

const categoryHue: Record<MusicClassification['category'], number> = {
  ambient: 0.55,
  'rhythmic-electronic': 0.25,
  'organic-acoustic': 0.32,
  'noise-industrial': 0.82,
  'melodic-tonal': 0.12,
  hybrid: 0.72,
}

function earthLineGeometry() {
  const positions: number[] = []
  const radius = 0.36
  const lineCount = 32
  const segments = 64
  const point = (latitude: number, longitude: number) => [
    radius * Math.cos(latitude) * Math.cos(longitude),
    radius * Math.sin(latitude),
    radius * Math.cos(latitude) * Math.sin(longitude),
  ]
  for (let line = 0; line < lineCount; line += 1) {
    const longitude = line / lineCount * Math.PI * 2
    for (let segment = 0; segment < segments; segment += 1) {
      const latitudeA = -Math.PI / 2 + segment / segments * Math.PI
      const latitudeB = -Math.PI / 2 + (segment + 1) / segments * Math.PI
      positions.push(...point(latitudeA, longitude), ...point(latitudeB, longitude))
    }
  }
  for (let line = 0; line < lineCount; line += 1) {
    const latitude = -Math.PI / 2 + (line + 1) / (lineCount + 1) * Math.PI
    for (let segment = 0; segment < segments; segment += 1) {
      const longitudeA = segment / segments * Math.PI * 2
      const longitudeB = (segment + 1) / segments * Math.PI * 2
      positions.push(...point(latitude, longitudeA), ...point(latitude, longitudeB))
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  return geometry
}

export function AestheticEarthCore({ controller }: { controller: AudioPlantController }) {
  const globe = useRef<THREE.Group>(null)
  const core = useRef<THREE.Mesh>(null)
  const lines = useRef<THREE.LineBasicMaterial>(null)
  const coreMaterial = useRef<THREE.MeshPhysicalMaterial>(null)
  const light = useRef<THREE.PointLight>(null)
  const geometry = useMemo(earthLineGeometry, [])
  const targetColour = useMemo(() => new THREE.Color(), [])
  useEffect(() => () => geometry.dispose(), [geometry])

  useFrame((_, delta) => {
    const reactive = controller.getReactive()
    const audio = controller.getAudioFrame()
    const classification = controller.getSnapshot().classification
    const harmonic = (audio?.dominantPitchClass ?? 0) / 12
    const hue = ((classification ? categoryHue[classification.category] : 0.3) * 0.72 + harmonic * 0.28) % 1
    targetColour.setHSL(hue, 0.72, 0.68)
    if (globe.current) globe.current.rotation.y += Math.min(delta, 0.05) * (0.055 + reactive.movementRate * 0.18)
    if (lines.current) {
      lines.current.color.lerp(targetColour, 0.045)
      lines.current.opacity = Math.min(0.95, 0.3 + reactive.luminosity * 0.52 + reactive.pulse * 0.14)
    }
    if (core.current) {
      const scale = 1 + reactive.pulse * 0.4 + reactive.displacement * 0.18
      core.current.scale.setScalar(scale)
    }
    if (coreMaterial.current) {
      coreMaterial.current.color.lerp(targetColour, 0.035)
      coreMaterial.current.emissive.copy(targetColour)
      coreMaterial.current.emissiveIntensity = 1.2 + reactive.luminosity * 3.2
    }
    if (light.current) {
      light.current.color.lerp(targetColour, 0.04)
      light.current.intensity = 0.65 + reactive.luminosity * 2.6 + reactive.pulse * 1.2
    }
  })

  return <group ref={globe} rotation={[0, 0, -THREE.MathUtils.degToRad(23.4)]}>
    <lineSegments geometry={geometry}>
      <lineBasicMaterial ref={lines} color="#cfff88" transparent opacity={0.45} blending={THREE.AdditiveBlending} depthWrite={false} />
    </lineSegments>
    <mesh ref={core}>
      <sphereGeometry args={[0.16, 24, 16]} />
      <meshPhysicalMaterial ref={coreMaterial} color="#c6f08e" emissive="#91d45d" emissiveIntensity={1.4} roughness={0.12} transmission={0.18} thickness={0.8} clearcoat={1} />
    </mesh>
    <pointLight ref={light} color="#cfff88" intensity={1} distance={2.8} decay={2} />
  </group>
}
