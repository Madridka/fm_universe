import type {
  ClubId,
  ClubSnapshotId,
  DatabaseSnapshotId,
  PlayerId,
  PlayerSnapshotId,
  SeasonId,
} from './identity'
import type { PlayerRegistration, Position } from './history'

export type WorldId = `world-${string}`
export type WorldPlayerId = `wp-${string}`
export type WorldClubId = `wc-${string}`
// Один срез клуба может действовать несколько месяцев, а состав меняться внутри него.
export function worldClubId(snapshot: ClubSnapshotId, date: string): WorldClubId {
  return `wc-${snapshot}@${date}`
}

export function worldPlayerId(snapshot: PlayerSnapshotId, date: string): WorldPlayerId {
  return `wp-${snapshot}@${date}`
}

export const worldModes = ['career', 'quick-match', 'what-if', 'evolutions'] as const

export interface TeamSelection {
  clubId: ClubId
  databaseSnapshotId: DatabaseSnapshotId
}

export interface WorldConfig {
  mode: (typeof worldModes)[number]
  seasonId: SeasonId
  databaseSnapshotId: DatabaseSnapshotId
  startDate: string
  selectedClubId?: ClubId
  selectedTeams?: readonly TeamSelection[]
  seed: number
}

export interface WorldClub {
  id: WorldClubId
  clubId: ClubId
  clubSnapshotId: ClubSnapshotId
  databaseSnapshotId: DatabaseSnapshotId
  displayName: string
}

export interface WorldPlayer {
  id: WorldPlayerId
  playerId: PlayerId
  playerSnapshotId: PlayerSnapshotId
  displayName: string
  clubId?: WorldClubId
  ageAtStart?: number
  primaryPosition?: Position
  shirtNumber?: number
  squadType?: PlayerRegistration['squadType']
}

export interface GameWorld extends Omit<WorldConfig, 'selectedTeams'> {
  id: WorldId
  schemaVersion: number
  contentVersion: string
  snapshotDate: string
  currentDate: string
  currentSeasonId: SeasonId
  clubs: WorldClub[]
  players: WorldPlayer[]
}
