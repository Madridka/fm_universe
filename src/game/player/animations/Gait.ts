import { MathUtils } from 'three'

import { seededRandom } from '@/game/player/appearance'

import type { PlayerAnimationState } from '@/game/player/animations/AnimationView'

/** Выбирает стиль движения. */
export const motionStyle = (seed: number) => {
  const random = seededRandom((seed ^ 0x517cc1b7) >>> 0)
  return {
    cadence: 0.96 + random() * 0.08,
    lift: 0.94 + random() * 0.12,
    arms: 0.91 + random() * 0.18,
    twist: 0.9 + random() * 0.2,
    elbow: random() * 0.12 - 0.06,
    breath: 3.4 + random() * 1.3,
    depth: 0.85 + random() * 0.3,
    offset: random() * 27,
    glance: 4.5 + random() * 2.5,
    phase: random(),
  }
}

export type MotionStyle = ReturnType<typeof motionStyle>

// Цикл от контакта левой до следующего контакта левой. Углы в радианах,
// линейные величины в долях длины ноги (кроме скорости в м/с).
export const walk = {
  speed: 1.5,
  cycles: 1.01,
  stance: 0.6,
  landing: 0.43,
  strike: -0.23,
  push: 0.68,
  recovery: 0.83,
  clearance: 0.072,
  reach: 0.47,
  lean: 0.035,
  twist: 0.075,
  arms: 0.31,
  elbow: 0.42,
  load: 0.034,
  moving: 1,
  running: 0,
  alive: 1,
}
const jog = {
  speed: 3,
  cycles: 1.39,
  stance: 0.39,
  landing: 0.4,
  strike: -0.08,
  push: 0.83,
  recovery: 1.01,
  clearance: 0.155,
  reach: 0.45,
  lean: 0.085,
  twist: 0.09,
  arms: 0.42,
  elbow: 1.22,
  load: 0.106,
  moving: 1,
  running: 1,
  alive: 1,
}
const run = {
  speed: 5,
  cycles: 1.62,
  stance: 0.29,
  landing: 0.37,
  strike: 0.015,
  push: 0.92,
  recovery: 1.17,
  clearance: 0.27,
  reach: 0.47,
  lean: 0.145,
  twist: 0.115,
  arms: 0.62,
  elbow: 1.36,
  load: 0.105,
  moving: 1,
  running: 1,
  alive: 1,
}
const sprint = {
  speed: 8,
  cycles: 1.98,
  stance: 0.216,
  landing: 0.33,
  strike: 0.1,
  push: 1.04,
  recovery: 1.32,
  clearance: 0.38,
  reach: 0.5,
  lean: 0.205,
  twist: 0.135,
  arms: 0.83,
  elbow: 1.44,
  load: 0.09,
  moving: 1,
  running: 1,
  alive: 1,
}
export const idle = { ...walk, speed: 0, moving: 0 }
const rest = { ...idle, alive: 0 }
const maximum = { ...sprint, speed: 10, cycles: 2.2, stance: 0.193, landing: 0.315 }
export type Gait = typeof walk
const keys = Object.keys(walk) as (keyof Gait)[]

/** Смешивает параметры походки. */
export const mixGait = (out: Gait, a: Gait, b: Gait, weight: number) => {
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]
    out[key] = MathUtils.lerp(a[key], b[key], weight)
  }
}

/** Вычисляет фазу шага по циклу походки. */
export const sampleGait = (out: Gait, speed: number, disabled = false): PlayerAnimationState => {
  if (speed <= 0) {
    Object.assign(out, disabled ? rest : idle)
    return disabled ? 'static' : 'idle'
  }
  if (speed <= walk.speed) {
    Object.assign(out, walk)
    out.speed = speed
    out.cycles *= Math.sqrt(speed / walk.speed)
    out.moving = Math.min(1, Math.sqrt(speed / walk.speed))
    return 'walk'
  }
  const a = speed < 3 ? walk : speed < 5 ? jog : speed < 8 ? run : sprint
  const b = speed < 3 ? jog : speed < 5 ? run : speed < 8 ? sprint : maximum
  mixGait(out, a, b, (speed - a.speed) / (b.speed - a.speed))
  return speed < 2.25 ? 'walk' : speed < 4 ? 'jog' : speed < 6.5 ? 'run' : 'sprint'
}

// Смешиваем параметры шага до IK. Приставной шаг короче и шире,
// при движении спиной приземляемся на носок, а отрываем пятку последней.
// Доли — квадраты локальных компонент единичного вектора движения.
/** Согласует шаг со скоростью. */
export const adaptGait = (out: Gait, side: number, forward: number, pivot: number) => {
  const lateral = side ** 2
  const backward = Math.min(0, forward) ** 2
  const amount = lateral + backward
  if (amount > 0 && out.speed > 0) {
    /** Интерполирует значения. */
    const mix = (base: number, shuffle: number, retreat: number) =>
      base * (1 - amount) + shuffle * lateral + retreat * backward
    const tempo = Math.min(1.48, Math.sqrt(out.speed / 2))
    const cycles = 1.68 * tempo
    out.cycles = mix(out.cycles, cycles, 1.56 * tempo)
    out.stance = mix(
      out.stance,
      Math.min(0.56, (0.34 * cycles) / out.speed),
      Math.min(0.58, (0.56 * 1.56 * tempo) / out.speed),
    )
    out.running = mix(out.running, 0.28, 0.26)
    out.landing = mix(out.landing, 0.5, 0.47)
    out.strike = mix(out.strike, 0, 0.17)
    out.push = mix(out.push, 0.085, -0.085)
    out.recovery = mix(out.recovery, 0.13, 0.04)
    out.clearance = mix(out.clearance, 0.072, 0.107)
    out.lean = mix(out.lean, 0.095, 0.036)
    out.twist = mix(out.twist, 0.038, -0.055)
    out.arms = mix(out.arms, 0.13, -0.24)
    out.elbow = mix(out.elbow, 0.68, 0.79)
    out.load = mix(out.load, 0.093, 0.073)
  }
  if (!pivot) return
  // Переступание использует ту же фазу, но не добавляет пройденный путь.
  out.reach *= Math.min(1, out.moving / pivot)
  out.moving = Math.max(out.moving, pivot)
  out.cycles = Math.max(out.cycles, 1.78 * Math.sqrt(pivot))
  out.stance = MathUtils.lerp(out.stance, 0.5, pivot)
  out.strike *= 1 - pivot
  out.push *= 1 - pivot
  out.recovery *= 1 - pivot
  out.arms *= 1 - 0.65 * pivot
}
