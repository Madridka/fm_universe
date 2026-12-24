import { Color, MathUtils } from 'three'
import type { PlayerRig, Limb } from '../PlayerSkeleton'
import type { PlayerAppearance, PlayerKit } from '../player.config'
import { armPoint, Surface, type Point } from './Surface'

// Y, половина ширины, глубина спереди и сзади, Z оси, амплитуда складок, затенение.
const shirt = [
  [1.009, 0.157, 0.106, 0.114, -0.053, 0.002, 0.62],
  [1.032, 0.176, 0.124, 0.134, -0.052, 0.004, 0.96],
  [1.068, 0.18, 0.13, 0.134, -0.052, 0.007, 1],
  [1.103, 0.171, 0.122, 0.121, -0.051, 0.006, 0.92],
  [1.142, 0.177, 0.125, 0.123, -0.048, 0.006, 1],
  [1.215, 0.175, 0.124, 0.118, -0.046, 0.006, 1],
  [1.289, 0.192, 0.133, 0.122, -0.043, 0.005, 1],
  [1.36, 0.196, 0.143, 0.126, -0.04, 0.003, 1],
  [1.418, 0.207, 0.146, 0.125, -0.038, 0.002, 1, 0.28],
  [1.478, 0.195, 0.132, 0.113, -0.035, 0.001, 1, 0.59],
  [1.522, 0.174, 0.109, 0.094, -0.034, 0, 1, 0.53],
  [1.558, 0.088, 0.09, 0.081, -0.034, 0, 0.91],
]

function neckline(front: number) {
  return 1.558 - 0.052 * Math.max(0, front) ** 4 - 0.008 * Math.max(0, -front)
}

// Расстояние от плеча, ширина, глубина, строка атласа, затенение.
const sleeves = {
  short: [
    [0.203, 0.051, 0.056, 996, 0.52],
    [0.218, 0.08, 0.086, 995, 0.82],
    [0.204, 0.081, 0.087, 982, 1],
    [0.133, 0.087, 0.096, 942, 1],
    [0.073, 0.087, 0.102, 902, 1],
  ],
  long: [
    [0.552, 0.024, 0.03, 996, 0.52],
    [0.57, 0.038, 0.043, 995, 0.82],
    [0.554, 0.039, 0.044, 982, 1],
    [0.535, 0.039, 0.045, 979, 0.87],
    [0.516, 0.044, 0.052, 974, 0.96],
    [0.46, 0.054, 0.06, 962, 1],
    [0.4, 0.064, 0.067, 949, 0.98],
    [0.35, 0.061, 0.061, 940, 0.97],
    [0.323, 0.058, 0.062, 930, 0.91],
    [0.292, 0.063, 0.065, 922, 1],
    [0.227, 0.073, 0.079, 911, 0.99],
    [0.16, 0.082, 0.089, 899, 1],
    [0.133, 0.087, 0.096, 894, 1],
    [0.073, 0.087, 0.102, 883, 1],
  ],
}

