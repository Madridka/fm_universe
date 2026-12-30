import { MathUtils } from 'three'

import { athleticBody } from '@/game/player/body.config'
import { armAngle } from '@/game/player/PlayerSkeleton'

import type { PlayerRig } from '@/game/player/PlayerSkeleton'

export type Pose = 'idle' | 'bind' | 'test'

const extension = MathUtils.degToRad(athleticBody.shoulderExtension)
const wristTurn = MathUtils.degToRad(athleticBody.wristRotation)
const wristExtension = MathUtils.degToRad(athleticBody.wristExtension)

/** Переключает стойку футболиста. */
export const setStance = (rig: PlayerRig, time: number, test = false) => {
  rig.hips.rotation.set(0, 0, 0)
  rig.hips.position.x = 0
  rig.spine.rotation.set(0, 0, 0)
  rig.neck.rotation.set(0, 0, 0)
  const breath = Math.sin(time * 1.76)
  const flex = test ? 0.13 : 0.035
  const clavicleAngle = 0.034
  const { hipHeight, thighLength, upperAngle, elbowFlexion, carry } = rig.size
  // Равные длины бедра и голени. Встречные повороты и понижение таза
  // сохраняют положение и ориентацию опорной стопы в точности.
  rig.hips.position.y = hipHeight - 2 * thighLength * (1 - Math.cos(flex))
  if (test) {
    rig.spine.rotation.x = 0.079
    rig.chest.rotation.set(0.029 - 0.008 * breath, 0.046, 0.016)
    rig.neck.rotation.x = -0.079
    rig.head.rotation.set(-0.022 + 0.006 * breath, 0.68, -0.016)
  } else {
    // В привязке плечи уже немного впереди таза. При дыхании двигается
    // грудная клетка, а направление взгляда остаётся горизонтальным.
    rig.spine.rotation.x = 0
    rig.chest.rotation.set(-0.008 * breath, 0, 0)
    rig.neck.rotation.x = 0
    rig.head.rotation.set(-rig.chest.rotation.x, 0, 0)
  }
  for (const limb of rig.sides) {
    const { sign, shoulder, upperArm, foreArm, hand, upperLeg, lowerLeg, foot } = limb
    shoulder.rotation.set(0, 0, sign * (-clavicleAngle + 0.009 * breath))
    // Задаём наклон плеча относительно вертикали. Дыхание поднимает
    // ключицу, но наклон туловища не уводит обе кисти в одну сторону.
    upperArm.rotation.set(
      extension - rig.spine.rotation.x - rig.chest.rotation.x,
      0,
      sign * (upperAngle - armAngle) - shoulder.rotation.z - rig.chest.rotation.z,
      'XZY',
    )
    // В системе привязки рука наклонена. Поворачиваем локальную ось X
    // поперёк плеча, сгибаем к +Z и возвращаем базис без бокового излома.
    foreArm.rotation.set(0, 0, sign * (armAngle - (test ? 0 : carry)))
    foreArm.rotateX(test ? -1.49 : -elbowFlexion)
    foreArm.rotateZ(-sign * armAngle)
    // Поворот ладони вокруг предплечья, затем небольшой разгиб запястья.
    hand.rotation.set(0, 0, sign * armAngle)
    hand.rotateX(wristExtension)
    hand.rotateY(sign * wristTurn)
    hand.rotateZ(-sign * armAngle)
    const raised = test && sign === 1
    upperLeg.rotation.set(raised ? -0.92 : -flex, 0, 0)
    lowerLeg.rotation.set(raised ? 1.39 : 2 * flex, 0, 0)
    foot.rotation.set(raised ? -0.24 : -flex, 0, 0)
    limb.toe.rotation.set(0, 0, 0)
  }
}
