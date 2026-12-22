import { Bone, Skeleton } from 'three'
import type { PlayerAppearance } from './player.config'

export const bindHeight = 1.85
export const armAngle = 0.64
export const thighLength = 0.44
export const hipHeight = 0.095 + 2 * thighLength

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

  // Длины в метрах в исходной позе. Масштаб по росту применяется ко всей модели.
  const build = { slim: 0.87, normal: 0.94, athletic: 1 }[appearance.bodyType]
  const width = build * Math.min(1.09, Math.max(0.92, Math.sqrt(appearance.weight / 80)))
  const root = joint('Root', null, 0, 0, 0)
  const hips = joint('Hips', root, 0, hipHeight, -0.055)
  const spine = joint('Spine', hips, 0, 0.118, 0.003)
  const chest = joint('Chest', spine, 0, 0.205, 0.012)
  const neck = joint('Neck', chest, 0, 0.238, 0.006)
  const head = joint('Head', neck, 0, 0.114, 0.017)

  const sides = [1, -1].map((sign) => {
    const side = sign > 0 ? 'Left' : 'Right'
    const shoulder = joint(side + 'Shoulder', chest, sign * 0.066, 0.197, 0.006)
    const upperArm = joint(side + 'UpperArm', shoulder, sign * (0.211 * width - 0.066), -0.035, 0)
    const dx = sign * Math.sin(armAngle)
    const dy = -Math.cos(armAngle)
    const foreArm = joint(side + 'ForeArm', upperArm, dx * 0.32, dy * 0.32, 0)
    const hand = joint(side + 'Hand', foreArm, dx * 0.27, dy * 0.27, 0)
    const upperLeg = joint(side + 'UpperLeg', hips, sign * 0.103, 0, 0)
    const lowerLeg = joint(side + 'LowerLeg', upperLeg, sign * 0.026, -thighLength, 0)
    const foot = joint(side + 'Foot', lowerLeg, sign * 0.026, -thighLength, 0)
    const toe = joint(side + 'Toe', foot, sign * 0.014, -0.062, 0.129)
    return { sign, shoulder, upperArm, foreArm, hand, upperLeg, lowerLeg, foot, toe }
  })

  root.updateMatrixWorld(true)
  return { root, hips, spine, chest, neck, head, sides, width, skeleton: new Skeleton(bones) }
}

export type PlayerRig = ReturnType<typeof createRig>
export type Limb = PlayerRig['sides'][number]
