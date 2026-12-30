import { expect, test } from 'bun:test'
import { Color, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'

import { createBeardGeometry } from '@/game/player/geometry/BeardGeometry'
import { createHairGeometry } from '@/game/player/geometry/HairGeometry'
import { createHeadGeometry, recolorHead } from '@/game/player/geometry/HeadGeometry'
import { headContour } from '@/game/player/geometry/HeadShape'
import {
  baseAppearance,
  beardStyles,
  eyebrowStyles,
  faceShapes,
  hairStyles,
  jawShapes,
  noseShapes,
} from '@/game/player/player.config'

import type { PlayerAppearance } from '@/game/player/player.config'
import type { BufferGeometry } from 'three'

/** Сопоставляет размеры буферов. */
const checkBuffers = (geometry: BufferGeometry) => {
  const { position, normal, color, uv } = geometry.attributes
  const index = geometry.getIndex()!
  expect(index.count).toBeGreaterThan(0)
  expect(index.count % 3).toBe(0)
  expect(index.array.every(i => i < position.count)).toBe(true)
  for (const data of [position, normal, color, uv]) {
    expect(data.count).toBe(position.count)
    expect(data.array.every(Number.isFinite)).toBe(true)
  }
  expect(uv.array.every(v => v >= 0 && v <= 1)).toBe(true)
  const n = new Vector3()
  for (let i = 0; i < normal.count; i++) {
    if (Math.abs(n.fromBufferAttribute(normal, i).length() - 1) > 1e-5) {
      throw new Error(`Неверная нормаль у вершины ${i}`)
    }
  }
}

// Проверяем переднюю поверхность до самого зрачка или линии смыкания губ.
// Точки в широкой и вытянутой голове смещаются вместе с контурами лица.
/** Определяет отсутствие препятствия. */
const unobstructed = (geometry: BufferGeometry, point: number[]) => {
  const [x, y, z] = point
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const ray = new Raycaster(
    new Vector3(x / 1000, y / 1000, 0.3),
    new Vector3(0, 0, -1),
    0,
    0.3 - z / 1000,
  )
  expect(ray.intersectObject(new Mesh(geometry, material), false)).toHaveLength(0)
  material.dispose()
}

for (const shape of faceShapes) {
  const player: PlayerAppearance = {
    ...baseAppearance,
    face: { ...baseAppearance.face, shape },
  }
  test(`Причёски на голове ${shape} не закрывают глаза`, () => {
    const contour = headContour(shape)
    const variants = new Set<string>()
    for (const style of hairStyles) {
      const hair = createHairGeometry({ ...player, hair: { ...player.hair, style } })
      if (style === 'bald') {
        expect(hair.attributes.position.count).toBe(0)
        continue
      }
      checkBuffers(hair)
      unobstructed(hair, contour(-32, 65, 89))
      unobstructed(hair, contour(32, 65, 89))
      hair.computeBoundingBox()
      variants.add(
        [
          hair.index!.count,
          ...hair.boundingBox!.min.toArray(),
          ...hair.boundingBox!.max.toArray(),
        ].join('/'),
      )
    }
    expect(variants.size).toBe(hairStyles.length - 1)
  })

  test(`Голова ${shape} и все формы челюсти с бородой оставляют губы открытыми`, () => {
    for (const jaw of jawShapes) {
      const face = { ...player.face, jaw }
      const contour = headContour(shape, jaw)
      checkBuffers(createHeadGeometry({ ...player, face }))
      for (const style of beardStyles) {
        const beard = createBeardGeometry({ ...player, face, beard: { ...player.beard, style } })
        if (style === 'clean') {
          expect(beard.attributes.position.count).toBe(0)
          continue
        }
        checkBuffers(beard)
        unobstructed(beard, contour(0, -1, 89))
        unobstructed(beard, contour(16, -1, 85))
      }
    }
  })
}

test('Нос и брови независимо изменяют геометрию', () => {
  const shapes = new Set<string>()
  for (const nose of noseShapes) {
    for (const eyebrows of eyebrowStyles) {
      const head = createHeadGeometry({
        ...baseAppearance,
        face: { ...baseAppearance.face, nose, eyebrows },
      })
      checkBuffers(head)
      shapes.add(head.attributes.position.array.join(','))
    }
  }
  expect(shapes.size).toBe(noseShapes.length * eyebrowStyles.length)
})

test('Кожа над губой обращена вперёд, тёмные ноздри разделены перегородкой', () => {
  const ray = new Raycaster(new Vector3(), new Vector3(0, 0, -1))
  const skin = new Color(baseAppearance.skinTone)
  for (const nose of noseShapes) {
    const head = createHeadGeometry({ ...baseAppearance, face: { ...baseAppearance.face, nose } })
    const mesh = new Mesh(head)
    /** Получает очередную выборку. */
    const sample = (x: number, y: number) => {
      ray.ray.origin.set(x / 1000, y / 1000, 0.15)
      const [hit] = ray.intersectObject(mesh, false)
      const { a, b, c, normal } = hit.face!
      const { color } = head.attributes
      const red = new Vector3(color.getX(a), color.getX(b), color.getX(c))
      return { normal, shade: red.dot(hit.barycoord!) / skin.r }
    }
    const y = nose === 'long' ? 17 : 20
    for (const sign of [-1, 1]) {
      for (const x of [3, 9, 15]) {
        const lip = sample(sign * x, 13)
        expect(lip.normal.z).toBeGreaterThan(0.85)
        expect(lip.shade).toBeCloseTo(1, 5)
      }
      expect(sample(sign * 9, y).shade).toBeLessThan(0.3)
      expect(sample(sign * 2, y).shade).toBeGreaterThan(0.8)
    }
  }
})

test('Смена контура сохраняет размеры глаз, губ и ушей', () => {
  const segments = [
    [
      [16, 65, 86],
      [48, 66, 79.8],
    ],
    [
      [0, -8, 86],
      [0, 4, 88],
    ],
    [
      [0, -1, 89],
      [25, -1, 80],
    ],
    [
      [82, 24, -3],
      [88, 83, -7],
    ],
  ] as const
  for (const shape of faceShapes) {
    for (const jaw of jawShapes) {
      const contour = headContour(shape, jaw)
      for (const [a, b] of segments) {
        const from = new Vector3(...contour(...a))
        const to = new Vector3(...contour(...b))
        expect(from.distanceTo(to)).toBeCloseTo(new Vector3(...a).distanceTo(new Vector3(...b)), 5)
      }
    }
  }
})

test('Цвет кожи, глаз и бровей меняется без перестроения и потери исходных оттенков', () => {
  const head = createHeadGeometry(baseAppearance)
  const { position, color, normal } = head.attributes
  const original = color.array.slice()
  const index = head.index
  for (const patch of [
    { skinTone: '#43271c' },
    { face: { ...baseAppearance.face, eyeColor: '#5078a2' } },
    { hair: { ...baseAppearance.hair, color: '#b88f45' } },
  ]) {
    const changed = { ...baseAppearance, ...patch }
    recolorHead(head, changed)
    expect(head.index).toBe(index)
    expect(head.attributes.position).toBe(position)
    expect(head.attributes.normal).toBe(normal)
    expect(head.attributes.color).toBe(color)
    expect(color.array).not.toEqual(original)
    expect(color.array).toEqual(createHeadGeometry(changed).attributes.color.array)
    recolorHead(head, baseAppearance)
    expect(color.array).toEqual(original)
  }
})
