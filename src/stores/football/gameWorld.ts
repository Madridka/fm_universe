import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'

import { moveWorldPlayer, replaceWorldPlayerProfile } from '@/football'

import type { GameWorld, WorldClubId, WorldPlayerId } from '@/football'
import type { createWorldStorage, SaveSummary } from '@/football/infrastructure/persistence'
import type { PlayerProfileDocument } from '@/football/infrastructure/playerProfiles'

/** Хранит активный мир и каталог локальных сохранений без глубоких прокси для составов. */
export const useGameWorldStore = defineStore('gameWorld', () => {
  const saves = shallowRef<SaveSummary[]>([])
  const world = shallowRef<GameWorld>()
  const changed = ref(false)
  const playerId = ref<WorldPlayerId>()
  /** Открывает мир и выбирает первого игрока. */
  const activate = (next: GameWorld, dirty = false) => {
    world.value = next
    playerId.value = next.players[0]?.id
    changed.value = dirty
  }

  /** Обновляет список доступных записей. */
  const refresh = async (storage: ReturnType<typeof createWorldStorage>) => {
    saves.value = await storage.listSaves()
  }

  /** После изменения клуба обновляет ссылку для подписчиков shallowRef. */
  const movePlayer = (player: WorldPlayerId, target: WorldClubId) => {
    const current = world.value
    if (!current) return
    moveWorldPlayer(current, player, target)
    world.value = { ...current }
    changed.value = true
  }
  /** Переносит проверенные данные только в выбранный экземпляр открытого мира. */
  const applyProfile = (id: WorldPlayerId, data: PlayerProfileDocument, copyState: boolean) => {
    const current = world.value
    const target = current?.players.find(item => item.id === id)
    if (!current || !target) return false
    const state = copyState ? data.currentState : target.currentState
    replaceWorldPlayerProfile(current, id, data.profile, state)
    world.value = { ...current }
    changed.value = true
    return true
  }
  return { saves, world, changed, playerId, activate, refresh, movePlayer, applyProfile }
})
