import { getPositionGroup } from '@/football/domain/ratings/positions'
import { clamp, distance, goal, lane, space, zone } from '@/football/simulation/geometry'
import { CONFIG, STRENGTH } from '@/football/simulation/model'

import type { Candidate } from '@/football/simulation/actions'
import type { Condition, Episode, Participant, Scalar } from '@/football/simulation/model'
import type { Perception } from '@/football/simulation/perception'

/** Интерпретирует дерево без короткого замыкания для протокола всех условий. */
export const evaluateCondition = (
  condition: Condition,
  read: (leaf: Extract<Condition, { key: string }>) => Scalar,
  trace: { key: string; actual: Scalar; passed: boolean }[] = [],
): boolean => {
  if ('children' in condition) {
    const results = condition.children.map(child => evaluateCondition(child, read, trace))
    return condition.op === 'NOT'
      ? !results[0]
      : condition.op === 'AND'
        ? results.every(Boolean)
        : results.some(Boolean)
  }
  const { op, value, key } = condition
  const actual = read(condition)
  const passed =
    op === 'IN'
      ? Array.isArray(value) && value.includes(actual)
      : op === 'EQUALS'
        ? actual === value
        : op === 'NOT_EQUALS'
          ? actual !== value
          : typeof actual === 'number' &&
            typeof value === 'number' &&
            (op === 'GT'
              ? actual > value
              : op === 'GTE'
                ? actual >= value
                : op === 'LT'
                  ? actual < value
                  : actual <= value)
  trace.push({ key, actual, passed })
  return passed
}

/** Разделяет область, событие, игровой контекст и две независимые ветви запасного решения. */
export const instructions = (
  e: Episode,
  p: Participant,
  view: Perception,
  options: Candidate[],
  triggeredRules: string[] = [],
) => {
  const dir = e.direction[p.team]
  const rivals = view.contacts.filter(q => q.team !== p.team)
  const allies = view.contacts.filter(q => q.team === p.team)
  const possible = options.filter(o => !o.reason)
  const { abilities: a, personality: m } = p.profile
  const compliance = clamp(
    (m.tacticalDiscipline +
      a.tacticalAwareness +
      p.state.roleFamiliarity +
      p.state.tacticalFamiliarity +
      p.state.managerTrust +
      100 -
      (a.creativity * p.state.confidence) / 100) /
      550,
  )
  /** Читает листья только из наблюдений, текущего игрового контекста и уже отфильтрованных действий. */
  const read = ({ key, position }: Extract<Condition, { key: string }>): Scalar => {
    const mates = position ? allies.filter(q => q.position === position) : allies
    const mate = mates[0]
    const values = {
      PLAYER_ZONE: zone(p, e.field, dir).third,
      BALL_ZONE: zone(e.ball, e.field, dir).third,
      MATCH_MINUTE: e.minute,
      SCORE_DIFFERENCE: e.score[p.team] - e.score[1 - p.team],
      PRESSURE_LEVEL: view.stress.level,
      PRESSING_OPPONENTS: view.stress.count,
      FREE_SPACE: position && !mate ? 0 : space(position && mate ? mate : p, rivals),
      TEAMMATE_POSITION: !mate
        ? 'unknown'
        : zone(mate, e.field, dir).advanced
          ? 'advanced'
          : 'deep',
      TEAMMATE_AVAILABLE: mates.some(q => possible.some(o => o.target === q.id)),
      PASSING_LANE_OPEN: mates.some(q => lane(p, q, rivals).risk < 0.4),
      DISTANCE_TO_GOAL: distance(p, goal(e.field, dir)),
      PLAYER_ENERGY: p.state.energy,
      POSSESSION_TIME: p.possession,
    }
    return values[key]
  }
  const log = e.rules
    .map(rule => {
      const trace: { key: string; actual: Scalar; passed: boolean }[] = []
      const specificity =
        rule.scope === p.id
          ? 4
          : rule.scope === p.position
            ? 3
            : rule.scope === getPositionGroup(p.position)
              ? 2
              : rule.scope === 'team'
                ? 1
                : 0
      const applicable =
        rule.active &&
        !!specificity &&
        rule.team === p.team &&
        (!rule.phase || rule.phase === e.phase)
      const triggered =
        applicable &&
        (rule.trigger === 'decision' || p.touches === 0 || triggeredRules.includes(rule.id))
      const context = triggered && (!rule.context || evaluateCondition(rule.context, read, trace))
      const matches = context && (!rule.condition || evaluateCondition(rule.condition, read, trace))
      const preferred = matches
        ? possible.filter(
            o =>
              o.tags.includes(rule.prefer) &&
              (!rule.target || allies.some(q => q.id === o.target && q.position === rule.target)),
          )
        : []
      const branch = !matches ? 'otherwise' : preferred.length ? 'prefer' : 'fallback'
      const tag =
        branch === 'prefer'
          ? rule.prefer
          : branch === 'otherwise'
            ? rule.otherwise
            : (rule.fallback ?? rule.alternative)
      const active = context && !!tag
      let ids = preferred.map(o => o.id)
      if (active && tag && branch !== 'prefer') {
        const reserves = possible.filter(o => o.tags.includes(tag))
        const nearest = reserves.filter(o => o.action === 'pass').sort((a, b) => a.d - b.d)[0]
        ids = reserves
          .filter(o => o.action !== 'pass' || o.target === nearest?.target)
          .map(o => o.id)
      }
      const rank =
        rule.priority * 100 +
        specificity * 10 +
        Number(!!rule.condition) * 4 +
        (STRENGTH[rule.strength] * compliance) / 10
      return {
        rule,
        trace,
        applicable,
        triggered,
        context,
        matches,
        branch,
        tag,
        active,
        ids,
        rank,
      }
    })
    .sort((a, b) => b.rank - a.rank)
  const winner = log.find(row => row.active && row.ids.length)
  return { log, winner, compliance, cap: CONFIG.instructionCap }
}
