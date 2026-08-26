export type VideoBlendMode = 'normal' | 'screen' | 'add'
export type VideoCompositeMode = 'merged' | 'single'

export interface VideoLayerState {
  id: string
  name: string
  src: string
  duration: number
  playing: boolean
  visible: boolean
  opacity: number
  reactivity: number
  playbackRate: number
  blendMode: VideoBlendMode
}

export interface VideoProcessSettings {
  distortion: number
  chromaticShift: number
  scanlines: number
  kaleidoscope: number
  posterize: number
}

export interface VideoEngineSnapshot {
  layers: VideoLayerState[]
  compositeMode: VideoCompositeMode
  activeLayerId?: string
  synchronized: boolean
  loop: boolean
  processes: VideoProcessSettings
  error?: string
}

export const defaultVideoProcesses: VideoProcessSettings = {
  distortion: 0.08,
  chromaticShift: 0.04,
  scanlines: 0.08,
  kaleidoscope: 0,
  posterize: 0,
}
