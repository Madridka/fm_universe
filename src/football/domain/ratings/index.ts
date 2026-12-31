import { isAttributeValue } from '@/football/domain/attributes/profile'
import { clampRating, familiarityPenalty } from '@/football/domain/ratings/curves'
import { getConditionImpact, getPerformanceRange } from '@/football/domain/ratings/performance'
import {
  normalizePosition,
  POSITION_THRESHOLDS,
  RATED_POSITIONS,
  RELATED_POSITIONS,
} from '@/football/domain/ratings/positions'
import { POSITION_ENTRIES } from '@/football/domain/ratings/positionWeights'

import type { PlayerAttributeProfile, PlayerCurrentState } from '@/football/domain/attributes'
import type { Position } from '@/football/domain/history'
import type { PlayingPosition, PositionAvailability } from '@/football/domain/ratings/positions'
import type { AbilityWeight } from '@/football/domain/ratings/positionWeights'

export * from '@/football/domain/ratings/calibration'
export * from '@/football/domain/ratings/curves'
export * from '@/football/domain/ratings/performance'
export * from '@/football/domain/ratings/positions'
export * from '@/football/domain/ratings/positionWeights'

export const RATING_VERSION = 2

/** Только контракт для последующих оценок, без подстановки фиктивных чисел. */
export interface ContextualRatingProviders {
  roleRating: (profile: PlayerAttributeProfile, roleId: string) => number
  tacticalFit: (profile: PlayerAttributeProfile, tacticId: string) => number
  effectiveMatchAbility: (
    profile: PlayerAttributeProfile,
    state: PlayerCurrentState,
    position: PlayingPosition,
  ) => number
}

interface RatingEntry extends AbilityWeight {
  value: number
  contribution: number
}

/** Суммирует нормализованные веса. Детализация использует тот же проход и точность, что и OVR. */
const weightedRating = (
  profile: PlayerAttributeProfile,
  position: PlayingPosition,
  entries?: RatingEntry[],
) => {
  let totalWeight = 0
  let sum = 0
  for (const { id, weight, group } of POSITION_ENTRIES[position]) {
    const value = profile.abilities[id]
    if (!isAttributeValue(value)) throw new RangeError(id)
    totalWeight += weight
    sum += weight * value
    entries?.push({ id, group, value, weight, contribution: weight * value })
  }
  if (entries) for (const entry of entries) entry.contribution /= totalWeight
  return { abilityRating: clampRating(sum / totalWeight), totalWeight }
}

/** Возвращает пригодность по умениям до поправки за опыт. */
export const calculateAbilityRating = (profile: PlayerAttributeProfile, position: PlayingPosition) =>
  weightedRating(profile, position).abilityRating

/** Отсутствие сведений об опыте даёт ноль. Выбор позиции сам по себе опыт не добавляет. */
const adjustForPosition = (
  profile: PlayerAttributeProfile,
  position: PlayingPosition,
  abilityRating: number,
) => {
  const familiarity = profile.positionFamiliarity?.[position] ?? 0
  const penalty = familiarityPenalty(familiarity)
  const positionalRating = clampRating(abilityRating - penalty)
  return { position, abilityRating, familiarity, familiarityPenalty: penalty, positionalRating }
}

/** Применяет единственную позиционную поправку без округления или влияния состояния. */
export const calculatePositionRating = (profile: PlayerAttributeProfile, position: PlayingPosition) =>
  adjustForPosition(profile, position, calculateAbilityRating(profile, position)).positionalRating

/** Читает конкретную позицию экземпляра или профиля. Одного обозначения линии недостаточно. */
export const calculatePrimaryRating = (player: {
  attributeProfile: PlayerAttributeProfile
  primaryPosition?: Position
}) => {
  const position =
    normalizePosition(player.primaryPosition) ?? player.attributeProfile.primaryPosition
  if (!position) throw new RangeError('primaryPosition')
  return calculatePositionRating(player.attributeProfile, position)
}

/** Считает матрицу только для запрошенного футболиста. */
export const calculateAllPositionRatings = (profile: PlayerAttributeProfile) =>
  Object.fromEntries(
    RATED_POSITIONS.map(position => [position, calculatePositionRating(profile, position)]),
  ) as Record<PlayingPosition, number>

/** Сравнивает специализацию с основной. Учитывается только одно ребро графа, опыт не переносится. */
const getAvailability = (
  profile: PlayerAttributeProfile,
  { position, familiarity, abilityRating }: ReturnType<typeof adjustForPosition>,
): PositionAvailability => {
  const primary = profile.primaryPosition
  if (position === primary) return 'PRIMARY'
  if (
    profile.secondaryPositions?.includes(position) ||
    familiarity >= POSITION_THRESHOLDS.established
  )
    return 'SECONDARY'
  if (
    primary &&
    familiarity >= POSITION_THRESHOLDS.adaptable &&
    RELATED_POSITIONS[primary].includes(position) &&
    abilityRating >= calculateAbilityRating(profile, primary) * POSITION_THRESHOLDS.relativeAbility
  ) {
    return 'RELATED'
  }
  return 'UNFAMILIAR'
}

/** Разделяет постоянную оценку, модельную вариативность и временный сдвиг центра диапазона. */
const assess = (
  profile: PlayerAttributeProfile,
  position: PlayingPosition,
  state?: PlayerCurrentState,
  entries?: RatingEntry[],
) => {
  const { abilityRating, totalWeight } = weightedRating(profile, position, entries)
  const result = adjustForPosition(profile, position, abilityRating)
  const availability = getAvailability(profile, result)
  const { positionalRating } = result
  const { consistency } = profile.personality
  const { shift, reasons } = state ? getConditionImpact(state) : { shift: 0, reasons: [] }
  return {
    ...result,
    totalWeight,
    rating: positionalRating,
    availability,
    needsWarning:
      availability === 'UNFAMILIAR' || result.familiarity < POSITION_THRESHOLDS.adaptable,
    performanceRange: getPerformanceRange(positionalRating, consistency),
    currentRange: getPerformanceRange(positionalRating, consistency, shift),
    shift,
    reasons,
  }
}

/** Возвращает данные одной позиции без выделения массива слагаемых. */
export const getPositionAssessment = (
  profile: PlayerAttributeProfile,
  position: PlayingPosition,
  state?: PlayerCurrentState,
) => assess(profile, position, state)

/** Раскрывает группы, веса, исходные значения и вклад каждого умения до позиционной поправки. */
export const getRatingBreakdown = (
  profile: PlayerAttributeProfile,
  position: PlayingPosition,
  state?: PlayerCurrentState,
) => {
  const entries: RatingEntry[] = []
  return { ...assess(profile, position, state, entries), entries }
}

/** Упорядочивает позиции по истинной оценке, сохраняя порядок справочника при равенстве. */
export const getBestPositions = (profile: PlayerAttributeProfile, count = 3) =>
  RATED_POSITIONS.map(position => ({ position, rating: calculatePositionRating(profile, position) }))
    .sort((a, b) => b.rating - a.rating)
    .slice(0, Math.max(0, count))
