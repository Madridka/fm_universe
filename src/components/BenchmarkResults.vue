<script setup lang="ts">
/** Сравнивает замеры сценариев и экспортирует отчёты. */

import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import {
  columns,
  download,
  interpretation,
  keys,
  reading,
  textReport,
} from '@/game/diagnostics/Report'
import { translateLabel } from '@/i18n'

import type { Diagnostics, Report } from '@/game/diagnostics/Diagnostics'
import type { Column } from '@/game/diagnostics/Report'

/** Меняет порядок отображения строк. */
const sort = (key: Column) => {
  descending.value = column.value === key && !descending.value
  column.value = key
}

const { t, locale } = useI18n()

const props = defineProps<{ report: Report; tools: Diagnostics }>()
const column = ref<Column>('id')
const descending = ref(false)
const copied = ref(false)
const fallback = ref('')
const manualCopy = ref<HTMLTextAreaElement>()
const rows = computed(() => {
  const field = column.value
  const direction = descending.value ? -1 : 1
  return [...props.report.results].sort((a, b) => {
    const left = a[field]
    const right = b[field]
    if (left === right) return a.id - b.id
    if (left === null) return 1
    if (right === null) return -1
    if (typeof left === 'number' && typeof right === 'number') return direction * (left - right)
    return direction * String(left).localeCompare(String(right), locale.value, { numeric: true })
  })
})

watch(
  () => props.report,
  () => {
    copied.value = false
    fallback.value = ''
  },
)

/** Копирует выбранные данные. */
const copy = async () => {
  const report = props.report
  const text = textReport(report)
  copied.value = false
  try {
    await navigator.clipboard.writeText(text)
    if (report === props.report) copied.value = true
  } catch {
    if (report !== props.report) return
    fallback.value = text
    await nextTick()
    manualCopy.value?.focus()
    manualCopy.value?.select()
  }
}
</script>

<template>
  <p role="status">
    {{ report.plan.mode }} · seed {{ report.plan.seed }} ·
    {{ report.complete ? t('laboratory.completed') : t('laboratory.interrupted') }}
    {{ t('laboratory.samples') }} {{ rows.length }}
  </p>
  <p v-for="item in report.skipped" :key="item.id">
    {{ item.id }} · {{ translateLabel(item.name) }} {{ t('laboratory.unavailableScenarioSkipped') }}
  </p>
  <div class="actions">
    <button class="primary" @click="tools.benchmark(report.plan)">
      {{ t('laboratory.repeatTest') }}
    </button>
    <template v-if="rows.length">
      <button @click="copy">{{ t('laboratory.copyReport') }}</button>
      <button @click="download(report, 'json')">{{ t('laboratory.exportJson') }}</button>
      <button @click="download(report, 'csv')">{{ t('laboratory.exportCsv') }}</button>
    </template>
    <button @click="tools.clear()">{{ t('laboratory.clearResults') }}</button>
  </div>
  <p v-if="copied" role="status">{{ t('laboratory.reportCopied') }}</p>
  <template v-else-if="fallback">
    <p role="status">{{ t('laboratory.clipboardAccessIsRestrictedCopyThe') }}</p>
    <textarea
      class="tw:box-border tw:w-full tw:rounded-md tw:p-1.5"
      ref="manualCopy"
      readonly
      rows="4"
      :value="fallback"
      :aria-label="t('laboratory.reportText')"
    />
  </template>
  <template v-if="rows.length">
    <div
      class="scroll results tw:mt-3"
      tabindex="0"
      role="region"
      :aria-label="t('laboratory.compareScenarios')"
    >
      <table :aria-label="t('laboratory.benchmarkResults')">
        <thead>
          <tr>
            <th
              v-for="key in keys"
              :key="key"
              scope="col"
              :aria-sort="column === key ? (descending ? 'descending' : 'ascending') : undefined"
            >
              <button :aria-label="translateLabel(columns[key])" @click="sort(key)">
                {{ translateLabel(columns[key])
                }}<span v-if="column === key">{{ descending ? ' ↓' : ' ↑' }}</span>
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id">
            <td v-for="key in keys" :key="key" :class="{ metric: key === 'frameMs' }">
              {{ translateLabel(String(reading(row, key))) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p>{{ t('laboratory.clickAHeadingToSortRef') }} {{ translateLabel(interpretation) }}</p>
  </template>
  <p v-else>{{ t('laboratory.noCompletedScenarios') }}</p>
</template>

<style scoped>
.results {
  max-height: 48vh;
}
.results th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: #101935;
}
.results th:first-child {
  z-index: 2;
}
.results th button {
  border: none;
  padding: 3px 0;
  background: transparent;
  color: inherit;
}
.results th button:hover,
.results th[aria-sort],
.metric {
  color: #54edd7;
}
textarea {
  font: 12px/1.5 monospace;
  border: 1px solid #c5e0ff36;
  background: #070e26;
  color: #f2f7ff;
}
</style>
