import { arrival, bearing, clamp, distance, inside, move, space, turn } from '@/football/simulation/geometry'
import { CONFIG } from '@/football/simulation/model'

import type { Contact, Episode, Participant } from '@/football/simulation/model'

/** Оценивает сближение в секундах и пути выхода только по переданному списку. */
export const pressure = (e: Episode, p: Participant, contacts: Contact[]) => {
  const opponents = contacts.filter(q => q.team !== p.team)
  const radius = CONFIG.pressRadius * e.pressing
  const pressing = opponents.filter(q => distance(p, q) <= radius)
  let challenge = 5
  let intensity = 0
  for (const q of pressing) {
    const d = distance(p, q)
    const closing = q.speed * Math.cos(turn(q.heading, bearing(q, p)) * Math.PI / 180)
    const behind = Math.abs(turn(p.body, bearing(p, q))) / 180
    challenge = Math.min(challenge, arrival(d - CONFIG.reach, closing, 4, 8))
    intensity += (1 - d / radius) * (0.72 + closing / 15 + behind * 0.22)
  }
  const exits = Array.from({ length: 8 }, (_, i) => move(p, i * 45, 3))
    .filter(point => inside(point, e.field) && space(point, opponents) > 2.5)
  const physical = clamp(intensity * (1.22 - exits.length / 16))
  const { abilities: a, personality: m } = p.profile
  const felt = clamp(physical * (1.45 - (a.shielding + a.balance + a.composure + m.selfControl +
    m.stressResistance) / 850 + p.state.nervousness / 300))
  return {
    physical, felt, count: pressing.length, challenge, exits,
    available: challenge * (1 - 0.25 * felt), level: Math.ceil(physical * 4),
  }
}
