import { forecast } from '@/football/simulation/decision'
import { challenges } from '@/football/simulation/duels'
import {
  frame,
  gainControl,
  looseBall,
  recorder,
  releaseControl,
} from '@/football/simulation/events'
import {
  arrival,
  bearing,
  bound,
  clamp,
  distance,
  gap,
  move,
  project,
  turn,
  xy,
  zone,
} from '@/football/simulation/geometry'
import { remember } from '@/football/simulation/memory'
import { CONFIG, stream } from '@/football/simulation/model'
import {
  acceleration,
  advance,
  fatigue,
  pace,
  pressDelay,
  pressPace,
  reaction,
  separate,
  turnRate,
} from '@/football/simulation/movement'
import { perceive } from '@/football/simulation/perception'
import { PHYSICS } from '@/football/simulation/physics'
import { pressure } from '@/football/simulation/pressure'
import { review } from '@/football/simulation/review'
import { mastery } from '@/football/simulation/technique'
import {
  crossing,
  firstContact,
  receptionPoint,
  strike,
  trajectory,
} from '@/football/simulation/trajectory'

import type { Candidate } from '@/football/simulation/actions'
import type { Decision } from '@/football/simulation/decision'
import type { Frame } from '@/football/simulation/events'
import type { Control, Episode, Outcome, Participant, Point } from '@/football/simulation/model'
import type { Perception } from '@/football/simulation/perception'
import type { Strike } from '@/football/simulation/trajectory'

/** Преобразует ошибку приёма в смещение на газоне в метрах и задержку следующего действия в секундах. */
export const firstTouch = (
  e: Episode,
  p: Participant,
  directed = false,
  angle = p.body,
  skill = 0,
) => {
  const stress = pressure(e, p, e.players)
  const difficulty =
    e.ball.speed / 55 +
    e.ball.height / 5 +
    stress.physical / 4 +
    Math.abs(turn(p.body, bearing(p, e.ball))) / 900 +
    (e.time - p.lastScan > 2 ? 0.1 : 0) +
    fatigue(p) * 0.12
  const quality =
    mastery(p, directed ? 'touch' : 'receive') - difficulty + stream(e, 'touch' + p.id)() * 0.35
  p.touches++
  e.ball.speed = 0
  e.ball.height = 0
  const result =
    quality < -0.22
      ? 'lostTouch'
      : quality < 0
        ? 'bounce'
        : quality < 0.28
          ? 'awkward'
          : directed
            ? 'directed'
            : quality > 0.72
              ? 'perfect'
              : 'controlledTouch'
  const offset =
    result === 'lostTouch'
      ? 3
      : result === 'bounce'
        ? 1.8
        : result === 'directed'
          ? 0.6
          : clamp(0.52 - quality)
  const course = p.body + clamp(turn(p.body, angle), -45 - 90 * skill, 45 + 90 * skill)
  Object.assign(e.ball, bound(move(p, course, offset), e.field))
  recorder(e, p)('FIRST_TOUCH', undefined, result)
  if (offset > PHYSICS.receptionReach) looseBall(e, p)
  return { result, delay: offset * 0.4, quality, offset }
}

/** Продолжает движение партнёров и прессинг во всех фазах. Учитывает запаздывание после скрытой передачи. */
const react = (
  e: Episode,
  p: Participant,
  c: Candidate,
  seconds: number,
  recovery: ReturnType<typeof challenges>['recoveryTarget'],
  kick?: Strike,
) => {
  for (const q of e.players) {
    if (q === p) continue
    const a = q.profile.abilities
    const ally = q.team === p.team
    const delay = ally
      ? reaction(q) + (100 - a.anticipation) / 500
      : pressDelay(q) + (kick && c.technique === 'disguisedPass' ? c.skill * 0.16 : 0)
    let target: Point | undefined = recovery(q)
    if (!target && seconds >= delay) {
      if (q.id === c.target && kick) target = receptionPoint(kick, q, seconds)
      if (!ally) {
        if (kick) {
          const cut = project(q, e.ball, trajectory(kick, seconds + CONFIG.horizon))
          if (distance(q, cut) < 14) target = cut
        } else if (distance(q, p) < CONFIG.pressRadius * e.pressing && q.position !== 'GK')
          target = p
      }
    }
    const limit = ally
      ? pace(q) * (0.65 + (a.offTheBall + q.profile.personality.workRate) / 570)
      : pressPace(q, e.pressing)
    advance(e, q, target, limit)
  }
}

