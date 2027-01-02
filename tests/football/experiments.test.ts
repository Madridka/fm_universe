import { expect, test } from 'bun:test'

import { loadFootballDatabase } from '@/football'
import { createCurrentState } from '@/football/domain/attributes'
import {
  batch,
  BATCH_SIZES,
  batchAsync,
  replay,
  sequence,
  simulate,
} from '@/football/simulation/engine'
import {
  experiment,
  EXPERIMENTS,
  openTrial,
  passingLane,
  PREFERRED,
  THINKING,
  variants,
} from '@/football/simulation/experiments'
import { parseScenario, validScenario } from '@/football/simulation/format'
import { xy } from '@/football/simulation/geometry'
import { owner, VERSIONS } from '@/football/simulation/model'
import { DEMO, scenario, substitute } from '@/football/simulation/scenarios'
import { collectTrial } from '@/football/simulation/statistics'

import type { ExperimentInput } from '@/football/simulation/experiments'
import type { Control } from '@/football/simulation/model'

const db = await loadFootballDatabase()
const modric = db.getPlayerSnapshot('player-luka-modric', '2018-05-26')!
const kroos = db.getPlayerSnapshot('player-toni-kroos', '2018-05-26')!
const vini = db.getPlayerSnapshot('player-vinicius-junior', '2026-10-25')!
const standard: ExperimentInput = {
  kind: 'intelligence',
  players: [modric],
  setup: 'press',
  count: 10,
  seed: 512,
}
const modes: Control[] = [
  { mode: 'auto' },
  { mode: 'coach', tag: 'pass', target: 3, strength: 'STRICT' },
  { mode: 'manual', tag: 'pass', target: 2, point: { x: 54, y: 19 }, standard: true },
]
for (const control of modes)
  test(
    'Пакет совпадает с одиночным запуском, включая переход через границу seed · ' + control.mode,
    async () => {
      const e = scenario('press', 0xfffffffb)
      const before = structuredClone(e)
      const s = batch(e, 10, control, {
        inspect: r => {
          expect(r.frames).toHaveLength(0)
          expect(r.actual).toHaveLength(0)
          expect(r.control).toEqual(control)
        },
      })
      expect(s.records[5].seed).toBe(0)
      expect(s.executed + s.unavailable).toBe(s.count)
      expect(s.actions.reduce((total, row) => total + row.chosen, 0)).toBe(s.decided)
      for (const record of s.records) {
        const source = { ...e, seed: record.seed }
        if (record.status === 'unavailable')
          expect(() => simulate(source, control)).toThrow(record.reason)
        else expect(collectTrial(simulate(source, control))).toEqual(record)
      }
      expect(await batchAsync(e, 10, control, undefined, undefined, { details: true })).toEqual(s)
      expect(e).toEqual(before)
    },
  )

test('Условия усталости, история и личная копия разделены при замене', () => {
  const tired = owner(scenario('tired'))
  tired.state.energy = 9
  substitute(tired, modric)
  expect(tired.state.energy).toBe(9)
  const personal = { ...createCurrentState(), confidence: 77 }
  substitute(tired, kroos, 'fresh', 'tired', personal)
  expect(tired.state).toEqual(personal)
  substitute(tired, modric, 'scenario', 'tired')
  expect(tired.state.energy).toBe(32)
  expect(tired.state.accumulatedFatigue).toBe(75)
  const p = owner(scenario('repeat'))
  p.history[0].other = 999
  substitute(p, kroos)
  expect(p.history).toHaveLength(0)
  substitute(p, modric, 'scenario', 'repeat')
  expect(p.history.map(h => h.other)).toEqual([4, 4])
  p.profile.abilities.longPassing = 10
  expect(modric.attributeProfile!.abilities.longPassing).toBe(94)
})

test('Формат прежних сценариев обновляется в памяти, изменения чужих условий сохраняются', () => {
  const e = scenario('conflict')
  const demo = e.rules.find(r => r.id === DEMO.id)!
  const context = demo.context!
  const condition = demo.condition!
  if (!('children' in context && 'children' in condition)) throw new Error('demo')
  demo.condition = { op: 'AND', children: [...context.children, ...condition.children] }
  delete demo.context
  delete demo.otherwise
  delete demo.fallback
  demo.alternative = 'short'
  e.rules[0].alternative = 'hold'
  const legacy = { ...e, version: '5.1.2.1' }
  const converted = parseScenario(JSON.stringify(legacy))
  expect(converted.version).toBe(VERSIONS.scenario)
  expect(converted.rules.at(-1)).toEqual(DEMO)
  expect(converted.rules[0].fallback).toBe('hold')
  expect(converted.rules[0].otherwise).toBeUndefined()
  expect(legacy.rules[0].alternative).toBe('hold')
  expect(validScenario({ ...converted, ball: { ...converted.ball, team: 1 } })).toBe(false)
  expect(validScenario({ ...converted, rules: [{ ...DEMO, otherwise: 'unknown' }] })).toBe(false)
  expect(() => parseScenario(JSON.stringify({ ...legacy, version: 777 }))).toThrow()
})

