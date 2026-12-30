import { expect, test } from 'bun:test'
import { Vector3 } from 'three'

import { CameraManager, closeUps, directions } from '@/game/camera/CameraManager'

import type { PreviewView } from '@/game/camera/CameraManager'

// OrbitControls регистрирует слушатели, но расчёт проекции не требует WebGL.
/** Формирует предварительный просмотр. */
const preview = () => {
  const canvas = Object.assign(new EventTarget(), {
    style: {},
    ownerDocument: new EventTarget(),
  }) as unknown as HTMLCanvasElement
  const player = { position: new Vector3(9.75, 0, 0), height: 1.85, yaw: 2.45 }
  const team = { ...player, width: 17.15, height: 2.17 }
  const manager = new CameraManager(canvas, player, team)
  return { manager, player, team }
}

test('Быстрые ракурсы и два разворота сохраняют выбранный масштаб и точку осмотра', () => {
  const { manager, player, team } = preview()
  manager.resize(1440, 900, 354)
  manager.select(5)
  const wrist = player.position.clone().add(new Vector3(0.26, 0.9, 0.07))
  for (const view of Object.keys({ ...directions, ...closeUps }) as PreviewView[]) {
    manager.inspect(view, wrist)
    const position = manager.camera.position.clone()
    const direction = manager.camera.getWorldDirection(new Vector3())
    manager.follow({ ...player, yaw: player.yaw + Math.PI }, team)
    expect(manager.camera.position.distanceTo(position)).toBeLessThan(1e-6)
    manager.follow(player, team)
    expect(manager.camera.position.distanceTo(position)).toBeLessThan(1e-6)
    expect(manager.camera.getWorldDirection(new Vector3()).distanceTo(direction)).toBeLessThan(1e-6)
  }
  manager.inspect('front')
  const front = manager.camera.position.clone()
  manager.follow({ ...player, yaw: player.yaw + Math.PI }, team)
  manager.inspect('back')
  expect(manager.camera.position.distanceTo(front)).toBeLessThan(1e-6)
  manager.dispose()
})

test('В Team Preview крайние фигуры остаются в свободной от редактора части экрана', () => {
  const { manager, team } = preview()
  manager.select(6)
  const { camera } = manager
  for (const [width, height, right, bottom] of [
    [1920, 1080, 0, 0],
    [1280, 720, 354, 0],
    [390, 844, 0, 396],
    [1024, 1024, 0, 0],
    [2560, 720, 354, 0],
  ]) {
    manager.resize(width, height, right, bottom)
    expect(camera.position.distanceTo(team.position)).toBeLessThan(30)
    camera.updateMatrixWorld()
    for (const sign of [-1, 1]) {
      for (const y of [0, team.height]) {
        for (const z of [-0.38, 0.38]) {
          const point = new Vector3((sign * team.width) / 2, y, z)
            .applyAxisAngle(camera.up, team.yaw)
            .add(team.position)
            .project(camera)
          const px = ((1 + point.x) * width) / 2
          const py = ((1 - point.y) * height) / 2
          expect(px).toBeGreaterThan(0)
          expect(px).toBeLessThan(width - right)
          expect(py).toBeGreaterThan(0)
          expect(py).toBeLessThan(height - bottom)
        }
      }
    }
  }
  manager.dispose()
})

test('Смена игрока сохраняет направление портрета, сброс возвращает общий план', () => {
  const { manager, player, team } = preview()
  manager.resize(1440, 900)
  manager.select(5)
  manager.focusFace()
  const direction = manager.camera.getWorldDirection(new Vector3())
  const next = { ...player, height: 1.6, position: new Vector3(-2, 0, 6) }
  manager.follow(next, team)
  expect(manager.camera.getWorldDirection(new Vector3()).distanceTo(direction)).toBeLessThan(1e-6)
  const distance = manager.camera.position.distanceTo(next.position)
  manager.reset()
  expect(manager.camera.position.distanceTo(next.position)).toBeGreaterThan(distance)
  for (const [index, title] of [
    'Broadcast',
    'Tactical',
    'Behind Goal',
    'Corner',
    'Free',
  ].entries()) {
    manager.select(index)
    expect(manager.name).toBe(title)
    expect(manager.camera.projectionMatrix.elements.every(Number.isFinite)).toBe(true)
  }
  manager.dispose()
})
