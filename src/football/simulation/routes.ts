import {
  bearing,
  clamp,
  distance,
  gap,
  goal,
  inside,
  move,
  predict,
  space,
  turn,
} from '@/football/simulation/geometry'

import type { Episode, Observation, Participant, Point } from '@/football/simulation/model'

type Motion = 'carry' | 'dribble' | 'beat' | 'escape' | 'redirect' | 'turn' | 'touch'
/** Длина в метрах без прибавки за стартовое ускорение и предел разных направлений на действие. */
const ROUTES = {
  carry: { length: 4.5, count: 3 },
  dribble: { length: 3.2, count: 3 },
  beat: { length: 3.6, count: 2 },
  escape: { length: 2.8, count: 3 },
  redirect: { length: 2.6, count: 2 },
  turn: { length: 1.55, count: 2 },
  touch: { length: 1.15, count: 2 },
} satisfies Record<Motion, { length: number; count: number }>

const DIRECTIONS = {
  lookAhead: 0.46,
  sidestep: 1.25,
  closeGoal: 22,
  minSeparation: 21,
  preferredLineGap: 2,
  pathGap: 1.45,
  allyRoom: 3,
  markerAngle: 0.15,
  foot: 0.14,
  goal: 0.42,
  tendency: 0.25,
} as const

/** Отбирает маршруты мяча по прогнозу наблюдаемых позиций и границам поля, углы заданы в градусах. */
export const routes = (
  e: Episode,
  p: Participant,
  allies: Observation[],
  rivals: Observation[],
  marker: Observation | undefined,
  exits: Point[],
) => {
  const dir = e.direction[p.team]
  const forward = dir > 0 ? 0 : 180
  const g = goal(e.field, dir)
  const close = distance(g, p) < DIRECTIONS.closeGoal
  const towards = close ? bearing(p, g) : forward
  const ahead = marker ? predict(marker, DIRECTIONS.lookAhead, e.field) : move(p, forward, 3)
  const attack = bearing(p, ahead)
  const step = (Math.atan2(DIRECTIONS.sidestep, Math.max(1, distance(p, ahead))) * 180) / Math.PI
  const headings = {
    carry: [towards, forward, forward + 35, forward - 35, forward + 75, forward - 75],
    dribble: [
      towards,
      forward + 40,
      forward - 40,
      forward + 90,
      forward - 90,
      p.heading + 55,
      p.heading - 55,
    ],
    beat: [attack - step, attack + step],
    escape: [
      attack + 180,
      attack + 115,
      attack - 115,
      forward + 180,
      ...exits.map(point => bearing(p, point)),
    ],
    redirect: [p.heading + 95, p.heading - 95, p.heading + 125, p.heading - 125],
    turn: [p.body - 150, p.body + 150],
    touch: [p.gaze, towards, forward + 50, forward - 50],
  } satisfies Record<Motion, number[]>
  const defenders = rivals.map(q => predict(q, DIRECTIONS.lookAhead, e.field))
  const teammates = allies.map(q => predict(q, DIRECTIONS.lookAhead, e.field))
  const { abilities: a, tendencies: t } = p.profile
  const selected: { action: Motion; point: Point; slot: number }[] = []
  for (const action of Object.keys(headings) as Motion[]) {
    const { length, count } = ROUTES[action]
    const stride =
      action === 'beat'
        ? clamp(distance(p, ahead) + 1.4, length, 6.6)
        : length * (0.9 + a.acceleration / 400)
    const ranked = headings[action]
      .map(heading => {
        const point = move(p, heading, stride)
        const laneGap = Math.min(DIRECTIONS.pathGap, ...defenders.map(q => gap(q, p, point)))
        const margin = Math.min(point.x, e.field.length - point.x, point.y, e.field.width - point.y)
        const insideRun = Math.abs(point.y - g.y) < Math.abs(p.y - g.y)
        const flank = (insideRun ? t.cutInside : t.stayWide) / 100
        const footSide = p.foot === 'LEFT' ? -1 : p.foot === 'RIGHT' ? 1 : 0
        const foot = Math.sign(turn(p.body, heading)) * footSide
        const blindSide = marker
          ? Math.abs(turn(marker.body ?? marker.heading, bearing(marker, point))) / 180
          : 0
        const score =
          space(point, defenders) / 6 +
          laneGap / DIRECTIONS.pathGap +
          clamp(space(point, teammates) / DIRECTIONS.allyRoom) +
          clamp(margin / DIRECTIONS.preferredLineGap) +
          blindSide * DIRECTIONS.markerAngle +
          foot * DIRECTIONS.foot +
          ((distance(p, g) - distance(point, g)) / stride) * DIRECTIONS.goal +
          DIRECTIONS.tendency * flank
        return { point, heading, score }
      })
      .filter(row => inside(row.point, e.field))
      .sort((u, v) => v.score - u.score)
    const used: number[] = []
    for (const row of ranked) {
      if (used.some(heading => Math.abs(turn(heading, row.heading)) < DIRECTIONS.minSeparation))
        continue
      selected.push({ action, point: row.point, slot: used.length })
      used.push(row.heading)
      if (used.length === count) break
    }
    if (!used.length)
      selected.push({ action, point: move(p, headings[action][0], stride), slot: 0 })
  }
  return selected
}
