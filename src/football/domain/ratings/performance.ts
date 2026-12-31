import { createCurrentState, isAttributeValue } from '@/football/domain/attributes/profile'
import { isPlayerCurrentState } from '@/football/domain/attributes/validation'
import { clampRating, performanceWidth } from '@/football/domain/ratings/curves'

import type { PlayerCurrentState } from '@/football/domain/attributes'

export interface PerformanceRange {
  baseRating: number
  lowerBound: number
  upperBound: number
}

export type PerformanceReason = keyof PlayerCurrentState

const NEUTRAL = createCurrentState()

// Влияние в пунктах OVR при отклонении на всю шкалу. Физические причины конкурируют.
export const CONDITION_IMPACT = {
  energy: 8,
  accumulatedFatigue: 8,
  physicalCondition: 10,
  injuryState: { healthy: 0, limited: 7, injured: 12 },
  matchSharpness: 4,
  morale: 2,
  confidence: 2,
  motivation: 1,
  nervousness: -2,
  mentalLimit: 2,
  minimum: -12,
  maximum: 3,
} as const

/** Оценивает сдвиг центра в пунктах OVR и сохраняет причины, влияющие на него. */
export const getConditionImpact = (state: PlayerCurrentState) => {
  if (!isPlayerCurrentState(state)) throw new RangeError('currentState')
  const impact = CONDITION_IMPACT
  const physical = {
    energy: ((NEUTRAL.energy - state.energy) * impact.energy) / 100,
    accumulatedFatigue:
      ((state.accumulatedFatigue - NEUTRAL.accumulatedFatigue) * impact.accumulatedFatigue) / 100,
    physicalCondition:
      ((NEUTRAL.physicalCondition - state.physicalCondition) * impact.physicalCondition) / 100,
    injuryState: impact.injuryState[state.injuryState],
  }
  const loss = Math.max(...Object.values(physical))
  const reasons: PerformanceReason[] = []
  for (const id of Object.keys(physical) as (keyof typeof physical)[]) {
    if (loss > 0 && physical[id] === loss) reasons.push(id)
  }
  const sharpness = ((state.matchSharpness - NEUTRAL.matchSharpness) * impact.matchSharpness) / 100
  if (sharpness) reasons.push('matchSharpness')
  let mental = 0
  for (const id of ['morale', 'confidence', 'motivation', 'nervousness'] as const) {
    const offset = state[id] - NEUTRAL[id]
    if (offset) reasons.push(id)
    mental += (offset * impact[id]) / 100
  }
  const mood = Math.max(-impact.mentalLimit, Math.min(impact.mentalLimit, mental))
  const shift = Math.min(impact.maximum, Math.max(impact.minimum, sharpness + mood - loss))
  return { shift, reasons }
}

/** Округляет только границы. В обоих диапазонах baseRating остаётся точным постоянным OVR. */
export const getPerformanceRange = (
  baseRating: number,
  consistency: number,
  shift = 0,
): PerformanceRange => {
  if (!isAttributeValue(baseRating) || !Number.isFinite(shift)) throw new RangeError('baseRating')
  const center = baseRating + shift
  const radius = performanceWidth(consistency) / 2
  return {
    baseRating,
    lowerBound: clampRating(Math.round(center - radius)),
    upperBound: clampRating(Math.round(center + radius)),
  }
}
