import { isPlayerAttributeProfile, isPlayerCurrentState } from '@/football/domain/attributes'
import { isPlayingPosition } from '@/football/domain/ratings/positions'
import { inside } from '@/football/simulation/geometry'
import {
  ACTIONS,
  CONDITIONS,
  OPERATORS,
  PHASES,
  STRENGTH,
  TAGS,
  VERSION,
} from '@/football/simulation/model'
import { DEMO } from '@/football/simulation/scenarios'

import type {
  Condition,
  Episode,
  Field,
  Participant,
  Point,
  Rule,
} from '@/football/simulation/model'

/** Отсекает массивы и пустые объекты до обращения к полям. */
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)
/** Ограничивает конечное число указанным интервалом. */
const numeric = (v: unknown, min = -3600, max = 3600): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
/** Проверяет целочисленный идентификатор слота. */
const slot = (v: unknown): v is number => numeric(v, 1, 9999) && Number.isInteger(v)
/** Проверяет наличие значения в закрытом справочнике. */
const member = (list: readonly unknown[], value: unknown) => list.includes(value)
/** Проверяет метрические координаты. */
const point = (v: unknown, f: Field): v is Point =>
  record(v) && numeric(v.x, 0, f.length) && numeric(v.y, 0, f.width)
/** Ограничивает глубину и арность дерева до интерпретации. */
export const validCondition = (v: unknown, depth = 0): v is Condition => {
  if (!record(v) || depth > 7) return false
  if (member(['NOT', 'AND', 'OR'], v.op))
    return (
      Array.isArray(v.children) &&
      v.children.length > 0 &&
      v.children.length <= (v.op === 'NOT' ? 1 : 16) &&
      v.children.every((child: unknown) => validCondition(child, depth + 1))
    )
  if (
    !member(CONDITIONS, v.key) ||
    !member(OPERATORS, v.op) ||
    (v.position !== undefined && !isPlayingPosition(v.position))
  )
    return false
  const values: unknown[] = v.op === 'IN' && Array.isArray(v.value) ? v.value : [v.value]
  if (v.op === 'IN' && !Array.isArray(v.value)) return false
  const logical = member(['TEAMMATE_AVAILABLE', 'PASSING_LANE_OPEN'], v.key)
  const zone = member(['PLAYER_ZONE', 'BALL_ZONE', 'TEAMMATE_POSITION'], v.key)
  if ((logical || zone) && !member(['EQUALS', 'NOT_EQUALS', 'IN'], v.op)) return false
  return (
    values.length > 0 &&
    values.length <= 32 &&
    values.every(value =>
      logical
        ? typeof value === 'boolean'
        : zone
          ? member(['own', 'middle', 'final', 'advanced', 'deep'], value)
          : numeric(value),
    )
  )
}
/** Проверяет разрешённые ссылки и параметры правила. */
export const validRule = (v: unknown): v is Rule =>
  record(v) &&
  typeof v.id === 'string' &&
  /^[a-zA-Z0-9_-]{1,48}$/.test(v.id) &&
  member([0, 1], v.team) &&
  (slot(v.scope) || isPlayingPosition(v.scope) || member(['team', 'DF', 'MF', 'FW'], v.scope)) &&
  (v.phase === undefined || member(PHASES, v.phase)) &&
  member(['receive', 'decision'], v.trigger) &&
  (v.condition === undefined || validCondition(v.condition)) &&
  member(TAGS, v.prefer) &&
  (v.context === undefined || validCondition(v.context)) &&
  [v.otherwise, v.fallback].every(tag => tag === undefined || member(TAGS, tag)) &&
  (v.target === undefined || isPlayingPosition(v.target)) &&
  (v.alternative === undefined || member(TAGS, v.alternative)) &&
  numeric(v.priority, 0, 100) &&
  member(Object.keys(STRENGTH), v.strength) &&
  typeof v.active === 'boolean'
