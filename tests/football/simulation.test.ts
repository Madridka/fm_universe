import { expect, test } from 'bun:test'

import { loadFootballDatabase } from '@/football'
import { generate } from '@/football/simulation/actions'
import { decide } from '@/football/simulation/decision'
import { batch, replay, sequence, simulate } from '@/football/simulation/engine'
import { firstTouch } from '@/football/simulation/execution'
import { parseScenario, validCondition, validScenario } from '@/football/simulation/format'
import {
  aperture,
  arrival,
  bearing,
  bound,
  distance,
  gap,
  inSector,
  lane,
  nearest,
  normalize,
  predict,
  project,
  relative,
  turn,
  xy,
  zone,
} from '@/football/simulation/geometry'
import { evaluateCondition, instructions } from '@/football/simulation/instructions'
import { recall, remember } from '@/football/simulation/memory'
import { CONFIG, owner } from '@/football/simulation/model'
import { advance, reaction } from '@/football/simulation/movement'
import { perceive } from '@/football/simulation/perception'
import { pressure } from '@/football/simulation/pressure'
import { DEMO, rule, scenario, SCENARIOS, substitute } from '@/football/simulation/scenarios'

import type { Condition, Episode, Observation } from '@/football/simulation/model'

const a = { x: 0, y: 0 }
const b = { x: 3, y: 4 }
const field = { length: 105, width: 68 }

