import diagnosticsRu from '@/locales/ru/diagnostics.json'

import type { TestCamera } from '@/game/config/camera.config'
import type { Measurement, Monitor } from '@/game/diagnostics/Monitor'
import type { RenderOptions } from '@/game/diagnostics/SceneDiagnostics'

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

/** Подготавливает сценарий измерений. */
const scenario = (
  id: number,
  group: TestGroup,
  name: string,
  reference: number,
  changes: Partial<RenderOptions> = {},
  players = 22,
  camera: TestCamera = 'Broadcast',
): Scenario => {
  return { id, group, name, players, camera, changes, reference }
}

// Независимые патчи поверх полной сцены. Порядок задаёт и порядок измерения эталонов.
export const scenarios: Scenario[] = [
  scenario(1, 'Baseline', diagnosticsRu.stadiumWithoutPlayers, 1, {}, 0),
  scenario(2, 'Baseline', diagnosticsRu.value1Player, 1, {}, 1),
  scenario(3, 'Baseline', diagnosticsRu.value11Players, 1, {}, 11),
  scenario(4, 'Baseline', diagnosticsRu.value22Players, 1),
  scenario(5, 'Baseline', diagnosticsRu.value25Characters, 1, {}, 25),
  scenario(6, 'Isolation', diagnosticsRu.noCrowd, 4, { audience: false }),
  scenario(7, 'Isolation', diagnosticsRu.noShadows, 4, { shadows: false }),
  scenario(8, 'Isolation', diagnosticsRu.noAdvertising, 4, { boards: false }),
  scenario(9, 'Isolation', diagnosticsRu.noStandsOrCrowd, 4, { stands: false, audience: false }),
  scenario(10, 'Isolation', diagnosticsRu.noAccessories, 4, { accessories: false, extras: false }),
  scenario(11, 'Isolation', diagnosticsRu.noHairOrBeard, 4, { hair: false, beard: false }),
  scenario(12, 'Isolation', diagnosticsRu.pitchAndPlayers, 4, { stadium: false }),
  scenario(13, 'Isolation', diagnosticsRu.playersOnly, 4, {
    stadium: false,
    grass: false,
    markings: false,
    goals: false,
    equipment: false,
  }),
  scenario(14, 'Resolution', diagnosticsRu.scale100, 14, { scale: 1 }),
  scenario(15, 'Resolution', diagnosticsRu.scale75, 14, { scale: 0.75 }),
  scenario(16, 'Resolution', diagnosticsRu.scale50, 14, { scale: 0.5 }),
  scenario(17, 'Resolution', diagnosticsRu.scale25, 14, { scale: 0.25 }),
  scenario(18, 'Cameras', diagnosticsRu.broadcast, 18),
  scenario(19, 'Cameras', 'Всё поле сверху', 18, {}, 22, 'Tactical'),
  scenario(20, 'Cameras', 'Весь стадион', 18, {}, 22, 'Full stadium'),
  scenario(21, 'Cameras', diagnosticsRu.pitchLevel, 18, {}, 22, 'Pitch level'),
  scenario(22, 'Cameras', 'Все 22 в кадре', 18, {}, 22, 'All 22'),
  scenario(23, 'Stress', diagnosticsRu.value44Characters, 4, {}, 44),
]

/** Собирает последовательность замеров с эталонами. */
export const testSequence = (selected: TestGroup[]) => {
  const needFull = selected.includes('Isolation') || selected.includes('Stress')
  return scenarios
    .filter(s => selected.includes(s.group) || (needFull && s.id === 4))
    .map(s => (s.id === 4 && !selected.includes('Baseline') ? { ...s, reference: 4 } : s))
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

/** Сравнивает два состояния. */
export const difference = (results: Result[], item: Scenario, ms: number) => {
  const baseline =
    item.reference === item.id ? ms : results.find(r => r.id === item.reference)?.frameMs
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
      name: item ? String(item.id).padStart(2, '0') + ' · ' + item.name : diagnosticsRu.done,
      phase: this.phase,
      total: this.sequence.length,
      index: this.index,
      fraction: this.fraction,
    }
  }

  /** Согласует активность с видимостью. */
  visibility(hidden: boolean) {
    this.monitor.cancelMeasurement()
    this.phase = hidden ? 'Пауза' : 'Подготовка'
    this.fraction = 0
  }

  /** Обновляет состояние за прошедшее время. */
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
