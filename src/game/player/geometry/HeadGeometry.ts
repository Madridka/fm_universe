import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

import { headContour } from '@/game/player/geometry/HeadShape'
import { scalp } from '@/game/player/geometry/Scalp'

import type { Coordinates } from '@/game/player/geometry/HeadShape'
import type { EyebrowStyle, NoseShape, PlayerAppearance } from '@/game/player/player.config'

// Контуры в миллиметрах относительно сустава головы. У каждой точки можно
// переопределить цвет, например, на границе губ или у корней волос.
type Point = [x: number, y: number, z: number, tint?: Color]

const skin = 0,
  fixed = 1,
  irisZone = 2,
  browZone = 3

export class HeadSurface {
  private readonly positions: number[] = []
  private readonly colors: number[] = []
  private readonly uv: number[] = []
  private readonly indices: number[] = []
  private readonly smoothing: number[] = []
  private readonly zones: number[] = []
  private readonly palette = new Map<Color, number>()
  private readonly closed: Coordinates[] = []

  constructor(
    readonly color: Color,
    private readonly contour: (x: number, y: number, z: number) => Coordinates,
  ) {}

  /** Регистрирует зону окраски поверхности головы. */
  pigment(zone: number, color = new Color()) {
    this.palette.set(color, zone)
    return color
  }

  /** Сглаживает переход на указанном ряду вершин. */
  soften(row: number[], amount: number) {
    for (const i of row) this.smoothing[i] = amount
  }

  /** Формирует ряд вершин поверхности. */
  row(points: Point[], color = this.color, blink?: (x: number) => Coordinates) {
    return points.map(([px, py, pz, tint = color]) => {
      const [x, y, z] = this.contour(px, py, pz)
      const index = this.positions.length / 3
      this.uv.push(
        Math.min(1, Math.max(0, (100 + x) / 200)),
        Math.min(1, Math.max(0, (50 + y) / 250)),
      )
      this.colors.push(tint.r, tint.g, tint.b)
      this.zones.push(this.palette.get(tint) ?? skin)
      this.positions.push(x / 1000, y / 1000, z / 1000)
      if (blink) this.closed[index] = this.contour(...blink(px))
      return index
    })
  }

  // Граница двух оттенков с общей геометрией и разными атрибутами цвета.
  /** Назначает оттенок указанным вершинам. */
  tint(row: number[], color: Color) {
    return row.map(i => {
      const index = this.positions.length / 3
      const start = 3 * i
      this.colors.push(color.r, color.g, color.b)
      this.zones.push(this.palette.get(color) ?? skin)
      if (this.closed[i]) this.closed[index] = this.closed[i]
      this.uv.push(this.uv[2 * i], this.uv[2 * i + 1])
      this.positions.push(
        this.positions[start],
        this.positions[start + 1],
        this.positions[start + 2],
      )
      return index
    })
  }

  /** Добавляет грань по трём вершинам. */
  private triangle(a: number, b: number, c: number) {
    // Уголки глаз и рта, а также концы дополнительных рядов сходятся в точку.
    if (a !== b && b !== c && a !== c) this.indices.push(a, b, c)
  }

  // Направление диагонали от нижнего ряда к верхнему, относительно центра лица.
  /** Соединяет ряды лица по заданной диагонали, чтобы контролировать сгиб поверхности. */
  join(low: number[], high: number[], diagonal: 'inward' | 'outward' = 'inward') {
    for (let i = 1; i < low.length; i++) {
      const a = low[i - 1],
        b = low[i],
        c = high[i - 1],
        d = high[i]
      if (diagonal === 'outward') {
        this.triangle(a, b, d)
        this.triangle(a, d, c)
      } else {
        this.triangle(a, b, c)
        this.triangle(c, b, d)
      }
    }
  }

