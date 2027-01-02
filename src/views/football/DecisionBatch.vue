<script setup lang="ts">
/** Выводит независимые счётчики запрошенных и состоявшихся решений, включая причины отказа. */
import { useI18n } from 'vue-i18n'

import type { Summary } from '@/football/simulation/statistics'

defineProps<{ data: Summary }>()
const { t } = useI18n()
const counters = [
  'count',
  'executed',
  'unavailable',
  'decided',
  'undecided',
  'interrupted',
  'successful',
] as const
</script>
<template>
  <div>
    <div v-for="key in counters" :key="key" class="metric">
      {{ t('decision.totals.' + key) }} <b>{{ data[key] }}</b>
    </div>
    <div v-for="(n, key) in data.reasons" :key="key" class="metric tw:text-amber-300">
      {{ t('decision.label.' + key) }} <b>{{ n }}</b>
    </div>
    <p v-if="data.executed">
      {{ t('decision.totals.rate') }}
      {{ data.metrics.success.n ? (data.success * 100).toFixed(1) + '%' : '—' }}
      · {{ t('decision.label.time') }} {{ data.metrics.time.n ? data.time.toFixed(2) : '—' }}
    </p>
    <div v-for="row in data.actions" :key="row.action" class="metric">
      {{ t('decision.label.' + row.action) }}
      <b>{{ row.chosen }} / {{ data.decided }}</b>
    </div>
  </div>
</template>
