<script setup lang="ts">
/** Сравнивает независимые серии и передаёт выбранные строки для проверки и показа на поле. */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import ExperimentReplay from '@/views/football/ExperimentReplay.vue'

import { useExperimentLabels } from '@/composables/useExperimentLabels'

import { EMPHASIS } from '@/football/simulation/experiments'
import { owner } from '@/football/simulation/model'

import type { ExperimentResult } from '@/football/simulation/experiments'
import type { Metric, MetricId, Played } from '@/football/simulation/statistics'

const props = defineProps<{ report: ExperimentResult; active: boolean }>()
const emit = defineEmits<{ focus: [enabled: boolean] }>()
const { label, title } = useExperimentLabels()
const { t, locale } = useI18n()
const { input, results, versions, mismatch } = props.report
const baseline = results[0].summary.metrics
const tabs = ['comparison', 'actions', 'paths', 'trials'] as const
const tab = ref<(typeof tabs)[number]>('comparison')
const expanded = ref(false)
const indices = ref<number[]>([])
const row = ref(0)
const left = ref(0)
const right = ref(results.length - 1)
const focus = ref<MetricId>(EMPHASIS[input.kind][0])
const keys = computed(() => [
  ...new Set<MetricId>([
    ...EMPHASIS[input.kind],
    ...(expanded.value ? (Object.keys(baseline) as MetricId[]) : []),
  ]),
])
const sample = computed(() => results[left.value].summary)
const start = computed(() => owner(results[left.value].source))
const routes = computed(() =>
  sample.value.records.filter((r): r is Played => r.status !== 'unavailable' && r.decided),
)
const format = computed(() => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 3 }))
const signed = computed(
  () =>
    new Intl.NumberFormat(locale.value, { maximumFractionDigits: 4, signDisplay: 'exceptZero' }),
)
const summaries = [
  'count',
  'executed',
  'unavailable',
  'interrupted',
  'undecided',
  'successful',
] as const
const columns = [
  'chosen',
  'frequency',
  'started',
  'finished',
  'complete',
  'partial',
  'retained',
  'failed',
  'interrupted',
  'timeout',
  'success',
] as const
/** Форматирует среднее либо долю только при наличии наблюдений. */
const value = (m: Metric) =>
  !m.n ? '—' : format.value.format(m.value * (m.rate ? 100 : 1)) + (m.rate ? '%' : '')
/** Выводит отклонения от первой колонки, исключая деление на ноль и сравнение с отрицательной базой. */
const delta = (m: Metric, b: Metric) => {
  if (!m.n || !b.n) return ''
  const diff = m.value - b.value
  if (m.rate) return signed.value.format(diff * 100) + ' ' + t('experiments.pp')
  return (
    signed.value.format(diff) +
    (b.value > 0 ? ' (' + signed.value.format((diff / b.value) * 100) + '%)' : '')
  )
}
/** Зелёный и красный задаются смыслом метрики. Частоты выбора остаются нейтральными. */
const tone = (m: Metric, b: Metric) => {
  const change = (m.value - b.value) * m.better
  return !b.n || !m.n || Math.abs(change) < 0.00001
    ? 'var(--muted)'
    : change > 0
      ? 'var(--fm-success)'
      : 'var(--fm-danger)'
}
/** Ограничивает длину сравнительной полосы абсолютным максимумом столбцов. */
const width = (key: MetricId, m: Metric) =>
  (100 * Math.abs(m.value)) /
    Math.max(0.00001, ...results.map(v => Math.abs(v.summary.metrics[key].value))) +
  '%'
