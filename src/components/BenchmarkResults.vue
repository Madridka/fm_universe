<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { Diagnostics, Report } from '../game/diagnostics/Diagnostics'
import {
  columns,
  download,
  interpretation,
  keys,
  reading,
  textReport,
  type Column,
} from '../game/diagnostics/Report'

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
    return direction * String(left).localeCompare(String(right), 'ru', { numeric: true })
  })
})

function sort(key: Column) {
  descending.value = column.value === key && !descending.value
  column.value = key
}

watch(
  () => props.report,
  () => {
    copied.value = false
    fallback.value = ''
  },
)

async function copy() {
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
    {{ report.complete ? 'Завершено' : 'Прервано' }} · замеров {{ rows.length }}
  </p>
  <p v-for="item in report.skipped" :key="item.id">
    {{ item.id }} · {{ item.name }} — недоступно, сценарий пропущен.
  </p>
  <div class="actions">
    <button class="primary" @click="tools.benchmark(report.plan)">Повторить тест</button>
    <template v-if="rows.length">
      <button @click="copy">Скопировать отчёт</button>
      <button @click="download(report, 'json')">Экспорт JSON</button>
      <button @click="download(report, 'csv')">Экспорт CSV</button>
    </template>
    <button @click="tools.clear()">Очистить результаты</button>
  </div>
  <p v-if="copied" role="status">Отчёт скопирован.</p>
  <template v-else-if="fallback">
    <p role="status">Браузер ограничил доступ к буферу обмена. Скопируйте выделенный текст.</p>
    <textarea ref="manualCopy" readonly rows="4" :value="fallback" aria-label="Текст отчёта" />
  </template>
  <template v-if="rows.length">
    <div class="scroll results" tabindex="0" role="region" aria-label="Сравнение сценариев">
      <table aria-label="Результаты benchmark">
        <thead>
          <tr>
            <th
              v-for="key in keys"
              :key="key"
              scope="col"
              :aria-sort="column === key ? (descending ? 'descending' : 'ascending') : undefined"
            >
              <button :aria-label="columns[key]" @click="sort(key)">
                {{ columns[key] }}<span v-if="column === key">{{ descending ? ' ↓' : ' ↑' }}</span>
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id">
            <td v-for="key in keys" :key="key" :class="{ metric: key === 'frameMs' }">
              {{ reading(row, key) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p>Нажмите заголовок для сортировки. «К №» указывает номер эталона. {{ interpretation }}</p>
  </template>
  <p v-else>Нет завершённых сценариев.</p>
</template>

<style scoped>
.results {
  max-height: 48vh;
  margin-top: 12px;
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
  box-sizing: border-box;
  width: 100%;
  padding: 6px;
  font: 12px/1.5 monospace;
  border: 1px solid #c5e0ff36;
  border-radius: 6px;
  background: #070e26;
  color: #f2f7ff;
}
</style>
