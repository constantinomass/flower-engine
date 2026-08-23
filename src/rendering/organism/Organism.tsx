import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { GrowthNode, PlantMind } from '../../types/plant'
import type { AudioPlantController } from '../../app/AudioPlantController'
import { createOrganismMaterial } from '../materials/organismShader'
import type { VisualSettings } from '../../types/visual'

const segmentTransform = (from: THREE.Vector3, to: THREE.Vector3) => {
  const direction = new THREE.Vector3().subVectors(to, from)
  const midpoint = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5)
  const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize())
  return { midpoint, quaternion, length: direction.length() }
}

function Organ({ node, parent, material }: { node: GrowthNode; parent: GrowthNode; material: THREE.Material }) {
  const from = new THREE.Vector3(...parent.position)
  const to = new THREE.Vector3(...node.position)
  const transform = segmentTransform(from, to)
  if (node.organType === 'leaf') return (
    <mesh castShadow position={node.position} rotation={[0.3, Math.atan2(node.direction[0], node.direction[2]), 0]} scale={[1.45, 0.24, 0.72]} material={material}>
      <sphereGeometry args={[0.13, 14, 8]} />
    </mesh>
  )
  if (node.organType === 'flower') return <group position={node.position}>
    {Array.from({ length: 7 }, (_, index) => <mesh castShadow key={index} rotation={[Math.PI / 2, 0, index * Math.PI * 2 / 7]} position={[Math.cos(index * Math.PI * 2 / 7) * .11, Math.sin(index * 1.7) * .025, Math.sin(index * Math.PI * 2 / 7) * .11]} scale={[1.45,.42,.7]} material={material}><sphereGeometry args={[.095, 12, 7]} /></mesh>)}
    <mesh castShadow material={material}><icosahedronGeometry args={[.085, 2]} /></mesh>
  </group>
  if (node.organType === 'mutation') return <mesh castShadow position={node.position} material={material}><icosahedronGeometry args={[0.13, 2]} /></mesh>
  return (
    <mesh castShadow position={transform.midpoint} quaternion={transform.quaternion} material={material}>
      <cylinderGeometry args={[node.radius * 0.7, node.radius, transform.length, 12, 6]} />
    </mesh>
  )
}

export function Organism({ plant, controller, displayScale = 1, visualSettings }: { plant: PlantMind; controller: AudioPlantController; displayScale?: number; visualSettings: VisualSettings }) {
  const group = useRef<THREE.Group>(null)
  const materials = useMemo(() => ({
    core: createOrganismMaterial(plant.phenotype.hue + 8, 'core'),
    root: createOrganismMaterial(plant.phenotype.hue - 24, 'root'),
    branch: createOrganismMaterial(plant.phenotype.hue, 'branch'),
    leaf: createOrganismMaterial(plant.phenotype.hue + 18, 'leaf'),
    bloom: createOrganismMaterial(plant.phenotype.hue + 52, 'bloom'),
  }), [plant.phenotype.hue])
  const nodes = plant.phenotype.nodes
  const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes, plant.phenotype.revision])

  useFrame(({ clock }, delta) => {
    const reactive = controller.getReactive()
    if (group.current) {
      const movement = visualSettings.motion
      const reaction = visualSettings.reactivity
      const sway = Math.sin(clock.elapsedTime * (0.34 + reactive.movementRate * movement)) * (0.025 + reactive.displacement * 0.065) * movement
      group.current.rotation.z += ((sway + reactive.pulse * 0.052 * reaction) - group.current.rotation.z) * Math.min(1, delta * 3.2)
      group.current.rotation.x = Math.sin(clock.elapsedTime * 0.21 + reactive.turbulence) * 0.025 * movement
      group.current.rotation.y = Math.sin(clock.elapsedTime * (0.1 + reactive.movementRate * 0.1)) * (0.1 + reactive.turbulence * 0.11) * movement
      const baseScale = 1.72 * displayScale
      const scale = baseScale * (1 + reactive.pulse * 0.095 * reaction)
      group.current.scale.set(scale, baseScale * (1 + reactive.displacement * 0.11 * reaction), scale)
    }
    const pitchHues = [0, 210, 60, 270, 120, 330, 180, 30, 240, 90, 300, 150]
    const audioFrame = controller.getAudioFrame()
    const harmonicColor = new THREE.Color().setHSL((pitchHues[audioFrame?.dominantPitchClass ?? 0] ?? 0) / 360, 0.62, 0.61)
    for (const mat of Object.values(materials)) {
      mat.uniforms.uTime.value = clock.elapsedTime
      mat.uniforms.uEnergy.value = Math.min(2, reactive.luminosity * visualSettings.glow)
      mat.uniforms.uPulse.value = Math.min(2, reactive.pulse * visualSettings.reactivity)
      mat.uniforms.uHydration.value = plant.metabolism.hydration
      mat.uniforms.uNovelty.value = plant.metabolism.novelty
      mat.uniforms.uHarmonyColor.value.lerp(harmonicColor, 0.08 * (audioFrame?.tonalConfidence ?? 0.1))
    }
  })

  return (
    <group ref={group} position={[0.12, -1.04, 0]} scale={1.72 * displayScale}>
      <mesh castShadow position={[0, -0.1, 0]} material={materials.core}><sphereGeometry args={[0.21, 24, 16]} /></mesh>
      <mesh position={[0, -0.1, 0]} scale={0.62} material={materials.bloom}><icosahedronGeometry args={[0.2, 2]} /></mesh>
      {nodes.map((node) => {
        const parent = node.parentId ? byId.get(node.parentId) : undefined
        const material = node.organType === 'root' ? materials.root : node.organType === 'leaf' ? materials.leaf : node.organType === 'flower' || node.organType === 'mutation' ? materials.bloom : materials.branch
        return parent ? <Organ key={node.id} node={node} parent={parent} material={material} /> : null
      })}
    </group>
  )
}
