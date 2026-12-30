import { expect, test } from 'bun:test'
import { Vector3 } from 'three'

import { CameraManager, movementViews } from '@/game/camera/CameraManager'
import { testCameraNames } from '@/game/config/camera.config'
import { pitch } from '@/game/config/pitch.config'
import { stadium } from '@/game/config/stadium.config'
import { testPlayer } from '@/game/diagnostics/TestSquad'

import type { MovementView } from '@/game/camera/CameraManager'

/** Подготавливает окружение сценария. */
const setup = () => {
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
  /** Определяет попадание в область видимости. */
  const inView = (point: Vector3) => {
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

test('В движении ракурсы следуют за выбранным игроком, включая переход через ±180°', () => {
  const { manager, camera, players } = setup()
  manager.resize(1280, 720, 350)
  const angles = { front: 0, side: Math.PI / 2, back: Math.PI }
  for (const view of Object.keys(angles) as (keyof typeof angles)[]) {
    const player = players[0]
    manager.movement(view, player)
    for (const yaw of [Math.PI - 0.01, -Math.PI + 0.01, -1, 0]) {
      player.position.z += 0.25
      player.yaw = yaw
      manager.trackMovement(player)
      manager.update()
      const direction = camera.position.clone().sub(player.position).setY(0).normalize()
      const angle = yaw + angles[view]
      expect(direction.distanceTo(new Vector3(Math.sin(angle), 0, Math.cos(angle)))).toBeLessThan(
        1e-6,
      )
    }
    const previous = camera.position.clone()
    manager.reset()
    expect(camera.position.distanceTo(previous)).toBeLessThan(1e-6)
  }
  manager.dispose()
})

test('Панель движения не закрывает фигуру и крайние точки поля на общих планах', () => {
  const { manager, camera, players } = setup()
  const player = players[10]
  for (const [width, height, right, bottom] of [
    [1440, 900, 354, 0],
    [390, 844, 0, 425],
    [768, 1024, 354, 0],
  ]) {
    manager.resize(width, height, right, bottom)
    /** Определяет видимость элемента. */
    const visible = (point: Vector3) => {
      point.project(camera)
      const x = ((1 + point.x) * width) / 2
      const y = ((1 - point.y) * height) / 2
      expect(x).toBeGreaterThan(0)
      expect(x).toBeLessThan(width - right)
      expect(y).toBeGreaterThan(0)
      expect(y).toBeLessThan(height - bottom)
    }
    for (const view of Object.keys(movementViews) as MovementView[]) {
      manager.movement(view, player)
      player.position.x *= -1
      manager.trackMovement(player)
      manager.update()
      camera.updateMatrixWorld()
      visible(player.position.clone().setY(player.height))
      visible(player.position.clone().setY(view === 'close' ? player.height / 2 : 0))
      if (view === 'front' || view === 'side' || view === 'back') {
        for (const z of [-0.44, 0.44]) {
          visible(
            new Vector3(0, 0, z * player.height)
              .applyAxisAngle(camera.up, player.yaw)
              .add(player.position),
          )
        }
        const initial = camera.clone()
        manager.trackMovement(player, true)
        camera.updateMatrixWorld()
        for (let i = 0; i < 16; i++) {
          const a = (Math.PI * i) / 8
          visible(new Vector3(1.65 * Math.sin(a), 0.02, 1.65 * Math.cos(a)).add(player.position))
        }
        manager.trackMovement(player, false)
        expect(camera.position.distanceTo(initial.position)).toBeLessThan(1e-6)
        expect(camera.projectionMatrix.equals(initial.projectionMatrix)).toBe(true)
      }
      if (view === 'all' || view === 'tactical') {
        for (const x of [-pitch.length / 2, pitch.length / 2]) {
          for (const z of [-pitch.width / 2, pitch.width / 2]) {
            visible(new Vector3(x, 0, z))
            visible(new Vector3(x, 2.2, z))
          }
        }
      }
    }
  }
  manager.dispose()
})

test('Свободная камера сохраняет ручной ракурс при движении, выход возвращает портрет', () => {
  const { manager, camera, players } = setup()
  manager.resize(1440, 900, 354)
  manager.select(5)
  manager.inspect('torso')
  const portrait = camera.clone()
  const restore = manager.saveView()
  const player = players[21]
  manager.movement('free', player)
  camera.position.copy(player.position).add(new Vector3(5, 2, 1))
  manager.update()
  const previous = camera.clone()
  const delta = new Vector3(-1, 0, 1.25)
  player.position.add(delta)
  player.yaw += Math.PI
  manager.trackMovement(player)
  manager.update()
  expect(camera.position.distanceTo(previous.position.add(delta))).toBeLessThan(1e-6)
  expect(camera.quaternion.angleTo(previous.quaternion)).toBeLessThan(1e-6)
  manager.movement('close', players[4])
  restore()
  manager.trackMovement(players[4])
  manager.update()
  expect(camera.position.distanceTo(portrait.position)).toBeLessThan(1e-6)
  expect(camera.quaternion.angleTo(portrait.quaternion)).toBeLessThan(1e-6)
  expect(camera.projectionMatrix.equals(portrait.projectionMatrix)).toBe(true)
  manager.dispose()
})
