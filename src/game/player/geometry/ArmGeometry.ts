import { MathUtils } from 'three'

import {
  athleticBody,
  bicepsLevel,
  foreArmLength,
  reach,
  sleeveFit,
  upperArmLength,
} from '@/game/player/body.config'
import { addGoalkeeperGlove } from '@/game/player/geometry/GloveGeometry'
import { paintUV } from '@/game/player/materials/PlayerPalette'

import type { ArmEquipment } from '@/game/player/geometry/ArmEquipment'
import type { Point, Surface } from '@/game/player/geometry/Surface'
import type { Limb, PlayerRig } from '@/game/player/PlayerSkeleton'

// На запястье размер сечения согласован с кистью для любой комплекции.
/** Согласует масштаб руки с запястьем. */
export const armScaleAt = ({ size }: PlayerRig, d: number) => {
  return MathUtils.lerp(size.build.arms, 1, MathUtils.smoothstep(d, upperArmLength, reach))
}

/** Распределяет влияние костей вдоль руки. */
const armBinding = (
  { shoulder, upperArm, foreArm, hand }: Limb,
  d: number,
  z: number,
  clavicle: number,
): Point['skin'] => {
  if (clavicle > 0) return [shoulder, upperArm, 1 - clavicle]
  if (d >= 0.48) return [foreArm, hand, MathUtils.smoothstep(d, 0.551, 0.623)]

  // На внутренней стороне локтя распределяем сгиб по более широкой полосе.
  const span = Math.max(0.057, 1.9 * z)
  return [upperArm, foreArm, MathUtils.smoothstep(d, upperArmLength - span, upperArmLength + span)]
}

// Расстояние d задано в профиле эталона. Интерполируем по суставам
// исходной позы даже при смене формы на уже анимированном скелете.
/** Вычисляет вершину руки в исходной позе. */
export const armPoint = (
  rig: PlayerRig,
  limb: Limb,
  d: number,
  r: number,
  z: number,
  shade: number,
  distance = d,
  clavicle = 0,
): Point => {
  const { sign, bindShoulder, bindElbow, bindWrist } = limb
  const upper = d < upperArmLength
  const start = upper ? bindShoulder : bindElbow
  const end = upper ? bindElbow : bindWrist
  const length = upper ? upperArmLength : foreArmLength
  const dx = end.x - start.x
  const dy = end.y - start.y
  const axisLength = length * rig.size.armScale
  // После запястья продолжаем ось на длину кисти без масштабирования.
  const t =
    d > reach ? 1 + (d - reach) / axisLength : (distance - (upper ? 0 : upperArmLength)) / length
  const radial = (sign * r) / axisLength
  return {
    x: start.x + t * dx - radial * dy,
    y: start.y + t * dy + radial * dx,
    z: start.z + z,
    skin: armBinding(limb, d, z / rig.size.armScale, clavicle),
    shade,
  }
}

