import {
  ABILITY_IDS,
  createDefaultProfile,
  GOALKEEPER_IDS,
  PERSONALITY_IDS,
  setAttribute,
  TENDENCY_IDS,
} from '@/football/domain/attributes'

import type {
  AbilityId,
  PlayerAttributeProfile,
  SpecialSkillId,
  TendencyId,
} from '@/football/domain/attributes'
import type { ArchetypeId } from '@/football/domain/generation/archetypes'
import type { PlayerId, PlayerSnapshotId } from '@/football/domain/identity'
import type { PlayingPosition } from '@/football/domain/ratings'

/** Одна колонка оценок для конкретной даты. Прогноз задаётся отдельно от ориентира текущей силы. */
export interface HistoricalPlayer {
  playerId: PlayerId
  date: string
  primaryPosition: PlayingPosition
  secondaryPositions: readonly PlayingPosition[]
  positionFamiliarity: Partial<Record<PlayingPosition, number>>
  referenceRating: readonly [min: number, max: number]
  archetype: ArchetypeId
  consistency: number
  workRate: number
  weakFootAbility: number
  specialSkills: Partial<Record<SpecialSkillId, number>>
  potential: readonly [expected: number, min: number, max: number, confidence: number]
}

export type HistoricalProfiles = ReadonlyMap<PlayerSnapshotId, PlayerAttributeProfile>
type Columns<N extends number> = Record<AbilityId | TendencyId, readonly number[] & { length: N }>

/** Разворачивает таблицу одного сезона без генерации, сдвига по возрасту или подгонки под OVR. */
export const createHistoricalProfiles = <T extends readonly HistoricalPlayer[]>(
  players: T,
  values: Columns<T['length']>,
): HistoricalProfiles => {
  const profiles = new Map<PlayerSnapshotId, PlayerAttributeProfile>()
  for (const [index, player] of players.entries()) {
    const snapshotId: PlayerSnapshotId = `ps-${player.playerId}-${player.date}`
    if (profiles.has(snapshotId)) throw new RangeError(snapshotId)
    const profile = createDefaultProfile()
    profile.source = 'HISTORICAL'
    profile.primaryPosition = player.primaryPosition
    profile.secondaryPositions = [...player.secondaryPositions]
    profile.positionFamiliarity = { ...player.positionFamiliarity }
    profile.referenceRating = [...player.referenceRating]
    profile.archetype = player.archetype
    profile.weakFootAbility = player.weakFootAbility
    for (const id of ABILITY_IDS) profile.abilities[id] = values[id][index]
    for (const id of TENDENCY_IDS) profile.tendencies[id] = values[id][index]
    if (player.primaryPosition !== 'GK') {
      for (const id of GOALKEEPER_IDS) profile.sources[id] = 'DEFAULT'
    }
    for (const id of PERSONALITY_IDS) profile.sources[id] = 'DEFAULT'
    setAttribute(profile, 'consistency', player.consistency, 'ESTIMATED')
    setAttribute(profile, 'workRate', player.workRate, 'ESTIMATED')
    profile.specialSkills = { ...player.specialSkills }
    const [expectedRating, estimatedMin, estimatedMax, confidence] = player.potential
    profile.potential = { expectedRating, estimatedMin, estimatedMax, confidence }
    profile.sources.potential = 'ESTIMATED'
    profiles.set(snapshotId, profile)
  }
  return profiles
}
