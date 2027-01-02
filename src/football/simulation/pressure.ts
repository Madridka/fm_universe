import {
  arrival,
  bearing,
  clamp,
  distance,
  inside,
  move,
  predict,
  space,
  turn,
} from '@/football/simulation/geometry'
import { CONFIG } from '@/football/simulation/model'
import { acceleration, pressDelay, pressPace, turnRate } from '@/football/simulation/movement'

import type { Episode, Observation, Participant, Point } from '@/football/simulation/model'

/** Ориентиры наблюдателя в СИ, верхняя граница прогноза в секундах. */
const PRESSURE = {
  horizon: 5,
  reaction: 0.32,
  acceleration: 5,
  speed: 7.2,
  rotation: 280,
  uncertainDelay: 0.14,
  turnFraction: 0.65,
  closingScale: 15,
  blindSide: 0.22,
} as const

/** Прогнозирует время до радиуса контакта с неподвижной целью, включая инерцию до реакции. */
export const timeToContact = (e: Episode, q: Participant | Observation, target: Point) => {
  const d = distance(q, target)
  if (d <= CONFIG.reach) return 0
  const estimate = 'certainty' in q
  const effort = Math.sqrt(e.pressing)
  const delay = estimate
    ? PRESSURE.reaction + (1 - q.certainty) * PRESSURE.uncertainDelay
    : pressDelay(q)
  const angle = (turn(q.heading, bearing(q, target)) * Math.PI) / 180
  const lateral = d * Math.sin(angle)
  if (q.speed > 0 && Math.cos(angle) > 0 && Math.abs(lateral) <= CONFIG.reach) {
    const crossing = (d * Math.cos(angle) - Math.sqrt(CONFIG.reach ** 2 - lateral ** 2)) / q.speed
    if (crossing <= delay) return crossing
  }
  const after = predict(q, delay, e.field)
  const heading = Math.abs(turn(q.heading, bearing(after, target)))
  const turning = (PRESSURE.turnFraction * heading) / (estimate ? PRESSURE.rotation : turnRate(q))
  const closing = q.speed * Math.cos((heading * Math.PI) / 180)
  const limit = estimate ? Math.max(q.speed, PRESSURE.speed * effort) : pressPace(q, e.pressing)
  const ramp = estimate ? PRESSURE.acceleration * effort : acceleration(q)
  return delay + turning + arrival(distance(after, target) - CONFIG.reach, closing, ramp, limit)
}

/** Наблюдения дают субъективное окно, фактические участники включают индивидуальную кинематику. */
export const pressure = (e: Episode, p: Participant, contacts: (Participant | Observation)[]) => {
  const opponents = contacts.filter(q => q.team !== p.team)
  const radius = CONFIG.pressRadius * e.pressing
  const target = e.ball.owner === p.id ? e.ball : p
  const pressing = opponents.filter(q => distance(target, q) <= radius)
  let challenge: number = PRESSURE.horizon
  let intensity = 0
  for (const q of pressing) {
    const d = distance(target, q)
    const closing = q.speed * Math.cos((turn(q.heading, bearing(q, target)) * Math.PI) / 180)
    const behind = Math.abs(turn(p.body, bearing(p, q))) / 180
    challenge = Math.min(challenge, timeToContact(e, q, target))
    intensity +=
      (1 - d / radius) * (0.72 + closing / PRESSURE.closingScale + behind * PRESSURE.blindSide)
  }
  const exits = Array.from({ length: 8 }, (_, i) => move(p, i * 45, 3)).filter(
    point => inside(point, e.field) && space(point, opponents) > 2.5,
  )
  const physical = clamp(intensity * (1.22 - exits.length / 16))
  const { abilities: a, personality: m } = p.profile
  const felt = clamp(
    physical *
      (1.45 -
        (a.shielding + a.balance + a.composure + m.selfControl + m.stressResistance) / 850 +
        p.state.nervousness / 300),
  )
  return {
    physical,
    felt,
    count: pressing.length,
    challenge,
    exits,
    available: challenge * (1 - 0.25 * felt),
    level: Math.ceil(physical * 4),
  }
}
