import { clamp, distance, move } from '@/football/simulation/geometry'

import type { Field, Point } from '@/football/simulation/model'

interface Marker extends Point {
  id: number
}
interface Bounds extends Point {
  halfWidth: number
  halfHeight: number
}

/** Сдвигает только графический символ мяча из-под номера. Координата факта остаётся на траектории. */
export const ballSymbol = (ball: Point, players: Marker[]) => {
  if (players.every(p => distance(p, ball) > 2.25)) return ball
  let best = ball
  let clearance = 0
  for (let radius = 2.65; radius < 6; radius += 1) {
    for (let i = 0; i < 12; i++) {
      const sample = move(ball, i * 30, radius)
      const gap = Math.min(...players.map(p => distance(p, sample)))
      if (gap >= 2.55) return sample
      if (gap > clearance) {
        clearance = gap
        best = sample
      }
    }
  }
  return best
}

/** Раскладывает подписи в метрах SVG, резервируя места под маркеры, мяч и имя выделенного игрока. */
export const pitchLabels = (
  players: Marker[],
  names: Record<number, string>,
  selected: number,
  ball: Point,
  field: Field,
) => {
  const occupied: Bounds[] = [
    ...players.map(p => ({ x: p.x, y: p.y, halfWidth: 2.5, halfHeight: 2.5 })),
    { ...ball, halfWidth: 1, halfHeight: 1 },
  ]
  const order = [...players].sort((a, b) => Number(b.id === selected) - Number(a.id === selected))
  return order.map(p => {
    const text = names[p.id] ?? String(p.id)
    const halfWidth = Math.min(10, Math.max(2.6, 0.75 * text.length + 0.6))
    let best: Point = p
    let cost = Infinity
    for (const lateral of [0, -1, 1, -2, 2]) {
      for (let row = 1; row <= 9; row++) {
        for (const side of [1, -1]) {
          const x = clamp(
            p.x + lateral * (halfWidth + 3),
            halfWidth - 5,
            field.length + 5 - halfWidth,
          )
          const y = p.y + side * (1.25 + row * 3)
          if (y < -3.4 || y > field.width + 3.4) continue
          const overlap = occupied.filter(
            q =>
              Math.abs(x - q.x) < halfWidth + q.halfWidth && Math.abs(y - q.y) < 1.5 + q.halfHeight,
          ).length
          const penalty = distance(p, { x, y }) + overlap * 100
          if (penalty < cost) {
            best = { x, y }
            cost = penalty
          }
        }
        if (cost < 5) break
      }
      if (cost < 5) break
    }
    occupied.push({ ...best, halfWidth, halfHeight: 1.5 })
    return { ...best, id: p.id, from: p, text, halfWidth, displaced: distance(p, best) > 5 }
  })
}
