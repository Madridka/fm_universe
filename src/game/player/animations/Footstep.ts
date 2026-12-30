import { MathUtils, Quaternion, Vector3 } from 'three'

import { ankle, ankleX, ankleZ } from '@/game/player/PlayerSkeleton'

import type { Gait, MotionStyle } from '@/game/player/animations/Gait'
import type { PoseWeights } from '@/game/player/animations/MotionPose'
import type { Limb, PlayerRig } from '@/game/player/PlayerSkeleton'

const { lerp, smoothstep } = MathUtils
const { sin, cos } = Math
const axisX = new Vector3(1, 0, 0)
const axisZ = new Vector3(0, 0, 1)

// Кубик Эрмита. Скорость стопы на границах переноса совпадает
// со скоростью газона относительно игрока в фазе опоры.
/** Формирует дугу. */
const arc = (t: number, a: number, b: number, va: number, vb: number) => {
  return lerp(a, b, t * t * (3 - 2 * t)) + t * (1 - t) * (va * (1 - t) - vb * t)
}

export class Footstep {
  readonly position = new Vector3()
  readonly contact = new Vector3()
  private readonly hip = new Vector3()
  private readonly joint = new Quaternion()
  supported = true
  clearance = 0
  private pitch = 0
  private toe = 0
  private lastAnchor = 0
  private correction = 0
  private locked = false

  // Продольные координаты крайних шипов BootsGeometry относительно лодыжки.
  // При отталкивании учитываем оба звена от лодыжки через плюсну до носка.
  /** Переносит опору с пятки на носок, сохраняя зазор подошвы над газоном в метрах. */
  private roll(limb: Limb, pitch: number, clearance: number, x: number, z: number) {
    const heel = pitch < 0
    const tip = heel ? -0.055 : 0.1905
    const toeZ = heel ? 0 : limb.toe.position.z
    const toeY = heel ? 0 : -limb.toe.position.y
    this.pitch = pitch
    this.toe = -Math.max(0, pitch) * 0.48
    const end = pitch + this.toe
    const height =
      toeY * cos(pitch) + toeZ * sin(pitch) + (ankle - toeY) * cos(end) + (tip - toeZ) * sin(end)
    const forward =
      toeZ * cos(pitch) - toeY * sin(pitch) + (tip - toeZ) * cos(end) - (ankle - toeY) * sin(end)
    this.position.set(x, height + clearance, z + tip - forward)
    this.contact.set(x, clearance, z + (Math.abs(pitch) < 0.001 ? 0.055 : tip))
    this.clearance = clearance
  }

  /** Вычисляет очередную выборку. */
  sample(
    limb: Limb,
    gait: Gait,
    style: MotionStyle,
    phase: number,
    stride: number,
    length: number,
    breadth: number,
    travel: number | null,
    weights: PoseWeights,
  ) {
    const { moving, stance, running, landing } = gait
    const { side, forward, guard, pivot } = weights
    const rest = ankleX + 0.075 * guard
    if (!moving) {
      this.locked = false
      this.correction = 0
      this.supported = true
      this.roll(limb, 0, 0, limb.sign * rest, ankleZ)
      return
    }
    const support = phase <= stance
    this.supported = support
    const swing = support ? 0 : (phase - stance) / (1 - stance)
    // В переносе бедро обходит вторую штанину. На опоре колея постоянна.
    const spread = smoothstep(swing, 0, 0.32) * (1 - smoothstep(swing, 0.4, 0.82))
    const lane = lerp(0.125, 0.093, running) + 0.08 * breadth
    const narrow = lerp(lane, 0.145 + 0.052 * breadth, spread)
    // В поперечном шаге обе стопы проходят одинаковое расстояние на
    // опоре. Сдвиг фаз разводит ноги, затем отстающая нога подтягивается.
    // Для больших углов оставляем зазор между бутсами даже в узкой фазе.
    const lateral = MathUtils.clamp(side * stride * stance, -0.35, 0.35)
    const width = Math.max(
      lerp(rest, lerp(narrow, 0.26, Math.abs(side)), moving),
      0.087 + Math.abs(lateral) * 0.5,
    )
    const x =
      limb.sign * width + lateral * (support ? 0.5 - phase / stance : smoothstep(swing, 0, 1) - 0.5)
    const ahead = landing * stride * stance
    let anchor = ahead - stride * phase
    let pitch: number
    let clearance = 0
    if (support) {
      const t = phase / stance
      pitch =
        gait.strike * (1 - smoothstep(t, 0, 0.24)) +
        gait.push * smoothstep(t, 0.65 - 0.13 * running, 1)
      // Во время смены темпа сохраняем точку опоры, плавно отпускаем
      // ограничение у предела досягаемости или при остановке.
      if (travel !== null && this.locked) {
        const error = this.lastAnchor - travel - anchor
        this.correction = MathUtils.clamp(error, -0.075, 0.075) * smoothstep(moving, 0, 0.85)
      } else this.correction = 0
      this.lastAnchor = anchor + this.correction
    } else {
      if (travel === null) this.correction = 0
      const lift = smoothstep(swing, 0, 0.34)
      const lower = smoothstep(swing, 0.34, 1)
      const recover = smoothstep(swing, 0.28, 0.84)
      pitch = lerp(lerp(gait.push, gait.recovery, lift), gait.strike, recover)
      clearance = length * moving * gait.clearance * style.lift * lift * (1 - lower)
      const back = ahead - stride * stance
      const reach = gait.reach * length * moving
      const distance = (1 - stance) * stride
      const apex = 0.89 - running * 0.04
      // Пятка уходит за таз после отталкивания, затем голень выносится
      // вперёд и уже до приземления начинает двигаться назад.
      const returnPhase = 0.2 - 0.04 * running
      const rear = back - returnPhase * (0.39 - 0.13 * running) * distance
      if (forward < 0) {
        const tangent = -Math.min(distance, 0.65)
        anchor = arc(swing, back, ahead, tangent, tangent)
      } else if (swing < returnPhase)
        anchor = arc(swing / returnPhase, back, rear, -returnPhase * distance, 0)
      else if (swing < apex)
        anchor = arc((swing - returnPhase) / (apex - returnPhase), rear, reach, 0, 0)
      else anchor = arc((swing - apex) / (1 - apex), reach, ahead, 0, -(1 - apex) * distance)
    }
    this.locked = support
    this.roll(
      limb,
      pitch * moving,
      clearance,
      x,
      ankleZ +
        forward * (anchor + this.correction * (1 - smoothstep(swing, 0, 0.55))) -
        limb.sign * pivot * 0.046 * cos(phase * 2 * Math.PI),
    )
  }

