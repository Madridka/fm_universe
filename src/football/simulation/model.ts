import type { PlayerAttributeProfile, PlayerCurrentState } from '@/football/domain/attributes'
import type { PlayerSnapshot } from '@/football/domain/history'
import type { PlayingPosition, PositionGroup } from '@/football/domain/ratings/positions'

/** Номера выпуска, расчёта и документов изменяются независимо. */
export const VERSIONS = {
  stage: '5.1.2.1',
  engine: '2.0.0',
  balance: '1.0.0',
  scenario: 2,
  events: 2,
} as const
export const VERSION = VERSIONS.scenario
/** Секунды, метры, градусы. Угол обзора задаётся от оси до края сектора. */
export const CONFIG = {
  step: 0.04,
  horizon: 3,
  maxActions: 8,
  maxTime: 40,
  memory: 7,
  interactions: 12,
  central: 34,
  peripheral: 78,
  scanInterval: 1.6,
  sightError: 1.8,
  pressRadius: 7,
  short: 14,
  long: 28,
  shot: 42,
  reach: 0.85,
  instructionCap: 28,
  temperature: 4,
} as const
export const ACTIONS = [
  'pass',
  'receive',
  'touch',
  'turn',
  'hold',
  'shield',
  'carry',
  'dribble',
  'beat',
  'escape',
  'shot',
  'clear',
  'wait',
  'redirect',
] as const
export const TAGS = [
  ...ACTIONS,
  'short',
  'medium',
  'long',
  'diagonal',
  'switch',
  'through',
  'space',
  'back',
  'oneTouch',
  'cross',
  'longShot',
  'safe',
  'forward',
] as const
export type Action = (typeof ACTIONS)[number]
export type Tag = (typeof TAGS)[number]
export type Point = { x: number; y: number }
export type Field = { length: number; width: number }
export type Team = 0 | 1
export interface Contact extends Point {
  id: number
  team: Team
  position: PlayingPosition
  heading: number
  speed: number
}
export interface Observation extends Contact {
  body?: number
  time: number
  certainty: number
  source: 'central' | 'peripheral' | 'scan' | 'memory'
}
export interface Interaction {
  time: number
  other: number
  action: Action
  success: boolean
  change: number
}
export interface Participant extends Contact {
  snapshot?: PlayerSnapshot['id']
  foot: PlayerSnapshot['preferredFoot']
  profile: PlayerAttributeProfile
  state: PlayerCurrentState
  body: number
  gaze: number
  lastScan: number
  possession: number
  touches: number
  reaction: number
  pressure: number
  action?: Action
  memory: Observation[]
  history: Interaction[]
}
export const CONDITIONS = [
  'PLAYER_ZONE',
  'BALL_ZONE',
  'MATCH_MINUTE',
  'SCORE_DIFFERENCE',
  'PRESSURE_LEVEL',
  'PRESSING_OPPONENTS',
  'FREE_SPACE',
  'TEAMMATE_POSITION',
  'TEAMMATE_AVAILABLE',
  'PASSING_LANE_OPEN',
  'DISTANCE_TO_GOAL',
  'PLAYER_ENERGY',
  'POSSESSION_TIME',
] as const
export const OPERATORS = ['EQUALS', 'NOT_EQUALS', 'GT', 'GTE', 'LT', 'LTE', 'IN'] as const
export type Scalar = string | number | boolean
export type Condition =
  | { op: 'AND' | 'OR' | 'NOT'; children: Condition[] }
  | {
      op: (typeof OPERATORS)[number]
      key: (typeof CONDITIONS)[number]
      value: Scalar | Scalar[]
      position?: PlayingPosition
    }
