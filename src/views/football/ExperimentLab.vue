<script setup lang="ts">
/** Библиотека парных исследований с настройкой исторических срезов и отменой серии. */
import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import ExperimentReport from '@/views/football/ExperimentReport.vue'

import { useDatabaseStore } from '@/stores/football/database'
import { useExperimentsStore } from '@/stores/football/experiments'
import { useSettingsStore } from '@/stores/settings'

import { useExperimentLabels } from '@/composables/useExperimentLabels'

import { BATCH_SIZES } from '@/football/simulation/engine'
import {
  COMMANDS,
  DRIBBLING,
  EMPHASIS,
  EXPERIMENTS,
  PASSING,
  PREFERRED,
  THINKING,
} from '@/football/simulation/experiments'
import { SCENARIOS, SETUPS } from '@/football/simulation/scenarios'

import type { BatchSize } from '@/football/simulation/engine'
import type { Experiment, ExperimentInput } from '@/football/simulation/experiments'
import type { Scenario } from '@/football/simulation/scenarios'

const props = defineProps<{ active: boolean }>()
const { t } = useI18n()
const { label } = useExperimentLabels()
const { db, point } = storeToRefs(useDatabaseStore())
const { developer } = storeToRefs(useSettingsStore())
const store = useExperimentsStore()
const { running, report, error, progress } = storeToRefs(store)
const kind = ref<Experiment>('players')
const setup = ref<Scenario>('press')
const count = ref<BatchSize>(100)
const seed = ref(512)
const ids = ref<string[]>([])
const defender = ref('')
const compareDefender = ref(false)
const command = ref<(typeof COMMANDS)[number]>('pass')
const standingRule = ref(false)
const defendLane = ref(false)
const target = ref<number>()
const accumulated = ref(false)
const pass = ref<(typeof PASSING)[number]>('long')
const metres = ref(30)
const attribute = ref<ExperimentInput['attribute']>()
const all = computed(() => db.value?.data.playerSnapshots ?? [])
const available = computed(() =>
  all.value.filter(
    s =>
      !developer.value.globalSnapshots ||
      db.value?.getPlayerSnapshot(s.playerId, point.value?.date ?? '')?.id === s.id,
  ),
)
const history = computed(() => kind.value === 'history')
const multiple = computed(() => history.value || kind.value === 'players')
const choices = computed(() =>
  history.value
    ? all.value.filter(s => all.value.some(q => q.id !== s.id && s.playerId === q.playerId))
    : available.value,
)
const selected = computed(() => ids.value.flatMap(id => choices.value.filter(s => s.id === id)))
const mixed = computed(
  () =>
    new Set(
      [...selected.value, ...available.value.filter(p => p.id === defender.value)].map(
        s => s.seasonId,
      ),
    ).size > 1 || selected.value.some(s => s.seasonId !== point.value?.seasonId),
)
const valid = computed(
  () =>
    selected.value.length === ids.value.length &&
    ids.value.length >= (multiple.value ? 2 : 1) &&
    new Set(ids.value).size === ids.value.length &&
    Number.isInteger(seed.value) &&
    seed.value >= 0 &&
    seed.value <= 4294967295,
)
const slots = computed(() =>
  SETUPS[setup.value].flatMap(([team], index) => (team === 0 && index !== 0 ? [index + 1] : [])),
)
const attributes = computed(() => (kind.value === 'intelligence' ? THINKING : DRIBBLING))
const focus = ref(false)
const showForm = ref(true)
const roster = computed(() =>
  choices.value.filter(s => !history.value || s.playerId === selected.value[0]?.playerId),
)
/** Выбирает доступные версии одной личности в порядке дат. */
const chooseHistory = () => {
  ids.value = roster.value
    .slice()
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
    .slice(0, 4)
    .map(s => s.id)
}
/** При смене личности ограничивает список срезов датами нового футболиста. */
const changeHistory = (event: Event) => {
  if (!(event.target instanceof HTMLSelectElement)) return
  ids.value = [event.target.value]
  chooseHistory()
}
/** Сохраняет изолированное сравнение с защитником отдельно от вариаций техники владельца. */
const resetDefender = () => {
  compareDefender.value = false
}
watch(defender, resetDefender)
/** Задаёт стартовые примеры в форме, без проверки личности в симуляции. */
const resetPlayers = () => {
  const group =
    kind.value === 'players'
      ? ['player-luka-modric', 'player-toni-kroos', 'player-casemiro']
      : history.value
        ? ['player-cristiano-ronaldo']
        : ['dribbling', 'instructions', 'memory', 'psychology'].includes(kind.value)
          ? ['player-vinicius-junior']
          : ['player-luka-modric']
  const preferred = group.flatMap(id =>
    choices.value
      .filter(s => s.playerId === id)
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))
      .slice(0, 1),
  )
  ids.value = (
    preferred.length === group.length ? preferred : choices.value.slice(0, group.length)
  ).map(s => s.id)
  if (history.value) chooseHistory()
  defender.value = ''
}
/** Смена опыта сбрасывает несовместимые параметры и освобождает предыдущую выборку. */
const choose = (key: Experiment) => {
  if (running.value) return
  store.clear()
  kind.value = key
  setup.value = PREFERRED[key]
  attribute.value = undefined
  focus.value = false
  showForm.value = true
  resetPlayers()
}
watch(available, resetPlayers, { immediate: true })
watch(setup, () => {
  target.value = undefined
})
watch(command, () => {
  target.value = undefined
})
watch(pass, () => {
  metres.value = pass.value === 'short' ? 12 : 30
})
/** Добавляет следующий свободный срез, сохраняя порядок сравнения. */
const add = () => {
  const next = roster.value.find(s => !ids.value.includes(s.id))
  if (next) ids.value.push(next.id)
}
/** Передаёт копию параметров в хранилище и открывает завершённый отчёт. */
const run = async () => {
  if (!valid.value || running.value) return
  const previous = report.value
  await store.run({
    kind: kind.value,
    players: selected.value.slice(),
    setup: setup.value,
    count: count.value,
    seed: seed.value,
    command: command.value,
    standingRule: kind.value === 'instructions' && standingRule.value,
    defendLane: kind.value === 'passing' && defendLane.value,
    target: target.value,
    attribute: attribute.value,
    pass: pass.value,
    metres: metres.value,
    defender: available.value.find(p => p.id === defender.value),
    compareDefender: compareDefender.value,
    accumulated: accumulated.value,
  })
  if (report.value !== previous) showForm.value = false
}
onBeforeUnmount(store.clear)
</script>
<template>
  <div
    class="research tw:grid tw:h-full tw:min-h-0 tw:grid-cols-[minmax(15em,19%)_minmax(0,1fr)] tw:gap-2"
    :class="{ 'view-repeat': focus }"
  >
    <aside
      v-if="!focus"
      class="tw:flex tw:min-h-0 tw:flex-col tw:gap-1 tw:overflow-auto tw:bg-[var(--surface)] tw:p-2"
    >
      <h3 class="tw:px-2 tw:py-3 tw:text-[var(--muted)]">{{ t('experiments.library') }}</h3>
      <button
        v-for="(key, i) in EXPERIMENTS"
        :key="key"
        :aria-pressed="key === kind"
        :disabled="running"
        @click="choose(key)"
      >
        <span class="tw:mr-3 tw:text-[var(--fm-muted)]">{{
          String(i + 1).padStart(2, '0')
        }}</span>{{ t('experiments.name.' + key) }}
      </button>
    </aside>
    <div class="tw:flex tw:min-h-0 tw:flex-col tw:gap-2 tw:overflow-auto">
      <header
        v-if="!focus"
        class="tw:flex tw:flex-wrap tw:items-center tw:gap-3 tw:bg-[var(--surface)] tw:p-4"
      >
        <div class="tw:grow">
          <h2>{{ t('experiments.name.' + kind) }}</h2>
          <div class="tw:mt-1 tw:text-[var(--muted)]">{{ t('experiments.purpose.' + kind) }}</div>
        </div>
        <button v-if="report && !running" @click="showForm = !showForm">
          {{ t(showForm ? 'experiments.results' : 'experiments.configure') }}
        </button>
      </header>
      <form
        v-if="showForm"
        class="tw:grid tw:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] tw:gap-2"
        @submit.prevent="run"
      >
        <fieldset
          :disabled="running"
          class="tw:min-w-0 tw:space-y-3 tw:border-0 tw:bg-[var(--surface)] tw:p-5"
        >
          <h3>{{ t('experiments.subjects') }}</h3>
          <label v-if="!history" class="tw:flex tw:items-center tw:gap-2"
            ><input v-model="developer.globalSnapshots" type="checkbox" />{{
              t('decision.globalSnapshots')
            }}</label
          >
          <label v-if="history" class="tw:flex tw:items-center tw:gap-2"
            >{{ t('decision.player') }}
            <select class="tw:grow" :value="roster[0]?.id" @change="changeHistory">
              <option
                v-for="p in choices.filter(
                  (s, i, list) => list.findIndex(q => q.playerId === s.playerId) === i,
                )"
                :key="p.id"
                :value="p.id"
              >
                {{ db?.getPlayerById(p.playerId)?.displayName }}
              </option>
            </select>
          </label>
          <div v-for="(_, i) in ids" :key="i" class="tw:flex tw:items-center tw:gap-2">
            <b class="tw:text-[var(--fm-cyan)]">{{ i + 1 }}</b>
            <select
              v-model="ids[i]"
              class="tw:grow"
              :aria-label="t('decision.replace') + ' ' + (i + 1)"
            >
              <option
                v-for="p in roster"
                :key="p.id"
                :disabled="ids.includes(p.id) && ids[i] !== p.id"
                :value="p.id"
              >
                {{ label(p) }}
              </option>
            </select>
            <button
              v-if="ids.length > (multiple ? 2 : 1)"
              type="button"
              :aria-label="t('decision.remove')"
              @click="ids.splice(i, 1)"
            >
              ×
            </button>
          </div>
          <button
            v-if="
              (multiple || kind === 'psychology') &&
              ids.length < Math.min(multiple ? 4 : 2, roster.length)
            "
            type="button"
            @click="add"
          >
            + {{ t('decision.player') }}
          </button>
          <span v-if="mixed" class="tw:block tw:text-[var(--fm-warning)]">{{
            t('decision.mixed')
          }}</span>
          <label class="row"
            >{{ t('decision.scenario')
            }}<select v-model="setup">
              <option v-for="s in SCENARIOS" :key="s" :value="s">
                {{ t('decision.scenarios.' + s) }}
              </option>
            </select></label
          >
          <label
            v-if="kind === 'intelligence' || (kind === 'dribbling' && !compareDefender)"
            class="row"
            >{{ t('experiments.factor')
            }}<select v-model="attribute">
              <option :value="undefined">{{ t('experiments.group') }}</option>
              <option v-for="a in attributes" :key="a" :value="a">
                {{ t('attributes.labels.' + a) }}
              </option>
            </select></label
          >
          <label v-if="kind === 'dribbling'" class="row"
            >{{ t('experiments.defender')
            }}<select v-model="defender">
              <option value="">{{ t('decision.test') }}</option>
              <option v-for="s in available" :key="s.id" :value="s.id">{{ label(s) }}</option>
            </select></label
          >
          <label v-if="kind === 'dribbling' && defender"
            ><input v-model="compareDefender" type="checkbox" />
            {{ t('experiments.compareDefender') }}</label
          >
          <template v-if="kind === 'passing'">
            <label
              ><input v-model="defendLane" type="checkbox" />
              {{ t('experiments.defendLane') }}</label
            >
            <label class="row"
              >{{ t('decision.label.pass')
              }}<select v-model="pass">
                <option v-for="key in PASSING" :key="key" :value="key">
                  {{ t('decision.label.' + key) }}
                </option>
              </select></label
            >
            <label v-if="pass !== 'cross'" class="row"
              >{{ t('experiments.length')
              }}<select v-model="metres">
                <option
                  v-for="d in pass === 'short'
                    ? [8, 12, 15]
                    : pass === 'long'
                      ? [30, 45]
                      : [12, 15, 30, 45]"
                  :key="d"
                  :value="d"
                >
                  {{ d }}
                </option>
              </select></label
            >
          </template>
          <label v-if="kind === 'fatigue'"
            ><input v-model="accumulated" type="checkbox" />
            {{ t('experiments.accumulated') }}</label
          >
          <template v-if="kind === 'instructions'">
            <label
              ><input v-model="standingRule" type="checkbox" />
              {{ t('experiments.standingRule') }}</label
            >
            <label class="row"
              >{{ t('decision.label.action')
              }}<select v-model="command">
                <option v-for="tag in COMMANDS" :key="tag" :value="tag">
                  {{ t('decision.label.' + tag) }}
                </option>
              </select></label
            >
            <label v-if="command === 'pass'" class="row"
              >{{ t('decision.label.target')
              }}<select v-model="target">
                <option :value="undefined">{{ t('decision.any') }}</option>
                <option v-for="slot in slots" :key="slot" :value="slot">{{ slot }}</option>
              </select></label
            >
          </template>
        </fieldset>
        <fieldset
          :disabled="running"
          class="tw:min-w-0 tw:space-y-4 tw:border-0 tw:bg-[var(--surface)] tw:p-5"
        >
          <h3>{{ t('experiments.conditions') }}</h3>
          <div>
            <strong>{{ t('experiments.changed') }}</strong>
            <div class="tw:mt-1 tw:text-[var(--muted)]">
              {{
                t(compareDefender ? 'experiments.compareDefender' : 'experiments.change.' + kind)
              }}
            </div>
          </div>
          <div>
            <strong>{{ t('experiments.fixed') }}</strong>
            <div class="tw:mt-1 tw:text-[var(--muted)]">{{ t('experiments.constants') }}</div>
          </div>
          <label class="row"
            >{{ t('decision.seed')
            }}<input v-model.number="seed" required type="number" min="0" max="4294967295" step="1"
          /></label>
          <label class="row"
            >{{ t('experiments.size')
            }}<select v-model="count">
              <option v-for="n in BATCH_SIZES" :key="n" :value="n">{{ n }}</option>
            </select></label
          >
        </fieldset>
        <div
          class="tw:col-span-2 tw:flex tw:flex-wrap tw:items-center tw:gap-4 tw:bg-[var(--surface)] tw:p-4"
        >
          <button v-if="!running" class="start" type="submit" :disabled="!valid">
            {{ t('experiments.run') }}
          </button>
          <template v-else
            ><progress
              class="tw:grow tw:accent-[var(--accent)]"
              max="1"
              :value="progress"
            ></progress
            ><span role="status">{{ Math.round(progress * 100) }}%</span
            ><button type="button" @click="store.cancel()">
              {{ t('experiments.cancel') }}
            </button></template
          >
          <span v-if="!valid || error" role="alert" class="tw:text-[var(--fm-warning)]">{{
            t(error ? 'experiments.error' : 'experiments.required')
          }}</span>
          <span v-else class="tw:text-[var(--muted)]">{{
            t('experiments.scope', { n: count, start: seed, end: (seed + count - 1) >>> 0 })
          }}</span>
        </div>
        <div
          class="tw:col-span-2 tw:flex tw:flex-wrap tw:items-center tw:gap-3 tw:px-3 tw:py-2 tw:text-[var(--muted)]"
        >
          <strong>{{ t('experiments.metrics') }}</strong><span
            v-for="m in EMPHASIS[kind]"
            :key="m"
            >{{ t('experiments.metric.' + m) }}</span
          >
        </div>
      </form>
      <ExperimentReport
        v-else-if="report"
        :report="report"
        :active="props.active"
        @focus="focus = $event"
      />
    </div>
  </div>
</template>
<style scoped>
/* Тематические состояния поверх элементов управления оболочки. */
.research.view-repeat {
  grid-template-columns: minmax(0, 1fr);
}
.research aside button {
  padding: 0.7em;
  text-align: left;
  border-color: transparent;
}
.research aside button[aria-pressed='true'],
.research .start {
  background: var(--accent);
  color: var(--fm-ink);
  font-weight: 700;
}
.research aside button[aria-pressed='true'] span {
  color: inherit;
}
.research .start {
  padding: 0.75em 1.4em;
}
.research button:disabled {
  opacity: 0.5;
  cursor: default;
}
.research .row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1em;
}
.research .row select,
.research .row input {
  max-width: 66%;
}
.research fieldset {
  margin: 0;
}
.research h3 {
  color: var(--fm-cyan);
}
</style>
