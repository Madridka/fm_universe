import { contactShadow } from '@/game/world/ContactShadow'

import type { BufferGeometry, CanvasTexture, MeshStandardMaterial } from 'three'

interface Entry<T> {
  value: T
  owners: number
}

// Один слот на ресурс детали. Записи без владельцев сразу покидают кеш.
// Для перекраски разрешена запись только в ресурс с одним владельцем.
export class ResourcePool<T extends { dispose(): void }> {
  private entries = new Map<string, Entry<T>>()

  /** Определяет место элемента в наборе. */
  slot() {
    let current: Entry<T> | undefined
    let currentKey = ''
    /** Очищает текущее состояние. */
    const clear = () => {
      if (!current) return
      if (--current.owners === 0) {
        this.entries.delete(currentKey)
        current.value.dispose()
      }
      current = undefined
    }
    /** Применяет выбранный ресурс. */
    const use = (key: string, create: () => T, repaint?: (value: T) => void) => {
      if (current && currentKey === key) return current.value
      let entry = this.entries.get(key)
      if (!entry && current?.owners === 1 && repaint) {
        repaint(current.value)
        this.entries.delete(currentKey)
        this.entries.set(key, current)
        currentKey = key
        return current.value
      }
      if (!entry) {
        entry = { value: create(), owners: 0 }
        this.entries.set(key, entry)
      }
      clear()
      entry.owners++
      current = entry
      currentKey = key
      return entry.value
    }
    return { use, clear }
  }
}

export class PlayerResources {
  readonly geometry = new ResourcePool<BufferGeometry>()
  readonly materials = new ResourcePool<MeshStandardMaterial>()
  readonly textures = new ResourcePool<CanvasTexture>()
  private readonly shadow = contactShadow(
    [0.16, 0, 0.104, 0.21, 0.65],
    [-0.16, 0, 0.104, 0.21, 0.65],
  )

  /** Подготавливает метки контакта стоп. */
  createFootprints() {
    return this.shadow.clone()
  }

  /** Освобождает ресурсы экземпляра при завершении работы. */
  dispose() {
    this.shadow.geometry.dispose()
    this.shadow.material.dispose()
  }
}
