import { MathUtils } from 'three'

import { athleticBody, sleeveFit, upperArmLength } from '@/game/player/body.config'
import { armPoint, armScaleAt } from '@/game/player/geometry/ArmGeometry'
import { neckline } from '@/game/player/geometry/CollarGeometry'
import { Surface } from '@/game/player/geometry/Surface'
import {
  jerseyUV,
  jerseyV,
  sleeveLayout,
  sleeveOffset,
  sleeveSeamV,
  sleeveUV,
} from '@/game/player/kit/layout'
import { captainUV, paintUV } from '@/game/player/materials/PlayerPalette'
import { armAngle } from '@/game/player/PlayerSkeleton'

import type { ArmEquipment } from '@/game/player/geometry/ArmEquipment'
import type { Point } from '@/game/player/geometry/Surface'
import type { PlayerAppearance } from '@/game/player/player.config'
import type { Limb, PlayerRig } from '@/game/player/PlayerSkeleton'

// Y, половина ширины, глубина спереди и сзади, Z оси, амплитуда складок,
// затенение, глубина проймы и радиус бокового шва под ней.
const shirt = [
  [1.009, 0.157, 0.106, 0.114, -0.053, 0.002, 0.62],
  [1.032, 0.176, 0.124, 0.134, -0.052, 0.004, 0.96],
  [1.068, 0.18, 0.13, 0.134, -0.052, 0.007, 1],
  [1.103, athleticBody.waistWidth / 2, 0.122, 0.121, -0.051, 0.006, 0.92],
  [1.142, 0.177, 0.125, 0.123, -0.048, 0.006, 1],
  [1.215, 0.175, 0.124, 0.118, -0.046, 0.006, 1, 0, 0.175],
  [1.289, 0.192, 0.133, 0.122, -0.043, 0.005, 1, 0, 0.177],
  [1.36, 0.196, 0.143, 0.126, -0.04, 0.003, 1, -0.24, 0.182],
  [1.418, athleticBody.chestWidth / 2, 0.146, 0.125, -0.038, 0.002, 1, 0.28],
  [1.478, 0.195, 0.132, 0.113, -0.035, 0.001, 1, 0.59],
  [1.522, 0.174, 0.109, 0.094, -0.034, 0, 1, 0.53],
  [1.558, 0.088, 0.09, 0.081, -0.034, 0, 0.91],
]

// От плечевого сустава до сечения, полуширина, глубина, V атласа и затенение.
// Отворот уходит внутрь. Окат и прямой участок до бицепса общие для обеих длин.
const { length: hem, trimWidth, lowerRadius, middleRadius, upperRadius } = sleeveFit
const { deltoidRadius, deltoidDepth, upperArmDepth } = athleticBody
const cap = 0.073
const deltoidLevel = 0.133
const biceps = 0.205
/** Формирует верхнюю часть рукава. */
const upperSleeve = (midUV: number, deltoidUV: number, capUV: number) => {
  return [
    [biceps, middleRadius, upperArmDepth + 0.01, midUV, 1],
    [deltoidLevel, deltoidRadius, deltoidDepth, deltoidUV, 1],
    [cap, upperRadius, deltoidDepth, capUV, 1],
  ]
}

const sleeves = {
  short: [
    [hem - trimWidth, 0.031, 0.034, 996, 0.52],
    [hem, lowerRadius, 0.066, 995, 0.82],
    [hem - trimWidth, lowerRadius - 0.001, 0.066, 982, 1],
    ...upperSleeve(967, 942, 902),
  ],
  long: [
    [0.552, 0.024, 0.03, 996, 0.52],
    [0.57, 0.038, 0.043, 995, 0.82],
    [0.554, 0.039, 0.044, 982, 1],
    [0.535, 0.039, 0.045, 979, 0.87],
    [0.516, 0.043, 0.051, 974, 0.96],
    [0.46, 0.051, 0.057, 962, 1],
    [0.4, 0.061, 0.063, 949, 0.98],
    [0.35, 0.059, 0.06, 940, 0.97],
    [upperArmLength, 0.057, 0.061, 930, 0.91],
    [0.282, 0.059, 0.061, 922, 1],
    ...upperSleeve(911, 894, 883),
  ],
}

