import { expect, test } from 'bun:test'
import { DoubleSide, Raycaster, SkinnedMesh, Vector3 } from 'three'
import { setStance } from '../src/game/player/animations/Poses'
import { resolveAppearance, type AppearanceOverrides } from '../src/game/player/appearance'
import { bodyGeometryKey, createBodyGeometry } from '../src/game/player/geometry/BodyGeometry'
import { paintUV } from '../src/game/player/materials/KitTexture'
import { armAngle, createRig, type PlayerRig } from '../src/game/player/PlayerSkeleton'
import { bodyTypes, playerConfig, sleeveTypes } from '../src/game/player/player.config'

function specimen(changes: AppearanceOverrides) {
  const appearance = resolveAppearance(changes)
  const config = { ...playerConfig, appearance }
  const rig = createRig(appearance)
  const geometry = createBodyGeometry(rig, config)
  const mesh = new SkinnedMesh(geometry)
  mesh.add(rig.root)
  mesh.bind(rig.skeleton)
  const { position, uv } = geometry.attributes
  // Номер строки атласа позволяет найти сечение независимо от числа
  // вершин манжеты, напульсника и остальных частей общей сетки.
  const row = (v: number) => {
    const indices = []
    for (let i = 0; i < uv.count; i++) {
      if ((1 - uv.getY(i)) * 1024 === v && uv.getX(i) * 1024 < 806) indices.push(i)
    }
    return indices
  }
  const deltoid = row(appearance.accessories.sleeveType === 'short' ? 942 : 894)
  function measure() {
    setStance(rig, 0)
    mesh.updateMatrixWorld(true)
    const point = new Vector3()
    const x = deltoid.map((i) => mesh.getVertexPosition(i, point).x)
    const peak = Math.max(...row(875).map((i) => mesh.getVertexPosition(i, point).y))
    return { width: Math.max(...x) - Math.min(...x), peak }
  }
  return { rig, mesh, measure, row, deltoid, position, uv, key: bodyGeometryKey(config) }
}

test('Ширина по дельтам и наклон плеч в стойке при росте 185 см и весе 80 кг', () => {
  // Ширина до коррекции в метрах на расстоянии 13,3 см от сустава и целевое уменьшение.
  const baseline = {
    slim: [0.567, 0.16],
    normal: [0.611, 0.13],
    athletic: [0.646, 0.11],
    stocky: [0.684, 0.12],
    strong: [0.717, 0.1],
  }
  for (const bodyType of bodyTypes) {
    const [before, reduction] = baseline[bodyType]
    const short = specimen({ bodyType }).measure()
    const long = specimen({ bodyType, accessories: { sleeveType: 'long' } }).measure()
    expect(Math.abs(1 - short.width / before - reduction)).toBeLessThan(0.015)
    expect(long).toEqual(short)
    const steeper = specimen({ bodyType, shoulders: { slope: 8 } }).measure()
    expect(steeper.peak).toBeCloseTo(short.peak - 0.008, 3)
  }
})

test('Поперечник под дельтой увеличен на 15–25% без расширения плеч', () => {
  // Замеры до коррекции проймы в мм при 185 см / 80 кг.
  // Общая ширина плеч, затем поперечники левого и правого рукава.
  const baseline = {
    slim: [471.18, 52, 60.53],
    normal: [530.67, 66.88, 77.04],
    athletic: [576.27, 79.75, 90.4],
    stocky: [606.61, 76.01, 86.71],
    strong: [642.53, 94.76, 105.41],
  }
  for (const bodyType of bodyTypes) {
    for (const sleeveType of sleeveTypes) {
      const { rig, mesh, measure, position, deltoid } = specimen({
        bodyType,
        accessories: { sleeveType },
      })
      const [span, left, right] = baseline[bodyType]
      expect(measure().width * 1000).toBeCloseTo(span, 1)
      for (const { sign, upperArm } of rig.sides) {
        // Измеряем поперёк оси руки, независимо от наклона плеча в стойке.
        const normal = new Vector3(
          sign * Math.cos(armAngle),
          Math.sin(armAngle),
          0,
        ).transformDirection(upperArm.matrixWorld)
        const extent = deltoid
          .filter((i) => sign * position.getX(i) > 0)
          .map((i) => mesh.getVertexPosition(i, new Vector3()).dot(normal))
        const width = Math.max(...extent) - Math.min(...extent)
        const ratio = (width * 1000) / (sign > 0 ? left : right)
        expect(ratio).toBeGreaterThanOrEqual(1.15)
        expect(ratio).toBeLessThanOrEqual(1.25)
      }
    }
  }
})

