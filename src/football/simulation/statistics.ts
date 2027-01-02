import { matchesControl } from '@/football/simulation/decision'
import { distance, turn, xy } from '@/football/simulation/geometry'
import { acceleration, pace } from '@/football/simulation/movement'

import type { Report } from '@/football/simulation/engine'
import type { Action, Tag } from '@/football/simulation/model'

/** Сводит события к стойкой к смене частоты показа контрольной сумме для проверки повторов. */
const eventStamp = (report: Report) => {
  const text = JSON.stringify(report.state.events)
  let code = 0x811c9dc5
  for (let i = 0; i < text.length; i++) code = Math.imul(code ^ text.charCodeAt(i), 16777619)
  return code >>> 0
}

/** Сохраняет исход, контрольные показатели и цель без профилей, кадров и списков кандидатов. */
export const collectTrial = (report: Report) => {
  const { state, start, control, view, decision, decided, physical, execution: x } = report
  const actor = state.players.find(p => p.id === start.id)!
  const c = decision.chosen
  const allies = view.contacts.filter(q => q.team === start.team).length
  const events = state.events.filter(e => e.cycle === state.cycle)
  const lost = events.some(e => e.type === 'TEAM_POSSESSION_LOST' && e.team === start.team)
  const delivered =
    c.action === 'pass' && events.some(e => e.type === 'BALL_RECEIVED' && e.actor === c.target)
  /** Проверяет фактическую доступность команды в последнем наблюдении перед исполнением. */
  const requested = (option: typeof c) => matchesControl(option, control)
  const advice = control.mode !== 'manual' && !!control.tag
  const eligible = advice && decision.options.some(requested)
  const recommended = decided && advice && requested(c)
  const closed = x.status !== 'interrupted' && x.status !== 'timeout' && x.released
  return {
    seed: state.seed,
    status: x.status,
    result: x.result,
    candidate: c.id,
    action: c.action,
    tags: c.tags,
    profile: c.profile,
    target: c.target,
    point: xy(c.point),
    stamp: eventStamp(report),
    owner: state.ball.owner,
    team: state.ball.team,
    started: x.released,
    finished: closed,
    lost,
    kept: state.ball.owner !== null && state.ball.team === start.team,
    delivered,
    decided,
    advice,
    eligible,
    recommended,
    followed: recommended && closed,
    time: view.time,
    seen: allies,
    missed: state.players.filter(p => p.team === start.team).length - 1 - allies,
    candidates: report.initialDecision.options.length,
    risk: c.risk,
    quality: c.quality,
    expected: c.success,
    pressureError: Math.abs(physical.physical - view.stress.physical),
    contact: physical.challenge,
    reaction: start.reaction,
    pace: pace(start),
    acceleration: acceleration(start),
    confidence: start.state.confidence,
    progress: (state.ball.x - start.x) * state.direction[start.team],
    metres: distance(start, actor),
    direction: turn(state.direction[start.team] > 0 ? 0 : 180, c.angle),
    angle: Math.abs(x.error),
    power: Math.abs(x.powerError),
    deviation: x.closestDistance,
    duels: x.duels.length,
    won: x.duels.filter(d => d.result === 'complete').length,
    defenders: new Set(x.duels.map(d => d.defender)).size,
    reevaluations: x.reevaluations,
  }
}
export type Played = ReturnType<typeof collectTrial>
export type Trial = Played | { seed: number; status: 'unavailable'; reason: string }
export type Metric = { value: number; n: number; rate: boolean; better: -1 | 0 | 1 }

/** В отсутствие наблюдений число 0 не интерпретируется как оценка, интерфейс читает n. */
const ratio = (total: number, n: number) => (n ? total / n : 0)

