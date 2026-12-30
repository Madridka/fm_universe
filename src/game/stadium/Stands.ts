import {
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
} from 'three'

import { stadium } from '@/game/config/stadium.config'
import { Sector, sectorCount, SurfaceBatch } from '@/game/stadium/BowlGeometry'
import { createCrowd } from '@/game/stadium/Crowd'
import { EntranceSigns } from '@/game/stadium/EntranceSigns'
import { rows } from '@/game/stadium/StandAccess'

import type { Seat } from '@/game/stadium/Crowd'
import type { Section } from '@/game/stadium/StandAccess'

const { baseRadius, outerRadius, colors, tiers, rowDepth, walkway } = stadium

/** Определяет переднюю поверхность. */
const front = (section: Section, left = -0.5, right = 0.5) => {
  const { span, shell, tier, tierId } = section
  const y = tier.height
  const r = baseRadius + tier.offset - walkway
  const bottom = tierId ? y - stadium.slabThickness : stadium.ground
  const top = y + stadium.barrierHeight
  const floorEnd = r + walkway - rowDepth / 2
  span.strip(shell, [r, bottom], [r, top], colors.fasciaShadow, left, right, colors.fascia)
  span.strip(shell, [r, top], [r + 0.14, top], colors.rail, left, right)
  span.strip(shell, [r + 0.14, top], [r + 0.14, y], colors.fascia, left, right)
  span.strip(shell, [r + 0.14, y], [floorEnd, y], colors.riser, left, right)
  span.strip(shell, [r + 0.05, top + 0.17], [r + 0.05, top + 0.24], colors.rail, left, right)
  span.strip(shell, [r + 0.05, top + 0.24], [r + 0.12, top + 0.24], colors.rail, left, right)
  const posts = Math.ceil(((right - left) * span.width(r)) / 2.4)
  for (let k = 0; k < posts; k++) {
    const u = left + ((right - left) * (k + 0.5)) / posts
    const half = 0.025 / span.width(r)
    span.strip(shell, [r + 0.06, top], [r + 0.06, top + 0.2], colors.steel, u - half, u + half)
    span.strip(
      shell,
      [r - 0.01, bottom],
      [r - 0.01, top],
      colors.fasciaShadow,
      u - half / 2,
      u + half / 2,
    )
  }
}

/** Создаёт стеклянную панель. */
const glassPanel = (
  { span, lights }: Section,
  r: number,
  low: number,
  high: number,
  center: number,
  width: number,
) => {
  const lamp = high - 0.6
  /** Формирует прямоугольную область. */
  const rect = (w: number, bottom: number, top: number) => [
    span.point(center - w, r, bottom),
    span.point(center + w, r, bottom),
    span.point(center + w, r, top),
    span.point(center - w, r, top),
  ]
  const tube = rect(0.52 / span.width(r), lamp, lamp + 0.2)
  const halo = rect(width * 0.52, lamp - 0.85, lamp + 0.42)
  const panel = rect(width, low, high)
  // Запекаем спад яркости вокруг лампы в цветах вершин без источника на каждую ложу.
  lights.quad(tube[0], tube[1], tube[2], tube[3], colors.lamp)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    lights.quad(tube[i], tube[j], halo[j], halo[i], colors.spill, colors.reflection)
    lights.quad(halo[i], halo[j], panel[j], panel[i], colors.reflection, colors.glass)
  }
}

/** Собирает галерею ракурсов. */
const gallery = (section: Section, r: number, low: number, high: number) => {
  const { span, shell, lights, tierId } = section
  const vip = tierId === 1
  const panelWidth = vip ? stadium.vipBoxWidth : stadium.lobbyBayWidth
  const panels = Math.max(1, Math.round(span.width(r) / panelWidth))
  const pillar = 0.27 / span.width(r)
  span.strip(shell, [r, low], [r, high], colors.tunnel, -0.5, 0.5, colors.glass)
  for (let i = 0; i < panels; i++) {
    const edge = i / panels - 0.5
    const center = edge + 0.5 / panels
    const half = 0.48 / span.width(r)
    span.strip(shell, [r - 0.25, low], [r - 0.25, high], colors.wall, edge, edge + pillar)
    shell.quad(
      span.point(edge, r - 0.25, low),
      span.point(edge, r, low),
      span.point(edge, r, high),
      span.point(edge, r - 0.25, high),
      colors.soffit,
    )
    if (vip) {
      glassPanel(section, r - 0.11, low, high, center, 0.5 / panels - pillar)
      for (const mullion of [center - half * 2.7, center + half * 2.7]) {
        span.strip(
          shell,
          [r - 0.17, low],
          [r - 0.17, high],
          colors.steel,
          mullion,
          mullion + pillar / 4,
        )
      }
    } else {
      const fixture = baseRadius + tiers[tierId + 1].offset - walkway + 0.6
      span.strip(
        lights,
        [fixture, high - 0.02],
        [fixture + 0.15, high - 0.18],
        colors.lamp,
        center - half,
        center + half,
      )
      span.strip(
        lights,
        [fixture + 0.15, high - 0.18],
        [fixture + 1.2, high - 0.02],
        colors.reflection,
        center - 2 * half,
        center + 2 * half,
        colors.tunnel,
      )
    }
  }
}