test('Боковой шов под проймой не выступает в сторону рукава', () => {
  for (const bodyType of bodyTypes) {
    const { rig, mesh, position, uv, deltoid } = specimen({ bodyType })
    for (const pose of ['bind', 'idle']) {
      poseArms(rig, pose)
      mesh.updateMatrixWorld(true)
      const chest = rig.chest.matrixWorld.clone().invert()
      const point = (i: number) => mesh.getVertexPosition(i, new Vector3()).applyMatrix4(chest)
      for (const { sign } of rig.sides) {
        const seam = new Map<number, Vector3>()
        for (let i = 0; i < position.count; i++) {
          const y = position.getY(i)
          if (y < 1.19 || y > 1.38 || uv.getX(i) * 1024 !== (sign > 0 ? 512 : 0)) continue
          seam.set(y, point(i))
        }
        expect(seam.size).toBe(3)
        const [lower, middle, upper] = [...seam.values()].sort((a, b) => a.y - b.y)
        const t = (middle.y - lower.y) / (upper.y - lower.y)
        const x = lower.x + t * (upper.x - lower.x)
        expect(Math.abs(middle.x - x)).toBeLessThan(0.003)
        const sleeve = deltoid.filter((i) => sign * position.getX(i) > 0)
        const inside = Math.min(...sleeve.map((i) => sign * point(i).x))
        expect(inside - sign * middle.x).toBeGreaterThan(0.005)
      }
    }
  }
})

test('Настройки плеч меняют ключ геометрии и сохраняют корпус ниже проймы и длины рук', () => {
  const base = specimen({})
  const before = base.measure()
  for (const shoulders of [{ width: 10 }, { slope: 8 }, { deltoid: 8 }, { sleeveAllowance: 4 }]) {
    const changed = specimen({ shoulders })
    expect(changed.key).not.toBe(base.key)
    if (!shoulders.slope) expect(changed.measure().width).toBeGreaterThan(before.width)
    const { foreArm, hand } = changed.rig.sides[0]
    expect(foreArm.position.length()).toBeCloseTo(0.32, 6)
    expect(hand.position.length()).toBeCloseTo(0.27, 6)
    const a = new Vector3(),
      b = new Vector3()
    for (let i = 0; i < base.position.count; i++) {
      if ((1 - base.uv.getY(i)) * 1024 >= 830 || base.position.getY(i) > 1.37) continue
      a.fromBufferAttribute(base.position, i)
      b.fromBufferAttribute(changed.position, i)
      expect(a.equals(b)).toBe(true)
    }
  }
})

function poseArms(rig: PlayerRig, pose: string) {
  rig.skeleton.pose()
  if (pose === 'idle') setStance(rig, 0.89)
  for (const { sign, shoulder, upperArm } of rig.sides) {
    if (pose === 'forward') {
      shoulder.rotation.y = -sign * 0.17
      upperArm.rotation.set(-Math.PI / 2, sign * 0.17, -sign * armAngle, 'YXZ')
    } else if (pose === 'up' || pose === 'out') {
      const lift = pose === 'up' ? 0.72 : 0.18
      const angle = pose === 'up' ? Math.PI - 0.12 : Math.PI / 2
      shoulder.rotation.z = sign * lift
      upperArm.rotation.z = sign * (angle - armAngle - lift)
    }
  }
}

test('В разных позах пройма остаётся замкнутой, плечевые суставы внутри рукавов', () => {
  const ray = new Raycaster()
  const a = new Vector3(),
    b = new Vector3()
  for (const bodyType of bodyTypes) {
    for (const sleeveType of sleeveTypes) {
      const { mesh, rig, position, uv, row, deltoid } = specimen({
        bodyType,
        accessories: { sleeveType },
      })
      mesh.material.side = DoubleSide
      const seam = row(842).map((i) => {
        a.fromBufferAttribute(position, i)
        for (let j = 0; j < position.count; j++) {
          const collar = uv.getX(j) * 1024 === paintUV.white[0]
          if ((uv.getY(j) > 0.5 || collar) && a.equals(b.fromBufferAttribute(position, j)))
            return [i, j]
        }
        throw new Error('Нет парной вершины на пройме')
      })
      expect(seam.length).toBeGreaterThan(0)
      for (const pose of ['bind', 'idle', 'out', 'up', 'forward']) {
        poseArms(rig, pose)
        mesh.updateMatrixWorld(true)
        for (const [i, j] of seam) {
          mesh.getVertexPosition(i, a)
          mesh.getVertexPosition(j, b)
          expect(a.distanceTo(b)).toBeLessThan(1e-6)
        }
        for (const { upperArm, sign } of rig.sides) {
          if (pose === 'up') {
            const x = deltoid
              .filter((i) => position.getX(i) * sign > 0)
              .map((i) => mesh.getVertexPosition(i, a).x)
            expect(Math.max(...x) - Math.min(...x)).toBeGreaterThan(0.08 * rig.size.build.arms)
          }
          upperArm.getWorldPosition(ray.ray.origin)
          for (const z of [-1, 1]) {
            ray.ray.direction.set(0, 0, z)
            const [hit] = ray.intersectObject(mesh, false)
            expect(hit?.distance).toBeGreaterThan(0.02)
            expect(hit?.distance).toBeLessThan(0.23)
          }
        }
      }
    }
  }
})
