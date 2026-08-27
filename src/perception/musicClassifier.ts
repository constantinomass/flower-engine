import type { AudioFrame, MusicCategory, MusicClassification } from '../types/audio'

export function classifyMusic(frame: AudioFrame): MusicClassification {
  const rhythmic = frame.beatProbability * 0.55 + frame.transient * 0.45
  const noisy = frame.flatness * 0.65 + frame.highMid * 0.35
  const atmospheric = (1 - frame.transient) * 0.45 + (1 - frame.rms) * 0.2 + frame.high * 0.15
  const tonal = frame.tonalConfidence * 0.75 + (1 - frame.flatness) * 0.25
  const organic = (1 - frame.flatness) * 0.45 + frame.lowMid * 0.3 - rhythmic * 0.1
  const scores: Array<[MusicCategory, number]> = [
    ['ambient', atmospheric], ['rhythmic-electronic', rhythmic], ['organic-acoustic', organic],
    ['noise-industrial', noisy], ['melodic-tonal', tonal],
  ] as const
  const sorted = [...scores].sort((a, b) => b[1] - a[1])
  const category = sorted[0][1] - sorted[1][1] < 0.08 ? 'hybrid' : sorted[0][0]
  const tags = [
    frame.centroid > 0.5 ? 'bright' : 'dark', frame.flatness > 0.45 ? 'textural' : 'harmonic',
    rhythmic > 0.45 ? 'pulse-led' : 'spacious', frame.rms > 0.32 ? 'intense' : 'restrained',
  ]
  const peak = Math.max(0.001, ...scores.map(([, score]) => score))
  const affinities = Object.fromEntries(scores.map(([name, score]) => [name, Math.max(0, Math.min(1, score / peak))])) as Record<MusicCategory, number>
  return { category, confidence: Math.min(1, 0.38 + Math.abs(sorted[0][1] - sorted[1][1]) * 1.8), tags, affinities }
}
