import { MathUtils } from 'three'

import { wrapAngle } from '@/game/movement/PlayerMotion'
import { stateSpeeds } from '@/game/player/animations/AnimationView'
import { adaptGait, idle, mixGait, motionStyle, sampleGait } from '@/game/player/animations/Gait'
import { Locomotion } from '@/game/player/animations/Locomotion'
import { aimHead, directionFor, neutralMotion } from '@/game/player/animations/MotionPose'

import type {
  AnimationChoice,
  MotionDirection,
  PlayerAnimationState,
} from '@/game/player/animations/AnimationView'
import type { PlayerRig } from '@/game/player/PlayerSkeleton'

// Внешний источник уже знает реальную скорость. Положение и поворот
// группы задаёт вызывающий код, углы измеряются от +Z в радианах.
export interface PlayerAnimationInput {
  deltaTime: number
  speed: number
  movementAngle: number
  facingAngle: number
  lookAngle?: number
  acceleration?: number
  turnRate?: number
  defensive?: boolean
}

export class PlayerAnimation {
  private style
  private motion
  private readonly gait = { ...idle }
  private readonly from = { ...idle }
  private readonly to = { ...idle }
  private duration = 0
  private elapsed = 0
  private clock = 0
  private readonly weights = neutralMotion()
  private facing = 0
  direction: MotionDirection = 'forward'
  private disposed = false
  private cycle = 0
  private frequency = 0
  private stoppingStride = 0
  choice: AnimationChoice = 'idle'
  state: PlayerAnimationState = 'idle'
  target: PlayerAnimationState = 'idle'
  blend = 1
  paused = false

  constructor(
    rig: PlayerRig,
    private seed: number,
  ) {
    this.style = motionStyle(seed)
    this.motion = new Locomotion(rig)
    this.evaluate(null)
  }

  /** Обновляет привязку модели к скелету. */
  rebind(rig: PlayerRig, seed: number) {
    if (this.motion.rig !== rig) this.motion = new Locomotion(rig)
    if (this.seed !== seed) this.style = motionStyle(seed)
    this.seed = seed
    this.evaluate(null)
  }

  get phase() {
    if (!this.gait.alive) return 0
    return this.gait.moving ? this.cycle : (this.clock / this.style.breath) % 1
  }
  get speed() {
    return this.gait.speed
  }
  get lookAngle() {
    return wrapAngle(this.facing + this.motion.headYaw)
  }
  get targetSpeed() {
    return this.to.speed
  }
  get cadence() {
    return this.frequency * 2
  }
  get stepLength() {
    return this.frequency ? this.speed / this.cadence : 0
  }
  get feet() {
    return this.motion.feet
  }
  get support() {
    return this.feet[0].supported
      ? this.feet[1].supported
        ? 'both'
        : 'left'
      : this.feet[1].supported
        ? 'right'
        : 'flight'
  }
  get blink() {
    return this.motion.blink
  }

  /** Переключает состояние анимации. */
  setState(state: AnimationChoice) {
    this.select(state, state === 'auto' ? this.targetSpeed : stateSpeeds[state])
  }

  /** Задаёт целевую скорость движения. */
  setSpeed(speed: number) {
    this.select('auto', MathUtils.clamp(speed, 0, 10))
  }

  /** Устанавливает текущий выбор. */
  private select(choice: AnimationChoice, speed: number) {
    if (this.disposed || !Number.isFinite(speed)) return
    if (choice === this.choice && speed === this.targetSpeed && !this.paused) return
    this.clearMotion()
    this.choice = choice
    this.target = sampleGait(this.to, speed, choice === 'static')
    Object.assign(this.from, this.gait)
    // У стоящего игрока нет собственной фазы опоры. При старте и
    // остановке сводим к нулю амплитуду, сохраняя ритм выбранного бега.
    if (!this.from.moving && this.to.moving) {
      Object.assign(this.from, this.to, { speed: 0, moving: 0, alive: this.gait.alive })
    } else if (this.from.moving && !this.to.moving) {
      Object.assign(this.to, this.from, { speed: 0, moving: 0, alive: this.to.alive })
    }
    this.duration = 0.18 + Math.min(0.21, Math.abs(this.speed - speed) * 0.034)
    this.elapsed = this.blend = 0
    if (this.paused) {
      this.settle()
      this.evaluate(null)
    }
  }