/** Принимает только начальные снимки. Наблюдения создаются заново в цикле. */
const validPlayer = (v: unknown, f: Field): v is Participant =>
  record(v) &&
  slot(v.id) &&
  member([0, 1], v.team) &&
  isPlayingPosition(v.position) &&
  (v.snapshot === undefined ||
    (typeof v.snapshot === 'string' && /^ps-[\w-]+$/.test(v.snapshot))) &&
  member([undefined, 'LEFT', 'RIGHT', 'BOTH'], v.foot) &&
  isPlayerAttributeProfile(v.profile) &&
  isPlayerCurrentState(v.state) &&
  numeric(v.speed, 0, 10) &&
  numeric(v.heading) &&
  numeric(v.body) &&
  numeric(v.gaze) &&
  numeric(v.lastScan, -100, 0) &&
  numeric(v.possession, 0, 100) &&
  numeric(v.touches, 0, 100) &&
  numeric(v.reaction, 0, 5) &&
  numeric(v.pressure, 0, 1) &&
  Array.isArray(v.memory) &&
  !v.memory.length &&
  Array.isArray(v.history) &&
  v.history.length <= 12 &&
  v.history.every(
    (h: unknown) =>
      record(h) &&
      numeric(h.time, -35, 0) &&
      slot(h.other) &&
      member(ACTIONS, h.action) &&
      typeof h.success === 'boolean' &&
      numeric(h.change, -100, 100),
  ) &&
  point(v, f)
/** Валидирует снимок до замены текущей расстановки. */
export const validScenario = (v: unknown): v is Episode => {
  if (
    !record(v) ||
    v.version !== VERSION ||
    !record(v.field) ||
    !numeric(v.field.length, 80, 130) ||
    !numeric(v.field.width, 45, 90) ||
    !record(v.ball) ||
    !Array.isArray(v.players)
  )
    return false
  const field = { length: v.field.length, width: v.field.width }
  const players: unknown[] = v.players
  if (
    !players.length ||
    players.length > 22 ||
    !players.every((p): p is Participant => validPlayer(p, field))
  )
    return false
  const ids = new Set(players.map(p => p.id))
  const ball = v.ball
  if (ball.phase !== undefined && ball.phase !== 'controlled') return false
  if (ball.team !== undefined && players.find(p => p.id === ball.owner)?.team !== ball.team)
    return false
  return (
    ids.size === players.length &&
    slot(v.ball.owner) &&
    ids.has(v.ball.owner) &&
    numeric(v.ball.speed, 0, 45) &&
    numeric(v.ball.height, 0, 5) &&
    point(v.ball, field) &&
    inside(v.ball, field) &&
    typeof v.id === 'string' &&
    v.id.length <= 64 &&
    numeric(v.seed, 0, 4294967295) &&
    Number.isInteger(v.seed) &&
    v.time === 0 &&
    v.cycle === 0 &&
    Array.isArray(v.events) &&
    !v.events.length &&
    numeric(v.minute, 0, 130) &&
    numeric(v.importance, 0, 100) &&
    numeric(v.risk, 0, 100) &&
    member(PHASES, v.phase) &&
    numeric(v.before, 0, 5) &&
    numeric(v.pressing, 0.25, 2) &&
    numeric(v.sight, 0.4, 1.5) &&
    Array.isArray(v.score) &&
    v.score.length === 2 &&
    v.score.every((n: unknown) => numeric(n, 0, 99) && Number.isInteger(n)) &&
    Array.isArray(v.direction) &&
    v.direction.length === 2 &&
    member([-1, 1], v.direction[0]) &&
    v.direction[1] === -v.direction[0] &&
    Array.isArray(v.rules) &&
    v.rules.length <= 16 &&
    v.rules.every(
      (r: unknown) => validRule(r) && (typeof r.scope !== 'number' || ids.has(r.scope)),
    ) &&
    new Set(v.rules.map((r: Rule) => r.id)).size === v.rules.length
  )
}
/** Переносит прежнюю альтернативу, разделяя условия только у исходного демонстрационного правила. */
const upgradeRule = (item: Record<string, unknown>) => {
  if (item.alternative === undefined) return
  item.fallback = item.alternative
  delete item.alternative
  if (
    item.id !== DEMO.id ||
    item.prefer !== DEMO.prefer ||
    item.target !== DEMO.target ||
    !DEMO.context ||
    !('children' in DEMO.context) ||
    !DEMO.condition ||
    !('children' in DEMO.condition)
  )
    return
  const previous = { op: 'AND', children: [...DEMO.context.children, ...DEMO.condition.children] }
  if (JSON.stringify(previous) !== JSON.stringify(item.condition)) return
  item.context = structuredClone(DEMO.context)
  item.condition = structuredClone(DEMO.condition)
  item.otherwise = item.fallback
}
/** Загружает только версионированное начальное состояние без исполняемого кода. */
export const parseScenario = (json: string) => {
  if (json.length > 1000000) throw new RangeError('size')
  const value: unknown = JSON.parse(json)
  if (record(value) && value.version === '5.1.2.1') {
    value.version = VERSION
    if (Array.isArray(value.rules))
      for (const item of value.rules) {
        if (record(item)) upgradeRule(item)
      }
  }
  if (!validScenario(value)) throw new TypeError('scenario')
  return value
}
