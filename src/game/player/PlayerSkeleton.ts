import { Bone, Skeleton, Vector3 } from 'three'
import type { PlayerAppearance } from './player.config'

export const bindHeight = 1.85
export const armAngle = 0.64
const ankle = 0.095
const pelvis = 0.975
const collar = 1.536
const upperArmLength = 0.32
const foreArmLength = 0.27
const reach = upperArmLength + foreArmLength

// Полуширина по центрам суставов, спуск от исходного уровня и припуск
// ткани заданы в метрах. deltoid задаёт полноту верхней части руки.
const builds = {
  slim: {
    shoulder: { width: 0.158, drop: 0.027, deltoid: 0.75, ease: 0.009 },
    chestWidth: 0.89,
    chestDepth: 0.87,
    waist: 0.86,
    hips: 0.91,
    arms: 0.81,
    legs: 0.84,
    neck: 0.9,
  },
  normal: {
    shoulder: { width: 0.176, drop: 0.025, deltoid: 0.8, ease: 0.01 },
    chestWidth: 0.95,
    chestDepth: 0.94,
    waist: 0.95,
    hips: 0.96,
    arms: 0.92,
    legs: 0.92,
    neck: 0.95,
  },
  athletic: {
    shoulder: { width: 0.191, drop: 0.023, deltoid: 0.85, ease: 0.01 },
    chestWidth: 1,
    chestDepth: 1,
    waist: 1,
    hips: 1,
    arms: 1,
    legs: 1,
    neck: 1,
  },
  strong: {
    shoulder: { width: 0.214, drop: 0.022, deltoid: 0.85, ease: 0.011 },
    chestWidth: 1.11,
    chestDepth: 1.14,
    waist: 1.07,
    hips: 1.08,
    arms: 1.15,
    legs: 1.11,
    neck: 1.11,
  },
  stocky: {
    shoulder: { width: 0.193, drop: 0.025, deltoid: 0.82, ease: 0.009 },
    chestWidth: 1.06,
    chestDepth: 1.09,
    waist: 1.19,
    hips: 1.11,
    arms: 1.08,
    legs: 1.13,
    neck: 1.07,
  },
}

function proportions({ height, weight, bodyType, shoulders }: PlayerAppearance) {
  const { shoulder, ...build } = builds[bodyType]
  const mass = Math.min(1.09, Math.max(0.92, Math.sqrt(weight / 80)))
  for (const key of Object.keys(build) as (keyof typeof build)[]) build[key] *= mass

  // Все профили заданы в координатах исходной позы. Ноги получают 60 %
  // разницы роста, остальное — корпус. Стопы, голова и кисти не растягиваются.
  const delta = height - bindHeight
  const legScale = 1 + (0.6 * delta) / (pelvis - ankle)
  const torsoScale = 1 + (0.4 * delta) / (collar - pelvis)
  const armScale = 1 + (0.39 * delta) / reach
  const shoulderX = shoulder.width * mass + shoulders.width / 1000
  const drop = shoulder.drop + shoulders.slope / 1000
  // В стойке локоть огибает талию, кисть — край шорт. При том же
  // телосложении коротким рукам нужен чуть больший угол отведения.
  const elbowX = 0.15 * build.waist + 0.03 * build.chestWidth + 0.063 * build.arms + 0.019
  const wristX = Math.max(0.224 * build.hips + 0.054, elbowX + 0.02)
  const upperAngle = Math.asin((elbowX - shoulderX) / (upperArmLength * armScale))
  const foreAngle = Math.asin((wristX - elbowX) / (foreArmLength * armScale))
  const thighLength = 0.44 * legScale
  const hipHeight = ankle + 2 * thighLength
  const hipX = 0.103 * build.hips
  function level(y: number) {
    if (y <= ankle) return y
    if (y < pelvis) return ankle + (y - ankle) * legScale
    if (y < collar) return hipHeight + (y - pelvis) * torsoScale
    return y + delta
  }
  function armDistance(d: number) {
    return d + Math.min(d, reach) * (armScale - 1)
  }
  function legCenter(y: number) {
    return 0.155 + ((y - ankle) * (hipX - 0.155)) / (pelvis - ankle)
  }
  return {
    build,
    shoulder,
    shoulderX,
    drop,
    upperAngle,
    foreAngle,
    hipHeight,
    hipX,
    thighLength,
    torsoScale,
    armScale,
    level,
    armDistance,
    legCenter,
  }
}

export type Joint = Bone & { index: number }

export function createRig(appearance: PlayerAppearance) {
  const bones: Joint[] = []
  function joint(name: string, parent: Bone | null, x: number, y: number, z: number) {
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
  const hips = joint('Hips', root, 0, hipHeight, -0.055)
  const spine = joint('Spine', hips, 0, 0.118 * torsoScale, 0.003)
  const chest = joint('Chest', spine, 0, 0.205 * torsoScale, 0.012)
  const neck = joint('Neck', chest, 0, 0.238 * torsoScale, 0.006)
  const head = joint('Head', neck, 0, 0.114, 0.017)

  const sides = [1, -1].map((sign) => {
    const side = sign > 0 ? 'Left' : 'Right'
    const clavicleX = sign * 0.066 * build.neck
    const shoulder = joint(side + 'Shoulder', chest, clavicleX, 0.197 * torsoScale, 0.006)
    const upperArm = joint(
      side + 'UpperArm',
      shoulder,
      sign * size.shoulderX - clavicleX,
      -(0.035 + size.drop) * torsoScale,
      0,
    )
    // Смена рукава во время анимации тоже использует исходную точку плеча.
    const bindShoulder = upperArm.getWorldPosition(new Vector3())
    const dx = sign * Math.sin(armAngle) * armScale
    const dy = -Math.cos(armAngle) * armScale
    const foreArm = joint(side + 'ForeArm', upperArm, dx * upperArmLength, dy * upperArmLength, 0)
    const hand = joint(side + 'Hand', foreArm, dx * foreArmLength, dy * foreArmLength, 0)
    const step = (sign * (0.155 - hipX)) / 2
    const upperLeg = joint(side + 'UpperLeg', hips, sign * hipX, 0, 0)
    const lowerLeg = joint(side + 'LowerLeg', upperLeg, step, -thighLength, 0)
    const foot = joint(side + 'Foot', lowerLeg, step, -thighLength, 0)
    const toe = joint(side + 'Toe', foot, sign * 0.014, -0.062, 0.129)
    return { sign, shoulder, bindShoulder, upperArm, foreArm, hand, upperLeg, lowerLeg, foot, toe }
  })

  root.updateMatrixWorld(true)
  return { root, hips, spine, chest, neck, head, sides, size, skeleton: new Skeleton(bones) }
}

export type PlayerRig = ReturnType<typeof createRig>
export type Limb = PlayerRig['sides'][number]
