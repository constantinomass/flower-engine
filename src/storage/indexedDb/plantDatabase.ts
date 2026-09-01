import type { PlantMind } from '../../types/plant'

const DB_NAME = 'audio-plant'
const DB_VERSION = 2
const STORE = 'plants'
export const RECOGNITION_EVENT_STORE = 'recognition-events'
const ACTIVE_ID = 'active'

export const openAudioPlantDatabase = (): Promise<IDBDatabase> => new Promise((resolve, reject) => {
  const request = indexedDB.open(DB_NAME, DB_VERSION)
  request.onupgradeneeded = () => {
    if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE)
    if (!request.result.objectStoreNames.contains(RECOGNITION_EVENT_STORE)) {
      const events = request.result.createObjectStore(RECOGNITION_EVENT_STORE, { keyPath: 'id' })
      events.createIndex('timestamp', 'timestamp')
    }
  }
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

export class PlantRepository {
  async load(): Promise<PlantMind | undefined> {
    const database = await openAudioPlantDatabase()
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, 'readonly')
      const request = transaction.objectStore(STORE).get(ACTIVE_ID)
      request.onsuccess = () => resolve(request.result as PlantMind | undefined)
      request.onerror = () => reject(request.error)
      transaction.oncomplete = () => database.close()
    })
  }

  async save(plant: PlantMind): Promise<void> {
    const database = await openAudioPlantDatabase()
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, 'readwrite')
      transaction.objectStore(STORE).put(structuredClone(plant), ACTIVE_ID)
      transaction.oncomplete = () => { database.close(); resolve() }
      transaction.onerror = () => reject(transaction.error)
    })
  }

  async clear(): Promise<void> {
    const database = await openAudioPlantDatabase()
    return new Promise((resolve, reject) => {
      const transaction = database.transaction([STORE, RECOGNITION_EVENT_STORE], 'readwrite')
      transaction.objectStore(STORE).delete(ACTIVE_ID)
      transaction.objectStore(RECOGNITION_EVENT_STORE).clear()
      transaction.oncomplete = () => { database.close(); resolve() }
      transaction.onerror = () => reject(transaction.error)
    })
  }
}
