import type { AbilityId, SpecialSkillId } from '@/football/domain/attributes'
import type { Action, Participant, Tag } from '@/football/simulation/model'

/** Доли в процентах. Для пасов и ударов указаны веса до обработки входящего мяча. */
export const PROFILE_WEIGHTS = {
  shortPassing: { shortPassing: 60, curve: 5, firstTouch: 15, balance: 10, composure: 10 },
  longPassing: { longPassing: 55, curve: 10, firstTouch: 15, balance: 10, composure: 10 },
  crossing: { crossing: 50, longPassing: 10, curve: 15, firstTouch: 10, balance: 10, composure: 5 },
  through: { shortPassing: 55, curve: 10, firstTouch: 10, balance: 10, composure: 15 },
  switchPlay: {
    longPassing: 55,
    curve: 10,
    firstTouch: 10,
    shotPower: 5,
    balance: 10,
    composure: 10,
  },
  finishing: { finishing: 55, curve: 5, firstTouch: 10, shotPower: 5, balance: 10, composure: 15 },
  longShots: { longShots: 50, curve: 10, firstTouch: 10, shotPower: 15, balance: 10, composure: 5 },
  clear: { shotPower: 45, longPassing: 25, balance: 20, composure: 10 },
  receive: { firstTouch: 55, ballControl: 25, balance: 10, reactions: 10 },
  touch: { firstTouch: 50, ballControl: 20, agility: 20, balance: 10 },
  dribble: { dribbling: 50, ballControl: 25, agility: 15, balance: 10 },
  beat: { dribbling: 45, acceleration: 20, agility: 15, ballControl: 10, balance: 10 },
  carry: { ballControl: 50, acceleration: 20, balance: 15, sprintSpeed: 15 },
  escape: { ballControl: 35, agility: 30, acceleration: 25, balance: 10 },
  redirect: { agility: 40, ballControl: 35, balance: 25 },
  turn: { agility: 35, balance: 20, ballControl: 30, shielding: 15 },
  shield: { shielding: 45, strength: 25, balance: 20, ballControl: 10 },
  hold: { ballControl: 55, shielding: 20, strength: 15, balance: 10 },
  wait: { ballControl: 40, balance: 20, shielding: 20, composure: 20 },
  protect: {
    ballControl: 24,
    shielding: 20,
    balance: 14,
    strength: 12,
    agility: 10,
    firstTouch: 8,
    reactions: 7,
    composure: 5,
  },
  tackle: {
    standingTackle: 35,
    anticipation: 15,
    reactions: 10,
    defensivePositioning: 10,
    acceleration: 10,
    balance: 8,
    strength: 7,
    concentration: 5,
  },
  keeper: {
    gkReflexes: 35,
    gkDiving: 20,
    gkPositioning: 15,
    gkOneOnOnes: 10,
    reactions: 10,
    concentration: 5,
    jumping: 5,
  },
} satisfies Record<string, Partial<Record<AbilityId, number>>>

export type SkillProfile = keyof typeof PROFILE_WEIGHTS
/** Профиль без контекстных тегов используется также при проверке реестра действий. */
export const BASIC_PROFILE = {
  pass: 'shortPassing',
  shot: 'finishing',
  dribble: 'dribble',
  beat: 'beat',
  escape: 'escape',
  carry: 'carry',
  turn: 'turn',
  redirect: 'redirect',
  shield: 'shield',
  hold: 'hold',
  wait: 'wait',
  clear: 'clear',
  receive: 'receive',
  touch: 'touch',
} satisfies Record<Action, SkillProfile>

/** Добавочная трудность координации до учёта дистанции и положения тела. */
export const BASE_DIFFICULTY = {
  shortPassing: 0.01,
  longPassing: 0.06,
  switchPlay: 0.08,
  through: 0.1,
  crossing: 0.12,
  finishing: 0.04,
  longShots: 0.1,
  clear: 0.02,
  receive: 0.02,
  touch: 0.08,
  dribble: 0.09,
  beat: 0.13,
  carry: 0.02,
  escape: 0.06,
  redirect: 0.07,
  turn: 0.08,
  shield: 0.03,
  hold: 0,
  wait: 0.01,
} satisfies Record<
  | (typeof BASIC_PROFILE)[Action]
  | 'longPassing'
  | 'switchPlay'
  | 'through'
  | 'crossing'
  | 'longShots',
  number
