import { expect, test } from 'bun:test'
import {
  createHeadGeometry,
  recolorHead,
  setHeadBlink,
} from '../src/game/player/geometry/HeadGeometry'
import { headContour } from '../src/game/player/geometry/HeadShape'
import { baseAppearance, faceShapes } from '../src/game/player/player.config'

test('Оба века смыкаются у зрачка без расхождения границ кожи и глаз', () => {
  for (const shape of faceShapes) {
    const face = { ...baseAppearance.face, shape }
    const geometry = createHeadGeometry({ ...baseAppearance, face })
    const { position } = geometry.attributes
    const open = position.array.slice()
    const [center] = headContour(shape, face.jaw)(32, 65, 89)
    for (const t of [0.25, 0.8, 1, 0.5, 0]) {
      setHeadBlink(geometry, t)
      for (const side of [-1, 1]) {
        let upper = 0
        let lower = 0
        for (let i = 0; i < position.count; i++) {
          if (Math.abs(position.getX(i) * 1000 - side * center) > 1e-4) continue
          const y = open[3 * i + 1] * 1000
          if (Math.abs(y - 69) < 1e-4) upper++
          else if (Math.abs(y - 61.9) < 1e-4) lower++
          else continue
          expect(position.getY(i) * 1000).toBeCloseTo(y + (63.5 - y) * t, 4)
          if (t === 1) expect(position.getZ(i) * 1000).toBeCloseTo(88.6, 4)
        }
        expect(upper).toBeGreaterThan(1)
        expect(lower).toBeGreaterThan(1)
      }
    }
    expect(position.array).toEqual(open)
  }
})

test('Перекраска во время моргания сохраняет позу и исходную геометрию', () => {
  const head = createHeadGeometry(baseAppearance)
  const { position } = head.attributes
  const open = position.array.slice()
  setHeadBlink(head, 0.82)
  const closed = position.array.slice()
  const { version } = position
  setHeadBlink(head, 0.82)
  expect(position.version).toBe(version)
  const changed = { ...baseAppearance, skinTone: '#573529' }
  recolorHead(head, changed, false)
  recolorHead(head, changed)
  expect(position.array).toEqual(closed)
  setHeadBlink(head, 0)
  expect(head.attributes.position).toBe(position)
  expect(position.array).toEqual(open)
  expect(head.attributes.color.array).toEqual(createHeadGeometry(changed).attributes.color.array)
})
