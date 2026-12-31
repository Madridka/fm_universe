import { mastery, SKILLS } from '@/football/simulation/actions'
import { frame, recorder } from '@/football/simulation/events'
import { bearing, bound, clamp, distance, inside, move, nearest, project, turn, xy } from '@/football/simulation/geometry'
import { remember } from '@/football/simulation/memory'
import { CONFIG, stream } from '@/football/simulation/model'
import { advance, fatigue, pace, reaction } from '@/football/simulation/movement'
import { perceive } from '@/football/simulation/perception'
import { pressure } from '@/football/simulation/pressure'

import type { Candidate } from '@/football/simulation/actions'
import type { Frame } from '@/football/simulation/events'
import type { Episode, Outcome, Participant, Point } from '@/football/simulation/model'

/** Преобразует ошибку приёма в отскок и задержку следующего решения. */
export const firstTouch = (e: Episode, p: Participant, directed = false) => {
  const stress = pressure(e, p, e.players)
  const difficulty = e.ball.speed / 55 + e.ball.height / 5 + stress.physical / 4 +
    Math.abs(turn(p.body, bearing(p, e.ball))) / 900 + (e.time - p.lastScan > 2 ? 0.1 : 0)
  const quality = mastery(p, SKILLS.receive) - difficulty + stream(e, 'touch' + p.id)() * 0.35
  p.touches++
  e.ball.speed = 0
  e.ball.height = 0
  const result = quality < -0.22 ? 'lostTouch' : quality < 0 ? 'bounce' : quality < 0.28 ?
    'awkward' : directed ? 'directed' : quality > 0.72 ? 'perfect' : 'controlledTouch'
  const offset = result === 'lostTouch' ? 3 : result === 'bounce' ? 1.8 : clamp(0.52 - quality)
  Object.assign(e.ball, bound(move(p, p.body, offset), e.field))
  if (offset > 1.4) e.ball.owner = null
  return { result, delay: offset * 0.4 }
}
/** Считает исход борьбы один раз по профильным умениям и углу сближения. */
const duel = (e: Episode, p: Participant, q: Participant, c: Candidate): Outcome => {
  const defence = mastery(q, ['standingTackle','defensivePositioning','anticipation','reactions',
    'acceleration','balance','strength','concentration'])
  const margin = c.quality + c.skill * 0.08 + (p.state.confidence - 50) / 500 -
    defence + Math.abs(turn(q.heading, bearing(q, p))) / 900 + (stream(e, 'duel')() - 0.5) * 0.72
  return margin < -0.18 ? 'tackled' : margin < -0.08 ? 'loose' : margin < 0 ? 'blocked' :
    margin < 0.1 ? 'retained' : margin < 0.18 ? 'partial' : 'complete'
}
/** Двигает остальных участников во время обдумывания, подготовки и полёта. */
const react = (e: Episode, p: Participant, c: Candidate, elapsed: number, flight: boolean, end: Point) => {
  for (const q of e.players) {
    if (q === p) continue
    const a = q.profile.abilities
    const delay = reaction(q) + (100 - a.anticipation) / 500 +
      (q.team === p.team ? 0 : (100 - q.profile.tendencies.pressingFrequency) / 700) +
      (flight && c.technique === 'disguisedPass' ? c.skill * 0.16 : 0)
    let target: Point | undefined
    if (elapsed >= delay) {
      if (q.id === c.target && flight) target = end
      if (q.team !== p.team) {
        const cut = project(q, e.ball, end)
        if (flight && distance(q, cut) < 14) target = cut
        else if (distance(q, p) < CONFIG.pressRadius * e.pressing && q.position !== 'GK') target = p
      }
    }
    const effort = q.team === p.team ? a.offTheBall : a.defensivePositioning
    advance(e, q, target, pace(q) * (0.65 + (effort + q.profile.personality.workRate) / 570))
  }
}
/** Рассчитывает траекторию и первое достижимое пересечение внутри каждого шага. */
export const execute = (e: Episode, p: Participant, c: Candidate, delay: number, frames: Frame[]) => {
  const emit = recorder(e, p)
  const start = e.time
  const rivals = e.players.filter(q => q.team !== p.team)
  const receiver = e.players.find(q => q.id === c.target)
  const shot = c.action === 'shot'
  const random = stream(e, 'execution')
  const ball = e.ball
  let result: Outcome = 'timeout'
  let other: Participant | undefined
  let touch: ReturnType<typeof firstTouch> | undefined
  let challenged = false
  let released = false
  let observed = false
  let turnover = false
  let origin = xy(ball)
  let end = xy(c.point)
  let direction = c.angle
  let speed = 0
  let flight = 0
  let error = 0
  let powerError = 0
  let release = start
  let setup = delay + c.prep
  const duration = c.d ? Math.max(0.55, c.d / c.speed + 0.45) : c.action === 'wait' ? 0.85 : 0.4
  /** Регистрирует поединок только при физическом контакте с мячом. */
  const challenge = () => {
    const defender = nearest(ball, rivals)
    if (!defender || challenged || distance(ball, defender) > CONFIG.reach) return false
    challenged = true
    emit('TACKLE_ATTEMPTED', defender.id)
    other = defender
    result = duel(e, p, defender, c)
    if (result === 'tackled') {
      ball.owner = defender.id
      turnover = true
    }
    if (result === 'loose') ball.owner = null
    return result !== 'complete'
  }
  while (e.time + CONFIG.step <= CONFIG.maxTime) {
    e.time = Math.round((e.time + CONFIG.step) * 1000) / 1000
    const elapsed = e.time - start
    if (!p.touches && ball.speed > 0 && !c.tags.includes('oneTouch') && elapsed >= delay &&
      c.action !== 'receive' && c.action !== 'touch') {
      touch = firstTouch(e, p)
      emit('FIRST_TOUCH', p.id, touch.result)
      setup += touch.delay
      if (ball.owner === null) {
        result = 'loose'
        break
      }
    }
    if (elapsed < setup) {
      react(e, p, c, elapsed, false, c.point)
      if (p.speed > 0) {
        p.speed = Math.max(0, p.speed - 8 * CONFIG.step)
        const previous = xy(p)
        advance(e, p)
        Object.assign(ball, bound({ x: ball.x + p.x - previous.x, y: ball.y + p.y - previous.y }, e.field))
      }
      p.body += clamp(turn(p.body, direction), -12, 12)
      if (challenge()) break
      frames.push(frame(e))
      continue
    }
    if (!released) {
      released = true
      release = e.time
      emit('ACTION_STARTED', c.target)
      if (c.kick) {
        const load = pressure(e, p, rivals).physical
        const spread = (1 - c.quality) * 0.21 + c.difficulty * 0.08 +
          load * (100 - p.profile.abilities.composure) / 900 + fatigue(p) * 0.06 +
          p.state.nervousness / 2000
        origin = xy(ball)
        error = (random() * 2 - 1) * spread * 55
        powerError = (random() * 2 - 1) * spread
        direction = bearing(origin, c.point) + error
        speed = c.speed * (1 + powerError)
        const range = distance(origin, c.point)
        end = move(origin, direction, shot ? range + 8 : range * (1 + powerError))
        ball.owner = null
        ball.speed = speed
        emit(shot ? 'SHOT_EXECUTED' : 'PASS_EXECUTED', c.target, speed)
      } else {
        if (c.action === 'receive' || c.action === 'touch') {
          touch = firstTouch(e, p, c.action === 'touch')
          emit('FIRST_TOUCH', p.id, touch.result)
          if (ball.owner === null) {
            result = 'loose'
            break
          }
        }
        if (c.d) emit('DRIBBLE_STARTED', c.marker)
      }
    }
    flight = e.time - release + CONFIG.step
    if (!c.kick) {
      if (c.d) advance(e, p, c.point, c.speed)
      Object.assign(ball, xy(p), { speed: c.d ? p.speed : 0 })
      react(e, p, c, elapsed, false, c.point)
      if (challenge()) break
      if (flight >= duration || (c.d && distance(p, c.point) < 0.3)) {
        result = c.d && distance(p, c.point) > 2 ? 'partial' : 'complete'
        if (c.d) emit('DRIBBLE_COMPLETED', other?.id, undefined, result)
        break
      }
    } else {
      const previous = xy(ball)
      const length = distance(origin, end)
      const travelled = Math.min(length, speed * flight)
      const next = move(origin, direction, travelled)
      ball.height = c.tags.includes('cross') || (c.tags.includes('long') && !c.technique) ?
        4 * Math.sin(Math.PI * travelled / Math.max(length, 0.01)) : 0
      react(e, p, c, flight, true, end)
      if (receiver && !observed && flight >= reaction(receiver)) {
        observed = true
        const look = perceive(e, receiver, Math.max(0, length / speed - flight))
        if (look.scanned) emit('PLAYER_SCANNED', receiver.id)
      }
      advance(e, p, move(origin, c.angle, 1.4), 2)
      const hits = rivals.map(q => {
        const keeper = shot && q.position === 'GK'
        const keeping = keeper ? mastery(q, ['gkReflexes','gkDiving','gkPositioning','jumping',
          'gkOneOnOnes','reactions','concentration']) : 0
        const reach = keeper ? 0.55 + Math.min(1.95, Math.max(0, flight - reaction(q)) * keeping * 6) : CONFIG.reach
        const point = project(q, previous, next)
        return { q, point, keeper, hit: inside(point, e.field) && distance(q, point) <= reach &&
          ball.height < 1.1 + q.profile.abilities.jumping / 100 }
      }).filter(h => h.hit).sort((a, b) => a.point.t - b.point.t)
      const hit = hits[0]
      Object.assign(ball, xy(hit?.point ?? next))
      if (hit) {
        other = hit.q
        if (hit.keeper) {
          result = speed < 13 + other.profile.abilities.gkHandling / 7 ? 'caught' : 'parried'
          emit('GOALKEEPER_SAVE', other.id, undefined, result)
        } else {
          result = shot ? 'blocked' : 'intercept'
          emit(shot ? 'SHOT_BLOCKED' : 'PASS_INTERCEPTED', other.id)
        }
        if (result === 'caught' || result === 'intercept') ball.owner = other.id
        break
      }
      if (!inside(ball, e.field) || (shot && (ball.x <= 0 || ball.x >= e.field.length))) {
        const line = e.direction[p.team] > 0 ? e.field.length : 0
        const ratio = (line - previous.x) / (next.x - previous.x || 1)
        if (shot && ratio >= 0 && ratio <= 1) {
          ball.y = previous.y + ratio * (next.y - previous.y)
          const offset = Math.abs(ball.y - e.field.width / 2)
          result = Math.abs(offset - 3.66) <= 0.12 ? 'post' : offset < 3.66 ? 'goal' : 'miss'
        } else result = 'out'
        Object.assign(ball, bound(ball, e.field))
        if (result === 'goal') e.score[p.team]++
        emit(result === 'goal' ? 'GOAL' : 'BALL_OUT', undefined, undefined, result)
        break
      }
      if (receiver && distance(receiver, ball) <= 1.15 && ball.height < 1.4) {
        other = receiver
        ball.owner = receiver.id
        receiver.touches = 0
        receiver.possession = 0
        emit('BALL_RECEIVED', receiver.id)
        touch = firstTouch(e, receiver)
        emit('FIRST_TOUCH', receiver.id, touch.result)
        result = ball.owner === null ? 'loose' : 'complete'
        if (result === 'complete') emit('PASS_COMPLETED', receiver.id)
        break
      }
      if (travelled >= length) {
        result = shot ? 'miss' : 'loose'
        break
      }
    }
    frames.push(frame(e))
  }
  const success = result === 'complete' || result === 'goal' || result === 'partial' || result === 'retained'
  if (ball.owner !== p.id) {
    if (!success) emit('POSSESSION_LOST', other?.id)
    emit('POSSESSION_CHANGED', ball.owner ?? undefined)
    p.touches = 0
    p.possession = 0
  } else {
    p.possession += e.time - start
    p.touches++
  }
  if (other && ball.owner === other.id && other !== receiver) {
    other.touches = 1
    other.possession = 0
    if (turnover || distance(ball,other) > 1.4) Object.assign(ball, xy(other))
  }
  ball.speed = 0
  ball.height = 0
  remember(p, e.time, other?.id ?? c.target ?? -1, c.action, success)
  if (other) remember(other, e.time, p.id, c.action, other.team === p.team ? success : !success)
  p.state.energy = clamp(p.state.energy - (e.time - start) * (110 - p.profile.abilities.stamina) / 100, 0, 100)
  emit('EPISODE_FINISHED', other?.id, undefined, result)
  frames.push(frame(e))
  return { result, success, origin, end, direction, speed, flight, error, powerError, touch, setup, released }
}
