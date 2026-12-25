import {
  Color,
  MathUtils,
  Uint16BufferAttribute,
  Float32BufferAttribute,
  type BufferGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { PlayerRig, Limb } from '../PlayerSkeleton'
import type { PlayerAppearance, PlayerConfig } from '../player.config'
import { paintUV } from '../materials/KitTexture'
import { createBootsGeometry } from './BootsGeometry'
import { addCollar, addShirt, addShorts } from './KitGeometry'
import { armPoint, armSection, Surface, type Point } from './Surface'

function addArm(
  surface: Surface,
  rig: PlayerRig,
  limb: Limb,
  { accessories, shoulders }: PlayerAppearance,
) {
  const { sign } = limb
  const long = accessories.sleeveType === 'long'
  const band = sign > 0 ? accessories.wristbandLeft : accessories.wristbandRight
  function point(d: number, r: number, z: number, shade = 1): Point {
    return { ...armPoint(rig, limb, d, r, z, shade), uv: paintUV.skin }
  }
  // Расстояние от плеча, смещение и радиус сечения, смещение по Z и глубина.
  surface.rings(
    [
      [0.678, 0, 0.02, 0.001, 0.039, 0.86],
      [0.655, 0.005, 0.026, 0.002, 0.046, 1],
      [0.623, 0.004, 0.026, 0.003, 0.043, 1],
      [0.592, 0.003, 0.026, 0.001, 0.034, 0.92],
      [0.565, 0.002, 0.028, 0.002, 0.035, 1],
      [0.514, 0.002, 0.034, 0.004, 0.039, 1],
      [0.447, 0.004, 0.045, 0.005, 0.049, 1],
      [0.396, 0.004, 0.05, 0.002, 0.052, 1],
      [0.356, 0.001, 0.046, 0.001, 0.046, 1],
      [0.324, -0.001, 0.045, -0.005, 0.047, 0.95],
      [0.298, -0.003, 0.042, -0.002, 0.048, 1],
      [0.26, -0.003, 0.052, 0.002, 0.059, 1],
      [0.227, -0.002, 0.06, 0.003, 0.066, 0.83],
      [0.172, 0, 0.065, 0.001, 0.071, 0.58],
    ]
      .filter(([d]) => !long || d >= 0.514)
      .map(([d, offset, r, z, depth, shade]) => ({
        d,
        offset,
        z,
        shade,
        ...armSection(rig, shoulders, d, r, depth),
      })),
    10,
    ({ d, offset, width, center, z, depth, shade }, a) => {
      const twist = d < 0.565 ? 0.22 * Math.sin(d * 17) : 0
      return point(
        d,
        offset + center + width * Math.sin(a + twist),
        z + depth * Math.cos(a + twist),
        shade,
      )
    },
    sign < 0,
    true,
  )

  if (band !== 'none') {
    // Завёрнутые края обхватывают запястье, на длинном рукаве добавляется
    // толщина ткани. Цвет каждой руки выбирается независимо в атласе.
    surface.rings(
      [
        [0.58, 0.023, 0.029, 0.54],
        [0.587, 0.036, 0.042, 0.78],
        [0.582, 0.037, 0.044, 0.96],
        [0.548, 0.039, 0.046, 1],
        [0.533, 0.04, 0.048, 0.95],
        [0.528, 0.04, 0.047, 0.78],
        [0.53, 0.03, 0.034, 0.58],
      ],
      12,
      ([d, rx, rz, shade], a) => {
        const extra = long ? 0.009 * (1 - MathUtils.smoothstep(d, 0.55, 0.585)) : 0
        const r = 0.002 + (rx + extra) * Math.sin(a)
        const z = 0.002 + (rz + extra) * Math.cos(a)
        return {
          ...armPoint(rig, limb, d, r, z, shade),
          uv: sign > 0 ? paintUV.left : paintUV.right,
        }
      },
      sign < 0,
    )
  }

  // Полусогнутые пальцы с разной длиной фаланг. Кончики повернуты к бедру.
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
      ([f, r, radius], angle) =>
        point(
          0.659 + length * f,
          r + Math.sin(angle) * radius,
          z * (1 - 0.09 * f) + Math.cos(angle) * radius,
          0.88 + 0.12 * Math.sin(angle),
        ),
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
}

function addLeg(surface: Surface, rig: PlayerRig, limb: Limb, config: PlayerConfig) {
  const { sign, upperLeg, lowerLeg, foot } = limb
  const { kit } = config
  const sock = new Color(kit.socksColor)
  const band = new Color(kit.accentColor)
  // Задняя часть икры объёмнее передней. На колене профиль выступает вперёд.
  function section([y, rx, front, back, shade = 1]: number[], a: number, tint?: Color): Point {
    const build = MathUtils.lerp(1, rig.size.build.legs, MathUtils.smoothstep(y, 0.14, 0.67))
    const twist = y > 0.45 ? 0.16 * sign * Math.sin(32 * (y - 0.525)) : 0
    const cos = Math.cos(a + twist)
    const sin = Math.sin(a + twist)
    const x = sign * rig.size.legCenter(y) + sin * rx * build
    const skin: Point['skin'] =
      y < 0.3
        ? [foot, lowerLeg, MathUtils.smoothstep(y, 0.086, 0.16)]
        : [lowerLeg, upperLeg, MathUtils.smoothstep(y, 0.452, 0.617)]
    const outer = sin * sign
    const slope = y > 0.46 && y < 0.7 ? 0.012 * outer : y > 0.2 && y < 0.39 ? 0.022 * outer : 0
    return {
      x,
      y: rig.size.level(y + slope),
      z: -0.055 + cos * (cos > 0 ? front : back) * build,
      skin,
      color: tint,
      uv: tint ? paintUV.white : paintUV.skin,
      shade: shade * (0.96 + 0.04 * outer),
    }
  }
  const sockProfile = [
    [0.059, 0.039, 0.043, 0.045, 0.58],
    [0.104, 0.041, 0.046, 0.046, 0.84],
    [0.125, 0.044, 0.049, 0.048],
    [0.146, 0.041, 0.045, 0.045, 0.92],
    [0.18, 0.04, 0.046, 0.05],
    [0.238, 0.048, 0.048, 0.067],
    [0.315, 0.061, 0.053, 0.088],
    [0.359, 0.066, 0.056, 0.091],
    [0.39, 0.064, 0.057, 0.086],
    [0.408, 0.065, 0.059, 0.084],
  ]
  surface.rings(sockProfile, 12, (r, a) => section(r, a, sock))
  const edge = [0.423, 0.064, 0.058, 0.081]
  surface.rings([sockProfile.at(-1)!, edge], 12, (r, a) => section(r, a, band))
  surface.rings(
    [edge, [0.441, 0.062, 0.058, 0.078], [0.446, 0.057, 0.054, 0.072, 0.77]],
    12,
    (r, a) => section(r, a, sock),
  )
  surface.rings(
    [
      [0.428, 0.056, 0.052, 0.069, 0.78],
      [0.465, 0.056, 0.057, 0.066],
      [0.498, 0.057, 0.062, 0.062],
      [0.525, 0.061, 0.071, 0.061],
      [0.551, 0.061, 0.069, 0.064],
      [0.584, 0.064, 0.067, 0.069],
      [0.616, 0.071, 0.075, 0.078],
      [0.672, 0.082, 0.091, 0.092],
      [0.712, 0.088, 0.097, 0.097, 0.85],
      [0.747, 0.084, 0.092, 0.092, 0.5],
    ],
    12,
    (r, a) => section(r, a),
  )
}

// Индексы костей и опоры стоп одинаковы для всех комплекций. Одну заготовку
// держим только на CPU, в объединённую геометрию копируются её атрибуты.
let bootTemplate: BufferGeometry | undefined

function boots(rig: PlayerRig) {
  if (bootTemplate) return bootTemplate
  const geometry = createBootsGeometry()
  const { position } = geometry.attributes
  const joints: number[] = [],
    weights: number[] = []
  for (let i = 0; i < position.count; i++) {
    const { foot, toe } = rig.sides[position.getX(i) > 0 ? 0 : 1]
    const t = MathUtils.smoothstep(position.getZ(i), 0.04, 0.11)
    joints.push(foot.index, toe.index, 0, 0)
    weights.push(1 - t, t, 0, 0)
  }
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(joints, 4))
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4))
  bootTemplate = geometry
  return geometry
}

