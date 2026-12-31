import { isPercentage } from '@/football/domain/attributes/profile'

type Curve = readonly (readonly [number, number])[]

export const FAMILIARITY_PENALTIES = [
  [0, 30],
  [10, 20],
  [30, 13],
  [50, 8],
  [70, 4],
  [85, 1],
  [95, 0],
  [100, 0],
] as const

export const PERFORMANCE_WIDTHS = [
  [0, 16],
  [50, 13],
  [70, 9],
  [85, 6],
  [95, 4],
  [100, 3],
] as const

/** Линейно интерполирует соседние узлы шкалы 0–100, не округляя промежуточные значения. */
const interpolate = (value: number, curve: Curve) => {
  if (!isPercentage(value)) throw new RangeError('percentage')
  for (let index = 1; index < curve.length; index++) {
    const [right, end] = curve[index]
    if (value > right) continue
    const [left, start] = curve[index - 1]
    return start + ((value - left) * (end - start)) / (right - left)
  }
  throw new RangeError('curve')
}

/** Возвращает единственную поправку за опыт в пунктах позиционного рейтинга. */
export const familiarityPenalty = (familiarity: number) =>
  interpolate(familiarity, FAMILIARITY_PENALTIES)

/** Переводит стабильность в полную ширину модельного диапазона в пунктах OVR. */
export const performanceWidth = (consistency: number) => interpolate(consistency, PERFORMANCE_WIDTHS)

/** Ограничивает производную оценку игровой шкалой без изменения исходных умений. */
export const clampRating = (rating: number) => Math.min(100, Math.max(1, rating))
