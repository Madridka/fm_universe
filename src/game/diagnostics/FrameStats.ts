// Время между началами кадров. Нельзя усреднять мгновенные значения FPS,
// поскольку тогда короткие кадры получают непропорционально большой вес.
/** Рассчитывает статистику кадров. */
export const frameStats = (durations: Float64Array) => {
  const frames = durations.length
  if (!frames) return null
  const sorted = durations.slice().sort()
  /** Определяет процентиль выборки. */
  const percentile = (fraction: number) => sorted[Math.ceil(frames * fraction) - 1]
  const median = percentile(0.5)
  let sum = 0
  let tail = 0
  let longFrames = 0
  let over16 = 0
  let over33 = 0
  let over50 = 0
  const slow = Math.ceil(frames / 100)
  for (let i = 0; i < frames; i++) {
    const ms = sorted[i]
    sum += ms
    if (i >= frames - slow) tail += ms
    if (ms > 2 * median) longFrames++
    if (ms > 16.67) over16++
    if (ms > 33.33) over33++
    if (ms > 50) over50++
  }
  const maxMs = sorted[frames - 1]
  return {
    frames,
    frameMs: sum / frames,
    fps: (1000 * frames) / sum,
    minFps: 1000 / maxMs,
    maxFps: 1000 / sorted[0],
    lowFps: (1000 * slow) / tail,
    maxMs,
    p95Ms: percentile(0.95),
    p99Ms: percentile(0.99),
    longFrames,
    over16,
    over33,
    over50,
  }
}

export class FrameWindow {
  private readonly durations = new Float64Array(600)
  private count = 0
  private start: number | null = null
  private elapsed = 0
  private samples = 0

  /** Сохраняет очередной замер. */
  record(now: number) {
    if (this.start !== null && now > this.start) {
      const duration = now - this.start
      this.durations[this.count++ % this.durations.length] = duration
      this.samples++
      this.elapsed += duration
    }
    this.start = now
  }

  /** Снимает состояние для интерфейса. */
  snapshot() {
    const currentMs = this.samples ? this.elapsed / this.samples : null
    this.elapsed = this.samples = 0
    return {
      currentMs,
      currentFps: currentMs ? 1000 / currentMs : null,
      recorded: this.count,
      stats: frameStats(this.durations.subarray(0, this.count)),
    }
  }

  /** Возвращает исходные параметры режима. */
  reset() {
    this.start = null
    this.elapsed = this.samples = this.count = 0
  }
}