/** Сопоставляет конкретные числа, не обобщая их за пределы выборки. */
const conclusion = computed(() => {
  const key = focus.value
  const a = baseline[key]
  const last = results[results.length - 1]
  const b = last.summary.metrics[key]
  if (!a.n || !b.n) return t('experiments.missing')
  if (Math.min(a.n, b.n) < 10) return t('experiments.small')
  if (value(a) === value(b))
    return t('experiments.equal', { metric: t('experiments.metric.' + key), value: value(a) })
  return t('experiments.observed', {
    metric: t('experiments.metric.' + key),
    a: title(results[0]),
    b: title(last),
    from: value(a),
    to: value(b),
    delta: delta(b, a),
  })
})
const line = computed(() => {
  const series = results
    .map((v, i) => ({ i, m: v.summary.metrics[focus.value] }))
    .filter(p => p.m.n)
  const low = Math.min(...series.map(p => p.m.value))
  const high = Math.max(...series.map(p => p.m.value))
  return series.map(({ i, m }) => ({
    x: 4 + (i * 92) / Math.max(1, results.length - 1),
    y: high === low ? 10 : 17 - (14 * (m.value - low)) / (high - low),
    m,
    i,
  }))
})
const context = computed(() => {
  if (input.compareDefender) return ''
  if (input.kind === 'instructions')
    return (
      t('decision.label.' + input.command) +
      (input.target ? ' · ' + input.target : '') +
      ' · ' +
      t(input.standingRule ? 'experiments.standingRule' : 'experiments.immediate')
    )
  if (input.kind === 'passing')
    return (
      t('decision.label.' + input.pass) +
      (input.pass === 'cross' ? '' : ' · ' + input.metres + ' ' + t('experiments.metres')) +
      ' · ' +
      t(input.defendLane ? 'experiments.defendLane' : 'experiments.openLane')
    )
  if (input.kind === 'fatigue')
    return t('attributes.labels.' + (input.accumulated ? 'accumulatedFatigue' : 'energy'))
  return input.attribute ? t('attributes.labels.' + input.attribute) : ''
})
/** Оставляет таблицу смонтированной, чтобы сохранить прокрутку при возврате. */
const inspect = (i: number, columns: number[]) => {
  row.value = i
  indices.value = columns
  emit('focus', !!columns.length)
}
</script>
<template>
  <ExperimentReplay
    v-if="indices.length"
    :indices="indices"
    :row="row"
    :report="report"
    :active="active"
    @close="inspect(0, [])"
  />
  <div v-show="!indices.length" class="results tw:flex tw:min-h-0 tw:grow tw:flex-col tw:gap-2">
    <div class="tw:space-y-1 tw:bg-[var(--surface)] tw:px-4 tw:py-2">
      <div class="tw:flex tw:flex-wrap tw:gap-x-5">
        <b>{{ t('decision.scenarios.' + input.setup) }}</b>
        <span>{{
          t('experiments.scope', {
            n: input.count,
            start: input.seed,
            end: (input.seed + input.count - 1) >>> 0,
          })
        }}</span>
        <span>{{
          t('experiments.versions', { engine: versions.engine, balance: versions.balance })
        }}</span>
      </div>
      <div class="tw:text-[var(--fm-cyan)]">
        {{ input.players.map(s => label(s)).join('  ·  ') }}
        {{ input.defender ? ' / ' + label(input.defender) : '' }}
      </div>
      <details>
        <summary>
          {{ t('experiments.changed') }} · {{ context }}
          {{
            t(
              input.compareDefender
                ? 'experiments.compareDefender'
                : 'experiments.change.' + input.kind,
            )
          }}
        </summary>
        {{ t('experiments.fixed') }} · {{ t('experiments.constants') }}
      </details>
      <strong v-if="input.kind === 'reproducibility'" role="status">{{
        mismatch
          ? t('experiments.difference', {
              seed: mismatch.seed,
              stage: t(
                mismatch.stage === 'playback'
                  ? 'experiments.playback'
                  : 'decision.label.' + mismatch.stage,
              ),
            })
          : t('experiments.identical')
      }}</strong>
    </div>
    <div class="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
      <button v-for="k in tabs" :key="k" :aria-pressed="tab === k" @click="tab = k">
        {{ t('experiments.' + k) }}
      </button>
      <label v-if="tab === 'comparison'" class="tw:ml-auto"
        ><input v-model="expanded" type="checkbox" /> {{ t('experiments.all') }}</label
      >
      <template v-else>
        <select v-model="left" class="tw:ml-auto" :aria-label="t('experiments.variant')">
          <option v-for="(v, i) in results" :key="i" :value="i">{{ title(v) }}</option>
        </select>
        <select v-if="tab === 'trials'" v-model="right" :aria-label="t('experiments.pair')">
          <option v-for="(v, i) in results" :key="i" :value="i">{{ title(v) }}</option>
        </select>
      </template>
    </div>
    <div v-if="tab === 'comparison'" class="tw:min-h-0 tw:overflow-auto tw:bg-[var(--surface)]">
      <div class="tw:flex tw:items-center tw:gap-3 tw:bg-[var(--fm-raised)] tw:px-4 tw:py-2">
        <div class="tw:grow" aria-live="polite">
          <strong>{{ conclusion }}</strong>
          <div class="tw:text-[var(--muted)]">{{ t('experiments.scopeNote') }}</div>
          <div v-if="results.some(v => !v.summary.executed)" class="tw:text-[var(--fm-warning)]">
            {{ t('experiments.impossible') }}
          </div>
          <div v-if="results.some(v => v.summary.unavailable)" class="tw:text-[var(--fm-warning)]">
            {{ t('experiments.unpaired') }}
          </div>
        </div>
        <svg
          v-if="
            ['passing', 'intelligence', 'dribbling', 'fatigue'].includes(input.kind) &&
            line.length > 1
          "
          viewBox="0 0 100 20"
          width="200"
          height="46"
          role="img"
          :aria-label="
            t('experiments.metric.' + focus) + ' ' + line.map(p => value(p.m)).join(', ')
          "
        >
          <polyline
            :points="line.map(p => p.x + ',' + p.y).join(' ')"
            fill="none"
            stroke="var(--fm-cyan)"
            stroke-width=".7"
          />
          <circle v-for="p in line" :key="p.i" :cx="p.x" :cy="p.y" r="1.4" fill="var(--accent)">
            <title>{{ title(results[p.i]) }} · {{ value(p.m) }}</title>
          </circle>
        </svg>
      </div>
      <table>
        <thead>
          <tr>
            <th>{{ t('experiments.metricTitle') }}</th>
            <th v-for="(v, i) in results" :key="i">{{ title(v) }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="key in summaries" :key="key">
            <th>{{ t('experiments.col.' + key) }}</th>
            <td v-for="(v, i) in results" :key="i">{{ v.summary[key] }}</td>
          </tr>
          <tr v-for="key in keys" :key="key" :class="{ highlight: focus === key }">
            <th>
              <button :aria-pressed="focus === key" @click="focus = key">
                {{ t('experiments.metric.' + key) }}
              </button>
            </th>
            <td v-for="(v, i) in results" :key="i">
              <b>{{ value(v.summary.metrics[key]) }}</b>
              <small> · n={{ v.summary.metrics[key].n }}</small>
              <small
                v-if="i"
                class="tw:block"
                :style="{ color: tone(v.summary.metrics[key], baseline[key]) }"
                >{{ delta(v.summary.metrics[key], baseline[key]) }}</small
              >
              <div
                class="bar-chart"
                :style="{
                  width: width(key, v.summary.metrics[key]),
                  background: 'var(--series-' + (i % 4) + ')',
                }"
              ></div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div
      v-else-if="tab === 'actions'"
      class="tw:min-h-0 tw:overflow-auto tw:bg-[var(--surface)] tw:p-3"
    >
      <p>{{ t('experiments.outcomeNote') }}</p>
      <table>
        <thead>
          <tr>
            <th>{{ t('decision.label.action') }}</th>
            <th v-for="k in columns" :key="k">{{ t('experiments.col.' + k) }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in sample.actions" :key="r.action">
            <th>
              {{ t('decision.label.' + r.action) }}
              <div class="bar-chart" :style="{ width: r.frequency * 100 + '%' }"></div>
            </th>
            <td v-for="k in columns" :key="k">
              {{
                k === 'success' && !r.started
                  ? '—'
                  : k === 'success' || k === 'frequency'
                    ? format.format(r[k] * 100) + '%'
                    : r[k]
              }}
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="sample.actions.some(a => a.chosen < 5)" class="tw:text-[var(--fm-warning)]">
        {{ t('experiments.rare') }}
      </p>
      <p v-for="(n, key) in sample.reasons" :key="key">
        {{ t('experiments.col.unavailable') }} · {{ t('decision.label.' + key) }} × {{ n }}
      </p>
    </div>
    <div
      v-else-if="tab === 'paths'"
      class="tw:grid tw:min-h-0 tw:grow tw:grid-cols-2 tw:gap-3 tw:bg-[var(--surface)] tw:p-3"
    >
      <svg
        viewBox="-1 -1 107 70"
        role="img"
        :aria-label="t('experiments.map')"
        class="tw:h-full tw:w-full"
      >
        <rect width="105" height="68" fill="#11564a" stroke="#92bfac" stroke-width=".3" />
        <path
          d="M52.5 0V68 M0 14H16.5V54H0 M105 14H88.5V54H105"
          fill="none"
          stroke="#92bfac"
          stroke-width=".25"
        />
        <circle cx="52.5" cy="34" r="9.15" fill="none" stroke="#92bfac" stroke-width=".25" />
        <g v-for="r in routes" :key="r.seed">
          <line
            v-if="r.action === 'pass'"
            :x1="start.x"
            :y1="start.y"
            :x2="r.point.x"
            :y2="r.point.y"
            stroke="#22e8e2"
            stroke-width=".25"
            opacity=".45"
          />
          <circle
            :cx="r.point.x"
            :cy="r.point.y"
            r=".7"
            :fill="r.action === 'pass' ? '#22e8e2' : '#ffb370'"
          />
        </g>
        <circle :cx="start.x" :cy="start.y" r="1.2" fill="var(--accent)" />
      </svg>
      <div class="tw:overflow-auto">
        <p>{{ t('experiments.map') }}</p>
        <table>
          <thead>
            <tr>
              <th>{{ t('decision.seed') }}</th>
              <th>{{ t('decision.label.action') }}</th>
              <th>{{ t('experiments.xy') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in routes" :key="r.seed">
              <th>{{ r.seed }}</th>
              <td>{{ t('decision.label.' + r.action) }}</td>
              <td>{{ format.format(r.point.x) }} · {{ format.format(r.point.y) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    <div v-else class="tw:min-h-0 tw:overflow-auto tw:bg-[var(--surface)]">
      <table>
        <thead>
          <tr>
            <th>{{ t('decision.seed') }}</th>
            <th v-for="id in new Set([left, right])" :key="id">{{ title(results[id]) }}</th>
            <th>{{ t('decision.compare') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(r, i) in sample.records" :key="r.seed">
            <th>{{ r.seed }}</th>
            <td v-for="id in new Set([left, right])" :key="id">
              <template v-for="rec in [results[id].summary.records[i]]" :key="rec.seed">
                <span v-if="rec.status === 'unavailable'"
                  >{{ t('experiments.col.unavailable') }} ·
                  {{ t('decision.label.' + rec.reason) }}</span
                >
                <button v-else @click="inspect(i, [id])">
                  {{
                    rec.decided
                      ? t('decision.label.' + rec.action) +
                        ' · ' +
                        t('decision.label.' + rec.profile)
                      : t('experiments.col.undecided')
                  }}
                  · {{ t('decision.label.' + rec.result) }} ▶
                </button>
              </template>
            </td>
            <td>
              <button
                :disabled="
                  left === right ||
                  r.status === 'unavailable' ||
                  results[right].summary.records[i].status === 'unavailable'
                "
                @click="inspect(i, [left, right])"
              >
                {{ t('experiments.pair') }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
<style scoped>
/* Заголовки закреплены при прокрутке широких сравнений и длинных серий. */
.results table {
  width: 100%;
  border-spacing: 0;
  text-align: right;
  font-size: 0.95em;
}
.results td,
.results th {
  padding: 0.37em 0.62em;
  border-bottom: 1px solid var(--fm-divider);
}
.results th {
  text-align: left;
  font-weight: 600;
}
.results thead th {
  position: sticky;
  top: 0;
  background: var(--fm-raised);
  color: var(--fm-cyan);
  z-index: 1;
}
.results thead th:not(:first-child) {
  text-align: right;
}
.results tbody th {
  white-space: nowrap;
}
.results tbody th button {
  border: 0;
  background: transparent;
  padding: 0.1em 0;
}
.results tbody tr:hover,
.results .highlight {
  background: var(--fm-hover);
}
.results small {
  font-size: 0.87em;
  color: var(--muted);
  white-space: nowrap;
}
.bar-chart {
  margin: 0.25em 0 0 auto;
  height: 3px;
  background: var(--accent);
}
.results button:disabled {
  opacity: 0.5;
}
</style>