export function addShirt(
  surface: Surface,
  rig: PlayerRig,
  side: Limb,
  accessories: PlayerAppearance['accessories'],
) {
  const { sign, shoulder } = side
  const { hips, spine, chest, size } = rig
  const { build } = size
  const width = build.shoulders
  const mirror = sign < 0
  const rows = shirt.map(([level, rx, front, back, z0, fold, shade, armhole = 0], k) =>
    Array.from({ length: 9 }, (_, i): Point => {
      const a = (i * Math.PI) / 8
      const cos = Math.cos(a),
        sin = Math.sin(a)
      const wave = Math.sin(5 * a + 2.35 * k + sign * sin * 2)
      const ripple = fold * wave
      const collar = k === shirt.length - 1
      const taper = MathUtils.smoothstep(level, 1.15, 1.41)
      const breadth = collar ? build.neck : MathUtils.lerp(build.waist, width, taper)
      const depth = collar ? build.neck : MathUtils.lerp(build.waist, build.chest, taper)
      const x = sign * sin * (rx * breadth + ripple)
      const y = collar
        ? neckline(cos)
        : level +
          fold * Math.sin(3 * a + sign * k * sin) * 1.12 -
          (k === shirt.length - 2 ? 0.031 * cos ** 6 : 0)
      const z = z0 + cos * ((cos > 0 ? front : back) * depth + ripple) * (1 + armhole * sin ** 6)
      const shoulderWeight = collar
        ? 0
        : MathUtils.smoothstep(y, 1.355, 1.48) *
          MathUtils.smoothstep(Math.abs(x) / width, 0.061, 0.215)
      const skin: Point['skin'] =
        shoulderWeight > 0
          ? [chest, shoulder, shoulderWeight]
          : y < 1.2
            ? [hips, spine, MathUtils.smoothstep(y, 1.01, 1.18)]
            : [spine, chest, MathUtils.smoothstep(y, 1.2, 1.38)]
      return { x, y, z, skin, shade: shade + 3 * ripple }
    }),
  )
  // От проймы до горловины оставляем отверстие для каждого рукава.
  for (const back of [false, true]) {
    const indices = rows.map((row, k) =>
      row
        .map((p, i) => {
          if (back ? i < 4 : i > 4) return -1
          if (i === 4 && k > shirt.length - 5) return -1
          const u = back ? 768 - sign * (8 - i) * 64 : 256 + sign * i * 64
          return surface.vertex({ ...p, y: size.level(p.y), uv: [u, 12 + (1.56 - p.y) * 870] })
        })
        .filter((i) => i >= 0),
    )
    for (let k = 1; k < rows.length; k++) {
      const bottom = indices[k - 1],
        top = indices[k]
      surface.join(back ? bottom.slice(-top.length) : bottom.slice(0, top.length), top, mirror)
    }
  }

  const [pit, breast, deltoid, slope, neck] = rows.slice(-5)
  const seam = [
    deltoid[3],
    slope[3],
    neck[3],
    neck[4],
    neck[5],
    slope[5],
    deltoid[5],
    breast[5],
    pit[5],
    pit[4],
    pit[3],
    breast[3],
  ]
  const sleeve = (points: Point[], v: number) =>
    points.map((p, i) => surface.vertex({ ...p, uv: [215 + 45 * i, v] }))
  const { upperArm } = side
  const { sleeveType, wristbandLeft, wristbandRight } = accessories
  const band = sign > 0 ? wristbandLeft : wristbandRight
  const cuffInset = sleeveType === 'long' && band !== 'none' ? 0.024 : 0
  let previous: number[] | undefined
  // Внутренний подгиб, манжета, объём дельтовидной мышцы и покатая линия плеча.
  for (const [level, rx, rz, v, shade] of sleeves[sleeveType]) {
    // Убираем край длинной манжеты под напульсник, сохраняя перекрытие.
    const d = level - cuffInset * MathUtils.smoothstep(level, 0.513, 0.57)
    const radius = MathUtils.lerp(build.arms, 1, MathUtils.smoothstep(d, 0.32, 0.6))
    const ring = Array.from({ length: 12 }, (_, i): Point => {
      const a = (Math.PI * i) / 6
      const outward = Math.sin(a)
      const drape = 0.003 * Math.sin(4 * a + sign * d * 39)
      const r = outward * (rx * radius + drape)
      const z = Math.cos(a) * (rz * radius + drape)
      const offset = (d === 0.073 ? -0.034 : 0) * Math.max(0, outward)
      return armPoint(rig, side, d, r, z, shade, offset)
    })
    const current = sleeve([...ring, ring[0]], v)
    if (previous) surface.join(previous, current, mirror)
    previous = current
  }
  const cap = seam.map((p, i): Point => {
    if (i === 3) return { ...p, x: sign * 0.242 * width, y: 1.536, skin: shoulder }
    if (i === 2 || i === 4)
      return {
        ...p,
        x: sign * 0.235 * width,
        y: 1.524,
        z: -0.034 + (3 - i) * 0.057 * build.chest,
        skin: shoulder,
      }
    if (i === 1 || i === 5)
      return {
        ...p,
        x: sign * 0.225 * width,
        y: 1.501,
        z: -0.034 + (3 - i) * 0.044 * build.chest,
        skin: shoulder,
      }
    return {
      ...p,
      x: p.x + sign * (i === 9 ? 0.009 : 0.027) * width,
      y: p.y - 0.009,
      skin: [shoulder, upperArm, 0.22],
    }
  })
  // Координаты шва и развёртки футболки заданы в исходной позе.
  const adjusted = (p: Point) => ({ ...p, y: size.level(p.y) })
  const shoulderRow = sleeve([...cap, cap[0]].map(adjusted), 875)
  surface.join(previous!, shoulderRow, mirror)
  surface.join(shoulderRow, sleeve([...seam, seam[0]].map(adjusted), 842), mirror)
}

