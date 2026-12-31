import {
  ABILITY_IDS,
  clonePlayerProfile,
  createDefaultProfile,
  PROFILE_VERSION,
} from '@/football/domain/attributes'
import { ARCHETYPES } from '@/football/domain/generation/archetypes'
import {
  calculateAbilityRating,
  getPositionGroup,
  isPlayingPosition,
  normalizePosition,
  RATED_POSITIONS,
} from '@/football/domain/ratings'

import { hashSeed } from '@/utils/random'

import type {
  AttributeId,
  PlayerAttributeEstimates,
  PlayerAttributeProfile,
  SquadStatus,
} from '@/football/domain/attributes'
import type { ArchetypeId } from '@/football/domain/generation/archetypes'
import type { PlayerSnapshot, Position } from '@/football/domain/history'
import type { PlayingPosition, PositionGroup } from '@/football/domain/ratings/positions'

type KnownValues = Readonly<Partial<Record<AttributeId, number>>>
type PositionContext = Pick<
  PlayerSnapshot,
  'id' | 'attributeProfile' | 'primaryPosition' | 'positions' | 'positionGroup'
>

/** Сдвиг начального ориентира при неполных данных в пунктах шкалы 1–100. */
const STATUS_OFFSET: Record<SquadStatus, number> = {
  YOUTH: -12,
  PROSPECT: -7,
  RESERVE: -5,
  ROTATION: -2,
  REGULAR: 0,
  IMPORTANT: 3,
  KEY_PLAYER: 6,
}

/** Определяет позицию только в заданной линии. При равенстве вариантов seed разрешает ничью. */
export const chooseGenerationPosition = (
  position: Position | undefined,
  seed: number,
  archetype?: ArchetypeId,
  values: KnownValues = {},
  group?: PositionGroup,
): PlayingPosition => {
  const explicit = normalizePosition(position)
  if (explicit) return explicit
  const line =
    group ?? (position === 'FW' || position === 'MF' || position === 'DF' ? position : undefined)
  const typical = archetype && ARCHETYPES[archetype].position
  if (typical && (!line || getPositionGroup(typical) === line)) return typical
  const candidates = RATED_POSITIONS.filter(key =>
    line ? getPositionGroup(key) === line : key !== 'GK',
  )
  if (!candidates.length) throw new RangeError('positionGroup')
  const sample = createDefaultProfile()
  for (const id of ABILITY_IDS) {
    const value = values[id]
    if (value !== undefined) sample.abilities[id] = value
  }
  const scores = candidates.map(key => calculateAbilityRating(sample, key))
  const best = Math.max(...scores)
  const tied = candidates.filter((_, index) => best - scores[index] < 1e-8)
  return tied[seed % tied.length]
}

/** Берёт конкретное амплуа среза прежде, чем оценивать его по косвенным сведениям. */
export const getSnapshotPosition = (
  snapshot: PositionContext,
  values: KnownValues,
  archetype?: ArchetypeId,
) =>
  normalizePosition(snapshot.primaryPosition) ??
  snapshot.positions.map(normalizePosition).find(isPlayingPosition) ??
  chooseGenerationPosition(
    snapshot.primaryPosition ?? snapshot.positions[0],
    hashSeed(snapshot.id),
    archetype,
    values,
    snapshot.positionGroup,
  )

/** Дополняет только отсутствующие позиции в копии. Явные нули и пустые списки сохраняются. */
export const withProfilePositions = (profile: PlayerAttributeProfile, snapshot: PositionContext) => {
  const copy = clonePlayerProfile(profile)
  const history = snapshot.attributeProfile
  const primaryPosition =
    copy.primaryPosition ??
    history?.primaryPosition ??
    getSnapshotPosition(snapshot, copy.abilities, copy.archetype ?? copy.generation?.archetype)
  copy.version = PROFILE_VERSION
  if (profile.version === 1 || !copy.primaryPosition) {
    const alternatives = history?.secondaryPositions ?? snapshot.positions.map(normalizePosition)
    const other = alternatives.filter(isPlayingPosition).filter(key => key !== primaryPosition)
    if (!copy.secondaryPositions && other.length) copy.secondaryPositions = [...new Set(other)]
    copy.positionFamiliarity = {
      [primaryPosition]: 100,
      ...history?.positionFamiliarity,
      ...copy.positionFamiliarity,
    }
  }
  if (copy.secondaryPositions?.includes(primaryPosition))
    copy.secondaryPositions = copy.secondaryPositions.filter(key => key !== primaryPosition)
  return { ...copy, primaryPosition }
}

/** Строит начальную цель для заполнения пробелов. Неточность источников отмечается отдельно. */
export const estimateStartingLevel = (
  position: PlayingPosition,
  estimates: PlayerAttributeEstimates | undefined,
  values: KnownValues,
) => {
  const reference = estimates?.referenceRating
  if (reference !== undefined) {
    const targetRating =
      typeof reference === 'number' ? reference : (reference[0] + reference[1]) / 2
    return { targetRating, neutralFallback: false }
  }
  if (estimates?.targetRating !== undefined)
    return { targetRating: estimates.targetRating, neutralFallback: false }
  const { clubLevel, competitionLevel, squadStatus, minutesShare, performanceEstimate } =
    estimates ?? {}
  if (
    clubLevel === undefined &&
    competitionLevel === undefined &&
    squadStatus === undefined &&
    minutesShare === undefined &&
    performanceEstimate === undefined &&
    !ABILITY_IDS.some(id => values[id] !== undefined)
  )
    return { targetRating: 50, neutralFallback: true }
  const level =
    clubLevel !== undefined && competitionLevel !== undefined
      ? (clubLevel + competitionLevel) / 2
      : clubLevel ?? competitionLevel ?? 50
  const role = squadStatus ? STATUS_OFFSET[squadStatus] : 0
  const minutes = ((minutesShare ?? 50) - 50) * 0.06
  const baseline = level + role + minutes
  const expected =
    performanceEstimate === undefined ? baseline : (baseline + performanceEstimate) / 2
  const sample = createDefaultProfile()
  const fallback = Math.min(100, Math.max(1, expected))
  for (const id of ABILITY_IDS) sample.abilities[id] = values[id] ?? fallback
  return { targetRating: calculateAbilityRating(sample, position), neutralFallback: false }
}
