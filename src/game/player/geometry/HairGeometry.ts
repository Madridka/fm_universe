import { Color, MathUtils, Vector3 } from 'three'

import { HeadSurface } from '@/game/player/geometry/HeadGeometry'
import { headContour } from '@/game/player/geometry/HeadShape'
import { scalpPoint } from '@/game/player/geometry/Scalp'

import type { HairStyle, PlayerAppearance } from '@/game/player/player.config'
import type { BufferGeometry } from 'three'

type Profile = [x: number, y: number, z: number][]

/** Фиксирует параметры на время операции. */
const lock = (hair: HeadSurface, path: Lock[], tone = 1, axis = 'x', segments = 6) => {
  const basis = axis === 'x' ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)
  let previous: number[] = []
  for (let i = 0; i < path.length; i++) {
    const [x, y, z, width, depth = width] = path[i]
    let row: number[]
    if (!width) {
      const [tip] = hair.row([[x, y, z]], hair.color.clone().multiplyScalar(tone * 0.88))
      row = Array(segments + 1).fill(tip)
    } else {
      const [a, b, c] = path[i - 1]
      const [d, e, f] = path[i + 1]
      const tangent = new Vector3(d - a, e - b, f - c).normalize()
      const v = new Vector3().crossVectors(tangent, basis).normalize()
      const u = new Vector3().crossVectors(v, tangent)
      row = hair.row(
        Array.from({ length: segments }, (_, j) => {
          const angle = (2 * Math.PI * j) / segments + 0.13 * i
          const p = new Vector3(x, y, z)
            .addScaledVector(u, width * Math.cos(angle))
            .addScaledVector(v, depth * Math.sin(angle))
          const tint = hair.color.clone().multiplyScalar(tone * (1 + 0.16 * Math.cos(3 * angle)))
          return [p.x, p.y, p.z, tint]
        }),
      )
      row.push(row[0])
    }
    if (previous.length) hair.join(previous, row)
    previous = row
  }
}

