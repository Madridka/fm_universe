<script setup lang="ts">
/** Объединяет редактор начального снимка, управление серией и независимый просмотр. */
import { storeToRefs } from 'pinia'
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref,
  shallowRef,
  toRaw,
  watch,
} from 'vue'
import { useI18n } from 'vue-i18n'

import TemporaryProfile from '@/components/football/attributes/TemporaryProfile.vue'
import DecisionAnalysis from '@/views/football/DecisionAnalysis.vue'
import DecisionBatch from '@/views/football/DecisionBatch.vue'
import DecisionEvents from '@/views/football/DecisionEvents.vue'
import DecisionHint from '@/views/football/DecisionHint.vue'
import DecisionPitch from '@/views/football/DecisionPitch.vue'

import { useSettingsStore } from '@/stores/settings'

import { usePositionLabels } from '@/composables/usePositionLabels'
import { useScenarioProfiles } from '@/composables/useScenarioProfiles'

import { RATED_POSITIONS } from '@/football/domain/ratings/positions'
import { runStorageTransaction } from '@/football/infrastructure/persistence/indexedDb'
import {
  BATCH_SIZES,
  batchAsync,
  canContinue,
  sequence,
  simulate,
} from '@/football/simulation/engine'
import { parseScenario } from '@/football/simulation/format'
import { xy } from '@/football/simulation/geometry'
import { CONFIG, owner, PHASES, STRENGTH, TAGS } from '@/football/simulation/model'
import { perceive } from '@/football/simulation/perception'
import { DEMO, participant, rule, scenario, SCENARIOS } from '@/football/simulation/scenarios'
import { ShortcutRegistry } from '@/game/core/Shortcuts'

import type { batch, BatchSize, Report } from '@/football/simulation/engine'
import type { Control, Episode, Participant, Point, Team } from '@/football/simulation/model'
import type { Perception } from '@/football/simulation/perception'
import type { Scenario } from '@/football/simulation/scenarios'

defineExpose({
  toggleHelp: () => {
    help.value = !help.value
  },
})

const { t } = useI18n()
const code = usePositionLabels()
const { developer } = storeToRefs(useSettingsStore())
const preset = ref<Scenario>('press')
const draft = ref<Episode>(scenario('press'))
const {
  snapshots,
  available,
  comparison,
  mixed,
  incompatible,
  policy,
  originals,
  edits,
  names,
  commentary,
  label,
  identity,
  loadCopies,
  remember,
  rememberSlot,
  replace,
  changeSnapshot,
  edit,
  variant,
} = useScenarioProfiles(draft)
remember(draft.value.players)
const baseline = shallowRef<Episode>(structuredClone(toRaw(draft.value)))
const reports = shallowRef<Report[]>([])
const position = ref(0)
const report = computed(() => reports.value[position.value])
const pitch = ref<InstanceType<typeof DecisionPitch>>()
const selected = ref(1)
const player = computed(
  () => draft.value.players.find(p => p.id === selected.value) ?? draft.value.players[0],
)
const source = computed(() => reports.value[position.value - 1]?.state ?? draft.value)
const revision = ref(0)
const observations = shallowRef<Map<number, Perception>[]>([])
const view = computed(() => {
  if (report.value)
    return observations.value[position.value]?.get(selected.value) ?? report.value.view
  // Снимок хранится вне реактивности, поэтому подписываемся на правки формы отдельно.
  void revision.value
  const e = structuredClone(toRaw(source.value))
  e.cycle++
  return perceive(e, e.players.find(p => p.id === selected.value) ?? e.players[0])
})
const message = ref('')
const mode = ref<Control['mode']>('auto')
const tag = ref<NonNullable<Control['tag']>>('pass')
const target = ref<number>()
const strength = ref<keyof typeof STRENGTH>('RECOMMENDATION')
const standard = ref(false)
const canTarget = computed(() =>
  [
    'pass',
    'short',
    'medium',
    'long',
    'diagonal',
    'switch',
    'through',
    'space',
    'back',
    'cross',
    'safe',
    'oneTouch',
    'forward',
  ].includes(tag.value),
)
const receivers = computed(() => {
  const players = draft.value.players
  const owners = players.filter(
    p => p.id === draft.value.ball.owner || p.id === report.value?.state.ball.owner,
  )
  return players.filter(p => owners.some(q => q.id !== p.id && q.team === p.team))
})
const aim = ref<Point>()
const aiming = ref(false)
const highlight = ref<string>()
const details = ref(true)
const eyes = ref(false)
const help = ref(false)
const zoom = ref(100)
const speed = ref(1)
const elapsed = ref(0)
const quantity = ref(1)
const layers = ref([
  'labels',
  'central',
  'peripheral',
  'body',
  'gaze',
  'movement',
  'selected',
  'actual',
  'expected',
])
const layerKeys = [
  'labels',
  'central',
  'peripheral',
  'memory',
  'gaze',
  'body',
  'movement',
  'pressure',
  'safe',
  'risky',
  'closed',
  'allies',
  'rivals',
  'intercept',
  'room',
  'selected',
  'actual',
  'expected',
]
const controls = ['body', 'gaze', 'heading', 'speed'] as const
const fields = ['minute', 'importance', 'risk'] as const
const advanced = ['before', 'sight', 'pressing'] as const
const results = shallowRef<{ start: Participant; report?: Report; reason?: string }[]>([])
const seriesStats = shallowRef<ReturnType<typeof batch>[]>([])
const statistics = shallowRef<ReturnType<typeof batch>>()
const slotName = ref('1')
const file = ref<HTMLInputElement>()
const queue = ref(false)
const progress = ref(0)
const total = ref(0)
const request = shallowRef<AbortController>()
const ready = ref(false)
const blocked = computed(() => !ready.value || incompatible.value)
const canCompare = computed(
  () => !blocked.value && comparison.value.length >= 2 && comparison.value.length <= 4,
)

