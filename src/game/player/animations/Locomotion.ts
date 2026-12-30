import { MathUtils, Quaternion, Vector3 } from 'three'

import { Footstep } from '@/game/player/animations/Footstep'
import { setStance } from '@/game/player/animations/Poses'
import { armAngle } from '@/game/player/PlayerSkeleton'

import type { Gait, MotionStyle } from '@/game/player/animations/Gait'
import type { PoseWeights } from '@/game/player/animations/MotionPose'
import type { PlayerRig } from '@/game/player/PlayerSkeleton'

const { lerp, smoothstep } = MathUtils
const tau = Math.PI * 2
const axisY = new Vector3(0, 1, 0)

// В каждом окне есть одно событие со своим сдвигом и спокойным
// промежутком по краям. Перемотка воспроизводит тот же жест.
/** Описывает жест управления. */
const gesture = (seconds: number, period: number, duration: number) => {
  const index = Math.floor(seconds / period)
  const start = (period - duration) * (0.5 + 0.41 * Math.sin(index * 2.37 + period))
  const t = (seconds - index * period - start) / duration
  return smoothstep(t, 0, 0.36) * (1 - smoothstep(t, 0.57, 1))
}

/** Плавно ограничивает величину у границы. */
const softLimit = (height: number, limit: number, width: number) => {
  if (!width) return Math.min(height, limit)
  const overlap = Math.max(0, width - Math.abs(height - limit))
  return Math.min(height, limit) - (overlap * overlap) / (4 * width)
}

// Вся кинематика задана в системе игрока, ось +Z направлена вперёд.
// Позиция и ориентация группы в мире не участвуют в расчёте позы.
export class Locomotion {
  readonly feet = [new Footstep(), new Footstep()]
  private readonly neutral
  private readonly orientation = new Quaternion()
  readonly length: number
  blink = 0
  headYaw = 0

  constructor(readonly rig: PlayerRig) {
    setStance(rig, 0)
    this.neutral = rig.skeleton.bones.map(bone => bone.quaternion.clone())
    this.length = 2 * rig.size.thighLength
  }

  /** Определяет частоту повторения цикла. */
  frequency(gait: Gait, style: MotionStyle) {
    if (!gait.moving) return 0
    // Для коротких ног увеличиваем темп, пока длина опоры достижима.
    const natural = gait.cycles * style.cadence * Math.sqrt(0.88 / this.length)
    return Math.max(natural, (gait.speed * gait.stance) / (1.025 * this.length))
  }

