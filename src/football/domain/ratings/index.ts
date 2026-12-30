import { isAttributeValue } from '@/football/domain/attributes'
import {
  normalizePosition,
  POSITION_WEIGHTS,
  RATED_POSITIONS,
} from '@/football/domain/ratings/positionWeights'

import type {
  AbilityId,
  PlayerAttributeProfile,
  PlayerCurrentState,
} from '@/football/domain/attributes'
import type { Position } from '@/football/domain/history'
import type { RatedPosition } from '@/football/domain/ratings/positionWeights'

export * from '@/football/domain/ratings/positionWeights'

/** Только контракт для последующих оценок, без подстановки фиктивных чисел. */
export interface ContextualRatingProviders {
  roleRating: (profile: PlayerAttributeProfile, roleId: string) => number
  tacticalFit: (profile: PlayerAttributeProfile, tacticId: string) => number
  effectiveMatchAbility: (
    profile: PlayerAttributeProfile,
    state: PlayerCurrentState,
    position: RatedPosition,
  ) => number
}

interface RatingEntry {
  id: AbilityId
  value: number
  weight: number
  contribution: number
}

/** Считает средневзвешенную оценку с необязательной записью слагаемых в пунктах OVR. */
const weightedRating = (
  profile: PlayerAttributeProfile,
  position: Position,
  entries?: RatingEntry[],
) => {
  const weights = POSITION_WEIGHTS[normalizePosition(position)]
  let totalWeight = 0
  let sum = 0
  for (const id of Object.keys(weights) as AbilityId[]) {
    const weight = weights[id]
    const value = profile.abilities[id]
    if (weight === undefined || !Number.isFinite(weight) || weight < 0 || !isAttributeValue(value))
      throw new RangeError(id)
    if (!weight) continue
    totalWeight += weight
    sum += weight * value
    entries?.push({ id, value, weight, contribution: weight * value })
  }
  if (!Number.isFinite(sum) || totalWeight <= 0) throw new RangeError(position)
  if (entries) for (const entry of entries) entry.contribution /= totalWeight
  return { rating: sum / totalWeight, totalWeight }
}

/** Возвращает OVR для выбранной позиции без округления или влияния временного состояния. */
export const calculatePositionRating = (profile: PlayerAttributeProfile, position: Position) =>
  weightedRating(profile, position).rating

/** Читает основную позицию из экземпляра мира, сохраняя единственный источник позиции. */
export const calculatePrimaryRating = (player: {
  attributeProfile: PlayerAttributeProfile
  primaryPosition?: Position
}) => calculatePositionRating(player.attributeProfile, normalizePosition(player.primaryPosition))

/** Считает матрицу только для запрошенного футболиста. */
export const calculateAllPositionRatings = (profile: PlayerAttributeProfile) =>
  Object.fromEntries(
    RATED_POSITIONS.map(position => [position, calculatePositionRating(profile, position)]),
  ) as Record<RatedPosition, number>

/** Раскрывает веса, исходные значения и вклад каждого умения в итоговую оценку. */
export const getRatingBreakdown = (profile: PlayerAttributeProfile, position: Position) => {
  const entries: RatingEntry[] = []
  return { ...weightedRating(profile, position, entries), entries }
}

/** Упорядочивает позиции по истинной оценке, сохраняя порядок справочника при равенстве. */
export const getBestPositions = (profile: PlayerAttributeProfile, count = 3) =>
  RATED_POSITIONS.map(position => ({ position, rating: calculatePositionRating(profile, position) }))
    .sort((a, b) => b.rating - a.rating)
    .slice(0, Math.max(0, count))
