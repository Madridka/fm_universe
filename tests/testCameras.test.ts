import { expect, test } from 'bun:test'
import { Vector3 } from 'three'
import { CameraManager } from '../src/game/camera/CameraManager'
import { testCameraNames } from '../src/game/config/camera.config'
import { pitch } from '../src/game/config/pitch.config'
import { stadium } from '../src/game/config/stadium.config'
import { testPlayer } from '../src/game/diagnostics/TestSquad'

function setup() {
  const canvas = Object.assign(new EventTarget(), {
    style: {},
    ownerDocument: new EventTarget(),
  }) as unknown as HTMLCanvasElement
  const editor = { position: new Vector3(9.75, 0, 0), height: 1.85, yaw: 2.45 }
  const manager = new CameraManager(canvas, editor, { ...editor, width: 17.15 })
  const { camera } = manager
  const players = Array.from({ length: 22 }, (_, i) => {
    const { x, z, yaw, config } = testPlayer(i, 231)
    return { position: new Vector3(x, 0, z), height: config.appearance.height, yaw }
  })
  function inView(point: Vector3) {
    const { x, y, z } = point.clone().project(camera)
    return Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) < 1
  }
  return { manager, camera, players, inView }
}

test('Tactical и All 22 охватывают всю расстановку при разных размерах окна', () => {
  const { manager, camera, players, inView } = setup()
  for (const [width, height] of [
    [1920, 1080],
    [390, 844],
    [2560, 720],
  ]) {
    manager.resize(width, height)
    for (const view of ['Tactical', 'All 22', 'Full stadium'] as const) {
      manager.test(view)
      camera.updateMatrixWorld()
      for (const { position, height } of players) {
        expect(inView(position)).toBe(true)
        expect(inView(position.clone().setY(height + 0.1))).toBe(true)
      }
      for (const x of [-1, 1]) {
        for (const z of [-1, 1]) {
          if (view === 'Tactical') {
            expect(inView(new Vector3((x * pitch.length) / 2, 0, (z * pitch.width) / 2))).toBe(true)
          } else if (view === 'Full stadium') {
            const corner = new Vector3(
              x * (stadium.centerX + stadium.outerRadius),
              stadium.wallHeight,
              z * (stadium.centerZ + stadium.outerRadius),
            )
            expect(inView(corner)).toBe(true)
          }
        }
      }
    }
  }
  manager.dispose()
})

test('Pitch level показывает обоих центральных нападающих вблизи', () => {
  const { manager, camera, players, inView } = setup()
  manager.test('Pitch level')
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    manager.resize(width, height)
    camera.updateMatrixWorld()
    for (const player of [players[0], players[11]]) {
      expect(inView(player.position)).toBe(true)
      const head = player.position.clone().setY(player.height)
      expect(inView(head)).toBe(true)
      if (width > height) {
        expect(head.project(camera).y - player.position.clone().project(camera).y).toBeGreaterThan(
          0.35,
        )
      }
    }
  }
  manager.dispose()
})

test('Character смотрит спереди на фигуру, а смена камер воспроизводит исходные ракурсы', () => {
  const { manager, camera, players, inView } = setup()
  manager.resize(1440, 900)
  for (const player of [players[0], players[11]]) {
    manager.test('Character', player)
    camera.updateMatrixWorld()
    expect(inView(player.position)).toBe(true)
    const head = player.position.clone().setY(player.height)
    expect(inView(head)).toBe(true)
    expect(Math.sign(camera.position.x - player.position.x)).toBe(Math.sign(player.yaw))
    expect(Math.abs(head.project(camera).y)).toBeGreaterThan(0.65)
  }
  for (const name of testCameraNames) {
    manager.test(name, players[0])
    const saved = camera.clone()
    manager.test('Free')
    camera.position.set(6, 3, 5)
    manager.update()
    manager.test(name, players[0])
    expect(manager.name).toBe(name)
    expect(camera.position.distanceTo(saved.position)).toBeLessThan(1e-6)
    expect(camera.quaternion.angleTo(saved.quaternion)).toBeLessThan(1e-6)
    expect(camera.fov).toBeCloseTo(saved.fov, 8)
  }
  manager.dispose()
})

test('Вложенный тест восстанавливает Free и повёрнутый портрет редактора со смещением', () => {
  const { manager, camera } = setup()
  manager.resize(1440, 900, 354)
  manager.select(5)
  manager.inspect('angle')
  manager.focusFace()
  const editor = camera.clone()
  const restoreEditor = manager.saveView()
  manager.resize(1440, 900)
  manager.test('Free')
  camera.position.set(11, 6, 13)
  manager.update()
  const free = camera.clone()
  const restoreFree = manager.saveView()
  manager.test('Tactical')
  manager.test('Pitch level')
  restoreFree()
  manager.update()
  expect(manager.name).toBe('Free')
  expect(camera.position.distanceTo(free.position)).toBeLessThan(1e-6)
  expect(camera.quaternion.angleTo(free.quaternion)).toBeLessThan(1e-6)
  restoreEditor()
  manager.resize(1440, 900, 354)
  manager.update()
  expect(manager.name).toBe('Player Preview')
  expect(camera.position.distanceTo(editor.position)).toBeLessThan(1e-6)
  expect(camera.quaternion.angleTo(editor.quaternion)).toBeLessThan(1e-6)
  expect(camera.projectionMatrix.equals(editor.projectionMatrix)).toBe(true)
  manager.dispose()
})
