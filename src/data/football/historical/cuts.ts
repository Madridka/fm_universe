import { source } from '@/data/football/sources'
import { getPositionGroup, normalizePosition } from '@/football/domain/ratings/positions'

import type { HistoricalProfiles } from '@/data/football/profiles/createHistoricalProfiles'
import type {
  ClubSnapshot,
  DatabaseSnapshot,
  PlayerId,
  PlayerRegistration,
  PlayerSnapshot,
  PlayerSnapshotId,
  Position,
  SeasonId,
  SourceMetadata,
} from '@/football/domain'

// Входной формат именно для односуточных срезов из протоколов. В рантайме
// состав определяется только по PlayerRegistration, исходные списки не нужны.
interface Entry extends Pick<
  PlayerSnapshot,
  | 'heightCm'
  | 'weightKg'
  | 'preferredFoot'
  | 'attributeProfile'
  | 'attributeEstimates'
  | 'measuredTopSpeedKmh'
  | 'appearanceProfileId'
  | 'equipmentProfileId'
  | 'photoAssetId'
> {
  playerId: PlayerId
  position?: Position
  shirtNumber?: number
  membershipType?: 'LOAN' | 'PERMANENT' | 'REGISTERED'
  contractClubId?: PlayerRegistration['contractClubId']
  squadType?: PlayerRegistration['squadType']
  sourceMetadata?: SourceMetadata
}

interface Team extends Omit<ClubSnapshot, 'id' | 'effectiveFrom' | 'effectiveTo' | 'seasonId'> {
  entries: readonly Entry[]
}

export interface Cut extends Omit<DatabaseSnapshot, 'seasonId'> {
  until: string
  startSeasonId?: SeasonId
  teams: readonly Team[]
}

/** Описывает источник протокола УЕФА. */
export const uefaReport = (path: string) => {
  return source('UEFA · протокол матча', `https://www.uefa.com/newsfiles/${path}.pdf`)
}

/** Разворачивает исторические срезы в записи базы. */
export const readCuts = (
  seasonId: SeasonId,
  cuts: readonly Cut[],
  historicalProfiles?: HistoricalProfiles,
) => {
  const startPoints: DatabaseSnapshot[] = []
  const clubSnapshots: ClubSnapshot[] = []
  const playerSnapshots: PlayerSnapshot[] = []
  const registrations: PlayerRegistration[] = []
  for (const { until, teams, startSeasonId = seasonId, ...point } of cuts) {
    const period = { seasonId, effectiveFrom: point.date, effectiveTo: until }
    const metadata = { ...point.sourceMetadata, effectiveDate: point.date }
    startPoints.push({
      ...point,
      seasonId: startSeasonId,
      sourceMetadata: { ...metadata, verificationStatus: 'PARTIAL' },
    })
    for (const { entries, ...team } of teams) {
      const clubSource = {
        ...metadata,
        ...team.sourceMetadata,
        verificationStatus: 'PARTIAL',
      } as const
      clubSnapshots.push({
        ...team,
        ...period,
        id: `cs-${team.clubId}-${point.date}`,
        sourceMetadata: clubSource,
      })
      for (const {
        playerId,
        position,
        shirtNumber,
        membershipType = 'REGISTERED',
        contractClubId,
        squadType = 'FIRST_TEAM',
        sourceMetadata,
        ...profile
      } of entries) {
        const key = `${playerId}-${point.date}`
        const id: PlayerSnapshotId = `ps-${key}`
        const attributeProfile = profile.attributeProfile ?? historicalProfiles?.get(id)
        const primaryPosition = attributeProfile?.primaryPosition ?? normalizePosition(position)
        const positionGroup =
          position === 'DF' || position === 'MF' || position === 'FW'
            ? position
            : primaryPosition && getPositionGroup(primaryPosition)
        const evidence = { ...metadata, ...team.sourceMetadata, ...sourceMetadata }
        playerSnapshots.push({
          ...period,
          ...profile,
          id,
          playerId,
          attributeProfile,
          positionGroup,
          positions: primaryPosition
            ? [primaryPosition, ...(attributeProfile?.secondaryPositions ?? [])]
            : [],
          primaryPosition,
          sourceMetadata: evidence,
        })
        registrations.push({
          id: `reg-${key}`,
          playerId,
          clubId: team.clubId,
          seasonId,
          validFrom: point.date,
          validTo: until,
          membershipType,
          contractClubId,
          shirtNumber,
          squadType,
          sourceMetadata: evidence,
        })
      }
    }
  }
  return { startPoints, clubSnapshots, playerSnapshots, registrations }
}
