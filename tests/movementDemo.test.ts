import { expect, test } from 'bun:test'
import { Group } from 'three'
import type { CameraManager } from '../src/game/camera/CameraManager'
import { movementShortcuts } from '../src/game/core/MovementShortcuts'
import { ShortcutRegistry } from '../src/game/core/Shortcuts'
import type { Diagnostics } from '../src/game/diagnostics/Diagnostics'
import { MovementDemo } from '../src/game/diagnostics/MovementDemo'
import type { TestSquad } from '../src/game/diagnostics/TestSquad'
import { PlayerAnimation } from '../src/game/player/animations/PlayerAnimation'
import { FootballPlayer } from '../src/game/player/FootballPlayer'
import { playerConfig } from '../src/game/player/player.config'
import { createRig } from '../src/game/player/PlayerSkeleton'

// Тот же переход от снимка к скелету без WebGL и холста для атласов формы.
function playerWithoutTextures(seed: number) {
  const group = new Group()
  const animation = new PlayerAnimation(createRig(playerConfig.appearance), seed)
  return {
    group,
    position: group.position,
    animation,
    update: animation.update.bind(animation),
    applyMotion: FootballPlayer.prototype.applyMotion,
  } as unknown as FootballPlayer
}

test('Мировой снимок задаёт координаты без повторного разгона и пересчитывает направление на точку', () => {
  const player = playerWithoutTextures(7)
  const lookPoint = { x: 6, z: 4 }
  const state = {
    positionX: 2,
    positionZ: 0,
    velocityX: -3,
    velocityZ: 4,
    acceleration: 3,
    turnRate: 0,
    facingAngle: 0,
    defensive: false,
    lookPoint,
  }
  for (let i = 0; i < 90; i++) player.applyMotion(state, 1 / 60)
  expect(player.position.toArray()).toEqual([2, 0, 0])
  expect(player.animation.speed).toBe(5)
  expect(player.animation.direction).toBe('forwardRight')
  expect(player.animation.lookAngle).toBeCloseTo(Math.PI / 4, 5)
  lookPoint.x = -2
  for (let i = 0; i < 90; i++) player.applyMotion(state, 1 / 60)
  expect(player.animation.lookAngle).toBeCloseTo(-Math.PI / 4, 5)
  player.animation.dispose()
})

test('Контекст движения меняет справку и сохраняет фазу при смене камеры и игрока', () => {
  const root = new Group()
  const cameras = { movement() {}, trackMovement() {} } as unknown as CameraManager
  const players = Array.from({ length: 22 }, (_, i) => playerWithoutTextures(i))
  const demo = (count: number) =>
    new MovementDemo(
      { root, activePlayers: players.slice(0, count).values() } as TestSquad,
      cameras,
      231,
    )
  const tools = { movement: demo(1) }
  const registry = new ShortcutRegistry(movementShortcuts(tools as Diagnostics))
  const keys = () => registry.hints().map((item) => item.keys.join('+'))
  expect(keys()).toEqual(
    expect.arrayContaining(['W', 'A', 'S', 'D', 'Shift', 'Q', 'E', 'P', 'Shift+P', 'Esc']),
  )
  expect(keys()).not.toContain('7')
  tools.movement.command({ type: 'route', value: 'square' })
  expect(keys()).not.toContain('D')
  tools.movement.dispose()
  expect(root.children).toHaveLength(0)
  const team = (tools.movement = demo(22))
  expect(keys()).toEqual(expect.arrayContaining(['7', '←', '→']))
  expect(keys()).not.toContain('E')
  team.command({ type: 'team', value: 'defense' })
  for (let i = 0; i < 90; i++) team.update(1 / 60)
  expect(team.snapshot().active).toBe(22)
  const before = team.snapshot()
  team.command({ type: 'pause' })
  team.command({ type: 'camera', value: 'close' })
  team.command({ type: 'select', value: 10 })
  team.update(0.1)
  expect(team.current).toBe(players[10])
  team.command({ type: 'select', value: 0 })
  expect(team.snapshot()).toMatchObject({
    phase: before.phase,
    x: before.x,
    z: before.z,
    paused: true,
  })
  team.command({ type: 'home' })
  expect(team.snapshot()).toMatchObject({ state: 'defensiveIdle', facing: 90, paused: true })
  team.dispose()
  expect(root.children).toHaveLength(0)
  for (const player of players) player.animation.dispose()
})
