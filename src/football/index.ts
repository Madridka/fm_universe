import { loadFootballData } from '@/data/football'
import { createFootballDatabase } from '@/football/database/repository'

import type { SeasonId } from '@/football/domain'

export * from '@/football/domain'
export * from '@/football/domain/attributes'
export * from '@/football/domain/generation'
export * from '@/football/domain/ratings'
export * from '@/football/domain/scouting'
export { FootballError } from '@/football/domain/errors'
export * from '@/football/database/repository'
export * from '@/football/database/validation'
export * from '@/football/world/creation'
export * from '@/football/world/services'

/** Загружает пакеты и создаёт индексированный репозиторий. */
export const loadFootballDatabase = async (seasonIds?: readonly SeasonId[]) => {
  return createFootballDatabase(await loadFootballData(seasonIds))
}
