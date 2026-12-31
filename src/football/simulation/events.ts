import { xy } from '@/football/simulation/geometry'

import type { Episode, Participant, SimulationEvent } from '@/football/simulation/model'

/** Отделяет компактные события от кадров и подробных оценок. */
export const recorder = (e: Episode, p: Participant) =>
  (type: SimulationEvent['type'], other?: number, detail?: string | number, result?: SimulationEvent['result']) => {
    e.events.push({ id: e.events.length + 1, time: e.time, cycle: e.cycle, actor: p.id,
      type, other, detail, result, point: xy(e.ball), action: p.action })
  }
/** Снимает только изменяемые координаты и ориентацию для повтора. */
export const frame = (e: Episode) => ({
  time: e.time, ball: { ...e.ball },
  players: e.players.map(({ x, y, id, gaze, body, heading, speed }) => ({ x, y, id, gaze, body, heading, speed })),
})
export type Frame = ReturnType<typeof frame>
