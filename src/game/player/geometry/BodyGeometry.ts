import { Float32BufferAttribute, MathUtils, Uint16BufferAttribute } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { athleticBody } from '@/game/player/body.config'
import { armEquipment } from '@/game/player/geometry/ArmEquipment'
import { addArm } from '@/game/player/geometry/ArmGeometry'
import { createBootsGeometry } from '@/game/player/geometry/BootsGeometry'
import { addCollar } from '@/game/player/geometry/CollarGeometry'
import { addShirt, addShorts } from '@/game/player/geometry/KitGeometry'
import { Surface } from '@/game/player/geometry/Surface'
import { atlasSize, neutralUV, sockUV } from '@/game/player/kit/layout'
import { paintUV } from '@/game/player/materials/KitTexture'

import type { EquipmentLayers } from '@/game/player/geometry/ArmEquipment'
import type { Point } from '@/game/player/geometry/Surface'
import type { PlayerAccessories, PlayerConfig } from '@/game/player/player.config'
import type { Limb, PlayerRig } from '@/game/player/PlayerSkeleton'
import type { BufferGeometry } from 'three'

/** Формирует геометрию ноги. */
const addLeg = (
  surface: Surface,
  rig: PlayerRig,
  limb: Limb,
  height: PlayerAccessories['sockHeight'],
) => {
  const { sign, upperLeg, lowerLeg, foot } = limb
  const top = { low: 0.359, standard: 0.446, high: 0.498 }[height]
  const profileRadius = 0.088
  const reduction = profileRadius - athleticBody.thighRadius
  // Задняя часть икры объёмнее передней. На колене профиль выступает вперёд.
  /** Формирует сечение. */
  const section = ([y, rx, front, back, shade = 1]: number[], a: number, sock = false): Point => {
    const build = MathUtils.lerp(1, rig.size.build.legs, MathUtils.smoothstep(y, 0.14, 0.67))
    const twist = y > 0.45 ? 0.16 * sign * Math.sin(32 * (y - 0.525)) : 0
    const cos = Math.cos(a + twist)
    const sin = Math.sin(a + twist)
    const outer = sin * sign
    // Снимаем больше объёма с наружной стороны квадрицепса. У колена
    // поправка нулевая, ось ноги и задний контур остаются на месте.
    const taper = reduction * MathUtils.smoothstep(y, 0.551, 0.712)
    const radius = rx - taper * (1 + 0.4 * outer)
    const x = sign * rig.size.legCenter(y) + sin * radius * build
    const skin: Point['skin'] =
      y < 0.3
        ? [foot, lowerLeg, MathUtils.smoothstep(y, 0.086, 0.16)]
        : [lowerLeg, upperLeg, MathUtils.smoothstep(y, 0.452, 0.617)]
    const slope = y > 0.46 && y < 0.7 ? 0.012 * outer : y > 0.2 && y < 0.39 ? 0.022 * outer : 0
    return {
      x,
      y: rig.size.level(y + slope),
      z: -0.055 + cos * (cos > 0 ? front - taper : back) * build,
      skin,
      uv: sock ? paintUV.white : paintUV.skin,
      kitUV: sock ? sockUV(0.446 - ((top - y) * (0.446 - 0.059)) / (top - 0.059)) : undefined,
      shade: shade * (0.96 + 0.04 * outer),
    }
  }
  const thighTop = [0.747, 0.084, 0.092, 0.092, 0.5]
  addShorts(surface, rig, limb, a => section(thighTop, a))
  const sockProfile = [
    [0.059, 0.039, 0.043, 0.045, 0.58],
    [0.104, 0.041, 0.046, 0.046, 0.84],
    [0.125, 0.044, 0.049, 0.048],
    [0.146, 0.041, 0.045, 0.045, 0.92],
    [0.18, 0.04, 0.046, 0.05],
    [0.238, 0.048, 0.048, 0.067],
    [0.315, 0.061, 0.053, 0.088],
    [0.359, athleticBody.calfRadius, 0.056, 0.091],
    [0.39, 0.064, 0.057, 0.086],
    [0.408, 0.065, 0.059, 0.084],
    [0.423, 0.064, 0.058, 0.081],
    [0.441, 0.062, 0.058, 0.078],
    [0.446, 0.057, 0.054, 0.072, 0.77],
  ]
  const leg = [
    [0.465, 0.056, 0.057, 0.066],
    [0.498, 0.057, 0.062, 0.062],
    [0.525, 0.061, 0.071, 0.061],
    [0.551, 0.061, 0.069, 0.064],
    [0.584, 0.064, 0.067, 0.069],
    [0.616, 0.071, 0.075, 0.078],
    [0.672, 0.082, 0.091, 0.092],
    [0.712, profileRadius, 0.097, 0.097, 0.85],
    thighTop,
  ]
  // Граница по существующим кольцам икры или колена. Дублируются только
  // вершины шва, чтобы два канала UV не смешивали кожу и ткань.
  const profile = [...sockProfile, ...leg]
  const edge = profile.findIndex(([y]) => y === top)
  const skin =
    height === 'standard' ? [[0.428, 0.056, 0.052, 0.069, 0.78], ...leg] : profile.slice(edge)
  surface.rings(profile.slice(0, edge + 1), 12, (r, a) => section(r, a, true))
  surface.finishPart('clothing')
  surface.rings(skin, 12, (r, a) => section(r, a))
  surface.finishPart('body')
}