test('Метры, нулевой вектор, конечный отрезок и вырожденная линия', () => {
  expect(distance(a, b)).toBe(5)
  expect(normalize(a)).toEqual(a)
  expect(project(b, a, a)).toEqual({ ...a, t: 0 })
  expect(gap(b, a, a)).toBe(5)
  expect(project({ x: 6, y: 8 }, a, b).t).toBe(1)
  expect(nearest(a, [])).toBeUndefined()
  expect(bound({ x: 120, y: -1 }, field)).toEqual({ x: 105, y: 0 })
  expect(aperture({ x: 90, y: 34 }, { x: 105, y: 34 })).toBeGreaterThan(20)
})
test('Смена половин сохраняет тактические стороны', () => {
  const mirror = relative(b, field, -1)
  expect(relative(mirror, field, -1)).toEqual(b)
  expect(zone(b, field, 1)).toEqual(zone(mirror, field, -1))
  expect(zone(b, field, -1).side).toBe('right')
})
test('Секторы и углы на границе оборота', () => {
  expect(turn(359, 1)).toBe(2)
  expect(inSector(a, a, 180, 0)).toBe(true)
  expect(inSector(a, b, 0, 45)).toBe(false)
  expect(inSector(a, b, 0, 60)).toBe(true)
  expect(bearing(a, { x: 0, y: 1 })).toBe(90)
})
test('Ускорение, предел скорости и разворот', () => {
  expect(arrival(4, 0, 2, 6)).toBe(2)
  expect(arrival(8, 0, 2, 2)).toBe(4.5)
  expect(arrival(0, 0, 0, 0)).toBe(0)
  const e = scenario('wing')
  const p = owner(e)
  p.speed = 4
  expect(predict(p, 10, field).x).toBe(105)
  advance(e, p, a)
  expect(Math.abs(p.heading)).toBeLessThan(20)
})
test('Близость к линии влияет на риск, дальний защитник её не закрывает', () => {
  const p = owner(scenario('press'))
  expect(lane(a, b, [{ ...p, x: 1.5, y: 2 }]).risk).toBeGreaterThan(lane(a, b, [p]).risk)
})
test('Сканирование до получения и периферия', () => {
  const e = scenario('press')
  const p = owner(e)
  p.profile.abilities.scanning = 100
  expect(perceive(e, p, 0.8).scanned).toBe(true)
  p.profile.abilities.scanning = 1
  expect(perceive(e, p, 0.8).scanned).toBe(false)
  const view = perceive(e, p)
  expect(view.peripheral).toBeGreaterThan(view.central)
})
test('Память экстраполируется без повторного обновления даты и затем исчезает', () => {
  const e = scenario('press')
  const p = owner(e)
  p.memory = [{ ...e.players[1], time: 0, certainty: 1, source: 'central', speed: 2 }]
  e.time = 1
  const recent = recall(e, p)[0]
  e.time = 6
  expect(recall(e, p)[0].certainty).toBeLessThan(recent.certainty)
  e.time = 8
  expect(recall(e, p)).toHaveLength(0)
  for (let i = 0; i < 50; i++) remember(p, i, 2, 'beat', false)
  expect(p.history.length).toBe(CONFIG.interactions)
})
test('Усталость замедляет реакцию, давление сокращает окно', () => {
  const e = scenario('press')
  const p = owner(e)
  const time = reaction(p)
  p.state.energy = 1
  expect(reaction(p)).toBeGreaterThan(time)
  expect(pressure(e, p, e.players).available).toBeLessThan(pressure(e, p, []).available)
})
test('Невидимый игрок не открывает вариант, физически недоступная цель исключается', () => {
  const e = scenario('press')
  const p = owner(e)
  const v = perceive(e, p)
  v.contacts = []
  expect(generate(e, p, v, { mode: 'auto' }).some(o => o.target)).toBe(false)
  expect(() => simulate(e, { mode: 'manual', tag: 'shot' })).toThrow()
  expect(() => simulate(e, { mode: 'manual', tag: 'carry', point: { x: -1, y: 0 } })).toThrow()
})
test('AND, OR, NOT и защита интерпретатора', () => {
  const tree: Condition = {
    op: 'AND',
    children: [
      { op: 'OR', children: [{ key: 'MATCH_MINUTE', op: 'IN', value: [15, 20] }] },
      { op: 'NOT', children: [{ key: 'MATCH_MINUTE', op: 'GT', value: 60 }] },
    ],
  }
  expect(validCondition(tree)).toBe(true)
  expect(evaluateCondition(tree, () => 15)).toBe(true)
  expect(evaluateCondition(tree, () => 90)).toBe(false)
  expect(validCondition({ op: 'NOT', children: [] })).toBe(false)
  expect(validCondition({ op: 'eval' })).toBe(false)
})
test('Диагональ на вингера выигрывает конфликт при известных позициях', () => {
  const e = scenario('conflict')
  const p = owner(e)
  const view = perceive(e, p)
  view.contacts = e.players
    .slice(1)
    .map((q): Observation => ({ ...q, source: 'central', time: 0, certainty: 1 }))
  view.stress = pressure(e, p, view.contacts)
  const list = generate(e, p, view, { mode: 'auto' }).filter(c => !c.reason)
  const winner = instructions(e, p, view, list).winner
  expect(winner?.rule.id).toBe(DEMO.id)
  expect(list.find(c => winner?.ids.includes(c.id))?.target).toBe(3)
  e.rules = [{ ...rule('strict', 'shot'), strength: 'STRICT' }]
  expect(instructions(e, p, view, list).winner).toBeUndefined()
})
test('Склонность и совет меняют вероятность без изменения техники', () => {
  const e = scenario('wing')
  const p = owner(e)
  const v = perceive(e, p)
  /** Изолирует оценку одного и того же маршрута при смене личных параметров. */
  const option = (coach = false) =>
    decide(e, p, v, { mode: coach ? 'coach' : 'auto', tag: 'dribble' }).options.find(
      c => c.action === 'dribble',
    )!
  p.profile.tendencies.dribbleFrequency = 1
  const low = option()
  p.profile.tendencies.dribbleFrequency = 100
  expect(option().probability).toBeGreaterThan(low.probability)
  expect(option().quality).toBe(low.quality)
  expect(option(true).probability).toBeGreaterThan(option().probability)
  p.profile.personality.tacticalDiscipline = 1
  const before = option(true)
  p.profile.personality.tacticalDiscipline = 100
  expect(option(true).utility).toBeGreaterThan(before.utility)
})
test('Первое касание и ручной дриблинг используют состояние и технику', () => {
  const e = scenario('wing')
  const p = owner(e)
  firstTouch(e, p)
  expect(p.touches).toBe(1)
  const start = scenario('wing')
  start.players[3].speed = 0
  const r = simulate(start, { mode: 'manual', tag: 'dribble' })
  expect(r.decision.chosen.action).toBe('dribble')
  expect(r.state.events.some(ev => ev.type === 'DRIBBLE_STARTED')).toBe(true)
})
/** Создаёт прямую короткую передачу с физическим препятствием или без него. */
const corridor = (block: boolean) => {
  const e = scenario('press')
  e.players = [e.players[0], e.players[1], e.players[4]]
  Object.assign(e.players[1], { x: 50.8, y: 29 })
  Object.assign(e.players[2], { x: block ? 50 : 10, y: 29, speed: 0 })
  return e
}
test('Дальний защитник не перехватывает, близкий вступает в борьбу', () => {
  const control = { mode: 'manual', tag: 'pass', target: 2 } as const
  const open = simulate(corridor(false), control)
  expect(open.state.events.some(ev => ev.type === 'PASS_COMPLETED')).toBe(true)
  const closed = simulate(corridor(true), control)
  expect(
    closed.state.events.some(
      ev => ev.type === 'PASS_INTERCEPTED' || ev.type === 'TACKLE_ATTEMPTED',
    ),
  ).toBe(true)
})
test('Вратарь на линии удара, гол без вратаря и контроль направления', () => {
  const e = scenario('finish')
  const control = { mode: 'manual', tag: 'shot', point: { x: 105, y: 33 } } as const
  Object.assign(e.players[2], { x: 98, y: 33, speed: 0 })
  e.ball.speed = 0
  Object.assign(owner(e).profile.abilities, { finishing: 100, composure: 100, curve: 100 })
  expect(simulate(e, control).state.events.some(ev => ev.type === 'GOALKEEPER_SAVE')).toBe(true)
  e.players.pop()
  expect(simulate(e, control).execution.result).toBe('goal')
})
test('Сохранение отклоняет повреждённые ссылки, версии и координаты', () => {
  const e = scenario('conflict')
  expect(validScenario({ ...e, version: 'old' })).toBe(false)
  expect(validScenario({ ...e, ball: { ...e.ball, owner: 100 } })).toBe(false)
  e.players[0].x = NaN
  expect(validScenario(e)).toBe(false)
})

