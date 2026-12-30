import { MotionMarkers } from '@/game/diagnostics/MotionMarkers'
import { testPlacement } from '@/game/diagnostics/TestSquad'
import { MovementPlayground } from '@/game/movement/MovementPlayground'
import { movementAngle, wrapAngle } from '@/game/movement/PlayerMotion'
import { TeamMovement } from '@/game/movement/TeamMovement'

import animationRu from '@/locales/ru/animation.json'
import equipmentRu from '@/locales/ru/equipment.json'
import laboratoryRu from '@/locales/ru/laboratory.json'
import playerRu from '@/locales/ru/player.json'
import sceneRu from '@/locales/ru/scene.json'

import type { CameraManager, MovementView } from '@/game/camera/CameraManager'
import type { TestSquad } from '@/game/diagnostics/TestSquad'
import type { FacingMode, Route } from '@/game/movement/MovementPlayground'
import type { TeamMode } from '@/game/movement/TeamMovement'
import type { PlayerAnimationState } from '@/game/player/animations/AnimationView'

export const gazeModes = {
  idle: sceneRu.freeGaze,
  forward: sceneRu.alongBodyAxis,
  angle: sceneRu.pitchAngle,
  point: sceneRu.pointOnPitch,
  moving: sceneRu.movingPoint,
}
type GazeMode = keyof typeof gazeModes
export const settings = {
  speed: [animationRu.speed, animationRu.mSAlt, 0.5, 10, 0.1],
  maxSpeed: [sceneRu.maximum, animationRu.mSAlt, 1, 10, 0.1],
  strafeSpeed: [sceneRu.sideways, animationRu.mSAlt, 0.5, 4, 0.1],
  backpedalSpeed: [sceneRu.backward, animationRu.mSAlt, 0.5, 3, 0.1],
  acceleration: [sceneRu.acceleration, laboratoryRu.mS, 1, 10, 0.5],
  deceleration: [sceneRu.braking, laboratoryRu.mS, 1, 12, 0.5],
  turnSpeed: [sceneRu.turning, sceneRu.s, 45, 360, 15],
} as const
type Setting = keyof typeof settings
export type MovementCommand =
  | { type: 'pause' | 'repeat' | 'home' | 'stop' | 'stance' | 'arrows' | 'exit' }
  | { type: 'camera'; value: MovementView }
  | { type: 'route'; value: Route | 'manual' }
  | { type: 'team'; value: TeamMode }
  | { type: 'mode'; value: FacingMode }
  | { type: 'gaze'; value: GazeMode }
  | { type: 'select' | 'turn' | 'face' | 'look' | 'x' | 'z'; value: number }
  | { type: 'setting'; key: Setting; value: number }

const radian = Math.PI / 180

// Связывает демонстрационный источник с временными моделями нагрузочной сцены.
// Камера и маркеры только читают результат последнего такта.
export class MovementDemo {
  readonly single?: MovementPlayground
  readonly team?: TeamMovement
  private readonly players
  private readonly motors
  private readonly markers
  private readonly names
  private index = 0
  get selected() {
    return this.index
  }
  private view: MovementView
  private arrows = false
  private gaze: GazeMode = 'idle'
  private angle = 0
  private point = { x: 0, z: 0 }
  private movingPoint = { x: 0, z: 0 }
  private time = 0
  private ms = 0
  private sum = 0
  private samples = 0
  private lastSample = 0

  constructor(
    squad: TestSquad,
    private cameras: CameraManager,
    private seed: number,
  ) {
    this.players = Array.from(squad.activePlayers)
    if (this.players.length === 22) {
      const slots = this.players.map((_, i) => testPlacement(i))
      this.names = slots.map(({ number, goalkeeper }, i) =>
        [
          i < 11 ? 'А' : 'Б',
          '№' + number,
          goalkeeper ? playerRu.goalkeeper : equipmentRu.outfield,
        ].join(' · '),
      )
      this.team = new TeamMovement(slots, seed)
      this.motors = this.team.motors
      this.view = 'all'
    } else {
      this.single = new MovementPlayground()
      this.single.start('manual')
      this.motors = [this.single]
      this.view = 'back'
    }
    this.markers = new MotionMarkers(!!this.team)
    squad.root.add(this.markers)
    this.reset()
    this.cameras.movement(this.view, this.current)
  }

  get current() {
    return this.players[this.selected]
  }

  private get paused() {
    return this.single?.paused ?? this.team?.paused ?? false
  }

  /** Возвращает исходные параметры режима. */
  private reset() {
    this.time = this.sum = this.ms = this.samples = this.lastSample = 0
    for (const [i, player] of this.players.entries()) {
      const { state } = this.motors[i]
      player.animation.resetForMotion(state.facingAngle, state.defensive)
      player.applyMotion(state, 0)
    }
    this.track()
  }

  /** Обновляет отслеживаемый показатель. */
  private track() {
    this.markers.show(
      this.motors[this.selected].state,
      this.current.animation.lookAngle,
      this.arrows,
    )
    this.cameras.trackMovement(this.current, this.arrows)
  }

