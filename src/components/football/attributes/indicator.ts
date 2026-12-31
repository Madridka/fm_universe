import { presentRating } from '@/football/domain/scouting'

import type { Interpretation } from '@/football/domain/attributes'
import type { PerformanceRange } from '@/football/domain/ratings'
import type { AttributeVisibilityMode } from '@/football/domain/scouting'

/** Формирует безопасный набор данных для кнопок позиций и сводки в режиме просмотра. */
export const ratingPreview = (performance: PerformanceRange, mode: AttributeVisibilityMode) => {
  const { baseRating, lowerBound, upperBound } = performance
  if (mode === 'EXACT') return { kind: 'range', min: lowerBound, max: upperBound } as const
  const result = presentRating(baseRating, mode)
  return result.kind === 'exact' ? { kind: 'hidden' as const } : result
}

/** Оттенок индикатора соответствует округлённой оценке и направлению её интерпретации. */
export const attributeColor = (value: number, interpretation: Interpretation = 'positive') => {
  if (interpretation === 'neutral') return '#93b7d5'
  const rounded = Math.round(value)
  const level = interpretation === 'negative' ? 101 - rounded : rounded
  if (level < 40) return '#ff7474'
  if (level < 55) return '#ff9f67'
  if (level < 70) return '#ebd769'
  if (level < 80) return '#b8e986'
  if (level < 90) return '#67dd91'
  if (level < 95) return '#22e8e2'
  return '#ffd166'
}
