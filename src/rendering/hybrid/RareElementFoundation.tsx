import { useFrame, useLoader } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { AudioPlantController } from '../../app/AudioPlantController'
import { rareElementGems, type GemDatum } from '../../data/gems'
import type { LabAppearanceSettings } from '../../types/lab'
import { mulberry32 } from '../../utils/random'

const ROCK_ASSET = '/assets/polyhaven/rock_09/'
const ROCK_BINARY = `${ROCK_ASSET}rock_09.bin`
let rockGeometryRequest: Promise<THREE.BufferGeometry> | undefined

interface FoundationRock {
  position: [number, number, number]
  rotation: [number, number, number]
  scale: [number, number, number]
}

export function RareElementFoundation({ controller, appearance, maturity }: { controller: AudioPlantController; appearance: LabAppearanceSettings; maturity: number }) {
  const group = useRef<THREE.Group>(null)
  const geometry = useRockGeometry()
  const [diffuseMap, normalMap, materialMap] = useLoader(THREE.TextureLoader, [`${ROCK_ASSET}rock_09_diff_1k.jpg`, `${ROCK_ASSET}rock_09_nor_gl_1k.jpg`, `${ROCK_ASSET}rock_09_arm_1k.jpg`])
  useEffect(() => {
    diffuseMap.colorSpace = THREE.SRGBColorSpace
    const textures = [diffuseMap, normalMap, materialMap]
    textures.forEach((texture) => { texture.flipY = false; texture.anisotropy = 4; texture.needsUpdate = true })
  }, [diffuseMap, normalMap, materialMap])
  const rocksByGem = useMemo(() => {
    const random = mulberry32(0x6a09e667)
    const visibleCount = Math.max(5, Math.min(9, Math.round(appearance.rootCount)))
    const all: Array<FoundationRock & { gemIndex: number }> = [{
      gemIndex: 0,
      position: [0, -1.27, 0],
      rotation: [0.04, 0.25, -0.03],
      scale: [1.15 + maturity * 0.1, 0.78, 0.96 + maturity * 0.08],
    }]
    for (let index = 0; index < visibleCount; index += 1) {
      const angle = index * 2.399963
      const radius = (0.3 + random() * 0.36) * appearance.rootSpread
      const size = (0.44 + random() * 0.28 + maturity * 0.05) * appearance.rootThickness
      all.push({
        gemIndex: index % rareElementGems.length,
        position: [Math.cos(angle) * radius, -1.23 + random() * 0.08, Math.sin(angle) * radius],
        rotation: [(random() - 0.5) * 0.22, angle + random() * 0.7, (random() - 0.5) * 0.18],
        scale: [size * (0.9 + random() * 0.3), size * (0.65 + random() * 0.22), size * (0.92 + random() * 0.38)],
      })
    }
    return rareElementGems.map((_, gemIndex) => all.filter((rock) => rock.gemIndex === gemIndex))
  }, [appearance.rootCount, appearance.rootSpread, appearance.rootThickness, maturity])

  useFrame(({ clock }) => {
    if (!group.current) return
    const reactive = controller.getReactive()
    const audio = controller.getAudioFrame()
    group.current.rotation.y = Math.sin(clock.elapsedTime * 0.08) * 0.018 + (audio?.bass ?? 0) * 0.012
    const pulse = 1 + reactive.pulse * 0.012
    group.current.scale.set(pulse, 1 + reactive.luminosity * 0.006, pulse)
  })

  if (!geometry) return null
  return <group ref={group}>
    {rareElementGems.map((gem, index) => <GemRockBatch key={gem.id} gem={gem} rocks={rocksByGem[index]} geometry={geometry} diffuseMap={diffuseMap} normalMap={normalMap} materialMap={materialMap} />)}
  </group>
}

function useRockGeometry() {
  const [geometry, setGeometry] = useState<THREE.BufferGeometry>()
  useEffect(() => {
    let active = true
    rockGeometryRequest ??= fetch(ROCK_BINARY).then(async (response) => {
      if (!response.ok) throw new Error(`Foundation mesh failed with ${response.status}`)
      const buffer = await response.arrayBuffer()
      const loaded = new THREE.BufferGeometry()
      loaded.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buffer, 0, 6628 * 3), 3))
      loaded.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(buffer, 79536, 6628 * 3), 3))
      loaded.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(buffer, 159072, 6628 * 2), 2))
      loaded.setIndex(new THREE.BufferAttribute(new Uint16Array(buffer, 212096, 37248), 1))
      loaded.center()
      loaded.scale(9.5, 9.5, 9.5)
      loaded.computeBoundingSphere()
      return loaded
    })
    void rockGeometryRequest.then((loaded) => { if (active) setGeometry(loaded) }).catch((error) => console.warn('Rare-element foundation unavailable', error))
    return () => { active = false }
  }, [])
  return geometry
}

function GemRockBatch({ gem, rocks, geometry, diffuseMap, normalMap, materialMap }: { gem: GemDatum; rocks: FoundationRock[]; geometry: THREE.BufferGeometry; diffuseMap: THREE.Texture; normalMap: THREE.Texture; materialMap: THREE.Texture }) {
  const instances = useRef<THREE.InstancedMesh>(null)
  const hardness = (gem.mohs[0] + gem.mohs[1]) / 2
  const ior = (gem.refractiveIndex[0] + gem.refractiveIndex[1]) / 2
  const stoneTint = useMemo(() => new THREE.Color('#ddd7ca').lerp(new THREE.Color(gem.colour), 0.16), [gem.colour])

  useLayoutEffect(() => {
    if (!instances.current) return
    const transform = new THREE.Object3D()
    rocks.forEach((rock, index) => {
      transform.position.set(...rock.position)
      transform.rotation.set(...rock.rotation)
      transform.scale.set(...rock.scale)
      transform.updateMatrix()
      instances.current!.setMatrixAt(index, transform.matrix)
    })
    instances.current.instanceMatrix.needsUpdate = true
    instances.current.computeBoundingSphere()
  }, [rocks])

  return <instancedMesh ref={instances} args={[geometry, undefined, rocks.length]} castShadow receiveShadow>
    <meshPhysicalMaterial
      map={diffuseMap}
      normalMap={normalMap}
      roughnessMap={materialMap}
      metalnessMap={materialMap}
      color={stoneTint}
      emissive={gem.colour}
      emissiveIntensity={0.025}
      normalScale={new THREE.Vector2(0.72, 0.72)}
      roughness={THREE.MathUtils.mapLinear(hardness, 6, 9, 0.62, 0.38)}
      metalness={0.04}
      clearcoat={0.2}
      clearcoatRoughness={0.44}
      transmission={0.015}
      thickness={0.18 + gem.specificGravity * 0.025}
      ior={ior}
    />
  </instancedMesh>
}