// Внутренний край выкройки следует боковому шву в стойке. Проецируем
// расстояние до шва в плоскость кольца с учётом двух костей в привязке.
// При отведении плеча пройма открывается за счёт этих же весов.
/** Строит сечение рукава. */
const sleeveSection = (
  rig: PlayerRig,
  changes: PlayerAppearance['shoulders'],
  d: number,
  rx: number,
  rz: number,
) => {
  const { build, shoulder, shoulderX, upperAngle, armScale } = rig.size
  const scale = armScaleAt(rig, d)
  const muscle = MathUtils.lerp(
    shoulder.deltoid * (1 + changes.deltoid / 100),
    1,
    MathUtils.smoothstep(d, deltoidLevel, biceps),
  )
  const ease =
    (shoulder.ease + changes.sleeveAllowance / 1000) *
    (1 - MathUtils.smoothstep(d, hem, upperArmLength))
  const width = rx * scale * muscle + ease
  const depth = rz * scale * muscle + ease
  const slope = d === cap ? 0.049 : 0
  const support = 0.3 * (1 - MathUtils.smoothstep(d, cap, 0.23))
  // На коротком массивном плече высоту оката определяет среднее
  // геометрическое продольного и поперечного масштабов. Так при взмахе
  // вперёд передняя складка помещается между окатом и грудью.
  const capScale = d <= deltoidLevel ? Math.max(1, Math.sqrt(build.arms / armScale)) : 1
  const distance = (d + slope) * armScale * capScale
  const flank = MathUtils.lerp(
    build.chestWidth,
    build.waist,
    MathUtils.smoothstep(d + slope, 0.01, 0.26),
  )
  const clearance = MathUtils.lerp(0.004, 0.007, MathUtils.smoothstep(d, biceps, hem))
  // На широком корпусе рука в движении может быть ближе к боку, чем в стойке.
  const angle = d <= biceps ? Math.min(upperAngle, 0.36) : upperAngle
  const sin = MathUtils.lerp(Math.sin(angle), Math.sin(armAngle), support)
  const cos = MathUtils.lerp(Math.cos(angle), Math.cos(armAngle), support)
  const room = (shoulderX + distance * sin - 0.18 * flank - clearance) / cos
  const innerWidth = d < upperArmLength ? Math.min(width, room) : width
  return { width, depth, innerWidth, support, slope, capScale }
}

