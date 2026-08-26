import * as THREE from 'three'
import type { EnvironmentSettings } from '../../types/environment'

const setColours = {
  black: { background: '#020303', fog: '#050607', floor: '#060808', sky: '#dcebd9', ground: '#152019' },
  hacker: { background: '#000502', fog: '#001108', floor: '#020a05', sky: '#38ff72', ground: '#001d0c' },
  alien: { background: '#05020b', fog: '#090312', floor: '#0b0611', sky: '#b8a1ff', ground: '#160b1c' },
  luxury: { background: '#e8e5dc', fog: '#e5e1d8', floor: '#d8d2c7', sky: '#fffaf0', ground: '#b8a88c' },
} as const

export function SetEnvironment({ settings, lightMultiplier = 1 }: { settings: EnvironmentSettings; lightMultiplier?: number }) {
  const colours = setColours[settings.scenario]
  const lights = settings.lighting
  const luxury = settings.scenario === 'luxury'
  return <>
    <color attach="background" args={[colours.background]} />
    <fog attach="fog" args={[colours.fog, luxury ? 11 : 8.5, luxury ? 28 : 23]} />
    <ambientLight intensity={(luxury ? 0.58 : 0.22) * lightMultiplier} color={luxury ? '#fff8e8' : settings.scenario === 'hacker' ? '#2cff67' : '#dce5d7'} />
    <hemisphereLight args={[colours.sky, colours.ground, (luxury ? 0.72 : 0.55) * lightMultiplier]} />
    <directionalLight position={[-3.5, 4.2, 4.5]} intensity={(0.24 + lights.fill * 0.22) * lightMultiplier} color={luxury ? '#fff4dc' : '#b8d6cb'} />
    <spotLight name="key-light" position={[3.6, 5.2, 4.2]} angle={0.7} penumbra={0.82} intensity={lights.key * lightMultiplier} color={luxury ? '#fff0c6' : '#fff1d2'} />
    <spotLight name="fill-light" position={[-4.2, 1.4, 3.1]} angle={0.95} penumbra={0.95} intensity={lights.fill * lightMultiplier} color={settings.scenario === 'hacker' ? '#2cff6e' : luxury ? '#d8ecff' : '#9bc8c7'} />
    <spotLight name="rim-light" position={[1.2, 3.2, -4.5]} angle={0.68} penumbra={0.82} intensity={lights.rim * lightMultiplier} color={settings.scenario === 'alien' ? '#b878ff' : luxury ? '#d5b258' : '#c79be9'} />
    <SetDressing scenario={settings.scenario} floor={colours.floor} />
  </>
}

function SetDressing({ scenario, floor }: { scenario: EnvironmentSettings['scenario']; floor: string }) {
  return <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.5, 0]} receiveShadow>
      <circleGeometry args={[7, 64]} />
      <meshPhysicalMaterial color={floor} roughness={scenario === 'luxury' ? 0.4 : scenario === 'black' ? 0.3 : 0.66} metalness={scenario === 'black' ? 0.42 : scenario === 'luxury' ? 0.12 : 0.25} clearcoat={scenario === 'luxury' ? 0.6 : 0.15} />
    </mesh>
    {scenario === 'black' && <BlackStage />}
    {scenario === 'hacker' && <HackerStage />}
    {scenario === 'alien' && <AlienStage />}
    {scenario === 'luxury' && <LuxuryStage />}
  </group>
}

function BlackStage() {
  return <group position={[0, 0, -2.35]}>{[1.2, 1.85, 2.55].map((radius, index) => <mesh key={radius} rotation={[0, 0, index * 0.17]}><torusGeometry args={[radius, 0.007, 4, 64]} /><meshBasicMaterial color={index === 1 ? '#392d48' : '#1b2925'} transparent opacity={0.5 - index * 0.08} /></mesh>)}</group>
}

function HackerStage() {
  return <group>
    <gridHelper args={[12, 36, '#27ff65', '#063a18']} position={[0, -1.485, 0]} />
    {[-1, 1].map((side) => <group key={side} position={[side * 3.2, 0.6, -1.8]} rotation={[0, side * -0.32, 0]}>
      {[0, 1, 2].map((row) => <mesh key={row} position={[0, row * 1.05 - 1, 0]}><planeGeometry args={[1.55, 0.72]} /><meshBasicMaterial color="#0aff5c" wireframe transparent opacity={0.18 + row * 0.05} /></mesh>)}
    </group>)}
    {[1.1, 1.7, 2.35].map((radius, index) => <mesh key={radius} position={[0, 0.15, -2.7]} rotation={[0, 0, index * 0.12]}><torusGeometry args={[radius, 0.009, 5, 72]} /><meshBasicMaterial color="#22ff67" transparent opacity={0.28 - index * 0.04} /></mesh>)}
  </group>
}

function AlienStage() {
  return <group>
    {[0, 1, 2, 3, 4].map((index) => {
      const angle = index / 5 * Math.PI * 2
      return <group key={index} position={[Math.cos(angle) * 3.5, 0.3, Math.sin(angle) * 3.5]} rotation={[0, -angle, 0]}>
        <mesh scale={[0.34, 2.6, 0.28]}><octahedronGeometry args={[1, 0]} /><meshPhysicalMaterial color="#171022" emissive="#44245f" emissiveIntensity={0.34} roughness={0.22} metalness={0.58} clearcoat={0.7} /></mesh>
        <mesh position={[0, 1.5, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.58, 0.025, 6, 36]} /><meshBasicMaterial color="#b47aeb" transparent opacity={0.48} /></mesh>
      </group>
    })}
    {[1.4, 2.15, 2.9].map((radius, index) => <mesh key={radius} position={[0, 1.3, -3]} rotation={[0, 0, index * 0.22]}><torusGeometry args={[radius, 0.018, 6, 64]} /><meshBasicMaterial color={index === 1 ? '#774b9e' : '#39304c'} transparent opacity={0.42} /></mesh>)}
  </group>
}

function LuxuryStage() {
  return <group>
    <mesh position={[0, 1.65, -3.4]}><planeGeometry args={[12, 7]} /><meshPhysicalMaterial color="#eeeae2" roughness={0.5} clearcoat={0.25} side={THREE.DoubleSide} /></mesh>
    {[-1, 1].map((side) => <group key={side} position={[side * 3.15, 0.25, -1.8]}>
      <mesh><cylinderGeometry args={[0.22, 0.3, 3.6, 16]} /><meshPhysicalMaterial color="#e9e4dc" roughness={0.32} clearcoat={0.45} /></mesh>
      <mesh position={[0, 1.75, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.34, 0.055, 8, 32]} /><meshStandardMaterial color="#bc9141" metalness={0.82} roughness={0.2} /></mesh>
    </group>)}
    {[0, 1, 2, 3].map((index) => <mesh key={index} position={[-1.5 + index, -1.22 + (index % 2) * 0.08, -0.9 - index * 0.18]} scale={[0.5, 0.17 + index * 0.025, 0.5]}><sphereGeometry args={[1, 24, 12]} /><meshPhysicalMaterial color="#dbeef1" transparent opacity={0.48} transmission={0.62} thickness={0.5} roughness={0.08} clearcoat={1} /></mesh>)}
  </group>
}
