import type { Result } from './Benchmark'
import { timings } from './Benchmark'
import type { Report } from './Diagnostics'

export const columns = {
  id: '№',
  name: 'Сценарий',
  players: 'Игроки',
  camera: 'Камера',
  scale: 'Масштаб, %',
  resolution: 'Буфер',
  fps: 'Ср. FPS',
  minFps: 'Мин. FPS',
  lowFps: '1% Low',
  frameMs: 'Кадр, мс',
  reference: 'К №',
  deltaMs: 'Δ мс',
  deltaPct: 'Δ %',
  p95Ms: 'P95 мс',
  p99Ms: 'P99 мс',
  calls: 'Draw calls',
  triangles: '△',
  geometries: 'Геометрии',
  textures: 'Текстуры',
  programs: 'Программы',
  cpuMs: 'CPU мс',
  gpuMs: 'GPU мс',
  gpuSamples: 'Замеры GPU',
  heapUsed: 'Heap МиБ',
  singleMs: '1 игрок, мс',
  groupMs: 'Создание группы, мс',
  frames: 'Кадры',
  updateMs: 'Обновление, мс',
  playersMs: 'Игроки, мс',
  logicMs: 'Логика, мс',
  renderMs: 'Отправка, мс',
  maxMs: 'Макс. кадр, мс',
  maxFps: 'Макс. FPS',
  over16: '>16,67 мс',
  over33: '>33,33 мс',
  over50: '>50 мс',
  longFrames: '>2 медиан',
} satisfies Partial<Record<keyof Result, string>>

export type Column = keyof typeof columns
export const keys = Object.keys(columns) as Column[]

export function reading(row: Result, column: Column) {
  const value = row[column]
  if (value === null) return 'N/A'
  if (typeof value !== 'number') return value
  const n = column === 'heapUsed' ? value / 1048576 : column === 'scale' ? value * 100 : value
  return String(Number(n.toFixed(3)))
}

function quote(value: string | number | boolean | null) {
  return '"' + String(value ?? 'N/A').replaceAll('"', '""') + '"'
}

export function csv(report: Report) {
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
    ...results.map((row) =>
      [
        ...keys.map((key) => reading(row, key)),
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

export const interpretation =
  'Δ = время кадра минус эталон. Отрицательное значение означает более короткий кадр. Частота экрана и requestAnimationFrame могут скрывать разницу в загрузке GPU.'

export function textReport(report: Report) {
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
    ...(report.skipped ?? []).map((item) => item.id + '. ' + item.name + ' · недоступно'),
    Object.values(columns).join(' | '),
    ...results.map((row) => keys.map((key) => reading(row, key)).join(' | ')),
  ].join('\n')
}

export function download(report: Report, format: 'csv' | 'json') {
  const data = format === 'csv' ? '\uFEFF' + csv(report) : JSON.stringify(report, null, 2)
  const type = format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json'
  const url = URL.createObjectURL(new Blob([data], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'fm-benchmark-' + report.plan.seed + '.' + format
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
