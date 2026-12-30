import { ATTRIBUTES, getAttribute, isPercentage } from '@/football/domain/attributes'

import type { AttributeId, PlayerAttributeProfile } from '@/football/domain/attributes'

export const VISIBILITY_MODES = ['EXACT', 'RANGES', 'DESCRIPTIVE'] as const
export type AttributeVisibilityMode = (typeof VISIBILITY_MODES)[number]
export interface Observation {
  scoutingKnowledge: number
  evaluatorQuality: number
  observationCount: number
  assessmentConfidence: number
}

export type AttributePresentation =
  | { kind: 'hidden' }
  | { kind: 'exact'; value: number }
  | { kind: 'range'; min: number; max: number }
  | { kind: 'description'; labelKey: string }

const DEFAULT_OBSERVATION: Observation = {
  scoutingKnowledge: 50,
  evaluatorQuality: 50,
  observationCount: 5,
  assessmentConfidence: 50,
}

/** Определяет погрешность в пунктах шкалы. Десять наблюдений дают полный вклад частоты. */
const uncertainty = (observation: Observation) => {
  const { scoutingKnowledge, evaluatorQuality, observationCount, assessmentConfidence } = observation
  if (
    ![scoutingKnowledge, evaluatorQuality, assessmentConfidence].every(isPercentage) ||
    !Number.isSafeInteger(observationCount) ||
    observationCount < 0
  )
    throw new RangeError('observation')
  const observations = Math.min(observationCount, 10) * 10
  const confidence =
    (scoutingKnowledge + evaluatorQuality + assessmentConfidence + observations) / 400
  return Math.ceil(10 * (1 - confidence))
}

const GRADES = [
  'veryWeak',
  'weak',
  'average',
  'good',
  'veryGood',
  'excellent',
  'exceptional',
  'worldClass',
]
const FREQUENCY = ['avoids', 'rarely', 'sometimes', 'often', 'strongly']
const INTENSITY = ['veryLow', 'low', 'medium', 'high', 'veryHigh']

/** Описывает частоту выбора, выраженность черты или уровень умения по разным шкалам. */
const describe = (id: AttributeId, value: number) => {
  const band = Math.ceil(value / 20) - 1
  const category = ATTRIBUTES[id].category
  if (category === 'tendencies') return 'attributes.frequency.' + FREQUENCY[band]
  if (category === 'personality') return 'attributes.intensity.' + INTENSITY[band]
  const grade = [30, 45, 60, 70, 80, 85, 90].filter(threshold => value >= threshold).length
  return 'attributes.grades.' + GRADES[grade]
}

/** Отдаёт только разрешённую форму представления, не меняя профиль и не запрашивая случайных чисел. */
export const presentAttribute = (
  profile: PlayerAttributeProfile,
  id: AttributeId,
  mode: AttributeVisibilityMode,
  developer = false,
  observation = DEFAULT_OBSERVATION,
): AttributePresentation => {
  if (!developer && ATTRIBUTES[id].visibility === 'hidden') return { kind: 'hidden' }
  const value = getAttribute(profile, id)
  if (mode === 'EXACT') return { kind: 'exact', value }
  if (mode === 'DESCRIPTIVE') return { kind: 'description', labelKey: describe(id, value) }
  const error = uncertainty(observation)
  return {
    kind: 'range',
    min: Math.max(1, Math.floor(value - error)),
    max: Math.min(100, Math.ceil(value + error)),
  }
}
