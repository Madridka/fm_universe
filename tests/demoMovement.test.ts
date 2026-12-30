import { expect, test } from 'bun:test'
import { Vector3 } from 'three'

import { CameraManager } from '@/game/camera/CameraManager'
import { pitch } from '@/game/config/pitch.config'
import { DemoMovement } from '@/game/player/animations/DemoMovement'
import { playerStart } from '@/game/player/player.config'

const start = new Vector3(playerStart.x, 0, playerStart.z)

test('Прямой проход синхронен с шагом при разном FPS и замедлении', () => {
  const demo = new DemoMovement()
  const position = start.clone()
  const forward = new Vector3(Math.sin(playerStart.yaw), 0, Math.cos(playerStart.yaw))
  for (const fps of [30, 60, 120, 180]) {
    for (const rate of [0, 0.1, 0.25, 0.5, 1, 1.5, 2]) {
      for (let i = 0; i < fps; i++) demo.advance(position, playerStart.yaw, (8 * rate) / fps)
      const expected = start.clone().addScaledVector(forward, 8 * rate)
      expect(position.distanceTo(expected)).toBeLessThan(1e-9)
      expect(demo.distance).toBeCloseTo(8 * rate, 9)
      expect(demo.finished).toBe(false)
      demo.reset(position)
      expect(position.equals(start)).toBe(true)
    }
  }
})

test('Остановка на границе без бокового скольжения, разворот и повтор прохода', () => {
  const demo = new DemoMovement()
  const position = start.clone()
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2, playerStart.yaw]) {
    demo.advance(position, yaw, 200)
    expect(demo.finished).toBe(true)
    const finish = position.clone()
    const direction = new Vector3(Math.sin(yaw), 0, Math.cos(yaw))
    expect(finish.distanceTo(start.clone().addScaledVector(direction, demo.distance))).toBeLessThan(
      1e-9,
    )
    expect(
      Math.min(pitch.length / 2 - Math.abs(position.x), pitch.width / 2 - Math.abs(position.z)),
    ).toBeCloseTo(1, 8)
    demo.advance(position, yaw, 0.1)
    expect(position.equals(finish)).toBe(true)
    demo.turn()
    demo.advance(position, yaw + Math.PI, 1)
    expect(demo.finished).toBe(false)
    expect(position.distanceTo(finish)).toBeCloseTo(1, 9)
    demo.reset(position)
    expect(position.equals(start)).toBe(true)
    expect(demo.distance).toBe(0)
  }
  demo.advance(position, 0, 3)
  demo.clear()
  demo.advance(position, 0, 4)
  demo.reset(position)
  expect(position.z).toBe(3)
})

/** Подготавливает окружение сценария. */
const setup = () => {
  const canvas = Object.assign(new EventTarget(), {
    style: {},
    ownerDocument: new EventTarget(),
  }) as unknown as HTMLCanvasElement
  const player = { position: start.clone(), height: 1.85, yaw: playerStart.yaw }
  const manager = new CameraManager(canvas, player, { ...player, width: 17 })
  manager.resize(1440, 900, 354)
  return manager
}

test('Слежение догоняет игрока без изменения ракурса даже после тестовой сцены', () => {
  const manager = setup()
  const { camera } = manager
  const offset = new Vector3(7, 0, -8)
  for (const index of [4, 5]) {
    manager.select(index)
    if (index === 5) manager.inspect('feet')
    const before = camera.clone()
    const moved = start.clone().add(offset)
    manager.track(moved, false)
    manager.update()
    expect(camera.position.distanceTo(before.position)).toBeLessThan(1e-8)
    const restore = manager.saveView()
    manager.test('Free')
    restore()
    manager.track(moved, true)
    manager.update()
    expect(camera.position.distanceTo(before.position.clone().add(offset))).toBeLessThan(1e-8)
    expect(camera.quaternion.angleTo(before.quaternion)).toBeLessThan(1e-6)
    manager.track(start, true)
    manager.update()
    expect(camera.position.distanceTo(before.position)).toBeLessThan(1e-8)
  }
  manager.dispose()
})

test('Общий план неподвижен, новый ракурс ориентируется на фактическую позицию', () => {
  const manager = setup()
  const { camera } = manager
  const before = camera.position.clone()
  const moved = start.clone().add(new Vector3(0, 0, 15))
  manager.track(moved, true)
  expect(camera.position.equals(before)).toBe(true)
  manager.select(5)
  manager.inspect('left')
  const side = camera.position.clone()
  manager.track(start, false)
  manager.inspect('left')
  expect(camera.position.distanceTo(side.add(start).sub(moved))).toBeLessThan(1e-8)
  manager.dispose()
})