/** Отделяет удержание и ожидание от укрывания корпусом и продвижения с выносом мяча вперёд. */
const carry = (e: Episode, p: Participant, c: Candidate, rivals: Participant[]) => {
  if (c.d) advance(e, p, c.point, c.speed)
  else {
    p.speed = Math.max(0, p.speed - PHYSICS.brake * CONFIG.step)
    advance(e, p)
  }
  const rotation = turnRate(p) * CONFIG.step
  const marker = rivals.find(q => q.id === c.marker)
  if (c.action === 'shield' && marker)
    p.body += clamp(turn(p.body, bearing(marker, p)), -rotation, rotation)
  if (c.action === 'wait') p.gaze += rotation
}

/** Сохраняет расстояние до ноги при перемещении тела и ограничивает мяч границами поля. */
const follow = (e: Episode, p: Participant, previous: Point, c: Candidate, moving: boolean) => {
  const ball = e.ball
  if (moving) {
    const lead = c.d
      ? 0.18 + p.speed / 22 + (1 - c.quality) * 0.26
      : c.action === 'shield'
        ? 0.36
        : 0.13
    Object.assign(ball, bound(move(p, p.body, lead), e.field), { speed: p.speed })
  } else
    Object.assign(
      ball,
      bound({ x: ball.x + p.x - previous.x, y: ball.y + p.y - previous.y }, e.field),
    )
}

/** Подтверждает выход из давления или проход опекуна после фактически пройденного пути. */
const movementResult = (
  e: Episode,
  p: Participant,
  c: Candidate,
  origin: Point,
  rivals: Participant[],
  initialPressure: number,
): Outcome => {
  if (!c.d) return 'complete'
  if (distance(p, origin) < 0.4) return 'retained'
  if (distance(p, c.point) > 1.4) return 'partial'
  if (c.action === 'escape' && pressure(e, p, rivals).physical >= initialPressure) return 'retained'
  if (c.action === 'beat') {
    const q = rivals.find(player => player.id === c.marker)
    if (q && Math.abs(turn(c.angle, bearing(p, q))) < 90) return 'partial'
  }
  return 'complete'
}

/** Даёт время на разворот и разгон с текущей скорости. После контакта остаётся возможность восстановить ход. */
const movementDuration = (p: Participant, c: Candidate) => {
  if (!c.d) return c.action === 'wait' ? 0.85 : 0.4
  const rotation = Math.abs(turn(p.heading, c.angle))
  const forward = p.speed * clamp(Math.cos((rotation * Math.PI) / 180))
  return rotation / turnRate(p) + arrival(c.d, forward, acceleration(p), c.speed) + reaction(p)
}

export type ExecutionStatus =
  'complete' | 'partial' | 'retained' | 'failed' | 'interrupted' | 'timeout'

/** Разделяет итог действия и факт старта. Частичный проход не засчитывается как полный успех. */
const classify = (result: Outcome, started: boolean): ExecutionStatus => {
  if (result === 'timeout') return 'timeout'
  if (!started) return 'interrupted'
  if (result === 'complete' || result === 'goal') return 'complete'
  if (result === 'partial' || result === 'retained') return result
  return 'failed'
}

