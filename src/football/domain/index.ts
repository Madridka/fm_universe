import type {
  ClubSnapshot,
  CompetitionSeason,
  DatabaseSnapshot,
  PlayerRegistration,
  PlayerSnapshot,
  Season,
} from '@/football/domain/history'
import type {
  ClubIdentity,
  Competition,
  Country,
  PlayerIdentity,
  SourceMetadata,
} from '@/football/domain/identity'

export * from '@/football/domain/identity'
export * from '@/football/domain/history'
export * from '@/football/domain/world'
export * from '@/football/domain/calendar'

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
