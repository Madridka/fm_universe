import {
  ABILITY_IDS,
  ATTRIBUTE_MAX,
  ATTRIBUTE_MIN,
  ATTRIBUTES,
  PERSONALITY_IDS,
  TENDENCY_IDS,
} from '@/football/domain/attributes/registry'

import type {
  AbilityId,
  AttributeId,
  PersonalityId,
  PlayerAbilities,
  PlayerPersonality,
  PlayerTendencies,
  SpecialSkillId,
  TendencyId,
} from '@/football/domain/attributes/registry'
import type { ArchetypeId } from '@/football/domain/generation/archetypes'
import type { PlayerId } from '@/football/domain/identity'
import type { PlayingPosition } from '@/football/domain/ratings/positions'

export const ATTRIBUTE_SOURCES = [
  'DEFAULT',
  'MANUAL',
  'VERIFIED_MEASUREMENT',
  'ESTIMATED',
  'HISTORICAL',
  'GENERATED',
  'TEMPLATE',
  'TEST_FIXTURE',
] as const
export type AttributeSource = (typeof ATTRIBUTE_SOURCES)[number]
export type SourceId = AttributeId | SpecialSkillId | 'weakFootAbility' | 'potential'
export const POTENTIAL_IDS = [
  'expectedRating',
  'estimatedMin',
  'estimatedMax',
  'confidence',
] as const
export type PlayerPotential = Record<(typeof POTENTIAL_IDS)[number], number>
export const PROFILE_VERSION = 2
export type ReferenceRating = number | [number, number]
export const GENERATION_KINDS = ['REAL', 'FICTIONAL', 'LABORATORY'] as const
export type GenerationKind = (typeof GENERATION_KINDS)[number]
export const SQUAD_STATUSES = [
  'YOUTH',
  'PROSPECT',
  'RESERVE',
  'ROTATION',
  'REGULAR',
  'IMPORTANT',
  'KEY_PLAYER',
] as const
export type SquadStatus = (typeof SQUAD_STATUSES)[number]
export type DevelopmentArea =
  | 'speed'
  | 'strength'
  | 'endurance'
  | 'technical'
  | 'mental'
  | 'personality'
  | 'goalkeeping'

/** Метаданные исходной генерации. Ручная правка не переписывает параметры её воспроизведения. */
export interface ProfileGeneration {
  archetype: ArchetypeId
  seed: number
  generatorVersion: number
  /** В версии 1 тип генерации и полнота исходных сведений не записывались. */
  kind?: GenerationKind
  incomplete?: boolean
  /** Уровень выбран нейтрально из-за отсутствия данных для оценки силы. */
  neutralFallback?: boolean
  targetRating: number
  overrides: Partial<Record<AttributeId, number>>
}

/** Частичные авторские оценки конкретного периода до заполнения пробелов генератором. */
export interface PlayerAttributeEstimates {
  readonly archetype?: ArchetypeId
  readonly targetRating?: number
  readonly referenceRating?: ReferenceRating
  readonly squadStatus?: SquadStatus
  /** Уровни клуба, соревнования и выступлений на шкале 1–100, доля минут в процентах. */
  readonly clubLevel?: number
  readonly competitionLevel?: number
  readonly performanceEstimate?: number
  readonly minutesShare?: number
  /** Подтверждённые сведения, уже приведённые к игровой шкале способностей. */
  readonly measurements?: Readonly<Partial<Record<AbilityId, number>>>
  /** Базовый профиль применим только к указанному игроку внутри полуинтервала дат. */
  readonly baseProfile?: {
    readonly playerId: PlayerId
    readonly effectiveFrom: string
    readonly effectiveTo: string
    readonly profile: PlayerAttributeProfile
  }
  readonly values?: Readonly<Partial<Record<AttributeId, number>>>
}

/** Версия данных игрока. Сведения о происхождении хранятся только для исключений из source. */
export interface PlayerAttributeProfile {
  version: 1 | typeof PROFILE_VERSION
  primaryPosition?: PlayingPosition
  secondaryPositions?: PlayingPosition[]
  positionFamiliarity?: Partial<Record<PlayingPosition, number>>
  referenceRating?: ReferenceRating
  archetype?: ArchetypeId
  reputation?: number
  abilities: PlayerAbilities
  tendencies: PlayerTendencies
  personality: PlayerPersonality
  specialSkills: Partial<Record<SpecialSkillId, number>>
  potential: PlayerPotential
  weakFootAbility: number
  source: AttributeSource
  sources: Partial<Record<SourceId, AttributeSource>>
  generation?: ProfileGeneration
}

