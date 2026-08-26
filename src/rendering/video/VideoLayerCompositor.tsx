import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { AudioPlantController } from '../../app/AudioPlantController'
import type { VideoLayerState, VideoProcessSettings } from '../../types/video'
import { videoLayerEngine } from '../../video/VideoLayerEngine'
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
  if (uKaleidoscope > 0.01) uv = mix(uv, kaleido(uv, uKaleidoscope), smoothstep(0.0, 0.35, uKaleidoscope));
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
  colour *= 1.0 - uScanlines * (0.08 + 0.08 * sin(vUv.y * 900.0 + uTime * 5.0));
  float reactiveAlpha = uOpacity * (1.0 + uAudio * uReactivity * 0.28);
  gl_FragColor = vec4(colour, clamp(reactiveAlpha, 0.0, 1.0));
}`

export function VideoLayerCompositor({ controller }: { controller: AudioPlantController }) {
  const snapshot = useVideoLayers()
  const visible = snapshot.layers.filter((layer) => layer.visible && (snapshot.compositeMode === 'merged' || layer.id === snapshot.activeLayerId))
  return <group name="video-layer-compositor">
    {visible.map((layer, index) => <VideoSurface key={layer.id} layer={layer} processes={snapshot.processes} index={index} controller={controller} />)}
  </group>
}

function VideoSurface({ layer, processes, index, controller }: { layer: VideoLayerState; processes: VideoProcessSettings; index: number; controller: AudioPlantController }) {
  const mesh = useRef<THREE.Mesh>(null)
  const media = videoLayerEngine.getMediaElement(layer.id)
  const texture = useMemo(() => {
    if (!media) return undefined
    const value = media instanceof HTMLVideoElement ? new THREE.VideoTexture(media) : new THREE.Texture(media)
    value.colorSpace = THREE.SRGBColorSpace
    value.minFilter = THREE.LinearFilter
    value.magFilter = THREE.LinearFilter
    value.generateMipmaps = false
    value.needsUpdate = true
    return value
  }, [media])
  const material = useMemo(() => texture ? new THREE.ShaderMaterial({
    uniforms: {
      uVideo: { value: texture }, uTime: { value: 0 }, uAudio: { value: 0 }, uPulse: { value: 0 }, uOpacity: { value: layer.opacity }, uReactivity: { value: layer.reactivity },
      uDistortion: { value: processes.distortion }, uChromatic: { value: processes.chromaticShift }, uScanlines: { value: processes.scanlines }, uKaleidoscope: { value: processes.kaleidoscope }, uPosterize: { value: processes.posterize },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    toneMapped: false,
    blending: layer.blendMode === 'add' ? THREE.AdditiveBlending : layer.blendMode === 'screen' ? THREE.CustomBlending : THREE.NormalBlending,
    blendEquation: layer.blendMode === 'screen' ? THREE.AddEquation : undefined,
    blendSrc: layer.blendMode === 'screen' ? THREE.OneFactor : undefined,
    blendDst: layer.blendMode === 'screen' ? THREE.OneMinusSrcColorFactor : undefined,
  }) : undefined, [texture, layer.blendMode])

  useEffect(() => () => texture?.dispose(), [texture])
  useEffect(() => () => material?.dispose(), [material])
  useEffect(() => {
    if (!material) return
    material.uniforms.uOpacity.value = layer.opacity
    material.uniforms.uReactivity.value = layer.reactivity
    material.uniforms.uDistortion.value = processes.distortion
    material.uniforms.uChromatic.value = processes.chromaticShift
    material.uniforms.uScanlines.value = processes.scanlines
    material.uniforms.uKaleidoscope.value = processes.kaleidoscope
    material.uniforms.uPosterize.value = processes.posterize
  }, [material, layer.opacity, layer.reactivity, processes])

  useFrame(({ clock }) => {
    if (!material || !mesh.current) return
    const reactive = controller.getReactive()
    material.uniforms.uTime.value = clock.elapsedTime
    material.uniforms.uAudio.value = reactive.luminosity
    material.uniforms.uPulse.value = reactive.pulse
    if (layer.mediaKind === 'gif' && layer.playing && texture) texture.needsUpdate = true
    const expansion = 1 + reactive.displacement * layer.reactivity * 0.025
    mesh.current.scale.set(9 * expansion, 4.8 * expansion, 1)
  })

  if (!material) return null
  return <mesh ref={mesh} position={[0, 0.25, -4.15 + index * 0.012]} scale={[9, 4.8, 1]} renderOrder={-20 + index} frustumCulled={false}>
    <planeGeometry args={[1, 1]} />
    <primitive object={material} attach="material" />
  </mesh>
}
