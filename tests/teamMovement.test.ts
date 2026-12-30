import { expect, test } from 'bun:test'

import { pitch } from '@/game/config/pitch.config'
import { testPlacement, testPlayer } from '@/game/diagnostics/TestSquad'
import { movementAngle } from '@/game/movement/PlayerMotion'
import { TeamMovement } from '@/game/movement/TeamMovement'
import { PlayerAnimation } from '@/game/player/animations/PlayerAnimation'
import { createRig } from '@/game/player/PlayerSkeleton'

import type { TeamMode } from '@/game/movement/TeamMovement'
import type { PlayerAnimationState } from '@/game/player/animations/AnimationView'

const slots = Array.from({ length: 22 }, (_, i) => testPlacement(i))
const seed = 231
const modes: TeamMode[] = ['idle', 'warmup', 'run', 'mixed', 'defense']

for (const mode of modes) {
  test(`Две 4-3-3 · ${mode} · участки на поле, дистанция и движение вратарей`, () => {
    const team = new TeamMovement(slots, seed)
    team.reset(mode)
    const frames = [1 / 30, 1 / 120, 1 / 60, 1 / 16]
    const ranges = slots.map(() => ({ minX: 0, maxX: 0, radius: 0 }))
    let margin = Infinity
    let separation = Infinity
    let drift = 0
    for (let frame = 0; frame < 800; frame++) {
      team.tick(frames[frame % frames.length])
      for (let i = 0; i < slots.length; i++) {
        const { positionX: x, positionZ: z } = team.motors[i].state
        const dx = x - slots[i].x
        const dz = z - slots[i].z
        const range = ranges[i]
        range.minX = Math.min(range.minX, dx)
        range.maxX = Math.max(range.maxX, dx)
        range.radius = Math.max(range.radius, Math.hypot(dx, dz))
        margin = Math.min(margin, pitch.length / 2 - Math.abs(x), pitch.width / 2 - Math.abs(z))
        if (mode === 'defense') {
          const shift = team.motors[0].state.positionZ - slots[0].z
          const expected = slots[i].goalkeeper ? shift * (1.9 / 3.2) : shift
          drift = Math.max(drift, Math.abs(dx), Math.abs(dz - expected))
        }
        for (let j = 0; j < i; j++) {
          const other = team.motors[j].state
          separation = Math.min(separation, Math.hypot(x - other.positionX, z - other.positionZ))
        }
      }
    }
    expect(margin).toBeGreaterThanOrEqual(1)
    expect(separation).toBeGreaterThan(1.5)
    if (mode === 'defense') expect(drift).toBeLessThan(1e-6)
    for (const [i, { radius, minX, maxX }] of ranges.entries()) {
      expect(radius).toBeLessThan(slots[i].goalkeeper ? 2 : 4)
      if (mode === 'idle') expect(radius).toBe(0)
      else if (mode !== 'mixed' || slots[i].goalkeeper) expect(radius).toBeGreaterThan(1)
      if (mode === 'run') {
        expect(minX).toBeLessThan(-1)
        expect(maxX).toBeGreaterThan(1)
      }
    }
  })
}

test('Seed задаёт разные старты и воспроизводит разминку при повторе, паузе и смене FPS', () => {
  /** Получает очередную выборку. */
  const sample = (team: TeamMovement, fps: number) => {
    team.reset('warmup')
    const starts = new Set<number>()
    const path = []
    const moving = new Set<number>()
    for (let frame = 1; frame <= fps * 8; frame++) {
      team.tick(1 / fps)
      for (const [i, motor] of team.motors.entries()) {
        if (!motor.currentSpeed || moving.has(i)) continue
        starts.add(frame)
        moving.add(i)
      }
      if (frame % fps === 0) path.push(team.motors.map(({ state }) => ({ ...state })))
    }
    expect(starts.size).toBeGreaterThan(1)
    expect(moving.size).toBe(22)
    team.paused = true
    team.tick(1)
    expect(team.motors.map(({ state }) => state)).toEqual(path.at(-1))
    return path
  }
  const team = new TeamMovement(slots, seed)
  const first = sample(team, 30)
  expect(sample(team, 60)).toEqual(first)
  expect(sample(new TeamMovement(slots, seed), 30)).toEqual(first)
  expect(sample(new TeamMovement(slots, seed + 1), 30)).not.toEqual(first)
})

test('22 контроллера сохраняют скорость, индивидуальные фазы и разные состояния в одной сцене', () => {
  const team = new TeamMovement(slots, seed)
  const players = slots.map((_, i) => {
    const { config, playerSeed } = testPlayer(i, seed)
    return new PlayerAnimation(createRig(config.appearance), playerSeed)
  })
  const expected: Record<TeamMode, PlayerAnimationState[]> = {
    idle: ['idle'],
    warmup: ['walk', 'jog'],
    run: ['run'],
    mixed: ['idle', 'walk', 'run', 'sprint', 'strafeLeft', 'strafeRight'],
    defense: ['defensiveIdle', 'strafeLeft', 'strafeRight'],
  }
  const dt = 1 / 20
  let phases: number[] | undefined
  for (const mode of modes) {
    team.reset(mode)
    for (const player of players) player.resetForMotion()
    phases ??= players.map(player => player.phase)
    expect(new Set(phases).size).toBe(22)
    expect(players.map(player => player.phase)).toEqual(phases)
    let together = false
    let speedError = 0
    const seen = new Set<PlayerAnimationState>()
    for (let i = 0; i < 120; i++) {
      team.tick(dt)
      const frame = new Set<PlayerAnimationState>()
      for (const [index, player] of players.entries()) {
        const { state, currentSpeed } = team.motors[index]
        player.update({
          ...state,
          deltaTime: dt,
          speed: currentSpeed,
          movementAngle: movementAngle(state),
          lookAngle: undefined,
        })
        speedError = Math.max(speedError, Math.abs(player.speed - currentSpeed))
        seen.add(player.state)
        frame.add(player.state)
      }
      together ||= expected[mode].every(state => frame.has(state))
    }
    expect(speedError).toBeLessThan(1e-8)
    expect([...seen]).toEqual(expect.arrayContaining(expected[mode]))
    if (mode === 'idle') expect([...seen]).toEqual(['idle'])
    if (mode === 'mixed') expect(together).toBe(true)
  }
  for (const player of players) player.dispose()
})