  /** Завершает переход к целевому состоянию. */
  private settle() {
    this.state = this.target
    this.blend = 1
    Object.assign(this.gait, this.to)
  }

  /** Вычисляет состояние для текущей фазы. */
  private evaluate(travel: number | null) {
    this.frequency = this.motion.frequency(this.gait, this.style)
    this.motion.pose(
      this.gait,
      this.style,
      this.clock,
      this.cycle,
      this.stoppingStride || 2 * this.stepLength,
      this.stoppingStride ? null : travel,
      this.weights,
    )
  }

  /** Приостанавливает продвижение текущего сценария. */
  pause() {
    this.paused = true
  }
  /** Продолжает приостановленный сценарий. */
  resume() {
    this.paused = false
  }

  /** Возвращает исходные параметры режима. */
  reset() {
    this.clock = this.cycle = 0
    this.clearMotion()
    this.settle()
    this.evaluate(null)
  }

  /** Сбрасывает состояние перемещения. */
  private clearMotion() {
    Object.assign(this.weights, neutralMotion())
    this.facing = 0
    this.stoppingStride = 0
    this.direction = 'forward'
  }

  /** Подготавливает начальную позу движения. */
  resetForMotion(facingAngle = 0, defensive = false) {
    this.choice = 'auto'
    this.target = defensive ? 'defensiveIdle' : 'idle'
    Object.assign(this.to, idle)
    this.clearMotion()
    this.weights.guard = defensive ? 1 : 0
    this.facing = facingAngle
    this.cycle = this.style.phase
    this.clock = this.style.phase * this.style.breath
    this.settle()
    this.evaluate(null)
    this.resume()
  }

  /** Переносит воспроизведение на заданную фазу. */
  seek(phase: number) {
    if (!this.paused || !Number.isFinite(phase)) return
    phase = MathUtils.clamp(phase, 0, 1)
    if (this.gait.moving) this.cycle = phase
    else this.clock = (Math.floor(this.clock / this.style.breath) + phase) * this.style.breath
    this.evaluate(null)
  }

  /** Продвигает расчёт на один шаг. */
  step() {
    return this.paused && !this.disposed ? this.advance(1 / 60) : 0
  }

  /** Обновляет состояние текущего кадра. */
  update(input: number | PlayerAnimationInput) {
    if (this.paused || this.disposed) return 0
    const delta = typeof input === 'number' ? input : input.deltaTime
    if (!Number.isFinite(delta) || delta <= 0) return 0
    const dt = Math.min(delta, 0.2)
    if (typeof input !== 'number') {
      if (
        !Number.isFinite(input.speed) ||
        !Number.isFinite(input.facingAngle - input.movementAngle) ||
        !Number.isFinite(input.lookAngle ?? 0) ||
        !Number.isFinite(input.acceleration ?? 0) ||
        !Number.isFinite(input.turnRate ?? 0)
      )
        return 0
      this.applyMotion(input, dt)
    }
    return this.advance(dt)
  }

