import { bearing, clamp, distance, inside, move, project, xy } from '@/football/simulation/geometry'
import { CONFIG, stream } from '@/football/simulation/model'
import { fatigue, reaction } from '@/football/simulation/movement'
import { PHYSICS } from '@/football/simulation/physics'
import { pressure } from '@/football/simulation/pressure'
import { mastery } from '@/football/simulation/technique'

import type { Candidate } from '@/football/simulation/actions'
import type { Episode, Outcome, Participant, Point } from '@/football/simulation/model'

/** Отделяет параметры удара по мячу от ошибок направления, горизонтальной скорости и подъёма. */
export const strike = (e: Episode, p: Participant, c: Candidate) => {
  const origin = xy(e.ball)
  const intended = xy(c.point)
  const requestedSpeed = c.speed
  const load = pressure(e, p, e.players).physical
  const spread =
    (1 - c.quality) * 0.21 +
    c.difficulty * 0.08 +
    (load * (100 - p.profile.abilities.composure)) / 900 +
    fatigue(p) * 0.06 +
    p.state.nervousness / 2000
  const random = stream(e, 'execution')
  const error = (random() * 2 - 1) * spread * PHYSICS.angleSpread
  const powerError = (random() * 2 - 1) * Math.min(0.65, spread * PHYSICS.forceSpread)
  const direction = bearing(origin, intended) + error
  const speed = requestedSpeed * (1 + powerError)
  const aerial = c.lofted
  const range = distance(origin, intended)
  const nominal =
    (2 * range) /
    (requestedSpeed +
      Math.sqrt(Math.max(0, requestedSpeed ** 2 - 2 * PHYSICS.airDeceleration * range)))
  const heightError = aerial ? (random() * 2 - 1) * spread : 0
  const landing = aerial ? clamp(nominal, 0.65, 2.4) * (1 + heightError) : 0
  const peak = (PHYSICS.gravity * landing ** 2) / 8
  return {
    origin,
    intended,
    direction,
    speed,
    requestedSpeed,
    error,
    powerError,
    heightError,
    peak,
    landing,
  }
}
export type Strike = ReturnType<typeof strike>

/** Интегрирует горизонтальную скорость в м/с до остановки, высоту в метрах до приземления. */
export const trajectory = (kick: Strike, time: number) => {
  const air = Math.min(time, kick.landing, kick.speed / PHYSICS.airDeceleration)
  const horizontal = Math.max(0, kick.speed - PHYSICS.airDeceleration * air)
  const rolled = Math.min(time - air, horizontal / PHYSICS.rollDeceleration)
  const speed = Math.max(0, horizontal - PHYSICS.rollDeceleration * rolled)
  const travelled = ((kick.speed + horizontal) * air) / 2 + ((horizontal + speed) * rolled) / 2
  const height = (PHYSICS.gravity * air * (kick.landing - air)) / 2
  return { ...move(kick.origin, kick.direction, travelled), height, speed }
}

/** Прогнозирует место встречи по уже видимой траектории, позволяя адресату подстроиться. */
export const receptionPoint = (kick: Strike, receiver: Participant, seconds: number) => {
  const now = trajectory(kick, Math.max(kick.landing, seconds))
  const later = trajectory(kick, Math.max(kick.landing, seconds + CONFIG.horizon))
  return xy(project(receiver, now, later))
}

/** Ищет первое достижимое касание на конечном отрезке шага с линейной интерполяцией высоты. */
export const firstContact = (
  e: Episode,
  rivals: Participant[],
  receiver: Participant | undefined,
  next: ReturnType<typeof trajectory>,
  shot: boolean,
  flight: number,
) => {
  let best:
    | { player: Participant; keeper: boolean; point: Point & { t: number }; height: number }
    | undefined
  for (const q of receiver ? [...rivals, receiver] : rivals) {
    const keeper = shot && q.position === 'GK'
    const reach = keeper
      ? 0.55 + Math.min(1.95, Math.max(0, flight - reaction(q)) * mastery(q, 'keeper') * 6)
      : q === receiver
        ? PHYSICS.receptionReach
        : CONFIG.reach
    const point = project(q, e.ball, next)
    if (!inside(point, e.field) || distance(q, point) > reach || (best && best.point.t <= point.t))
      continue
    const height = e.ball.height + (next.height - e.ball.height) * point.t
    if (
      height > (q === receiver ? PHYSICS.receptionHeight : 1.1 + q.profile.abilities.jumping / 100)
    )
      continue
    best = { player: q, keeper, point, height }
  }
  return best
}

/** Определяет точку выхода по первой пересечённой линии и проверяет створ в метрах. */
export const crossing = (
  e: Episode,
  p: Participant,
  next: ReturnType<typeof trajectory>,
  shot: boolean,
) => {
  const { ball, field } = e
  const goalLine = e.direction[p.team] > 0 ? field.length : 0
  if (inside(next, field) && !(shot && next.x === goalLine)) return
  const tx =
    next.x <= 0 || next.x >= field.length
      ? (clamp(next.x, 0, field.length) - ball.x) / (next.x - ball.x || 1)
      : Infinity
  const ty =
    next.y < 0 || next.y > field.width
      ? (clamp(next.y, 0, field.width) - ball.y) / (next.y - ball.y || 1)
      : Infinity
  const ratio = clamp(Math.min(tx, ty))
  const x = ball.x + (next.x - ball.x) * ratio
  const y = ball.y + (next.y - ball.y) * ratio
  const z = ball.height + (next.height - ball.height) * ratio
  const offset = Math.abs(y - field.width / 2)
  let result: Outcome = 'out'
  if (shot && Math.abs(x - goalLine) < 1e-6) {
    result = Math.abs(offset - 3.66) <= 0.12 ? 'post' : offset < 3.66 && z < 2.44 ? 'goal' : 'miss'
  }
  return { x, y, result }
}
