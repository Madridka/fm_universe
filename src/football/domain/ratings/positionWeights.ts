import { RATED_POSITIONS } from '@/football/domain/ratings/positions'

import type { AbilityId } from '@/football/domain/attributes'
import type { PlayingPosition } from '@/football/domain/ratings/positions'

export const RATING_GROUPS = ['PRIMARY', 'SUPPORTING', 'SECONDARY'] as const
export type RatingGroup = (typeof RATING_GROUPS)[number]
export type PositionWeights = Readonly<Partial<Record<AbilityId, number>>>
type GroupWeights = Readonly<Record<RatingGroup, PositionWeights>>

const FIELD_SHARES = { PRIMARY: 55, SUPPORTING: 30, SECONDARY: 15 }
const KEEPER_SHARES = { PRIMARY: 60, SUPPORTING: 30, SECONDARY: 10 }

// Единицы внутри группы относительные. Доля группы сохраняется при изменении одного веса.
const WEIGHTS = {
  GK: {
    PRIMARY: {
      gkReflexes: 15,
      gkPositioning: 14,
      gkDiving: 12,
      gkHandling: 11,
      gkOneOnOnes: 8,
    },
    SUPPORTING: {
      gkAerialReach: 6,
      gkCommandOfArea: 5,
      reactions: 5,
      concentration: 5,
      decisions: 4,
      gkRushingOut: 3,
      gkPunching: 2,
    },
    SECONDARY: {
      composure: 3,
      gkKicking: 2,
      shortPassing: 2,
      gkThrowing: 1,
      longPassing: 1,
      firstTouch: 1,
    },
  },
  CB: {
    PRIMARY: {
      defensivePositioning: 14,
      marking: 11,
      standingTackle: 12,
      anticipation: 10,
      concentration: 8,
    },
    SUPPORTING: {
      heading: 6,
      jumping: 4,
      strength: 5,
      reactions: 5,
      slidingTackle: 4,
      decisions: 3,
      tacticalAwareness: 3,
    },
    SECONDARY: {
      sprintSpeed: 4,
      acceleration: 3,
      shortPassing: 3,
      ballControl: 2,
      firstTouch: 2,
      composure: 1,
    },
  },
  LB: {
    PRIMARY: {
      standingTackle: 12,
      defensivePositioning: 11,
      marking: 9,
      sprintSpeed: 8,
      stamina: 8,
      acceleration: 7,
    },
    SUPPORTING: {
      crossing: 6,
      anticipation: 5,
      slidingTackle: 5,
      shortPassing: 4,
      agility: 4,
      reactions: 3,
      decisions: 3,
    },
    SECONDARY: {
      ballControl: 3,
      dribbling: 3,
      firstTouch: 2,
      strength: 2,
      concentration: 2,
      offTheBall: 2,
      recovery: 1,
    },
  },
  LWB: {
    PRIMARY: {
      crossing: 11,
      stamina: 10,
      sprintSpeed: 9,
      acceleration: 8,
      dribbling: 9,
      repeatedSprints: 8,
    },
    SUPPORTING: {
      offTheBall: 6,
      standingTackle: 6,
      shortPassing: 5,
      defensivePositioning: 5,
      ballControl: 4,
      firstTouch: 4,
    },
    SECONDARY: {
      marking: 3,
      decisions: 3,
      agility: 3,
      vision: 2,
      anticipation: 2,
      recovery: 2,
    },
  },
  DM: {
    PRIMARY: {
      defensivePositioning: 12,
      standingTackle: 11,
      anticipation: 9,
      tacticalAwareness: 8,
      decisions: 7,
      shortPassing: 8,
    },
    SUPPORTING: {
      strength: 5,
      stamina: 5,
      ballControl: 5,
      concentration: 5,
      marking: 4,
      firstTouch: 3,
      longPassing: 3,
    },
    SECONDARY: {
      acceleration: 3,
      agility: 2,
      scanning: 3,
      composure: 2,
      vision: 2,
      dribbling: 2,
      reactions: 1,
    },
  },
  CM: {
    PRIMARY: {
      shortPassing: 12,
      longPassing: 8,
      vision: 9,
      decisions: 10,
      firstTouch: 8,
      ballControl: 8,
    },
    SUPPORTING: {
      scanning: 4,
      tacticalAwareness: 4,
      composure: 3,
      stamina: 5,
      dribbling: 5,
      anticipation: 3,
      decisionSpeed: 3,
      reactions: 3,
    },
    SECONDARY: {
      acceleration: 2,
      sprintSpeed: 2,
      balance: 1,
      agility: 1,
      strength: 3,
      standingTackle: 2,
      defensivePositioning: 2,
      offTheBall: 2,
    },
  },
  AM: {
    PRIMARY: {
      vision: 11,
      creativity: 10,
      shortPassing: 9,
      firstTouch: 8,
      ballControl: 9,
      decisions: 8,
    },
    SUPPORTING: {
      dribbling: 7,
      offTheBall: 6,
      finishing: 5,
      decisionSpeed: 4,
      composure: 4,
      scanning: 4,
    },
    SECONDARY: {
      acceleration: 3,
      agility: 3,
      longShots: 2,
      longPassing: 2,
      anticipation: 2,
      balance: 2,
      stamina: 1,
    },
  },
  LM: {
    PRIMARY: {
      crossing: 11,
      dribbling: 10,
      shortPassing: 9,
      sprintSpeed: 8,
      stamina: 9,
      ballControl: 8,
    },
    SUPPORTING: {
      acceleration: 6,
      firstTouch: 5,
      offTheBall: 5,
      vision: 5,
      creativity: 4,
      defensivePositioning: 5,
    },
    SECONDARY: {
      decisions: 3,
      agility: 3,
      standingTackle: 2,
      finishing: 2,
      repeatedSprints: 2,
      balance: 2,
      curve: 1,
    },
  },
  LW: {
    PRIMARY: {
      dribbling: 13,
      acceleration: 11,
      sprintSpeed: 9,
      ballControl: 8,
      offTheBall: 8,
      agility: 6,
    },
    SUPPORTING: {
      firstTouch: 6,
      finishing: 8,
      creativity: 5,
      crossing: 3,
      decisions: 4,
      reactions: 4,
    },
    SECONDARY: {
      vision: 2,
      shortPassing: 1,
      composure: 4,
      balance: 1,
      repeatedSprints: 2,
      anticipation: 5,
    },
  },
  SS: {
    PRIMARY: {
      finishing: 11,
      offTheBall: 10,
      ballControl: 9,
      firstTouch: 9,
      vision: 8,
      decisions: 8,
    },
    SUPPORTING: {
      shortPassing: 6,
      dribbling: 6,
      anticipation: 5,
      composure: 5,
      reactions: 4,
      creativity: 4,
    },
    SECONDARY: {
      acceleration: 3,
      agility: 2,
      sprintSpeed: 2,
      longShots: 3,
      shotPower: 2,
      shielding: 2,
      balance: 1,
    },
  },
  ST: {
    PRIMARY: { finishing: 20, offTheBall: 12, reactions: 8, composure: 8, anticipation: 7 },
    SUPPORTING: {
      acceleration: 5,
      sprintSpeed: 5,
      firstTouch: 6,
      ballControl: 4,
      shotPower: 6,
      decisions: 4,
    },
    SECONDARY: {
      strength: 2,
      heading: 4,
      jumping: 2,
      dribbling: 2,
      balance: 1,
      shortPassing: 2,
      agility: 2,
    },
  },
} as const satisfies Partial<Record<PlayingPosition, GroupWeights>>

