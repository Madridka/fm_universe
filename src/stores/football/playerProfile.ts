import { defineStore, storeToRefs } from 'pinia'
import { computed, ref, shallowRef } from 'vue'

import { useDatabaseStore } from '@/stores/football/database'
import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'

import { ratingPreview } from '@/components/football/attributes/indicator'
import { bounds, profileAt } from '@/components/football/profile/analysis'
import { runStorageTransaction } from '@/football/infrastructure/persistence/indexedDb'
import { loadProfile } from '@/football/infrastructure/playerProfiles'

import type { Profile } from '@/components/football/profile/analysis'
import type { PlayerSnapshot, PlayerSnapshotId, PlayingPosition } from '@/football'
import type { PlayerProfileDocument } from '@/football/infrastructure/playerProfiles'

export const TABS = ['abilities', 'style', 'positions', 'state', 'history'] as const

/** Возвращает новые фильтры без изменения выбранного сезона и режима оценки. */
export const emptyFilters = () => ({
  text: '', club: '', country: '', competition: '', position: '',
  minAge: '', maxAge: '', minScore: '', maxScore: '',
})

/** Хранит фильтры списка и только пользовательские копии. История остаётся в репозитории. */
export const usePlayerProfileStore = defineStore('playerProfile', () => {
  const { db, point } = storeToRefs(useDatabaseStore())
  const { mode } = storeToRefs(usePlayerAttributesStore())
  const filters = ref(emptyFilters())
  const tab = ref<(typeof TABS)[number]>('abilities')
  const position = ref<PlayingPosition>()
  const offset = ref(0)
  const scroll = ref(0)
  const saved = shallowRef(new Map<PlayerSnapshotId, PlayerProfileDocument>())
  const storageError = ref(false)
  const ready = ref(false)
  let request = 0

  /** Читает только существующие ключи, не создавая транзакцию на каждого игрока базы. */
  const refresh = async () => {
    const token = ++request
    ready.value = false
    const copies = new Map<PlayerSnapshotId, PlayerProfileDocument>()
    let failed = false
    try {
      const keys = new Set(await runStorageTransaction(['playerProfiles'], 'readonly', tx =>
        tx.objectStore('playerProfiles').getAllKeys(),
      ))
      for (const { id } of db.value?.data.playerSnapshots ?? []) {
        if (token !== request) return
        if (!keys.has(id)) continue
        try {
          const document = await loadProfile(id)
          if (document) copies.set(id, document)
        } catch {
          failed = true
        }
      }
    } catch {
      failed = true
    }
    if (token !== request) return
    saved.value = copies
    storageError.value = failed
    ready.value = true
  }

  const snapshots = computed(() => new Map<string, PlayerSnapshot>(
    db.value?.data.playerSnapshots.map(row => [row.id, row]),
  ))

  /** Загружает историческую версию для истории и сравнения независимо от фильтров. */
  const byId = (id: string) => {
    const repository = db.value
    const snapshot = snapshots.value.get(id)
    if (repository && snapshot)
      return profileAt(repository, snapshot, snapshot.effectiveFrom, saved.value.get(snapshot.id))
  }

  const roster = computed(() => {
    const repository = db.value
    const date = point.value?.date
    if (!repository || !date || !ready.value) return []
    const result: Profile[] = []
    for (const player of repository.data.players) {
      const snapshot = repository.getPlayerSnapshot(player.id, date)
      if (!snapshot) continue
      const item = profileAt(repository, snapshot, date, saved.value.get(snapshot.id))
      if (item) result.push(item)
    }
    return result
  })

  const filtered = computed(() => {
    const f = filters.value
    const names = f.text.trim() ? new Set(db.value?.searchPlayers(f.text).map(p => p.id)) : undefined
    return roster.value.filter(item => {
      if (names && !names.has(item.player.id)) return false
      if (f.club && item.registration?.clubId !== f.club) return false
      if (f.country && !item.player.nationalities.some(id => id === f.country)) return false
      if (f.competition && !(item.registration?.competitionIds ?? item.team?.competitionIds)
        ?.some(id => id === f.competition)) return false
      if (f.position && item.primary !== f.position) return false
      if (f.minAge && (item.age === undefined || item.age < Number(f.minAge))) return false
      if (f.maxAge && (item.age === undefined || item.age > Number(f.maxAge))) return false
      const range = bounds(ratingPreview(item.assessment.currentRange, mode.value))
      return !range || ((!f.minScore || range[1] >= Number(f.minScore)) &&
        (!f.maxScore || range[0] <= Number(f.maxScore)))
    })
  })
  return { tab, filters, position, offset, scroll, filtered, roster, ready, storageError, refresh, byId }
})
