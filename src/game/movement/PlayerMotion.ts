// Снимок на конец такта. Метры, секунды, радианы от +Z к +X.
// Источник определяет траекторию. Скорость и курс всегда следуют из вектора.
export interface PlayerMotion {
  positionX: number
  positionZ: number
  velocityX: number
  velocityZ: number
  facingAngle: number
  acceleration: number // продольное ускорение со знаком
  turnRate: number // фактическая угловая скорость корпуса
  defensive: boolean
  lookAngle?: number
  lookPoint?: { x: number; z: number }
}

/** Вычисляет направление взгляда. */
export const lookAngle = (motion: PlayerMotion) => {
  const point = motion.lookPoint
  if (!point) return motion.lookAngle
  const x = point.x - motion.positionX
  const z = point.z - motion.positionZ
  return x || z ? Math.atan2(x, z) : motion.facingAngle
}

/** Приводит угол к одному обороту. */
export const wrapAngle = (radians: number) => {
  return Math.atan2(Math.sin(radians), Math.cos(radians))
}

/** Определяет скорость перемещения. */
export const motionSpeed = (motion: PlayerMotion) => {
  return Math.hypot(motion.velocityX, motion.velocityZ)
}

/** Вычисляет угол перемещения. */
export const movementAngle = (motion: PlayerMotion) => {
  return motion.velocityX || motion.velocityZ
    ? Math.atan2(motion.velocityX, motion.velocityZ)
    : motion.facingAngle
}
