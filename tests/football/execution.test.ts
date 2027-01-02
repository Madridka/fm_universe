import { expect, test } from 'bun:test'

import { generate } from '@/football/simulation/actions'
import { challenges, duel } from '@/football/simulation/duels'
import { simulate } from '@/football/simulation/engine'
import { distance, xy } from '@/football/simulation/geometry'
import { CONFIG, owner } from '@/football/simulation/model'
import { separate } from '@/football/simulation/movement'
import { perceive } from '@/football/simulation/perception'
import { PHYSICS } from '@/football/simulation/physics'
import { scenario } from '@/football/simulation/scenarios'
import { trajectory } from '@/football/simulation/trajectory'

import type { Report } from '@/football/simulation/engine'
import type { SimulationEvent } from '@/football/simulation/model'
import type { Strike } from '@/football/simulation/trajectory'

/** Создаёт коридор длиной десять метров с партнёром перед владельцем. */
const lane = () => {
  const e = scenario('press')
  e.players = e.players.slice(0, 2)
  Object.assign(e.players[1], { x: 59, y: 29, speed: 0 })
  owner(e).profile.abilities.scanning = 100
  return e
}

/** Ищет факт за нужным участником и проверяет его обязательное наличие. */
const event = (r: Report, type: SimulationEvent['type'], actor?: number) => {
  const found = r.state.events.find(e => e.type === type && (!actor || e.actor === actor))
  if (!found) throw new Error(type)
  return found
}

/** Сопоставляет порядок фактов с фактическим временем симуляции. */
const inOrder = (r: Report, types: SimulationEvent['type'][]) => {
  const events = r.state.events
  expect(events.every((ev, i) => !i || ev.time >= events[i - 1].time)).toBe(true)
  let index = 0
  for (const entry of events) if (entry.type === types[index]) index++
  expect(index).toBe(types.length)
}

test('Время предварительного обзора отрицательно, а выбор завершается после движения мира', () => {
  const e = lane()
  e.players[1].speed = 1
  const r = simulate(e, { mode: 'manual', tag: 'oneTouch', target: 2 })
  const made = event(r, 'DECISION_MADE')
  expect(event(r, 'PLAYER_SCANNED').time).toBe(-e.before)
  expect(made.time - event(r, 'DECISION_STARTED').time).toBeCloseTo(r.view.time, 10)
  expect(event(r, 'ACTION_STARTED').time).toBeGreaterThan(made.time)
  expect(r.frames.find(f => f.time === made.time)?.players[1].x).toBeGreaterThan(e.players[1].x)
  expect(r.state.events.some(ev => ev.type === 'FIRST_TOUCH' && ev.actor === 1)).toBe(false)
  inOrder(r, [
    'PERCEPTION_STARTED',
    'BALL_RECEIVED',
    'DECISION_STARTED',
    'DECISION_MADE',
    'ACTION_PREPARATION_STARTED',
    'ACTION_STARTED',
    'PASS_EXECUTED',
    'BALL_IN_FLIGHT',
    'ACTION_COMPLETED',
  ])
})

test('Пас после обработки меняет индивидуальный контроль и правильно назначает авторов', () => {
  const r = simulate(lane(), { mode: 'manual', tag: 'pass', standard: true, target: 2 })
  inOrder(r, [
    'BALL_RECEIVED',
    'DECISION_MADE',
    'ACTION_PREPARATION_STARTED',
    'FIRST_TOUCH',
    'ACTION_STARTED',
    'BALL_CONTROL_RELEASED',
    'PASS_EXECUTED',
    'BALL_IN_FLIGHT',
    'BALL_RECEIVED',
    'FIRST_TOUCH',
    'BALL_CONTROL_GAINED',
    'PASS_COMPLETED',
    'ACTION_COMPLETED',
  ])
  expect(event(r, 'PASS_EXECUTED', 1).other).toBe(2)
  expect(event(r, 'BALL_RECEIVED', 2).other).toBe(1)
  expect(event(r, 'FIRST_TOUCH', 2).other).toBeUndefined()
  expect(
    r.state.events.some(
      ev => ev.type === 'TEAM_POSSESSION_LOST' || ev.type === 'TEAM_POSSESSION_CHANGED',
    ),
  ).toBe(false)
  expect(
    r.frames.some(f => f.ball.phase === 'flight' && f.ball.owner === null && f.ball.team === 0),
  ).toBe(true)
  expect(r.state.ball).toMatchObject({ team: 0, owner: 2, phase: 'controlled' })
  expect(r.execution.status).toBe('complete')
})