// Требования к навыкам на двух флангах одинаковы, опыт хранится раздельно.
export const POSITION_GROUP_WEIGHTS: Readonly<Record<PlayingPosition, GroupWeights>> = {
  ...WEIGHTS,
  RB: WEIGHTS.LB,
  RWB: WEIGHTS.LWB,
  RM: WEIGHTS.LM,
  RW: WEIGHTS.LW,
}

export interface AbilityWeight {
  id: AbilityId
  group: RatingGroup
  weight: number
}

/** Переводит внутригрупповые коэффициенты в проценты от всей оценки без дублирования умений. */
const normalizeWeights = (position: PlayingPosition): readonly AbilityWeight[] => {
  const shares = position === 'GK' ? KEEPER_SHARES : FIELD_SHARES
  const used = new Set<AbilityId>()
  const entries: AbilityWeight[] = []
  for (const group of RATING_GROUPS) {
    const weights = POSITION_GROUP_WEIGHTS[position][group]
    const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0)
    if (!Number.isFinite(total) || total <= 0) throw new RangeError(position)
    for (const id of Object.keys(weights) as AbilityId[]) {
      const weight = weights[id]
      if (weight === undefined || weight <= 0 || used.has(id)) throw new RangeError(id)
      used.add(id)
      entries.push({ id, group, weight: (shares[group] * weight) / total })
    }
  }
  return entries
}

/** Строит индекс для 15 позиций при загрузке конфигурации, без обхода базы игроков. */
const indexPositions = <T>(select: (position: PlayingPosition) => T) =>
  Object.fromEntries(RATED_POSITIONS.map(position => [position, select(position)])) as Readonly<
    Record<PlayingPosition, T>
  >

export const POSITION_ENTRIES = indexPositions(normalizeWeights)
export const POSITION_WEIGHTS = indexPositions<PositionWeights>(position =>
  Object.fromEntries(POSITION_ENTRIES[position].map(({ id, weight }) => [id, weight])),
)
