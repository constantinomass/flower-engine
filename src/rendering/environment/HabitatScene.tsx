import { Canvas } from '@react-three/fiber'
import type { PlantMind } from '../../types/plant'
import type { AudioPlantController } from '../../app/AudioPlantController'
import { HybridOrganism } from '../hybrid/HybridOrganism'
import { SporeField } from '../particles/SporeField'
import type { VisualSettings } from '../../types/visual'
import type { EnvironmentSettings } from '../../types/environment'
import { SetEnvironment } from './SetEnvironment'
import { defaultLabAppearance, type LabAppearanceSettings } from '../../types/lab'
import { PlantOrbitControls } from './PlantOrbitControls'

const HABITAT_CAMERA_TARGET: [number, number, number] = [0, 0.24, 0]
const HABITAT_CAMERA_POSITION: [number, number, number] = [0, 0.25, 3.15]

export function HabitatScene({ plant, controller, plantScale = 1, visualSettings, environmentSettings, appearance = defaultLabAppearance, autoRotate = true, cameraResetToken = 0, onReady }: { plant: PlantMind; controller: AudioPlantController; plantScale?: number; visualSettings: VisualSettings; environmentSettings: EnvironmentSettings; appearance?: LabAppearanceSettings; autoRotate?: boolean; cameraResetToken?: number; onReady?: () => void }) {
  return (
    <Canvas dpr={1} camera={{ position: [0, 0.25, 3.15], fov: 38 }} gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }} onCreated={() => onReady?.()}>
      <SetEnvironment settings={environmentSettings} lightMultiplier={appearance.lightResponse} />
      <HybridOrganism plant={plant} controller={controller} displayScale={plantScale} settings={visualSettings} appearance={appearance} />
      <SporeField controller={controller} intensity={visualSettings.particles} />
      <PlantCameraControls resetToken={cameraResetToken} autoRotate={autoRotate} />
    </Canvas>
  )
}

function PlantCameraControls({ resetToken, autoRotate }: { resetToken: number; autoRotate: boolean }) {
  return <PlantOrbitControls target={HABITAT_CAMERA_TARGET} cameraPosition={HABITAT_CAMERA_POSITION} resetToken={resetToken} enablePan screenSpacePanning dampingFactor={0.06} minDistance={0.85} maxDistance={12} minPolarAngle={0.08} maxPolarAngle={Math.PI - 0.08} autoRotate={autoRotate} autoRotateSpeed={0.9} />
}
