import { stadium } from '@/game/config/stadium.config'

import type { Tier } from '@/game/config/stadium.config'
import type { Sector, SurfaceBatch } from '@/game/stadium/BowlGeometry'
import type { Seat } from '@/game/stadium/Crowd'
import type { EntranceSigns } from '@/game/stadium/EntranceSigns'

/** Формирует вход в сектор. */
const entrance = (
  { span, tier, shell, lights, signs, tierId, sectorId }: Section,
  portal: Portal,
) => {
  const { firstRow, endRow, halfWidth: u, floor, clearance } = portal
  const radius = stadium.baseRadius + tier.offset
  const front = firstRow ? radius + (firstRow - 0.5) * rowDepth : radius - stadium.walkway
  const door = radius + (endRow - 0.5) * rowDepth
  const back = door + stadium.tunnelDepth
  const ceiling = floor + clearance
  const railStart = tier.height + firstRow * tier.rise + stadium.barrierHeight
  const railEnd = tier.height + endRow * tier.rise + stadium.barrierHeight

  span.strip(shell, [front, floor], [back, floor], colors.riser, -u, u, colors.tunnel)
  span.strip(shell, [back, floor], [back, ceiling], colors.tunnel, -u, u)
  span.strip(shell, [door, ceiling], [back, ceiling], colors.soffit, -u, u)
  span.strip(shell, [door, ceiling], [door, railEnd], colors.concrete, -u, u)
  span.strip(shell, [door, railEnd], [door + 0.15, railEnd], colors.rail, -u, u)
  const label = firstRow ? String((tierId + 1) * 100 + sectorId + 1) : 'FMU'
  signs.add(span, door - 0.1, (ceiling + railEnd) / 2, label)
  span.strip(
    lights,
    [door + 0.4, ceiling - 0.03],
    [door + 0.65, ceiling - 0.03],
    colors.lamp,
    -u * 0.6,
    u * 0.6,
  )

  // Боковые стенки прохода растут вдоль лестницы до уровня следующего ряда.
  for (const sign of [-1, 1]) {
    const side = sign * u
    const edge = side + sign * (0.13 / span.width(front))
    shell.quad(
      span.point(side, front, floor),
      span.point(side, door, floor),
      span.point(side, door, railEnd),
      span.point(side, front, railStart),
      colors.riser,
      colors.concrete,
    )
    shell.quad(
      span.point(side, door, floor),
      span.point(side, door, ceiling),
      span.point(side, back, ceiling),
      span.point(side, back, floor),
      colors.wall,
      colors.tunnel,
    )
    span.strip(
      shell,
      [front, railStart],
      [door, railEnd],
      colors.rail,
      Math.min(side, edge),
      Math.max(side, edge),
    )
  }
}

const { rowDepth, seatWidth, colors } = stadium

export interface Section {
  span: Sector
  shell: SurfaceBatch
  lights: SurfaceBatch
  signs: EntranceSigns
  tier: Tier
  sectorId: number
  tierId: number
  teamTunnel: boolean
}

interface Portal {
  firstRow: number
  endRow: number
  halfWidth: number
  floor: number
  clearance: number
}

/** Размещает проходы между секторами. */
const portals = ({ span, tier, teamTunnel }: Section) => {
  const radius = stadium.baseRadius + tier.offset
  const openings: Portal[] = []
  if (teamTunnel) {
    openings.push({
      firstRow: 0,
      endRow: Math.ceil((stadium.tunnelHeight + 0.3 - tier.height) / tier.rise),
      halfWidth: stadium.tunnelWidth / (2 * span.width(radius)),
      floor: 0,
      clearance: stadium.tunnelHeight,
    })
  }
  if (tier.entrance !== null) {
    openings.push({
      firstRow: tier.entrance,
      endRow: tier.entrance + Math.ceil((stadium.entranceHeight + 0.2) / tier.rise),
      halfWidth: stadium.entranceWidth / (2 * span.width(radius + tier.entrance * rowDepth)),
      floor: tier.height + tier.entrance * tier.rise,
      clearance: stadium.entranceHeight,
    })
  }
  return openings
}

/** Строит лестницу сектора. */
const stair = ({ span, tier, shell }: Section, front: number, y: number, u: number) => {
  // Зрительский ряд по высоте соответствует двум ступенькам прохода.
  for (let k = 0; k < 2; k++) {
    const r = front + (k * rowDepth) / 2
    const h = y + (k * tier.rise) / 2
    const next = r + rowDepth / 2
    span.strip(shell, [r, h], [r + 0.045, h], colors.stepEdge, -u, u)
    span.strip(shell, [r + 0.045, h], [next, h], colors.steps, -u, u)
    // С уровня газона видна только вертикальная грань ступени. Кромка заходит и на неё.
    const top = h + tier.rise / 2
    span.strip(shell, [next, h], [next, top - 0.045], colors.wall, -u, u, colors.riser)
    span.strip(shell, [next, top - 0.045], [next, top], colors.stepEdge, -u, u)
  }
  for (const edge of [-u, u]) {
    const mid = front + rowDepth / 2
    const back = front + rowDepth
    shell.quad(
      span.point(edge, mid, y),
      span.point(edge, back, y),
      span.point(edge, back, y + tier.rise / 2),
      span.point(edge, mid, y + tier.rise / 2),
      colors.riser,
    )
  }
}

/** Собирает последовательность рядов. */
export const rows = (section: Section, seats: Seat[]) => {
  const { span, shell, tier, tierId, sectorId } = section
  const radius = stadium.baseRadius + tier.offset
  const aisle = stadium.aisleWidth / (2 * span.width(radius + (rowDepth * tier.rows) / 2))
  const openings = portals(section)
  for (const portal of openings) entrance(section, portal)
  for (let row = 0; row < tier.rows; row++) {
    const r = radius + rowDepth * row
    const y = tier.height + tier.rise * row
    const front = r - rowDepth / 2
    const back = r + rowDepth / 2
    const portal = openings.find(p => p.firstRow <= row && row < p.endRow)
    const gap = portal?.halfWidth ?? aisle
    if (!portal) stair(section, front, y, gap)

    // Угловой сектор расширяется с высотой. Места считаются для каждого ряда отдельно.
    const count = Math.floor(((0.5 - gap) * span.width(r)) / seatWidth)
    for (const sign of [-1, 1]) {
      const start = sign < 0 ? -0.5 : gap
      const end = sign < 0 ? -gap : 0.5
      span.strip(shell, [front, y], [back, y], colors.riser, start, end, colors.soffit)
      span.strip(shell, [back, y], [back, y + tier.rise], colors.wall, start, end)
      for (let k = 0; k < count; k++) {
        const u = start + (end - start) * ((k + 0.5) / count)
        const { x, z } = span.point(u, r, y)
        seats.push({ x, y, z, yaw: span.yaw(u), tier: tierId, row, sector: sectorId })
      }
    }
  }
}