  /** Передаёт команду контроллеру выбранного режима. */
  command(command: MovementCommand) {
    const { single, team } = this
    switch (command.type) {
      case 'camera':
        this.view = command.value
        this.cameras.movement(this.view, this.current)
        break
      case 'select':
        if (!this.players[command.value]) return
        this.index = command.value
        this.cameras.movement(this.view, this.current)
        break
      case 'arrows':
        this.arrows = !this.arrows
        break
      case 'team':
        team?.reset(command.value)
        this.reset()
        break
      case 'route':
        single?.start(command.value)
        this.reset()
        break
      case 'pause':
        if (team) team.paused = !team.paused
        if (single?.finished) {
          single.repeat()
          this.reset()
        } else if (single?.paused) single.play()
        else single?.pause()
        break
      case 'repeat':
      case 'home':
        if (command.type === 'repeat') single?.repeat()
        else single?.home()
        team?.reset(team.mode, command.type === 'home')
        this.reset()
        break
      case 'stop':
        single?.stop()
        break
      case 'mode':
        if (single) single.mode = command.value
        break
      case 'stance':
        if (single) single.defensive = !single.defensive
        break
      case 'turn':
        single?.turnBy(command.value * radian)
        break
      case 'face':
        single?.face(command.value * radian)
        break
      case 'gaze':
        this.gaze = command.value
        break
      case 'look':
        this.angle = command.value
        break
      case 'x':
      case 'z':
        this.point[command.type] = command.value
        break
      case 'setting':
        if (single && Number.isFinite(command.value)) {
          const [, , min, max] = settings[command.key]
          const value = Math.min(max, Math.max(min, command.value))
          single[command.key] = command.key === 'turnSpeed' ? value * radian : value
        }
        break
    }
    this.track()
  }

  /** Обновляет состояние текущего кадра. */
  update(dt: number) {
    if (this.paused || dt <= 0) return false
    this.time += dt
    if (this.single) {
      this.single.tick(dt)
      const { state } = this.single
      // Контрольная цель движется поперёк линии взгляда перед игроком.
      if (this.gaze === 'moving') {
        const offset = 5 * Math.sin(this.time * 1.15)
        const x = Math.sin(state.facingAngle)
        const z = Math.cos(state.facingAngle)
        this.movingPoint.x = state.positionX + 4 * x + offset * z
        this.movingPoint.z = state.positionZ + 4 * z - offset * x
      }
      state.lookPoint =
        this.gaze === 'point' ? this.point : this.gaze === 'moving' ? this.movingPoint : undefined
      state.lookAngle =
        this.gaze === 'angle'
          ? this.angle * radian
          : this.gaze === 'forward'
            ? state.facingAngle
            : undefined
    } else this.team?.tick(dt)

    const start = performance.now()
    for (let i = 0; i < this.players.length; i++)
      this.players[i].applyMotion(this.motors[i].state, dt)
    this.sum += performance.now() - start
    this.samples++
    if (start - this.lastSample >= 250) {
      this.ms = this.sum / this.samples
      this.sum = this.samples = 0
      this.lastSample = start
    }
    this.track()
    return true
  }

  /** Снимает состояние для интерфейса. */
  snapshot() {
    const { single, current, team } = this
    const motor = this.motors[this.selected]
    const { state } = motor
    const direction = movementAngle(state)
    const count: Partial<Record<PlayerAnimationState, number>> = {}
    for (const player of this.players) {
      const key = player.animation.state
      count[key] = (count[key] ?? 0) + 1
    }
    return {
      seed: this.seed,
      selected: this.selected,
      names: this.names,
      team: team?.mode,
      camera: this.view,
      paused: this.paused,
      arrows: this.arrows,
      finished: single?.finished,
      single: single && {
        route: single.route,
        mode: single.mode,
        defensive: single.defensive,
        gaze: this.gaze,
        angle: this.angle,
        facingTarget: single.facingTarget / radian,
        point: { ...this.point },
        settings: {
          speed: single.speed,
          maxSpeed: single.maxSpeed,
          strafeSpeed: single.strafeSpeed,
          backpedalSpeed: single.backpedalSpeed,
          acceleration: single.acceleration,
          deceleration: single.deceleration,
          turnSpeed: single.turnSpeed / radian,
        },
      },
      phase: current.animation.phase,
      state: current.animation.state,
      sector: current.animation.direction,
      speed: motor.currentSpeed,
      target: motor.targetSpeed,
      acceleration: state.acceleration,
      movement: direction / radian,
      facing: state.facingAngle / radian,
      look: wrapAngle(current.animation.lookAngle) / radian,
      relative: wrapAngle(direction - state.facingAngle) / radian,
      x: state.positionX,
      z: state.positionZ,
      active: this.paused ? 0 : this.players.length,
      totalMs: this.paused ? 0 : this.ms,
      averageMs: this.paused ? 0 : this.ms / this.players.length,
      count,
    }
  }

  /** Освобождает ресурсы экземпляра при завершении работы. */
  dispose() {
    this.single?.keys.clear()
    this.markers.dispose()
  }
}

export type MovementSnapshot = ReturnType<MovementDemo['snapshot']>
