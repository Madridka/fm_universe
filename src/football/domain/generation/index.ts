import {
  ABILITY_IDS,
  ATTRIBUTE_IDS,
  ATTRIBUTE_MAX,
  ATTRIBUTE_MIN,
  ATTRIBUTES,
  createDefaultProfile,
  GENERATION_KINDS,
  isAttributeValue,
  isPlayerAttributeEstimates,
  isPlayerAttributeProfile,
  PERSONALITY_IDS,
  setAttribute,
  SPECIAL_SKILLS,
  TENDENCY_IDS,
} from '@/football/domain/attributes'
import { containsDate } from '@/football/domain/calendar'
import { FootballError } from '@/football/domain/errors'
import { ARCHETYPES } from '@/football/domain/generation/archetypes'
import {
  chooseGenerationPosition,
  estimateStartingLevel,
  getSnapshotPosition,
  withProfilePositions,
} from '@/football/domain/generation/selection'
import { positions } from '@/football/domain/history'
import {
  calculateAbilityRating,
  getRatingBreakdown,
  isPlayingPosition,
  normalizePosition,
} from '@/football/domain/ratings'

import { hashSeed, seededRandom } from '@/utils/random'

import type {
  AbilityId,
  AttributeId,
  GenerationKind,
  PlayerAttributeProfile,
} from '@/football/domain/attributes'
import type { ArchetypeId } from '@/football/domain/generation/archetypes'
import type { PlayerSnapshot, Position } from '@/football/domain/history'
import type { PlayerId } from '@/football/domain/identity'
import type { RatedPosition } from '@/football/domain/ratings'

export * from '@/football/domain/generation/archetypes'
export { withProfilePositions }

export const GENERATOR_VERSION = 2
const RATING_TOLERANCE = 1e-8
const DEFAULT_ARCHETYPES = {
  GK: 'balancedGoalkeeper',
  CB: 'traditionalCentreBack',
  LB: 'defensiveFullBack',
  RB: 'defensiveFullBack',
  LWB: 'attackingFullBack',
  RWB: 'attackingFullBack',
  DM: 'holdingMidfielder',
  CM: 'balancedMidfielder',
  AM: 'attackingPlaymaker',
  LM: 'traditionalWinger',
  RM: 'traditionalWinger',
  LW: 'insideForward',
  RW: 'traditionalWinger',
  SS: 'insideForward',
  ST: 'completeForward',
} satisfies Record<RatedPosition, ArchetypeId>

export interface PlayerGenerationInput {
  playerId: PlayerId
  position: Position
  seed: number
  age?: number
  heightCm?: number
  weightKg?: number
  targetRating: number
  archetype?: ArchetypeId
  overrides?: Partial<Record<AttributeId, number>>
  kind?: GenerationKind
  /** Старый параметр генератора 5.1. Явно указанный kind имеет приоритет. */
  fictional?: boolean
}

export interface PlayerGenerationResult {
  profile: PlayerAttributeProfile
  actualRating: number
  warning?: 'targetUnreachable'
}

/** Выбирает шаблон для уже определённой позиции на поле. */
export const defaultArchetype = (position: RatedPosition): ArchetypeId => DEFAULT_ARCHETYPES[position]

/** Ограничивает только синтезируемые значения. Ручные данные проходят строгую проверку. */
const clamp = (value: number) => Math.min(ATTRIBUTE_MAX, Math.max(ATTRIBUTE_MIN, value))

/** Отсекает неверные параметры до первого обращения к последовательности генератора. */
const validateInput = (input: PlayerGenerationInput) => {
  const { age, heightCm, weightKg, seed, targetRating, position, archetype } = input
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('seed')
  if (!positions.includes(position)) throw new RangeError('position')
  if (input.kind !== undefined && !GENERATION_KINDS.includes(input.kind)) throw new RangeError('kind')
  if (!isAttributeValue(targetRating)) throw new RangeError('targetRating')
  if (age !== undefined && (!Number.isInteger(age) || age < 0)) throw new RangeError('age')
  for (const [field, value] of Object.entries({ heightCm, weightKg })) {
    if (value !== undefined && (!Number.isFinite(value) || value <= 0)) throw new RangeError(field)
  }
  if (archetype !== undefined && !Object.hasOwn(ARCHETYPES, archetype)) {
    throw new RangeError('archetype')
  }
  for (const [key, value] of Object.entries(input.overrides ?? {})) {
    if (!Object.hasOwn(ATTRIBUTES, key) || !isAttributeValue(value)) throw new RangeError(key)
  }
}

