import { canReachBall } from '@/football/simulation/actions'
import { decide, forecast } from '@/football/simulation/decision'
import { frame, initialControl, recorder } from '@/football/simulation/events'
import { execute } from '@/football/simulation/execution'
import { bearing, bound, clamp, move, turn } from '@/football/simulation/geometry'
import { CONFIG, owner, VERSIONS } from '@/football/simulation/model'
import { perceive } from '@/football/simulation/perception'
import { pressure } from '@/football/simulation/pressure'
import { collectTrial, summarize } from '@/football/simulation/statistics'

import type { Frame } from '@/football/simulation/events'
import type { Control, Episode } from '@/football/simulation/model'
import type { Trial } from '@/football/simulation/statistics'

/** Проверяет границы серии до начала следующего решения. */
export const canContinue = (e: Episode) =>
  e.ball.owner !== null && e.cycle < CONFIG.maxActions && e.time + CONFIG.step <= CONFIG.maxTime

/** Выполняет один цикл на собственной копии. Диагностика фактов строится после выбора. */
export const simulate = (
  source: Episode,
  control: Control = { mode: 'auto' },
  details = true,
  capture = true,
) => {
  if (!canContinue(source)) throw new RangeError('finished')
  const e = structuredClone(source)
  const p = owner(e)
  if (!canReachBall(e, p)) throw new RangeError('noBall')
  p.action = undefined
  e.cycle++
  const emit = recorder(e, p)
  let plan: string | undefined
  const frames: Frame[] = []
  if (e.before > 0 && p.touches === 0) {
    const pre = { ...e, players: e.players.map(q => ({ ...q })) }
    pre.time -= e.before
    emit('PERCEPTION_STARTED', undefined, undefined, undefined, pre.time)
    const observer = owner(pre)
    for (const q of pre.players) {
      if (q !== observer) Object.assign(q, bound(move(q, q.heading, -e.before * q.speed), e.field))
    }
    if (capture) frames.push(frame(pre))
    const early = perceive(pre, observer, e.before)
    if (early.scanned) {
      p.memory = observer.memory
      p.lastScan = pre.time
      const preliminary = decide(pre, observer, early, { mode: 'auto' }).chosen
      plan = preliminary.id
      const delta = turn(p.gaze, bearing(p, preliminary.point))
      p.gaze += clamp(delta, -60, 60)
      p.body += clamp(delta, -25, 25)
      emit('PLAYER_SCANNED', undefined, e.before, undefined, pre.time)
    }
  }
  e.before = 0
  if (!p.touches) emit('BALL_RECEIVED')
  if (e.cycle === 1) initialControl(e, p)
  emit('PERCEPTION_STARTED')
  const view = perceive(e, p)
  view.time = Math.ceil(view.time / CONFIG.step) * CONFIG.step
  if (capture) frames.push(frame(e))
  if (view.scanned) emit('PLAYER_SCANNED')
  emit('PERCEPTION_UPDATED', undefined, view.contacts.length)
  emit('PRESSURE_CHANGED', undefined, view.stress.felt)
  emit('DECISION_STARTED')
  const initialDecision = decide(e, p, view, control, plan)
  const { options, rules } = initialDecision
  emit('ACTIONS_GENERATED', undefined, options.length)
  for (const row of rules.log) if (row.active) emit('INSTRUCTION_TRIGGERED', undefined, row.rule.id)
  const others = e.players.filter(q => q !== p)
  const initialActual = details ? options.map(c => forecast(e, p, c, others, view.time)) : []
  const missed = details
    ? e.players
        .filter(q => q.team === p.team && q !== p && !view.contacts.some(o => o.id === q.id))
        .map(q => q.id)
    : []
  const physical = pressure(e, p, e.players)
  const start = { ...p, state: { ...p.state } }
  const { decided, decision, decisionView, finalActual, ...execution } = execute(
    e,
    p,
    initialDecision,
    view,
    control,
    capture ? frames : undefined,
    details,
  )
  const actual = finalActual ?? initialActual
  e.minute += (e.time - source.time) / 60
  return {
    versions: VERSIONS,
    start,
    view,
    plan,
    initialDecision,
    decided,
    decision,
    decisionView,
    actual,
    missed,
    physical,
    execution,
    frames,
    state: e,
    control: structuredClone(control),
  }
}
export type Report = ReturnType<typeof simulate>

/** Воспроизводит серию до смены на свободный мяч или достижения лимита. */
export const sequence = (
  source: Episode,
  count: number,
  control: Control = { mode: 'auto' },
  details = true,
) => {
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
export const replay = (report: Report, seconds: number) => {
  const { frames } = report
  const skip = frames[0]?.time < 0 ? 1 : 0
  if (!frames.length) throw new RangeError('noFrames')
  const index = seconds < 0 ? 0 : skip + Math.round((seconds - frames[skip].time) / CONFIG.step)
  return frames[clamp(index, 0, frames.length - 1)]
}

export const BATCH_SIZES = [1, 10, 50, 100, 500] as const
export type BatchSize = (typeof BATCH_SIZES)[number]
export type BatchOptions = { details?: boolean; inspect?: (report: Report) => void }

/** Применяет один и тот же ввод каждому независимому старту без записи кадров. */
const trial = (source: Episode, index: number, control: Control, options: BatchOptions): Trial => {
  const seed = (source.seed + index) >>> 0
  let report: Report
  try {
    report = simulate({ ...source, seed }, control, options.details ?? false, false)
  } catch (error) {
    if (
      error instanceof RangeError &&
      (control.mode === 'manual' || error.message === 'noBall') &&
      [
        'noPressure',
        'noSpace',
        'noThreat',
        'noOpening',
        'unavailable',
        'boundary',
        'tooLate',
        'noBall',
        'range',
        'unreachable',
        'controlled',
        'noRival',
      ].includes(error.message)
    )
      return { seed, status: 'unavailable', reason: error.message }
    throw error
  }
  options.inspect?.(report)
  return collectTrial(report)
}

/** Считает серию для CLI, тестов и сравнений по тем же правилам, что одиночное решение. */
export const batch = (
  source: Episode,
  count: BatchSize,
  control: Control = { mode: 'auto' },
  options: BatchOptions = {},
) => summarize(Array.from({ length: count }, (_, i) => trial(source, i, control, options)))

/** Даёт циклу событий время на перерисовку и отмену между независимыми повторами. */
export const batchAsync = async (
  source: Episode,
  count: BatchSize,
  control: Control = { mode: 'auto' },
  signal?: AbortSignal,
  onProgress?: (done: number) => void,
  options: BatchOptions = {},
) => {
  const records: Trial[] = []
  for (let i = 0; i < count; i++) {
    if (i % 5 === 0) {
      onProgress?.(i)
      await new Promise(resolve => setTimeout(resolve, 0))
    }
    signal?.throwIfAborted()
    records.push(trial(source, i, control, options))
  }
  onProgress?.(count)
  return summarize(records)
}
