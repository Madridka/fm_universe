import { assetIds } from '@/game/player/kit/assets'
import { isSavedKit } from '@/game/player/kit/kitFile'

import diagnosticsRu from '@/locales/ru/diagnostics.json'

import type { SavedKit } from '@/game/player/kit/kitFile'

// В списке и миниатюрах нужны только параметры формы. Изображения
// читаются из отдельного хранилища при применении или экспорте.
/** Открывает библиотеку формы. */
const openLibrary = () => {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (!globalThis.indexedDB) throw new Error(diagnosticsRu.indexeddbUnavailableInThisBrowser)
    const request = indexedDB.open('fm-universe-kits', 1)
    request.onupgradeneeded = () => {
      const db = request.result
      db.createObjectStore('images')
      const kits = db.createObjectStore('kits', { keyPath: 'kit.config.id' })
      kits.createIndex('byImage', 'assets', { multiEntry: true })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => {
      request.onsuccess = () => request.result.close()
      reject(new Error('Закройте другие вкладки FM Universe и повторите попытку.'))
    }
  })
}

/** Читает данные источника. */
const read = <T>(request: IDBRequest<T>) => {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

/** Выполняет операцию в транзакции IndexedDB. */
const transaction = async <T>(
  mode: IDBTransactionMode,
  action: (kits: IDBObjectStore, images: IDBObjectStore) => Promise<T>,
) => {
  const db = await openLibrary()
  try {
    const tx = db.transaction(['kits', 'images'], mode)
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Error(diagnosticsRu.writeInterrupted))
    })
    try {
      const value = await action(tx.objectStore('kits'), tx.objectStore('images'))
      await done
      return value
    } catch (error) {
      try {
        tx.abort()
      } catch {
        /* Транзакция уже завершилась. */
      }
      await done.catch(() => {})
      throw error
    }
  } finally {
    db.close()
  }
}

/** Читает список комплектов из библиотеки. */
export const listKits = async () => {
  return transaction('readonly', async kits => {
    const rows: unknown[] = await read(kits.getAll())
    const items: SavedKit[] = []
    for (const row of rows) {
      if (row && typeof row === 'object' && 'kit' in row && isSavedKit(row.kit)) items.push(row.kit)
    }
    items.sort((a, b) => b.updatedAt - a.updatedAt)
    return { items, skipped: rows.length - items.length }
  })
}

/** Проверяет совместимость ревизии. */
const checkRevision = async (kits: IDBObjectStore, expected: SavedKit) => {
  const row = await read(kits.get(expected.config.id))
  if (!isSavedKit(row?.kit) || row.kit.updatedAt !== expected.updatedAt) {
    throw new Error(diagnosticsRu.entryChangedRefreshTheKitList)
  }
}

/** Перечисляет сохранённые изображения. */
export const savedImages = (kit: SavedKit) => {
  return transaction('readonly', async (kits, images) => {
    await checkRevision(kits, kit)
    const files = new Map<string, Blob>()
    for (const id of assetIds(kit.config)) {
      const blob: unknown = await read(images.get(id))
      if (!(blob instanceof Blob)) throw new Error(diagnosticsRu.missingKitImage)
      files.set(id, blob)
    }
    return files
  })
}

// Индекс проверяется уже после записи нового набора ссылок и в той же
// транзакции. При нехватке места откатывается и форма, и изображения.
/** Освобождает временные ресурсы. */
const cleanUp = async (kits: IDBObjectStore, images: IDBObjectStore, previous: SavedKit) => {
  const links = kits.index('byImage')
  for (const id of assetIds(previous.config)) {
    if (!(await read(links.count(id)))) await read(images.delete(id))
  }
}

/** Записывает комплект в библиотеку. */
export const storeKit = (kit: SavedKit, blobs: Map<string, Blob>, previous?: SavedKit) => {
  return transaction('readwrite', async (kits, images) => {
    if (!isSavedKit(kit) || (previous && kit.config.id !== previous.config.id)) {
      throw new Error(diagnosticsRu.invalidKitData)
    }
    if (previous) await checkRevision(kits, previous)
    const assets = assetIds(kit.config)
    for (const id of assets) {
      const blob = blobs.get(id)
      if (!blob) throw new Error(diagnosticsRu.missingKitImage)
      if (!(await read(images.count(id)))) await read(images.add(blob, id))
    }
    const row = { kit, assets }
    if (previous) {
      await read(kits.put(row))
      await cleanUp(kits, images, previous)
    } else await read(kits.add(row))
  })
}

/** Удаляет комплект из библиотеки. */
export const deleteKit = (kit: SavedKit) => {
  return transaction('readwrite', async (kits, images) => {
    await checkRevision(kits, kit)
    await read(kits.delete(kit.config.id))
    await cleanUp(kits, images, kit)
  })
}
