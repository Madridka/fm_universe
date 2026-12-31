import type { Contact, Field, Point } from '@/football/simulation/model'

/** Ограничивает число, по умолчанию до единичного интервала. */
export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
/** Копирует только координаты, без скрытых параметров участника. */
export const xy = ({ x, y }: Point) => ({ x, y })
/** Считает расстояние в метрах. */
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
/** Сохраняет нулевой вектор при отсутствии направления. */
export const normalize = ({ x, y }: Point) => {
  const length = Math.hypot(x, y) || 1
  return { x: x / length, y: y / length }
}
/** Измеряет азимут в градусах от продольной оси по часовой стрелке. */
export const bearing = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI
/** Выбирает кратчайший поворот в градусах со знаком. */
export const turn = (a: number, b: number) => ((b - a) % 360 + 540) % 360 - 180
/** Перемещает точку на заданное число метров. */
export const move = (p: Point, angle: number, metres: number): Point => ({
  x: p.x + Math.cos(angle * Math.PI / 180) * metres,
  y: p.y + Math.sin(angle * Math.PI / 180) * metres,
})
/** Ограничивает координаты прямоугольником поля. */
export const bound = (p: Point, f: Field) => ({ x: clamp(p.x, 0, f.length), y: clamp(p.y, 0, f.width) })
/** Включает граничные линии в игровую зону. */
export const inside = (p: Point, f: Field) => p.x >= 0 && p.y >= 0 && p.x <= f.length && p.y <= f.width
/** Поворачивает обе оси для команды, атакующей влево. */
export const relative = (p: Point, f: Field, dir: number) =>
  dir > 0 ? xy(p) : { x: f.length - p.x, y: f.width - p.y }
/** Определяет треть поля, фланг и штрафную относительно направления атаки. */
export const zone = (p: Point, f: Field, dir: number) => {
  const { x, y } = relative(p, f, dir)
  return {
    third: x < f.length / 3 ? 'own' : x > f.length * 2 / 3 ? 'final' : 'middle',
    side: y < f.width / 3 ? 'left' : y > f.width * 2 / 3 ? 'right' : 'centre',
    box: Math.abs(y - f.width / 2) <= 20.16 && Math.min(x, f.length - x) <= 16.5,
    advanced: x > f.length / 2,
  }
}
/** Возвращает центр атакуемых ворот. */
export const goal = (f: Field, dir: number) => ({ x: dir > 0 ? f.length : 0, y: f.width / 2 })
/** Измеряет видимый угол между стойками. */
export const aperture = (p: Point, g: Point) =>
  Math.abs(turn(bearing(p, { ...g, y: g.y - 3.66 }), bearing(p, { ...g, y: g.y + 3.66 })))
/** Проверяет сектор с включённой вершиной. */
export const inSector = (p: Point, q: Point, angle: number, half: number) =>
  distance(p, q) === 0 || Math.abs(turn(angle, bearing(p, q))) <= half
/** Проецирует на конечный отрезок, включая случай совпадающих концов. */
export const project = (p: Point, a: Point, b: Point) => {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))
  return { x: a.x + dx * t, y: a.y + dy * t, t }
}
/** Измеряет зазор до траектории в метрах. */
export const gap = (p: Point, a: Point, b: Point) => distance(p, project(p, a, b))
/** Находит ближайшего участника без изменения порядка массива. */
export const nearest = <T extends Point>(p: Point, list: T[]) =>
  list.reduce<T | undefined>((best, q) => !best || distance(p, q) < distance(p, best) ? q : best, undefined)
/** Ограничивает ценность пустого пространства радиусом 12 метров. */
export const space = (p: Point, list: Point[]) => Math.min(12, ...list.map(q => distance(p, q)))
/** Экстраполирует известное движение на указанное время в секундах. */
export const predict = (p: Contact, seconds: number, f: Field) => bound(move(p, p.heading, p.speed * seconds), f)
/** Решает уравнение равноускоренного движения до ограничения скорости. */
export const arrival = (metres: number, speed: number, acceleration: number, limit: number) => {
  if (metres <= 0) return 0
  if (limit <= 0) return Infinity
  const v = clamp(speed, 0, limit)
  if (acceleration <= 0) return v ? metres / v : Infinity
  const time = (limit - v) / acceleration
  const ramp = (v + limit) * time / 2
  return metres > ramp ? time + (metres - ramp) / limit :
    (Math.sqrt(v * v + 2 * acceleration * metres) - v) / acceleration
}
/** Сопоставляет время пролёта и достижимость линии по наблюдаемому движению. */
export const lane = (a: Point, b: Point, opponents: Contact[], speed = 16) => {
  const flight = distance(a, b) / Math.max(1, speed)
  return opponents.map(p => {
    const point = project(p, a, b)
    const time = flight * point.t
    const margin = distance(move(p, p.heading, p.speed * time), point) - 0.8 - Math.max(0, time - 0.2) * 2.4
    return { point, risk: clamp(0.65 - margin / 4), id: p.id }
  }).sort((u, v) => v.risk - u.risk)[0] ?? { point: xy(b), risk: 0, id: -1 }
}
