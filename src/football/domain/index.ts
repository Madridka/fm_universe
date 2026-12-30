import type { ClubIdentity, Competition, Country, PlayerIdentity, SourceMetadata } from './identity'
import type {
  ClubSnapshot,
  CompetitionSeason,
  DatabaseSnapshot,
  PlayerRegistration,
  PlayerSnapshot,
  Season,
} from './history'

export * from './identity'
export * from './history'
export * from './world'
export * from './calendar'

export interface FootballData {
  readonly schemaVersion: number
  readonly contentVersion: string
  readonly sourceMetadata: SourceMetadata
  readonly countries: readonly Country[]
  readonly clubs: readonly ClubIdentity[]
  readonly players: readonly PlayerIdentity[]
  readonly competitions: readonly Competition[]
  readonly seasons: readonly Season[]
  readonly competitionSeasons: readonly CompetitionSeason[]
  readonly startPoints: readonly DatabaseSnapshot[]
  readonly playerSnapshots: readonly PlayerSnapshot[]
  readonly clubSnapshots: readonly ClubSnapshot[]
  readonly registrations: readonly PlayerRegistration[]
}