// Индексы костей и опоры стоп одинаковы для всех комплекций. Одну заготовку
// держим только на CPU, в объединённую геометрию копируются её атрибуты.
let bootTemplate: BufferGeometry | undefined

/** Формирует элементы бутс. */
const boots = (rig: PlayerRig) => {
  if (bootTemplate) return bootTemplate
  const geometry = createBootsGeometry()
  const { position } = geometry.attributes
  const kitUVs: number[] = []
  const joints: number[] = [],
    weights: number[] = []
  for (let i = 0; i < position.count; i++) {
    const { foot, toe } = rig.sides[position.getX(i) > 0 ? 0 : 1]
    const t = MathUtils.smoothstep(position.getZ(i), 0.04, 0.11)
    joints.push(foot.index, toe.index, 0, 0)
    weights.push(1 - t, t, 0, 0)
    kitUVs.push(neutralUV[0] / atlasSize.width, 1 - neutralUV[1] / atlasSize.height)
  }
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(joints, 4))
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4))
  geometry.setAttribute('uv1', new Float32BufferAttribute(kitUVs, 2))
  bootTemplate = geometry
  return geometry
}

/** Строит ключ кеша геометрии тела. */
export const bodyGeometryKey = ({ kit, appearance }: PlayerConfig, layers?: EquipmentLayers) => {
  const { height, bodyType, weight, shoulders, accessories } = appearance
  return JSON.stringify([
    height,
    bodyType,
    weight,
    shoulders.width,
    shoulders.slope,
    shoulders.deltoid,
    shoulders.sleeveAllowance,
    armEquipment({ kit, appearance }, 1, layers),
    armEquipment({ kit, appearance }, -1, layers),
    accessories.sockHeight,
    kit.design.jersey.collar.type,
    kit.design.jersey.collar.thickness,
  ])
}

/** Строит общую сетку тела и одежды. */
export const createBodyGeometry = (
  rig: PlayerRig,
  config: PlayerConfig,
  layers?: EquipmentLayers,
) => {
  const surface = new Surface()
  // Воротник всегда в начале буферов. Все три фасона имеют одинаковое
  // число вершин, UV и веса, поэтому их можно заменить на месте.
  addCollar(surface, rig, config.kit.design.jersey.collar)
  surface.finishPart('clothing')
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
  surface.finishPart('body')
  for (const limb of rig.sides) {
    const equipment = armEquipment(config, limb.sign, layers)
    addShirt(surface, rig, limb, config.appearance, equipment)
    surface.finishPart('clothing')
    addArm(surface, rig, limb, equipment)
    addLeg(surface, rig, limb, config.appearance.accessories.sockHeight)
  }
  const shoes = boots(rig)
  const result = mergeGeometries([surface.geometry(), shoes])!
  surface.parts.clothing.vertices += shoes.attributes.position.count
  surface.parts.clothing.triangles += shoes.index!.count / 3
  result.userData.parts = surface.parts
  return result
}

/** Обновляет воротник модели. */
export const updateBodyCollar = (body: BufferGeometry, rig: PlayerRig, config: PlayerConfig) => {
  const surface = new Surface()
  addCollar(surface, rig, config.kit.design.jersey.collar)
  const collar = surface.geometry()
  // join выбирает диагонали по длине рёбер, поэтому обновляем и индексы.
  for (const key of ['position', 'normal', 'index']) {
    const target = key === 'index' ? body.index! : body.attributes[key]
    const source = key === 'index' ? collar.index! : collar.attributes[key]
    target.array.set(source.array)
    target.needsUpdate = true
  }
  body.boundingBox = null
  body.boundingSphere = null
  collar.dispose()
}
