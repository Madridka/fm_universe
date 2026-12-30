import { sleeveFit } from '@/game/player/body.config'

import type { SleeveType } from '@/game/player/player.config'

// Второй UV-канал — одна выкройка для всей команды. Перед и спина разделены
// припусками под фильтрацию. Обе длины рукава одновременно лежат в атласе.
// Отдельная пара выкроек под правый рукав нужна для независимых нашивок.
export const rightSleeveOffset = 672
export const atlasSize = { width: 1024, height: 1536 + rightSleeveOffset }
export const neutralUV: [number, number] = [740, 1392]
export const jerseyMargin = 12
export const jerseyWidth = 512 - 2 * jerseyMargin

/** Вычисляет координаты развёртки футболки. */
export const jerseyUV = (u: number, v: number, back: boolean): [number, number] => {
  const x = back ? 512 : 0
  return [x + jerseyMargin + ((u - x) * jerseyWidth) / 512, v]
}

/** Вычисляет координаты развёртки гетры. */
export const sockUV = (level: number): [number, number] => {
  return [56, 864 + (0.446 - level) * 1000]
}

export const sleeveTop = 846
export const sleeveWidth = 408
export const sleeveOffset = 70
export const sleevePatternTop = 15
export const sleevePatternHeight = 544
export const sleeveLayout = {
  short: { x: 588, length: sleeveOffset + sleeveFit.length * 1000 },
  long: { x: 148, length: sleeveOffset + 570 },
}

/** Определяет вертикальную координату футболки. */
export const jerseyV = (y: number) => {
  return 12 + (1.56 - y) * 870
}

// На пройме сохраняем фазу рисунка с обеих сторон шва.
/** Определяет координату шва на развёртке. */
export const sleeveSeamV = (y: number) => {
  return (jerseyV(y) * sleevePatternHeight) / 512 - sleevePatternTop
}

/** Вычисляет текстурные координаты рукава. */
export const sleeveUV = (
  type: SleeveType,
  index: number,
  v: number,
  side: 'left' | 'right',
): [number, number] => {
  const top = sleeveTop + (side === 'right' ? rightSleeveOffset : 0)
  return [sleeveLayout[type].x + (index * sleeveWidth) / 12, top + v]
}
