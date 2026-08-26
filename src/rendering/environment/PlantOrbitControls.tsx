import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

interface PlantOrbitControlsProps {
  target: [number, number, number]
  cameraPosition?: [number, number, number]
  resetToken?: number
  enablePan?: boolean
  screenSpacePanning?: boolean
  minDistance: number
  maxDistance: number
  minPolarAngle?: number
  maxPolarAngle?: number
  autoRotate: boolean
  autoRotateSpeed: number
  dampingFactor: number
}

export function PlantOrbitControls({ target, cameraPosition, resetToken = 0, enablePan = false, screenSpacePanning = false, minDistance, maxDistance, minPolarAngle = 0, maxPolarAngle = Math.PI, autoRotate, autoRotateSpeed, dampingFactor }: PlantOrbitControlsProps) {
  const { camera, gl } = useThree()
  const controls = useMemo(() => new OrbitControls(camera, gl.domElement), [camera, gl])

  useEffect(() => {
    controls.enableDamping = true
    controls.enablePan = enablePan
    controls.screenSpacePanning = screenSpacePanning
    controls.minDistance = minDistance
    controls.maxDistance = maxDistance
    controls.minPolarAngle = minPolarAngle
    controls.maxPolarAngle = maxPolarAngle
    controls.autoRotate = autoRotate
    controls.autoRotateSpeed = autoRotateSpeed
    controls.dampingFactor = dampingFactor
    controls.target.set(...target)
    controls.update()
  }, [autoRotate, autoRotateSpeed, controls, dampingFactor, enablePan, maxDistance, maxPolarAngle, minDistance, minPolarAngle, screenSpacePanning, target])

  useEffect(() => {
    if (cameraPosition) camera.position.set(...cameraPosition)
    controls.target.set(...target)
    controls.update()
  }, [camera, cameraPosition, controls, resetToken, target])

  useEffect(() => () => controls.dispose(), [controls])
  useFrame(() => controls.update())
  return null
}
