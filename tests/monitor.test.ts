import { expect, test } from 'bun:test'
import { DirectionalLight } from 'three'

import { frameStats, FrameWindow } from '@/game/diagnostics/FrameStats'
import { GpuTimer } from '@/game/diagnostics/GpuTimer'
import { Monitor } from '@/game/diagnostics/Monitor'

import type { WebGLRenderer } from 'three'

test('1% Low берёт среднее время худшего процента, пороги строгие', () => {
  const samples = new Float64Array(200).fill(10)
  samples.set([100, 50, 33.33, 16.67])
  const stats = frameStats(samples)!
  expect(samples[0]).toBe(100)
  expect(stats.lowFps).toBeCloseTo(1000 / 75)
  expect(stats.fps).toBeCloseTo(200_000 / 2160)
  expect(stats.minFps).toBe(10)
  expect(stats.maxFps).toBe(100)
  expect(stats.p95Ms).toBe(10)
  expect(stats.p99Ms).toBe(33.33)
  expect(stats.over16).toBe(3)
  expect(stats.over33).toBe(2)
  expect(stats.over50).toBe(1)
  expect(stats.longFrames).toBe(3)
  expect(frameStats(new Float64Array())).toBeNull()
})

test('Монитор ограничен 600 кадрами и не переносит интервалы через сброс', () => {
  const window = new FrameWindow()
  window.record(0)
  window.record(1000)
  expect(window.snapshot().stats?.lowFps).toBe(1)
  for (let i = 1; i <= 600; i++) window.record(1000 + 10 * i)
  const sample = window.snapshot()
  expect(sample.recorded).toBe(601)
  expect(sample.stats?.frames).toBe(600)
  expect(sample.stats?.lowFps).toBe(100)
  expect(sample.currentFps).toBe(100)
  expect(sample.currentMs).toBe(10)
  window.reset()
  window.record(100_000)
  expect(window.snapshot().stats).toBeNull()
})

/** Подменяет рендерер в тесте. */
const fakeRenderer = (context = {}) => {
  return {
    info: {
      render: { calls: 10, triangles: 500, lines: 0, points: 2 },
      memory: { geometries: 7, textures: 3 },
      programs: null,
    },
    getContext: () => context,
  } as unknown as WebGLRenderer
}

test('Benchmark исключает прогрев и учитывает последний кадр, CPU и реальные счётчики', () => {
  const renderer = fakeRenderer()
  const monitor = new Monitor(renderer, new DirectionalLight())
  monitor.beginRender()
  monitor.endRender(10, 4, 3, 1, 150)
  monitor.startMeasurement(500)
  monitor.beginRender()
  monitor.endRender(500, 4, 3, 1, 5)
  renderer.info.render.calls = 12
  renderer.info.render.triangles = 700
  monitor.beginRender()
  monitor.endRender(510, 2, 1, 1, 1)
  expect(monitor.finishMeasurement(540)).toMatchObject({
    frames: 2,
    frameMs: 20,
    minFps: 1000 / 30,
    fps: 50,
    cpuMs: 6,
    updateMs: 3,
    playersMs: 2,
    logicMs: 1,
    renderMs: 3,
    calls: 11,
    triangles: 600,
    geometries: 7,
    textures: 3,
    programs: null,
    gpuSamples: 0,
    gpuMs: null,
  })
  expect(monitor.finishMeasurement(600)).toBeNull()
})

test('Длинная серия отделена от кольцевого буфера и не переживает отмену', () => {
  const monitor = new Monitor(fakeRenderer(), new DirectionalLight())
  monitor.startMeasurement(500)
  monitor.endRender(500, 0, 0, 0, 0)
  for (let i = 0; i < 1000; i++) monitor.endRender(600 + i * 10, 0, 0, 0, 0)
  const sample = monitor.finishMeasurement(10600)!
  expect(sample.frames).toBe(1001)
  expect(sample.maxMs).toBe(100)
  monitor.startMeasurement(20000)
  monitor.endRender(20000, 0, 0, 0, 0)
  monitor.reset()
  expect(monitor.finishMeasurement(21000)).toBeNull()
})

/** Имитирует графический контекст. */
const fakeGL = () => {
  const state = { available: false, disjoint: false, started: 0, deleted: 0, reads: 0 }
  const gl = {
    QUERY_RESULT_AVAILABLE: 1,
    QUERY_RESULT: 2,
    getExtension: () => ({ TIME_ELAPSED_EXT: 3, GPU_DISJOINT_EXT: 4 }),
    createQuery: () => ({}),
    deleteQuery: () => state.deleted++,
    beginQuery: () => state.started++,
    endQuery: () => {},
    getParameter: () => state.disjoint,
    getQueryParameter: (_query: WebGLQuery, param: number) => {
      if (param === 1) return state.available
      state.reads++
      return 2_500_000
    },
  } as unknown as WebGL2RenderingContext
  return { gl, state }
}

test('GPU timer не читает неготовые результаты, ограничивает очередь и отбрасывает disjoint', () => {
  const { gl, state } = fakeGL()
  const timer = GpuTimer.create(gl)!
  for (let i = 0; i < 20; i++) {
    timer.begin()
    timer.end()
  }
  expect(state.started).toBe(4)
  expect(state.reads).toBe(0)
  expect(timer.latest).toBeNull()
  state.available = true
  timer.begin()
  timer.end()
  expect(timer.latest).toBe(2.5)
  expect(timer.samples).toBe(4)
  state.disjoint = true
  timer.begin()
  timer.end()
  expect(state.reads).toBe(4)
  expect(timer.latest).toBeNull()
  expect(timer.samples).toBe(0)
  timer.reset()
  expect(state.deleted).toBe(8)
})

test('Поздние ответы GPU из прогрева и предыдущего сценария не искажают новый замер', () => {
  const { gl, state } = fakeGL()
  const monitor = new Monitor(fakeRenderer(gl), new DirectionalLight())
  /** Обрабатывает очередной кадр. */
  const frame = (now: number) => {
    monitor.beginRender()
    monitor.endRender(now, 0, 0, 0, 10)
  }
  frame(0)
  monitor.startMeasurement(50)
  state.available = true
  frame(50)
  frame(70)
  expect(monitor.finishMeasurement(90)).toMatchObject({ gpuMs: 2.5, gpuSamples: 1 })
  monitor.startMeasurement(100)
  frame(100)
  expect(monitor.finishMeasurement(110)).toMatchObject({ gpuMs: null, gpuSamples: 0 })
  monitor.dispose()
})
