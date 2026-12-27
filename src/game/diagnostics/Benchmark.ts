import type { TestCamera } from '../config/camera.config'
import type { Measurement, Monitor } from './Monitor'
import type { RenderOptions } from './SceneDiagnostics'

export const groups = ['Baseline', 'Isolation', 'Resolution', 'Cameras', 'Stress'] as const
export type TestGroup = (typeof groups)[number]
export const timings = {
  Quick: { warmup: 3000, measure: 10000 },
  Full: { warmup: 5000, measure: 30000 },
}
export type Plan = {
  mode: keyof typeof timings
  groups: TestGroup[]
  seed: number
  scale: RenderOptions['scale']
  pixelRatioLimit: number
}

export interface Scenario {
  id: number
  group: TestGroup
  name: string
  players: number
  camera: TestCamera
  changes: Partial<RenderOptions>
  reference: number
}

function scenario(
  id: number,
  group: TestGroup,
  name: string,
  reference: number,
  changes: Partial<RenderOptions> = {},
  players = 22,
  camera: TestCamera = 'Broadcast',
): Scenario {
  return { id, group, name, players, camera, changes, reference }
}

// Независимые патчи поверх полной сцены. Порядок задаёт и порядок измерения эталонов.
export const scenarios: Scenario[] = [
  scenario(1, 'Baseline', 'Стадион без игроков', 1, {}, 0),
  scenario(2, 'Baseline', '1 футболист', 1, {}, 1),
  scenario(3, 'Baseline', '11 футболистов', 1, {}, 11),
  scenario(4, 'Baseline', '22 футболиста', 1),
  scenario(5, 'Baseline', '25 персонажей', 1, {}, 25),
  scenario(6, 'Isolation', 'Без зрителей', 4, { audience: false }),
  scenario(7, 'Isolation', 'Без теней', 4, { shadows: false }),
  scenario(8, 'Isolation', 'Без рекламы', 4, { boards: false }),
  scenario(9, 'Isolation', 'Без трибун и зрителей', 4, { stands: false, audience: false }),
  scenario(10, 'Isolation', 'Без аксессуаров', 4, { accessories: false, extras: false }),
  scenario(11, 'Isolation', 'Без волос и бороды', 4, { hair: false, beard: false }),
  scenario(12, 'Isolation', 'Поле и игроки', 4, { stadium: false }),
  scenario(13, 'Isolation', 'Только игроки', 4, {
    stadium: false,
    grass: false,
    markings: false,
    goals: false,
    equipment: false,
  }),
  scenario(14, 'Resolution', 'Масштаб 100%', 14, { scale: 1 }),
  scenario(15, 'Resolution', 'Масштаб 75%', 14, { scale: 0.75 }),
  scenario(16, 'Resolution', 'Масштаб 50%', 14, { scale: 0.5 }),
  scenario(17, 'Resolution', 'Масштаб 25%', 14, { scale: 0.25 }),
  scenario(18, 'Cameras', 'Телетрансляция', 18),
  scenario(19, 'Cameras', 'Всё поле сверху', 18, {}, 22, 'Tactical'),
  scenario(20, 'Cameras', 'Весь стадион', 18, {}, 22, 'Full stadium'),
  scenario(21, 'Cameras', 'На уровне поля', 18, {}, 22, 'Pitch level'),
  scenario(22, 'Cameras', 'Все 22 в кадре', 18, {}, 22, 'All 22'),
  scenario(23, 'Stress', '44 персонажа', 4, {}, 44),
]

export function testSequence(selected: TestGroup[]) {
  const needFull = selected.includes('Isolation') || selected.includes('Stress')
  return scenarios
    .filter((s) => selected.includes(s.group) || (needFull && s.id === 4))
    .map((s) => (s.id === 4 && !selected.includes('Baseline') ? { ...s, reference: 4 } : s))
}

export type Result = Measurement &
  Scenario & {
    environment: ReturnType<Monitor['environment']>
    options: RenderOptions
    resolution: string
    scale: number
    singleMs: number | null
    groupMs: number | null
    deltaMs: number | null
    deltaPct: number | null
  }

export function difference(results: Result[], item: Scenario, ms: number) {
  const baseline =
    item.reference === item.id ? ms : results.find((r) => r.id === item.reference)?.frameMs
  return {
    deltaMs: baseline ? ms - baseline : null,
    deltaPct: baseline ? (100 * (ms - baseline)) / baseline : null,
  }
}

export type Progress = {
  name: string
  phase: string
  total: number
  index: number
  fraction: number
}

type Sampler = Pick<Monitor, 'startMeasurement' | 'finishMeasurement' | 'cancelMeasurement'>
type Phase = 'Подготовка' | 'Загрузка' | 'Прогрев' | 'Измерение' | 'Пауза'

// tick вызывается перед обновлением сцены, в единственном цикле Game.
// Граница выборки проходит между кадрами. Перестроение не входит даже в прогрев.
export class Benchmark {
  readonly sequence: Scenario[]
  readonly results: Result[] = []
  readonly skipped: Scenario[] = []
  private readonly duration
  private index = 0
  private phase: Phase = 'Подготовка'
  private started = 0
  private fraction = 0
  private uploads = 0

  constructor(
    readonly plan: Plan,
    private readonly monitor: Sampler,
    private readonly prepare: (scenario: Scenario) => void,
    private readonly capture: (scenario: Scenario, measurement: Measurement) => Result,
    private readonly available: (scenario: Scenario) => boolean = () => true,
  ) {
    this.sequence = testSequence(plan.groups)
    this.duration = timings[plan.mode]
  }

  get progress(): Progress {
    const item = this.sequence[this.index]
    return {
      name: item ? String(item.id).padStart(2, '0') + ' · ' + item.name : 'Готово',
      phase: this.phase,
      total: this.sequence.length,
      index: this.index,
      fraction: this.fraction,
    }
  }

  visibility(hidden: boolean) {
    this.monitor.cancelMeasurement()
    this.phase = hidden ? 'Пауза' : 'Подготовка'
    this.fraction = 0
  }

  tick(now: number) {
    const item = this.sequence[this.index]
    if (!item) return true
    const { warmup, measure } = this.duration
    switch (this.phase) {
      case 'Подготовка':
        if (!this.available(item)) {
          this.skipped.push(item)
          this.index++
          break
        }
        this.prepare(item)
        this.phase = 'Загрузка'
        this.uploads = 0
        break
      case 'Загрузка':
        // Все текстуры процедурные и готовы синхронно. Даём рендереру
        // два кадра на загрузку буферов, программы и построение карты теней.
        if (++this.uploads === 2) {
          this.phase = 'Прогрев'
          this.started = now
        }
        break
      case 'Прогрев':
        this.fraction = (now - this.started) / (warmup + measure)
        if (now - this.started >= warmup) {
          this.monitor.startMeasurement(now)
          this.started = now
          this.phase = 'Измерение'
          this.fraction = warmup / (warmup + measure)
        }
        break
      case 'Измерение':
        this.fraction = (warmup + now - this.started) / (warmup + measure)
        if (now - this.started >= measure) {
          const sample = this.monitor.finishMeasurement(now)
          if (sample) {
            this.results.push(this.capture(item, sample))
            this.index++
          }
          this.fraction = 0
          this.phase = 'Подготовка'
        }
        break
    }
    return this.index === this.sequence.length
  }
}