test('Отдалённый мяч имеет общую причину отказа до предварительного сканирования во всех режимах', () => {
  const e = scenario('press')
  substitute(owner(e), modric)
  e.ball.x += 3
  for (const control of modes) {
    expect(() => simulate(e, control)).toThrow('noBall')
    expect(batch(e, 10, control).reasons).toEqual({ noBall: 10 })
  }
})

test('Постоянные правила и разовые команды разведены, защитник на линии одинаков для всех уровней паса', () => {
  const rules = variants({
    ...standard,
    kind: 'instructions',
    standingRule: true,
    command: 'pass',
    target: 3,
  })
  expect(rules[0].source.rules).toHaveLength(0)
  for (const v of rules.slice(1)) {
    expect(v.control.mode).toBe('auto')
    expect(v.source.rules[0].strength).toBe(v.label)
    expect(v.source.rules[0].target).toBe('RW')
    const r = simulate(v.source, v.control)
    expect(r.initialDecision.rules.winner?.rule.id).toBe('experiment')
  }
  const lanes = variants({ ...standard, kind: 'passing', pass: 'short', defendLane: true })
  for (const v of lanes) {
    expect(v.source.players).toHaveLength(3)
    expect(v.source.players[2]).toEqual(lanes[0].source.players[2])
    expect(validScenario(v.source)).toBe(true)
  }
})

test('На 89-й минуте сохранение владения весит больше при преимуществе и учитывает разницу мячей', () => {
  const rows = variants({ ...standard, kind: 'score' })
  const weights = rows.map(v => {
    const r = simulate(v.source, v.control)
    const pass = r.initialDecision.options.find(c => c.action === 'pass' && c.target === 2)!
    return pass.factors.find(f => f.id === 'retention')!.raw
  })
  expect(weights[0]).toBe(weights[1])
  expect(weights[3]).toBeLessThan(weights[2])
  expect(weights[4]).toBeGreaterThan(weights[3])
  expect(weights[5]).toBeGreaterThan(weights[4])
})

test('Явно недоступное ручное действие не заменяется автоматическим', () => {
  const e = scenario('wing')
  const still = batch(e, 10, { mode: 'manual', tag: 'beat', point: xy(owner(e)) })
  expect(still.executed).toBe(0)
  expect(still.unavailable).toBe(10)
  expect(still.reasons.range).toBe(10)
  expect(still.actions).toHaveLength(0)
  const impossible = batch(e, 10, { mode: 'coach', tag: 'pass', target: 99 })
  expect(impossible.metrics.ignored.n).toBe(0)
  expect(impossible.metrics.impossible.value).toBe(1)
  expect(batch(e, 1).metrics.impossible.n).toBe(0)
})

test('Прерывание до начала действия не приписывает неисполненный пас ни одному участнику', () => {
  const critical = variants({ ...standard, kind: 'pressing' }).at(-1)!
  let blocked = 0
  batch(
    critical.source,
    100,
    { mode: 'auto' },
    {
      inspect: r => {
        if (r.execution.released) return
        const p = r.state.players.find(q => q.id === r.start.id)!
        expect(p.state.confidence).toBeLessThanOrEqual(r.start.state.confidence)
        expect(r.state.players.every(q => q.history.every(h => h.action !== 'pass'))).toBe(true)
        if (r.execution.result === 'blocked') {
          blocked++
          expect(p.history).toHaveLength(0)
        }
      },
    },
  )
  expect(blocked).toBeGreaterThan(0)
})

test('При отборе до выбора не возникают вымышленные длительности, маршруты и рекомендации', () => {
  const critical = variants({ ...standard, kind: 'pressing' }).at(-1)!
  const s = batch(critical.source, 100, { mode: 'coach', tag: 'pass' })
  expect(s.undecided).toBeGreaterThan(0)
  expect(s.decided + s.undecided).toBe(100)
  expect(s.metrics.time.n).toBe(s.decided)
  expect(s.metrics.pass.n).toBe(s.decided)
  expect(s.metrics.selected.n).toBe(s.decided)
  expect(s.actions.reduce((n, a) => n + a.chosen, 0)).toBe(s.decided)
  expect(s.interrupted).toBeGreaterThanOrEqual(s.undecided)
})

