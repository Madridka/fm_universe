import type { AbilityId, SpecialSkillId, TendencyId } from '@/football/domain/attributes'
import type { RatedPosition } from '@/football/domain/ratings'

/** Отклонения от целевого уровня в пунктах до калибровки позиционной оценки. */
type Interval = readonly [min: number, max: number]

/** Форма начального распределения. После создания игрока его роль остаётся свободной. */
export interface PlayerArchetype {
  readonly position: RatedPosition
  readonly strong: readonly AbilityId[]
  readonly weak: readonly AbilityId[]
  readonly ranges: Readonly<Record<'strong' | 'typical' | 'weak', Interval>>
  readonly tendencies: Readonly<Partial<Record<TendencyId, number>>>
  readonly variation: number
  readonly skills: readonly SpecialSkillId[]
}

/** Задаёт симметричный разброс относительно типичного смещения каждой группы способностей. */
const shape = (
  position: RatedPosition,
  strong: AbilityId[],
  weak: AbilityId[],
  tendencies: PlayerArchetype['tendencies'],
  skills: SpecialSkillId[],
  variation: number,
): PlayerArchetype => ({
  position,
  strong,
  weak,
  ranges: {
    strong: [7 - variation, 7 + variation],
    typical: [-9 - variation, -9 + variation],
    weak: [-29 - variation, -29 + variation],
  },
  tendencies,
  skills,
  variation,
})

