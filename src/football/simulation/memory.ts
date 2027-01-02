import { clamp, predict } from '@/football/simulation/geometry'
import { CONFIG } from '@/football/simulation/model'

import type { Action, Episode, Observation, Participant } from '@/football/simulation/model'

/** Строит оценку на текущую секунду из последнего наблюдения, не сдвигая его дату. */
export const recall = (e: Episode, p: Participant): Observation[] =>
  p.memory
    .filter(o => o.time <= e.time && e.time - o.time < CONFIG.memory)
    .map(o => {
      const age = Math.max(0, e.time - o.time)
      return {
        ...o,
        ...predict(o, Math.min(age, CONFIG.horizon), e.field),
        certainty: o.certainty * Math.exp(-age * (0.32 + o.speed / 18)),
        source: 'memory',
      }
    })

/** Относительная тяжесть результата для непосредственного участника. */
interface Impact {
  risk?: number
  danger?: boolean
  keyPass?: boolean
  goal?: boolean
}
const MEMORY = {
  window: 35,
  decay: 12,
  confidenceGain: 1.5,
  confidenceLoss: 3,
  stressBuffer: 0.8,
  goal: 3,
  keyPass: 1.75,
  beat: 1.3,
  danger: 2.2,
  simplePass: 1.6,
  riskDiscount: 1.05,
  frustration: 6,
  relief: 4,
  motivation: 2,
  successBias: 0.25,
} as const

/** Различает простую ошибку, оправданный риск и результативное действие. */
const severity = (action: Action, success: boolean, context: Impact) => {
  if (success && context.goal) return MEMORY.goal
  if (success && context.keyPass) return MEMORY.keyPass
  if (!success && context.danger) return MEMORY.danger
  if (!success && action === 'pass')
    return MEMORY.simplePass - MEMORY.riskDiscount * clamp(context.risk ?? 0.5)
  return action === 'beat' ? MEMORY.beat : 1
}

/** Обновляет только состояние непосредственного участника, сохраняя исходные черты личности. */
export const remember = (
  p: Participant,
  time: number,
  other: number,
  action: Action,
  success: boolean,
  context: Impact = {},
) => {
  const m = p.profile.personality
  const state = p.state
  const before = state.confidence
  const impact = severity(action, success, context)
  const change = success
    ? MEMORY.confidenceGain * (0.5 + m.ambition / 100)
    : -MEMORY.confidenceLoss * (1 - (MEMORY.stressBuffer * m.stressResistance) / 100)
  state.confidence = clamp(before + change * impact, 0, 100)
  const irritation = success ? -MEMORY.relief : MEMORY.frustration * (1 - m.selfControl / 100)
  state.frustration = clamp(state.frustration + irritation * impact, 0, 100)
  const persistence = success ? m.ambition / 100 : (m.determination - 50) / 50
  state.motivation = clamp(state.motivation + MEMORY.motivation * persistence * impact, 0, 100)
  p.history = [...p.history, { time, other, action, success, change: state.confidence - before }]
    .filter(h => time - h.time < MEMORY.window)
    .slice(-CONFIG.interactions)
}

/** Оценивает желание повторить попытку против того же участника с затуханием за 12 секунд. */
export const adaptation = (p: Participant, time: number, id: number, action: Action) => {
  const m = p.profile.personality
  const impulse = p.state.frustration * (1 - m.selfControl / 100)
  const retry = (m.aggression + m.determination + impulse - m.adaptability - 100) / 150
  return clamp(
    p.history.reduce((sum, h) => {
      const age = time - h.time
      if (h.other !== id || h.action !== action || age < 0 || age >= MEMORY.window) return sum
      return sum + (h.success ? MEMORY.successBias : retry) * Math.exp(-age / MEMORY.decay)
    }, 0),
    -1,
    1,
  )
}
