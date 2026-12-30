import { MathUtils } from 'three'

import type { Surface } from '@/game/player/geometry/Surface'
import type { CollarConfig } from '@/game/player/kit/config'
import type { PlayerRig } from '@/game/player/PlayerSkeleton'

/** Задаёт линию горловины. */
export const neckline = (front: number) => {
  return 1.558 - 0.052 * Math.max(0, front) ** 4 - 0.008 * Math.max(0, -front)
}

// Ширина, спуск и вынос отложного края от середины переда к плечу.
const lapel = [
  [0.014, 0.022, 0.031],
  [0.017, 0.092, 0.072],
  [0.026, 0.018, 0.047],
]

// Поперечный профиль от шва футболки через свободный край и сгиб к шее.
// Стойка и обе полы образуют с окантовкой одну непрерывную поверхность.
/** Строит воротник по горловине. */
export const addCollar = (surface: Surface, rig: PlayerRig, collar: CollarConfig) => {
  const { level, build } = rig.size
  const thickness = MathUtils.clamp(collar.thickness, 0.7, 1.4)
  const base: [number, number] = [928, 1320]
  const trim: [number, number] = [928, 1440]
  const profile = [
    [0.088, 0, 0, 0.91],
    [0.092, 0.003, 0.09, 0.8],
    [0.092, 0.004, 1, 0.89],
    [0.094, 0.008, 1, 1],
    [0.089, 0.013, 0.78, 1],
    [0.081, 0.021, 0, 0.94],
    [0.077, 0.022, 0, 0.82],
  ]
  let last: number[] = []
  for (const [row, [radius, dy, fold, shade]] of profile.entries()) {
    const ring = Array.from({ length: 16 }, (_, i) => {
      const a = (i * Math.PI) / 8
      const cos = Math.cos(a)
      const sin = Math.sin(a)
      const front = Math.max(0, cos)
      const sector = Math.min(i, 16 - i)
      let x = radius * sin
      let y = neckline(cos) + dy * thickness
      let z = (radius + (cos > 0 ? 0.002 : -0.007)) * cos
      // Шея выше ключиц не масштабируется пропорционально корпусу.
      // Оставляем припуск у затылка при поворотах головы.
      if (cos < 0) z += 0.007 * cos * MathUtils.smoothstep(dy, 0.013, 0.022)
      if (collar.type === 'round') {
        y += 0.009 * front ** 16 * MathUtils.smoothstep(dy, 0, 0.008)
      } else if (collar.type === 'v') {
        const tip = front ** 8
        z += 0.041 * fold * tip
        y -= 0.026 * fold * tip
        y += dy * (0.46 * front ** 4 - 0.8 * tip)
      } else {
        y += dy * (0.83 - 0.59 * front)
        // Уголок лежит над грудью, верх уходит на плечо.
        if (sector >= 1 && sector <= 3) {
          const [width, drop, depth] = lapel[sector - 1]
          x += Math.sign(sin) * fold * width
          y -= drop * fold
          z += depth * fold
        }
      }
      return surface.vertex({
        x: x * build.neck,
        y: level(y),
        z: -0.034 + z * build.neck,
        skin: [rig.chest, rig.neck, dy * 12],
        shade,
        kitUV: row === 3 ? trim : base,
      })
    })
    ring.push(ring[0])
    if (last.length) surface.join(last, ring)
    last = ring
  }

  // Внутренняя кромка пришита к реальным 12 вершинам шеи вместе с
  // их весами. У горловины 16 вершин, по одной дополнительной на четверть.
  const neck = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6
    return surface.vertex({
      x: 0.078 * Math.sin(a) * build.neck,
      y: level(1.526),
      z: -0.034 + 0.073 * Math.cos(a) * build.neck,
      skin: [rig.chest, rig.neck, MathUtils.smoothstep(1.526, 1.505, 1.574)],
      shade: 0.52,
      kitUV: base,
    })
  })
  neck.push(neck[0])
  for (let i = 0; i < 4; i++) {
    const [a, b, c, d, e] = last.slice(4 * i)
    const [f, g, h, j] = neck.slice(3 * i)
    surface.join([a, b], [f, g])
    surface.fan(c, [d, h, g, b])
    surface.join([d, e], [h, j])
  }
}
