import { bearing, bound, clamp, distance, move, turn } from '@/football/simulation/geometry'
import { CONFIG } from '@/football/simulation/model'

import type { Episode, Participant, Point } from '@/football/simulation/model'

/** Объединяет временную нагрузку без изменения базовых способностей. */
export const fatigue = ({ state: s }: Participant) =>
  (200 - s.energy - s.physicalCondition + s.accumulatedFatigue) / 300
/** Возвращает задержку реакции в секундах. */
export const reaction = (p: Participant) =>
  0.1 + (100 - p.profile.abilities.reactions) * 0.003 + fatigue(p) * 0.32 +
  (100 - p.state.matchSharpness) * 0.001
/** Ограничивает скорость в м/с по текущему состоянию. */
export const pace = (p: Participant) =>
  (4 + p.profile.abilities.sprintSpeed * 0.06) * (1 - 0.45 * fatigue(p))
/** Обновляет движение за фиксированный шаг, ограничивая поворот и ускорение. */
export const advance = (e: Episode, p: Participant, target?: Point, limit = pace(p)) => {
  const a = p.profile.abilities
  const dt = CONFIG.step
  if (target) {
    const delta = turn(p.heading, bearing(p, target))
    const rotation = (130 + a.agility * 2.2) * dt
    p.heading += clamp(delta, -rotation, rotation)
    p.body += clamp(turn(p.body, p.heading), -rotation, rotation)
    p.gaze = p.heading
    const desired = Math.min(limit, distance(p, target) / dt) * clamp(1 - Math.abs(delta) / 110)
    p.speed += clamp(desired - p.speed, -9 * dt, (2 + a.acceleration / 20) * dt)
  }
  p.speed = clamp(p.speed, 0, pace(p))
  Object.assign(p, bound(move(p, p.heading, p.speed * dt), e.field))
}