/** Сопоставляет только однородные выборки. Знаменатель каждой доли возвращается явно. */
const metrics = (rows: Played[]) => {
  /** Измеряет долю признака в явно выбранной подгруппе. */
  const rate = (
    test: (r: Played) => boolean,
    better: Metric['better'] = 0,
    sample = rows,
  ): Metric => ({
    value: ratio(sample.filter(test).length, sample.length),
    n: sample.length,
    rate: true,
    better,
  })
  /** Суммирует значения до округления с сохранением числа наблюдений. */
  const mean = (key: keyof Played, better: Metric['better'] = 0, sample = rows): Metric => ({
    value: ratio(
      sample.reduce((s, r) => s + Number(r[key]), 0),
      sample.length,
    ),
    n: sample.length,
    rate: false,
    better,
  })
  const choices = rows.filter(r => r.decided)
  /** Теги маршрутов можно сравнивать отдельно, их сумма не является распределением. */
  const tagged = (tag: Tag) => rate(r => r.tags.includes(tag), 0, choices)
  const passes = rows.filter(r => r.action === 'pass' && r.started)
  const advice = choices.filter(r => r.advice)
  const eligible = advice.filter(r => r.eligible)
  const attempts = rows.filter(r => r.started)
  const duels = rows.reduce((s, r) => s + r.duels, 0)
  const dribbles = attempts.filter(r => r.action === 'beat' || r.action === 'dribble')
  const times = choices.map(r => r.time).sort((a, b) => a - b)
  const middle = Math.floor(times.length / 2)
  const median = times.length ? (times[middle] + times[Math.floor((times.length - 1) / 2)]) / 2 : 0
  return {
    success: rate(r => r.status === 'complete', 1, attempts),
    kept: rate(r => r.kept, 1),
    loss: rate(r => r.lost, -1),
    earlyLoss: rate(r => r.lost && !r.started, -1),
    lateLoss: rate(r => r.lost && r.started, -1),
    progress: mean('progress'),
    time: mean('time', -1, choices),
    median: { ...mean('time', -1, choices), value: median },
    seen: mean('seen', 1),
    missed: mean('missed', -1),
    candidates: mean('candidates'),
    expected: mean('expected', 0, choices),
    quality: mean('quality', 1, choices),
    pressureError: mean('pressureError', -1),
    risk: mean('risk', 0, choices),
    contact: mean('contact'),
    reaction: mean('reaction', -1),
    pace: mean('pace', 1),
    acceleration: mean('acceleration', 1),
    confidence: mean('confidence'),
    pass: tagged('pass'),
    short: tagged('short'),
    long: tagged('long'),
    cross: tagged('cross'),
    oneTouch: tagged('oneTouch'),
    switch: tagged('switch'),
    space: tagged('space'),
    safe: tagged('safe'),
    shot: tagged('shot'),
    dribble: tagged('dribble'),
    beat: tagged('beat'),
    escape: rate(r => r.action === 'escape' && r.status === 'complete', 1),
    angle: mean('angle', -1, passes),
    power: mean('power', -1, passes),
    deviation: mean('deviation', -1, passes),
    delivered: rate(r => r.delivered, 1, passes),
    controlled: rate(r => r.delivered && r.status === 'complete', 1, passes),
    receiverError: rate(r => r.delivered && r.status !== 'complete', -1, passes),
    intercepted: rate(r => r.result === 'intercept', -1, passes),
    inaccurate: rate(
      r => !r.delivered && r.result !== 'intercept' && r.status !== 'timeout',
      -1,
      passes,
    ),
    challenged: rate(r => r.duels > 0),
    multiple: rate(r => r.defenders > 1),
    duelSuccess: {
      value: ratio(
        rows.reduce((s, r) => s + r.won, 0),
        duels,
      ),
      n: duels,
      rate: true,
      better: 1,
    } satisfies Metric,
    distance: mean('metres', 0, dribbles),
    partial: rate(r => r.status === 'partial', 0, dribbles),
    left: rate(r => r.direction < -15, 0, dribbles),
    right: rate(r => r.direction > 15, 0, dribbles),
    straight: rate(r => Math.abs(r.direction) <= 15, 0, dribbles),
    selected: rate(r => r.recommended, 0, advice),
    available: rate(r => r.eligible, 0, advice),
    impossible: rate(r => !r.eligible, 0, advice),
    followed: rate(r => r.followed, 0, eligible),
    ignored: rate(r => !r.recommended, 0, eligible),
    interrupted: rate(r => r.recommended && !r.finished, 0, eligible),
    revised: rate(r => r.reevaluations > 0),
  }
}
export type MetricId = keyof ReturnType<typeof metrics>

/** Раскладывает итоговые действия на непересекающиеся группы и исходы, включая отказы до старта. */
export const summarize = (records: Trial[]) => {
  const rows = records.filter((r): r is Played => r.status !== 'unavailable')
  const reasons: Record<string, number> = {}
  for (const r of records)
    if (r.status === 'unavailable') reasons[r.reason] = (reasons[r.reason] ?? 0) + 1
  const choices = rows.filter(r => r.decided)
  const actions = Array.from(new Set<Action>(choices.map(r => r.action)), action => {
    const group = choices.filter(r => r.action === action)
    const started = group.filter(r => r.started).length
    /** Считает исходы внутри одного действия. */
    const amount = (status: Played['status']) => group.filter(r => r.status === status).length
    return {
      action,
      chosen: group.length,
      frequency: ratio(group.length, choices.length),
      started,
      finished: group.filter(r => r.finished).length,
      complete: amount('complete'),
      partial: amount('partial'),
      retained: amount('retained'),
      failed: amount('failed'),
      interrupted: amount('interrupted'),
      timeout: amount('timeout'),
      success: ratio(amount('complete'), started),
    }
  }).sort((a, b) => b.chosen - a.chosen)
  const values = metrics(rows)
  return {
    count: records.length,
    executed: rows.length,
    decided: choices.length,
    undecided: rows.length - choices.length,
    unavailable: records.length - rows.length,
    successful: rows.filter(r => r.status === 'complete').length,
    interrupted: rows.filter(r => r.status === 'interrupted').length,
    success: values.success.value,
    time: values.time.value,
    counts: Object.fromEntries(actions.map(a => [a.action, a.chosen])),
    records,
    actions,
    reasons,
    metrics: values,
  }
}
export type Summary = ReturnType<typeof summarize>
