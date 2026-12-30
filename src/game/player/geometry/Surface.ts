import { BufferGeometry, Color, Float32BufferAttribute, Uint16BufferAttribute } from 'three'

import { atlasSize, neutralUV } from '@/game/player/kit/layout'
import { paintUV } from '@/game/player/materials/KitTexture'

import type { Joint } from '@/game/player/PlayerSkeleton'

// Две соседние кости и доля влияния второй. Оставляем четыре слота под skinning Three.js.
type Binding = Joint | [Joint, Joint, number]
/** Вершина сетки с координатами, привязкой к костям и развёрткой текстуры. */
export interface Point {
  x: number
  y: number
  z: number
  skin: Binding
  color?: Color
  shade?: number
  uv?: [number, number]
  kitUV?: [number, number]
}

const white = new Color(0xffffff)

export class Surface {
  private positions: number[] = []
  private colors: number[] = []
  private uvs: number[] = []
  private kitUVs: number[] = []
  private joints: number[] = []
  private weights: number[] = []
  private indices: number[] = []

  // Границы деталей в общей сетке. Не разбиваем SkinnedMesh на группы отрисовки.
  readonly parts = {
    body: { vertices: 0, triangles: 0 },
    clothing: { vertices: 0, triangles: 0 },
    accessories: { vertices: 0, triangles: 0 },
  }
  private lastVertex = 0
  private lastIndex = 0

  /** Фиксирует число вершин и граней добавленной части без разделения общей сетки. */
  finishPart(part: keyof Surface['parts']) {
    this.parts[part].vertices += this.positions.length / 3 - this.lastVertex
    this.parts[part].triangles += (this.indices.length - this.lastIndex) / 3
    this.lastVertex = this.positions.length / 3
    this.lastIndex = this.indices.length
  }

  /** Добавляет вершину и возвращает её индекс. */
  vertex({
    x,
    y,
    z,
    skin,
    color = white,
    shade = 1,
    uv = paintUV.white,
    kitUV = neutralUV,
  }: Point) {
    const [a, b, t] = Array.isArray(skin) ? skin : [skin, skin, 0]
    const index = this.positions.length / 3
    this.positions.push(x, y, z)
    this.colors.push(color.r * shade, color.g * shade, color.b * shade)
    this.uvs.push(uv[0] / 1024, 1 - uv[1] / 1024)
    this.kitUVs.push(kitUV[0] / atlasSize.width, 1 - kitUV[1] / atlasSize.height)
    this.joints.push(a.index, b.index, 0, 0)
    this.weights.push(1 - t, t, 0, 0)
    return index
  }

  /** Сравнивает длины диагоналей по квадратам расстояний без извлечения корня. */
  private distanceSq(a: number, b: number) {
    const p = this.positions
    const i = a * 3,
      j = b * 3
    return (p[i] - p[j]) ** 2 + (p[i + 1] - p[j + 1]) ** 2 + (p[i + 2] - p[j + 2]) ** 2
  }

  // Кольца идут снизу вверх, от +Z к +X. У зеркальной половины меняется обход.
  /** Соединяет соседние кольца по короткой диагонали с сохранением ориентации нормалей. */
  join(lower: number[], upper: number[], mirror = false) {
    for (let i = 0; i < lower.length - 1; i++) {
      const a = lower[i],
        b = lower[i + 1],
        c = upper[i],
        d = upper[i + 1]
      // Короткая диагональ не даёт вытянутых граней на пройме и сгибах.
      const difference = this.distanceSq(b, c) - this.distanceSq(a, d)
      if (Math.abs(difference) < 1e-8 ? i % 2 === 0 : difference < 0) {
        if (mirror) this.indices.push(a, c, b, b, c, d)
        else this.indices.push(a, b, c, b, d, c)
      } else {
        if (mirror) this.indices.push(a, d, b, a, c, d)
        else this.indices.push(a, b, d, a, d, c)
      }
    }
  }

  /** Закрывает контур веером треугольников с учётом зеркального обхода. */
  fan(center: number, edge: number[], mirror = false) {
    for (let i = 1; i < edge.length; i++) {
      if (mirror) this.indices.push(center, edge[i], edge[i - 1])
      else this.indices.push(center, edge[i - 1], edge[i])
    }
  }

  /** Обходит сечения профиля с шагом в радианах и замыкает каждое кольцо общей вершиной. */
  rings<T>(
    profile: T[],
    segments: number,
    sample: (row: T, angle: number) => Point,
    mirror = false,
    closeBase = false,
  ) {
    let last: number[] | undefined
    for (const row of profile) {
      const ring = Array.from({ length: segments }, (_, i) =>
        this.vertex(sample(row, (i * 2 * Math.PI) / segments)),
      )
      ring.push(ring[0])
      if (last) this.join(last, ring, mirror)
      else if (closeBase) this.fan(ring[0], ring.slice(1, -1), !mirror)
      last = ring
    }
  }

  /** Собирает буферы геометрии для отрисовки. */
  geometry() {
    const result = new BufferGeometry()
    result.setIndex(this.indices)
    result.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    result.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    result.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2))
    result.setAttribute('uv1', new Float32BufferAttribute(this.kitUVs, 2))
    result.setAttribute('skinIndex', new Uint16BufferAttribute(this.joints, 4))
    result.setAttribute('skinWeight', new Float32BufferAttribute(this.weights, 4))
    result.computeVertexNormals()
    return result
  }
}
