import { armAngle, type PlayerRig } from '../PlayerSkeleton'

export type Pose = 'idle' | 'bind' | 'test'

export function setStance(rig: PlayerRig, time: number, test = false) {
  const breath = Math.sin(time * 1.76)
  const flex = 0.13
  const clavicleAngle = 0.034
  const { hipHeight, thighLength, upperAngle, foreAngle } = rig.size
  // Равные длины бедра и голени. Встречные повороты и понижение таза
  // сохраняют положение и ориентацию опорной стопы в точности.
  rig.hips.position.y = hipHeight - 2 * thighLength * (1 - Math.cos(flex))
  rig.spine.rotation.x = 0.079
  rig.chest.rotation.set(0.029 - 0.008 * breath, 0.046, 0.016)
  rig.neck.rotation.x = -0.079
  rig.head.rotation.set(-0.022 + 0.006 * breath, test ? 0.68 : -0.046, -0.016)
  for (const limb of rig.sides) {
    const { sign, shoulder, upperArm, foreArm, hand, upperLeg, lowerLeg, foot } = limb
    shoulder.rotation.z = sign * (-clavicleAngle + 0.009 * breath)
    upperArm.rotation.set(
      0.081 + sign * 0.055 + 0.014 * breath,
      0,
      sign * (upperAngle + clavicleAngle - armAngle),
      'XZY',
    )
    // В исходной позе руки разведены. Сгибаем локоть вокруг поперечной оси руки.
    foreArm.rotation.set(0, 0, sign * armAngle)
    foreArm.rotateX(test ? -1.49 : -0.41 + sign * 0.042)
    foreArm.rotateZ(-sign * (armAngle + upperAngle - foreAngle))
    hand.rotation.set(-0.06, sign * 0.19, -sign * 0.042)
    const raised = test && sign === 1
    upperLeg.rotation.x = raised ? -0.92 : -flex
    lowerLeg.rotation.x = raised ? 1.39 : 2 * flex
    foot.rotation.x = raised ? -0.24 : -flex
  }
}