/** Определяет заднюю поверхность. */
const rear = (section: Section) => {
  const { span, tier, shell, tierId } = section
  const back = baseRadius + tier.offset + (tier.rows - 0.5) * rowDepth
  const y = tier.height + tier.rows * tier.rise
  const above = tiers[tierId + 1]
  if (above) {
    const edge = baseRadius + above.offset - walkway
    const r = back + stadium.galleryDepth
    const ceiling = above.height - stadium.slabThickness
    span.strip(shell, [back, y], [r, y], colors.riser)
    gallery(section, r, y, ceiling)
    span.strip(shell, [edge, ceiling], [r, ceiling], colors.soffit, -0.5, 0.5, colors.tunnel)
    return
  }
  span.strip(shell, [back, y], [outerRadius, y], colors.riser)
  span.strip(
    shell,
    [outerRadius, stadium.ground],
    [outerRadius, stadium.wallHeight],
    colors.wall,
    -0.5,
    0.5,
    colors.steel,
  )
  span.strip(
    shell,
    [outerRadius - 0.25, stadium.wallHeight],
    [outerRadius + 0.25, stadium.wallHeight],
    colors.rail,
  )
  for (const deck of tiers) {
    span.strip(
      shell,
      [outerRadius + 0.03, deck.height],
      [outerRadius + 0.03, deck.height + 0.75],
      colors.fascia,
    )
  }
}

/** Рассчитывает сторону чаши стадиона. */
const bowlSide = (side: number, seats: Seat[], signs: EntranceSigns) => {
  const shell = new SurfaceBatch()
  const lights = new SurfaceBatch()
  for (const [tierId, tier] of tiers.entries()) {
    const count = sectorCount(side, tier.corners)
    let start = 0
    for (let j = 0; j < side; j++) start += sectorCount(j, tier.corners)
    for (let i = 0; i < count; i++) {
      const span = new Sector(side, i, count)
      const teamTunnel = tierId === 0 && side === 0 && i === Math.floor(count / 2)
      const section = { span, shell, lights, signs, tier, tierId, teamTunnel, sectorId: start + i }
      if (teamTunnel) {
        const opening = stadium.tunnelWidth / (2 * span.width(baseRadius))
        front(section, -0.5, -opening)
        front(section, opening, 0.5)
      } else {
        front(section)
      }
      rows(section, seats)
      rear(section)
    }
  }
  return { shell: shell.geometry(), lights: lights.geometry() }
}

/** Строит ярусы трибун. */
export const createStands = (crowdTime?: { value: number }) => {
  const group = new Group()
  group.name = 'Stands'
  const floor = new Mesh(
    new PlaneGeometry(2 * (stadium.centerX + outerRadius), 2 * (stadium.centerZ + outerRadius)),
    // Уводим глубину основания за газон даже при сильном отдалении камеры.
    new MeshLambertMaterial({ color: colors.ground, polygonOffset: true, polygonOffsetUnits: 3 }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.y = stadium.ground
  floor.receiveShadow = true
  floor.name = 'Stadium base'

  const stone = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
  const glow = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
  const seats: Seat[] = []
  const signs = new EntranceSigns()
  for (let side = 0; side < 8; side++) {
    const { shell, lights } = bowlSide(side, seats, signs)
    group.add(new Mesh(shell, stone), new Mesh(lights, glow))
  }
  const { seating, audience } = createCrowd(seats, crowdTime)
  group.add(signs.mesh(), seating)
  return { stands: group, audience, floor }
}