test('Потеря на обработке оставляет мяч свободным без командного перехода', () => {
  const e = lane()
  Object.assign(owner(e).profile.abilities, {
    firstTouch: 1,
    ballControl: 1,
    balance: 1,
    reactions: 1,
  })
  e.ball.speed = 35
  const r = simulate(e, { mode: 'manual', tag: 'receive' })
  inOrder(r, [
    'ACTION_STARTED',
    'FIRST_TOUCH',
    'BALL_CONTROL_RELEASED',
    'BALL_LOOSE',
    'ACTION_COMPLETED',
    'EPISODE_FINISHED',
  ])
  expect(r.state.ball).toMatchObject({ team: 0, owner: null, phase: 'loose' })
  expect(r.state.events.some(ev => ev.type === 'TEAM_POSSESSION_CHANGED')).toBe(false)
})

test('Только подтверждённый перехват завершает владение команды', () => {
  const e = scenario('press')
  e.players = [owner(e), e.players[1], e.players[4]]
  Object.assign(e.players[1], { x: 64, y: 29, speed: 0 })
  Object.assign(e.players[2], { x: 58, y: 29, speed: 0 })
  const r = simulate(e, { mode: 'manual', tag: 'oneTouch', target: 2 })
  inOrder(r, [
    'PASS_EXECUTED',
    'BALL_IN_FLIGHT',
    'PASS_INTERCEPTED',
    'BALL_CONTROL_GAINED',
    'TEAM_POSSESSION_LOST',
    'TEAM_POSSESSION_CHANGED',
    'TEAM_POSSESSION_GAINED',
  ])
  expect(event(r, 'PASS_INTERCEPTED', 5)).toMatchObject({ team: 1, other: 1 })
  expect(event(r, 'TEAM_POSSESSION_LOST', 1).other).toBe(5)
  expect(r.state.ball).toMatchObject({ owner: 5, team: 1, phase: 'controlled' })
})

test('Вратарь совершает сейв, у удара и сейва разные авторы', () => {
  const e = scenario('finish')
  Object.assign(e.players[2], { x: 98, y: 33, speed: 0 })
  e.ball.speed = 0
  const r = simulate(e, { mode: 'manual', tag: 'shot', point: { x: 105, y: 33 } })
  inOrder(r, [
    'ACTION_STARTED',
    'SHOT_EXECUTED',
    'BALL_IN_FLIGHT',
    'GOALKEEPER_SAVE',
    'ACTION_COMPLETED',
  ])
  expect(event(r, 'GOALKEEPER_SAVE', 3).other).toBe(1)
  expect(event(r, 'SHOT_EXECUTED').actor).toBe(1)
  if (r.execution.result === 'parried') expect(r.state.ball.phase).toBe('loose')
})

test('До завершения обдумывания отбор не создаёт ложного выбора', () => {
  const e = scenario('wing')
  Object.assign(e.players[3], { x: 85.7, y: 7, speed: 0 })
  const r = simulate(e, { mode: 'manual', tag: 'dribble' })
  inOrder(r, ['DECISION_STARTED', 'TACKLE_ATTEMPTED', 'TACKLE_RESOLVED', 'ACTION_INTERRUPTED'])
  expect(r.state.events.some(ev => ev.type === 'DECISION_MADE')).toBe(false)
  expect(r.state.time).toBeLessThan(r.view.time)
})

test('Отбор при подготовке прерывает намерение до начала движения', () => {
  const r = simulate(scenario('wing'), { mode: 'manual', tag: 'dribble' })
  inOrder(r, [
    'DECISION_MADE',
    'ACTION_PREPARATION_STARTED',
    'TACKLE_ATTEMPTED',
    'ACTION_INTERRUPTED',
  ])
  expect(r.execution).toMatchObject({ status: 'interrupted', released: false })
  expect(r.state.events.some(ev => ev.type === 'ACTION_STARTED')).toBe(false)
  expect(event(r, 'TACKLE_ATTEMPTED', 4).other).toBe(1)
})

test('Повторная оценка может сменить намерение только до исполнения', () => {
  const r = simulate(scenario('split'))
  expect(r.initialDecision.chosen.id).not.toBe(r.decision.chosen.id)
  expect(r.execution.reevaluations).toBe(1)
  expect(r.decisionView.contacts).not.toEqual(r.view.contacts)
  inOrder(r, [
    'DECISION_MADE',
    'ACTION_REEVALUATED',
    'ACTION_CANCELLED',
    'ACTION_PREPARATION_STARTED',
    'ACTION_STARTED',
  ])
  expect(r.actual).toHaveLength(r.decision.options.length)
  expect(simulate(scenario('split'), { mode: 'auto' }, false, false).state).toEqual(r.state)
})