/** Строит поверхность футболки. */
export const addShirt = (
  surface: Surface,
  rig: PlayerRig,
  side: Limb,
  { shoulders }: PlayerAppearance,
  { sleeveType, cuffInset, captain, otherCaptain }: ArmEquipment,
) => {
  const { sign, shoulder } = side
  const { hips, spine, chest, size } = rig
  const { build, shoulderX, drop } = size
  const width = build.chestWidth
  const mirror = sign < 0
  const rows = shirt.map(([level, rx, front, back, z0, fold, shade, armhole = 0, flank], k) =>
    Array.from({ length: 9 }, (_, i): Point => {
      const a = (i * Math.PI) / 8
      const cos = Math.cos(a),
        sin = Math.sin(a)
      // На боковом шве гасим асимметричную складку. Две соседние
      // вершины образуют переднюю и заднюю стенки впадины.
      const sideBlend = flank && Math.abs(i - 4) <= 1 ? (i === 4 ? 1 : 0.7) : 0
      const radius = MathUtils.lerp(rx, flank ?? rx, sideBlend)
      const amplitude = fold * (1 - sideBlend)
      const ripple = amplitude * Math.sin(5 * a + 2.35 * k + sign * sin * 2)
      const collar = k === shirt.length - 1
      const taper = MathUtils.smoothstep(level, 1.15, 1.41)
      const breadth = collar ? build.neck : MathUtils.lerp(build.waist, width, taper)
      const depth = collar ? build.neck : MathUtils.lerp(build.waist, build.chestDepth, taper)
      const clavicle = collar ? 0 : MathUtils.smoothstep(level, 1.36, 1.48) * sin ** 3
      const x = sign * (sin * (radius * breadth + ripple) + clavicle * (shoulderX - 0.22 * width))
      const y = collar
        ? neckline(cos)
        : level +
          amplitude * Math.sin(3 * a + sign * k * sin) * 1.12 -
          (k === shirt.length - 2 ? 0.031 * cos ** 6 : 0) -
          clavicle * drop * 0.55
      const relief = flank ? sideBlend : sin ** 6
      const z = z0 + cos * ((cos > 0 ? front : back) * depth + ripple) * (1 + armhole * relief)
      const shoulderWeight = collar
        ? 0
        : MathUtils.smoothstep(level, 1.3, 1.39) *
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
  const [pit, breast, deltoid, slope, neck] = rows.slice(-5)
  // Уводим переднюю складку вглубь до сшивания, чтобы рукав мог
  // поворачиваться вперёд без залома у груди.
  breast[3].x -= sign * 0.018 * width
  breast[3].z -= 0.012 * build.chestDepth

  // От проймы до горловины оставляем отверстие для каждого рукава.
  for (const back of [false, true]) {
    const indices = rows.map((row, k) =>
      row
        .map((p, i) => {
          if (back ? i < 4 : i > 4) return -1
          if (i === 4 && k > shirt.length - 5) return -1
          const u = back ? 768 - sign * (8 - i) * 64 : 256 + sign * i * 64
          const v = jerseyV(p.y)
          return surface.vertex({
            ...p,
            y: size.level(p.y),
            uv: [u, v],
            kitUV: jerseyUV(u, v, back),
          })
        })
        .filter(i => i >= 0),
    )
    for (let k = 1; k < rows.length; k++) {
      const bottom = indices[k - 1],
        top = indices[k]
      surface.join(back ? bottom.slice(-top.length) : bottom.slice(0, top.length), top, mirror)
    }
  }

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
  /** Формирует профиль рукава. */
  const sleeve = (points: Point[], v: number, depth: (index: number) => number, start = 0, d = 0) =>
    points.map((p, i) =>
      surface.vertex({
        ...p,
        uv: captain
          ? captainUV(i + start, d, sign)
          : otherCaptain
            ? paintUV.white
            : [215 + 45 * (i + start), v],
        kitUV: sleeveUV(sleeveType, i + start, depth(i + start), sign > 0 ? 'left' : 'right'),
      }),
    )
  const { upperArm } = side
  let previous: number[] | undefined
  let ring: Point[] = []
  // Внутренний подгиб, манжета, объём дельтовидной мышцы и покатая линия плеча.
  for (const [level, rx, rz, v, shade] of sleeves[sleeveType]) {
    // Собираем ткань до верхнего края фиксатора, тейпа или напульсника.
    // Чем выше манжета, тем шире охват предплечья.
    const inset = cuffInset * MathUtils.smoothstep(level, 0.395, 0.57)
    const d = level - inset
    const ease = Math.max(0, inset - 0.014) * 0.145
    const { width, depth, innerWidth, support, slope, capScale } = sleeveSection(
      rig,
      shoulders,
      d,
      rx + ease,
      rz + ease,
    )
    ring = Array.from({ length: 12 }, (_, i): Point => {
      const a = (Math.PI * i) / 6
      const outward = Math.sin(a)
      const front = Math.cos(a)
      let r = outward * (outward < 0 ? innerWidth : width)
      // Передняя стенка от оката до бицепса ложится вдоль закругления
      // грудной клетки. У кромки ткань снова расправляется.
      if (i === 10 && d <= biceps) {
        const fold = 0.009 * MathUtils.smoothstep(d, cap, biceps)
        r = MathUtils.clamp(-innerWidth / capScale - fold * build.waist, outward * width, r)
      }
      let distance = d
      let clavicle = support * Math.max(0, -outward)
      if (d === cap) {
        // Задняя стенка оката полнее передней. От спины к груди
        // ключица постепенно передаёт внутреннюю складку плечевой кости.
        if (i === 6 || i === 7) r += (i === 6 ? 0.022 : 0.012) * build.arms
        clavicle = i >= 8 ? (12 - i) * 0.1 : support
        distance += 0.022 * Math.max(0, front) - slope * outward * (outward > 0 ? 0.48 : 1)
      }
      return armPoint(rig, side, d, r, front * depth, shade, distance * capScale, clavicle)
    })
    const current = sleeve(
      [...ring, ring[0]],
      v,
      i => {
        const end = sleeveLayout[sleeveType].length
        if (v === 996) return end + 4
        // На внутренней стороне окат заметно короче. У запястья доводим
        // манжету до видимой кромки перед напульсником.
        const inner = Math.max(0, -Math.sin((i * Math.PI) / 6))
        const extra = inner * Math.max(0, (0.18 - d) * 675)
        return Math.min(end + 4, sleeveOffset + level * 1000 + extra)
      },
      0,
      d,
    )
    if (previous) surface.join(previous, current, mirror)
    previous = current
  }
  // Вершины шва совпадают с корпусом, включая привязку костей.
  // Верх оката следует за суставом, подмышка плавно переходит в рукав.
  const edge = seam.map(p => ({ ...p, y: size.level(p.y) }))
  const crown = edge.slice(0, 10).map((p, i): Point => {
    const next = ring[i]
    const arc = Math.abs(i - 3)
    if (arc <= 2) {
      return {
        x: sign * (shoulderX + (0.014 - 0.003 * arc ** 2) * build.arms),
        y: size.level(1.536 - drop - 0.006 * arc ** 2),
        z: -0.034 + (3 - i) * (arc === 1 ? 0.045 : 0.036) * build.chestDepth,
        skin: [shoulder, upperArm, 0.23],
      }
    }
    // Промежуточная складка проходит от задней до передней стенки проймы.
    const allowance = i === 9 ? 0.006 : i === 0 ? 0 : 0.01
    return {
      x: (p.x + next.x) / 2 + sign * allowance * build.arms,
      y: (p.y + next.y) / 2,
      z: (p.z + next.z) / 2,
      skin: [shoulder, upperArm, i === 9 ? 0.44 : 0.31],
    }
  })
  /** Вычисляет вертикальную координату макушки. */
  const crownV = (i: number) => [110, 73, 54, 49, 54, 73, 110, 150, 194, 200][i % 12]
  const shoulderRow = sleeve(crown, 875, crownV)
  const [front] = sleeve([crown[0]], 875, crownV, 12)
  // Скругляем только внешнюю дугу плеча.
  const arc = crown.slice(1, 6).map((p, index): Point => {
    const i = index + 1
    const next = ring[i]
    const round = Math.sin((i * Math.PI) / 6)
    return {
      x: (p.x + next.x) / 2 + sign * 0.002 * round * build.arms,
      y: (p.y + next.y) / 2,
      z: (p.z + next.z) / 2,
      skin: [shoulder, upperArm, 0.46],
    }
  })
  const arcRow = sleeve(arc, 879, i => (crownV(i) + sleeveOffset + cap * 1000) / 2, 1)
  const lower = previous!
  const seamRow = sleeve([...edge, edge[0]], 842, i => sleeveSeamV(seam[i % 12].y))
  surface.join(lower.slice(1, 6), arcRow, mirror)
  surface.join(arcRow, shoulderRow.slice(1, 6), mirror)
  surface.fan(arcRow[0], [shoulderRow[1], shoulderRow[0], lower[0], lower[1]], mirror)
  surface.fan(arcRow[4], [lower[5], lower[6], shoulderRow[6], shoulderRow[5]], mirror)
  surface.join(lower.slice(6, 10), shoulderRow.slice(6), mirror)
  surface.join(shoulderRow, seamRow.slice(0, 10), mirror)
  // В сгибе спереди соединяем окат прямо с проймой. Лишний ряд
  // здесь складывался бы сам в себя при вытягивании рук.
  surface.fan(shoulderRow[9], [lower[9], lower[10], seamRow[10], seamRow[9]], mirror)
  surface.join(lower.slice(10, 12), seamRow.slice(10, 12), mirror)
  surface.fan(front, [seamRow[12], seamRow[11], lower[11], lower[12]], mirror)
}

/** Добавляет геометрию шорт. */
export const addShorts = (
  surface: Surface,
  rig: PlayerRig,
  side: Limb,
  thighTop: (angle: number) => Point,
) => {
  const { sign, upperLeg } = side
  const { build } = rig.size
  const rows = [
    [0.702, 0.113, 0.102, 0.115, 0.115, 804, 0.86],
    [0.716, 0.113, 0.102, 0.115, 0.115, 795, 1],
    [0.782, 0.109, 0.103, 0.117, 0.123, 741, 1],
    [0.852, 0.107, 0.099, 0.123, 0.144, 687, 0.96],
    [0.91, 0, athleticBody.hipWidth / 2, 0.131, 0.163, 633, 1],
    [0.966, 0, 0.186, 0.124, 0.147, 583, 1],
    [1.011, 0, 0.165, 0.112, 0.12, 549, 0.82],
    [1.054, 0, 0.152, 0.108, 0.107, 529, 0.65],
  ]
  /** Вычисляет горизонтальную координату текстуры. */
  const u = (i: number) => (sign > 0 ? 256 : 768) + (i - 6) * 40
  // Внутренний край подгиба совпадает с последним кольцом бедра, включая
  // веса костей. Наружный край остаётся свободным при подъёме колена.
  let last = Array.from({ length: 13 }, (_, i) =>
    surface.vertex({
      ...thighTop((sign * (i - 3) * Math.PI) / 6),
      uv: [u(i), 810],
      kitUV: [u(i), 810],
    }),
  )
  for (const [index, [level, cx, rx, front, back, v, shade]] of rows.entries()) {
    const k = index + 1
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
      // Убираем складку с наружного шва между кромкой и талией.
      const ripple = k >= 3 && k <= 6 ? crease * (1 - sin ** 4) : crease
      let x = center + sin * (rx * width + ripple)
      // Оставляем зазор между свободными штанинами даже при широких бёдрах.
      if (k < 4) x = Math.max(0.002, x)
      let y = level + Math.sin(3 * a + 0.7 * Math.max(k, 2) + sign * sin) * 0.006
      let z = -0.055 + cos * ((cos > 0 ? front : back) * width + crease)
      // Выводим ткань переднего шва ближе к поверхности штанин.
      // Соседний ряд поддерживает плавный переход к свободному краю.
      if (k === 3 && i === 1) z += 0.031 * width
      if (k === 4 && (i <= 1 || i >= 11)) {
        x = 0
        y = i === 0 || i === 12 ? 0.831 : 0.845
        z = -0.055 + (i === 1 ? 0.117 : i === 11 ? -0.131 : 0) * width
      }
      // Кромка следует за ногой. К общему шву влияние бедра затухает
      // заранее, чтобы при подъёме колена соседние грани не пересекались.
      const seam =
        MathUtils.smoothstep(level, 0.718, 0.834) * (1 - MathUtils.smoothstep(x, 0, 0.09))
      const w = (1 - seam) * (1 - MathUtils.smoothstep(y, 0.75, 0.99))
      ring.push(
        surface.vertex({
          x: sign * x,
          y: rig.size.level(y),
          z,
          shade,
          skin: [rig.hips, upperLeg, w],
          uv: [u(i), v],
          kitUV: [u(i), v],
        }),
      )
    }
    surface.join(k === 5 ? last.slice(1, 12) : last, ring, sign < 0)
    last = ring
  }
}
