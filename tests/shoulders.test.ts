import { expect, test } from 'bun:test'
import { DoubleSide, Ray, Raycaster, SkinnedMesh, Vector3 } from 'three'

import { clothIntersections } from './meshIntersections'
import { setStance } from '@/game/player/animations/Poses'
import { resolveAppearance } from '@/game/player/appearance'
import { athleticBody, reach, sleeveFit, upperArmLength } from '@/game/player/body.config'
import { bodyGeometryKey, createBodyGeometry } from '@/game/player/geometry/BodyGeometry'
import { paintUV } from '@/game/player/materials/KitTexture'
import { bodyTypes, playerConfig, sleeveTypes } from '@/game/player/player.config'
import { armAngle, createRig } from '@/game/player/PlayerSkeleton'

import type { AppearanceOverrides } from '@/game/player/appearance'
import type { PlayerRig } from '@/game/player/PlayerSkeleton'

/** Задаёт положение рук. */
const poseArms = (rig: PlayerRig, pose: string | number) => {
  rig.skeleton.pose()
  if (pose === 'idle' || pose === 'test') setStance(rig, 0.89, pose === 'test')
  for (const { sign, shoulder, upperArm } of rig.sides) {
    if (pose === 'forward' || pose === 'halfForward') {
      const half = pose === 'halfForward'
      const turn = sign * (half ? 0.09 : 0.17)
      shoulder.rotation.y = -turn
      upperArm.rotation.set(
        half ? -Math.PI / 4 : -Math.PI / 2,
        turn,
        -sign * armAngle * (half ? 0.75 : 1),
        'YXZ',
      )
    } else if (pose === 'up' || typeof pose === 'number') {
      const lift = pose === 'up' ? 0.72 : pose === 90 ? 0.18 : 0
      const angle = pose === 'up' ? Math.PI - 0.12 : (pose * Math.PI) / 180
      shoulder.rotation.z = sign * lift
      upperArm.rotation.z = sign * (angle - armAngle - lift)
    }
  }
}

