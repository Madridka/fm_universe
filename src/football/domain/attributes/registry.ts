/** Перечисляет области будущего применения каждого показателя. */
const SYSTEMS = {
  technical: {
    firstTouch: ['receiving'],
    ballControl: ['carrying'],
    dribbling: ['carrying', 'duels'],
    shortPassing: ['passing'],
    longPassing: ['passing'],
    crossing: ['passing'],
    finishing: ['shooting'],
    longShots: ['shooting'],
    shotPower: ['shooting'],
    heading: ['duels', 'shooting'],
    standingTackle: ['defending', 'duels'],
    slidingTackle: ['defending', 'duels'],
    shielding: ['duels', 'carrying'],
    curve: ['passing', 'shooting'],
    freeKicks: ['setPieces'],
    penalties: ['setPieces'],
    corners: ['setPieces'],
  },
  physical: {
    acceleration: ['movement'],
    sprintSpeed: ['movement'],
    agility: ['movement'],
    balance: ['movement', 'duels'],
    strength: ['duels'],
    stamina: ['fatigue'],
    jumping: ['duels'],
    repeatedSprints: ['fatigue', 'movement'],
    recovery: ['fatigue'],
  },
  mental: {
    vision: ['perception', 'options'],
    scanning: ['perception'],
    decisionSpeed: ['timeAssessment'],
    decisions: ['choice'],
    anticipation: ['prediction'],
    offTheBall: ['movement', 'options'],
    defensivePositioning: ['defending'],
    creativity: ['options'],
    concentration: ['perception'],
    tacticalAwareness: ['instructions', 'choice'],
    composure: ['execution'],
    marking: ['defending'],
    reactions: ['perception', 'execution'],
  },
  goalkeeper: {
    gkReflexes: ['saves'],
    gkDiving: ['saves'],
    gkHandling: ['saves'],
    gkPositioning: ['saves'],
    gkOneOnOnes: ['saves', 'duels'],
    gkAerialReach: ['saves', 'duels'],
    gkPunching: ['saves'],
    gkRushingOut: ['defending'],
    gkThrowing: ['passing'],
    gkKicking: ['passing'],
    gkCommandOfArea: ['defending'],
  },
  tendencies: {
    riskTaking: ['choice'],
    tempoPreference: ['choice'],
    holdBall: ['choice', 'carrying'],
    dribbleFrequency: ['choice', 'carrying'],
    oneTouchPlay: ['choice', 'passing'],
    switchPlay: ['choice', 'passing'],
    throughBalls: ['choice', 'passing'],
    longShotFrequency: ['choice', 'shooting'],
    forwardRuns: ['choice', 'movement'],
    coverTeammates: ['choice', 'defending'],
    tackleIntensity: ['choice', 'duels'],
    roaming: ['choice', 'movement'],
    dropDeep: ['choice', 'movement'],
    cutInside: ['choice', 'movement'],
    stayWide: ['choice', 'movement'],
    pressingFrequency: ['choice', 'defending'],
    crossFrequency: ['choice', 'passing'],
    shootingFrequency: ['choice', 'shooting'],
  },
  personality: {
    consistency: ['psychology'],
    importantMatches: ['psychology'],
    tacticalDiscipline: ['instructions'],
    professionalism: ['development'],
    ambition: ['development', 'career'],
    leadership: ['psychology'],
    teamwork: ['psychology'],
    aggression: ['psychology', 'duels'],
    adaptability: ['career'],
    injuryProneness: ['health'],
    stressResistance: ['psychology'],
    determination: ['psychology'],
    selfControl: ['psychology'],
    workRate: ['movement'],
    loyalty: ['career'],
  },
} as const

/** Возвращает ключи закрытого литерала конфигурации с сохранением их типа и порядка. */
const keys = <T extends object>(config: T): readonly (keyof T & string)[] =>
  Object.keys(config) as (keyof T & string)[]

export const ATTRIBUTE_CATEGORIES = keys(SYSTEMS)
export type AttributeCategory = keyof typeof SYSTEMS
export type TechnicalAttributes = Record<keyof typeof SYSTEMS.technical, number>
export type PhysicalAttributes = Record<keyof typeof SYSTEMS.physical, number>
export type MentalAttributes = Record<keyof typeof SYSTEMS.mental, number>
export type GoalkeeperAttributes = Record<keyof typeof SYSTEMS.goalkeeper, number>
export type PlayerTendencies = Record<keyof typeof SYSTEMS.tendencies, number>
export type PlayerPersonality = Record<keyof typeof SYSTEMS.personality, number>
export type PlayerAbilities = TechnicalAttributes &
  PhysicalAttributes &
  MentalAttributes &
  GoalkeeperAttributes
export type AbilityId = keyof PlayerAbilities
export type TendencyId = keyof PlayerTendencies
export type PersonalityId = keyof PlayerPersonality
export type AttributeId = AbilityId | TendencyId | PersonalityId
export type Interpretation = 'positive' | 'negative' | 'neutral'