/** Эвристики только для неизвестных значений при создании, в пунктах игровой шкалы. */
const initialOffsets = (input: PlayerGenerationInput): Partial<Record<AbilityId, number>> => {
  const { age = 25, heightCm = 182, weightKg = 77 } = input
  const youth = Math.min(10, Math.max(0, 25 - age))
  const seniority = Math.min(15, Math.max(0, age - 29))
  const experience = Math.min(5, Math.max(-8, age - 25))
  const height = Math.min(5, Math.max(-5, (heightCm - 182) / 4))
  const weight = Math.min(5, Math.max(-5, (weightKg - 77) / 4))
  return {
    acceleration: 0.3 * youth - 1.15 * seniority,
    sprintSpeed: 0.4 * youth - 1.3 * seniority,
    repeatedSprints: -seniority,
    recovery: 0.4 * youth - seniority,
    strength: weight - 0.8 * youth,
    stamina: -0.5 * seniority,
    agility: -0.6 * height - 0.5 * seniority,
    heading: height,
    gkAerialReach: height,
    gkPositioning: experience,
    anticipation: experience,
    decisions: experience,
    tacticalAwareness: experience,
    firstTouch: -0.4 * youth,
  }
}

/**
 * Распределяет разницу в пунктах поровну между свободными профильными способностями.
 * При ограничении шкалы хотя бы одна способность достигает границы и выбывает
 * из следующего шага. Сами веса и возвращаемый рейтинг остаются без поправок.
 */
const fitRating = (
  profile: PlayerAttributeProfile,
  position: RatedPosition,
  target: number,
  overrides: NonNullable<PlayerGenerationInput['overrides']>,
) => {
  const breakdown = getRatingBreakdown(profile, position)
  const unlocked = breakdown.entries.filter(({ id }) => overrides[id] === undefined)
  let rating = breakdown.abilityRating
  for (let step = 0; step < unlocked.length; step++) {
    const gap = target - rating
    if (Math.abs(gap) <= RATING_TOLERANCE) break
    const limit = gap > 0 ? ATTRIBUTE_MAX : ATTRIBUTE_MIN
    const free = unlocked.filter(({ id }) => profile.abilities[id] !== limit)
    if (!free.length) break
    const available = free.reduce((sum, entry) => sum + entry.weight, 0)
    const delta = (gap * breakdown.totalWeight) / available
    for (const { id } of free) profile.abilities[id] = clamp(profile.abilities[id] + delta)
    rating = calculateAbilityRating(profile, position)
  }
  return rating
}

/** Создаёт воспроизводимую независимую копию со всеми исходными параметрами калибровки. */
export const generatePlayerAttributes = (input: PlayerGenerationInput): PlayerGenerationResult => {
  validateInput(input)
  const { playerId, seed, targetRating, age, overrides = {} } = input
  const position = chooseGenerationPosition(input.position, seed, input.archetype, overrides)
  const archetype = input.archetype ?? defaultArchetype(position)
  const kind = input.kind ?? (input.fictional ? 'FICTIONAL' : 'REAL')
  const template = ARCHETYPES[archetype]
  const random = seededRandom((seed ^ hashSeed(playerId) ^ GENERATOR_VERSION) >>> 0)
  const profile = createDefaultProfile()
  profile.primaryPosition = position
  profile.positionFamiliarity = { [position]: 100 }
  profile.archetype = archetype
  profile.source = 'GENERATED'
  profile.sources = { weakFootAbility: 'DEFAULT', potential: 'ESTIMATED' }
  const offsets = initialOffsets(input)
  for (const id of ABILITY_IDS) {
    if (position !== 'GK' && ATTRIBUTES[id].applicableTo === 'goalkeeper') {
      profile.abilities[id] = clamp(ATTRIBUTES[id].defaultValue + random() * 8 - 4)
      continue
    }
    const band = template.strong.includes(id)
      ? 'strong'
      : template.weak.includes(id)
        ? 'weak'
        : 'typical'
    const [min, max] = template.ranges[band]
    profile.abilities[id] = clamp(targetRating + min + random() * (max - min) + (offsets[id] ?? 0))
  }
  for (const id of TENDENCY_IDS) {
    const base = template.tendencies[id] ?? ATTRIBUTES[id].defaultValue
    profile.tendencies[id] = clamp(base + (random() * 2 - 1) * template.variation)
  }
  for (const id of PERSONALITY_IDS) {
    if (kind === 'FICTIONAL')
      profile.personality[id] = clamp(ATTRIBUTES[id].defaultValue + random() * 30 - 15)
    else profile.sources[id] = 'DEFAULT'
  }
  for (const id of ATTRIBUTE_IDS) {
    const value = overrides[id]
    if (value !== undefined) setAttribute(profile, id, value, 'MANUAL')
  }
  const actualRating = fitRating(profile, position, targetRating, overrides)
  for (const id of template.skills) {
    if (random() >= targetRating / 125) continue
    const { abilities } = SPECIAL_SKILLS[id]
    const mean = abilities.reduce((sum, key) => sum + profile.abilities[key], 0) / abilities.length
    profile.specialSkills[id] = clamp(mean + random() * 16 - 8)
  }
  const growth = age === undefined ? 0 : Math.min(16, Math.max(0, 26 - age) * 1.5)
  const expectedRating = clamp(actualRating + growth)
  profile.potential = {
    expectedRating,
    estimatedMin: clamp(expectedRating - 10),
    estimatedMax: clamp(expectedRating + 10),
    confidence: age === undefined ? 15 : 30,
  }
  profile.generation = {
    generatorVersion: GENERATOR_VERSION,
    kind,
    incomplete: false,
    archetype,
    seed,
    targetRating,
    overrides: { ...overrides },
  }
  if (!isPlayerAttributeProfile(profile)) throw new RangeError('profile')
  return Math.abs(actualRating - targetRating) > RATING_TOLERANCE
    ? { profile, actualRating, warning: 'targetUnreachable' }
    : { profile, actualRating }
}

