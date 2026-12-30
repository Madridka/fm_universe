import { expect, test } from 'bun:test'
import { Quaternion, SkinnedMesh, Vector3 } from 'three'

import { wrapAngle } from '@/game/movement/PlayerMotion'
import { directions } from '@/game/player/animations/AnimationView'
import { PlayerAnimation } from '@/game/player/animations/PlayerAnimation'
import { createBodyGeometry } from '@/game/player/geometry/BodyGeometry'
import { playerConfig } from '@/game/player/player.config'
import { createRig } from '@/game/player/PlayerSkeleton'

const dt = 1 / 60
const deg = Math.PI / 180
const idle = { deltaTime: dt, speed: 0, facingAngle: 0, movementAngle: 0, lookAngle: 0 }

/** Подготавливает участника демонстрации. */
const actor = (seed = 7) => {
  const rig = createRig(playerConfig.appearance)
  const animation = new PlayerAnimation(rig, seed)
  animation.resetForMotion()
  return { rig, animation }
}

test('Восемь направлений относительно корпуса и гистерезис на границах секторов', () => {
  const { animation } = actor()
  const states = [
    'walk',
    'walk',
    'strafeLeft',
    'backpedal',
    'backpedal',
    'backpedal',
    'strafeRight',
    'walk',
  ]
  /** Перемещает выбранный объект. */
  const move = (relative: number) =>
    animation.update({
      ...idle,
      facingAngle: 179 * deg,
      movementAngle: wrapAngle((179 + relative) * deg),
      speed: 1.5,
    })
  for (let i = 0; i < directions.length; i++) {
    move(i * 45)
    expect(animation.direction).toBe(directions[i])
    expect(animation.state).toBe(states[i])
    for (const delta of [21, 24, 22, 26]) {
      move(i * 45 + delta)
      expect(animation.direction).toBe(directions[i])
    }
    move(i * 45 + 29)
    expect(animation.direction).toBe(directions[(i + 1) % directions.length])
  }
})

test('Взгляд удерживает угол при движении, проходит через 180° и подавляет случайные взгляды Idle', () => {
  const { rig, animation } = actor()
  const heading = new Vector3()
  const facingAngle = 169 * deg
  const input = { ...idle, facingAngle, lookAngle: -161 * deg }
  animation.resetForMotion(facingAngle)
  for (let i = 0; i < 720; i++) {
    animation.update(input)
    if (i < 90) continue
    rig.head.getWorldDirection(heading)
    const actual = wrapAngle(facingAngle + Math.atan2(heading.x, heading.z))
    expect(actual).toBeCloseTo(input.lookAngle, 5)
    expect(animation.lookAngle).toBeCloseTo(actual, 6)
  }
  for (let i = 0; i < 120; i++) {
    const prev = animation.lookAngle
    animation.update({ ...input, speed: 2, lookAngle: facingAngle + (i % 2 ? 179 : -179) * deg })
    expect(Math.abs(wrapAngle(animation.lookAngle - prev))).toBeLessThan(5.1 * dt)
  }
  expect(wrapAngle(animation.lookAngle - facingAngle)).toBeCloseTo(65 * deg, 4)
  for (let i = 0; i < 120; i++) {
    animation.update({ ...input, lookAngle: undefined, movementAngle: 0, speed: 2 })
  }
  expect(animation.lookAngle).toBeCloseTo(facingAngle, 5)
})

test('При движении назад без цели взгляда голова остаётся направленной вперёд', () => {
  const { animation } = actor()
  for (let i = 0; i < 120; i++) {
    animation.update({
      deltaTime: dt,
      facingAngle: 0,
      speed: 2,
      movementAngle: Math.PI,
      turnRate: 0,
    })
  }
  expect(animation.lookAngle).toBeCloseTo(0, 6)
})

