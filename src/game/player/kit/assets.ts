import diagnosticsRu from '@/locales/ru/diagnostics.json'

import type { FootballKitConfig } from '@/game/player/kit/config'

export const maxImageBytes = 3 * 1024 * 1024
const maxSide = 2048
type Decoded = { blob: Blob; image: HTMLImageElement }
const decoded = new Map<string, Decoded>()
// Текущие комплекты могут одновременно использоваться в разных экземплярах приложения.
const active = new Map<object, Set<string>>()

/** Выделяет идентификатор новой записи. */
export const newId = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

/** Перечисляет идентификаторы изображений формы. */
export const assetIds = (kit: FootballKitConfig) => {
  // Выключенные нашивки тоже могут быть включены после восстановления формы.
  return [...new Set(kit.branding.map(b => b.assetId).filter(id => !id.startsWith('demo:')))]
}

/** Декодирует входные данные. */
const decode = async (blob: Blob): Promise<Decoded> => {
  if (!(blob instanceof Blob) || !blob.size || blob.size > maxImageBytes) {
    throw new Error(diagnosticsRu.selectANonEmptyImageUp)
  }
  const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer())
  /** Проверяет соответствие условию. */
  const matches = (...signature: number[]) => signature.every((b, i) => header[i] === b)
  const webp = matches(82, 73, 70, 70) && String.fromCharCode(...header.slice(8)) === 'WEBP'
  if (
    !(blob.type === 'image/png' && matches(137, 80, 78, 71, 13, 10, 26, 10)) &&
    !(blob.type === 'image/jpeg' && matches(255, 216, 255)) &&
    !(blob.type === 'image/webp' && webp)
  ) {
    throw new Error(diagnosticsRu.onlyPngWebpAndJpegAre)
  }

  const image = new Image()
  const url = URL.createObjectURL(blob)
  try {
    // Проверяем размер до явного декодирования в растр.
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error(diagnosticsRu.couldNotReadImage))
      image.src = url
    })
    if ([image.naturalWidth, image.naturalHeight].some(n => n < 1 || n > maxSide)) {
      throw new Error(diagnosticsRu.imageDimensionsMustBeBetween1)
    }
    await image.decode()
    return { blob, image }
  } catch (error) {
    URL.revokeObjectURL(url)
    if (error instanceof DOMException) throw new Error(diagnosticsRu.damagedImage, { cause: error })
    throw error
  }
}

/** Проверяет формат и ограничения изображения. */
export const validateImage = async (blob: Blob) => {
  const { image } = await decode(blob)
  URL.revokeObjectURL(image.src)
}

/** Загружает изображение в кеш. */
export const loadAsset = async (file: File) => {
  const id = newId()
  decoded.set(id, await decode(file))
  return id
}

/** Находит загруженное изображение. */
export const getAsset = (id: string) => {
  return decoded.get(id)?.image
}

/** Перечисляет изображения комплекта. */
export const activeImages = (kit: FootballKitConfig) => {
  return new Map(
    assetIds(kit).map(id => {
      const asset = decoded.get(id)
      if (!asset) throw new Error(diagnosticsRu.uploadTheMissingImageAgain)
      return [id, asset.blob] as const
    }),
  )
}

/** Освобождает неиспользуемое изображение. */
export const discardAsset = (id: string) => {
  const item = decoded.get(id)
  if (!item) return
  for (const ids of active.values()) if (ids.has(id)) return
  URL.revokeObjectURL(item.image.src)
  decoded.delete(id)
}

/** Сохраняет используемые изображения и освобождает остальные. */
export const retainAssets = (owner: object, ...kits: FootballKitConfig[]) => {
  const previous = active.get(owner)
  const ids = new Set(kits.flatMap(assetIds))
  if (ids.size) active.set(owner, ids)
  else active.delete(owner)
  if (previous) for (const id of previous) discardAsset(id)
}

// Применяем комплект только после успешной загрузки всех изображений.
// При ошибке или размонтировании редактора освобождаем временные URL.
/** Включает изображения комплекта в переносимую запись. */
export const withKitAssets = async (images: Map<string, Blob>, apply: () => void) => {
  const pending = new Map<string, Decoded>()
  try {
    for (const [id, blob] of images) {
      if (!decoded.has(id)) pending.set(id, await decode(blob))
    }
    for (const id of images.keys()) {
      if (!pending.has(id) && !decoded.has(id)) throw new Error(diagnosticsRu.kitChangedSelectAgain)
    }
    for (const [id, item] of pending) {
      if (decoded.has(id)) URL.revokeObjectURL(item.image.src)
      else decoded.set(id, item)
    }
    pending.clear()
    apply()
  } finally {
    for (const { image } of pending.values()) URL.revokeObjectURL(image.src)
    for (const id of images.keys()) discardAsset(id)
  }
}
