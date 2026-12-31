<script setup lang="ts">
/** Объединяет редактор начального снимка, управление серией и независимый просмотр. */
import { storeToRefs } from 'pinia'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AttributeValue from '@/components/football/attributes/AttributeValue.vue'
import FootballLayout from '@/components/layout/FootballLayout.vue'
import DecisionAnalysis from '@/views/football/DecisionAnalysis.vue'
import DecisionPitch from '@/views/football/DecisionPitch.vue'

import { usePositionLabels } from '@/composables/usePositionLabels'
import { useDatabaseStore } from '@/stores/football/database'
import { useSettingsStore } from '@/stores/settings'

import { ATTRIBUTE_IDS, getAttribute, setAttribute, STATE_IDS } from '@/football/domain/attributes'
import { RATED_POSITIONS } from '@/football/domain/ratings/positions'
import { runStorageTransaction } from '@/football/infrastructure/persistence/indexedDb'
import { loadProfile } from '@/football/infrastructure/playerProfiles'
import { batch, canContinue, sequence, simulate } from '@/football/simulation/engine'
import { parseScenario } from '@/football/simulation/format'
import { xy } from '@/football/simulation/geometry'
import { ACTIONS, CONFIG, owner, PHASES, STRENGTH, TAGS } from '@/football/simulation/model'
import { perceive } from '@/football/simulation/perception'
import { DEMO, participant, rule, scenario, SCENARIOS, substitute } from '@/football/simulation/scenarios'
import { ShortcutRegistry } from '@/game/core/Shortcuts'

import type { PlayerSnapshot } from '@/football/domain/history'
import type { Report } from '@/football/simulation/engine'
import type { Control, Episode, Participant, Point, Team } from '@/football/simulation/model'
import type { Scenario } from '@/football/simulation/scenarios'

import '@/views/football/decision.css'