/** Строит гребень ирокеза. */
const mohawk = (hair: HeadSurface) => {
  // Гребень сужается к затылку. Кожа остаётся открытой по обе стороны.
  for (let i = 0; i <= 13; i++) {
    const a = i * 0.245 - 0.51
    const s = Math.sin(a),
      c = Math.cos(a)
    const y = 83 + 95 * s,
      z = -10 - 98 * c
    const h = (16 + 38 * Math.max(0, s) + Math.sin(4 * i) * 5) * (i === 13 ? 0.4 : 1)
    lock(
      hair,
      [
        [0, y - 23 * s, z + 23 * c, 0],
        [0, y, z, 13 + 6 * s, 21],
        [0, y + h * 0.62 * s, z - h * 0.62 * c, 11, 18],
        [3 * Math.cos(i), y + h * s, z - h * c, 0],
      ],
      0.97 + 0.11 * Math.sin(i * 3),
    )
  }
}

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
/** Формирует переднюю прядь. */
const forelock = (hair: HeadSurface, path: Profile, width: number) => {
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

/** Строит короткую причёску. */
const shortHair = (hair: HeadSurface) => {
  const color = hair.color
  /** Строит кольцо вершин. */
  const ring = (profile: Profile, sweep: number, tint: number) => {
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
}

// Высота линии роста слева и справа, включая узкий бакенбард перед ухом
// и вырез над ушной раковиной. Столбцы соответствуют сечениям черепа.
const columns = [0, 1, 2, 3, 4, 5, 6, 6.35, 6.55, 6.8, 7, 7.5, 8, 8.35, 9, 10, 11, 12]
const cut = [134, 135, 136, 136, 131, 118, 101, 72, 59, 77, 85, 88, 82, 56, 38, 29, 25, 24]
const fade = [134, 135, 136, 136, 135, 130, 120, 115, 113, 111, 109, 105, 99, 91, 85, 78, 74, 73]
const receding = [143, 145, 151, 160, 164, 158, 133, 84, 69, 78, 85, 88, 82, 56, 38, 29, 25, 24]

/** Закрывает торец сетки. */
const cap = (hair: HeadSurface, style: HairStyle) => {
  const line = style === 'receding' ? receding : style === 'shortFade' ? fade : cut
  const sides = [
    ...columns,
    ...columns
      .slice(1, -1)
      .reverse()
      .map(c => -c),
  ]
  const volume = {
    buzzCut: 0,
    receding: 3,
    shortFade: 13,
    sidePart: 17,
    slickBack: 10,
    medium: 15,
    messy: 19,
    spiky: 9,
    curlyShort: 11,
    curlyMedium: 23,
    afro: 45,
    long: 13,
    ponytail: 7,
    manBun: 8,
    bald: 0,
    short: 0,
    mohawk: 0,
  }[style]
  let previous: number[] | undefined
  // Срез заходит под поверхность черепа. Дальше волосы следуют его высоте,
  // а объём нарастает от висков к макушке.
  for (const t of [-1, 0, 0.13, 0.29, 0.47, 0.65, 0.82, 0.94]) {
    const row = hair.row(
      sides.map((column, i) => {
        const start = line[columns.indexOf(Math.abs(column))]
        const h = MathUtils.lerp(start, 179, Math.max(0, t))
        const [x, , z] = scalpPoint(Math.abs(column), h)
        const top = MathUtils.smoothstep(h, 114, 179)
        const wave = Math.sin(i * 2.4 + t * 1.8)
        const rise = MathUtils.smoothstep(t, 0, 0.52)
        const bulk = volume * rise * (1 + 0.06 * wave)
        const radius = t < 0 ? -12 : 3.8 + bulk
        const swept = style === 'slickBack' ? -12 * top : 0
        const side = style === 'sidePart' ? 8 * top : 0
        const tone = t < 0 ? 0.55 : 0.9 + 0.14 * rise + wave * 0.09
        return [
          Math.sign(column) * x * (1 + radius / 80) + side,
          h + top * radius + (t < 0 ? -1 : 0),
          z + ((z + 10) * radius) / 95 + swept,
          hair.color.clone().multiplyScalar(tone),
        ]
      }),
    )
    row.push(row[0])
    if (previous) hair.join(previous, row)
    previous = row
  }
  const [peak] = hair.row([
    [style === 'sidePart' ? 8 : 0, 183 + volume, style === 'slickBack' ? -22 : -10],
  ])
  hair.join(previous!, Array(previous!.length).fill(peak))
}

// Прядь из эллиптических сечений вдоль ломаной. Касательная задаёт ось
// сечения. Заострённые концы и все кольца входят в общий буфер причёски.
type Lock = [x: number, y: number, z: number, radius: number, depth?: number]

/** Формирует причёску с пробором. */
const parted = (hair: HeadSurface) => {
  // Две группы прядей расходятся от бокового пробора, более длинные
  // образуют асимметричную волну над лбом.
  for (let i = 0; i < 5; i++) {
    const z = 77 - i * 22
    lock(
      hair,
      [
        [-39, 151 + 3 * i, z - 10, 0],
        [-20, 171 + 5 * i, z, 17, 15],
        [18, 188 + 2 * i, z - 7, 17, 16],
        [55, 174 - 2 * i, z - 22, 16, 13],
        [81, 115, z - 50, 0],
      ],
      1.18 - i * 0.05,
      'y',
    )
    lock(
      hair,
      [
        [-44, 153 + 4 * i, z - 16, 0],
        [-59, 157 + 3 * i, z - 21, 14, 14],
        [-75, 135, z - 32, 12, 14],
        [-79, 98, z - 44, 0],
      ],
      0.97,
      'y',
    )
  }
}

/** Строит зачёсанные назад пряди. */
const sweptBack = (hair: HeadSurface, style: HairStyle) => {
  for (let i = -3; i <= 3; i++) {
    const x = i * 19
    const drop = i * i * 2.8
    const bun = style === 'manBun'
    lock(
      hair,
      [
        [x * 0.93, 134 - drop * 0.5, 77 - drop, 0],
        [x, 158 - drop, 78 - drop, 13, 10],
        [x * 1.06, 184 - drop, 44 - drop, 15, 11],
        [x, 190 - drop, -14, 15, 10],
        [x * (bun ? 0.45 : 0.79), (bun ? 184 : 167) - drop, -73, 14, 10],
        [x * 0.29, bun ? 172 : 110, bun ? -82 : -110, 0],
      ],
      1.08 + 0.11 * Math.cos(i * 2),
    )
  }
}

/** Формирует отдельные пучки волос. */
const tufts = (hair: HeadSurface, messy: boolean) => {
  for (let row = 0; row < 4; row++) {
    for (let i = -3; i <= 3; i++) {
      const k = i + row * 7
      const x = i * (row === 0 ? 18 : 20) + 4 * Math.sin(k)
      const z = 69 - row * 39 - (row === 0 ? i * i * 2.6 : 0)
      const y = 176 - i * i * 2.5 - (row - 2) ** 2 * 4
      const dx = messy ? 30 * Math.cos(k * 1.9) : x * 0.24
      const dz = messy ? 26 * Math.sin(k) : z * 0.31
      const h = (messy ? 36 : 49) + 11 * Math.cos(7.7 * k)
      lock(
        hair,
        [
          [x, y - 15, z, 0],
          [x, y + 9, z, 18, 20],
          [x + dx * 0.3, y + 22, z + dz * 0.4, messy ? 15 : 10, 11],
          [x + dx, y + h, z + dz, 0],
        ],
        1.01 + 0.14 * Math.sin(k),
        'x',
        5,
      )
    }
  }
}

/** Формирует верхнюю часть фейда. */
const fadeTop = (hair: HeadSurface) => {
  // Короткие плоские пряди направлены вперёд. За высоким срезом висков
  // остаётся объём только на теменной части.
  for (let i = -3; i <= 3; i++) {
    const x = i * 16
    const drop = i * i * 1.7
    lock(
      hair,
      [
        [x * 0.9, 165 - drop, -24, 0],
        [x, 189 - drop, 10, 14, 9],
        [x, 184 - drop, 52 - drop, 15, 11],
        [x - 3, 167 - drop, 77 - drop, 11, 9],
        [x - 8, 143 - drop, 89 - drop, 0],
      ],
      1 + 0.13 * Math.sin(i * 2.6),
    )
  }
}

/** Формирует чёлку. */
const fringe = (hair: HeadSurface, messy: boolean) => {
  for (let i = -3; i <= 3; i++) {
    const x = i * 18
    const side = i * i * 2.3
    const zig = Math.sin(i * 7.8)
    const sweep = messy ? 22 * Math.cos(i * 4.7) : 26
    lock(
      hair,
      [
        [x - 11, 168 - side, 38, 0],
        [x - 9, 179 - side, 64 - side, 19, 17],
        [x, 155 - side, 90 - side, 18, 15],
        [x + 0.45 * sweep, 132 - side + 5 * zig, 95 - side, 12, 9],
        [x + sweep, (messy ? 116 : 104) + 10 * zig - side * 0.45, 93 - side - (sweep * i) / 4, 0],
      ],
      1.01 + 0.15 * zig,
    )
  }
}

/** Строит пряди кудрявой причёски. */
const curls = (hair: HeadSurface, style: 'curlyShort' | 'curlyMedium' | 'afro') => {
  const afro = style === 'afro'
  const radius = { curlyShort: 14, curlyMedium: 22, afro: 27 }[style]
  const volume = { curlyShort: 12, curlyMedium: 27, afro: 54 }[style]
  // Шахматное смещение соседних рядов скрывает регулярную сетку локонов.
  for (let layer = 0; layer < 5; layer++) {
    const count = [17, 15, 12, 7, 2][layer]
    for (let i = 0; i < count; i++) {
      const angle = ((i + layer * 0.44) * 2 * Math.PI) / count
      const k = i + 17 * layer
      const r = radius * (1 + 0.14 * Math.sin(k * 4.2))
      const latitude = layer * 0.35 + 0.08 * Math.cos(k * 3)
      const front = Math.max(0, Math.cos(angle))
      const start = 115 + 30 * front - 29 * Math.max(0, -Math.cos(angle))
      const y = MathUtils.lerp(start, 177 + volume, Math.sin(latitude)) + 4 * Math.sin(2.1 * k)
      const inset = afro && layer === 0 ? 10 : 0
      const x = (78 + volume - radius * 0.25 - inset) * Math.sin(angle) * Math.cos(latitude)
      const z =
        (92 + volume - radius * 0.44 - 2 * inset * front) * Math.cos(angle) * Math.cos(latitude) -
        10
      lock(
        hair,
        [
          [x, y - r, z, 0],
          [x - r * 0.16, y - r * 0.43, z, r * 0.93],
          [x + r * 0.12, y + r * 0.37, z, r],
          [x, y + r, z + 0.16 * r, 0],
        ],
        1 + 0.21 * Math.sin(k * 9.7),
        'x',
        5,
      )
    }
  }
}

/** Определяет длины сегментов. */
const lengths = (hair: HeadSurface, long: boolean) => {
  for (let i = -5; i <= 5; i++) {
    const angle = i * 0.264
    const x = Math.sin(angle),
      z = -Math.cos(angle)
    const y = long ? -121 + 15 * Math.cos(i * 2.5) : -8 + 9 * Math.sin(i * 3.5)
    lock(
      hair,
      [
        [56 * x, 146, 70 * z - 11, 0],
        [84 * x, 115, 98 * z - 12, 23, 18],
        [87 * x, 63, 107 * z - 16, 23, 19],
        [83 * x, 14, 99 * z - 24, 21, 17],
        [88 * x, (y + 22) / 2, 90 * z - 29, 18, 16],
        [102 * x, y, 81 * z - 22 + 7 * Math.sin(i), 0],
      ],
      1 + 0.17 * Math.sin(i * 3.8),
    )
  }
}

/** Собирает волосы в хвост или пучок. */
const tied = (hair: HeadSurface, bun: boolean) => {
  if (bun) {
    lock(
      hair,
      [
        [0, 139, -71, 0],
        [0, 168, -78, 25, 23],
        [0, 178, -87, 21],
        [0, 193, -91, 41, 36],
        [0, 216, -90, 37, 31],
        [0, 227, -86, 0],
      ],
      0.94,
      'x',
      10,
    )
  } else {
    lock(
      hair,
      [
        [0, 127, -75, 0],
        [0, 124, -104, 35, 29],
        [0, 119, -126, 16],
        [0, 103, -142, 32, 28],
        [0, 53, -147, 36, 27],
        [0, 3, -136, 27, 21],
        [5, -56, -151, 19, 15],
        [12, -89, -164, 0],
      ],
      0.91,
      'x',
      9,
    )
  }
}

/** Строит причёску по поверхности головы. */
export const createHairGeometry = (appearance: PlayerAppearance): BufferGeometry => {
  const { style } = appearance.hair
  const hair = new HeadSurface(new Color(), headContour(appearance.face.shape))
  if (style === 'short') shortHair(hair)
  else if (style === 'mohawk') mohawk(hair)
  else if (style !== 'bald') {
    cap(hair, style)
    switch (style) {
      case 'shortFade':
        fadeTop(hair)
        break
      case 'sidePart':
        parted(hair)
        break
      case 'slickBack':
      case 'ponytail':
      case 'manBun':
        sweptBack(hair, style)
        if (style !== 'slickBack') tied(hair, style === 'manBun')
        break
      case 'spiky':
      case 'messy':
        tufts(hair, style === 'messy')
        if (style === 'messy') fringe(hair, true)
        break
      case 'medium':
      case 'long':
        lengths(hair, style === 'long')
        if (style === 'medium') fringe(hair, false)
        break
      case 'curlyShort':
      case 'curlyMedium':
      case 'afro':
        curls(hair, style)
        break
    }
  }
  return hair.finish()
}