/** Готовит образец для сравнения. */
const specimen = (changes: AppearanceOverrides) => {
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
  /** Формирует один ряд. */
  const row = (v: number) => {
    const indices = []
    for (let i = 0; i < uv.count; i++) {
      if ((1 - uv.getY(i)) * 1024 === v && uv.getX(i) * 1024 < 806) indices.push(i)
    }
    return indices
  }
  const deltoid = row(appearance.accessories.sleeveType === 'short' ? 942 : 894)
  /** Выполняет замер сценария. */
  const measure = () => {
    setStance(rig, 0)
    mesh.updateMatrixWorld(true)
    const point = new Vector3()
    const x = deltoid.map(i => mesh.getVertexPosition(i, point).x)
    const peak = Math.max(...row(875).map(i => mesh.getVertexPosition(i, point).y))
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

test('В стойке сохраняется ширина плеч, рукав прилегает к боку без потери объёма', () => {
  // Ширина по дельтам до изменения стойки, в мм. Допуск на изменение
  // проекции ткани при повороте руки — до 2,5 мм с каждой стороны.
  const baseline = {
    slim: 471.18,
    normal: 530.67,
    athletic: 576.27,
    stocky: 606.61,
    strong: 642.53,
  }
  for (const bodyType of bodyTypes) {
    for (const sleeveType of sleeveTypes) {
      const { rig, mesh, measure, position, deltoid } = specimen({
        bodyType,
        accessories: { sleeveType },
      })
      expect(Math.abs(measure().width * 1000 - baseline[bodyType])).toBeLessThan(5)
      for (const { sign, upperArm } of rig.sides) {
        const axis = new Vector3(sign * Math.cos(armAngle), Math.sin(armAngle), 0)
        const normal = axis.clone().transformDirection(upperArm.matrixWorld)
        const ring = deltoid.filter(i => sign * position.getX(i) > 0)
        const bind = ring.map(i => new Vector3().fromBufferAttribute(position, i).dot(axis))
        const posed = ring.map(i => mesh.getVertexPosition(i, new Vector3()).dot(normal))
        const width = Math.max(...bind) - Math.min(...bind)
        const relaxed = Math.max(...posed) - Math.min(...posed)
        expect(relaxed).toBeGreaterThan(0.8 * width)
        expect(relaxed).toBeLessThan(width)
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
      /** Строит точку поверхности. */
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
        // Передняя складка огибает грудь и в проекции может заходить за шов.
        // В 3D измеряем расстояние от шва до ближайшего ребра сечения рукава.
        const sleeve = deltoid.filter(i => sign * position.getX(i) > 0).map(point)
        const side = new Ray(middle, upper.clone().sub(middle).normalize())
        let gap = Infinity
        for (let j = 1; j < sleeve.length; j++) {
          const dist = side.distanceSqToSegment(sleeve[j - 1], sleeve[j])
          gap = Math.min(gap, Math.sqrt(dist))
        }
        expect(Number.isFinite(gap)).toBe(true)
        expect(gap).toBeGreaterThan(0.002)
        if (pose === 'idle') {
          expect(gap).toBeLessThan(sleeveFit.clearance * rig.size.build.waist)
          const visible = Math.min(...sleeve.map(p => sign * p.x)) - sign * middle.x
          expect(visible).toBeLessThan(bodyType === 'athletic' ? 0.003 : 0.007)
        } else expect(gap).toBeGreaterThan(0.025)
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

test('При подъёме и сгибании рук внешняя ткань не пересекает рукав, руку и корпус', () => {
  const cases: AppearanceOverrides[] = [
    { bodyType: 'athletic' },
    {
      bodyType: 'strong',
      height: 1.6,
      weight: 140,
      shoulders: { width: 10, slope: -8, deltoid: 8, sleeveAllowance: 4 },
    },
    {
      bodyType: 'slim',
      height: 1.6,
      weight: 140,
      shoulders: { width: -10, slope: 8, deltoid: 8, sleeveAllowance: 4 },
    },
    ...[-10, 10].map(width => ({
      bodyType: 'stocky' as const,
      height: 2.05,
      weight: 45,
      shoulders: { width, slope: 8, deltoid: -8, sleeveAllowance: -4 },
    })),
  ]
  for (const changes of cases) {
    for (const sleeveType of sleeveTypes) {
      const { mesh, rig, uv } = specimen({ ...changes, accessories: { sleeveType } })
      const { skinIndex } = mesh.geometry.attributes
      /** Формирует профиль рукава. */
      const sleeve = (i: number) => {
        const row = (1 - uv.getY(i)) * 1024
        return row >= 842 && row <= 995 && uv.getX(i) * 1024 < 806
      }
      /** Строит поверхность кожи. */
      const skin = (i: number) =>
        uv.getX(i) * 1024 === paintUV.skin[0] &&
        rig.sides.some(({ upperArm, foreArm }) =>
          [upperArm.index, foreArm.index].includes(skinIndex.getX(i)),
        )
      const index = mesh.geometry.index!.array
      const faces: number[][] = []
      for (let i = 0; i < index.length; i += 3) {
        const face = [index[i], index[i + 1], index[i + 2]]
        // Подгиб заходит под кожу. Проверяем только внешнюю сторону ткани.
        if (face.every(sleeve) || face.every(skin) || face.every(j => uv.getY(j) > 0.5))
          faces.push(face)
      }
      expect(faces.some(face => face.every(sleeve))).toBe(true)
      for (const pose of ['idle', 'test', 30, 45, 90, 'halfForward', 'forward']) {
        poseArms(rig, pose)
        mesh.updateMatrixWorld(true)
        /** Строит точку поверхности. */
        const point = (i: number) => mesh.getVertexPosition(i, new Vector3())
        expect(
          clothIntersections(faces, point, sleeve),
          [changes.bodyType, sleeveType, pose].join('/'),
        ).toEqual([])
      }
    }
  }
})

test('Кольца кожи следуют оси руки от плеча до запястья, ладонь поворачивается вместе с ней', () => {
  const { rig, mesh, position, uv } = specimen({})
  for (const { sign, bindShoulder, bindWrist, upperArm, hand } of rig.sides) {
    const axis = bindWrist.clone().sub(bindShoulder).normalize()
    const rings = new Map<number, number[]>()
    for (let i = 0; i < position.count; i++) {
      if (uv.getX(i) * 1024 !== paintUV.skin[0] || sign * position.getX(i) < 0.25) continue
      const local = new Vector3().fromBufferAttribute(position, i).sub(bindShoulder)
      const d = Math.round(local.dot(axis) * 1000)
      // Берём только полные сечения ладони, исключая фаланги большого пальца.
      if (d < 200 || (d > 600 && d !== 623 && d !== 655)) continue
      if (!rings.has(d)) rings.set(d, [])
      rings.get(d)!.push(i)
    }
    expect(rings.size).toBeGreaterThan(10)
    for (const angle of [15, 30, 45, 90]) {
      poseArms(rig, angle)
      mesh.updateMatrixWorld(true)
      const start = upperArm.getWorldPosition(new Vector3())
      const wrist = hand.getWorldPosition(new Vector3())
      const direction = wrist.sub(start).normalize()
      for (const [mm, ring] of rings) {
        const center = new Vector3()
        for (const i of ring) center.add(mesh.getVertexPosition(i, new Vector3()))
        center.divideScalar(ring.length).sub(start)
        // Мягкие ткани сжимаются со стороны груди, предплечье и ладонь
        // остаются соосными и при горизонтальном положении руки.
        const error = center.distanceTo(direction.clone().multiplyScalar(mm / 1000))
        expect(error).toBeLessThan(mm < 290 ? 0.015 : 0.001)
      }
    }
  }
})

test('В стойке локти сгибаются вперёд без бокового излома, при подъёме рук пройма раскрывается', () => {
  for (const sleeveType of sleeveTypes) {
    const { rig, mesh, position, deltoid } = specimen({ accessories: { sleeveType } })
    for (const { sign, upperArm, foreArm, hand } of rig.sides) {
      setStance(rig, 0)
      mesh.updateMatrixWorld(true)
      const shoulder = upperArm.getWorldPosition(new Vector3())
      const elbow = foreArm.getWorldPosition(new Vector3())
      const wrist = hand.getWorldPosition(new Vector3())
      const upper = elbow.clone().sub(shoulder)
      const lower = wrist.clone().sub(elbow)
      expect(upper.length()).toBeCloseTo(upperArmLength, 6)
      expect(lower.length()).toBeCloseTo(reach - upperArmLength, 6)
      expect((rig.size.upperAngle * 180) / Math.PI).toBeCloseTo(athleticBody.shoulderAbduction, 2)
      // Сгибание в сагиттальной плоскости и приведение предплечья к бедру
      // независимы. Общий угол между костями включает оба движения.
      const forward = new Vector3(0, 0, 1).transformDirection(upperArm.matrixWorld)
      const flexion = Math.asin(lower.dot(forward) / lower.length())
      expect((flexion * 180) / Math.PI).toBeCloseTo(athleticBody.elbowFlexion, 2)
      expect(Math.abs(lower.x)).toBeLessThan(0.02)
      expect(lower.z).toBeGreaterThan(0.05)
      expect(lower.z).toBeLessThan(0.075)
      expect(sign * wrist.x).toBeGreaterThan(0.25)
      expect(sign * wrist.x).toBeLessThan(0.28)
      const sleeve = deltoid.filter(i => sign * position.getX(i) > 0)
      let previous = 0
      for (const angle of [15, 30, 45, 90]) {
        poseArms(rig, angle)
        mesh.updateMatrixWorld(true)
        const inside = Math.min(
          ...sleeve.map(i => sign * mesh.getVertexPosition(i, new Vector3()).x),
        )
        expect(inside).toBeGreaterThan(previous + 0.005)
        previous = inside
      }
    }
  }
})

test('Кромка короткого рукава свободно охватывает руку над локтем, пальцы выше низа шорт', () => {
  for (const bodyType of bodyTypes) {
    for (const height of [1.6, 1.85, 2.05]) {
      const { rig, mesh, position, uv, row } = specimen({ bodyType, height })
      setStance(rig, 0)
      mesh.updateMatrixWorld(true)
      for (const { sign, upperArm, foreArm, hand } of rig.sides) {
        const elbow = foreArm.getWorldPosition(new Vector3())
        const axis = upperArm.getWorldPosition(new Vector3()).sub(elbow).normalize()
        const cuff = row(995)
          .filter(i => sign * position.getX(i) > 0)
          .map(i => mesh.getVertexPosition(i, new Vector3()))
        const xs = cuff.map(p => sign * p.x)
        const width = Math.max(...xs) - Math.min(...xs)
        expect(width).toBeGreaterThan(2 * athleticBody.upperArmRadius * rig.size.build.arms)
        // При сгибании локтя передняя часть кромки слегка приподнимается.
        const distances = cuff.map(p => p.clone().sub(elbow).dot(axis) / rig.size.armScale)
        expect(Math.min(...distances)).toBeGreaterThan(0.03)
        expect(Math.max(...distances)).toBeLessThan(0.06)
        const outside = xs.indexOf(Math.max(...xs))
        expect(distances[outside]).toBeCloseTo(upperArmLength - sleeveFit.length, 2)
        const fingertips = []
        // Высоту сравниваем с внешним швом той же штанины.
        const outsideHem = new Vector3()
        for (let i = 0; i < position.count; i++) {
          if (sign * position.getX(i) <= 0) continue
          if (
            uv.getX(i) * 1024 === paintUV.skin[0] &&
            mesh.geometry.attributes.skinIndex.getY(i) === hand.index
          ) {
            fingertips.push(mesh.getVertexPosition(i, new Vector3()).y)
          }
          if ((1 - uv.getY(i)) * 1024 === 804) {
            const p = mesh.getVertexPosition(i, new Vector3())
            if (sign * p.x > sign * outsideHem.x) outsideHem.copy(p)
          }
        }
        const gap = Math.min(...fingertips) - outsideHem.y
        expect(gap).toBeGreaterThan(0)
        expect(gap).toBeLessThan(0.065)
      }
    }
  }
})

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
      const seam = row(842).map(i => {
        a.fromBufferAttribute(position, i)
        for (let j = 0; j < position.count; j++) {
          const collar = uv.getX(j) * 1024 === paintUV.white[0]
          if ((uv.getY(j) > 0.5 || collar) && a.equals(b.fromBufferAttribute(position, j)))
            return [i, j]
        }
        throw new Error('Нет парной вершины на пройме')
      })
      expect(seam.length).toBeGreaterThan(0)
      for (const pose of ['bind', 'idle', 15, 30, 45, 90, 'up', 'forward']) {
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
              .filter(i => position.getX(i) * sign > 0)
              .map(i => mesh.getVertexPosition(i, a).x)
            expect(Math.max(...x) - Math.min(...x)).toBeGreaterThan(0.08 * rig.size.build.arms)
          }
          upperArm.getWorldPosition(ray.ray.origin)
          for (const z of [-1, 1]) {
            // Поперёк плеча в любой позе. Мировой +Z при вытянутой
            // вперёд руке проходит внутри всей конечности до пальцев.
            ray.ray.direction.set(0, 0, z).transformDirection(upperArm.matrixWorld)
            const [hit] = ray.intersectObject(mesh, false)
            expect(hit?.distance).toBeGreaterThan(0.02)
            expect(hit?.distance).toBeLessThan(0.23)
          }
        }
      }
    }
  }
})
