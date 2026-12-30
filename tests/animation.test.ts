import { expect, test } from 'bun:test'
import { Group, Quaternion, SkinnedMesh, Vector3 } from 'three'

import { AnimationMarkers } from '@/game/player/animations/AnimationMarkers'
import { AnimationPreview } from '@/game/player/animations/AnimationPreview'
import { stateSpeeds } from '@/game/player/animations/AnimationView'
import { PlayerAnimation } from '@/game/player/animations/PlayerAnimation'
import { setStance } from '@/game/player/animations/Poses'
import { createBodyGeometry } from '@/game/player/geometry/BodyGeometry'
import { playerConfig } from '@/game/player/player.config'
import { createRig } from '@/game/player/PlayerSkeleton'

import type { PlayerAnimationState } from '@/game/player/animations/AnimationView'

const states = ['walk', 'jog', 'run', 'sprint'] as const
const sequence: PlayerAnimationState[] = [
  'idle',
  ...states,
  'run',
  'jog',
  'walk',
  'idle',
  'sprint',
  'idle',
  'run',
  'static',
]
/** Подготавливает экземпляр для сценария. */
const make = (seed = 7) => new PlayerAnimation(createRig(playerConfig.appearance), seed)

test('Переключения сохраняют фазу, Static полностью восстанавливает утверждённую стойку', () => {
  const rig = createRig(playerConfig.appearance)
  setStance(rig, 0)
  const neutral = rig.skeleton.bones.map(b => ({
    p: b.position.clone(),
    q: b.quaternion.clone(),
  }))
  const controller = new PlayerAnimation(rig, 7)
  const hip = new Vector3()
  for (let repeat = 0; repeat < 4; repeat++) {
    for (const state of sequence) {
      const phase = controller.phase
      controller.setState(state)
      expect(controller.phase).toBe(phase)
      let maxJump = 0
      for (let i = 0; i < 30; i++) {
        hip.copy(rig.hips.position)
        controller.update(1 / 60)
        maxJump = Math.max(maxJump, hip.distanceTo(rig.hips.position))
      }
      expect(maxJump).toBeLessThan(0.04)
      expect(controller.state).toBe(state)
      expect(controller.speed).toBe(stateSpeeds[state])
      expect(controller.blend).toBe(1)
    }
    rig.skeleton.bones.forEach((b, i) => {
      expect(b.position.equals(neutral[i].p)).toBe(true)
      expect(b.quaternion.angleTo(neutral[i].q)).toBeLessThan(1e-7)
    })
    expect(controller.blink).toBe(0)
  }
})

test('Новая команда в середине перехода продолжает текущий шаг и сохраняет скорость', () => {
  const rig = createRig(playerConfig.appearance)
  const animation = new PlayerAnimation(rig, 17)
  animation.setState('walk')
  animation.reset()
  for (const state of ['sprint', 'idle', 'run', 'static', 'jog', 'walk', 'sprint'] as const) {
    const { phase, speed } = animation
    const rotations = rig.skeleton.bones.map(bone => bone.quaternion.clone())
    animation.setState(state)
    expect(animation.phase).toBe(phase)
    expect(animation.speed).toBe(speed)
    expect(animation.target).toBe(state)
    expect(animation.blend).toBe(0)
    const dt = 1 / 180
    expect(animation.update(dt) / dt).toBeCloseTo(speed, 2)
    rig.skeleton.bones.forEach((bone, i) => {
      expect(bone.quaternion.angleTo(rotations[i])).toBeLessThan(0.2)
    })
    animation.update(0.07)
    expect(animation.blend).toBeGreaterThan(0)
    expect(animation.blend).toBeLessThan(1)
  }
  for (let i = 0; i < 30; i++) animation.update(1 / 60)
  expect(animation.state).toBe('sprint')
  expect(animation.speed).toBe(stateSpeeds.sprint)
  expect(animation.blend).toBe(1)
})

