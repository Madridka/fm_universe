import { expect, test } from 'bun:test'
import { DirectionalLight } from 'three'

import { Benchmark, difference, groups, testSequence } from '@/game/diagnostics/Benchmark'
import { MemoryTest, sustainedGrowth } from '@/game/diagnostics/MemoryTest'
import { Monitor } from '@/game/diagnostics/Monitor'
import { csv, reading, textReport } from '@/game/diagnostics/Report'
import { defaultOptions } from '@/game/diagnostics/SceneDiagnostics'

import type { Plan, Result } from '@/game/diagnostics/Benchmark'
import type { MemorySample } from '@/game/diagnostics/MemoryTest'
import type { WebGLRenderer } from 'three'

test('Каждая группа запускается со своим эталоном без дубликатов и накопления исключений', () => {
  expect(testSequence([])).toEqual([])
  const all = testSequence([...groups])
  expect(all.map(s => s.id)).toEqual(Array.from({ length: 23 }, (_, i) => i + 1))
  expect(testSequence(['Baseline']).map(s => s.players)).toEqual([0, 1, 11, 22, 25])
  const isolation = testSequence(['Isolation', 'Stress'])
  expect(isolation.map(s => s.id)).toEqual([4, 6, 7, 8, 9, 10, 11, 12, 13, 23])
  expect(isolation.every(s => s.reference === 4 && s.camera === 'Broadcast')).toBe(true)
  expect(isolation[1].changes).toEqual({ audience: false })
  expect(isolation[2].changes).toEqual({ shadows: false })
  expect(all[3].reference).toBe(1)
  expect(testSequence(['Resolution']).map(s => s.changes.scale)).toEqual([1, 0.75, 0.5, 0.25])
  for (const group of groups) {
    const sequence = testSequence([group])
    for (const [i, scenario] of sequence.entries()) {
      expect(sequence.slice(0, i + 1).some(s => s.id === scenario.reference)).toBe(true)
    }
  }
})

// Синтетические метки времени и счётчики. Границы выборки проводит тот же
// Monitor, который используется в Game, без ожидания реальных таймеров.
/** Подготавливает искусственную серию измерений. */
const syntheticRun = (mode: Plan['mode']) => {
  const plan: Plan = { mode, groups: ['Stress'], seed: 777, scale: 0.75, pixelRatioLimit: 1.5 }
  const prepared: number[] = []
  const renderer = {
    info: {
      render: { calls: 2, triangles: 10 },
      memory: { geometries: 3, textures: 4 },
    },
  } as unknown as WebGLRenderer
  const monitor = new Monitor(renderer, new DirectionalLight())
  const run = new Benchmark(
    plan,
    monitor,
    s => prepared.push(s.id),
    (s, sample): Result => ({
      ...s,
      ...sample,
      ...difference(run.results, s, sample.frameMs),
      scale: plan.scale,
      options: { ...defaultOptions, scale: plan.scale, pixelRatioLimit: plan.pixelRatioLimit },
      resolution: '600 × 450',
      environment: { gpuRenderer: 'Test, "synthetic"', gpuVendor: null } as Result['environment'],
      singleMs: null,
      groupMs: null,
    }),
  )
  /** Обрабатывает очередной кадр. */
  const frame = (now: number) => {
    const done = run.tick(now)
    monitor.endRender(now, 2, 1, 1, 3)
    return done
  }
  return { run, prepared, frame }
}

for (const [mode, warmup, measure] of [
  ['Quick', 3000, 10000],
  ['Full', 5000, 30000],
] as const) {
  test(mode + ' исключает подготовку, прогрев и прерванные кадры при скрытии вкладки', () => {
    const { run, prepared, frame } = syntheticRun(mode)
    /** Начинает выбранный сценарий. */
    const start = (time: number) => {
      frame(time)
      frame(time + 15000)
      frame(time + 16000)
      const start = time + 16000 + warmup
      frame(start - 1)
      expect(run.progress.phase).toBe('Прогрев')
      frame(start)
      expect(run.progress.phase).toBe('Измерение')
      return start
    }
    const first = start(0)
    for (let dt = 20; dt < measure; dt += 20) frame(first + dt)
    expect(run.results).toHaveLength(0)
    expect(frame(first + measure)).toBe(false)
    expect(run.results[0]).toMatchObject({ id: 4, frames: measure / 20, frameMs: 20, deltaMs: 0 })
    const second = start(first + measure + 10)
    frame(second + 2000)
    run.visibility(true)
    frame(second + 60000)
    expect(run.progress).toMatchObject({ phase: 'Пауза', index: 1, fraction: 0 })
    expect(run.results).toHaveLength(1)
    run.visibility(false)
    const retry = start(second + 61000)
    for (let dt = 25; dt < measure; dt += 25) frame(retry + dt)
    expect(frame(retry + measure)).toBe(true)
    expect(prepared).toEqual([4, 23, 23])
    expect(run.results).toHaveLength(2)
    expect(run.results[1]).toMatchObject({
      id: 23,
      frames: measure / 25,
      maxMs: 25,
      deltaMs: 5,
      deltaPct: 25,
    })
    expect(difference(run.results, run.sequence[1], 15)).toEqual({ deltaMs: -5, deltaPct: -25 })
    expect(difference([], run.sequence[1], 15)).toEqual({ deltaMs: null, deltaPct: null })
  })
}

