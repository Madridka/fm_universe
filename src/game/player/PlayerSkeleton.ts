import { Bone, MathUtils, Skeleton, Vector3 } from 'three'

import {
  athleticBody,
  bicepsLevel,
  builds,
  foreArmLength,
  reach,
  upperArmLength,
} from '@/game/player/body.config'

import type { PlayerAppearance } from '@/game/player/player.config'

export const bindHeight = 1.85
export const armAngle = 0.64
export const ankle = 0.095
export const ankleX = 0.155
export const ankleZ = -0.055
const pelvis = 0.975
const collar = 1.536

/** Определяет пропорции тела. */
const proportions = ({ height, weight, bodyType, shoulders }: PlayerAppearance) => {
  const { shoulder, ...build } = builds[bodyType]
  const mass = Math.min(1.09, Math.max(0.92, Math.sqrt(weight / 80)))
  for (const key of Object.keys(build) as (keyof typeof build)[]) build[key] *= mass

  // Все профили заданы в координатах исходной позы. Ноги получают 60 %
  // разницы роста, остальное — корпус. Стопы, голова и кисти не растягиваются.
  const delta = height - bindHeight
  const legScale = 1 + (0.6 * delta) / (pelvis - ankle)
  const torsoScale = 1 + (0.4 * delta) / (collar - pelvis)
  // При изменении роста плечо и низ шорт расходятся на 53% прибавки.
  // Кисть постоянного размера, поэтому вся прибавка приходится на две кости.
  const armScale = 1 + (0.53 * delta) / reach
  const shoulderX = shoulder.width * mass + shoulders.width / 1000
  const drop = shoulder.drop + shoulders.slope / 1000
  // В стойке локоть обходит бок, запястье располагается у бедра.
  // Раздельные цели позволяют менять ширину талии независимо от бёдер.
  const hipEdge = (athleticBody.hipWidth / 2) * build.hips
  const lateral = upperArmLength * Math.sin(MathUtils.degToRad(athleticBody.shoulderAbduction))
  const bicepsX = 0.18 * build.waist + (athleticBody.upperArmRadius + 0.011) * build.arms
  const elbowX =
    shoulderX +
    Math.max(lateral * build.arms, ((bicepsX - shoulderX) * upperArmLength) / bicepsLevel)
  const wristX = Math.max(hipEdge + 0.066, elbowX - 0.015)
  const upperAngle = Math.asin((elbowX - shoulderX) / (upperArmLength * armScale))
  const foreAngle = Math.asin((wristX - elbowX) / (foreArmLength * armScale))
  const thighLength = 0.44 * legScale
  const hipHeight = ankle + 2 * thighLength
  const hipX = 0.103 * build.hips
  /** Определяет уровень профиля. */
  const level = (y: number) => {
    if (y <= ankle) return y
    if (y < pelvis) return ankle + (y - ankle) * legScale
    if (y < collar) return hipHeight + (y - pelvis) * torsoScale
    return y + delta
  }
  /** Находит центр сечения ноги. */
  const legCenter = (y: number) => {
    return ankleX + ((y - ankle) * (hipX - ankleX)) / (pelvis - ankle)
  }
  return {
    build,
    shoulder,
    shoulderX,
    drop,
    upperAngle,
    carry: upperAngle - foreAngle,
    elbowFlexion: MathUtils.degToRad(athleticBody.elbowFlexion),
    hipHeight,
    hipX,
    thighLength,
    torsoScale,
    armScale,
    level,
    legCenter,
  }
}

export type Joint = Bone & { index: number }

/** Строит иерархию костей в исходной позе. */
export const createRig = (appearance: PlayerAppearance) => {
  const bones: Joint[] = []
  /** Задаёт положение сустава. */
  const joint = (name: string, parent: Bone | null, x: number, y: number, z: number) => {
    const bone = Object.assign(new Bone(), { index: bones.length })
    bone.name = name
    bone.position.set(x, y, z)
    parent?.add(bone)
    bones.push(bone)
    return bone
  }

  const size = proportions(appearance)
  const { build, hipHeight, hipX, thighLength, torsoScale, armScale } = size
  const root = joint('Root', null, 0, 0, 0)
  const hips = joint('Hips', root, 0, hipHeight, ankleZ)
  const spine = joint('Spine', hips, 0, 0.118 * torsoScale, 0.003)
  const chest = joint('Chest', spine, 0, 0.205 * torsoScale, 0.012)
  const neck = joint('Neck', chest, 0, 0.238 * torsoScale, 0.006)
  const head = joint('Head', neck, 0, 0.114, 0.017)

  const sides = [1, -1].map(sign => {
    const side = sign > 0 ? 'Left' : 'Right'
    const clavicleX = sign * 0.066 * build.neck
    const shoulder = joint(side + 'Shoulder', chest, clavicleX, 0.197 * torsoScale, 0.006)
    const upperArm = joint(
      side + 'UpperArm',
      shoulder,
      sign * size.shoulderX - clavicleX,
      -(0.012 + size.drop) * torsoScale,
      0,
    )
    // Смена рукава во время анимации тоже использует исходную точку плеча.
    const bindShoulder = upperArm.getWorldPosition(new Vector3())
    const dx = sign * Math.sin(armAngle) * armScale
    const dy = -Math.cos(armAngle) * armScale
    const foreArm = joint(side + 'ForeArm', upperArm, dx * upperArmLength, dy * upperArmLength, 0)
    const hand = joint(side + 'Hand', foreArm, dx * foreArmLength, dy * foreArmLength, 0)
    const bindElbow = bindShoulder.clone().add(foreArm.position)
    const bindWrist = bindElbow.clone().add(hand.position)
    const step = (sign * (ankleX - hipX)) / 2
    const upperLeg = joint(side + 'UpperLeg', hips, sign * hipX, 0, 0)
    const lowerLeg = joint(side + 'LowerLeg', upperLeg, step, -thighLength, 0)
    const foot = joint(side + 'Foot', lowerLeg, step, -thighLength, 0)
    const toe = joint(side + 'Toe', foot, sign * 0.014, -0.062, 0.129)
    return {
      sign,
      shoulder,
      bindShoulder,
      bindElbow,
      bindWrist,
      upperArm,
      foreArm,
      hand,
      upperLeg,
      lowerLeg,
      foot,
      toe,
    }
  })

  root.updateMatrixWorld(true)
  return { root, hips, spine, chest, neck, head, sides, size, skeleton: new Skeleton(bones) }
}

export type PlayerRig = ReturnType<typeof createRig>
export type Limb = PlayerRig['sides'][number]
