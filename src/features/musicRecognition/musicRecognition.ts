import { controller } from '../../app/AudioPlantController'
import { micTempoMatcher } from '../../audio/tempo/MicTempoMatcher'
import { MusicRecognitionService } from './MusicRecognitionService'
import { MockRecognitionProvider } from './providers/MockRecognitionProvider'
import { IndexedDbRecognitionStore } from './RecognitionStore'

export const musicRecognitionService = new MusicRecognitionService({
  provider: new MockRecognitionProvider(),
  store: new IndexedDbRecognitionStore(),
  events: controller.bus,
  getAudioTap: () => controller.audio.getRecognitionTap(),
  getContext: () => {
    const frame = controller.getAudioFrame()
    const plant = controller.getSnapshot().plant
    const tempo = micTempoMatcher.getSnapshot()
    return {
      sessionId: controller.getCurrentSessionId(),
      audioFeatures: frame ? {
        rms: frame.rms,
        spectralCentroid: frame.centroid,
        bassEnergy: frame.semantic.bassEnergy,
        midEnergy: frame.semantic.midEnergy,
        highEnergy: frame.semantic.trebleEnergy,
        bpmEstimate: tempo.bpm || undefined,
      } : undefined,
      plantState: {
        plantId: plant.id,
        generation: plant.generation,
        phenotypeRevision: plant.phenotype.revision,
        metrics: { ...plant.metabolism },
      },
    }
  },
})
