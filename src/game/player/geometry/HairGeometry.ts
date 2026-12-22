import { Color, type BufferGeometry } from 'three'
import { HeadSurface } from './HeadGeometry'

type Profile = [x: number, y: number, z: number][]

// Половины контуров от середины лба до затылка. Передние пряди зачёсаны
// в сторону, у висков срез короче, за ушами волосы сходят на нет у шеи.
const hairline: Profile = [
  [0, 135, 87],
  [15, 136, 86],
  [32, 136, 82],
  [49, 130, 76],
  [60, 119, 68],
  [63, 103, 65],
  [69, 96, 58],
  [72, 79, 49],
  [73, 52, 44],
  [75, 50, 35],
  [79, 78, 26],
  [81, 84, 12],
  [82, 83, -6],
  [82, 74, -23],
  [80, 56, -34],
  [77, 34, -38],
  [68, 21, -54],
  [56, 17, -70],
  [39, 15, -83],
  [19, 14, -90],
  [0, 13, -93],
]

const temples: Profile = [
  [0, 148, 95],
  [15, 150, 92],
  [32, 148, 87],
  [49, 143, 81],
  [61, 132, 74],
  [67, 121, 65],
  [71, 111, 58],
  [75, 100, 51],
  [77, 93, 44],
  [80, 92, 37],
  [81, 96, 28],
  [83, 103, 14],
  [84, 102, -5],
  [84, 94, -22],
  [82, 78, -35],
  [81, 63, -44],
  [76, 53, -58],
  [65, 49, -80],
  [47, 46, -97],
  [25, 43, -105],
  [0, 42, -108],
]

const sides: Profile = [
  [0, 174, 93],
  [17, 171, 91],
  [35, 168, 88],
  [50, 164, 82],
  [64, 156, 72],
  [69, 149, 63],
  [75, 143, 56],
  [78, 136, 49],
  [80, 132, 42],
  [82, 128, 34],
  [83, 126, 24],
  [84, 124, 12],
  [85, 122, -5],
  [84, 119, -25],
  [81, 111, -42],
  [77, 106, -55],
  [71, 99, -70],
  [60, 94, -87],
  [44, 90, -102],
  [24, 87, -111],
  [0, 85, -114],
]

const ridge: Profile = [
  [0, 190, 68],
  [14, 192, 70],
  [28, 185, 67],
  [41, 186, 65],
  [53, 181, 58],
  [60, 177, 51],
  [68, 170, 45],
  [70, 167, 39],
  [73, 162, 32],
  [74, 160, 23],
  [74, 158, 15],
  [74, 155, 5],
  [75, 152, -7],
  [74, 148, -23],
  [71, 145, -40],
  [67, 141, -55],
  [62, 137, -71],
  [53, 134, -86],
  [39, 132, -96],
  [23, 131, -104],
  [0, 130, -107],
]

// Сходящиеся пряди над лбом. Разные вершины гребней разбивают силуэт на
// короткие плоскости, ловящие свет при повороте головы.
function forelock(hair: HeadSurface, path: Profile, width: number) {
  const [root, end] = hair.row([path[0], path[3]])
  let prev = Array(5).fill(root)
  for (const [x, y, z] of path.slice(1, 3)) {
    const current = hair.row([
      [x - width, y, z - 5],
      [x, y, z + 3, hair.color.clone().multiplyScalar(1.6)],
      [x + width, y, z - 7],
      [x, y - 10, z - 10],
    ])
    current.push(current[0])
    hair.join(prev, current)
    prev = current
  }
  hair.join(prev, Array(5).fill(end))
}

export function createHairGeometry(hairColor: string): BufferGeometry {
  const color = new Color(hairColor)
  const hair = new HeadSurface(color)
  function ring(profile: Profile, sweep: number, tint: number) {
    const points = [...profile, ...profile.slice(1, -1).reverse()]
    const indices = hair.row(
      points.map(([x, y, z], i) => {
        const side = i < profile.length ? 1 : -1
        const front = Math.max(0, z) / 90
        const wave = Math.sin(1.6 * i)
        const tone = color.clone().multiplyScalar(tint * (1 + 0.22 * wave))
        return [
          side * x + sweep * front,
          y + front * ((side * x * sweep) / 150 + wave * 1.8),
          z + wave,
          tone,
        ]
      }),
    )
    indices.push(indices[0])
    return indices
  }
  const roots = ring(
    hairline.map(([x, y, z]) => [x * 0.87, y + 6, z * 0.87]),
    0,
    0.6,
  )
  const edge = ring(hairline, 0, 1)
  const mid = ring(temples, 1, 0.88)
  const upper = ring(sides, 5, 1.05)
  const crest = ring(ridge, 10, 1.2)
  const crown = ring(
    ridge.map(([x, y, z]) => [x * 0.63, y * 0.6 + 80, z * 0.66 - 13]),
    6,
    1.05,
  )
  const [tip] = hair.row([[8, 200, 16]])
  const [base] = hair.row([[0, 95, 0]])
  hair.join(Array(roots.length).fill(base), roots)
  hair.join(roots, edge)
  hair.join(edge, mid)
  hair.join(mid, upper)
  hair.join(upper, crest)
  hair.join(crest, crown)
  hair.join(crown, Array(crown.length).fill(tip))
  forelock(
    hair,
    [
      [-56, 129, 68],
      [-52, 148, 78],
      [-36, 176, 82],
      [-9, 195, 63],
    ],
    14,
  )
  forelock(
    hair,
    [
      [-43, 136, 76],
      [-38, 155, 84],
      [-19, 184, 89],
      [11, 198, 56],
    ],
    16,
  )
  forelock(
    hair,
    [
      [-14, 135, 84],
      [-11, 149, 94],
      [5, 177, 96],
      [36, 195, 64],
    ],
    16,
  )
  forelock(
    hair,
    [
      [13, 137, 82],
      [21, 160, 93],
      [34, 180, 85],
      [53, 191, 54],
    ],
    14,
  )
  forelock(
    hair,
    [
      [34, 134, 76],
      [43, 154, 84],
      [50, 178, 76],
      [66, 176, 48],
    ],
    13,
  )
  return hair.finish()
}