test('На парных seed сканирование расширяет круг наблюдений до приёма', () => {
  const e = scenario('press')
  let high = 0
  let low = 0
  for (let seed = 512; seed < 562; seed++) {
    e.seed = seed
    const strong = structuredClone(owner(e))
    const weak = structuredClone(owner(e))
    strong.profile.abilities.scanning = 100
    weak.profile.abilities.scanning = 1
    high += perceive(e, strong, 0.8).contacts.length
    low += perceive(e, weak, 0.8).contacts.length
  }
  expect(high).toBeGreaterThan(low)
})

test('Точность длинного паса меняет разброс при одинаковом намерении', () => {
  const e = scenario('switchPlay')
  e.players = [owner(e), e.players[2]]
  e.before = 0
  e.ball.speed = 0
  const p = owner(e)
  p.gaze = bearing(p, e.players[1])
  p.body = p.gaze
  p.lastScan = -5
  p.profile.abilities.scanning = 100
  let better = 0
  let worse = 0
  let observed = 0
  for (let seed = 512; seed < 562; seed++) {
    e.seed = seed
    const preview = structuredClone(e)
    preview.cycle++
    if (!perceive(preview, owner(preview)).contacts.length) continue
    const control = { mode: 'manual', tag: 'pass', target: 3 } as const
    p.profile.abilities.longPassing = 99
    better += Math.abs(simulate(e, control).execution.error)
    p.profile.abilities.longPassing = 10
    worse += Math.abs(simulate(e, control).execution.error)
    observed++
  }
  expect(observed).toBeGreaterThan(0)
  expect(better).toBeLessThan(worse)
})

