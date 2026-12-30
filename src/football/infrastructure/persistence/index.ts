import type { FootballDatabase } from '../../database/repository'
import type { GameWorld, WorldId } from '../../domain'
import { newWorldId } from '../../world/services'
import { readSave, writeSave } from './format'
import { indexedDb } from './indexedDb'

export interface SaveSummary extends Pick<
  GameWorld,
  'id' | 'seasonId' | 'selectedClubId' | 'currentDate' | 'seed'
> {
  savedAt: string
}

export interface SaveAdapter {
  write(summary: SaveSummary, json: string, insert: boolean): Promise<void>
  read(id: WorldId): Promise<string | undefined>
  list(): Promise<SaveSummary[]>
  remove(id: WorldId): Promise<void>
}

export function createWorldStorage(db: FootballDatabase, adapter: SaveAdapter = indexedDb) {
  async function save(world: GameWorld, insert: boolean) {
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
      if (json === undefined) throw new Error('Сохранение не найдено.')
      const world = readSave(db, json)
      if (world.id !== id) throw new Error('Идентификатор мира не совпадает с записью.')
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
