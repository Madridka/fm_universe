import { MathUtils } from 'three'
import type { PlayerRig } from '../PlayerSkeleton'
import { stateSpeeds, type AnimationChoice, type PlayerAnimationState } from './AnimationView'
import { idle, mixGait, motionStyle, sampleGait } from './Gait'
import { Locomotion } from './Locomotion'

// Внешний источник уже знает реальную скорость. Положение и поворот
// группы задаёт вызывающий код, углы измеряются от +Z в радианах.
export interface PlayerAnimationInput {
  deltaTime: number
  speed: number
  movementAngle: number
  facingAngle: number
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
  private gaze = 0
  private disposed = false
  private cycle = 0
  private frequency = 0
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

  setState(state: AnimationChoice) {
    this.select(state, state === 'auto' ? this.targetSpeed : stateSpeeds[state])
  }

  setSpeed(speed: number) {
    this.select('auto', MathUtils.clamp(speed, 0, 10))
  }

  private select(choice: AnimationChoice, speed: number) {
    if (this.disposed || !Number.isFinite(speed)) return
    if (choice === this.choice && speed === this.targetSpeed && !this.paused) return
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

  private settle() {
    this.state = this.target
    this.blend = 1
    Object.assign(this.gait, this.to)
  }

  private evaluate(travel: number | null) {
    this.frequency = this.motion.frequency(this.gait, this.style)
    this.motion.pose(
      this.gait,
      this.style,
      this.clock,
      this.cycle,
      2 * this.stepLength,
      travel,
      this.gaze,
    )
  }

  pause() {
    this.paused = true
  }
  resume() {
    this.paused = false
  }

  reset() {
    this.clock = this.cycle = this.gaze = 0
    this.settle()
    this.evaluate(null)
  }

  seek(phase: number) {
    if (!this.paused || !Number.isFinite(phase)) return
    phase = MathUtils.clamp(phase, 0, 1)
    if (this.gait.moving) this.cycle = phase
    else this.clock = (Math.floor(this.clock / this.style.breath) + phase) * this.style.breath
    this.evaluate(null)
  }

  step() {
    return this.paused && !this.disposed ? this.advance(1 / 60) : 0
  }

  update(input: number | PlayerAnimationInput) {
    if (this.paused || this.disposed) return 0
    const dt = typeof input === 'number' ? input : input.deltaTime
    if (!Number.isFinite(dt) || dt <= 0) return 0
    if (typeof input !== 'number') {
      if (
        !Number.isFinite(input.speed) ||
        !Number.isFinite(input.facingAngle - input.movementAngle)
      )
        return 0
      this.choice = 'auto'
      this.target = sampleGait(this.to, MathUtils.clamp(input.speed, 0, 10))
      this.settle()
      const look =
        MathUtils.euclideanModulo(input.facingAngle - input.movementAngle + Math.PI, 2 * Math.PI) -
        Math.PI
      this.gaze = MathUtils.damp(
        this.gaze,
        MathUtils.clamp(look, -0.75, 0.75),
        10,
        Math.min(dt, 0.2),
      )
    }
    return this.advance(Math.min(dt, 0.2))
  }

  // Шаг часов для клипов и демонстрации общий. Дробим только интеграл
  // перехода, а кости вычисляем один раз за кадр.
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

  dispose() {
    this.disposed = true
    this.pause()
  }
}
