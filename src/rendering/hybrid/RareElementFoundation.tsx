import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { AudioPlantController } from '../../app/AudioPlantController'
import { rareElementGems, type GemDatum } from '../../data/gems'
import type { LabAppearanceSettings } from '../../types/lab'
import { mulberry32 } from '../../utils/random'

export function RareElementFoundation({ controller, appearance, maturity }: { controller: AudioPlantController; appearance: LabAppearanceSettings; maturity: number }) {
  const group = useRef<THREE.Group>(null)
  const crystals = useMemo(() => {
    const random = mulberry32(0x6a09e667)
    const count = Math.max(5, Math.min(14, Math.round(appearance.rootCount)))
    return Array.from({ length: count }, (_, index) => {
      const gem = rareElementGems[index % rareElementGems.length]
      const angle = index * 2.399963
      const radius = (0.2 + random() * 0.38) * appearance.rootSpread
      return { gem, position: [Math.cos(angle) * radius, -1.18 + random() * 0.12, Math.sin(angle) * radius] as [number, number, number], rotation: [(random() - 0.5) * 0.3, angle, (random() - 0.5) * 0.26] as [number, number, number], scale: (0.18 + random() * 0.22 + maturity * 0.04) * appearance.rootThickness }
    })
  }, [appearance.rootCount, appearance.rootSpread, appearance.rootThickness, maturity])

  useFrame(({ clock }) => {
    if (!group.current) return
    const reactive = controller.getReactive()
    const audio = controller.getAudioFrame()
    group.current.rotation.y = Math.sin(clock.elapsedTime * 0.08) * 0.025 + (audio?.bass ?? 0) * 0.018
    const pulse = 1 + reactive.pulse * 0.025
    group.current.scale.set(pulse, 1 + reactive.luminosity * 0.018, pulse)
  })

  return <group ref={group}>
    <mesh position={[0, -1.27, 0]} scale={[0.78 + maturity * 0.12, 0.16, 0.78 + maturity * 0.12]} receiveShadow>
      <dodecahedronGeometry args={[1, 1]} />
      <meshPhysicalMaterial color="#171822" emissive="#26233a" emissiveIntensity={0.18} roughness={0.32} metalness={0.38} clearcoat={0.72} />
    </mesh>
    {crystals.map((crystal, index) => <GemCrystal key={`${crystal.gem.id}-${index}`} {...crystal} />)}
  </group>
}

function GemCrystal({ gem, position, rotation, scale }: { gem: GemDatum; position: [number, number, number]; rotation: [number, number, number]; scale: number }) {
  const hardness = (gem.mohs[0] + gem.mohs[1]) / 2
  const ior = (gem.refractiveIndex[0] + gem.refractiveIndex[1]) / 2
  const material = () => <meshPhysicalMaterial color={gem.colour} emissive={gem.colour} emissiveIntensity={0.12} roughness={THREE.MathUtils.mapLinear(hardness, 6, 9, 0.3, 0.1)} metalness={0.08} transmission={0.34} thickness={0.7 + gem.specificGravity * 0.08} ior={ior} clearcoat={0.9} iridescence={0.22} />
  if (gem.habit === 'ditrigonal-bipyramidal') return <group position={position} rotation={rotation} scale={scale}>
    <mesh castShadow position={[0, 0.48, 0]}>{/* six-sided upper pyramid */}<coneGeometry args={[0.62, 0.96, 6]} />{material()}</mesh>
    <mesh castShadow position={[0, -0.48, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[0.62, 0.96, 6]} />{material()}</mesh>
  </group>
  return <mesh castShadow position={position} rotation={rotation} scale={[scale * (gem.crystalSystem === 'hexagonal' ? 0.72 : 0.82), scale * (1.8 + hardness * 0.08), scale * 0.72]}>
    {gem.crystalSystem === 'hexagonal' ? <cylinderGeometry args={[0.52, 0.64, 1, 6]} /> : <boxGeometry args={[0.88, 1, 0.68]} />}{material()}
  </mesh>
}