  // Достижимая высота таза при фиксированном контакте. Сохраняем
  // небольшой сгиб даже в самой дальней точке шага.
  /** Ограничивает значение допустимым диапазоном. */
  limit(rig: PlayerRig, limb: Limb, moving: number, height: number) {
    const { hips } = rig
    const hip = this.hip.copy(limb.upperLeg.position).applyQuaternion(hips.quaternion)
    hip.x += hips.position.x
    hip.z += hips.position.z
    const dx = this.position.x - hip.x
    const dz = this.position.z - hip.z
    const span = 2 * limb.lowerLeg.position.length() * cos(0.026 + 0.073 * moving)
    const limit = this.position.y - hip.y + Math.sqrt(Math.max(0, span * span - dx * dx - dz * dz))
    // В свободном переносе сначала поднимаем стопу. Если вместо этого
    // опускать таз, на высоких скоростях возникает лишний кивок головы.
    const freedom = smoothstep(this.clearance, 0, 0.03)
    const width = 0.055
    const lift =
      freedom *
      (Math.max(0, height - limit) +
        Math.max(0, width - Math.abs(height - limit)) ** 2 / (4 * width))
    this.position.y += lift
    this.clearance += lift
    return limit + lift
  }

  /** Рассчитывает положение сегментов конечности. */
  solve({ hips }: PlayerRig, limb: Limb) {
    const { upperLeg, lowerLeg, foot, toe } = limb
    const { joint, hip, position } = this
    const x = position.x - hip.x
    const down = hips.position.y + hip.y - position.y
    const z = position.z - hip.z
    const plane = Math.atan2(x, down)
    const aim = -Math.atan2(z, Math.hypot(x, down))
    const segment = lowerLeg.position
    const bind = Math.atan2(segment.x, -segment.y)
    const bend = Math.acos(Math.min(1, Math.hypot(x, down, z) / (2 * segment.length())))
    // Угол колена всегда положительный. В системе привязки голень
    // слегка отведена наружу, поэтому сгибаем вокруг развёрнутой оси.
    upperLeg.rotation.set(aim - bend, 0, plane, 'ZXY')
    upperLeg.quaternion.multiply(joint.setFromAxisAngle(axisZ, -bind))
    lowerLeg.rotation.set(2 * bend, 0, bind, 'ZXY')
    lowerLeg.quaternion.multiply(joint)
    foot.quaternion
      .copy(upperLeg.quaternion)
      .multiply(lowerLeg.quaternion)
      .invert()
      .multiply(joint.setFromAxisAngle(axisX, this.pitch))
    upperLeg.quaternion.premultiply(joint.copy(hips.quaternion).invert())
    toe.rotation.x = this.toe
  }
}