/** Берёт данные только выбранного периода. Готовый профиль не участвует в калибровке генератора. */
export const resolvePlayerProfile = (snapshot: PlayerSnapshot, age?: number) => {
  const { attributeProfile, attributeEstimates } = snapshot
  if (
    (attributeProfile !== undefined && !isPlayerAttributeProfile(attributeProfile)) ||
    (attributeEstimates !== undefined && !isPlayerAttributeEstimates(attributeEstimates))
  )
    throw new FootballError('invalidAttributes', 'Некорректный профиль характеристик игрока.', {})
  if (attributeProfile) return withProfilePositions(attributeProfile, snapshot)
  const { baseProfile, measurements, values, archetype, referenceRating } = attributeEstimates ?? {}
  const known = { ...values, ...measurements }
  let profile: PlayerAttributeProfile
  if (
    baseProfile &&
    baseProfile.playerId === snapshot.playerId &&
    containsDate(snapshot.effectiveFrom, baseProfile.effectiveFrom, baseProfile.effectiveTo)
  ) {
    profile = withProfilePositions(baseProfile.profile, snapshot)
    const explicit =
      normalizePosition(snapshot.primaryPosition) ??
      snapshot.positions.map(normalizePosition).find(isPlayingPosition)
    if (explicit && explicit !== profile.primaryPosition) {
      profile.primaryPosition = explicit
      profile.positionFamiliarity = { ...profile.positionFamiliarity, [explicit]: 100 }
    }
  } else {
    const position = getSnapshotPosition(snapshot, known, archetype)
    const { targetRating, neutralFallback } = estimateStartingLevel(
      position,
      attributeEstimates,
      known,
    )
    profile = generatePlayerAttributes({
      playerId: snapshot.playerId,
      position,
      age,
      heightCm: snapshot.heightCm,
      weightKg: snapshot.weightKg,
      seed: hashSeed(snapshot.id),
      targetRating,
      archetype,
      overrides: known,
      kind: 'REAL',
    }).profile
    if (profile.generation) {
      profile.generation.incomplete = true
      profile.generation.neutralFallback = neutralFallback
    }
  }
  if (archetype) profile.archetype = archetype
  if (referenceRating !== undefined)
    profile.referenceRating = Array.isArray(referenceRating) ? [...referenceRating] : referenceRating
  for (const id of ATTRIBUTE_IDS) {
    const value = known[id]
    if (value === undefined) continue
    const measured = measurements && Object.hasOwn(measurements, id)
    setAttribute(profile, id, value, measured ? 'VERIFIED_MEASUREMENT' : 'ESTIMATED')
  }
  const alternatives = snapshot.positions.map(normalizePosition).filter(isPlayingPosition)
  if (alternatives.length > 1)
    profile.secondaryPositions = [...new Set(alternatives)].filter(p => p !== profile.primaryPosition)
  return withProfilePositions(profile, snapshot)
}
