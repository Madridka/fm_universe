import { expect, test } from 'bun:test'
import { SkinnedMesh, Triangle, Vector3 } from 'three'

import { setStance } from '@/game/player/animations/Poses'
import { athleticBody } from '@/game/player/body.config'
import { createBodyGeometry } from '@/game/player/geometry/BodyGeometry'
import { paintUV } from '@/game/player/materials/KitTexture'
import { bodyTypes, playerConfig } from '@/game/player/player.config'
import { createRig } from '@/game/player/PlayerSkeleton'
import { clothIntersections } from './meshIntersections'

import type { BodyType } from '@/game/player/player.config'

/** Готовит образец для сравнения. */
const specimen = (bodyType: BodyType, height: number, weight: number) => {
  const appearance = { ...playerConfig.appearance, bodyType, height, weight }
  const rig = createRig(appearance)
  const geometry = createBodyGeometry(rig, { ...playerConfig, appearance })
  const mesh = new SkinnedMesh(geometry)
  mesh.add(rig.root)
  mesh.bind(rig.skeleton)
  const { position, uv, skinIndex } = geometry.attributes
  const vertices = Array.from({ length: position.count }, (_, i) => i)
  /** Формирует один ряд. */
  const row = (i: number) => (1 - uv.getY(i)) * 1024
  /** Формирует элементы шорт. */
  const shorts = (i: number) => row(i) >= 516 && row(i) <= 824
  /** Строит профиль бедра. */
  const thigh = (i: number) =>
    row(i) === paintUV.skin[1] &&
    rig.sides.some(({ upperLeg }) => skinIndex.getY(i) === upperLeg.index)
  const faces: number[][] = []
  const index = geometry.index!.array
  for (let i = 0; i < index.length; i += 3) {
    const face = [index[i], index[i + 1], index[i + 2]]
    if (face.every(shorts) || face.every(thigh)) faces.push(face)
  }
  /** Строит точку поверхности. */
  const point = (i: number) => mesh.getVertexPosition(i, new Vector3())
  return { mesh, rig, vertices, faces, row, thigh, shorts, point, position }
}

test('Шорты плавно расширяются к кромке, бедро сужено выше колена', () => {
  const { vertices, row, thigh, position } = specimen('athletic', 1.85, 80)
  /** Вычисляет протяжённость участка. */
  const span = (select: (i: number) => boolean) => {
    const xs = vertices.filter(select).map(i => position.getX(i))
    return Math.max(...xs) - Math.min(...xs)
  }
  const widths = [549, 583, 633, 687, 741, 804].map(v => span(i => row(i) === v))
  expect(widths).toEqual([...widths].sort((a, b) => a - b))
  expect(widths[0]).toBeCloseTo(0.34, 3)
  expect(widths[2]).toBeCloseTo(athleticBody.hipWidth, 4)
  expect(widths[3]).toBeCloseTo(0.412, 3)
  expect(widths[5]).toBeCloseTo(0.427, 3)
  const hem = vertices.filter(i => row(i) === 804)
  const gap = 2 * Math.min(...hem.map(i => Math.abs(position.getX(i))))
  expect(gap).toBeGreaterThan(0.02)
  expect(gap).toBeLessThan(0.03)
  /** Вычисляет ширину ноги на заданном уровне. */
  const legWidth = (y: number) =>
    span(i => thigh(i) && position.getX(i) > 0 && Math.abs(position.getY(i) - y) < 0.0121)
  expect(legWidth(0.525)).toBeCloseTo(0.122, 4)
  expect(legWidth(0.712)).toBeCloseTo(2 * athleticBody.thighRadius, 3)
})

test('Ткань вокруг общего шва не образует глубокого треугольного залома', () => {
  for (const bodyType of bodyTypes) {
    const { mesh, rig, faces, point, position, row } = specimen(bodyType, 1.85, 80)
    setStance(rig, 0)
    mesh.updateMatrixWorld(true)
    const center = faces.filter(face =>
      face.every(
        i =>
          [633, 687, 741].includes(row(i)) &&
          Math.abs(position.getX(i)) < 0.08 &&
          position.getZ(i) > 0,
      ),
    )
    expect(center).toHaveLength(8)
    for (const [a, b, c] of center) {
      const normal = Triangle.getNormal(point(a), point(b), point(c), new Vector3())
      expect(normal.z).toBeGreaterThan(0.9)
    }
  }
})

test('При подъёме колена ткань не пересекает бедро и соседние участки шорт', () => {
  for (const bodyType of bodyTypes) {
    for (const [height, weight] of [
      [1.6, 140],
      [1.85, 80],
      [2.05, 45],
    ]) {
      const { rig, mesh, faces, point, shorts, thigh, row, vertices } = specimen(
        bodyType,
        height,
        weight,
      )
      const hem = vertices.filter(i => row(i) === 810)
      const leg = vertices.filter(thigh)
      expect(hem.length).toBeGreaterThan(0)
      for (const lift of [0.13, 0.5, 0.92]) {
        setStance(rig, 0, lift === 0.92)
        rig.sides[0].upperLeg.rotation.x = -lift
        mesh.updateMatrixWorld(true)
        const skin = leg.map(point)
        for (const i of hem) {
          const vertex = point(i)
          expect(skin.some(p => p.distanceTo(vertex) < 1e-6)).toBe(true)
        }
        const crossings = clothIntersections(faces, point, shorts)
        expect(crossings, [bodyType, height, weight, lift].join('/')).toEqual([])
      }
    }
  }
})