export const STRENGTH = { RECOMMENDATION: 10, PRIORITY: 21, STRICT: 36 }
export const PHASES = ['attack', 'transition', 'defence'] as const
export interface Rule {
  id: string
  team: Team
  scope: 'team' | PositionGroup | PlayingPosition | number
  phase?: (typeof PHASES)[number]
  trigger: 'receive' | 'decision'
  context?: Condition
  condition?: Condition
  prefer: Tag
  otherwise?: Tag
  fallback?: Tag
  /** Запасной вариант документов первого формата. */
  alternative?: Tag
  target?: PlayingPosition
  priority: number
  strength: keyof typeof STRENGTH
  active: boolean
}
export const EVENTS = [
  'PERCEPTION_STARTED',
  'DECISION_STARTED',
  'ACTION_PREPARATION_STARTED',
  'ACTION_CANCELLED',
  'ACTION_REEVALUATED',
  'ACTION_COMPLETED',
  'ACTION_INTERRUPTED',
  'BALL_CONTROL_GAINED',
  'BALL_CONTROL_RELEASED',
  'BALL_IN_FLIGHT',
  'BALL_LOOSE',
  'BALL_CONTESTED',
  'TEAM_POSSESSION_GAINED',
  'TEAM_POSSESSION_LOST',
  'TEAM_POSSESSION_CHANGED',
  'TACKLE_RESOLVED',
  'PERCEPTION_UPDATED',
  'PLAYER_SCANNED',
  'BALL_RECEIVED',
  'FIRST_TOUCH',
  'PRESSURE_CHANGED',
  'ACTIONS_GENERATED',
  'INSTRUCTION_TRIGGERED',
  'DECISION_MADE',
  'ACTION_STARTED',
  'PASS_EXECUTED',
  'PASS_COMPLETED',
  'PASS_INTERCEPTED',
  'DRIBBLE_STARTED',
  'DRIBBLE_COMPLETED',
  'TACKLE_ATTEMPTED',
  'POSSESSION_LOST',
  'POSSESSION_CHANGED',
  'SHOT_EXECUTED',
  'SHOT_BLOCKED',
  'GOALKEEPER_SAVE',
  'GOAL',
  'BALL_OUT',
  'EPISODE_FINISHED',
] as const
export type Outcome =
  | 'complete'
  | 'intercept'
  | 'loose'
  | 'out'
  | 'miss'
  | 'post'
  | 'goal'
  | 'caught'
  | 'parried'
  | 'blocked'
  | 'tackled'
  | 'retained'
  | 'partial'
  | 'timeout'
  | 'cancelled'
export interface SimulationEvent {
  id: number
  time: number
  type: (typeof EVENTS)[number]
  actor: number
  team: Team
  other?: number
  point: Point
  cycle: number
  action?: Action
  result?: Outcome
  detail?: string | number
}
export interface Episode {
  version: typeof VERSION
  id: string
  seed: number
  field: Field
  direction: [1 | -1, 1 | -1]
  score: [number, number]
  minute: number
  importance: number
  risk: number
  phase: (typeof PHASES)[number]
  time: number
  cycle: number
  ball: Point & {
    speed: number
    owner: number | null
    height: number
    /** Последняя владевшая команда сохраняется до подтверждённого перехвата. */
    team?: Team
    phase?: 'controlled' | 'flight' | 'loose' | 'contested' | 'out' | 'goal'
  }
  players: Participant[]
  rules: Rule[]
  events: SimulationEvent[]
  before: number
  sight: number
  pressing: number
}
export interface Control {
  mode: 'auto' | 'coach' | 'manual'
  strength?: keyof typeof STRENGTH
  standard?: boolean
  tag?: Tag
  target?: number
  point?: Point
  candidate?: string
}
/** Возвращает владельца только для продолжающегося эпизода. */
export const owner = (e: Episode) => {
  const player = e.players.find(p => p.id === e.ball.owner)
  if (!player) throw new RangeError('noOwner')
  return player
}
/** Независимый поток для каждой пары этапа и номера решения. */
export const stream = (e: Episode, channel: string) => {
  let state = e.seed >>> 0
  for (const char of e.cycle + ':' + channel)
    state = Math.imul(state ^ char.charCodeAt(0), 16777619)
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let x = Math.imul(state ^ (state >>> 15), 1 | state)
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}
