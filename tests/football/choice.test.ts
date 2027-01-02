import { expect, test } from 'bun:test'

import { ABILITY_IDS } from '@/football/domain/attributes'
import { generate } from '@/football/simulation/actions'
import { decide, rankIntentions } from '@/football/simulation/decision'
import { validRule } from '@/football/simulation/format'
import { distance, inside, xy } from '@/football/simulation/geometry'
import { instructions } from '@/football/simulation/instructions'
import { adaptation, remember } from '@/football/simulation/memory'
import { CONFIG, owner } from '@/football/simulation/model'
import { perceive } from '@/football/simulation/perception'
import { pressure, timeToContact } from '@/football/simulation/pressure'
import { DEMO, rule, scenario } from '@/football/simulation/scenarios'
import { evaluateTechnique, PROFILE_WEIGHTS, TECHNIQUES } from '@/football/simulation/technique'

import type { Episode, Observation } from '@/football/simulation/model'

/** Подменяет только вход восприятия точными наблюдениями, оставляя скрытыми профили соперников. */
const visible = (e: Episode) => {
  const p = owner(e)
  const base = perceive(e, p)
  const contacts = e.players
    .filter(q => q !== p)
    .map((q): Observation => ({
      ...xy(q),
      id: q.id,
      team: q.team,
      position: q.position,
      body: q.body,
      heading: q.heading,
      speed: q.speed,
      time: e.time,
      certainty: 1,
      source: 'central',
    }))
  return { ...base, contacts, stress: pressure(e, p, contacts) }
}

test('Профили содержат только способности и дают 100 процентов до и после обработки', () => {
  for (const weights of Object.values(PROFILE_WEIGHTS)) {
    expect(Object.values(weights).reduce((sum, w) => sum + w, 0)).toBe(100)
    for (const id of Object.keys(weights)) expect(ABILITY_IDS.some(key => key === id)).toBe(true)
  }
  const e = scenario('press')
  const p = owner(e)
  const options = generate(e, p, visible(e), { mode: 'auto' })
  for (const c of options) {
    expect(c.weights.reduce((s, w) => s + w.weight, 0)).toBeCloseTo(1, 10)
    expect(c.weights.reduce((s, w) => s + w.contribution, 0)).toBeCloseTo(100 * c.quality, 10)
    expect(Object.values(c.adjustments).reduce((s, w) => s + w, 0)).toBeCloseTo(c.difficulty, 10)
  }
})

test('Разбор передачи в касание сохраняет ведущий вес и не превращает видение в точность', () => {
  const p = owner(scenario('press'))
  Object.assign(p.profile.abilities, {
    longPassing: 30,
    curve: 92,
    firstTouch: 96,
    balance: 90,
    composure: 97,
    vision: 97,
  })
  const long = evaluateTechnique(p, 'pass', ['long', 'oneTouch'])
  expect(long.quality).toBeCloseTo((30 * 55 + 92 * 10 + 96 * 15 + 90 * 10 + 97 * 10) / 10000, 10)
  p.profile.abilities.vision = 1
  expect(evaluateTechnique(p, 'pass', ['long', 'oneTouch'])).toEqual(long)
  p.profile.abilities.longPassing = 31
  expect(evaluateTechnique(p, 'pass', ['long', 'oneTouch']).quality - long.quality).toBeCloseTo(
    0.0055,
    10,
  )
  expect(evaluateTechnique(p, 'pass', ['long']).weights[0].weight).toBeCloseTo(0.7)
  expect(evaluateTechnique(p, 'pass', ['short', 'oneTouch']).weights[0].weight).toBeCloseTo(0.6)
  expect(evaluateTechnique(p, 'pass', ['cross', 'long', 'oneTouch']).weights[0].weight).toBeCloseTo(
    0.5,
  )
  expect(evaluateTechnique(p, 'pass', ['long', 'through']).keys).toContain('longPassing')
  expect(evaluateTechnique(p, 'pass', ['long'], 'drivenLongPass').keys).not.toContain('curve')
})

test('Уместные особые способы дополняют обычные, слабая нога и разворот влияют на стоимость', () => {
  const e = scenario('press')
  const p = owner(e)
  Object.assign(e.players[1], { x: p.x - 5, y: p.y })
  Object.assign(e.players[2], { x: p.x + 1, y: p.y - 11 })
  Object.assign(e.players[3], { x: p.x + 30, y: p.y, speed: 3 })
  Object.assign(e.players[4], { x: p.x + 2, y: p.y, speed: 0 })
  p.profile.specialSkills = Object.fromEntries(Object.keys(TECHNIQUES).map(id => [id, 90]))
  const view = visible(e)
  const options = generate(e, p, view, { mode: 'auto' })
  for (const id of Object.keys(TECHNIQUES)) {
    const extra = options.find(c => c.technique === id && !c.reason)
    expect(extra).toBeDefined()
    expect(
      options.some(
        c =>
          !c.technique &&
          c.action === extra?.action &&
          c.target === extra.target &&
          distance(c.point, extra.point) < 0.001,
      ),
    ).toBe(true)
    expect(extra!.adjustments.technique).toBeGreaterThan(0)
  }
  const outside = options.find(c => c.technique === 'outsideFootPass')!
  const ordinary = options.find(c => !c.technique && c.target === outside.target)!
  expect(ordinary.adjustments.foot).toBeGreaterThan(outside.adjustments.foot)
  expect(ordinary.adjustments.body).toBeGreaterThan(outside.adjustments.body)
  p.profile.specialSkills = {}
  const normal = generate(e, p, view, { mode: 'auto' })
  expect(normal).toEqual(options.filter(c => !c.technique))
})

