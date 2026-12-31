import type { PlayerAttributeEstimates, PlayerAttributeProfile } from '@/football/domain/attributes'
import type {
  ClubId,
  ClubSnapshotId,
  CompetitionId,
  DatabaseSnapshotId,
  PlayerId,
  PlayerSnapshotId,
  RegistrationId,
  SeasonId,
  SourceMetadata,
} from '@/football/domain/identity'
import type { PositionGroup } from '@/football/domain/ratings/positions'

/** Календарные границы сезона и его доступные исторические срезы. */
export interface Season {
  readonly id: SeasonId
  readonly displayName: string
  readonly startDate: string
  readonly endDate: string
  readonly calendarType: 'CROSS_YEAR' | 'CALENDAR_YEAR'
  readonly availableDataSnapshots: readonly DatabaseSnapshotId[]
  readonly sourceMetadata?: SourceMetadata
}

export const startPointTypes = [
  'PREVIOUS_SEASON_END',
  'PRE_SEASON',
  'SEASON_START',
  'AFTER_SUMMER_WINDOW',
  'AFTER_WINTER_WINDOW',
  'CUSTOM_DATE',
] as const
export type StartPointType = (typeof startPointTypes)[number]

/** Точка старта с датой, покрытием и происхождением данных. */
export interface DatabaseSnapshot {
  readonly id: DatabaseSnapshotId
  readonly seasonId: SeasonId
  readonly type: StartPointType
  readonly date: string
  readonly description: string
  readonly coverage: string
  readonly sourceMetadata: SourceMetadata
}

/** Правила и период проведения турнира в конкретном сезоне. */
export interface CompetitionSeason {
  readonly id: `competition-season-${string}`
  readonly competitionId: CompetitionId
  readonly seasonId: SeasonId
  readonly startDate?: string
  readonly endDate?: string
  readonly rules?: {
    readonly teams?: number
    readonly format?: string
    readonly substitutions?: number
    readonly registration?: string
    readonly playoffs?: string
  }
  readonly sourceMetadata?: SourceMetadata
}

interface HistoricalState {
  readonly seasonId: SeasonId
  readonly effectiveFrom: string
  readonly effectiveTo?: string
  readonly sourceMetadata?: SourceMetadata
}

export const positions = [
  'GK',
  'DF',
  'MF',
  'FW',
  'CB',
  'LB',
  'RB',
  'LWB',
  'RWB',
  'DM',
  'CM',
  'AM',
  'LM',
  'RM',
  'LW',
  'RW',
  'CF',
  'ST',
  'SS',
] as const
export type Position = (typeof positions)[number]

/** Исторические параметры футболиста на интервале действия записи. */
export interface PlayerSnapshot extends HistoricalState {
  readonly id: PlayerSnapshotId
  readonly playerId: PlayerId
  readonly heightCm?: number
  readonly weightKg?: number
  /** Только известное измерение в км/ч, отдельно от игровой шкалы скорости. */
  readonly measuredTopSpeedKmh?: number
  readonly preferredFoot?: 'LEFT' | 'RIGHT' | 'BOTH'
  /** Оценки конкретного периода. Для пропуска профиль строится по запросу. */
  readonly attributeProfile?: PlayerAttributeProfile
  /** Для неполных сведений фиксируются только известные оценки вместо полного профиля. */
  readonly attributeEstimates?: PlayerAttributeEstimates
  readonly positionGroup?: PositionGroup
  readonly positions: readonly Position[]
  readonly primaryPosition?: Position
  readonly appearanceProfileId?: string
  readonly equipmentProfileId?: string
  readonly photoAssetId?: string
}

/** Состояние клуба и его участие в соревнованиях в заданный период. */
export interface ClubSnapshot extends HistoricalState {
  readonly id: ClubSnapshotId
  readonly clubId: ClubId
  readonly displayName?: string
  readonly crestAssetId?: string
  readonly primaryColor?: string
  readonly secondaryColor?: string
  readonly stadiumId?: string
  readonly competitionIds: readonly CompetitionId[]
  readonly managerId?: string
  readonly homeKitId?: string
  readonly awayKitId?: string
  readonly thirdKitId?: string
  readonly goalkeeperKitIds?: readonly string[]
}

/** Связь игрока с командой и номером на интервале регистрации. */
export interface PlayerRegistration {
  readonly id: RegistrationId
  readonly seasonId: SeasonId
  readonly playerId: PlayerId
  /** Фактический клуб выступления. */
  readonly clubId?: ClubId
  readonly contractClubId?: ClubId
  readonly competitionIds?: readonly CompetitionId[]
  readonly validFrom: string
  readonly validTo?: string
  readonly membershipType: 'PERMANENT' | 'LOAN' | 'FREE_AGENT' | 'RETIRED' | 'REGISTERED'
  readonly shirtNumber?: number
  readonly squadType?: 'FIRST_TEAM' | 'YOUTH'
  readonly sourceMetadata?: SourceMetadata
}