  /** Завершает текущий этап работы. */
  finish(mirror = false) {
    const geometry = new BufferGeometry()
    const count = this.positions.length / 3
    if (mirror) {
      const size = this.indices.length
      for (let i = 0; i < count; i++) {
        this.positions.push(
          -this.positions[3 * i],
          this.positions[3 * i + 1],
          this.positions[3 * i + 2],
        )
        this.colors.push(this.colors[3 * i], this.colors[3 * i + 1], this.colors[3 * i + 2])
        this.zones.push(this.zones[i])
        this.uv.push(1 - this.uv[2 * i], this.uv[2 * i + 1])
      }
      for (let i = 0; i < size; i += 3) {
        this.indices.push(
          count + this.indices[i],
          count + this.indices[i + 2],
          count + this.indices[i + 1],
        )
      }
    }
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    geometry.setIndex(this.indices)
    geometry.computeVertexNormals()
    if (!this.smoothing.length) return geometry
    // У радужки и кожи могут оказаться одинаковые оттенки, но объединять их
    // вершины при сварке нельзя. Временная метка участвует в ключе mergeVertices.
    geometry.setAttribute('zone', new Float32BufferAttribute(this.zones, 1))

    // У одной точки на разных гранях свои нормали. Смешиваем их со средней
    // нормалью только на отмеченных контурах, сохраняя часть излома.
    const corners = geometry.toNonIndexed()
    corners.computeVertexNormals()
    const normals = corners.getAttribute('normal')
    const flat = new Vector3()
    const smooth = new Vector3()
    for (let i = 0; i < this.indices.length; i++) {
      const vertex = this.indices[i]
      const weight = this.smoothing[vertex % count]
      if (!weight) continue
      smooth.fromBufferAttribute(geometry.attributes.normal, vertex)
      // На оси симметрии поперечные составляющие двух половин сокращаются.
      if (mirror && this.positions[3 * vertex] === 0) smooth.setX(0).normalize()
      flat.fromBufferAttribute(normals, i).lerp(smooth, weight).normalize()
      normals.setXYZ(i, flat.x, flat.y, flat.z)
    }
    const result = mergeVertices(corners, 1e-6)
    result.userData.zones = result.getAttribute('zone').array
    result.userData.shades = result.getAttribute('color').array.slice()
    result.deleteAttribute('zone')
    // У границы века несколько копий с разными нормалями и цветами.
    // Индекс после сварки позволяет найти их все на обеих половинах лица.
    const closed: Coordinates[] = []
    for (let i = 0; i < this.indices.length; i++) {
      const target = this.closed[this.indices[i] % count]
      if (target) closed[result.index!.getX(i)] = target
    }
    const blink: number[] = []
    const position = result.getAttribute('position')
    closed.forEach(([x, y, z], i) => {
      const ox = position.getX(i)
      blink.push(
        i,
        ox,
        position.getY(i),
        position.getZ(i),
        (Math.sign(ox) * x) / 1000,
        y / 1000,
        z / 1000,
      )
    })
    result.userData.blink = new Float32Array(blink)
    result.userData.blinkAmount = 0
    return result
  }
}

// Буфер лица индивидуален. Двигаем только контуры глаз, сохраняя исходные
// координаты для точного возвращения из любой промежуточной фазы.
/** Обновляет степень закрытия век. */
export const setHeadBlink = (geometry: BufferGeometry, amount: number) => {
  const t = Math.max(0, Math.min(1, amount))
  if (geometry.userData.blinkAmount === t) return
  geometry.userData.blinkAmount = t
  const points: Float32Array = geometry.userData.blink
  const position = geometry.getAttribute('position')
  for (let i = 0; i < points.length; i += 7) {
    position.setXYZ(
      points[i],
      points[i + 1] * (1 - t) + points[i + 4] * t,
      points[i + 2] * (1 - t) + points[i + 5] * t,
      points[i + 3] * (1 - t) + points[i + 6] * t,
    )
  }
  position.needsUpdate = true
}

// В памяти остаются исходные коэффициенты оттенков, а на GPU меняется только
// один атрибут. Повторная перекраска не накапливает погрешность преобразования.
/** Обновляет цвета головы без перестроения сетки. */
export const recolorHead = (
  geometry: BufferGeometry,
  appearance: PlayerAppearance,
  details = true,
) => {
  const { zones, shades } = geometry.userData
  const colors = geometry.getAttribute('color')
  const hair = new Color(appearance.hair.color)
  // Для светлых волос оставляем контраст с кожей, у базового игрока
  // сохраняем исходный коэффициент 1.35.
  const brow = hair.multiplyScalar(1.35 / (1 + 2.8 * Math.max(0, hair.g - 0.015)))
  const palette = [
    new Color(appearance.skinTone),
    new Color(),
    new Color(appearance.face.eyeColor),
    brow,
  ]
  for (let i = 0; i < colors.count; i++) {
    if (!details) {
      const { r, g, b } = palette[skin]
      colors.setXYZ(i, r, g, b)
      continue
    }
    const { r, g, b } = palette[zones[i]]
    colors.setXYZ(i, r * shades[i * 3], g * shades[i * 3 + 1], b * shades[i * 3 + 2])
  }
  colors.needsUpdate = true
}