test('Два уровня вероятности исключают перевес копий и реагируют на независимый маршрут', () => {
  const pass = {
    id: 'first',
    action: 'pass',
    target: 2,
    point: { x: 20, y: 40 },
    utility: 25,
  } as const
  const run = { id: 'run', action: 'carry', point: { x: 10, y: 32 }, utility: 25 } as const
  const baseline = rankIntentions([pass, run], 5)
  const copies = Array.from({ length: 50 }, (_, i) => ({
    ...pass,
    id: String(i),
    point: { x: 20 + i / 100, y: 40 },
  }))
  const duplicated = rankIntentions([pass, run, ...copies, pass], 5)
  const extra = { ...pass, id: 'second', target: 3, point: { x: 30, y: 44 } }
  expect(duplicated[0].intentProbability).toBe(baseline[0].intentProbability)
  expect(duplicated[1].probability).toBe(baseline[1].probability)
  expect(duplicated.reduce((s, c) => s + c.probability, 0)).toBeCloseTo(1, 10)
  const many = rankIntentions([pass, run, extra], 5)
  expect(many[0].intentProbability).toBeGreaterThan(baseline[0].intentProbability)
  const strong = rankIntentions([pass, run, { ...extra, utility: 45 }], 5)
  expect(strong[0].intentProbability).toBeGreaterThan(many[0].intentProbability)
  for (const c of strong)
    expect(c.probability).toBeCloseTo(c.intentProbability * c.variantProbability, 10)
  expect(strong[2].probability).toBeGreaterThan(strong[0].probability)
})

test('ELSE применяется в активном контексте, FALLBACK требует истинного условия без подходящей заявки', () => {
  const e = scenario('press')
  const p = owner(e)
  const view = visible(e)
  const options = generate(e, p, view, { mode: 'auto' })
  e.rules = [structuredClone(DEMO)]
  expect(instructions(e, p, view, options).winner?.branch).toBe('prefer')
  view.contacts = view.contacts.filter(q => q.position !== 'RW')
  const otherwise = instructions(e, p, view, options).winner
  expect(otherwise?.branch).toBe('otherwise')
  expect(options.find(c => otherwise?.ids.includes(c.id))?.target).toBe(2)
  view.stress.count = 0
  expect(instructions(e, p, view, options).winner).toBeUndefined()
  const active = {
    ...rule('absent', 'shot'),
    trigger: 'receive',
    fallback: 'shield',
    otherwise: 'hold',
  } as const
  e.rules = [active]
  expect(instructions(e, p, view, options).winner?.branch).toBe('fallback')
  p.touches = 1
  expect(instructions(e, p, view, options).winner).toBeUndefined()
  expect(instructions(e, p, view, options, ['absent']).winner?.tag).toBe('shield')
  e.rules = [{ ...rule('legacy', 'shot'), alternative: 'hold' }]
  expect(instructions(e, p, view, options).winner?.tag).toBe('hold')
  expect(validRule({ ...active, context: { op: 'exec' } })).toBe(false)
  expect(validRule({ ...active, otherwise: 'invalid' })).toBe(false)
  expect(validRule({ ...active, fallback: 'invalid' })).toBe(false)
})

test('Строгость рекомендации монотонно повышает вероятность намерения при неизменной технике', () => {
  const e = scenario('wing')
  const p = owner(e)
  const v = visible(e)
  const rows = (['RECOMMENDATION', 'PRIORITY', 'STRICT'] as const).map(strength =>
    decide(e, p, v, { mode: 'coach', tag: 'pass', strength }).options.find(
      c => c.action === 'pass',
    )!,
  )
  expect(rows[0].intentProbability).toBeLessThan(rows[1].intentProbability)
  expect(rows[1].intentProbability).toBeLessThan(rows[2].intentProbability)
  expect(rows[0].quality).toBe(rows[2].quality)
})