export const ARCHETYPES = {
  balancedGoalkeeper: shape(
    'GK',
    ['gkHandling', 'gkReflexes', 'gkPositioning', 'gkAerialReach', 'concentration'],
    ['finishing', 'dribbling', 'crossing', 'offTheBall', 'marking'],
    { riskTaking: 30, holdBall: 42, switchPlay: 64, forwardRuns: 8 },
    ['drivenLongPass'],
    5,
  ),
  sweeperKeeper: shape(
    'GK',
    ['gkRushingOut', 'gkKicking', 'gkOneOnOnes', 'shortPassing', 'longPassing', 'decisions'],
    ['finishing', 'crossing', 'heading', 'offTheBall'],
    { riskTaking: 66, tempoPreference: 73, roaming: 72, oneTouchPlay: 75 },
    ['drivenLongPass', 'directionalFirstTouch'],
    7,
  ),
  shotStopper: shape(
    'GK',
    ['gkReflexes', 'gkDiving', 'gkOneOnOnes', 'reactions', 'agility'],
    ['gkKicking', 'shortPassing', 'longPassing', 'finishing', 'offTheBall'],
    { riskTaking: 22, roaming: 16, holdBall: 66, forwardRuns: 5 },
    ['drivenLongPass'],
    6,
  ),
  traditionalCentreBack: shape(
    'CB',
    ['standingTackle', 'heading', 'marking', 'defensivePositioning', 'strength', 'jumping'],
    ['dribbling', 'finishing', 'creativity', 'crossing', 'freeKicks'],
    { riskTaking: 21, coverTeammates: 82, tackleIntensity: 76, forwardRuns: 16 },
    ['longThrow', 'volley'],
    6,
  ),
  ballPlayingDefender: shape(
    'CB',
    ['shortPassing', 'longPassing', 'composure', 'scanning', 'anticipation', 'standingTackle'],
    ['finishing', 'crossing', 'offTheBall', 'penalties'],
    { riskTaking: 59, switchPlay: 79, coverTeammates: 76, dribbleFrequency: 32 },
    ['drivenLongPass', 'disguisedPass', 'pressResistantTurn'],
    6,
  ),
  attackingFullBack: shape(
    'RB',
    ['crossing', 'acceleration', 'sprintSpeed', 'stamina', 'repeatedSprints', 'dribbling'],
    ['heading', 'finishing', 'freeKicks', 'penalties'],
    { forwardRuns: 88, crossFrequency: 86, stayWide: 79, pressingFrequency: 68 },
    ['longThrow', 'bodyFeint', 'outsideFootPass'],
    8,
  ),
  defensiveFullBack: shape(
    'LB',
    ['marking', 'standingTackle', 'defensivePositioning', 'anticipation', 'slidingTackle'],
    ['finishing', 'creativity', 'longShots', 'freeKicks'],
    { coverTeammates: 86, forwardRuns: 26, stayWide: 74, riskTaking: 27 },
    ['longThrow', 'drivenLongPass'],
    6,
  ),
  holdingMidfielder: shape(
    'DM',
    ['defensivePositioning', 'anticipation', 'standingTackle', 'tacticalAwareness', 'marking'],
    ['finishing', 'crossing', 'dribbling', 'offTheBall'],
    { coverTeammates: 90, dropDeep: 83, roaming: 18, riskTaking: 27 },
    ['drivenLongPass', 'pressResistantTurn'],
    5,
  ),
  ballWinningMidfielder: shape(
    'DM',
    ['standingTackle', 'slidingTackle', 'strength', 'reactions', 'stamina', 'repeatedSprints'],
    ['creativity', 'freeKicks', 'crossing', 'finishing'],
    { tackleIntensity: 89, pressingFrequency: 91, coverTeammates: 80, holdBall: 27 },
    ['directionalFirstTouch', 'volley'],
    7,
  ),
  balancedMidfielder: shape(
    'CM',
    ['shortPassing', 'firstTouch', 'decisions', 'tacticalAwareness', 'stamina'],
    ['heading', 'jumping', 'penalties'],
    { oneTouchPlay: 63, tempoPreference: 58, coverTeammates: 65, throughBalls: 58 },
    ['directionalFirstTouch', 'backheelPass'],
    5,
  ),
  deepLyingPlaymaker: shape(
    'CM',
    ['shortPassing', 'longPassing', 'scanning', 'vision', 'composure', 'decisions'],
    ['sprintSpeed', 'heading', 'finishing', 'jumping'],
    { switchPlay: 91, dropDeep: 90, oneTouchPlay: 76, forwardRuns: 24 },
    ['drivenLongPass', 'disguisedPass', 'outsideFootPass'],
    6,
  ),
  boxToBoxMidfielder: shape(
    'CM',
    ['stamina', 'repeatedSprints', 'recovery', 'offTheBall', 'standingTackle', 'shotPower'],
    ['freeKicks', 'corners', 'crossing'],
    { pressingFrequency: 84, forwardRuns: 78, roaming: 74, coverTeammates: 72 },
    ['volley', 'directionalFirstTouch'],
    7,
  ),
  attackingPlaymaker: shape(
    'AM',
    ['vision', 'creativity', 'firstTouch', 'ballControl', 'shortPassing', 'decisionSpeed'],
    ['standingTackle', 'marking', 'heading', 'slidingTackle', 'defensivePositioning'],
    { throughBalls: 89, roaming: 82, riskTaking: 78, holdBall: 66 },
    ['disguisedPass', 'outsideFootPass', 'pressResistantTurn', 'backheelPass'],
    7,
  ),
  traditionalWinger: shape(
    'RW',
    ['sprintSpeed', 'acceleration', 'dribbling', 'crossing', 'agility', 'repeatedSprints'],
    ['heading', 'strength', 'marking', 'standingTackle'],
    { stayWide: 92, crossFrequency: 88, dribbleFrequency: 85, cutInside: 19 },
    ['bodyFeint', 'directionalFirstTouch', 'outsideFootPass'],
    8,
  ),
  insideForward: shape(
    'LW',
    ['acceleration', 'dribbling', 'finishing', 'offTheBall', 'ballControl', 'curve'],
    ['marking', 'standingTackle', 'slidingTackle', 'defensivePositioning'],
    { cutInside: 91, stayWide: 22, shootingFrequency: 82, dribbleFrequency: 81 },
    ['bodyFeint', 'outsideFootShot', 'chipShot'],
    8,
  ),
  targetForward: shape(
    'ST',
    ['strength', 'heading', 'jumping', 'shielding', 'firstTouch', 'finishing'],
    ['acceleration', 'agility', 'crossing', 'marking'],
    { holdBall: 89, oneTouchPlay: 69, dribbleFrequency: 19, stayWide: 16 },
    ['volley', 'bicycleKick', 'backheelPass'],
    6,
  ),
  poacher: shape(
    'ST',
    ['finishing', 'offTheBall', 'anticipation', 'reactions', 'acceleration', 'composure'],
    ['standingTackle', 'marking', 'crossing', 'longPassing'],
    { shootingFrequency: 93, forwardRuns: 91, dropDeep: 14, holdBall: 21 },
    ['volley', 'chipShot', 'outsideFootShot'],
    7,
  ),
  completeForward: shape(
    'ST',
    ['finishing', 'firstTouch', 'heading', 'offTheBall', 'shotPower', 'ballControl'],
    ['marking', 'slidingTackle', 'defensivePositioning'],
    { shootingFrequency: 82, forwardRuns: 78, roaming: 62, oneTouchPlay: 66 },
    ['volley', 'bicycleKick', 'chipShot', 'outsideFootShot'],
    5,
  ),
} satisfies Record<string, PlayerArchetype>

export type ArchetypeId = keyof typeof ARCHETYPES
