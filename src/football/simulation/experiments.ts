import { setAttribute } from '@/football/domain/attributes'
import { batchAsync, replay, simulate } from '@/football/simulation/engine'
import { bearing, bound, distance, move, xy } from '@/football/simulation/geometry'
import { remember } from '@/football/simulation/memory'
import { CONFIG, owner, STRENGTH, VERSIONS } from '@/football/simulation/model'
import { participant, rule, scenario, substitute } from '@/football/simulation/scenarios'
import { collectTrial, summarize } from '@/football/simulation/statistics'

import type { AbilityId } from '@/football/domain/attributes'
import type { PlayerSnapshot } from '@/football/domain/history'
import type { BatchSize, Report } from '@/football/simulation/engine'
import type { Control, Episode, Tag } from '@/football/simulation/model'
import type { Scenario } from '@/football/simulation/scenarios'
import type { MetricId, Summary, Trial } from '@/football/simulation/statistics'

export const EXPERIMENTS = [
  'players',
  'intelligence',
  'passing',
  'dribbling',
  'fatigue',
  'pressing',
  'instructions',
  'score',
  'psychology',
  'memory',
  'history',
  'reproducibility',
] as const
export type Experiment = (typeof EXPERIMENTS)[number]
export const THINKING = [
  'vision',
  'scanning',
  'decisions',
  'decisionSpeed',
  'anticipation',
  'tacticalAwareness',
] as const
export const DRIBBLING = ['dribbling', 'ballControl', 'agility', 'balance', 'acceleration'] as const
export const PASSING = ['short', 'long', 'cross', 'oneTouch'] as const
export const COMMANDS = ['pass', 'short', 'switch', 'beat', 'safe', 'forward', 'shot'] as const
export const PREFERRED = {
  players: 'press',
  intelligence: 'press',
  passing: 'press',
  dribbling: 'wing',
  fatigue: 'press',
  pressing: 'press',
  instructions: 'wing',
  score: 'counter',
  psychology: 'wing',
  memory: 'wing',
  history: 'wing',
  reproducibility: 'press',
} as const satisfies Record<Experiment, Scenario>
export const EMPHASIS = {
  players: [
    'time',
    'seen',
    'candidates',
    'short',
    'long',
    'switch',
    'dribble',
    'safe',
    'loss',
    'success',
    'progress',
  ],
  intelligence: ['seen', 'missed', 'pressureError', 'time', 'expected', 'loss', 'space'],
  passing: [
    'angle',
    'power',
    'deviation',
    'quality',
    'delivered',
    'controlled',
    'intercepted',
    'inaccurate',
    'receiverError',
  ],
  dribbling: [
    'duelSuccess',
    'challenged',
    'multiple',
    'loss',
    'partial',
    'distance',
    'left',
    'straight',
    'right',
  ],
  fatigue: ['reaction', 'pace', 'acceleration', 'time', 'angle', 'controlled', 'duelSuccess'],
  pressing: ['contact', 'time', 'loss', 'safe', 'escape', 'kept', 'pressureError'],
  instructions: [
    'selected',
    'available',
    'followed',
    'ignored',
    'interrupted',
    'impossible',
    'success',
  ],
  score: ['risk', 'progress', 'kept', 'safe', 'shot'],
  psychology: ['confidence', 'risk', 'beat', 'loss', 'time'],
  memory: ['beat', 'confidence', 'dribble', 'duelSuccess', 'loss'],
  history: ['dribble', 'beat', 'time', 'shot', 'pass', 'success'],
  reproducibility: ['time', 'candidates', 'seen', 'success', 'loss'],
} as const satisfies Record<Experiment, readonly MetricId[]>
export interface ExperimentInput {
  kind: Experiment
  setup: Scenario
  count: BatchSize
  seed: number
  players: readonly PlayerSnapshot[]
  attribute?: (typeof THINKING)[number] | (typeof DRIBBLING)[number]
  pass?: (typeof PASSING)[number]
  metres?: number
  defendLane?: boolean
  defender?: PlayerSnapshot
  compareDefender?: boolean
  command?: Tag
  standingRule?: boolean
  target?: number
  accumulated?: boolean
}
export interface Variant {
  label: string
  level?: number
  source: Episode
  control: Control
  details?: boolean
  playback?: number
}

