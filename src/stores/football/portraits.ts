import { defineStore } from 'pinia'
import { ref } from 'vue'

import { portraitTransaction } from '@/football/infrastructure/portraits'

import type { PlayerSnapshotId } from '@/football'

/** Оповещает видимые аватары о замене без хранения изображений в реактивном состоянии. */
export const usePortraitStore = defineStore('footballPortraits', () => {
  const revisions = ref<Record<string, number>>({})
  /** Принимает только декодируемую растровую фотографию размером до 8 МиБ. */
  const save = async (id: PlayerSnapshotId, file: File | null) => {
    if (file) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 ** 2)
        throw new TypeError('portrait')
      const bitmap = await createImageBitmap(file)
      bitmap.close()
    }
    await portraitTransaction(id, file)
    revisions.value[id] = (revisions.value[id] ?? 0) + 1
  }
  return { revisions, save }
})