test('Сила влияет и на время прибытия к фиксированной цели, и на дальность проката', () => {
  const kick: Strike = {
    origin: { x: 0, y: 0 },
    intended: { x: 10, y: 0 },
    speed: 10,
    direction: 0,
    requestedSpeed: 10,
    error: 0,
    powerError: 0,
    heightError: 0,
    peak: 0,
    landing: 0,
  }
  const weak = { ...kick, speed: 7, powerError: -0.3 }
  const hard = { ...kick, speed: 13, powerError: 0.3 }
  expect(trajectory(weak, 4).x).toBeLessThan(10)
  expect(trajectory(weak, 4).speed).toBe(0)
  expect(trajectory(kick, 1).x).toBeLessThan(10)
  expect(trajectory(hard, 1).x).toBeGreaterThan(10)
  expect(trajectory(hard, 1).speed).toBeLessThan(hard.speed)
  expect(trajectory(hard, 2).x).toBeGreaterThan(trajectory(hard, 1).x)
  const aerial = { ...kick, landing: 2 }
  expect(trajectory(aerial, 1).height).toBeCloseTo(PHYSICS.gravity / 2)
  expect(trajectory(aerial, 1).speed).toBeGreaterThan(trajectory(kick, 1).speed)
  expect(trajectory(aerial, 2).height).toBe(0)
})

test('Техника запланированной длинной передачи не защищает от отбора', () => {
  const e = scenario('press')
  const p = owner(e)
  const q = e.players[4]
  Object.assign(e.players[1], { x: p.x + 35, y: p.y })
  Object.assign(q, { x: p.x + 1.2, y: p.y })
  const view = perceive(e, p)
  view.contacts = [{ ...e.players[1], time: 0, certainty: 1, source: 'central' }]
  /** Пересчитывает идентичный дальний пас при изменении профильного навыка. */
  const build = () =>
    generate(e, p, view, { mode: 'auto' }).find(c => c.target === 2 && c.tags.includes('long'))!
  const action = build()
  const control = duel(e, p, q, action, false, 1)
  p.profile.abilities.longPassing = 1
  expect(build().quality).toBeLessThan(action.quality)
  expect(duel(e, p, q, build(), false, 1)).toEqual(control)
  e.ball.x = p.x - 0.3
  const protectedBall = duel(e, p, q, action, false, 1)
  e.ball.x = p.x + 0.3
  expect(duel(e, p, q, action, false, 1).control).toBeLessThan(protectedBall.control)
})

test('Первый выигранный контакт не исключает отбор вторым защитником', () => {
  const r = simulate(scenario('double'), { mode: 'manual', tag: 'beat', point: { x: 84, y: 31 } })
  expect(r.execution.duels.map(d => [d.defender, d.result])).toEqual([
    [2, 'complete'],
    [3, 'tackled'],
  ])
  expect(r.state.ball.owner).toBe(3)
  expect(r.execution.success).toBe(false)
  inOrder(r, [
    'TACKLE_ATTEMPTED',
    'TACKLE_RESOLVED',
    'DRIBBLE_STARTED',
    'TACKLE_ATTEMPTED',
    'TACKLE_RESOLVED',
  ])
  for (const f of r.frames)
    for (const [i, p] of f.players.entries()) {
      for (const q of f.players.slice(i + 1))
        expect(distance(p, q)).toBeGreaterThan(2 * PHYSICS.bodyRadius - 1e-4)
    }
})

test('Повторный контакт требует выхода из единоборства и восстановления', () => {
  const e = scenario('double')
  e.cycle = 1
  const p = owner(e)
  const q = e.players[1]
  q.x = p.x + 0.8
  const c = generate(e, p, perceive(e, p), { mode: 'auto' }).find(c => c.action === 'beat')!
  const { challenge, duels } = challenges(e, p, [q])
  challenge(c, false)
  expect(duels[0].result).toBe('complete')
  e.time = CONFIG.step
  challenge(c, false)
  e.time = 1.5
  challenge(c, false)
  expect(duels).toHaveLength(1)
  q.x += 2
  challenge(c, false)
  q.x -= 2
  challenge(c, false)
  expect(duels).toHaveLength(2)
})

test('Совпавшие центры на границе разрешаются детерминированно, встречные не меняются местами', () => {
  const e = lane()
  const [a, b] = e.players
  a.x = b.x = 0
  const copy = structuredClone(e)
  separate(e, e.players.map(xy))
  separate(copy, copy.players.map(xy))
  expect(copy.players).toEqual(e.players)
  expect(distance(a, b)).toBeCloseTo(PHYSICS.bodyRadius * 2)
  expect(a.x).toBeGreaterThanOrEqual(0)
  a.x = 20.4
  b.x = 20.25
  separate(e, [
    { x: 20, y: a.y },
    { x: 20.65, y: b.y },
  ])
  expect(a.x).toBeLessThan(b.x)
  expect(distance(a, b)).toBeCloseTo(PHYSICS.bodyRadius * 2)
})
