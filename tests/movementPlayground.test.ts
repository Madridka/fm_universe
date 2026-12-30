import { expect, test } from 'bun:test'

import { pitch } from '@/game/config/pitch.config'
import { DemoMotor } from '@/game/movement/DemoMotor'
import { MovementPlayground, routes } from '@/game/movement/MovementPlayground'
import { movementAngle, wrapAngle } from '@/game/movement/PlayerMotion'

import type { Route } from '@/game/movement/MovementPlayground'

const radian = Math.PI / 180

test('Снижение торможения на ходу сохраняет границы квадрата без скачка скорости', () => {
  const demo = new MovementPlayground()
  demo.speed = demo.maxSpeed = demo.acceleration = 10
  demo.deceleration = 12
  demo.start('square')
  for (let i = 0; i < 60 * 40 && !demo.finished; i++) {
    if (i === 90) demo.deceleration = 1
    demo.tick(1 / 60)
    expect(Math.abs(demo.state.positionX)).toBeLessThanOrEqual(9.001)
    expect(Math.abs(demo.state.positionZ)).toBeLessThanOrEqual(9.001)
    expect(demo.state.acceleration).toBeGreaterThanOrEqual(-12.001)
  }
  expect(demo.finished).toBe(true)
})

test('Ограничение скорости и раздельный разгон и торможение сохраняют путь при разном FPS', () => {
  for (const fps of [30, 60, 120, 180]) {
    const motor = new DemoMotor()
    motor.maxSpeed = 4
    motor.acceleration = 2
    motor.deceleration = 3
    for (let i = 0; i < fps; i++) motor.update(1 / fps, 0, 7, 0)
    expect(motor.targetSpeed).toBe(4)
    expect(motor.currentSpeed).toBeCloseTo(2, 8)
    expect(motor.state.acceleration).toBeCloseTo(2, 8)
    for (let i = 0; i < 2 * fps; i++) motor.update(1 / fps, 0, 7, 0)
    expect(motor.currentSpeed).toBeCloseTo(4, 8)
    expect(motor.state.positionZ).toBeCloseTo(8, 8)
    for (let i = 0; i < fps; i++) motor.update(1 / fps, 0, 0, 0)
    expect(motor.currentSpeed).toBeCloseTo(1, 8)
    expect(motor.state.acceleration).toBeCloseTo(-3, 8)
    for (let i = 0; i < fps; i++) motor.update(1 / fps, 0, 0, 0)
    expect(motor.currentSpeed).toBe(0)
    expect(motor.state.positionZ).toBeCloseTo(8 + 16 / 6, 8)
  }
})

test('Повороты на месте, включая границу ±180°, используют кратчайший путь без смещения', () => {
  const demo = new MovementPlayground()
  demo.turnSpeed = 90 * radian
  const { positionX, positionZ } = demo.state
  for (const degrees of [45, 90, 180]) {
    const before = demo.state.facingAngle
    demo.turnBy(degrees * radian)
    demo.tick(0.25)
    expect(Math.abs(wrapAngle(demo.state.facingAngle - before))).toBeCloseTo(22.5 * radian, 8)
    demo.tick(2)
    expect(wrapAngle(demo.state.facingAngle - before - degrees * radian)).toBeCloseTo(0, 8)
  }
  demo.face(179 * radian)
  demo.tick(2)
  demo.face(-179 * radian)
  demo.tick(1 / 60)
  expect(demo.state.turnRate).toBeCloseTo(demo.turnSpeed, 8)
  demo.tick(1 / 60)
  expect(demo.state.facingAngle).toBeCloseTo(-179 * radian, 8)
  expect(demo.state.positionX).toBe(positionX)
  expect(demo.state.positionZ).toBe(positionZ)
})

test('Восемь направлений относительно корпуса и отдельные пределы скорости без бонуса на диагоналях', () => {
  const demo = new MovementPlayground()
  demo.defensive = true
  demo.backpedalSpeed = 2.4
  demo.strafeSpeed = 3.6
  const directions = ['W', 'WA', 'A', 'AS', 'S', 'SD', 'D', 'DW']
  for (const shift of [false, true]) {
    const forward = shift ? demo.maxSpeed : demo.speed
    const lateral = demo.strafeSpeed * (shift ? 1 : 2 / 3)
    const back = demo.backpedalSpeed * (shift ? 1 : 2 / 3)
    const speeds = [forward, forward, lateral, back, back, back, lateral, forward]
    for (const [i, letters] of directions.entries()) {
      demo.repeat()
      demo.face(0.64)
      demo.tick(0.5)
      for (const letter of letters) demo.keys.add('Key' + letter)
      if (shift) demo.keys.add('ShiftLeft')
      demo.tick(2)
      expect(demo.state.defensive).toBe(true)
      expect(demo.state.facingAngle).toBeCloseTo(0.64, 8)
      const direction = movementAngle(demo.state)
      expect(wrapAngle(direction - 0.64 - (i * Math.PI) / 4)).toBeCloseTo(0, 8)
      expect(demo.currentSpeed).toBeCloseTo(speeds[i], 8)
    }
  }
})