export function addCollar(surface: Surface, rig: PlayerRig, kit: PlayerKit) {
  const base = new Color(kit.shirtColor)
  const trim = new Color(kit.accentColor)
  const profile = [
    [0.088, 0, 0.91],
    [0.09, 0.006, 1],
    [0.086, 0.011, 1],
    [0.077, 0.021, 0.88],
    [0.069, 0.023, 0.82],
    [0.052, 0.014, 0.49],
  ]
  surface.rings(profile, 16, ([r, dy, shade], a) => {
    const cos = Math.cos(a)
    return {
      x: r * Math.sin(a) * rig.size.build.neck,
      y: rig.size.level(neckline(cos) + dy),
      z: -0.034 + (r + (cos > 0 ? 0.002 : -0.007)) * cos * rig.size.build.neck,
      skin: [rig.chest, rig.neck, dy * 12],
      color: dy === 0.006 ? trim : base,
      shade,
    }
  })
}

export function addShorts(surface: Surface, rig: PlayerRig, side: Limb) {
  const { sign, upperLeg } = side
  const { build } = rig.size
  const rows = [
    [0.721, 0.117, 0.076, 0.081, 0.081, 810, 0.5],
    [0.702, 0.117, 0.107, 0.115, 0.115, 804, 0.86],
    [0.716, 0.117, 0.107, 0.115, 0.115, 795, 1],
    [0.782, 0.113, 0.111, 0.117, 0.123, 741, 1],
    [0.852, 0.107, 0.116, 0.127, 0.144, 687, 0.96],
    [0.91, 0, 0.214, 0.131, 0.163, 633, 1],
    [0.966, 0, 0.196, 0.124, 0.147, 583, 1],
    [1.011, 0, 0.165, 0.112, 0.12, 549, 0.82],
    [1.054, 0, 0.152, 0.108, 0.107, 529, 0.65],
  ]
  let last: number[] | undefined
  for (const [k, [level, cx, rx, front, back, v, shade]] of rows.entries()) {
    const hip = k >= 5
    const width = hip
      ? MathUtils.lerp(build.hips, build.waist, MathUtils.smoothstep(level, 0.91, 1.04))
      : MathUtils.lerp(build.legs, build.hips, MathUtils.smoothstep(level, 0.72, 0.91))
    const center = hip ? 0 : cx + ((level - 0.095) / 0.88) * (rig.size.hipX - 0.103)
    const ring: number[] = []
    for (let i = hip ? 1 : 0; i <= (hip ? 11 : 12); i++) {
      const a = hip ? ((i - 1) * Math.PI) / 10 : ((i - 3) * Math.PI) / 6
      const cos = Math.cos(a),
        sin = Math.sin(a)
      const crease =
        Math.sin(4 * a + Math.max(k, 2) * 2 + sign * cos * sin) * (k <= 2 ? 0.002 : 0.005)
      let x = center + sin * (rx * width + crease)
      // Оставляем зазор между свободными штанинами даже при широких бёдрах.
      if (k < 4) x = Math.max(0.002, x)
      let y = level + Math.sin(3 * a + 0.7 * Math.max(k, 2) + sign * sin) * 0.006
      let z = -0.055 + cos * ((cos > 0 ? front : back) * width + crease)
      if (k === 4 && (i <= 1 || i >= 11)) {
        x = 0
        y = i === 0 || i === 12 ? 0.831 : 0.862
        z = -0.055 + (i === 1 ? 0.085 : i === 11 ? -0.105 : 0) * width
      }
      // Свободный край целиком следует за ногой, общий шов закреплён на тазу.
      const w =
        k < 4 ? 1 : (1 - MathUtils.smoothstep(y, 0.8, 1.02)) * MathUtils.smoothstep(x, 0, 0.074)
      ring.push(
        surface.vertex({
          x: sign * x,
          y: rig.size.level(y),
          z,
          shade,
          skin: [rig.hips, upperLeg, w],
          uv: [(sign > 0 ? 256 : 768) + (i - 6) * 40, v],
        }),
      )
    }
    if (last) surface.join(k === 5 ? last.slice(1, 12) : last, ring, sign < 0)
    last = ring
  }
}
