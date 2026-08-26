export type VideoBlendMode = 'normal' | 'multiply' | 'screen' | 'add' | 'subtract' | 'darken' | 'lighten' | 'exclusion'
export type VideoCompositeMode = 'merged' | 'single'
export type PlantScreenContent = 'video' | 'image' | 'audio' | 'data'

export interface VideoLayerState {
  id: string
  name: string
  src: string
  mediaKind: 'video' | 'gif'
  duration: number
  playing: boolean
  visible: boolean
  outputEnabled: boolean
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

export interface ScreenImageState {
  id: string
  name: string
  src: string
}

export interface PlantScreenSettings {
  enabled: boolean
  count: number
  content: PlantScreenContent
  videoLayerId?: string
  imageId?: string
  reactivity: number
}

export interface VideoEngineSnapshot {
  layers: VideoLayerState[]
  compositeMode: VideoCompositeMode
  activeLayerId?: string
  synchronized: boolean
  loop: boolean
  autoPreview: boolean
  processes: VideoProcessSettings
  screenImages: ScreenImageState[]
  plantScreens: PlantScreenSettings
  error?: string
}

export const defaultPlantScreens: PlantScreenSettings = { enabled: false, count: 4, content: 'video', reactivity: 0.7 }

export const defaultVideoProcesses: VideoProcessSettings = {
  distortion: 0.08,
  chromaticShift: 0.04,
  scanlines: 0.08,
  kaleidoscope: 0,
  posterize: 0,
}
