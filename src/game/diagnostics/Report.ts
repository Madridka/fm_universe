import { timings } from '@/game/diagnostics/Benchmark'

import diagnosticsRu from '@/locales/ru/diagnostics.json'

import type { Result } from '@/game/diagnostics/Benchmark'
import type { Report } from '@/game/diagnostics/Diagnostics'

export const columns = {
  id: '№',
  name: 'Сценарий',
  players: diagnosticsRu.players,
  camera: 'Камера',
  scale: diagnosticsRu.scale,
  resolution: 'Буфер',
  fps: 'Ср. FPS',
  minFps: diagnosticsRu.minFps,
  lowFps: '1% Low',
  frameMs: 'Кадр, мс',
  reference: diagnosticsRu.ref,
  deltaMs: diagnosticsRu.deltaMs,
  deltaPct: 'Δ %',
  p95Ms: diagnosticsRu.p95Ms,
  p99Ms: diagnosticsRu.p99Ms,
  calls: 'Draw calls',
  triangles: '△',
  geometries: 'Геометрии',
  textures: 'Текстуры',
  programs: diagnosticsRu.programs,
  cpuMs: diagnosticsRu.cpuMs,
  gpuMs: diagnosticsRu.gpuMs,
  gpuSamples: diagnosticsRu.gpuSamples,
  heapUsed: diagnosticsRu.heapMibAlt,
  singleMs: diagnosticsRu.onePlayerMs,
  groupMs: diagnosticsRu.groupGenerationMs,
  frames: diagnosticsRu.frames,
  updateMs: diagnosticsRu.updateMs,
  playersMs: diagnosticsRu.playersMs,
  logicMs: diagnosticsRu.logicMs,
  renderMs: diagnosticsRu.submissionMs,
  maxMs: diagnosticsRu.maxFrameMs,
  maxFps: diagnosticsRu.maxFps,
  over16: diagnosticsRu.value1667Ms,
  over33: diagnosticsRu.value3333Ms,
  over50: diagnosticsRu.value50Ms,
  longFrames: diagnosticsRu.value2Medians,
} satisfies Partial<Record<keyof Result, string>>

export type Column = keyof typeof columns
export const keys = Object.keys(columns) as Column[]

/** Получает показание счётчика. */
export const reading = (row: Result, column: Column) => {
  const value = row[column]
  if (value === null) return 'N/A'
  if (typeof value !== 'number') return value
  const n = column === 'heapUsed' ? value / 1048576 : column === 'scale' ? value * 100 : value
  return String(Number(n.toFixed(3)))
}

/** Экранирует поле при экспорте. */
const quote = (value: string | number | boolean | null) => {
  return '"' + String(value ?? 'N/A').replaceAll('"', '""') + '"'
}

/** Формирует строки отчёта CSV. */
export const csv = (report: Report) => {
  const { date, plan, complete, results } = report
  const environment = results[0]?.environment ?? {}
  const headers = [
    ...Object.values(columns),
    'date',
    'mode',
    'seed',
    'complete',
    'options',
    ...Object.keys(environment),
  ]
  return [
    headers.map(quote).join(','),
    ...results.map(row =>
      [
        ...keys.map(key => reading(row, key)),
        date,
        plan.mode,
        plan.seed,
        complete,
        JSON.stringify(row.options),
        ...Object.values(row.environment),
      ]
        .map(quote)
        .join(','),
    ),
  ].join('\r\n')
}

export const interpretation = diagnosticsRu.deltaIsTheFrameTimeMinus

/** Формирует текстовый отчёт. */
export const textReport = (report: Report) => {
  const { results, plan, date, complete } = report
  const { warmup, measure } = timings[plan.mode]
  const environment = results[0]?.environment ?? {}
  return [
    'FM Universe 2.3.1 · ' + date + ' · ' + plan.mode + (complete ? '' : ' · прервано'),
    plan.groups.join(', ') + ' · seed ' + plan.seed + ' · ограничение DPR ' + plan.pixelRatioLimit,
    'Прогрев ' + warmup / 1000 + ' с, измерение ' + measure / 1000 + ' с на сценарий.',
    'Окружение первого замера. ' +
      Object.entries(environment)
        .map(([k, v]) => k + '=' + (v ?? 'N/A'))
        .join(', '),
    'Сцена полная, если в названии не указано исключение. Масштаб и буфер приведены для каждой строки.',
    'FPS = 1000 / среднее время кадра в мс. 1% Low = 1000 / среднее время самого медленного 1%.',
    'CPU включает обновление и отправку команд. GPU измерен асинхронно при наличии расширения. Draw calls и треугольники усреднены.',
    interpretation,
    ...(report.skipped ?? []).map(item => item.id + '. ' + item.name + ' · недоступно'),
    Object.values(columns).join(' | '),
    ...results.map(row => keys.map(key => reading(row, key)).join(' | ')),
  ].join('\n')
}

/** Подготавливает файл к скачиванию. */
export const download = (report: Report, format: 'csv' | 'json') => {
  const data = format === 'csv' ? '\uFEFF' + csv(report) : JSON.stringify(report, null, 2)
  const type = format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json'
  const url = URL.createObjectURL(new Blob([data], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'fm-benchmark-' + report.plan.seed + '.' + format
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