/** Ведёт мир фиксированными шагами до прерывания, получения результата или исчерпания времени. */
export const execute = (
  e: Episode,
  p: Participant,
  initial: Decision,
  view: Perception,
  control: Control,
  frames?: Frame[],
  details = true,
) => {
  const emit = recorder(e, p)
  const start = e.time
  const rivals = e.players.filter(q => q.team !== p.team)
  const contests = challenges(e, p, rivals)
  const { ball } = e
  const initialPressure = pressure(e, p, rivals).physical
  let decision = initial
  let decisionView = view
  let finalActual: ReturnType<typeof forecast>[] | undefined
  let c = initial.chosen
  let result: Outcome | undefined
  let other: Participant | undefined
  let touch: ReturnType<typeof firstTouch> | undefined
  let kick: Strike | undefined
  let receiver: Participant | undefined
  let observed = false
  let decided = false
  let checked = false
  let pending: ReturnType<typeof review>
  let reviewEnd = 0
  let reevaluations = 0
  let released = false
  let release = start
  let origin = xy(ball)
  let closestDistance = distance(origin, c.point)
  let flight = 0
  let duration = 0
  let setup = view.time + c.prep
  for (const q of e.players) if (q !== p) q.action = undefined

  /** Фиксирует итог приёма за адресатом и подтверждает контроль только после обработки. */
  const receive = (q: Participant) => {
    const recipient = recorder(e, q)
    q.touches = 0
    q.possession = 0
    recipient('BALL_RECEIVED', p.id)
    touch = firstTouch(e, q)
    if (ball.phase === 'loose') return 'loose'
    gainControl(e, q, p)
    emit('PASS_COMPLETED', q.id)
    return 'complete'
  }

  /** Находит фактический перехват, пересечение линии или остановку, не привязывая исход к цели паса. */
  const travel = (shot: boolean, trajectoryData: Strike): Outcome | undefined => {
    const last = xy(ball)
    const next = trajectory(trajectoryData, flight)
    const hit = firstContact(e, rivals, receiver, next, shot, flight)
    const exit = crossing(e, p, next, shot)
    if (hit && (!exit || distance(last, hit.point) <= distance(last, exit))) {
      closestDistance = Math.min(closestDistance, gap(c.point, last, hit.point))
      Object.assign(ball, xy(hit.point), { height: hit.height, speed: next.speed })
      other = hit.player
      if (other === receiver) return receive(other)
      const event = recorder(e, other)
      const outcome = hit.keeper
        ? ball.speed < 13 + other.profile.abilities.gkHandling / 7
          ? 'caught'
          : 'parried'
        : shot
          ? 'blocked'
          : 'intercept'
      event(
        hit.keeper ? 'GOALKEEPER_SAVE' : shot ? 'SHOT_BLOCKED' : 'PASS_INTERCEPTED',
        p.id,
        undefined,
        outcome,
      )
      if (outcome === 'caught' || outcome === 'intercept') {
        gainControl(e, other, p)
        other.touches = 1
        other.possession = 0
        if (distance(ball, other) > PHYSICS.receptionReach) Object.assign(ball, xy(other))
      } else looseBall(e, other)
      return outcome
    }
    if (exit) {
      closestDistance = Math.min(closestDistance, gap(c.point, last, exit))
      Object.assign(ball, bound(exit, e.field))
      ball.phase = exit.result === 'goal' ? 'goal' : 'out'
      if (exit.result === 'goal') e.score[p.team]++
      emit(exit.result === 'goal' ? 'GOAL' : 'BALL_OUT', undefined, undefined, exit.result)
      return exit.result
    }
    closestDistance = Math.min(closestDistance, gap(c.point, last, next))
    Object.assign(ball, next)
    if (ball.speed < 0.01 && ball.height === 0) {
      looseBall(e, p)
      return 'loose'
    }
    if (flight >= PHYSICS.flightLimit) return 'timeout'
  }

  while (!result && e.time + CONFIG.step <= CONFIG.maxTime) {
    e.time = Math.round((e.time + CONFIG.step) * 1000) / 1000
    const elapsed = e.time - start
    const previous = e.players.map(xy)
    const prior = xy(p)
    if (released) flight = e.time - release
    react(e, p, c, kick ? flight : elapsed, contests.recoveryTarget, kick)
    if (kick) advance(e, p, move(origin, c.angle, 1.4), 2)
    else if (released) carry(e, p, c, rivals)
    else {
      p.speed = Math.max(0, p.speed - PHYSICS.brake * CONFIG.step)
      advance(e, p)
      if (decided) {
        const rotation = turnRate(p) * CONFIG.step
        p.body += clamp(turn(p.body, c.angle), -rotation, rotation)
      }
    }
    separate(e, previous)
    if (kick) {
      if (receiver && !observed && flight >= reaction(receiver)) {
        observed = true
        const look = perceive(
          e,
          receiver,
          Math.max(0, distance(receiver, ball) / Math.max(ball.speed, 1)),
        )
        if (look.scanned) recorder(e, receiver)('PLAYER_SCANNED')
      }
      result = travel(c.action === 'shot', kick)
    } else {
      follow(e, p, prior, c, released)
      const contest = contests.challenge(c, released)
      if (contest) {
        result = contest.result
        other = rivals.find(q => q.id === contest.defender)
      } else if (released) {
        const recovery = c.d ? contests.duels.length * reaction(p) : 0
        if (
          flight >= Math.min(CONFIG.horizon, duration + recovery) ||
          (c.d && distance(p, c.point) < 0.3)
        ) {
          result = movementResult(e, p, c, origin, rivals, initialPressure)
          if (c.d) emit('DRIBBLE_COMPLETED', c.marker, undefined, result)
          if (c.action === 'wait') {
            const look = perceive(e, p)
            if (look.scanned) emit('PLAYER_SCANNED')
            emit('PERCEPTION_UPDATED', undefined, look.contacts.length)
          }
        }
      } else if (!decided && elapsed + 1e-8 >= view.time) {
        decided = true
        p.action = c.action
        emit('DECISION_MADE', c.target, c.id)
        emit('ACTION_PREPARATION_STARTED', c.target)
        if (
          !p.touches &&
          ball.speed > 0 &&
          !c.tags.includes('oneTouch') &&
          c.action !== 'receive' &&
          c.action !== 'touch'
        ) {
          touch = firstTouch(e, p)
          setup += touch.delay
          if (ball.owner === null) {
            result = 'loose'
            emit('ACTION_CANCELLED', c.target, touch.result, result)
          }
        }
      } else if (
        decided &&
        !checked &&
        elapsed >= view.time + (setup - view.time) * PHYSICS.reviewStage
      ) {
        checked = true
        const stage = (elapsed - view.time) / (setup - view.time)
        pending = review(e, p, initial, view, control, stage)
        if (pending) {
          reviewEnd = elapsed + pending.cost
          setup += pending.cost
        }
      } else if (pending && elapsed + 1e-8 >= reviewEnd) {
        const next = pending
        pending = undefined
        reevaluations++
        const revised = next.decision?.chosen ?? c
        recorder(e, { ...p, action: revised.action })(
          'ACTION_REEVALUATED',
          revised.target,
          revised.id,
        )
        if (!next.decision) {
          emit('ACTION_CANCELLED', c.target, next.reason, 'cancelled')
          result = 'cancelled'
        } else {
          decision = next.decision
          decisionView = next.latest
          const others = e.players.filter(q => q !== p)
          if (details)
            finalActual = decision.options.map(option => forecast(e, p, option, others, next.cost))
          if (decision.chosen.id !== c.id) {
            emit('ACTION_CANCELLED', c.target, c.id, 'cancelled')
            p.action = decision.chosen.action
            emit('ACTION_PREPARATION_STARTED', decision.chosen.target, decision.chosen.id)
            setup = elapsed + decision.chosen.prep
          }
          c = decision.chosen
        }
      }
      if (!result && !released && decided && elapsed + 1e-8 >= setup) {
        released = true
        release = e.time
        origin = xy(ball)
        closestDistance = distance(origin, c.point)
        emit('ACTION_STARTED', c.target)
        if (c.kick) {
          kick = strike(e, p, c)
          receiver = e.players.find(q => q.id === c.target)
          releaseControl(e, p, c.target)
          ball.speed = kick.speed
          ball.height = 0
          ball.phase = 'flight'
          emit(c.action === 'shot' ? 'SHOT_EXECUTED' : 'PASS_EXECUTED', c.target, kick.speed)
          emit('BALL_IN_FLIGHT', c.target)
        } else if (c.action === 'receive' || c.action === 'touch') {
          touch = firstTouch(e, p, c.action === 'touch', c.angle, c.skill)
          result =
            ball.owner === null ? 'loose' : touch.result === 'awkward' ? 'retained' : 'complete'
        } else {
          duration = movementDuration(p, c)
          if (c.d) emit('DRIBBLE_STARTED', c.marker)
        }
      }
    }
    if (!result && e.time + CONFIG.step <= CONFIG.maxTime) frames?.push(frame(e))
  }

  result ??= 'timeout'
  const status = classify(result, released)
  const success = status === 'complete'
  const interrupted = status === 'interrupted'
  if (ball.owner !== p.id) {
    p.touches = 0
    p.possession = 0
  } else {
    p.possession += e.time - start
    p.touches = Math.max(p.touches, 1)
  }
  if (ball.phase !== 'flight') {
    ball.speed = 0
    ball.height = 0
  }
  const lastDefender = contests.duels.at(-1)?.defender
  const counterpart = c.target ?? other?.id ?? lastDefender ?? c.marker ?? -1
  const danger = zone(ball, e.field, e.direction[p.team]).third === 'own' && ball.owner !== p.id
  if (!released && (result === 'tackled' || result === 'loose')) {
    // Потеря до старта относится к защите мяча или обработке, даже если планировался пас.
    remember(p, e.time, other?.id ?? -1, other ? 'shield' : 'receive', false, { danger })
  } else if (released && result !== 'timeout') {
    const delivered = !!receiver && other === receiver
    if (status !== 'retained' && status !== 'partial')
      remember(p, e.time, counterpart, c.action, success || delivered, {
        risk: c.risk,
        danger,
        keyPass: success && c.tags.includes('through'),
        goal: result === 'goal',
      })
    if (other && other.team !== p.team)
      remember(
        other,
        e.time,
        p.id,
        c.action,
        ball.owner === other.id || result === 'parried' || result === 'blocked',
      )
    if (other && other === receiver)
      remember(other, e.time, p.id, 'receive', ball.owner === other.id)
  }
  p.state.energy = clamp(
    p.state.energy - ((e.time - start) * (110 - p.profile.abilities.stamina)) / 100,
    0,
    100,
  )
  emit(
    interrupted || status === 'timeout' ? 'ACTION_INTERRUPTED' : 'ACTION_COMPLETED',
    other?.id,
    undefined,
    result,
  )
  if (ball.owner === null || e.cycle >= CONFIG.maxActions || e.time + CONFIG.step > CONFIG.maxTime)
    emit('EPISODE_FINISHED', other?.id, undefined, result)
  frames?.push(frame(e))
  return {
    result,
    status,
    decided,
    success,
    interrupted,
    origin,
    end: xy(ball),
    intended: xy(c.point),
    closestDistance,
    direction: kick?.direction ?? c.angle,
    speed: kick?.speed ?? 0,
    requestedSpeed: kick?.requestedSpeed ?? 0,
    peak: kick?.peak ?? 0,
    flight,
    error: kick?.error ?? 0,
    powerError: kick?.powerError ?? 0,
    heightError: kick?.heightError ?? 0,
    touch,
    setup: (released ? release : e.time) - start,
    released,
    duels: contests.duels,
    reevaluations,
    decision,
    decisionView,
    finalActual,
  }
}
