import { pitch } from '@/game/config/pitch.config'

import type { Vector3 } from 'three'

// Оставляем место для выноса ноги за проекцию центра игрока.
const halfLength = pitch.length / 2 - 1
const halfWidth = pitch.width / 2 - 1

/** Определяет расстояние до края. */
const distanceToEdge = (coordinate: number, direction: number, limit: number) => {
  if (Math.abs(direction) < 1e-12) return Infinity
  return (Math.sign(direction) * limit - coordinate) / direction
}

// Только демонстрация. Путь за кадр приходит в метрах из общего такта
// воспроизведения, поэтому замедление и пауза не меняют длину шага.
export class DemoMovement {
  private start?: Vector3
  private travelled = 0
  private stopped = false

  get distance() {
    return this.travelled
  }

  get finished() {
    return this.stopped
  }

  /** Продвигает состояние на заданный интервал времени. */
  advance(position: Vector3, yaw: number, distance: number) {
    if (this.stopped || distance <= 0 || !Number.isFinite(distance)) return
    this.start ??= position.clone()
    // В локальных осях скелета игрок смотрит вдоль +Z.
    const dx = Math.sin(yaw)
    const dz = Math.cos(yaw)
    const remaining = Math.min(
      distanceToEdge(position.x, dx, halfLength),
      distanceToEdge(position.z, dz, halfWidth),
    )
    // Ограничиваем сам отрезок, чтобы не скользить вдоль боковой линии.
    const step = Math.max(0, Math.min(distance, remaining))
    position.x += dx * step
    position.z += dz * step
    this.travelled += step
    this.stopped = distance >= remaining
  }

  /** Изменяет направление корпуса. */
  turn() {
    this.stopped = false
  }

  /** Возвращает исходные параметры режима. */
  reset(position: Vector3) {
    if (this.start) position.copy(this.start)
    this.clear()
  }

  /** Очищает накопленные данные. */
  clear() {
    this.start = undefined
    this.travelled = 0
    this.stopped = false
  }
}
