import { useFrame } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { AudioPlantController } from '../../app/AudioPlantController'
import type { PlantMind } from '../../types/plant'
import type { VisualSettings } from '../../types/visual'
import { hashString, mulberry32 } from '../../utils/random'
import { touchDesignerLink } from '../../integrations/touchdesigner/TouchDesignerLink'
import { abletonMidiLink } from '../../integrations/ableton/AbletonMidiLink'
import { abletonCvLink } from '../../integrations/ableton/AbletonCvLink'
import { defaultLabAppearance, type LabAppearanceSettings } from '../../types/lab'
import { RareElementFoundation } from './RareElementFoundation'

interface Wing {
  angle: number
  tier: number
  phase: number
  width: number
  curve: THREE.CatmullRomCurve3
  membrane: THREE.BufferGeometry
}

const harmonicHues = [108, 142, 65, 178, 92, 216, 156, 34, 194, 76, 264, 122]

function dampSignal(current: number, target: number, delta: number, attack: number, release: number) {
  return THREE.MathUtils.damp(current, target, target > current ? attack : release, Math.min(delta, 0.05))
}

function eggLineGeometry(density: number) {
  const strips = Math.max(4, Math.round(density))
  const segments = 16
  const positions: number[] = []
  for (let strip = 0; strip < strips; strip += 1) {
    const phi = strip / strips * Math.PI * 2
    for (let segment = 0; segment < segments; segment += 1) {
      for (const step of [segment, segment + 1]) {
        const theta = step / segments * Math.PI
        const y = Math.cos(theta)
        const fullness = 0.66 + (1 - y) * 0.12
        const radius = Math.sin(theta) ** 0.78 * fullness
        positions.push(Math.cos(phi) * radius, y * 1.08, Math.sin(phi) * radius)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  return geometry
}

function wingAnchor(wing: Wing) {
  const point = wing.curve.getPoint(1).applyAxisAngle(new THREE.Vector3(0, 1, 0), wing.angle)
  point.y += -0.72 + wing.tier * 0.25
  return point
}

function ribbonGeometry(curve: THREE.CatmullRomCurve3, width: number) {
  const steps = 20
  const frames = curve.computeFrenetFrames(steps, false)
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps
    const point = curve.getPoint(t)
    const breadth = Math.sin(Math.PI * t) ** 0.62 * width + 0.006
    const ripple = Math.sin(t * Math.PI * 4) * width * 0.08
    const side = frames.normals[index].clone().multiplyScalar(breadth)
    const lift = frames.binormals[index].clone().multiplyScalar(ripple)
    const left = point.clone().sub(side).add(lift)
    const right = point.clone().add(side).sub(lift)
    positions.push(left.x, left.y, left.z, right.x, right.y, right.z)
    uvs.push(0, t, 1, t)
    if (index < steps) {
      const a = index * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function AcousticWing({ wing, index, controller, settings, appearance, eggLines }: { wing: Wing; index: number; controller: AudioPlantController; settings: VisualSettings; appearance: LabAppearanceSettings; eggLines: THREE.BufferGeometry }) {
  const group = useRef<THREE.Group>(null)
  const membrane = useRef<THREE.MeshPhysicalMaterial>(null)
  const vein = useRef<THREE.MeshStandardMaterial>(null)
  const bud = useRef<THREE.Group>(null)
  const eggMaterial = useRef<THREE.LineBasicMaterial>(null)
  const smooth = useRef({ pulse: 0, displacement: 0, movementRate: 0, tension: 0, turbulence: 0, transient: 0 })
  const membraneColour = useMemo(() => new THREE.Color(), [])
  const eggColour = useMemo(() => new THREE.Color(), [])

  useFrame(({ clock }, delta) => {
    const reactive = controller.getReactive()
    const audio = controller.getAudioFrame()
    const tdSignal = touchDesignerLink.getSignal()
    const ableton = abletonMidiLink.getSignal()
    const cv = abletonCvLink.getSignal()
    const time = clock.elapsedTime
    const signal = smooth.current
    signal.pulse = dampSignal(signal.pulse, reactive.pulse, delta, 18, 7)
    signal.displacement = dampSignal(signal.displacement, reactive.displacement, delta, 9, 4)
    signal.movementRate = dampSignal(signal.movementRate, reactive.movementRate, delta, 7, 3.5)
    signal.tension = dampSignal(signal.tension, reactive.tension, delta, 9, 4)
    signal.turbulence = dampSignal(signal.turbulence, reactive.turbulence, delta, 8, 3.5)
    signal.transient = dampSignal(signal.transient, audio?.transient ?? 0, delta, 22, 10)
    if (group.current) {
      const motion = THREE.MathUtils.clamp(settings.motion / 4, 0, 1)
      const distortion = THREE.MathUtils.clamp((settings.lineDistortion ?? 0) / 3, 0, 1)
      const lineSpeed = 0.025 + motion * motion * 2.75 + signal.movementRate * motion * 1.15
      const linkedWind = settings.wind + tdSignal.wind + ableton.wind * 1.4 + cv.bipolarB * 0.7
      const wind = Math.sin(time * (0.35 + linkedWind * 0.18) + wing.phase) * linkedWind
      const slow = Math.sin(time * lineSpeed + wing.phase)
      const shock = signal.transient * settings.electricShock + tdSignal.shock + ableton.shock + cv.pulseB * 0.75
      const transient = (signal.pulse + ableton.pulse + shock * 0.55) * (index % 2 ? 1 : -1)
      const audioWarp = distortion * (0.12 + signal.turbulence * 0.88)
      group.current.rotation.x = slow * (0.008 + motion * 0.15) + wind * 0.032 + transient * 0.13 * settings.reactivity + Math.sin(time * 0.63 + wing.phase * 2.1) * audioWarp * 0.075
      group.current.rotation.y = wing.angle + Math.sin(time * (0.16 + signal.movementRate * 0.34) + wing.phase * 1.7) * audioWarp * 0.11
      group.current.rotation.z = Math.cos(time * lineSpeed * 0.62 + wing.phase) * (0.006 + motion * 0.095 + settings.wind * 0.018) + Math.sin(time * 0.41 + index) * audioWarp * 0.055
      group.current.scale.y = 1 + signal.displacement * 0.1 * settings.reactivity
      group.current.scale.z = 1 + Math.sin(time * 0.52 + wing.phase) * audioWarp * 0.045
    }
    const hue = (harmonicHues[audio?.dominantPitchClass ?? 0] / 360 + appearance.hueShift + 1) % 1
    if (membrane.current) {
      membraneColour.setHSL((hue + index * 0.015) % 1, Math.min(1, 0.42 * appearance.saturation), 0.43)
      membrane.current.color.lerp(membraneColour, 0.035)
      membrane.current.emissive.copy(membraneColour).multiplyScalar((0.07 + reactive.luminosity * 0.24) * settings.glow * appearance.lightResponse)
      membrane.current.opacity = Math.min(1, appearance.membraneOpacity + signal.tension * 0.16)
    }
    if (vein.current) vein.current.emissiveIntensity = (0.18 + reactive.luminosity * 1.1 * settings.glow) * appearance.lightResponse
    if (bud.current) {
      const scale = (0.72 + reactive.bloom * 1.2 + tdSignal.bloom * 0.65 + ableton.bloom * 0.7 + cv.a * 0.45 + (signal.pulse + ableton.pulse + cv.pulseA) * 0.35) * tdSignal.lineScale
      const bloomScale = scale * appearance.flowerScale
      bud.current.scale.set(bloomScale, bloomScale * appearance.budElongation, bloomScale)
      const motion = THREE.MathUtils.clamp(settings.motion / 4, 0, 1)
      bud.current.rotation.y = time * (0.015 + motion * motion * 1.15 + signal.movementRate * motion * 0.45)
    }
    if (eggMaterial.current) {
      eggColour.setHSL((hue + index * 0.018) % 1, Math.min(1, 0.58 * appearance.saturation), 0.68)
      eggMaterial.current.color.lerp(eggColour, 0.05)
      eggMaterial.current.opacity = Math.min(1, appearance.lineOpacity + reactive.luminosity * 0.24)
    }
  })

  const end = wing.curve.getPoint(1)
  return (
    <group ref={group} position={[0, -0.72 + wing.tier * 0.25, 0]} rotation={[0, wing.angle, 0]}>
      <mesh geometry={wing.membrane} castShadow receiveShadow>
        <meshPhysicalMaterial ref={membrane} color="#69866f" emissive="#213b2a" side={THREE.DoubleSide} transparent opacity={appearance.membraneOpacity} depthWrite={false} roughness={appearance.surfaceRoughness} metalness={0.03} clearcoat={0.75} transmission={appearance.transmission} thickness={0.45} iridescence={appearance.iridescence} />
      </mesh>
      <mesh castShadow>
        <tubeGeometry args={[wing.curve, 24, 0.018 + wing.width * 0.025, 6, false]} />
        <meshStandardMaterial ref={vein} color="#d0d7b5" emissive="#708c64" emissiveIntensity={0.24} roughness={0.34} />
      </mesh>
      <group ref={bud} position={end}>
        <lineSegments geometry={eggLines} rotation={[Math.PI / 4, 0, Math.PI / 4]} scale={[0.12 + wing.width * 0.08, 0.15 + wing.width * 0.08, 0.12 + wing.width * 0.08]}>
          <lineBasicMaterial ref={eggMaterial} color={index % 3 ? '#d4b9e1' : '#dceca8'} transparent opacity={appearance.lineOpacity} blending={THREE.AdditiveBlending} depthWrite={false} />
        </lineSegments>
      </group>
    </group>
  )
}

function ParticleFlowers({ wings, controller, settings, appearance }: { wings: Wing[]; controller: AudioPlantController; settings: VisualSettings; appearance: LabAppearanceSettings }) {
  const points = useRef<THREE.Points>(null)
  const material = useRef<THREE.PointsMaterial>(null)
  const smooth = useRef({ bloom: 0, luminosity: 0, high: 0, transient: 0 })
  const particleData = useMemo(() => {
    const perWing = 34
    const count = Math.max(1, wings.length * perWing)
    const anchors = new Float32Array(count * 3)
    const directions = new Float32Array(count * 3)
    const phases = new Float32Array(count)
    const bands = new Uint8Array(count)
    const colours = new Float32Array(count * 3)
    const positions = new Float32Array(count * 3)
    for (let index = 0; index < count; index += 1) {
      const wingIndex = index % wings.length
      const anchor = wingAnchor(wings[wingIndex])
      const phase = index * 2.399963 + wingIndex * 0.47
      const elevation = ((index * 37) % perWing) / perWing * 2 - 1
      const radius = Math.sqrt(Math.max(0, 1 - elevation * elevation))
      const direction = new THREE.Vector3(Math.cos(phase) * radius, elevation, Math.sin(phase) * radius)
      const offset = index * 3
      anchors.set([anchor.x, anchor.y, anchor.z], offset)
      directions.set([direction.x, direction.y, direction.z], offset)
      phases[index] = phase
      bands[index] = (index * 7 + wingIndex * 13) % 64
      const colour = new THREE.Color().setHSL((harmonicHues[wingIndex % 12] / 360 + appearance.hueShift + 1 + (index % 7) * 0.012) % 1, Math.min(1, 0.55 * appearance.saturation), 0.67)
      colours.set(colour.toArray(), offset)
      positions.set([anchor.x, anchor.y, anchor.z], offset)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3))
    return { geometry, anchors, directions, phases, bands, smoothedBands: new Float32Array(count), count }
  }, [appearance.hueShift, appearance.saturation, wings])

  useFrame(({ clock }, delta) => {
    if (!points.current || !material.current) return
    if (settings.flowerParticles <= 0.01) { points.current.visible = false; return }
    points.current.visible = true
    const reactive = controller.getReactive()
    const audio = controller.getAudioFrame()
    const ableton = abletonMidiLink.getSignal()
    const cv = abletonCvLink.getSignal()
    const positions = particleData.geometry.attributes.position.array as Float32Array
    const spectrum = audio?.spectrum
    const time = clock.elapsedTime
    const signal = smooth.current
    signal.bloom = dampSignal(signal.bloom, reactive.bloom, delta, 10, 4)
    signal.luminosity = dampSignal(signal.luminosity, reactive.luminosity, delta, 9, 4)
    signal.high = dampSignal(signal.high, audio?.high ?? 0, delta, 12, 5)
    signal.transient = dampSignal(signal.transient, audio?.transient ?? 0, delta, 20, 9)
    const bandBlend = 1 - Math.exp(-Math.min(delta, 0.05) * 13)
    for (let index = 0; index < particleData.count; index += 1) {
      const offset = index * 3
      const targetBand = spectrum?.[particleData.bands[index]] ?? 0
      const band = particleData.smoothedBands[index] += (targetBand - particleData.smoothedBands[index]) * bandBlend
      const spectrumRadius = band * 0.12 * settings.spectrumSpread
      const radius = 0.035 + settings.particleSize * 0.025 + spectrumRadius + (signal.bloom + ableton.bloom + cv.a * 0.5) * 0.055
      const shock = signal.transient * settings.electricShock + ableton.shock + cv.pulseB * 0.75
      const flicker = Math.sin(time * (2.2 + shock * 18) + particleData.phases[index]) * (0.006 + shock * 0.055)
      const wind = Math.sin(time * 0.7 + particleData.phases[index] * 0.35) * settings.wind * 0.012
      positions[offset] = particleData.anchors[offset] + particleData.directions[offset] * (radius + flicker) + wind
      positions[offset + 1] = particleData.anchors[offset + 1] + particleData.directions[offset + 1] * (radius + flicker)
      positions[offset + 2] = particleData.anchors[offset + 2] + particleData.directions[offset + 2] * (radius + flicker) + wind * 0.5
    }
    particleData.geometry.attributes.position.needsUpdate = true
    const amount = THREE.MathUtils.clamp(settings.flowerParticles / 3, 0, 1)
    particleData.geometry.setDrawRange(0, Math.max(wings.length, Math.floor(particleData.count * amount)))
    material.current.size = (0.016 + (signal.bloom + ableton.particles) * 0.025 + signal.high * 0.02) * settings.particleSize
    material.current.opacity = Math.min(1, 0.42 + signal.luminosity * 0.45 + ableton.energy * 0.2)
  })

  return <points ref={points} geometry={particleData.geometry}>
    <pointsMaterial ref={material} vertexColors transparent opacity={0.6} size={0.025} sizeAttenuation depthWrite={false} blending={THREE.AdditiveBlending} />
  </points>
}

function ElectricArcs({ wings, controller, settings }: { wings: Wing[]; controller: AudioPlantController; settings: VisualSettings }) {
  const line = useRef<THREE.LineSegments>(null)
  const material = useRef<THREE.LineBasicMaterial>(null)
  const segments = 9
  const geometry = useMemo(() => {
    const positions = new Float32Array(wings.length * segments * 2 * 3)
    const buffer = new THREE.BufferGeometry()
    buffer.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    return buffer
  }, [wings.length])
  const anchors = useMemo(() => wings.map(wingAnchor), [wings])
  useFrame(({ clock }) => {
    if (!line.current || !material.current) return
    const audio = controller.getAudioFrame()
    const reactive = controller.getReactive()
    const ableton = abletonMidiLink.getSignal()
    const cv = abletonCvLink.getSignal()
    const intensity = Math.min(1, ((audio?.transient ?? 0) * 1.8 + reactive.pulse * 0.45) * settings.electricShock + ableton.shock + ableton.pulse * 0.28 + cv.pulseB * 0.8 + cv.gateB * 0.12)
    material.current.opacity = intensity * 0.72
    line.current.visible = intensity > 0.025
    if (intensity <= 0.025) return
    const positions = geometry.attributes.position.array as Float32Array
    let cursor = 0
    wings.forEach((wing, wingIndex) => {
      const end = anchors[wingIndex]
      for (let segment = 0; segment < segments; segment += 1) {
        for (const step of [segment, segment + 1]) {
          const t = step / segments
          const taper = Math.sin(Math.PI * t)
          const jitter = Math.sin(clock.elapsedTime * 35 + wingIndex * 7.3 + step * 12.1) * 0.055 * taper * intensity
          positions[cursor++] = end.x * t + jitter
          positions[cursor++] = 0.08 + (end.y - 0.08) * t + Math.cos(step * 8.7 + wingIndex) * jitter
          positions[cursor++] = end.z * t - jitter * 0.7
        }
      }
    })
    geometry.attributes.position.needsUpdate = true
  })
  return <lineSegments ref={line} geometry={geometry} visible={false}>
    <lineBasicMaterial ref={material} color="#d8ff9b" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
  </lineSegments>
}

export function HybridOrganism({ plant, controller, settings, displayScale, appearance = defaultLabAppearance }: { plant: PlantMind; controller: AudioPlantController; settings: VisualSettings; displayScale: number; appearance?: LabAppearanceSettings }) {
  const organism = useRef<THREE.Group>(null)
  const heart = useRef<THREE.Group>(null)
  const cage = useRef<THREE.Group>(null)
  const smooth = useRef({ pulse: 0, tension: 0, movementRate: 0 })
  const eggLines = useMemo(() => eggLineGeometry(appearance.lineDensity), [appearance.lineDensity])
  useEffect(() => () => eggLines.dispose(), [eggLines])
  const maturity = THREE.MathUtils.clamp(plant.phenotype.nodes.length / 34, 0, 1)
  const spineCount = Math.max(4, Math.min(14, Math.round((5 + Math.floor(plant.phenotype.nodes.length / 4)) * appearance.tierDensity)))
  const wings = useMemo(() => {
    const random = mulberry32(hashString(`${plant.genome.seed}:kinetic-hybrid:${plant.phenotype.revision}`))
    const count = Math.max(3, Math.min(16, Math.round((5 + Math.floor(plant.phenotype.nodes.length / 3)) * appearance.wingCount)))
    return Array.from({ length: count }, (_, index): Wing => {
      const tier = index % spineCount
      const angle = index * 2.399963 + random() * 0.3 + Math.sin(index * 1.73) * appearance.asymmetry
      const length = Math.max(0.3, 0.92 + (random() - 0.5) * appearance.lengthVariance + maturity * 0.35) * appearance.branchSpread
      const curl = (random() - 0.5) * (0.35 + plant.genome.curvatureTendency * 0.35) * appearance.curvature
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(length * 0.22, 0.08 + random() * 0.12, curl * 0.35),
        new THREE.Vector3(length * 0.6, 0.16 + random() * 0.18, curl),
        new THREE.Vector3(length, 0.04 + random() * 0.3 + Math.sin(index * 2.1) * appearance.asymmetry * 0.18, curl * 0.35),
      ])
      const width = (0.16 + random() * 0.16 + plant.metabolism.diversity * 0.08) * appearance.wingWidth
      return { angle, tier, phase: random() * Math.PI * 2, width, curve, membrane: ribbonGeometry(curve, width) }
    })
  }, [appearance.asymmetry, appearance.branchSpread, appearance.curvature, appearance.lengthVariance, appearance.wingCount, appearance.wingWidth, maturity, plant.genome.curvatureTendency, plant.genome.seed, plant.metabolism.diversity, plant.phenotype.nodes.length, plant.phenotype.revision, spineCount])
  const spine = useMemo(() => new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.92, 0), new THREE.Vector3(0.07, -0.32, 0.03),
    new THREE.Vector3(-0.05, 0.35, -0.04), new THREE.Vector3(0.03, 1.08, 0),
  ]), [])

  useFrame(({ clock }, delta) => {
    const reactive = controller.getReactive()
    const audio = controller.getAudioFrame()
    const ableton = abletonMidiLink.getSignal()
    const cv = abletonCvLink.getSignal()
    const signal = smooth.current
    signal.pulse = dampSignal(signal.pulse, reactive.pulse, delta, 20, 8)
    signal.tension = dampSignal(signal.tension, reactive.tension, delta, 9, 4)
    signal.movementRate = dampSignal(signal.movementRate, reactive.movementRate, delta, 7, 3.5)
    const motion = THREE.MathUtils.clamp(settings.motion / 4, 0, 1)
    const bodySpeed = 0.003 + motion * motion * (0.11 + signal.movementRate * 0.12)
    touchDesignerLink.pushAudio(audio, reactive)
    if (organism.current) {
      organism.current.rotation.y += Math.min(delta, 0.05) * bodySpeed
      const syncLean = ableton.running ? Math.sin(ableton.beatPhase * Math.PI * 2) * 0.018 : cv.bipolarA * 0.012
      organism.current.rotation.z = Math.sin(clock.elapsedTime * (0.018 + motion * motion * 0.65)) * (0.004 + motion * 0.095) + syncLean
      organism.current.scale.setScalar(displayScale * (1 + (signal.pulse + ableton.pulse) * 0.035 * settings.reactivity + ableton.bass * 0.035))
    }
    if (heart.current) {
      const beat = 1 + (signal.pulse + ableton.pulse + cv.pulseA * 0.8) * 0.32 * settings.reactivity * appearance.corePulse + (ableton.energy + cv.a * 0.5) * 0.08
      heart.current.scale.set(beat * appearance.coreScale, (1 + signal.tension * 0.12 * appearance.corePulse) * appearance.coreScale, beat * appearance.coreScale)
      heart.current.rotation.y = -clock.elapsedTime * (0.008 + motion * motion * 0.95 + signal.movementRate * motion * 0.3)
    }
    if (cage.current) {
      cage.current.rotation.x = clock.elapsedTime * (0.004 + motion * motion * 0.3)
      cage.current.rotation.z = -clock.elapsedTime * (0.003 + motion * motion * 0.2)
    }
  })

  return (
    <group ref={organism} position={[0, -0.18, 0]}>
      <mesh castShadow>
        <tubeGeometry args={[spine, 40, (0.055 + maturity * 0.018) * appearance.spineThickness, 7, false]} />
        <meshPhysicalMaterial color="#344f46" emissive="#162c28" emissiveIntensity={0.35} roughness={0.25} clearcoat={0.85} />
      </mesh>
      {Array.from({ length: spineCount }, (_, index) => {
        const point = spine.getPoint(index / Math.max(1, spineCount - 1))
        return <mesh key={index} position={point} rotation={[index * 0.42, index * 0.7, 0]} scale={[0.13 + maturity * 0.03, 0.055, 0.13 + maturity * 0.03]} castShadow>
          <sphereGeometry args={[1, 18, 12]} />
          <meshPhysicalMaterial color={index % 2 ? '#718b78' : '#89719a'} emissive={index % 2 ? '#213e2c' : '#362044'} emissiveIntensity={0.2} roughness={0.28} clearcoat={0.7} />
        </mesh>
      })}
      {wings.map((wing, index) => <AcousticWing key={`${index}-${plant.phenotype.revision}`} wing={wing} index={index} controller={controller} settings={settings} appearance={appearance} eggLines={eggLines} />)}
      <ParticleFlowers wings={wings} controller={controller} settings={settings} appearance={appearance} />
      <ElectricArcs wings={wings} controller={controller} settings={settings} />
      <group ref={heart} position={[0, 0.08, 0]}>
        <mesh><sphereGeometry args={[0.23, 24, 16]} /><meshPhysicalMaterial color="#362943" emissive="#9a6fbc" emissiveIntensity={0.46} roughness={0.18} transmission={0.22} thickness={1.2} clearcoat={1} /></mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.36, 0.012, 6, 48]} /><meshBasicMaterial color="#cfff88" transparent opacity={0.65} /></mesh>
        <mesh rotation={[0.7, 0.3, 0]}><torusGeometry args={[0.3, 0.009, 6, 40]} /><meshBasicMaterial color="#c5a5dc" transparent opacity={0.55} /></mesh>
      </group>
      <group ref={cage} position={[0, 0.08, 0]}>
        <mesh scale={[(0.72 + maturity * 0.2) * appearance.cageScale, (1.12 + maturity * 0.25) * appearance.cageScale, (0.72 + maturity * 0.2) * appearance.cageScale]}><icosahedronGeometry args={[1, 2]} /><meshBasicMaterial color="#7f9b88" wireframe transparent opacity={appearance.cageOpacity} depthWrite={false} /></mesh>
      </group>
      <Suspense fallback={null}><RareElementFoundation controller={controller} appearance={appearance} maturity={maturity} /></Suspense>
    </group>
  )
}