  /** Переносит рассчитанное движение на визуальную модель. */
  private applyMotion(input: PlayerAnimationInput, dt: number) {
    const { facingAngle, movementAngle, defensive, acceleration = 0, turnRate = 0 } = input
    const speed = Math.max(0, input.speed)
    const relative = wrapAngle(movementAngle - facingAngle)
    this.direction = directionFor(speed ? relative : 0, this.speed ? this.direction : undefined)
    this.choice = 'auto'
    this.target = sampleGait(this.to, Math.min(speed, 10))
    this.to.speed = speed
    if (!speed && defensive) this.target = 'defensiveIdle'
    else if (this.direction === 'left') this.target = 'strafeLeft'
    else if (this.direction === 'right') this.target = 'strafeRight'
    else if (this.direction.startsWith('backward')) this.target = 'backpedal'

    // Сглаживаем только позу. Скорость берём из текущего снимка без
    // повторного разгона или торможения и без зависимости от стиля игрока.
    const weights = this.weights
    weights.guard = MathUtils.damp(weights.guard, defensive ? 1 : 0, 12, dt)
    weights.effort = MathUtils.damp(
      weights.effort,
      MathUtils.clamp(acceleration / 5, -1, 1),
      12,
      dt,
    )
    const pivot =
      MathUtils.clamp(turnRate / Math.PI, -1, 1) * (1 - MathUtils.smoothstep(speed, 0, 1))
    weights.pivot = MathUtils.damp(weights.pivot, pivot, 20, dt)
    if (Math.abs(weights.pivot) < 0.001) weights.pivot = 0
    if (!speed && !weights.pivot && (this.speed || this.stoppingStride)) {
      // Даже при мгновенной остановке внешнего источника даём стопам
      // опуститься. Фаза заморожена, скорость и пройденный путь уже нулевые.
      const fade = Math.exp(-16 * dt)
      this.stoppingStride = (this.stoppingStride || 2 * this.stepLength) * fade
      if (this.stoppingStride < 0.005) this.stoppingStride = 0
      else {
        Object.assign(this.to, this.gait)
        this.to.speed = this.to.cycles = 0
        this.to.moving *= fade
      }
    } else {
      this.stoppingStride = 0
      const blend = this.speed && speed ? 1 - Math.exp(-16 * dt) : 1
      weights.side = MathUtils.lerp(weights.side, speed ? Math.sin(relative) : 0, blend)
      weights.forward = MathUtils.lerp(weights.forward, speed ? Math.cos(relative) : 0, blend)
      adaptGait(this.to, weights.side, weights.forward, Math.abs(weights.pivot))
    }
    this.settle()

    this.facing = facingAngle
    // Старый четырёхпольный вызов из 3.1 сохраняет прежний поворот головы.
    // Новый источник передаёт undefined для свободного взгляда.
    const legacy = !(
      'lookAngle' in input ||
      'acceleration' in input ||
      'turnRate' in input ||
      'defensive' in input
    )
    const gaze = legacy
      ? -relative
      : input.lookAngle === undefined
        ? undefined
        : wrapAngle(input.lookAngle - facingAngle)
    aimHead(weights, gaze, this.motion.headYaw, dt)
  }

  // Шаг часов для клипов и демонстрации общий. Дробим только интеграл
  // перехода, а кости вычисляем один раз за кадр.
  /** Продвигает состояние на заданный интервал времени. */
  private advance(dt: number) {
    if (this.blend === 1 && !this.gait.alive) return 0
    this.clock += dt
    let distance = 0
    while (this.blend < 1 && dt > 1e-10) {
      const part = Math.min(dt, 1 / 180, this.duration - this.elapsed)
      this.elapsed += part
      const previousSpeed = this.speed
      const previousFrequency = this.motion.frequency(this.gait, this.style)
      this.blend = MathUtils.smoothstep(this.elapsed, 0, this.duration)
      if (this.elapsed >= this.duration - 1e-10) this.settle()
      else mixGait(this.gait, this.from, this.to, this.blend)
      distance += (part * (previousSpeed + this.speed)) / 2
      this.cycle += (part * (previousFrequency + this.motion.frequency(this.gait, this.style))) / 2
      dt -= part
    }
    distance += dt * this.speed
    this.cycle = (this.cycle + dt * this.motion.frequency(this.gait, this.style)) % 1
    this.evaluate(distance)
    return distance
  }

  /** Освобождает ресурсы экземпляра при завершении работы. */
  dispose() {
    this.disposed = true
    this.pause()
  }
}