test('Отчёт прерванной серии содержит только готовые строки, единицы, seed и доступные метрики', () => {
  const { run, frame } = syntheticRun('Quick')
  for (const time of [0, 10, 20, 3020, 13020, 13030]) frame(time)
  const report = { date: 'test', complete: false, plan: run.plan, results: run.results }
  const row = report.results[0]
  expect(reading(row, 'gpuMs')).toBe('N/A')
  expect(reading(row, 'scale')).toBe('75')
  expect(reading({ ...row, heapUsed: 1572864 }, 'heapUsed')).toBe('1.5')
  const file = csv(report).split('\r\n')
  expect(file).toHaveLength(2)
  expect(file[1]).toContain('"Test, ""synthetic"""')
  expect(file[1]).toContain('"N/A"')
  expect(file[1]).toContain('"777"')
  const text = textReport(report)
  expect(text).toContain('прервано')
  expect(text).toContain('seed 777')
  expect(text).toContain('600 × 450')
  expect(text).not.toContain('undefined')
  expect(text).not.toContain('NaN')
})

const empty: MemorySample = { geometries: 1, textures: 1, materials: 1, programs: null, heap: null }

for (const mode of ['lifecycle', 'changes'] as const) {
  test('Тест памяти ' + mode + ' выдерживает паузу и делает 10 замеров после исходного', () => {
    const generated: number[] = []
    const changed: number[] = []
    const recorded: number[] = []
    let frame = 0
    const run = new MemoryTest(
      mode,
      count => generated.push(count),
      n => changed.push(n),
      () => {
        recorded.push(frame)
        expect(generated.at(-1)).toBe(mode === 'changes' ? 1 : 0)
        return empty
      },
    )
    run.tick()
    run.visibility(true)
    for (let i = 0; i < 10; i++) expect(run.tick()).toBe(false)
    expect(run.samples).toHaveLength(0)
    run.visibility(false)
    for (frame = 1; frame <= 100 && !run.tick(); frame++) {
      expect(run.samples.length).toBeLessThan(11)
    }
    expect(run.samples).toHaveLength(11)
    expect(recorded).toEqual(
      Array.from({ length: 11 }, (_, i) => 4 + i * (mode === 'changes' ? 4 : 8)),
    )
    expect(generated).toEqual(mode === 'changes' ? [1] : [0, ...Array(10).fill([22, 0]).flat()])
    expect(changed).toEqual(mode === 'changes' ? Array.from({ length: 10 }, (_, i) => i + 1) : [])
  })
}

test('Рост памяти после прогрева учитывается отдельно от кеширования и колебаний кучи', () => {
  const samples = Array.from({ length: 11 }, (_, i) => ({
    ...empty,
    heap: i % 4,
    geometries: i,
    materials: Math.min(i, 4),
    textures: i === 9 ? 0 : i,
  }))
  expect(sustainedGrowth(samples.slice(0, 7))).toEqual([])
  expect(sustainedGrowth(samples)).toEqual(['Геометрии'])
})

test('Отсутствующие элементы пропускаются без генерации и замеров', () => {
  const { run } = syntheticRun('Quick')
  /** Обрабатывает неожиданный результат. */
  const unexpected = () => {
    throw new Error('Вызов для отсутствующего элемента')
  }
  const skipped = new Benchmark(
    run.plan,
    new Monitor({} as WebGLRenderer, new DirectionalLight()),
    unexpected,
    unexpected,
    () => false,
  )
  expect(skipped.tick(1)).toBe(false)
  expect(skipped.tick(2)).toBe(true)
  expect(skipped.skipped.map(item => item.id)).toEqual([4, 23])
  expect(skipped.results).toHaveLength(0)
})
