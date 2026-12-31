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
      const request = indexedDB.open('fm-universe-worlds', 3)
      request.onupgradeneeded = event => {
        if (event.oldVersion < 1) {
          request.result.createObjectStore('worlds')
          request.result.createObjectStore('summaries', { keyPath: 'id' })
        }
        if (event.oldVersion < 2) request.result.createObjectStore('playerProfiles')
        if (event.oldVersion < 3) request.result.createObjectStore('decisionScenarios')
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

/** Закрывает соединение после фиксации транзакции или её отмены. */
export const runStorageTransaction = async <T>(
  stores: string[],
  mode: IDBTransactionMode,
  action: (tx: IDBTransaction) => IDBRequest<T>,
) => {
  const db = await openStorage()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(stores, mode)
      tx.onabort = () =>
        reject(
          new FootballError(
            'abortedStorage',
            'Операция с сохранениями прервана. Проверьте доступ к хранилищу и свободное место.',
            {},
          ),
        )
      try {
        const request = action(tx)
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

/** Согласует описание и содержимое мира в одной транзакции независимо от профилей редактора. */
const transaction = <T>(
  mode: IDBTransactionMode,
  action: (worlds: IDBObjectStore, summaries: IDBObjectStore) => IDBRequest<T>,
) =>
  runStorageTransaction(['worlds', 'summaries'], mode, tx =>
    action(tx.objectStore('worlds'), tx.objectStore('summaries')),
  )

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
