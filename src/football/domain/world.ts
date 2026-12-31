import type { PlayerAttributeProfile, PlayerCurrentState } from '@/football/domain/attributes'
import type { PlayerRegistration } from '@/football/domain/history'
import type {
  ClubId,
  ClubSnapshotId,
  DatabaseSnapshotId,
  PlayerId,
  PlayerSnapshotId,
  SeasonId,
} from '@/football/domain/identity'
import type { PlayingPosition } from '@/football/domain/ratings/positions'

export type WorldId = `world-${string}`
export type WorldPlayerId = `wp-${string}`
export type WorldClubId = `wc-${string}`
// Один срез клуба может действовать несколько месяцев, а состав меняться внутри него.
/** Формирует идентификатор клуба в мире. */
export const worldClubId = (snapshot: ClubSnapshotId, date: string): WorldClubId => {
  return `wc-${snapshot}@${date}`
}

/** Формирует идентификатор игрока в мире. */
export const worldPlayerId = (snapshot: PlayerSnapshotId, date: string): WorldPlayerId => {
  return `wp-${snapshot}@${date}`
}

export const worldModes = ['career', 'quick-match', 'what-if', 'evolutions'] as const

/** Выбор клуба вместе с конкретным историческим срезом. */
export interface TeamSelection {
  clubId: ClubId
  databaseSnapshotId: DatabaseSnapshotId
}

/** Параметры создания мира из независимых исторических источников. */
export interface WorldConfig {
  mode: (typeof worldModes)[number]
  seasonId: SeasonId
  databaseSnapshotId: DatabaseSnapshotId
  startDate: string
  selectedClubId?: ClubId
  selectedTeams?: readonly TeamSelection[]
  seed: number
}

/** Экземпляр клуба со ссылками на исходный срез. */
export interface WorldClub {
  id: WorldClubId
  clubId: ClubId
  clubSnapshotId: ClubSnapshotId
  databaseSnapshotId: DatabaseSnapshotId
  displayName: string
}

/** Изменяемые данные футболиста внутри одного игрового мира. */
export interface WorldPlayer {
  id: WorldPlayerId
  playerId: PlayerId
  playerSnapshotId: PlayerSnapshotId
  displayName: string
  clubId?: WorldClubId
  ageAtStart?: number
  primaryPosition: PlayingPosition
  attributeProfile: PlayerAttributeProfile
  currentState: PlayerCurrentState
  shirtNumber?: number
  squadType?: PlayerRegistration['squadType']
}

/** Симметричная связь двух экземпляров. Меньший ID всегда записан первым. */
export interface PlayerChemistry {
  firstId: WorldPlayerId
  secondId: WorldPlayerId
  value: number
}

/** Сериализуемый мир. Изменения даты и регистраций изолированы от справочников. */
export interface GameWorld extends Omit<WorldConfig, 'selectedTeams'> {
  id: WorldId
  schemaVersion: number
  contentVersion: string
  snapshotDate: string
  currentDate: string
  currentSeasonId: SeasonId
  clubs: WorldClub[]
  players: WorldPlayer[]
  chemistry: PlayerChemistry[]
}