test('Одинаковые скорость, фаза и пройденный путь при 30, 60, 120 и 180 FPS', () => {
  /** Получает очередную выборку. */
  const sample = (fps: number) => {
    const animation = make()
    let distance = 0
    const frames = []
    for (const state of sequence) {
      animation.setState(state)
      for (let i = 0; i < fps; i++) distance += animation.update(1 / fps)
      frames.push({ phase: animation.phase, distance, speed: animation.speed })
    }
    return frames
  }
  const reference = sample(180)
  for (const fps of [30, 60, 120]) {
    sample(fps).forEach(({ distance, phase, speed }, i) => {
      expect(speed).toBe(reference[i].speed)
      expect(distance).toBeCloseTo(reference[i].distance, 4)
      expect(phase).toBeCloseTo(reference[i].phase, 2)
    })
  }
})

test('Опора и полёт на реальной геометрии, контакт шипов и двухзвенная IK', () => {
  for (const height of [1.6, 1.85, 2.05]) {
    const appearance = { ...playerConfig.appearance, height }
    const rig = createRig(appearance)
    const mesh = new SkinnedMesh(createBodyGeometry(rig, { ...playerConfig, appearance }))
    mesh.add(rig.root)
    mesh.bind(rig.skeleton)
    const { position, skinIndex } = mesh.geometry.attributes
    const shoes = rig.sides.map(limb =>
      Array.from({ length: position.count }, (_, i) => i).filter(
        i => skinIndex.getX(i) === limb.foot.index,
      ),
    )
    const p = new Vector3()
    const identity = new Quaternion()
    const controller = new PlayerAnimation(rig, 7)
    controller.pause()
    let previousCadence = 0
    for (const speed of [0, 1.5, 3, 5, 8, 10]) {
      controller.setSpeed(speed)
      expect(controller.cadence * controller.stepLength).toBeCloseTo(speed, 7)
      if (speed) expect(controller.cadence).toBeGreaterThan(previousCadence)
      previousCadence = controller.cadence
      let minY = 1,
        maxContact = 0,
        error = 0,
        bend = 0
      const contacts = new Set<string>()
      for (let i = 0; i < 64; i++) {
        controller.seek(i / 64)
        mesh.updateMatrixWorld(true)
        contacts.add(controller.support)
        for (let side = 0; side < 2; side++) {
          const limb = rig.sides[side]
          const foot = controller.feet[side]
          error = Math.max(error, limb.foot.getWorldPosition(p).distanceTo(foot.position))
          bend = Math.max(bend, limb.lowerLeg.quaternion.angleTo(identity))
          let floor = Infinity
          for (const vertex of shoes[side])
            floor = Math.min(floor, mesh.getVertexPosition(vertex, p).y)
          minY = Math.min(minY, floor)
          if (foot.supported) maxContact = Math.max(maxContact, Math.abs(floor))
        }
      }
      expect(error).toBeLessThan(1e-6)
      expect(bend).toBeLessThan(2.6)
      expect(minY).toBeGreaterThan(-0.00001)
      expect(maxContact).toBeLessThan(0.0005)
      expect(contacts.has('flight')).toBe(speed >= 3)
      expect(contacts.has('both')).toBe(speed <= 1.5)
      if (speed) expect(contacts.has('left') && contacts.has('right')).toBe(true)
    }
    controller.dispose()
    rig.skeleton.dispose()
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
})

test('Опорная бутса остаётся на месте между перекатами при движении по полю', () => {
  for (const height of [1.6, 1.85, 2.05]) {
    const rig = createRig({ ...playerConfig.appearance, height })
    const anim = new PlayerAnimation(rig, 113)
    for (const speed of [1.5, 3, 5, 8, 10]) {
      anim.setSpeed(speed)
      anim.reset()
      let z = 0,
        maxDrift = 0,
        samples = 0
      const previous = [NaN, NaN]
      const point = new Vector3()
      for (let i = 0; i < 360; i++) {
        z += anim.update(1 / 180)
        rig.root.updateMatrixWorld(true)
        rig.sides.forEach(({ foot, toe }, side) => {
          const supported = anim.feet[side].supported
          if (supported && toe.rotation.x === 0) {
            point.set(0, -0.095, -0.055).applyMatrix4(foot.matrixWorld)
            if (Number.isFinite(previous[side])) {
              maxDrift = Math.max(maxDrift, Math.abs(point.z + z - previous[side]))
              samples++
            }
            previous[side] = point.z + z
          } else previous[side] = NaN
        })
      }
      expect(samples).toBeGreaterThan(20)
      expect(maxDrift).toBeLessThan(1e-6)
    }
  }
})

test('Seed определяет движения, дыхание и моргание независимо у каждого игрока', () => {
  const rig = createRig(playerConfig.appearance)
  const animation = new PlayerAnimation(rig, 79)
  const second = make(79)
  const third = make(42)
  let blinks = 0,
    open = true,
    turn = 0,
    shift = 0
  for (let i = 0; i < 1200; i++) {
    animation.update(1 / 60)
    second.update(1 / 60)
    expect(animation.blink).toBe(second.blink)
    if (open && animation.blink > 0.9) {
      blinks++
      open = false
    }
    if (!animation.blink) open = true
    turn = Math.max(turn, Math.abs(rig.head.rotation.y))
    shift = Math.max(shift, Math.abs(rig.hips.position.x))
  }
  expect(blinks).toBeGreaterThan(2)
  expect(turn).toBeGreaterThan(0.08)
  expect(shift).toBeGreaterThan(0.004)
  // На пределе длины шага ограничение досягаемости может уравнять частоту.
  animation.setState('jog')
  third.setState('jog')
  animation.reset()
  third.reset()
  expect(animation.cadence).not.toBe(third.cadence)
  expect(second.state).toBe('idle')
})

test('Пауза, выбор состояния, просмотр фазы и переустановка скелета не сбрасывают часы', () => {
  const a = make()
  a.pause()
  a.setState('run')
  a.seek(0.42)
  const first = a.feet[0].position.clone()
  a.update(30)
  expect(a.phase).toBe(0.42)
  a.setState('sprint')
  expect(a.phase).toBe(0.42)
  expect(a.feet[0].position.equals(first)).toBe(false)
  const resized = createRig({ ...playerConfig.appearance, height: 1.6, bodyType: 'stocky' })
  a.rebind(resized, 817)
  expect(a.phase).toBe(0.42)
  expect(a.step()).toBeCloseTo(8 / 60, 8)
  expect(a.phase).toBeGreaterThan(0.42)
  a.resume()
  expect(a.update(50)).toBeLessThanOrEqual(1.6)
  a.dispose()
  expect(a.update(0.1)).toBe(0)
  expect(a.step()).toBe(0)
})

test('Связь времени с проходом, остановка, повтор и управление извне без корневого смещения', () => {
  const group = new Group()
  const rig = createRig(playerConfig.appearance)
  group.add(rig.root)
  const controller = new PlayerAnimation(rig, 42)
  const markers = new AnimationMarkers(group, new SkinnedMesh())
  const preview = new AnimationPreview(controller, group, markers)
  preview.command({ type: 'state', value: 'run' })
  preview.command({ type: 'reset' })
  preview.command({ type: 'rate', value: 0.25 })
  preview.command({ type: 'play' })
  preview.update(0.1)
  expect(group.position.z).toBe(0)
  preview.command({ type: 'mode' })
  preview.update(0.1)
  expect(group.position.z).toBeCloseTo(0.125, 7)
  preview.command({ type: 'rate', value: 2 })
  for (let i = 0; i < 50; i++) preview.update(0.1)
  expect(preview.view().finished).toBe(true)
  expect(controller.paused).toBe(true)
  preview.command({ type: 'repeat' })
  expect(group.position.z).toBe(0)
  expect(controller.paused).toBe(false)
  const input = { speed: 3.74, deltaTime: 1 / 60, facingAngle: 1.25, movementAngle: 0.8 }
  for (let i = 0; i < 60; i++) controller.update(input)
  expect(controller.speed).toBeCloseTo(3.74)
  expect(rig.head.rotation.y).toBeGreaterThan(0.25)
  expect(group.position.length()).toBe(0)
  expect(rig.root.position.length()).toBe(0)
  markers.dispose()
})