/** Собирает единое управление для одиночного запуска, продолжения, сравнения и серии. */
const command = (): Control => {
  const base = { mode: mode.value, standard: standard.value }
  if (mode.value === 'auto') return base
  return {
    ...base,
    strength: mode.value === 'coach' ? strength.value : undefined,
    tag: tag.value,
    target: canTarget.value ? target.value : undefined,
    point: mode.value === 'manual' && aim.value ? xy(aim.value) : undefined,
  }
}
/** Отменяет старое вычисление, чтобы оно не могло опубликовать устаревшие результаты. */
const cancelBatch = () => {
  request.value?.abort()
  request.value = undefined
}
/** Удаляет результаты, связанные с предыдущей конфигурацией сравнения. */
const clearStatistics = () => {
  cancelBatch()
  results.value = []
  seriesStats.value = []
  statistics.value = undefined
}
watch([mode, tag, target, strength, aim, standard, comparison, details], clearStatistics)
watch([mode, tag], () => {
  aiming.value = false
  aim.value = undefined
  if (!canTarget.value) target.value = undefined
})
/** Очищает просмотр без изменения стартовых координат. */
const reset = () => {
  pitch.value?.pause()
  queue.value = false
  reports.value = []
  observations.value = []
  position.value = 0
  highlight.value = undefined
  message.value = ''
  clearStatistics()
}
watch(
  draft,
  () => {
    revision.value++
    reset()
  },
  { deep: true, flush: 'sync' },
)
/** Меняет исходную расстановку целиком и запоминает её для сброса. */
const open = (e: Episode) => {
  baseline.value = structuredClone(e)
  remember(e.players)
  draft.value = e
  if (SCENARIOS.some(id => e.id === id)) preset.value = e.id as Scenario
  selected.value = owner(e).id
  target.value = undefined
  aim.value = undefined
  aiming.value = false
  zoom.value = 100
}
/** Выбирает данные для демонстрации без зависимости алгоритма от личности. */
const choose = () => {
  const e = scenario(preset.value)
  const wide = ['wing', 'repeat', 'double'].includes(preset.value)
  const id =
    (wide
      ? available.value.find(s => s.playerId === 'player-vinicius-junior')?.id
      : comparison.value[0]) ?? available.value[0]?.id
  if (id && ['press', 'conflict', 'tired', 'wing', 'repeat', 'double'].includes(preset.value)) {
    replace(e.players[0], id, 'scenario', e.id)
  }
  open(e)
}
/** Формирует валидированную копию без реактивных прокси. */
const snapshot = () => parseScenario(JSON.stringify(draft.value))
/** Синхронизирует координаты владельца и мяча во время перетаскивания. */
const drag = (id: number, point: Point) => {
  const e = draft.value
  if (id) {
    const slot = e.players.find(p => p.id === id)
    if (slot) Object.assign(slot, point)
  }
  if (!id || id === e.ball.owner) Object.assign(e.ball, point)
}
/** Переносит владение на выбранный слот. */
const assign = () => {
  Object.assign(draft.value.ball, xy(player.value), {
    owner: player.value.id,
    team: player.value.team,
  })
  target.value = undefined
}
/** Создаёт правило для команды выбранного участника. */
const addRule = () => {
  const rules = draft.value.rules
  let index = 1
  while (rules.some(r => r.id === 'r' + index)) index++
  rules.push({ ...rule('r' + index, 'short'), team: player.value.team })
}
/** Добавляет независимый тестовый профиль. */
const add = (team: Team) => {
  if (draft.value.players.length >= 22) return
  const id = Math.max(...draft.value.players.map(p => p.id)) + 1
  const p = participant(id, [team, team ? 'CB' : 'CM', team ? 70 : 40, 34])
  rememberSlot(p)
  draft.value.players.push(p)
  selected.value = id
}
/** Удаляет адресные правила вместе с участником. */
const remove = () => {
  const e = draft.value
  if (e.players.length < 2) return
  e.players = e.players.filter(p => p.id !== selected.value)
  e.rules = e.rules.filter(r => r.scope !== selected.value)
  if (e.ball.owner === selected.value)
    Object.assign(e.ball, xy(e.players[0]), { owner: e.players[0].id, team: e.players[0].team })
  selected.value = owner(e).id
  target.value = undefined
}
/** Переключает просмотр между записанными циклами. */
const show = async (i: number, play = true) => {
  position.value = i
  selected.value = reports.value[i].start.id
  highlight.value = undefined
  await nextTick()
  if (play) pitch.value?.play(true)
}
/** Записывает обзор всех доступных наблюдателей до запуска просмотра без новых выборов в повторе. */
const captureObservers = (start: Episode, recorded: Report) => {
  const scene = { ...start, cycle: recorded.state.cycle }
  return new Map(
    scene.players.map(p => [
      p.id,
      p.id === recorded.start.id ? recorded.view : perceive(scene, structuredClone(p)),
    ]),
  )
}
/** Рассчитывает серию один раз, отдельно измеряя время вне ядра. */
const run = (continuation = false, play = true) => {
  if (blocked.value) return
  try {
    const prior = continuation ? reports.value.slice(0, position.value + 1) : []
    const e = prior.at(-1)?.state ?? snapshot()
    if (!canContinue(e)) throw new RangeError('finished')
    const control = command()
    const start = performance.now()
    const next = sequence(e, mode.value === 'auto' ? quantity.value : 1, control, details.value)
    elapsed.value = (performance.now() - start) / next.length
    observations.value = [
      ...observations.value.slice(0, prior.length),
      ...next.map((r, i) => captureObservers(next[i - 1]?.state ?? e, r)),
    ]
    reports.value = [...prior, ...next]
    queue.value = next.length > 1
    message.value = ''
    void show(prior.length, play)
  } catch (error) {
    message.value = error instanceof RangeError ? 'label.' + error.message : 'invalid'
  }
}
/** Обновляет командное владение только для владельца из стартовой расстановки. */
const transferTeam = () => {
  target.value = undefined
  if (player.value.id === draft.value.ball.owner) draft.value.ball.team = player.value.team
}
/** Переключает режим наведения и снимает прежнюю цель. */
const toggleAim = () => {
  aiming.value = !aiming.value
  aim.value = undefined
}
/** Фиксирует выбранную точку поля в метрах. */
const setAim = (point: Point) => {
  aim.value = point
  aiming.value = false
}
/** Увеличивает начальное значение и запускает независимый расчёт. */
const newSeed = () => {
  draft.value.seed = (draft.value.seed + 1) >>> 0
  run()
}
/** Выбирает один записанный цикл и останавливает автопереходы по серии. */
const playDecision = (i: number) => {
  queue.value = false
  void show(i)
}
/** Продолжает только уже рассчитанную автоматическую серию. */
const done = () => {
  if (queue.value && position.value + 1 < reports.value.length) void show(position.value + 1)
  else queue.value = false
}
/** Останавливает очередь и перемещает просмотр только по сохранённым кадрам. */
const seek = async (cycle: number, seconds: number) => {
  queue.value = false
  const index = reports.value.findIndex(r => r.state.cycle === cycle)
  if (index < 0) return
  if (index !== position.value) await show(index, false)
  pitch.value?.seek(seconds)
}
/** Применяет один seed, управление и значения временных правок ко всем срезам. */
const compare = () => {
  if (!canCompare.value) return
  try {
    clearStatistics()
    message.value = ''
    results.value = comparison.value.map(id => {
      const e = variant(snapshot(), id)
      try {
        return { start: owner(e), report: simulate(e, command(), details.value) }
      } catch (error) {
        if (error instanceof RangeError) return { start: owner(e), reason: error.message }
        throw error
      }
    })
  } catch {
    message.value = 'invalid'
  }
}
/** Выполняет отменяемую серию без кадров на зафиксированных копиях участников. */
const distribution = async (count: BatchSize) => {
  if (blocked.value) return
  cancelBatch()
  const controller = new AbortController()
  request.value = controller
  progress.value = 0
  statistics.value = undefined
  seriesStats.value = []
  message.value = ''
  try {
    const episodes = [
      snapshot(),
      ...results.value.map(row => variant(snapshot(), row.start.snapshot!)),
    ]
    const control = command()
    total.value = episodes.length * count
    const aggregate = []
    for (const [index, episode] of episodes.entries()) {
      const data = await batchAsync(episode, count, control, controller.signal, done => {
        progress.value = count * index + done
      })
      if (controller.signal.aborted) return
      aggregate.push(data)
    }
    statistics.value = aggregate[0]
    seriesStats.value = aggregate.slice(1)
  } catch {
    if (!controller.signal.aborted) message.value = 'invalid'
  } finally {
    if (request.value === controller) request.value = undefined
  }
}
/** Выгружает отдельный документ без изменения профиля и мира. */
const download = (diagnostics: boolean) => {
  try {
    const data = diagnostics
      ? {
          initial: snapshot(),
          control: command(),
          reports: reports.value,
          comparison: results.value,
          distributions: seriesStats.value,
          batch: statistics.value,
        }
      : snapshot()
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    )
    link.download = diagnostics ? 'decisions.json' : 'scenario.json'
    link.click()
    URL.revokeObjectURL(link.href)
  } catch {
    message.value = 'invalid'
  }
}
/** Проверяет файл до замены расстановки. */
const upload = async () => {
  const item = file.value?.files?.[0]
  if (!item) return
  try {
    if (item.size > 2000000) throw new RangeError()
    const imported = parseScenario(await item.text())
    if (imported.players.some(p => p.snapshot && !snapshots.value.some(s => s.id === p.snapshot)))
      throw new TypeError('snapshot')
    open(imported)
  } catch {
    message.value = 'invalid'
  }
  if (file.value) file.value.value = ''
}
/** Использует отдельную коллекцию транзакционного хранилища проекта. */
const persist = async (save: boolean) => {
  try {
    const key = slotName.value
    const store = 'decisionScenarios'
    if (save) {
      const json = JSON.stringify(snapshot())
      await runStorageTransaction([store], 'readwrite', tx => tx.objectStore(store).put(json, key))
      message.value = 'saved'
    } else {
      const json: unknown = await runStorageTransaction([store], 'readonly', tx =>
        tx.objectStore(store).get(key),
      )
      if (typeof json !== 'string') throw new TypeError()
      open(parseScenario(json))
    }
  } catch {
    message.value = 'invalid'
  }
}
/** Отменяет выбор цели и приостанавливает показ. */
const cancel = () => {
  help.value = false
  aiming.value = false
  aim.value = undefined
  queue.value = false
  pitch.value?.pause()
}
/** Делает один шаг даже из начального состояния. */
const step = async () => {
  if (!report.value) run(false, false)
  await nextTick()
  pitch.value?.step()
}
const bindings: Record<string, () => void> = {
  Space: () => (report.value ? pitch.value?.toggle() : run()),
  Enter: () => run(true),
  ArrowRight: () => void step(),
  KeyR: () => run(),
  KeyH: () => {
    help.value = !help.value
  },
  Escape: cancel,
  Delete: remove,
  KeyF: () => {
    zoom.value = 100
  },
}
const keys = new ShortcutRegistry(
  Object.entries(bindings).map(([key, action]) => ({
    code: key,
    action,
    category: 'Диагностика' as const,
    label: key,
    description: key,
  })),
)
/** Сохраняет штатную активацию сфокусированных кнопок. */
const onKey = (event: KeyboardEvent) => {
  if (
    !developer.value.showTools ||
    developer.value.decisionMode !== 'diagnostics' ||
    (event.target instanceof Element &&
      (event.target.closest('input,select,textarea') ||
        (event.target.closest('button,a,summary') &&
          ['Space', 'Enter', 'ArrowRight'].includes(event.code))))
  )
    return
  keys.dispatch(event, false)
}
let disposed = false
onMounted(async () => {
  document.addEventListener('keydown', onKey)
  if (!developer.value.showTools) return
  const ok = await loadCopies()
  if (disposed) return
  ready.value = true
  if (!reports.value.length && JSON.stringify(draft.value) === JSON.stringify(baseline.value))
    choose()
  if (!ok) message.value = 'storage'
})
onDeactivated(() => {
  queue.value = false
  pitch.value?.pause()
  cancelBatch()
})
onBeforeUnmount(() => {
  disposed = true
  cancelBatch()
  document.removeEventListener('keydown', onKey)
})
/** Копирует демонстрационное правило отдельно от константы ядра. */
const copyDemo = () => structuredClone(DEMO)
/** Восстанавливает все слоты исходного снимка. */
const restore = () => open(structuredClone(baseline.value))
/** Создаёт новую точку сброса для копии расстановки. */
const duplicate = () => {
  try {
    open(snapshot())
  } catch {
    message.value = 'invalid'
  }
}
</script>
<template>
  <section class="decision decision-tools">
    <header class="bar">
      <strong v-if="mixed" class="tw:text-amber-300" role="status">{{
        t('decision.mixed')
      }}</strong>
      <select v-model="preset" :aria-label="t('decision.scenario')" @change="choose">
        <option v-for="key in SCENARIOS" :key="key" :value="key">
          {{ t('decision.scenarios.' + key) }}
        </option>
      </select>
      <select v-model="mode" :aria-label="t('decision.mode')" @change="tag = 'pass'">
        <option v-for="key in ['auto', 'coach', 'manual']" :key="key" :value="key">
          {{ t('decision.label.' + key) }}
        </option>
      </select>
      <label
        ><DecisionHint :text="t('decision.hint.seed')">{{ t('decision.seed') }}</DecisionHint>
        <input
          v-model.number="draft.seed"
          type="number"
          min="0"
          max="4294967295"
          style="width: 8em"
          :aria-label="t('decision.seed')"
      /></label>
      <button class="active" :disabled="blocked" @click="run()">{{ t('decision.run') }}</button>
      <button :disabled="blocked || (report && !canContinue(report.state))" @click="run(true)">
        {{ t('decision.next') }}
      </button>
      <button @click="help = !help">{{ t('profile.help') }}</button>
      <span v-if="incompatible" role="alert" class="tw:text-amber-300">{{
        t('decision.chooseGlobal')
      }}</span>
      <span v-if="message" role="status" class="tw:text-amber-300">{{
        t('decision.' + message)
      }}</span>
    </header>
    <aside>
      <details open>
        <summary>{{ t('decision.player') }}</summary>
        <select v-model="selected" :aria-label="t('decision.player')">
          <option v-for="p in draft.players" :key="p.id" :value="p.id">
            {{ p.id }} · {{ identity(p) }}
          </option>
        </select>
        <select v-model="developer.globalSnapshots" :aria-label="t('decision.epochs')">
          <option :value="false">{{ t('decision.allSnapshots') }}</option>
          <option :value="true">{{ t('decision.globalSnapshots') }}</option>
        </select>
        <select
          :value="player.snapshot ?? ''"
          :aria-label="t('decision.replace')"
          @change="changeSnapshot(player, ($event.target as HTMLSelectElement).value)"
        >
          <option value="">{{ t('decision.test') }}</option>
          <option
            v-if="player.snapshot && !available.some(s => s.id === player.snapshot)"
            :value="player.snapshot"
            disabled
          >
            {{ identity(player) }}
          </option>
          <option v-for="s in available" :key="s.id" :value="s.id">{{ label(s) }}</option>
        </select>
        <strong v-if="player.snapshot" class="tw:my-1 tw:block">{{ identity(player) }}</strong>
        <select v-model="policy" :aria-label="t('decision.policy')">
          <option v-for="key in ['preserve', 'fresh', 'scenario']" :key="key" :value="key">
            {{ t('decision.label.' + key) }}
          </option>
        </select>
        <div class="bar">
          <select v-model="player.team" :aria-label="t('decision.team')" @change="transferTeam">
            <option :value="0">{{ t('decision.blue') }}</option>
            <option :value="1">{{ t('decision.red') }}</option>
          </select>
          <select v-model="player.position" :aria-label="t('decision.label.position')">
            <option v-for="key in RATED_POSITIONS" :key="key" :value="key">{{ code(key) }}</option>
          </select>
          <button :aria-pressed="draft.ball.owner === player.id" @click="assign">
            {{ t('decision.owner') }}
          </button>
          <button @click="remove">{{ t('decision.remove') }}</button>
        </div>

        <div class="bar">
          <button @click="add(0)">+ {{ t('decision.ally') }}</button>
          <button @click="add(1)">+ {{ t('decision.rival') }}</button>
        </div>
      </details>
      <details open>
        <summary>{{ t('decision.spatial') }}</summary>
        <label v-for="key in controls" :key="key" class="metric">
          <DecisionHint :text="t('decision.hint.' + key)">{{
            t('decision.label.' + key)
          }}</DecisionHint>
          <input
            v-model.number="player[key]"
            type="range"
            min="0"
            :max="key === 'speed' ? 10 : 360"
            :step="key === 'speed' ? 0.1 : 1"
            :aria-label="t('decision.label.' + key)"
          />
          {{ player[key] }}
        </label>
      </details>
      <details open>
        <summary>{{ t('decision.context') }}</summary>
        <div class="bar">
          <label
            >{{ t('decision.score') }}
            <input v-model.number="draft.score[0]" type="number" min="0" max="99"
          /></label>
          –
          <input
            v-model.number="draft.score[1]"
            :aria-label="t('decision.rival')"
            type="number"
            min="0"
            max="99"
          />
          <button @click="draft.direction = draft.direction[0] === 1 ? [-1, 1] : [1, -1]">
            ⇄ {{ t('decision.attack') }}
          </button>
        </div>
        <select v-model="draft.phase" :aria-label="t('decision.phase')">
          <option v-for="key in PHASES" :key="key" :value="key">
            {{ t('decision.label.' + key) }}
          </option>
        </select>
        <label v-for="key in fields" :key="key" class="metric">
          <DecisionHint :text="t('decision.hint.' + key)">{{
            t('decision.label.' + key)
          }}</DecisionHint>
          <input
            v-model.number="draft[key]"
            type="number"
            :aria-label="t('decision.label.' + key)"
            min="0"
            :max="key === 'minute' ? 130 : 100"
            step="0.1"
          />
        </label>
      </details>
      <details>
        <summary>{{ t('decision.advanced') }}</summary>
        <label v-for="key in advanced" :key="key" class="metric">
          <DecisionHint :text="t('decision.hint.' + key)">{{
            t('decision.label.' + key)
          }}</DecisionHint>
          <input
            v-model.number="draft[key]"
            :aria-label="t('decision.label.' + key)"
            type="number"
            step="0.05"
            :min="key === 'before' ? 0 : key === 'sight' ? 0.4 : 0.25"
            :max="key === 'before' ? 5 : key === 'sight' ? 1.5 : 2"
          />
        </label>
        <label class="metric">
          <DecisionHint :text="t('decision.hint.incomingSpeed')">{{
            t('decision.ballSpeed')
          }}</DecisionHint>
          <input
            v-model.number="draft.ball.speed"
            :aria-label="t('decision.ballSpeed')"
            type="number"
            min="0"
            max="45"
          />
        </label>
        <label v-if="mode !== 'auto'"
          ><input v-model="standard" type="checkbox" />
          <DecisionHint :text="t('decision.hint.standard')">{{
            t('decision.standardOnly')
          }}</DecisionHint></label
        >
        <TemporaryProfile
          :current="player"
          :original="originals.get(player.id) ?? player"
          @edit="edit(player, $event)"
          @reset="edit(player)"
        />
      </details>
      <details :open="preset === 'conflict'">
        <summary>{{ t('decision.label.rules') }}</summary>
        <div v-for="(r, i) in draft.rules" :key="r.id" class="bar">
          <label><input v-model="r.active" type="checkbox" /> {{ r.id }}</label>
          <select v-model="r.prefer" :aria-label="t('decision.label.action')">
            <option v-for="key in TAGS" :key="key" :value="key">
              {{ t('decision.label.' + key) }}
            </option>
          </select>
          <select v-model="r.strength" :aria-label="t('decision.strength')">
            <option v-for="(_, key) in STRENGTH" :key="key" :value="key">
              {{ t('decision.label.' + key) }}
            </option>
          </select>
          <label
            >{{ t('decision.priority') }}
            <input v-model.number="r.priority" type="number" min="0" max="100"
          /></label>
          <button :aria-label="t('decision.remove')" @click="draft.rules.splice(i, 1)">×</button>
          <details class="tw:w-full">
            <summary>{{ t('decision.ruleDetails') }}</summary>
            <label class="metric"
              >{{ t('decision.team') }}
              <select v-model="r.team">
                <option :value="0">{{ t('decision.blue') }}</option>
                <option :value="1">{{ t('decision.red') }}</option>
              </select>
            </label>
            <label class="metric"
              >{{ t('decision.scope') }}
              <select v-model="r.scope">
                <option value="team">{{ t('decision.team') }}</option>
                <option v-for="group in ['DF', 'MF', 'FW']" :key="group" :value="group">
                  {{ t('decision.label.' + group) }}
                </option>
                <option v-for="key in RATED_POSITIONS" :key="key" :value="key">
                  {{ code(key) }}
                </option>
                <option
                  v-for="p in draft.players.filter(p => p.team === r.team)"
                  :key="p.id"
                  :value="p.id"
                >
                  {{ p.id }} · {{ names[p.id] }}
                </option>
              </select>
            </label>
            <label class="metric"
              >{{ t('decision.phase') }}
              <select v-model="r.phase">
                <option :value="undefined">{{ t('decision.anyPhase') }}</option>
                <option v-for="phase in PHASES" :key="phase" :value="phase">
                  {{ t('decision.label.' + phase) }}
                </option>
              </select>
            </label>
            <label class="metric"
              >{{ t('decision.trigger') }}
              <select v-model="r.trigger">
                <option value="receive">{{ t('decision.label.receive') }}</option>
                <option value="decision">{{ t('decision.label.DECISION_STARTED') }}</option>
              </select>
            </label>
            <label class="metric"
              >{{ t('decision.label.target') }}
              <select v-model="r.target">
                <option :value="undefined">{{ t('decision.any') }}</option>
                <option v-for="key in RATED_POSITIONS" :key="key" :value="key">
                  {{ code(key) }}
                </option>
              </select>
            </label>
            <label v-for="key in ['otherwise', 'fallback'] as const" :key="key" class="metric">
              <DecisionHint :text="t('decision.hint.' + key)">{{
                t('decision.label.' + key)
              }}</DecisionHint>
              <select
                v-model="r[key]"
                :aria-label="t('decision.label.' + key)"
                :disabled="key === 'otherwise' && !r.condition"
              >
                <option :value="undefined">—</option>
                <option v-for="action in TAGS" :key="action" :value="action">
                  {{ t('decision.label.' + action) }}
                </option>
              </select>
            </label>
          </details>
        </div>
        <button :disabled="draft.rules.length >= 16" @click="addRule">
          + {{ t('decision.label.rules') }}
        </button>
        <button
          :disabled="draft.rules.length >= 16 || draft.rules.some(r => r.id === DEMO.id)"
          @click="draft.rules.push(copyDemo())"
        >
          + {{ t('decision.demo') }}
        </button>
      </details>
      <details>
        <summary>{{ t('decision.storageTitle') }}</summary>
        <div class="bar">
          <input v-model="slotName" :aria-label="t('decision.slot')" maxlength="40" />
          <button @click="persist(true)">{{ t('decision.save') }}</button>
          <button @click="persist(false)">{{ t('decision.load') }}</button>
          <button @click="duplicate">{{ t('decision.duplicate') }}</button>
          <button @click="download(false)">{{ t('decision.export') }}</button>
          <button @click="file?.click()">{{ t('decision.import') }}</button>
          <input ref="file" hidden type="file" accept=".json" @change="upload" />
          <button @click="download(true)">{{ t('decision.diagnostics') }}</button>
        </div>
      </details>
      <button @click="restore()">{{ t('decision.reset') }}</button>
    </aside>
    <main>
      <div class="bar">
        <template v-if="mode !== 'auto'">
          <select v-model="tag" :aria-label="t('decision.label.action')">
            <option v-for="key in TAGS" :key="key" :value="key">
              {{ t('decision.label.' + key) }}
            </option>
          </select>
          <select v-if="mode === 'coach'" v-model="strength" :aria-label="t('decision.strength')">
            <option v-for="(_, key) in STRENGTH" :key="key" :value="key">
              {{ t('decision.label.' + key) }}
            </option>
          </select>
          <select v-if="canTarget" v-model="target" :aria-label="t('decision.label.target')">
            <option :value="undefined">{{ t('decision.any') }}</option>
            <option v-for="p in receivers" :key="p.id" :value="p.id">
              {{ p.id }} · {{ names[p.id] }}
            </option>
          </select>
          <button v-if="mode === 'manual'" :class="{ active: aiming }" @click="toggleAim">
            {{ t('decision.aim') }}
          </button>
        </template>
        <label v-else
          >{{ t('decision.series') }}
          <select v-model.number="quantity">
            <option v-for="n in CONFIG.maxActions" :key="n">{{ n }}</option>
          </select>
        </label>
        <label><input v-model="eyes" type="checkbox" /> {{ t('decision.eyes') }}</label>
        <label><input v-model="details" type="checkbox" /> {{ t('decision.diagnostics') }}</label>
        <button :aria-label="t('decision.zoomOut')" @click="zoom = Math.max(100, zoom - 25)">
          −
        </button>
        <button :aria-label="t('decision.fit')" :title="t('decision.fit')" @click="zoom = 100">
          {{ zoom }}%
        </button>
        <button :aria-label="t('decision.zoomIn')" @click="zoom = Math.min(250, zoom + 25)">
          +
        </button>
      </div>
      <DecisionPitch
        ref="pitch"
        :source="source"
        :report="report"
        :observer="selected"
        :vision="view"
        :names="names"
        :highlight="highlight"
        :layers="layers"
        :eyes="eyes"
        :zoom="zoom"
        :speed="speed"
        :aiming="aiming"
        :aim="aim"
        :target="mode !== 'auto' ? target : undefined"
        @drag="drag"
        @select="selected = $event"
        @aim="setAim"
        @done="done"
      />
      <div>
        <div class="bar">
          <button @click="report ? pitch?.toggle() : run()">{{ t('decision.pause') }}</button>
          <button @click="step">{{ t('decision.step') }}</button>
          <button :disabled="!report" @click="pitch?.play(true)">{{ t('decision.replay') }}</button>
          <select v-model="speed" :aria-label="t('decision.playSpeed')">
            <option v-for="n in [0.25, 0.5, 1, 2, 4]" :key="n" :value="n">{{ n }}×</option>
          </select>
          <button @click="newSeed">
            {{ t('decision.newSeed') }}
          </button>
          <button @click="reset">{{ t('decision.edit') }}</button>
        </div>
        <div class="bar">
          <button
            v-for="(r, i) in reports"
            :key="i"
            :class="{ active: i === position }"
            @click="playDecision(i)"
          >
            {{ i + 1 }} ·
            {{
              r.decided
                ? t('decision.label.' + r.decision.chosen.action)
                : t('decision.totals.undecided')
            }}
          </button>
        </div>
        <DecisionEvents
          v-if="report"
          :reports="reports"
          :names="commentary"
          :selected="selected"
          @seek="seek"
        />
        <div v-else class="log">{{ t('decision.tip') }}</div>
      </div>
    </main>
    <aside>
      <details>
        <summary>{{ t('decision.layers') }}</summary>
        <div class="tw:grid tw:grid-cols-2 tw:gap-1">
          <label v-for="key in layerKeys" :key="key"
            ><input v-model="layers" type="checkbox" :value="key" />
            {{ key === 'actual' ? t('decision.actualPath') : t('decision.label.' + key) }}</label
          >
        </div>
        <small>{{ t('decision.legend') }}</small>
      </details>
      <details open>
        <summary>{{ t('decision.analysis') }}</summary>
        <DecisionAnalysis
          v-if="report"
          :report="report"
          :names="names"
          :identity="identity(report.start)"
          :selected="highlight"
          @select="highlight = $event"
        />
        <p v-else>{{ t('decision.tip') }}</p>
      </details>
      <details>
        <summary>{{ t('decision.compare') }}</summary>
        <small>{{ t('decision.compareHint', { count: edits.length }) }}</small>
        <select v-model="comparison" multiple size="6" :aria-label="t('decision.compare')">
          <option v-for="s in available" :key="s.id" :value="s.id">{{ label(s) }}</option>
        </select>
        <button :disabled="!canCompare" @click="compare">{{ t('decision.compare') }}</button>
        <details v-for="(row, i) in results" :key="row.start.snapshot">
          <summary>
            {{ identity(row.start) }} ·
            {{
              row.report && !row.report.decided
                ? t('decision.totals.undecided')
                : t('decision.label.' + (row.report?.decision.chosen.action ?? 'unavailable'))
            }}
          </summary>
          <template v-if="row.report">
            {{ t('decision.label.options') }} · {{ row.report.decision.options.length }} ·
            <template v-if="row.report.decided">
              {{ row.report.view.time.toFixed(2) }} {{ t('decision.sec') }} ·
              {{ t('decision.label.risk') }}
              {{ (100 * row.report.decision.chosen.risk).toFixed(1) }} ·
            </template>
            {{ t('decision.label.' + row.report.execution.result) }}
            <div v-for="o in row.report.decision.options" :key="o.id">
              {{ t('decision.label.' + o.action) }} {{ names[o.target ?? -1] }} ·
              {{ (o.probability * 100).toFixed(1) }}%
            </div>
          </template>
          <p v-else>{{ t('decision.label.' + row.reason) }}</p>
          <DecisionBatch v-if="seriesStats[i]" :data="seriesStats[i]" />
        </details>
      </details>
      <details>
        <summary>{{ t('decision.batch') }}</summary>
        <div class="bar">
          <button
            v-for="n in BATCH_SIZES"
            :key="n"
            :disabled="blocked || !!request"
            @click="distribution(n)"
          >
            {{ n }}
          </button>
        </div>
        <div v-if="request" class="bar">
          <progress :value="progress" :max="total" /> {{ progress }} / {{ total }}
          <button @click="cancelBatch">{{ t('decision.cancel') }}</button>
        </div>
        <DecisionBatch v-if="statistics" :data="statistics" />
      </details>
      <small v-if="report">{{
        t('decision.stats', {
          ms: elapsed.toFixed(2),
          step: (elapsed / report.frames.length).toFixed(3),
          players: draft.players.length,
          options: report.decision.options.length,
          events: report.state.events.length,
        })
      }}</small>
    </aside>
    <div v-if="help" class="help">
      <button class="tw:float-right" :aria-label="t('profile.help')" @click="help = false">
        ×
      </button>
      <h2>{{ t('decision.title') }}</h2>
      <p>{{ t('decision.help') }}</p>
      <p>{{ t('decision.tip') }}</p>
    </div>
  </section>
</template>
