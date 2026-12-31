import {
  ATTRIBUTE_SOURCES,
  GENERATION_KINDS,
  INJURY_STATES,
  isAttributeValue,
  isPercentage,
  POTENTIAL_IDS,
  PROFILE_VERSION,
  SQUAD_STATUSES,
  STATE_IDS,
} from '@/football/domain/attributes/profile'
import {
  ABILITY_IDS,
  ATTRIBUTE_IDS,
  ATTRIBUTES,
  PERSONALITY_IDS,
  SPECIAL_SKILL_IDS,
  TENDENCY_IDS,
} from '@/football/domain/attributes/registry'
import { isCalendarDate } from '@/football/domain/calendar'
import { ARCHETYPES } from '@/football/domain/generation/archetypes'
import { isPlayingPosition, RATED_POSITIONS } from '@/football/domain/ratings/positions'

import type {
  PlayerAttributeEstimates,
  PlayerAttributeProfile,
  PlayerCurrentState,
  PlayerPotential,
  ReferenceRating,
} from '@/football/domain/attributes/profile'
import type { AttributeId } from '@/football/domain/attributes/registry'

/** Проверяет форму словаря до обращения к полям внешнего JSON. */
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Ограничивает список полей версии, в том числе в разреженных объектах. */
const hasOnly = (value: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(value).every(key => keys.includes(key))

/** Проверяет все обязательные значения слоя по их определениям. */
const isLayer = (input: unknown, ids: readonly AttributeId[]) =>
  isObject(input) &&
  Object.keys(input).length === ids.length &&
  ids.every(id => {
    const value = input[id]
    return isAttributeValue(value) && value >= ATTRIBUTES[id].min && value <= ATTRIBUTES[id].max
  })

/** Допускает отсутствие навыка или переопределения, но не нулевое владение. */
const isSparse = (input: unknown, ids: readonly string[]) =>
  isObject(input) && hasOnly(input, ids) && Object.values(input).every(isAttributeValue)

/** Принимает точку или упорядоченную пару границ авторского ориентира на шкале 1–100. */
export const isReferenceRating = (value: unknown): value is ReferenceRating =>
  isAttributeValue(value) ||
  (Array.isArray(value) &&
    value.length === 2 &&
    isAttributeValue(value[0]) &&
    isAttributeValue(value[1]) &&
    value[0] <= value[1])

/** Разрешает редактирование опыта независимо от основной позиции, в том числе нулевой опыт. */
const hasValidPositions = (input: Record<string, unknown>) => {
  const { primaryPosition, secondaryPositions, positionFamiliarity } = input
  return (
    (primaryPosition === undefined
      ? input.version === 1 || input.source !== 'HISTORICAL'
      : isPlayingPosition(primaryPosition)) &&
    (secondaryPositions === undefined ||
      (Array.isArray(secondaryPositions) &&
        secondaryPositions.every(isPlayingPosition) &&
        new Set(secondaryPositions).size === secondaryPositions.length &&
        secondaryPositions.every(position => position !== primaryPosition))) &&
    (positionFamiliarity === undefined ||
      (isObject(positionFamiliarity) &&
        hasOnly(positionFamiliarity, RATED_POSITIONS) &&
        Object.values(positionFamiliarity).every(isPercentage)))
  )
}

/** Проверяет интервал прогноза независимо от текущего позиционного рейтинга. */
export const isPlayerPotential = (value: unknown): value is PlayerPotential =>
  isObject(value) &&
  hasOnly(value, POTENTIAL_IDS) &&
  isAttributeValue(value.expectedRating) &&
  isAttributeValue(value.estimatedMin) &&
  isAttributeValue(value.estimatedMax) &&
  value.estimatedMin <= value.expectedRating &&
  value.expectedRating <= value.estimatedMax &&
  isPercentage(value.confidence)

/** Допускает старые версии генератора, поскольку все значения уже сохранены. */
const isGeneration = (value: unknown) =>
  isObject(value) &&
  hasOnly(value, [
    'archetype',
    'generatorVersion',
    'targetRating',
    'seed',
    'overrides',
    'kind',
    'incomplete',
    'neutralFallback',
  ]) &&
  (value.kind === undefined || GENERATION_KINDS.some(kind => kind === value.kind)) &&
  (value.incomplete === undefined || typeof value.incomplete === 'boolean') &&
  (value.neutralFallback === undefined || typeof value.neutralFallback === 'boolean') &&
  typeof value.archetype === 'string' &&
  Object.hasOwn(ARCHETYPES, value.archetype) &&
  typeof value.generatorVersion === 'number' &&
  Number.isSafeInteger(value.generatorVersion) &&
  value.generatorVersion > 0 &&
  typeof value.seed === 'number' &&
  Number.isInteger(value.seed) &&
  value.seed >= 0 &&
  value.seed <= 0xffffffff &&
  isAttributeValue(value.targetRating) &&
  isSparse(value.overrides, ATTRIBUTE_IDS)

const PROFILE_FIELDS: (keyof PlayerAttributeProfile)[] = [
  'version',
  'abilities',
  'tendencies',
  'personality',
  'specialSkills',
  'potential',
  'weakFootAbility',
  'source',
  'sources',
  'generation',
  'primaryPosition',
  'secondaryPositions',
  'positionFamiliarity',
  'referenceRating',
  'archetype',
  'reputation',
]

/** Принимает только полную версию профиля, включая валидные источники имеющихся полей. */
export const isPlayerAttributeProfile = (input: unknown): input is PlayerAttributeProfile => {
  if (
    !isObject(input) ||
    (input.version !== 1 && input.version !== PROFILE_VERSION) ||
    !hasOnly(input, PROFILE_FIELDS)
  )
    return false
  const { sources, source, specialSkills } = input
  return (
    hasValidPositions(input) &&
    (input.referenceRating === undefined || isReferenceRating(input.referenceRating)) &&
    (input.archetype === undefined ||
      (typeof input.archetype === 'string' && Object.hasOwn(ARCHETYPES, input.archetype))) &&
    (input.reputation === undefined || isPercentage(input.reputation)) &&
    isLayer(input.abilities, ABILITY_IDS) &&
    isLayer(input.tendencies, TENDENCY_IDS) &&
    isLayer(input.personality, PERSONALITY_IDS) &&
    isObject(specialSkills) &&
    isSparse(specialSkills, SPECIAL_SKILL_IDS) &&
    isPlayerPotential(input.potential) &&
    isAttributeValue(input.weakFootAbility) &&
    ATTRIBUTE_SOURCES.some(id => id === source) &&
    isObject(sources) &&
    hasOnly(sources, [
      ...ATTRIBUTE_IDS,
      ...Object.keys(specialSkills),
      'weakFootAbility',
      'potential',
    ]) &&
    Object.values(sources).every(value => ATTRIBUTE_SOURCES.some(id => id === value)) &&
    (source !== 'GENERATED' || input.generation !== undefined) &&
    (input.generation === undefined || isGeneration(input.generation))
  )
}

/** Проверяет привязку базового профиля к игроку и ненулевой полуинтервал применимости. */
const isBaseProfile = (value: unknown) =>
  isObject(value) &&
  hasOnly(value, ['playerId', 'effectiveFrom', 'effectiveTo', 'profile']) &&
  typeof value.playerId === 'string' &&
  value.playerId.startsWith('player-') &&
  isCalendarDate(value.effectiveFrom) &&
  isCalendarDate(value.effectiveTo) &&
  value.effectiveFrom < value.effectiveTo &&
  isPlayerAttributeProfile(value.profile)

/** Проверяет каждое свидетельство отдельно до выбора более приоритетного источника. */
export const isPlayerAttributeEstimates = (value: unknown): value is PlayerAttributeEstimates =>
  isObject(value) &&
  hasOnly(value, [
    'targetRating',
    'referenceRating',
    'archetype',
    'values',
    'measurements',
    'baseProfile',
    'squadStatus',
    'clubLevel',
    'competitionLevel',
    'minutesShare',
    'performanceEstimate',
  ]) &&
  (value.targetRating === undefined || isAttributeValue(value.targetRating)) &&
  (value.referenceRating === undefined || isReferenceRating(value.referenceRating)) &&
  (value.archetype === undefined ||
    (typeof value.archetype === 'string' && Object.hasOwn(ARCHETYPES, value.archetype))) &&
  (value.squadStatus === undefined || SQUAD_STATUSES.some(status => status === value.squadStatus)) &&
  (value.clubLevel === undefined || isAttributeValue(value.clubLevel)) &&
  (value.competitionLevel === undefined || isAttributeValue(value.competitionLevel)) &&
  (value.performanceEstimate === undefined || isAttributeValue(value.performanceEstimate)) &&
  (value.minutesShare === undefined || isPercentage(value.minutesShare)) &&
  (value.baseProfile === undefined || isBaseProfile(value.baseProfile)) &&
  (value.measurements === undefined || isSparse(value.measurements, ABILITY_IDS)) &&
  (value.values === undefined || isSparse(value.values, ATTRIBUTE_IDS))

/** Проверяет состояние экземпляра игрока без обращения к историческому профилю. */
export const isPlayerCurrentState = (input: unknown): input is PlayerCurrentState =>
  isObject(input) &&
  hasOnly(input, [...STATE_IDS, 'injuryState']) &&
  STATE_IDS.every(id => isPercentage(input[id])) &&
  INJURY_STATES.some(state => input.injuryState === state)
