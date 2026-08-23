import * as THREE from 'three'
import type { EnvironmentSettings } from '../../types/environment'

const setColours = {
  black: { background: '#020303', fog: '#050607', floor: '#060808' },
  cyclorama: { background: '#d7d6d1', fog: '#d7d6d1', floor: '#c8c7c1' },
  chamber: { background: '#07100d', fog: '#07100d', floor: '#0b1712' },
  'deep-space': { background: '#05030c', fog: '#05030c', floor: '#0a0714' },
} as const

export function SetEnvironment({ settings, lightMultiplier = 1 }: { settings: EnvironmentSettings; lightMultiplier?: number }) {
  const colours = setColours[settings.scenario]
  const lights = settings.lighting
  return <>
    <color attach="background" args={[colours.background]} />
    <fog attach="fog" args={[colours.fog, settings.scenario === 'cyclorama' ? 10 : 9, 24]} />
    <ambientLight intensity={(settings.scenario === 'cyclorama' ? 0.48 : 0.24) * lightMultiplier} color={settings.scenario === 'deep-space' ? '#594875' : '#dce5d7'} />
    <hemisphereLight args={[settings.scenario === 'deep-space' ? '#8b78b0' : '#dcebd9', '#152019', (settings.scenario === 'cyclorama' ? 0.35 : 0.62) * lightMultiplier]} />
    <directionalLight position={[-3.5, 4.2, 4.5]} intensity={(0.24 + lights.fill * 0.22) * lightMultiplier} color="#b8d6cb" />
    <spotLight name="key-light" position={[3.6, 5.2, 4.2]} angle={0.7} penumbra={0.82} intensity={lights.key * lightMultiplier} color="#fff1d2" />
    <spotLight name="fill-light" position={[-4.2, 1.4, 3.1]} angle={0.95} penumbra={0.95} intensity={lights.fill * lightMultiplier} color="#9bc8c7" />
    <spotLight name="rim-light" position={[1.2, 3.2, -4.5]} angle={0.68} penumbra={0.82} intensity={lights.rim * lightMultiplier} color="#c79be9" />
    <SetDressing scenario={settings.scenario} floor={colours.floor} />
  </>
}

function SetDressing({ scenario, floor }: { scenario: EnvironmentSettings['scenario']; floor: string }) {
  return <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.5, 0]}>
      <circleGeometry args={[7, 48]} />
      <meshStandardMaterial color={floor} roughness={scenario === 'black' ? 0.32 : 0.82} metalness={scenario === 'black' ? 0.38 : 0.02} />
    </mesh>
    {scenario === 'black' && <group position={[0, 0, -2.35]}>
      {[1.2, 1.85, 2.55].map((radius, index) => <mesh key={radius} rotation={[0, 0, index * 0.17]}>
        <torusGeometry args={[radius, 0.007, 4, 64]} /><meshBasicMaterial color={index === 1 ? '#392d48' : '#1b2925'} transparent opacity={0.5 - index * 0.08} />
      </mesh>)}
    </group>}
    {scenario === 'cyclorama' && <mesh position={[0, 1.7, -3.1]}>
      <planeGeometry args={[12, 7]} /><meshStandardMaterial color="#deddd8" roughness={0.94} side={THREE.DoubleSide} />
    </mesh>}
    {scenario === 'chamber' && <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 2.1, 0]}><torusGeometry args={[3.15, 0.018, 5, 64]} /><meshBasicMaterial color="#729269" transparent opacity={0.4} /></mesh>}
  </group>
}
