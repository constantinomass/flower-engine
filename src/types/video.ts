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
  mixEnabled: boolean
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
  pixelation: number
  mirror: number
  contrast: number
  saturation: number
  invert: number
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
  setEnabled: boolean
  setOpacity: number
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
  pixelation: 0,
  mirror: 0,
  contrast: 1,
  saturation: 1,
  invert: 0,
}
