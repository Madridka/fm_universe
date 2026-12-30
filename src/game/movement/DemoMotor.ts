import { pitch } from '@/game/config/pitch.config'
import { motionSpeed, movementAngle, wrapAngle } from '@/game/movement/PlayerMotion'

import type { PlayerMotion } from '@/game/movement/PlayerMotion'

// Оставляем по метру для выноса ноги за проекцию центра.
const halfX = pitch.length / 2 - 1
const halfZ = pitch.width / 2 - 1

/** Ограничивает величину диапазоном. */
const clamp = (value: number, limit: number) => {
  return Math.max(-limit, Math.min(value, limit))
}

/** Рассчитывает расстояние до границы. */
const toEdge = (position: number, direction: number, limit: number) => {
  if (Math.abs(direction) < 1e-10) return Infinity
  return (Math.sign(direction) * limit - position) / direction
}

// Источник движения только для демонстраций. При воспроизведении внешних
// снимков симулятора этот расчёт не нужен.
export class DemoMotor {
  readonly state: PlayerMotion
  maxSpeed = 8
  acceleration = 4
  deceleration = 6
  turnSpeed = Math.PI
  targetSpeed = 0

  constructor(x = 0, z = 0, yaw = 0) {
    this.state = {
      positionX: clamp(x, halfX),
      positionZ: clamp(z, halfZ),
      velocityX: 0,
      velocityZ: 0,
      facingAngle: wrapAngle(yaw),
      acceleration: 0,
      turnRate: 0,
      defensive: false,
    }
  }

  get currentSpeed() {
    return motionSpeed(this.state)
  }

  /** Возвращает исходные параметры режима. */
  reset(x = 0, z = 0, yaw = 0) {
    this.state.positionX = clamp(x, halfX)
    this.state.positionZ = clamp(z, halfZ)
    this.state.facingAngle = wrapAngle(yaw)
    this.halt()
  }

  /** Останавливает активное движение. */
  protected halt() {
    const s = this.state
    this.targetSpeed = s.velocityX = s.velocityZ = s.acceleration = s.turnRate = 0
  }

  // v·dt + v²/(2b) <= d. При замедлении за такт до достижения v
  // игрок проходит дополнительно до b·dt²/2. Оставляем этот запас.
  /** Определяет скорость с учётом оставшегося пути торможения. */
  private speedToStop(distance: number, dt: number, before: number) {
    const b = Math.max(0.01, this.deceleration)
    const limit = Math.sqrt((b * dt) ** 2 + 2 * b * distance) - b * dt
    // Запас 5% такта на разницу между дугой пути и хордой подшага.
    return before > limit ? Math.max(0, Math.sqrt(2 * b * distance) - 1.05 * b * dt) : limit
  }

  /** Обновляет состояние текущего кадра. */
  update(dt: number, course: number, speed: number, facing: number, stopDistance = Infinity) {
    if (!(dt > 0) || !Number.isFinite(dt + course + speed + facing)) return
    const s = this.state
    const before = this.currentSpeed
    const turnLimit = Math.max(0, this.turnSpeed) * dt
    const turn = clamp(wrapAngle(facing - s.facingAngle), turnLimit)
    s.facingAngle = wrapAngle(s.facingAngle + turn)
    s.turnRate = turn / dt

    // При смене курса на противоположный сначала гасим старую скорость.
    // Обычное руление меняет курс независимо от поворота корпуса.
    const heading = before ? movementAngle(s) : course
    const steer = wrapAngle(course - heading)
    const reverse = Math.abs(steer) > Math.PI / 2 + 1e-6
    const angle = speed > 0 && !reverse ? clamp(steer, turnLimit) : 0
    const dx = Math.sin(heading + angle / 2)
    const dz = Math.cos(heading + angle / 2)
    const remaining = Math.max(
      0,
      Math.min(stopDistance, toEdge(s.positionX, dx, halfX), toEdge(s.positionZ, dz, halfZ)),
    )
    this.targetSpeed = Math.max(
      0,
      Math.min(speed, this.maxSpeed, this.speedToStop(remaining, dt, before)),
    )
    const target = reverse ? 0 : this.targetSpeed
    // При ослаблении торможения на ходу уже может не хватить места.
    // Завершаем отрезок с минимальным замедлением, достаточным для остановки.
    const required = remaining > 0 ? (before * before) / (2 * remaining) : 0
    const rate = Math.max(
      0.01,
      target > before ? this.acceleration : Math.max(this.deceleration, required),
    )
    const duration = Math.min(dt, Math.abs(target - before) / rate)
    let after = before + clamp(target - before, rate * dt)
    const distance = ((before + after) * duration) / 2 + after * (dt - duration)
    // Если повернули к линии уже внутри тормозного пути, обрезаем отрезок.
    if (distance >= remaining || after < 1e-9) after = 0
    s.positionX = clamp(s.positionX + dx * Math.min(distance, remaining), halfX)
    s.positionZ = clamp(s.positionZ + dz * Math.min(distance, remaining), halfZ)
    s.velocityX = Math.sin(heading + angle) * after
    s.velocityZ = Math.cos(heading + angle) * after
    s.acceleration = (after - before) / dt
  }
}
