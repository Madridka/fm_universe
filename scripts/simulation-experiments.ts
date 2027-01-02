import assert from 'node:assert/strict'
import { cpus } from 'node:os'

import { format } from 'prettier'

import { loadFootballDatabase } from '@/football'
import { batch, simulate } from '@/football/simulation/engine'
import { passingLane, variants } from '@/football/simulation/experiments'
import { rankIntentions } from '@/football/simulation/intentions'
import { owner, VERSIONS } from '@/football/simulation/model'
import { scenario, substitute } from '@/football/simulation/scenarios'

import labels from '@/locales/ru/decision.json'

import type { PlayerSnapshot } from '@/football/domain/history'
import type { ExperimentInput, Variant } from '@/football/simulation/experiments'
import type { Metric, Summary } from '@/football/simulation/statistics'

const db = await loadFootballDatabase()
const SEED = 512
const COUNT = 100
const lines: string[] = []
/** Находит строго заданную историческую версию в установленной редакции базы. */
const find = (player: string, date: string) => {
  const snapshot = db.data.playerSnapshots.find(
    p => p.playerId === 'player-' + player && p.effectiveFrom === date,
  )
  assert.ok(snapshot, player)
  return snapshot
}
const trio = ['luka-modric', 'toni-kroos', 'casemiro'].map(id => find(id, '2018-05-26'))
const [modric] = trio
const ronaldo = db.data.playerSnapshots
  .filter(s => s.playerId === 'player-cristiano-ronaldo')
  .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
const vini = find('vinicius-junior', '2026-10-25')
/** Выводит дробные значения после агрегации, с русским разделителем. */
const number = (n: number, digits = 3) => n.toFixed(digits).replace('.', ',')
/** Отличает пустой знаменатель от нулевой доли. */
const show = (m: Metric) =>
  m.n ? (m.rate ? number(m.value * 100, 1) + '%' : number(m.value)) : '—'
/** Собирает таблицу Markdown из фактически измеренных строк. */
const table = (header: string, rows: (string | number)[][]) => {
  lines.push(
    '',
    header,
    header
      .split('|')
      .map(() => '---')
      .join('|'),
    ...rows.map(row => row.join('|')),
    '',
  )
}
/** Использует фабрику лаборатории, исключая пользовательские копии и состояние мира. */
const plan = (
  kind: ExperimentInput['kind'],
  players: PlayerSnapshot[],
  setup: ExperimentInput['setup'] = 'press',
) => variants({ kind, players, setup, seed: SEED, count: COUNT, command: 'pass' })
/** Подсчитывает исходы без кадров и проверяет полноту распределения. */
const run = ({ source, control }: Variant, options?: Parameters<typeof batch>[3]) => {
  const s = batch(source, COUNT, control, options)
  assert.equal(s.executed + s.unavailable, COUNT)
  assert.equal(s.actions.reduce((n, a) => n + a.chosen, 0) + s.undecided, s.executed)
  return s
}
/** Взаимоисключающие типы выбора считаются один раз независимо от числа тегов. */
const distribution = (s: Summary) =>
  [
    ...s.actions.map(a => labels.label[a.action] + ' × ' + a.chosen),
    ...(s.undecided ? ['До выбора × ' + s.undecided] : []),
  ].join(', ')
/** Указывает число полных успехов относительно реально начатых действий. */
const success = (s: Summary) =>
  s.successful + '/' + s.metrics.success.n + ' (' + show(s.metrics.success) + ')'

