import { ATTRIBUTES, getAttribute, isAttributeValue, isPercentage } from '@/football/domain/attributes'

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
  const total = scoutingKnowledge + evaluatorQuality + assessmentConfidence + observations
  return Math.ceil((400 - total) / 40)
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

// В верхней категории объединены редчайшие оценки, чтобы не раскрывать точный максимум.
export const RATING_BANDS = [
  [96, 'exceptional'],
  [93, 'historic'],
  [90, 'seasonBest'],
  [88, 'elite'],
  [85, 'worldClass'],
  [80, 'continental'],
  [75, 'topLeagueStrong'],
  [70, 'topLeague'],
  [65, 'secondDivision'],
  [60, 'professional'],
  [50, 'lowerDivision'],
  [40, 'semiProfessional'],
  [1, 'amateur'],
] as const

/** Описывает частоту выбора, выраженность черты или уровень умения по разным шкалам. */
const describe = (id: AttributeId, value: number) => {
  const band = Math.ceil(value / 20) - 1
  const category = ATTRIBUTES[id].category
  if (category === 'tendencies') return 'attributes.frequency.' + FREQUENCY[band]
  if (category === 'personality') return 'attributes.intensity.' + INTENSITY[band]
  const grade = [30, 45, 60, 70, 80, 85, 90].filter(threshold => value >= threshold).length
  return 'attributes.grades.' + GRADES[grade]
}

/** Скрывает точный центр скаутской оценки в интервалах по пять пунктов независимо от стабильности. */
export const presentRating = (
  rating: number,
  mode: AttributeVisibilityMode,
  observation = DEFAULT_OBSERVATION,
): Exclude<AttributePresentation, { kind: 'hidden' }> => {
  if (!isAttributeValue(rating)) throw new RangeError('rating')
  if (mode === 'EXACT') return { kind: 'exact', value: rating }
  if (mode === 'DESCRIPTIVE') {
    const band = RATING_BANDS.find(([threshold]) => rating >= threshold)
    if (!band) throw new RangeError('rating')
    return { kind: 'description', labelKey: 'attributes.ratingBands.' + band[1] }
  }
  const error = uncertainty(observation)
  const center = Math.round(rating / 5) * 5
  const radius = Math.max(3, error)
  return { kind: 'range', min: Math.max(1, center - radius), max: Math.min(100, center + radius) }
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
  return presentRating(value, 'RANGES', observation)
}