const { t } = useI18n()
const code = usePositionLabels()
const database = useDatabaseStore()
const { db } = storeToRefs(database)
const { developer } = storeToRefs(useSettingsStore())
const preset = ref<Scenario>('press')
const draft = ref<Episode>(scenario('press'))
const baseline = shallowRef<Episode>(structuredClone(toRaw(draft.value)))
const reports = shallowRef<Report[]>([])
const position = ref(0)
const report = computed(() => reports.value[position.value])
const pitch = ref<InstanceType<typeof DecisionPitch>>()
const selected = ref(1)
const player = computed(() => draft.value.players.find(p => p.id === selected.value) ?? draft.value.players[0])
const source = computed(() => reports.value[position.value-1]?.state ?? draft.value)
const revision = ref(0)
const view = computed(() => {
  if (report.value?.start.id === selected.value) return report.value.view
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
const receivers = computed(() => {
  const players = draft.value.players
  const owners = players.filter(p => p.id === draft.value.ball.owner || p.id === report.value?.state.ball.owner)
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
const attribute = ref<(typeof ATTRIBUTE_IDS)[number]>('scanning')
const stateKey = ref<(typeof STATE_IDS)[number]>('energy')
const layers = ref(['body','selected','actual','safe','risky','closed'])
const layerKeys = ['central','peripheral','memory','gaze','body','movement','pressure','safe','risky','closed','allies','rivals','intercept','room','selected','actual','expected']
const controls = ['body','gaze','heading','speed'] as const
const fields = ['minute','importance','risk','before','sight','pressing'] as const
const snapshots = computed(() => db.value?.data.playerSnapshots ?? [])
const comparison = ref<string[]>([])
const results = shallowRef<Report[]>([])
const seriesStats = shallowRef<ReturnType<typeof batch>[]>([])
const statistics = shallowRef<ReturnType<typeof batch>>()
const slotName = ref('1')
const file = ref<HTMLInputElement>()
const queue = ref(false)
const copies = new Map<string, NonNullable<Awaited<ReturnType<typeof loadProfile>>>>()
/** Находит сведения об игроке и клубе строго на дату среза. */
const label = (s: PlayerSnapshot) => {
  const name = db.value?.getPlayerById(s.playerId)?.displayName
  const club = db.value?.getPlayerClubAtDate(s.playerId,s.effectiveFrom)?.name
  return [name, s.effectiveFrom, club].filter(Boolean).join(' · ')
}
/** Показывает тестовую метку для слотов без исторической записи. */
const identity = (p: Participant) => {
  const s = snapshots.value.find(q => q.id === p.snapshot)
  return s ? label(s) : t('decision.test') + ' ' + p.id + ' · ' + code(p.position)
}
const names = computed(() => Object.fromEntries(draft.value.players.map(p => {
  const s = snapshots.value.find(q => q.id === p.snapshot)
  return [p.id, s ? db.value?.getPlayerById(s.playerId)?.lastName ?? code(p.position) : code(p.position)]
})))
/** Очищает просмотр без изменения стартовых координат. */
const reset = () => {
  pitch.value?.pause()
  queue.value = false
  reports.value = []
  position.value = 0
  highlight.value = undefined
  message.value = ''
  results.value = []
  seriesStats.value = []
  statistics.value = undefined
}
watch(draft, () => {
  revision.value++
  reset()
}, { deep: true, flush: 'sync' })
/** Применяет пользовательскую копию только к соответствующему участнику. */
const replace = (p: Participant, id?: string) => {
  const s = snapshots.value.find(q => q.id === id)
  if (!s) {
    const test = participant(p.id,[p.team,p.position,p.x,p.y])
    Object.assign(p,{ snapshot: undefined, state: test.state, profile: test.profile, foot: test.foot })
    return
  }
  substitute(p,s)
  const copy = copies.get(s.id)
  if (copy) Object.assign(p, { profile: structuredClone(copy.profile), state: structuredClone(copy.currentState) })
}
/** Меняет исходную расстановку целиком и запоминает её для сброса. */
const open = (e: Episode) => {
  baseline.value = structuredClone(e)
  draft.value = e
  selected.value = owner(e).id
  target.value = undefined
  aim.value = undefined
  aiming.value = false
  zoom.value = 100
}
/** Выбирает данные для демонстрации без зависимости алгоритма от личности. */
const choose = () => {
  const e = scenario(preset.value)
  const id = preset.value === 'wing' || preset.value === 'repeat' ?
    snapshots.value.find(s => s.playerId.includes('vinicius'))?.id : comparison.value[0]
  if (id && ['press','conflict','tired','wing','repeat'].includes(preset.value)) {
    const state = e.players[0].state
    replace(e.players[0],id)
    if (preset.value === 'tired' || preset.value === 'repeat') e.players[0].state = state
  }
  open(e)
}
/** Формирует валидированную копию без реактивных прокси. */
const snapshot = () => parseScenario(JSON.stringify(draft.value))
/** Синхронизирует координаты владельца и мяча во время перетаскивания. */
const drag = (id: number, point: Point) => {
  const e = draft.value
  if (id) Object.assign(player.value, point)
  if (!id || id === e.ball.owner) Object.assign(e.ball,point)
}
/** Переносит владение на выбранный слот. */
const assign = () => {
  Object.assign(draft.value.ball, xy(player.value), { owner: player.value.id })
  target.value = undefined
}
/** Создаёт правило для команды выбранного участника. */
const addRule = () => {
  const rules = draft.value.rules
  let index = 1
  while (rules.some(r => r.id === 'r' + index)) index++
  rules.push({ ...rule('r' + index,'short'), team: player.value.team })
}
/** Добавляет независимый тестовый профиль. */
const add = (team: Team) => {
  if (draft.value.players.length >= 22) return
  const id = Math.max(...draft.value.players.map(p => p.id)) + 1
  draft.value.players.push(participant(id,[team,team ? 'CB' : 'CM',team ? 70 : 40,34]))
  selected.value = id
}
/** Удаляет адресные правила вместе с участником. */
const remove = () => {
  const e = draft.value
  if (e.players.length < 2) return
  e.players = e.players.filter(p => p.id !== selected.value)
  e.rules = e.rules.filter(r => r.scope !== selected.value)
  if (e.ball.owner === selected.value) Object.assign(e.ball, xy(e.players[0]), { owner: e.players[0].id })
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
/** Рассчитывает серию один раз, отдельно измеряя время вне ядра. */
const run = (continuation = false, play = true) => {
  try {
    const prior = continuation ? reports.value.slice(0,position.value+1) : []
    const e = prior.at(-1)?.state ?? snapshot()
    if (!canContinue(e)) throw new RangeError('finished')
    const control: Control = mode.value === 'auto' ? { mode: 'auto' } :
      { mode: mode.value, tag: tag.value, target: tag.value === 'pass' && target.value !== e.ball.owner ? target.value : undefined,
        point: mode.value === 'manual' && aim.value ? xy(aim.value) : undefined }
    const start = performance.now()
    const next = sequence(e, mode.value === 'auto' ? quantity.value : 1, control, details.value)
    elapsed.value = (performance.now() - start) / next.length
    reports.value = [...prior,...next]
    queue.value = next.length > 1
    message.value = ''
    void show(prior.length,play)
  } catch (error) {
    message.value = error instanceof RangeError ? 'unavailable' : 'invalid'
  }
}
/** Продолжает только уже рассчитанную автоматическую серию. */
const done = () => {
  if (queue.value && position.value + 1 < reports.value.length) void show(position.value + 1)
  else queue.value = false
}
/** Применяет один seed и одинаковую расстановку ко всем срезам. */
const compare = () => {
  try {
    seriesStats.value = []
    results.value = comparison.value.slice(0,4).map(id => {
      const e = snapshot()
      replace(owner(e),id)
      return simulate(e)
    })
  } catch { message.value = 'invalid' }
}
/** Запускает явный пакетный запрос разработчика. */
const distribution = (count: 10 | 50 | 100) => {
  try {
    statistics.value = batch(snapshot(),count)
    seriesStats.value = results.value.map(r => {
      const e = snapshot()
      replace(owner(e),r.start.snapshot)
      return batch(e,count)
    })
  }
  catch { message.value = 'invalid' }
}
/** Выгружает отдельный документ без изменения профиля и мира. */
const download = (diagnostics: boolean) => {
  try {
    const data = diagnostics ? { initial: snapshot(), reports: reports.value, comparison: results.value,
      distributions: seriesStats.value, batch: statistics.value } : snapshot()
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{ type: 'application/json' }))
    link.download = diagnostics ? 'decisions.json' : 'scenario.json'
    link.click()
    URL.revokeObjectURL(link.href)
  } catch { message.value = 'invalid' }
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
  } catch { message.value = 'invalid' }
  if (file.value) file.value.value = ''
}
/** Использует отдельную коллекцию транзакционного хранилища проекта. */
const persist = async (save: boolean) => {
  try {
    const key = slotName.value
    const store = 'decisionScenarios'
    if (save) {
      const json = JSON.stringify(snapshot())
      await runStorageTransaction([store],'readwrite',tx => tx.objectStore(store).put(json,key))
      message.value = 'saved'
    } else {
      const json: unknown = await runStorageTransaction([store],'readonly',tx => tx.objectStore(store).get(key))
      if (typeof json !== 'string') throw new TypeError()
      open(parseScenario(json))
    }
  } catch { message.value = 'invalid' }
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
  if (!report.value) run(false,false)
  await nextTick()
  pitch.value?.step()
}
const bindings: Record<string, () => void> = {
  Space: () => report.value ? pitch.value?.toggle() : run(),
  Enter: () => run(true), ArrowRight: () => void step(), KeyR: () => run(),
  KeyH: () => { help.value = !help.value }, Escape: cancel, Delete: remove,
  KeyF: () => { zoom.value = 100 },
}
const keys = new ShortcutRegistry(Object.entries(bindings).map(([key,action]) => ({
  code: key, action, category: 'Диагностика' as const, label: key, description: key,
})))
/** Сохраняет штатную активацию сфокусированных кнопок. */
const onKey = (event: KeyboardEvent) => {
  if (!developer.value.showTools || (event.target instanceof Element &&
    (event.target.closest('input,select,textarea') ||
      (event.target.closest('button,a,summary') && ['Space','Enter','ArrowRight'].includes(event.code))))) return
  keys.dispatch(event,false)
}
let disposed = false
onMounted(async () => {
  document.addEventListener('keydown',onKey)
  if (!developer.value.showTools) return
  await database.load()
  const trio = ['player-luka-modric','player-toni-kroos','player-casemiro']
  comparison.value = trio.flatMap(id => snapshots.value.filter(s => s.playerId === id &&
    s.effectiveFrom === '2018-05-26').map(s => s.id))
  await Promise.all(snapshots.value.map(async s => {
    try {
      const copy = await loadProfile(s.id)
      if (copy) copies.set(s.id,copy)
    } catch { message.value = 'storage' }
  }))
  if (!disposed && !reports.value.length && draft.value.id === 'press' &&
    !owner(draft.value).snapshot && JSON.stringify(draft.value) === JSON.stringify(baseline.value)) choose()
})
onBeforeUnmount(() => {
  disposed = true
  document.removeEventListener('keydown',onKey)
})
/** Копирует демонстрационное правило отдельно от константы ядра. */
const copyDemo = () => structuredClone(DEMO)
/** Восстанавливает все слоты исходного снимка. */
const restore = () => open(structuredClone(baseline.value))
/** Создаёт новую точку сброса для копии расстановки. */
const duplicate = () => {
  try { open(snapshot()) }
  catch { message.value = 'invalid' }
}
</script>
<template>
  <FootballLayout active="validation" @help="help = !help" @search="$router.push({name:'football-players'})">
    <p v-if="!developer.showTools">{{ t('decision.disabled') }}</p>
    <section v-else class="decision">
      <header class="bar">
        <h2>{{ t('decision.title') }}</h2>
        <select v-model="preset" :aria-label="t('decision.scenario')" @change="choose">
          <option v-for="key in SCENARIOS" :key="key" :value="key">{{ t('decision.scenarios.'+key) }}</option>
        </select>
        <select v-model="mode" :aria-label="t('decision.mode')" @change="tag='pass'">
          <option v-for="key in ['auto','coach','manual']" :key="key" :value="key">{{ t('decision.label.'+key) }}</option>
        </select>
        <label>{{ t('decision.seed') }} <input v-model.number="draft.seed" type="number" min="0" max="4294967295" style="width:8em" /></label>
        <button class="active" @click="run()">{{ t('decision.run') }}</button>
        <button @click="run(true)">{{ t('decision.next') }}</button>
        <button @click="help = !help">{{ t('profile.help') }}</button>
        <span v-if="message" role="status" class="tw:text-amber-300">{{ t('decision.'+message) }}</span>
      </header>
      <aside>
        <details open>
          <summary>{{ t('decision.player') }}</summary>
          <select v-model="selected" :aria-label="t('decision.player')">
            <option v-for="p in draft.players" :key="p.id" :value="p.id">{{ p.id }} · {{ identity(p) }}</option>
          </select>
          <select :value="player.snapshot ?? ''" :aria-label="t('decision.replace')" @change="replace(player,($event.target as HTMLSelectElement).value)">
            <option value="">{{ t('decision.test') }}</option>
            <option v-for="s in snapshots" :key="s.id" :value="s.id">{{ label(s) }}</option>
          </select>
          <div class="bar">
            <select v-model="player.position" :aria-label="t('decision.label.position')">
              <option v-for="key in RATED_POSITIONS" :key="key" :value="key">{{ code(key) }}</option>
            </select>
            <button @click="assign">{{ t('decision.owner') }}</button>
            <button @click="remove">{{ t('decision.remove') }}</button>
          </div>
          <label v-for="key in controls" :key="key" class="metric">
            {{ t('decision.label.'+key) }} <input v-model.number="player[key]" type="range" min="0" :max="key === 'speed' ? 10 : 360" :step="key === 'speed' ? .1 : 1" /> {{ player[key] }}
          </label>
          <div class="bar">
            <button @click="add(0)">+ {{ t('decision.ally') }}</button>
            <button @click="add(1)">+ {{ t('decision.rival') }}</button>
          </div>
        </details>
        <details open>
          <summary>{{ t('decision.context') }}</summary>
          <div class="bar">
            <label>{{ t('decision.score') }} <input v-model.number="draft.score[0]" type="number" min="0" max="99" /></label> –
            <input v-model.number="draft.score[1]" :aria-label="t('decision.rival')" type="number" min="0" max="99" />
            <button @click="draft.direction = draft.direction[0] === 1 ? [-1,1] : [1,-1]">⇄ {{ t('decision.attack') }}</button>
          </div>
          <select v-model="draft.phase" :aria-label="t('decision.phase')">
            <option v-for="key in PHASES" :key="key" :value="key">{{ t('decision.label.'+key) }}</option>
          </select>
          <label v-for="key in fields" :key="key" class="metric">
            {{ t('decision.label.'+key) }} <input v-model.number="draft[key]" type="number" step="0.1" />
          </label>
          <label class="metric">{{ t('decision.ballSpeed') }}<input v-model.number="draft.ball.speed" type="number" min="0" max="45" /></label>
        </details>
        <details>
          <summary>{{ t('decision.attributes') }}</summary>
          <select v-model="attribute" :aria-label="t('decision.attributes')">
            <option v-for="id in ATTRIBUTE_IDS" :key="id" :value="id">{{ t('attributes.labels.'+id) }}</option>
          </select>
          <AttributeValue :label="t('attributes.labels.'+attribute)" :description="t('attributes.descriptions.'+attribute)"
            :value="getAttribute(player.profile,attribute)" @change="setAttribute(player.profile,attribute,$event,'MANUAL')"
            @reset="replace(player,player.snapshot)" />
          <select v-model="stateKey" :aria-label="t('decision.state')">
            <option v-for="id in STATE_IDS" :key="id" :value="id">{{ t('attributes.labels.'+id) }}</option>
          </select>
          <AttributeValue :label="t('attributes.labels.'+stateKey)" :description="t('attributes.labels.'+stateKey)" :min="0"
            :value="player.state[stateKey]" @change="player.state[stateKey]=$event" @reset="player.state[stateKey]=baseline.players.find(p=>p.id===player.id)?.state[stateKey] ?? 50" />
          <button @click="replace(player,player.snapshot)">{{ t('decision.restore') }}</button>
        </details>
        <details :open="preset === 'conflict'">
          <summary>{{ t('decision.label.rules') }}</summary>
          <div v-for="(r,i) in draft.rules" :key="r.id" class="bar">
            <input v-model="r.active" type="checkbox" :aria-label="r.id" />
            <select v-model="r.prefer" :aria-label="t('decision.label.action')">
              <option v-for="key in TAGS" :key="key" :value="key">{{ t('decision.label.'+key) }}</option>
            </select>
            <select v-model="r.strength" :aria-label="t('decision.strength')">
              <option v-for="(_,key) in STRENGTH" :key="key" :value="key">{{ t('decision.label.'+key) }}</option>
            </select>
            <label>{{ t('decision.priority') }} <input v-model.number="r.priority" type="number" min="0" max="100" /></label>
            <button :aria-label="t('decision.remove')" @click="draft.rules.splice(i,1)">×</button>
          </div>
          <button :disabled="draft.rules.length >= 16" @click="addRule">+ {{ t('decision.label.rules') }}</button>
          <button :disabled="draft.rules.some(r=>r.id===DEMO.id)" @click="draft.rules.push(copyDemo())">+ {{ t('decision.demo') }}</button>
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
              <option v-for="key in mode === 'coach' ? TAGS : ACTIONS" :key="key" :value="key">{{ t('decision.label.'+key) }}</option>
            </select>
            <select v-if="tag === 'pass'" v-model="target" :aria-label="t('decision.label.target')">
              <option :value="undefined">{{ t('decision.any') }}</option>
              <option v-for="p in receivers" :key="p.id" :value="p.id">{{ p.id }} · {{ names[p.id] }}</option>
            </select>
            <button v-if="mode === 'manual'" :class="{active:aiming}" @click="aiming=!aiming;aim=undefined">{{ t('decision.aim') }}</button>
          </template>
          <label v-else>{{ t('decision.series') }}
            <select v-model.number="quantity"><option v-for="n in CONFIG.maxActions" :key="n">{{ n }}</option></select>
          </label>
          <label><input v-model="eyes" type="checkbox" /> {{ t('decision.eyes') }}</label>
          <label><input v-model="details" type="checkbox" /> {{ t('decision.diagnostics') }}</label>
          <button @click="zoom=Math.max(100,zoom-25)">−</button>
          <button @click="zoom=100">{{ zoom }}%</button>
          <button @click="zoom=Math.min(250,zoom+25)">+</button>
        </div>
        <DecisionPitch ref="pitch" :source="source" :report="report" :observer="selected" :vision="view"
          :names="names" :highlight="highlight" :layers="layers" :eyes="eyes" :zoom="zoom" :speed="speed"
          :aiming="aiming" :aim="aim" @drag="drag" @select="selected=$event" @aim="aim=$event;aiming=false" @done="done" />
        <div>
          <div class="bar">
            <button @click="report ? pitch?.toggle() : run()">{{ t('decision.pause') }}</button>
            <button @click="step">{{ t('decision.step') }}</button>
            <button :disabled="!report" @click="pitch?.play(true)">{{ t('decision.replay') }}</button>
            <select v-model="speed" :aria-label="t('decision.playSpeed')"><option v-for="n in [.25,.5,1,2,4]" :key="n" :value="n">{{ n }}×</option></select>
            <button @click="draft.seed=(draft.seed+1)>>>0;run()">{{ t('decision.newSeed') }}</button>
            <button @click="reset">{{ t('decision.edit') }}</button>
          </div>
          <div class="bar">
            <button v-for="(r,i) in reports" :key="i" :class="{active:i===position}" @click="queue=false;show(i)">
              {{ i+1 }} · {{ t('decision.label.'+r.decision.chosen.action) }}
            </button>
          </div>
          <div class="log">
            <div v-if="!report">{{ t('decision.tip') }}</div>
            <span v-for="ev in report?.state.events" :key="ev.id">
              {{ ev.time.toFixed(2) }} · {{ names[ev.actor] }} · {{ t('decision.label.'+ev.type) }} {{ ev.other ? names[ev.other] : '' }}
            </span>
          </div>
        </div>
      </main>
      <aside>
        <details open>
          <summary>{{ t('decision.layers') }}</summary>
          <div class="tw:grid tw:grid-cols-2 tw:gap-1">
            <label v-for="key in layerKeys" :key="key"><input v-model="layers" type="checkbox" :value="key" /> {{ t('decision.label.'+key) }}</label>
          </div>
          <small>{{ t('decision.legend') }}</small>
        </details>
        <details open>
          <summary>{{ t('decision.analysis') }}</summary>
          <DecisionAnalysis v-if="report" :report="report" :names="names" :identity="identity(report.start)" :selected="highlight" @select="highlight=$event" />
          <p v-else>{{ t('decision.tip') }}</p>
        </details>
        <details>
          <summary>{{ t('decision.compare') }}</summary>
          <select v-model="comparison" multiple size="6" :aria-label="t('decision.compare')">
            <option v-for="s in snapshots" :key="s.id" :value="s.id">{{ label(s) }}</option>
          </select>
          <button :disabled="comparison.length<2 || comparison.length>4" @click="compare">{{ t('decision.compare') }}</button>
          <details v-for="(r,i) in results" :key="r.start.snapshot">
            <summary>{{ identity(r.start) }} · {{ t('decision.label.'+r.decision.chosen.action) }}</summary>
            {{ r.decision.options.length }} · {{ r.view.time.toFixed(2) }} {{ t('decision.sec') }} · {{ t('decision.label.risk') }} {{ (100*r.decision.chosen.risk).toFixed(1) }} · {{ t('decision.label.'+r.execution.result) }}
            <div v-for="o in r.decision.options" :key="o.id">{{ t('decision.label.'+o.action) }} {{ names[o.target ?? -1] }} · {{ (o.probability*100).toFixed(1) }}%</div>
            <template v-if="seriesStats[i]">
              <h3>{{ t('decision.batch') }} · {{ seriesStats[i].count }}</h3>
              <p>{{ t('decision.label.success') }} {{ (100*seriesStats[i].success).toFixed(1) }} · {{ seriesStats[i].time.toFixed(2) }} {{ t('decision.sec') }}</p>
              <div v-for="(n,key) in seriesStats[i].counts" :key="key">{{ t('decision.label.'+key) }} · {{ n }} / {{ seriesStats[i].count }}</div>
            </template>
          </details>
        </details>
        <details>
          <summary>{{ t('decision.batch') }}</summary>
          <button v-for="n in ([10,50,100] as const)" :key="n" @click="distribution(n)">{{ n }}</button>
          <template v-if="statistics">
            <p>{{ t('decision.label.success') }} {{ (statistics.success*100).toFixed(1) }} · {{ statistics.time.toFixed(2) }} {{ t('decision.sec') }}</p>
            <div v-for="(n,key) in statistics.counts" :key="key">{{ t('decision.label.'+key) }} · {{ n }} / {{ statistics.count }}</div>
          </template>
        </details>
        <small v-if="report">{{ t('decision.stats',{ms:elapsed.toFixed(2),step:(elapsed/report.frames.length).toFixed(3),players:draft.players.length,options:report.decision.options.length,events:report.state.events.length}) }}</small>
      </aside>
      <div v-if="help" class="help">
        <button class="tw:float-right" :aria-label="t('profile.help')" @click="help=false">×</button>
        <h2>{{ t('decision.title') }}</h2>
        <p>{{ t('decision.help') }}</p>
        <p>{{ t('decision.tip') }}</p>
      </div>
    </section>
  </FootballLayout>
</template>
