import { positions } from '@/football/domain/history'

import type { AbilityId } from '@/football/domain/attributes'
import type { Position } from '@/football/domain/history'

const ALIASES = { DF: 'CB', MF: 'CM', FW: 'ST', CF: 'ST' } as const
export type RatedPosition = Exclude<Position, keyof typeof ALIASES>
export type PositionWeights = Readonly<Partial<Record<AbilityId, number>>>

/** Исключает обобщённые обозначения из списка самостоятельных оценок. */
const isRatedPosition = (position: Position): position is RatedPosition =>
  !Object.hasOwn(ALIASES, position)

export const RATED_POSITIONS = positions.filter(isRatedPosition)

/** Сопоставляет обозначение протокола с расчётной позицией. Для неизвестной позиции базовая — CM. */
export const normalizePosition = (position: Position = 'CM'): RatedPosition =>
  isRatedPosition(position) ? position : ALIASES[position]

// Одинаковая важность навыков на обоих флангах до появления достоверной модели рабочей ноги.
const WEIGHTS = {
  GK: {
    gkReflexes: 20,
    gkHandling: 15,
    gkDiving: 14,
    gkPositioning: 16,
    gkOneOnOnes: 10,
    gkAerialReach: 9,
    gkCommandOfArea: 4,
    gkRushingOut: 2,
    reactions: 4,
    concentration: 3,
    decisions: 3,
  },
  CB: {
    defensivePositioning: 18,
    marking: 16,
    standingTackle: 17,
    anticipation: 10,
    strength: 9,
    heading: 8,
    jumping: 6,
    concentration: 6,
    reactions: 5,
    slidingTackle: 5,
  },
  LB: {
    standingTackle: 15,
    defensivePositioning: 14,
    marking: 10,
    slidingTackle: 8,
    anticipation: 6,
    sprintSpeed: 10,
    acceleration: 8,
    stamina: 10,
    crossing: 8,
    shortPassing: 6,
    agility: 5,
  },
  LWB: {
    crossing: 15,
    stamina: 14,
    sprintSpeed: 12,
    acceleration: 9,
    repeatedSprints: 8,
    dribbling: 9,
    shortPassing: 7,
    offTheBall: 6,
    standingTackle: 9,
    defensivePositioning: 7,
    marking: 4,
  },
  DM: {
    defensivePositioning: 16,
    standingTackle: 15,
    anticipation: 12,
    marking: 10,
    tacticalAwareness: 10,
    shortPassing: 9,
    decisions: 7,
    strength: 6,
    concentration: 6,
    stamina: 5,
    longPassing: 4,
  },
  CM: {
    shortPassing: 16,
    longPassing: 12,
    firstTouch: 10,
    ballControl: 9,
    vision: 11,
    decisions: 12,
    scanning: 9,
    tacticalAwareness: 8,
    composure: 7,
    stamina: 6,
  },
  AM: {
    vision: 15,
    creativity: 14,
    shortPassing: 10,
    firstTouch: 10,
    ballControl: 10,
    dribbling: 9,
    decisions: 8,
    offTheBall: 7,
    decisionSpeed: 6,
    finishing: 6,
    composure: 5,
  },
  LM: {
    crossing: 16,
    shortPassing: 12,
    dribbling: 11,
    ballControl: 8,
    firstTouch: 7,
    stamina: 10,
    sprintSpeed: 9,
    acceleration: 8,
    offTheBall: 7,
    vision: 6,
    defensivePositioning: 6,
  },
  LW: {
    dribbling: 18,
    acceleration: 13,
    sprintSpeed: 11,
    ballControl: 11,
    firstTouch: 9,
    crossing: 10,
    agility: 8,
    offTheBall: 8,
    finishing: 7,
    decisions: 5,
  },
  SS: {
    firstTouch: 12,
    ballControl: 10,
    finishing: 15,
    offTheBall: 14,
    vision: 9,
    shortPassing: 9,
    dribbling: 8,
    anticipation: 7,
    composure: 7,
    acceleration: 5,
    longShots: 4,
  },
  ST: {
    finishing: 24,
    offTheBall: 16,
    anticipation: 11,
    reactions: 9,
    composure: 10,
    firstTouch: 9,
    acceleration: 7,
    shotPower: 6,
    heading: 8,
  },
} as const satisfies Partial<Record<RatedPosition, PositionWeights>>

export const POSITION_WEIGHTS: Readonly<Record<RatedPosition, PositionWeights>> = {
  ...WEIGHTS,
  RB: WEIGHTS.LB,
  RWB: WEIGHTS.LWB,
  RM: WEIGHTS.LM,
  RW: WEIGHTS.LW,
}