  /** Рассчитывает положение суставов для выбранной позы. */
  pose(
    gait: Gait,
    style: MotionStyle,
    time: number,
    phase: number,
    stride: number,
    travel: number | null,
    weights: PoseWeights,
  ) {
    const { rig, feet, length, orientation } = this
    const { hips, spine, chest, neck, head, size, sides } = rig
    const { alive, moving, running } = gait
    const side = Math.abs(weights.side) * moving
    const guard = weights.guard * (1 - 0.8 * moving)
    const spread = 0.19 * guard + 0.155 * side
    const angle = tau * phase
    const idle = (1 - moving) * alive
    const seconds = time + style.offset
    const weight = idle * gesture(seconds, 6.7, 4.1) * Math.cos(Math.floor(seconds / 6.7) * 2.71)
    const breath = (idle + 0.28 * moving) * style.depth * Math.sin(tau * (seconds / style.breath))
    const turn =
      weights.idleHead *
      idle *
      gesture(seconds, style.glance, 1.94) *
      Math.sin(Math.floor(seconds / style.glance) * 2.46 + 1)
    this.blink = alive * gesture(seconds, 3.86, 0.17)

    const swing = moving * Math.cos(angle + 0.34 * running)
    const balance = moving * Math.sin(angle + 0.05 + running * 0.51)
    const yaw = -gait.twist * style.twist * swing
    const roll = 0.009 * weight + 0.026 * balance
    hips.position.x = 0.018 * weight + (0.032 - 0.019 * running) * balance
    hips.rotation.set(0, yaw, roll)

    // При ходьбе таз выше в середине опоры, при беге — в полёте.
    const mid = Math.cos(2 * (angle - Math.PI * gait.stance * 0.85))
    const drop = gait.load + mid * lerp(-0.027, 0.044, running)
    const neutralDrop = 1 - Math.cos(0.035) + 0.004 * Math.abs(weight)
    let height = size.hipHeight - length * (lerp(neutralDrop, drop, moving) + 0.067 * guard)
    for (let i = 0; i < 2; i++) {
      feet[i].sample(
        sides[i],
        gait,
        style,
        (phase + i * 0.5) % 1,
        stride,
        length,
        Math.max(0, size.build.legs - 1),
        travel,
        weights,
      )
      height = softLimit(height, feet[i].limit(rig, sides[i], moving, height), 0.038 * moving)
    }
    hips.position.y = height
    for (let i = 0; i < 2; i++) feet[i].solve(rig, sides[i])

    if (!alive) {
      // Совпадение с исходной стойкой вплоть до локальных кватернионов.
      setStance(rig, 0)
      this.headYaw = 0
      return
    }

    const lean =
      moving * (gait.lean + running * 0.011 * mid + 0.092 * weights.effort) + 0.105 * guard
    const counter = -yaw + moving * 0.024 * Math.sin(angle)
    spine.rotation.set(lean * 0.72, (counter - yaw) * 0.48, -roll - 0.027 * weight)
    chest.rotation.set(lean * 0.28 - 0.009 * breath, (counter - yaw) * 0.52, -0.024 * balance)
    this.headYaw = 0.34 * turn + weights.gaze * alive
    neck.rotation.set(-0.54 * lean, 0.32 * this.headYaw - 0.44 * counter, 0.011 * weight)
    // Гасим наклон и вращение от цепочки таз → шея в системе головы.
    orientation
      .copy(hips.quaternion)
      .multiply(spine.quaternion)
      .multiply(chest.quaternion)
      .multiply(neck.quaternion)
      .invert()
    head.rotation.set(0.014 * turn + 0.035 * moving, this.headYaw, -0.021 * turn, 'YXZ')
    head.quaternion.premultiply(orientation)

    for (let i = 0; i < 2; i++) {
      const { shoulder, upperArm, foreArm, hand, sign } = sides[i]
      const drive = sign * Math.cos(angle + running * 0.96 - 0.08)
      const lift = 0.012 * breath - sign * 0.014 * weight + 0.032 * running * moving * drive
      shoulder.rotation.set(0, sign * moving * running * drive * 0.05, sign * (lift - 0.034))
      const reach =
        0.07 + 0.35 * running + drive * style.arms * gait.arms * (1 + 0.27 * weights.effort)
      const relax = 0.07 + 0.009 * breath + sign * (0.014 * weight + 0.009 * turn)
      upperArm.rotation.set(
        lerp(relax, reach, moving) - lean,
        0,
        sign * (size.upperAngle - armAngle + 0.034 + moving * running * 0.024 + spread) -
          lift * sign +
          weight * 0.016,
        'XZY',
      )
      // При отмахе локоть проходит снаружи проймы, кисть остаётся у бока.
      const back = smoothstep(upperArm.rotation.x, 0.12, 1)
      upperArm.rotation.z += sign * moving * (0.04 + 0.09 * back)
      upperArm.quaternion.premultiply(
        orientation.setFromAxisAngle(axisY, -sign * moving * 0.08 * back),
      )
      const flex = gait.elbow + style.elbow - drive * (0.08 + 0.19 * running)
      foreArm.rotation.set(0, 0, sign * (armAngle - size.carry * (1 - 0.88 * running * moving)))
      foreArm.rotateX(
        -lerp(
          size.elbowFlexion + 0.018 * breath + sign * 0.039 * weight + 0.32 * guard,
          flex,
          moving,
        ),
      )
      foreArm.rotateZ(-sign * armAngle)
      hand.quaternion.copy(this.neutral[hand.index])
      orientation.copy(hand.quaternion)
      hand.rotateZ(sign * armAngle)
      hand.rotateX(-0.075 + 0.055 * sign * Math.sin(angle - 0.27))
      hand.rotateZ(-sign * armAngle)
      hand.quaternion.slerp(orientation, 1 - moving)
    }
  }
}