/** Формирует область рта. */
const mouth = (face: HeadSurface, lower: number[], upper: number[]) => {
  const warm = face.color.clone().multiply(new Color('#e5beb8'))
  const lip = warm.clone().multiplyScalar(0.72)
  const shadow = warm.clone().multiplyScalar(0.1)
  const [corner] = face.row([[25, -1, 80]])
  const [lipCorner] = face.tint([corner], lip)
  const bottom = face.row(
    [
      [0, -8, 86],
      [8, -7, 85],
      [16, -5, 82],
    ],
    warm,
  )
  const lowerLip = face.row(
    [
      [0, -2.5, 89],
      [8, -2, 88],
      [16, -2, 85],
    ],
    warm,
  )
  const opening = face.row(
    [
      [0, -1, 89],
      [8, -0.5, 88],
      [16, -1, 85],
    ],
    shadow,
  )
  const upperLip = face.row(
    [
      [0, 0.5, 89],
      [8, 1, 88],
      [16, 0, 85],
    ],
    lip,
  )
  const top = face.row(
    [
      [0, 4, 88],
      [8, 5.5, 87],
      [16, 3, 84],
    ],
    lip,
  )
  // Кожа огибает угол рта непрерывно, цвет губ остаётся внутри их контура.
  const below = [...face.tint(bottom, face.color), corner]
  const above = [...face.tint(top, face.color), corner]
  const rows = [bottom, lowerLip, opening, upperLip, top]
  for (const row of rows) row.push(lipCorner)
  face.join(lower.slice(0, 4), below)
  for (let i = 1; i < rows.length; i++) face.join(rows[i - 1], rows[i])
  face.join(above, upper.slice(0, 4))
  const side = face.row([
    [37, 4, 74.5],
    [52, 9, 61.5],
    [65.5, 15, 39],
  ])
  const line = [corner, ...side, upper[7]]
  face.join(lower.slice(3, 8), line, 'outward')
  face.join(line, upper.slice(3, 8), 'outward')
  face.soften(above, 0.32)
  face.soften(below, 0.32)
  face.soften(side, 0.62)
}

/** Строит профиль носа. */
const nose = (
  face: HeadSurface,
  lip: number[],
  middle: number[],
  bridge: number[],
  shape: NoseShape,
) => {
  const dark = face.color.clone().multiplyScalar(0.16)
  const tip = face.color.clone().multiply(new Color('#fff6ef'))
  /** Формирует сечение. */
  const section = (points: Point[], projection = 6) => {
    const width = { standard: 1, narrow: 0.81, wide: 1.14, long: 0.97 }[shape]
    return face.row(
      points.map(([x, y, z, tint]) => {
        const length = shape === 'long' ? (42 - y) / 25 : 0
        return [x * width, y - 3.2 * length, z + projection * length * (1 - x / 24), tint]
      }),
    )
  }
  // Кожа над губой следует ширине и высоте носа, но не его выступу.
  // Поворот поверхности вниз начинается у самой кромки ноздрей.
  const philtrum = section(
    [
      [0, 16.5, 86.4],
      [5.5, 18, 87.6],
      [12.5, 18.5, 86],
      [17, 20, 85],
    ],
    0,
  )
  const underside = section([
    [0, 17.5, 95],
    [5.5, 18.5, 94.5],
    [12.5, 19, 92.5],
    [17, 20.5, 90.5],
  ])
  const nostril = section([
    [0, 21, 103.8],
    [7, 21.5, 100.5],
    [13.5, 21, 96.5],
    [18.5, 23, 91.5],
  ])
  const wings = section([
    [0, 24.5, 106.5, tip],
    [7, 24.5, 104.5, tip],
    [14.5, 25, 98],
    [19, 26, 92],
  ])
  const point = section([
    [0, 29, 108, tip],
    [6.5, 29, 106.5, tip],
    [13.5, 29.5, 97.5],
    [18, 30, 91],
  ])
  const ridge = section([
    [0, 36, 105.5],
    [6, 36, 103],
    [12, 35, 94.5],
    [17, 35, 89],
  ])
  face.join(lip.slice(0, 4), philtrum)
  face.join(philtrum, underside)
  face.join(underside.slice(0, 2), nostril.slice(0, 2))
  face.join(face.tint(underside.slice(1, 3), dark), face.tint(nostril.slice(1, 3), dark))
  face.join(underside.slice(2), nostril.slice(2))
  face.join(nostril, wings)
  face.join(wings, point)
  face.join(point, ridge)
  face.join(ridge, bridge.slice(0, 4))
  // Складка у крыла носа постепенно переходит в плоскость щеки.
  const [crease] = face.row([[22, 20, 85]])
  face.join([lip[3], lip[4]], [philtrum[3], crease], 'outward')
  face.join([philtrum[3], crease], [underside[3], crease])
  face.join([underside[3], crease, lip[4]], [nostril[3], middle[0], middle[1]])
  face.join([nostril[3], middle[0]], [wings[3], middle[0]])
  face.join([wings[3], middle[0]], [point[3], middle[0]])
  face.join([point[3], middle[0]], [ridge[3], bridge[3]])
  face.soften(philtrum, 0.38)
  face.soften([crease, ...wings, ...point], 0.42)
  face.soften(ridge, 0.34)
}

