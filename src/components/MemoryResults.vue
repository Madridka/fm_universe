<script setup lang="ts">
import { computed } from 'vue'
import type { MemoryReport } from '../game/diagnostics/Diagnostics'
import {
  memoryKeys,
  memoryLabels,
  memoryTests,
  sustainedGrowth,
  type MemorySample,
} from '../game/diagnostics/MemoryTest'

const props = defineProps<{ report: MemoryReport }>()
const growth = computed(() => sustainedGrowth(props.report.samples))
const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
function format(key: keyof MemorySample, value: number | null) {
  if (value === null) return 'N/A'
  return number.format(key === 'heap' ? value / 1048576 : value)
}
function delta(key: keyof MemorySample, value: number | null) {
  const initial = props.report.samples[0][key]
  if (value === null || initial === null) return 'N/A'
  const diff = value - initial
  return (diff > 0 ? '+' : '') + format(key, diff)
}
</script>

<template>
  <p role="status">
    {{ memoryTests[report.mode] }} · {{ report.complete ? 'Завершено' : 'Прервано' }}
  </p>
  <template v-if="report.samples.length">
    <div class="scroll" tabindex="0" role="region" aria-label="Изменения ресурсов по циклам">
      <table aria-label="Память и ресурсы">
        <thead>
          <tr>
            <th scope="col">Цикл</th>
            <th v-for="key in memoryKeys" :key="key" scope="col">{{ memoryLabels[key] }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(sample, index) in report.samples" :key="index">
            <td>{{ index || 'Старт' }}</td>
            <td v-for="key in memoryKeys" :key="key">
              {{ format(key, sample[key]) }}
              <small v-if="index && sample[key] !== null">({{ delta(key, sample[key]) }})</small>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p>В скобках указано изменение с начала теста. Материалы считаются по объектам сцены.</p>
    <p v-if="growth.length" class="growth">
      Устойчивый рост в пяти последних замерах · {{ growth.join(' · ') }}. Проверьте повторно.
    </p>
    <p>
      На значения влияют сборка мусора и кеши Three.js. Сам по себе рост памяти не доказывает
      утечку.
    </p>
  </template>
  <p v-else>Тест остановлен до первого замера.</p>
</template>

<style scoped>
small {
  display: block;
  color: #b6c7df;
}
p.growth {
  color: #ffcf80;
}
</style>
