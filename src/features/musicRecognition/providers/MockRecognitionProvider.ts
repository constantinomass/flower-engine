import type { RecognitionAudioTap, RecognitionProvider } from '../RecognitionProvider'
import type { RecognitionResult } from '../RecognitionResult'

const wait = (milliseconds: number) => new Promise((resolve) => window.setTimeout(resolve, milliseconds))

/** Explicit development provider. It never contacts or impersonates Shazam. */
export class MockRecognitionProvider implements RecognitionProvider {
  readonly id = 'mock' as const
  private operation = 0

  async startRecognition(_input: RecognitionAudioTap): Promise<RecognitionResult | null> {
    const operation = ++this.operation
    await wait(700)
    if (operation !== this.operation) return null
    return {
      id: crypto.randomUUID(),
      provider: 'mock',
      title: 'Archangel',
      artist: 'Burial',
      album: 'Untrue',
      genre: 'Electronic',
      recognisedAt: Date.now(),
      confidence: 0.96,
      rawMetadata: { simulated: true },
    }
  }

  async cancelRecognition(): Promise<void> { this.operation += 1 }
}
