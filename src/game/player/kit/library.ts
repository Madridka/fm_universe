import { assetIds } from './assets'
import { isSavedKit, type SavedKit } from './kitFile'

// В списке и миниатюрах нужны только параметры формы. Изображения
// читаются из отдельного хранилища при применении или экспорте.
function openLibrary() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (!globalThis.indexedDB) throw new Error('В этом браузере нет доступа к IndexedDB.')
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

function read<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function transaction<T>(
  mode: IDBTransactionMode,
  action: (kits: IDBObjectStore, images: IDBObjectStore) => Promise<T>,
) {
  const db = await openLibrary()
  try {
    const tx = db.transaction(['kits', 'images'], mode)
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Error('Запись прервана.'))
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

export async function listKits() {
  return transaction('readonly', async (kits) => {
    const rows: unknown[] = await read(kits.getAll())
    const items: SavedKit[] = []
    for (const row of rows) {
      if (row && typeof row === 'object' && 'kit' in row && isSavedKit(row.kit)) items.push(row.kit)
    }
    items.sort((a, b) => b.updatedAt - a.updatedAt)
    return { items, skipped: rows.length - items.length }
  })
}

async function checkRevision(kits: IDBObjectStore, expected: SavedKit) {
  const row = await read(kits.get(expected.config.id))
  if (!isSavedKit(row?.kit) || row.kit.updatedAt !== expected.updatedAt) {
    throw new Error('Эта запись изменилась. Обновите список комплектов.')
  }
}

export function savedImages(kit: SavedKit) {
  return transaction('readonly', async (kits, images) => {
    await checkRevision(kits, kit)
    const files = new Map<string, Blob>()
    for (const id of assetIds(kit.config)) {
      const blob: unknown = await read(images.get(id))
      if (!(blob instanceof Blob)) throw new Error('В комплекте отсутствует изображение.')
      files.set(id, blob)
    }
    return files
  })
}

// Индекс проверяется уже после записи нового набора ссылок и в той же
// транзакции. При нехватке места откатывается и форма, и изображения.
async function cleanUp(kits: IDBObjectStore, images: IDBObjectStore, previous: SavedKit) {
  const links = kits.index('byImage')
  for (const id of assetIds(previous.config)) {
    if (!(await read(links.count(id)))) await read(images.delete(id))
  }
}

export function storeKit(kit: SavedKit, blobs: Map<string, Blob>, previous?: SavedKit) {
  return transaction('readwrite', async (kits, images) => {
    if (!isSavedKit(kit) || (previous && kit.config.id !== previous.config.id)) {
      throw new Error('Неверные данные комплекта.')
    }
    if (previous) await checkRevision(kits, previous)
    const assets = assetIds(kit.config)
    for (const id of assets) {
      const blob = blobs.get(id)
      if (!blob) throw new Error('В комплекте отсутствует изображение.')
      if (!(await read(images.count(id)))) await read(images.add(blob, id))
    }
    const row = { kit, assets }
    if (previous) {
      await read(kits.put(row))
      await cleanUp(kits, images, previous)
    } else await read(kits.add(row))
  })
}

export function deleteKit(kit: SavedKit) {
  return transaction('readwrite', async (kits, images) => {
    await checkRevision(kits, kit)
    await read(kits.delete(kit.config.id))
    await cleanUp(kits, images, kit)
  })
}