test('Ручная точка и явный способ сохраняются при целевом пасе, невозможный выбор имеет причину', () => {
  const e = scenario('press')
  const p = owner(e)
  const v = visible(e)
  const point = xy(e.players[1])
  const control = { mode: 'manual', target: 2, tag: 'oneTouch', point, standard: true } as const
  const quick = decide(e, p, v, control).chosen
  expect(quick.point).toEqual(point)
  expect(quick.tags).toContain('oneTouch')
  expect(quick.technique).toBeUndefined()
  expect(decide(e, p, v, { ...control, tag: 'pass' }).chosen.tags).not.toContain('oneTouch')
  expect(() => decide(e, p, v, { ...control, target: 99 })).toThrow('unreachable')
  expect(() => decide(e, p, v, { mode: 'manual', tag: 'shot' })).toThrow('range')
  expect(() => decide(e, p, v, { mode: 'manual' })).toThrow('unavailable')
})

test('Обыгрыш выбирает обе стороны опекуна, дриблинг и уход требуют давления', () => {
  const e = scenario('wing')
  const p = owner(e)
  Object.assign(e.players[3], { x: p.x + 3, y: p.y, speed: 0 })
  const view = visible(e)
  const options = generate(e, p, view, { mode: 'auto' }).filter(c => !c.reason && !c.technique)
  const beats = options.filter(c => c.action === 'beat')
  expect(beats).toHaveLength(2)
  expect(beats[0].angle * beats[1].angle).toBeLessThan(0)
  expect(options.filter(c => c.action === 'dribble').length).toBeGreaterThan(1)
  expect(options.every(c => inside(c.point, e.field))).toBe(true)
  e.players = e.players.filter(q => q.team === p.team)
  const open = generate(e, p, visible(e), { mode: 'auto' })
  expect(open.find(c => c.action === 'beat')?.reason).toBe('noRival')
  expect(open.find(c => c.action === 'dribble')?.reason).toBe('noPressure')
  expect(open.find(c => c.action === 'escape')?.reason).toBe('noPressure')
  expect(open.find(c => c.action === 'carry')?.reason).toBeUndefined()
})

test('Физическое сближение учитывает реакцию, усталость и поворот, оценка не читает профиль', () => {
  const e = scenario('wing')
  const p = owner(e)
  const q = e.players[3]
  Object.assign(q, { x: p.x + 5, y: p.y, speed: 0, heading: 180 })
  const v = visible(e)
  const actual = timeToContact(e, q, p)
  q.heading = 0
  expect(timeToContact(e, q, p)).toBeGreaterThan(actual)
  q.heading = 180
  Object.assign(q.state, { energy: 1, accumulatedFatigue: 99, physicalCondition: 10 })
  expect(timeToContact(e, q, p)).toBeGreaterThan(actual)
  expect(pressure(e, p, v.contacts)).toEqual(v.stress)
  Object.assign(q, { x: p.x + CONFIG.reach + 0.2, speed: 4 })
  expect(timeToContact(e, q, p)).toBeCloseTo(0.05, 10)
})

test('Стрессоустойчивость смягчает ошибку, решительность меняет мотивацию и повторную попытку', () => {
  const p = owner(scenario('wing'))
  Object.assign(p.profile.personality, {
    determination: 100,
    stressResistance: 100,
    professionalism: 100,
    selfControl: 100,
  })
  const calm = structuredClone(p)
  const tense = structuredClone(p)
  Object.assign(tense.profile.personality, {
    stressResistance: 1,
    selfControl: 1,
    determination: 1,
  })
  remember(calm, 0, 4, 'beat', false)
  remember(tense, 0, 4, 'beat', false)
  expect(calm.state.confidence).toBeLessThan(p.state.confidence)
  expect(calm.state.confidence).toBeGreaterThan(tense.state.confidence)
  expect(calm.state.motivation).toBeGreaterThan(tense.state.motivation)
  expect(calm.state.frustration).toBeLessThan(tense.state.frustration)
  expect(adaptation(calm, 0, 4, 'beat')).toBeGreaterThan(adaptation(tense, 0, 4, 'beat'))
  expect(adaptation(tense, 0, 3, 'beat')).toBe(0)
  expect(Math.abs(adaptation(tense, 10, 4, 'beat'))).toBeLessThan(
    Math.abs(adaptation(tense, 0, 4, 'beat')),
  )
  expect(adaptation(tense, 36, 4, 'beat')).toBe(0)
})

test('Потеря у своих ворот, простой и рискованный пасы дают разные изменения уверенности', () => {
  const p = owner(scenario('wing'))
  const confidence = [{ danger: true }, { risk: 0 }, { risk: 1 }].map(context => {
    const copy = structuredClone(p)
    remember(copy, 0, 4, 'pass', false, context)
    return copy.state.confidence
  })
  expect(confidence[0]).toBeLessThan(confidence[1])
  expect(confidence[1]).toBeLessThan(confidence[2])
  const before = p.state.confidence
  remember(p, 1, 4, 'pass', true, { keyPass: true })
  expect(p.state.confidence).toBeGreaterThan(before)
})
