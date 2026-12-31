import { compareValues, metrics, positionInfo } from '@/components/football/profile/analysis'

import type { Estimate, Metric, Profile } from '@/components/football/profile/analysis'
import type { AttributeVisibilityMode, PlayingPosition } from '@/football'

/** Объединяет доступные строки по ID, оставляя пропуски у игроков без навыка. */
export const comparisonRows = (
  players: Profile[],
  mode: AttributeVisibilityMode,
  position: PlayingPosition,
) => {
  const keys = new Map<string, Metric>()
  const columns = players.map(item => {
    const rows = metrics(item, mode)
    rows.unshift({
      id: position, group: 'positions', tone: 'positive',
      estimate: positionInfo(item, position, mode).estimate,
    })
    for (const row of rows) keys.set(row.id, row)
    return new Map(rows.map(row => [row.id, row.estimate]))
  })
  return Array.from(keys.values(), row => {
    const values: Estimate[] = columns.map(column => column.get(row.id) ?? { kind: 'hidden' })
    return { ...row, values, ...compareValues(values, row.tone) }
  })
}

/** Версии одного игрока допустимы, повтор одного среза исключён. */
export const participants = (ids: string[]) => [...new Set(ids)].slice(0, 4)
