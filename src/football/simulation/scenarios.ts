import { createCurrentState } from '@/football/domain/attributes'
import { generatePlayerAttributes, resolvePlayerProfile } from '@/football/domain/generation'
import { xy } from '@/football/simulation/geometry'
import { VERSION } from '@/football/simulation/model'

import type { PlayerCurrentState } from '@/football/domain/attributes'
import type { PlayerSnapshot } from '@/football/domain/history'
import type { PlayingPosition } from '@/football/domain/ratings/positions'
import type { Episode, Participant, Rule, Team } from '@/football/simulation/model'

type Slot = [Team, PlayingPosition, number, number, number?, number?]
const PRESS: Slot[] = [
  [0, 'CM', 49, 29],
  [0, 'LB', 54, 19],
  [0, 'RW', 66, 63],
  [0, 'ST', 71, 32, 4],
  [1, 'DM', 45, 30, 3, 0],
  [1, 'CM', 53, 31, 2, 205],
  [1, 'CB', 64, 30],
]
const WIDE: Slot[] = [
  [0, 'LM', 54, 7],
  [0, 'LB', 57, 15],
  [0, 'RW', 69, 61],
  [1, 'RM', 58, 9],
  [1, 'RB', 55, 12],
]
const WING: Slot[] = [
  [0, 'LW', 85, 7],
  [0, 'LB', 76, 9],
  [0, 'ST', 96, 31, 2],
  [1, 'RB', 88, 9, 2, 200],
  [1, 'GK', 102, 32],
]
const COUNTER: Slot[] = [
  [0, 'AM', 63, 34],
  [0, 'RW', 67, 52, 5],
  [0, 'LW', 66, 15, 4],
  [1, 'CB', 75, 30],
  [1, 'CB', 77, 41],
]
export const SETUPS = {
  press: PRESS,
  switchPlay: WIDE,
  split: [
    [0, 'CM', 61, 31],
    [0, 'ST', 73, 34, 5],
    [1, 'CB', 77, 29],
    [1, 'CB', 76, 40],
  ],
  wing: WING,
  double: [
    [0, 'LW', 79, 31],
    [1, 'RB', 80.2, 31],
    [1, 'CB', 83, 31],
  ],
  finish: [
    [0, 'ST', 91, 33],
    [0, 'LW', 92, 21, 3],
    [1, 'GK', 98, 34, 1, 180],
  ],
  counter: COUNTER,
  late: COUNTER,
  tired: PRESS,
  conflict: PRESS,
  repeat: WING,
} satisfies Record<string, Slot[]>
export type Scenario = keyof typeof SETUPS
export const SCENARIOS = Object.keys(SETUPS) as Scenario[]

/** Создаёт новую независимую копию тестового участника. */
export const participant = (
  id: number,
  [team, position, x, y, speed = 0, heading = team * 180]: Slot,
): Participant => ({
  id,
  team,
  position,
  x,
  y,
  speed,
  heading,
  body: heading,
  gaze: heading,
  foot: 'RIGHT',
  profile: generatePlayerAttributes({
    playerId: `player-lab-${id}`,
    position,
    seed: 812 + id,
    targetRating: 74,
    kind: 'LABORATORY',
  }).profile,
  state: createCurrentState(),
  lastScan: -0.5,
  possession: 0,
  touches: 0,
  reaction: 0,
  pressure: 0,
  memory: [],
  history: [],
})
/** Заново создаёт только явно заданную предысторию стартового слота. */
export const applyConditions = (p: Participant, id?: string) => {
  if (p.id !== 1) return
  if (id === 'tired')
    Object.assign(p.state, { energy: 32, accumulatedFatigue: 75, physicalCondition: 64 })
  if (id === 'repeat') {
    p.history = [-8, -4].map(time => ({
      time,
      other: 4,
      action: 'beat',
      success: false,
      change: -2,
    }))
    p.state.confidence = 46
  }
}
export type ReplacementPolicy = 'fresh' | 'preserve' | 'scenario'
/** Сохраняет геометрию и, по умолчанию, условия опыта. Личные наблюдения не наследуются. */
export const substitute = (
  p: Participant,
  snapshot: PlayerSnapshot,
  policy: ReplacementPolicy = 'preserve',
  scenarioId?: string,
  personal?: PlayerCurrentState,
) => {
  p.snapshot = snapshot.id
  p.profile = resolvePlayerProfile(snapshot)
  p.foot = snapshot.preferredFoot
  p.history = []
  p.memory = []
  p.lastScan = -0.5
  p.pressure = 0
  p.reaction = 0
  p.action = undefined
  if (policy !== 'preserve') p.state = personal ? { ...personal } : createCurrentState()
  if (policy === 'scenario') applyConditions(p, scenarioId)
}
/** Возвращает базовое командное правило. */
export const rule = (id: string, prefer: Rule['prefer'], priority = 1): Rule => ({
  id,
  prefer,
  priority,
  scope: 'team',
  team: 0,
  trigger: 'decision',
  active: true,
  strength: 'PRIORITY',
})
export const DEMO: Rule = {
  ...rule('diagonal', 'diagonal', 4),
  trigger: 'receive',
  target: 'RW',
  otherwise: 'short',
  fallback: 'short',
  context: {
    op: 'AND',
    children: [
      { key: 'PLAYER_ZONE', op: 'EQUALS', value: 'middle' },
      { key: 'PRESSING_OPPONENTS', op: 'GTE', value: 2 },
      { key: 'TEAMMATE_POSITION', position: 'LB', op: 'EQUALS', value: 'advanced' },
    ],
  },
  condition: {
    op: 'AND',
    children: [
      { key: 'TEAMMATE_AVAILABLE', position: 'RW', op: 'EQUALS', value: true },
      { key: 'FREE_SPACE', position: 'RW', op: 'GT', value: 5 },
    ],
  },
}
/** Разворачивает статическую расстановку без записи в базу. */
export const scenario = (id: Scenario, seed = 512): Episode => {
  const slots: Slot[] = SETUPS[id]
  const players = slots.map((slot, i) => participant(i + 1, slot))
  const p = players[0]
  applyConditions(p, id)
  return {
    id,
    version: VERSION,
    seed,
    players,
    field: { length: 105, width: 68 },
    direction: [1, -1],
    minute: id === 'late' ? 89 : 15,
    score: [0, id === 'late' ? 1 : 0],
    importance: 70,
    risk: 50,
    phase: id === 'counter' ? 'transition' : 'attack',
    time: 0,
    cycle: 0,
    before: 0.8,
    sight: 1,
    pressing: 1,
    ball: { ...xy(p), owner: p.id, speed: 10, height: 0 },
    events: [],
    rules:
      id === 'conflict'
        ? [
            rule('short', 'short'),
            { ...rule('switch', 'switch', 2), scope: 1 },
            {
              ...rule('forward', 'forward', 3),
              condition: { key: 'PRESSURE_LEVEL', op: 'GTE', value: 2 },
            },
            structuredClone(DEMO),
          ]
        : [],
  }
}
