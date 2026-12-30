import {
  ATTRIBUTE_SOURCES,
  INJURY_STATES,
  isAttributeValue,
  isPercentage,
  POTENTIAL_IDS,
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
import { ARCHETYPES } from '@/football/domain/generation/archetypes'

import type {
  PlayerAttributeEstimates,
  PlayerAttributeProfile,
  PlayerCurrentState,
  PlayerPotential,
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

/** Проверяет предварительную оценку отдельно от полностью сформированного профиля. */
export const isPlayerAttributeEstimates = (value: unknown): value is PlayerAttributeEstimates =>
  isObject(value) &&
  hasOnly(value, ['targetRating', 'archetype', 'values']) &&
  (value.targetRating === undefined || isAttributeValue(value.targetRating)) &&
  (value.archetype === undefined ||
    (typeof value.archetype === 'string' && Object.hasOwn(ARCHETYPES, value.archetype))) &&
  isSparse(value.values, ATTRIBUTE_IDS)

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
  hasOnly(value, ['archetype', 'generatorVersion', 'targetRating', 'seed', 'overrides']) &&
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
]

/** Принимает только полную версию профиля, включая валидные источники имеющихся полей. */
export const isPlayerAttributeProfile = (input: unknown): input is PlayerAttributeProfile => {
  if (!isObject(input) || input.version !== 1 || !hasOnly(input, PROFILE_FIELDS)) return false
  const { sources, source, specialSkills } = input
  return (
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

/** Проверяет состояние экземпляра игрока без обращения к историческому профилю. */
export const isPlayerCurrentState = (input: unknown): input is PlayerCurrentState =>
  isObject(input) &&
  hasOnly(input, [...STATE_IDS, 'injuryState']) &&
  STATE_IDS.every(id => isPercentage(input[id])) &&
  INJURY_STATES.some(state => input.injuryState === state)
