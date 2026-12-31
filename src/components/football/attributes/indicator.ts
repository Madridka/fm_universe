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
  if (level < 40) return '#ff827d'
  if (level < 60) return '#ffad6e'
  if (level < 70) return '#e8d875'
  if (level < 80) return '#b4e982'
  if (level < 90) return '#6ee49b'
  if (level < 95) return '#53e3d4'
  return '#ffd263'
}
