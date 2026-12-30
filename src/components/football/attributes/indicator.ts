import type { Interpretation } from '@/football/domain/attributes'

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
