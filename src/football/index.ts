import { loadFootballData } from '../data/football'
import type { SeasonId } from './domain'
import { createFootballDatabase } from './database/repository'

export * from './domain'
export * from './database/repository'
export * from './database/validation'
export * from './world/creation'
export * from './world/services'

export async function loadFootballDatabase(seasonIds?: readonly SeasonId[]) {
  return createFootballDatabase(await loadFootballData(seasonIds))
}