/** Фиксирует линию передачи в метрах. Меняется один основной навык, партнёр неподвижен. */
export const passingLane = (
  base: Episode,
  kind: (typeof PASSING)[number],
  metres: number,
  defendLane = false,
) => {
  const p = owner(base)
  const mate =
    base.players.find(q => q.team === p.team && q !== p) ?? participant(90, [p.team, 'ST', 0, 0])
  const cross = kind === 'cross'
  const distanceToTarget = cross ? Math.hypot(14, 25) : metres
  const start = cross
    ? { x: 81, y: 8 }
    : { x: Math.min(p.x, base.field.length - distanceToTarget - 3), y: p.y }
  const point = cross ? { x: 95, y: 33 } : move(start, 0, distanceToTarget)
  const angle = bearing(start, point)
  Object.assign(p, start, { speed: 0, gaze: angle, body: angle, heading: angle })
  Object.assign(mate, point, {
    speed: 0,
    heading: angle + 180,
    body: angle + 180,
    gaze: angle + 180,
  })
  base.players = [p, mate]
  if (defendLane) {
    const intercept = move(start, angle, distanceToTarget * 0.8)
    const point = bound(move(intercept, angle + 90, 2.5), base.field)
    base.players.push(participant(91, [1, 'CB', point.x, point.y, 1, angle - 90]))
  }
  base.rules = base.rules.filter(
    r => typeof r.scope !== 'number' || base.players.some(q => q.id === r.scope),
  )
  Object.assign(base.ball, start, { speed: kind === 'oneTouch' ? 10 : 0 })
  base.before = 0
  const control: Control = {
    mode: 'manual',
    tag: kind === 'oneTouch' ? 'oneTouch' : 'pass',
    standard: true,
    target: mate.id,
    point,
  }
  const attribute: AbilityId = cross
    ? 'crossing'
    : metres >= CONFIG.long
      ? 'longPassing'
      : 'shortPassing'
  return { control, attribute }
}

/** Подводит одинаковых защитников к мячу с разной дистанции, без изменения параметров восприятия. */
const placePress = (source: Episode, level: number) => {
  const p = owner(source)
  for (let i = 0; i < 3; i++) {
    const q =
      source.players.filter(q => q.team !== p.team && q.position !== 'GK')[i] ??
      participant(80 + i, [1, 'CB', 0, 0])
    if (!source.players.includes(q)) source.players.push(q)
    const active = i < level
    const angle = [20, 145, 275][i]
    const point = bound(move(p, angle, !active ? 18 : level === 4 ? 1.4 : 4), source.field)
    const heading = bearing(point, p)
    Object.assign(q, point, {
      speed: !active ? 0 : level === 4 ? 4 : 2,
      heading,
      gaze: heading,
      body: heading,
    })
  }
}

