import { expect, test } from 'bun:test'
import { SkinnedMesh, Vector3 } from 'three'

import { setStance } from '@/game/player/animations/Poses'
import { bodyGeometryKey, createBodyGeometry } from '@/game/player/geometry/BodyGeometry'
import { kitTextureKey, paintUV } from '@/game/player/materials/KitTexture'
import { bodyTypes, playerConfig } from '@/game/player/player.config'
import { bindHeight, createRig } from '@/game/player/PlayerSkeleton'

import type { BodyType, PlayerConfig, SleeveType } from '@/game/player/player.config'

/** Готовит образец для сравнения. */
const specimen = (height: number, bodyType: BodyType, sleeveType: SleeveType): PlayerConfig => {
  const config = structuredClone(playerConfig)
  config.appearance.height = height
  config.appearance.bodyType = bodyType
  config.appearance.accessories.sleeveType = sleeveType
  return config
}

test('Рост меняет длины сегментов при неизменных стопах и высоте головы', () => {
  for (const bodyType of bodyTypes) {
    let previousArm = 0
    let previousLeg = 0
    for (const height of [1.6, bindHeight, 2.05]) {
      const { appearance } = specimen(height, bodyType, 'short')
      const rig = createRig(appearance)
      const point = new Vector3()
      expect(rig.head.getWorldPosition(point).y + 0.2).toBeCloseTo(height, 6)
      expect(rig.head.position.y).toBeCloseTo(0.114, 6)
      for (const { foot, toe, sign } of rig.sides) {
        foot.getWorldPosition(point)
        expect(point.x).toBeCloseTo(sign * 0.155, 6)
        expect(point.y).toBeCloseTo(0.095, 6)
        expect(toe.position.toArray()).toEqual([sign * 0.014, -0.062, 0.129])
      }
      const { foreArm, hand, lowerLeg } = rig.sides[0]
      const reach = foreArm.position.length() + hand.position.length()
      expect(reach).toBeGreaterThan(previousArm)
      expect(-lowerLeg.position.y).toBeGreaterThan(previousLeg)
      previousArm = reach
      previousLeg = -lowerLeg.position.y
    }
  }
})

test('В нейтральной стойке корпус почти вертикален, колени слегка согнуты, взгляд горизонтален', () => {
  for (const bodyType of bodyTypes) {
    for (const height of [1.6, bindHeight, 2.05]) {
      const rig = createRig(specimen(height, bodyType, 'short').appearance)
      for (const time of [0, 0.89, 2.68]) {
        setStance(rig, time)
        const head = rig.head.getWorldPosition(new Vector3())
        expect(rig.head.getWorldDirection(new Vector3()).y).toBeCloseTo(0, 3)
        for (const { upperArm, upperLeg, lowerLeg, foot } of rig.sides) {
          const shoulder = upperArm.getWorldPosition(new Vector3())
          const hip = upperLeg.getWorldPosition(new Vector3())
          const knee = lowerLeg.getWorldPosition(new Vector3())
          const ankle = foot.getWorldPosition(new Vector3())
          const tilt = Math.atan2(shoulder.z - hip.z, shoulder.y - hip.y)
          expect(tilt).toBeGreaterThanOrEqual(0)
          expect(tilt).toBeLessThan((3.5 * Math.PI) / 180)
          expect(Math.abs(head.z - shoulder.z)).toBeLessThan(0.03)
          expect(Math.abs(hip.z - ankle.z)).toBeLessThan(0.01)
          expect(knee.z).toBeGreaterThan(Math.max(hip.z, ankle.z))
          expect(knee.z - ankle.z).toBeLessThan(0.025)
        }
      }
    }
  }
})

test('Шипы опорных стоп остаются на газоне при крайних ростах и разных комплекциях', () => {
  for (const bodyType of bodyTypes) {
    for (const height of [1.6, 2.05]) {
      const config = specimen(height, bodyType, 'long')
      const rig = createRig(config.appearance)
      const body = createBodyGeometry(rig, config)
      const mesh = new SkinnedMesh(body)
      mesh.add(rig.root)
      mesh.bind(rig.skeleton)
      const { position } = body.attributes
      const studs = Array.from({ length: position.count }, (_, i) => i).filter(
        i => position.getY(i) === 0,
      )
      expect(studs.length).toBeGreaterThan(0)
      const point = new Vector3()
      for (const testPose of [false, true]) {
        setStance(rig, 0.93, testPose)
        mesh.updateMatrixWorld(true)
        for (const i of studs) {
          mesh.getVertexPosition(i, point)
          if (testPose && position.getX(i) > 0) expect(point.y).toBeGreaterThan(0.1)
          else expect(point.y).toBeCloseTo(0, 6)
        }
      }
    }
  }
})