>

/** Особый приём обменивает дополнительную сложность и время на ситуативную возможность. */
export const TECHNIQUES = {
  outsideFootPass: { difficulty: 0.13, rotationSaving: 0.55, delay: 0.02 },
  backheelPass: { difficulty: 0.22, rotationSaving: 0.93, delay: 0.01 },
  drivenLongPass: { difficulty: 0.14, rotationSaving: 0, delay: 0.04 },
  disguisedPass: { difficulty: 0.15, rotationSaving: 0.2, delay: 0.04 },
  directionalFirstTouch: { difficulty: 0.1, rotationSaving: 0.32, delay: 0 },
  pressResistantTurn: { difficulty: 0.14, rotationSaving: 0.48, delay: 0.02 },
  bodyFeint: { difficulty: 0.12, rotationSaving: 0.15, delay: 0.06 },
} satisfies Partial<
  Record<SpecialSkillId, { difficulty: number; rotationSaving: number; delay: number }>
>
export type Technique = keyof typeof TECHNIQUES

/** Выбирает базовый профиль по назначению передачи до поправок на ногу и число касаний. */
export const executionProfile = (action: Action, tags: Tag[]): keyof typeof BASE_DIFFICULTY => {
  if (action === 'shot' && tags.includes('longShot')) return 'longShots'
  if (action !== 'pass') return BASIC_PROFILE[action]
  if (tags.includes('cross')) return 'crossing'
  if (tags.includes('switch')) return 'switchPlay'
  if (tags.includes('through')) return 'through'
  return tags.includes('long') ? 'longPassing' : 'shortPassing'
}

/** Перечисляет только входящие в конфигурацию идентификаторы. */
export const skillKeys = (profile: SkillProfile) =>
  Object.keys(PROFILE_WEIGHTS[profile]) as AbilityId[]

/** Считает базовую способность участника в долях единицы без контекста конкретной заявки. */
export const mastery = (p: Participant, profile: SkillProfile) => {
  const values: Partial<Record<AbilityId, number>> = PROFILE_WEIGHTS[profile]
  return (
    skillKeys(profile).reduce((sum, id) => sum + p.profile.abilities[id] * (values[id] ?? 0), 0) /
    10000
  )
}

/** Переносит вес уже состоявшегося касания и ненужной подкрутки на основной навык. */
export const evaluateTechnique = (
  p: Participant,
  action: Action,
  tags: Tag[],
  technique?: Technique,
) => {
  const profile = executionProfile(action, tags)
  const values: Partial<Record<AbilityId, number>> = { ...PROFILE_WEIGHTS[profile] }
  const main = skillKeys(profile)[0]
  if (profile === 'through' && tags.includes('long')) {
    values.longPassing = values.shortPassing
    delete values.shortPassing
  }
  const primary = profile === 'through' && tags.includes('long') ? 'longPassing' : main
  if ((action === 'pass' || action === 'shot') && !tags.includes('oneTouch')) {
    values[primary] = (values[primary] ?? 0) + (values.firstTouch ?? 0)
    delete values.firstTouch
  }
  if (technique === 'drivenLongPass' || technique === 'backheelPass') {
    values[primary] = (values[primary] ?? 0) + (values.curve ?? 0)
    delete values.curve
  }
  const keys = Object.keys(values) as AbilityId[]
  const weights = keys.map(id => {
    const weight = (values[id] ?? 0) / 100
    const value = p.profile.abilities[id]
    return { id, weight, value, contribution: value * weight }
  })
  const quality = weights.reduce((sum, row) => sum + row.contribution, 0) / 100
  return { profile, keys, weights, quality }
}
