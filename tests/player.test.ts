import { expect, test } from 'bun:test'
import {
  AnimationClip,
  AnimationMixer,
  Mesh,
  NumberKeyframeTrack,
  Raycaster,
  SkinnedMesh,
  Vector3,
} from 'three'
import { setStance } from '../src/game/player/animations/Poses'
import { createBodyGeometry } from '../src/game/player/geometry/BodyGeometry'
import { createHairGeometry } from '../src/game/player/geometry/HairGeometry'
import { createHeadGeometry } from '../src/game/player/geometry/HeadGeometry'
import { bindHeight, createRig } from '../src/game/player/PlayerSkeleton'
import { playerConfig } from '../src/game/player/player.config'

const { appearance } = playerConfig
const body = createBodyGeometry(createRig(appearance), playerConfig)
const head = createHeadGeometry(appearance.skinColor, appearance.hairColor)
const hair = createHairGeometry(appearance.hairColor)

function bind() {
  const mesh = new SkinnedMesh(body)
  const rig = createRig(appearance)
  mesh.add(rig.root)
  mesh.bind(rig.skeleton)
  return { mesh, rig }
}

test('У всех частей корректные индексы, UV и единичные нормали', () => {
  for (const geometry of [body, head, hair]) {
    const { position, uv, normal } = geometry.attributes
    const indices = geometry.getIndex()!
    expect(indices.count % 3).toBe(0)
    expect(indices.array.every((i) => i < position.count)).toBe(true)
    expect(position.array.every(Number.isFinite)).toBe(true)
    expect(uv.count).toBe(position.count)
    expect(uv.array.every((v) => v >= 0 && v <= 1)).toBe(true)
    const n = new Vector3()
    for (let i = 0; i < position.count; i++) {
      expect(n.fromBufferAttribute(normal, i).length()).toBeCloseTo(1, 5)
    }
  }
})

test('Щёки сохраняют объём и плавный переход под глазницами с обеих сторон', () => {
  const mesh = new Mesh(head)
  const ray = new Raycaster(new Vector3(), new Vector3(0, 0, -1))
  function sample(x: number, y: number) {
    ray.ray.origin.set(x / 1000, y / 1000, 0.15)
    const [hit] = ray.intersectObject(mesh, false)
    expect(hit).toBeDefined()
    return hit
  }

  for (const x of [-46, 46]) {
    const socket = sample(x, 51)
    const cheekbone = sample(x, 46)
    const cheek = sample(x, 18)
    // Угол между гранями не зависит от сглаживания вершинных нормалей.
    expect(socket.face!.normal.angleTo(cheekbone.face!.normal)).toBeLessThan(Math.PI / 15)
    const depth = socket.point.z - cheek.point.z
    expect(depth).toBeGreaterThan(0)
    expect(depth).toBeLessThan(0.013)
  }
})

test('Веса нормализованы и ссылаются на кости модели', () => {
  const { rig } = bind()
  const { position, skinWeight, skinIndex } = body.attributes
  const blended = new Set<string>()
  for (let i = 0; i < position.count; i++) {
    let sum = 0
    for (let j = 0; j < 4; j++) {
      const weight = skinWeight.getComponent(i, j)
      const bone = rig.skeleton.bones[skinIndex.getComponent(i, j)]
      expect(bone).toBeDefined()
      expect(weight).toBeGreaterThanOrEqual(0)
      sum += weight
      if (weight > 0 && weight < 1) blended.add(bone.name)
    }
    expect(sum).toBeCloseTo(1, 6)
  }
  for (const limb of rig.sides) {
    for (const bone of [limb.upperArm, limb.foreArm, limb.upperLeg, limb.lowerLeg]) {
      expect(blended.has(bone.name)).toBe(true)
    }
  }
})

test('Высота в bind pose и контакт шипов с газоном при дыхании и сгибании колена', () => {
  const { rig, mesh } = bind()
  hair.computeBoundingBox()
  expect(rig.head.getWorldPosition(new Vector3()).y + hair.boundingBox!.max.y).toBeCloseTo(
    bindHeight,
    5,
  )
  const { position } = body.attributes
  const studs = Array.from({ length: position.count }, (_, i) => i).filter(
    (i) => position.getY(i) === 0,
  )
  expect(studs.length).toBeGreaterThan(0)
  const point = new Vector3()
  for (const raised of [false, true]) {
    for (const time of [0, 1, 2, 3, 4]) {
      setStance(rig, time, raised)
      mesh.updateMatrixWorld(true)
      for (const i of studs) {
        mesh.getVertexPosition(i, point)
        if (raised && position.getX(i) > 0) expect(point.y).toBeGreaterThan(0.1)
        else expect(point.y).toBeCloseTo(0, 6)
      }
    }
  }
})

test('При сгибании швы не расходятся, общая геометрия допускает независимую анимацию', () => {
  const { mesh, rig } = bind()
  const other = bind()
  const mixer = new AnimationMixer(mesh)
  const track = new NumberKeyframeTrack('Head.rotation[y]', [0, 1], [0, 1])
  mixer.clipAction(new AnimationClip('look', 1, [track])).play()
  mixer.update(0.4)
  expect(rig.head.rotation.y).toBeCloseTo(0.4)
  expect(other.rig.head.rotation.y).toBe(0)
  mixer.stopAllAction()
  setStance(rig, 0, true)
  mesh.updateMatrixWorld(true)
  const { position } = body.attributes
  const seams = new Map<string, Vector3>()
  const rest = new Vector3()
  let moved = 0
  for (let i = 0; i < position.count; i++) {
    other.mesh.getVertexPosition(i, rest)
    const point = mesh.getVertexPosition(i, new Vector3())
    if (point.distanceTo(rest) > 0.1) moved++
    const key = rest
      .toArray()
      .map((n) => Math.round(n * 1e6))
      .join(',')
    const match = seams.get(key)
    if (match) expect(point.distanceTo(match)).toBeLessThan(1e-5)
    else seams.set(key, point)
  }
  expect(moved).toBeGreaterThan(0)
})