/** Формирует область глаза. */
const eye = (face: HeadSurface, low: number[], high: number[], style: EyebrowStyle) => {
  // Линия смыкания проходит ниже центра зрачка. Уголки остаются на месте,
  // верхнее веко проходит большую часть пути, нижнее слегка поднимается.
  /** Находит точку смыкания век в миллиметрах относительно сустава головы. */
  const closed = (x: number): Coordinates => {
    // Все ряды радужки и блика сходятся в три точки по ширине радужки.
    // Так при закрытии светлые грани полностью скрыты даже в профиль.
    const dx = Math.abs(x - 32) > 8 ? x - 32 : Math.round((x - 32) / 5) * 5
    const d = Math.abs(dx)
    return [32 + dx, 63.5 + d * (x < 32 ? 0.045 : 0.095), 88.6 - d * (x < 32 ? 0.08 : 0.46)]
  }
  const shadow = face.color.clone().multiply(new Color('#e3c7bc'))
  const crease = shadow.clone().multiplyScalar(0.69)
  const brow = face.pigment(browZone)
  const white = face.pigment(fixed, new Color('#d3cfc9'))
  const iris = face.pigment(irisZone)
  const pupil = face.pigment(fixed, new Color('#120c09'))
  const [inner, outer] = face.row(
    [
      [16, 65, 86],
      [48, 66, 79.8],
    ],
    crease,
  )
  const socket = face.row(
    [
      [13, 62, 86],
      [24, 57, 87],
      [40, 58, 84],
      [52, 64, 78],
    ],
    face.color.clone().lerp(shadow, 0.65),
  )
  face.soften(socket, 0.45)
  const base = face.row(
    [
      [22, 61, 87],
      [33, 59, 86.5],
      [44, 62, 82.5],
    ],
    shadow,
  )
  const lid = face.row(
    [
      [21, 69.5, 88],
      [33, 71, 88],
      [44, 69, 83],
    ],
    crease,
    x => {
      const [, y, z] = closed(x)
      return [x, y + 1.6, z]
    },
  )
  const fold = face.row(
    [
      [14, 70, 86],
      [24, 74, 87],
      [41, 75, 84],
      [52, 71, 77],
    ],
    shadow,
  )
  const lower = [inner, ...base, outer]
  const upper = [inner, ...lid, outer]
  face.join(low.slice(2, 6), socket)
  face.join([socket[0], socket[0], socket[1], socket[2], socket[3]], lower)
  face.join(upper, [fold[0], fold[1], fold[2], fold[3], fold[3]])
  face.join([socket[0], inner], [fold[0], fold[0]])
  face.join([outer, socket[3]], [fold[3], fold[3]])

  // Белок, радужка и веки используют общую границу, так что глаза остаются
  // в глазнице и при взгляде сбоку. Зрачок слегка перекрыт верхним веком.
  const bottom = face.row(
    [
      [22, 63, 87.5],
      [27.5, 62.2, 88],
      [32, 61.9, 88.3, iris],
      [36.5, 62.2, 87],
      [44, 64.3, 83],
    ],
    white,
    closed,
  )
  const top = face.row(
    [
      [22, 68, 88],
      [27, 69, 88.4],
      [32, 69, 88.8, pupil],
      [37, 68.7, 87],
      [44, 67.5, 83],
    ],
    white,
    closed,
  )
  const middle = face.row(
    [
      [22, 65, 88],
      [26.2, 65, 88.7],
      [32, 65, 89, pupil],
      [37.8, 65, 87.4],
      [44, 66, 83.5],
    ],
    white,
    closed,
  )
  for (const row of [top, middle, bottom]) {
    row.unshift(inner)
    row.push(outer)
  }
  face.join(
    [inner, base[0], base[1], base[1], base[1], base[2], outer],
    [inner, ...face.tint(bottom.slice(1, -1), shadow), outer],
  )
  face.join(
    [inner, ...face.tint(top.slice(1, -1), brow), outer],
    [inner, lid[0], lid[1], lid[1], lid[1], lid[2], outer],
  )
  /** Формирует ряд радужной оболочки. */
  const irisRow = (row: number[], edge: Color) => {
    const [left, right] = face.tint([row[2], row[4]], edge)
    return [left, row[3], right]
  }
  const irisBottom = irisRow(bottom, iris)
  const irisTop = irisRow(top, pupil)
  const irisMiddle = irisRow(middle, iris)
  const glint = face.row(
    [
      [26.4, 67, 88.7, iris],
      [29, 67, 88.9],
      [30, 67, 89, face.pigment(fixed, new Color('#dfdfda'))],
      [31, 67, 89],
      [32, 67, 89],
      [37.6, 67, 87.2],
    ],
    pupil,
    closed,
  )
  const lit = [inner, middle[1], ...face.tint([glint[0], glint[5]], white), middle[5], outer]
  face.join(bottom.slice(0, 3), middle.slice(0, 3))
  face.join(middle.slice(0, 3), lit.slice(0, 3))
  face.join(lit.slice(0, 3), top.slice(0, 3))
  face.join(bottom.slice(-3), middle.slice(-3))
  face.join(middle.slice(-3), lit.slice(-3))
  face.join(lit.slice(-3), top.slice(-3))
  const [left, right] = face.row(
    [
      [29, 65, 89],
      [35, 65, 88.5],
    ],
    pupil,
    closed,
  )
  face.join(
    [irisBottom[0], irisBottom[0], irisBottom[1], irisBottom[2], irisBottom[2]],
    [irisMiddle[0], left, irisMiddle[1], right, irisMiddle[2]],
  )
  face.join([irisMiddle[0], left, irisMiddle[1], irisMiddle[1], irisMiddle[1], right], glint)
  face.join([right, irisMiddle[2]], [glint[5], glint[5]])
  face.join(glint, [irisTop[0], irisTop[0], irisTop[1], irisTop[1], irisTop[1], irisTop[2]])

  const [baseY, topY] = {
    standard: [
      [76, 77.5, 80, 78],
      [81, 84, 85, 79],
    ],
    thin: [
      [77, 79, 81, 78],
      [80, 82, 83, 79],
    ],
    thick: [
      [75, 76, 78, 76],
      [83, 86, 87, 79],
    ],
    straight: [
      [77, 77, 77.5, 77],
      [83, 83, 82, 79],
    ],
    arched: [
      [76, 79, 82, 76],
      [81.5, 85, 88, 78],
    ],
  }[style]
  const browBase = face.row([
    [12, baseY[0], 92],
    [26, baseY[1], 93],
    [42, baseY[2], 87],
    [55, baseY[3], 76],
  ])
  const browTop = face.row([
    [13, topY[0], 92],
    [26, topY[1], 93],
    [42, topY[2], 87],
    [56, topY[3], 75],
  ])
  face.join(fold, browBase)
  face.join(face.tint(browBase, brow), face.tint(browTop, brow))
  face.join(browTop, high.slice(2, 6))
  face.join(
    [low[1], low[2], socket[0], fold[0], browBase[0], browTop[0]],
    [low[1], low[1], low[1], high[1], high[1], high[2]],
  )
  face.join(
    [low[5], low[6], low[6], high[6], high[6], high[6]],
    [socket[3], fold[3], browBase[3], browTop[3], high[5], high[5]],
  )
}

