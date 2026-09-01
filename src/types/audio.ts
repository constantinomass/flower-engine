export type AudioSourceType = 'microphone' | 'file' | 'synthplant' | 'drone' | 'plant-synth' | 'system' | 'stream'

export interface AudioSource {
  readonly id: string
  readonly type: AudioSourceType
  readonly label: string
  start(context: AudioContext): Promise<void>
  stop(): Promise<void>
  getAudioNode(): AudioNode
  /** Optional read-only handles used by sensory branches such as recognition. */
  getMediaStream?(): MediaStream | undefined
  getFile?(): File | undefined
}

export interface AudioFrame {
  timestamp: number
  spectrum: number[]
  chroma: number[]
  dominantPitchClass: number
  tonalConfidence: number
  rms: number
  peak: number
  bass: number
  lowMid: number
  mid: number
  highMid: number
  high: number
  centroid: number
  flatness: number
  transient: number
  beatProbability: number
  semantic: SemanticAudioFeatures
}

export interface SemanticAudioFeatures {
  bassEnergy: number
  lowMidEnergy: number
  midEnergy: number
  highMidEnergy: number
  trebleEnergy: number
  spectralFlux: number
  transientStrength: number
  overallEnergy: number
}

export type MusicCategory = 'ambient' | 'rhythmic-electronic' | 'organic-acoustic' | 'noise-industrial' | 'melodic-tonal'

export interface MusicClassification {
  category: MusicCategory | 'hybrid'
  confidence: number
  tags: string[]
  affinities: Record<MusicCategory, number>
}

export interface AudioFeatureSummary extends Omit<AudioFrame, 'timestamp'> {
  duration: number
  frameCount: number
}

export interface ReactiveVisualState {
  pulse: number
  tension: number
  displacement: number
  luminosity: number
  particleExcitation: number
  turbulence: number
  bloom: number
  movementRate: number
}

export const dormantReactiveState: ReactiveVisualState = {
  pulse: 0, tension: 0.08, displacement: 0.03, luminosity: 0.12,
  particleExcitation: 0, turbulence: 0.05, bloom: 0.03, movementRate: 0.08,
}
