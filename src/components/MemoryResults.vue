<script setup lang="ts">
/** Сопоставляет использование памяти между циклами нагрузочного теста. */

import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import {
  memoryKeys,
  memoryLabels,
  memoryTests,
  sustainedGrowth,
} from '@/game/diagnostics/MemoryTest'
import { translateLabel } from '@/i18n'

import type { MemoryReport } from '@/game/diagnostics/Diagnostics'
import type { MemorySample } from '@/game/diagnostics/MemoryTest'

const { t, locale } = useI18n()

const props = defineProps<{ report: MemoryReport }>()
const growth = computed(() => sustainedGrowth(props.report.samples))
const number = new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2 })
/** Форматирует значение для вывода. */
const format = (key: keyof MemorySample, value: number | null) => {
  if (value === null) return 'N/A'
  return number.format(key === 'heap' ? value / 1048576 : value)
}
/** Вычисляет изменение от базового значения. */
const delta = (key: keyof MemorySample, value: number | null) => {
  const initial = props.report.samples[0][key]
  if (value === null || initial === null) return 'N/A'
  const diff = value - initial
  return (diff > 0 ? '+' : '') + format(key, diff)
}
</script>

<template>
  <p role="status">
    {{ translateLabel(memoryTests[report.mode]) }} ·
    {{ report.complete ? t('laboratory.completed') : t('laboratory.interrupted') }}
  </p>
  <template v-if="report.samples.length">
    <div
      class="scroll"
      tabindex="0"
      role="region"
      :aria-label="t('laboratory.resourceChangesByCycle')"
    >
      <table :aria-label="t('laboratory.memoryAndResources')">
        <thead>
          <tr>
            <th scope="col">{{ t('laboratory.cycle') }}</th>
            <th v-for="key in memoryKeys" :key="key" scope="col">
              {{ translateLabel(memoryLabels[key]) }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(sample, index) in report.samples" :key="index">
            <td>{{ index || t('laboratory.start') }}</td>
            <td v-for="key in memoryKeys" :key="key">
              {{ format(key, sample[key]) }}
              <small class="tw:block" v-if="index && sample[key] !== null"
                >({{ delta(key, sample[key]) }})</small
              >
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p>{{ t('laboratory.parenthesesShowChangesSinceTheTest') }}</p>
    <p v-if="growth.length" class="growth">
      {{ t('laboratory.steadyGrowthInTheLastFive') }} {{ growth.map(translateLabel).join(' · ')
      }}{{ t('laboratory.checkAgain') }}
    </p>
    <p>
      {{ t('laboratory.garbageCollectionAndThreeJsCaches') }}
    </p>
  </template>
  <p v-else>{{ t('laboratory.testStoppedBeforeTheFirstSample') }}</p>
</template>

<style scoped>
small {
  color: #b6c7df;
}
p.growth {
  color: #ffcf80;
}
</style>
