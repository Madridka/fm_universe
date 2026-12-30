import { DemoMotor } from '@/game/movement/DemoMotor'
import { wrapAngle } from '@/game/movement/PlayerMotion'
import { seededRandom } from '@/game/player/appearance'

import controlsRu from '@/locales/ru/controls.json'
import sceneRu from '@/locales/ru/scene.json'

export const teamModes = {
  idle: controlsRu.idle,
  warmup: sceneRu.warmUp,
  run: sceneRu.synchronousRun,
  mixed: sceneRu.mixedActivity,
  defense: sceneRu.defensiveShift,
}
export type TeamMode = keyof typeof teamModes
type Slot = { x: number; z: number; yaw: number; goalkeeper: boolean }
const activities = ['idle', 'walk', 'run', 'strafe', 'sprint'] as const

// Каждый отрезок ограничен окрестностью исходного места в 4-3-3.
// Время старта и угол разминки не зависят от частоты кадров или прошлых запусков.
export class TeamMovement {
  private readonly lanes
  readonly motors
  private time = 0
  mode: TeamMode = 'mixed'
  paused = false

  constructor(slots: Slot[], seed: number) {
    const random = seededRandom(seed)
    this.lanes = slots.map(({ x, z, yaw, goalkeeper }, i) => ({
      x,
      z,
      yaw,
      goalkeeper,
      motor: new DemoMotor(x, z, yaw),
      delay: random() * 1.15,
      path: yaw + (random() - 0.5) * 1.35,
      pace: 1.6 + random() * 1.7,
      activity: activities[(i % 11) % activities.length],
      sign: 1,
      wait: 0,
    }))
    this.motors = this.lanes.map(lane => lane.motor)
  }

  /** Возвращает исходные параметры режима. */
  reset(mode = this.mode, paused = false) {
    this.time = 0
    this.mode = mode
    this.paused = paused
    for (const lane of this.lanes) {
      lane.sign = 1
      lane.wait = 0
      lane.motor.reset(lane.x, lane.z, lane.yaw)
      lane.motor.state.defensive = mode === 'defense'
    }
  }

  /** Обновляет состояние за прошедшее время. */
  tick(dt: number) {
    if (this.paused || this.mode === 'idle' || !Number.isFinite(dt)) return
    while (dt > 1e-10) {
      const step = Math.min(dt, 1 / 60)
      this.advance(step)
      dt -= step
    }
  }

  /** Продвигает состояние на заданный интервал времени. */
  private advance(dt: number) {
    this.time += dt
    const defense = this.mode === 'defense'
    const mixed = this.mode === 'mixed'
    for (const lane of this.lanes) {
      const { motor, yaw, goalkeeper, activity } = lane
      const { state } = motor
      const lateral =
        defense || (mixed && activity === 'strafe') || (goalkeeper && this.mode !== 'run')
      state.defensive = lateral
      if (!defense && (this.time < lane.delay || (mixed && !goalkeeper && activity === 'idle')))
        continue
      if (lane.wait > 0) {
        lane.wait -= dt
        motor.update(dt, yaw, 0, state.facingAngle)
        continue
      }

      // Смещение по ширине в общих осях для обеих команд. У вратарей
      // короткий отрезок вдоль линии ворот или в пределах вратарской.
      const axis = lateral ? 0 : this.mode === 'warmup' ? lane.path : yaw
      const radius = goalkeeper ? (lateral ? 1.9 : 1.25) : lateral ? 3.2 : 3.9
      const dx = lane.x + Math.sin(axis) * lane.sign * radius - state.positionX
      const dz = lane.z + Math.cos(axis) * lane.sign * radius - state.positionZ
      const distance = Math.hypot(dx, dz)
      const factor = defense && goalkeeper ? 1.9 / 3.2 : 1
      const arrived = distance < 0.06 * factor
      const direction = arrived ? state.facingAngle : Math.atan2(dx, dz)
      const facing = lateral ? yaw : direction
      const sprint = mixed && !goalkeeper && activity === 'sprint'
      let speed = 5
      if (defense) speed = 2.4 * factor
      else if (goalkeeper) speed = 1.3
      else if (lateral) speed = 2.4
      else if (this.mode === 'warmup') speed = lane.pace
      else if (mixed && activity === 'walk') speed = 1.45
      else if (sprint) speed = 7
      motor.acceleration = sprint ? 7 : 4 * factor
      motor.deceleration = 6 * factor
      const turning = Math.abs(wrapAngle(facing - state.facingAngle)) > 0.2
      motor.update(dt, direction, turning || arrived ? 0 : speed, facing, distance)
      if (arrived && !motor.currentSpeed) {
        lane.sign *= -1
        if (sprint) lane.wait = 1.4
      }
    }
  }
}
