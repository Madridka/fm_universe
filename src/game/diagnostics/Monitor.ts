import { NeutralToneMapping } from 'three'

import { frameStats, FrameWindow } from '@/game/diagnostics/FrameStats'
import { GpuTimer } from '@/game/diagnostics/GpuTimer'

import type { DirectionalLight, WebGLRenderer } from 'three'

/** Собирает показатели памяти JavaScript. */
export const heap = () => {
  const { memory } = performance as Performance & {
    memory?: { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number }
  }
  if (!memory) return null
  const { usedJSHeapSize: used, totalJSHeapSize: total, jsHeapSizeLimit: limit } = memory
  return { used, total, limit }
}

/** Собирает счётчики рендеринга. */
export const counters = (renderer: WebGLRenderer) => {
  const { render, memory, programs } = renderer.info
  return {
    calls: render.calls,
    triangles: render.triangles,
    points: render.points,
    lines: render.lines,
    geometries: memory.geometries,
    textures: memory.textures,
    programs: programs?.length ?? null,
  }
}

/** Рассчитывает размеры модели. */
const dimensions = (width: number, height: number) => {
  return width + ' × ' + height
}

// Идентификация WebGL и контекста выполняется только при первом запросе
// окружения и после восстановления контекста, а не для каждого кадра.
/** Собирает сведения об устройстве. */
const device = (renderer: WebGLRenderer) => {
  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const ua = navigator.userAgent
  const os = ua.match(
    /Android [\d.]+|Windows NT [\d.]+|(?:iPhone )?OS [\d_]+|Mac OS X [\d_]+|CrOS [^;)]+|Linux/i,
  )
  return {
    browser:
      ua.match(/(?:Edg|OPR|Firefox|FxiOS)\/[\d.]+/)?.[0] ??
      ua.match(/(?:Chrome|CriOS)\/[\d.]+/)?.[0] ??
      (ua.includes('Safari')
        ? ua.match(/Version\/[\d.]+/)?.[0]?.replace('Version', 'Safari')
        : null) ??
      null,
    os: os?.[0]?.replaceAll('_', '.') ?? null,
    webgl: gl.getParameter(gl.VERSION) as string | null,
    gpuRenderer: debug ? (gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) as string | null) : null,
    gpuVendor: debug ? (gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) as string | null) : null,
    processors: navigator.hardwareConcurrency || null,
    antialias: gl.getContextAttributes()?.antialias ?? null,
  }
}

export const historyMs = 45_000
export type HistoryPoint = {
  time: number
  fps: number
  frameMs: number
  calls: number
  heapUsed: number | null
}

/** Собирает затраты времени по стадиям кадра. */
const frameCosts = () => {
  return { calls: 0, triangles: 0, updateMs: 0, playersMs: 0, logicMs: 0, renderMs: 0 }
}

type FrameCosts = ReturnType<typeof frameCosts>

// Накопитель отдельного сценария живёт лишь до окончания замера (10 или
// 30 с). Здесь нужен каждый кадр сценария, независимо от окна монитора.
class MeasurementRun {
  private readonly durations: number[] = []
  private readonly sums = frameCosts()
  private previous: number | null = null

  constructor(private readonly start: number) {}

  // Длительность известна только в начале следующего кадра. Сейчас относим
  // к ней счётчики именно того кадра, который только что завершился.
  /** Завершает серию и фиксирует результат. */
  complete(now: number, costs: FrameCosts) {
    if (this.previous !== null && now > this.previous) {
      this.durations.push(now - this.previous)
      this.sums.calls += costs.calls
      this.sums.triangles += costs.triangles
      this.sums.updateMs += costs.updateMs
      this.sums.playersMs += costs.playersMs
      this.sums.logicMs += costs.logicMs
      this.sums.renderMs += costs.renderMs
    }
    if (now >= this.start) this.previous = now
  }

  /** Завершает текущий этап работы. */
  finish(renderer: WebGLRenderer, gpu?: GpuTimer | null) {
    const stats = frameStats(Float64Array.from(this.durations))
    if (!stats) return null
    const { frames } = stats
    const { sums } = this
    const { geometries, textures, programs } = counters(renderer)
    return {
      ...stats,
      calls: sums.calls / frames,
      triangles: sums.triangles / frames,
      updateMs: sums.updateMs / frames,
      playersMs: sums.playersMs / frames,
      logicMs: sums.logicMs / frames,
      renderMs: sums.renderMs / frames,
      cpuMs: (sums.updateMs + sums.renderMs) / frames,
      gpuMs: gpu?.samples ? gpu.totalMs / gpu.samples : null,
      gpuSamples: gpu?.samples ?? 0,
      geometries,
      textures,
      programs,
      heapUsed: heap()?.used ?? null,
    }
  }
}

