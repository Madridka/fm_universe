import { bearing, bound, clamp, distance, move, turn } from '@/football/simulation/geometry'
import { CONFIG } from '@/football/simulation/model'
import { PHYSICS } from '@/football/simulation/physics'

import type { Episode, Participant, Point } from '@/football/simulation/model'

/** Объединяет временную нагрузку без изменения базовых способностей. */
export const fatigue = ({ state: s }: Participant) =>
  (200 - s.energy - s.physicalCondition + s.accumulatedFatigue) / 300

/** Возвращает задержку реакции в секундах. */
export const reaction = (p: Participant) =>
  0.1 +
  (100 - p.profile.abilities.reactions) * 0.003 +
  fatigue(p) * 0.32 +
  (100 - p.state.matchSharpness) * 0.001

/** Ограничивает скорость в м/с по текущему состоянию. */
export const pace = (p: Participant) =>
  (4 + p.profile.abilities.sprintSpeed * 0.06) * (1 - 0.45 * fatigue(p))

/** Возвращает ускорение в м/с² с учётом нагрузки. */
export const acceleration = (p: Participant) =>
  (2 + p.profile.abilities.acceleration / 20) * (1 - fatigue(p) * 0.36)

/** Возвращает максимальную угловую скорость в градусах в секунду. */
export const turnRate = (p: Participant) =>
  (130 + p.profile.abilities.agility * 2.2) * (1 - fatigue(p) * 0.23)

/** Задерживает начало прессинга с учётом предвидения и склонности прессинговать. */
export const pressDelay = (p: Participant) =>
  reaction(p) +
  (100 - p.profile.abilities.anticipation) / 500 +
  (100 - p.profile.tendencies.pressingFrequency) / 700

/** Ограничивает темп преследования в м/с доступным спринтом. */
export const pressPace = (p: Participant, pressing: number) =>
  pace(p) *
  clamp(
    0.65 +
      (p.profile.abilities.defensivePositioning + p.profile.personality.workRate) / 570 +
      (pressing - 1) * 0.15,
    0.4,
    1,
  )

/** Обновляет движение за фиксированный шаг, ограничивая поворот и ускорение. */
export const advance = (e: Episode, p: Participant, target?: Point, limit = pace(p)) => {
  const dt = CONFIG.step
  if (target) {
    const delta = turn(p.heading, bearing(p, target))
    const rotation = turnRate(p) * dt
    p.heading += clamp(delta, -rotation, rotation)
    p.body += clamp(turn(p.body, p.heading), -rotation, rotation)
    p.gaze = p.heading
    const desired = Math.min(limit, distance(p, target) / dt) * clamp(1 - Math.abs(delta) / 110)
    p.speed += clamp(desired - p.speed, -PHYSICS.brake * dt, acceleration(p) * dt)
  }
  p.speed = clamp(p.speed, 0, pace(p))
  Object.assign(p, bound(move(p, p.heading, p.speed * dt), e.field))
}

/** Оценивает устойчивость тела в плотном контакте, не подменяя ею технику отбора. */
const resistance = (p: Participant) =>
  1 + (p.profile.abilities.strength + p.profile.abilities.balance) / 200

/** Компенсирует проникновение вдоль нормали и гасит только скорость движения навстречу. */
const displace = (e: Episode, p: Participant, dx: number, dy: number, correction: number) => {
  const x = p.x
  const y = p.y
  p.x = clamp(x + dx * correction, 0, e.field.length)
  p.y = clamp(y + dy * correction, 0, e.field.width)
  const angle = (p.heading * Math.PI) / 180
  const closing = Math.min(0, Math.cos(angle) * dx + Math.sin(angle) * dy)
  p.speed *= 1 - closing * closing
  return (p.x - x) * dx + (p.y - y) * dy
}

/** Разводит диски тел в метрах. Порядок центров до шага исключает сквозной проход на встречных курсах. */
export const separate = (e: Episode, previous: Point[]) => {
  const diameter = 2 * PHYSICS.bodyRadius
  for (let pass = 0; pass < PHYSICS.contactPasses; pass++) {
    let corrected = false
    for (let i = 0; i < e.players.length; i++) {
      const a = e.players[i]
      for (let j = i + 1; j < e.players.length; j++) {
        const b = e.players[j]
        const x = b.x - a.x
        const y = b.y - a.y
        if (Math.abs(x) >= diameter || Math.abs(y) >= diameter) continue
        const d = Math.hypot(x, y)
        if (d >= diameter - 1e-6) continue
        const ox = previous[j].x - previous[i].x
        const oy = previous[j].y - previous[i].y
        const old = Math.hypot(ox, oy)
        const crossed = old > 0 && ox * x + oy * y <= 0
        const dx = crossed ? ox / old : d ? x / d : a.id < b.id ? 1 : -1
        const dy = crossed ? oy / old : d ? y / d : 0
        const overlap = diameter - (x * dx + y * dy)
        const share = resistance(b) / (resistance(a) + resistance(b))
        const retreat = displace(e, a, -dx, -dy, overlap * share)
        const residual = overlap - retreat - displace(e, b, dx, dy, overlap - retreat)
        if (residual > 1e-6) displace(e, a, -dx, -dy, residual)
        corrected = true
      }
    }
    if (!corrected) break
  }
}