/** Формирует ухо. */
const ear = (face: HeadSurface) => {
  const shade = face.color.clone().multiply(new Color('#e4c2b9'))
  const hollow = shade.clone().multiplyScalar(0.52)
  const root = face.row([
    [68, 68, 9],
    [68, 47, 10],
    [69, 27, 5],
    [70, 23, -6],
    [72, 28, -15],
    [75, 52, -20],
    [75, 72, -19],
    [73, 84, -10],
    [72, 84, 1],
  ])
  const rim = face.row([
    [80, 66, 13],
    [80, 46, 12],
    [80, 28, 6],
    [82, 24, -3],
    [85, 30, -12],
    [90, 53, -19],
    [91, 73, -15],
    [88, 83, -7],
    [83, 82, 4],
  ])
  const ridge = face.row([
    [83, 65, 9],
    [84, 48, 8],
    [82, 36, 4],
    [84, 33, -3],
    [86, 38, -8],
    [89, 53, -13],
    [90, 69, -10],
    [87, 78, -6],
    [85, 75, 3],
  ])
  const fold = face.row(
    [
      [82, 63, 5],
      [84, 51, 5],
      [83, 44, 2],
      [83, 40, -3],
      [84, 43, -5],
      [85, 53, -8],
      [84, 64, -6],
      [84, 71, -4],
      [83, 71, 0],
    ],
    shade,
  )
  const [hole] = face.row([[78, 54, 3]], hollow)
  const [back] = face.row([[73, 57, -12]], shade)
  const rows = [Array(10).fill(back), root, rim, ridge, fold, Array(10).fill(hole)]
  for (const row of [root, rim, ridge, fold]) row.push(row[0])
  for (let i = 1; i < rows.length; i++) face.join(rows[i - 1], rows[i])
}

