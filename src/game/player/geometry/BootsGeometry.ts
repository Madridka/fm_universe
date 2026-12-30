import { BufferGeometry, Color, Float32BufferAttribute } from 'three'

import { paintUV } from '@/game/player/materials/KitTexture'

import type { Vector3Tuple } from 'three'

// Сечения от пятки до носка в миллиметрах относительно лодыжки.
// Носок смещён к большому пальцу, подошва приподнята под сводом и на конце.
type Section = [z: number, x: number, width: number, base: number, top: number, crown: number]

const sections: Section[] = [
  [-75, 0, 15, 15, 81, 8],
  [-69, 0, 31, 12, 104, 15],
  [-53, 0, 43, 12, 113, 24],
  [-33, 0, 48, 12, 105, 37],
  [0, 0, 50, 12, 92, 45],
  [29, 1, 49, 16, 100, 38],
  [52, 3, 47, 17, 114, 22],
  [72, 4, 48, 14, 99, 21],
  [92, 3, 51, 12, 85, 20],
  [111, 1, 55, 12, 73, 19],
  [132, -1, 56, 12, 64, 17],
  [154, -4, 54, 12, 59, 20],
  [179, -8, 49, 14, 56, 20],
  [198, -12, 39, 18, 52, 17],
  [208, -14, 25, 21, 46, 13],
  [212, -14, 11, 24, 40, 6],
]

/** Вычисляет профиль поверхности. */
const profile = ([z, x, w, base, top, crown]: Section, side: number): Vector3Tuple[] => {
  const ankle = z >= -53 && z < 52
  const slant = z >= 29 && z <= 111 ? 13 : 0
  const sole = base + 11
  return [
    [x, base, z],
    [x + side * w * 0.85, base, z],
    [x + side * w, base + 4, z],
    [x + side * (w - 1), sole, z - slant],
    [x + side * w, sole + (top - sole) * 0.35, z - slant * 0.7],
    [x + side * (w * 0.72 + crown * 0.28), top - (top - sole) * 0.23, z - slant * 0.3],
    [x + side * crown, ankle ? top : top - 3, z],
    [x, ankle ? top - 5 : top, z],
  ]
}

type Finish = Color | 'leather' | 'trim' | 'panel' | 'sole' | 'laces' | 'laceShadow'

/** Формирует сетку бутс. */
export const createBootsGeometry = (): BufferGeometry => {
  const white = new Color(0xffffff)
  const rubber = new Color(0x111117)
  const cordShadow = new Color(0.42, 0.42, 0.42)
  const stud = new Color(0x898778)
  const positions: number[] = []
  const colors: number[] = []
  const uv: number[] = []
  const indices: number[] = []
  const cos = Math.cos(0.12)
  const sin = Math.sin(0.12)

  for (const foot of [1, -1]) {
    /** Добавляет вершину поверхности. */
    const vertex = ([x, y, z]: Vector3Tuple, finish: Finish) => {
      const index = positions.length / 3
      positions.push(
        (foot * (155 + x * cos + z * sin)) / 1000,
        y / 1000,
        (z * cos - x * sin - 55) / 1000,
      )
      const color = finish instanceof Color ? finish : finish === 'laceShadow' ? cordShadow : white
      const [u, v] =
        paintUV[finish instanceof Color ? 'white' : finish === 'laceShadow' ? 'laces' : finish]
      colors.push(color.r, color.g, color.b)
      uv.push(u / 1024, 1 - v / 1024)
      return index
    }

    /** Добавляет треугольник по трём вершинам. */
    const triangle = (a: number, b: number, c: number, side = 1) => {
      if (foot * side > 0) indices.push(a, b, c)
      else indices.push(c, b, a)
    }

    for (const side of [-1, 1]) {
      const halves = sections.map(section => profile(section, side))
      for (let j = 0; j < 7; j++) {
        let prev: Finish | undefined
        let a = 0
        let b = 0
        for (let i = 1; i < halves.length; i++) {
          const [z] = sections[i]
          let color: Finish = 'leather'
          if (j <= 2) color = 'sole'
          else if (z <= -53 || (j === 5 && z <= 132)) color = 'trim'
          else if (j === 6 && z <= 132) color = rubber
          else if (j >= 3 && j <= 4 && z === 52) color = 'panel'
          if (color !== prev) {
            a = vertex(halves[i - 1][j], color)
            b = vertex(halves[i - 1][j + 1], color)
            prev = color
          }
          const c = vertex(halves[i][j], color)
          const d = vertex(halves[i][j + 1], color)
          triangle(a, b, c, side)
          triangle(c, b, d, side)
          a = c
          b = d
        }
      }
      for (const end of [-1, 1]) {
        const cap = halves[end < 0 ? 0 : halves.length - 1].map(p => vertex(p, 'leather'))
        for (let i = 1; i < cap.length - 1; i++) triangle(cap[0], cap[i], cap[i + 1], end * side)
      }
    }

    // Шнурки перекинуты через язычок на двух высотах, концы уходят в кожу.
    for (let i = 6; i < 10; i++) {
      for (const over of [-1, 1]) {
        const [z, x, , , y, w] = sections[over > 0 ? i : i + 1]
        const [z2, x2, , , y2, w2] = sections[over > 0 ? i + 1 : i]
        const rows = [-2.4, 2.4].map(offset => {
          const dy = (offset * (y2 - y)) / (z2 - z)
          const light = offset > 0 ? 'laces' : 'laceShadow'
          return [
            vertex([x - w - 3, y - 8 + dy + over * 0.4, z + offset], light),
            vertex([x - w + 1, y - 1 + dy + over * 0.8, z + offset], light),
            vertex(
              [(x + x2) / 2, (y + y2) / 2 + 3 + over * 1.5 + dy, (z + z2) / 2 + offset],
              light,
            ),
            vertex([x2 + w2 - 1, y2 - 1 + dy + over * 0.8, z2 + offset], light),
            vertex([x2 + w2 + 3, y2 - 8 + dy + over * 0.4, z2 + offset], light),
          ]
        })
        for (let j = 0; j < 4; j++) {
          triangle(rows[0][j], rows[1][j], rows[0][j + 1])
          triangle(rows[0][j + 1], rows[1][j], rows[1][j + 1])
        }
      }
    }

    /** Размещает шип на подошве. */
    const addStud = (x: number, z: number) => {
      const start = positions.length / 3
      for (let i = 0; i < 5; i++) {
        const angle = (2 * Math.PI * i) / 5
        const dx = Math.sin(angle)
        const dz = Math.cos(angle)
        vertex([x + dx * 6.5, 0, z + dz * 6.5], stud)
        vertex([x + dx * 10, 20, z + dz * 10], rubber)
        const a = start + i * 2
        const b = start + ((i + 1) % 5) * 2
        triangle(a, b, a + 1)
        triangle(a + 1, b, b + 1)
        if (i > 0 && i < 4) triangle(start, b, a)
      }
    }
    for (const sign of [-1, 1]) {
      addStud(sign * 21, -46)
      addStud(sign * 25, -9)
      addStud(sign * 31, 89)
      addStud(sign * 32, 126)
      addStud(sign * 28 - 4, 159)
    }
    addStud(-8, 184)
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