test('Комплекция отдельно меняет плечи и талию футболки', () => {
  /** Выполняет замер сценария. */
  const measure = (bodyType: BodyType) => {
    const config = specimen(bindHeight, bodyType, 'short')
    const rig = createRig(config.appearance)
    const { position, uv } = createBodyGeometry(rig, config).attributes
    let waist = 0
    for (let i = 0; i < position.count; i++) {
      if (uv.getY(i) > 0.5 && Math.abs(position.getY(i) - 1.103) < 0.01) {
        waist = Math.max(waist, Math.abs(position.getX(i)))
      }
    }
    return { waist, shoulders: rig.sides[0].bindShoulder.x }
  }
  const slim = measure('slim')
  const normal = measure('normal')
  const athletic = measure('athletic')
  const strong = measure('strong')
  const stocky = measure('stocky')
  expect(slim.shoulders).toBeLessThan(normal.shoulders)
  expect(normal.shoulders).toBeLessThan(athletic.shoulders)
  expect(strong.shoulders).toBeGreaterThan(stocky.shoulders)
  expect(stocky.waist).toBeGreaterThan(strong.waist)
  expect(athletic.waist).toBeGreaterThan(slim.waist)
})

test('Рукава и напульсники используют исходные швы и UV даже после смены позы', () => {
  for (const sleeveType of ['short', 'long'] as const) {
    for (const height of [1.6, 2.05]) {
      const config = specimen(height, 'stocky', sleeveType)
      const { accessories } = config.appearance
      accessories.wristbandLeft = 'colored'
      accessories.wristbandRight = 'black'
      const rig = createRig(config.appearance)
      const original = createBodyGeometry(rig, config)
      setStance(rig, 1.3, true)
      rig.root.position.x = 5
      rig.root.updateMatrixWorld(true)
      const changed = createBodyGeometry(rig, config)
      for (const attr of ['position', 'skinIndex', 'skinWeight', 'uv']) {
        const expected = original.attributes[attr].array
        const actual = changed.attributes[attr].array
        expect(actual.length).toBe(expected.length)
        expect(actual.every((value, i) => Number.isFinite(value) && value === expected[i])).toBe(
          true,
        )
      }
      const { position, uv, skinIndex } = changed.attributes
      expect(uv.array.every(v => v >= 0 && v <= 1)).toBe(true)
      for (const [index, [u, v]] of [paintUV.left, paintUV.right].entries()) {
        const limb = rig.sides[index]
        let count = 0
        for (let i = 0; i < position.count; i++) {
          if (uv.getX(i) !== u / 1024 || uv.getY(i) !== 1 - v / 1024) continue
          expect(position.getX(i) * limb.sign).toBeGreaterThan(0)
          expect(skinIndex.getX(i)).toBe(limb.foreArm.index)
          expect(skinIndex.getY(i)).toBe(limb.hand.index)
          count++
        }
        expect(count).toBeGreaterThan(0)
      }
    }
  }
})

test('Цвета и печать меняют ключ атласа, сохраняя геометрию и скелет', () => {
  const config = specimen(bindHeight, 'athletic', 'short')
  const { appearance, kit } = config
  const { accessories } = appearance
  const bare = bodyGeometryKey(config)
  accessories.wristbandLeft = 'white'
  const band = bodyGeometryKey(config)
  expect(band).not.toBe(bare)
  let texture = kitTextureKey(kit, appearance)
  for (const change of [
    () => (appearance.skinTone = '#6e4030'),
    () => (accessories.bootsColor = '#2288ee'),
    () => (accessories.wristbandLeft = 'colored'),
    () => (accessories.wristbandColor = '#0ef8d5'),
    () => (kit.shirtName = 'STORM'),
  ]) {
    change()
    expect(bodyGeometryKey(config)).toBe(band)
    expect(kitTextureKey(kit, appearance)).not.toBe(texture)
    texture = kitTextureKey(kit, appearance)
  }
  accessories.sleeveType = 'long'
  expect(bodyGeometryKey(config)).not.toBe(band)
  expect(kitTextureKey(kit, appearance)).toBe(texture)
})
