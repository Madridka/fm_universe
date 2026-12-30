import { expect, test } from 'bun:test'

import { ResourcePool } from '@/game/player/PlayerResources'

/** Подбирает материал поверхности. */
const material = () => {
  return {
    color: 'white',
    disposed: 0,
    dispose() {
      this.disposed++
    },
  }
}

test('Деталь живёт до освобождения последнего слота', () => {
  const pool = new ResourcePool<ReturnType<typeof material>>()
  const a = pool.slot()
  const b = pool.slot()
  const initial = a.use('white', material)
  expect(b.use('white', material)).toBe(initial)
  expect(a.use('white', material)).toBe(initial)
  a.clear()
  a.clear()
  expect(initial.disposed).toBe(0)
  b.clear()
  expect(initial.disposed).toBe(1)
  expect(b.use('white', material)).not.toBe(initial)
  b.clear()
})

test('Перекраска разделяет общий ресурс и сохраняет собственный буфер', () => {
  const pool = new ResourcePool<ReturnType<typeof material>>()
  const a = pool.slot()
  const b = pool.slot()
  const original = a.use('white', material)
  b.use('white', material)
  /** Наносит цвет поверхности. */
  const paint = (color: string) =>
    a.use(
      color,
      () => ({ ...material(), color }),
      value => {
        value.color = color
      },
    )
  const blue = paint('blue')
  expect(blue).not.toBe(original)
  expect(original.color).toBe('white')
  expect(paint('red')).toBe(blue)
  expect(blue.color).toBe('red')
  expect(paint('white')).toBe(original)
  expect(blue.disposed).toBe(1)
  b.clear()
  a.clear()
  expect(original.disposed).toBe(1)
})

test('Многократная смена вариантов не оставляет неиспользуемых записей', () => {
  const pool = new ResourcePool<ReturnType<typeof material>>()
  const slots = Array.from({ length: 11 }, () => pool.slot())
  const created: ReturnType<typeof material>[] = []
  for (let i = 0; i < 500; i++) {
    slots[i % slots.length].use(String(i), () => {
      const item = material()
      created.push(item)
      return item
    })
  }
  expect(created.filter(item => item.disposed === 0)).toHaveLength(slots.length)
  for (const slot of slots) slot.clear()
  expect(created.every(item => item.disposed === 1)).toBe(true)
})