/** Строит линию челюсти. */
const jawline = (face: HeadSurface, lower: number[], stubble: Color) => {
  const shade = face.color.clone().multiplyScalar(0.9)
  const [bottom] = face.row([[0, -9, 4]], shade)
  // От подбородка по челюсти до затылка. Уши и шея перекрывают основание черепа.
  const jaw = face.row(
    [
      [0, -44, 68],
      [10, -43.5, 67],
      [19, -42, 64],
      [29, -38, 57],
      [43, -31, 43],
      [55, -22, 23],
      [61, -13, 4],
      [62, -7, -13],
      [60, -3, -28],
      [52, 0, -48],
      [39, 3, -63],
      [21, 5, -72],
      [0, 6, -75],
    ],
    stubble,
  )
  const chin = face.row(
    [
      [0, -27, 85.5],
      [10, -27, 84.5],
      [19, -26, 81],
      [29, -24, 74],
      [45, -20, 58],
      [57, -15, 35],
      [64, -6, 9],
      [67, 3, -10],
      [65, 9, -31],
      [57, 12, -56],
      [43, 15, -74],
      [24, 17, -85],
      [0, 18, -89],
    ],
    stubble,
  )
  // Два коротких контура задают поворот подбородка и скат к шее.
  // У угла челюсти они сходятся с исходным контуром.
  const underside = face.row(
    [
      [0, -39.5, 51],
      [10, -39, 50],
      [18, -37, 47],
      [27, -33.5, 41],
      [36, -28.5, 31],
    ],
    shade,
  )
  const bevel = face.row(
    [
      [0, -36.5, 81.5],
      [10, -36, 80.5],
      [19, -34.5, 77],
      [29, -31.5, 69],
      [44, -26, 51.5],
    ],
    stubble,
  )
  const base = [...underside, jaw[5]]
  const curve = [...bevel, jaw[5]]
  face.join(Array(base.length).fill(bottom), base)
  face.join(base, jaw.slice(0, 6), 'outward')
  face.join(Array(jaw.length - 5).fill(bottom), jaw.slice(5))
  face.join(jaw.slice(0, 6), curve, 'outward')
  face.join(curve, chin.slice(0, 6), 'outward')
  face.join(jaw.slice(5), chin.slice(5))
  // К контуру рта челюсть сужается. Здесь короче диагональ к наружной точке.
  face.join(chin.slice(0, 8), lower.slice(0, 8), 'outward')
  face.join(chin.slice(7), lower.slice(7))
  face.soften(underside, 0.5)
  face.soften(jaw.slice(0, 5), 0.28)
  face.soften(bevel, 0.42)
  face.soften(chin.slice(0, 6), 0.48)
}

