import { pitch } from '@/game/config/pitch.config'
import { DemoMotor } from '@/game/movement/DemoMotor'
import { wrapAngle } from '@/game/movement/PlayerMotion'

import controlsRu from '@/locales/ru/controls.json'
import sceneRu from '@/locales/ru/scene.json'

export const routes = {
  straight: sceneRu.straightRun,
  circle: sceneRu.circleRun,
  square: sceneRu.squareRun,
  zigzag: sceneRu.zigzag,
  shuttle: sceneRu.shuttleRun,
  stop: sceneRu.accelerateAndStop,
  strafe: sceneRu.sidestep,
  backpedal: controlsRu.backpedal,
  turn: sceneRu.value180Turn,
  defense: sceneRu.defendAPoint,
} as const

export type Route = keyof typeof routes
export type FacingMode = 'free' | 'locked' | 'auto'
type Path = Exclude<Route, 'turn' | 'circle'>
type Point = readonly [number, number]

// Первый узел — старт. На углах и в концах отрезков игрок тормозит,
// поворачивается на месте и только затем начинает следующий отрезок.
const paths: Record<Path, readonly Point[]> = {
  straight: [
    [12, -24],
    [12, 24],
  ],
  square: [
    [-9, -9],
    [-9, 9],
    [9, 9],
    [9, -9],
    [-9, -9],
  ],
  zigzag: [
    [10, -20],
    [18, -12],
    [10, -4],
    [18, 4],
    [10, 12],
    [18, 20],
  ],
  shuttle: [
    [-8, -12],
    [-8, 0],
    [-8, -12],
    [-8, 12],
    [-8, -12],
  ],
  stop: [
    [-12, -20],
    [-12, 0],
    [-12, 20],
  ],
  strafe: [
    [-6, 6],
    [6, 6],
    [-6, 6],
    [0, 6],
  ],
  backpedal: [
    [6, 14],
    [6, -10],
  ],
  defense: [
    [0, -6],
    [4, -6],
    [-4, -6],
    [0, -6],
  ],
}

const radius = pitch.circleRadius
const startX = radius + 0.6
const arrival = 0.005

export class MovementPlayground extends DemoMotor {
  readonly keys = new Set<string>()
  route: Route | 'manual' = 'manual'
  mode: FacingMode = 'locked'
  speed = 5
  strafeSpeed = 3
  backpedalSpeed = 2
  defensive = false
  paused = false
  finished = false
  private targetFacing = 0
  private waypoint = 1
  private wait = 0
  private sweep = 0

  constructor() {
    super(startX, 0)
  }

  get facingTarget() {
    return this.targetFacing
  }

  /** Начинает выбранный сценарий. */
  start(route: Route | 'manual') {
    this.route = route
    this.home()
    this.play()
  }

  /** Приостанавливает продвижение текущего сценария. */
  pause() {
    this.keys.clear()
    this.paused = true
  }

  /** Запускает воспроизведение выбранного движения. */
  play() {
    if (this.finished) this.home()
    this.paused = false
  }

  /** Останавливает активный сценарий. */
  stop() {
    this.keys.clear()
    this.halt()
    this.finished = true
    this.paused = false
  }

  /** Повторяет выбранный сценарий с начала. */
  repeat() {
    this.start(this.route)
  }

  /** Ставит демонстрацию на паузу и возвращает игрока в начало маршрута. */
  home() {
    const { route } = this
    this.pause()
    this.finished = false
    this.waypoint = 1
    this.sweep = this.wait = this.targetFacing = 0
    this.state.defensive = this.defensive || route === 'defense'
    if (route === 'manual' || route === 'turn') this.reset(startX)
    else if (route === 'circle') this.reset(-radius)
    else {
      const [[x, z], [nextX, nextZ]] = paths[route]
      const yaw = this.isForward(route) ? Math.atan2(nextX - x, nextZ - z) : 0
      this.reset(x, z, yaw)
    }
  }

  /** Изменяет ориентацию на заданный угол. */
  turnBy(radians: number) {
    this.face(this.targetFacing + radians)
  }

  /** Задаёт абсолютное направление корпуса в радианах, игнорируя нечисловой ввод. */
  face(absoluteRadians: number) {
    if (Number.isFinite(absoluteRadians)) this.targetFacing = wrapAngle(absoluteRadians)
  }

