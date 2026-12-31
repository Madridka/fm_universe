import type { PlayerSnapshotId } from '@/football/domain'

/** Хранит только фотографии срезов в отдельной базе, не меняя версию хранилища миров. */
export const portraitTransaction = async (id: PlayerSnapshotId, file?: Blob | null) => {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('fm-universe-portraits', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('photos')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => resolve(open.result)
  })
  try {
    return await new Promise<Blob | undefined>((resolve, reject) => {
      const tx = database.transaction('photos', file === undefined ? 'readonly' : 'readwrite')
      const table = tx.objectStore('photos')
      const request = file === undefined ? table.get(id) : file ? table.put(file, id) : table.delete(id)
      tx.onabort = () => reject(tx.error)
      tx.oncomplete = () => {
        const value: unknown = request.result
        resolve(value instanceof Blob ? value : undefined)
      }
    })
  } finally {
    database.close()
  }
}