export const GOALKEEPER_IDS = keys(SYSTEMS.goalkeeper)
export const ABILITY_IDS = [
  ...keys(SYSTEMS.technical),
  ...keys(SYSTEMS.physical),
  ...keys(SYSTEMS.mental),
  ...GOALKEEPER_IDS,
] as const
export const TENDENCY_IDS = keys(SYSTEMS.tendencies)
export const PERSONALITY_IDS = keys(SYSTEMS.personality)
export const ATTRIBUTE_IDS = [...ABILITY_IDS, ...TENDENCY_IDS, ...PERSONALITY_IDS] as const

export interface AttributeDefinition {
  readonly id: AttributeId
  readonly category: AttributeCategory
  readonly labelKey: string
  readonly descriptionKey: string
  readonly min: number
  readonly max: number
  readonly defaultValue: number
  readonly visibility: 'public' | 'hidden'
  readonly interpretation: Interpretation
  readonly applicableTo: 'all' | 'goalkeeper'
  readonly displayOrder: number
  readonly relevantSystems: readonly string[]
}

export const ATTRIBUTE_MIN = 1
export const ATTRIBUTE_MAX = 100

/** Учитывает направление шкалы отдельно от силы предпочтения. */
const interpretationOf = (category: AttributeCategory, id: AttributeId): Interpretation => {
  if (id === 'injuryProneness') return 'negative'
  if (category === 'tendencies' || id === 'aggression' || id === 'ambition' || id === 'loyalty')
    return 'neutral'
  return 'positive'
}

/** Индексирует определения один раз. Вратарский минимум доступен и полевым игрокам. */
const createRegistry = () => {
  const registry = {} as Record<AttributeId, AttributeDefinition>
  for (const category of ATTRIBUTE_CATEGORIES) {
    const group = SYSTEMS[category]
    const entries = Object.entries<readonly string[]>(group)
    for (const [index, [name, relevantSystems]] of entries.entries()) {
      const id = name as AttributeId
      if (Object.hasOwn(registry, id)) throw new Error(id)
      registry[id] = Object.freeze<AttributeDefinition>({
        id,
        category,
        labelKey: `attributes.labels.${id}`,
        descriptionKey: `attributes.descriptions.${id}`,
        min: ATTRIBUTE_MIN,
        max: ATTRIBUTE_MAX,
        defaultValue: category === 'goalkeeper' ? 10 : 50,
        visibility: category === 'personality' ? 'hidden' : 'public',
        interpretation: interpretationOf(category, id),
        applicableTo: category === 'goalkeeper' ? 'goalkeeper' : 'all',
        displayOrder: index + 1,
        relevantSystems,
      })
    }
  }
  return Object.freeze(registry)
}

export const ATTRIBUTES = createRegistry()

/** Связывает технику выполнения с базовыми умениями и возможным контекстом её выбора. */
const skill = (
  category: 'passing' | 'shooting' | 'control' | 'restart',
  abilities: readonly AbilityId[],
  condition: 'openPlay' | 'airborneBall' | 'underPressure' | 'throwIn' | 'receiving',
) => ({ category, abilities, condition })

const TECHNIQUES = {
  outsideFootPass: skill('passing', ['shortPassing', 'curve'], 'openPlay'),
  outsideFootShot: skill('shooting', ['finishing', 'curve'], 'openPlay'),
  disguisedPass: skill('passing', ['shortPassing', 'vision'], 'openPlay'),
  bodyFeint: skill('control', ['dribbling', 'balance'], 'openPlay'),
  pressResistantTurn: skill('control', ['ballControl', 'agility'], 'underPressure'),
  drivenLongPass: skill('passing', ['longPassing', 'shotPower'], 'openPlay'),
  volley: skill('shooting', ['finishing', 'reactions'], 'airborneBall'),
  bicycleKick: skill('shooting', ['finishing', 'agility'], 'airborneBall'),
  longThrow: skill('restart', ['strength', 'balance'], 'throwIn'),
  chipShot: skill('shooting', ['finishing', 'composure'], 'openPlay'),
  directionalFirstTouch: skill('control', ['firstTouch', 'scanning'], 'receiving'),
  backheelPass: skill('passing', ['shortPassing', 'ballControl'], 'openPlay'),
}

export type SpecialSkillId = keyof typeof TECHNIQUES
export const SPECIAL_SKILL_IDS = keys(TECHNIQUES)
export type SpecialSkillDefinition = ReturnType<typeof skill> & {
  id: SpecialSkillId
  labelKey: string
  descriptionKey: string
}

export const SPECIAL_SKILLS = Object.freeze(
  Object.fromEntries(
    SPECIAL_SKILL_IDS.map(id => [
      id,
      {
        id,
        ...TECHNIQUES[id],
        labelKey: `attributes.labels.${id}`,
        descriptionKey: `attributes.descriptions.${id}`,
      },
    ]),
  ) as Record<SpecialSkillId, SpecialSkillDefinition>,
)