test('Скрытый соперник не меняет выбор, но присутствует в диагностике фактов', () => {
  const e = scenario('press')
  e.before = 0
  const p = owner(e)
  p.lastScan = 0
  p.gaze = 0
  const q = e.players[4]
  Object.assign(q, { x: p.x - 3, y: p.y, speed: 0 })
  const close = simulate(e)
  q.x = 1
  const far = simulate(e)
  expect(close.view.contacts.some(o => o.id === q.id)).toBe(false)
  expect(close.decision).toEqual(far.decision)
  expect(close.physical.count).toBeGreaterThan(far.physical.count)
})

test('Качество решения не подменяет исполнение ручного обыгрыша', () => {
  const e = scenario('wing')
  e.before = 0
  const p = owner(e)
  const control = { mode: 'manual', tag: 'dribble' } as const
  p.profile.tendencies.dribbleFrequency = 1
  const rare = simulate(e, control)
  p.profile.tendencies.dribbleFrequency = 100
  const often = simulate(e, control)
  expect(often.decision.chosen.utility).toBeGreaterThan(rare.decision.chosen.utility)
  expect(often.execution).toEqual(rare.execution)
})

test('Приём и передача в касание имеют разную подготовку', () => {
  const e = corridor(false)
  e.before = 0
  const p = owner(e)
  const options = generate(e, p, perceive(e, p), { mode: 'auto' }).filter(
    c => c.target === 2 && !c.reason,
  )
  const quick = options.find(c => c.tags.includes('oneTouch'))
  const normal = options.find(c => !c.tags.includes('oneTouch'))
  expect(quick).toBeDefined()
  expect(normal).toBeDefined()
  expect(quick!.prep).toBeLessThan(normal!.prep)
})
for (const id of SCENARIOS) {
  test('Снимок, вероятности, диагностика и повтор ' + id, () => {
    const e = scenario(id, 91)
    const json = JSON.stringify(e)
    const r = simulate(e)
    expect(simulate(parseScenario(json)).frames).toEqual(r.frames)
    expect(simulate(e, { mode: 'auto' }, false).state).toEqual(r.state)
    expect(r.decision.options.reduce((sum, c) => sum + c.probability, 0)).toBeCloseTo(1, 10)
    for (const fps of [15, 30, 120]) {
      for (let time = 0; time < r.state.time; time += 1 / fps) replay(r, time)
      expect(replay(r, r.state.time)).toEqual(r.frames.at(-1)!)
    }
    expect(JSON.stringify(e)).toBe(json)
  })
}
test('Серия ограничена, пакет повторяем и имя не участвует в выборе', () => {
  const e = scenario('press')
  const changed: Episode = { ...e, id: 'different' }
  owner(changed).snapshot = 'ps-anonymous'
  const other = structuredClone(changed)
  owner(other).snapshot = 'ps-renamed'
  owner(other).profile.referenceRating = 100
  expect(simulate(other).decision).toEqual(simulate(changed).decision)
  expect(sequence(e, 100).length).toBeLessThanOrEqual(CONFIG.maxActions)
  expect(batch(e, 10)).toEqual(batch(e, 10))
})
test('Два среза одной личности сохраняют координаты и исторические данные', async () => {
  const db = await loadFootballDatabase()
  const snapshots = db.data.playerSnapshots.filter(s => s.playerId === 'player-cristiano-ronaldo')
  expect(snapshots.length).toBeGreaterThan(1)
  const e = scenario('press')
  const initial = xy(owner(e))
  for (const s of snapshots.slice(0, 2)) {
    const original = JSON.stringify(s)
    substitute(owner(e), s)
    simulate(e)
    expect(owner(e).snapshot).toBe(s.id)
    expect(xy(owner(e))).toEqual(initial)
    expect(JSON.stringify(s)).toBe(original)
  }
})
