import { openAudioPlantDatabase, RECOGNITION_EVENT_STORE } from '../../storage/indexedDb/plantDatabase'
import type { PlantListeningEvent } from './recognitionEvents'

export interface RecognitionStore {
  list(): Promise<PlantListeningEvent[]>
  append(event: PlantListeningEvent): Promise<void>
}

/** Uses the existing Audio Plant IndexedDB database and upgrade lifecycle. */
export class IndexedDbRecognitionStore implements RecognitionStore {
  async list(): Promise<PlantListeningEvent[]> {
    const database = await openAudioPlantDatabase()
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(RECOGNITION_EVENT_STORE, 'readonly')
      const request = transaction.objectStore(RECOGNITION_EVENT_STORE).getAll()
      request.onsuccess = () => resolve((request.result as PlantListeningEvent[]).sort((a, b) => b.timestamp - a.timestamp))
      request.onerror = () => reject(request.error)
      transaction.oncomplete = () => database.close()
    })
  }

  async append(event: PlantListeningEvent): Promise<void> {
    const database = await openAudioPlantDatabase()
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(RECOGNITION_EVENT_STORE, 'readwrite')
      transaction.objectStore(RECOGNITION_EVENT_STORE).put(structuredClone(event))
      transaction.oncomplete = () => { database.close(); resolve() }
      transaction.onerror = () => reject(transaction.error)
    })
  }
}
