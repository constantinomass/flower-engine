import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { AudioPlantController } from '../../app/AudioPlantController'
import type { VisualSettings } from '../../types/visual'

const PITCH_HUES = [118, 148, 82, 172, 105, 194, 132, 66, 160, 94, 182, 120]

function leafOutline(maturity: number, asymmetry: number) {
  const shape = new THREE.Shape()
  const simple = maturity < 0.34
  const splitDepth = Math.max(0, Math.min(1, (maturity - 0.28) / 0.58))
  const left: Array<[number, number]> = simple ? [
    [0, -0.66], [-0.27, -0.79], [-0.64, -0.62], [-0.82, -0.24], [-0.78, 0.2], [-0.54, 0.58], [-0.2, 0.87], [0, 1.04],
  ] : [
    [0, -0.66], [-0.28, -0.8], [-0.66, -0.65], [-0.84, -0.44],
    [-0.76 + splitDepth * 0.42, -0.31], [-0.9, -0.16],
    [-0.77 + splitDepth * 0.47, 0.0], [-0.86, 0.16],
    [-0.7 + splitDepth * 0.39, 0.3], [-0.72, 0.46],
    [-0.49 + splitDepth * 0.25, 0.57], [-0.43, 0.72], [-0.18, 0.9], [0, 1.05],
  ]
  const right = left.slice(0, -1).reverse().map(([x, y], index) => [-x * (1 + asymmetry * (index % 3 === 0 ? 1 : -0.4)), y + asymmetry * 0.035] as [number, number])
  const points = [...left, ...right]
  shape.moveTo(...points[0])
  for (let i = 1; i < points.length; i += 1) shape.lineTo(...points[i])
  shape.closePath()
  const holeCount = Math.max(0, Math.floor((maturity - 0.42) * 10))
  for (let i = 0; i < holeCount; i += 1) {
    const side = i % 2 === 0 ? -1 : 1
    const row = Math.floor(i / 2)
    const hole = new THREE.Path()
    const x = side * (0.2 + row * 0.055)
    const y = -0.18 + row * 0.22
    hole.absellipse(x, y, 0.052 + row * 0.01, 0.13 + row * 0.012, side * -0.12, Math.PI * 2 + side * -0.12, false, 0)
    shape.holes.push(hole)
  }
  return shape
}

function createLeafGeometry(maturity: number, width: number) {
  const geometry = new THREE.ExtrudeGeometry(leafOutline(maturity, (maturity * 13.7 % 1 - 0.5) * 0.08), {
    depth: 0.022, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.012, bevelThickness: 0.008, curveSegments: 12,
  })
  const positions = geometry.attributes.position
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i); const y = positions.getY(i); const z = positions.getZ(i)
    positions.setZ(i, z + x * x * 0.075 - Math.abs(x) * (0.025 + maturity * 0.018) + Math.sin((y + 0.7) * Math.PI * 0.65) * 0.025)
  }
  geometry.scale(width, width * 1.08, width)
  geometry.computeVertexNormals()
  return geometry
}

function Veins({ width, maturity }: { width: number; maturity: number }) {
  const veins = useMemo(() => Array.from({ length: 6 }, (_, index) => {
    const y = -0.42 + index * 0.22
    const reach = (0.62 - Math.abs(y) * 0.22) * width
    return [-1, 1].map((side) => new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, y * width * 1.08, 0.032),
      new THREE.Vector3(side * reach * 0.42, (y + 0.04) * width, 0.045),
      new THREE.Vector3(side * reach * (0.75 + maturity * 0.08), (y + 0.11) * width, 0.025),
    ]))
  }).flat(), [width, maturity])
  return <>
    <mesh position={[0, .1 * width, .038]} scale={[.018 * width, 1.72 * width, .012 * width]}><sphereGeometry args={[1, 7, 18]} /><meshStandardMaterial color="#7ea56b" roughness={.55} /></mesh>
    {veins.map((curve, index) => <mesh key={index}><tubeGeometry args={[curve, 7, .006 * width, 5, false]} /><meshStandardMaterial color="#789969" roughness={.62} /></mesh>)}
  </>
}

export function MassTeraLeaf({ index, position, rotation, width, maturity, controller, settings }: {
  index: number; position: [number, number, number]; rotation: [number, number, number]; width: number; maturity: number
  controller: AudioPlantController; settings: VisualSettings
}) {
  const hinge = useRef<THREE.Group>(null)
  const bladeMaterial = useRef<THREE.MeshPhysicalMaterial>(null)
  const geometry = useMemo(() => createLeafGeometry(maturity, width), [maturity, width])
  const base = useMemo(() => new THREE.Euler(...rotation), [rotation])
  useFrame(({ clock }, delta) => {
    const reactive = controller.getReactive(); const audio = controller.getAudioFrame()
    if (hinge.current) {
      const phase = clock.elapsedTime * (0.42 + reactive.movementRate * 0.75) + index * 1.37
      const pressure = reactive.displacement * 0.15 * settings.motion; const beat = reactive.pulse * 0.085 * settings.reactivity
      const targetX = base.x + Math.sin(phase) * (0.012 + pressure) + beat
      const targetZ = base.z + Math.sin(phase * 1.31 + index) * (0.01 + reactive.turbulence * .065) - beat * .35
      hinge.current.rotation.x += (targetX - hinge.current.rotation.x) * Math.min(1, delta * 4.5)
      hinge.current.rotation.z += (targetZ - hinge.current.rotation.z) * Math.min(1, delta * 5.5)
      hinge.current.rotation.y = base.y + Math.sin(phase * .27) * reactive.turbulence * .028
    }
    if (bladeMaterial.current) {
      const tone = new THREE.Color().setHSL((PITCH_HUES[audio?.dominantPitchClass ?? 0] ?? 120) / 360, .4, .34)
      const chlorophyll = new THREE.Color(maturity > .65 ? '#1d542f' : '#357647')
      bladeMaterial.current.color.lerpColors(chlorophyll, tone, Math.min(.18, (audio?.tonalConfidence ?? 0) * .2))
      bladeMaterial.current.emissive.copy(tone).multiplyScalar(reactive.luminosity * .025 * settings.glow)
      bladeMaterial.current.sheen = .15 + (audio?.high ?? 0) * .2
    }
  })
  return <group ref={hinge} position={position} rotation={rotation}>
    <mesh castShadow receiveShadow geometry={geometry}><meshPhysicalMaterial ref={bladeMaterial} color="#235c35" side={THREE.DoubleSide} roughness={.34} metalness={0} clearcoat={.32} clearcoatRoughness={.38} sheen={.2} sheenColor="#8bb895" transmission={.025} thickness={.22} /></mesh>
    <Veins width={width} maturity={maturity} />
    <mesh position={[0, -.69 * width, -.005]} scale={[.07 * width, .17 * width, .055 * width]}><sphereGeometry args={[1, 9, 10]} /><meshStandardMaterial color="#447b47" roughness={.48} /></mesh>
  </group>
}
