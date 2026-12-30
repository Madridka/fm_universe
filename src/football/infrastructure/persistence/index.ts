import { FootballError } from '@/football/domain/errors'
import { readSave, writeSave } from '@/football/infrastructure/persistence/format'
import { indexedDb } from '@/football/infrastructure/persistence/indexedDb'
import { newWorldId } from '@/football/world/services'

import type { FootballDatabase } from '@/football/database/repository'
import type { GameWorld, WorldId } from '@/football/domain'

/** Сведения для списка сохранений без загрузки полных составов. */
export interface SaveSummary extends Pick<
  GameWorld,
  'id' | 'seasonId' | 'selectedClubId' | 'currentDate' | 'seed'
> {
  savedAt: string
}

/** Операции постоянного хранилища над кратким описанием и JSON мира. */
export interface SaveAdapter {
  write(summary: SaveSummary, json: string, insert: boolean): Promise<void>
  read(id: WorldId): Promise<string | undefined>
  list(): Promise<SaveSummary[]>
  remove(id: WorldId): Promise<void>
}

/** Связывает формат сохранений с адаптером хранения. Импорт присваивает миру новый идентификатор. */
export const createWorldStorage = (db: FootballDatabase, adapter: SaveAdapter = indexedDb) => {
  /** Записывает текущее состояние. */
  const save = async (world: GameWorld, insert: boolean) => {
    const json = writeSave(db, world)
    const { id, currentDate, currentSeasonId, selectedClubId, seed } = world
    await adapter.write(
      {
        id,
        currentDate,
        seasonId: currentSeasonId,
        selectedClubId,
        seed,
        savedAt: new Date().toISOString(),
      },
      json,
      insert,
    )
  }

  return {
    saveGameWorld: (world: GameWorld) => save(world, false),
    async loadGameWorld(id: WorldId) {
      const json = await adapter.read(id)
      if (json === undefined) throw new FootballError('missingSave', 'Сохранение не найдено.', {})
      const world = readSave(db, json)
      if (world.id !== id)
        throw new FootballError('worldMismatch', 'Идентификатор мира не совпадает с записью.', {})
      return world
    },
    async listSaves() {
      return (await adapter.list()).sort((a, b) => b.savedAt.localeCompare(a.savedAt))
    },
    deleteSave: (id: WorldId) => adapter.remove(id),
    exportGameWorld: (world: GameWorld) => writeSave(db, world),
    async importGameWorld(json: string) {
      const world = readSave(db, json)
      world.id = newWorldId()
      await save(world, true)
      return world
    },
  }
}