test('Поворот на месте приподнимает обе стопы, защитная стойка сохраняет опору', () => {
  const { rig, animation } = actor()
  const stand = rig.hips.position.y
  const lifts = [0, 0]
  for (let i = 1; i <= 60; i++) {
    const facingAngle = i * Math.PI * dt
    const moved = animation.update({
      ...idle,
      facingAngle,
      lookAngle: facingAngle,
      turnRate: Math.PI,
    })
    expect(moved).toBe(0)
    expect(rig.root.position.length()).toBe(0)
    expect(animation.support).not.toBe('flight')
    animation.feet.forEach((foot, index) => {
      lifts[index] = Math.max(lifts[index], foot.clearance)
    })
  }
  expect(Math.min(...lifts)).toBeGreaterThan(0.035)
  for (let i = 0; i < 60; i++) animation.update({ ...idle, defensive: true })
  expect(animation.support).toBe('both')
  expect(animation.state).toBe('defensiveIdle')
  expect(animation.feet[0].position.x).toBeGreaterThan(0.22)
  expect(rig.hips.position.y).toBeLessThan(stand - 0.04)
  expect(rig.spine.rotation.x).toBeGreaterThan(0.05)
  for (let i = 0; i < 60; i++) animation.update(idle)
  expect(animation.state).toBe('idle')
  expect(Math.abs(rig.hips.position.y - stand)).toBeLessThan(0.01)
})

test('Индивидуальный ритм и наклон при разгоне не меняют фактическую скорость', () => {
  const fast = actor(99)
  const slow = actor(99)
  const other = actor(101)
  const start = fast.animation.phase
  expect(start).toBe(slow.animation.phase)
  expect(start).not.toBe(other.animation.phase)
  for (let i = 0; i < 60; i++) {
    const input = { ...idle, acceleration: 5, speed: 4.7 }
    expect(fast.animation.update(input)).toBeCloseTo(4.7 * dt, 8)
    expect(other.animation.update(input)).toBeCloseTo(4.7 * dt, 8)
    slow.animation.update({ ...input, acceleration: -5 })
  }
  expect(fast.rig.spine.rotation.x).toBeGreaterThan(slow.rig.spine.rotation.x + 0.08)
  const phase = fast.animation.phase
  expect(fast.animation.update(idle)).toBe(0)
  expect(fast.animation.speed).toBe(0)
  expect(fast.animation.phase).toBe(phase)
  for (let i = 0; i < 60; i++) fast.animation.update(idle)
  expect(fast.animation.support).toBe('both')
  fast.animation.resetForMotion()
  expect(fast.animation.phase).toBe(start)
})

test('Боковые, обратные и диагональные шаги на реальных бутсах без скрещивания и провала в газон', () => {
  const origin = new Quaternion()
  const point = new Vector3()
  for (const height of [1.6, 1.85, 2.05]) {
    const appearance = { ...playerConfig.appearance, height }
    const rig = createRig(appearance)
    const animation = new PlayerAnimation(rig, 17)
    const mesh = new SkinnedMesh(createBodyGeometry(rig, { ...playerConfig, appearance }))
    mesh.add(rig.root)
    mesh.bind(rig.skeleton)
    const { skinIndex } = mesh.geometry.attributes
    const boots = rig.sides.map(({ foot }) =>
      Array.from({ length: skinIndex.count }, (_, i) => i).filter(
        i => skinIndex.getX(i) === foot.index,
      ),
    )
    let minSeparation = Infinity,
      highestContact = 0,
      lowest = Infinity,
      maxBend = 0
    for (const [speed, angle] of [
      [2, 90],
      [3, -90],
      [5, 0],
      [1, 180],
      [2, 180],
      [2, -135],
      [3, 45],
    ]) {
      for (let i = 0; i < 72; i++) {
        animation.update({ ...idle, speed, movementAngle: angle * deg })
        mesh.updateMatrixWorld(true)
        const [left, right] = animation.feet
        minSeparation = Math.min(minSeparation, left.position.x - right.position.x)
        for (let side = 0; side < 2; side++) {
          maxBend = Math.max(maxBend, rig.sides[side].lowerLeg.quaternion.angleTo(origin))
          let floor = Infinity
          for (const vertex of boots[side])
            floor = Math.min(floor, mesh.getVertexPosition(vertex, point).y)
          lowest = Math.min(lowest, floor)
          if (animation.feet[side].supported) highestContact = Math.max(highestContact, floor)
        }
      }
    }
    expect(minSeparation).toBeGreaterThan(0.16)
    expect(maxBend).toBeLessThan(2.6)
    expect(lowest).toBeGreaterThan(-0.00001)
    expect(highestContact).toBeLessThan(0.0005)
    animation.dispose()
    rig.skeleton.dispose()
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
})
