import type { PlantMind } from '../../types/plant'

const DB_NAME = 'audio-plant'
const STORE = 'plants'
const ACTIVE_ID = 'active'

const openDatabase = (): Promise<IDBDatabase> => new Promise((resolve, reject) => {
  const request = indexedDB.open(DB_NAME, 1)
  request.onupgradeneeded = () => {
    if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE)
  }
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

export class PlantRepository {
  async load(): Promise<PlantMind | undefined> {
    const database = await openDatabase()
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, 'readonly')
      const request = transaction.objectStore(STORE).get(ACTIVE_ID)
      request.onsuccess = () => resolve(request.result as PlantMind | undefined)
      request.onerror = () => reject(request.error)
      transaction.oncomplete = () => database.close()
    })
  }

  async save(plant: PlantMind): Promise<void> {
    const database = await openDatabase()
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, 'readwrite')
      transaction.objectStore(STORE).put(structuredClone(plant), ACTIVE_ID)
      transaction.oncomplete = () => { database.close(); resolve() }
      transaction.onerror = () => reject(transaction.error)
    })
  }

  async clear(): Promise<void> {
    const database = await openDatabase()
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, 'readwrite')
      transaction.objectStore(STORE).delete(ACTIVE_ID)
      transaction.oncomplete = () => { database.close(); resolve() }
      transaction.onerror = () => reject(transaction.error)
    })
  }
}
