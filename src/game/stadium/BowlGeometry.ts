import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three'

import { stadium } from '@/game/config/stadium.config'

// Одна геометрия на сторону чаши вместо отдельных объектов для ступеней и ограждений.
export class SurfaceBatch {
  private readonly positions: number[] = []
  private readonly colors: number[] = []
  private readonly indices: number[] = []
  private readonly tint = new Color()

  /** Разбивает четырёхугольник на треугольники. */
  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, start: number, end = start) {
    const i = this.positions.length / 3
    this.positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z)
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
    const t = this.tint.setHex(start)
    this.colors.push(t.r, t.g, t.b, t.r, t.g, t.b)
    if (end !== start) t.setHex(end)
    this.colors.push(t.r, t.g, t.b, t.r, t.g, t.b)
  }

  /** Собирает буферы геометрии для отрисовки. */
  geometry() {
    const result = new BufferGeometry()
    result.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    result.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    result.setIndex(this.indices)
    result.computeVertexNormals()
    return result
  }
}

/** Рассчитывает число секторов. */
export const sectorCount = (side: number, corners: number) => {
  if (side % 2) return corners
  return side % 4 === 0 ? stadium.longSideSectors : stadium.shortSideSectors
}

// u = [-0.5, 0.5] поперёк сектора, r — расстояние от центра скругления.
// На прямом участке r меняет только глубину, на дуге растёт ещё и ширина ряда.
export class Sector {
  private readonly cx: number
  private readonly cz: number
  private readonly azimuth: number
  private readonly arc: number
  private readonly length: number
  private readonly segments: number

  constructor(side: number, index: number, count: number) {
    const quadrant = Math.floor(side / 2)
    const angle = (quadrant * Math.PI) / 2
    const x = Math.sin(angle)
    const z = Math.cos(angle)
    const middle = (index + 0.5) / count - 0.5
    if (side % 2) {
      this.cx = quadrant < 2 ? stadium.centerX : -stadium.centerX
      this.cz = quadrant === 0 || quadrant === 3 ? stadium.centerZ : -stadium.centerZ
      this.arc = Math.PI / (2 * count)
      this.azimuth = angle + (index + 0.5) * this.arc
      this.length = 0
      this.segments = Math.ceil(12 / count)
    } else {
      const span = 2 * (quadrant % 2 === 0 ? stadium.centerX : stadium.centerZ)
      this.cx = x * stadium.centerX + z * span * middle
      this.cz = z * stadium.centerZ - x * span * middle
      this.azimuth = angle
      this.arc = 0
      this.length = span / count
      this.segments = 1
    }
  }

  /** Определяет ширину доступной области. */
  width(r: number) {
    return this.length + r * this.arc
  }

  /** Определяет угол вокруг вертикальной оси. */
  yaw(u: number) {
    return Math.PI + this.azimuth + u * this.arc
  }

  /** Вычисляет точку поверхности. */
  point(u: number, r: number, y: number) {
    // Все детали сектора следуют одним и тем же хордам, в том числе у краёв проёмов.
    const step = (u + 0.5) * this.segments
    const start = Math.floor(step)
    const angle = this.azimuth + (start / this.segments - 0.5) * this.arc
    const next = angle + this.arc / this.segments
    const x = Math.sin(angle)
    const z = Math.cos(angle)
    return new Vector3(
      this.cx + r * (x + (Math.sin(next) - x) * (step - start)) + u * this.length * z,
      y,
      this.cz + r * (z + (Math.cos(next) - z) * (step - start)) - u * this.length * x,
    )
  }

  /** Соединяет ряды вершин полосой граней. */
  strip(
    batch: SurfaceBatch,
    from: [number, number],
    to: [number, number],
    color: number,
    left = -0.5,
    right = 0.5,
    endColor = color,
  ) {
    const first = Math.floor((left + 0.5) * this.segments) + 1
    const last = Math.ceil((right + 0.5) * this.segments)
    let a = this.point(left, ...from)
    let d = this.point(left, ...to)
    for (let k = first; k <= last; k++) {
      const u = k === last ? right : k / this.segments - 0.5
      const b = this.point(u, ...from)
      const c = this.point(u, ...to)
      batch.quad(a, b, c, d, color, endColor)
      a = b
      d = c
    }
  }
}
