import { decide, forecast } from '@/football/simulation/decision'
import { recorder } from '@/football/simulation/events'
import { clamp, distance, turn } from '@/football/simulation/geometry'
import { CONFIG, stream } from '@/football/simulation/model'
import { perceive } from '@/football/simulation/perception'
import { PHYSICS } from '@/football/simulation/physics'

import type { Decision } from '@/football/simulation/decision'
import type { Control, Episode, Participant } from '@/football/simulation/model'
import type { Perception } from '@/football/simulation/perception'

/** Проверяет изменившийся риск только по новому наблюдению владельца до точки необратимости. */
export const review = (
  e: Episode,
  p: Participant,
  initial: Decision,
  view: Perception,
  control: Control,
  stage: number,
) => {
  const c = initial.chosen
  if (
    stage >= PHYSICS.commitment ||
    c.tags.includes('oneTouch') ||
    c.action === 'receive' ||
    c.action === 'touch'
  )
    return
  const a = p.profile.abilities
  const readiness = (a.reactions + a.decisionSpeed + a.scanning + a.composure + a.balance) / 500
  const timely = clamp(readiness + 0.18 - stage * 0.28 - c.difficulty * 0.18)
  if (stream(e, 'review')() > timely) return
  const emit = recorder(e, p)
  emit('PERCEPTION_STARTED')
  const latest = perceive(e, p)
  if (latest.scanned) emit('PLAYER_SCANNED')
  emit('PERCEPTION_UPDATED', undefined, latest.contacts.length)
  emit('PRESSURE_CHANGED', undefined, latest.stress.felt)
  const before = view.contacts.find(q => q.id === c.target)
  const now = latest.contacts.find(q => q.id === c.target)
  const changed =
    before &&
    (!now ||
      distance(before, now) > 0.95 ||
      (now.speed > 1 && Math.abs(turn(before.heading, now.heading)) > 28))
  const projected = forecast(e, p, c, latest.contacts, 0)
  const threat =
    latest.stress.available < Math.min(0.65, view.stress.available - 0.1) ||
    latest.stress.felt - view.stress.felt > 0.15
  if (!changed && !threat && projected.risk - c.risk < 0.2 && c.room - projected.room < 2) return
  const cost =
    Math.ceil((PHYSICS.reviewCost + (1 - readiness) * 0.18 + c.difficulty * 0.08) / CONFIG.step) *
    CONFIG.step
  latest.time = cost
  const active = initial.rules.log.filter(r => r.triggered).map(r => r.rule.id)
  const request = control.mode === 'manual' ? { ...control, candidate: c.id } : control
  try {
    const decision = decide(e, p, latest, request, c.id, active)
    emit('ACTIONS_GENERATED', undefined, decision.options.length)
    for (const row of decision.rules.log)
      if (row.active) emit('INSTRUCTION_TRIGGERED', undefined, row.rule.id)
    return { latest, decision, cost }
  } catch (error) {
    if (!(error instanceof RangeError) || control.mode !== 'manual') throw error
    return { latest, cost, reason: error.message }
  }
}