lines.push(
  '# Баланс локального эпизода',
  '',
  'Измерено ' +
    new Date().toLocaleDateString('ru-RU', { timeZone: 'Asia/Tomsk' }) +
    ' · движок ' +
    VERSIONS.engine +
    ' · баланс ' +
    VERSIONS.balance +
    ' · сценарий ' +
    VERSIONS.scenario +
    ' · события ' +
    VERSIONS.events +
    '.',
  '',
  'В каждой строке запрошено ' +
    COUNT +
    ' независимых запусков с одинаковыми seed ' +
    SEED +
    '–' +
    (SEED + COUNT - 1) +
    '. В столбце N указаны рассчитанные эпизоды, включая прерванные. Успех — полное выполнение среди начатых. Потеря — подтверждённая смена команды. Время — среднее окно принятия решения в игровых секундах. Срезы и оценки взяты из базы проекта.',
  '',
  '## A. Выход из-под прессинга · press · CM · 26.05.2018',
)
const press = plan('players', trio)
const targets: (string | number)[][] = []
const a = press.map((v, i) => {
  const slots = [3, 4].map(id => ({ id, n: 0, utility: 0, preference: 0 }))
  let probability = 0
  const s = run(v, {
    inspect: ({ initialDecision: { options } }) => {
      probability += options.find(c => c.action === 'pass')?.intentProbability ?? 0
      for (const slot of slots) {
        const best = options.find(c => c.action === 'pass' && c.target === slot.id)
        if (!best) continue
        slot.n++
        slot.utility += best.utility
        slot.preference += best.factors.find(f => f.id === 'preference')!.contribution
      }
    },
  })
  targets.push([
    db.getPlayerById(trio[i].playerId)!.displayName,
    number(probability / s.executed),
    ...slots.flatMap(slot => [
      slot.n,
      slot.n ? number(slot.utility / slot.n, 2) : '—',
      slot.n ? number(slot.preference / slot.n, 2) : '—',
    ]),
  ])
  return s
})
table(
  'Игрок|N|Решения|Время, с|Замечено|Варианты|Короткие|Длинные|Переводы|Потери|До старта прервано|Успех|Продвижение, м',
  a.map((s, i) => {
    const m = s.metrics
    return [
      db.getPlayerById(trio[i].playerId)!.displayName,
      s.executed,
      distribution(s),
      show(m.time),
      show(m.seen),
      show(m.candidates),
      show(m.short),
      show(m.long),
      show(m.switch),
      show(m.loss),
      s.interrupted,
      success(s),
      show(m.progress),
    ]
  }),
)
lines.push(
  'При начальной оценке P(пас) усреднена по всем эпизодам. Для каждого адресата приведены число доступных оценок, средняя полезность лучшего варианта и средний вклад склонностей в неё. Слот 3 — правый вингер, слот 4 — нападающий.',
)
table('Игрок|P(пас)|N₃|Полезность 3|Склонности 3|N₄|Полезность 4|Склонности 4', targets)
lines.push('## B. Luka Modrić · press · шесть ментальных характеристик')
table(
  'Версия|N|Решения|Время, с|Замечено|Пропущено|Ошибка давления|На ход|Потери|Успех',
  plan('intelligence', [modric])
    .filter(v => !v.level || v.level === 30)
    .map(v => {
      const s = run(v)
      const m = s.metrics
      return [
        v.level ?? 'Исходная',
        s.executed,
        distribution(s),
        show(m.time),
        show(m.seen),
        show(m.missed),
        show(m.pressureError),
        show(m.space),
        show(m.loss),
        success(s),
      ]
    }),
)
lines.push(
  '## C. Luka Modrić · изолированный пас в ноги',
  '',
  'Из press взяты слоты 1 и 2. Защитники убраны. Ручная цель фиксирована, входящий мяч неподвижен. Приведены средние абсолютные ошибки по начатым передачам. На 15 м применяется контрольный профиль среднего паса. После числа рассчитанных запусков даны недоступные повторы.',
)
table(
  'Метры|Фактический профиль|Уровень|N|Недоступно|Причина|Время, с|Угол, °|Сила, %|Отклонение, м|Доставлено|Успех',
  [15, 30, 45].flatMap(d =>
    [30, 50, 70, 94].map(level => {
      const e = scenario('press', SEED)
      const p = owner(e)
      substitute(p, modric)
      const lane = passingLane(e, d === 15 ? 'short' : 'long', d)
      p.profile.abilities[lane.attribute] = level
      const s = batch(e, COUNT, lane.control)
      const profiles = new Set(
        s.records.flatMap(r => (r.status === 'unavailable' ? [] : [r.profile])),
      )
      assert.deepEqual([...profiles], [lane.attribute])
      const m = s.metrics
      return [
        d,
        [...profiles].join(', '),
        level,
        s.executed,
        s.unavailable,
        Object.keys(s.reasons).join(', ') || '—',
        show(m.time),
        show(m.angle),
        number(m.power.value * 100),
        show(m.deviation),
        show(m.delivered),
        success(s),
      ]
    }),
  ),
)
lines.push(
  '## D. Vinícius Júnior · wing · 25.10.2026',
  '',
  'Целевое действие — любой пас. Доступность проверена среди доступных вариантов последней оценки. Исполнение, игнорирование и прерывание рассчитаны условно на доступность. В базовой строке отслеживается тот же тип действия без добавки за рекомендацию.',
)
table(
  'Совет|N|Решения|Время, с|Выбран пас|Доступен|Исполнен|Не выбран|Прерван|Успех паса|Успех всех действий',
  plan('instructions', [vini], 'wing').map(v => {
    const s = run(v)
    const m = s.metrics
    const pass = s.actions.find(a => a.action === 'pass')
    return [
      v.control.strength ? labels.label[v.control.strength] : 'Нет',
      s.executed,
      distribution(s),
      show(m.time),
      show(m.selected),
      show(m.available),
      show(m.followed),
      show(m.ignored),
      show(m.interrupted),
      pass ? pass.complete + '/' + pass.started : '—',
      success(s),
    ]
  }),
)
lines.push('## E. Cristiano Ronaldo · wing · один слот LW')
table(
  'Срез|N|Решения|Время, с|Дриблинг|Обыгрыш|Удар|Пас|Успех',
  plan('history', ronaldo, 'wing').map((v, i) => {
    const s = run(v)
    const m = s.metrics
    return [
      ronaldo[i].effectiveFrom,
      s.executed,
      distribution(s),
      show(m.time),
      show(m.dribble),
      show(m.beat),
      show(m.shot),
      show(m.pass),
      success(s),
    ]
  }),
)
lines.push('## F. Два защитника · double · обыгрыш к точке (84, 31) м')
table(
  'Участник|N|Решения|Контактов|Два защитника|Первый пройден и второй отобрал|Время, с|Успех',
  [undefined, vini].map(player => {
    const e = scenario('double', SEED)
    if (player) substitute(owner(e), player)
    let stopped = 0
    const s = batch(
      e,
      COUNT,
      { mode: 'manual', tag: 'beat', point: { x: 84, y: 31 } },
      {
        inspect: r => {
          const [first, second] = r.execution.duels
          if (
            first?.result === 'complete' &&
            second?.result === 'tackled' &&
            first.defender !== second.defender
          )
            stopped++
        },
      },
    )
    return [
      player ? 'Vinícius Júnior 25.10.2026' : 'Тестовый игрок',
      s.executed,
      distribution(s),
      s.metrics.duelSuccess.n,
      show(s.metrics.multiple),
      stopped,
      show(s.metrics.time),
      success(s),
    ]
  }),
)
lines.push(
  '## G. Дублирование варианта · Luka Modrić · wing',
  '',
  'Для каждого начального выбора повторно нормируются оценки с добавлением копий лучшего паса. Близкие точки сдвинуты на 0,1 м без изменения полезности. Для контроля приведён обычный Softmax по всем вариантам. N — эпизоды, где пас доступен.',
)
const original = scenario('wing', SEED)
substitute(owner(original), modric)
const audit = [0, 1, 10, 10].map((copies, i) => ({
  copies,
  offset: i === 3 ? 0.1 : 0,
  n: 0,
  total: 0,
  flat: 0,
  hierarchy: 0,
}))
batch(
  original,
  COUNT,
  { mode: 'auto' },
  {
    inspect: r => {
      const { options, temperature } = r.initialDecision
      const pass = options.find(c => c.action === 'pass')
      if (!pass) return
      for (const row of audit) {
        const choices = [
          ...options,
          ...Array.from({ length: row.copies }, () => ({
            ...pass,
            point: { ...pass.point, y: pass.point.y + row.offset },
          })),
        ]
        const probabilities = rankIntentions(choices, temperature)
        const weights = choices.map(c => Math.exp((c.utility - options[0].utility) / temperature))
        row.flat +=
          weights.reduce((sum, w, i) => sum + (choices[i].action === 'pass' ? w : 0), 0) /
          weights.reduce((sum, w) => sum + w, 0)
        row.hierarchy += probabilities.find(c => c.action === 'pass')!.intentProbability
        row.total += choices.length
        row.n++
      }
    },
  },
)
assert.ok(audit[0].n > 0)
assert.ok(audit.every(row => Math.abs(row.hierarchy - audit[0].hierarchy) < 1e-8))
table(
  'Копий|Сдвиг, м|N|Вариантов в среднем|Обычный Softmax, %|Намерение паса, %',
  audit.map(row => [
    row.copies,
    number(row.offset, 1),
    row.n,
    number(row.total / row.n),
    number((row.flat / row.n) * 100),
    number((row.hierarchy / row.n) * 100),
  ]),
)
lines.push(
  '## Затраты времени',
  '',
  'Bun ' +
    Bun.version +
    ' · ' +
    cpus()[0].model.trim() +
    ' · press · Luka Modrić. Один прогретый замер каждой операции. Время включает подготовку копии и исполнение. Для серий отключены кадры и подробный прогноз. Варианты учитывают доступные предложения начального выбора, без предварительного обзора и переоценки.',
)
const base = press[0].source
simulate(base)
table(
  'Операция|Время, мс|Вариантов',
  ([1, 100, 500] as const).map(n => {
    const begin = performance.now()
    const candidates =
      n === 1
        ? simulate(base).initialDecision.options.length
        : batch(base, n).records.reduce(
            (s, r) => s + (r.status === 'unavailable' ? 0 : r.candidates),
            0,
          )
    return [n === 1 ? 'Решение с кадрами' : n, number(performance.now() - begin, 2), candidates]
  }),
)
const output = await format(lines.join('\n'), { parser: 'markdown', printWidth: 100 })
console.log(output)
if (Bun.argv.includes('--write')) {
  const path = 'docs/simulation-balance-report.md'
  const marker = '## Интерпретация и ограничения'
  const previous = (await Bun.file(path).exists()) ? await Bun.file(path).text() : ''
  const index = previous.indexOf(marker)
  await Bun.write(path, output + (index >= 0 ? '\n' + previous.slice(index) : ''))
}