export type Measurement = NonNullable<ReturnType<MeasurementRun['finish']>>
export type MonitorSnapshot = ReturnType<Monitor['snapshot']>
export type Environment = ReturnType<Monitor['environment']>

export class Monitor {
  private readonly started = performance.now()
  private readonly window = new FrameWindow()
  private readonly costs = frameCosts()
  private readonly history: HistoryPoint[] = []
  private deviceInfo?: ReturnType<typeof device>
  private gpu?: GpuTimer | null
  private run?: MeasurementRun

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly keyLight: DirectionalLight,
  ) {}

  /** Отмечает начало отрисовки кадра. */
  beginRender() {
    if (this.gpu === undefined) this.gpu = GpuTimer.create(this.renderer.getContext())
    this.gpu?.begin()
  }

  /** Отмечает завершение отрисовки. */
  endRender(now: number, updateMs: number, playersMs: number, logicMs: number, renderMs: number) {
    this.gpu?.end()
    this.window.record(now)
    const costs = this.costs
    this.run?.complete(now, costs)
    const { calls, triangles } = this.renderer.info.render
    costs.calls = calls
    costs.triangles = triangles
    costs.updateMs = updateMs
    costs.playersMs = playersMs
    costs.logicMs = logicMs
    costs.renderMs = renderMs
  }

  /** Открывает интервал сбора измерений. */
  startMeasurement(now: number) {
    this.gpu?.reset()
    this.run = new MeasurementRun(now)
  }

  /** Сохраняет результат завершённого измерения. */
  finishMeasurement(endNow?: number) {
    if (endNow !== undefined) this.run?.complete(endNow, this.costs)
    const result = this.run?.finish(this.renderer, this.gpu) ?? null
    this.cancelMeasurement()
    return result
  }

  /** Отменяет незавершённое измерение. */
  cancelMeasurement() {
    this.run = undefined
    this.gpu?.reset()
  }

  /** Собирает параметры устройства и рендерера. */
  environment(scale: number) {
    const { renderer, keyLight } = this
    const canvas = renderer.domElement
    const gl = renderer.getContext()
    const shadow = keyLight.shadow
    this.deviceInfo ??= device(renderer)
    return {
      ...this.deviceInfo,
      window: dimensions(window.innerWidth, window.innerHeight),
      canvas: dimensions(canvas.clientWidth, canvas.clientHeight),
      canvasPixels: dimensions(canvas.width, canvas.height),
      dpr: window.devicePixelRatio,
      pixelRatio: renderer.getPixelRatio(),
      resolution: dimensions(gl.drawingBufferWidth, gl.drawingBufferHeight),
      scale,
      shadows: renderer.shadowMap.enabled && keyLight.castShadow,
      shadowType: ['Basic', 'PCF', 'PCF Soft', 'VSM'][renderer.shadowMap.type] ?? null,
      shadowResolution: shadow.map
        ? dimensions(shadow.map.width, shadow.map.height)
        : dimensions(shadow.mapSize.x, shadow.mapSize.y),
      toneMapping: renderer.toneMapping === NeutralToneMapping ? 'Neutral' : renderer.toneMapping,
      exposure: renderer.toneMappingExposure,
      outputColorSpace: renderer.outputColorSpace,
    }
  }

  /** Снимает состояние для интерфейса. */
  snapshot(scale: number) {
    const time = performance.now()
    const frame = this.window.snapshot()
    const memory = heap()
    const { history, costs } = this
    if (frame.currentMs && frame.currentFps) {
      history.push({
        time,
        fps: frame.currentFps,
        frameMs: frame.currentMs,
        calls: costs.calls,
        heapUsed: memory?.used ?? null,
      })
    }
    while (history.length > 240 || (history.length && history[0].time < time - historyMs))
      history.shift()
    return {
      ...frame,
      time,
      uptimeMs: time - this.started,
      counters: counters(this.renderer),
      environment: this.environment(scale),
      costs: { ...costs },
      gpuMs: this.gpu?.latest ?? null,
      heap: memory,
      history: history.slice(),
    }
  }

  /** Возвращает исходные параметры режима. */
  reset() {
    this.cancelMeasurement()
    this.window.reset()
    this.history.length = 0
  }

  /** Восстанавливает сохранённые параметры. */
  restore() {
    // Все WebGLQuery из потерянного контекста уже недействительны.
    this.gpu = undefined
    this.deviceInfo = undefined
    this.reset()
  }

  /** Освобождает ресурсы экземпляра при завершении работы. */
  dispose() {
    this.reset()
  }
}