test('Свободное движение, поворот корпуса, авторазворот и резкая смена направления', () => {
  const demo = new MovementPlayground()
  demo.mode = 'free'
  demo.keys.add('KeyW')
  demo.tick(1.5)
  demo.keys.add('KeyQ')
  demo.tick(0.5)
  expect(demo.state.facingAngle).toBeCloseTo(Math.PI / 2, 8)
  expect(movementAngle(demo.state)).toBeCloseTo(0, 8)
  demo.keys.delete('KeyQ')
  demo.keys.add('KeyE')
  demo.tick(0.25)
  expect(demo.state.facingAngle).toBeCloseTo(Math.PI / 4, 8)
  demo.keys.delete('KeyE')
  demo.mode = 'auto'
  demo.tick(1)
  expect(demo.state.facingAngle).toBeCloseTo(0, 8)
  demo.keys.delete('KeyW')
  demo.keys.add('KeyS')
  demo.tick(0.5)
  expect(demo.state.velocityZ).toBeCloseTo(2, 8)
  expect(demo.state.acceleration).toBeCloseTo(-demo.deceleration, 8)
  demo.tick(1)
  expect(demo.state.velocityZ).toBeLessThan(0)
  expect(Math.abs(demo.state.facingAngle)).toBeCloseTo(Math.PI, 8)
  for (let i = 0; i < 20; i++) demo.tick(1)
  expect(demo.currentSpeed).toBe(0)
  expect(demo.state.positionZ).toBeCloseTo(1 - pitch.width / 2, 4)
})

test('Пауза, изменение скорости, остановка, возврат к началу и повтор маршрута', () => {
  const demo = new MovementPlayground()
  demo.start('circle')
  const initial = { ...demo.state }
  demo.tick(2)
  const moved = { ...demo.state }
  demo.pause()
  demo.tick(1)
  expect(demo.state).toEqual(moved)
  demo.play()
  demo.speed = 2
  demo.tick(1)
  expect(demo.currentSpeed).toBeCloseTo(2, 8)
  const stop = demo.state.positionZ
  demo.stop()
  demo.tick(1)
  expect(demo.state.positionZ).toBe(stop)
  expect(demo.currentSpeed).toBe(0)
  demo.home()
  demo.tick(1)
  expect(demo.paused).toBe(true)
  expect(demo.state).toEqual(initial)
  demo.speed = 5
  demo.repeat()
  demo.tick(2)
  expect(demo.state).toEqual(moved)
})

test('Все десять маршрутов завершаются в пределах поля с учётом торможения и угловой скорости', () => {
  const demo = new MovementPlayground()
  const dt = 1 / 30
  for (const route of Object.keys(routes) as Route[]) {
    demo.start(route)
    const s = demo.state
    let distance = 0
    let turn = 0
    let idle = 0
    for (let i = 0; i < 40 / dt && !demo.finished; i++) {
      const { positionX, positionZ, facingAngle } = s
      demo.tick(dt)
      const step = Math.hypot(s.positionX - positionX, s.positionZ - positionZ)
      const angle = Math.abs(wrapAngle(s.facingAngle - facingAngle))
      distance += step
      turn += angle
      if (demo.currentSpeed === 0) idle += dt
      expect(step).toBeLessThanOrEqual(demo.maxSpeed * dt + 1e-8)
      expect(angle).toBeLessThanOrEqual(demo.turnSpeed * dt + 1e-8)
      expect(s.acceleration).toBeGreaterThanOrEqual(-demo.deceleration - 1e-8)
      expect(s.acceleration).toBeLessThanOrEqual(demo.acceleration + 1e-8)
      expect(Math.abs(s.positionX)).toBeLessThan(pitch.length / 2)
      expect(Math.abs(s.positionZ)).toBeLessThan(pitch.width / 2)
      if (route === 'circle') {
        expect(Math.hypot(s.positionX, s.positionZ)).toBeCloseTo(pitch.circleRadius, 3)
      } else if (route === 'defense') {
        expect(s.defensive).toBe(true)
        expect(Math.abs(s.facingAngle - Math.atan2(-s.positionX, -s.positionZ))).toBeLessThan(0.01)
      } else if (route === 'strafe' || route === 'backpedal') {
        expect(s.facingAngle).toBe(0)
        if (route === 'strafe') expect(s.velocityZ).toBeCloseTo(0, 8)
        else expect(s.velocityZ).toBeLessThanOrEqual(0)
      }
    }
    expect(demo.finished).toBe(true)
    expect(demo.currentSpeed).toBe(0)
    if (route === 'turn') {
      expect(distance).toBe(0)
      expect(turn).toBeCloseTo(Math.PI, 8)
    } else expect(distance).toBeGreaterThan(15)
    if (route === 'straight') expect(turn).toBeCloseTo(0, 8)
    if (route === 'stop') expect(idle).toBeGreaterThanOrEqual(1.5)
    if (route === 'circle') expect(distance).toBeCloseTo(2 * Math.PI * pitch.circleRadius, 2)
    if (route === 'square') expect(turn).toBeCloseTo(1.5 * Math.PI, 3)
    if (route === 'shuttle') expect(turn).toBeCloseTo(3 * Math.PI, 3)
  }
})
