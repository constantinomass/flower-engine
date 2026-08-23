import { Canvas } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import type { PlantMind } from '../../types/plant'
import type { AudioPlantController } from '../../app/AudioPlantController'
import { HybridOrganism } from '../hybrid/HybridOrganism'
import { SporeField } from '../particles/SporeField'
import type { VisualSettings } from '../../types/visual'
import type { EnvironmentSettings } from '../../types/environment'
import { SetEnvironment } from './SetEnvironment'
import { defaultLabAppearance, type LabAppearanceSettings } from '../../types/lab'
import { useEffect, useRef } from 'react'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'

export function HabitatScene({ plant, controller, plantScale = 1, visualSettings, environmentSettings, appearance = defaultLabAppearance, autoRotate = true, cameraResetToken = 0, onReady }: { plant: PlantMind; controller: AudioPlantController; plantScale?: number; visualSettings: VisualSettings; environmentSettings: EnvironmentSettings; appearance?: LabAppearanceSettings; autoRotate?: boolean; cameraResetToken?: number; onReady?: () => void }) {
  return (
    <Canvas shadows dpr={[1, 1.35]} camera={{ position: [0, 0.25, 3.15], fov: 38 }} gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }} onCreated={onReady}>
      <SetEnvironment settings={environmentSettings} lightMultiplier={appearance.lightResponse} />
      <HybridOrganism plant={plant} controller={controller} displayScale={plantScale} settings={visualSettings} appearance={appearance} />
      <SporeField controller={controller} intensity={visualSettings.particles} />
      <ContactShadows position={[0, -1.65, 0]} opacity={environmentSettings.scenario === 'cyclorama' ? 0.16 : 0.42} scale={4} blur={2.8} far={4} resolution={256} frames={1} color="#000000" />
      <PlantCameraControls resetToken={cameraResetToken} autoRotate={autoRotate} />
    </Canvas>
  )
}

function PlantCameraControls({ resetToken, autoRotate }: { resetToken: number; autoRotate: boolean }) {
  const controls = useRef<OrbitControlsImpl>(null)
  useEffect(() => {
    const orbit = controls.current
    if (!orbit) return
    orbit.object.position.set(0, 0.25, 3.15)
    orbit.target.set(0, 0.24, 0)
    orbit.update()
  }, [resetToken])
  return <OrbitControls ref={controls} enablePan screenSpacePanning enableZoom enableDamping dampingFactor={0.06} minDistance={0.85} maxDistance={12} minPolarAngle={0.08} maxPolarAngle={Math.PI - 0.08} autoRotate={autoRotate} autoRotateSpeed={0.9} />
}