/** Строит сетку руки с привязкой к суставам. */
export const addArm = (
  surface: Surface,
  rig: PlayerRig,
  limb: Limb,
  { sleeveType, gloves, thermal, layers, cuffInset }: ArmEquipment,
) => {
  /** Строит поверхность кожи. */
  const skin = (rows: number[][], uv: [number, number], close = false) => {
    surface.rings(
      rows,
      12,
      ([d, radius, front, back, relief = 0, shade = 1], a) => {
        const scale = armScaleAt(rig, d)
        const sin = Math.sin(a),
          cos = Math.cos(a)
        // Асимметрия контуров сохраняет центр тяжести кольца на оси кости.
        const r = radius * sin + relief * (2 * sin * sin - 1)
        const z = cos * (cos > 0 ? front : back) - (front - back) / Math.PI
        return { ...armPoint(rig, limb, d, r * scale, z * scale, shade), uv }
      },
      sign < 0,
      close,
    )
  }

  const { sign } = limb
  const long = sleeveType === 'long'
  const keeper = gloves !== 'none' && gloves !== 'field'
  const handUV = gloves === 'field' ? paintUV.glove : paintUV.skin
  /** Строит точку поверхности. */
  const point = (d: number, r: number, z: number, shade = 1): Point => {
    return { ...armPoint(rig, limb, d, r, z, shade), uv: handUV }
  }
  // Продольная координата, радиус, глубина спереди и сзади, рельеф
  // наружной стороны. Все сечения центрированы на оси соответствующей кости.
  const { wristRadius, forearmRadius, forearmDepth, elbowRadius, upperArmRadius, upperArmDepth } =
    athleticBody
  // Оставляем одно перекрытие под подгибом. Под длинным рукавом
  // скрытую часть руки вообще не строим.
  const biceps = Math.min(bicepsLevel, sleeveFit.length - sleeveFit.trimWidth)
  const profile = [
    [0.678, 0.02, 0.039, 0.039, 0, 0.86],
    [0.655, 0.026, 0.046, 0.046],
    [0.623, 0.026, 0.043, 0.043],
    [reach, wristRadius, 0.033, 0.033, 0, 0.94],
    [0.558, 0.028, 0.034, 0.034],
    [0.514, 0.033, 0.038, 0.039, -0.001],
    [0.452, 0.043, 0.046, 0.048, 0.001],
    [0.396, forearmRadius, forearmDepth, forearmDepth, 0.003],
    [0.36, 0.048, 0.05, 0.049, 0.002],
    [upperArmLength, elbowRadius, 0.044, 0.05, 0, 0.96],
    [0.298, 0.046, 0.047, 0.05],
    [bicepsLevel + 0.016, 0.049, 0.053, 0.055, 0, 0.9],
    [biceps, upperArmRadius, upperArmDepth, upperArmDepth, 0, 0.68],
  ]

  if (!keeper)
    skin(
      profile.filter(([d]) => d >= reach),
      handUV,
      true,
    )
  const handPart = gloves === 'field' ? 'accessories' : 'body'
  surface.finishPart(handPart)
  if (!keeper || !long) {
    const forearm = profile.filter(([d]) => d <= reach && (!long || d >= 0.514 - cuffInset))
    skin(forearm, thermal ? paintUV.thermal : paintUV.skin)
    surface.finishPart(thermal ? 'accessories' : 'body')
  }
  if (keeper) {
    addGoalkeeperGlove(surface, sign, gloves, point, long ? armScaleAt(rig, 0.56) : 0)
    surface.finishPart('accessories')
    return
  }

  for (const { start, end, zone } of layers) {
    const thickness = zone === 'left' || zone === 'right' ? 0.007 : 0.003
    // У каждого слоя отдельное место между кистью и манжетой.
    surface.rings(
      [
        [end - 0.002, -0.006, 0.54],
        [end, thickness - 0.001, 0.78],
        [end - 0.003, thickness, 1],
        [start + 0.003, thickness, 0.98],
        [start, thickness - 0.001, 0.78],
        [start + 0.002, -0.006, 0.58],
      ],
      12,
      ([d, offset, shade], a) => {
        const radius = (0.027 + (reach - d) * 0.119) * armScaleAt(rig, d) + offset
        const r = radius * Math.sin(a)
        const z = (radius + 0.007) * Math.cos(a)
        return {
          ...armPoint(rig, limb, d, r, z, shade),
          uv: paintUV[zone],
        }
      },
      sign < 0,
    )
  }

  // Полусогнутые пальцы с разной длиной фаланг. Кончики повернуты к бедру.
  surface.finishPart('accessories')
  for (let i = 0; i < 4; i++) {
    const z = 0.031 - i * 0.02
    const length = [0.073, 0.081, 0.075, 0.059][i]
    surface.rings(
      [
        [1, -0.035, 0.004],
        [0.94, -0.031, 0.009],
        [0.68, -0.01, 0.011],
        [0.36, 0.004, 0.012],
        [0, 0.005, 0.012],
      ],
      6,
      ([f, r, radius], angle) => {
        const curl = 0.025
        const x = r + Math.sin(angle) * radius
        return point(
          0.659 + length * f * Math.cos(curl) - x * Math.sin(curl),
          x * Math.cos(curl) + length * f * Math.sin(curl),
          z * (1 - 0.09 * f) + Math.cos(angle) * radius,
          0.88 + 0.12 * Math.sin(angle),
        )
      },
      sign < 0,
      true,
    )
  }
  surface.rings(
    [
      [0.69, -0.036, 0.039, 0.004],
      [0.683, -0.035, 0.04, 0.011],
      [0.656, -0.026, 0.041, 0.016],
      [0.641, -0.015, 0.034, 0.018],
      [0.62, -0.003, 0.023, 0.011],
    ],
    7,
    ([d, r, z, radius], a) => point(d, r + Math.sin(a) * radius, z + Math.cos(a) * radius),
    sign < 0,
    true,
  )
  surface.finishPart(handPart)
}
