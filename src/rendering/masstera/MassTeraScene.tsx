import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import type { AudioPlantController } from '../../app/AudioPlantController'
import type { PlantMind } from '../../types/plant'
import type { VisualSettings } from '../../types/visual'
import { SporeField } from '../particles/SporeField'
import { MassTeraOrganism } from './MassTeraOrganism'
import type { EnvironmentSettings } from '../../types/environment'
import { SetEnvironment } from '../environment/SetEnvironment'
import { PlantOrbitControls } from '../environment/PlantOrbitControls'

export function MassTeraScene({ plant, controller, settings, environmentSettings, plantScale, autoRotate, onReady }: { plant: PlantMind; controller: AudioPlantController; settings: VisualSettings; environmentSettings: EnvironmentSettings; plantScale: number; autoRotate: boolean; onReady?: () => void }) {
  return <Canvas shadows dpr={[1, 1.6]} camera={{ position: [0, .05, 4.45], fov: 36 }} gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping }} onCreated={onReady}>
    <SetEnvironment settings={environmentSettings} />
    <group position={[0,-.16,.12]}>
      <mesh castShadow position={[0,-.03,0]}><cylinderGeometry args={[.105,.14,2.62,16,16]}/><meshStandardMaterial color="#584a35" roughness={.96}/></mesh>
      {Array.from({length:9},(_,i)=><mesh key={i} position={[0,-1.18+i*.29,0]} rotation={[Math.PI/2,0,i*.7]}><torusGeometry args={[.125,.012,5,18]}/><meshStandardMaterial color="#766046" roughness={1}/></mesh>)}
    </group>
    <MassTeraOrganism plant={plant} controller={controller} settings={settings} displayScale={plantScale} />
    <SporeField controller={controller} intensity={settings.particles * .34} />
    <group position={[0,-1.48,0]}>
      <mesh castShadow receiveShadow position={[0,.08,0]}><cylinderGeometry args={[.42,.34,.38,32]}/><meshStandardMaterial color="#70695b" roughness={.82}/></mesh>
      <mesh position={[0,.285,0]}><cylinderGeometry args={[.37,.37,.035,32]}/><meshStandardMaterial color="#302b20" roughness={1}/></mesh>
    </group>
    <mesh position={[0, -1.472, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[2.2, 1.2, 1]}><circleGeometry args={[1, 48]} /><meshBasicMaterial color="#090b08" transparent opacity={0.24} depthWrite={false} /></mesh>
    <PlantOrbitControls target={[0, -.15, 0]} dampingFactor={0.055} minDistance={2.6} maxDistance={7} autoRotate={autoRotate} autoRotateSpeed={0.42} />
  </Canvas>
}
