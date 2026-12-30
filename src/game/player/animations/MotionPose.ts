import { MathUtils } from 'three'

import { wrapAngle } from '@/game/movement/PlayerMotion'
import { directions } from '@/game/player/animations/AnimationView'

import type { MotionDirection } from '@/game/player/animations/AnimationView'

// Веса локальной позы в системе игрока. Корень скелета остаётся в начале
// координат, а пройденный путь и поворот группы задаёт источник движения.
/** Создаёт нейтральное состояние движения. */
export const neutralMotion = () => {
  return {
    side: 0,
    forward: 1,
    guard: 0,
    pivot: 0,
    effort: 0,
    gaze: 0,
    idleHead: 1,
  }
}

export type PoseWeights = ReturnType<typeof neutralMotion>

const sector = Math.PI / 4
const margin = MathUtils.degToRad(5)

// Для подписи состояния удерживаем сектор с запасом 5° в обе стороны.
// Ноги движутся по непрерывному углу независимо от выбора подписи.
/** Определяет направление по параметрам движения. */
export const directionFor = (angle: number, previous?: MotionDirection) => {
  if (previous) {
    const center = directions.indexOf(previous) * sector
    if (Math.abs(wrapAngle(angle - center)) <= sector / 2 + margin) return previous
  }
  return directions[MathUtils.euclideanModulo(Math.round(angle / sector), directions.length)]
}

const neckLimit = MathUtils.degToRad(65)

/** Направляет голову с учётом ограничений шеи. */
export const aimHead = (pose: PoseWeights, angle: number | undefined, yaw: number, dt: number) => {
  if (angle === undefined) {
    pose.idleHead = MathUtils.damp(pose.idleHead, 1, 8, dt)
    pose.gaze = MathUtils.damp(pose.gaze, 0, 10, dt)
    return
  }
  pose.idleHead = 0
  // Цель проходит за спиной. Не бросаем голову с одного предела на другой
  // при колебаниях около ±π. Сохраняем сторону до выхода из слепой зоны.
  if (Math.abs(angle) > Math.PI - 0.18 && Math.abs(yaw) > 0.1) angle = Math.sign(yaw) * Math.PI
  const target = MathUtils.clamp(angle, -neckLimit, neckLimit)
  const turn = MathUtils.damp(yaw, target, 11, dt) - yaw
  pose.gaze = yaw + MathUtils.clamp(turn, -5 * dt, 5 * dt)
}
