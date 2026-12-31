import { decide, forecast } from '@/football/simulation/decision'
import { frame, recorder } from '@/football/simulation/events'
import { execute } from '@/football/simulation/execution'
import { bearing, bound, clamp, move, turn } from '@/football/simulation/geometry'
import { CONFIG, owner } from '@/football/simulation/model'
import { perceive } from '@/football/simulation/perception'
import { pressure } from '@/football/simulation/pressure'

import type { Control, Episode } from '@/football/simulation/model'

/** Проверяет границы серии до начала следующего решения. */
export const canContinue = (e: Episode) =>
  e.ball.owner !== null && e.cycle < CONFIG.maxActions && e.time + CONFIG.step <= CONFIG.maxTime

/** Выполняет один цикл на собственной копии. Диагностика фактов строится после выбора. */
export const simulate = (source: Episode, control: Control = { mode: 'auto' }, details = true) => {
  if (!canContinue(source)) throw new RangeError('finished')
  const e = structuredClone(source)
  const p = owner(e)
  p.action = undefined
  e.cycle++
  const emit = recorder(e, p)
  let plan: string | undefined
  if (e.before > 0 && p.touches === 0) {
    const pre = structuredClone(e)
    pre.time -= e.before
    const observer = owner(pre)
    for (const q of pre.players) {
      if (q !== observer) Object.assign(q, bound(move(q, q.heading, -e.before * q.speed), e.field))
    }
    const early = perceive(pre, observer, e.before)
    if (early.scanned) {
      p.memory = observer.memory
      p.lastScan = pre.time
      const preliminary = decide(pre, observer, early, { mode: 'auto' }).chosen
      plan = preliminary.id
      const delta = turn(p.gaze, bearing(p, preliminary.point))
      p.gaze += clamp(delta, -60, 60)
      p.body += clamp(delta, -25, 25)
      emit('PLAYER_SCANNED', p.id, e.before)
    }
  }
  e.before = 0
  if (!p.touches) emit('BALL_RECEIVED', p.id)
  const view = perceive(e, p)
  const frames = [frame(e)]
  if (view.scanned) emit('PLAYER_SCANNED')
  emit('PERCEPTION_UPDATED', undefined, view.contacts.length)
  emit('PRESSURE_CHANGED', undefined, view.stress.felt)
  const decision = decide(e, p, view, control, plan)
  const { chosen, options, rules } = decision
  emit('ACTIONS_GENERATED', undefined, options.length)
  for (const row of rules.log) if (row.active) emit('INSTRUCTION_TRIGGERED', undefined, row.rule.id)
  p.action = chosen.action
  emit('DECISION_MADE', chosen.target, chosen.id)
  const actual = details ? options.map(c => forecast(e, p, c, e.players.filter(q => q !== p), view.time)) : []
  const missed = details ? e.players.filter(q => q.team === p.team && q !== p &&
    !view.contacts.some(o => o.id === q.id)).map(q => q.id) : []
  const physical = pressure(e, p, e.players)
  const start = structuredClone(p)
  const execution = execute(e, p, chosen, view.time, frames)
  e.minute += (e.time - source.time) / 60
  return { start, view, plan, decision, actual, missed, physical, execution, frames, state: e, control: structuredClone(control) }
}
export type Report = ReturnType<typeof simulate>

/** Воспроизводит серию до смены на свободный мяч или достижения лимита. */
export const sequence = (source: Episode, count: number, control: Control = { mode: 'auto' }, details = true) => {
  const reports: Report[] = []
  let e = source
  while (reports.length < count && canContinue(e)) {
    const report = simulate(e, control, details)
    reports.push(report)
    e = report.state
  }
  return reports
}
/** Читает кадр по времени без повторного обращения к генератору. */
export const replay = (report: Report, seconds: number) =>
  report.frames[clamp(Math.round(seconds / CONFIG.step), 0, report.frames.length - 1)]

/** Агрегирует фиксированную серию без удержания тяжёлой диагностики. */
export const batch = (source: Episode, count: 10 | 50 | 100) => {
  const counts = new Map<string, number>()
  let success = 0
  let time = 0
  for (let i = 0; i < count; i++) {
    const r = simulate({ ...source, seed: (source.seed + i) >>> 0 }, { mode: 'auto' }, false)
    const c = r.decision.chosen
    const key = c.tags.includes('switch') ? 'switch' : c.action
    counts.set(key, (counts.get(key) ?? 0) + 1)
    success += Number(r.execution.success)
    time += r.view.time
  }
  return { count, success: success / count, time: time / count, counts: Object.fromEntries(counts) }
}
