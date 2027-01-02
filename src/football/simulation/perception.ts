import { bound, clamp, distance, inSector, move, turn } from '@/football/simulation/geometry'
import { recall } from '@/football/simulation/memory'
import { CONFIG, stream } from '@/football/simulation/model'
import { fatigue, reaction } from '@/football/simulation/movement'
import { pressure } from '@/football/simulation/pressure'

import type { Episode, Observation, Participant } from '@/football/simulation/model'

/** Обновляет память наблюдателя. Сканирование до приёма остаётся отдельным снимком. */
export const perceive = (e: Episode, p: Participant, before = 0) => {
  const a = p.profile.abilities
  const load = fatigue(p)
  const attention = clamp(
    (a.vision +
      a.concentration +
      a.scanning +
      a.anticipation +
      a.tacticalAwareness +
      a.decisionSpeed +
      p.state.confidence) /
      700 -
      load * 0.26 -
      p.pressure * 0.12 -
      Math.abs(turn(p.body, p.gaze)) / 900,
  )
  const central = (CONFIG.central + attention * 26) * e.sight
  const peripheral = Math.min(170, (CONFIG.peripheral + attention * 38) * e.sight)
  const interval = CONFIG.scanInterval - a.scanning / 90 + load
  const scanned = before > 0 ? before >= interval : e.time - p.lastScan >= interval
  if (scanned) p.lastScan = e.time
  const known = new Map(
    recall(e, p)
      .filter(o => o.certainty > 0.1)
      .map(o => [o.id, o]),
  )
  const fresh: Observation[] = []
  for (const q of e.players) {
    if (q.id === p.id) continue
    const random = stream(e, (before ? 'pre' : 'look') + q.id)
    const d = distance(p, q)
    const source =
      inSector(p, q, p.gaze, central) || d <= 2
        ? 'central'
        : inSector(p, q, p.gaze, peripheral)
          ? 'peripheral'
          : 'scan'
    if (source === 'scan' && !scanned) continue
    const certainty = clamp(
      (source === 'central' ? 0.93 : source === 'peripheral' ? 0.65 : 0.24) +
        attention * 0.35 +
        (scanned ? a.scanning / 300 : 0) -
        d / 115,
      0.04,
      0.995,
    )
    if (d > 2 && random() > certainty) continue
    const error = (1 - attention * 0.85) * CONFIG.sightError * (1.2 - certainty + d / 50)
    const point = bound(move(q, random() * 360, random() * error), e.field)
    const observation: Observation = {
      ...point,
      id: q.id,
      position: q.position,
      team: q.team,
      heading: q.heading + (random() - 0.5) * error * 18,
      speed: Math.max(0, q.speed + (random() - 0.5) * error),
      certainty,
      source,
      time: e.time,
      body: q.body + (random() - 0.5) * error * 26,
    }
    fresh.push(observation)
    known.set(q.id, observation)
  }
  p.memory = [
    ...fresh,
    ...p.memory.filter(o => known.has(o.id) && !fresh.some(f => f.id === o.id)),
  ].slice(0, 32)
  const contacts = [...known.values()]
  const stress = pressure(e, p, contacts)
  p.pressure = stress.felt
  p.reaction = reaction(p)
  const processing = (100 - a.decisionSpeed) / 150 + 0.11 + stress.felt * 0.14
  const time = p.reaction + processing * (e.time - p.lastScan < 1 ? 0.62 : 1)
  return { contacts, stress, central, peripheral, scanned, attention, time, processing }
}
export type Perception = ReturnType<typeof perceive>