export function bodyGeometryKey({ kit, appearance }: PlayerConfig) {
  const { height, bodyType, weight, shoulders, accessories } = appearance
  return JSON.stringify([
    height,
    bodyType,
    weight,
    shoulders.width,
    shoulders.slope,
    shoulders.deltoid,
    shoulders.sleeveAllowance,
    accessories.sleeveType,
    accessories.wristbandLeft !== 'none',
    accessories.wristbandRight !== 'none',
    kit.shirtColor,
    kit.socksColor,
    kit.accentColor,
  ])
}

export function createBodyGeometry(rig: PlayerRig, config: PlayerConfig) {
  const surface = new Surface()
  surface.rings(
    [
      [1.485, 0.089, 0.084, 0.73],
      [1.526, 0.078, 0.073, 0.88],
      [1.572, 0.065, 0.066, 1],
      [1.619, 0.059, 0.064, 0.91],
      [1.683, 0.061, 0.065, 0.78],
    ],
    12,
    ([y, rx, rz, shade], a) => {
      const radius = MathUtils.lerp(rig.size.build.neck, 1, MathUtils.smoothstep(y, 1.558, 1.665))
      return {
        x: rx * Math.sin(a) * radius,
        y: rig.size.level(y),
        z: -0.034 + rz * Math.cos(a) * radius,
        shade,
        uv: paintUV.skin,
        skin:
          y < 1.574
            ? [rig.chest, rig.neck, MathUtils.smoothstep(y, 1.505, 1.574)]
            : [rig.neck, rig.head, MathUtils.smoothstep(y, 1.574, 1.665)],
      }
    },
  )
  addCollar(surface, rig, config.kit)
  for (const limb of rig.sides) {
    addShirt(surface, rig, limb, config.appearance)
    addShorts(surface, rig, limb)
    addArm(surface, rig, limb, config.appearance)
    addLeg(surface, rig, limb, config)
  }
  return mergeGeometries([surface.geometry(), boots(rig)])!
}
