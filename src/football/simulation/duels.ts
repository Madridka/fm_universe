import { gainControl, looseBall, recorder } from '@/football/simulation/events'
import { bearing, clamp, distance, move, turn, xy } from '@/football/simulation/geometry'
import { CONFIG, stream } from '@/football/simulation/model'
import { fatigue } from '@/football/simulation/movement'
import { PHYSICS } from '@/football/simulation/physics'
import { mastery } from '@/football/simulation/technique'

import type { Candidate } from '@/football/simulation/actions'
import type { Episode, Outcome, Participant } from '@/football/simulation/model'

type Attempt = { time: number; exited: boolean; count: number; window: number; side: number }

/** Возвращает косинус угла в градусах для проекции скорости и оценки прикрытия. */
const cosine = (degrees: number) => Math.cos((degrees * Math.PI) / 180)

/** Сравнивает доступность мяча и профильные умения в момент контакта. Исход указан для владельца. */
export const duel = (
  e: Episode,
  p: Participant,
  q: Participant,
  c: Candidate,
  moving: boolean,
  attempt: number,
) => {
  const offset = distance(p, e.ball)
  const reach = distance(q, e.ball)
  const exposed = clamp(offset / 1.1)
  const approach = bearing(q, e.ball)
  const behind = cosine(turn(p.body, approach))
  const covered = offset < 0.05 ? 0.5 : clamp((reach - distance(q, p) + offset) / (2 * offset))
  const shielding = covered * (0.08 + 0.06 * behind + (moving && c.action === 'shield' ? 0.06 : 0))
  const chasing = (cosine(turn(p.heading, approach)) * p.speed) / 80
  const heading = cosine(turn(q.heading, approach))
  const defence =
    mastery(q, 'tackle') +
    heading * (0.035 + q.speed / 100) +
    clamp(1 - reach / CONFIG.reach) * 0.13 -
    fatigue(q) * 0.13
  const technique =
    moving && (c.technique === 'bodyFeint' || c.technique === 'pressResistantTurn')
      ? c.skill * 0.08 * clamp(heading)
      : 0
  const protection = mastery(p, 'protect')
  const onBall =
    moving && (c.action === 'beat' || c.action === 'dribble')
      ? (mastery(p, c.action) - protection) * PHYSICS.dribbleShare
      : 0
  const control =
    protection +
    onBall +
    shielding +
    chasing +
    technique -
    exposed * 0.13 -
    fatigue(p) * 0.13 +
    (p.state.confidence - 50) / 650
  const noise = (stream(e, 'duel/' + q.id + '/' + attempt)() * 2 - 1) * PHYSICS.duelNoise
  const margin = control - defence + noise
  const result: Outcome =
    margin < -0.15
      ? 'tackled'
      : margin < -0.08
        ? 'loose'
        : margin < -0.02
          ? 'blocked'
          : margin < 0.05
            ? 'retained'
            : moving && margin < 0.11
              ? 'partial'
              : 'complete'
  return { time: e.time, defender: q.id, result, control, defence, noise, exposed, shielding }
}

/** Формирует независимые окна контакта и восстановления защитников для одного цикла. */
export const challenges = (e: Episode, p: Participant, rivals: Participant[]) => {
  const attempts = new Map<number, Attempt>()
  const duels: ReturnType<typeof duel>[] = []
  for (const event of e.events) {
    if (
      event.type !== 'TACKLE_ATTEMPTED' ||
      event.other !== p.id ||
      event.time < e.time - PHYSICS.challengeWindow
    )
      continue
    const prior = attempts.get(event.actor)
    attempts.set(event.actor, {
      time: event.time,
      exited: false,
      count: (prior?.count ?? 0) + 1,
      window: prior?.window ?? event.time,
      side: 0,
    })
  }

  /** Время восстановления после выпада зависит от ловкости, реакции и нагрузки. */
  const recovering = (q: Participant) => {
    const last = attempts.get(q.id)
    return last &&
      e.time - last.time <
        PHYSICS.recovery +
          (200 - q.profile.abilities.agility - q.profile.abilities.reactions) / 430 +
          fatigue(q) * 0.3
      ? last
      : undefined
  }

  /** После промаха защитник по инерции уходит в сторону, давая место для прохода. */
  const recoveryTarget = (q: Participant) => {
    const last = recovering(q)
    if (!last) return
    return last.side ? move(q, p.heading + last.side * 90, 0.8) : xy(q)
  }

  /** Проверяет все фактические контакты, исключая повторы в непрерывном сближении. */
  const challenge = (c: Candidate, moving: boolean) => {
    const contacts: Participant[] = []
    for (const q of rivals) {
      const d = distance(e.ball, q)
      const last = attempts.get(q.id)
      if (last && d > CONFIG.reach + PHYSICS.exitGap) last.exited = true
      if (
        d > CONFIG.reach ||
        recovering(q) ||
        (last &&
          (!last.exited ||
            (last.count >= PHYSICS.maxChallenges &&
              e.time - last.window < PHYSICS.challengeWindow)))
      )
        continue
      contacts.push(q)
    }
    for (const q of contacts.sort(
      (a, b) => distance(a, e.ball) - distance(b, e.ball) || a.id - b.id,
    )) {
      const prior = attempts.get(q.id)
      const window =
        prior && e.time - prior.window < PHYSICS.challengeWindow ? prior.window : e.time
      const count = prior && window === prior.window ? prior.count + 1 : 1
      const side = Math.sign(turn(p.heading, bearing(p, q))) || (q.id % 2 ? 1 : -1)
      attempts.set(q.id, { time: e.time, count, window, exited: false, side })
      e.ball.phase = 'contested'
      const emit = recorder(e, q)
      emit('BALL_CONTESTED', p.id)
      emit('TACKLE_ATTEMPTED', p.id)
      const report = duel(e, p, q, c, moving, count)
      duels.push(report)
      const { result } = report
      emit('TACKLE_RESOLVED', p.id, undefined, result)
      if (result === 'tackled') {
        gainControl(e, q, p)
        q.touches = 1
        q.possession = 0
        e.ball.speed = 0
        e.ball.height = 0
      } else if (result === 'loose') looseBall(e, p)
      else e.ball.phase = 'controlled'
      if (result !== 'complete') return report
      q.speed *= 0.25
    }
  }
  return { challenge, duels, recoveryTarget }
}
