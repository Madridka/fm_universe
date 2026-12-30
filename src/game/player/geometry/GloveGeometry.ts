import { paintUV } from '@/game/player/materials/PlayerPalette'

import type { Point, Surface } from '@/game/player/geometry/Surface'
import type { PlayerAccessories } from '@/game/player/player.config'

type Panel = 'glove' | 'padding' | 'palm' | 'strap' | 'detail'
// Координаты и радиусы в мм. У внешней половины есть собственные
// рельеф, сдвиг шва вдоль кисти и цвет следующего участка.
type Section = [
  d: number,
  x: number,
  z: number,
  radius: number,
  depth: number,
  panel: Panel,
  relief?: number,
  bend?: number,
]

/** Добавляет вратарскую перчатку. */
export const addGoalkeeperGlove = (
  surface: Surface,
  sign: number,
  design: PlayerAccessories['gloveDesign'],
  point: (d: number, r: number, z: number, shade?: number) => Point,
  cuffScale: number,
) => {
  const modern = design === 'modern'
  const minimal = design === 'minimal'
  const mirror = sign < 0

  // Латекс ладони и тыльная защита используют общие контуры, но раздельные
  // UV. Вся кисть повторяет привязку руки, включая сгиб у запястья.
  /** Формирует внешнюю оболочку. */
  const shell = (rows: Section[], segments: number, strap = false) => {
    for (const palm of [false, true]) {
      let prev: number[] | undefined
      let finish: Panel | undefined
      /** Определяет половину участка. */
      const half = ([d, x, z, radius, depth, , relief = 0, bend = 0]: Section, zone: Panel) => {
        return Array.from({ length: segments + 1 }, (_, i) => {
          const angle = Math.PI * (i / segments + Number(palm))
          const sin = Math.sin(angle)
          const pad = Math.max(0, sin) ** 2
          const p = point(
            (d + bend * pad) / 1000,
            (x + radius * sin + relief * pad) / 1000,
            (z + depth * Math.cos(angle)) / 1000,
            0.81 + Math.abs(sin) * 0.19,
          )
          return surface.vertex({ ...p, uv: paintUV[zone] })
        })
      }
      for (let i = 1; i < rows.length; i++) {
        const row = rows[i - 1]
        const zone = palm ? (strap ? 'strap' : 'palm') : row[5]
        if (!prev || finish !== zone) prev = half(row, zone)
        if (i === 1 && !strap) {
          const center = point(row[0] / 1000, row[1] / 1000, row[2] / 1000)
          surface.fan(surface.vertex({ ...center, uv: paintUV[zone] }), prev, !mirror)
        }
        const next = half(rows[i], zone)
        surface.join(prev, next, mirror)
        prev = next
        finish = zone
      }
    }
  }

  // Край фиксатора стыкуется с кольцом длинной манжеты. На открытом
  // предплечье край загибается внутрь.
  const edge: Section = cuffScale
    ? [560, 0, 0, 38 * cuffScale, 43 * cuffScale, 'strap']
    : [563, 0, 0, 24, 30, 'strap']
  shell(
    [
      [609, 0, 0, 32, 41, 'strap'],
      [605, 0, 0, 38, 44, 'strap', 2],
      [599, 0, 0, 39, 45, minimal ? 'strap' : 'detail', 3],
      [594, 0, 0, 39, 45, 'strap', 4],
      [567, 0, 0, 40, 46, 'strap', 4],
      [563, 0, 0, 40, 46, 'strap', 2],
      edge,
    ],
    6,
    true,
  )

  const sweep = modern ? 12 : 0
  shell(
    [
      [679, 2, 0, 20, 42, 'glove'],
      [668, 3, 0, 27, 49, minimal ? 'glove' : 'padding', 5],
      [654, 3, 0, 29, 51, minimal ? 'glove' : 'detail', 6, sweep],
      [648, 3, 0, 29, 51, modern ? 'padding' : 'glove', 3, sweep],
      [638, 3, 0, 29, 50, minimal ? 'detail' : 'glove', 4, sweep],
      [632, 2, 0, 29, 49, 'glove', 4, sweep],
      [616, 1, 0, 30, 44, 'padding', 3],
      [609, 0, 0, 32, 41, 'strap'],
    ],
    6,
  )

  // Пальцы чуть расходятся от пясти и загибаются в сторону ладони.
  // У каждого собственный кончик и выступающие секции защиты фаланг.
  for (const [i, length] of [78, 86, 80, 65].entries()) {
    const z = 36 - i * 24
    const tip = modern && (i === 0 || i === 3) ? 'detail' : 'glove'
    shell(
      [
        [661 + length, -30, z * 1.06, 5, 6, tip],
        [661 + length * 0.93, -26, z * 1.06, 10, 10, tip, 2],
        [661 + length * 0.72, -10, z * 1.04, 12, 11, minimal ? 'glove' : 'padding', 4],
        [661 + length * 0.57, -3, z * 1.03, 12, 11, 'glove', 2],
        [661 + length * 0.46, 3, z * 1.02, 13, 11, modern ? 'padding' : 'glove', 5],
        [661 + length * 0.28, 8, z, 14, 11.5, 'glove', 6],
        [668, 4, z * 0.92, 12, 11, 'glove', 2],
        [659, 2, z * 0.88, 10, 10, 'glove'],
      ],
      4,
    )
  }
  shell(
    [
      [699, -36, 43, 6, 8, 'glove'],
      [690, -34, 45, 13, 14, 'glove', 2],
      [671, -26, 48, 16, 16, modern ? 'detail' : 'glove', 3],
      [665, -22, 47, 17, 16, 'padding', 3],
      [643, -13, 39, 18, 19, 'glove', 4],
      [621, -3, 24, 11, 12, 'glove'],
    ],
    4,
  )
}
