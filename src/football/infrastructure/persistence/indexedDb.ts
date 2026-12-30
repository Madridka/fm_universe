import { FootballError } from '@/football/domain/errors'

import type { WorldId } from '@/football/domain'
import type { SaveAdapter } from '@/football/infrastructure/persistence/index'

/** Открывает локальное хранилище. */
const openStorage = () => {
  return new Promise<IDBDatabase>((resolve, reject) => {
    /** Отмечает недоступность сценария. */
    const unavailable = () =>
      reject(
        new FootballError(
          'noStorage',
          'Нет доступа к IndexedDB. Проверьте настройки браузера.',
          {},
        ),
      )
    try {
      const request = indexedDB.open('fm-universe-worlds', 1)
      request.onupgradeneeded = () => {
        request.result.createObjectStore('worlds')
        request.result.createObjectStore('summaries', { keyPath: 'id' })
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = unavailable
      request.onblocked = () => {
        request.onsuccess = () => request.result.close()
        reject(
          new FootballError(
            'blockedStorage',
            'Закройте другие вкладки FM Universe и повторите попытку.',
            {},
          ),
        )
      }
    } catch {
      unavailable()
    }
  })
}

// Описание и содержимое изменяются в одной транзакции. Для списка нужны только описания.
/** Выполняет операцию в транзакции IndexedDB. */
const transaction = async <T>(
  mode: IDBTransactionMode,
  action: (worlds: IDBObjectStore, summaries: IDBObjectStore) => IDBRequest<T>,
) => {
  const db = await openStorage()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(['worlds', 'summaries'], mode)
      tx.onabort = () =>
        reject(
          new FootballError(
            'abortedStorage',
            'Операция с сохранениями прервана. Проверьте доступ к хранилищу и свободное место.',
            {},
          ),
        )
      try {
        const request = action(tx.objectStore('worlds'), tx.objectStore('summaries'))
        tx.oncomplete = () => resolve(request.result)
      } catch (error) {
        tx.abort()
        reject(error)
      }
    })
  } finally {
    db.close()
  }
}

export const indexedDb: SaveAdapter = {
  async write(summary, json, insert) {
    await transaction('readwrite', (worlds, summaries) => {
      if (insert) worlds.add(json, summary.id)
      else worlds.put(json, summary.id)
      return insert ? summaries.add(summary) : summaries.put(summary)
    })
  },
  read(id: WorldId) {
    return transaction<string | undefined>('readonly', worlds => worlds.get(id))
  },
  list() {
    return transaction('readonly', (_, summaries) => summaries.getAll())
  },
  async remove(id: WorldId) {
    await transaction('readwrite', (worlds, summaries) => {
      worlds.delete(id)
      return summaries.delete(id)
    })
  },
}