export const INJURY_STATES = ['healthy', 'limited', 'injured'] as const
const NEUTRAL_STATE = {
  energy: 100,
  accumulatedFatigue: 0,
  matchSharpness: 50,
  physicalCondition: 100,
  morale: 50,
  confidence: 50,
  nervousness: 0,
  motivation: 50,
  frustration: 0,
  tacticalFamiliarity: 50,
  roleFamiliarity: 50,
  managerTrust: 50,
  recentForm: 50,
}
export type StateId = keyof typeof NEUTRAL_STATE
export const STATE_IDS = Object.keys(NEUTRAL_STATE) as StateId[]
export type PlayerCurrentState = Record<StateId, number> & {
  injuryState: (typeof INJURY_STATES)[number]
}

/** Выделяет новое независимое состояние при создании экземпляра игрока. */
export const createCurrentState = (): PlayerCurrentState => ({
  ...NEUTRAL_STATE,
  injuryState: 'healthy',
})

/** Отсекает пропуски, строки, бесконечности и ноль без округления дробной части. */
export const isAttributeValue = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value >= ATTRIBUTE_MIN &&
  value <= ATTRIBUTE_MAX

/** Проверяет процент на замкнутом отрезке от нуля до ста. */
export const isPercentage = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100

/** Создаёт полный слой значений из метаданных справочника. */
const defaults = <T extends AttributeId>(ids: readonly T[]) =>
  Object.fromEntries(ids.map(id => [id, ATTRIBUTES[id].defaultValue])) as Record<T, number>

/** Возвращает профиль без утверждений о реальных способностях или прогнозе развития. */
export const createDefaultProfile = (): PlayerAttributeProfile => ({
  version: PROFILE_VERSION,
  abilities: defaults(ABILITY_IDS),
  tendencies: defaults(TENDENCY_IDS),
  personality: defaults(PERSONALITY_IDS),
  specialSkills: {},
  potential: { expectedRating: 50, estimatedMin: 1, estimatedMax: 100, confidence: 0 },
  weakFootAbility: 50,
  source: 'DEFAULT',
  sources: {},
})

/** Копирует все изменяемые уровни, включая исходные ограничения генератора, без API браузера. */
export const clonePlayerProfile = (profile: PlayerAttributeProfile): PlayerAttributeProfile => {
  const copy = {
    ...profile,
    abilities: { ...profile.abilities },
    tendencies: { ...profile.tendencies },
    personality: { ...profile.personality },
    specialSkills: { ...profile.specialSkills },
    potential: { ...profile.potential },
    sources: { ...profile.sources },
  }
  if (profile.generation) {
    copy.generation = { ...profile.generation, overrides: { ...profile.generation.overrides } }
  }
  if (profile.secondaryPositions) copy.secondaryPositions = [...profile.secondaryPositions]
  if (profile.positionFamiliarity) copy.positionFamiliarity = { ...profile.positionFamiliarity }
  if (Array.isArray(profile.referenceRating)) copy.referenceRating = [...profile.referenceRating]
  return copy
}

/** Определяет слой предпочтений по единому справочнику. */
const isTendency = (id: AttributeId): id is TendencyId => ATTRIBUTES[id].category === 'tendencies'

/** Отделяет черты личности от умений и предпочтений. */
const isPersonality = (id: AttributeId): id is PersonalityId =>
  ATTRIBUTES[id].category === 'personality'

/** Читает исходное число по идентификатору без изменения доступности или точности. */
export const getAttribute = (profile: PlayerAttributeProfile, id: AttributeId): number => {
  if (isTendency(id)) return profile.tendencies[id]
  if (isPersonality(id)) return profile.personality[id]
  return profile.abilities[id]
}

/** Обновляет число вместе с его источником только после проверки границ. */
export const setAttribute = (
  profile: PlayerAttributeProfile,
  id: AttributeId,
  value: number,
  source: AttributeSource,
) => {
  const definition = ATTRIBUTES[id]
  if (
    !Object.hasOwn(ATTRIBUTES, id) ||
    !isAttributeValue(value) ||
    value < definition.min ||
    value > definition.max ||
    !ATTRIBUTE_SOURCES.includes(source)
  )
    throw new RangeError(id)
  if (isTendency(id)) profile.tendencies[id] = value
  else if (isPersonality(id)) profile.personality[id] = value
  else profile.abilities[id] = value
  if (source === profile.source) delete profile.sources[id]
  else profile.sources[id] = source
}

/** Учитывает точечное переопределение источника для существующего значения. */
export const getSource = (profile: PlayerAttributeProfile, id: SourceId): AttributeSource =>
  profile.sources[id] ?? profile.source