/** Собирает независимые варианты из снимков базы. Идентификаторы слотов и потоки seed сохраняются. */
export const variants = (input: ExperimentInput): Variant[] => {
  const { kind, setup, players, seed } = input
  if (!players.length || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw new RangeError('input')
  if (
    (kind === 'players' || kind === 'history') &&
    (players.length < 2 ||
      players.length > 4 ||
      new Set(players.map(p => p.id)).size !== players.length ||
      (kind === 'history' && players.some(p => p.playerId !== players[0].playerId)))
  )
    throw new RangeError('players')
  /** Создаёт вариант с собственным профилем и предысторией сценария. */
  const make = (label: string, level?: number, snapshot = players[0]): Variant => {
    const source = scenario(setup, seed)
    substitute(owner(source), snapshot, 'scenario', setup)
    return { label, level, source, control: { mode: 'auto' } }
  }
  if (kind === 'players' || kind === 'history')
    return players.map(s => make('player', undefined, s))
  if (kind === 'reproducibility')
    return [
      make('single'),
      make('batch'),
      { ...make('details'), details: true },
      { ...make('slow'), playback: 0.25 },
      { ...make('fast'), playback: 4 },
    ]
  if (kind === 'intelligence' || kind === 'passing' || kind === 'dribbling') {
    const compare = kind === 'dribbling' && input.compareDefender && input.defender
    const levels = compare
      ? [undefined, undefined]
      : kind === 'intelligence'
        ? [undefined, 90, 70, 50, 30]
        : [undefined, 30, 50, 70, 90]
    return levels.map((level, index) => {
      const variant = make(level === undefined ? 'original' : 'level', level)
      const e = variant.source
      const p = owner(e)
      let attributes: readonly AbilityId[] = kind === 'intelligence' ? THINKING : DRIBBLING
      if (input.attribute) attributes = [input.attribute]
      if (kind === 'passing') {
        const pass = input.pass ?? 'long'
        const lane = passingLane(
          e,
          pass,
          input.metres ?? (pass === 'short' ? 12 : 30),
          input.defendLane,
        )
        attributes = [lane.attribute]
        variant.control = lane.control
      }
      if (kind === 'dribbling') {
        const defender =
          e.players.find(q => q.team !== p.team && q.position !== 'GK') ??
          participant(90, [1, 'CB', 0, 0])
        if (!e.players.includes(defender)) e.players.push(defender)
        if (compare) variant.label = 'defender'
        if (input.defender && (!compare || index === 1)) substitute(defender, input.defender)
        if (setup !== 'double') {
          for (const q of e.players)
            if (q.team !== p.team && q !== defender)
              Object.assign(q, { x: 20 + q.id, y: 54, speed: 0 })
          if (distance(p, defender) > 5)
            Object.assign(defender, move(p, 20, 3), { speed: 1, heading: 200 })
        }
        variant.control = {
          mode: 'manual',
          tag: 'beat',
          point: setup === 'double' ? { x: 84, y: 31 } : undefined,
        }
      }
      if (level !== undefined)
        for (const id of attributes) setAttribute(p.profile, id, level, 'MANUAL')
      return variant
    })
  }
  if (kind === 'fatigue')
    return [100, 75, 50, 25, 10].map(level => {
      const v = make(input.accumulated ? 'accumulated' : 'energy', level)
      owner(v.source).state[input.accumulated ? 'accumulatedFatigue' : 'energy'] = level
      return v
    })
  if (kind === 'pressing')
    return ['none', 'one', 'two', 'three', 'critical'].map((label, index) => {
      const v = make(label)
      placePress(v.source, index)
      return v
    })
  if (kind === 'instructions') {
    const strengths = Object.keys(STRENGTH) as (keyof typeof STRENGTH)[]
    return [undefined, ...strengths].map(strength => {
      const v = make(strength ?? 'none')
      v.source.rules = []
      const tag = input.command ?? 'pass'
      if (input.standingRule && strength) {
        const target = v.source.players.find(p => p.id === input.target)?.position
        v.source.rules.push({ ...rule('experiment', tag), target, strength })
      }
      v.control = {
        mode: strength && !input.standingRule ? 'coach' : 'auto',
        strength: input.standingRule ? undefined : strength,
        tag,
        target: input.target,
      }
      return v
    })
  }
  if (kind === 'score')
    return [
      [15, 0, 0],
      [60, 0, 0],
      [80, 0, 1],
      [89, 0, 1],
      [89, 1, 0],
      [89, 2, 0],
    ].map(([minute, a, b]) => {
      const v = make('score')
      v.source.minute = minute
      v.source.score = [a, b]
      return v
    })
  if (kind === 'psychology')
    return players.flatMap(s =>
      ['normal', 'low', 'high', 'nervous', 'frustrated', 'motivated'].map(label => {
        const v = make(label, undefined, s)
        const state = owner(v.source).state
        state.confidence = label === 'low' ? 15 : label === 'high' ? 90 : 50
        if (label === 'nervous') state.nervousness = 90
        if (label === 'frustrated') state.frustration = 90
        if (label === 'motivated') state.motivation = 95
        return v
      }),
    )
  return ['none', 'once', 'thrice', 'five', 'wins', 'changed'].map((label, index) => {
    const v = make(label)
    const p = owner(v.source)
    const rival = v.source.players
      .filter(q => q.team !== p.team)
      .sort((a, b) => distance(a, p) - distance(b, p))[0]
    p.history = []
    p.state.confidence = 50
    const count = [0, 1, 3, 5, 5, 5][index]
    for (let i = count; i > 0; i--)
      remember(p, -i * 3, label === 'changed' ? 999 : rival.id, 'beat', label === 'wins')
    return v
  })
}

/** Проверяет выбор, последовательность событий и конечную кинематику, игнорируя затраты CPU. */
const difference = (a: Report, b: Report) => {
  if (a.initialDecision.chosen.id !== b.initialDecision.chosen.id) return 'DECISION_MADE'
  const events = a.state.events
  for (let i = 0; i < Math.max(events.length, b.state.events.length); i++)
    if (JSON.stringify(events[i]) !== JSON.stringify(b.state.events[i]))
      return events[i]?.type ?? b.state.events[i].type
  if (
    JSON.stringify(a.state) !== JSON.stringify(b.state) ||
    a.execution.result !== b.execution.result
  )
    return 'EPISODE_FINISHED'
}

export interface ExperimentResult {
  input: ExperimentInput
  versions: typeof VERSIONS
  results: (Variant & { summary: Summary })[]
  mismatch?: { seed: number; stage: string }
}
/** Сопоставляет конкретный элемент серии с отдельными запусками и чтением кадров того же seed. */
const verifyPlayback = async (
  result: ExperimentResult,
  plan: Variant[],
  signal?: AbortSignal,
  progress?: (done: number, total: number) => void,
) => {
  const { count } = result.input
  const [single, series, detailed, ...speeds] = plan
  const records = plan.map((): Trial[] => [])
  const summary = await batchAsync(
    series.source,
    count,
    series.control,
    signal,
    done => progress?.(done * plan.length, count * plan.length),
    {
      inspect: report => {
        const seed = report.state.seed
        const standalone = simulate({ ...single.source, seed }, single.control, false)
        const diagnostic = simulate({ ...detailed.source, seed }, detailed.control, true)
        records[0].push(collectTrial(standalone))
        records[2].push(collectTrial(diagnostic))
        for (const other of [report, diagnostic]) {
          const stage = difference(standalone, other)
          if (stage) result.mismatch ??= { seed, stage }
        }
        for (const [i, v] of speeds.entries()) {
          for (
            let time = standalone.frames[0].time;
            time < standalone.state.time;
            time += (v.playback ?? 1) / 60
          )
            replay(standalone, time)
          if (replay(standalone, standalone.state.time) !== standalone.frames.at(-1))
            result.mismatch ??= { seed, stage: 'playback' }
          const stage = difference(report, standalone)
          if (stage) result.mismatch ??= { seed, stage }
          records[i + 3].push(collectTrial(standalone))
        }
      },
    },
  )
  result.results = plan.map((v, i) => ({
    ...v,
    summary: v === series ? summary : summarize(records[i]),
  }))
  return result
}
/** Запускает серии по очереди. При отмене освобождает промежуточную выборку, не публикуя частичный отчёт. */
export const experiment = async (
  input: ExperimentInput,
  signal?: AbortSignal,
  progress?: (done: number, total: number) => void,
) => {
  const plan = variants(input)
  const result: ExperimentResult = { input, versions: VERSIONS, results: [] }
  if (input.kind === 'reproducibility') return verifyPlayback(result, plan, signal, progress)
  for (const v of plan) {
    const summary = await batchAsync(
      v.source,
      input.count,
      v.control,
      signal,
      done => progress?.(result.results.length * input.count + done, plan.length * input.count),
      { details: v.details },
    )
    result.results.push({ ...v, summary })
  }
  return result
}

/** Восстанавливает единственный выбранный эпизод и сверяет запись до показа готовых кадров. */
export const openTrial = (variant: Variant, record: Trial) => {
  if (record.status === 'unavailable') return
  const source = { ...variant.source, seed: record.seed }
  const report = simulate(source, variant.control)
  if (JSON.stringify(record) !== JSON.stringify(collectTrial(report))) throw new Error('mismatch')
  return { source, report, origin: xy(report.start) }
}
