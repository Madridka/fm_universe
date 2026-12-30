import { Color } from 'three'

import { HeadSurface } from '@/game/player/geometry/HeadGeometry'
import { headContour } from '@/game/player/geometry/HeadShape'

import type { Coordinates } from '@/game/player/geometry/HeadShape'
import type { PlayerAppearance } from '@/game/player/player.config'
import type { BufferGeometry } from 'three'

// Пряди усов сходятся над ложбинкой верхней губы, но не закрывают её.
// Последняя точка огибает угол рта снаружи.
/** Строит геометрию усов. */
const moustache = (surface: HeadSurface, depth: number) => {
  const low: Coordinates[] = [
    [0, 7, 87],
    [6, 6.7, 87],
    [13, 5, 85],
    [20, 2.7, 83],
    [25, 1, 80],
    [29, -5, 78],
    [32, -8, 74],
  ]
  const high: Coordinates[] = [
    [0, 11, 86],
    [6, 13, 88],
    [13, 12, 86],
    [20, 10, 85],
    [26, 6, 82],
    [31, 0, 78],
    [33, -7, 74],
  ]
  const root = surface.row(low.map(([x, y, z]) => [x, y, z - 3]))
  const edge = surface.row(low.map(([x, y, z]) => [x, y, z + depth * 0.62]))
  const ridge = surface.row(
    low.map(([x, y, z], i) => [
      (x + high[i][0]) / 2,
      (y + high[i][1]) / 2,
      (z + high[i][2]) / 2 + depth * (i === 0 ? 0.59 : 1),
      surface.color.clone().multiplyScalar(i % 2 ? 1.15 : 0.94),
    ]),
  )
  const top = surface.row(high.map(([x, y, z]) => [x, y, z + depth * 0.4]))
  const back = surface.row(high.map(([x, y, z]) => [x, y, z - 3]))
  surface.join(root, edge)
  surface.join(edge, ridge)
  surface.join(ridge, top)
  surface.join(top, back)
  surface.join(Array(5).fill(root[6]), [root[6], edge[6], ridge[6], top[6], back[6]])
}

/** Вычисляет контур подбородка. */
const chin = (surface: HeadSurface, volume: number, goatee: boolean) => {
  // Сечения совпадают с нижней частью лица. Чем ближе к подбородку,
  // тем длиннее борода. На скулах она сводится к тонкому краю.
  /** Формирует один ряд. */
  const row = (points: Coordinates[], thickness: number, drop: number, shade: number) =>
    surface.row(
      points.slice(0, goatee ? 4 : undefined).map(([x, y, z], i) => {
        const side = Math.min(1, x / 61)
        const reach = 1 - side * 0.79
        return [
          x + side * thickness,
          y - drop * reach,
          z + thickness * reach,
          surface.color.clone().multiplyScalar(shade * (1 + 0.11 * Math.sin(i * 4 + y))),
        ]
      }),
    )
  const width = 1.5 + volume * 0.43
  const base = row(
    [
      [0, -37, 45],
      [10, -36, 44],
      [18, -34, 41],
      [27, -31, 37],
      [36, -26, 29],
      [49, -19, 17],
      [56, -10, 2],
    ],
    0,
    0,
    0.65,
  )
  const jaw = row(
    [
      [0, -44, 68],
      [10, -43.5, 67],
      [19, -42, 64],
      [29, -38, 57],
      [43, -31, 43],
      [55, -22, 23],
      [61, -13, 4],
    ],
    width,
    volume + 1.7,
    0.77,
  )
  const bevel = row(
    [
      [0, -36.5, 81.5],
      [10, -36, 80.5],
      [19, -34.5, 77],
      [29, -31.5, 69],
      [44, -26, 51.5],
      [56, -19, 29],
      [63, -10, 7],
    ],
    width,
    1.6 + volume * 0.76,
    0.93,
  )
  const front = row(
    [
      [0, -27, 85.5],
      [10, -27, 84.5],
      [19, -26, 81],
      [29, -24, 74],
      [45, -20, 58],
      [57, -15, 35],
      [64, -6, 9],
    ],
    width,
    0.4 + volume * 0.29,
    1.11,
  )
  const lower = row(
    [
      [0, -14, 84.5],
      [8, -14, 83.5],
      [17, -13, 81.5],
      [26, -10, 78.5],
      [39, -6, 70],
      [54, 0, 54.5],
      [66, 8, 31],
    ],
    1.7 + volume * 0.19,
    0,
    0.92,
  )
  surface.join(base, jaw, 'outward')
  surface.join(jaw, bevel, 'outward')
  surface.join(bevel, front, 'outward')
  surface.join(front, lower, 'outward')

  const tuft = surface.row([
    [0, -9.5, 86.8],
    [8, -10.5, 85.7],
    [15, -12, 82.4],
  ])
  surface.join(lower.slice(0, 3), tuft)
  if (goatee) {
    const side = surface.row([
      [24, -32, 41],
      [26, -36, 57],
      [26, -31, 68],
      [24, -25, 71],
      [22, -13, 77],
    ])
    surface.join(side, [base[3], jaw[3], bevel[3], front[3], lower[3]])
    return
  }

  // Диагональный край вдоль щеки, затем узкий бакенбард перед ухом.
  const cheek = row(
    [
      [28, -3, 80],
      [37, 4, 74.5],
      [52, 9, 61.5],
      [65.5, 15, 39],
    ],
    2.2 + volume * 0.09,
    0,
    1,
  )
  const rim = surface.row([
    [28, -3, 78],
    [37, 4.5, 73],
    [52, 10, 60],
    [65, 16, 38],
  ])
  const side = surface.row([
    [66, 3, 9],
    [69, 10, 13],
    [72, 17, 15],
    [74, 26, 16],
    [76, 37, 19],
    [78, 51, 24],
  ])
  const sideburn = surface.row([
    [70, 24, 41],
    [73, 35, 40],
    [75, 43, 39],
    [76, 53, 38],
    [76, 61, 35],
  ])
  surface.join(lower.slice(3), cheek, 'outward')
  surface.join(cheek, rim)
  surface.join([jaw[6], side[0], side[0], side[1]], [jaw[6], bevel[6], front[6], lower[6]])
  surface.join([lower[6], side[1]], [cheek[3], side[2]])
  surface.join(
    [side[2], side[3], side[3], side[4], side[5], side[5]],
    [cheek[3], sideburn[0], sideburn[1], sideburn[2], sideburn[3], sideburn[4]],
  )
}

/** Строит сетку бороды. */
export const createBeardGeometry = (appearance: PlayerAppearance): BufferGeometry => {
  const { shape, jaw } = appearance.face
  const { style } = appearance.beard
  const surface = new HeadSurface(new Color(), headContour(shape, jaw))
  const volume = {
    clean: 0,
    stubble: 0,
    heavyStubble: 1.2,
    shortBeard: 8,
    fullBeard: 29,
    goatee: 12,
    mustache: 0,
    mustacheGoatee: 12,
  }[style]
  if (style !== 'clean' && style !== 'mustache') {
    chin(surface, volume, style === 'goatee' || style === 'mustacheGoatee')
  }
  if (style !== 'clean' && style !== 'goatee') {
    const depth = style === 'stubble' ? 1.5 : style === 'heavyStubble' ? 2 : 5.5
    moustache(surface, depth)
  }
  return surface.finish(true)
}