/** Строит среднюю часть лица. */
const midface = (face: HeadSurface, upper: number[], cheeks: number[], noseShape: NoseShape) => {
  // От крыла носа к уху. У скулы контуры идут по дуге, а к виску
  // дополнительные рёбра заканчиваются на существующих вершинах.
  const middle = face.row([
    [23, 28, 85.5],
    [36, 26.5, 82],
    [52, 28.5, 72],
    [60, 30, 62],
    [66.5, 32, 50.5],
    [71.5, 34, 33],
  ])
  const cheekbone = face.row([
    [0, 42, 102.5],
    [6.5, 42, 99],
    [13, 42, 90.5],
    [23, 40, 86.5],
    [37.5, 38.5, 84],
    [53, 39, 75],
    [61.5, 40, 65.5],
    [68, 41, 54],
    [73, 42, 36],
  ])
  nose(face, upper, middle, cheekbone, noseShape)
  face.join(
    [upper[4], upper[5], upper[5], upper[6], upper[6], upper[7]],
    [...middle.slice(1), upper[7]],
  )
  face.join([...middle, upper[7]], [...cheekbone.slice(3), cheeks[7]], 'outward')
  face.join(cheekbone, [...cheeks.slice(0, 6), cheeks[6], cheeks[6], cheeks[7]])
  face.join(upper.slice(7), cheeks.slice(7))
  face.soften(middle, 0.68)
  face.soften(cheekbone.slice(0, 3), 0.35)
  face.soften(cheekbone.slice(3), 0.56)
  face.soften(cheeks.slice(2, 7), 0.62)
}

/** Создаёт геометрию головы и черт лица. */
export const createHeadGeometry = (appearance: PlayerAppearance): BufferGeometry => {
  const { shape, jaw, nose, eyebrows } = appearance.face
  const face = new HeadSurface(new Color(), headContour(shape, jaw))
  const stubble = face.color.clone().multiply(new Color('#e3e3e9'))
  const lowerTone = stubble.clone().lerp(face.color, 0.58)
  const lower = face.row(
    [
      [0, -14, 84.5, lowerTone],
      [8, -14, 83.5, lowerTone],
      [17, -13, 81.5, lowerTone],
      [26, -10, 78.5, lowerTone],
      [39, -6, 70, lowerTone],
      [54, 0, 54.5, lowerTone],
      [66, 8, 31, lowerTone],
      [71, 16, 2],
      [69, 20, -30],
      [61, 24, -61],
      [46, 27, -81],
      [25, 28, -94],
      [0, 29, -98],
    ],
    stubble,
  )
  const upper = face.row(scalp.upper)
  const cheeks = face.row(scalp.cheeks)
  const forehead = face.row(scalp.forehead)
  const temples = face.row(scalp.temples)
  const crown = face.row(scalp.crown)
  const [top] = face.row([[0, 179, -10]])
  jawline(face, lower, stubble)
  mouth(face, lower, upper)
  face.join(lower.slice(7), upper.slice(7))
  midface(face, upper, cheeks, nose)
  face.soften(lower.slice(0, 7), 0.5)
  face.soften(upper.slice(0, 3), 0.3)
  face.soften(upper.slice(3, 7), 0.64)
  eye(face, cheeks, forehead, eyebrows)
  face.join(cheeks.slice(0, 2), forehead.slice(0, 2))
  face.join(cheeks.slice(6), forehead.slice(6))
  face.join(forehead, temples)
  face.join(temples, crown)
  face.join(crown, Array(crown.length).fill(top))
  ear(face)
  const geometry = face.finish(true)
  recolorHead(geometry, appearance)
  return geometry
}
