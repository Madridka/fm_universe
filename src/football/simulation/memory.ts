import { clamp, predict } from '@/football/simulation/geometry'
import { CONFIG } from '@/football/simulation/model'

import type { Action, Episode, Observation, Participant } from '@/football/simulation/model'

/** Строит оценку на текущую секунду из последнего наблюдения, не сдвигая его дату. */
export const recall = (e: Episode, p: Participant): Observation[] =>
  p.memory.filter(o => e.time - o.time < CONFIG.memory).map(o => {
    const age = Math.max(0, e.time - o.time)
    return {
      ...o, ...predict(o, Math.min(age, CONFIG.horizon), e.field),
      certainty: o.certainty * Math.exp(-age * (0.32 + o.speed / 18)), source: 'memory',
    }
  })
/** Сохраняет ограниченное окно взаимодействий и обновляет психологию копии. */
export const remember = (p: Participant, time: number, other: number, action: Action, success: boolean) => {
  const m = p.profile.personality
  const change = success ? 1 + m.ambition / 50 :
    (m.determination + m.stressResistance + m.professionalism - 240) / 40
  const before = p.state.confidence
  p.state.confidence = clamp(before + change, 0, 100)
  p.state.frustration = clamp(p.state.frustration + (success ? -4 : (100 - m.selfControl) / 15), 0, 100)
  p.history = [...p.history, { time, other, action, success, change: p.state.confidence - before }]
    .filter(h => time - h.time < 35).slice(-CONFIG.interactions)
}
/** Оценивает желание повторить попытку против того же участника. */
export const adaptation = (p: Participant, time: number, id: number, action: Action) => {
  const m = p.profile.personality
  const retry = (m.aggression + m.determination + p.state.frustration - m.adaptability - 100) / 150
  return clamp(p.history.reduce((sum, h) => {
    if (h.other !== id || h.action !== action) return sum
    return sum + (h.success ? 0.25 : retry) * Math.exp((h.time - time) / 12)
  }, 0), -1, 1)
}