  /** Обновляет состояние за прошедшее время. */
  tick(dt: number) {
    if (this.paused || !(dt > 0) || !Number.isFinite(dt)) return
    const s = this.state
    s.defensive = this.defensive || this.route === 'defense'
    if (this.finished) {
      this.halt()
      return
    }
    // Подшаги нужны только для наведения и торможения. Визуализация
    // получает один итоговый снимок и средние производные за весь такт.
    const before = this.currentSpeed
    const count = Math.min(120, Math.ceil(dt * 120))
    const step = dt / count
    let turn = 0
    for (let i = 0; i < count && !this.finished; i++) {
      if (this.route === 'manual') this.manual(step)
      else if (this.route === 'circle') this.circle(step)
      else if (this.route === 'turn') {
        this.update(step, 0, 0, Math.PI)
        this.finished = Math.abs(wrapAngle(Math.PI - s.facingAngle)) < 1e-8
      } else this.path(step, this.route)
      turn += s.turnRate * step
    }
    s.acceleration = (this.currentSpeed - before) / dt
    s.turnRate = turn / dt
  }

  /** Обрабатывает ручное управление. */
  private manual(dt: number) {
    const { keys, mode, state } = this
    const x = Number(keys.has('KeyA')) - Number(keys.has('KeyD'))
    const z = Number(keys.has('KeyW')) - Number(keys.has('KeyS'))
    const yaw = Number(keys.has('KeyQ')) - Number(keys.has('KeyE'))
    // atan2 берёт только направление, длина диагонали не влияет на скорость.
    const course = Math.atan2(x, z) + (mode === 'locked' ? state.facingAngle : 0)
    if (yaw) this.face(state.facingAngle + yaw * this.turnSpeed * dt)
    else if (mode === 'auto' && (x || z)) this.face(course)
    const shift = keys.has('ShiftLeft') || keys.has('ShiftRight')
    let speed = shift ? this.maxSpeed : this.speed
    if (mode !== 'auto') {
      // Плавно меняем предел при повороте относительно мирового курса.
      const forward = Math.cos(course - state.facingAngle)
      const weight = Math.min(1, Math.abs(forward) * Math.SQRT2)
      const factor = shift ? 1 : 2 / 3
      const lateral = Math.min(speed, this.strafeSpeed * factor)
      const longitudinal = forward < 0 ? Math.min(speed, this.backpedalSpeed * factor) : speed
      speed = lateral + (longitudinal - lateral) * weight
    }
    this.update(dt, course, x || z ? speed : 0, this.targetFacing)
  }

  /** Строит круговую траекторию. */
  private circle(dt: number) {
    const { positionX: x, positionZ: z } = this.state
    const angle = Math.atan2(z, -x)
    const remaining = (2 * Math.PI - this.sweep) * radius
    const speed = Math.min(this.speed, radius * this.turnSpeed)
    // Касательная в конце подшага и малая поправка к радиусу. Длина
    // пройденной дуги определяется реальным перемещением, а не таймером.
    const course =
      angle + (this.currentSpeed * dt) / radius + Math.atan2(Math.hypot(x, z) - radius, 1)
    this.update(dt, course, remaining < arrival ? 0 : speed, course, remaining)
    this.sweep += wrapAngle(Math.atan2(this.state.positionZ, -this.state.positionX) - angle)
    this.finished = remaining < arrival && !this.currentSpeed
  }

  /** Определяет движение вперёд относительно корпуса. */
  private isForward(route: Path) {
    return route !== 'strafe' && route !== 'backpedal' && route !== 'defense'
  }

  /** Определяет траекторию перемещения. */
  private path(dt: number, route: Path) {
    const { positionX: x, positionZ: z, facingAngle } = this.state
    if (this.wait > 0) {
      this.wait -= dt
      this.update(dt, facingAngle, 0, facingAngle)
      return
    }
    const [targetX, targetZ] = paths[route][this.waypoint]
    const dx = targetX - x
    const dz = targetZ - z
    const distance = Math.hypot(dx, dz)
    const course = distance < arrival ? facingAngle : Math.atan2(dx, dz)
    const forward = this.isForward(route)
    const facing = forward ? course : route === 'defense' ? Math.atan2(-x, -z) : 0
    const turning = forward && Math.abs(wrapAngle(facing - facingAngle)) > 1e-5
    let speed = this.speed
    if (!forward)
      speed = Math.min(speed, route === 'backpedal' ? this.backpedalSpeed : this.strafeSpeed)
    this.update(dt, course, distance < arrival || turning ? 0 : speed, facing, distance)
    if (distance < arrival && !this.currentSpeed) {
      this.finished = ++this.waypoint >= paths[route].length
      if (route === 'stop') this.wait = 1.5
    }
  }
}
