import { MathUtils } from 'three'

import type { Coordinates } from '@/game/player/geometry/HeadShape'

// Сечения черепа общие для поверхности головы и коротко подстриженных волос.
// Номер столбца идёт от середины лица (0) до середины затылка (12).
export const scalp: Record<string, Coordinates[]> = {
  upper: [
    [0, 12, 86],
    [7, 12, 87],
    [14, 11, 85],
    [23, 11, 83],
    [36, 14, 78],
    [51, 18, 67.5],
    [65, 23, 44.5],
    [73, 28, 7],
    [73, 32, -30],
    [66, 36, -63],
    [50, 39, -85],
    [27, 41, -99],
    [0, 42, -104],
  ],
  cheeks: [
    [0, 50, 100],
    [7, 51, 94],
    [14, 51, 86],
    [23, 50, 86.5],
    [38, 49, 84.5],
    [54, 48, 75],
    [69, 49, 54.5],
    [76, 50, 21],
    [78, 52, -25],
    [72, 54, -58],
    [55, 56, -85],
    [30, 57, -102],
    [0, 58, -108],
  ],
  forehead: [
    [0, 88, 93],
    [7, 88, 93],
    [14, 89, 94],
    [26, 90, 93],
    [42, 91, 87],
    [57, 88, 75],
    [69, 87, 55],
    [78, 84, 22],
    [80, 84, -24],
    [72, 85, -59],
    [55, 85, -86],
    [30, 85, -102],
    [0, 85, -108],
  ],
  temples: [
    [0, 131, 85],
    [9, 131, 85],
    [17, 131, 84],
    [29, 131, 82],
    [43, 130, 77],
    [55, 127, 68],
    [67, 125, 51],
    [76, 123, 20],
    [76, 122, -24],
    [68, 122, -58],
    [51, 122, -82],
    [28, 122, -97],
    [0, 122, -102],
  ],
  crown: [
    [0, 165, 55],
    [8, 165, 54],
    [16, 164, 52],
    [25, 164, 49],
    [35, 163, 43],
    [45, 161, 34],
    [54, 159, 21],
    [59, 157, 6],
    [58, 156, -22],
    [49, 156, -47],
    [38, 156, -65],
    [21, 156, -75],
    [0, 156, -78],
  ],
}

const sections = [scalp.upper, scalp.cheeks, scalp.forehead, scalp.temples, scalp.crown]
const top: Coordinates = [0, 179, -10]

/** Получает очередную выборку. */
const sample = (column: number, height: number): Coordinates => {
  let low = sections[0][column]
  for (let i = 1; i <= sections.length; i++) {
    const high = sections[i]?.[column] ?? top
    if (high[1] >= height) {
      const t = (height - low[1]) / (high[1] - low[1])
      return [MathUtils.lerp(low[0], high[0], t), height, MathUtils.lerp(low[2], high[2], t)]
    }
    low = high
  }
  return top
}

/** Проецирует точку на поверхность головы. */
export const scalpPoint = (column: number, height: number): Coordinates => {
  const left = sample(Math.floor(column), height)
  if (Number.isInteger(column)) return left
  const right = sample(Math.ceil(column), height)
  const t = column - Math.floor(column)
  return [MathUtils.lerp(left[0], right[0], t), height, MathUtils.lerp(left[2], right[2], t)]
}
