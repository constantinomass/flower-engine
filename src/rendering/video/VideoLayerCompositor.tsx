import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { AudioPlantController } from '../../app/AudioPlantController'
import type { VideoProcessSettings } from '../../types/video'
import { videoMixBus } from '../../video/VideoMixBus'
import { useVideoLayers } from '../../video/useVideoLayers'

const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const fragmentShader = `
uniform sampler2D uVideo;
uniform float uTime;
uniform float uAudio;
uniform float uPulse;
uniform float uOpacity;
uniform float uReactivity;
uniform float uDistortion;
uniform float uChromatic;
uniform float uScanlines;
uniform float uKaleidoscope;
uniform float uPosterize;
uniform float uPixelation;
uniform float uMirror;
uniform float uContrast;
uniform float uSaturation;
uniform float uInvert;
varying vec2 vUv;

vec2 kaleido(vec2 uv, float amount) {
  vec2 p = uv - 0.5;
  float radius = length(p);
  float segments = 2.0 + floor(amount * 10.0);
  float sector = 6.2831853 / segments;
  float angle = mod(atan(p.y, p.x), sector);
  angle = abs(angle - sector * 0.5);
  return 0.5 + vec2(cos(angle), sin(angle)) * radius;
}

void main() {
  vec2 uv = vUv;
  vec2 mirrored = vec2(abs(uv.x - 0.5) * 2.0, uv.y);
  uv = mix(uv, mirrored, uMirror);
  if (uKaleidoscope > 0.01) uv = mix(uv, kaleido(uv, uKaleidoscope), smoothstep(0.0, 0.35, uKaleidoscope));
  vec2 pixelGrid = mix(vec2(960.0, 540.0), vec2(18.0, 10.0), uPixelation);
  uv = mix(uv, (floor(uv * pixelGrid) + 0.5) / pixelGrid, uPixelation);
  float motion = uDistortion * (0.006 + uAudio * uReactivity * 0.018);
  uv.x += sin(uv.y * 19.0 + uTime * 0.7) * motion;
  uv.y += cos(uv.x * 13.0 - uTime * 0.43) * motion * 0.55;
  vec2 shift = vec2((0.0005 + uPulse * 0.004) * uChromatic * (1.0 + uReactivity), 0.0);
  vec4 centre = texture2D(uVideo, uv);
  vec3 colour = vec3(texture2D(uVideo, uv + shift).r, centre.g, texture2D(uVideo, uv - shift).b);
  if (uPosterize > 0.01) {
    float levels = mix(28.0, 3.0, uPosterize);
    colour = floor(colour * levels) / levels;
  }
  float luminance = dot(colour, vec3(0.2126, 0.7152, 0.0722));
  colour = mix(vec3(luminance), colour, uSaturation);
  colour = (colour - 0.5) * uContrast + 0.5;
  colour = mix(colour, 1.0 - colour, uInvert);
  colour *= 1.0 - uScanlines * (0.08 + 0.08 * sin(vUv.y * 900.0 + uTime * 5.0));
  float reactiveAlpha = centre.a * uOpacity * (1.0 + uAudio * uReactivity * 0.28);
  gl_FragColor = vec4(colour, clamp(reactiveAlpha, 0.0, 1.0));
}`

export function VideoLayerCompositor({ controller }: { controller: AudioPlantController }) {
  const snapshot = useVideoLayers()
  const routed = snapshot.layers.filter((layer) => layer.mixEnabled && (snapshot.compositeMode === 'merged' || layer.id === snapshot.activeLayerId))
  const reactivity = routed.length ? routed.reduce((total, layer) => total + layer.reactivity, 0) / routed.length : 0
  return snapshot.setEnabled && routed.length ? <MixedVideoSurface processes={snapshot.processes} reactivity={reactivity} opacity={snapshot.setOpacity} controller={controller} /> : null
}

function MixedVideoSurface({ processes, reactivity, opacity, controller }: { processes: VideoProcessSettings; reactivity: number; opacity: number; controller: AudioPlantController }) {
  const mesh = useRef<THREE.Mesh>(null)
  const renderedMixRevision = useRef(-1)
  const cameraDirection = useMemo(() => new THREE.Vector3(), [])
  const plantOrigin = useMemo(() => new THREE.Vector3(), [])
  const mixCanvas = useMemo(() => videoMixBus.getCanvas(), [])
  const texture = useMemo(() => {
    const value = new THREE.CanvasTexture(mixCanvas)
    value.colorSpace = THREE.SRGBColorSpace
    value.minFilter = THREE.LinearFilter
    value.magFilter = THREE.LinearFilter
    value.generateMipmaps = false
    value.needsUpdate = true
    return value
  }, [mixCanvas])
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: {
      uVideo: { value: texture }, uTime: { value: 0 }, uAudio: { value: 0 }, uPulse: { value: 0 }, uOpacity: { value: opacity }, uReactivity: { value: reactivity },
      uDistortion: { value: processes.distortion }, uChromatic: { value: processes.chromaticShift }, uScanlines: { value: processes.scanlines }, uKaleidoscope: { value: processes.kaleidoscope }, uPosterize: { value: processes.posterize },
      uPixelation: { value: processes.pixelation }, uMirror: { value: processes.mirror }, uContrast: { value: processes.contrast }, uSaturation: { value: processes.saturation }, uInvert: { value: processes.invert },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    toneMapped: false,
  }), [texture])

  useEffect(() => () => texture?.dispose(), [texture])
  useEffect(() => () => material?.dispose(), [material])
  useEffect(() => {
    material.uniforms.uReactivity.value = reactivity
    material.uniforms.uOpacity.value = opacity
    material.uniforms.uDistortion.value = processes.distortion
    material.uniforms.uChromatic.value = processes.chromaticShift
    material.uniforms.uScanlines.value = processes.scanlines
    material.uniforms.uKaleidoscope.value = processes.kaleidoscope
    material.uniforms.uPosterize.value = processes.posterize
    material.uniforms.uPixelation.value = processes.pixelation
    material.uniforms.uMirror.value = processes.mirror
    material.uniforms.uContrast.value = processes.contrast
    material.uniforms.uSaturation.value = processes.saturation
    material.uniforms.uInvert.value = processes.invert
  }, [material, opacity, reactivity, processes])

  useFrame(({ clock, camera, size }) => {
    if (!mesh.current) return
    const reactive = controller.getReactive()
    videoMixBus.render(performance.now(), reactive.luminosity)
    const mixRevision = videoMixBus.getRevision()
    if (renderedMixRevision.current !== mixRevision) {
      renderedMixRevision.current = mixRevision
      texture.needsUpdate = true
    }
    material.uniforms.uTime.value = clock.elapsedTime
    material.uniforms.uAudio.value = reactive.luminosity
    material.uniforms.uPulse.value = reactive.pulse
    const expansion = 1 + reactive.displacement * reactivity * 0.025
    const distance = camera.position.distanceTo(plantOrigin) + 2.35
    camera.getWorldDirection(cameraDirection)
    mesh.current.position.copy(camera.position).addScaledVector(cameraDirection, distance)
    mesh.current.quaternion.copy(camera.quaternion)
    const perspective = camera as THREE.PerspectiveCamera
    const height = 2 * Math.tan(THREE.MathUtils.degToRad(perspective.fov) * 0.5) * distance / perspective.zoom
    mesh.current.scale.set(height * (size.width / Math.max(1, size.height)) * expansion, height * expansion, 1)
  })

  return <mesh ref={mesh} renderOrder={-100} frustumCulled={false}>
    <planeGeometry args={[1, 1]} />
    <primitive object={material} attach="material" />
  </mesh>
}