test('Техника проверяется при одной цели и одной выборке доступных адресатов', () => {
  for (const d of [15, 30, 45]) {
    const e = scenario('press')
    substitute(owner(e), modric)
    const { attribute, control } = passingLane(e, d === 15 ? 'short' : 'long', d)
    const samples = [30, 50, 70, 94].map(n => {
      owner(e).profile.abilities[attribute] = n
      return batch(e, 50, control)
    })
    for (const [i, s] of samples.entries()) {
      expect(s.executed).toBeGreaterThan(0)
      expect(s.records.map(r => r.status === 'unavailable')).toEqual(
        samples[0].records.map(r => r.status === 'unavailable'),
      )
      if (i) {
        expect(s.metrics.angle.value).toBeLessThan(samples[i - 1].metrics.angle.value)
        expect(s.metrics.power.value).toBeLessThan(samples[i - 1].metrics.power.value)
      }
      for (const row of s.records)
        if (row.status !== 'unavailable') {
          expect(row.profile).toBe(d === 15 ? 'shortPassing' : 'longPassing')
          expect(row.point).toEqual(control.point!)
        }
    }
  }
})

test('Имя, клуб, ID среза и справочный OVR не влияют на выбор, события и исполнение', () => {
  const e = scenario('wing')
  const p = owner(e)
  substitute(p, vini)
  const first = simulate(e)
  const alternate = {
    ...vini,
    id: 'ps-test-copy' as const,
    playerId: 'player-anonymous' as const,
    firstName: 'Example',
    lastName: 'Different',
    clubId: 'club-example',
  }
  substitute(p, alternate)
  p.profile.referenceRating = 1
  const other = simulate(e)
  expect(other.start.id).toBe(first.start.id)
  expect(other.decision).toEqual(first.decision)
  expect(other.execution).toEqual(first.execution)
  expect(other.state.events).toEqual(first.state.events)
  expect(other.frames).toEqual(first.frames)
  const review = other.state.events.find(ev => ev.type === 'ACTION_REEVALUATED')
  if (review) expect(review.action).toBe(other.decision.chosen.action)
})

test('Клавиши повтора читают абсолютное время любого цикла', () => {
  const reports = sequence(scenario('press'), 2)
  expect(reports.length).toBe(2)
  for (const report of reports)
    for (const f of report.frames) expect(replay(report, f.time)).toEqual(f)
})

test('Смена защитника сохраняет одинаковые данные владельца, отдельный тест меняет ровно одно умение', () => {
  const [a, b] = variants({
    ...standard,
    kind: 'dribbling',
    setup: 'wing',
    defender: kroos,
    compareDefender: true,
  })
  expect(owner(a.source)).toEqual(owner(b.source))
  expect(b.source.players[3].snapshot).toBe(kroos.id)
  for (const id of THINKING) {
    const choices = variants({ ...standard, attribute: id })
    const initial = owner(choices[0].source)
    const last = owner(choices.at(-1)!.source)
    expect(last.profile.abilities).toEqual({ ...initial.profile.abilities, [id]: 30 })
  }
})

test('Одиночный запуск, пакет, диагностика и две скорости повтора дают одинаковые записи для каждого seed', async () => {
  const steps: number[] = []
  const report = await experiment(
    { ...standard, kind: 'reproducibility', count: 10 },
    undefined,
    done => steps.push(done),
  )
  expect(report.mismatch).toBeUndefined()
  expect(report.results).toHaveLength(5)
  expect(steps.at(-1)).toBe(50)
  for (const v of report.results)
    expect(v.summary.records).toEqual(report.results[0].summary.records)
})

test('Все готовые опыты сопоставляют одинаковые seed, отмена и контроль записи повтора', async () => {
  expect(BATCH_SIZES).toEqual([1, 10, 50, 100, 500])
  const original = JSON.stringify(modric)
  for (const kind of EXPERIMENTS) {
    const players =
      kind === 'players'
        ? [modric, kroos]
        : kind === 'history'
          ? db.data.playerSnapshots.filter(s => s.playerId === 'player-cristiano-ronaldo')
          : [modric]
    const report = await experiment({
      ...standard,
      kind,
      players,
      setup: PREFERRED[kind],
      count: 1,
    })
    expect(report.mismatch).toBeUndefined()
    expect(report.results.length).toBeGreaterThan(1)
    for (const v of report.results) {
      const record = v.summary.records[0]
      expect(record.seed).toBe(512)
      expect('frames' in record).toBe(false)
      if (record.status === 'unavailable') continue
      const clip = openTrial(v, record)!
      expect(clip.report.frames.length).toBeGreaterThan(0)
      expect(() => openTrial(v, { ...record, stamp: record.stamp + 1 })).toThrow('mismatch')
    }
  }
  expect(JSON.stringify(modric)).toBe(original)
  const controller = new AbortController()
  await expect(
    experiment(standard, controller.signal, done => {
      if (done >= 5) controller.abort()
    }),
  ).rejects.toThrow()
})
